"""
Server-side Santa TTS synthesis with disk + cache lookup.

Never exposes API keys to the browser. Reuses `ho-ho-ho.mp3` for Santa laughs
and returns an honest unconfigured status when no TTS provider key is set.
"""
import hashlib
from pathlib import Path
from typing import Optional

import httpx
from django.conf import settings


def tts_cache_dir() -> Path:
    path = Path(settings.MEDIA_ROOT) / "santa_tts"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _cache_filename(text: str, mood: str) -> str:
    digest = hashlib.sha256(f"{mood}:{text}".encode("utf-8")).hexdigest()[:16]
    return f"santa-{digest}.mp3"


def _response_error_code(response) -> str:
    """Read a safe provider error code without logging response bodies or keys."""
    try:
        data = response.json()
        error = data.get("error") if isinstance(data, dict) else None
        code = ""
        if isinstance(error, dict):
            code = error.get("code") or error.get("type") or ""
        return str(code)[:40]
    except Exception:
        return ""


def synthesize_santa_speech(text: str, mood: str = "warm") -> dict:
    """
    Returns `{ok, provider, cached, audio_bytes, filename, message}`.
    Does NOT silently substitute a robotic voice when credentials are absent.
    """
    file_name = _cache_filename(text, mood)
    out_path = tts_cache_dir() / file_name

    if out_path.exists() and out_path.stat().st_size > 0:
        return {
            "ok": True,
            "provider": "cache",
            "cached": True,
            "audio_bytes": out_path.read_bytes(),
            "filename": file_name,
            "message": "Served from server TTS cache.",
        }

    audio_bytes: Optional[bytes] = None
    provider = ""
    attempted: list[str] = []
    failures: list[str] = []

    if settings.ELEVENLABS_API_KEY and settings.ELEVENLABS_VOICE_ID:
        attempted.append("elevenlabs")
        try:
            stability = 0.42 if mood in {"happy", "celebrating"} else 0.56
            url = (
                f"https://api.elevenlabs.io/v1/text-to-speech/"
                f"{settings.ELEVENLABS_VOICE_ID}?output_format=mp3_44100_128"
            )
            with httpx.Client(timeout=12.0) as client:
                resp = client.post(
                    url,
                    headers={"xi-api-key": settings.ELEVENLABS_API_KEY, "Content-Type": "application/json"},
                    json={
                        "text": text,
                        "model_id": "eleven_multilingual_v2",
                        "voice_settings": {"stability": stability, "similarity_boost": 0.78, "use_speaker_boost": True},
                    },
                )
                if resp.status_code == 200 and resp.content:
                    audio_bytes = resp.content
                    provider = "elevenlabs"
                else:
                    code = _response_error_code(resp)
                    failures.append(
                        f"elevenlabs HTTP {resp.status_code}" + (f" ({code})" if code else "")
                    )
        except Exception as exc:
            failures.append(f"elevenlabs {type(exc).__name__}")

    if audio_bytes is None and settings.OPENAI_API_KEY:
        attempted.append("openai")
        try:
            with httpx.Client(timeout=12.0) as client:
                body = {
                    "model": settings.OPENAI_TTS_MODEL,
                    "voice": settings.OPENAI_TTS_VOICE,
                    "input": text,
                    "response_format": "mp3",
                }
                if settings.OPENAI_TTS_MODEL == "gpt-4o-mini-tts":
                    body["instructions"] = (
                        f"Speak as a warm, deep, friendly Santa Claus in a {mood} tone. "
                        "Use clear natural English storytelling."
                    )
                resp = client.post(
                    "https://api.openai.com/v1/audio/speech",
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}", "Content-Type": "application/json"},
                    json=body,
                )
                if resp.status_code == 200 and resp.content:
                    audio_bytes = resp.content
                    provider = "openai"
                else:
                    code = _response_error_code(resp)
                    failures.append(
                        f"openai HTTP {resp.status_code}" + (f" ({code})" if code else "")
                    )
        except Exception as exc:
            failures.append(f"openai {type(exc).__name__}")

    if audio_bytes:
        out_path.write_bytes(audio_bytes)
        return {
            "ok": True,
            "provider": provider,
            "cached": False,
            "audio_bytes": audio_bytes,
            "filename": file_name,
            "message": f"Generated with {provider} TTS and cached.",
        }

    if attempted:
        return {
            "ok": False,
            "provider": provider or attempted[0],
            "cached": False,
            "audio_bytes": None,
            "filename": file_name,
            "message": "TTS provider request failed: " + ("; ".join(failures) or "no audio returned") + ".",
        }

    return {
        "ok": False,
        "provider": "unconfigured",
        "cached": False,
        "audio_bytes": None,
        "filename": file_name,
        "message": "No TTS provider credentials configured. Set ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID or OPENAI_API_KEY on the server.",
    }

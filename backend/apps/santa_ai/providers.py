"""
Provider-independent LLM adapter (Groq, OpenAI, or verified script fallback)
with optional Langfuse observability hooks (never sends personal player data).
"""
import json
import logging
import os
import re
from typing import Optional

from django.conf import settings

from .schemas import MoodType

logger = logging.getLogger("apps.santa_ai.providers")


def _sanitize_error(exc: Exception, secret: str = "") -> str:
    """Return a concise, secret-safe error message for server logs."""
    msg = str(exc) or exc.__class__.__name__
    if secret and len(secret) >= 6:
        msg = msg.replace(secret, "[REDACTED]")
    msg = re.sub(r"(gsk_|sk-|AIza)[A-Za-z0-9_\-]{8,}", "[REDACTED]", msg)
    msg = re.sub(r"\s+", " ", msg).strip()
    return msg[:300]


def _create_langfuse_trace(name: str, metadata: dict):
    """Optional Langfuse trace; silently no-ops when unconfigured."""
    pub = os.getenv("LANGFUSE_PUBLIC_KEY", "").strip()
    sec = os.getenv("LANGFUSE_SECRET_KEY", "").strip()
    if not (pub and sec):
        return None
    try:  # pragma: no cover
        from langfuse import Langfuse

        client = Langfuse(
            public_key=pub,
            secret_key=sec,
            host=os.getenv("LANGFUSE_HOST", "https://cloud.langfuse.com"),
        )
        return client.trace(name=name, metadata=metadata)
    except Exception:
        return None


def _safe_extract_json(raw: str) -> Optional[dict]:
    if not raw:
        return None
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.IGNORECASE | re.DOTALL).strip()
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, flags=re.DOTALL)
        if match:
            try:
                parsed = json.loads(match.group(0))
                return parsed if isinstance(parsed, dict) else None
            except json.JSONDecodeError:
                return None
    return None


def _call_groq(system_prompt: str, user_prompt: str) -> Optional[dict]:
    api_key = settings.GROQ_API_KEY
    model = settings.GROQ_MODEL
    if not api_key:
        logger.debug("Skipping provider=groq model=%s: GROQ_API_KEY not configured", model)
        return None
    try:
        from groq import Groq

        client = Groq(api_key=api_key, timeout=settings.LLM_TIMEOUT_SECONDS)
        req_kwargs = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.5,
            "max_tokens": max(settings.LLM_MAX_TOKENS, 500) if "gpt-oss" in model.lower() else settings.LLM_MAX_TOKENS,
            "response_format": {"type": "json_object"},
        }
        if "gpt-oss" in model.lower():
            req_kwargs["reasoning_effort"] = "low"
        completion = client.chat.completions.create(**req_kwargs)
        choice = completion.choices[0]
        content = choice.message.content or ""
        parsed = _safe_extract_json(content)
        if parsed is None:
            logger.warning(
                "Santa LLM invalid JSON response provider=groq model=%s finish_reason=%s content_len=%d",
                model,
                getattr(choice, "finish_reason", "unknown"),
                len(content),
            )
        return parsed
    except Exception as exc:
        logger.warning(
            "Santa LLM error provider=groq model=%s exc_type=%s message=%s",
            model,
            type(exc).__name__,
            _sanitize_error(exc, api_key),
        )
        return None


def _call_openai(system_prompt: str, user_prompt: str) -> Optional[dict]:
    api_key = settings.OPENAI_API_KEY
    model = settings.OPENAI_MODEL
    if not api_key:
        logger.debug("Skipping provider=openai model=%s: OPENAI_API_KEY not configured", model)
        return None
    try:
        from openai import OpenAI

        client = OpenAI(api_key=api_key, timeout=settings.LLM_TIMEOUT_SECONDS)
        completion = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.5,
            max_tokens=settings.LLM_MAX_TOKENS,
            response_format={"type": "json_object"},
        )
        choice = completion.choices[0]
        content = choice.message.content or ""
        parsed = _safe_extract_json(content)
        if parsed is None:
            logger.warning(
                "Santa LLM invalid JSON response provider=openai model=%s finish_reason=%s content_len=%d",
                model,
                getattr(choice, "finish_reason", "unknown"),
                len(content),
            )
        return parsed
    except Exception as exc:
        logger.warning(
            "Santa LLM error provider=openai model=%s exc_type=%s message=%s",
            model,
            type(exc).__name__,
            _sanitize_error(exc, api_key),
        )
        return None


def generate_santa_reply(
    *,
    system_prompt: str,
    user_prompt: str,
    fallback_text: str,
    fallback_mood: MoodType = "warm",
    level_id: str = "first-echo",
    dialogue_type: str = "hint",
) -> tuple[str, MoodType, str]:
    """
    Returns `(text, mood, provider_name)`.
    Falls back safely to verified game-accurate dialogue whenever no LLM key
    is configured or an upstream API times out / returns invalid JSON.
    """
    trace = _create_langfuse_trace(
        name="santa_dialogue",
        metadata={"level_id": level_id, "dialogue_type": dialogue_type},
    )

    preferred = settings.LLM_PROVIDER
    order = (
        ["groq", "openai"]
        if preferred == "auto"
        else [preferred]
    )

    valid_moods = {"warm", "worried", "encouraging", "thinking", "happy", "celebrating"}

    for provider in order:
        result = _call_groq(system_prompt, user_prompt) if provider == "groq" else (
            _call_openai(system_prompt, user_prompt) if provider == "openai" else None
        )
        if not result:
            continue
        raw_text = str(result.get("text", "")).strip()
        raw_mood = str(result.get("mood", fallback_mood)).strip().lower()
        mood: MoodType = raw_mood if raw_mood in valid_moods else fallback_mood
        if 8 <= len(raw_text) <= 560:
            if trace:  # pragma: no cover
                try:
                    trace.update(output={"provider": provider, "mood": mood})
                except Exception:
                    pass
            return raw_text, mood, provider
        logger.warning(
            "Santa LLM reply rejected by length check provider=%s model=%s text_len=%d",
            provider,
            settings.GROQ_MODEL if provider == "groq" else settings.OPENAI_MODEL,
            len(raw_text),
        )

    return fallback_text, fallback_mood, "script-fallback"

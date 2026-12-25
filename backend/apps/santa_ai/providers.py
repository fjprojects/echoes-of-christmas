"""
Provider-independent LLM adapter (Groq, OpenAI, or verified script fallback)
with optional Langfuse observability hooks (never sends personal player data).
"""
import json
import os
import re
from typing import Optional

from django.conf import settings

from .schemas import MoodType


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
    if not api_key:
        return None
    try:
        from groq import Groq

        client = Groq(api_key=api_key, timeout=settings.LLM_TIMEOUT_SECONDS)
        completion = client.chat.completions.create(
            model=settings.GROQ_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.5,
            max_tokens=settings.LLM_MAX_TOKENS,
            response_format={"type": "json_object"},
        )
        content = completion.choices[0].message.content or ""
        return _safe_extract_json(content)
    except Exception:
        return None


def _call_openai(system_prompt: str, user_prompt: str) -> Optional[dict]:
    api_key = settings.OPENAI_API_KEY
    if not api_key:
        return None
    try:
        from openai import OpenAI

        client = OpenAI(api_key=api_key, timeout=settings.LLM_TIMEOUT_SECONDS)
        completion = client.chat.completions.create(
            model=settings.OPENAI_MODEL,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.5,
            max_tokens=settings.LLM_MAX_TOKENS,
            response_format={"type": "json_object"},
        )
        content = completion.choices[0].message.content or ""
        return _safe_extract_json(content)
    except Exception:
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
        if 8 <= len(raw_text) <= 380:
            if trace:  # pragma: no cover
                try:
                    trace.update(output={"provider": provider, "mood": mood})
                except Exception:
                    pass
            return raw_text, mood, provider

    return fallback_text, fallback_mood, "script-fallback"

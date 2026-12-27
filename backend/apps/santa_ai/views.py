import hashlib

from django.core.cache import cache
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from pydantic import ValidationError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.game_sessions.models import GameSession

from .agent import run_santa_agent
from .catalog import LEVEL_CATALOG
from .models import DialogueCache, SantaConversation
from .schemas import HintRequest, SantaDialogueRequest, VoiceRequest
from .tts import synthesize_santa_speech


def _get_session_or_none(session_id: str | None):
    if not session_id:
        return None
    try:
        return GameSession.objects.filter(id=session_id).first()
    except Exception:
        return None


def _get_conversation_history(session, limit: int = 8) -> list[dict]:
    """Return recent turns oldest-first so Santa can remember earlier questions."""
    if not session:
        return []
    rows = list(
        SantaConversation.objects.filter(session=session).order_by("-created_at")[:limit]
    )
    rows.reverse()
    return [
        {
            "role": row.role,
            "text": row.text,
            "level_id": row.level_id,
            "provider": row.provider,
        }
        for row in rows
    ]


def _live_ai_flag(provider: str) -> bool:
    return provider in {"groq", "openai"}


# Bump when the AI prompt/rules change so stale live replies are not replayed.
PROMPT_CACHE_VERSION = "2026-12-26-v3"


def _make_cache_key(req: SantaDialogueRequest) -> str:
    if req.type == "encouragement":
        # Reactions depend on the exact board state (echoes, gates, plates, bells).
        progress = req.progress
        state_bits = "|".join(
            [
                req.progress_tag,
                str(progress.turn),
                str(progress.echo_count),
                str(progress.melody_progress),
                str(progress.mistakes),
                ",".join(f"{k}={int(v)}" for k, v in sorted(progress.gates_open.items())),
                ",".join(f"{k}={int(v)}" for k, v in sorted(progress.plates_active.items())),
                ",".join(f"{k}={int(v)}" for k, v in sorted(progress.switches_latched.items())),
            ]
        )
        base = f"{PROMPT_CACHE_VERSION}|{req.level_id}|{req.type}|{req.guidance_mode}|{state_bits}"
    else:
        base = (
            f"{PROMPT_CACHE_VERSION}|{req.level_id}|{req.type}|{req.progress_tag}|"
            f"{req.guidance_mode}|{req.progress.melody_progress}|{req.progress.mistakes}"
        )
    digest = hashlib.sha256(base.encode("utf-8")).hexdigest()[:24]
    return f"santa:{digest}"


def _persist_conversation(session, req: SantaDialogueRequest, resp_data: dict):
    if not session:
        return
    if req.question:
        SantaConversation.objects.create(
            session=session,
            level_id=req.level_id,
            role="player",
            text=req.question,
            mood="warm",
            provider="player",
        )
    SantaConversation.objects.create(
        session=session,
        level_id=req.level_id,
        role="santa",
        text=resp_data["text"],
        mood=resp_data["mood"],
        provider=resp_data["provider"],
        tools_used=resp_data["tools_used"],
    )


class SantaDialogueView(APIView):
    throttle_scope = "santa"

    def post(self, request):
        try:
            req = SantaDialogueRequest.model_validate(request.data)
        except ValidationError as exc:
            return Response({"error": "Invalid request payload.", "details": exc.errors()}, status=status.HTTP_400_BAD_REQUEST)

        if req.level_id not in LEVEL_CATALOG:
            return Response({"error": "Unknown level_id."}, status=status.HTTP_400_BAD_REQUEST)

        session = _get_session_or_none(req.session_id)
        cacheable = req.type in {"title", "intro", "victory", "campaignVictory", "encouragement"} and not req.question
        cache_key = _make_cache_key(req) if cacheable else ""

        if cacheable:
            cached_mem = cache.get(cache_key)
            if cached_mem and _live_ai_flag(str(cached_mem.get("provider", ""))):
                cached_mem["cached"] = True
                cached_mem["is_live_ai"] = True
                return Response(cached_mem)
            db_hit = DialogueCache.objects.filter(cache_key=cache_key).first()
            if db_hit and _live_ai_flag(db_hit.provider):
                db_hit.hit_count += 1
                db_hit.save(update_fields=["hit_count", "updated_at"])
                payload = {
                    "text": db_hit.text,
                    "mood": db_hit.mood,
                    "provider": db_hit.provider,
                    "is_live_ai": True,
                    "cached": True,
                    "guidance_level": req.guidance_mode,
                    "tools_used": [],
                    "voice_clip_key": "",
                    "disclaimer": "Santa can only read game state and suggest ideas.",
                }
                cache.set(cache_key, payload, timeout=300)
                return Response(payload)

        history = _get_conversation_history(session)
        result = run_santa_agent(req, history=history)
        payload = result.model_dump()

        if cacheable and _live_ai_flag(str(payload.get("provider", ""))):
            cache.set(cache_key, payload, timeout=300)
            DialogueCache.objects.update_or_create(
                cache_key=cache_key,
                defaults={
                    "level_id": req.level_id,
                    "dialogue_type": req.type,
                    "text": payload["text"],
                    "mood": payload["mood"],
                    "provider": payload["provider"],
                },
            )

        _persist_conversation(session, req, payload)
        return Response(payload)


class SantaHintView(APIView):
    throttle_scope = "santa"

    def post(self, request):
        try:
            hint_req = HintRequest.model_validate(request.data)
        except ValidationError as exc:
            return Response({"error": "Invalid hint request.", "details": exc.errors()}, status=status.HTTP_400_BAD_REQUEST)

        if hint_req.level_id not in LEVEL_CATALOG:
            return Response({"error": "Unknown level_id."}, status=status.HTTP_400_BAD_REQUEST)

        req = SantaDialogueRequest(
            session_id=hint_req.session_id,
            level_id=hint_req.level_id,
            type="hint",
            guidance_mode=hint_req.guidance_mode,
            progress=hint_req.progress,
        )
        session = _get_session_or_none(hint_req.session_id)
        result = run_santa_agent(req, history=_get_conversation_history(session))
        payload = result.model_dump()
        _persist_conversation(session, req, payload)
        return Response(payload)


class SantaAskView(APIView):
    throttle_scope = "santa"

    def post(self, request):
        data = dict(request.data)
        data["type"] = "question"
        try:
            req = SantaDialogueRequest.model_validate(data)
        except ValidationError as exc:
            return Response({"error": "Invalid question payload.", "details": exc.errors()}, status=status.HTTP_400_BAD_REQUEST)

        if not req.question:
            return Response({"error": "Please enter a question for Santa."}, status=status.HTTP_400_BAD_REQUEST)
        if req.level_id not in LEVEL_CATALOG:
            return Response({"error": "Unknown level_id."}, status=status.HTTP_400_BAD_REQUEST)

        session = _get_session_or_none(req.session_id)
        result = run_santa_agent(req, history=_get_conversation_history(session))
        payload = result.model_dump()
        _persist_conversation(session, req, payload)
        return Response(payload)


class SantaVoiceView(APIView):
    throttle_scope = "santa"

    def post(self, request):
        try:
            voice_req = VoiceRequest.model_validate(request.data)
        except ValidationError as exc:
            return Response({"error": "Invalid voice request.", "details": exc.errors()}, status=status.HTTP_400_BAD_REQUEST)

        tts_result = synthesize_santa_speech(text=voice_req.text, mood=voice_req.mood)
        if not tts_result["ok"]:
            return Response(
                {
                    "ok": False,
                    "provider": tts_result["provider"],
                    "message": tts_result["message"],
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        response = HttpResponse(tts_result["audio_bytes"], content_type="audio/mpeg")
        response["X-Santa-TTS-Provider"] = tts_result["provider"]
        response["X-Santa-TTS-Cached"] = "1" if tts_result["cached"] else "0"
        return response


class SantaConversationHistoryView(APIView):
    throttle_scope = "sessions"

    def get(self, request, session_id):
        session = get_object_or_404(GameSession, id=session_id)
        rows = [
            {
                "role": msg.role,
                "level_id": msg.level_id,
                "text": msg.text,
                "mood": msg.mood,
                "provider": msg.provider,
                "tools_used": msg.tools_used,
                "created_at": msg.created_at.isoformat(),
            }
            for msg in session.conversations.all()[:50]
        ]
        return Response({"session_id": str(session.id), "messages": rows})

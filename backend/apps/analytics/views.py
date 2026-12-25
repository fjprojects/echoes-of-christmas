from django.conf import settings
from django.core.cache import cache
from django.db import connection
from django.db.models import Avg, Count
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.game_sessions.models import GameSession, LevelCompletion
from apps.santa_ai.models import DialogueCache, SantaConversation


class HealthCheckView(APIView):
    throttle_scope = None

    def get(self, request):
        db_ok = True
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
        except Exception:
            db_ok = False

        cache_ok = True
        try:
            cache.set("eoc:health", "ok", timeout=10)
            cache_ok = cache.get("eoc:health") == "ok"
        except Exception:
            cache_ok = False

        llm_configured = bool(settings.GROQ_API_KEY or settings.OPENAI_API_KEY)
        tts_configured = bool(
            (settings.ELEVENLABS_API_KEY and settings.ELEVENLABS_VOICE_ID)
            or settings.OPENAI_API_KEY
        )

        payload = {
            "status": "ok" if (db_ok and cache_ok) else "degraded",
            "database": {"ok": db_ok, "backend": settings.ACTIVE_DB_BACKEND},
            "cache": {"ok": cache_ok, "backend": settings.ACTIVE_CACHE_BACKEND},
            "ai": {
                "llmConfigured": llm_configured,
                "ttsConfigured": tts_configured,
                "provider": (
                    "groq"
                    if settings.GROQ_API_KEY
                    else ("openai" if settings.OPENAI_API_KEY else "script-fallback")
                ),
            },
        }
        return Response(payload, status=status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE)


class AnalyticsSummaryView(APIView):
    throttle_scope = "sessions"

    def get(self, request):
        by_level = list(
            LevelCompletion.objects.values("level_id", "level_number")
            .annotate(
                completions=Count("id"),
                avg_turns=Avg("turns_taken"),
                avg_echoes=Avg("echoes_used"),
            )
            .order_by("level_number")
        )
        return Response(
            {
                "sessions": GameSession.objects.count(),
                "totalCompletions": LevelCompletion.objects.count(),
                "santaMessages": SantaConversation.objects.count(),
                "cachedDialogues": DialogueCache.objects.count(),
                "levels": by_level,
            }
        )

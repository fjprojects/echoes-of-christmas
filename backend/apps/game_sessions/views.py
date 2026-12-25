from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.santa_ai.catalog import LEVEL_CATALOG

from .models import (
    GameEvent,
    GameSession,
    LevelCompletion,
    PlayerProgress,
    PlayerStatistics,
)
from .serializers import (
    GameEventSerializer,
    GameSessionSerializer,
    LevelCompletionSerializer,
    PlayerProgressSerializer,
    PlayerStatisticsSerializer,
)


class SessionListCreateView(APIView):
    throttle_scope = "sessions"

    def post(self, request):
        guidance_mode = str(request.data.get("guidance_mode", "normal")).strip().lower()
        if guidance_mode not in {"normal", "extra", "beginner"}:
            return Response(
                {"error": "Invalid guidance_mode. Use normal, extra, or beginner."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        with transaction.atomic():
            session = GameSession.objects.create(guidance_mode=guidance_mode)
            PlayerProgress.objects.create(session=session)
            PlayerStatistics.objects.create(session=session)
        return Response(GameSessionSerializer(session).data, status=status.HTTP_201_CREATED)


class SessionDetailView(APIView):
    throttle_scope = "sessions"

    def get(self, request, session_id):
        session = get_object_or_404(GameSession, id=session_id)
        return Response(GameSessionSerializer(session).data)

    def patch(self, request, session_id):
        session = get_object_or_404(GameSession, id=session_id)
        guidance_mode = request.data.get("guidance_mode")
        if guidance_mode is not None:
            if guidance_mode not in {"normal", "extra", "beginner"}:
                return Response(
                    {"error": "Invalid guidance_mode."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            session.guidance_mode = guidance_mode
            session.save(update_fields=["guidance_mode", "updated_at"])
        return Response(GameSessionSerializer(session).data)


class SessionProgressView(APIView):
    throttle_scope = "sessions"

    def get(self, request, session_id):
        session = get_object_or_404(GameSession, id=session_id)
        progress, _ = PlayerProgress.objects.get_or_create(session=session)
        return Response(PlayerProgressSerializer(progress).data)

    def put(self, request, session_id):
        session = get_object_or_404(GameSession, id=session_id)
        progress, _ = PlayerProgress.objects.get_or_create(session=session)
        serializer = PlayerProgressSerializer(progress, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class SessionCompleteLevelView(APIView):
    throttle_scope = "sessions"

    def post(self, request, session_id):
        session = get_object_or_404(GameSession, id=session_id)
        serializer = LevelCompletionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        level_meta = LEVEL_CATALOG[data["level_id"]]

        with transaction.atomic():
            completion, created = LevelCompletion.objects.update_or_create(
                session=session,
                level_id=data["level_id"],
                defaults={
                    "level_number": level_meta["number"],
                    "turns_taken": data["turns_taken"],
                    "echoes_used": data["echoes_used"],
                    "rewinds_used": data.get("rewinds_used", 0),
                    "duration_seconds": data.get("duration_seconds", 0),
                },
            )
            stats, _ = PlayerStatistics.objects.get_or_create(session=session)
            all_completions = LevelCompletion.objects.filter(session=session)
            stats.levels_completed = all_completions.count()
            stats.total_turns = sum(c.turns_taken for c in all_completions)
            stats.total_echoes = sum(c.echoes_used for c in all_completions)
            stats.total_rewinds = sum(c.rewinds_used for c in all_completions)
            stats.save()

            GameEvent.objects.create(
                session=session,
                level_id=data["level_id"],
                event_type="level_complete",
                payload={"turns": data["turns_taken"], "echoes": data["echoes_used"]},
            )

        return Response(
            {
                "completion": LevelCompletionSerializer(completion).data,
                "stats": PlayerStatisticsSerializer(stats).data,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class SessionEventsView(APIView):
    throttle_scope = "sessions"

    def get(self, request, session_id):
        session = get_object_or_404(GameSession, id=session_id)
        events = session.events.all()[:25]
        return Response(GameEventSerializer(events, many=True).data)

    def post(self, request, session_id):
        session = get_object_or_404(GameSession, id=session_id)
        serializer = GameEventSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event = serializer.save(session=session)
        stats, _ = PlayerStatistics.objects.get_or_create(session=session)
        if event.event_type in {"mistake", "melody_reset"}:
            stats.total_mistakes += 1
            stats.save(update_fields=["total_mistakes", "updated_at"])
        elif event.event_type == "rewind":
            stats.total_rewinds += 1
            stats.save(update_fields=["total_rewinds", "updated_at"])
        elif event.event_type == "hint_request":
            stats.hints_requested += 1
            stats.save(update_fields=["hints_requested", "updated_at"])
        return Response(GameEventSerializer(event).data, status=status.HTTP_201_CREATED)


class SessionStatsView(APIView):
    throttle_scope = "sessions"

    def get(self, request, session_id):
        session = get_object_or_404(GameSession, id=session_id)
        stats, _ = PlayerStatistics.objects.get_or_create(session=session)
        return Response(PlayerStatisticsSerializer(stats).data)

from rest_framework import serializers

from apps.santa_ai.catalog import LEVEL_CATALOG

from .models import (
    GameEvent,
    GameSession,
    LevelCompletion,
    PlayerProgress,
    PlayerStatistics,
)


class PlayerProgressSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlayerProgress
        fields = [
            "current_level_id",
            "current_level_index",
            "turn_count",
            "echo_count",
            "melody_progress",
            "attempts",
            "rewinds",
            "mistakes",
            "time_spent_seconds",
            "updated_at",
        ]
        read_only_fields = ["updated_at"]

    def validate_current_level_id(self, value: str) -> str:
        if value not in LEVEL_CATALOG:
            raise serializers.ValidationError("Unknown level ID.")
        return value

    def validate_current_level_index(self, value: int) -> int:
        if value >= len(LEVEL_CATALOG):
            raise serializers.ValidationError("Level index out of range.")
        return value


class PlayerStatisticsSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlayerStatistics
        fields = [
            "total_turns",
            "total_echoes",
            "total_rewinds",
            "total_mistakes",
            "hints_requested",
            "levels_completed",
            "updated_at",
        ]


class LevelCompletionSerializer(serializers.ModelSerializer):
    class Meta:
        model = LevelCompletion
        fields = [
            "level_id",
            "level_number",
            "turns_taken",
            "echoes_used",
            "rewinds_used",
            "duration_seconds",
            "completed_at",
        ]
        read_only_fields = ["level_number", "completed_at"]

    def validate_level_id(self, value: str) -> str:
        if value not in LEVEL_CATALOG:
            raise serializers.ValidationError("Unknown level ID.")
        return value

    def validate(self, attrs):
        level = LEVEL_CATALOG[attrs["level_id"]]
        min_turns = level.get("min_theoretical_turns", 1)
        if attrs["turns_taken"] < min_turns:
            raise serializers.ValidationError(
                {"turns_taken": f"Impossible turn count for {level['title']}."}
            )
        return attrs


class GameEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = GameEvent
        fields = ["id", "level_id", "event_type", "payload", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_level_id(self, value: str) -> str:
        if value not in LEVEL_CATALOG:
            raise serializers.ValidationError("Unknown level ID.")
        return value


class GameSessionSerializer(serializers.ModelSerializer):
    progress = PlayerProgressSerializer(read_only=True)
    stats = PlayerStatisticsSerializer(read_only=True)
    completions = LevelCompletionSerializer(many=True, read_only=True)

    class Meta:
        model = GameSession
        fields = [
            "id",
            "guidance_mode",
            "is_active",
            "created_at",
            "updated_at",
            "progress",
            "stats",
            "completions",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

"""Structured models for anonymous game sessions, progress, stats, and events."""
import uuid

from django.db import models


class GameSession(models.Model):
    GUIDANCE_CHOICES = [
        ("normal", "Normal guidance"),
        ("extra", "Extra guidance"),
        ("beginner", "Beginner-friendly hints"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    guidance_mode = models.CharField(max_length=16, choices=GUIDANCE_CHOICES, default="normal")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        return f"Session {self.id}"


class PlayerProgress(models.Model):
    session = models.OneToOneField(GameSession, on_delete=models.CASCADE, related_name="progress")
    current_level_id = models.CharField(max_length=64, default="first-echo")
    current_level_index = models.PositiveSmallIntegerField(default=0)
    turn_count = models.PositiveIntegerField(default=0)
    echo_count = models.PositiveSmallIntegerField(default=0)
    melody_progress = models.PositiveSmallIntegerField(default=0)
    attempts = models.PositiveIntegerField(default=1)
    rewinds = models.PositiveIntegerField(default=0)
    mistakes = models.PositiveIntegerField(default=0)
    time_spent_seconds = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"{self.session_id} @ {self.current_level_id}"


class LevelCompletion(models.Model):
    session = models.ForeignKey(GameSession, on_delete=models.CASCADE, related_name="completions")
    level_id = models.CharField(max_length=64)
    level_number = models.PositiveSmallIntegerField()
    turns_taken = models.PositiveIntegerField()
    echoes_used = models.PositiveSmallIntegerField()
    rewinds_used = models.PositiveIntegerField(default=0)
    duration_seconds = models.PositiveIntegerField(default=0)
    completed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("session", "level_id")
        ordering = ["level_number", "completed_at"]

    def __str__(self) -> str:
        return f"{self.session_id} completed {self.level_id}"


class PlayerStatistics(models.Model):
    session = models.OneToOneField(GameSession, on_delete=models.CASCADE, related_name="stats")
    total_turns = models.PositiveIntegerField(default=0)
    total_echoes = models.PositiveIntegerField(default=0)
    total_rewinds = models.PositiveIntegerField(default=0)
    total_mistakes = models.PositiveIntegerField(default=0)
    hints_requested = models.PositiveIntegerField(default=0)
    levels_completed = models.PositiveSmallIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"Stats for {self.session_id}"


class GameEvent(models.Model):
    EVENT_TYPES = [
        ("level_start", "Level Start"),
        ("move", "Move"),
        ("mistake", "Mistake"),
        ("rewind", "Rewind"),
        ("bell_rung", "Bell Rung"),
        ("melody_reset", "Melody Reset"),
        ("gate_open", "Gate Open"),
        ("hint_request", "Hint Request"),
        ("level_complete", "Level Complete"),
        ("campaign_complete", "Campaign Complete"),
    ]

    session = models.ForeignKey(GameSession, on_delete=models.CASCADE, related_name="events")
    level_id = models.CharField(max_length=64)
    event_type = models.CharField(max_length=32, choices=EVENT_TYPES)
    payload = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["session", "level_id", "event_type"]),
        ]

    def __str__(self) -> str:
        return f"{self.event_type} ({self.level_id})"

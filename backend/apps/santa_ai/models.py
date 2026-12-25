from django.db import models

from apps.game_sessions.models import GameSession


class SantaConversation(models.Model):
    ROLE_CHOICES = [
        ("player", "Player"),
        ("santa", "Santa"),
    ]

    session = models.ForeignKey(
        GameSession,
        on_delete=models.CASCADE,
        related_name="conversations",
        null=True,
        blank=True,
    )
    level_id = models.CharField(max_length=64, default="first-echo")
    role = models.CharField(max_length=16, choices=ROLE_CHOICES)
    text = models.TextField()
    mood = models.CharField(max_length=32, default="warm")
    provider = models.CharField(max_length=32, default="script-fallback")
    tools_used = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self) -> str:
        return f"{self.role} ({self.level_id}): {self.text[:40]}"


class DialogueCache(models.Model):
    cache_key = models.CharField(max_length=128, unique=True)
    level_id = models.CharField(max_length=64)
    dialogue_type = models.CharField(max_length=32)
    text = models.TextField()
    mood = models.CharField(max_length=32, default="warm")
    provider = models.CharField(max_length=32, default="script-fallback")
    hit_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self) -> str:
        return f"{self.cache_key} ({self.provider})"

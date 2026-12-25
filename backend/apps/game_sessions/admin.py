from django.contrib import admin

from .models import (
    GameEvent,
    GameSession,
    LevelCompletion,
    PlayerProgress,
    PlayerStatistics,
)

admin.site.register(GameSession)
admin.site.register(PlayerProgress)
admin.site.register(LevelCompletion)
admin.site.register(PlayerStatistics)
admin.site.register(GameEvent)

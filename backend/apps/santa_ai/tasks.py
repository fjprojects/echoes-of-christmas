"""Optional Celery background tasks for speech pre-generation and analytics."""
try:
    from celery import shared_task
except ImportError:  # pragma: no cover
    def shared_task(fn):
        return fn

from .tts import synthesize_santa_speech


@shared_task
def generate_speech_asset_task(text: str, mood: str = "warm") -> dict:
    """Pre-generate and cache a Santa MP3 clip asynchronously."""
    result = synthesize_santa_speech(text=text, mood=mood)
    return {
        "ok": result["ok"],
        "provider": result["provider"],
        "cached": result["cached"],
        "filename": result["filename"],
    }


@shared_task
def aggregate_session_analytics_task() -> dict:
    from apps.game_sessions.models import GameSession, LevelCompletion

    return {
        "sessions": GameSession.objects.count(),
        "completions": LevelCompletion.objects.count(),
    }

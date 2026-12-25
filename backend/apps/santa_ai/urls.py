from django.urls import path

from .views import (
    SantaAskView,
    SantaConversationHistoryView,
    SantaDialogueView,
    SantaHintView,
    SantaVoiceView,
)

urlpatterns = [
    path("dialogue/", SantaDialogueView.as_view(), name="santa-dialogue"),
    path("hint/", SantaHintView.as_view(), name="santa-hint"),
    path("ask/", SantaAskView.as_view(), name="santa-ask"),
    path("voice/", SantaVoiceView.as_view(), name="santa-voice"),
    path("conversations/<uuid:session_id>/", SantaConversationHistoryView.as_view(), name="santa-history"),
]

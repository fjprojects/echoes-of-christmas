from django.urls import path

from .views import (
    SessionCompleteLevelView,
    SessionDetailView,
    SessionEventsView,
    SessionListCreateView,
    SessionProgressView,
    SessionStatsView,
)

urlpatterns = [
    path("", SessionListCreateView.as_view(), name="session-create"),
    path("<uuid:session_id>/", SessionDetailView.as_view(), name="session-detail"),
    path("<uuid:session_id>/progress/", SessionProgressView.as_view(), name="session-progress"),
    path("<uuid:session_id>/complete/", SessionCompleteLevelView.as_view(), name="session-complete"),
    path("<uuid:session_id>/events/", SessionEventsView.as_view(), name="session-events"),
    path("<uuid:session_id>/stats/", SessionStatsView.as_view(), name="session-stats"),
]

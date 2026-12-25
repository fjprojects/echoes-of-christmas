from django.urls import path

from .views import AnalyticsSummaryView, HealthCheckView

urlpatterns = [
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("analytics/summary/", AnalyticsSummaryView.as_view(), name="analytics-summary"),
]

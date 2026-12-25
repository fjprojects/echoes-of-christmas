from pathlib import Path

from django.contrib import admin
from django.http import HttpResponse
from django.urls import include, path

OPENAPI_PATH = Path(__file__).resolve().parent.parent / "openapi.yaml"


def openapi_schema_view(request):
    return HttpResponse(OPENAPI_PATH.read_text(encoding="utf-8"), content_type="application/yaml")


def swagger_ui_view(request):
    html = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Echoes of Christmas — API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    SwaggerUIBundle({ url: '/api/openapi.yaml', dom_id: '#swagger-ui' });
  </script>
</body>
</html>"""
    return HttpResponse(html)


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/openapi.yaml", openapi_schema_view, name="openapi-schema"),
    path("api/docs/", swagger_ui_view, name="swagger-docs"),
    path("api/sessions/", include("apps.game_sessions.urls")),
    path("api/santa/", include("apps.santa_ai.urls")),
    path("api/", include("apps.analytics.urls")),
]

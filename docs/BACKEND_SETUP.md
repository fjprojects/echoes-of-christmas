# Echoes of Christmas — Backend & AI Platform Setup

This guide explains how to run the Django backend, AI Santa companion, optional
PostgreSQL/Redis/Celery stack, read-only MCP server, and evaluations.

## Architecture Overview

- **Frontend:** Existing Vite + Vanilla JS + Canvas game (`src/`). Fully playable offline even when the backend is stopped.
- **Backend:** Django + DRF (`backend/`) with three apps:
  - `apps.game_sessions` — anonymous sessions, progress, validated completions, stats, and events.
  - `apps.santa_ai` — Pydantic schemas, 8 read-only tools, LangGraph/state-machine companion agent, adaptive hints, Groq/OpenAI providers, caching, server-side TTS, and Celery tasks.
  - `apps.analytics` — health checks and anonymous aggregate metrics.
- **MCP Server:** `backend/mcp_server.py` (read-only developer inspection tools).

## Local Development (Zero Docker Required)

```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

When `DATABASE_URL` and `REDIS_URL` are unset, Django automatically falls back to
SQLite (`backend/db.sqlite3`) and `LocMemCache`.

Frontend:

```bash
npm install
VITE_API_BASE_URL=http://localhost:8000 npm run dev
```

If `VITE_API_BASE_URL` is omitted, the game runs standalone with prewritten Santa
dialogue and local browser saves.

## Full Stack with Docker Compose (PostgreSQL + Redis + Celery)

```bash
docker compose up --build
```

Services:
- Frontend: http://localhost:8080
- Django API: http://localhost:8000
- Swagger UI: http://localhost:8000/api/docs/
- OpenAPI YAML: http://localhost:8000/api/openapi.yaml
- Postman Collection: `backend/postman_collection.json`

## Environment Variables Requiring Credentials

Never place these in Vite (`VITE_*`) or commit them to GitHub:

| Variable | Purpose | Fallback when unset |
| --- | --- | --- |
| `GROQ_API_KEY` | Primary LLM for AI Santa replies | Verified script fallback |
| `OPENAI_API_KEY` | Secondary LLM + OpenAI TTS | Verified script fallback / 503 on `/voice/` |
| `ELEVENLABS_API_KEY` + `ELEVENLABS_VOICE_ID` | Natural custom Santa TTS | OpenAI TTS or honest 503 |
| `LANGFUSE_PUBLIC_KEY` + `LANGFUSE_SECRET_KEY` | Optional AI request tracing | Disabled |
| `SENTRY_DSN` | Optional error reporting | Disabled |

## Read-Only Developer MCP Server

```bash
python backend/mcp_server.py
```

Exposes `list_levels`, `get_level_rules`, `get_reference_solution`,
`get_campaign_metadata`, and `validate_level_layout`.

## Tests & Evaluations

```bash
# Backend checks & tests
cd backend && python manage.py check && python manage.py test

# Linting & security (when installed)
cd backend && ruff check . && bandit -r apps config mcp_server.py -c pyproject.toml

# Promptfoo evals (with backend running)
npx promptfoo eval -c evals/promptfoo.yaml

# Frontend checks & build
npm test && npm run build
```

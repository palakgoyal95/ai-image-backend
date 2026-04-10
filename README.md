# AI Image Backend

Django REST API for image processing, with a background-removal microservice and an optional React frontend.

## Repo layout

- `api/`, `config/`: Django backend (this repo root)
- `ai-services/`: FastAPI service exposing `POST /remove-bg`
- `ai-frontend/`: React frontend (served by the `frontend` container in Docker)

## Quick start (Docker Compose)

1. Copy env file:
   - Linux/macOS: `cp .env.example .env`
   - Windows (PowerShell): `Copy-Item .env.example .env`
2. Update values in `.env` (at minimum `DJANGO_SECRET_KEY` and any domain-related settings).
3. Start:

```bash
docker compose up --build -d
```

Frontend is served on `FRONTEND_PORT` (default `80`) and proxies `/api` to the Django service.

Important: the Django app keeps job state in memory, so keep it to a single Django worker and a single Django instance unless you move job state into Redis or the database.

## Local development (no Docker)

Backend (Django):

```bash
python -m venv .venv
# Activate venv, then:
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py runserver
```

AI service (FastAPI):

```bash
cd ai-services
python -m venv .venv
# Activate venv, then:
pip install -r requirements.txt
uvicorn app:app --reload --host 127.0.0.1 --port 5000
```

When running locally, ensure `AI_SERVICE_URL` points to the FastAPI endpoint (default: `http://localhost:5000/remove-bg`).

## Deployment

See `DEPLOYMENT.md`.


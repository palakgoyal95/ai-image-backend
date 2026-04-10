# Deployment Guide

This project is ready to deploy in two ways:

1. `docker compose` for a single-host container setup.
2. `systemd` + Nginx for a traditional Linux VPS.

Important limitation: the Django app keeps job state in memory, so keep it to a single Django worker and a single Django instance unless you move `JOB_STORE` into Redis or the database.

## 1. Docker Compose

1. Copy `.env.example` to `.env`.
2. Update the domain-related values in `.env`.
3. Start the stack:

```bash
docker compose up --build -d
```

Services:

- `frontend`: public HTTP entrypoint on `FRONTEND_PORT`, serves the React app, proxies `/api`.
- `django`: internal Gunicorn process on port `8000`.
- `ai-service`: internal FastAPI background-removal service on port `5000`.

Notes:

- The Compose stack keeps Django on one worker on purpose.
- `VITE_API_URL` defaults to `/api`, so the frontend stays same-origin.
- SQLite is stored in the Docker volume mounted at `/app/data`.

## 2. systemd + Nginx

Assume the repo lives at `/srv/ai-image-backend`.

### Django backend

```bash
cd /srv/ai-image-backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py collectstatic --noinput
```

### AI service

```bash
cd /srv/ai-image-backend/ai-services
python3.9 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### Frontend build

```bash
cd /srv/ai-image-backend/ai-frontend
npm ci
VITE_API_URL=/api npm run build
```

### Install services

Copy the files from `deploy/systemd/` into `/etc/systemd/system/`, then run:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now ai-image-ai.service
sudo systemctl enable --now django.service
sudo systemctl enable --now cleanup-temp-files.timer
```

### Install Nginx

Copy `deploy/nginx/ai-image-backend.conf` to `/etc/nginx/sites-available/ai-image-backend`, enable it, test the config, and reload Nginx.

## Recommended environment values

For HTTPS behind Nginx or another reverse proxy, update `.env`:

```env
DJANGO_DEBUG=false
DJANGO_TRUST_X_FORWARDED_PROTO=true
DJANGO_SECURE_SSL_REDIRECT=true
DJANGO_SESSION_COOKIE_SECURE=true
DJANGO_CSRF_COOKIE_SECURE=true
DJANGO_SECURE_HSTS_SECONDS=31536000
DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS=true
DJANGO_SECURE_HSTS_PRELOAD=true
```

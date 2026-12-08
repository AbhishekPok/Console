# Console

A central console for infrastructure, DevSecOps and AI controls. This is **v1, read-only**: it collects
inventory, health and alerts from AWS and Grafana, and shows them behind GitHub login. Guardrails, flags,
write actions and the AI gateway come in later versions (see `docs/wayfinder/easyfiling-console/map.md`).

## Layout

| Path | What |
|---|---|
| `backend/` | FastAPI app: auth (GitHub OAuth, roles), collectors, scheduler, `/api` |
| `frontend/` | React + TypeScript (Vite): Overview, Inventory, Sources, Audit |
| `docs/wayfinder/` | The decision map and tickets |

## Run locally

Needs Python 3.12+ with [uv](https://docs.astral.sh/uv/), and Node 20+.

```bash
# backend, on :8000
cd backend
cp .env.example .env          # then set your GitHub login in ROLE_ASSIGNMENTS and DEV_LOGIN_USER
uv sync
uv run uvicorn app.main:app --reload

# frontend, on :5173 (proxies /api and /auth to :8000)
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and use **Development login**. The `demo` source fills the screens with made-up
data; add `ec2`, `lightsail`, `rds`, `sqs` or `grafana_alerts` to `CONSOLE_ENABLED_COLLECTORS` to read real
sources (AWS through the default credential chain or `CONSOLE_AWS_PROFILE`, read-only permissions).

## Production (single process)

```bash
cd frontend && npm ci && npm run build      # writes frontend/dist, which the backend serves
cd ../backend && uv sync --no-dev
CONSOLE_ENV=production uv run uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Production refuses to start without a 32+ character `CONSOLE_SESSION_SECRET` and the GitHub OAuth settings,
and refuses `CONSOLE_DEV_LOGIN_USER`. Put it behind TLS (and Cloudflare Access); the session cookie is
`Secure` in production.

## Checks

```bash
cd backend && uv run pytest && uv run ruff check .
cd frontend && npm run typecheck
```

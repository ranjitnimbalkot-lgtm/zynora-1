# Installation guide

## Requirements

- Python 3.10+ (tested on 3.14), Node.js 20+, npm 11+
- Java 17+ for Android builds
- 8 GB RAM is sufficient; no GPU needed
- Optional: PostgreSQL, SMTP, S3-compatible storage for production

## Local development (one command)

```bash
cd zynora
./scripts/setup.sh
./scripts/dev.sh
```

`setup.sh` creates `.venv`, installs pinned-range dependencies, copies `.env.example` to
`.env`, applies migrations and installs frontend packages. `dev.sh` starts the API at
`127.0.0.1:8000` and Vite at `127.0.0.1:5173`.

Open the API docs at <http://127.0.0.1:8000/docs> and the app at
<http://127.0.0.1:5173>.

## Manual installation

```bash
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt -r backend/requirements-dev.txt
cp .env.example .env
(cd backend && ../.venv/bin/alembic upgrade head)
(cd frontend && npm install && npm run dev)
.venv/bin/uvicorn app.main:app --app-dir backend --reload --port 8000
```

## Production-style local run (single origin)

```bash
./scripts/build-web.sh
.venv/bin/uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
# visit http://127.0.0.1:8000 — the built SPA, PWA manifest and media are served here
```

For public deployment, terminate TLS in nginx/Caddy and proxy to uvicorn; never expose
the dev server directly. See [DEPLOYMENT.md](DEPLOYMENT.md).

## Persistent data (important for hosting)

All durable state lives in one folder: `zynora/data/`.

```
data/
├─ zynora.db      # SQLite database (dev / small deployments)
└─ uploads/       # local media storage
```

`setup.sh` creates it and runs migrations. `.env.example` points both
`ZYNORA_DATABASE_URL` and `ZYNORA_STORAGE_DIR` there. The folder is intentionally
excluded from Git and from the distribution ZIP — it contains **your real users' data**,
not source code. When you host, mount a persistent volume at `data/` (or point the env
vars at PostgreSQL + S3). Never delete this folder; restart/redeploy is safe.

Existing data from older layouts was migrated here with SQLite's online backup API.
To verify: `sqlite3 data/zynora.db 'select count(*) from users;'`.

## First administrator

Set these **before the first start** in `.env` (or the process environment):

```
ZYNORA_ADMIN_EMAIL=admin@example.com
ZYNORA_ADMIN_PASSWORD=a-long-unique-password
ZYNORA_ADMIN_USERNAME=zynora_admin
```

Startup creates one admin account if it does not exist. Remove the password from `.env`
afterwards. Without these variables, no admin exists — signup never grants admin rights.

## Verifying the installation

```bash
./scripts/test.sh
curl http://127.0.0.1:8000/health
```

## Troubleshooting

- **`alembic` cannot import app**: run it from `backend/` as in the scripts, or use
  `--app-dir backend`.
- **Port already in use**: change ports in `scripts/dev.sh` and the Vite proxy.
- **Uploads rejected**: check file size limits and MIME type in `.env`.
- **Verification token not visible**: SMTP is configured; check your inbox. Tokens are
  only returned in the API response in development/test without SMTP.

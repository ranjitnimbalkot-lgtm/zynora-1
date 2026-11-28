# Deployment guide

## Production checklist

- [ ] `ZYNORA_ENVIRONMENT=production` and a strong `ZYNORA_SECRET_KEY`.
- [ ] PostgreSQL database with restricted role; `alembic upgrade head` applied.
  For a SQLite deployment, mount a **persistent volume** at `/srv/zynora/data` and
  keep `ZYNORA_DATABASE_URL=sqlite:////srv/zynora/data/zynora.db`. Never store the DB
  inside an ephemeral container layer or delete it during redeploys.
- [ ] HTTPS termination (nginx/Caddy/Traefik) with HSTS. Never expose uvicorn directly.
- [ ] `ZYNORA_ALLOWED_ORIGINS` set to your HTTPS origin(s).
- [ ] SMTP configured so verification/reset tokens are emailed, never returned in JSON.
- [ ] Media stored in S3-compatible storage (`ZYNORA_STORAGE_BACKEND=s3`) with backups.
- [ ] Admin credentials supplied at first boot via environment, then removed.
- [ ] Terms of Service and Privacy Policy reviewed by counsel and published.
- [ ] Backups scheduled and a restore drill completed.
- [ ] Rate limits, upload limits and log rotation reviewed.
- [ ] WebSocket scaling strategy decided (single worker or Redis pub/sub).

## Build the web client

```bash
./scripts/build-web.sh
```

The ZIP intentionally contains **no database or uploads**. Create the persistent data
folder on the host before first start:

```bash
sudo mkdir -p /srv/zynora/data/uploads
sudo chown -R zynora:zynora /srv/zynora/data
```

The FastAPI app serves `frontend/dist` and its PWA manifest/service worker. For a
dedicated static host, proxy `/api`, `/media` and `/api/v1/ws` to the API and serve the
rest of the paths through the SPA fallback.

## Run the API

```bash
.venv/bin/uvicorn app.main:app --app-dir backend \
  --host 127.0.0.1 --port 8000 --workers 1
```

Use `--workers 1` unless the WebSocket hub has been replaced with Redis pub/sub.

## Example nginx site

```nginx
server {
    listen 443 ssl http2;
    server_name zynora.example.com;
    ssl_certificate     /etc/letsencrypt/live/zynora.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/zynora.example.com/privkey.pem;

    client_max_body_size 110m;
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    location /api/v1/ws {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 3600s;
    }
}
```

## Systemd unit (example)

```ini
[Unit]
Description=Zynora API
After=network.target postgresql.service

[Service]
Type=simple
WorkingDirectory=/srv/zynora
EnvironmentFile=/srv/zynora/.env
ExecStart=/srv/zynora/.venv/bin/uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
Restart=always
User=zynora

[Install]
WantedBy=multi-user.target
```

## Health and monitoring

`GET /health` (liveness), `GET /api/v1/health` (database/storage), logs at
`backend/zynora.log`. Alert on 5xx rate, disk usage and open report count via
`GET /api/v1/admin/stats`.

## Never

- Commit `.env`, keystores, database dumps or media.
- Run with `ZYNORA_ENVIRONMENT=development` on a public host.
- Expose Swagger docs publicly if you do not want the API schema published (disable
  `/docs` in `app/main.py` for your deployment).

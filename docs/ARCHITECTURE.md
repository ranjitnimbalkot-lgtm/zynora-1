# Zynora architecture

## Runtime topology

```
 Browser / PWA / Capacitor WebView
        │ HTTPS / REST + WebSocket
        ▼
 FastAPI (uvicorn)  ── rate limiting, CORS, validation, auth deps, RBAC
        │                     │
        ▼                     ▼
 SQLAlchemy 2 ORM        File/S3 storage adapter
        │                     │
 PostgreSQL (prod) / SQLite (dev)   local uploads / S3 bucket
```

One backend serves all clients. The React build (`frontend/dist`) is served by FastAPI
from the same origin; during development Vite proxies `/api` and `/media` to port 8000.
Capacitor loads the deployed HTTPS URL (recommended) or the built bundle.

## Backend layers

- `app/config.py` — pydantic-settings, env-only secrets, ephemeral dev secret file.
- `app/db.py` — engine/session factory, SQLite pragmas, UTC-aware DateTime type.
- `app/models.py` — 27 relational tables with foreign keys, unique/index constraints.
- `app/schemas.py` — request validation (Pydantic v2).
- `app/security.py` — PBKDF2-HMAC-SHA256 (310k), JWT HS256, token hashing, sanitisation.
- `app/deps.py` — authentication/authorisation dependencies.
- `app/services.py` — serialisers, privacy checks, notification fan-out, keyset pagination.
- `app/storage.py` — upload validation + local/S3 adapter, path-traversal protection.
- `app/events.py` — in-process WebSocket hub (Redis pub/sub needed for multiple workers).
- `app/routers/` — versioned REST modules; `app/main.py` composes the application.

## Data model highlights

- Soft deletion on user-facing content (`is_deleted`, `is_hidden`) for moderation/audit.
- Join tables for follows, blocks, mutes, likes, subscriptions, roles, hashtag links.
- Generic `likes(target_type,target_id)`, `comments(target_type,target_id)`, `reports`.
- Refresh/verification/reset tokens stored as SHA-256 hashes with expiry/revocation.
- Audit log for every privileged admin action.
- Keyset (cursor) pagination on all large feeds; indexes on filter/sort columns.

## Realtime design

Clients open one WebSocket with an access token. The hub keeps `user_id → sockets`.
Chat message creation, typing, read receipts, new conversations, role changes and
notifications are pushed to recipients. Socket payloads are untrusted input; clients
must not treat them as authorisation. After a process restart clients reconnect.

## Security boundaries

- Every mutating endpoint depends on `current_user`; admin endpoints additionally on
  `admin_user`. There is no self-service admin promotion.
- Visibility is checked server-side: private profiles, blocked users, muted creators,
  followers-only posts/stories and community membership.
- Uploads are size-limited, MIME-checked, image bytes verified with Pillow, stored under
  random names; chat allows only images/PDF/text.
- All SQL is parameterised via SQLAlchemy; user text is normalised and HTML-escaped.
- Secrets come from environment only; `.env` is ignored by git.

## Scaling notes

- Set `ZYNORA_DATABASE_URL` to PostgreSQL for production; run `alembic upgrade head`.
- Use S3-compatible storage with a CDN; keep `/media` only for local development.
- For >1 uvicorn worker, replace `app/events.py` hub with Redis pub/sub and use shared
  rate-limit storage; the rest of the API is stateless.
- Background tasks (email, transcoding) should be moved to a queue for large deployments.

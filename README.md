# Zynora

**Connect. Create. Share.** A full-scale, real social media platform: responsive website,
installable PWA, and Capacitor-based Android app sharing one FastAPI backend and database.

> Zynora is an original project. No proprietary logos, source code or branding from other
> platforms are used.

## What is implemented

- **Auth**: registration, login/logout, JWT sessions, rotating refresh tokens, email
  verification, password reset, login history, deactivation, deletion, JSON data export.
- **Profiles**: avatar/cover, bio, public/private accounts, followers/following,
  follow/block/mute/subscribe, story-viewer privacy.
- **Feed**: text/photo/multi-image/video posts, captions, hashtags, likes, comments,
  replies, shares, editing/deletion, following feed, keyset pagination, visibility.
- **Stories**: image/video stories, expiry (1–168 h), viewed state, viewer lists, deletion.
- **Video**: vertical short feed and long-form channel videos, uploads, thumbnails,
  categories, views, likes, comments, subscriptions, reporting.
- **Chat**: direct and group conversations, real-time WebSocket delivery, history,
  read state, typing indicators, restricted file sharing, blocking, reporting.
- **Notifications**: likes, comments, replies, follows, shares, subscriptions, stories,
  groups, unread state and per-type preferences.
- **Discover**: users/posts/hashtags/communities/videos search, explore, pagination.
- **Communities**: create/join/leave, rules, member roles, community posts, moderation.
- **Admin**: administrator-only stats, users, suspension/restore, role management,
  content hiding, report review, communities, audit logs.
- **Safety**: rate limiting, strict upload validation (content sniffing), sanitisation,
  parameterized queries, RBAC, privacy filtering, safe errors, audit logging.

## Architecture

```
zynora/
├─ backend/                 FastAPI REST + WebSocket API, SQLAlchemy models, Alembic
│  ├─ app/routers/           Versioned API modules (/api/v1)
│  ├─ migrations/            Database migrations
│  └─ uploads/               Local media storage (S3 adapter available)
├─ frontend/                 React + TypeScript + Vite SPA, design system, PWA
├─ android/                  Capacitor Android project + APK build scripts
├─ data/                     persistent SQLite DB + uploads (mount as volume in hosting)
├─ scripts/                  setup / dev / test / build / backup commands
├─ docs/                     API, architecture, security, deployment, legal, etc.
├─ tests/                    Backend end-to-end API tests
├─ .env.example              Configuration template (no real secrets)
└─ PROJECT_STATUS.md         Honest, continuously updated status
```

Stack: **React 18/19 + TypeScript + Vite**, **Python 3.10+ / FastAPI**, **SQLAlchemy 2**,
**Alembic**, **PostgreSQL (production) / SQLite (development)**, **Capacitor Android**.
Local media storage by default, S3-compatible adapter for production.

## One-command setup

```bash
cd zynora
./scripts/setup.sh
```

## One-command development

```bash
./scripts/dev.sh
# API  http://127.0.0.1:8000  (docs at /docs)
# Web  http://127.0.0.1:5173
```

## One-command verification

```bash
./scripts/test.sh
```

## One-command web build

```bash
./scripts/build-web.sh
# Output: frontend/dist — served from the same origin by the FastAPI app
```

## One-command Android build

```bash
./scripts/apk-debug.sh      # debug APK
./scripts/apk-release.sh    # signed release APK (requires your keystore)
```

See [docs/INSTALLATION.md](docs/INSTALLATION.md), [docs/API.md](docs/API.md),
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/ANDROID.md](docs/ANDROID.md),
[docs/SECURITY.md](docs/SECURITY.md) and [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Your data survives hosting

All durable state is in `zynora/data/` (`zynora.db` + `uploads/`). It is deliberately
not in Git or the ZIP. Mount that folder as a persistent volume when you deploy, or
switch `ZYNORA_DATABASE_URL` to PostgreSQL and storage to S3. See
[docs/INSTALLATION.md](docs/INSTALLATION.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Administrator bootstrap (safe)

Administrator access is never granted by signup. Set `ZYNORA_ADMIN_EMAIL`,
`ZYNORA_ADMIN_PASSWORD` (12+ chars) and optionally `ZYNORA_ADMIN_USERNAME` **before the
first server start**. The account is created on startup from environment only; remove the
variables afterwards. Never commit these values.

## Legal

`docs/LEGAL.md` contains Terms of Service and Privacy Policy placeholders that require
legal review before any public launch.

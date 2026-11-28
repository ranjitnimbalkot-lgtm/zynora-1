# Zynora — Project Status

_Last updated: 2026-11-27 (final integration pass)_

## Overall

The application is implemented end-to-end: a real FastAPI + SQLAlchemy backend, a real
React/TypeScript SPA served as a responsive website and installable PWA, and a working
Capacitor Android project with a successfully built debug APK. All automated checks pass.
Public deployment still requires infrastructure, credentials and legal review — none of
that was faked or published.

| Stage | Status | Notes |
| --- | --- | --- |
| 1. Environment + architecture | Complete | Existing unrelated HexRanjit project left untouched; Zynora isolated in `zynora/`. |
| 2. Frontend foundation + design system | Complete | React 18 + TS + Vite, original Zynora CSS design system, dark/light, hi/en/hinglish. |
| 3. Backend foundation + database | Complete | FastAPI, SQLAlchemy 2, Alembic, 27 tables, indexes/constraints, SQLite/Postgres URLs. |
| 4. Auth + profiles | Complete | PBKDF2, JWT, rotating refresh tokens, verification/reset, privacy, export/deletion. |
| 5. Posts/feed/comments/likes | Complete | Following feed, keyset pagination, replies, shares, hashtags, visibility, privacy filters. |
| 6. Stories | Complete | Image/video, 1–168 h expiry, viewed state, viewer privacy, deletion. |
| 7. Short + long video | Complete | Validated uploads, ffprobe duration, auto thumbnails, feeds, likes, comments, views, subscriptions, reports. |
| 8. Chat | Complete | Direct/group, realtime WebSocket, history, read/typing, restricted attachments, blocking/reporting. |
| 9. Notifications/search/communities | Complete | Inbox + prefs, privacy-aware search/explore, communities with roles/rules/moderation. |
| 10. Admin/moderation | Complete | RBAC-only admin, suspend/restore, role changes, hide content, report review, audit logs, stats. |
| 11. Security + tests | Complete | 11/11 API tests, upload-forgery tests, rate limiting, 0 npm production vulnerabilities. |
| 12. Web build + PWA | Complete | `frontend/dist` served by FastAPI; manifest, SW, icons; single-origin smoke tested. |
| 13. Android + APK build | Complete (debug) | Real debug APK built and inspected. Signed release needs the owner's keystore. |
| 14. Documentation/deployment | Complete | README + 9 guides, API reference, legal placeholders, deployment and backup docs. |

## Verification evidence

- `.venv/bin/python -m pytest` → **11 passed** (auth/session, profile privacy, feed,
  stories, media validation, video, WebSocket chat, communities/search, admin RBAC,
  token rotation, export/deactivation/deletion/preferences).
- `./scripts/test.sh` → pytest + `tsc --noEmit` + `npm run build` all passed.
- `alembic check` → **No new upgrade operations detected**; `alembic upgrade head` applies
  the initial revision (28 tables including `alembic_version`).
- Live single-origin smoke: FastAPI served the SPA, manifest (`200`), service worker
  (`200`), `/api/v1/health` (`database: ok`) and a real registration.
- `./scripts/apk-debug.sh` → **BUILD SUCCESSFUL**; `build/zynora-debug.apk` 4.2 MB;
  `aapt2 dump badging`: `package='com.zynora.app'`, `label='Zynora'`, minSdk 24,
  targetSdk 36.
- `npm audit --omit=dev` → **0 vulnerabilities** after upgrading React Router to 7.x.
- `npx tsc --noEmit` → no errors; Vite build → 82 modules transformed.

## Persistent data

All durable state now lives in `zynora/data/` (`zynora.db` + `uploads/`), configured via
`.env.example` and created by `setup.sh`. Existing data (28 test users at migration time)
was copied with SQLite's online backup API and verified. The folder is excluded from Git
and ZIP so real user data is never published; hosting docs require mounting it as a
persistent volume (or using PostgreSQL + S3).

## Known limitations / genuine blockers

- No SMTP credentials supplied: verification/reset tokens appear in API responses only
  in development/test; production requires SMTP.
- S3 storage requires optional `boto3` and credentials; local storage works out of the box.
- WebSocket hub and rate limiter are in-process; multiple API workers need Redis pub/sub
  and shared rate-limit storage (documented).
- Signed release APK was **not** built because no keystore was supplied. `apk-release.sh`
  and Gradle signing config are ready; run it with your own keystore.
- Play Store publication requires a developer account, privacy policy, signing and review.
  Nothing was published publicly.
- Terms of Service / Privacy Policy are explicit placeholders needing legal review.
- Privacy-first design (private accounts, block/mute/report, moderation) is implemented,
  but jurisdiction-specific age verification is not.
- Gradle's official distribution host timed out here; the wrapper uses a reachable
  Gradle mirror. Dependencies still come from official Maven/Google repositories.

## External services required for public deployment

PostgreSQL, HTTPS reverse proxy, SMTP, S3-compatible object storage (or persistent
volume), and optionally Redis for multi-worker realtime events.

## Deliverables checklist

- [x] Frontend source (React/TS/Vite) and responsive UI
- [x] Backend source (FastAPI, REST + WebSocket) and API documentation
- [x] Database models + Alembic migration
- [x] Authentication, RBAC, privacy, moderation
- [x] PWA config + generated icons + service worker
- [x] Capacitor Android project, splash/launcher art, debug APK
- [x] Debug/release APK scripts with signing requirements documented
- [x] Automated tests, security docs, install/dev/deploy/backup guides
- [x] `.env.example` with no real secrets, `.gitignore`, Git repository
- [x] `README.md` and this `PROJECT_STATUS.md`

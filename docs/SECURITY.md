# Zynora security documentation

## Implemented controls

| Area | Control |
| --- | --- |
| Passwords | PBKDF2-HMAC-SHA256, 310,000 iterations, per-user random salt; constant-time comparison. |
| Sessions | HS256 JWT access tokens (short TTL); opaque rotating refresh tokens stored as SHA-256 hashes; logout/revoke; password reset revokes all refreshes. |
| Secrets | Environment only; `.env` git-ignored; production refuses to start without `ZYNORA_SECRET_KEY`; generated dev secret stored chmod 600. |
| Authorisation | Every protected endpoint resolves the current user; admin endpoints require `is_admin`; community/chat roles checked server-side. Signup cannot grant admin. |
| Injection | SQLAlchemy parameterised queries only; no string-built SQL. |
| XSS | User text normalised, control characters and HTML tags stripped before storage; React renders text as text; uploaded media served from a separate static mount with random filenames. |
| CSRF | Bearer token in `Authorization` header (not cookies), so classic browser CSRF does not apply. SameSite/Cookie flags to be used if cookie auth is added. |
| Uploads | MIME allowlist + size limits (15 MB images, 100 MB videos, 20 MB chat files), Pillow byte verification for images, MP4/WebM header check, random storage keys, traversal-safe path resolution. |
| Abuse | IP-based rate limit (default 300 req/min), one report per reporter/target, duplicate follow/like/subscribe guards. |
| Privacy | Private profiles, follower-only posts/stories, block/mute filtering in feeds and search, optional story-viewer list, data export, account deletion with identifier scrubbing. |
| Errors | Safe generic 500 message; detailed errors logged server-side to `backend/zynora.log`; validation messages are field-level. |
| Audit | Admin suspend/restore/role/visibility/report actions recorded in `audit_logs` with actor/time. |
| Transport | Deploy behind HTTPS reverse proxy; HSTS recommended. Local dev binds to 127.0.0.1. |

## Operational guidance

1. Generate a strong secret: `python3 -c "import secrets; print(secrets.token_urlsafe(64))"`.
2. Use PostgreSQL with a dedicated role that owns only the Zynora database.
3. Store media in S3-compatible storage with private ACLs and signed/CDN delivery where
   appropriate; never trust client-supplied URLs.
4. Keep the admin bootstrap credentials out of shell history and CI logs.
5. Rotate refresh tokens and JWT signing key on suspected compromise (rotating the key
   invalidates all sessions).
6. Apply OS/Python/Node updates and review dependencies periodically.
7. Back up database and media; rehearse recovery (see [BACKUP_RECOVERY.md](BACKUP_RECOVERY.md)).

## Known limitations

- The WebSocket hub and rate limiter are process-local; multi-worker deployments need
  Redis-backed pub/sub and rate limiting.
- No email-based age verification or jurisdiction-specific minor protections: design is
  privacy-first (private accounts, block/mute, reports), but legal review is required.
- Automated virus scanning and server-side video transcoding are not included; add a
  scanner (e.g. ClamAV) and a transcode pipeline before accepting untrusted public media.
- Email/SMS delivery requires configured SMTP; reset tokens in development responses must
  never be enabled in production.
- Content moderation is assisted by reports and admin review, not automated ML filtering.

## Reporting a vulnerability

Do not open a public issue. Contact the project owner privately with reproduction steps
and impact. Include `PROJECT_STATUS.md` version details.

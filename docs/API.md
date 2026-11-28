# Zynora API reference (v1)

Base URL: `http://localhost:8000/api/v1`. Interactive docs: `/docs`, schema: `/openapi.json`.
JSON request/response except multipart upload endpoints. Authenticated routes require
`Authorization: Bearer <access_token>`.

## Response conventions

- Errors: `{"detail": "Human-readable message"}`; validation errors add `errors[]`.
- Lists: `{"items": [...], "next_cursor": <int|null>, "has_more": bool}` (chat messages
  and stories use a slightly different envelope).
- Pagination uses `?cursor=<last id>&limit=<1..50>`; pass the previous `next_cursor`.
- Timestamps are ISO-8601 UTC.

## Auth — `/auth`

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/register` | Create account. Returns dev verification token when SMTP is not configured. |
| POST | `/auth/verify-email` | Activate email with `{token}`. |
| POST | `/auth/login` | `{identifier,password}` → access + refresh tokens + user. |
| POST | `/auth/refresh` | `{refresh_token}` → rotated pair. Old token is revoked. |
| POST | `/auth/logout` | Revoke the supplied refresh token. |
| GET | `/auth/me` | Current profile + email/role/preferences. |
| PATCH | `/auth/me` | Edit display name, username, bio, privacy, language, theme. |
| POST | `/auth/me/deactivate` / `/auth/me/reactivate` | Deactivate / restore with credentials. |
| DELETE | `/auth/me` | Delete account with `{identifier,password}` confirmation. |
| GET | `/auth/login-history` | Last 30 login attempts. |
| POST | `/auth/forgot-password` / `/auth/reset-password` | Password recovery. |
| GET | `/auth/export` | Full portable JSON data export. |

## Users — `/users`

`GET /users/{id|username}`, `POST|DELETE /users/{id}/follow`,
`GET /users/{id}/followers|following|posts|videos`, `POST|DELETE /users/{id}/block|mute|subscribe`,
`GET /users/suggested`, `POST /users/me/avatar`, `POST /users/me/cover`, `GET /users/me/blocks`.

## Posts — `/posts`

`GET /posts?scope=all|following`, `POST /posts` (`{body, media_ids, visibility, community_id}`),
`POST /posts/upload` (multipart, max 10 files),
`GET|PATCH|DELETE /posts/{id}`, `POST|DELETE /posts/{id}/like`,
`GET /posts/{id}/likes`, `GET|POST /posts/{id}/comments`,
`DELETE /posts/{id}/comments/{comment_id}`, `POST /posts/{id}/share`, `GET /posts/{id}/shares`.

`CommentIn`: `{body, parent_id?, target_type: "post"}`. Replies use `parent_id`.

## Stories — `/stories`

`POST /stories` (multipart `file`, `caption`, `visibility`, `hours` 1–168),
`GET /stories` (grouped inbox), `GET /stories/me`, `GET|DELETE /stories/{id}`,
`GET /stories/{id}/viewers` (owner only, disabled by privacy setting).

## Videos — `/videos`

`POST /videos/upload` (multipart `file`, `kind=short|long`, `title`, `description`,
`category`, optional `thumbnail`), `GET /videos?kind=&category=&cursor=&limit=`,
`GET /videos/categories`, `GET|DELETE /videos/{id}`. Long videos get an automatically
generated thumbnail from ffmpeg when none is supplied.
`POST|DELETE /videos/{id}/like`, `GET|POST /videos/{id}/comments`,
`DELETE /videos/{id}/comments/{id}`. Short videos are limited to 180 s when ffprobe is
available. Channel videos: `GET /users/{id}/videos`; subscription: `/users/{id}/subscribe`.

## Chat — `/chat`

`GET|POST /chat/conversations`, `GET /chat/conversations/{id}/messages`,
`POST /chat/conversations/{id}/messages` (`{body, media_id?}`),
`POST /chat/conversations/{id}/upload` (images/PDF/text, 20 MB max),
`POST /chat/conversations/{id}/read`, `POST /chat/conversations/{id}/typing`
(`{typing: bool}`), `GET /chat/conversations/{id}/members`,
`POST /chat/conversations/{id}/members/{user_id}`,
`DELETE /chat/conversations/{id}/members/me`, `DELETE /chat/message/{id}`.

WebSocket: `/api/v1/ws?token=<access_token>`. Events:
`message.new`, `message.read`, `typing`, `notification`, `conversation.new`, `community.role`.

## Notifications — `/notifications`

`GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read`
(optional `[ids]`), `POST /notifications/{id}/read`,
`GET /notifications/prefs|prefs/list`, `PUT /notifications/prefs` (`{kind, enabled}`).

## Search — `/search`

`GET /search?q=&type=all|users|posts|hashtags|communities|videos&cursor&limit`,
`GET /search/explore`, `GET /search/hashtags/{tag}`.

## Communities — `/communities`

`POST /communities`, `GET /communities?mine=`, `GET /communities/{slug}`,
`PATCH /communities/{id}`, `POST|DELETE /communities/{id}/join`,
`GET /communities/{id}/posts|members`,
`PUT /communities/{id}/members/{user_id}/role` (`{role: member|moderator}`),
`DELETE /communities/{id}/members/{user_id}`,
`DELETE /communities/{id}/posts/{post_id}`.

## Reports — `/reports`

`POST /reports` (`{target_type, target_id, reason, details}`), `GET /reports/mine`.

## Admin — `/admin` (administrator role required on every endpoint)

`GET /admin/stats`, `GET /admin/users`, `POST /admin/users/{id}/suspend|restore`,
`PUT /admin/users/{id}/role`, `GET /admin/posts|videos|reports|communities|audit-logs`,
`POST /admin/posts/{id}/visibility`, `POST /admin/videos/{id}/visibility`,
`PATCH /admin/reports/{id}`, `POST /admin/communities/{id}/visibility`.

## System

`GET /health`, `GET /api/v1/health`, `POST /api/v1/auth/refresh`, `GET /docs`.

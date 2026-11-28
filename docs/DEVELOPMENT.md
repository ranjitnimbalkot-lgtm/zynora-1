# Development guide

## Daily workflow

```bash
./scripts/dev.sh          # API (:8000) + Vite (:5173)
./scripts/test.sh         # pytest + tsc + production build
```

The API reloads on changes under `backend/`; Vite hot-reloads the frontend.

## Repository layout and conventions

- Backend modules live in `backend/app/`; one router per domain in `backend/app/routers/`.
- Database changes: edit `backend/app/models.py`, then
  `cd backend && ../.venv/bin/alembic revision --autogenerate -m "description"`,
  review the generated file, then `../.venv/bin/alembic upgrade head`.
- Frontend components/pages live under `frontend/src/`; shared API/i18n/theme helpers in
  `frontend/src/lib/`.
- Shared UI text goes into the i18n dictionaries for **en**, **hi** and **hinglish**.

## Adding a feature (example)

1. Add model fields + migration.
2. Add Pydantic request schema in `app/schemas.py`.
3. Add routes in a router module with `Depends(current_user)` (and `admin_user` for admin).
4. Add serialisation in `app/services.py` if the shape is reused.
5. Add an end-to-end test in `tests/test_zynora.py`.
6. Add the frontend screen/action and translations.
7. Run `./scripts/test.sh`.

## Database commands

```bash
cd backend
../.venv/bin/alembic upgrade head        # apply migrations
../.venv/bin/alembic downgrade -1         # roll back one revision
../.venv/bin/alembic check                # detect model/migration drift
```

## Environment variables

All settings are read from `.env` with the `ZYNORA_` prefix (see `.env.example`).
`ZYNORA_DATABASE_URL` accepts any SQLAlchemy URL; SQLite is used by default.

## Test environment

`tests/conftest.py` injects an isolated temporary SQLite database, storage directory and
test-only secret key **before** importing the app. No test data is written to the
development database. Functional test data is only created by the test suite.

## Debugging

- API logs: `backend/zynora.log`.
- Interactive API explorer: <http://127.0.0.1:8000/docs>.
- Health checks: `/health` and `/api/v1/health`.
- WebSocket testing: use the browser devtools network tab or a `websocket-client`.

## Performance notes for 8 GB machines

- Use SQLite locally; keep `--workers 1` for the in-process WebSocket hub.
- Vite build and pytest are lightweight; no GPU required.
- Android debug builds need Gradle + SDK; close the browser before building to free RAM.

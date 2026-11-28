"""Zynora API application entrypoint."""
from __future__ import annotations

import logging
import os
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import models  # noqa: F401  (register models before create_all)
from .config import ROOT, settings
from .db import SessionLocal, init_db
from .events import relay_socket
from .security import decode_access_token, hash_password

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler(ROOT / "backend" / "zynora.log", encoding="utf-8"),
    ],
)
log = logging.getLogger("zynora")

_requests: dict[str, deque[float]] = defaultdict(deque)


def bootstrap_admin() -> None:
    """Create the first administrator only when credentials are explicitly provided in env."""
    email = os.getenv("ZYNORA_ADMIN_EMAIL", "").strip().lower()
    password = os.getenv("ZYNORA_ADMIN_PASSWORD", "")
    if not email or not password or len(password) < 12:
        return
    db = SessionLocal()
    try:
        existing = db.query(models.User).filter(models.User.email == email).first()
        if existing:
            if not existing.is_admin and os.getenv("ZYNORA_ADMIN_PROMOTE") == "1":
                existing.is_admin = True
                db.commit()
            return
        db.add(models.User(
            email=email, username=os.getenv("ZYNORA_ADMIN_USERNAME", "zynora_admin")[:30],
            display_name="Zynora Administrator", password_hash=hash_password(password),
            email_verified=True, is_admin=True,
        ))
        db.commit()
        log.info("Bootstrap administrator account created from environment configuration")
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    bootstrap_admin()
    log.info("%s started (%s)", settings.app_name, settings.environment)
    yield
    log.info("%s stopped", settings.app_name)


app = FastAPI(
    title="Zynora API", version="1.0.0",
    description="REST + WebSocket API for the Zynora social platform.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    path = request.url.path
    if path in ("/health", "/api/v1/health", "/docs", "/openapi.json") or path.startswith("/media/"):
        return await call_next(request)
    ip = request.client.host if request.client else "unknown"
    window = _requests[ip]
    now = time.monotonic()
    while window and now - window[0] > 60:
        window.popleft()
    if len(window) >= settings.rate_limit_per_minute:
        return JSONResponse({"detail": "Too many requests. Please slow down."}, status_code=429,
                            headers={"Retry-After": "60"})
    window.append(now)
    return await call_next(request)


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(status_code=422, content={
        "detail": "Please check the submitted information",
        "errors": [{"field": ".".join(str(p) for p in e["loc"][1:]), "message": e["msg"]} for e in exc.errors()[:10]],
    })


@app.exception_handler(HTTPException)
async def http_error_handler(request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail}, headers=exc.headers)


@app.exception_handler(Exception)
async def unhandled_handler(request: Request, exc: Exception):
    log.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Something went wrong. Please try again."})


@app.get("/health", tags=["system"])
def health():
    return {"status": "ok", "app": settings.app_name, "version": "1.0.0"}


@app.get(f"{settings.api_prefix}/health", tags=["system"])
def api_health():
    from sqlalchemy import text
    from .db import engine

    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_state = "ok"
    except Exception as exc:
        log.error("Database health check failed: %s", exc)
        db_state = "unavailable"
    return {"status": "ok", "database": db_state, "storage": settings.storage_backend}


@app.websocket(f"{settings.api_prefix}/ws")
async def websocket_endpoint(ws: WebSocket, token: str = ""):
    try:
        user_id = decode_access_token(token)
    except HTTPException:
        await ws.close(code=4401)
        return
    await relay_socket(user_id, ws)


from .routers import (  # noqa: E402
    admin, auth, chat, communities, notifications, posts, reports, search, stories, users, videos,
)

for module in (auth, users, posts, stories, videos, chat, notifications, search, communities, reports, admin):
    app.include_router(module.router, prefix=settings.api_prefix)

if settings.storage_backend == "local":
    Path(settings.storage_dir).mkdir(parents=True, exist_ok=True)
    app.mount(settings.storage_public_base, StaticFiles(directory=settings.storage_dir), name="media")

# When a built web app is present, serve it from the same origin (PWA + Capacitor).
DIST = ROOT / "frontend" / "dist"
if DIST.exists():
    assets = DIST / "assets"
    if assets.exists():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa(full_path: str):
        candidate = DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(DIST / "index.html")

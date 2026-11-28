"""Test harness: isolated SQLite database, local storage and deterministic credentials."""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
TMP = Path(tempfile.mkdtemp(prefix="zynora-tests-"))

os.environ["ZYNORA_ENVIRONMENT"] = "test"
os.environ["ZYNORA_DATABASE_URL"] = f"sqlite:///{TMP / 'test.db'}"
os.environ["ZYNORA_STORAGE_DIR"] = str(TMP / "media")
os.environ["ZYNORA_SECRET_KEY"] = "test-only-secret-not-for-production"
os.environ["ZYNORA_SMTP_HOST"] = ""
os.environ["ZYNORA_ALLOWED_ORIGINS"] = "http://testserver"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


def register(client, username: str, email: str | None = None, password: str = "StrongPass123!"):
    response = client.post("/api/v1/auth/register", json={
        "email": email or f"{username}@example.test",
        "username": username,
        "password": password,
        "display_name": username.title(),
    })
    assert response.status_code == 201, response.text
    return response.json()


def login(client, username: str, password: str = "StrongPass123!"):
    response = client.post("/api/v1/auth/login", json={"identifier": username, "password": password})
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def png_bytes() -> bytes:
    import io

    from PIL import Image

    buf = io.BytesIO()
    Image.new("RGB", (8, 8), (120, 80, 200)).save(buf, format="PNG")
    return buf.getvalue()

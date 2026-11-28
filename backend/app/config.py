"""Environment-driven configuration for Zynora. No production secrets are stored here."""
from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="ZYNORA_",
        env_file=str(ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Zynora"
    environment: str = "development"
    api_prefix: str = "/api/v1"
    secret_key: str = ""  # required in production; ephemeral dev secret generated if empty
    # Persistent data lives in one folder so it can be mounted as a volume in hosting.
    database_url: str = f"sqlite:///{ROOT / 'data' / 'zynora.db'}"
    storage_backend: str = "local"  # local | s3
    storage_dir: str = str(ROOT / "data" / "uploads")
    storage_public_base: str = "/media"
    s3_endpoint: str = ""
    s3_bucket: str = ""
    s3_access_key: str = ""
    s3_secret_key: str = ""
    s3_region: str = "us-east-1"
    max_upload_mb: int = 100
    max_image_mb: int = 15
    max_video_mb: int = 100
    access_token_minutes: int = 60
    refresh_token_days: int = 30
    verify_token_hours: int = 24
    reset_token_hours: int = 1
    frontend_url: str = "http://localhost:5173"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "Zynora <noreply@zynora.local>"
    allowed_origins: str = "http://localhost:5173,http://localhost:4173,http://127.0.0.1:5173"
    rate_limit_per_minute: int = 300

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() in {"production", "prod"}

    @property
    def dev_secret_file(self) -> Path:
        return ROOT / "backend" / ".dev_secret"


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    # Relative development paths are resolved against the project root, not the cwd.
    if settings.database_url.startswith("sqlite:///./"):
        settings.database_url = "sqlite:///" + str(ROOT / settings.database_url[len("sqlite:///./"):])
    if not Path(settings.storage_dir).is_absolute():
        settings.storage_dir = str(ROOT / settings.storage_dir)
    if not settings.secret_key:
        if settings.is_production:
            raise RuntimeError("ZYNORA_SECRET_KEY must be set in production")
        path = settings.dev_secret_file
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists():
            settings.secret_key = path.read_text().strip()
        else:
            import secrets

            settings.secret_key = secrets.token_urlsafe(48)
            path.write_text(settings.secret_key)
            try:
                os.chmod(path, 0o600)
            except OSError:
                pass
    return settings


settings = get_settings()

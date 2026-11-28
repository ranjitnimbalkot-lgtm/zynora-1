"""Create OPTIONAL sample data for manual UI testing. Development environment only.

Usage: ZYNORA_ENVIRONMENT=development .venv/bin/python backend/scripts/seed_dev.py
Never run this against production: it creates predictable demo accounts.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import settings  # noqa: E402

if settings.is_production or settings.environment == "test":
    raise SystemExit("Refusing to seed: this script is for development only")

from datetime import datetime, timezone  # noqa: E402

from app.db import SessionLocal, init_db  # noqa: E402
from app import models as m  # noqa: E402
from app.security import hash_password  # noqa: E402

SAMPLES = [
    ("dev_anya", "Anya Sharma", "Building things that matter. #Zynora"),
    ("dev_rohan", "Rohan Verma", "Photography, code and chai."),
    ("dev_meera", "Meera Iyer", "Stories from the hills."),
]


def main() -> None:
    init_db()
    db = SessionLocal()
    try:
        for username, display, bio in SAMPLES:
            user = db.query(m.User).filter(m.User.username == username).first()
            if user:
                continue
            user = m.User(
                email=f"{username}@development.invalid", username=username,
                display_name=display, bio=bio, password_hash=hash_password("DevPassword123!"),
                email_verified=True,
            )
            db.add(user)
            db.flush()
            db.add(m.Post(user_id=user.id, body=bio, visibility="public"))
        db.commit()
        print("Development sample accounts created (password: DevPassword123!).")
    finally:
        db.close()


if __name__ == "__main__":
    main()

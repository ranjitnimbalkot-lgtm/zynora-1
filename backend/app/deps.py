"""Authentication and authorisation dependencies."""
from __future__ import annotations

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from . import models as m
from .db import get_db
from .security import decode_access_token


def current_user(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> m.User:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Authentication required", headers={"WWW-Authenticate": "Bearer"})
    user_id = decode_access_token(authorization.split(" ", 1)[1].strip())
    user = db.get(m.User, user_id)
    if not user or user.is_deleted or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account unavailable")
    if user.is_suspended:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account suspended")
    return user


def optional_user(authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> m.User | None:
    if not authorization:
        return None
    try:
        return current_user(authorization, db)
    except HTTPException:
        return None


def admin_user(user: m.User = Depends(current_user)) -> m.User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Administrator access required")
    return user

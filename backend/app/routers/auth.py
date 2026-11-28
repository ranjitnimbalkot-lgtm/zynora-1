"""Registration, login, sessions, verification, recovery and account lifecycle."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..config import settings
from ..db import get_db
from ..deps import current_user
from ..mailer import send_mail
from ..schemas import LoginIn, ProfileIn, RefreshIn, RegisterIn, ResetIn, TokenIn,ForgoIn
from ..security import (
    hash_password, make_access_token, new_opaque_token, token_hash, validate_email,
    validate_password, validate_username, verify_password,
)
from ..services import user_public

router = APIRouter(prefix="/auth", tags=["auth"])


def _issue_tokens(db: Session, user: m.User, request: Request) -> dict:
    from ..services import user_mini

    refresh = new_opaque_token()
    db.add(m.AuthToken(
        user_id=user.id, token_hash=token_hash(refresh), kind="refresh",
        expires_at=datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_days),
    ))
    ip = request.client.host if request.client else ""
    db.add(m.LoginHistory(user_id=user.id, ip=ip, user_agent=request.headers.get("user-agent", "")[:300], success=True))
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    return {
        "access_token": make_access_token(user.id),
        "refresh_token": refresh,
        "token_type": "bearer",
        "expires_in": settings.access_token_minutes * 60,
        "user": user_mini(user),
    }


@router.post("/register", status_code=201)
async def register(payload: RegisterIn, request: Request, db: Session = Depends(get_db)):
    email = validate_email(payload.email)
    username = validate_username(payload.username)
    password = validate_password(payload.password)
    display_name = (payload.display_name or username).strip()[:80] or username
    if db.scalar(select(m.User).where(m.User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    if db.scalar(select(m.User).where(m.User.username == username.lower())):
        raise HTTPException(409, "This username is taken")
    user = m.User(
        email=email, username=username.lower(), display_name=display_name,
        password_hash=hash_password(password),
    )
    db.add(user)
    db.flush()
    verify = new_opaque_token()
    db.add(m.AuthToken(
        user_id=user.id, token_hash=token_hash(verify), kind="verify",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=settings.verify_token_hours),
    ))
    db.commit()
    sent = send_mail(email, "Verify your Zynora account", f"Your verification token: {verify}")
    result = {"message": "Account created", "user": user_public(db, user, user.id)}
    if not sent and not settings.is_production and settings.environment == "test":
        result["verification_token"] = verify
    if not sent and settings.environment == "development":
        result["development_verification_token"] = verify
    return result


@router.post("/verify-email")
def verify_email(payload: TokenIn, db: Session = Depends(get_db)):
    row = db.scalar(select(m.AuthToken).where(
        m.AuthToken.token_hash == token_hash(payload.token),
        m.AuthToken.kind == "verify", m.AuthToken.revoked.is_(False),
        m.AuthToken.expires_at > datetime.now(timezone.utc),
    ))
    if not row:
        raise HTTPException(400, "Invalid or expired verification token")
    user = db.get(m.User, row.user_id)
    user.email_verified = True
    row.revoked = True
    db.commit()
    return {"message": "Email verified"}


@router.post("/login")
def login(payload: LoginIn, request: Request, db: Session = Depends(get_db)):
    identifier = payload.identifier.strip().lower()
    user = db.scalar(select(m.User).where((m.User.email == identifier) | (m.User.username == identifier)))
    ip = request.client.host if request.client else ""
    if not user or not verify_password(payload.password, user.password_hash) or user.is_deleted or not user.is_active:
        if user:
            db.add(m.LoginHistory(user_id=user.id, ip=ip, user_agent=request.headers.get("user-agent", "")[:300], success=False))
            db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email/username or password")
    if user.is_suspended:
        raise HTTPException(403, "This account is suspended")
    return _issue_tokens(db, user, request)


@router.post("/refresh")
def refresh(payload: RefreshIn, db: Session = Depends(get_db)):
    row = db.scalar(select(m.AuthToken).where(
        m.AuthToken.token_hash == token_hash(payload.refresh_token),
        m.AuthToken.kind == "refresh", m.AuthToken.revoked.is_(False),
        m.AuthToken.expires_at > datetime.now(timezone.utc),
    ))
    if not row:
        raise HTTPException(401, "Invalid or expired refresh token")
    user = db.get(m.User, row.user_id)
    if not user or not user.is_active or user.is_deleted or user.is_suspended:
        raise HTTPException(401, "Account unavailable")
    row.revoked = True
    access = make_access_token(user.id)
    new_refresh = new_opaque_token()
    db.add(m.AuthToken(
        user_id=user.id, token_hash=token_hash(new_refresh), kind="refresh",
        expires_at=datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_days),
    ))
    db.commit()
    return {"access_token": access, "refresh_token": new_refresh, "expires_in": settings.access_token_minutes * 60}


@router.post("/logout")
def logout(payload: RefreshIn | None = None, db: Session = Depends(get_db)):
    if payload and payload.refresh_token:
        row = db.scalar(select(m.AuthToken).where(
            m.AuthToken.token_hash == token_hash(payload.refresh_token), m.AuthToken.kind == "refresh"
        ))
        if row:
            row.revoked = True
            db.commit()
    return {"message": "Logged out"}


@router.get("/me")
def me(user=Depends(current_user), db: Session = Depends(get_db)):
    data = user_public(db, user, user.id)
    data.update({"email": user.email, "email_verified": user.email_verified,
                 "is_admin": user.is_admin, "is_suspended": user.is_suspended,
                 "language": user.language, "theme": user.theme,
                 "show_story_viewers": user.show_story_viewers})
    return data


@router.patch("/me")
async def update_me(payload: ProfileIn, user=Depends(current_user), db: Session = Depends(get_db)):
    from ..security import clean_text

    if payload.username:
        username = validate_username(payload.username).lower()
        existing = db.scalar(select(m.User).where(m.User.username == username, m.User.id != user.id))
        if existing:
            raise HTTPException(409, "This username is taken")
        user.username = username
    if payload.display_name is not None:
        user.display_name = clean_text(payload.display_name, 80) or user.display_name
    if payload.bio is not None:
        user.bio = clean_text(payload.bio, 500)
    if payload.is_private is not None:
        user.is_private = payload.is_private
    if payload.show_story_viewers is not None:
        user.show_story_viewers = payload.show_story_viewers
    if payload.language:
        user.language = payload.language
    if payload.theme:
        user.theme = payload.theme
    db.commit()
    return user_public(db, user, user.id)


@router.post("/me/deactivate")
def deactivate(user=Depends(current_user), db: Session = Depends(get_db)):
    user.is_active = False
    db.commit()
    return {"message": "Account deactivated. Contact support or log in again to reactivate."}


@router.post("/me/reactivate")
def reactivate(payload: LoginIn, db: Session = Depends(get_db)):
    """Verify credentials before reactivating a deactivated account."""
    identifier = payload.identifier.lower()
    user = db.scalar(select(m.User).where((m.User.email == identifier) | (m.User.username == identifier)))
    if not user or not verify_password(payload.password, user.password_hash) or user.is_deleted:
        raise HTTPException(401, "Incorrect credentials")
    user.is_active = True
    db.commit()
    return {"message": "Account reactivated"}


@router.delete("/me", status_code=200)
def delete_me(payload: LoginIn, user=Depends(current_user), db: Session = Depends(get_db)):
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(403, "Incorrect password")
    user.is_deleted = True
    user.is_active = False
    user.email = f"deleted-{user.id}@deleted.invalid"
    user.username = f"deleted_{user.id}"
    db.query(m.AuthToken).filter(m.AuthToken.user_id == user.id).update({"revoked": True})
    db.commit()
    return {"message": "Account deleted. Personal identifiers have been removed."}


@router.get("/login-history")
def login_history(user=Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(
        select(m.LoginHistory).where(m.LoginHistory.user_id == user.id).order_by(m.LoginHistory.id.desc()).limit(30)
    ).scalars().all()
    return [{"id": r.id, "ip": r.ip, "user_agent": r.user_agent, "success": r.success,
             "created_at": r.created_at.isoformat()} for r in rows]


@router.post("/forgot-password")
def forgot_password(payload: TokenIn, db: Session = Depends(get_db)):
    email = payload.token.strip().lower()
    user = db.scalar(select(m.User).where(m.User.email == email, m.User.is_deleted.is_(False)))
    if not user:
        return {"message": "If this email exists, a reset link has been sent"}
    token = new_opaque_token()
    db.add(m.AuthToken(
        user_id=user.id, token_hash=token_hash(token), kind="reset",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=settings.reset_token_hours),
    ))
    db.commit()
    sent = send_mail(email, "Reset your Zynora password", f"Your password reset token: {token}")
    result = {"message": "If this email exists, a reset link has been sent"}
    if not sent and not settings.is_production:
        result["development_reset_token"] = token
    return result


@router.post("/reset-password")
def reset_password(payload: ResetIn, db: Session = Depends(get_db)):
    validate_password(payload.new_password)
    row = db.scalar(select(m.AuthToken).where(
        m.AuthToken.token_hash == token_hash(payload.token), m.AuthToken.kind == "reset",
        m.AuthToken.revoked.is_(False), m.AuthToken.expires_at > datetime.now(timezone.utc),
    ))
    if not row:
        raise HTTPException(400, "Invalid or expired reset token")
    user = db.get(m.User, row.user_id)
    user.password_hash = hash_password(payload.new_password)
    row.revoked = True
    db.query(m.AuthToken).filter(m.AuthToken.user_id == user.id, m.AuthToken.kind == "refresh").update({"revoked": True})
    db.commit()
    return {"message": "Password updated. Please sign in again."}


@router.get("/export")
def export_data(user=Depends(current_user), db: Session = Depends(get_db)):
    """Return all account data as a portable JSON document (GDPR-style export)."""
    posts = db.execute(select(m.Post).where(m.Post.user_id == user.id)).scalars().all()
    comments = db.execute(select(m.Comment).where(m.Comment.user_id == user.id)).scalars().all()
    videos = db.execute(select(m.Video).where(m.Video.creator_id == user.id)).scalars().all()
    return {
        "profile": user_public(db, user, user.id) | {"email": user.email, "language": user.language},
        "posts": [{"id": p.id, "body": p.body, "visibility": p.visibility,
                   "created_at": p.created_at.isoformat()} for p in posts],
        "comments": [{"id": c.id, "body": c.body, "target_type": c.target_type,
                      "target_id": c.target_id, "created_at": c.created_at.isoformat()} for c in comments],
        "videos": [{"id": v.id, "title": v.title, "description": v.description,
                    "created_at": v.created_at.isoformat()} for v in videos],
        "exported_at": datetime.now(timezone.utc).isoformat(),
        @router.post("/forgot-password")
def forgot_password(payload: ForgotIn, db: Session = Depends(get_db)):
    """यूजर के ईमेल पर पासवर्ड रीसेट करने का टोकन भेजने के लिए"""
    email = payload.email.strip().lower()
    user = db.scalar(select(m.User).where(m.User.email == email))
    if not user:
        # सुरक्षा कारणों से हम "Email sent" ही दिखाएंगे ताकि हैकर्स को पता न चले कि ईमेल मौजूद है या नहीं
        return {"message": "If the account exists, a reset token has been sent."}
    
    reset_token = new_opaque_token()
    db.add(m.AuthToken(
        user_id=user.id, token_hash=token_hash(reset_token), kind="reset",
        expires_at=datetime.now(timezone.utc) + timedelta(hours=2),
    ))
    db.commit()
    send_mail(email, "Reset your Zynora password", f"Your password reset token: {reset_token}")
    return {"message": "Password reset token sent successfully"}


@router.post("/reset-password")
def reset_password(payload: ResetIn, db: Session = Depends(get_db)):
    """नया पासवर्ड सेट करने के लिए"""
    row = db.scalar(select(m.AuthToken).where(
        m.AuthToken.token_hash == token_hash(payload.token),
        m.AuthToken.kind == "reset", m.AuthToken.revoked.is_(False),
        m.AuthToken.expires_at > datetime.now(timezone.utc),
    ))
    if not row:
        raise HTTPException(400, "Invalid or expired reset token")
        
    user = db.get(m.User, row.user_id)
    if not user:
        raise HTTPException(404, "User not found")
        
    password = validate_password(payload.password)
    user.password_hash = hash_password(password)
    row.revoked = True
    db.commit()
    return {"message": "Password reset successful"}

    }

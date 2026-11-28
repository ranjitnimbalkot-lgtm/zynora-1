"""Administrator-only dashboard APIs with role checks and audit logging."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..deps import admin_user
from ..schemas import AdminActionIn
from ..services import post_json, user_public, video_json

router = APIRouter(prefix="/admin", tags=["admin"])


def audit(db: Session, actor: m.User, action: str, target_type: str = "", target_id: int | None = None,
          details: str = "") -> None:
    db.add(m.AuditLog(actor_id=actor.id, action=action, target_type=target_type,
                      target_id=target_id, details=details[:500]))
    db.commit()


@router.get("/stats")
def stats(admin=Depends(admin_user), db: Session = Depends(get_db)):
    count = lambda model: db.scalar(select(func.count()).select_from(model)) or 0
    week_ago = datetime.now(timezone.utc) - timedelta(days=7)
    return {
        "users": count(m.User), "active_users": db.scalar(select(func.count()).select_from(m.User)
                     .where(m.User.is_active.is_(True), m.User.is_deleted.is_(False))) or 0,
        "posts": count(m.Post), "videos": count(m.Video), "comments": count(m.Comment),
        "communities": count(m.Community), "stories": count(m.Story),
        "open_reports": db.scalar(select(func.count()).select_from(m.Report)
                                  .where(m.Report.status == "open")) or 0,
        "new_users_7d": db.scalar(select(func.count()).select_from(m.User)
                                  .where(m.User.created_at >= week_ago)) or 0,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/users")
def users(q: str = "", cursor: int | None = None, limit: int = 20,
          admin=Depends(admin_user), db: Session = Depends(get_db)):
    stmt = select(m.User)
    if q:
        like = f"%{q[:100]}%"
        stmt = stmt.where(or_(m.User.username.ilike(like), m.User.email.ilike(like), m.User.display_name.ilike(like)))
    if cursor:
        stmt = stmt.where(m.User.id < cursor)
    rows = db.execute(stmt.order_by(m.User.id.desc()).limit(min(limit, 50) + 1)).scalars().all()
    return {"items": [user_public(db, u, admin.id) | {
        "email": u.email, "is_suspended": u.is_suspended, "is_active": u.is_active,
        "is_admin": u.is_admin, "is_deleted": u.is_deleted,
    } for u in rows[:limit]], "next_cursor": rows[limit - 1].id if len(rows) > limit else None}


@router.post("/users/{user_id}/suspend")
async def suspend(user_id: int, payload: AdminActionIn | None = None,
                  admin=Depends(admin_user), db: Session = Depends(get_db)):
    target = db.get(m.User, user_id)
    if not target or target.is_deleted:
        raise HTTPException(404, "User not found")
    if target.is_admin and target.id != admin.id:
        raise HTTPException(403, "Other administrators cannot be suspended here")
    target.is_suspended = True
    db.query(m.AuthToken).filter(m.AuthToken.user_id == user_id, m.AuthToken.kind == "refresh").update({"revoked": True})
    audit(db, admin, "user.suspend", "user", user_id, payload.reason if payload else "")
    return {"suspended": True}


@router.post("/users/{user_id}/restore")
async def restore(user_id: int, admin=Depends(admin_user), db: Session = Depends(get_db)):
    target = db.get(m.User, user_id)
    if not target:
        raise HTTPException(404, "User not found")
    target.is_suspended = False
    target.is_active = True
    audit(db, admin, "user.restore", "user", user_id)
    return {"suspended": False}


@router.put("/users/{user_id}/role")
async def set_role(user_id: int, payload: dict, admin=Depends(admin_user), db: Session = Depends(get_db)):
    target = db.get(m.User, user_id)
    if not target:
        raise HTTPException(404, "User not found")
    value = payload.get("is_admin")
    if not isinstance(value, bool):
        raise HTTPException(422, "is_admin must be a boolean")
    if user_id == admin.id and not value:
        raise HTTPException(400, "You cannot remove your own admin access")
    target.is_admin = value
    audit(db, admin, "user.role", "user", user_id, f"is_admin={value}")
    return {"is_admin": value}


@router.get("/posts")
def posts(cursor: int | None = None, limit: int = 20, admin=Depends(admin_user), db: Session = Depends(get_db)):
    stmt = select(m.Post)
    if cursor:
        stmt = stmt.where(m.Post.id < cursor)
    rows = db.execute(stmt.order_by(m.Post.id.desc()).limit(min(limit, 50) + 1)).scalars().all()
    return {"items": [post_json(db, p, admin.id) | {"is_hidden": p.is_hidden} for p in rows[:limit]],
            "next_cursor": rows[limit - 1].id if len(rows) > limit else None}


@router.post("/posts/{post_id}/visibility")
async def post_visibility(post_id: int, payload: dict, admin=Depends(admin_user), db: Session = Depends(get_db)):
    post = db.get(m.Post, post_id)
    if not post:
        raise HTTPException(404, "Post not found")
    hidden = bool(payload.get("hidden"))
    post.is_hidden = hidden
    audit(db, admin, "post.visibility", "post", post_id, f"hidden={hidden}")
    db.commit()
    return {"is_hidden": hidden}


@router.get("/videos")
def videos(cursor: int | None = None, limit: int = 20, admin=Depends(admin_user), db: Session = Depends(get_db)):
    stmt = select(m.Video)
    if cursor:
        stmt = stmt.where(m.Video.id < cursor)
    rows = db.execute(stmt.order_by(m.Video.id.desc()).limit(min(limit, 50) + 1)).scalars().all()
    return {"items": [video_json(db, v, admin.id) | {"is_hidden": v.is_hidden} for v in rows[:limit]],
            "next_cursor": rows[limit - 1].id if len(rows) > limit else None}


@router.post("/videos/{video_id}/visibility")
async def video_visibility(video_id: int, payload: dict, admin=Depends(admin_user), db: Session = Depends(get_db)):
    video = db.get(m.Video, video_id)
    if not video:
        raise HTTPException(404, "Video not found")
    hidden = bool(payload.get("hidden"))
    video.is_hidden = hidden
    audit(db, admin, "video.visibility", "video", video_id, f"hidden={hidden}")
    db.commit()
    return {"is_hidden": hidden}


@router.get("/reports")
def reports(status: str = "open", cursor: int | None = None, limit: int = 20,
            admin=Depends(admin_user), db: Session = Depends(get_db)):
    stmt = select(m.Report)
    if status != "all":
        stmt = stmt.where(m.Report.status == status)
    if cursor:
        stmt = stmt.where(m.Report.id < cursor)
    rows = db.execute(stmt.order_by(m.Report.id.desc()).limit(min(limit, 50) + 1)).scalars().all()
    return {"items": [{
        "id": r.id, "target_type": r.target_type, "target_id": r.target_id, "reason": r.reason,
        "details": r.details, "status": r.status, "created_at": r.created_at.isoformat(),
    } for r in rows[:limit]], "next_cursor": rows[limit - 1].id if len(rows) > limit else None}


@router.patch("/reports/{report_id}")
async def review_report(report_id: int, payload: AdminActionIn,
                        admin=Depends(admin_user), db: Session = Depends(get_db)):
    report = db.get(m.Report, report_id)
    if not report:
        raise HTTPException(404, "Report not found")
    status_value = payload.status or "resolved"
    if status_value not in ("reviewed", "resolved", "dismissed"):
        raise HTTPException(422, "Invalid status")
    report.status = status_value
    report.reviewed_by = admin.id
    report.reviewed_at = datetime.now(timezone.utc)
    if status_value == "resolved":
        model = {"post": m.Post, "video": m.Video, "comment": m.Comment, "user": m.User,
                 "message": m.Message, "community": m.Community, "story": m.Story}.get(report.target_type)
        target = db.get(model, report.target_id) if model else None
        if target and hasattr(target, "is_hidden"):
            target.is_hidden = True
        elif target and report.target_type == "user" and target.id != admin.id:
            target.is_suspended = True
        elif target and hasattr(target, "is_deleted"):
            target.is_deleted = True
    audit(db, admin, "report.review", "report", report_id, f"status={status_value}")
    return {"status": report.status}


@router.get("/communities")
def communities(cursor: int | None = None, limit: int = 20,
                admin=Depends(admin_user), db: Session = Depends(get_db)):
    stmt = select(m.Community)
    if cursor:
        stmt = stmt.where(m.Community.id < cursor)
    rows = db.execute(stmt.order_by(m.Community.id.desc()).limit(min(limit, 50) + 1)).scalars().all()
    return {"items": [{"id": c.id, "slug": c.slug, "name": c.name, "member_count": c.member_count,
                       "is_hidden": c.is_hidden, "is_private": c.is_private} for c in rows[:limit]],
            "next_cursor": rows[limit - 1].id if len(rows) > limit else None}


@router.post("/communities/{community_id}/visibility")
async def community_visibility(community_id: int, payload: dict,
                               admin=Depends(admin_user), db: Session = Depends(get_db)):
    community = db.get(m.Community, community_id)
    if not community:
        raise HTTPException(404, "Community not found")
    hidden = bool(payload.get("hidden"))
    community.is_hidden = hidden
    audit(db, admin, "community.visibility", "community", community_id, f"hidden={hidden}")
    db.commit()
    return {"is_hidden": hidden}


@router.get("/audit-logs")
def audit_logs(cursor: int | None = None, limit: int = 30,
               admin=Depends(admin_user), db: Session = Depends(get_db)):
    stmt = select(m.AuditLog)
    if cursor:
        stmt = stmt.where(m.AuditLog.id < cursor)
    rows = db.execute(stmt.order_by(m.AuditLog.id.desc()).limit(min(limit, 50) + 1)).scalars().all()
    return {"items": [{"id": r.id, "actor_id": r.actor_id, "action": r.action,
                       "target_type": r.target_type, "target_id": r.target_id, "details": r.details,
                       "created_at": r.created_at.isoformat()} for r in rows[:limit]],
            "next_cursor": rows[limit - 1].id if len(rows) > limit else None}

"""Notification inbox and per-type preferences."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..deps import current_user
from ..schemas import PrefIn
from ..services import user_mini

router = APIRouter(prefix="/notifications", tags=["notifications"])

KINDS = ["like", "comment", "reply", "follow", "subscription", "share", "story_view",
         "message", "group", "mention", "report_update"]


def note_json(db: Session, note: m.Notification) -> dict:
    actor = db.get(m.User, note.actor_id)
    return {
        "id": note.id,
        "kind": note.kind,
        "body": note.body,
        "is_read": note.is_read,
        "target_type": note.target_type,
        "target_id": note.target_id,
        "actor": user_mini(actor) if actor else None,
        "created_at": note.created_at.isoformat() if note.created_at else None,
    }


@router.get("")
def inbox(cursor: int | None = None, limit: int = 20, user=Depends(current_user), db: Session = Depends(get_db)):
    stmt = select(m.Notification).where(m.Notification.user_id == user.id)
    if cursor:
        stmt = stmt.where(m.Notification.id < cursor)
    rows = db.execute(stmt.order_by(m.Notification.id.desc()).limit(min(limit, 50) + 1)).scalars().all()
    has_more = len(rows) > limit
    return {"items": [note_json(db, n) for n in rows[:limit]],
            "next_cursor": rows[limit - 1].id if has_more else None, "has_more": has_more}


@router.get("/unread-count")
def unread_count(user=Depends(current_user), db: Session = Depends(get_db)):
    count = db.scalar(select(func.count()).select_from(m.Notification).where(
        m.Notification.user_id == user.id, m.Notification.is_read.is_(False))) or 0
    return {"count": count}


@router.post("/read")
def read_all(ids: list[int] | None = None, user=Depends(current_user), db: Session = Depends(get_db)):
    query = db.query(m.Notification).filter(m.Notification.user_id == user.id)
    if ids:
        query = query.filter(m.Notification.id.in_(ids[:200]))
    updated = query.update({"is_read": True}, synchronize_session=False)
    db.commit()
    return {"updated": updated}


@router.post("/{notification_id}/read")
def read_one(notification_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    note = db.get(m.Notification, notification_id)
    if not note or note.user_id != user.id:
        return {"updated": 0}
    note.is_read = True
    db.commit()
    return {"updated": 1}


@router.get("/prefs/list")
def pref_kinds(user=Depends(current_user), db: Session = Depends(get_db)):
    disabled = set(db.execute(
        select(m.NotificationPref.kind).where(m.NotificationPref.user_id == user.id,
                                              m.NotificationPref.enabled.is_(False))
    ).scalars().all())
    return {"items": [{"kind": kind, "enabled": kind not in disabled} for kind in KINDS]}


@router.get("/prefs")
def prefs(user=Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(m.NotificationPref).where(m.NotificationPref.user_id == user.id)).scalars().all()
    return {"items": [{"kind": r.kind, "enabled": r.enabled} for r in rows]}


@router.put("/prefs")
def set_pref(payload: PrefIn, user=Depends(current_user), db: Session = Depends(get_db)):
    if payload.kind not in KINDS:
        from fastapi import HTTPException
        raise HTTPException(422, "Unknown notification type")
    db.merge(m.NotificationPref(user_id=user.id, kind=payload.kind, enabled=payload.enabled))
    db.commit()
    return {"kind": payload.kind, "enabled": payload.enabled}

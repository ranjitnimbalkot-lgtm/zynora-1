"""User-facing reporting workflow (admins triage via /admin/reports)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..deps import current_user
from ..schemas import ReportIn
from ..security import clean_text

router = APIRouter(prefix="/reports", tags=["reports"])


def _exists(db: Session, target_type: str, target_id: int) -> bool:
    model = {
        "post": m.Post, "video": m.Video, "comment": m.Comment, "user": m.User,
        "message": m.Message, "community": m.Community, "story": m.Story,
    }.get(target_type)
    if not model:
        return False
    row = db.get(model, target_id)
    if not row:
        return False
    if hasattr(row, "is_deleted") and row.is_deleted:
        return False
    return True


@router.post("", status_code=201)
async def report(payload: ReportIn, user=Depends(current_user), db: Session = Depends(get_db)):
    if payload.target_type == "user":
        target = db.get(m.User, payload.target_id)
        if not target or target.id == user.id:
            raise HTTPException(400, "Cannot report this account")
    elif not _exists(db, payload.target_type, payload.target_id):
        raise HTTPException(404, "Content not found")
    existing = db.scalar(select(m.Report).where(
        m.Report.reporter_id == user.id, m.Report.target_type == payload.target_type,
        m.Report.target_id == payload.target_id, m.Report.status != "dismissed",
    ))
    if existing:
        raise HTTPException(409, "You have already reported this item")
    report = m.Report(
        reporter_id=user.id, target_type=payload.target_type, target_id=payload.target_id,
        reason=clean_text(payload.reason, 48), details=clean_text(payload.details, 1000),
    )
    db.add(report)
    db.commit()
    return {"id": report.id, "status": report.status, "message": "Report submitted for review"}


@router.get("/mine")
def my_reports(user=Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(m.Report).where(m.Report.reporter_id == user.id)
                      .order_by(m.Report.id.desc()).limit(50)).scalars().all()
    return {"items": [{"id": r.id, "target_type": r.target_type, "target_id": r.target_id,
                       "reason": r.reason, "status": r.status,
                       "created_at": r.created_at.isoformat()} for r in rows]}

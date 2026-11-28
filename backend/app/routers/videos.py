"""Short-form and long-form video publishing, feeds and engagement."""
from __future__ import annotations

import json
import shutil
import subprocess
import tempfile
from io import BytesIO
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from starlette.datastructures import Headers
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..config import settings
from ..db import get_db
from ..deps import current_user
from ..schemas import CommentIn
from ..security import clean_text
from ..services import comment_json, notify, paginate, video_json
from ..storage import process_upload

router = APIRouter(prefix="/videos", tags=["videos"])


def _duration(path: str) -> int | None:
    if not shutil.which("ffprobe"):
        return None
    try:
        out = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", path],
            capture_output=True, text=True, timeout=15, check=True,
        ).stdout
        return int(float(json.loads(out)["format"]["duration"]))
    except Exception:
        return None


@router.post("/upload", status_code=201)
async def upload_video(
    file: UploadFile = File(...),
    kind: str = Form(default="short"),
    title: str = Form(default=""),
    description: str = Form(default=""),
    category: str = Form(default="general"),
    thumbnail: UploadFile | None = File(default=None),
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    if kind not in ("short", "long"):
        raise HTTPException(422, "kind must be 'short' or 'long'")
    stored = await process_upload(file, {"video"})
    if kind == "short":
        duration = _duration(f"{settings.storage_dir}/{stored.path}") if settings.storage_backend == "local" else None
        if duration and duration > 180:
            raise HTTPException(413, "Short videos must be 180 seconds or less")
    else:
        duration = None
    media = m.Media(owner_id=user.id, **stored.__dict__)
    media.duration = duration
    db.add(media)
    db.flush()

    thumb_id = None
    thumb_source = thumbnail
    if not thumb_source and settings.storage_backend == "local" and shutil.which("ffmpeg"):
        # Auto-generate a thumbnail from the first second of long-form videos.
        with tempfile.TemporaryDirectory() as tmpdir:
            frame = Path(tmpdir) / "frame.jpg"
            try:
                subprocess.run(
                    ["ffmpeg", "-hide_banner", "-loglevel", "error", "-ss", "1",
                     "-i", f"{settings.storage_dir}/{stored.path}", "-frames:v", "1",
                     "-q:v", "4", str(frame)], capture_output=True, timeout=60, check=True,
                )
                if frame.exists():
                    thumb_source = UploadFile(
                        file=BytesIO(frame.read_bytes()), filename="auto-thumbnail.jpg",
                        headers=Headers({"content-type": "image/jpeg"}),
                    )
            except (subprocess.SubprocessError, OSError):
                thumb_source = None
    if thumb_source:
        thumb = await process_upload(thumb_source, {"image"})
        thumb_media = m.Media(owner_id=user.id, **thumb.__dict__)
        db.add(thumb_media)
        db.flush()
        thumb_id = thumb_media.id

    video = m.Video(
        creator_id=user.id, media_id=media.id, thumbnail_id=thumb_id, kind=kind,
        title=clean_text(title, 160), description=clean_text(description, 4000),
        category=clean_text(category, 48) or "general",
    )
    db.add(video)
    db.commit()
    db.refresh(video)
    return video_json(db, video, user.id)


@router.get("")
def list_videos(kind: str = "short", category: str | None = None, cursor: int | None = None,
                limit: int = 20, user=Depends(current_user), db: Session = Depends(get_db)):
    if kind not in ("short", "long"):
        raise HTTPException(422, "Invalid video kind")
    stmt = select(m.Video).where(m.Video.kind == kind, m.Video.is_deleted.is_(False), m.Video.is_hidden.is_(False))
    if category:
        stmt = stmt.where(m.Video.category == category)
    stmt = stmt.where(
        m.Video.creator_id.notin_(select(m.Block.blocked_id).where(m.Block.blocker_id == user.id)),
        m.Video.creator_id.notin_(select(m.Block.blocker_id).where(m.Block.blocked_id == user.id)),
        m.Video.creator_id.notin_(select(m.Mute.muted_id).where(m.Mute.muter_id == user.id)),
    )
    rows, meta = paginate(stmt, db, cursor, limit, m.Video.id)
    return {"items": [video_json(db, v, user.id) for v in rows], **meta}


@router.get("/categories")
def categories(user=Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(m.Video.category).distinct().where(m.Video.is_deleted.is_(False))).scalars().all()
    return {"items": sorted(rows)}


@router.get("/{video_id}")
async def get_video(video_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    video = db.get(m.Video, video_id)
    if not video or video.is_deleted or video.is_hidden:
        raise HTTPException(404, "Video not found")
    video.views += 1
    db.commit()
    return video_json(db, video, user.id)


@router.post("/{video_id}/like")
async def like_video(video_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    video = db.get(m.Video, video_id)
    if not video or video.is_deleted:
        raise HTTPException(404, "Video not found")
    if db.get(m.Like, (user.id, "video", video_id)):
        return {"liked": True, "like_count": video.like_count}
    db.add(m.Like(user_id=user.id, target_type="video", target_id=video_id))
    video.like_count += 1
    db.commit()
    await notify(db, video.creator_id, user.id, "like", "liked your video", "video", video_id)
    return {"liked": True, "like_count": video.like_count}


@router.delete("/{video_id}/like")
def unlike_video(video_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    video = db.get(m.Video, video_id)
    row = db.get(m.Like, (user.id, "video", video_id))
    if row:
        db.delete(row)
        if video:
            video.like_count = max(0, video.like_count - 1)
        db.commit()
    return {"liked": False, "like_count": video.like_count if video else 0}


@router.get("/{video_id}/comments")
def comments(video_id: int, cursor: int | None = None, limit: int = 20,
             user=Depends(current_user), db: Session = Depends(get_db)):
    stmt = select(m.Comment).where(m.Comment.target_type == "video", m.Comment.target_id == video_id,
                                   m.Comment.is_deleted.is_(False))
    rows, meta = paginate(stmt, db, cursor, limit, m.Comment.id)
    return {"items": [comment_json(db, c, user.id) for c in rows], **meta}


@router.post("/{video_id}/comments", status_code=201)
async def add_comment(video_id: int, payload: CommentIn, user=Depends(current_user), db: Session = Depends(get_db)):
    video = db.get(m.Video, video_id)
    if not video or video.is_deleted:
        raise HTTPException(404, "Video not found")
    body = clean_text(payload.body, 2000)
    if not body:
        raise HTTPException(422, "Comment cannot be empty")
    comment = m.Comment(user_id=user.id, target_type="video", target_id=video_id, body=body, parent_id=payload.parent_id)
    db.add(comment)
    video.comment_count += 1
    db.commit()
    db.refresh(comment)
    await notify(db, video.creator_id, user.id, "comment", f"{user.display_name} commented on your video", "video", video_id)
    return comment_json(db, comment, user.id)


@router.delete("/{video_id}/comments/{comment_id}")
def delete_comment(video_id: int, comment_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    comment = db.get(m.Comment, comment_id)
    if not comment or comment.target_type != "video" or comment.target_id != video_id or comment.is_deleted:
        raise HTTPException(404, "Comment not found")
    if comment.user_id != user.id and not user.is_admin:
        raise HTTPException(403, "Not your comment")
    comment.is_deleted = True
    video = db.get(m.Video, video_id)
    if video:
        video.comment_count = max(0, video.comment_count - 1)
    db.commit()
    return {"message": "Comment deleted"}


@router.delete("/{video_id}")
def delete_video(video_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    video = db.get(m.Video, video_id)
    if not video or (video.creator_id != user.id and not user.is_admin):
        raise HTTPException(404, "Video not found")
    video.is_deleted = True
    db.commit()
    return {"message": "Video deleted"}

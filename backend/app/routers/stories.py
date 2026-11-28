"""Ephemeral image/video stories with viewer privacy controls."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..deps import current_user
from ..security import clean_text
from ..services import media_json, notify, user_mini, user_public
from ..storage import process_upload

router = APIRouter(prefix="/stories", tags=["stories"])


def story_json(db: Session, story: m.Story, viewer_id: int) -> dict:
    author = db.get(m.User, story.user_id)
    viewed = db.get(m.StoryView, (story.id, viewer_id)) is not None
    return {
        "id": story.id,
        "caption": story.caption,
        "author": user_mini(author) if author else None,
        "media": media_json(db, story.media_id),
        "visibility": story.visibility,
        "viewed": viewed,
        "viewers_count": story.viewers_count if author and (author.id == viewer_id or author.show_story_viewers) else None,
        "created_at": story.created_at.isoformat() if story.created_at else None,
        "expires_at": story.expires_at.isoformat() if story.expires_at else None,
    }


@router.post("", status_code=201)
async def create_story(
    file: UploadFile = File(...),
    caption: str = Form(default=""),
    visibility: str = Form(default="public"),
    hours: int = Form(default=24, ge=1, le=168),
    user=Depends(current_user),
    db: Session = Depends(get_db),
):
    if visibility not in ("public", "followers"):
        raise HTTPException(422, "Invalid visibility")
    stored = await process_upload(file, {"image", "video"})
    media = m.Media(owner_id=user.id, **stored.__dict__)
    db.add(media)
    db.flush()
    story = m.Story(
        user_id=user.id, media_id=media.id, caption=clean_text(caption, 300),
        visibility=visibility, expires_at=datetime.now(timezone.utc) + timedelta(hours=hours),
    )
    db.add(story)
    db.commit()
    db.refresh(story)
    return story_json(db, story, user.id)


@router.get("")
def inbox(cursor: int | None = None, limit: int = 30, user=Depends(current_user), db: Session = Depends(get_db)):
    """Active stories from people you follow (plus your own), most recent first."""
    following = select(m.Follow.following_id).where(m.Follow.follower_id == user.id)
    stmt = select(m.Story).where(
        m.Story.is_deleted.is_(False),
        m.Story.expires_at > datetime.now(timezone.utc),
        or_(m.Story.user_id == user.id, m.Story.user_id.in_(following)),
        m.Story.user_id.notin_(select(m.Block.blocked_id).where(m.Block.blocker_id == user.id)),
        m.Story.user_id.notin_(select(m.Block.blocker_id).where(m.Block.blocked_id == user.id)),
    )
    if cursor:
        stmt = stmt.where(m.Story.id < cursor)
    rows = db.execute(stmt.order_by(m.Story.id.desc()).limit(limit * 3)).scalars().all()
    grouped: dict[int, list[dict]] = {}
    for story in rows:
        if story.visibility == "followers" and story.user_id != user.id and not db.get(m.Follow, (user.id, story.user_id)):
            continue
        grouped.setdefault(story.user_id, []).append(story_json(db, story, user.id))
    items = []
    for uid, stories in list(grouped.items())[:limit]:
        author = db.get(m.User, uid)
        items.append({
            "user": user_public(db, author, user.id) if author else None,
            "stories": stories,
            "has_unviewed": any(not s["viewed"] for s in stories),
        })
    return {"items": items, "next_cursor": rows[-1].id if len(rows) >= limit * 3 else None}


@router.get("/me")
def my_stories(user=Depends(current_user), db: Session = Depends(get_db)):
    rows = db.execute(select(m.Story).where(
        m.Story.user_id == user.id, m.Story.is_deleted.is_(False),
        m.Story.expires_at > datetime.now(timezone.utc)
    ).order_by(m.Story.id.desc())).scalars().all()
    return {"items": [story_json(db, s, user.id) for s in rows]}


@router.get("/{story_id}")
async def view_story(story_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    story = db.get(m.Story, story_id)
    if not story or story.is_deleted or story.expires_at <= datetime.now(timezone.utc):
        raise HTTPException(404, "Story not found or expired")
    author = db.get(m.User, story.user_id)
    if story.visibility == "followers" and story.user_id != user.id and not db.get(m.Follow, (user.id, story.user_id)):
        raise HTTPException(403, "This story is for followers only")
    if author and (author.is_private or db.get(m.Block, (author.id, user.id))):
        if story.user_id != user.id and not db.get(m.Follow, (user.id, story.user_id)):
            raise HTTPException(403, "This story is private")
    if not db.get(m.StoryView, (story.id, user.id)) and story.user_id != user.id:
        db.add(m.StoryView(story_id=story.id, viewer_id=user.id))
        story.viewers_count += 1
        db.commit()
        await notify(db, story.user_id, user.id, "story_view", f"{user.display_name} viewed your story", "story", story.id)
    return story_json(db, story, user.id)


@router.get("/{story_id}/viewers")
def story_viewers(story_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    story = db.get(m.Story, story_id)
    if not story or story.user_id != user.id:
        raise HTTPException(404, "Story not found")
    if not user.show_story_viewers:
        raise HTTPException(403, "Viewer list is disabled in your privacy settings")
    rows = db.execute(select(m.StoryView).where(m.StoryView.story_id == story_id).order_by(m.StoryView.viewed_at.desc())).scalars().all()
    return {"items": [{"user": user_public(db, db.get(m.User, r.viewer_id), user.id),
                       "viewed_at": r.viewed_at.isoformat()} for r in rows if db.get(m.User, r.viewer_id)]}


@router.delete("/{story_id}")
def delete_story(story_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    story = db.get(m.Story, story_id)
    if not story or (story.user_id != user.id and not user.is_admin):
        raise HTTPException(404, "Story not found")
    story.is_deleted = True
    db.commit()
    return {"message": "Story deleted"}

"""Profiles, follows, privacy, blocking, muting and avatar/cover uploads."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..deps import current_user
from ..security import clean_text
from ..services import can_view, notify, paginate, post_json, user_public
from ..storage import process_upload, remove_media

router = APIRouter(prefix="/users", tags=["users"])


@router.post("/me/avatar")
async def upload_avatar(file: UploadFile = File(...), user=Depends(current_user), db: Session = Depends(get_db)):
    stored = await process_upload(file, {"image"})
    media = m.Media(owner_id=user.id, **stored.__dict__)
    db.add(media)
    user.avatar_url = stored.url
    db.commit()
    return {"avatar_url": stored.url}


@router.post("/me/cover")
async def upload_cover(file: UploadFile = File(...), user=Depends(current_user), db: Session = Depends(get_db)):
    stored = await process_upload(file, {"image"})
    db.add(m.Media(owner_id=user.id, **stored.__dict__))
    user.cover_url = stored.url
    db.commit()
    return {"cover_url": stored.url}


@router.get("/suggested")
def suggested(user=Depends(current_user), db: Session = Depends(get_db)):
    following_ids = set(db.execute(
        select(m.Follow.following_id).where(m.Follow.follower_id == user.id)
    ).scalars().all())
    blocked_ids = set(db.execute(
        select(m.Block.blocked_id).where(m.Block.blocker_id == user.id)
    ).scalars().all())
    rows = db.execute(
        select(m.User).where(
            m.User.is_active.is_(True), m.User.is_deleted.is_(False),
            m.User.id != user.id, m.User.id.notin_(following_ids | blocked_ids),
            m.User.is_private.is_(False),
        ).limit(10)
    ).scalars().all()
    return [user_public(db, r, user.id) for r in rows]


@router.get("/{identifier}")
def get_user(identifier: str, user=Depends(current_user), db: Session = Depends(get_db)):
    target = db.scalar(select(m.User).where(
        (m.User.username == identifier.lower()) | (m.User.id == int(identifier)) if identifier.isdigit() else (m.User.username == identifier.lower())
    ))
    if not target or target.is_deleted or target.is_suspended:
        raise HTTPException(404, "User not found")
    data = user_public(db, target, user.id)
    if target.is_private and not data["is_following"] and target.id != user.id:
        data.update({"bio": "", "posts_count": 0, "avatar_url": None, "cover_url": None})
    return data


def _get_user(db: Session, user_id: int) -> m.User:
    target = db.get(m.User, user_id)
    if not target or target.is_deleted or target.is_suspended:
        raise HTTPException(404, "User not found")
    return target


@router.post("/{user_id}/follow")
async def follow(user_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    target = _get_user(db, user_id)
    if target.id == user.id:
        raise HTTPException(400, "You cannot follow yourself")
    if db.get(m.Follow, (user.id, user_id)):
        raise HTTPException(409, "Already following")
    if db.get(m.Block, (target.id, user.id)):
        raise HTTPException(403, "This user has blocked you")
    db.add(m.Follow(follower_id=user.id, following_id=user_id))
    db.commit()
    await notify(db, user_id, user.id, "follow", f"{user.display_name} started following you", "user", user.id)
    return {"following": True, "followers_count": user_public(db, target, user.id)["followers_count"]}


@router.delete("/{user_id}/follow")
def unfollow(user_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(m.Follow, (user.id, user_id))
    if row:
        db.delete(row)
        db.commit()
    return {"following": False}


@router.get("/{user_id}/followers")
def followers(user_id: int, cursor: int | None = None, limit: int = 20, user=Depends(current_user), db: Session = Depends(get_db)):
    rows, meta = paginate(select(m.Follow).where(m.Follow.following_id == user_id), db, cursor, limit, m.Follow.follower_id)
    ids = [r.follower_id for r in rows]
    users = [db.get(m.User, i) for i in ids]
    return {"items": [user_public(db, u, user.id) for u in users if u], **meta}


@router.get("/{user_id}/following")
def following(user_id: int, cursor: int | None = None, limit: int = 20, user=Depends(current_user), db: Session = Depends(get_db)):
    if user_id != user.id and (_get_user(db, user_id).is_private):
        raise HTTPException(403, "This list is private")
    rows, meta = paginate(select(m.Follow).where(m.Follow.follower_id == user_id), db, cursor, limit, m.Follow.following_id)
    ids = [r.following_id for r in rows]
    users = [db.get(m.User, i) for i in ids]
    return {"items": [user_public(db, u, user.id) for u in users if u], **meta}


@router.get("/{user_id}/posts")
def user_posts(user_id: int, cursor: int | None = None, limit: int = 20, user=Depends(current_user), db: Session = Depends(get_db)):
    target = _get_user(db, user_id)
    if not can_view(db, target, user.id):
        raise HTTPException(403, "This account is private")
    stmt = select(m.Post).where(m.Post.user_id == user_id, m.Post.is_deleted.is_(False), m.Post.is_hidden.is_(False))
    rows, meta = paginate(stmt, db, cursor, limit, m.Post.id)
    return {"items": [post_json(db, p, user.id) for p in rows], **meta}


@router.get("/{user_id}/videos")
def user_videos(user_id: int, kind: str = "long", cursor: int | None = None, limit: int = 20,
                user=Depends(current_user), db: Session = Depends(get_db)):
    _get_user(db, user_id)
    stmt = select(m.Video).where(m.Video.creator_id == user_id, m.Video.kind == kind,
                                 m.Video.is_deleted.is_(False), m.Video.is_hidden.is_(False))
    from ..services import video_json
    rows, meta = paginate(stmt, db, cursor, limit, m.Video.id)
    return {"items": [video_json(db, v, user.id) for v in rows], **meta}


@router.post("/{user_id}/block")
def block(user_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    if user_id == user.id:
        raise HTTPException(400, "Cannot block yourself")
    _get_user(db, user_id)
    db.merge(m.Block(blocker_id=user.id, blocked_id=user_id))
    db.query(m.Follow).filter(
        ((m.Follow.follower_id == user.id) & (m.Follow.following_id == user_id)) |
        ((m.Follow.follower_id == user_id) & (m.Follow.following_id == user.id))
    ).delete()
    db.commit()
    return {"blocked": True}


@router.delete("/{user_id}/block")
def unblock(user_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(m.Block, (user.id, user_id))
    if row:
        db.delete(row)
        db.commit()
    return {"blocked": False}


@router.post("/{user_id}/mute")
def mute(user_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    _get_user(db, user_id)
    db.merge(m.Mute(muter_id=user.id, muted_id=user_id))
    db.commit()
    return {"muted": True}


@router.delete("/{user_id}/mute")
def unmute(user_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(m.Mute, (user.id, user_id))
    if row:
        db.delete(row)
        db.commit()
    return {"muted": False}


@router.get("/me/blocks")
def blocked_users(user=Depends(current_user), db: Session = Depends(get_db)):
    ids = db.execute(select(m.Block.blocked_id).where(m.Block.blocker_id == user.id)).scalars().all()
    return [user_public(db, db.get(m.User, i), user.id) for i in ids if db.get(m.User, i)]


@router.post("/{user_id}/subscribe")
async def subscribe(user_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    target = _get_user(db, user_id)
    if target.id == user.id:
        raise HTTPException(400, "Cannot subscribe to yourself")
    db.merge(m.Subscription(subscriber_id=user.id, creator_id=user_id))
    db.commit()
    await notify(db, user_id, user.id, "subscription", f"{user.display_name} subscribed to your channel", "user", user.id)
    return {"subscribed": True}


@router.delete("/{user_id}/subscribe")
def unsubscribe(user_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(m.Subscription, (user.id, user_id))
    if row:
        db.delete(row)
        db.commit()
    return {"subscribed": False}

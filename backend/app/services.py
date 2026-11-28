"""Shared serialisation, privacy and notification helpers used by all routers."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models as m
from .events import hub
from .security import clean_text, hashtags


def user_public(db: Session, user: m.User, viewer_id: int | None = None) -> dict[str, Any]:
    followers = db.scalar(select(func.count()).select_from(m.Follow).where(m.Follow.following_id == user.id)) or 0
    following = db.scalar(select(func.count()).select_from(m.Follow).where(m.Follow.follower_id == user.id)) or 0
    posts = db.scalar(
        select(func.count()).select_from(m.Post).where(m.Post.user_id == user.id, m.Post.is_deleted.is_(False))
    ) or 0
    is_following = bool(
        viewer_id and db.get(m.Follow, (viewer_id, user.id))
    )
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "bio": user.bio,
        "avatar_url": user.avatar_url,
        "cover_url": user.cover_url,
        "is_private": user.is_private,
        "verified": user.email_verified,
        "followers_count": followers,
        "following_count": following,
        "posts_count": posts,
        "is_following": is_following,
        "is_me": viewer_id == user.id,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def user_mini(user: m.User) -> dict[str, Any]:
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "avatar_url": user.avatar_url,
        "verified": user.email_verified,
    }


def media_json(db: Session, media_id: int | None) -> dict[str, Any] | None:
    if not media_id:
        return None
    media = db.get(m.Media, media_id)
    if not media:
        return None
    return {
        "id": media.id, "kind": media.kind, "url": media.url, "mime_type": media.mime_type,
        "width": media.width, "height": media.height, "duration": media.duration,
        "original_name": media.original_name, "size": media.size,
    }


def post_media(db: Session, post_id: int) -> list[dict[str, Any]]:
    rows = db.execute(
        select(m.PostMedia.media_id).where(m.PostMedia.post_id == post_id).order_by(m.PostMedia.position)
    ).scalars().all()
    return [item for mid in rows if (item := media_json(db, mid))]


def post_json(db: Session, post: m.Post, viewer_id: int | None = None) -> dict[str, Any]:
    author = db.get(m.User, post.user_id)
    liked = bool(viewer_id and db.get(m.Like, (viewer_id, "post", post.id)))
    community = db.get(m.Community, post.community_id) if post.community_id else None
    return {
        "id": post.id,
        "body": post.body,
        "author": user_mini(author) if author else None,
        "media": post_media(db, post.id),
        "visibility": post.visibility,
        "community": {"id": community.id, "slug": community.slug, "name": community.name} if community else None,
        "like_count": post.like_count,
        "comment_count": post.comment_count,
        "share_count": post.share_count,
        "liked": liked,
        "created_at": post.created_at.isoformat() if post.created_at else None,
        "updated_at": post.updated_at.isoformat() if post.updated_at else None,
    }


def video_json(db: Session, video: m.Video, viewer_id: int | None = None) -> dict[str, Any]:
    creator = db.get(m.User, video.creator_id)
    liked = bool(viewer_id and db.get(m.Like, (viewer_id, "video", video.id)))
    subscribed = bool(viewer_id and db.get(m.Subscription, (viewer_id, video.creator_id)))
    return {
        "id": video.id,
        "kind": video.kind,
        "title": video.title,
        "description": video.description,
        "category": video.category,
        "creator": user_mini(creator) if creator else None,
        "media": media_json(db, video.media_id),
        "thumbnail": media_json(db, video.thumbnail_id),
        "views": video.views,
        "like_count": video.like_count,
        "comment_count": video.comment_count,
        "liked": liked,
        "subscribed": subscribed,
        "created_at": video.created_at.isoformat() if video.created_at else None,
    }


def comment_json(db: Session, comment: m.Comment, viewer_id: int | None = None) -> dict[str, Any]:
    author = db.get(m.User, comment.user_id)
    liked = bool(viewer_id and db.get(m.Like, (viewer_id, "comment", comment.id)))
    return {
        "id": comment.id,
        "body": comment.body,
        "author": user_mini(author) if author else None,
        "parent_id": comment.parent_id,
        "like_count": comment.like_count,
        "liked": liked,
        "created_at": comment.created_at.isoformat() if comment.created_at else None,
    }


def can_view(db: Session, author: m.User, viewer_id: int | None) -> bool:
    if author.id == viewer_id:
        return True
    if not viewer_id or author.is_suspended or author.is_deleted:
        return False
    if not author.is_private:
        return True
    return db.get(m.Follow, (viewer_id, author.id)) is not None


def blocked(db: Session, a: int, b: int) -> bool:
    return db.get(m.Block, (a, b)) is not None or db.get(m.Block, (b, a)) is not None


def require_visible_post(db: Session, post_id: int, viewer_id: int | None) -> m.Post:
    post = db.get(m.Post, post_id)
    if not post or post.is_deleted or post.is_hidden:
        raise HTTPException(404, "Post not found")
    author = db.get(m.User, post.user_id)
    if not author or not can_view(db, author, viewer_id) or blocked(db, author.id, viewer_id or 0):
        raise HTTPException(404, "Post not found")
    return post


def sync_hashtags(db: Session, post_id: int, body: str) -> None:
    tags = hashtags(body)
    db.query(m.PostHashtag).filter(m.PostHashtag.post_id == post_id).delete()
    for tag in tags:
        row = db.scalar(select(m.Hashtag).where(m.Hashtag.tag == tag))
        if not row:
            row = m.Hashtag(tag=tag, count=0)
            db.add(row)
            db.flush()
        row.count += 1
        db.add(m.PostHashtag(post_id=post_id, hashtag_id=row.id))


def unsync_hashtags(db: Session, post_id: int) -> None:
    links = db.execute(select(m.PostHashtag.hashtag_id).where(m.PostHashtag.post_id == post_id)).scalars().all()
    for tag_id in links:
        tag = db.get(m.Hashtag, tag_id)
        if tag:
            tag.count = max(0, tag.count - 1)
    db.query(m.PostHashtag).filter(m.PostHashtag.post_id == post_id).delete()


async def notify(
    db: Session, user_id: int, actor_id: int, kind: str, body: str,
    target_type: str | None = None, target_id: int | None = None,
) -> None:
    if user_id == actor_id:
        return
    pref = db.get(m.NotificationPref, (user_id, kind))
    if pref and not pref.enabled:
        return
    note = m.Notification(
        user_id=user_id, actor_id=actor_id, kind=kind, body=clean_text(body, 300),
        target_type=target_type, target_id=target_id,
    )
    db.add(note)
    db.flush()
    actor = db.get(m.User, actor_id)
    await hub.send(user_id, {
        "type": "notification",
        "data": {
            "id": note.id, "kind": kind, "body": note.body, "is_read": False,
            "created_at": note.created_at.isoformat() if note.created_at else None,
            "actor": user_mini(actor) if actor else None,
            "target_type": target_type, "target_id": target_id,
        },
    })


def paginate(statement, db: Session, cursor: int | None, limit: int, id_column=None):
    """Keyset pagination. Pass id_column for models without an `id` primary key."""
    limit = max(1, min(limit, 50))
    col = id_column if id_column is not None else statement.column_descriptions[0]["entity"].id
    if cursor:
        statement = statement.where(col < cursor)
    rows = db.execute(statement.order_by(col.desc()).limit(limit + 1)).scalars().all()
    has_more = len(rows) > limit
    last = getattr(rows[limit - 1], col.name) if rows and has_more else None
    return rows[:limit], {"next_cursor": last, "has_more": has_more}

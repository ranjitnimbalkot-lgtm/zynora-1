"""Search and explore with privacy-aware filtering and pagination."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..deps import current_user
from ..services import post_json, user_public, video_json

router = APIRouter(prefix="/search", tags=["search"])


def _blocked_filter(column, user_id: int):
    return [
        column.notin_(select(m.Block.blocked_id).where(m.Block.blocker_id == user_id)),
        column.notin_(select(m.Block.blocker_id).where(m.Block.blocked_id == user_id)),
    ]


@router.get("")
def search(q: str = Query(min_length=1, max_length=100),
           type: str = Query("all", pattern="^(all|users|posts|hashtags|communities|videos)$"),
           cursor: int | None = None, limit: int = 20,
           user=Depends(current_user), db: Session = Depends(get_db)):
    term = q.strip()
    like = f"%{term.lstrip('#')}%"
    result: dict = {"query": term, "type": type}

    if type in ("all", "users"):
        stmt = select(m.User).where(
            m.User.is_deleted.is_(False), m.User.is_suspended.is_(False), m.User.is_active.is_(True),
            or_(m.User.username.ilike(like), m.User.display_name.ilike(like), m.User.bio.ilike(like)),
        )
        rows = db.execute(stmt.limit(min(limit, 50))).scalars().all()
        result["users"] = [user_public(db, u, user.id) for u in rows]

    if type in ("all", "posts"):
        stmt = select(m.Post).join(m.User, m.User.id == m.Post.user_id).where(
            m.Post.is_deleted.is_(False), m.Post.is_hidden.is_(False),
            m.Post.visibility == "public", m.User.is_private.is_(False),
            or_(m.Post.body.ilike(like),
                m.Post.id.in_(select(m.PostHashtag.post_id).join(m.Hashtag).where(m.Hashtag.tag.ilike(like)))),
            *_blocked_filter(m.Post.user_id, user.id),
        )
        if cursor:
            stmt = stmt.where(m.Post.id < cursor)
        rows = db.execute(stmt.order_by(m.Post.id.desc()).limit(min(limit, 50) + 1)).scalars().all()
        result["posts"] = [post_json(db, p, user.id) for p in rows[:limit]]
        result["posts_next_cursor"] = rows[limit - 1].id if len(rows) > limit else None

    if type in ("all", "hashtags"):
        tags = db.execute(select(m.Hashtag).where(m.Hashtag.tag.ilike(like))
                          .order_by(m.Hashtag.count.desc()).limit(min(limit, 50))).scalars().all()
        result["hashtags"] = [{"tag": t.tag, "count": t.count} for t in tags]

    if type in ("all", "communities"):
        communities = db.execute(select(m.Community).where(
            m.Community.is_hidden.is_(False),
            or_(m.Community.name.ilike(like), m.Community.slug.ilike(like), m.Community.description.ilike(like)),
        ).order_by(m.Community.member_count.desc()).limit(min(limit, 50))).scalars().all()
        result["communities"] = [{
            "id": c.id, "slug": c.slug, "name": c.name, "description": c.description,
            "avatar_url": c.avatar_url, "member_count": c.member_count, "is_private": c.is_private,
        } for c in communities]

    if type == "videos":
        stmt = select(m.Video).where(
            m.Video.is_deleted.is_(False), m.Video.is_hidden.is_(False),
            or_(m.Video.title.ilike(like), m.Video.description.ilike(like), m.Video.category.ilike(like)),
            *_blocked_filter(m.Video.creator_id, user.id),
        )
        if cursor:
            stmt = stmt.where(m.Video.id < cursor)
        rows = db.execute(stmt.order_by(m.Video.id.desc()).limit(min(limit, 50) + 1)).scalars().all()
        result["videos"] = [video_json(db, v, user.id) for v in rows[:limit]]
        result["videos_next_cursor"] = rows[limit - 1].id if len(rows) > limit else None

    return result


@router.get("/explore")
def explore(user=Depends(current_user), db: Session = Depends(get_db)):
    """Personalised discovery: popular public posts, creators, topics and communities."""
    popular = db.execute(select(m.Post).where(
        m.Post.is_deleted.is_(False), m.Post.is_hidden.is_(False), m.Post.visibility == "public",
        m.Post.user_id.notin_(select(m.Block.blocked_id).where(m.Block.blocker_id == user.id)),
    ).order_by(m.Post.like_count.desc(), m.Post.id.desc()).limit(12)).scalars().all()
    tags = db.execute(select(m.Hashtag).order_by(m.Hashtag.count.desc(), m.Hashtag.id.desc()).limit(12)).scalars().all()
    communities = db.execute(select(m.Community).where(m.Community.is_hidden.is_(False))
                             .order_by(m.Community.member_count.desc()).limit(8)).scalars().all()
    creators = db.execute(select(m.User).where(
        m.User.is_private.is_(False), m.User.is_deleted.is_(False), m.User.is_suspended.is_(False),
        m.User.id != user.id,
    ).order_by(m.User.id.desc()).limit(8)).scalars().all()
    return {
        "popular_posts": [post_json(db, p, user.id) for p in popular],
        "trending_hashtags": [{"tag": t.tag, "count": t.count} for t in tags],
        "communities": [{"id": c.id, "slug": c.slug, "name": c.name, "description": c.description,
                         "avatar_url": c.avatar_url, "member_count": c.member_count} for c in communities],
        "creators": [user_public(db, c, user.id) for c in creators],
    }


@router.get("/hashtags/{tag}")
def hashtag_posts(tag: str, cursor: int | None = None, limit: int = 20,
                  user=Depends(current_user), db: Session = Depends(get_db)):
    stmt = select(m.Post).join(m.PostHashtag).join(m.Hashtag).where(
        m.Hashtag.tag == tag.lstrip("#").lower(), m.Post.is_deleted.is_(False),
        m.Post.is_hidden.is_(False), m.Post.visibility == "public",
    )
    if cursor:
        stmt = stmt.where(m.Post.id < cursor)
    rows = db.execute(stmt.order_by(m.Post.id.desc()).limit(min(limit, 50) + 1)).scalars().all()
    return {"items": [post_json(db, p, user.id) for p in rows[:limit]],
            "next_cursor": rows[limit - 1].id if len(rows) > limit else None}

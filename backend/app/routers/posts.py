"""Posts: feeds, creation, editing, media, likes, comments, replies and shares."""
from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..deps import current_user
from ..schemas import CommentIn, PostIn
from ..security import clean_text
from ..services import (
    blocked, comment_json, notify, paginate, post_json, require_visible_post,
    sync_hashtags, unsync_hashtags,
)
from ..storage import process_upload

router = APIRouter(prefix="/posts", tags=["posts"])


def _feed_filters(db: Session, me: m.User, scope: str):
    following = select(m.Follow.following_id).where(m.Follow.follower_id == me.id)
    conditions = [
        m.Post.is_deleted.is_(False),
        m.Post.is_hidden.is_(False),
        or_(m.Post.visibility == "public", m.Post.user_id == me.id, m.Post.user_id.in_(following)),
        or_(m.User.is_private.is_(False), m.Post.user_id == me.id, m.Post.user_id.in_(following)),
        m.Post.user_id.notin_(select(m.Block.blocked_id).where(m.Block.blocker_id == me.id)),
        m.Post.user_id.notin_(select(m.Block.blocker_id).where(m.Block.blocked_id == me.id)),
        m.Post.user_id.notin_(select(m.Mute.muted_id).where(m.Mute.muter_id == me.id)),
    ]
    if scope == "following":
        conditions.append(or_(m.Post.user_id == me.id, m.Post.user_id.in_(following)))
    return conditions


@router.get("")
def feed(scope: str = Query("all", pattern="^(all|following)$"), cursor: int | None = None,
         limit: int = 20, user=Depends(current_user), db: Session = Depends(get_db)):
    stmt = select(m.Post).join(m.User, m.User.id == m.Post.user_id).where(*_feed_filters(db, user, scope))
    rows, meta = paginate(stmt, db, cursor, limit, m.Post.id)
    return {"items": [post_json(db, p, user.id) for p in rows], **meta}


@router.post("/upload")
async def upload_post_media(files: list[UploadFile] = File(...), user=Depends(current_user), db: Session = Depends(get_db)):
    if len(files) > 10:
        raise HTTPException(400, "Maximum 10 files per post")
    result = []
    for file in files:
        stored = await process_upload(file, {"image", "video"})
        media = m.Media(owner_id=user.id, **stored.__dict__)
        db.add(media)
        db.flush()
        result.append({"id": media.id, "kind": media.kind, "url": media.url, "mime_type": media.mime_type})
    db.commit()
    return {"items": result}


@router.post("", status_code=201)
async def create_post(payload: PostIn, user=Depends(current_user), db: Session = Depends(get_db)):
    body = clean_text(payload.body, 5000)
    if not body and not payload.media_ids:
        raise HTTPException(422, "Write something or attach media")
    if payload.community_id:
        community = db.get(m.Community, payload.community_id)
        if not community or community.is_hidden:
            raise HTTPException(404, "Community not found")
        if not db.get(m.CommunityMember, (community.id, user.id)):
            raise HTTPException(403, "Join the community before posting")
    media_ids = list(dict.fromkeys(payload.media_ids))[:10]
    for mid in media_ids:
        media = db.get(m.Media, mid)
        if not media or media.owner_id != user.id:
            raise HTTPException(400, "Invalid media attachment")
    post = m.Post(
        user_id=user.id, body=body, visibility=payload.visibility,
        community_id=payload.community_id,
    )
    db.add(post)
    db.flush()
    for position, mid in enumerate(media_ids):
        db.add(m.PostMedia(post_id=post.id, media_id=mid, position=position))
    if body:
        sync_hashtags(db, post.id, body)
    db.commit()
    return post_json(db, post, user.id)


@router.get("/{post_id}")
def get_post(post_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    return post_json(db, require_visible_post(db, post_id, user.id), user.id)


@router.patch("/{post_id}")
async def edit_post(post_id: int, payload: PostIn, user=Depends(current_user), db: Session = Depends(get_db)):
    post = db.get(m.Post, post_id)
    if not post or post.is_deleted or post.user_id != user.id:
        raise HTTPException(404, "Post not found")
    post.body = clean_text(payload.body, 5000)
    post.visibility = payload.visibility
    if payload.community_id is not None:
        post.community_id = payload.community_id
    has_media = db.scalar(select(m.PostMedia.post_id).where(m.PostMedia.post_id == post_id).limit(1))
    if not post.body and not has_media:
        raise HTTPException(422, "A post cannot be empty")
    unsync_hashtags(db, post.id)
    if post.body:
        sync_hashtags(db, post.id, post.body)
    post.updated_at = datetime.now(timezone.utc)
    db.commit()
    return post_json(db, post, user.id)


@router.delete("/{post_id}")
def delete_post(post_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    post = db.get(m.Post, post_id)
    if not post or post.is_deleted:
        raise HTTPException(404, "Post not found")
    if post.user_id != user.id and not user.is_admin:
        raise HTTPException(403, "Not your post")
    unsync_hashtags(db, post.id)
    post.is_deleted = True
    db.commit()
    return {"message": "Post deleted"}


@router.post("/{post_id}/like")
async def like_post(post_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    post = require_visible_post(db, post_id, user.id)
    if db.get(m.Like, (user.id, "post", post_id)):
        return {"liked": True, "like_count": post.like_count}
    db.add(m.Like(user_id=user.id, target_type="post", target_id=post_id))
    post.like_count += 1
    db.commit()
    await notify(db, post.user_id, user.id, "like", "liked your post", "post", post_id)
    return {"liked": True, "like_count": post.like_count}


@router.delete("/{post_id}/like")
def unlike_post(post_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    post = db.get(m.Post, post_id)
    row = db.get(m.Like, (user.id, "post", post_id))
    if row:
        db.delete(row)
        if post:
            post.like_count = max(0, post.like_count - 1)
        db.commit()
    return {"liked": False, "like_count": post.like_count if post else 0}


@router.get("/{post_id}/likes")
def post_likes(post_id: int, cursor: int | None = None, limit: int = 20,
               user=Depends(current_user), db: Session = Depends(get_db)):
    require_visible_post(db, post_id, user.id)
    stmt = select(m.Like).where(m.Like.target_type == "post", m.Like.target_id == post_id)
    rows, meta = paginate(stmt, db, cursor, limit, m.Like.user_id)
    from ..services import user_public
    return {"items": [user_public(db, db.get(m.User, r.user_id), user.id)
                      for r in rows if db.get(m.User, r.user_id)], **meta}


@router.get("/{post_id}/comments")
def comments(post_id: int, cursor: int | None = None, limit: int = 20,
             user=Depends(current_user), db: Session = Depends(get_db)):
    require_visible_post(db, post_id, user.id)
    stmt = select(m.Comment).where(m.Comment.target_type == "post", m.Comment.target_id == post_id,
                                   m.Comment.is_deleted.is_(False))
    rows, meta = paginate(stmt, db, cursor, limit, m.Comment.id)
    return {"items": [comment_json(db, c, user.id) for c in rows], **meta}


@router.post("/{post_id}/comments", status_code=201)
async def add_comment(post_id: int, payload: CommentIn, user=Depends(current_user), db: Session = Depends(get_db)):
    post = require_visible_post(db, post_id, user.id)
    body = clean_text(payload.body, 2000)
    if not body:
        raise HTTPException(422, "Comment cannot be empty")
    if payload.parent_id:
        parent = db.get(m.Comment, payload.parent_id)
        if not parent or parent.target_id != post_id or parent.is_deleted:
            raise HTTPException(404, "Parent comment not found")
    comment = m.Comment(user_id=user.id, target_type="post", target_id=post_id, parent_id=payload.parent_id, body=body)
    db.add(comment)
    post.comment_count += 1
    db.commit()
    db.refresh(comment)
    await notify(db, post.user_id, user.id, "comment", f"{user.display_name} commented on your post", "post", post_id)
    if payload.parent_id:
        parent_author = db.get(m.Comment, payload.parent_id).user_id
        await notify(db, parent_author, user.id, "reply", f"{user.display_name} replied to your comment", "post", post_id)
    return comment_json(db, comment, user.id)


@router.delete("/{post_id}/comments/{comment_id}")
def delete_comment(post_id: int, comment_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    comment = db.get(m.Comment, comment_id)
    if not comment or comment.target_type != "post" or comment.target_id != post_id or comment.is_deleted:
        raise HTTPException(404, "Comment not found")
    if comment.user_id != user.id and not user.is_admin:
        raise HTTPException(403, "Not your comment")
    comment.is_deleted = True
    post = db.get(m.Post, post_id)
    if post:
        post.comment_count = max(0, post.comment_count - 1)
    db.commit()
    return {"message": "Comment deleted"}


@router.post("/{post_id}/share")
async def share_post(post_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    post = require_visible_post(db, post_id, user.id)
    db.add(m.Share(user_id=user.id, post_id=post_id))
    post.share_count += 1
    db.commit()
    await notify(db, post.user_id, user.id, "share", f"{user.display_name} shared your post", "post", post_id)
    return {"shared": True, "share_count": post.share_count}


@router.get("/{post_id}/shares")
def shares(post_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    require_visible_post(db, post_id, user.id)
    count = db.scalar(select(func.count()).select_from(m.Share).where(m.Share.post_id == post_id)) or 0
    return {"share_count": count}

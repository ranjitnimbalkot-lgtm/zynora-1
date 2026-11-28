"""Communities: creation, membership, roles, rules, posts and moderation tools."""
from __future__ import annotations

import re
import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..deps import current_user
from ..events import hub
from ..schemas import CommunityIn, RoleIn
from ..security import clean_text
from ..services import notify, paginate, post_json, user_public

router = APIRouter(prefix="/communities", tags=["communities"])


def community_json(db: Session, c: m.Community, viewer_id: int) -> dict:
    member = db.get(m.CommunityMember, (c.id, viewer_id))
    creator = db.get(m.User, c.creator_id)
    return {
        "id": c.id, "slug": c.slug, "name": c.name, "description": c.description,
        "rules": c.rules, "avatar_url": c.avatar_url, "cover_url": c.cover_url,
        "is_private": c.is_private, "member_count": c.member_count,
        "joined": member is not None,
        "role": member.role if member else None,
        "creator": user_public(db, creator, viewer_id) if creator else None,
        "created_at": c.created_at.isoformat() if c.created_at else None,
    }


@router.post("", status_code=201)
async def create_community(payload: CommunityIn, user=Depends(current_user), db: Session = Depends(get_db)):
    name = clean_text(payload.name, 100)
    slug = (payload.slug or name).strip().lower()
    slug = re.sub(r"[^a-z0-9]+", "-", slug).strip("-")[:60] or f"community-{secrets.token_hex(3)}"
    if db.scalar(select(m.Community).where(m.Community.slug == slug)):
        raise HTTPException(409, "A community with this slug already exists")
    community = m.Community(
        slug=slug, name=name, description=clean_text(payload.description, 2000),
        rules=clean_text(payload.rules, 4000), is_private=payload.is_private, creator_id=user.id,
    )
    db.add(community)
    db.flush()
    db.add(m.CommunityMember(community_id=community.id, user_id=user.id, role="admin"))
    community.member_count = 1
    db.commit()
    return community_json(db, community, user.id)


@router.get("")
def list_communities(cursor: int | None = None, limit: int = 20, mine: bool = False,
                     user=Depends(current_user), db: Session = Depends(get_db)):
    stmt = select(m.Community).where(m.Community.is_hidden.is_(False))
    if mine:
        stmt = stmt.where(m.Community.id.in_(
            select(m.CommunityMember.community_id).where(m.CommunityMember.user_id == user.id)))
    stmt = stmt.where(or_(m.Community.is_private.is_(False), m.Community.id.in_(
        select(m.CommunityMember.community_id).where(m.CommunityMember.user_id == user.id))))
    rows, meta = paginate(stmt, db, cursor, limit, m.Community.id)
    return {"items": [community_json(db, c, user.id) for c in rows], **meta}


@router.get("/{slug}")
def get_community(slug: str, user=Depends(current_user), db: Session = Depends(get_db)):
    community = db.scalar(select(m.Community).where(m.Community.slug == slug, m.Community.is_hidden.is_(False)))
    if not community:
        raise HTTPException(404, "Community not found")
    return community_json(db, community, user.id)


@router.patch("/{community_id}")
async def edit_community(community_id: int, payload: CommunityIn, user=Depends(current_user), db: Session = Depends(get_db)):
    community = db.get(m.Community, community_id)
    member = db.get(m.CommunityMember, (community_id, user.id))
    if not community:
        raise HTTPException(404, "Community not found")
    if not ((member and member.role == "admin") or user.is_admin):
        raise HTTPException(403, "Only community admins can edit settings")
    community.name = clean_text(payload.name, 100)
    community.description = clean_text(payload.description, 2000)
    community.rules = clean_text(payload.rules, 4000)
    community.is_private = payload.is_private
    db.commit()
    return community_json(db, community, user.id)


@router.post("/{community_id}/join")
async def join(community_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    community = db.get(m.Community, community_id)
    if not community or community.is_hidden:
        raise HTTPException(404, "Community not found")
    if db.get(m.CommunityMember, (community_id, user.id)):
        raise HTTPException(409, "Already a member")
    db.add(m.CommunityMember(community_id=community_id, user_id=user.id))
    community.member_count += 1
    db.commit()
    await notify(db, community.creator_id, user.id, "group", f"{user.display_name} joined {community.name}",
                 "community", community.id)
    return {"joined": True, "member_count": community.member_count}


@router.delete("/{community_id}/join")
def leave(community_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    member = db.get(m.CommunityMember, (community_id, user.id))
    community = db.get(m.Community, community_id)
    if member:
        if member.role == "admin" and not user.is_admin:
            raise HTTPException(400, "Community admins cannot leave; transfer ownership first")
        db.delete(member)
        if community:
            community.member_count = max(0, community.member_count - 1)
        db.commit()
    return {"joined": False}


@router.get("/{community_id}/members")
def members(community_id: int, cursor: int | None = None, limit: int = 20,
            user=Depends(current_user), db: Session = Depends(get_db)):
    if not db.get(m.CommunityMember, (community_id, user.id)) and not user.is_admin:
        raise HTTPException(403, "Members are visible to members only")
    rows, meta = paginate(select(m.CommunityMember).where(m.CommunityMember.community_id == community_id),
                          db, cursor, limit, m.CommunityMember.user_id)
    return {"items": [user_public(db, db.get(m.User, r.user_id), user.id) | {"role": r.role}
                      for r in rows if db.get(m.User, r.user_id)], **meta}


@router.put("/{community_id}/members/{user_id}/role")
async def set_role(community_id: int, user_id: int, payload: RoleIn,
                   user=Depends(current_user), db: Session = Depends(get_db)):
    me = db.get(m.CommunityMember, (community_id, user.id))
    if not me or me.role != "admin":
        raise HTTPException(403, "Only community admins can change roles")
    target = db.get(m.CommunityMember, (community_id, user_id))
    if not target or target.role == "admin":
        raise HTTPException(404, "Member not found")
    target.role = payload.role
    db.commit()
    await hub.send(user_id, {"type": "community.role", "data": {"id": community_id, "role": target.role}})
    return {"role": target.role}


@router.delete("/{community_id}/members/{user_id}")
async def remove_member(community_id: int, user_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    me = db.get(m.CommunityMember, (community_id, user.id))
    community = db.get(m.Community, community_id)
    if not me or me.role not in ("admin", "moderator"):
        raise HTTPException(403, "Moderator access required")
    target = db.get(m.CommunityMember, (community_id, user_id))
    if not target or target.role == "admin" or user_id == user.id:
        raise HTTPException(404, "Member not found")
    db.delete(target)
    if community:
        community.member_count = max(0, community.member_count - 1)
    db.commit()
    return {"removed": True}


@router.get("/{community_id}/posts")
def posts(community_id: int, cursor: int | None = None, limit: int = 20,
          user=Depends(current_user), db: Session = Depends(get_db)):
    community = db.get(m.Community, community_id)
    if not community:
        raise HTTPException(404, "Community not found")
    if community.is_private and not db.get(m.CommunityMember, (community_id, user.id)) and not user.is_admin:
        raise HTTPException(403, "This community is private")
    stmt = select(m.Post).where(m.Post.community_id == community_id,
                                m.Post.is_deleted.is_(False), m.Post.is_hidden.is_(False))
    rows, meta = paginate(stmt, db, cursor, limit, m.Post.id)
    return {"items": [post_json(db, p, user.id) for p in rows], **meta}


@router.delete("/{community_id}/posts/{post_id}")
def remove_post(community_id: int, post_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    member = db.get(m.CommunityMember, (community_id, user.id))
    post = db.get(m.Post, post_id)
    if not post or post.community_id != community_id:
        raise HTTPException(404, "Post not found")
    if not ((member and member.role in ("admin", "moderator")) or user.is_admin or post.user_id == user.id):
        raise HTTPException(403, "Moderator access required")
    post.is_hidden = True
    db.commit()
    return {"message": "Post hidden by moderation"}

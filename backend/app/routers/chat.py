"""Zynora Chat: direct and group messaging, history, read state, typing events."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..deps import current_user
from ..events import hub
from ..schemas import ConversationIn, MessageIn
from ..security import clean_text
from ..services import media_json, notify, user_mini, user_public
from ..storage import remove_media

router = APIRouter(prefix="/chat", tags=["chat"])


def _member(db: Session, conversation_id: int, user_id: int, required: bool = True) -> m.ConversationMember:
    member = db.get(m.ConversationMember, (conversation_id, user_id))
    if not member and required:
        raise HTTPException(404, "Conversation not found")
    return member


def message_json(db: Session, msg: m.Message, viewer_id: int) -> dict:
    sender = db.get(m.User, msg.sender_id)
    return {
        "id": msg.id,
        "conversation_id": msg.conversation_id,
        "body": msg.body,
        "sender": user_mini(sender) if sender else None,
        "sender_id": msg.sender_id,
        "media": media_json(db, msg.media_id),
        "created_at": msg.created_at.isoformat() if msg.created_at else None,
        "mine": msg.sender_id == viewer_id,
    }


def conversation_json(db: Session, conv: m.Conversation, viewer_id: int) -> dict:
    members = db.execute(
        select(m.ConversationMember).where(m.ConversationMember.conversation_id == conv.id)
    ).scalars().all()
    member_ids = [x.user_id for x in members]
    myself = next((x for x in members if x.user_id == viewer_id), None)
    last = db.scalar(
        select(m.Message).where(m.Message.conversation_id == conv.id, m.Message.is_deleted.is_(False))
        .order_by(m.Message.id.desc())
    )
    unread = db.scalar(select(func.count()).select_from(m.Message).where(
        m.Message.conversation_id == conv.id,
        m.Message.sender_id != viewer_id,
        m.Message.id > (myself.last_read_at and db.scalar(
            select(func.max(m.Message.id)).where(
                m.Message.conversation_id == conv.id,
                m.Message.created_at <= myself.last_read_at,
            )
        ) or 0),
    )) or 0
    name = conv.name
    if conv.kind == "direct":
        other = next((i for i in member_ids if i != viewer_id), None)
        other_user = db.get(m.User, other) if other else None
        name = other_user.display_name if other_user else "Deleted user"
    return {
        "id": conv.id,
        "kind": conv.kind,
        "name": name,
        "members": [user_public(db, db.get(m.User, i), viewer_id) for i in member_ids if db.get(m.User, i)],
        "member_ids": member_ids,
        "last_message": message_json(db, last, viewer_id) if last else None,
        "unread_count": unread,
        "updated_at": last.created_at.isoformat() if last and last.created_at else conv.created_at.isoformat(),
    }


@router.get("/conversations")
def conversations(user=Depends(current_user), db: Session = Depends(get_db)):
    ids = db.execute(
        select(m.ConversationMember.conversation_id).where(m.ConversationMember.user_id == user.id)
    ).scalars().all()
    rows = db.execute(select(m.Conversation).where(m.Conversation.id.in_(ids))).scalars().all()
    items = [conversation_json(db, c, user.id) for c in rows]
    items.sort(key=lambda c: c["updated_at"] or "", reverse=True)
    return {"items": items}


@router.post("/conversations", status_code=201)
async def create_conversation(payload: ConversationIn, user=Depends(current_user), db: Session = Depends(get_db)):
    ids = list(dict.fromkeys([i for i in payload.participant_ids if i != user.id]))
    if not ids or len(ids) > 50:
        raise HTTPException(422, "Select between 1 and 50 participants")
    for pid in ids:
        target = db.get(m.User, pid)
        if not target or target.is_deleted or db.get(m.Block, (pid, user.id)) or db.get(m.Block, (user.id, pid)):
            raise HTTPException(403, "One or more participants are unavailable")
    if payload.kind == "direct":
        if len(ids) != 1:
            raise HTTPException(422, "Direct messages need exactly one other person")
        existing_id = db.scalar(
            select(m.ConversationMember.conversation_id).where(
                m.ConversationMember.user_id == user.id,
                m.ConversationMember.conversation_id.in_(
                    select(m.ConversationMember.conversation_id).where(m.ConversationMember.user_id == ids[0])
                ),
            ).limit(1)
        )
        if existing_id:
            conv = db.get(m.Conversation, existing_id)
            if conv and conv.kind == "direct":
                return conversation_json(db, conv, user.id)
        conv = m.Conversation(kind="direct", created_by=user.id)
    else:
        if len(ids) < 2 or not payload.name.strip():
            raise HTTPException(422, "Groups need at least 2 other people and a name")
        conv = m.Conversation(kind="group", name=clean_text(payload.name, 80), created_by=user.id)
    db.add(conv)
    db.flush()
    db.add(m.ConversationMember(conversation_id=conv.id, user_id=user.id, role="admin"))
    for pid in ids:
        db.add(m.ConversationMember(conversation_id=conv.id, user_id=pid))
    db.commit()
    for pid in ids:
        await hub.send(pid, {"type": "conversation.new", "data": {"id": conv.id}})
    return conversation_json(db, conv, user.id)


@router.get("/conversations/{conversation_id}/messages")
def messages(conversation_id: int, cursor: int | None = None, limit: int = 40,
             user=Depends(current_user), db: Session = Depends(get_db)):
    _member(db, conversation_id, user.id)
    stmt = select(m.Message).where(m.Message.conversation_id == conversation_id, m.Message.is_deleted.is_(False))
    if cursor:
        stmt = stmt.where(m.Message.id < cursor)
    rows = db.execute(stmt.order_by(m.Message.id.desc()).limit(limit + 1)).scalars().all()
    has_more = len(rows) > limit
    return {
        "items": [message_json(db, x, user.id) for x in reversed(rows[:limit])],
        "next_cursor": rows[limit - 1].id if has_more else None,
        "has_more": has_more,
    }


@router.post("/conversations/{conversation_id}/messages", status_code=201)
async def send_message(conversation_id: int, payload: MessageIn, user=Depends(current_user), db: Session = Depends(get_db)):
    _member(db, conversation_id, user.id)
    body = clean_text(payload.body, 4000)
    if not body and not payload.media_id:
        raise HTTPException(422, "Message cannot be empty")
    media = None
    if payload.media_id:
        media = db.get(m.Media, payload.media_id)
        if not media or (media.owner_id != user.id and media.kind == "file"):
            raise HTTPException(400, "Invalid attachment")
    msg = m.Message(conversation_id=conversation_id, sender_id=user.id, body=body, media_id=payload.media_id)
    db.add(msg)
    db.commit()
    db.refresh(msg)
    payload_out = message_json(db, msg, user.id)
    members = db.execute(
        select(m.ConversationMember.user_id).where(m.ConversationMember.conversation_id == conversation_id)
    ).scalars().all()
    await hub.broadcast([i for i in members if i != user.id], {
        "type": "message.new", "conversation_id": conversation_id, "data": payload_out,
    })
    conversation = db.get(m.Conversation, conversation_id)
    for member_id in members:
        if member_id == user.id:
            continue
        body = "sent you a message" if conversation.kind == "direct" else f"posted in {conversation.name or 'a group'}"
        kind = "message" if conversation.kind == "direct" else "group"
        await notify(db, member_id, user.id, kind, body, "conversation", conversation_id)
    return payload_out


@router.post("/conversations/{conversation_id}/upload")
async def upload_chat_file(conversation_id: int, file: UploadFile = File(...), user=Depends(current_user), db: Session = Depends(get_db)):
    """Chat attachments are restricted to images, PDFs and plain text, max 20 MB."""
    _member(db, conversation_id, user.id)
    from ..storage import process_upload

    if file.size and file.size > 20 * 1024 * 1024:
        raise HTTPException(413, "Chat files are limited to 20 MB")
    stored = await process_upload(file, {"image", "file"})
    if stored.size > 20 * 1024 * 1024:
        remove_media(stored.path)
        raise HTTPException(413, "Chat files are limited to 20 MB")
    media = m.Media(owner_id=user.id, **stored.__dict__)
    db.add(media)
    db.commit()
    db.refresh(media)
    return {"id": media.id, "url": media.url, "kind": media.kind, "mime_type": media.mime_type}


@router.post("/conversations/{conversation_id}/read")
async def mark_read(conversation_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    member = _member(db, conversation_id, user.id)
    member.last_read_at = datetime.now(timezone.utc)
    db.commit()
    members = db.execute(
        select(m.ConversationMember.user_id).where(m.ConversationMember.conversation_id == conversation_id)
    ).scalars().all()
    await hub.broadcast([i for i in members if i != user.id], {
        "type": "message.read", "conversation_id": conversation_id,
        "data": {"user_id": user.id, "read_at": member.last_read_at.isoformat()},
    })
    return {"read": True}


@router.post("/conversations/{conversation_id}/typing")
async def typing(conversation_id: int, payload: dict, user=Depends(current_user), db: Session = Depends(get_db)):
    _member(db, conversation_id, user.id)
    members = db.execute(
        select(m.ConversationMember.user_id).where(m.ConversationMember.conversation_id == conversation_id)
    ).scalars().all()
    await hub.broadcast([i for i in members if i != user.id], {
        "type": "typing", "conversation_id": conversation_id,
        "data": {"user_id": user.id, "typing": bool(payload.get("typing"))},
    })
    return {"ok": True}


@router.get("/conversations/{conversation_id}/members")
def members(conversation_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    _member(db, conversation_id, user.id)
    rows = db.execute(select(m.ConversationMember).where(
        m.ConversationMember.conversation_id == conversation_id)).scalars().all()
    return {"items": [user_public(db, db.get(m.User, r.user_id), user.id) | {"role": r.role}
                      for r in rows if db.get(m.User, r.user_id)]}


@router.post("/conversations/{conversation_id}/members/{user_id}")
async def add_member(conversation_id: int, user_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    me = _member(db, conversation_id, user.id)
    if me.role != "admin":
        raise HTTPException(403, "Only group admins can add members")
    conv = db.get(m.Conversation, conversation_id)
    if conv.kind != "group":
        raise HTTPException(400, "Direct conversations cannot have more members")
    target = db.get(m.User, user_id)
    if not target or target.is_deleted:
        raise HTTPException(404, "User not found")
    db.merge(m.ConversationMember(conversation_id=conversation_id, user_id=user_id))
    db.commit()
    await hub.send(user_id, {"type": "conversation.new", "data": {"id": conversation_id}})
    return {"added": True}


@router.delete("/conversations/{conversation_id}/members/me")
def leave_conversation(conversation_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    member = _member(db, conversation_id, user.id)
    db.delete(member)
    db.commit()
    return {"left": True}


@router.delete("/message/{message_id}")
def delete_message(message_id: int, user=Depends(current_user), db: Session = Depends(get_db)):
    msg = db.get(m.Message, message_id)
    if not msg or msg.sender_id != user.id:
        raise HTTPException(404, "Message not found")
    msg.is_deleted = True
    db.commit()
    return {"message": "Message deleted"}

"""End-to-end API workflow tests against the real FastAPI app and SQLite database."""
from __future__ import annotations

import uuid

from conftest import auth, login, png_bytes, register


def name(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


def test_health_and_openapi(client):
    assert client.get("/health").json()["status"] == "ok"
    assert client.get("/api/v1/health").json()["database"] == "ok"
    assert client.get("/openapi.json").status_code == 200


def test_auth_session_profile_and_recovery(client):
    username = name("user")
    register(client, username)
    token = login(client, username)
    me = client.get("/api/v1/auth/me", headers=auth(token))
    assert me.status_code == 200 and me.json()["username"] == username
    updated = client.patch("/api/v1/auth/me", headers=auth(token),
                           json={"bio": "Hello from <b>Zynora</b>", "is_private": False})
    assert updated.status_code == 200
    assert updated.json()["bio"] == "Hello from Zynora"
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/auth/login-history", headers=auth(token)).json()[0]["success"] is True
    reset = client.post("/api/v1/auth/forgot-password", json={"token": f"{username}@example.test"})
    assert "development_reset_token" in reset.json()
    assert client.post("/api/v1/auth/reset-password", json={
        "token": reset.json()["development_reset_token"], "new_password": "NewStrong123!"
    }).status_code == 200
    assert login(client, username, "NewStrong123!")


def test_follow_feed_posts_comments_likes(client):
    a, b = name("author"), name("reader")
    register(client, a)
    register(client, b)
    ta, tb = login(client, a), login(client, b)
    assert client.post(f"/api/v1/users/{client.get('/api/v1/auth/me', headers=auth(ta)).json()['id']}/follow",
                       headers=auth(tb)).status_code == 200
    created = client.post("/api/v1/posts", headers=auth(ta),
                          json={"body": "First post #ZynoraRocks", "visibility": "public"})
    assert created.status_code == 201, created.text
    pid = created.json()["id"]
    assert client.get("/api/v1/posts", headers=auth(tb)).json()["items"][0]["id"] == pid
    assert client.get(f"/api/v1/posts?scope=following", headers=auth(tb)).json()["items"][0]["id"] == pid
    comment = client.post(f"/api/v1/posts/{pid}/comments", headers=auth(tb), json={"body": "Nice!"})
    assert comment.status_code == 201
    reply = client.post(f"/api/v1/posts/{pid}/comments", headers=auth(ta),
                        json={"body": "Thanks!", "parent_id": comment.json()["id"]})
    assert reply.status_code == 201
    assert client.post(f"/api/v1/posts/{pid}/like", headers=auth(tb)).json()["liked"] is True
    assert client.get(f"/api/v1/posts/{pid}", headers=auth(ta)).json()["like_count"] == 1
    assert client.post(f"/api/v1/posts/{pid}/share", headers=auth(tb)).status_code == 200
    assert client.patch(f"/api/v1/posts/{pid}", headers=auth(ta),
                        json={"body": "Edited post", "visibility": "public"}).status_code == 200
    assert client.get("/api/v1/search", headers=auth(tb), params={"q": "Edited", "type": "posts"}).json()["posts"]
    assert client.delete(f"/api/v1/posts/{pid}", headers=auth(ta)).status_code == 200
    assert client.get(f"/api/v1/posts/{pid}", headers=auth(ta)).status_code == 404


def test_private_profile_and_blocking(client):
    a, b = name("private"), name("outsider")
    register(client, a)
    register(client, b)
    ta, tb = login(client, a), login(client, b)
    aid = client.get("/api/v1/auth/me", headers=auth(ta)).json()["id"]
    client.patch("/api/v1/auth/me", headers=auth(ta), json={"is_private": True})
    pid = client.post("/api/v1/posts", headers=auth(ta), json={"body": "secret"}).json()["id"]
    assert client.get(f"/api/v1/posts/{pid}", headers=auth(tb)).status_code == 404
    assert client.post(f"/api/v1/users/{aid}/follow", headers=auth(tb)).status_code == 200
    assert client.get(f"/api/v1/posts/{pid}", headers=auth(tb)).status_code == 200
    assert client.post(f"/api/v1/users/{aid}/block", headers=auth(tb)).status_code == 200
    assert client.get(f"/api/v1/posts/{pid}", headers=auth(tb)).status_code == 404


def test_media_upload_and_stories(client):
    username = name("creator")
    register(client, username)
    token = login(client, username)
    upload = client.post("/api/v1/posts/upload", headers=auth(token),
                         files=[("files", ("pic.png", png_bytes(), "image/png"))])
    assert upload.status_code == 200, upload.text
    media = upload.json()["items"][0]
    post = client.post("/api/v1/posts", headers=auth(token),
                       json={"body": "photo", "media_ids": [media["id"]]})
    assert post.status_code == 201 and post.json()["media"][0]["url"].startswith("/media/")
    story = client.post("/api/v1/stories", headers=auth(token),
                        files={"file": ("s.png", png_bytes(), "image/png")},
                        data={"caption": "my day", "visibility": "public"})
    assert story.status_code == 201, story.text
    sid = story.json()["id"]
    assert client.get(f"/api/v1/stories/{sid}", headers=auth(token)).status_code == 200
    assert client.get(f"/api/v1/stories/{sid}/viewers", headers=auth(token)).status_code == 200


def test_video_upload_and_engagement(client):
    username = name("vlogger")
    register(client, username)
    token = login(client, username)
    # Minimal MP4 box header: accepted by the validator without requiring ffmpeg.
    mp4 = b"\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isom" + b"\x00" * 64
    video = client.post("/api/v1/videos/upload", headers=auth(token),
                        files={"file": ("clip.mp4", mp4, "video/mp4")},
                        data={"kind": "short", "title": "Clip", "category": "dance"})
    assert video.status_code == 201, video.text
    vid = video.json()["id"]
    assert client.get(f"/api/v1/videos/{vid}", headers=auth(token)).json()["views"] == 1
    assert client.post(f"/api/v1/videos/{vid}/like", headers=auth(token)).json()["liked"] is True
    assert client.post(f"/api/v1/videos/{vid}/comments", headers=auth(token),
                       json={"body": "great"}).status_code == 201
    assert client.get("/api/v1/videos", headers=auth(token), params={"kind": "short"}).json()["items"]


def test_chat_realtime_history_and_report(client):
    a, b = name("sender"), name("recipient")
    register(client, a)
    register(client, b)
    ta, tb = login(client, a), login(client, b)
    ids = {client.get("/api/v1/auth/me", headers=auth(t)).json()["id"] for t in (ta, tb)}
    conv = client.post("/api/v1/chat/conversations", headers=auth(ta),
                       json={"kind": "direct", "participant_ids": list(ids)})
    assert conv.status_code == 201, conv.text
    cid = conv.json()["id"]
    with client.websocket_connect(f"/api/v1/ws?token={tb}") as socket:
        msg = client.post(f"/api/v1/chat/conversations/{cid}/messages", headers=auth(ta),
                          json={"body": "Hello there"})
        assert msg.status_code == 201, msg.text
        event = socket.receive_json()
        assert event["type"] == "message.new" and event["data"]["body"] == "Hello there"
    assert client.get(f"/api/v1/chat/conversations/{cid}/messages", headers=auth(tb)).json()["items"][0]["body"] == "Hello there"
    assert client.post(f"/api/v1/chat/conversations/{cid}/read", headers=auth(tb)).status_code == 200
    assert client.post("/api/v1/reports", headers=auth(tb),
                       json={"target_type": "message", "target_id": msg.json()["id"],
                             "reason": "spam", "details": "test"}).status_code == 201


def test_communities_notifications_and_search(client):
    username = name("communityowner")
    register(client, username)
    token = login(client, username)
    community = client.post("/api/v1/communities", headers=auth(token),
                            json={"name": "Python Builders", "description": "Build real software", "rules": "Be kind"})
    assert community.status_code == 201, community.text
    cid = community.json()["id"]
    post = client.post("/api/v1/posts", headers=auth(token),
                       json={"body": "Community post #Python", "community_id": cid})
    assert post.status_code == 201 and post.json()["community"]["id"] == cid
    assert client.get(f"/api/v1/communities/{cid}/posts", headers=auth(token)).json()["items"]
    assert client.get("/api/v1/search", headers=auth(token), params={"q": "Python"}).json()["communities"]
    assert client.get("/api/v1/notifications/unread-count", headers=auth(token)).status_code == 200
    assert client.get("/api/v1/search/explore", headers=auth(token)).status_code == 200


def test_admin_rbac_and_moderation(client):
    import os

    from conftest import app
    from app.db import SessionLocal
    from app import models as m

    regular = name("regular")
    register(client, regular)
    token = login(client, regular)
    assert client.get("/api/v1/admin/stats", headers=auth(token)).status_code == 403
    with SessionLocal() as db:
        user = db.query(m.User).filter(m.User.username == regular).first()
        user.is_admin = True
        db.commit()
    assert client.get("/api/v1/admin/stats", headers=auth(token)).status_code == 200
    other = name("target")
    register(client, other)
    with SessionLocal() as db:
        target = db.query(m.User).filter(m.User.username == other).first()
        target_id = target.id
    assert client.post(f"/api/v1/admin/users/{target_id}/suspend", headers=auth(token),
                       json={"reason": "test"}).status_code == 200
    assert client.post("/api/v1/auth/login", json={"identifier": other, "password": "StrongPass123!"}).status_code == 403
    assert client.post(f"/api/v1/admin/users/{target_id}/restore", headers=auth(token)).status_code == 200
    assert client.get("/api/v1/admin/audit-logs", headers=auth(token)).json()["items"]
    assert client.get("/api/v1/admin/reports", headers=auth(token)).status_code == 200


def test_export_deactivation_deletion_and_preferences(client):
    username = name("lifecycle")
    register(client, username)
    token = login(client, username)
    assert client.put("/api/v1/notifications/prefs", headers=auth(token),
                      json={"kind": "like", "enabled": False}).status_code == 200
    prefs = client.get("/api/v1/notifications/prefs/list", headers=auth(token)).json()["items"]
    assert next(p for p in prefs if p["kind"] == "like")["enabled"] is False
    data = client.get("/api/v1/auth/export", headers=auth(token))
    assert data.status_code == 200 and data.json()["profile"]["username"] == username
    assert client.post("/api/v1/auth/me/deactivate", headers=auth(token)).status_code == 200
    assert client.get("/api/v1/auth/me", headers=auth(token)).status_code == 401
    assert client.post("/api/v1/auth/me/reactivate", json={
        "identifier": username, "password": "StrongPass123!"}).status_code == 200
    assert client.request("DELETE", "/api/v1/auth/me", headers=auth(token), json={
        "identifier": username, "password": "StrongPass123!"}).status_code == 200
    assert client.get("/api/v1/auth/me", headers=auth(token)).status_code == 401


def test_upload_validation_and_session_security(client):
    username = name("secure")
    register(client, username)
    token = login(client, username)
    bad = client.post("/api/v1/posts/upload", headers=auth(token),
                      files=[("files", ("evil.exe", b"MZ\x00binary", "application/octet-stream"))])
    assert bad.status_code == 415
    forged = client.post("/api/v1/posts/upload", headers=auth(token),
                         files=[("files", ("fake.png", b"not an image at all", "image/png"))])
    assert forged.status_code == 415
    assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401
    refresh = client.post("/api/v1/auth/login", json={"identifier": username, "password": "StrongPass123!"}).json()["refresh_token"]
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": refresh}).status_code == 200
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": refresh}).status_code == 401

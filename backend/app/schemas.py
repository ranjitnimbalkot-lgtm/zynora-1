"""API request schemas (responses are documented in docs/API.md and OpenAPI)."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class RegisterIn(BaseModel):
    email: str
    username: str
    password: str
    display_name: str | None = None


class LoginIn(BaseModel):
    identifier: str
    password: str


class TokenIn(BaseModel):
    token: str


class RefreshIn(BaseModel):
    refresh_token: str


class ResetIn(BaseModel):
    token: str
    new_password: str


class ProfileIn(BaseModel):
    display_name: str | None = Field(default=None, max_length=80)
    bio: str | None = Field(default=None, max_length=500)
    username: str | None = None
    is_private: bool | None = None
    show_story_viewers: bool | None = None
    language: str | None = Field(default=None, pattern="^(hi|en|hinglish)$")
    theme: str | None = Field(default=None, pattern="^(dark|light)$")


class PostIn(BaseModel):
    body: str = Field(default="", max_length=5000)
    media_ids: list[int] = Field(default_factory=list, max_length=10)
    visibility: Literal["public", "followers"] = "public"
    community_id: int | None = None


class CommentIn(BaseModel):
    body: str = Field(default="", max_length=2000)
    parent_id: int | None = None
    target_type: Literal["post", "video"] = "post"


class ConversationIn(BaseModel):
    kind: Literal["direct", "group"] = "direct"
    participant_ids: list[int] = Field(default_factory=list, max_length=50)
    name: str = Field(default="", max_length=80)


class MessageIn(BaseModel):
    body: str = Field(default="", max_length=4000)
    media_id: int | None = None


class CommunityIn(BaseModel):
    name: str = Field(min_length=3, max_length=100)
    slug: str | None = Field(default=None, max_length=60)
    description: str = Field(default="", max_length=2000)
    rules: str = Field(default="", max_length=4000)
    is_private: bool = False


class RoleIn(BaseModel):
    role: Literal["member", "moderator"]


class ReportIn(BaseModel):
    target_type: Literal["post", "video", "comment", "user", "message", "community", "story"]
    target_id: int
    reason: str = Field(max_length=48)
    details: str = Field(default="", max_length=1000)


class PrefIn(BaseModel):
    kind: str = Field(max_length=24)
    enabled: bool


class AdminActionIn(BaseModel):
    reason: str = Field(default="", max_length=500)
    status: str | None = None

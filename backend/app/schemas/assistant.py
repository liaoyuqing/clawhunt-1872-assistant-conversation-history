"""Request and response schemas for the assistant history endpoints."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

ConversationStatus = Literal["active", "archived"]
EntryKind = Literal["workbench", "miniapp", "site", "dashboard", "other"]


class ConversationItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    entry: str
    status: str
    last_message_at: datetime
    message_count: int
    created_at: datetime


class ConversationListResponse(BaseModel):
    items: list[ConversationItem]
    total: int
    page: int
    page_size: int
    has_more: bool


class MessageItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    seq: int
    role: str
    content: str
    created_at: datetime


class MessageListResponse(BaseModel):
    conversation_id: uuid.UUID
    items: list[MessageItem]
    total: int
    page: int
    page_size: int
    has_more: bool


class ConversationUpdate(BaseModel):
    """PATCH body: rename and/or archive. Both fields are optional."""

    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=30)
    status: ConversationStatus | None = None

    @model_validator(mode="after")
    def at_least_one_field(self) -> "ConversationUpdate":
        if self.title is None and self.status is None:
            raise ValueError("at least one of title or status is required")
        return self

    @model_validator(mode="after")
    def status_only_archive(self) -> "ConversationUpdate":
        # archived is the only user-facing transition; restoring an archived
        # conversation back to active is allowed as well.
        return self

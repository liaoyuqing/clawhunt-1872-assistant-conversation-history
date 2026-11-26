"""Conversation history routes (four endpoints for ticket S5-ASST-015)."""

from __future__ import annotations

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.iam import Principal, get_principal
from app.schemas.assistant import (
    ConversationItem,
    ConversationListResponse,
    ConversationUpdate,
    MessageItem,
    MessageListResponse,
)
from app.services import conversation_service as svc

router = APIRouter(prefix="/api/assistant/conversations", tags=["assistant"])

NOT_FOUND = HTTPException(
    status_code=status.HTTP_404_NOT_FOUND,
    detail={"code": "conversation_not_found"},
)


def _to_item(row) -> ConversationItem:
    return ConversationItem(
        id=row.id,
        title=row.title,
        entry=row.entry,
        status=row.status,
        last_message_at=row.last_message_at,
        message_count=row.message_count,
        created_at=row.created_at,
    )


@router.get("", response_model=ConversationListResponse)
def list_conversations(
    q: str | None = Query(default=None, max_length=60),
    entry: str | None = Query(default=None, max_length=32),
    date_from: datetime | None = Query(default=None, alias="from"),
    date_to: datetime | None = Query(default=None, alias="to"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=svc.PAGE_SIZE, ge=1, le=svc.PAGE_SIZE, alias="page_size"),
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
) -> ConversationListResponse:
    rows, total = svc.list_conversations(
        db,
        principal,
        q=q,
        entry=entry,
        date_from=date_from,
        date_to=date_to,
        page=page,
        page_size=page_size,
    )
    return ConversationListResponse(
        items=[_to_item(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        has_more=page * page_size < total,
    )


@router.get("/{conversation_id}/messages", response_model=MessageListResponse)
def list_messages(
    conversation_id: uuid.UUID,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=svc.PAGE_SIZE, ge=1, le=100),
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
) -> MessageListResponse:
    conversation = svc.get_owned_conversation(db, principal, conversation_id)
    if conversation is None:
        raise NOT_FOUND
    rows, total = svc.list_messages(db, conversation, page=page, page_size=page_size)
    return MessageListResponse(
        conversation_id=conversation.id,
        items=[
            MessageItem(
                id=m.id, seq=m.seq, role=m.role, content=m.content, created_at=m.created_at
            )
            for m in rows
        ],
        total=total,
        page=page,
        page_size=page_size,
        has_more=page * page_size < total,
    )


@router.patch("/{conversation_id}", response_model=ConversationItem)
def patch_conversation(
    conversation_id: uuid.UUID,
    payload: ConversationUpdate,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
) -> ConversationItem:
    conversation = svc.get_owned_conversation(db, principal, conversation_id)
    if conversation is None:
        raise NOT_FOUND

    if payload.title is not None:
        svc.rename_conversation(db, conversation, payload.title)
    if payload.status is not None:
        svc.archive_conversation(db, conversation, payload.status)

    db.commit()
    db.refresh(conversation)
    return _to_item(conversation)


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: uuid.UUID,
    db: Session = Depends(get_db),
    principal: Principal = Depends(get_principal),
) -> Response:
    conversation = svc.get_owned_conversation(db, principal, conversation_id)
    if conversation is None:
        raise NOT_FOUND
    svc.hide_conversation(db, principal, conversation)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

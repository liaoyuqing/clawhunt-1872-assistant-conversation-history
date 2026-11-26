"""Audit-only read path.

This is the only surface that can read a conversation the user has hidden, and
it is restricted to the audit role. The four user-facing conversation endpoints
never call into this module.
"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.iam import Principal, require_audit_role
from app.schemas.assistant import MessageItem
from app.services import conversation_service as svc

router = APIRouter(prefix="/api/audit/assistant/conversations", tags=["audit"])


@router.get("/{conversation_id}")
def audit_get_conversation(
    conversation_id: uuid.UUID,
    db: Session = Depends(get_db),
    principal: Principal = Depends(require_audit_role),
):
    conversation = svc.audit_fetch_conversation(db, conversation_id)
    if conversation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "conversation_not_found"},
        )
    messages = svc.audit_list_messages(db, conversation_id)
    return {
        "id": str(conversation.id),
        "owner_id": str(conversation.owner_id),
        "title": conversation.title,
        "status": conversation.status,
        "hidden_by_user": conversation.hidden_by_user,
        "hidden_at": conversation.hidden_at.isoformat() if conversation.hidden_at else None,
        "last_message_at": conversation.last_message_at.isoformat(),
        "message_count": conversation.message_count,
        "messages": [
            MessageItem(
                id=m.id, seq=m.seq, role=m.role, content=m.content, created_at=m.created_at
            ).model_dump(mode="json")
            for m in messages
        ],
    }

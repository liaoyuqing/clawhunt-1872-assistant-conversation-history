"""Data scope and state rules for assistant conversation history.

The visibility rule is deliberately role-blind: every query starts from
owner_id == principal.user_id. Supervisor and admin roles therefore get the
same 404 as any other user when they address somebody else's conversation.
Only the audit read path in app/api/audit.py bypasses the owner filter, and it
is gated on the audit role.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.iam import Principal
from app.models.assistant import AssistantConversation, AssistantMessage, AuditLog

PAGE_SIZE = 20
VISIBLE_STATUSES = ("active", "archived")
LIKE_ESCAPE = "\\"


def escape_like(raw: str) -> str:
    """Escape user input so % and _ stay literal inside a LIKE pattern."""

    return (
        raw.replace(LIKE_ESCAPE, LIKE_ESCAPE * 2)
        .replace("%", LIKE_ESCAPE + "%")
        .replace("_", LIKE_ESCAPE + "_")
    )


def base_visible_query(principal: Principal):
    return (
        select(AssistantConversation)
        .where(AssistantConversation.owner_id == principal.user_id)
        .where(AssistantConversation.org_id == principal.org_id)
        .where(AssistantConversation.deleted_at.is_(None))
        .where(AssistantConversation.hidden_by_user.is_(False))
        .where(AssistantConversation.status.in_(VISIBLE_STATUSES))
    )


def list_conversations(
    db: Session,
    principal: Principal,
    *,
    q: str | None = None,
    entry: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    page: int = 1,
    page_size: int = PAGE_SIZE,
) -> tuple[list[AssistantConversation], int]:
    stmt = base_visible_query(principal)

    if q:
        needle = escape_like(q.strip())
        if needle:
            pattern = "%" + needle + "%"
            stmt = stmt.where(
                AssistantConversation.title.ilike(pattern, escape=LIKE_ESCAPE)
            )
    if entry:
        stmt = stmt.where(AssistantConversation.entry == entry)
    if date_from is not None:
        stmt = stmt.where(AssistantConversation.last_message_at >= date_from)
    if date_to is not None:
        stmt = stmt.where(AssistantConversation.last_message_at < date_to)

    count_stmt = select(func.count()).select_from(stmt.order_by(None).subquery())
    total = int(db.execute(count_stmt).scalar_one())

    rows = (
        db.execute(
            stmt.order_by(
                AssistantConversation.last_message_at.desc(),
                AssistantConversation.id.desc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .scalars()
        .all()
    )
    return list(rows), total


def get_owned_conversation(
    db: Session, principal: Principal, conversation_id: uuid.UUID
) -> AssistantConversation | None:
    """Owner-scoped lookup. Returns None for both missing and not-mine."""

    return (
        db.execute(
            select(AssistantConversation)
            .where(AssistantConversation.id == conversation_id)
            .where(AssistantConversation.owner_id == principal.user_id)
            .where(AssistantConversation.org_id == principal.org_id)
            .where(AssistantConversation.deleted_at.is_(None))
        )
        .scalars()
        .first()
    )


def list_messages(
    db: Session,
    conversation: AssistantConversation,
    *,
    page: int = 1,
    page_size: int = PAGE_SIZE,
) -> tuple[list[AssistantMessage], int]:
    base = (
        select(AssistantMessage)
        .where(AssistantMessage.conversation_id == conversation.id)
        .where(AssistantMessage.deleted_at.is_(None))
    )
    count_stmt = select(func.count()).select_from(base.order_by(None).subquery())
    total = int(db.execute(count_stmt).scalar_one())
    rows = (
        db.execute(
            base.order_by(AssistantMessage.seq.asc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .scalars()
        .all()
    )
    return list(rows), total


def rename_conversation(
    db: Session, conversation: AssistantConversation, title: str
) -> AssistantConversation:
    conversation.title = title
    conversation.updated_at = datetime.now(timezone.utc)
    db.flush()
    return conversation


def archive_conversation(
    db: Session, conversation: AssistantConversation, status_value: str
) -> AssistantConversation:
    conversation.status = status_value
    conversation.updated_at = datetime.now(timezone.utc)
    db.flush()
    return conversation


def hide_conversation(
    db: Session, principal: Principal, conversation: AssistantConversation
) -> AssistantConversation:
    """Soft hide: keep the row and its messages, only drop it from user lists."""

    now = datetime.now(timezone.utc)
    conversation.hidden_by_user = True
    conversation.hidden_at = now
    conversation.updated_at = now
    db.add(
        AuditLog(
            org_id=conversation.org_id,
            site_id=conversation.site_id,
            created_by=principal.user_id,
            actor_id=principal.user_id,
            actor_role=principal.role,
            action="assistant.conversation.hide",
            target_type="assistant_conversation",
            target_id=conversation.id,
            detail='{"hidden_by_user": true}',
            occurred_at=now,
        )
    )
    db.flush()
    return conversation


def audit_fetch_conversation(
    db: Session, conversation_id: uuid.UUID
) -> AssistantConversation | None:
    """Audit read path: hidden conversations included, hard-deleted excluded."""

    return (
        db.execute(
            select(AssistantConversation)
            .where(AssistantConversation.id == conversation_id)
            .where(AssistantConversation.deleted_at.is_(None))
        )
        .scalars()
        .first()
    )


def audit_list_messages(
    db: Session, conversation_id: uuid.UUID
) -> list[AssistantMessage]:
    return list(
        db.execute(
            select(AssistantMessage)
            .where(AssistantMessage.conversation_id == conversation_id)
            .order_by(AssistantMessage.seq.asc())
        )
        .scalars()
        .all()
    )

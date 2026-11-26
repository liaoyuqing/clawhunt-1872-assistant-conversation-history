"""Test harness.

The suite runs on an in-memory SQLite database so it needs neither PostgreSQL
nor Redis; the production wiring in app/db.py reads DATABASE_URL and points at
PostgreSQL 16 + pgvector. The SQLAlchemy models, indexes and queries exercised
here are the same objects the PostgreSQL deployment uses.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import get_db
from app.main import create_app
from app.models.assistant import AssistantConversation, AssistantMessage, Base

ORG_ID = uuid.UUID("11111111-1111-1111-1111-111111111111")
SITE_ID = uuid.UUID("22222222-2222-2222-2222-222222222222")

USER_A = uuid.UUID("aaaaaaaa-0000-0000-0000-00000000000a")
USER_B = uuid.UUID("bbbbbbbb-0000-0000-0000-00000000000b")
SUPERVISOR = uuid.UUID("cccccccc-0000-0000-0000-00000000000c")
ADMIN = uuid.UUID("dddddddd-0000-0000-0000-00000000000d")
AUDITOR = uuid.UUID("eeeeeeee-0000-0000-0000-00000000000e")

NOW = datetime(2026, 11, 26, 12, 0, tzinfo=timezone.utc)


@pytest.fixture()
def engine():
    eng = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(eng)
    yield eng
    Base.metadata.drop_all(eng)
    eng.dispose()


@pytest.fixture()
def session_factory(engine):
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


@pytest.fixture()
def client(session_factory):
    app = create_app()

    def override_get_db():
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def headers_for(user_id: uuid.UUID, role: str = "user") -> dict[str, str]:
    return {
        "X-Actor-Id": str(user_id),
        "X-Actor-Role": role,
        "X-Org-Id": str(ORG_ID),
        "X-Site-Id": str(SITE_ID),
    }


def make_conversation(
    db,
    *,
    owner_id: uuid.UUID,
    title: str = "季度复盘",
    entry: str = "workbench",
    status: str = "active",
    last_message_at: datetime | None = None,
    hidden_by_user: bool = False,
    message_count: int = 2,
) -> AssistantConversation:
    conv = AssistantConversation(
        id=uuid.uuid4(),
        org_id=ORG_ID,
        site_id=SITE_ID,
        created_by=owner_id,
        owner_id=owner_id,
        title=title,
        entry=entry,
        status=status,
        last_message_at=last_message_at or NOW,
        message_count=message_count,
        hidden_by_user=hidden_by_user,
    )
    db.add(conv)
    db.flush()
    for seq in range(1, message_count + 1):
        db.add(
            AssistantMessage(
                id=uuid.uuid4(),
                org_id=ORG_ID,
                site_id=SITE_ID,
                created_by=owner_id,
                conversation_id=conv.id,
                seq=seq,
                role="user" if seq % 2 else "assistant",
                content=f"消息 {seq}",
            )
        )
    db.flush()
    return conv


@pytest.fixture()
def seed(session_factory):
    """Two owners, one hidden conversation, three time buckets."""

    db = session_factory()
    data = {
        "a_today": make_conversation(db, owner_id=USER_A, title="今天的问题", last_message_at=NOW),
        "a_3days": make_conversation(
            db, owner_id=USER_A, title="三天前的问题", last_message_at=NOW - timedelta(days=3), entry="miniapp"
        ),
        "a_30days": make_conversation(
            db, owner_id=USER_A, title="很久以前的问题", last_message_at=NOW - timedelta(days=30), entry="site"
        ),
        "a_hidden": make_conversation(
            db, owner_id=USER_A, title="已隐藏的问题", last_message_at=NOW - timedelta(days=1), hidden_by_user=True
        ),
        "a_archived": make_conversation(
            db, owner_id=USER_A, title="已归档的问题", last_message_at=NOW - timedelta(days=2), status="archived"
        ),
        "b_today": make_conversation(db, owner_id=USER_B, title="B 的会话", last_message_at=NOW),
    }
    db.commit()
    out = {k: v.id for k, v in data.items()}
    db.close()
    return out

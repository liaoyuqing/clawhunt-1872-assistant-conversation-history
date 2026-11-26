"""assistant conversation history tables

Revision ID: 0001_assistant_history
Revises:
Create Date: 2026-11-26
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0001_assistant_history"
down_revision = None
branch_labels = None
depends_on = None

UUID = sa.Uuid()


def _org_columns() -> list[sa.Column]:
    return [
        sa.Column("org_id", UUID, nullable=False),
        sa.Column("site_id", UUID, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("created_by", UUID, nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    ]


def upgrade() -> None:
    op.create_table(
        "assistant_conversation",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("owner_id", UUID, nullable=False),
        sa.Column("title", sa.String(length=30), nullable=False),
        sa.Column("entry", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False, server_default="active"),
        sa.Column("last_message_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("message_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("hidden_by_user", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("hidden_at", sa.DateTime(timezone=True), nullable=True),
        *_org_columns(),
    )
    op.create_index("ix_conv_owner_id", "assistant_conversation", ["owner_id"])
    op.create_index(
        "idx_conv_owner_status_lma",
        "assistant_conversation",
        ["owner_id", "status", "last_message_at"],
    )
    op.create_index(
        "idx_conv_owner_hidden", "assistant_conversation", ["owner_id", "hidden_by_user"]
    )

    op.create_table(
        "assistant_message",
        sa.Column("id", UUID, primary_key=True),
        sa.Column(
            "conversation_id",
            UUID,
            sa.ForeignKey("assistant_conversation.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        *_org_columns(),
    )
    op.create_index("ix_msg_conversation_id", "assistant_message", ["conversation_id"])
    op.create_index("idx_msg_conversation_seq", "assistant_message", ["conversation_id", "seq"])

    op.create_table(
        "audit_log",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("actor_id", UUID, nullable=False),
        sa.Column("actor_role", sa.String(length=16), nullable=False),
        sa.Column("action", sa.String(length=64), nullable=False),
        sa.Column("target_type", sa.String(length=32), nullable=False),
        sa.Column("target_id", UUID, nullable=False),
        sa.Column("detail", sa.Text(), nullable=False, server_default="{}"),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        *_org_columns(),
    )
    op.create_index("ix_audit_actor_id", "audit_log", ["actor_id"])
    op.create_index("ix_audit_action", "audit_log", ["action"])
    op.create_index("ix_audit_target_id", "audit_log", ["target_id"])


def downgrade() -> None:
    op.drop_table("audit_log")
    op.drop_table("assistant_message")
    op.drop_table("assistant_conversation")

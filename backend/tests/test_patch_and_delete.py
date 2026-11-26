"""AC2 (delete keeps an audit trail) and AC3 (title longer than 30 chars is 422)."""

from __future__ import annotations

import uuid

from sqlalchemy import select

from app.models.assistant import AssistantConversation, AuditLog
from tests.conftest import USER_A, USER_B, headers_for, make_conversation


# ---------------------------------------------------------------- AC2: delete


def test_delete_hides_from_list_but_keeps_row(client, seed, session_factory):
    conv_id = seed["a_today"]

    before = client.get("/api/assistant/conversations", headers=headers_for(USER_A))
    assert str(conv_id) in [i["id"] for i in before.json()["items"]]

    deleted = client.delete(
        f"/api/assistant/conversations/{conv_id}", headers=headers_for(USER_A)
    )
    assert deleted.status_code == 204

    after = client.get("/api/assistant/conversations", headers=headers_for(USER_A))
    assert str(conv_id) not in [i["id"] for i in after.json()["items"]]

    db = session_factory()
    row = db.get(AssistantConversation, conv_id)
    assert row is not None, "row must be kept for audit"
    assert row.hidden_by_user is True
    assert row.hidden_at is not None
    assert row.deleted_at is None
    db.close()


def test_delete_writes_audit_log_row(client, seed, session_factory):
    conv_id = seed["a_3days"]
    client.delete(f"/api/assistant/conversations/{conv_id}", headers=headers_for(USER_A))

    db = session_factory()
    rows = (
        db.execute(
            select(AuditLog)
            .where(AuditLog.target_id == conv_id)
            .where(AuditLog.action == "assistant.conversation.hide")
        )
        .scalars()
        .all()
    )
    assert len(rows) == 1
    assert rows[0].actor_id == USER_A
    assert rows[0].actor_role == "user"
    db.close()


def test_audit_endpoint_still_returns_hidden_conversation(client, seed):
    conv_id = seed["a_30days"]
    client.delete(f"/api/assistant/conversations/{conv_id}", headers=headers_for(USER_A))

    audit = client.get(
        f"/api/audit/assistant/conversations/{conv_id}",
        headers=headers_for(uuid.UUID("eeeeeeee-0000-0000-0000-00000000000e"), "audit"),
    )
    assert audit.status_code == 200
    body = audit.json()
    assert body["id"] == str(conv_id)
    assert body["hidden_by_user"] is True
    assert len(body["messages"]) == 2


def test_audit_endpoint_rejects_non_audit_roles(client, seed):
    conv_id = seed["a_today"]
    for uid, role in ((USER_A, "user"), (USER_A, "supervisor"), (USER_A, "admin")):
        resp = client.get(
            f"/api/audit/assistant/conversations/{conv_id}", headers=headers_for(uid, role)
        )
        assert resp.status_code == 403


def test_delete_is_idempotent(client, seed):
    conv_id = seed["a_today"]
    assert (
        client.delete(
            f"/api/assistant/conversations/{conv_id}", headers=headers_for(USER_A)
        ).status_code
        == 204
    )
    # Second call: the row is hidden but still exists and is still owned.
    assert (
        client.delete(
            f"/api/assistant/conversations/{conv_id}", headers=headers_for(USER_A)
        ).status_code
        == 204
    )


def test_deleted_conversation_messages_still_readable_by_audit_only(client, seed):
    conv_id = seed["a_today"]
    client.delete(f"/api/assistant/conversations/{conv_id}", headers=headers_for(USER_A))

    # Owner still owns the row, so the message endpoint keeps working.
    own = client.get(
        f"/api/assistant/conversations/{conv_id}/messages", headers=headers_for(USER_A)
    )
    assert own.status_code == 200

    # A different user still gets a 404.
    other = client.get(
        f"/api/assistant/conversations/{conv_id}/messages", headers=headers_for(USER_B)
    )
    assert other.status_code == 404


def test_delete_someone_elses_conversation_is_404(client, seed, session_factory):
    resp = client.delete(
        f"/api/assistant/conversations/{seed['b_today']}", headers=headers_for(USER_A)
    )
    assert resp.status_code == 404
    db = session_factory()
    row = db.get(AssistantConversation, seed["b_today"])
    assert row.hidden_by_user is False
    db.close()


# ------------------------------------------------------------- AC3: title len


def test_patch_title_over_30_chars_is_422(client, seed):
    resp = client.patch(
        f"/api/assistant/conversations/{seed['a_today']}",
        json={"title": "超" * 31},
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 422
    detail = resp.json()["detail"]
    assert any("title" in (err.get("loc") or []) for err in detail)


def test_patch_title_exactly_30_chars_is_ok(client, seed):
    title = "标" * 30
    resp = client.patch(
        f"/api/assistant/conversations/{seed['a_today']}",
        json={"title": title},
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 200
    assert resp.json()["title"] == title


def test_patch_title_exactly_1_char_is_ok(client, seed):
    resp = client.patch(
        f"/api/assistant/conversations/{seed['a_today']}",
        json={"title": "改"},
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 200
    assert resp.json()["title"] == "改"


def test_patch_empty_title_is_422(client, seed):
    resp = client.patch(
        f"/api/assistant/conversations/{seed['a_today']}",
        json={"title": ""},
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 422


def test_patch_whitespace_only_title_is_422(client, seed):
    resp = client.patch(
        f"/api/assistant/conversations/{seed['a_today']}",
        json={"title": "   "},
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 422


def test_patch_empty_body_is_422(client, seed):
    resp = client.patch(
        f"/api/assistant/conversations/{seed['a_today']}",
        json={},
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 422


def test_patch_unknown_field_is_422(client, seed):
    resp = client.patch(
        f"/api/assistant/conversations/{seed['a_today']}",
        json={"title": "合法标题", "owner_id": str(USER_B)},
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 422


def test_patch_archive_status(client, seed):
    resp = client.patch(
        f"/api/assistant/conversations/{seed['a_today']}",
        json={"status": "archived"},
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "archived"

    listed = client.get("/api/assistant/conversations", headers=headers_for(USER_A))
    assert str(seed["a_today"]) in [i["id"] for i in listed.json()["items"]]


def test_patch_rejects_unknown_status(client, seed):
    resp = client.patch(
        f"/api/assistant/conversations/{seed['a_today']}",
        json={"status": "deleted"},
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 422


def test_patch_someone_elses_conversation_is_404(client, seed):
    resp = client.patch(
        f"/api/assistant/conversations/{seed['b_today']}",
        json={"title": "越权"},
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 404


def test_patch_rename_persists(client, seed, session_factory):
    conv_id = seed["a_3days"]
    client.patch(
        f"/api/assistant/conversations/{conv_id}",
        json={"title": "改名后的标题"},
        headers=headers_for(USER_A),
    )
    db = session_factory()
    assert db.get(AssistantConversation, conv_id).title == "改名后的标题"
    db.close()


def test_patch_can_rename_and_archive_together(client, seed):
    resp = client.patch(
        f"/api/assistant/conversations/{seed['a_30days']}",
        json={"title": "合并操作", "status": "archived"},
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 200
    assert resp.json()["title"] == "合并操作"
    assert resp.json()["status"] == "archived"

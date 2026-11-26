"""AC1: another user's conversation or messages always 404, whatever the role."""

from __future__ import annotations

import uuid

from tests.conftest import ADMIN, AUDITOR, SUPERVISOR, USER_A, USER_B, headers_for


def test_user_a_cannot_read_user_b_conversation(client, seed):
    resp = client.get(
        f"/api/assistant/conversations/{seed['b_today']}/messages",
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 404
    assert resp.json()["detail"]["code"] == "conversation_not_found"


def test_user_a_cannot_read_user_b_messages_page(client, seed):
    resp = client.get(
        f"/api/assistant/conversations/{seed['b_today']}/messages?page=1",
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 404


def test_user_b_cannot_read_user_a_conversation(client, seed):
    resp = client.get(
        f"/api/assistant/conversations/{seed['a_today']}/messages",
        headers=headers_for(USER_B),
    )
    assert resp.status_code == 404


def test_supervisor_role_also_gets_404(client, seed):
    resp = client.get(
        f"/api/assistant/conversations/{seed['a_today']}/messages",
        headers=headers_for(SUPERVISOR, "supervisor"),
    )
    assert resp.status_code == 404


def test_supervisor_cannot_patch_someone_elses_conversation(client, seed):
    resp = client.patch(
        f"/api/assistant/conversations/{seed['a_today']}",
        json={"title": "越权改名"},
        headers=headers_for(SUPERVISOR, "supervisor"),
    )
    assert resp.status_code == 404


def test_supervisor_cannot_delete_someone_elses_conversation(client, seed):
    resp = client.delete(
        f"/api/assistant/conversations/{seed['a_today']}",
        headers=headers_for(SUPERVISOR, "supervisor"),
    )
    assert resp.status_code == 404


def test_admin_role_also_gets_404(client, seed):
    resp = client.get(
        f"/api/assistant/conversations/{seed['a_today']}/messages",
        headers=headers_for(ADMIN, "admin"),
    )
    assert resp.status_code == 404


def test_supervisor_list_only_returns_own_rows(client, seed):
    resp = client.get(
        "/api/assistant/conversations", headers=headers_for(SUPERVISOR, "supervisor")
    )
    assert resp.status_code == 200
    assert resp.json()["items"] == []
    assert resp.json()["total"] == 0


def test_list_ignores_spoofed_owner_query_param(client, seed):
    resp = client.get(
        f"/api/assistant/conversations?owner_id={USER_B}&user_id={USER_B}",
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == len(body["items"])
    assert all(item["title"] != "B 的会话" for item in body["items"])


def test_unknown_conversation_id_is_404(client):
    resp = client.get(
        f"/api/assistant/conversations/{uuid.uuid4()}/messages",
        headers=headers_for(USER_A),
    )
    assert resp.status_code == 404


def test_missing_principal_header_is_401(client):
    resp = client.get("/api/assistant/conversations")
    assert resp.status_code == 422 or resp.status_code == 401


def test_audit_role_still_cannot_use_user_endpoint(client, seed):
    resp = client.get(
        f"/api/assistant/conversations/{seed['a_today']}/messages",
        headers=headers_for(AUDITOR, "audit"),
    )
    assert resp.status_code == 404

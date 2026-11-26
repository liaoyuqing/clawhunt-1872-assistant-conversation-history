"""List contract: own scope, status filter, ordering, 20 per page, search, filters."""

from __future__ import annotations

from datetime import timedelta
from urllib.parse import quote

from sqlalchemy import select

from app.models.assistant import AssistantConversation
from tests.conftest import NOW, USER_A, headers_for, make_conversation


def _titles(resp):
    return [item["title"] for item in resp.json()["items"]]


def test_only_own_active_and_archived_are_listed(client, seed):
    resp = client.get("/api/assistant/conversations", headers=headers_for(USER_A))
    assert resp.status_code == 200
    titles = _titles(resp)
    assert "B 的会话" not in titles
    assert "已隐藏的问题" not in titles
    assert set(titles) == {"今天的问题", "三天前的问题", "很久以前的问题", "已归档的问题"}


def test_ordering_is_last_message_at_desc(client, seed):
    resp = client.get("/api/assistant/conversations", headers=headers_for(USER_A))
    stamps = [item["last_message_at"] for item in resp.json()["items"]]
    assert stamps == sorted(stamps, reverse=True)


def test_page_size_caps_at_20(client, session_factory):
    db = session_factory()
    for i in range(25):
        make_conversation(
            db, owner_id=USER_A, title=f"批量 {i:02d}", last_message_at=NOW - timedelta(minutes=i)
        )
    db.commit()
    db.close()

    first = client.get("/api/assistant/conversations", headers=headers_for(USER_A))
    assert first.status_code == 200
    body = first.json()
    assert body["page_size"] == 20
    assert len(body["items"]) == 20
    assert body["total"] == 25
    assert body["has_more"] is True

    second = client.get("/api/assistant/conversations?page=2", headers=headers_for(USER_A))
    assert len(second.json()["items"]) == 5
    assert second.json()["has_more"] is False
    ids = {i["id"] for i in body["items"]} & {i["id"] for i in second.json()["items"]}
    assert ids == set()


def test_page_beyond_range_returns_empty_not_404(client, seed):
    resp = client.get("/api/assistant/conversations?page=99", headers=headers_for(USER_A))
    assert resp.status_code == 200
    assert resp.json()["items"] == []


def test_keyword_search_matches_title(client, seed):
    resp = client.get("/api/assistant/conversations?q=三天", headers=headers_for(USER_A))
    assert resp.status_code == 200
    assert _titles(resp) == ["三天前的问题"]


def test_keyword_search_is_case_insensitive(client, session_factory):
    db = session_factory()
    make_conversation(db, owner_id=USER_A, title="Quarterly Review Q4")
    db.commit()
    db.close()
    resp = client.get("/api/assistant/conversations?q=quarterly", headers=headers_for(USER_A))
    assert _titles(resp) == ["Quarterly Review Q4"]


def test_search_wildcards_are_escaped(client, session_factory):
    db = session_factory()
    make_conversation(db, owner_id=USER_A, title="百分之百")
    make_conversation(db, owner_id=USER_A, title="100% 完成")
    db.commit()
    db.close()

    # A bare % must be a literal, not a match-everything wildcard.
    resp = client.get("/api/assistant/conversations?q=%25", headers=headers_for(USER_A))
    assert resp.status_code == 200
    assert _titles(resp) == ["100% 完成"]


def test_underscore_search_is_escaped(client, session_factory):
    db = session_factory()
    make_conversation(db, owner_id=USER_A, title="a_b 记录")
    make_conversation(db, owner_id=USER_A, title="axb 记录")
    db.commit()
    db.close()
    resp = client.get("/api/assistant/conversations?q=a_b", headers=headers_for(USER_A))
    assert _titles(resp) == ["a_b 记录"]


def test_entry_filter(client, seed):
    resp = client.get("/api/assistant/conversations?entry=miniapp", headers=headers_for(USER_A))
    assert _titles(resp) == ["三天前的问题"]

    empty = client.get("/api/assistant/conversations?entry=dashboard", headers=headers_for(USER_A))
    assert empty.json()["items"] == []


def test_date_range_filter(client, seed):
    since = quote((NOW - timedelta(days=7)).isoformat(), safe="")
    resp = client.get(
        f"/api/assistant/conversations?from={since}", headers=headers_for(USER_A)
    )
    titles = _titles(resp)
    assert "今天的问题" in titles
    assert "三天前的问题" in titles
    assert "很久以前的问题" not in titles


def test_date_to_is_exclusive(client, seed):
    upto = quote((NOW - timedelta(days=3) + timedelta(seconds=1)).isoformat(), safe="")
    resp = client.get(f"/api/assistant/conversations?to={upto}", headers=headers_for(USER_A))
    titles = _titles(resp)
    assert "三天前的问题" in titles
    assert "今天的问题" not in titles


def test_empty_result_shape(client, seed):
    resp = client.get("/api/assistant/conversations?q=不存在关键词", headers=headers_for(USER_A))
    body = resp.json()
    assert resp.status_code == 200
    assert body["items"] == []
    assert body["total"] == 0
    assert body["has_more"] is False


def test_messages_pagination(client, session_factory):
    db = session_factory()
    conv = make_conversation(db, owner_id=USER_A, title="长会话", message_count=45)
    db.commit()
    conv_id = conv.id
    db.close()

    first = client.get(
        f"/api/assistant/conversations/{conv_id}/messages", headers=headers_for(USER_A)
    )
    assert first.status_code == 200
    assert len(first.json()["items"]) == 20
    assert first.json()["total"] == 45
    assert [m["seq"] for m in first.json()["items"]] == list(range(1, 21))

    last = client.get(
        f"/api/assistant/conversations/{conv_id}/messages?page=3", headers=headers_for(USER_A)
    )
    assert [m["seq"] for m in last.json()["items"]] == list(range(41, 46))
    assert last.json()["has_more"] is False


def test_archived_conversation_still_listed(client, seed):
    resp = client.get("/api/assistant/conversations", headers=headers_for(USER_A))
    assert "已归档的问题" in _titles(resp)


def test_hidden_conversation_not_listed(client, seed):
    resp = client.get("/api/assistant/conversations", headers=headers_for(USER_A))
    assert "已隐藏的问题" not in _titles(resp)


def test_total_matches_returned_rowset(client, seed):
    resp = client.get("/api/assistant/conversations", headers=headers_for(USER_A))
    body = resp.json()
    # 5 seeded rows for user A, one of them hidden -> 4 visible, all on page 1.
    assert body["total"] == 4
    assert body["total"] == len(body["items"])

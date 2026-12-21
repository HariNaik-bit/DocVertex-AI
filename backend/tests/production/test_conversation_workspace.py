from datetime import datetime, timezone
import json
from pathlib import Path
from statistics import median
from time import perf_counter
from uuid import UUID, uuid4
from types import SimpleNamespace
from threading import Event

from alembic import command
from fastapi import HTTPException
import pytest
from sqlalchemy import inspect, select, text

from verification_environment import verification_env

from app.api import conversations
from app.api.conversations import router
from app.schemas.workspace import Answer, AskRequest
from app.models import Conversation, Document, Message
from .test_migrations_readiness import migration_config
from .test_release import login, register


@pytest.fixture
def workspace(client, factory):
    client.app.include_router(router)
    owner_email, owner = register(client, factory)
    other_email, other = register(client, factory)
    assert owner.status_code == other.status_code == 201
    return client, login(client, owner_email), login(client, other_email)


def create(client, headers, title=None):
    response = client.post("/api/conversations", headers=headers)
    assert response.status_code == 201
    data = response.json()
    assert data["title"] == "New conversation"
    assert data["pinned"] is False and data["archived_at"] is None
    if title:
        response = client.patch(f"/api/conversations/{data['id']}", headers=headers, json={"title": title})
        assert response.status_code == 200
        return response.json()
    return data


def index(client, headers, **params):
    response = client.get("/api/conversations/index", headers=headers, params=params)
    assert response.status_code == 200
    return response.json()


def test_chat_state_and_legacy_list_persist(workspace):
    client, owner, _ = workspace
    chat = create(client, owner, "  Reading notes  ")
    path = f"/api/conversations/{chat['id']}"
    assert chat["title"] == "Reading notes"
    pinned = client.patch(path, headers=owner, json={"pinned": True}).json()
    assert pinned["pinned"] and pinned["updated_at"] == chat["updated_at"]
    assert [item["id"] for item in index(client, owner, view="pinned")["items"]] == [chat["id"]]
    assert not index(client, owner, view="recent")["items"]
    archived = client.patch(path, headers=owner, json={"archived": True}).json()
    assert archived["archived_at"] and archived["updated_at"] == chat["updated_at"]
    assert not index(client, owner)["items"]
    assert index(client, owner, view="archived")["items"] == [archived]
    assert client.get(path, headers=owner).json() == archived
    client.app.state.library = SimpleNamespace(
        documents=lambda _db, identifier: select(Document).where(Document.owner_id == identifier))
    dashboard = client.get("/api/dashboard", headers=owner).json()
    assert dashboard["conversation_count"] == 1 and not dashboard["recent_conversations"]
    restored = client.patch(path, headers=owner, json={"archived": False}).json()
    assert restored["archived_at"] is None and restored["pinned"]
    unpinned = client.patch(path, headers=owner, json={"pinned": False}).json()
    assert not unpinned["pinned"]
    assert client.get("/api/conversations", headers=owner).json() == [unpinned]
    assert client.delete(path, headers=owner).status_code == 204
    assert not index(client, owner)["items"]


def test_title_message_search_is_owner_scoped_and_cursor_pages_are_stable(workspace, factory):
    client, owner, other = workspace
    title = create(client, owner, "Ocean Observatory")
    message = create(client, owner, "Field diary")
    hidden = create(client, other, "Ocean Observatory")
    other_message = create(client, other, "Private field diary")
    with factory.begin() as db:
        stamp = datetime(2026, 1, 1, tzinfo=timezone.utc)
        for item in (title, message, hidden, other_message):
            db.get(Conversation, UUID(item["id"])).updated_at = stamp
        for item in (message, other_message):
            db.add(Message(conversation_id=UUID(item["id"]), position=0, role="assistant",
                           content="The ocean observatory station reports measurements every hour."))
    first = index(client, owner, q="ocean observatory", limit=1)
    second = index(client, owner, q="ocean observatory", limit=1, cursor=first["next_cursor"])
    assert {row["id"] for row in first["items"] + second["items"]} == {title["id"], message["id"]}
    assert second["next_cursor"] is None
    assert client.get(f"/api/conversations/{hidden['id']}", headers=owner).status_code == 404
    assert client.get(f"/api/conversations/{hidden['id']}/messages", headers=owner).status_code == 404
    assert client.patch(f"/api/conversations/{hidden['id']}", headers=owner, json={"archived": True}).status_code == 404
    assert client.delete(f"/api/conversations/{hidden['id']}", headers=owner).status_code == 404
    assert not index(client, owner, q="absent strings")["items"]
    assert not index(client, owner, q="%' OR unknown custom value")["items"]


@pytest.mark.parametrize("change", [{}, {"pinned": "yes"}, {"title": None}, {"owner_id": "arbitrary"}])
def test_chat_state_validation_rejects_invalid_changes(workspace, change):
    client, owner, _ = workspace
    row = create(client, owner)
    assert client.patch(f"/api/conversations/{row['id']}", headers=owner, json=change).status_code == 422
    assert client.get("/api/conversations/index?cursor=broken", headers=owner).status_code == 422
    assert client.get("/api/conversations/index?limit=51", headers=owner).status_code == 422
    assert client.get("/api/conversations/index").status_code == 401


def test_phase7_migration_preserves_legacy_chat_and_message(factory):
    cfg = migration_config(factory)
    ids = {"owner": uuid4(), "chat": uuid4(), "message": uuid4()}
    try:
        command.downgrade(cfg, "0007")
        with factory.begin() as db:
            db.execute(text("INSERT INTO users (id,full_name,email,password_hash,created_at,updated_at) "
                            "VALUES (:owner,'Synthetic','old-chat@example.com','synthetic',now(),now())"), ids)
            db.execute(text("INSERT INTO conversations (id,owner_id,title,created_at,updated_at) "
                            "VALUES (:chat,:owner,'Existing reading',now(),now())"), ids)
            db.execute(text("INSERT INTO messages (id,conversation_id,position,role,content,document_ids,created_at) "
                            "VALUES (:message,:chat,0,'user','Keep this message','[]',now())"), ids)
        command.upgrade(cfg, "0008")
        command.check(cfg)
        with factory.begin() as db:
            row = db.get(Conversation, ids["chat"])
            assert row.title == "Existing reading" and not row.pinned and row.archived_at is None
            assert db.get(Message, ids["message"]).content == "Keep this message"
            row.pinned = True
            names = {item["name"] for item in inspect(db.connection()).get_indexes("messages")}
            assert "ix_messages_content_search" in names
        command.downgrade(cfg, "0007")
        with factory() as db:
            assert db.scalar(text("SELECT content FROM messages WHERE id=:message"), ids) == "Keep this message"
            assert db.scalar(text("SELECT title FROM conversations WHERE id=:chat"), ids) == "Existing reading"
            assert "pinned" not in {field["name"] for field in inspect(db.connection()).get_columns("conversations")}
    finally:
        command.upgrade(cfg, "0008")


def test_stream_orders_verified_chunks_before_cited_final(workspace, monkeypatch):
    client, owner, _ = workspace
    published = Answer(answer="Verified " * 40, citations=[], retrieval_ms=1, generation_ms=2)
    def answer(_body, _request, _owner, _db, *, progress, cancelled):
        assert not cancelled()
        progress("Evidence verified")
        return published
    monkeypatch.setattr(conversations, "answer_question", answer)
    reply = client.post("/api/chat/stream", headers=owner, json={"question":"Test the stream"})
    assert reply.status_code == 200
    assert reply.text.index("Evidence verified") < reply.text.index("event: answer_delta") < reply.text.index("event: final")
    assert reply.text.count("event: answer_delta") >= 2


def test_cancelled_answer_does_not_save_message(workspace, factory, monkeypatch):
    client, owner, _ = workspace
    chat = create(client, owner)
    owner_id = UUID(client.get("/api/private", headers=owner).json()["id"])
    stopped = Event()
    def cancel_on_answer(*args, **kwargs):
        stopped.set()
        return Answer(answer="Discarded", citations=[], retrieval_ms=0, generation_ms=0)
    library = SimpleNamespace(load_indexes=lambda *args: [],
                              rag=SimpleNamespace(answer_for_documents=cancel_on_answer))
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(library=library,
                                            settings=SimpleNamespace(chat_context_questions=3))))
    monkeypatch.setattr(conversations, "limit_ai", lambda *args: None)
    with factory() as db, pytest.raises(HTTPException, match="Generation cancelled"):
        conversations.answer_question(AskRequest(question="Cancel this", conversation_id=UUID(chat["id"])),
                                      request, owner_id, db, cancelled=stopped.is_set)
    assert client.get(f"/api/conversations/{chat['id']}/messages", headers=owner).json() == []


def test_paged_conversation_query_budget(workspace, factory):
    client, owner, other = workspace
    report = verification_env("CONVERSATION_BENCHMARK")
    if not report:
        pytest.skip("Set an output path to run the disposable conversation benchmark.")
    owner_id = UUID(client.get("/api/private", headers=owner).json()["id"])
    other_id = UUID(client.get("/api/private", headers=other).json()["id"])
    with factory.begin() as db:
        for identifier in (owner_id, other_id):
            db.execute(text("""
                INSERT INTO conversations (id,owner_id,title,created_at,updated_at)
                SELECT gen_random_uuid(), :owner, 'Reading conversation ' || x,
                       now(), now() - x * interval '1 second'
                FROM generate_series(1, 1000) AS x
            """), {"owner":identifier})
        db.execute(text("""
            INSERT INTO messages (id,conversation_id,position,role,content,document_ids,created_at)
            SELECT gen_random_uuid(), c.id, x, 'user',
                   CASE WHEN c.title LIKE '%37' THEN 'Observatory pressure calibration'
                        ELSE 'Geology field station observations' END, '[]', now()
            FROM conversations c CROSS JOIN generate_series(0,2) AS x
        """))
        db.execute(text("ANALYZE conversations"))
        db.execute(text("ANALYZE messages"))
        page_plan = db.execute(text("""
            EXPLAIN (ANALYZE, FORMAT JSON)
            SELECT id, title, created_at, updated_at, pinned, archived_at
            FROM conversations WHERE owner_id=:owner AND archived_at IS NULL AND pinned IS false
            ORDER BY updated_at DESC,id DESC LIMIT 21
        """), {"owner":owner_id}).scalar_one()[0]
        search_plan = db.execute(text("""
            EXPLAIN (ANALYZE, FORMAT JSON)
            SELECT c.id FROM conversations AS c
            WHERE c.owner_id=:owner AND c.archived_at IS NULL AND c.id IN (
                SELECT id FROM conversations WHERE owner_id=:owner
                AND to_tsvector('simple'::regconfig, title) @@ plainto_tsquery('simple'::regconfig, :phrase)
                UNION
                SELECT m.conversation_id FROM messages AS m JOIN conversations AS own ON own.id=m.conversation_id
                WHERE own.owner_id=:owner
                AND to_tsvector('simple'::regconfig, m.content) @@ plainto_tsquery('simple'::regconfig, :phrase)
            ) ORDER BY c.updated_at DESC,c.id DESC LIMIT 21
        """), {"owner":owner_id,"phrase":"pressure calibration"}).scalar_one()[0]

    def timed(path, expected):
        recorded = []
        for _ in range(9):
            start = perf_counter()
            response = client.get(path,headers=owner)
            recorded.append((perf_counter() - start) * 1000)
            assert response.status_code == 200
        payload = response.json()
        items = payload if isinstance(payload,list) else payload["items"]
        assert len(items)==expected
        return {"items": len(items), "bytes": len(response.content), "median_ms": round(median(recorded[1:]),2)}

    summary = {
        "synthetic_conversations": 2000, "synthetic_messages": 6000, "measured_requests_per_variant": 8,
        "legacy_unpaginated": timed("/api/conversations", 1000),
        "recent_page": timed("/api/conversations/index?view=recent", 20),
        "message_search": timed("/api/conversations/index?q=pressure+calibration", 10),
        "query_page_ms": page_plan["Execution Time"],
        "query_search_ms": search_plan["Execution Time"],
        "page_indexes": [key["Index Name"] for key in iter_plan(page_plan["Plan"]) if "Index Name" in key],
        "search_indexes": [key["Index Name"] for key in iter_plan(search_plan["Plan"]) if "Index Name" in key],
    }
    Path(report).write_text(json.dumps(summary,indent=2)+"\n",encoding="utf-8")

def iter_plan(plan):
    yield plan
    for child in plan.get("Plans", []):
        yield from iter_plan(child)

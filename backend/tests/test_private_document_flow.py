from hashlib import sha256
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

from fastapi import HTTPException
from pydantic import ValidationError
import pytest

from app.api.conversations import request_hash
from app.api.preview_uploads import UploadRequest, issue_ticket
from app.rag.gemini import GeminiBudgetExceeded, GeminiGenerator
from app.rag.outbound_screen import GeminiContentBlocked, screen_gemini_context
from app.schemas.workspace import AskRequest
from app.services.workspace import RagEngine
from app.rag.index import Chunk


def document(name, excerpt):
    return SimpleNamespace(info=SimpleNamespace(id=uuid4(), name=name),
                           index=SimpleNamespace(chunks=[Chunk(1, excerpt)]))


def test_production_ticket_requires_attestation_without_operator_lookup(monkeypatch):
    remote = Mock(max_bytes=1024, scope="synthetic")
    library = SimpleNamespace(remote_pdfs=remote)
    settings = SimpleNamespace(vercel_production=True)
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(
        library=library, settings=settings, auth_limits=Mock(),
    )))
    payload = {"filename": "notes.pdf", "size": 100, "sha256": "a" * 64}
    user, db = SimpleNamespace(id=uuid4()), Mock()
    monkeypatch.setattr("app.api.preview_uploads.cleanup_ready_pdfs", Mock())
    monkeypatch.setattr("app.services.release_storage.reserve_capacity", Mock())
    with pytest.raises(HTTPException, match="Confirm you have permission"):
        issue_ticket(UploadRequest(**payload), request, user, db)
    db.add.assert_not_called()
    remote.sign_upload.assert_not_called()
    with pytest.raises(ValidationError):
        UploadRequest(**payload, eligible_documents="true")
    ticket = issue_ticket(UploadRequest(**payload, eligible_documents=True), request, user, db)
    db.get.assert_not_called()
    remote.sign_upload.assert_called_once()
    assert ticket["id"] == db.add.call_args_list[0].args[0].id
    assert db.add.call_args_list[0].args[0].digest == payload["sha256"]


def test_legacy_request_id_hash_is_preserved_but_consent_is_bound():
    body = AskRequest(question="Find a sensor")
    old = body.model_dump_json(exclude={"request_id", "gemini_consent"})
    assert request_hash(body) == sha256(old.encode()).hexdigest()
    assert request_hash(body.model_copy(update={"gemini_consent": True})) != request_hash(body)


@pytest.mark.parametrize("value", [
    "name@example.org", "Mobile: 99999 12345", "Student ID: ABC123",
    "Confidential notes", "password: sample", "name＠example.org",
    "unreadable " + chr(0xfffd), object(),
])
def test_screen_blocks_suspected_or_unknown_values_nested_in_context(value):
    with pytest.raises(GeminiContentBlocked):
        screen_gemini_context({"excerpts": [{"text": value}]})


@pytest.mark.parametrize(("consent", "previous", "excerpt", "reason"), [
    (False, [], "The observatory opens at 9 a.m.", "Gemini is off"),
    (True, ["Contact name@example.org"], "The observatory opens at 9 a.m.", "Gemini was skipped"),
    (True, [], "The observatory opens at 9 a.m. Contact: name@example.org", "Gemini was skipped"),
])
def test_private_fallback_keeps_citations_without_provider_or_quota(monkeypatch, consent, previous, excerpt, reason):
    source = document("observatory", excerpt)
    reserve, sdk = Mock(), Mock()
    monkeypatch.setattr("app.rag.gemini.genai.Client", sdk)
    settings = SimpleNamespace(vercel_production=True, agent_timeout_seconds=10, agent_max_calls=2)
    engine = RagEngine(settings, GeminiGenerator("synthetic", "synthetic", reserve=reserve), encoder=Mock())
    hits = [(source.info, source.index.chunks[0])]
    monkeypatch.setattr("app.services.workspace.retrieve", lambda *args, **kwargs:
                        SimpleNamespace(hits=hits, catalog=False, mode="direct", truncated=False))
    answer = engine.answer_for_documents(AskRequest(question="When does it open?", tool="search",
                                        gemini_consent=consent, previous_questions=previous), [source])
    assert reason in answer.answer and answer.citations[0].document_id == source.info.id
    assert answer.citations[0].page == 1 and answer.model_calls == 0
    reserve.assert_not_called()
    sdk.assert_not_called()


def test_screened_request_can_generate_and_exhaustion_falls_back(monkeypatch):
    source = document("observatory", "The observatory opens at 9 a.m.")
    hits = [(source.info, source.index.chunks[0])]
    monkeypatch.setattr("app.services.workspace.retrieve", lambda *args, **kwargs:
                        SimpleNamespace(hits=hits, catalog=False, mode="direct", truncated=False))
    settings = SimpleNamespace(vercel_production=True, agent_timeout_seconds=10, agent_max_calls=2)
    reserve = Mock()
    sdk = Mock()
    sdk.return_value.__enter__ = Mock()
    sdk.return_value.__exit__ = Mock(return_value=False)
    provider = sdk.return_value.__enter__.return_value
    provider.models.generate_content.return_value.text = (
        '{"insufficient":false,"answer":"The observatory opens at 9 a.m.",'
        '"evidence":[{"source_id":1,"quote":"The observatory opens at 9 a.m."}]}'
    )
    monkeypatch.setattr("app.rag.gemini.genai.Client", sdk)
    engine = RagEngine(settings, GeminiGenerator("synthetic", "synthetic", reserve=reserve), encoder=Mock())
    request = AskRequest(question="When does the observatory open?", tool="search", gemini_consent=True)
    answer = engine.answer_for_documents(request, [source])
    assert answer.model_calls == 1 and answer.citations and "9 a.m." in answer.answer
    reserve.assert_called_once()
    sdk.assert_called_once()
    reserve.side_effect = GeminiBudgetExceeded(10)
    fallback = engine.answer_for_documents(request, [source])
    assert "allowance is temporarily exhausted" in fallback.answer and fallback.citations
    sdk.assert_called_once()

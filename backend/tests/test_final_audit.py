from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4

import pymupdf
import pytest
from fastapi import HTTPException

from app.api.conversations import prepare_question
from app.rag.function_encoder import MODEL, REVISION, SentenceEncoder
from app.services.exports import export_pdf, export_text


@pytest.mark.parametrize("remaining", [True, False])
def test_regenerate_with_deleted_pdf(remaining):
    kept, deleted, owner, conversation_id = (uuid4() for _ in range(4))
    assistant = SimpleNamespace(id=uuid4(), position=1, role="assistant")
    question = SimpleNamespace(position=0, role="user", content="What is the finding?", document_ids=[str(deleted), str(kept)])
    db = Mock()
    db.scalars.side_effect = [Mock(**{"all.return_value": [assistant, question]}),
                              [kept] if remaining else [], Mock(**{"all.return_value": []})]
    body = SimpleNamespace(conversation_id=conversation_id, regenerate=True, question="", document_ids=None)
    with patch("app.api.conversations.owned_conversation", return_value=SimpleNamespace(id=conversation_id, updated_at=None)):
        if remaining:
            assert prepare_question(db, owner, body, 3)[5] == [kept]
        else:
            with pytest.raises(HTTPException, match="no longer in your library") as error:
                prepare_question(db, owner, body, 3)
            assert error.value.status_code == 409
    assert "owner_id" in str(db.scalars.call_args_list[1].args[0])


def test_encoder_reports_local_session_state():
    encoder = SentenceEncoder(MODEL, REVISION)
    assert not encoder.loaded
    encoder.session = object()
    assert encoder.loaded


def test_export_three_formats_preserve_citation_and_escape_markup():
    cite = SimpleNamespace(document_name="Study.pdf", page=7, excerpt="A measured result.")
    message = SimpleNamespace(role="assistant", content="A < B", citations=[cite])
    args = ("Synthetic conversation", "2026-12-15", [message])
    assert "Study.pdf, page 7" in export_text(*args)
    assert "A &lt; B" in export_text(*args, markdown=True)
    with pymupdf.open(stream=export_pdf(*args), filetype="pdf") as pdf:
        plain = "".join(page.get_text() for page in pdf)
    assert "A < B" in plain and "Study.pdf, page 7" in plain
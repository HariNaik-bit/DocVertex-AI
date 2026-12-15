"""Native production upload and vector recovery against disposable PostgreSQL."""
from datetime import timedelta
from hashlib import sha256
from secrets import token_urlsafe
from unittest.mock import MagicMock
from uuid import UUID, uuid4

import httpx
import pymupdf
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import create_app
from app.models import DocumentChunk, ReleaseDocumentApproval, ReleaseInvitation, utcnow
from app.services.release_admission import digest as invitation_digest
from app.rag.function_encoder import ASSETS, REVISION
from test_cloud_storage import PrivateBucket


class SignedBucket(PrivateBucket):
    def __call__(self, request):
        route = request.url.path
        prefix = "/storage/v1/object/upload/sign/private-pdfs/"
        if route.startswith(prefix):
            key = route.removeprefix(prefix)
            if request.method == "POST":
                assert request.headers["apikey"] == "sb_secret_synthetic"
                return httpx.Response(200, json={"url": route + "?token=synthetic"})
            assert request.method == "PUT" and request.url.params["token"] == "synthetic"
            assert "authorization" not in request.headers and "apikey" not in request.headers
            self.objects[key] = request.content
            return httpx.Response(200)
        return super().__call__(request)


def login(client, email, password):
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": "Bearer " + response.json()["access_token"]}


def test_native_previously_unapproved_upload_and_restart(factory, settings, monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("VERCEL_ENV", "production")
    monkeypatch.setattr("app.services.ocr.which", lambda _: None)
    settings = settings.model_copy(update={
        "database_url": factory.kw["bind"].url.render_as_string(hide_password=False),
        "embedding_revision": REVISION,
        "supabase_storage_url": "https://example.supabase.co",
        "supabase_storage_bucket": "private-pdfs",
        "supabase_storage_key": "sb_secret_synthetic",
        "gemini_api_key": "synthetic",
        "ocr_tessdata_path": str(ASSETS),
        "min_similarity": .25,
    })
    with pymupdf.open() as source, pymupdf.open() as scanned:
        page = source.new_page()
        page.insert_text((60, 100), "The Polaris weather station calibration code is 7319.", fontsize=20)
        scanned.new_page().insert_image(page.rect, pixmap=page.get_pixmap(dpi=160))
        pdf = scanned.tobytes(deflate=True)
    digest = sha256(pdf).hexdigest()
    with factory() as db:
        assert db.get(ReleaseDocumentApproval, digest) is None

    sdk = MagicMock()
    client_model = sdk.return_value.__enter__.return_value.models
    client_model.generate_content.return_value.text = (
        '{"insufficient":false,"answer":"The calibration code is 7319.",'
        '"evidence":[{"source_id":1,"quote":"The Polaris weather station calibration code is 7319."}]}'
    )
    monkeypatch.setattr("app.rag.gemini.genai.Client", sdk)
    bucket = SignedBucket()

    def app():
        return create_app(settings, storage_transport=httpx.MockTransport(bucket))

    headers = {"x-vercel-ip-country": "IN", "x-vercel-forwarded-for": "8.8.8.8",
               "X-AskMyDocs-Session": "1", "Origin": "https://testserver"}
    first = app()
    with TestClient(first, base_url="https://testserver", headers=headers) as client:
        email = f"{uuid4().hex}@example.com"
        password = "SyntheticPassword123"
        token = token_urlsafe(48)
        now = utcnow()
        with factory.begin() as db:
            db.add(ReleaseInvitation(token_digest=invitation_digest(token), email_digest=invitation_digest(email),
                                     reviewed_at=now, expires_at=now + timedelta(minutes=10)))
        registered = client.post("/api/auth/register", json={
            "email": email, "full_name": "Synthetic CI", "password": password, "confirm_password": password,
            "invitation": token, "adult": True, "india": True, "non_sensitive": True, "consent": True,
        })
        assert registered.status_code == 201, registered.text
        auth = login(client, email, password)
        ticket_path = "/api/documents/uploads/tickets"
        details = {"filename":"unapproved-synthetic.pdf", "size":len(pdf), "sha256":digest}
        assert client.post(ticket_path, headers=auth, json=details).status_code == 403
        issued = client.post(ticket_path, headers=auth, json={**details, "eligible_documents":True})
        assert issued.status_code == 201, issued.text
        ticket = issued.json()
        with httpx.Client(transport=httpx.MockTransport(bucket)) as browser:
            assert browser.put(ticket["upload_url"], content=pdf).status_code == 200
        processed = client.post(ticket_path + "/" + ticket["id"] + "/finalize", headers=auth)
        assert processed.status_code == 201, processed.text
        document = processed.json()
        assert document["ocr_pages"][0]["status"] == "recognized_unscored"
        doc_id = document["id"]
        assert first.state.library.rag.encoder.session is not None
        payload = {"question":"What is the Polaris calibration code?", "document_ids":[doc_id], "tool":"search"}
        response = client.post("/api/chat/ask", headers=auth, json=payload)
        assert response.status_code == 200, response.text
        saved = response.json()
        assert saved["citations"][0]["page"] == 1 and "7319" in saved["citations"][0]["excerpt"]
        assert "Gemini is off" in saved["answer"]
        blocked = client.post("/api/chat/ask", headers=auth, json={
            **payload,"question":"Contact name@example.org. What is the Polaris calibration code?",
            "gemini_consent":True,
        })
        assert blocked.status_code == 200 and "Gemini was skipped" in blocked.json()["answer"]
        assert blocked.json()["citations"]
        sdk.assert_not_called()
        allowed = client.post("/api/chat/ask", headers=auth, json={**payload,"gemini_consent":True})
        assert allowed.status_code == 200, allowed.text
        assert allowed.json()["model_calls"] == 1 and allowed.json()["citations"]
        sdk.assert_called_once()
        assert client.get(f"/api/documents/{doc_id}/preview", headers=auth).status_code == 200
        with factory() as db:
            vectors = db.scalars(select(DocumentChunk.vector).where(DocumentChunk.document_id == UUID(doc_id))
                                 .order_by(DocumentChunk.position)).all()
            assert vectors and all(len(vector)==384*4 for vector in vectors)
    second = app()
    with TestClient(second, base_url="https://testserver", headers=headers) as client:
        auth = login(client, email, password)
        result = client.post("/api/documents/search", headers=auth,
                             json={"query":payload["question"], "document_ids":[doc_id]})
        assert result.status_code == 200 and "7319" in result.json()[0]["excerpt"]
        assert result.json()[0]["document_id"] == doc_id
        history = client.get(f"/api/conversations/{saved['conversation_id']}/messages", headers=auth)
        assert history.status_code == 200 and history.json()[-1]["citations"]
        with factory() as db:
            recovered = db.scalars(select(DocumentChunk.vector).where(DocumentChunk.document_id == UUID(doc_id))
                                   .order_by(DocumentChunk.position)).all()
            assert recovered == vectors
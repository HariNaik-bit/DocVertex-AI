from uuid import uuid4

import httpx

from app.services.object_storage import SupabasePDFStorage


def test_preview_storage_uses_a_separate_scope_within_the_existing_bucket():
    owner, item = uuid4(), uuid4()
    requests = []

    def storage_api(request):
        requests.append((request.method, request.url.path, request.content))
        if request.url.path.endswith("/bucket/private-pdfs"):
            return httpx.Response(200, json={"public": False})
        if "/upload/sign/" in request.url.path:
            return httpx.Response(200, json={"url": request.url.path + "?token=synthetic"})
        return httpx.Response(200, content=b"pdf")

    kwargs = {"max_bytes": 1024, "transport": httpx.MockTransport(storage_api)}
    storage = ("https://example.supabase.co", "private-pdfs", "synthetic-test-key")
    production = SupabasePDFStorage(*storage, **kwargs)
    preview = SupabasePDFStorage(*storage, namespace="askmydocs_preview_phase7", **kwargs)
    try:
        production.write(owner, item, b"pdf")
        preview.write(owner, item, b"pdf")
        one = f"{owner.hex}/{item.hex}.pdf"
        separate = f"askmydocs_preview_phase7/{one}"
        assert production.scope == "https://example.supabase.co/private-pdfs"
        assert preview.scope == production.scope + "/askmydocs_preview_phase7"
        assert f"/{separate}?" in preview.sign_upload(owner, item)
        assert preview.read(owner, item) == b"pdf"
        preview.delete(owner, item)
        assert [path for method, path, _ in requests if method == "POST" and "/upload/" not in path] == [
            f"/storage/v1/object/private-pdfs/{one}",
            f"/storage/v1/object/private-pdfs/{separate}",
        ]
        assert requests[-2][1] == f"/storage/v1/object/authenticated/private-pdfs/{separate}"
        assert requests[-1][2] == ('{"prefixes":["' + separate + '"]}').encode()
    finally:
        production.close()
        preview.close()

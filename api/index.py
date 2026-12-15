"""Single-origin standard Vercel Python Function entry point."""
import os
from pathlib import Path
import sys


def build_app():
    target = os.getenv("VERCEL_ENV")
    if os.getenv("VERCEL") != "1" or target not in {"preview", "production"}:
        raise RuntimeError("A supported Vercel deployment environment is required")
    if target == "production" and os.getenv("ASKMYDOCS_ENABLE_PRODUCTION") != "1":
        raise RuntimeError("Production requires explicit release configuration")
    root = Path(__file__).resolve().parents[1]
    sys.path.insert(0, str(root / "backend"))
    from app.container_server import SPA, configure_environment
    from app.rag.function_encoder import REVISION

    configure_environment()
    defaults = {
        "APP_ENV": "production",
        "EMBEDDING_REVISION": REVISION,
        "FAISS_CACHE_ENABLED": "false",
        "PDF_STORAGE_BACKEND": "supabase",
        "PDF_STORAGE_PATH": "/tmp/askmydocs-pdf",
        "FAISS_STORAGE_PATH": "/tmp/askmydocs-index",
        "OCR_TESSDATA_PATH": str(root / "runtime_assets"),
    }
    for name, value in defaults.items():
        os.environ.setdefault(name, value)
    # Native psycopg can have a different OpenSSL trust-store default.
    import certifi

    os.environ["SSL_CERT_FILE"] = certifi.where()
    os.environ["ASKMYDOCS_VERCEL_PYTHON_FUNCTION"] = "1"
    from app.main import app

    app.mount("/", SPA(directory=root / "frontend/dist"), name="frontend")
    return app


app = build_app()

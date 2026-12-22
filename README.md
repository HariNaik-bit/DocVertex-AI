# DocVertex AI — Intelligent Document Assistant Using Retrieval-Augmented Generation (RAG).

**Where documents meet intelligence.**

Upload. Explore. Understand.

[Open the current hosted demo](https://docvertex-ai.vercel.app). Workspace access requires an invitation. The educational demo is intended for eligible adults accessing it from India.

Upload eligible PDFs, search for relevant passages, and open the exact cited page. Private search works without sending document content to Gemini.

## Workspace tour

![DocVertex AI landing page in dark mode](docs/screenshots/docvertex-ai-landing-dark.jpg)

Search by meaning, select an excerpt, then use **Matched pages** to move between results or **All pages** to read the surrounding context.

![A search for rainwater with two matching passages and a PDF preview](docs/screenshots/docvertex-ai-semantic-search-light.jpg)

| Chat with sources | Mobile dashboard |
| --- | --- |
| ![A saved conversation with a citation and Gemini opt-in unchecked](docs/screenshots/docvertex-ai-chat-dark.jpg) | <img src="docs/screenshots/docvertex-ai-dashboard-mobile.jpg" width="200" alt="Recent PDFs and conversations on a phone"> |

These screenshots show the local DocVertex AI rebrand. The workspace views use a synthetic account, sample PDFs and simulated service responses.


## Phase 7 workspace

| Saved chat with citations | Mobile PDF reader |
| --- | --- |
| ![DocVertex AI Phase 7 chat, search and evidence](docs/screenshots/docvertex-ai-phase7-workspace.jpg) | <img src="docs/screenshots/docvertex-ai-phase7-mobile-evidence.jpg" width="240" alt="Reading page two of a synthetic PDF in the hosted mobile workspace"> |

These screenshots were captured from the hosted release using a synthetic account and an OCR fixture.

## Features

The **Privacy & usage** notice and workspace footer open the full policy. Registration, PDF upload and Gemini opt-in show their disclosures directly where consent is requested.

- Invitation-only registration, rotating sessions, and account-scoped documents and conversations.
- Multiple private PDF uploads with duplicate detection, text extraction and English OCR for scanned pages.
- Semantic search with page citations and an interactive PDF reader. Switch between retrieved pages and the full document, zoom, or expand the reader. The viewer highlights excerpts when reliable text coordinates are available.
- Create, rename, pin, archive, restore and delete chats. The workspace pages history and searches both titles and messages with owner-scoped PostgreSQL indexes.
- Optional streamed Gemini answers with citations, conversation history and Markdown, PDF and plain-text exports. Eligibility, consent, outbound screening and the shared quota determine whether Gemini can run. Private search remains available as a fallback.

## Architecture

```mermaid
flowchart LR
    Browser["React / Vite browser workspace"] --> API["FastAPI on Vercel Python Functions"]
    Browser -->|"Scoped signed PDF upload"| Storage["Private Supabase Storage"]
    API -->|"Verify, read and render PDFs"| Storage
    API -->|"Accounts, sessions, vectors, chat search and quotas"| DB["Neon PostgreSQL"]
    API --> Retrieval["PyMuPDF and Tesseract OCR / ONNX MiniLM / native FAISS"]
    API -->|"Consent, screening and quota required"| Gemini["Gemini API"]
```

The browser and API share one HTTPS origin. PDFs are stored separately from account and conversation data. PostgreSQL holds the vectors used to rebuild FAISS after a cold start. The hosted application uses Vercel Hobby, Neon Free, Supabase Free and the Gemini API Free tier.

## Local installation

Use Python 3.12, Node.js 22, PowerShell 7 and your own PostgreSQL 18 development database. Use a separate, disposable database for integration tests. The [CI workflow](.github/workflows/final-release.yml) lists the pinned public MiniLM and Tesseract asset downloads and their checksum-validation command.

```powershell
py -3.12 -m venv .venv
$py = (Resolve-Path .\.venv\Scripts\python.exe).Path
& $py -m pip install -r requirements.txt pytest==9.2.0
npm --prefix frontend ci

$assets = Join-Path $env:TEMP 'docvertex-runtime-assets'
$onnx = Join-Path $assets 'windows-onnx-preflight'
$ocr = Join-Path $assets 'tessdata'
New-Item -ItemType Directory -Force $onnx,$ocr | Out-Null
$env:EMBEDDING_REVISION = '1110a243fdf4706b3f48f1d95db1a4f5529b4d41'
$model = "https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/$env:EMBEDDING_REVISION"
Invoke-WebRequest "$model/onnx/model.onnx" -OutFile (Join-Path $onnx 'model.onnx')
Invoke-WebRequest "$model/tokenizer.json" -OutFile (Join-Path $onnx 'tokenizer.json')
Invoke-WebRequest 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/eng.traineddata' -OutFile (Join-Path $ocr 'eng.traineddata')
& $py scripts/prepare_function_assets.py $assets
$env:APP_ENV = 'development'
$env:DATABASE_URL = Read-Host 'Development PostgreSQL URL' -MaskInput
$env:OCR_TESSDATA_PATH = (Resolve-Path runtime_assets).Path
Set-Location backend
& $py -m alembic upgrade head
& $py -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In a second terminal at the repository root, run `npm --prefix frontend run dev` and open [the local workspace](http://localhost:5173). The default API proxy points to port 8000. Use `DOCVERTEX_API_ORIGIN` if you change that port. For independent hosting details, use the [Vercel entry point](api/index.py) and [deployment configuration](vercel.json). Keep credentials, tokens and PDFs outside Git.

## Verification and release

[Production](https://docvertex-ai.vercel.app) and the [legacy hostname](https://askmydocs-production.vercel.app) serve Phase 7 commit [`afa20fb`](https://github.com/HariNaik-bit/DocVertex-AI/commit/afa20fbe5667f350645476b8d2a7a387a93fceae) at deployment `dpl_FP8ARzd3FbCkCPpef8rEEDX9rCuK`. The database is at revision `0008`. [Final Linux CI](https://github.com/HariNaik-bit/DocVertex-AI/actions/runs/50982689678) passed for this exact commit. Local verification passed 237 backend tests, 36 frontend tests and 24 browser checks. Live verification passed 59 protected Preview checks and 63 production checks, including native OCR, semantic search, saved chat history and citations.

For verification on your own disposable database, set `DOCVERTEX_TEST_DATABASE_URL` and `DOCVERTEX_DISPOSABLE_TEST=1`, then run `python -m pytest tests --ignore=tests/production` followed by `python -m pytest tests/production` from `backend`. Use the pinned runtime assets from CI. Run `npm --prefix frontend test` and `npm --prefix frontend run build` from the root.

On a **local synthetic** dataset of 2,000 conversations, paginated recent history returned 20 rows in 39.82 ms median. The unpaginated response took 83.65 ms and returned 1,000 rows. See the [release report](docs/phase-7-release.md) for hosted measurements, billing evidence and rollback.

## Known limitations

- The demo is for nonsensitive documents you have permission to use. If you opt in to Gemini, relevant screened excerpts and questions may be sent to Google under its [Gemini API terms](https://ai.google.dev/gemini-api/terms). Screening is heuristic, and answers and citations should be checked against the source.
- English OCR quality depends on scan quality. Highlighting depends on reliable text coordinates. Cold starts and OCR can add latency.
- Upload, storage and application quotas bound free-tier use. Production Gemini is capped at two calls per minute and ten per day. Protected Preview has its own isolated quota ledger. When Gemini is unavailable, use cited private search.


Phase 7 is the final project scope. Phases 8 through 14 were canceled.

[Resume description](docs/resume-project.md) · [Interview explanation](docs/interview-preparation.md)

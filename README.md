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

## Features

The **Privacy & usage** notice and workspace footer open the full policy. Registration, PDF upload and Gemini opt-in show their disclosures directly where consent is requested.

- Invitation-only registration, rotating sessions, and account-scoped documents and conversations.
- Multiple private PDF uploads with duplicate detection, text extraction and English OCR for scanned pages.
- Semantic search with page citations and an interactive PDF reader. Switch between retrieved pages and the full document, zoom, or expand the reader. The viewer highlights excerpts when reliable text coordinates are available.
- Optional streamed Gemini answers with citations, conversation history and Markdown, PDF and plain-text exports. Eligibility, consent, outbound screening and the shared quota determine whether Gemini can run. Private search remains available as a fallback.

## Architecture

```mermaid
flowchart LR
    Browser["React / Vite browser workspace"] --> API["FastAPI on Vercel Python Functions"]
    Browser -->|"Scoped signed PDF upload"| Storage["Private Supabase Storage"]
    API -->|"Verify, read and render PDFs"| Storage
    API -->|"Accounts, sessions, vectors and quotas"| DB["Neon PostgreSQL"]
    API --> Retrieval["PyMuPDF and Tesseract OCR / ONNX MiniLM / native FAISS"]
    API -->|"Consent, screening and quota required"| Gemini["Gemini API"]
```

The browser and API share one HTTPS origin. PDFs are stored separately from account and conversation data. PostgreSQL holds the vectors used to rebuild FAISS after a cold start. The hosted application uses Vercel Hobby, Neon Free, Supabase Free and the Gemini API Free tier.

## Setup and verification

1. Install Python 3.12, Node.js 22 and npm. Use a disposable PostgreSQL 18 database for integration tests. Never use live credentials in the test environment.
2. From the repository root, run `python -m pip install -r requirements.txt pytest==9.2.0`. For native OCR and semantic retrieval, follow the public asset download step in the [Linux workflow](.github/workflows/final-release.yml). It calls `scripts/prepare_function_assets.py` to validate the pinned MiniLM graph, tokenizer and English OCR data.
3. Run `npm --prefix frontend ci`, `npm --prefix frontend test` and `npm --prefix frontend run build`. For the hosted build, set `VITE_DIRECT_SUPABASE_UPLOADS=1` before running the build. See [Vercel configuration](vercel.json) for the exact build command.
4. For the disposable backend integration test, set `ASKMYDOCS_TEST_DATABASE_URL` to the disposable database and `ASKMYDOCS_DISPOSABLE_TEST=1`. Run the backend command from the [Linux workflow](.github/workflows/final-release.yml). It uses synthetic PDFs and isolates the Storage and Gemini provider calls.
5. For a separate hosted instance, use the [Vercel FastAPI entry point](api/index.py), the [deployment configuration](vercel.json), and fresh credentials stored in the target environment. Use a private bucket, a scoped PostgreSQL role with strict TLS and a disposable schema for rehearsals. Apply Alembic only to your own database after reviewing the migration history. Keep credentials, invite tokens and PDFs out of Git.

[Release CI](https://github.com/HariNaik-bit/DocVertex-AI/actions/runs/50666319578) passed 214 Linux backend tests, 31 frontend tests and the production build. The native integration suite used disposable PostgreSQL and verified OCR, embeddings, FAISS and vector recovery.

## Release verification

The [live DocVertex AI demo](https://docvertex-ai.vercel.app) serves the approved [domain release](https://github.com/HariNaik-bit/DocVertex-AI/commit/1fb71cd1b490aea44b711a0e3b7719b02f0f394f). The [legacy URL](https://askmydocs-production.vercel.app) also serves it directly. Existing users can sign in on the new domain with the same account. Their browser session stays scoped to the domain on which they signed in. [Domain migration and rollback](docs/identity-migration.md). The live synthetic smoke covered invitations, session refresh, user isolation, private PDF storage, OCR, semantic search, page citations, PDF reading, conversation history, and all three export formats. One consented Gemini request streamed the expected fact and citation. The 18 live public-screen browser checks covered desktop, tablet and mobile in both themes.

The Production deployment is built from a checksum-verified bundle that includes the pinned MiniLM and OCR assets. Git updates to main leave that deployment in place. [Release and rollback record](docs/docvertex-release.md)

## Known limitations

- The demo is for nonsensitive documents you have permission to use. If you opt in to Gemini, relevant screened excerpts and questions may be sent to Google under its [Gemini API terms](https://ai.google.dev/gemini-api/terms). Screening is heuristic, and answers and citations should be checked against the source.
- English OCR quality depends on scan quality. Highlighting depends on reliable text coordinates. Cold starts and OCR can add latency.
- Upload, storage and application quotas bound free-tier use. Gemini is capped at two calls per minute and ten per day across environments. When Gemini is unavailable, use cited private search.


Historical phase notes and design documents are retained in the repository. Use this README and the Vercel configuration for the current release.

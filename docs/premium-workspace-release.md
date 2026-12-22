# Premium workspace release

[DocVertex AI production](https://docvertex-ai.vercel.app) and the [legacy hostname](https://askmydocs-production.vercel.app) serve commit [f93cfe1](https://github.com/HariNaik-bit/DocVertex-AI/commit/f93cfe1cc36b4313c09cb8e612c1e1e7fd986c19) at deployment `dpl_75KQ5B98uQzPQFFP9yUsBRQQrVm2`. PostgreSQL remains on revision `0008`.

## Workspace

The navigation and conversation history, Knowledge Base and DocVertex Assistant have dedicated desktop panels. The resizable Evidence pane takes the Knowledge Base column when opened. On tablet and mobile, Docs and Chats open as drawers and the PDF reader can open full screen. The composer remains visible below the scrollable transcript.

The Knowledge Base uses the existing upload progress and indexing data. PDFs support preview and deletion. Conversation rename remains available. The application has no PDF rename endpoint.

## Screenshots

These screenshots show synthetic data. The previous workspace was captured locally. The redesigned workspace was photographed on Production using a temporary synthetic account.

| Viewport | Before | After |
| --- | --- | --- |
| Desktop | [Before](screenshots/premium-workspace/before-desktop.jpg) | [After](screenshots/premium-workspace/after-desktop.jpg) |
| Tablet | [Before](screenshots/premium-workspace/before-tablet.jpg) | [After](screenshots/premium-workspace/after-tablet.jpg) |
| Mobile | [Before](screenshots/premium-workspace/before-mobile.jpg) | [After](screenshots/premium-workspace/after-mobile.jpg) |

## Verification

- [Exact Linux CI](https://github.com/HariNaik-bit/DocVertex-AI/actions/runs/51048863407) passed the backend regressions, native ONNX MiniLM, FAISS and OCR checks, all 36 frontend tests, and the production build.
- The local browser matrix completed 18 desktop, tablet and mobile checks across both themes with no automated accessibility violations or horizontal overflow. It exercised keyboard resizing, the drawers, chat search, document selection, native PDF upload and indexing, cited private streaming, zoom, page navigation and a Markdown download.
- The isolated protected Preview passed 59 hosted checks. Anonymous readiness remained protected and authenticated readiness returned HTTP 200. Preview used real OCR and retrieval for a synthetic PDF and a seeded chat citing the returned evidence.
- Production passed 62 hosted checks. Private signed upload, OCR, MiniLM and FAISS retrieval, verified streaming citations, account isolation, chat history, browser evidence and exports passed. The release smoke used no Gemini calls. Only run-owned test records were created and removed. Temporary upload staging follows the existing expiry policy.

## Bundle comparison

Gzip sizes use the same compression method for the previous and new production builds.

| Bundle | Before | After | Change |
| --- | ---: | ---: | ---: |
| App JavaScript | 84.00 kB | 84.17 kB | +0.18 kB |
| Workspace JavaScript | 68.07 kB | 68.65 kB | +0.58 kB |
| Workspace CSS | 0.00 kB | 2.60 kB | +2.60 kB |
| Global CSS | 12.90 kB | 12.90 kB | +0.00 kB |

## Operating limits and rollback

The existing Vercel Hobby and Neon Free setup was reused, with no trial or paid settings enabled. The release reused the same private PDF bucket and app quota controls. Provider invoice totals were unavailable. [Vercel Hobby](https://vercel.com/docs/plans/hobby) and [Neon Free](https://neon.com/docs/introduction/plans) describe the plan allowances.

If a rollback is necessary, promote `dpl_FP8ARzd3FbCkCPpef8rEEDX9rCuK` and verify `/health` and `/ready` on both production hosts. Keep the existing `0008` revision.

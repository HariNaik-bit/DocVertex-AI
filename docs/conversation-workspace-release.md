# Conversation workspace release

[Production](https://docvertex-ai.vercel.app) and the [legacy hostname](https://askmydocs-production.vercel.app) serve [708d0a9](https://github.com/HariNaik-bit/DocVertex-AI/commit/708d0a971f74f75d40ca11653a634b286532543a) at deployment `dpl_CNnZ9hEry2zCQo9A4HvgGNbm8Vj9`. PostgreSQL remained at revision `0008`.

## Changes

- Standard sign-in opens New Chat. Direct links open their protected destination after sign-in. One sidebar provides history and quick access to Documents, with Dashboard, Evaluation and Settings in the account menu.
- New Chat centers the composer. Saved conversations keep the composer below the transcript. Attachments and PDF evidence open on demand, and small screens use modal navigation and document drawers.
- System, light and dark preferences persist. Landing, sign-in, registration, dashboard, documents, evaluation, settings, errors and dialogs share the neutral design system.
- The frontend keeps PDF eligibility declarations and the complete Gemini disclosure. The Gemini checkbox starts unchecked and still applies per request. PDF uploads remain limited to 10 MiB. Document preview and deletion use their existing APIs.

## Screenshots

The gallery uses synthetic accounts, documents and conversations.

| Screen | Before | After |
| --- | --- | --- |
| Landing | [Before](screenshots/conversation-workspace/before-landing-desktop-light.jpg) | [After](screenshots/conversation-workspace/after-landing-desktop-light.jpg) |
| Conversation | [Before](screenshots/conversation-workspace/before-conversation-desktop-light.jpg) | [After](screenshots/conversation-workspace/after-conversation-desktop-light.jpg) |
| Dashboard | [Before](screenshots/conversation-workspace/before-dashboard-desktop-light.jpg) | [After](screenshots/conversation-workspace/after-dashboard-desktop-light.jpg) |
| Documents | [Before](screenshots/conversation-workspace/before-documents-desktop-light.jpg) | [After](screenshots/conversation-workspace/after-documents-desktop-light.jpg) |

| Screen | Desktop light | Desktop dark | Mobile light | Mobile dark |
| --- | --- | --- | --- | --- |
| Landing | [Desktop light](screenshots/conversation-workspace/after-landing-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/after-landing-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/after-landing-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/after-landing-mobile-dark.jpg) |
| Sign in | [Desktop light](screenshots/conversation-workspace/after-login-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/after-login-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/after-login-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/after-login-mobile-dark.jpg) |
| Registration | [Desktop light](screenshots/conversation-workspace/after-registration-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/after-registration-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/after-registration-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/after-registration-mobile-dark.jpg) |
| New Chat | [Desktop light](screenshots/conversation-workspace/after-new-chat-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/after-new-chat-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/after-new-chat-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/after-new-chat-mobile-dark.jpg) |
| Saved conversation | [Desktop light](screenshots/conversation-workspace/after-conversation-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/after-conversation-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/after-conversation-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/after-conversation-mobile-dark.jpg) |
| Dashboard | [Desktop light](screenshots/conversation-workspace/after-dashboard-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/after-dashboard-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/after-dashboard-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/after-dashboard-mobile-dark.jpg) |
| Documents | [Desktop light](screenshots/conversation-workspace/after-documents-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/after-documents-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/after-documents-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/after-documents-mobile-dark.jpg) |
| Settings | [Desktop light](screenshots/conversation-workspace/after-settings-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/after-settings-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/after-settings-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/after-settings-mobile-dark.jpg) |
| Evaluation | [Desktop light](screenshots/conversation-workspace/after-evaluation-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/after-evaluation-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/after-evaluation-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/after-evaluation-mobile-dark.jpg) |
| Sidebar | [Desktop light](screenshots/conversation-workspace/sidebar-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/sidebar-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/sidebar-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/sidebar-mobile-dark.jpg) |
| Attachment drawer | [Desktop light](screenshots/conversation-workspace/attachments-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/attachments-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/attachments-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/attachments-mobile-dark.jpg) |
| PDF evidence | [Desktop light](screenshots/conversation-workspace/evidence-desktop-light.jpg) | [Desktop dark](screenshots/conversation-workspace/evidence-desktop-dark.jpg) | [Mobile light](screenshots/conversation-workspace/evidence-mobile-light.jpg) | [Mobile dark](screenshots/conversation-workspace/evidence-mobile-dark.jpg) |

## Verification

- [Exact Linux CI](https://github.com/HariNaik-bit/DocVertex-AI/actions/runs/51054710750) passed the backend regressions, native MiniLM, FAISS, OCR and PostgreSQL checks, the 37 frontend tests, and the production build.
- The local matrix passed 50 checks with no automated accessibility violations, page errors or horizontal overflow. The matrix includes desktop and mobile in both themes, tablet layout, and a simulated short viewport with the composer focused.
- Protected Preview passed 59 hosted checks. Authenticated readiness returned HTTP 200 and signed-out access remained protected. Production passed 62 hosted checks covering authentication, private storage, OCR, retrieval, streaming, citations, reader, history, exports and quota-safe consent.
- Production upload, OCR and indexing took 9.83 seconds for the synthetic scanned fixture. The private answer and citations streamed in 1.55 seconds. The previous synthetic smoke measured 11.09 seconds and 1.55 seconds for those steps. These are individual runs. The smoke tests made no Gemini requests and removed their canonical test records. Signed-upload staging retains the existing timed cleanup.

## Gzipped bundles

| Bundle | Previous | Current | Change |
| --- | ---: | ---: | ---: |
| Entry JavaScript | 84.17 kB | 83.04 kB | -1.14 kB |
| Workspace JavaScript | 68.65 kB | 69.13 kB | +0.48 kB |
| Entry CSS | 12.90 kB | 14.30 kB | +1.40 kB |
| Lazy workspace CSS | 2.60 kB | 0.00 kB | -2.60 kB |

## Budget and rollback

The release reused the existing Vercel Hobby, Neon Free and private storage resources. No trials, paid settings or additional AI usage were introduced. Provider invoice totals were unavailable. [Vercel Hobby limits](https://vercel.com/docs/plans/hobby) and [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

The previous application deployment `dpl_75KQ5B98uQzPQFFP9yUsBRQQrVm2` remains the rollback target. Promote it if required and verify both hostnames with `/health` and `/ready`. Keep revision `0008`.

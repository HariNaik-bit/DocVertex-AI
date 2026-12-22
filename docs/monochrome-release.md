# Monochrome workspace and private retrieval release

[Production](https://docvertex-ai.vercel.app) and the [legacy hostname](https://askmydocs-production.vercel.app) serve [4ddf875](https://github.com/HariNaik-bit/DocVertex-AI/commit/4ddf875424f558c48bc19bcc305ee8b91dd1e4a1) at deployment `dpl_J15tH28GVSzmTVTpQekfM22vALKA`. PostgreSQL remained at revision `0008`.

## Changes

- The neutral design covers the landing page, authentication, dashboard, documents, evaluation, settings and the chat workspace. System, light and dark preferences continue to persist.
- The sidebar keeps history, pins, conversation actions and the profile menu. Documents and archived conversations open from secondary controls. The composer has a plus button, attachment chips and one natural-language input.
- View PDF opens the reader on request. Citations open the verified page. Change PDFs within the reader, resize the desktop panel, or expand the viewer. New Chat resets the previous evidence selection.
- Private retrieval uses the existing adaptive path for catalogs and follow-up questions. Eligible hosted generation still requires explicit consent, outbound screening and reservation under the Gemini quota.

## Retrieval verification

| Synthetic check | Previous private path | Current private path |
| --- | --- | --- |
| Complete 17-project catalog | 4 citations | 17 entries and citations, with pages 1 and 2 verified |
| Follow-up asking how P4 works | No citation | P4 passage on page 1 |
| Unknown identifier P18 | Insufficient evidence | Insufficient evidence |

The existing 20-case holdout was evaluated before and after using pinned MiniLM and mocked Gemini. Expected facts, citation matches and abstention results were unchanged. A second set of 10 private-retrieval checks passed, including OCR, a follow-up, both conflicting document excerpts, and three unsupported questions. A focused mock regression verifies that swapping numeric values between two named sources is rejected.

These fixture results do not measure live Gemini accuracy or guarantee correct answers on arbitrary documents. The small-phone keyboard check used a resized Chromium viewport.

## Screenshots

The gallery uses synthetic accounts, documents and conversations.

| Screen | Before | After |
| --- | --- | --- |
| Landing | [Before](screenshots/monochrome/before-landing-desktop-light.jpg) | [After](screenshots/monochrome/after-landing-desktop-light.jpg) |
| Conversation | [Before](screenshots/monochrome/before-conversation-desktop-light.jpg) | [After](screenshots/monochrome/after-conversation-desktop-light.jpg) |
| Dashboard | [Before](screenshots/monochrome/before-dashboard-desktop-light.jpg) | [After](screenshots/monochrome/after-dashboard-desktop-light.jpg) |
| Documents | [Before](screenshots/monochrome/before-documents-desktop-light.jpg) | [After](screenshots/monochrome/after-documents-desktop-light.jpg) |

| Screen | Desktop light | Desktop dark | Mobile light | Mobile dark |
| --- | --- | --- | --- | --- |
| Landing | [Desktop light](screenshots/monochrome/after-landing-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/after-landing-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/after-landing-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/after-landing-mobile-dark.jpg) |
| Sign in | [Desktop light](screenshots/monochrome/after-login-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/after-login-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/after-login-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/after-login-mobile-dark.jpg) |
| Registration | [Desktop light](screenshots/monochrome/after-registration-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/after-registration-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/after-registration-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/after-registration-mobile-dark.jpg) |
| New Chat | [Desktop light](screenshots/monochrome/after-new-chat-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/after-new-chat-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/after-new-chat-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/after-new-chat-mobile-dark.jpg) |
| Saved conversation | [Desktop light](screenshots/monochrome/after-conversation-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/after-conversation-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/after-conversation-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/after-conversation-mobile-dark.jpg) |
| Dashboard | [Desktop light](screenshots/monochrome/after-dashboard-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/after-dashboard-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/after-dashboard-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/after-dashboard-mobile-dark.jpg) |
| Documents | [Desktop light](screenshots/monochrome/after-documents-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/after-documents-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/after-documents-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/after-documents-mobile-dark.jpg) |
| Settings | [Desktop light](screenshots/monochrome/after-settings-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/after-settings-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/after-settings-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/after-settings-mobile-dark.jpg) |
| Evaluation | [Desktop light](screenshots/monochrome/after-evaluation-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/after-evaluation-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/after-evaluation-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/after-evaluation-mobile-dark.jpg) |
| Sidebar | [Desktop light](screenshots/monochrome/sidebar-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/sidebar-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/sidebar-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/sidebar-mobile-dark.jpg) |
| Attachment drawer | [Desktop light](screenshots/monochrome/attachments-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/attachments-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/attachments-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/attachments-mobile-dark.jpg) |
| PDF evidence | [Desktop light](screenshots/monochrome/evidence-desktop-light.jpg) | [Desktop dark](screenshots/monochrome/evidence-desktop-dark.jpg) | [Mobile light](screenshots/monochrome/evidence-mobile-light.jpg) | [Mobile dark](screenshots/monochrome/evidence-mobile-dark.jpg) |

## Verification

- [Exact Linux CI](https://github.com/HariNaik-bit/DocVertex-AI/actions/runs/51061296075) passed the backend regressions, native MiniLM, FAISS, OCR and PostgreSQL checks, the 38 frontend tests, and the production build.
- The local matrix passed 54 checks with no automated accessibility violations, page errors or horizontal overflow. The matrix includes desktop and mobile in both themes, tablet layout, and a simulated short viewport with the composer focused.
- Protected Preview passed 59 hosted checks, including a real private response with a citation. Authenticated readiness returned HTTP 200 and signed-out access remained protected. Production passed 62 hosted checks covering authentication, private storage, OCR, retrieval, streaming, citations, reader, history, exports and quota-safe consent.
- Production upload, OCR and indexing took 9.73 seconds for the synthetic scanned fixture. The private answer and citations streamed in 1.52 seconds. The previous synthetic smoke measured 9.83 seconds and 1.55 seconds for those steps. These are individual runs. The smoke tests made no Gemini requests and removed their canonical test records. Signed-upload staging retains the existing timed cleanup.

## Gzipped bundles

| Bundle | Previous | Current | Change |
| --- | ---: | ---: | ---: |
| Entry JavaScript | 83.04 kB | 83.11 kB | +0.07 kB |
| Workspace JavaScript | 69.13 kB | 68.15 kB | -0.98 kB |
| Entry CSS | 14.30 kB | 14.22 kB | -0.08 kB |
| Lazy workspace CSS | 0.00 kB | 0.00 kB | +0.00 kB |

## Budget and rollback

The release reused the existing Vercel Hobby, Neon Free and private storage resources. No trials, paid settings or additional AI usage were introduced. Provider invoice totals were unavailable. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions). [Vercel Hobby limits](https://vercel.com/docs/plans/hobby) and [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

The previous application deployment `dpl_CNnZ9hEry2zCQo9A4HvgGNbm8Vj9` remains the rollback target. Promote it if required and verify both hostnames with `/health` and `/ready`. Keep revision `0008`.

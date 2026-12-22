# DocVertex AI progress

## PDF summaries and answer quality

- Deployed `c47c6da` at `dpl_J4dkZaienLLL7dFWquc7gYP7GGmt` on both production hostnames.
- Fixed the discretionary-hyphen screening false positive and added extractive summaries, scoped comparisons, inline page navigation and expandable evidence.
- Verified exact Linux CI, 39 frontend tests, 64 protected Preview checks and 65 production checks. Reused schema `0008` and retained `dpl_J15tH28GVSzmTVTpQekfM22vALKA` for rollback.
- Published [PDF summary release notes](docs/pdf-summary-release.md) with measurements and limitations.


## Monochrome workspace and private retrieval release

- Released `4ddf875` at deployment `dpl_J15tH28GVSzmTVTpQekfM22vALKA`. Both production hostnames passed health, readiness and signed-out protection checks. Database revision remains `0008`.
- Verified exact Linux CI, 38 frontend tests, 54 responsive browser checks, 59 protected Preview checks and 62 Production checks. Production smoke used zero Gemini calls.
- Published the [release report and screenshot gallery](docs/monochrome-release.md). The previous deployment `dpl_CNnZ9hEry2zCQo9A4HvgGNbm8Vj9` remains the rollback target.


## Conversation workspace production release

- Released `708d0a9` at deployment `dpl_CNnZ9hEry2zCQo9A4HvgGNbm8Vj9`. Both production hostnames passed health, readiness and signed-out protection checks. Database revision remains `0008`.
- Verified exact Linux CI, 37 frontend tests, 50 responsive browser checks, 59 protected Preview checks and 62 Production checks. Production smoke used zero Gemini calls.
- Published the [release report and screenshot gallery](docs/conversation-workspace-release.md). The previous deployment `dpl_75KQ5B98uQzPQFFP9yUsBRQQrVm2` remains the rollback target.


## Premium workspace production update

- Released `f93cfe1` at deployment `dpl_75KQ5B98uQzPQFFP9yUsBRQQrVm2`. Both public hostnames passed health, readiness and signed-out protection checks. Database revision remains `0008`.
- Passed exact Linux CI, the production build, all 36 frontend tests, 18 local responsive and accessibility checks, 59 protected Preview checks, and 62 Production checks.
- Published the [release report and before-and-after screenshots](docs/premium-workspace-release.md). The previous deployment `dpl_FP8ARzd3FbCkCPpef8rEEDX9rCuK` is the UI rollback target.


## Final production release

- Published Phase 7 from `afa20fb` at [docvertex-ai.vercel.app](https://docvertex-ai.vercel.app) on `dpl_FP8ARzd3FbCkCPpef8rEEDX9rCuK`. Both production hostnames remain active. PostgreSQL is at `0008`. The shared quota ledger remains at `0006`.
- Exact final Linux CI passed. Verified 59 protected Preview checks and 63 production checks, including synthetic OCR, citation navigation and account isolation. All 15 public table counts and integrity digests matched across migration.
- Archived the release and recovery evidence in the [final report](docs/phase-7-release.md). Phase 7 is the final scope. Phases 8 through 14 are canceled.


## Production domain cutover

- Published the approved schema-`0007` release `1fb71cd` at [docvertex-ai.vercel.app](https://docvertex-ai.vercel.app). Both the new primary and [legacy alias](https://askmydocs-production.vercel.app) serve deployment `dpl_9xYfMmHnzR6THXD9u3QhbsgUWaBt` directly. Existing browser sessions remain scoped to the hostname.
- Verified 56 live synthetic checks and 24 browser screen checks across desktop and mobile in both themes. Authentication, secure refresh, private PDF access, OCR, MiniLM and FAISS search, a consented Gemini response with a page-level citation, history, and all three exports passed. The test-only accounts, documents and conversations were removed. Signed staging objects retain their normal timed cleanup protection.
- The protected Preview was ready after authenticated verification and continued to require sign-in. Its isolated schema remains `0006`. Production remains on `0007`. [Domain cutover and rollback](docs/identity-migration.md)
- Vercel remains on Hobby. Neon already uses the new display name. Supabase and Gemini display names remain pending authenticated ownership checks. Phase 7 stays at `18d85ca` and requires separate approval including migration `0008`.

## Phase 7 local workspace

- Built the advanced chat workspace on `codex/docvertex-ai-2-phase-7` with searchable, pinned, recent and archived chats, responsive navigation, a growing composer, verified answer streaming, and the existing private PDF reader and evidence flow.
- Verified the additive `0008` migration and downgrade on disposable PostgreSQL. Local verification passed 226 backend tests, 36 frontend tests, the production build, and 24 browser checks. Synthetic measurements show smaller history responses and indexed message search. [Implementation and verification report](docs/phase-7-workspace.md)
- Production and main remain unchanged. The published GitHub Linux run continues to identify the existing release. Phase 8 and any hosted Phase 7 rollout require separate approval.

## DocVertex AI production release

- Published approved release `2611e09` at Vercel deployment `dpl_C2ZVJoNrKK1jKjPNNP9i1mtVUqpH`. Public health and readiness returned HTTP 200. Signed-out requests to private APIs returned HTTP 401. The previous deployment `dpl_5suoYQBZDrsKJPWyjHRrToSyEnwJ` remains the rollback target.
- Protected Preview initially returned HTTP 503. Its diagnostic deployment showed Neon rejecting the Preview password. The CA bundle and Supabase private-bucket checks passed. Updated only the existing Preview credential and redeployed the exact release. Authenticated readiness returned HTTP 200, and anonymous requests still redirect to Vercel sign-in.
- Linux CI passed 214 backend tests, 31 frontend tests and the production build. The live synthetic workflow passed 24 checks, including native OCR, MiniLM and FAISS retrieval, isolated accounts, a correct Gemini citation, and branded Markdown, text and PDF exports. Removed the synthetic application records. The existing staging expiry handles the signed-upload cleanup.
- The 18 live public-screen browser checks passed across three viewport sizes and both themes. No paid services, operational database migrations, or changes to real customer records were introduced. Phase 7 remains pending review of the 2.0 audit. [Release verification](docs/docvertex-release.md)

## Local DocVertex AI rebrand

- Updated the verified redesign with DocVertex AI, the official tagline and slogan, a document-and-vertices mark in light and dark variants, a favicon, and Open Graph metadata. The new Markdown, text, and PDF exports include the product name in their headings and filenames.
- All 31 frontend regressions, the production build, and the backend export regression passed. The 72 local Chrome checks across desktop, tablet, and mobile in both themes found zero automated accessibility issues, horizontal overflow, or outdated visible branding.
- Exact-name public product and GitHub searches found no matching product or repository. The .com registry returned a registration for the matching domain. The .in registry returned no record, and the .ai and .io lookups were inconclusive. [Verisign .com record](https://rdap.verisign.com/com/v1/domain/docvertex.com)
- Google’s registered VERTEX AI mark is a potential naming conflict in related software. No exact DocVertex mark surfaced in the indexed results reviewed. This was a preliminary check. The local release candidate awaits approval before public rollout. [US registration notice](https://uspto.report/TM/90718213/ERO20250107101352/) · [Google Cloud RAG documentation](https://docs.cloud.google.com/vertex-ai/docs/release-notes?hl=en)

## Earlier local branding checkpoint

- Applied the earlier candidate name, tagline, connected-document SVG mark, favicon and social card to the verified redesign. The API documentation title and new Markdown, text and PDF exports use the new branding. Existing GitHub and production addresses, authentication identifiers, stored data and integrations remain in service.
- The production frontend build and all 31 frontend tests passed. A backend export regression verified branded headings and filenames across all three formats while preserving citations and escaping. The 72 Chrome checks covered 12 screens and states on desktop, tablet and mobile in both themes, with zero automated accessibility findings, horizontal overflow or legacy names in rendered application text.
- The local browser preview used synthetic documents and simulated service responses. The public rollout awaits approval.
- The earlier candidate had overlapping uses in document software and healthcare, including a published UK application covering AI and document software. [Document product](https://docnexus.com/en-US) · [UK IPO journal entry](https://www.ipo.gov.uk/tm/t-tmj/tm-journals/2026-039/UK00004442820.html) · [Healthcare product](https://www.docnexus.ai/)

## 2026-12-15 · Futuristic AI Document Workspace

- Released frontend [e6cc287](https://github.com/HariNaik-bit/DocVertex-AI/commit/e6cc287358dd3a1dd94a3a91c21591dc798cb54d) from the verified 1f3ecef baseline to [production demo](https://askmydocs-production.vercel.app). Only six frontend source files changed in the deployment manifest. The existing backend, pinned runtime assets and free-tier configuration were unchanged.
- All 27 frontend tests passed across 11 files. The Production build used VITE_DIRECT_SUPABASE_UPLOADS=1. The deployed JS and CSS filenames matched that build.
- Verified the landing page, login, registration, dashboard, documents, chat, settings and PDF reader at 1440 and 390 pixels in both themes. The 32 browser checks used the live site and real release policy. Private views used synthetic responses in the browser. Reader checks covered resizing on desktop and both page navigation modes.
- Health and readiness returned HTTP 200. The restricted release policy was active. Signed-out access to the dashboard, documents, conversations and profile APIs returned HTTP 401. The signed-out dashboard route showed sign-in. No live account, upload or Gemini generation was used.

- Phase 1 verified. Inspected the workspace, set up a workspace-local Python 3.12.10 virtual environment, installed dependencies, and built the FastAPI and React foundations. The backend health/OpenAPI smoke test passed. The frontend smoke test and Vite production build passed.
- Phase 2 implemented and locally verified. Batch PDF intake, real MiniLM embeddings, FAISS retrieval, evidence validation, page previews and the chat workspace work through their normal entry points. The backend passed 16 tests with 94% statement coverage, and the frontend passed 4 tests and built successfully.
- Phase 2 live verification passed with `gemini-3.5-flash-lite` after upstream errors with `gemini-3.8-flash`. Three synthetic answers and their exact PDF, page, and quote references were verified. The unrelated question returned the exact fallback.
- Upload diagnosis measured a cold model start of about 37 seconds. The original 87-page PDF had finished indexing. The library now displays real transfer progress and server processing stages. Backend regression results were 24 passed with 94% statement coverage. Frontend results were 5 passed and a successful production build.
- The live backend was kept running to preserve the existing in-memory PDF. The new backend code and model settings take effect when it is restarted.
- Phase 3 implemented and verified on PostgreSQL 17.12. Alembic migrated the development and isolated test databases. Registration, session rotation, logout, profile management and two-user data isolation passed integration checks.
- The private dashboard and workspace use persistent PDFs, per-user FAISS shards, saved conversations, and semantic search. The live synthetic smoke test passed after a full test-backend restart using Gemini Flash-Lite. The Phase 3 app runs separately from Phase 2 on ports 5174 and 8001.
- Final acceptance passed 31 backend tests with 94% statement coverage, 9 frontend tests, and the production frontend build. The PostgreSQL tests covered concurrent writes, index recovery and deletion without losing historical citations.
- A Phase 3 RAG follow-up fixed incomplete catalog answers. The reported PDF's five retrieved passages previously contained one complete project definition. Structure-aware indexing and adaptive catalog retrieval now return all 17 verified names and codes with citations on pages 1 and 2. Migration `0002` upgrades older indexes from their original PDFs on the next search or question.
- Phase 4 recovery. The interrupted run left the implementation uncommitted and stopped before documenting and committing it. Recovered logs showed 54 backend tests passing at 90% coverage, embedded Tesseract reading a mixed PDF, and one live Gemini call each for synthetic summary and comparison. Both live responses cited both documents and received a partial assessment.
- Recovery work restored the documentation, tightened request replay, preserved advanced controls when regenerating saved answers, and escaped HTML in Markdown exports. The full acceptance rerun follows, then the existing services will be brought up on ports 8001 and 5174. The three earlier signup edits are excluded from Phase 4 commits.
- Frontend milestone verified. All 12 tests and the production build passed. The Phase 4 API and frontend proxy respond on ports 8001 and 5174. An unauthenticated analytics request returns 401. Next, finish the PostgreSQL-backed acceptance run and record the final backend checkpoint.
- Phase 4 acceptance completed. The final backend run passed 56 tests at 90% statement coverage. The existing database is at Alembic revision `0003`, with no migration drift. Embedded Tesseract OCR, PostgreSQL ownership checks, stream replay and cancellation, saved summary controls, and private exports passed. Both catalog queries still return all 17 entries with page 1 and 2 citations.
- Phase 5 awaits approval. The next task is the documented evaluation dataset and benchmark. The native Windows Tesseract CLI remains unverified; the tested embedded engine is available locally.

- Phase 5 baseline recorded. PostgreSQL suite passed 56 tests at 90% statement coverage. The 50-case synthetic suite and reporting runner passed three evaluation tests. Phase 4 scored 45/50 with a mocked provider and 7/10 on a live synthetic holdout. Next, fix comparison assessment and focus follow-up retrieval, then replay the same cases.

- Phase 5 retrieval and evidence milestone. Targeted regression suites passed 15 tests. Paired live synthetic evaluation completed 10/10 inputs with eight Gemini calls and returned 6/10 strict fact matches versus 7/10 at baseline. The mocked suite stayed at 45/50, with mean retrieval 8.85 to 5.77 ms. The first full rerun passed 60 tests at 90% coverage and 168 local load requests without errors. Next, verify the final full suite and dashboard, and record the unresolved live accuracy gap.

- Phase 5 checkpoint verified locally. Backend 67 passed at 90%; frontend 13 passed and production build succeeded. PostgreSQL is at 0003 with no drift. The original PDF returned 17/17 names and page 1–2 citations for both catalog prompts; unknown and unrelated questions returned the exact fallback. Final isolated load run passed 168/168 requests. The dashboard and reports separate live, mocked and deterministic results. Live fact matching missed its target. Next, diagnose the repeatable list, summary and OCR answer failures on synthetic fixtures and re-run the fixed holdout. Phase 6 requires approval.

- Phase 5.1 baseline reproduced 67 backend tests at 90% and 13 frontend tests. Replayed Q12, Q24, Q30 and Q39 using four synthetic Gemini calls. Q12 and Q39 reproduced short-quote rejection, Q24 bypassed catalog detection, and Q30 passed unchanged. Frozen 20 new synthetic questions before running the optimized pipeline. Next, verify row and same-source citation repairs, resource use, and dependency audit remediation.

- Phase 5.1 accuracy milestone. Targeted tests passed 24. The 50-case mock score stayed 45/50. Paired live regression passed 10/10 with seven calls and 100% citation completeness. Fresh holdout passed 18/20 with 15 calls and 91.30% citation completeness. Dependency reruns reported zero findings and the Windows profile peaked at 600 MiB. Next, record the completed full test and private PDF runs, and verify the updated dashboard build.

- Phase 5.1 automated verification passed 72 backend tests at 90% statement coverage and 13 frontend tests with a production build. PostgreSQL is current at 0003. Final bounded load completed 168/168 requests. Separate local checks cover the private catalog and scoped evidence. Next, address residual source-marker verification and profile target hosting only after Phase 6 approval.

- Phase 5.1 checkpoint complete locally. Both private catalog prompts passed 17/17 with page 1–2 citations. The remaining private prompts passed the applicable local retrieval, summary-plan and exact fallback checks. Frontend and API listeners responded on 5174 and 8001. The fresh rubric and report remain frozen. Remaining work is broader evaluation, the regression citation correctness gap, and deployment-environment profiling. Phase 6 awaits approval.

- Phase 6 local readiness milestone. Source-marker, TLS settings, readiness, Secure cookie and CORS checks passed 6 tests. Both private catalog prompts passed 17/17 with original page distribution. The Windows baseline real-embedding test failed because Application Control blocks torch_python.dll. Final PostgreSQL suite and baseline frontend build were run separately. Next, checkpoint container and CI configuration, then wait for GitHub and hosting approval.

- Phase 6 container and CI milestone. Docker, isolated Compose, Vercel rewrite generation and GitHub Actions CI are prepared. YAML parsing and Vercel configuration generation passed. Native Docker is unavailable and WSL is not installed, so Linux image build, smoke run and resource profiling remain unverified. Next, approve a GitHub repository and push to run Linux CI, or install Docker and run the local rehearsal.

- Phase 6 local checkpoint. Final backend 77 passed, 1 skipped for Windows Application Control, and 90% coverage. Frontend 13 passed, build and local preview passed, audits reported zero findings. Landing screenshots, hosted options, release runbook, verification checklist and placement material are ready. Next decision is GitHub owner/visibility and push approval, plus hosting selection. Cloud resources, Linux runtime verification and release publication remain pending.

- Phase 6 publication checkpoint. Public HariNaik-bit/AskMyDocs created using the existing verified login, main pushed after credential and historical file scans, and GitHub Actions started. Windows Code Integrity events confirm VerifiedAndReputableDesktop blocked unsigned torch_python.dll. Next, finish Linux CI and check native Arm64 before requesting OCI deployment approval.

- Phase 6 GitHub checkpoint complete. Final verified run 46144377777 passed for 4ab6f2a. Linux backend 78 passed at 90.83%, frontend 13 passed with build, and both native amd64/arm64 containers passed scanned PDF OCR, FAISS search and restart persistence. Ready for a separately approved Oracle Always Free capacity and setup check. No cloud resources or billing changes.

- Phase 6 budget updated to INR 0. Verified official standing free allowances and documented OCI Always Free plus a candidate Tailscale Personal Funnel HTTPS endpoint. No cloud action was taken. Next, obtain approval for OCI free availability and the proposed HTTPS provider, separately from database creation and deployment.

- Oracle and Funnel preflight documented locally. Verified Mumbai and Hyderabad region identifiers, A1/volume allowance arithmetic, Oracle India card hold terms, the OCI capacity-report command and the existing Arm64 CI results. Synthetic Funnel rewrite generated locally. Live capacity and deployed proxy compatibility remain open. Next manual step is to open Oracle India signup or sign in to the existing Free Tier tenancy, then review the home-region choices without provisioning.

- Phase 6 Render recovery. Retrieved all three failed benchmark logs. Images built, but the shell stopped before emitting measurements or publishing artifacts. Corrected the benchmark locally and verified its nonzero-exit path in Git Bash. Prepared a mock-verified private Supabase PDF adapter without switching storage. Local acceptance: 79 backend passed, 1 skipped on Windows, 90% coverage, 13 frontend passed, production build passed, both catalog questions 17/17 with original citations. Existing Linux regression CI: 78 passed at 90.83%, both Docker smoke jobs passed. Next task requires explicit approval to push the repaired codex/render-memory branch and retrieve capped OCR and retrieval data. No deployment or cloud resources.

- Render cap benchmark complete. Only codex/render-memory was pushed after scans. Run 46165041237 compared three engines and 46165943572 recovered partial PyTorch quality. Under 512 MiB and 0.1 CPU all engines timed out on the 12-page scan, with zero OOM kills. FP32 and INT8 capped peaks were 314.94 and 273.83 MiB; capped PyTorch reached 512 MiB with one memory-limit event. Reference jobs all preserved OCR and hybrid quality; INT8 lowered one pure-semantic hit. No encoder or vector migration accepted. Next: obtain architecture approval before implementing the Linux/Tailscale fallback or proceeding with another hosting option.

- Card-free hosting preflight documented. Northflank could not be verified for the required free service shape and a durable app volume. The Windows PyTorch DLL remains unsigned. A signed, isolated FP32 ONNX MiniLM smoke ran with native FAISS and passed three synthetic top-hit checks. Existing-vector compatibility remains open. Release checks passed 5 with 1 skipped because an isolated PostgreSQL URL was unset. The synthetic Vercel rewrite and six Bash command blocks passed local validation. The WSL2 rehearsal uses the existing Linux container and isolated local PostgreSQL. It is pending approval to install WSL2/Ubuntu and Docker Engine. No hosting, billing, or vector changes.

- Cloud-only release preflight. Hostless and Northflank support Docker and provider HTTPS, while the applicable card-free web process size and ingress/egress limits remain open. Migration 0004 and opt-in private Supabase storage passed PostgreSQL integration and restart checks with a mocked Storage API. The app rebuilds FAISS from persisted vectors without a mount. Full backend 80 passed, 2 skipped, 89.59% statement coverage; frontend 13 passed and production build passed. The three-engine Linux benchmark is prepared and locally validated at `9d49246` on `codex/render-memory`. Next: obtain explicit approval to scan and push only that branch, then collect the 1 GiB and restrictive-profile data. Cloud services, live storage verification and deployment remain pending.

- Card-free cloud matrix completed on GitHub Actions run 46171218074 at `cc51c8d`. Only `codex/render-memory` was pushed, after a clean scan of 305 reachable Git blobs. All three encoders passed at 0.5 vCPU and 1 GiB, with 12/12 OCR pages, 65/70 mocked answer rubrics, and 88/88 expected citations. All three 256 MiB jobs were OOM-killed. At 0.2 vCPU and 512 MiB all scanned pages timed out, and PyTorch was also OOM-killed. All nine artifacts and six failed-job logs were saved. Keep PyTorch for the first deployment and validate FP32 as the lower-memory alternative. Next: verify Hostless eligibility for the passing card-free shape and traffic limits after approval. Northflank's larger Sandbox service remains unconfirmed. No provisioning, deployment, billing or experimental merge.

- Hostless production release prepared locally after the account owner confirmed 0.5 vCPU, 1 GiB RAM, 512 MiB storage, no card, and INR 0.00. Hostless support confirmed one app can use the entire free compute pool, 10 MiB PDF uploads and SSE should work, one-hour HTTPS ingress, and bandwidth currently unmetered for billing. Paid resources can accrue charges without a card and spending limit zero disables the cap. The manifest pins one instance with no extra resources. PyTorch and stored vectors remain the baseline. Upload and reindex share one OCR slot. Migration 0004 and private Supabase storage remain in the release. Migration 0005 adds a PostgreSQL-backed Gemini attempt budget. The isolated staged release excluding signup edits passed 83 backend tests with 2 opt-in skips and 89.83% coverage, 13 frontend tests, and the Vite production build. The local Vercel rewrite and valid 10 MiB synthetic OCR fixture passed validation. Next: approve the reviewed production commit push and GitHub container CI, then approve free provisioning and live acceptance separately.

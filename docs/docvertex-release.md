# DocVertex AI release checkpoint

## Production baseline

- GitHub main was verified at 9740da9e202feaa145c6da379b1f5bb54abf1484. The Vercel production project uses main as its production branch.
- The canonical hostname served the existing live site and pointed to Ready deployment dpl_5suoYQBZDrsKJPWyjHRrToSyEnwJ, built from e6cc287358dd3a1dd94a3a91c21591dc798cb54d. Its immutable hostname is askmydocs-production-j0gh5mqhi-harinaik2005-7047.vercel.app. This is the immediate rollback target.
- Live read-only requests returned 200 for the landing page, health, readiness and restricted release policy. Profile, dashboard, documents, conversations and analytics returned 401 without an application session.
- The Vercel account reports active Hobby with no trial. The release adds no services, resources, migrations or account settings. The existing provider configuration and rate limits stay in place.

## Candidate verification

- The full local frontend suite passed all 31 tests and the direct-upload build succeeded. The candidate ships the premium redesign, DocVertex AI branding and branded exports.
- The backend suites ran on a disposable loopback PostgreSQL database using checksum-verified Tesseract data and ONNX MiniLM assets. The general suite passed 146 tests including the synthetic load test. The Production integration suite passed 67 tests. The opt-in in-memory embedding regression also passed with the pinned ONNX runtime, for 214 passing backend tests.
- The native integration used real OCR, ONNX and FAISS and exercised invitation-based access, PDF tickets, storage ownership, vector recovery after restart, private retrieval, citation preview, conversation history and controlled Gemini responses. Supabase and Gemini responses were simulated.
- Chrome verified 72 combinations of screen, viewport and theme. The automated checks found no accessibility violations, horizontal overflow, or retired branding in rendered screens.
- The build scans Tailwind utility classes from frontend source so an isolated checkout produces the same style bundle as the normal workspace. The release bundle is assembled from reviewed runtime files and checksum-verified public model and OCR data. The deployment manifest excludes tests, synthetic login fixtures, local files and secrets.
- The prior [Linux CI run](https://github.com/HariNaik-bit/AskMyDocs/actions/runs/49567480508) passed for d24d9fa. The existing release workflow now runs the complete backend suites and frontend verification on a standard Ubuntu runner. It triggers on a push to codex/askmydocs-final-release. CI for this candidate awaits approval to push the release branch.

## Preview and production gates

1. Use the existing protected Python Functions preview project. The project is disconnected from Git with All Deployments authentication, Preview-only parameters and no automation bypass. The runtime requires the isolated preview schema and scoped private storage. Cloud tests use synthetic documents and avoid production accounts, documents, embeddings and histories.
2. Verify the immutable Preview deployment and anonymous protection. With an authorized Vercel session, verify readiness and the branded shell. Keep the canonical production alias on the rollback deployment throughout Preview testing.
3. After explicit approval to push, use the existing release branch for candidate Linux CI. Main is linked to Vercel Production. A main push belongs in the approved production rollout.
4. After the green candidate CI and explicit production approval, use the existing production project and approved immutable-deployment workflow. Confirm the exact source and rollback deployment before assigning the canonical alias. Verify health, readiness, invitation and privacy controls, protected API decisions, and a bounded synthetic functionality smoke when appropriate.
5. If a critical regression occurs after an approved rollout, reassign the canonical alias to the saved immutable deployment and repeat the health, readiness and protected-route checks. Leave databases and storage untouched.

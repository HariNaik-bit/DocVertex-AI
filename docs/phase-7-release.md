# DocVertex AI final release

[Production](https://docvertex-ai.vercel.app) and the [legacy alias](https://askmydocs-production.vercel.app) serve [`afa20fb`](https://github.com/HariNaik-bit/DocVertex-AI/commit/afa20fbe5667f350645476b8d2a7a387a93fceae) on deployment `dpl_FP8ARzd3FbCkCPpef8rEEDX9rCuK`. The application is fully cloud hosted and requires no local process.

## Verification

- [Exact Linux CI](https://github.com/HariNaik-bit/DocVertex-AI/actions/runs/50982689678), the production build, 237 local backend tests, 36 frontend tests and 24 local browser checks passed. Hosted suites passed 59 protected Preview checks and 63 production checks. Three hosted viewport sizes covered light and dark presentation and cited PDF navigation. The security audit found zero known advisories in the 80 pinned Python packages.
- Live synthetic checks covered rotating sessions, account isolation, signed PDF upload, native OCR, MiniLM and FAISS search, streaming with a page citation, chat history, pinning, archive and restore, pagination, and three export formats. The hosted smoke removed its test accounts and canonical records. Temporary signed uploads remain subject to their normal staging expiry.
- One consented production Gemini request returned the expected citation in 1.58 s. The test documents were synthetic. Existing account and document data were preserved by the database migration.

## Database and recovery

The encrypted Production backup restored to disposable PostgreSQL 18 in 2.39 s. Counts and integrity digests matched all 15 public tables. The isolated upgrade rehearsal took 69.02 ms. The live migration and integrity check took 10,156 ms and also verified matching digests for all 15 tables. Production is on `0008`. The shared quota ledger is on `0006` and the restricted Preview schema is on `0008`.

For an application rollback at revision `0008`, promote the verified bridge `dpl_9xm8D3KKRxF3KJV8ACdi2cEHW2G3` and confirm /ready on both production hostnames. Keep the migration in place so newer pins and archive state survive. The original deployment `dpl_9xYfMmHnzR6THXD9u3QhbsgUWaBt` is the fallback only before revision `0008`.

## Performance and free-tier evidence

| Measurement | Result |
| --- | --- |
| Hosted synthetic upload, OCR and indexing | 11,860 ms |
| Hosted semantic search for the OCR fixture | 641 ms |
| Production artifact build, including deployment wait | 56.61 s |
| Local paginated history | 39.82 ms, 4,088 bytes |
| Local unpaginated history | 83.65 ms, 200,894 bytes |

The history comparison used 2,000 synthetic conversations and 6,000 messages. The authenticated account reported Vercel Hobby and Neon Free. No paid settings were activated. Gemini requires consent in Production and remains capped at two calls per minute and ten per day. Provider invoice totals and per-invocation memory telemetry were unavailable to the release verifier. [Vercel limits](https://vercel.com/docs/functions/limitations) Â· [Neon Free](https://neon.com/docs/introduction/plans)

Phase 7 is the final scope. Phases 8 through 14 are canceled.

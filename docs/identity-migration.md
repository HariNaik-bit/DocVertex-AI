# DocVertex AI cloud identity and production domain

[DocVertex AI](https://docvertex-ai.vercel.app) is the primary production address. The [legacy address](https://askmydocs-production.vercel.app) serves the same application directly so existing links and hostname-scoped browser sessions keep working. Use the same account to sign in on the new hostname. Cookies stay host-only and secure. Session requests require the existing CSRF marker and a same-origin check against the exact request hostname.

| Resource | Verified identity |
| --- | --- |
| GitHub | [HariNaik-bit/DocVertex-AI](https://github.com/HariNaik-bit/DocVertex-AI) |
| Production | `docvertex-ai-production` and deployment `dpl_9xYfMmHnzR6THXD9u3QhbsgUWaBt` |
| Production source | [`1fb71cd1b490aea44b711a0e3b7719b02f0f394f`](https://github.com/HariNaik-bit/DocVertex-AI/commit/1fb71cd1b490aea44b711a0e3b7719b02f0f394f) |
| Protected Preview | [docvertex-ai-preview](https://docvertex-ai-preview-6mwgg0d16-harinaik2005-7047.vercel.app) on deployment `dpl_H8ZhYhFRvPsHzyHQpcpNVehPThFt` |
| Neon | `DocVertex-AI` on the existing project, branch and compute |
| Supabase | Existing storage project and `private-pdfs` bucket. Display name still pending management access. |
| Gemini | Existing keys, model and limits. Display name still pending verification that the Cloud project is dedicated to this app. |

No cloud resource was recreated. Production and Preview use their existing revisions `0007` and `0006`. Production retains the invitation policy, consent controls, the shared quota ledger, private storage and stored vectors. Legacy database roles, the `askmydocs_preview_vercel` schema, bucket, refresh cookie name, CSRF header, issuer and Git redirect remain compatibility contracts. Phase 7 stays at `18d85ca41ec30e91dee48ee76d8e544b5d6310d9` in its separate worktree.

## Verification

- Both public hosts served the same deployment over HTTPS. Health and readiness returned 200. Signed-out private routes returned 401. Cookie actions with the other hostname's origin or without the CSRF marker returned 403.
- The candidate Preview returned 200 for authenticated health and readiness. Anonymous requests still redirect to Vercel authentication. The temporary automation credential was revoked and its rejection was verified.
- Passed 56 live checks, including invitations, existing-account sign-in across the two hosts using the run-owned account, refresh rotation, logout, ownership isolation, signed private upload, native OCR, MiniLM and FAISS search, rendered PDF page access, cited history, and Markdown, text and PDF exports. The live RAG question used 1 Gemini model call and the answer cited the expected OCR text on page 2.
- Passed 24 live browser screen checks across desktop and mobile, in light and dark modes, with no automated accessibility findings or horizontal overflow on the checked views. The candidate passed 222 local backend tests including the explicitly enabled offline MiniLM test, 31 frontend tests and the production build.
- The initial test expected raw PDF bytes from a rendered PNG endpoint. Routing was rolled back, the test was corrected against the documented endpoint, and the same immutable deployment was re-promoted. Both runs removed their synthetic accounts and canonical application data. The signed staging uploads retain the existing timed expiry and cleanup queue. No real account or data was modified.

The authenticated Vercel plan was Hobby with no trial. No paid setting was changed. The application keeps its two-per-minute and ten-per-day shared Gemini reservation limits. Third-party invoice totals were unavailable in this session.

## Future deployment and rollback

Only `TRUSTED_HOSTS` and `CORS_ORIGINS` were updated in the existing Production project. Both list the exact legacy and preferred hosts and matching HTTPS origins. Keep both entries for schema-`0007` releases that support the alias. Stage a checksum-verified runtime artifact with `vercel deploy --prod --skip-domain` and verify authenticated immutable readiness before promotion. Automatic Git main deployment remains disabled.

For rollback, first restore the preferred domain's temporary HTTP 302 redirect to `askmydocs-production.vercel.app`. Then promote known-good deployment `dpl_C2ZVJoNrKK1jKjPNNP9i1mtVUqpH` in the same Production project. After routing propagates, verify legacy `/health` and `/ready` return 200, signed-out private routes return 401, and the preferred URL redirects to the legacy host. The older `dpl_5suoYQBZDrsKJPWyjHRrToSyEnwJ` is retained. Check Vercel's Hobby rollback eligibility before selecting a fallback. No database migration or credential changes are needed. [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)

Phase 7 still requires its own Production approval, isolated rehearsal and coordinated rollout of revision `0008`. Phase 8 remains unstarted.

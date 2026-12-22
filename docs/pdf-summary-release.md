# PDF summary quality release

[Production](https://docvertex-ai.vercel.app) and its [legacy hostname](https://askmydocs-production.vercel.app) serve commit [c47c6da](https://github.com/HariNaik-bit/DocVertex-AI/commit/c47c6da4bf2ce6f6de3a3eec203c5c6fd14f9ae9) at deployment `dpl_J4dkZaienLLL7dFWquc7gYP7GGmt`. [Exact Linux CI](https://github.com/HariNaik-bit/DocVertex-AI/actions/runs/51134337944) passed.

## What changed

- Ordinary PDFs can contain U+00AD, a discretionary hyphen used for line wrapping. The previous outbound screen rejected this formatting mark. The release removes it from the exact excerpt sent for screening and generation, still checks that text for sensitive content, and recovers the original quote for citation highlighting. This was reproduced with a synthetic PDF. The document behind the original report was unavailable for verification.
- Natural-language summary and comparison requests keep their selected-document scope. When Gemini is off, blocked or unavailable, the app presents representative verbatim excerpts from the existing index. It balances pages and documents under the current context budget. Explicit chapter and page-range requests stay within that scope.
- Gemini summaries request an overview, topics, concepts and conclusions with source markers. The verifier distinguishes outline numbers from factual values and can select distinct exact quotes from the same chunk. When Gemini supplies complete exact evidence alongside unsupported prose, the app discards that prose and assembles the verified excerpts into a labeled summary. Only verified excerpts are connected to page controls. The chat groups supporting evidence by document and page. Copies and exports include readable page references.
- The existing consent, eligibility, local screening and database-backed call budgets remain in force. Provider notices distinguish restricted content, unreadable text, a screening error, exhausted allowance and temporary failure.

## Verification

- Linux CI 173 passed, 1 warning in 19.55s and 86 passed, 1 skipped, 1 warning in 11.81s. The frontend ran 39 tests and a production build. Backend regressions peak RSS was 586500 KiB over 24.55 s. Native production peak RSS was 578832 KiB over 14.71 s.
- 64 protected Preview checks and 65 production checks passed. Browser coverage included 23 Preview checks and 23 production checks across desktop, tablet and mobile, with no reported axe violations. Six local fixture checks across desktop, tablet and mobile in light and dark modes also opened page 2 without axe violations.
- The protected Preview used 1 consented Gemini call(s) with a synthetic two-page document. The verified excerpt summary cited pages [1, 2] and contained the OCR calibration value. End-to-end processing took 6625 ms. The production smoke used zero Gemini calls.
- Both complete-list questions returned all 17 expected entries in the original synthetic catalogue fixture, with correct source documents, pages and excerpts. Native MiniLM also passed the focused P4 follow-up, the unsupported P18 question and the unrelated question.
- Hosted private summary requests took 1125 ms end to end in Preview and 1453 ms in Production. These single runs include transport and persistence.

### Local 48-page synthetic fixture

The same 21292-byte PDF and pinned MiniLM/FAISS assets were used before and after. Each side ran 25 warm private summary requests.

| Measurement | Before | After |
| --- | ---: | ---: |
| Inline summary points | 0 | 4 |
| Pages available as evidence | 48 | 48 |
| Median warm processing | 5.99 ms | 3.01 ms |
| P95 warm processing | 10.11 ms | 3.23 ms |
| Incremental peak Python allocations | 57.2 KiB | 81.9 KiB |
| Result JSON size | 9495 bytes | 10896 bytes |
| Gemini calls | 0 | 0 |

Local memory measures incremental Python allocations during one warm request. Linux peak RSS measures each full test process. Neither measures a hosted function's peak memory.

## Limits and rollback

Extractive summaries can leave out details and cannot recover unreadable pages. Gemini answers remain subject to evidence checks and free-tier limits. Exact quotation verifies the cited span exists, and it cannot establish that every inference or omission is justified.

The [protected Preview](https://https://askmydocs-python-private-harinaik2005-7047.vercel.app) uses the isolated Preview schema. Existing free plans, document storage and production database revision `0008` were reused. No new model was installed. The previous working deployment `dpl_J15tH28GVSzmTVTpQekfM22vALKA` remains the rollback target for both production hostnames.

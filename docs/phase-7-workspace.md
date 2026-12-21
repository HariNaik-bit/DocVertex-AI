# DocVertex AI 2.0 Phase 7 workspace

Phase 7 was implemented on `codex/docvertex-ai-2-phase-7` from `f9aa18c`. The production baseline remains `2611e09` on deployment `dpl_C2ZVJoNrKK1jKjPNNP9i1mtVUqpH`. The branch contains workspace changes only. There were no cloud writes, new services, production migrations, or changes to main.

## Workspace

- The branded workspace retains the existing navigation, Documents page, account menu, Settings, consent controls and themes. Chat adds a collapsible desktop sidebar and a keyboard-accessible tablet and mobile drawer. `Ctrl+K` or `⌘K` opens chat search. Escape closes the drawer and restores focus.
- Create, rename, pin, unpin, archive, restore and delete chats. Deletion requires confirmation. Pinned conversations appear above recent chats grouped by local calendar date. Archive has its own search. Archived conversations stay available by direct URL and are excluded from recent chats on both the sidebar and Dashboard.
- History searches titles and message text inside the authenticated account. Active search includes pinned chats, archive search is separate, and the UI fetches more only on request. PostgreSQL search matches all query words in one title or one message. It uses the simple word dictionary and returns matches by activity. It does not perform semantic or substring search.
- The document composer grows to a bounded height and keeps the draft on recoverable errors or while offline. Enter sends an eligible request; Shift+Enter inserts a newline. Attach PDFs opens the existing authorized library. Suggestions adapt to the document selection. The existing RAG, private search, Gemini opt-in, tool controls and quota guards remain in use.
- The stream sends progress and then chunks of the verified, persisted answer. The final event still supplies the canonical answer and citations. Stop cancels the client request and signals the backend. A request that already completed may remain in history, and cancellation cannot reverse a Gemini call already sent.
- Markdown supports accessible scrolling tables and copy buttons for fenced code. Light syntax highlighting is provided for common labeled languages. Unknown languages remain readable as plain text. Raw HTML, image loading and model-generated navigation links remain disabled. Verified PDF citations, page navigation, resizable evidence, copy and regeneration remain available.

## Database and verification

| Check | Result |
| --- | --- |
| Backend | 226 passed on disposable PostgreSQL 17.12, including the real ONNX MiniLM test, existing native OCR and FAISS paths, and the new conversation, migration, ownership and cancellation checks. |
| Frontend | 36 passed, including all 31 prior tests. Direct-upload production build passed. |
| Browser | 24 checks across desktop, tablet, mobile, light and dark with no automated accessibility findings, overflow or browser errors in the tested views. Search keyboard focus, Escape, citation navigation, evidence resizing and panel collapse were exercised. The gallery contains 12 images. |
| Migration | `0007 → 0008 → 0007 → 0008` passed on disposable data. Existing chats, messages and vectors survived. Downgrade removes the new pin and archive metadata. |
| Safety | Separate worktree, owner checks on index/search, existing JWT and invitation protections, strict request validation, and no external AI calls for chat organization. Native and browser verification used synthetic PDFs only. The npm production dependency audit reported zero vulnerabilities. |

Migration `0008` adds a default-false `pinned` flag and nullable `archived_at` to conversations. It adds owner and activity indexes, partial active and archived indexes, and GIN full-text indexes for titles and message text. The old list API remains available for existing callers. The Phase 7 sidebar uses `GET /api/conversations/index`. The same owner-scoped patch endpoint handles title and state changes.

This application release expects `0008` on its application schema. In Production, the separately shared Preview quota schema can still be `0006` or `0008`. The running pre-Phase-7 release expects `0007` on the Production schema in its readiness check. Plan a coordinated staged upgrade and rollback before applying any live migration. Rehearse with production-shaped synthetic data and export the new chat state before a rollback that would remove those columns. The production migration requires separate approval.

## Measured performance

The same synthetic PostgreSQL instance supplied 2,000 conversations and 6,000 messages across two accounts. HTTP figures are test-client medians from eight warm requests per variant, including authentication. They do not represent public cloud latency.

| Local request | Rows returned | Response bytes | Median |
| --- | ---: | ---: | ---: |
| Legacy history | 1,000 | 200,894 | 64.73 ms |
| First recent page | 20 | 4,088 | 28.46 ms |
| Indexed title/message search | 10 | 2,039 | 31.07 ms |

PostgreSQL reported 0.075 ms for the recent-page query and 3.179 ms for the search plan. The search plan used the title and message GIN indexes. The lazy workspace bundle grew from 50.46 kB to 68.51 kB gzipped. Total raw frontend assets grew from 506,175 to 571,319 bytes. The entry JavaScript stayed at roughly 84.4 kB gzipped. The workspace increase includes GFM table parsing and the chat features. [GFM parser](https://github.com/remarkjs/remark-gfm)

## Local preview and next checkpoint

- Phase 7 workspace at [localhost port 5187](http://127.0.0.1:5187). The baseline frontend runs on [localhost port 5186](http://127.0.0.1:5186). The local synthetic sign-in is in the ignored `.tools/docvertex-phase7-verification/preview-access.json` file in the primary checkout. The local preview uses the actual OCR, MiniLM and FAISS private-search path. External Gemini generation is disabled for the preview.
- The [screenshot gallery](http://127.0.0.1:5188/) includes the same synthetic conversation before and after, new chat, search, archive and evidence across themes and sizes.
- Phase 8 remains unimplemented. Keep the Phase 7 branch local until review, then separately approve any GitHub push, hosted Preview, or production migration and rollout. This release changes no recurring hosting costs.

From the primary project folder, the ignored verification helpers can reopen the isolated systems in separate PowerShell sessions.

```powershell
.\.venv\Scripts\python.exe -B .tools\docvertex-phase7-verification\preview.py
.\.venv\Scripts\python.exe -m http.server 5188 --bind 127.0.0.1 --directory .tools\docvertex-phase7-verification\gallery
```

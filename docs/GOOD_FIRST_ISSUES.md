# Good first issues

A curated list of well-scoped, real tasks to get started with DEVERSE. Each has a clear
target, file pointers, and a rough difficulty. Comment on (or open) the matching GitHub
issue before starting so we don't double up. New to the repo? Read
[`ref/PHASE1_SETUP.md`](../ref/PHASE1_SETUP.md) and [`CONTRIBUTING.md`](../CONTRIBUTING.md)
first. **Contract rule:** API shapes live once in `@deverse/contracts` (Zod) and are
consumed by both `apps/api` and `apps/web` — extend a schema there, don't hand-write types.

---

### 1. Excel (`.xlsx`) data upload — easy/medium
Data import currently parses **CSV/TSV only**; `.xlsx` returns `400`. Add an Excel parser
that yields the same `Sheet[]` shape as the CSV parser so spreadsheets work for
`data_visualizer`/`slides` projects.
- `apps/api/src/data-import/parse.ts` (mirror `parseCsv` → `parseExcel`), `routes.ts`.
- Reference: the Python `apps/data_import/parsers/excel_parser.py` (openpyxl).

### 2. Brand-kit (`globals-css` / `fonts`) → contract + EditorApi — medium
These calls in `ProjectStore` still use raw axios with loose `Record<string,string>` maps
(the one editor area not yet contract-typed). Add a `globals-css`/fonts contract, fold the
calls into `EditorApi`, and drop the inline axios.
- `apps/web/src/stores/ProjectStore.ts`, `apps/web/src/lib/api/EditorApi.ts`,
  `apps/api/src/projects/brand-routes.ts`, `packages/contracts/src/editor.ts`.

### 3. `canvasApi` → `CanvasApi` class — easy
`apps/web/src/libs/canvasApi.ts` is a function module (canvas-images + sketch). Convert it
to a class client typed from the contract `CanvasImage`, matching the other `lib/api/*Api`
classes. Keep its error-tolerant (`null`/`[]`) semantics or move them to the caller.

### 4. Chat image upload — medium
The chat endpoint accepts text only; image attachments were deferred. Persist uploaded
images to the workspace ref dir, create `ChatMessageAttachment` rows, and build a
multimodal `HumanMessage` for the agent.
- `apps/api/src/agents/routes.ts` (chat), `apps/api/src/agents/run-manager.ts`.

### 5. Git auto-commit + `NEW_COMMIT`/`PUSH_*` SSE — medium
After a successful build phase, auto-commit the workspace and emit `NEW_COMMIT` /
`PUSH_COMPLETE` / `PUSH_FAILED` (the frontend already listens for these; producers were
deferred).
- `apps/api/src/git/version-control.ts`, `apps/api/src/agents/*`, `version-control-routes.ts`.

### 6. Real billing/usage ledger — medium
Billing is stubbed (TOKEN_USAGE is emitted but not persisted; `/api/billing/*` returns a
healthy stub). Persist token usage per project/user and surface real `usage` totals; keep
it OSS-friendly (local counting, no payment provider).
- `apps/api/src/billing/routes.ts`, `apps/api/src/agents/stream-consumer.ts` (TOKEN_USAGE).

### 7. Postgres support — medium
`apps/api/src/db/client.ts` is `bun:sqlite` only. Add a Postgres path when `DATABASE_URL`
is a `postgres://` URL (drizzle `postgres-js`), so the same schema runs on Postgres.
- `apps/api/src/db/client.ts`, `drizzle.config.ts`, `apps/api/src/config/env.ts`.

### 8. Web smoke test in `bun run test` — easy
`apps/web` has no test wired into the turbo `test` fan-out. Add a minimal component/store
test (Bun test) and an `apps/web` `test` script so `bun run test` covers the frontend.
- `apps/web/package.json`, `turbo.json`, a new `apps/web/src/**/*.test.ts`.

### 9. Dockerfile / compose for self-host — medium
Provide a `Dockerfile` (+ optional compose) that runs api + web with Bun, for one-command
hosted self-deploy. Honor the per-app `.env` model and `SANDBOX_DRIVER=local`.
- new `infra/` files; reference the README Quick start.

### 10. `LOOP_DETECTED` producer — medium
The frontend handles a `LOOP_DETECTED` SSE event, but nothing emits it. Add repeated-tool
detection in the stream consumer (same tool + args N times) and publish it.
- `apps/api/src/agents/stream-consumer.ts`, contract `sse.ts` (`LoopDetectedEventData`).

### 11. Surface the email-verify link better in local dev — easy
The console email backend prints the verify URL to the api log. Add a dev-only convenience
(e.g. log it more prominently, or a `/api/auth/dev/last-verify-link` guarded by
`NODE_ENV!=production`) so first-run signup is smoother.
- `apps/api/src/auth/email.ts`, `apps/api/src/auth/routes.ts`.

### 12. Health/readiness endpoint polish — easy
`/health` exists; add a `/ready` that checks the DB connection + workspace dir so
self-hosters can wire a real healthcheck.
- `apps/api/src/index.ts`, `apps/api/src/db/client.ts`.

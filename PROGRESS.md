# Progress

| Sprint | Status | Tests passing | Notes |
|---|---|---|---|
| 1 Foundation & Auth | done | 12/12 sprint IDs (115 unit/API + 11 e2e) | See below |
| 2 Categories & Transactions | done | 23/23 sprint IDs + seed check (204 unit/API + 29 e2e) | See below |
| 3 Budget & Dashboard | not started | – | |
| 4 Bills & Goals | not started | – | |
| 5 Settings, Responsive, A11y | not started | – | |
| 6 Hardening & Deploy | not started | – | |

## Sprint 2 — Categories & Transactions

### Built
- **shared**: `palette.ts` (24-colour palette, reserved income/expense colours, icon allow-list, default icon `tag`), Zod `category` / `transaction` schemas (amount ≤ 2 decimals via `toPaise`, "Must be greater than 0", "Category is required", list query with `limit ≤ 100`, CSV row schema) — the same schemas drive the client forms and the server routes.
- **server — categories**: list (+`transactionCount`), create, update, delete, `/categories/palette` (24 colours, `used` flag per user). Duplicate (user+type+name, case-insensitive) → 409 `DUPLICATE`; delete or type-change while referenced by transactions/budgets/bills → 409 `CATEGORY_IN_USE` (message names what uses it); other users' / malformed ids → 404 (`uuidParam` middleware).
- **server — transactions**: CRUD with ownership + category-type check (422 `CATEGORY_TYPE_MISMATCH`, foreign category 404, bill-linked delete 409 `LINKED_TO_BILL_PAYMENT`); list with `search` (parameterised ILIKE on title/note), `type`, `categoryId`, inclusive `from`/`to`, pagination and `sums` over the whole filter; **streamed** CSV export (500-row batches, formula-escaped cells, `moneywise-transactions-<today()>.csv`); CSV import (multer memory ≤ 2 MB, Papa Parse, per-row Zod, case-insensitive category match, optional create-missing-categories, ONE `prisma.$transaction`, `{imported, skipped, failed:[{row,reason}]}`, 5,000-row cap, BOM/CRLF tolerant). Rupees↔paise only in the controller.
- **reference seed**: `modules/settings/referenceData.ts` (`loadReferenceData`, reusable by Sprint 5 `reset-demo`) + `npm run db:seed:reference`: deletes (explicit FK-safe order) and recreates the demo user with 19 categories, 39 transactions, 4 budgets, 3 bills, 1 goal. Run twice against the dev DB: idempotent.
- **client**: component library (Button, Badge, Modal with focus trap/Esc/focus restore, ConfirmDialog, Toast provider, StatCard, AmountText, CategoryDot, CategoryIcon, SelectField, TextAreaField, TypeToggle; `TextField` moved to `components/`); Categories page (stat cards, Expense/Income tabs, cards, New/Edit modal with used-colour-marked picker, icon select with placeholder, live preview that renders the icon component, in-use delete blocking); Transactions page (stat cards, search/type/category/from/to filters, rows with category badge and edit/delete menu, 25/page pagination, Add/Edit modal with Title and server-`today` default date, Import modal with failed-rows table, Export). Mutations invalidate `transactions`, `categories`, `dashboard`, `budgets`.

### Results (run 2026-12-04, `APP_TODAY=2026-11-11`)
| Check | Result |
|---|---|
| `npm run lint` / `typecheck` / `guardrails` | pass |
| `npm test` | pass — shared 40, server 92, client 72 |
| `npm run test:e2e` (Chromium) | pass — 29/29 (11 Sprint 1 + 18 new) |
| `npm run build` (client) | pass |
| TC-TXN-01…14, TC-CAT-01…06, TC-SEC-01, 03, 04 | all have tests; all pass (TC-SEC-02 now also covers both new modules) |
| `db:seed:reference` → GET /transactions | `meta.total = 39`, `sums = { income: 120481, expenses: 44595 }`, 19 categories — asserted in `referenceData.test.ts` |
| Transactions page vs `reference-screens/04-transactions.jpg` | compared by screenshot (same header/actions, 3 stat cards, filter card, "All Transactions" rows with badge + signed amount) |

Matrix coverage so far: **35 of 78** IDs have a test (12 Sprint 1 + 23 Sprint 2), all passing.
Coverage (lines): server 96.9%, shared ≥ 96%, client 91.1% (no thresholds enforced).

### Re-verification (/verify, 2026-12-04)
lint, typecheck, guardrails, 204 unit/API tests and 29/29 e2e pass (re-run after the multer upgrade). Reference figures verified through the API: 39 txns / 19 categories, income ₹1,20,481, expenses ₹44,595, net ₹75,886, 63.0%, Sep net ₹14,286, Oct ₹61,600, Nov ₹0, expense breakdown 44.8/16.5/14.9/9.5/5.6/4.3 + Others 4.4. Budget, bills, goals and dashboard figures cannot be checked until Sprints 3–4 (those endpoints return 404). Guardrails D10 and D11 verified; D1–D9 land with Sprints 3–4.
Service-layer line coverage: auth 98.2%, categories 95.3%, transactions 91.5% (server overall 94.7%, shared ≈ 96–97%, client 91.1%; no thresholds enforced).

### Bugs found by e2e / review while building (fixed)
- Cross-origin JS cannot read `Content-Disposition` unless exposed → CORS `exposedHeaders` added (export filename was falling back to a default).
- Form `reset()` in a passive effect could wipe the first characters typed right after a modal opens; both forms are now mounted only while open with defaults computed at mount (no reset effect).
- New-category Create button is disabled until the palette has loaded (previously a fast submit sent no colour).
- TanStack Query passes extra args to `mutationFn`; delete hooks wrap the call so `deleteX(id)` gets only the id.

### Decisions
**Confirmed by the user (2026-12-04):**
1. **TC-CAT-04:** only the two reserved colours (#16A34A, #DC2626) are excluded; the other green tones in the 24-colour palette stay selectable for expense categories.
2. **TC-CAT-05:** deleting a category in use is blocked with a message showing the transaction count (and a link to the filtered transactions). The full reassign dialog is **deferred to Sprint 5** (it needs a reassign endpoint that docs/04 does not define).
3. **multer upgraded 1.4.5-lts.2 → 2.5.0** (`@types/multer` → 2.3.0). Nothing needed fixing: typecheck, all 92 server tests (2 MB limit, missing file, wrong extension, import happy/failure paths) and the 29 e2e tests pass unchanged; `npm audit` no longer lists multer.

**Still open — docs silent, my choice (please confirm):**
4. **Import `skipped`** = completely blank rows; invalid rows are `failed`; `row` = spreadsheet row (header = 1). No duplicate detection.
5. **Upload errors:** > 2 MB or missing file → 400 `BAD_REQUEST` (docs/04 has no 413); non-`.csv` name → 422; wrong header → 422.
6. **CSV export escapes** cells starting with `= + - @` with a leading `'` (formula-injection guard), so a title beginning with `-` will not round-trip byte-exact.
7. **Foreign category id** on a transaction → 404 (not 422), consistent with "other user's record → 404".
8. **Category rename/duplicate check is case-insensitive** (the DB unique index is case-sensitive; the API is stricter so "groceries" and "Groceries" cannot coexist).
9. **Text colours:** added `income-text` (#15803D) for green *text* because docs/05's #16A34A is 3.3:1 on white; category badges use dark text on a tinted pill for the same reason.
10. `loadReferenceData` reads `seed/reference-dataset.json` from the repo at runtime — fine for dev/Sprint 5, but Sprint 6 must copy it into the deploy artifact.

### Open questions
- Sprint 2 decisions 4–10 above; plus the still-unconfirmed Sprint 1 decisions 3–7 and 9–11.
- Sprint 5: category reassign dialog + endpoint (deferred from Sprint 2).
- Sprint 5 will need a sample prototype backup file (docs/04).

## Sprint 1 — Foundation & Authentication

### Built
- **Monorepo**: npm workspaces (`shared`, `server`, `client`), strict `tsconfig.base.json`, ESLint (flat config) + Prettier, Husky + lint-staged (`.husky/pre-commit`), `scripts/guardrails.sh` (docs/07 grep checks).
- **Infra**: `docker-compose.yml` (postgres:16, user/pass `moneywise`, `moneywise` + `moneywise_test` via `docker/initdb`, volume, healthcheck); `scripts/setup-local-db.sh` for machines without Docker; `.env.example`; GitHub Actions `ci.yml` (lint, guardrails, typecheck, tests with Postgres service, Playwright e2e).
- **shared**: `money.ts` (`toPaise`, `toRupees`, `formatINR`, Indian grouping), `dates.ts`, Zod auth schemas (used by both client forms and server routes).
- **server**: Zod env loader, `clock.ts` (`today()` honours `APP_TODAY` outside production; Asia/Kolkata in production), `AppError` + central `errorHandler` (docs/04 format), `validate`, `requireAuth`, login rate limiter (5 failed / 15 min / IP), Prisma schema copied verbatim from docs/03 + raw-SQL CHECK migration (5 constraints verified in Postgres), default-category seeding helper (17 categories), auth module (register / login / refresh with rotation + SHA-256 storage / logout / me / change password), `GET /api/v1/health`, dev seed (`db:seed`: demo user + default categories, idempotent).
- **client**: Vite + React 18 + TS + Tailwind 3.4 with docs/05 tokens, Inter, React Router, TanStack Query, Axios client (access token in memory only, shared single-flight refresh, 401 interceptor), Login/Register (React Hook Form + shared Zod schemas), `ProtectedRoute` / `PublicOnlyRoute`, app shell (Sidebar + BottomNav) and empty pages for all 7 menu items. Settings → Account loads `/auth/me` and has Sign Out.

### Follow-up changes after the Sprint 1 commit
- **Decisions 1 and 2 accepted** and written into the docs: `docs/01` (pipeline is `requireAuth → validate`; CORS rejects an unknown `Origin` with 403) and `docs/04` (403 `ORIGIN_NOT_ALLOWED` added to the status list).
- **`POST /auth/logout` now works from the refresh cookie alone** (no bearer token): always 204, revokes the cookie's token, clears the cookie; idempotent for a missing, unknown or already-revoked cookie; an expired or garbage access token can't block it. `docs/04` updated; `service.logout(rawToken)` no longer takes a user id. 4 new tests (TC-AUTH-08); the TC-SEC-02 test no longer lists `/logout` as bearer-protected.
- **Node pinned to 22**: `.nvmrc` (`22`), root `engines.node` = `>=22 <23`, and CI's `setup-node` now reads `.nvmrc` so there is one source of truth.
- **Coverage**: `@vitest/coverage-v8@2.1.9` (matches vitest 2.1.9) added; `npm run coverage` runs every workspace (`vitest run --coverage`, text + json-summary into each `coverage/`, git-ignored).

### Results (run 2026-12-04, `APP_TODAY=2026-11-11` for tests)
| Check | Result |
|---|---|
| `npm run lint` | pass |
| `npm run typecheck` | pass |
| `npm test` | pass — shared 27, server 49, client 39 |
| `npm run test:e2e` (Playwright, Chromium) | pass — 11/11 |
| `npm run guardrails` | pass (also verified to FAIL when violations are injected) |
| `npm run build` (client) | pass |
| TC-AUTH-01…09, TC-SEC-02, TC-SEC-05, TC-SEC-06 | all have tests; all pass |
| Unit: `toPaise(1234.56)=123456`, `formatINR(12048100)="₹1,20,481"` | pass |

Matrix coverage so far: **12 of 78** IDs have a test, 12 pass. TC-SEC-01 (other user's record → 404) is not testable until records exist (Sprint 2).
Coverage (`npm run coverage`, lines): **server 95.0%** (auth `service.ts`, the only service so far, **98.2%**; `errorHandler.ts` 64% — Zod/Prisma/oversize-body branches untested), **shared 96.4%**, **client 93.0%**. No thresholds are enforced yet.
Reference figures (docs/02): **not checked** — `db:seed:reference` is a stub until Sprint 2.

### Decisions where the docs were silent or I deviated (please confirm)
1. ~~Unknown `Origin` → 403 `ORIGIN_NOT_ALLOWED`~~ **Accepted; docs/01 and docs/04 updated.**
2. ~~`requireAuth` runs before `validate`~~ **Accepted; docs/01 updated.**
3. Validation errors are **422** `VALIDATION_ERROR`; malformed JSON is 400 `BAD_REQUEST`.
4. Login limiter counts **failed attempts only**; while blocked even the right password gets 429.
5. Password length **8–72** (bcrypt ignores bytes past 72).
6. `JWT_REFRESH_SECRET` is validated but **unused** (refresh tokens are random bytes stored as SHA-256, per docs/01).
7. Test isolation truncates all tables once per test file after a one-time `migrate deploy`, instead of dropping/re-creating the schema; server test files run serially.
8. ~~`logout` requires a bearer token~~ **Changed:** logout is cookie-authenticated and needs no bearer token (see follow-ups). Safe against cross-site triggering because the cookie is `SameSite=Strict`, path-scoped, and unknown Origins get 403.
9. ~~`db:seed:reference` is a stub~~ **Implemented in Sprint 2.**
10. Added root script `test:verbose` because `npm test -- --reporter=verbose` does not reach the workspaces (npm swallows the flag), which made `/verify` unable to see test names.
11. `docs/05` muted text colour `#94A3B8` is only ~2.6:1 on white; I avoided it for meaningful text — revisit in Sprint 5 (accessibility).

### Environment notes
- **Node mismatch to resolve:** `engines` now requires Node 22 but this Mac runs **26.14** (see below), so `npm` prints `EBADENGINE` warnings (not errors; `engine-strict` is off). I could not run the suite on Node 22 here; CI will be the first run on 22. To match CI locally: `nvm install` (reads `.nvmrc`) or `brew install node@22`.
- This Mac had no Docker/Postgres. Installed `postgresql@16` with Homebrew (as approved). That upgraded `icu4c` and broke the Homebrew Node 22.4.1 (`libicui18n.74.dylib` missing); with approval I ran `brew reinstall node`, so **Node is now 26.14.0 / npm 11** (CI uses Node 22).
- `~/.npm-cache-new` contains root-owned files (npm EACCES). I did **not** run `sudo`; installs used a scratchpad cache via `npm_config_cache`. Fix with `sudo chown -R 502:20 ~/.npm-cache-new` when convenient.
- A system proxy (`http_proxy=127.0.0.1:3128`) does not exempt `localhost`; e2e therefore uses `127.0.0.1` explicitly. Use `curl --noproxy '*'` for local checks.
- `npm audit` reports 15 vulnerabilities in dev/transitive dependencies; not triaged this sprint.

### Open questions
- Decisions 3–7 and 9–11 above are still unconfirmed.
- Sprint 5 will need a sample prototype backup file (docs/04).

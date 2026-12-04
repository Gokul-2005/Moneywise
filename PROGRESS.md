# Progress

| Sprint | Status | Tests passing | Notes |
|---|---|---|---|
| 1 Foundation & Auth | done | 12/12 sprint IDs (115 unit/API + 11 e2e) | See below |
| 2 Categories & Transactions | done | 23/23 sprint IDs + seed check (204 unit/API + 29 e2e) | See below |
| 3 Budget & Dashboard | done | 15/15 sprint IDs (132 server + 87 client + 44 shared + 34 e2e) | See below |
| 4 Bills & Goals | done | 14/14 sprint IDs (174 server + 99 client + 44 shared + 36 e2e) | See below |
| 5 Settings, Responsive, A11y | done | 11/11 sprint IDs (196 server + 108 client + 44 shared + 58 e2e) | See below |
| 6 Hardening & Deploy | in progress | – | Reassign flow, D# tags and deployment prep done; perf, security review, cross-browser, screenshots still to do |

## Sprint 6 — Hardening, Performance, Deployment, Docs (in progress)

### Done so far
- **TC-CAT-05 reassign** (deferred from Sprint 2): `POST /categories/:id/reassign {toCategoryId, deleteSource?}` moves transactions, budgets and bills to a same-type category in one transaction (other type → 409 `CATEGORY_TYPE_MISMATCH`, same id → 422, foreign category → 404; a budget the target already has for that month is **merged by adding the limits**). The "Category in use" dialog now has a *Move everything to* select and *Reassign & delete*. Tests: 5 API, 2 component, 1 e2e. docs/04 updated.
- **Guardrail tags**: D2, D5, D6, D7, D8, D9 are now in the names of their regression tests (server service, API and client), like D1/D3/D4/D10.
- **Deployment prep (nothing deployed)**: `Dockerfile` (multi-stage, runs `prisma migrate deploy` then the API), `.dockerignore`, `npm run build` (client + esbuild server bundle; `npm start` previously pointed at a `dist/` nothing built), `CLIENT_DIST` env so the API serves the SPA (deep links work; missing assets stay 404), reference dataset imported statically so the bundle carries it, `.env.example` and a README "Deployment" section. **The Dockerfile has not been built** (no Docker on this machine); the non-Docker path was run locally against the dev DB.

### Decision to confirm
- **Single container instead of Vercel/Netlify + Render** (docs/01): the refresh cookie is `SameSite=Strict`, which breaks with a client and API on different sites. Split hosting only works on subdomains of one domain.

### Still to do
TC-NF-01 (10k-row p95), TC-NF-02 (4G load), TC-NF-06 (firefox/webkit), OWASP review + `npm audit`, screenshots in `docs/screenshots/`, README setup/architecture sections, actual deploy (explicitly out of scope for now).

## Sprint 5 — Settings, Responsive UI, Accessibility

### Built
- **shared**: `backup.ts` — `backupSchema` (v3, rupees) with cross-reference checks (unknown/duplicate ids, txn type vs category type, budgets need an expense category, one payment per bill cycle, …), plus `confirmDeleteSchema` / `confirmResetSchema`.
- **server — `modules/settings/`**: `GET /settings/backup` (attachment, v3), `POST /settings/restore` (own 20 MB JSON parser; unreadable JSON → 422; v3 or prototype v2 → Zod → ONE `$transaction`: wipe + re-insert with fresh UUIDs), `DELETE /settings/finance-data` (`DELETE`), `POST /settings/reset-demo` (`RESET`; reference dataset for the *current* user via the new `insertReferenceData`, shared with `db:seed:reference`). `prototypeAdapter.ts` maps the real prototype export (mapping table in docs/04). Anonymised fixture: `server/src/modules/settings/__fixtures__/prototype-v2.json` (copy in `e2e/fixtures-data/`).
- **client**: Settings page = Data Backup & Restore (export, file picker → confirm dialog → restore, failure shows reason + "Nothing was changed"), Danger Zone (`TypedConfirmDialog`, confirm disabled until the exact word), System Health (polls `/health` every 30 s + Refresh; words Healthy / Down), Account (Change Password modal, Sign Out). Every bulk change invalidates all cached queries except auth/health.
- **a11y / responsive**: `text-expense-text` (#B91C1C) for red text (the old red was 4.1:1 on tinted backgrounds); bill/goal button accessible names now contain their visible text; skip link + focusable `<main>`; dashboard's sr-only chart table wrapped in an sr-only div (table layout ignores `sr-only` and caused 375 px horizontal scroll); `PageHeader` actions can wrap. Modal focus trap / Esc / focus return and global focus rings already existed and are now covered by e2e.

### Results (run 2026-12-05, `APP_TODAY=2026-11-11`)
| Check | Result |
|---|---|
| `npm run lint` / `typecheck` / `guardrails` / client `build` | pass |
| `npm test` | pass — shared 44, server 196, client 108 |
| `npm run test:e2e` | pass — 58 (36 earlier + settings 8, a11y 6, responsive 7, keyboard 1 added) |
| TC-SET-01…08 | api + e2e for every ID (TC-SET-07/08 server tests are the existing health / `PUT /auth/password` tests, now tagged) |
| TC-NF-03 (375 px, no horizontal scroll) | all 7 pages at 375 / 768 / 1440 + dialog at 375 |
| TC-NF-04 (keyboard-only Add Transaction) | skip link → Tab → Enter → type → trapped Tab → Enter; Esc returns focus to the trigger |
| TC-NF-05 (axe, WCAG 2 A/AA, serious+critical) | Login, Register, 7 app pages and 7 dialogs, desktop and mobile: 0 violations |
| TC-SEC-01 for settings | restore / clear / reset never touch another user's data; all routes 401 without a token |
| Reset-demo for a non-demo user | 19 categories, 39 transactions, income ₹1,20,481, expenses ₹44,595 (docs/02) |
| Real prototype file restored | 38 transactions, income ₹58,881, expenses ₹44,595; Airtel Wifi due 2026-10-20 |

### Decisions (**accepted 2026-12-05**)
1. **Paid prototype bills**: due date advances one cycle, but no BillPayment/expense is created (the export has no matching transaction; inventing one would add ₹1,983 of expenses). docs/04 updated.
2. Prototype transactions have only `note`: it becomes the **title** (note left empty); fallback is the category name.
3. v3 restore replaces categories as well; ids in the file are only used to link rows (fresh UUIDs). Prototype restores additionally top up any missing default category.
4. Unreadable/oversized restore bodies are **422 `INVALID_BACKUP`** (not the global 400) so the UI has one failure path; the restore route has its own 20 MB limit.
5. Reset-demo keeps the account (email/password/sessions) and loads the demo *data* into it.
6. Change Password keeps the current session and revokes all others (existing Sprint 1 behaviour, which TC-SET-08 relies on).
7. `new Date()` guardrail: added `parseInstant` to `clock.ts`; backup `exportedAt` uses `nowInstant()`.

### Housekeeping
- A copy of your **real** prototype export sits untracked in the repo root (`moneywise-backup-2026-12-04.json`). I did not commit it and added `/moneywise-backup-*.json` to `.gitignore`; delete it when you like.

### Open questions
- Sprint 2–4 decisions still unconfirmed, as listed in those sections.

## Sprint 4 — Bills & Goals

### Built
- **shared**: Zod `bills` (`billInputSchema`, `billPaySchema`, `billsQuerySchema`) and `goals` (`goalInputSchema`, `contributionInputSchema`, `goalsQuerySchema`) schemas + DTOs, used by both the forms and the routes. `dates.ts` gained `addMonths` (date-fns clamp semantics, UTC) and `addDays`.
- **server — bills**: `nextDueDate` (2026-01-31 MONTHLY → 2026-02-28), `billStatus` (R8, derived from `next_due_date` vs `today()`, no stored status: D1), list with `status`, `daysToDue`, `lastPayment`, `isPaid`, tab `counts` and `summary`; CRUD (EXPENSE category only, foreign → 404, income → 422); `POST /bills/:id/pay` in one `prisma.$transaction` (BILL expense → BillPayment → advance date / deactivate ONE_TIME), 409 `ALREADY_PAID` (pre-check + P2002 on `(billId, cycleDueDate)` for concurrent requests); `GET /bills/:id/payments`. Transaction delete → 409 `LINKED_TO_BILL_PAYMENT` was already in place and is now tested.
- **server — goals**: `progressPct`, `goalPace`, `goalStatus` (R12, D4), `avgMonthlySavings` (last 3 completed months, missing months = 0), list + summary (`needsAttention`), CRUD, contributions add/remove/list with `completed_at` set/cleared in the same transaction (also on target edit).
- **dashboard**: real `goals` (all goals, progress, status) and `bills` (3 next due, `totalUnpaid`, `overdueCount`); `it.todo`s replaced by real TC-DASH-01 tests.
- **client**: Bills page (4 stat cards, tabs with counts, bill cards, Add/Edit modal, Mark as Paid dialog with editable date/amount, payment-history drawer via `Modal placement="right"`, delete confirm); Goals page (stat cards, Overall Progress, tabs incl. At Risk, goal cards, New/Edit modal, Contribute modal incl. negative amounts, History modal with remove). New `Tabs` component. Mutations invalidate transactions, categories, dashboard, budgets, bills, goals.

### Results (run 2026-12-05, `APP_TODAY=2026-11-11`)
| Check | Result |
|---|---|
| `npm run lint` / `typecheck` / `guardrails` / client `build` | pass |
| `npm test` | pass — shared 44, server 174, client 99 |
| `npm run test:e2e` | pass — 36/36 (34 earlier + 2 in `e2e/bills-goals.spec.ts`) |
| TC-BILL-01…08, TC-GOAL-01…06 | all have tests; all pass. D1 (`D1 / TC-BILL-02`, `D1 / TC-BILL-03`) and D4 (`D4 / TC-GOAL-02`) regression tests named and passing |
| Reference figures through a live API | bills: 3 OVERDUE, totalUnpaid 1983; Bike Down Payment daysLeft 50, requiredPerMonth 60000, avgMonthlySavings 25295.33, AT_RISK, needsAttention 1; paying Airtel on 2026-11-11 → next due 2026-11-17, ₹883 Subscriptions expense dated 2026-11-11. Sprint 1–3 figures unchanged |

Server coverage (lines): 96.9%; bills 98.8%, goals 97.8%.

Matrix coverage so far: **64 of 78** IDs have a test, all passing. Remaining: Sprint 5–6 IDs.

### Decisions
**Confirmed by the user (2026-12-05):**
1. `totalUnpaid` = amounts of active bills that are OVERDUE or DUE_SOON (Upcoming excluded).

**Confirmed by the user (2026-12-05), docs silent:**
2. **ALREADY_PAID semantics:** paying advances the due date, so the same cycle can only be paid twice if the due date is edited back or two requests race; both → 409. A paid ONE_TIME bill (inactive) also answers 409.
3. **Paid tab / card:** inactive bills, or bills whose latest payment is in today's calendar month. A bill paid this month can also appear in Upcoming/Due Soon (its status stays date-derived); the "Paid" stat card equals the Paid tab count.
4. **Goal withdrawals** (negative contributions) may not take saved below ₹0 → 422. Zero amount rejected.
5. `requiredPerMonth` with no days left = the whole remainder; `avgMonthlySavings` is rounded to whole paise (₹25,295.33).
6. Editing a bill reactivates it (so a paid one-time bill can be moved to a new date). `reminderDays` defaults to 3 when omitted.
7. Date arithmetic lives in `shared/dates.ts` (UTC, same clamp as date-fns `addMonths`) because `guardrails.sh` forbids `new Date()` in services and date-fns would drift with the machine timezone.

### Open questions
- Earlier unconfirmed decisions (Sprint 1: 3–7, 9–11; Sprint 2: 4–10; Sprint 3: 5–9).

## Sprint 3 — Budget & Dashboard

### Built
- **shared**: Zod `budget` (`budgetsQuerySchema`, `createBudgetSchema`, `updateBudgetSchema`, `copyBudgetSchema`) and `dashboard` schemas plus the response DTOs. The same schemas validate the Add Budget form and the server routes.
- **server — budgets** (`modules/budgets`): pure functions `budgetStatus` (R5, integer comparisons so 80% and 100% are exact), `budgetSummary` (R6, `unspent` and `overspent` separately, no netted "left"), `buildInsights` (R7: one DANGER per OVER envelope, one INFO "… Most left in rupees: …" over every under-limit envelope, praise only when nothing is over) and `usedPct`. DB layer: `getBudgets` (spend `groupBy` for the month range `[first, next first)`, `isCurrentMonth` from `today()`, unbudgeted EXPENSE categories), create (EXPENSE only → 422 `CATEGORY_TYPE_MISMATCH`, duplicate → 409 `DUPLICATE`, foreign category → 404), update, delete, and `POST /budgets/copy` in one `prisma.$transaction` (never overwrites). Envelopes are ordered by `usedPct` desc. Rupees↔paise only in `dto.ts` / controller.
- **server — dashboard** (`modules/dashboard`): `GET /dashboard/summary?month=` runs 8 independent queries in one `Promise.all`. All-time totals + savings rate (R1, R2), `monthTotals` and the budget card from the SAME `month` (R3, D3), 6-month overview ending at the selected month (zero-filled), expense/income breakdown with top 6 + "Others" and percentages that always sum to 100.0 (R13, D8), 10 recent transactions. `goals` / `bills` are placeholders until Sprint 4 (`// TODO(Sprint 4)` + `it.todo` tests).
- **client**: `MonthPicker` (chip only from the server's `isCurrentMonth`), `ProgressBar`, `lib/months.ts`. Budget page (month nav, Add Budget, Copy last month, summary card with Unspent AND Overspent, insights card, envelope cards with edit/delete + ConfirmDialog, "Categories without a budget" chips that open Add Budget preselected). Dashboard page (4 stat cards, budget card, Recharts Monthly Overview with an sr-only data table, expense/income breakdown bars in category colour + Others, recent 10, goals and bills summary cards with empty states). Both pages keep their `<h1>` while loading or on error.

### Results (run 2026-12-04, `APP_TODAY=2026-11-11`)
| Check | Result |
|---|---|
| `npm run lint` / `typecheck` / `guardrails` / client `build` | pass |
| `npm test` | pass — shared 44, server 132 (+2 todo for Sprint 4), client 87 |
| `npx playwright test` (Chromium) | pass — 34/34 (29 earlier + 5 new in `e2e/dashboard.spec.ts`) |
| TC-BUD-01…09, TC-DASH-01…06 | all have tests; all pass (TC-DASH-04 is asserted in the client component test and the e2e) |
| Reference figures through the API (`budgets.test.ts`, `dashboard.test.ts`) | Sep budget ₹10,500 / ₹7,974 / 75.9%; envelopes 4,216/3,000 141% OVER · 2,483/3,000 83% NEAR · 1,100/3,000 37% · 175/1,500 12%; unspent ₹3,742 / overspent ₹1,216; DANGER "Food Orders is over by ₹1,216"; INFO most left Entertainment ₹1,900; no praise; totals 75,886 / 1,20,481 / 44,595 / 63.0% / 39 / 19; Sep net 14,286, Oct net 61,600, Nov 0/0; breakdown 44.8 / 16.5 / 14.9 / 9.5 / 5.6 / 4.3 + Others 1,955 (4.4) = 100.0 |
| Pages vs `reference-screens/01` and `07` | compared by screenshot with the reference data at Sep 2026 (same layout; shows Unspent ₹3,742 and Overspent ₹1,216 instead of "Remaining"/"Left") |

Coverage (lines, `npm run coverage`): server 95.9% (budgets and dashboard services 100%), shared 98.8%, client 90.8%; no thresholds enforced.

Matrix coverage so far: **50 of 78** IDs have a test (12 + 23 + 15), all passing. Not yet covered: TC-BILL, TC-GOAL, Sprint 5–6 IDs. Defects D2, D3, D5, D6, D8, D9 now have regression tests.

### Bugs found while building (fixed)
- Month navigation started from the last *loaded* month, so two quick clicks on ‹ both moved back one month. Navigation now starts from the selected month, and the "Current month" chip is hidden until data for that month has arrived.
- `scripts/guardrails.sh` flagged `new Date(...)` in `dashboard/service.ts`; `monthsEndingAt` now uses integer month arithmetic.
- TanStack Query passes extra args to `mutationFn`; `createBudget` is wrapped (same issue as Sprint 2 delete hooks).
- Earlier route/auth component tests relied on the placeholder Dashboard; they now mock the dashboard API.

### Decisions
**Confirmed by the user (2026-12-04):**
1. **INFO insight wording** follows docs/02 R7 exactly, with no trailing period: "₹3,742 unspent across 3 categories. Most left in rupees: Entertainment (₹1,900)". (I had first copied the docs/04 example, which adds a period; changed.) Singular "1 category" when n = 1 is my addition.
2. **Praise wording** follows R7 ("Great discipline…"), shown only when no envelope is over and at least one exists: "Great discipline — N% of your budget is unspent. Keep it up!"
3. **Monthly Overview** is the 6 months *ending at the selected month* (Sep 2026 shows Apr–Sep; the default Nov view shows Jun–Nov).
4. **`POST /budgets/copy`** returns 200 `{created: n}`; it also rejects `fromMonth == toMonth` with 422.

**Still open — docs silent, my choice (please confirm):**
5. **Screenshot vs docs:** the prototype screenshots show "Remaining"/"Left", a different insight copy and "17 categories"; docs/02, 05 and 07 win (Unspent + Overspent, R7 text, 19 categories).
6. **Percent display:** API `usedPct` has one decimal (140.5); bars and "% used" show whole numbers (141%); the dashboard line reads "76% of budget used".
7. **Envelope order** is `usedPct` descending (matches the screenshot), ties by name. Unbudgeted categories are alphabetical.
8. **Dashboard month default:** the client sends no `month` until the user navigates, so "today" always comes from the server (`APP_TODAY` in tests).
9. "Others" bar colour is slate (#94A3B8); any rounding drift in percentages is assigned to the largest row.

### Open questions
- Sprint 3 decisions 5–9 above, plus the still-unconfirmed Sprint 1 decisions 3–7 and 9–11 and Sprint 2 decisions 4–10.
- ~~Sprint 4 must replace the dashboard placeholders~~ done in Sprint 4.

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

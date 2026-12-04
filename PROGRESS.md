# Progress

| Sprint | Status | Tests passing | Notes |
|---|---|---|---|
| 1 Foundation & Auth | done | 12/12 sprint IDs (115 unit/API + 11 e2e) | See below |
| 2 Categories & Transactions | not started | – | |
| 3 Budget & Dashboard | not started | – | |
| 4 Bills & Goals | not started | – | |
| 5 Settings, Responsive, A11y | not started | – | |
| 6 Hardening & Deploy | not started | – | |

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
9. `db:seed:reference` is a stub that exits 1 with a message (Sprint 2 scope).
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

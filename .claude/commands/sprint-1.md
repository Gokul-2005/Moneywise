# Sprint 1 — Foundation and Authentication

Read CLAUDE.md and docs/01, 03, 04 (Auth section), 07 before starting.
First reply with a short plan and the list of files you will create. Then build.

## Scope
1. Monorepo: root package.json with npm workspaces (client, server, shared),
   shared tsconfig base (strict), ESLint + Prettier, Husky + lint-staged.
2. docker-compose.yml: postgres:16, user/pass `moneywise`, databases `moneywise`
   and `moneywise_test` (init script), volume, healthcheck.
3. shared/: money.ts (toPaise, toRupees, formatINR) + unit tests; dates.ts;
   Zod schemas for auth.
4. server/: env loader (Zod), clock.ts (`today()` with APP_TODAY), AppError +
   errorHandler (docs/04 error format), validate middleware, Prisma schema copied
   EXACTLY from docs/03 + raw-SQL CHECK migration, prisma seed for default
   categories helper (used on register).
5. Auth module: register (seed default categories in the same transaction), login
   (rate-limited 5/15min), refresh (rotation, SHA-256 stored), logout, me,
   change password (revoke other sessions). requireAuth middleware.
6. /health endpoint.
7. client/: Vite + React + TS + Tailwind with tokens from docs/05, Inter font,
   React Router, TanStack Query, Axios client with refresh interceptor (access
   token in memory; restore session on load via /auth/refresh), Login and
   Register pages, ProtectedRoute, app shell (Sidebar + BottomNav + empty pages
   for all 7 menu items).
8. Test setup: Vitest (shared, server), Supertest against moneywise_test
   (reset schema before each file), React Testing Library, Playwright config.
9. GitHub Actions CI: install, lint, typecheck, test (Postgres service), e2e.
10. npm scripts listed in CLAUDE.md "Commands".

## Acceptance tests (docs/06)
TC-AUTH-01 … TC-AUTH-09, TC-SEC-02, TC-SEC-05, TC-SEC-06.
Also unit tests: toPaise(1234.56) = 123456; formatINR(12048100) = "₹1,20,481".

## Done when
Definition of done in CLAUDE.md is met, a user can register → see the empty
app shell → refresh the page and stay signed in → sign out. Update PROGRESS.md.

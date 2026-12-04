# 01 — Architecture

## Three tiers
```
React SPA (client)  --HTTPS/JSON, Bearer token-->  Express API (server)  --Prisma-->  PostgreSQL
```
The server is the single source of truth. The client caches with TanStack Query
and never stores business data in localStorage.

## Repository layout
```
moneywise/
├─ package.json              npm workspaces: client, server, shared
├─ docker-compose.yml        postgres:16 with two DBs: moneywise, moneywise_test
├─ .env.example
├─ .github/workflows/ci.yml  lint, typecheck, unit+API tests, e2e
├─ PROGRESS.md
├─ shared/
│  └─ src/
│     ├─ money.ts            toPaise, toRupees, formatINR
│     ├─ dates.ts            monthStart, nextMonthStart, parseMonth("YYYY-MM")
│     └─ schemas/            auth, transaction, category, budget, bill, goal (Zod)
├─ server/
│  ├─ prisma/ schema.prisma, migrations/, seed.ts, seed-reference.ts
│  └─ src/
│     ├─ app.ts  server.ts
│     ├─ config/env.ts       Zod-validated env
│     ├─ utils/ clock.ts, errors.ts (AppError), csv.ts, crypto.ts
│     ├─ middleware/ requireAuth.ts, validate.ts, errorHandler.ts, rateLimit.ts
│     └─ modules/<name>/ routes.ts, controller.ts, service.ts, *.test.ts
│        names: auth, dashboard, transactions, categories, budgets, bills,
│               goals, settings, health
└─ client/
   └─ src/
      ├─ api/ client.ts (Axios + refresh interceptor), <module>.ts
      ├─ components/ Sidebar, BottomNav, PageHeader, StatCard, Card, Badge,
      │              ProgressBar, Modal, ConfirmDialog, EmptyState, Toast,
      │              MonthPicker, CategoryDot, AmountText
      ├─ features/<module>/ pages + components + hooks
      ├─ routes/ AppRoutes.tsx, ProtectedRoute.tsx
      └─ lib/ queryClient.ts, constants.ts
```

## Request pipeline (server)
`route → requireAuth → validate(zodSchema) → controller → service → prisma`
(public routes skip `requireAuth`). Authentication runs BEFORE validation so an
unauthenticated caller always gets 401, never a 422 that describes the request shape.
- Controllers: parse req, call service, shape response. No maths.
- Services: all rules from docs/02. Pure helpers exported for unit tests.
- Errors: throw `new AppError(status, code, message?, details?)`; central
  handler formats per docs/04.

## Middleware order (app.ts)
helmet → cors({ origin: CLIENT_ORIGIN, credentials: true }) → express.json({limit:'1mb'})
→ cookieParser → pino-http → `/api/v1` routes → 404 → errorHandler

CORS: a request carrying an `Origin` header other than `CLIENT_ORIGIN` is rejected
outright with 403 `ORIGIN_NOT_ALLOWED` (no CORS headers). Requests with no `Origin`
(curl, server-to-server, same-origin GET) are allowed.

## Auth
- bcrypt cost 12 (`BCRYPT_COST`).
- Access JWT 15 min, `sub = userId`, returned in body, kept in memory on client.
- Refresh token: 32 random bytes (hex), cookie `mw_refresh` HttpOnly, Secure (prod),
  SameSite=Strict, path `/api/v1/auth`, 7 days. Stored as SHA-256 hash.
  Rotated on every `/auth/refresh`; old row gets `revoked_at`.
- Login rate limit: 5 per 15 min per IP → 429.
- Change password revokes all other refresh tokens.
- Client: Axios interceptor on 401 → one call to `/auth/refresh` → retry once;
  on failure redirect to /login. On app load, call `/auth/refresh` to restore session.

## Environment
```
NODE_ENV=development
PORT=4000
DATABASE_URL=postgresql://moneywise:moneywise@localhost:5432/moneywise
DATABASE_URL_TEST=postgresql://moneywise:moneywise@localhost:5432/moneywise_test
JWT_ACCESS_SECRET=change-me-64-chars
JWT_REFRESH_SECRET=change-me-different-64-chars
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL_DAYS=7
CLIENT_ORIGIN=http://localhost:5173
BCRYPT_COST=12
APP_TODAY=            # optional, non-production only, e.g. 2026-11-11
VITE_API_URL=http://localhost:4000/api/v1
```

## Clock
```ts
// server/src/utils/clock.ts
export function today(): Date  // returns a UTC-midnight Date for the calendar day
// production: current date in Asia/Kolkata; non-production: APP_TODAY if set
```
Expose `GET /api/v1/health` → `{ api: "ok", db: "ok", today: "2026-11-11" }` so the
client can use the server's notion of today (Add Transaction default date,
"Current month" badge, month selector default).

## Deployment (Sprint 6)
Single container (see README "Deployment"): the Express API also serves the built client
(`CLIENT_DIST`), so the SameSite=Strict refresh cookie is first-party. Host: Render/Railway/Fly
running `prisma migrate deploy && node server/dist/server.js`. Managed Postgres with daily backups.
A split static-client deployment is only valid on subdomains of one domain.

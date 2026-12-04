# MoneyWise — Claude Code Instructions

MoneyWise is a full-stack personal finance web app (transactions, categories,
monthly envelope budgets, recurring bills, savings goals, dashboard, backup).
It replaces a browser-only IndexedDB prototype. The internship report already
describes this system, so the code MUST match the docs in `docs/`.

## Source of truth (read before coding)
- `docs/01-architecture.md`   stack, folder layout, layering rules
- `docs/02-business-rules.md` rules R1–R13 — every number on screen follows these
- `docs/03-database-schema.md` full Prisma schema (copy it, do not redesign)
- `docs/04-api-spec.md`       REST contract, error format, status codes
- `docs/05-ui-spec.md`        screens, design tokens, behaviour per page
- `docs/06-test-matrix.md`    78 acceptance tests (IDs referenced by sprints)
- `docs/07-defect-guardrails.md` 11 prototype defects that must never return
- `seed/reference-dataset.json` reference data; expected figures in docs/02

If a doc is ambiguous, stop and ask. Do not invent behaviour that contradicts
the docs. If you believe a doc is wrong, say so and propose the change.

## Stack (do not substitute)
npm workspaces monorepo: `client/` (React 18 + TypeScript + Vite + Tailwind,
React Router, TanStack Query, React Hook Form, Recharts, lucide-react, Axios),
`server/` (Node.js LTS + Express + TypeScript, Prisma, PostgreSQL, Zod,
jsonwebtoken, bcrypt, Helmet, cors, cookie-parser, express-rate-limit, Pino,
date-fns, Papa Parse, multer), `shared/` (Zod schemas + types used by both).
Tests: Vitest, Supertest, React Testing Library, Playwright, axe-core.

## Non-negotiable rules
1. Money is INTEGER PAISE everywhere in server + DB. Convert rupees<->paise
   ONLY at the API boundary (`shared/money.ts`). Never use floats for sums.
2. All calculations live in `server/src/modules/*/service.ts` or `shared/`.
   No business maths in React components or Express controllers.
3. "Today" comes from `server/src/utils/clock.ts` (`today()`), never `new Date()`
   inside services. Non-production honours `APP_TODAY=YYYY-MM-DD` so tests can
   pin the date to 2026-11-11.
4. Every DB query is scoped by `userId`. A record owned by another user → 404.
5. Validation: same Zod schema on client form and server route.
6. Multi-step writes (bill payment, restore, CSV import, register+seed
   categories) run inside `prisma.$transaction`.
7. Dates (txn_date, month, due dates, target dates) are calendar DATEs.
   Month range = [first day of month, first day of next month).
8. TypeScript strict. No `any` without a comment explaining why.
9. Never commit secrets. `.env.example` lists keys only.

## Commands (keep these working)
- `docker compose up -d`            Postgres (dev + test DBs)
- `npm install`                     all workspaces
- `npm run db:migrate` / `npm run db:seed` / `npm run db:seed:reference`
- `npm run dev`                     API :4000 + client :5173
- `npm run lint` `npm run typecheck` `npm test` `npm run test:e2e`

## Definition of done (every sprint)
- All test IDs listed for the sprint pass; previous sprints still pass.
- `npm run lint && npm run typecheck && npm test` is green.
- With `db:seed:reference` and APP_TODAY=2026-11-11, the figures in
  docs/02 "Reference figures" are reproduced exactly.
- Update `PROGRESS.md`: what was built, test results, open questions.

## Working style
- Work sprint by sprint (`/sprint-1` … `/sprint-6`). Plan first, list files,
  then implement. Write tests alongside code, not after.
- Small commits with clear messages (`feat(budget): unspent/overspent summary`).
- When finished, run `/verify` and paste its report.

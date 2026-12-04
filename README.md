# MoneyWise Build Kit for Claude Code

Everything Claude Code needs to build the MoneyWise full-stack app so that it
matches the internship report (EA2531201010069).

## What's inside
| Path | Purpose |
|---|---|
| CLAUDE.md | Loaded automatically by Claude Code every session: stack, rules, commands, definition of done |
| .claude/commands/sprint-1.md … sprint-6.md | Slash commands, one per sprint (report Chapter IV, 4.4) |
| .claude/commands/verify.md | `/verify` — checks the build against the 78 tests and reference figures |
| docs/01–07 | Architecture, business rules R1–R13, Prisma schema, API, UI spec, test matrix, defect guardrails |
| seed/reference-dataset.json | 39 transactions etc. that reproduce the report's figures exactly (checked) |
| reference-screens/ | The 12 prototype screenshots (email blurred) for visual reference |
| PROGRESS.md | Claude Code fills this in after each sprint |

## How to use
1. Install Node.js LTS, Docker Desktop and Git. Open Claude Code.
2. Create an empty folder `moneywise/`, copy ALL contents of this kit into it
   (including the hidden `.claude/` folder), then `git init`.
3. Open the folder in Claude Code and run `/sprint-1`.
   Review the plan it proposes, then let it build.
4. When it finishes, check PROGRESS.md and run the app (`npm run dev`).
   Then run `/sprint-2`, and so on through `/sprint-6`.
5. After each sprint (and at the end) run `/verify` and keep the report.
6. Sprint 5 will ask you for a sample backup file exported from the old
   prototype (Settings → Export Backup) so it can build the migration adapter.

Tip: start each sprint in a fresh Claude Code session so the context stays
clean; CLAUDE.md and the docs carry everything forward.

## After the build
Sprint 6 saves screenshots of the finished app in docs/screenshots/. Bring them
back to the chat to replace the prototype screenshots in the report, and paste
the `/verify` summary so the Testing chapter matches the real results.

## Deployment

> **Status: prepared, not deployed.** Nothing below has been run against a real host, and the
> `Dockerfile` has not yet been built (the dev machine has no Docker). Treat the first deploy as a
> dry run and check `/api/v1/health` before pointing users at it.

### How it ships
One container runs the Express API **and** serves the built React client, so the browser talks to a
single origin. This is deliberate: the refresh-token cookie is `HttpOnly; Secure; SameSite=Strict`,
which a client on `*.vercel.app` calling an API on `*.onrender.com` (different sites) would never
send. (docs/01 mentions Vercel/Netlify for the client; that only works if both parts sit on
subdomains of one domain, e.g. `app.example.com` + `api.example.com`.)

| Piece | How |
|---|---|
| Client | `npm run build:client` → `client/dist` (set `VITE_API_URL=/api/v1` at build time) |
| Server | `npm run build -w @moneywise/server` → `server/dist/server.js` (esbuild bundle; `@prisma/client` and `bcrypt` stay external) |
| Image | `Dockerfile` (multi-stage, Node 22, non-root, `HEALTHCHECK` on `/api/v1/health`) |
| Start | `prisma migrate deploy && node server/dist/server.js` (the image's `CMD`) |
| Database | Managed PostgreSQL 16 with daily backups; the app only needs `DATABASE_URL` |

### Environment (production)
Set these on the host; never commit them. `server/src/config/env.ts` refuses to boot in production
with weak or identical JWT secrets.

| Variable | Notes |
|---|---|
| `NODE_ENV` | `production` (set in the image) |
| `DATABASE_URL` | `postgresql://USER:PASS@HOST:5432/DB` (add `?sslmode=require` for most managed DBs) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | random, ≥ 32 chars, **different** from each other: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `CLIENT_ORIGIN` | the public https URL, e.g. `https://moneywise.example.com` (CORS allow-list) |
| `PORT` | default 4000; most hosts inject it |
| `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL_DAYS`, `BCRYPT_COST` | optional (defaults `15m`, `7`, `12`) |
| `APP_TODAY` | **leave unset**; it is ignored in production anyway |

### Steps (Render / Railway / Fly.io style host)
1. Create a managed PostgreSQL 16 database; copy its connection string.
2. Create a web service from this repo using the `Dockerfile` (or `docker build -t moneywise . && docker push …`).
3. Add the environment variables above. Do not set `CLIENT_DIST` (the image sets it).
4. Set the health check path to `/api/v1/health`; the host must terminate TLS (the app sets `trust proxy` in production, so rate limiting sees the real client IP).
5. Deploy. The container applies pending migrations, then starts; check the logs for `MoneyWise API listening`.
6. Smoke test: open the URL → register → add a transaction → Settings → System Health shows API and Database **Healthy**.
7. Back up: turn on the database provider's daily backups; Settings → Export Backup is a per-user copy.

### Try the image locally
```bash
docker compose up -d                       # Postgres on :5432
docker build -t moneywise .
docker run --rm -p 4000:4000 --add-host=host.docker.internal:host-gateway \
  -e DATABASE_URL=postgresql://moneywise:moneywise@host.docker.internal:5432/moneywise \
  -e JWT_ACCESS_SECRET=$(openssl rand -hex 32) -e JWT_REFRESH_SECRET=$(openssl rand -hex 32) \
  -e CLIENT_ORIGIN=http://localhost:4000 moneywise
# http://localhost:4000
```
Over plain `http://localhost` the `Secure` refresh cookie is still accepted by Chromium and Firefox
for `localhost`; Safari may not keep the session across reloads.

### Without Docker
```bash
npm ci && VITE_API_URL=/api/v1 npm run build
NODE_ENV=production CLIENT_DIST=$PWD/client/dist DATABASE_URL=… JWT_ACCESS_SECRET=… \
  JWT_REFRESH_SECRET=… CLIENT_ORIGIN=https://your.host \
  sh -c 'npx prisma migrate deploy --schema server/prisma/schema.prisma && npm start'
```
(This path **was** exercised locally against the dev database: static files, SPA deep links,
`/assets/*` misses → 404 JSON, `/api/*` → API.)

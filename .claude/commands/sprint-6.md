# Sprint 6 — Hardening, Performance, Deployment, Docs

Plan first.

## Scope
1. Full regression: run every test ID in docs/06; fix failures.
2. Performance: script to seed 10,000 transactions for one user; measure
   /dashboard/summary p95 (k6 or autocannon); add/adjust indexes if > 500 ms.
3. Security review against OWASP Top Ten: headers, CORS, rate limits, no stack
   traces, cookie flags in production, dependency audit (`npm audit`).
4. CI grep guards from docs/07 (no floats on money in services, no new Date() in
   services, no localStorage auth).
5. Cross-browser Playwright projects: chromium, firefox, webkit.
6. Deployment: Dockerfile for server, build config for client, env docs,
   `prisma migrate deploy` on start, README deployment section.
7. README.md: setup, scripts, architecture summary, test commands, screenshots
   of the finished app (save to docs/screenshots/ — these replace the prototype
   screenshots in the report).

## Acceptance tests
All 78 in docs/06, including TC-NF-01, TC-NF-02, TC-NF-06.

## Done when
`/verify` reports 78/78 passing and the app is deployed. Final PROGRESS.md with
a test summary table (total, passed, failed, coverage %).

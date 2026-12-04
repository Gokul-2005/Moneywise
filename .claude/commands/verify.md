# Verify against the internship report

1. Run: `npm run lint`, `npm run typecheck`, `npm test -- --reporter=verbose`,
   `npm run test:e2e`. Capture results.
2. For every test ID in docs/06-test-matrix.md, find it in the test output (test
   names contain the ID). Report a table: ID | found | pass/fail. List any ID
   with no test.
3. Reset reference data (`npm run db:seed:reference`), start the API with
   APP_TODAY=2026-11-11, call the endpoints and compare every value in the
   docs/02 "Reference figures" table. Report mismatches with actual vs expected.
4. Re-check docs/07: for each D1–D11 confirm the guardrail exists in code
   (file + line) and its regression test passes.
5. Report service-layer coverage %.
6. Summarise: X/78 passing, reference figures OK/not OK, guardrails OK/not OK,
   and the next actions. Do not mark anything as passing that you did not run.

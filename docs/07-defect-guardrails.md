# 07 — Defect Guardrails

These 11 defects were found in the browser prototype and are documented as
FIXED in the internship report (Appendix H). Each must have a regression test
and must never come back. Before finishing any sprint, re-read this list.

| ID | Prototype defect | Guardrail in code | Regression tests |
|---|---|---|---|
| D1 | Monthly bills paid in Sept still "Paid" in Nov | Bill status derived from `next_due_date` vs `today()`; paying advances the date (R8, R9). No stored "status" column. | TC-BILL-02, TC-BILL-03 |
| D2 | "Current month" badge on September | `isCurrentMonth` computed server-side from `today()`; client never infers it from data. | TC-BUD-04 |
| D3 | Dashboard cards used different months | One `month` param drives monthTotals + budget card; default = today's month. | TC-DASH-02 |
| D4 | Goal at 0% needing ₹60k/mo shown "On Track" | Pace-based status with AT_RISK (R11, R12). | TC-GOAL-02 |
| D5 | Misleading insights ("most headroom" mixed % and ₹; available total skipped categories) | Insights only from R7; state "in rupees"; include every under-limit envelope. | TC-BUD-05, TC-BUD-06 |
| D6 | Overspend netted into a single "Left" | API returns `unspent` and `overspent`; UI shows both; no "left" total anywhere. | TC-BUD-03 |
| D7 | Bills referenced a non-existent "Subscriptions" category | `bills.category_id` FK; Subscriptions is a default category. | TC-BILL-06 |
| D8 | Expense breakdown summed to 95.6% | Top 6 + Others (R13); test asserts Σpct = 100 ± 0.1. | TC-DASH-03 |
| D9 | Budget and Bills widgets rendered twice | Dashboard component test asserts each widget heading appears exactly once. | TC-DASH-04 |
| D10 | Icon select empty; preview showed "Tags" | Icon field has placeholder + default `tag`; preview renders the icon component. | TC-CAT-03 |
| D11 | Users/sessions stored in the browser | Server auth only; nothing auth-related in localStorage/IndexedDB; bcrypt hashes. | TC-AUTH-09, TC-SEC-01 |

Additional guardrails
- Grep check (CI): no `parseFloat`/`toFixed` in server services operating on money;
  no `localStorage` usage in `client/src` except a UI preference key if ever added.
- Grep check (CI): no `new Date()` inside `server/src/modules/**/service.ts`.

# Sprint 3 — Budget and Dashboard

Read docs/02 (R1–R7, R13 and the Reference figures table), 04 (Budgets,
Dashboard), 05 (Budget, Dashboard), 07 (D2, D3, D5, D6, D8, D9). Plan first.

## Scope
1. budgets/service.ts: pure functions `budgetStatus`, `budgetSummary`,
   `buildInsights` (R5–R7) with exhaustive unit tests (79/80/100/101% boundaries,
   praise suppression, "most left in rupees").
2. Budgets API: GET by month (summary, envelopes, insights, unbudgetedCategories,
   isCurrentMonth from today()), POST (EXPENSE categories only, 409 duplicate),
   PUT, DELETE, POST /budgets/copy.
3. dashboard/service.ts: totals (R1, R2), monthTotals (R3), budget for month,
   6-month overview, breakdowns with Others (R13), recent 10, goal + bill summaries
   (bill/goal parts may return placeholders until Sprint 4 — leave TODO tests).
   Run independent queries with Promise.all.
4. Client: Budget page per docs/05 (month nav, Current month chip only when
   isCurrentMonth, Unspent AND Overspent, insights, envelope cards, unbudgeted
   chips, Add Budget modal, Copy last month). Dashboard page per docs/05 with
   MonthPicker; each widget exactly once; breakdown bars in category colour.
   Recharts for Monthly Overview.

## Acceptance tests
TC-BUD-01 … TC-BUD-09, TC-DASH-01, TC-DASH-02, TC-DASH-03, TC-DASH-04,
TC-DASH-05, TC-DASH-06.
Every value in the docs/02 Reference figures table for totals, budget,
insights and breakdown must be asserted in an API test.

## Done when
Definition of done met; Dashboard and Budget resemble reference-screens 01 and 07
but show Unspent ₹3,742 / Overspent ₹1,216 for Sep 2026. Update PROGRESS.md.

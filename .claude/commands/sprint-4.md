# Sprint 4 — Bills and Goals

Read docs/02 (R8–R12 and Reference figures), 04 (Bills, Goals), 05 (Bills,
Goals), 07 (D1, D4, D7). Plan first.

## Scope
1. bills/service.ts: `nextDueDate(due, freq)`, `billStatus(bill, today)` + unit
   tests (month-end edge: 2026-01-31 MONTHLY → 2026-02-28 per date-fns addMonths).
2. Bills API: list with status, daysToDue, lastPayment and summary; CRUD
   (EXPENSE category FK); POST /bills/:id/pay inside prisma.$transaction
   (create BILL transaction → BillPayment → advance date / deactivate);
   409 ALREADY_PAID; GET payments history. Transaction delete returns 409 when
   linked to a payment.
3. goals/service.ts: progress, pace, `avgMonthlySavings(userId, today)` (last 3
   completed months, missing months = 0), `goalStatus` + unit tests.
4. Goals API: list with summary (needsAttention), CRUD, contributions add/remove,
   maintain completed_at.
5. Wire real bill and goal summaries into the dashboard (remove Sprint 3 TODOs).
6. Client: Bills page (stat cards, tabs with counts, bill cards, Mark as Paid
   confirm dialog with editable date/amount, history drawer). Goals page (stat
   cards, tabs incl. At Risk, goal cards, Contribute modal, History list, overall
   progress). Invalidate bills/goals/dashboard/budgets/transactions after mutations.

## Acceptance tests
TC-BILL-01 … TC-BILL-08, TC-GOAL-01 … TC-GOAL-06.
Reference checks (APP_TODAY=2026-11-11): all 3 seeded bills OVERDUE, totalUnpaid
1983; Bike Down Payment daysLeft 50, requiredPerMonth 60000, avgMonthlySavings
25295.33, status AT_RISK, needsAttention 1. Paying Airtel Wifi Bill on 2026-11-11
→ next due 2026-11-17, new Subscriptions expense ₹883 dated 2026-11-11.

## Done when
Definition of done met; D1 and D4 regression tests named and passing. Update PROGRESS.md.

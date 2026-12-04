# Sprint 2 — Categories and Transactions

Read docs/02 (R1, R2, R13 helpers), 03 (integrity behaviour), 04 (Transactions,
Categories), 05 (Transactions, Categories screens), 07 (D10). Plan first.

## Scope
1. Categories API: list with transactionCount, create, update, delete (409
   CATEGORY_IN_USE), duplicate → 409, `/categories/palette` (24 colours, used flag).
2. Transactions API: CRUD with ownership + category type check, list with search /
   type / category / from / to / pagination and `sums`, CSV export (stream) and
   import (multer memory ≤ 2 MB, Papa Parse, per-row Zod validation, optional
   create-missing-categories, single DB transaction, report imported/skipped/failed).
3. `server/prisma/seed-reference.ts` + `npm run db:seed:reference`: creates the demo
   user from seed/reference-dataset.json (default categories + extraCategories +
   transactions + budgets + bills + goals). Idempotent (deletes and recreates demo user).
4. Client: Categories page (tabs, cards, New/Edit modal with colour picker marking
   used colours, icon select with placeholder + default "tag", live preview).
   Transactions page (stat cards, filters incl. date range, list with category
   badge, edit/delete menu, pagination), Add/Edit Transaction modal with Title
   field, date default from /health `today`, Import modal with results table,
   Export button. Invalidate transactions/dashboard/budgets queries on mutations.
5. Shared component library from docs/05 (Card, Badge, Modal, ConfirmDialog,
   EmptyState, Toast, StatCard, AmountText, CategoryDot).

## Acceptance tests
TC-TXN-01 … TC-TXN-14, TC-CAT-01 … TC-CAT-06, TC-SEC-01, TC-SEC-03, TC-SEC-04.
Plus: after `db:seed:reference`, GET /transactions meta.total = 39 and
sums = { income: 120481, expenses: 44595 }.

## Done when
Definition of done met; the Transactions page visually resembles
reference-screens/04-transactions.jpg. Update PROGRESS.md.

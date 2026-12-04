# 04 — REST API Specification

Base path `/api/v1`. JSON in/out. Amounts in requests/responses are **rupees**
(number, ≤ 2 decimals); convert to paise in the controller via `shared/money.ts`.
Dates are `YYYY-MM-DD` strings; months are `YYYY-MM`.
All routes require `Authorization: Bearer <accessToken>` unless marked (public).

## Conventions
Error body (always):
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Invalid request",
             "details": [ { "field": "amount", "message": "Must be greater than 0" } ] } }
```
Status codes: 200, 201, 204, 400, 401, 403 (ORIGIN_NOT_ALLOWED — unknown `Origin` header),
404 (also for other users' records),
409 (DUPLICATE, CATEGORY_IN_USE, ALREADY_PAID, LINKED_TO_BILL_PAYMENT, EMAIL_TAKEN),
422 (VALIDATION_ERROR, CATEGORY_TYPE_MISMATCH), 429 (RATE_LIMITED), 500 (INTERNAL — never leak stack).
Lists: `?page=1&limit=25` → `{ "data": [...], "meta": { "total": 39, "page": 1, "limit": 25 } }`.

## Auth
| Method | Path | Body | Response |
|---|---|---|---|
| POST | /auth/register (public) | `{name, email, password(min 8)}` | 201 `{accessToken, user}` + refresh cookie; default categories seeded in same transaction |
| POST | /auth/login (public, rate-limited) | `{email, password}` | 200 `{accessToken, user}` + cookie; 401 `INVALID_CREDENTIALS` (generic) |
| POST | /auth/refresh (public) | cookie | 200 `{accessToken, user}` + rotated cookie; 401 `REFRESH_INVALID` |
| POST | /auth/logout (public, cookie-authenticated) | cookie | 204 always (idempotent); the cookie's refresh token is revoked and the cookie cleared. No bearer token needed, so an expired access token never blocks sign-out. |
| GET | /auth/me | – | `{id, name, email}` |
| PUT | /auth/password | `{currentPassword, newPassword}` | 204; other sessions revoked; 401 if current wrong |

## Dashboard
`GET /dashboard/summary?month=YYYY-MM` (default = month of today())
```json
{
  "month": "2026-11", "isCurrentMonth": true,
  "totals": { "income": 120481, "expenses": 44595, "net": 75886, "savingsRate": 63.0,
              "transactionCount": 39, "categoryCount": 19 },
  "monthTotals": { "income": 0, "expenses": 0, "net": 0 },
  "budget": { /* same shape as GET /budgets summary for this month */ },
  "monthlyOverview": [ { "month": "2026-06", "income": 0, "expenses": 0, "net": 0 }, "... 6 months ending at selected month" ],
  "expenseBreakdown": [ { "name": "Amma", "color": "#...", "count": 1, "amount": 20000, "pct": 44.8 }, "...", { "name": "Others", "amount": 1955, "pct": 4.4 } ],
  "incomeBreakdown": [ { "name": "Salary", "count": 2, "amount": 120481, "pct": 100 } ],
  "recentTransactions": [ "last 10 by txn_date desc, created_at desc" ],
  "goals": { "totalSaved": 0, "totalTarget": 100000, "items": [ { "id": "...", "name": "...", "progressPct": 0, "status": "AT_RISK" } ] },
  "bills": { "nextDue": [ "up to 3 active bills ordered by next_due_date" ], "totalUnpaid": 1983, "overdueCount": 3 }
}
```
Expense/income breakdown and totals are ALL-TIME (matches prototype); monthTotals
and budget follow the month selector (R3).

## Transactions
| Method | Path | Notes |
|---|---|---|
| GET | /transactions | `page, limit(≤100), search(title/note ILIKE), type, categoryId, from, to` → list + `meta` + `sums {income, expenses}` for the filter |
| POST | /transactions | `{type, title, amount, categoryId, txnDate, note?}` → 201 |
| GET/PUT/DELETE | /transactions/:id | DELETE 409 if linked to a bill payment |
| POST | /transactions/import | multipart `file` (CSV ≤ 2 MB), query `createMissingCategories=true|false`. Response `{imported, skipped, failed: [{row, reason}]}`. All valid rows inserted in one transaction. |
| GET | /transactions/export | same filters as list → `text/csv`, filename `moneywise-transactions-YYYY-MM-DD.csv` |

CSV columns: `date,type,category,title,amount,note`.

## Categories
| Method | Path | Notes |
|---|---|---|
| GET | /categories?type= | each item includes `transactionCount` |
| POST | /categories | `{type, name, color(#RRGGBB), icon}` |
| PUT | /categories/:id | type cannot change if in use |
| DELETE | /categories/:id | 409 CATEGORY_IN_USE if referenced |
| POST | /categories/:id/reassign | `{toCategoryId, deleteSource?:false}` → moves all transactions, budgets and bills to another category of the SAME type (else 409 `CATEGORY_TYPE_MISMATCH`; same id → 422); a budget the target already has for the month is merged (limits added). One transaction; `deleteSource` also deletes the emptied category. Returns `{moved:{transactions,budgets,bills}, deleted}`. Other user's category → 404. |
| GET | /categories/palette | `{ colors: [{hex, used: boolean}] }` 24 colours, used ones flagged |

## Budgets
`GET /budgets?month=YYYY-MM`
```json
{ "month": "2026-09", "isCurrentMonth": false,
  "summary": { "budgeted": 10500, "spent": 7974, "unspent": 3742, "overspent": 1216, "usedPct": 75.9 },
  "envelopes": [ { "id": "...", "categoryId": "...", "category": "Food Orders", "color": "#...",
                   "limit": 3000, "spent": 4216, "remaining": -1216, "usedPct": 140.5, "status": "OVER" } ],
  "insights": [ { "level": "danger", "text": "Food Orders is over by ₹1,216" },
                { "level": "info", "text": "₹3,742 unspent across 3 categories. Most left in rupees: Entertainment (₹1,900)." } ],
  "unbudgetedCategories": [ { "id": "...", "name": "Housing", "color": "#..." } ] }
```
| POST | /budgets | `{categoryId, month, limit}` → 409 DUPLICATE |
| PUT | /budgets/:id | `{limit}` |
| DELETE | /budgets/:id | 204 |
| POST | /budgets/copy | `{fromMonth, toMonth}` → copies only categories not already budgeted in toMonth; returns `{created}` |

## Bills
| Method | Path | Notes |
|---|---|---|
| GET | /bills?status= | items: `{id, name, category, amount, frequency, nextDueDate, reminderDays, isActive, status, daysToDue, lastPayment}`; plus `summary {overdue, dueSoon, paidThisMonth, totalUnpaid}` |
| POST/PUT/DELETE | /bills, /bills/:id | category must be EXPENSE |
| POST | /bills/:id/pay | `{paidOn?, amount?}` (default today, bill amount) → `{bill, payment, transaction}`; 409 ALREADY_PAID |
| GET | /bills/:id/payments | payment history |

## Goals
| Method | Path | Notes |
|---|---|---|
| GET | /goals?status= | items: `{id, name, goalType, icon, target, saved, remaining, progressPct, targetDate, daysLeft, requiredPerMonth, status}`; plus `summary {totalSaved, totalTarget, active, completed, needsAttention, avgMonthlySavings}` |
| POST/PUT/DELETE | /goals, /goals/:id | |
| GET/POST | /goals/:id/contributions | `{amount (may be negative), contributedOn, note?}`; set/clear `completed_at` when crossing target |
| DELETE | /goals/:id/contributions/:cid | |

## Settings & health
| Method | Path | Notes |
|---|---|---|
| GET | /settings/backup | JSON `{app:"moneywise", backupVersion:3, exportedAt, categories, transactions, budgets, bills, billPayments, goals, goalContributions}` (rupees) |
| POST | /settings/restore | body = backup JSON (v3) or prototype export (v2) → replaces user data atomically; 422 on invalid |
| DELETE | /settings/finance-data | body `{confirm:"DELETE"}`; removes transactions, budgets, bills, payments, goals, contributions; keeps categories |
| POST | /settings/reset-demo | body `{confirm:"RESET"}`; wipes user data and loads seed/reference-dataset.json |
| GET | /health (public) | `{api:"ok", db:"ok"|"down", today:"YYYY-MM-DD", version}` |

## Prototype (v2) restore adapter
Built in Sprint 5 from a real prototype "Export Backup" file. `POST /settings/restore` detects it by
`schemaVersion === 2` + `stores`; anything else must be a v3 backup. Both are validated completely
(Zod) before anything is written; a bad file → 422 `INVALID_BACKUP` and the data is untouched.

Envelope: `{schemaVersion:2, appName, exportedAt, stores:{state, budgets, bills, goals, initialized}}`.
Each store is `{raw:"<JSON string>", v}`; `raw` parses to `{v, data}`.

| Prototype | MoneyWise |
|---|---|
| `state.data.categories[]` `{name,type:'income'\|'expense',color,icon,isDefault}` | categories (type upper-cased). Our default categories missing from the file (e.g. Subscriptions) are added. |
| `state.data.transactions[]` `{type,categoryId,amount,date,note}` | `title = note` (fallback: category name, max 120); amount rupees→paise; `source=MANUAL` |
| `budgets.data.budgets[]` `{categoryId,month:'YYYY-MM',amount}` | budgets (`limit`) |
| `bills.data.bills[]` `{name,amount,category (NAME),dueDate,recurrence,isPaid,paidDate}` | bills; category looked up by name (created if missing); `recurrence` monthly/weekly/quarterly/yearly/once → frequency; `isPaid` → `next_due_date` advanced one cycle (R9; ONE_TIME → inactive). **No BillPayment or expense is invented**: the prototype export has no transaction for a paid bill. `notes`/`paidDate` are dropped. |
| `goals.data.goals[]` `{name,targetAmount,currentAmount,deadline,category,icon,contributionHistory[]}` | goals (`category`→`goalType`); non-empty history → contributions; otherwise `currentAmount` ≠ 0 → one "Imported from prototype" contribution |
| prototype users / sessions | never read |

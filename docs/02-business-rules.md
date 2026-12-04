# 02 — Business Rules (R1–R13)

All amounts below are paise internally; examples are shown in rupees.
Implement each rule ONCE (service or shared helper) and unit-test it.

| Rule | Name | Definition |
|---|---|---|
| R1 | Net Balance | Total income − total expenses, all time. |
| R2 | Savings Rate | Net balance ÷ total income × 100, one decimal. 0 if no income. |
| R3 | Period figures | Every "this month" figure uses the dashboard month selector (`?month=YYYY-MM`), default = month of `today()`. |
| R4 | Budget Spent | Sum of EXPENSE transactions in the envelope's category with `txn_date` in the month. |
| R5 | Budget Status | usedPct = spent ÷ limit × 100. `< 80` → ON_TRACK; `80 ≤ x ≤ 100` → NEAR; `> 100` → OVER. |
| R6 | Budget Summary | unspent = Σ(limit − spent) where spent < limit; overspent = Σ(spent − limit) where spent > limit. Return both; never a single netted "left". Also return budgeted, spent, usedPct (overall). |
| R7 | Budget Insights | Built only from R5/R6. (a) one DANGER per OVER envelope: "{cat} is over by ₹X". (b) one INFO: "₹{unspent} unspent across {n} categories. Most left in rupees: {cat} (₹Y)" — "most left" = largest (limit − spent) among envelopes under limit. (c) SUCCESS praise ("Great discipline…") ONLY if no envelope is OVER. |
| R8 | Bill Status | Let due = `next_due_date`, d = days(due − today). `d < 0` → OVERDUE; `0 ≤ d ≤ reminder_days` → DUE_SOON; else UPCOMING. Separately expose `lastPayment` (most recent BillPayment). Tab "Paid" lists bills whose most recent payment is in the current calendar month. Inactive (paid one-time) bills show PAID. |
| R9 | Bill Payment | In one DB transaction: create EXPENSE transaction (source BILL, title = bill name, category = bill category, date = paidOn), create BillPayment(cycle_due_date = current next_due_date), then advance next_due_date by one frequency step (ONE_TIME → is_active=false). Same cycle twice → 409 `ALREADY_PAID`. |
| R10 | Goal Progress | saved = Σ contributions; progressPct = saved ÷ target × 100; remaining = max(target − saved, 0). |
| R11 | Goal Pace | daysLeft = days(target_date − today); monthsLeft = daysLeft ÷ 30; requiredPerMonth = (target − saved) ÷ monthsLeft. avgMonthlySavings = mean of (income − expense) over the last 3 COMPLETED calendar months before today's month; months with no transactions count as 0. |
| R12 | Goal Status | COMPLETED if saved ≥ target; else OVERDUE if daysLeft < 0; else DUE_SOON if daysLeft ≤ 30; else AT_RISK if requiredPerMonth > avgMonthlySavings; else ON_TRACK. "Needs Attention" = AT_RISK + DUE_SOON + OVERDUE. |
| R13 | Breakdown | Top 6 categories by amount + one "Others" row for the rest (omit if 0). Percentages of the grand total; they sum to 100. |

## Formatting
- `formatINR(paise)` → `Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', maximumFractionDigits:0})` → `₹1,20,481`.
- Percentages: one decimal for savings rate (63.0%), whole numbers on budget bars (141%).

## Reference figures (seed `db:seed:reference`, APP_TODAY=2026-11-11)
| Measure | Expected |
|---|---|
| Transactions / categories | 39 / 19 |
| Total income | ₹1,20,481 (Salary ×2: Sep ₹58,881, Oct ₹61,600) |
| Total expenses | ₹44,595 (37 transactions, all September 2026) |
| Net balance / savings rate | ₹75,886 / 63.0% |
| Sep 2026 net | ₹14,286 |
| Oct 2026 net | ₹61,600 |
| Nov 2026 month totals (default dashboard) | income ₹0, expenses ₹0 |
| Budget Sep 2026 | budgeted ₹10,500, spent ₹7,974, usedPct 75.9 |
| Envelopes | Food Orders 4,216/3,000 141% OVER · Groceries 2,483/3,000 83% NEAR · Entertainment 1,100/3,000 37% ON_TRACK · Instamart 175/1,500 12% ON_TRACK |
| Unspent / overspent | ₹3,742 / ₹1,216 |
| Insights | DANGER "Food Orders is over by ₹1,216"; INFO most left = Entertainment ₹1,900; NO praise |
| Expense breakdown | Amma 20,000 44.8% · Housing 7,357 16.5% · Transportation 6,655 14.9% · Food Orders 4,216 9.5% · Groceries 2,483 5.6% · Utilities 1,929 4.3% · Others 1,955 4.4% |
| Bills (all monthly, reminder 3) | Mobile Recharge ₹600 next due 2026-10-06 → OVERDUE · Airtel Wifi Bill ₹883 next due 2026-10-17 → OVERDUE · Netflix ₹500 next due 2026-10-17 → OVERDUE · total unpaid ₹1,983 |
| Goal | Bike Down Payment ₹0/₹1,00,000, target 2026-12-31, daysLeft 50, requiredPerMonth ₹60,000 |
| avgMonthlySavings (Aug, Sep, Oct) | (0 + 14,286 + 61,600) ÷ 3 = ₹25,295.33 → goal status AT_RISK |

Note: the internship report text says "about ₹14,286" for average savings;
the rule above (3 completed months) gives ₹25,295.33. Status is AT_RISK either
way. Implement the rule as written here.

Note on bills: the September payments are NOT seeded as BillPayments, so the
reference expense totals stay exactly ₹44,595. Bills therefore start overdue
for their October cycles (this is the D1 fix being visible).

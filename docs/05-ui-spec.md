# 05 — UI Specification

Reproduce the prototype look (clean white cards, green primary, left sidebar) —
see `reference-screens/` for the 12 prototype screenshots — while applying the
behaviour changes marked **CHANGE**.

## Design tokens (tailwind.config theme.extend)
| Token | Value |
|---|---|
| primary | #1F7A55 (hover #17603F), primary-soft #E8F5EE |
| income | #16A34A · expense #DC2626 · warning #F59E0B · info #3B82F6 |
| text | #0F172A (headings), #475569 (body), #94A3B8 (muted) |
| border | #E5E7EB · surface #FFFFFF · page bg #FAFAFA |
| radius | cards 12px, buttons/inputs 8px, badges full |
| font | Inter (Google Fonts) → system-ui fallback; page title 30px/700, card title 16px/600, body 14–15px |
| numbers | `tabular-nums`; always `formatINR` |

Category palette (24, used by colour picker; income green and expense red excluded):
#0D9488 #F97316 #D946EF #84CC16 #EAB308 #06B6D4 #EC4899 #64748B #3B82F6 #8B5CF6
#0EA5E9 #A8A29E #F59E0B #6366F1 #14B8A6 #A855F7 #F43F5E #22C55E #10B981 #4ADE80
#78716C #0891B2 #C2410C #7C3AED

Accessibility: text contrast ≥ 4.5:1; every status badge contains a word; visible
focus rings; all inputs labelled; dialogs trap focus and close on Esc.

## Layout
- Sidebar 240px: logo tile + "MoneyWise / Personal Finance", MENU: Dashboard,
  Transactions, Categories, Budget, Bills, Goals, Settings (lucide icons). Active
  item = filled primary pill.
- < 768px: sidebar hidden, bottom nav with 5 items (Dashboard, Transactions,
  Budget, Bills, More→Categories/Goals/Settings). Cards stack.
- Page header: title, subtitle, primary action top-right.
- Toasts bottom-right for success/error. ConfirmDialog for destructive actions.
- Do NOT render the prototype's "Made with OM" badge.

## Screens
### Login / Register
Centered card, logo, email + password (+ name on register), link between them,
field-level errors, generic message on bad credentials.

### Dashboard (`/`)
- Header: "Dashboard", subtitle "Your financial overview · N transactions tracked",
  **CHANGE** MonthPicker (default today's month, "Current month" chip when equal).
- 4 StatCards: Net Balance (+ "xx.x% savings rate"), Total Income (+ "₹X this month"),
  Total Expenses (+ "₹X this month"), Activity (count + "N categories").
- Budget card for selected month: Budgeted / Spent / **Unspent** / **Overspent**,
  overall bar, per-envelope bars, "N over · N near" chips, "View all →".
- Monthly Overview: last 6 months, income vs expense bars + net (Recharts).
- Expense Breakdown & Income Breakdown side by side: dot, name, (count), pct,
  amount, bar in **category colour**, **"Others" row**.
- Recent Transactions (last 10).
- Savings Goals summary and Bills & Reminders (next due, total unpaid, overdue count).
- **CHANGE** each widget exactly once.

### Transactions (`/transactions`)
- Header actions: Import CSV, Export CSV, + Add Transaction.
- StatCards: Shown, Income, Expenses (for current filter).
- Filters: search, type, category, **from/to dates**, clear.
- List rows: direction icon tinted by category colour, title, category badge,
  date, amount (green +/red −), **row menu Edit/Delete**. **Pagination** 25/page.
- Add/Edit modal: Type toggle (Income/Expense), **Title**, Amount (₹ prefix),
  Category (filtered by type), Date (default today from /health), Note.
- Import modal: file picker, "create missing categories" checkbox, result summary
  with failed rows table.

### Categories (`/categories`)
Two stat cards (Income N, Expense N), tabs Expense/Income, grid of category cards
(colour avatar with icon, name, type badge, transaction count, edit/delete).
New/Edit modal: type, name, colour picker (used colours marked, unused first),
icon select **with placeholder and default "tag"**, live preview showing the
chosen icon (never the text "Tags").

### Budget (`/budget`)
Month nav (‹ Month YYYY ›) + **"Current month" chip only for today's month**,
+ Add Budget, **Copy last month**. Summary card: Total Budget, Spent, **Unspent,
Overspent**, overall bar, per-envelope bars with %. Insights card (danger/info/
success styles). Envelope cards: dot, name, status badge (Over budget / Near limit
/ On track), bar, "% used", "₹X left|over", Spent / Budget. "Categories without a
budget" chips with "+".

### Bills (`/bills`)
StatCards: Overdue, Due Soon (within N days), Paid (this month), Total Unpaid.
Tabs: All, Overdue, Due Soon, Upcoming, Paid (with counts). Bill card: status
icon, name, category · frequency, next due text ("Overdue by 25 days" / "Due in
2 days" / "Paid on 11 Nov"), amount, status badge, **Mark as Paid** button,
More (edit, delete, payment history).

### Goals (`/goals`)
StatCards: Total Saved (of target), Active Goals, Completed, Needs Attention.
Tabs: All, On Track, **At Risk**, Due Soon, Overdue, Completed. Goal card: top
colour bar, icon, name, type, status badge, saved / target, bar, % saved,
remaining, target date, days left, "₹X/mo needed", Contribute, History (n),
edit, delete. Overall Progress card.

### Settings (`/settings`)
Data Backup & Restore (what's included list, Export Backup, Select Backup File,
warning). Danger Zone: Clear Finance Data (type DELETE), Reset to Demo Data
(type RESET). **CHANGE** System Health card (API + database status, server date,
refresh) replaces prototype IndexedDB/Local Storage panels. Account: name, email,
**Change Password**, Sign Out.

### Empty states
Every list has an EmptyState with an icon, one sentence and the primary action.

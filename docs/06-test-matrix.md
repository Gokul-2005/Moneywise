# 06 — Acceptance Test Matrix (78)

Run with the reference seed and `APP_TODAY=2026-11-11` unless the test creates its own data.
Each test ID must appear in a test name, e.g. `it("TC-BUD-03 unspent/overspent", ...)`, so `/verify` can grep results.
Priority: C Critical, H High, M Medium, L Low.

| ID | Sprint | Pri | Layer | Scenario | Expected |
|---|---|---|---|---|---|
| TC-AUTH-01 | 1 | H | api+e2e | Register with valid details | Account created, categories seeded, signed in |
| TC-AUTH-02 | 1 | H | api+e2e | Register with existing email | HTTP 409 |
| TC-AUTH-03 | 1 | M | api+e2e | Weak password (< 8 characters) | Field validation error |
| TC-AUTH-04 | 1 | H | api+e2e | Login with correct credentials | Dashboard opens; refresh cookie HttpOnly |
| TC-AUTH-05 | 1 | H | api+e2e | Login with wrong password | HTTP 401, generic message |
| TC-AUTH-06 | 1 | H | api+e2e | Six failed logins in 15 minutes | Sixth blocked, HTTP 429 |
| TC-AUTH-07 | 1 | H | api+e2e | Access token expires | Silent refresh and retry |
| TC-AUTH-08 | 1 | H | api+e2e | Sign out then browser Back | Redirect to /login |
| TC-AUTH-09 | 1 | C | api+e2e | Stored password | Only bcrypt hash stored |
| TC-TXN-01 | 2 | H | api+e2e | Add expense ₹505 Food Orders | Listed; totals update |
| TC-TXN-02 | 2 | H | api+e2e | Amount 0 or negative | Validation error |
| TC-TXN-03 | 2 | M | api+e2e | No category | "Category is required" |
| TC-TXN-04 | 2 | H | api+e2e | Income type selected | Only income categories listed |
| TC-TXN-05 | 2 | H | api+e2e | Edit amount | All views update |
| TC-TXN-06 | 2 | H | api+e2e | Delete with confirmation | Removed; totals reduced |
| TC-TXN-07 | 2 | M | api+e2e | Search "Petrol" | Matching rows only |
| TC-TXN-08 | 2 | M | api+e2e | Filter type = Income | Income rows; count correct |
| TC-TXN-09 | 2 | M | api+e2e | Date range 1–15 Sep 2026 | Rows in range only |
| TC-TXN-10 | 2 | L | api+e2e | More than 25 transactions | Pagination shown |
| TC-TXN-11 | 2 | H | api+e2e | Export CSV | Correct columns and rows |
| TC-TXN-12 | 2 | H | api+e2e | Import valid CSV (10 rows) | 10 imported, summary |
| TC-TXN-13 | 2 | M | api+e2e | Import CSV with 2 invalid rows | Valid imported; errors listed |
| TC-TXN-14 | 2 | M | api+e2e | Decimal amount ₹1,234.56 | 123456 paise; exact in form |
| TC-CAT-01 | 2 | H | api+component | Create expense category | Listed; in dropdowns |
| TC-CAT-02 | 2 | M | api+component | Duplicate name, same type | HTTP 409 |
| TC-CAT-03 | 2 | M | api+component | Open New Category | Icon placeholder; correct preview |
| TC-CAT-04 | 2 | M | api+component | Colour picker | Unused colours first; no green/red for expense |
| TC-CAT-05 | 2 | H | api+component | Delete category in use | Blocked; reassign requested |
| TC-CAT-06 | 2 | L | api+component | Delete unused category | Removed |
| TC-BUD-01 | 3 | C | unit+api | Sep 2026 with seed data | ₹10,500 / ₹7,974; 141/83/37/12% |
| TC-BUD-02 | 3 | H | unit+api | Thresholds 79/80/100/101% | On Track / Near / Near / Over |
| TC-BUD-03 | 3 | H | unit+api | Summary | Unspent ₹3,742; Overspent ₹1,216 |
| TC-BUD-04 | 3 | H | unit+api | Current month badge on 11-Nov-2026 | On November only |
| TC-BUD-05 | 3 | M | unit+api | Most headroom insight | INFO insight names Entertainment ₹1,900 and says "in rupees" |
| TC-BUD-06 | 3 | M | unit+api | Praise when an envelope is over | Not shown |
| TC-BUD-07 | 3 | M | unit+api | Copy last month into empty month | Limits copied; no overwrite |
| TC-BUD-08 | 3 | M | unit+api | Duplicate envelope | HTTP 409 |
| TC-BUD-09 | 3 | L | unit+api | Categories without budget | All unbudgeted listed with add |
| TC-BILL-01 | 4 | H | unit+api | Monthly bill due in 2 days | Due Soon |
| TC-BILL-02 | 4 | C | unit+api | Paid 17-Sep cycle, today 11-Nov | APP_TODAY=2026-11-11, bill next_due 2026-10-17 → OVERDUE; dashboard never says "All bills are paid" |
| TC-BILL-03 | 4 | C | unit+api | Mark as paid | Linked expense; due date +1 month |
| TC-BILL-04 | 4 | H | unit+api | Pay same cycle twice | HTTP 409 |
| TC-BILL-05 | 4 | M | unit+api | One-time bill paid | Becomes inactive |
| TC-BILL-06 | 4 | H | unit+api | Bill category | Real categories only; Subscriptions seeded |
| TC-BILL-07 | 4 | M | unit+api | Status tabs | Counts match statuses |
| TC-BILL-08 | 4 | M | unit+api | Total Unpaid card | Sum of unpaid due cycles |
| TC-GOAL-01 | 4 | H | unit+api | Create Bike Down Payment goal | 0%, 50 days left on 11-Nov |
| TC-GOAL-02 | 4 | C | unit+api | Pace with seed data | avgMonthlySavings ₹25,295.33 < required ₹60,000 → AT_RISK |
| TC-GOAL-03 | 4 | H | unit+api | Contribute ₹10,000 | 10%, history 1 |
| TC-GOAL-04 | 4 | M | unit+api | Contributions reach target | Completed |
| TC-GOAL-05 | 4 | M | unit+api | Target date passed | Overdue; Needs Attention |
| TC-GOAL-06 | 4 | L | unit+api | Edit and delete goal | Saved / removed |
| TC-DASH-01 | 3 | C | api+e2e | Totals with seed data | ₹75,886; ₹1,20,481; ₹44,595; 63.0% |
| TC-DASH-02 | 3 | H | api+e2e | Month selector = Nov 2026 | month=2026-11 → monthTotals 0/0; budget card shows Nov 2026 (no envelopes) |
| TC-DASH-03 | 3 | H | api+e2e | Expense breakdown | Top 6 + Others = 100% |
| TC-DASH-04 | 3 | M | api+e2e | Widget instances | No duplicates |
| TC-DASH-05 | 3 | M | api+e2e | Recent transactions | Last 10 by date |
| TC-DASH-06 | 3 | L | api+e2e | New user, no data | Empty states, no errors |
| TC-SET-01 | 5 | H | api+e2e | Export backup | JSON with all entities |
| TC-SET-02 | 5 | H | api+e2e | Restore valid backup | Data replaced |
| TC-SET-03 | 5 | H | api+e2e | Restore corrupted file | Error; data unchanged |
| TC-SET-04 | 5 | M | api+e2e | Restore prototype backup | Mapped correctly |
| TC-SET-05 | 5 | H | api+e2e | Clear finance data | Data removed; categories kept |
| TC-SET-06 | 5 | M | api+e2e | Reset to demo | Demo data loaded |
| TC-SET-07 | 5 | L | api+e2e | Health panel | API and DB Healthy |
| TC-SET-08 | 5 | M | api+e2e | Change password | Old password required; sessions revoked |
| TC-SEC-01 | 1–6 | C | api | Access another user's record | HTTP 404 |
| TC-SEC-02 | 1–6 | C | api | No token | HTTP 401 |
| TC-SEC-03 | 1–6 | H | api | SQL injection in search | Treated as text |
| TC-SEC-04 | 1–6 | H | api | Script in title | Rendered as text |
| TC-SEC-05 | 1–6 | M | api | Security headers | Present |
| TC-SEC-06 | 1–6 | M | api | Unknown origin | Rejected |
| TC-NF-01 | 5–6 | H | perf/e2e/a11y | Dashboard API, 10,000 rows | < 500 ms p95 |
| TC-NF-02 | 5–6 | M | perf/e2e/a11y | Load on 4G | First content < 2 s |
| TC-NF-03 | 5–6 | M | perf/e2e/a11y | 375 px layout | No horizontal scroll |
| TC-NF-04 | 5–6 | M | perf/e2e/a11y | Keyboard-only | All actions reachable |
| TC-NF-05 | 5–6 | M | perf/e2e/a11y | axe scan | No serious violations |
| TC-NF-06 | 5–6 | L | perf/e2e/a11y | Cross-browser | Consistent |

## Performance / non-functional details
- TC-NF-01: seed 10,000 transactions for one user; k6 or autocannon against `/dashboard/summary`; p95 < 500 ms on a dev laptop.
- TC-NF-03/04/05: Playwright at 375×812; keyboard-only flow (Tab/Enter/Esc) for Add Transaction; `@axe-core/playwright` no serious/critical violations on every page.
- E2E: use `page.clock.setFixedTime(new Date("2026-11-11T10:00:00+05:30"))` and run the API with APP_TODAY=2026-11-11.

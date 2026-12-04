# Sprint 5 — Settings, Responsive UI, Accessibility

Read docs/04 (Settings & health, prototype adapter), 05 (Settings, Layout,
Accessibility). Plan first.

## Scope
1. Backup (v3 JSON, rupees) and restore (validate with Zod, replace all user data
   in one transaction; invalid → 422 and nothing changes).
2. Prototype v2 adapter: STOP and ask the user to provide a sample backup file
   exported from the prototype's Settings → Export Backup. Build the mapping from
   that real file; add it as a test fixture (with personal data replaced).
3. Clear finance data (confirm "DELETE"), reset to demo (confirm "RESET", loads
   seed/reference-dataset.json for the current user).
4. System Health card (polls /health), Account card with Change Password and Sign Out.
5. Responsive pass at 375 / 768 / 1440 px: bottom nav, stacked cards, tables →
   card lists on mobile, no horizontal scroll.
6. Accessibility pass: labels, focus rings, dialog focus trap + Esc, status words,
   contrast; add @axe-core/playwright checks for every page.

## Acceptance tests
TC-SET-01 … TC-SET-08, TC-NF-03, TC-NF-04, TC-NF-05.

## Done when
Definition of done met; every page passes axe with no serious/critical issues.
Update PROGRESS.md.

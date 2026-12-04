# MoneyWise Build Kit for Claude Code

Everything Claude Code needs to build the MoneyWise full-stack app so that it
matches the internship report (EA2531201010069).

## What's inside
| Path | Purpose |
|---|---|
| CLAUDE.md | Loaded automatically by Claude Code every session: stack, rules, commands, definition of done |
| .claude/commands/sprint-1.md … sprint-6.md | Slash commands, one per sprint (report Chapter IV, 4.4) |
| .claude/commands/verify.md | `/verify` — checks the build against the 78 tests and reference figures |
| docs/01–07 | Architecture, business rules R1–R13, Prisma schema, API, UI spec, test matrix, defect guardrails |
| seed/reference-dataset.json | 39 transactions etc. that reproduce the report's figures exactly (checked) |
| reference-screens/ | The 12 prototype screenshots (email blurred) for visual reference |
| PROGRESS.md | Claude Code fills this in after each sprint |

## How to use
1. Install Node.js LTS, Docker Desktop and Git. Open Claude Code.
2. Create an empty folder `moneywise/`, copy ALL contents of this kit into it
   (including the hidden `.claude/` folder), then `git init`.
3. Open the folder in Claude Code and run `/sprint-1`.
   Review the plan it proposes, then let it build.
4. When it finishes, check PROGRESS.md and run the app (`npm run dev`).
   Then run `/sprint-2`, and so on through `/sprint-6`.
5. After each sprint (and at the end) run `/verify` and keep the report.
6. Sprint 5 will ask you for a sample backup file exported from the old
   prototype (Settings → Export Backup) so it can build the migration adapter.

Tip: start each sprint in a fresh Claude Code session so the context stays
clean; CLAUDE.md and the docs carry everything forward.

## After the build
Sprint 6 saves screenshots of the finished app in docs/screenshots/. Bring them
back to the chat to replace the prototype screenshots in the report, and paste
the `/verify` summary so the Testing chapter matches the real results.

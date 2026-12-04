#!/usr/bin/env bash
# docs/07 "Additional guardrails" — grep checks run in CI (`npm run guardrails`) and locally.
#   1. no `localStorage` in client/src (UI-preference key aside, none exists)
#   2. no parseFloat/toFixed in server services (money must stay integer paise)
#   3. no `new Date()` inside server/src/modules/**/service.ts (use today() from utils/clock.ts)
# Test files and comment-only lines are ignored.
set -uo pipefail
cd "$(dirname "$0")/.."
fail=0

# scan <description> <pattern> <file...>
scan() {
  local desc="$1" pattern="$2"; shift 2
  [ "$#" -eq 0 ] && return 0
  local hits
  hits=$(grep -nE "$pattern" "$@" 2>/dev/null \
    | grep -vE '^[^:]+:[0-9]+:[[:space:]]*(//|\*|/\*)' || true)
  if [ -n "$hits" ]; then
    echo "GUARDRAIL FAIL: $desc"
    echo "$hits"
    fail=1
  fi
}

client_files=$(find client/src -type f \( -name '*.ts' -o -name '*.tsx' \) \
  ! -name '*.test.*' ! -path '*/test/*' 2>/dev/null)
service_files=$(find server/src/modules -type f -name 'service.ts' 2>/dev/null)

# shellcheck disable=SC2086
scan "localStorage used in client/src" 'localStorage' $client_files
# shellcheck disable=SC2086
scan "parseFloat/toFixed in a server service" 'parseFloat|toFixed' $service_files
# shellcheck disable=SC2086
scan "new Date() in a server service (use today())" 'new Date\(' $service_files

if [ "$fail" -eq 0 ]; then echo "guardrails: OK"; fi
exit "$fail"

#!/usr/bin/env bash
# Local Postgres setup for machines without Docker (mirrors docker-compose.yml).
# Idempotent: creates role `moneywise` and databases `moneywise`, `moneywise_test`.
set -euo pipefail

PSQL="${PSQL:-psql}"
if ! command -v "$PSQL" >/dev/null 2>&1; then
  PG_BIN="$(brew --prefix postgresql@16 2>/dev/null)/bin"
  PSQL="$PG_BIN/psql"
fi

run() { "$PSQL" -h localhost -p 5432 -d postgres -v ON_ERROR_STOP=1 -tAc "$1"; }

if [ -z "$(run "SELECT 1 FROM pg_roles WHERE rolname='moneywise'")" ]; then
  run "CREATE ROLE moneywise LOGIN PASSWORD 'moneywise' CREATEDB"
fi
for db in moneywise moneywise_test; do
  if [ -z "$(run "SELECT 1 FROM pg_database WHERE datname='$db'")" ]; then
    run "CREATE DATABASE $db OWNER moneywise"
  fi
done
echo "Postgres ready: moneywise, moneywise_test"

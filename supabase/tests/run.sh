#!/usr/bin/env bash
# Runs the database tests against throwaway local Postgres databases, one per
# *_test.sql file. Usage: supabase/tests/run.sh
# Needs psql and a running Postgres (set PGHOST, PGUSER, ... if not local).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
for t in "$here"/*_test.sql; do
  db="cadetcadre_test_$$"
  createdb "$db"
  psql_q() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
  echo "== $(basename "$t")"
  psql_q -f "$here/local_shim.sql"
  for m in "$here"/../migrations/*.sql; do psql_q -f "$m"; done
  psql_q -o /dev/null -f "$here/helpers.sql"
  set +e
  psql_q -o /dev/null -f "$t" 2>&1 | sed -n "s/^psql:.*NOTICE:  //p; /ERROR/p"
  status=${PIPESTATUS[0]}
  set -e
  dropdb --if-exists "$db"
  [ "$status" -eq 0 ] || { echo "FAILED: $(basename "$t")"; exit 1; }
done
echo "All database tests passed."

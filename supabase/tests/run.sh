#!/usr/bin/env bash
# Runs the database security tests against a throwaway local Postgres database.
# Usage: supabase/tests/run.sh   (needs psql and a running Postgres; set PG* env vars if not local)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
db="cadetcadre_test_$$"
createdb "$db"
trap 'dropdb --if-exists "$db"' EXIT
psql_q() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
psql_q -f "$here/local_shim.sql"
for m in "$here"/../migrations/*.sql; do psql_q -f "$m"; done
psql_q -o /dev/null -f "$here/tenancy_test.sql" 2>&1 | sed -n "s/^psql:.*NOTICE:  //p; /ERROR/p"
[ "${PIPESTATUS[0]}" -eq 0 ]
echo "All tenancy tests passed."

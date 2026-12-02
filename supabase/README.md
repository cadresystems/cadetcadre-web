# CadetCadre database (Supabase / Postgres)

`migrations/` holds the schema, applied in filename order. Every table of school
data has a `school_id`, and row-level security limits each account to its own
school. District members get read-only access to their district's schools;
platform admins (Cadre Systems) see everything.

The rules are ported from the PBHS `firestore.rules`. Role levels live in the
`roles` table and must match `ROLE_HIERARCHY` in `src/constants.js`.

## Tests

```
supabase/tests/run.sh
```

Needs `psql` and a running Postgres (set `PGHOST`, `PGUSER`, … if it isn't
local). It creates a throwaway database, adds a small stand-in for Supabase's
`auth` schema (`tests/local_shim.sql`), applies the migrations and runs
`tests/tenancy_test.sql`. CI runs the same script on every pull request.

## Applying to Supabase

Once the Supabase project exists: `supabase link --project-ref <ref>` then
`supabase db push`. Never apply `tests/local_shim.sql` to a real project.

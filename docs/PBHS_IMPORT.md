# Importing PBHS (or any Firestore school) into CadetCadre

CadetCadre schools start empty. This importer copies a school's data out of the
old Firebase site (Firestore) into that school's tables in Supabase. PBHS is the
first school to use it, but nothing in it is PBHS-specific.

It runs in three steps, all by hand, because they need keys only the owner has:

1. **Export** Firestore and the Firebase Auth account list to one JSON file.
2. **Build** SQL files from that JSON (on your computer, no network).
3. **Load** the SQL into Supabase (SQL editor or `psql`), which stages the
   documents and then runs `importer.run(...)` to map them onto the tables.

It is safe to run again: a second run updates the rows the first one made
instead of adding copies.

## What you need

- The school already exists in CadetCadre (owner console or school signup) and
  you know its slug, for example `pbhs`.
- A Firebase service account key for the PBHS project: Firebase console >
  Project settings > Service accounts > Generate new private key. Keep this
  file private and delete it when you're done.
- Node 20+ and this repo checked out (`npm ci`).

## 1. Export from Firebase

```sh
npm install --no-save firebase-admin
node scripts/firestore-import/export-firestore.mjs --credentials ~/Downloads/pbhs-service-account.json --out pbhs-export.json
```

This only reads from Firebase. It writes every document (subcollections too)
and every Firebase Auth user's uid, email and display name. Passwords are not
exported, and can't be.

An export made with `node-firestore-import-export` (`__collections__` format)
also works, but without the Firebase Auth list, so only people who have a
`users` document with an email can be re-linked.

## 2. Build the SQL

```sh
node scripts/firestore-import/build-sql.mjs pbhs-export.json --school pbhs
```

It prints how many documents each collection has, and writes `import-sql/`:

| File | What it does |
|---|---|
| `01-stage.sql`, `02-stage.sql`, ... | Store the raw documents in `importer.docs` (nothing visible changes yet) |
| `99-run.sql` | Maps the staged documents onto the school's tables and lists any problems |
| `all.sql` | All of the above in one transaction, for `psql` |

Options: `--mode insert_missing` (see below), `--tz` (default
`America/New_York`), `--chunk-kb` (size of each staging file, default 800; use
a smaller number if the SQL editor rejects a file).

## 3. Load it into Supabase

**SQL editor:** open each `NN-stage.sql` file in order, paste it into Supabase >
SQL editor, and run it. Then run `99-run.sql`. Staging the same file twice is
harmless.

**psql** (faster for big exports): copy the connection string from Supabase >
Connect (session pooler), then

```sh
psql "postgresql://postgres.<ref>:<password>@<host>:5432/postgres" -f import-sql/all.sql
```

Either way, the run prints a summary: per collection, how many rows were
`imported` and how many `failed`, plus counts of `warnings` and `errors`. The
second result lists the problems. Every message is kept in `importer.log`.

When you're done, delete `pbhs-export.json`, `import-sql/` and the service
account key. They hold cadet data (`.gitignore` already keeps them out of git).

## How documents map to tables

The rules from [SUPABASE_PORTING.md](SUPABASE_PORTING.md):

- Collection `fooBar` goes to table `foo_bar`; field `fullName` goes to column
  `full_name`. `settings/{key}` goes to `school_settings` and
  `pageContent/{key}` to `page_content`. `specialTeams/{id}/results` goes to
  `special_team_results.team_id`.
- Known renames live in `importer.field_renames` (`linkedUid` to
  `linked_user_id`, `formSubmissions.rosterDocId` to `roster_id`, ...).
- Fields with no column are reported once per collection ("fields with no
  column ... (not imported)") and left out.
- Values are converted to the column type. Firestore Timestamps become
  `timestamptz`; a Timestamp in a `date` column becomes that day in `--tz`. A
  value that can't be converted (like `"n/a"` in a number column) is left empty
  and reported as a warning.
- Each document gets a fixed uuid from the school and its path. References to
  other documents (`rosterDocId`, `eventId`, ids used as keys inside json such
  as attendance records, and ids inside keys like `1_<rosterId>`) are switched
  to the new uuids. A reference to a document that wasn't exported is left
  empty with a warning.
- Tables with a `key` column use the document id as the key. If the school
  already has a row with that key (for example a leadership slot), that row is
  updated instead of adding a second one.
- Rows that can't be saved (a required field is missing, for example) are
  counted as `failed` and logged; the rest of the import still goes in.

Not imported:

- `users`: accounts can't be moved (see below). They're kept in
  `importer.users` for re-linking.
- `conversations` and their `messages`: private messages between PBHS accounts.
- Any collection with no matching table (reported as `skipped`).
- Files stay where they are. Fields like `fileUrl` and `photoUrl` still point
  at Firebase Storage or Cloudinary, so keep those up until the files are moved
  to R2.

## Accounts: cadets sign up again

Firebase Auth accounts can't be copied to Supabase in a way that keeps
passwords working, so **every cadet and instructor signs up again** on
CadetCadre with the school's signup code, **using the same email they used on
the PBHS site**. Nothing else is needed from them.

Behind the scenes, every field that held a Firebase uid (a roster entry's linked
account, who submitted service hours, team commanders, ...) is left empty by the
import and remembered in `importer.user_refs`. When an admin **approves** a new
account whose email matches a PBHS account at the same school,
`importer.claim()` fills those fields with the new account. Their roster entry,
service hours, uniform requests, scores and so on are theirs again right away.

- Approval is the identity check: the email alone is never enough, and an
  account is only matched to PBHS records at its own school.
- Accounts that were already approved before the import (like the SAI's) are
  re-linked at the end of every run.
- Roles are not copied. The approving admin sets the role as usual.
- To see who still needs to sign up:

  ```sql
  select email, full_name, role, company
    from importer.unclaimed_accounts
   where school_id = (select id from public.schools where slug = 'pbhs')
   order by company, full_name;
  ```

Invite links were the other option. We chose re-registration because it is the
normal CadetCadre signup flow (school code, then admin approval), needs no
email sending set up for the import, and keeps the approval step as the check
that the right person gets the records.

## Running it again

- **Before PBHS switches over** (the old site is still in use): export, build
  and load again as often as you like. The default mode, `refresh`, overwrites
  imported rows with the newer export. Rows created in CadetCadre are never
  touched.
- **After switching over**, people edit data in CadetCadre, and a `refresh`
  would overwrite those edits on imported rows. If you must load late changes,
  build with `--mode insert_missing`, which only adds documents that aren't
  there yet.
- Clear the staged documents once you're done (re-linking keeps working):

  ```sql
  select importer.clear_staging((select id from public.schools where slug = 'pbhs'));
  ```

## Security

The `importer` schema is private to the database owner. The app, the API and
signed-in users can't read it or call its functions; only the SQL editor or a
`psql` session as `postgres` can. The only part that runs from the app is the
trigger on `profiles` that calls `importer.claim()` when an account is approved.

## Tests

- `supabase/tests/firestore_import_test.sql` (database: mapping, re-runs,
  re-linking, access) runs with `supabase/tests/run.sh`.
- `scripts/firestore-import/lib.test.mjs` (export formats and SQL building)
  runs with `npm test`.

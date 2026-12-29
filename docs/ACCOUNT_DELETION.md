# Account deletion

How a person's data is really deleted, what stays, and what to do after
restoring a backup.

## The flow

1. The person asks in My Profile → Request account deletion (`deletion_requests`).
2. A CadetCadre admin opens `/admin/platform` → Deletions and presses **Approve
   and delete**. It happens right away. There is no grace period or undo
   (Arthuro's decision, 2026-12-29).
3. The Worker (`delete-account` in `worker/api/admin-update-account.js`) checks
   permission, then `worker/lib/erase.js`:
   - runs `erase_person()` in the database, one transaction, service role only;
   - deletes their files from R2;
   - writes `erasures/<account id>.json` to R2: random ids, no name or email.
4. They get an email that it's done, if Resend is set up.

School staff who remove a member or deny a sign-up use the same code.
**Mark done** deletes nothing; it's for data that was removed another way.

## What is deleted

| | Default | "Also delete the school's records" |
|---|---|---|
| Login, password, two-step, sessions, sign-in log | Deleted | Deleted |
| Profile, contact details, photo, uniform sizes, private files | Deleted | Deleted |
| Messages they sent, poll and form answers | Deleted | Deleted |
| Roster entry, attendance, awards, service hours | Kept, unlinked | Deleted |
| Their name elsewhere in the school's data | Kept | Replaced with "Deleted member" |

Student records belong to the school under FERPA, so the second option is only
for when the school agreed. If someone else at the school has the same name,
the name is left in free text and the admin is told to check by hand.

The finished request keeps the school, dates and what was deleted. The email
and reason are cleared.

If storage is down, nothing is deleted. If it fails halfway, the daily cron
deletes the remaining files.

## Not covered

- Copies of form messages in our Gmail inbox, and Resend's email log. Delete
  those by hand if the person asks for them.
- Sentry and PostHog store only the account id; they expire on their own there.
- A Google Sheet a school connected for its meeting log. That's the school's.

## After restoring a database backup

**Every time**, open `/admin/platform` → Deletions → "Restored a database
backup?" → **Repeat past deletions**. The restore brings back everyone deleted
since that backup; this deletes them again from the list in R2.

R2 files aren't in Supabase's backups, so deleted files don't come back.

## Backups and "cryptographic erasure" (decided for later)

The idea: encrypt each person's data with their own key and destroy the key on
deletion, so that copies in old backups can't be read.

We don't do it now, because:

- Names and emails are searched, sorted, matched and copied by the database
  itself (row-level security, triggers, roster linking). The database can't do
  that on values only the Worker can read, so most pages and rules would have to
  be rebuilt around the Worker.
- Keys kept in the same database would be in the same backups. They would need
  separate storage with its own backup, and losing them loses everyone's data.
- Supabase's daily backups expire by themselves: 7 days on Pro, 14 on Team, up
  to 30 on Enterprise (https://supabase.com/docs/guides/platform/backups). The
  privacy policy says 90 at most.

The list in R2 covers the real risk, which is a restore bringing people back.
California's rules, for example, let backups wait until they are restored or
next used (11 CCR 7022(d)) and allow a record kept to keep data deleted
(7022(e)). A lawyer should confirm this for the states we sell in.

If a contract ever requires it, start with fields the database never searches:

1. Private files (DD 3200, certificates): encrypt in the Worker with a key per
   person.
2. Phone numbers and free-text notes, read and written through the Worker.
3. Keep the per-person keys outside Supabase, wrapped by a Worker secret, and
   delete the key in `erasePerson()`.
4. Leave names and emails out unless the contract demands them.

Tests: `supabase/tests/erase_person_test.sql`, `worker/worker.test.js`.

# Personal data

What personal data the site holds, where, who can see it and how it's deleted.
The public version is the privacy policy (`src/platform/legal/privacy.js`);
change both together.

## What and where

| Data | Where | Why |
|---|---|---|
| Name, email, role, rank, position, company | `profiles`, `roster` | Who someone is in the unit |
| Phone (optional, unless two-step uses it) | `profiles`, Supabase Auth | Contact, text codes |
| Gender, uniform sizes and requests | `profiles.extra`, `uniform_sizes`, `uniform_requests` | Uniforms |
| Attendance, awards, service hours, certifications | their own tables, per school | School records |
| Photos | R2, `<school id>/media/` | Public pages, profile |
| Certificates, DD 3200 and other private files | R2, `private/`, `<school id>/cadet-documents/` | Only through checked, expiring links |
| Contact and school request forms | `contact_messages`, school request tables, our Gmail inbox | Answering people |

Not collected: Social Security number, home address, payment details. The birth
date asked at sign-up is checked in the browser and never sent or stored; only
"13 or older" is.

Every company that handles data for us is listed in the privacy policy. Add a
new one there in the same pull request that starts using it.

## Who can see it

Row-level security in `supabase/migrations`, not the pages, decides. Data is
separated by school; roles add permissions (`docs/SCHOOL_SETUP.md`); anyone who
can see other people's data needs two-step verification. District staff:
`docs/DISTRICT_PORTAL.md`.

## Under 13

Sign-up asks for the birth date first. Under 13 can't create an account, and
the database refuses a sign-up without the "13 or older" flag
(`20261229041000_age_check.sql`).

## Deletion and backups

See `docs/ACCOUNT_DELETION.md`. There is no automatic clean-up of graduated
cadets; schools remove them.

## Licenses

`npm run build` writes `/licenses.txt` and fails if a shipped package has a
license that isn't cleared (`scripts/licenses.mjs`).

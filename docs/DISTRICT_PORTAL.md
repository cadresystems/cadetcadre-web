# District staff portal (/admin/district)

A full portal, with the same navy sidebar as a school's portal, for the people
of a JROTC **district** or **regiment** (same tier): its Commander
(`network_admin`), Military Property Custodian (`network_mpc`) and Staff
(`network_staff`), from `network_members`. People on a level above (a brigade)
reach it too, like the rest of the network functions. It works for accounts
with no school profile. `/admin/network` (totals, units, join code, people,
property) stays as it is and links here.

| Path | Page |
|---|---|
| `/admin/district` | Overview: schools, instructors, PLC groups, district staff |
| `/admin/district/schools` | Every school under the district, and Visit (below) |
| `/admin/district/plcs` | PLC groups, who isn't in one yet, New group (Commander) |
| `/admin/district/plcs/:id` | One group: leader, people, meetings, attendance, notes |
| `/admin/district/dd3200` | Every instructor's newest DD 3200, who's missing one |
| `/admin/plc` (school portal) | My PLC: the groups an instructor leads or is in |
| `/admin/dd3200` (school portal) | My DD 3200: upload, view, delete your own |

Code: `src/district/` (layout, context, pages, `districts.js` helpers with
tests), `src/pages/MyPlc.jsx`. A person on more than one district picks it in
the sidebar (`?n=<id>` opens one).

"Instructor" everywhere here means an approved account with an instructor role
(level 95+: SAI, AI, DAI) at a school whose JROTC unit is linked (active) to the
district or a level under it.

## Visiting a school

Migration `20261222203724_district_school_visit.sql`, tests
`supabase/tests/district_school_visit_test.sql`, code `src/lib/visit.js`,
`src/components/VisitBanner.jsx`, `src/pages/VisitHome.jsx`.

From **Schools**, **Visit** opens that school's portal with the records and
pages its SAI has. The school doesn't approve it and can't turn it off
(Arthuro, 2026-12-22: the same as JUMS).

- **Who:** the Commander, MPC and Staff of the district or regiment itself, and
  CadetCadre admins. Not people on a level above it (a brigade).
- **View only.** Buttons are still there, but nothing saves.
- **One school, JROTC only:** clubs, other schools and the visitor's own school
  stay out. Private messages between other people stay private, as they are for
  the SAI. DD 3200s and certifications stay on their district pages.
- **Logged:** each visit shows in the unit's network activity (Unit Settings >
  Unit info). A visit lasts up to 12 hours, and stops at once if the person
  leaves the district or the school is unlinked.

How it works: `visit_school()` checks and records the visit. The browser then
sends `x-visit-school` with each request; `app.check_request()` re-checks it,
makes the transaction read-only and sets `app.visiting()`. `app.my_school_id()`,
`my_level()`, `my_role()` and the other identity helpers then answer as the
school's SAI, so policies built on them need nothing extra. A new table with a
`school_id` should also get the restrictive `visit_one_school` policy. Code
that writes on its own when a page opens should skip it when `getVisit()` is
set. Live updates don't reach a visitor; reloading the page does.

## PLCs (Professional Learning Communities)

Migration `20261221040000_district_plcs.sql`, tests
`supabase/tests/district_plcs_test.sql`.

- The **Commander** creates groups (Group A, B, C... suggested), renames and
  deletes them, puts instructors from different schools in them and picks or
  changes each group's **leader**: an instructor or one of the district's own
  people. An instructor is in one group per district; adding them to another
  moves them (`plc_add_members`).
- The **leader** (and the Commander) records meetings: date, topic, attendance
  (present / absent / excused, for the leader and members) and notes.
- **MPC and Staff** see every group, meeting and note.
- **Members** see their group, its people, meetings, attendance and notes from
  their school portal (My PLC), read-only.
- Tables: `plc_groups`, `plc_members`, `plc_meetings`, `plc_attendance`, with
  row-level security and the two-step rule. Names come from
  `district_instructors()`, `plc_groups_overview()`, `plc_group_people()` and
  `my_plcs()`, because instructors can't read other schools' profiles.

## DD 3200

Migration `20261221050000_dd3200_private_files.sql`, tests
`supabase/tests/dd3200_test.sql`.

- Instructors (level 95+) upload their own (PDF, JPEG or PNG, 10 MB). Every
  upload is kept; the newest is current. They can delete their own.
- Only the instructor and the Commander, MPC and Staff of a district (or a level
  above it) that the instructor's school is under can see or open it. Not other
  instructors, cadets, or CadetCadre platform admins.

## Certifications

Migration `20261221070000_district_certifications.sql`, tests
`supabase/tests/certifications_test.sql`. Instructor page
`/admin/certifications` (level 95+), district page
`/admin/district/certifications`.

- Two types: First Aid / CPR / AED (`first_aid`, every branch) and the Good
  Teacher Certificate (`good_teacher`, Army schools only; the database refuses
  it for other branches). Each upload has an expiration date (and an optional
  issue date) and goes through the private-file path as kind `cert`.
- Same visibility as the DD 3200: the instructor and their district's people.
- Every upload is kept. The current certificate of a type is the one that
  expires last, so a renewal replaces the old one.
- Reminder emails: the Worker's daily cron (`worker/api/cert-reminders.js`,
  same trigger as the activity digest, 10:00 UTC) asks `cert_reminders_due()`
  for current certificates expiring within 90 days, then within 30 days, and
  emails the instructor and the Commander, MPC and Staff of each district or
  regiment over their school (not brigade or national). Sent reminders are
  recorded (`mark_cert_reminded`) so each goes out once; a failed send is
  retried the next day. A certificate uploaded with 30 days or less left gets
  only the 30-day email. Needs `RESEND_API_KEY`. To run it by hand:
  `POST /api/cert-reminders {"secret": "<CRON_SECRET>"}`.

## Army annual compliance checklist

Migration `20261221080000_army_compliance.sql`, tests
`supabase/tests/compliance_test.sql`. District page `/admin/district/compliance`
(Unit progress and Items tabs, one unit at `/admin/district/compliance/<school>`),
unit page `/admin/compliance`.

- One checklist per Army unit per school year (`school_year` = the year it
  starts, July to June). The district's people set the year's items
  (`compliance_items`: section, title, details, who checks it off) and can add
  items any time; an empty year offers to copy last year's items. Every Army
  unit under the district starts the year blank.
- Who checks an item off: `unit` (the unit's SAI and AI, and roles with the new
  `work_compliance` permission; Battalion Commander has it through
  Administrator, and instructors can give it to other roles in Roles &
  Permissions), `district` (the Commander, MPC or Staff), or `either`.
- Answers (`compliance_checks`, one per item per unit) hold done, a note, and
  who checked it and when. Units see only their own; the district sees all of
  its Army units' answers and progress (`district_compliance`). Non-Army units
  get no checklist. Deleting an item deletes its answers.

## Policy letters and MOIs

Migration `20261221090000_district_policies.sql`, tests
`supabase/tests/district_policies_test.sql`. District page
`/admin/district/policies`, school page `/admin/policies` ("District Policies"
in the sidebar once the district has shared something with the viewer).

- The district's Commander (the DAI) uploads PDFs (20 MB) as policy letters or
  MOIs, with an optional number. Each document has a visibility: Everyone
  (cadets and instructors at schools under the district), Instructors only
  (level 95+) or SAI only (level 100+). The district's own people see all.
- A new upload becomes version N+1 and the current version; earlier versions
  are kept. The Commander can make an earlier version current again or delete
  one (the newest left takes over). Schools only ever see and open the current
  version; the district sees the whole history.
- Files use the private-file path (kind `district_doc`, PDF only).

## Private files

Personnel files never get a shareable link. `PUT /api/private-file?kind=...`
stores the file in R2 at `private/<uploader id>/<kind>/<random>`; the row may
only point at the uploader's own keys. To open one, the page calls
`private_file_ticket(kind, id)`, which reads the row with the caller's own
row-level security and returns a one-time ticket good for 2 minutes;
`GET /api/private-file?t=<ticket>` trades it for the file. `/files/` never
serves `private/` keys. Code: `worker/api/private-file.js`,
`src/lib/privateFiles.js`. Deleting a row leaves the R2 object (cleanup later).


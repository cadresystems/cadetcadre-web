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
| `/admin/district/plcs` | PLC groups, who isn't in one yet, New group (Commander) |
| `/admin/district/plcs/:id` | One group: leader, people, meetings, attendance, notes |
| `/admin/plc` (school portal) | My PLC: the groups an instructor leads or is in |

Code: `src/district/` (layout, context, pages, `districts.js` helpers with
tests), `src/pages/MyPlc.jsx`. A person on more than one district picks it in
the sidebar (`?n=<id>` opens one).

"Instructor" everywhere here means an approved account with an instructor role
(level 95+: SAI, AI, DAI) at a school whose JROTC unit is linked (active) to the
district or a level under it.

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

## Coming in the next parts

DD 3200 uploads, certifications with 90 / 30 day reminder emails, the Army
annual compliance checklist, and policy letters and DAI MOIs with versions.

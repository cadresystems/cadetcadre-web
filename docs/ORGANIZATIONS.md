# Organizations

> **ClubCadre portal (2026-12-21):** clubs now have their own portal at
> `app.clubcadre.com` (and `/club` on cadetcadre.com). See docs/CLUBCADRE.md.
>
> **Clubs are not part of CadetCadre (2026-12-21).** Clubs belong to a
> separate product, ClubCadre (coming 2027). The CadetCadre portal shows only
> the school's JROTC unit: no Clubs page, no club pages, no Club member
> sign-up, no School admins tab. The sidebar switcher shows the unit; the
> user's clubs and "Join or browse clubs" link out to clubcadre.com. `/admin/organizations` now redirects
> to Unit Settings (`/admin/unit`), which keeps the JROTC unit's name, yearly
> service-hour goal and brigade link. The database below (organizations,
> memberships, school_admins, club tables and policies) is unchanged and kept
> for ClubCadre. The removed club pages (Clubs, Club Home, Club calendar,
> switcher) are in git history before this change.

A school runs many student organizations: its JROTC program, NHS, Key Club,
Robotics and so on. A student has one account at their school and can belong
to several organizations, with a different role in each.

```
schools ─┬─ organizations (template: jrotc | club)
         │     └─ memberships (user_id, role, status, title)
         ├─ school_admins (people who run clubs without a JROTC role)
         └─ profiles (one per account)
```

## Templates and roles

`org_templates` describes each kind of organization: its words
(`terminology`: member, group, leader…), the features it starts with
(`modules`) and the role a new member gets (`base_role`). `org_roles` holds the
roles of each template on one level scale, so every permission check is a
number, like the JROTC rules already are.

| Template | Roles (level) |
|---|---|
| `jrotc` | Exactly `public.roles` / `ROLE_HIERARCHY`: SAI 100 … Cadet 1 |
| `club` | Adviser 100, Co-Adviser 95, President 80, Vice President 75, Secretary / Treasurer / Officer 70, Committee Chair 45, Member 1 |

Common thresholds: **70** leaders run membership and approve things,
**80** leaders edit the organization's settings. Levels never carry from one
organization to another.

## Chain of command: buying is not seeing

Who pays for or administers the platform does not decide who sees an
organization's records. Every organization's records are visible only through
its own roles:

| Account | JROTC records | Club records |
|---|---|---|
| JROTC roles (SAI, AI, cadet staff by level) | Yes, by existing levels | Only clubs they are a member of, by their club role |
| Club roles (adviser, officers, members) | Only as a JROTC member, by JROTC level | Their own club only |
| School admin (`school_admins` row) | **No** | All clubs at the school: create, archive, appoint, oversee |
| District admin / viewer | **No** | Read-only, clubs in the district |
| JROTC district account (`district_members.role = 'jrotc_district'`, e.g. a DAI) | Read-only, JROTC in the district | **No** |
| CadetCadre platform admins | Read (support) | Read (support) |

A JROTC SAI is not a school admin because of their rank. School admins are
appointed by platform admins (console > School admins, which also shows schools
with no admin) or by existing school admins (Clubs page > School admins), with
`add_school_admin(school, email, title)` / `remove_school_admin(school, user)`;
`school_admin_list(school)` lists them. The person needs an account: one with
no profile yet gets a club-only staff profile at the school
(`extra.accountType = 'school_admin'`); one at another school is refused. A
school keeps at least one admin unless a platform admin removes the last.
`supabase/tests/chain_of_command_test.sql` checks this table.

An organization can override words (`terminology`), switch features
(`modules`, null = the template's list) and keep settings such as
`{"service_hours": {"required": 20}}`.

## Who can do what

| Action | Who |
|---|---|
| See a school's organizations | Anyone with an account at the school; district; platform |
| Create, archive, delete a club; appoint its adviser | School admins (`school_admins` row); never the JROTC program |
| Create the JROTC program | The system (one per school) |
| Edit an organization's name, words, modules, settings, join policy | Its members at 80+; school admins for clubs |
| Ask to join | Anyone at the school, unless the club is invite-only. `open` clubs accept at once; `request` clubs leave it pending |
| Approve, add, change or remove members | Members at 70+, only for roles below their own level; school admins for anyone in a club |
| Leave | The member themselves (status `left`); they can ask to rejoin later |
| Read members and requests | Active members see active members; leaders 70+ also see requests and emails; oversight (see the chain of command table) reads all |

## SQL helpers

Use these in policies for organization-scoped tables, the same way
`app.in_school` is used for school-scoped ones:

| Helper | Meaning |
|---|---|
| `app.in_org(org_id, N)` | Caller is an active member at level N or above (account not suspended, organization and school active) |
| `app.my_org_level(org_id)` / `app.my_org_role(org_id)` | Caller's level / role (0 / null if not active) |
| `app.org_oversight(org_id)` | Read-only oversight: JROTC district account for JROTC; school admin or district admin/viewer for clubs; platform admin |
| `app.can_admin_org(org_id)` | School admin of a club's school (never JROTC) |
| `app.is_school_admin(school_id)` | A `school_admins` row (no JROTC rank implies it) |
| `app.district_can_read(school_id)` | JROTC district account only (used by every JROTC policy) |
| `app.org_school_id(org_id)` | The organization's school |

The app calls `my_organizations()` (my organizations with role, level, words,
modules and settings), `org_members(org_id)` (member list with names, since
club members can't read `profiles`) and `create_organization(name, template,
slug, adviser)`.

## Rollout

1. **Schema** (this): templates, organizations, memberships, school admins, helpers. Nothing existing changes.
2. **JROTC as an organization**: every school gets a `jrotc` organization (made by a trigger on `schools`; invite only, its address and status are fixed). Each profile has a matching membership kept in step by a trigger on `profiles` (role, approved → active, suspended → suspended), so `in_org(jrotc, N)` always equals `in_school(school, N)`. JROTC memberships can't be edited directly; use the Users page. A profile with `extra.jrotc = false` (a club-only account) gets none. Every JROTC table has a required `organization_id` that the database always fills with the school's JROTC organization; it can't be updated, and `toRow()` never sends it. JROTC screens and policies keep working unchanged.
3. **Service hours for any organization**: `service_hours.organization_id` is any organization at the school (JROTC when left out). Rules live in `organizations.settings.service_hours` (`required`, `year_start` "MM-DD", `submit_level`); JROTC defaults to 45+ logging, clubs to every member logging. Reviewing needs the role's "Log and approve service hours" permission (docs/SCHOOL_SETUP.md); `approve_level` is no longer used. Nobody reviews their own hours; members can withdraw pending entries and keep seeing their hours after leaving. `org_hours_summary(org)` gives reviewers per-member totals. Pages: `/admin/service-hours` (organization switcher, member totals, CSV export) and `/admin/organizations` ("Clubs": join, leave, approve requests, set roles, settings, create a club). Both open for accounts not yet approved for JROTC (`clubRoute`), since RLS limits them to their own organizations.
4. **Club-only sign-up**: club leaders (80+) or school admins set a club sign-up code on the Clubs page (`set_org_signup_code`, stored hashed in `org_signup_codes`). On Sign up > Club member (`/admin/signup?type=club`), a student picks their school and enters that code (`check_club_code` names the club). The sign-up trigger creates a club-only profile (`extra.jrotc = false`) and a join request (active at once for open clubs). Club-only accounts are sent to the Clubs and Service Hours pages, never show up in JROTC user/roster pages, and can't be approved into JROTC there.
5. **Club calendar and attendance**: each club has its own calendar (`org_events`) and attendance (`org_attendance`, one row per member per event; statuses present, late, excused, absent). JROTC keeps its own `events` / `attendance` tables and pages, and club events can't be filed under the JROTC organization. Roles with "Create and edit events" add, edit, cancel and delete events; roles with "Take attendance" or "Create and edit events" take attendance and see totals (docs/SCHOOL_SETUP.md; `settings.events.manage_level` is no longer used) (`org_attendance_summary(org)`, this school year, CSV export). During a meeting a leader opens self check-in (`open_event_checkin`, 6-character code, 20 minutes in the app) and members enter the code (`check_in_event`; late after the first 10 minutes). Members see the calendar and their own attendance (still after leaving). School admins and district admins/viewers read; other clubs and JROTC staff see nothing. Network dashboards now show a club attendance rate too. Page: `/admin/club/events` (the club picked in the organization switcher). Tests: `supabase/tests/club_events_test.sql`.
6. **Organization switcher**: the top of the portal sidebar lists the person's organizations (JROTC first, then clubs; pending requests show greyed out). The pick is saved per account on the device (`src/contexts/OrgContext.jsx`, rules in `src/lib/orgSwitch.js`) and read with `useActiveOrg()`. JROTC keeps the battalion nav and lands on My Record; a club shows the club nav (Club home `/admin/club`, Calendar when the `events` module is on, Service hours, All clubs) and lands on Club home. Service Hours on its own page follows the pick; inside the JROTC staff hub it stays on JROTC. Opening a JROTC page while a club is picked switches back to JROTC; shared pages (service hours, club calendar, clubs, profile, version history) keep the pick. Club-only accounts always get the club nav. The switcher only changes what screens show: what anyone can read is still decided by row-level security, so the JROTC wall is unchanged.
7. Later: move JROTC policies from `in_school` to `in_org`, groups (`org_units`) instead of the company/platoon/squad text columns.

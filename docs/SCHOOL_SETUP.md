# School setup wizard and role permissions

## The wizard (`/admin/setup`, `src/pages/SchoolSetup.jsx`)

A new school's portal stays closed until its setup is finished
(`schools.setup_completed_at`). Order for a new instructor:

1. Request your school (cadetcadre.com/request), CadetCadre approves it.
2. First sign-in: welcome steps (terms, two-step).
3. **Setup wizard** (`SetupGate` in `src/platform/PortalGate.jsx` sends them there).
4. The portal opens for everyone at the school.

Steps: School info (name, short name, logo, accent color, description,
address, contact email, phone, website) -> Units (a JROTC unit's setup
covers only the unit: companies, and roles/features of the JROTC program; a
school without JROTC sets up its clubs here instead. Clubs are not part of
CadetCadre; they move to ClubCadre) -> Roles -> Features ->
Cadets -> Done.
Cadets asks instructors for the unit access code (stored only as its SHA-256
in setting `signupCode`; required on first setup so cadets can join) and shows
the sign-up link `cadetcadre.com/admin/signup?unit=<slug>`, which preselects the
school. A school site's sign-up link adds `?unit=` on its way to the platform.
Each step saves as it goes. Others at the school who sign in before it's
finished see "Your school is getting set up". Schools that existed before
this change count as set up.

## After setup: Unit Settings (`/admin/unit`, `src/pages/UnitSettings.jsx`)

Setup runs once. When a school is set up (and looked over, if CadetCadre did
it), `/admin/setup` redirects to Unit Settings, where each part is a section
with its own save (`?section=`). `/admin/roles` redirects to the Roles section.
The wizard and Unit Settings share the same sections
(`src/components/SetupPanels.jsx`).

| Section | Who sees it |
|---|---|
| Unit info: school profile | Instructors, school admins |
| Unit info: JROTC program name, yearly service-hour goal | "Manage settings" |
| Companies (Clubs for a school without JROTC), Features, Cadet sign-up | Instructors, school admins |
| Roles & permissions | Instructors, school admins, "Manage roles" |
| Unit info: network join code (brigade, region, district) | Instructors (95+) |

Reset a school to see the wizard again (SQL editor):
`update schools set setup_completed_at = null where slug = 'test-school';`

## Roles (`organization_roles`)

Every organization (the JROTC program and each club) has its own copy of its
template's roles, seeded when the organization is created, plus custom ones.

| Rule | Where |
|---|---|
| Built-in roles: rename, change permissions, turn off / on; never delete | `save_org_role` |
| Custom roles: add (ranked the same as a built-in role, level 1-99), delete when nobody holds them | `add_org_role`, `delete_org_role` |
| 95+ roles (instructors, advisers) and the base role (Cadet, Member) can't be turned off; 95+ always keep Administrator | `app.role_locked` |
| A role people hold can't be turned off or deleted | same functions |
| A turned-off role can't be given out | `memberships_guard`, `profiles_role_enabled` |
| Who edits: platform admins, JROTC instructors (95+) for JROTC, school admins for clubs; anyone whose role has "Manage roles" for roles below their own, granting only permissions they have | `app.check_role_edit` |
| JROTC roles are readable by JROTC members only; a club's roles by anyone at the school | `app.can_read_org_roles` |

Built-in JROTC levels never change, so `app.my_level()` and existing policies
keep working. Custom JROTC roles can be created but not yet given to cadets
(profiles.role still references `public.roles`); custom club roles work now.

## Permissions

28 permissions in 8 groups, `PERMISSIONS` in `src/lib/permissions.js` =
`app.permission_keys()` (a unit test checks they match). Defaults per role:
`app.default_role_permissions`. Read them with `public.my_permissions(org)` /
`app.has_perm(org, key)` (SQL) or `useMyPermissions(orgId)` (React).
`administrator` means all.

Status: enforced. Every database rule that changes data checks the role's
ticked boxes (`supabase/migrations/20261207160000_enforce_permissions.sql`),
and the portal shows the same pages and buttons (`usePerms()` in
`src/lib/usePerms.js`, hub tabs in `src/lib/hubPerms.js`). A role gets exactly
what is ticked: there is no level fallback.

### How a permission is checked

| Check | Meaning |
|---|---|
| `app.can(school, key)` / `can(key)` | The caller's JROTC role has the box ticked (Administrator = all) |
| `app.can_in(school, key, company)` / `canIn(key, co)` | Same, and the caller is battalion level (70+) or `company` is their own company. `company` null = battalion-wide, so 70+ only |
| Two-step | JROTC roles at 70+ get no permissions until they finish two-step sign-in (aal2) |
| Locks | 95+ roles always keep Administrator (`app.role_locked`), so instructors can't be locked out |
| Workers | `/api/admin-update-account` and `/api/send-push` read the same boxes (`permissions_of`, service role only) |

Reads stay level-based except where a `view_*` box exists. Shop workflows
(S2, S5, S6, form tracker, cadet challenge, tasks, AFI prep, feedback,
meeting/AAR edits) still follow the role itself.

### What each permission opens

| Permission | Opens |
|---|---|
| administrator | Everything below |
| manage_settings | School settings (per setting, `app.setting_perm`), club settings |
| manage_roles | Unit Settings, Roles & permissions (`/admin/unit?section=roles`) |
| manage_clubs | Companies tab (with edit_website / manage_documents) |
| approve_members | Approve or deny new accounts, create accounts, access/signup codes, club join requests |
| assign_roles | Change someone's role (accounts, club members) |
| remove_members | Suspend or delete accounts, remove club members |
| view_roster | Roster page (read) |
| edit_members | Edit profiles and roster, history, cadet numbers, password / two-step / email resets |
| post_announcements | Announcements, orders, push broadcasts, login notification (70+) |
| publish_newsletters | Newsletters |
| manage_events | Events, leadership calendar, Honor Company, participation events, club calendar |
| take_attendance | Take attendance, camps (70+), participation entries, club attendance |
| view_attendance | Attendance and participation reports |
| manage_service_hours | Approve service hours (JROTC and clubs) |
| manage_awards | Awards, ribbons, cords, medals, achievement wall, ribbon recommendations |
| run_boards | Promotion board scores and settings, scholarship board |
| manage_teams | Special teams, team results, private team pages |
| write_logs | Create meeting and after-action logs |
| manage_supply | Uniform sizes, uniform and supply requests |
| manage_fundraisers | Fundraiser entries, fallen heroes |
| edit_website | Leadership and content pages, School Site builder |
| manage_photos | Photos |
| manage_documents | Shared documents |
| view_stats | Stats |
| view_activity_log | Activity log |

`send_messages` and `view_private_info` are stored but not yet enforced.

## Features

`organizations.modules` (null = the template's list). For JROTC, turning a
feature off hides its pages from the sidebar and closes them
(`FEATURE_OF_PATH` in `src/lib/permissions.js`, checked in `ProtectedRoute`).

## CadetCadre admins can run setup for a school (2026-12-21)

On an approved request, **Set up their portal** opens the same wizard at
`/admin/platform/setup?school=<id>`. The wizard's functions take an optional
`p_school` that only platform admins can use (`app.setup_school()`), and
`src/lib/db.js` `setSchoolOverride()` points settings at that school while the
wizard is open. The cadet access code is optional for the admin. Finishing
sets `setup_completed_at` but leaves `setup_reviewed_at` empty, so the
school's instructors land on `/admin/setup` once with a "Set up by CadetCadre"
banner and a **Looks good, go to the portal** button; they can change any step.
Schools that finish setup themselves are marked reviewed at once. Migration:
`20261221041000_admin_runs_setup.sql`.

## District Army Instructors are not a school role

DAIs work above the schools, in the district portal (`/admin/district`), so a
school's JROTC program has no "District Army Instructor (DAI)" role and it
isn't offered at sign-up or on the Users page
(`20261221060000_dai_not_a_school_role.sql`). An account that already holds
it keeps working and its school keeps the role until that account changes.

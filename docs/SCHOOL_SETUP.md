# School setup wizard and role permissions

## The wizard (`/admin/setup`, `src/pages/SchoolSetup.jsx`)

A new school's portal stays closed until its setup is finished
(`schools.setup_completed_at`). Order for a new instructor:

1. Request your school (cadetcadre.com/request), CadetCadre approves it.
2. First sign-in: welcome steps (terms, two-step).
3. **Setup wizard** (`SetupGate` in `src/platform/PortalGate.jsx` sends them there).
4. The portal opens for everyone at the school.

Steps: School info (name, short name, logo, accent color, description,
address, contact email, phone, website) -> Units (JROTC companies for
instructors, clubs for school admins) -> Roles -> Features -> Done.
Each step saves as it goes. Others at the school who sign in before it's
finished see "Your school is getting set up". Schools that existed before
this change count as set up. Instructors and school admins can reopen
`/admin/setup` from the sidebar (School Setup) at any time.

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

Status: the permissions are stored and editable. Pages and row-level security
still use role levels; moving each page to `has_perm` is the next step.

## Features

`organizations.modules` (null = the template's list). For JROTC, turning a
feature off hides its pages from the sidebar and closes them
(`FEATURE_OF_PATH` in `src/lib/permissions.js`, checked in `ProtectedRoute`).

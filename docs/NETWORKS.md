# Networks: brigades, national organizations and districts

A **network** is a group above the school that sees across schools:

| Kind | Example | Links to | Never sees |
|---|---|---|---|
| `jrotc_command` | Army JROTC brigade, AFJROTC region, NJROTC area, MCJROTC region | JROTC organizations of its branch | Clubs, school admin pages |
| `national_org` | An honor society's national or state office | Club organizations (chapters) | JROTC |
| district (own tables) | A school district | All its schools: clubs for `district_admin` / `district_viewer`, JROTC for `jrotc_district` | The other lane |

```
Cadre Systems (platform admins: support, logged)
 ├─ JROTC brigade / region ──links──▶ JROTC unit at a school
 ├─ District ─────────────────────▶ clubs (or JROTC for jrotc_district)
 └─ National organization ─links──▶ club chapter at a school
       └─ State office (parent_id) reaches the links of networks under it
```

## Rules

1. **The school opts in.** The network admin sets a join code. The unit's SAI/AI
   (JROTC 95+) or a club's leaders (80+) / school admins enter it on the Clubs
   page (`check_network_code`, `request_network_link`), and network admins or
   staff approve it on `/admin/network` (`decide_network_link`).
2. **Links are to organizations**, never to a whole school, and lanes are enforced
   in `app.match_network_code` (JROTC command = JROTC of the same branch; national
   = clubs only).
3. **Totals by default.** Network users have no read on student tables.
   `network_rollup()` returns per-organization counts and rates from
   `app.org_stats()`; rates are withheld when an organization has fewer than 10
   active members. `network_roster()` returns names, roles and hours only when the
   link is set to `roster` (`set_network_share_level`: a club's leaders for a club,
   CadetCadre admins for a JROTC unit). A district's own people don't need it: they
   visit the school (docs/DISTRICT_PORTAL.md).
4. **Everything is logged** in `network_audit` (one row per organization per
   totals view, one per roster view, plus link changes). The school sees it with
   `org_networks()` / `org_network_audit()`.
5. **Ending a link** (`end_network_link`): the network or CadetCadre for a JROTC unit
   (the unit can only withdraw a request), either side for a club. Access stops at once and
   sharing resets to totals; re-joining needs approval again.

## Tables

| Table | Holds |
|---|---|
| `networks` | kind, name, branch (JROTC only), `level` (JROTC only: regiment, district, brigade, national, other), branch optional (none = all branches), `parent_id`, status |
| `network_members` | user, network, role `network_admin` (Commander) / `network_mpc` (Military Property Custodian) / `network_staff` ("Brigade Staff", "District Staff", "Command Staff") |
| `network_join_codes` | hashed code per network (functions only) |
| `network_links` | network, organization, status `requested` / `active` / `declined` / `ended`, `share_level` `rollup` / `roster`, who did what when |
| `network_audit` | who looked at or changed what (functions only) |

Roles: admins manage people and the join code, staff approve requests, viewers
look. A role on a parent network carries to the networks under it.

## Pages

- `/admin/network`: the dashboard (totals cards, linked units/chapters, CSV
  export, requests, names where shared, join code, people). Works for accounts
  with no school profile; the portal sends such accounts here.
- Unit Settings > Unit info (`/admin/unit`, instructors 95+): enter a join code to link the JROTC unit to a
  network, withdraw a request, see network activity.
  (Clubs linking to national organizations moves to ClubCadre.)
- Platform console (`/admin/platform`) > Networks: create a network and add its
  first admin.

## Setting one up

1. Network staff need a CadetCadre account. Someone with a school account can
   use it; anyone else is invited by a platform admin in Supabase Auth (Invite
   user), then sets a password at `/admin/set-password`.
2. Platform console > Networks > New network, with the first admin's email.
3. The admin opens `/admin/network`, sets a join code and adds staff.
4. Units enter the code on their Unit Settings page; the network approves.

## Later

- Network posts (events, competitions, deadlines, report requests) sent down to
  linked organizations.
- Chartering and yearly renewal for national organizations.
- Moving districts onto `networks` if they need join codes or parents.

## Placing a school at setup

A CadetCadre admin can put a new school under its district and a regiment or
brigade from the school setup form on /admin/platform, and create districts,
regiments and brigades there or on the **Districts & networks** tab. Placing
makes an active, totals-only link right away (logged as `link_approved`,
"placed by CadetCadre during school setup") instead of the join-code request,
because the admin agreed it with the school. See docs/SCHOOL_REQUESTS.md.

## Levels (2026-12-20)

Lowest to highest: the school's own unit (its battalion, not a level) →
**Regiment / District** (same tier, the admin picks the word) → **Brigade**
(also what AFJROTC calls a region and NJROTC an area) → **National
Organization**. **Other** is a catch-all: a top level that can hold any level
below national. A level goes only under a higher one; national organizations
and Others go under nothing. Branch is optional (none means all branches) and
does not limit where a level goes: an all-branch regiment can sit under an
Army brigade. A school's unit still only goes under a level of its branch or
of all branches. A one-branch level narrows what its people see below it
(`app.my_network_scopes()` / `app.network_sees_school()`): an Army brigade
sees only the Army units under an all-branch regiment, in the rollup, the
roster and `network_links` reads. Admins can move a level
(`set_network_parent()`) or delete one with nothing under it
(`delete_network()`) on the Districts & networks tab. Migrations:
`20261220200000_network_levels.sql`, `20261220210000_regiment_under_brigade.sql`.

The dashboard (/admin/network, `?n=<id>` opens one) lists a person's networks
highest first. Admins are added on the
Districts & networks tab with an inline email field, not a browser popup.

## Roles above the school (2026-12-21)

**Commander** (`network_admin`) manages people and the join code, approves
units and sees property. **Staff** is either the **Military Property
Custodian** (`network_mpc`) or the level's staff (`network_staff`, shown as
"Brigade Staff", "District Staff", "Regiment Staff" or "Command Staff"). Both
approve units and see totals; the MPC and the Commander also get the
**Property** tab: per unit counts of property items (`s2_items`), last
inspection, open uniform and supply requests (`network_property_units()`), and
one unit's items and requests by item, never cadet names
(`network_property_detail()`). Views are logged as `property` in
`network_audit`. A "Request forms" card holds the place of property request
forms (to design later). Viewer is gone; existing viewers became Staff. No
limit on how many of each. Migration: `20261221020000_network_roles_mpc.sql`.

## What each level's dashboard lists (2026-12-21)

A level lists the levels directly under it (national: brigades; brigade:
regiments / districts; regiment or district: its schools), each with the
totals of everything under it and an Open button. Units linked straight to a
level that also has levels under it are listed separately. JROTC levels show
members and service hours only: no meeting-hour goals or attendance (JROTC
units don't track those here). Club organizations keep them.

## District staff portal (2026-12-21)

Districts and regiments also get a full portal at `/admin/district` (sidebar,
PLCs, and more to come). See docs/DISTRICT_PORTAL.md.

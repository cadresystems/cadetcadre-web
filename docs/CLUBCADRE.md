# ClubCadre portal

ClubCadre is the club edition of Cadre Systems (NHS, Key Club, Robotics…).
CadetCadre stays JROTC only. Both products share one Supabase project, so a
student has one account for both.

## Where it lives

| Address | What it shows |
|---|---|
| `app.clubcadre.com` | The ClubCadre portal only (this app's Worker, Custom Domain in `wrangler.jsonc`). Any other path goes to `/club`. |
| `cadetcadre.com/club/...` | The same portal. The CadetCadre sidebar switcher links here, so a cadet stays signed in. |
| `clubcadre.com` | Marketing site (`sites/`, cadre-sites Worker). `/login`, `/signup`, `/club/*` redirect to `app.clubcadre.com`; the nav has **Sign in**. |

A Supabase session is kept per address, so someone who signs in on
`app.clubcadre.com` signs in again on `cadetcadre.com` (one shared sign-in at
`login.cadresystems.org` is planned for 2027).

## Pages (`src/clubcadre`)

| Path | Who | What |
|---|---|---|
| `/club/login`, `/club/signup` | Anyone | ClubCadre-branded log in (same two-step flow as CadetCadre) and club member sign-up (school + the club's sign-up code) |
| `/club` | Signed in | My clubs (open, leave, cancel a request) and clubs at my school to join |
| `/club/:id` | Members | Club home: member count, next 3 events, latest announcements |
| `/club/:id/announcements` | Members read; "Post announcements" roles and school admins post, edit, pin, delete | `org_announcements` |
| `/club/:id/calendar` | Members; "Manage events" / "Take attendance" roles lead | `org_events`, `org_attendance`, self check-in codes |
| `/club/:id/members` | Members (leaders also see emails) | `org_members()` |
| `/club/:id/manage` | Roles that approve/assign/remove members or manage settings; school admins | Join requests, roles, removal, settings, sign-up code |
| `/club/school` | School admins | Add clubs, manage every club, name other school admins |

Platform admins name a school's first ClubCadre admin in the console
(`/admin/platform`, **ClubCadre admins** tab).

Two-step rules are unchanged: anyone whose club role has a permission ticked
must set up two-step before any data loads.

## Going live checklist

1. Merge: the deploy adds the `app.clubcadre.com` Custom Domain (DNS record and certificate are automatic).
2. Supabase > Authentication > URL Configuration > Redirect URLs: add `https://app.clubcadre.com/**`.
3. Cloudflare Turnstile widget: add the hostname `app.clubcadre.com`.
4. Google / Microsoft sign-in (when on): add `https://app.clubcadre.com` to the allowed origins.
5. Face ID / passkeys only work on cadetcadre.com; ClubCadre officers use text codes or an authenticator app.

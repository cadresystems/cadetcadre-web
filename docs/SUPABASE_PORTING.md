# Porting CadetCadre from Firebase to Supabase

**Status (2026-12-03): done.** Every page now runs on Supabase and Firebase has been removed. Keep these rules for new tables and pages.

CadetCadre started as a copy of the PBHS site, which runs on Firebase. Every
Firestore collection becomes a Postgres table in Supabase, every Firestore rule
becomes a row-level security (RLS) policy, Storage and Cloudinary move to
Cloudflare R2, and the `api/` functions move to a Cloudflare Worker. When the
port is done, `firebase` is removed from package.json.

The work is split into six groups (below) that run in parallel. Each group owns
its tables and its pages. Follow these rules so the groups fit together without
waiting on each other.

## 1. Tables

- **One table per collection.** The table name is the collection name in
  snake_case: `companyAnnouncements` → `company_announcements`,
  `uniform_requests` stays `uniform_requests`. Subcollections become their own
  table with a parent id column (`specialTeams/{id}/results` →
  `special_team_results.team_id`).
- **Columns are the Firestore fields in snake_case** (`fullName` → `full_name`,
  `linkedUid` → `linked_user_id` for links to accounts, `xxxId` → `xxx_id`).
  Because the rule is mechanical, another group can query your table before
  you merge it. Fields that are used in filters, ordering, RLS or by another
  group must be real columns. Free-form nested data (form answers, lists of
  objects) can be `jsonb`.
- **Types:** Timestamps are `timestamptz`, and arrays of strings are `text[]`. Maps
  and arrays of objects are `jsonb`. Booleans and numbers keep their type.
- **Every table** has
  ```sql
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null default app.my_school_id()
             references public.schools (id) on delete cascade,
  created_at timestamptz not null default now(),
  ```
  If the old code used a meaningful document id (for example
  `pollVotes/{announcementId}_{userId}` or `uniformSizeStatus/{company}`), keep
  a `key text not null` column with `unique (school_id, key)`. Don't make the
  key the primary key, because two schools can have the same key.
- Link to accounts with `user_id uuid references auth.users (id)` and to cadets
  with `roster_id uuid references public.roster (id)`. Don't add foreign keys
  to tables another group owns. Use a plain `uuid` column instead.
- Users (`/users`) are `public.profiles` (key `user_id`), owned by the
  Foundation group. Settings (`/settings/{key}`) are `public.school_settings`
  and page content (`/pageContent/{key}`) is `public.page_content`, each a
  `(school_id, key, value jsonb)` row whose `value` holds the old document's
  fields. If you need a profile column that doesn't exist yet, ask the
  Foundation group rather than altering `profiles` yourself.

## 2. Security (RLS)

Port each `match` block in `firestore.rules` to policies. Use the helpers from
`supabase/migrations/20261202000001_tenancy_core.sql`:

| Firestore rules             | SQL                                               |
|-----------------------------|---------------------------------------------------|
| `isSignedIn()` + same unit  | `app.in_school(school_id)`                        |
| `myLevel() >= N`            | `app.in_school(school_id, N)`                     |
| `userDoc().role in [...]`   | `app.in_school(school_id) and app.my_role() in (...)` |
| `userDoc().company`         | `app.my_company()`                                |
| `isAdmin()`                 | `app.in_school(school_id, 80)`                    |
| `isUserManager()`           | `app.in_school(school_id) and app.is_user_manager()` |
| `request.auth.uid`          | `auth.uid()`                                      |
| `allow read: if true`       | a policy `for select` with no `to` role, limited to active schools |

Always add read access for the district and the platform owner:
`or app.district_can_read(school_id) or app.is_platform_admin()`.

Grants follow the pattern in the tenancy migration:

```sql
alter table public.x enable row level security;
grant select, insert, delete on public.x to authenticated;
grant update (col_a, col_b, ...) on public.x to authenticated;  -- never school_id or id
```

Port `diff().affectedKeys()` field locks to a `before update` trigger, like
`app.roster_guard`. Add every table that a page watches live to realtime:

```sql
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.x;
  end if;
end $$;
```

Every new table gets `app.two_step_ok()` for free: the migration in
`20261206030000_require_two_step.sql` adds a restrictive policy to every
table in `public`, present and future, so a table needs nothing extra to
block access from a staff-level account whose session hasn't passed two-step
verification yet. See docs/PASSKEYS.md for what that covers and doesn't.

## 3. Tests

Each group adds `supabase/tests/<group>_test.sql`. `helpers.sql` gives you
`t.ok`, `t.fails`, `t.rows`, `t.as(uid)` and `t.user(uid, school_id, role,
company)`; see `page_content_test.sql` for a short example. At minimum test
that school A can't read or write school B's rows, that each rule's role limits
hold, and that `school_id` can't be changed. Run all tests with
`supabase/tests/run.sh` against a local Postgres 16. As root in a Claude
session: `service postgresql start && su postgres -c "bash supabase/tests/run.sh"`.

## 4. Migrations

- One migration file per group: `supabase/migrations/<UTC timestamp>_<group>.sql`.
- Supabase applies migrations in timestamp order when a PR merges to `main`,
  and refuses a file older than one it already applied. **Right before you
  mark a PR ready, rename your file to the current UTC time**
  (`date -u +%Y%m%d%H%M%S`) so it sorts after everything on `main`.
- Never edit a migration that is already on `main`; add a new one.

## 5. Page code

Use the helpers in `src/lib/db.js`:

| Firestore                            | Supabase                                                   |
|--------------------------------------|------------------------------------------------------------|
| `getDocs(query(collection(db,'x'), where('a','==',v), orderBy('b')))` | `must(await supabase.from('x').select('*').eq('a', v).order('b'))` |
| `getDoc(doc(db,'x',id))`             | `supabase.from('x').select('*').eq('id', id).maybeSingle()` |
| `addDoc(collection(db,'x'), obj)`    | `supabase.from('x').insert(toRow(obj)).select().single()`  |
| `updateDoc(doc(db,'x',id), obj)`     | `supabase.from('x').update(toRow(obj)).eq('id', id)`       |
| `setDoc(..., {merge:true})` with a key | update by `key`, insert if no row matched                |
| `deleteDoc(doc(db,'x',id))`          | `supabase.from('x').delete().eq('id', id)`                 |
| `writeBatch` / transaction           | several calls, or an `rpc()` to a SQL function if it must be atomic |
| `onSnapshot(q, cb)`                  | `live(() => <query>, ['x'], rows => cb(fromRows(rows)))`   |
| `serverTimestamp()`                  | leave it out (column default `now()`) or `new Date().toISOString()` |
| `Timestamp` / `.toDate()`            | `asTimestamp(row.created_at)` keeps `.toDate()` working   |
| `settings/{key}`                     | `getSetting`, `setSetting`, `liveSetting`                  |
| `pageContent/{key}`                  | `getPageContent`, `setPageContent`, `livePageContent`      |
| `auth.currentUser.uid`               | `useAuth().user.uid` or `(await supabase.auth.getUser()).data.user.id` |

- `fromRows` / `fromRow` turn snake_case rows into the camelCase objects the
  page already uses, so most JSX stays the same. `toRow` does the reverse and
  drops `id`, `schoolId` and `createdAt`.
- supabase-js returns `{ data, error }` and does not throw. Wrap calls in
  `must(...)` inside existing `try/catch` blocks so errors still surface.
- **Public pages must filter by school.** Visitors who aren't signed in can
  read the public rows of every active school, so a public page must add
  `.eq('school_id', await getCurrentSchoolId())` to its query. Signed-in
  queries don't need it, because RLS already limits them to the user's school.
- Never send `school_id` from the client. The column default fills it in, and
  RLS rejects anything else.
- Don't touch files another group owns. If you must change a shared file
  (`App.jsx`, `AdminSidebar.jsx`, `constants.js`), keep the change to the
  lines you need, and merge `main` into your branch when it conflicts.
- Remove the `firebase` imports from every file you finish. A file is done
  when it has none.

## 6. Groups and ownership

| Group | Tables (from collections) | Files |
|---|---|---|
| **Foundation** | profiles (users), school_settings (settings), page_content (pageContent) | `App.jsx`, `CookieConsent`, `PatchNotesModal`, `TosGate`, `useCompanies`, `usePageVisibility`, `AboutPage`, `Photos`, `AdminPhotos`, `AdminContent`, `AdminCompanies`, `AdminLoginNotification`, `AdminWelcome`, `AdminUsers`, `MyProfile`, `AdminStats`, `Home`, and removing `firebase.js` at the end |
| **Roster & personnel** | rosterChangelog, rosterPendingActions, cadetYearlyHistory, instructors, leadership, attendance, adminLog, formEvents, formSubmissions, fallenHeroes, conversations/messages (+ changes to roster) | `AdminRoster`, `AdminRosterHub`, `AdminPersonnelHub`, `AdminS1`, `AdminCadetHistory`, `AdminAttendance`, `AdminLeadership`, `AdminStaff`, `AdminLog`, `AdminLogsHub`, `Leadership`, `CadetInfo`, `MyLeadership`, `lib/writeLog.js` |
| **Awards & boards** | ribbonTypes, ribbonAwards, arc/medal/cord types and awards, ribbonRecommendations, promotionBoards, promotionScores, achievementWall, scholarshipBoard, cadetChallengeCycles, cadetChallengeRecords, cadet_challenge, afiSessions, honorCompanyEntries | `S1PromotionBoard`, `PromotionBoard`, `AdminRibbons`, `AdminRibbonRegistry`, `AdminAwardsRegistry`, `RecommendRibbon`, `AdminScholarshipBoard`, `AdminAchievementWall`, `AdminCadetChallenge`, `AdminAFIPrep`, `AdminHonorCompany`, `AdminCadetProfile`, `CadetPortal`, `AdminProgramsHub` |
| **Communication & calendar** | announcements, companyAnnouncements, formResponses, pollVotes, events, leadershipCalendar, leadershipTasks, tasks, meetingLogs, aarLogs, newsletters, documents, camps, feedback | `AdminAnnouncements`, `Announcements`, `MyAnnouncements`, `MyDuties`, `FormDisplay`, `PollDisplay`, `AdminEvents`, `Events`, `CalendarPage`, `AdminLeadershipCalendar`, `AdminMeetingLogs`, `AdminAARLogs`, `AdminNewsletters`, `Newsletters`, `AdminDocuments`, `Documents`, `AdminCamps`, `AdminFeedback`, `AdminLayout`, `TaskManagement`, `AdminDashboard`, `AdminPublishingHub` |
| **Logistics & teams** | uniformSizes, uniformSizeStatus, uniform_requests, uniformFormRequests, supplyRequests, orders, fundraiserEntries, s2Items, s2Inspections, s5Shop, s6Carts, s6Tasks, s6Checklists, specialTeams (+results), participationEvents, participationEntries, serviceHours | `AdminUniformSizes`, `UniformRequests`, `AdminSupplyRequests`, `AdminOrders`, `AdminFundraiser`, `AdminS2`, `AdminS5`, `AdminS6`, `AdminTeams`, `AdminTeamsPrivate`, `Teams`, `CommanderInfo`, `AdminParticipation`, `AdminServiceHours`, `AdminSidebar` |
| **Files & server** | (none; R2 bucket `cadetcadre-files`) | `utils/storage*.js`, `utils/cloudinary*.js`, `lib/fcm.js`, `public/firebase-messaging-sw.js`, everything in `api/`, `wrangler.jsonc` (add a Worker for the API), security headers (`public/_headers`), Turnstile, analytics |

Pages call the upload helpers in `src/utils/` and the `/api/...` endpoints.
The Files & server group keeps those function signatures and URLs, so other
groups don't need to change upload or API calls.

Schools start empty. To bring in a school's Firestore data (PBHS first), see [PBHS_IMPORT.md](PBHS_IMPORT.md).

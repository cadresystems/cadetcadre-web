-- Firestore import (importer schema). Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'pbhs', 'Pompano Beach HS', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'other', 'Other HS', 'active');

-- The SAI already has a CadetCadre account (approved before the import).
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
update auth.users set email = 'sai@pbhs.test' where id = '00000000-0000-0000-0000-0000000000a1';
-- The school already set up its drill team.
insert into public.special_teams (id, school_id, key, name)
values ('11111111-1111-1111-1111-111111111111', 'a0000000-0000-0000-0000-000000000000', 'drill', 'TBD');

-- What build-sql.mjs stages (ids: Firestore auto-ids are 20 chars, uids 28).
select t.ok(importer.stage('a0000000-0000-0000-0000-000000000000', $json$[
  {"path": "users/UIDCADET00000000000000000001", "data": {"email": "Cadet1@PBHS.test", "fullName": "DOE, JOHN", "role": "cadet", "company": "Alpha"}},
  {"path": "users/UIDSAI0000000000000000000001",  "data": {"email": "sai@pbhs.test", "fullName": "SMITH, PAT", "role": "senior_army_instructor"}},
  {"path": "roster/RosterDoe00000000001", "data": {"fullName": "DOE, JOHN", "company": "Alpha", "rank": "CDT", "linkedUid": "UIDCADET00000000000000000001", "cadetNumber": 41, "createdAt": "2024-08-01T12:00:00.000Z", "legacyField": "x"}},
  {"path": "roster/RosterRoe00000000002", "data": {"fullName": "ROE, JANE", "company": "Bravo", "rank": "CPT"}},
  {"path": "formEvents/FormEvent00000000001", "data": {"title": "Permission slip", "totalCadets": 99, "dueDate": "2025-01-10T05:00:00.000Z", "createdBy": "UIDSAI0000000000000000000001", "archived": "false"}},
  {"path": "formSubmissions/FormSub0000000000001", "data": {"eventId": "FormEvent00000000001", "rosterDocId": "RosterDoe00000000001", "linkedUid": "UIDCADET00000000000000000001", "status": "pending"}},
  {"path": "formSubmissions/FormSub0000000000002", "data": {"eventId": "FormEvent00000000001", "rosterDocId": "RosterRoe00000000002", "status": "turned_in"}},
  {"path": "attendance/Attendance0000000001", "data": {"title": "Drill", "date": "2025-02-03T05:00:00.000Z", "records": {"RosterDoe00000000001": "present", "RosterRoe00000000002": "absent"}}},
  {"path": "leadership/bc", "data": {"name": "ROE, JANE", "rank": "C/LTC", "role": "Battalion Commander"}},
  {"path": "specialTeams/drill", "data": {"name": "Drill Team", "requirements": ["GPA 2.0", "Uniform"], "commanderUids": ["UIDCADET00000000000000000001"]}},
  {"path": "specialTeams/drill/results/Result00000000000001", "data": {"event": "State", "date": "2025-03-01", "placement": "1st"}},
  {"path": "cadetChallengeRecords/1_RosterDoe00000000001", "data": {"cycleNumber": 1, "cadetId": "RosterDoe00000000001", "pushUps": "35", "sitUps": "n/a"}},
  {"path": "serviceHours/Hours000000000000001", "data": {"activityName": "Food bank", "totalHours": 3.5, "date": "2025-01-20", "status": "approved", "reviewedAt": "2025-01-21T15:00:00.000Z", "submittedBy": "UIDCADET00000000000000000001", "linkedUid": "UIDCADET00000000000000000001"}},
  {"path": "awards/Bad0000000000000001", "data": {"x": 1}},
  {"path": "conversations/Conv0000000000000001", "data": {"participantUids": ["UIDCADET00000000000000000001"]}},
  {"path": "settings/companies", "data": {"list": ["Alpha", "Bravo"]}},
  {"path": "ribbonAwards/Award000000000000001", "data": {"rosterDocId": "Gone0000000000000001", "ribbonName": "Merit"}},
  {"path": "events/Event000000000000001", "data": {"date": "2025-04-01"}}
]$json$) = 18, 'stages 18 documents');
select t.ok(importer.stage_auth_users('a0000000-0000-0000-0000-000000000000',
  '[{"uid": "UIDCADET00000000000000000001", "email": "cadet1@pbhs.test"}, {"uid": "UIDNODOC00000000000000000001", "email": "nodoc@pbhs.test"}]') = 2,
  'stages Firebase Auth users');
select t.fails($$select importer.stage('c0000000-0000-0000-0000-000000000000', '[]')$$, 'staging needs a real school');

-- ── First run ──
create temp table r1 as select importer.run('a0000000-0000-0000-0000-000000000000') as s;
select t.ok((select (s -> 'collections' -> 'roster' ->> 'imported')::int = 2 from r1), 'roster: 2 imported');
select t.ok((select (s ->> 'errors')::int = 1 from r1), 'one failed row (event without a title)');
select t.ok(exists (select 1 from importer.log where level = 'error' and path = 'events/Event000000000000001'), 'failed row is logged');
select t.ok((select s -> 'collections' -> 'awards' ->> 'skipped' = '1' from r1), 'unknown collection is skipped');
select t.ok((select s -> 'collections' -> 'conversations' ->> 'skipped' = '1' from r1), 'private messages are skipped');

select t.ok((select count(*) from public.roster where school_id = 'a0000000-0000-0000-0000-000000000000') = 2, 'roster rows in PBHS');
select t.ok((select count(*) from public.roster where school_id = 'b0000000-0000-0000-0000-000000000000') = 0, 'nothing lands in another school');
select t.ok((select first_name = 'JOHN' and last_name = 'DOE' and cadet_number = 41 and created_at = '2024-08-01T12:00:00Z'
               and linked_user_id is null and organization_id = app.jrotc_org_id(school_id)
             from public.roster where full_name = 'DOE, JOHN'), 'roster fields, names split, number and created_at kept, no account yet');
select t.ok(exists (select 1 from importer.log where message like '%legacyField%'), 'fields with no column are reported');

select t.ok((select total_cadets = 2 and due_date = '2025-01-10T05:00:00Z' and archived = false
             from public.form_events where title = 'Permission slip'), 'form event: count recomputed, types converted');
select t.ok((select count(*) from public.form_submissions s join public.roster r on r.id = s.roster_id
             join public.form_events e on e.id = s.event_id) = 2, 'submissions point at the new roster and event ids');
select t.ok((select a.date = '2025-02-03' and a.records ? r.id::text and not a.records ? 'RosterDoe00000000001'
             from public.attendance a, public.roster r where r.full_name = 'DOE, JOHN'),
            'Timestamp becomes a local date; ids inside json are remapped');

select t.ok((select count(*) from public.special_teams where key = 'drill') = 1, 'keyed row is not duplicated');
select t.ok((select id = '11111111-1111-1111-1111-111111111111' and name = 'Drill Team' from public.special_teams where key = 'drill'),
            'existing keyed row is updated in place');
select t.ok((select s -> 'collections' -> 'leadership' ->> 'skipped' = '1' from r1),
            'leadership is skipped (it fills itself from the roster)');
select t.ok((select requirements = array['GPA 2.0', 'Uniform'] and commander_uids = '{}' from public.special_teams where key = 'drill'),
            'arrays convert; uid arrays wait for accounts');
select t.ok((select r.team_id = t2.id from public.special_team_results r, public.special_teams t2 where t2.key = 'drill'),
            'subcollection row points at its parent');
select t.ok((select c.key = '1_' || r.id::text and c.cadet_id = r.id::text and c.push_ups = 35 and c.sit_ups is null
             from public.cadet_challenge_records c, public.roster r where r.full_name = 'DOE, JOHN'),
            'ids inside keys and text columns are remapped; bad numbers become empty');
select t.ok(exists (select 1 from importer.log where level = 'warn' and message like 'sit_ups%'), 'bad number is reported');
select t.ok((select reviewed_at = '2025-01-21T15:00:00Z' and status = 'approved' from public.service_hours),
            'service hours keep their review stamp');
select t.ok((select roster_doc_id is null from public.ribbon_awards), 'reference to a deleted cadet is left empty');
select t.ok((select value -> 'list' = '["Alpha", "Bravo"]' from public.school_settings where key = 'companies'
             and school_id = 'a0000000-0000-0000-0000-000000000000'), 'settings become school_settings');

-- Accounts
select t.ok((select count(*) from importer.users) = 3, 'three PBHS accounts known (2 docs + 1 auth-only)');
select t.ok((select claimed_by = '00000000-0000-0000-0000-0000000000a1' from importer.users where email = 'sai@pbhs.test'),
            'existing approved account is linked during the run');
select t.ok((select created_by = '00000000-0000-0000-0000-0000000000a1' from public.form_events), 'SAI gets their records back');
select t.ok((select count(*) from importer.unclaimed_accounts) = 2, 'two accounts still waiting');

-- ── Second run: nothing doubles, edits made in CadetCadre to other rows stay ──
insert into public.roster (school_id, full_name) values ('a0000000-0000-0000-0000-000000000000', 'NEW, CADET');
update importer.docs set data = jsonb_set(data, '{rank}', '"PVT"') where path = 'roster/RosterDoe00000000001';
select importer.run('a0000000-0000-0000-0000-000000000000');
select t.ok((select count(*) from public.roster) = 3, 're-run adds no copies');
select t.ok((select rank from public.roster where full_name = 'DOE, JOHN') = 'PVT', 're-run refreshes imported rows');
select t.ok((select count(*) from public.form_submissions) = 2 and (select total_cadets from public.form_events) = 2, 'counts stay right');
select t.ok((select count(*) from public.special_teams) = 1 and (select count(*) from public.special_team_results) = 1, 'keyed and child rows stay single');
select t.ok((select created_by = '00000000-0000-0000-0000-0000000000a1' from public.form_events), 'claimed links survive a re-run');

update importer.docs set data = jsonb_set(data, '{rank}', '"SGT"') where path = 'roster/RosterDoe00000000001';
select importer.run('a0000000-0000-0000-0000-000000000000', 'insert_missing');
select t.ok((select rank from public.roster where full_name = 'DOE, JOHN') = 'PVT', 'insert_missing leaves existing rows alone');

-- ── The cadet signs up again and is approved ──
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'CADET1@pbhs.test');
insert into public.profiles (user_id, school_id, full_name, role, approved)
values ('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000000', 'DOE, JOHN', 'cadet', false);
select t.ok((select linked_user_id is null from public.roster where full_name = 'DOE, JOHN'), 'nothing linked before approval');

-- Approve as the SAI, through RLS, like the app does.
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a1');
update public.profiles set approved = true where user_id = '00000000-0000-0000-0000-0000000000c1';
reset role;
select set_config('request.jwt.claims', '{}', false);

select t.ok((select linked_user_id = '00000000-0000-0000-0000-0000000000c1' from public.roster where full_name = 'DOE, JOHN'),
            'approval links the roster entry');
select t.ok((select linked_user_id = '00000000-0000-0000-0000-0000000000c1' and submitted_by = linked_user_id from public.service_hours),
            'approval links service hours');
select t.ok((select commander_uids = array['00000000-0000-0000-0000-0000000000c1'::uuid] from public.special_teams),
            'approval fills uid arrays');
select t.ok((select claimed_by = '00000000-0000-0000-0000-0000000000c1' from importer.users where email = 'cadet1@pbhs.test'),
            'account marked as claimed');

-- An account at another school with the same email gets nothing.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000b1', 'nodoc@pbhs.test');
insert into public.profiles (user_id, school_id, full_name, role, approved)
values ('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 'X', 'cadet', true);
select t.ok((select claimed_by is null from importer.users where email = 'nodoc@pbhs.test'), 'no claims across schools');

-- ── Locked away from the app ──
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.fails($$select * from importer.users$$, 'app users cannot read the import tables');
select t.fails($$select importer.run('a0000000-0000-0000-0000-000000000000')$$, 'app users cannot run an import');
select t.fails($$select importer.claim('00000000-0000-0000-0000-0000000000a1')$$, 'app users cannot claim');
reset role;
set role anon;
select t.fails($$select * from importer.docs$$, 'visitors cannot read staged documents');
reset role;

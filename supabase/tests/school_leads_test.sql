-- Password-free "Request your school" leads and their review. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active');
select t.user('00000000-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000aa', 'owner@cadetcadre.example');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-0000000000aa');
-- Let the Worker's role run the test helpers.
grant usage on schema t to service_role;
grant execute on all functions in schema t to service_role;

-- The Worker saves answers as the visitor goes (service role).
set role service_role;
insert into public.school_leads (id, token_hash, branch, school_name, city, state, first_name, last_name, title, email, last_step)
values ('10000000-0000-0000-0000-000000000001', 'h1', 'navy', 'Lincoln High School', 'Springfield', 'IL',
        'Pat', 'Smith', 'Senior Naval Science Instructor', 'sai@lincoln.example', 'email');
insert into public.school_leads (id, token_hash, branch, school_name, last_step)
values ('10000000-0000-0000-0000-000000000002', 'h2', 'army', 'Halfway High', 'school');
select t.ok((select count(*) from public.school_leads) = 2, 'Worker saves partial leads');
reset role;

select t.fails($$insert into public.school_leads (token_hash, branch) values ('x', 'space')$$, 'Unknown program is refused');
select t.fails($$insert into public.school_leads (token_hash, cadet_range) values ('x', 'lots')$$, 'Unknown size is refused');

set role anon;
select t.fails($$select id from public.school_leads$$, 'Visitors cannot read leads');
select t.fails($$insert into public.school_leads (token_hash) values ('x')$$, 'Visitors cannot write leads directly');
reset role;

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000c1');
select t.ok((select count(*) from public.school_leads) = 0, 'A school instructor sees no leads');
select t.fails($$select public.decline_school_lead('10000000-0000-0000-0000-000000000002')$$, 'A school instructor cannot decline');
select t.fails($$select public.approve_school_lead('10000000-0000-0000-0000-000000000001', 'lincoln',
  '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1')$$, 'Browsers cannot call approve');
select t.as('00000000-0000-0000-0000-0000000000aa');
select t.ok((select count(*) from public.school_leads) = 2, 'Platform admin reads leads');
select t.fails($$select token_hash from public.school_leads$$, 'Even an admin cannot read token hashes');
reset role;

-- Approve: only a submitted lead.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1', 'SAI@lincoln.example');
set role service_role;
select t.fails($$select public.approve_school_lead('10000000-0000-0000-0000-000000000001', 'lincoln',
  '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000aa')$$, 'A draft cannot be approved');
update public.school_leads set status = 'submitted', submitted_at = now() where id = '10000000-0000-0000-0000-000000000001';
select t.ok(public.school_lead_user('sai@LINCOLN.example') = '00000000-0000-0000-0000-0000000000f1', 'Finds the login by email');
select t.fails($$select public.approve_school_lead('10000000-0000-0000-0000-000000000001', 'school-a',
  '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000aa')$$, 'A taken address is refused');
select t.fails($$select public.approve_school_lead('10000000-0000-0000-0000-000000000001', 'lincoln',
  '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000aa')$$, 'A login with another email is refused');
select t.fails($$select public.approve_school_lead('10000000-0000-0000-0000-000000000001', 'lincoln',
  '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1')$$, 'A non-admin reviewer is refused');
select public.approve_school_lead('10000000-0000-0000-0000-000000000001', 'Lincoln',
  '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000aa', 'Called the SAI');
select t.fails($$select public.approve_school_lead('10000000-0000-0000-0000-000000000001', 'lincoln2',
  '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000aa')$$, 'An approved lead cannot be approved again');
reset role;

select t.ok((select status = 'active' and branch = 'navy' and city = 'Springfield' from public.schools where slug = 'lincoln'),
            'Approval creates an active school');
select t.ok((select role = 'senior_army_instructor' and approved and full_name = 'SMITH, PAT' and position = 'Senior Naval Science Instructor'
             from public.profiles where user_id = '00000000-0000-0000-0000-0000000000f1'),
            'Requester becomes the school''s senior instructor');
select t.ok((select status = 'approved' and school_id is not null and reviewed_by = '00000000-0000-0000-0000-0000000000aa'
             from public.school_leads where id = '10000000-0000-0000-0000-000000000001'), 'Lead is marked approved');
select t.ok((select reviewed_at is not null and decision_note = 'Called the SAI' and contact_email = 'sai@lincoln.example'
             from public.school_requests r join public.schools s on s.id = r.school_id where s.slug = 'lincoln'),
            'Review history is kept in school_requests');
select t.ok((select setup_completed_at is null from public.schools where slug = 'lincoln'), 'New school goes through the setup wizard');

-- Decline from the admin page.
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000aa');
select public.decline_school_lead('10000000-0000-0000-0000-000000000002', 'Not a JROTC program');
select t.fails($$select public.decline_school_lead('10000000-0000-0000-0000-000000000001')$$, 'An approved lead cannot be declined');
reset role;
select t.ok((select status = 'declined' and decision_note = 'Not a JROTC program'
             from public.school_leads where id = '10000000-0000-0000-0000-000000000002'), 'Decline is recorded');

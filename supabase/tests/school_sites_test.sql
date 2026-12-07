-- School site builder: drafts, publishing and who may edit. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active'),
  ('e0000000-0000-0000-0000-000000000000', 'school-e', 'School E', 'pending');
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 's5_public_affairs');
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 'battalion_commander');
select t.user('00000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 's6_technology');
insert into public.school_sites (school_id, draft, published) values
  ('e0000000-0000-0000-0000-000000000000', '{"v":"e"}', '{"v":"e"}');

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a1');
insert into public.school_sites (draft) values ('{"v":"draft1"}');
select t.ok((select school_id from public.school_sites where draft->>'v' = 'draft1') = 'a0000000-0000-0000-0000-000000000000',
            'S5 saves a draft for own school');
select t.ok(public.publish_school_site() is not null, 'S5 publishes');
select t.ok((select published->>'v' from public.school_sites where school_id = 'a0000000-0000-0000-0000-000000000000') = 'draft1',
            'Publishing copies the draft');
select t.ok(t.rows($$update public.school_sites set draft = '{"v":"draft2"}'$$) = 1, 'S5 edits the draft');
select t.ok((select published->>'v' from public.school_sites where school_id = 'a0000000-0000-0000-0000-000000000000') = 'draft1',
            'Editing the draft leaves the live site alone');
select t.fails($$update public.school_sites set published = '{}'$$, 'Nobody writes the live copy directly');
select t.fails($$update public.school_sites set editors = '{00000000-0000-0000-0000-0000000000a2}'$$, 'S5 cannot change editors');
select t.fails($$select public.set_site_editors('{00000000-0000-0000-0000-0000000000a2}')$$, 'Only instructors pick editors');

select t.as('00000000-0000-0000-0000-0000000000a3');
select t.revoke('a0000000-0000-0000-0000-000000000000', 'battalion_commander', 'administrator');
select t.ok(t.rows($$update public.school_sites set draft = '{"v":"bc"}'$$) = 0,
            'Battalion commander without Edit the school website is not an editor');

select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok(t.rows($$update public.school_sites set draft = '{"v":"cadet"}'$$) = 0, 'Cadet cannot edit');
select t.fails($$select public.publish_school_site()$$, 'Cadet cannot publish');

select t.as('00000000-0000-0000-0000-0000000000a4');
select t.fails($$select public.set_site_editors('{00000000-0000-0000-0000-0000000000b1}')$$, 'Editors must be from the school');
select public.set_site_editors('{00000000-0000-0000-0000-0000000000a2}');
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok(t.rows($$update public.school_sites set draft = '{"v":"picked"}'$$) = 1, 'A cadet the instructor picked can edit');
select t.ok(public.publish_school_site() is not null, 'and publish');

select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok(t.rows($$update public.school_sites set draft = '{}' where school_id = 'a0000000-0000-0000-0000-000000000000'$$) = 0,
            'Other school''s S6 cannot edit');
select t.fails($$insert into public.school_sites (school_id, draft) values ('a0000000-0000-0000-0000-000000000000', '{}')$$,
               'Other school''s S6 cannot create it');
reset role;

set role anon;
select t.ok((select count(*) from public.school_sites) = 1, 'Visitors see published sites of active schools only');
select t.fails($$select draft from public.school_sites$$, 'Visitors cannot read drafts');
select t.ok((select published->>'v' from public.school_sites) = 'picked', 'Visitors read the published copy');
reset role;

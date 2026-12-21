-- Leadership and instructors fill themselves from the roster and accounts,
-- and the public site sees only what the photo release allows.

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active');
select t.user('00000000-0000-0000-0000-00000000a001', 'a0000000-0000-0000-0000-000000000000', 'senior_army_instructor');
select t.user('00000000-0000-0000-0000-00000000a002', 'a0000000-0000-0000-0000-000000000000', 's1_adjutant');
select t.user('00000000-0000-0000-0000-00000000a003', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-00000000a004', 'a0000000-0000-0000-0000-000000000000', 'army_instructor', null, false);
update public.profiles set portrait = 'https://img/bc.jpg' where user_id = '00000000-0000-0000-0000-00000000a003';

-- Instructors come from approved instructor accounts only.
select t.ok((select count(*) from public.instructors where school_id = 'a0000000-0000-0000-0000-000000000000') = 1,
  'approved SAI listed, unapproved AI not');
select t.ok((select type from public.instructors where key = 'acct_00000000-0000-0000-0000-00000000a001') = 'SAI', 'SAI type');
update public.profiles set approved = true where user_id = '00000000-0000-0000-0000-00000000a004';
select t.ok((select count(*) from public.instructors where school_id = 'a0000000-0000-0000-0000-000000000000') = 2,
  'AI appears once approved');

-- The S1 adds a battalion commander; leadership fills itself.
set role authenticated;
select t.as('00000000-0000-0000-0000-00000000a002');
insert into public.roster (school_id, full_name, rank, position, company, linked_user_id) values
  ('a0000000-0000-0000-0000-000000000000', 'Alex Cadet', 'C/LTC', 'Battalion Commander', 'Alpha', '00000000-0000-0000-0000-00000000a003'),
  ('a0000000-0000-0000-0000-000000000000', 'Bo Cadet', 'C/CPT', 'Company Commander', 'Alpha', null);
reset role;

select t.ok((select name from public.leadership where key = 'battalion_commander') = 'Alex Cadet', 'BC synced');
select t.ok((select company from public.leadership where key = 'commander_alpha') = 'Alpha Company', 'company CO synced');
select t.ok((select photo_release from public.leadership where key = 'battalion_commander') = 'not_cleared', 'unmarked = not cleared');

-- Public view: not cleared shows the name but no photo.
set role anon;
select t.ok((select name from public.public_leadership('a0000000-0000-0000-0000-000000000000') where key = 'battalion_commander') = 'Alex Cadet', 'not cleared: name shown');
select t.ok((select portrait from public.public_leadership('a0000000-0000-0000-0000-000000000000') where key = 'battalion_commander') is null, 'not cleared: no photo');
select t.fails('select * from public.leadership', 'visitors cannot read the table');
reset role;

-- The S1 marks the release; the stamp records who.
set role authenticated;
select t.as('00000000-0000-0000-0000-00000000a002');
update public.roster set photo_release = 'no_names' where full_name = 'Alex Cadet';
reset role;
select t.ok((select photo_release_by from public.roster where full_name = 'Alex Cadet') = '00000000-0000-0000-0000-00000000a002', 'release stamped');
set role anon;
select t.ok((select name from public.public_leadership('a0000000-0000-0000-0000-000000000000') where key = 'battalion_commander') is null, 'no names: name hidden');
select t.ok((select portrait from public.public_leadership('a0000000-0000-0000-0000-000000000000') where key = 'battalion_commander') = 'https://img/bc.jpg', 'no names: photo shown');
reset role;

-- Members still see the full entry in the portal.
set role authenticated;
select t.as('00000000-0000-0000-0000-00000000a003');
select t.ok((select name from public.leadership where key = 'battalion_commander') = 'Alex Cadet', 'portal keeps the name');
-- A cadet can't change their own release, and nobody writes leadership directly.
select t.ok(t.rows($$update public.roster set photo_release = 'cleared' where full_name = 'Alex Cadet'$$) = 0, 'cadet cannot mark own release');
select t.fails($$insert into public.leadership (key, name) values ('x', 'y')$$, 'no direct writes');
reset role;
select set_config('request.jwt.claims', '', false);

-- A new profile photo reaches the site; a position change moves the entry.
update public.profiles set portrait = 'https://img/new.jpg' where user_id = '00000000-0000-0000-0000-00000000a003';
select t.ok((select portrait from public.leadership where key = 'battalion_commander') = 'https://img/new.jpg', 'photo follows profile');
update public.roster set position = 'Battalion XO' where full_name = 'Alex Cadet';
select t.ok(not exists (select 1 from public.leadership where key = 'battalion_commander'), 'old slot cleared');
select t.ok((select slot from public.leadership where key = 'battalion_xo') = 'battalion_xo', 'new slot filled');
delete from public.roster where full_name = 'Bo Cadet';
select t.ok(not exists (select 1 from public.leadership where key = 'commander_alpha'), 'removed entry leaves');

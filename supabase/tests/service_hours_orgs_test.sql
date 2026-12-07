-- Service hours for any organization. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false); -- NHS adviser
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'cadet', null, false); -- NHS vice president
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 'cadet');              -- JROTC cadet, NHS member
select t.user('00000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-000000000000', 's1_adjutant');        -- JROTC staff, not in NHS
select t.user('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 'cadet', null, false);

insert into public.organizations (id, school_id, template, name, slug, settings) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'club', 'NHS', 'nhs',
   '{"service_hours": {"required": 20}}'),
  ('0a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'club', 'Key Club', 'key-club',
   '{"service_hours": {"approve_level": 100}}'),
  ('0b000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000000', 'club', 'B NHS', 'nhs', '{}');
insert into public.memberships (organization_id, user_id, role, status) values
  ('0a000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'adviser', 'active'),
  ('0a000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'vice_president', 'active'),
  ('0a000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a3', 'member', 'active'),
  ('0a000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a2', 'officer', 'active'),
  ('0a000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a3', 'member', 'active');

set role authenticated;

-- A member logs hours for NHS
select t.as('00000000-0000-0000-0000-0000000000a3');
insert into public.service_hours (organization_id, linked_user_id, activity_name, date, total_hours, reviewed_by, status)
values ('0a000000-0000-0000-0000-000000000001', auth.uid(), 'Food bank', current_date, 3, auth.uid(), 'pending');
select t.ok((select organization_id = '0a000000-0000-0000-0000-000000000001' and reviewed_by is null
             and school_id = 'a0000000-0000-0000-0000-000000000000' from public.service_hours),
            'Club member logs hours; review fields cannot be preset');
select t.fails($$insert into public.service_hours (organization_id, linked_user_id, activity_name, total_hours, status)
                 values ('0a000000-0000-0000-0000-000000000001', auth.uid(), 'x', 1, 'approved')$$,
               'Cannot log hours as already approved');
select t.fails($$insert into public.service_hours (organization_id, linked_user_id, activity_name, total_hours)
                 values ('0a000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'x', 1)$$,
               'A member cannot log hours for someone else');
select t.fails($$insert into public.service_hours (organization_id, linked_user_id, activity_name, total_hours)
                 values ('0b000000-0000-0000-0000-000000000001', auth.uid(), 'x', 1)$$,
               'Cannot log hours to another school''s organization');
select t.ok(t.rows($$update public.service_hours set status = 'approved'$$) = 0, 'A member cannot approve hours');
-- JROTC hours keep the JROTC rule: cadets (level 1) cannot submit (command 45+ only)
select t.fails($$insert into public.service_hours (linked_user_id, activity_name, total_hours)
                 values (auth.uid(), 'JROTC event', 1)$$, 'JROTC rule unchanged: cadets below 45 cannot submit');
insert into public.service_hours (organization_id, linked_user_id, activity_name, date, total_hours)
values ('0a000000-0000-0000-0000-000000000002', auth.uid(), 'Park cleanup', current_date, 2);
select t.ok((select count(*) from public.service_hours) = 2, 'Member sees their own hours in both clubs');

-- NHS vice president reviews NHS hours; as a Key Club officer (no Log and approve service hours) they don't
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok((select count(*) from public.service_hours) = 1, 'NHS reviewer sees NHS hours only (Key Club officers lack Log and approve service hours)');
select t.ok(t.rows($$update public.service_hours set status = 'approved', review_note = 'Thanks'$$) = 1, 'Vice president (Log and approve service hours) approves');
select t.ok((select reviewed_by = '00000000-0000-0000-0000-0000000000a2' and reviewed_at is not null
             from public.service_hours where activity_name = 'Food bank'), 'Reviewer and time are stamped');
insert into public.service_hours (organization_id, linked_user_id, activity_name, date, total_hours)
values ('0a000000-0000-0000-0000-000000000001', auth.uid(), 'Tutoring', current_date, 5);
select t.fails($$update public.service_hours set status = 'approved' where activity_name = 'Tutoring'$$,
               'Nobody approves their own hours');
select t.ok((select approved_year = 3 and required = 20 and entries = 1 from public.org_hours_summary('0a000000-0000-0000-0000-000000000001')
             where user_id = '00000000-0000-0000-0000-0000000000a3'), 'Summary: approved hours vs requirement');
select t.ok((select pending_year = 5 from public.org_hours_summary('0a000000-0000-0000-0000-000000000001')
             where user_id = '00000000-0000-0000-0000-0000000000a2'), 'Summary: pending hours');

select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok(t.rows($$update public.service_hours set status = 'approved' where activity_name = 'Tutoring'$$) = 1,
            'The adviser approves the vice president''s hours');

-- JROTC staff who are not in NHS see nothing from NHS
select t.as('00000000-0000-0000-0000-0000000000a4');
select t.ok((select count(*) from public.service_hours where organization_id = '0a000000-0000-0000-0000-000000000001') = 0,
            'JROTC staff cannot see club hours');
select t.ok((select count(*) from public.org_hours_summary('0a000000-0000-0000-0000-000000000001')) = 0,
            'Non-reviewers get no summary');
insert into public.service_hours (linked_user_id, activity_name, total_hours)
values (auth.uid(), 'Color guard', 2);
select t.ok((select organization_id = app.jrotc_org_id('a0000000-0000-0000-0000-000000000000') from public.service_hours
             where activity_name = 'Color guard'), 'JROTC page without organization_id still files under JROTC');

-- Member withdraws a pending entry; leaving keeps history visible
select t.as('00000000-0000-0000-0000-0000000000a3');
select t.ok(t.rows($$delete from public.service_hours where activity_name = 'Park cleanup'$$) = 1, 'Member withdraws pending hours');
select t.ok(t.rows($$delete from public.service_hours where activity_name = 'Food bank'$$) = 0, 'Approved hours cannot be withdrawn');
update public.memberships set status = 'left' where organization_id = '0a000000-0000-0000-0000-000000000001' and user_id = auth.uid();
select t.ok((select count(*) from public.service_hours where activity_name = 'Food bank') = 1, 'Hours stay visible after leaving');
select t.fails($$insert into public.service_hours (organization_id, linked_user_id, activity_name, total_hours)
                 values ('0a000000-0000-0000-0000-000000000001', auth.uid(), 'x', 1)$$, 'Former members cannot log new hours');

select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok((select count(*) from public.service_hours) = 0, 'Other schools see nothing');
reset role;

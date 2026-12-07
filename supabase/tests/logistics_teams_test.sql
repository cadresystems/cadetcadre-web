-- Logistics & teams tables. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');

-- School A
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'battalion_commander');  -- 90
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 's4_logistics');         -- 70
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 'company_s4_assistant', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-000000000000', 'company_commander', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a5', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a6', 'a0000000-0000-0000-0000-000000000000', 'company_commander', 'Bravo');
select t.user('00000000-0000-0000-0000-0000000000a7', 'a0000000-0000-0000-0000-000000000000', 's3_operations');        -- 70
select t.user('00000000-0000-0000-0000-0000000000a8', 'a0000000-0000-0000-0000-000000000000', 'company_s5_assistant', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a9', 'a0000000-0000-0000-0000-000000000000', 'company_s2_assistant', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000aa', 'a0000000-0000-0000-0000-000000000000', 's5_public_affairs');
select t.user('00000000-0000-0000-0000-0000000000ab', 'a0000000-0000-0000-0000-000000000000', 'company_s6_assistant', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000ac', 'a0000000-0000-0000-0000-000000000000', 'company_s6_assistant', 'Bravo');
select t.user('00000000-0000-0000-0000-0000000000ad', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha', false); -- unapproved
-- School B
select t.user('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 'battalion_commander');

-- Seed School B rows as superuser.
insert into public.special_teams (school_id, key, name, internal_notes)
  values ('b0000000-0000-0000-0000-000000000000', 'drill-team', 'B Drill', 'B secret');
insert into public.fundraiser_entries (school_id, company, cadet_name, amount, order_number)
  values ('b0000000-0000-0000-0000-000000000000', 'Alpha', 'B Cadet', 20, '1112011-0000000001');
insert into public.orders (school_id, content, issuer_role) values ('b0000000-0000-0000-0000-000000000000', 'B order', 'battalion_commander');

set role authenticated;

-- ── special_teams ───────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');
insert into public.special_teams (key, name, internal_notes, commander_uids)
  values ('drill-team', 'Drill', 'A secret', array['00000000-0000-0000-0000-0000000000a5'::uuid]);
select t.ok((select school_id from public.special_teams where key = 'drill-team' and name = 'Drill')
            = 'a0000000-0000-0000-0000-000000000000', 'Admin creates a team; school_id defaults to own school');
select t.ok((select count(*) from public.special_teams) = 1, 'School A admin sees only School A teams');
select t.fails($$update public.special_teams set school_id = 'b0000000-0000-0000-0000-000000000000'$$,
               'Team cannot move to another school');
select t.fails($$insert into public.special_teams (school_id, key, name)
                 values ('b0000000-0000-0000-0000-000000000000', 'x', 'x')$$, 'Cannot create a team in another school');
select t.ok(t.rows($$delete from public.special_teams where name = 'B Drill'$$) = 0, 'Cannot delete another school''s team');

select t.as('00000000-0000-0000-0000-0000000000a5');
select t.ok(t.rows($$update public.special_teams set description = 'by commander' where key = 'drill-team'$$) = 1,
            'Team commander (a cadet) updates their own team');
select t.fails($$insert into public.special_teams (key, name) values ('new', 'New')$$, 'Cadet cannot create a team');
select t.ok(t.rows($$delete from public.special_teams$$) = 0, 'Cadet cannot delete a team');

select t.as('00000000-0000-0000-0000-0000000000a4');
select t.ok(t.rows($$update public.special_teams set description = 'x'$$) = 0,
            'Company commander who is not a team commander cannot edit it');
select t.fails($$insert into public.special_team_results (team_id, event, placement)
                 select id, 'State', '1st' from public.special_teams where key = 'drill-team'$$,
               'Company commander without Manage teams cannot log a team result');
select t.grant('a0000000-0000-0000-0000-000000000000', 'company_commander', 'manage_teams');
insert into public.special_team_results (team_id, event, placement)
  select id, 'State', '1st' from public.special_teams where key = 'drill-team';
select t.ok((select count(*) from public.special_team_results) = 1, 'Company commander with Manage teams logs a team result');

select t.as('00000000-0000-0000-0000-0000000000a5');
select t.fails($$insert into public.special_team_results (team_id, event)
                 select id, 'X' from public.special_teams limit 1$$, 'Cadet cannot log a team result');
select t.ok((select count(*) from public.special_team_results) = 1, 'Cadet reads team results');
reset role;

set role anon;
select t.ok((select count(*) from public.special_teams) = 2, 'Public reads team cards of active schools');
select t.fails($$select internal_notes from public.special_teams$$, 'Public cannot read internal notes');
select t.fails($$select commander_emails from public.special_teams$$, 'Public cannot read commander emails');
reset role;

-- ── orders ──────────────────────────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a2');  -- S4, level 70
select t.fails($$insert into public.orders (content, issuer_role) values ('S4 order', 's4_logistics')$$,
               'S4 without Post announcements cannot issue orders');
select t.grant('a0000000-0000-0000-0000-000000000000', 's4_logistics', 'post_announcements');
insert into public.orders (content, issuer_role) values ('S4 order', 's4_logistics');
select t.fails($$insert into public.orders (content, issuer_role) values ('fake', 'battalion_commander')$$,
               'Cannot issue an order under someone else''s role');
select t.as('00000000-0000-0000-0000-0000000000a1');
insert into public.orders (content, issuer_role) values ('BC order', 'battalion_commander');
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok(t.rows($$delete from public.orders where content = 'BC order'$$) = 0, 'S4 cannot delete a higher issuer''s order');
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.fails($$insert into public.orders (content, issuer_role) values ('x', 'cadet')$$, 'Cadet cannot issue orders');
select t.ok((select count(*) from public.orders) = 2, 'Cadet reads own school''s orders only');
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok(t.rows($$delete from public.orders where content = 'S4 order'$$) = 1, 'BC deletes a lower issuer''s order');

-- ── uniform_requests ────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a3');  -- Alpha S4 assistant
insert into public.uniform_requests (cadet_name, company, item, detail, requested_by_uid)
  values ('Someone Else', 'Alpha', 'PT Gear', 'Small', '00000000-0000-0000-0000-0000000000a3'),
         ('CADET 0000', 'Alpha', 'Ribbons', 'N-1-4', '00000000-0000-0000-0000-0000000000a3');
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.fails($$insert into public.uniform_requests (cadet_name, company, item) values ('x', 'Alpha', 'x')$$,
               'Cadet cannot submit uniform requests');
select t.ok((select count(*) from public.uniform_requests) = 1, 'Cadet sees only requests in their own name');
select t.as('00000000-0000-0000-0000-0000000000a6');
select t.ok((select count(*) from public.uniform_requests) = 0, 'Bravo commander does not see Alpha requests');
select t.as('00000000-0000-0000-0000-0000000000a4');
select t.ok((select count(*) from public.uniform_requests) = 2, 'Alpha commander sees Alpha requests');
select t.as('00000000-0000-0000-0000-0000000000a3');
select t.ok(t.rows($$update public.uniform_requests set status = 'Approved' where cadet_name = 'Someone Else'$$) = 0, 'Requester cannot approve their own request');
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok(t.rows($$update public.uniform_requests set status = 'Approved' where cadet_name = 'Someone Else'$$) = 1, 'S4 approves');
select t.as('00000000-0000-0000-0000-0000000000a3');
select t.fails($$update public.uniform_requests set status = 'Issued', item = 'Other' where cadet_name = 'Someone Else'$$,
               'Requester cannot change other fields while marking received');
select t.ok(t.rows($$update public.uniform_requests set status = 'Issued' where cadet_name = 'Someone Else'$$) = 1, 'Requester marks the approved item received');
select t.ok(t.rows($$update public.uniform_requests set status = 'Approved'$$) = 0, 'Requester cannot move it back');
select t.ok(t.rows($$delete from public.uniform_requests$$) = 0, 'Requester cannot delete');

-- uniform_form_requests: no client inserts.
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.fails($$insert into public.uniform_form_requests (status) values ('new')$$, 'Clients cannot create form requests');

-- ── uniform_sizes and status ────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a3');
insert into public.uniform_sizes (key, company, cadet_name, pt_shirt_size)
  values ('Alpha_x', 'Alpha', 'Cadet X', 'M');
select t.fails($$insert into public.uniform_sizes (key, company, cadet_name) values ('Bravo_x', 'Bravo', 'Y')$$,
               'S4 assistant cannot enter sizes for another company');
insert into public.uniform_size_status (key, company, status) values ('Alpha', 'Alpha', 'submitted');
select t.fails($$insert into public.uniform_size_status (key, company) values ('Bravo', 'Bravo')$$,
               'S4 assistant cannot set another company''s status');
select t.ok(t.rows($$delete from public.uniform_sizes$$) = 0, 'Only staff delete size records');
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.ok((select count(*) from public.uniform_sizes) = 1, 'Cadet can read sizes (not sensitive)');
select t.ok(t.rows($$update public.uniform_sizes set pt_shirt_size = 'L'$$) = 0, 'Cadet cannot edit sizes');
select t.ok((select count(*) from public.uniform_size_status) = 0, 'Cadet cannot read company status');
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok(t.rows($$update public.uniform_size_status set status = 'draft'$$) = 1, 'Battalion S4 reopens a company');

-- ── supply_requests ─────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a4');
insert into public.supply_requests (requested_by_uid, item) values ('00000000-0000-0000-0000-0000000000a4', 'Paper');
select t.fails($$insert into public.supply_requests (requested_by_uid, item) values ('00000000-0000-0000-0000-0000000000a6', 'x')$$,
               'Cannot submit a supply request as someone else');
select t.ok(t.rows($$update public.supply_requests set status = 'Approved'$$) = 0, 'Requester cannot approve');
select t.as('00000000-0000-0000-0000-0000000000a6');
select t.ok((select count(*) from public.supply_requests) = 0, 'Others do not see your supply request');
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.fails($$insert into public.supply_requests (requested_by_uid, item) values ('00000000-0000-0000-0000-0000000000a5', 'x')$$,
               'Cadet (below 45) cannot request supplies');
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok(t.rows($$update public.supply_requests set status = 'Approved'$$) = 1, 'Admin (80+) approves supplies');

-- ── fundraiser_entries ──────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a4');  -- Alpha commander
select t.fails($$insert into public.fundraiser_entries (company, cadet_name, amount) values ('Alpha', 'x', 1)$$,
               'Company commander without Manage fundraisers cannot log payments');
select t.grant('a0000000-0000-0000-0000-000000000000', 'company_commander', 'manage_fundraisers');
insert into public.fundraiser_entries (company, cadet_name, amount, linked_user_id, order_number)
  values ('Alpha', 'Cadet', 10, '00000000-0000-0000-0000-0000000000a5', '1112011-0000000002');
select t.fails($$insert into public.fundraiser_entries (company, cadet_name, amount) values ('Bravo', 'x', 1)$$,
               'Company commander cannot log another company''s payment');
select t.ok(public.fundraiser_order_number_taken('1112011-0000000002'), 'Order number check finds own school''s entry');
select t.ok(not public.fundraiser_order_number_taken('1112011-0000000001'), 'Order number check ignores other schools');
select t.ok(t.rows($$delete from public.fundraiser_entries$$) = 0, 'Company commander cannot delete entries');
select t.as('00000000-0000-0000-0000-0000000000a6');
select t.ok((select count(*) from public.fundraiser_entries) = 0, 'Bravo commander does not see Alpha payments');
select t.ok(t.rows($$update public.fundraiser_entries set voided = true$$) = 0, 'Bravo commander cannot void Alpha payments');
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.ok((select count(*) from public.fundraiser_entries) = 1, 'Cadet sees their own payment');
select t.ok(not public.fundraiser_order_number_taken('1112011-0000000002'), 'Order number check answers nothing to cadets');
select t.as('00000000-0000-0000-0000-0000000000a7');
select t.ok((select count(*) from public.fundraiser_entries) = 1, 'S3 (70+) sees all of own school only');

-- ── S2 ──────────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');  -- level 90
insert into public.s2_items (name, area) values ('Rifle 1', 'rifle');
insert into public.s2_inspections (assigned_to_uid, item_snapshots)
  values ('00000000-0000-0000-0000-0000000000a9', '[]');
select t.as('00000000-0000-0000-0000-0000000000a9');
select t.ok((select count(*) from public.s2_inspections) = 1, 'Assistant sees their inspection');
select t.ok(t.rows($$update public.s2_inspections set status = 'submitted', notes = 'done', photo_url = 'u'$$) = 1,
            'Assistant submits their inspection');
select t.fails($$update public.s2_inspections set status = 'approved'$$, 'Assistant cannot approve');
select t.fails($$insert into public.s2_items (name) values ('x')$$, 'Assistant cannot add S2 items');
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.ok((select count(*) from public.s2_inspections) = 0, 'Other cadets do not see inspections');

-- ── S5 shop ─────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000aa');
insert into public.s5_shop (type, title, published) values ('post', 'Draft', false), ('post', 'Live', true);
select t.as('00000000-0000-0000-0000-0000000000a8');
select t.ok((select count(*) from public.s5_shop) = 1, 'S5 assistant sees published items only');
select public.s5_shop_set_completion((select id from public.s5_shop where title = 'Live'), 'completions', 'r1', null,
                                     '{"completed": true}');
select public.s5_shop_set_completion((select id from public.s5_shop where title = 'Live'), 'completions', 'r2', null,
                                     '{"completed": false}');
select t.ok((select completions ? 'r1' and completions ? 'r2' from public.s5_shop where title = 'Live'),
            'Completion updates keep each other''s entries');
select t.fails($$update public.s5_shop set published = false$$, 'S5 assistant cannot unpublish');
select t.fails($$update public.s5_shop set title = 'x', completions = '{}'$$, 'S5 assistant cannot edit content');

-- ── S6 ──────────────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');
insert into public.s6_carts (key, name) values ('jrotc-cart', 'JROTC Cart');
insert into public.s6_tasks (cart_id, name) select id, 'Locked' from public.s6_carts;
select t.fails($$insert into public.s6_carts (key, name) values ('jrotc-cart', 'Dup')$$, 'Default cart seeds only once');
select t.as('00000000-0000-0000-0000-0000000000ab');
insert into public.s6_checklists (key, date, cart_id)
  select current_date || '_' || id, current_date, id from public.s6_carts;
select t.ok(t.rows($$update public.s6_checklists set status = 'submitted',
                     completed_by_uid = '00000000-0000-0000-0000-0000000000ab'$$) = 1, 'S6 assistant completes a checklist');
select t.fails($$insert into public.s6_carts (name) values ('x')$$, 'Assistant cannot add carts');
select t.as('00000000-0000-0000-0000-0000000000ac');
select t.ok(t.rows($$update public.s6_checklists set status = 'submitted',
                 completed_by_uid = '00000000-0000-0000-0000-0000000000ac'$$) = 0, 'Another assistant cannot take over a completed checklist');
select t.ok(t.rows($$update public.s6_checklists set items = '[]'$$) = 0, 'Another assistant cannot edit it at all');

-- ── participation and service hours ─────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a7');
insert into public.participation_events (name, date) values ('Swim meet', current_date);
insert into public.participation_entries (event_id, cadet_name, company)
  select id, 'Cadet', 'Alpha' from public.participation_events;
select t.fails($$update public.participation_entries set company = 'Bravo'$$, 'Participation entries never change');
select t.as('00000000-0000-0000-0000-0000000000a4');
select t.ok((select count(*) from public.participation_entries) = 1, 'Command (45+) reads participation');
select t.fails($$insert into public.participation_events (name) values ('x')$$, 'Command cannot create events');
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.ok((select count(*) from public.participation_events) = 0, 'Cadet cannot read participation');
select t.as('00000000-0000-0000-0000-0000000000a7');
delete from public.participation_events;
select t.ok((select count(*) from public.participation_entries) = 0, 'Deleting an event removes its entries');

select t.as('00000000-0000-0000-0000-0000000000a4');
insert into public.service_hours (linked_user_id, activity_name, total_hours)
  values ('00000000-0000-0000-0000-0000000000a4', 'Food bank', 3);
select t.fails($$insert into public.service_hours (linked_user_id, activity_name, total_hours)
                 values ('00000000-0000-0000-0000-0000000000a5', 'x', 1)$$, 'Cannot log hours for someone else');
select t.fails($$insert into public.service_hours (linked_user_id, activity_name, total_hours, status)
                 values ('00000000-0000-0000-0000-0000000000a4', 'x', 1, 'approved')$$, 'Cannot submit pre-approved hours');
select t.ok(t.rows($$update public.service_hours set status = 'approved'$$) = 0, 'Submitter cannot approve own hours');
select t.as('00000000-0000-0000-0000-0000000000a6');
select t.ok((select count(*) from public.service_hours) = 0, 'Others do not see your hours');
select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok(t.rows($$update public.service_hours set status = 'approved'$$) = 0, 'S4 without Log and approve service hours cannot approve');
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok(t.rows($$update public.service_hours set status = 'approved'$$) = 1, 'Battalion commander (Administrator) approves hours');

-- ── unapproved and cross-school ─────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000ad');
select t.ok((select count(*) from public.orders) = 0, 'Unapproved account reads no orders');
select t.ok((select count(*) from public.uniform_sizes) = 0, 'Unapproved account reads no sizes');

select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok((select count(*) from public.fundraiser_entries) = 1, 'School B admin sees only School B payments');
select t.ok((select count(*) from public.uniform_requests) = 0, 'School B sees no School A uniform requests');
select t.ok((select count(*) from public.s5_shop) + (select count(*) from public.s6_carts)
            + (select count(*) from public.s2_items) + (select count(*) from public.service_hours) = 0,
            'School B sees none of School A''s shop, cart, S2 or hours rows');
select t.ok((select internal_notes from public.special_teams where key = 'drill-team') = 'B secret',
            'School B reads its own team notes only');
select t.ok(t.rows($$update public.uniform_sizes set pt_shirt_size = 'XL'$$) = 0, 'School B cannot edit School A sizes');
reset role;

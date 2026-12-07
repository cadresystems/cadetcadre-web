-- Awards & boards: ribbons/arcs/medals/cords, recommendations, promotion
-- boards and scores, achievement wall, scholarship board, AFI prep, Cadet
-- Challenge and Honor Company. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active'),
  ('e0000000-0000-0000-0000-000000000000', 'school-e', 'School E', 'pending');

-- School A accounts
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 's1_adjutant');          -- 70, board manager
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');       -- 1
select t.user('00000000-0000-0000-0000-0000000000a3', 'a0000000-0000-0000-0000-000000000000', 'company_xo', 'Alpha');  -- 50
select t.user('00000000-0000-0000-0000-0000000000a4', 'a0000000-0000-0000-0000-000000000000', 'company_s1_assistant', 'Alpha'); -- 35
select t.user('00000000-0000-0000-0000-0000000000a5', 'a0000000-0000-0000-0000-000000000000', 's4_logistics');        -- 70
select t.user('00000000-0000-0000-0000-0000000000a6', 'a0000000-0000-0000-0000-000000000000', 'sergeant_major');      -- 80
select t.user('00000000-0000-0000-0000-0000000000a7', 'a0000000-0000-0000-0000-000000000000', 'company_xo', 'Bravo');  -- 50
select t.user('00000000-0000-0000-0000-0000000000a8', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha', false); -- unapproved
-- Ticked in the role editor for these tests (not in the starting permissions).
select t.grant('a0000000-0000-0000-0000-000000000000', 'company_xo', 'manage_awards', 'run_boards');
select t.grant('a0000000-0000-0000-0000-000000000000', 's4_logistics', 'manage_awards');
-- School B
select t.user('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 'battalion_commander');

insert into public.roster (id, school_id, full_name, company, linked_user_id) values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000000', 'Cadet One', 'Alpha',
   '00000000-0000-0000-0000-0000000000a2'),
  ('a1000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000000', 'Cadet Two', 'Alpha', null);

-- School B data that school A must never see or touch
insert into public.ribbon_types (id, school_id, name) values
  ('bb000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000000', 'B Ribbon');
insert into public.ribbon_types (school_id, name) values
  ('e0000000-0000-0000-0000-000000000000', 'Pending school ribbon');
insert into public.promotion_boards (id, school_id, title, status) values
  ('bb000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000000', 'B Board', 'open');
insert into public.cadet_challenge_records (school_id, key, company, cycle_number, cadet_name) values
  ('b0000000-0000-0000-0000-000000000000', 'Alpha_1_x', 'Alpha', 1, 'B Cadet');
insert into public.honor_company_entries (school_id, company, points) values
  ('b0000000-0000-0000-0000-000000000000', 'Alpha', 10);

set role authenticated;

-- ── Catalogs ─────────────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');
insert into public.ribbon_types (name, code) values ('Good Conduct', 'N-1-1');
insert into public.medal_types (name) values ('Valor');
select t.ok((select school_id from public.ribbon_types where name = 'Good Conduct')
            = 'a0000000-0000-0000-0000-000000000000', 'Staff creates ribbon type; school_id defaults to own school');
select t.ok((select count(*) from public.ribbon_types) = 1, 'Signed-in staff see only their own school''s ribbon types');
select t.fails($$insert into public.ribbon_types (school_id, name) values ('b0000000-0000-0000-0000-000000000000', 'x')$$,
               'Cannot create a ribbon type in another school');
select t.ok(t.rows($$update public.ribbon_types set precedence = 1$$) = 1, 'Staff reorders only own school''s types');
select t.as('00000000-0000-0000-0000-0000000000a7');
select t.ok(t.rows($$delete from public.ribbon_types$$) = 0, 'Company XO (below battalion level) cannot delete ribbon types');
select t.as('00000000-0000-0000-0000-0000000000a1');
select t.fails($$update public.ribbon_types set school_id = 'b0000000-0000-0000-0000-000000000000'$$,
               'Cannot move a ribbon type to another school');

select t.as('00000000-0000-0000-0000-0000000000a2');
select t.fails($$insert into public.ribbon_types (name) values ('Cadet ribbon')$$, 'Cadet cannot create ribbon types');
select t.ok((select count(*) from public.medal_types) = 1, 'Signed-in member reads medal types');

select t.as('00000000-0000-0000-0000-0000000000a8');
select t.ok((select count(*) from public.medal_types) = 0, 'Unapproved account reads nothing');

select t.as('00000000-0000-0000-0000-0000000000a6');
select t.ok(t.rows($$delete from public.medal_types$$) = 1, 'Admin (80) deletes types');
reset role;

set role anon;
select t.ok((select count(*) from public.ribbon_types) = 2, 'Visitors read ribbon types of active schools');
select t.ok(not exists (select 1 from public.ribbon_types where name = 'Pending school ribbon'), 'Pending school catalog hidden');
select t.fails($$select * from public.medal_types$$, 'Visitors cannot read medal types');
reset role;

-- ── Awards ───────────────────────────────────────────────────────────────
set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a3');
insert into public.ribbon_awards (roster_doc_id, ribbon_name, company) values
  ('a1000000-0000-0000-0000-000000000001', 'Good Conduct', 'Alpha');
insert into public.cord_awards (roster_doc_id, item_name) values
  ('a1000000-0000-0000-0000-000000000002', 'Honor Cord'),
  ('a1000000-0000-0000-0000-000000000001', 'Service Cord');
select t.ok(t.rows($$update public.ribbon_awards set status = 'issued'$$) = 0, 'Company command (45) with Manage awards awards but cannot update awards');

select t.as('00000000-0000-0000-0000-0000000000a4');
select t.fails($$insert into public.ribbon_awards (ribbon_name) values ('x')$$, 'Assistant (35) cannot award ribbons');

select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok((select count(*) from public.ribbon_awards) = 1, 'Cadet reads ribbon awards');
select t.ok((select count(*) from public.cord_awards) = 1, 'Cadet reads only their own cord award');

select t.as('00000000-0000-0000-0000-0000000000a5');
select t.ok(t.rows($$update public.ribbon_awards set status = 'issued', issued_at = now()$$) = 1, 'S4 (Manage awards ticked) marks ribbon issued');

select t.as('00000000-0000-0000-0000-0000000000b1');
select t.ok((select count(*) from public.ribbon_awards) = 0, 'Other school cannot read awards');
select t.ok(t.rows($$delete from public.ribbon_awards$$) = 0, 'Other school cannot delete awards');

-- ── Recommendations ──────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a2');
insert into public.ribbon_recommendations (cadet_display_name, reason, recommender_name, submitted_by_uid)
  values ('Cadet Two', 'Helped at every event this year', 'Cadet One', '00000000-0000-0000-0000-0000000000a2');
select t.fails($$insert into public.ribbon_recommendations (cadet_display_name, reason, recommender_name, submitted_by_uid)
                 values ('Cadet Two', 'short', 'Cadet One', '00000000-0000-0000-0000-0000000000a2')$$,
               'Recommendation reason must be 10+ characters');
select t.fails($$insert into public.ribbon_recommendations (cadet_display_name, reason, recommender_name, submitted_by_uid)
                 values ('Cadet Two', 'Helped at every event', 'Someone', '00000000-0000-0000-0000-0000000000a3')$$,
               'Cannot submit a recommendation as someone else');
select t.fails($$insert into public.ribbon_recommendations (cadet_display_name, reason, recommender_name, submitted_by_uid, status)
                 values ('Cadet Two', 'Helped at every event', 'Cadet One', '00000000-0000-0000-0000-0000000000a2', 'approved')$$,
               'Cannot submit an already-approved recommendation');
select t.ok((select count(*) from public.ribbon_recommendations) = 0, 'Cadet cannot read recommendations');

select t.as('00000000-0000-0000-0000-0000000000a8');
select t.fails($$insert into public.ribbon_recommendations (cadet_display_name, reason, recommender_name, submitted_by_uid)
                 values ('Cadet Two', 'Helped at every event', 'Pending', '00000000-0000-0000-0000-0000000000a8')$$,
               'Unapproved account cannot submit');

select t.as('00000000-0000-0000-0000-0000000000a3');
select t.ok((select count(*) from public.ribbon_recommendations) = 1, 'Command (45) reads recommendations');
select t.ok(t.rows($$update public.ribbon_recommendations set status = 'rejected'$$) = 0, 'Command (45) cannot review, even with Manage awards');

select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok(t.rows($$update public.ribbon_recommendations set status = 'approved', reviewed_at = now()$$) = 1, 'Staff reviews');

-- ── Promotion boards ─────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a5');
select t.fails($$insert into public.promotion_boards (title) values ('S4 board')$$, 'S4 (70) cannot create boards');

select t.as('00000000-0000-0000-0000-0000000000a1');
insert into public.promotion_boards (id, title, status, company_status) values
  ('aa000000-0000-0000-0000-000000000001', 'Board 1', 'open', '{"Alpha":{"submitted":false},"Bravo":{"submitted":false}}');
insert into public.promotion_scores (board_id, roster_doc_id, company, cadet_name) values
  ('aa000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'Alpha', 'Cadet One'),
  ('aa000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002', 'Bravo', 'Cadet Two');
select t.ok((select count(*) from public.promotion_boards) = 1, 'S1 sees only own school''s boards');

select t.as('00000000-0000-0000-0000-0000000000a3');
select public.promotion_board_patch_company('aa000000-0000-0000-0000-000000000001', 'Alpha', '{"submitted":true,"submittedByName":"XO"}');
select t.ok((select company_status #>> '{Alpha,submitted}' from public.promotion_boards) = 'true'
            and (select company_status #>> '{Alpha,submittedByName}' from public.promotion_boards) = 'XO',
            'Company XO submits own company (merged into company_status)');
select t.fails($$select public.promotion_board_patch_company('aa000000-0000-0000-0000-000000000001', 'Bravo', '{"submitted":true}')$$,
               'Company XO cannot submit another company');
select t.fails($$update public.promotion_boards set status = 'closed'$$, 'Company XO cannot close the board');
select t.ok(t.rows($$update public.promotion_scores set scores = '{"c1":100}', total_score = 100, updated_by_name = 'XO'$$) = 1,
            'Company XO scores only own company''s cadets');
select t.fails($$update public.promotion_scores set company = 'Bravo'$$, 'Company XO cannot move a score to another company');
select t.fails($$update public.promotion_scores set cadet_name = 'Renamed'$$, 'Company XO cannot change score identity fields');
select t.ok(t.rows($$delete from public.promotion_scores$$) = 0, 'Company XO cannot delete scores');

select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok((select count(*) from public.promotion_scores) = 2, 'Members read scores');
select t.ok(t.rows($$update public.promotion_scores set total_score = 1200$$) = 0, 'Cadet cannot change scores');

select t.as('00000000-0000-0000-0000-0000000000a1');
select public.promotion_board_patch_company('aa000000-0000-0000-0000-000000000001', 'Alpha', '{"submitted":false}');
select t.ok((select company_status #>> '{Alpha,submitted}' from public.promotion_boards) = 'false'
            and (select company_status #>> '{Alpha,submittedByName}' from public.promotion_boards) = 'XO',
            'S1 unlocks a company and keeps its other fields');
select t.ok(t.rows($$update public.promotion_boards set status = 'closed'$$) = 1, 'S1 closes the board');
select t.ok(t.rows($$delete from public.promotion_boards where id = 'bb000000-0000-0000-0000-000000000002'$$) = 0,
            'S1 cannot delete another school''s board');
delete from public.promotion_boards;
select t.ok((select count(*) from public.promotion_scores) = 0, 'Deleting a board removes its scores');

-- ── Achievement wall, AFI prep ───────────────────────────────────────────
insert into public.achievement_wall (cadet_name, title) values ('Cadet One', 'Eagle Scout');
insert into public.afi_sessions (id, title) values ('aa000000-0000-0000-0000-000000000002', 'AFI 2026');

select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok((select count(*) from public.achievement_wall) = 1, 'Cadet reads the achievement wall');
select t.fails($$insert into public.achievement_wall (cadet_name, title) values ('Me', 'Me')$$, 'Cadet cannot post achievements');
select t.ok(t.rows($$update public.afi_sessions set ratings = '{}'$$) = 0, 'Cadet cannot rate AFI');

select t.as('00000000-0000-0000-0000-0000000000a3');
select t.ok(t.rows($$update public.afi_sessions set ratings = '{"a::b":"outstanding"}'$$) = 1, 'Command (45) rates AFI items');
select t.fails($$update public.afi_sessions set finalized = true$$, 'Command (45) cannot finalize AFI');
select t.fails($$insert into public.afi_sessions (title) values ('x')$$, 'Command (45) cannot create AFI sessions');

-- ── Scholarship board ────────────────────────────────────────────────────
select t.as('00000000-0000-0000-0000-0000000000a1');
insert into public.scholarship_board (id, title, bookmarked_by) values
  ('aa000000-0000-0000-0000-000000000003', 'ROTC Scholarship', '{00000000-0000-0000-0000-0000000000a3}');

select t.as('00000000-0000-0000-0000-0000000000a2');
select public.scholarship_toggle_bookmark('aa000000-0000-0000-0000-000000000003', true);
select t.ok((select bookmarked_by from public.scholarship_board)
            = '{00000000-0000-0000-0000-0000000000a3,00000000-0000-0000-0000-0000000000a2}', 'Cadet bookmarks');
select t.fails($$update public.scholarship_board set bookmarked_by = '{}'$$, 'Cadet cannot remove others'' bookmarks');
select t.fails($$update public.scholarship_board set title = 'Mine'$$, 'Cadet cannot edit an opportunity');
select public.scholarship_toggle_bookmark('aa000000-0000-0000-0000-000000000003', false);
select t.ok((select bookmarked_by from public.scholarship_board) = '{00000000-0000-0000-0000-0000000000a3}', 'Cadet removes own bookmark');
select t.ok(t.rows($$delete from public.scholarship_board$$) = 0, 'Cadet cannot delete opportunities');

-- ── Cadet Challenge ──────────────────────────────────────────────────────
select t.ok((select count(*) from public.cadet_challenge_cycles) = 0, 'Cadet cannot read cycle status');

select t.as('00000000-0000-0000-0000-0000000000a4');
insert into public.cadet_challenge_cycles (key, company, cycle_number, status) values ('Alpha_1', 'Alpha', 1, 'open');
select t.fails($$insert into public.cadet_challenge_cycles (key, company, cycle_number) values ('Bravo_1', 'Bravo', 1)$$,
               'Assistant cannot open another company''s cycle');
select t.fails($$insert into public.cadet_challenge_cycles (key, company, cycle_number) values ('Alpha_1', 'Alpha', 1)$$,
               'One cycle row per key');
insert into public.cadet_challenge_records (key, company, cycle_number, cadet_id, cadet_name, push_ups) values
  ('Alpha_1_a1000000-0000-0000-0000-000000000001', 'Alpha', 1, 'a1000000-0000-0000-0000-000000000001', 'Cadet One', 30);
select t.fails($$insert into public.cadet_challenge_records (key, company, cycle_number, cadet_name)
                 values ('Bravo_1_x', 'Bravo', 1, 'Bravo cadet')$$, 'Assistant cannot create another company''s record');
select t.ok(t.rows($$update public.cadet_challenge_records set push_ups = 35, exempt_events = '{sitUps}'
                     where key like 'Alpha_1_%'$$) = 1, 'Assistant updates scores');
select t.fails($$update public.cadet_challenge_records set company = 'Bravo' where key like 'Alpha_1_%'$$,
               'Assistant cannot move a record to another company');
select t.ok((select count(*) from public.cadet_challenge_records) = 1, 'Assistant sees only own school''s records');

select t.as('00000000-0000-0000-0000-0000000000a7');
select t.ok(t.rows($$update public.cadet_challenge_records set push_ups = 0$$) = 0, 'Bravo XO cannot edit Alpha records');
select t.ok(t.rows($$update public.cadet_challenge_cycles set status = 'locked'$$) = 0, 'Bravo XO cannot lock Alpha''s cycle');

select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok(t.rows($$update public.cadet_challenge_cycles set status = 'locked', locked_at = now()$$) = 1, 'S1 locks the cycle');
select t.fails($$update public.cadet_challenge_records set key = 'x'$$, 'Record key cannot change');
select t.ok(t.rows($$delete from public.cadet_challenge_records where cadet_name = 'B Cadet'$$) = 0,
            'S1 cannot delete another school''s record');

-- ── Honor Company ────────────────────────────────────────────────────────
select t.fails($$insert into public.honor_company_entries (quarter, category, company, points) values ('Q1', 'Drill', 'Alpha', 1)$$,
               'S1 without Create and edit events cannot log Honor Company points');
select t.grant('a0000000-0000-0000-0000-000000000000', 's1_adjutant', 'manage_events');
insert into public.honor_company_entries (quarter, category, company, points, status) values ('Q1', 'Drill', 'Alpha', 50, 'pending');
select t.ok((select count(*) from public.honor_company_entries) = 1, 'Staff sees only own school''s HC entries');
select t.ok((select logged_at is not null from public.honor_company_entries), 'logged_at defaults to now');

select t.as('00000000-0000-0000-0000-0000000000a3');
select t.ok((select count(*) from public.honor_company_entries) = 0, 'Command (45) cannot read Honor Company');
select t.fails($$insert into public.honor_company_entries (company, points) values ('Alpha', 100)$$,
               'Command (45) cannot log Honor Company points');
reset role;

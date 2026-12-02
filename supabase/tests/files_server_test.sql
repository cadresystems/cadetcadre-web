-- Files & server: push subscriptions and the API rate limiter. Run with supabase/tests/run.sh.
\set ON_ERROR_STOP 1

insert into public.schools (id, slug, name, status) values
  ('a0000000-0000-0000-0000-000000000000', 'school-a', 'School A', 'active'),
  ('b0000000-0000-0000-0000-000000000000', 'school-b', 'School B', 'active');
select t.user('00000000-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');
select t.user('00000000-0000-0000-0000-0000000000a2', 'a0000000-0000-0000-0000-000000000000', 'battalion_commander');
select t.user('00000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-000000000000', 'cadet', 'Alpha');

set role authenticated;
select t.as('00000000-0000-0000-0000-0000000000a1');
select public.save_push_subscription('https://push.example/one', 'p', 'a', 'test');
select t.ok((select school_id from public.push_subscriptions where endpoint = 'https://push.example/one')
            = 'a0000000-0000-0000-0000-000000000000', 'Subscription saved under own school');
select t.fails($$select public.save_push_subscription('http://insecure', 'p', 'a')$$, 'Endpoint must be https');
select t.fails($$insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://x', 'p', 'a')$$,
               'Direct insert not allowed (use save_push_subscription)');
select t.fails($$update public.push_subscriptions set user_id = '00000000-0000-0000-0000-0000000000a2'$$,
               'Cannot reassign a subscription');

-- Same browser, different person: the endpoint moves to the new owner.
select t.as('00000000-0000-0000-0000-0000000000b1');
select public.save_push_subscription('https://push.example/one', 'p2', 'a2');
select t.ok((select count(*) from public.push_subscriptions) = 1, 'New owner sees only their row');
select t.ok((select school_id from public.push_subscriptions) = 'b0000000-0000-0000-0000-000000000000',
            'Endpoint now belongs to the new owner''s school');

select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok((select count(*) from public.push_subscriptions) = 0, 'Previous owner no longer has the endpoint');
select public.save_push_subscription('https://push.example/two', 'p', 'a');

select t.as('00000000-0000-0000-0000-0000000000a2');
select t.ok((select count(*) from public.push_subscriptions) = 0, 'Battalion commander cannot read other people''s subscriptions');
select t.ok(t.rows($$delete from public.push_subscriptions$$) = 0, 'Cannot delete other people''s subscriptions');

select t.as('00000000-0000-0000-0000-0000000000a1');
select t.ok(t.rows($$delete from public.push_subscriptions where endpoint = 'https://push.example/two'$$) = 1,
            'Owner can delete own subscription');

select t.fails($$select * from public.api_rate_limit_hit('x', 60)$$, 'Signed-in users cannot call the rate limiter');
select t.fails($$select * from app.api_rate_limits$$, 'Signed-in users cannot read rate limit counters');
reset role;

set role anon;
select t.fails($$select public.save_push_subscription('https://push.example/3', 'p', 'a')$$, 'Public cannot save subscriptions');
select t.fails($$select * from public.push_subscriptions$$, 'Public cannot read subscriptions');
select t.fails($$select * from public.api_rate_limit_hit('x', 60)$$, 'Public cannot call the rate limiter');
reset role;

-- As the owner (stands in for the service role): counting and window reset.
select t.ok((select hits from public.api_rate_limit_hit('k', 60)) = 1, 'First hit counts 1');
select t.ok((select hits from public.api_rate_limit_hit('k', 60)) = 2, 'Second hit counts 2');
select t.ok((select ttl from public.api_rate_limit_hit('k', 60)) between 1 and 60, 'TTL is within the window');
update app.api_rate_limits set reset_at = now() - interval '1 second' where key = 'k';
select t.ok((select hits from public.api_rate_limit_hit('k', 60)) = 1, 'Expired window starts over');

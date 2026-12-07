-- clubcadre.com early-access sign-ups arrive through /api/contact with topic
-- 'clubcadre' (sites/worker.js forwards them), so platform admins see them in
-- the Messages tab next to the CadetCadre contact form.
alter table public.contact_messages drop constraint if exists contact_messages_topic_check;
alter table public.contact_messages add constraint contact_messages_topic_check
  check (topic in ('general', 'school', 'district', 'pricing', 'support', 'other', 'clubcadre'));

-- Takes out the "Who can see this" list (20261220220000_network_viewers.sql):
-- Arthuro asked a question, not for a feature.
drop function if exists public.network_viewers(uuid);

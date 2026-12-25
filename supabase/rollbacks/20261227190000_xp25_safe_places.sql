-- Rollback of 20261227190000_xp25_safe_places.sql. Places already opened stay open (the sessions' own numbers). The record of what was
-- opened goes with its tables: read it first if it is wanted.
begin;
set local lock_timeout = '5s';
drop function if exists public.staff_safe_places_open(text, text, integer, integer);
drop function if exists public.staff_safe_places(text);
drop function if exists public._sp_calc(public.sessions);
drop function if exists public._sp_open_ok(public.sessions);
drop function if exists public._sp_best(public.sessions, text);
drop function if exists public._sp_came(public.sessions, text);
drop function if exists public._sp_circuit(public.sessions);
drop function if exists public._sp_ts(text);
drop table if exists public.safe_place_nights;
drop table if exists public.safe_place_taps;
delete from supabase_migrations.schema_migrations where version = '20261227190000';
commit;
notify pgrst, 'reload schema';

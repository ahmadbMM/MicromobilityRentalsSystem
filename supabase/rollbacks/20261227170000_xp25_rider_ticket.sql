-- Takes 20261227170000_xp25_rider_ticket back: every ticket link stops working and the bookings stay as they are. The app then
-- hides Send ticket at the first refusal. Safe to run twice.
begin;
set local lock_timeout = '5s';
drop function if exists public.ticket_open(text);
drop function if exists public.customer_ticket_link(text, text, text, boolean);
drop function if exists public.customer_ticket_link_end(text, text, text);
drop function if exists public._ticket_link_end(text);
drop function if exists public._ticket_link_ride(text);
drop function if exists public._ticket_link_mark(text, text);
drop table if exists public.ticket_links;
delete from supabase_migrations.schema_migrations where version = '20261227170000';
commit;
notify pgrst, 'reload schema';

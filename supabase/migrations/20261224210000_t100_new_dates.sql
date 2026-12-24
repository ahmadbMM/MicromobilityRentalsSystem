-- ============================================================================
-- The Saudi Arabia T100 moves a week: 23-24 April 2027, from 16-17 April (the user, 2026-12-24: "change the countdown
-- and session date of the jeddah t100 to the new dates ... now it's on 23 april 24 april").
--
--   1. The timer. site_content 't100.at' is the moment the home page's timer counts to, in the app and on the website.
--      It moves from 2027-04-16 to 2027-04-23, midnight in Jeddah, where it still holds the old moment; one staff have
--      set by hand since (Sessions > T100 race) is left as it is.
--   2. The race's own date is a row, not schema, so it is not in this file: on production 2027-04-16-t1 moved to
--      2027-04-23-t1 the same day with its registrations, by the app's own move
--          select public.staff_move_session('2027-04-16-t1', '2027-04-23-t1', '2027-04-23', true);
--      which only a staff account may call (the session editor's date field and a drag on the calendar call it too). A
--      database with no such date (staging, a fresh one) has nothing to move.
--
-- Safe before and after the app: every page reads 't100.at' as it loads, and the build that ships with this file says
-- the same day where the row is missing (T1_AT in the app, T100_AT on the website).
-- Idempotent: a second run finds no row holding the old moment.
--
-- Undo: update public.site_content set value = '"2027-04-16T00:00:00+03:00"'::jsonb
--        where key = 't100.at' and value = '"2027-04-23T00:00:00+03:00"'::jsonb;
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- updated_by is not kept on the row: _site_content_stamp hands it to site_content_history as who changed it.
update public.site_content
   set value = '"2027-04-23T00:00:00+03:00"'::jsonb, updated_by = 'migration 20261224210000'
 where key = 't100.at' and value = '"2027-04-16T00:00:00+03:00"'::jsonb;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261224210000', 't100_new_dates') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   (select value = '"2027-04-23T00:00:00+03:00"'::jsonb from public.site_content where key = 't100.at') as timer,
--   not exists (select 1 from public.sessions where ride_kind = 't100r' and session_date = '2027-04-16') as old_date_gone,
--   exists (select 1 from supabase_migrations.schema_migrations
--            where version = '20261224210000' and name = 't100_new_dates') as ledger;

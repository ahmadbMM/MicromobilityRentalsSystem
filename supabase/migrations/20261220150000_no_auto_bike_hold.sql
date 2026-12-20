-- ============================================================================
-- 20261220150000_no_auto_bike_hold
--
-- No bike is held for a rider unless staff hold it (the user, 2026-12-20: "remove the system that automatically holds
-- and reserves bikes without the staff doing so"). Care (20261203160000) marked a new booking To be reserved by itself:
-- S12, a low rating's case armed a hold on the rider's next booking; A05, a first-timer's second ride. Staff keep
-- Reserve bike, Release bike, To be reserved and the Saturday ride's Set aside, all by hand.
--
--  1. The trigger queue_entries_care_insert and its function _care_on_insert go.
--  2. Bookings still waiting (or on the waitlist) that the trigger marked lose the mark: to_reserve off, care_hold_case
--     and xp_second_hold cleared, so the roster's "Held" chip goes too. Finished bookings keep their record.
--  3. No case stays armed (care_cases.hold_armed false): nothing reads it any more.
--
-- Rollback: re-run section 4's _care_on_insert and its trigger from 20261203160000_care.sql (the cleared marks do not
-- come back).
-- ============================================================================

begin;

drop trigger if exists queue_entries_care_insert on public.queue_entries;
drop function if exists public._care_on_insert();

update public.queue_entries
   set to_reserve = false, care_hold_case = null, xp_second_hold = false
 where status in ('waiting', 'waitlist')
   and (care_hold_case is not null or xp_second_hold);

update public.care_cases set hold_armed = false where hold_armed;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261220150000', 'no_auto_bike_hold') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   not exists (select 1 from pg_trigger where tgname = 'queue_entries_care_insert') as no_trigger,
--   to_regprocedure('public._care_on_insert()') is null as no_function,
--   not exists (select 1 from public.queue_entries where status in ('waiting', 'waitlist')
--                 and (care_hold_case is not null or xp_second_hold)) as no_live_holds,
--   not exists (select 1 from public.care_cases where hold_armed) as none_armed,
--   exists (select 1 from supabase_migrations.schema_migrations where version = '20261220150000') as ledger;

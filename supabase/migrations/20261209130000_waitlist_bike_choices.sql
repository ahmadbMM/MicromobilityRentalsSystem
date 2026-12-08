-- ============================================================================
-- 20261209130000_waitlist_bike_choices
--
-- The staff Waitlist by bike (the user, 2026-12-08: "divide it into hybrid mountain road pages, when staff adds a
-- booking to waitlist ask him what type of bike do the customer want allow to select one or more selections and if
-- more than one selection was chosen put them in all sections in order and make sure all bookings in waitlist show
-- the bike size and customer height").
--   desk_waitlist.bike_types  the bike types the rider would take, in the order staff picked them (first choice
--                             first). bike_type keeps the first choice, so every older reader still has one type.
--   desk_waitlist.height      the rider's height in cm, asked when staff put them on the list; the fitted frame size
--                             is worked out from it on the page (staff only, as everywhere).
-- desk_waitlist is staff only (RLS "staff full access"), read with select('*'): no column grants to add.
--
-- Rollback:
--   alter table public.desk_waitlist drop column if exists bike_types, drop column if exists height;
-- Idempotent: safe to re-run.
-- ============================================================================

begin;

alter table public.desk_waitlist add column if not exists bike_types text[];
alter table public.desk_waitlist add column if not exists height int;

alter table public.desk_waitlist drop constraint if exists desk_waitlist_bike_types_check;
alter table public.desk_waitlist add constraint desk_waitlist_bike_types_check
  check (bike_types is null or cardinality(bike_types) between 1 and 8);
alter table public.desk_waitlist drop constraint if exists desk_waitlist_height_check;
alter table public.desk_waitlist add constraint desk_waitlist_height_check
  check (height is null or height between 50 and 260);

insert into supabase_migrations.schema_migrations (version, name)
values ('20261209130000', 'waitlist_bike_choices')
on conflict (version) do nothing;

commit;

-- Check (read only): both columns are in, and the ledger row is ours.
select column_name, data_type from information_schema.columns
 where table_schema = 'public' and table_name = 'desk_waitlist' and column_name in ('bike_types', 'height') order by 1;
select version, name from supabase_migrations.schema_migrations where version = '20261209130000';

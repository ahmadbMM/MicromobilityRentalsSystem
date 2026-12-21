-- ============================================================================
-- A Friday Ride date with one ride (the user, 2026-12-21: the 25 Dec Friday Ride is one 75 km ride, "for this date only";
-- later dates keep the 60 and 80 km options of 20261220120000).
--
-- The app saves such a date with "_one":1 in its bike_slots (its one distance in _km.all). customer_create_booking
-- (patched in place) then takes a Friday booking without a group and stores none; a Friday date without "_one" still
-- refuses a booking without f60/f80 (BAD_INPUT detail 'ride_group'), and a group sent for a one-ride date is dropped.
-- _lr_rides needs nothing: a Friday booking with no group already counts _km.all.
-- Additive: no row is deleted; no booking is changed.
-- ============================================================================
begin;

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

do $do$
declare d text;
begin
  d := pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure);
  if position('(20261221200000)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$    if coalesce(s.ride_kind, '') = 'fri' and coalesce(it->>'ride_group', '') not in ('f60', 'f80') then$a$,
$b$    if coalesce(s.ride_kind, '') = 'fri' and coalesce(it->>'ride_group', '') not in ('f60', 'f80')
       and coalesce(s.bike_slots, '') !~ '"_one"\s*:\s*1' then   -- a one-ride date asks for no group (20261221200000)$b$);
  d := pg_temp._once(d,
$a$      case when coalesce(s.ride_kind, '') = 'fri' then case when it->>'ride_group' in ('f60','f80') then it->>'ride_group' end$a$,
$b$      case when coalesce(s.ride_kind, '') = 'fri' then case when it->>'ride_group' in ('f60','f80') and coalesce(s.bike_slots, '') !~ '"_one"\s*:\s*1' then it->>'ride_group' end$b$);
  execute d;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261221200000', 'fri_one_ride') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   position('(20261221200000)' in pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure)) > 0 as booking,
--   position('(20261220120000)' in pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure)) > 0 as groups_kept,
--   (select prosecdef from pg_proc where oid = 'public.customer_create_booking(text,text,jsonb)'::regprocedure) as definer,
--   exists (select 1 from supabase_migrations.schema_migrations where version = '20261221200000') as ledger;

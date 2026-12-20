-- ============================================================================
-- The Friday Ride by approval, with two rides (the user, 2026-12-20: "let the friday ride be based on approval the same
-- way the saturday social ride is and make it for bike owners only, and add 2 options 60km avg of 28km/h and 80km avg of
-- 32km/h modify the current session and make this the default in future sessions close the current session after
-- modifying it").
--
--  1. queue_entries.ride_group also takes 'f60' (60 km, avg 28 km/h) and 'f80' (80 km, avg 32 km/h), the Friday Ride's
--     two; 'beg' and 'int' stay the Saturday ride's.
--  2. customer_create_booking (patched in place) keeps a ride's own groups only (beg/int on any other ride, f60/f80 on
--     the Friday Ride) and refuses a Friday Ride booking without one (BAD_INPUT detail 'ride_group'). Approval needs no
--     change: the function already books every needs_approval session as waiting + approval pending. Bike owners only
--     needs none either: the Friday Ride books no bike (type None), riders bring their own.
--  3. _lr_rides (the distance leaderboards) counts a Friday rider's own ride: _km.f60 / _km.f80 of the session, else 60
--     or 80; a Friday booking with no group (before this) keeps _km.all, else 60.
--  4. The current Friday Ride (2026-12-18-fr): needs_approval true, the two distances 60 and 80 km in bike_slots._km,
--     status closed. New dates get needs_approval from the session form (the app).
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

-- ── 1. the two new groups ─────────────────────────────────────────────────────────────────────
alter table public.queue_entries drop constraint if exists queue_entries_ride_group_chk;
alter table public.queue_entries add constraint queue_entries_ride_group_chk
  check (ride_group is null or ride_group = any (array['beg', 'int', 'f60', 'f80']));

-- ── 2. a booking keeps its ride's own group; the Friday Ride asks for one ─────────────────────
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure);
  if position('(20261220120000)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$    if _type = 'Any' and coalesce(s.ride_kind, '') <> 'saturday' then$a$,
$b$    if coalesce(s.ride_kind, '') = 'fri' and coalesce(it->>'ride_group', '') not in ('f60', 'f80') then
      raise exception 'BAD_INPUT' using errcode = '22023', detail = 'ride_group';   -- the Friday Ride's 60 or 80 km (20261220120000)
    end if;
    if _type = 'Any' and coalesce(s.ride_kind, '') <> 'saturday' then$b$);
  d := pg_temp._once(d,
$a$      case when it->>'ride_group' in ('beg','int') then it->>'ride_group' end,$a$,
$b$      case when coalesce(s.ride_kind, '') = 'fri' then case when it->>'ride_group' in ('f60','f80') then it->>'ride_group' end
           when it->>'ride_group' in ('beg','int') then it->>'ride_group' end,$b$);
  execute d;
end $do$;

-- ── 3. the leaderboards read a Friday rider's own distance ───────────────────────────────────
create or replace function public._lr_rides()
 returns table(cid text, km numeric, d date, d0 date, src text, kind text)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with b as (
    select distinct on (coalesce(c.merged_into, c.id), s.id)
           coalesce(c.merged_into, c.id) as cid, left(s.session_date, 10) as d, s.ride_kind, q.ride_group,
           case when coalesce(nullif(s.bike_slots, ''), '') ~ '^\s*\{' then nullif(s.bike_slots, '')::jsonb -> '_km' end as k
      from queue_entries q
      join sessions s on s.id = q.session_id
      join customers c on c.id = q.customer_id
     where q.status = 'done'
       and (q.paid or q.type_preference = 'Own' or coalesce(q.price, 0) = 0)
       and coalesce(s.ride_kind, 'rental') not in ('swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k',
                                                   'blood', 'yoga', 'ktri', 't100r', 'paint')
       and left(s.session_date, 10) ~ '^\d{4}-\d{2}-\d{2}$'
     order by coalesce(c.merged_into, c.id), s.id, (q.ride_group in ('int', 'f80')) desc),
  k as (
    select b.cid, b.d::date as d,
           case when b.ride_kind = 'saturday' then
                  coalesce(case when (b.k ->> (case when b.ride_group = 'int' then 'int' else 'beg' end)) ~ '^\d+(\.\d+)?$'
                                then nullif((b.k ->> (case when b.ride_group = 'int' then 'int' else 'beg' end))::numeric, 0) end,
                           case when b.ride_group = 'int' then 40 else 20 end)
                when b.ride_kind = 'fri' then   -- the Friday Ride's 60 or 80 km (20261220120000)
                  coalesce(case when b.ride_group in ('f60', 'f80') and (b.k ->> b.ride_group) ~ '^\d+(\.\d+)?$'
                                then nullif((b.k ->> b.ride_group)::numeric, 0) end,
                           case when b.ride_group is null and (b.k ->> 'all') ~ '^\d+(\.\d+)?$' then nullif((b.k ->> 'all')::numeric, 0) end,
                           case when b.ride_group = 'f80' then 80 else 60 end)
                else case when (b.k ->> 'all') ~ '^\d+(\.\d+)?$' then nullif((b.k ->> 'all')::numeric, 0) end end as km
      from b)
  select k.cid, k.km, k.d, null::date, 'session', 'ride' from k where k.km > 0 and k.km <= 500
  union all
  select coalesce(c.merged_into, c.id), r.km, r.ride_date, r.date_from, 'entry', r.kind
    from ride_distances r join customers c on c.id = r.customer_id
   where r.status = 'approved';
$function$;

-- ── 4. the current Friday Ride: approval, its two distances, closed ──────────────────────────
update public.sessions
   set needs_approval = true,
       hide_queue = true,
       bike_slots = (case when coalesce(nullif(bike_slots, ''), '') ~ '^\s*\{' then bike_slots::jsonb else '{}'::jsonb end
                     || jsonb_build_object('_km', jsonb_build_object('f60', 60, 'f80', 80)))::text,
       status = 'closed'
 where id = '2026-12-18-fr' and ride_kind = 'fri';

insert into supabase_migrations.schema_migrations (version, name)
values ('20261220120000', 'fri_approval_groups') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   (select pg_get_constraintdef(oid) from pg_constraint where conname = 'queue_entries_ride_group_chk') like '%f80%' as chk,
--   position('(20261220120000)' in pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure)) > 0 as booking,
--   position('(20261220120000)' in pg_get_functiondef('public._lr_rides()'::regprocedure)) > 0 as lr,
--   (select bool_and(prosecdef) from pg_proc where pronamespace = 'public'::regnamespace
--      and proname in ('customer_create_booking', '_lr_rides')) as definer,
--   coalesce((select needs_approval and status = 'closed' and bike_slots::jsonb -> '_km' ->> 'f80' = '80'
--               from public.sessions where id = '2026-12-18-fr'), true) as sess,
--   exists (select 1 from supabase_migrations.schema_migrations where version = '20261220120000') as ledger;

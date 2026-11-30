-- ============================================================================
-- 20261201150000_bike_service_bookings
--
-- Book a bike out for service ahead of time (the staff UI research of 2026-11-30, item 28; the user: "do them all").
-- In Inventory > Bikes a bike's ⋯ menu has Book service: from and to dates and a reason. Over those dates the bike is
-- out of service for every ride that hands out bikes, as the bikes staff count out on a night (sessions.out_bikes,
-- 20261107111000) are: places, a type's own places, the waitlist's promotions and offers all count it.
--
--   public.bike_service_bookings  One row per booking: the bike, from and to (dates, Riyadh days, both included, at most
--                                 a year), the reason, who booked it and when (stamped by the database), and cancelled_at
--                                 (Cancel keeps the row). Staff read; staff who may change Inventory or Workshop
--                                 (_staff_mod('inventory'|'workshop', true), the fleet's lists' rule since 20261111180200)
--                                 add, cancel and change; nobody deletes (a bike deleted takes its rows with it).
--   public.sessions.svc_out       {type: count} of the bikes booked for service on the session's day, kept by the database
--                                 (_svc_out_for), read by the app like out_bikes. Every write to a session sets it again
--                                 (trigger sessions_svc_out), so a page cannot set it; a booking made, changed or cancelled
--                                 and a bike's type or status changed set it again on the sessions of its days
--                                 (_svc_refresh, from yesterday on: a past night is left as it was). A session whose kind
--                                 hands out no bikes (KIND_TRAITS bike:false in app.src.html) counts none. A retired bike
--                                 counts none. A bike booked twice over one day counts once.
--   public._out_eff(out, svc)     The bikes out of service on a night: for each type the larger of the two counts (staff
--                                 who also typed the bike in out_bikes, or used "Use the fleet's", do not take it twice).
--
-- Every function that reads sessions.out_bikes through a session row (s.out_bikes / _s.out_bikes: _out_bikes_room,
-- _out_bikes_guard, _pay_place_free, _wl_offer_fill, staff_offer_spot, staff_give_spot, _promote_next_waitlist, as live)
-- is patched on its live text to read _out_eff(x.out_bikes, x.svc_out) instead; nothing else in them changes. The
-- functions are found by their text, so one added since that reads the column the same way is patched too.
--
-- Safe before or after the app: until this is applied the app hides Book service and reads no svc_out (absent = none).
-- Rollback: for each patched function, replace 'public._out_eff(X.out_bikes, X.svc_out)' back with 'X.out_bikes' in its
--   pg_get_functiondef and run it; drop trigger sessions_svc_out on public.sessions; drop table public.bike_service_bookings;
--   alter table public.sessions drop column svc_out; drop function public._out_eff(jsonb, jsonb), public._svc_out_for(text,
--   text, text), public._svc_refresh(date, date), public._sessions_svc_out(), public._bsv_stamp(), public._bsv_changed(),
--   public._bsv_bike_changed().
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- 1 the bookings ------------------------------------------------------------------------------------------------
create table if not exists public.bike_service_bookings (
  id               uuid primary key default gen_random_uuid(),
  bike_id          text not null references public.bikes (id) on delete cascade,
  from_date        date not null,
  to_date          date not null,
  reason           text not null default '' check (length(reason) <= 200),
  created_by       uuid default auth.uid(),
  created_by_name  text check (created_by_name is null or length(created_by_name) <= 120),
  created_at       timestamptz not null default now(),
  cancelled_at     timestamptz,
  constraint bike_service_bookings_dates check (to_date >= from_date and to_date - from_date <= 366)
);
create index if not exists bike_service_bookings_bike on public.bike_service_bookings (bike_id);
create index if not exists bike_service_bookings_days on public.bike_service_bookings (to_date, from_date) where cancelled_at is null;
comment on table public.bike_service_bookings is 'A bike booked out for service over a range of days (20261201150000); staff only';

alter table public.bike_service_bookings enable row level security;
drop policy if exists "bike service staff read" on public.bike_service_bookings;
create policy "bike service staff read" on public.bike_service_bookings for select to authenticated
  using ((select public.is_staff()));
drop policy if exists "bike service fleet insert" on public.bike_service_bookings;
create policy "bike service fleet insert" on public.bike_service_bookings for insert to authenticated
  with check ((select public._staff_mod('inventory', true)) or (select public._staff_mod('workshop', true)));
drop policy if exists "bike service fleet update" on public.bike_service_bookings;
create policy "bike service fleet update" on public.bike_service_bookings for update to authenticated
  using ((select public._staff_mod('inventory', true)) or (select public._staff_mod('workshop', true)))
  with check ((select public._staff_mod('inventory', true)) or (select public._staff_mod('workshop', true)));
revoke all on public.bike_service_bookings from anon, authenticated;
grant select, insert, update on public.bike_service_bookings to authenticated;

-- who booked it and when come from the database; an update changes the dates, the reason and cancelled_at alone
create or replace function public._bsv_stamp()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.bike_id := old.bike_id;
    new.created_by := old.created_by;
    new.created_by_name := old.created_by_name;
    new.created_at := old.created_at;
    return new;
  end if;
  new.created_at := now();
  new.created_by := auth.uid();
  new.created_by_name := left(coalesce(
    (select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()),
    auth.jwt() ->> 'email',
    'staff'), 120);
  new.cancelled_at := null;
  return new;
end $function$;
revoke all on function public._bsv_stamp() from public, anon, authenticated;
drop trigger if exists bike_service_bookings_stamp on public.bike_service_bookings;
create trigger bike_service_bookings_stamp before insert or update on public.bike_service_bookings
  for each row execute function public._bsv_stamp();

-- 2 the count a session carries -----------------------------------------------------------------------------------
alter table public.sessions add column if not exists svc_out jsonb not null default '{}'::jsonb;
alter table public.sessions drop constraint if exists sessions_svc_out_object;
alter table public.sessions add constraint sessions_svc_out_object check (jsonb_typeof(svc_out) = 'object');

-- {type: bikes booked for service} on a session's day; {} on a ride that hands out no bikes or a day that does not read
create or replace function public._svc_out_for(p_day text, p_event_kind text, p_ride_kind text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare d date; r jsonb;
begin
  if coalesce(p_event_kind, '') = 'community' and coalesce(p_ride_kind, '') in
     ('swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'blood', 'yoga', 'farm', 'ktri', 'paint') then
    return '{}'::jsonb;
  end if;
  begin
    d := left(coalesce(p_day, ''), 10)::date;
  exception when others then
    return '{}'::jsonb;
  end;
  select coalesce(jsonb_object_agg(x.type, x.n), '{}'::jsonb) into r
    from (select b.type, count(distinct b.id)::int as n
            from bike_service_bookings k join bikes b on b.id = k.bike_id
           where k.cancelled_at is null and d between k.from_date and k.to_date
             and coalesce(b.status, '') <> 'retired' and coalesce(b.type, '') <> ''
           group by b.type) x;
  return r;
end $function$;
revoke all on function public._svc_out_for(text, text, text) from public, anon, authenticated;

-- the larger of the two counts, type by type; anything not a whole positive number counts as none
create or replace function public._out_eff(p_out jsonb, p_svc jsonb)
 returns jsonb
 language plpgsql
 immutable
 security definer
 set search_path to 'public'
as $function$
declare r jsonb; k text; v jsonb; n int;
begin
  r := case when jsonb_typeof(p_out) = 'object' then p_out else '{}'::jsonb end;
  if jsonb_typeof(p_svc) <> 'object' or p_svc = '{}'::jsonb then return coalesce(p_out, r); end if;
  for k, v in select * from jsonb_each(p_svc) loop
    continue when jsonb_typeof(v) <> 'number';
    n := greatest(0, floor((v #>> '{}')::numeric))::int;
    continue when n <= 0;
    if jsonb_typeof(r -> k) = 'number' and floor((r ->> k)::numeric) >= n then continue; end if;
    r := jsonb_set(r, array[k], to_jsonb(n));
  end loop;
  return r;
end $function$;
revoke all on function public._out_eff(jsonb, jsonb) from public, anon, authenticated;

create or replace function public._sessions_svc_out()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  new.svc_out := _svc_out_for(new.session_date::text, new.event_kind, new.ride_kind);
  return new;
end $function$;
revoke all on function public._sessions_svc_out() from public, anon, authenticated;
drop trigger if exists sessions_svc_out on public.sessions;
create trigger sessions_svc_out before insert or update on public.sessions
  for each row execute function public._sessions_svc_out();

-- set svc_out again on the sessions of [from, to] whose count changed (from yesterday on)
create or replace function public._svc_refresh(p_from date, p_to date)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare a text := greatest(p_from, (now() at time zone 'Asia/Riyadh')::date - 1)::text; b text := p_to::text;
begin
  if p_from is null or p_to is null or a > b then return; end if;
  update sessions s set svc_out = '{}'::jsonb   -- the trigger writes the real count
   where left(s.session_date::text, 10) between a and b
     and s.svc_out is distinct from _svc_out_for(s.session_date::text, s.event_kind, s.ride_kind);
end $function$;
revoke all on function public._svc_refresh(date, date) from public, anon, authenticated;

create or replace function public._bsv_changed()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if tg_op <> 'INSERT' then perform _svc_refresh(old.from_date, old.to_date); end if;
  if tg_op <> 'DELETE' then perform _svc_refresh(new.from_date, new.to_date); end if;
  return null;
end $function$;
revoke all on function public._bsv_changed() from public, anon, authenticated;
drop trigger if exists bike_service_bookings_changed on public.bike_service_bookings;
create trigger bike_service_bookings_changed after insert or update or delete on public.bike_service_bookings
  for each row execute function public._bsv_changed();

create or replace function public._bsv_bike_changed()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r record;
begin
  for r in select from_date, to_date from bike_service_bookings
            where bike_id = new.id and cancelled_at is null and to_date >= (now() at time zone 'Asia/Riyadh')::date - 1 loop
    perform _svc_refresh(r.from_date, r.to_date);
  end loop;
  return null;
end $function$;
revoke all on function public._bsv_bike_changed() from public, anon, authenticated;
drop trigger if exists bikes_svc_out on public.bikes;
create trigger bikes_svc_out after update of type, status on public.bikes
  for each row when (old.type is distinct from new.type or old.status is distinct from new.status)
  execute function public._bsv_bike_changed();

-- 3 the readers of out_bikes, patched on their live text -----------------------------------------------------------
do $patch$
declare f record; d text; n int := 0;
begin
  for f in select p.oid, p.oid::regprocedure::text as sig from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
            where ns.nspname = 'public' and p.prosrc ~ '\m_?s\.out_bikes\M' and p.prosrc !~ '_out_eff\(' loop
    d := pg_get_functiondef(f.oid);
    d := regexp_replace(d, '\m(_?s)\.out_bikes\M', 'public._out_eff(\1.out_bikes, \1.svc_out)', 'g');
    execute d;
    n := n + 1;
    raise notice 'patched %', f.sig;
  end loop;
  raise notice '% functions now count bikes booked for service', n;
end $patch$;

-- every session as it stands
update public.sessions s set svc_out = '{}'::jsonb
 where left(s.session_date::text, 10) >= ((now() at time zone 'Asia/Riyadh')::date - 1)::text
   and s.svc_out is distinct from public._svc_out_for(s.session_date::text, s.event_kind, s.ride_kind);

-- ── Checks ───────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['public._bsv_stamp()', 'public._svc_out_for(text,text,text)', 'public._out_eff(jsonb,jsonb)',
                           'public._sessions_svc_out()', 'public._svc_refresh(date,date)', 'public._bsv_changed()',
                           'public._bsv_bike_changed()', 'public._out_bikes_room(text,text,text,boolean)',
                           'public._out_bikes_guard()'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception '% is open to anon or authenticated', f;
    end if;
  end loop;
  if exists (select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
              where ns.nspname = 'public' and p.prosrc ~ '\m_?s\.out_bikes\M' and p.prosrc !~ '_out_eff\(') then
    raise exception 'a reader of out_bikes was not patched';
  end if;
  if position('_out_eff(' in pg_get_functiondef('public._out_bikes_room(text,text,text,boolean)'::regprocedure)) = 0 then
    raise exception '_out_bikes_room was not patched';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.bike_service_bookings'::regclass) then
    raise exception 'row level security is off on bike_service_bookings';
  end if;
  if has_table_privilege('anon', 'public.bike_service_bookings', 'select') then
    raise exception 'anon can read bike_service_bookings';
  end if;
  if public._out_eff('{"Road":1}'::jsonb, '{"Road":2,"Hybrid":1}'::jsonb) <> '{"Road":2,"Hybrid":1}'::jsonb
     or public._out_eff('{"Road":3}'::jsonb, '{"Road":2}'::jsonb) <> '{"Road":3}'::jsonb then
    raise exception '_out_eff does not take the larger count';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201150000', 'bike_service_bookings')
on conflict (version) do nothing;

commit;

-- Check (read-only): ok = true, and the functions that now read _out_eff.
-- select (select relrowsecurity from pg_class where oid = 'public.bike_service_bookings'::regclass)
--        and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'sessions' and column_name = 'svc_out')
--        and exists (select 1 from pg_trigger where tgname = 'sessions_svc_out' and not tgisinternal) as ok,
--        (select string_agg(p.proname, ', ' order by p.proname) from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
--          where ns.nspname = 'public' and p.prosrc like '%_out_eff(%') as patched,
--        (select name from supabase_migrations.schema_migrations where version = '20261201150000') as ledger;

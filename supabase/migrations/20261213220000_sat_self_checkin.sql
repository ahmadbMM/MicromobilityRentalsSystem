-- ============================================================================
-- 20261213220000_sat_self_checkin
--
-- The Saturday ride section, round three, the Morning stage (the owner, 2026-12-13): "allow admins to change the time
-- the qr code works for, i want it to be the same qr code everytime", "i want the customers to scan the qr code from a
-- button on the booking card"; the guard chosen is a location check. And the group suggestion at check-in ("suggest at
-- check-in only"). Additive only.
--
--  1. sat_selfci: one row (id 1). The poster's code (fixed, the same every week; made once here), the window on the
--     ride's day in Riyadh time (default 05:30 to 06:45), the meeting point (lat / lng, none until an admin sets it) and
--     the radius in metres (default 300, 50 to 2,000). Nobody reads or writes the table but the functions below.
--  2. sat_selfci_window(): anyone (a rider's page): the window and whether a point is set. Never the code, never the point.
--  3. staff_sat_selfci_cfg() / staff_sat_selfci_set(...): admins only. The whole row (the code for the poster) / the
--     window, the point and the radius.
--  4. customer_sat_selfci(p_id, p_token, p_booking, p_code, p_lat, p_lng, p_acc): the rider's own self check-in.
--     Token-checked. Refuses, with a word and nothing written: denied (token), booking (not theirs, not a Saturday
--     ride, gone), member (not an active Community member, _member_active), place (not approved, not waiting), window
--     (not the ride's day, or outside the window: the answer carries the window), code (not the poster's code), point
--     (no meeting point set), location (no position given), far (the distance the server computes, less the position's
--     own accuracy up to 50 m, is over the radius). Already checked in answers ok. Otherwise the booking is checked in
--     as staff_checkin marks it (status active, checked_in_at now) with checked_in_by 'self'; no bike is claimed (the
--     bike is handed at the table).
--  5. staff_sat_selfci_give(p_booking_id, p_type, p_group): the table hands the bike to a rider who checked themselves
--     in: the bike type and the group on the booking, checked_in_by 'self · <staffer>'. Never a second check-in; a
--     booking not checked in by self answers not_self. Bookings' edit right (or a Door account), as staff_checkin.
--  6. staff_sat_groups(p_session): for each account on the ride, its Saturday rides before this one (n) and the group of
--     the latest one with a group (g). Staff only; ids, numbers and group codes, never a name.
--  7. _pii_min_rpcs(): staff_sat_selfci_give and staff_sat_groups join the first-names-only desk's list (neither
--     returns a name or a number).
--
-- The app works before this runs: without the functions the rider sees no button, the section no tool, no suggestion
-- from past rides and no Give bike.
--
-- Rollback:
--   begin;
--   drop function if exists public.customer_sat_selfci(text,text,text,text,double precision,double precision,double precision);
--   drop function if exists public.sat_selfci_window();
--   drop function if exists public.staff_sat_selfci_cfg();
--   drop function if exists public.staff_sat_selfci_set(text,text,double precision,double precision,integer);
--   drop function if exists public.staff_sat_selfci_give(text,text,text);
--   drop function if exists public.staff_sat_groups(text);
--   drop table if exists public.sat_selfci;
--   -- _pii_min_rpcs: take the two names out again (pg_get_functiondef, replace, execute)
--   delete from supabase_migrations.schema_migrations where version = '20261213220000';
--   commit;
--
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regprocedure('public.is_staff()') is null or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public._staff_mod(text,boolean)') is null or to_regprocedure('public._staff_is_door()') is null
     or to_regprocedure('public._cust_token_ok(text,text)') is null or to_regprocedure('public._member_active(text)') is null
     or to_regprocedure('public._pii_min_rpcs()') is null then
    raise exception 'sat_self_checkin: a function it builds on is missing on this database';
  end if;
end $pre$;

-- ── 1. the one row ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.sat_selfci (
  id smallint primary key default 1 check (id = 1),
  code text not null,
  win_from time not null default '05:30',
  win_to time not null default '06:45',
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  radius_m integer not null default 300 check (radius_m between 50 and 2000),
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.sat_selfci enable row level security;
revoke all on table public.sat_selfci from public, anon, authenticated;

-- the poster's code: made once, kept for good (a re-run keeps the row)
insert into public.sat_selfci (id, code)
values (1, 'MM-SAT-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)))
on conflict (id) do nothing;

-- ── 2. the window, for a rider's page ──────────────────────────────────────────────────────────
create or replace function public.sat_selfci_window()
returns jsonb
language sql stable security definer set search_path to 'public'
as $$
  select coalesce((select jsonb_build_object('f', to_char(c.win_from, 'HH24:MI'), 't', to_char(c.win_to, 'HH24:MI'),
                                             'on', (c.lat is not null and c.lng is not null)
                                                   or exists (select 1 from sessions x where x.ride_kind = 'saturday'
                                                     and x.status <> 'deleted' and x.meet_lat is not null
                                                     and x.session_date::date >= (now() at time zone 'Asia/Riyadh')::date))
                     from sat_selfci c where c.id = 1), jsonb_build_object('on', false))
$$;
revoke all on function public.sat_selfci_window() from public;
grant execute on function public.sat_selfci_window() to anon, authenticated;

-- ── 3. the settings, admins only ───────────────────────────────────────────────────────────────
create or replace function public.staff_sat_selfci_cfg()
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare c sat_selfci%rowtype;
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  select * into c from sat_selfci where id = 1;
  if not found then return null; end if;
  return jsonb_build_object('code', c.code, 'f', to_char(c.win_from, 'HH24:MI'), 't', to_char(c.win_to, 'HH24:MI'),
                            'lat', c.lat, 'lng', c.lng, 'r', c.radius_m, 'at', c.updated_at, 'by', c.updated_by);
end $$;
revoke all on function public.staff_sat_selfci_cfg() from public, anon;
grant execute on function public.staff_sat_selfci_cfg() to authenticated;

create or replace function public.staff_sat_selfci_set(p_from text, p_to text, p_lat double precision,
                                                       p_lng double precision, p_radius integer)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_by text := (select left(nullif(btrim(s.display_name), ''), 60) from staff s where s.user_id = auth.uid());
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_from !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or p_to !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
     or p_from::time >= p_to::time then
    raise exception 'BAD_WINDOW' using errcode = '22023';
  end if;
  if (p_lat is null) <> (p_lng is null) or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'BAD_POINT' using errcode = '22023';
  end if;
  if p_radius is null or p_radius not between 50 and 2000 then raise exception 'BAD_RADIUS' using errcode = '22023'; end if;
  update sat_selfci set win_from = p_from::time, win_to = p_to::time, lat = p_lat, lng = p_lng, radius_m = p_radius,
                        updated_at = now(), updated_by = v_by
   where id = 1;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.staff_sat_selfci_set(text,text,double precision,double precision,integer) from public, anon;
grant execute on function public.staff_sat_selfci_set(text,text,double precision,double precision,integer) to authenticated;

-- ── 4. the rider's own self check-in ───────────────────────────────────────────────────────────
create or replace function public.customer_sat_selfci(p_id text, p_token text, p_booking text, p_code text,
                                                      p_lat double precision, p_lng double precision,
                                                      p_acc double precision default null)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare c sat_selfci%rowtype; q queue_entries%rowtype; s sessions%rowtype;
        v_now timestamp := (now() at time zone 'Asia/Riyadh'); v_d double precision;
        v_lat double precision; v_lng double precision;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  select * into c from sat_selfci where id = 1;
  if not found then return jsonb_build_object('ok', false, 'error', 'point'); end if;
  select * into q from queue_entries where id = p_booking and customer_id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'booking'); end if;
  select * into s from sessions where id = q.session_id;
  if not found or coalesce(s.event_kind, '') <> 'community' or coalesce(s.ride_kind, 'saturday') <> 'saturday'
     or s.status = 'deleted' or s.cancelled_at is not null then
    return jsonb_build_object('ok', false, 'error', 'booking');
  end if;
  if q.status = 'active' then return jsonb_build_object('ok', true, 'noop', true, 'at', q.checked_in_at); end if;
  if not _member_active(p_id) then return jsonb_build_object('ok', false, 'error', 'member'); end if;
  if q.status <> 'waiting' or coalesce(q.approval, 'pending') <> 'approved' then
    return jsonb_build_object('ok', false, 'error', 'place');
  end if;
  if s.session_date::date <> v_now::date or v_now::time < c.win_from or v_now::time > c.win_to then
    return jsonb_build_object('ok', false, 'error', 'window', 'f', to_char(c.win_from, 'HH24:MI'), 't', to_char(c.win_to, 'HH24:MI'));
  end if;
  if p_code is null or upper(btrim(p_code)) <> upper(c.code) then return jsonb_build_object('ok', false, 'error', 'code'); end if;
  -- the ride's own meeting point (sessions.meet_lat / meet_lng, set in the section's Route dialog) comes first; the
  -- self check-in setting's point is the fallback for a ride with none
  v_lat := coalesce(s.meet_lat, c.lat); v_lng := case when s.meet_lat is not null then s.meet_lng else c.lng end;
  if v_lat is null or v_lng is null then return jsonb_build_object('ok', false, 'error', 'point'); end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return jsonb_build_object('ok', false, 'error', 'location');
  end if;
  -- the distance on the earth's surface (haversine), in metres
  v_d := 2 * 6371000 * asin(least(1, sqrt(power(sin(radians(p_lat - v_lat) / 2), 2)
           + cos(radians(v_lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - v_lng) / 2), 2))));
  if v_d - least(greatest(coalesce(p_acc, 0), 0), 50) > c.radius_m then
    return jsonb_build_object('ok', false, 'error', 'far');
  end if;
  update queue_entries set status = 'active', checked_in_at = now(), checked_in_by = 'self' where id = q.id;
  return jsonb_build_object('ok', true, 'at', now());
end $$;
revoke all on function public.customer_sat_selfci(text,text,text,text,double precision,double precision,double precision) from public;
grant execute on function public.customer_sat_selfci(text,text,text,text,double precision,double precision,double precision) to anon, authenticated;

-- ── 5. the table hands the bike ────────────────────────────────────────────────────────────────
create or replace function public.staff_sat_selfci_give(p_booking_id text, p_type text, p_group text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare q queue_entries%rowtype; v_by text := (select left(nullif(btrim(s.display_name), ''), 50) from staff s where s.user_id = auth.uid());
        v_new text;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not (_staff_mod('queue', true) or _staff_is_door()) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_group is null or p_group not in ('beg', 'int') then raise exception 'BAD_GROUP' using errcode = '22023'; end if;
  if p_type is null or p_type not in ('Own', 'Road', 'Road Carbon', 'Hybrid', 'Mountain') then
    raise exception 'BAD_TYPE' using errcode = '22023';
  end if;
  select * into q from queue_entries where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND: no booking %', p_booking_id; end if;
  if q.status <> 'active' or q.checked_in_by is distinct from 'self' then
    return jsonb_build_object('ok', false, 'error', 'not_self');
  end if;
  v_new := left('self · ' || coalesce(v_by, 'staff'), 60);
  update queue_entries set type_preference = p_type, ride_group = p_group, checked_in_by = v_new where id = q.id;
  return jsonb_build_object('ok', true, 'by', v_new);
end $$;
revoke all on function public.staff_sat_selfci_give(text,text,text) from public, anon;
grant execute on function public.staff_sat_selfci_give(text,text,text) to authenticated;

-- ── 6. the groups of past Saturday rides, for the suggestion ───────────────────────────────────
create or replace function public.staff_sat_groups(p_session text)
returns jsonb
language sql stable security definer set search_path to 'public'
as $$
  with ride as (
    select s.id, s.session_date::date as d from sessions s where s.id = p_session and coalesce(is_staff(), false)
  ), me as (
    select distinct q.customer_id as cid
      from queue_entries q join ride r on r.id = q.session_id
     where q.customer_id is not null and coalesce(q.status, '') not in ('cancelled', 'removed')
  ), past as (
    select m.cid, q.session_id, s.session_date::date as d, q.ride_group
      from me m
      join queue_entries q on q.customer_id = m.cid
      join sessions s on s.id = q.session_id
      cross join ride r
     where s.event_kind = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday'
       and s.session_date::date < r.d and q.checked_in_at is not null and q.status in ('active', 'done')
  ), agg as (
    select p.cid, count(distinct p.session_id)::integer as n,
           (array_agg(p.ride_group order by p.d desc) filter (where p.ride_group in ('beg', 'int')))[1] as g
      from past p group by p.cid
  )
  select coalesce(jsonb_agg(jsonb_build_object('c', a.cid, 'n', a.n, 'g', a.g) order by a.cid), '[]'::jsonb) from agg a
$$;
revoke all on function public.staff_sat_groups(text) from public, anon;
grant execute on function public.staff_sat_groups(text) to authenticated;

-- ── 7. the first-names-only desk may call the two staff functions ─────────────────────────────
do $pm$
declare d text;
  a constant text := $a$'staff_sat_marks',$a$;
  b constant text := $b$'staff_sat_marks', 'staff_sat_selfci_give', 'staff_sat_groups',$b$;
begin
  d := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
  if position('staff_sat_selfci_give' in d) = 0 then
    if position(a in d) = 0 then raise exception 'sat_self_checkin: _pii_min_rpcs has no staff_sat_marks anchor; nothing changed'; end if;
    execute replace(d, a, b);
  end if;
end $pm$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261213220000', 'sat_self_checkin')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select p.proname, p.prosecdef, has_function_privilege('anon', p.oid, 'execute') anon_exec
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname in ('sat_selfci_window', 'staff_sat_selfci_cfg', 'staff_sat_selfci_set',
--        'customer_sat_selfci', 'staff_sat_selfci_give', 'staff_sat_groups') order by 1;
-- select id, win_from, win_to, lat is not null as has_point, radius_m from public.sat_selfci;
-- select 'staff_sat_groups' = any(public._pii_min_rpcs()) as pii_min_ok;

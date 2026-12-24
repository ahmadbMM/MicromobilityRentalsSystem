-- ============================================================================
-- 20261224235000_sat_selfci_location_or_code
--
-- The Saturday ride's self check-in for Community members (20261213220000) asked for BOTH the poster's code and the
-- position. The owner, 2026-12-24: "allow community members to check themselves in using the location on saturday
-- social ride whenever they are at the location within 500 meters radius or whatever radius you see suitable", then
-- "a button on their booking card that checks them in based on location or by using camera and scanning the qr code
-- we created previously". So either one is enough now.
--
--  1. customer_sat_selfci: same signature, same guards before it (token, own booking, a Saturday ride, an active
--     member, an approved waiting place, the ride's day inside the window). Then EITHER the poster's code is right
--     (no position asked) OR the position is within the radius of the meeting point (the ride's own point first, the
--     setting's point as the fallback; the position's own accuracy, up to 50 m, is allowed for). With neither: code
--     (a code was sent, it is wrong, no position came with it), point (no meeting point set), location (no position),
--     far. Still writes checked_in_by 'self' and no bike; the coordinates are never stored.
--  2. sat_selfci_window(): `on` is true whenever the setting exists (the code alone can check a member in); the new
--     `pt` says whether a meeting point is set, so a page offers the location way only when it can work.
--  3. The radius: 500 m is the default, and the row still on the old default (300) moves to 500. A radius an admin
--     chose (anything but 300) is kept. Admins still change it in the section's Self check-in tool (50 to 2,000).
--
-- The app works before this runs: the pages of before send both the code and the position, which passes either rule.
--
-- Rollback: run section 4 of 20261213220000_sat_self_checkin.sql and its section 2 again, then
--   begin;
--   alter table public.sat_selfci alter column radius_m set default 300;
--   delete from supabase_migrations.schema_migrations where version = '20261224235000';
--   commit;
--
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regclass('public.sat_selfci') is null
     or to_regprocedure('public.customer_sat_selfci(text,text,text,text,double precision,double precision,double precision)') is null
     or to_regprocedure('public._cust_token_ok(text,text)') is null or to_regprocedure('public._member_active(text)') is null then
    raise exception 'sat_selfci_location_or_code: 20261213220000 (sat_self_checkin) is not on this database';
  end if;
end $pre$;

-- ── 1. the code or the place ───────────────────────────────────────────────────────────────────
create or replace function public.customer_sat_selfci(p_id text, p_token text, p_booking text, p_code text,
                                                      p_lat double precision, p_lng double precision,
                                                      p_acc double precision default null)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare c sat_selfci%rowtype; q queue_entries%rowtype; s sessions%rowtype;
        v_now timestamp := (now() at time zone 'Asia/Riyadh'); v_d double precision;
        v_lat double precision; v_lng double precision;
        v_code text := nullif(upper(btrim(coalesce(p_code, ''))), ''); v_pos boolean;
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
  -- the poster's code alone is enough; without it (or with a wrong one) the place decides
  if v_code is null or v_code <> upper(c.code) then
    v_pos := p_lat is not null and p_lng is not null and p_lat between -90 and 90 and p_lng between -180 and 180;
    if v_code is not null and not v_pos then return jsonb_build_object('ok', false, 'error', 'code'); end if;
    -- the ride's own meeting point (sessions.meet_lat / meet_lng, set in the section's Route dialog) comes first; the
    -- self check-in setting's point is the fallback for a ride with none
    v_lat := coalesce(s.meet_lat, c.lat); v_lng := case when s.meet_lat is not null then s.meet_lng else c.lng end;
    if v_lat is null or v_lng is null then return jsonb_build_object('ok', false, 'error', 'point'); end if;
    if not v_pos then return jsonb_build_object('ok', false, 'error', 'location'); end if;
    -- the distance on the earth's surface (haversine), in metres
    v_d := 2 * 6371000 * asin(least(1, sqrt(power(sin(radians(p_lat - v_lat) / 2), 2)
             + cos(radians(v_lat)) * cos(radians(p_lat)) * power(sin(radians(p_lng - v_lng) / 2), 2))));
    if v_d - least(greatest(coalesce(p_acc, 0), 0), 50) > c.radius_m then
      return jsonb_build_object('ok', false, 'error', 'far');
    end if;
  end if;
  update queue_entries set status = 'active', checked_in_at = now(), checked_in_by = 'self' where id = q.id;
  return jsonb_build_object('ok', true, 'at', now());
end $$;
revoke all on function public.customer_sat_selfci(text,text,text,text,double precision,double precision,double precision) from public;
grant execute on function public.customer_sat_selfci(text,text,text,text,double precision,double precision,double precision) to anon, authenticated;

-- ── 2. the window, for a rider's page ──────────────────────────────────────────────────────────
create or replace function public.sat_selfci_window()
returns jsonb
language sql stable security definer set search_path to 'public'
as $$
  select coalesce((select jsonb_build_object('f', to_char(c.win_from, 'HH24:MI'), 't', to_char(c.win_to, 'HH24:MI'),
                                             'on', true,
                                             'pt', (c.lat is not null and c.lng is not null)
                                                   or exists (select 1 from sessions x where x.ride_kind = 'saturday'
                                                     and x.status <> 'deleted' and x.meet_lat is not null
                                                     and x.session_date::date >= (now() at time zone 'Asia/Riyadh')::date))
                     from sat_selfci c where c.id = 1), jsonb_build_object('on', false))
$$;
revoke all on function public.sat_selfci_window() from public;
grant execute on function public.sat_selfci_window() to anon, authenticated;

-- ── 3. the radius ──────────────────────────────────────────────────────────────────────────────
alter table public.sat_selfci alter column radius_m set default 500;
update public.sat_selfci set radius_m = 500 where id = 1 and radius_m = 300;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261224235000', 'sat_selfci_location_or_code')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select p.proname, p.prosecdef, has_function_privilege('anon', p.oid, 'execute') anon_exec, md5(p.prosrc)
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname in ('sat_selfci_window', 'customer_sat_selfci') order by 1;
-- select radius_m, lat is not null as has_point from public.sat_selfci;
-- select public.sat_selfci_window();

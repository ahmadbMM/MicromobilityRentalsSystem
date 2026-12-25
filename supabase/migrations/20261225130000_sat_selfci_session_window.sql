-- ============================================================================
-- 20261225130000_sat_selfci_session_window
--
-- The Saturday ride's self check-in opened and closed at one window for every ride: the Self check-in setting's
-- (sat_selfci.win_from / win_to, 05:30 to 06:45). The user, 2026-12-25: "add the check in window in the session
-- editor and adder". Both session forms now carry the two times for a Saturday ride and store them on the ride as
-- bike_slots._ciw "HH:MM-HH:MM" when they differ from the setting's.
--
--  1. customer_sat_selfci: same signature and the same guards. The window it checks is the ride's own when
--     bike_slots._ciw is a readable pair that closes after it opens, and the setting's otherwise; the "window" answer
--     names the times that applied. Nothing else changes (20261224235000).
--
-- The app works before this runs: a ride with no window of its own is checked as before, and a page already hides
-- the button outside the ride's own window.
--
-- Rollback: run section 1 of 20261224235000_sat_selfci_location_or_code.sql again, then
--   delete from supabase_migrations.schema_migrations where version = '20261225130000';
--
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regclass('public.sat_selfci') is null
     or to_regprocedure('public.customer_sat_selfci(text,text,text,text,double precision,double precision,double precision)') is null
     or not exists (select 1 from supabase_migrations.schema_migrations where version = '20261224235000') then
    raise exception 'sat_selfci_session_window: 20261224235000 (sat_selfci_location_or_code) is not on this database';
  end if;
end $pre$;

-- ── 1. the ride's own window first ─────────────────────────────────────────────────────────────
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
        v_w text; v_from time; v_to time;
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
  -- the ride's own window (bike_slots._ciw "HH:MM-HH:MM", set in the session's form) comes first; the setting's
  -- window is the fallback for a ride with none, or with one that cannot be read
  v_from := c.win_from; v_to := c.win_to;
  begin
    v_w := (nullif(btrim(s.bike_slots), '')::jsonb) ->> '_ciw';
  exception when others then v_w := null;
  end;
  if v_w ~ '^([01][0-9]|2[0-3]):[0-5][0-9]-([01][0-9]|2[0-3]):[0-5][0-9]$'
     and split_part(v_w, '-', 1) < split_part(v_w, '-', 2) then
    v_from := split_part(v_w, '-', 1)::time; v_to := split_part(v_w, '-', 2)::time;
  end if;
  if s.session_date::date <> v_now::date or v_now::time < v_from or v_now::time > v_to then
    return jsonb_build_object('ok', false, 'error', 'window', 'f', to_char(v_from, 'HH24:MI'), 't', to_char(v_to, 'HH24:MI'));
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

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225130000', 'sat_selfci_session_window')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select p.proname, p.prosecdef, has_function_privilege('anon', p.oid, 'execute') anon_exec, md5(p.prosrc),
--        p.prosrc like '%_ciw%' as reads_ride_window
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname = 'customer_sat_selfci';

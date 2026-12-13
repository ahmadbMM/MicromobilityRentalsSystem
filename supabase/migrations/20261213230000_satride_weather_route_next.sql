-- ============================================================================
-- 20261213230000_satride_weather_route_next
--
-- The Saturday ride section, round two (sr3, the owner's picks of 2026-12-13): the weather for the ride hours (n7), cancel
-- or move the ride in one step (n8), the route and meeting point (n9), and next Saturday's ride made by itself as a hidden
-- draft (n24). Additive only.
--
--  1. sessions.route_url (https only), route_km (0 < km <= 500), route_note / route_note_ar (300 characters each): the
--     ride's route map link, its distance and a short note, shown in the section's header, on the bike prep and briefing
--     printouts and on the rider's Saturday ticket. sessions.moved_from: the date a ride was moved from (staff_sat_notice
--     sets it), so the rider's ticket says "Ride moved to {date}". Riders read them with the rest of the row
--     (list_sessions returns sessions.*); the app holds the route back while the breakfast spot is held (reveal_at).
--     The meeting point's coordinates already exist (meet_lat / meet_lng, 20261114000100): the weather reads them.
--  2. sat_ride_settings: one row, the weather warning limits (wx: temp, wind, rain, dust) and the skip dates (Ramadan
--     Saturdays, race weekends). RLS on, nobody reads or writes it directly.
--  3. staff_sat_settings(): the row for any staffer, with the defaults filled in (38 C, 30 km/h, 40 %, 150 ug/m3).
--     staff_sat_settings_save(p jsonb): admins; limits in range, skip dates are Saturdays (60 at most).
--  4. staff_sat_route_save(p_id, p jsonb): admins; a Saturday ride's route fields and, when given, its meeting point's
--     coordinates (both or neither). Only the keys present are written.
--  5. staff_sat_notice(p_id, p_kind, p_en, p_ar, p_from): admins; after the page cancelled the ride
--     (staff_cancel_session) or moved it (staff_move_session), one in-app message (the Updates list, push_outbox key
--     'note', args [en, ar]) to every account booked: cancel = the bookings cancelled with the session
--     (cancel_reason session_cancelled), move = the live ones. For a move it stamps moved_from. One row per account and
--     tag, so a second call the same minute writes nothing more.
--  6. staff_sat_next_draft(): staff who edit the Saturday ride or Sessions. When no Saturday ride is dated after today
--     (Riyadh), the next Saturday's ride is made as a DRAFT (closed, draft = true: riders cannot see or book it) from the
--     latest Saturday ride's settings (times, places, meeting point, breakfast, route, approval), a skipped date moving
--     to the Saturday after. Idempotent: under an advisory lock, and nothing is made while any Saturday ride is ahead.
--
-- The app works before this runs: every call is "no such function" there, and the features hide.
--
-- Rollback:
--   begin;
--   drop function if exists public.staff_sat_settings(), public.staff_sat_settings_save(jsonb),
--     public.staff_sat_route_save(text, jsonb), public.staff_sat_notice(text, text, text, text, text),
--     public.staff_sat_next_draft();
--   drop table if exists public.sat_ride_settings;
--   alter table public.sessions drop column if exists route_url, drop column if exists route_km,
--     drop column if exists route_note, drop column if exists route_note_ar, drop column if exists moved_from;
--   delete from supabase_migrations.schema_migrations where version = '20261213230000';
--   commit;
--
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regprocedure('public.is_staff()') is null or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public._staff_mod(text,boolean)') is null
     or to_regprocedure('public._push_text(text,text,text[])') is null then
    raise exception 'satride_weather_route_next: is_staff, is_admin, _staff_mod or _push_text is missing on this database';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'push_outbox' and column_name = 'key')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'sessions' and column_name = 'meet_lat')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'sessions' and column_name = 'draft') then
    raise exception 'satride_weather_route_next: push_outbox.key, sessions.meet_lat or sessions.draft is missing on this database';
  end if;
end $pre$;

-- ── 1. the route, and the date a ride was moved from ───────────────────────────────────────────
alter table public.sessions
  add column if not exists route_url     text,
  add column if not exists route_km      numeric(5,1),
  add column if not exists route_note    text,
  add column if not exists route_note_ar text,
  add column if not exists moved_from    text;
do $ck$
begin
  if not exists (select 1 from pg_constraint where conname = 'sessions_route_url_https') then
    alter table public.sessions add constraint sessions_route_url_https check (route_url is null or route_url ~ '^https://[^\s]+$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'sessions_route_km_range') then
    alter table public.sessions add constraint sessions_route_km_range check (route_km is null or (route_km > 0 and route_km <= 500));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'sessions_route_note_len') then
    alter table public.sessions add constraint sessions_route_note_len
      check (coalesce(length(route_note), 0) <= 300 and coalesce(length(route_note_ar), 0) <= 300);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'sessions_moved_from_date') then
    alter table public.sessions add constraint sessions_moved_from_date check (moved_from is null or moved_from ~ '^\d{4}-\d{2}-\d{2}$');
  end if;
end $ck$;
comment on column public.sessions.route_url is 'The ride''s route map link, https only (20261213230000).';
comment on column public.sessions.route_km is 'The ride''s distance in km (20261213230000).';
comment on column public.sessions.moved_from is 'The date the ride was moved from in one step from the Saturday ride section (20261213230000).';
-- read with the rest of the row, as public_at is (20261118210800); written by staff_sat_route_save / staff_sat_notice
grant select (route_url, route_km, route_note, route_note_ar, moved_from) on public.sessions to anon, authenticated;

-- ── 2. the settings: warning limits and skip dates ────────────────────────────────────────────
create table if not exists public.sat_ride_settings (
  id         smallint primary key default 1 check (id = 1),
  wx         jsonb not null default '{}'::jsonb,
  skip_dates date[] not null default '{}'::date[],
  updated_at timestamptz not null default now(),
  updated_by uuid
);
comment on table public.sat_ride_settings is
  'The Saturday ride section''s weather warning limits and skip dates (20261213230000). Read and written through staff_sat_settings / staff_sat_settings_save only.';
alter table public.sat_ride_settings enable row level security;
revoke all on public.sat_ride_settings from public, anon, authenticated;

-- ── 3. reading and saving them ─────────────────────────────────────────────────────────────────
create or replace function public.staff_sat_settings()
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare r sat_ride_settings%rowtype;
begin
  if not coalesce(is_staff(), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  select * into r from sat_ride_settings where id = 1;
  return jsonb_build_object(
    'wx', jsonb_build_object('temp', 38, 'wind', 30, 'rain', 40, 'dust', 150) || coalesce(r.wx, '{}'::jsonb),
    'skip', coalesce((select jsonb_agg(to_char(d, 'YYYY-MM-DD') order by d) from unnest(r.skip_dates) d), '[]'::jsonb));
end $$;
revoke all on function public.staff_sat_settings() from public, anon;
grant execute on function public.staff_sat_settings() to authenticated;

create or replace function public.staff_sat_settings_save(p jsonb)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare
  w jsonb := '{}'::jsonb; k text; v numeric; lo numeric; hi numeric;
  d date[] := '{}'::date[]; x text;
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'BAD' using errcode = '22023'; end if;
  if jsonb_typeof(p -> 'wx') = 'object' then
    foreach k in array array['temp', 'wind', 'rain', 'dust'] loop
      continue when not (p -> 'wx') ? k or jsonb_typeof(p -> 'wx' -> k) <> 'number';
      v := (p -> 'wx' ->> k)::numeric;
      lo := case k when 'temp' then 20 else 1 end;
      hi := case k when 'temp' then 60 when 'wind' then 150 when 'rain' then 100 else 5000 end;
      if v < lo or v > hi then raise exception 'LIMIT' using errcode = '22023', detail = k; end if;
      w := w || jsonb_build_object(k, round(v));
    end loop;
  end if;
  if jsonb_typeof(p -> 'skip') = 'array' then
    if jsonb_array_length(p -> 'skip') > 60 then raise exception 'SKIP' using errcode = '22023'; end if;
    for x in select jsonb_array_elements_text(p -> 'skip') loop
      if x !~ '^\d{4}-\d{2}-\d{2}$' or extract(dow from x::date) <> 6 then raise exception 'SKIP' using errcode = '22023', detail = x; end if;
      if not (x::date = any(d)) then d := d || x::date; end if;
    end loop;
  end if;
  insert into sat_ride_settings as s (id, wx, skip_dates, updated_at, updated_by)
  values (1, w, coalesce((select array_agg(e order by e) from unnest(d) e), '{}'::date[]), now(), auth.uid())
  on conflict (id) do update
    set wx = case when jsonb_typeof(p -> 'wx') = 'object' then excluded.wx else s.wx end,
        skip_dates = case when jsonb_typeof(p -> 'skip') = 'array' then excluded.skip_dates else s.skip_dates end,
        updated_at = now(), updated_by = auth.uid();
  return staff_sat_settings();
end $$;
revoke all on function public.staff_sat_settings_save(jsonb) from public, anon;
grant execute on function public.staff_sat_settings_save(jsonb) to authenticated;

-- ── 4. the route and the meeting point's coordinates ───────────────────────────────────────────
create or replace function public.staff_sat_route_save(p_id text, p jsonb)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare
  s sessions%rowtype;
  u text; km numeric; n text; na text; la double precision; ln double precision;
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'BAD' using errcode = '22023'; end if;
  select * into s from sessions where id = p_id for update;
  if s.id is null or s.status = 'deleted' or coalesce(s.event_kind, '') <> 'community' or coalesce(s.ride_kind, 'saturday') <> 'saturday' then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  u := case when p ? 'url' then nullif(btrim(coalesce(p ->> 'url', '')), '') else s.route_url end;
  if u is not null and (u !~ '^https://[^\s]+$' or length(u) > 600) then raise exception 'URL' using errcode = '22023'; end if;
  if p ? 'km' then
    km := case when jsonb_typeof(p -> 'km') = 'number' then round((p ->> 'km')::numeric, 1) end;
    if jsonb_typeof(p -> 'km') not in ('number', 'null') or (km is not null and (km <= 0 or km > 500)) then
      raise exception 'KM' using errcode = '22023';
    end if;
  else
    km := s.route_km;
  end if;
  n := case when p ? 'note' then nullif(btrim(coalesce(p ->> 'note', '')), '') else s.route_note end;
  na := case when p ? 'note_ar' then nullif(btrim(coalesce(p ->> 'note_ar', '')), '') else s.route_note_ar end;
  if coalesce(length(n), 0) > 300 or coalesce(length(na), 0) > 300 then raise exception 'NOTE' using errcode = '22023'; end if;
  la := s.meet_lat; ln := s.meet_lng;
  if p ? 'lat' or p ? 'lng' then
    if jsonb_typeof(p -> 'lat') = 'number' and jsonb_typeof(p -> 'lng') = 'number' then
      la := round((p ->> 'lat')::numeric, 6); ln := round((p ->> 'lng')::numeric, 6);
      if la < -90 or la > 90 or ln < -180 or ln > 180 then raise exception 'COORD' using errcode = '22023'; end if;
    elsif coalesce(jsonb_typeof(p -> 'lat'), 'null') = 'null' and coalesce(jsonb_typeof(p -> 'lng'), 'null') = 'null' then
      la := null; ln := null;
    else
      raise exception 'COORD' using errcode = '22023';
    end if;
  end if;
  update sessions set route_url = u, route_km = km, route_note = n, route_note_ar = na, meet_lat = la, meet_lng = ln
   where id = p_id
     and (route_url, route_km, route_note, route_note_ar, meet_lat, meet_lng) is distinct from (u, km, n, na, la, ln);
  return jsonb_build_object('ok', true, 'id', p_id, 'route_url', u, 'route_km', km, 'route_note', n, 'route_note_ar', na,
                            'meet_lat', la, 'meet_lng', ln);
end $$;
revoke all on function public.staff_sat_route_save(text, jsonb) from public, anon;
grant execute on function public.staff_sat_route_save(text, jsonb) to authenticated;

-- ── 5. the riders told in the app after a cancel or a move ─────────────────────────────────────
create or replace function public.staff_sat_notice(p_id text, p_kind text, p_en text, p_ar text, p_from text default null)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare
  s sessions%rowtype;
  en text := left(nullif(btrim(coalesce(p_en, '')), ''), 300);
  ar text := left(nullif(btrim(coalesce(p_ar, '')), ''), 300);
  v_tag text;
  n int := 0;
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_kind not in ('cancel', 'move') or (en is null and ar is null) then raise exception 'BAD' using errcode = '22023'; end if;
  select * into s from sessions where id = p_id;
  if s.id is null or s.status = 'deleted' or coalesce(s.event_kind, '') <> 'community' or coalesce(s.ride_kind, 'saturday') <> 'saturday' then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_kind = 'cancel' and s.cancelled_at is null then raise exception 'NOT_CANCELLED' using errcode = 'P0001'; end if;
  if p_kind = 'move' then
    if p_from is null or p_from !~ '^\d{4}-\d{2}-\d{2}$' or p_from = left(s.session_date, 10) then
      raise exception 'BAD_FROM' using errcode = '22023';
    end if;
    update sessions set moved_from = p_from where id = p_id and moved_from is distinct from p_from;
  end if;
  v_tag := left('sat-' || p_kind || '-' || p_id || '-' || to_char(now() at time zone 'Asia/Riyadh', 'YYYYMMDDHH24MI'), 64);
  insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
  select q.customer_id, v_tag, left(t.title, 120), left(t.body, 300), '/my-bookings', 'rides', 'note',
         array[coalesce(en, ''), coalesce(ar, '')]
    from (select distinct x.customer_id from queue_entries x
           where x.session_id = p_id and x.customer_id is not null
             and case when p_kind = 'cancel' then x.status = 'cancelled' and x.cancel_reason = 'session_cancelled'
                      else x.status in ('waiting', 'waitlist', 'active') end) q
    cross join lateral _push_text(q.customer_id, 'note',
                 array[case when (select pp.lang from push_prefs pp where pp.customer_id = q.customer_id) = 'ar'
                            then coalesce(ar, en) else coalesce(en, ar) end]) t
  on conflict (customer_id, tag) do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'id', p_id, 'kind', p_kind, 'sent', n);
end $$;
revoke all on function public.staff_sat_notice(text, text, text, text, text) from public, anon;
grant execute on function public.staff_sat_notice(text, text, text, text, text) to authenticated;

-- ── 6. next Saturday's ride, made as a hidden draft ────────────────────────────────────────────
create or replace function public.staff_sat_next_draft()
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare
  td date := (now() at time zone 'Asia/Riyadh')::date;
  src sessions%rowtype;
  ahead text;
  skip date[] := '{}'::date[];
  target date; delta int; i int; nid text; v jsonb; cols text; bs text;
begin
  if not (coalesce(_staff_mod('satride', true), false) or coalesce(_staff_mod('sessions', true), false)) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('staff_sat_next_draft'));
  -- a Saturday ride ahead already (a draft, open, closed or called off): nothing to make
  select s.id into ahead from sessions s
   where s.status <> 'deleted' and coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday'
     and left(s.session_date, 10) > to_char(td, 'YYYY-MM-DD')
   order by s.session_date limit 1;
  if ahead is not null then return jsonb_build_object('ok', true, 'created', false, 'id', ahead); end if;
  -- the latest Saturday ride, one that was not called off first
  select s.* into src from sessions s
   where s.status <> 'deleted' and coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday'
     and left(s.session_date, 10) ~ '^\d{4}-\d{2}-\d{2}$'
   order by (s.cancelled_at is null) desc, s.session_date desc limit 1;
  if src.id is null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  select coalesce(r.skip_dates, '{}'::date[]) into skip from sat_ride_settings r where r.id = 1;
  skip := coalesce(skip, '{}'::date[]);
  -- the first Saturday after today; a skipped one moves to the Saturday after
  target := td + case when (6 - extract(dow from td)::int + 7) % 7 = 0 then 7 else (6 - extract(dow from td)::int + 7) % 7 end;
  i := 0;
  while target = any(skip) and i < 60 loop target := target + 7; i := i + 1; end loop;
  -- its id: the date, as the app names a Saturday ride, or the date with -2, -3 ... when a night of another kind holds it
  nid := to_char(target, 'YYYY-MM-DD');
  i := 2;
  while exists (select 1 from sessions x where x.id = nid) and i < 10 loop nid := to_char(target, 'YYYY-MM-DD') || '-' || i; i := i + 1; end loop;
  if exists (select 1 from sessions x where x.id = nid) then return jsonb_build_object('ok', false, 'error', 'id'); end if;
  delta := target - left(src.session_date, 10)::date;
  bs := src.bike_slots;
  if bs ~ '^\s*\{' then begin bs := ((bs::jsonb) - '_fbk')::text; exception when others then bs := src.bike_slots; end; end if;
  v := to_jsonb(src) || jsonb_build_object(
    'id', nid, 'session_date', to_char(target, 'YYYY-MM-DD'), 'status', 'closed', 'draft', true, 'bike_slots', bs,
    'opens_at', null, 'cancelled_at', null, 'cancel_reason', null, 'ride_status', null, 'public_at', null,
    'series_id', null, 'moved_from', null,
    'reveal_at', case when src.reveal_at is null then null else src.reveal_at + make_interval(days => delta) end,
    'go_decide_at', case when (to_jsonb(src) ->> 'go_decide_at') is null then null
                         else ((to_jsonb(src) ->> 'go_decide_at')::timestamptz + make_interval(days => delta)) end);
  -- every column the row has, less the generated ones and the night's own counters, which take their defaults
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into cols
    from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'sessions' and c.is_generated = 'NEVER' and c.is_identity = 'NO'
     and c.column_name not in ('created_at', 'updated_at', 'last_qnum', 'out_bikes', 'svc_out', 'closed_types')
     and v ? c.column_name;
  execute format('insert into public.sessions (%1$s) select %1$s from jsonb_populate_record(null::public.sessions, $1)', cols) using v;
  return jsonb_build_object('ok', true, 'created', true, 'id', nid, 'date', to_char(target, 'YYYY-MM-DD'), 'from', src.id);
end $$;
revoke all on function public.staff_sat_next_draft() from public, anon;
grant execute on function public.staff_sat_next_draft() to authenticated;

-- ── checks ─────────────────────────────────────────────────────────────────────────────────────
do $post$
declare f text;
begin
  foreach f in array array['public.staff_sat_settings()', 'public.staff_sat_settings_save(jsonb)', 'public.staff_sat_route_save(text,jsonb)',
                           'public.staff_sat_notice(text,text,text,text,text)', 'public.staff_sat_next_draft()'] loop
    if to_regprocedure(f) is null then raise exception '% is missing', f; end if;
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(f) and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') or not has_function_privilege('authenticated', f, 'execute') then
      raise exception '% has the wrong grants', f;
    end if;
  end loop;
  if has_table_privilege('anon', 'public.sat_ride_settings', 'select') or has_table_privilege('authenticated', 'public.sat_ride_settings', 'select') then
    raise exception 'sat_ride_settings is readable by a client';
  end if;
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'sessions'
        and column_name in ('route_url', 'route_km', 'route_note', 'route_note_ar', 'moved_from')) <> 5 then
    raise exception 'the sessions route columns are not all there';
  end if;
end $post$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261213230000', 'satride_weather_route_next')
on conflict (version) do nothing;

commit;
notify pgrst, 'reload schema';

-- Check (read only):
-- select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'sessions'
--           and column_name in ('route_url','route_km','route_note','route_note_ar','moved_from')) as route_cols_5,
--        (select bool_and(p.prosecdef) from pg_proc p where p.pronamespace = 'public'::regnamespace
--           and p.proname in ('staff_sat_settings','staff_sat_settings_save','staff_sat_route_save','staff_sat_notice','staff_sat_next_draft')) as all_definer,
--        has_function_privilege('anon', 'public.staff_sat_next_draft()', 'execute') as anon_may_call_false,
--        has_table_privilege('authenticated', 'public.sat_ride_settings', 'select') as settings_readable_false,
--        (select count(*) from public.sat_ride_settings) as settings_rows,
--        (select name from supabase_migrations.schema_migrations where version = '20261213230000') as ledger;

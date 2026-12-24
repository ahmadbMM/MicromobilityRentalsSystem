-- ============================================================================
-- 20261224230000_pt_self_checkin
--
-- Part-timers and JCC volunteers check themselves in and out by location (the user, 2026-12-24: "add a way for staff to
-- parttimers and volunteers to check themselves in by location once they arrive at the location of work and hours start
-- counting automatically from now and always round it to the next hour for example if 4 hours and 15 minutes count it as
-- 5 hours ... and allow them to check themselves out when they are done by location also"). Their answers: only the
-- people on Team > Part-timers (part-timers and volunteers, not the rest of the staff); the hours count at once on
-- check-out (a part-timer's into the pay log as owed, a volunteer's into the volunteering hours of the rider account
-- their staff account links); an admin sets each part-timer's usual kind of work once and check-in uses it; a check-out
-- nobody made stays open until an admin enters the time the person left, and nothing is counted until then.
-- Additive only.
--
--  1. part_timer_places.lat / lng / radius_m: the place's point and how far from it a check-in still counts (300 m to
--     start with, 50 to 2,000). A place with no point takes no check-in. Admins write them as they write the name.
--  2. part_timers.kind_id: the part-timer's usual kind of work (the rate a checked-out stretch is paid at). Filled once
--     here from the kind each part-timer was logged under most; admins change it on Team > Part-timers.
--  3. part_timer_clock: one row per stretch of work. in_at and out_at are whole minutes. count_from is where the hours
--     start counting: the check-in, or the end of an hour an earlier stretch already counted (nobody is paid twice for
--     the same clock time). hours is what the stretch counted: every started hour a full one (4 h 15 -> 5; 4 h 00 -> 4).
--     Only the distance from the place's point and the position's accuracy are kept (metres), never the position.
--     Admins read the table; every write goes through the functions below.
--  4. staff_clock_me(): the signed-in account's own state (on the list or not, the place, the open stretch, its latest
--     stretches with hours only, never money). Any staff account, also outside its access hours.
--  5. staff_clock_in(lat, lng, acc) / staff_clock_out(lat, lng, acc): the person's own check-in and check-out. The server
--     computes the distance (haversine, less the position's own accuracy up to 50 m, as customer_sat_selfci) and refuses
--     with a word and nothing written: not_listed, no_place, no_point, location, far (with the distance and the
--     radius), none (no open stretch), stale (checked in over 12 hours ago: an admin closes it). A check-in while an
--     older stretch is still open after 12 hours leaves that one for the admins (left_open) and starts a new one.
--  6. staff_clock_undo(): takes back the person's own check-in in its first 10 minutes (a mistaken tap); nothing counted.
--  7. staff_clock_close(id, out) / staff_clock_void(id) / staff_clock_settle(id): admins. The time the person left (not
--     before the check-in, not in the future, within 24 hours of it) counts the hours as a check-out does; void drops an
--     open stretch with nothing counted; settle adds a volunteer's counted hours that found no rider account at the time.
--  8. _pii_min_rpcs() and _bikecrew_rpcs() (when it exists) take the four own-account functions: they return no
--     customer's data, and a first-names-only desk account or a Bike crew account may be a part-timer.
--
-- On check-out (_pt_clock_close): a part-timer's hours become a part_timer_shifts row on the day of the check-in
-- (Riyadh), at their usual kind's rate (the only active kind when they have none; no kind and rate 0 when there are
-- several, for an admin to set), the note the two times; a volunteer's become a volunteer_hours row on the linked rider
-- account exactly as the close-out writes one (session_id null, crew_session_id the night, "<place> Volunteer", the
-- hours levels by _vol_badges). The ride is the one whose time the stretch overlaps (from 3 hours before it starts to 2
-- hours after it ends); with several, the one circuit night among them; else none. The close-out's "already logged"
-- list therefore names these hours. A failed hand-over never blocks the check-out: the stretch closes, the hours stay on
-- it, and Team shows them as not added.
--
-- The app works before this runs: without staff_clock_me nobody sees the button, and Team shows no check-ins.
--
-- Rollback:
--   begin;
--   drop function if exists public.staff_clock_me();
--   drop function if exists public.staff_clock_in(double precision, double precision, double precision);
--   drop function if exists public.staff_clock_out(double precision, double precision, double precision);
--   drop function if exists public.staff_clock_undo();
--   drop function if exists public.staff_clock_close(bigint, timestamptz);
--   drop function if exists public.staff_clock_void(bigint);
--   drop function if exists public.staff_clock_settle(bigint);
--   drop function if exists public._pt_clock_close(bigint, timestamptz, text, integer, integer);
--   drop function if exists public._pt_clock_vol(bigint);
--   drop function if exists public._pt_clock_session(timestamptz, timestamptz);
--   drop function if exists public._pt_clock_hours(timestamptz, timestamptz);
--   drop function if exists public._pt_clock_dist(double precision, double precision, double precision, double precision);
--   drop table if exists public.part_timer_clock;
--   alter table public.part_timers drop column if exists kind_id;
--   alter table public.part_timer_places drop column if exists lat, drop column if exists lng, drop column if exists radius_m;
--   -- _pii_min_rpcs / _bikecrew_rpcs: take the four names out again (pg_get_functiondef, replace, execute)
--   delete from supabase_migrations.schema_migrations where version = '20261224230000';
--   commit;
--
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regprocedure('public.is_admin()') is null or to_regprocedure('public._cust_root(text)') is null
     or to_regprocedure('public._vol_op()') is null or to_regprocedure('public._vol_today()') is null
     or to_regprocedure('public._vol_slog(text,text,text,numeric,text)') is null
     or to_regprocedure('public._vol_badges(text,text,text)') is null
     or to_regprocedure('public._acc_slot_time(text)') is null or to_regprocedure('public._pii_min_rpcs()') is null
     or to_regclass('public.part_timer_places') is null or to_regclass('public.part_timer_kinds') is null
     or to_regclass('public.volunteer_hours') is null then
    raise exception 'pt_self_checkin: something it builds on is missing on this database';
  end if;
end $pre$;

-- ── 1. a place's point ───────────────────────────────────────────────────────────────────────
alter table public.part_timer_places add column if not exists lat double precision;
alter table public.part_timer_places add column if not exists lng double precision;
alter table public.part_timer_places add column if not exists radius_m integer not null default 300;
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'part_timer_places_point_check') then
    alter table public.part_timer_places add constraint part_timer_places_point_check
      check ((lat is null) = (lng is null) and (lat is null or lat between -90 and 90) and (lng is null or lng between -180 and 180));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'part_timer_places_radius_check') then
    alter table public.part_timer_places add constraint part_timer_places_radius_check check (radius_m between 50 and 2000);
  end if;
end $c$;
comment on column public.part_timer_places.lat is 'The place''s point for the self check-in (20261224230000); null = no check-in here.';
comment on column public.part_timer_places.radius_m is 'How far from the point, in metres, a check-in or check-out still counts (20261224230000).';

-- ── 2. a part-timer's usual kind of work ─────────────────────────────────────────────────────
do $k$
declare had boolean := exists (select 1 from information_schema.columns
                                where table_schema = 'public' and table_name = 'part_timers' and column_name = 'kind_id');
begin
  if not had then
    alter table public.part_timers add column kind_id bigint references public.part_timer_kinds(id) on delete set null;
    -- once, as the column arrives: the kind each part-timer was logged under most (the latest on a tie)
    update public.part_timers p set kind_id = k.kind_id
      from (select distinct on (s.part_timer_id) s.part_timer_id, s.kind_id
              from public.part_timer_shifts s join public.part_timer_kinds kk on kk.id = s.kind_id and kk.active
             group by s.part_timer_id, s.kind_id
             order by s.part_timer_id, count(*) desc, max(s.work_date) desc) k
     where p.user_id = k.part_timer_id and p.category = 'part_timer';
  end if;
end $k$;
comment on column public.part_timers.kind_id is 'The part-timer''s usual kind of work: the rate their self check-in is paid at (20261224230000).';

-- ── 3. the stretches ─────────────────────────────────────────────────────────────────────────
create table if not exists public.part_timer_clock (
  id             bigint generated always as identity primary key,
  part_timer_id  uuid not null references public.part_timers(user_id) on delete restrict,
  category       text not null check (category in ('part_timer', 'volunteer')),
  place_id       bigint references public.part_timer_places(id) on delete set null,
  place_name     text not null default '' check (char_length(place_name) <= 60),
  in_at          timestamptz not null,
  count_from     timestamptz not null,
  in_dist        integer,
  in_acc         integer,
  out_at         timestamptz,
  out_by         text check (out_by in ('self', 'admin')),
  out_uid        uuid,
  out_dist       integer,
  out_acc        integer,
  hours          numeric(5,2) check (hours is null or (hours >= 0 and hours <= 24)),
  session_id     text references public.sessions(id) on update cascade on delete set null,
  shift_id       bigint references public.part_timer_shifts(id) on delete set null,
  vh_id          bigint references public.volunteer_hours(id) on delete set null,
  left_open      boolean not null default false,
  voided_at      timestamptz,
  voided_by      uuid,
  created_at     timestamptz not null default now(),
  constraint part_timer_clock_times_check check (count_from >= in_at and (out_at is null or out_at >= in_at)),
  constraint part_timer_clock_closed_check check ((out_at is null) = (hours is null))
);
-- one open stretch a person (a forgotten one handed to the admins, left_open, does not hold the next check-in back)
create unique index if not exists part_timer_clock_one_open on public.part_timer_clock (part_timer_id)
  where out_at is null and voided_at is null and not left_open;
create index if not exists part_timer_clock_person_idx on public.part_timer_clock (part_timer_id, in_at desc);
create index if not exists part_timer_clock_in_idx on public.part_timer_clock (in_at desc);
create index if not exists part_timer_clock_shift_idx on public.part_timer_clock (shift_id) where shift_id is not null;
alter table public.part_timer_clock enable row level security;
drop policy if exists "part_timer_clock admin read" on public.part_timer_clock;
create policy "part_timer_clock admin read" on public.part_timer_clock for select to authenticated
  using ((select public.is_admin()));
revoke all on public.part_timer_clock from public, anon, authenticated;
grant select on public.part_timer_clock to authenticated; -- admins (the policy); written by the functions below only

-- ── the arithmetic ───────────────────────────────────────────────────────────────────────────
-- metres between two points on the earth's surface (haversine)
create or replace function public._pt_clock_dist(a_lat double precision, a_lng double precision,
                                                 b_lat double precision, b_lng double precision)
returns double precision
language sql immutable set search_path to 'public'
as $$
  select 2 * 6371000 * asin(least(1, sqrt(power(sin(radians(b_lat - a_lat) / 2), 2)
           + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2))))
$$;
revoke all on function public._pt_clock_dist(double precision, double precision, double precision, double precision) from public, anon, authenticated;

-- the hours a stretch counts: whole minutes, every started hour a full one (4 h 15 -> 5, 4 h 00 -> 4, 1 minute -> 1)
create or replace function public._pt_clock_hours(p_from timestamptz, p_to timestamptz)
returns numeric
language sql immutable set search_path to 'public'
as $$
  select case when p_from is null or p_to is null or p_to <= p_from then 0
              else least(24, ceil(floor(extract(epoch from (p_to - p_from)) / 60) / 60.0)) end::numeric
$$;
revoke all on function public._pt_clock_hours(timestamptz, timestamptz) from public, anon, authenticated;

-- The ride a stretch was for: the one whose time (3 hours before its start to 2 hours after its end, Riyadh) the stretch
-- overlaps; with several, the one circuit night among them (no event kind, or a Petromin night: the nights whose
-- close-out asks for the part-timers' hours); else none. A ride with no time names nothing.
create or replace function public._pt_clock_session(p_in timestamptz, p_out timestamptz)
returns text
language plpgsql stable security definer set search_path to 'public'
as $$
declare d date := (p_in at time zone 'Asia/Riyadh')::date; s record; m text[]; st timestamptz; en timestamptz;
        v_n int := 0; v_id text; v_cn int := 0; v_cid text;
begin
  for s in select x.id, x.session_date, x.event_kind, x.ride_kind, _acc_slot_time(x.bike_slots) tm
             from sessions x
            where x.cancelled_at is null and coalesce(x.status, '') <> 'deleted'
              and x.session_date in (to_char(d - 1, 'YYYY-MM-DD'), to_char(d, 'YYYY-MM-DD'), to_char(d + 1, 'YYYY-MM-DD')) loop
    m := regexp_match(coalesce(s.tm, ''), '(\d{1,2}):(\d{2})\s*[-\u2013]\s*(\d{1,2}):(\d{2})'); -- \u2013: an en dash, kept out of the file
    if m is null then continue; end if;
    st := (s.session_date::date + make_time(least(m[1]::int, 23), least(m[2]::int, 59), 0)) at time zone 'Asia/Riyadh';
    en := (s.session_date::date + make_time(least(m[3]::int, 23), least(m[4]::int, 59), 0)) at time zone 'Asia/Riyadh';
    if en <= st then en := en + interval '1 day'; end if;
    if p_in < en + interval '2 hours' and p_out > st - interval '3 hours' then
      v_n := v_n + 1; v_id := s.id;
      if s.event_kind is null or s.ride_kind = 'petromin' then v_cn := v_cn + 1; v_cid := s.id; end if;
    end if;
  end loop;
  return case when v_n = 1 then v_id when v_cn = 1 then v_cid end;
exception when others then return null;
end $$;
revoke all on function public._pt_clock_session(timestamptz, timestamptz) from public, anon, authenticated;

-- A volunteer's counted hours onto the linked rider account, as the close-out writes them. Returns the hours row's id,
-- or null when the staff account links no rider account (the hours stay on the stretch for staff_clock_settle).
create or replace function public._pt_clock_vol(p_id bigint)
returns bigint
language plpgsql volatile security definer set search_path to 'public'
as $$
declare c part_timer_clock%rowtype; v_cust text; v_id bigint;
begin
  select * into c from part_timer_clock where id = p_id;
  if not found or c.category <> 'volunteer' or c.vh_id is not null or coalesce(c.hours, 0) <= 0 then return null; end if;
  select _cust_root(s.customer_id) into v_cust from staff s where s.user_id = c.part_timer_id and s.customer_id is not null;
  if v_cust is null or not exists (select 1 from customers x where x.id = v_cust) then return null; end if;
  insert into volunteer_hours (customer_id, session_id, crew_session_id, hours, worked_on, source, note, added_by, added_uid)
  values (v_cust, null, c.session_id, c.hours, least((c.in_at at time zone 'Asia/Riyadh')::date, _vol_today()), 'staff',
          left(btrim(coalesce(nullif(c.place_name, ''), '') || ' Volunteer') || ', check-in '
               || to_char(c.in_at at time zone 'Asia/Riyadh', 'HH24:MI') || ' - ' || to_char(c.out_at at time zone 'Asia/Riyadh', 'HH24:MI'), 300),
          _vol_op(), auth.uid())
  returning id into v_id;
  perform _vol_slog(v_cust, null, 'staff_hours', c.hours);
  perform _vol_badges(v_cust, null, _vol_op());
  return v_id;
end $$;
revoke all on function public._pt_clock_vol(bigint) from public, anon, authenticated;

-- Closing a stretch: the hours, the ride, and the hand-over to the pay log or the volunteering hours. A hand-over that
-- fails leaves the stretch closed with its hours and no entry ('pending' in the answer); it never blocks the check-out.
create or replace function public._pt_clock_close(p_id bigint, p_out timestamptz, p_by text, p_dist integer, p_acc integer)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare c part_timer_clock%rowtype; v_h numeric; v_sid text; v_kind bigint; v_rate numeric := 0; v_shift bigint; v_vh bigint;
        v_pending boolean := false;
begin
  select * into c from part_timer_clock where id = p_id for update;
  if not found or c.out_at is not null or c.voided_at is not null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  v_h := _pt_clock_hours(c.count_from, p_out);
  v_sid := _pt_clock_session(c.in_at, p_out);
  update part_timer_clock
     set out_at = p_out, out_by = p_by, out_uid = auth.uid(), out_dist = p_dist, out_acc = p_acc, hours = v_h, session_id = v_sid
   where id = c.id;
  if v_h > 0 and c.category = 'part_timer' then
    begin
      select k.id, k.rate into v_kind, v_rate
        from part_timers p join part_timer_kinds k on k.id = p.kind_id where p.user_id = c.part_timer_id;
      if v_kind is null and (select count(*) from part_timer_kinds where active) = 1 then
        select k.id, k.rate into v_kind, v_rate from part_timer_kinds k where k.active;
      end if;
      insert into part_timer_shifts (part_timer_id, work_date, session_id, kind_id, hours, rate, note)
      values (c.part_timer_id, (c.in_at at time zone 'Asia/Riyadh')::date, v_sid, v_kind, v_h, coalesce(v_rate, 0),
              to_char(c.in_at at time zone 'Asia/Riyadh', 'HH24:MI') || ' - ' || to_char(p_out at time zone 'Asia/Riyadh', 'HH24:MI'))
      returning id into v_shift;
      update part_timer_clock set shift_id = v_shift where id = c.id;
    exception when others then v_pending := true;
    end;
  elsif v_h > 0 then
    begin
      v_vh := _pt_clock_vol(c.id);
      if v_vh is null then v_pending := true; else update part_timer_clock set vh_id = v_vh where id = c.id; end if;
    exception when others then v_pending := true;
    end;
  end if;
  return jsonb_build_object('ok', true, 'id', c.id, 'in', c.in_at, 'out', p_out, 'h', v_h, 'sid', v_sid, 'pending', v_pending,
                            'nokind', c.category = 'part_timer' and v_h > 0 and v_kind is null and not v_pending);
end $$;
revoke all on function public._pt_clock_close(bigint, timestamptz, text, integer, integer) from public, anon, authenticated;

-- ── 4. the signed-in account's own state ─────────────────────────────────────────────────────
create or replace function public.staff_clock_me()
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare p part_timers%rowtype; pl part_timer_places%rowtype; o part_timer_clock%rowtype; v_rows jsonb;
begin
  if auth.uid() is null or not exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null) then
    return jsonb_build_object('listed', false);
  end if;
  select * into p from part_timers where user_id = auth.uid() and active;
  if not found then return jsonb_build_object('listed', false); end if;
  select * into pl from part_timer_places where id = p.place_id;
  select * into o from part_timer_clock where part_timer_id = p.user_id and out_at is null and voided_at is null and not left_open;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'in', x.in_at, 'out', x.out_at, 'h', x.hours, 'by', x.out_by,
                                               'place', x.place_name) order by x.in_at desc), '[]'::jsonb)
    into v_rows
    from (select c.id, c.in_at, c.out_at, c.hours, c.out_by, c.place_name from part_timer_clock c
           where c.part_timer_id = p.user_id and c.voided_at is null and c.in_at >= now() - interval '62 days'
             and (c.out_at is not null or c.left_open or c.in_at <= now() - interval '12 hours')
           order by c.in_at desc limit 40) x;
  return jsonb_build_object('listed', true, 'cat', p.category, 'now', now(), 'undo_s', 600, 'max_h', 12,
    'place', case when pl.id is null then null else
      jsonb_build_object('name', pl.name, 'on', pl.active and pl.lat is not null and pl.lng is not null, 'r', pl.radius_m) end,
    'open', case when o.id is null or o.in_at <= now() - interval '12 hours' then null else
      jsonb_build_object('id', o.id, 'in', o.in_at, 'from', o.count_from, 'place', o.place_name) end,
    'rows', v_rows);
end $$;
revoke all on function public.staff_clock_me() from public, anon;
grant execute on function public.staff_clock_me() to authenticated;

-- ── 5. check in, check out ───────────────────────────────────────────────────────────────────
create or replace function public.staff_clock_in(p_lat double precision, p_lng double precision, p_acc double precision default null)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare p part_timers%rowtype; pl part_timer_places%rowtype; o part_timer_clock%rowtype;
        v_now timestamptz := date_trunc('minute', now()); v_d double precision; v_cov timestamptz; v_from timestamptz; v_id bigint;
begin
  if auth.uid() is null or not exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  select * into p from part_timers where user_id = auth.uid() and active for update; -- one check-in at a time a person
  if not found then return jsonb_build_object('ok', false, 'error', 'not_listed'); end if;
  select * into pl from part_timer_places where id = p.place_id and active;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_place'); end if;
  if pl.lat is null or pl.lng is null then return jsonb_build_object('ok', false, 'error', 'no_point', 'place', pl.name); end if;
  select * into o from part_timer_clock where part_timer_id = p.user_id and out_at is null and voided_at is null and not left_open;
  if found and o.in_at > now() - interval '12 hours' then
    return jsonb_build_object('ok', true, 'noop', true, 'id', o.id, 'in', o.in_at, 'from', o.count_from, 'place', o.place_name);
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    return jsonb_build_object('ok', false, 'error', 'location');
  end if;
  v_d := _pt_clock_dist(pl.lat, pl.lng, p_lat, p_lng);
  if v_d - least(greatest(coalesce(p_acc, 0), 0), 50) > pl.radius_m then
    return jsonb_build_object('ok', false, 'error', 'far', 'd', round(v_d), 'r', pl.radius_m, 'place', pl.name);
  end if;
  -- a check-out forgotten over 12 hours ago: it stays for an admin to close, and this day's work starts
  if o.id is not null then update part_timer_clock set left_open = true where id = o.id; end if;
  -- an hour already counted is not counted twice: counting starts where the last counted hour ends
  select max(c.count_from + make_interval(mins => (c.hours * 60)::int)) into v_cov
    from part_timer_clock c
   where c.part_timer_id = p.user_id and c.voided_at is null and c.out_at is not null and c.hours > 0
     and c.count_from + make_interval(mins => (c.hours * 60)::int) > v_now;
  v_from := greatest(v_now, coalesce(v_cov, v_now));
  insert into part_timer_clock (part_timer_id, category, place_id, place_name, in_at, count_from, in_dist, in_acc)
  values (p.user_id, p.category, pl.id, pl.name, v_now, v_from, round(v_d)::int,
          case when p_acc is null then null else least(greatest(round(p_acc), 0), 100000)::int end)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'in', v_now, 'from', v_from, 'place', pl.name);
end $$;
revoke all on function public.staff_clock_in(double precision, double precision, double precision) from public, anon;
grant execute on function public.staff_clock_in(double precision, double precision, double precision) to authenticated;

create or replace function public.staff_clock_out(p_lat double precision, p_lng double precision, p_acc double precision default null)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare o part_timer_clock%rowtype; pl part_timer_places%rowtype; v_d double precision;
begin
  if auth.uid() is null or not exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  select * into o from part_timer_clock
   where part_timer_id = auth.uid() and out_at is null and voided_at is null and not left_open for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  if o.in_at <= now() - interval '12 hours' then return jsonb_build_object('ok', false, 'error', 'stale', 'in', o.in_at); end if;
  select * into pl from part_timer_places where id = o.place_id;
  -- a place whose point an admin took away since the check-in cannot be checked: the check-out goes through
  if found and pl.lat is not null and pl.lng is not null then
    if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
      return jsonb_build_object('ok', false, 'error', 'location');
    end if;
    v_d := _pt_clock_dist(pl.lat, pl.lng, p_lat, p_lng);
    if v_d - least(greatest(coalesce(p_acc, 0), 0), 50) > pl.radius_m then
      return jsonb_build_object('ok', false, 'error', 'far', 'd', round(v_d), 'r', pl.radius_m, 'place', pl.name);
    end if;
  end if;
  return _pt_clock_close(o.id, date_trunc('minute', now()), 'self', round(v_d)::int,
                         case when p_acc is null then null else least(greatest(round(p_acc), 0), 100000)::int end);
end $$;
revoke all on function public.staff_clock_out(double precision, double precision, double precision) from public, anon;
grant execute on function public.staff_clock_out(double precision, double precision, double precision) to authenticated;

-- ── 6. a mistaken tap, taken back in its first 10 minutes ────────────────────────────────────
create or replace function public.staff_clock_undo()
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare o part_timer_clock%rowtype;
begin
  if auth.uid() is null or not exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  select * into o from part_timer_clock
   where part_timer_id = auth.uid() and out_at is null and voided_at is null and not left_open for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  if o.in_at <= now() - interval '10 minutes' then return jsonb_build_object('ok', false, 'error', 'late'); end if;
  update part_timer_clock set voided_at = now(), voided_by = auth.uid() where id = o.id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.staff_clock_undo() from public, anon;
grant execute on function public.staff_clock_undo() to authenticated;

-- ── 7. the admins' three ─────────────────────────────────────────────────────────────────────
create or replace function public.staff_clock_close(p_id bigint, p_out timestamptz)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare c part_timer_clock%rowtype; v_out timestamptz := date_trunc('minute', p_out);
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  select * into c from part_timer_clock where id = p_id for update;
  if not found or c.out_at is not null or c.voided_at is not null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  if v_out is null or v_out < c.in_at or v_out > now() + interval '1 minute' or v_out > c.in_at + interval '24 hours' then
    raise exception 'BAD_TIME' using errcode = '22023';
  end if;
  return _pt_clock_close(c.id, v_out, 'admin', null, null);
end $$;
revoke all on function public.staff_clock_close(bigint, timestamptz) from public, anon;
grant execute on function public.staff_clock_close(bigint, timestamptz) to authenticated;

create or replace function public.staff_clock_void(p_id bigint)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  update part_timer_clock set voided_at = now(), voided_by = auth.uid()
   where id = p_id and out_at is null and voided_at is null;
  return jsonb_build_object('ok', found);
end $$;
revoke all on function public.staff_clock_void(bigint) from public, anon;
grant execute on function public.staff_clock_void(bigint) to authenticated;

create or replace function public.staff_clock_settle(p_id bigint)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare c part_timer_clock%rowtype; v_vh bigint;
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  select * into c from part_timer_clock where id = p_id for update;
  if not found or c.out_at is null or c.voided_at is not null or c.category <> 'volunteer' or c.vh_id is not null
     or coalesce(c.hours, 0) <= 0 then
    return jsonb_build_object('ok', false, 'error', 'none');
  end if;
  v_vh := _pt_clock_vol(c.id);
  if v_vh is null then return jsonb_build_object('ok', false, 'error', 'not_linked'); end if;
  update part_timer_clock set vh_id = v_vh where id = c.id;
  return jsonb_build_object('ok', true, 'h', c.hours);
end $$;
revoke all on function public.staff_clock_settle(bigint) from public, anon;
grant execute on function public.staff_clock_settle(bigint) to authenticated;

-- ── 8. the allow-lists of the restricted accounts ────────────────────────────────────────────
do $pm$
declare d text; f text;
  a constant text := $a$'staff_market_mode',$a$;
  b constant text := $b$'staff_market_mode', 'staff_clock_me', 'staff_clock_in', 'staff_clock_out', 'staff_clock_undo',$b$;
begin
  foreach f in array array['public._pii_min_rpcs()', 'public._bikecrew_rpcs()'] loop
    if to_regprocedure(f) is null then continue; end if; -- a database before the Bike crew role has no second list
    d := pg_get_functiondef(f::regprocedure);
    if position('staff_clock_me' in d) = 0 then
      if position(a in d) = 0 then raise exception 'pt_self_checkin: % has no staff_market_mode anchor; nothing changed', f; end if;
      execute replace(d, a, b);
    end if;
  end loop;
end $pm$;

-- ── Checks ───────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['public.staff_clock_me()', 'public.staff_clock_in(double precision,double precision,double precision)',
    'public.staff_clock_out(double precision,double precision,double precision)', 'public.staff_clock_undo()',
    'public.staff_clock_close(bigint,timestamptz)', 'public.staff_clock_void(bigint)', 'public.staff_clock_settle(bigint)',
    'public._pt_clock_close(bigint,timestamptz,text,integer,integer)', 'public._pt_clock_vol(bigint)',
    'public._pt_clock_session(timestamptz,timestamptz)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') then raise exception '% is executable by anon', f; end if;
  end loop;
  if has_function_privilege('authenticated', 'public._pt_clock_close(bigint,timestamptz,text,integer,integer)', 'execute')
     or has_function_privilege('authenticated', 'public._pt_clock_vol(bigint)', 'execute') then
    raise exception 'an inner function is executable by the app';
  end if;
  if has_table_privilege('anon', 'public.part_timer_clock', 'select')
     or has_table_privilege('authenticated', 'public.part_timer_clock', 'insert')
     or has_table_privilege('authenticated', 'public.part_timer_clock', 'update') then
    raise exception 'part_timer_clock is open to the wrong role';
  end if;
  if not ('staff_clock_in' = any(public._pii_min_rpcs())) then raise exception '_pii_min_rpcs lacks the check-in'; end if;
  if public._pt_clock_hours('2026-12-24 17:00+03', '2026-12-24 21:15+03') <> 5
     or public._pt_clock_hours('2026-12-24 17:00+03', '2026-12-24 21:00+03') <> 4
     or public._pt_clock_hours('2026-12-24 17:00+03', '2026-12-24 17:01+03') <> 1
     or public._pt_clock_hours('2026-12-24 17:00+03', '2026-12-24 17:00+03') <> 0 then
    raise exception 'the rounding is wrong';
  end if;
  if abs(public._pt_clock_dist(21.5433, 39.1728, 21.5433, 39.1738) - 103.4) > 2 then raise exception 'the distance is wrong'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261224230000', 'pt_self_checkin')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read-only):
-- select p.proname, p.prosecdef, has_function_privilege('anon', p.oid, 'execute') anon_exec,
--        has_function_privilege('authenticated', p.oid, 'execute') app_exec
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and (p.proname like 'staff\_clock\_%' or p.proname like '\_pt\_clock\_%') order by 1;
-- select (select count(*) from public.part_timer_clock) stretches,
--        (select count(*) from public.part_timers where category = 'part_timer' and kind_id is not null) with_usual_work,
--        (select count(*) from public.part_timer_places where lat is not null) places_with_point,
--        'staff_clock_me' = any(public._pii_min_rpcs()) pii_min_ok,
--        (select name from supabase_migrations.schema_migrations where version = '20261224230000') ledger;

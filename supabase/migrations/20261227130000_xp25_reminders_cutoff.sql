-- ============================================================================
-- Two reminders, and a waitlist that fills itself until a cut-off. The user's picks of 2026-12-01 ("two reminders
-- (evening before, two hours before), each with one Can't come tap"; "the waitlist fills itself until 3 h before the
-- start; after that an offer to confirm; nothing sent 22:00-07:00; never a position"), picked again on 2026-12-25: it goes
-- live with this file, switched ON (cut-off 180 minutes; 0 in Settings > Business switches the cut-off off).
-- For PROD and STAGING. The database half only.
--
-- THIS IS THE FILE WRITTEN ON 1 DECEMBER as 20261202100000_two_reminders_waitlist_cutoff.sql and never applied, under a
-- new number, checked again on copies of both databases. Its bodies keep "(20261202100000)" in their comments, because
-- the md5s below are the guards of those very texts. Three things are new against that file, all of 2026-12-25:
--   a. ON THE NIGHT THE DESK HAS THE RIDE. From ten minutes before the time to turn up, in Automatic with a cut-off, the
--      waitlist neither seats nor offers by itself (_wl_plan answers 'staff'). The rule of 2026-12-22: walk-ins at the
--      desk come first, and staff give the places by hand. Without this a no-show marked at the desk, or a rider's cancel
--      after the bikes are out, would have put the seat on offer for half an hour, and staff_give_spot would have refused
--      it to the rider standing there (NO_PLACE). With the cut-off at 0 the night stays as it was before this file.
--   b. A ride that starts before 10:00 keeps only the evening reminder: no second one.
--   c. staff_wl_freed is on the list of the first-names desk (_pii_min_rpcs), beside staff_give_spot: that desk marks
--      no-shows and cancels like any other.
--
-- What changes for a rider
--  1. A second reminder, two hours before the time to turn up (push_outbox tag 'rem-2h-<booking id>', words 'remind2' /
--     'remind2:nc', link /my-bookings?tk=<booking id>, the evening reminder's own). One per account and session; only
--     for places that are held and approved, on a session that is not called off; not for a booking made, or a place
--     given off the waitlist, inside those two hours. Sent in the half hour after its moment by the job that sends the
--     evening reminder (mm-hub-push, every 10 minutes). When its moment falls in the quiet hours it goes out when they
--     end, if at least half an hour is then left before the time to turn up; otherwise it is not sent (the evening
--     reminder was the last one). Never for a ride that starts before 10:00 (b above).
--  2. The waitlist, when Settings > Business > The waitlist is on Automatic ('auto', the default): a freed place still
--     goes to the next waiting rider at once while that rider can be told more than the cut-off (wl_cutoff_min, 180
--     minutes) before the time to turn up. Inside the cut-off the place is OFFERED instead, exactly as the 'claim'
--     setting offers it (waitlist_offers, the rider's claim page, wl_claim_min minutes to answer, a lapsed or declined
--     offer passes the place on). From ten minutes before the time to turn up nothing moves by itself (a above).
--     'staff' and 'claim' behave as before, with the quiet hours below. Rides that staff approve are untouched: staff
--     decide.
--  3. Quiet hours (quiet_from_h 22 to quiet_to_h 7, Riyadh): the waitlist and the reminders write nothing to a rider in
--     those hours.
--       - A rider seated in those hours (the waitlist's own doing, or staff's) is told when they end ('wlin').
--       - No offer is made in those hours, in Automatic or in claim mode: the ride is noted and looked at again when
--         they end, so the offer goes out then and its time to answer starts then. If the ride is over by then nothing
--         is offered and the place stays free for the desk.
--       - "More than the cut-off before the time to turn up" is counted from the moment the rider can be told: in the
--         quiet hours that is when they end. So a place that frees at 23:00 for a ride at 19:00 the next day is given at
--         once (the rider reads it at 07:00); one that frees at 05:00 for a ride at 09:00 is offered at 07:00; one that
--         frees at 23:00 for a ride at 06:00 is given to nobody by the database: the desk has it (_wl_plan 'staff').
--       - The evening reminder goes from 21:00 until the quiet hours begin (it ran until midnight).
--       - An offer staff make by hand in those hours is theirs (they send the link themselves); its line in the rider's
--         Updates is written when the quiet hours end, if the offer still runs.
--  4. Nothing here says, stores or returns a rider's position in a waitlist.
--
-- Push notifications are switched off today (no VAPID key): every message is a row in push_outbox the gate marks
-- 'inapp', read in Account > Notifications > Updates. Nothing here depends on that: with push on, the same rows go out
-- as notifications, at the same moments.
--
-- "The time to turn up" is the app's own (_stcTm, "Still coming?"): the first time of bike_slots._time (the gathering,
-- or the start); on a kind with a bike collection time (a circuit night, a Petromin night, a test ride) that collection
-- time: bike_slots._collect, else the start less Settings > Business collect_before_min (45). _sess_turn_up(session).
--
-- Settings (staff_options 'biz', beside wl_offer_mode and wl_claim_min; written by staff_set_biz as any key):
--   wl_cutoff_min  whole minutes 0..1440, default 180. 0 = no cut-off (Automatic seats at any time, as before).
--   quiet_from_h   whole hour 0..23, default 22.    quiet_to_h  whole hour 0..23, default 7.   Equal = no quiet hours.
--
-- New: table wl_quiet_hold (what waits for the quiet hours to end; no client reads or writes it); functions
--   _biz_int_in, _wl_cutoff_min, _quiet_now, _quiet_end, _remind_eve_now, _ts_safe, _sess_turn_up, _wl_plan, _wl_hold,
--   _quiet_release, _remind2_tick (none callable by a client) and staff_wl_freed(session, seat) for the desk.
-- Replaced, each from its live text (read on 2026-12-25 in both databases; the md5s in the first block) with only the
-- lines marked (20261202100000) changed:
--   _promote_next_waitlist  20261110235000_bh10_live_a + the line 20261111180600_type_caps put in
--   _wl_offer_tick          20261111235000_bh11_live_a
--   _updates_wl_in          20261119000100_bh18_db1
--   _updates_wl_offer       20261114080300_updates_list
--   _hub_push_tick          20261119000700_bh18_r2b
-- Patched on its live text (one line becomes five; the header and everything else stay as the database holds them):
--   _wl_offer_fill          20261111235000_bh11_live_a + 20261111180600's line + 20261119000100's line, and, where
--                           20261201155000_bike_service_bookings is applied, its _out_eff line. That file rewrites this
--                           function on its live text, so the database holds one of two texts; both are accepted, and
--                           restating the function whole here would undo or presume that file.
-- _pii_min_rpcs is patched on its live text too (one name beside staff_offer_spot).
-- The first block stops the file, changing nothing, if any of the six holds a text other than the one this file was
-- written from (md5 of the body), or already this file's (a re-run). CREATE OR REPLACE keeps the owner and the grants;
-- SECURITY DEFINER and the search_path are restated; the last block raises if any of them changed.
-- 20261227140000_xp25_waitlist.sql comes after this one and changes some of the same functions: a run of this file after
-- that one is stopped by the first block, and changes nothing.
-- No new pg_cron job: mm-wl-offers (every 5 minutes) carries what waits for the quiet hours, mm-hub-push (every 10)
-- the second reminder. queue_entries.reminded_kind keeps its three values: a second reminder that goes out as a push
-- marks the booking '2h', which the staff reminder sheet already reads as "the two-hour reminder went".
--
-- Quickest way back without a rollback: Settings > Business > The waitlist, cut-off 0 (seats at any time again) and the
-- quiet hours from and to the same hour (none).
-- Rollback: supabase/rollbacks/20261227130000_xp25_reminders_cutoff.sql (the five functions back to the texts above,
--   _wl_offer_fill's five lines back to its one, the new functions, the table and the words dropped, the ledger row
--   deleted). Rows already written to push_outbox stay. Undo 20261227140000 first where it is applied.
-- Idempotent (a second run changes nothing). Run supabase/checks/security-attributes.sql after.
-- Check (read only): supabase/checks/xp25-reminders-cutoff.sql
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- What this file builds on, and the six functions as it expects to find them. Nothing is changed before this passes.
do $pre$
declare f record; m text; x text;
begin
  foreach x in array array['public.sessions', 'public.queue_entries', 'public.staff_options', 'public.waitlist_offers',
                           'public.push_outbox', 'public.push_words'] loop
    if to_regclass(x) is null then raise exception 'this needs %', x; end if;
  end loop;
  foreach x in array array['public._wl_mode()', 'public._wl_claim_min()', 'public._session_window(public.sessions)',
                           'public._updates_key(text,text)', 'public._push_text(text,text,text[])',
                           'public._push_sess_name(text,text,text)', 'public._ksa_today()', 'public._staff_mod(text,boolean)',
                           'public._out_bikes_room(text,text,text,boolean)', 'public._addon_map(text)'] loop
    if to_regprocedure(x) is null then raise exception 'this needs %', x; end if;
  end loop;
  if (select count(*) from public.push_words where key in ('remind', 'remind:nc')
        and lang in ('en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms')) <> 22 then
    raise exception 'the evening reminder''s words (remind, remind:nc) are not there in the eleven languages';
  end if;
  -- restated whole below: the text it was copied from, or already this file's
  for f in select * from (values
    ('public._promote_next_waitlist(text)', '98caaf4d1ab469f8d613b2a56c9961fe', '42770b743cf9164d17f8e6056dcc886e'),
    ('public._wl_offer_tick()', '129abded8ac35082bc13c85b5acf2f95', 'e58315267e4f5d7d3e083bfd3ebea990'),
    ('public._updates_wl_in()', 'd7b98ec2dac98245fbeb84d43959b8c3', '243d0581fdf57006f5200b630a4a4327'),
    ('public._updates_wl_offer()', 'f5964b71993002c56fcdcb2d008b3ee6', '15ce8b73a4834cf47c3cfbe3a67299a9'),
    ('public._hub_push_tick()', '59321b07b8090aec5efd0b523e13401e', 'cbfa09e8c121783fc713344b86f40051')
  ) v(fn, was, now_) loop
    select md5(p.prosrc) into m from pg_proc p where p.oid = to_regprocedure(f.fn);
    if m is distinct from f.was and m is distinct from f.now_ then
      raise exception '% is not the text this file was written from (md5 %): rebuild this file from the live definition', f.fn, m;
    end if;
  end loop;
  -- patched in place below: its text before or after 20261201155000_bike_service_bookings, or already this file's
  select md5(p.prosrc) into m from pg_proc p where p.oid = to_regprocedure('public._wl_offer_fill(text)');
  if m is null or m not in ('e81a4908f61fc2a10a4169fabde58d9f', '81ffdf765342b4cac766be9201b10c57',
                            '07ba345151945f1f79606e5a8b20adcc', 'bf9bf0e07c9b698eebe12a03d62075d8') then
    raise exception 'public._wl_offer_fill(text) is not the text this file was written from (md5 %): rebuild this file from the live definition', m;
  end if;
end $pre$;

-- The six as they stand (owner, rights, attributes), for the last block to compare.
create temp table _xp2_fn_before on commit drop as
select p.oid::regprocedure::text as sig, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg,
       has_function_privilege('anon', p.oid, 'execute') as anon_x,
       has_function_privilege('authenticated', p.oid, 'execute') as auth_x,
       has_function_privilege('service_role', p.oid, 'execute') as svc_x
  from pg_proc p
 where p.oid in ('public._promote_next_waitlist(text)'::regprocedure, 'public._wl_offer_fill(text)'::regprocedure,
                 'public._wl_offer_tick()'::regprocedure, 'public._updates_wl_in()'::regprocedure,
                 'public._updates_wl_offer()'::regprocedure, 'public._hub_push_tick()'::regprocedure);

-- ── 1. The settings ─────────────────────────────────────────────────────────────────────────────────────────────────
-- A whole number from Settings > Business held to its own range, else the default: _biz_int (20261009160000) with the
-- range given, so 0 can be a value (midnight, no cut-off).
create or replace function public._biz_int_in(p_key text, p_default int, p_lo int, p_hi int)
returns int
language sql stable security definer set search_path to 'public'
as $$
  select coalesce((
    select case when jsonb_typeof(o.items -> p_key) = 'number'
                then case when (o.items ->> p_key)::numeric = trunc((o.items ->> p_key)::numeric)
                           and (o.items ->> p_key)::numeric between p_lo and p_hi
                          then (o.items ->> p_key)::numeric::int end
           end
      from staff_options o where o.key = 'biz'), p_default)
$$;
revoke all on function public._biz_int_in(text, int, int, int) from public, anon, authenticated;

-- How long before the time to turn up the waitlist stops seating by itself (minutes; 0 = never stops).
create or replace function public._wl_cutoff_min()
returns int
language sql stable security definer set search_path to 'public'
as $$ select _biz_int_in('wl_cutoff_min', 180, 0, 1440) $$;
revoke all on function public._wl_cutoff_min() from public, anon, authenticated;

-- Is p_at inside the quiet hours (Riyadh; from quiet_from_h up to, not including, quiet_to_h; equal = none)?
create or replace function public._quiet_now(p_at timestamptz default now())
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select case when x.f = x.t then false
              when x.f < x.t then x.h >= x.f and x.h < x.t
              else x.h >= x.f or x.h < x.t end
    from (select _biz_int_in('quiet_from_h', 22, 0, 23) as f, _biz_int_in('quiet_to_h', 7, 0, 23) as t,
                 extract(hour from (p_at at time zone 'Asia/Riyadh'))::int as h) x
$$;
revoke all on function public._quiet_now(timestamptz) from public, anon, authenticated;

-- The moment a rider can be told something that comes up at p_at: p_at itself, or the end of the quiet hours it is in.
create or replace function public._quiet_end(p_at timestamptz default now())
returns timestamptz
language plpgsql stable security definer set search_path to 'public'
as $$
declare l timestamp := p_at at time zone 'Asia/Riyadh'; e timestamp;
begin
  if not _quiet_now(p_at) then return p_at; end if;
  e := l::date + make_time(_biz_int_in('quiet_to_h', 7, 0, 23), 0, 0);
  if e <= l then e := e + interval '1 day'; end if;
  return e at time zone 'Asia/Riyadh';
end $$;
revoke all on function public._quiet_end(timestamptz) from public, anon, authenticated;

-- May the evening-before reminder go at p_at? From 21:00 Riyadh (an hour before the quiet hours where they begin at or
-- before 21:00 in the evening) and never inside them.
create or replace function public._remind_eve_now(p_at timestamptz default now())
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select not _quiet_now(p_at)
     and extract(hour from x.l)::int * 60 + extract(minute from x.l)::int
         >= case when x.f >= 12 then least(21 * 60, x.f * 60 - 60) else 21 * 60 end
    from (select (p_at at time zone 'Asia/Riyadh') as l, _biz_int_in('quiet_from_h', 22, 0, 23) as f) x
$$;
revoke all on function public._remind_eve_now(timestamptz) from public, anon, authenticated;

-- A stored time (queue_entries.registered_at is text) as a time, or null when it cannot be read.
create or replace function public._ts_safe(p text)
returns timestamptz
language plpgsql stable set search_path to 'public'
as $$
begin
  return p::timestamptz;
exception when others then
  return null;
end $$;
revoke all on function public._ts_safe(text) from public, anon, authenticated;

-- ── 2. The time to turn up ──────────────────────────────────────────────────────────────────────────────────────────
-- The app's _stcTm ("Still coming?") on the server: the first time of bike_slots._time (the gathering on a ride that
-- gathers, the start on a session with no bike), and on a kind with a bike collection time (a circuit night: anything
-- that is not a community session nor the National Day ride; a Petromin night; a test ride) that collection time:
-- bike_slots._collect, else the start less collect_before_min (45; 0..240), never before midnight of the date, as
-- sessionCollectTime has it. Null when the date or the time cannot be read: such a session has no time rule.
create or replace function public._sess_turn_up(s public.sessions)
returns timestamptz
language plpgsql stable security definer set search_path to 'public'
as $$
declare j jsonb; a text; c text; d date; t timestamp;
begin
  begin
    j := nullif(btrim(s.bike_slots::text), '')::jsonb;
    d := left(s.session_date::text, 10)::date;
  exception when others then
    return null;
  end;
  if j is null or d is null or jsonb_typeof(j) <> 'object' then return null; end if;
  a := btrim(split_part(coalesce(j ->> '_time', ''), '-', 1));
  if a !~ '^\d{1,2}:\d{2}$' then return null; end if;
  begin
    t := d + a::time;
  exception when others then
    return null;
  end;
  if (coalesce(s.event_kind, '') <> 'community' and coalesce(s.ride_kind, '') <> 'snd96')
     or (coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, '') in ('petromin', 'testride')) then
    c := btrim(coalesce(j ->> '_collect', ''));
    if c ~ '^\d{1,2}:\d{2}$' then
      begin
        t := d + c::time;
      exception when others then
        t := greatest(t - make_interval(mins => _biz_int_in('collect_before_min', 45, 0, 240)), d::timestamp);
      end;
    else
      t := greatest(t - make_interval(mins => _biz_int_in('collect_before_min', 45, 0, 240)), d::timestamp);
    end if;
  end if;
  return t at time zone 'Asia/Riyadh';
end $$;
revoke all on function public._sess_turn_up(public.sessions) from public, anon, authenticated;

-- ── 3. What waits for the quiet hours to end ────────────────────────────────────────────────────────────────────────
-- kind 'session': a ride whose freed place was not offered because of the hour (ref = the session);
-- kind 'seated':  a booking given a place in those hours, whose rider is told when they end (ref = the booking).
-- Written and emptied by the functions below only (row level security on, no policy, no grant).
create table if not exists public.wl_quiet_hold (
  kind    text not null check (kind in ('session', 'seated')),
  ref     text not null check (char_length(ref) between 1 and 200),
  held_at timestamptz not null default now(),
  primary key (kind, ref)
);
alter table public.wl_quiet_hold enable row level security;
revoke all on public.wl_quiet_hold from public, anon, authenticated;
comment on table public.wl_quiet_hold is
  'What the waitlist holds back during the quiet hours (22:00-07:00 Riyadh): a ride to look at again, a seated rider to tell. Emptied by _quiet_release when they end (20261227130000).';

-- ── 4. What a freed place on a ride becomes, now ────────────────────────────────────────────────────────────────────
-- 'staff'  nothing moves by itself: the setting is Staff choose, or staff approve this ride, or there is no such ride; or
--          (Automatic with a cut-off) the time to turn up is less than ten minutes away or past: the desk has the ride,
--          walk-ins come first and staff give the places by hand (the rule of 2026-12-22).
-- 'seat'   the next waiting rider is seated at once (Automatic, and the rider can be told more than the cut-off before
--          the time to turn up; or the cut-off is 0; or the session's time cannot be read).
-- 'offer'  the place is offered with a time to answer (claim mode; or Automatic inside the cut-off).
-- 'wait'   an offer is due but these are the quiet hours: the ride is looked at again when they end.
-- p_now is the moment asked about (now, but for a check of the rule at a given hour).
create or replace function public._wl_plan(p_session_id text, p_now timestamptz default now())
returns text
language plpgsql stable security definer set search_path to 'public'
as $$
declare s sessions%rowtype; m text; cut int; go timestamptz; tell timestamptz; q boolean;
begin
  select * into s from sessions where id = p_session_id;
  if not found or coalesce(s.needs_approval, false) then return 'staff'; end if;
  m := _wl_mode();
  if m = 'staff' then return 'staff'; end if;
  q := _quiet_now(p_now);
  if m = 'claim' then return case when q then 'wait' else 'offer' end; end if;
  cut := _wl_cutoff_min();
  if cut = 0 then return 'seat'; end if;
  go := _sess_turn_up(s);
  if go is null then return 'seat'; end if;
  -- counted from the moment the rider can be told: now, or the end of the quiet hours
  tell := _quiet_end(p_now);
  if go - tell > make_interval(mins => cut) then return 'seat'; end if;
  -- too late for an offer to be answered before the time to turn up: the desk has the ride
  if go - tell < interval '10 minutes' then return 'staff'; end if;
  return case when q then 'wait' else 'offer' end;
end $$;
revoke all on function public._wl_plan(text, timestamptz) from public, anon, authenticated;

create or replace function public._wl_hold(p_session_id text)
returns void
language plpgsql volatile security definer set search_path to 'public'
as $$
begin
  begin
    insert into wl_quiet_hold (kind, ref) values ('session', p_session_id) on conflict (kind, ref) do nothing;
  exception when others then
    null; -- a cancel is never refused for a note
  end;
end $$;
revoke all on function public._wl_hold(text) from public, anon, authenticated;

-- ── 5. The promotion follows the plan ───────────────────────────────────────────────────────────────────────────────
-- _promote_next_waitlist from 20261110235000_bh10_live_a.sql with 20261111180600_type_caps.sql's line; only the block
-- that reads the setting changed.
CREATE OR REPLACE FUNCTION public._promote_next_waitlist(p_session_id text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare _s sessions%rowtype; _row queue_entries%rowtype; _n int; _own boolean; _held int; _a jsonb; k text; _mem int := 0;
begin
  select * into _s from sessions where id = p_session_id;
  if not found or coalesce(_s.needs_approval,false) then return null; end if;   -- staff pick riders on an approval ride
  perform pg_advisory_xact_lock(hashtext('promote:'||p_session_id));
  /* Settings > Business wl_offer_mode (20261009225000): staff choose, or the rider claims an offer. Since 20261202100000
     the setting is read through _wl_plan: in Automatic the next rider is seated at once only while they can be told
     more than the cut-off (wl_cutoff_min, 180) before the time to turn up; inside it the place is offered, as in claim
     mode; during the quiet hours no offer is made and the ride is looked at again when they end (_wl_offer_fill) */
  if _wl_plan(p_session_id) <> 'seat' then
    if _wl_plan(p_session_id) in ('offer', 'wait') then perform _wl_offer_fill(p_session_id); end if;
    return null;
  end if;
  _own := coalesce(_s.event_kind,'') = 'community' and coalesce(_s.ride_kind,'') = 'petromin';
  select count(*) into _held from queue_entries q
   where q.session_id = p_session_id
     and coalesce(q.status,'') not in ('cancelled','removed','noshow','waitlist')
     and (_own or coalesce(q.type_preference,'') <> 'Own');
  if _held >= coalesce(_s.capacity, 12) then return null; end if;
  -- The members limit, counted as _community_booking_gate counts it: a member's booking moves up
  -- only while the members are under it (bug hunt 2026-10-28).
  if _s.member_cap is not null then
    select count(*) into _mem from queue_entries q
     where q.session_id = p_session_id and q.partner is null
       and coalesce(q.status,'') not in ('cancelled','removed','noshow','waitlist');
  end if;
  select * into _row from queue_entries
   where session_id = p_session_id and status = 'waitlist'
     and (_own or coalesce(type_preference,'') <> 'Own')
     and not (_s.member_cap is not null and _mem >= _s.member_cap
              and partner is null and coalesce(type_preference,'') <> 'Own')
     /* bikes out of service take their places off, the rider's own bike type's too, as _out_bikes_guard
        counts them for a new booking (bug hunt 2026-11-10, 20261110235000) */
     /* ... and the type's own places, with no bike out too (each type capped on its own, 20261111180600) */
     and _out_bikes_room(p_session_id, type_preference, id, true)
   order by coalesce(waitlist_num, 2147483647), registered_at
   limit 1;
  if not found then return null; end if;
  perform set_config('mm.promoting','1',true);
  update queue_entries set status='waiting' where id = _row.id and status='waitlist';
  get diagnostics _n = row_count;
  perform set_config('mm.promoting','',true);
  if _n = 0 then return null; end if;   -- another device got there first
  begin
    _a := _addon_map(_row.addons);
    for k in select jsonb_object_keys(_a) loop
      update inventory i
         set qty = i.qty - greatest((_a->>k)::int - coalesce((coalesce(_row.addons_held, '{}'::jsonb)->>k)::int, 0), 0)
       where i.id = k;
    end loop;
    update queue_entries set addons_held = _a where id = _row.id;
  exception when others then null;
  end;
  return _row.id;
end $function$;
revoke all on function public._promote_next_waitlist(text) from public, anon, authenticated;

-- _wl_offer_fill: patched on its live text (see the header), one line. pg_get_functiondef carries the header
-- (SECURITY DEFINER, search_path); CREATE OR REPLACE keeps the owner and the grants.
do $fill$
declare
  d text; m text;
  a text := $a$  if _wl_mode() <> 'claim' then return 0; end if;$a$;
  b text := $b$  /* The cut-off and the quiet hours (20261202100000): offers are made in claim mode and, in Automatic, once the rider can
     no longer be told more than the cut-off before the time to turn up (_wl_plan). During the quiet hours none is made:
     the ride is noted (wl_quiet_hold) and looked at again when they end (_quiet_release) */
  if _wl_plan(p_session_id) = 'wait' then perform _wl_hold(p_session_id); return 0; end if;
  if _wl_plan(p_session_id) <> 'offer' then return 0; end if;$b$;
begin
  select md5(p.prosrc) into m from pg_proc p where p.oid = 'public._wl_offer_fill(text)'::regprocedure;
  if m in ('07ba345151945f1f79606e5a8b20adcc', 'bf9bf0e07c9b698eebe12a03d62075d8') then return; end if; /* already patched: a re-run */
  select pg_get_functiondef('public._wl_offer_fill(text)'::regprocedure) into d;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then
    raise exception '_wl_offer_fill: the line that reads the setting was not found exactly once';
  end if;
  execute replace(d, a, b);
  select md5(p.prosrc) into m from pg_proc p where p.oid = 'public._wl_offer_fill(text)'::regprocedure;
  if m not in ('07ba345151945f1f79606e5a8b20adcc', 'bf9bf0e07c9b698eebe12a03d62075d8') then
    raise exception '_wl_offer_fill is not the text expected after its patch (md5 %)', m;
  end if;
end $fill$;

-- ── 6. The waitlist's two messages keep the quiet hours ─────────────────────────────────────────────────────────────
-- _updates_wl_in from 20261119000100_bh18_db1.sql; only the quiet-hours lines are new.
CREATE OR REPLACE FUNCTION public._updates_wl_in()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s sessions%rowtype; t record;
begin
  begin
    if new.customer_id is null then return null; end if;
    if exists (select 1 from waitlist_offers o
                where o.booking_id = new.id and o.status = 'claimed' and o.claimed_at > now() - interval '5 minutes') then
      return null;
    end if;
    select * into s from sessions where id = new.session_id;
    if not found or s.status = 'deleted' or s.session_date < to_char(_ksa_today(), 'YYYY-MM-DD') then return null; end if;
    /* the quiet hours (20261202100000): nothing is written now; the rider is told when they end (_quiet_release) */
    if _quiet_now() then
      insert into wl_quiet_hold (kind, ref) values ('seated', new.id) on conflict (kind, ref) do nothing;
      return null;
    end if;
    select * into t from _push_text(new.customer_id, 'wlin', array[_push_sess_name(new.customer_id, s.title, s.ride_kind)]);
    insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
    values (new.customer_id, left('booking-' || new.id, 64), left(t.title, 120), left(t.body, 300), '/my-bookings', 'rides',
            'wlin', array[coalesce(nullif(trim(s.title), ''), 'kind:' || coalesce(s.ride_kind, 'jcc'))])
    -- A booking given a place a second time (staff put it back on the waitlist) is new again: the row is written
    -- afresh, unread, with what the gate decided for it now (EXCLUDED carries the gate's sent_at / result / lang), and
    -- keeps its tag, so a phone still shows one notification for it (bug hunt 2026-11-18, sql04-2).
    on conflict (customer_id, tag) do update
       set title = excluded.title, body = excluded.body, url = excluded.url, cat = excluded.cat, lang = excluded.lang,
           key = excluded.key, args = excluded.args, sent_at = excluded.sent_at, result = excluded.result,
           created_at = now(), read_at = null;
  exception when others then
    null; -- a booking is never refused for a message
  end;
  return null;
end $function$;
revoke all on function public._updates_wl_in() from public, anon, authenticated;

-- _updates_wl_offer from 20261114080300_updates_list.sql; only the quiet-hours lines are new.
CREATE OR REPLACE FUNCTION public._updates_wl_offer()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare q queue_entries%rowtype; s sessions%rowtype; t record; v_min text;
begin
  begin
    if new.status is distinct from 'open' then return null; end if;
    /* the quiet hours (20261202100000): nothing is written now. The waitlist itself makes no offer in those hours; one staff
       make by hand then is said when they end if it still runs (_quiet_release) */
    if _quiet_now() then return null; end if;
    select * into q from queue_entries where id = new.booking_id;
    if not found or q.customer_id is null then return null; end if;
    select * into s from sessions where id = new.session_id;
    if not found then return null; end if;
    v_min := greatest(1, round(extract(epoch from (new.expires_at - coalesce(new.offered_at, now()))) / 60.0))::int::text;
    select * into t from _push_text(q.customer_id, 'wloffer', array[_push_sess_name(q.customer_id, s.title, s.ride_kind), v_min]);
    insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
    values (q.customer_id, left('offer-' || new.id, 64), left(t.title, 120), left(t.body, 300), '/?claim=' || new.token, 'rides',
            'wloffer', array[coalesce(nullif(trim(s.title), ''), 'kind:' || coalesce(s.ride_kind, 'jcc')), v_min])
    on conflict (customer_id, tag) do nothing;
  exception when others then
    null; -- an offer is never refused for a message
  end;
  return null;
end $function$;
revoke all on function public._updates_wl_offer() from public, anon, authenticated;

-- When the quiet hours are over (called by _wl_offer_tick, every 5 minutes; does nothing inside them):
--  1. each rider given a place in those hours is told ('wlin', the words and the row _updates_wl_in writes), if the
--     place is still theirs and the session is neither called off nor over;
--  2. each ride noted in those hours is given to _promote_next_waitlist, which seats, offers or leaves it as the
--     setting and the hour now say (a ride that is over gets nothing: the place stays the desk's);
--  3. an offer made by hand in those hours that still runs gets its line ('wloffer'), with the minutes it has left.
-- A note that cannot be worked stays for the next pass and is dropped after a day and a half.
create or replace function public._quiet_release()
returns int
language plpgsql volatile security definer set search_path to 'public'
as $$
declare h record; o record; q queue_entries%rowtype; s sessions%rowtype; t record; v_n int := 0; v_min text; v_over boolean;
begin
  if _quiet_now() then return 0; end if;
  delete from wl_quiet_hold where held_at < now() - interval '36 hours';

  for h in select w.ref from wl_quiet_hold w where w.kind = 'seated' order by w.held_at, w.ref loop
    begin
      select * into q from queue_entries where id = h.ref;
      if found and q.status = 'waiting' and q.customer_id is not null then
        select * into s from sessions where id = q.session_id;
        if found and s.status is distinct from 'deleted' and s.cancelled_at is null and s.ride_status is distinct from 'cancelled'
           and left(s.session_date::text, 10) >= to_char(_ksa_today(), 'YYYY-MM-DD') then
          begin v_over := (select w.ends_at from _session_window(s) w) <= now();
          exception when others then v_over := false; end;
          if not coalesce(v_over, false) then
            select * into t from _push_text(q.customer_id, 'wlin', array[_push_sess_name(q.customer_id, s.title, s.ride_kind)]);
            insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
            values (q.customer_id, left('booking-' || q.id, 64), left(t.title, 120), left(t.body, 300), '/my-bookings', 'rides',
                    'wlin', array[coalesce(nullif(trim(s.title), ''), 'kind:' || coalesce(s.ride_kind, 'jcc'))])
            on conflict (customer_id, tag) do update
               set title = excluded.title, body = excluded.body, url = excluded.url, cat = excluded.cat, lang = excluded.lang,
                   key = excluded.key, args = excluded.args, sent_at = excluded.sent_at, result = excluded.result,
                   created_at = now(), read_at = null;
            v_n := v_n + 1;
          end if;
        end if;
      end if;
      delete from wl_quiet_hold where kind = 'seated' and ref = h.ref;
    exception when others then
      null; -- stays for the next pass
    end;
  end loop;

  for h in select w.ref from wl_quiet_hold w where w.kind = 'session' order by w.held_at, w.ref loop
    begin
      delete from wl_quiet_hold where kind = 'session' and ref = h.ref;
      perform _promote_next_waitlist(h.ref);
    exception when others then
      null; -- stays for the next pass
    end;
  end loop;

  for o in select w.id, w.token, w.expires_at, q2.customer_id, s2.title, s2.ride_kind
             from waitlist_offers w
             join queue_entries q2 on q2.id = w.booking_id
             join sessions s2 on s2.id = w.session_id
            where w.status = 'open' and w.expires_at > now() + interval '1 minute'
              and q2.status = 'waitlist' and q2.customer_id is not null
              and not exists (select 1 from push_outbox p where p.customer_id = q2.customer_id and p.tag = left('offer-' || w.id, 64)) loop
    begin
      v_min := greatest(1, round(extract(epoch from (o.expires_at - now())) / 60.0))::int::text;
      select * into t from _push_text(o.customer_id, 'wloffer', array[_push_sess_name(o.customer_id, o.title, o.ride_kind), v_min]);
      insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
      values (o.customer_id, left('offer-' || o.id, 64), left(t.title, 120), left(t.body, 300), '/?claim=' || o.token, 'rides',
              'wloffer', array[coalesce(nullif(trim(o.title), ''), 'kind:' || coalesce(o.ride_kind, 'jcc')), v_min])
      on conflict (customer_id, tag) do nothing;
      if found then v_n := v_n + 1; end if;
    exception when others then
      null; -- an offer is never undone for a message
    end;
  end loop;
  return v_n;
end $$;
revoke all on function public._quiet_release() from public, anon, authenticated;

-- _wl_offer_tick from 20261111235000_bh11_live_a.sql; only the call at its end is new.
CREATE OR REPLACE FUNCTION public._wl_offer_tick()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare sid text; _n int := 0;
begin
  for sid in
    with x as (update waitlist_offers set status = 'expired'
                where status = 'open' and expires_at <= now() returning session_id)
    select distinct session_id from x
  loop
    -- one session whose offers cannot be made leaves the others' expiries and offers standing (bug hunt 2026-11-11)
    begin
      _n := _n + _wl_offer_fill(sid);
    exception when others then null;
    end;
  end loop;
  -- the quiet hours are over: what waited for them goes out (20261202100000); a failure there leaves the expiries above standing
  begin
    _n := _n + _quiet_release();
  exception when others then null;
  end;
  return _n;
end $function$;
revoke execute on function public._wl_offer_tick() from public, anon, authenticated;

-- ── 7. The second reminder ──────────────────────────────────────────────────────────────────────────────────────────
-- Its words: the evening reminder's own body in each language (as the database holds it now), under a title that says
-- today. 'remind2' for a ride, 'remind2:nc' for a session with no bike (never ride or bike: the owner, 2026-10-18).
insert into public.push_words (key, lang, title, body)
select v.key, v.lang, v.title, w.body
  from (values
    ('remind2', 'remind', 'en', 'Ride today'),            ('remind2:nc', 'remind:nc', 'en', 'Session today'),
    ('remind2', 'remind', 'ar', 'جولتك اليوم'),           ('remind2:nc', 'remind:nc', 'ar', 'جلستك اليوم'),
    ('remind2', 'remind', 'fr', 'Sortie aujourd''hui'),   ('remind2:nc', 'remind:nc', 'fr', 'Séance aujourd''hui'),
    ('remind2', 'remind', 'es', 'Salida hoy'),            ('remind2:nc', 'remind:nc', 'es', 'Sesión hoy'),
    ('remind2', 'remind', 'pt', 'Passeio hoje'),          ('remind2:nc', 'remind:nc', 'pt', 'Sessão hoje'),
    ('remind2', 'remind', 'ur', 'آج رائیڈ ہے'),            ('remind2:nc', 'remind:nc', 'ur', 'آج سیشن ہے'),
    ('remind2', 'remind', 'hi', 'आज राइड है'),             ('remind2:nc', 'remind:nc', 'hi', 'आज सत्र है'),
    ('remind2', 'remind', 'tl', 'May ride ngayong araw'), ('remind2:nc', 'remind:nc', 'tl', 'May session ngayong araw'),
    ('remind2', 'remind', 'ne', 'आज राइड छ'),              ('remind2:nc', 'remind:nc', 'ne', 'आज सत्र छ'),
    ('remind2', 'remind', 'bn', 'আজ রাইড'),               ('remind2:nc', 'remind:nc', 'bn', 'আজ সেশন'),
    ('remind2', 'remind', 'ms', 'Kayuhan hari ini'),      ('remind2:nc', 'remind:nc', 'ms', 'Sesi hari ini')
  ) v(key, src, lang, title)
  join public.push_words w on w.key = v.src and w.lang = v.lang
on conflict (key, lang) do update set title = excluded.title, body = excluded.body
  where push_words.title is distinct from excluded.title or push_words.body is distinct from excluded.body;

-- Two hours before the time to turn up (_sess_turn_up), to every account holding an approved place on a session that
-- is on: one per account and session (none while any of its places there has one), opening the account's first ticket
-- there. Its moment is two hours before, or the end of the quiet hours that moment fell in; it is sent in the half
-- hour after its moment and never later, and not at all when the quiet hours left less than half an hour before the
-- time to turn up. Not for a place booked, claimed or given inside those two hours. The time it names is the one the
-- evening reminder names (the first time of the session). Not for a ride that starts before 10:00: the evening reminder
-- is its only one. Called by _hub_push_tick (every 10 minutes). p_now is the moment it is run for (now, but for a check
-- of the rule at a given hour).
create or replace function public._remind2_tick(p_now timestamptz default now())
returns int
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_today date := (p_now at time zone 'Asia/Riyadh')::date; r record; t record; v_n int := 0;
  v_due timestamptz; v_from timestamptz; v_start timestamptz; v_sess text; v_at text; v_key text; v_sent timestamptz; v_hand boolean;
begin
  if _quiet_now(p_now) then return 0; end if;
  for r in select distinct on (q.customer_id, s.id)
                  q.id, q.customer_id, s.id as sid, s.title, s.ride_kind, g.go, s as sess
             from sessions s
             cross join lateral (select _sess_turn_up(s) as go) g
             join queue_entries q on q.session_id = s.id
            where left(s.session_date::text, 10) in (to_char(v_today, 'YYYY-MM-DD'), to_char(v_today + 1, 'YYYY-MM-DD'))
              and s.status <> 'deleted' and s.cancelled_at is null
              and s.ride_status is distinct from 'cancelled' and not coalesce(s.draft, false)
              and g.go is not null and g.go > p_now and g.go <= p_now + interval '2 hours'
              and q.status = 'waiting' and q.customer_id is not null
              and coalesce(q.approval, 'approved') = 'approved'
              -- booked, claimed or given inside the two hours: no reminder for that place
              and coalesce(_ts_safe(q.registered_at::text), '-infinity'::timestamptz) <= g.go - interval '2 hours'
              and not exists (select 1 from waitlist_offers wo
                               where wo.booking_id = q.id and wo.status = 'claimed' and wo.claimed_at > g.go - interval '2 hours')
              and not exists (select 1 from push_outbox o
                               where o.customer_id = q.customer_id and o.tag = left('booking-' || q.id, 64)
                                 and o.created_at > g.go - interval '2 hours')
              and not exists (select 1 from wl_quiet_hold h where h.kind = 'seated' and h.ref = q.id)
              and not exists (select 1 from queue_entries q2
                                join push_outbox o on o.customer_id = q2.customer_id and o.tag = 'rem-2h-' || q2.id
                               where q2.session_id = q.session_id and q2.customer_id = q.customer_id)
            order by q.customer_id, s.id, _ts_safe(q.registered_at::text) nulls last, q.id loop
    begin
      v_due := r.go - interval '2 hours';
      v_from := _quiet_end(v_due);
      continue when p_now < v_from or p_now >= v_from + interval '30 minutes';
      continue when v_from > v_due and r.go - v_from < interval '30 minutes';
      begin
        select w.starts_at into v_start from _session_window(r.sess) w;
      exception when others then
        v_start := r.go;
      end;
      continue when extract(hour from coalesce(v_start, r.go) at time zone 'Asia/Riyadh') < 10;
      v_sess := coalesce(nullif(trim(r.title), ''), 'kind:' || coalesce(r.ride_kind, 'jcc'));
      v_at := to_char(coalesce(v_start, r.go) at time zone 'Asia/Riyadh', 'HH24:MI');
      v_key := _updates_key('remind2', r.sid); -- a session with no bike is not a ride
      if v_key = 'remind2_s' then v_key := 'remind2:nc'; end if;
      select * into t from _push_text(r.customer_id, v_key, array[_push_sess_name(r.customer_id, r.title, r.ride_kind), v_at]);
      -- staff already sent this account the two-hour reminder by hand: its row is for the list only
      v_hand := exists (select 1 from queue_entries x
                         where x.session_id = r.sid and x.customer_id = r.customer_id and x.status = 'waiting'
                           and x.reminded_kind = '2h');
      insert into push_outbox (customer_id, tag, title, body, url, cat, key, args, sent_at, result)
      values (r.customer_id, 'rem-2h-' || r.id, left(t.title, 120), left(t.body, 300), '/my-bookings?tk=' || r.id, 'rides', v_key,
              array[v_sess, v_at], case when v_hand then now() end, case when v_hand then 'inapp' end)
      on conflict (customer_id, tag) do nothing
      returning sent_at into v_sent;
      if found then
        -- going out as a push (the gate left it waiting): staff skip that rider on the two-hour sheet
        if v_sent is null then
          begin
            update queue_entries set reminded_at = now(), reminded_kind = '2h'
             where session_id = r.sid and customer_id = r.customer_id and status = 'waiting'
               and coalesce(approval, 'approved') = 'approved' and reminded_kind is distinct from '2h';
          exception when others then
            null; -- a mark the table refuses never undoes the row
          end;
        end if;
        v_n := v_n + 1;
      end if;
    exception when others then
      null; -- one booking's reminder never stops the others'
    end;
  end loop;
  return v_n;
end $$;
revoke all on function public._remind2_tick(timestamptz) from public, anon, authenticated;

-- _hub_push_tick from 20261119000700_bh18_r2b.sql; the evening reminder's hour test and the call at its end are new.
CREATE OR REPLACE FUNCTION public._hub_push_tick()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_ksa timestamp := now() at time zone 'Asia/Riyadh'; v_today date := (now() at time zone 'Asia/Riyadh')::date;
  v_month date := date_trunc('month', (now() at time zone 'Asia/Riyadh'))::date; v_n int := 0; r record; t record;
  v_sess text; v_at text; v_sent timestamptz; v_key text;
begin
  -- the evening before, from 21:00: every live booking on tomorrow's sessions, with push or without. Never in the quiet
  -- hours (20261202100000): the reminder goes from 21:00 until they begin (_remind_eve_now)
  if _remind_eve_now() then
    -- One reminder per account and session (bug hunt 2026-11-18, sql01-4): an account holding several places there (a
    -- friend on a group ride, a party on the Farm House night) got one per place, all alike. It opens the account's
    -- first ticket there, and none is written while any of its places there already has one.
    for r in select distinct on (q.customer_id, s.id)
                    q.id, q.customer_id, q.reminded_at, s.id as sid, s.title, s.ride_kind, w.starts_at
               from queue_entries q join sessions s on s.id = q.session_id
               cross join lateral _session_window(s) w
              where s.session_date = to_char(v_today + 1, 'YYYY-MM-DD') and s.status <> 'deleted' and s.cancelled_at is null
                and s.ride_status is distinct from 'cancelled' and not coalesce(s.draft, false)
                and q.status = 'waiting' and q.customer_id is not null
                and coalesce(q.approval, 'approved') = 'approved'
                and not exists (select 1 from queue_entries q2
                                  join push_outbox o on o.customer_id = q2.customer_id and o.tag = 'rem-' || q2.id
                                 where q2.session_id = q.session_id and q2.customer_id = q.customer_id)
              order by q.customer_id, s.id, q.registered_at nulls last, q.id loop
      v_sess := coalesce(nullif(trim(r.title), ''), 'kind:' || coalesce(r.ride_kind, 'jcc'));
      v_at := to_char(r.starts_at at time zone 'Asia/Riyadh', 'HH24:MI');
      v_key := _updates_key('remind', r.sid); -- a session with no bike is not a ride
      -- its reminder has the words 20261114080200_still_coming wrote, with the sentence about cancelling
      if v_key = 'remind_s' then v_key := 'remind:nc'; end if;
      select * into t from _push_text(r.customer_id, v_key, array[_push_sess_name(r.customer_id, r.title, r.ride_kind), v_at]);
      -- staff already reminded this booking by hand: its row is for the list only
      insert into push_outbox (customer_id, tag, title, body, url, cat, key, args, sent_at, result)
      values (r.customer_id, 'rem-' || r.id, left(t.title, 120), left(t.body, 300), '/my-bookings?tk=' || r.id, 'rides', v_key, array[v_sess, v_at],
              case when r.reminded_at is not null then now() end, case when r.reminded_at is not null then 'inapp' end)
      on conflict (customer_id, tag) do nothing
      returning sent_at into v_sent;
      if found then
        -- going out as a push (the gate left it waiting): staff skip that rider
        if v_sent is null then
          begin
            -- every place the account holds there: staff skip them all
            update queue_entries set reminded_at = now(), reminded_kind = 'push'
             where session_id = r.sid and customer_id = r.customer_id and status = 'waiting'
               and coalesce(approval, 'approved') = 'approved' and reminded_at is null;
          exception when others then
            null; -- a mark the table refuses never undoes the run's rows
          end;
        end if;
        v_n := v_n + 1;
      end if;
    end loop;
  end if;

  -- the 1st, from 10:00 to 21:59: the month's challenge is ready, to every active member
  if extract(day from v_ksa) = 1 and extract(hour from v_ksa) between 10 and 21 then
    for r in select h.customer_id from hub_levels h
              where h.month = v_month and _member_active(h.customer_id)
                and not exists (select 1 from push_outbox o
                                 where o.customer_id = h.customer_id and o.tag = 'hub-ch-' || to_char(v_month, 'YYYYMM')) loop
      select * into t from _push_text(r.customer_id, 'challenge', '{}');
      insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
      values (r.customer_id, 'hub-ch-' || to_char(v_month, 'YYYYMM'), left(t.title, 120), left(t.body, 300), '/members?src=push', 'community',
              'challenge', '{}')
      on conflict (customer_id, tag) do nothing;
      if found then v_n := v_n + 1; end if;
    end loop;
  end if;

  -- the Saturday recap, written in the last 12 hours, to the members who rode it (08:00 to 21:59); its words carry no
  -- head count (members never see the club's numbers: bug hunt 2026-11-18, sql01-2) (20261119000700)
  if extract(hour from v_ksa) between 8 and 21 then
    for r in select distinct p.id as pid, p.riders, q.customer_id
               from hub_posts p join queue_entries q on q.session_id = p.session_id and q.status = 'done'
              where p.auto and not p.hidden and p.created_at > now() - interval '12 hours' and coalesce(p.riders, 0) >= 10
                and q.customer_id is not null and _member_active(q.customer_id)
                and not exists (select 1 from push_outbox o where o.customer_id = q.customer_id and o.tag = 'hub-rc-' || p.id) loop
      select * into t from _push_text(r.customer_id, 'recap', '{}');
      insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
      values (r.customer_id, 'hub-rc-' || r.pid, left(t.title, 120), left(t.body, 300), '/members?src=push', 'community',
              'recap', '{}')
      on conflict (customer_id, tag) do nothing;
      if found then v_n := v_n + 1; end if;
    end loop;
  end if;

  -- two hours before the time to turn up (20261202100000); a failure there never undoes the rows above
  begin
    v_n := v_n + _remind2_tick();
  exception when others then null;
  end;
  return v_n;
end $function$;
revoke all on function public._hub_push_tick() from public, anon, authenticated;

-- ── 8. The desk's door ──────────────────────────────────────────────────────────────────────────────────────────────
-- A place has freed at the desk (a staff cancel, a no-show): what the setting and the hour say happens to it.
-- Answers {ok, plan, seated, offers, offer_ids, until}: plan as _wl_plan gives it. With plan 'offer' the offers were made
-- (offers = how many, to the next riders in line; offer_ids = which, so an undo at the desk can take one back); with 'wait' the ride was noted and is looked at when the quiet hours end
-- (until = that moment); with 'staff' nothing was done. With plan 'seat' nothing is done unless p_seat is true (the
-- desk seats the next rider itself today, add-ons and all); with p_seat true the next rider was seated (seated = the
-- booking, or null when nobody could be; type, size and price then say what the booking holds).
create or replace function public.staff_wl_freed(p_session_id text, p_seat boolean default false)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_plan text; v_id text; v_before uuid[]; v_new uuid[];
begin
  if not coalesce((select public._staff_mod('queue', true)), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if not exists (select 1 from sessions where id = p_session_id) then raise exception 'NO_SESSION' using errcode = 'P0001'; end if;
  v_plan := _wl_plan(p_session_id);
  if v_plan = 'staff' or (v_plan = 'seat' and not coalesce(p_seat, false)) then
    return jsonb_build_object('ok', true, 'plan', v_plan, 'seated', null, 'offers', 0, 'offer_ids', '[]'::jsonb, 'until', null);
  end if;
  v_before := array(select o.id from waitlist_offers o where o.session_id = p_session_id and o.status = 'open');
  v_id := _promote_next_waitlist(p_session_id);
  v_new := array(select o.id from waitlist_offers o where o.session_id = p_session_id and o.status = 'open' and o.id <> all (v_before));
  return jsonb_build_object('ok', true, 'plan', v_plan, 'seated', v_id, 'offers', cardinality(v_new), 'offer_ids', to_jsonb(v_new),
                            'until', case when v_plan = 'wait' then _quiet_end() end)
         || coalesce((select jsonb_build_object('type', q.type_preference, 'size', q.size, 'price', q.price)
                        from queue_entries q where q.id = v_id), '{}'::jsonb);
end $$;
revoke all on function public.staff_wl_freed(text, boolean) from public, anon;
grant execute on function public.staff_wl_freed(text, boolean) to authenticated;

-- ... and the first-names desk's, whose calls are held to this list (_pii_min_rpcs), beside staff_offer_spot.
do $min$
declare d text; a text := $a$'staff_give_spot', 'staff_offer_spot',$a$; b text := $b$'staff_give_spot', 'staff_offer_spot', 'staff_wl_freed',$b$;
begin
  d := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
  if position($c$'staff_wl_freed'$c$ in d) > 0 then raise notice '_pii_min_rpcs already lists staff_wl_freed'; return; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then
    raise exception '_pii_min_rpcs: staff_give_spot, staff_offer_spot were not found side by side exactly once';
  end if;
  execute replace(d, a, b);
end $min$;

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text; t text; b record; n int;
begin
  -- every function here: SECURITY DEFINER (but the one pure helper) with a search_path, and closed to the clients
  foreach f in array array['public._biz_int_in(text,integer,integer,integer)', 'public._wl_cutoff_min()',
                           'public._quiet_now(timestamp with time zone)', 'public._quiet_end(timestamp with time zone)',
                           'public._remind_eve_now(timestamp with time zone)', 'public._sess_turn_up(public.sessions)',
                           'public._wl_plan(text,timestamp with time zone)',
                           'public._wl_hold(text)', 'public._quiet_release()', 'public._remind2_tick(timestamp with time zone)',
                           'public.staff_wl_freed(text,boolean)', 'public._promote_next_waitlist(text)',
                           'public._wl_offer_fill(text)', 'public._wl_offer_tick()', 'public._updates_wl_in()',
                           'public._updates_wl_offer()', 'public._hub_push_tick()'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') then raise exception '% is open to anon', f; end if;
    if f <> 'public.staff_wl_freed(text,boolean)' and has_function_privilege('authenticated', f, 'execute') then
      raise exception '% is open to authenticated', f;
    end if;
  end loop;
  if not exists (select 1 from pg_proc p where p.oid = 'public._ts_safe(text)'::regprocedure
                   and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))
     or has_function_privilege('anon', 'public._ts_safe(text)', 'execute')
     or has_function_privilege('authenticated', 'public._ts_safe(text)', 'execute') then
    raise exception '_ts_safe lost its search_path or is open to a client';
  end if;
  if not has_function_privilege('authenticated', 'public.staff_wl_freed(text,boolean)', 'execute') then
    raise exception 'staff_wl_freed is not open to staff';
  end if;
  -- the six replaced: the owner, the rights and the attributes they had before this file
  select count(*) into n from _xp2_fn_before;
  if n <> 6 then raise exception 'the six functions were not all read before the change'; end if;
  for b in select * from _xp2_fn_before loop
    if not exists (select 1 from pg_proc p
                    where p.oid = b.sig::regprocedure and p.proowner = b.proowner and p.prosecdef = b.prosecdef
                      and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg
                      and has_function_privilege('anon', p.oid, 'execute') = b.anon_x
                      and has_function_privilege('authenticated', p.oid, 'execute') = b.auth_x
                      and has_function_privilege('service_role', p.oid, 'execute') = b.svc_x) then
      raise exception '% changed its owner, its rights or its attributes', b.sig;
    end if;
  end loop;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
        and proname in ('_promote_next_waitlist', '_wl_offer_fill', '_wl_offer_tick', '_updates_wl_in', '_updates_wl_offer',
                        '_hub_push_tick', '_biz_int_in', '_wl_cutoff_min', '_quiet_now', '_quiet_end', '_remind_eve_now',
                        '_ts_safe', '_sess_turn_up', '_wl_plan', '_wl_hold', '_quiet_release', '_remind2_tick',
                        'staff_wl_freed')) <> 18 then
    raise exception 'a function here is missing or gained a second overload';
  end if;
  -- the texts are this file's
  for b in select * from (values
    ('public._promote_next_waitlist(text)', '42770b743cf9164d17f8e6056dcc886e', ''),
    ('public._wl_offer_tick()', 'e58315267e4f5d7d3e083bfd3ebea990', ''),
    ('public._updates_wl_in()', '243d0581fdf57006f5200b630a4a4327', ''),
    ('public._updates_wl_offer()', '15ce8b73a4834cf47c3cfbe3a67299a9', ''),
    ('public._hub_push_tick()', 'cbfa09e8c121783fc713344b86f40051', ''),
    ('public._wl_offer_fill(text)', '07ba345151945f1f79606e5a8b20adcc', 'bf9bf0e07c9b698eebe12a03d62075d8')
  ) v(sig, m1, m2) loop
    if (select md5(p.prosrc) from pg_proc p where p.oid = b.sig::regprocedure) not in (b.m1, b.m2) then
      raise exception '% does not hold this file''s text', b.sig;
    end if;
  end loop;
  -- 20261201155000's line in _wl_offer_fill is still there where that file is applied
  if to_regprocedure('public._out_eff(jsonb,jsonb)') is not null
     and (select md5(p.prosrc) from pg_proc p where p.oid = 'public._wl_offer_fill(text)'::regprocedure) = 'bf9bf0e07c9b698eebe12a03d62075d8'
     and position('_out_eff(' in (select p.prosrc from pg_proc p where p.oid = 'public._wl_offer_fill(text)'::regprocedure)) = 0 then
    raise exception '_wl_offer_fill lost the bikes booked for service';
  end if;
  -- the first-names desk
  if not ('staff_wl_freed' = any(public._pii_min_rpcs())) then
    raise exception 'the first-names desk cannot call staff_wl_freed';
  end if;
  -- the triggers that call them
  foreach t in array array['queue_entries_updates_wl', 'waitlist_offers_updates', 'queue_entries_wl_offer_close',
                           'queue_entries_wl_offer_moved', 'push_outbox_gate'] loop
    if not exists (select 1 from pg_trigger where tgname = t and not tgisinternal and tgenabled <> 'D') then
      raise exception 'trigger % is missing or off', t;
    end if;
  end loop;
  -- the table is the functions' alone
  if not (select relrowsecurity from pg_class where oid = 'public.wl_quiet_hold'::regclass) then
    raise exception 'wl_quiet_hold has no row level security';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'wl_quiet_hold')
     or exists (select 1 from information_schema.role_table_grants
                 where table_schema = 'public' and table_name = 'wl_quiet_hold' and grantee in ('anon', 'authenticated', 'PUBLIC')) then
    raise exception 'wl_quiet_hold is reachable by a client';
  end if;
  -- the words, in the eleven languages, each with the evening reminder's body
  if (select count(*) from public.push_words w join public.push_words e
        on e.key = replace(w.key, 'remind2', 'remind') and e.lang = w.lang and e.body = w.body
       where w.key in ('remind2', 'remind2:nc') and w.title <> '' and w.title <> e.title) <> 22 then
    raise exception 'the second reminder''s words are not all there';
  end if;
  -- the mark the second reminder writes is one the booking allows
  if not exists (select 1 from pg_constraint where conname = 'queue_entries_reminded_kind_chk'
                   and conrelid = 'public.queue_entries'::regclass and pg_get_constraintdef(oid) like '%''2h''%') then
    raise exception 'queue_entries.reminded_kind does not allow 2h';
  end if;
  -- the two jobs that carry this: said, not refused (a database without pg_cron runs nothing by itself)
  if to_regclass('cron.job') is null then
    raise warning 'pg_cron is not here: nothing runs _wl_offer_tick or _hub_push_tick';
  else
    if not exists (select 1 from cron.job where jobname = 'mm-wl-offers') then
      raise warning 'pg_cron job mm-wl-offers is missing: offers do not lapse and nothing leaves the quiet hours';
    end if;
    if not exists (select 1 from cron.job where jobname = 'mm-hub-push') then
      raise warning 'pg_cron job mm-hub-push is missing: no reminder is sent';
    end if;
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227130000', 'xp25_reminders_cutoff')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

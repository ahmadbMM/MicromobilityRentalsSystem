-- ============================================================================
-- On a full circuit night, more waiting riders get their place by the afternoon (the owner's pick of 2026-12-25, card 25). For PROD
-- and STAGING. Comes after 20261227140000 (the waitlist) and 20261227160000 (the bike swap), whose functions it calls and leaves as
-- they are.
--
-- What it adds
--  1. THE NUMBER, worked out here and nowhere else (_sp_calc), for each bike type a circuit night of today gives a plain number of
--     places:
--        safe = floor(bikes ready / best turnout) + riders whose bike is settled
--        more = safe - the larger of (places open, places taken), never below 0
--     Bikes ready: the fleet's working bikes of the type (a Gravel bike counted as Road or Hybrid is that type), each bike looked at
--     once: not in repair, to be checked, missing, off the floor, booked for service that day or out with another session, and not
--     held for a rider of tonight. Never more than the places staff gave the type before the first tap, less its bikes out of service
--     (_out_eff: the larger of the count staff typed and the service bookings). A fleet list without a bike of the type leaves those
--     places alone as the count. Riders of tonight on 'Any', and of another session at the same hours, take their bikes off as well.
--     Riders whose bike is settled: one is held for them, or they are out on one. Their bike is off the ready ones, so they are not
--     asked for a second time. A small rider (kids_max_cm) on another type counts as any rider of it: whether a Kids bike is left for
--     them is not known before they come.
--     Places taken: bookings of the type that hold a place, and open offers. Own bikes are in none of these.
--     Best turnout: of the last six ended circuit nights of that weekday, those with 20 or more booked riders of the type; four are
--     needed, else no number. A night never closed out (a booked rider still waiting on it) is not one of the four, since nobody
--     knows who came; what it does show counts for the best. Booked riders: with a place before bike collection; walk-ins and places
--     given at the desk are left out. Came: rode, on whatever bike; a rider the desk moved to another type counts under the type
--     booked (audit_log).
--  2. THE TAP, staff_safe_places_open(session, type, number, places seen): for an admin, as the night's total always was
--     (_sessions_admin_cols, unchanged). It takes the locks of staff_give_spot in the same order, works the number out again, refuses
--     more than it ('less', with the number) and a screen that showed other places ('changed'), then raises the type's places and the
--     total in one update. sessions_capacity_promote moves the waitlist up: the line's order, the second choices, the cut-off, the
--     quiet hours and the setting all stay _wl_plan's. Not after No more places, on a night marked Full by hand, or from bike
--     collection on.
--  3. staff_safe_places(session): the lines of tonight, or a past night's record. For those who may edit sessions.
--  4. THE RECORD: safe_place_taps, one row a tap; safe_place_nights, one row a night and type: opened, came, short (riders who came
--     beyond the bikes that were there, those held for them too), filled in once the night has ended. Counts, and the staff account that tapped. No rider in it.
--
-- Riders are told nothing of any number: no function or view of theirs reads these tables.
-- No live function is changed and no row that exists. Idempotent.
-- To leave the feature alone: do not tap. Nothing opens by itself.
-- Rollback: supabase/rollbacks/20261227190000_xp25_safe_places.sql (places already opened stay open).
-- Check (read only): supabase/checks/xp25-safe-places.sql
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare x text;
begin
  foreach x in array array['public._wl_also_lock(text,boolean)', 'public._wl_plan(text,timestamptz)', 'public._type_places(text,text)',
                           'public._out_eff(jsonb,jsonb)', 'public._sess_turn_up(public.sessions)', 'public._session_window(public.sessions)',
                           'public._bike_ids(text)', 'public._staff_mod(text,boolean)', 'public._biz_int_in(text,integer,integer,integer)',
                           'public.staff_swap_handed(text,boolean,text)'] loop
    if to_regprocedure(x) is null then raise exception 'this needs % (20261227140000 and 20261227160000 first)', x; end if;
  end loop;
end $pre$;

-- ── 1. The record ───────────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.safe_place_taps (
  id            bigint generated always as identity primary key,
  session_id    text not null references public.sessions(id) on update cascade on delete cascade,
  type          text not null,
  at            timestamptz not null default now(),
  by_user       uuid,
  ready         int not null,
  taken         int not null,
  waiting       int not null,
  best          numeric(4,3) not null,
  safe          int not null,
  opened        int not null check (opened > 0),
  places_before int not null,
  places_after  int not null
);
create index if not exists safe_place_taps_night_idx on public.safe_place_taps (session_id, type, id);
create table if not exists public.safe_place_nights (
  session_id text not null references public.sessions(id) on update cascade on delete cascade,
  type       text not null,
  opened     int not null,
  ready      int not null,
  came       int,
  short      int,
  counted_at timestamptz,
  primary key (session_id, type)
);
alter table public.safe_place_taps enable row level security;
alter table public.safe_place_nights enable row level security;
revoke all on public.safe_place_taps, public.safe_place_nights from public, anon, authenticated;
comment on table public.safe_place_taps is 'More places opened on a circuit night, one row a tap (20261227190000).';
comment on table public.safe_place_nights is 'What a night with more places came to: opened, came, short of a bike (20261227190000).';

-- ── 2. The number ───────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public._sp_ts(p text)
returns timestamptz
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  return nullif(btrim(p), '')::timestamptz;
exception when others then return null;
end $$;

-- A circuit night: the app's _rideKind 'jcc', without staff approval.
create or replace function public._sp_circuit(s public.sessions)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select coalesce(s.event_kind, '') <> 'community' and coalesce(s.ride_kind, '') <> 'snd96' and not coalesce(s.needs_approval, false)
$$;

-- The riders of a night who had a place of p_type before bike collection, and how many of them rode. The type is the one booked:
-- where the desk changed it at the hand-over, the audit log still has it (a second choice given by the waitlist is the type booked).
-- A small rider is left out of the other types. unsaid: still waiting, neither ridden nor a no-show: the night is not closed out.
create or replace function public._sp_came(s public.sessions, p_type text, out booked int, out came int, out unsaid int)
language plpgsql stable security definer set search_path to 'public'
as $$
declare v_go timestamptz := _sess_turn_up(s); v_kid int := _biz_int_in('kids_max_cm', 144, 80, 200);
begin
  v_go := coalesce(v_go, (select w.starts_at from _session_window(s) w));
  select count(*), count(*) filter (where x.status in ('active', 'done')), count(*) filter (where x.status = 'waiting') into booked, came, unsaid
    from (select q.status,
                 coalesce((select a.changed -> 'type_preference' ->> 'old' from audit_log a
                            where a.tbl = 'queue_entries' and a.row_id = q.id and a.op = 'UPDATE' and a.changed ? 'type_preference'
                              and a.at >= v_go - interval '1 hour' and a.changed -> 'status' ->> 'old' is distinct from 'waitlist'
                            order by a.id limit 1), q.type_preference) as ty,
                 q.height
            from queue_entries q
           where q.session_id = s.id and coalesce(q.status, '') not in ('cancelled', 'removed', 'waitlist')
             and not coalesce(q.walk_in, false)
             and (q.promoted_at is null or q.promoted_at < v_go)
             and coalesce(_sp_ts(q.registered_at) < v_go, true)) x
   where x.ty = p_type and (p_type = 'Kids' or not coalesce(x.height between 1 and v_kid, false));
end $$;

-- The best turnout of the last six ended circuit nights of the session's weekday: the night's booked and came, and how many of the
-- six had 20 or more booked riders of the type and are closed out.
create or replace function public._sp_best(s public.sessions, p_type text, out nights int, out booked int, out came int)
language plpgsql stable security definer set search_path to 'public'
as $$
declare r record; c record; v_day date := left(s.session_date, 10)::date;
begin
  nights := 0;
  for r in select x as ses from sessions x
            where x.id <> s.id and left(x.session_date, 10) between (v_day - 400)::text and v_day::text
              and case when x.session_date ~ '^\d{4}-\d{2}-\d{2}'
                       then extract(dow from left(x.session_date, 10)::date) = extract(dow from v_day) else false end
              and _sp_circuit(x) and coalesce(x.status, '') <> 'deleted' and not coalesce(x.draft, false)
              and x.cancelled_at is null and x.ride_status is distinct from 'cancelled'
              and (select w.ends_at from _session_window(x) w) <= now()
            order by left(x.session_date, 10) desc, x.id desc limit 6 loop
    select * into c from _sp_came(r.ses, p_type);
    continue when c.booked < 20 or c.came = 0;      -- too few to say anything, or a night nobody was checked in on
    if c.unsaid = 0 then nights := nights + 1; end if;
    if booked is null or c.came::bigint * booked > came::bigint * c.booked then booked := c.booked; came := c.came; end if;
  end loop;
end $$;

-- May places be opened tonight at all? Today, a circuit night that is open (or full by its own count), before bike collection.
create or replace function public._sp_open_ok(s public.sessions)
returns boolean
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  return _sp_circuit(s) and left(s.session_date, 10) = to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD')
     and (s.status = 'open' or (s.status = 'full' and coalesce(s.auto_full, false)))
     and not coalesce(s.draft, false) and s.cancelled_at is null and s.ride_status is distinct from 'cancelled'
     and s.wl_closed_at is null and coalesce(_sess_turn_up(s) > now(), false);
end $$;

create or replace function public._sp_calc(s public.sessions)
returns table (type text, places int, out_n int, ready int, taken int, waiting int, also int, nights int, best numeric, safe int, more int, settled int)
language plpgsql stable security definer set search_path to 'public'
as $$
declare
  j jsonb; k text; e jsonb; v_from timestamptz; v_to timestamptz; v_day date; b record;
  v_kid int := _biz_int_in('kids_max_cm', 144, 80, 200); v_fleet int; v_bad int; v_else int; v_held int; v_base int; v_first int;
  v_mark int; v_fix int; v_any int; v_other int; v_kids int;
begin
  begin j := nullif(btrim(s.bike_slots), '')::jsonb; exception when others then return; end;
  -- a night made of picked bikes, or of numbers per frame size, has no one number to raise
  if j is null or jsonb_typeof(j) <> 'object' or jsonb_typeof(j -> '_bikes') = 'array' then return; end if;
  e := coalesce(_out_eff(s.out_bikes, s.svc_out), '{}'::jsonb);
  v_day := left(s.session_date, 10)::date;
  select w.starts_at, w.ends_at into v_from, v_to from _session_window(s) w;
  v_from := least(v_from, coalesce(_sess_turn_up(s), v_from));

  foreach k in array array['Road', 'Road Carbon', 'Hybrid', 'Mountain', 'Gravel', 'Kids'] loop
    continue when jsonb_typeof(j -> k) is distinct from 'number' or k = any(coalesce(s.closed_types, '{}'::text[]));
    type := k;
    places := greatest(0, (j ->> k)::numeric::int);
    continue when places = 0;                              -- 0 places: staff keep the type on the waitlist
    out_n := case when jsonb_typeof(e -> k) = 'number' then greatest(0, floor((e ->> k)::numeric))::int else 0 end;

    -- the fleet, each bike once: out of service, else held for a rider of tonight, else out with somebody else
    select count(*), count(*) filter (where y.c = 'bad'), count(*) filter (where y.c = 'held'), count(*) filter (where y.c = 'else')
      into v_fleet, v_bad, v_held, v_else
      from (select case
              when b0.status not in ('available', 'in-use') or b0.off_floor_at is not null
                or exists (select 1 from bike_service_bookings v where v.bike_id = b0.id and v.cancelled_at is null
                              and v_day between v.from_date and v.to_date) then 'bad'
              when exists (select 1 from queue_entries q where q.session_id = s.id
                              and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')
                              and b0.id = any(coalesce(_bike_ids(q.assigned_bike_id), '{}'::text[]))) then 'held'
              when b0.status = 'in-use' then 'else' end as c
              from bikes b0 where coalesce(nullif(b0.counts_as, ''), b0.type) = k and coalesce(b0.status, '') not in ('retired', 'sold')) y;

    -- the riders of tonight, each once
    select count(*) filter (where z.hold and z.ty = k),
           count(*) filter (where z.hold and z.ty = k and z.settled),
           count(*) filter (where z.ty = k and z.settled and not z.fleet),
           count(*) filter (where z.ty in ('', 'Any') and not z.fleet and (z.hold or z.settled)),
           count(*) filter (where z.hold and z.kid and z.ty not in ('Kids', 'Own', 'None', '', 'Any') and not z.settled),
           count(*) filter (where not z.hold and not z.off and z.ty = k),
           count(*) filter (where not z.hold and not z.off and z.ty <> k and z.would)
      into taken, v_fix, v_mark, v_any, v_kids, waiting, also
      from (select coalesce(q.type_preference, '') as ty, q.status <> 'waitlist' as hold, h.ok as fleet, coalesce(q.wl_also ? k, false) as would,
                   coalesce(q.height between 1 and v_kid, false) and coalesce(q.type_preference, '') <> 'Kids' as kid,
                   (h.ok or coalesce(q.reserved, false) or coalesce(q.to_reserve, false) or q.status in ('active', 'done')) as settled,
                   exists (select 1 from waitlist_offers o where o.booking_id = q.id and o.session_id = s.id and o.status = 'open'
                              and o.expires_at > now()) as off
              from queue_entries q
              cross join lateral (select exists (          -- a working fleet bike is held for the rider
                     select 1 from bikes f where f.id = any(coalesce(_bike_ids(q.assigned_bike_id), '{}'::text[]))
                        and f.status in ('available', 'in-use') and f.off_floor_at is null
                        and not exists (select 1 from bike_service_bookings v where v.bike_id = f.id and v.cancelled_at is null
                                           and v_day between v.from_date and v.to_date)) as ok) h
             where q.session_id = s.id and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')) z;
    taken := taken + (select count(*)::int from waitlist_offers o join queue_entries q on q.id = o.booking_id
                       where o.session_id = s.id and q.session_id = s.id and o.status = 'open' and o.expires_at > now()
                         and q.status = 'waitlist' and coalesce(o.type, q.type_preference) = k);

    -- riders of another session at the same hours, on the same fleet (those out on a fleet bike are in v_else)
    select count(*) into v_other
      from sessions s2 join queue_entries q on q.session_id = s2.id
     where s2.id <> s.id and left(s2.session_date, 10) = left(s.session_date, 10) and coalesce(s2.status, '') <> 'deleted' and s2.cancelled_at is null
       and exists (select 1 from _session_window(s2) w where w.starts_at < v_to and w.ends_at > v_from)
       and q.type_preference = k and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow', 'waitlist', 'done')
       and not (q.status = 'active' and exists (select 1 from bikes f where f.id = any(coalesce(_bike_ids(q.assigned_bike_id), '{}'::text[]))));

    -- the places staff gave the type before anything was opened here
    select t.places_before into v_first from safe_place_taps t where t.session_id = s.id and t.type = k order by t.id limit 1;
    v_base := least(places, coalesce(v_first, places)) - out_n;
    if v_fleet > 0 then v_base := least(v_base, v_fleet - greatest(out_n, v_bad) - v_else - v_other); end if;
    -- held bikes, marks without a fleet bike, 'Any' riders, and for Kids the small riders booked on another type
    ready := greatest(0, v_base - v_held - v_mark - v_any - case when k = 'Kids' then v_kids else 0 end);

    select * into b from _sp_best(s, k);
    nights := b.nights; best := null; safe := null; more := null; settled := v_fix;
    if b.nights >= 4 then
      best := round(b.came::numeric / b.booked, 3);
      safe := (ready::bigint * b.booked / b.came)::int + v_fix;
      more := greatest(0, safe - greatest(places - out_n, taken));
    end if;
    return next;
  end loop;
end $$;

-- ── 3. What staff see ───────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_safe_places(p_session_id text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare s sessions%rowtype; n record; c record; v_rows jsonb;
begin
  if not coalesce(_staff_mod('sessions', true), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  -- a night that has ended gets its came and short; counted again for two days, while the desk still puts bookings right
  for n in select r.session_id, r.type, r.ready, x as ses from safe_place_nights r join sessions x on x.id = r.session_id
            where (r.counted_at is null or r.counted_at < (select w.ends_at from _session_window(x) w) + interval '2 days')
              and (select w.ends_at from _session_window(x) w) <= now()
            order by r.session_id, r.type for update of r skip locked loop
    select * into c from _sp_came(n.ses, n.type);
    update safe_place_nights set came = c.came, short = greatest(0, c.came - n.ready), counted_at = now()
     where session_id = n.session_id and type = n.type;
  end loop;
  select * into s from sessions where id = p_session_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('type', r.type, 'opened', r.opened, 'came', r.came, 'short', r.short) order by r.type), '[]'::jsonb)
    into v_rows from safe_place_nights r where r.session_id = s.id;
  return jsonb_build_object('ok', true, 'can', is_admin(), 'nights', v_rows, 'rows', case when _sp_open_ok(s) then
    coalesce((select jsonb_agg(jsonb_build_object('type', x.type, 'places', x.places, 'ready', x.ready, 'booked', x.taken,
                                                  'waiting', x.waiting, 'also', x.also, 'more', x.more)) from _sp_calc(s) x), '[]'::jsonb) end);
end $$;

-- ── 4. The tap ──────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_safe_places_open(p_session_id text, p_type text, p_n int, p_places int)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare s sessions%rowtype; x record; j jsonb; v_new int; v_was text[]; v_seated int; v_off0 int; v_off int;
begin
  if not coalesce(_staff_mod('sessions', true), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;   -- the night's total is an admin's
  if p_n is null or p_n < 1 or p_places is null then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  perform _wl_also_lock(p_session_id, true);                                   -- the session's row, then 'cap:'
  perform pg_advisory_xact_lock(hashtext('promote:' || p_session_id));         -- as staff_give_spot
  select * into s from sessions where id = p_session_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if not _sp_open_ok(s) then return jsonb_build_object('ok', false, 'error', 'late'); end if;
  select * into x from _sp_calc(s) c where c.type = p_type;
  if not found or x.more is null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  if x.places <> p_places then return jsonb_build_object('ok', false, 'error', 'changed'); end if;
  if p_n > x.more then return jsonb_build_object('ok', false, 'error', 'less', 'more', x.more); end if;

  v_new := greatest(x.places, x.taken + x.out_n) + p_n;                        -- past riders staff added over the places
  j := s.bike_slots::jsonb || jsonb_build_object(p_type, v_new);
  if jsonb_typeof(j -> '_total') = 'number' then
    j := j || jsonb_build_object('_total', (j ->> '_total')::numeric + v_new - x.places);
  end if;
  insert into safe_place_taps (session_id, type, by_user, ready, taken, waiting, best, safe, opened, places_before, places_after)
  values (s.id, p_type, auth.uid(), x.ready, x.taken, x.waiting, x.best, x.safe, p_n, x.places, v_new);
  insert into safe_place_nights as r (session_id, type, opened, ready) values (s.id, p_type, p_n, x.ready + x.settled)   -- the held bikes too: their riders are in came
  on conflict (session_id, type) do update set opened = r.opened + excluded.opened, ready = excluded.ready;

  select coalesce(array_agg(q.id), '{}') into v_was from queue_entries q where q.session_id = s.id and q.status = 'waitlist';
  select count(*) into v_off0 from waitlist_offers o where o.session_id = s.id and o.status = 'open' and o.expires_at > now();
  update sessions set bike_slots = j::text, capacity = coalesce(capacity, 12) + v_new - x.places where id = s.id;
  select count(*) into v_seated from queue_entries q where q.id = any(v_was) and q.status = 'waiting';
  select count(*) into v_off from waitlist_offers o where o.session_id = s.id and o.status = 'open' and o.expires_at > now();
  return jsonb_build_object('ok', true, 'opened', p_n, 'seated', v_seated, 'offered', greatest(0, v_off - v_off0), 'places', v_new);
end $$;

-- ── 5. Who may call what ────────────────────────────────────────────────────────────────────────────────────────────
revoke all on function public._sp_ts(text) from public, anon, authenticated;
revoke all on function public._sp_circuit(public.sessions) from public, anon, authenticated;
revoke all on function public._sp_came(public.sessions,text) from public, anon, authenticated;
revoke all on function public._sp_best(public.sessions,text) from public, anon, authenticated;
revoke all on function public._sp_open_ok(public.sessions) from public, anon, authenticated;
revoke all on function public._sp_calc(public.sessions) from public, anon, authenticated;
revoke all on function public.staff_safe_places(text) from public, anon, authenticated;
grant execute on function public.staff_safe_places(text) to authenticated, service_role;
revoke all on function public.staff_safe_places_open(text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.staff_safe_places_open(text,text,integer,integer) to authenticated, service_role;

insert into supabase_migrations.schema_migrations(version, name) values ('20261227190000', 'xp25_safe_places') on conflict do nothing;

do $chk$
declare p record;
begin
  for p in select x.oid, x.proname, x.prosecdef, x.proconfig from pg_proc x where x.pronamespace = 'public'::regnamespace
              and (x.proname like '\_sp\_%' or x.proname in ('staff_safe_places', 'staff_safe_places_open')) loop
    if not p.prosecdef or not ('search_path=public' = any(coalesce(p.proconfig, '{}')))
       or has_function_privilege('anon', p.oid, 'execute')
       or has_function_privilege('authenticated', p.oid, 'execute') is distinct from (p.proname like 'staff%') then
      raise exception '%: its attributes or rights are not as written here', p.proname;
    end if;
  end loop;
  if exists (select 1 from unnest(array['safe_place_taps', 'safe_place_nights']) t
              where not (select c.relrowsecurity from pg_class c where c.oid = ('public.' || t)::regclass)
                 or has_table_privilege('anon', 'public.' || t, 'select, insert, update, delete')
                 or has_table_privilege('authenticated', 'public.' || t, 'select, insert, update, delete')) then
    raise exception 'the record is open to a device';
  end if;
end $chk$;

commit;
notify pgrst, 'reload schema';

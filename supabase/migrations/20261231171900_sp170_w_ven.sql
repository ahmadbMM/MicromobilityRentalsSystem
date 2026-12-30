-- The breakfast venue portal's round of 30 December 2026 (options 123, 124, 125, 127, 128, 129, 130).
-- A venue sees counts, never a rider's name; no amount of money is kept anywhere here.
--
--   * vendor_calendar: new keys beside the old ones. On a date: started (riders checked in, from the start of the ride),
--     booked (the places booked, those who never came included), expect ({low, high, fixed}: how many to cook for). In
--     "mine": more ({moves_from_day, move_to_day, count, answered_at}).
--   * vendor_me: answered_at, when MicroMobility last answered this venue (the dot on My bookings).
--   * vendor_expect: the number to cook for, fixed two days before the ride (a nightly job, and the first read if it did
--     not run). Worked out from how many of those booked started on the last six Saturday rides.
--   * vendor_counts + vendor_count_say: the venue agrees to the riders counted, or says its own number and why;
--     staff_vendor_count_answer accepts it or answers with another number, which the venue then agrees to.
--   * vendor_arrival + vendor_arrival / vendor_arrival_save: a photo of the entrance, where the bikes go, and ticks.
--     staff_vendor_arrival / staff_vendor_arrival_decide: riders see it only once staff approve. customer_breakfast_arrival:
--     a rider who holds that ride's breakfast pass reads it.
--   * vendor_team_off: a venue's owner switches off another login of the same venue, signed out at once.
--   * vendor_bookings.moves_from + vendor_move: asks for another Saturday in place of a confirmed one. It is a request like
--     any other; when staff confirm it, staff_vendor_decide gives the old date back, with no late mark.
--   * staff_vendor_more: the moves, the counts and the arrival details waiting, for the staff section.
--
-- To undo: take the text added below out of vendor_calendar, vendor_me and staff_vendor_decide, unschedule
-- mm-vendor-expect and drop the new functions. The column and the three tables can stay: nothing else reads them.
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main
begin;
set local lock_timeout = '5s';

alter table public.vendor_bookings add column if not exists moves_from bigint;
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'vendor_bookings_moves_from_fkey' and conrelid = 'public.vendor_bookings'::regclass) then
    alter table public.vendor_bookings add constraint vendor_bookings_moves_from_fkey
      foreign key (moves_from) references public.vendor_bookings(id) on delete set null;
  end if;
end $c$;
create index if not exists vendor_bookings_moves_from on public.vendor_bookings (moves_from) where moves_from is not null;

create table if not exists public.vendor_expect (
  day      date primary key,
  booked   integer not null check (booked >= 0),
  low      integer not null check (low >= 0),
  high     integer not null check (high >= low),
  fixed_at timestamptz not null default now()
);
create table if not exists public.vendor_counts (
  booking_id bigint primary key references public.vendor_bookings(id) on delete cascade,
  staff_n    integer check (staff_n between 0 and 1000),
  staff_at   timestamptz,
  venue_n    integer check (venue_n between 0 and 1000),
  reason     text not null default '' check (char_length(reason) <= 300),
  said_by    bigint references public.vendor_users(id) on delete set null,
  said_at    timestamptz,
  agreed     integer check (agreed between 0 and 1000),
  agreed_by  text check (agreed_by in ('venue', 'mm')),
  agreed_at  timestamptz
);
create table if not exists public.vendor_arrival (
  venue_id   bigint primary key references public.vendor_venues(id) on delete cascade,
  draft      jsonb,
  live       jsonb,
  state      text not null default '' check (state in ('', 'pending', 'approved', 'declined')),
  note       text not null default '' check (char_length(note) <= 300),
  sent_at    timestamptz,
  decided_at timestamptz,
  decided_by text not null default ''
);
alter table public.vendor_expect enable row level security;
alter table public.vendor_counts enable row level security;
alter table public.vendor_arrival enable row level security;
revoke all on public.vendor_expect, public.vendor_counts, public.vendor_arrival from public, anon, authenticated;

-- ── the riders, as numbers ──────────────────────────────────────────────────────────────────────────────────────
-- Everyone who booked a place and kept it, whether they came or not (_vendor_riders leaves the no-shows out).
create or replace function public._vendor_booked(p_day date) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from queue_entries q join sessions s on s.id = q.session_id
   where s.session_date = p_day::text and s.event_kind = 'community'
     and coalesce(s.ride_kind, 'saturday') = 'saturday' and s.status <> 'deleted'
     and q.status in ('waiting','active','done','noshow') and coalesce(q.approval, '') not in ('pending','rejected')
$$;
-- The riders checked in, as staff_vendor_checkins counts them.
create or replace function public._vendor_in(p_day date) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from queue_entries q join sessions s on s.id = q.session_id
   where s.session_date = p_day::text and s.event_kind = 'community'
     and coalesce(s.ride_kind, 'saturday') = 'saturday' and s.status <> 'deleted'
     and q.status in ('active','done') and coalesce(q.approval, '') not in ('pending','rejected')
$$;
-- The same number for the venue: nothing before the ride starts, and nothing for a past ride nobody was checked in on.
create or replace function public._vendor_started(p_day date) returns integer
language plpgsql stable security definer set search_path = public as $$
declare v_today date := _vendor_today(); n int; b text;
begin
  if p_day is null or p_day > v_today then return null; end if;
  if p_day = v_today then
    b := trim(split_part(replace(coalesce(_vendor_ride_time(p_day), ''), '–', '-'), '-', 2));
    if b ~ '^([01]?\d|2[0-3]):[0-5]\d$' then
      if now() < (p_day::text || ' ' || b)::timestamp at time zone 'Asia/Riyadh' then return null; end if;
      return _vendor_in(p_day);
    end if;
  end if;
  n := _vendor_in(p_day);
  return nullif(n, 0);
end $$;

-- How many to cook for: the riders booked, times the part of those booked who started on the last six Saturday rides
-- (rides called off, or on which nobody was checked in, are left out; fewer than three say nothing), five per cent
-- either way, in fives, never above the number booked. Nothing under ten riders booked.
create or replace function public._vendor_expect_calc(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n int; tot_b int; tot_in int; b int := _vendor_booked(p_day); m numeric; lo int; hi int;
begin
  if b < 10 then return null; end if;
  select count(*), sum(z.b), sum(z.i) into n, tot_b, tot_in from (
    select y.b, y.i from (
      select d.day, _vendor_booked(d.day) as b, _vendor_in(d.day) as i
        from (select distinct _safe_date(s.session_date) as day from sessions s
               where s.event_kind = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday' and s.status <> 'deleted'
                 and s.cancelled_at is null and s.session_date < least(p_day, _vendor_today())::text
                 and s.session_date >= (_vendor_today() - 120)::text) d
       where d.day is not null) y
     where y.i > 0 and y.b > 0 order by y.day desc limit 6) z;
  if n < 3 then return null; end if;
  m := b * least(tot_in::numeric / tot_b, 1);
  lo := 5 * round(m * 0.95 / 5); hi := 5 * round(m * 1.05 / 5);
  if hi <= lo then hi := lo + 5; end if;
  hi := least(hi, b);
  if lo >= hi then lo := greatest(hi - 5, 0); end if;
  return jsonb_build_object('low', lo, 'high', hi, 'booked', b);
end $$;
create or replace function public._vendor_expect(p_day date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_today date := _vendor_today(); e vendor_expect%rowtype; j jsonb;
begin
  if p_day is null or p_day < v_today or p_day > v_today + 7 then return null; end if;
  select * into e from vendor_expect x where x.day = p_day;
  if found then return jsonb_build_object('low', e.low, 'high', e.high, 'fixed', true); end if;
  j := _vendor_expect_calc(p_day);
  if j is null then return null; end if;
  if p_day <= v_today + 2 then
    insert into vendor_expect (day, booked, low, high)
    values (p_day, (j ->> 'booked')::int, (j ->> 'low')::int, (j ->> 'high')::int) on conflict (day) do nothing;
    select * into e from vendor_expect x where x.day = p_day;
    return jsonb_build_object('low', e.low, 'high', e.high, 'fixed', true);
  end if;
  return jsonb_build_object('low', j -> 'low', 'high', j -> 'high', 'fixed', false);
end $$;
create or replace function public._vendor_expect_fix() returns integer
language plpgsql security definer set search_path = public as $$
declare d date; n int := 0;
begin
  for d in select distinct b.day from vendor_bookings b where b.status = 'confirmed' and b.day between _vendor_today() and _vendor_today() + 2 loop
    if _vendor_expect(d) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ── what MicroMobility answered, and the rest of a booking the venue reads ──────────────────────────────────────
create or replace function public._vendor_answered(b vendor_bookings) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(
    case when b.status in ('confirmed','declined') or (b.status = 'cancelled' and b.cancelled_by = 'mm') then b.decided_at end,
    (select f.staff_reply_at from vendor_feedback f where f.booking_id = b.id and f.staff_reply <> ''),
    (select c.staff_at from vendor_counts c where c.booking_id = b.id),
    case when b.status in ('pending','confirmed') and _vendor_ride_off(b.day) then
      (select max(s.cancelled_at) from sessions s
        where s.session_date = b.day::text and s.event_kind = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday' and s.status <> 'deleted') end)
$$;
create or replace function public._vendor_bk_more(p_booking bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b vendor_bookings%rowtype; c vendor_counts%rowtype; v_today date := _vendor_today(); v_count jsonb; n int;
begin
  select * into b from vendor_bookings where id = p_booking;
  if not found then return null; end if;
  if b.status = 'confirmed' and b.day < v_today and not _vendor_ride_off(b.day) then
    select * into c from vendor_counts x where x.booking_id = b.id;
    n := coalesce(c.staff_n, _vendor_started(b.day));
    if c.agreed is not null or b.day >= v_today - 62 then
      v_count := jsonb_build_object('counted', n, 'venue_n', c.venue_n, 'reason', coalesce(c.reason, ''),
                                    'agreed', c.agreed, 'agreed_at', c.agreed_at, 'open', c.agreed is null);
    end if;
  end if;
  return jsonb_build_object(
    'moves_from_day', (select o.day from vendor_bookings o where o.id = b.moves_from and (b.status <> 'pending' or o.status = 'confirmed')),
    'move_to_day', (select m.day from vendor_bookings m where m.moves_from = b.id
                      and m.status = case when b.status = 'confirmed' then 'pending' else 'confirmed' end
                      and (b.status = 'confirmed' or b.cancel_reason = 'moved') order by m.id desc limit 1),
    'count', v_count, 'answered_at', _vendor_answered(b));
end $$;

-- ── the count both sides agree to ───────────────────────────────────────────────────────────────────────────────
create or replace function public.vendor_count_say(p_uid bigint, p_token text, p_booking bigint, p_n integer, p_agree boolean default true, p_reason text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare u vendor_users%rowtype := _vendor_user(p_uid, p_token); b vendor_bookings%rowtype; j jsonb; n int;
        why text := left(trim(coalesce(p_reason, '')), 300);
begin
  perform _vendor_role(u, array['owner','manager']);
  select * into b from vendor_bookings where id = p_booking and venue_id = u.venue_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if p_n is null or p_n not between 0 and 1000 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  j := _vendor_bk_more(b.id) -> 'count';
  if j is null or jsonb_typeof(j) <> 'object' or not (j ->> 'open')::boolean then raise exception 'COUNT_CLOSED' using errcode = 'P0001'; end if;
  n := (j ->> 'counted')::int;
  if coalesce(p_agree, true) then
    -- what the venue read is what it agrees to
    if n is null or n <> p_n then raise exception 'COUNT_CHANGED' using errcode = 'P0001'; end if;
  elsif n is distinct from p_n and n is not null and why = '' then
    raise exception 'COUNT_REASON' using errcode = 'P0001';
  end if;
  if n = p_n then
    insert into vendor_counts as x (booking_id, agreed, agreed_by, agreed_at, said_by, said_at) values (b.id, p_n, 'venue', now(), u.id, now())
    on conflict (booking_id) do update set agreed = excluded.agreed, agreed_by = 'venue', agreed_at = now(), venue_n = null, reason = '',
       said_by = excluded.said_by, said_at = now();
  else
    insert into vendor_counts as x (booking_id, venue_n, reason, said_by, said_at) values (b.id, p_n, why, u.id, now())
    on conflict (booking_id) do update set venue_n = excluded.venue_n, reason = excluded.reason, said_by = excluded.said_by, said_at = now();
  end if;
  insert into vendor_audit (booking_id, venue_id, actor, action, after)
  select b.id, b.venue_id, 'venue:' || u.id, 'count', to_jsonb(c) from vendor_counts c where c.booking_id = b.id;
  return _vendor_bk_more(b.id) -> 'count';
end $$;

-- ── how riders arrive ───────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.vendor_arrival(p_uid bigint, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u vendor_users%rowtype := _vendor_user(p_uid, p_token); a vendor_arrival%rowtype;
begin
  select * into a from vendor_arrival where venue_id = u.venue_id;
  return jsonb_build_object('draft', a.draft, 'state', coalesce(a.state, ''), 'note', coalesce(a.note, ''), 'shown', a.live is not null);
end $$;
create or replace function public.vendor_arrival_save(p_uid bigint, p_token text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare u vendor_users%rowtype := _vendor_user(p_uid, p_token); ph text; en text; ar text; tk text[]; d jsonb;
begin
  perform _vendor_role(u, array['owner']);
  if p_data is null or jsonb_typeof(p_data) <> 'object' or jsonb_typeof(coalesce(p_data -> 'ticks', '[]')) <> 'array' then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  ph := coalesce(p_data ->> 'photo', '');
  -- a JPEG the portal drew itself (no place or phone in the file), about 200 KB at most
  if length(ph) > 280000 or (ph <> '' and ph !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+={0,2}$') then
    raise exception 'BAD_PHOTO' using errcode = '22023';
  end if;
  en := trim(coalesce(p_data ->> 'bikes_en', '')); ar := trim(coalesce(p_data ->> 'bikes_ar', ''));
  if length(en) > 200 or length(ar) > 200 then raise exception 'TOO_LONG' using errcode = '22023'; end if;
  select coalesce(array_agg(k order by k), '{}') into tk from (select distinct jsonb_array_elements_text(coalesce(p_data -> 'ticks', '[]')) k) x
   where k in ('toilets','prayer','shade');
  if ph = '' and en = '' and ar = '' and cardinality(tk) = 0 then
    -- emptied by the venue: riders stop seeing it at once
    update vendor_arrival set draft = null, live = null, state = '', note = '', sent_at = now() where venue_id = u.venue_id;
  else
    d := jsonb_build_object('photo', ph, 'bikes_en', en, 'bikes_ar', ar, 'ticks', to_jsonb(tk));
    insert into vendor_arrival (venue_id, draft, state, sent_at) values (u.venue_id, d, 'pending', now())
    on conflict (venue_id) do update set draft = excluded.draft, note = '', sent_at = now(),
       state = case when vendor_arrival.live = excluded.draft then 'approved' else 'pending' end;
  end if;
  return vendor_arrival(p_uid, p_token);
end $$;
create or replace function public.customer_breakfast_arrival(p_id text, p_token text, p_session text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sessions%rowtype; j jsonb;
begin
  if not coalesce(_cust_token_ok(p_id, p_token), false) then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  select * into s from sessions x where x.id = p_session;
  -- the breakfast pass's own rule (list_sessions, 20261211210000)
  if s.id is null or coalesce(s.ride_kind, '') <> 'saturday' or s.status = 'deleted' or s.cancelled_at is not null or s.breakfast_name is null
     or (s.reveal_at is not null and s.reveal_at > now())
     or not exists (select 1 from queue_entries q where q.session_id = s.id and q.customer_id = p_id
                     and ((q.checked_in_at is not null and q.status in ('active','done'))
                       or (q.bf_pass_at is not null and q.status not in ('cancelled','removed')))) then
    return jsonb_build_object('ok', true);
  end if;
  select a.live into j from vendor_bookings b join vendor_venues v on v.id = b.venue_id join vendor_arrival a on a.venue_id = v.id
   where b.day::text = s.session_date and b.status = 'confirmed' and v.name = s.breakfast_name and a.live is not null
   order by b.decided_at nulls last, b.id limit 1;
  return jsonb_build_object('ok', true) || coalesce(j, '{}'::jsonb);
end $$;

-- ── a login switched off by the venue's owner ───────────────────────────────────────────────────────────────────
create or replace function public.vendor_team_off(p_uid bigint, p_token text, p_user bigint) returns void
language plpgsql security definer set search_path = public as $$
declare u vendor_users%rowtype := _vendor_user(p_uid, p_token); x vendor_users%rowtype;
begin
  perform _vendor_role(u, array['owner']);
  if p_user = u.id then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into x from vendor_users where id = p_user and venue_id = u.venue_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  update vendor_users set active = false, session_token = null where id = x.id;
  delete from vendor_sessions where user_id = x.id;
  if x.active then
    insert into vendor_audit (venue_id, actor, action, after) values (u.venue_id, 'venue:' || u.id, 'login_off', jsonb_build_object('user', x.id));
  end if;
end $$;

-- ── a confirmed breakfast moved to another Saturday ─────────────────────────────────────────────────────────────
create or replace function public.vendor_move(p_uid bigint, p_token text, p_booking bigint, p_day date, p_reason text) returns bigint
language plpgsql security definer set search_path = public as $$
declare u vendor_users%rowtype := _vendor_user(p_uid, p_token); b vendor_bookings%rowtype; v vendor_venues%rowtype; t vendor_tiers%rowtype;
        r vendor_dates%rowtype; today date := _vendor_today(); why text := left(trim(coalesce(p_reason, '')), 300); n int; nid bigint;
begin
  perform _vendor_role(u, array['owner','manager']);
  select * into b from vendor_bookings where id = p_booking and venue_id = u.venue_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if b.status <> 'confirmed' or b.day <= today or _vendor_ride_off(b.day) then raise exception 'CANT_MOVE' using errcode = 'P0001'; end if;
  if exists (select 1 from vendor_bookings x where x.moves_from = b.id and x.status = 'pending') then raise exception 'MOVE_ASKED' using errcode = 'P0001'; end if;
  if why = '' then raise exception 'MOVE_REASON' using errcode = 'P0001'; end if;
  -- the rules of a new request (_vendor_check), with the date being given back left out of the month's limit
  select * into v from vendor_venues where id = u.venue_id;
  select * into t from vendor_tiers where id = v.tier_id;
  select * into r from vendor_dates x where x.day = p_day;
  select count(*) into n from vendor_bookings x where x.venue_id = v.id and x.status in ('pending','confirmed') and x.id <> b.id
     and to_char(x.day, 'YYYY-MM') = to_char(p_day, 'YYYY-MM');
  if r.day is null or r.state = 'closed' or _vendor_ride_off(p_day) or p_day = b.day
     or v.status <> 'active' or not t.active or coalesce(v.licence_expires < today, false)
     or p_day < today + t.min_lead_days or p_day > today + t.horizon_days
     or (t.max_per_month is not null and n >= t.max_per_month)
     or exists (select 1 from vendor_bookings x where x.venue_id = v.id and x.day = p_day and x.status in ('pending','confirmed'))
     or (select count(*) from vendor_bookings x where x.day = p_day and x.status = 'confirmed') >= r.capacity then
    raise exception 'NOT_FREE' using errcode = 'P0001';
  end if;
  perform set_config('vendor.actor', 'venue:' || u.id, true);
  insert into vendor_bookings (venue_id, day, kind, status, note, requested_by, moves_from)
  values (v.id, p_day, 'single', 'pending', why, u.id, b.id) returning id into nid;
  return nid;
end $$;
-- Staff confirmed the new date: the old one is given back, whatever the hour, without a late mark.
create or replace function public._vendor_moved(p_booking bigint, p_by text) returns void
language plpgsql security definer set search_path = public as $$
declare o vendor_bookings%rowtype;
begin
  select x.* into o from vendor_bookings m join vendor_bookings x on x.id = m.moves_from and x.venue_id = m.venue_id
   where m.id = p_booking and x.status = 'confirmed' and x.day >= _vendor_today() for update of x;
  if not found then return; end if;
  update vendor_bookings set status = 'cancelled', cancelled_by = 'venue', cancel_reason = 'moved', late_cancel = false,
         decided_by = coalesce(p_by, ''), decided_at = now(), updated_at = now() where id = o.id;
  perform _vendor_sync_day(o.day);
end $$;

-- ── staff ───────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public._vendor_staff(p_write boolean) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() or not (_staff_mod('vendors', p_write) or _staff_mod('fnb', p_write))
     or (p_write and not exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null and s.role in ('admin', 'manager'))) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
end $$;
create or replace function public.staff_vendor_more(p_from date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform _vendor_staff(false);
  if p_from is null or p_from < _vendor_today() - 400 then raise exception 'BAD_RANGE' using errcode = '22023'; end if;
  return jsonb_build_object(
    'moves', coalesce((select jsonb_object_agg(m.id, jsonb_build_object('from', o.id, 'day', o.day)) from vendor_bookings m join vendor_bookings o on o.id = m.moves_from
                        where m.day >= p_from and (m.status <> 'pending' or o.status = 'confirmed')), '{}'::jsonb),
    'counts', coalesce((select jsonb_object_agg(x.id, x.j) from (
        select b.id, _vendor_bk_more(b.id) -> 'count' as j from vendor_bookings b
         where b.status = 'confirmed' and b.day >= p_from and b.day < _vendor_today()) x where jsonb_typeof(x.j) = 'object'), '{}'::jsonb),
    'arrivals', coalesce((select jsonb_object_agg(a.venue_id, jsonb_build_object('state', a.state, 'shown', a.live is not null)) from vendor_arrival a where a.state <> ''), '{}'::jsonb));
end $$;
create or replace function public.staff_vendor_count_answer(p_booking bigint, p_n integer, p_by text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare b vendor_bookings%rowtype; c vendor_counts%rowtype;
begin
  perform _vendor_staff(true);
  if p_n is null or p_n not between 0 and 1000 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  select * into b from vendor_bookings where id = p_booking for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if b.status <> 'confirmed' or b.day >= _vendor_today() then raise exception 'NOT_CONFIRMED' using errcode = 'P0001'; end if;
  select * into c from vendor_counts where booking_id = b.id;
  if c.agreed is null and c.venue_n = p_n then
    update vendor_counts set agreed = p_n, agreed_by = 'mm', agreed_at = now(), staff_at = now() where booking_id = b.id;
  else
    -- another number: the venue reads it and agrees, or says its own again
    insert into vendor_counts (booking_id, staff_n, staff_at) values (b.id, p_n, now())
    on conflict (booking_id) do update set staff_n = excluded.staff_n, staff_at = now(), venue_n = null, reason = '', agreed = null, agreed_by = null, agreed_at = null;
  end if;
  insert into vendor_audit (booking_id, venue_id, actor, action, after)
  select b.id, b.venue_id, 'staff:' || coalesce(p_by, ''), 'count', to_jsonb(x) from vendor_counts x where x.booking_id = b.id;
  return _vendor_bk_more(b.id) -> 'count';
end $$;
create or replace function public.staff_vendor_arrival(p_venue bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform _vendor_staff(false);
  return (select jsonb_build_object('draft', a.draft, 'live', a.live, 'state', a.state, 'note', a.note, 'sent_at', a.sent_at) from vendor_arrival a where a.venue_id = p_venue);
end $$;
create or replace function public.staff_vendor_arrival_decide(p_venue bigint, p_ok boolean, p_sent_at timestamptz, p_note text default '', p_by text default '') returns void
language plpgsql security definer set search_path = public as $$
declare a vendor_arrival%rowtype;
begin
  perform _vendor_staff(true);
  select * into a from vendor_arrival where venue_id = p_venue for update;
  if not found or p_ok is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  -- the venue changed it after staff opened it: what is approved is only what was looked at
  if a.state <> 'pending' or a.sent_at is distinct from p_sent_at then raise exception 'NOT_PENDING' using errcode = 'P0001'; end if;
  update vendor_arrival set state = case when p_ok then 'approved' else 'declined' end, live = case when p_ok then draft else live end,
         note = case when p_ok then '' else left(trim(coalesce(p_note, '')), 300) end, decided_at = now(), decided_by = coalesce(p_by, '')
   where venue_id = p_venue;
end $$;

-- ── the three live functions, patched in place ──────────────────────────────────────────────────────────────────
do $patch$
declare p record; src text; n int;
begin
  for p in select * from (values
    ('public.vendor_calendar(bigint,text,date,date)', $a$'fb_questions', true, 'feedback_open'$a$,
     $b$'fb_questions', true, 'more', _vendor_bk_more(b.id), 'feedback_open'$b$),
    ('public.vendor_calendar(bigint,text,date,date)', $a$'declined', coalesce(m.status in ('declined','cancelled'), false)$a$,
     $b$'declined', coalesce(m.status in ('declined','cancelled'), false),
      'booked', case when m.live and d.day <= today then _vendor_booked(d.day) end,
      'started', case when m.live and m.status = 'confirmed' and d.day <= today then _vendor_started(d.day) end,
      'expect', case when m.live and m.status = 'confirmed' and d.day between today and today + 7 then _vendor_expect(d.day) end$b$),
    ('public.vendor_me(bigint,text)', $a$'today', _vendor_today(),$a$,
     $b$'today', _vendor_today(),
    'answered_at', (select max(_vendor_answered(b)) from vendor_bookings b where b.venue_id = v.id and b.day >= _vendor_today() - 60),$b$),
    ('public.staff_vendor_decide(bigint,text,text,text)', $a$  perform _vendor_sync_day(b.day);$a$,
     $b$  if p_action = 'confirm' and b.moves_from is not null then perform _vendor_moved(b.id, p_by); end if;
  perform _vendor_sync_day(b.day);$b$)) as x(fn, old, new)
  loop
    src := pg_get_functiondef(p.fn::regprocedure);
    if position(p.new in src) > 0 then raise notice 'sp170_w_ven: % already has it', p.fn; continue; end if;
    n := (length(src) - length(replace(src, p.old, ''))) / length(p.old);
    if n <> 1 then raise exception 'sp170_w_ven: % holds the expected text % times, not once: %', p.fn, n, p.old; end if;
    execute replace(src, p.old, p.new);
  end loop;
end $patch$;

-- ── who may call what ───────────────────────────────────────────────────────────────────────────────────────────
revoke all on function public._vendor_booked(date) from public, anon, authenticated;
grant execute on function public._vendor_booked(date) to service_role;
revoke all on function public._vendor_in(date) from public, anon, authenticated;
grant execute on function public._vendor_in(date) to service_role;
revoke all on function public._vendor_started(date) from public, anon, authenticated;
grant execute on function public._vendor_started(date) to service_role;
revoke all on function public._vendor_expect_calc(date) from public, anon, authenticated;
grant execute on function public._vendor_expect_calc(date) to service_role;
revoke all on function public._vendor_expect(date) from public, anon, authenticated;
grant execute on function public._vendor_expect(date) to service_role;
revoke all on function public._vendor_expect_fix() from public, anon, authenticated;
grant execute on function public._vendor_expect_fix() to service_role;
revoke all on function public._vendor_answered(vendor_bookings) from public, anon, authenticated;
grant execute on function public._vendor_answered(vendor_bookings) to service_role;
revoke all on function public._vendor_bk_more(bigint) from public, anon, authenticated;
grant execute on function public._vendor_bk_more(bigint) to service_role;
revoke all on function public._vendor_moved(bigint,text) from public, anon, authenticated;
grant execute on function public._vendor_moved(bigint,text) to service_role;
revoke all on function public._vendor_staff(boolean) from public, anon, authenticated;
grant execute on function public._vendor_staff(boolean) to service_role;
revoke all on function public.vendor_count_say(bigint,text,bigint,integer,boolean,text) from public;
grant execute on function public.vendor_count_say(bigint,text,bigint,integer,boolean,text) to anon, authenticated, service_role;
revoke all on function public.vendor_arrival(bigint,text) from public;
grant execute on function public.vendor_arrival(bigint,text) to anon, authenticated, service_role;
revoke all on function public.vendor_arrival_save(bigint,text,jsonb) from public;
grant execute on function public.vendor_arrival_save(bigint,text,jsonb) to anon, authenticated, service_role;
revoke all on function public.vendor_team_off(bigint,text,bigint) from public;
grant execute on function public.vendor_team_off(bigint,text,bigint) to anon, authenticated, service_role;
revoke all on function public.vendor_move(bigint,text,bigint,date,text) from public;
grant execute on function public.vendor_move(bigint,text,bigint,date,text) to anon, authenticated, service_role;
revoke all on function public.customer_breakfast_arrival(text,text,text) from public;
grant execute on function public.customer_breakfast_arrival(text,text,text) to anon, authenticated, service_role;
revoke all on function public.staff_vendor_more(date) from public, anon;
grant execute on function public.staff_vendor_more(date) to authenticated, service_role;
revoke all on function public.staff_vendor_count_answer(bigint,integer,text) from public, anon;
grant execute on function public.staff_vendor_count_answer(bigint,integer,text) to authenticated, service_role;
revoke all on function public.staff_vendor_arrival(bigint) from public, anon;
grant execute on function public.staff_vendor_arrival(bigint) to authenticated, service_role;
revoke all on function public.staff_vendor_arrival_decide(bigint,boolean,timestamptz,text,text) from public, anon;
grant execute on function public.staff_vendor_arrival_decide(bigint,boolean,timestamptz,text,text) to authenticated, service_role;

-- 00:05 in Riyadh, every night: Thursday fixes Saturday's number.
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mm-vendor-expect';
    perform cron.schedule('mm-vendor-expect', '5 21 * * *', 'select public._vendor_expect_fix()');
  end if;
end $cron$;

do $chk$
begin
  if exists (select 1 from pg_proc p where p.oid in ('public.vendor_calendar(bigint,text,date,date)'::regprocedure, 'public.vendor_me(bigint,text)'::regprocedure)
               and (not p.prosecdef or p.proconfig is null or not has_function_privilege('anon', p.oid, 'execute')))
     or exists (select 1 from pg_proc p where p.oid = 'public.staff_vendor_decide(bigint,text,text,text)'::regprocedure
               and (not p.prosecdef or p.proconfig is null or has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('authenticated', p.oid, 'execute'))) then
    raise exception 'sp170_w_ven: a patched function lost SECURITY DEFINER, its search_path or its grant';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261231171900', 'sp170_w_ven') on conflict (version) do nothing;
commit;
notify pgrst, 'reload schema';

-- ============================================================================
-- A Saturday ride code can close at a set time (the user, 2026-12-24: "for saturday social ride codes add a date and
-- time to close certain codes add a lot of customizability for them, i want imc code to close every thursday on
-- 11:59 p.m.").
--
-- A closed code is still a right code: it books nothing more on that ride, and micromobility.sa/saturday says so (and
-- when, unless staff hid the time). Bookings already made stay as they are, and staff adds are untouched (staff may
-- write a ride code on a booking at any time, as before).
--
-- 1. saturday_codes: the list's rule, which every Saturday ride follows.
--      close_mode  null     = the code never closes;
--                  'weekly' = on the last close_dow (0 Sunday .. 6 Saturday) at close_time, Riyadh's time, at or
--                             before the ride starts: "every Thursday at 23:59" closes a Saturday ride two days
--                             before it, and the Saturday after stays open until its own Thursday;
--                  'before' = close_mins minutes before the ride starts (1 minute to 30 days);
--                  'at'     = at close_at, on every ride (a code that ends on a date).
--      close_show  riders are told the closing time, before and after it; off: only that it has closed.
--      close_note / close_note_ar: staff's own words the page adds once the code has closed (empty: none).
-- 2. saturday_code_rides: one ride's own closing time, as own_places / own_fee. own_close true: close_at is this
--    ride's (null = the code never closes on this ride); false: the list's rule.
-- 3. _satcode_close_at(mode, dow, time, mins, at, starts): the rule's arithmetic alone.
--    _satcode_closes(ride, code): when the code closes on that ride (null = never). Neither is for a client to call.
-- 4. saturday_rides gains code_closed (the code has closed on this ride), code_closes_at (when it closes or closed;
--    null when it never does or staff hid the time), code_close_note and code_close_note_ar (once closed). code_open
--    is false on a ride the code has closed on, so a page built before this says the code's places are taken. Its
--    result changes shape, so it is dropped and made again from the live definition of 20261222150000 (md5 of the body
--    checked below); grants as before.
-- 5. saturday_book answers refused = 'CODE_CLOSED' as a row, as CODE_USED_UP is: the code is right, so the meter of
--    wrong codes does not count it. Patched in place from the live definition (pg_get_functiondef keeps security
--    definer, search_path and grants).
--
-- No code is named here (a code is a ticket, and this file is public): IMC's code was given "every Thursday at 23:59"
-- by hand on production when this was applied.
--
-- Rollback: remove the block marked (20261224190000) from saturday_book; drop function saturday_rides(text) and
-- create it as 20261222150000 has it; drop function _satcode_closes(text, text), _satcode_close_at(text, integer,
-- time, integer, timestamptz, timestamptz); alter table saturday_code_rides drop column close_at, drop column
-- own_close; alter table saturday_codes drop constraint saturday_codes_close, drop column close_note_ar, drop column
-- close_note, drop column close_show, drop column close_at, drop column close_mins, drop column close_time, drop
-- column close_dow, drop column close_mode.
-- Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare m text;
begin
  select md5(p.prosrc) into m from pg_proc p where p.oid = 'public.saturday_rides(text)'::regprocedure;
  if m <> '62bdfb3bcd690c389f176abd9c566674'
     and position('code_closes_at' in pg_get_functiondef('public.saturday_rides(text)'::regprocedure)) = 0 then
    raise exception 'saturday_rides changed since 2026-12-22 (md5 %): rebuild this file from the live definition', m;
  end if;
end $pre$;

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

-- 1 ─────────────────────────────────────────────────────────────────────────
alter table public.saturday_codes add column if not exists close_mode text;
alter table public.saturday_codes add column if not exists close_dow smallint;
alter table public.saturday_codes add column if not exists close_time time;
alter table public.saturday_codes add column if not exists close_mins integer;
alter table public.saturday_codes add column if not exists close_at timestamptz;
alter table public.saturday_codes add column if not exists close_show boolean not null default true;
alter table public.saturday_codes add column if not exists close_note text;
alter table public.saturday_codes add column if not exists close_note_ar text;
alter table public.saturday_codes drop constraint if exists saturday_codes_close;
alter table public.saturday_codes add constraint saturday_codes_close check (
      (close_mode is null or close_mode in ('weekly', 'before', 'at'))
  and (close_dow is null or close_dow between 0 and 6)
  and (close_mins is null or close_mins between 1 and 43200)
  and (close_mode is distinct from 'weekly' or (close_dow is not null and close_time is not null))
  and (close_mode is distinct from 'before' or close_mins is not null)
  and (close_mode is distinct from 'at' or close_at is not null)
  and (close_note is null or length(close_note) <= 200)
  and (close_note_ar is null or length(close_note_ar) <= 200));
comment on column public.saturday_codes.close_mode is
  'When the code closes on each ride: null never; weekly = the last close_dow at close_time (Riyadh) at or before the ride starts; before = close_mins minutes before the ride starts; at = close_at on every ride (20261224190000).';
comment on column public.saturday_codes.close_show is
  'Riders are told the closing time on micromobility.sa/saturday; off: only that the code has closed (20261224190000).';
comment on column public.saturday_codes.close_note is
  'Staff''s own words the page adds once the code has closed (close_note_ar: in Arabic), 20261224190000.';

-- 2 ─────────────────────────────────────────────────────────────────────────
alter table public.saturday_code_rides add column if not exists own_close boolean not null default false;
alter table public.saturday_code_rides add column if not exists close_at timestamptz;
comment on column public.saturday_code_rides.close_at is
  'This ride''s own closing time for the code when own_close (null = it never closes on this ride); otherwise the list''s rule (20261224190000).';

-- 3 ─────────────────────────────────────────────────────────────────────────
create or replace function public._satcode_close_at(p_mode text, p_dow integer, p_time time without time zone,
                                                    p_mins integer, p_at timestamp with time zone,
                                                    p_starts timestamp with time zone)
 returns timestamp with time zone
 language plpgsql
 stable
 set search_path to 'public'
as $function$
declare loc timestamp; cand timestamp;
begin
  if p_mode = 'at' then
    return p_at;
  end if;
  if p_starts is null then
    return null;
  end if;
  if p_mode = 'before' and p_mins is not null then
    return p_starts - make_interval(mins => p_mins);
  end if;
  if p_mode = 'weekly' and p_dow is not null and p_time is not null then
    -- The last such weekday and hour at or before the ride starts, on Riyadh's clock (no summer time there).
    loc := p_starts at time zone 'Asia/Riyadh';
    cand := date_trunc('day', loc) - make_interval(days => ((extract(dow from loc)::int - p_dow + 7) % 7)) + p_time;
    if cand > loc then
      cand := cand - interval '7 days';
    end if;
    return cand at time zone 'Asia/Riyadh';
  end if;
  return null;
end $function$;
revoke all on function public._satcode_close_at(text, integer, time without time zone, integer,
                                                timestamp with time zone, timestamp with time zone)
  from public, anon, authenticated;

create or replace function public._satcode_closes(p_session text, p_code text)
 returns timestamp with time zone
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare _mode text; _dow integer; _time time; _mins integer; _at timestamptz; _found boolean;
        _own boolean; _rat timestamptz; s sessions%rowtype; _st timestamptz;
begin
  select k.close_mode, k.close_dow, k.close_time, k.close_mins, k.close_at, true
    into _mode, _dow, _time, _mins, _at, _found
    from saturday_codes k where k.code = p_code;
  if not coalesce(_found, false) then
    return null;
  end if;
  -- This ride's own time comes first (null there: the code never closes on this ride).
  select x.own_close, x.close_at into _own, _rat
    from saturday_code_rides x where x.session_id = p_session and x.code = p_code;
  if coalesce(_own, false) then
    return _rat;
  end if;
  if _mode is null then
    return null;
  end if;
  if _mode = 'at' then
    return _at;
  end if;
  select * into s from sessions x where x.id = p_session;
  if s.id is null then
    return null;
  end if;
  begin _st := (select w.starts_at from _session_window(s) w);
  exception when others then _st := null; end;
  return _satcode_close_at(_mode, _dow, _time, _mins, _at, _st);
end $function$;
revoke all on function public._satcode_closes(text, text) from public, anon, authenticated;

-- 4 ─────────────────────────────────────────────────────────────────────────
drop function if exists public.saturday_rides(text);
create or replace function public.saturday_rides(p_code text default null)
 returns table(session_id text, session_date text, day text, bike_slots text, meet_url text, title text, status text,
               opens_at timestamp with time zone, code_ok boolean, code_open boolean, code_fee numeric, code_theme text,
               code_closed boolean, code_closes_at timestamp with time zone, code_close_note text,
               code_close_note_ar text)
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare s sessions%rowtype; _code text := nullif(btrim(coalesce(p_code, '')), '');
        _c text; _on boolean; _pl integer; _ended boolean; _any boolean := false; _fbk boolean; _theme text;
        _cl timestamptz; _show boolean; _n1 text; _n2 text;
begin
  if _code is not null then
    if _satcode_locked() then
      raise exception 'RATE_LIMITED' using errcode = 'P0001';
    end if;
    if _code !~ '^[A-Za-z0-9_-]{3,40}$' then _code := '-'; end if;   -- matches nothing, and is counted
  end if;
  for s in
    select x.* from sessions x
     where x.event_kind = 'community' and coalesce(nullif(x.ride_kind, ''), 'saturday') = 'saturday'
       and x.required_tag_id is null and x.cancelled_at is null
       and coalesce(x.session_date, '') >= to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD')
       and (coalesce(x.status, '') in ('open', 'full')
            or (coalesce(x.status, '') = 'closed' and x.opens_at is not null and x.opens_at > now())
            /* a ride staff marked Full, no waitlist (closed, bike_slots._fbk) is listed too, so the page says Fully
               booked rather than that no ride is open; nothing books it (bug hunt 2026-11-18, form-saturday-0-5)
               (20261119000600) */
            or (coalesce(x.status, '') = 'closed' and (x.opens_at is null or x.opens_at <= now())
                and not coalesce(x.draft, false) and position('"_fbk"' in coalesce(x.bike_slots, '')) > 0))
     order by x.session_date, x.id
  loop
    begin _ended := (select w.ends_at from _session_window(s) w) <= now();
    exception when others then _ended := false; end;
    continue when coalesce(_ended, false);
    -- a closed ride comes here only marked Full, no waitlist (above); its mark is read whole (20261119000600)
    _fbk := false;
    if coalesce(s.status, '') = 'closed' and (s.opens_at is null or s.opens_at <= now()) then
      begin _fbk := coalesce((nullif(btrim(coalesce(s.bike_slots, '')), '')::jsonb) ->> '_fbk', '') not in ('', '0', 'false');
      exception when others then _fbk := false; end;
      continue when not _fbk;
    end if;
    session_id := s.id; session_date := s.session_date; day := s.day; bike_slots := s.bike_slots::text;
    meet_url := s.meet_url; title := s.title; status := s.status; opens_at := s.opens_at;
    code_ok := null; code_open := null; code_fee := null; code_theme := null;
    code_closed := null; code_closes_at := null; code_close_note := null; code_close_note_ar := null;
    if _code is not null then
      select o.code, o.on_ride, o.places into _c, _on, _pl from _satcode_on(s.id, _code) o;
      code_ok := _c is not null and coalesce(_on, false);
      -- When the code closes on this ride (20261224190000): once closed it books nothing more here, though it is
      -- still a right code (code_ok), so the page says it has closed rather than that the code does not work.
      _cl := null;
      if code_ok then
        _cl := _satcode_closes(s.id, _c);
        code_closed := _cl is not null and _cl <= now();
      end if;
      code_open := code_ok and not _fbk and not coalesce(code_closed, false)
                   and (_pl is null or _satcode_live(s.id, _c) < _pl);
      -- What the code costs on this ride (null = free), shown once the code is typed (20261207140000).
      if code_ok then code_fee := _satcode_fee(s.id, _c); end if;
      -- The code's look on the page (20261222150000), only where the code is good; with it, what the page may say
      -- of the closing: the time unless staff hid it, and staff's own words once it has closed (20261224190000).
      if code_ok then
        select k.theme, k.close_show, k.close_note, k.close_note_ar into _theme, _show, _n1, _n2
          from saturday_codes k where k.code = _c;
        code_theme := _theme;
        if _cl is not null and coalesce(_show, true) then code_closes_at := _cl; end if;
        if code_closed then
          code_close_note := nullif(btrim(coalesce(_n1, '')), '');
          code_close_note_ar := nullif(btrim(coalesce(_n2, '')), '');
        end if;
      end if;
      _any := _any or code_ok;
    end if;
    return next;
  end loop;
  -- A code good on no ride counts against the address (a right one never does).
  if _code is not null and not _any then
    perform _ip_gate('satcode', 30, interval '10 minutes');
  end if;
end $function$;

revoke all on function public.saturday_rides(text) from public;
grant execute on function public.saturday_rides(text) to anon, authenticated;

-- 5 ─────────────────────────────────────────────────────────────────────────
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.saturday_book(text,text,text,text,jsonb)'::regprocedure);
  if position('(20261224190000)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$  if _pl is not null and _satcode_live(s.id, _c) >= _pl then$a$,
$b$  -- The code has closed on this ride (20261224190000): a right code, so it is answered as a row and not metered.
  if coalesce(_satcode_closes(s.id, _c) <= now(), false) then
    id := null; queue_num := null; status := null; refused := 'CODE_CLOSED';
    return next;
    return;
  end if;
  if _pl is not null and _satcode_live(s.id, _c) >= _pl then$b$);
  execute d;
end $do$;

do $chk$
begin
  if not (select p.prosecdef from pg_proc p where p.oid = 'public.saturday_book(text,text,text,text,jsonb)'::regprocedure) then
    raise exception 'saturday_book lost SECURITY DEFINER';
  end if;
  if position('CODE_CLOSED' in pg_get_functiondef('public.saturday_book(text,text,text,text,jsonb)'::regprocedure)) = 0 then
    raise exception 'saturday_book was not patched';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261224190000', 'saturday_code_close') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   (select count(*) = 8 from information_schema.columns where table_schema = 'public' and table_name = 'saturday_codes'
--      and column_name in ('close_mode', 'close_dow', 'close_time', 'close_mins', 'close_at', 'close_show', 'close_note', 'close_note_ar')) as code_cols,
--   (select count(*) = 2 from information_schema.columns where table_schema = 'public' and table_name = 'saturday_code_rides'
--      and column_name in ('own_close', 'close_at')) as ride_cols,
--   exists (select 1 from pg_constraint where conname = 'saturday_codes_close') as rule_check,
--   exists (select 1 from pg_proc p where p.proname = 'saturday_rides' and pg_get_function_result(p.oid) like '%code_closes_at timestamp with time zone%') as rides_close,
--   (select p.prosecdef and p.proconfig::text like '%search_path%' from pg_proc p where p.proname = 'saturday_rides') as rides_definer,
--   (select p.prosecdef and p.proconfig::text like '%search_path%' from pg_proc p where p.proname = 'saturday_book') as book_definer,
--   (select p.prosecdef and p.proconfig::text like '%search_path%' from pg_proc p where p.proname = '_satcode_closes') as closes_definer,
--   position('(20261224190000)' in pg_get_functiondef('public.saturday_book(text,text,text,text,jsonb)'::regprocedure)) > 0 as book_patched,
--   has_function_privilege('anon', 'public.saturday_rides(text)', 'execute') as anon_rides,
--   has_function_privilege('anon', 'public.saturday_book(text,text,text,text,jsonb)', 'execute') as anon_book,
--   not has_function_privilege('anon', 'public._satcode_closes(text,text)', 'execute') as closes_hidden,
--   not has_function_privilege('anon', 'public._satcode_close_at(text,integer,time without time zone,integer,timestamp with time zone,timestamp with time zone)', 'execute') as rule_hidden,
--   public._satcode_close_at('weekly', 4, '23:59', null, null, '2026-12-26 06:00+03') = '2026-12-24 23:59+03' as thursday,
--   exists (select 1 from supabase_migrations.schema_migrations
--            where version = '20261224190000' and name = 'saturday_code_close') as ledger;

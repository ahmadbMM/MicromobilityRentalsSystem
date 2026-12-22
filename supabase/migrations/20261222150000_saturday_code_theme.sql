-- ============================================================================
-- A Saturday ride code can carry a partner's look for micromobility.sa/saturday (the user, 2026-12-22: "theme the
-- /saturday website as imc theme whenever the code is used", for IMC's ride code).
--
-- 1. saturday_codes.theme: the look the page takes once the code is accepted (null = MicroMobility's own). The page
--    knows each look by name ('imc': IMC's blue and logo); the code itself never has to be in the public website.
-- 2. IMC's code was given 'imc' by hand on staging and production when this was applied; this public file never names a
--    code (a code is a ticket), so it sets no code's look.
-- 3. saturday_rides gains code_theme: the code's look on each ride the typed code is good on (null otherwise, and
--    always null with no code). Its result changes shape, so it is dropped and made again from the live definition
--    of 20261207140000 (md5 of the body checked below); grants as before. saturday_book is untouched.
--
-- Rollback: drop function saturday_rides(text) and create it as 20261207140000 has it;
-- alter table saturday_codes drop column theme.
-- Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare m text;
begin
  select md5(p.prosrc) into m from pg_proc p where p.oid = 'public.saturday_rides(text)'::regprocedure;
  if m <> 'f7944cfde5baaba8d498f4c58efe1d8c'
     and position('code_theme' in pg_get_functiondef('public.saturday_rides(text)'::regprocedure)) = 0 then
    raise exception 'saturday_rides changed since 2026-12-07 (md5 %): rebuild this file from the live definition', m;
  end if;
end $pre$;

-- 1 ─────────────────────────────────────────────────────────────────────────
alter table public.saturday_codes add column if not exists theme text
  check (theme is null or theme ~ '^[a-z0-9-]{1,20}$');
comment on column public.saturday_codes.theme is
  'The look micromobility.sa/saturday takes once this code is accepted (null = MicroMobility''s own; imc = IMC), 20261222150000.';

-- 3 ─────────────────────────────────────────────────────────────────────────
drop function if exists public.saturday_rides(text);
create or replace function public.saturday_rides(p_code text default null)
 returns table(session_id text, session_date text, day text, bike_slots text, meet_url text, title text, status text,
               opens_at timestamp with time zone, code_ok boolean, code_open boolean, code_fee numeric, code_theme text)
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare s sessions%rowtype; _code text := nullif(btrim(coalesce(p_code, '')), '');
        _c text; _on boolean; _pl integer; _ended boolean; _any boolean := false; _fbk boolean; _theme text;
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
    if _code is not null then
      select o.code, o.on_ride, o.places into _c, _on, _pl from _satcode_on(s.id, _code) o;
      code_ok := _c is not null and coalesce(_on, false);
      code_open := code_ok and not _fbk and (_pl is null or _satcode_live(s.id, _c) < _pl);
      -- What the code costs on this ride (null = free), shown once the code is typed (20261207140000).
      if code_ok then code_fee := _satcode_fee(s.id, _c); end if;
      -- The code's look on the page (20261222150000), only where the code is good.
      if code_ok then
        select k.theme into _theme from saturday_codes k where k.code = _c;
        code_theme := _theme;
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

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222150000', 'saturday_code_theme') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'saturday_codes' and column_name = 'theme') as theme_col,
--   exists (select 1 from pg_proc p where p.proname = 'saturday_rides' and pg_get_function_result(p.oid) like '%code_theme text%') as rides_theme,
--   (select p.prosecdef and p.proconfig::text like '%search_path%' from pg_proc p where p.proname = 'saturday_rides') as definer,
--   has_function_privilege('anon', 'public.saturday_rides(text)', 'execute') as anon_rides,
--   exists (select 1 from supabase_migrations.schema_migrations
--            where version = '20261222150000' and name = 'saturday_code_theme') as ledger;

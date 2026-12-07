-- ============================================================================
-- Saturday ride codes can cost money (the user, 2026-12-07: "on saturday ride codes add the ability to show a certain
-- cost and amount of money to be paid for the saturday ride for certain codes we add make it a switch and if the switch
-- wasnt turned on this means its free, show the amount of money after the the code has been written").
--
-- The user's answers, the same day: the amount is SHOWN only (nothing is recorded as owed on the booking, and the
-- price trigger still makes a Saturday booking free); the list gives each code an amount and each ride can change it
-- (as with places); a rider who brings their own bike pays it too.
--
-- 1. saturday_codes.fee: what the code costs on every ride (SAR, null = free: the switch off).
-- 2. saturday_code_rides.own_fee / fee: this ride's own amount (own_fee true: fee is this ride's, null = free here).
-- 2b. saturday_codes.logo: the code's tag (the user, the same day: "add the ability to create tags for new codes to show
--     them on their booking by the code, the new micromobilityxinterval code use the attached image as the tag"): a
--     small picture staff upload in Edit codes (a data: URL, PNG/JPEG/WebP, at most 60,000 characters), drawn beside
--     the code's name on each booking that came with it (staff only). MICROMOBILITYXINTERVAL is given the Interval
--     Plus logo (373 x 64 PNG), unless staff gave it one first.
-- 3. _satcode_fee(ride, code): the amount on one ride (null = free).
-- 4. saturday_rides gains code_fee: the amount on each ride the typed code is good on (null = free, or no code).
--    Its result changes shape, so it is dropped and made again, from the live definition of 20261119000600
--    (md5 of the body checked below); grants as before. saturday_book is untouched.
--
-- Rollback: alter table saturday_codes drop column logo; drop function saturday_rides(text) and create it as 20261119000600 has it; drop function _satcode_fee;
-- alter table saturday_code_rides drop column fee, drop column own_fee; alter table saturday_codes drop column fee.
-- Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare m text;
begin
  select md5(p.prosrc) into m from pg_proc p where p.oid = 'public.saturday_rides(text)'::regprocedure;
  if m <> '398762bac064e4f114ae91fdab3a6033'
     and position('code_fee' in pg_get_functiondef('public.saturday_rides(text)'::regprocedure)) = 0 then
    raise exception 'saturday_rides changed since 2026-11-19 (md5 %): rebuild this file from the live definition', m;
  end if;
end $pre$;

-- 1 ─────────────────────────────────────────────────────────────────────────
alter table public.saturday_codes add column if not exists fee numeric(8,2)
  check (fee is null or (fee > 0 and fee <= 5000));
comment on column public.saturday_codes.fee is
  'What a booking with this code costs on every ride, in SAR; null = free (20261207140000). Shown to the rider only.';

-- 2 ─────────────────────────────────────────────────────────────────────────
alter table public.saturday_code_rides add column if not exists own_fee boolean not null default false;
alter table public.saturday_code_rides add column if not exists fee numeric(8,2)
  check (fee is null or (fee > 0 and fee <= 5000));
comment on column public.saturday_code_rides.fee is
  'This ride''s own amount for the code when own_fee (null = free here); otherwise the list''s (20261207140000).';

-- 2b ────────────────────────────────────────────────────────────────────────
alter table public.saturday_codes add column if not exists logo text
  check (logo is null or (logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$' and length(logo) <= 60000));
comment on column public.saturday_codes.logo is
  'The code''s tag picture (data: URL), shown beside its name on its bookings (20261207140000).';
update public.saturday_codes set logo = 'data:image/png;base64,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'
 where code = 'MICROMOBILITYXINTERVAL' and logo is null;

-- 3 ─────────────────────────────────────────────────────────────────────────
create or replace function public._satcode_fee(p_session text, p_code text)
 returns numeric
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select case when coalesce(r.own_fee, false) then r.fee else c.fee end
    from saturday_codes c
    left join saturday_code_rides r on r.code = c.code and r.session_id = p_session
   where c.code = p_code
$function$;
revoke all on function public._satcode_fee(text, text) from public, anon, authenticated;

-- 4 ─────────────────────────────────────────────────────────────────────────
drop function if exists public.saturday_rides(text);
create or replace function public.saturday_rides(p_code text default null)
 returns table(session_id text, session_date text, day text, bike_slots text, meet_url text, title text,
               status text, opens_at timestamptz, code_ok boolean, code_open boolean, code_fee numeric)
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare s sessions%rowtype; _code text := nullif(btrim(coalesce(p_code, '')), '');
        _c text; _on boolean; _pl integer; _ended boolean; _any boolean := false; _fbk boolean;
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
    code_ok := null; code_open := null; code_fee := null;
    if _code is not null then
      select o.code, o.on_ride, o.places into _c, _on, _pl from _satcode_on(s.id, _code) o;
      code_ok := _c is not null and coalesce(_on, false);
      code_open := code_ok and not _fbk and (_pl is null or _satcode_live(s.id, _c) < _pl);
      -- What the code costs on this ride (null = free), shown once the code is typed (20261207140000).
      if code_ok then code_fee := _satcode_fee(s.id, _c); end if;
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
values ('20261207140000', 'saturday_code_fee') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'saturday_codes' and column_name = 'fee') as code_fee,
--   exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'saturday_code_rides' and column_name = 'own_fee') as ride_fee,
--   (select logo like 'data:image/png;base64,%' from saturday_codes where code = 'MICROMOBILITYXINTERVAL') is not false as interval_tag,
--   exists (select 1 from pg_proc p where p.proname = 'saturday_rides' and pg_get_function_result(p.oid) like '%code_fee numeric%') as rides_fee,
--   (select p.prosecdef and p.proconfig::text like '%search_path%' from pg_proc p where p.proname = 'saturday_rides') as definer,
--   has_function_privilege('anon', 'public.saturday_rides(text)', 'execute') as anon_rides,
--   not has_function_privilege('anon', 'public._satcode_fee(text,text)', 'execute') as fee_hidden,
--   exists (select 1 from supabase_migrations.schema_migrations
--            where version = '20261207140000' and name = 'saturday_code_fee') as ledger;

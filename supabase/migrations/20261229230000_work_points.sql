-- Work points (the user, 2026-12-29: "for every 5 hours of volunteering/part time work give 50% off a bike on open sports
-- day or petromin wednesday or wednesday community ride, or any ride that has a bike for 57.5 and 75 and for 10 hours of
-- volunteering/work make it redeemable from their linked account", "they act as points for 5 hours its 50% discount and for
-- 10 hours its 100% discount"; picks: hours from today only; the free ride an event gives its volunteers stays as it is,
-- and that event's hours give points too).
--
--   * One hour = one point. A rider account earns the volunteering hours on it (volunteer_hours) and the part-time hours of
--     the staff account linked to it (staff.customer_id -> part_timer_shifts), each dated on or after the start date.
--   * The rider redeems points for a personal one-use code (WP-XXXXXXXX): promo_codes.work_hours says how many points it
--     cost. A code nobody used by its last day, or one staff switch off unused, gives its points back: nothing is stored but
--     the code, and the balance is always earned less spent (_wpt_left).
--   * The code pays for our own Road, Hybrid, Mountain, Kids or Any bike at its bike fare, on any ride that has one; never
--     Carbon, never a seat with its own price (_wpt_code_guard, the blood codes' shape).
--   * The rule is admins' own, in Settings > Business (staff_options 'biz' through staff_set_biz): work_on, work_half_h,
--     work_half_pct, work_full_h, work_full_pct, work_days, work_from. Unset reads as on, 5, 50, 10, 100, 30, 2026-12-29.
--
-- To undo: drop trigger queue_entries_work_code on public.queue_entries; drop function public._wpt_code_guard(),
--   public.customer_work_redeem(text, text, integer), public.customer_work_points(text, text), public._wpt_left(text, date, date),
--   public._wpt_conf(); alter table public.promo_codes drop column work_hours;   (a code given stays, as a plain personal code)
begin;

alter table public.promo_codes add column if not exists work_hours numeric(6,2);
alter table public.promo_codes drop constraint if exists promo_codes_work_hours_chk;
alter table public.promo_codes add constraint promo_codes_work_hours_chk check (work_hours is null or work_hours > 0);
comment on column public.promo_codes.work_hours is
  'The work points this code cost (WP- codes, customer_work_redeem, 20261229230000); unused past its last day, they are the rider''s again.';
create index if not exists promo_codes_work_customer on public.promo_codes (customer_id) where work_hours is not null;

create or replace function public._wpt_conf(out on_ boolean, out h1 integer, out p1 integer, out h2 integer, out p2 integer, out days integer, out from_ date)
 returns record
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(b ->> 'work_on', '') <> 'false',
         case when jsonb_typeof(b -> 'work_half_h') = 'number' then least(greatest((b ->> 'work_half_h')::numeric, 1), 500)::int else 5 end,
         case when jsonb_typeof(b -> 'work_half_pct') = 'number' then least(greatest((b ->> 'work_half_pct')::numeric, 1), 100)::int else 50 end,
         case when jsonb_typeof(b -> 'work_full_h') = 'number' then least(greatest((b ->> 'work_full_h')::numeric, 1), 500)::int else 10 end,
         case when jsonb_typeof(b -> 'work_full_pct') = 'number' then least(greatest((b ->> 'work_full_pct')::numeric, 1), 100)::int else 100 end,
         case when jsonb_typeof(b -> 'work_days') = 'number' then least(greatest((b ->> 'work_days')::numeric, 1), 365)::int else 30 end,
         coalesce(_safe_date(b ->> 'work_from'), date '2026-12-29')
    from (select coalesce((select o.items::jsonb from staff_options o where o.key = 'biz'), '{}'::jsonb) as b) x
$function$;
revoke all on function public._wpt_conf() from public, anon, authenticated;

-- Points left: hours earned since p_from, less the codes used or still open. Below zero when hours were taken back after.
create or replace function public._wpt_left(p_cust text, p_from date, p_today date)
 returns numeric
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce((select sum(h.hours) from volunteer_hours h
                    where h.customer_id = p_cust and h.voided_at is null and h.worked_on >= p_from), 0)
       + coalesce((select sum(w.hours) from staff s join part_timer_shifts w on w.part_timer_id = s.user_id
                    where s.customer_id is not null and _cust_root(s.customer_id) = p_cust and w.work_date >= p_from), 0)
       - coalesce((select sum(c.work_hours) from promo_codes c
                    where c.customer_id = p_cust and c.work_hours is not null
                      and (coalesce(c.uses, 0) > 0 or (c.active and c.expires_at >= p_today))), 0)
$function$;
revoke all on function public._wpt_left(text, date, date) from public, anon, authenticated;

-- What the rider's Volunteering page, the event picker and the bike step read. show: this account volunteers or works part
-- time (or still holds a code); pt: it works part time.
create or replace function public.customer_work_points(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare cf record; _td date := (now() at time zone 'Asia/Riyadh')::date; _pt boolean; _vol boolean; _codes jsonb;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return null; end if;
  select * into cf from _wpt_conf();
  select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'pct', c.value, 'points', c.work_hours, 'expires_at', c.expires_at, 'used', false)
                            order by c.value desc, c.expires_at), '[]'::jsonb)
    into _codes
    from promo_codes c
   where c.customer_id = p_id and c.work_hours is not null and c.active and coalesce(c.uses, 0) = 0 and c.expires_at >= _td;
  _pt := exists (select 1 from staff s join part_timers p on p.user_id = s.user_id
                  where s.customer_id is not null and _cust_root(s.customer_id) = p_id and p.active and p.category = 'part_timer');
  _vol := exists (select 1 from volunteer_hours h where h.customer_id = p_id and h.voided_at is null)
          or exists (select 1 from volunteers v where v.customer_id = p_id and v.status = 'active')
          or exists (select 1 from staff s join part_timers p on p.user_id = s.user_id
                      where s.customer_id is not null and _cust_root(s.customer_id) = p_id and p.active);
  return jsonb_build_object(
    'on', cf.on_, 'pt', _pt,
    'show', (cf.on_ and (_pt or _vol)) or _codes <> '[]'::jsonb,
    'points', greatest(_wpt_left(p_id, cf.from_, _td), 0),
    'levels', case when cf.on_ then jsonb_build_array(jsonb_build_object('points', cf.h1, 'pct', cf.p1),
                                                      jsonb_build_object('points', cf.h2, 'pct', cf.p2)) else '[]'::jsonb end,
    'until', _td + cf.days,
    'codes', _codes);
end $function$;
revoke all on function public.customer_work_points(text, text) from public;
grant execute on function public.customer_work_points(text, text) to anon, authenticated;

create or replace function public.customer_work_redeem(p_id text, p_token text, p_points integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare cf record; _td date := (now() at time zone 'Asia/Riyadh')::date; _pct int; _code text; c promo_codes%rowtype;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'reason', 'auth'); end if;
  -- one redeem at a time for an account: two phones never spend the same points
  perform 1 from customers x where x.id = p_id for update;
  select * into cf from _wpt_conf();
  if not cf.on_ then return jsonb_build_object('ok', false, 'reason', 'off'); end if;
  _pct := case when p_points = cf.h1 then cf.p1 when p_points = cf.h2 then cf.p2 end;
  if _pct is null then return jsonb_build_object('ok', false, 'reason', 'changed'); end if;   -- an admin changed the rule meanwhile
  -- the same tap sent twice (an answer lost on the way) gives the code it already made
  select * into c from promo_codes x
   where x.customer_id = p_id and x.work_hours = p_points and x.value = _pct and x.active and coalesce(x.uses, 0) = 0
     and x.created_at::timestamptz > now() - interval '20 seconds'
   order by x.created_at desc limit 1;
  if found then return jsonb_build_object('ok', true, 'code', c.code, 'pct', c.value, 'expires_at', c.expires_at); end if;
  if _wpt_left(p_id, cf.from_, _td) < p_points then return jsonb_build_object('ok', false, 'reason', 'short'); end if;
  loop
    _code := 'WP-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
    exit when not exists (select 1 from promo_codes x where lower(x.code) = lower(_code));
  end loop;
  insert into promo_codes (id, code, kind, value, active, created_at, applies_to, expires_at, max_uses, uses, customer_id, work_hours)
  values (lower(_code), _code, 'percent', _pct, true, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
          null, _td + cf.days, 1, 0, p_id, p_points);
  return jsonb_build_object('ok', true, 'code', _code, 'pct', _pct, 'expires_at', _td + cf.days);
end $function$;
revoke all on function public.customer_work_redeem(text, text, integer) from public;
grant execute on function public.customer_work_redeem(text, text, integer) to anon, authenticated;

-- Where a WP- code pays: one of our own bikes at its bike fare. A free ride is the price trigger's: it drops the code there.
create or replace function public._wpt_code_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare s record; _f numeric;
begin
  if coalesce(new.promo_code, '') = '' or (select is_staff()) then return new; end if;
  if tg_op = 'UPDATE' and new.promo_code is not distinct from old.promo_code
     and new.type_preference is not distinct from old.type_preference
     and new.session_id is not distinct from old.session_id then
    return new;   -- nothing the code depends on changed (customer_booking_update names all three on every write)
  end if;
  if not exists (select 1 from promo_codes c where lower(c.code) = lower(new.promo_code) and c.work_hours is not null) then return new; end if;
  select x.event_kind, x.paid_ride, x.ride_kind into s from sessions x where x.id = new.session_id;
  if coalesce(s.event_kind, '') = 'community' and not coalesce(s.paid_ride, false) then return new; end if;
  if coalesce(new.type_preference, '') = 'Own' then return new; end if;   -- an own bike is free: _promo_free_drop gives the code back
  _f := _fare_now(new.session_id, new.id, new.type_preference);
  if coalesce(new.type_preference, '') not in ('Road', 'Hybrid', 'Mountain', 'Kids', 'Any')
     or _f is distinct from _booking_fare(new.id, coalesce(s.ride_kind, ''), new.type_preference) then
    raise exception 'This code is valid on a Road, Hybrid, Mountain or Kids bike only.' using errcode = 'P0001', detail = 'WORK_CODE_BIKE';
  end if;
  return new;
end $function$;
revoke all on function public._wpt_code_guard() from public, anon, authenticated;
drop trigger if exists queue_entries_work_code on public.queue_entries;
create trigger queue_entries_work_code before insert or update of promo_code, type_preference, session_id on public.queue_entries
  for each row execute function public._wpt_code_guard();

do $chk$
begin
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
               and p.proname in ('_wpt_conf', '_wpt_left', '_wpt_code_guard', 'customer_work_points', 'customer_work_redeem')
               and (not p.prosecdef or p.proconfig is null)) then
    raise exception 'a work points function lost SECURITY DEFINER or its search_path';
  end if;
  if has_function_privilege('anon', 'public._wpt_left(text,date,date)', 'execute') or has_function_privilege('authenticated', 'public._wpt_conf()', 'execute') then
    raise exception 'a work points helper is open to clients';
  end if;
  if not has_function_privilege('anon', 'public.customer_work_points(text,text)', 'execute')
     or not has_function_privilege('anon', 'public.customer_work_redeem(text,text,integer)', 'execute') then
    raise exception 'the work points calls have no client grant';
  end if;
  if public.customer_work_points('nobody', 'x') is not null then raise exception 'customer_work_points answered without a sign-in'; end if;
  if (public.customer_work_redeem('nobody', 'x', 5) ->> 'ok')::boolean then raise exception 'customer_work_redeem worked without a sign-in'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261229230000', 'work_points') on conflict (version) do nothing;
commit;

-- Check (read-only; expect on, 5, 50, 10, 100, 30, 2026-12-29, true, true):
-- select c.*, exists (select 1 from pg_trigger where tgname = 'queue_entries_work_code') as guard,
--        exists (select 1 from supabase_migrations.schema_migrations where version = '20261229230000') as ledger from public._wpt_conf() c;

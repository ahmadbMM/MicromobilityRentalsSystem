-- ============================================================================
-- KAUST Triathlon Transport: the bus has 15 seats (the user, 2026-12-02: "15 seats only"). The van has no cap.
-- Built on 20261202160000_ktri_transport (already applied on staging and production).
--   1. _kt_bus_cap(session): the cap, a session setting in bike_slots._bus (default 15); staff change it in the session
--      editor and the new session form ("Bus seats").
--   2. _kt_bus_check(session, entry): seats taken = live rows (not cancelled, removed or no-show) on the session with
--      kt_trans 'bus' or 'both', the row taking the seat left out; one more past the cap is refused with BUS_FULL. It
--      takes an advisory lock on the session first, so two riders never both take the last seat.
--   3. _kt_trans_price_trg (trg_enforce_booking_price_kb): a row newly taking a seat (insert, or an update that moves it
--      onto bus/both, back to live, or to another session) is checked; a row that already holds a seat keeps it (bus <->
--      both is fine; a change to van frees it); staff (is_staff()) may go over, as the other guards skip staff.
--   4. customer_set_kt_trans: the same check before the write, so the rider gets BUS_FULL as its own answer.
--   5. kt_bus_full(p_session) -> boolean (anon, authenticated): whether the bus is full, a yes or no for the app's option
--      step (riders are never told a count, the owner's rule).
-- _kt_trans_price_trg and customer_set_kt_trans are restated from 20261202160000 with the check added; SECURITY DEFINER
-- and the search_path are kept.
-- Undo: re-run sections 4 and 5 of 20261202160000_ktri_transport.sql; drop function public.kt_bus_full(text),
--       public._kt_bus_check(text,text), public._kt_bus_cap(text).
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- ── 1, 2, 5. The cap, the check and the app's yes or no ──────────────────────
create or replace function public._kt_bus_cap(p_session text)
 returns integer
 language sql
 stable
 set search_path to 'public'
as $function$
  select coalesce((select nullif(substring(coalesce(s.bike_slots::text, '') from '"_bus"\s*:\s*"?([0-9]{1,4})'), '')::int
                     from sessions s where s.id = p_session), 15)
$function$;
revoke all on function public._kt_bus_cap(text) from public, anon, authenticated;

-- Refuses (BUS_FULL) when one more seat on the bus would pass the cap. p_entry is the row taking the seat (left out of
-- the count). Takes the session's advisory lock first, so two riders never both take the last seat.
create or replace function public._kt_bus_check(p_session text, p_entry text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_n int;
begin
  perform pg_advisory_xact_lock(hashtext('ktbus:' || coalesce(p_session, '')));
  select count(*) into v_n
    from queue_entries q
   where q.session_id = p_session
     and q.id is distinct from p_entry
     and q.kt_trans in ('bus', 'both')
     and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow');
  if v_n >= _kt_bus_cap(p_session) then
    raise exception 'BUS_FULL' using errcode = 'P0001', detail = 'BUS_FULL', hint = 'The bus is full. The van still takes bikes.';
  end if;
end $function$;
revoke all on function public._kt_bus_check(text, text) from public, anon, authenticated;

-- Yes or no for the app's option step: no count is ever said to a rider.
create or replace function public.kt_bus_full(p_session text)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select coalesce((
    select (select count(*) from queue_entries q
             where q.session_id = s.id and q.kt_trans in ('bus', 'both')
               and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')) >= _kt_bus_cap(s.id)
      from sessions s where s.id = p_session and coalesce(s.ride_kind, '') = 'ktbus'), false)
$function$;
revoke all on function public.kt_bus_full(text) from public;
grant execute on function public.kt_bus_full(text) to anon, authenticated;

-- ── 3. The price trigger checks the bus's seats ───────────────────────────────
create or replace function public._kt_trans_price_trg()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_rk text; v_staff boolean;
begin
  select coalesce(s.ride_kind, '') into v_rk from sessions s where s.id = new.session_id;
  if coalesce(v_rk, '') <> 'ktbus' then
    if new.kt_trans is not null then new.kt_trans := null; end if;   -- the option belongs to a ktbus place alone
    return new;
  end if;
  v_staff := coalesce((select is_staff()), false);
  if not v_staff and coalesce(new.promo_code, '') <> '' then new.promo_code := null; end if;   -- no codes on the transport
  -- the bus's seats (bike_slots._bus, 15): a row newly taking a seat is checked; one that holds a seat keeps it; staff may go over
  if not v_staff and new.kt_trans in ('bus', 'both') and coalesce(new.status, '') not in ('cancelled', 'removed', 'noshow') then
    if tg_op = 'INSERT' then
      perform _kt_bus_check(new.session_id, new.id);
    elsif coalesce(old.kt_trans, '') not in ('bus', 'both') or coalesce(old.status, '') in ('cancelled', 'removed', 'noshow')
          or old.session_id is distinct from new.session_id then
      perform _kt_bus_check(new.session_id, new.id);
    end if;
  end if;
  -- a paid row keeps what was paid; staff may re-price a row by hand while its option stays as it was
  if coalesce(new.paid, false) then return new; end if;
  if v_staff and tg_op = 'UPDATE' and new.kt_trans is not distinct from old.kt_trans then return new; end if;
  new.price := coalesce(_kt_trans_price(new.kt_trans), 0);
  return new;
end $function$;
revoke all on function public._kt_trans_price_trg() from public, anon, authenticated;

-- ── 4. The rider's option: BUS_FULL as its own answer ─────────────────────────
create or replace function public.customer_set_kt_trans(p_id text, p_token text, p_entry text, p_opt text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  v_o text := lower(btrim(coalesce(p_opt, '')));
  x record;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    raise exception 'DENIED' using errcode = '42501';
  end if;
  if v_o not in ('bus', 'van', 'both') then
    raise exception 'BAD_OPT' using errcode = '22023', detail = 'BAD_OPT';
  end if;
  select q.id, q.paid, q.pay_method, q.status, q.kt_trans, q.session_id, coalesce(s.ride_kind, '') as rk into x
    from queue_entries q join sessions s on s.id = q.session_id
   where q.id = p_entry and q.customer_id = p_id
   for update of q;
  if not found or x.rk <> 'ktbus' or coalesce(x.status, '') in ('cancelled', 'removed', 'noshow', 'done') then
    raise exception 'NOT_KTBUS' using errcode = 'P0001', detail = 'NOT_KTBUS';
  end if;
  if not exists (select 1 from customer_tags ct join tags tg on tg.id = ct.tag_id
                  where ct.customer_id = p_id and lower(tg.slug) = 'saturday'
                    and _ctag_active(ct.starts_at, ct.expires_at)) then
    raise exception 'NOT_MEMBER' using errcode = 'P0001', detail = 'NOT_MEMBER';
  end if;
  if coalesce(x.paid, false) then
    raise exception 'PAID' using errcode = 'P0001', detail = 'PAID';
  end if;
  -- a seat on the bus, when the row does not hold one yet (the trigger checks again under the same lock)
  if v_o in ('bus', 'both') and coalesce(x.kt_trans, '') not in ('bus', 'both') then
    perform _kt_bus_check(x.session_id, p_entry);
  end if;
  update queue_entries set kt_trans = v_o where id = p_entry;   -- the price follows (trg_enforce_booking_price_kb)
  return (select jsonb_build_object('ok', true, 'kt_trans', q.kt_trans, 'price', q.price) from queue_entries q where q.id = p_entry);
end $function$;
revoke all on function public.customer_set_kt_trans(text, text, text, text) from public;
grant execute on function public.customer_set_kt_trans(text, text, text, text) to anon, authenticated;

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['_kt_bus_check','kt_bus_full','_kt_trans_price_trg','customer_set_kt_trans'] loop
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  foreach f in array array['_kt_trans_price_trg','customer_set_kt_trans'] loop
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f
                     and p.prosrc like '%_kt_bus_check%') then
      raise exception '% does not check the bus seats', f;
    end if;
  end loop;
  if not has_function_privilege('anon', 'public.kt_bus_full(text)', 'execute')
     or not has_function_privilege('authenticated', 'public.kt_bus_full(text)', 'execute') then
    raise exception 'kt_bus_full is not callable by the app';
  end if;
  if has_function_privilege('anon', 'public._kt_bus_check(text,text)', 'execute')
     or has_function_privilege('anon', 'public._kt_bus_cap(text)', 'execute')
     or has_function_privilege('anon', 'public._kt_trans_price_trg()', 'execute') then
    raise exception 'a bus seat helper is executable by a client';
  end if;
  if not has_function_privilege('anon', 'public.customer_set_kt_trans(text,text,text,text)', 'execute') then
    raise exception 'customer_set_kt_trans is not callable by the app';
  end if;
  if public._kt_bus_cap('no-such-session') <> 15 then
    raise exception '_kt_bus_cap does not default to 15';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_enforce_booking_price_kb'
                   and tgrelid = 'public.queue_entries'::regclass and not tgisinternal) then
    raise exception 'trg_enforce_booking_price_kb is missing';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261202190000', 'ktbus_bus_cap')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;

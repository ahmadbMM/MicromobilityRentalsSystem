-- ============================================================================
-- KAUST Triathlon Transport in two sessions, a bus and a bike van, 15 places each (the user, 2026-12-02: "the bus can
-- hold 15 and van can hold 15, add them as sessions in the staff panel and allow admins to modify on them and add
-- manually and do as they can do in other sessions"), and KAUST gate access on the booking's last step ("do you have
-- KAUST gate access either through the link when registering for the triathlon race or when booking the hotel?").
-- Built on 20261202160000, 20261202190000 and 20261202210000 (applied). Still: bus 100, van 50, both 120; members only;
-- the bus leaves Thursday 3 December 2026 at 5 PM.
--
--   1. Two ktbus sessions told apart by bike_slots._veh, 'bus' or 'van' (_kt_veh; no _veh reads as the bus). Each has
--      its own places (capacity / spots, 15), and staff run each as any other session.
--   2. queue_entries.kt_pair: a "both" booking is two rows, one on each session, each naming the other.
--      queue_entries.kt_gate: the rider's KAUST gate access answer (true / false / null = not asked).
--      queue_entries.kt_bike: whose bike goes on the van, 'own' or 'rented' (from MicroMobility) (the user: "when choosing
--      the van make sure to ask the customer if he owns a bike or was it rented from micromobility").
--   3. _kt_row_price(opt, veh): the bus session's rows cost bus 100 / both 120; the van session's van 50 / both 0 (the
--      pair is paid once, on its bus row). _fare_now and the price trigger read it.
--   4. _kt_trans_price_trg (trg_enforce_booking_price_kb), restated from 20261202190000: a row's option must suit its
--      session (bus session: bus or both; van session: van or both), else it is the session's own (so a staff add on the
--      van session is 'van'); the price follows the option and the session; the single-session bus cap check is gone
--      (each session's capacity is its own now). Staff may re-price by hand while the option stays, as before.
--   5. customer_book_kt_trans(p_id, p_token, p_bus, p_van, p_opt, p_gate, p_waiver, p_bike) -> jsonb {ok, entries:[{id,
--      session_id, kt_trans, price, queue_num, status}]}: the rider's whole transport booking in one call. Members only
--      (NOT_MEMBER), one live transport booking per account across the two sessions (ONE_PER_SESSION), under an advisory
--      lock on each session, no waitlist: a full session refuses (BUS_FULL / VAN_FULL). p_bike ('own' | 'rented') is
--      required for van and both (BIKE_REQUIRED) and written on every row made; a bus seat alone stores none. Each row is made by
--      customer_create_booking (the waiver, the session's checks and gates, the queue number), then given its option,
--      the pair and the gate answer.
--   6. kt_trans_full(p_bus, p_van) -> jsonb {bus, van}: yes or no for each (never a count, the owner's rule).
--   7. _kt_pair_follow: a pair moves together: the bus row paid (staff confirmed the transfer, or the desk) marks the van
--      row paid at 0, unpaid again unmarks it; either row cancelled or removed cancels the other.
--   8. customer_set_kt_gate(p_id, p_token, p_entry, p_yes) -> jsonb {ok, kt_gate}: the answer on the rider's own row and
--      its pair (from the ticket's "I have it now").
--   9. customer_set_kt_trans now refuses (NO_CHANGE): an option is not changed after booking (cancel and book again);
--      its grants stay. _kt_bus_cap, _kt_bus_check and kt_bus_full stay in the database, unused.
-- Safe before the app: no ktbus session exists yet (supabase/checks/ktri-transport-sessions-2026-12-03.sql makes both).
-- Undo: drop trigger trg_kt_pair_follow on public.queue_entries; drop function public._kt_pair_follow(),
--   public.customer_book_kt_trans(text,text,text,text,text,boolean,text,text), public.kt_trans_full(text,text),
--   public.customer_set_kt_gate(text,text,text,boolean), public._kt_row_price(text,text), public._kt_veh(text);
--   re-run _fare_now from 20261202160000, the trigger and customer_set_kt_trans from 20261202190000; drop columns
--   kt_pair, kt_gate, kt_bike.
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- ── 1, 2. The columns and the vehicle ─────────────────────────────────────────
alter table public.queue_entries add column if not exists kt_pair text;
alter table public.queue_entries add column if not exists kt_gate boolean;
alter table public.queue_entries add column if not exists kt_bike text;
alter table public.queue_entries drop constraint if exists queue_entries_kt_bike_chk;
alter table public.queue_entries add constraint queue_entries_kt_bike_chk check (kt_bike is null or kt_bike in ('own', 'rented'));
comment on column public.queue_entries.kt_bike is
  'KAUST Triathlon Transport: the bike on the van is the rider''s own (own) or rented from MicroMobility (rented) (20261202230000).';
comment on column public.queue_entries.kt_pair is
  'KAUST Triathlon Transport: the other row of a bus + van booking (each row names the other) (20261202230000).';
comment on column public.queue_entries.kt_gate is
  'KAUST Triathlon Transport: the rider has KAUST gate access (true), not yet (false), not asked (null) (20261202230000).';

create or replace function public._kt_veh(p_session text)
 returns text
 language sql
 stable
 set search_path to 'public'
as $function$
  select case when substring(coalesce((select s.bike_slots::text from sessions s where s.id = p_session), '')
                             from '"_veh"\s*:\s*"([a-z]+)"') = 'van' then 'van' else 'bus' end
$function$;
revoke all on function public._kt_veh(text) from public, anon, authenticated;

-- ── 3. The price of a row ─────────────────────────────────────────────────────
create or replace function public._kt_row_price(p_opt text, p_veh text)
 returns numeric
 language sql
 immutable
 set search_path to 'public'
as $function$
  select case when p_veh = 'van' then case p_opt when 'van' then 50::numeric when 'both' then 0::numeric end
              else case p_opt when 'bus' then 100::numeric when 'both' then 120::numeric end end
$function$;
revoke all on function public._kt_row_price(text, text) from public, anon, authenticated;

create or replace function public._fare_now(p_session_id text, p_entry_id text, p_type text)
 returns numeric
 language sql
 stable
 set search_path to 'public'
as $function$
  select case
    when coalesce(s.event_kind, '') = 'community' and not coalesce(s.paid_ride, false) then 0
    when coalesce(s.ride_kind, '') = 'ktbus'
      then coalesce((select _kt_row_price(q.kt_trans, _kt_veh(s.id)) from queue_entries q where q.id = p_entry_id),
                    least(greatest(coalesce(s.price, 0), 0), 5000))
    when coalesce(s.ride_kind, '') in ('event', 'vlap', 'arena', 'paint') then least(greatest(coalesce(s.price, 0), 0), 5000)
    else coalesce(_booking_fare(p_entry_id, coalesce(s.ride_kind, ''), p_type),
                  case when coalesce(p_type, '') = 'Own' then null
                       else (select max(price) from ride_prices) end)
  end
  from sessions s where s.id = p_session_id
$function$;
revoke all on function public._fare_now(text, text, text) from public, anon, authenticated;

-- ── 4. The price trigger ──────────────────────────────────────────────────────
create or replace function public._kt_trans_price_trg()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_rk text; v_staff boolean; v_veh text;
begin
  select coalesce(s.ride_kind, '') into v_rk from sessions s where s.id = new.session_id;
  if coalesce(v_rk, '') <> 'ktbus' then
    if new.kt_trans is not null then new.kt_trans := null; end if;   -- the option belongs to a ktbus place alone
    if new.kt_pair is not null then new.kt_pair := null; end if;
    return new;
  end if;
  v_staff := coalesce((select is_staff()), false);
  if not v_staff and coalesce(new.promo_code, '') <> '' then new.promo_code := null; end if;   -- no codes on the transport
  -- the option suits the session: the bus session's is bus or both, the van session's van or both (a staff add: its own)
  v_veh := _kt_veh(new.session_id);
  if new.kt_trans is null or new.kt_trans not in (v_veh, 'both') then new.kt_trans := v_veh; end if;
  if new.kt_trans <> 'both' and new.kt_pair is not null and not v_staff then new.kt_pair := null; end if;
  -- a paid row keeps what was paid; staff may re-price a row by hand while its option stays as it was
  if coalesce(new.paid, false) then return new; end if;
  if v_staff and tg_op = 'UPDATE' and new.kt_trans is not distinct from old.kt_trans then return new; end if;
  new.price := coalesce(_kt_row_price(new.kt_trans, v_veh), 0);
  return new;
end $function$;
revoke all on function public._kt_trans_price_trg() from public, anon, authenticated;

-- ── 5. The rider's booking, in one call ───────────────────────────────────────
create or replace function public.customer_book_kt_trans(p_id text, p_token text, p_bus text, p_van text, p_opt text,
                                                        p_gate boolean, p_waiver text default null, p_bike text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  v_o text := lower(btrim(coalesce(p_opt, '')));
  v_b text := nullif(lower(btrim(coalesce(p_bike, ''))), '');
  cust customers%rowtype;
  v_sids text[] := '{}';
  v_sid text; v_veh text; v_cap int; v_n int; v_id text; v_bus_id text; v_van_id text;
  r record; v_out jsonb := '[]'::jsonb;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    raise exception 'STALE_SESSION' using errcode = 'P0001';
  end if;
  if v_o not in ('bus', 'van', 'both') then
    raise exception 'BAD_OPT' using errcode = '22023', detail = 'BAD_OPT';
  end if;
  -- whose bike goes on the van: asked for van and both, never for a bus seat alone
  if v_o = 'bus' then v_b := null;
  elsif v_b is null or v_b not in ('own', 'rented') then
    raise exception 'BIKE_REQUIRED' using errcode = '22023', detail = 'BIKE_REQUIRED';
  end if;
  select * into cust from customers c where c.id = p_id;
  if not found then raise exception 'STALE_SESSION' using errcode = 'P0001'; end if;
  if not exists (select 1 from customer_tags ct join tags tg on tg.id = ct.tag_id
                  where ct.customer_id = p_id and lower(tg.slug) = 'saturday'
                    and _ctag_active(ct.starts_at, ct.expires_at)) then
    raise exception 'NOT_MEMBER' using errcode = 'P0001', detail = 'NOT_MEMBER';
  end if;
  if v_o in ('bus', 'both') then v_sids := v_sids || p_bus; end if;
  if v_o in ('van', 'both') then v_sids := v_sids || p_van; end if;
  -- each session: a ktbus session of the right vehicle; locked in one order, so two bookings take turns
  foreach v_sid in array (select array_agg(x order by x) from unnest(v_sids) x) loop
    if v_sid is null or not exists (select 1 from sessions s where s.id = v_sid and coalesce(s.ride_kind, '') = 'ktbus') then
      raise exception 'NOT_KTBUS' using errcode = 'P0001', detail = 'NOT_KTBUS';
    end if;
    perform pg_advisory_xact_lock(hashtext('ktbus:' || v_sid));
  end loop;
  if v_o in ('bus', 'both') and _kt_veh(p_bus) <> 'bus' or v_o in ('van', 'both') and _kt_veh(p_van) <> 'van' then
    raise exception 'NOT_KTBUS' using errcode = 'P0001', detail = 'NOT_KTBUS';
  end if;
  -- one live transport booking per account across the pair
  if exists (select 1 from queue_entries q where q.customer_id = p_id and q.session_id in (p_bus, p_van)
               and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')) then
    raise exception 'One transport booking per person.' using errcode = 'P0001', detail = 'ONE_PER_SESSION';
  end if;
  -- the places: each session's own (spots, else capacity); no waitlist
  foreach v_sid in array v_sids loop
    v_veh := _kt_veh(v_sid);
    select coalesce(s.spots, s.capacity, 15) into v_cap from sessions s where s.id = v_sid;
    select count(*) into v_n from queue_entries q
     where q.session_id = v_sid and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow', 'waitlist');
    if v_n >= v_cap then
      raise exception '%', case when v_veh = 'van' then 'VAN_FULL' else 'BUS_FULL' end
        using errcode = 'P0001', detail = case when v_veh = 'van' then 'VAN_FULL' else 'BUS_FULL' end;
    end if;
  end loop;
  -- each row as the app's own booking makes it (customer_create_booking: the waiver, the session's checks, the number)
  foreach v_sid in array v_sids loop
    v_veh := _kt_veh(v_sid);
    v_id := encode(gen_random_bytes(12), 'hex');
    begin
      select * into r from customer_create_booking(p_id, p_token, jsonb_build_array(jsonb_build_object(
        'id', v_id, 'session_id', v_sid, 'name', cust.name, 'phone', cust.phone, 'email', cust.email,
        'type_preference', 'None', 'waiver_version', p_waiver, 'seat_only', true)));
    exception when others then
      if sqlerrm like '%PLACE_GONE%' then
        raise exception '%', case when v_veh = 'van' then 'VAN_FULL' else 'BUS_FULL' end
          using errcode = 'P0001', detail = case when v_veh = 'van' then 'VAN_FULL' else 'BUS_FULL' end;
      end if;
      raise;
    end;
    if r.id is null or r.status = 'waitlist' then
      raise exception '%', case when v_veh = 'van' then 'VAN_FULL' else 'BUS_FULL' end
        using errcode = 'P0001', detail = case when v_veh = 'van' then 'VAN_FULL' else 'BUS_FULL' end;
    end if;
    if v_veh = 'van' then v_van_id := r.id; else v_bus_id := r.id; end if;
  end loop;
  update queue_entries q
     set kt_trans = v_o,
         kt_gate = p_gate,
         kt_bike = v_b,
         kt_pair = case when v_o = 'both' then case when q.id = v_bus_id then v_van_id else v_bus_id end end
   where q.id in (v_bus_id, v_van_id);
  select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'session_id', q.session_id, 'kt_trans', q.kt_trans,
                                               'kt_pair', q.kt_pair, 'kt_gate', q.kt_gate, 'kt_bike', q.kt_bike, 'price', q.price,
                                               'queue_num', q.queue_num, 'status', q.status)
                            order by case when q.id = v_bus_id then 0 else 1 end), '[]'::jsonb)
    into v_out from queue_entries q where q.id in (v_bus_id, v_van_id);
  return jsonb_build_object('ok', true, 'entries', v_out);
end $function$;
revoke all on function public.customer_book_kt_trans(text, text, text, text, text, boolean, text, text) from public;
grant execute on function public.customer_book_kt_trans(text, text, text, text, text, boolean, text, text) to anon, authenticated;

-- ── 6. Full or not, for the app (never a count) ───────────────────────────────
create or replace function public.kt_trans_full(p_bus text, p_van text)
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select jsonb_build_object(
    'bus', coalesce((select coalesce(s.status, '') <> 'open'
                            or (select count(*) from queue_entries q where q.session_id = s.id
                                  and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow', 'waitlist'))
                               >= coalesce(s.spots, s.capacity, 15)
                       from sessions s where s.id = p_bus and coalesce(s.ride_kind, '') = 'ktbus'), true),
    'van', coalesce((select coalesce(s.status, '') <> 'open'
                            or (select count(*) from queue_entries q where q.session_id = s.id
                                  and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow', 'waitlist'))
                               >= coalesce(s.spots, s.capacity, 15)
                       from sessions s where s.id = p_van and coalesce(s.ride_kind, '') = 'ktbus'), true))
$function$;
revoke all on function public.kt_trans_full(text, text) from public;
grant execute on function public.kt_trans_full(text, text) to anon, authenticated;

-- ── 7. A pair moves together ──────────────────────────────────────────────────
create or replace function public._kt_pair_follow()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.kt_pair is null or pg_trigger_depth() > 1 then return null; end if;
  -- the bus row carries the money: its payment (or its undoing) goes to the van row, at 0
  if _kt_veh(new.session_id) = 'bus' then
    if coalesce(new.paid, false) and not coalesce(old.paid, false) then
      update queue_entries set paid = true, pay_method = coalesce(new.pay_method, 'transfer'), price = 0, card_amount = null
       where id = new.kt_pair and not coalesce(paid, false);
    elsif coalesce(old.paid, false) and not coalesce(new.paid, false) then
      update queue_entries set paid = false, pay_method = null
       where id = new.kt_pair and coalesce(paid, false);
    end if;
  end if;
  -- either row cancelled or removed: the other goes with it
  if coalesce(new.status, '') in ('cancelled', 'removed') and coalesce(old.status, '') not in ('cancelled', 'removed') then
    update queue_entries set status = new.status, cancelled_at = new.cancelled_at, cancelled_by = new.cancelled_by
     where id = new.kt_pair and coalesce(status, '') not in ('cancelled', 'removed', 'done');
  end if;
  return null;
end $function$;
revoke all on function public._kt_pair_follow() from public, anon, authenticated;
drop trigger if exists trg_kt_pair_follow on public.queue_entries;
create trigger trg_kt_pair_follow
  after update of paid, status on public.queue_entries
  for each row execute function public._kt_pair_follow();

-- ── 8. The gate access answer, from the ticket ────────────────────────────────
create or replace function public.customer_set_kt_gate(p_id text, p_token text, p_entry text, p_yes boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare x record;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    raise exception 'DENIED' using errcode = '42501';
  end if;
  if p_yes is null then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'kt_gate';
  end if;
  select q.id, q.status, q.kt_pair, coalesce(s.ride_kind, '') as rk into x
    from queue_entries q join sessions s on s.id = q.session_id
   where q.id = p_entry and q.customer_id = p_id
   for update of q;
  if not found or x.rk <> 'ktbus' or coalesce(x.status, '') in ('cancelled', 'removed', 'noshow', 'done') then
    raise exception 'NOT_KTBUS' using errcode = 'P0001', detail = 'NOT_KTBUS';
  end if;
  update queue_entries set kt_gate = p_yes
   where customer_id = p_id and (id = p_entry or (x.kt_pair is not null and id = x.kt_pair));
  return jsonb_build_object('ok', true, 'kt_gate', p_yes);
end $function$;
revoke all on function public.customer_set_kt_gate(text, text, text, boolean) from public;
grant execute on function public.customer_set_kt_gate(text, text, text, boolean) to anon, authenticated;

-- ── 9. No change of option after booking ──────────────────────────────────────
create or replace function public.customer_set_kt_trans(p_id text, p_token text, p_entry text, p_opt text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
begin
  -- the option is chosen with the booking (customer_book_kt_trans, 20261202230000): cancel and book again to change it
  raise exception 'NO_CHANGE' using errcode = 'P0001', detail = 'NO_CHANGE';
end $function$;
revoke all on function public.customer_set_kt_trans(text, text, text, text) from public;
grant execute on function public.customer_set_kt_trans(text, text, text, text) to anon, authenticated;

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['_kt_trans_price_trg','customer_book_kt_trans','kt_trans_full','_kt_pair_follow',
                           'customer_set_kt_gate','customer_set_kt_trans'] loop
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  if public._kt_row_price('bus', 'bus') <> 100 or public._kt_row_price('both', 'bus') <> 120
     or public._kt_row_price('van', 'van') <> 50 or public._kt_row_price('both', 'van') <> 0 then
    raise exception 'the transport prices are not bus 100 / both 120 / van 50 / the van row of both 0';
  end if;
  if not has_function_privilege('anon', 'public.customer_book_kt_trans(text,text,text,text,text,boolean,text,text)', 'execute')
     or not has_function_privilege('anon', 'public.kt_trans_full(text,text)', 'execute')
     or not has_function_privilege('anon', 'public.customer_set_kt_gate(text,text,text,boolean)', 'execute') then
    raise exception 'a transport function is not callable by the app';
  end if;
  if has_function_privilege('anon', 'public._kt_row_price(text,text)', 'execute')
     or has_function_privilege('anon', 'public._kt_veh(text)', 'execute')
     or has_function_privilege('anon', 'public._kt_pair_follow()', 'execute')
     or has_function_privilege('anon', 'public._fare_now(text,text,text)', 'execute') then
    raise exception 'an internal transport function is executable by a client';
  end if;
  if (select count(*) from pg_trigger where tgrelid = 'public.queue_entries'::regclass and not tgisinternal
        and tgname in ('trg_enforce_booking_price_kb', 'trg_kt_pair_follow')) <> 2 then
    raise exception 'a transport trigger is missing';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries'
                   and column_name = 'kt_gate') or not exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = 'queue_entries' and column_name = 'kt_bike') or not exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = 'queue_entries' and column_name = 'kt_pair') then
    raise exception 'queue_entries.kt_gate, kt_bike or kt_pair is missing';
  end if;
  if position('PLACE_GONE' in pg_get_functiondef('public.customer_create_booking'::regproc)) = 0 then
    raise exception 'customer_create_booking lost the PLACE_GONE block customer_book_kt_trans leans on';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261202230000', 'ktbus_two_sessions')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;

-- ============================================================================
-- 20261225200000_bh25_db1.sql   (both databases: staging, then production)
-- Full review 2026-12-25, package db1: money, approvals and abuse. The database half of findings the app workers of the
-- 22-25 December round asked for.
--
-- What and why, per finding:
-- app52-3    A staff account could write queue_entries.price straight on the table (price 0 on any unpaid booking) and
--            skip the manager's limit staff_set_price asks for. New trigger trg_price_guard (BEFORE UPDATE OF price): a
--            write by a signed-in staff account that is not an admin and takes the booking below BOTH its old price and
--            what it costs by the rules (_price_by_rules: the ride's seat price or the type's fare, an employee's fare,
--            the bikes on it, its promo code, VIP / default payment, own bike, a Petromin visitor, the KAUST transport)
--            needs what staff_set_price asks for that shortfall: _mgr_ok('price', shortfall), else MANAGER_REQUIRED
--            (42501). Passing as before: a raise, a cut within the rules, a cut under the limit (or no limit set), on
--            the house (paid at 0: _house_guard's), an admin, a rider, the service role, cron, the SQL editor, a price
--            taken away (null: the fare again), and the same account putting back the price its own last change replaced
--            (the app's Undo). staff_set_price and staff_undo_checkin, which have judged the price themselves, say so
--            with the transaction-local flag mm.price_ok.
-- app66-5 / app-14#3   staff_void_receipt counted MM Team lines (nobody is charged for them) toward the manager's refund
--            limit; staff_refund_receipt and the app do not. The void leaves them out now.
-- app69-1 / app-15#2   Undoing a merge asked the PIN on the page only. staff_unmerge_customers gains p_op and p_approval
--            (derived from the live text) and asks _pin_ok_strict as staff_merge_customers does. The one-argument
--            function is dropped; a call with p_id alone reaches the new one and is refused PIN_REQUIRED once anyone on
--            the team has a PIN.
-- app53-3    _desk_return_one (Return all, Close out) stored every payment as card. A row may now say how (cash, card or
--            bank); anything else, or nothing, is card as before. Every answer carries 'how', which is how the app
--            knows this database takes it.
-- app43-1 / lens-roles#3   staff_clear_sign_in_lock asked for any staff account. It asks what
--            staff_set_customer_temp_password asks: an admin, or a manager / front desk with Forgot password edit.
-- app49-2    The PIN of somebody whose sign-in was switched off kept approving. staff_pin_approve, _pin_ok and _mgr_token
--            refuse a name that is a switched-off account's, unless a live account has the same name (_op_left).
-- app49-9    _staff_views_guard let a view-only account change team views of the sections it did not list. Applications
--            now ask People's edit right, Safety Bookings', Bikes Inventory's, the Marketplace's reports the
--            Marketplace's; the Store, Payments, the Marketplace and Lockers their own.
-- app63-2    A reward already given or cancelled cannot change status any more (trigger ambassador_redemptions_once).
-- wallet1-1 / srv-2#2  rider_lookup and petromin_invite_lookup refused a right number and mobile while the caller's address
--            was locked, and every Apple Wallet request shares one address. The lock is judged after the lookup and only
--            by a miss now, however many there were: no number of misses from one address refuses a right number again
--            (one visitor could have shut the door for every rider behind it). Against guessing, ten misses for one mobile
--            in ten minutes, from any address, lock that mobile (right or wrong, the same answer), and past twenty misses
--            from one address a miss is told to wait, as before.
-- mod7-1 / mod7-3   site_message_send counted refused and repeated sends, per address, for everybody together. A refused
--            or repeated message costs nothing now; a signed-in rider has five in ten minutes of their own (and 60 an
--            address); a visitor keeps five an address. The same words from another account on the same phone are a
--            message of their own.
-- srv-1#2    _push_drain_call sends x-drain-key when site_keys has a row named 'push-drain' (see "After applying"). No
--            row: the call is as it was. Push stays dormant.
-- app67-7    A shop till left open past midnight never counted the sales made after midnight (it closed "over", and the
--            next shop till "short"). _till_expected, till_close (p_night, last, default false) and till_counts.night:
--            only a caller that asks for it (the app of this same release) gets the new count, and that app shows the
--            database's own figure, so an old page and a new one each see and store one figure. With p_night a shop till
--            also takes the sales and no-ride wallet moves after midnight until it closes (or the next shop till opens),
--            and the next one leaves out what it took (till_sessions.night, written by the close).
-- NOT here, on purpose: app66-1 (till sales on the house: an owner decision).
--
-- Live text each patch expects (every one is patched in place from pg_get_functiondef; the anchors are code, never a
-- comment; the file stops with a message when an anchor is not there exactly as often as expected):
--   staff_set_price              20261005210000 (+ 20261009163000, 20261209210000 in place)
--   staff_undo_checkin           20261222230000 (+ 20261225100000 in place)
--   staff_void_receipt           20261028120200
--   staff_unmerge_customers      20261119000900 (+ 20261209230000, 20261222210500 in place)
--   _desk_return_one             20261111180000 (+ 20261222210300 in place)
--   staff_clear_sign_in_lock     20260930110000
--   staff_pin_approve            20260928200000;  _pin_ok 20261004100000 (+ 20261009163000, 20261222210100 in place);
--                                _mgr_token 20261009163000
--   _staff_views_guard           20261111180200
--   rider_lookup                 20261119000600;  petromin_invite_lookup 20261112234500 (+ 20261113150000 in place)
--   site_message_send            20261119000600
--   _push_drain_call             20261109160000
--   _till_expected, till_close, _till_count_stamp   20261119000700
-- New: _price_by_rules, _price_guard, _op_left, _amb_red_once, _key_gate, _till_ts, _till_took. New columns:
-- till_sessions.night, till_counts.night. No data is rewritten, nothing is deleted.
--
-- When to apply: AFTER the app of this release is live. The page live before it undoes a merge with p_id alone, which is
-- refused PIN_REQUIRED from here on (every other part works with either page).
--
-- After applying:
--   1. wallet1-1 / srv-2#2 (optional, the owner's secret): one row per key, as 20261225110000 says, for the booking app's
--      Pages project (its MM_SITE_KEY secret), so its pass requests are counted per visitor.
--   2. srv-1#2, only when push is switched on:
--        insert into public.site_keys (name, sha256) values ('push-drain', encode(extensions.gen_random_bytes(32), 'hex'))
--        on conflict (name) do nothing returning sha256;
--      and that same 64-letter value as PUSH_DRAIN_KEY in the Pages project. It is no Worker's key: nobody holds a text
--      whose hash it is.
--
-- Roll back: drop trigger trg_price_guard and ambassador_redemptions_once; for the rest the reverse replace of each step,
-- or the files named above again, in order. For staff_unmerge_customers, _till_expected and till_close drop the new
-- signature first.
-- Idempotent.
-- ============================================================================
begin;
set local lock_timeout = '5s';

drop function if exists pg_temp._bh25_sub(regprocedure, text, text, text);
drop function if exists pg_temp._bh25_rep(text, text, text, text, int);
-- An exact-text replacement in a text. Not the expected count: stop.
create function pg_temp._bh25_rep(p_fn text, d text, p_old text, p_new text, p_times int default 1)
returns text language plpgsql as $h$
declare n int := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
begin
  if n <> p_times then
    raise exception 'bh25_db1: % holds the old text % times, expected %: %', p_fn, n, p_times, left(btrim(p_old), 90);
  end if;
  return replace(d, p_old, p_new);
end $h$;
-- The same in a function's live definition; p_mark (code of the new text) already there: nothing to do.
create function pg_temp._bh25_sub(p_fn regprocedure, p_mark text, p_old text, p_new text)
returns void language plpgsql as $h$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_mark in d) > 0 then raise notice 'bh25_db1: % already has %', p_fn, p_mark; return; end if;
  execute pg_temp._bh25_rep(p_fn::text, d, p_old, p_new);
end $h$;

-- ── 1. app52-3: a price cut past the rules asks the manager, whoever writes it ─────────────────────────────────
-- What a booking costs by the rules, the lowest of the prices the desk may give it without asking: null when nothing says.
create or replace function public._price_by_rules(n public.queue_entries, p_old_code text)
 returns numeric
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare s record; k text; ty text := coalesce(n.type_preference, ''); f numeric; b numeric; dp numeric := 57.5; v numeric;
        c promo_codes%rowtype;
begin
  if ty = 'Own' or coalesce(n.pm_visitor, false) then return 0; end if;
  select coalesce(x.ride_kind, '') as kind, x.price into s from sessions x where x.id = n.session_id;
  if not found then return null; end if;
  k := s.kind;
  if _house_earned(n.customer_id, n.name, n.type_preference, n.session_id) then return 0; end if;
  if k = 'ktbus' then   -- by the option in this same write: _fare_now reads the row as it still is
    f := coalesce(_kt_row_price(n.kt_trans, _kt_veh(n.session_id)), greatest(coalesce(s.price, 0), 0));
  else
    f := _fare_now(n.session_id, n.id, n.type_preference);
  end if;
  if f is null then return null; end if;
  if f > 0 and k not in ('event', 'vlap', 'arena', 'paint', 'ktbus') then
    select (o.items ->> 'default_price')::numeric into v from staff_options o
     where o.key = 'biz' and jsonb_typeof(o.items -> 'default_price') = 'number';
    if v between 1 and 5000 then dp := v; end if;
    -- a booking with no type is priced as Any, or at the default fare
    if ty in ('', 'None') then f := least(f, dp, _booking_fare(n.id, k, 'Any')); end if;
    -- the bikes given to the rider, as the bike picker prices them; Road Carbon keeps its own fare on a Road bike
    if ty <> 'Road Carbon' and coalesce(n.assigned_bike_id::text, '') <> '' then
      begin
        select sum(case when x.slot in ('Road', 'Mountain', 'Hybrid') then coalesce(_booking_fare(n.id, k, x.slot), dp)
                        else coalesce(least(x.rental, _booking_fare(n.id, k, x.slot)), dp) end)
          into b
          from (select case when bk.type = 'Gravel' and bk.counts_as in ('Road', 'Hybrid') then bk.counts_as else bk.type end as slot,
                       bk.rental_price::numeric as rental
                  from bikes bk where bk.id = any (_bike_ids(n.assigned_bike_id))) x;
        f := least(f, b);
      exception when others then null;   -- a bike link nobody can read says nothing about the fare
      end;
    end if;
  end if;
  if coalesce(n.promo_code, '') <> '' then
    select * into c from promo_codes x where lower(x.code) = lower(n.promo_code) order by x.id limit 1;
    if c.id is not null and coalesce(c.active, false)
       and (c.customer_id is null or c.customer_id = n.customer_id)
       and (c.applies_to is null or c.applies_to = n.type_preference)
       -- a code put on in this very write must still be good; one the booking had keeps its discount past its last day
       and (lower(coalesce(p_old_code, '')) = lower(n.promo_code) or _promo_valid(n.promo_code, n.customer_id)) then
      f := case when c.kind = 'flat' then greatest(f - greatest(coalesce(c.value, 0), 0), 0)   -- all of a party's flat code on this row
                else greatest(round(f * (1 - least(greatest(coalesce(c.value, 0), 0), 100) / 100), 2), 0) end;
    end if;
  end if;
  return f;
end $function$;
revoke all on function public._price_by_rules(public.queue_entries, text) from public, anon, authenticated;

create or replace function public._price_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare base numeric; a record;
begin
  if new.price is null or new.price >= old.price then return new; end if;                     -- the fare again, or a raise
  if coalesce(new.paid, false) and new.price = 0 then return new; end if;                      -- on the house: _house_guard
  if coalesce(current_setting('mm.price_ok', true), '') = '1' then return new; end if;         -- staff_set_price, an undo of a check-in
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;                     -- a rider, the service role, cron
  if not is_staff() or is_admin() then return new; end if;
  base := least(old.price, _price_by_rules(new, old.promo_code));                              -- least() leaves a null out
  if base is null or base - new.price <= 0.005 then return new; end if;                        -- within the rules
  if _mgr_ok('price', base - new.price, null) then return new; end if;                         -- under the limit, or no limit
  -- the same account putting back what its own last change of this price replaced (the app's Undo)
  select x.actor, x.changed -> 'price' as p into a from audit_log x
   where x.tbl = 'queue_entries' and x.row_id = new.id::text and x.changed ? 'price'
   order by x.id desc limit 1;
  if found and a.actor = auth.uid() and (a.p ->> 'old')::numeric = new.price
     and (a.p ->> 'new')::numeric is not distinct from old.price then return new; end if;
  raise exception 'MANAGER_REQUIRED' using errcode = '42501',
    hint = 'A price cut over the limit in Settings > Business needs an approver: staff_set_price.';
end $function$;
revoke all on function public._price_guard() from public, anon, authenticated;

-- after trg_enforce_booking_price* and trg_house_guard (triggers fire in the order of their names)
drop trigger if exists trg_price_guard on public.queue_entries;
create trigger trg_price_guard before update of price on public.queue_entries
  for each row execute function public._price_guard();

-- the two that have judged the price themselves
select pg_temp._bh25_sub('public.staff_set_price(text,numeric,text,text)', 'mm.price_ok',
$o$update queue_entries set price = p_price where id = p_booking_id returning price into np;$o$,
$n$perform set_config('mm.price_ok', '1', true);   -- the PIN and the manager were asked above (bh25 db1, app52-3)
  update queue_entries set price = p_price where id = p_booking_id returning price into np;
  perform set_config('mm.price_ok', '', true);$n$);
do $u$
declare d text := pg_get_functiondef('public.staff_undo_checkin(text,uuid,text,text)'::regprocedure);
begin
  if position('mm.price_ok' in d) > 0 then raise notice 'bh25_db1: staff_undo_checkin already says it'; return; end if;
  d := pg_temp._bh25_rep('staff_undo_checkin', d,
$o$if v_house then perform set_config('mm.house_ok', '1', true); end if;$o$,
$n$if v_house then perform set_config('mm.house_ok', '1', true); end if;
      perform set_config('mm.price_ok', '1', true);   -- the price the record says it had before the check-in (bh25 db1, app52-3)$n$);
  d := pg_temp._bh25_rep('staff_undo_checkin', d,
$o$if v_house then perform set_config('mm.house_ok', '', true); end if;$o$,
$n$if v_house then perform set_config('mm.house_ok', '', true); end if;
      perform set_config('mm.price_ok', '', true);$n$);
  execute d;
end $u$;

-- ── 2. app66-5 / app-14#3: a void counts no MM Team line toward the limit ──────────────────────────────────────
select pg_temp._bh25_sub('public.staff_void_receipt(text,text,text,text,uuid)', 'c.pay is distinct from ''team''',
$o$and c.pay is distinct from 'house' and c.pay is distinct from 'refunded'$o$,
$n$and c.pay is distinct from 'house' and c.pay is distinct from 'team' and c.pay is distinct from 'refunded'$n$);

-- ── 3. app69-1 / app-15#2: undoing a merge asks the PIN here too ───────────────────────────────────────────────
do $m$
declare d text;
begin
  if to_regprocedure('public.staff_unmerge_customers(bigint,text,text)') is null then
    d := pg_get_functiondef('public.staff_unmerge_customers(bigint)'::regprocedure);
    d := pg_temp._bh25_rep('staff_unmerge_customers', d,
      'staff_unmerge_customers(p_id bigint)',
      'staff_unmerge_customers(p_id bigint, p_op text DEFAULT NULL::text, p_approval text DEFAULT NULL::text)');
    d := pg_temp._bh25_rep('staff_unmerge_customers', d,
$o$if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;$o$,
$n$if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if not _pin_ok_strict(p_op, p_approval) then raise exception 'PIN_REQUIRED' using errcode = '42501'; end if;   -- as the merge (bh25 db1, app69-1)$n$);
    drop function public.staff_unmerge_customers(bigint);   -- two that both take {p_id} would make that call fail
    execute d;
  end if;
  drop function if exists public.staff_unmerge_customers(bigint);
end $m$;
revoke all on function public.staff_unmerge_customers(bigint, text, text) from public, anon;
grant execute on function public.staff_unmerge_customers(bigint, text, text) to authenticated;

-- ── 4. app53-3: a bulk return stores how it was paid ───────────────────────────────────────────────────────────
do $r$
declare d text := pg_get_functiondef('public._desk_return_one(jsonb,text)'::regprocedure);
begin
  if position('x->>''how''' in d) > 0 then raise notice 'bh25_db1: _desk_return_one already takes how'; return; end if;
  d := pg_temp._bh25_rep('_desk_return_one', d, $o$pay_method = 'card'$o$,
$n$pay_method = case when x->>'how' in ('cash', 'card', 'bank') then x->>'how' else 'card' end$n$);
  -- every answer carries 'how' (null when nothing was marked paid): only a database that takes it says so (bh25 db1, app53-3)
  d := pg_temp._bh25_rep('_desk_return_one', d, $o$  return r;$o$,
$n$  r := coalesce(r, '{}'::jsonb) || jsonb_build_object('how', case when not coalesce((x->>'paid')::boolean, false) then null
                                          when x->>'how' in ('cash', 'card', 'bank') then x->>'how' else 'card' end);
  return r;$n$);
  execute d;
end $r$;

-- ── 5. app43-1 / lens-roles#3: clearing a rider's sign-in lock asks what setting their password asks ────────────
select pg_temp._bh25_sub('public.staff_clear_sign_in_lock(text)', 'ROLE_REFUSED',
$o$if not is_staff() then raise exception 'not allowed' using errcode = '42501'; end if;$o$,
$n$if not is_staff() then raise exception 'not allowed' using errcode = '42501'; end if;
  -- the gate of staff_set_customer_temp_password (bh25 db1, app43-1)
  if not (is_admin() or (_staff_mod('forgotpw', true)
          and exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null
                        and s.role in ('manager', 'frontdesk')))) then
    raise exception 'ROLE_REFUSED' using errcode = '42501';
  end if;$n$);

-- ── 6. app49-2: the PIN of a switched-off account approves nothing ─────────────────────────────────────────────
create or replace function public._op_left(p_name text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  -- an operator name that is a switched-off account's and no live account's; a name with no account is nobody's
  select coalesce(bool_and(s.disabled_at is not null), false)
    from staff s
   where nullif(btrim(coalesce(p_name, '')), '') is not null and lower(btrim(s.display_name)) = lower(btrim(p_name));
$function$;
revoke all on function public._op_left(text) from public, anon, authenticated;

select pg_temp._bh25_sub('public.staff_pin_approve(text,text)', '_op_left(',
$o$r := staff_check_operator_pin(p_name, p_pin);$o$,
$n$if _op_left(p_name) then return jsonb_build_object('ok', false, 'required', true, 'reason', 'left'); end if;   -- (bh25 db1, app49-2)
  r := staff_check_operator_pin(p_name, p_pin);$n$);
select pg_temp._bh25_sub('public._pin_ok(text,text)', '_op_left(',
$o$op_name = own$o$,
$n$op_name = own and not _op_left(own)$n$);
select pg_temp._bh25_sub('public._mgr_token(text)', '_op_left(',
$o$(o.items -> 'approvers') ? a.op_name$o$,
$n$(o.items -> 'approvers') ? a.op_name and not _op_left(a.op_name)$n$);

-- ── 7. app49-9: a team view of any section asks that section's edit right ──────────────────────────────────────
do $v$
declare d text := pg_get_functiondef('public._staff_views_guard()'::regprocedure);
begin
  if position('''mkreports''' in d) > 0 then raise notice 'bh25_db1: _staff_views_guard already knows them'; return; end if;
  d := pg_temp._bh25_rep('_staff_views_guard', d, $o$'team','volunteers']$o$,
$n$'team','volunteers','store','payments','market','lockers']$n$);
  d := pg_temp._bh25_rep('_staff_views_guard', d, $o$when 'people' then 'community'$o$,
$n$when 'people' then 'community'
                                       when 'applications' then 'community' when 'safety' then 'queue'
                                       when 'bikes' then 'inventory' when 'mkreports' then 'market'$n$);
  execute d;
end $v$;

-- ── 8. app63-2: a reward is given or cancelled once ────────────────────────────────────────────────────────────
create or replace function public._amb_red_once()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  -- a second admin's list is up to 30 seconds old: Cancel on a reward just given gave its points back
  if new.status is distinct from old.status and coalesce(old.status, 'requested') <> 'requested' and auth.uid() is not null then
    raise exception 'ALREADY_DECIDED: this reward is % already', old.status using errcode = 'P0001';
  end if;
  return new;
end $function$;
revoke all on function public._amb_red_once() from public, anon, authenticated;
drop trigger if exists ambassador_redemptions_once on public.ambassador_redemptions;
create trigger ambassador_redemptions_once before update of status on public.ambassador_redemptions
  for each row execute function public._amb_red_once();

-- ── 9. wallet1-1 / srv-2#2: a right number and mobile is answered while the shared address is locked ────────────
-- _ip_gate for a key of our own making (a mobile): false while it is locked, else one more is counted.
create or replace function public._key_gate(p_key text, p_max integer, p_window interval)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare thr login_throttle%rowtype;
begin
  select * into thr from login_throttle where identifier = p_key;
  if thr.locked_until is not null and thr.locked_until > now() then return false; end if;
  insert into login_throttle as l (identifier, fails, locked_until, updated_at)
    values (p_key, 1, null, now())
    on conflict (identifier) do update
      set fails        = case when (l.locked_until is not null and l.locked_until <= now()) or l.updated_at < now() - p_window
                              then 1 else coalesce(l.fails, 0) + 1 end,
          locked_until = null,
          updated_at   = case when (l.locked_until is not null and l.locked_until <= now()) or l.updated_at < now() - p_window
                              then now() else l.updated_at end
    returning * into thr;
  if thr.fails >= p_max then
    update login_throttle set locked_until = greatest(thr.updated_at + p_window, now() + interval '1 second') where identifier = p_key;
  end if;
  return true;
end $function$;
revoke all on function public._key_gate(text, integer, interval) from public, anon, authenticated;

do $l$
declare f text; d text;
begin
  foreach f in array array['public.rider_lookup(text,text,text)', 'public.petromin_invite_lookup(text,text,text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('rlookupp:' in d) > 0 then raise notice 'bh25_db1: % already counts by mobile', f; continue; end if;
    -- before the lookup: only this mobile's own lock, never the address's (every Apple Wallet request shares one)
    d := pg_temp._bh25_rep(f, d,
$o$if exists (select 1 from login_throttle where identifier = 'rlookup:' || _client_ip() and locked_until > now()) then$o$,
$n$if exists (select 1 from login_throttle where identifier = 'rlookupp:' || v_proof and locked_until > now()) then$n$);
    -- a miss: counted for the mobile and the address; past the address's twenty it is told to wait, as before
    d := pg_temp._bh25_rep(f, d,
$o$perform _ip_gate('rlookup', 20, interval '10 minutes');$o$,
$n$if length(v_proof) = 9 then perform _key_gate('rlookupp:' || v_proof, 10, interval '10 minutes'); end if;
    if not _ip_gate('rlookup', 20, interval '10 minutes') then
      return jsonb_build_object('ok', false, 'error', 'throttled');
    end if;$n$);
    execute d;
  end loop;
end $l$;

-- ── 10. mod7-1 / mod7-3: a help message costs only the one who sends it, and only when it is sent ───────────────
do $s$
declare d text := pg_get_functiondef('public.site_message_send(jsonb)'::regprocedure);
begin
  if position('sitemsgc' in d) > 0 then raise notice 'bh25_db1: site_message_send already meters by account'; return; end if;
  d := pg_temp._bh25_rep('site_message_send', d,
$o$  if not _ip_gate('sitemsg', 5, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'throttled');
  end if;
$o$, '');
  d := pg_temp._bh25_rep('site_message_send', d,
$o$hashtext('sitemsg:' || coalesce(v_phone, '') || '|' || coalesce(v_email, ''))$o$,
$n$hashtext('sitemsg:' || coalesce(v_cust, coalesce(v_phone, '') || '|' || coalesce(v_email, '')))$n$);
  d := pg_temp._bh25_rep('site_message_send', d,
$o$and topic is not distinct from v_topic$o$,
$n$and topic is not distinct from v_topic
     and customer_id is not distinct from v_cust$n$);
  d := pg_temp._bh25_rep('site_message_send', d,
$o$  insert into site_messages($o$,
$n$  -- one that will be stored: a signed-in rider's own five in ten minutes, else the address's (bh25 db1, mod7-1)
  if v_cust is not null then
    if (select count(*) from site_messages m where m.customer_id = v_cust and m.created_at > now() - interval '10 minutes') >= 5
       or not _ip_gate('sitemsgc', 60, interval '10 minutes') then
      return jsonb_build_object('ok', false, 'error', 'throttled');
    end if;
  elsif not _ip_gate('sitemsg', 5, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'throttled');
  end if;

  insert into site_messages($n$);
  execute d;
end $s$;

-- ── 11. srv-1#2: the drain carries its key once one is stored ──────────────────────────────────────────────────
select pg_temp._bh25_sub('public._push_drain_call()', 'x-drain-key',
$o$headers := '{"Content-Type":"application/json"}'::jsonb$o$,
$n$headers := jsonb_strip_nulls(jsonb_build_object('Content-Type', 'application/json', 'x-drain-key',
                            (select k.sha256 from public.site_keys k where k.name = 'push-drain')))$n$);

-- ── 12. app67-7: a shop till past midnight, for the app that asks ──────────────────────────────────────────────
alter table public.till_sessions add column if not exists night boolean not null default false;
alter table public.till_counts   add column if not exists night boolean not null default false;
comment on column public.till_sessions.night is
  'A shop till closed with what it took after midnight counted (till_close p_night, 20261225200000).';
comment on column public.till_counts.night is
  'This count is checked against _till_expected(till, true), the figure the page showed (20261225200000).';

create or replace function public._till_ts(p text)
 returns timestamptz
 language sql
 stable
 set search_path to 'public'
as $function$
  select case when p ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,6})?)?(Z|[+-]([01]\d|2[0-3])(:?[0-5]\d)?)?$'
              then p::timestamptz end
$function$;
revoke all on function public._till_ts(text) from public, anon, authenticated;

-- Whether a shop till of p_day took what happened at p_at (its Saudi day p_d): its own day, less what an earlier till took
-- after midnight (before p_from), and with p_to the days after it until then.
create or replace function public._till_took(p_d text, p_at timestamptz, p_day text, p_from timestamptz, p_to timestamptz)
 returns boolean
 language sql
 immutable
 set search_path to 'public'
as $function$
  select coalesce((p_d = p_day and (p_from is null or p_at is null or p_at >= p_from))
                  or (p_to is not null and p_d > p_day and p_at < p_to), false)
$function$;
revoke all on function public._till_took(text, timestamptz, text, timestamptz, timestamptz) from public, anon, authenticated;

do $t$
declare d text;
begin
  if to_regprocedure('public._till_expected(uuid,boolean)') is null then
    d := pg_get_functiondef('public._till_expected(uuid)'::regprocedure);
    d := pg_temp._bh25_rep('_till_expected', d, '_till_expected(p_id uuid)', '_till_expected(p_id uuid, p_night boolean DEFAULT false)');
    d := pg_temp._bh25_rep('_till_expected', d, 'declare t till_sessions%rowtype;',
                           'declare v_from timestamptz; v_to timestamptz; t till_sessions%rowtype;');
    d := pg_temp._bh25_rep('_till_expected', d, $o$v_day := to_char(t.day, 'YYYY-MM-DD');$o$,
$n$v_day := to_char(t.day, 'YYYY-MM-DD');
  -- p_night, the shop's till: until it closes or the next shop till opens, past midnight too; and from where an earlier
  -- day's till, closed that way, stopped (bh25 db1, app67-7)
  if coalesce(p_night, false) and t.session_id is null then
    select least(coalesce(t.closed_at, 'infinity'::timestamptz), min(y.opened_at)) into v_to from till_sessions y
     where y.session_id is null and y.day > t.day and y.opened_at > t.opened_at;
    select max(least(x.closed_at, (select min(y.opened_at) from till_sessions y
                                    where y.session_id is null and y.day > x.day and y.opened_at > x.opened_at)))
      into v_from from till_sessions x
     where x.session_id is null and x.night and x.day < t.day and x.closed_at > (t.day::timestamp at time zone 'Asia/Riyadh');
  end if;$n$);
    -- the Sales receipts with no ride
    d := pg_temp._bh25_rep('_till_expected', d, $o$and (case when c.created_at::text ~$o$, $n$and _till_took((case when c.created_at::text ~$n$);
    d := pg_temp._bh25_rep('_till_expected', d, $o$else left(c.created_at::text, 10) end) = v_day$o$,
                           $n$else left(c.created_at::text, 10) end), _till_ts(c.created_at::text), v_day, v_from, v_to)$n$);
    -- the wallet moves with no ride, a refund at the time its receipt was sold
    d := pg_temp._bh25_rep('_till_expected', d, $o$and coalesce(case when m.kind = 'refund' and m.receipt_id is not null then$o$,
                           $n$and _till_took(coalesce(case when m.kind = 'refund' and m.receipt_id is not null then$n$);
    d := pg_temp._bh25_rep('_till_expected', d, $o$to_char(m.created_at at time zone 'Asia/Riyadh', 'YYYY-MM-DD')) = v_day;$o$,
$n$to_char(m.created_at at time zone 'Asia/Riyadh', 'YYYY-MM-DD')),
                     coalesce(case when m.kind = 'refund' and m.receipt_id is not null then
                                (select _till_ts(c.created_at::text) from cashier_sales c
                                  where coalesce(c.receipt_id, c.id) = m.receipt_id and c.voided_at is null order by c.id limit 1) end,
                              m.created_at), v_day, v_from, v_to);$n$);
    drop function public._till_expected(uuid);
    execute d;
  end if;
  drop function if exists public._till_expected(uuid);

  if to_regprocedure('public.till_close(uuid,numeric,numeric,text,text,boolean)') is null then
    d := pg_get_functiondef('public.till_close(uuid,numeric,numeric,text,text)'::regprocedure);
    d := pg_temp._bh25_rep('till_close', d, 'p_by_name text DEFAULT NULL::text)', 'p_by_name text DEFAULT NULL::text, p_night boolean DEFAULT false)');
    d := pg_temp._bh25_rep('till_close', d, 'public._till_expected(p_id) e', 'public._till_expected(p_id, coalesce(p_night, false)) e');
    d := pg_temp._bh25_rep('till_close', d, 'set closed_at = now(),',
                           'set night = coalesce(p_night, false) and session_id is null, closed_at = now(),');
    drop function public.till_close(uuid, numeric, numeric, text, text);
    execute d;
  end if;
  drop function if exists public.till_close(uuid, numeric, numeric, text, text);
end $t$;
revoke all on function public._till_expected(uuid, boolean) from public, anon;
grant execute on function public._till_expected(uuid, boolean) to authenticated;
revoke all on function public.till_close(uuid, numeric, numeric, text, text, boolean) from public, anon;
grant execute on function public.till_close(uuid, numeric, numeric, text, text, boolean) to authenticated;

select pg_temp._bh25_sub('public._till_count_stamp()', 'new.night',
$o$public._till_expected(new.till_id) x$o$,
$n$public._till_expected(new.till_id, coalesce(new.night, false)) x$n$);

-- ── Checks ───────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text; r record;
begin
  foreach f in array array['public._price_by_rules(public.queue_entries,text)', 'public._price_guard()',
      'public.staff_set_price(text,numeric,text,text)', 'public.staff_undo_checkin(text,uuid,text,text)',
      'public.staff_void_receipt(text,text,text,text,uuid)', 'public.staff_unmerge_customers(bigint,text,text)',
      'public._desk_return_one(jsonb,text)', 'public.staff_clear_sign_in_lock(text)', 'public._op_left(text)',
      'public.staff_pin_approve(text,text)', 'public._pin_ok(text,text)', 'public._mgr_token(text)',
      'public._staff_views_guard()', 'public._amb_red_once()', 'public._key_gate(text,integer,interval)',
      'public.rider_lookup(text,text,text)', 'public.petromin_invite_lookup(text,text,text)', 'public.site_message_send(jsonb)',
      'public._push_drain_call()', 'public._till_expected(uuid,boolean)',
      'public.till_close(uuid,numeric,numeric,text,text,boolean)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception 'bh25_db1: % is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  -- the internal ones are nobody's to call; the staff ones not the public's; the riders' ones stay open
  foreach f in array array['public._price_by_rules(public.queue_entries,text)', 'public._price_guard()', 'public._op_left(text)',
      'public._amb_red_once()', 'public._key_gate(text,integer,interval)', 'public._till_ts(text)', 'public._pin_ok(text,text)',
      'public._mgr_token(text)', 'public._desk_return_one(jsonb,text)', 'public._push_drain_call()'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception 'bh25_db1: a client may run %', f;
    end if;
  end loop;
  foreach f in array array['public.staff_set_price(text,numeric,text,text)', 'public.staff_undo_checkin(text,uuid,text,text)',
      'public.staff_void_receipt(text,text,text,text,uuid)', 'public.staff_unmerge_customers(bigint,text,text)',
      'public.staff_clear_sign_in_lock(text)', 'public.staff_pin_approve(text,text)', 'public._till_expected(uuid,boolean)',
      'public.till_close(uuid,numeric,numeric,text,text,boolean)'] loop
    if has_function_privilege('anon', f, 'execute') then raise exception 'bh25_db1: anon may run %', f; end if;
    if not has_function_privilege('authenticated', f, 'execute') then raise exception 'bh25_db1: staff may not run %', f; end if;
  end loop;
  foreach f in array array['public.rider_lookup(text,text,text)', 'public.petromin_invite_lookup(text,text,text)',
      'public.site_message_send(jsonb)'] loop
    if not has_function_privilege('anon', f, 'execute') then raise exception 'bh25_db1: % lost a client grant', f; end if;
  end loop;
  -- the price rule reads this database's own tables: worked out once for the latest bookings, so a column or a helper it
  -- does not have stops the file here and not at the desk
  perform public._price_by_rules(q, q.promo_code)
     from (select * from public.queue_entries order by id desc limit 300) q;
  perform public._price_by_rules(jsonb_populate_record(null::public.queue_entries,
            jsonb_build_object('id', '-', 'session_id', s.id, 'type_preference', 'Any', 'kt_trans', 'bus', 'pm_visitor', false)), null)
     from (select distinct on (coalesce(ride_kind, '')) id from public.sessions order by coalesce(ride_kind, ''), id desc) s;
  -- one function of each name that gained an argument
  for r in select p.proname, count(*) as n from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('staff_unmerge_customers', '_till_expected', 'till_close') group by 1 loop
    if r.n <> 1 then raise exception 'bh25_db1: % functions named %', r.n, r.proname; end if;
  end loop;
end $chk$;

drop function pg_temp._bh25_sub(regprocedure, text, text, text);
drop function pg_temp._bh25_rep(text, text, text, text, int);

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225200000', 'bh25_db1')
on conflict do nothing;

commit;

notify pgrst, 'reload schema';

-- check: select (select count(*) from pg_trigger where tgname in ('trg_price_guard', 'ambassador_redemptions_once') and not tgisinternal) = 2 as triggers,
--               to_regprocedure('public.staff_unmerge_customers(bigint)') is null as old_unmerge_gone,
--               to_regprocedure('public._till_expected(uuid,boolean)') is not null as till_night,
--               (select version from supabase_migrations.schema_migrations where version = '20261225200000') as ledger;

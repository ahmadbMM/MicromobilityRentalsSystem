-- ============================================================================
-- Bug hunt 2026-12-09 (bh9), package dbstg: online payments, the store and Experiences packs. STAGING ONLY, like the
-- files it follows (20261110150000_online_payments, 20261115235500_store_build, 20261119300000_sx_do_all): production
-- has no payments, store orders or XP packs yet, and this file stops unless 20261119300000 is in the ledger. When
-- payments and the store go live, this file goes to production right after those.
--
-- sql05-6. _pay_online_guard (BEFORE UPDATE on queue_entries) was SECURITY DEFINER, so current_user inside it was
--    always the function's owner and its "a client may not move a payment hold" branch (current_user in ('anon',
--    'authenticated')) never ran: a staff PATCH on queue_entries could clear or move pay_hold_until. It is now SECURITY
--    INVOKER (it reads only its row and a setting, so it needs no rights of its own): a direct API write runs it as
--    'authenticated' and the hold goes back; every payment function that moves a hold (pay_booking_start, pay_hold_extend,
--    pay_settle, _pay_tick, the cancels) is SECURITY DEFINER, so the trigger sees their owner and lets them through, as
--    before. Body unchanged. Copied from 20261110150000_online_payments.sql.
-- sql11-4. _store_after_grant_bike gave the Bike owner badge on any status move of a paid order but 'pending' and
--    'cancelled', so a cancelled order moving on to 'refunded' (staff_pay_refund_begin / pay_refund_done) granted it,
--    and nothing took it back when a paid bike order was cancelled or refunded. Now: an order 'cancelled' or 'refunded'
--    never grants, and takes back the badge the store gave (awarded_by 'store') unless another paid bike order of the
--    account still stands (then the badge's note points at that one). A badge staff gave by hand is never touched. An
--    order returned in part or whole keeps its status (delivered), so a return does not take the badge back (the
--    original design: a refund does not unmake a purchase). Copied from 20261119400100_store_catalog_plus.sql (the
--    sub-category version, _store_cat_root).
-- sql11-1. _xp_refund_guard (BEFORE INSERT on payment_refunds) voided a whole XP pack code on ANY staff refund of the
--    pack, whatever the amount, and before any money moved. Now a pack refund takes back lessons: n = the refund over
--    one lesson's price (pack amount / lessons), rounded UP (a refund always costs at least one lesson, so money and the
--    ride never both come back; the review's L1 behind the old rule). While n is less than the lessons left
--    (max_uses - uses) the code stays active and its max_uses drops by n; a refund that covers every lesson left (and
--    every gift refund) does what it did before: refused while a booking still to come carries the code
--    (XP_CODE_IN_USE), otherwise the code ends and the purchase is void. A new AFTER UPDATE trigger,
--    _xp_refund_back, gives the lessons back when such a refund is declined (its final state; 'failed' can be tried
--    again so it keeps them), and brings a voided pack or gift back when the declined refund was the payment's only
--    live one and the payment is still 'paid'. _xp_pay_follow voids on 'refunded' only, no longer on
--    'partly_refunded' (the guard has already taken the refunded lessons). Copied from 20261119300000_sx_do_all.sql.
-- app25-1 / sql08-3. staff_store_orders, staff_store_order_set, staff_store_order_note and staff_store_stock_request_set
--    checked only is_staff(): the view-only Owner role, a Door account or a staffer without the Store section could
--    move orders, write notes, close stock requests and read every order. They now ask _staff_mod('store', ...) (the
--    Store comes with Sales, 'cashier'; the Owner role never edits; admin always) as the staff app's _editOk('store')
--    does: read for staff_store_orders, edit for the rest. staff_store_order_set also lets a staffer who can edit
--    Bookings mark a session handover order (handover_entry set) 'delivered', as the check-in drawer's Handed over
--    does (_sxhDone checks _editOk('queue')). Bodies otherwise unchanged. Copied from 20261115235500_store_build.sql
--    (staff_store_orders, staff_store_order_set, staff_store_stock_request_set) and 20261110150000_online_payments.sql
--    (staff_store_order_note). staff_store_stock and staff_store_stock_move have the same gap but live on production too
--    (20261119400000 / 20261119400100): not changed here (see the package report).
--
-- Rollback: re-run the five function texts from the files named above, and
--   drop trigger if exists trg_xp_refund_back on public.payment_refunds; drop function if exists public._xp_refund_back();
-- Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if not exists (select 1 from supabase_migrations.schema_migrations where version = '20261119300000') then
    raise exception '20261209235000 is for staging, after 20261119300000_sx_do_all.sql (payments, the store, XP packs): that file is not in the ledger here';
  end if;
end $pre$;

-- ── sql05-6 _pay_online_guard: SECURITY INVOKER, so a direct API write is seen as 'anon' / 'authenticated' ──────────
create or replace function public._pay_online_guard() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if old.pay_method = 'online' and coalesce(current_setting('mm.pay_ok', true), '') <> '1'
     and (new.paid is distinct from old.paid or new.pay_method is distinct from old.pay_method or new.card_amount is distinct from old.card_amount) then
    raise exception 'PAID_ONLINE' using errcode = 'P0001';
  end if;
  /* invoker (bh9 2026-12-09): current_user is the API role for a direct write, the definer's owner inside a payment function */
  if tg_op = 'UPDATE' and new.pay_hold_until is distinct from old.pay_hold_until and coalesce(current_setting('mm.pay_ok', true), '') <> '1'
     and current_user in ('anon', 'authenticated') then
    new.pay_hold_until := old.pay_hold_until;  -- nobody moves a hold but these functions
  end if;
  return new;
end $$;
revoke execute on function public._pay_online_guard() from public, anon, authenticated;

-- ── sql11-4 _store_after_grant_bike: no badge from a cancelled or refunded order, and it goes with it ──────────────
create or replace function public._store_after_grant_bike(p_order uuid) returns void
language plpgsql security definer set search_path = public as $fn$
declare o store_orders%rowtype; b text; k store_orders%rowtype;
begin
  select * into o from store_orders where id = p_order;
  if o.id is null or o.customer_id is null then return; end if;
  /* a cancelled or refunded order owns no bike: the badge the store gave goes, unless another paid bike order of the
     account still stands (bh9 2026-12-09); a badge given by hand stays */
  if o.status in ('cancelled', 'refunded') then
    select id into b from badges where slug = 'bike_owner';
    if b is null or not exists (select 1 from customer_badges cb where cb.customer_id = o.customer_id and cb.badge_id = b
                                                                  and cb.awarded_by = 'store') then return; end if;
    select * into k from store_orders x
     where x.customer_id = o.customer_id and x.id <> o.id and x.paid_at is not null
       and x.status not in ('pending', 'cancelled', 'refunded')
       and exists (select 1 from store_order_items i join store_products p on p.id = i.product_id
                    where i.order_id = x.id and _store_cat_root(p.category) = 'bikes' and not coalesce(i.gift_card, false))
     order by x.paid_at limit 1;
    if k.id is null then
      delete from customer_badges where customer_id = o.customer_id and badge_id = b and awarded_by = 'store';
    else
      update customer_badges set note = 'MM-' || k.no
       where customer_id = o.customer_id and badge_id = b and awarded_by = 'store' and note is distinct from 'MM-' || k.no
         and note = 'MM-' || o.no;
    end if;
    return;
  end if;
  if o.paid_at is null or o.status = 'pending' then return; end if;
  /* a sub-category of bikes counts as bikes (store catalogue plus, 20261119400100) */
  if not exists (select 1 from store_order_items i join store_products p on p.id = i.product_id
                  where i.order_id = o.id and _store_cat_root(p.category) = 'bikes' and not coalesce(i.gift_card, false)) then return; end if;
  select id into b from badges where slug = 'bike_owner' and not retired;
  if b is null or not exists (select 1 from customers c where c.id = o.customer_id) then return; end if;
  insert into customer_badges (customer_id, badge_id, note, awarded_by) values (o.customer_id, b, 'MM-' || o.no, 'store')
  on conflict (customer_id, badge_id) do nothing;
end $fn$;
revoke execute on function public._store_after_grant_bike(uuid) from public, anon, authenticated;

-- ── sql11-1 XP packs: a refund takes back the lessons it pays for, not the whole pack ────────────────────────────
-- How many lessons a refund of p_amount takes from purchase x: rounded up, at least one, at most the pack's lessons.
create or replace function public._xp_refund_lessons(x xp_purchases, p_amount numeric) returns int
language sql immutable set search_path = public as $$
  select least(greatest(ceil(round(coalesce(p_amount, 0) * greatest(x.lessons, 1) / nullif(x.amount, 0), 4))::int, 1), greatest(x.lessons, 1))
$$;
revoke execute on function public._xp_refund_lessons(xp_purchases, numeric) from public, anon, authenticated;

create or replace function public._xp_refund_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare p payments%rowtype; x xp_purchases%rowtype; today text := to_char(_pay_today(), 'YYYY-MM-DD');
        pc promo_codes%rowtype; n int; lft int;
begin
  select * into p from payments where id = new.payment_id;
  if p.id is null or p.kind <> 'xp' then return new; end if;
  if coalesce(new.by_name, '') = 'system' or new.provider_id is distinct from p.provider_id then return new; end if;
  select * into x from xp_purchases where id::text = p.ref for update;
  if x.id is null or x.code is null then return new; end if;
  /* a pack refund for fewer lessons than are left takes those lessons and keeps the code (bh9 2026-12-09) */
  if x.what = 'pack' and x.status = 'paid' then
    select * into pc from promo_codes where lower(code) = lower(x.code) for update;
    n := _xp_refund_lessons(x, new.amount);
    lft := coalesce(pc.max_uses, x.lessons) - coalesce(pc.uses, 0);
    if pc.id is not null and pc.active and n < lft then
      update promo_codes set max_uses = coalesce(max_uses, x.lessons) - n where id = pc.id;
      return new;
    end if;
  end if;
  if exists (select 1 from queue_entries q
              where lower(coalesce(q.promo_code, '')) = lower(x.code)
                and coalesce(q.status, 'waiting') in ('waiting', 'waitlist', 'active')
                and left(coalesce(q.session_date, (select s.session_date from sessions s where s.id = q.session_id), '9999-12-31'), 10) >= today) then
    raise exception 'XP_CODE_IN_USE: cancel the bookings that carry % first', x.code using errcode = 'P0001';
  end if;
  update promo_codes set active = false where lower(code) = lower(x.code);
  update xp_purchases set status = 'void' where id = x.id and status = 'paid';
  return new;
end $$;
revoke execute on function public._xp_refund_guard() from public, anon, authenticated;
drop trigger if exists trg_xp_refund_guard on public.payment_refunds;
create trigger trg_xp_refund_guard before insert on public.payment_refunds
  for each row execute function public._xp_refund_guard();

-- A staff refund of a pack or gift that is declined (final) gives back what _xp_refund_guard took for it.
create or replace function public._xp_refund_back() returns trigger
language plpgsql security definer set search_path = public as $$
declare p payments%rowtype; x xp_purchases%rowtype; n int;
begin
  if new.status <> 'declined' or old.status = 'declined' then return null; end if;
  select * into p from payments where id = new.payment_id;
  if p.id is null or p.kind <> 'xp' then return null; end if;
  if coalesce(new.by_name, '') = 'system' or new.provider_id is distinct from p.provider_id then return null; end if;
  select * into x from xp_purchases where id::text = p.ref for update;
  if x.id is null or x.code is null then return null; end if;
  if x.status = 'paid' then
    if x.what = 'pack' then
      n := _xp_refund_lessons(x, new.amount);
      update promo_codes set max_uses = least(coalesce(max_uses, x.lessons) + n, x.lessons) where lower(code) = lower(x.code);
    end if;
  elsif x.status = 'void' and p.status = 'paid' and coalesce(x.expires_on, _pay_today()) >= _pay_today()
        and not exists (select 1 from payment_refunds r where r.payment_id = p.id and r.id <> new.id and r.status <> 'declined') then
    update promo_codes set active = true where lower(code) = lower(x.code);
    update xp_purchases set status = 'paid' where id = x.id;
  end if;
  return null;
end $$;
revoke execute on function public._xp_refund_back() from public, anon, authenticated;
drop trigger if exists trg_xp_refund_back on public.payment_refunds;
create trigger trg_xp_refund_back after update of status on public.payment_refunds
  for each row when (new.status = 'declined' and old.status is distinct from 'declined') execute function public._xp_refund_back();

-- Paid: the code is issued; refunded in full: it is voided (a used gift stays used; a pack's spent sessions stay spent and
-- the rest go). A part refund no longer voids here: _xp_refund_guard took its lessons when staff started it (bh9).
create or replace function public._xp_pay_follow() returns trigger
language plpgsql security definer set search_path = public as $$
declare x xp_purchases%rowtype; c text; mo int;
begin
  if new.kind <> 'xp' or new.status is not distinct from old.status then return new; end if;
  select * into x from xp_purchases where id = new.ref::uuid for update;
  if x.id is null then return new; end if;
  if new.status = 'paid' and x.status = 'unpaid' then
    if x.what = 'gift' then
      c := _xp_code('GF');
      insert into promo_codes (id, code, kind, value, active, created_at, applies_to, expires_at, max_uses, uses, customer_id, ride_kind)
      values ('xp-' || x.id, c, 'flat', x.amount, true, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
              x.bike_type, _pay_today() + 365, 1, 0, null, x.kind);
      update xp_purchases set status = 'paid', code = c, paid_at = now(), expires_on = _pay_today() + 365 where id = x.id;
    else
      c := _xp_code('PK');
      mo := coalesce((select k.months from xp_packs k where k.id = x.pack_id), 6);
      insert into promo_codes (id, code, kind, value, active, created_at, applies_to, expires_at, max_uses, uses, customer_id, ride_kind)
      values ('xp-' || x.id, c, 'percent', 100, true, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
              x.bike_type, (_pay_today() + make_interval(months => mo))::date, x.lessons, 0, x.customer_id, x.kind);
      update xp_purchases set status = 'paid', code = c, paid_at = now(), expires_on = (_pay_today() + make_interval(months => mo))::date
       where id = x.id;
    end if;
  elsif new.status = 'refunded' and x.status = 'paid' then
    update promo_codes set active = false where lower(code) = lower(x.code);
    update xp_purchases set status = 'void' where id = x.id;
  end if;
  return new;
end $$;
revoke execute on function public._xp_pay_follow() from public, anon, authenticated;

-- ── app25-1 / sql08-3 the Store section's own right on its staff functions ──────────────────────────────────────
create or replace function public.staff_store_orders(p_status text default null, p_limit int default 200) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() or not _staff_mod('store', false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(_store_order_json(o, true) order by o.created_at desc)
                     from (select * from store_orders
                            where (p_status is null and status <> 'pending') or status = p_status
                               or (p_status = 'open' and status in ('paid', 'preparing', 'ready', 'shipped', 'out'))
                            order by created_at desc limit least(greatest(coalesce(p_limit, 200), 1), 500)) o), '[]'::jsonb);
end $$;
revoke execute on function public.staff_store_orders(text, int) from public, anon;
grant execute on function public.staff_store_orders(text, int) to authenticated;

create or replace function public.staff_store_order_set(p_order uuid, p_status text, p_note text default null,
                                                        p_courier text default null, p_tracking text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare o store_orders%rowtype; who text;
begin
  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  select * into o from store_orders where id = p_order for update;
  /* the Store's edit right; a session handover (the check-in drawer's Handed over) with the Bookings edit right (bh9) */
  if not (_staff_mod('store', true)
          or (p_status = 'delivered' and o.handover_entry is not null and _staff_mod('queue', true))) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if o.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status is null or p_status not in ('preparing', 'ready', 'shipped', 'out', 'delivered') then raise exception 'STORE_STATUS' using errcode = 'P0001'; end if;
  if o.status not in ('paid', 'preparing', 'ready', 'shipped', 'out') then raise exception 'STORE_STATUS' using errcode = 'P0001'; end if;
  if o.fulfil = 'digital' and p_status <> 'delivered' then raise exception 'STORE_STATUS' using errcode = 'P0001'; end if;
  if p_status = 'ready' and o.fulfil <> 'pickup' then raise exception 'STORE_STATUS' using errcode = 'P0001'; end if;
  if p_status in ('shipped', 'out') and o.fulfil not in ('jeddah', 'ksa') then raise exception 'STORE_STATUS' using errcode = 'P0001'; end if;
  if p_status = 'out' and o.status not in ('paid', 'preparing', 'shipped') then raise exception 'STORE_STATUS' using errcode = 'P0001'; end if;
  select coalesce(nullif(btrim(s.display_name), ''), 'Staff') into who from staff s where s.user_id = auth.uid();
  update store_orders set status = p_status,
         courier = coalesce(left(nullif(btrim(p_courier), ''), 30), courier),
         tracking_no = coalesce(left(nullif(btrim(p_tracking), ''), 60), tracking_no)
   where id = o.id returning * into o;
  insert into store_order_events (order_id, status, note, by_name) values (o.id, p_status, left(nullif(btrim(coalesce(p_note, '')), ''), 300), left(who, 60));
  return _store_order_json(o, true);
end $$;
revoke execute on function public.staff_store_order_set(uuid, text, text, text, text) from public, anon;
grant execute on function public.staff_store_order_set(uuid, text, text, text, text) to authenticated;

create or replace function public.staff_store_order_note(p_order uuid, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o store_orders%rowtype;
begin
  if not is_staff() or not _staff_mod('store', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  update store_orders set staff_note = left(nullif(btrim(coalesce(p_note, '')), ''), 500) where id = p_order returning * into o;
  if o.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return _store_order_json(o, true);
end $$;
revoke execute on function public.staff_store_order_note(uuid, text) from public, anon;
grant execute on function public.staff_store_order_note(uuid, text) to authenticated;

create or replace function public.staff_store_stock_request_set(p_id uuid, p_status text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r store_stock_requests%rowtype; who text;
begin
  if not is_staff() or not _staff_mod('store', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('open', 'done', 'dropped') then raise exception 'STORE_STATUS' using errcode = 'P0001'; end if;
  select coalesce(nullif(btrim(s.display_name), ''), 'Staff') into who from staff s where s.user_id = auth.uid();
  begin
    update store_stock_requests set status = p_status,
           done_at = case when p_status = 'open' then null else now() end,
           done_by = case when p_status = 'open' then null else left(coalesce(who, 'Staff'), 60) end
     where id = p_id returning * into r;
  exception when unique_violation then raise exception 'STORE_STATUS' using errcode = 'P0001';  -- the same ask is open again already
  end;
  if r.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return _store_stock_req_json(r);
end $$;
revoke execute on function public.staff_store_stock_request_set(uuid, text) from public, anon;
grant execute on function public.staff_store_stock_request_set(uuid, text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name) values ('20261209235000', 'bh9_dbstg') on conflict do nothing;

do $chk$
declare f text;
begin
  foreach f in array array[
      'public._store_after_grant_bike(uuid)', 'public._xp_refund_guard()', 'public._xp_refund_back()', 'public._xp_pay_follow()',
      'public.staff_store_orders(text,integer)', 'public.staff_store_order_set(uuid,text,text,text,text)',
      'public.staff_store_order_note(uuid,text)', 'public.staff_store_stock_request_set(uuid,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  foreach f in array array['public._pay_online_guard()', 'public._xp_refund_lessons(public.xp_purchases,numeric)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and not p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, is SECURITY DEFINER, or lost its search_path', f;
    end if;
  end loop;
  foreach f in array array['public._pay_online_guard()', 'public._store_after_grant_bike(uuid)', 'public._xp_refund_guard()',
                           'public._xp_refund_back()', 'public._xp_pay_follow()', 'public._xp_refund_lessons(public.xp_purchases,numeric)'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception '% is executable by a client', f;
    end if;
  end loop;
  foreach f in array array['public.staff_store_orders(text,integer)', 'public.staff_store_order_set(uuid,text,text,text,text)',
                           'public.staff_store_order_note(uuid,text)', 'public.staff_store_stock_request_set(uuid,text)'] loop
    if has_function_privilege('anon', f, 'execute') then raise exception '% is executable by anon', f; end if;
    if not has_function_privilege('authenticated', f, 'execute') then raise exception 'staff cannot reach %', f; end if;
  end loop;
end $chk$;

commit;

-- check: select p.proname, p.prosecdef, p.proconfig from pg_proc p where p.pronamespace = 'public'::regnamespace
--          and p.proname in ('_pay_online_guard', '_store_after_grant_bike', '_xp_refund_guard', '_xp_refund_back', '_xp_pay_follow',
--                            '_xp_refund_lessons', 'staff_store_orders', 'staff_store_order_set', 'staff_store_order_note',
--                            'staff_store_stock_request_set') order by 1;

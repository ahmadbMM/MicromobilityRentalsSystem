-- ============================================================================
-- 20261225110100_bh24_db2_staging.sql   STAGING ONLY: never apply to production.
-- Full review 2026-12-24, package db2: the store, marketplace and payments items (objects that exist only on the
-- staging database: 20261110150000_online_payments, 20261115235500_store_build, 20261121300000_marketplace and
-- their later files). The file stops at once on a database without the store.
--
-- What and why, per finding:
-- stg19-1     Tabby captured the shopper's money for an order whose hold had run out, then refunded it. New
--             pay_can_apply(p_key, p_pay): read-only, says whether _pay_apply would still take an 'order' payment
--             (order pending; or cancelled 'unpaid' with its stock, wallet part and gift card still there). Any
--             other kind answers true (its own apply decides line by line). The website asks it before a capture
--             of an expired / cancelled payment and closes the authorisation on false.
-- stg1-3      (groundwork only) The pickup code staff scan is derived from the track key, so anyone holding the
--             key can compute it. New column store_orders.pickup_key (random, not derived; existing rows get one),
--             sent by store_order_get to the placing browser (its gift key) and by customer_orders to the placing
--             account, never for the track key alone; staff_store_pickup_ok(p_no, p_code) checks a scanned code
--             without showing it. The old code ('MMO-<no>-<key6>' in store_order_pass and both clients) is NOT
--             changed here: the website and the staff scan have to move to the new value first.
-- stg6-3      market_save allowed 500 saves while market_saved lists 200: the cap is 200.
-- stg21-2     _store_slot_days counted today on a window of the other season (a Ramadan window outside Ramadan's
--             days, or the reverse) and a later day with no window of its own season: a day counts only on a
--             window that day really has, as the website's slotDays / seasonTimes.
-- stg1-1, stg16-1  (unverified, see below) A narrow role for the website Worker in place of the service-role key:
--             market_writer may only write and delete objects of the 'market' bucket and run market_purge_take.
-- stg-money-3 store_checkout had no meter and no cap on unpaid orders: 6 orders per visitor per 10 minutes
--             (_ip_gate 'storeorder' + _store_visitor()) and at most 3 unpaid (pending, still held) orders per
--             mobile or account: STORE_BUSY (the website already answers it as busy / 429).
-- stg8-8      market_thread_get(…, p_after bigint default null): with p_after only the messages after it (the
--             oldest 100 of them, 'more' when there are more); the thread base and the unread reset as before.
-- stg8-5      A shop application with a logo is two calls and spent two of the three sends allowed per 24 hours:
--             the call that follows a send within 10 minutes and carries a logo is logged as 'shop_logo' (one per
--             send), which the limit does not count.
-- stg-money-1 Every staff member could read every gift card's whole code and balance (table policy is_staff()).
--             The table is read by admins and staff who may refund (the ones who issue and void cards). New
--             staff_store_gift_cards(p_limit): the Store section's list, the code masked to its last 4 for anyone
--             else. _store_order_json masks gift_card_code the same way.
--             STAGING STAFF PAGE: its direct read (sb.from('store_gift_cards')) now lists nothing for staff without
--             the refund right until the app reads staff_store_gift_cards instead.
-- stg-money-4 staff_store_order_cancel gave the wallet's and the gift card's part of a paid order back with no
--             manager limit: MANAGER_REQUIRED unless _mgr_ok('refund', that amount, p_approval), as
--             staff_pay_refund_begin, staff_store_return_decide and staff_store_gift_card_issue ask it.
-- stg-money-8 NOT done: a per-customer limit on a store promo code is a new feature (column, editor field,
--             website message): the owner's go-ahead first.
--
-- Patched IN PLACE from the live definition (old text exactly once or the file stops; a re-run does nothing):
--   store_order_get(text,bigint,text,text), customer_orders(text,text)   20261115235500_store_build
--   market_save(text,text,bigint,boolean)                                 20261201235000_market_store_round2
--   _store_slot_days(jsonb,date,text)                                     20261119000800_bh18_r2stg_staging
--   store_checkout(text,text,text,jsonb)                                  20261119400100_store_catalog_plus
--   market_shop_apply(text,text,jsonb)                                    20261121300000_marketplace
--   _store_order_json(store_orders,boolean)                               20261119400100_store_catalog_plus
--   staff_store_order_cancel(uuid,text,text,text)                         20261119000500_bh18_dbstg_staging
-- Rebuilt whole: market_thread_get (text from 20261201235000_market_store_round2; the 4-argument one is dropped).
-- Data: store_orders gains pickup_key (every existing row gets a random one). Nothing else is rewritten.
--
-- UNVERIFIED (could not be tried on a local Postgres: it needs Supabase's storage service and roles):
--   step 5, the market_writer role. It is written fail-soft: a step the database refuses is a WARNING, not a stop.
--   After it: sign a JWT {"role":"market_writer"} with the project's JWT secret, store it as the Worker secret
--   MARKET_WRITER_JWT, have lib/market/server.ts writer() send it as Bearer with the anon key as apikey, then remove
--   SUPABASE_SERVICE_ROLE_KEY from the Worker. Check with: select rolname from pg_roles where rolname = 'market_writer';
--   select policyname from pg_policies where schemaname = 'storage' and policyname like 'market writer%';
--
-- Rollback idea: the reverse replace of each step; drop the new functions, the role and its policies; the old gift
-- card policy is "store gift cards staff read" using ((select is_staff())).
-- Idempotent.
-- ============================================================================
begin;
set local lock_timeout = '5s';

do $only$
begin
  if to_regclass('public.store_orders') is null or to_regclass('public.market_listings') is null
     or to_regclass('public.payments') is null then
    raise exception 'bh24_db2_staging: this file is for the staging database only (no store / marketplace / payments here)';
  end if;
end $only$;

create or replace function pg_temp._bh24_sub(p_fn regprocedure, p_old text, p_new text, p_times int default 1)
returns void language plpgsql as $h$
declare d text := pg_get_functiondef(p_fn); n int;
begin
  if position(p_new in d) > 0 then
    raise notice 'bh24_db2_staging: % already has: %', p_fn, left(btrim(p_new), 60);
    return;
  end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> p_times then
    raise exception 'bh24_db2_staging: % holds the old text % times, expected %: %', p_fn, n, p_times, left(btrim(p_old), 90);
  end if;
  execute replace(d, p_old, p_new);
end $h$;

-- ── 1. stg19-1: would this payment still be taken? ────────────────────────────────────────────────────────────
create or replace function public.pay_can_apply(p_key text, p_pay uuid)
 returns boolean
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
/* _pay_apply's checks for an order's payment, without writing anything. True for every other kind. */
declare p payments%rowtype; o store_orders%rowtype;
begin
  if not _pay_key_ok(p_key) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select * into p from payments where id = p_pay;
  if p.id is null then return false; end if;
  if p.kind <> 'order' then return true; end if;
  begin
    select * into o from store_orders where id = p.ref::uuid;
  exception when others then return false;
  end;
  if o.id is null then return false; end if;
  if o.status = 'pending' then return true; end if;
  if not (o.status = 'cancelled' and o.cancel_reason = 'unpaid') then return false; end if;
  -- the stock put back when the hold ran out is still there (a pre-order line takes what is there)
  if exists (
       select 1
         from (select i.variant_id, sum(i.qty) as need
                 from store_order_items i
                where i.order_id = o.id and not i.held
                  and not (coalesce(i.preorder, false)
                           or coalesce((select sp.preorder from store_products sp where sp.id = i.product_id), false))
                group by i.variant_id) n
         left join store_variants v on v.id = n.variant_id
        where coalesce(v.stock, 0) < n.need) then
    return false;
  end if;
  -- the wallet's part went back on the cancel: still in the wallet
  if coalesce(o.wallet_paid, 0) > 0
     and coalesce((select b.balance from wallet_balances b where b.customer_id = _wallet_owner(o.customer_id)), 0) < o.wallet_paid then
    return false;
  end if;
  -- the gift card's part went back onto it: the card still holds it and has not expired
  if o.gift_card_id is not null and coalesce(o.gift_paid, 0) > 0
     and not exists (select 1 from store_gift_cards g
                      where g.id = o.gift_card_id and g.status = 'active' and g.balance >= o.gift_paid and g.expires_at > now()) then
    return false;
  end if;
  return true;
end $function$;
revoke all on function public.pay_can_apply(text, uuid) from public;
grant execute on function public.pay_can_apply(text, uuid) to anon, authenticated;

-- ── 2. stg1-3 (groundwork): a pickup secret that is not the track key ─────────────────────────────────────────
alter table public.store_orders
  add column if not exists pickup_key text default upper(left(replace(gen_random_uuid()::text, '-', ''), 8));
comment on column public.store_orders.pickup_key is
  'Random pickup secret (not derived from track_key). To the placing account / browser only; staff check it with staff_store_pickup_ok.';

select pg_temp._bh24_sub('public.store_order_get(text,bigint,text,text)',
$o$    j := j || jsonb_build_object('gift_cards', _store_order_gifts(o, true, false));$o$,
$n$    j := j || jsonb_build_object('gift_cards', _store_order_gifts(o, true, false),
                                 'pickup_key', o.pickup_key);   -- the placing browser only (bh24 db2, stg1-3)$n$);
select pg_temp._bh24_sub('public.customer_orders(text,text)',
$o$jsonb_build_object('key', o.track_key, 'gift_cards', _store_order_gifts(o, true, false))$o$,
$n$jsonb_build_object('key', o.track_key, 'gift_cards', _store_order_gifts(o, true, false), 'pickup_key', o.pickup_key /* the placing account (bh24 db2, stg1-3) */)$n$);

create or replace function public.staff_store_pickup_ok(p_no bigint, p_code text)
 returns boolean
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not is_staff() or not _staff_mod('store', false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  return exists (select 1 from store_orders o
                  where o.no = p_no and o.pickup_key is not null
                    and upper(btrim(coalesce(p_code, ''))) in (o.pickup_key, 'MMO-' || o.no || '-' || o.pickup_key));
end $function$;
revoke all on function public.staff_store_pickup_ok(bigint, text) from public, anon;
grant execute on function public.staff_store_pickup_ok(bigint, text) to authenticated;

-- ── 3. stg6-3: as many saves as the Saved page lists ──────────────────────────────────────────────────────────
select pg_temp._bh24_sub('public.market_save(text,text,bigint,boolean)',
$o$where s.customer_id = p_id) >= 500 then raise exception 'MKT_LIMIT: saves'; end if;$o$,
$n$where s.customer_id = p_id) >= 200 then raise exception 'MKT_LIMIT: saves'; end if;   -- what market_saved lists (bh24 db2, stg6-3)$n$);

-- ── 4. stg21-2: a day counts only on a window that day really has ─────────────────────────────────────────────
select pg_temp._bh24_sub('public._store_slot_days(jsonb,date,text)',
$o$       and (d > p_today or p_now is null
            or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p_slots -> 'times') = 'array' then p_slots -> 'times' else '[]'::jsonb end) t
                        where (t ->> 'from') collate "C" > p_now collate "C")) then$o$,
$n$       /* a window of the day's own season (Ramadan's on its days, the usual ones on the others: the website's
          seasonTimes), and on p_today one that has not started (bh24 db2, stg21-2) */
       and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(p_slots -> 'times') = 'array' then p_slots -> 'times' else '[]'::jsonb end) t
                    where (not (p_slots ? 'season')
                           or coalesce((p_slots #> '{season,ids}') ? (t ->> 'id'), false)
                              = (d between (p_slots #>> '{season,from}')::date and (p_slots #>> '{season,to}')::date))
                      and (d > p_today or p_now is null or (t ->> 'from') collate "C" > p_now collate "C")) then$n$);

-- ── 5. stg1-1, stg16-1 (UNVERIFIED): a narrow role for the website Worker's marketplace writes ────────────────
do $role$
begin
  begin
    if not exists (select 1 from pg_roles where rolname = 'market_writer') then
      create role market_writer nologin noinherit;
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticator') then
      grant market_writer to authenticator;
    end if;
    grant usage on schema public to market_writer;
    grant execute on function public.market_purge_take(integer) to market_writer;
  exception when others then
    raise warning 'bh24_db2_staging: market_writer role not made: %', sqlerrm;
  end;
  begin
    if to_regclass('storage.objects') is not null then
      grant usage on schema storage to market_writer;
      grant select, insert, delete on storage.objects to market_writer;
      grant select on storage.buckets to market_writer;
      drop policy if exists "market writer reads market" on storage.objects;
      create policy "market writer reads market" on storage.objects for select to market_writer using (bucket_id = 'market');
      drop policy if exists "market writer adds to market" on storage.objects;
      create policy "market writer adds to market" on storage.objects for insert to market_writer with check (bucket_id = 'market');
      drop policy if exists "market writer deletes from market" on storage.objects;
      create policy "market writer deletes from market" on storage.objects for delete to market_writer using (bucket_id = 'market');
    end if;
  exception when others then
    raise warning 'bh24_db2_staging: market_writer storage rights not set: %', sqlerrm;
  end;
end $role$;

-- ── 6. stg-money-3: a meter and a cap on unpaid orders ────────────────────────────────────────────────────────
select pg_temp._bh24_sub('public.store_checkout(text,text,text,jsonb)',
$o$  if phone is null then raise exception 'STORE_PHONE' using errcode = 'P0001'; end if;$o$,
$n$  if phone is null then raise exception 'STORE_PHONE' using errcode = 'P0001'; end if;
  /* an order takes stock and a code's use the moment it is placed: 6 orders per visitor per 10 minutes, and at most
     3 unpaid orders still held per mobile or account (bh24 db2, stg-money-3) */
  if not _ip_gate('storeorder' || _store_visitor(), 6, interval '10 minutes') then
    raise exception 'STORE_BUSY' using errcode = 'P0001';
  end if;
  /* review 2026-12-24: phone is a variable of this function, not an argument, so it cannot be written
     store_checkout.phone (only arguments take the function's name), and phone alone beside store_orders.phone is
     ambiguous: its value is copied under another name first */
  declare v_ph text := phone;
  begin
    if (select count(*) from store_orders x
         where x.status = 'pending' and (x.expires_at is null or x.expires_at > now())
           and (x.phone = v_ph or (p_id is not null and x.customer_id = p_id))) >= 3 then
      raise exception 'STORE_BUSY' using errcode = 'P0001';
    end if;
  end;$n$);

-- ── 7. stg8-8: only the messages after the last one held ──────────────────────────────────────────────────────
drop function if exists public.market_thread_get(text, text, bigint, bigint);
create or replace function public.market_thread_get(p_id text, p_token text, p_thread bigint, p_before bigint default null,
  p_after bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t market_threads%rowtype; v_buyer boolean; v_other text; v_blocked boolean; v_status text; v_city text;
        v_msgs jsonb; v_n integer; v_mine_wa text; v_other_wa text;
begin
  perform _mkt_enter(p_id, p_token);
  select * into t from market_threads where id = p_thread and (buyer_id = p_id or seller_id = p_id);
  if not found then raise exception 'MKT_GONE'; end if;
  v_buyer := t.buyer_id = p_id;
  v_other := case when v_buyer then t.seller_id else t.buyer_id end;
  if v_buyer and t.buyer_unread > 0 then update market_threads set buyer_unread = 0 where id = t.id;
  elsif not v_buyer and t.seller_unread > 0 then update market_threads set seller_unread = 0 where id = t.id;
  end if;
  v_blocked := _mkt_blocked(t.buyer_id, t.seller_id);
  select l.status, l.city into v_status, v_city from market_listings l where l.id = t.listing_id;
  v_mine_wa := case when v_buyer then t.buyer_wa else t.seller_wa end;
  v_other_wa := case when v_buyer then t.seller_wa else t.buyer_wa end;
  if p_after is not null then
    -- a poll: what came after the last message the page holds, oldest first, so nothing between is skipped
    -- (bh24 db2, stg8-8)
    select count(*), coalesce(jsonb_agg(_mkt_msg(z.m, case when v_buyer then 'buyer' else 'seller' end) order by (z.m).id)
                                filter (where z.rn <= 100), '[]'::jsonb)
      into v_n, v_msgs
      from (select m, row_number() over (order by m.id) as rn
              from market_messages m
             where m.thread_id = t.id and m.id > p_after
             order by m.id limit 101) z;
  else
    select count(*), coalesce(jsonb_agg(_mkt_msg(z.m, case when v_buyer then 'buyer' else 'seller' end) order by (z.m).id)
                                filter (where z.rn <= 100), '[]'::jsonb)
      into v_n, v_msgs
      from (select m, row_number() over (order by m.id desc) as rn
              from market_messages m
             where m.thread_id = t.id and (p_before is null or m.id < p_before)
             order by m.id desc limit 101) z;
  end if;
  return jsonb_build_object(
    'thread', _mkt_thread_base(t, p_id) || jsonb_build_object(
      'can_send', not v_blocked and v_status is not null and v_status not in ('held', 'hidden', 'deleted') and not _mkt_suspended(p_id),
      'blocked_by_me', exists (select 1 from market_blocks b where b.blocker_id = p_id and b.blocked_id = v_other),
      'reported', exists (select 1 from market_reports r where r.target = 'thread' and r.thread_id = t.id and r.reporter_id = p_id),
      'can_share_wa', v_mine_wa is null and _mkt_wa_why(p_id, t) is null,
      'my_wa_shared', v_mine_wa is not null,
      'other_wa', case when not v_blocked then v_other_wa end,
      'hub', coalesce(v_city = 'jeddah', false)),
    'messages', v_msgs,
    'more', v_n > 100);
end $$;
revoke all on function public.market_thread_get(text, text, bigint, bigint, bigint) from public;
grant execute on function public.market_thread_get(text, text, bigint, bigint, bigint) to anon, authenticated;

-- ── 8. stg8-5: one send with a logo is one send ───────────────────────────────────────────────────────────────
select pg_temp._bh24_sub('public.market_shop_apply(text,text,jsonb)',
$o$  if (select count(*) from market_events e
       where e.customer_id = p_id and e.actor_kind = 'customer' and e.action in ('shop_apply', 'shop_edit')
         and e.at > now() - interval '24 hours') >= 3 then$o$,
$n$  /* the form stores the logo, then sends the whole again with it: that second call, within 10 minutes of the send
     and once per send, is the same send (logged 'shop_logo' below, which this limit does not count)
     (bh24 db2, stg8-5) */
  if not (jsonb_typeof(p->'logo') = 'string'
          and coalesce((select e.action in ('shop_apply', 'shop_edit') and e.at > now() - interval '10 minutes'
                          from market_events e
                         where e.customer_id = p_id and e.actor_kind = 'customer'
                           and e.action in ('shop_apply', 'shop_edit', 'shop_logo')
                         order by e.at desc, e.id desc limit 1), false))
     and (select count(*) from market_events e
       where e.customer_id = p_id and e.actor_kind = 'customer' and e.action in ('shop_apply', 'shop_edit')
         and e.at > now() - interval '24 hours') >= 3 then$n$);
select pg_temp._bh24_sub('public.market_shop_apply(text,text,jsonb)',
$o$  perform _mkt_event('customer', p_id, 'shop', v_event, null, h.id, null, null, p_id,$o$,
$n$  if jsonb_typeof(p->'logo') = 'string'
     and coalesce((select e.action in ('shop_apply', 'shop_edit') and e.at > now() - interval '10 minutes'
                     from market_events e
                    where e.customer_id = p_id and e.actor_kind = 'customer'
                      and e.action in ('shop_apply', 'shop_edit', 'shop_logo')
                    order by e.at desc, e.id desc limit 1), false) then
    v_event := 'shop_logo';   -- (bh24 db2, stg8-5)
  end if;
  perform _mkt_event('customer', p_id, 'shop', v_event, null, h.id, null, null, p_id,$n$);

-- ── 9. stg-money-1: a gift card's code is money ───────────────────────────────────────────────────────────────
drop policy if exists "store gift cards staff read" on public.store_gift_cards;
create policy "store gift cards staff read" on public.store_gift_cards for select to authenticated
  using ((select public.is_admin()) or (select public._staff_cap('can_refund')));

create or replace function public.staff_store_gift_cards(p_limit integer default 500)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
/* The Store section's gift cards, newest first. The whole code only to those who issue and void cards (admin, or
   the refund right); anyone else sees its last 4 ('masked' true). */
declare v_full boolean;
begin
  if not is_staff() or not _staff_mod('store', false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  v_full := coalesce(is_admin(), false) or coalesce(_staff_cap('can_refund'), false);
  return coalesce((
    select jsonb_agg(_store_gift_json(x.g)
                     || jsonb_build_object('masked', not v_full,
                          'code', case when v_full then (x.g).code
                                       else 'GC-' || repeat(chr(8226), 4) || '-' || repeat(chr(8226), 4) || '-' || right((x.g).code, 4) end)
                     order by (x.g).created_at desc, (x.g).id)
      from (select g from store_gift_cards g order by g.created_at desc, g.id
             limit least(greatest(coalesce(p_limit, 500), 1), 2000)) x), '[]'::jsonb);
end $function$;
revoke all on function public.staff_store_gift_cards(integer) from public, anon;
grant execute on function public.staff_store_gift_cards(integer) to authenticated;

select pg_temp._bh24_sub('public._store_order_json(public.store_orders,boolean)',
$o$'gift_card_code', case when p_staff then (select g.code from store_gift_cards g where g.id = o.gift_card_id) end,$o$,
$n$'gift_card_code', case when p_staff then (select case when coalesce(is_admin(), false) or coalesce(_staff_cap('can_refund'), false) then g.code
                                                         else 'GC-' || repeat(chr(8226), 4) || '-' || repeat(chr(8226), 4) || '-' || right(g.code, 4) end /* (bh24 db2, stg-money-1) */
                                              from store_gift_cards g where g.id = o.gift_card_id) end,$n$);

-- ── 10. stg-money-4: the manager's word on what a cancel gives back at once ───────────────────────────────────
select pg_temp._bh24_sub('public.staff_store_order_cancel(uuid,text,text,text)',
$o$  if wal_room - kept > 0 then
    perform set_config('mm.wallet_op', left(coalesce(p_op, who), 40), true);$o$,
$n$  /* a paid order's wallet part and gift card part go back at once: a refund, so over the shop's limit the manager's
     word, as staff_pay_refund_begin and staff_store_return_decide ask it (bh24 db2, stg-money-4). An order never
     paid only lets its hold go. */
  if o.status <> 'pending'
     and not _mgr_ok('refund', greatest(wal_room - kept, 0) + coalesce(o.gift_paid, 0), p_approval) then
    raise exception 'MANAGER_REQUIRED' using errcode = '42501';
  end if;
  if wal_room - kept > 0 then
    perform set_config('mm.wallet_op', left(coalesce(p_op, who), 40), true);$n$);

-- ── Checks ────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare r record; f text;
begin
  for r in select * from (values
      ('public.pay_can_apply(text,uuid)', '_pay_key_ok'),
      ('public.store_order_get(text,bigint,text,text)', 'pickup_key'),
      ('public.customer_orders(text,text)', 'pickup_key'),
      ('public.staff_store_pickup_ok(bigint,text)', 'pickup_key'),
      ('public.market_save(text,text,bigint,boolean)', 'stg6-3'),
      ('public.store_checkout(text,text,text,jsonb)', 'stg-money-3'),
      ('public.market_thread_get(text,text,bigint,bigint,bigint)', 'p_after'),
      ('public.market_shop_apply(text,text,jsonb)', 'shop_logo'),
      ('public.staff_store_gift_cards(integer)', 'masked'),
      ('public._store_order_json(public.store_orders,boolean)', 'stg-money-1'),
      ('public.staff_store_order_cancel(uuid,text,text,text)', 'stg-money-4')) v(fn, mark) loop
    if not exists (select 1 from pg_proc p where p.oid = r.fn::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', r.fn;
    end if;
    if position(r.mark in pg_get_functiondef(r.fn::regprocedure)) = 0 then
      raise exception '% does not carry this file''s change (%)', r.fn, r.mark;
    end if;
  end loop;
  if not exists (select 1 from pg_proc p where p.oid = 'public._store_slot_days(jsonb,date,text)'::regprocedure and p.provolatile = 'i'
                   and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))
     or position('stg21-2' in pg_get_functiondef('public._store_slot_days(jsonb,date,text)'::regprocedure)) = 0 then
    raise exception '_store_slot_days is not IMMUTABLE, has no search_path, or lacks this file''s change';
  end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'market_thread_get') <> 1 then
    raise exception 'market_thread_get has more than one signature';
  end if;
  foreach f in array array['public.staff_store_pickup_ok(bigint,text)', 'public.staff_store_gift_cards(integer)',
                           'public.staff_store_order_cancel(uuid,text,text,text)', 'public._store_slot_days(jsonb,date,text)',
                           'public._store_order_json(public.store_orders,boolean)'] loop
    if has_function_privilege('anon', f, 'execute') then raise exception 'anon may run %', f; end if;
  end loop;
  if exists (select 1 from store_orders where pickup_key is null) then raise exception 'an order has no pickup_key'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225110100', 'bh24_db2_staging')
on conflict do nothing;

commit;

-- review 2026-12-24: a function was added or changed its arguments: the API re-reads the functions
notify pgrst, 'reload schema';

-- check: select to_regprocedure('public.pay_can_apply(text,uuid)') is not null as can_apply,
--               (select count(*) from public.store_orders where pickup_key is null) as no_pickup_key,
--               (select qual from pg_policies where tablename = 'store_gift_cards' and policyname = 'store gift cards staff read') as gift_policy,
--               (select rolname from pg_roles where rolname = 'market_writer') as writer_role,
--               (select version from supabase_migrations.schema_migrations where version = '20261225110100') as ledger;

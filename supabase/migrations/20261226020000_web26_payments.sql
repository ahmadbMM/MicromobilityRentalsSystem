-- number below main: applied to staging on 2026-12-25; on production it waits for the launch of the payments, the store and the Marketplace
-- ============================================================================
-- 20261226020000_web26_payments.sql   The website round of 25 December 2026, package d2: online payments and the store's
-- papers. STAGING ONLY in effect: production has no online payments and no store orders. On a database without the payments
-- table this file changes nothing, says so in a notice and writes its ledger row; run it again there after the payments and
-- store files (20261110150000 to 20261225200300) the day they go to production. Idempotent: safe to run twice.
--
-- What and why, by item:
--
--  refund-seen (store-payments-9)
--     A refund or a void made on Moyasar's or Tabby's own dashboard never reached our records: the payment stayed "paid",
--     the order showed no refund, and a refund staff had already made there was still offered to be sent again. New
--     pay_refund_seen(p_key, p_provider, p_provider_id, p_refunded_halalas): the website's server tells what the provider has
--     given back of one of its payments IN ALL. What our own card refunds of it do not account for is recorded as given back
--     there: it closes the refund still owed (or failed) of exactly that amount, or all the open ones when they add up to it,
--     else it goes in as a new refund, done, by "Moyasar dashboard" / "Tabby dashboard" (payment_refunds.source = 'provider').
--     No money is sent. It is a total, so a webhook that comes twice or late adds nothing. While a card refund of ours is on
--     its way it answers 'waiting' and changes nothing: the website tells the total again once that one is settled.
--     A top-up's money leaves the wallet again; what was spent already is said in the refund's error text.
--
--  credit-notes (store-payments-7, and the empty columns of store-payments-6)
--     Money given back on an invoiced store order had no document. Each amount given back now gets a credit note with its own
--     running number (CN-000001...), the VAT inside it, where the money went, why, and the return whose lines came back:
--       * a refund of the order's payment recorded done (to the card or into the wallet, sent here or at the provider);
--       * the wallet's part back into the wallet (a 'sale_back' line of receipt 'ord-<no>');
--       * the gift card's part back onto the card that paid.
--     One note for each of them (its source is unique). Never for an order without an invoice number, never for money the
--     invoice was not paid with (a card charged twice, a wrong amount), and never more than the invoice in all, in money or in
--     VAT. Voided gift cards carry no VAT, as none was charged when they were sold. The order's JSON (customer and staff)
--     gains 'credit_notes' and 'zatca'. store_orders.zatca and store_credit_notes.zatca stay empty until a certified e-invoicing
--     service is connected. Refunds done before this file get no note (nothing is filled in afterwards).
--     payment_refunds.origin keeps the first reason of a refund ("return <request>"): staff's own words replace the reason
--     when they send it.
--
--  buyer-record (store-payments-3)
--     pay_view's buyer block of a store order also says since when the buyer has an account, how many orders they paid and
--     their last ten, for Tabby's scoring. The website's server reads it with its key; no page sends it to a browser.
--
--  open-payment
--     A locker, an add-on or a dearer session taken while a ride's card payment stood open made that payment land short of
--     the bill: it was given back whole and the ride stayed unpaid. The website's payment page asks pay_booking_start again
--     as Pay is tapped (its half, in the website's staging) and that function already opened a new payment for the new bill,
--     but left the old one open beside it with the place's hold: the new page showed no time limit while the old one's ran,
--     and the place was let go under it. Rule now, all of it in pay_booking_start: the payment that is no longer the bill is
--     CLOSED as the rider asks to pay, and the new one takes over the hold of the places it pays, to the same minute.
--       * Not at the moment the price moves: the rider's browser charges the card by itself, so a row closed meanwhile stops
--         nothing, and the payment that holds a place is that place's clock (a closed one is never run out by _pay_tick, so
--         the place would be held for ever, or its hold lost).
--       * Not by refusing the change: the rider and the desk could then add nothing for up to an hour after a payment page
--         was merely opened.
--       * A payment that also holds a place the new one does not pay keeps running, as before.
--       * Money that still lands on the closed payment is applied by pay_settle / _pay_apply as before (neither is touched):
--         it pays the ride when it covers the bill, the rest given back, and is given back whole when it does not.
--     With it, in the same function: the open payment is locked before the bookings, the order pay_settle, _pay_tick,
--     pay_hold_extend and pay_booking_cancel take them in (it was the other way round); two calls of one rider take turns, so
--     a double tap answers the same payment; and a ride that owes nothing any more is no longer let go as unpaid when the
--     payment that held it runs out.
--
--  slot-change
--     A pickup slot after midnight (00:30) is kept under the evening's day, so "Change time" closed a day too early: the
--     cut-off counted from 00:30 of the evening's own day. store_after_slot_change now counts a pickup that starts before 06:00
--     as the day after, as the website does (slotStartDay). A delivery's time is counted as before.
--
-- How, and which live text each patch expects:
--   Patched in place (pg_get_functiondef + replace: each old text exactly once or the file stops with nothing changed; all of it
--   code, no comment; skipped with a notice when this file's own code is there already):
--     pay_booking_start(text,text,text,text[],boolean,boolean,text)   20261111235200_bh11_payments (no later file)
--     pay_view(text,uuid)                                             20261115235500_store_build (no later file)
--     _store_order_sx(store_orders,boolean)                           20261119300000_sx_do_all (no later file)
--     store_after_slot_change(text,bigint,text,date,text)             20261119300000_sx_do_all (no later file)
--   (looked for in every file up to 20261225200500, the full review's 20261225120000 and 20261225200000 to 200500 included.)
--   New: pay_refund_seen, _pay_refund_origin, _store_credit_note, _store_credit_follow, _store_buyer_record; the tables
--   store_credit_counter and store_credit_notes; the columns payment_refunds.source, payment_refunds.origin,
--   store_orders.zatca; the triggers payment_refunds_origin, store_credit_refund (payment_refunds), store_credit_wallet
--   (wallet_ledger), store_credit_gift (store_gift_card_moves).
--
-- Data: no existing row is changed. store_credit_notes has no delete cascade (a document that was issued is kept): a staging
-- clean-up that deletes orders deletes their notes first.
--
-- Rollback (each on its own):
--   refund-seen:   drop function public.pay_refund_seen(text,text,text,integer);
--   credit-notes:  drop trigger store_credit_refund on payment_refunds; drop trigger store_credit_wallet on wallet_ledger;
--                  drop trigger store_credit_gift on store_gift_card_moves; drop trigger payment_refunds_origin on
--                  payment_refunds; then _store_order_sx of 20261119300000 run again (the two keys go), then drop function
--                  _store_credit_follow(), _store_credit_note(uuid,text,numeric,text,text,uuid,boolean), _pay_refund_origin().
--                  The tables and columns can stay: nothing reads them then.
--   buyer-record:  replace "|| _store_buyer_record(o)" in pay_view with nothing, then drop function
--                  _store_buyer_record(store_orders).
--   open-payment:  pay_booking_start of 20261111235200 run again.
--   slot-change:   in store_after_slot_change put back starts := (cur_day::date + cur_from::time) at time zone 'Asia/Riyadh';
--   and: delete from supabase_migrations.schema_migrations where version = '20261226020000'; notify pgrst, 'reload schema';
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- an earlier file run in the same SQL editor session may have left a helper of this name
drop function if exists pg_temp._web26_pay(text, text, text, text);
create function pg_temp._web26_pay(p_fn text, p_src text, p_old text, p_new text) returns text
language plpgsql as $h$
declare n int := (length(p_src) - length(replace(p_src, p_old, ''))) / length(p_old);
begin
  if n <> 1 then
    raise exception 'web26_payments: % holds the old text % times, expected once: [%]. Nothing was changed', p_fn, n, left(p_old, 120);
  end if;
  return replace(p_src, p_old, p_new);
end $h$;

-- ── 1. refund-seen: what the provider gave back on its own dashboard ──────────────────────────────────────────────
do $seen$
begin
  if to_regclass('public.payments') is null then
    raise notice 'web26_payments: no online payments on this database (production): nothing is made, only the ledger row is written';
    return;
  end if;
  if to_regclass('public.payment_refunds') is null or to_regclass('public.payment_attempts') is null
     or to_regprocedure('public.pay_refund_done(text,uuid,boolean,integer,text)') is null then
    raise exception 'web26_payments: the payments table is here without its refunds: apply 20261110150000_online_payments first';
  end if;

  alter table public.payment_refunds
    add column if not exists source text constraint payment_refunds_source_check check (source is null or source = 'provider');
  comment on column public.payment_refunds.source is
    'null: decided here. provider: made on the provider''s own dashboard and read from its total (pay_refund_seen); no money was sent from here';

  execute $x$
create or replace function public.pay_refund_seen(p_key text, p_provider text, p_provider_id text, p_refunded_halalas integer)
returns jsonb
language plpgsql security definer set search_path = public as $fn$
/* What the provider says it has given back in all of one of its payments: Moyasar's refunded total (a void: the whole amount),
   the sum of Tabby's refunds. What our own card refunds of it do not account for was given back on the provider's own dashboard
   and is recorded here so; no money is sent. It is a total: told twice or late, it adds nothing. While a card refund of ours is on
   its way nothing is judged ('waiting'): the website tells the total again once that one is settled. */
declare a payment_attempts%rowtype; p payments%rowtype; r payment_refunds%rowtype; tot numeric; done_sum numeric; owed numeric;
        part numeric; on_way boolean; own boolean; one uuid; ids uuid[]; acct text; bal numeric; take numeric; err text; nm text;
        who text := case when p_provider = 'tabby' then 'Tabby dashboard' else 'Moyasar dashboard' end;
begin
  if not _pay_key_ok(p_key) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  select * into a from payment_attempts where provider_id = p_provider_id;
  if a.provider_id is null then return jsonb_build_object('ok', true, 'seen', 0); end if;  -- no payment of ours
  /* the refunds' rows, then the payment's: the order pay_refund_done and staff_pay_refund_begin take them in. What is judged
     below is read after both, so two webhooks at once count one after the other */
  perform 1 from payment_refunds x where x.payment_id = a.payment_id and x.provider_id = p_provider_id order by x.id for update;
  select * into p from payments where id = a.payment_id for update;
  own := coalesce(p.provider_id = p_provider_id, false);
  /* never more than was taken: the payment's own amount, which pay_settle checked, or what another attempt of it took */
  tot := least(round(greatest(coalesce(p_refunded_halalas, 0), 0) / 100.0, 2), case when own then p.amount else a.amount end);
  select coalesce(sum(x.amount) filter (where x.status = 'done'), 0), coalesce(bool_or(x.status = 'pending'), false)
    into done_sum, on_way
    from payment_refunds x where x.payment_id = p.id and x.provider_id = p_provider_id and x.dest = 'card';
  if on_way then return jsonb_build_object('ok', true, 'status', p.status, 'seen', 0, 'waiting', true); end if;
  part := round(tot - done_sum, 2);
  if part <= 0 then return jsonb_build_object('ok', true, 'status', p.status, 'seen', 0); end if;

  /* the refunds still owed, or that failed, which this money is: one of exactly this amount, else all of them when they add up
     to it. They are done, and are not offered to be sent again */
  select (array_agg(x.id order by x.created_at, x.id) filter (where x.amount = part))[1], array_agg(x.id), sum(x.amount)
    into one, ids, owed
    from payment_refunds x where x.payment_id = p.id and x.provider_id = p_provider_id and x.status in ('due', 'failed');
  ids := case when one is not null then array[one] when owed = part then ids end;
  /* another attempt of the payment (never applied, or paid twice) with no refund open on it: nothing here was bought with it */
  if ids is null and not own then return jsonb_build_object('ok', true, 'status', p.status, 'seen', 0); end if;

  if own and p.kind = 'topup' then
    /* a top-up's money is in the wallet: out of it again, as far as it is still there. The card has all of it back either way,
       and the refund says what the wallet no longer held */
    acct := _wallet_owner(p.customer_id);
    select w.balance into bal from wallet_balances w where w.customer_id = acct for update;
    take := least(part, coalesce(bal, 0));
    if take > 0 then
      perform set_config('mm.wallet_op', who, true);
      perform set_config('mm.wallet_note', 'refunded at the provider', true);
      perform _wallet_post(acct, -take, 'takeout', 'online', null, null, 'pay-' || p.id, null);
      perform set_config('mm.wallet_op', '', true);
      perform set_config('mm.wallet_note', '', true);
    end if;
    if take < part then err := round(part - take, 2)::text || ' SAR of it was spent from the wallet already'; end if;
  end if;

  if ids is not null then
    update payment_refunds set dest = 'card', status = 'done', source = 'provider', error = err, done_at = now(),
                               by_name = coalesce(by_name, who)
     where id = any(ids);
  else
    /* it goes in as a refund from the staff page does (staff_pay_refund_begin), with what follows from it: its booking, so that
       the booking cancelled later is not owed it again, and _xp_refund_guard, which takes the lessons refunded off a pack and
       voids a gift's code. That guard refuses while a booking still carries the code; this money has gone back all the same, so
       then it goes in as 'system', which the guard lets by, and the refund says the code was left for staff */
    foreach nm in array array[who, 'system'] loop
      begin
        insert into payment_refunds (payment_id, provider_id, amount, dest, status, reason, booking_id, order_id, by_name, source, error, done_at)
        values (p.id, p_provider_id, part, 'card', 'done', 'refunded at the provider',
                case when p.kind = 'booking' and array_length(p.refs, 1) = 1 then p.refs[1] end,
                case when p.kind = 'order' then p.ref::uuid end, nm, 'provider', err, now())
        returning * into r;
        exit;
      exception when raise_exception then
        if nm = 'system' then raise; end if;
        err := 'a booking still carries its code: the code was left as it is';
      end;
    end loop;
    if r.by_name is distinct from who then update payment_refunds set by_name = who where id = r.id; end if;
    ids := array[r.id];
  end if;

  if own then
    update payments set refunded = least(greatest(refunded, tot), amount),
                        status = case when greatest(refunded, tot) >= amount then 'refunded' else 'partly_refunded' end
     where id = p.id returning * into p;
    /* a workshop job this payment paid is to pay again once the payment is refunded whole, as pay_refund_done leaves it */
    if p.kind = 'workshop' then
      update workshop_jobs set paid_at = null, paid_receipt = null
       where paid_receipt = 'pay-' || p.id
         and p.refunded + coalesce((select sum(w.amount) from payment_refunds w where w.payment_id = p.id and w.dest = 'wallet'
                                      and w.status = 'done' and w.provider_id is not distinct from p.provider_id), 0) >= p.amount;
    end if;
  end if;
  for r in select * from payment_refunds where id = any(ids) and order_id is not null order by created_at, id loop
    /* the note stays exactly "<amount> SAR": the customer's order page reads it as a refund to the card, in their language */
    insert into store_order_events (order_id, status, note, by_name) values (r.order_id, 'refund', r.amount::text || ' SAR', who);
    update store_orders set status = 'refunded'
     where id = r.order_id and status = 'cancelled'
       and (select coalesce(sum(x.amount), 0) from payment_refunds x where x.order_id = r.order_id and x.status = 'done' and x.dest in ('card', 'wallet'))
           >= total - wallet_paid - gift_paid;
  end loop;
  perform _pay_event(p.id, 'refund', 'done', p_provider_id, part::text || ' SAR, ' || who);
  return jsonb_build_object('ok', true, 'status', p.status, 'seen', part);
end $fn$;
$x$;
  revoke all on function public.pay_refund_seen(text, text, text, integer) from public;
  grant execute on function public.pay_refund_seen(text, text, text, integer) to anon, authenticated;  -- the server key opens it (_pay_key_ok)
end $seen$;

-- ── 2. credit-notes ───────────────────────────────────────────────────────────────────────────────────────────────
do $credit$
declare f regprocedure; d text;
begin
  if to_regclass('public.payments') is null or to_regclass('public.store_orders') is null then
    raise notice 'web26_payments: no store orders with online payments on this database: no credit notes made';
    return;
  end if;
  if to_regclass('public.store_order_items') is null or to_regclass('public.store_gift_card_moves') is null
     or to_regclass('public.store_return_requests') is null or to_regclass('public.wallet_ledger') is null
     or not exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'store_orders'
                       and c.column_name = 'invoice_no') then
    raise exception 'web26_payments: the store here is older than its gift cards, returns and invoice numbers: apply 20261115235500_store_build first';
  end if;
  f := to_regprocedure('public._store_order_sx(public.store_orders,boolean)');
  if f is null then raise exception 'web26_payments: _store_order_sx is missing: apply 20261119300000_sx_do_all first'; end if;

  create table if not exists public.store_credit_counter (
    id      boolean primary key default true check (id),
    last_no bigint not null default 0 check (last_no >= 0)
  );
  alter table public.store_credit_counter enable row level security;
  revoke all on public.store_credit_counter from public, anon, authenticated;

  create table if not exists public.store_credit_notes (
    no        bigint primary key,                                          -- its own series, shown "CN-000001"
    order_id  uuid not null references public.store_orders (id),           -- no cascade: a document that was issued is kept
    src       text not null unique,                                        -- the money given back, noted once:
                                                                           --   refund:<payment_refunds.id> | wallet:<wallet_ledger.id> | gift:<store_gift_card_moves.id>
    amount    numeric(10,2) not null check (amount > 0),
    vat       numeric(10,2) not null check (vat >= 0 and vat <= amount),   -- the VAT inside the amount
    dest      text not null check (dest in ('card', 'wallet', 'gift')),
    reason    text not null check (reason in ('return', 'cancelled', 'other')),
    return_id uuid references public.store_return_requests (id),           -- the return whose lines came back
    zatca     jsonb check (zatca is null or (jsonb_typeof(zatca) = 'object' and pg_column_size(zatca) < 4000)),
    at        timestamptz not null default now()
  );
  create index if not exists store_credit_notes_order on public.store_credit_notes (order_id, no);
  alter table public.store_credit_notes enable row level security;
  revoke all on public.store_credit_notes from public, anon, authenticated;
  grant select on public.store_credit_notes to authenticated;             -- staff only, as the store's other tables
  drop policy if exists "store credit notes staff read" on public.store_credit_notes;
  create policy "store credit notes staff read" on public.store_credit_notes for select to authenticated using ((select is_staff()));

  alter table public.store_orders
    add column if not exists zatca jsonb constraint store_orders_zatca_check
      check (zatca is null or (jsonb_typeof(zatca) = 'object' and pg_column_size(zatca) < 4000));
  comment on column public.store_orders.zatca is
    'what the certified e-invoicing service answers for this invoice: {uuid, hash, qr, status}; empty until one is connected';

  alter table public.payment_refunds add column if not exists origin text;
  comment on column public.payment_refunds.origin is
    'the reason this refund was first owed for ("return <request id>", "gift cards voided"...): staff''s words replace reason when they send it';

  execute $x$
create or replace function public._pay_refund_origin() returns trigger
language plpgsql set search_path = public as $fn$
begin
  if tg_op = 'INSERT' then new.origin := coalesce(new.origin, new.reason);
  else new.origin := coalesce(old.origin, old.reason); end if;
  return new;
end $fn$;
$x$;
  revoke all on function public._pay_refund_origin() from public, anon, authenticated;
  drop trigger if exists payment_refunds_origin on public.payment_refunds;
  create trigger payment_refunds_origin before insert or update on public.payment_refunds
    for each row execute function public._pay_refund_origin();

  execute $x$
create or replace function public._store_credit_note(p_order uuid, p_src text, p_amount numeric, p_dest text, p_reason text,
                                                     p_return uuid, p_novat boolean) returns void
language plpgsql security definer set search_path = public as $fn$
/* One credit note for one amount given back on an invoiced order: its number, and the VAT inside it. The order's row is locked
   first, so two refunds of one order take turns and what was noted before is read after the turn; the counter last. */
declare o store_orders%rowtype; had numeric; had_vat numeric; inv_vat numeric; amt numeric; v numeric; n bigint;
begin
  if p_order is null or coalesce(p_amount, 0) <= 0 then return; end if;
  select * into o from store_orders where id = p_order for update;
  if o.id is null or o.invoice_no is null then return; end if;  -- never invoiced: nothing to correct
  if exists (select 1 from store_credit_notes c where c.src = p_src) then return; end if;
  select coalesce(sum(c.amount), 0), coalesce(sum(c.vat), 0) into had, had_vat from store_credit_notes c where c.order_id = o.id;
  /* never more than the invoice in all: money given back on top of it (into the wallet here and to the card at the provider)
     corrects no invoice */
  amt := least(round(p_amount, 2), o.total - had);
  if amt <= 0 then return; end if;
  /* the invoice's VAT as _store_order_json gives it (a gift card is a voucher: no VAT when it is sold). A note carries its share;
     the one that gives back the last of the invoice takes the VAT that is left, to the halala */
  inv_vat := round(greatest(o.total - coalesce((select sum(i.unit_price * i.qty) from store_order_items i
                                                 where i.order_id = o.id and i.gift_card), 0), 0) * 15 / 115, 2);
  v := case when p_novat then 0
            when had + amt >= o.total then inv_vat - had_vat
            else least(round(amt * 15 / 115, 2), inv_vat - had_vat) end;
  v := least(greatest(v, 0), amt);
  insert into store_credit_counter (id, last_no) values (true, 0) on conflict (id) do nothing;
  update store_credit_counter set last_no = last_no + 1 where id returning last_no into n;
  insert into store_credit_notes (no, order_id, src, amount, vat, dest, reason, return_id)
  values (n, o.id, p_src, amt, v, p_dest, p_reason, p_return);
end $fn$;
$x$;
  revoke all on function public._store_credit_note(uuid, text, numeric, text, text, uuid, boolean) from public, anon, authenticated;

  execute $x$
create or replace function public._store_credit_follow() returns trigger
language plpgsql security definer set search_path = public as $fn$
/* The three places the order's own JSON reads its refunds from, each noted once (_store_credit_note). */
declare p payments%rowtype; o store_orders%rowtype; rid uuid; ret boolean := false; gcv boolean := false; why text;
begin
  if tg_table_name = 'payment_refunds' then
    /* a refund recorded done, to the card or into the wallet (pay_refund_done, pay_refund_seen, staff_pay_refund_begin) */
    if tg_op = 'UPDATE' then
      if old.status = 'done' then return null; end if;
    end if;
    if new.dest is null or new.dest not in ('card', 'wallet') then return null; end if;
    select * into p from payments where id = new.payment_id;
    /* only the money the invoice was paid with: the card charged twice, or a wrong amount, never was on it */
    if p.id is null or p.kind <> 'order' or p.ref !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
       or new.provider_id is distinct from p.provider_id then
      return null;
    end if;
    select * into o from store_orders where id = p.ref::uuid and payment_id = p.id;
    if o.id is null then return null; end if;
    ret := coalesce(new.origin, '') like 'return %';
    gcv := coalesce(new.origin, '') = 'gift cards voided';
    if ret then
      select r.id into rid from store_return_requests r
       where r.order_id = o.id and r.id = substring(new.origin from '^return ([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$')::uuid;
    end if;
    why := case when ret or gcv then 'return' when o.status in ('cancelled', 'refunded') then 'cancelled' else 'other' end;
    perform _store_credit_note(o.id, 'refund:' || new.id, new.amount, new.dest, why, rid, gcv);
  elsif tg_table_name = 'wallet_ledger' then
    /* the wallet's part (or a dead gift card's) back into the wallet: on a return, whose request is still open while it is decided,
       on gift cards voided, else on a cancel */
    select * into o from store_orders where no = substring(new.receipt_id from '^ord-([0-9]{1,15})$')::bigint;
    if o.id is null then return null; end if;
    ret := coalesce(new.note, '') like 'return MM-%';
    gcv := coalesce(new.note, '') like 'gift cards voided%';
    if ret then
      select r.id into rid from store_return_requests r where r.order_id = o.id and r.kind = 'return' and r.status = 'open';
    end if;
    perform _store_credit_note(o.id, 'wallet:' || new.id, new.amount, 'wallet',
                               case when ret or gcv then 'return' else 'cancelled' end, rid, gcv);
  else
    /* the gift card's part back onto the card that paid: 'refund' on a return, 'back' on a cancel (_store_gift_return) */
    select * into o from store_orders where id = new.order_id and gift_card_id = new.card_id;
    if o.id is null then return null; end if;
    ret := new.kind = 'refund';
    if ret then
      select r.id into rid from store_return_requests r where r.order_id = o.id and r.kind = 'return' and r.status = 'open';
    end if;
    perform _store_credit_note(o.id, 'gift:' || new.id, new.amount, 'gift', case when ret then 'return' else 'cancelled' end, rid, false);
  end if;
  return null;
end $fn$;
$x$;
  revoke all on function public._store_credit_follow() from public, anon, authenticated;

  drop trigger if exists store_credit_refund on public.payment_refunds;
  create trigger store_credit_refund after insert or update of status on public.payment_refunds
    for each row when (new.status = 'done') execute function public._store_credit_follow();
  drop trigger if exists store_credit_wallet on public.wallet_ledger;
  create trigger store_credit_wallet after insert on public.wallet_ledger
    for each row when (new.kind = 'sale_back' and new.receipt_id like 'ord-%' and new.amount > 0) execute function public._store_credit_follow();
  drop trigger if exists store_credit_gift on public.store_gift_card_moves;
  create trigger store_credit_gift after insert on public.store_gift_card_moves
    for each row when (new.kind in ('back', 'refund') and new.order_id is not null and new.amount > 0) execute function public._store_credit_follow();

  -- the order's JSON, for its customer and for staff: two keys more in the small function _store_order_json merges last
  d := pg_get_functiondef(f);
  if position($m$'credit_notes', coalesce(($m$ in d) > 0 then
    raise notice 'web26_payments: _store_order_sx already carries the credit notes';
  else
    execute pg_temp._web26_pay('_store_order_sx', d,
      $a$'quote_no', (select q.no from store_quotes q where q.id = o.quote_id)$a$,
      $b$'quote_no', (select q.no from store_quotes q where q.id = o.quote_id),
    'zatca', o.zatca,
    'credit_notes', coalesce((select jsonb_agg(jsonb_build_object(
        'number', 'CN-' || case when length(c.no::text) >= 6 then c.no::text else lpad(c.no::text, 6, '0') end,
        'at', c.at, 'amount', c.amount, 'vat', c.vat, 'dest', c.dest, 'reason', c.reason,
        'items', (select r.items from store_return_requests r where r.id = c.return_id), 'zatca', c.zatca) order by c.no)
      from store_credit_notes c where c.order_id = o.id), '[]'::jsonb)$b$);
  end if;
end $credit$;

-- ── 3. buyer-record: the buyer's own record with the store, for Tabby's scoring ───────────────────────────────────
do $buyer$
declare d text;
begin
  if to_regclass('public.payments') is null or to_regclass('public.store_orders') is null then
    raise notice 'web26_payments: no store orders with online payments on this database: no buyer''s record made';
    return;
  end if;
  if to_regprocedure('public.pay_view(text,uuid)') is null then
    raise exception 'web26_payments: pay_view is missing: apply 20261110150000_online_payments and 20261115235500_store_build first';
  end if;
  execute $x$
create or replace function public._store_buyer_record(o store_orders) returns jsonb
language sql stable security definer set search_path = public as $fn$
  /* {} for a guest: nothing is known of them */
  select case when o.customer_id is null then '{}'::jsonb else jsonb_build_object(
    'since', (select c.created_at from customers c where c.id = o.customer_id),
    'paid_orders', (select count(*) from store_orders x
                     where x.customer_id = o.customer_id and x.id <> o.id and x.paid_at is not null
                       and x.status not in ('cancelled', 'refunded')),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('at', x.created_at, 'amount', x.total, 'status', x.status, 'method', p.method)
                                         order by x.created_at desc)
                          from (select y.created_at, y.total, y.status, y.payment_id from store_orders y
                                 where y.customer_id = o.customer_id and y.id <> o.id and y.paid_at is not null
                                 order by y.created_at desc limit 10) x
                          left join payments p on p.id = x.payment_id), '[]'::jsonb)) end
$fn$;
$x$;
  revoke all on function public._store_buyer_record(public.store_orders) from public, anon, authenticated;

  d := pg_get_functiondef('public.pay_view(text,uuid)'::regprocedure);
  if position('_store_buyer_record(o)' in d) > 0 then
    raise notice 'web26_payments: pay_view already carries the buyer''s record';
  else
    execute pg_temp._web26_pay('pay_view', d,
      $a$jsonb_build_object('name', o.name, 'phone', o.phone, 'email', o.email)$a$,
      $b$jsonb_build_object('name', o.name, 'phone', o.phone, 'email', o.email) || _store_buyer_record(o)$b$);
  end if;
end $buyer$;

-- ── 4. open-payment: the payment that is no longer the bill is closed, and its hold goes on with the new one ──────
do $open$
declare f regprocedure := to_regprocedure('public.pay_booking_start(text,text,text,text[],boolean,boolean,text)'); d text;
begin
  if to_regclass('public.payments') is null then
    raise notice 'web26_payments: no online payments on this database: pay_booking_start is not there to patch';
    return;
  end if;
  if f is null then
    raise exception 'web26_payments: pay_booking_start is missing: apply 20261110150000_online_payments and 20261111235200_bh11_payments first';
  end if;
  d := pg_get_functiondef(f);
  if position('created_at = op.created_at' in d) > 0 then
    raise notice 'web26_payments: pay_booking_start already closes a payment that is no longer the bill';
    return;
  end if;
  -- one call of a rider at a time: the second of a double tap reads what the first one made
  d := pg_temp._web26_pay('pay_booking_start', d, 'select * into op from payments',
$b$perform pg_advisory_xact_lock(hashtext('paystart:' || p_id));
  select * into op from payments$b$);
  -- the open payment is locked before the bookings: one being settled this moment is waited for, and then reads as paid
  d := pg_temp._web26_pay('pay_booking_start', d, 'order by created_at desc limit 1;', 'order by created_at desc limit 1 for update;');
  -- a ride that owes nothing now
  d := pg_temp._web26_pay('pay_booking_start', d, 'if due <= 0 then continue; end if;',
$b$if due <= 0 then
      /* nothing is owed for it any more: its place is the rider's, and is not let go when the payment that held it runs out
         (website round, 20261226020000) */
      update queue_entries set pay_hold_until = null where id = q.id and pay_hold_until is not null;
      continue;
    end if;$b$);
  -- the new payment takes over the hold
  d := pg_temp._web26_pay('pay_booking_start', d, 'where id = any(p.refs) and pay_hold_until is null;',
$b$where id = any(p.refs) and pay_hold_until is null;
  /* the open payment that holds places this one pays now (a price that moved while its page stood open), and holds no place this one
     does not pay: this one takes its hold over, to the same minute and counted from when paying began (pay_hold_extend never goes
     past twice the hold), and the old one is closed. The place runs out with the page the rider is on, and one payment is open for
     it. Money that still lands on the closed one is applied or given back by pay_settle, as any late payment's. Another payment
     being settled this moment is left alone (website round, 20261226020000) */
  if not p_hold then
    select x.* into op from payments x
     where x.id in (select e.payment_id from queue_entries e where e.id = any(p.refs) and e.pay_hold_until is not null)
       and x.kind = 'booking' and x.status = 'initiated' and x.hold and x.expires_at > now() and x.id <> p.id
       and not exists (select 1 from queue_entries e
                        where e.payment_id = x.id and not (e.id = any(p.refs)) and e.pay_hold_until is not null
                          and not coalesce(e.paid, false) and coalesce(e.status, '') in ('waiting', 'waitlist'))
     order by x.expires_at, x.id limit 1 for update skip locked;
    if op.id is not null then
      update queue_entries set payment_id = p.id where id = any(p.refs) and payment_id = op.id and pay_hold_until is not null;
      update payments set hold = true, expires_at = op.expires_at, created_at = op.created_at where id = p.id returning * into p;
      update payments set status = 'cancelled' where id = op.id;
      perform _pay_event(op.id, 'start', 'cancelled', null, 'replaced by a new payment');
    end if;
  end if;$b$);
  execute d;
end $open$;

-- ── 5. slot-change: a pickup after midnight is on the day after the evening it is kept under ──────────────────────
do $slot$
declare f regprocedure := to_regprocedure('public.store_after_slot_change(text,bigint,text,date,text)'); d text;
begin
  if f is null then
    raise notice 'web26_payments: no store_after_slot_change on this database: nothing to patch';
    return;
  end if;
  d := pg_get_functiondef(f);
  if position($m$cur_from::time < time '06:00'$m$ in d) > 0 then
    raise notice 'web26_payments: store_after_slot_change already counts a pickup after midnight as the next day';
    return;
  end if;
  execute pg_temp._web26_pay('store_after_slot_change', d,
    $a$starts := (cur_day::date + cur_from::time) at time zone 'Asia/Riyadh';$a$,
    $b$starts := ((cur_day::date + case when o.fulfil = 'pickup' and cur_from::time < time '06:00' then 1 else 0 end) + cur_from::time) at time zone 'Asia/Riyadh';$b$);
end $slot$;

drop function if exists pg_temp._web26_pay(text, text, text, text);

-- ── 6. The ledger row, and the checks ─────────────────────────────────────────────────────────────────────────────
insert into supabase_migrations.schema_migrations (version, name)
values ('20261226020000', 'web26_payments')
on conflict (version) do nothing;

do $chk$
declare r record; o oid;
begin
  o := to_regprocedure('public.store_after_slot_change(text,bigint,text,date,text)');
  if o is not null and not (select p.prosecdef and p.provolatile = 'v' and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=%'
                                   and has_function_privilege('anon', o, 'execute') and has_function_privilege('authenticated', o, 'execute')
                              from pg_proc p where p.oid = o) then
    raise exception 'web26_payments: store_after_slot_change lost security definer, its search_path or its grants';
  end if;
  if to_regclass('public.payments') is null then return; end if;
  -- every definer function made or patched here is one still, with its search_path; the ones only our own functions call are
  -- closed to every client, and the website's ones are open to it (the server key lets them in)
  for r in select * from (values
      ('pay_refund_seen', true, 'v'), ('pay_booking_start', true, 'v'), ('pay_view', true, 's'),
      ('_store_credit_note', false, 'v'), ('_store_credit_follow', false, 'v'), ('_store_buyer_record', false, 's'),
      ('_store_order_sx', false, 's')) v(fn, client, vol) loop
    if to_regclass('public.store_orders') is null and r.fn like '\_store\_%' then continue; end if;
    if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn) <> 1 then
      raise exception 'web26_payments: % is missing, or there are two of it', r.fn;
    end if;
    select p.oid into o from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.fn;
    if not (select p.prosecdef and p.provolatile = r.vol and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=%'
              from pg_proc p where p.oid = o) then
      raise exception 'web26_payments: % lost security definer, its search_path or its volatility', r.fn;
    end if;
    if has_function_privilege('anon', o, 'execute') is distinct from r.client
       or has_function_privilege('authenticated', o, 'execute') is distinct from r.client then
      raise exception 'web26_payments: the grants of % are wrong', r.fn;
    end if;
  end loop;
  if to_regclass('public.store_orders') is null then return; end if;
  if (select count(*) from pg_trigger t where not t.tgisinternal and t.tgenabled <> 'D'
         and ((t.tgrelid = 'public.payment_refunds'::regclass and t.tgname in ('payment_refunds_origin', 'store_credit_refund'))
              or (t.tgrelid = 'public.wallet_ledger'::regclass and t.tgname = 'store_credit_wallet')
              or (t.tgrelid = 'public.store_gift_card_moves'::regclass and t.tgname = 'store_credit_gift'))) <> 4 then
    raise exception 'web26_payments: a credit note trigger is missing';
  end if;
  if exists (select 1 from pg_class c where c.oid in ('public.store_credit_notes'::regclass, 'public.store_credit_counter'::regclass) and not c.relrowsecurity)
     or has_table_privilege('anon', 'public.store_credit_notes', 'select')
     or has_table_privilege('authenticated', 'public.store_credit_notes', 'insert, update, delete')
     or has_table_privilege('authenticated', 'public.store_credit_counter', 'select, insert, update, delete') then
    raise exception 'web26_payments: the credit note tables are open';
  end if;
end $chk$;

commit;

-- check: select version from supabase_migrations.schema_migrations where version = '20261226020000';
--        select proname, prosecdef, proconfig, proacl from pg_proc where pronamespace = 'public'::regnamespace
--          and proname in ('pay_refund_seen', 'pay_booking_start', 'pay_view', '_store_order_sx', '_store_credit_note', '_store_buyer_record');
--        select no, order_id, src, amount, vat, dest, reason, at from store_credit_notes order by no desc limit 20;
notify pgrst, 'reload schema';

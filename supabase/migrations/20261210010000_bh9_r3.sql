-- ============================================================================
-- 20261210010000_bh9_r3: database fixes from the 2026-12-09 bug hunt, round three (package r3db): the last findings
-- that needed the database. BOTH databases (staging, then production), AFTER 20261210000100_bh9_r2 and
-- 20261210000300_bh9_r2stg. Store functions whose newest text is staging-only are in 20261210010100_bh9_r3stg.
--
-- app15-2  The staff transport editor wrote kt_trans on one row only, so a bus + van pair (two rows joined by kt_pair)
--          broke: the bus row 'bus' at 100 while the van row kept a free seat, a van row 'van' at 50 while the bus row
--          still charged 120 for both, a lone row 'both' at 120 with no van seat. New staff_set_kt_trans(p_entry, p_opt):
--          Bookings' edit right (_staff_mod('queue', true)); the two transport sessions locked in one order (the
--          advisory locks customer_book_kt_trans takes), then the row and its pair FOR UPDATE; the pair handled in one
--          transaction. Moving to 'both' links the account's own lone row on the other vehicle's session (same day,
--          as the app's _ktbPairSess) or makes one there (its own place: BUS_FULL / VAN_FULL when that session is full);
--          moving to one vehicle unlinks the pair (kt_pair cleared on both rows first, so _kt_pair_follow does not
--          cancel the one kept) and cancels the row of the vehicle not wanted (cancelled_by 'staff'). The rows kept or
--          made are priced by _kt_trans_price_trg / _kt_row_price (bus 100, van 50, both 120 on the bus row and 0 on the
--          van row). A paid row is never re-priced or cancelled here: PAID (P0001), staff mark it unpaid first. Answer:
--          {ok, entries: [{id, session_id, session_day, session_date, queue_num, status, paid, price, kt_trans, kt_pair}]}.
-- app58-2  workshop_jobs.paid_receipt could be written over by a second device's payment (a stale copy): the till then
--          held two sales for one job and the first receipt no longer unpaid the job. New BEFORE UPDATE OF paid_receipt
--          trigger (_ws_paid_receipt_guard): a receipt is replaced by another only when every line of the old one is
--          refunded or voided in the till; otherwise PAID_ALREADY (P0001). Null to a receipt (the first payment) and a
--          receipt to null (_wsUnpay, after a void or refund) are as before.
-- mod14-3  staff_result_detail_save wrote the whole race from the editor's copy with no version check, dropping another
--          staffer's rows and deleting their links. staff_result_get now also answers 'dv' (md5 of the stored detail);
--          staff_result_detail_save(p_rid, p_detail, p_by, p_base default null) locks the race row and raises STALE
--          (P0001) when p_base is given and differs from the stored detail's md5; it answers the new 'dv'. A call with
--          three arguments (the app now live) behaves as before. The md5 of the detail, not updated_at, so a badge or
--          title saved from the same page meanwhile does not stop the editor's own save.
--          The three-argument function is dropped (a call without p_base reaches the new one); grants as before.
-- mod8-5   customer_merch_order made a new random reference without a word when the one the page showed (and the
--          rider wrote in the transfer note) already belonged to an order. Owner default chosen by the lead: REFUSE. A
--          well-formed p_ref another order holds now answers {ok: false, error: 'ref'}; the page makes and shows a new
--          reference and says so (rider-merch.js, same commit). A missing or malformed p_ref still gets a new one.
-- web-lib3-3  The website's ticket Edit compared the live rows with the form's key and then booked the riders added, with
--          nothing atomic between: two tabs saving at once booked them twice. New customer_create_booking_checked(p_id,
--          p_token, p_entries, p_expected): the token check, an advisory lock per account and session, the account's
--          live rows (waiting, waitlist) on the session(s) in p_entries FOR UPDATE, then (a fresh read) their ids must be
--          exactly p_expected (null or empty: none): STALE_EDIT (P0001) otherwise; then customer_create_booking. Same
--          grants as customer_create_booking (anon, authenticated). The website package calls it with this signature.
-- app25-1  (both databases part) staff_store_report and staff_store_stock_moves read with is_staff() alone: now also the
--          Store's view right (_staff_mod('store', false)). Their newest text is 20261119400100_store_catalog_plus (both
--          databases). The catalogue's admin-only writers (staff_store_bulk, _category_delete, _duplicate, _import, _sort)
--          already ask is_admin(), which _staff_mod('store', true) always grants, so they are left as they are;
--          staff_store_stock / _stock_move / _stock_count / _receive were gated by db1 and r2; staff_store_mode() and
--          staff_store_ready() only say whether the Store exists (every staffer's rail asks), left as they are.
--
-- Texts the in-place patches were written against:
--   customer_merch_order  20261202120000_merch_kaust.sql (+ in place 20261203100000, 20261203120000, 20261203140000)
--   staff_result_get      20261208230000_race_result_rows.sql
--   staff_store_report, staff_store_stock_moves  20261119400100_store_catalog_plus.sql
-- Rebuilt in full: staff_result_detail_save from 20261208230000_race_result_rows.sql (new p_base argument).
-- New: staff_set_kt_trans(text,text), customer_create_booking_checked(text,text,jsonb,text[]),
--      _ws_paid_receipt_guard() + trigger workshop_jobs_paid_receipt_guard.
--
-- Data: none changed.
-- Rollback: drop function public.staff_set_kt_trans(text, text), public.customer_create_booking_checked(text, text, jsonb,
--   text[]); drop trigger workshop_jobs_paid_receipt_guard on public.workshop_jobs; drop function
--   public._ws_paid_receipt_guard(); drop function public.staff_result_detail_save(bigint, jsonb, text, text) and re-run
--   its text and grants from 20261208230000 / 20261207003000; remove the text marked (20261210010000) from
--   customer_merch_order, staff_result_get, staff_store_report, staff_store_stock_moves (pg_get_functiondef + replace);
--   delete the ledger row.
-- Idempotent: run twice, the second run changes nothing.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- an earlier file run in the same SQL editor session may have left a pg_temp helper: drop every shape of this one first
drop function if exists pg_temp._r3once(text, text, text);
drop function if exists pg_temp._r3once(text, text, text, integer);
create or replace function pg_temp._r3once(src text, a text, b text, n integer default 1) returns text
language plpgsql as $f$
declare c integer := (length(src) - length(replace(src, a, ''))) / greatest(length(a), 1);
begin
  if c <> n then raise exception 'bh9_r3: expected % of [%], found %', n, left(a, 90), c; end if;
  return replace(src, a, b);
end $f$;

-- ── 1. app15-2 the staff transport option: the bus + van pair in one transaction ───────────────────────────────────
create or replace function public.staff_set_kt_trans(p_entry text, p_opt text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  v_o text := lower(btrim(coalesce(p_opt, '')));
  q queue_entries%rowtype; p queue_entries%rowtype; x queue_entries%rowtype; s sessions%rowtype;
  v_veh text; v_oveh text; v_osid text; v_cur text; v_sid text; v_day text; v_cap int; v_n int;
  v_keep text; v_drop text; v_other text; v_ids text[] := '{}';
begin
  -- Bookings' edit right, as the editor's own menu (bh9 app15-2) (20261210010000)
  if not _staff_mod('queue', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if v_o not in ('bus', 'van', 'both') then raise exception 'BAD_OPT' using errcode = '22023'; end if;

  -- the row (unlocked) for its sessions: this one, and the same day's ktbus session of the other vehicle
  select * into q from queue_entries where id = p_entry;
  if not found or not exists (select 1 from sessions s0 where s0.id = q.session_id and coalesce(s0.ride_kind, '') = 'ktbus') then
    raise exception 'NOT_KTBUS: This booking is not a transport place.' using errcode = 'P0001';
  end if;
  v_veh := _kt_veh(q.session_id);
  v_oveh := case when v_veh = 'van' then 'bus' else 'van' end;
  select s2.id into v_osid
    from sessions s1 join sessions s2
      on s2.id <> s1.id and coalesce(s2.ride_kind, '') = 'ktbus' and coalesce(s2.status, '') <> 'deleted'
     and left(coalesce(s2.session_date, s2.id), 10) = left(coalesce(s1.session_date, s1.id), 10)
   where s1.id = q.session_id and _kt_veh(s2.id) = v_oveh
   order by s2.id limit 1;
  if q.kt_pair is not null then
    select x0.session_id into v_sid from queue_entries x0 where x0.id = q.kt_pair;
    if v_sid is not null then v_osid := v_sid; end if;
  end if;
  -- both sessions locked in one order, as customer_book_kt_trans does, so a booking and this take turns
  foreach v_sid in array (select array_agg(z order by z) from unnest(array[q.session_id, v_osid]) z where z is not null) loop
    perform pg_advisory_xact_lock(hashtext('ktbus:' || v_sid));
  end loop;

  -- now the row and its pair, locked, read again
  select * into q from queue_entries where id = p_entry for update;
  if not found or coalesce(q.status, '') in ('cancelled', 'removed', 'noshow', 'done') then
    raise exception 'NOT_KTBUS: This booking is not a live transport place.' using errcode = 'P0001';
  end if;
  if q.kt_pair is not null then
    select * into p from queue_entries where id = q.kt_pair for update;
    if not found or coalesce(p.status, '') in ('cancelled', 'removed', 'noshow', 'done') then p := null; end if;
  end if;
  v_cur := case when p.id is not null then 'both' when q.kt_trans in (v_veh, 'both') then q.kt_trans else v_veh end;
  if v_cur = 'both' and p.id is null then v_cur := v_veh; end if;   -- 'both' with no live pair: a lone row of its own vehicle

  if v_o = v_cur then
    -- nothing moves: the row says its option (a lone row that said 'both' says its vehicle)
    if q.kt_trans is distinct from v_cur and not coalesce(q.paid, false) then
      update queue_entries set kt_trans = v_cur where id = q.id;
    end if;
    v_ids := array[q.id] || case when p.id is not null then array[p.id] else '{}'::text[] end;
  else
    -- a paid row keeps what was paid: never re-priced or cancelled here (staff mark it unpaid first)
    if coalesce(q.paid, false) or coalesce(p.paid, false) then
      raise exception 'PAID: A paid transport booking is not changed. Mark it unpaid first.' using errcode = 'P0001';
    end if;
    if v_o = 'both' then
      -- the other vehicle's row: the account's own lone live row there, else a new one with its own place
      if v_osid is null then
        raise exception 'NO_PAIR_SESSION: There is no % session on this day.', v_oveh using errcode = 'P0001';
      end if;
      x := null;
      if q.customer_id is not null then
        select * into x from queue_entries y
         where y.session_id = v_osid and y.customer_id = q.customer_id and y.id <> q.id and y.kt_pair is null
           and coalesce(y.status, '') not in ('cancelled', 'removed', 'noshow', 'done')
         order by y.id limit 1 for update;
        if x.id is not null and coalesce(x.paid, false) then
          raise exception 'PAID: A paid transport booking is not changed. Mark it unpaid first.' using errcode = 'P0001';
        end if;
      end if;
      if x.id is null then
        select * into s from sessions where id = v_osid;
        select coalesce(s.spots, s.capacity, 15) into v_cap;
        select count(*) into v_n from queue_entries y
         where y.session_id = v_osid and coalesce(y.status, '') not in ('cancelled', 'removed', 'noshow', 'waitlist');
        if v_n >= v_cap then
          raise exception '%', case when v_oveh = 'van' then 'VAN_FULL' else 'BUS_FULL' end using errcode = 'P0001';
        end if;
        v_day := case when s.day in ('Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday') then s.day
                      else to_char(nullif(s.session_date, '')::date, 'FMDay') end;
        v_other := encode(gen_random_bytes(12), 'hex');
        insert into queue_entries (id, name, size, height, type_preference, session_id, session_day, session_date,
                                   queue_num, registered_at, phone, email, status, paid, price, customer_id, walk_in,
                                   waiver_at, waiver_version, kt_trans, kt_pair, kt_gate, kt_bike)
        values (v_other, q.name, '', null, 'None', s.id, v_day, s.session_date,
                0, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), q.phone, q.email, 'waiting', false, null,
                q.customer_id, false, q.waiver_at, q.waiver_version, 'both', q.id, q.kt_gate, q.kt_bike);
      else
        v_other := x.id;
        update queue_entries set kt_trans = 'both', kt_pair = q.id where id = v_other;
      end if;
      update queue_entries set kt_trans = 'both', kt_pair = v_other where id = q.id;
      v_ids := array[q.id, v_other];
    else
      -- one vehicle: the pair is unlinked first (so _kt_pair_follow leaves the kept row alone), then the row of the
      -- vehicle not wanted is cancelled
      if p.id is not null then
        update queue_entries set kt_pair = null where id in (q.id, p.id);
      end if;
      if v_o = v_veh then
        v_keep := q.id; v_drop := p.id;
      elsif p.id is not null then
        v_keep := p.id; v_drop := q.id;
      else
        -- a lone row moved to the other vehicle: the account's own lone live row there, else a new one, and this one goes
        if v_osid is null then
          raise exception 'NO_PAIR_SESSION: There is no % session on this day.', v_oveh using errcode = 'P0001';
        end if;
        x := null;
        if q.customer_id is not null then
          select * into x from queue_entries y
           where y.session_id = v_osid and y.customer_id = q.customer_id and y.id <> q.id and y.kt_pair is null
             and coalesce(y.status, '') not in ('cancelled', 'removed', 'noshow', 'done')
           order by y.id limit 1 for update;
          if x.id is not null and coalesce(x.paid, false) then
            raise exception 'PAID: A paid transport booking is not changed. Mark it unpaid first.' using errcode = 'P0001';
          end if;
        end if;
        if x.id is null then
          select * into s from sessions where id = v_osid;
          select coalesce(s.spots, s.capacity, 15) into v_cap;
          select count(*) into v_n from queue_entries y
           where y.session_id = v_osid and coalesce(y.status, '') not in ('cancelled', 'removed', 'noshow', 'waitlist');
          if v_n >= v_cap then
            raise exception '%', case when v_oveh = 'van' then 'VAN_FULL' else 'BUS_FULL' end using errcode = 'P0001';
          end if;
          v_day := case when s.day in ('Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday') then s.day
                        else to_char(nullif(s.session_date, '')::date, 'FMDay') end;
          v_keep := encode(gen_random_bytes(12), 'hex');
          insert into queue_entries (id, name, size, height, type_preference, session_id, session_day, session_date,
                                     queue_num, registered_at, phone, email, status, paid, price, customer_id, walk_in,
                                     waiver_at, waiver_version, kt_trans, kt_pair, kt_gate, kt_bike)
          values (v_keep, q.name, '', null, 'None', s.id, v_day, s.session_date,
                  0, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), q.phone, q.email, 'waiting', false, null,
                  q.customer_id, false, q.waiver_at, q.waiver_version, v_o, null, q.kt_gate,
                  case when v_o = 'bus' then null else q.kt_bike end);
        else
          v_keep := x.id;
        end if;
        v_drop := q.id;
      end if;
      update queue_entries set kt_trans = v_o where id = v_keep;
      if v_drop is not null then
        update queue_entries set status = 'cancelled', cancelled_by = 'staff', assigned_bike_id = null where id = v_drop;
      end if;
      v_ids := array[v_keep] || case when v_drop is not null then array[v_drop] else '{}'::text[] end;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'entries', coalesce((
    select jsonb_agg(jsonb_build_object('id', y.id, 'session_id', y.session_id, 'session_day', y.session_day,
                                        'session_date', y.session_date, 'queue_num', y.queue_num, 'status', y.status,
                                        'paid', coalesce(y.paid, false), 'price', y.price, 'kt_trans', y.kt_trans,
                                        'kt_pair', y.kt_pair)
                     order by array_position(v_ids, y.id))
      from queue_entries y where y.id = any(v_ids)), '[]'::jsonb));
end $function$;
revoke all on function public.staff_set_kt_trans(text, text) from public, anon;
grant execute on function public.staff_set_kt_trans(text, text) to authenticated;

-- ── 2. app58-2 a workshop job's receipt is not written over while the first one stands ─────────────────────────────
create or replace function public._ws_paid_receipt_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  -- one receipt to another: only when every line of the first is refunded or voided in the till (a payment taken again
  -- after a refund); a stale device's second payment is refused (bh9 app58-2) (20261210010000)
  if old.paid_receipt is not null and new.paid_receipt is not null and new.paid_receipt is distinct from old.paid_receipt
     and not (exists (select 1 from cashier_sales c where c.receipt_id = old.paid_receipt
                       and coalesce(c.category, '') <> '__cardmeta__')
              and not exists (select 1 from cashier_sales c where c.receipt_id = old.paid_receipt
                                and coalesce(c.category, '') <> '__cardmeta__'
                                and c.pay is distinct from 'refunded' and c.voided_at is null)) then
    raise exception 'PAID_ALREADY: This job was already paid on another receipt.' using errcode = 'P0001';
  end if;
  return new;
end $function$;
revoke all on function public._ws_paid_receipt_guard() from public, anon, authenticated;
drop trigger if exists workshop_jobs_paid_receipt_guard on public.workshop_jobs;
create trigger workshop_jobs_paid_receipt_guard before update of paid_receipt on public.workshop_jobs
  for each row execute function public._ws_paid_receipt_guard();

-- ── 3. mod14-3 a race's results are saved only over the copy the editor read ─────────────────────────────────────
do $rget$
declare d text;
begin
  d := pg_get_functiondef('public.staff_result_get(bigint)'::regprocedure);
  if position('(20261210010000)' in d) > 0 then raise notice 'staff_result_get already answers dv'; return; end if;
  d := pg_temp._r3once(d,
    $a$'detail', _rr_detail_with(r, null), 'badge', r.badge_id);$a$,
    $b$'detail', _rr_detail_with(r, null), 'badge', r.badge_id,
           'dv', md5(coalesce(r.detail::text, '')));  /* the stored detail's version: the editor's save names it (bh9 mod14-3) (20261210010000) */$b$);
  execute d;
end $rget$;

drop function if exists public.staff_result_detail_save(bigint, jsonb, text);
create or replace function public.staff_result_detail_save(p_rid bigint, p_detail jsonb, p_by text, p_base text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v jsonb; n integer; v_rr race_results%rowtype;
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  -- the race locked, and saved only over the copy the editor read (staff_result_get's dv): another staffer's save
  -- meanwhile is STALE, never overwritten with its links deleted (bh9 mod14-3) (20261210010000)
  select * into v_rr from race_results where id = p_rid for update;
  if not found then raise exception 'GONE'; end if;
  if p_base is not null and md5(coalesce(v_rr.detail::text, '')) is distinct from p_base then
    raise exception 'STALE' using errcode = 'P0001';
  end if;
  if _rr_big(v_rr.detail) is not null then raise exception 'BIG'; end if;
  if p_detail is not null and jsonb_typeof(p_detail) <> 'null' then
    v := _rr_detail(p_detail);
    if v is null then raise exception 'DETAIL'; end if;
    if octet_length(v::text) > 600000 then raise exception 'BIG'; end if;
  end if;
  update race_results r set detail = v, updated_by = left(p_by, 80) where r.id = p_rid;
  if not found then raise exception 'GONE'; end if;
  delete from race_result_links l where l.result_id = p_rid and (v is null or _rr_row(v, l.row_id) is null);
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'rows', case when v is null then 0 else jsonb_array_length(v->'rows') end, 'unlinked', n,
                            'detail', v, 'dv', md5(coalesce(v::text, '')));
end $function$;
revoke all on function public.staff_result_detail_save(bigint, jsonb, text, text) from public, anon;
grant execute on function public.staff_result_detail_save(bigint, jsonb, text, text) to authenticated;

-- ── 4. mod8-5 the merch order's reference: one another order holds is refused, never silently replaced ─────────────
do $merch$
declare d text;
begin
  d := pg_get_functiondef('public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure);
  if position('(20261210010000)' in d) > 0 then raise notice 'customer_merch_order already refuses a reference in use'; return; end if;
  -- before the stock is locked and taken: a plain return after the stock update would commit it with no order (preflight)
  d := pg_temp._r3once(d,
$a$  perform 1 from merch_stock s
$a$,
$b$  -- the reference the page showed (the rider wrote it in the transfer note) already belongs to an order: refused, so the
  -- page shows a new one, never a new one made without a word (bh9 mod8-5) (20261210010000)
  if upper(btrim(coalesce(p_ref, ''))) ~ '^MK-?[2-9A-HJ-NP-Z]{4}$'
     and exists (select 1 from merch_orders where ref = upper(btrim(coalesce(p_ref, '')))) then
    return jsonb_build_object('ok', false, 'error', 'ref');
  end if;
  perform 1 from merch_stock s
$b$);
  execute d;
end $merch$;

-- ── 5. web-lib3-3 the website's Edit: the riders added are booked only over the rows the form was made from ────────
create or replace function public.customer_create_booking_checked(p_id text, p_token text, p_entries jsonb, p_expected text[])
 returns table(id text, queue_num integer, status text, waitlist_num integer, price numeric)
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare v_sids text[]; v_sid text; v_have text[]; v_want text[];
begin
  -- the edit and its check in one transaction: two tabs saving at once take turns, the second finds the first's
  -- riders and is refused (bh9 web-lib3-3) (20261210010000)
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    raise exception 'STALE_SESSION' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct z.sid order by z.sid), '{}'::text[]) into v_sids
    from (select nullif(e ->> 'session_id', '') as sid
            from jsonb_array_elements(case when jsonb_typeof(p_entries) = 'array' then p_entries else '[]'::jsonb end) e) z
   where z.sid is not null;
  foreach v_sid in array v_sids loop
    perform pg_advisory_xact_lock(hashtext('cbk_edit:' || p_id || ':' || v_sid));
  end loop;
  perform 1 from queue_entries q
   where q.customer_id = p_id and q.session_id = any(v_sids) and q.status in ('waiting', 'waitlist')
   order by q.id for update of q;
  -- a fresh read after the locks: rows another transaction made meanwhile are seen
  select coalesce(array_agg(q.id order by q.id), '{}'::text[]) into v_have
    from queue_entries q
   where q.customer_id = p_id and q.session_id = any(v_sids) and q.status in ('waiting', 'waitlist');
  select coalesce(array_agg(distinct z order by z), '{}'::text[]) into v_want
    from unnest(coalesce(p_expected, '{}'::text[])) z where nullif(z, '') is not null;
  if v_have is distinct from v_want then
    raise exception 'STALE_EDIT' using errcode = 'P0001';
  end if;
  return query select c.id, c.queue_num, c.status, c.waitlist_num, c.price
                 from customer_create_booking(p_id, p_token, p_entries) c;
end $function$;
revoke all on function public.customer_create_booking_checked(text, text, jsonb, text[]) from public;
grant execute on function public.customer_create_booking_checked(text, text, jsonb, text[]) to anon, authenticated;

-- ── 6. app25-1 (both databases) the Store's reports read with the Store's view right ─────────────────────────────
do $store$
declare f record; d text;
begin
  for f in select p.oid::regprocedure as fn from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname in ('staff_store_report', 'staff_store_stock_moves') loop
    d := pg_get_functiondef(f.fn);
    if position('(20261210010000)' in d) > 0 then raise notice '% already asks the Store''s right', f.fn; continue; end if;
    d := pg_temp._r3once(d,
      $a$if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;$a$,
      $b$if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if; if not _staff_mod('store', false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if; /* the Store's view right (bh9 app25-1) (20261210010000) */$b$);
    execute d;
  end loop;
end $store$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261210010000', 'bh9_r3') on conflict do nothing;

-- ── 7. Checks: every function this file wrote keeps SECURITY DEFINER and a search_path and carries the mark; grants ─
do $chk$
declare f text;
begin
  foreach f in array array['public.staff_set_kt_trans(text,text)', 'public._ws_paid_receipt_guard()',
                           'public.staff_result_get(bigint)', 'public.staff_result_detail_save(bigint,jsonb,text,text)',
                           'public.customer_merch_order(text,text,jsonb,text,text,text,text)',
                           'public.customer_create_booking_checked(text,text,jsonb,text[])',
                           'public.staff_store_report(date,date)', 'public.staff_store_stock_moves(uuid,uuid,text,date,date,integer)'] loop
    if f like 'public.staff_store_%' and to_regprocedure(f) is null then continue; end if;
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(f) and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if position('(20261210010000)' in (select prosrc from pg_proc where oid = to_regprocedure(f))) = 0
       and f <> 'public.staff_set_kt_trans(text,text)' then
      raise exception '% does not carry this file''s change', f;
    end if;
    if f = 'public._ws_paid_receipt_guard()' then
      if has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
        raise exception '% is open to a client role', f;
      end if;
    elsif f in ('public.customer_merch_order(text,text,jsonb,text,text,text,text)',
                'public.customer_create_booking_checked(text,text,jsonb,text[])') then
      if not has_function_privilege('anon', f, 'execute') then raise exception '% lost anon''s execute', f; end if;
    elsif not has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
      raise exception '% grants are wrong', f;
    end if;
  end loop;
  if to_regprocedure('public.staff_result_detail_save(bigint,jsonb,text)') is not null then
    raise exception 'the three-argument staff_result_detail_save is still there (a call would be ambiguous)';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.workshop_jobs'::regclass and tgname = 'workshop_jobs_paid_receipt_guard') then
    raise exception 'the trigger workshop_jobs_paid_receipt_guard is missing';
  end if;
end $chk$;

drop function if exists pg_temp._r3once(text, text, text, integer);
notify pgrst, 'reload schema';
commit;

-- check (read only): the functions with this file's mark, the new ones, the trigger, the ledger row.
-- select (select array_agg(proname order by proname) from pg_proc where pronamespace = 'public'::regnamespace
--          and position('(20261210010000)' in prosrc) > 0) as marked_fns,
--        to_regprocedure('public.staff_set_kt_trans(text,text)') is not null as kt_fn,
--        to_regprocedure('public.customer_create_booking_checked(text,text,jsonb,text[])') is not null as checked_fn,
--        (select tgname from pg_trigger where tgname = 'workshop_jobs_paid_receipt_guard') as ws_trigger,
--        (select name from supabase_migrations.schema_migrations where version = '20261210010000') as ledger;

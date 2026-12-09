-- ============================================================================================================
-- 20261209230000_bh9_db3: the bug hunt of 2026-12-09, database package db3.
--
-- What changes and why (finding ids from the hunt):
--   dbgrants-2  The first-names-only desk account (staff.pii_min) wrote any booking column through desk_queue_entries:
--               a price cut, a code, paid -> unpaid, or paid at 0 under the house limit all went through, as
--               _enforce_booking_price skips staff updates and _house_guard asks a manager only over the limit. The
--               owner's rule for this account is no refunds, no house rides, no discounts, held by the database. New
--               _desk_money_ok (called by _desk_view_write for every insert and update) refuses for this account: a
--               promo code added or changed, a booking paid with money made unpaid, a change to wallet_paid / payment_id /
--               house_from, paid at 0 (unless it already was, its code made it free, or the rules make it free: own
--               bike, Petromin visitor, VIP / default payment, a session with no fare), and a price lowered under the
--               session's cheapest list fare for that booking (a cheaper bike type may still lower it). On
--               workshop_jobs: no code added, no paid_at cleared, no payment_id change. _desk_view_write also does no
--               more than the table's own grants let a staff account do (locker_rentals is read only to staff: the
--               desk changes lockers through the locker functions it already has).
--   sql07-3     _hub_level_row: a monthly level first made on a Saturday after that day's ride was done counted the ride
--               twice (done, and a Saturday left); today's Saturday is no longer counted as left once ridden.
--   sql14-4     _lr_board2: the Rides this month / this year boards counted only rides with a recorded distance; they
--               now count every finished bike ride (the same rides _lr_rides takes, measured or not).
--   sql13-1     _svc_out_for: a Gravel bike counted as Road or Hybrid (bikes.counts_as) went out of service as
--               {"Gravel":1}, so the Road / Hybrid places kept it. It now counts under coalesce(counts_as, type); the
--               bikes_svc_out trigger also fires on a counts_as change, and every live service booking's days are
--               counted again once, here.
--   sql05-3     customer_locker_cancel: the rider's Remove on a booking's locker gave no money back; each rental now
--               goes under its night's lock with _lk_money_back first, as customer_locker_drop does.
--   sql14-2     public_feedback_send (partly): a signed-in sender (p.id + p.token, optional, the website may pass them)
--               is linked to their own account and is not held by the all-forms cap; that cap is now 100 a day (an
--               alarm, was 30); the cap per number reads the last 9 digits. Linking an anonymous form by the typed
--               number is unchanged (an owner question: see the package notes).
--   sql11-3     session_opening and open_reminder_set answered a draft session (title, date, an opening time) and
--               stored reminders for it; a draft now answers 'none'.
--   web-lib5-1  staff_care_remedy: switching a remedy kept the earlier automatic promise ("Half price next ride
--               (CRxxxx)" with its code switched off, or "Hold a ..."); an automatic promise now gives way to the new
--               one, a promise staff typed stands.
--   sql00-2     staff_link_tag: two phones could link one sticker to two bikes at once; the check now runs under an
--               advisory lock on the tag, and a unique index on upper(tag_uid) is made when no two bikes share a tag
--               yet (a unique_violation says TAG_IN_USE).
--   sql10-1     staff_merge_customers did not move race_result_links, testimonials or testimonial_asks, so the kept
--               account lost its race results and testimonials and was asked the one-time question again. They move
--               now (a race row the keeper already holds stays); staff_unmerge_customers moves them back. Both are
--               patched in place (pg_get_functiondef + one anchor each), as 20261005210100 did.
--   sql14-5     staff_set_vvip (and staff_set_vip, the same code) said ok and changed nothing when the account held
--               the tag already (scheduled, or another window): giving it again now replaces the window.
--   sql04-4     volunteer_arrive after a self clock-out kept the first clock-in, so the time away counted as hours
--               (the staff screen suggests clock-out minus clock-in); the clock-in now moves on by the time away.
--   sql03-2     inventory_moves.unit_cost was readable by every staff account (table select grant), past the
--               can_see_costs cap. A delivery's unit cost now goes to inventory_move_costs (no client grant) by a
--               BEFORE trigger, existing costs move there once (DATA: copied, then inventory_moves.unit_cost set
--               null; idempotent), and staff_inventory_move_costs(item) answers them only with can_see_costs. The live
--               app reads a null unit cost (no error) until it calls the new function.
--   mod0-1      calendar_link already takes 'ms' on both databases: 20261120230000 patched its language list in place
--               (sql-current.sql missed that patch). Nothing changed.
--
-- Rebuilt whole (each copied from its newest text, header kept: SECURITY DEFINER, search_path, volatility, language;
-- grants re-issued as the source file had them):
--   _desk_view_write (20261209120000), _hub_level_row (20261114000100), _lr_board2 (20261208160000),
--   _svc_out_for (20261201155000), customer_locker_cancel (20261109120000), public_feedback_send (20261203160000),
--   session_opening + open_reminder_set (20261119600200), staff_care_remedy (20261203160000),
--   staff_link_tag (20260911120000), staff_set_vvip (20261206120000), staff_set_vip (20261029150000),
--   volunteer_arrive (20261107130000). A pre-check stops the file if any of them changed since (md5 of the body).
-- New: _desk_money_ok, _inv_move_cost_keep (trigger inventory_moves_cost_keep), staff_inventory_move_costs,
--   table inventory_move_costs, index bikes_tag_uid_uq (when no duplicate tags).
-- Patched in place: staff_merge_customers, staff_unmerge_customers (marker "(bh9 db3, sql10-1)").
--
-- Rollback idea: re-run each function's source file body named above (and the 20261119000900 bodies of the merge
-- pair); drop function public._desk_money_ok(text,text,jsonb,jsonb), public.staff_inventory_move_costs(text);
-- drop trigger inventory_moves_cost_keep on public.inventory_moves; drop function public._inv_move_cost_keep();
-- update inventory_moves m set unit_cost = c.unit_cost from inventory_move_costs c where c.move_id = m.id;
-- drop index if exists public.bikes_tag_uid_uq; recreate bikes_svc_out as 20261201155000 had it.
-- Idempotent: every block is create or replace / if not exists / guarded by its marker.
-- ============================================================================================================

begin;
set local lock_timeout = '5s';

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

-- Every function rebuilt whole below must still be the text it was copied from (md5 of the body), or already this
-- file's (a re-run): else stop, rather than undo a change made since.
do $pre$
declare f record; v text;
begin
  for f in select * from (values
    ('public._desk_view_write()', '4717908af997ff06838be49729c40b2b'),
    ('public._hub_level_row(text,text[],date)', '2f6fad7deeb863c3334972049af1eb2e'),
    ('public._lr_board2(text)', 'a7d3ee2a26b5a60323a6904a19860808'),
    ('public._svc_out_for(text,text,text)', '81e3c1e6102384b10b5a11ed1533185c'),
    ('public.customer_locker_cancel(text,text,text[])', '494db25264cf92ece162ba0ee0057e72'),
    ('public.public_feedback_send(jsonb)', '5b06ed03309822848612aaafa1a135d2'),
    ('public.session_opening(text,boolean)', 'd56849e82c051fa2826de36e93a316bd'),
    ('public.open_reminder_set(text,text,text,boolean)', '03df7666d1791c6e7a04128c33bf7b00'),
    ('public.staff_care_remedy(bigint,text)', '312981df7a42239e6759f7935a24d7aa'),
    ('public.staff_link_tag(text,text)', '849216ca7c93ec89025159daa6e5dfa4'),
    ('public.staff_set_vvip(text[],boolean,bigint,bigint,text,text)', 'd9aed5c66e9a69a93c2f2b1bb3bc6110'),
    ('public.staff_set_vip(text[],boolean,bigint,bigint,text,text)', '2cc4ab2b81900778df998285b2a6e832'),
    ('public.volunteer_arrive(text,text,text)', '132c57c67146fd53366b471eedad1a8b')
  ) x(fn, was) loop
    select p.prosrc into v from pg_proc p where p.oid = to_regprocedure(f.fn);
    if v is null then raise exception '% is missing', f.fn; end if;
    if md5(v) <> f.was and position('(bh9 db3' in v) = 0 then
      raise exception '% changed since this file was written (md5 %): rebuild it from the live definition', f.fn, md5(v);
    end if;
  end loop;
end $pre$;

-- dbgrants-2: the money a first-names-only desk account may not move through the desk_* views (bh9 db3)
create or replace function public._desk_money_ok(p_base text, p_op text, p_new jsonb, p_old jsonb)
returns void
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  q queue_entries%rowtype;
  o queue_entries%rowtype;
  v_cust text; v_name text; v_free boolean; v_floor numeric;
  v_code_new text := lower(nullif(btrim(coalesce(p_new ->> 'promo_code', '')), ''));
  v_code_old text := lower(nullif(btrim(coalesce(p_old ->> 'promo_code', '')), ''));
begin
  -- no refunds, no house rides, no discounts for a first-names-only desk account (bh9 db3, dbgrants-2)
  if p_base = 'workshop_jobs' then
    if v_code_new is not null and v_code_new is distinct from v_code_old then
      raise exception 'PII_MIN_MONEY: discount' using errcode = 'P0001';
    end if;
    if p_op = 'UPDATE' and (p_old ->> 'paid_at') is not null and (p_new ->> 'paid_at') is null then
      raise exception 'PII_MIN_MONEY: refund' using errcode = 'P0001';
    end if;
    if nullif(p_new -> 'payment_id', 'null'::jsonb) is distinct from nullif(p_old -> 'payment_id', 'null'::jsonb) then
      raise exception 'PII_MIN_MONEY: payment' using errcode = 'P0001';
    end if;
    return;
  end if;
  if p_base <> 'queue_entries' then return; end if;
  q := jsonb_populate_record(null::queue_entries, p_new);
  if p_op = 'UPDATE' then
    o := jsonb_populate_record(null::queue_entries, p_old);
    -- the view shows a first name only: the rider's own name and account come from the booking itself
    select e.customer_id, e.name into v_cust, v_name from queue_entries e where e.id = o.id;
  else
    v_cust := q.customer_id; v_name := q.name;
  end if;
  -- a code is a discount: none added or changed here (one taken off raises the fare and stands)
  if v_code_new is not null and v_code_new is distinct from v_code_old then
    raise exception 'PII_MIN_MONEY: discount' using errcode = 'P0001';
  end if;
  -- a paid booking made unpaid is a refund (one paid at nothing, a cover taken off, gives no money back)
  if p_op = 'UPDATE' and coalesce(o.paid, false) and coalesce(o.price, 0) > 0 and not coalesce(q.paid, false) then
    raise exception 'PII_MIN_MONEY: refund' using errcode = 'P0001';
  end if;
  -- the wallet's and the card's parts move only through their own functions
  if p_op = 'UPDATE' then
    -- payment_id is read from the json: production's queue_entries has no such column (staging's payments add it)
    if q.wallet_paid is distinct from o.wallet_paid
       or nullif(p_new -> 'payment_id', 'null'::jsonb) is distinct from nullif(p_old -> 'payment_id', 'null'::jsonb)
       or q.house_from is distinct from o.house_from then
      raise exception 'PII_MIN_MONEY: payment' using errcode = 'P0001';
    end if;
  elsif coalesce(q.wallet_paid, 0) <> 0 or nullif(p_new -> 'payment_id', 'null'::jsonb) is not null or q.house_from is not null then
    raise exception 'PII_MIN_MONEY: payment' using errcode = 'P0001';
  end if;
  -- what rides free by the rules, not by the desk's say: an own bike, a Petromin visitor, a VIP / default payment
  -- account, a session with no fare
  v_free := coalesce(q.type_preference, '') = 'Own' or coalesce(q.pm_visitor, false)
            or coalesce(_house_earned(v_cust, v_name, q.type_preference), false)
            or coalesce(_fare_now(q.session_id, q.id, q.type_preference), 0) <= 0;
  -- on the house: paid at nothing, unless it already was, or its code made it free
  if coalesce(q.paid, false) and coalesce(q.price, 0) = 0
     and not (p_op = 'UPDATE' and coalesce(o.paid, false) and coalesce(o.price, 0) = 0)
     and not v_free
     and not (p_op = 'UPDATE' and v_code_new is not null and v_code_new = v_code_old and coalesce(o.price, 0) = 0) then
    raise exception 'PII_MIN_MONEY: house' using errcode = 'P0001';
  end if;
  -- a lower fare: never under the session's cheapest list fare for this booking (a cheaper bike type may lower it)
  if q.price is not null and v_code_new is null and not v_free
     and (p_op = 'INSERT' or q.price < coalesce(o.price, q.price)) then
    select min(f.v) into v_floor
      from (select _fare_now(q.session_id, q.id, rp.type) as v from ride_prices rp where coalesce(rp.type, '') <> 'Own') f
     where f.v > 0;
    if v_floor is not null and q.price < v_floor then
      raise exception 'PII_MIN_MONEY: price' using errcode = 'P0001';
    end if;
  end if;
end $$;
revoke all on function public._desk_money_ok(text, text, jsonb, jsonb) from public, anon, authenticated;

-- dbgrants-2: copied from 20261209120000_desk_first_names_only
create or replace function public._desk_view_write()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base text := tg_argv[0];
  v_mod  text := tg_argv[1];
  v_hide text[] := public._pii_min_cols(tg_argv[0]);
  v_new  jsonb;
  v_old  jsonb;
  v_cols text;
  v_id   text;
begin
  if not public._staff_pii_min() or not public._staff_mod(v_mod, true) then
    raise exception 'PII_MIN' using errcode = '42501';
  end if;
  -- no more through a view than the table itself lets a staff account do: locker_rentals is read only to staff, so
  -- the desk changes a locker only through the locker functions (bh9 db3, dbgrants-2)
  if (tg_op = 'DELETE' and not has_table_privilege('authenticated', ('public.' || v_base)::regclass, 'DELETE'))
     or (tg_op <> 'DELETE' and not has_any_column_privilege('authenticated', ('public.' || v_base)::regclass, tg_op)) then
    raise exception 'PII_MIN' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    if v_base not in ('queue_entries', 'desk_waitlist', 'workshop_jobs') then
      raise exception 'PII_MIN' using errcode = '42501';
    end if;
    execute format('delete from public.%I where id::text = $1', v_base) using old.id::text;
    return old;
  end if;
  v_new := to_jsonb(new);
  -- no refunds, no house rides, no discounts for this account (the user, 2026-12-08), held here (bh9 db3, dbgrants-2)
  perform public._desk_money_ok(v_base, tg_op, v_new, case when tg_op = 'UPDATE' then to_jsonb(old) end);
  if tg_op = 'INSERT' then
    -- a walk-in's typed number goes in; a column left out keeps the table's default
    select string_agg(quote_ident(e.k), ', ') into v_cols from jsonb_each(v_new) e(k, v) where e.v <> 'null'::jsonb;
    if v_cols is null then raise exception 'PII_MIN' using errcode = '22023'; end if;
    execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1) '
                   'returning id::text', v_base, v_cols) into v_id using v_new;
  else
    if v_base = 'customers' then raise exception 'PII_MIN' using errcode = '42501'; end if; -- no rider edits
    v_old := to_jsonb(old);
    if exists (select 1 from jsonb_each(v_new) e(k, v)
                where e.v is distinct from v_old -> e.k and (e.k = any(v_hide) or e.k = 'id')) then
      raise exception 'PII_MIN' using errcode = '42501';
    end if;
    select string_agg(quote_ident(e.k), ', ') into v_cols from jsonb_each(v_new) e(k, v) where e.v is distinct from v_old -> e.k;
    v_id := old.id::text;
    if v_cols is not null then
      execute format('update public.%1$I t set (%2$s) = (select %2$s from jsonb_populate_record(null::public.%1$I, $1)) '
                     'where t.id::text = $2', v_base, v_cols) using v_new, v_id;
    end if;
  end if;
  execute format('select * from public.%I where id::text = $1', public._desk_view_name(v_base)) into new using v_id;
  return new;
end $$;
revoke all on function public._desk_view_write() from public, anon, authenticated;

-- sql07-3: copied from 20261114000100_community_reach
create or replace function public._hub_level_row(p_id text, p_accts text[], p_month date)
returns public.hub_levels
language plpgsql volatile security definer set search_path to 'public'
as $$
declare r hub_levels%rowtype; v_before int; v_last int; v_typ numeric; v_s int; v_sats int := _hub_sats(p_month);
  v_today date := _ksa_today(); v_end date := (p_month + interval '1 month' - interval '1 day')::date;
  v_perfect boolean; v_cap int; v_left int; v_lv int[];
begin
  select * into r from hub_levels where customer_id = p_id and month = p_month;
  if found then return r; end if;
  v_before := _hub_n(p_accts, date '2000-01-01', p_month - 1, false);
  v_last := _hub_n(p_accts, (p_month - interval '1 month')::date, p_month - 1, false);
  if v_before = 0 then
    insert into hub_levels (customer_id, month, kind, levels, target) values (p_id, p_month, 'first', array[1], 1) on conflict do nothing;
  elsif v_before = 1 then
    insert into hub_levels (customer_id, month, kind, levels, target) values (p_id, p_month, 'second', array[1], 1) on conflict do nothing;
  elsif v_last = 0 then
    insert into hub_levels (customer_id, month, kind, levels, target) values (p_id, p_month, 'back', array[1], 1) on conflict do nothing;
  else
    -- the member's usual month (the average of the last three months they came at all), one more, at least 2
    select avg(n) into v_typ from (
      select _hub_n(p_accts, m::date, (m + interval '1 month' - interval '1 day')::date, false) as n
        from generate_series((p_month - interval '3 months')::date, (p_month - interval '1 month')::date, interval '1 month') m) x
     where n > 0;
    -- never every Saturday of the month, unless the member has ridden every Saturday of one of the last three months
    select exists (
      select 1 from (
        select (select count(distinct s.session_date) from queue_entries q join sessions s on s.id = q.session_id
                 where q.status = 'done' and s.ride_kind = 'saturday'
                   and s.session_date >= to_char(m::date, 'YYYY-MM-DD')
                   and s.session_date <= to_char((m + interval '1 month' - interval '1 day')::date, 'YYYY-MM-DD')) as held,
               _hub_n(p_accts, m::date, (m + interval '1 month' - interval '1 day')::date, true) as rode
          from generate_series((p_month - interval '3 months')::date, (p_month - interval '1 month')::date, interval '1 month') m) y
       where y.held > 0 and y.rode >= y.held) into v_perfect;
    v_cap := case when v_perfect then v_sats else greatest(v_sats - 1, 1) end;
    v_s := greatest(2, least(round(coalesce(v_typ, 1))::int + 1, v_cap));
    -- made after the 1st: no more than the sessions already done plus the Saturdays left
    if v_today > p_month and v_today <= v_end then
      v_left := (select count(*)::int from generate_series(v_today, v_end, interval '1 day') g(d) where extract(isodow from g.d) = 6);
      -- today's Saturday ride already done counts once, as done, not again as a Saturday left (bh9 db3, sql07-3)
      if extract(isodow from v_today) = 6 and _hub_n(p_accts, v_today, v_today, true) > 0 then v_left := v_left - 1; end if;
      v_s := least(v_s, _hub_n(p_accts, p_month, v_today, false) + v_left);
    end if;
    v_s := greatest(v_s, 1);
    v_lv := array(select x from unnest(array[v_s - 1, v_s, v_s + 1]) as u(x) where x >= 1 order by x);
    insert into hub_levels (customer_id, month, kind, levels, target)
    values (p_id, p_month, 'level', v_lv, v_s) on conflict do nothing;
  end if;
  select * into r from hub_levels where customer_id = p_id and month = p_month;
  return r;
end $$;
revoke all on function public._hub_level_row(text, text[], date) from public, anon, authenticated;

-- sql14-4: copied from 20261208160000_results_section
create or replace function public._lr_board2(p_board text)
returns table(cid text, v numeric, d date, gender text, bd text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := _ksa_today();
  v_m date := date_trunc('month', _ksa_today())::date;
  v_y date := date_trunc('year', _ksa_today())::date;
begin
  if p_board in ('longest', 'month', 'lifetime', 'year') then
    return query select x.cid, x.km, x.d, x.gender, c.birth_date from _lr_board(p_board) x join customers c on c.id = x.cid;
    return;
  end if;
  return query
  with rb as (
    -- every finished bike ride counts, measured or not: _lr_rides keeps only rides with a distance (bh9 db3, sql14-4);
    -- the same rides as _lr_rides takes them (done, paid / own bike / free, a bike session)
    select distinct coalesce(c.merged_into, c.id) as cid, se.id as sid,
           case when left(se.session_date, 10) ~ '^\d{4}-\d{2}-\d{2}$' then left(se.session_date, 10)::date end as d
      from queue_entries q
      join sessions se on se.id = q.session_id
      join customers c on c.id = q.customer_id
     where p_board in ('rides_month', 'rides_year') and q.status = 'done'
       and (q.paid or q.type_preference = 'Own' or coalesce(q.price, 0) = 0)
       and coalesce(se.ride_kind, 'rental') not in ('swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k',
                                                    'blood', 'yoga', 'ktri', 'paint', 'farm', 'ktbus')
       and left(se.session_date, 10) ~ '^\d{4}-\d{2}-\d{2}$'),
  s as (
    select rb.cid, count(*)::numeric as v, max(rb.d) as d
      from rb
     where rb.d is not null and rb.d <= v_today
       and rb.d >= case when p_board = 'rides_month' then v_m else v_y end
     group by rb.cid),
  held as (
    select distinct left(se.session_date, 10)::date as d
      from sessions se join queue_entries q on q.session_id = se.id
     where p_board = 'streak' and se.ride_kind = 'saturday' and q.status = 'done'
       and left(se.session_date, 10) ~ '^\d{4}-\d{2}-\d{2}$' and left(se.session_date, 10)::date <= v_today),
  h as (select held.d, row_number() over (order by held.d desc) as i from held),
  att as (
    select distinct coalesce(c.merged_into, c.id) as cid, left(se.session_date, 10)::date as d
      from queue_entries q join sessions se on se.id = q.session_id join customers c on c.id = q.customer_id
     where p_board = 'streak' and se.ride_kind = 'saturday' and q.status = 'done'
       and left(se.session_date, 10) ~ '^\d{4}-\d{2}-\d{2}$'),
  m as (select att.cid, h.i, h.d from att join h on h.d = att.d),
  g as (select m.cid, m.d, m.i - row_number() over (partition by m.cid order by m.i) as grp from m),
  st as (select g.cid, count(*)::numeric as v, max(g.d) as d from g where g.grp = 0 group by g.cid),
  a as (select * from s union all select * from st)
  select a.cid, a.v, a.d, c.gender, c.birth_date
    from a join customers c on c.id = a.cid
   where a.v > 0 and c.merged_into is null and c.archived_at is null and c.deletion_requested_at is null
     and c.gender in ('male', 'female')
     and _member_active(a.cid);
end $$;
revoke all on function public._lr_board2(text) from public, anon, authenticated;

-- sql13-1: copied from 20261201155000_bike_service_bookings
create or replace function public._svc_out_for(p_day text, p_event_kind text, p_ride_kind text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare d date; r jsonb;
begin
  if coalesce(p_event_kind, '') = 'community' and coalesce(p_ride_kind, '') in
     ('swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'blood', 'yoga', 'farm', 'ktri', 'paint') then
    return '{}'::jsonb;
  end if;
  begin
    d := left(coalesce(p_day, ''), 10)::date;
  exception when others then
    return '{}'::jsonb;
  end;
  -- a Gravel bike counted as Road or Hybrid (bikes.counts_as) is out of that type's places (bh9 db3, sql13-1)
  select coalesce(jsonb_object_agg(x.type, x.n), '{}'::jsonb) into r
    from (select coalesce(nullif(b.counts_as, ''), b.type) as type, count(distinct b.id)::int as n
            from bike_service_bookings k join bikes b on b.id = k.bike_id
           where k.cancelled_at is null and d between k.from_date and k.to_date
             and coalesce(b.status, '') <> 'retired' and coalesce(b.type, '') <> ''
           group by coalesce(nullif(b.counts_as, ''), b.type)) x;
  return r;
end $function$;
revoke all on function public._svc_out_for(text, text, text) from public, anon, authenticated;

-- sql05-3: copied from 20261109120000_lockers
create or replace function public.customer_locker_cancel(p_id text, p_token text, p_booking_ids text[])
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare n int := 0; x record;
begin
  if not _cust_token_ok(p_id, p_token) then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  /* each rental under its night's lock, and its money back first as customer_locker_drop and a booking's cancel give it:
     its receipt voided and its till lines paid at the desk refunded to the wallet (bh9 db3, sql05-3: the desk's cash
     stayed 'paid' on a cancelled rental nobody could refund any more) */
  for x in select r.id, r.day from locker_rentals r join queue_entries q on q.id = r.booking_id
            where q.customer_id = p_id and r.booking_id = any(p_booking_ids) and r.status = 'reserved'
              and not coalesce(q.paid, false)
            order by r.day, r.id loop
    perform _lk_lock(x.day);
    perform 1 from locker_rentals r join queue_entries q on q.id = r.booking_id
     where r.id = x.id and r.status = 'reserved' and q.customer_id = p_id and not coalesce(q.paid, false)
       for update of r;
    continue when not found;
    perform _lk_money_back(x.id, 'rider', 'rider removed');
    update locker_rentals set status = 'cancelled', cancelled_at = now(), cancelled_by = 'rider', cancel_reason = 'rider'
     where id = x.id and status = 'reserved';
    if found then n := n + 1; end if;
  end loop;
  if n = 0 then raise exception 'LOCKER_NOT_OPEN' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true,
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'addons', e.addons, 'paid', e.paid, 'pay_method', e.pay_method,
                                                          'wallet_paid', e.wallet_paid)), '[]'::jsonb)
               from queue_entries e where e.id = any(p_booking_ids) and e.customer_id = p_id));
end $$;
revoke execute on function public.customer_locker_cancel(text, text, text[]) from public, anon;
grant execute on function public.customer_locker_cancel(text, text, text[]) to anon, authenticated;

-- sql14-2: copied from 20261203160000_care
create or replace function public.public_feedback_send(p jsonb)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  d jsonb := coalesce(p, '{}'::jsonb); v_name text; v_phone text; v_date date; v_kind text; v_score int; v_causes text[];
  v_text text; v_lang text; v_cust text; v_owner uuid; v_signed boolean := false;
begin
  if jsonb_typeof(d) <> 'object' then return 'bad'; end if;
  v_name := btrim(regexp_replace(_ask_text(coalesce(d ->> 'name', '')), '\s+', ' ', 'g'));
  v_phone := regexp_replace(coalesce(d ->> 'phone', ''), '[^0-9]', '', 'g');
  v_kind := d ->> 'kind';
  v_text := nullif(btrim(_ask_text(coalesce(d ->> 'text', ''))), '');
  v_lang := case when coalesce(d ->> 'lang', '') ~ '^[a-z]{2}$' then d ->> 'lang' end;
  if char_length(v_name) not between 2 and 80 or char_length(v_phone) not between 8 and 15
     or coalesce(v_kind, '') not in ('circuit', 'petromin', 'other') or char_length(coalesce(v_text, '')) > 1000
     or coalesce(d ->> 'score', '') !~ '^[0-9]{1,2}$' then
    return 'bad';
  end if;
  v_score := (d ->> 'score')::int;
  if v_score not between 1 and 10 then return 'bad'; end if;
  if (d -> 'causes') is not null and jsonb_typeof(d -> 'causes') not in ('array', 'null') then return 'bad'; end if;
  v_causes := coalesce(_care_causes(d -> 'causes'), '{}');
  if nullif(d ->> 'date', '') is not null then
    if (d ->> 'date') !~ '^\d{4}-\d{2}-\d{2}$' then return 'bad'; end if;
    begin v_date := (d ->> 'date')::date; exception when others then return 'bad'; end;
    if v_date > (now() at time zone 'Asia/Riyadh')::date or v_date < (now() at time zone 'Asia/Riyadh')::date - 365 then v_date := null; end if;
  end if;
  -- a signed-in sender (the website passes the account's id and token): the case is theirs for sure, and no flood of
  -- forms from others shuts them out (bh9 db3, sql14-2)
  if nullif(d ->> 'id', '') is not null and nullif(d ->> 'token', '') is not null
     and coalesce(_cust_token_ok(d ->> 'id', d ->> 'token'), false) then
    v_signed := true;
    v_cust := coalesce((select c.merged_into from customers c where c.id = d ->> 'id'), d ->> 'id');
  end if;
  perform pg_advisory_xact_lock(hashtext('care_feedback'));
  -- the cap per number reads the number's last 9 digits (with or without the country code is one number); the cap on
  -- all forms is an alarm for a flood, not the day's usual count, and a signed-in sender is not held by it (bh9 db3)
  if (not v_signed and (select count(*) from care_cases c where c.source = 'feedback' and c.created_at > now() - interval '1 day') >= 100)
     or (select count(*) from care_cases c where c.source = 'feedback' and right(coalesce(c.contact_phone, ''), 9) = right(v_phone, 9)
           and c.created_at > now() - interval '1 day') >= 3 then
    return 'limit';
  end if;
  -- the account with this number, when exactly one has it (the last 9 digits: with or without the country code)
  if not v_signed then
    select min(c.id) into v_cust from customers c
     where right(regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g'), 9) = right(v_phone, 9)
     having count(*) = 1;
  end if;
  v_owner := case when _care_set('care_owner') ~ '^[0-9a-f-]{36}$' then _care_set('care_owner')::uuid end;
  insert into care_cases (customer_id, ride_kind, ride_date, source, score, causes, rider_text, lang, owner_id, owner_name, due_at,
                          contact_way, contact_name, contact_phone)
  values (v_cust, case v_kind when 'circuit' then 'jcc' when 'petromin' then 'petromin' end, v_date, 'feedback', v_score, v_causes,
          v_text, v_lang, v_owner, nullif(left(_care_set('care_owner_name'), 120), ''), now() + interval '24 hours',
          case when v_score <= 4 then 'call' else 'whatsapp' end, v_name, v_phone);
  return 'ok';
end $function$;
revoke all on function public.public_feedback_send(jsonb) from public;
grant execute on function public.public_feedback_send(jsonb) to anon, authenticated;

-- sql11-3: copied from 20261119600200_open_reminders
create or replace function public.session_opening(p_session text, p_member boolean default false)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare s sessions%rowtype; v_at timestamptz;
begin
  select * into s from sessions where id = p_session;
  -- a draft is not published: nothing of it is told (bh9 db3, sql11-3)
  if not found or s.required_tag_id is not null or coalesce(s.draft, false) then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  -- an ungated date says its kind with a refusal too: the phone is sent back to it
  if s.status = 'deleted' or s.cancelled_at is not null or s.ride_status is not distinct from 'cancelled'
     or not (s.status = 'open' or (s.status = 'closed' and s.opens_at is not null))
     or s.session_date < to_char(_ksa_today(), 'YYYY-MM-DD') then
    return jsonb_build_object('ok', false, 'error', 'none', 'rk', s.ride_kind, 'ek', s.event_kind);
  end if;
  v_at := _open_at(s, coalesce(p_member, false));
  if v_at is null or v_at <= now() then return jsonb_build_object('ok', false, 'error', 'open', 'rk', s.ride_kind, 'ek', s.event_kind); end if;
  return jsonb_build_object('ok', true, 'id', s.id, 'date', s.session_date, 'title', s.title, 'title_ar', s.title_ar,
    'rk', s.ride_kind, 'ek', s.event_kind, 'at', v_at);
end $$;
revoke all on function public.session_opening(text, boolean) from public;
grant execute on function public.session_opening(text, boolean) to anon, authenticated;

-- sql11-3: copied from 20261119600200_open_reminders
create or replace function public.open_reminder_set(p_id text, p_token text, p_session text, p_on boolean)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare s sessions%rowtype; v_at timestamptz;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_on is null or p_session is null then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  if not p_on then
    delete from open_reminders where customer_id = any(_accts_of(p_id)) and session_id = p_session;
    return jsonb_build_object('ok', true, 'on', false);
  end if;
  select * into s from sessions where id = p_session;
  -- a draft: none (bh9 db3, sql11-3)
  if not found or coalesce(s.draft, false) or s.status = 'deleted' or s.cancelled_at is not null or s.ride_status is not distinct from 'cancelled'
     or not (s.status = 'open' or (s.status = 'closed' and s.opens_at is not null))
     or s.session_date < to_char(_ksa_today(), 'YYYY-MM-DD')
     or not _open_remind_ok(s, p_id) then
    return jsonb_build_object('ok', false, 'error', 'none');
  end if;
  if exists (select 1 from queue_entries q where q.session_id = s.id and q.customer_id = any(_accts_of(p_id))
               and q.status in ('waiting', 'waitlist', 'active', 'done')) then
    return jsonb_build_object('ok', false, 'error', 'booked');
  end if;
  v_at := _open_at(s, _member_active(p_id));
  if v_at is null or v_at <= now() then return jsonb_build_object('ok', false, 'error', 'open'); end if;
  if (select count(*) from open_reminders o where o.customer_id = any(_accts_of(p_id)) and o.sent_at is null and o.session_id <> s.id) >= 20 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  insert into open_reminders (customer_id, session_id) values (p_id, s.id)
  on conflict (customer_id, session_id) do update set created_at = now(), sent_at = null;
  return jsonb_build_object('ok', true, 'on', true, 'at', v_at);
end $$;
revoke all on function public.open_reminder_set(text, text, text, boolean) from public;
grant execute on function public.open_reminder_set(text, text, text, boolean) to anon, authenticated;

-- web-lib5-1: copied from 20261203160000_care
create or replace function public.staff_care_remedy(p_id bigint, p_kind text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare c care_cases%rowtype; v_who text := _ask_who(); v_code text; v_prom text; q queue_entries%rowtype; v_old_id text; v_old_uses int;
begin
  if not (_staff_mod('care', true) or _staff_mod('queue', true)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('hold', 'half', 'free') then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  if p_kind = 'free' and not exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null and s.role in ('admin', 'manager')) then
    return jsonb_build_object('ok', false, 'error', 'manager');
  end if;
  select * into c from care_cases where id = p_id for update;
  if c.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if c.remedy = p_kind then return jsonb_build_object('ok', true, 'kind', c.remedy, 'code', c.remedy_code, 'promise', c.promise, 'again', true); end if;
  if c.remedy_code is not null then
    select pc.id::text, coalesce(pc.uses, 0) into v_old_id, v_old_uses from promo_codes pc where lower(pc.code) = lower(c.remedy_code) limit 1;
    if v_old_id is not null and v_old_uses > 0 then return jsonb_build_object('ok', false, 'error', 'used'); end if;
    if v_old_id is not null then update promo_codes set active = false where id::text = v_old_id; end if;
  end if;
  if c.entry_id is not null then select * into q from queue_entries where id = c.entry_id; end if;
  if p_kind = 'hold' then
    v_code := null;
    v_prom := left('Hold a ' || coalesce(nullif(q.type_preference, ''), 'bike') || coalesce(' ' || nullif(btrim(q.size), ''), ''), 200);
    -- an earlier automatic promise (a code switched off above, or another hold) gives way; one staff typed stands
    -- (bh9 db3, web-lib5-1)
    update care_cases set hold_armed = hold_entry is null,
           promise = case when promise is null or promise = '' or promise ~ '^(Free|Half price) next ride' or promise ~ '^Hold a '
                          then v_prom else promise end
     where id = c.id;
  else
    if c.customer_id is null then return jsonb_build_object('ok', false, 'error', 'account'); end if;
    v_code := _care_code();
    insert into promo_codes (id, code, kind, value, active, created_at, applies_to, expires_at, max_uses, uses, customer_id)
    values ('care-' || c.id || '-' || p_kind || '-' || floor(extract(epoch from now()))::bigint, v_code, 'percent',
            case when p_kind = 'free' then 100 else 50 end, true, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
            null, (now() at time zone 'Asia/Riyadh')::date + 60, 1, 0, c.customer_id);
    v_prom := case when p_kind = 'free' then 'Free next ride' else 'Half price next ride' end || ' (' || v_code || ')';
    update care_cases set promise = case when promise is null or promise = '' or promise ~ '^(Free|Half price) next ride'
                                              or promise ~ '^Hold a ' then v_prom else promise end where id = c.id;
  end if;
  update care_cases set remedy = p_kind, remedy_code = v_code, remedy_at = now(), remedy_by = auth.uid(), remedy_by_name = v_who,
         remedy_used_at = null
   where id = c.id;
  insert into staff_actions (at, action, who, device, view, user_id, kind, entity, entity_id)
  values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          left('Care: made it right (' || p_kind || coalesce(', ' || v_code, '') || ') for case ' || c.id, 300),
          coalesce(v_who, 'staff'), 'server', 'care', auth.uid(), 'care_remedy', 'care_cases', c.id::text);
  if c.customer_id is not null then
    perform _cact_add(c.customer_id, v_who, 'care_remedy', jsonb_build_object('kind', p_kind, 'code', v_code, 'case', c.id), c.id::text);
  end if;
  select promise into v_prom from care_cases where id = c.id;
  return jsonb_build_object('ok', true, 'kind', p_kind, 'code', v_code, 'promise', v_prom);
end $function$;
revoke all on function public.staff_care_remedy(bigint, text) from public, anon;
grant execute on function public.staff_care_remedy(bigint, text) to authenticated;

-- sql00-2: copied from 20260911120000_bike_assignments_and_staff_checkin
create or replace function public.staff_link_tag(p_bike_id text, p_tag_uid text)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $$
declare uid text := nullif(upper(regexp_replace(coalesce(p_tag_uid, ''), '[^0-9A-Za-z]', '', 'g')), ''); other record;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from public.bikes where id = p_bike_id) then
    raise exception 'BIKE_NOT_FOUND: no bike %', p_bike_id;
  end if;
  if uid is not null then
    -- two phones linking the same sticker at once: one waits for the other, then sees it taken (bh9 db3, sql00-2)
    perform pg_advisory_xact_lock(hashtext('bike_tag:' || uid));
    select id, bike_number, name into other from public.bikes where upper(tag_uid) = uid and id <> p_bike_id limit 1;
    if other.id is not null then
      raise exception 'TAG_IN_USE: that tag is on bike %', coalesce(other.bike_number::text, other.name);
    end if;
  end if;
  begin
    update public.bikes set tag_uid = uid where id = p_bike_id;
  exception when unique_violation then
    raise exception 'TAG_IN_USE: that tag is on another bike';
  end;
  return jsonb_build_object('ok', true, 'tag_uid', uid);
end $$;
revoke execute on function public.staff_link_tag(text, text) from public, anon;
grant execute on function public.staff_link_tag(text, text) to authenticated;

-- sql14-5: copied from 20261206120000_vvip_tag
create or replace function public.staff_set_vvip(p_customers text[], p_on boolean default true, p_starts_at bigint default null,
  p_expires_at bigint default null, p_op text default null, p_approval text default null)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_ids text[]; v_amt numeric := 0; v_by text; v_rows jsonb; v_gone text[];
  v_now bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if coalesce(cardinality(p_customers), 0) > 5000 then raise exception 'TOO_MANY' using errcode = '22023'; end if;
  select array_agg(distinct c.id) into v_ids from customers c where c.id = any(coalesce(p_customers, '{}'::text[]));
  if v_ids is null then return jsonb_build_object('ok', true, 'rows', '[]'::jsonb, 'ids', '[]'::jsonb); end if;
  if coalesce(p_on, true) and p_expires_at is not null and p_expires_at <= greatest(coalesce(p_starts_at, v_now), v_now) then
    raise exception 'BAD_WINDOW' using errcode = '22023';
  end if;
  if not _pin_ok(p_op, p_approval) then raise exception 'PIN_REQUIRED' using errcode = '42501'; end if;
  if coalesce(p_on, true) then
    select coalesce(max(r.price), 0) into v_amt from ride_prices r where r.type <> 'Own';
    if not _mgr_ok('house', v_amt, p_approval) then raise exception 'MANAGER_REQUIRED' using errcode = '42501'; end if;
    v_by := left(coalesce(nullif(btrim(coalesce(p_op, '')), ''),
                          (select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()), 'staff'), 60);
    perform set_config('mm.vip_ok', '1', true);
    delete from customer_tags
     where tag_id = 'tag_vvip' and customer_id = any(v_ids) and expires_at is not null and expires_at <= v_now;
    with ins as (
      insert into customer_tags (customer_id, tag_id, added_by, added_at, starts_at, expires_at)
      select i, 'tag_vvip', v_by, v_now, p_starts_at, p_expires_at from unnest(v_ids) i
      -- given again: the new window replaces the one held (a scheduled grant given from now, a new end date)
      -- (bh9 db3, sql14-5)
      on conflict (customer_id, tag_id) do update
        set starts_at = excluded.starts_at, expires_at = excluded.expires_at,
            added_by = excluded.added_by, added_at = excluded.added_at
      returning *)
    select coalesce(jsonb_agg(to_jsonb(ins)), '[]'::jsonb) into v_rows from ins;
    perform set_config('mm.vip_ok', '', true);
    return jsonb_build_object('ok', true, 'amount', v_amt, 'rows', v_rows);
  end if;
  perform set_config('mm.vip_ok', '1', true);
  with del as (delete from customer_tags where tag_id = 'tag_vvip' and customer_id = any(v_ids) returning customer_id)
  select coalesce(array_agg(customer_id), '{}'::text[]) into v_gone from del;
  perform set_config('mm.vip_ok', '', true);
  return jsonb_build_object('ok', true, 'ids', to_jsonb(v_gone));
end $function$;
revoke execute on function public.staff_set_vvip(text[], boolean, bigint, bigint, text, text) from public, anon;
grant execute on function public.staff_set_vvip(text[], boolean, bigint, bigint, text, text) to authenticated, service_role;

-- sql14-5: copied from 20261029150000_staff_review_security
create or replace function public.staff_set_vip(p_customers text[], p_on boolean default true,
                                                p_starts_at bigint default null, p_expires_at bigint default null,
                                                p_op text default null, p_approval text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path to 'public'
as $fn$
declare
  v_ids text[]; v_amt numeric := 0; v_by text; v_rows jsonb; v_gone text[];
  v_now bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if coalesce(cardinality(p_customers), 0) > 5000 then raise exception 'TOO_MANY' using errcode = '22023'; end if;
  select array_agg(distinct c.id) into v_ids from customers c where c.id = any(coalesce(p_customers, '{}'::text[]));
  if v_ids is null then return jsonb_build_object('ok', true, 'rows', '[]'::jsonb, 'ids', '[]'::jsonb); end if;
  if coalesce(p_on, true) and p_expires_at is not null and p_expires_at <= greatest(coalesce(p_starts_at, v_now), v_now) then
    raise exception 'BAD_WINDOW' using errcode = '22023';
  end if;
  if not _pin_ok(p_op, p_approval) then raise exception 'PIN_REQUIRED' using errcode = '42501'; end if;
  if coalesce(p_on, true) then
    select coalesce(max(r.price), 0) into v_amt from ride_prices r where r.type <> 'Own';
    if not _mgr_ok('house', v_amt, p_approval) then raise exception 'MANAGER_REQUIRED' using errcode = '42501'; end if;
    v_by := left(coalesce(nullif(btrim(coalesce(p_op, '')), ''),
                          (select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()), 'staff'), 60);
    perform set_config('mm.vip_ok', '1', true);
    delete from customer_tags
     where tag_id = 'tag_vip' and customer_id = any(v_ids) and expires_at is not null and expires_at <= v_now;
    with ins as (
      insert into customer_tags (customer_id, tag_id, added_by, added_at, starts_at, expires_at)
      select i, 'tag_vip', v_by, v_now, p_starts_at, p_expires_at from unnest(v_ids) i
      -- given again: the new window replaces the one held (a scheduled grant given from now, a new end date)
      -- (bh9 db3, sql14-5)
      on conflict (customer_id, tag_id) do update
        set starts_at = excluded.starts_at, expires_at = excluded.expires_at,
            added_by = excluded.added_by, added_at = excluded.added_at
      returning *)
    select coalesce(jsonb_agg(to_jsonb(ins)), '[]'::jsonb) into v_rows from ins;
    perform set_config('mm.vip_ok', '', true);
    return jsonb_build_object('ok', true, 'amount', v_amt, 'rows', v_rows);
  end if;
  perform set_config('mm.vip_ok', '1', true);
  with del as (delete from customer_tags where tag_id = 'tag_vip' and customer_id = any(v_ids) returning customer_id)
  select coalesce(array_agg(customer_id), '{}'::text[]) into v_gone from del;
  perform set_config('mm.vip_ok', '', true);
  return jsonb_build_object('ok', true, 'ids', to_jsonb(v_gone));
end $fn$;
revoke all on function public.staff_set_vip(text[], boolean, bigint, bigint, text, text) from public, anon, authenticated;
grant execute on function public.staff_set_vip(text[], boolean, bigint, bigint, text, text) to authenticated;

-- sql04-4: copied from 20261107130000_volunteers_review
create or replace function public.volunteer_arrive(p_id text, p_token text, p_session text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare w volunteer_sessions%rowtype; sh volunteer_shifts%rowtype;
begin
  w := _vol_gate(p_id, p_token, p_session);
  select * into sh from volunteer_shifts where session_id = p_session and customer_id = p_id for update;
  if sh.clock_out is not null then
    if coalesce(sh.clock_out_by, 'staff') <> 'self' then raise exception 'VOL_CHECKED_OUT' using errcode = 'P0001'; end if;
    -- back after clocking out: the time away is not worked time, so the arrival moves on by it and the shift's
    -- clock-in to clock-out still spans only the time worked (bh9 db3, sql04-4)
    update volunteer_shifts
       set clock_in = coalesce(clock_in + greatest(now() - clock_out, interval '0'), now()),
           clock_out = null, clock_out_by = null, updated_at = now()
     where id = sh.id returning * into sh;
    perform _vol_log(p_id, p_session, 'clock_in');
  elsif sh.clock_in is null then
    update volunteer_shifts set clock_in = now(), updated_at = now() where id = sh.id returning * into sh;
    perform _vol_log(p_id, p_session, 'arrive');
  else
    return jsonb_build_object('ok', true, 'noop', true, 'clock_in', sh.clock_in);
  end if;
  return jsonb_build_object('ok', true, 'clock_in', sh.clock_in, 'clock_out', sh.clock_out);
end $function$;
revoke all on function public.volunteer_arrive(text, text, text) from public;
grant execute on function public.volunteer_arrive(text, text, text) to anon, authenticated;

-- sql13-1: a counts_as change moves the bike's service days too; every live service booking counted again once
drop trigger if exists bikes_svc_out on public.bikes;
create trigger bikes_svc_out after update of type, counts_as, status on public.bikes
  for each row when (old.type is distinct from new.type or old.status is distinct from new.status
                     or old.counts_as is distinct from new.counts_as)
  execute function public._bsv_bike_changed();

do $svc$
declare r record;
begin
  for r in select k.from_date, k.to_date from public.bike_service_bookings k
            where k.cancelled_at is null and k.to_date >= (now() at time zone 'Asia/Riyadh')::date - 1 loop
    perform public._svc_refresh(r.from_date, r.to_date);
  end loop;
end $svc$;

-- sql00-2: one sticker, one bike (made only when no two bikes share a tag today; the lock in staff_link_tag holds anyway)
do $tag$
begin
  if to_regclass('public.bikes_tag_uid_uq') is null then
    if exists (select 1 from public.bikes where tag_uid is not null and tag_uid <> ''
                group by upper(tag_uid) having count(*) > 1) then
      raise notice 'two bikes share a tag: bikes_tag_uid_uq not made; unlink one and run this block again';
    else
      create unique index bikes_tag_uid_uq on public.bikes (upper(tag_uid)) where tag_uid is not null and tag_uid <> '';
    end if;
  end if;
end $tag$;

-- sql10-1: the merge moves race results, testimonials and the testimonial question; unmerge moves them back
do $mg$
declare d text;
begin
  d := pg_get_functiondef('public.staff_merge_customers(text,text,text,text,text)'::regprocedure);
  if position('(bh9 db3, sql10-1)' in d) = 0 then
    d := pg_temp._once(d,
$a$  delete from customer_handoffs where customer_id = p_drop; -- two-minute sign-in codes: nothing to keep
$a$,
$b$  /* race results linked or claimed, testimonials and the one-time testimonial question (bh9 db3, sql10-1): My results
     and the testimonial page read them by the account signed in, so on the keeper they were gone and the question came
     again. A race row the keeper holds already stays on the merged account (one link per row and account); the
     question's answer moves while the keeper has none. Unmerge moves back what moved. */
  with u as (update race_result_links l set customer_id = p_keep where l.customer_id = p_drop
              and not exists (select 1 from race_result_links x where x.customer_id = p_keep and x.result_id = l.result_id
                               and x.row_id = l.row_id) returning l.id)
    select coalesce(array_agg(id::text), '{}') into ids from u;
  mv := mv || jsonb_build_object('race_result_links', to_jsonb(ids));
  with u as (update testimonials set customer_id = p_keep where customer_id = p_drop returning id)
    select coalesce(array_agg(id::text), '{}') into ids from u;
  mv := mv || jsonb_build_object('testimonials', to_jsonb(ids));
  if not exists (select 1 from testimonial_asks where customer_id = p_keep)
     and exists (select 1 from testimonial_asks where customer_id = p_drop) then
    update testimonial_asks set customer_id = p_keep where customer_id = p_drop;
    mv := mv || jsonb_build_object('testimonial_ask', true);
  end if;
  delete from customer_handoffs where customer_id = p_drop; -- two-minute sign-in codes: nothing to keep
$b$);
    execute d;
  end if;

  d := pg_get_functiondef('public.staff_unmerge_customers(bigint)'::regprocedure);
  if position('(bh9 db3, sql10-1)' in d) = 0 then
    d := pg_temp._once(d,
$a$  for tg in select x from jsonb_array_elements_text(coalesce(m.moved->'tags_moved', '[]')) x loop
$a$,
$b$  /* race results, testimonials and the testimonial question the merge moved (bh9 db3, sql10-1) */
  select coalesce(array_agg(x), '{}') into ids from jsonb_array_elements_text(coalesce(m.moved->'race_result_links', '[]')) x;
  update race_result_links l set customer_id = m.drop_id where l.customer_id = m.keep_id and l.id::text = any(ids)
    and not exists (select 1 from race_result_links y where y.customer_id = m.drop_id and y.result_id = l.result_id
                     and y.row_id = l.row_id);
  select coalesce(array_agg(x), '{}') into ids from jsonb_array_elements_text(coalesce(m.moved->'testimonials', '[]')) x;
  update testimonials set customer_id = m.drop_id where customer_id = m.keep_id and id::text = any(ids);
  if coalesce((m.moved->>'testimonial_ask')::boolean, false)
     and not exists (select 1 from testimonial_asks where customer_id = m.drop_id) then
    update testimonial_asks set customer_id = m.drop_id where customer_id = m.keep_id;
  end if;
  for tg in select x from jsonb_array_elements_text(coalesce(m.moved->'tags_moved', '[]')) x loop
$b$);
    execute d;
  end if;
end $mg$;

-- sql03-2: a delivery's unit cost is kept where only can_see_costs reads it
create table if not exists public.inventory_move_costs (
  move_id    bigint primary key references public.inventory_moves (id) on delete cascade deferrable initially deferred,
  unit_cost  numeric(10,2) not null check (unit_cost between 0 and 100000),
  created_at timestamptz not null default now()
);
comment on table public.inventory_move_costs is
  'The unit cost of an inventory move (20261209230000): staff read it only through staff_inventory_move_costs (can_see_costs).';
alter table public.inventory_move_costs enable row level security;
revoke all on public.inventory_move_costs from public, anon, authenticated;

create or replace function public._inv_move_cost_keep()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  -- the cost goes to inventory_move_costs and the row every staff account reads keeps none (bh9 db3, sql03-2)
  if new.unit_cost is not null then
    insert into inventory_move_costs (move_id, unit_cost) values (new.id, new.unit_cost)
    on conflict (move_id) do update set unit_cost = excluded.unit_cost;
    new.unit_cost := null;
  end if;
  return new;
end $$;
revoke all on function public._inv_move_cost_keep() from public, anon, authenticated;
drop trigger if exists inventory_moves_cost_keep on public.inventory_moves;
create trigger inventory_moves_cost_keep before insert or update of unit_cost on public.inventory_moves
  for each row execute function public._inv_move_cost_keep();

-- DATA (once, idempotent): the costs already written move over, then leave the readable column
insert into public.inventory_move_costs (move_id, unit_cost)
select m.id, m.unit_cost from public.inventory_moves m where m.unit_cost is not null
on conflict (move_id) do nothing;
update public.inventory_moves set unit_cost = null where unit_cost is not null;

create or replace function public.staff_inventory_move_costs(p_item text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not (select public.is_staff()) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if not public._staff_cap('can_see_costs') then return '{}'::jsonb; end if;  -- (bh9 db3, sql03-2)
  return coalesce((select jsonb_object_agg(m.id::text, c.unit_cost)
                     from inventory_moves m join inventory_move_costs c on c.move_id = m.id
                    where m.item_id = p_item), '{}'::jsonb);
end $$;
revoke all on function public.staff_inventory_move_costs(text) from public, anon;
grant execute on function public.staff_inventory_move_costs(text) to authenticated;

do $chk$
declare f text;
begin
  foreach f in array array['public._desk_money_ok(text,text,jsonb,jsonb)', 'public._desk_view_write()',
                           'public._hub_level_row(text,text[],date)', 'public._lr_board2(text)', 'public._svc_out_for(text,text,text)',
                           'public.customer_locker_cancel(text,text,text[])', 'public.public_feedback_send(jsonb)',
                           'public.session_opening(text,boolean)', 'public.open_reminder_set(text,text,text,boolean)',
                           'public.staff_care_remedy(bigint,text)', 'public.staff_link_tag(text,text)',
                           'public.staff_set_vvip(text[],boolean,bigint,bigint,text,text)',
                           'public.staff_set_vip(text[],boolean,bigint,bigint,text,text)', 'public.volunteer_arrive(text,text,text)',
                           'public.staff_merge_customers(text,text,text,text,text)', 'public.staff_unmerge_customers(bigint)',
                           'public._inv_move_cost_keep()', 'public.staff_inventory_move_costs(text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(f) and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  foreach f in array array['public._desk_money_ok(text,text,jsonb,jsonb)', 'public._desk_view_write()', 'public._hub_level_row(text,text[],date)',
                           'public._lr_board2(text)', 'public._svc_out_for(text,text,text)', 'public._inv_move_cost_keep()'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception '% is executable by a client', f;
    end if;
  end loop;
  foreach f in array array['public.customer_locker_cancel(text,text,text[])', 'public.public_feedback_send(jsonb)',
                           'public.session_opening(text,boolean)', 'public.open_reminder_set(text,text,text,boolean)',
                           'public.volunteer_arrive(text,text,text)'] loop
    if not has_function_privilege('anon', f, 'execute') then raise exception '% lost its anon grant', f; end if;
  end loop;
  if has_function_privilege('anon', 'public.staff_inventory_move_costs(text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_inventory_move_costs(text)', 'execute') then
    raise exception 'staff_inventory_move_costs grants are wrong';
  end if;
  if has_table_privilege('authenticated', 'public.inventory_move_costs', 'select') then
    raise exception 'inventory_move_costs is readable by staff accounts';
  end if;
  if (select count(*) from pg_proc where oid in (to_regprocedure('public.staff_merge_customers(text,text,text,text,text)'),
                                                to_regprocedure('public.staff_unmerge_customers(bigint)'))
        and position('(bh9 db3, sql10-1)' in prosrc) > 0) <> 2 then
    raise exception 'the merge pair is not patched';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'bikes_svc_out' and tgrelid = 'public.bikes'::regclass
                   and pg_get_triggerdef(oid) like '%counts_as%') then
    raise exception 'bikes_svc_out does not follow counts_as';
  end if;
  if exists (select 1 from public.inventory_moves where unit_cost is not null) then
    raise exception 'inventory_moves still holds a unit cost';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261209230000', 'bh9_db3') on conflict do nothing;

commit;

-- check (read only; expect 18, 2, true, 0, true, bh9_db3):
-- select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and position('(bh9 db3' in prosrc) > 0) as marked,
--        (select count(*) from pg_proc where proname in ('staff_merge_customers', 'staff_unmerge_customers')
--           and position('(bh9 db3, sql10-1)' in prosrc) > 0) as merge_pair,
--        (select pg_get_triggerdef(oid) like '%counts_as%' from pg_trigger where tgname = 'bikes_svc_out') as svc_trigger,
--        (select count(*) from public.inventory_moves where unit_cost is not null) as readable_costs,
--        to_regclass('public.bikes_tag_uid_uq') is not null as tag_index,
--        (select name from supabase_migrations.schema_migrations where version = '20261209230000') as ledger;

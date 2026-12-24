-- ============================================================================
-- Full review 2026-12-22, package db09: database fixes.
--
--  1. dbgrants-2  _pii_min_rpcs() (patched in place): a first-names-only desk account may call the four functions
--     that are about the account itself and were added after the list was written: staff_my_rider, staff_link_rider,
--     staff_unlink_rider (its own rider account in Settings) and staff_my_rota_windows (its own shifts). They answer
--     nothing about another person.
--  2. sql14-1     _desk_money_ok (from 20261209230000_bh9_db3): a first-names-only desk account could lower the fare
--     of a booking that carries a code to anything above 0, because the fare floor was skipped for a booking with a
--     code. Now a booking that keeps its code and its bike type takes no lower fare from this account; with a cheaper
--     bike type the fare may fall, never under the cheapest list fare less what the code took off.
--  3. sql14-5     _lr_board2 (from 20261209230000_bh9_db3): on a Saturday, once the first rider was marked done,
--     every member still out on the ride lost their streak until their own row was done. Today's ride no longer
--     breaks a run: a member not done yet keeps the run that reaches last Saturday's.
--  4. sql14-2     public_feedback_send (from 20261209230000_bh9_db3): a signed-out sender whose number is on an
--     account with a merged-away duplicate got no account on the Care case (two rows share the number). The count is
--     now by the account each row was merged into, archived accounts left out.
--  5. app58-2     staff_link_tag (from 20261209230000_bh9_db3): any staff account could move or clear a bike's NFC
--     tag. Now Bookings' edit right or a Door account (as staff_checkin), or Inventory / Workshop edit; clearing a
--     tag (no id) needs Inventory or Workshop edit. The view-only Owner role is refused.
--  6. sql15-4     staff_sr3p_set_aside (from 20261213210000_satride_leads_bikes): the server now checks the bike
--     itself, under a lock: available, on no ride under way, on no booking of another session that day, not booked
--     for service that day. A pair passed over comes back in a new 'skipped' list ({b, k, why}); 'set' is unchanged.
--  7. sql15-1     staff_sat_next_draft (from 20261213230000_satride_weather_route_next): next Saturday's draft no
--     longer copies ask_shirt (the T-shirt size question of the 26 Dec ride alone).
--  8. sql15-2     staff_crew_volunteer_hours (from 20261213240000_crew_volunteers): one save of a night at a time,
--     and a volunteer who already has hours for the night is refused (ALREADY_LOGGED in 'failed') unless the new
--     third argument p_again is true. Without the argument (the app now live) only a second save within ten minutes
--     is refused. The two-argument function is dropped and replaced by the three-argument one (default null).
--  9. sql15-3     staff_customer_stats (from 20261217100000_ppl17_data): the type ridden most is found in one grouped
--     pass, not one sub-query per account; the answer is the same. An index on queue_entries (customer_id) is added
--     when no index leads with that column.
-- 10. app71-5     _staff_opt_ok (from 20261217100000_ppl17_data): the lists answers_tidy_ok and tag_suggest_no need
--     People's edit right, as their twins accounts_look_fine and natnew_ok do (the app already shows their buttons
--     only to People editors).
-- 11. app26-1     staff_store_order_set (patched in place, ONLY where the store exists: staging): an order's step
--     only goes forward (paid, preparing, ready or shipped, out, delivered); a stale sheet on a second desk no longer
--     moves a Ready order back to Preparing or sends Shipped twice. Where the function is absent (production) or its
--     text differs, nothing is changed and a notice says so.
--
-- No rows are changed or deleted. Nothing is done about perf-db-5 (race results search): see the package's notes.
--
-- Rollback: re-create each function from the migration named above (and, for 8, drop the three-argument function
--   first); take the four names out of _pii_min_rpcs; drop index if exists public.queue_entries_customer_id_idx.
-- Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- ── 1. _pii_min_rpcs (dbgrants-2), patched in place ────────────────────────────────────────────
do $pm$
declare d text;
  a constant text := $a$'staff_market_mode',$a$;
  b constant text := $b$'staff_market_mode', 'staff_my_rider', 'staff_link_rider', 'staff_unlink_rider', 'staff_my_rota_windows',$b$;
begin
  d := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
  if position('staff_my_rota_windows' in d) = 0 then
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
      raise exception 'bh22_db09: the staff_market_mode anchor is not exactly once in _pii_min_rpcs; nothing changed';
    end if;
    execute replace(d, a, b);
  end if;
end $pm$;

-- ── 2. _desk_money_ok (sql14-1), from 20261209230000 ────────────────────────────────────────────────
create or replace function public._desk_money_ok(p_base text, p_op text, p_new jsonb, p_old jsonb)
returns void
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  q queue_entries%rowtype;
  o queue_entries%rowtype;
  v_cust text; v_name text; v_free boolean; v_floor numeric; v_was numeric;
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
  -- a booking that keeps its code: the code set its fare, and this account lowers it no further (bh22 db09, sql14-1).
  -- The same bike type: no lower fare at all. A cheaper bike type: never under the cheapest list fare less what the
  -- code took off the old one (its share or its amount, whichever leaves less).
  if p_op = 'UPDATE' and v_code_new is not null and v_code_new = v_code_old and not v_free
     and q.price is not null and o.price is not null and q.price < o.price then
    if coalesce(q.type_preference, '') = coalesce(o.type_preference, '') then
      raise exception 'PII_MIN_MONEY: price' using errcode = 'P0001';
    end if;
    v_was := _fare_now(o.session_id, o.id, o.type_preference);
    select min(f.v) into v_floor
      from (select _fare_now(q.session_id, q.id, rp.type) as v from ride_prices rp where coalesce(rp.type, '') <> 'Own') f
     where f.v > 0;
    if coalesce(v_was, 0) <= 0 or v_floor is null
       or q.price < greatest(least(v_floor * least(o.price / v_was, 1), v_floor - greatest(v_was - o.price, 0)), 0) - 0.01 then
      raise exception 'PII_MIN_MONEY: price' using errcode = 'P0001';
    end if;
  end if;
end $$;
revoke all on function public._desk_money_ok(text, text, jsonb, jsonb) from public, anon, authenticated;

-- ── 3. _lr_board2 (sql14-5), from 20261209230000 ────────────────────────────────────────────────────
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
       and coalesce(se.ride_kind, 'rental') not in ('swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'rm10k',  /* rm10k: 20261224200000_riyadh_buildup_race added it to the live function; kept here (review 2026-12-24) */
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
  g as (select m.cid, m.d, m.i - row_number() over (partition by m.cid order by m.i) as grp,
               min(m.i) over (partition by m.cid) as i0 from m),
  -- the run that reaches the latest Saturday held. Today's ride, while it is under way, breaks nobody's run: a rider
  -- whose own row is not done yet keeps the run that reaches last week's (bh22 db09, sql14-5)
  st as (select g.cid, count(*)::numeric as v, max(g.d) as d from g
          where g.grp = 0
             or (g.grp = 1 and g.i0 = 2 and exists (select 1 from h where h.i = 1 and h.d = v_today))
          group by g.cid),
  a as (select * from s union all select * from st)
  select a.cid, a.v, a.d, c.gender, c.birth_date
    from a join customers c on c.id = a.cid
   where a.v > 0 and c.merged_into is null and c.archived_at is null and c.deletion_requested_at is null
     and c.gender in ('male', 'female')
     and _member_active(a.cid);
end $$;
revoke all on function public._lr_board2(text) from public, anon, authenticated;

-- ── 4. public_feedback_send (sql14-2), from 20261209230000 ──────────────────────────────────────────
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
    -- counted by the account a row was merged into (a merged-away row keeps its number), archived accounts left out
    -- (bh22 db09, sql14-2)
    select min(x.cid) into v_cust
      from (select distinct _cust_root(c.id) as cid from customers c
             where right(regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g'), 9) = right(v_phone, 9)) x
      join customers r on r.id = x.cid
     where r.archived_at is null and r.merged_into is null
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

-- ── 5. staff_link_tag (app58-2), from 20261209230000 ────────────────────────────────────────────────
create or replace function public.staff_link_tag(p_bike_id text, p_tag_uid text)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $$
declare uid text := nullif(upper(regexp_replace(coalesce(p_tag_uid, ''), '[^0-9A-Za-z]', '', 'g')), ''); other record;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  /* as staff_checkin beside it: Bookings' edit right or a Door account, or the fleet's own editors (Inventory,
     Workshop); a view-only Owner, a cashier or a mechanic without those no longer moves a tag. Taking a tag off
     (no id) is the fleet's editors' alone (bh22 db09, app58-2) */
  if not (_staff_mod('queue', true) or _staff_mod('inventory', true) or _staff_mod('workshop', true) or _staff_is_door()) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if uid is null and not (_staff_mod('inventory', true) or _staff_mod('workshop', true)) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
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

-- ── 6. staff_sr3p_set_aside (sql15-4), from 20261213210000 ──────────────────────────────────────────
create or replace function public.staff_sr3p_set_aside(p_session text, p_pairs jsonb)
returns jsonb
language plpgsql security definer set search_path to 'public', 'auth'
as $$
declare
  x jsonb; v_b text; v_k text; done text[] := '{}'; n integer; who text;
  v_day text; v_st text; v_why text; skipped jsonb := '[]'::jsonb;
begin
  if not (is_admin() or _staff_mod('satride', true) or _staff_mod('queue', true)) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if p_pairs is null or jsonb_typeof(p_pairs) <> 'array' or jsonb_array_length(p_pairs) > 300 then
    raise exception 'BAD_PAIRS' using errcode = '22023';
  end if;
  if not exists (select 1 from sessions s where s.id = p_session and s.event_kind = 'community'
                   and coalesce(s.ride_kind, 'saturday') = 'saturday') then
    raise exception 'NOT_SATURDAY: % is not a Saturday ride', p_session using errcode = '22023';
  end if;
  select left(s.session_date, 10) into v_day from sessions s where s.id = p_session;
  for x in select value from jsonb_array_elements(p_pairs) loop
    v_b := nullif(x ->> 'b', '');
    v_k := nullif(x ->> 'k', '');
    if v_b is null then continue; end if;
    if v_k is not null and not exists (select 1 from bikes b where b.id = v_k
                                         and coalesce(b.status, '') not in ('retired', 'missing', 'sold')) then
      continue;
    end if;
    /* the bike as it is now, not as the device's copy had it (bh22 db09, sql15-4): held under a lock, it must be
       available, on no ride under way, on no booking of another session that day, and not booked for service that
       day. A booking keeping the bike it has is not asked again. What is passed over comes back in 'skipped'. */
    if v_k is not null and not exists (select 1 from queue_entries q where q.id = v_b and q.assigned_bike_id = v_k) then
      select b.status into v_st from bikes b where b.id = v_k for update;
      v_why := case
        when coalesce(v_st, '') <> 'available' then 'status'
        when exists (select 1 from queue_entries q left join sessions s2 on s2.id = q.session_id
                      where q.id <> v_b
                        and (q.assigned_bike_id = v_k
                             or (left(ltrim(q.assigned_bike_id), 1) = '[' and position('"' || v_k || '"' in q.assigned_bike_id) > 0))
                        and (q.status = 'active'
                             or (q.status in ('waiting', 'waitlist') and q.session_id is distinct from p_session
                                 and left(coalesce(s2.session_date, ''), 10) = v_day))) then 'taken'
        when v_day ~ '^\d{4}-\d{2}-\d{2}$'
             and exists (select 1 from bike_service_bookings sb where sb.bike_id = v_k and sb.cancelled_at is null
                            and sb.from_date <= v_day::date and sb.to_date >= v_day::date) then 'service'
      end;
      if v_why is not null then
        skipped := skipped || jsonb_build_array(jsonb_build_object('b', v_b, 'k', v_k, 'why', v_why));
        continue;
      end if;
    end if;
    if v_k is not null then  -- a bike moves: off any other booking of this ride still waiting for it
      update queue_entries q set assigned_bike_id = null
       where q.session_id = p_session and q.id <> v_b and q.assigned_bike_id = v_k and q.status in ('waiting', 'waitlist');
    end if;
    update queue_entries q
       set assigned_bike_id = v_k,
           reserved = false, reserved_bike_no = null,
           to_reserve = case when v_k is null then q.to_reserve else false end
     where q.id = v_b and q.session_id = p_session and q.status = 'waiting' and q.approval = 'approved'
       and coalesce(q.type_preference, '') <> 'Own'
       and (q.assigned_bike_id is distinct from v_k or coalesce(q.reserved, false));
    get diagnostics n = row_count;
    if n > 0 then done := done || v_b; end if;
  end loop;
  if array_length(done, 1) is not null then
    select coalesce(nullif(btrim(s.display_name), ''), u.email) into who
      from staff s left join auth.users u on u.id = s.user_id where s.user_id = auth.uid();
    insert into staff_actions (at, action, who, device, view, user_id)
      values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
              left('Bikes set aside for ' || p_session || ': ' || array_length(done, 1), 300),
              left(coalesce(who, 'staff'), 80), 'server', 'satride', auth.uid());
  end if;
  return jsonb_build_object('ok', true, 'set', to_jsonb(done), 'skipped', skipped);
end $$;
revoke execute on function public.staff_sr3p_set_aside(text, jsonb) from public, anon;
grant execute on function public.staff_sr3p_set_aside(text, jsonb) to authenticated;

-- ── 7. staff_sat_next_draft (sql15-1), from 20261213230000 ──────────────────────────────────────────
create or replace function public.staff_sat_next_draft()
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare
  td date := (now() at time zone 'Asia/Riyadh')::date;
  src sessions%rowtype;
  ahead text;
  skip date[] := '{}'::date[];
  target date; delta int; i int; nid text; v jsonb; cols text; bs text;
begin
  if not (coalesce(_staff_mod('satride', true), false) or coalesce(_staff_mod('sessions', true), false)) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('staff_sat_next_draft'));
  -- a Saturday ride ahead already (a draft, open, closed or called off): nothing to make
  select s.id into ahead from sessions s
   where s.status <> 'deleted' and coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday'
     and left(s.session_date, 10) > to_char(td, 'YYYY-MM-DD')
   order by s.session_date limit 1;
  if ahead is not null then return jsonb_build_object('ok', true, 'created', false, 'id', ahead); end if;
  -- the latest Saturday ride, one that was not called off first
  select s.* into src from sessions s
   where s.status <> 'deleted' and coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday'
     and left(s.session_date, 10) ~ '^\d{4}-\d{2}-\d{2}$'
   order by (s.cancelled_at is null) desc, s.session_date desc limit 1;
  if src.id is null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  select coalesce(r.skip_dates, '{}'::date[]) into skip from sat_ride_settings r where r.id = 1;
  skip := coalesce(skip, '{}'::date[]);
  -- the first Saturday after today; a skipped one moves to the Saturday after
  target := td + case when (6 - extract(dow from td)::int + 7) % 7 = 0 then 7 else (6 - extract(dow from td)::int + 7) % 7 end;
  i := 0;
  while target = any(skip) and i < 60 loop target := target + 7; i := i + 1; end loop;
  -- its id: the date, as the app names a Saturday ride, or the date with -2, -3 ... when a night of another kind holds it
  nid := to_char(target, 'YYYY-MM-DD');
  i := 2;
  while exists (select 1 from sessions x where x.id = nid) and i < 10 loop nid := to_char(target, 'YYYY-MM-DD') || '-' || i; i := i + 1; end loop;
  if exists (select 1 from sessions x where x.id = nid) then return jsonb_build_object('ok', false, 'error', 'id'); end if;
  delta := target - left(src.session_date, 10)::date;
  bs := src.bike_slots;
  if bs ~ '^\s*\{' then begin bs := ((bs::jsonb) - '_fbk')::text; exception when others then bs := src.bike_slots; end; end if;
  v := to_jsonb(src) || jsonb_build_object(
    'id', nid, 'session_date', to_char(target, 'YYYY-MM-DD'), 'status', 'closed', 'draft', true, 'bike_slots', bs,
    'opens_at', null, 'cancelled_at', null, 'cancel_reason', null, 'ride_status', null, 'public_at', null,
    'series_id', null, 'moved_from', null,
    -- what one date alone asks: the T-shirt size of the 26 Dec ride is not next week's (bh22 db09, sql15-1)
    'ask_shirt', false,
    'reveal_at', case when src.reveal_at is null then null else src.reveal_at + make_interval(days => delta) end,
    'go_decide_at', case when (to_jsonb(src) ->> 'go_decide_at') is null then null
                         else ((to_jsonb(src) ->> 'go_decide_at')::timestamptz + make_interval(days => delta)) end);
  -- every column the row has, less the generated ones and the night's own counters, which take their defaults
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into cols
    from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'sessions' and c.is_generated = 'NEVER' and c.is_identity = 'NO'
     and c.column_name not in ('created_at', 'updated_at', 'last_qnum', 'out_bikes', 'svc_out', 'closed_types')
     and v ? c.column_name;
  execute format('insert into public.sessions (%1$s) select %1$s from jsonb_populate_record(null::public.sessions, $1)', cols) using v;
  return jsonb_build_object('ok', true, 'created', true, 'id', nid, 'date', to_char(target, 'YYYY-MM-DD'), 'from', src.id);
end $$;
revoke all on function public.staff_sat_next_draft() from public, anon;
grant execute on function public.staff_sat_next_draft() to authenticated;

-- ── 8. staff_crew_volunteer_hours (sql15-2), from 20261213240000 ────────────────────────────────────
-- a third argument is a new function: the two-argument one goes first, so a call with two still finds one function
drop function if exists public.staff_crew_volunteer_hours(text, jsonb);
create or replace function public.staff_crew_volunteer_hours(p_session text, p_rows jsonb, p_again boolean default null)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare x jsonb; v_uid uuid; v_h numeric; v_cust text; v_place text; v_day date; v_n int := 0; v_bad jsonb := '[]'::jsonb;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  select least(coalesce(s.session_date::date, _vol_today()), _vol_today()) into v_day from sessions s where s.id = p_session;
  if v_day is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 200 then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  /* one save of a night at a time; and the same night is not logged twice for one volunteer by mistake (bh22 db09,
     sql15-2). p_again true: the admin was asked and said log them again. p_again false: refused when the night has
     hours for them. Not given (the app before this): refused only when those hours were logged in the last ten
     minutes (a second device, a save sent twice). The refused come back in 'failed' as ALREADY_LOGGED. */
  perform pg_advisory_xact_lock(hashtext('crewvol:' || p_session));
  for x in select * from jsonb_array_elements(p_rows) loop
    begin
      v_uid := (x ->> 'user_id')::uuid;
      v_h := round((x ->> 'hours')::numeric, 2);
      if v_h is null or v_h <= 0 or v_h > 24 then raise exception 'BAD_HOURS'; end if;
      select _cust_root(s.customer_id), pl.name into v_cust, v_place
        from part_timers p join staff s on s.user_id = p.user_id
        left join part_timer_places pl on pl.id = p.place_id
       where p.user_id = v_uid and p.category = 'volunteer';
      if v_cust is null then raise exception 'NOT_LINKED'; end if;
      if p_again is distinct from true and exists (
           select 1 from volunteer_hours h
            where h.customer_id = v_cust and h.crew_session_id = p_session and h.voided_at is null
              and (p_again is false or h.created_at > now() - interval '10 minutes')) then
        raise exception 'ALREADY_LOGGED';
      end if;
      insert into volunteer_hours (customer_id, session_id, crew_session_id, hours, worked_on, source, note, added_by, added_uid)
      values (v_cust, null, p_session, v_h, v_day, 'staff', left(btrim(coalesce(v_place, '') || ' Volunteer'), 300), _vol_op(), auth.uid());
      perform _vol_slog(v_cust, null, 'staff_hours', v_h);
      perform _vol_badges(v_cust, null, _vol_op());
      v_n := v_n + 1;
    exception when others then
      v_bad := v_bad || jsonb_build_array(jsonb_build_object('user_id', x ->> 'user_id', 'error', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('ok', true, 'n', v_n, 'failed', v_bad);
end $$;
revoke execute on function public.staff_crew_volunteer_hours(text, jsonb, boolean) from public, anon;
grant execute on function public.staff_crew_volunteer_hours(text, jsonb, boolean) to authenticated;

-- ── 9. staff_customer_stats (sql15-3), from 20261217100000 ──────────────────────────────────────────
create or replace function public.staff_customer_stats()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path = public
as $function$
begin
  if not coalesce((select is_staff()), false) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_array(x.cid, x.b, x.r, x.cr, x.f, x.l, x.ns, x.cx, x.mi, x.sp,
                                       ft.ty, x.ar, x.rn, x.fs))
    from (
      select q.customer_id::text as cid,
             count(*)::int as b,
             (count(*) filter (where q.status = 'done'))::int as r,
             (count(*) filter (where q.status = 'done' and s.event_kind = 'community'
                                 and coalesce(s.ride_kind, '') <> 'snd96'))::int as cr,
             min(left(q.session_date::text, 10)) filter (where q.status = 'done') as f,
             max(left(q.session_date::text, 10)) filter (where q.status = 'done') as l,
             (count(*) filter (where q.status = 'noshow'))::int as ns,
             (count(*) filter (where q.status = 'cancelled'))::int as cx,
             coalesce(sum(coalesce(q.ride_duration, 0)) filter (where q.status = 'done'), 0)::int as mi,
             /* spent as the app's _bookingRevenue and the server's _mt_core count it (bug hunt 2026-11-18, app35-5)
                (20261119000700): the price (57.5 when none) and the add-ons, every transfer to an organiser left out */
             round(coalesce(sum(coalesce(q.price, 57.5) + coalesce((
                 select sum(coalesce(case when jsonb_typeof(a) = 'object' and (a->>'p') ~ '^-?[0-9]+(\.[0-9]+)?$' then (a->>'p')::numeric end, i.price, 0)
                            * greatest(coalesce(case when jsonb_typeof(a) = 'object' and (a->>'qty') ~ '^[0-9]+$' then (a->>'qty')::numeric end, 1), 1))
                   from jsonb_array_elements(_mt_json(q.addons)) a
                   left join inventory i on i.id = case when jsonb_typeof(a) = 'object' then a->>'id' else a #>> '{}' end), 0)) filter (
               where q.paid and q.status not in ('cancelled', 'removed') and q.pay_method is distinct from 'transfer'), 0)::numeric, 2) as sp,
             /* the average rating as the account window counts it: the experience rating, else the bike's (20261217100000) */
             round(avg(coalesce(nullif(q.rating_exp, 0), nullif(q.rating_bike, 0)))
                     filter (where coalesce(nullif(q.rating_exp, 0), nullif(q.rating_bike, 0)) is not null)::numeric, 1) as ar,
             (count(*) filter (where coalesce(nullif(q.rating_exp, 0), nullif(q.rating_bike, 0)) is not null))::int as rn,
             min(q.registered_at) filter (where q.registered_at ~ '^\d{4}-\d{2}-\d{2}') as fs
      from queue_entries q
      left join sessions s on s.id = q.session_id
      where q.customer_id is not null and q.status <> 'removed'
      group by q.customer_id
    ) x
    /* the type ridden most: a booking for Any counts the type of its (first) bike; ties go to the latest ride */
    /* one grouped pass over the finished bookings, not a sub-query per account (bh22 db09, sql15-3) */
    left join (
      select distinct on (z.cid) z.cid, z.ty
        from (
          select q2.customer_id::text as cid,
                 coalesce(nullif(case when q2.type_preference = 'Any' then nullif(bk.type, 'Any') else q2.type_preference end, ''), 'Any') as ty,
                 count(*) as n, max(q2.session_date::text) as mx
            from queue_entries q2
            left join bikes bk on bk.id = case when q2.assigned_bike_id ~ '^\[\s*"' then substring(q2.assigned_bike_id from '^\[\s*"([^"]+)"')
                                               else q2.assigned_bike_id end
           where q2.customer_id is not null and q2.status = 'done'
           group by 1, 2) z
       order by z.cid, z.n desc, z.mx desc
    ) ft on ft.cid = x.cid), '[]'::jsonb);
end $function$;
revoke all on function public.staff_customer_stats() from public, anon;
grant execute on function public.staff_customer_stats() to authenticated;

-- ── 10. _staff_opt_ok (app71-5), from 20261217100000 ────────────────────────────────────────────────
create or replace function public._staff_opt_ok(p_key text)
 returns boolean
 language sql
 stable security definer
 set search_path = public
as $function$
  select case
    when p_key = 'biz' or p_key like 'biz.%' then is_admin()
    when p_key in ('dup_ok', 'acc_report_default', 'community.app_rules', 'community.wa_group', 'service_every', 'service_every_days', 'night_checklists') then is_admin()
    when p_key = 'session_templates' then _staff_mod('queue', true)
    when p_key in ('birthday_wishes', 'accounts_look_fine', 'natnew_ok', 'answers_tidy_ok', 'tag_suggest_no') then _staff_mod('community', true)
    when p_key in ('bike_brands', 'bike_groupsets', 'bike_wheels', 'bike_brakes', 'bike_frames', 'bike_locations') then _staff_mod('inventory', true) or _staff_mod('workshop', true)
    when p_key in ('inv_cats_eq', 'inv_cats_supp', 'inv_brands_eq', 'inv_brands_supp', 'protein_subtypes_own', 'inv_flavs_by_brand') then _staff_mod('inventory', true)
    else is_staff()  -- 'views' (checked per view by staff_options_views_guard) and any key not named here
  end
$function$;
revoke all on function public._staff_opt_ok(text) from public, anon;
grant execute on function public._staff_opt_ok(text) to authenticated;

-- ── 9b. an index for the bookings of one account (sql15-3) ─────────────────────────────────────
do $ix$
begin
  if not exists (select 1 from pg_index i
                   join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
                  where i.indrelid = 'public.queue_entries'::regclass and a.attname = 'customer_id') then
    create index if not exists queue_entries_customer_id_idx on public.queue_entries (customer_id);
  end if;
end $ix$;

-- ── 11. staff_store_order_set (app26-1), patched in place where the store exists ───────────────
do $so$
declare d text; p regprocedure := to_regprocedure('public.staff_store_order_set(uuid, text, text, text, text)');
  a constant text := $a$  if p_status = 'out' and o.status not in ('paid', 'preparing', 'shipped') then raise exception 'STORE_STATUS' using errcode = 'P0001'; end if;
$a$;
  b constant text := $b$  /* a step only goes forward (bh22 db09, app26-1): a sheet left open on another desk does not move an order back,
     and Shipped is not sent twice over the courier and tracking number already kept */
  if (case p_status when 'preparing' then 1 when 'ready' then 2 when 'shipped' then 2 when 'out' then 3 else 4 end)
     <= (case o.status when 'paid' then 0 when 'preparing' then 1 when 'ready' then 2 when 'shipped' then 2 when 'out' then 3 else 4 end) then
    raise exception 'STORE_STATUS' using errcode = 'P0001';
  end if;
$b$;
begin
  if p is null then
    raise notice 'bh22_db09: no staff_store_order_set here (the store is on staging only); nothing changed';
    return;
  end if;
  d := pg_get_functiondef(p);
  if position('a step only goes forward (bh22 db09, app26-1)' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
    raise notice 'bh22_db09: staff_store_order_set is not the text expected; app26-1 NOT applied here';
    return;
  end if;
  execute replace(d, a, a || b);
end $so$;

-- ── checks ─────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['_desk_money_ok', '_lr_board2', 'public_feedback_send', 'staff_link_tag', 'staff_sr3p_set_aside',
                           'staff_sat_next_draft', 'staff_crew_volunteer_hours', 'staff_customer_stats', '_staff_opt_ok'] loop
    if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f) <> 1 then
      raise exception 'bh22_db09: % is missing or has more than one signature', f;
    end if;
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception 'bh22_db09: % lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  if not ('staff_my_rider' = any(public._pii_min_rpcs()) and 'staff_my_rota_windows' = any(public._pii_min_rpcs())
          and 'staff_set_shirt_got' = any(public._pii_min_rpcs()) and 'staff_checkin' = any(public._pii_min_rpcs())) then
    raise exception 'bh22_db09: _pii_min_rpcs lost or did not gain a name';
  end if;
  if has_function_privilege('anon', 'public.staff_crew_volunteer_hours(text, jsonb, boolean)', 'execute')
     or has_function_privilege('anon', 'public.staff_link_tag(text, text)', 'execute')
     or has_function_privilege('authenticated', 'public._desk_money_ok(text, text, jsonb, jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public._lr_board2(text)', 'execute') then
    raise exception 'bh22_db09: a grant is wider than it was';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261222210800', 'bh22_db09') on conflict do nothing;

commit;

-- review 2026-12-24: a function was added or changed its arguments: the API re-reads the functions
notify pgrst, 'reload schema';

-- check: select p.proname, p.prosecdef, p.proconfig, pg_get_function_identity_arguments(p.oid) from pg_proc p
--         where p.pronamespace = 'public'::regnamespace and p.proname in ('_desk_money_ok', '_lr_board2',
--           'public_feedback_send', 'staff_link_tag', 'staff_sr3p_set_aside', 'staff_sat_next_draft',
--           'staff_crew_volunteer_hours', 'staff_customer_stats', '_staff_opt_ok', '_pii_min_rpcs', 'staff_store_order_set')
--         order by 1;
-- check: select 'staff_my_rider' = any(public._pii_min_rpcs());

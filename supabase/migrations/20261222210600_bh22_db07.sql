-- Full review 2026-12-22, package db07: database fixes (20261222210600, bh22_db07). Applies to staging and production.
--
-- What and why, per finding:
--  sql12-6  Store: a listing staff released after reports was held again by the next single report, because the
--           reports that held it stayed open and kept the count at the limit. Release of a listing held for reports now
--           closes those reports as dismissed (by the releasing staff, with the release note or 'Listing released').
--  sql12-7  Store: hiding then restoring a listing forgot that it was held or reserved. market_listings gains
--           hidden_from / hidden_hold (what the listing was when it was hidden); Restore returns a listing held for
--           words, a frame number or reports to that hold (it still needs Release) and a reserved one to reserved.
--  sql17-2  After an account merge the rider no longer saw their safety reports or the staff reply: safety_mine now
--           also lists the reports of the accounts merged into the signed-in one (as circuit_mine and the chat do).
--           staff_merge_customers is not touched.
--  sql12-2  customer_distances worked out every rider's finished rides twice per call (_lr_rides() cannot be inlined);
--           it now reads them once for the best ride and both sums. Same result, same shape.
--  disp0-3  A collection TV following "today" dropped a ride still running at Riyadh midnight: screen_feed now keeps
--           yesterday's session while its own time window (_session_window) is open, and 30 minutes after it.
--  disp0-1  The TV listed checked-in riders of sessions that hand out no bikes; the staff Collection list (_coWaits ->
--           _needsBike) does not. New helper _session_no_bike(event_kind, ride_kind) holds the app's rule
--           (KIND_TRAITS bike:false); screen_feed skips those sessions, followed or pinned.
--  mod1-13  The staff distance board ranked accounts the riders' boards leave out (a deletion request, no gender), so
--           places differed. With "Members only" on, staff_distance_board now applies the riders' filter too.
--  sql13-5  A volunteer ID card assigned for a later day scanned as valid today. staff_id_badge_lookup: valid only from
--           the card's day; a new key not_yet = true says the card is for a later day (who.day has it).
--           staff_id_badge_assign: giving a card closes every other open card of that volunteer from today on, not
--           only one of the same day.
--  sql13-1  xp_kind_ratings counted Friday Ride, Triathlon Youth and KAUST transport ratings as the Saturday ride's.
--           Only the Saturday ride (or a community row with no kind) is 'saturday' now; the Friday Ride gets its own
--           row ('fri'). Same shape: one more element in the array.
--  mod8-3   The three-pending-orders limit of customer_merch_order was counted with no lock, so parallel sends passed
--           it. One lock per account is taken before the count.
--  sql13-4  customer_vl_ticket let a rider un-pay a staff-confirmed transfer on a finished booking by sending any
--           picture. A finished (done) booking that is paid is no longer changed (returns false, as for a cancelled
--           one). A finished booking still unpaid can send its receipt as before.
--  sql12-1  NOT changed here (owner decision): the medals stay on measured rides, as 20261127180000 documents.
--
-- Rebuilt whole (text copied from, then only the lines marked "bh22 db07" changed):
--   staff_market_listing_set(bigint,text,text)  20261121300100_marketplace_staff.sql
--   customer_distances(text,text)               20261127180000_distance_leaderboards.sql
--   xp_kind_ratings()                           20261201230000_saved_riders_kind_ratings.sql (+ 't100r' as the kind
--                                               loop of 20261210120000_t100_race.sql left it)
-- Patched in place (pg_get_functiondef + replace, each old text asserted to occur exactly once, skipped when this
-- file's mark is already in the function), so every earlier in-place change stays:
--   safety_mine(text,text), staff_distance_board(text,text,boolean), screen_feed(text,text),
--   staff_id_badge_lookup(text), staff_id_badge_assign(text,text,date),
--   customer_merch_order(text,text,jsonb,text,text,text,text), customer_vl_ticket(text,text,text,text,text)
-- New: _session_no_bike(text,text) (internal, no grants); columns market_listings.hidden_from, hidden_hold.
-- No rows are changed or deleted.
--
-- Rollback idea: re-run the function sections of the files named above (and of 20261121400000, 20261128170000,
-- 20261128120000 + the screen_feed patch of 20261214120000, 20261201210000, 20261201180000, 20261202120000 with its
-- later patches, 20261202160000); drop function public._session_no_bike(text,text); the two new columns may stay.

begin;
set local lock_timeout = '5s';

/* -- helpers of this file -------------------------------------------------------------------------------------- */
create or replace function pg_temp._bh22_once(d text, a text, b text) returns text
language plpgsql as $f$
declare n integer := (length(d) - length(replace(d, a, ''))) / length(a);
begin
  if n <> 1 then raise exception 'bh22_db07: expected one match, found %, of: %', n, left(a, 90); end if;
  return replace(d, a, b);
end $f$;

/* -- 1. sql12-7 / sql12-6: the store's listings ---------------------------------------------------------------- */
alter table public.market_listings
  add column if not exists hidden_from text,
  add column if not exists hidden_hold text;
do $con$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.market_listings'::regclass and conname = 'market_listings_hidden_from') then
    alter table public.market_listings add constraint market_listings_hidden_from
      check (hidden_from is null or hidden_from in ('live', 'held', 'reserved', 'sold', 'expired'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.market_listings'::regclass and conname = 'market_listings_hidden_hold') then
    alter table public.market_listings add constraint market_listings_hidden_hold
      check (hidden_hold is null or hidden_hold in ('words', 'reports', 'serial', 'staff'));
  end if;
end $con$;

create or replace function public.staff_market_listing_set(p_listing bigint, p_action text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l market_listings%rowtype; v_who text; v_note text := nullif(_ask_text(p_note), ''); v_to text;
        v_stopped boolean; v_cust text; v_hold text; v_n integer := 0;
begin
  if not _staff_mod('market', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('hide', 'restore', 'release', 'check', 'uncheck') then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  v_who := _ask_who();
  -- the seller's own lock before the row (see _mkt_account_lock): a restore or a release reads whether the seller
  -- is suspended, and must not pass a suspension being written at the same moment
  select m.customer_id into v_cust from market_listings m where m.id = p_listing;
  if not found then raise exception 'MKT_GONE'; end if;
  perform _mkt_account_lock(v_cust);
  select * into l from market_listings where id = p_listing for update;
  if not found then raise exception 'MKT_GONE'; end if;
  v_stopped := l.customer_id is not null and _mkt_sell_stopped(l.customer_id);
  if p_action = 'hide' then
    if l.status in ('draft', 'deleted', 'hidden') then raise exception 'MKT_STATE'; end if;
    if v_note is null or char_length(v_note) not between 3 and 300 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
    -- what it was before is kept, so a restore can put a hold or a reservation back (bh22 db07, sql12-7)
    update market_listings set status = 'hidden', hold_reason = null, hidden_reason = v_note, hidden_at = now(), hidden_by = v_who,
                               hidden_from = l.status, hidden_hold = l.hold_reason
     where id = l.id;
    perform _mkt_event('staff', v_who, 'listing', 'hide', l.id, l.shop_id, null, null, l.customer_id,
                       _mkt_snap(l) || jsonb_build_object('reason', v_note));
  elsif p_action = 'restore' then
    if l.status <> 'hidden' then raise exception 'MKT_STATE'; end if;
    -- a hold for words, a frame number or reports that was on the listing when it was hidden comes back with it and
    -- still needs its Release; a reserved listing comes back reserved. A 'staff' hold is the suspension's own: it
    -- returns only while the seller is still stopped (bh22 db07, sql12-7)
    v_hold := case when l.hidden_from = 'held' and l.hidden_hold in ('words', 'reports', 'serial') then l.hidden_hold end;
    v_to := case when l.sold_at is not null then 'sold'
                 when v_stopped or v_hold is not null then 'held'
                 when l.expires_at <= now() then 'expired'
                 when l.hidden_from = 'reserved' then 'reserved'
                 else 'live' end;
    update market_listings set status = v_to, hold_reason = case when v_to = 'held' then coalesce(v_hold, 'staff') end,
                               hidden_reason = null, hidden_at = null, hidden_by = null,
                               hidden_from = null, hidden_hold = null
     where id = l.id;
    perform _mkt_event('staff', v_who, 'listing', 'restore', l.id, l.shop_id, null, null, l.customer_id,
                       _mkt_snap(l) || jsonb_build_object('to', v_to, 'note', v_note));
  elsif p_action = 'release' then
    if l.status <> 'held' or v_stopped then raise exception 'MKT_STATE'; end if;
    v_to := case when l.expires_at <= now() then 'expired' else 'live' end;
    update market_listings set status = v_to, hold_reason = null where id = l.id;
    -- released after reports: staff looked and found it fine, so the reports that held it are closed with it; left
    -- open they kept the count at the limit and the next single report held the listing again (bh22 db07, sql12-6)
    if l.hold_reason = 'reports' then
      update market_reports r
         set status = 'dismissed', decided_by = v_who, decided_at = now(),
             decision_note = left(coalesce(v_note, 'Listing released'), 300)
       where r.target = 'listing' and r.listing_id = l.id and r.status = 'open';
      get diagnostics v_n = row_count;
    end if;
    perform _mkt_event('staff', v_who, 'listing', 'release', l.id, l.shop_id, null, null, l.customer_id,
                       _mkt_snap(l) || jsonb_build_object('to', v_to, 'held_for', l.hold_reason, 'note', v_note,
                                                          'reports_closed', v_n));
  elsif p_action = 'check' then
    if l.status in ('draft', 'deleted') then raise exception 'MKT_STATE'; end if;
    update market_listings set checked_at = now(), checked_by = v_who where id = l.id;
    perform _mkt_event('staff', v_who, 'listing', 'check', l.id, l.shop_id, null, null, l.customer_id,
                       _mkt_snap(l) || jsonb_build_object('note', v_note));
  else
    if l.checked_at is null then raise exception 'MKT_STATE'; end if;
    update market_listings set checked_at = null, checked_by = null where id = l.id;
    perform _mkt_event('staff', v_who, 'listing', 'uncheck', l.id, l.shop_id, null, null, l.customer_id,
                       _mkt_snap(l) || jsonb_build_object('note', v_note));
  end if;
  return jsonb_build_object('listing', (select _mkt_staff_listing(m) from market_listings m where m.id = l.id));
end $$;
revoke all on function public.staff_market_listing_set(bigint, text, text) from public, anon;
grant execute on function public.staff_market_listing_set(bigint, text, text) to authenticated;

/* -- 2. sql12-2: the rider's own distances, one pass ----------------------------------------------------------- */
create or replace function public.customer_distances(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare v_me text; v_bkm numeric; v_bd date; v_life numeric; v_year numeric; v_pub boolean; v_medal int;
  v_y date := date_trunc('year', _ksa_today())::date;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'token'); end if;
  v_me := coalesce((select merged_into from customers where id = p_id), p_id);
  -- one pass over _lr_rides() for the best ride and both sums: it cannot be inlined, so each call works out every
  -- rider's finished rides, and this page made it do so twice (bh22 db07, sql12-2)
  select (array_agg(rr.km order by rr.km desc, rr.d asc) filter (where rr.kind = 'ride'))[1],
         (array_agg(rr.d order by rr.km desc, rr.d asc) filter (where rr.kind = 'ride'))[1],
         round(sum(rr.km), 1),
         round(sum(rr.km) filter (where rr.d >= v_y and rr.d <= _ksa_today() and (rr.kind = 'ride' or rr.d0 >= v_y)), 1)
    into v_bkm, v_bd, v_life, v_year
    from _lr_rides() rr where rr.cid = v_me;
  select board_public into v_pub from customers where id = v_me;
  select case cb.badge_id when 'bd_lr_gold' then 1 when 'bd_lr_silver' then 2 else 3 end into v_medal
    from customer_badges cb where cb.customer_id = v_me and cb.badge_id in ('bd_lr_gold', 'bd_lr_silver', 'bd_lr_bronze') limit 1;
  return jsonb_build_object('ok', true, 'best', v_bkm, 'at', v_bd, 'lifetime', coalesce(v_life, 0),
    'year', coalesce(v_year, 0), 'public', coalesce(v_pub, false), 'member', _member_active(v_me), 'medal', v_medal,
    'claims', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'kind', r.kind, 'km', r.km, 'd', r.ride_date, 'from', r.date_from,
               'status', r.status, 'source', r.source, 'reply', r.reply, 'at', r.created_at) order by r.created_at desc)
        from ride_distances r join customers c on c.id = r.customer_id
       where (c.id = v_me or c.merged_into = v_me)
         and (r.status = 'pending' or r.source = 'staff' or r.decided_at > now() - interval '90 days')), '[]'::jsonb));
end $function$;
revoke all on function public.customer_distances(text, text) from public;
grant execute on function public.customer_distances(text, text) to anon, authenticated;

/* -- 3. sql13-1: each kind's rating is its own ----------------------------------------------------------------- */
-- review 2026-12-24: 20261225110000_bh24_db2 replaces xp_kind_ratings() by xp_kind_ratings(integer). Run after it, this
-- file would bring the no-argument one back beside it, and a call with no argument would then fit both.
do $ord$
begin
  if to_regprocedure('public.xp_kind_ratings(integer)') is not null then
    raise exception 'bh22_db07: xp_kind_ratings(integer) is here already (20261225110000_bh24_db2 was applied first); this file must run before it';
  end if;
end $ord$;
create or replace function public.xp_kind_ratings()
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  with kinds(kind) as (
    select unnest(array['jcc', 'saturday', 'wed', 'petromin', 'swim', 'workshop', 'snd96', 'event', 'runher', 'vlap', 'arena',
                        'defe5k', 'rm10k', 'blood', 'yoga', 'farm', 'ktri', 't100r', 'paint', 'testride', 'fri'])  /* rm10k: 20261224200000_riyadh_buildup_race added it to the live function; kept here (review 2026-12-24) */
  ), r as (
    select case when s.ride_kind = 'snd96' then 'snd96'
                when coalesce(s.event_kind, '') <> 'community' then 'jcc'
                when s.ride_kind in ('wed', 'petromin', 'swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'rm10k', 'blood',
                                     'yoga', 'farm', 'ktri', 't100r', 'paint', 'testride') then s.ride_kind
                -- only the Saturday ride (and the old community rows with no kind) is the Saturday ride: any other
                -- kind keeps its own name, so the Friday Ride, the Triathlon Youth Session, the KAUST transport or a
                -- kind added later never count as Saturday's rating (bh22 db07, sql13-1)
                when coalesce(s.ride_kind, 'saturday') = 'saturday' then 'saturday'
                else s.ride_kind end as kind,
           e.rating_exp::numeric / 2 as stars
      from queue_entries e
      join sessions s on s.id = e.session_id
     where e.status = 'done'
       and e.rating_exp between 1 and 10
       and e.session_date >= to_char((now() at time zone 'Asia/Riyadh')::date - 730, 'YYYY-MM-DD')
  ), a as (
    select r.kind, count(*) as n, round(avg(r.stars), 1) as avg from r group by r.kind
  )
  select jsonb_agg(jsonb_build_object(
           'kind', k.kind,
           'avg', case when coalesce(a.n, 0) >= 20 then a.avg::numeric(2, 1) end,
           'enough', coalesce(a.n, 0) >= 20) order by k.kind)
    from kinds k left join a on a.kind = k.kind
$function$;
revoke all on function public.xp_kind_ratings() from public;
grant execute on function public.xp_kind_ratings() to anon, authenticated;

/* -- 4. disp0-1: does this session hand out no bikes? (the app's KIND_TRAITS bike:false, read as _rideKind reads) -- */
create or replace function public._session_no_bike(p_event_kind text, p_ride_kind text)
returns boolean
language sql immutable set search_path to 'public'
as $$
  select coalesce(p_event_kind, '') = 'community'
     and coalesce(p_ride_kind, '') in ('fri', 'swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'rm10k', 'blood',
                                       'yoga', 'farm', 'ktri', 't100r', 'paint', 'ktbus');
$$;
revoke all on function public._session_no_bike(text, text) from public, anon, authenticated;

/* -- 5. the in-place patches ------------------------------------------------------------------------------------ */
do $patch$
declare d text; f regprocedure;
begin
  -- sql17-2: the reports of the accounts merged into this one are the rider's too
  f := 'public.safety_mine(text,text)'::regprocedure;
  d := pg_get_functiondef(f);
  if position('(bh22 db07, sql17-2)' in d) = 0 then
    d := pg_temp._bh22_once(d,
      $a$       where f.customer_id = p_id), '[]'::jsonb),$a$,
      $b$       where (f.customer_id = p_id   -- and those of the accounts merged into it (bh22 db07, sql17-2)
              or f.customer_id in (select m.id from customers m where m.merged_into = p_id))), '[]'::jsonb),$b$);
    execute d;
  end if;

  -- mod1-13: with Members only on, the same accounts as the riders' boards (_lr_board)
  f := 'public.staff_distance_board(text,text,boolean)'::regprocedure;
  d := pg_get_functiondef(f);
  if position('(bh22 db07, mod1-13)' in d) = 0 then
    d := pg_temp._bh22_once(d,
      $a$         and (not coalesce(p_members, true) or _member_active(a.cid)))$a$,
      $b$         -- Members only is the riders' board: no deletion request, a gender on file (bh22 db07, mod1-13)
         and (not coalesce(p_members, true)
              or (_member_active(a.cid) and c.deletion_requested_at is null and c.gender in ('male', 'female'))))$b$);
    execute d;
  end if;

  -- disp0-3 + disp0-1: the TV that follows today
  f := 'public.screen_feed(text,text)'::regprocedure;
  d := pg_get_functiondef(f);
  if position('(bh22 db07, disp0-3)' in d) = 0 then
    d := pg_temp._bh22_once(d,
      $a$     where s.session_date = v_today and s.cancelled_at is null and s.draft is not true$a$,
      $b$     -- today's, and yesterday's while its own time window is still open (a ride that runs past midnight), with
     -- the 30 minutes a checked-in row stays (bh22 db07, disp0-3); never a session that hands out no bikes (disp0-1)
     where (s.session_date = v_today
            or case when s.session_date = to_char((now() at time zone 'Asia/Riyadh') - interval '1 day', 'YYYY-MM-DD')
                    then (select w.ends_at from _session_window(s) w) > now() - interval '30 minutes'
                    else false end)
       and not _session_no_bike(s.event_kind, s.ride_kind)
       and s.cancelled_at is null and s.draft is not true$b$);
    d := pg_temp._bh22_once(d,
      $a$             and coalesce(q.type_preference, 'Any') not in ('Own', 'None')$a$,
      $b$             and coalesce(q.type_preference, 'Any') not in ('Own', 'None')
             -- as the staff Collection list (_coWaits): only a ride that hands out bikes (bh22 db07, disp0-1)
             and not exists (select 1 from sessions nb where nb.id = q.session_id
                                and _session_no_bike(nb.event_kind, nb.ride_kind))$b$);
    execute d;
  end if;

  -- sql13-5: a card for a later day is not valid yet
  f := 'public.staff_id_badge_lookup(text)'::regprocedure;
  d := pg_get_functiondef(f);
  if position('(bh22 db07, sql13-5)' in d) = 0 then
    d := pg_temp._bh22_once(d,
      $a$             coalesce(v.status = 'active' and (v.expires_on is null or v.expires_on >= v_today), false)$a$,
      $b$             -- and the card is theirs from its day on, not before (bh22 db07, sql13-5)
             coalesce(v.status = 'active' and (v.expires_on is null or v.expires_on >= v_today), false)
               and v_h.day <= v_today$b$);
    d := pg_temp._bh22_once(d,
      $a$    'assigned', v_assigned, 'last', v_last,$a$,
      $b$    'assigned', v_assigned, 'not_yet', coalesce(v_h.day > v_today, false), 'last', v_last,$b$);
    execute d;
  end if;

  -- sql13-5: one card a person, whatever the day
  f := 'public.staff_id_badge_assign(text,text,date)'::regprocedure;
  d := pg_get_functiondef(f);
  if position('(bh22 db07, sql13-5)' in d) = 0 then
    d := pg_temp._bh22_once(d,
      $a$     and (h.code = v_b.code or (h.customer_id = p_customer and h.day = v_day));$a$,
      $b$     -- every other open card of this volunteer from today on, not only one of the same day (bh22 db07, sql13-5)
     and (h.code = v_b.code
          or (h.customer_id = p_customer and h.day >= (now() at time zone 'Asia/Riyadh')::date));$b$);
    execute d;
  end if;

  -- mod8-3: one order at a time per account, so the count below is of committed orders
  f := 'public.customer_merch_order(text,text,jsonb,text,text,text,text)'::regprocedure;
  d := pg_get_functiondef(f);
  if position('(bh22 db07, mod8-3)' in d) = 0 then
    d := pg_temp._bh22_once(d,
      $a$  select * into v_set from merch_settings where id = 1;$a$,
      $b$  -- one send at a time per account: parallel sends each counted fewer than 3 waiting orders and all went on to
  -- take stock; the lock is held to the end of the transaction (bh22 db07, mod8-3)
  perform pg_advisory_xact_lock(hashtext('merch_order:' || p_id));
  select * into v_set from merch_settings where id = 1;$b$);
    execute d;
  end if;

  -- sql13-4: a finished booking that is paid keeps its payment as staff left it
  f := 'public.customer_vl_ticket(text,text,text,text,text)'::regprocedure;
  d := pg_get_functiondef(f);
  if position('(bh22 db07, sql13-4)' in d) = 0 then
    d := pg_temp._bh22_once(d,
      $a$     and coalesce(x.status, '') not in ('cancelled', 'removed', 'noshow')$a$,
      $b$     and coalesce(x.status, '') not in ('cancelled', 'removed', 'noshow')
     -- finished and paid: no new answer or picture, which would un-pay a transfer staff confirmed (bh22 db07, sql13-4)
     and not (coalesce(x.status, '') = 'done' and coalesce(x.paid, false))$b$);
    execute d;
  end if;
end $patch$;

/* -- checks ----------------------------------------------------------------------------------------------------- */
do $chk$
declare f text; m text[];
begin
  foreach f in array array['public.staff_market_listing_set(bigint,text,text)', 'public.customer_distances(text,text)',
      'public.xp_kind_ratings()', 'public.safety_mine(text,text)', 'public.staff_distance_board(text,text,boolean)',
      'public.screen_feed(text,text)', 'public.staff_id_badge_lookup(text)', 'public.staff_id_badge_assign(text,text,date)',
      'public.customer_merch_order(text,text,jsonb,text,text,text,text)',
      'public.customer_vl_ticket(text,text,text,text,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('public', f::regprocedure, 'execute') then raise exception '% is open to PUBLIC', f; end if;
  end loop;
  foreach m slice 1 in array array[
      array['public.staff_market_listing_set(bigint,text,text)', '(bh22 db07, sql12-6)'],
      array['public.staff_market_listing_set(bigint,text,text)', '(bh22 db07, sql12-7)'],
      array['public.customer_distances(text,text)', '(bh22 db07, sql12-2)'],
      array['public.xp_kind_ratings()', '(bh22 db07, sql13-1)'],
      array['public.safety_mine(text,text)', '(bh22 db07, sql17-2)'],
      array['public.staff_distance_board(text,text,boolean)', '(bh22 db07, mod1-13)'],
      array['public.screen_feed(text,text)', '(bh22 db07, disp0-3)'],
      array['public.screen_feed(text,text)', '(bh22 db07, disp0-1)'],
      array['public.screen_feed(text,text)', 's.required_tag_id is null'],
      array['public.staff_id_badge_lookup(text)', '(bh22 db07, sql13-5)'],
      array['public.staff_id_badge_assign(text,text,date)', '(bh22 db07, sql13-5)'],
      array['public.customer_merch_order(text,text,jsonb,text,text,text,text)', '(bh22 db07, mod8-3)'],
      array['public.customer_merch_order(text,text,jsonb,text,text,text,text)', '(20261210010000)'],
      array['public.customer_vl_ticket(text,text,text,text,text)', '(bh22 db07, sql13-4)']] loop
    if position(m[2] in (select p.prosrc from pg_proc p where p.oid = m[1]::regprocedure)) = 0 then
      raise exception '% does not carry %', m[1], m[2];
    end if;
  end loop;
  -- riders and the pages keep their calls; staff functions stay closed to anon; the helper is internal
  foreach f in array array['public.customer_distances(text,text)', 'public.xp_kind_ratings()', 'public.safety_mine(text,text)',
      'public.screen_feed(text,text)', 'public.customer_merch_order(text,text,jsonb,text,text,text,text)',
      'public.customer_vl_ticket(text,text,text,text,text)'] loop
    if not has_function_privilege('anon', f::regprocedure, 'execute') then raise exception '% lost its anon grant', f; end if;
  end loop;
  foreach f in array array['public.staff_market_listing_set(bigint,text,text)', 'public.staff_distance_board(text,text,boolean)',
      'public.staff_id_badge_lookup(text)', 'public.staff_id_badge_assign(text,text,date)',
      'public._session_no_bike(text,text)'] loop
    if has_function_privilege('anon', f::regprocedure, 'execute') then raise exception '% is open to anon', f; end if;
  end loop;
  if has_function_privilege('authenticated', 'public._session_no_bike(text,text)'::regprocedure, 'execute') then
    raise exception '_session_no_bike is open to authenticated';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261222210600', 'bh22_db07') on conflict do nothing;
commit;

-- check: select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and position('(bh22 db07' in prosrc) > 0) as marked_fns,  -- 10
--        (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'market_listings'
--           and column_name in ('hidden_from', 'hidden_hold')) as new_cols,                                                                  -- 2
--        public._session_no_bike('community', 'yoga') as yoga_no_bike, public._session_no_bike('community', 'saturday') as sat_no_bike,       -- t, f
--        (select version from supabase_migrations.schema_migrations where version = '20261222210600') as ledger;

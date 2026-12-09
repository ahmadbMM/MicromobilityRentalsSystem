-- ============================================================================
-- 20261209220000_bh9_db2: database fixes from the 2026-12-09 bug hunt (package db2). Applied to staging, then production.
--
-- dbgrants-1  The first-names-only desk (staff.pii_min) could read riders' full names in booking_incidents (rider_name
--             is the booking's full name): the restrictive pii_min_block select policy of 20261209120000 now covers it,
--             and the store tables that keep a buyer's phone or email (store_orders, store_stock_requests, store_quotes;
--             staging only, skipped where they are not there). The desk's own incident write must then insert without
--             asking the row back (client change in the notes).
-- sql13-4     _care_on_done asked a farm visit to "rate your ride": it now takes its key from _updates_key, the one list
--             of sessions that are not a ride (farm, ktri and every later kind), as the other pushes do.
-- sql09-1     _lk_booking_follow: a booking moved to an evening whose lockers are full for that time took its locker
--             reservation along anyway (overbooked, no door). Such a reservation is now cancelled with its money given
--             back ('booking moved: lockers full'), as one moved to a night with no lockers is; one moved to a later
--             evening that gets no door (the places left sit on different doors) goes the same way.
-- sql07-2     _photos_upload_ok: the upload limit for the public key was the whole bucket's, so one caller could spend
--             the day's 200 and block every rider. A network Cloudflare names (_client_ip) now has its own meter (30 in
--             ten minutes, 100 a day, _ip_gate) under a higher ceiling for the bucket (150 / 1,500); a request with no
--             known network keeps the old bucket-wide 30 / 200. Now volatile (the meter is written).
-- sql14-1     _vip_one_tier: a VIP/VVIP grant that starts later took the other tier off at once, leaving the account
--             with no tier until it started. The other tier is now held until the new one starts (its expires_at set
--             to the new start); one that would only start at or after that is removed.
-- sql01-1     customer_create_booking: the PLACE_GONE check (20261111050000) saw only rows the caller named an id for;
--             the main website sends none, so its seat-only bookings landed on the waitlist silently. The function
--             now makes the id before the insert and adds it to the checked list. Patched in place from the live text.
-- sql14-6     customer_survey_save: two first saves at once both inserted and the second hit the unique key. The
--             account's save now takes a transaction lock (survey + account) before it reads the response. Patched in place.
-- sql12-1     screen_pair_start: anyone could fill the 40 waiting pairing codes and keep every TV from pairing. One
--             network now asks for at most 10 codes in ten minutes (_ip_gate 'tvpair'); the cap is 200.
-- sql13-6     staff_care_cases: p_since (a date) was compared at UTC midnight (03:00 Saudi time); now the Saudi day.
-- sql13-2     staff_id_badge_edit / staff_id_badge_link renamed a staff account without the NAME_TAKEN check, the
--             op_name or the team list (PIN) entry move: both now call _staff_rename_acct (new, internal), which does
--             what staff_team_set_info (20261208235000) does on a rename.
-- sql06-1     staff_locker_reserve / staff_locker_walkup for a later evening saved a reservation with no door when no
--             one door was free for the whole time: now LOCKERS_FULL, as customer_locker_reserve (sql04-2).
-- sql05-5     staff_volunteer_shift_times saved a time out with no time in (read later as a no-show): now BAD_TIMES.
--             staff_volunteer_shift_times_many calls it, so the bulk editor names such a row in failed.
-- sql05-4     volunteer_team_clock 'in' after a lead check-out kept the first clock_in, counting the time away as worked:
--             the shift now goes on from now with the time already worked kept (clock_in = now - worked).
-- sql02-3     not changed: staff_reset_password already signs the account out everywhere through the trigger
--             staff_reset_signout (20261029150000, AFTER UPDATE OF must_change_pwd ... WHEN new.must_change_pwd is
--             true, which fires on every reset, also when the flag was already true) deleting auth.sessions.
--
-- Rebuilt from (newest full text):
--   _care_on_done, staff_care_cases          20261203160000_care.sql
--   _lk_booking_follow                       20261119000100_bh18_db1.sql
--   _photos_upload_ok                        20261111235100_bh11_live_b.sql (body rewritten)
--   _vip_one_tier                            20261206150000_vip_vvip_one_tier.sql
--   screen_pair_start                        20261121120000_collection_screens.sql
--   staff_id_badge_edit                      20261201210000_id_badges_edit.sql
--   staff_id_badge_link                      20261201234000_id_badges_link.sql
--   staff_locker_reserve, staff_locker_walkup 20261111002000_locker_auto_no_refund.sql
--   staff_volunteer_shift_times              20261107130000_volunteers_review.sql
--   volunteer_team_clock                     20261109120000_volunteer_rework.sql
--   customer_create_booking, customer_survey_save: patched in place (pg_get_functiondef + exact replace, skipped when
--   already patched).
--   New: _staff_rename_acct(uuid, text, text) (internal, no client may call it).
--
-- Rollback: re-run the CREATE OR REPLACE of each function from the file named above; for the two patched in place,
--   reverse the replace; drop policy pii_min_block on booking_incidents / store_orders / store_stock_requests /
--   store_quotes; drop function public._staff_rename_acct(uuid, text, text).
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

-- ── dbgrants-1: the first-names-only desk reads no full name in these tables either ─────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['booking_incidents', 'store_orders', 'store_stock_requests', 'store_quotes'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists pii_min_block on public.%I', t);
      execute format('create policy pii_min_block on public.%I as restrictive for select to authenticated '
                     'using (not (select public._staff_pii_min()))', t);
    end if;
  end loop;
end $$;

-- ── sql13-2: one rename of a staff account, for the ID badge tools (as staff_team_set_info renames) ────────────────
create or replace function public._staff_rename_acct(p_user uuid, p_old text, p_new text)
returns void
language plpgsql volatile security definer set search_path to 'public', 'auth'
as $$
begin
  if p_new is not null and p_new is distinct from p_old then
    -- another team list entry (and its PIN) has the name: the account keeps its own (as staff_my_settings, staff_team_set_info)
    if exists (select 1 from team_members t
                where lower(t.name) = lower(p_new) and lower(t.name) <> lower(coalesce(p_old, ''))) then
      raise exception 'NAME_TAKEN' using errcode = '23505';
    end if;
  end if;
  update staff set display_name = p_new where user_id = p_user;
  if p_new is not null then
    update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('op_name', p_new)
     where id = p_user;
    if p_old is not null and p_new is distinct from p_old and not exists (select 1 from team_members where name = p_new) then
      update team_members set name = p_new
       where name = coalesce((select t.name from team_members t where t.name = p_old),
                             (select t.name from team_members t where lower(t.name) = lower(p_old) order by t.name limit 1));
    end if;
  end if;
end $$;
revoke all on function public._staff_rename_acct(uuid, text, text) from public, anon, authenticated;

-- ── sql13-4: _care_on_done (from 20261203160000_care.sql) ────────────────────
create or replace function public._care_on_done()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare t record; k text;
begin
  begin
    if new.customer_id is null or new.rated_at is not null or new.rating_exp is not null or new.rating_bike is not null then return new; end if;
    -- a party rates once, on the account's first row: one row a booking night
    if exists (select 1 from push_outbox o where o.customer_id = new.customer_id and o.tag = 'care-rate-' || coalesce(new.session_id, new.id)) then return new; end if;
    -- the one list of sessions that are not a ride (_updates_key: farm and every later kind too), so a farm visit is
    -- never asked to "rate your ride" (bug hunt 2026-12-09, sql13-4; 20261209220000)
    k := _updates_key('carerate', new.session_id);
    select * into t from _push_text(new.customer_id, k, '{}');
    insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
    values (new.customer_id, 'care-rate-' || coalesce(new.session_id, new.id), left(coalesce(t.title, 'MicroMobility'), 120),
            left(coalesce(t.body, ''), 300), '/my-bookings?rate=' || new.id, 'rides', k, '{}')
    on conflict (customer_id, tag) do nothing;
  exception when others then
    raise warning 'care: rate ask for % not written: %', new.id, sqlerrm;
  end;
  return new;
end $function$;
revoke all on function public._care_on_done() from public, anon, authenticated;

-- ── sql13-6: staff_care_cases (from 20261203160000_care.sql) ────────────────────
create or replace function public.staff_care_cases(p_status text default null, p_since date default null)
 returns setof jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('care', false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return query
    select _care_row(c.id) from care_cases c
     where (p_status is null or c.status = p_status) and (p_since is null or c.created_at >= (p_since::timestamp at time zone 'Asia/Riyadh'))  -- a Saudi day (sql13-6)
     order by c.created_at desc, c.id desc
     limit 3000;
end $function$;
revoke all on function public.staff_care_cases(text, date) from public, anon;
grant execute on function public.staff_care_cases(text, date) to authenticated;

-- ── sql09-1: _lk_booking_follow (from 20261119000100_bh18_db1.sql) ────────────────────
create or replace function public._lk_booking_follow()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare nd date; fr record; k text; who text;
begin
  -- who gives a locker's money back when its booking goes (bug hunt 2026-11-11)
  who := case when (select is_staff()) then _lk_who()
              when coalesce(auth.role(), '') in ('anon', 'authenticated') then 'rider' else 'system' end;
  if tg_op = 'DELETE' then
    perform set_config('mm.lk_deleting', old.id, true);
    -- what the locker took outside the ride's bill comes back, as on a cancel (below)
    for fr in select r.id from locker_rentals r where r.booking_id = old.id and r.status = 'reserved' loop
      perform _lk_money_back(fr.id, who, 'booking deleted');
    end loop;
    update locker_rentals set status = 'cancelled', cancelled_at = now(), cancel_reason = 'booking deleted'
     where booking_id = old.id and status = 'reserved';
    perform set_config('mm.lk_deleting', '', true);
    return old;
  end if;
  if new.session_id is distinct from old.session_id then
    select case when s.session_date ~ '^\d{4}-\d{2}-\d{2}' then left(s.session_date, 10)::date end into nd
      from sessions s where s.id = new.session_id;
    if nd is not null then perform _lk_lock(nd); end if;
    -- A ride that offers no locker, or none for the locker's time (a community ride, a night with lockers
    -- off or called off, a Petromin night for a JCC time), takes none along: a reservation is cancelled with
    -- its money given back, as when the booking is cancelled, and a locker already handed over stays on the
    -- evening it was given (bug hunt 2026-11-11, sql01-5).
    k := _lk_kind(new.session_id);
    for fr in select r.id from locker_rentals r
               where r.booking_id = new.id and r.status = 'reserved' and not _lk_period_ok(k, r.period) loop
      perform _lk_money_back(fr.id, who, 'booking moved');
      update locker_rentals set status = 'cancelled', cancelled_at = now(), cancel_reason = 'booking moved: no locker there'
       where id = fr.id;
    end loop;
    -- A locker already handed over (in_use) stays on the evening and the door it was given, with the rider's things
    -- in it, until it is handed back: it moved to the new day, which showed tonight's door free, and could be turned
    -- back to a reservation with no door (bug hunt 2026-11-18, sql01-5). Only a reservation moves.
    -- A reservation moves only when the new evening has room for its time: one for a full time is cancelled with its
    -- money given back, as above, rather than overbooking that evening (bug hunt 2026-12-09, sql09-1; 20261209220000).
    for fr in select r.id, r.day, r.period from locker_rentals r
               where r.booking_id = new.id and r.status = 'reserved' and _lk_period_ok(k, r.period) order by r.created_at loop
      if nd is not null and fr.day is distinct from nd and not _lk_room(nd, fr.period, 1) then
        perform _lk_money_back(fr.id, who, 'booking moved');
        update locker_rentals set status = 'cancelled', cancelled_at = now(), cancel_reason = 'booking moved: lockers full'
         where id = fr.id;
      else
        update locker_rentals r set session_id = new.session_id, day = coalesce(nd, r.day) where r.id = fr.id;
      end if;
    end loop;
    -- the locker goes along only when nobody holds it there for an overlapping time
    update locker_rentals r set locker_id = null, status = 'reserved', assigned_at = null, assigned_by = null
     where r.booking_id = new.id and r.session_id = new.session_id and r.status = 'reserved' and r.locker_id is not null
       and exists (select 1 from locker_rentals x
                    where x.locker_id = r.locker_id and x.day = r.day and x.id <> r.id
                      and x.status in ('reserved', 'in_use') and _lk_slots(x.period) && _lk_slots(r.period));
    -- ...and one without a locker there is given a free one, so it stays reserved for the rider (the user, 2026-11-10)
    if nd is not null then
      for fr in select r.id, r.day, r.period from locker_rentals r
                 where r.booking_id = new.id and r.status = 'reserved' and r.locker_id is null order by r.created_at loop
        update locker_rentals set locker_id = _lk_free_unit(fr.day, fr.period, fr.id) where id = fr.id;
      end loop;
      -- a later evening where no one door is free for the whole time (the places left sit on different doors): the
      -- reservation cannot be held, so it goes with its money back, as customer_locker_reserve refuses it (sql04-2)
      -- (bug hunt 2026-12-09, sql09-1)
      if nd > (now() at time zone 'Asia/Riyadh')::date then
        for fr in select r.id from locker_rentals r
                   where r.booking_id = new.id and r.session_id = new.session_id and r.status = 'reserved' and r.locker_id is null loop
          perform _lk_money_back(fr.id, who, 'booking moved');
          update locker_rentals set status = 'cancelled', cancelled_at = now(), cancel_reason = 'booking moved: lockers full'
           where id = fr.id;
        end loop;
      end if;
    end if;
  end if;
  if new.status is distinct from old.status then
    if new.status in ('cancelled', 'removed') or (new.status = 'noshow' and not coalesce(new.paid, false)) then
      -- What the locker took outside the ride's bill (its wallet or card receipt, its till lines) comes back,
      -- as a cancel from the locker tools gives it back: cancelled with the booking, it stayed taken and
      -- the locker tools could no longer refund it (bug hunt 2026-11-11, sql01-2). A no-show keeps it.
      if new.status in ('cancelled', 'removed') then
        for fr in select r.id from locker_rentals r where r.booking_id = new.id and r.status = 'reserved' loop
          perform _lk_money_back(fr.id, who, 'booking ' || new.status);
        end loop;
      end if;
      update locker_rentals set status = 'cancelled', cancelled_at = now(), cancel_reason = 'booking ' || new.status
       where booking_id = new.id and status = 'reserved';
    elsif new.status = 'noshow' then
      update locker_rentals set status = 'returned', returned_at = now(), returned_by = 'no-show'
       where booking_id = new.id and status = 'reserved';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public._lk_booking_follow() from public, anon, authenticated;

-- ── sql06-1: staff_locker_reserve (from 20261111002000_locker_auto_no_refund.sql) ────────────────────
create or replace function public.staff_locker_reserve(p_booking_id text, p_period text, p_on_bill boolean)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare q queue_entries%rowtype; k text; d date; rid uuid; v_unit uuid;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not _staff_mod('lockers', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Lockers' edit right (bh9 sql10-3) (20261209210000)
  select * into q from queue_entries where id = p_booking_id for update;
  if q.id is null then raise exception 'BOOKING_NOT_FOUND' using errcode = 'P0002'; end if;
  if coalesce(q.status, '') not in ('waiting', 'waitlist', 'active') then raise exception 'LOCKER_NOT_OPEN: the booking is %', q.status using errcode = 'P0001'; end if;
  if p_on_bill and coalesce(q.paid, false) then raise exception 'BOOKING_PAID' using errcode = 'P0001'; end if;
  k := _lk_kind(q.session_id);
  if not _lk_period_ok(k, p_period) then raise exception 'LOCKER_NOT_OPEN: this session offers no such period' using errcode = 'P0001'; end if;
  select case when s.session_date ~ '^\d{4}-\d{2}-\d{2}' then left(s.session_date, 10)::date end into d
    from sessions s where s.id = q.session_id;
  if d is null then raise exception 'LOCKER_NOT_OPEN: the session has no date' using errcode = 'P0001'; end if;
  perform _lk_lock(d);
  if exists (select 1 from locker_rentals r where r.booking_id = q.id and r.status in ('reserved', 'in_use')) then
    raise exception 'LOCKER_HELD' using errcode = 'P0001';
  end if;
  if not _lk_room(d, p_period, 1) then raise exception 'LOCKERS_FULL' using errcode = 'P0001'; end if;
  -- a later evening (the rider is not at the desk): a free locker is held for them now (the user, 2026-11-10); with no
  -- one door free for the whole time the time is full, as for the rider's own reserve (bug hunt 2026-12-09, sql06-1)
  if d > (now() at time zone 'Asia/Riyadh')::date then
    v_unit := _lk_free_unit(d, p_period, null);
    if v_unit is null then raise exception 'LOCKERS_FULL' using errcode = 'P0001'; end if;
  end if;
  insert into locker_rentals (day, period, booking_id, session_id, customer_id, name, locker_id, price, on_bill, status, created_by)
  values (d, p_period, q.id, q.session_id, q.customer_id, left(q.name, 120), v_unit, _lk_price(p_period), coalesce(p_on_bill, false), 'reserved', _lk_who())
  returning id into rid;
  -- the booking's add-ons as the line now has them, for the desk to draw at once
  return jsonb_build_object('ok', true, 'id', rid, 'booking_id', q.id, 'addons', (select e.addons from queue_entries e where e.id = q.id),
                            'code', (select l.code from locker_rentals x join lockers l on l.id = x.locker_id where x.id = rid));
end $$;
revoke execute on function public.staff_locker_reserve(text, text, boolean) from public, anon;
grant execute on function public.staff_locker_reserve(text, text, boolean) to authenticated;

-- ── sql06-1: staff_locker_walkup (from 20261111002000_locker_auto_no_refund.sql) ────────────────────
create or replace function public.staff_locker_walkup(p_customer text, p_name text, p_period text, p_day date)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare d date := coalesce(p_day, (now() at time zone 'Asia/Riyadh')::date); nm text; rid uuid; v_unit uuid;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not _staff_mod('lockers', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Lockers' edit right (bh9 sql05-2) (20261209210000)
  if p_period not in ('early', 'late', 'both', 'pm') then raise exception 'LOCKER_NOT_OPEN: no such period' using errcode = 'P0001'; end if;
  nm := nullif(btrim(coalesce(p_name, '')), '');
  if p_customer is not null then
    select coalesce(nm, c.name) into nm from customers c where c.id = p_customer;
    if not found then raise exception 'NOT_FOUND: no such account' using errcode = 'P0002'; end if;
  end if;
  if nm is null then raise exception 'LOCKER_NO_NAME' using errcode = 'P0001'; end if;
  perform _lk_lock(d);
  if not _lk_room(d, p_period, 1) then raise exception 'LOCKERS_FULL' using errcode = 'P0001'; end if;
  -- a later evening (the renter is not at the desk): a free locker is held for them now (the user, 2026-11-10); with no
  -- one door free for the whole time the time is full (bug hunt 2026-12-09, sql06-1)
  if d > (now() at time zone 'Asia/Riyadh')::date then
    v_unit := _lk_free_unit(d, p_period, null);
    if v_unit is null then raise exception 'LOCKERS_FULL' using errcode = 'P0001'; end if;
  end if;
  insert into locker_rentals (day, period, customer_id, name, locker_id, price, on_bill, status, created_by)
  values (d, p_period, p_customer, left(nm, 120), v_unit, _lk_price(p_period), false, 'reserved', _lk_who())
  returning id into rid;
  return jsonb_build_object('ok', true, 'id', rid, 'price', _lk_price(p_period),
                            'code', (select l.code from locker_rentals x join lockers l on l.id = x.locker_id where x.id = rid));
end $$;
revoke execute on function public.staff_locker_walkup(text, text, text, date) from public, anon;
grant execute on function public.staff_locker_walkup(text, text, text, date) to authenticated;

-- db1's Lockers gate must survive the two rebuilds above (bh9 preflight)
do $lk$
begin
  if position('(20261209210000)' in pg_get_functiondef('public.staff_locker_reserve(text,text,boolean)'::regprocedure)) = 0
     or position('(20261209210000)' in pg_get_functiondef('public.staff_locker_walkup(text,text,text,date)'::regprocedure)) = 0 then
    raise exception 'bh9 db2: the Lockers gate of 20261209210000 is missing from staff_locker_reserve/walkup';
  end if;
end $lk$;

-- ── sql07-2: _photos_upload_ok (from 20261111235100_bh11_live_b.sql) ────────────────────
create or replace function public._photos_upload_ok()
 returns boolean
 language plpgsql
 volatile security definer
 set search_path to 'public'
as $function$
/* Staff as before. Anyone else (riders upload with the public key): a network Cloudflare names has its own meter,
   30 pictures in ten minutes and 100 a day, under a high ceiling for the whole bucket (150 in ten minutes, 1,500 a
   day), so one caller can no longer spend the whole bucket's day for every rider (bug hunt 2026-12-09, sql07-2;
   20261209220000). A request with no known network keeps the bucket-wide limits of bh11 dbgrants-1 (30 / 200).
   Volatile: the meter is written (login_throttle, through _ip_gate). A refused upload rolls its count back. */
declare v_ip text := _client_ip();
begin
  if coalesce((select is_staff()), false) then return true; end if;
  if v_ip <> '?' then
    if not _ip_gate('photo10', 30, interval '10 minutes') then return false; end if;
    if not _ip_gate('photoday', 100, interval '1 day') then return false; end if;
    return (select count(*) from storage.objects o
             where o.bucket_id = 'photos' and o.created_at > now() - interval '10 minutes') < 150
       and (select count(*) from storage.objects o
             where o.bucket_id = 'photos' and o.created_at > now() - interval '1 day') < 1500;
  end if;
  return (select count(*) from storage.objects o
           where o.bucket_id = 'photos' and o.created_at > now() - interval '10 minutes') < 30
     and (select count(*) from storage.objects o
           where o.bucket_id = 'photos' and o.created_at > now() - interval '1 day') < 200;
end $function$;
revoke all on function public._photos_upload_ok() from public, anon, authenticated;
grant execute on function public._photos_upload_ok() to anon, authenticated;  -- the upload policy asks it for every caller

-- ── sql14-1: _vip_one_tier (from 20261206150000_vip_vvip_one_tier.sql) ────────────────────
create or replace function public._vip_one_tier()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare _was text; v_now bigint := (extract(epoch from now()) * 1000)::bigint; v_rival text;
begin
  if new.tag_id not in ('tag_vip', 'tag_vvip') then return null; end if;
  if new.expires_at is not null and new.expires_at <= v_now then return null; end if;
  v_rival := case new.tag_id when 'tag_vip' then 'tag_vvip' else 'tag_vip' end;
  -- The row that arrived passed _vip_tag_guard already; its rival goes with the same approval.
  _was := coalesce(current_setting('mm.vip_ok', true), '');
  perform set_config('mm.vip_ok', '1', true);
  if new.starts_at is not null and new.starts_at > v_now then
    -- a tier that starts later: the other one is held until then, not taken off now, so the account is never left
    -- with no tier in between (bug hunt 2026-12-09, sql14-1; 20261209220000). One that would only start at or after
    -- the new tier's start is never held, so it goes.
    delete from customer_tags
     where customer_id = new.customer_id and tag_id = v_rival and coalesce(starts_at, 0) >= new.starts_at;
    update customer_tags set expires_at = new.starts_at
     where customer_id = new.customer_id and tag_id = v_rival and (expires_at is null or expires_at > new.starts_at);
  else
    delete from customer_tags
     where customer_id = new.customer_id
       and tag_id = v_rival;
  end if;
  perform set_config('mm.vip_ok', _was, true);
  return null;
end $$;
revoke execute on function public._vip_one_tier() from public, anon, authenticated;

-- ── sql12-1: screen_pair_start (from 20261121120000_collection_screens.sql) ────────────────────
create or replace function public.screen_pair_start()
returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'extensions'
as $$
declare v_token text; v_code text; v_try integer := 0;
begin
  -- one network asks for at most 10 codes in ten minutes, so nobody can fill the waiting codes and keep every new TV
  -- from pairing (bug hunt 2026-12-09, sql12-1; 20261209220000)
  if not _ip_gate('tvpair', 10, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  delete from collection_screens where paired_at is null and created_at < now() - interval '1 hour';
  if (select count(*) from collection_screens where paired_at is null) >= 200 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  loop
    v_code := lpad((floor(random() * 1000000))::integer::text, 6, '0');
    exit when not exists (select 1 from collection_screens where paired_at is null and pair_code = v_code);
    v_try := v_try + 1;
    if v_try > 20 then return jsonb_build_object('ok', false, 'error', 'busy'); end if;
  end loop;
  insert into collection_screens (token_hash, pair_code) values (encode(extensions.digest(v_token, 'sha256'), 'hex'), v_code);
  return jsonb_build_object('ok', true, 'token', v_token, 'code', v_code);
end;
$$;
revoke all on function public.screen_pair_start() from public;
grant execute on function public.screen_pair_start() to anon, authenticated;

-- ── sql13-2: staff_id_badge_edit (from 20261201210000_id_badges_edit.sql) ────────────────────
create or replace function public.staff_id_badge_edit(p_code text, p_patch jsonb)
returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'auth'
as $$
declare
  v_p jsonb := coalesce(p_patch, '{}'::jsonb);
  v_code text := nullif(lower(btrim(coalesce(p_code, ''))), '');
  v_b public.id_badges;
  v_user uuid;
  v_name text;
  v_was text;
  v_txt text;
  v_print boolean := false;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if jsonb_typeof(v_p) <> 'object' then raise exception 'BAD_PATCH' using errcode = 'P0001'; end if;
  if v_p ? 'name' then
    v_name := nullif(left(btrim(regexp_replace(coalesce(v_p ->> 'name', ''), '\s+', ' ', 'g')), 80), '');
  end if;

  if v_code is null then
    -- a new card: an account that has none, or a team member with no login
    if nullif(v_p ->> 'user_id', '') is not null then
      v_user := (v_p ->> 'user_id')::uuid;
      if not exists (select 1 from staff s where s.user_id = v_user and s.role is distinct from 'volunteer') then
        raise exception 'NO_SUCH_STAFF' using errcode = 'P0002';
      end if;
      if exists (select 1 from id_badges b where b.user_id = v_user) then
        raise exception 'HAS_BADGE' using errcode = 'P0001';
      end if;
      insert into id_badges (code, kind, user_id, issued_by)
      values (_id_badge_code(), 'staff', v_user, auth.uid()) returning * into v_b;
    else
      if v_name is null then raise exception 'NAME_REQUIRED' using errcode = 'P0001'; end if;
      insert into id_badges (code, kind, name, issued_by)
      values (_id_badge_code(), 'staff', v_name, auth.uid()) returning * into v_b;
    end if;
  else
    select * into v_b from id_badges b where b.code = v_code for update;
    if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  end if;

  if v_b.kind = 'staff' then
    if v_p ? 'name' then
      if v_name is null then raise exception 'NAME_REQUIRED' using errcode = 'P0001'; end if;
      if v_b.user_id is not null then
        -- the account's own name: Team, the log and the card all read this one
        select nullif(btrim(s.display_name), '') into v_was from staff s where s.user_id = v_b.user_id;
        v_name := left(v_name, 40);  -- the length Settings allows an account's name
        if v_was is distinct from v_name then
          perform _staff_rename_acct(v_b.user_id, v_was, v_name);  -- NAME_TAKEN, op_name, the team entry (sql13-2)
          v_print := v_code is not null;
        end if;
      elsif v_b.name is distinct from v_name then
        v_print := v_code is not null;
        v_b.name := v_name;
      end if;
    end if;
    if v_p ? 'name_ar' then
      v_txt := nullif(left(btrim(regexp_replace(coalesce(v_p ->> 'name_ar', ''), '\s+', ' ', 'g')), 80), '');
      if v_b.name_ar is distinct from v_txt then v_print := v_code is not null; end if;
      v_b.name_ar := v_txt;
    end if;
    if v_p ? 'title' then v_b.title := nullif(left(btrim(coalesce(v_p ->> 'title', '')), 60), ''); end if;
    if v_p ? 'phone' then v_b.phone := nullif(left(btrim(coalesce(v_p ->> 'phone', '')), 20), ''); end if;
    if v_p ? 'photo' then v_b.photo := nullif(btrim(coalesce(v_p ->> 'photo', '')), ''); end if;
  end if;
  if v_p ? 'colour' then
    v_txt := nullif(lower(btrim(coalesce(v_p ->> 'colour', ''))), '');
    if v_txt is not null and v_txt not in ('dark', 'green') then raise exception 'BAD_COLOUR' using errcode = 'P0001'; end if;
    if v_b.colour is distinct from v_txt then v_print := v_code is not null; end if;
    v_b.colour := v_txt;
  end if;
  if v_print then v_b.reprint_at := now(); end if;
  if v_p ? 'reprint' and coalesce((v_p ->> 'reprint')::boolean, true) = false then v_b.reprint_at := null; end if;

  update id_badges b
     set name = v_b.name, name_ar = v_b.name_ar, title = v_b.title, phone = v_b.phone, photo = v_b.photo,
         colour = v_b.colour, reprint_at = v_b.reprint_at, edited_at = now(), edited_by = auth.uid()
   where b.code = v_b.code;
  return jsonb_build_object('code', v_b.code, 'kind', v_b.kind, 'badge_no', v_b.badge_no, 'reprint_at', v_b.reprint_at);
end $$;
revoke execute on function public.staff_id_badge_edit(text, jsonb) from public, anon;
grant execute on function public.staff_id_badge_edit(text, jsonb) to authenticated;

-- ── sql13-2: staff_id_badge_link (from 20261201234000_id_badges_link.sql) ────────────────────
create or replace function public.staff_id_badge_link(p_code text, p_user uuid, p_keep text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'auth'
as $$
declare
  v_b public.id_badges;
  v_acct text;
  v_card text;
  v_print boolean := false;
  v_gone integer := 0;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  select * into v_b from id_badges b
   where b.code = lower(btrim(coalesce(p_code, ''))) and b.kind = 'staff' for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;

  if p_user is null then
    -- untie: the card keeps the name it showed
    if v_b.user_id is null then return jsonb_build_object('code', v_b.code, 'linked', false); end if;
    select coalesce(nullif(btrim(s.display_name), ''), u.email::text) into v_card
      from staff s left join auth.users u on u.id = s.user_id where s.user_id = v_b.user_id;
    update id_badges b
       set user_id = null, name = left(coalesce(nullif(btrim(v_card), ''), 'Staff'), 80),
           edited_at = now(), edited_by = auth.uid()
     where b.code = v_b.code;
    return jsonb_build_object('code', v_b.code, 'linked', false);
  end if;

  if v_b.user_id = p_user then return jsonb_build_object('code', v_b.code, 'linked', true, 'removed', 0); end if;
  if v_b.user_id is not null then raise exception 'ALREADY_LINKED' using errcode = 'P0001'; end if;
  if not exists (select 1 from staff s where s.user_id = p_user and s.role is distinct from 'volunteer') then
    raise exception 'NO_SUCH_STAFF' using errcode = 'P0002';
  end if;

  -- the card the account got by itself goes: one card an account
  delete from id_badges o where o.user_id = p_user and o.code <> v_b.code;
  get diagnostics v_gone = row_count;

  select nullif(btrim(s.display_name), '') into v_acct from staff s where s.user_id = p_user;
  v_card := left(v_b.name, 40);  -- the length Settings allows an account's name
  if v_acct is null or coalesce(p_keep, 'card') <> 'account' then
    if v_acct is distinct from v_card then
      perform _staff_rename_acct(p_user, v_acct, v_card);  -- NAME_TAKEN, op_name, the team entry (sql13-2)
    end if;
  elsif v_acct is distinct from v_b.name then
    v_print := true;  -- the print says the typed name, the card now goes by the account's
  end if;

  update id_badges b
     set user_id = p_user, name = null,
         reprint_at = case when v_print then now() else b.reprint_at end,
         edited_at = now(), edited_by = auth.uid()
   where b.code = v_b.code;
  return jsonb_build_object('code', v_b.code, 'linked', true, 'removed', v_gone);
end $$;
revoke execute on function public.staff_id_badge_link(text, uuid, text) from public, anon;
grant execute on function public.staff_id_badge_link(text, uuid, text) to authenticated;

-- ── sql05-5: staff_volunteer_shift_times (from 20261107130000_volunteers_review.sql) ────────────────────
create or replace function public.staff_volunteer_shift_times(p_session text, p_customer text, p_in timestamptz, p_out timestamptz)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare sh volunteer_shifts%rowtype;
begin
  if not (select _staff_mod('volunteers', true)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_in is not null and p_out is not null and p_out <= p_in then raise exception 'BAD_TIMES' using errcode = '22023'; end if;
  -- a time out needs a time in: a shift with only an out reads as never come (staff_volunteer_end: no-show) (sql05-5)
  if p_in is null and p_out is not null then raise exception 'BAD_TIMES' using errcode = '22023'; end if;
  select * into sh from volunteer_shifts where session_id = p_session and customer_id = p_customer for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  update volunteer_shifts set clock_in = p_in, clock_out = p_out,
         clock_out_by = case when p_out is null then null when p_out is not distinct from sh.clock_out then sh.clock_out_by else 'staff' end,
         updated_at = now(), updated_by = _vol_op()
   where id = sh.id;
  if sh.clock_in is distinct from p_in or sh.clock_out is distinct from p_out then
    perform _vol_slog(p_customer, p_session,
      case when sh.clock_in is null and p_in is not null and p_out is null then 'staff_in'
           when sh.clock_out is null and p_out is not null and p_in is not distinct from sh.clock_in then 'staff_out'
           else 'staff_times' end);
  end if;
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.staff_volunteer_shift_times(text, text, timestamptz, timestamptz) from public, anon;
grant execute on function public.staff_volunteer_shift_times(text, text, timestamptz, timestamptz) to authenticated;

-- ── sql05-4: volunteer_team_clock (from 20261109120000_volunteer_rework.sql) ────────────────────
create or replace function public.volunteer_team_clock(p_id text, p_token text, p_session text, p_shift bigint, p_action text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare w volunteer_sessions%rowtype; sh volunteer_shifts%rowtype;
begin
  w := _vol_gate(p_id, p_token, p_session);
  if not exists (select 1 from volunteer_shifts where session_id = p_session and customer_id = p_id and lead) then
    raise exception 'VOL_NOT_LEAD' using errcode = '42501';
  end if;
  if p_action not in ('in', 'out', 'undo_in', 'undo_out') then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  select * into sh from volunteer_shifts where id = p_shift and session_id = p_session and status in ('accepted', 'done') for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if p_action = 'in' then
    if sh.clock_in is not null and sh.clock_out is null then return jsonb_build_object('ok', true, 'noop', true); end if;
    if sh.clock_out is not null and sh.clock_out_by = 'staff' then raise exception 'VOL_CHECKED_OUT' using errcode = 'P0001'; end if;
    -- back after the lead checked them out: the shift goes on from now with the time already worked kept, so the time
    -- away is not counted as worked (bug hunt 2026-12-09, sql05-4; 20261209220000). undo_out still takes back a mistaken out.
    update volunteer_shifts set clock_in = case when clock_in is null then now()
                                                when clock_out is not null then now() - greatest(clock_out - clock_in, interval '0')
                                                else clock_in end,
           clock_in_by = case when clock_in is null then 'lead' else clock_in_by end,
           clock_out = null, clock_out_by = null, updated_at = now(), updated_by = 'lead'
     where id = sh.id returning * into sh;
    perform _vol_log(p_id, p_session, 'lead_in', sh.id::text);
  elsif p_action = 'out' then
    if sh.clock_in is null or sh.clock_out is not null then return jsonb_build_object('ok', true, 'noop', true); end if;
    update volunteer_shifts set clock_out = greatest(now(), clock_in + interval '1 minute'), clock_out_by = 'lead', updated_at = now(), updated_by = 'lead'
     where id = sh.id returning * into sh;
    perform _vol_log(p_id, p_session, 'lead_out', sh.id::text);
  elsif p_action = 'undo_in' then
    if sh.clock_in_by is distinct from 'lead' or sh.clock_out is not null then raise exception 'VOL_NOT_YOURS' using errcode = '42501'; end if;
    update volunteer_shifts set clock_in = null, clock_in_by = null, updated_at = now(), updated_by = 'lead' where id = sh.id returning * into sh;
    perform _vol_log(p_id, p_session, 'lead_undo', sh.id::text);
  else
    if sh.clock_out_by is distinct from 'lead' then raise exception 'VOL_NOT_YOURS' using errcode = '42501'; end if;
    update volunteer_shifts set clock_out = null, clock_out_by = null, updated_at = now(), updated_by = 'lead' where id = sh.id returning * into sh;
    perform _vol_log(p_id, p_session, 'lead_undo', sh.id::text);
  end if;
  return jsonb_build_object('ok', true, 'shift', sh.id, 'clock_in', sh.clock_in, 'clock_out', sh.clock_out,
                            'clock_in_by', sh.clock_in_by, 'clock_out_by', sh.clock_out_by);
end $function$;
revoke all on function public.volunteer_team_clock(text, text, text, bigint, text) from public;
grant execute on function public.volunteer_team_clock(text, text, text, bigint, text) to anon, authenticated;

-- ── sql01-1: customer_create_booking, the id of every row it makes is checked for PLACE_GONE ────────────────────────
do $do$
declare v text;
begin
  select pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure) into v;
  if position('(bug hunt 2026-12-09, sql01-1)' in v) > 0 then return; end if;
  v := pg_temp._once(v,
    $a$    if _eid is not null then _ids := _ids || _eid; end if;$a$,
    $b$    -- a row the caller names no id for gets its id here, so the PLACE_GONE check below sees it too (the main
    -- website sends none) (bug hunt 2026-12-09, sql01-1)
    if _eid is null then _eid := encode(gen_random_bytes(12),'hex'); end if;
    _ids := _ids || _eid;$b$);
  v := pg_temp._once(v,
    $a$      coalesce(nullif(it->>'id',''), encode(gen_random_bytes(12),'hex')),$a$,
    $b$      _ids[_i + 1],                       -- this row's id: the caller's, or the one made above (20261209220000)$b$);
  execute v;
end $do$;

-- ── sql14-6: customer_survey_save, one save of an account's sheet at a time ──────────────────────────────────────────
do $do$
declare v text;
begin
  select pg_get_functiondef('public.customer_survey_save(text,text,bigint,jsonb,boolean,text,integer,text)'::regprocedure) into v;
  if position('(bug hunt 2026-12-09, sql14-6)' in v) > 0 then return; end if;
  v := pg_temp._once(v,
    $a$  -- a sheet an account merged into this one sent counts as this person's
  r := _survey_resp(s.id, p_id);$a$,
    $b$  -- one save of this account's sheet at a time: two first saves (an autosave and Submit) both found no row and
  -- both inserted, the second on the unique key (bug hunt 2026-12-09, sql14-6)
  perform pg_advisory_xact_lock(hashtext('survey:' || s.id::text || ':' || p_id));
  -- a sheet an account merged into this one sent counts as this person's
  r := _survey_resp(s.id, p_id);$b$);
  execute v;
end $do$;
revoke all on function public.customer_survey_save(text, text, bigint, jsonb, boolean, text, integer, text) from public;
grant execute on function public.customer_survey_save(text, text, bigint, jsonb, boolean, text, integer, text) to anon, authenticated;
revoke all on function public.customer_create_booking(text, text, jsonb) from public;
grant execute on function public.customer_create_booking(text, text, jsonb) to anon, authenticated;

do $chk$
declare f text;
begin
  foreach f in array array['public._staff_rename_acct(uuid,text,text)', 'public._care_on_done()', 'public.staff_care_cases(text,date)',
                           'public._lk_booking_follow()', 'public.staff_locker_reserve(text,text,boolean)',
                           'public.staff_locker_walkup(text,text,text,date)', 'public._photos_upload_ok()', 'public._vip_one_tier()',
                           'public.screen_pair_start()', 'public.staff_id_badge_edit(text,jsonb)', 'public.staff_id_badge_link(text,uuid,text)',
                           'public.staff_volunteer_shift_times(text,text,timestamptz,timestamptz)',
                           'public.volunteer_team_clock(text,text,text,bigint,text)', 'public.customer_create_booking(text,text,jsonb)',
                           'public.customer_survey_save(text,text,bigint,jsonb,boolean,text,integer,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if f in ('public._staff_rename_acct(uuid,text,text)', 'public._care_on_done()', 'public._lk_booking_follow()', 'public._vip_one_tier()')
       and (has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute')) then
      raise exception '% is open to a client', f;
    end if;
    if f like 'public.staff\_%' and has_function_privilege('anon', f, 'execute') then raise exception '% is open to anon', f; end if;
  end loop;
  foreach f in array array['public._photos_upload_ok()', 'public.screen_pair_start()', 'public.volunteer_team_clock(text,text,text,bigint,text)',
                           'public.customer_create_booking(text,text,jsonb)', 'public.customer_survey_save(text,text,bigint,jsonb,boolean,text,integer,text)'] loop
    if not has_function_privilege('anon', f, 'execute') then raise exception 'a page cannot reach %', f; end if;
  end loop;
  if position('(bug hunt 2026-12-09, sql01-1)' in pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure)) = 0
     or position('PLACE_GONE' in pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure)) = 0 then
    raise exception 'customer_create_booking was not patched, or lost PLACE_GONE';
  end if;
  if position('(bug hunt 2026-12-09, sql14-6)' in pg_get_functiondef('public.customer_survey_save(text,text,bigint,jsonb,boolean,text,integer,text)'::regprocedure)) = 0 then
    raise exception 'customer_survey_save was not patched';
  end if;
  if to_regclass('public.booking_incidents') is not null and not exists (
       select 1 from pg_policies where schemaname = 'public' and tablename = 'booking_incidents' and policyname = 'pii_min_block'
          and permissive = 'RESTRICTIVE') then
    raise exception 'booking_incidents has no pii_min_block';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'photos upload'
                   and with_check like '%_photos_upload_ok%') then
    raise exception 'the photos upload policy is missing its limit';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261209220000', 'bh9_db2') on conflict do nothing;

commit;

-- check: select p.proname, p.prosecdef, p.proconfig, p.provolatile from pg_proc p where p.pronamespace = 'public'::regnamespace
--          and p.proname in ('_staff_rename_acct', '_care_on_done', 'staff_care_cases', '_lk_booking_follow', 'staff_locker_reserve',
--                            'staff_locker_walkup', '_photos_upload_ok', '_vip_one_tier', 'screen_pair_start', 'staff_id_badge_edit',
--                            'staff_id_badge_link', 'staff_volunteer_shift_times', 'volunteer_team_clock', 'customer_create_booking',
--                            'customer_survey_save') order by 1;
--        select tablename from pg_policies where policyname = 'pii_min_block' and tablename in ('booking_incidents', 'store_orders', 'store_stock_requests', 'store_quotes');

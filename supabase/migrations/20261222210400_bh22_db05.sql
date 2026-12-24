-- ============================================================================
-- Full review 2026-12-22, package db05: database fixes (bh22_db05, 20261222210400)
-- Applies to staging and production. Idempotent (run twice: the second run changes nothing).
--
-- What and why, by finding:
--
-- mod13-7  customer_updates read the rider's messages and then marked them read with a second statement. A message
--          committed between the two was marked read without being in the rows sent, so it later showed with no "new"
--          dot (a time-limited waitlist offer could go unnoticed). The mark is now a data-modifying CTE of the read:
--          one statement, one snapshot. Same arguments, same answer.
--
-- sql08-2 / mod4-2  hub_feed (the Community tab's one read, every open and every two minutes) still ran four counts
--          over every finished Saturday booking ever ('numbers') and _hub_going() (every open community session
--          joined to its bookings, with a first-timer subquery per booking), although no page has read either since
--          the owner's rule of 2026-11-13 (no head counts or club totals for customers); the totals also sat in every
--          member's network answer and localStorage. Both keys stay in the answer as EMPTY objects ('numbers': {},
--          'going': {}), so a page that still looks for them finds nothing and does not fail; the queries are gone.
--          _hub_going() itself is left in place, unused and revoked from every client role as before (nothing is
--          dropped here). Checked: member-hub.js and app.src.html read neither key; the website does not call hub_feed.
--
-- sql09-7  _hub_tick (cron mm-hub-tick, every 15 minutes) awarded badges again, on every pass, to every member with a
--          finished ride in the last two days. The 15-minute passes now take only members with a booking written as
--          finished in the last hour, and do nothing when there is none; the two wide passes (00:00 nightly, Saturday
--          12:00) are unchanged. A member's accounts are read once per member. _hub_award is not changed.
--
-- sql09-4 / sql10-3  The staff-set waitlist cap (bike_slots._wl) was held on INSERT only. A rider's move onto a full
--          ride and a cancelled booking brought back (both UPDATEs in customer_booking_update) went past it. The
--          trigger zw_wl_cap_guard is now BEFORE INSERT OR UPDATE OF status, session_id, and _wl_cap_guard counts an
--          update only when the row newly lands on that ride's waitlist. Staff and promotions stay exempt, as before.
--          customer_booking_update is NOT rebuilt: the refusal reaches the app as the error WAITLIST_FULL (P0001,
--          detail WAITLIST_FULL), which its one door for a rider's own write (_ownEntryUpdate) already treats as a
--          refusal, and the booking stays where it was.
--
-- sql09-6  customer_set_birth_nat stored any nationality text, and an empty or null one erased the answer on file.
--          Now: empty or null keeps the value on file (as the birth date beside it keeps its old value when the new
--          one is bad); a new value over 60 characters or with markup characters (< > " `) is refused (false), as
--          every other nationality door refuses it. The value already on file is always accepted back unchanged
--          (the app and the website send it back when they ask only the birth date). Same arguments and answer.
--
-- sql09-5  my_bookings (the rider's own bookings) hid the staff columns one by one and missed two added since:
--          handed_by (the staff member's name on the collection area's Handed tap) and shirt_got_by (the staff
--          account id on the T-shirt mark). Both are now blanked, patched in place after the same anchor line the
--          earlier patches used. handed_at and shirt_got_at (the times) stay, as the other marks' times do.
--
-- sql09-2  petromin_guest_book: a guest editing their booking onto another night had the old night's booking
--          cancelled with a bare UPDATE, so the place it held was never passed on. Patched in place: a 'waiting' row's
--          place goes to that night's waitlist (_promote_next_waitlist), and a waitlisted row that held an open offer
--          has the offer closed and the place offered again (_wl_offer_fill), as customer_booking_update does.
--
-- sql09-1  staff_swap_bike asked only is_staff(). It now also asks Bookings' edit right or a Door account, and the
--          'checkin' access hours, exactly as staff_checkin does (STAFF_ONLY / OUT_OF_HOURS:checkin, 42501).
--
-- sql09-3  staff_locker_house asked only is_staff() (+ PIN, + manager over the limit). It now also asks Lockers' edit
--          right (FORBIDDEN, 42501), as reserve, walk-up, edit, assign, return, sweep and cancel do since
--          20261209210000. staff_locker_cancel already has the gate (20261209210000): nothing to do there.
--
-- sql10-4  staff_set_house asked only is_staff() (+ PIN, + manager over the limit). It now also asks Bookings' or
--          Sales' edit right (STAFF_ONLY, 42501), as staff_set_price does. staff_locker_edit and staff_locker_assign
--          already have Lockers' edit right (20261209210000): nothing to do there.
--
-- Rebuilt whole (header, attributes and grants as in the file each was copied from):
--   customer_updates(text,text,text)            20261114080300_updates_list.sql
--   customer_set_birth_nat(text,text,text,text) 20261119000200_bh18_db2.sql
--   _hub_tick()                                 20261119000100_bh18_db1.sql
--   _wl_cap_guard()                             20261119000700_bh18_r2b.sql  (+ trigger zw_wl_cap_guard re-created)
-- Patched in place from the live definition (pg_get_functiondef + replace, each anchor asserted to occur exactly once,
-- skipped when this file's mark (20261222210400) is already there), so every earlier in-place change stays:
--   hub_feed(text,text,text)                    last whole text 20261114081900_hub_going.sql
--   my_bookings(text,text)                      20261119000300 + 20261117120000 / 20261208237000 / 20261211210000
--   petromin_guest_book(text x8)                20261119000300_bh18_db3.sql
--   staff_swap_bike(text,text)                  20261119000400_bh18_db4.sql
--   staff_locker_house(uuid,boolean,text,text)  20261119000300_bh18_db3.sql
--   staff_set_house(text,boolean,text,text)     20261119000700_bh18_r2b.sql + 20261213250000_access_hours.sql
--
-- Client: nothing must change for this file. Optional tidy-ups, none needed for correctness:
--   * member-hub.js lines 507-508 and 772-773: the comments saying going / numbers "may still arrive" can now say they
--     arrive empty; AGENTS.md's note that a hub_feed rebuild must keep the 'going', _hub_going() line no longer holds.
--   * a rider's Move / bring-back refused by the cap arrives as error message WAITLIST_FULL from customer_booking_update;
--     the app can say errWaitlistFull there as it does for a new booking (it shows its general refusal today).
--
-- Rollback: re-run customer_updates from 20261114080300, customer_set_birth_nat from 20261119000200, _hub_tick from
--   20261119000100, _wl_cap_guard and its "before insert" trigger from 20261119000700; in the patched functions remove
--   the lines marked (20261222210400) and put back hub_feed's numbers block and 'going', _hub_going() from
--   20261114081900_hub_going.sql (pg_get_functiondef + replace).
-- Data: none changed. Nothing is dropped but the trigger zw_wl_cap_guard, re-created at once in the same transaction.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- review 2026-12-24: an earlier file run in the same SQL editor session may have left pg_temp._once in another
-- shape (64 older files make the three-argument one): two shapes make every three-argument call "not unique"
drop function if exists pg_temp._once(text, text, text);
drop function if exists pg_temp._once(text, text, text, integer);
create or replace function pg_temp._once(src text, a text, b text, n integer default 1) returns text
language plpgsql as $f$
declare c integer := (length(src) - length(replace(src, a, ''))) / greatest(length(a), 1);
begin
  if c <> n then raise exception 'bh22_db05: expected % of [%], found %', n, left(a, 90), c; end if;
  return replace(src, a, b);
end $f$;

-- ── 1. mod13-7 customer_updates: the read and the mark in one statement ─────────────────────────────────────────
create or replace function public.customer_updates(p_id text, p_token text, p_lang text default 'en')
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_accts text[]; v_seen timestamptz; v_rows jsonb;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  v_accts := _accts_of(p_id);
  select tab_at into v_seen from hub_tab_seen where customer_id = p_id;
  /* The read and the mark are ONE statement, so they share one snapshot (full review 2026-12-22, mod13-7)
     (20261222210400): as two statements, a message committed between them was marked read without being in the rows
     sent, and came up later with no "new" dot. The select still reads read_at as it was before the mark, and the
     mark touches only rows this snapshot sees (every unread row of the account, as before, also past the 200 shown). */
  with upd as (update push_outbox set read_at = now() where customer_id = any(v_accts) and read_at is null returning id)
  select coalesce(jsonb_agg(x.j order by x.created_at desc, x.id desc), '[]'::jsonb) into v_rows
    from (select o.created_at, o.id, jsonb_build_object(
                   'id', o.id,
                   'kind', case when o.tag like 'rem-%' then 'reminder'
                                when o.tag like 'chg-%' then 'change'
                                when o.tag like 'booking-%' or o.tag like 'offer-%' then 'waitlist'
                                when o.tag like 'hub-ch-%' then 'challenge'
                                when o.tag like 'hub-rc-%' then 'recap'
                                when o.tag like 'hub-note-%' then 'note'
                                else 'info' end,
                   'title', coalesce(nullif(w.title, ''), o.title),
                   'body', case when nullif(w.title, '') is not null then coalesce(w.body, '')
                                -- the older messages hold both languages, "English | Arabic"
                                when o.key is null and position(' | ' in o.body) > 0
                                  then case when p_lang = 'ar' then split_part(o.body, ' | ', 2) else split_part(o.body, ' | ', 1) end
                                else o.body end,
                   'at', o.created_at,
                   'url', o.url,
                   'unread', (o.read_at is null and not (o.cat = 'community' and v_seen is not null and o.created_at <= v_seen))) as j
            from push_outbox o
            left join lateral (select t.title, t.body from _updates_text(o.key, o.args, p_lang) t where o.key is not null) w on true
           where o.customer_id = any(v_accts) and o.created_at > now() - interval '90 days'
           order by o.created_at desc, o.id desc
           limit 200) x;
  return jsonb_build_object('ok', true, 'rows', v_rows);
end $$;
revoke all on function public.customer_updates(text, text, text) from public;
grant execute on function public.customer_updates(text, text, text) to anon, authenticated;

-- ── 2. sql08-2 / mod4-2 hub_feed: no head counts computed or sent ───────────────────────────────────────────────
do $hf$
declare d text;
begin
  d := pg_get_functiondef('public.hub_feed(text,text,text)'::regprocedure);
  if position('(20261222210400)' in d) > 0 then raise notice 'hub_feed already sends no counts'; return; end if;
  d := pg_temp._once(d,
$a$  -- club numbers, all riders, totals of 10 or more only
  select max(s.session_date) into v_last from queue_entries q join sessions s on s.id = q.session_id
   where q.status = 'done' and s.ride_kind = 'saturday' and s.session_date <= to_char(v_today, 'YYYY-MM-DD');
  if v_last is not null then
    select count(distinct q.customer_id), count(*) into v_lr, v_lp from queue_entries q join sessions s on s.id = q.session_id
     where q.status = 'done' and s.ride_kind = 'saturday' and s.session_date = v_last;
  end if;
  select count(*) into v_mn from queue_entries q join sessions s on s.id = q.session_id
   where q.status = 'done' and s.ride_kind = 'saturday' and s.session_date >= to_char(v_month, 'YYYY-MM-DD') and s.session_date <= to_char(v_end, 'YYYY-MM-DD');
  select count(*), min(s.session_date) into v_all, v_first from queue_entries q join sessions s on s.id = q.session_id
   where q.status = 'done' and s.ride_kind = 'saturday';
$a$,
$b$  /* The club's numbers and the going counts are no longer computed or sent: no head counts or club totals for
     customers (the owner, 2026-11-13), and no page has read them since (full review 2026-12-22, sql08-2 / mod4-2)
     (20261222210400). Both keys stay in the answer, empty. */
$b$);
  d := pg_temp._once(d,
$a$    'numbers', jsonb_build_object(
      'last', v_last, 'last_riders', case when v_lr >= 10 then v_lr end, 'last_rides', case when v_lp >= 10 then v_lp end,
      'month', case when v_mn >= 10 then v_mn end, 'all', case when v_all >= 10 then v_all end, 'since', v_first),
$a$,
$b$    'numbers', '{}'::jsonb,
$b$);
  d := pg_temp._once(d,
$a$    'going', _hub_going());$a$,
$b$    'going', '{}'::jsonb);$b$);
  execute d;
end $hf$;

-- ── 3. sql09-7 _hub_tick: the 15-minute passes award only where a ride has just finished ────────────────────────
create or replace function public._hub_tick()
returns integer
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_today date := _ksa_today(); v_month date := date_trunc('month', _ksa_today())::date;
  v_ksa timestamp := now() at time zone 'Asia/Riyadh'; v_wide boolean; v_n int := 0; m record; s record; v_got text[];
  x sessions%rowtype; v_end timestamptz; v_recent text[] := '{}'::text[];
begin
  for m in select distinct ct.customer_id as id
             from customer_tags ct join customers c on c.id = ct.customer_id
            where ct.tag_id = 'tag_saturday' and _ctag_active(ct.starts_at, ct.expires_at) and c.merged_into is null
              and not exists (select 1 from hub_levels h where h.customer_id = ct.customer_id and h.month = v_month) loop
    perform _hub_level_row(m.id, _accts_of(m.id), v_month);
    v_n := v_n + 1;
  end loop;

  v_wide := (extract(hour from v_ksa) = 0 and extract(minute from v_ksa) < 15)
         or (extract(isodow from v_ksa) = 6 and extract(hour from v_ksa) = 12 and extract(minute from v_ksa) < 15);
  /* The badge award (full review 2026-12-22, sql09-7) (20261222210400). The two wide passes (00:00 every night, Saturday
     12:00) still go over every member with a finished ride since the first of last month. The other 94 passes a day
     went over every member with a finished ride in the last two days and awarded them all again, although nothing had
     changed since the pass before: now they take only the members one of whose bookings was written as finished in the
     last hour (queue_entries.updated_at, stamped by its trigger on every write; four passes, so one missed pass loses
     nothing), and stop at once when there is none. The accounts of a member are read once (a.ids). A badge that
     depends on the whole club (a club goal reached by another rider's return) arrives on the member's next visit
     (hub_pulse and hub_feed award too) or on the next wide pass. */
  if not v_wide then
    select coalesce(array_agg(distinct q.customer_id), '{}'::text[]) into v_recent
      from queue_entries q join sessions s2 on s2.id = q.session_id
     where q.status = 'done' and q.customer_id is not null
       and q.updated_at >= now() - interval '1 hour'
       and s2.session_date >= to_char(v_today - 2, 'YYYY-MM-DD');
  end if;
  if v_wide or cardinality(v_recent) > 0 then
    for m in select distinct on (ct.customer_id) ct.customer_id as id, a.ids
               from customer_tags ct join customers c on c.id = ct.customer_id
               cross join lateral (select _accts_of(ct.customer_id) as ids) a
              where ct.tag_id = 'tag_saturday' and _ctag_active(ct.starts_at, ct.expires_at) and c.merged_into is null
                and case when v_wide
                         then exists (select 1 from queue_entries q join sessions s2 on s2.id = q.session_id
                                       where q.customer_id = any(a.ids) and q.status = 'done'
                                         and s2.session_date >= to_char((v_month - interval '1 month')::date, 'YYYY-MM-DD'))
                         else a.ids && v_recent end
              order by ct.customer_id loop
      v_got := _hub_award(m.id, m.ids);
    end loop;
  end if;

  -- The recap waits for the ride to be over: its window's end and two hours, as _sessions_tick closes a ride. 'closed'
  -- alone is also a ride closed for bookings (Full, no waitlist, or by hand) before or while it runs, and the recap was
  -- written, and frozen, from its first returns. Each pass in the three days writes the counts again when they changed
  -- (_hub_auto_post), so riders returned late still count (bug hunt 2026-11-18, sql01-1).
  for x in select * from sessions y
            where y.ride_kind = 'saturday' and y.status = 'closed' and y.cancelled_at is null
              and y.session_date >= to_char(v_today - 3, 'YYYY-MM-DD') and y.session_date <= to_char(v_today, 'YYYY-MM-DD') loop
    begin
      v_end := (select greatest(w.starts_at, w.ends_at) from _session_window(x) w);
    exception when others then
      v_end := null;
    end;
    if v_end is null then -- a time the window cannot read: the end of the ride's day
      begin
        v_end := (left(x.session_date, 10)::date + 1)::timestamp at time zone 'Asia/Riyadh';
      exception when others then
        v_end := null;
      end;
    end if;
    continue when v_end is null or v_end + interval '2 hours' > now();
    perform _hub_auto_post(x.id);
  end loop;
  return v_n;
end $$;
revoke all on function public._hub_tick() from public, anon, authenticated;

-- ── 4. sql09-4 / sql10-3 the waitlist cap, on a move and a bring-back too ───────────────────────────────────────
create or replace function public._wl_cap_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $fn$
/* The waitlist cap staff set on a session (bike_slots._wl = {m: 'count' | 'pct', v}), for a customer's booking that
   lands on the waitlist (bug hunt 2026-11-18, app03-2) (20261119000700). It runs after every trigger that may put it
   there (_capacity_guard, _out_bikes_guard, _type_full_guard), under the ride's 'cap:' lock as they count. The cap as
   the app's waitlistCap: floor(v) riders, or v% of the places (spots, else capacity), at least one. A full waitlist:
   WAITLIST_FULL. Never for staff, a promotion, or a session without a cap. */
declare v_raw text; v_base numeric; v_slots jsonb; v_w jsonb; v_v numeric; v_cap int; v_n int;
begin
  if coalesce(new.status, '') <> 'waitlist' then return new; end if;
  /* A booking already there that newly lands on this ride's waitlist is held to the cap too: a rider's move onto a
     full ride and a cancelled booking brought back (customer_booking_update) are UPDATEs, which the INSERT-only
     trigger never saw, so they went past the cap a new booking is refused at (full review 2026-12-22, sql09-4 /
     sql10-3) (20261222210400). Any other update of a row already waiting on this ride's waitlist is not counted. */
  if tg_op = 'UPDATE' and old.status is not distinct from 'waitlist' and old.session_id is not distinct from new.session_id then
    return new;
  end if;
  if coalesce(current_setting('mm.promoting', true), '') = '1' then return new; end if;
  if coalesce((select public.is_staff()), false) then return new; end if;
  select s.bike_slots, coalesce(nullif(s.spots, 0), s.capacity, 0) into v_raw, v_base from sessions s where s.id = new.session_id;
  if not found then return new; end if;
  begin v_slots := coalesce(nullif(btrim(v_raw), ''), '{}')::jsonb; exception when others then v_slots := '{}'::jsonb; end;
  if jsonb_typeof(v_slots) is distinct from 'object' or jsonb_typeof(v_slots -> '_wl') is distinct from 'object' then return new; end if;
  v_w := v_slots -> '_wl';
  begin v_v := (v_w ->> 'v')::numeric; exception when others then v_v := null; end;
  if v_v is null or v_v <= 0 then return new; end if;
  v_cap := case when v_w ->> 'm' = 'pct' then greatest(1, round(coalesce(v_base, 0) * v_v / 100))::int else floor(v_v)::int end;
  perform pg_advisory_xact_lock(hashtext('cap:' || new.session_id));
  select count(*) into v_n from queue_entries q
   where q.session_id = new.session_id and q.status = 'waitlist' and q.id is distinct from new.id;
  if v_n >= v_cap then
    raise exception 'WAITLIST_FULL' using errcode = 'P0001', detail = 'WAITLIST_FULL';
  end if;
  return new;
end $fn$;
revoke all on function public._wl_cap_guard() from public, anon, authenticated;
drop trigger if exists zw_wl_cap_guard on public.queue_entries;
create trigger zw_wl_cap_guard before insert or update of status, session_id on public.queue_entries
  for each row execute function public._wl_cap_guard();

-- ── 5. sql09-6 customer_set_birth_nat: the nationality checked as at every other door ───────────────────────────
create or replace function public.customer_set_birth_nat(p_id text, p_token text, p_birth_date text, p_nationality text)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare v_nat text := btrim(coalesce(p_nationality, '')); v_old text;
begin
  if not _cust_token_ok(p_id, p_token) then return false; end if;
  /* The nationality as every other door takes it (full review 2026-12-22, sql09-6) (20261222210400): none sent keeps
     the answer on file (it was erased); a new one over 60 characters or with markup characters is refused. The
     answer on file is always taken back as it is: the pages send it when they ask only the birth date. */
  select c.nationality into v_old from customers c where c.id = p_id;
  if v_nat <> '' and v_nat is distinct from btrim(coalesce(v_old, ''))
     and (length(v_nat) > 60 or v_nat ~ '[<>"`]') then
    return false;
  end if;
  update customers
     set birth_date  = case when nullif(p_birth_date, '') is null then null
                            -- a rider is 5 or older, as every other door takes a birth date (bug hunt 2026-11-18,
                            -- sql07-5) (20261119000200)
                            when _dob_ok(p_birth_date) then p_birth_date
                            else birth_date end,
         nationality = case when v_nat = '' or v_nat is not distinct from btrim(coalesce(v_old, '')) then nationality
                            else v_nat end
   where id = p_id;
  return found;
end $function$;
revoke execute on function public.customer_set_birth_nat(text, text, text, text) from public;
grant  execute on function public.customer_set_birth_nat(text, text, text, text) to anon, authenticated;

-- ── 6. sql09-5 my_bookings: who handed the bike and who marked the T-shirt stay with staff ──────────────────────
do $mb$
declare d text;
begin
  d := pg_get_functiondef('public.my_bookings(text,text)'::regprocedure);
  if position('(20261222210400)' in d) > 0 then raise notice 'my_bookings already hides handed_by and shirt_got_by'; return; end if;
  -- both columns must be there (20261121120000_collection_screens, 20261222120000_shirt_collected): a line naming a
  -- missing column would fail every rider's read of their bookings
  if (select count(*) from information_schema.columns c
       where c.table_schema = 'public' and c.table_name = 'queue_entries' and c.column_name in ('handed_by', 'shirt_got_by')) <> 2 then
    raise exception 'bh22_db05: queue_entries.handed_by / shirt_got_by are not both here; apply 20261121120000 and 20261222120000 first';
  end if;
  d := pg_temp._once(d,
$a$    r.checked_out_by := null;$a$,
$b$    r.checked_out_by := null;
    r.handed_by := null; r.shirt_got_by := null;   /* who handed the bike over and who marked the T-shirt: staff's (full review 2026-12-22, sql09-5) (20261222210400) */$b$);
  execute d;
end $mb$;

-- ── 7. sql09-2 petromin_guest_book: the old night's place is passed on ──────────────────────────────────────────
do $pg$
declare d text;
begin
  d := pg_get_functiondef('public.petromin_guest_book(text,text,text,text,text,text,text,text)'::regprocedure);
  if position('(20261222210400)' in d) > 0 then raise notice 'petromin_guest_book already passes the place on'; return; end if;
  d := pg_temp._once(d,
$a$  if v_from.id is not null and v_from.id <> v_row.id then
    update queue_entries set status = 'cancelled', cancelled_by = 'customer' where id = v_from.id;
  end if;$a$,
$b$  if v_from.id is not null and v_from.id <> v_row.id then
    /* The place the old booking held is passed on, as customer_booking_update does after a cancel or a move: a
       'waiting' row's place to that night's waitlist; a waitlisted row that held an open offer has the offer closed
       and the place offered again. The bare UPDATE left the place to the next new visitor, ahead of everyone
       waiting (full review 2026-12-22, sql09-2) (20261222210400). */
    declare v_was text; v_had_offer boolean;
    begin
      select q.status into v_was from queue_entries q where q.id = v_from.id for update;
      v_had_offer := coalesce(v_was = 'waitlist', false)
                     and exists (select 1 from waitlist_offers o where o.booking_id = v_from.id and o.status = 'open');
      update queue_entries set status = 'cancelled', cancelled_by = 'customer' where id = v_from.id;
      if v_was = 'waiting' then perform _promote_next_waitlist(v_from.session_id); end if;
      if v_had_offer then
        update waitlist_offers set status = 'closed' where booking_id = v_from.id and status = 'open';
        perform _wl_offer_fill(v_from.session_id);
      end if;
    end;
  end if;$b$);
  execute d;
end $pg$;

-- ── 8. sql09-1 / sql09-3 / sql10-4 the section's edit right, one line after the staff check ─────────────────────
do $gate$
declare f record; d text; old text; v_gate text;
begin
  for f in select * from (values
    ('public.staff_swap_bike(text,text)', 'FORBIDDEN',
     $g$  /* Bookings' edit right or a Door account, and the check-in's access hours, as staff_checkin asks (full review 2026-12-22, sql09-1) (20261222210400) */
  if not (_staff_mod('queue', true) or _staff_is_door() or _bikecrew_call()) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- _bikecrew_call(): a Bike crew account from inside bikecrew_give / bikecrew_undo only, as staff_return (20261224150000)
  if not _staff_act_ok('checkin') then raise exception 'OUT_OF_HOURS:checkin' using errcode = '42501'; end if;$g$),
    ('public.staff_locker_house(uuid,boolean,text,text)', 'FORBIDDEN',
     $g$  if not _staff_mod('lockers', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;   -- Lockers' edit right (full review 2026-12-22, sql09-3) (20261222210400)$g$),
    ('public.staff_set_house(text,boolean,text,text)', 'STAFF_ONLY',
     $g$  if not (_staff_mod('queue', true) or _staff_mod('cashier', true)) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- Bookings' or Sales' edit right, as staff_set_price (full review 2026-12-22, sql10-4) (20261222210400)$g$)
  ) v(fn, word, gate) loop
    d := pg_get_functiondef(f.fn::regprocedure);
    if position('(20261222210400)' in d) > 0 then raise notice '% already asks the section''s right', f.fn; continue; end if;
    old := format($o$  if not is_staff() then raise exception '%s' using errcode = '42501'; end if;$o$, f.word) || E'\n';
    v_gate := f.gate;
    -- review 2026-12-24: the Bike crew role (20261224150000) gives and swaps bikes through staff_swap_bike with no Bookings
    -- edit right; without this its bikecrew_give and bikecrew_undo would be refused. A database before that role
    -- has no _bikecrew_call(): the gate is written without it there.
    if to_regprocedure('public._bikecrew_call()') is null then
      v_gate := replace(v_gate, ' or _bikecrew_call()', '');
    end if;
    d := pg_temp._once(d, old, old || v_gate || E'\n');
    execute d;
  end loop;
end $gate$;

-- ── Checks ──────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['public.customer_updates(text,text,text)', 'public.hub_feed(text,text,text)', 'public._hub_tick()',
                           'public._wl_cap_guard()', 'public.customer_set_birth_nat(text,text,text,text)',
                           'public.my_bookings(text,text)',
                           'public.petromin_guest_book(text,text,text,text,text,text,text,text)',
                           'public.staff_swap_bike(text,text)', 'public.staff_locker_house(uuid,boolean,text,text)',
                           'public.staff_set_house(text,boolean,text,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(f) and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if position('(20261222210400)' in (select prosrc from pg_proc where oid = to_regprocedure(f))) = 0 then
      raise exception '% does not carry this file''s change', f;
    end if;
    if f in ('public._hub_tick()', 'public._wl_cap_guard()') then
      if has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
        raise exception '% is open to a client role', f;
      end if;
    elsif f like 'public.staff_%' then
      if not has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
        raise exception '% grants are wrong', f;
      end if;
    elsif not has_function_privilege('anon', f, 'execute') or not has_function_privilege('authenticated', f, 'execute') then
      raise exception '% is closed to riders', f;
    end if;
  end loop;
  if position('_hub_going()' in (select prosrc from pg_proc where oid = to_regprocedure('public.hub_feed(text,text,text)'))) > 0
     or position('v_all >= 10' in (select prosrc from pg_proc where oid = to_regprocedure('public.hub_feed(text,text,text)'))) > 0 then
    raise exception 'hub_feed still computes the head counts';
  end if;
  if not exists (select 1 from pg_trigger t
                  where t.tgname = 'zw_wl_cap_guard' and t.tgrelid = 'public.queue_entries'::regclass and not t.tgisinternal
                    and (t.tgtype & 2) <> 0 and (t.tgtype & 4) <> 0 and (t.tgtype & 16) <> 0   -- before, insert, update
                    and cardinality(t.tgattr::int2[]) = 2) then
    raise exception 'zw_wl_cap_guard is not BEFORE INSERT OR UPDATE OF status, session_id';
  end if;
end $chk$;

-- review 2026-12-24: the four-argument helper does not stay behind for the next file of this session
drop function if exists pg_temp._once(text, text, text, integer);

insert into supabase_migrations.schema_migrations (version, name) values ('20261222210400', 'bh22_db05') on conflict do nothing;
commit;

-- check: select p.proname, p.prosecdef, p.proconfig, position('(20261222210400)' in p.prosrc) > 0 as carries_change
-- check:   from pg_proc p join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
-- check:  where p.proname in ('customer_updates', 'hub_feed', '_hub_tick', '_wl_cap_guard', 'customer_set_birth_nat', 'my_bookings',
-- check:                      'petromin_guest_book', 'staff_swap_bike', 'staff_locker_house', 'staff_set_house') order by 1;
-- check: select pg_get_triggerdef(oid) from pg_trigger where tgname = 'zw_wl_cap_guard';
-- check: select (select position('_hub_going()' in prosrc) from pg_proc where oid = 'public.hub_feed(text,text,text)'::regprocedure) as feed_going_0;

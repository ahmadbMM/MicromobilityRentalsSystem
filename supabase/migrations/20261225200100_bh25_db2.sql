-- ============================================================================
-- 20261225200100_bh25_db2.sql   (applies to BOTH databases: staging, then production)
-- Full review 2026-12-25, package d2: the desk, bookings, lockers, Care, volunteer ID cards and boards.
--
-- What and why, per finding:
-- lens-live-now#1  Giving a volunteer a card for a later day marked the card they wear today as returned. Another card of
--            the same volunteer is closed again only when it is for the SAME day (one card a person a day). What sql13-5
--            asked for stays: a card for a later day does not scan as valid before its day (staff_id_badge_lookup, not
--            touched here).
-- lens-live-now#3  _lr_board2 was rebuilt by 20261222210800 from a text older than 20261210120000 and lost 't100r': a T100
--            race finish would count as a bike ride on the Rides boards. It is back after 'ktri'. (Every other function the
--            files 20261222210000 to 20261225110100 rebuilt whole was compared with the in-place patches that came before
--            it for 't100r', 'rm10k', 'testride', 'tyouth' and 'paint': none lost one.)
-- app53-1, app-11#1, app-12#1, app-12#2   New staff_unreturn(p_booking_id, p_op_id, p_unpay, p_reopen): the undo of a
--            return in one transaction. It locks the booking and its bikes, refuses (BIKE_UNAVAILABLE) when somebody else
--            has a bike, takes it back from 'available', 'check' or 'maintenance', opens the bike's own ride record again,
--            and takes away the open Workshop ticket a damaged return made. A bike is taken from 'check' only while this
--            booking was its last ride, and from 'maintenance' only when this return (damaged) is what put it there.
--            p_reopen (Re-open on a finished booking): a bike that is not free, or is in the workshop, is left where it is
--            and named in 'left'; the booking opens without it, as it did.
-- app18-3, app-04#4   New staff_desk_wl_reorder(p_ids): the staff Waitlist's order in one statement.
-- app19-5, app-04#4   New staff_wl_reorder(p_session, p_ids): a session's W numbers in one statement, under a lock, refused
--            (BAD_BOOKING_STATE) when the waitlist is no longer the rows the desk ordered.
-- app18-2, app-03#3   desk_waitlist: one waiting row per booking (unique index). A booking waiting twice (none on
--            production) keeps its oldest row; the later ones become 'removed'.
-- app33-2, app-07#2   staff_locker_edit: p_customer '-' takes the account off a desk locker. A ride's locker keeps its
--            rider (LOCKER_ON_BOOKING); one the wallet paid for keeps its account (WALLET_NO_ACCOUNT), or its refund would
--            have nowhere to go.
-- app56-6, app-11#3   New column queue_entries.removed_bike (text): the bike staff held for a waiting rider when the booking
--            was removed, so History's Restore can hold it again. The first-names-only desk's view gets it too.
-- app60-3    bike_service_bookings: a live window that overlaps another of the same bike is refused (SQLSTATE 23P01), by a
--            trigger, so rows that overlap already stay as they are.
-- app23-1    _care_on_rating: the second half of a Saturday rating (the restaurant) no longer sets a bike's check due again,
--            nor takes it off the floor again, after staff cleared it: the bike part runs for a new case, or when the bike's
--            score or the causes changed.
-- app10-2    staff_last_seen(p_since): with p_since only the accounts seen or signed in after it. Without it, as before.
-- app45-3    staff_sr3p_set_leads(..., p_expected): the group's leads as the desk last read them; STALE when they changed
--            since. Without it, as before.
-- app45-4    NOTHING NEW: staff_sr3p_set_aside checks the bike and answers 'skipped' since 20261222210800.
-- perf-staff-live-5   New staff_care_counts(p_since): how many cases are new, whether one is late, and a stamp that moves
--            when a case does, so the five-minute poll reads the cases again only when something changed.
-- app12-6    New column queue_entries.acct_holder: true on the account holder's own row of a Farm House night, set by a
--            trigger as the rider books (their first live row there). Rows booked before keep null: the app goes on by name.
-- app16-2    customer_set_tri_race and customer_tri_team: the bike follows the race a rider changes to on the ticket (no
--            bike off the bike leg; their own when the row had none), as the race step and staff's tool do.
-- app16-4    New staff_tri_save(...): staff's Race and team, under the lock and the checks of the rider's own call (one
--            race a team, three members at most, each leg once). A rental's height is in the desk's own range, 80 to 230.
-- Also       _pii_min_rpcs(): the first-names-only desk may call staff_unreturn, the two reorders and staff_tri_save (each
--            returns ids and codes, no name, phone or email), which it did before as plain writes.
--
-- How: in place from the live definition (pg_get_functiondef + replace; the old text must occur exactly once or the file
-- stops; a second run finds the new text and does nothing), so every earlier patch, attribute and grant is kept:
--   staff_id_badge_assign(text,text,date)        20261201180000 + 20261222210600
--   _lr_board2(text)                             20261222210800
--   staff_locker_edit(uuid,date,text x6)         20261119000700
--   _care_on_rating()                            20261203160000 + 20261225100000
--   customer_set_tri_race(text x4)               20261201170000 + 20261210120000
--   customer_tri_team(text x6)                   20261201170000 + 20261210150000
--   _pii_min_rpcs()                              20261209120000 + its later patches
--   staff_sr3p_set_leads: a new last argument; the new one is derived from the live text and the old one dropped
--                                                20261213210000
-- Rebuilt whole: staff_last_seen (20261028120200; no later file patches it), with the new last argument.
-- New: staff_unreturn, staff_desk_wl_reorder, staff_wl_reorder, staff_care_counts, staff_tri_save, _tri_bike_follow,
--   _farm_holder_mark, _bsv_no_overlap.
-- Rows changed: only a desk_waitlist row that is the second waiting one of the same booking.
--
-- Works with the app before it (nothing it calls changes) and the app after it works without this file.
--
-- Rollback: drop the new functions, triggers (queue_entries_farm_holder, bike_service_bookings_zz_overlap) and the index
--   desk_waitlist_one_waiting_per_booking; the two columns may stay. For each patched function swap the texts back (they
--   are both below); staff_last_seen from 20261028120200 and staff_sr3p_set_leads from 20261213210000 after dropping the
--   longer signature.
-- Idempotent.
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- An exact-text replacement in a function's live definition. Already there: nothing. Not exactly once: stop.
drop function if exists pg_temp._bh25_sub(regprocedure, text, text);
create function pg_temp._bh25_sub(p_fn regprocedure, p_old text, p_new text)
returns void language plpgsql as $h$
declare d text := pg_get_functiondef(p_fn); n int;
begin
  if position(p_new in d) > 0 then
    raise notice 'bh25_db2: % already has: %', p_fn, left(btrim(p_new), 60);
    return;
  end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then
    raise exception 'bh25_db2: % holds the old text % times, expected 1: %', p_fn, n, left(btrim(p_old), 90);
  end if;
  execute replace(d, p_old, p_new);
end $h$;

-- ── 1. Volunteer ID cards: another card of the same day only (lens-live-now#1) ─────────────────────────────────
select pg_temp._bh25_sub('public.staff_id_badge_assign(text,text,date)',
  $a$h.customer_id = p_customer and h.day >= (now() at time zone 'Asia/Riyadh')::date$a$,
  $b$h.customer_id = p_customer and h.day = v_day$b$);

-- ── 2. The Rides boards know the T100 race again (lens-live-now#3) ─────────────────────────────────────────────
select pg_temp._bh25_sub('public._lr_board2(text)',
  $a$'ktri', 'paint', 'farm', 'ktbus'$a$,
  $b$'ktri', 't100r', 'paint', 'farm', 'ktbus'$b$);

-- ── 3. New columns ─────────────────────────────────────────────────────────────────────────────────────────────
alter table public.queue_entries add column if not exists removed_bike text;
alter table public.queue_entries add column if not exists acct_holder boolean;
comment on column public.queue_entries.removed_bike is
  'The bike staff had held for this waiting rider when the booking was removed (same text as assigned_bike_id); History''s Restore holds it again (20261225200100).';
comment on column public.queue_entries.acct_holder is
  'True on the account holder''s own row of a Farm House night, set as the rider books it (20261225200100); null = not known.';

-- The first-names-only desk reads bookings through a view of the columns as they stood when it was built.
do $view$
begin
  if to_regprocedure('public._desk_views_build()') is null then return; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'desk_queue_entries'
                and column_name = 'removed_bike') then return; end if;
  begin
    perform public._desk_views_build();
  exception when others then
    raise notice 'bh25_db2: the first-names-only desk''s views were not built again (%): run select public._desk_views_build(); later', sqlerrm;
  end;
end $view$;

-- ── 4. The undo of a return, whole (app53-1, app-11#1, app-12#1, app-12#2) ─────────────────────────────────────
create or replace function public.staff_unreturn(p_booking_id text, p_op_id uuid default null,
                                                 p_unpay boolean default false, p_reopen boolean default false)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid(); v_claimed int; v_prior jsonb; v_res jsonb;
  q public.queue_entries%rowtype; k public.bikes%rowtype; l public.bike_assignments%rowtype;
  v_out timestamptz; v_want text[]; v_got text[] := '{}'; v_left text[] := '{}'; v_from jsonb := '{}'; v_rides jsonb := '[]';
  b text; v_mine boolean; v_why text; v_since timestamptz; v_n int := 0; v_link text;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  -- the call sent twice (an answer lost on the way) answers what the first one did, as staff_return
  if p_op_id is not null and v_uid is not null then
    insert into rpc_receipts (user_id, op_id, fn) values (v_uid, p_op_id, 'staff_unreturn')
      on conflict do nothing returning 1 into v_claimed;
    if v_claimed is null then
      select result into v_prior from rpc_receipts where user_id = v_uid and op_id = p_op_id;
      return coalesce(v_prior, jsonb_build_object('ok', true, 'noop', true)) || jsonb_build_object('replayed', true);
    end if;
  end if;

  select * into q from public.queue_entries where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND: no booking %', p_booking_id; end if;
  if q.status is distinct from 'done' then   -- opened again, removed or cancelled on another desk
    v_res := jsonb_build_object('ok', true, 'noop', true, 'status', q.status);
    if v_claimed is not null then update rpc_receipts set result = v_res where user_id = v_uid and op_id = p_op_id; end if;
    return v_res;
  end if;
  -- a paid booking made unpaid is money given back: not from a first-names-only account (_desk_money_ok)
  if coalesce(p_unpay, false) and coalesce(q.paid, false) and coalesce(q.price, 0) > 0 and _staff_pii_min() then
    raise exception 'PII_MIN_MONEY: refund' using errcode = 'P0001';
  end if;

  -- The bikes this return took back: the ones the booking names, and the rides closed with it.
  begin v_out := nullif(btrim(q.checked_out_at::text), '')::timestamptz; exception when others then v_out := null; end;
  v_want := array(select distinct x.b
                    from unnest(coalesce(_bike_ids(q.assigned_bike_id), '{}'::text[])
                                || array(select a.bike_id from public.bike_assignments a
                                          where a.booking_id = q.id and a.returned_at = v_out
                                            and coalesce(a.return_condition, '') in ('ok', 'needs_check', 'damaged', 'auto'))) x(b)
                   where nullif(btrim(x.b), '') is not null order by x.b);

  foreach b in array v_want loop
    select * into k from public.bikes where id = b for update;
    v_why := case when not found then 'gone' end;
    select * into l from public.bike_assignments a where a.bike_id = b order by a.assigned_at desc, a.returned_at desc nulls first limit 1;
    v_mine := found and l.booking_id = q.id and l.returned_at is not null;
    if v_why is null and (
         exists (select 1 from public.bike_assignments a where a.bike_id = b and a.returned_at is null)
         or exists (select 1 from public.queue_entries o where o.status = 'active' and o.id <> q.id
                       and (o.assigned_bike_id = b
                            or (left(ltrim(o.assigned_bike_id), 1) = '[' and position('"' || b || '"' in o.assigned_bike_id) > 0)))) then
      v_why := 'in-use';   -- somebody else has it
    end if;
    if v_why is null and not (
         k.status = 'available'
         or (k.status = 'check' and v_mine)
         or (k.status = 'maintenance' and v_mine and l.return_condition = 'damaged' and not coalesce(p_reopen, false))) then
      v_why := coalesce(k.status, 'gone');
    end if;
    if v_why is not null then
      if not coalesce(p_reopen, false) then
        raise exception 'BIKE_UNAVAILABLE: bike % is %', coalesce(k.bike_number::text, k.name, b), v_why;
      end if;
      v_left := v_left || b;
      continue;
    end if;

    -- bikes_check_hold refuses check -> in-use in one write: off check first
    if k.status = 'check' then update public.bikes set status = 'available' where id = b; end if;
    update public.bikes
       set status = 'in-use', retired_date = case when k.status = 'maintenance' then null else retired_date end
     where id = b;
    v_got := v_got || b;
    v_from := v_from || jsonb_build_object(b, k.status);
  end loop;

  v_link := case when cardinality(v_left) = 0 and q.assigned_bike_id is not null
                      and cardinality(_bike_ids(q.assigned_bike_id)) = cardinality(v_got) then q.assigned_bike_id
                 when cardinality(v_got) = 0 then null
                 when cardinality(v_got) = 1 then v_got[1]
                 else '["' || array_to_string(v_got, '","') || '"]' end;
  update public.queue_entries
     set status = 'active', assigned_bike_id = v_link, checked_out_at = null, checked_out_by = null,
         paid = case when coalesce(p_unpay, false) then false else paid end,
         pay_method = case when coalesce(p_unpay, false) then null else pay_method end
   where id = q.id;

  -- The ride records: the same ride goes on where this booking was the bike's last; else a new one starts.
  foreach b in array v_got loop
    select * into l from public.bike_assignments a where a.bike_id = b order by a.assigned_at desc, a.returned_at desc nulls first limit 1;
    if found and l.booking_id = q.id then
      v_since := least(coalesce(v_since, l.returned_at), l.returned_at);
      v_rides := v_rides || jsonb_build_array(jsonb_build_object('id', l.id, 'returned_at', l.returned_at, 'returned_by', l.returned_by,
                   'return_condition', l.return_condition, 'return_notes', l.return_notes, 'return_photo', l.return_photo,
                   'return_by_name', l.return_by_name));
      update public.bike_assignments
         set returned_at = null, returned_by = null, return_condition = null, return_notes = null, return_photo = null, return_by_name = null
       where id = l.id;
    else
      insert into public.bike_assignments (booking_id, bike_id, assigned_by) values (q.id, b, v_uid);
    end if;
  end loop;

  -- The Workshop ticket the damaged return made, while nobody has worked on it.
  if not coalesce(p_reopen, false) and v_since is not null then
    delete from public.bike_reports r
     where r.booking_id = q.id and r.bike_id = any(v_got) and r.status = 'open'
       and r.note like 'Return: damaged%' and r.created_at >= v_since - interval '2 minutes';
    get diagnostics v_n = row_count;
  end if;

  v_res := jsonb_build_object('ok', true, 'noop', false, 'bikes', to_jsonb(v_got), 'left', to_jsonb(v_left), 'from', v_from,
                              'link', v_link, 'rides', v_rides, 'reports', v_n);
  if v_claimed is not null then update rpc_receipts set result = v_res where user_id = v_uid and op_id = p_op_id; end if;
  return v_res;
end $function$;
revoke all on function public.staff_unreturn(text, uuid, boolean, boolean) from public, anon;
grant execute on function public.staff_unreturn(text, uuid, boolean, boolean) to authenticated, service_role;

-- ── 5. The waitlists' order in one call (app18-3, app19-5, app-04#4) ───────────────────────────────────────────
create or replace function public.staff_desk_wl_reorder(p_ids text[])
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not (_staff_mod('queue', true) or _staff_mod('cashier', true)) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_ids is null or cardinality(p_ids) > 2000 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('deskwl_order'));
  -- the rows the desk ordered first, then any waiting row its copy did not have yet, in the order they had
  update public.desk_waitlist w set sort_order = o.n
    from (select x.id, row_number() over (order by g.ord nulls last, x.sort_order nulls last, x.created_at, x.id) as n
            from public.desk_waitlist x
            left join (select u.id, min(u.ord) as ord from unnest(p_ids) with ordinality u(id, ord) group by u.id) g on g.id = x.id
           where x.status = 'waiting' and (g.id is not null or x.sort_order is not null)) o
   where w.id = o.id and w.sort_order is distinct from o.n;
end $function$;
revoke all on function public.staff_desk_wl_reorder(text[]) from public, anon;
grant execute on function public.staff_desk_wl_reorder(text[]) to authenticated, service_role;

create or replace function public.staff_wl_reorder(p_session text, p_ids text[])
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_have text[];
begin
  if not (_staff_mod('queue', true) or _staff_mod('cashier', true)) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_session is null or p_ids is null or cardinality(p_ids) > 2000 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  -- the session's waitlisted rows are locked (in id order): two desks' orders go one after the other
  v_have := array(select z.id from (select q.id from public.queue_entries q
                                     where q.session_id = p_session and q.status = 'waitlist' order by q.id for update) z order by z.id);
  if v_have is distinct from array(select u.id from unnest(p_ids) u(id) order by u.id) then
    raise exception 'BAD_BOOKING_STATE: the waitlist changed' using errcode = 'P0001';
  end if;
  update public.queue_entries q set waitlist_num = o.ord
    from unnest(p_ids) with ordinality o(id, ord)
   where q.id = o.id and q.session_id = p_session and q.status = 'waitlist' and q.waitlist_num is distinct from o.ord;
end $function$;
revoke all on function public.staff_wl_reorder(text, text[]) from public, anon;
grant execute on function public.staff_wl_reorder(text, text[]) to authenticated, service_role;

-- ── 6. One waiting row per booking on the staff Waitlist (app18-2, app-03#3) ───────────────────────────────────
do $dup$
declare n int;
begin
  update public.desk_waitlist d set status = 'removed', resolved_at = now()
   where d.status = 'waiting' and d.booking_id is not null
     and exists (select 1 from public.desk_waitlist o
                  where o.booking_id = d.booking_id and o.status = 'waiting' and (o.created_at, o.id) < (d.created_at, d.id));
  get diagnostics n = row_count;
  if n > 0 then raise notice 'bh25_db2: % second waiting row(s) of a booking already on the staff Waitlist closed', n; end if;
end $dup$;
create unique index if not exists desk_waitlist_one_waiting_per_booking on public.desk_waitlist (booking_id)
  where status = 'waiting' and booking_id is not null;

-- ── 7. The account taken off a desk locker (app33-2, app-07#2) ─────────────────────────────────────────────────
select pg_temp._bh25_sub('public.staff_locker_edit(uuid,date,text,text,text,text,text,text)',
  $a$  if nullif(btrim(coalesce(p_customer, '')), '') is not null and p_customer is distinct from r.customer_id then$a$,
  $b$  if btrim(coalesce(p_customer, '')) = '-' then
    if r.customer_id is not null then
      if r.booking_id is not null then raise exception 'LOCKER_ON_BOOKING' using errcode = 'P0001'; end if;
      if coalesce(r.pay, '') = 'wallet' and r.receipt_id is not null then raise exception 'WALLET_NO_ACCOUNT' using errcode = 'P0001'; end if;
      cust := null;
    end if;
  elsif nullif(btrim(coalesce(p_customer, '')), '') is not null and p_customer is distinct from r.customer_id then$b$);

-- ── 8. A bike is not booked for service twice over the same days (app60-3) ─────────────────────────────────────
create or replace function public._bsv_no_overlap()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.cancelled_at is not null then return new; end if;
  if tg_op = 'UPDATE' and old.cancelled_at is null and new.from_date >= old.from_date and new.to_date <= old.to_date then
    return new;   -- a note, or fewer days: nothing new is covered
  end if;
  perform pg_advisory_xact_lock(hashtext('bsv:' || new.bike_id));
  if exists (select 1 from public.bike_service_bookings x
              where x.bike_id = new.bike_id and x.id <> new.id and x.cancelled_at is null
                and x.from_date <= new.to_date and x.to_date >= new.from_date) then
    raise exception 'SERVICE_OVERLAP: the bike is booked for service on some of these days' using errcode = '23P01';
  end if;
  return new;
end $function$;
revoke all on function public._bsv_no_overlap() from public, anon, authenticated;
-- after bike_service_bookings_stamp (by name), which settles cancelled_at and the bike
drop trigger if exists bike_service_bookings_zz_overlap on public.bike_service_bookings;
create trigger bike_service_bookings_zz_overlap before insert or update on public.bike_service_bookings
  for each row execute function public._bsv_no_overlap();

-- ── 9. Care: a rating's second half leaves the bike staff cleared alone (app23-1) ──────────────────────────────
select pg_temp._bh25_sub('public._care_on_rating()',
  $a$    if v_bs is not null and v_bs <= v_low then$a$,
  $b$    if v_bs is not null and v_bs <= v_low
       and not (c.id is not null and _care_bike_score(old) is not distinct from v_bs
                and coalesce(_care_causes(coalesce(old.rating_detail, '{}'::jsonb) -> 'causes'), '{}') = v_causes) then$b$);

-- ── 10. Last seen: only what moved (app10-2) ───────────────────────────────────────────────────────────────────
drop function if exists public.staff_last_seen();
create or replace function public.staff_last_seen(p_since timestamptz default null)
 returns table(id text, seen_at timestamp with time zone, via text, signin_at timestamp with time zone)
 language plpgsql
 stable security definer
 set search_path to 'public', 'extensions'
as $function$
#variable_conflict use_column
begin
  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_since is not null then
    return query
      with ch as (
        select s.customer_id as cid from customer_seen s where s.seen_at > p_since
        union
        select a.customer_id from customer_activity a
         where a.action = 'signin' and a.customer_id is not null and a.at > p_since
      )
      select ch.cid, s.seen_at, s.via,
             (select max(a.at) from customer_activity a where a.customer_id = ch.cid and a.action = 'signin')
        from ch left join customer_seen s on s.customer_id = ch.cid
       order by 1;
    return;
  end if;
  -- ordered by id: the desk reads it in pages of 1,000 with .range() (bug hunt 2026-10-28)
  return query
    with si as (
      select a.customer_id, max(a.at) as at
        from customer_activity a
       where a.action = 'signin' and a.customer_id is not null
       group by a.customer_id
    )
    select coalesce(s.customer_id, si.customer_id), s.seen_at, s.via, si.at
      from customer_seen s full join si on si.customer_id = s.customer_id
     order by 1;
end $function$;
revoke all on function public.staff_last_seen(timestamptz) from public, anon;
grant execute on function public.staff_last_seen(timestamptz) to authenticated, service_role;

-- ── 11. Ride leads: a list built on an old copy is refused (app45-3) ───────────────────────────────────────────
do $lead$
declare
  o3 regprocedure := to_regprocedure('public.staff_sr3p_set_leads(text,text,jsonb)');
  o4 regprocedure := to_regprocedure('public.staff_sr3p_set_leads(text,text,jsonb,jsonb)');
  d text; a text; b text;
begin
  if o4 is not null then
    if o3 is not null then execute 'drop function public.staff_sr3p_set_leads(text,text,jsonb)'; end if;
    raise notice 'bh25_db2: staff_sr3p_set_leads takes p_expected already';
    return;
  end if;
  if o3 is null then raise exception 'bh25_db2: staff_sr3p_set_leads(text,text,jsonb) is missing'; end if;
  d := pg_get_functiondef(o3);
  a := 'staff_sr3p_set_leads(p_session text, p_group text, p_leads jsonb)';
  b := 'staff_sr3p_set_leads(p_session text, p_group text, p_leads jsonb, p_expected jsonb DEFAULT NULL::jsonb)';
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bh25_db2: staff_sr3p_set_leads: its header is not as expected'; end if;
  d := replace(d, a, b);
  a := $a$  delete from sat_ride_leads where session_id = p_session and grp = p_group;$a$;
  b := $b$  -- one save of a group at a time, and only over the list the desk last read (p_expected: 'u:<staff>', 'c:<account>'
  -- or 'n:<name>' in order); without it, as before (app45-3)
  perform pg_advisory_xact_lock(hashtext('sr3pleads:' || p_session || ':' || p_group));
  if jsonb_typeof(p_expected) = 'array'
     and p_expected is distinct from coalesce((
       select jsonb_agg(case when l.staff_uid is not null then 'u:' || l.staff_uid when l.customer_id is not null then 'c:' || l.customer_id
                             else 'n:' || l.name end order by l.pos, l.id)
         from sat_ride_leads l where l.session_id = p_session and l.grp = p_group), '[]'::jsonb) then
    raise exception 'STALE: the leads changed' using errcode = 'P0001';
  end if;
  delete from sat_ride_leads where session_id = p_session and grp = p_group;$b$;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'bh25_db2: staff_sr3p_set_leads: the delete is not there once'; end if;
  d := replace(d, a, b);
  execute 'drop function public.staff_sr3p_set_leads(text,text,jsonb)';
  execute d;
end $lead$;
revoke all on function public.staff_sr3p_set_leads(text, text, jsonb, jsonb) from public, anon;
grant execute on function public.staff_sr3p_set_leads(text, text, jsonb, jsonb) to authenticated, service_role;

-- ── 12. Care's rail number without the cases (perf-staff-live-5) ───────────────────────────────────────────────
create or replace function public.staff_care_counts(p_since date default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('care', false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return (select jsonb_build_object('n', count(*) filter (where c.status = 'new'),
                                    'late', coalesce(bool_or(c.status = 'new' and c.due_at < now()), false),
                                    'sig', count(*) || '|' || coalesce(max(c.id), 0) || '|' || coalesce(extract(epoch from max(c.updated_at)), 0))
            from care_cases c
           where p_since is null or c.created_at >= (p_since::timestamp at time zone 'Asia/Riyadh'));   -- as staff_care_cases
end $function$;
revoke all on function public.staff_care_counts(date) from public, anon;
grant execute on function public.staff_care_counts(date) to authenticated, service_role;

-- ── 13. Farm House: which row is the account holder's own (app12-6) ────────────────────────────────────────────
create or replace function public._farm_holder_mark()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if (select is_staff()) then return new; end if;   -- a row staff add, or put back, is left as it comes
  new.acct_holder := null;
  if exists (select 1 from sessions s where s.id = new.session_id and s.ride_kind = 'farm') then
    -- the holder is booked first (farm_book, the app); anyone added while they hold a place is family
    if not exists (select 1 from queue_entries q where q.session_id = new.session_id and q.customer_id = new.customer_id
                      and q.id is distinct from new.id and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')) then
      new.acct_holder := true;
    end if;
  end if;
  return new;
end $function$;
revoke all on function public._farm_holder_mark() from public, anon, authenticated;
drop trigger if exists queue_entries_farm_holder on public.queue_entries;
create trigger queue_entries_farm_holder before insert on public.queue_entries
  for each row when (new.customer_id is not null) execute function public._farm_holder_mark();

-- ── 14. The bike follows the race a rider changes to (app16-2) ─────────────────────────────────────────────────
create or replace function public._tri_bike_follow(p_entry text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare q record; v_on boolean;
begin
  select e.tri_race, e.tri_legs, coalesce(e.type_preference, '') as ty into q from queue_entries e
   where e.id = p_entry and e.assigned_bike_id is null and coalesce(e.status, '') in ('waiting', 'waitlist');
  if not found or coalesce(q.tri_race, '') in ('', 'visitor') then return; end if;
  v_on := case when q.tri_race in ('champs', 'run5k', 'run1k') then false
               when q.tri_race in ('oly_team', 'spr_team', 't100_relay', 'sprint_relay')
                 then case when coalesce(q.tri_legs, '') = '' then null else 'bike' = any(string_to_array(q.tri_legs, ',')) end
               else true end;   -- a relay with no legs picked yet: not known, the row stays as it is
  begin
    if v_on and q.ty in ('', 'None') then
      update queue_entries set type_preference = 'Own', size = '', height = null where id = p_entry;
    elsif not v_on and q.ty <> 'None' then
      update queue_entries set type_preference = 'None', size = '', height = null where id = p_entry;
    end if;
  exception when others then
    raise warning 'the bike of % did not follow its race: %', p_entry, sqlerrm;   -- the race is never refused for it
  end;
end $function$;
revoke all on function public._tri_bike_follow(text) from public, anon, authenticated;

select pg_temp._bh25_sub('public.customer_set_tri_race(text,text,text,text)',
  $a$  return found;$a$,
  $b$  if not found then return false; end if;
  perform _tri_bike_follow(p_entry_id);
  return true;$b$);
select pg_temp._bh25_sub('public.customer_tri_team(text,text,text,text,text,text)',
  $a$    return jsonb_build_object('team', v_code, 'legs', v_legs, 'race', q.tri_race);$a$,
  $b$    perform _tri_bike_follow(q.id);
    return jsonb_build_object('team', v_code, 'legs', v_legs, 'race', q.tri_race);$b$);
select pg_temp._bh25_sub('public.customer_tri_team(text,text,text,text,text,text)',
  $a$  return jsonb_build_object('team', v_code, 'legs', v_legs, 'race', v_race);$a$,
  $b$  perform _tri_bike_follow(q.id);
  return jsonb_build_object('team', v_code, 'legs', v_legs, 'race', v_race);$b$);

-- ── 15. Staff's Race and team, under the rider's own checks (app16-4) ──────────────────────────────────────────
-- p_team: a code, 'new' for a new team, or null for none. p_type null leaves the bike as it is; a bike already handed over
-- is never changed.
create or replace function public.staff_tri_save(p_entry_id text, p_race text, p_team text default null, p_legs text default null,
                                                 p_type text default null, p_size text default null, p_height integer default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  q queue_entries%rowtype; v_kind text; v_race text := nullif(lower(btrim(coalesce(p_race, ''))), '');
  v_team text := nullif(upper(btrim(coalesce(p_team, ''))), ''); v_legs text; v_n int; v_try int := 0; o record;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  select * into q from queue_entries where id = p_entry_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND: no booking %', p_entry_id; end if;
  select s.ride_kind into v_kind from sessions s where s.id = q.session_id;
  if v_race is not null and not (
       (coalesce(v_kind, '') = 'ktri' and v_race in ('oly', 'spr', 'oly_team', 'spr_team', 'champs', 'visitor'))
       or (coalesce(v_kind, '') = 't100r' and v_race in ('t100', 't100_relay', 'sprint', 'sprint_relay', 'run5k', 'run1k'))) then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'tri_race';
  end if;
  if v_team is not null and coalesce(v_race, '') not in ('oly_team', 'spr_team', 't100_relay', 'sprint_relay') then
    raise exception 'NOT_RELAY' using errcode = 'P0001';
  end if;
  -- a rental is sized by the height: 80 to 230, as the dialog, the walk-in form and Edit booking take it (small children ride)
  if p_type is not null and p_type not in ('Own', 'None') and not coalesce(p_height between 80 and 230, false) then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'height';
  end if;
  if v_team is not null then
    perform pg_advisory_xact_lock(hashtext('ktteam:' || q.session_id));   -- customer_tri_team's lock
    v_legs := _kt_legs_norm(p_legs);
    if v_legs is null then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'legs'; end if;
    if v_team = 'NEW' then
      loop
        v_try := v_try + 1;
        v_team := 'KT-' || (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
                              from generate_series(1, 4));
        exit when not exists (select 1 from queue_entries x where x.session_id = q.session_id and x.tri_team = v_team);
        if v_try > 20 then raise exception 'TRY_AGAIN' using errcode = 'P0001'; end if;
      end loop;
    else
      v_n := 0;
      for o in select x.tri_race, x.tri_legs from queue_entries x
                where x.session_id = q.session_id and x.tri_team = v_team and x.id <> q.id
                  and coalesce(x.status, '') not in ('cancelled', 'removed', 'noshow') loop
        v_n := v_n + 1;
        if o.tri_race is distinct from v_race then raise exception 'TEAM_RACE' using errcode = 'P0001'; end if;
        if string_to_array(coalesce(o.tri_legs, ''), ',') && string_to_array(v_legs, ',') then
          raise exception 'LEG_TAKEN' using errcode = 'P0001';
        end if;
      end loop;
      if v_n >= 3 then raise exception 'TEAM_FULL' using errcode = 'P0001'; end if;
    end if;
  end if;
  update queue_entries
     set tri_race = v_race, tri_team = v_team, tri_legs = v_legs,
         type_preference = case when p_type is not null and q.assigned_bike_id is null then p_type else type_preference end,
         size = case when p_type is not null and q.assigned_bike_id is null then coalesce(p_size, '') else size end,
         height = case when p_type is not null and q.assigned_bike_id is null then p_height else height end
   where id = q.id returning * into q;
  return jsonb_build_object('ok', true, 'race', q.tri_race, 'team', q.tri_team, 'legs', q.tri_legs,
                            'type', q.type_preference, 'size', q.size, 'height', q.height);
end $function$;
revoke all on function public.staff_tri_save(text, text, text, text, text, text, integer) from public, anon;
grant execute on function public.staff_tri_save(text, text, text, text, text, text, integer) to authenticated, service_role;

-- ── 16. The first-names-only desk may call the new desk functions ──────────────────────────────────────────────
select pg_temp._bh25_sub('public._pii_min_rpcs()',
  $a$'staff_checkin',$a$,
  $b$'staff_checkin', 'staff_unreturn', 'staff_wl_reorder', 'staff_desk_wl_reorder', 'staff_tri_save',$b$);

drop function if exists pg_temp._bh25_sub(regprocedure, text, text);

-- ── checks ─────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text; r record;
begin
  for r in select * from (values
      ('public.staff_id_badge_assign(text,text,date)', 'h.day = v_day'),
      ('public._lr_board2(text)', $s$'ktri', 't100r'$s$),
      ('public._lr_board2(text)', $s$'rm10k'$s$),
      ('public.staff_locker_edit(uuid,date,text,text,text,text,text,text)', $s$= '-' then$s$),
      ('public._care_on_rating()', '_care_bike_score(old)'),
      ('public.customer_set_tri_race(text,text,text,text)', '_tri_bike_follow'),
      ('public.customer_tri_team(text,text,text,text,text,text)', '_tri_bike_follow'),
      ('public.staff_sr3p_set_leads(text,text,jsonb,jsonb)', 'p_expected'),
      ('public.staff_unreturn(text,uuid,boolean,boolean)', 'staff_unreturn'),
      ('public.staff_desk_wl_reorder(text[])', 'sort_order'), ('public.staff_wl_reorder(text,text[])', 'waitlist_num'),
      ('public.staff_last_seen(timestamptz)', 'p_since'), ('public.staff_care_counts(date)', 'care_cases'),
      ('public.staff_tri_save(text,text,text,text,text,text,integer)', 'ktteam:'),
      ('public._tri_bike_follow(text)', 'tri_legs'), ('public._farm_holder_mark()', 'acct_holder'),
      ('public._bsv_no_overlap()', '23P01')) v(fn, mark) loop
    if not exists (select 1 from pg_proc p where p.oid = r.fn::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', r.fn;
    end if;
    if position(r.mark in pg_get_functiondef(r.fn::regprocedure)) = 0 then
      raise exception '% does not carry this file''s change (%)', r.fn, r.mark;
    end if;
  end loop;
  if to_regprocedure('public.staff_last_seen()') is not null or to_regprocedure('public.staff_sr3p_set_leads(text,text,jsonb)') is not null then
    raise exception 'staff_last_seen or staff_sr3p_set_leads has two signatures';
  end if;
  foreach f in array array['public.staff_id_badge_assign(text,text,date)', 'public.staff_locker_edit(uuid,date,text,text,text,text,text,text)',
      'public.staff_sr3p_set_leads(text,text,jsonb,jsonb)', 'public.staff_unreturn(text,uuid,boolean,boolean)',
      'public.staff_desk_wl_reorder(text[])', 'public.staff_wl_reorder(text,text[])', 'public.staff_last_seen(timestamptz)',
      'public.staff_care_counts(date)', 'public.staff_tri_save(text,text,text,text,text,text,integer)'] loop
    if has_function_privilege('anon', f, 'execute') then raise exception 'anon may run %', f; end if;
    if not has_function_privilege('authenticated', f, 'execute') then raise exception 'staff cannot run %', f; end if;
  end loop;
  foreach f in array array['public._tri_bike_follow(text)', 'public._farm_holder_mark()', 'public._bsv_no_overlap()'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception 'a client role may run %', f;
    end if;
  end loop;
  foreach f in array array['public.customer_set_tri_race(text,text,text,text)', 'public.customer_tri_team(text,text,text,text,text,text)'] loop
    if not has_function_privilege('anon', f, 'execute') then raise exception 'the riders lost %', f; end if;
  end loop;
  if not (array['staff_unreturn', 'staff_wl_reorder', 'staff_desk_wl_reorder', 'staff_tri_save', 'staff_checkin'] <@ public._pii_min_rpcs()) then
    raise exception '_pii_min_rpcs() does not list the new desk functions';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225200100', 'bh25_db2')
on conflict do nothing;

commit;

-- functions were added or changed their arguments: the API re-reads them
notify pgrst, 'reload schema';

-- check: select to_regprocedure('public.staff_unreturn(text,uuid,boolean,boolean)') is not null as unreturn,
--               position('''t100r''' in pg_get_functiondef('public._lr_board2(text)'::regprocedure)) > 0 as board_t100,
--               position('h.day = v_day' in pg_get_functiondef('public.staff_id_badge_assign(text,text,date)'::regprocedure)) > 0 as card_same_day,
--               (select version from supabase_migrations.schema_migrations where version = '20261225200100') as ledger;

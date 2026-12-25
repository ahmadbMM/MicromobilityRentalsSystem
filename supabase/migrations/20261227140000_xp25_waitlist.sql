-- ============================================================================
-- The waitlist tells its riders, takes a second choice and knows who is there (the owner's picks of 2026-12-25, cards 18,
-- 24 and 57). For PROD and STAGING. Comes after 20261227130000_xp25_reminders_cutoff.sql, which it needs.
--
-- What it adds
--  1. TOLD. queue_entries.wl_told_at: the rider was told of the place a waitlist gave them (customer_wl_told from the
--     rider's pop-up, or staff by an ordinary update of the row). A rider who took an offered place on the claim page is
--     told already. The mark is emptied when the booking goes back to a waitlist or to another session.
--  2. NO MORE PLACES. sessions.wl_closed_at: while it is set nothing gives or offers a place of that session by itself
--     (_wl_plan answers 'staff', and both _promote_next_waitlist and _wl_offer_fill ask it: a cancel, more places, the
--     jobs and the quiet hours all go through those two). An offer already made still stands until it runs out. Staff give
--     places by hand as before. Emptying it lets the waitlist move again at once (trigger sessions_wl_reopen).
--  3. A SECOND CHOICE. queue_entries.wl_also, {"Road":"M","Mountain":""}: the other bike types a waiting rider would also
--     take, with the frame size ('' when none). Saved by booking_wl_also: only types the session counts and has open,
--     other than the booking's own, never Kids, Road Carbon, Any or an own bike; not on a Petromin night nor on a ride
--     staff approve. Giving keeps its first pass as it was (each waiting rider's own type, in line order), and so does
--     offering but for 7 below;
--     only when that finds nobody, those who would also take a type that has a place, in the same order. The booking then
--     takes that type and size, its price follows by _enforce_booking_price, and wl_also is emptied. An offer for a second
--     choice carries it (waitlist_offers.type, size; null = the booking's own type) and holds one place of that type
--     while it is open, as the first choice's offer always did through the waiting booking itself. A booking that is
--     already paid, or free on the house, takes a second choice only where that asks for no more money.
--  4. I'M HERE. queue_entries.here_at, here_ok, set by booking_here from the time to turn up (bike collection on a circuit
--     night) until an hour after the start. here_ok is only yes or no (the phone was at the venue), null when it was not
--     asked: no position is ever sent or stored. Moving to another session empties both.
--  5. customer_booking_state: what an open ticket asks every 20 seconds. It never says a place in a line or how many wait.
--  5a. A CHANGE OF TYPE. A waiting rider who changes to a bike type with room is seated at once in Automatic, also inside the
--     cut-off and on the night, as a new booking for that type would be (_wl_type_seat, called by customer_booking_update):
--     no place was freed, so there is nothing to offer. Not after No more places, on an approval ride, or in the other settings.
--  6. An offer the cut-off makes (Automatic) runs out at the time to turn up at the latest: from then the desk has the ride
--     and walk-ins come first, so no place is kept for an answer (_wl_offer_min).
--  7. No more offers of a bike type are open than that type has places (_wl_offer_fill, in the claim setting too): with
--     spare places of another type, one Road place was offered to two riders and the second read FULL.
--  Locks: where somebody has a second choice, the promotion, the offers and the claim take the session's row and 'cap:' (the
--     lock a new booking counts under) before 'promote:' (_wl_also_lock); booking_wl_also takes all three before its row.
--     staff_give_spot takes them in that order too: it took 'promote:' first, and a Give at the desk met a rider's own answer
--     behind a new booking in a deadlock, which lost the rider's.
--  Staff: a cancel or a no-show at the desk seats nobody on a second choice inside its own write; staff_wl_freed does it right
--     after and says who, so the desk tells the rider and can undo it. staff_give_also gives a waiting rider the other type they
--     would take in one write: type, size, price and place together, or nothing (no place left, no signal).
--  Opened again after No more places, from any screen or the timed opening (_wl_reopen_guard): the waitlist is open again too.
--
-- Changed in place on their live text, each by an anchor that must be found exactly once (md5 of prosrc read on 2026-12-25,
-- the same in both databases; for the first three and _wl_offer_tick the text of 20261227130000):
--   _wl_plan, _promote_next_waitlist (42770b743cf9164d17f8e6056dcc886e), _wl_offer_fill (07ba3451... or bf9bf0e0...),
--   _out_bikes_room, _type_full_guard, _wl_type_over, _enforce_booking_price, customer_claim_get, customer_claim_spot,
--   _wl_offer_tick (e58315267e4f5d7d3e083bfd3ebea990), customer_booking_update, staff_give_spot, _pii_min_rpcs;
--   the view desk_queue_entries gains the four columns at its end.
-- For a session where nobody has a second choice every one of them answers what it answered before, but for 5a and 7.
--
-- Rows: none is changed (the new columns are empty). Runs twice without harm.
-- Rollback: supabase/rollbacks/20261227140000_xp25_waitlist.sql (the functions back to their texts, the new ones and the
-- triggers dropped; the columns stay, unread).
-- Check (read only): supabase/checks/xp25-waitlist.sql
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare x text;
begin
  foreach x in array array['public._wl_plan(text,timestamptz)', 'public._sess_turn_up(public.sessions)', 'public._wl_cutoff_min()',
                           'public.staff_wl_freed(text,boolean)', 'public._type_places(text,text)', 'public._fare_now(text,text,text)',
                           'public._out_eff(jsonb,jsonb)', 'public._session_window(public.sessions)', 'public._addon_map(text)',
                           'public._tag_house(text,text)', 'public._cust_token_ok(text,text)'] loop
    if to_regprocedure(x) is null then raise exception 'this needs % (20261227130000 first)', x; end if;
  end loop;
end $pre$;

create temp table _xp25_before on commit drop as
select p.oid::regprocedure::text as sig, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg,
       coalesce(p.proacl::text, '') as acl
  from pg_proc p
 where p.oid in ('public._wl_plan(text,timestamptz)'::regprocedure, 'public._promote_next_waitlist(text)'::regprocedure,
                 'public._wl_offer_fill(text)'::regprocedure, 'public._out_bikes_room(text,text,text,boolean)'::regprocedure,
                 'public._type_full_guard()'::regprocedure, 'public._wl_type_over(text,text)'::regprocedure,
                 'public._enforce_booking_price()'::regprocedure, 'public.customer_claim_get(text)'::regprocedure,
                 'public.customer_claim_spot(text,boolean)'::regprocedure, 'public._wl_offer_tick()'::regprocedure,
                 'public.customer_booking_update(text,text,text,jsonb)'::regprocedure, 'public.staff_give_spot(text,text)'::regprocedure,
                 'public._pii_min_rpcs()'::regprocedure);

-- ── 1. The columns ──────────────────────────────────────────────────────────────────────────────────────────────────
alter table public.queue_entries add column if not exists wl_told_at timestamptz;
alter table public.queue_entries add column if not exists wl_also jsonb;
alter table public.queue_entries add column if not exists here_at timestamptz;
alter table public.queue_entries add column if not exists here_ok boolean;
alter table public.sessions add column if not exists wl_closed_at timestamptz;
alter table public.waitlist_offers add column if not exists type text;
alter table public.waitlist_offers add column if not exists size text;
comment on column public.queue_entries.wl_told_at is 'The rider was told of the place a waitlist gave them (20261227140000).';
comment on column public.queue_entries.wl_also is 'Other bike types a waiting rider would also take, type -> frame size (20261227140000).';
comment on column public.queue_entries.here_at is 'A waiting rider said they are at the venue (20261227140000).';
comment on column public.queue_entries.here_ok is 'Whether the phone was at the venue then; null when not asked. No position is stored (20261227140000).';
comment on column public.sessions.wl_closed_at is 'Staff said No more places: the waitlist gives and offers nothing by itself (20261227140000).';
comment on column public.waitlist_offers.type is 'The bike type offered when it is the rider''s second choice; null = the booking''s own (20261227140000).';

do $con$
begin
  if not exists (select 1 from pg_constraint where conname = 'queue_entries_wl_also_chk' and conrelid = 'public.queue_entries'::regclass) then
    alter table public.queue_entries add constraint queue_entries_wl_also_chk
      check (wl_also is null or (jsonb_typeof(wl_also) = 'object' and octet_length(wl_also::text) <= 200));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'waitlist_offers_second_chk' and conrelid = 'public.waitlist_offers'::regclass) then
    alter table public.waitlist_offers add constraint waitlist_offers_second_chk
      check ((type is null and size is null)
             or (type in ('Road', 'Hybrid', 'Mountain', 'Gravel') and size in ('', 'XS', 'S', 'M', 'L', 'XL')));
  end if;
end $con$;

create index if not exists queue_entries_wl_also_idx on public.queue_entries (session_id) where wl_also is not null;

-- The first-names desk reads its bookings through this view: the same columns, the four new ones at the end.
do $view$
declare d text;
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'desk_queue_entries'
                and column_name = 'wl_told_at') then
    raise notice 'desk_queue_entries has the columns already';
    return;
  end if;
  d := pg_get_viewdef('public.desk_queue_entries'::regclass);
  if (length(d) - length(replace(d, E'\n   FROM queue_entries t\n', ''))) <> length(E'\n   FROM queue_entries t\n') then
    raise exception 'desk_queue_entries: its FROM was not found exactly once';
  end if;
  execute 'create or replace view public.desk_queue_entries with (security_barrier = true) as '
          || replace(d, E'\n   FROM queue_entries t\n', E',\n    wl_told_at,\n    wl_also,\n    here_at,\n    here_ok\n   FROM queue_entries t\n');
end $view$;

-- ── 2. The marks follow the booking ─────────────────────────────────────────────────────────────────────────────────
create or replace function public._wl_marks_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  -- a device that is not staff's writes these through the functions below only (as _coming_guard)
  if current_user in ('anon', 'authenticated') and not coalesce((select is_staff()), false) then
    if tg_op = 'INSERT' then
      new.wl_told_at := null; new.wl_also := null; new.here_at := null; new.here_ok := null;
    else
      new.wl_told_at := old.wl_told_at; new.wl_also := old.wl_also; new.here_at := old.here_at; new.here_ok := old.here_ok;
    end if;
  end if;
  if tg_op = 'UPDATE' then
    if new.session_id is distinct from old.session_id then
      new.wl_told_at := null; new.wl_also := null; new.here_at := null; new.here_ok := null;
    elsif new.status = 'waitlist' and old.status is distinct from 'waitlist' then
      new.wl_told_at := null;        -- back in line: a place given later is news again
    end if;
    if new.status is distinct from 'waitlist' and old.status = 'waitlist' then new.wl_also := null; end if;
    if new.here_at is null then new.here_ok := null; end if;
  end if;
  if new.wl_also is not null then
    new.wl_also := nullif(new.wl_also - coalesce(new.type_preference, ''), '{}'::jsonb);   -- never the type it waits for
  end if;
  return new;
end $$;
revoke all on function public._wl_marks_guard() from public, anon, authenticated;
drop trigger if exists queue_entries_wl_marks on public.queue_entries;
create trigger queue_entries_wl_marks
  before insert or update of wl_told_at, wl_also, here_at, here_ok, session_id, status, type_preference on public.queue_entries
  for each row execute function public._wl_marks_guard();

-- The waitlist opens again: the places free now go out as they do when a session gets more places.
drop trigger if exists sessions_wl_reopen on public.sessions;
create trigger sessions_wl_reopen
  after update of wl_closed_at on public.sessions
  for each row when (old.wl_closed_at is not null and new.wl_closed_at is null)
  execute function public._session_capacity_promote();

-- Opened for booking again after No more places (one session, many at once, the timed opening): its waitlist is open too, else
-- its places were on sale while the riders waiting read No place opened. sessions_capacity_promote then moves the line.
create or replace function public._wl_reopen_guard()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if new.status in ('open', 'full') and coalesce(old.status, '') not in ('open', 'full')
     and new.wl_closed_at is not distinct from old.wl_closed_at then
    new.wl_closed_at := null;
  end if;
  return new;
end $$;
revoke all on function public._wl_reopen_guard() from public, anon, authenticated;
drop trigger if exists sessions_wl_reopen_guard on public.sessions;
create trigger sessions_wl_reopen_guard
  before update of status on public.sessions
  for each row when (old.wl_closed_at is not null)
  execute function public._wl_reopen_guard();

-- ── 3. The second choice ────────────────────────────────────────────────────────────────────────────────────────────
-- Places of a type held by open offers to riders who wait for another type (p_exclude: a booking left out).
create or replace function public._wl_also_held(p_session_id text, p_type text, p_exclude text)
returns int
language sql stable security definer set search_path to 'public'
as $$
  select count(*)::int
    from waitlist_offers o join queue_entries q on q.id = o.booking_id
   where o.session_id = p_session_id and o.status = 'open' and o.expires_at > now() and o.type = p_type
     and q.session_id = o.session_id and q.status = 'waitlist' and q.type_preference is distinct from o.type
     and q.id is distinct from p_exclude
$$;
revoke all on function public._wl_also_held(text, text, text) from public, anon, authenticated;

-- A second choice's place is counted under the lock a new booking counts its places under ('cap:'), so that the two never
-- take one place: a first choice is counted while it waits, a second one only once its booking changed. In the order the
-- booking's own triggers have them: the session's row, 'cap:', then the caller's 'promote:'. Nothing is locked where nobody
-- there has a second choice, unless p_always.
create or replace function public._wl_also_lock(p_session_id text, p_always boolean)
returns void
language plpgsql volatile security definer set search_path to 'public'
as $$
begin
  if p_always or exists (select 1 from queue_entries q where q.session_id = p_session_id and q.status = 'waitlist' and q.wl_also is not null) then
    perform 1 from sessions s where s.id = p_session_id for no key update;
    perform pg_advisory_xact_lock(hashtext('cap:' || p_session_id));
  end if;
end $$;
revoke all on function public._wl_also_lock(text, boolean) from public, anon, authenticated;

-- An offer of a second choice ended (it ran out, was declined, was given up): the session's Full is counted anew, since that
-- rider waits for the first choice again. Nothing where no second choice was ever offered. Never stops its caller.
create or replace function public._wl_also_recount(p_session_id text)
returns void
language plpgsql volatile security definer set search_path to 'public'
as $$
begin
  if exists (select 1 from waitlist_offers o where o.session_id = p_session_id and o.type is not null) then
    perform _session_fill_recount(p_session_id);
  end if;
exception when others then null;
end $$;
revoke all on function public._wl_also_recount(text) from public, anon, authenticated;

-- The places of p_type neither held, out of service nor on offer (p_exclude: a booking left out); null where the session
-- does not count the type.
create or replace function public._wl_type_left(s public.sessions, p_type text, p_exclude text)
returns int
language plpgsql stable security definer set search_path to 'public'
as $$
declare v_places int; v_out int := 0; v_n int;
begin
  v_places := _type_places(s.id, p_type);
  if v_places is null then return null; end if;
  if jsonb_typeof(_out_eff(s.out_bikes, s.svc_out) -> p_type) = 'number' then
    v_out := greatest(0, floor((_out_eff(s.out_bikes, s.svc_out) ->> p_type)::numeric))::int;
  end if;
  select count(*) into v_n from queue_entries q
   where q.session_id = s.id and q.id is distinct from p_exclude and q.type_preference = p_type
     and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow', 'waitlist');
  v_n := v_n + (select count(*) from waitlist_offers o join queue_entries q on q.id = o.booking_id
                 where o.session_id = s.id and q.session_id = s.id and o.status = 'open' and o.expires_at > now() and q.status = 'waitlist'
                   and q.id is distinct from p_exclude and coalesce(o.type, q.type_preference) = p_type);
  return greatest(0, v_places - v_out) - v_n;
end $$;
revoke all on function public._wl_type_left(public.sessions, text, text) from public, anon, authenticated;

-- A place of p_type free for a rider who waits for another type: the session counts the type and has it open, there is room
-- by every count a promotion makes, and it is not on offer to anybody else.
create or replace function public._wl_also_room(s public.sessions, p_type text, p_exclude text)
returns boolean
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if p_type = any(coalesce(s.closed_types, '{}'::text[])) then return false; end if;
  return coalesce(_wl_type_left(s, p_type, p_exclude), 0) > 0 and _out_bikes_room(s.id, p_type, p_exclude, true);
end $$;
revoke all on function public._wl_also_room(public.sessions, text, text) from public, anon, authenticated;

-- Would p_type ask no more money of a booking already paid, or free on the house? An unpaid one is priced anew.
create or replace function public._wl_also_pays(q public.queue_entries, p_type text)
returns boolean
language plpgsql stable security definer set search_path to 'public'
as $$
declare v_new numeric; v_house text; v_dp text;
begin
  if not coalesce(q.paid, false) and coalesce(q.wallet_paid, 0) = 0 then return true; end if;
  v_new := coalesce(_fare_now(q.session_id, q.id, p_type), 0);
  if v_new = 0 then return true; end if;
  if coalesce(q.price, 0) = 0 and coalesce(q.promo_code, '') = '' then      -- on the house: only where the house has the type
    select coalesce(c.default_pay, '') into v_dp from customers c where c.id = q.customer_id;
    v_house := coalesce(_tag_house(q.customer_id, q.session_id),
                        case when v_dp = 'house' then 'all' when v_dp like 'house:%' then substring(v_dp from 7) end);
    return coalesce(v_house = 'all' or p_type = any(string_to_array(v_house, ',')), false);
  end if;
  return v_new <= greatest(coalesce(_fare_now(q.session_id, q.id, q.type_preference), 0), coalesce(q.price, 0))
     and not (coalesce(q.promo_code, '') <> '' and exists (
                select 1 from promo_codes c where lower(c.code) = lower(q.promo_code)
                   and c.applies_to is not null and c.applies_to is distinct from p_type));
end $$;
revoke all on function public._wl_also_pays(public.queue_entries, text) from public, anon, authenticated;

-- The second choice of a waiting booking that has a place now, or null.
create or replace function public._wl_also_fit(q public.queue_entries, s public.sessions)
returns text
language plpgsql stable security definer set search_path to 'public'
as $$
declare v_ty text;
begin
  if q.wl_also is null or jsonb_typeof(q.wl_also) <> 'object' then return null; end if;
  foreach v_ty in array array['Hybrid', 'Road', 'Mountain', 'Gravel'] loop
    continue when not (q.wl_also ? v_ty) or v_ty = q.type_preference;
    if _wl_also_room(s, v_ty, q.id) and _wl_also_pays(q, v_ty) then return v_ty; end if;
  end loop;
  return null;
end $$;
revoke all on function public._wl_also_fit(public.queue_entries, public.sessions) from public, anon, authenticated;

-- Seats a waiting booking on its second choice: type, size and the place in one update, as a promotion (mm.promoting);
-- mm.wl_also has _enforce_booking_price price the new type also when a staff device set the promotion off.
create or replace function public._wl_also_seat(p_id text, p_type text, p_size text)
returns int
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_n int;
begin
  perform set_config('mm.promoting', '1', true);
  perform set_config('mm.wl_also', '1', true);
  update queue_entries
     set status = 'waiting', type_preference = p_type,
         size = case when p_size in ('XS', 'S', 'M', 'L', 'XL') then p_size else '' end
   where id = p_id and status = 'waitlist';
  get diagnostics v_n = row_count;
  perform set_config('mm.promoting', '', true);
  perform set_config('mm.wl_also', '', true);
  return v_n;
end $$;
revoke all on function public._wl_also_seat(text, text, text) from public, anon, authenticated;

-- The add-ons of a booking just seated, off the stock as the first pass of _promote_next_waitlist takes them.
create or replace function public._wl_also_addons(q public.queue_entries)
returns void
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_a jsonb; k text;
begin
  v_a := _addon_map(q.addons);
  for k in select jsonb_object_keys(v_a) loop
    update inventory i
       set qty = i.qty - greatest((v_a ->> k)::int - coalesce((coalesce(q.addons_held, '{}'::jsonb) ->> k)::int, 0), 0)
     where i.id = k;
  end loop;
  update queue_entries set addons_held = v_a where id = q.id;
exception when others then null;
end $$;
revoke all on function public._wl_also_addons(public.queue_entries) from public, anon, authenticated;

-- A waiting booking that its rider changed to a type with room (customer_booking_update has just asked _session_has_room,
-- which counts everybody who waits for that type and holds the count's lock): no place was freed, so in Automatic the
-- cut-off, the quiet hours and the night do not keep it from them, as they do not keep it from a new booking. While the
-- waitlist seats by itself this does nothing: the promotion after it does. Nor in the two other settings, after No more
-- places, on an approval ride, on a ride that is over or called off, or for an own bike that takes no place.
create or replace function public._wl_type_seat(p_id text)
returns boolean
language plpgsql volatile security definer set search_path to 'public'
as $$
declare q queue_entries%rowtype; s sessions%rowtype; v_ended boolean; v_n int := 0;
begin
  select * into q from queue_entries where id = p_id;
  if not found or q.status <> 'waitlist' or _wl_mode() <> 'auto' or _wl_plan(q.session_id) = 'seat' then return false; end if;
  select * into s from sessions where id = q.session_id;
  if not found or coalesce(s.needs_approval, false) or s.wl_closed_at is not null or s.cancelled_at is not null
     or coalesce(s.status, '') not in ('open', 'full') or s.ride_status is not distinct from 'cancelled' then return false; end if;
  if coalesce(q.type_preference, '') = 'Own'
     and not (coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, '') = 'petromin') then return false; end if;
  begin v_ended := (select w.ends_at from _session_window(s) w) <= now();
  exception when others then v_ended := false; end;
  if coalesce(v_ended, false) then return false; end if;
  perform pg_advisory_xact_lock(hashtext('promote:' || q.session_id));
  begin
    perform set_config('mm.promoting', '1', true);
    update queue_entries set status = 'waiting' where id = q.id and status = 'waitlist';
    get diagnostics v_n = row_count;
    perform set_config('mm.promoting', '', true);
  exception when others then return false;   -- a rule of the session refuses them: they wait for the new type
  end;
  if v_n = 0 then return false; end if;
  perform _wl_also_addons(q);
  return true;
end $$;
revoke all on function public._wl_type_seat(text) from public, anon, authenticated;

-- The second pass of _promote_next_waitlist, called by it alone, under its lock and after its own checks (the setting, the
-- hour, the places held): the first rider in line who would also take a type that has a place. Answers as it does.
create or replace function public._wl_also_promote(p_session_id text)
returns text
language plpgsql volatile security definer set search_path to 'public'
as $$
declare s sessions%rowtype; r queue_entries%rowtype; v_ty text; v_mem int; v_n int;
begin
  -- inside a staff write (a cancel or a no-show that reopens a full session) nobody is seated: the desk asks right after
  -- (staff_wl_freed), is told who got the place, and can undo it
  if pg_trigger_depth() > 1 and coalesce((select is_staff()), false) then return null; end if;
  if not exists (select 1 from queue_entries q where q.session_id = p_session_id and q.status = 'waitlist' and q.wl_also is not null) then
    return null;
  end if;
  perform _wl_also_lock(p_session_id, true);   -- held already, but for a choice saved since the caller looked
  select * into s from sessions where id = p_session_id;
  if s.member_cap is not null then
    select count(*) into v_mem from queue_entries q
     where q.session_id = p_session_id and q.partner is null
       and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow', 'waitlist');
  end if;
  for r in select * from queue_entries q
            where q.session_id = p_session_id and q.status = 'waitlist' and q.wl_also is not null
              and not (s.member_cap is not null and v_mem >= s.member_cap and q.partner is null)
            order by coalesce(q.waitlist_num, 2147483647), q.registered_at loop
    v_ty := _wl_also_fit(r, s);
    continue when v_ty is null;
    v_n := 0;
    begin
      v_n := _wl_also_seat(r.id, v_ty, r.wl_also ->> v_ty);
    exception when others then
      v_n := 0;    -- a rider the session's own rules refuse stops nobody behind them, and never a cancel
    end;
    continue when v_n = 0;
    perform _wl_also_addons(r);
    return r.id;
  end loop;
  return null;
end $$;
revoke all on function public._wl_also_promote(text) from public, anon, authenticated;

-- The second pass of _wl_offer_fill, called by it alone, under its lock: up to p_free offers to riders who would also take
-- a type that has a place, never to one who has or had an offer here. p_mroom: members' places left (null = no limit).
create or replace function public._wl_also_offers(p_session_id text, p_free int, p_mroom int, p_min int)
returns int
language plpgsql volatile security definer set search_path to 'public'
as $$
declare s sessions%rowtype; r queue_entries%rowtype; v_ty text; v_n int := 0; v_room int := p_mroom; v_sz text;
begin
  if p_free <= 0 then return 0; end if;
  if pg_trigger_depth() > 1 and coalesce((select is_staff()), false) then return 0; end if;   -- as _wl_also_promote
  if not exists (select 1 from queue_entries q where q.session_id = p_session_id and q.status = 'waitlist' and q.wl_also is not null) then
    return 0;
  end if;
  perform _wl_also_lock(p_session_id, true);
  select * into s from sessions where id = p_session_id;
  for r in select * from queue_entries q
            where q.session_id = p_session_id and q.status = 'waitlist' and q.wl_also is not null
              and not exists (select 1 from waitlist_offers o where o.booking_id = q.id and o.session_id = p_session_id
                                 and o.status in ('open', 'expired', 'declined'))
            order by coalesce(q.waitlist_num, 2147483647), q.registered_at loop
    exit when v_n >= p_free;
    continue when s.member_cap is not null and r.partner is null and coalesce(v_room, 0) <= 0;
    v_ty := _wl_also_fit(r, s);
    continue when v_ty is null;
    v_sz := coalesce(r.wl_also ->> v_ty, '');
    insert into waitlist_offers (booking_id, session_id, token, expires_at, type, size)
    values (r.id, p_session_id, replace(gen_random_uuid()::text, '-', ''), now() + make_interval(mins => p_min), v_ty,
            case when v_sz in ('XS', 'S', 'M', 'L', 'XL') then v_sz else '' end)
    on conflict (booking_id) where status = 'open' do nothing;
    if found then
      v_n := v_n + 1;
      if s.member_cap is not null and r.partner is null then v_room := v_room - 1; end if;
    end if;
  end loop;
  return v_n;
end $$;
revoke all on function public._wl_also_offers(text, int, int, int) from public, anon, authenticated;

-- How long an offer made now runs: the setting; in Automatic with a cut-off never past the time to turn up.
create or replace function public._wl_offer_min(p_session_id text)
returns int
language plpgsql stable security definer set search_path to 'public'
as $$
declare v_min int := _wl_claim_min(); s sessions%rowtype; v_go timestamptz;
begin
  if _wl_mode() <> 'auto' or _wl_cutoff_min() = 0 then return v_min; end if;
  select * into s from sessions where id = p_session_id;
  v_go := _sess_turn_up(s);
  if v_go is null or v_go <= now() then return v_min; end if;
  return greatest(1, least(v_min, floor(extract(epoch from (v_go - now())) / 60)::int));
end $$;
revoke all on function public._wl_offer_min(text) from public, anon, authenticated;

-- ── 4. The live functions, one line each ────────────────────────────────────────────────────────────────────────────
do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    -- No more places: the one question both the giving and the offering ask
    ('public._wl_plan(text,timestamptz)',
     $a$  if not found or coalesce(s.needs_approval, false) then return 'staff'; end if;$a$,
     $b$  if not found or coalesce(s.needs_approval, false) or s.wl_closed_at is not null then return 'staff'; end if;$b$),
    ('public._promote_next_waitlist(text)',
     $a$  if not found then return null; end if;$a$,
     $b$  if not found then return _wl_also_promote(p_session_id); end if;   -- nobody's own type has a place: a second choice (20261227140000)$b$),
    ('public._wl_offer_fill(text)',
     $a$  end loop;
  return _n;$a$,
     $b$  end loop;
  if _n < _free then _n := _n + _wl_also_offers(p_session_id, _free - _n, _mroom, _min); end if;   -- second choices (20261227140000)
  return _n;$b$),
    ('public._wl_offer_fill(text)',
     $a$  _min := _wl_claim_min();$a$,
     $b$  _min := _wl_offer_min(p_session_id);$b$),
    -- a place on offer to a second choice is not free to anybody else
    ('public._out_bikes_room(text,text,text,boolean)',
     $a$  return _live < greatest(0, _places - _n);$a$,
     $b$  return _live + _wl_also_held(p_session_id, p_type, p_exclude) < greatest(0, _places - _n);$b$),
    ('public._type_full_guard()',
     $a$  select count(*) into _live from queue_entries q
   where q.session_id = new.session_id and q.type_preference = new.type_preference$a$,
     $b$  /* and those on offer to a second choice, in one look: a claim between two would be missed (20261227140000) */
  select count(*) + _wl_also_held(new.session_id, new.type_preference, new.id) into _live from queue_entries q
   where q.session_id = new.session_id and q.type_preference = new.type_preference$b$),
    -- the places of a second choice are counted under the lock a new booking counts them under, taken before the
    -- promotion's; nothing is locked where nobody has a second choice
    ('public._promote_next_waitlist(text)',
     $a$  perform pg_advisory_xact_lock(hashtext('promote:'||p_session_id));$a$,
     $b$  perform _wl_also_lock(p_session_id, false);
  perform pg_advisory_xact_lock(hashtext('promote:'||p_session_id));$b$),
    ('public._wl_offer_fill(text)',
     $a$  perform pg_advisory_xact_lock(hashtext('promote:'||p_session_id));$a$,
     $b$  perform _wl_also_lock(p_session_id, false);
  perform pg_advisory_xact_lock(hashtext('promote:'||p_session_id));$b$),
    ('public.customer_claim_spot(text,boolean)',
     $a$  if _s.member_cap is not null then perform pg_advisory_xact_lock(hashtext('membercap:'||o.session_id)); end if;$a$,
     $b$  perform _wl_also_lock(o.session_id, o.type is not null);
  if _s.member_cap is not null then perform pg_advisory_xact_lock(hashtext('membercap:'||o.session_id)); end if;$b$),
    -- no more offers of a type are open than it has places (the count alone: a type staff closed behaves as before)
    ('public._wl_offer_fill(text)',
     $a$    continue when not _out_bikes_room(p_session_id, r.type_preference, r.id, true);$a$,
     $b$    continue when coalesce(_wl_type_left(_s, r.type_preference, r.id), 1) <= 0;   /* its places are on offer already (20261227140000) */
    continue when not _out_bikes_room(p_session_id, r.type_preference, r.id, true);$b$),
    -- a second choice's offer that ended counts no more: the session's Full follows
    ('public._wl_offer_tick()',
     $a$      _n := _n + _wl_offer_fill(sid);$a$,
     $b$      _n := _n + _wl_offer_fill(sid);
      perform _wl_also_recount(sid);$b$),
    ('public.customer_claim_spot(text,boolean)',
     $a$    update waitlist_offers set status = 'expired' where id = o.id;
    perform _wl_offer_fill(o.session_id);$a$,
     $b$    update waitlist_offers set status = 'expired' where id = o.id;
    perform _wl_offer_fill(o.session_id);
    perform _wl_also_recount(o.session_id);$b$),
    ('public.customer_claim_spot(text,boolean)',
     $a$    update waitlist_offers set status = 'declined' where id = o.id;
    perform _wl_offer_fill(o.session_id);$a$,
     $b$    update waitlist_offers set status = 'declined' where id = o.id;
    perform _wl_offer_fill(o.session_id);
    perform _wl_also_recount(o.session_id);$b$),
    -- a waiting rider who changes to a type with room has it, close to the ride too: no place was freed
    ('public.customer_booking_update(text,text,text,jsonb)',
     $a$         and (q.status = 'waiting' or (q.status = 'waitlist' and _session_has_room(q.session_id, _type, q.id)))) then
    perform _promote_next_waitlist(q.session_id);$a$,
     $b$         and (q.status = 'waiting' or (q.status = 'waitlist' and _session_has_room(q.session_id, _type, q.id)))) then
    if q.status = 'waitlist' then perform _wl_type_seat(q.id); end if;   -- (20261227140000)
    perform _promote_next_waitlist(q.session_id);$b$),
    ('public._wl_type_over(text,text)',
     $a$       and coalesce(q.type_preference, '') not in ('', 'Any', 'Own')
$a$,
     $b$       and coalesce(q.type_preference, '') not in ('', 'Any', 'Own')
       and not (q.status = 'waitlist' and exists (select 1 from waitlist_offers o where o.booking_id = q.id and o.status = 'open'
                                                     and o.expires_at > now() and o.type is not null and o.session_id = q.session_id))
$b$),
    -- the price of a second choice, also when a staff device set the promotion off
    ('public._enforce_booking_price()',
     $a$  if tg_op = 'UPDATE' and (select is_staff()) then return new; end if;$a$,
     $b$  if tg_op = 'UPDATE' and coalesce(current_setting('mm.wl_also', true), '') <> '1' and (select is_staff()) then return new; end if;$b$),
    -- the claim page names the bike, and the claim takes it
    ('public.customer_claim_get(text)',
     $a$    'booking_status', q.status, 'queue_num', q.queue_num,$a$,
     $b$    'booking_status', q.status, 'queue_num', q.queue_num,
    'second', o.type is not null, 'type', coalesce(o.type, q.type_preference), 'size', case when o.type is null then q.size else o.size end,
    'price', case when o.type is null then q.price when coalesce(q.promo_code, '') = '' and not coalesce(q.paid, false)
                  then _fare_now(o.session_id, q.id, o.type) end,$b$),
    ('public.customer_claim_spot(text,boolean)',
     $a$  _own := coalesce(_s.event_kind,'') = 'community' and coalesce(_s.ride_kind,'') = 'petromin';$a$,
     $b$  if o.type is not null then   /* the rider's second choice: every count below is of that type (20261227140000) */
    if o.type = any(coalesce(_s.closed_types, '{}'::text[])) or not _wl_also_pays(q, o.type) then
      return jsonb_build_object('ok', false, 'reason', 'FULL');
    end if;
    q.type_preference := o.type;
  end if;
  _own := coalesce(_s.event_kind,'') = 'community' and coalesce(_s.ride_kind,'') = 'petromin';$b$),
    ('public.customer_claim_spot(text,boolean)',
     $a$  update queue_entries set status = 'waiting' where id = q.id and status = 'waitlist';
  get diagnostics _n = row_count;$a$,
     $b$  if o.type is null then
    update queue_entries set status = 'waiting' where id = q.id and status = 'waitlist';
    get diagnostics _n = row_count;
  else
    _n := _wl_also_seat(q.id, o.type, o.size);
  end if;$b$),
    ('public.customer_claim_spot(text,boolean)',
     $a$  return jsonb_build_object('ok', true, 'queue_num', q.queue_num);$a$,
     $b$  update queue_entries set wl_told_at = now() where id = q.id;   -- they took it themselves (20261227140000)
  return jsonb_build_object('ok', true, 'queue_num', q.queue_num);$b$),
    -- a Give at the desk takes the locks in the order everybody else does
    ('public.staff_give_spot(text,text)',
     $a$  perform pg_advisory_xact_lock(hashtext('promote:' || p_session_id));$a$,
     $b$  perform _wl_also_lock(p_session_id, true);   -- (20261227140000)
  perform pg_advisory_xact_lock(hashtext('promote:' || p_session_id));$b$),
    ('public._pii_min_rpcs()',
     $a$'staff_offer_spot', 'staff_wl_freed',$a$,
     $b$'staff_offer_spot', 'staff_wl_freed', 'staff_give_also',$b$)
  ) v(fn, a, b) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.b in d) > 0 then raise notice '%: already changed', p.fn; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception '%: the text to change was found % times, not once: %', p.fn, n, left(p.a, 80); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

-- ── 5. The rider's doors ────────────────────────────────────────────────────────────────────────────────────────────
-- What an open ticket asks: the account's own bookings among p_entry_ids (twenty at most).
create or replace function public.customer_booking_state(p_id text, p_token text, p_entry_ids text[])
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_entry_ids is null or cardinality(p_entry_ids) > 20 then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', q.id, 'session_id', q.session_id, 'status', q.status, 'approval', q.approval, 'queue_num', q.queue_num,
             'type_preference', q.type_preference, 'size', q.size, 'price', q.price, 'promoted_at', q.promoted_at,
             'wl_told_at', q.wl_told_at, 'here_at', q.here_at, 'closed', s.wl_closed_at is not null,
             'offer', case when o.id is not null then jsonb_build_object(
                        'token', o.token, 'expires_at', o.expires_at, 'second', o.type is not null,
                        'type', coalesce(o.type, q.type_preference), 'size', case when o.type is null then q.size else o.size end,
                        'price', case when o.type is null then q.price when coalesce(q.promo_code, '') = '' and not coalesce(q.paid, false)
                                      then _fare_now(q.session_id, q.id, o.type) end) end)
             order by q.session_date, q.queue_num, q.id)
      from queue_entries q
      left join sessions s on s.id = q.session_id
      left join waitlist_offers o on o.booking_id = q.id and o.session_id = q.session_id and o.status = 'open'
                                 and o.expires_at > now() and q.status = 'waitlist'
     where q.customer_id = p_id and q.id = any(p_entry_ids)), '[]'::jsonb));
end $$;

-- The rider answered "You have a place". Only bookings that hold a place; with p_coming they are coming, too.
create or replace function public.customer_wl_told(p_id text, p_token text, p_entry_ids text[], p_coming boolean default false)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_n int;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_entry_ids is null or cardinality(p_entry_ids) > 20 then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  update queue_entries q
     set wl_told_at = coalesce(q.wl_told_at, now()),
         coming_at = case when coalesce(p_coming, false) and q.status = 'waiting' and coalesce(q.approval, 'approved') = 'approved'
                          then now() else q.coming_at end
   where q.customer_id = p_id and q.id = any(p_entry_ids) and q.status in ('waiting', 'active', 'done');
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  return jsonb_build_object('ok', true, 'n', v_n);
end $$;

-- "I'm here", for every rider of the account who waits on that booking's session. p_ok: the phone was at the venue (yes or
-- no; null when it was not asked). A second tap keeps the first time.
create or replace function public.booking_here(p_id text, p_token text, p_entry_id text, p_here boolean, p_ok boolean default null)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_sid text; s sessions%rowtype; v_go timestamptz; v_start timestamptz; v_at timestamptz; v_n int;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_here is null then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  select q.session_id into v_sid from queue_entries q where q.id = p_entry_id and q.customer_id = p_id and q.status = 'waitlist';
  if v_sid is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  select * into s from sessions where id = v_sid;
  if not found or s.status = 'deleted' or s.cancelled_at is not null or s.ride_status is not distinct from 'cancelled' then
    return jsonb_build_object('ok', false, 'error', 'gone');
  end if;
  begin
    v_go := _sess_turn_up(s);
    select w.starts_at into v_start from _session_window(s) w;
  exception when others then v_start := null; end;
  if v_go is null or v_start is null then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  if now() < least(v_go, v_start) then return jsonb_build_object('ok', false, 'error', 'early'); end if;
  if now() >= v_start + interval '1 hour' then return jsonb_build_object('ok', false, 'error', 'late'); end if;
  update queue_entries q
     set here_at = case when not p_here then null when q.here_at >= least(v_go, v_start) then q.here_at else now() end,
         here_ok = case when p_here then coalesce(p_ok, q.here_ok) end
   where q.session_id = v_sid and q.customer_id = p_id and q.status = 'waitlist';
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  select min(q.here_at) into v_at from queue_entries q
   where q.session_id = v_sid and q.customer_id = p_id and q.status = 'waitlist';
  return jsonb_build_object('ok', true, 'here_at', v_at);
end $$;

-- The other types one waiting booking would also take; null or {} for none. Where one of them has a place by the time it
-- is saved, the waitlist moves at once, in its own order: status says whether this booking got it.
create or replace function public.booking_wl_also(p_id text, p_token text, p_entry_id text, p_also jsonb)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_sid text; q queue_entries%rowtype; s sessions%rowtype; k text; v jsonb; v_out jsonb := '{}'::jsonb; v_hid text[]; v_ended boolean;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_also is not null and jsonb_typeof(p_also) not in ('object', 'null') then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  -- the locks of a promotion first, the row after them: a promotion holds them when it wants this very row
  select x.session_id into v_sid from queue_entries x where x.id = p_entry_id and x.customer_id = p_id and x.status = 'waitlist';
  if v_sid is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  perform _wl_also_lock(v_sid, true);
  perform pg_advisory_xact_lock(hashtext('promote:' || v_sid));
  select * into q from queue_entries x where x.id = p_entry_id and x.customer_id = p_id for update;
  if q.id is null or q.status <> 'waitlist' or q.session_id is distinct from v_sid then
    return jsonb_build_object('ok', false, 'error', 'gone');
  end if;
  select * into s from sessions where id = v_sid;
  begin v_ended := (select w.ends_at from _session_window(s) w) <= now();
  exception when others then v_ended := false; end;
  if s.id is null or s.status = 'deleted' or s.cancelled_at is not null or s.ride_status is not distinct from 'cancelled' then
    return jsonb_build_object('ok', false, 'error', 'gone');
  end if;
  if coalesce(v_ended, false) then return jsonb_build_object('ok', false, 'error', 'late'); end if;
  if p_also is not null and jsonb_typeof(p_also) = 'object' and p_also <> '{}'::jsonb then
    if coalesce(s.ride_kind, '') = 'petromin' or coalesce(s.needs_approval, false)
       or coalesce(q.type_preference, '') not in ('Road', 'Hybrid', 'Mountain', 'Gravel', 'Road Carbon')
       or (select count(*) from jsonb_object_keys(p_also)) > 4 then
      return jsonb_build_object('ok', false, 'error', 'bad');
    end if;
    select array(select btrim(x) from unnest(string_to_array(coalesce(c.hidden_types, ''), ',')) x) into v_hid
      from customers c where c.id = p_id;
    for k, v in select * from jsonb_each(p_also) loop
      if k not in ('Road', 'Hybrid', 'Mountain', 'Gravel') or k = q.type_preference
         or k = any(coalesce(s.closed_types, '{}'::text[])) or k = any(coalesce(v_hid, '{}'::text[]))
         or _type_places(s.id, k) is null
         or jsonb_typeof(v) not in ('string', 'null') or coalesce(v #>> '{}', '') not in ('', 'XS', 'S', 'M', 'L', 'XL')
         or not _wl_also_pays(q, k) then
        return jsonb_build_object('ok', false, 'error', 'bad');
      end if;
      v_out := v_out || jsonb_build_object(k, coalesce(v #>> '{}', ''));
    end loop;
  end if;
  update queue_entries set wl_also = nullif(v_out, '{}'::jsonb) where id = q.id;
  -- an open offer of a type no longer wanted goes to the next in line
  update waitlist_offers o set status = 'closed'
   where o.booking_id = q.id and o.status = 'open' and o.type is not null and not (v_out ? o.type);
  if found or v_out <> '{}'::jsonb then
    perform _wl_also_recount(v_sid);
    begin
      perform _promote_next_waitlist(v_sid);
    exception when others then null;   -- the answer is saved all the same
    end;
  end if;
  select * into q from queue_entries x where x.id = p_entry_id;
  return jsonb_build_object('ok', true, 'wl_also', q.wl_also, 'status', q.status, 'type_preference', q.type_preference,
                            'size', q.size, 'price', q.price);
end $$;

-- Staff give a waiting rider the place of another type they would take, in one write: the booking has the type and the place,
-- or stays as it was. The places are counted by staff_give_spot, whose words it raises. A price that is the type's fare, or
-- comes of a code, follows the new type; one staff set by hand stays, and so does a paid one.
create or replace function public.staff_give_also(p_session_id text, p_booking_id text, p_type text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare q queue_entries%rowtype; v_sz text;
begin
  if not coalesce((select _staff_mod('queue', true)), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  perform _wl_also_lock(p_session_id, true);
  perform pg_advisory_xact_lock(hashtext('promote:' || p_session_id));
  select * into q from queue_entries x where x.id = p_booking_id and x.session_id = p_session_id and x.status = 'waitlist' for update;
  if q.id is null or not coalesce(q.wl_also ? p_type, false) then raise exception 'NOT_WAITLISTED' using errcode = 'P0001'; end if;
  if exists (select 1 from sessions s where s.id = p_session_id and p_type = any(coalesce(s.closed_types, '{}'::text[]))) then
    raise exception 'NO_PLACE' using errcode = 'P0001';
  end if;
  v_sz := coalesce(q.wl_also ->> p_type, '');
  if coalesce(q.promo_code, '') <> '' or q.price is not distinct from _fare_now(q.session_id, q.id, q.type_preference) then
    perform set_config('mm.wl_also', '1', true);
  end if;
  update queue_entries set type_preference = p_type, size = case when v_sz in ('XS', 'S', 'M', 'L', 'XL') then v_sz else '' end where id = q.id;
  perform set_config('mm.wl_also', '', true);
  perform staff_give_spot(p_session_id, p_booking_id);
  select * into q from queue_entries x where x.id = p_booking_id;
  return jsonb_build_object('ok', true, 'id', q.id, 'type', q.type_preference, 'size', q.size, 'price', q.price);
end $$;
revoke all on function public.staff_give_also(text, text, text) from public, anon, authenticated;
grant execute on function public.staff_give_also(text, text, text) to authenticated;

revoke all on function public.customer_booking_state(text, text, text[]) from public, anon, authenticated;
revoke all on function public.customer_wl_told(text, text, text[], boolean) from public, anon, authenticated;
revoke all on function public.booking_here(text, text, text, boolean, boolean) from public, anon, authenticated;
revoke all on function public.booking_wl_also(text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.customer_booking_state(text, text, text[]) to anon, authenticated;
grant execute on function public.customer_wl_told(text, text, text[], boolean) to anon, authenticated;
grant execute on function public.booking_here(text, text, text, boolean, boolean) to anon, authenticated;
grant execute on function public.booking_wl_also(text, text, text, jsonb) to anon, authenticated;

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text; b record;
begin
  for b in select * from _xp25_before loop
    if not exists (select 1 from pg_proc p where p.oid = b.sig::regprocedure and p.proowner = b.proowner and p.prosecdef = b.prosecdef
                     and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg and coalesce(p.proacl::text, '') = b.acl) then
      raise exception '% changed its owner, its rights or its attributes', b.sig;
    end if;
  end loop;
  if (select count(*) from _xp25_before) <> 13 then raise exception 'the thirteen functions were not all read before the change'; end if;
  foreach f in array array['_wl_also_held(text,text,text)', '_wl_also_room(sessions,text,text)', '_wl_also_pays(queue_entries,text)',
                           '_wl_also_fit(queue_entries,sessions)', '_wl_also_seat(text,text,text)', '_wl_also_promote(text)',
                           '_wl_also_offers(text,integer,integer,integer)', '_wl_offer_min(text)',
                           '_wl_also_lock(text,boolean)', '_wl_also_recount(text)', '_wl_type_left(sessions,text,text)',
                           '_wl_also_addons(queue_entries)', '_wl_type_seat(text)',
                           'customer_booking_state(text,text,text[])', 'customer_wl_told(text,text,text[],boolean)',
                           'booking_here(text,text,text,boolean,boolean)', 'booking_wl_also(text,text,text,jsonb)'] loop
    if not exists (select 1 from pg_proc p where p.oid = ('public.' || f)::regprocedure and p.prosecdef
                     and 'search_path=public' = any(coalesce(p.proconfig, '{}'))) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') is distinct from (f !~ '^_')
       or has_function_privilege('authenticated', 'public.' || f, 'execute') is distinct from (f !~ '^_') then
      raise exception '%: its rights are not as written here', f;
    end if;
  end loop;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
        and proname in ('customer_booking_state', 'customer_wl_told', 'booking_here', 'booking_wl_also')) <> 4 then
    raise exception 'a rider''s function here is missing or has a second overload';
  end if;
  if has_function_privilege('anon', 'public.staff_give_also(text,text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_give_also(text,text,text)', 'execute')
     or not ('staff_give_also' = any(public._pii_min_rpcs())) then
    raise exception 'staff_give_also: its rights are not as written here';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'queue_entries_wl_marks' and tgenabled <> 'D')
     or not exists (select 1 from pg_trigger where tgname = 'sessions_wl_reopen_guard' and tgenabled <> 'D')
     or not exists (select 1 from pg_trigger where tgname = 'sessions_wl_reopen' and tgenabled <> 'D') then
    raise exception 'a trigger here is missing or off';
  end if;
  if not exists (select 1 from pg_class where oid = 'public.desk_queue_entries'::regclass and 'security_barrier=true' = any(reloptions))
     or has_table_privilege('anon', 'public.desk_queue_entries', 'select') then
    raise exception 'desk_queue_entries lost its barrier or its rights';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227140000', 'xp25_waitlist')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

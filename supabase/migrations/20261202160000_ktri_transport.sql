-- ============================================================================
-- KAUST Triathlon Transport, a kind of session inside MicroMobility Experiences (the user, 2026-12-02: "add a new
-- service to be reserved that allows community members to book a seat on the bus heading to kaust triathlon, the
-- meeting point is the same as saturday social ride the gathering time will be announced later add 2 types of
-- services, one is the bus heading to kaust for 100 sar the second is the van taking their bike to kaust for 50 sar,
-- and if both together it costs 135 sar"). Their picks: paid by bank transfer with a proof picture that staff approve
-- (as the Arena race); no place limit (500 places); featured in Experiences and offered inside the KAUST Triathlon
-- booking; the bus and the van go to KAUST and come back.
--
-- ride_kind 'ktbus', event_kind 'community', open_to_all false (members only: _community_booking_gate), paid_ride true,
-- sessions.price 0 (the option prices each booking), session id suffix -kb. The rider's own bike rides on the van, so
-- the booking takes no bike (type 'None'), no promo code, no wallet credit.
--   1. queue_entries.kt_trans: 'bus' (a seat on the bus, 100), 'van' (the rider's bike on the van, 50) or 'both'
--      (135). A ktbus row without it is not finished: the app asks the option again.
--   2. _kt_trans_price(opt): the option's price, the one place the three prices live on the server.
--   3. _fare_now: a ktbus place costs its option's price (null option: the session's price, 0).
--   4. trg_enforce_booking_price_kb (fires after trg_enforce_booking_price, before _xp and the house guard): a ktbus
--      row's price is its option's, set by the server whatever a client sent (staff may re-price a row by hand while its
--      option stays the same); a code is never spent on it.
--   5. customer_set_kt_trans(p_id, p_token, p_entry, p_opt) -> jsonb: the rider sets the option on their own live
--      ktbus place (NOT_MEMBER, NOT_KTBUS, BAD_OPT, PAID once staff approved the transfer). Answers
--      {ok, kt_trans, price}.
--   6. _ktbus_entry_guard: one live place per account on a ktbus session (ONE_PER_SESSION), as the tee painting's.
--   7. The transfer proof and staff's approval are the Arena race's (customer_vl_ticket with p_answer 'buy' and the
--      picture, vl_receipts, staff_vl_receipt, staff_vl_receipt_put): each now takes a ktbus row too; 'have' is
--      refused on ktbus as on the Arena race. Approved = paid, pay_method 'transfer'.
--   8. _mt_core: a ktbus transfer is MicroMobility's own money (the bank account is ours, unlike the Arena race's,
--      whose transfers go to the organiser), so it counts in the month's ride revenue. Patched in place from the live
--      text; when the anchors are not found it is left alone with a notice (the revenue report then leaves ktbus
--      transfers out, as every transfer).
--   9. The kind where the server names kinds: the promo kind list, _session_kind, _updates_key, _vol_sess_name,
--      staff_record_waiver (the activity waiver), calendar_feed (a featured kind), push words 'kind:ktbus'.
-- Functions are restated from their latest text in this folder (20261125170000 for _session_kind, _vol_sess_name and
-- calendar_feed; 20261123150000 for _updates_key, staff_record_waiver, _fare_now; 20261102190000 for
-- customer_vl_ticket; 20261119000400 for staff_vl_receipt and staff_vl_receipt_put) with the one change; SECURITY
-- DEFINER (where it was) and the search_path are kept.
--
-- Safe before the app: nothing reads 'ktbus' until a session of that kind exists, and the session row is a separate
-- script (supabase/checks/ktri-transport-session-2026-12-04.sql) run only after the app that knows the kind is live.
-- Undo: drop trigger trg_enforce_booking_price_kb and queue_entries_ktbus_guard on public.queue_entries; drop function
--       public._kt_trans_price_trg(), public._ktbus_entry_guard(), public.customer_set_kt_trans(text,text,text,text),
--       public._kt_trans_price(text); alter table public.queue_entries drop column kt_trans; delete from
--       public.push_words where key = 'kind:ktbus'; re-run the restated functions from the files named above.
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- ── 1. The option on the booking ──────────────────────────────────────────────
alter table public.queue_entries add column if not exists kt_trans text;
alter table public.queue_entries drop constraint if exists queue_entries_kt_trans_chk;
alter table public.queue_entries add constraint queue_entries_kt_trans_chk
  check (kt_trans is null or kt_trans in ('bus', 'van', 'both'));
comment on column public.queue_entries.kt_trans is
  'KAUST Triathlon Transport: bus (seat, 100), van (bike, 50) or both (135); null = not picked yet (20261202160000).';

-- ── 2. The three prices ───────────────────────────────────────────────────────
create or replace function public._kt_trans_price(p_opt text)
 returns numeric
 language sql
 immutable
 set search_path to 'public'
as $function$
  select case p_opt when 'bus' then 100::numeric when 'van' then 50::numeric when 'both' then 135::numeric end
$function$;
revoke all on function public._kt_trans_price(text) from public, anon, authenticated;

-- ── 3. A place's price: the option's on a ktbus place ─────────────────────────
create or replace function public._fare_now(p_session_id text, p_entry_id text, p_type text)
 returns numeric
 language sql
 stable
 set search_path to 'public'
as $function$
  select case
    when coalesce(s.event_kind, '') = 'community' and not coalesce(s.paid_ride, false) then 0
    when coalesce(s.ride_kind, '') = 'ktbus'
      then coalesce((select _kt_trans_price(q.kt_trans) from queue_entries q where q.id = p_entry_id),
                    least(greatest(coalesce(s.price, 0), 0), 5000))
    when coalesce(s.ride_kind, '') in ('event', 'vlap', 'arena', 'paint') then least(greatest(coalesce(s.price, 0), 0), 5000)
    else coalesce(_booking_fare(p_entry_id, coalesce(s.ride_kind, ''), p_type),
                  case when coalesce(p_type, '') = 'Own' then null
                       else (select max(price) from ride_prices) end)
  end
  from sessions s where s.id = p_session_id
$function$;
revoke all on function public._fare_now(text, text, text) from public, anon, authenticated;

-- ── 4. The server sets a ktbus row's price from its option ────────────────────
create or replace function public._kt_trans_price_trg()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_rk text; v_staff boolean;
begin
  select coalesce(s.ride_kind, '') into v_rk from sessions s where s.id = new.session_id;
  if coalesce(v_rk, '') <> 'ktbus' then
    if new.kt_trans is not null then new.kt_trans := null; end if;   -- the option belongs to a ktbus place alone
    return new;
  end if;
  v_staff := coalesce((select is_staff()), false);
  if not v_staff and coalesce(new.promo_code, '') <> '' then new.promo_code := null; end if;   -- no codes on the transport
  -- a paid row keeps what was paid; staff may re-price a row by hand while its option stays as it was
  if coalesce(new.paid, false) then return new; end if;
  if v_staff and tg_op = 'UPDATE' and new.kt_trans is not distinct from old.kt_trans then return new; end if;
  new.price := coalesce(_kt_trans_price(new.kt_trans), 0);
  return new;
end $function$;
revoke all on function public._kt_trans_price_trg() from public, anon, authenticated;
drop trigger if exists trg_enforce_booking_price_kb on public.queue_entries;
create trigger trg_enforce_booking_price_kb
  before insert or update on public.queue_entries
  for each row execute function public._kt_trans_price_trg();

-- ── 5. The rider picks (or changes) the option ────────────────────────────────
create or replace function public.customer_set_kt_trans(p_id text, p_token text, p_entry text, p_opt text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  v_o text := lower(btrim(coalesce(p_opt, '')));
  x record;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    raise exception 'DENIED' using errcode = '42501';
  end if;
  if v_o not in ('bus', 'van', 'both') then
    raise exception 'BAD_OPT' using errcode = '22023', detail = 'BAD_OPT';
  end if;
  select q.id, q.paid, q.pay_method, q.status, coalesce(s.ride_kind, '') as rk into x
    from queue_entries q join sessions s on s.id = q.session_id
   where q.id = p_entry and q.customer_id = p_id
   for update of q;
  if not found or x.rk <> 'ktbus' or coalesce(x.status, '') in ('cancelled', 'removed', 'noshow', 'done') then
    raise exception 'NOT_KTBUS' using errcode = 'P0001', detail = 'NOT_KTBUS';
  end if;
  if not exists (select 1 from customer_tags ct join tags tg on tg.id = ct.tag_id
                  where ct.customer_id = p_id and lower(tg.slug) = 'saturday'
                    and _ctag_active(ct.starts_at, ct.expires_at)) then
    raise exception 'NOT_MEMBER' using errcode = 'P0001', detail = 'NOT_MEMBER';
  end if;
  if coalesce(x.paid, false) then
    raise exception 'PAID' using errcode = 'P0001', detail = 'PAID';
  end if;
  update queue_entries set kt_trans = v_o where id = p_entry;   -- the price follows (trg_enforce_booking_price_kb)
  return (select jsonb_build_object('ok', true, 'kt_trans', q.kt_trans, 'price', q.price) from queue_entries q where q.id = p_entry);
end $function$;
revoke all on function public.customer_set_kt_trans(text, text, text, text) from public;
grant execute on function public.customer_set_kt_trans(text, text, text, text) to anon, authenticated;

-- ── 6. One place per account on a ktbus session ───────────────────────────────
create or replace function public._ktbus_entry_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  s record;
  _live int;
begin
  if new.customer_id is null or (select is_staff()) then return new; end if;
  select x.ride_kind, x.event_kind into s from sessions x where x.id = new.session_id;
  if not found or coalesce(s.ride_kind, '') <> 'ktbus' or coalesce(s.event_kind, '') <> 'community' then
    return new;
  end if;
  if coalesce(new.status, '') in ('cancelled', 'removed', 'noshow', 'done') then return new; end if;
  if tg_op = 'UPDATE' and old.session_id is not distinct from new.session_id
     and coalesce(old.status, '') not in ('cancelled', 'removed', 'noshow') then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('ridecap:' || coalesce(new.session_id, '') || ':' || new.customer_id));
  select count(*) into _live
    from queue_entries q
   where q.session_id = new.session_id
     and q.customer_id = new.customer_id
     and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')
     and q.id <> new.id;
  if _live >= 1 then
    raise exception 'One place per person on this session.' using detail = 'ONE_PER_SESSION';
  end if;
  return new;
end $function$;
revoke execute on function public._ktbus_entry_guard() from public, anon, authenticated;
drop trigger if exists queue_entries_ktbus_guard on public.queue_entries;
create trigger queue_entries_ktbus_guard
  before insert or update of status, session_id on public.queue_entries
  for each row execute function public._ktbus_entry_guard();

-- ── 7. The transfer proof and staff's approval take a ktbus place ─────────────
create or replace function public.customer_vl_ticket(p_id text, p_token text, p_entry_id text, p_answer text, p_img text default null)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  v_a text := lower(btrim(coalesce(p_answer, '')));
  v_img text := nullif(btrim(coalesce(p_img, '')), '');
  v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  v_kind text;
begin
  if not _cust_token_ok(p_id, p_token) then return false; end if;
  if v_a not in ('have', 'buy') or (v_img is not null and v_a <> 'buy') then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'vl_ticket';
  end if;
  if v_img is not null and (v_img !~ '^data:image/(jpeg|png|webp);base64,' or length(v_img) > 3000000) then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'vl_receipt';
  end if;
  select s.ride_kind into v_kind
    from queue_entries x join sessions s on s.id = x.session_id
   where x.id = p_entry_id
     and x.customer_id = p_id
     and coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus') -- KAUST Triathlon Transport (20261202160000)
     and coalesce(x.status, '') not in ('cancelled', 'removed', 'noshow')
   for update of x;
  if not found then return false; end if;
  -- the Arena race and the KAUST transport have no "I already have a ticket": the QR code and the number wait for the payment
  if v_kind in ('arena', 'ktbus') and v_a = 'have' then return false; end if;
  if v_img is not null then
    insert into vl_receipts (entry_id, customer_id, img) values (p_entry_id, p_id, v_img)
    on conflict (entry_id) do update set img = excluded.img, customer_id = excluded.customer_id, created_at = now();
    -- the receipt waits for staff (staff_vl_receipt); a transfer they had confirmed waits again for the new picture
    update queue_entries
       set vl_ticket = 'buy', vl_ticket_at = v_now, vl_receipt_at = v_now,
           paid = case when pay_method = 'transfer' then false else paid end,
           pay_method = case when pay_method = 'transfer' then null else pay_method end
     where id = p_entry_id;
  else
    update queue_entries set vl_ticket = v_a, vl_ticket_at = v_now where id = p_entry_id;
  end if;
  return true;
end $function$;
revoke all on function public.customer_vl_ticket(text, text, text, text, text) from public;
grant execute on function public.customer_vl_ticket(text, text, text, text, text) to anon, authenticated;

create or replace function public.staff_vl_receipt(p_entry_id text, p_ok boolean)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
AS $function$
declare
  v_paid boolean;
  v_method text;
  v_rc text;
  v_status text;
begin
  /* staff who may change Bookings, as the app's Confirm / Not valid / Upload buttons (bh18 app28-1): is_staff()
     let a view-only Owner account, or a staffer without Bookings editing, mark a booking paid by transfer */
  if not coalesce((select public._staff_mod('queue', true)), false) then
    raise exception 'STAFF_ONLY: staff only' using errcode = '42501';
  end if;
  select coalesce(x.paid, false), x.pay_method, x.vl_receipt_at, x.status
    into v_paid, v_method, v_rc, v_status
    from queue_entries x join sessions s on s.id = x.session_id
   where x.id = p_entry_id and coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus') -- KAUST Triathlon Transport (20261202160000)
   for update of x;
  if not found or v_rc is null then return 'missing'; end if;
  if coalesce(p_ok, false) then
    /* a booking cancelled, removed or marked no-show is not marked paid by its receipt, as staff_vl_receipt_put
       refuses it; sending the receipt back still works (bh11 sql08-3) */
    if coalesce(v_status, '') in ('cancelled', 'removed', 'noshow') then return 'gone'; end if;
    if v_paid and coalesce(v_method, '') <> 'transfer' then return 'desk'; end if;
    update queue_entries set paid = true, pay_method = 'transfer', card_amount = null where id = p_entry_id;
    return 'confirmed';
  end if;
  update queue_entries
     set vl_receipt_at = null,
         paid = case when pay_method = 'transfer' then false else paid end,
         pay_method = case when pay_method = 'transfer' then null else pay_method end
   where id = p_entry_id;
  delete from vl_receipts where entry_id = p_entry_id;
  return 'returned';
end $function$;
revoke all on function public.staff_vl_receipt(text, boolean) from public, anon;
grant execute on function public.staff_vl_receipt(text, boolean) to authenticated;

create or replace function public.staff_vl_receipt_put(p_entry_id text, p_img text)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_img text := nullif(btrim(coalesce(p_img, '')), '');
  v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  v_paid boolean;
  v_method text;
  v_cust text;
begin
  /* staff who may change Bookings, as the app's Confirm / Not valid / Upload buttons (bh18 app28-1): is_staff()
     let a view-only Owner account, or a staffer without Bookings editing, mark a booking paid by transfer */
  if not coalesce((select public._staff_mod('queue', true)), false) then
    raise exception 'STAFF_ONLY: staff only' using errcode = '42501';
  end if;
  if v_img is null or v_img !~ '^data:image/(jpeg|png|webp);base64,' or length(v_img) > 3000000 then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'vl_receipt';
  end if;
  select coalesce(x.paid, false), x.pay_method, x.customer_id
    into v_paid, v_method, v_cust
    from queue_entries x join sessions s on s.id = x.session_id
   where x.id = p_entry_id
     and coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus') -- KAUST Triathlon Transport (20261202160000)
     and coalesce(x.status, '') not in ('cancelled', 'removed', 'noshow')
   for update of x;
  if not found then return 'missing'; end if;
  insert into vl_receipts (entry_id, customer_id, img) values (p_entry_id, v_cust, v_img)
  on conflict (entry_id) do update set img = excluded.img, customer_id = excluded.customer_id, created_at = now();
  if v_paid and coalesce(v_method, '') <> 'transfer' then
    update queue_entries set vl_ticket = 'buy', vl_ticket_at = v_now, vl_receipt_at = v_now where id = p_entry_id;
    return 'desk';
  end if;
  update queue_entries
     set vl_ticket = 'buy', vl_ticket_at = v_now, vl_receipt_at = v_now,
         paid = true, pay_method = 'transfer', card_amount = null
   where id = p_entry_id;
  return 'confirmed';
end $function$;
revoke all on function public.staff_vl_receipt_put(text, text) from public, anon;
grant execute on function public.staff_vl_receipt_put(text, text) to authenticated;

-- ── 8. A ktbus transfer is ride revenue (patched in place) ────────────────────
create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if position(b in def) > 0 then return def; end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;
do $do$
declare v text;
begin
  v := pg_get_functiondef('public._mt_core(date,date)'::regprocedure);
  begin
    v := pg_temp._once(v, $a$select id, left(session_date, 7) as m, coalesce(capacity, 12) as cap$a$,
                          $b$select id, left(session_date, 7) as m, coalesce(capacity, 12) as cap, coalesce(ride_kind, '') as rk$b$);
    v := pg_temp._once(v, $a$select s.m, q.session_id,$a$, $b$select s.m, s.rk, q.session_id,$b$);
    v := pg_temp._once(v, $a$coalesce(sum(amt) filter (where paid and status not in ('cancelled', 'removed') and pay_method is distinct from 'transfer'), 0) as rev_rides$a$,
                          $b$coalesce(sum(amt) filter (where paid and status not in ('cancelled', 'removed') and (pay_method is distinct from 'transfer' or rk = 'ktbus')), 0) as rev_rides$b$);
  exception when others then
    raise notice '_mt_core left as it was (%): ktbus transfers stay out of the revenue report', sqlerrm;
    v := null;
  end;
  if v is not null then execute v; end if;
end $do$;

-- ── 9. The kind where the server names kinds ──────────────────────────────────
alter table public.promo_codes drop constraint if exists promo_codes_ride_kind_known;
alter table public.promo_codes add constraint promo_codes_ride_kind_known
  check (ride_kind is null or ride_kind in ('jcc','saturday','petromin','swim','workshop','snd96','event','runher','vlap','arena','defe5k','blood','yoga','farm','ktri','paint','wed','ktbus'));

create or replace function public._session_kind(p_session text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case
           when s.ride_kind = 'snd96' then 'snd96'
           when coalesce(s.event_kind, '') <> 'community' then 'jcc'
           when s.ride_kind in ('event','petromin','swim','workshop','runher','vlap','arena','defe5k','blood','yoga','farm','ktri','paint','wed','ktbus') then s.ride_kind
           else 'saturday'
         end
    from sessions s where s.id = p_session
$function$;
revoke execute on function public._session_kind(text) from public, anon, authenticated;

create or replace function public._updates_key(p_key text, p_session text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when _session_kind(p_session) in ('swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'blood', 'yoga', 'farm', 'ktri', 'paint', 'ktbus')
              then p_key || '_s' else p_key end;
$function$;
revoke execute on function public._updates_key(text, text) from public, anon, authenticated;

create or replace function public._vol_sess_name(p_session text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when s.ride_kind in ('saturday', 'petromin', 'swim', 'workshop', 'snd96', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'blood', 'yoga', 'farm', 'ktri', 'paint', 'wed', 'ktbus')
              then coalesce(nullif(btrim(s.title), ''),
                            case s.ride_kind when 'saturday' then 'Saturday Social Ride' when 'petromin' then 'Petromin night' /* the user's pick, 2026-11-10 (20261110235400) */
                              when 'swim' then 'Triathlon Pool Session' when 'workshop' then 'T100 Triathlon Prep'
                              when 'snd96' then 'Saudi National Day 96 Ride' when 'event' then 'Event' when 'runher' then 'Run for Her'
                              when 'vlap' then 'Victory Lap' when 'arena' then 'Arena Heros Hybrid Race' when 'defe5k' then 'DEFE 5KM Run'
                              when 'yoga' then 'Hatha Yoga for Cyclists' /* 20261112120000 */
                              when 'farm' then 'Farm House Night' /* 20261114130000 */
                              when 'ktri' then 'KAUST Triathlon' /* 20261122150000 */
                              when 'paint' then 'Tee Painting Workshop' /* 20261123150000 */
                              when 'wed' then 'Wednesday Community Ride' /* 20261125170000 */
                              when 'ktbus' then 'KAUST Triathlon Transport' /* 20261202160000 */
                              else 'MicroMobility Blood Donation' end) /* 20261122120000 */
              else 'Jeddah Corniche Circuit' end
    from sessions s where s.id = p_session
$function$;
revoke all on function public._vol_sess_name(text) from public, anon, authenticated;

create or replace function public.staff_record_waiver(p_entry_ids text[], p_version text, p_op text default null::text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_ids text[]; v_pre text; v_kind text; v_n int := 0; r record;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select array_agg(distinct x) into v_ids from unnest(coalesce(p_entry_ids, '{}'::text[])) x where nullif(btrim(x), '') is not null;
  if v_ids is null or array_length(v_ids, 1) > 20 then
    raise exception 'BAD_INPUT: one to twenty bookings' using errcode = '22023';
  end if;
  if coalesce(p_version, '') !~ '^((swim|activity|blood|farm)-)?[0-9]{4}-[0-9]{2}-v[0-9]{1,6}$' then
    raise exception 'WAIVER_REQUIRED' using errcode = 'P0001';
  end if;
  if _waiver_outdated(p_version) then
    raise exception 'WAIVER_OUTDATED' using errcode = 'P0001';
  end if;
  v_pre := coalesce(substring(p_version from '^(swim|activity|blood|farm)-'), '');
  for r in select q.id, q.status, s.event_kind, s.ride_kind
             from queue_entries q left join sessions s on s.id = q.session_id
            where q.id = any(v_ids)
              for update of q loop
    v_n := v_n + 1;
    if r.status not in ('waiting', 'waitlist', 'active') then
      raise exception 'BAD_BOOKING_STATE: % is %', r.id, r.status;
    end if;
    v_kind := case when coalesce(r.event_kind, '') = 'community' and coalesce(r.ride_kind, '') <> 'snd96' then
                (case when r.ride_kind = 'swim' then 'swim' when r.ride_kind = 'blood' then 'blood'
                      when r.ride_kind = 'farm' then 'farm'
                      when r.ride_kind in ('workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'yoga', 'ktri', 'paint', 'ktbus') then 'activity'
                      else '' end)
              else '' end;
    if v_pre <> v_kind then
      raise exception 'WAIVER_OUTDATED' using errcode = 'P0001';
    end if;
  end loop;
  if v_n <> array_length(v_ids, 1) then raise exception 'BOOKING_NOT_FOUND'; end if;
  with u as (
    update queue_entries q
       set waiver_at = to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
           waiver_version = p_version
     where q.id = any(v_ids) and coalesce(q.waiver_version, '') = ''
    returning q.id)
  insert into audit_log (tbl, row_id, op, changed)
  select 'queue_entries', u.id, 'UPDATE',
         jsonb_build_object('waiver_version', jsonb_build_object('old', null, 'new', p_version),
                            'waiver_by', jsonb_build_object('old', null, 'new', 'desk: ' || coalesce(nullif(left(btrim(coalesce(p_op, '')), 40), ''), 'staff')))
    from u;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'stamped', v_n);
end
$function$;
revoke all on function public.staff_record_waiver(text[], text, text) from public, anon, authenticated;
grant execute on function public.staff_record_waiver(text[], text, text) to authenticated;

-- The club's calendar: the kind is its own and featured as made (FEAT_KINDS)
do $do$
declare v text;
begin
  v := pg_get_functiondef('public.calendar_feed(text)'::regprocedure);
  v := pg_temp._once(v,
    $a$'blood', 'yoga', 'farm', 'event', 'ktri', 'paint', 'wed') then s.ride_kind$a$,
    $b$'blood', 'yoga', 'farm', 'event', 'ktri', 'paint', 'wed', 'ktbus') then s.ride_kind$b$);
  v := pg_temp._once(v,
    $a$k.kind in ('saturday', 'petromin', 'swim', 'defe5k', 'yoga', 'farm', 'ktri', 'paint', 'wed')$a$,
    $b$k.kind in ('saturday', 'petromin', 'swim', 'defe5k', 'yoga', 'farm', 'ktri', 'paint', 'wed', 'ktbus')$b$);
  v := pg_temp._once(v,
    $a$then k.kind in ('yoga', 'defe5k', 'farm', 'ktri', 'paint')$a$,
    $b$then k.kind in ('yoga', 'defe5k', 'farm', 'ktri', 'paint', 'ktbus')$b$);
  execute v;
end $do$;

insert into public.push_words (key, lang, title, body) values
  ('kind:ktbus', 'en', 'KAUST Triathlon Transport', ''),         ('kind:ktbus', 'ar', 'النقل إلى ترايثلون كاوست', ''),
  ('kind:ktbus', 'fr', 'Transport KAUST Triathlon', ''),          ('kind:ktbus', 'es', 'Transporte al KAUST Triathlon', ''),
  ('kind:ktbus', 'pt', 'Transporte para o KAUST Triathlon', ''), ('kind:ktbus', 'ur', 'کاؤسٹ ٹرائتھلون ٹرانسپورٹ', ''),
  ('kind:ktbus', 'hi', 'KAUST ट्रायथलॉन ट्रांसपोर्ट', ''),          ('kind:ktbus', 'tl', 'Sakay papuntang KAUST Triathlon', ''),
  ('kind:ktbus', 'ne', 'KAUST ट्रायथलन यातायात', ''),             ('kind:ktbus', 'bn', 'KAUST ট্রায়াথলন পরিবহন', ''),
  ('kind:ktbus', 'ms', 'Pengangkutan KAUST Triathlon', '')
on conflict (key, lang) do update set title = excluded.title, body = excluded.body;

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['_session_kind','_updates_key','_vol_sess_name','staff_record_waiver','calendar_feed',
                           'customer_set_kt_trans','_ktbus_entry_guard','_kt_trans_price_trg','customer_vl_ticket',
                           'staff_vl_receipt','staff_vl_receipt_put'] loop
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f
                     and p.prosrc like '%ktbus%') and f not in ('customer_set_kt_trans') then
      raise exception '% does not know the ktbus kind', f;
    end if;
  end loop;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = '_fare_now'
                   and p.prosrc like '%''ktbus''%') then
    raise exception '_fare_now does not price the ktbus kind';
  end if;
  if has_function_privilege('anon', 'public._fare_now(text,text,text)', 'execute')
     or has_function_privilege('anon', 'public._kt_trans_price(text)', 'execute')
     or has_function_privilege('anon', 'public._ktbus_entry_guard()', 'execute')
     or has_function_privilege('anon', 'public._kt_trans_price_trg()', 'execute') then
    raise exception 'an internal function is executable by a client';
  end if;
  if not has_function_privilege('anon', 'public.customer_set_kt_trans(text,text,text,text)', 'execute') then
    raise exception 'customer_set_kt_trans is not callable by the app';
  end if;
  if (select count(*) from pg_trigger where tgrelid = 'public.queue_entries'::regclass and not tgisinternal
        and tgname in ('trg_enforce_booking_price_kb', 'queue_entries_ktbus_guard')) <> 2 then
    raise exception 'a ktbus trigger is missing';
  end if;
  if (select count(*) from public.push_words where key = 'kind:ktbus') <> 11 then
    raise exception 'the kind:ktbus push words are not all there';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261202160000', 'ktri_transport')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;

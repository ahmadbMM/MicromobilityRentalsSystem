-- ============================================================================
-- Wallet passes that update themselves, and a standing member card (package a09, 2026-12-25). For PROD and STAGING.
-- ----------------------------------------------------------------------------
-- engagement-1, booking-ux-3  An Apple Wallet pass kept for ever what it said on the day it was added: a moved ride kept its
--   old time and a cancelled booking still read as a ticket. Every pass made from now on is known here (wpass) with a secret of
--   its own, which the phone shows on each call; the phones that hold it register (wpass_devices), and a change to the booking,
--   its session, its lockers, a Petromin registration or a store order moves the pass's changed_at. The phone reads the new pass
--   from the site's own Function (/api/passes/v1/..., functions/api/wallet-pass.js), which reads what the pass prints here.
-- engagement-2  The same list holds the Google Wallet passes, so the server can bring them up to date without the rider's tap.
-- engagement-8  A member card: one pass per community member (kind 'member'): name, rides level, title, next confirmed ride.
--   Its code (MMM-<16 hex>) opens that member's booking of the day on the staff scanner (staff_member_card).
--
-- What runs by itself. mm-wpass, every minute: asks the site's Functions to send what is waiting. It asks nothing until
--   site_keys holds a row named 'push-drain' (the drain's secret, as _push_drain_call), so nothing leaves the database until the
--   owner has set that up (OPERATIONS-TODO.md, 2c). mm-wpass-day, 00:10 in Riyadh: member cards whose next ride has passed, and
--   the passes long over are deleted (60 days).
-- Private: a phone's push token, a pass's secret and which phone holds which pass. No browser role reads either table; the
--   secrets are compared inside the functions below. The account's column is called `account`, without a foreign key, so
--   staff_customer_export (which hands out every table with a customer_id) leaves these secrets out.
-- Changed in place: _pii_min_rpcs() gains 'staff_member_card' (20261227200000's own anchor). It answers a booking's reference and nothing else.
-- Everything else is new. Triggers are AFTER and never stop the write they follow: an error in them is a warning.
-- On a database without the store (production today) its part is left out: run this file again when the store goes live.
-- Safe to run twice. Rollback: supabase/rollbacks/20261228130000_web26_wallet.sql. Check (read only): supabase/checks/web26-wallet.sql.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- ── 1. The passes and the phones that hold them ────────────────────────────────────────────────────────────────
create table if not exists public.wpass (
  platform   text not null check (platform in ('apple', 'google')),
  serial     text not null check (char_length(serial) between 1 and 120),
  kind       text not null check (kind in ('booking', 'petromin', 'store', 'member')),
  auth       text not null check (auth ~ '^[0-9a-f]{64}$'),
  account    text,                              -- the rider's account (customers.id) it was made for
  session_id text,
  booking_id text,                              -- the booking (or the registration's number) its code names
  ref        text,                              -- a registration's id, or a store order's number
  lang       text not null default 'en',
  sig        text not null default '',          -- md5 of what the phones were last told
  place_sig  text not null default '',          -- md5 of the time and place it was made with
  ends_on    date,
  created_at timestamptz not null default now(),
  changed_at timestamptz not null default date_trunc('milliseconds', clock_timestamp()),
  pushed_at  timestamptz not null default date_trunc('milliseconds', clock_timestamp()),
  claimed_at timestamptz,
  primary key (platform, serial)
);
create index if not exists wpass_session_idx on public.wpass (session_id) where session_id is not null;
create index if not exists wpass_account_idx on public.wpass (account) where account is not null;
create index if not exists wpass_ref_idx     on public.wpass (kind, ref) where ref is not null;
create index if not exists wpass_wait_idx    on public.wpass (platform, changed_at) where changed_at > pushed_at;
comment on table public.wpass is 'Wallet passes that can be brought up to date. Holds each pass''s secret: no client access (20261228130000).';

create table if not exists public.wpass_devices (
  device     text not null check (device ~ '^[A-Za-z0-9_-]{8,128}$'),
  platform   text not null default 'apple' check (platform = 'apple'),
  serial     text not null,
  push_token text not null check (push_token ~ '^[0-9A-Fa-f]{32,200}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (device, serial),
  foreign key (platform, serial) references public.wpass (platform, serial) on delete cascade
);
create index if not exists wpass_devices_serial_idx on public.wpass_devices (serial);
comment on table public.wpass_devices is 'Which phone holds which Apple Wallet pass, and where Apple reaches it. Private: no client access (20261228130000).';

alter table public.wpass enable row level security;
alter table public.wpass_devices enable row level security;
revoke all on public.wpass, public.wpass_devices from public, anon, authenticated;
grant select, insert, update, delete on public.wpass, public.wpass_devices to service_role;

-- ── 2. What a pass prints, read for the pass's own holder ──────────────────────────────────────────────────────
create or replace function public._wpass_now()
returns timestamptz language sql volatile set search_path = public as $f$
  select date_trunc('milliseconds', clock_timestamp())
$f$;

-- The account that stands for p now (a merged one signs in as its keeper), and every account it stands for.
create or replace function public._wpass_root(p text)
returns text language sql stable security definer set search_path = public as $f$
  with recursive r(id, up, n) as (
    select c.id, c.merged_into, 0 from customers c where c.id = p
    union all select c.id, c.merged_into, r.n + 1 from r join customers c on c.id = r.up where r.n < 8)
  select r.id from r order by r.n desc limit 1
$f$;
create or replace function public._wpass_accounts(p text)
returns text[] language sql stable security definer set search_path = public as $f$
  with recursive m(id, n) as (
    select _wpass_root(p), 0 union all select c.id, m.n + 1 from customers c join m on c.merged_into = m.id where m.n < 8)
  select array(select m.id from m where m.id is not null)
$f$;

-- A session's row as list_sessions shows it to who books it, and only what a pass prints. bike_slots: its clock alone.
create or replace function public._wpass_sess(p_id text)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare s sessions%rowtype; j jsonb; v_slots jsonb := '{}'::jsonb;
begin
  select * into s from sessions x where x.id = p_id;
  if s.id is null then return null; end if;
  begin v_slots := coalesce(nullif(btrim(s.bike_slots::text), ''), '{}')::jsonb; exception when others then v_slots := '{}'::jsonb; end;
  if jsonb_typeof(v_slots) <> 'object' then v_slots := '{}'::jsonb; end if;
  if s.reveal_at is not null and s.reveal_at > now() then s.location := null; end if;
  select jsonb_object_agg(e.k, e.v) into j from jsonb_each(to_jsonb(s)) e(k, v)
   where e.k in ('id', 'title', 'event_kind', 'ride_kind', 'needs_approval', 'hide_queue', 'paid_ride', 'location', 'reveal_at',
                 'meet_url', 'meet_lat', 'meet_lng', 'meet_name', 'session_date', 'day', 'cancelled_at');
  return j || jsonb_build_object('bike_slots',
    jsonb_strip_nulls(jsonb_build_object('_time', v_slots -> '_time', '_collect', v_slots -> '_collect'))::text);
end $f$;

-- May this booking's rider show a pass for it: a ride staff approve only once approved and the list is out.
create or replace function public._wpass_confirmed(q public.queue_entries, s public.sessions)
returns boolean language sql stable set search_path = public as $f$
  select not (coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, '') <> 'snd96' and s.needs_approval is distinct from false)
      or (coalesce(q.approval, '') = 'approved' and (s.hide_queue is false or q.partner is not null))
$f$;

-- The rides an account's own page counts (the app's _rideCompleted and _ncRide): done, and paid, free or on the rider's own
-- bike; nights, not rows; a session with no bike is not a ride.
create or replace function public._wpass_rides(p_account text)
returns integer language sql stable security definer set search_path = public as $f$
  select count(distinct q.session_id)::integer from queue_entries q join sessions s on s.id = q.session_id
   where q.customer_id = p_account and q.status = 'done'
     and (coalesce(q.paid, false) or q.type_preference = 'Own'
          or (s.event_kind = 'community' and coalesce(s.ride_kind, '') <> 'snd96' and not coalesce(s.paid_ride, false)))
     and (s.event_kind is distinct from 'community' or coalesce(s.ride_kind, 'saturday') not in
          ('swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'rm10k', 'blood', 'yoga', 'farm', 'ktri', 't100r', 'paint', 'ktbus'))
$f$;

create or replace function public._wpass_data(w public.wpass)
returns jsonb language plpgsql volatile security definer set search_path = public as $f$
declare v_root text; v_sid text; v_rows jsonb; v_lk jsonb; c customers%rowtype; r rider_registrations%rowtype; q queue_entries%rowtype;
  s sessions%rowtype; a jsonb; v_start timestamptz; v_end timestamptz; v_key text; v_next jsonb; v_title jsonb; v_pref member_prefs%rowtype;
  v_accts text[]; v_live boolean;
begin
  if w.kind = 'booking' then
    v_root := _wpass_root(w.account);
    -- the booking the pass is named after leads to its session, while it is still this rider's
    select x.session_id into v_sid from queue_entries x where x.id = w.serial and x.customer_id = v_root;
    v_sid := coalesce(v_sid, w.session_id);
    select coalesce(jsonb_agg(z.j order by z.at, z.id), '[]'::jsonb) into v_rows
      from (select x.id, x.registered_at as at,
                   (select jsonb_object_agg(e.k, case when e.k = 'status' and e.v = '"active"'::jsonb then '"waiting"'::jsonb else e.v end)
                      from jsonb_each(to_jsonb(x)) e(k, v)
                     where e.k in ('id', 'session_id', 'session_date', 'session_day', 'session_time', 'registered_at', 'status', 'name', 'queue_num',
                                   'type_preference', 'size', 'price', 'paid', 'addons', 'approval', 'partner', 'blood_role', 'blood_club', 'run_km',
                                   'tri_race', 'vl')) as j
              from queue_entries x where x.customer_id = v_root and x.session_id = v_sid) z;
    select coalesce(jsonb_agg(jsonb_build_object('booking_id', l.booking_id, 'day', l.day, 'period', l.period, 'status', l.status, 'code', k.code)
                              order by l.created_at, l.id), '[]'::jsonb) into v_lk
      from locker_rentals l left join lockers k on k.id = l.locker_id
     where l.status in ('reserved', 'in_use')
       and ((l.booking_id is not null and exists (select 1 from queue_entries b where b.id = l.booking_id and b.customer_id = v_root and b.session_id = v_sid))
         or (l.booking_id is null and l.customer_id = v_root and l.day::text = (select left(y.session_date::text, 10) from sessions y where y.id = v_sid)));
    select * into c from customers x where x.id = v_root;
    return jsonb_build_object('rows', v_rows, 'sess', _wpass_sess(v_sid), 'lockers', v_lk, 'booking', w.booking_id,
      'member', coalesce(_member_active(v_root), false), 'blood', coalesce(c.blood_type, ''), 'gone', c.id is null or c.archived_at is not null);

  elsif w.kind = 'member' then
    v_root := _wpass_root(w.account);
    select * into c from customers x where x.id = v_root;
    if c.id is null or c.archived_at is not null or not coalesce(_member_active(v_root), false) then
      return jsonb_build_object('member', false);
    end if;
    v_accts := _wpass_accounts(v_root);
    select * into v_pref from member_prefs p where p.customer_id = v_root;
    if not coalesce(v_pref.hidden, false) then
      select jsonb_build_object('en', h.name, 'ar', h.name_ar) into v_title from _titles_held(v_accts, _saturday_nights(v_accts)) h
       order by (h.id is not distinct from v_pref.shown_title_id) desc, h.auto, h.sort, h.auto_rides desc nulls last, h.name limit 1;
    end if;
    select _wpass_sess(n.id) into v_next
      from (select x.id, x.session_date, z.starts_at from queue_entries b join sessions x on x.id = b.session_id cross join lateral _session_window(x) z
             where b.customer_id = v_root and b.status in ('waiting', 'active') and x.cancelled_at is null and _wpass_confirmed(b, x)
               and _safe_date(left(x.session_date::text, 10)) >= _ksa_today()
             order by x.session_date, z.starts_at, x.id limit 1) n;
    return jsonb_build_object('member', true, 'name', c.name, 'rides', _wpass_rides(v_root), 'title', v_title, 'next', v_next);

  elsif w.kind = 'petromin' then
    -- read through the form's own lookup, for a night to come alone: a miss there counts against the address that asked
    if w.ref = 'invite' then
      select * into q from queue_entries x where x.id = w.booking_id;
      v_live := q.id is not null and q.status in ('waiting', 'waitlist', 'active', 'done');
      select * into s from sessions x where x.id = coalesce(q.session_id, w.session_id);
      if v_live and s.cancelled_at is null and _safe_date(left(s.session_date::text, 10)) >= _ksa_today() - 1 then a := petromin_invite_lookup(q.invite_no, q.phone, q.session_id); end if;
    else
      select * into r from rider_registrations x where x.id::text = w.ref;
      v_live := r.id is not null;
      select * into s from sessions x where x.id = coalesce(r.session_id, w.session_id);
      if v_live and s.cancelled_at is null and _safe_date(left(s.session_date::text, 10)) >= _ksa_today() - 1 then a := rider_lookup(r.booking_no, r.phone, r.session_id); end if;
    end if;
    if a ->> 'ok' = 'true' then
      return jsonb_build_object('r', (select jsonb_object_agg(e.k, e.v) from jsonb_each(a) e(k, v) where e.k in ('ok', 'booking_no', 'ref', 'company', 'name', 'type', 'status'))
        || jsonb_build_object('session', a -> 'session', 'riders', coalesce((select jsonb_agg(jsonb_build_object('name', x -> 'name', 'type', x -> 'type'))
                                                                              from jsonb_array_elements(a -> 'riders') x), '[]'::jsonb)));
    end if;
    -- still on the list of a night to come, yet not readable: asked again later, never drawn as cancelled
    if a is not null then raise exception 'WPASS_LATER'; end if;
    -- a night that is over, or a session that is gone: the pass stays as it is
    if s.id is null or (v_live and s.cancelled_at is null) then return jsonb_build_object('r', null); end if;
    select z.starts_at, z.ends_at into v_start, v_end from _session_window(s) z;
    return jsonb_build_object('r', jsonb_build_object('ok', true, 'cancelled', true,
      'booking_no', coalesce(case when w.ref = 'invite' then q.invite_no else r.booking_no end, regexp_replace(w.serial, '^.*-([A-Za-z]{1,2}-[0-9]+)$', '\1')),
      'ref', case when q.id is not null then 'MMC-' || q.queue_num || '-' || left(q.id, 6) end,
      'company', case when w.serial like 'dukan-%' then 'Dukan' end, 'riders', '[]'::jsonb,
      'session', jsonb_build_object('id', s.id, 'title', s.title,
        'start', to_char(v_start at time zone 'Asia/Riyadh', 'YYYY-MM-DD"T"HH24:MI:SS') || '+03:00',
        'end',   to_char(v_end   at time zone 'Asia/Riyadh', 'YYYY-MM-DD"T"HH24:MI:SS') || '+03:00',
        'collect', _rider_collect(s), 'place', nullif(btrim(coalesce(s.location, '')), ''))));

  elsif w.kind = 'store' and to_regclass('public.store_orders') is not null and to_regprocedure('public.store_order_pass(bigint,text)') is not null then
    execute 'select o.track_key from public.store_orders o where o.no = $1' into v_key using w.ref::bigint;
    if v_key is null then return jsonb_build_object('pass', null); end if;
    execute 'select public.store_order_pass($1, $2)' into a using w.ref::bigint, v_key;
    if a ->> 'ok' is distinct from 'true' then return jsonb_build_object('pass', null); end if;
    return jsonb_build_object('no', w.ref, 'key', v_key, 'pass', (a -> 'pass') - 'updated_at' - 'path');
  end if;
  return '{}'::jsonb;
end $f$;

-- The time and the place alone: a Google pass says "Changed" when these are no longer what it was made with.
create or replace function public._wpass_place(p_data jsonb)
returns text language sql immutable set search_path = public as $f$
  select md5(coalesce(jsonb_build_array(p_data #> '{sess,session_date}', p_data #> '{sess,bike_slots}', p_data #> '{sess,location}', p_data #> '{sess,meet_url}',
    p_data #> '{sess,meet_lat}', p_data #> '{sess,meet_lng}', p_data #> '{sess,meet_name}')::text, ''))
$f$;

-- ── 3. A pass is made: its secret ──────────────────────────────────────────────────────────────────────────────
-- Asked by the site's Functions with what the rider proved there, and proved again here: the account's own sign-in for a
-- booking or a member card, the number and mobile of a Petromin registration, the number and key of a store order.
create or replace function public.wpass_issue(p_platform text, p_kind text, p_serial text, p_id text default null, p_token text default null,
                                              p_ref jsonb default null, p_lang text default 'en')
returns jsonb language plpgsql security definer set search_path = public as $f$
declare w wpass%rowtype; a jsonb; d jsonb; v_account text; v_sid text; v_book text; v_ref text; v_serial text := p_serial; v_day date;
begin
  if p_platform is null or p_platform not in ('apple', 'google') or p_kind is null or p_kind not in ('booking', 'member', 'petromin', 'store') then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  if p_kind in ('booking', 'member') then
    if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
    v_account := p_id;
  end if;
  if p_kind = 'booking' then
    select q.session_id into v_sid from queue_entries q where q.id = p_serial and q.customer_id = p_id;
    if v_sid is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
    select q.id into v_book from queue_entries q where q.id = p_ref ->> 'booking' and q.customer_id = p_id and q.session_id = v_sid;
  elsif p_kind = 'member' then
    if not coalesce(_member_active(p_id), false) then return jsonb_build_object('ok', false, 'error', 'member'); end if;
    perform pg_advisory_xact_lock(hashtext('wpass:' || p_platform || p_id));
    select x.serial into v_serial from wpass x where x.kind = 'member' and x.platform = p_platform and x.account = p_id order by x.created_at limit 1;
    v_serial := coalesce(v_serial, 'member-' || left(replace(gen_random_uuid()::text, '-', ''), 12) || right(replace(gen_random_uuid()::text, '-', ''), 4));
  elsif p_kind = 'petromin' then
    if upper(coalesce(p_ref ->> 'no', '')) ~ '^I-[0-9]{3,6}$' then a := petromin_invite_lookup(p_ref ->> 'no', p_ref ->> 'phone', p_ref ->> 'sid');
    else a := rider_lookup(p_ref ->> 'no', p_ref ->> 'phone', p_ref ->> 'sid'); end if;
    v_sid := a #>> '{session,id}'; v_book := a ->> 'booking_no';
    if a ->> 'ok' is distinct from 'true' or p_serial is distinct from
       (case when a ->> 'company' = 'Dukan' then 'dukan' when v_book ~* '^I-' then 'pminvite' else 'petromin' end || '-' || v_sid || '-' || upper(v_book)) then
      return jsonb_build_object('ok', false, 'error', 'denied');
    end if;
    if v_book ~* '^I-' then
      v_ref := 'invite';
      select q.id into v_book from queue_entries q where q.invite_no = v_book and q.session_id = v_sid and q.status in ('waiting', 'waitlist', 'active', 'done') limit 1;
    else
      select r.id::text into v_ref from rider_registrations r where r.session_id = v_sid and upper(r.booking_no) = upper(v_book) and r.party_no = 1 limit 1;
    end if;
    if v_ref is null or v_book is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  else
    if to_regprocedure('public.store_order_pass(bigint,text)') is null or coalesce(p_ref ->> 'no', '') !~ '^[0-9]{1,9}$' then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
    execute 'select public.store_order_pass($1, $2)' into a using (p_ref ->> 'no')::bigint, p_ref ->> 'key';
    v_ref := (p_ref ->> 'no')::bigint::text;
    if a ->> 'ok' is distinct from 'true' or p_serial is distinct from 'store-' || v_ref then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  end if;

  select _safe_date(left(s.session_date::text, 10)) into v_day from sessions s where s.id = v_sid;
  insert into wpass (platform, serial, kind, auth, account, session_id, booking_id, ref, lang, ends_on)
  values (p_platform, v_serial, p_kind, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), v_account, v_sid, v_book, v_ref,
          case when p_lang ~ '^[a-z]{2}$' then p_lang else 'en' end, v_day)
  on conflict (platform, serial) do nothing;
  if found then
    select * into w from wpass x where x.platform = p_platform and x.serial = v_serial;
    d := _wpass_data(w);
    update wpass x set sig = md5(d::text), place_sig = _wpass_place(d) where x.platform = p_platform and x.serial = v_serial;
  else
    -- made before: the same secret (a pass keeps it for life). What its phones were told stays as it was; the language follows the rider.
    -- a booking that is another account's now takes the pass with it, under a new secret: the old holder's phone reads nothing more
    select * into w from wpass x where x.platform = p_platform and x.serial = v_serial for update;
    if w.kind <> p_kind then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
    if p_kind = 'booking' and _wpass_root(w.account) is distinct from p_id then
      delete from wpass_devices x where x.platform = p_platform and x.serial = v_serial;
      w.auth := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    end if;
    update wpass x set auth = w.auth, account = v_account, session_id = v_sid, booking_id = coalesce(v_book, x.booking_id), ref = v_ref, ends_on = v_day,
           lang = case when p_lang ~ '^[a-z]{2}$' then p_lang else x.lang end
     where x.platform = p_platform and x.serial = v_serial;
    if p_platform = 'google' then -- the tap itself has just written the pass: nothing is waiting
      select * into w from wpass x where x.platform = p_platform and x.serial = v_serial;
      d := _wpass_data(w);
      update wpass x set sig = md5(d::text), place_sig = _wpass_place(d), pushed_at = x.changed_at where x.platform = p_platform and x.serial = v_serial;
    end if;
  end if;
  if p_kind = 'member' then d := coalesce(d, _wpass_data(w)); end if;
  return jsonb_build_object('ok', true, 'serial', v_serial, 'auth', w.auth) || case when p_kind = 'member' then jsonb_build_object('data', d) else '{}'::jsonb end;
end $f$;

-- ── 4. What a phone asks (Apple's web service) ─────────────────────────────────────────────────────────────────
-- A pass by its serial AND its secret; nothing is read, registered or taken off by the serial alone.
create or replace function public.wpass_open(p_serial text, p_auth text)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare w wpass%rowtype;
begin
  select * into w from wpass x where x.platform = 'apple' and x.serial = p_serial and x.auth = p_auth;
  if w.serial is null then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'kind', w.kind, 'serial', w.serial, 'lang', w.lang,
    'changed', (extract(epoch from w.changed_at) * 1000)::bigint, 'data', _wpass_data(w));
end $f$;

create or replace function public.wpass_register(p_serial text, p_auth text, p_device text, p_push text)
returns text language plpgsql security definer set search_path = public as $f$
declare v_new boolean;
begin
  perform 1 from wpass x where x.platform = 'apple' and x.serial = p_serial and x.auth = p_auth for update;
  if not found then return 'denied'; end if;
  if coalesce(p_device, '') !~ '^[A-Za-z0-9_-]{8,128}$' or coalesce(p_push, '') !~ '^[0-9A-Fa-f]{32,200}$' then return 'bad'; end if;
  insert into wpass_devices as d (device, serial, push_token) values (p_device, p_serial, p_push)
    on conflict (device, serial) do update set push_token = excluded.push_token, updated_at = now()
    returning (d.xmax = 0) into v_new;
  -- one person's phones, watches and tablets: past twenty the ones heard from longest ago go
  delete from wpass_devices d where d.serial = p_serial and d.device in
    (select o.device from wpass_devices o where o.serial = p_serial order by o.updated_at desc, o.device offset 20);
  return case when v_new then 'created' else 'exists' end;
end $f$;

create or replace function public.wpass_unregister(p_serial text, p_auth text, p_device text)
returns boolean language plpgsql security definer set search_path = public as $f$
begin
  perform 1 from wpass x where x.platform = 'apple' and x.serial = p_serial and x.auth = p_auth;
  if not found then return false; end if;
  delete from wpass_devices d where d.device = p_device and d.serial = p_serial;
  return true;
end $f$;

-- Which of a phone's passes changed since it last asked. Apple sends no secret here: the device's own id, which only that
-- phone and this table know, is the secret. Serials only. Five seconds back, for a change saved while the last answer was made.
create or replace function public.wpass_changed(p_device text, p_since text default null)
returns jsonb language sql stable security definer set search_path = public as $f$
  select jsonb_build_object('serials', coalesce(jsonb_agg(w.serial order by w.changed_at, w.serial), '[]'::jsonb),
                            'last', (extract(epoch from max(w.changed_at)) * 1000)::bigint::text)
    from wpass_devices d join wpass w on w.platform = d.platform and w.serial = d.serial
   where d.device = p_device
     and w.changed_at > case when p_since ~ '^[0-9]{1,15}$' then to_timestamp(p_since::bigint / 1000.0) - interval '5 seconds' else '-infinity'::timestamptz end
$f$;

-- ── 5. What is waiting to be sent (the site's Functions, with the service key) ─────────────────────────────────
create or replace function public.wpass_batch(p_platform text, p_limit integer default 20)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare w wpass%rowtype; d jsonb; v_out jsonb := '[]'::jsonb; v_sig text;
begin
  for w in select * from wpass x
            where x.platform = p_platform and x.changed_at > x.pushed_at and x.changed_at > now() - interval '3 days'
              and (x.claimed_at is null or x.claimed_at < now() - interval '3 minutes')
              and (x.platform = 'google' or exists (select 1 from wpass_devices v where v.serial = x.serial))
            order by x.changed_at limit 80 for update skip locked loop
    exit when jsonb_array_length(v_out) >= least(greatest(coalesce(p_limit, 20), 1), 40);
    update wpass x set claimed_at = now() where x.platform = w.platform and x.serial = w.serial;
    begin
      d := _wpass_data(w);
    exception when others then
      raise warning 'wpass_batch: % %', w.kind, sqlerrm; -- asked again when the claim lapses
      continue;
    end;
    v_sig := md5(d::text);
    if v_sig = w.sig then -- touched, but it prints the same
      update wpass x set pushed_at = w.changed_at, claimed_at = null where x.platform = w.platform and x.serial = w.serial;
      continue;
    end if;
    v_out := v_out || jsonb_build_array(jsonb_build_object('serial', w.serial, 'kind', w.kind, 'lang', w.lang, 'sig', v_sig,
        'changed', (extract(epoch from w.changed_at) * 1000)::bigint)
      || case when p_platform = 'google' then jsonb_build_object('data', d, 'moved', _wpass_place(d) <> w.place_sig)
              else jsonb_build_object('devices', (select jsonb_agg(jsonb_build_object('device', v.device, 'token', v.push_token) order by v.updated_at desc)
                                                    from wpass_devices v where v.serial = w.serial)) end);
  end loop;
  return v_out;
end $f$;

-- p_done: [{serial, sig, changed}] sent. p_back: [serial] to be tried again. p_dead: [{device, token}] Apple says are gone.
create or replace function public.wpass_done(p_platform text, p_done jsonb default '[]', p_back jsonb default '[]', p_dead jsonb default '[]')
returns void language plpgsql security definer set search_path = public as $f$
begin
  update wpass w set sig = x ->> 'sig', claimed_at = null, pushed_at = greatest(w.pushed_at, to_timestamp((x ->> 'changed')::bigint / 1000.0))
    from jsonb_array_elements(coalesce(p_done, '[]'::jsonb)) x where w.platform = p_platform and w.serial = x ->> 'serial';
  update wpass w set claimed_at = null
    from jsonb_array_elements_text(coalesce(p_back, '[]'::jsonb)) x where w.platform = p_platform and w.serial = x;
  delete from wpass_devices d using jsonb_array_elements(coalesce(p_dead, '[]'::jsonb)) x
   where p_platform = 'apple' and d.device = x ->> 'device' and d.push_token = x ->> 'token';
end $f$;

-- ── 6. What changes a pass ─────────────────────────────────────────────────────────────────────────────────────
create or replace function public._wpass_touch_members(p_account text)
returns void language sql security definer set search_path = public as $f$
  update wpass w set changed_at = _wpass_now() where w.kind = 'member' and w.account = any ((select _wpass_accounts(p_account))::text[]) -- once, not once a card
$f$;

create or replace function public._wpass_on_booking()
returns trigger language plpgsql security definer set search_path = public as $f$
declare o queue_entries%rowtype; n queue_entries%rowtype; v_sess text[]; v_ids text[];
begin
  if tg_op <> 'INSERT' then o := old; end if;
  if tg_op <> 'DELETE' then n := new; end if;
  if not exists (select 1 from wpass) then return null; end if;
  if tg_op = 'UPDATE' and n.session_id is distinct from o.session_id then
    update wpass w set session_id = n.session_id, ends_on = _safe_date(left(n.session_date::text, 10)) where w.kind = 'booking' and w.serial = n.id;
  end if;
  v_sess := array_remove(array[o.session_id, n.session_id], null);
  v_ids := array_remove(array[_wpass_root(o.customer_id), case when n.customer_id is distinct from o.customer_id then _wpass_root(n.customer_id) end], null);
  update wpass w set changed_at = _wpass_now()
   where (w.kind = 'booking' and w.session_id = any (v_sess) and _wpass_root(w.account) = any (v_ids))
      or (w.kind = 'petromin' and w.session_id = any (v_sess) and w.booking_id = coalesce(n.id, o.id));
  if o.customer_id is not null then perform _wpass_touch_members(o.customer_id); end if;
  if n.customer_id is not null and n.customer_id is distinct from o.customer_id then perform _wpass_touch_members(n.customer_id); end if;
  return null;
exception when others then raise warning 'wpass, booking: %', sqlerrm; return null;
end $f$;
drop trigger if exists zz_wpass_ins on public.queue_entries;
create trigger zz_wpass_ins after insert or delete on public.queue_entries for each row execute function public._wpass_on_booking();
drop trigger if exists zz_wpass_upd on public.queue_entries;
create trigger zz_wpass_upd after update on public.queue_entries for each row
  when ((old.customer_id, old.session_id, old.session_date, old.status, old.approval, old.partner, old.queue_num, old.name, old.type_preference, old.size,
         old.price, old.paid, old.addons, old.vl, old.run_km, old.tri_race, old.blood_role, old.blood_club)
    is distinct from
        (new.customer_id, new.session_id, new.session_date, new.status, new.approval, new.partner, new.queue_num, new.name, new.type_preference, new.size,
         new.price, new.paid, new.addons, new.vl, new.run_km, new.tri_race, new.blood_role, new.blood_club))
  execute function public._wpass_on_booking();

create or replace function public._wpass_on_session()
returns trigger language plpgsql security definer set search_path = public as $f$
begin
  if not exists (select 1 from wpass) then return null; end if;
  if _wpass_sess(new.id) is null then return null; end if;
  update wpass w set changed_at = _wpass_now(), ends_on = _safe_date(left(new.session_date::text, 10)) where w.session_id = new.id;
  update wpass w set changed_at = _wpass_now()
   where w.kind = 'member' and _wpass_root(w.account) in (select q.customer_id from queue_entries q where q.session_id = new.id and q.status in ('waiting', 'active'));
  return null;
exception when others then raise warning 'wpass, session: %', sqlerrm; return null;
end $f$;
drop trigger if exists zz_wpass_upd on public.sessions;
create trigger zz_wpass_upd after update on public.sessions for each row
  when ((old.session_date, old.title, old.event_kind, old.ride_kind, old.needs_approval, old.hide_queue, old.paid_ride, old.bike_slots, old.location,
         old.reveal_at, old.meet_url, old.meet_lat, old.meet_lng, old.meet_name, old.cancelled_at)
    is distinct from
        (new.session_date, new.title, new.event_kind, new.ride_kind, new.needs_approval, new.hide_queue, new.paid_ride, new.bike_slots, new.location,
         new.reveal_at, new.meet_url, new.meet_lat, new.meet_lng, new.meet_name, new.cancelled_at))
  execute function public._wpass_on_session();

create or replace function public._wpass_on_locker()
returns trigger language plpgsql security definer set search_path = public as $f$
declare r record; v_acc text;
begin
  if not exists (select 1 from wpass) then return null; end if;
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  v_acc := _wpass_root(coalesce((select q.customer_id from queue_entries q where q.id = r.booking_id), r.customer_id));
  if v_acc is not null then
    update wpass w set changed_at = _wpass_now()
      from sessions s where w.kind = 'booking' and s.id = w.session_id and left(s.session_date::text, 10) = r.day::text and _wpass_root(w.account) = v_acc;
  end if;
  return null;
exception when others then raise warning 'wpass, locker: %', sqlerrm; return null;
end $f$;
drop trigger if exists zz_wpass on public.locker_rentals;
create trigger zz_wpass after insert or update or delete on public.locker_rentals for each row execute function public._wpass_on_locker();

create or replace function public._wpass_on_registration()
returns trigger language plpgsql security definer set search_path = public as $f$
declare o rider_registrations%rowtype; n rider_registrations%rowtype;
begin
  if tg_op <> 'INSERT' then o := old; end if;
  if tg_op <> 'DELETE' then n := new; end if;
  -- the lead's row carries the pass; a companion's row changes the lead's pass
  update wpass w set changed_at = _wpass_now(), session_id = case when w.ref = n.id::text then coalesce(n.session_id, w.session_id) else w.session_id end
   where w.kind = 'petromin' and w.ref in (
     select o.id::text union select n.id::text
     union select r.id::text from rider_registrations r where r.party_no = 1
        and ((r.session_id = o.session_id and r.booking_no = o.booking_no) or (r.session_id = n.session_id and r.booking_no = n.booking_no)));
  return null;
exception when others then raise warning 'wpass, registration: %', sqlerrm; return null;
end $f$;
drop trigger if exists zz_wpass on public.rider_registrations;
create trigger zz_wpass after insert or update or delete on public.rider_registrations for each row execute function public._wpass_on_registration();

-- The member card: the name, an account closed or joined to another, the tag, the titles and the one picked to show.
create or replace function public._wpass_on_account()
returns trigger language plpgsql security definer set search_path = public as $f$
declare v text;
begin
  if not exists (select 1 from wpass) then return null; end if;
  if tg_table_name = 'customers' then
    v := new.id;
    if new.archived_at is distinct from old.archived_at or new.merged_into is distinct from old.merged_into then
      update wpass w set changed_at = _wpass_now() where w.account = any ((select _wpass_accounts(new.id) || new.id)::text[]);
    end if;
  elsif tg_op = 'DELETE' then v := old.customer_id; else v := new.customer_id; end if;
  perform _wpass_touch_members(v);
  return null;
exception when others then raise warning 'wpass, account: %', sqlerrm; return null;
end $f$;
drop trigger if exists zz_wpass on public.customers;
create trigger zz_wpass after update on public.customers for each row
  when ((old.name, old.archived_at, old.merged_into, old.blood_type) is distinct from (new.name, new.archived_at, new.merged_into, new.blood_type))
  execute function public._wpass_on_account();
drop trigger if exists zz_wpass on public.customer_tags;
create trigger zz_wpass after insert or update or delete on public.customer_tags for each row execute function public._wpass_on_account();
drop trigger if exists zz_wpass on public.customer_titles;
create trigger zz_wpass after insert or update or delete on public.customer_titles for each row execute function public._wpass_on_account();
drop trigger if exists zz_wpass on public.member_prefs;
create trigger zz_wpass after insert or update or delete on public.member_prefs for each row execute function public._wpass_on_account();

create or replace function public._wpass_on_order()
returns trigger language plpgsql security definer set search_path = public as $f$
begin
  update wpass w set changed_at = _wpass_now() where w.kind = 'store' and w.ref = new.no::text;
  return null;
exception when others then raise warning 'wpass, order: %', sqlerrm; return null;
end $f$;
do $store$
begin
  if to_regclass('public.store_orders') is null then raise notice 'web26_wallet: no store on this database, its passes are left out'; return; end if;
  execute 'drop trigger if exists zz_wpass on public.store_orders';
  execute 'create trigger zz_wpass after update on public.store_orders for each row
             when ((old.status, old.handover, old.name, old.fulfil) is distinct from (new.status, new.handover, new.name, new.fulfil))
             execute function public._wpass_on_order()';
end $store$;

-- ── 7. The jobs ────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public._wpass_tick()
returns void language plpgsql security definer set search_path = public as $f$
declare v_key text; p text;
begin
  -- a ride's place told at the time staff chose: no row changes at that moment
  update wpass w set changed_at = _wpass_now() from sessions s
   where s.id = w.session_id and s.reveal_at <= now() and s.reveal_at > now() - interval '1 day' and w.changed_at < s.reveal_at;
  select k.sha256 into v_key from site_keys k where k.name = 'push-drain';
  if v_key is null or to_regnamespace('net') is null then return; end if; -- not set up: nothing is sent
  foreach p in array array['apple', 'google'] loop
    if exists (select 1 from wpass x where x.platform = p and x.changed_at > x.pushed_at and x.changed_at > now() - interval '3 days'
                  and (x.claimed_at is null or x.claimed_at < now() - interval '3 minutes')
                  and (p = 'google' or exists (select 1 from wpass_devices v where v.serial = x.serial))) then
      perform net.http_post(url := 'https://experiences.micromobility.sa/api/' || case p when 'apple' then 'wallet-pass' else 'google-wallet' end,
        body := '{"drain":true}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-drain-key', v_key), timeout_milliseconds := 20000);
    end if;
  end loop;
end $f$;

create or replace function public._wpass_day()
returns void language plpgsql security definer set search_path = public as $f$
declare w wpass%rowtype;
begin
  delete from wpass x where x.kind <> 'member' and x.changed_at < now() - interval '60 days' and coalesce(x.ends_on, x.changed_at::date) < _ksa_today() - 60;
  delete from wpass x where x.kind = 'member' and x.changed_at < now() - interval '60 days'
     and not exists (select 1 from customers c where c.id = x.account and c.archived_at is null);
  for w in select * from wpass x where x.kind = 'member' and x.changed_at <= x.pushed_at loop
    begin
      if md5(_wpass_data(w)::text) <> w.sig then update wpass x set changed_at = _wpass_now() where x.platform = w.platform and x.serial = w.serial; end if;
    exception when others then raise warning 'wpass_day: %', sqlerrm;
    end;
  end loop;
end $f$;

do $cron$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then raise notice 'web26_wallet: no pg_cron here, no jobs'; return; end if;
  perform cron.unschedule(jobid) from cron.job where jobname in ('mm-wpass', 'mm-wpass-day');
  perform cron.schedule('mm-wpass', '* * * * *', 'select public._wpass_tick()');
  perform cron.schedule('mm-wpass-day', '10 21 * * *', 'select public._wpass_day()');
end $cron$;

-- ── 8. The member card: is there one for me, and whose is this ─────────────────────────────────────────────────
create or replace function public.customer_member_card(p_id text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'member', coalesce(_member_active(p_id), false));
end $f$;

-- A member card's code at the desk or the door: that member's booking of the day, as its ticket's own code. No name, no account.
create or replace function public.staff_member_card(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare v_root text; v_ref text;
begin
  if not coalesce(_staff_mod('queue', false), false) or _staff_is_bikecrew() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(p_code, '') !~* '^[0-9a-f]{16}$' then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  select _wpass_root(w.account) into v_root from wpass w where w.kind = 'member' and w.serial = 'member-' || lower(p_code) limit 1;
  select 'MMC-' || q.queue_num || '-' || left(q.id, 6) into v_ref from queue_entries q
   where q.customer_id = v_root and q.status in ('waiting', 'waitlist', 'active', 'done')
     and _safe_date(left(q.session_date::text, 10)) between _ksa_today() - 1 and _ksa_today()
     and (_safe_date(left(q.session_date::text, 10)) = _ksa_today() or q.status in ('waiting', 'active'))
   order by q.session_date desc, array_position(array['waiting', 'waitlist', 'active', 'done'], q.status), q.queue_num limit 1;
  return jsonb_build_object('ok', true, 'known', v_root is not null, 'ref', v_ref);
end $f$;

-- ── 9. Who may call what ───────────────────────────────────────────────────────────────────────────────────────
revoke all on function public._wpass_now()                                    from public, anon, authenticated;
revoke all on function public._wpass_root(text)                               from public, anon, authenticated;
revoke all on function public._wpass_accounts(text)                           from public, anon, authenticated;
revoke all on function public._wpass_sess(text)                               from public, anon, authenticated;
revoke all on function public._wpass_confirmed(public.queue_entries, public.sessions) from public, anon, authenticated;
revoke all on function public._wpass_rides(text)                              from public, anon, authenticated;
revoke all on function public._wpass_data(public.wpass)                       from public, anon, authenticated;
revoke all on function public._wpass_place(jsonb)                             from public, anon, authenticated;
revoke all on function public._wpass_touch_members(text)                      from public, anon, authenticated;
revoke all on function public._wpass_on_booking()                             from public, anon, authenticated;
revoke all on function public._wpass_on_session()                             from public, anon, authenticated;
revoke all on function public._wpass_on_locker()                              from public, anon, authenticated;
revoke all on function public._wpass_on_registration()                        from public, anon, authenticated;
revoke all on function public._wpass_on_account()                             from public, anon, authenticated;
revoke all on function public._wpass_on_order()                               from public, anon, authenticated;
revoke all on function public._wpass_tick()                                   from public, anon, authenticated;
revoke all on function public._wpass_day()                                    from public, anon, authenticated;
revoke all on function public.wpass_issue(text, text, text, text, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.wpass_open(text, text)                          from public, anon, authenticated;
revoke all on function public.wpass_register(text, text, text, text)          from public, anon, authenticated;
revoke all on function public.wpass_unregister(text, text, text)              from public, anon, authenticated;
revoke all on function public.wpass_changed(text, text)                       from public, anon, authenticated;
revoke all on function public.wpass_batch(text, integer)                      from public, anon, authenticated;
revoke all on function public.wpass_done(text, jsonb, jsonb, jsonb)           from public, anon, authenticated;
revoke all on function public.customer_member_card(text, text)                from public, anon, authenticated;
revoke all on function public.staff_member_card(text)                         from public, anon, authenticated;
-- the Functions ask with the public key; each of these proves its caller itself
grant execute on function public.wpass_issue(text, text, text, text, text, jsonb, text) to anon;
grant execute on function public.wpass_open(text, text)                       to anon;
grant execute on function public.wpass_register(text, text, text, text)       to anon;
grant execute on function public.wpass_unregister(text, text, text)           to anon;
grant execute on function public.wpass_changed(text, text)                    to anon;
grant execute on function public.customer_member_card(text, text)             to anon, authenticated;
grant execute on function public.staff_member_card(text)                      to authenticated;
grant execute on function public.wpass_batch(text, integer)                   to service_role;
grant execute on function public.wpass_done(text, jsonb, jsonb, jsonb)        to service_role;

do $pii$
declare d text; a text := $a$'staff_care_marks',$a$; n int;
begin
  d := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
  if position('''staff_member_card''' in d) > 0 then raise notice 'web26_wallet: _pii_min_rpcs has it already'; return; end if;
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  if n <> 1 then raise exception 'web26_wallet: _pii_min_rpcs: the text to change was found % times, not once', n; end if;
  execute replace(d, a, a || $b$ 'staff_member_card',$b$);
end $pii$;

do $chk$
declare f record; v_who text;
begin
  for f in select p.oid, p.proname, p.prosecdef, p.proconfig from pg_proc p
            where p.pronamespace = 'public'::regnamespace and (p.proname ~ '^_?wpass_' or p.proname in ('customer_member_card', 'staff_member_card')) loop
    if not coalesce('search_path=public' = any (f.proconfig), false) then raise exception '% has no search_path', f.proname; end if;
    if not f.prosecdef and f.proname not in ('_wpass_now', '_wpass_confirmed', '_wpass_place') then raise exception '% is not SECURITY DEFINER', f.proname; end if;
    v_who := concat_ws(',', case when has_function_privilege('anon', f.oid, 'execute') then 'anon' end, case when has_function_privilege('authenticated', f.oid, 'execute') then 'authenticated' end);
    if v_who is distinct from (case when f.proname in ('wpass_issue', 'wpass_open', 'wpass_register', 'wpass_unregister', 'wpass_changed') then 'anon'
        when f.proname = 'customer_member_card' then 'anon,authenticated' when f.proname = 'staff_member_card' then 'authenticated' else '' end) then
      raise exception '% can be called by: %', f.proname, v_who;
    end if;
  end loop;
  if has_table_privilege('anon', 'public.wpass', 'select,insert,update,delete') or has_table_privilege('authenticated', 'public.wpass', 'select,insert,update,delete')
     or has_table_privilege('anon', 'public.wpass_devices', 'select,insert,update,delete') or has_table_privilege('authenticated', 'public.wpass_devices', 'select,insert,update,delete')
     or exists (select 1 from pg_class c where c.oid in ('public.wpass'::regclass, 'public.wpass_devices'::regclass) and not c.relrowsecurity) then
    raise exception 'web26_wallet: a table is open to a client';
  end if;
  if not ('staff_member_card' = any (_pii_min_rpcs())) then raise exception 'web26_wallet: the first-names desk list was not changed'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261228130000', 'web26_wallet') on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- ============================================================================
-- Companies (2026-12-30, the owner's picks 86, 87, 88 and 91).
--
-- 86. A link for a company's day. Staff make it on a session; each employee opens it, gives a name, a height and a bike type,
--     accepts the waiver and gets a code to show at the gate. No account. The organiser's own link says how many have answered
--     and nothing else. The link stops when the day is full, when its own places are taken, or when staff close it.
-- 87. Any company may have what one company has today: its name, logo, price per employee, nights, its own registration link
--     and its own monthly bill. The registrations of Petromin, Petrolube and Dukan (rider_registrations) are not touched, and
--     their part of the monthly bill is the same query as before.
-- 88. A business enquiry is Quoted with an amount, Won, or Lost with a reason, with a date for the next call; offered and won
--     are added up per quarter for admins and the owner.
-- 91. Staff ask an application's sender whether they still want to join. Yes puts it first; No closes it, by the sender's own
--     hand. Nothing closes by itself and nothing is sent.
--
-- New tables: companies, company_nights, company_rides (row security on, no grants: only the functions below read them).
-- An employee's booking is an ordinary queue_entries row with via = 'company' and invite_company = the company's name, so the
-- desk sees it, scans it and checks it in as any other. It is never paid at the booth: paid at 0, kept so by _company_guard.
-- What the company owes for it is company_rides.fare, the price on the day it was booked.
--
-- For anyone holding a link: company_open, company_book, company_count, community_still_answer.
-- For staff: staff_companies, staff_company_save (admins), staff_company_bill, staff_company_day, staff_deal_totals,
-- staff_community_ask_still.
-- Changed in place, each by one line: _house_guard, _house_insert_guard, _price_by_rules, _desk_money_ok,
-- _community_booking_gate, _booking_window_guard, _members_first_guard, _approval_guard, _report_month_bill,
-- staff_move_session, community_track, customer_community_me.
--
-- Undo: update public.companies set open = false;   -- every link stops at once, and nothing else changes
-- The new columns are empty on every older row, and the app reads a database without them as before.
-- ============================================================================
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main

begin;
set local lock_timeout = '5s';

-- ---------- tables ----------------------------------------------------------
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('day', 'standing')),
  name text not null check (length(btrim(name)) between 2 and 80),
  name_ar text check (name_ar is null or length(name_ar) <= 80),
  logo text check (logo is null or (logo ~ '^https://[^\s"''<>]+$' and length(logo) <= 500)),
  price numeric check (price is null or price between 0 and 5000),
  all_nights boolean not null default false,
  max_places integer check (max_places is null or max_places between 1 and 1000),
  ask_bikes boolean not null default true,
  open boolean not null default true,
  key text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  org_key text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  created_at timestamptz not null default now(),
  created_by text,
  updated_at timestamptz not null default now(),
  updated_by text,
  constraint companies_standing_price check (kind <> 'standing' or price is not null)
);
create table if not exists public.company_nights (
  company_id uuid not null references public.companies(id) on delete cascade,
  session_id text not null references public.sessions(id) on update cascade on delete cascade,
  primary key (company_id, session_id)
);
create index if not exists company_nights_session on public.company_nights (session_id);
create table if not exists public.company_rides (
  booking_id text primary key references public.queue_entries(id) on update cascade on delete cascade,
  company_id uuid not null references public.companies(id),
  ref text not null unique check (ref ~ '^[0-9a-f]{32}$'),
  fare numeric check (fare is null or fare between 0 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists company_rides_company on public.company_rides (company_id);

alter table public.companies enable row level security;
alter table public.company_nights enable row level security;
alter table public.company_rides enable row level security;
revoke all on public.companies, public.company_nights, public.company_rides from public, anon, authenticated;
grant select, insert, update, delete on public.companies, public.company_nights, public.company_rides to service_role;

comment on table public.companies is 'A company with its own link: a day (one session) or standing (its nights, its price, its bill).';
comment on table public.company_rides is 'Which booking an employee made through a company link, and what the company owes for it.';

alter table public.site_messages
  add column if not exists deal text,
  add column if not exists quote_amount numeric,
  add column if not exists lost_reason text,
  add column if not exists next_call date,
  add column if not exists quoted_at timestamptz,
  add column if not exists deal_at timestamptz;

alter table public.community_applications
  add column if not exists still_asked_at timestamptz,
  add column if not exists still_asked_by text,
  add column if not exists still_answer text,
  add column if not exists still_at timestamptz;

do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'site_messages_deal_check') then
    alter table public.site_messages add constraint site_messages_deal_check check (
      (deal is null or deal in ('quoted', 'won', 'lost'))
      and (quote_amount is null or quote_amount between 0 and 10000000)
      and (lost_reason is null or length(lost_reason) <= 300)
      and (deal is null or deal = 'lost' or quote_amount is not null)
      and (deal is distinct from 'lost' or length(btrim(coalesce(lost_reason, ''))) > 0));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'community_applications_still_check') then
    alter table public.community_applications add constraint community_applications_still_check check (
      (still_answer is null or still_answer in ('yes', 'no')) and (still_asked_by is null or length(still_asked_by) <= 120));
  end if;
  if (select pg_get_constraintdef(oid) from pg_constraint where conname = 'queue_entries_via_check') not like '%company%' then
    alter table public.queue_entries drop constraint queue_entries_via_check;
    alter table public.queue_entries add constraint queue_entries_via_check
      check (via is null or via in ('kiosk', 'invite', 'company')) not valid;
  end if;
end $c$;

-- ---------- an employee's booking ------------------------------------------
-- True inside company_book alone, while it writes the booking of this session.
create or replace function public._company_booking(p_session text)
returns boolean language sql stable set search_path = public as $function$
  select p_session is not null and split_part(coalesce(current_setting('mm.company', true), ''), '|', 1) = p_session
$function$;

-- via = 'company' is given by company_book and kept: nobody gives it, takes it away, renames its company or charges it.
create or replace function public._company_guard()
returns trigger language plpgsql security definer set search_path = public as $function$
begin
  if tg_op = 'INSERT' then
    if coalesce(new.via, '') <> 'company' then return new; end if;
    if not _company_booking(new.session_id) then new.via := null; return new; end if;
    if exists (select 1 from sessions s where s.id = new.session_id and coalesce(s.needs_approval, false)) then
      new.approval := 'approved';   -- the link is the approval
    end if;
  else
    if coalesce(old.via, '') <> 'company' then
      if coalesce(new.via, '') = 'company' then new.via := old.via; end if;
      return new;
    end if;
    new.via := 'company';
    new.invite_company := old.invite_company;
  end if;
  new.paid := true;
  new.price := 0;
  new.pay_method := null;
  new.card_amount := null;
  new.promo_code := null;
  return new;
end $function$;

drop trigger if exists queue_entries_company on public.queue_entries;
create trigger queue_entries_company before insert or update on public.queue_entries
  for each row execute function public._company_guard();

-- A session a company link may book: a circuit night or an event, ahead, for everyone.
create or replace function public._company_session_ok(s public.sessions, p_kind text)
returns boolean language plpgsql stable set search_path = public as $function$
declare w record;
begin
  if s.id is null or s.cancelled_at is not null or coalesce(s.status, '') in ('cancelled', 'deleted') or s.gender_only is not null then
    return false;
  end if;
  if coalesce(s.event_kind, '') = 'community' then
    if p_kind <> 'day' or coalesce(s.ride_kind, '') <> 'event' then return false; end if;
  elsif coalesce(s.ride_kind, '') = 'snd96' then
    return false;
  end if;
  if p_kind = 'standing' and (not _rider_session_open(s) or coalesce(s.draft, false)) then return false; end if;
  select * into w from _session_window(s);
  return w.ends_at > now();
end $function$;

create or replace function public._company_row(p_booking text)
returns jsonb language sql stable set search_path = public as $function$
  select jsonb_build_object('ref', r.ref, 'code', 'MMC-' || q.queue_num || '-' || left(q.id, 6), 'no', q.queue_num,
                            'name', q.name, 'height', q.height, 'type', nullif(q.type_preference, 'None'),
                            'status', q.status, 'session', q.session_id)
    from company_rides r join queue_entries q on q.id = r.booking_id where r.booking_id = p_booking
$function$;

-- The places left are never said, only whether there are any.
create or replace function public._company_full(c public.companies, s public.sessions)
returns boolean language plpgsql stable set search_path = public as $function$
declare n int; m int;
begin
  select count(*) into n from queue_entries q
   where q.session_id = s.id and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')
     and coalesce(q.type_preference, '') <> 'Own';
  if n >= coalesce(s.capacity, 12) then return true; end if;
  if c.max_places is null then return false; end if;
  select count(*) into m from company_rides r join queue_entries q on q.id = r.booking_id
   where r.company_id = c.id and q.session_id = s.id and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow');
  return m >= c.max_places;
end $function$;

create or replace function public.company_open(p_key text, p_refs text[] default null)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare c companies%rowtype; w jsonb; v_days int; v_to text;
begin
  if coalesce(p_key, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if not _ip_gate('coopen', 400, interval '10 minutes') then return jsonb_build_object('ok', false, 'error', 'throttled'); end if;
  select * into c from companies where key = p_key;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  -- a standing company's nights open to its employees when they open to everyone (Settings > booking window)
  select value into w from site_content where key = 'booking.window';
  begin v_days := (w ->> 'days')::int; exception when others then v_days := null; end;
  v_to := case when v_days >= 0 then to_char((now() at time zone 'Asia/Riyadh')::date + v_days, 'YYYY-MM-DD') else '9999' end;
  return jsonb_build_object('ok', true, 'open', c.open, 'kind', c.kind, 'name', c.name, 'name_ar', c.name_ar, 'logo', c.logo,
    'sessions', case when not c.open then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'date', s.session_date, 'title', s.title, 'title_ar', s.title_ar,
                 'event', coalesce(s.event_kind, '') = 'community', 'bikes', coalesce(s.event_kind, '') <> 'community' or c.ask_bikes,
                 'time', substring(coalesce(s.bike_slots, '') from '"_time"\s*:\s*"([^"]{1,20})"'),
                 'place', nullif(btrim(coalesce(s.location, '')), ''), 'closed_types', to_jsonb(coalesce(s.closed_types, '{}')),
                 'full', _company_full(c, s)) order by s.session_date, s.id)
        from sessions s
       where s.session_date >= to_char((now() at time zone 'Asia/Riyadh')::date - 1, 'YYYY-MM-DD')
         and _company_session_ok(s, c.kind)
         and (exists (select 1 from company_nights n where n.company_id = c.id and n.session_id = s.id)
              or (c.kind = 'standing' and c.all_nights and s.session_date <= v_to
                  and s.required_tag_id is null and not coalesce(s.needs_approval, false)))), '[]'::jsonb) end,
    'mine', coalesce((select jsonb_agg(_company_row(r.booking_id) || jsonb_build_object('date', s.session_date, 'title', s.title,
                        'title_ar', s.title_ar, 'time', substring(coalesce(s.bike_slots, '') from '"_time"\s*:\s*"([^"]{1,20})"'),
                        'place', nullif(btrim(coalesce(s.location, '')), ''), 'event', coalesce(s.event_kind, '') = 'community') order by s.session_date, q.queue_num)
                        from company_rides r join queue_entries q on q.id = r.booking_id join sessions s on s.id = q.session_id
                       where r.company_id = c.id and r.ref = any (p_refs[1:30])
                         and q.status in ('waiting', 'active')), '[]'::jsonb));
end $function$;

create or replace function public.company_book(p_key text, p_ref text, p_session text, p_name text, p_height integer,
                                               p_type text, p_size text, p_waiver text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare c companies%rowtype; s sessions%rowtype; r company_rides%rowtype; q queue_entries%rowtype;
        v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
        v_type text := coalesce(p_type, ''); v_size text := coalesce(p_size, ''); v_bikes boolean; v_id text; v_err text;
        v_now text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
begin
  if coalesce(p_key, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if coalesce(p_ref, '') !~ '^[0-9a-f]{32}$' then return jsonb_build_object('ok', false, 'error', 'ref'); end if;
  if not _ip_gate('cobook', 200, interval '1 hour') then return jsonb_build_object('ok', false, 'error', 'throttled'); end if;
  select * into c from companies where key = p_key;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if not c.open then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if length(v_name) not between 3 and 120 or v_name !~ '\s' then return jsonb_build_object('ok', false, 'error', 'name'); end if;
  if v_name like '%-%' or not _name_chars_ok(v_name) or not _name_parts_ok(v_name) then
    return jsonb_build_object('ok', false, 'error', 'name_chars');
  end if;

  select * into s from sessions where id = p_session;
  if not _company_session_ok(s, c.kind)
     or not (exists (select 1 from company_nights n where n.company_id = c.id and n.session_id = s.id)
             or (c.kind = 'standing' and c.all_nights and s.required_tag_id is null and not coalesce(s.needs_approval, false))) then
    return jsonb_build_object('ok', false, 'error', 'session');
  end if;
  v_bikes := coalesce(s.event_kind, '') <> 'community' or c.ask_bikes;
  -- the waiver of what they do: a ride's, or an activity's when no bike is asked
  if coalesce(p_waiver, '') !~ (case when v_bikes then '^[0-9]{4}-[0-9]{2}-v[0-9]{1,6}$' else '^activity-[0-9]{4}-[0-9]{2}-v[0-9]{1,6}$' end) then
    return jsonb_build_object('ok', false, 'error', 'waiver');
  end if;
  if _waiver_outdated(p_waiver) then raise exception 'WAIVER_OUTDATED' using errcode = 'P0001'; end if;
  if v_bikes then
    if p_height is null or p_height not between 80 and 250 then return jsonb_build_object('ok', false, 'error', 'height'); end if;
    if v_type not in ('Road', 'Hybrid', 'Mountain') then return jsonb_build_object('ok', false, 'error', 'type'); end if;
    if v_size !~ '^(XS|S|M|L|XL)?$' then v_size := ''; end if;
  else
    p_height := null; v_type := 'None'; v_size := '';
  end if;

  perform pg_advisory_xact_lock(hashtext('company:' || p_ref));
  select * into r from company_rides where ref = p_ref;
  if r.booking_id is not null then
    select * into q from queue_entries where id = r.booking_id;
    if r.company_id <> c.id or q.session_id <> s.id then return jsonb_build_object('ok', false, 'error', 'ref'); end if;
    if q.status <> 'waiting' then return jsonb_build_object('ok', false, 'error', 'checked_in', 'mine', _company_row(q.id)); end if;
    if q.assigned_bike_id is not null and v_type is distinct from coalesce(q.type_preference, '') then
      return jsonb_build_object('ok', false, 'error', 'checked_in', 'mine', _company_row(q.id));   -- staff gave the bike already
    end if;
  elsif not _key_gate('cobook:' || c.id, 300, interval '1 hour') then
    return jsonb_build_object('ok', false, 'error', 'throttled');
  end if;

  begin
    perform pg_advisory_xact_lock(hashtext('cap:' || s.id));
    if r.booking_id is not null then
      update queue_entries set name = v_name, height = p_height, type_preference = v_type, size = v_size,
             waiver_version = p_waiver, waiver_at = v_now where id = q.id returning * into q;
    else
      if _company_full(c, s) then raise exception 'CO_FULL'; end if;
      v_id := (select string_agg(chr(97 + floor(random() * 26)::int), '') from generate_series(1, 15));
      perform set_config('mm.company', s.id || '|' || c.id, true);
      insert into queue_entries (id, name, email, phone, size, height, type_preference, paid, price, session_id, session_day,
                                 session_date, queue_num, status, registered_at, walk_in, customer_id, waiver_version, waiver_at,
                                 via, invite_company)
      values (v_id, v_name, null, null, v_size, p_height, v_type, true, 0, s.id, coalesce(s.day, ''), s.session_date, 0, 'waiting',
              to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), true, null, p_waiver, v_now, 'company', c.name)
      returning * into q;
      perform set_config('mm.company', '', true);
      if q.status = 'waitlist' then
        raise exception '%', case when v_type <> 'None' and not _company_full(c, s) then 'TYPE_FULL' else 'CO_FULL' end;
      end if;
      insert into company_rides (booking_id, company_id, ref, fare) values (q.id, c.id, p_ref, case when c.kind = 'standing' then c.price end);
    end if;
  exception when others then
    get stacked diagnostics v_err = message_text;
    perform set_config('mm.company', '', true);
    if v_err in ('CO_FULL', 'WAITLIST_FULL') then return jsonb_build_object('ok', false, 'error', 'full'); end if;
    if v_err in ('TYPE_CLOSED', 'TYPE_FULL') then return jsonb_build_object('ok', false, 'error', 'type_full', 'type', v_type); end if;
    raise;
  end;
  return jsonb_build_object('ok', true, 'mine', _company_row(q.id));
end $function$;

-- The organiser: how many have answered, and nothing about who.
create or replace function public.company_count(p_key text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare c companies%rowtype; s sessions%rowtype; n int;
begin
  if coalesce(p_key, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if not _ip_gate('cocount', 120, interval '10 minutes') then return jsonb_build_object('ok', false, 'error', 'throttled'); end if;
  select * into c from companies where org_key = p_key and kind = 'day';
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  select x.* into s from company_nights cn join sessions x on x.id = cn.session_id where cn.company_id = c.id limit 1;
  select count(*) into n from company_rides r join queue_entries q on q.id = r.booking_id
   where r.company_id = c.id and coalesce(q.status, '') not in ('cancelled', 'removed');
  return jsonb_build_object('ok', true, 'name', c.name, 'name_ar', c.name_ar, 'logo', c.logo, 'answered', n,
    'open', c.open and _company_session_ok(s, 'day') and not _company_full(c, s),
    'date', s.session_date, 'title', s.title, 'title_ar', s.title_ar, 'event', coalesce(s.event_kind, '') = 'community',
    'time', substring(coalesce(s.bike_slots, '') from '"_time"\s*:\s*"([^"]{1,20})"'));
end $function$;

-- ---------- staff: a day's link --------------------------------------------
create or replace function public.staff_company_day(p_session text, p jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare c companies%rowtype; s sessions%rowtype; v_by text := left(coalesce(auth.jwt() ->> 'email', ''), 120);
        v_name text; v_max int; v_logo text;
begin
  if not _staff_mod('sessions', p is not null) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  select * into s from sessions where id = p_session;
  if s.id is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if p is not null then
    perform pg_advisory_xact_lock(hashtext('coday:' || s.id));
  end if;
  select x.* into c from companies x join company_nights n on n.company_id = x.id where n.session_id = s.id and x.kind = 'day' limit 1;
  if p is not null then
    if c.id is null and not _company_session_ok(s, 'day') then return jsonb_build_object('ok', false, 'error', 'session'); end if;
    v_name := btrim(regexp_replace(coalesce(p ->> 'name', ''), '\s+', ' ', 'g'));
    if length(v_name) not between 2 and 80 then return jsonb_build_object('ok', false, 'error', 'name'); end if;
    if coalesce(p ->> 'max', '') !~ '^[0-9]{0,4}$' or nullif(p ->> 'max', '')::int not between 1 and 1000 then
      return jsonb_build_object('ok', false, 'error', 'max');
    end if;
    v_max := nullif(p ->> 'max', '')::int;
    v_logo := nullif(btrim(coalesce(p ->> 'logo', '')), '');
    if v_logo is not null and (v_logo !~ '^https://[^\s"''<>]+$' or length(v_logo) > 500) then
      return jsonb_build_object('ok', false, 'error', 'logo');
    end if;
    if c.id is null then
      insert into companies (kind, name, logo, max_places, ask_bikes, open, created_by, updated_by)
      values ('day', v_name, v_logo, v_max, coalesce((p ->> 'bikes')::boolean, true), true, v_by, v_by) returning * into c;
      insert into company_nights (company_id, session_id) values (c.id, s.id);
    else
      update companies set name = v_name, logo = v_logo, max_places = v_max, ask_bikes = coalesce((p ->> 'bikes')::boolean, ask_bikes),
             open = coalesce((p ->> 'open')::boolean, open), updated_at = now(), updated_by = v_by
       where id = c.id returning * into c;
    end if;
  end if;
  if c.id is null then return jsonb_build_object('ok', true, 'can', _company_session_ok(s, 'day')); end if;
  return jsonb_build_object('ok', true, 'company', to_jsonb(c) - 'price' - 'all_nights' - 'created_by' - 'updated_by',
    'full', _company_full(c, s), 'can', _company_session_ok(s, 'day'),
    'answered', (select count(*) from company_rides r join queue_entries q on q.id = r.booking_id
                  where r.company_id = c.id and coalesce(q.status, '') not in ('cancelled', 'removed')),
    'bikes', coalesce((select jsonb_agg(jsonb_build_object('type', x.ty, 'size', x.sz, 'n', x.n) order by x.ty, x.sz)
                         from (select q.type_preference as ty, coalesce(q.size, '') as sz, count(*) as n
                                 from company_rides r join queue_entries q on q.id = r.booking_id
                                where r.company_id = c.id and coalesce(q.type_preference, '') not in ('', 'None')
                                  and coalesce(q.status, '') not in ('cancelled', 'removed') group by 1, 2) x), '[]'::jsonb));
end $function$;

-- ---------- staff: standing companies ---------------------------------------
create or replace function public.staff_companies()
returns jsonb language plpgsql stable security definer set search_path = public as $function$
begin
  if not (is_admin() or _staff_owner()) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg((to_jsonb(c) - 'org_key' - 'created_by' - 'ask_bikes' - 'kind') || jsonb_build_object(
             'nights', coalesce((select jsonb_agg(n.session_id order by s.session_date, n.session_id)
                                   from company_nights n join sessions s on s.id = n.session_id where n.company_id = c.id), '[]'::jsonb))
           order by c.open desc, lower(c.name))
      from companies c where c.kind = 'standing'), '[]'::jsonb);
end $function$;

create or replace function public.staff_company_save(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare c companies%rowtype; v_by text := left(coalesce(auth.jwt() ->> 'email', ''), 120); v_name text; v_price numeric; v_logo text;
        v_nights text[]; v_all boolean := coalesce((p ->> 'all_nights')::boolean, false);
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  v_name := btrim(regexp_replace(coalesce(p ->> 'name', ''), '\s+', ' ', 'g'));
  if length(v_name) not between 2 and 80 then return jsonb_build_object('ok', false, 'error', 'name'); end if;
  -- these three have their own registration and their own lines on the bill
  if lower(v_name) in ('petromin', 'petrolube', 'dukan') then return jsonb_build_object('ok', false, 'error', 'taken'); end if;
  if coalesce(p ->> 'price', '') !~ '^[0-9]{1,4}(\.[0-9]{1,2})?$' then return jsonb_build_object('ok', false, 'error', 'price'); end if;
  v_price := (p ->> 'price')::numeric;
  if v_price > 5000 then return jsonb_build_object('ok', false, 'error', 'price'); end if;
  v_logo := nullif(btrim(coalesce(p ->> 'logo', '')), '');
  if v_logo is not null and (v_logo !~ '^https://[^\s"''<>]+$' or length(v_logo) > 500) then
    return jsonb_build_object('ok', false, 'error', 'logo');
  end if;
  if length(coalesce(p ->> 'name_ar', '')) > 80 then return jsonb_build_object('ok', false, 'error', 'name'); end if;
  perform pg_advisory_xact_lock(hashtext('companies'));
  if exists (select 1 from companies x where x.kind = 'standing' and lower(x.name) = lower(v_name) and x.id::text <> coalesce(p ->> 'id', '')) then
    return jsonb_build_object('ok', false, 'error', 'taken');
  end if;
  if coalesce(p ->> 'id', '') = '' then
    insert into companies (kind, name, name_ar, logo, price, all_nights, open, created_by, updated_by)
    values ('standing', v_name, nullif(btrim(coalesce(p ->> 'name_ar', '')), ''), v_logo, v_price, v_all,
            coalesce((p ->> 'open')::boolean, true), v_by, v_by) returning * into c;
  else
    update companies set name = v_name, name_ar = nullif(btrim(coalesce(p ->> 'name_ar', '')), ''), logo = v_logo, price = v_price,
           all_nights = v_all, open = coalesce((p ->> 'open')::boolean, open), updated_at = now(), updated_by = v_by
     where id::text = p ->> 'id' and kind = 'standing' returning * into c;
    if c.id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  end if;
  if jsonb_typeof(p -> 'nights') = 'array' then
    v_nights := array(select jsonb_array_elements_text(p -> 'nights') limit 400);
    -- a night already over keeps its place in the list
    delete from company_nights n using sessions s
     where n.company_id = c.id and s.id = n.session_id and n.session_id <> all (v_nights)
       and s.session_date >= to_char((now() at time zone 'Asia/Riyadh')::date, 'YYYY-MM-DD');
    insert into company_nights (company_id, session_id)
      select c.id, s.id from sessions s where s.id = any (v_nights) and _company_session_ok(s, 'standing')
      on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'id', c.id);
end $function$;

-- One company's month, in the shape of the monthly bill.
create or replace function public.staff_company_bill(p_id uuid, p_month text)
returns jsonb language plpgsql stable security definer set search_path = public as $function$
declare v_name text; v_from date; b jsonb;
begin
  if not (is_admin() or _staff_owner()) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if coalesce(p_month, '') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'BAD_MONTH' using errcode = '22023'; end if;
  select name into v_name from companies where id = p_id and kind = 'standing';
  if v_name is null then return jsonb_build_object('companies', '[]'::jsonb, 'no_company', 0); end if;
  v_from := (p_month || '-01')::date;
  b := _report_month_bill(v_from, (v_from + interval '1 month' - interval '1 day')::date);
  return jsonb_build_object('no_company', 0, 'companies', coalesce((
    select jsonb_agg(x) from jsonb_array_elements(b -> 'companies') x where x ->> 'name' = v_name), '[]'::jsonb));
end $function$;

-- ---------- business enquiries ----------------------------------------------
create or replace function public._sm_deal_stamp()
returns trigger language plpgsql set search_path = public as $function$
begin
  new.lost_reason := case when new.deal = 'lost' then left(btrim(new.lost_reason), 300) end;
  if tg_op = 'INSERT' then
    new.quoted_at := case when new.deal in ('quoted', 'won') then now() end;
    new.deal_at := case when new.deal is not null then now() end;
    return new;
  end if;
  new.quoted_at := old.quoted_at;
  new.deal_at := old.deal_at;
  if new.deal is distinct from old.deal then
    new.deal_at := case when new.deal is not null then now() end;
    if new.deal in ('quoted', 'won') and new.quoted_at is null then new.quoted_at := now(); end if;
    if new.deal is null then new.quoted_at := null; new.quote_amount := null; end if;
    if new.deal in ('won', 'lost') then new.next_call := null; end if;
  end if;
  return new;
end $function$;

drop trigger if exists site_messages_deal on public.site_messages;
create trigger site_messages_deal before insert or update on public.site_messages
  for each row execute function public._sm_deal_stamp();

-- Offered in the quarter the quote was first given, won in the quarter it was won, by Riyadh's calendar.
create or replace function public.staff_deal_totals()
returns jsonb language plpgsql stable security definer set search_path = public as $function$
begin
  if not (is_admin() or _staff_owner()) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('q', x.q, 'offered_n', x.on_, 'offered', x.o, 'won_n', x.wn, 'won', x.w) order by x.q desc)
      from (select y.q, count(*) filter (where y.k = 'o') as on_, coalesce(sum(y.a) filter (where y.k = 'o'), 0) as o,
                   count(*) filter (where y.k = 'w') as wn, coalesce(sum(y.a) filter (where y.k = 'w'), 0) as w
              from (select to_char(quoted_at at time zone 'Asia/Riyadh', 'YYYY"-Q"Q') as q, 'o' as k, quote_amount as a
                      from site_messages where kind = 'business' and quoted_at is not null and quote_amount is not null
                    union all
                    select to_char(deal_at at time zone 'Asia/Riyadh', 'YYYY"-Q"Q'), 'w', quote_amount
                      from site_messages where kind = 'business' and deal = 'won' and deal_at is not null) y
             group by y.q order by y.q desc limit 12) x), '[]'::jsonb);
end $function$;

-- ---------- "Do you still want to join?" ------------------------------------
create or replace function public.staff_community_ask_still(p_ids uuid[])
returns jsonb language plpgsql security definer set search_path = public as $function$
declare v uuid[];
begin
  if not _staff_mod('community', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 500 then return jsonb_build_object('ok', false, 'error', 'ids'); end if;
  -- one asked and not answered yet keeps its first date: that is how long it has been silent
  with u as (
    update community_applications set still_asked_at = now(), still_asked_by = left(coalesce(auth.jwt() ->> 'email', ''), 120),
           still_answer = null, still_at = null
     where id = any (p_ids) and status = 'pending' and merged_into is null
       and (still_asked_at is null or still_answer is not null)
    returning id)
  select array_agg(id) into v from u;
  return jsonb_build_object('ok', true, 'asked', coalesce(to_jsonb(v), '[]'::jsonb));
end $function$;

create or replace function public.community_still_answer(p_track text, p_yes boolean)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare a community_applications%rowtype;
begin
  if p_track is null or p_track !~ '^[0-9a-f]{48}$' or p_yes is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if not _ip_gate('commstill', 30, interval '10 minutes') then return jsonb_build_object('ok', false, 'error', 'throttled'); end if;
  select * into a from community_applications where track_token = p_track for update;
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if a.status <> 'pending' or a.still_asked_at is null or a.still_answer is not null then
    return jsonb_build_object('ok', false, 'error', 'answered', 'status', a.status, 'answer', a.still_answer);
  end if;
  if p_yes then
    update community_applications set still_answer = 'yes', still_at = now() where id = a.id;
  else
    update community_applications set still_answer = 'no', still_at = now(), status = 'rejected', decided_at = now(),
           decided_by = 'applicant', decided_reason = 'withdrew', updated_at = now() where id = a.id;
    perform _updates_application(a.customer_id, a.id, null);   -- their own doing: no "not accepted" line in Updates
  end if;
  return jsonb_build_object('ok', true, 'answer', case when p_yes then 'yes' else 'no' end);
end $function$;

-- ---------- one line each in functions that exist ----------------------------
do $patch$
declare p record; v_def text; v_n int; v_oid oid;
begin
  for p in select * from (values
    ('_house_guard',
     $a$  if coalesce(new.pm_visitor, false) then return new; end if;$a$,
     $b$  if coalesce(new.via, '') = 'company' then return new; end if;   -- a company's employee: the company pays (20261231171200)
  if coalesce(new.pm_visitor, false) then return new; end if;$b$),
    ('_house_insert_guard',
     $a$  if coalesce(new.pm_visitor, false) then return new; end if;$a$,
     $b$  if coalesce(new.via, '') = 'company' then return new; end if;   -- a company's employee: the company pays (20261231171200)
  if coalesce(new.pm_visitor, false) then return new; end if;$b$),
    ('_price_by_rules',
     $a$if ty = 'Own' or coalesce(n.pm_visitor, false) then return 0; end if;$a$,
     $b$if ty = 'Own' or coalesce(n.pm_visitor, false) or coalesce(n.via, '') = 'company' /* 20261231171200 */ then return 0; end if;$b$),
    ('_desk_money_ok',
     $a$  v_free := coalesce(q.type_preference, '') = 'Own' or coalesce(q.pm_visitor, false)$a$,
     $b$  v_free := coalesce(q.type_preference, '') = 'Own' or coalesce(q.pm_visitor, false)
            or exists (select 1 from queue_entries ce where ce.id = q.id and ce.via = 'company') /* 20261231171200 */$b$),
    ('_community_booking_gate',
     $a$begin
  select * into s from sessions where id = new.session_id;$a$,
     $b$begin
  if tg_op = 'INSERT' and _company_booking(new.session_id) then return new; end if;   -- company_book's link lets them in (20261231171200)
  select * into s from sessions where id = new.session_id;$b$),
    ('_booking_window_guard',
     $a$  if is_staff() then return new; end if;$a$,
     $b$  if is_staff() then return new; end if;
  if tg_op = 'INSERT' and _company_booking(new.session_id) then return new; end if;   -- a night staff chose for the company (20261231171200)$b$),
    ('_members_first_guard',
     $a$  -- leaving, finishing or being marked a no-show is never refused$a$,
     $b$  if tg_op = 'INSERT' and _company_booking(new.session_id) then return new; end if;   -- a night staff chose for the company (20261231171200)
  -- leaving, finishing or being marked a no-show is never refused$b$),
    ('_approval_guard',
     $a$  if tg_op = 'INSERT' then
$a$,
     $b$  if tg_op = 'INSERT' then
    if _company_booking(new.session_id) then return new; end if;   -- the company's link is the approval (20261231171200)
$b$),
    ('_report_month_bill',
     $a$       and left(rr.session_id, 10) between to_char(p_from, 'YYYY-MM-DD') and to_char(p_to, 'YYYY-MM-DD')
  )$a$,
     $b$       and left(rr.session_id, 10) between to_char(p_from, 'YYYY-MM-DD') and to_char(p_to, 'YYYY-MM-DD')
    union all   -- the employees of the companies in Settings > Companies who rode (20261231171200)
    select q.session_id, q.queue_num::text, null::integer, q.name, q.type_preference, cr.fare, c.name
      from company_rides cr join companies c on c.id = cr.company_id join queue_entries q on q.id = cr.booking_id
     where cr.fare is not null and q.status = 'done'
       and left(q.session_date, 10) between to_char(p_from, 'YYYY-MM-DD') and to_char(p_to, 'YYYY-MM-DD')
  )$b$),
    ('staff_move_session',
     $a$    update queue_entries set reminded_at = null, reminded_kind = null$a$,
     $b$    update company_nights set session_id = v_to where session_id = p_from;   -- a company's link follows its night (20261231171200)
    update queue_entries set reminded_at = null, reminded_kind = null$b$),
    ('community_track',
     $a$    'fix_done_at', a.fix_done_at,$a$,
     $b$    'fix_done_at', a.fix_done_at,
    'still', case when a.still_asked_at is not null and (a.status = 'pending' or a.still_answer = 'no')   -- 20261231171200
                  then jsonb_build_object('asked_at', a.still_asked_at, 'answer', a.still_answer, 'at', a.still_at) end,$b$),
    ('customer_community_me',
     $a$    'pending', a.id is not null,$a$,
     $b$    'pending', a.id is not null,
    'still', a.id is not null and a.still_asked_at is not null and a.still_answer is null,   -- 20261231171200$b$)
  ) t(fn, a, b) loop
    select count(*), max(x.oid::bigint)::oid into v_n, v_oid from pg_proc x join pg_namespace n on n.oid = x.pronamespace
     where n.nspname = 'public' and x.proname = p.fn;
    if v_n <> 1 then raise exception '% is there % times, 1 expected', p.fn, v_n; end if;
    v_def := pg_get_functiondef(v_oid);
    if position('20261231171200' in v_def) > 0 then raise notice '% has it already', p.fn; continue; end if;
    v_n := (length(v_def) - length(replace(v_def, p.a, ''))) / length(p.a);
    if v_n <> 1 then raise exception '% has the line % times, 1 expected', p.fn, v_n; end if;
    execute replace(v_def, p.a, p.b);
  end loop;
end $patch$;

-- ---------- who may call what ------------------------------------------------
revoke all on function public._company_booking(text), public._company_guard(), public._company_session_ok(public.sessions, text),
  public._company_row(text), public._company_full(public.companies, public.sessions), public._sm_deal_stamp(),
  public.company_open(text, text[]), public.company_book(text, text, text, text, integer, text, text, text),
  public.company_count(text), public.staff_company_day(text, jsonb), public.staff_companies(), public.staff_company_save(jsonb),
  public.staff_company_bill(uuid, text), public.staff_deal_totals(), public.staff_community_ask_still(uuid[]),
  public.community_still_answer(text, boolean) from public, anon, authenticated;
-- read inside _booking_window_guard, which runs as whoever books
grant execute on function public._company_booking(text) to anon, authenticated, service_role;
grant execute on function public.company_open(text, text[]), public.company_book(text, text, text, text, integer, text, text, text),
  public.company_count(text), public.community_still_answer(text, boolean) to anon, authenticated, service_role;
grant execute on function public.staff_company_day(text, jsonb), public.staff_companies(), public.staff_company_save(jsonb),
  public.staff_company_bill(uuid, text), public.staff_deal_totals(), public.staff_community_ask_still(uuid[]) to authenticated, service_role;
grant execute on function public._sm_deal_stamp() to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231171200', 'sp170_a_company')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

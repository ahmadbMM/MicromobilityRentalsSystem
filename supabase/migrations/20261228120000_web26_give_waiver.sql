-- ============================================================================
-- Rider round, part two (2026-12-25)
-- ----------------------------------------------------------------------------
--  1. booking-ux-6: a rider of a party reads the ride's waiver and accepts it on their own phone. The one who booked shares a
--     link (customer_waiver_link: 48 hex digits, for that one rider, that one session and nothing else, until the ride's day
--     is over; it stops when the rider's name or the session changes). waiver_open answers what the page needs: the first
--     name and which session. waiver_accept writes when and which text (waiver_links.accepted_at, version). Staff see who has
--     (staff_waiver_accepts, booking ids only). The booker's own acceptance and the rule that no rider books without a waiver
--     stay as they are: nothing here writes queue_entries.
--  2. rental-industry-6: give my place to another account. OFF until an admin picks kinds of session (Settings > Business
--     give_kinds; none = nothing). The rider types a mobile number; the answer never says whether an account has it. Its
--     account finds the place under My bookings and in Updates, for a day at most, and takes it with the waiver
--     (customer_take_place): in one transaction the first booking is cancelled as its rider would
--     (customer_booking_update) and the new one is made as the receiver would (customer_create_booking), so every rule on
--     who may book, tags, limits, gender, bikes, prices and the waiver is theirs, and any refusal undoes both.
--     Never: a paid booking, a party, a session behind a tag, one staff approve, one with a waitlist, one that has begun.
-- Changed in place, each piece found exactly once: staff_set_biz (give_kinds is among the settings riders' pages read),
--   _pii_min_rpcs (staff_waiver_accepts gives no name). push_words gains two messages. No other row is changed.
-- Runs twice without harm.
-- Rollback: supabase/rollbacks/20261228120000_web26_give_waiver.sql. Check (read only): supabase/checks/web26-give-waiver.sql.
-- ============================================================================

begin;
set local lock_timeout = '5s';

create temp table _w26b_before on commit drop as
  select p.oid, p.proname as fn, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg, coalesce(p.proacl::text, '') as acl
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('staff_set_biz', '_pii_min_rpcs');

create or replace function pg_temp._swap(p_fn text, p_old text, p_new text) returns void language plpgsql as $f$
declare d text; n int;
begin
  d := pg_get_functiondef(p_fn::regprocedure);
  if position(p_new in d) > 0 then raise notice '%: already changed', p_fn; return; end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then raise exception '%: the piece to change was found % times', p_fn, n; end if;
  execute replace(d, p_old, p_new);
end $f$;

-- ── 1. The waiver on a companion's own phone ────────────────────────────────────────────────────────
create table if not exists public.waiver_links (
  code        text primary key check (code ~ '^[0-9a-f]{48}$'),
  entry_id    text not null references public.queue_entries(id) on update cascade on delete cascade,
  session_id  text not null,
  name_mark   text not null,
  made_at     timestamptz not null default now(),
  ends_at     timestamptz not null,
  ended_at    timestamptz,
  accepted_at timestamptz,
  version     text check (version ~ '^[A-Za-z0-9._-]{1,40}$'),
  constraint waiver_links_both check ((accepted_at is null) = (version is null))
);
create unique index if not exists waiver_links_live on public.waiver_links (entry_id) where ended_at is null;
create index if not exists waiver_links_session on public.waiver_links (session_id) where accepted_at is not null;
comment on table public.waiver_links is 'One link per rider of a party to read and accept the waiver on their own phone, and the record of it. Closed: read only through customer_waiver_link, waiver_open, waiver_accept and staff_waiver_accepts.';
alter table public.waiver_links enable row level security;
revoke all on table public.waiver_links from public, anon, authenticated;

create or replace function public.customer_waiver_link(p_id text, p_token text, p_entry_id text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $f$
declare q queue_entries%rowtype; l waiver_links%rowtype; k text; v_day date;
begin
  if p_id is null or p_token is null or not coalesce(_cust_token_ok(p_id, p_token), false) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into q from queue_entries x where x.id = p_entry_id and x.customer_id = p_id for update;
  if not found or q.status not in ('waiting', 'waitlist', 'active') then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  v_day := _safe_date(q.session_date);
  if v_day is null or v_day < _ksa_today() then return jsonb_build_object('ok', false, 'error', 'late'); end if;
  if not _ticket_link_ride(q.session_id)
     or not exists (select 1 from queue_entries o where o.customer_id = p_id and o.session_id = q.session_id and o.id <> q.id) then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  select * into l from waiver_links x where x.entry_id = q.id and x.ended_at is null;
  if l.code is not null and l.session_id = q.session_id and l.name_mark = _ticket_link_mark(l.code, q.name) then
    if l.accepted_at is not null then return jsonb_build_object('ok', true, 'done', true); end if;
    if l.ends_at > now() then return jsonb_build_object('ok', true, 'code', l.code); end if;
  end if;
  if (select count(*) from waiver_links x join queue_entries o on o.id = x.entry_id
       where o.customer_id = p_id and x.made_at > now() - interval '1 hour') >= 40 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  update waiver_links x set ended_at = now() where x.entry_id = q.id and x.ended_at is null;
  k := encode(gen_random_bytes(24), 'hex');
  insert into waiver_links (code, entry_id, session_id, name_mark, ends_at)
  values (k, q.id, q.session_id, _ticket_link_mark(k, q.name), (v_day + 1)::timestamp at time zone 'Asia/Riyadh');
  return jsonb_build_object('ok', true, 'code', k);
end $f$;

-- The row a code opens now, else nothing: the one place that says when a link is good.
create or replace function public._waiver_link(p_code text)
returns waiver_links language sql stable security definer set search_path = public as $f$
  select l.* from waiver_links l join queue_entries q on q.id = l.entry_id
   where p_code ~ '^[0-9a-f]{48}$' and l.code = p_code and l.ended_at is null and l.ends_at > now()
     and q.status in ('waiting', 'waitlist', 'active') and q.session_id = l.session_id and l.name_mark = _ticket_link_mark(l.code, q.name)
     and _ticket_link_ride(q.session_id)
     and exists (select 1 from sessions s where s.id = q.session_id and s.cancelled_at is null)
     and exists (select 1 from customers c where c.id = q.customer_id and c.archived_at is null and c.merged_into is null)
$f$;

create or replace function public.waiver_open(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare l waiver_links%rowtype; v jsonb;
begin
  l := _waiver_link(p_code);
  if l.code is null then -- only a code that is none counts against the caller
    return jsonb_build_object('ok', false, 'error', case when _ip_gate('wvopen', 40, interval '10 minutes') then 'gone' else 'busy' end);
  end if;
  select jsonb_build_object('ok', true, 'done', l.accepted_at is not null,
           'first', split_part(btrim(regexp_replace(coalesce(q.name, ''), '\s+', ' ', 'g')), ' ', 1),
           'date', s.session_date, 'time', substring(coalesce(s.bike_slots, '') from '"_time"\s*:\s*"([^"]*)"'),
           'ek', s.event_kind, 'rk', s.ride_kind, 'title', nullif(btrim(s.title), ''), 'title_ar', nullif(btrim(s.title_ar), ''))
    into v from queue_entries q join sessions s on s.id = q.session_id where q.id = l.entry_id;
  return v;
end $f$;

create or replace function public.waiver_accept(p_code text, p_version text)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare l waiver_links%rowtype; s sessions%rowtype; v_kind text;
begin
  l := _waiver_link(p_code);
  if l.code is null then
    return jsonb_build_object('ok', false, 'error', case when _ip_gate('wvopen', 40, interval '10 minutes') then 'gone' else 'busy' end);
  end if;
  if l.accepted_at is not null then return jsonb_build_object('ok', true); end if;
  select x.* into s from sessions x where x.id = l.session_id;
  -- the text of this kind of session and no other, in the version in force (as staff_record_waiver)
  v_kind := case when coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, '') <> 'snd96' then
              (case when s.ride_kind = 'swim' then 'swim' when s.ride_kind = 'farm' then 'farm'
                    when s.ride_kind in ('workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'rm10k', 'yoga', 'ktri', 't100r', 'paint', 'ktbus') then 'activity'
                    else '' end)
            else '' end;
  if coalesce(p_version, '') !~ '^((swim|activity|farm)-)?[0-9]{4}-[0-9]{2}-v[0-9]{1,6}$' or _waiver_outdated(p_version)
     or coalesce(substring(p_version from '^(swim|activity|farm)-'), '') <> v_kind then
    return jsonb_build_object('ok', false, 'error', 'version');
  end if;
  update waiver_links x set accepted_at = now(), version = p_version where x.code = l.code and x.accepted_at is null;
  return jsonb_build_object('ok', true);
end $f$;

-- Who of a session's riders accepted it themselves: booking ids, no names. For staff who see bookings.
create or replace function public.staff_waiver_accepts(p_session text)
returns text[] language plpgsql stable security definer set search_path = public as $f$
begin
  if not coalesce(_staff_mod('queue', false), false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((select array_agg(l.entry_id) from waiver_links l join queue_entries q on q.id = l.entry_id and q.session_id = l.session_id
                    where l.session_id = p_session and l.accepted_at is not null and l.ended_at is null
                      and l.name_mark = _ticket_link_mark(l.code, q.name)), '{}'::text[]);
end $f$;

select pg_temp._swap('public._pii_min_rpcs()', $a$'staff_record_waiver',$a$, $a$'staff_record_waiver', 'staff_waiver_accepts',$a$);

-- ── 2. Give my place to another account ─────────────────────────────────────────────────────────────
select pg_temp._swap('public.staff_set_biz(jsonb)', $a$'saved_riders','bring_usual']$a$, $a$'saved_riders','bring_usual','give_kinds']$a$);

create table if not exists public.place_gives (
  id         uuid primary key default gen_random_uuid(),
  entry_id   text not null,
  session_id text not null,
  from_cust  text not null,
  to_cust    text,          -- null: no account has the number typed; the rider who typed it is never told
  tail       text not null, -- the number's last four digits, for the rider who typed it
  made_at    timestamptz not null default now(),
  ends_at    timestamptz not null,
  ended_at   timestamptz,
  how        text check (how in ('taken', 'no', 'back')),
  constraint place_gives_over check ((ended_at is null) = (how is null))
);
create unique index if not exists place_gives_live on public.place_gives (entry_id) where ended_at is null;
create index if not exists place_gives_to on public.place_gives (to_cust) where ended_at is null and to_cust is not null;
comment on table public.place_gives is 'A place one rider offers another account (Settings > Business give_kinds). Closed: read only through customer_give_place, customer_given_places and customer_take_place. Rows go 30 days after they end.';
alter table public.place_gives enable row level security;
revoke all on table public.place_gives from public, anon, authenticated;

-- May this booking be passed on now? The kinds an admin picked, of the ones that carry nothing personal (no race entry, no
-- code, no approval); a single rider, waiting, unpaid; nobody on the waitlist.
create or replace function public._give_ok(p_entry text)
returns boolean language sql stable security definer set search_path = public as $f$
  select coalesce((
    select q.status = 'waiting' and q.checked_in_at is null and coalesce(q.type_preference, 'Any') <> 'Any' and not (coalesce(q.paid, false) and coalesce(q.price, 0) > 0) and coalesce(q.wallet_paid, 0) = 0
       and s.required_tag_id is null and not coalesce(s.needs_approval, false) and not coalesce(s.draft, false) and s.cancelled_at is null
       and s.status in ('open', 'full') and w.starts_at > now()
       and k.kind in ('jcc', 'snd96', 'workshop', 'event', 'yoga', 'swim', 'paint', 'wed')
       and jsonb_typeof(b.items -> 'give_kinds') = 'array' and (b.items -> 'give_kinds') ? k.kind
       and not exists (select 1 from queue_entries o where o.session_id = s.id and o.status = 'waitlist')
       and not exists (select 1 from queue_entries o where o.session_id = s.id and o.customer_id = q.customer_id and o.id <> q.id
                          and o.status in ('waiting', 'waitlist', 'active'))
      from queue_entries q join sessions s on s.id = q.session_id
      cross join lateral _session_window(s) w
      cross join lateral (select case when coalesce(s.event_kind, '') = 'community' then coalesce(nullif(s.ride_kind, ''), 'saturday')
                                      when s.ride_kind = 'snd96' then 'snd96' else 'jcc' end as kind) k
      join staff_options b on b.key = 'biz'
     where q.id = p_entry), false)
$f$;

-- p_op: 'see' says whether it can be passed on and to which number it waits; 'give' offers it; 'back' takes the offer back.
create or replace function public.customer_give_place(p_id text, p_token text, p_entry_id text, p_op text default 'see', p_phone text default null)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare q queue_entries%rowtype; s sessions%rowtype; g place_gives%rowtype; v_d text; v_to text; v_ends timestamptz; v_args text[]; t record;
begin
  if p_id is null or p_token is null or not coalesce(_cust_token_ok(p_id, p_token), false) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into q from queue_entries x where x.id = p_entry_id and x.customer_id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no'); end if;
  select * into g from place_gives x where x.entry_id = q.id and x.ended_at is null and x.ends_at > now();
  if p_op = 'back' then
    update place_gives x set ended_at = now(), how = 'back' where x.entry_id = q.id and x.ended_at is null;
    delete from push_outbox o where o.tag = 'give-' || g.id::text;
    return jsonb_build_object('ok', true);
  end if;
  if not _give_ok(q.id) then return jsonb_build_object('ok', false, 'error', 'no'); end if;
  if p_op is distinct from 'give' then
    return jsonb_build_object('ok', true, 'tail', g.tail, 'ends', g.ends_at);
  end if;
  v_d := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  if length(v_d) not between 9 and 15 then return jsonb_build_object('ok', false, 'error', 'phone'); end if;
  if (select count(*) from place_gives x where x.from_cust = p_id and x.made_at > now() - interval '1 day') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  -- one account by its number (a number two accounts share finds nobody), and never oneself; the answer is the same for all
  select case when count(*) = 1 then min(c.id) end into v_to from customers c
   where c.merged_into is null and c.archived_at is null and length(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g')) >= 9
     and right(regexp_replace(c.phone, '\D', '', 'g'), 9) = right(v_d, 9);
  if v_to = p_id then return jsonb_build_object('ok', false, 'error', 'phone'); end if;
  select * into s from sessions x where x.id = q.session_id;
  v_ends := least(now() + interval '24 hours', (select w.starts_at from _session_window(s) w));
  update place_gives x set ended_at = now(), how = 'back' where x.entry_id = q.id and x.ended_at is null;
  delete from place_gives x where x.made_at < now() - interval '30 days';
  insert into place_gives (entry_id, session_id, from_cust, to_cust, tail, ends_at) values (q.id, q.session_id, p_id, v_to, right(v_d, 4), v_ends) returning * into g;
  if v_to is not null then
    v_args := array[coalesce(nullif(btrim(s.title), ''), 'kind:' || coalesce(nullif(s.ride_kind, ''), 'jcc')),
                    extract(day from left(s.session_date, 10)::date)::int::text, 'kind:month' || extract(month from left(s.session_date, 10)::date)::int];
    select * into t from _updates_text('gaveplace', v_args, coalesce((select p.lang from push_prefs p where p.customer_id = v_to), 'en'));
    insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
    values (v_to, 'give-' || g.id::text, left(coalesce(t.title, 'A place is offered to you'), 120), left(coalesce(t.body, ''), 300), '/my-bookings', 'rides', 'gaveplace', v_args)
    on conflict (customer_id, tag) do nothing;
  end if;
  return jsonb_build_object('ok', true, 'tail', g.tail, 'ends', g.ends_at);
end $f$;

-- The places offered to this account: which session and bike type, nothing about who offers.
create or replace function public.customer_given_places(p_id text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
begin
  if p_id is null or p_token is null or not coalesce(_cust_token_ok(p_id, p_token), false) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', g.id, 'session', g.session_id, 'type', q.type_preference, 'ends', g.ends_at) order by g.ends_at)
      from place_gives g join queue_entries q on q.id = g.entry_id and q.session_id = g.session_id and q.customer_id = g.from_cust
     where g.to_cust = any(_accts_of(p_id)) and g.ended_at is null and g.ends_at > now() and _give_ok(g.entry_id)), '[]'::jsonb));
end $f$;

-- The receiver takes it, or says no (p_no). All in one transaction: a refusal of the new booking brings the first one back.
create or replace function public.customer_take_place(p_id text, p_token text, p_give uuid, p_waiver text default null, p_no boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions as $f$
declare g place_gives%rowtype; q queue_entries%rowtype; c customers%rowtype; v_token text; v_id text; r record; v_args text[]; t record; s sessions%rowtype;
begin
  if p_id is null or p_token is null or not coalesce(_cust_token_ok(p_id, p_token), false) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into g from place_gives x where x.id = p_give and x.to_cust = any(_accts_of(p_id)) and x.ended_at is null and x.ends_at > now();
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  -- the booking first, then the offer: the order customer_give_place takes them in
  select * into q from queue_entries x where x.id = g.entry_id and x.customer_id = g.from_cust and x.session_id = g.session_id for update;
  if q.id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  perform 1 from place_gives x where x.id = g.id and x.ended_at is null for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if p_no is true then
    update place_gives set ended_at = now(), how = 'no' where id = g.id;
    return jsonb_build_object('ok', true);
  end if;
  perform pg_advisory_xact_lock(hashtext('cap:' || g.session_id)); -- nobody books the place between the two halves
  if not _give_ok(g.entry_id) then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  select * into c from customers x where x.id = p_id;
  select x.session_token into v_token from customers x where x.id = g.from_cust;
  if not coalesce(customer_booking_update(g.from_cust, v_token, q.id, '{"status":"cancelled","cancel_reason":"cant_come"}'::jsonb), false) then
    raise exception 'GIVE_GONE' using errcode = 'P0001';
  end if;
  v_id := encode(gen_random_bytes(12), 'hex');
  select * into r from customer_create_booking(p_id, p_token, jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
    'id', v_id, 'session_id', g.session_id, 'name', c.name, 'height', c.height::text, 'type_preference', q.type_preference,
    'waiver_version', p_waiver, 'seat_only', true)))) limit 1;
  if r.id is null or r.status is distinct from 'waiting' then raise exception 'PLACE_GONE' using errcode = 'P0001'; end if;
  update place_gives set ended_at = now(), how = 'taken' where id = g.id;
  select * into s from sessions x where x.id = g.session_id;
  v_args := array[coalesce(nullif(btrim(s.title), ''), 'kind:' || coalesce(nullif(s.ride_kind, ''), 'jcc')),
                  extract(day from left(s.session_date, 10)::date)::int::text, 'kind:month' || extract(month from left(s.session_date, 10)::date)::int];
  select * into t from _updates_text('placetaken', v_args, coalesce((select p.lang from push_prefs p where p.customer_id = g.from_cust), 'en'));
  insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
  values (g.from_cust, 'gave-' || g.id::text, left(coalesce(t.title, 'Your place was accepted'), 120), left(coalesce(t.body, ''), 300), '/my-bookings', 'rides', 'placetaken', v_args)
  on conflict (customer_id, tag) do nothing;
  return jsonb_build_object('ok', true, 'id', v_id);
end $f$;

insert into public.push_words (key, lang, title, body) values
  ('gaveplace', 'en', 'A place is offered to you', '{0} · {1} {2}'), ('placetaken', 'en', 'Your place was accepted', '{0} · {1} {2}'),
  ('gaveplace', 'ar', 'عُرض عليك مكان', '{0} · {1} {2}'), ('placetaken', 'ar', 'تم قبول مكانك', '{0} · {1} {2}'),
  ('gaveplace', 'fr', 'Une place vous est proposée', '{0} · {1} {2}'), ('placetaken', 'fr', 'Votre place a été acceptée', '{0} · {1} {2}'),
  ('gaveplace', 'es', 'Te ofrecen una plaza', '{0} · {1} {2}'), ('placetaken', 'es', 'Tu plaza fue aceptada', '{0} · {1} {2}'),
  ('gaveplace', 'pt', 'Uma vaga foi oferecida a você', '{0} · {1} {2}'), ('placetaken', 'pt', 'A sua vaga foi aceita', '{0} · {1} {2}'),
  ('gaveplace', 'ur', 'آپ کو ایک جگہ پیش کی گئی ہے', '{0} · {1} {2}'), ('placetaken', 'ur', 'آپ کی جگہ قبول کر لی گئی', '{0} · {1} {2}'),
  ('gaveplace', 'hi', 'आपको एक जगह दी जा रही है', '{0} · {1} {2}'), ('placetaken', 'hi', 'आपकी जगह स्वीकार कर ली गई', '{0} · {1} {2}'),
  ('gaveplace', 'tl', 'May inaalok na puwesto sa iyo', '{0} · {2} {1}'), ('placetaken', 'tl', 'Tinanggap ang puwesto mo', '{0} · {2} {1}'),
  ('gaveplace', 'ne', 'तपाईंलाई एउटा ठाउँ दिइँदैछ', '{0} · {1} {2}'), ('placetaken', 'ne', 'तपाईंको ठाउँ स्वीकार गरियो', '{0} · {1} {2}'),
  ('gaveplace', 'bn', 'আপনাকে একটি জায়গা দেওয়া হচ্ছে', '{0} · {1} {2}'), ('placetaken', 'bn', 'আপনার জায়গা গ্রহণ করা হয়েছে', '{0} · {1} {2}'),
  ('gaveplace', 'ms', 'Satu tempat ditawarkan kepada anda', '{0} · {1} {2}'), ('placetaken', 'ms', 'Tempat anda telah diterima', '{0} · {1} {2}')
on conflict (key, lang) do nothing;

-- ── Rights ──────────────────────────────────────────────────────────────────────────────────────────
revoke all on function public.customer_waiver_link(text, text, text) from public, anon, authenticated;
revoke all on function public._waiver_link(text) from public, anon, authenticated;
revoke all on function public.waiver_open(text) from public, anon, authenticated;
revoke all on function public.waiver_accept(text, text) from public, anon, authenticated;
revoke all on function public.staff_waiver_accepts(text) from public, anon, authenticated;
revoke all on function public._give_ok(text) from public, anon, authenticated;
revoke all on function public.customer_give_place(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.customer_given_places(text, text) from public, anon, authenticated;
revoke all on function public.customer_take_place(text, text, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.customer_waiver_link(text, text, text) to anon, authenticated;
grant execute on function public.waiver_open(text) to anon, authenticated;
grant execute on function public.waiver_accept(text, text) to anon, authenticated;
grant execute on function public.staff_waiver_accepts(text) to authenticated;
grant execute on function public.customer_give_place(text, text, text, text, text) to anon, authenticated;
grant execute on function public.customer_given_places(text, text) to anon, authenticated;
grant execute on function public.customer_take_place(text, text, uuid, text, boolean) to anon, authenticated;

do $chk$
declare b record; f text; n int := 0;
begin
  for b in select * from _w26b_before loop
    n := n + 1;
    if not exists (select 1 from pg_proc p where p.oid = b.oid and p.proowner = b.proowner and p.prosecdef = b.prosecdef
                     and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg and coalesce(p.proacl::text, '') = b.acl) then
      raise exception '% changed its owner, its rights or its attributes', b.fn;
    end if;
  end loop;
  if n <> 2 then raise exception 'the functions to change: % found', n; end if;
  foreach f in array array['customer_waiver_link(text,text,text)', '_waiver_link(text)', 'waiver_open(text)', 'waiver_accept(text,text)', 'staff_waiver_accepts(text)',
                           '_give_ok(text)', 'customer_give_place(text,text,text,text,text)', 'customer_given_places(text,text)', 'customer_take_place(text,text,uuid,text,boolean)'] loop
    if not exists (select 1 from pg_proc p where p.oid = ('public.' || f)::regprocedure and p.prosecdef and array_to_string(p.proconfig, ' ') like 'search_path=public%') then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') is distinct from (f !~ '^(_|staff_)')
       or has_function_privilege('authenticated', 'public.' || f, 'execute') is distinct from (f !~ '^_') then
      raise exception '%: its rights are not as written here', f;
    end if;
  end loop;
  foreach f in array array['public.waiver_links', 'public.place_gives'] loop
    if has_table_privilege('anon', f, 'select,insert,update,delete') or has_table_privilege('authenticated', f, 'select,insert,update,delete')
       or not (select relrowsecurity from pg_class where oid = f::regclass) then raise exception '% is open', f; end if;
  end loop;
  if not ('staff_waiver_accepts' = any(_pii_min_rpcs())) then raise exception '_pii_min_rpcs does not hold its new line'; end if;
  if (select count(*) from push_words where key in ('gaveplace', 'placetaken') and lang in ('en','ar','fr','es','pt','ur','hi','tl','ne','bn','ms')) <> 22 then raise exception 'the two messages are not in eleven languages'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261228120000', 'web26_give_waiver')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

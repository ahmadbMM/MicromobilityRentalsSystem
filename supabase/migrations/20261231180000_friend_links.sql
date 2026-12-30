-- ============================================================================
-- 20261231180000_friend_links.sql   (both databases: staging, then production; before the app that sends friend_id)
-- Friends: two accounts connect by a link or a code, and either books the other onto a ride. The friend's place is the
-- friend's own booking (the user, 2026-12-31: "a new way for customers to add their friends to their accounts so when they
-- reserve they can add them and the friend's ride counts in the friend's account, do through a share link to connect or by
-- alphanumeric code").
--
-- What
--   friend_codes  one code an account, eight letters and digits without I, L, O, 0, 1. Made when Friends is opened; a new one ends the old.
--   friend_links  a connection, one row each way ({customer_id, friend_id}); id is the only name a page has for the friend, so no
--                 account id leaves the database. Twenty friends an account at most. Either side ends both rows.
--   queue_entries.booked_by  the account that made the booking, when it is not the booking's own. customer_id is the FRIEND: every
--                 count, badge, title, ticket, rating, pass and message that reads customer_id is the friend's with no change to it.
--   customer_create_booking takes friend_id (a friend_links.id of the booker's) on an entry. Name, mobile and email are then the
--                 friend's account's, whatever the page sent. The friend's own terms price it (VIP, default payment); the
--                 booker's personal code does not pay for it.
--   A party stays inside the ride's cap: the booker's own places and those they booked for friends count together. One place a
--                 friend a ride. A member may bring a friend who is not one where they could bring a companion. No friend on
--                 a ride that is approved, or whose place asks each rider's own details (the races, Friday, the farm, blood...).
--   The party shares one group_id, so the desk sees one group, as "Add group" makes it.
--
-- RPCs (id and token of a signed-in rider)
--   customer_friends(p_id, p_token)               {ok, code, friends:[{id,name,height,type}], rides:[{id,name,session,date,status,num,can}]}
--   customer_friend_code(p_id, p_token, p_new)    {ok, code}
--   customer_friend_peek(p_id, p_token, p_code)   {ok, first} | {ok:false, error: none|self|already|full|busy|denied}
--   customer_friend_connect(p_id, p_token, p_code) the same answers; tells the code's owner in Updates
--   customer_friend_remove(p_id, p_token, p_link) {ok}
--   customer_friend_cancel(p_id, p_token, p_entry) the booker takes back a place not paid and without add-ons: {ok} | {ok:false, error: gone|late|theirs}
-- customer_create_booking refuses with FRIEND_GONE (not connected any more) and FRIEND_ON_RIDE (the friend has a place).
--
-- Live functions changed where they stand (text put in, attributes and grants kept): customer_create_booking, my_bookings,
-- customer_booking_change, _community_booking_gate, _members_first_guard, _merge_more_spec, customer_my_export.
-- Rollback: supabase/rollbacks/20261231180000_friend_links.sql. Runs twice without harm. Check: supabase/checks/friend-links.sql
-- ============================================================================
begin;
set local lock_timeout = '5s';

create table if not exists public.friend_codes (
  customer_id text primary key references public.customers (id) on update cascade on delete cascade,
  code        text not null unique check (code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$'),
  made_at     timestamptz not null default now()
);
create table if not exists public.friend_links (
  id          uuid not null default gen_random_uuid() unique,
  customer_id text not null references public.customers (id) on update cascade on delete cascade,
  friend_id   text not null references public.customers (id) on update cascade on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (customer_id, friend_id),
  check (customer_id <> friend_id)
);
create index if not exists friend_links_friend_idx on public.friend_links (friend_id);
comment on table public.friend_codes is 'The code another rider enters to connect as a friend. Read and written by the customer_friend* functions only (20261231180000).';
comment on table public.friend_links is 'Friends who may book each other: one row each way. Read and written by the customer_friend* functions only (20261231180000).';
alter table public.friend_codes enable row level security;
alter table public.friend_links enable row level security;
revoke all on public.friend_codes, public.friend_links from public, anon, authenticated;
grant select, insert, update, delete on public.friend_codes, public.friend_links to service_role;

alter table public.queue_entries add column if not exists booked_by text;
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'queue_entries_booked_by_fkey') then
    alter table public.queue_entries add constraint queue_entries_booked_by_fkey
      foreign key (booked_by) references public.customers (id) on update cascade on delete set null not valid;
  end if;
end $c$;
create index if not exists queue_entries_booked_by_idx on public.queue_entries (booked_by) where booked_by is not null;
comment on column public.queue_entries.booked_by is 'The account that booked this place for a friend; customer_id is the friend. Null: the account''s own booking. Set by customer_create_booking only.';

-- ── the code ────────────────────────────────────────────────────────────────────────────────
create or replace function public._friend_code_make(p_id text, p_new boolean)
returns text language plpgsql volatile security definer set search_path = public, extensions as $f$
declare a constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; b bytea; c text; i int;
begin
  if not coalesce(p_new, false) then
    select x.code into c from friend_codes x where x.customer_id = p_id;
    if c is not null then return c; end if;
  end if;
  for n in 1 .. 20 loop
    b := gen_random_bytes(8); c := '';
    for i in 0 .. 7 loop c := c || substr(a, 1 + get_byte(b, i) % length(a), 1); end loop;
    begin
      insert into friend_codes (customer_id, code) values (p_id, c)
      on conflict (customer_id) do update set code = case when p_new then excluded.code else friend_codes.code end,
                                              made_at = case when p_new then now() else friend_codes.made_at end
      returning code into c;
      return c;
    exception when unique_violation then null; -- another account's code: draw again
    end;
  end loop;
  raise exception 'no free friend code' using errcode = 'P0001';
end $f$;

-- The account a typed code opens to this one, or why not.
create or replace function public._friend_code_look(p_id text, p_code text, out friend text, out error text)
language plpgsql volatile security definer set search_path = public as $f$
declare v text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  select c.id into friend from friend_codes x join customers c on c.id = x.customer_id
   where x.code = v and c.archived_at is null and c.merged_into is null;
  if friend is null then
    -- only a code that is none counts, as ticket_open does: a venue's wifi is one address for everybody on it
    error := case when _ip_gate('frcode', 30, interval '10 minutes') then 'none' else 'busy' end;
  elsif friend = p_id then error := 'self';
  elsif exists (select 1 from friend_links l where l.customer_id = p_id and l.friend_id = friend) then error := 'already';
  elsif (select count(*) from friend_links l where l.customer_id = p_id) >= 20
     or (select count(*) from friend_links l where l.customer_id = friend) >= 20 then error := 'full';
  end if;
end $f$;

create or replace function public._friend_first(p_name text)
returns text language sql immutable security definer set search_path = public as $f$
  select split_part(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), ' ', 1)
$f$;

-- One line in a rider's Updates (and a push when theirs are on). Never stops what it tells about.
create or replace function public._friend_say(p_to text, p_tag text, p_key text, p_args text[], p_url text)
returns void language plpgsql security definer set search_path = public as $f$
begin
  insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
  select p_to, left(p_tag, 64), left(t.title, 120), left(t.body, 300), p_url, 'rides', p_key, p_args
    from _push_text(p_to, p_key, array(select case when x like 'kind:%' then _push_sess_name(p_to, null, substr(x, 6)) else x end
                                         from unnest(p_args) with ordinality u(x, o) order by u.o)) t
  on conflict (customer_id, tag) do update
     set title = excluded.title, body = excluded.body, lang = excluded.lang, key = excluded.key, args = excluded.args,
         sent_at = excluded.sent_at, result = excluded.result, created_at = now(), read_at = null;
exception when others then null;
end $f$;

create or replace function public.customer_friend_code(p_id text, p_token text, p_new boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $f$
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'code', _friend_code_make(p_id, p_new));
end $f$;

create or replace function public.customer_friend_peek(p_id text, p_token text, p_code text)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare r record;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into r from _friend_code_look(p_id, p_code);
  if r.error is not null then return jsonb_build_object('ok', false, 'error', r.error); end if;
  return jsonb_build_object('ok', true, 'first', (select _friend_first(c.name) from customers c where c.id = r.friend));
end $f$;

create or replace function public.customer_friend_connect(p_id text, p_token text, p_code text)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare r record; x text;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into r from _friend_code_look(p_id, p_code);
  if r.error is null then
    -- the pair takes turns, lower id first, and is looked at again under the lock
    foreach x in array (select array_agg(u order by u) from unnest(array[p_id, r.friend]) u) loop
      perform pg_advisory_xact_lock(hashtext('friends:' || x));
    end loop;
    select * into r from _friend_code_look(p_id, p_code);
  end if;
  if r.error is not null then return jsonb_build_object('ok', false, 'error', r.error); end if;
  insert into friend_links (customer_id, friend_id) values (p_id, r.friend), (r.friend, p_id) on conflict do nothing;
  perform _friend_say(r.friend, 'frlink-' || md5(p_id), 'frlink', array[(select _friend_first(c.name) from customers c where c.id = p_id)], '/account/friends');
  return jsonb_build_object('ok', true, 'first', (select _friend_first(c.name) from customers c where c.id = r.friend));
end $f$;

create or replace function public.customer_friend_remove(p_id text, p_token text, p_link uuid)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare v text;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select l.friend_id into v from friend_links l where l.id = p_link and l.customer_id = p_id;
  if v is not null then
    delete from friend_links l where (l.customer_id = p_id and l.friend_id = v) or (l.customer_id = v and l.friend_id = p_id);
  end if;
  return jsonb_build_object('ok', true);
end $f$;

-- May the booker still take this place back: nothing paid, no add-ons or locker on it, the ride not over.
create or replace function public._friend_can_cancel(q public.queue_entries)
returns boolean language plpgsql stable security definer set search_path = public as $f$
declare s sessions%rowtype; v_end timestamptz;
begin
  if q.status not in ('waiting', 'waitlist') or coalesce(q.wallet_paid, 0) > 0 or (coalesce(q.paid, false) and coalesce(q.price, 0) > 0)
     or _addon_map(q.addons) <> '{}'::jsonb
     or exists (select 1 from locker_rentals r where r.booking_id = q.id and r.status not in ('cancelled', 'returned')) then return false; end if;
  select * into s from sessions x where x.id = q.session_id;
  if not found or left(s.session_date, 10) < to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD') then return false; end if;
  begin v_end := (select w.ends_at from _session_window(s) w); exception when others then v_end := null; end;
  return v_end is null or v_end > now();
end $f$;

create or replace function public.customer_friends(p_id text, p_token text)
returns jsonb language plpgsql security definer set search_path = public as $f$
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'code', _friend_code_make(p_id, false),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', btrim(regexp_replace(c.name, '\s+', ' ', 'g')),
                                                             'height', c.height, 'type', c.type_preference) order by l.created_at, l.id)
                           from friend_links l join customers c on c.id = l.friend_id
                          where l.customer_id = p_id and c.archived_at is null and c.merged_into is null and btrim(coalesce(c.name, '')) <> ''), '[]'::jsonb),
    'rides', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name, 'session', q.session_id, 'date', q.session_date,
                                                           'status', q.status, 'num', case when q.status <> 'waitlist' then q.queue_num end,
                                                           'can', _friend_can_cancel(q)) order by q.session_date, q.queue_num)
                         from queue_entries q
                        where q.booked_by = p_id and q.status in ('waiting', 'waitlist', 'active')
                          and left(q.session_date, 10) >= to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD')
                          and exists (select 1 from friend_links l where l.customer_id = p_id and l.friend_id = q.customer_id)), '[]'::jsonb));
end $f$;

create or replace function public.customer_friend_cancel(p_id text, p_token text, p_entry text)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare q queue_entries%rowtype; v_offer boolean; s record;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into q from queue_entries x where x.id = p_entry and x.booked_by = p_id
     and exists (select 1 from friend_links l where l.customer_id = p_id and l.friend_id = x.customer_id) for update;
  if not found or q.status not in ('waiting', 'waitlist') then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if not _friend_can_cancel(q) then return jsonb_build_object('ok', false, 'error', 'theirs'); end if;
  v_offer := exists (select 1 from waitlist_offers o where o.booking_id = q.id and o.status = 'open');
  update queue_entries x set status = 'cancelled', cancelled_by = 'customer', assigned_bike_id = null, cancel_reason = null, cancel_note = null where x.id = q.id;
  if q.status = 'waiting' then perform _promote_next_waitlist(q.session_id); end if;
  if v_offer then
    update waitlist_offers set status = 'closed' where booking_id = q.id and status = 'open';
    perform _wl_offer_fill(q.session_id);
  end if;
  select x.title, x.ride_kind, x.event_kind into s from sessions x where x.id = q.session_id;
  perform _friend_say(q.customer_id, 'frbk-' || q.session_id, 'frbkoff',
                      array[coalesce(nullif(btrim(s.title), ''), 'kind:' || _session_kind(q.session_id)), (select _friend_first(c.name) from customers c where c.id = p_id)], '/my-bookings');
  return jsonb_build_object('ok', true);
end $f$;

-- ── booking a friend: what customer_create_booking is given, made safe ───────────────────────
-- Each entry with a friend_id becomes the friend's: _cust (their account, never the caller's to say), name, mobile and email.
create or replace function public._friend_entries(p_id text, p_entries jsonb)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare it jsonb; o jsonb := '[]'::jsonb; f_id text; f_name text; f_phone text; f_email text; s sessions%rowtype; v_sid text := p_entries->0->>'session_id';
  v_ids text[] := '{}'; v_cap int; v_jcc boolean; v_n int; v_gid text; x text;
begin
  for it in select * from jsonb_array_elements(p_entries) loop
    if jsonb_typeof(it) <> 'object' then o := o || jsonb_build_array(it); continue; end if;
    it := it - '_cust';
    if nullif(it->>'friend_id', '') is not null then
      f_id := null;
      if (it->>'friend_id') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
        select c.id, c.name, c.phone, c.email into f_id, f_name, f_phone, f_email from friend_links l join customers c on c.id = l.friend_id
         where l.id = (it->>'friend_id')::uuid and l.customer_id = p_id and c.archived_at is null and c.merged_into is null;
      end if;
      if f_id is null then raise exception 'FRIEND_GONE' using errcode = 'P0001'; end if;
      if f_id = any(v_ids) then raise exception 'FRIEND_ON_RIDE' using errcode = 'P0001'; end if;
      v_ids := v_ids || f_id;
      it := (it - 'friend_id') || jsonb_build_object('_cust', f_id, 'name', f_name, 'phone', coalesce(f_phone, ''), 'email', coalesce(f_email, ''));
    end if;
    o := o || jsonb_build_array(it);
  end loop;
  if cardinality(v_ids) = 0 and not exists (select 1 from queue_entries q where q.booked_by = p_id and q.session_id = v_sid
                                               and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')) then return o; end if;

  select * into s from sessions z where z.id = v_sid;
  if not found then return o; end if;   -- the caller says the session is closed
  if cardinality(v_ids) > 0 and (coalesce(s.needs_approval, false)
       or _session_kind(v_sid) not in ('jcc', 'snd96', 'petromin', 'event', 'wed', 'swim', 'workshop', 'saturday')) then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'friend_id';
  end if;
  -- the accounts of this party take turns with any other booking of theirs (the key _group_ride_cap holds), in one order
  foreach x in array (select array_agg(u order by u) from unnest(v_ids || p_id) u) loop
    perform pg_advisory_xact_lock(hashtext('ridecap:' || v_sid || ':' || x));
  end loop;
  if exists (select 1 from queue_entries q where q.session_id = v_sid and q.customer_id = any(v_ids)
                and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')) then
    raise exception 'FRIEND_ON_RIDE' using errcode = 'P0001';
  end if;
  -- the ride's cap a booker, as _group_ride_cap has it, over the booker's own places and their friends' together
  v_jcc := not (coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, '') <> 'snd96');
  v_cap := case when v_jcc then _biz_int('jcc_account_cap', 3)
                when coalesce(s.needs_approval, false) then null
                when coalesce(s.ride_kind, '') = 'farm' then 4
                when coalesce(s.ride_kind, '') = 'event' then _biz_int('event_seat_max', 5)
                else _biz_int('group_ride_max', 2) end;
  select count(*) into v_n from queue_entries q
   where q.session_id = v_sid and (q.customer_id = p_id or q.booked_by = p_id)
     and case when v_jcc then coalesce(q.status, '') in ('waiting', 'active', 'waitlist')
              else coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow') end;
  if v_cap is not null and v_n + jsonb_array_length(o) > v_cap then
    raise exception 'Up to % riders per booking on this ride.', v_cap using detail = 'GROUP_CAP';
  end if;
  if cardinality(v_ids) = 0 then return o; end if;
  -- one party at the desk
  select q.group_id into v_gid from queue_entries q
   where q.session_id = v_sid and (q.customer_id = p_id or q.booked_by = p_id) and q.group_id is not null
     and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow') order by q.queue_num limit 1;
  v_gid := coalesce(v_gid, 'fr' || replace(gen_random_uuid()::text, '-', ''));
  update queue_entries q set group_id = v_gid
   where q.session_id = v_sid and q.customer_id = p_id and q.group_id is null and coalesce(q.status, '') in ('waiting', 'waitlist', 'active');
  return (select jsonb_agg(e || jsonb_build_object('group_id', v_gid) order by n) from jsonb_array_elements(o) with ordinality z(e, n));
end $f$;

-- The friends a booking just gave a place hear of it.
create or replace function public._friend_booked_say(p_id text, p_ids text[])
returns void language plpgsql security definer set search_path = public as $f$
declare q record; v_by text;
begin
  for q in select e.customer_id, e.session_id, s.title from queue_entries e join sessions s on s.id = e.session_id
            where e.id = any(p_ids) and e.booked_by = p_id loop
    v_by := coalesce(v_by, (select _friend_first(c.name) from customers c where c.id = p_id));
    perform _friend_say(q.customer_id, 'frbk-' || q.session_id, 'frbk',
                        array[coalesce(nullif(btrim(q.title), ''), 'kind:' || _session_kind(q.session_id)), v_by], '/my-bookings');
  end loop;
end $f$;

-- An account anonymised loses its code and its friends (a deleted one by the cascade).
create or replace function public._friends_gone()
returns trigger language plpgsql security definer set search_path = public as $f$
begin
  delete from friend_links l where l.customer_id = new.id or l.friend_id = new.id;
  delete from friend_codes x where x.customer_id = new.id;
  return null;
end $f$;
drop trigger if exists customers_friends_gone on public.customers;
create trigger customers_friends_gone after update of name on public.customers for each row
  when (new.name = 'Former Rider' and new.email is null and new.phone is null and old.name is distinct from new.name)
  execute function public._friends_gone();

revoke all on function public._friend_code_make(text, boolean), public._friend_code_look(text, text), public._friend_first(text),
  public._friend_say(text, text, text, text[], text), public._friend_can_cancel(public.queue_entries), public._friend_entries(text, jsonb),
  public._friend_booked_say(text, text[]), public._friends_gone() from public, anon, authenticated;
revoke all on function public.customer_friends(text, text), public.customer_friend_code(text, text, boolean), public.customer_friend_peek(text, text, text),
  public.customer_friend_connect(text, text, text), public.customer_friend_remove(text, text, uuid), public.customer_friend_cancel(text, text, text) from public;
grant execute on function public.customer_friends(text, text), public.customer_friend_code(text, text, boolean), public.customer_friend_peek(text, text, text),
  public.customer_friend_connect(text, text, text), public.customer_friend_remove(text, text, uuid), public.customer_friend_cancel(text, text, text) to anon, authenticated;

-- ── the live functions, changed where they stand ─────────────────────────────────────────────
do $patch$
declare p record; d text; n int; v_cfg text; v_sec boolean;
begin
  for p in select * from (values
    (1, 'public.customer_create_booking(text,text,jsonb)', $a$  _sid := p_entries->0->>'session_id';$a$,
        $b$  p_entries := _friend_entries(p_id, p_entries);   -- a friend's place is the friend's own (20261231180000)
  _sid := p_entries->0->>'session_id';$b$),
    (2, 'public.customer_create_booking(text,text,jsonb)', $a$    if lower(_nm) <> lower($a$, $b$    if it->>'_cust' is null and lower(_nm) <> lower($b$),
    (3, 'public.customer_create_booking(text,text,jsonb)', $a$    if _i = 0 and _house is not null$a$, $b$    if _i = 0 and it->>'_cust' is null and _house is not null$b$),
    (4, 'public.customer_create_booking(text,text,jsonb)', $a$then _ph := coalesce(cust.phone, ''); end if;$a$,
        $b$then _ph := case when it->>'_cust' is null then coalesce(cust.phone, '') else '' end; end if;$b$),
    (5, 'public.customer_create_booking(text,text,jsonb)', $a$      _em := coalesce(cust.email, '');$a$,
        $b$      _em := case when it->>'_cust' is null then coalesce(cust.email, '') else '' end;$b$),
    (6, 'public.customer_create_booking(text,text,jsonb)', $a$      customer_id, walk_in, group_id,$a$, $b$      customer_id, booked_by, walk_in, group_id,$b$),
    (7, 'public.customer_create_booking(text,text,jsonb)', $a$      _rc,
      p_id,
      false,$a$, $b$      _rc,
      coalesce(it->>'_cust', p_id),
      case when it->>'_cust' is not null then p_id end,
      false,$b$),
    (8, 'public.customer_create_booking(text,text,jsonb)', $a$  perform set_config('mm.promo_code', '', true);$a$,
        $b$  perform _friend_booked_say(p_id, _ids);
  perform set_config('mm.promo_code', '', true);$b$),
    (9, 'public.my_bookings(text,text)', $a$    r.desk_note := null;$a$, $b$    r.desk_note := null;
    r.booked_by := null;   /* another account's id (20261231180000) */$b$),
    (10, 'public.customer_booking_change(text,text,jsonb)', $a$      left join queue_entries q on q.id = z.id and q.customer_id = p_id;$a$,
        $b$      left join queue_entries q on q.id = z.id and (q.customer_id = p_id or q.booked_by = p_id);$b$),
    (11, 'public._community_booking_gate()', $a$     and coalesce(s.ride_kind, '') not in ('t100r', 'fri', 'tyouth')$a$,
        $b$     -- a friend a member brings, as they may bring a companion (20261231180000)
     and not (tg_op = 'INSERT' and new.booked_by is not null
              and (_member_active(new.booked_by) or (coalesce(s.ride_kind, '') = 'petromin' and _petromin_holder(new.booked_by))))
     and coalesce(s.ride_kind, '') not in ('t100r', 'fri', 'tyouth')$b$),
    (12, 'public._members_first_guard()', $a$  if new.customer_id is not null and _member_active(new.customer_id) then return new; end if;$a$,
        $b$  if new.customer_id is not null and _member_active(new.customer_id) then return new; end if;
  if tg_op = 'INSERT' and new.booked_by is not null and _member_active(new.booked_by) then return new; end if;   -- a friend a member brings (20261231180000)$b$),
    (13, 'public._merge_more_spec()', $a$
  ) v(ord, t, c, keys, uniq, cond)$a$, $b$,
    (66, 'friend_codes',     'customer_id', '{}'::text[],                      '{}'::text[],                      null),
    (67, 'friend_links',     'customer_id', '{friend_id}'::text[],             '{friend_id}'::text[],             'r.friend_id <> $1'),
    (68, 'friend_links',     'friend_id',   '{customer_id}'::text[],           '{customer_id}'::text[],           'r.customer_id <> $1'),
    (69, 'queue_entries',    'booked_by',   '{id}'::text[],                    null,                              'r.customer_id <> $1')
  ) v(ord, t, c, keys, uniq, cond)$b$),
    (14, 'public.customer_my_export(text,text,boolean)',
        $a$('saved_riders', 'customer_riders', 'customer_id', array['name', 'height_cm', 'bike_type', 'created_at', 'removed_at']),$a$,
        $b$('saved_riders', 'customer_riders', 'customer_id', array['name', 'height_cm', 'bike_type', 'created_at', 'removed_at']),
    ('friend_code', 'friend_codes', 'customer_id', array['code', 'made_at']),
    ('friends', 'friend_links', 'customer_id', array['created_at']),$b$)
  ) v(o, fn, a, b) order by o loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.b in d) > 0 then raise notice '% (%): already changed', p.fn, p.o; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception '% (%): the text to change was found % times, not once', p.fn, p.o, n; end if;
    select coalesce(x.proconfig, '{}')::text, x.prosecdef into v_cfg, v_sec from pg_proc x where x.oid = p.fn::regprocedure;
    execute replace(d, p.a, p.b);
    if not exists (select 1 from pg_proc x where x.oid = p.fn::regprocedure and coalesce(x.proconfig, '{}')::text = v_cfg and x.prosecdef = v_sec) then
      raise exception '% changed its attributes', p.fn;
    end if;
  end loop;
end $patch$;

-- ── the words of the three Updates lines ({0} the ride or the friend, {1} the friend) ─────────
insert into public.push_words (key, lang, title, body) values
  ('frbk', 'en', '{1} booked you a ride', '{0}: see your ticket in My Bookings'),
  ('frbk', 'ar', 'حجز لك {1} مكاناً', '{0}: تذكرتك في حجوزاتي'),
  ('frbk', 'fr', '{1} vous a réservé une sortie', '{0} : votre billet est dans Mes réservations'),
  ('frbk', 'es', '{1} te ha reservado una salida', '{0}: tu entrada está en Mis reservas'),
  ('frbk', 'pt', '{1} reservou-lhe um passeio', '{0}: o seu bilhete está em As minhas reservas'),
  ('frbk', 'ur', '{1} نے آپ کے لیے رائیڈ بک کی', '{0}: آپ کا ٹکٹ میری بکنگز میں ہے'),
  ('frbk', 'hi', '{1} ने आपके लिए राइड बुक की', '{0}: आपका टिकट मेरी बुकिंग में है'),
  ('frbk', 'tl', 'Nag-book si {1} ng ride para sa iyo', '{0}: nasa Mga booking ko ang ticket mo'),
  ('frbk', 'ne', '{1} ले तपाईंका लागि राइड बुक गर्नुभयो', '{0}: तपाईंको टिकट मेरा बुकिङमा छ'),
  ('frbk', 'bn', '{1} আপনার জন্য রাইড বুক করেছেন', '{0}: আপনার টিকিট আমার বুকিং-এ আছে'),
  ('frbk', 'ms', '{1} menempah kayuhan untuk anda', '{0}: tiket anda ada di Tempahan saya'),
  ('frbk', 'de', '{1} hat eine Fahrt für dich gebucht', '{0}: Dein Ticket ist unter Meine Buchungen'),
  ('frbk', 'id', '{1} memesankan Anda sesi bersepeda', '{0}: tiket Anda ada di Pesanan saya'),
  ('frbk', 'ja', '{1}さんがあなたのライドを予約しました', '{0}：チケットは「予約」にあります'),
  ('frbk', 'ru', '{1}: для вас забронирована поездка', '{0}: ваш билет в разделе «Мои бронирования»'),
  ('frbk', 'zh', '{1} 为您预订了骑行', '{0}：请在“我的预订”中查看票券'),
  ('frbkoff', 'en', '{1} cancelled the place booked for you', '{0}'),
  ('frbkoff', 'ar', 'أُلغي المكان الذي حجزه لك {1}', '{0}'),
  ('frbkoff', 'fr', '{1} a annulé la place réservée pour vous', '{0}'),
  ('frbkoff', 'es', '{1} ha cancelado la plaza que te reservó', '{0}'),
  ('frbkoff', 'pt', '{1} cancelou a vaga reservada para si', '{0}'),
  ('frbkoff', 'ur', '{1} نے آپ کے لیے بک کی گئی جگہ منسوخ کر دی', '{0}'),
  ('frbkoff', 'hi', '{1} ने आपके लिए बुक की गई जगह रद्द कर दी', '{0}'),
  ('frbkoff', 'tl', 'Kinansela ni {1} ang puwestong na-book para sa iyo', '{0}'),
  ('frbkoff', 'ne', '{1} ले तपाईंका लागि बुक गरेको ठाउँ रद्द गर्नुभयो', '{0}'),
  ('frbkoff', 'bn', '{1} আপনার জন্য বুক করা জায়গা বাতিল করেছেন', '{0}'),
  ('frbkoff', 'ms', '{1} membatalkan tempat yang ditempah untuk anda', '{0}'),
  ('frbkoff', 'de', '{1} hat den für dich gebuchten Platz storniert', '{0}'),
  ('frbkoff', 'id', '{1} membatalkan tempat yang dipesan untuk Anda', '{0}'),
  ('frbkoff', 'ja', '{1}さんがあなたの予約をキャンセルしました', '{0}'),
  ('frbkoff', 'ru', '{1}: место, забронированное для вас, отменено', '{0}'),
  ('frbkoff', 'zh', '{1} 取消了为您预订的名额', '{0}'),
  ('frlink', 'en', 'You and {0} are connected', 'You can book rides for each other'),
  ('frlink', 'ar', 'تم الربط بينك وبين {0}', 'يمكن لكل منكما الحجز للآخر'),
  ('frlink', 'fr', '{0} et vous êtes connectés', 'Vous pouvez réserver l’un pour l’autre'),
  ('frlink', 'es', '{0} y tú estáis conectados', 'Podéis reservar salidas el uno para el otro'),
  ('frlink', 'pt', 'Está ligado a {0}', 'Podem reservar passeios um para o outro'),
  ('frlink', 'ur', 'آپ اور {0} جڑ گئے', 'آپ ایک دوسرے کے لیے رائیڈ بک کر سکتے ہیں'),
  ('frlink', 'hi', 'आप और {0} जुड़ गए', 'आप एक-दूसरे के लिए राइड बुक कर सकते हैं'),
  ('frlink', 'tl', 'Konektado na kayo ni {0}', 'Puwede kayong mag-book para sa isa’t isa'),
  ('frlink', 'ne', 'तपाईं र {0} जोडिनुभयो', 'तपाईंहरू एकअर्काका लागि राइड बुक गर्न सक्नुहुन्छ'),
  ('frlink', 'bn', 'আপনি ও {0} সংযুক্ত হয়েছেন', 'আপনারা একে অপরের জন্য রাইড বুক করতে পারেন'),
  ('frlink', 'ms', 'Anda dan {0} telah dihubungkan', 'Anda boleh menempah kayuhan untuk satu sama lain'),
  ('frlink', 'de', 'Du und {0} seid verbunden', 'Ihr könnt füreinander Fahrten buchen'),
  ('frlink', 'id', 'Anda dan {0} sudah terhubung', 'Anda bisa memesan sesi untuk satu sama lain'),
  ('frlink', 'ja', '{0}さんとつながりました', 'お互いのライドを予約できます'),
  ('frlink', 'ru', 'Вы и {0} теперь связаны', 'Вы можете бронировать поездки друг для друга'),
  ('frlink', 'zh', '您与 {0} 已关联', '你们可以互相预订骑行')
on conflict (key, lang) do update set title = excluded.title, body = excluded.body;

-- ── checks ────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['_friend_code_make(text,boolean)', '_friend_code_look(text,text)', '_friend_first(text)', '_friend_say(text,text,text,text[],text)',
      '_friend_can_cancel(public.queue_entries)', '_friend_entries(text,jsonb)', '_friend_booked_say(text,text[])', '_friends_gone()'] loop
    if has_function_privilege('anon', ('public.' || f)::regprocedure, 'execute') then raise exception '% is open to anon', f; end if;
  end loop;
  foreach f in array array['customer_friends(text,text)', 'customer_friend_code(text,text,boolean)', 'customer_friend_peek(text,text,text)',
      'customer_friend_connect(text,text,text)', 'customer_friend_remove(text,text,uuid)', 'customer_friend_cancel(text,text,text)'] loop
    if not has_function_privilege('anon', ('public.' || f)::regprocedure, 'execute')
       or not (select p.prosecdef from pg_proc p where p.oid = ('public.' || f)::regprocedure) then raise exception '% is not open, or lost SECURITY DEFINER', f; end if;
  end loop;
  if has_table_privilege('anon', 'public.friend_links', 'select') or has_table_privilege('authenticated', 'public.friend_codes', 'select') then
    raise exception 'the friends tables are open';
  end if;
  if (select count(*) from push_words where key in ('frbk', 'frbkoff', 'frlink')) <> 48 then raise exception 'push_words: 48 rows expected'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261231180000', 'friend_links') on conflict (version) do nothing;
commit;
notify pgrst, 'reload schema';

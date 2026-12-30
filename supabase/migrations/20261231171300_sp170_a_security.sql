-- Sign-in devices, limits on opening riders' accounts, the password asked again, first names only from Team,
-- staff photos behind short links, and the record of the personal data that is kept (round sp170, 31 December 2026).
--
-- 1. signin_devices: one row per device an account signed in on, for staff and for customers. Kept: a one-way code of a
--    random number the browser made (it differs per account), the kind of device and browser, first seen, last used. Not
--    kept: the network address, the place, the browser's full description. Nobody reads the table itself.
--      staff_device_seen      a staff page says it is open; the answer says whether an admin signed it out
--      staff_devices          a person's own list; an admin reads anybody's
--      staff_device_end       signs one device out, or all the others
--      staff_security_news    the bell's lines: new devices (own; every one for admins), and for admins 2 below
--      customer_device_seen, customer_signin_news   the rider's side: only the notice of a new sign-in, never the list
--      staff_customer_devices, staff_customer_sign_out   the rider's devices, admins only
--    A signed-out staff session is refused from its next request (_pgrst_pre_request reads staff_ended_sessions).
-- 2. Settings > Business: see_max_h (riders opened in one hour), exp_from / exp_to (when a list may be exported). Empty: no line.
-- 3. reauth_on (off): exporting riders, admin rights, archiving or merging accounts and the approvers ask for the password
--    when it was not typed on this sign-in in the last 15 minutes (staff_reauth, _reauth_need).
-- 4. staff_set_pii_min: the first-names-only switch, admins only, never for an admin.
-- 5. The private bucket staffphotos: pictures staff take at the desk open through links of a few minutes.
--    staff_photos_open / staff_photo_private move an older picture there.
-- 6. staff_data_register: what the last clean-up removed, and how many staff pictures still open by their old link.
--
-- Roll back: put back the bodies of the functions patched below (each insertion is marked sp170), set reauth_on to false.
-- The new tables, the bucket and the new functions harm nothing if they stay.
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main

begin;
set local lock_timeout = '5s';

-- ── Tables ──────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.signin_devices (
  id bigint generated always as identity primary key,
  staff_user uuid references public.staff (user_id) on delete cascade,
  customer_id text references public.customers (id) on delete cascade,
  device_h text not null check (device_h ~ '^[0-9a-f]{64}$'),
  os text not null default 'other' check (os in ('iphone', 'ipad', 'android', 'windows', 'mac', 'linux', 'other')),
  br text not null default '' check (br in ('', 'safari', 'chrome', 'edge', 'firefox', 'samsung', 'opera')),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  session_id uuid,                       -- staff: the sign-in it holds
  token_h text,                          -- customers: a code of the token it held when last seen
  is_new boolean not null default false, -- signed in here after the account was already known on another device
  told_at timestamptz,
  not_me_at timestamptz,
  constraint signin_devices_one_owner check ((staff_user is null) <> (customer_id is null))
);
create unique index if not exists signin_devices_staff_uq on public.signin_devices (staff_user, device_h) where staff_user is not null;
create unique index if not exists signin_devices_cust_uq on public.signin_devices (customer_id, device_h) where customer_id is not null;
create index if not exists signin_devices_session_idx on public.signin_devices (session_id) where session_id is not null;
create index if not exists signin_devices_new_idx on public.signin_devices (first_seen) where is_new;
alter table public.signin_devices enable row level security;
revoke all on public.signin_devices from public, anon, authenticated;

create table if not exists public.staff_ended_sessions (
  session_id text primary key,
  user_id uuid not null,
  ended_at timestamptz not null default now(),
  ended_by uuid
);
alter table public.staff_ended_sessions enable row level security;
revoke all on public.staff_ended_sessions from public, anon, authenticated;

create table if not exists public.staff_reauths (
  session_id text primary key,
  user_id uuid not null,
  at timestamptz not null default now()
);
alter table public.staff_reauths enable row level security;
revoke all on public.staff_reauths from public, anon, authenticated;

-- ── What a browser says it is, as two short words ───────────────────────────────────────────────
create or replace function public._ua_os(p_ua text, p_ipad boolean default false)
returns text language sql immutable set search_path = public as $$
  select case when coalesce(p_ua, '') = '' then 'other'
              when p_ua ~ 'iPad' then 'ipad'
              when p_ua ~ '(iPhone|iPod)' then 'iphone'
              when p_ua ~ 'Android' then 'android'
              when p_ua ~ 'Windows' then 'windows'
              when p_ua ~ 'Macintosh' then case when coalesce(p_ipad, false) then 'ipad' else 'mac' end
              when p_ua ~ '(Linux|CrOS)' then 'linux'
              else 'other' end $$;
create or replace function public._ua_br(p_ua text)
returns text language sql immutable set search_path = public as $$
  select case when p_ua ~ '(Edg|EdgA|EdgiOS)/' then 'edge'
              when p_ua ~ 'SamsungBrowser/' then 'samsung'
              when p_ua ~ '(OPR|OPiOS|OPT)/' then 'opera'
              when p_ua ~ '(Firefox|FxiOS)/' then 'firefox'
              when p_ua ~ '(Chrome|CriOS)/' then 'chrome'
              when p_ua ~ 'Safari/' then 'safari'
              else '' end $$;
create or replace function public._req_ua()
returns text language plpgsql stable set search_path = public as $$
begin
  return left(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'user-agent', ''), 600);
exception when others then return '';
end $$;
create or replace function public._jwt_sid()
returns text language sql stable set search_path = public as $$ select nullif(auth.jwt() ->> 'session_id', '') $$;

revoke all on function public._ua_os(text, boolean) from public, anon, authenticated;
revoke all on function public._ua_br(text) from public, anon, authenticated;
revoke all on function public._req_ua() from public, anon, authenticated;
revoke all on function public._jwt_sid() from public, anon, authenticated;

-- ── Staff: this page is open ────────────────────────────────────────────────────────────────────
create or replace function public.staff_device_seen(p_device text, p_ipad boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_sid text := _jwt_sid(); v_ua text := _req_ua(); v_h text; v_first timestamptz; v_made timestamptz;
begin
  if v_uid is null or not exists (select 1 from staff where user_id = v_uid and disabled_at is null) then
    return jsonb_build_object('ok', false, 'error', 'staff');
  end if;
  if v_sid is not null and exists (select 1 from staff_ended_sessions where session_id = v_sid) then
    return jsonb_build_object('ok', true, 'ended', true);
  end if;
  if coalesce(p_device, '') !~ '^[0-9a-f]{32}$' then return jsonb_build_object('ok', false, 'error', 'device'); end if;
  select s.created_at into v_made from auth.sessions s where s.id::text = v_sid and s.user_id = v_uid;
  if v_made is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  v_h := encode(sha256(convert_to(p_device || ':' || v_uid::text, 'UTF8')), 'hex');
  select min(d.first_seen) into v_first from signin_devices d where d.staff_user = v_uid;
  /* New: a sign-in made after the account was first known here, on a device it was never seen on. A device that was
     signed in all along and says so for the first time is not news. */
  insert into signin_devices as d (staff_user, device_h, os, br, session_id, is_new, first_seen)
  values (v_uid, v_h, _ua_os(v_ua, p_ipad), _ua_br(v_ua), v_sid::uuid, v_first is not null and v_made > v_first,
          case when v_first is not null and v_made > v_first then v_made else now() end)
  on conflict (staff_user, device_h) where staff_user is not null
  do update set last_seen = now(), session_id = excluded.session_id, os = excluded.os, br = excluded.br
   where d.last_seen < now() - interval '1 minute' or d.session_id is distinct from excluded.session_id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.staff_device_seen(text, boolean) from public, anon, authenticated;
grant execute on function public.staff_device_seen(text, boolean) to authenticated;

-- ── Staff: where an account is signed in ────────────────────────────────────────────────────────
create or replace function public.staff_devices(p_user uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_who uuid := coalesce(p_user, auth.uid()); v_sid text := _jwt_sid(); v jsonb;
begin
  if v_uid is null or not exists (select 1 from staff where user_id = v_uid and disabled_at is null) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if v_who <> v_uid and not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if not exists (select 1 from staff where user_id = v_who) then raise exception 'NO_SUCH_STAFF' using errcode = 'P0002'; end if;
  select coalesce(jsonb_agg(x.j order by x.me desc, x.last desc), '[]'::jsonb) into v
    from (select s.id::text = v_sid as me, l.last,
                 jsonb_build_object('sid', s.id, 'os', coalesce(d.os, _ua_os(s.user_agent)), 'br', coalesce(d.br, _ua_br(s.user_agent)),
                                    'first', coalesce(least(d.first_seen, s.created_at), s.created_at), 'last', l.last,
                                    'me', s.id::text = v_sid,
                                    'nw', coalesce(d.is_new and d.not_me_at is null and d.first_seen > now() - interval '7 days', false)) as j
            from auth.sessions s
            left join lateral (select x.* from signin_devices x where x.session_id = s.id and x.staff_user = v_who order by x.last_seen desc limit 1) d on true
            cross join lateral (select greatest(s.created_at, s.refreshed_at at time zone 'utc', d.last_seen) as last) l
           where s.user_id = v_who and (s.not_after is null or s.not_after > now())
           order by l.last desc limit 60) x;
  return jsonb_build_object('ok', true, 'rows', v);
end $$;
revoke all on function public.staff_devices(uuid) from public, anon, authenticated;
grant execute on function public.staff_devices(uuid) to authenticated;

-- p_session: that sign-in. None: every one of p_user (the caller when none), but never the one asking.
create or replace function public.staff_device_end(p_session uuid default null, p_user uuid default null, p_not_me boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_sid text := _jwt_sid(); v_who uuid; v_ids uuid[]; v_name text; v_by text;
begin
  if v_uid is null or not exists (select 1 from staff where user_id = v_uid and disabled_at is null) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if p_session is not null then
    select s.user_id into v_who from auth.sessions s where s.id = p_session;
    if v_who is null then select d.staff_user into v_who from signin_devices d where d.session_id = p_session and d.staff_user is not null limit 1; end if;
  else v_who := coalesce(p_user, v_uid);
  end if;
  -- somebody else's, and one that is not there, read the same to a person who is no admin
  if v_who is null or (v_who <> v_uid and not is_admin()) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if not exists (select 1 from staff where user_id = v_who) then raise exception 'NO_SUCH_STAFF' using errcode = 'P0002'; end if;
  if p_session::text = v_sid then raise exception 'THIS_DEVICE' using errcode = '22023'; end if;
  select coalesce(array_agg(s.id), '{}') into v_ids from auth.sessions s
   where s.user_id = v_who and s.id::text is distinct from v_sid and (p_session is null or s.id = p_session);
  insert into staff_ended_sessions (session_id, user_id, ended_by) select x::text, v_who, v_uid from unnest(v_ids) x on conflict do nothing;
  delete from auth.sessions s where s.id = any(v_ids) and s.user_id = v_who;
  if p_not_me and p_session is not null then
    update signin_devices set not_me_at = now() where staff_user = v_who and session_id = p_session and not_me_at is null;
  end if;
  select coalesce(nullif(btrim(s.display_name), ''), u.email) into v_name from staff s left join auth.users u on u.id = s.user_id where s.user_id = v_who;
  select coalesce(nullif(btrim(s.display_name), ''), u.email) into v_by from staff s left join auth.users u on u.id = s.user_id where s.user_id = v_uid;
  insert into staff_actions (at, action, who, device, view, user_id)
  values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          left(case when p_not_me then 'Sign-in marked Not me: ' else 'Devices signed out: ' end || coalesce(v_name, 'staff') || ' (' || cardinality(v_ids) || ')', 300),
          left(coalesce(v_by, 'staff'), 80), 'server', 'team', v_uid);
  return jsonb_build_object('ok', true, 'n', cardinality(v_ids), 'me', v_who = v_uid, 'user', v_who);
end $$;
revoke all on function public.staff_device_end(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.staff_device_end(uuid, uuid, boolean) to authenticated;

-- ── The bell's lines ────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_security_news()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_sid text := _jwt_sid(); v_adm boolean := coalesce(is_admin(), false);
  v_dev jsonb; v_acc jsonb := '[]'::jsonb; v_mine timestamptz; v_start timestamptz; b jsonb; n_max int; t0 time; t1 time;
begin
  if v_uid is null or not exists (select 1 from staff where user_id = v_uid and disabled_at is null) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  select max(d.first_seen) into v_mine from signin_devices d where d.staff_user = v_uid and d.session_id::text = v_sid;
  select min(d.first_seen) into v_start from signin_devices d where d.staff_user is not null;
  with nw as (
    select 'd' || d.id as id, d.staff_user as uid, d.os, d.br, d.first_seen as at, d.session_id as sid
      from signin_devices d
     where d.staff_user is not null and d.is_new and d.not_me_at is null and d.first_seen > now() - interval '7 days'
       and d.session_id::text is distinct from v_sid
    union all
    /* a sign-in whose page never said it was there: news when the account was not seen on that kind of browser before */
    select 's' || s.id, s.user_id, _ua_os(s.user_agent), _ua_br(s.user_agent), s.created_at, s.id
      from auth.sessions s join staff f on f.user_id = s.user_id
     where s.created_at > now() - interval '7 days' and s.created_at < now() - interval '10 minutes' and s.created_at > v_start
       and s.id::text is distinct from v_sid
       and not exists (select 1 from signin_devices d where d.session_id = s.id)
       and exists (select 1 from signin_devices d where d.staff_user = s.user_id and d.first_seen < s.created_at)
       and not exists (select 1 from signin_devices d where d.staff_user = s.user_id and d.os = _ua_os(s.user_agent) and d.br = _ua_br(s.user_agent))
       and not exists (select 1 from auth.sessions o where o.user_id = s.user_id and o.created_at < s.created_at
                          and _ua_os(o.user_agent) = _ua_os(s.user_agent) and _ua_br(o.user_agent) = _ua_br(s.user_agent)))
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'uid', n.uid, 'me', n.uid = v_uid, 'os', n.os, 'br', n.br, 'at', n.at, 'sid', n.sid,
                    'who', coalesce(nullif(btrim(f.display_name), ''), u.email)) order by n.at desc), '[]'::jsonb) into v_dev
    from (select * from nw order by at desc limit 60) n join staff f on f.user_id = n.uid left join auth.users u on u.id = n.uid
   where (n.uid = v_uid and (v_mine is null or n.at > v_mine)) or (v_adm and n.uid <> v_uid);
  if v_adm then
    select o.items into b from staff_options o where o.key = 'biz';
    n_max := case when jsonb_typeof(b -> 'see_max_h') = 'number' and (b ->> 'see_max_h')::numeric between 5 and 5000 then (b ->> 'see_max_h')::numeric::int end;
    if b ->> 'exp_from' ~ '^([01]\d|2[0-3]):[0-5]\d$' and b ->> 'exp_to' ~ '^([01]\d|2[0-3]):[0-5]\d$' then
      t0 := (b ->> 'exp_from')::time; t1 := (b ->> 'exp_to')::time;
    end if;
    with r as (select p.*, (p.at at time zone 'Asia/Riyadh')::time as tm from pii_reveals p where p.at > now() - interval '3 days'),
    a as (
      select 'h' || r.user_id || to_char(date_trunc('hour', r.at), 'YYYYMMDDHH24') as id, 'open' as kind, r.user_id as uid, max(r.who) as who,
             count(distinct coalesce(r.customer_id, r.booking_id))::int as n, null::text as what, max(r.at) as at
        from r where n_max is not null and r.via not in ('export', 'print')
       group by r.user_id, date_trunc('hour', r.at)
      having count(distinct coalesce(r.customer_id, r.booking_id)) > n_max
      union all
      select 'x' || r.id, 'export', r.user_id, r.who, coalesce(r.n_rows, 0), r.what, r.at
        from r where t0 is not null and r.via in ('export', 'print') and coalesce(r.n_rows, 0) > 1
         and case when t0 = t1 then false when t0 < t1 then r.tm < t0 or r.tm >= t1 else r.tm >= t1 and r.tm < t0 end)
    select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'uid', a.uid, 'who', a.who, 'n', a.n, 'what', a.what, 'at', a.at) order by a.at desc), '[]'::jsonb)
      into v_acc from (select * from a order by at desc limit 60) a;
  end if;
  return jsonb_build_object('ok', true, 'dev', v_dev, 'acc', v_acc);
end $$;
revoke all on function public.staff_security_news() from public, anon, authenticated;
grant execute on function public.staff_security_news() to authenticated;

-- ── Customers: the notice of a new sign-in, and nothing else ────────────────────────────────────
-- p_fresh: this device has just signed in. p_out: it is signing out. p_ua: the browser, when a site's server calls for it.
create or replace function public.customer_device_seen(p_id text, p_token text, p_device text, p_fresh boolean default false,
                                                       p_out boolean default false, p_ua text default null, p_ipad boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_h text; v_ua text; v_first timestamptz; v_mine timestamptz; v_n int;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  if coalesce(p_device, '') !~ '^[0-9a-f]{32}$' then return jsonb_build_object('ok', false, 'error', 'device'); end if;
  if coalesce(is_staff(), false) then return jsonb_build_object('ok', true, 'n', 0); end if; -- a staff device looking at the rider's page
  v_h := encode(sha256(convert_to(p_device || ':' || p_id, 'UTF8')), 'hex');
  if p_out then
    update signin_devices set token_h = null, last_seen = now() where customer_id = p_id and device_h = v_h;
    return jsonb_build_object('ok', true, 'n', 0);
  end if;
  v_ua := left(coalesce(nullif(p_ua, ''), _req_ua()), 600);
  select min(d.first_seen), max(d.first_seen) filter (where d.device_h = v_h) into v_first, v_mine from signin_devices d where d.customer_id = p_id;
  if v_mine is null and (select count(*) from signin_devices d where d.customer_id = p_id) >= 100 then return jsonb_build_object('ok', true, 'n', 0); end if;
  insert into signin_devices as d (customer_id, device_h, os, br, token_h, is_new)
  values (p_id, v_h, _ua_os(v_ua, p_ipad), _ua_br(v_ua), left(encode(sha256(convert_to(p_token, 'UTF8')), 'hex'), 32), v_first is not null and coalesce(p_fresh, false))
  on conflict (customer_id, device_h) where customer_id is not null
  do update set last_seen = now(), token_h = excluded.token_h, os = excluded.os, br = excluded.br
  returning d.first_seen into v_mine;
  select count(*) into v_n from signin_devices d
   where d.customer_id = p_id and d.is_new and d.told_at is null and d.not_me_at is null and d.device_h <> v_h
     and d.first_seen > v_mine and d.first_seen > now() - interval '14 days';
  return jsonb_build_object('ok', true, 'n', v_n);
end $$;
revoke all on function public.customer_device_seen(text, text, text, boolean, boolean, text, boolean) from public, anon, authenticated;
grant execute on function public.customer_device_seen(text, text, text, boolean, boolean, text, boolean) to anon, authenticated;

-- The rows for Updates: when, and phone or computer. p_not_me: that one is not the rider's (its line goes; the page then
-- signs every device out with customer_sign_out_all and asks for a new password).
create or replace function public.customer_signin_news(p_id text, p_token text, p_device text, p_not_me bigint default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_h text; v_mine timestamptz; v jsonb;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  if coalesce(p_device, '') !~ '^[0-9a-f]{32}$' then return jsonb_build_object('ok', false, 'error', 'device'); end if;
  v_h := encode(sha256(convert_to(p_device || ':' || p_id, 'UTF8')), 'hex');
  select d.first_seen into v_mine from signin_devices d where d.customer_id = p_id and d.device_h = v_h;
  if v_mine is null then return jsonb_build_object('ok', true, 'rows', '[]'::jsonb); end if;
  if p_not_me is not null then
    update signin_devices set not_me_at = now() where id = p_not_me and customer_id = p_id and device_h <> v_h and is_new and not_me_at is null;
  end if;
  with r as (select d.id, d.first_seen, d.os, d.told_at from signin_devices d
              where d.customer_id = p_id and d.is_new and d.not_me_at is null and d.device_h <> v_h
                and d.first_seen > v_mine and d.first_seen > now() - interval '14 days'
              order by d.first_seen desc limit 20),
  u as (update signin_devices d set told_at = now() from r where d.id = r.id and r.told_at is null returning d.id)
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'at', r.first_seen, 'k', case when r.os in ('windows', 'mac', 'linux') then 'computer' else 'phone' end,
                                               'unread', r.told_at is null) order by r.first_seen desc), '[]'::jsonb) into v from r;
  return jsonb_build_object('ok', true, 'rows', v);
end $$;
revoke all on function public.customer_signin_news(text, text, text, bigint) from public, anon, authenticated;
grant execute on function public.customer_signin_news(text, text, text, bigint) to anon, authenticated;

-- ── A rider's devices, for admins ───────────────────────────────────────────────────────────────
create or replace function public.staff_customer_devices(p_customer text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb; v_tok text;
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  select c.session_token into v_tok from customers c where c.id = p_customer;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('os', d.os, 'br', d.br, 'first', d.first_seen, 'last', d.last_seen,
                   'nw', d.is_new and d.first_seen > now() - interval '7 days') order by d.last_seen desc), '[]'::jsonb) into v
    from signin_devices d
   where d.customer_id = p_customer and v_tok is not null and d.token_h = left(encode(sha256(convert_to(v_tok, 'UTF8')), 'hex'), 32);
  return jsonb_build_object('ok', true, 'rows', v, 'any', v_tok is not null);
end $$;
revoke all on function public.staff_customer_devices(text) from public, anon, authenticated;
grant execute on function public.staff_customer_devices(text) to authenticated;

create or replace function public.staff_customer_sign_out(p_customer text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_by text;
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  update customers set session_token = encode(gen_random_bytes(24), 'hex') where id = p_customer and session_token is not null and merged_into is null;
  if not found then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  select coalesce(nullif(btrim(s.display_name), ''), u.email) into v_by from staff s left join auth.users u on u.id = s.user_id where s.user_id = auth.uid();
  insert into staff_actions (at, action, who, device, view, user_id, entity, entity_id)
  values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'Rider signed out of every device',
          left(coalesce(v_by, 'admin'), 80), 'server', 'customers', auth.uid(), 'customers', left(p_customer, 200));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.staff_customer_sign_out(text) from public, anon, authenticated;
grant execute on function public.staff_customer_sign_out(text) to authenticated;

-- ── The password asked once more ────────────────────────────────────────────────────────────────
create or replace function public._reauth_on()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select o.items -> 'reauth_on' = 'true'::jsonb from staff_options o where o.key = 'biz'), false) $$;
revoke all on function public._reauth_on() from public, anon, authenticated;
create or replace function public._reauth_fresh()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from staff_reauths r where r.session_id = _jwt_sid() and r.user_id = auth.uid() and r.at > now() - interval '15 minutes')
      or exists (select 1 from auth.sessions s where s.id::text = _jwt_sid() and s.user_id = auth.uid() and s.created_at > now() - interval '15 minutes') $$;
revoke all on function public._reauth_fresh() from public, anon, authenticated;
create or replace function public._reauth_need()
returns void language plpgsql stable security definer set search_path = public as $$
begin
  -- the database's own jobs and the SQL editor carry no sign-in: nothing to ask
  if auth.uid() is null or not _reauth_on() or _reauth_fresh() then return; end if;
  raise exception 'REAUTH' using errcode = '42501';
end $$;
revoke all on function public._reauth_need() from public, anon, authenticated;

create or replace function public.staff_reauth_state()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from staff where user_id = auth.uid() and disabled_at is null) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  return jsonb_build_object('ok', true, 'ask', _reauth_on() and not _reauth_fresh());
end $$;
revoke all on function public.staff_reauth_state() from public, anon, authenticated;
grant execute on function public.staff_reauth_state() to authenticated;

create or replace function public.staff_reauth(p_password text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid := auth.uid(); v_sid text := _jwt_sid(); v_k text := 'reauth:' || auth.uid()::text; v_hash text; thr login_throttle%rowtype;
begin
  if v_uid is null or v_sid is null or not exists (select 1 from staff where user_id = v_uid and disabled_at is null) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_k, 0));
  select * into thr from login_throttle where identifier = v_k;
  if thr.locked_until > now() then return jsonb_build_object('ok', false, 'error', 'locked'); end if;
  select u.encrypted_password into v_hash from auth.users u where u.id = v_uid;
  if coalesce(v_hash, '') = '' or coalesce(p_password, '') = '' or crypt(p_password, v_hash) <> v_hash then
    insert into login_throttle as l (identifier, fails, updated_at) values (v_k, 1, now())
      on conflict (identifier) do update
        set fails = case when l.updated_at < now() - interval '15 minutes' then 1 else l.fails + 1 end,
            locked_until = case when l.updated_at >= now() - interval '15 minutes' and l.fails + 1 >= 6 then now() + interval '15 minutes' end,
            updated_at = now();
    return jsonb_build_object('ok', false, 'error', 'password');
  end if;
  delete from login_throttle where identifier = v_k;
  insert into staff_reauths (session_id, user_id, at) values (v_sid, v_uid, now())
    on conflict (session_id) do update set at = now(), user_id = excluded.user_id;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.staff_reauth(text) from public, anon, authenticated;
grant execute on function public.staff_reauth(text) to authenticated;

-- ── First names only, from Team ─────────────────────────────────────────────────────────────────
create or replace function public.staff_set_pii_min(p_user uuid, p_on boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_role text; v_was boolean; v_ids uuid[];
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'NOT_YOURSELF' using errcode = '42501'; end if;
  if p_on is null then raise exception 'BAD_VALUE' using errcode = '22023'; end if;
  select s.role, coalesce(s.pii_min, false) into v_role, v_was from staff s where s.user_id = p_user for update;
  if not found then raise exception 'NO_SUCH_STAFF' using errcode = 'P0002'; end if;
  -- an admin and the Owner see everything; a Bike crew account always sees first names only
  if v_role in ('admin', 'owner', 'bikecrew') then raise exception 'ROLE' using errcode = '22023'; end if;
  if v_was = p_on then return p_on; end if;
  update staff set pii_min = p_on where user_id = p_user;
  -- the lists already on the person's devices go with a sign-out: they sign in again and get the short names
  select coalesce(array_agg(s.id), '{}') into v_ids from auth.sessions s where s.user_id = p_user;
  insert into staff_ended_sessions (session_id, user_id, ended_by) select x::text, p_user, auth.uid() from unnest(v_ids) x on conflict do nothing;
  delete from auth.sessions s where s.id = any(v_ids) and s.user_id = p_user;
  return p_on;
end $$;
revoke all on function public.staff_set_pii_min(uuid, boolean) from public, anon, authenticated;
grant execute on function public.staff_set_pii_min(uuid, boolean) to authenticated;

-- ── Staff pictures behind short links ───────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staffphotos', 'staffphotos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
drop policy if exists "staff photos upload" on storage.objects;
create policy "staff photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'staffphotos' and name ~ '^p/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp)$' and (select public.is_staff()));
-- opened one by one through a signed link; the bucket is never listed
drop policy if exists "staff photos open" on storage.objects;
create policy "staff photos open" on storage.objects for select to authenticated
  using (bucket_id = 'staffphotos' and (select public.is_staff()) and coalesce(current_setting('storage.operation', true), '') !~ 'object\.list');

create or replace function public._staff_photo_urls()
returns setof text language sql stable security definer set search_path = public as $$
  select distinct u from (
    select photo as u from booking_incidents union all select photo from bike_reports
    union all select out_photo from bike_assignments union all select return_photo from bike_assignments) x
   where u ~ '^https://[a-z0-9]{20}\.supabase\.co/storage/v1/object/public/photos/p/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp)$' $$;
revoke all on function public._staff_photo_urls() from public, anon, authenticated;
create or replace function public.staff_photos_open()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return (select jsonb_build_object('ok', true, 'urls', coalesce(jsonb_agg(u), '[]'::jsonb)) from (select u from _staff_photo_urls() u limit 1000) x);
end $$;
revoke all on function public.staff_photos_open() from public, anon, authenticated;
grant execute on function public.staff_photos_open() to authenticated;

-- An older picture copied to the private bucket: every row that names the old one names the copy, and the old file goes to
-- photo_trash, whose job looks once more whether anything else uses it.
create or replace function public.staff_photo_private(p_old text, p_new text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m text[]; w text[]; n int := 0; k int;
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  m := regexp_match(coalesce(p_old, ''), '^https://([a-z0-9]{20})\.supabase\.co/storage/v1/object/public/photos/(p/[A-Za-z0-9_-]{1,64}\.(?:jpg|jpeg|png|webp))$');
  w := regexp_match(coalesce(p_new, ''), '^https://([a-z0-9]{20})\.supabase\.co/storage/v1/object/authenticated/staffphotos/(p/[A-Za-z0-9_-]{1,64}\.(?:jpg|jpeg|png|webp))$');
  if m is null or w is null or w[1] <> m[1] or w[2] = m[2] then raise exception 'BAD_PHOTO' using errcode = '22023'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'staffphotos' and o.name = w[2]) then raise exception 'NO_COPY' using errcode = 'P0002'; end if;
  update booking_incidents set photo = p_new where photo = p_old;            get diagnostics k = row_count; n := n + k;
  update bike_reports set photo = p_new where photo = p_old;                 get diagnostics k = row_count; n := n + k;
  update bike_assignments set out_photo = p_new where out_photo = p_old;       get diagnostics k = row_count; n := n + k;
  update bike_assignments set return_photo = p_new where return_photo = p_old; get diagnostics k = row_count; n := n + k;
  if n > 0 then
    insert into photo_trash (name, ref, owner) values (m[2], m[1], '') on conflict (name) do update set at = now(), tries = 0;
  end if;
  return jsonb_build_object('ok', true, 'n', n);
end $$;
revoke all on function public.staff_photo_private(text, text) from public, anon, authenticated;
grant execute on function public.staff_photo_private(text, text) to authenticated;

-- ── The record of what is kept ──────────────────────────────────────────────────────────────────
create or replace function public.staff_data_register()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_at timestamptz; v_txt text;
begin
  if not (coalesce(is_admin(), false) or coalesce(_staff_owner(), false)) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  select a.at_server, a.action into v_at, v_txt from staff_actions a
   where a.device = 'server' and a.view = 'settings' and a.action like 'Retention purge:%' order by a.id desc limit 1;
  return jsonb_build_object('ok', true, 'purge_at', v_at, 'purge', case when v_txt is null then null else (
           select jsonb_object_agg(x.k, (regexp_match(v_txt, x.w || ' (\d+)'))[1]::int)
             from (values ('staff_actions', 'actions'), ('customer_activity', 'customer activity'), ('audit_log', 'audit'),
                          ('site_content_history', 'website history'), ('error_log', 'errors'), ('anon', 'anonymised')) x(k, w)) end,
         'open_photos', (select count(*) from _staff_photo_urls()),
         'devices', to_regclass('public.signin_devices') is not null);
end $$;
revoke all on function public.staff_data_register() from public, anon, authenticated;
grant execute on function public.staff_data_register() to authenticated;

-- ── Lines added to live functions (each once, each marked sp170) ────────────────────────────────
do $patch$
declare
  r record; d text; n int;
begin
  for r in select * from (values
    ('_pgrst_pre_request()', 'if auth.uid() is null then return; end if;',
     E'if auth.uid() is null then return; end if;\n  /* sp170: a sign-in ended from the devices list is refused at once, not when its hour runs out */\n  if exists (select 1 from public.staff_ended_sessions e where e.session_id = auth.jwt() ->> ''session_id'') then\n    raise exception ''SESSION_ENDED'' using errcode = ''42501'';\n  end if;'),
    ('_pii_min_rpcs()', '''staff_my_settings'', ''staff_my_prefs'',',
     '''staff_my_settings'', ''staff_my_prefs'', /* sp170 */ ''staff_device_seen'', ''staff_devices'', ''staff_device_end'', ''staff_security_news'', ''staff_reauth_state'', ''staff_reauth'','),
    ('_bikecrew_rpcs()', '''staff_my_settings'', ''staff_my_prefs'',',
     '''staff_my_settings'', ''staff_my_prefs'', /* sp170 */ ''staff_device_seen'', ''staff_devices'', ''staff_device_end'', ''staff_security_news'', ''staff_reauth_state'', ''staff_reauth'','),
    ('staff_merge_customers(text,text,text,text,text)', 'if not is_admin() then raise exception ''ADMIN_ONLY'' using errcode = ''42501''; end if;',
     E'if not is_admin() then raise exception ''ADMIN_ONLY'' using errcode = ''42501''; end if;\n  perform _reauth_need(); /* sp170 */'),
    ('staff_delete_customer(text,text,text)', 'if not is_admin() then raise exception ''FORBIDDEN'' using errcode = ''42501''; end if;',
     E'if not is_admin() then raise exception ''FORBIDDEN'' using errcode = ''42501''; end if;\n  perform _reauth_need(); /* sp170 */'),
    ('staff_invite(text,text,text,text)', 'if not is_admin() then raise exception ''ADMIN_ONLY'' using errcode = ''42501''; end if;',
     E'if not is_admin() then raise exception ''ADMIN_ONLY'' using errcode = ''42501''; end if;\n  if p_role = ''admin'' then perform _reauth_need(); end if; /* sp170 */'),
    ('staff_set_access(uuid,text,text[],text[])', 'if p_user = auth.uid() then raise exception ''NOT_YOURSELF'' using errcode = ''42501''; end if;',
     E'if p_user = auth.uid() then raise exception ''NOT_YOURSELF'' using errcode = ''42501''; end if;\n  if p_role = ''admin'' and exists (select 1 from staff where user_id = p_user and role <> ''admin'') then perform _reauth_need(); end if; /* sp170 */'),
    ('staff_set_access(uuid,text,text[],text[])', 'when role = ''bikecrew'' then false else pii_min end',
     'when role = ''bikecrew'' or p_role in (''admin'', ''owner'') /* sp170: they see everything */ then false else pii_min end'),
    ('staff_set_biz(jsonb)', 'nxt := cur;',
     E'/* sp170: who may approve, and this rule itself */\n  if (p_patch ? ''approvers'' and coalesce(nullif(p_patch -> ''approvers'', ''null''::jsonb), ''[]''::jsonb) <> coalesce(cur -> ''approvers'', ''[]''::jsonb))\n     or (p_patch ? ''reauth_on'' and coalesce(nullif(p_patch -> ''reauth_on'', ''null''::jsonb), ''false''::jsonb) <> coalesce(cur -> ''reauth_on'', ''false''::jsonb)) then\n    perform _reauth_need();\n  end if;\n  nxt := cur;'),
    ('_purge_old(boolean)', 'delete from push_subscriptions where customer_id = any(ids);',
     E'delete from push_subscriptions where customer_id = any(ids);\n      delete from signin_devices where customer_id = any(ids); /* sp170 */')
  ) v(fn, old, new) loop
    d := pg_get_functiondef(('public.' || r.fn)::regprocedure);
    if position(r.new in d) > 0 then raise notice '% already has it', r.fn; continue; end if;
    n := (length(d) - length(replace(d, r.old, ''))) / length(r.old);
    if n <> 1 then raise exception 'sp170: % holds the anchor % times', r.fn, n; end if;
    execute replace(d, r.old, r.new);
  end loop;
end $patch$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261231171300', 'sp170_a_security') on conflict do nothing;
commit;
notify pgrst, 'reload schema';

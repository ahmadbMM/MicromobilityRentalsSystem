-- ============================================================================
-- 20261227150000_xp25_signin_link.sql   (both databases: staging, then production; after 20261227110000)
-- A forgotten password answered with a one-use sign-in link on WhatsApp, or a QR code at the desk
-- (picks page of 25 December 2026, card 6).
--
-- Why
--   Staff answered "I forgot my password" with ten random characters, to be copied from one app into a hidden box of
--   another with eight tries, and the old password stopped at once, whoever had asked. A link signs the rider in with one
--   tap, once, and changes nothing until it is opened.
--
-- What
--   customer_signin_links: one row per link. The link holds a random code of 48 hex digits; this table holds only its
--     SHA-256, the account, who made it and when, when it ends, when it was used. `said` is 'phone' or 'email' when staff
--     found the account by exactly that (what the rider typed): the value itself is not copied here, and the mark goes
--     when the account's number or email changes.
--   staff_signin_link(p_customer, p_kind 'link' | 'qr', p_said) -> {ok, code, kind, ends_at, lang}: the right is exactly
--     staff_set_customer_temp_password's (an admin, or a manager or front desk account that may edit Forgot password;
--     ROLE_REFUSED otherwise), and so is its line in staff_actions. A link lasts 12 hours, a QR code 10 minutes. A new one
--     ends the account's older ones. The password, the session and the sign-in tries are left alone. lang: the language of
--     the account's latest answer that names one, or null. Not in _pii_min_rpcs(), as the password reset is not: the
--     first-names-only desk is refused before it runs.
--   customer_signin_link(p_code, p_id) -> {ok, said, same} or {ok:false, error 'gone' | 'late', said}: looks, uses nothing. A
--     chat app that opens links to draw a preview can do no more than this. `said`: the number or email the rider typed (never
--     for a QR code that is used or late: a picture of the desk's screen must not go on naming the account);
--     same: whether the link is for the account p_id, the one signed in on that phone.
--   customer_signin_link_open(p_code, p_try) -> (id, name, session_token), the shape of customer_handoff_redeem, or no row:
--     uses the code. Two taps at once: one gets in. p_try is a random mark of the page that asks: the same page may ask
--     again for two minutes when the answer was lost on the way; nobody else can. The account is then asked to choose its
--     own password (must_change_pwd, today's page) and its wrong sign-in tries start again, as after a reset by staff.
--   Trigger customers_signin_links on customers: a changed password, "Sign out of all devices" or any other new session token
--     ends the account's links; a merge or a deletion takes them away. Another WhatsApp number on the account ends a link sent
--     to the last one (it may have gone to a stranger); a QR code was sent to nobody and stays.
--   Rows go 30 days after their end, a few at each new link. Until then a used or late link still says which number or
--     email to sign in with.
--   No limit on wrong codes is needed: 192 random bits are not guessed, and a wrong one is answered without a lock.
--
-- Live text the one patch expects, exactly once (code, never a comment): staff_customer_export(text), 'push_outbox' in the
-- _skip list; the same text in both databases on 25 December 2026 (md5 of prosrc 1277ed1fbc29508c6607f94d540ccf56, before
-- 20261227110000 added customer_keeps to the same list; this patch fits both texts).
--
-- The app and the website work before and after this file. No existing row is touched.
-- Roll back: drop trigger customers_signin_links on customers; drop function _customer_signin_links_end(),
--   staff_signin_link(text,text,text), customer_signin_link(text,text), customer_signin_link_open(text,text); drop table
--   customer_signin_links; the replacement in staff_customer_export the other way round. Staff then send a password as before.
-- Runs twice without harm. Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

create table if not exists public.customer_signin_links (
  code_hash   text        primary key,
  customer_id text        not null references public.customers (id) on delete cascade,
  kind        text        not null check (kind in ('link', 'qr')),
  said        text        check (said in ('phone', 'email')),
  made_by     uuid,
  made_at     timestamptz not null default now(),
  ends_at     timestamptz not null,
  used_at     timestamptz,
  try_hash    text,
  ended_at    timestamptz
);
comment on table public.customer_signin_links is
  'One-use sign-in links and desk QR codes made by staff: the SHA-256 of the code, the account, who made it, its end and its use. No client reads or writes it; staff_signin_link, customer_signin_link and customer_signin_link_open do (20261227150000).';
create index if not exists customer_signin_links_customer_idx on public.customer_signin_links (customer_id);
create index if not exists customer_signin_links_ends_idx     on public.customer_signin_links (ends_at);
alter table public.customer_signin_links enable row level security;
revoke all on public.customer_signin_links from public, anon, authenticated;
grant select, insert, update, delete on public.customer_signin_links to service_role;

-- ── Staff make a link or a QR code ─────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_signin_link(p_customer text, p_kind text, p_said text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $fn$
declare c customers%rowtype; k text; v_end timestamptz; v_who text; v_said text; v_lang text; d text; e text;
begin
  -- the right of staff_set_customer_temp_password, word for word
  if not is_staff() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if not (is_admin() or (_staff_mod('forgotpw', true)
          and exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null
                        and s.role in ('manager', 'frontdesk')))) then
    raise exception 'ROLE_REFUSED' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('link', 'qr') then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  -- the account's row first, as everything that touches its links does: two staff at once make one after the other
  select * into c from customers where id = p_customer for update;
  if c.id is null or c.merged_into is not null or c.archived_at is not null then
    return jsonb_build_object('ok', false, 'error', 'gone');
  end if;
  -- what the rider typed, kept as "their phone" or "their email" and only when it is exactly that
  e := lower(btrim(coalesce(p_said, '')));
  d := ltrim(regexp_replace(e, '\D', '', 'g'), '0');
  if position('@' in e) > 0 then
    if e = lower(btrim(coalesce(c.email, ''))) then v_said := 'email'; end if;
  elsif length(d) >= 8 then
    if d = regexp_replace(coalesce(c.phone, ''), '\D', '', 'g')
       or '966' || d = regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') then v_said := 'phone'; end if;
  end if;
  update customer_signin_links l set ended_at = now() where l.customer_id = c.id and l.ended_at is null;
  delete from customer_signin_links l
   where l.code_hash = any (array(select x.code_hash from customer_signin_links x where x.ends_at < now() - interval '30 days'
                                   order by x.ends_at limit 20 for update skip locked));
  k := encode(gen_random_bytes(24), 'hex');
  v_end := now() + case when p_kind = 'qr' then interval '10 minutes' else interval '12 hours' end;
  insert into customer_signin_links (code_hash, customer_id, kind, said, made_by, ends_at)
  values (encode(sha256(convert_to(k, 'UTF8')), 'hex'), c.id, p_kind, v_said, auth.uid(), v_end);
  select x.lang into v_lang from (
      select p.lang, p.updated_at as at from push_prefs p where p.customer_id = c.id
      union all select f.lang, f.created_at from calendar_feeds f where f.customer_id = c.id
      union all select a.lang, a.updated_at from community_applications a where a.customer_id = c.id
      union all select a.lang, a.updated_at from learn_applications a where a.customer_id = c.id) x
   where x.lang in ('en', 'ar', 'es', 'fr', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms')
   order by x.at desc nulls last limit 1;
  select coalesce(nullif(btrim(s.display_name), ''), u.email) into v_who
    from staff s left join auth.users u on u.id = s.user_id where s.user_id = auth.uid();
  insert into staff_actions (at, action, who, device, view, user_id, kind, entity, entity_id)
  values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          left(case when p_kind = 'qr' then 'Sign-in QR code made for ' else 'Sign-in link made for ' end
               || coalesce(nullif(btrim(c.name), ''), c.id), 300),
          left(coalesce(v_who, 'staff'), 80), 'server', 'customers', auth.uid(), 'pwd', 'customer', left(c.id, 200));
  return jsonb_build_object('ok', true, 'code', k, 'kind', p_kind, 'ends_at', v_end, 'lang', v_lang);
end $fn$;

-- ── What a link is, without using it ───────────────────────────────────────────────────────────────────────────
create or replace function public.customer_signin_link(p_code text, p_id text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare l customer_signin_links%rowtype; v_said text;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{48}$' then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  select * into l from customer_signin_links where code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  select nullif(btrim(coalesce(case l.said when 'phone' then c.phone when 'email' then c.email end, '')), '') into v_said
    from customers c where c.id = l.customer_id and c.merged_into is null and c.archived_at is null;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if l.kind = 'qr' and (l.used_at is not null or l.ended_at is not null or l.ends_at <= now()) then v_said := null; end if;
  if l.used_at is not null or l.ended_at is not null then
    return jsonb_build_object('ok', false, 'error', 'gone', 'said', v_said);
  end if;
  if l.ends_at <= now() then return jsonb_build_object('ok', false, 'error', 'late', 'said', v_said); end if;
  return jsonb_build_object('ok', true, 'said', v_said, 'same', coalesce(p_id = l.customer_id, false));
end $fn$;

-- ── The link for the sign-in ───────────────────────────────────────────────────────────────────────────────────
create or replace function public.customer_signin_link_open(p_code text, p_try text default null)
returns table (id text, name text, session_token text)
language plpgsql
security definer
set search_path = public, extensions
as $fn$
declare h text; t text; cid text; c customers%rowtype; again boolean := false; v_digits text;
begin
  if p_code is null or p_code !~ '^[0-9a-f]{48}$' then return; end if;
  h := encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  if p_try ~ '^[0-9a-f]{32}$' then t := encode(sha256(convert_to(p_try, 'UTF8')), 'hex'); end if;
  select l.customer_id into cid from customer_signin_links l where l.code_hash = h;
  if cid is null then return; end if;
  -- the account's row first (the order of staff_signin_link and of the trigger below), then the link under that lock
  select * into c from customers where customers.id = cid and merged_into is null and archived_at is null for update;
  if c.id is null then return; end if;
  update customer_signin_links l set used_at = now(), try_hash = t
   where l.code_hash = h and l.used_at is null and l.ended_at is null and l.ends_at > now();
  if not found then
    -- the page that used it a moment ago, whose answer never arrived
    perform 1 from customer_signin_links l
      where l.code_hash = h and l.ended_at is null and l.used_at > now() - interval '2 minutes' and l.try_hash = t;
    if not found then return; end if;
    again := true;
  end if;
  if not again then
    -- a password of their own next (customer_set_own_password asks for this mark); an account that never had a session gets one
    update customers set must_change_pwd = true where customers.id = cid and not must_change_pwd;
    if coalesce(c.session_token, '') = '' then
      c.session_token := encode(gen_random_bytes(24), 'hex');
      update customers set session_token = c.session_token where customers.id = cid;
    end if;
    -- the sign-in tries start again, as in staff_set_customer_temp_password
    v_digits := regexp_replace(coalesce(c.phone, ''), '\D', '', 'g');
    delete from login_throttle l
     where l.identifier = 'acct:' || cid
        or l.identifier in (select 'acct:' || m.id from customers m where m.merged_into = cid)
        or (coalesce(btrim(c.email), '') <> '' and l.identifier = lower(btrim(c.email)))
        or (coalesce(btrim(c.apple_email), '') <> '' and l.identifier = lower(btrim(c.apple_email)))
        or (length(v_digits) >= 9 and l.identifier like 'phone:%' and right(substr(l.identifier, 7), 9) = right(v_digits, 9));
    begin
      -- written here, not through _cact_add: that one leaves out a second sign-in within half an hour, and an opening by
      -- somebody else while the rider is signed in would leave no line
      insert into customer_activity (customer_id, who, action, detail, ref, fn)
      values (cid, left(nullif(btrim(coalesce(c.name, '')), ''), 80), 'signin', '{"link": true}', cid, 'customer_signin_link_open');
    exception when others then null; -- the log never stands in the rider's way
    end;
  end if;
  return query select c.id, c.name, c.session_token;
end $fn$;

-- ── What ends a link before its time ───────────────────────────────────────────────────────────────────────────
create or replace function public._customer_signin_links_end()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if new.merged_into is not null or new.archived_at is not null then
    delete from customer_signin_links where customer_id = new.id;
    return null;
  end if;
  -- A new password always comes with a new session token, and so does "Sign out of all devices". A hash only written again
  -- at sign-in (customer_login) keeps the token, and an account's very first token is no change of anything.
  if new.session_token is distinct from old.session_token
     and (coalesce(old.session_token, '') <> '' or new.password_hash is distinct from old.password_hash) then
    update customer_signin_links set ended_at = now() where customer_id = new.id and ended_at is null;
  end if;
  -- the number a link was sent to (WhatsApp's own when the account has one, _waNum in the app) is no longer the account's
  if regexp_replace(coalesce(case when new.whatsapp_same is false then nullif(new.whatsapp, '') end, new.phone, ''), '\D', '', 'g')
     is distinct from regexp_replace(coalesce(case when old.whatsapp_same is false then nullif(old.whatsapp, '') end, old.phone, ''), '\D', '', 'g') then
    update customer_signin_links set ended_at = now() where customer_id = new.id and kind = 'link' and ended_at is null;
  end if;
  if new.phone is distinct from old.phone then
    update customer_signin_links set said = null where customer_id = new.id and said = 'phone';
  end if;
  if new.email is distinct from old.email then
    update customer_signin_links set said = null where customer_id = new.id and said = 'email';
  end if;
  return null;
end $fn$;
drop trigger if exists customers_signin_links on public.customers;
create trigger customers_signin_links
  after update of session_token, password_hash, phone, whatsapp_same, whatsapp, email, merged_into, archived_at on public.customers
  for each row
  when (new.session_token is distinct from old.session_token or new.phone is distinct from old.phone or new.email is distinct from old.email
        or new.whatsapp_same is distinct from old.whatsapp_same or new.whatsapp is distinct from old.whatsapp
        or new.merged_into is distinct from old.merged_into or new.archived_at is distinct from old.archived_at)
  execute function public._customer_signin_links_end();

revoke all on function public.staff_signin_link(text, text, text)      from public, anon, authenticated;
revoke all on function public.customer_signin_link(text, text)         from public, anon, authenticated;
revoke all on function public.customer_signin_link_open(text, text)    from public, anon, authenticated;
revoke all on function public._customer_signin_links_end()             from public, anon, authenticated;
grant execute on function public.staff_signin_link(text, text, text)   to authenticated;
grant execute on function public.customer_signin_link(text, text)      to anon, authenticated;
grant execute on function public.customer_signin_link_open(text, text) to anon, authenticated;

-- ── An account's export leaves the hashes out ──────────────────────────────────────────────────────────────────
do $sub$
declare
  d   text := pg_get_functiondef('public.staff_customer_export(text)'::regprocedure);
  old text := $o$'push_outbox'$o$;
  new text := $n$'push_outbox', 'customer_signin_links'$n$;
  n   int;
begin
  if position('''customer_signin_links''' in d) > 0 then raise notice 'xp25_signin_link: staff_customer_export leaves the links out already'; return; end if;
  n := (length(d) - length(replace(d, old, ''))) / length(old);
  if n <> 1 then raise exception 'xp25_signin_link: staff_customer_export holds the old text % times, expected 1', n; end if;
  execute replace(d, old, new);
end $sub$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227150000', 'xp25_signin_link') on conflict (version) do nothing;

do $chk$
declare f text;
begin
  foreach f in array array['public.staff_signin_link(text,text,text)', 'public.customer_signin_link(text,text)',
                           'public.customer_signin_link_open(text,text)', 'public._customer_signin_links_end()',
                           'public.staff_customer_export(text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception 'xp25_signin_link: % lost its attributes', f;
    end if;
    if has_function_privilege('anon', f, 'execute') <> (f like 'public.customer_signin_link%')
       or has_function_privilege('authenticated', f, 'execute') <> (f not like 'public.\_%') then
      raise exception 'xp25_signin_link: % has the wrong grants', f;
    end if;
  end loop;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
        and p.proname in ('staff_signin_link', 'customer_signin_link', 'customer_signin_link_open')) <> 3 then
    raise exception 'xp25_signin_link: a second function under one of the three names';
  end if;
  if has_table_privilege('anon', 'public.customer_signin_links', 'select') or has_table_privilege('authenticated', 'public.customer_signin_links', 'select')
     or has_table_privilege('anon', 'public.customer_signin_links', 'insert') or has_table_privilege('authenticated', 'public.customer_signin_links', 'insert')
     or not (select c.relrowsecurity from pg_class c where c.oid = 'public.customer_signin_links'::regclass)
     or exists (select 1 from pg_policy where polrelid = 'public.customer_signin_links'::regclass) then
    raise exception 'xp25_signin_link: customer_signin_links is open to a client';
  end if;
  if 'staff_signin_link' = any (public._pii_min_rpcs()) then
    raise exception 'xp25_signin_link: the first-names-only desk must not reach staff_signin_link';
  end if;
end $chk$;

commit;
notify pgrst, 'reload schema';

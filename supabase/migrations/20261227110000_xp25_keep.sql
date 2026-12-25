-- ============================================================================
-- 20261227110000_xp25_keep.sql   (both databases: staging, then production)
-- A sign-in the site's own server keeps, so a rider stays signed in (picks page of 25 December 2026, card 2).
--
-- Why
--   Each site kept its sign-in on its own: the booking site in the browser's storage, which Safari empties after seven days
--   without a tap, the main website in a cookie of thirty days. Riders who came back after a week met the sign-in form
--   again (22 to 41% of them), and one who signed up on one site had to sign in on the other.
--
-- What
--   customer_keeps: one row per browser and site that keeps a sign-in. The browser holds a random key in a cookie no script
--   can read (__Host-mm_keep, set by functions/api/keep.js here and by the main website's own server there); this table
--   holds only the key's SHA-256, the account, and the md5 of the account's session_token at that moment. A new password,
--   "Sign out of all devices", a staff sign-out, a merge or a deletion changes or empties the token, so the key opens
--   nothing from that moment on. No row holds anything that could be used to sign in.
--   customer_keep_create(p_id, p_token, p_site 'b' or 'w') -> {ok, key}: after a sign-in; the account's own token is asked for.
--   customer_keep_open(p_key) -> {ok, id, name, token, key}: the key is traded for the sign-in and for the key that takes its
--     place; the end moves to 400 days from now. The key before it still answers for two minutes, with the SAME new key,
--     because two tabs may ask at once and an answer may be lost on the way; so does the new key itself in those two minutes.
--     The new key is made from the old one and the session token, so it is never written down anywhere and a copy of this
--     table cannot make one.
--   customer_keep_drop(p_key) -> {ok}: Log out.
--   Old rows go by themselves, a few at each new key: the account's own ones a newer sign-in ended, all but its twenty
--   latest, and up to twenty anywhere that ran out or belong to an archived or merged account.
--   The three are open to anon and authenticated because the sites' servers call the database with the public key where no
--   service key is set; each asks for a secret its caller must already hold. customer_handoff_create is given to
--   service_role too, for the same servers.
--   staff_customer_export leaves this table out, as it does customer_handoffs: it holds nothing but the hashes of secrets.
--
-- Live text the one patch expects, exactly once (code, never a comment): staff_customer_export(text), the _skip list;
-- the same text in both databases on 25 December 2026 (md5 of prosrc 1277ed1fbc29508c6607f94d540ccf56).
--
-- The app and the website work before and after this file. No existing row is touched.
-- Roll back: drop function customer_keep_create(text,text,text), customer_keep_open(text), customer_keep_drop(text);
--   drop table customer_keeps; the replacement in staff_customer_export the other way round. Riders then sign in as before.
-- Runs twice without harm. Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

create table if not exists public.customer_keeps (
  key_hash    text        primary key,
  customer_id text        not null references public.customers (id) on delete cascade,
  tok_md5     text        not null,
  site        text        not null default 'b' check (site in ('b', 'w')),
  created_at  timestamptz not null default now(),
  used_at     timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '400 days',
  prev_hash   text,
  prev_until  timestamptz
);
comment on table public.customer_keeps is
  'Sign-ins the sites'' servers keep: the SHA-256 of the key in a browser''s cookie, the account, and the md5 of its session token. No client reads or writes it; customer_keep_create / _open / _drop do (20261227110000).';
create index if not exists customer_keeps_customer_idx on public.customer_keeps (customer_id);
create index if not exists customer_keeps_prev_idx     on public.customer_keeps (prev_hash) where prev_hash is not null;
create index if not exists customer_keeps_expires_idx  on public.customer_keeps (expires_at);
alter table public.customer_keeps enable row level security;
revoke all on public.customer_keeps from public, anon, authenticated;
grant select, insert, update, delete on public.customer_keeps to service_role;

-- ── A new key, after a sign-in ─────────────────────────────────────────────────────────────────────────────────
create or replace function public.customer_keep_create(p_id text, p_token text, p_site text default 'b')
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $fn$
declare k text;
begin
  if p_id is null or length(coalesce(p_token, '')) < 16 or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  -- this account's keys an older sign-in left, and all but its nineteen latest (this one is the twentieth)
  delete from customer_keeps c where c.customer_id = p_id and (c.tok_md5 <> md5(p_token) or c.expires_at <= now());
  delete from customer_keeps c
   where c.key_hash = any (array(select x.key_hash from customer_keeps x where x.customer_id = p_id order by x.used_at desc, x.key_hash offset 19));
  -- a few old ones of anybody's. An array, so each list is read once: "in (select ... limit 10)" may be read again for
  -- every row and take more than ten. A row somebody else holds at this moment is left for the next time.
  delete from customer_keeps c
   where c.key_hash = any (array(select x.key_hash from customer_keeps x where x.expires_at <= now()
                                  order by x.expires_at limit 10 for update skip locked));
  delete from customer_keeps c
   where c.key_hash = any (array(select x.key_hash from customers a join customer_keeps x on x.customer_id = a.id
                                  where a.archived_at is not null or a.merged_into is not null limit 10 for update of x skip locked));
  k := encode(gen_random_bytes(32), 'hex');
  insert into customer_keeps (key_hash, customer_id, tok_md5, site)
  values (encode(sha256(convert_to(k, 'UTF8')), 'hex'), p_id, md5(p_token), case when p_site = 'w' then 'w' else 'b' end);
  return jsonb_build_object('ok', true, 'key', k);
end $fn$;

-- ── The key for the sign-in and the next key ───────────────────────────────────────────────────────────────────
create or replace function public.customer_keep_open(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $fn$
declare h text; r customer_keeps%rowtype; old boolean := false; k text; v_id text; v_name text; v_tok text;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  h := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  select * into r from customer_keeps where key_hash = h for update;
  if not found then
    -- the key before the present one, for two minutes: a second tab, or an answer that never arrived
    select * into r from customer_keeps where prev_hash = h and prev_until > now() for update;
    if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
    old := true;
  end if;
  select c.id, c.name, c.session_token into v_id, v_name, v_tok
    from customers c where c.id = r.customer_id and c.merged_into is null and c.archived_at is null;
  if v_id is null or coalesce(v_tok, '') = '' or md5(v_tok) <> r.tok_md5 or r.expires_at <= now() then
    delete from customer_keeps where key_hash = r.key_hash;
    return jsonb_build_object('ok', false, 'error', 'gone');
  end if;
  if not old and r.prev_until > now() then
    k := p_key; -- changed less than two minutes ago: this is the new one already
  else
    k := encode(sha256(convert_to(p_key || ':' || v_tok, 'UTF8')), 'hex');
  end if;
  update customer_keeps
     set key_hash   = encode(sha256(convert_to(k, 'UTF8')), 'hex'),
         prev_hash  = case when old or k = p_key then prev_hash else h end,
         prev_until = case when old or k = p_key then prev_until else now() + interval '2 minutes' end,
         used_at    = now(),
         expires_at = now() + interval '400 days'
   where key_hash = r.key_hash;
  return jsonb_build_object('ok', true, 'id', v_id, 'name', v_name, 'token', v_tok, 'key', k);
end $fn$;

-- ── Log out ────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.customer_keep_drop(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $fn$
declare h text;
begin
  if p_key ~ '^[0-9a-f]{64}$' then
    h := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
    delete from customer_keeps where key_hash = h or prev_hash = h;
  end if;
  return jsonb_build_object('ok', true); -- the same answer whether it was there or not
end $fn$;

revoke all on function public.customer_keep_create(text, text, text) from public, anon, authenticated;
revoke all on function public.customer_keep_open(text)               from public, anon, authenticated;
revoke all on function public.customer_keep_drop(text)               from public, anon, authenticated;
grant execute on function public.customer_keep_create(text, text, text) to anon, authenticated, service_role;
grant execute on function public.customer_keep_open(text)               to anon, authenticated, service_role;
grant execute on function public.customer_keep_drop(text)               to anon, authenticated, service_role;
grant execute on function public.customer_handoff_create(text, text)    to service_role;

-- ── An account's export leaves the hashes out ──────────────────────────────────────────────────────────────────
do $sub$
declare
  f   regprocedure := 'public.staff_customer_export(text)'::regprocedure;
  d   text := pg_get_functiondef('public.staff_customer_export(text)'::regprocedure);
  old text := $o$'customer_handoffs', 'push_outbox'$o$;
  new text := $n$'customer_handoffs', 'customer_keeps', 'push_outbox'$n$;
  n   int;
begin
  if position('''customer_keeps''' in d) > 0 then raise notice 'xp25_keep: % leaves customer_keeps out already', f; return; end if;
  n := (length(d) - length(replace(d, old, ''))) / length(old);
  if n <> 1 then raise exception 'xp25_keep: % holds the old list % times, expected 1', f, n; end if;
  execute replace(d, old, new);
end $sub$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227110000', 'xp25_keep') on conflict (version) do nothing;

do $chk$
declare f text;
begin
  foreach f in array array['public.customer_keep_create(text,text,text)', 'public.customer_keep_open(text)', 'public.customer_keep_drop(text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))
       or not has_function_privilege('anon', f, 'execute') or not has_function_privilege('authenticated', f, 'execute')
       or not has_function_privilege('service_role', f, 'execute') then
      raise exception 'xp25_keep: % lost its attributes or grants', f;
    end if;
  end loop;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('customer_keep_create', 'customer_keep_open', 'customer_keep_drop')) <> 3 then
    raise exception 'xp25_keep: a second function under one of the three names';
  end if;
  if has_table_privilege('anon', 'public.customer_keeps', 'select') or has_table_privilege('authenticated', 'public.customer_keeps', 'select')
     or has_table_privilege('anon', 'public.customer_keeps', 'insert') or has_table_privilege('authenticated', 'public.customer_keeps', 'insert')
     or not (select c.relrowsecurity from pg_class c where c.oid = 'public.customer_keeps'::regclass)
     or exists (select 1 from pg_policy where polrelid = 'public.customer_keeps'::regclass) then
    raise exception 'xp25_keep: customer_keeps is open to a client';
  end if;
  if not exists (select 1 from pg_proc p where p.oid = 'public.staff_customer_export(text)'::regprocedure and p.prosecdef
                   and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))
     or has_function_privilege('anon', 'public.staff_customer_export(text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_customer_export(text)', 'execute') then
    raise exception 'xp25_keep: staff_customer_export lost its attributes or grants';
  end if;
end $chk$;

commit;
notify pgrst, 'reload schema';

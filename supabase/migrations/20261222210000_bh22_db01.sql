-- ============================================================================
-- Full review 2026-12-22 (bh22), database fixes, package db01 (staging, then production).
--
-- sql00-1  A first-names-only desk account (staff.pii_min) could still join the private live topic 'staff-ref',
--          where _staff_ref_broadcast sends riders' full name, email, phone and birth date (and session notes,
--          crew, found items). The policy "staff hear staff-ref" on realtime.messages asked only is_staff(). Now it
--          also refuses an account whose _staff_pii_min() is true. That desk keeps working: the app already falls
--          back to its timed reads when the join is refused (setupRefRealtime backs off, _refLive stays false).
-- perf-db-12  vl_receipts_staff_read called is_staff() bare, once per row: now (select is_staff()), once per
--          statement, as every other policy. "staff read flags" on customer_flags was already altered by
--          20260924230500_db_hygiene; it is altered again here so both are sure (no change where already right).
-- app63-1  Ambassadors is an admin-only section (staff_ambassador_set answers admin_only), but the tables let any
--          staff account UPDATE ambassadors and INSERT / UPDATE ambassador_redemptions. The three write policies
--          now ask is_admin(). Reading is unchanged. The app writes them only from the admin-only section
--          (staff notes, a reward's status), so nothing changes for it.
-- app41-1 / sql01-1 / sql16-3  Learn-to-ride asked only is_staff() where its Community twins ask the Community
--          section's edit right. Now:
--          * staff_learn_schedule, staff_learn_decide and staff_learn_ask_changes ask _staff_mod('community', true)
--            (one line after the staff check, patched in place; staff_learn_new_password already has the temporary
--            password rule from 20261119000300).
--          * the policy "staff update learn applications" asks the same right, as "staff update applications" on
--            community_applications does since 20261119000300.
--          * the table-wide UPDATE grant on learn_applications becomes a column grant for what the app writes
--            directly: priority, hidden_at, hidden_by. customer_id, existing_account, status and lesson_at change
--            only through the functions, so a hand-made update can no longer point a sign-up at another account
--            and then ask staff_learn_new_password for its password.
-- sql01-4  staff_community_approve linked an application with no account of its own to the oldest account on the
--          same phone, whatever that account's email. Families and staff share phones: the phone match now counts
--          only when that account has no email or the same one, as staff_learn_schedule since 20261119000300.
--          Otherwise the applicant gets an account of their own. No rows changed.
-- sql01-2  customer_login read its wrong-password counters without a lock and wrote count + 1, so parallel wrong
--          guesses shared one count. Now one try at a time per identifier (a transaction advisory lock taken before
--          the lock check), and both counters (what was typed, and each account tried) add one inside the upsert
--          itself (l.fails + 1), as staff_check_operator_pin does. Same limits: 8 tries, 15 minutes, a day's rest
--          starts again from one.
-- perf-db-6  customer_login and customer_oauth_login rewrote the customers row on every sign-in even when the
--          token did not change: every customers trigger ran and the row was sent again to every staff device
--          (zz_sync_touch). Now the row is written only when the token is new. The sign-in line in the account's
--          activity came from that write (_cact_row), so when nothing is written the function adds the same line
--          itself (_cact_add, same 30-minute rule, same request test, never in a staff session, never in the way).
-- perf-db-3  Sign-in, "account exists" and the desk's phone lookup scanned the whole customers table. Indexes on
--          the phone's digits (both spellings the functions use: phone, and coalesce(phone, '')), on lower(email)
--          (only when no index on it exists already: customers_email_lower_uniq may be there from the base schema)
--          and on lower(apple_email). customer_exists asks the email and the phone separately so each can use its
--          index; same arguments, same answer.
-- security-posture-2  The rider's session token never changes on sign-out. New customer_sign_out_all(p_id,
--          p_token): checks the token, gives the account a new one and returns it ({ok, session_token}), so every
--          other device is signed out. Additive: nothing calls it until the app adds "Sign out of all devices".
--          An expiry date for tokens and storing a hash of the token are NOT in this file (owner decision: riders
--          would be signed out after the period; _cust_token_ok is read by every customer function).
-- perf-db-4  Nothing here. 81 triggers on queue_entries is a real structural cost with no slow action shown;
--          folding them needs a measurement on staging first (EXPLAIN ANALYZE of one booking insert).
--
-- Functions changed, all patched IN PLACE from the live definition (pg_get_functiondef + replace, each old text must
-- occur exactly once, a re-run sees the mark (20261222210000) and does nothing), so every earlier patch stays and
-- SECURITY DEFINER, search_path and grants are kept:
--   customer_login(text,text)            20260930180000 + 20261005210100
--   customer_oauth_login(text)           20260930160000
--   customer_exists(text,text)           20261111235000
--   staff_learn_schedule(uuid,timestamptz,text,text)  20260930170000 + 20261004145000 + 20261005210100 + 20261119000300
--   staff_learn_decide(uuid,text,text)   20260928210000
--   staff_learn_ask_changes(uuid,text[],text,text)    20260930190000 + 20261007223000 + 20261011120000
--   staff_community_approve(uuid,text,boolean)        20260930160000 + later patches up to 20261119000300
-- New: customer_sign_out_all(text,text).
--
-- The app (not needed for this file to be safe; the server is backward compatible with the app now live):
--   * My Account: a "Sign out of all devices" row calling customer_sign_out_all(p_id, p_token), then doLogout()
--     (or keep this device signed in by storing the returned session_token).
--   * setupRefRealtime: skip the 'staff-ref' join when S._piiMin (the join is refused now; it only saves the retries).
--
-- Rollback: remove the lines marked (20261222210000) from the patched functions (pg_get_functiondef + replace) or
--   re-run them from the files above; re-create the policies as in 20260921160000 (staff-ref), 20260924180000
--   (ambassadors), 20260928210000 (learn); grant update on public.learn_applications to authenticated;
--   drop function public.customer_sign_out_all(text,text); drop the four customers_* indexes made here.
-- Data: none changed. Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- review 2026-12-24: an earlier file run in the same SQL editor session may have left pg_temp._once in another
-- shape (64 older files make the three-argument one): two shapes make every three-argument call "not unique"
drop function if exists pg_temp._once(text, text, text);
drop function if exists pg_temp._once(text, text, text, integer);
create or replace function pg_temp._once(src text, a text, b text, n integer default 1) returns text
language plpgsql as $f$
declare c integer := (length(src) - length(replace(src, a, ''))) / greatest(length(a), 1);
begin
  if c <> n then raise exception 'bh22_db01: expected % of [%], found %', n, left(a, 90), c; end if;
  return replace(src, a, b);
end $f$;

-- ── 1. sql00-1: a first-names-only desk does not hear staff-ref ─────────────────────────────────────────────────
drop policy if exists "staff hear staff-ref" on realtime.messages;
create policy "staff hear staff-ref" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'staff-ref'
    and (select public.is_staff())
    and not (select public._staff_pii_min())   -- full names, phones and emails travel here (20261222210000)
  );

-- ── 2. perf-db-12: is_staff() once per statement ────────────────────────────────────────────────────────────────
alter policy vl_receipts_staff_read on public.vl_receipts using ((select public.is_staff()));
alter policy "staff read flags" on public.customer_flags using ((select public.is_staff()));

-- ── 3. app63-1: ambassadors and their rewards are written by admins only ────────────────────────────────────────
drop policy if exists "ambassadors staff update" on public.ambassadors;
create policy "ambassadors staff update" on public.ambassadors for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "amb redemptions staff insert" on public.ambassador_redemptions;
create policy "amb redemptions staff insert" on public.ambassador_redemptions for insert to authenticated
  with check ((select public.is_admin()));
drop policy if exists "amb redemptions staff update" on public.ambassador_redemptions;
create policy "amb redemptions staff update" on public.ambassador_redemptions for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ── 4. app41-1 / sql01-1 / sql16-3: learn-to-ride asks the Community section's edit right ───────────────────────
do $learn$
declare f text; d text; old text;
begin
  old := $o$  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;$o$ || E'\n';
  foreach f in array array['public.staff_learn_schedule(uuid,timestamp with time zone,text,text)',
                           'public.staff_learn_decide(uuid,text,text)',
                           'public.staff_learn_ask_changes(uuid,text[],text,text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('(20261222210000)' in d) > 0 then raise notice '% already asks the section''s right', f; continue; end if;
    d := pg_temp._once(d, old, old ||
$g$  if not _staff_mod('community', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- the Community section's edit right, as the community twins (full review 2026-12-22 sql01-1) (20261222210000)$g$ || E'\n');
    execute d;
  end loop;
end $learn$;

drop policy if exists "staff update learn applications" on public.learn_applications;
create policy "staff update learn applications" on public.learn_applications for update to authenticated
  using ((select public._staff_mod('community', true))) with check ((select public._staff_mod('community', true)));

-- What the app writes directly, and nothing else: the account link, the status and the lesson go through the functions.
revoke update on public.learn_applications from authenticated;
grant update (priority, hidden_at, hidden_by) on public.learn_applications to authenticated;

-- ── 5. sql01-4 staff_community_approve: a shared phone links only an account with no email or the same one ──────
do $ca$
declare d text;
begin
  d := pg_get_functiondef('public.staff_community_approve(uuid,text,boolean)'::regprocedure);
  if position('(20261222210000)' in d) > 0 then raise notice 'staff_community_approve already checks the email'; return; end if;
  d := pg_temp._once(d,
$a$= v_digits
     order by (merged_into is null) desc, created_at limit 1;
$a$,
$b$= v_digits
       /* the phone alone is another person's when that account has another email (a family phone; staff may share a
          phone too): then the applicant gets an account of their own, as staff_learn_schedule
          (full review 2026-12-22 sql01-4) (20261222210000) */
       and (coalesce(btrim(email), '') = '' or lower(btrim(email)) = lower(btrim(coalesce(a.email, ''))))
     order by (merged_into is null) desc, created_at limit 1;
$b$);
  execute d;
end $ca$;

-- ── 6. sql01-2 / perf-db-6 customer_login: tries counted one at a time; the row written only for a new token ────
do $cl$
declare d text;
begin
  d := pg_get_functiondef('public.customer_login(text,text)'::regprocedure);
  if position('(20261222210000)' in d) > 0 then raise notice 'customer_login already patched'; return; end if;
  d := pg_temp._once(d,
$a$  select * into thr from login_throttle where identifier = k;
$a$,
$b$  /* one try at a time for what was typed, so wrong guesses sent together are each counted and the lock below is
     read after the tries before it (full review 2026-12-22 sql01-2) (20261222210000) */
  perform pg_advisory_xact_lock(hashtextextended('login:' || k, 0));
  select * into thr from login_throttle where identifier = k;
$b$);
  d := pg_temp._once(d,
$a$    nfails := (case when (thr.locked_until is not null and thr.locked_until <= now())
                      or thr.updated_at < now() - interval '1 day' then 0
                    else coalesce(thr.fails, 0) end) + 1;
    insert into login_throttle(identifier, fails, locked_until, updated_at)
      values (k, nfails, case when nfails >= 8 then now() + interval '15 minutes' else null end, now())
      on conflict (identifier) do update set fails = excluded.fails, locked_until = excluded.locked_until, updated_at = excluded.updated_at;
$a$,
$b$    /* the count is added inside the write, never from a copy read earlier (sql01-2) */
    insert into login_throttle as l (identifier, fails, locked_until, updated_at)
      values (k, 1, null, now())
      on conflict (identifier) do update
        set fails = case when (l.locked_until is not null and l.locked_until <= now())
                           or l.updated_at < now() - interval '1 day' then 1
                         else coalesce(l.fails, 0) + 1 end,
            locked_until = case when (case when (l.locked_until is not null and l.locked_until <= now())
                                             or l.updated_at < now() - interval '1 day' then 1
                                           else coalesce(l.fails, 0) + 1 end) >= 8
                                then now() + interval '15 minutes' else null end,
            updated_at = now();
$b$);
  d := pg_temp._once(d,
$a$      select * into athr from login_throttle where identifier = 'acct:' || aid;
      nfails := (case when (athr.locked_until is not null and athr.locked_until <= now())
                        or athr.updated_at < now() - interval '1 day' then 0
                      else coalesce(athr.fails, 0) end) + 1;
      insert into login_throttle(identifier, fails, locked_until, updated_at)
        values ('acct:' || aid, nfails, case when nfails >= 8 then now() + interval '15 minutes' else null end, now())
        on conflict (identifier) do update set fails = excluded.fails, locked_until = excluded.locked_until, updated_at = excluded.updated_at;
$a$,
$b$      insert into login_throttle as l (identifier, fails, locked_until, updated_at)
        values ('acct:' || aid, 1, null, now())
        on conflict (identifier) do update
          set fails = case when (l.locked_until is not null and l.locked_until <= now())
                             or l.updated_at < now() - interval '1 day' then 1
                           else coalesce(l.fails, 0) + 1 end,
              locked_until = case when (case when (l.locked_until is not null and l.locked_until <= now())
                                               or l.updated_at < now() - interval '1 day' then 1
                                             else coalesce(l.fails, 0) + 1 end) >= 8
                                  then now() + interval '15 minutes' else null end,
              updated_at = now();
$b$);
  d := pg_temp._once(d,
$a$  tok := coalesce(nullif(r.session_token,''), encode(gen_random_bytes(24), 'hex'));
  update customers set session_token = tok where customers.id = r.id;
$a$,
$b$  tok := coalesce(nullif(r.session_token,''), encode(gen_random_bytes(24), 'hex'));
  /* the row is written only for a new token: an unchanged one ran every customers trigger and sent the row to every
     staff device again. The sign-in line that write gave the account's activity (_cact_row) is added here instead,
     under the same test (full review 2026-12-22 perf-db-6) (20261222210000) */
  if r.session_token is distinct from tok then
    update customers set session_token = tok where customers.id = r.id;
  elsif substring(coalesce(current_setting('request.path', true), '') from '/rpc/([A-Za-z0-9_]+)$') = 'customer_login'
        and not (select is_staff()) then
    begin
      perform _cact_add(r.id, r.name, 'signin', '{}'::jsonb, r.id);
    exception when others then null;
    end;
  end if;
$b$);
  execute d;
end $cl$;

do $ol$
declare d text;
begin
  d := pg_get_functiondef('public.customer_oauth_login(text)'::regprocedure);
  if position('(20261222210000)' in d) > 0 then raise notice 'customer_oauth_login already patched'; return; end if;
  d := pg_temp._once(d,
$a$    tok := coalesce(nullif(r.session_token,''), encode(gen_random_bytes(24),'hex'));
    update customers set session_token = tok where customers.id = r.id;
$a$,
$b$    tok := coalesce(nullif(r.session_token,''), encode(gen_random_bytes(24),'hex'));
    /* written only for a new token; the sign-in line is added here when nothing is written, as customer_login
       (full review 2026-12-22 perf-db-6) (20261222210000) */
    if r.session_token is distinct from tok then
      update customers set session_token = tok where customers.id = r.id;
    elsif substring(coalesce(current_setting('request.path', true), '') from '/rpc/([A-Za-z0-9_]+)$') = 'customer_oauth_login'
          and not (select is_staff()) then
      begin
        perform _cact_add(r.id, r.name, 'signin', jsonb_build_object('google', true), r.id);
      exception when others then null;
      end;
    end if;
$b$);
  execute d;
end $ol$;

-- ── 7. perf-db-3: sign-in and "account exists" by index ─────────────────────────────────────────────────────────
-- Both spellings the functions compare: customer_login and _phone_main use phone, the rest coalesce(phone, '').
create index if not exists customers_phone_digits_idx
  on public.customers ((regexp_replace(phone, '\D', '', 'g')));
create index if not exists customers_phone_digits0_idx
  on public.customers ((regexp_replace(coalesce(phone, ''), '\D', '', 'g')));
create index if not exists customers_apple_email_lower_idx
  on public.customers ((lower(apple_email))) where apple_email is not null;
do $ix$
begin
  -- customers_email_lower_uniq (named by 20261102180000) is in no migration: made only when no index on lower(email) exists
  if not exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'customers'
                    and indexdef ilike '%(lower(email))%') then
    create index if not exists customers_email_lower_idx on public.customers ((lower(email)));
  end if;
end $ix$;

do $ce$
declare d text;
begin
  d := pg_get_functiondef('public.customer_exists(text,text)'::regprocedure);
  if position('(20261222210000)' in d) > 0 then raise notice 'customer_exists already patched'; return; end if;
  d := pg_temp._once(d,
$a$  return exists(select 1 from customers
    where (coalesce(p_email,'')<>'' and (lower(email)=lower(p_email) or lower(apple_email)=lower(p_email)))
       -- by the number's digits, as customer_signup refuses it and customer_login finds it (bug hunt 2026-11-11, sql04-3)
       or (regexp_replace(coalesce(p_phone,''), '\D', '', 'g') <> ''
           and regexp_replace(coalesce(phone,''), '\D', '', 'g') = regexp_replace(p_phone, '\D', '', 'g')));
$a$,
$b$  -- the email and the number are asked separately, so each reads its index (full review 2026-12-22 perf-db-3) (20261222210000)
  return (coalesce(p_email,'')<>''
          and exists(select 1 from customers where lower(email)=lower(p_email) or lower(apple_email)=lower(p_email)))
       -- by the number's digits, as customer_signup refuses it and customer_login finds it (bug hunt 2026-11-11, sql04-3)
      or (regexp_replace(coalesce(p_phone,''), '\D', '', 'g') <> ''
          and exists(select 1 from customers
                      where regexp_replace(coalesce(phone,''), '\D', '', 'g') = regexp_replace(p_phone, '\D', '', 'g')));
$b$);
  execute d;
end $ce$;

-- ── 8. security-posture-2: sign out of every device ─────────────────────────────────────────────────────────────
-- The account gets a new token, so the old one (on every device, this one included) opens nothing. The new token is
-- returned to the caller, who has just proved the old one: the app may keep this device signed in with it, or sign out.
create or replace function public.customer_sign_out_all(p_id text, p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $fn$
declare tok text;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  tok := encode(gen_random_bytes(24), 'hex');
  update customers set session_token = tok where id = p_id;
  return jsonb_build_object('ok', true, 'session_token', tok);
end $fn$;
revoke all on function public.customer_sign_out_all(text, text) from public;
grant execute on function public.customer_sign_out_all(text, text) to anon, authenticated;

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  if exists (select 1 from pg_proc p
              where p.oid in ('public.customer_login(text,text)'::regprocedure,
                              'public.customer_oauth_login(text)'::regprocedure,
                              'public.customer_exists(text,text)'::regprocedure,
                              'public.customer_sign_out_all(text,text)'::regprocedure,
                              'public.staff_learn_schedule(uuid,timestamp with time zone,text,text)'::regprocedure,
                              'public.staff_learn_decide(uuid,text,text)'::regprocedure,
                              'public.staff_learn_ask_changes(uuid,text[],text,text)'::regprocedure,
                              'public.staff_community_approve(uuid,text,boolean)'::regprocedure)
                and not (p.prosecdef and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))) then
    raise exception 'bh22_db01: a function lost SECURITY DEFINER or its search_path';
  end if;
  foreach f in array array['public.customer_login(text,text)', 'public.customer_oauth_login(text)',
                           'public.customer_exists(text,text)',
                           'public.staff_learn_schedule(uuid,timestamp with time zone,text,text)',
                           'public.staff_learn_decide(uuid,text,text)',
                           'public.staff_learn_ask_changes(uuid,text[],text,text)',
                           'public.staff_community_approve(uuid,text,boolean)'] loop
    if position('(20261222210000)' in pg_get_functiondef(f::regprocedure)) = 0 then
      raise exception 'bh22_db01: % is not patched', f;
    end if;
  end loop;
  if not has_function_privilege('anon', 'public.customer_login(text,text)', 'execute')
     or not has_function_privilege('anon', 'public.customer_exists(text,text)', 'execute')
     or not has_function_privilege('anon', 'public.customer_sign_out_all(text,text)', 'execute')
     or has_function_privilege('anon', 'public.staff_learn_schedule(uuid,timestamp with time zone,text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_learn_schedule(uuid,timestamp with time zone,text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_learn_decide(uuid,text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_learn_ask_changes(uuid,text[],text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_community_approve(uuid,text,boolean)', 'execute') then
    raise exception 'bh22_db01: a grant changed';
  end if;
  if has_table_privilege('authenticated', 'public.learn_applications', 'update')
     or not has_column_privilege('authenticated', 'public.learn_applications', 'priority', 'update')
     or not has_column_privilege('authenticated', 'public.learn_applications', 'hidden_at', 'update')
     or has_column_privilege('authenticated', 'public.learn_applications', 'customer_id', 'update')
     or has_column_privilege('authenticated', 'public.learn_applications', 'status', 'update') then
    raise exception 'bh22_db01: learn_applications update grants are not as written';
  end if;
  if (select count(*) from pg_policies
       where (schemaname, tablename, policyname) in (('public', 'ambassadors', 'ambassadors staff update'),
                                                     ('public', 'ambassador_redemptions', 'amb redemptions staff insert'),
                                                     ('public', 'ambassador_redemptions', 'amb redemptions staff update'))
         and coalesce(qual, '') || coalesce(with_check, '') like '%is_admin()%'
         and coalesce(qual, '') || coalesce(with_check, '') not like '%is_staff()%') <> 3
     or not exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages'
                       and policyname = 'staff hear staff-ref' and qual like '%_staff_pii_min()%')
     or not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'learn_applications'
                       and policyname = 'staff update learn applications' and qual like '%_staff_mod(%')
     or exists (select 1 from pg_policies where schemaname = 'public'
                   and (tablename, policyname) in (('vl_receipts', 'vl_receipts_staff_read'), ('customer_flags', 'staff read flags'))
                   and qual not ilike '%select%is_staff()%') then
    raise exception 'bh22_db01: a policy is not as written';
  end if;
end $chk$;

-- review 2026-12-24: the four-argument helper does not stay behind for the next file of this session
drop function if exists pg_temp._once(text, text, text, integer);

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222210000', 'bh22_db01')
on conflict (version) do nothing;

commit;

-- review 2026-12-24: a function was added or changed its arguments: the API re-reads the functions
notify pgrst, 'reload schema';

-- check: select p.proname, p.prosecdef, p.proconfig, position('(20261222210000)' in pg_get_functiondef(p.oid)) > 0 as marked
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname in ('customer_login', 'customer_oauth_login', 'customer_exists',
--        'customer_sign_out_all', 'staff_learn_schedule', 'staff_learn_decide', 'staff_learn_ask_changes',
--        'staff_community_approve') order by 1;
-- check: select schemaname, tablename, policyname, qual, with_check from pg_policies
--  where policyname in ('staff hear staff-ref', 'vl_receipts_staff_read', 'staff read flags', 'ambassadors staff update',
--        'amb redemptions staff insert', 'amb redemptions staff update', 'staff update learn applications') order by 2, 3;
-- check: select indexname, indexdef from pg_indexes where schemaname = 'public' and tablename = 'customers' order by 1;
-- check (sql01-4, how many open applications could have met the phone match): select count(*) from community_applications
--  where customer_id is null and status = 'pending';

-- ============================================================================
-- Full review 2026-12-22 (bh22), database fixes, package db02 (staging, then production).
--
-- sql01-3  community_fix_submit refused bike type 'Own' (bike owner), which the application form has accepted
--          since 20261002180000 and staff can ask to be fixed. It accepts Road / Hybrid / Mountain / Own now.
-- app42-4  customer_change_password read its wrong-password count before it took the account's row lock, so wrong
--          guesses sent together all read the same count and the 5-try lock came late or never. The account row is
--          locked first now and the count (and the LOCKED test) is read under that lock. Same limits, same answers.
-- security-posture-1  Password hashes were written at bcrypt cost 10 by sign-up and the temporary password and at
--          pgcrypto's default (6) everywhere else. Every public function that calls gen_salt('bf') is rewritten in
--          place to gen_salt('bf', 10) (on this date: customer_change_password, customer_set_own_password,
--          customer_fix_save, customer_login, staff_community_new_password, staff_learn_new_password,
--          staff_community_approve, staff_learn_schedule, staff_invite, staff_reset_password, vendor_login,
--          vendor_set_password, fnb_set_password, staff_vendor_user_add / _reset, staff_fnb_user_add / _reset; the
--          loop takes whatever the database holds, so staging-only functions are covered there too). The operator
--          PIN (cost 8, four digits behind its own throttle) is left alone. customer_login also writes a rider's
--          bcrypt hash again at cost 10 the first time they sign in with a hash below 10: mm.temp_pwd is set for
--          that one write so customers_pwd_changed does not clear must_change_pwd (a temporary password stays
--          temporary), and the owner's own copy (customer_owner_pwd) follows the hash. Passwords are not changed.
-- sql02-4  _pin_ok found the operator on the team list by exact name and, finding nobody, fell back to "the
--          account's own name" compared case-blind: 'ahmed' for the team member 'Ahmed' skipped Ahmed's PIN. The
--          team list is matched case-blind now (exact spelling first), so that name needs the PIN, and the approval
--          must be the one given to that team member.
-- sql02-2  staff_purge_session checked bookings, till lines and registrations only, then deleted the session: rows
--          in tables that reference sessions ON DELETE CASCADE (volunteer shifts, ratings, feedback, crew, partners,
--          Saturday code rides, farm codes, bus documents, ride targets, open reminders ...) went with it. It now
--          answers IN_USE when any table whose foreign key to sessions.id would erase rows (CASCADE) or refuse the
--          delete (NO ACTION / RESTRICT) holds a row for the session; the list is read from pg_constraint, so a
--          table added later is covered. SET NULL links (the rows stay) do not block, as before.
-- sql02-1  staff_rider_party_move asked only is_staff(): the view-only Owner or an account with no Bookings edit
--          right could move a party and its bookings to another night. It asks _staff_mod('sessions', true) now, as
--          staff_move_session does. The form that calls it is in Bookings and is already for editors.
-- sql03-5  staff_monthly_totals (Analytics > Months) asked only is_staff(). It also asks Analytics' view right now
--          (_staff_mod('analytics', false)); only the Analytics tab calls it.
-- app39-1  customer_community_apply wrote a re-submission on the applicant's pending application even when staff
--          had merged that one away (staff_app_merge leaves it pending, hidden, merged_into set), so staff never saw
--          the new answers. It now prefers an application that is not merged, follows merged_into to the kept one,
--          and writes there while it is still pending (the kept application takes the calling account, as every
--          re-submission does); when the kept one is already decided, a new application is made.
--          NOT done: learn_apply / customer_learn_apply have the same lookup on learn_applications (see the notes).
-- perf-db-7  _purge_old now trims hub_open_log (one row per Community tab open) after 13 months
--          (settings key retention.hub_open_log, months, as the other keys), with its count in the dry run and in
--          the answer (new key 'hub_open_log'). The other event tables are left for the owner to give a period.
-- sql03-1  _purge_old's anonymise step left the person's data in three tables keyed by customer_id. For the
--          accounts it anonymises it now also empties customer_flags.changes (old/new name, phone, email, emergency
--          contacts) and deletes their site_messages and ambassadors rows (name, phone, message; an ambassador row
--          cannot be blanked: phone is NOT NULL with a format check; its redemptions go with it). This runs only
--          when an admin has set retention.anon_years, as before; this file itself deletes nothing.
-- sql03-7  staff_last_seen groups every sign-in line for each 1,000-row page the desk reads. A partial index on
--          customer_activity (customer_id, at desc) where action = 'signin' lets each run read the sign-ins in
--          order from the index. The function is not changed (same rows, same shape).
-- sql03-3  Daily close-out: a session row's 'fares' counted the ride price only and counted bank transfers, while
--          the totals above it (_mt_core rev_rides) count price plus add-ons and leave transfers out (except the
--          KAUST bus). The row now uses _mt_core's sum, so the rows add up to the total. Stored snapshots are not
--          rewritten; a close-out made from now on uses the new sum.
--
-- Functions changed. All but one are patched IN PLACE from the live definition (pg_get_functiondef + replace; each
-- old text must occur exactly once or the file stops; a re-run finds the new text and does nothing), so every
-- earlier patch, SECURITY DEFINER, search_path, volatility and grants are kept:
--   community_fix_submit(text,jsonb)             20260930200000 + 20261004140000 + 20261007223000
--   customer_change_password(text,text,text,text) 20261004100000 + 20261111130000
--   customer_login(text,text)                    20260930180000 + 20261005210100 (+ 20261222210000 bh22_db01)
--   _pin_ok(text,text)                           20261004100000 + 20261009163000
--   staff_rider_party_move(bigint,text)          20261005210200 + four later patches
--   staff_monthly_totals(date,date)              20261009180000
--   customer_community_apply(text,text,jsonb)    20261025210000 + later patches up to 20261119000200
--   _purge_old(boolean)                          20261028120200 + later patches up to 20261218190000
--   _report_snapshot_data(text,date,date)        20261028140000
--   every public function holding gen_salt('bf') (security-posture-1)
-- Rebuilt whole (never patched since): staff_purge_session(text,text,text) from 20261004120000.
-- New index: customer_activity_signin_idx.
--
-- Rollback idea: the functions come back by re-running the files named above (or the reverse replace of each
-- step); drop index if exists public.customer_activity_signin_idx. Hashes already written at cost 10 stay valid.
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- One exact-text replacement in a function's live definition. Already there: nothing. Not exactly once: stop.
create or replace function pg_temp._bh22_sub(p_fn regprocedure, p_old text, p_new text)
returns void language plpgsql as $h$
declare d text := pg_get_functiondef(p_fn); n int;
begin
  if position(p_new in d) > 0 then
    raise notice 'bh22_db02: % already has: %', p_fn, left(btrim(p_new), 60);
    return;
  end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then
    raise exception 'bh22_db02: % holds the old text % times, expected once: %', p_fn, n, left(btrim(p_old), 90);
  end if;
  execute replace(d, p_old, p_new);
end $h$;

-- ── 1. sql01-3 community_fix_submit: the bike owner's answer is accepted ─────────────────────────────────────
select pg_temp._bh22_sub('public.community_fix_submit(text,jsonb)',
$o$v_type not in ('Road', 'Hybrid', 'Mountain') then$o$,
$n$v_type not in ('Road', 'Hybrid', 'Mountain', 'Own') then  /* Own: a bike owner, as the form (bh22 sql01-3) */$n$);

-- ── 2. app42-4 customer_change_password: the tries are read under the account's row lock ─────────────────────
select pg_temp._bh22_sub('public.customer_change_password(text,text,text,text)',
$o$  select * into thr from login_throttle where identifier = ident;
  if thr.locked_until is not null and thr.locked_until > now() then
    raise exception 'LOCKED' using errcode = 'P0001';
  end if;
  select * into c from customers where id = p_id for update;
$o$,
$n$  /* the account row is locked first and the tries are read under that lock: guesses sent together each see the
     count the one before them wrote (full review 2026-12-22 app42-4) (20261222210100) */
  select * into c from customers where id = p_id for update;
  select * into thr from login_throttle where identifier = ident;
  if thr.locked_until is not null and thr.locked_until > now() then
    raise exception 'LOCKED' using errcode = 'P0001';
  end if;
$n$);

-- ── 3. security-posture-1: every password hash is written at bcrypt cost 10 ──────────────────────────────────
-- 3a. customer_login: a hash below cost 10 is written again at 10 with the password just checked.
select pg_temp._bh22_sub('public.customer_login(text,text)',
$o$  if left(r.password_hash, 7) = 'sha256:' then
$o$,
$n$  /* a bcrypt hash below cost 10 is written again at 10 with the password just checked. mm.temp_pwd keeps
     customers_pwd_changed from clearing must_change_pwd (a temporary password stays temporary); the owner's own
     copy follows the hash (full review 2026-12-22 security-posture-1) (20261222210100) */
  if left(r.password_hash, 2) = '$2' and substr(r.password_hash, 5, 2) ~ '^0[4-9]$' then
    declare nh text := crypt(p_pwd, gen_salt('bf', 10));
    begin
      perform set_config('mm.temp_pwd', '1', true);
      update customer_owner_pwd o set pwd_hash = nh where o.customer_id = r.id and o.pwd_hash = r.password_hash;
      update customers set password_hash = nh where customers.id = r.id;
      perform set_config('mm.temp_pwd', '', true);
    end;
  end if;
  if left(r.password_hash, 7) = 'sha256:' then
$n$);

-- 3b. Every public function that hashes at the default cost.
do $gs$
declare f record; d text; n int := 0;
begin
  for f in
    select p.oid, p.oid::regprocedure::text as sig, p.prosecdef, p.proconfig, p.proacl, p.provolatile
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
       and position($s$gen_salt('bf')$s$ in p.prosrc) > 0
     order by 2
  loop
    d := pg_get_functiondef(f.oid);
    execute replace(d, $s$gen_salt('bf')$s$, $s$gen_salt('bf', 10)$s$);
    -- the same function in every other way
    if not exists (select 1 from pg_proc p where p.oid = f.oid
                     and p.prosecdef = f.prosecdef and p.proconfig is not distinct from f.proconfig
                     and p.proacl is not distinct from f.proacl and p.provolatile = f.provolatile) then
      raise exception 'bh22_db02: % changed its attributes or grants', f.sig;
    end if;
    n := n + 1;
    raise notice 'bh22_db02: bcrypt cost 10 in %', f.sig;
  end loop;
  raise notice 'bh22_db02: % function(s) moved to bcrypt cost 10', n;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
              and position($s$gen_salt('bf')$s$ in p.prosrc) > 0) then
    raise exception 'bh22_db02: a function still hashes at the default cost';
  end if;
end $gs$;

-- ── 4. sql02-4 _pin_ok: the team list is matched case-blind, so another spelling needs the same PIN ──────────
select pg_temp._bh22_sub('public._pin_ok(text,text)',
$o$  select true, t.pin_hash into listed, h from team_members t where t.name = op limit 1;
$o$,
$n$  /* case-blind, the exact spelling first: 'ahmed' is the team member 'Ahmed' and needs that PIN, where it fell
     to the account's own name below and passed with none (full review 2026-12-22 sql02-4) (20261222210100) */
  select true, t.pin_hash, t.name into listed, h, own from team_members t
   where lower(btrim(t.name)) = lower(op)
   order by (t.name = op) desc, (t.pin_hash is not null) desc, t.name limit 1;
$n$);
select pg_temp._bh22_sub('public._pin_ok(text,text)',
$o$where token = p_approval and user_id = auth.uid() and op_name = op and expires_at >= now());$o$,
$n$where token = p_approval and user_id = auth.uid() and op_name = own /* the team member found (sql02-4) */ and expires_at >= now());$n$);

-- ── 5. sql02-2 staff_purge_session: nothing that hangs on the session is erased with it ──────────────────────
-- Copied from 20261004120000_staff_security_oct4.sql (the only definition); the loop is the change.
create or replace function public.staff_purge_session(p_id text, p_op text default null, p_approval text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare s sessions%rowtype; fk record; hit boolean;
begin
  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if not _pin_ok_strict(p_op, p_approval) then raise exception 'PIN_REQUIRED' using errcode = '42501'; end if;
  select * into s from sessions where id = p_id for update;
  if s.id is null then return jsonb_build_object('ok', true, 'purged', false, 'reason', 'NOT_FOUND'); end if;
  -- restored meanwhile: left alone
  if s.status is distinct from 'deleted' then return jsonb_build_object('ok', true, 'purged', false, 'reason', 'NOT_DELETED'); end if;
  -- any row naming the session, cancelled ones included, keeps it in Deleted Sessions
  if exists (select 1 from queue_entries where session_id = p_id)
     or exists (select 1 from cashier_sales where session_id = p_id)
     or exists (select 1 from rider_registrations where session_id = p_id) then
    return jsonb_build_object('ok', true, 'purged', false, 'reason', 'IN_USE');
  end if;
  -- So does a row the delete would erase (a foreign key to sessions.id ON DELETE CASCADE: volunteer shifts,
  -- ratings, feedback, crew, partners, code rides ...) or that would refuse it (NO ACTION / RESTRICT). Read from
  -- the catalogue, so a table added later is covered. A SET NULL link keeps its row and does not hold the
  -- session (full review 2026-12-22 sql02-2) (20261222210100).
  for fk in
    select c.conrelid::regclass::text as tbl, a.attname as col
      from pg_constraint c
      join pg_attribute a  on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      join pg_attribute ra on ra.attrelid = c.confrelid and ra.attnum = c.confkey[1]
     where c.contype = 'f' and c.confrelid = 'public.sessions'::regclass
       and cardinality(c.conkey) = 1 and ra.attname = 'id'
       and c.confdeltype in ('c', 'a', 'r')
     order by 1
  loop
    execute format('select exists (select 1 from %s where %I = $1)', fk.tbl, fk.col) into hit using p_id;
    if hit then
      return jsonb_build_object('ok', true, 'purged', false, 'reason', 'IN_USE', 'in', fk.tbl);
    end if;
  end loop;
  delete from sessions where id = p_id;
  return jsonb_build_object('ok', true, 'purged', true, 'id', p_id);
end $function$;
revoke all on function public.staff_purge_session(text, text, text) from public, anon;
grant execute on function public.staff_purge_session(text, text, text) to authenticated;

-- ── 6. sql02-1 staff_rider_party_move: the Bookings edit right, as staff_move_session ────────────────────────
select pg_temp._bh22_sub('public.staff_rider_party_move(bigint,text)',
$o$  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
$o$,
$n$  if not _staff_mod('sessions', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- Sessions' edit right, as staff_move_session (bh22 sql02-1) (20261222210100)
$n$);

-- ── 7. sql03-5 staff_monthly_totals: Analytics' view right ───────────────────────────────────────────────────
select pg_temp._bh22_sub('public.staff_monthly_totals(date,date)',
$o$  if not coalesce((select is_staff()), false) then
$o$,
$n$  /* and Analytics' view right, as the one tab that reads it (bh22 sql03-5) (20261222210100) */
  if not coalesce((select is_staff()), false) or not coalesce((select _staff_mod('analytics', false)), false) then
$n$);

-- ── 8. app39-1 customer_community_apply: a merged duplicate is not written on; its kept application is ───────
select pg_temp._bh22_sub('public.customer_community_apply(text,text,jsonb)',
$o$   order by (x.customer_id = p_id) desc nulls last, x.created_at limit 1;
$o$,
$n$   /* one staff have not merged away comes first (full review 2026-12-22 app39-1) (20261222210100) */
   order by (x.merged_into is null) desc, (x.customer_id = p_id) desc nulls last, x.created_at limit 1;
  /* A duplicate staff merged (staff_app_merge) stays pending but hidden: the answers go on the application it
     was merged into while that one is pending; when that one is decided, this is a new application (app39-1). */
  for v_hop in 1..5 loop
    exit when v_prev.id is null or v_prev.merged_into is null;
    select * into v_prev from community_applications x where x.id = v_prev.merged_into;
  end loop;
  if v_prev.id is not null and (v_prev.merged_into is not null or v_prev.status is distinct from 'pending') then
    v_prev := null;
  end if;
$n$);
-- the account then takes the answers of the application just written, never of a merged duplicate
select pg_temp._bh22_sub('public.customer_community_apply(text,text,jsonb)',
$o$where x.customer_id = p_id and x.status = 'pending' order by x.updated_at desc limit 1), true, null);$o$,
$n$where x.customer_id = p_id and x.status = 'pending' order by (x.merged_into is null) desc /* app39-1 */, x.updated_at desc limit 1), true, null);$n$);

-- ── 9. perf-db-7 + sql03-1 _purge_old ────────────────────────────────────────────────────────────────────────
-- perf-db-7: hub_open_log after 13 months (retention.hub_open_log).
select pg_temp._bh22_sub('public._purge_old(boolean)',
$o$  c_el timestamptz := _ret_cut('error_log', 'd', 90);
$o$,
$n$  c_el timestamptz := _ret_cut('error_log', 'd', 90);
  c_ho timestamptz := _ret_cut('hub_open_log', 'm', 13);  /* Community tab opens (bh22 perf-db-7) (20261222210100) */
  n_ho int := 0;
$n$);
select pg_temp._bh22_sub('public._purge_old(boolean)',
$o$ end < c_el;
  else
$o$,
$n$ end < c_el;
    select count(*) into n_ho from hub_open_log where at < c_ho;
  else
$n$);
select pg_temp._bh22_sub('public._purge_old(boolean)',
$o$    get diagnostics n_el = row_count;
$o$,
$n$    get diagnostics n_el = row_count;
    delete from hub_open_log where at < c_ho;                   get diagnostics n_ho = row_count;
$n$);
select pg_temp._bh22_sub('public._purge_old(boolean)',
$o$'error_log', n_el, 'anon', n_an);$o$,
$n$'error_log', n_el, 'anon', n_an, 'hub_open_log', n_ho);$n$);
-- sql03-1: what else names the person, for the accounts being anonymised.
select pg_temp._bh22_sub('public._purge_old(boolean)',
$o$      delete from customer_notes where customer_id = any(ids);
$o$,
$n$      delete from customer_notes where customer_id = any(ids);
      /* the answers to staff's flags hold the old and new name, phone, email and emergency contacts; a help or
         business message and an ambassador application hold the name and number (an ambassador row cannot be
         blanked: phone is NOT NULL with a format check) (full review 2026-12-22 sql03-1) (20261222210100) */
      update customer_flags set changes = '{}'::jsonb where customer_id = any(ids) and changes is distinct from '{}'::jsonb;
      delete from site_messages where customer_id = any(ids);
      delete from ambassadors where customer_id = any(ids);
$n$);

-- ── 10. sql03-7 staff_last_seen: the sign-ins come in order from an index ────────────────────────────────────
create index if not exists customer_activity_signin_idx
  on public.customer_activity (customer_id, at desc) where action = 'signin';

-- ── 11. sql03-3 daily close-out: a session's fares are counted as the totals count them ──────────────────────
select pg_temp._bh22_sub('public._report_snapshot_data(text,date,date)',
$o$        'fares', coalesce(sum(coalesce(q.price, 57.5)) filter (where q.paid and q.status not in ('cancelled', 'removed')), 0),
$o$,
$n$        /* as _mt_core's rev_rides: the price plus the add-ons, bank transfers left out except the KAUST bus, so
           the rows add up to the total above them (full review 2026-12-22 sql03-3) (20261222210100) */
        'fares', coalesce(sum(coalesce(q.price, 57.5) + coalesce((
                     select sum(coalesce(case when jsonb_typeof(a) = 'object' and (a->>'p') ~ '^-?[0-9]+(\.[0-9]+)?$' then (a->>'p')::numeric end, i.price, 0)
                                * greatest(coalesce(case when jsonb_typeof(a) = 'object' and (a->>'qty') ~ '^[0-9]+$' then (a->>'qty')::numeric end, 1), 1))
                       from jsonb_array_elements(_mt_json(q.addons)) a
                       left join inventory i on i.id = case when jsonb_typeof(a) = 'object' then a->>'id' else a #>> '{}' end), 0))
                   filter (where q.paid and q.status not in ('cancelled', 'removed')
                             and (q.pay_method is distinct from 'transfer' or coalesce(s.ride_kind, '') = 'ktbus')), 0),
$n$);

-- ── Checks ───────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text; d text;
begin
  -- every function this file wrote is still SECURITY DEFINER with a search_path
  foreach f in array array['public.community_fix_submit(text,jsonb)', 'public.customer_change_password(text,text,text,text)',
                           'public.customer_login(text,text)', 'public._pin_ok(text,text)',
                           'public.staff_purge_session(text,text,text)', 'public.staff_rider_party_move(bigint,text)',
                           'public.staff_monthly_totals(date,date)', 'public.customer_community_apply(text,text,jsonb)',
                           'public._purge_old(boolean)', 'public._report_snapshot_data(text,date,date)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if position('20261222210100' in pg_get_functiondef(f::regprocedure)) = 0
       and f not in ('public.community_fix_submit(text,jsonb)') then
      raise exception '% does not carry this file''s change', f;
    end if;
  end loop;
  -- grants as before
  if has_function_privilege('anon', 'public.staff_purge_session(text,text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_purge_session(text,text,text)', 'execute')
     or has_function_privilege('anon', 'public.staff_rider_party_move(bigint,text)', 'execute')
     or has_function_privilege('anon', 'public.staff_monthly_totals(date,date)', 'execute')
     or has_function_privilege('authenticated', 'public._pin_ok(text,text)', 'execute')
     or has_function_privilege('authenticated', 'public._purge_old(boolean)', 'execute')
     or has_function_privilege('authenticated', 'public._report_snapshot_data(text,date,date)', 'execute')
     or not has_function_privilege('anon', 'public.customer_login(text,text)', 'execute')
     or not has_function_privilege('anon', 'public.customer_change_password(text,text,text,text)', 'execute')
     or not has_function_privilege('anon', 'public.customer_community_apply(text,text,jsonb)', 'execute')
     or not has_function_privilege('anon', 'public.community_fix_submit(text,jsonb)', 'execute') then
    raise exception 'a grant changed';
  end if;
  d := pg_get_functiondef('public.community_fix_submit(text,jsonb)'::regprocedure);
  if position($s$'Mountain', 'Own')$s$ in d) = 0 then raise exception 'community_fix_submit does not accept Own'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222210100', 'bh22_db02') on conflict do nothing;
commit;

-- check: select p.proname, p.prosecdef, p.proconfig,
--               position('20261222210100' in pg_get_functiondef(p.oid)) > 0 as patched,
--               position('gen_salt(''bf'')' in p.prosrc) > 0 as default_cost
--          from pg_proc p
--         where p.pronamespace = 'public'::regnamespace
--           and (p.proname in ('community_fix_submit', 'customer_change_password', 'customer_login', '_pin_ok',
--                              'staff_purge_session', 'staff_rider_party_move', 'staff_monthly_totals',
--                              'customer_community_apply', '_purge_old', '_report_snapshot_data')
--                or p.prosrc like '%gen_salt(%')
--         order by 1;
-- check: select indexname from pg_indexes where schemaname = 'public' and indexname = 'customer_activity_signin_idx';

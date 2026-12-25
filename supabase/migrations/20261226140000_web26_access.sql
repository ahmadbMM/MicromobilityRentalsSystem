-- ============================================================================
-- Personal data and staff sign-in (2026-12-26): who opened an account, deletion requests answered in 30 days, a photo that is
-- gone when it is removed, unused sign-ins suspended, a second step at sign-in, and new functions closed until they are granted.
-- BOTH databases. Safe to run twice. Runs AFTER 20261226010000, 100000, 120000 (it patches _purge_old's text) and 130000.
-- ON THE DAY IT IS APPLIED NOTHING CHANGES FOR ANYBODY: every rule that acts by itself is off until an admin switches it on
-- (the one exception is the photo of a rider who removes or replaces it from now on).
--
-- staff-ops-7          staff_pii_reveal takes a new way, 'view': an account or a booking was opened. One row per staff member and
--                      customer an hour, no Action Log line. Its other ways are untouched. Patched in place (last written by
--                      20261009220000). pii_reveals_via takes the new word.
-- supabase-security-7  _del_req_due(): the accounts whose deletion request is 30 days old and that nothing holds open: no ride to
--                      come or under way, no ride not paid, no wallet balance, deposit, locker, order or refund open. _purge_old
--                      (mm-retention, daily) anonymises them with its own routine WHEN staff_options biz.retention.del_auto is
--                      true (absent = off), then _del_req_done() takes the request off, clears what an archive kept, and writes one
--                      audit_log line per account. Patched in place on the text 20261226120000 leaves.
-- staff-ops-8          _staff_idle_suspend() (new job mm-staff-idle, daily): an account nobody used for biz.suspend_days days (absent
--                      or empty = off) is disabled as staff_set_disabled does it. Never an admin, never somebody on a coming
--                      session's crew. Used = the last sign-in, any session renewed, any line in staff_actions, audit_log or
--                      pii_reveals, or the day the account was made or enabled again (staff.enabled_at).
-- supabase-security-4  staff.mfa_need (false for everybody). is_admin(), is_staff(), _staff_mod() and _staff_cap() ask an account
--                      with it for a session that passed the second step (aal2 in its token). Same row, no other table read.
--                      staff_mfa_rule(true) sets it for the admins, and refuses until every active admin has a verified
--                      authenticator app and the caller's own session passed the step; false takes it off. An admin made later gets
--                      it by trigger. staff_mfa_reset(user): a lost phone, by another admin. staff_access_state(): what Team shows.
--                      The four are patched in place: is_admin 20261009162000, is_staff and _staff_mod 20261213250000,
--                      _staff_cap 20261224150000.
-- supabase-security-2  Default privileges: a function made from now on by postgres can be called by nobody but its owner (and, in
--                      public, service_role) until it is granted. Functions there already keep their grants, and "create or
--                      replace" keeps them too. Nothing in auth, storage, extensions or graphql is touched.
-- app35-4              photo_trash: when customers.photo changes or its row goes, the address the ROW held is noted, by trigger; no
--                      caller names it. _photo_trash_run() (new job mm-photo-trash, every five minutes) asks Storage to delete the
--                      file, once no photo, picture or content column anywhere holds that address. Storage lets the public key
--                      delete a file only while photo_trash holds its name, and only in a delete (never a list), so nobody can
--                      learn or remove anything else. SQL cannot delete the file itself (Supabase refuses it).
--
-- Locks: staff, customers and pii_reveals for a moment (lock_timeout 5s: a busy desk makes the file stop with nothing changed; run
-- it again). Not during a ride.
--
-- Roll back, in this order: update public.staff set mfa_need = false;  select cron.unschedule('mm-staff-idle');
-- select cron.unschedule('mm-photo-trash');  drop trigger customers_photo_trash on public.customers;
-- drop policy "photos trash read" on storage.objects; drop policy "photos trash remove" on storage.objects;
-- update staff_options set items = items #- '{retention,del_auto}' where key = 'biz';
-- alter default privileges for role postgres grant execute on functions to public;
-- alter default privileges for role postgres in schema public grant execute on functions to anon, authenticated;
-- The columns, tables and patched functions may stay: with the switches off they answer as before.
-- ============================================================================
begin;
set local lock_timeout = '5s';

drop function if exists pg_temp._patch(text, text, text, text);
create function pg_temp._patch(p_fn text, p_mark text, p_old text, p_new text) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(p_fn::regprocedure); n int;
begin
  if position(p_mark in d) > 0 then raise notice 'web26_access: % has this change already', p_fn; return; end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then raise exception 'web26_access: % holds the expected text % times, not once: %', p_fn, n, p_old; end if;
  execute replace(d, p_old, p_new);
end $f$;

-- ── 1. staff-ops-7: an account that was opened ──────────────────────────────
alter table public.pii_reveals drop constraint if exists pii_reveals_via;
alter table public.pii_reveals add constraint pii_reveals_via
  check (via in ('reveal', 'call', 'whatsapp', 'email', 'copy', 'edit', 'export', 'print', 'view'));

do $p$
begin
  perform pg_temp._patch('public.staff_pii_reveal(text,text[],text,text,text,integer)', $m$'print', 'view')$m$,
    $a$if v_via not in ('reveal', 'call', 'whatsapp', 'email', 'copy', 'edit', 'export', 'print') then$a$,
    $b$if v_via not in ('reveal', 'call', 'whatsapp', 'email', 'copy', 'edit', 'export', 'print', 'view') then$b$);
  perform pg_temp._patch('public.staff_pii_reveal(text,text[],text,text,text,integer)', $m$if v_via = 'view' then$m$,
    $a$insert into pii_reveals (user_id, who, customer_id, booking_id, fields, via, what, n_rows)$a$,
    $b$/* opened, nothing asked or shown: one row per person and customer an hour, and no Action Log line (20261226140000) */
  if v_via = 'view' then
    declare v_c text := nullif(btrim(coalesce(p_customer, '')), ''); v_b text := nullif(btrim(coalesce(p_booking, '')), '');
    begin
      if v_c is null then select nullif(btrim(q.customer_id), '') into v_c from queue_entries q where q.id = v_b; end if;
      if not pg_try_advisory_xact_lock(hashtextextended('pii_view:' || auth.uid()::text || ':' || coalesce(v_c, v_b), 0)) then return true; end if;
      if (v_c is not null and exists (select 1 from pii_reveals r where r.customer_id = left(v_c, 200) and r.at > now() - interval '1 hour'
                                       and r.user_id = auth.uid() and r.via = 'view'))
         or (v_c is null and exists (select 1 from pii_reveals r where r.user_id = auth.uid() and r.at > now() - interval '1 hour'
                                      and r.via = 'view' and r.customer_id is null and r.booking_id = left(v_b, 200))) then return true; end if;
      insert into pii_reveals as pr (user_id, who, customer_id, booking_id, fields, via, what)
      values (auth.uid(), left(coalesce(v_who, 'staff'), 120), left(v_c, 200), left(v_b, 200), v_fields, 'view', left(nullif(btrim(coalesce(p_what, '')), ''), 120));
      return true;
    end;
  end if;
  insert into pii_reveals (user_id, who, customer_id, booking_id, fields, via, what, n_rows)$b$);
end $p$;

-- ── 2. supabase-security-7: a deletion request is answered inside 30 days ───
create or replace function public._del_auto_on()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce((select o.items -> 'retention' -> 'del_auto' = 'true'::jsonb from staff_options o where o.key = 'biz'), false)
$function$;
revoke all on function public._del_auto_on() from public, anon, authenticated;

create or replace function public._del_req_due()
 returns text[]
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare r record; m text[]; v_out text[] := '{}'; v_open boolean;
begin
  for r in select c.id from customers c
            where c.deletion_requested_at <= now() - interval '30 days' and c.merged_into is null and c.password_hash is distinct from 'anonymised'
            order by c.deletion_requested_at limit 200 loop
    -- the accounts merged into it are the same person
    with recursive t(id) as (select r.id union select c.id from customers c join t on c.merged_into = t.id) select array_agg(id) into m from t;
    select exists (select 1 from queue_entries q left join sessions s on s.id = q.session_id
                    where q.customer_id = any(m)
                      and (q.status = 'active'
                           or (q.status in ('waiting', 'waitlist') and coalesce(s.session_date, q.session_date, '9') >= to_char(_ksa_today(), 'YYYY-MM-DD'))
                           or (q.status = 'done' and not coalesce(q.paid, false) and coalesce(q.price, 0) > 0)
                           or exists (select 1 from deposits d where d.booking_id = q.id and d.returned_at is null)))
        or exists (select 1 from wallet_balances w where w.customer_id = any(m) and w.balance > 0)
        or exists (select 1 from locker_rentals l where l.customer_id = any(m) and (l.status = 'in_use' or (l.status = 'reserved' and l.day >= _ksa_today())))
      into v_open;
    if not v_open and to_regclass('public.store_orders') is not null then
      execute $q$select exists (select 1 from store_orders o where o.customer_id = any($1) and o.status not in ('delivered', 'cancelled', 'refunded', 'returned'))$q$ into v_open using m;
    end if;
    if not v_open and to_regclass('public.payment_refunds') is not null then
      execute $q$select exists (select 1 from payment_refunds p join queue_entries q on q.id = p.booking_id
                                 where p.status in ('due', 'pending', 'failed') and q.customer_id = any($1))$q$ into v_open using m;
    end if;
    if not v_open then v_out := v_out || m; end if;
  end loop;
  return v_out;
end $function$;
revoke all on function public._del_req_due() from public, anon, authenticated;

create or replace function public._del_req_done(p_ids text[])
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if coalesce(array_length(p_ids, 1), 0) = 0 then return; end if;
  -- one line per account: when it was asked, when it was answered; no name, no number
  insert into audit_log (tbl, row_id, op, changed)
  select 'customers', c.id, 'UPDATE', jsonb_build_object('deletion', jsonb_build_object('old', c.deletion_requested_at, 'new', now()))
    from customers c where c.id = any(p_ids) and c.password_hash = 'anonymised' and c.deletion_requested_at is not null;
  update customers set deletion_requested_at = null, archived_email = null, archived_apple_email = null, archived_phone = null
   where id = any(p_ids) and password_hash = 'anonymised';
end $function$;
revoke all on function public._del_req_done(text[]) from public, anon, authenticated;

do $p$
begin
  perform pg_temp._patch('public._purge_old(boolean)', $m$if yrs >= 1 or _del_auto_on() then$m$,
    $a$if yrs >= 1 then$a$, $b$if yrs >= 1 or _del_auto_on() then$b$);
  -- with no years set the age rule must match nobody
  perform pg_temp._patch('public._purge_old(boolean)', $m$where yrs >= 1 and c.merged_into is null$m$,
    $a$where c.merged_into is null$a$, $b$where yrs >= 1 and c.merged_into is null$b$);
  perform pg_temp._patch('public._purge_old(boolean)', $m$_del_req_due()$m$,
    $a$n_an := coalesce(array_length(ids, 1), 0);$a$,
    $b$if _del_auto_on() then select array_agg(distinct x) into ids from unnest(coalesce(ids, '{}') || _del_req_due()) x; end if;
    n_an := coalesce(array_length(ids, 1), 0);$b$);
  perform pg_temp._patch('public._purge_old(boolean)', $m$_del_req_done(ids)$m$,
    $a$insert into staff_actions (at, action, who, device, view, user_id)$a$,
    $b$perform _del_req_done(ids);
    insert into staff_actions (at, action, who, device, view, user_id)$b$);
end $p$;

-- ── 3. staff: why an account is off, since when it is on, and whether it owes the second step ──
alter table public.staff add column if not exists disabled_why text check (disabled_why is null or disabled_why = 'idle');
alter table public.staff add column if not exists enabled_at timestamptz;
alter table public.staff add column if not exists mfa_need boolean not null default false;

create or replace function public._staff_access_stamp()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if tg_op = 'UPDATE' and old.disabled_at is not null and new.disabled_at is null then
    new.enabled_at := now(); new.disabled_why := null;
  end if;
  -- the rule is on when an admin has it: an admin made later has it too, and nobody who is no admin
  if tg_op = 'INSERT' or new.role is distinct from old.role then
    new.mfa_need := new.role = 'admin' and exists (select 1 from staff s where s.mfa_need and s.role = 'admin');
  end if;
  return new;
end $function$;
revoke all on function public._staff_access_stamp() from public, anon, authenticated;
drop trigger if exists staff_access_stamp on public.staff;
create trigger staff_access_stamp before insert or update of role, disabled_at on public.staff
  for each row execute function public._staff_access_stamp();

-- ── 4. staff-ops-8: sign-ins nobody uses ────────────────────────────────────
create or replace function public._staff_last_use(p_user uuid)
 returns timestamptz
 language sql
 stable security definer
 set search_path to 'public', 'auth'
as $function$
  -- refreshed_at is a timestamp without a zone, in UTC: a session open for months renews its token while it is used
  select greatest(s.enabled_at, u.created_at, u.last_sign_in_at,
      (select max(greatest(x.created_at, x.updated_at, x.refreshed_at at time zone 'utc')) from auth.sessions x where x.user_id = s.user_id),
      (select max(a.at_server) from staff_actions a where a.user_id = s.user_id),
      (select max(g.at) from audit_log g where g.actor = s.user_id),
      (select max(r.at) from pii_reveals r where r.user_id = s.user_id))
    from staff s left join auth.users u on u.id = s.user_id where s.user_id = p_user
$function$;
revoke all on function public._staff_last_use(uuid) from public, anon, authenticated;

create or replace function public._staff_idle_suspend()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public', 'auth'
as $function$
declare v_days int; r record; n int := 0; v_last timestamptz;
begin
  select case when jsonb_typeof(o.items -> 'suspend_days') = 'number' and (o.items ->> 'suspend_days')::numeric between 14 and 730
              then (o.items ->> 'suspend_days')::numeric::int end
    into v_days from staff_options o where o.key = 'biz';
  if v_days is null then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('staff_set_disabled'));
  -- the cheap signs first; the logs only for who is left
  for r in select s.user_id, s.display_name, s.role from staff s join auth.users u on u.id = s.user_id
            where s.disabled_at is null and coalesce(s.role, '') <> 'admin'
              and greatest(s.enabled_at, u.created_at, u.last_sign_in_at) < now() - make_interval(days => v_days)
              and not exists (select 1 from session_crew c join sessions x on x.id = c.session_id
                               where c.staff_user_id = s.user_id and x.session_date >= to_char(_ksa_today() - 1, 'YYYY-MM-DD'))
            order by s.user_id for update of s loop
    v_last := _staff_last_use(r.user_id);
    if v_last is null or v_last >= now() - make_interval(days => v_days) then continue; end if;
    update staff set disabled_at = now(), disabled_why = 'idle' where user_id = r.user_id;
    update auth.users set banned_until = now() + interval '100 years' where id = r.user_id;
    delete from auth.sessions where user_id = r.user_id;
    insert into staff_actions (at, action, who, device, view, kind, entity, entity_id)
      values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
              left(format('Sign-in suspended, not used for %s days: %s', v_days, coalesce(nullif(btrim(r.display_name), ''), r.role)), 300),
              'server', 'server', 'team', 'access', 'staff', r.user_id::text);
    n := n + 1;
  end loop;
  return n;
end $function$;
revoke all on function public._staff_idle_suspend() from public, anon, authenticated;

-- ── 5. supabase-security-4: the second step ─────────────────────────────────
do $p$
begin
  perform pg_temp._patch('public.is_admin()', 'mfa_need', $a$role = 'admin' and disabled_at is null$a$,
    $b$role = 'admin' and disabled_at is null and (not mfa_need or coalesce(auth.jwt() ->> 'aal', '') = 'aal2')$b$);
  perform pg_temp._patch('public.is_staff()', 'mfa_need', $a$disabled_at is null and role is distinct from 'volunteer'$a$,
    $b$disabled_at is null and (not mfa_need or coalesce(auth.jwt() ->> 'aal', '') = 'aal2') and role is distinct from 'volunteer'$b$);
  perform pg_temp._patch('public._staff_mod(text,boolean)', 'mfa_need', $a$s.user_id = auth.uid() and s.disabled_at is null$a$,
    $b$s.user_id = auth.uid() and s.disabled_at is null and (not s.mfa_need or coalesce(auth.jwt() ->> 'aal', '') = 'aal2')$b$);
  perform pg_temp._patch('public._staff_cap(text)', 'mfa_need', $a$s.user_id = auth.uid() and s.disabled_at is null$a$,
    $b$s.user_id = auth.uid() and s.disabled_at is null and (not s.mfa_need or coalesce(auth.jwt() ->> 'aal', '') = 'aal2')$b$);
end $p$;

create or replace function public._staff_has_mfa(p_user uuid)
 returns boolean
 language sql
 stable security definer
 set search_path to 'auth'
as $function$
  select exists (select 1 from auth.mfa_factors f where f.user_id = p_user and f.status::text = 'verified')
$function$;
revoke all on function public._staff_has_mfa(uuid) from public, anon, authenticated;

create or replace function public._staff_access_note(p_text text, p_user uuid default null)
 returns void
 language sql
 security definer
 set search_path to 'public', 'auth'
as $function$
  insert into staff_actions (at, action, who, device, view, user_id, kind, entity, entity_id)
  select to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), left(p_text, 300),
         left(coalesce((select coalesce(nullif(btrim(s.display_name), ''), u.email) from staff s left join auth.users u on u.id = s.user_id
                         where s.user_id = auth.uid()), 'admin'), 80), 'server', 'team', auth.uid(), 'access',
         case when p_user is null then null else 'staff' end, p_user::text
$function$;
revoke all on function public._staff_access_note(text, uuid) from public, anon, authenticated;

create or replace function public.staff_access_state()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'auth'
as $function$
begin
  if not (is_admin() or _staff_owner()) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return jsonb_build_object(
    'rule', exists (select 1 from staff s where s.mfa_need and s.role = 'admin' and s.disabled_at is null),
    'accts', coalesce((select jsonb_agg(jsonb_build_object('u', s.user_id, 'n', coalesce(nullif(btrim(s.display_name), ''), u.email), 'r', s.role,
                                 'mfa', _staff_has_mfa(s.user_id), 'off', s.disabled_at, 'why', s.disabled_why) order by s.user_id)
                         from staff s left join auth.users u on u.id = s.user_id), '[]'::jsonb));
end $function$;
revoke all on function public.staff_access_state() from public, anon;
grant execute on function public.staff_access_state() to authenticated;

create or replace function public.staff_mfa_rule(p_on boolean)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public', 'auth'
as $function$
declare v_miss text;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_on is null then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('staff_set_disabled'));
  if p_on then
    -- every active admin can pass it, the caller just did, and another admin can reset a lost phone: else nobody could get back in
    select string_agg(coalesce(nullif(btrim(s.display_name), ''), u.email, s.user_id::text), ', ' order by s.user_id) into v_miss
      from staff s left join auth.users u on u.id = s.user_id
     where s.role = 'admin' and s.disabled_at is null and not _staff_has_mfa(s.user_id);
    if v_miss is not null then raise exception 'MFA_NOT_READY' using errcode = 'P0001', detail = left(v_miss, 400); end if;
    if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then raise exception 'MFA_FIRST' using errcode = '42501'; end if;
    if not has_table_privilege(current_user, 'auth.mfa_factors', 'delete') then raise exception 'MFA_NO_RESET' using errcode = '42501'; end if;
    update staff set mfa_need = true where role = 'admin' and not mfa_need;
    -- an admin's session that never passed the step ends now: it would only be refused, screen by screen
    delete from auth.sessions x using staff s where s.user_id = x.user_id and s.role = 'admin' and coalesce(x.aal::text, 'aal1') <> 'aal2';
  else
    update staff set mfa_need = false where mfa_need;
  end if;
  perform _staff_access_note(case when p_on then 'Second step at sign-in: required for admins' else 'Second step at sign-in: no longer required for admins' end);
  return p_on;
end $function$;
revoke all on function public.staff_mfa_rule(boolean) from public, anon;
grant execute on function public.staff_mfa_rule(boolean) to authenticated;

create or replace function public.staff_mfa_reset(p_user uuid)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public', 'auth'
as $function$
declare v_name text;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'NOT_YOURSELF' using errcode = '42501'; end if;
  select coalesce(nullif(btrim(s.display_name), ''), u.email, 'staff') into v_name
    from staff s left join auth.users u on u.id = s.user_id where s.user_id = p_user;
  if v_name is null then raise exception 'NO_SUCH_STAFF' using errcode = 'P0002'; end if;
  delete from auth.mfa_factors where user_id = p_user;
  delete from auth.sessions where user_id = p_user;  -- the lost phone is signed out with it
  perform _staff_access_note('Second step reset: ' || v_name, p_user);
  return true;
end $function$;
revoke all on function public.staff_mfa_reset(uuid) from public, anon;
grant execute on function public.staff_mfa_reset(uuid) to authenticated;

-- ── 6. app35-4: a removed photo leaves Storage ──────────────────────────────
create table if not exists public.photo_trash (
  name  text primary key check (name ~ '^p/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp)$'),
  ref   text not null check (ref ~ '^[a-z0-9]{20}$'),
  owner text not null,
  at    timestamptz not null default now(),
  asked_at timestamptz,
  tries int not null default 0
);
alter table public.photo_trash enable row level security;
revoke all on public.photo_trash from public, anon, authenticated;

-- Each project's PUBLIC key (the one every page carries), for the call to its own Storage. A publishable key goes here the same way.
create table if not exists public.photo_trash_keys (
  ref text primary key,
  key text not null check (key ~ '^(eyJ|sb_publishable_)')
);
alter table public.photo_trash_keys enable row level security;
revoke all on public.photo_trash_keys from public, anon, authenticated;
insert into public.photo_trash_keys (ref, key) values
  ('qpffkzmsfyilicwcsszz', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwZmZrem1zZnlpbGljd2Nzc3p6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAyNDQwODAsImV4cCI6MjEwNTgyMDA4MH0.K6qZpK0oR4MXIaFk4DRJGy-H_m6BYnJ-S31swTiHMhQ'),
  ('jkfhiszcnuvoftvkzaye', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImprZmhpc3pjbnV2b2Z0dmt6YXllIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5NjEyNjIsImV4cCI6MjEwNjUzNzI2Mn0.2FIh9SWxZXutONZQfPruTR95GJ5nGXosZVArnsys_bw')
on conflict (ref) do nothing;

create or replace function public._photo_trash_note()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare m text[];
begin
  if tg_op = 'UPDATE' and new.photo is not distinct from old.photo then return null; end if;
  if old.photo is null or length(old.photo) > 300 then return null; end if;
  m := regexp_match(old.photo, '^https://([a-z0-9]{20})\.supabase\.co/storage/v1/object/public/photos/(p/[A-Za-z0-9_-]{1,64}\.(?:jpg|jpeg|png|webp))$');
  if m is null then return null; end if;
  insert into photo_trash (name, ref, owner) values (m[2], m[1], old.id)
    on conflict (name) do update set at = now(), tries = 0, owner = excluded.owner;
  return null;
end $function$;
revoke all on function public._photo_trash_note() from public, anon, authenticated;
drop trigger if exists customers_photo_trash on public.customers;
create trigger customers_photo_trash after update of photo or delete on public.customers
  for each row execute function public._photo_trash_note();

-- Does anything still hold this file? Every column of a public table that keeps a picture or page content is asked. A rider may set
-- ANY picture of the bucket as theirs and then remove it: a picture somebody else uses must stay.
create or replace function public._photo_in_use(p_name text, p_owner text)
 returns boolean
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare c record; hit boolean;
begin
  if p_name ~ '^p/(merch|pminv|crew)-' then return true; end if;  -- staff's own uploads, by their name
  for c in select i.table_name t, i.column_name k, i.data_type ty from information_schema.columns i join information_schema.tables b using (table_schema, table_name)
            where i.table_schema = 'public' and b.table_type = 'BASE TABLE' and i.table_name not in ('photo_trash', 'audit_log', 'customer_merges', 'error_log', 'sync_deletions')
              and ((i.data_type = 'text' and i.column_name ~ '(photo|pic|picture|image|img|logo|avatar|cover)')
                or (i.data_type = 'ARRAY' and i.column_name ~ '(photo|pic|image|img)')
                or (i.table_name, i.column_name) in (('sessions', 'bike_slots'), ('staff_options', 'items'))
                or (i.data_type in ('jsonb', 'json') and (i.column_name ~ '(photo|pic|image|img|look)' or i.table_name in ('site_content', 'merch_settings', 'merch_items')))) loop
    execute format('select exists (select 1 from public.%I x where %s %s)', c.t,
      case when c.ty = 'text' and c.k <> 'bike_slots' then format('x.%I like ''https://%%'' and right(x.%1$I, length($1)) = $1', c.k)
           else format('x.%I::text like ''%%'' || replace($1, ''_'', ''\_'') || ''%%''', c.k) end,
      -- the owner's own merged copies are the same person's photo
      case when c.t = 'customers' then 'and x.merged_into is distinct from $2' else 'and $2 is not null' end) into hit using p_name, p_owner;
    if hit then return true; end if;
  end loop;
  return false;
end $function$;
revoke all on function public._photo_in_use(text, text) from public, anon, authenticated;

-- What Storage's own policies ask. Only a delete: a list or a read of the bucket learns nothing.
create or replace function public._photo_trash_ok(p_name text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(current_setting('storage.operation', true), '') ~ '^(storage\.)?object\.delete'
     and exists (select 1 from photo_trash t where t.name = p_name and t.asked_at > now() - interval '10 minutes')
$function$;
revoke all on function public._photo_trash_ok(text) from public;
grant execute on function public._photo_trash_ok(text) to anon, authenticated;  -- the two policies below ask it

drop policy if exists "photos trash read" on storage.objects;
create policy "photos trash read" on storage.objects for select to anon
  using (bucket_id = 'photos' and public._photo_trash_ok(name));  -- Storage's delete reads the row back
drop policy if exists "photos trash remove" on storage.objects;
create policy "photos trash remove" on storage.objects for delete to anon
  using (bucket_id = 'photos' and public._photo_trash_ok(name));

create or replace function public._photo_trash_run()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r record; v_key text; n int := 0;
begin
  delete from photo_trash t where not exists (select 1 from storage.objects o where o.bucket_id = 'photos' and o.name = t.name);
  if to_regnamespace('net') is null then return 0; end if;
  -- a minute's grace for a save under way; five tries, an hour apart after the first two
  for r in select * from photo_trash t where t.at < now() - interval '1 minute' and t.tries < 5
             and (t.asked_at is null or t.asked_at < now() - case when t.tries < 2 then interval '4 minutes' else interval '1 hour' end)
            order by t.at limit 20 for update skip locked loop
    if _photo_in_use(r.name, r.owner) then delete from photo_trash where name = r.name; continue; end if;
    select k.key into v_key from photo_trash_keys k where k.ref = r.ref;
    if v_key is null then update photo_trash set tries = 5 where name = r.name; continue; end if;
    update customers set photo = null where merged_into = r.owner and photo = 'https://' || r.ref || '.supabase.co/storage/v1/object/public/photos/' || r.name;
    update photo_trash set asked_at = now(), tries = tries + 1 where name = r.name;
    perform net.http_delete(url := 'https://' || r.ref || '.supabase.co/storage/v1/object/photos/' || r.name,
      headers := jsonb_build_object('apikey', v_key) || case when v_key like 'eyJ%' then jsonb_build_object('Authorization', 'Bearer ' || v_key) else '{}'::jsonb end,
      timeout_milliseconds := 10000);
    n := n + 1;
  end loop;
  return n;
end $function$;
revoke all on function public._photo_trash_run() from public, anon, authenticated;

-- ── 7. the jobs ─────────────────────────────────────────────────────────────
do $cron$
declare j record;
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then raise notice 'web26_access: no pg_cron here, no jobs'; return; end if;
  for j in select * from (values ('mm-staff-idle', '45 0 * * *', 'select public._staff_idle_suspend()'),
                                 ('mm-photo-trash', '*/5 * * * *', 'select public._photo_trash_run()')) v(nm, sch, cmd) loop
    if exists (select 1 from cron.job c where c.jobname = j.nm and c.schedule = j.sch and c.command = j.cmd) then continue; end if;
    if exists (select 1 from cron.job c where c.jobname = j.nm) then perform cron.unschedule(j.nm); end if;
    perform cron.schedule(j.nm, j.sch, j.cmd);
  end loop;
end $cron$;

-- ── 8. supabase-security-2: closed until granted ────────────────────────────
-- PUBLIC's right is Postgres's own default and can only be taken away for the whole role; the grants to anon and authenticated are
-- Supabase's, in schema public. What exists keeps its grants; auth, storage, extensions and graphql belong to other roles.
alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
alter default privileges for role postgres in schema public grant execute on functions to service_role;

insert into supabase_migrations.schema_migrations (version, name) values ('20261226140000', 'web26_access') on conflict do nothing;

do $chk$
declare f text;
begin
  foreach f in array array['public.staff_pii_reveal(text,text[],text,text,text,integer)', 'public._purge_old(boolean)', 'public._del_auto_on()',
      'public._del_req_due()', 'public._del_req_done(text[])', 'public._staff_access_stamp()', 'public._staff_last_use(uuid)', 'public._staff_idle_suspend()',
      'public.is_admin()', 'public.is_staff()', 'public._staff_mod(text,boolean)', 'public._staff_cap(text)', 'public._staff_has_mfa(uuid)',
      'public._staff_access_note(text,uuid)', 'public.staff_access_state()', 'public.staff_mfa_rule(boolean)', 'public.staff_mfa_reset(uuid)',
      'public._photo_trash_note()', 'public._photo_in_use(text,text)', 'public._photo_trash_ok(text)', 'public._photo_trash_run()'] loop
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(f) and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception 'web26_access: % is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if f not in ('public.is_admin()', 'public.is_staff()', 'public._photo_trash_ok(text)') and has_function_privilege('anon', f, 'execute') then
      raise exception 'web26_access: anon may call %', f;
    end if;
  end loop;
  foreach f in array array['public.is_admin()', 'public.is_staff()', 'public._staff_mod(text,boolean)', 'public._staff_cap(text)',
      'public.staff_access_state()', 'public.staff_mfa_rule(boolean)', 'public.staff_mfa_reset(uuid)', 'public.staff_pii_reveal(text,text[],text,text,text,integer)'] loop
    if not has_function_privilege('authenticated', f, 'execute') then raise exception 'web26_access: staff may not call %', f; end if;
  end loop;
end $chk$;
drop function pg_temp._patch(text, text, text, text);
commit;
notify pgrst, 'reload schema';
-- check: select count(*) filter (where mfa_need) need, count(*) filter (where disabled_why is not null) idle from public.staff;  -- 0, 0

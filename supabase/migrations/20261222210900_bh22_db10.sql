-- ============================================================================
-- Full review 2026-12-22, package db10: database fixes (20261222210900, bh22_db10). Both databases.
--
-- What and why, per finding:
--
--  dbgrants-1 (sql15-7)  Access hours that follow the rota (_acc_rota_open, 20261218150000) open on session_crew rows,
--      and anyone with the Bookings edit right could insert those rows, their own included: a limited account could
--      roster itself onto every future session during one real shift. _session_crew_stamp now refuses an INSERT by a
--      signed-in account that is not an admin and whose staff.access_hours has a "rota" object (ADMIN_ONLY: crew,
--      42501, which the page says as "admins only"). Changing a role and taking someone off stay as they were; an
--      account without rota-following hours is not touched. _acc_rota_open is NOT changed: rows that exist stay good
--      (no one is locked out of a real shift tonight); the check query below lists the rows a rota-following account
--      added itself, for an admin to look at. A session with no time still opens its whole day (an all-day event).
--
--  app45-5, app11-3, dbgrants-3, sql16-4 (T-shirts)  staff_set_shirt and staff_set_shirt_got asked only is_staff(),
--      so a view-only account (the Owner role) could change a size or a collected mark by hand. Both now also ask
--      is_admin() or _staff_mod('satride', true) or _staff_mod('queue', true): the page's own rule (_sr2Ed, _tszGotOk)
--      and staff_sr3p_set_leads' (20261213210000). Front desk, leader and door hold Bookings by default, so they go on.
--
--  dbgrants-3 (learn applications)  The learn kind of staff_app_claim and staff_app_merge asked only is_staff() while
--      the community kind asks _staff_mod('community', true). Both kinds now ask the People edit right (the page
--      disables the learn controls on !_editOk('community')). The table's own update policy follows: "staff update
--      learn applications" asks (select _staff_mod('community', true)) (it was is_staff()). The definer staff_learn_*
--      functions are not this package's (app41-1).
--
--  sql16-4 (Owner writes)  New helper _staff_writes_ok(): is_staff() and not the Owner role (the Owner only looks, as
--      _staff_mod(.., true) already says). The write policies that asked is_staff() alone now ask it:
--      session_rota insert/update/delete, bike_assignments insert/update, customer_ig_followers insert/update/delete
--      (its "staff full" policy for all becomes a read policy on is_staff() plus three write policies). Reads are
--      unchanged. No section right is added here on purpose: every other staff account writes exactly as before.
--
--  app68-1  _tags_admin_guard let a non-admin DELETE a tag only admins give (settings.give = 'admin') or one with free
--      rides (settings.free), which takes it off every holder (customer_tags cascades) and whose undo, an INSERT, the
--      same guard refuses. The DELETE branch now has the INSERT branch's test (ADMIN_ONLY: tag, 42501).
--
--  dbgrants-6 (sql15-6)  customer_set_cake accepted a picture in ANY Supabase project's public photos bucket. It now
--      takes only this company's two projects (production qpffkzmsfyilicwcsszz, staging jkfhiszcnuvoftvkzaye; both
--      are in the public page source already): each has the same upload rules on its photos bucket.
--      DATA FIX (guarded, idempotent): an account whose stored cake_pic is on another host loses the answer
--      (cake_choice, cake_pic, cake_at := null), so the member is asked again; expected to touch no row.
--
--  enh-platform-3  Two files carried version 20261109120000 (lockers, volunteer_rework). volunteer_rework is renamed
--      to 20261109120001 in the repo; here the ledger gets its own row for it where its objects exist
--      (volunteer_team_clock), and the 20261109120000 row is named 'lockers' where the lockers table exists.
--
--  sql16-6  Not changed: see the package's report (the product limit counts sizes and colours together and IS enforced,
--      STORE_MAX_QTY in store_order_create, so a limit above 10 is a real setting for a product with several variants).
--
-- Functions rebuilt, each from its newest text, with only the lines marked (20261222210900) changed:
--   _session_crew_stamp()                        20261118230000_session_crew.sql + its in-place patch in
--                                                20261119000300_bh18_db3.sql (the session-move line, kept)
--   staff_set_shirt(text, text)                  20261218160000_tshirt_size.sql
--   staff_set_shirt_got(text, text, boolean)     20261222120000_shirt_collected.sql
--   staff_app_claim(text, uuid, text, boolean, boolean), staff_app_merge(text, uuid, uuid[], text)
--                                                20261217120000_applications_tools.sql
--   _tags_admin_guard()                          20261220180000_tag_free_rides.sql (not a definer function, as before)
--   customer_set_cake(text, text, text, text)    20261218190000_birthday_cake_pic.sql
-- New: _staff_writes_ok().
--
-- Client changes asked for (none is needed for this file to be safe with the page now live):
--   - app68-1: hide Delete on the Tags row menu and return early in deleteTag when !isAdmin() && _tgAdminOnly(tg).
--   - dbgrants-6: _bdCkOf ignores a cake_pic whose origin is not SUPABASE_URL's.
--   - dbgrants-1: Team > Rota and tonight's crew: an account with rota-following hours gets "admins only" on Add.
--
-- Rollback: re-run the function bodies from the files named above; recreate the policies as is_staff()
--   (20261107111000 session_rota, 20260911120000 + 20260928200000 bike_assignments, 20261003220000
--   customer_ig_followers "staff full", 20260928210000 learn_applications); drop function public._staff_writes_ok();
--   delete from supabase_migrations.schema_migrations where version in ('20261222210900', '20261109120001').
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regprocedure('public._staff_mod(text,boolean)') is null or to_regprocedure('public.is_staff()') is null
     or to_regprocedure('public.is_admin()') is null or to_regprocedure('public._cust_token_ok(text,text)') is null
     or to_regprocedure('public._shirt_clean(text)') is null or to_regprocedure('public._staff_is_door()') is null then
    raise exception 'bh22_db10: is_staff, is_admin, _staff_mod, _staff_is_door, _cust_token_ok or _shirt_clean is missing on this database';
  end if;
  if to_regclass('public.session_crew') is null or to_regclass('public.session_rota') is null
     or to_regclass('public.bike_assignments') is null or to_regclass('public.customer_ig_followers') is null
     or to_regclass('public.learn_applications') is null or to_regclass('public.tags') is null then
    raise exception 'bh22_db10: a table this file guards is missing on this database';
  end if;
end $pre$;

-- ── 1. sql16-4: the Owner role only looks ───────────────────────────────────────────────────────────────────────
create or replace function public._staff_writes_ok()
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  -- (20261222210900) a staff account that may change things: not the Owner role, which only looks (as _staff_mod)
  select coalesce(is_staff(), false)
     and not exists (select 1 from staff s where s.user_id = auth.uid() and s.role = 'owner')
$function$;
revoke all on function public._staff_writes_ok() from public, anon;
grant execute on function public._staff_writes_ok() to authenticated;

drop policy if exists session_rota_ins on public.session_rota;
drop policy if exists session_rota_upd on public.session_rota;
drop policy if exists session_rota_del on public.session_rota;
create policy session_rota_ins on public.session_rota for insert to authenticated with check ((select public._staff_writes_ok()));
create policy session_rota_upd on public.session_rota for update to authenticated
  using ((select public._staff_writes_ok())) with check ((select public._staff_writes_ok()));
create policy session_rota_del on public.session_rota for delete to authenticated using ((select public._staff_writes_ok()));

drop policy if exists "staff insert" on public.bike_assignments;
drop policy if exists "staff update" on public.bike_assignments;
create policy "staff insert" on public.bike_assignments for insert to authenticated with check ((select public._staff_writes_ok()));
create policy "staff update" on public.bike_assignments for update to authenticated
  using ((select public._staff_writes_ok())) with check ((select public._staff_writes_ok()));

drop policy if exists "staff full" on public.customer_ig_followers;
drop policy if exists "staff read" on public.customer_ig_followers;
drop policy if exists "staff insert" on public.customer_ig_followers;
drop policy if exists "staff update" on public.customer_ig_followers;
drop policy if exists "staff delete" on public.customer_ig_followers;
create policy "staff read" on public.customer_ig_followers for select to authenticated using ((select public.is_staff()));
create policy "staff insert" on public.customer_ig_followers for insert to authenticated with check ((select public._staff_writes_ok()));
create policy "staff update" on public.customer_ig_followers for update to authenticated
  using ((select public._staff_writes_ok())) with check ((select public._staff_writes_ok()));
create policy "staff delete" on public.customer_ig_followers for delete to authenticated using ((select public._staff_writes_ok()));

-- ── 2. dbgrants-3: learn applications ask the People edit right, as community applications do ───────────────────
drop policy if exists "staff update learn applications" on public.learn_applications;
create policy "staff update learn applications" on public.learn_applications for update to authenticated
  using ((select public._staff_mod('community', true))) with check ((select public._staff_mod('community', true)));

create or replace function public.staff_app_claim(p_kind text, p_id uuid, p_by text, p_on boolean default true,
                                                  p_force boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_tbl text;
  v_by text;
  v_at timestamptz;
  v_n int;
  v_me text := nullif(btrim(coalesce(p_by, '')), '');
begin
  if p_kind = 'community' then
    if not _staff_mod('community', true) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
    v_tbl := 'community_applications';
  elsif p_kind = 'learn' then
    /* the People edit right, as the community kind and the page (bh22 dbgrants-3) (20261222210900) */
    if not coalesce(_staff_mod('community', true), false) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
    v_tbl := 'learn_applications';
  else
    return jsonb_build_object('ok', false, 'error', 'kind');
  end if;
  if _staff_is_door() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if v_me is null then return jsonb_build_object('ok', false, 'error', 'by'); end if;

  execute format('select claimed_by, claimed_at from public.%I where id = $1 for update', v_tbl)
    into v_by, v_at using p_id;
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'gone'); end if;

  -- someone else's claim of the last 15 minutes holds, unless the caller takes it over on purpose
  if v_by is not null and v_at > now() - interval '15 minutes' and v_by <> v_me and not coalesce(p_force, false) then
    return jsonb_build_object('ok', false, 'error', 'held', 'claimed_by', v_by, 'claimed_at', v_at);
  end if;

  if coalesce(p_on, true) then
    execute format('update public.%I set claimed_by = $1, claimed_at = now() where id = $2', v_tbl) using v_me, p_id;
    return jsonb_build_object('ok', true, 'claimed_by', v_me, 'claimed_at', now());
  end if;
  execute format('update public.%I set claimed_by = null, claimed_at = null where id = $1', v_tbl) using p_id;
  return jsonb_build_object('ok', true, 'claimed_by', null, 'claimed_at', null);
end $function$;
revoke all on function public.staff_app_claim(text, uuid, text, boolean, boolean) from public, anon;
grant execute on function public.staff_app_claim(text, uuid, text, boolean, boolean) to authenticated;

create or replace function public.staff_app_merge(p_kind text, p_keep uuid, p_drop uuid[], p_by text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_tbl text;
  v_cols text[];
  k jsonb;
  d jsonb;
  c text;
  v_filled text[] := '{}';
  v_n int := 0;
  v_set text;
  v_me text := nullif(btrim(coalesce(p_by, '')), '');
begin
  if p_kind = 'community' then
    if not _staff_mod('community', true) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
    v_tbl := 'community_applications';
    v_cols := array['phone', 'email', 'whatsapp_same', 'whatsapp', 'birth_date', 'gender', 'nationality', 'height',
                    'bike_type', 'own_bike', 'instagram', 'linkedin', 'profession', 'workplace', 'heard_from',
                    'customer_id', 'guardian'];
  elsif p_kind = 'learn' then
    /* the People edit right, as the community kind and the page (bh22 dbgrants-3) (20261222210900) */
    if not coalesce(_staff_mod('community', true), false) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
    v_tbl := 'learn_applications';
    v_cols := array['phone', 'email', 'whatsapp_same', 'whatsapp', 'birth_date', 'gender', 'nationality', 'height',
                    'instagram', 'linkedin', 'profession', 'workplace', 'heard_from', 'customer_id', 'notes'];
  else
    return jsonb_build_object('ok', false, 'error', 'kind');
  end if;
  if _staff_is_door() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_keep is null or p_drop is null or cardinality(p_drop) = 0 or p_keep = any(p_drop) then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;

  execute format('select to_jsonb(t) from public.%I t where id = $1 and merged_into is null for update', v_tbl)
    into k using p_keep;
  if k is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;

  -- newest duplicate first: its answer wins a blank both of them filled
  for d in execute format('select to_jsonb(t) from public.%I t where id = any($1) and merged_into is null
                            order by created_at desc for update', v_tbl) using p_drop loop
    v_n := v_n + 1;
    if d->>'status' <> 'pending' and k->>'status' = 'pending' then
      return jsonb_build_object('ok', false, 'error', 'keep_decided');
    end if;
    foreach c in array v_cols loop
      if (k->c is null or k->c = 'null'::jsonb or k->>c = '')
         and d->c is not null and d->c <> 'null'::jsonb and coalesce(d->>c, '') <> '' then
        k := k || jsonb_build_object(c, d->c);
        v_filled := v_filled || c;
      end if;
    end loop;
  end loop;
  if v_n <> cardinality(p_drop) then return jsonb_build_object('ok', false, 'error', 'gone'); end if;

  if cardinality(v_filled) > 0 then
    select string_agg(format('%I', x), ', ') into v_set from unnest(v_filled) x;
    execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where id = $2',
                   v_tbl, v_set, v_set, v_tbl) using k, p_keep;
  end if;
  execute format('update public.%I set merged_into = $1, hidden_at = coalesce(hidden_at, now()),
                    hidden_by = coalesce(hidden_by, $2) where id = any($3)', v_tbl) using p_keep, v_me, p_drop;

  return jsonb_build_object('ok', true, 'merged', v_n, 'filled', to_jsonb(v_filled));
end $function$;
revoke all on function public.staff_app_merge(text, uuid, uuid[], text) from public, anon;
grant execute on function public.staff_app_merge(text, uuid, uuid[], text) to authenticated;

-- ── 3. app45-5, app11-3, dbgrants-3, sql16-4: T-shirt size and collected mark ───────────────────────────────────
create or replace function public.staff_set_shirt(p_customer text, p_size text)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v text := _shirt_clean(p_size);
begin
  /* the Saturday ride or Bookings edit right, as the page and staff_sr3p_set_leads (bh22 app45-5) (20261222210900) */
  if not coalesce(is_staff(), false)
     or not (coalesce(is_admin(), false) or coalesce(_staff_mod('satride', true), false) or coalesce(_staff_mod('queue', true), false)) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if v is null and btrim(coalesce(p_size, '')) <> '' then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'shirt';
  end if;
  update customers set shirt_size = v where id = p_customer;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return v;
end $function$;
revoke execute on function public.staff_set_shirt(text, text) from public, anon;
grant  execute on function public.staff_set_shirt(text, text) to authenticated;

create or replace function public.staff_set_shirt_got(p_session text, p_customer text, p_got boolean)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
-- (20261222120000)
begin
  /* the Saturday ride or Bookings edit right, as the page (bh22 app11-3, app45-5, sql16-4) (20261222210900) */
  if not coalesce(is_staff(), false)
     or not (coalesce(is_admin(), false) or coalesce(_staff_mod('satride', true), false) or coalesce(_staff_mod('queue', true), false)) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if p_got is null then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'got'; end if;
  if not exists (select 1 from sessions where id = p_session and ask_shirt) then
    raise exception 'NOT_FOUND' using errcode = 'P0002', detail = 'session';
  end if;
  update queue_entries
     set shirt_got_at = case when p_got then coalesce(shirt_got_at, now()) end,
         shirt_got_by = case when p_got then coalesce(shirt_got_by, auth.uid()::text) end
   where session_id = p_session and customer_id = p_customer
     and coalesce(status, '') not in ('cancelled', 'removed');
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002', detail = 'booking'; end if;
  return p_got;
end $function$;
revoke execute on function public.staff_set_shirt_got(text, text, boolean) from public, anon;
grant  execute on function public.staff_set_shirt_got(text, text, boolean) to authenticated;

-- ── 4. app68-1: a non-admin does not delete an admin-only or free-rides tag ─────────────────────────────────────
create or replace function public._tags_admin_guard()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  /* the service role, cron, migrations and SECURITY DEFINER functions, and admins: as before */
  if current_user not in ('anon', 'authenticated') or coalesce((select is_admin()), false) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  /* everyone else (bh11 sql10-2): _is_vip reads the slug, _grant_auto_tags gives an auto_grant tag to every new
     account, and the app never changes the id, slug, auto_grant or locked flag, nor adds or deletes such a tag */
  if tg_op = 'INSERT' then
    if coalesce(new.auto_grant, false) or coalesce(new.locked, false) or new.id in ('tag_vip', 'tag_vvip') or lower(coalesce(new.slug, '')) in ('vip', 'vvip') then
      raise exception 'ADMIN_ONLY: tag' using errcode = '42501';
    end if;
    /* a new tag only admins give is an admin's to make (20261220170000) */
    if coalesce(new.settings ->> 'give', 'staff') = 'admin' or coalesce(new.settings ->> 'free', '') <> '' then
      raise exception 'ADMIN_ONLY: tag' using errcode = '42501';
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if coalesce(old.auto_grant, false) or coalesce(old.locked, false) or old.id in ('tag_vip', 'tag_vvip') or lower(coalesce(old.slug, '')) in ('vip', 'vvip') then
      raise exception 'ADMIN_ONLY: tag' using errcode = '42501';
    end if;
    /* a tag only admins give, or one with free rides, is an admin's to delete as it is an admin's to make: the delete
       takes it off every holder, and the undo (an insert) is refused (bh22 app68-1) (20261222210900) */
    if coalesce(old.settings ->> 'give', 'staff') = 'admin' or coalesce(old.settings ->> 'free', '') <> '' then
      raise exception 'ADMIN_ONLY: tag' using errcode = '42501';
    end if;
    return old;
  end if;
  if new.id is distinct from old.id or new.slug is distinct from old.slug
     or new.auto_grant is distinct from old.auto_grant or new.locked is distinct from old.locked then
    raise exception 'ADMIN_ONLY: tag' using errcode = '42501';
  end if;
  /* who gives a tag, and its free rides, are an admin's to change (20261220170000, 20261220180000) */
  if coalesce(new.settings ->> 'give', 'staff') is distinct from coalesce(old.settings ->> 'give', 'staff')
     or coalesce(new.settings ->> 'free', '') is distinct from coalesce(old.settings ->> 'free', '') then
    raise exception 'ADMIN_ONLY: tag' using errcode = '42501';
  end if;
  return new;
end $function$;
revoke all on function public._tags_admin_guard() from public, anon, authenticated;

-- ── 5. dbgrants-1: the rota is not written by the account it limits ─────────────────────────────────────────────
create or replace function public._session_crew_stamp()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if tg_op = 'UPDATE' then
    new.id := old.id;
    -- staff_move_session moves the night's crew with it (bh18 sql10-1) (20261119000300)
    if coalesce(current_setting('mm.session_move', true), '') <> '1' then new.session_id := old.session_id; end if;
    new.staff_user_id := old.staff_user_id;
    new.name := old.name;
    new.created_by := old.created_by;
    new.created_by_name := old.created_by_name;
    new.created_at := old.created_at;
    return new;
  end if;
  /* an account whose hours follow the rota does not write the rota: its access opens on these rows, so an admin adds
     the crew for it (bh22 dbgrants-1) (20261222210900). The service role and migrations (no signed-in account) pass. */
  if auth.uid() is not null and exists (select 1 from staff s where s.user_id = auth.uid() and s.role is distinct from 'admin'
                                          and jsonb_typeof(s.access_hours -> 'rota') = 'object') then
    raise exception 'ADMIN_ONLY: crew' using errcode = '42501';
  end if;
  if not exists (select 1 from staff s where s.user_id = new.staff_user_id and s.disabled_at is null
                   and s.role is distinct from 'volunteer')
     and not exists (select 1 from part_timers p where p.user_id = new.staff_user_id and p.active) then
    raise exception 'That person is not on the staff.' using errcode = 'P0001';
  end if;
  new.name := left(coalesce(
    (select nullif(btrim(s.display_name), '') from staff s where s.user_id = new.staff_user_id),
    (select nullif(btrim(p.name), '') from part_timers p where p.user_id = new.staff_user_id),
    (select nullif(split_part(u.email::text, '@', 1), '') from auth.users u where u.id = new.staff_user_id),
    'staff'), 120);
  new.created_at := now();
  new.created_by := auth.uid();
  new.created_by_name := left(coalesce(
    (select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()),
    auth.jwt() ->> 'email',
    'staff'), 120);
  return new;
end $function$;
revoke all on function public._session_crew_stamp() from public, anon, authenticated;

-- ── 6. dbgrants-6: the cake picture is in this project's own photos bucket ──────────────────────────────────────
create or replace function public.customer_set_cake(p_id text, p_token text, p_choice text, p_pic text default null)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare u text := btrim(coalesce(p_pic, ''));
begin
  if not _cust_token_ok(p_id, p_token) then return false; end if;
  if p_choice is null or p_choice not in ('pic', 'name') then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'cake';
  end if;
  if p_choice = 'pic' and (char_length(u) > 300
      /* this project's own photos bucket (production, or staging's on staging), not any project's (bh22 dbgrants-6) (20261222210900) */
      or u !~ '^https://(qpffkzmsfyilicwcsszz|jkfhiszcnuvoftvkzaye)\.supabase\.co/storage/v1/object/public/photos/p/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp)$') then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'cake_pic';
  end if;
  update customers set cake_choice = p_choice, cake_pic = case when p_choice = 'pic' then u end, cake_at = now()
   where id = p_id;
  return found;
end $function$;
revoke execute on function public.customer_set_cake(text, text, text, text) from public;
grant  execute on function public.customer_set_cake(text, text, text, text) to anon, authenticated;

-- DATA FIX: a stored picture on another host goes, and the member is asked again (guarded; a second run finds none).
update public.customers
   set cake_choice = null, cake_pic = null, cake_at = null
 where cake_pic is not null
   and cake_pic !~ '^https://(qpffkzmsfyilicwcsszz|jkfhiszcnuvoftvkzaye)\.supabase\.co/storage/v1/object/public/photos/p/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp)$';

-- ── 7. enh-platform-3: one ledger row per file ──────────────────────────────────────────────────────────────────
-- 20261109120000 was both lockers and volunteer_rework; volunteer_rework is 20261109120001 in the repo from now on.
insert into supabase_migrations.schema_migrations (version, name)
select '20261109120001', 'volunteer_rework'
 where to_regprocedure('public.volunteer_team_clock(text,text,text,bigint,text)') is not null
on conflict do nothing;
update supabase_migrations.schema_migrations set name = 'lockers'
 where version = '20261109120000' and name is distinct from 'lockers' and to_regclass('public.lockers') is not null;

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare d text;
begin
  if exists (select 1 from pg_proc p where p.oid in ('public._staff_writes_ok()'::regprocedure, 'public._session_crew_stamp()'::regprocedure,
               'public.staff_set_shirt(text,text)'::regprocedure, 'public.staff_set_shirt_got(text,text,boolean)'::regprocedure,
               'public.staff_app_claim(text,uuid,text,boolean,boolean)'::regprocedure, 'public.staff_app_merge(text,uuid,uuid[],text)'::regprocedure,
               'public.customer_set_cake(text,text,text,text)'::regprocedure)
               and not (p.prosecdef and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))) then
    raise exception 'bh22_db10: a function lost SECURITY DEFINER or its search_path';
  end if;
  if not exists (select 1 from pg_proc p where p.oid = 'public._tags_admin_guard()'::regprocedure
                   and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
    raise exception 'bh22_db10: _tags_admin_guard lost its search_path';
  end if;
  d := pg_get_functiondef('public._session_crew_stamp()'::regprocedure);
  if position('(20261119000300)' in d) = 0 or position('(20261222210900)' in d) = 0 then
    raise exception 'bh22_db10: _session_crew_stamp lost the session-move line or the rota guard';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.session_crew'::regclass and tgname = 'session_crew_stamp')
     or not exists (select 1 from pg_trigger where tgrelid = 'public.tags'::regclass and tgfoid = 'public._tags_admin_guard()'::regprocedure) then
    raise exception 'bh22_db10: the crew stamp or the tags guard trigger is missing';
  end if;
  if has_function_privilege('anon', 'public.staff_set_shirt(text,text)', 'execute')
     or has_function_privilege('anon', 'public.staff_set_shirt_got(text,text,boolean)', 'execute')
     or has_function_privilege('anon', 'public.staff_app_claim(text,uuid,text,boolean,boolean)', 'execute')
     or has_function_privilege('anon', 'public.staff_app_merge(text,uuid,uuid[],text)', 'execute')
     or not has_function_privilege('anon', 'public.customer_set_cake(text,text,text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public._staff_writes_ok()', 'execute') then
    raise exception 'bh22_db10: a grant is wrong';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public'
               and tablename in ('session_rota', 'bike_assignments', 'customer_ig_followers', 'learn_applications')
               and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
               and coalesce(qual, '') || coalesce(with_check, '') ~ 'is_staff\(\)'
               and not (tablename = 'bike_assignments' and cmd = 'DELETE')) then
    raise exception 'bh22_db10: a write policy still asks is_staff() alone';
  end if;
  if exists (select 1 from customers where cake_pic is not null
               and cake_pic !~ '^https://(qpffkzmsfyilicwcsszz|jkfhiszcnuvoftvkzaye)\.supabase\.co/') then
    raise exception 'bh22_db10: a cake picture on another host is still stored';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222210900', 'bh22_db10') on conflict do nothing;

commit;

-- check (read-only):
--   select (select count(*) from pg_policies where schemaname = 'public' and tablename in ('session_rota', 'bike_assignments', 'customer_ig_followers')
--             and (coalesce(qual, '') || coalesce(with_check, '')) like '%_staff_writes_ok%') as owner_guarded_policies,   -- 8
--          position('(20261222210900)' in pg_get_functiondef('public._session_crew_stamp()'::regprocedure)) > 0 as crew_guard,
--          position('(20261222210900)' in pg_get_functiondef('public._tags_admin_guard()'::regprocedure)) > 0 as tag_delete_guard,
--          position('(20261222210900)' in pg_get_functiondef('public.staff_set_shirt_got(text,text,boolean)'::regprocedure)) > 0 as shirt_guard,
--          (select string_agg(version || ' ' || name, ', ' order by version) from supabase_migrations.schema_migrations
--            where version in ('20261109120000', '20261109120001', '20261222210900')) as ledger;
-- check (dbgrants-1, for an admin to look at): crew rows a rota-following account added for itself
--   select c.session_id, c.name, c.role, c.created_at from public.session_crew c join public.staff s on s.user_id = c.staff_user_id
--    where c.created_by = c.staff_user_id and s.role is distinct from 'admin' and jsonb_typeof(s.access_hours -> 'rota') = 'object'
--    order by c.session_id;

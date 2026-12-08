-- ============================================================================
-- A front desk account that sees riders by first name only (the user, 2026-12-08: "create me a front desk role but i
-- want it to be very restricted ... i want customers first names only to be visible and no phone number are allowed
-- to be visible even no calls or whatsapp options").
--
-- The user's answers: Bookings + Sessions, Lockers + Waitlist and Workshop; check in and hand bikes, add walk-ins,
-- cancel and move bookings, take payments; no refunds, no house rides or discounts, no costs or totals, no rider edits;
-- the rider's first name, waiver and notes only (no age, nationality or tags); find a rider by QR, first name or booking
-- number; and the lock is held by the DATABASE, not only the screen.
--
-- How it holds, for an account whose staff.pii_min is true (_staff_pii_min()):
--   1. A RESTRICTIVE select policy, pii_min_block, on every table that holds a person's name or contact details: the
--      account reads none of their rows directly, so neither PostgREST nor Realtime sends it any.
--   2. Five masked views it reads instead (desk_queue_entries, desk_customers, desk_waitlist_v, desk_locker_rentals,
--      desk_workshop_jobs; _desk_views_build): the same columns, a name cut to its first word, and phones, emails,
--      birth date, nationality and the like null. Each view answers only this kind of account, inside its sections.
--      Writes go through an INSTEAD OF trigger (_desk_view_write): a hidden column can never be changed, a rider's
--      account is never edited, and the account's section edit right is checked.
--   3. staff_sync (the desk's copy of bookings and riders) reads the views for this account, and gives it no tags.
--   4. A PostgREST pre-request check (_pgrst_pre_request) refuses this account every database function outside the
--      list in _pii_min_rpcs(): the ones a desk needs, none of which returns a name or a number.
-- No other account sees any change: the policy and the check both ask _staff_pii_min() first, which is false.
-- A new column on one of the five tables is not in its view until `select public._desk_views_build();` runs again.
-- ============================================================================

begin;

alter table public.staff add column if not exists pii_min boolean not null default false;
comment on column public.staff.pii_min is
  'First names only (20261209120000): the account reads riders through the masked desk_* views; no phones, no emails.';

create or replace function public._staff_pii_min()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select s.pii_min from staff s where s.user_id = auth.uid() and s.disabled_at is null), false)
$$;
revoke all on function public._staff_pii_min() from public, anon;
grant execute on function public._staff_pii_min() to authenticated;

create or replace function public._first_name(p text)
returns text language sql immutable set search_path = public as $$
  select nullif(split_part(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), ' ', 1), '')
$$;

-- ---------------------------------------------------------------------------
-- 1. No direct read of a person's details
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'ambassadors', 'audit_log', 'care_cases', 'cashier_sales', 'community_applications', 'corporate_roster',
    'custom_bike_requests', 'customer_notes', 'customer_riders', 'customer_tags', 'customers', 'deposits',
    'desk_waitlist', 'found_items', 'id_badges', 'learn_applications', 'locker_rentals', 'market_shops',
    'member_interests', 'part_timers', 'pii_reveals', 'queue_entries', 'rider_registrations', 'session_crew',
    'session_rota', 'site_messages', 'staff_phones', 'store_suppliers', 'team_members', 'vendor_users',
    'vendor_venues', 'volunteer_certs', 'volunteer_sessions', 'volunteers', 'workshop_jobs']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists pii_min_block on public.%I', t);
      execute format('create policy pii_min_block on public.%I as restrictive for select to authenticated '
                     'using (not (select public._staff_pii_min()))', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. The masked views
-- ---------------------------------------------------------------------------
-- The columns a view shows cut (names) or empty (everything else listed). customers keeps only what a desk needs.
create or replace function public._pii_min_cols(p_tbl text)
returns text[] language sql stable set search_path = public as $$
  select case p_tbl
    when 'customers' then (
      select coalesce(array_agg(a.attname::text), '{}')
        from pg_attribute a
       where a.attrelid = 'public.customers'::regclass and a.attnum > 0 and not a.attisdropped
         and a.attname not in ('id', 'height', 'type_preference', 'created_at', 'default_pay', 'hidden_types',
                               'updated_at', 'merged_into', 'archived_at'))
    when 'queue_entries' then array['name', 'group_contact', 'email', 'phone', 'group_phone', 'vl', 'partner_ask']
    when 'desk_waitlist' then array['name', 'phone']
    when 'locker_rentals' then array['name']
    when 'workshop_jobs' then array['name', 'phone', 'email', 'pickup_address']
    else '{}'::text[] end
$$;
revoke all on function public._pii_min_cols(text) from public, anon;

create or replace function public._desk_view_name(p_tbl text)
returns text language sql immutable as $$
  select case p_tbl when 'desk_waitlist' then 'desk_waitlist_v' else 'desk_' || p_tbl end
$$;

create or replace function public._desk_view_write()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_base text := tg_argv[0];
  v_mod  text := tg_argv[1];
  v_hide text[] := public._pii_min_cols(tg_argv[0]);
  v_new  jsonb;
  v_old  jsonb;
  v_cols text;
  v_id   text;
begin
  if not public._staff_pii_min() or not public._staff_mod(v_mod, true) then
    raise exception 'PII_MIN' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    if v_base not in ('queue_entries', 'desk_waitlist', 'workshop_jobs') then
      raise exception 'PII_MIN' using errcode = '42501';
    end if;
    execute format('delete from public.%I where id::text = $1', v_base) using old.id::text;
    return old;
  end if;
  v_new := to_jsonb(new);
  if tg_op = 'INSERT' then
    -- a walk-in's typed number goes in; a column left out keeps the table's default
    select string_agg(quote_ident(e.k), ', ') into v_cols from jsonb_each(v_new) e(k, v) where e.v <> 'null'::jsonb;
    if v_cols is null then raise exception 'PII_MIN' using errcode = '22023'; end if;
    execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1) '
                   'returning id::text', v_base, v_cols) into v_id using v_new;
  else
    if v_base = 'customers' then raise exception 'PII_MIN' using errcode = '42501'; end if; -- no rider edits
    v_old := to_jsonb(old);
    if exists (select 1 from jsonb_each(v_new) e(k, v)
                where e.v is distinct from v_old -> e.k and (e.k = any(v_hide) or e.k = 'id')) then
      raise exception 'PII_MIN' using errcode = '42501';
    end if;
    select string_agg(quote_ident(e.k), ', ') into v_cols from jsonb_each(v_new) e(k, v) where e.v is distinct from v_old -> e.k;
    v_id := old.id::text;
    if v_cols is not null then
      execute format('update public.%1$I t set (%2$s) = (select %2$s from jsonb_populate_record(null::public.%1$I, $1)) '
                     'where t.id::text = $2', v_base, v_cols) using v_new, v_id;
    end if;
  end if;
  execute format('select * from public.%I where id::text = $1', public._desk_view_name(v_base)) into new using v_id;
  return new;
end $$;
revoke all on function public._desk_view_write() from public, anon, authenticated;

-- (Re)builds the five views from the tables as they stand. Run again after adding a column to one of them.
create or replace function public._desk_views_build()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  v_sel text;
  v_view text;
  v_hide text[];
begin
  for r in select * from (values
      ('queue_entries',  'queue',    '(select public._staff_mod(''queue''))'),
      ('customers',      'queue',    '((select public._staff_mod(''queue'')) or (select public._staff_mod(''workshop'')))'),
      ('desk_waitlist',  'queue',    '(select public._staff_mod(''queue''))'),
      ('locker_rentals', 'queue',    '(select public._staff_mod(''queue''))'),
      ('workshop_jobs',  'workshop', '(select public._staff_mod(''workshop''))')) v(tbl, sec, scope)
  loop
    v_view := public._desk_view_name(r.tbl);
    v_hide := public._pii_min_cols(r.tbl);
    select string_agg(case
             when a.attname = any(v_hide) and a.attname in ('name', 'name_ar', 'group_contact')
               then format('public._first_name(t.%I) as %I', a.attname, a.attname)
             when a.attname = any(v_hide)
               then format('null::%s as %I', format_type(a.atttypid, a.atttypmod), a.attname)
             else format('t.%I', a.attname) end, ', ' order by a.attnum)
      into v_sel
      from pg_attribute a
     where a.attrelid = ('public.' || r.tbl)::regclass and a.attnum > 0 and not a.attisdropped;
    execute format('drop view if exists public.%I', v_view);
    execute format('create view public.%I with (security_barrier = true) as select %s from public.%I t '
                   'where (select public._staff_pii_min()) and %s', v_view, v_sel, r.tbl, r.scope);
    execute format('revoke all on public.%I from public, anon', v_view);
    execute format('grant select, insert, update, delete on public.%I to authenticated', v_view);
    execute format('create trigger desk_write instead of insert or update or delete on public.%I '
                   'for each row execute function public._desk_view_write(%L, %L)', v_view, r.tbl, r.sec);
  end loop;
end $$;
revoke all on function public._desk_views_build() from public, anon, authenticated;

select public._desk_views_build();

-- ---------------------------------------------------------------------------
-- 3. staff_sync: the masked views for this account (live text of 20260924230000 + 20261007200000 +
--    20261111200000, unchanged for everyone else; still STABLE, invoker, the same search_path)
-- ---------------------------------------------------------------------------
create or replace function public.staff_sync(p_table text, p_since timestamp with time zone default null::timestamp with time zone, p_cut text default null::text)
 returns jsonb
 language plpgsql
 stable
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_rows jsonb;
  v_del  jsonb := '[]'::jsonb;
  v_min  boolean := public._staff_pii_min();  -- first names only (20261209120000)
begin
  if not is_staff() then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if p_table = 'queue_entries' and v_min then
    select coalesce(jsonb_agg(to_jsonb(q) order by q.session_id, q.queue_num, q.id), '[]'::jsonb)
      into v_rows
      from desk_queue_entries q
     where (p_since is null or q.updated_at > p_since)
       and (p_cut is null or q.session_date >= p_cut);
  elsif p_table = 'queue_entries' then
    select coalesce(jsonb_agg(to_jsonb(q) order by q.session_id, q.queue_num, q.id), '[]'::jsonb)
      into v_rows
      from queue_entries q
     where (p_since is null or q.updated_at > p_since)
       and (p_cut is null or q.session_date >= p_cut);
  elsif p_table = 'customers' and v_min then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', c.id, 'name', c.name, 'email', null, 'phone', null, 'height', c.height,
             'type_preference', c.type_preference, 'gender', null, 'birth_date', null,
             'country', null, 'city', null, 'nationality', null, 'socials', null,
             'created_at', c.created_at, 'default_pay', c.default_pay, 'hidden_types', c.hidden_types,
             'fix_fields', null, 'apple_email', null, 'ride_news_at', null,
             'ride_news', null, 'deletion_requested_at', null, 'updated_at', c.updated_at,
             'merged_into', c.merged_into, 'heard_from', null, 'profession', null, 'workplace', null,
             'whatsapp_same', null, 'whatsapp', null)
             order by c.created_at, c.id), '[]'::jsonb)
      into v_rows
      from desk_customers c
     where (p_since is null or c.updated_at > p_since) and c.archived_at is null;
  elsif p_table = 'customers' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', c.id, 'name', c.name, 'email', c.email, 'phone', c.phone, 'height', c.height,
             'type_preference', c.type_preference, 'gender', c.gender, 'birth_date', c.birth_date,
             'country', c.country, 'city', c.city, 'nationality', c.nationality, 'socials', c.socials,
             'created_at', c.created_at, 'default_pay', c.default_pay, 'hidden_types', c.hidden_types,
             'fix_fields', c.fix_fields, 'apple_email', c.apple_email, 'ride_news_at', c.ride_news_at,
             'ride_news', c.ride_news, 'deletion_requested_at', c.deletion_requested_at, 'updated_at', c.updated_at,
             'merged_into', c.merged_into, 'heard_from', c.heard_from, 'profession', c.profession, 'workplace', c.workplace,
             'whatsapp_same', c.whatsapp_same, 'whatsapp', c.whatsapp)  -- (20261007200000)
             order by c.created_at, c.id), '[]'::jsonb)
      into v_rows
      from customers c
     where (p_since is null or c.updated_at > p_since) and c.archived_at is null;  -- archived: not on the desk (20261111200000)
  elsif p_table = 'customer_tags' and v_min then
    v_rows := '[]'::jsonb;  -- no tags for first-names-only accounts
  elsif p_table = 'customer_tags' then
    select coalesce(jsonb_agg(to_jsonb(t) order by t.customer_id, t.tag_id), '[]'::jsonb)
      into v_rows
      from customer_tags t
     where p_since is null or t.updated_at > p_since;
  else
    raise exception 'staff_sync: unknown table %', p_table using errcode = '22023';
  end if;
  if p_since is not null then
    select coalesce(jsonb_agg(jsonb_build_object('id', d.row_id, 'at', d.deleted_at) order by d.deleted_at), '[]'::jsonb)
      into v_del
      from sync_deletions d
     where d.tbl = p_table and d.deleted_at > p_since;
    -- an account archived since goes from the desk's copy as a deleted one does (20261111200000); read through a
    -- definer, as this function runs as the staffer and the staff policy no longer shows archived rows
    if p_table = 'customers' then
      v_del := v_del || _staff_archived_since(p_since);
    end if;
  end if;
  return jsonb_build_object('now', now(), 'rows', v_rows, 'deleted', v_del);
end
$function$;

-- ---------------------------------------------------------------------------
-- 4. Only the desk's own functions
-- ---------------------------------------------------------------------------
create or replace function public._pii_min_rpcs()
returns text[] language sql immutable as $$
  select array[
    -- the account itself, sign-in, the operator gate
    'staff_my_settings', 'staff_my_prefs', 'staff_mark_pwd_changed', 'staff_last_seen', 'staff_sign_in_methods',
    'staff_passkeys', 'staff_passkey_remove', 'staff_operator_list', 'staff_check_operator_pin', 'staff_pin_approve',
    'staff_set_operator_pin', 'staff_store_mode', 'staff_market_mode',
    -- the desk's lists (staff_sync answers masked rows)
    'staff_sync', 'list_sessions', 'locker_board', 'staff_helper_days', 'staff_care_marks', 'staff_sat_marks',
    'staff_title_auto_holders', 'sport_option_list', 'badge_catalog',
    -- bookings: check in, hand and take back bikes, waivers, move, give a place
    'staff_checkin', 'staff_bulk_checkin', 'staff_return', 'staff_bulk_return', 'staff_close_out', 'staff_swap_bike',
    'staff_resolve_bike', 'staff_link_tag', 'staff_give_spot', 'staff_offer_spot', 'staff_cancel_held',
    'staff_move_session', 'staff_record_waiver', 'staff_collect_set', 'staff_rider_party_move', 'staff_bike_private',
    -- lockers
    'staff_locker_assign', 'staff_locker_paid', 'staff_locker_reserve', 'staff_locker_return', 'staff_locker_sweep',
    'staff_locker_walkup', 'staff_locker_edit',
    -- workshop
    'staff_bike_check_clear',
    -- taking a payment
    'staff_wallet', 'staff_wallet_balances', 'staff_wallet_pay_booking',
    -- a walk-in's new account
    'customer_signup', 'customer_exists']
$$;

create or replace function public._pgrst_pre_request()
returns void language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_path text := coalesce(current_setting('request.path', true), '');
  v_fn text;
begin
  if v_path not like '/rpc/%' or auth.uid() is null then return; end if;
  if not public._staff_pii_min() then return; end if;
  v_fn := split_part(substr(v_path, 6), '?', 1);
  if v_fn = any(public._pii_min_rpcs()) then return; end if;
  raise exception 'PII_MIN' using errcode = '42501', detail = v_fn;
end $$;
revoke all on function public._pgrst_pre_request() from public;
grant execute on function public._pgrst_pre_request() to anon, authenticated;

alter role authenticator set pgrst.db_pre_request to 'public._pgrst_pre_request';
notify pgrst, 'reload config';

insert into supabase_migrations.schema_migrations (version, name)
values ('20261209120000', 'desk_first_names_only') on conflict (version) do nothing;

commit;

-- Read-only check after applying (expect: true, 35, 5, true, true, true, true):
-- select exists (select 1 from information_schema.columns where table_name = 'staff' and column_name = 'pii_min') as col,
--        (select count(*) from pg_policies where policyname = 'pii_min_block' and permissive = 'RESTRICTIVE') as blocks,
--        (select count(*) from pg_views where schemaname = 'public'
--           and viewname in ('desk_queue_entries', 'desk_customers', 'desk_waitlist_v', 'desk_locker_rentals', 'desk_workshop_jobs')) as views,
--        position('desk_queue_entries' in pg_get_functiondef('public.staff_sync(text,timestamptz,text)'::regprocedure)) > 0 as sync_masks,
--        not (select p.prosecdef from pg_proc p where p.oid = 'public.staff_sync(text,timestamptz,text)'::regprocedure) as sync_invoker,
--        (select rolconfig::text like '%pgrst.db_pre_request=public._pgrst_pre_request%' from pg_roles where rolname = 'authenticator') as pre_request,
--        exists (select 1 from supabase_migrations.schema_migrations where version = '20261209120000') as ledger;

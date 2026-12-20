-- ============================================================================
-- 20261220180000_tag_free_rides
--
-- Free rides as a tag setting (the user, 2026-12-20: "add free rides as a tag setting too"). tags.settings.free:
-- 'all' puts every booking of the holder on the house (VVIP's terms), 'bikes' bike rentals only (VIP's terms: a
-- session with our bike, never their own bike), absent or '' nothing. An archived tag (hidden_at) gives nothing.
--
--  1. _tag_free(customer): 'all', 'bikes' or null, from the account's active grants.
--  2. _tag_house(customer, session), the one rule _apply_default_pay, customer_create_booking, customer_booking_update
--     and _house_earned read: VVIP or a free-everything tag 'all'; VIP or a bike-rentals tag the rented types on a
--     bike session; else null (default_pay decides), as before. Header as live: sql stable security definer.
--  3. customer_profile: the rider's own app and the website read default_pay 'house' / 'vip' from it, so a holder sees
--     the ride free before booking. Road Carbon stays hidden for the VIP tags only.
--  4. Money is an admin's: only an admin sets or changes settings.free (_tags_admin_guard) and only an admin gives or
--     takes a tag with free rides (_tag_give_guard). Both stay invoker, headers as 20261220170000.
--
-- Rollback: re-run _tag_house and customer_profile from 20261206120000_vvip_tag.sql, the two guards from
-- 20261220170000_tag_settings.sql, then drop function _tag_free(text).
-- ============================================================================

begin;

create or replace function public._tag_free(p_customer text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when bool_or(tg.settings ->> 'free' = 'all') then 'all'
              when bool_or(tg.settings ->> 'free' = 'bikes') then 'bikes' end
    from customer_tags ct
    join tags tg on tg.id = ct.tag_id
   where p_customer is not null
     and ct.customer_id = p_customer
     and tg.hidden_at is null
     and tg.settings ->> 'free' in ('all', 'bikes')
     and _ctag_active(ct.starts_at, ct.expires_at);
$function$;
revoke all on function public._tag_free(text) from public, anon, authenticated;

create or replace function public._tag_house(p_customer text, p_session text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case
    when p_customer is null then null
    when _is_vvip(p_customer) then 'all'
    when _tag_free(p_customer) = 'all' then 'all'
    when _is_vip(p_customer) or _tag_free(p_customer) = 'bikes' then
      case when coalesce(_session_kind(p_session), '') in
                ('event','swim','workshop','runher','vlap','arena','defe5k','blood','yoga','farm','ktri', 't100r','paint','ktbus')
           then ''
           else (select concat_ws(',', string_agg(distinct r.type, ','), 'Any') from ride_prices r where r.type <> 'Own')
      end
  end;
$function$;

create or replace function public.customer_profile(p_id text, p_token text)
 returns table(id text, name text, email text, phone text, height integer, type_preference text, created_at text, birth_date text, country text, city text, photo text, gender text, nationality text, socials jsonb, hidden_types text, default_pay text)
 language plpgsql
 stable security definer
 set search_path to 'public', 'extensions'
as $function$
declare _tier text; _free text;
begin
  if not _cust_token_ok(p_id,p_token) then return; end if;
  _tier := case when _is_vvip(p_id) then 'vvip' when _is_vip(p_id) then 'vip' end;
  _free := _tag_free(p_id);
  return query select c.id, c.name, c.email, c.phone, c.height, c.type_preference,
    c.created_at, c.birth_date, c.country, c.city, c.photo, c.gender, c.nationality, c.socials,
    case when _tier is not null and not ('Road Carbon' = any(string_to_array(replace(coalesce(c.hidden_types, ''), ', ', ','), ',')))
         then concat_ws(',', nullif(c.hidden_types, ''), 'Road Carbon')
         else c.hidden_types end,
    case when _tier = 'vvip' or _free = 'all' then 'house' when _tier = 'vip' or _free = 'bikes' then 'vip' else c.default_pay end
  from customers c where c.id = p_id;
end $function$;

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

create or replace function public._tag_give_guard()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
declare v_tag text; v_admin_only boolean;
begin
  /* the service role, cron and SECURITY DEFINER functions (merging and archiving accounts), and admins pass */
  if current_user not in ('anon', 'authenticated') or coalesce((select is_admin()), false) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  v_tag := case when tg_op = 'DELETE' then old.tag_id else new.tag_id end;
  /* only admins give a tag that says so, or one with free rides (20261220180000) */
  select coalesce(settings ->> 'give', 'staff') = 'admin' or coalesce(settings ->> 'free', '') in ('all', 'bikes')
    into v_admin_only from public.tags where id = v_tag;
  if tg_op = 'UPDATE' and not coalesce(v_admin_only, false) and old.tag_id is distinct from new.tag_id then
    select coalesce(settings ->> 'give', 'staff') = 'admin' or coalesce(settings ->> 'free', '') in ('all', 'bikes')
      into v_admin_only from public.tags where id = old.tag_id;
  end if;
  if coalesce(v_admin_only, false) then
    raise exception 'ADMIN_ONLY: only an admin gives or takes this tag' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261220180000', 'tag_free_rides') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   (select prosecdef from pg_proc where oid = 'public._tag_free(text)'::regprocedure) as free_definer,
--   (select prosecdef from pg_proc where oid = 'public._tag_house(text,text)'::regprocedure) as house_definer,
--   (select prosecdef from pg_proc where oid = 'public.customer_profile(text,text)'::regprocedure) as profile_definer,
--   pg_get_functiondef('public._tag_house(text,text)'::regprocedure) like '%_tag_free%' as house_reads_free,
--   not has_function_privilege('anon', 'public._tag_free(text)', 'execute') as free_closed,
--   not exists (select 1 from public.tags where settings ? 'free') as no_free_yet,
--   exists (select 1 from supabase_migrations.schema_migrations where version = '20261220180000' and name = 'tag_free_rides') as ledger;

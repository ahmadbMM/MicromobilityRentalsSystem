-- ============================================================================
-- The VVIP tag, and VIP narrowed to bike rentals (the user, 2026-12-06: "add a new vvip tag and make everything that
-- applies on vip tag apply on it, then change the vip tag to only put bike rentals on the house not other than that,
-- for example vips must pay for bus shuttles tee painting workshop running victory lap etc.. but only bike rentals are
-- free on all sessions and hide carbon bikes from them"). Picks on the decision page (artifact Fn1rx6kopZWsnaMVxFhXXM):
-- Road Carbon hidden for VVIP too, the 30 VIP holders stay VIP, a VIP's own bike pays, VIP rows already made free on a
-- paid non-bike session are charged.
--
-- While a grant is active its holder:
--   * VVIP (tag_vvip, slug vvip): every booking on the house, whatever the session or bike type: what VIP gave until
--     today (20260929090000), under the same rule (the account's own name, one free row per ride).
--   * VIP (tag_vip): on the house only on a session with our bike (_session_kind is not one of the kinds without a
--     bike: event, swim, workshop, runher, vlap, arena, defe5k, blood, yoga, farm, ktri, paint, ktbus), and only on a
--     bike type we rent (ride_prices, so never 'Own'). Everything else pays its fare.
--   * Both: Road Carbon hidden from their own booking (customer_profile, _vip_no_carbon, _type_room_else).
--   * A tier outranks customers.default_pay, as VIP always did.
--
-- 1. tags: tag_vvip (locked, champagne #b08d57).
-- 2. _is_vvip(customer); _tag_house(customer, session): the tier's covered types ('all', a list, '' for none) or null.
-- 3. _apply_default_pay, _house_earned (+ a session-aware overload; the guards and _promo_free_drop pass the session).
-- 4. customer_create_booking, customer_booking_update: patched in place from their live text (skipped when patched).
-- 5. customer_profile: default_pay 'house' for a VVIP, 'vip' for a VIP (the app's _housePayTypes reads 'vip' as bike
--    rentals only); Road Carbon among the hidden types for both.
-- 6. _vip_no_carbon, _type_room_else: VVIP too.
-- 7. _tags_admin_guard, _vip_tag_guard: tag_vvip is guarded as tag_vip; staff_set_vvip is its door (PIN + manager).
-- 8. Once: upcoming VIP rows on a non-bike session that are free by the tag (own name, paid, 0, no code) and whose
--    fare is above 0 go back to unpaid at that fare.
--
-- Rollback: re-run 20260929090000's customer_profile and _vip_no_carbon, the live _apply_default_pay before this file
-- (the VIP 'all' clause), _house_earned's 3-argument body with _is_vip in place of _tag_house; in customer_create_booking
-- and customer_booking_update put the _is_vip clauses back; drop functions staff_set_vvip, _house_earned(text,text,text,
-- text), _tag_house, _is_vvip; delete from customer_tags where tag_id = 'tag_vvip'; delete from tags where id = 'tag_vvip'.
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

insert into public.tags (id, slug, name, color, description, auto_grant, locked, created_at)
values ('tag_vvip', 'vvip', 'VVIP', '#b08d57',
        'Always on the house, every session and bike type; Road Carbon is hidden from their own booking.',
        false, true, (extract(epoch from now()) * 1000)::bigint)
on conflict (id) do nothing;

update public.tags
   set description = 'Bike rentals on the house on every session; other sessions and their own bike pay. Road Carbon is hidden from their own booking.'
 where id = 'tag_vip'
   and description = 'Always on the house, every bike type; Road Carbon is hidden from their own booking.';

create or replace function public._is_vvip(p_customer text)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select p_customer is not null and exists (
    select 1
      from customer_tags ct
      join tags tg on tg.id = ct.tag_id
     where ct.customer_id = p_customer
       and lower(tg.slug) = 'vvip'
       and _ctag_active(ct.starts_at, ct.expires_at));
$$;
revoke execute on function public._is_vvip(text) from public, anon, authenticated;

-- The bike types the holder's tier puts on the house on a session: 'all' (VVIP), the rented types plus 'Any' (VIP on a
-- session with our bike, or a session not known), '' (VIP on a session without one), or null (no tier: the account's
-- default payment decides).
create or replace function public._tag_house(p_customer text, p_session text)
returns text
language sql stable security definer set search_path to 'public'
as $$
  select case
    when p_customer is null then null
    when _is_vvip(p_customer) then 'all'
    when _is_vip(p_customer) then
      case when coalesce(_session_kind(p_session), '') in
                ('event','swim','workshop','runher','vlap','arena','defe5k','blood','yoga','farm','ktri','paint','ktbus')
           then ''
           else (select concat_ws(',', string_agg(distinct r.type, ','), 'Any') from ride_prices r where r.type <> 'Own')
      end
  end;
$$;
revoke execute on function public._tag_house(text, text) from public, anon, authenticated;

create or replace function public._apply_default_pay()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare _dp text; _nm text; _house text;
begin
  -- customer_create_booking sends the holder's own free row already paid, having judged the one free
  -- row per ride before the insert. A second booking sent at the same moment judged it too; it has
  -- waited on the ride-cap lock (the cap triggers fire before this one) and now sees the first, so
  -- it pays (20261014120000).
  if new.customer_id is not null and coalesce(new.paid, false) and coalesce(new.price, 0) = 0
     and coalesce(auth.role(), '') in ('anon', 'authenticated') and not is_staff()
     and coalesce(new.status, '') not in ('cancelled', 'removed')
     and _house_taken(new.customer_id, new.session_id, new.id) then
    new.paid := false;
    new.price := null;
  end if;
  if new.customer_id is null or coalesce(new.paid, false)
     or coalesce(new.status, '') in ('cancelled', 'removed') then
    return new;
  end if;
  select c.default_pay, c.name into _dp, _nm from customers c where c.id = new.customer_id;
  _house := _tag_house(new.customer_id, new.session_id);   -- VVIP every type; VIP bike rentals only (20261206120000)
  if _house is null then
    if coalesce(_dp, '') like 'house%' then
      _house := case when _dp = 'house' then 'all' else substring(_dp from 7) end;
    else
      return new;
    end if;
  end if;
  if lower(btrim(coalesce(new.name, ''))) = lower(btrim(coalesce(_nm, '')))
     and (_house = 'all' or coalesce(nullif(new.type_preference, ''), 'Any') = any(string_to_array(_house, ',')))
     -- The holder rides once: one free row in their own name per ride (20261005210000).
     and not _house_taken(new.customer_id, new.session_id, new.id) then
    new.paid := true;
    new.price := 0;
    new.promo_code := null;   -- a free row spends no code (20261005210000)
  end if;
  return new;
end $$;
revoke execute on function public._apply_default_pay() from public, anon, authenticated;

-- Whether a free row is the holder's own by their terms on that session (the tier, else the default payment).
create or replace function public._house_earned(p_customer text, p_name text, p_type text, p_session text)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select p_customer is not null and exists (
    select 1
      from customers c
      cross join lateral (select _tag_house(c.id, p_session) h) t
     where c.id = p_customer
       and lower(btrim(coalesce(c.name, ''))) = lower(btrim(coalesce(p_name, '')))
       and case when t.h is not null
                then t.h = 'all' or coalesce(nullif(p_type, ''), 'Any') = any(string_to_array(t.h, ','))
                else coalesce(c.default_pay, '') = 'house'
                     or (coalesce(c.default_pay, '') like 'house:%'
                         and coalesce(nullif(p_type, ''), 'Any') = any(string_to_array(substring(c.default_pay from 7), ',')))
           end);
$$;
revoke execute on function public._house_earned(text, text, text, text) from public, anon, authenticated;
grant execute on function public._house_earned(text, text, text, text) to service_role;

-- The three-argument form, for any caller that has no session: a session not known counts as one with a bike.
create or replace function public._house_earned(p_customer text, p_name text, p_type text)
returns boolean
language sql stable security definer set search_path to 'public'
as $$ select _house_earned(p_customer, p_name, p_type, null::text); $$;
revoke execute on function public._house_earned(text, text, text) from public, anon, authenticated;

-- The guards and the promo drop judge a free row on its own session.
do $$
declare f text; d text; n text;
begin
  foreach f in array array['public._house_guard()', 'public._house_insert_guard()', 'public._promo_free_drop()'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('new.type_preference, new.session_id)' in d) > 0 then continue; end if;
    n := replace(d, '_house_earned(new.customer_id, new.name, new.type_preference)',
                    '_house_earned(new.customer_id, new.name, new.type_preference, new.session_id)');
    if n = d then raise exception '%: its _house_earned call was not found - patch it by hand', f; end if;
    execute n;
  end loop;
end $$;

-- customer_create_booking: the tier's types on this ride (s is the ride, read before this block).
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure);
  if position('_tag_house(p_id, s.id)' in d) > 0 then return; end if;
  n := replace(d, $a$  if _is_vip(p_id) then
    _house := 'all';                                   -- VIP (20260929090000): every type
  elsif coalesce(cust.default_pay,'') like 'house%' then$a$,
$a$  _house := _tag_house(p_id, s.id);                   -- VVIP every type; VIP bike rentals only (20261206120000)
  if _house is not null then
    null;
  elsif coalesce(cust.default_pay,'') like 'house%' then$a$);
  if n = d then raise exception 'customer_create_booking: its VIP block was not found - patch it by hand'; end if;
  execute n;
end $$;

-- customer_booking_update: a free row changing type, or moving to another ride, keeps its free place only while the
-- tier (else the default payment) still covers it there; a VIP's free bike row moved onto a ride without a bike pays.
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.customer_booking_update(text,text,text,jsonb)'::regprocedure);
  if position('_tag_house(p_id, coalesce(_to.id, q.session_id))' in d) > 0 then return; end if;
  n := replace(d, $a$      if _type is not null and _type is distinct from q.type_preference then
        _dp := coalesce(_cu.default_pay, '');
        _house := case when _is_vip(p_id) then 'all'   -- a VIP rides free on every type (20261005210000)
                       when _dp = 'house' then 'all' when _dp like 'house:%' then substring(_dp from 7) end;
        if _house is null or not (_house = 'all' or _type = any(string_to_array(_house, ','))) then _unpay := true; end if;$a$,
$a$      if (_type is not null and _type is distinct from q.type_preference)
         or (_move and _tag_house(p_id, coalesce(_to.id, q.session_id)) is not null) then   -- (20261206120000)
        _dp := coalesce(_cu.default_pay, '');
        _house := coalesce(_tag_house(p_id, coalesce(_to.id, q.session_id)),   -- VVIP every type; VIP bike rentals only
                  case when _dp = 'house' then 'all' when _dp like 'house:%' then substring(_dp from 7) end);
        if _house is null or not (_house = 'all'
             or coalesce(nullif(coalesce(_type, q.type_preference), ''), 'Any') = any(string_to_array(_house, ','))) then
          _unpay := true;
        end if;$a$);
  if n = d then raise exception 'customer_booking_update: its VIP block was not found - patch it by hand'; end if;
  execute n;
end $$;

create or replace function public.customer_profile(p_id text, p_token text)
 returns table(id text, name text, email text, phone text, height integer, type_preference text, created_at text, birth_date text, country text, city text, photo text, gender text, nationality text, socials jsonb, hidden_types text, default_pay text)
 language plpgsql
 stable security definer
 set search_path to 'public', 'extensions'
as $function$
declare _tier text;
begin
  if not _cust_token_ok(p_id,p_token) then return; end if;
  _tier := case when _is_vvip(p_id) then 'vvip' when _is_vip(p_id) then 'vip' end;
  return query select c.id, c.name, c.email, c.phone, c.height, c.type_preference,
    c.created_at, c.birth_date, c.country, c.city, c.photo, c.gender, c.nationality, c.socials,
    case when _tier is not null and not ('Road Carbon' = any(string_to_array(replace(coalesce(c.hidden_types, ''), ', ', ','), ',')))
         then concat_ws(',', nullif(c.hidden_types, ''), 'Road Carbon')
         else c.hidden_types end,
    -- VVIP: on the house, every type and session; VIP: 'vip', bike rentals only (20261206120000)
    case when _tier = 'vvip' then 'house' when _tier = 'vip' then 'vip' else c.default_pay end
  from customers c where c.id = p_id;
end $function$;

create or replace function public._vip_no_carbon()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  if new.type_preference is distinct from 'Road Carbon' or new.customer_id is null then return new; end if;
  if tg_op = 'UPDATE' and old.type_preference is not distinct from new.type_preference then return new; end if;
  if not is_staff() and (_is_vip(new.customer_id) or _is_vvip(new.customer_id)) then   -- VVIP too (20261206120000)
    new.type_preference := 'Road';
  end if;
  return new;
end $$;
revoke execute on function public._vip_no_carbon() from public, anon, authenticated;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public._type_room_else(sessions,text,text)'::regprocedure);
  if position('_is_vvip(p_cust)' in d) > 0 then return; end if;
  n := replace(d, 'if _is_vip(p_cust) then', 'if _is_vip(p_cust) or _is_vvip(p_cust) then');
  if n = d then raise exception '_type_room_else: its VIP line was not found - patch it by hand'; end if;
  execute n;
end $$;

do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public._tags_admin_guard()'::regprocedure);
  if position('tag_vvip' in d) > 0 then return; end if;
  n := replace(replace(d,
    $a$new.id = 'tag_vip' or lower(coalesce(new.slug, '')) = 'vip'$a$,
    $a$new.id in ('tag_vip', 'tag_vvip') or lower(coalesce(new.slug, '')) in ('vip', 'vvip')$a$),
    $a$old.id = 'tag_vip' or lower(coalesce(old.slug, '')) = 'vip'$a$,
    $a$old.id in ('tag_vip', 'tag_vvip') or lower(coalesce(old.slug, '')) in ('vip', 'vvip')$a$);
  if n = d or position($a$new.id in ('tag_vip', 'tag_vvip')$a$ in n) = 0 or position($a$old.id in ('tag_vip', 'tag_vvip')$a$ in n) = 0 then
    raise exception '_tags_admin_guard: its VIP lines were not found - patch it by hand';
  end if;
  execute n;
end $$;

create or replace function public._vip_tag_guard()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare v boolean;
begin
  if tg_op = 'INSERT' then
    v := new.tag_id in ('tag_vip', 'tag_vvip');
  elsif tg_op = 'DELETE' then
    v := old.tag_id in ('tag_vip', 'tag_vvip');
  else
    v := (new.tag_id in ('tag_vip', 'tag_vvip') or old.tag_id in ('tag_vip', 'tag_vvip'))
         and (new.customer_id is distinct from old.customer_id or new.tag_id is distinct from old.tag_id
              or new.starts_at is distinct from old.starts_at or new.expires_at is distinct from old.expires_at);
  end if;
  if coalesce(v, false)
     and coalesce(current_setting('mm.vip_ok', true), '') <> '1'      -- staff_set_vip, staff_set_vvip
     and coalesce(auth.role(), '') = 'authenticated' then             -- not the service role, cron or a migration
    if is_staff() and not is_admin() then
      raise exception 'VIP_APPROVAL: giving or taking the VIP or VVIP tag asks the on-the-house approval now. Reload the page and try again.'
        using errcode = 'P0001', hint = 'staff_set_vip';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke execute on function public._vip_tag_guard() from public, anon, authenticated;

-- VVIP's door: staff_set_vip's own rules (the operator's PIN; a grant over Settings' limit asks a manager, at the
-- dearest fare) on tag_vvip.
create or replace function public.staff_set_vvip(p_customers text[], p_on boolean default true, p_starts_at bigint default null,
  p_expires_at bigint default null, p_op text default null, p_approval text default null)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_ids text[]; v_amt numeric := 0; v_by text; v_rows jsonb; v_gone text[];
  v_now bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if coalesce(cardinality(p_customers), 0) > 5000 then raise exception 'TOO_MANY' using errcode = '22023'; end if;
  select array_agg(distinct c.id) into v_ids from customers c where c.id = any(coalesce(p_customers, '{}'::text[]));
  if v_ids is null then return jsonb_build_object('ok', true, 'rows', '[]'::jsonb, 'ids', '[]'::jsonb); end if;
  if coalesce(p_on, true) and p_expires_at is not null and p_expires_at <= greatest(coalesce(p_starts_at, v_now), v_now) then
    raise exception 'BAD_WINDOW' using errcode = '22023';
  end if;
  if not _pin_ok(p_op, p_approval) then raise exception 'PIN_REQUIRED' using errcode = '42501'; end if;
  if coalesce(p_on, true) then
    select coalesce(max(r.price), 0) into v_amt from ride_prices r where r.type <> 'Own';
    if not _mgr_ok('house', v_amt, p_approval) then raise exception 'MANAGER_REQUIRED' using errcode = '42501'; end if;
    v_by := left(coalesce(nullif(btrim(coalesce(p_op, '')), ''),
                          (select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()), 'staff'), 60);
    perform set_config('mm.vip_ok', '1', true);
    delete from customer_tags
     where tag_id = 'tag_vvip' and customer_id = any(v_ids) and expires_at is not null and expires_at <= v_now;
    with ins as (
      insert into customer_tags (customer_id, tag_id, added_by, added_at, starts_at, expires_at)
      select i, 'tag_vvip', v_by, v_now, p_starts_at, p_expires_at from unnest(v_ids) i
      on conflict (customer_id, tag_id) do nothing
      returning *)
    select coalesce(jsonb_agg(to_jsonb(ins)), '[]'::jsonb) into v_rows from ins;
    perform set_config('mm.vip_ok', '', true);
    return jsonb_build_object('ok', true, 'amount', v_amt, 'rows', v_rows);
  end if;
  perform set_config('mm.vip_ok', '1', true);
  with del as (delete from customer_tags where tag_id = 'tag_vvip' and customer_id = any(v_ids) returning customer_id)
  select coalesce(array_agg(customer_id), '{}'::text[]) into v_gone from del;
  perform set_config('mm.vip_ok', '', true);
  return jsonb_build_object('ok', true, 'ids', to_jsonb(v_gone));
end $function$;
revoke execute on function public.staff_set_vvip(text[], boolean, bigint, bigint, text, text) from public, anon;
grant execute on function public.staff_set_vvip(text[], boolean, bigint, bigint, text, text) to authenticated, service_role;

-- 8. Once: a VIP's upcoming free row on a session without a bike, free by the tag (own name, no code), whose fare is
--    above 0, goes back to unpaid at that fare (the user's pick: charge them). Past rides are never changed.
update public.queue_entries q
   set paid = false, price = f.fare
  from customers c,
       sessions s,
       lateral (select _fare_now(q.session_id, q.id, q.type_preference) fare) f
 where c.id = q.customer_id and s.id = q.session_id
   and _is_vip(q.customer_id) and not _is_vvip(q.customer_id)
   and _tag_house(q.customer_id, q.session_id) = ''
   and coalesce(q.status, '') in ('waiting', 'waitlist', 'active')
   and coalesce(q.paid, false) and coalesce(q.price, 0) = 0 and coalesce(q.promo_code, '') = ''
   and coalesce(q.wallet_paid, 0) = 0 and q.pay_method is null
   and lower(btrim(coalesce(q.name, ''))) = lower(btrim(coalesce(c.name, '')))
   and left(coalesce(s.session_date, q.session_date, ''), 10) >= to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD')
   and coalesce(f.fare, 0) > 0;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261206120000', 'vvip_tag')
on conflict do nothing;

commit;

-- Check (read only):
-- select (select count(*) from tags where id = 'tag_vvip') vvip_tag,
--        (select count(*) from customer_tags where tag_id = 'tag_vip') vip_holders,
--        (select prosecdef from pg_proc where proname = '_tag_house') tag_house_definer,
--        (select prosecdef from pg_proc where proname = 'staff_set_vvip') set_vvip_definer,
--        position('_tag_house(p_id, s.id)' in pg_get_functiondef('public.customer_create_booking(text,text,jsonb)'::regprocedure)) > 0 ccb,
--        position('_tag_house(p_id, coalesce(_to.id, q.session_id))' in pg_get_functiondef('public.customer_booking_update(text,text,text,jsonb)'::regprocedure)) > 0 cbu,
--        position('new.session_id)' in pg_get_functiondef('public._house_guard()'::regprocedure)) > 0 guard,
--        (select version from supabase_migrations.schema_migrations where version = '20261206120000') ledger;

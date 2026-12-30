-- ============================================================================
-- The Staff tag (the user, 2026-12-30: "create a new Staff tag that acts the same way the VIP tag does"). A locked system
-- tag, given by hand to a MicroMobility team member's rider account. It has nothing to do with staff logins or their access.
--
-- While a grant is active its holder has VIP's terms, by the same rule and not a copy of it: _is_vip answers for both
-- tags, and everything that asks it follows (_tag_house, so _apply_default_pay, customer_create_booking,
-- customer_booking_update and _house_earned; customer_profile; _vip_no_carbon; _type_room_else):
--   * bike rentals on the house on every session with our bike, in their own name; other sessions and their own bike pay;
--   * Road Carbon hidden from their own booking.
-- Given and taken as VIP: staff_set_staff_tag (the operator's PIN; a grant over Settings' limit asks a manager).
-- An account may hold Staff beside VIP (the same terms) or VVIP (VVIP's wider terms win, as _tag_house reads it first):
-- _vip_one_tier stays VIP against VVIP.
--
-- 1. tags: tag_staff (slug staff). Stops when another tag already has that slug: _is_vip would give its holders free rides.
-- 2. _is_vip: slug vip or staff.
-- 3. _vip_tag_guard, _tags_admin_guard: tag_staff guarded as tag_vip (patched in place from their live text).
-- 4. staff_set_staff_tag: staff_set_vip (20261209230000) on tag_staff.
--
-- Rollback: delete from customer_tags where tag_id = 'tag_staff'; delete from tags where id = 'tag_staff'; re-run _is_vip
-- from 20260929090000; drop function staff_set_staff_tag(text[], boolean, bigint, bigint, text, text).
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

do $$
begin
  if exists (select 1 from public.tags where lower(slug) = 'staff' and id <> 'tag_staff') then
    raise exception 'another tag already has the slug staff: rename its slug first, or its holders would ride free';
  end if;
end $$;

insert into public.tags (id, slug, name, color, description, auto_grant, locked, created_at)
values ('tag_staff', 'staff', 'Staff', '#067a48',
        'A MicroMobility team member. Bike rentals on the house on every session; other sessions and their own bike pay. Road Carbon is hidden from their own booking.',
        false, true, (extract(epoch from now()) * 1000)::bigint)
on conflict (id) do nothing;

create or replace function public._is_vip(p_customer text)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select p_customer is not null and exists (
    select 1
      from customer_tags ct
      join tags tg on tg.id = ct.tag_id
     where ct.customer_id = p_customer
       and lower(tg.slug) in ('vip', 'staff')   -- Staff has VIP's terms (20261231160000)
       and _ctag_active(ct.starts_at, ct.expires_at));
$$;
revoke execute on function public._is_vip(text) from public, anon, authenticated;

do $$
declare f text; d text; n text;
begin
  foreach f in array array['public._vip_tag_guard()', 'public._tags_admin_guard()'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('tag_staff' in d) > 0 then continue; end if;
    n := replace(replace(d, $a$('tag_vip', 'tag_vvip')$a$, $a$('tag_vip', 'tag_vvip', 'tag_staff')$a$),
                 $a$in ('vip', 'vvip')$a$, $a$in ('vip', 'vvip', 'staff')$a$);
    if n = d then raise exception '%: its VIP lines were not found - patch it by hand', f; end if;
    execute n;
  end loop;
end $$;

create or replace function public.staff_set_staff_tag(p_customers text[], p_on boolean default true, p_starts_at bigint default null,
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
     where tag_id = 'tag_staff' and customer_id = any(v_ids) and expires_at is not null and expires_at <= v_now;
    with ins as (
      insert into customer_tags (customer_id, tag_id, added_by, added_at, starts_at, expires_at)
      select i, 'tag_staff', v_by, v_now, p_starts_at, p_expires_at from unnest(v_ids) i
      on conflict (customer_id, tag_id) do update
        set starts_at = excluded.starts_at, expires_at = excluded.expires_at,
            added_by = excluded.added_by, added_at = excluded.added_at
      returning *)
    select coalesce(jsonb_agg(to_jsonb(ins)), '[]'::jsonb) into v_rows from ins;
    perform set_config('mm.vip_ok', '', true);
    return jsonb_build_object('ok', true, 'amount', v_amt, 'rows', v_rows);
  end if;
  perform set_config('mm.vip_ok', '1', true);
  with del as (delete from customer_tags where tag_id = 'tag_staff' and customer_id = any(v_ids) returning customer_id)
  select coalesce(array_agg(customer_id), '{}'::text[]) into v_gone from del;
  perform set_config('mm.vip_ok', '', true);
  return jsonb_build_object('ok', true, 'ids', to_jsonb(v_gone));
end $function$;
revoke execute on function public.staff_set_staff_tag(text[], boolean, bigint, bigint, text, text) from public, anon;
grant execute on function public.staff_set_staff_tag(text[], boolean, bigint, bigint, text, text) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231160000', 'staff_tag')
on conflict do nothing;

commit;

-- Check (read only; one row, every value true):
-- select exists (select 1 from tags where id = 'tag_staff' and slug = 'staff' and locked) tag,
--        (select prosecdef from pg_proc where oid = 'public._is_vip(text)'::regprocedure) vip_definer,
--        pg_get_functiondef('public._is_vip(text)'::regprocedure) like '%''staff''%' vip_reads_staff,
--        pg_get_functiondef('public._vip_tag_guard()'::regprocedure) like '%tag_staff%' grant_guard,
--        pg_get_functiondef('public._tags_admin_guard()'::regprocedure) like '%tag_staff%' tag_guard,
--        (select prosecdef from pg_proc where proname = 'staff_set_staff_tag') door_definer,
--        not has_function_privilege('anon', 'public.staff_set_staff_tag(text[],boolean,bigint,bigint,text,text)', 'execute') door_closed,
--        exists (select 1 from supabase_migrations.schema_migrations where version = '20261231160000') ledger;

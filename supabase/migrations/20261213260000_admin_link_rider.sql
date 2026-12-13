-- An admin links a staff account to its rider account (the user, 2026-12-13: "allow admins to link too").
-- staff_link_rider (20261213240000) is the staff member's own link, proved by the rider sign-in; this one is for admins
-- only, from Team > Part-timers, picking the rider account from the riders list. A merged account links to the account
-- it was merged into. A rider account already linked to another staff account is refused, as in staff_link_rider.
begin;

create or replace function public.staff_admin_link_rider(p_user uuid, p_customer text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare v_id text; v_name text;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_user is null or not exists (select 1 from staff s where s.user_id = p_user) then
    return jsonb_build_object('ok', false, 'error', 'NO_STAFF');
  end if;
  v_id := _cust_root(nullif(trim(p_customer), ''));
  select c.id, c.name into v_id, v_name from customers c where c.id = v_id;
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'NO_RIDER'); end if;
  if exists (select 1 from staff s where s.customer_id = v_id and s.user_id <> p_user) then
    return jsonb_build_object('ok', false, 'error', 'RIDER_TAKEN');
  end if;
  update staff set customer_id = v_id where user_id = p_user;
  return jsonb_build_object('ok', true, 'id', v_id, 'name', v_name);
end $$;
revoke execute on function public.staff_admin_link_rider(uuid, text) from public, anon;
grant execute on function public.staff_admin_link_rider(uuid, text) to authenticated;

do $chk$
declare f text := 'public.staff_admin_link_rider(uuid,text)';
begin
  if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                   and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
    raise exception '% lost SECURITY DEFINER or its search_path', f;
  end if;
  if has_function_privilege('anon', f, 'execute') then raise exception '% is executable by anon', f; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261213260000', 'admin_link_rider')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select to_regprocedure('public.staff_admin_link_rider(uuid,text)') is not null fn,
--        has_function_privilege('anon', 'public.staff_admin_link_rider(uuid,text)', 'execute') anon_can;

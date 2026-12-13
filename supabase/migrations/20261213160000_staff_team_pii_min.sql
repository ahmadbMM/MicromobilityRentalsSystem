-- Team and the access review name a first-names-only front desk account (staff.pii_min, 20261209120000)
-- apart from a plain front desk: "Front desk (restricted)" (the user, 2026-12-13). This read-only list gives
-- the page which accounts those are; admins and the owner only, as staff_team_list.
begin;

create or replace function public.staff_team_pii_min()
returns setof uuid
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if not (is_admin() or _staff_owner()) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return query select s.user_id from staff s where coalesce(s.pii_min, false);
end $$;
revoke execute on function public.staff_team_pii_min() from public, anon;
grant execute on function public.staff_team_pii_min() to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261213160000', 'staff_team_pii_min')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select p.prosecdef, has_function_privilege('anon', p.oid, 'execute') anon_exec
--   from pg_proc p where p.oid = 'public.staff_team_pii_min()'::regprocedure;

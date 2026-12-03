-- ============================================================================
-- Staff change where a merch order is collected (the user, 2026-12-03: "allow staff to edit the collection place of the
-- merch").
--
-- staff_merch_pickup(p_id, p_pickup): staff with the Merch section's edit right (_staff_mod('merch', true)) move an order
-- that is still waiting for a check or reserved (pending / approved) to another collection place: 'ktri' (the KAUST
-- Triathlon), 'branch' (Sharafeyah) or 'jcc'. Unlike the rider's own order, the KAUST Triathlon is not refused after
-- merch_settings.ktri_until: staff decide. A handed-over, rejected or cancelled order is refused ('state'); the same place
-- again changes nothing. The rider reads the new place through customer_merch (its orders' pickup), on the booking app and
-- the website, with no change there. Answers {ok, pickup, by} or {ok:false, error: gone | state | pickup}.
--
-- Safe before or after the app: until this runs the staff page's change is refused (a missing function) and says so.
--
-- Rollback:
--   drop function if exists public.staff_merch_pickup(bigint, text);
--   delete from supabase_migrations.schema_migrations where version = '20261203090000';
-- Idempotent. Needs merch_orders and _staff_mod, _ask_who (20261202120000).
-- ============================================================================

begin;
set local lock_timeout = '5s';

create or replace function public.staff_merch_pickup(p_id bigint, p_pickup text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v merch_orders;
  v_pick text := lower(btrim(coalesce(p_pickup, '')));
begin
  if not _staff_mod('merch', true) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  if v_pick not in ('ktri', 'branch', 'jcc') then return jsonb_build_object('ok', false, 'error', 'pickup'); end if;
  select * into v from merch_orders where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if v.status not in ('pending', 'approved') then
    return jsonb_build_object('ok', false, 'error', 'state', 'status', v.status);
  end if;
  if v.pickup is distinct from v_pick then
    update merch_orders set pickup = v_pick where id = p_id;
  end if;
  return jsonb_build_object('ok', true, 'pickup', v_pick, 'by', _ask_who());
end $function$;
revoke all on function public.staff_merch_pickup(bigint, text) from public, anon;
grant execute on function public.staff_merch_pickup(bigint, text) to authenticated;

do $chk$
begin
  if not exists (select 1 from pg_proc p where p.oid = 'public.staff_merch_pickup(bigint,text)'::regprocedure and p.prosecdef
                   and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
    raise exception 'staff_merch_pickup is missing, or lost SECURITY DEFINER or its search_path';
  end if;
  if has_function_privilege('anon', 'public.staff_merch_pickup(bigint,text)', 'execute') then
    raise exception 'staff_merch_pickup is callable by anon';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261203090000', 'merch_pickup_staff')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- check (read only): the function's attributes and grants, the ledger row.
-- select (select json_build_object('definer', p.prosecdef, 'settings', p.proconfig)
--           from pg_proc p where p.oid = 'public.staff_merch_pickup(bigint,text)'::regprocedure) as fn,
--        has_function_privilege('anon', 'public.staff_merch_pickup(bigint,text)', 'execute') as anon_false,
--        has_function_privilege('authenticated', 'public.staff_merch_pickup(bigint,text)', 'execute') as staff_true,
--        (select name from supabase_migrations.schema_migrations where version = '20261203090000') as ledger;

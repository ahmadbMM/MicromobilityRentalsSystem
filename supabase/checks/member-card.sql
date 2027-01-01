-- Read-only check that 20270101150000 and 20270101160000 are applied: one row, every column true.
select
  (select count(*) = 2 from pg_class c where c.oid in (to_regclass('public.mcard'), to_regclass('public.mcard_scans')) and c.relrowsecurity) as tables_row_security,
  not exists (select 1 from (values ('anon'), ('authenticated')) r(x), (values ('public.mcard'), ('public.mcard_scans')) t(x)
               where has_table_privilege(r.x, t.x, 'select,insert,update,delete')) as tables_closed,
  (select count(*) = 2 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname in ('customer_member_card', 'customer_card_replace')
      and has_function_privilege('anon', p.oid, 'execute')) as rider_functions,
  (select count(*) = 2 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname in ('staff_member_card', 'staff_card_view')
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) as staff_functions,
  (select count(*) = 4 and not bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like '\_mcard\_%') as inner_functions_closed,
  (select bool_and(p.prosecdef and 'search_path=public' = any (p.proconfig)) from pg_proc p
    where p.oid in ('public._wpass_data(public.wpass)'::regprocedure, 'public.wpass_issue(text,text,text,text,text,jsonb,text)'::regprocedure)) as patched_attributes,
  (select position('_mcard_code' in p.prosrc) > 0 and position('_member_active(p_id)' in p.prosrc) > 0 from pg_proc p
    where p.oid = 'public.wpass_issue(text,text,text,text,text,jsonb,text)'::regprocedure) as issue_changed,
  (select position('_mcard_data' in p.prosrc) > 0 and position('petromin' in p.prosrc) > 0 and position('''booking''' in p.prosrc) > 0 from pg_proc p
    where p.oid = 'public._wpass_data(public.wpass)'::regprocedure) as data_changed,
  (select bool_and(position('_member_active' in p.prosrc) > 0) and count(*) = 4 from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('_mcard_data', 'customer_card_replace', 'staff_member_card', 'staff_card_view')) as members_only,
  not ('staff_card_view' = any (public._pii_min_rpcs())) as closed_to_first_names_desk,
  not exists (select 1 from public.wpass w where w.kind = 'member' and not exists (select 1 from public.mcard m where m.code = right(w.serial, 16))) as passes_kept_their_code,
  (select count(*) = 2 from supabase_migrations.schema_migrations where version in ('20270101150000', '20270101160000')) as ledger;

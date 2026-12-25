-- Read-only check that 20261227200000 is applied: one row, every column true.
select
  (select relrowsecurity from pg_class where oid = to_regclass('public.customer_help')) as table_row_security,
  not has_table_privilege('anon', 'public.customer_help', 'select') and not has_table_privilege('authenticated', 'public.customer_help', 'select') as table_closed,
  (select count(*) = 2 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname in ('customer_help', 'customer_help_set')
      and has_function_privilege('anon', p.oid, 'execute')) as rider_functions,
  (select count(*) = 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname = 'staff_help_marks'
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) as staff_function,
  (select count(*) = 2 and not bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_help_kinds_on', '_customer_help_gone')) as inner_functions_closed,
  (select count(*) = 2 from (values ('_merge_more_spec', 'customer_help'), ('_pii_min_rpcs', 'staff_help_marks')) v(f, x)
      join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = v.f and position('''' || v.x || '''' in p.prosrc) > 0) as live_functions_changed,
  (select count(*) = 1 from pg_trigger where tgname = 'customers_help_gone' and tgenabled <> 'D') as trigger_on,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261227200000') as ledger;

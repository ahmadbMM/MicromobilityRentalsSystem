-- Read-only check that 20261228130000 is applied: one row, every column true. jobs_on needs pg_cron; store_trigger is true where there is no store.
select
  (select count(*) = 2 from pg_class c where c.oid in (to_regclass('public.wpass'), to_regclass('public.wpass_devices')) and c.relrowsecurity) as tables_row_security,
  not exists (select 1 from (values ('anon'), ('authenticated')) r(x), (values ('public.wpass'), ('public.wpass_devices')) t(x)
               where has_table_privilege(r.x, t.x, 'select,insert,update,delete')) as tables_closed,
  (select count(*) = 5 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and p.proname in ('wpass_issue', 'wpass_open', 'wpass_register', 'wpass_unregister', 'wpass_changed')
      and has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')) as site_functions,
  (select count(*) = 2 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname in ('wpass_batch', 'wpass_done')
      and has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')
      and not has_function_privilege('authenticated', p.oid, 'execute')) as sender_functions,
  (select count(*) = 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname = 'customer_member_card'
      and has_function_privilege('anon', p.oid, 'execute')) as rider_function,
  (select count(*) = 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname = 'staff_member_card'
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) as staff_function,
  (select count(*) = 17 and not bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like '\_wpass\_%') as inner_functions_closed,
  (select position('''staff_member_card''' in p.prosrc) > 0 from pg_proc p where p.oid = 'public._pii_min_rpcs()'::regprocedure) as live_function_changed,
  (select count(*) = 9 from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname like 'zz\_wpass%' and t.tgenabled <> 'D' and c.relname <> 'store_orders') as triggers_on,
  (to_regclass('public.store_orders') is null or exists (select 1 from pg_trigger where tgname = 'zz_wpass' and tgrelid = to_regclass('public.store_orders'))) as store_trigger,
  (select count(*) = 2 from cron.job where jobname in ('mm-wpass', 'mm-wpass-day') and active) as jobs_on,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261228130000') as ledger;

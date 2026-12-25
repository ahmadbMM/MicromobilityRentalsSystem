-- Read-only check that 20261227170000 is applied: one row, every column true.
select
  (select relrowsecurity from pg_class where oid = to_regclass('public.ticket_links')) as table_row_security,
  not has_table_privilege('anon', 'public.ticket_links', 'select') and not has_table_privilege('authenticated', 'public.ticket_links', 'select') as table_closed,
  (select count(*) = 3 and bool_and(p.prosecdef and has_function_privilege('anon', p.oid, 'execute')) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in ('customer_ticket_link', 'customer_ticket_link_end', 'ticket_open')) as open_functions,
  (select count(*) = 3 and not bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in ('_ticket_link_mark', '_ticket_link_ride', '_ticket_link_end')) as inner_functions_closed,
  exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'ticket_links_open_uq') as one_open_link,
  not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ticket_links' and column_name in ('code', 'name', 'phone', 'customer_id')) as no_secret_or_person,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261227170000') as ledger;

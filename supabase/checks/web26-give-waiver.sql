-- Read-only check that 20261228120000 is applied: one row, every column true.
select
  (select count(*) = 6 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and p.proname in ('customer_waiver_link', 'waiver_open', 'waiver_accept', 'customer_give_place', 'customer_given_places', 'customer_take_place')
      and has_function_privilege('anon', p.oid, 'execute')) as rider_functions,
  (select count(*) = 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname = 'staff_waiver_accepts'
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) as staff_function,
  (select count(*) = 2 and not bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_waiver_link', '_give_ok')) as inner_functions_closed,
  (select count(*) = 2 and bool_and(c.relrowsecurity) and not bool_or(has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select'))
     from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('waiver_links', 'place_gives')) as tables_closed,
  (select count(*) = 2 from (values ('staff_set_biz', 'give_kinds'), ('_pii_min_rpcs', 'staff_waiver_accepts')) v(f, x)
      join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = v.f and position('''' || v.x || '''' in p.prosrc) > 0) as live_functions_changed,
  (select count(*) = 22 from public.push_words where key in ('gaveplace', 'placetaken') and lang in ('en','ar','fr','es','pt','ur','hi','tl','ne','bn','ms')) as messages,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261228120000') as ledger;

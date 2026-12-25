-- Read-only check that 20261227160000 is applied: one row, every column true.
select
  (select count(*) = 2 from information_schema.columns where table_schema = 'public' and table_name in ('queue_entries', 'desk_queue_entries')
      and column_name = 'bike_problem') as booking_column,
  (select count(*) = 3 and bool_and(is_nullable = 'YES') from information_schema.columns where table_schema = 'public' and table_name = 'bike_reports'
      and column_name in ('bike_id', 'bike_type', 'bike_size')) as report_columns,
  (select pg_get_constraintdef(oid) like '%''small''%' from pg_constraint where conname = 'bike_reports_fault_check') as report_words,
  (select pg_get_constraintdef(oid) like '%''swap''%' from pg_constraint where conname = 'bikecrew_log_kind_check') as crew_log_word,
  (select count(*) = 1 and bool_and(p.prosecdef and has_function_privilege('anon', p.oid, 'execute') and position('p_swap' in pg_get_function_arguments(p.oid)) > 0)
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'bike_report') as rider_function,
  (select count(*) = 2 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname in ('staff_swap_handed', 'bikecrew_swap_done')
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) as staff_functions,
  (select count(*) = 4 and not bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_swap_live', '_bike_fit', '_swap_end', '_screen_swaps')) as inner_functions_closed,
  (select count(*) = 5 from (values ('screen_feed', '_screen_swaps('), ('bikecrew_board', '''problem'''), ('bikecrew_undo', '_swap_end('),
      ('_bikecrew_rpcs', 'bikecrew_swap_done'), ('_pii_min_rpcs', 'staff_swap_handed')) v(f, x)
      join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = v.f and position(v.x in p.prosrc) > 0) as live_functions_changed,
  (select count(*) = 1 from pg_trigger where tgname = 'queue_entries_bike_problem' and tgenabled <> 'D') as trigger_on,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261227160000') as ledger;

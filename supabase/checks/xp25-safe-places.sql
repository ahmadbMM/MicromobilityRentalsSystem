-- Read-only check that 20261227190000 is applied: one row, every column true.
select
  (select count(*) = 2 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('safe_place_taps', 'safe_place_nights')
      and c.relrowsecurity) as tables_row_security,
  (select not bool_or(has_table_privilege(r, 'public.' || t, 'select, insert, update, delete'))
     from unnest(array['anon', 'authenticated']) r, unnest(array['safe_place_taps', 'safe_place_nights']) t) as tables_no_grants,
  (select count(*) = 0 from pg_policies where schemaname = 'public' and tablename in ('safe_place_taps', 'safe_place_nights')) as tables_no_policy,
  (select count(*) = 6 and bool_and(p.prosecdef) and not bool_or(has_function_privilege('anon', p.oid, 'execute')
        or has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('_sp_ts', '_sp_circuit', '_sp_came', '_sp_best', '_sp_open_ok', '_sp_calc')) as inner_functions_closed,
  (select count(*) = 2 and bool_and(p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')
        and not has_function_privilege('anon', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('staff_safe_places', 'staff_safe_places_open')) as staff_functions,
  (select position('_wl_also_lock' in p.prosrc) between 1 and position('promote:' in p.prosrc)
     from pg_proc p where p.oid = 'public.staff_safe_places_open(text,text,integer,integer)'::regprocedure) as lock_order,
  (select position('unsaid' in p.prosrc) > 0 from pg_proc p where p.oid = 'public._sp_best(public.sessions,text)'::regprocedure) as only_closed_out_nights,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261227190000') as ledger;

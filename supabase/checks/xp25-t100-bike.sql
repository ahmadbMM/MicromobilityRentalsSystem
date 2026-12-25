-- Read-only check that 20261227230000 is applied: one row, every column true.
select
  exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.customer_t100_bike(text,text,text,text,integer,text)') and p.prosecdef
      and has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute')) as rider_function,
  exists (select 1 from pg_proc p where p.oid = to_regprocedure('public._t100_bikes_out()') and p.prosecdef
      and not has_function_privilege('anon', p.oid, 'execute')) as inner_function_closed,
  (select count(*) = 1 from pg_trigger where tgname = 'site_content_t100_bikes' and tgenabled <> 'D') as trigger_on,
  (select count(*) = 4 from (values ('customer_create_booking', '''saturday'', ''t100r'''), ('_tri_bike_follow', 't100r'), ('staff_tri_save', '''Own'', ''None'', ''Any'''), ('_updates_sweep', 't100-bike')) v(f, x)
      join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = v.f and position(v.x in p.prosrc) > 0) as live_functions_changed,
  (select count(*) = 2 from site_content where key in ('t100.bikes', 't100.train')) as settings_there,
  (select count(*) = 11 from push_words where key = 't100bike') as words_in_11_languages,
  exists (select 1 from supabase_migrations.schema_migrations where version = '20261227230000') as in_the_ledger;

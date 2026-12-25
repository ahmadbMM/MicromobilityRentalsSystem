-- Read-only check that 20261228110000 is applied: one row, every column true.
select
  (select count(*) = 5 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and p.proname in ('sessions_public', 'my_gated_sessions', 'calendar_opens_set', 'customer_ride_albums', 'customer_my_export')
      and has_function_privilege('anon', p.oid, 'execute')) as rider_functions,
  (select count(*) = 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname = 'staff_session_album'
      and has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) as staff_function,
  (select count(*) = 2 and not bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_feed_openings', '_gpx_read')) as inner_functions_closed,
  (select relrowsecurity from pg_class where oid = to_regclass('public.session_albums'))
    and not has_table_privilege('anon', 'public.session_albums', 'select') and not has_table_privilege('authenticated', 'public.session_albums', 'select') as albums_closed,
  (select count(*) = 3 from information_schema.columns where table_schema = 'public'
      and (table_name, column_name) in (('calendar_feeds', 'openings'), ('ride_distances', 'file_km'), ('ride_distances', 'file_date'))) as columns_there,
  (select count(*) = 6 from (values ('hub_plan', '''next'''), ('hub_plan_set', '2 months'), ('calendar_link', '''opens'''), ('calendar_feed', '_feed_openings'),
        ('customer_distance_claim', '_gpx_read'), ('customer_distances', '''gpx''')) v(f, x)
      join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = v.f and position(v.x in p.prosrc) > 0) as live_functions_changed,
  (select count(*) filter (where position('v_nq' in p.prosrc) = 0) = 0 from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('staff_market_listings', 'staff_market_sellers')) as market_searches,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261228110000') as ledger;

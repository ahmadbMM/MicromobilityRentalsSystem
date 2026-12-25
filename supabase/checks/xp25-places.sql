-- Read-only check that 20261227220000 is applied: one row, every column true.
select to_regclass('public.places') is not null as table_there,
 (select relrowsecurity from pg_class where oid='public.places'::regclass) as rls_on,
 not has_table_privilege('anon','public.places','select') as visitors_cannot_read_table,
 has_function_privilege('anon','public.session_places(text,text)','execute') as visitors_can_ask,
 (select prosecdef and proconfig::text like '%search_path%' from pg_proc where oid='public.session_places(text,text)'::regprocedure) as definer_with_path,
 (public.session_places(null,null)->>'ok')::boolean as answers,
 exists(select 1 from public.places where id='jcc') as circuit_there,
 exists(select 1 from public.places where id='saturday') as saturday_there,
 (select count(*)=4 from pg_trigger where not tgisinternal and tgrelid='public.places'::regclass) as four_triggers,
 (select bool_and(prosrc like '%_pl%') from pg_proc where proname='_sess_news_state') as news_reads_places,
 (select bool_and(prosrc like '%"pl":true%') from pg_proc where proname='_sess_news_state')
   and (select bool_and(prosrc like '%p_now ? ''pl''%') from pg_proc where proname='_sess_news_diff') as first_place_is_no_news,
 exists(select 1 from supabase_migrations.schema_migrations where version='20261227220000') as ledger;

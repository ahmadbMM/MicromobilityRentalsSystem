-- Read-only check that 20261201210000 (saved riders, the rating average per kind) is applied as written.
-- Run it in the SQL editor after the migration. It writes nothing. Every row should say ok = true; the last
-- statement prints one row per kind of session with no count in it.

with f(sig, client) as (values
  ('public.customer_riders_list(text,text)', true),
  ('public.customer_rider_save(text,text,jsonb)', true),
  ('public.customer_rider_remove(text,text,uuid)', true),
  ('public.xp_kind_ratings()', true),
  ('public._customer_riders_anon()', false)
), fn as (
  select f.sig, f.client, to_regprocedure(f.sig) as oid from f
), checks(what, ok) as (
  select 'table customer_riders exists', to_regclass('public.customer_riders') is not null
  union all
  select 'its columns are id, customer_id, name, height_cm, bike_type, created_at, updated_at, removed_at and no other',
         (select array_agg(column_name::text order by column_name::text) from information_schema.columns
           where table_schema = 'public' and table_name = 'customer_riders')
         = array['bike_type', 'created_at', 'customer_id', 'height_cm', 'id', 'name', 'removed_at', 'updated_at']
  union all
  select 'row level security is on', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.customer_riders')), false)
  union all
  select 'no policy on it (the functions alone reach it)',
         not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'customer_riders')
  union all
  select 'anon and authenticated hold no right on the table',
         not exists (select 1 from information_schema.role_table_grants
                      where table_schema = 'public' and table_name = 'customer_riders' and grantee in ('anon', 'authenticated', 'PUBLIC'))
  union all
  select 'the three constraints (name, height, bike type) are there',
         (select count(*) from pg_constraint where conrelid = to_regclass('public.customer_riders')
            and conname in ('customer_riders_name_chk', 'customer_riders_height_chk', 'customer_riders_type_chk')) = 3
  union all
  select 'an account deleted for good takes its riders (foreign key, cascade)',
         exists (select 1 from pg_constraint where conrelid = to_regclass('public.customer_riders') and contype = 'f'
                    and confrelid = to_regclass('public.customers') and confdeltype = 'c')
  union all
  select 'trigger customer_riders_anon is on customers',
         exists (select 1 from pg_trigger where tgrelid = to_regclass('public.customers') and tgname = 'customer_riders_anon' and not tgisinternal)
  union all
  select fn.sig || ' exists', fn.oid is not null from fn
  union all
  select fn.sig || ' is SECURITY DEFINER with search_path=public',
         coalesce((select p.prosecdef and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c = 'search_path=public')
                     from pg_proc p where p.oid = fn.oid), false) from fn
  union all
  select fn.sig || case when fn.client then ' is executable by anon and authenticated' else ' is NOT executable by anon or authenticated' end,
         coalesce(case when fn.client then has_function_privilege('anon', fn.oid, 'execute') and has_function_privilege('authenticated', fn.oid, 'execute')
                       else not has_function_privilege('anon', fn.oid, 'execute') and not has_function_privilege('authenticated', fn.oid, 'execute') end, false)
    from fn
  union all
  select 'PUBLIC holds no execute on any of them',
         not exists (select 1 from fn join pg_proc p on p.oid = fn.oid, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                      where a.grantee = 0 and a.privilege_type = 'EXECUTE')
  union all
  select 'each name has one definition (no stray overload)',
         (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('customer_riders_list', 'customer_rider_save', 'customer_rider_remove', 'xp_kind_ratings', '_customer_riders_anon')) = 5
  union all
  select 'the three rider functions and xp_kind_ratings answer jsonb / jsonb / boolean / jsonb',
         (select array_agg(p.prorettype::regtype::text order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('customer_riders_list', 'customer_rider_save', 'customer_rider_remove', 'xp_kind_ratings'))
         = array['boolean', 'jsonb', 'jsonb', 'jsonb']
  union all
  select 'xp_kind_ratings gives 18 kinds, each {kind, avg, enough} and nothing else (no count)',
         (select count(*) = 18 and bool_and((select array_agg(k order by k) from jsonb_object_keys(x) k) = array['avg', 'enough', 'kind'])
            from jsonb_array_elements(public.xp_kind_ratings()) x)
  union all
  select 'a kind without enough ratings has no average, and one with enough has one between 0.5 and 5.0',
         (select bool_and(case when (x ->> 'enough')::boolean then (x ->> 'avg')::numeric between 0.5 and 5.0 else x -> 'avg' = 'null'::jsonb end)
            from jsonb_array_elements(public.xp_kind_ratings()) x)
  union all
  select 'a wrong sign-in is refused (NOT_AUTHORIZED) and reads nothing',
         (select public._cust_token_ok('no-such-account', 'no-such-token') is not true)
  union all
  -- read through query_to_xml so the check also runs where pg_cron is not installed (nothing is written)
  select 'the daily job mm-riders-purge is scheduled once (true where pg_cron is not installed)',
         case when to_regclass('cron.job') is null then true
              else (xpath('/row/n/text()', query_to_xml('select count(*) as n from cron.job where jobname = ''mm-riders-purge''', false, true, '')))[1]::text::int = 1 end
  union all
  select 'the ledger holds 20261201210000',
         exists (select 1 from supabase_migrations.schema_migrations where version = '20261201210000')
)
select what, ok from checks order by ok, what;

-- What the website reads: one row per kind. "enough" false and "avg" null until a kind has 20 ratings.
select x ->> 'kind' as kind, x -> 'avg' as avg, x -> 'enough' as enough
  from jsonb_array_elements(public.xp_kind_ratings()) x order by 1;

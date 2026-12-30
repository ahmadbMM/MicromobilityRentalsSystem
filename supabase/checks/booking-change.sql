-- Read-only check that 20261230200000_booking_change is applied: one row, every column true.
select
  (select count(*) = 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_booking_change'
      and p.prosecdef and 'search_path=public, extensions' = any(coalesce(p.proconfig, '{}'))
      and pg_get_function_identity_arguments(p.oid) = 'p_id text, p_token text, p_change jsonb') as change_function,
  (has_function_privilege('anon', 'public.customer_booking_change(text,text,jsonb)', 'execute')
      and has_function_privilege('authenticated', 'public.customer_booking_change(text,text,jsonb)', 'execute')) as riders_may_call_it,
  (select count(*) = 3 from (values ($x$coalesce(_p->>'status','') = 'waitlist'$x$), ($x$elsif _want = 'waitlist' and q.status = 'waiting' then$x$),
      ($x$_new_status in ('cancelled','waitlist') or _move$x$)) v(x)
      join pg_proc p on p.oid = 'public.customer_booking_update(text,text,text,jsonb)'::regprocedure and position(v.x in p.prosrc) > 0) as update_holds_the_three_changes,
  (select p.prosecdef and 'search_path=public, extensions' = any(coalesce(p.proconfig, '{}'))
      and has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute')
     from pg_proc p where p.oid = 'public.customer_booking_update(text,text,text,jsonb)'::regprocedure) as update_keeps_its_attributes,
  (public.customer_booking_change('nobody', 'no-token', '{"session":"x"}'::jsonb) = '{"ok": false, "error": "signin"}'::jsonb) as refuses_a_bad_token,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261230200000' and name = 'booking_change') as ledger;

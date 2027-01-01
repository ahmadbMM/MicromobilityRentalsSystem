-- Read-only check that 20261231200000_birthday_week_access is applied: one row, every column true.
select
  (select prosecdef and proconfig is not null and has_function_privilege('anon', oid, 'execute')
     from pg_proc where oid = 'public.customer_birthday_week(text, text, date)'::regprocedure) as rider_function,
  (select relrowsecurity from pg_class where oid = 'public.birthday_week_access'::regclass)
    and not has_table_privilege('anon', 'public.birthday_week_access', 'select')
    and not has_table_privilege('authenticated', 'public.birthday_week_access', 'select, insert, update, delete') as table_closed,
  (public.customer_birthday_week('nobody', 'no-token') = '{"ok": false, "error": "denied"}'::jsonb) as refuses_a_bad_token,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261231200000' and name = 'birthday_week_access') as ledger,
  -- 20270101130000_birthday_week_no_contacts: a row carries no mobile number, WhatsApp number or email
  (select prosrc !~ '''(phone|whatsapp|email)''' from pg_proc where oid = 'public.customer_birthday_week(text, text, date)'::regprocedure) as no_contacts,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20270101130000' and name = 'birthday_week_no_contacts') as ledger_no_contacts;

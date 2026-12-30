-- Read-only check that 20261231180000_friend_links is applied: one row, every column true.
select
  (select count(*) = 6 from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('customer_friends', 'customer_friend_code', 'customer_friend_peek', 'customer_friend_connect', 'customer_friend_remove', 'customer_friend_cancel')
      and p.prosecdef and p.proconfig is not null and has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute')) as rider_functions,
  (select count(*) = 8 from pg_proc p where p.pronamespace = 'public'::regnamespace
      and p.proname in ('_friend_code_make', '_friend_code_look', '_friend_first', '_friend_say', '_friend_can_cancel', '_friend_entries', '_friend_booked_say', '_friends_gone')
      and p.prosecdef and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')) as inner_functions_closed,
  (select bool_and(c.relrowsecurity) and count(*) = 2 from pg_class c where c.oid in ('public.friend_links'::regclass, 'public.friend_codes'::regclass))
    and not has_table_privilege('anon', 'public.friend_links', 'select') and not has_table_privilege('authenticated', 'public.friend_links', 'select')
    and not has_table_privilege('anon', 'public.friend_codes', 'select') and not has_table_privilege('authenticated', 'public.friend_codes', 'select') as tables_closed,
  (select count(*) = 7 from (values ('customer_create_booking', '_friend_entries(p_id, p_entries)'), ('my_bookings', 'r.booked_by := null'), ('customer_booking_change', 'q.booked_by = p_id'),
      ('_community_booking_gate', 'new.booked_by'), ('_members_first_guard', 'new.booked_by'), ('_merge_more_spec', 'friend_links'), ('customer_my_export', 'friend_links')) v(f, x)
      where exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = v.f and p.prosecdef and position(v.x in p.prosrc) > 0)) as live_functions_patched,
  (select count(*) = 48 from public.push_words where key in ('frbk', 'frbkoff', 'frlink')) as words,
  (public.customer_friends('nobody', 'no-token') = '{"ok": false, "error": "denied"}'::jsonb) as refuses_a_bad_token,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261231180000' and name = 'friend_links') as ledger;

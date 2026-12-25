-- Read-only check that 20261227145000 is applied: one row, every column true.
select
  (select count(*) = 3 from information_schema.columns where table_schema = 'public'
      and ((table_name in ('queue_entries', 'desk_queue_entries') and column_name = 'come_time') or (table_name = 'sessions' and column_name = 'off_reason'))) as columns_there,
  (select count(*) = 2 from pg_class where relnamespace = 'public'::regnamespace and relname in ('session_news_log', 'session_news_seen') and relrowsecurity
      and not has_table_privilege('anon', oid, 'select') and not has_table_privilege('authenticated', oid, 'select')) as tables_closed,
  (select count(*) = 3 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and p.proname in ('customer_session_news', 'customer_session_news_seen', 'booking_come_time') and has_function_privilege('anon', p.oid, 'execute')) as rider_functions,
  (select count(*) = 2 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and p.proname in ('staff_session_news_left', 'staff_cancel_session') and not has_function_privilege('anon', p.oid, 'execute')
      and has_function_privilege('authenticated', p.oid, 'execute')) as staff_functions,
  to_regprocedure('public.staff_cancel_session(text,text,text[],text,text,text)') is not null as cancel_takes_a_reason,
  (select count(*) = 11 and not bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname in ('_sess_news_state', '_sess_news_diff', '_pin_moved',
      '_session_news_put', '_session_news_moved', '_news_seat_mark', '_news_seat_new', '_session_news_rows', '_come_last', '_answer_line', '_updates_application')) as inner_functions_closed,
  (select count(*) = 9 from (values ('_session_change_push', '_session_news_put'), ('staff_move_session', '_session_news_moved'), ('staff_move_session', 'mm.news_move'),
      ('staff_sat_notice', 'calloff'), ('staff_sat_next_draft', 'off_reason'), ('staff_community_approve', '_updates_application'),
      ('staff_community_decide', '_updates_application'), ('staff_set_biz', 'ask_min'), ('_pii_min_rpcs', 'staff_session_news_left')) v(f, x)
      join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = v.f and position(v.x in p.prosrc) > 0) as live_functions_changed,
  (select count(*) = 7 from pg_trigger where tgname in ('session_change_push', 'sessions_off_reason', 'sessions_answers_out', 'queue_entries_news_moved', 'queue_entries_news_new',
      'queue_entries_come_guard', 'queue_entries_answer') and tgenabled <> 'D') as triggers_on,
  (select pg_get_constraintdef(oid) like '%''on''%' from pg_constraint where conname = 'sessions_ride_status_check') as status_takes_on,
  (select count(*) = 187 from public.push_words where key like 'kind:off\_%'
      or key in ('calloff', 'calloff:why', 'calloff:bk', 'newdate', 'changes', 'rideon', 'rideon:n', 'rideon:d', 'appr', 'apprno', 'commyes', 'commno')) as words,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261227145000') as ledger;

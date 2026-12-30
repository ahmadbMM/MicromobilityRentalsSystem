-- Read-only check that 20261230210000_hunt_dec30 is applied: one row, every column true.
select
  (select count(*) = 48 from public.push_words where key in ('appr:pay', 'remind:al', 'kind:alula')) as words_in_sixteen_languages,
  (select count(*) = 1 from information_schema.columns where table_schema = 'public' and table_name = 'promo_codes' and column_name = 'work_uid'
      and data_type = 'uuid') as code_remembers_the_staff_account,
  (select count(*) = 11 from (values
      ('_updates_answer', 'then ''appr:pay'' else ''appr'' end'),
      ('_updates_published', 'then ''appr:pay'' else x.k end'),
      ('_hub_push_tick', 'v_key := ''remind:al'''),
      ('_remind2_tick', 's.ride_kind is distinct from ''alula'''),
      ('_wpt_left', 'or c.work_uid in (select s.user_id from staff s'),
      ('customer_work_redeem', 'customer_id, work_hours, work_uid)'),
      ('customer_set_al_race', 'make_interval(years => case v_r when ''100'' then 18'),
      ('_pii_min_rpcs', '''staff_w_number'', ''staff_set_al_villa'''),
      ('_w_card_guard', 'current_setting(''mm.news_move'', true)'),
      ('calendar_feed', '''out'', case when s.ride_kind = ''alula'''),
      ('_session_window', 'case when s.ride_kind = ''vlap'' and position(''-'' in tm) = 0 then ''23:59'' else a end')) v(fn, x)
      join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = v.fn and position(v.x in p.prosrc) > 0) as functions_hold_the_changes,
  (select bool_and(coalesce(w.title, '') <> '' and coalesce(w.body, '') <> '' and position('{0}' in w.body) > 0)
     from public.push_words w where w.key in ('appr:pay', 'remind:al')) as messages_name_the_trip,
  not (select bool_or(has_function_privilege('anon', p.oid, 'execute')) from pg_proc p
        where p.pronamespace = 'public'::regnamespace and p.proname in ('_wpt_left', '_w_card_guard', '_session_window', '_hub_push_tick', '_remind2_tick')) as inner_functions_stay_closed,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20261230210000' and name = 'hunt_dec30') as ledger;

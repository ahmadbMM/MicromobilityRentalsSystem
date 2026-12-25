-- Read-only check that 20261227130000 and 20261227140000 are applied: one row, every column true.
select
  (select count(*) = 4 from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries'
      and column_name in ('wl_told_at', 'wl_also', 'here_at', 'here_ok')) as booking_columns,
  (select count(*) = 4 from information_schema.columns where table_schema = 'public' and table_name = 'desk_queue_entries'
      and column_name in ('wl_told_at', 'wl_also', 'here_at', 'here_ok')) as desk_view_columns,
  (select count(*) = 3 from information_schema.columns where table_schema = 'public'
      and ((table_name = 'sessions' and column_name = 'wl_closed_at')
        or (table_name = 'waitlist_offers' and column_name in ('type', 'size')))) as other_columns,
  (select count(*) = 4 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and p.proname in ('customer_booking_state', 'customer_wl_told', 'booking_here', 'booking_wl_also')
      and has_function_privilege('anon', p.oid, 'execute')) as rider_functions,
  (select count(*) = 13 and not bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proname in ('_wl_also_held', '_wl_also_room',
      '_wl_also_pays', '_wl_also_fit', '_wl_also_seat', '_wl_also_promote', '_wl_also_offers', '_wl_offer_min',
      '_wl_also_lock', '_wl_also_recount', '_wl_type_left', '_wl_also_addons', '_wl_type_seat')) as inner_functions_closed,
  (select count(*) = 19 from (values ('_wl_plan', 'wl_closed_at'), ('_promote_next_waitlist', '_wl_also_promote'),
      ('_wl_offer_fill', '_wl_also_offers'), ('_wl_offer_fill', '_wl_offer_min'), ('_out_bikes_room', '_wl_also_held'),
      ('_type_full_guard', '_wl_also_held'), ('_wl_type_over', 'o.type is not null'), ('_enforce_booking_price', 'mm.wl_also'),
      ('customer_claim_spot', '_wl_also_seat'),
      ('_promote_next_waitlist', '_wl_also_lock'), ('_wl_offer_fill', '_wl_also_lock'), ('customer_claim_spot', '_wl_also_lock'),
      ('_wl_offer_fill', '_wl_type_left'), ('_wl_offer_tick', '_wl_also_recount'), ('customer_claim_spot', '_wl_also_recount'),
      ('customer_booking_update', '_wl_type_seat'), ('staff_wl_freed', 'offer_ids'),
      ('staff_give_spot', '_wl_also_lock'), ('_pii_min_rpcs', 'staff_give_also')) v(f, x)
      join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = v.f and position(v.x in p.prosrc) > 0) as live_functions_changed,
  (select count(*) = 3 from pg_trigger where tgname in ('queue_entries_wl_marks', 'sessions_wl_reopen', 'sessions_wl_reopen_guard') and tgenabled <> 'D') as triggers_on,
  (select count(*) = 2 from supabase_migrations.schema_migrations where version in ('20261227130000', '20261227140000')) as ledger,
  (public._wl_cutoff_min() between 0 and 1440 and to_regprocedure('public.staff_wl_freed(text,boolean)') is not null
      and (select count(*) = 22 from public.push_words where key in ('remind2', 'remind2:nc'))) as reminders_cutoff;

-- Read-only check that 20261227130000 (two reminders, the waitlist's cut-off and quiet hours) is applied as written.
-- Run it before 20261227140000 (which changes _promote_next_waitlist, _wl_offer_fill and _wl_offer_tick further: their three "holds the
-- migration's text" rows say false afterwards, and nothing else does).
-- Run it in the SQL editor after the migration. It writes nothing. Every row of the first answer should say ok = true;
-- the second answer shows the settings as they stand (the cut-off only acts while the waitlist is on Automatic), the
-- third the two jobs that carry it, the fourth what is waiting for the quiet hours to end right now.

with f(sig, definer, staff) as (values
  ('public._biz_int_in(text,integer,integer,integer)', true, false),
  ('public._wl_cutoff_min()', true, false),
  ('public._quiet_now(timestamp with time zone)', true, false),
  ('public._quiet_end(timestamp with time zone)', true, false),
  ('public._remind_eve_now(timestamp with time zone)', true, false),
  ('public._ts_safe(text)', false, false),
  ('public._sess_turn_up(public.sessions)', true, false),
  ('public._wl_plan(text,timestamp with time zone)', true, false),
  ('public._wl_hold(text)', true, false),
  ('public._quiet_release()', true, false),
  ('public._remind2_tick(timestamp with time zone)', true, false),
  ('public.staff_wl_freed(text,boolean)', true, true),
  ('public._promote_next_waitlist(text)', true, false),
  ('public._wl_offer_fill(text)', true, false),
  ('public._wl_offer_tick()', true, false),
  ('public._updates_wl_in()', true, false),
  ('public._updates_wl_offer()', true, false),
  ('public._hub_push_tick()', true, false)
), fn as (
  select f.sig, f.definer, f.staff, to_regprocedure(f.sig) as oid from f
), txt(sig, m1, m2) as (values
  ('public._promote_next_waitlist(text)', '42770b743cf9164d17f8e6056dcc886e', ''),
  ('public._wl_offer_tick()', 'e58315267e4f5d7d3e083bfd3ebea990', ''),
  ('public._updates_wl_in()', '243d0581fdf57006f5200b630a4a4327', ''),
  ('public._updates_wl_offer()', '15ce8b73a4834cf47c3cfbe3a67299a9', ''),
  ('public._hub_push_tick()', 'cbfa09e8c121783fc713344b86f40051', ''),
  ('public._wl_offer_fill(text)', '07ba345151945f1f79606e5a8b20adcc', 'bf9bf0e07c9b698eebe12a03d62075d8')
), checks(what, ok) as (
  select 'the ledger holds 20261227130000', exists (select 1 from supabase_migrations.schema_migrations where version = '20261227130000')
  union all
  select fn.sig || ' exists', fn.oid is not null from fn
  union all
  select fn.sig || case when fn.definer then ' is SECURITY DEFINER with search_path=public' else ' has search_path=public (a pure helper, not definer)' end,
         coalesce((select p.prosecdef = fn.definer and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c = 'search_path=public')
                     from pg_proc p where p.oid = fn.oid), false) from fn
  union all
  select fn.sig || case when fn.staff then ' is executable by authenticated (staff inside) and not by anon' else ' is NOT executable by anon or authenticated' end,
         coalesce(not has_function_privilege('anon', fn.oid, 'execute') and has_function_privilege('authenticated', fn.oid, 'execute') = fn.staff, false)
    from fn
  union all
  select 'PUBLIC holds no execute on any of them',
         not exists (select 1 from fn join pg_proc p on p.oid = fn.oid, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                      where a.grantee = 0 and a.privilege_type = 'EXECUTE')
  union all
  select 'each name has one definition (no stray overload)',
         (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('_biz_int_in', '_wl_cutoff_min', '_quiet_now', '_quiet_end', '_remind_eve_now', '_ts_safe', '_sess_turn_up',
                               '_wl_plan', '_wl_hold', '_quiet_release', '_remind2_tick', 'staff_wl_freed', '_promote_next_waitlist',
                               '_wl_offer_fill', '_wl_offer_tick', '_updates_wl_in', '_updates_wl_offer', '_hub_push_tick')) = 18
  union all
  select txt.sig || ' holds the migration''s text',
         coalesce((select md5(p.prosrc) in (txt.m1, txt.m2) from pg_proc p where p.oid = to_regprocedure(txt.sig)), false) from txt
  union all
  select '_wl_offer_fill still counts the bikes booked for service where 20261201155000 is applied',
         to_regprocedure('public._out_eff(jsonb,jsonb)') is null
         or coalesce((select md5(p.prosrc) = '07ba345151945f1f79606e5a8b20adcc' or position('_out_eff(' in p.prosrc) > 0
                        from pg_proc p where p.oid = to_regprocedure('public._wl_offer_fill(text)')), false)
  union all
  select 'table wl_quiet_hold exists with the columns kind, ref, held_at and no other',
         (select array_agg(column_name::text order by column_name::text) from information_schema.columns
           where table_schema = 'public' and table_name = 'wl_quiet_hold') = array['held_at', 'kind', 'ref']
  union all
  select 'row level security is on, with no policy', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.wl_quiet_hold')), false)
         and not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'wl_quiet_hold')
  union all
  select 'anon and authenticated hold no right on the table',
         not exists (select 1 from information_schema.role_table_grants
                      where table_schema = 'public' and table_name = 'wl_quiet_hold' and grantee in ('anon', 'authenticated', 'PUBLIC'))
  union all
  select 'the second reminder has its words in the eleven languages (22 rows)',
         (select count(*) from public.push_words where key in ('remind2', 'remind2:nc')
            and lang in ('en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms')) = 22
  union all
  select 'each carries the evening reminder''s own body in its language, under another title',
         (select count(*) from public.push_words w join public.push_words e
            on e.key = replace(w.key, 'remind2', 'remind') and e.lang = w.lang and e.body = w.body
           where w.key in ('remind2', 'remind2:nc') and w.title <> '' and w.title <> e.title) = 22
  union all
  select 'no body of it says tomorrow (the evening reminder''s bodies were read as they stand)',
         not exists (select 1 from public.push_words where key in ('remind2', 'remind2:nc') and lang = 'en' and body ~* 'tomorrow')
  union all
  select 'the session words never say ride or bike (English)',
         not exists (select 1 from public.push_words where key = 'remind2:nc' and lang = 'en' and (title ~* '\m(ride|bike)' or body ~* '\m(ride|rider|bike)\M'))
  union all
  select 'the booking still allows the mark 2h', exists (select 1 from pg_constraint where conname = 'queue_entries_reminded_kind_chk'
           and conrelid = to_regclass('public.queue_entries') and pg_get_constraintdef(oid) like '%''2h''%')
  union all
  select 'trigger ' || t.n || ' is on and enabled',
         exists (select 1 from pg_trigger g where g.tgname = t.n and not g.tgisinternal and g.tgenabled <> 'D')
    from (values ('queue_entries_updates_wl'), ('waitlist_offers_updates'), ('queue_entries_wl_offer_close'),
                 ('queue_entries_wl_offer_moved'), ('push_outbox_gate')) t(n)
  union all
  -- read through query_to_xml so the check also runs where pg_cron is not installed (nothing is written)
  select 'the job ' || j.n || ' is scheduled once and active (true where pg_cron is not installed)',
         case when to_regclass('cron.job') is null then true
              else (xpath('/row/n/text()', query_to_xml('select count(*) as n from cron.job where active and jobname = ''' || j.n || '''', false, true, '')))[1]::text::int = 1
         end
    from (values ('mm-wl-offers'), ('mm-hub-push')) j(n)
  union all
  select 'the first-names desk may call staff_wl_freed', 'staff_wl_freed' = any(public._pii_min_rpcs())
  union all
  select 'the rule can be asked: a session that does not exist is nobody''s to seat (staff), and noon needs no wait',
         public._wl_plan('no-such-session', now()) = 'staff'
         and (public._quiet_now('2026-12-01 12:00+03'::timestamptz) or public._quiet_end('2026-12-01 12:00+03'::timestamptz) = '2026-12-01 12:00+03'::timestamptz)
)
select what, ok from checks order by ok, what;

-- the settings as they stand (nothing here is a secret; staff read staff_options)
select public._wl_mode() as waitlist_setting,
       case public._wl_mode() when 'auto' then 'the cut-off acts' else 'the cut-off does NOT act: it is for Automatic only' end as note,
       public._wl_cutoff_min() as cutoff_minutes, public._wl_claim_min() as minutes_to_answer,
       public._biz_int_in('quiet_from_h', 22, 0, 23) as quiet_from_hour, public._biz_int_in('quiet_to_h', 7, 0, 23) as quiet_to_hour,
       public._quiet_now() as quiet_right_now, public._biz_int_in('collect_before_min', 45, 0, 240) as collect_before_minutes;

-- the two jobs (empty where pg_cron is not installed)
select (xpath('/row/jobname/text()', x))[1]::text as job, (xpath('/row/schedule/text()', x))[1]::text as schedule,
       (xpath('/row/active/text()', x))[1]::text as active, (xpath('/row/command/text()', x))[1]::text as command
  from unnest(case when to_regclass('cron.job') is null then '{}'::xml[]
                   else xpath('/table/row', query_to_xml('select jobname, schedule, active, command from cron.job where jobname in (''mm-wl-offers'', ''mm-hub-push'') order by jobname', false, false, ''))
              end) x;

-- what is waiting for the quiet hours to end
select kind, count(*) as waiting, min(held_at) as oldest from public.wl_quiet_hold group by kind order by kind;

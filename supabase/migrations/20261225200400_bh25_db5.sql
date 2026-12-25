-- ============================================================================
-- 20261225200400_bh25_db5.sql   (applies to BOTH databases: staging, then production)
-- Full review 2026-12-25, package d5: learn-to-ride after a duplicate merge, and the session kinds the database's own
-- lists did not know.
--
-- app39-1  (the learn-to-ride half; the Community form's is live since 20261222210100.) Staff merge two sign-ups of one
--          person with staff_app_merge: the dropped one stays 'pending', hidden, with merged_into set. learn_apply
--          looked for the person's pending sign-up without asking merged_into, so a sign-up sent again from the dropped
--          one's account was written on the hidden row and staff never saw the new answers. Now:
--          * learn_apply prefers a sign-up staff have not merged away, follows merged_into to the kept one (locked) and
--            writes there while it is still pending; when the kept one is decided (or gone), or its learners and the
--            ones sent pass one sign-up's five together, it makes a new sign-up.
--          * learn_apply tells customer_learn_apply which row it wrote (mm.learn_app, this transaction only). That
--            function looked for the row again by account, email and mobile, and would have found the hidden duplicate
--            once more: the account link, the WhatsApp answer and the account's own details went there.
--          * the kept sign-up takes the calling account, as every sign-up sent again does (so the lesson is set for the
--            account the person uses). When that changes its account, existing_account goes back to "not known yet": it
--            was about the other account, and staff_learn_schedule works it out again. learn_apply writes both in its
--            own update: the row's triggers log the sign-up in that account's activity and fill its "heard from".
--          The answers of both functions are unchanged ({"ok":true} or the same errors).
--
-- session-kind-testride  Every function that maps a session to a kind or lists kinds was compared with the app's
--          _rideKind and KIND_TRAITS. What gave a wrong result, and is fixed here:
--          * _session_kind(text): 'testride' was missing and read as 'saturday'. A promo code for the Saturday ride was
--            valid on a test ride, and a Care case about a test ride was filed as a Saturday ride.
--          * _svc_out_for(text,text,text): 'ktbus' and 'fri' were missing. Bikes booked for service that day were taken
--            off the places of a KAUST Triathlon Transport date (seats on a bus or van, no bikes), for riders and staff.
--            The coming dates of the two kinds that carry such a count are worked out again (the row's own trigger).
--          * _bikecrew_session_ok(text): 'rm10k' was missing: the Bike crew's screen listed the Riyadh Marathon Build Up
--            Race, a run with no bikes, with its runners' first names.
--          * _vol_sess_name(text): 'testride' was missing: an untitled one was named "Jeddah Corniche Circuit".
--          * club_rides() and member_area(text,text): a test ride is reached by its own link alone (the app lists it
--            nowhere); the website's /club page listed it, and as a Saturday Social Ride when it had no title.
--          * push_words: no name for 'testride', 'ktri', 'workshop', 'snd96' and 'event'. The rider's Updates list said
--            "MicroMobility" for a date of these kinds with no title of its own. The names are the app's own, in its
--            eleven languages; a row that is there already is left as it is.
--          Compared and right: _session_no_bike, _updates_key (the Friday Ride is a ride, on purpose), _tag_house,
--          booking_late, calendar_feed, sat_ride_dates, xp_kind_ratings, staff_record_waiver, _open_remind_tick,
--          _comm_no_carbon, _lr_rides, customer_set_race_reg, the _hub_* and Saturday functions (they ask for
--          'saturday' itself). _lr_board2 lacks 't100r': 20261225200100 (bh25_db2) puts it back, not this file.
--
-- learn-new-password-gate  NOTHING to change: staff_learn_new_password asks for an admin, or a manager or front desk
--          account with the Community edit right, since 20261119000300; staff_learn_schedule / _decide / _ask_changes ask
--          that right since 20261222210000. The check at the end stops this file if a database lacks one of the four.
--
-- How: in place from the live definition (pg_get_functiondef + replace; the old text must occur exactly once or the file
-- stops; a second run finds the new text and does nothing), so every earlier patch, SECURITY DEFINER, search_path,
-- volatility and grant is kept. The live text each patch was written against:
--   learn_apply(jsonb)                    20261110235100 (whole)
--   customer_learn_apply(text,text,jsonb) 20261025210000 (whole) + 20261109200000 + 20261110235400
--   _session_kind(text)                   20261206230000 (whole) + 20261210120000 + 20261214120000 + 20261224200000
--   _svc_out_for(text,text,text)          20261209230000 (whole) + 20261210120000 + 20261224200000
--   _bikecrew_session_ok(text)            20261224150000 (whole)
--   _vol_sess_name(text)                  20261225110000 (whole)
--   club_rides()                          20261119000600 (whole) + 20261206230000, 20261210000100, 20261214120000,
--                                         20261224200000
--   member_area(text,text)                20261119000600 (whole)
-- No signature, answer key or grant changes, so the app, the website and the portals work before and after it.
--
-- Data: sessions.svc_out of coming ktbus / fri dates only (see above); push_words rows added. Nothing deleted.
-- Rollback: the reverse replace of each step below; delete from public.push_words where key in ('kind:testride',
--   'kind:ktri', 'kind:workshop', 'kind:snd96', 'kind:event').
-- ============================================================================
begin;
set local lock_timeout = '5s';

drop function if exists pg_temp._bh25_sub(regprocedure, text, text);
-- One exact-text replacement in a function's live definition. Already there: nothing. Not exactly once: stop.
create function pg_temp._bh25_sub(p_fn regprocedure, p_old text, p_new text)
returns void language plpgsql as $h$
declare d text := pg_get_functiondef(p_fn); n int; b record;
begin
  if position(p_new in d) > 0 then
    raise notice 'bh25_db5: % already has: %', p_fn, left(btrim(p_new), 60);
    return;
  end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then
    raise exception 'bh25_db5: % holds the old text % times, expected once: %', p_fn, n, left(btrim(p_old), 90);
  end if;
  select p.prosecdef, p.proconfig, p.proacl, p.provolatile into b from pg_proc p where p.oid = p_fn;
  execute replace(d, p_old, p_new);
  if not exists (select 1 from pg_proc p where p.oid = p_fn and p.prosecdef = b.prosecdef and p.provolatile = b.provolatile
                   and p.proconfig is not distinct from b.proconfig and p.proacl is not distinct from b.proacl) then
    raise exception 'bh25_db5: % changed its attributes or grants', p_fn;
  end if;
end $h$;

-- ── 1. app39-1 learn_apply: the kept sign-up, never a merged duplicate ───────────────────────────────────────
select pg_temp._bh25_sub('public.learn_apply(jsonb)',
$o$order by (customer_id = nullif(current_setting('mm.learn_cid', true), '')) desc nulls last,$o$,
$n$order by (merged_into is null) desc, /* not merged away by staff first (app39-1) (20261225200400) */
            (customer_id = nullif(current_setting('mm.learn_cid', true), '')) desc nulls last,$n$);
select pg_temp._bh25_sub('public.learn_apply(jsonb)',
$o$(lower(email) = v_email) desc, created_at limit 1;$o$,
$n$(lower(email) = v_email) desc, created_at limit 1;
  /* A duplicate staff merged (staff_app_merge) stays pending but hidden: the answers go on the sign-up it was merged
     into while that one is pending; when that one is decided, this is a new sign-up (app39-1) (20261225200400). */
  for v_hop in 1..5 loop
    exit when v_prev.id is null or v_prev.merged_into is null;
    select * into v_prev from learn_applications x where x.id = v_prev.merged_into for update;
    /* the kept one holds the other account's learners, often the same children spelled another way: when both lists
       together pass one sign-up's five, this is a new sign-up, not a refusal the rider can do nothing about */
    if v_prev.id is not null and v_prev.merged_into is null
       and jsonb_array_length(v_list) + (select count(*) from jsonb_array_elements(v_prev.learners) o
             where not exists (select 1 from jsonb_array_elements(v_list) n
                                where n.value->>'who' = o.value->>'who'
                                  and lower(coalesce(n.value->>'name', '')) = lower(coalesce(o.value->>'name', '')))) > 5 then
      v_prev := null;
    end if;
  end loop;
  if v_prev.id is not null and (v_prev.merged_into is not null or v_prev.status is distinct from 'pending') then
    v_prev := null;
  end if;$n$);
-- the sign-up takes the calling account in the same write, so the row's triggers (cact_learn_applications,
-- learn_heard_to_account) see the account that sent it, never the one it was kept for
select pg_temp._bh25_sub('public.learn_apply(jsonb)',
$o$submissions = submissions + 1, updated_at = now()$o$,
$n$submissions = submissions + 1, updated_at = now(),
      existing_account = case when nullif(current_setting('mm.learn_cid', true), '') is null
                                or customer_id = current_setting('mm.learn_cid', true) then existing_account end, /* it was the other account's (app39-1) */
      customer_id = coalesce(nullif(current_setting('mm.learn_cid', true), ''), customer_id)$n$);
-- the row it wrote, for customer_learn_apply
select pg_temp._bh25_sub('public.learn_apply(jsonb)',
$o$v_new and v_news);$o$,
$n$v_new and v_news)
    returning id into v_prev.id;$n$);
select pg_temp._bh25_sub('public.learn_apply(jsonb)',
$o$return jsonb_build_object('ok', true);$o$,
$n$perform set_config('mm.learn_app', coalesce(v_prev.id::text, ''), true); /* the row written, for customer_learn_apply (app39-1) */
  return jsonb_build_object('ok', true);$n$);

-- ── 2. app39-1 customer_learn_apply: the row learn_apply wrote takes the account and its answers ─────────────
select pg_temp._bh25_sub('public.customer_learn_apply(text,text,jsonb)',
$o$where x.status = 'pending' and (x.customer_id = p_id or (x.customer_id is null and (lower(x.email) = v_email or x.phone = v_phone)))$o$,
$n$where x.status = 'pending'
                    /* the row learn_apply just wrote (app39-1) (20261225200400); the search is only for a learn_apply that names none */
                    and case when coalesce(current_setting('mm.learn_app', true), '') <> '' then x.id::text = current_setting('mm.learn_app', true)
                             else x.merged_into is null and (x.customer_id = p_id or (x.customer_id is null and (lower(x.email) = v_email or x.phone = v_phone))) end$n$);
select pg_temp._bh25_sub('public.customer_learn_apply(text,text,jsonb)',
$o$update learn_applications set customer_id = p_id$o$,
$n$update learn_applications set existing_account = case when customer_id = p_id then existing_account end, /* it was the other account's (app39-1) */ customer_id = p_id$n$);

-- ── 3. session-kind-testride ─────────────────────────────────────────────────────────────────────────────────
select pg_temp._bh25_sub('public._session_kind(text)',
$o$'tyouth') then s.ride_kind$o$,
$n$'tyouth', 'testride') then s.ride_kind$n$);
select pg_temp._bh25_sub('public._svc_out_for(text,text,text)',
$o$'t100r', 'paint') then$o$,
$n$'t100r', 'paint', 'ktbus', 'fri') then$n$);
select pg_temp._bh25_sub('public._bikecrew_session_ok(text)',
$o$'defe5k','blood'$o$,
$n$'defe5k','rm10k','blood'$n$);
select pg_temp._bh25_sub('public._vol_sess_name(text)',
$o$when 'rm10k' then 'Riyadh Marathon Build Up Race'$o$,
$n$when 'rm10k' then 'Riyadh Marathon Build Up Race' when 'testride' then 'Test ride'$n$);
select pg_temp._bh25_sub('public.club_rides()',
$o$'tyouth', 'rm10k')$o$,
$n$'tyouth', 'rm10k', 'testride')$n$);
select pg_temp._bh25_sub('public.member_area(text,text)',
$o$coalesce(s.ride_kind, '') <> 'petromin'$o$,
$n$coalesce(s.ride_kind, '') not in ('petromin', 'testride')$n$);

-- the count kept on the coming dates of the two kinds: the row's trigger (sessions_svc_out) writes it again
update public.sessions s set svc_out = '{}'::jsonb
 where s.event_kind = 'community' and s.ride_kind in ('ktbus', 'fri')
   and left(s.session_date::text, 10) >= to_char((now() at time zone 'Asia/Riyadh')::date - 1, 'YYYY-MM-DD')
   and s.svc_out is distinct from '{}'::jsonb;

-- the kinds' names (the app's ev*Name, app.src.html and i18n/<code>.json)
insert into public.push_words (key, lang, title, body) values
  ('kind:testride', 'en', 'Test ride', ''),
  ('kind:testride', 'ar', 'تجربة دراجة', ''),
  ('kind:testride', 'fr', 'Essai de vélo', ''),
  ('kind:testride', 'es', 'Prueba de bicicleta', ''),
  ('kind:testride', 'pt', 'Teste de bicicleta', ''),
  ('kind:testride', 'ur', 'سائیکل کی آزمائشی سواری', ''),
  ('kind:testride', 'hi', 'साइकिल की टेस्ट राइड', ''),
  ('kind:testride', 'tl', 'Test ride ng bisikleta', ''),
  ('kind:testride', 'ne', 'साइकलको टेस्ट राइड', ''),
  ('kind:testride', 'bn', 'সাইকেলের টেস্ট রাইড', ''),
  ('kind:testride', 'ms', 'Kayuhan percubaan', ''),
  ('kind:ktri', 'en', 'KAUST Triathlon', ''),
  ('kind:ktri', 'ar', 'ترايثلون كاوست', ''),
  ('kind:ktri', 'fr', 'KAUST Triathlon', ''),
  ('kind:ktri', 'es', 'KAUST Triathlon', ''),
  ('kind:ktri', 'pt', 'KAUST Triathlon', ''),
  ('kind:ktri', 'ur', 'KAUST ٹرائیتھلون', ''),
  ('kind:ktri', 'hi', 'KAUST ट्रायथलॉन', ''),
  ('kind:ktri', 'tl', 'KAUST Triathlon', ''),
  ('kind:ktri', 'ne', 'KAUST ट्राइथलन', ''),
  ('kind:ktri', 'bn', 'KAUST ট্রায়াথলন', ''),
  ('kind:ktri', 'ms', 'KAUST Triathlon', ''),
  ('kind:workshop', 'en', 'T100 Triathlon Prep', ''),
  ('kind:workshop', 'ar', 'T100 التحضير للترايثلون', ''),
  ('kind:workshop', 'fr', 'Préparation triathlon T100', ''),
  ('kind:workshop', 'es', 'Preparación de triatlón T100', ''),
  ('kind:workshop', 'pt', 'Preparação para triatlo T100', ''),
  ('kind:workshop', 'ur', 'T100 ٹرائیتھلون تیاری', ''),
  ('kind:workshop', 'hi', 'T100 ट्रायथलॉन तैयारी', ''),
  ('kind:workshop', 'tl', 'T100 Triathlon Prep', ''),
  ('kind:workshop', 'ne', 'T100 ट्रायथलन तयारी', ''),
  ('kind:workshop', 'bn', 'T100 ট্রায়াথলন প্রস্তুতি', ''),
  ('kind:workshop', 'ms', 'Persediaan Triatlon T100', ''),
  ('kind:snd96', 'en', 'Saudi National Day 96 Ride', ''),
  ('kind:snd96', 'ar', 'جولة اليوم الوطني السعودي 96', ''),
  ('kind:snd96', 'fr', 'Sortie Fête nationale saoudienne 96', ''),
  ('kind:snd96', 'es', 'Ruta del Día Nacional Saudí 96', ''),
  ('kind:snd96', 'pt', 'Passeio do Dia Nacional Saudita 96', ''),
  ('kind:snd96', 'ur', 'سعودی قومی دن 96 رائیڈ', ''),
  ('kind:snd96', 'hi', 'सऊदी राष्ट्रीय दिवस 96 राइड', ''),
  ('kind:snd96', 'tl', 'Saudi National Day 96 Ride', ''),
  ('kind:snd96', 'ne', 'साउदी राष्ट्रिय दिवस 96 राइड', ''),
  ('kind:snd96', 'bn', 'সৌদি জাতীয় দিবস 96 রাইড', ''),
  ('kind:snd96', 'ms', 'Kayuhan Hari Kebangsaan Saudi ke-96', ''),
  ('kind:event', 'en', 'Event', ''),
  ('kind:event', 'ar', 'فعالية', ''),
  ('kind:event', 'fr', 'Événement', ''),
  ('kind:event', 'es', 'Evento', ''),
  ('kind:event', 'pt', 'Evento', ''),
  ('kind:event', 'ur', 'ایونٹ', ''),
  ('kind:event', 'hi', 'इवेंट', ''),
  ('kind:event', 'tl', 'Event', ''),
  ('kind:event', 'ne', 'इभेन्ट', ''),
  ('kind:event', 'bn', 'ইভেন্ট', ''),
  ('kind:event', 'ms', 'Acara', '')
on conflict (key, lang) do nothing;

-- ── Checks ───────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text; r record;
begin
  -- still SECURITY DEFINER with a search_path (the helper compared each one's grants)
  foreach f in array array['public.learn_apply(jsonb)', 'public.customer_learn_apply(text,text,jsonb)', 'public._session_kind(text)',
                           'public._svc_out_for(text,text,text)', 'public._bikecrew_session_ok(text)', 'public._vol_sess_name(text)',
                           'public.club_rides()', 'public.member_area(text,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception 'bh25_db5: % lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  -- learn-new-password-gate: the four learn-to-ride writes ask the Community edit right
  for r in select v.fn from (values ('public.staff_learn_new_password(uuid)'),
             ('public.staff_learn_schedule(uuid,timestamp with time zone,text,text)'),
             ('public.staff_learn_decide(uuid,text,text)'), ('public.staff_learn_ask_changes(uuid,text[],text,text)')) v(fn) loop
    if position($s$_staff_mod('community', true)$s$ in pg_get_functiondef(r.fn::regprocedure)) = 0 then
      raise exception 'bh25_db5: % does not ask the Community edit right', r.fn;
    end if;
  end loop;
  if (select count(*) from public.push_words where key in ('kind:testride', 'kind:ktri', 'kind:workshop', 'kind:snd96', 'kind:event')) <> 55 then
    raise exception 'bh25_db5: the kinds'' names are not all there';
  end if;
end $chk$;

drop function if exists pg_temp._bh25_sub(regprocedure, text, text);

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225200400', 'bh25_db5') on conflict (version) do nothing;
commit;

notify pgrst, 'reload schema';

-- check (read only; every column true):
-- select
--   position('v_prev.merged_into for update' in pg_get_functiondef('public.learn_apply(jsonb)'::regprocedure)) > 0 as learn_follows_merge,
--   position('mm.learn_app' in pg_get_functiondef('public.learn_apply(jsonb)'::regprocedure)) > 0
--     and position('mm.learn_app' in pg_get_functiondef('public.customer_learn_apply(text,text,jsonb)'::regprocedure)) > 0 as learn_row_named,
--   position('v_prev.learners) o' in pg_get_functiondef('public.learn_apply(jsonb)'::regprocedure)) > 0
--     and position('customer_id = coalesce(nullif(current_setting(' in pg_get_functiondef('public.learn_apply(jsonb)'::regprocedure)) > 0 as learn_takes_account,
--   position($s$'testride') then s.ride_kind$s$ in pg_get_functiondef('public._session_kind(text)'::regprocedure)) > 0 as kind_testride,
--   public._svc_out_for(to_char(now(), 'YYYY-MM-DD'), 'community', 'ktbus') = '{}'::jsonb
--     and position($s$'ktbus', 'fri') then$s$ in pg_get_functiondef('public._svc_out_for(text,text,text)'::regprocedure)) > 0 as svc_out_seats,
--   position($s$'rm10k'$s$ in pg_get_functiondef('public._bikecrew_session_ok(text)'::regprocedure)) > 0 as crew_no_race,
--   position($s$then 'Test ride'$s$ in pg_get_functiondef('public._vol_sess_name(text)'::regprocedure)) > 0 as named,
--   position($s$'testride')$s$ in pg_get_functiondef('public.club_rides()'::regprocedure)) > 0
--     and position($s$'testride')$s$ in pg_get_functiondef('public.member_area(text,text)'::regprocedure)) > 0 as not_on_club,
--   (select count(*) = 55 from public.push_words where key in ('kind:testride', 'kind:ktri', 'kind:workshop', 'kind:snd96', 'kind:event')) as words_55,
--   not exists (select 1 from public.sessions s where s.event_kind = 'community' and s.ride_kind in ('ktbus', 'fri')
--                and left(s.session_date::text, 10) >= to_char((now() at time zone 'Asia/Riyadh')::date - 1, 'YYYY-MM-DD') and s.svc_out <> '{}'::jsonb) as svc_rows,
--   (select bool_and(p.prosecdef and p.proconfig is not null) from pg_proc p where p.pronamespace = 'public'::regnamespace
--      and p.proname in ('learn_apply', 'customer_learn_apply', '_session_kind', '_svc_out_for', '_bikecrew_session_ok', '_vol_sess_name', 'club_rides', 'member_area')) as definer,
--   exists (select 1 from supabase_migrations.schema_migrations where version = '20261225200400' and name = 'bh25_db5') as ledger;

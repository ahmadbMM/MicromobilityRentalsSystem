-- ============================================================================
-- The numbers on the staff menu and in the bell, in one request (2026-12-26). BOTH databases. Safe to run twice.
--
-- perf-staff-live-7   New staff_rail_counts(): what up to 18 pollers asked for one by one every five minutes on every staff
--                     device. It answers NUMBERS and STAMPS only, never a name, a phone or a row: per section the number its
--                     poller counts, and for a section whose waiting rows the bell lists, a stamp (sig) that moves whenever
--                     those rows do. The app reads a section's rows, the way it did, only when its stamp moved.
--
-- Same numbers by construction: where a poller asks a function, this one asks the SAME function and counts its answer; where a
-- poller reads a table, the filter, the order and the limit below are the poller's own.
--
-- Rights: a key is there only when _staff_mod(<section>) says yes (Ambassadors: admins, as the app), so access hours, the
-- switched-off sections, the second sign-in step and the view-only Owner hold as they do today. A key that is not there
-- (no right, a table this database does not have, a section that failed) leaves that section to its old poller. The
-- first-names-only desk and a Bike crew account get {} and are refused before that anyway by _pgrst_pre_request (neither
-- _pii_min_rpcs() nor _bikecrew_rpcs() lists the function, on purpose); a Door account gets the bookings' two keys alone.
--
-- Nothing else is touched: no table, no policy, no existing function. Until it is applied the app asks as before.
-- The store's and the marketplace's keys appear only where those tables and functions are (staging).
--
-- Roll back: drop function if exists public.staff_rail_counts(); notify pgrst, 'reload schema';
-- ============================================================================

begin;
set local lock_timeout = '5s';

create or replace function public.staff_rail_counts()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  o jsonb := '{}'::jsonb;
  j jsonb;
  v_today date := (now() at time zone 'Asia/Riyadh')::date;
  v_since date := (now() at time zone 'UTC')::date - 30;   -- Care's month, the day the app works out
begin
  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if _staff_pii_min() or _staff_is_bikecrew() then return o; end if;

  -- Every section by itself: one that fails (an older table, a refusal) leaves its key out and the others stand.
  -- People: the held referrals (_refHeldPoll)
  if _staff_mod('community') or _staff_mod('customers') then
    begin
      select jsonb_build_object('n', count(*), 'sig', md5(coalesce(string_agg(concat_ws('|', r.friend_id, r.referrer_id, r.created_at, r.device), ',' order by r.friend_id), '')))
        into j from referrals r where r.held;
      o := o || jsonb_build_object('referrals', j);
    exception when others then raise warning 'staff_rail_counts referrals: %', sqlerrm; end;
  end if;

  -- the applications waiting (_appsProbe)
  if _staff_mod('community') then
    begin
      o := o || jsonb_build_object('apps', jsonb_build_object(
        'ca', (select count(*) from community_applications a where a.status = 'pending' and a.hidden_at is null),
        'la', (select count(*) from learn_applications a where a.status = 'pending' and a.hidden_at is null)));
    exception when others then raise warning 'staff_rail_counts apps: %', sqlerrm; end;
  end if;

  -- the badge requests: every one, and the ones waiting (_bdrPoll)
  if _staff_mod('badgereq') then
    begin
      select jsonb_build_object('total', count(*), 'n', count(*) filter (where b.status = 'pending' and b.hidden_at is null))
        into j from badge_requests b;
      o := o || jsonb_build_object('badgereq', j);
    exception when others then raise warning 'staff_rail_counts badgereq: %', sqlerrm; end;
  end if;

  -- Ask, the testimonials and the reported chat messages (_askCount, _tsmCount, _chsCount): the People right, as they ask
  if _staff_mod('community') then
    begin
      o := o || jsonb_build_object('ask', jsonb_build_object('n', staff_ask_pending()));
    exception when others then raise warning 'staff_rail_counts ask: %', sqlerrm; end;
    begin
      j := staff_testimonials('pending');
      o := o || jsonb_build_object('testimonials', jsonb_build_object('n', j -> 'counts' -> 'pending', 'sig', md5((j -> 'items')::text)));
    exception when others then raise warning 'staff_rail_counts testimonials: %', sqlerrm; end;
    begin
      -- the poller reads 100 at most
      select jsonb_build_object('n', least(count(*), 100), 'sig', md5(coalesce(string_agg(concat_ws('|', h.id, h.customer_id, h.created_at), ',' order by h.id), '')))
        into j from hub_chat h where h.reports > 0 and h.checked_at is null;
      o := o || jsonb_build_object('chat', j);
    exception when others then raise warning 'staff_rail_counts chat: %', sqlerrm; end;
  end if;

  -- Safety feedback (_sfsCount): the bookings' right, as staff_safety_list asks
  if _staff_mod('queue') then
    begin
      j := staff_safety_list('new');
      o := o || jsonb_build_object('safety', jsonb_build_object('n', j -> 'counts' -> 'new', 'sig', md5((j -> 'items')::text)));
    exception when others then raise warning 'staff_rail_counts safety: %', sqlerrm; end;
  end if;

  -- Care (_crCount): staff_care_counts for the same month, and the roster's marks
  if _staff_mod('care') then
    begin
      o := o || jsonb_build_object('care', staff_care_counts(v_since) || jsonb_build_object('since', v_since));
    exception when others then raise warning 'staff_rail_counts care: %', sqlerrm; end;
  end if;
  if _staff_mod('queue') or _staff_mod('care') then
    begin
      o := o || jsonb_build_object('marks', jsonb_build_object('sig', md5(staff_care_marks()::text)));
    exception when others then raise warning 'staff_rail_counts marks: %', sqlerrm; end;
  end if;

  -- Merch and Custom bikes (_mrcCount, _cbkCount): the length of the list each one read
  if _staff_mod('merch') then
    begin
      o := o || jsonb_build_object('merch', jsonb_build_object('n', jsonb_array_length(staff_merch_orders('pending'))));
    exception when others then raise warning 'staff_rail_counts merch: %', sqlerrm; end;
  end if;
  if _staff_mod('custombikes') then
    begin
      o := o || jsonb_build_object('custombikes', jsonb_build_object('n', jsonb_array_length(staff_custom_bike_list('new'))));
    exception when others then raise warning 'staff_rail_counts custombikes: %', sqlerrm; end;
  end if;

  -- the distance claims waiting: the newest 50, as the bell lists them (_dbdClaimPoll)
  if _staff_mod('analytics') then
    begin
      select jsonb_build_object('n', count(*), 'sig', md5(coalesce(string_agg(concat_ws('|', x.id, x.customer_id, x.km, x.created_at), ',' order by x.created_at desc, x.id), '')))
        into j from (select d.id, d.customer_id, d.km, d.created_at from ride_distances d where d.status = 'pending'
                      order by d.created_at desc, d.id limit 50) x;
      o := o || jsonb_build_object('claims', j);
    exception when others then raise warning 'staff_rail_counts claims: %', sqlerrm; end;
  end if;

  -- The lists a device keeps (_wsPoll, _smPoll, _ambPoll): the newest change, which the app compares with its own copy's
  if _staff_mod('workshop') then
    begin
      o := o || jsonb_build_object('workshop', jsonb_build_object('at', (select max(w.updated_at) from workshop_jobs w)));
    exception when others then raise warning 'staff_rail_counts workshop: %', sqlerrm; end;
  end if;
  if _staff_mod('messages') then
    begin
      o := o || jsonb_build_object('messages', jsonb_build_object('at', (select max(m.updated_at) from site_messages m)));
    exception when others then raise warning 'staff_rail_counts messages: %', sqlerrm; end;
  end if;
  if is_admin() then
    begin
      o := o || jsonb_build_object('ambassadors', jsonb_build_object('at', (select max(a.updated_at) from ambassadors a),
                                                                     'red_at', (select max(r.updated_at) from ambassador_redemptions r)));
    exception when others then raise warning 'staff_rail_counts ambassadors: %', sqlerrm; end;
  end if;

  -- the vendors' requests, the newest change from 200 days back, the newest feedback, and the late cancels (_vendorPoll)
  if _staff_mod('vendors') then
    begin
      o := o || jsonb_build_object('vendors', jsonb_build_object(
        'n', (select count(*) from vendor_bookings b where b.status = 'pending' and b.day >= v_today),
        'at', (select max(b.updated_at) from vendor_bookings b where b.day >= v_today - 200),
        'fb_at', (select max(f.updated_at) from vendor_feedback f),
        'late', (select md5(coalesce(string_agg(concat_ws('|', b.id, b.venue_id, b.day, b.updated_at), ',' order by b.id), ''))
                   from vendor_bookings b
                  where b.status = 'cancelled' and b.cancelled_by = 'venue' and b.late_cancel and b.updated_at >= now() - interval '30 days')));
    exception when others then raise warning 'staff_rail_counts vendors: %', sqlerrm; end;
  end if;

  -- The Store and Payments, where the orders are (_stoCounts, and the quotes customers used)
  if to_regclass('public.store_orders') is not null and to_regclass('public.payment_refunds') is not null
     and (_staff_mod('store') or _staff_mod('payments')) then
    begin
      select jsonb_build_object(
        'paid', (select count(*) from store_orders s where s.status = 'paid'),
        'owed', (select count(*) from payment_refunds p where p.status in ('due', 'failed')),
        'sig', md5(concat_ws('#',
          (select string_agg(concat_ws('|', s.id, s.no, s.name, s.paid_at), ',' order by s.id) from store_orders s where s.status = 'paid'),
          'owed', (select string_agg(concat_ws('|', p.id, p.amount, p.created_at), ',' order by p.id) from payment_refunds p where p.status in ('due', 'failed')))))
        into j;
      o := o || jsonb_build_object('store', j);
    exception when others then raise warning 'staff_rail_counts store: %', sqlerrm; end;
  end if;
  -- staff_store_quotes gained an argument on staging (20261225200300), so it is looked for by name. The newest 500 as the
  -- poller's first page reads them, and every quote's own row for the pages after it.
  if to_regclass('public.store_quotes') is not null and _staff_mod('store')
     and exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'staff_store_quotes') then
    begin
      o := o || jsonb_build_object('quotes', jsonb_build_object('sig',
        md5(staff_store_quotes(500)::text || coalesce((select string_agg(q::text, ',' order by q.id) from store_quotes q), ''))));
    exception when others then raise warning 'staff_rail_counts quotes: %', sqlerrm; end;
  end if;

  -- the Marketplace (_mkCount): its own answer, whole
  if to_regprocedure('public.staff_market_counts()') is not null and _staff_mod('market') then
    begin
      o := o || jsonb_build_object('market', staff_market_counts());
    exception when others then raise warning 'staff_rail_counts market: %', sqlerrm; end;
  end if;

  return o;
end $function$;

revoke all on function public.staff_rail_counts() from public, anon;
grant execute on function public.staff_rail_counts() to authenticated;
comment on function public.staff_rail_counts() is
  'The staff menu''s and the bell''s numbers in one answer: numbers and stamps per section the account may open, no names (20261226190000).';

do $chk$
begin
  if not exists (select 1 from pg_proc p where p.oid = 'public.staff_rail_counts()'::regprocedure and p.prosecdef and p.provolatile = 's'
                    and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
    raise exception 'staff_rail_counts lost SECURITY DEFINER, STABLE or its search_path';
  end if;
  if has_function_privilege('anon', 'public.staff_rail_counts()', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_rail_counts()', 'execute') then
    raise exception 'staff_rail_counts: wrong grants';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261226190000', 'web26_rail') on conflict (version) do nothing;
commit;
notify pgrst, 'reload schema';
-- check: select has_function_privilege('authenticated', 'public.staff_rail_counts()', 'execute') as ok,
--               not has_function_privilege('anon', 'public.staff_rail_counts()', 'execute') as closed;

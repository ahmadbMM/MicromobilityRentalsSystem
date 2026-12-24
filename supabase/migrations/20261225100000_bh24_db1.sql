-- ============================================================================
-- Full review 2026-12-24 (bh24), database fixes, package db1 (staging, then production).
--
-- rdelta5-3  staff_undo_checkin asked for the Bookings edit right only, while staff_checkin also refuses an account
--            outside its check-in hours (OUT_OF_HOURS:checkin, 20261213250000). Undoing a check-in (which also puts a
--            payment back and hands a deposit back) now asks the same hours. Admins are never limited, as before.
-- rdelta2-2 / rdelta5-1  Undo check-in: "the bike held for the rider before the check-in" fell back to the row's
--            bike NOW whenever the check-in's own audit line did not change the bike link. A rider checked in with no
--            bike and given one later, or checked in on the held bike H and swapped to S, came back to waiting with
--            that later bike held for them (owner rule: only staff hold bikes). The value at check-in time is used
--            now: the 'old' of the first later audit line that changed assigned_bike_id; the row's own value only
--            when no later line changed it. Null stays null: no hold.
-- rdelta2-1  Undo check-in took back every payment change the same staffer made within three minutes of the
--            check-in as "the check-in's own", so a real Mark paid a minute after an unpaid check-in was silently put
--            back to unpaid. A later line that takes money (paid becomes true and the price is not 0, so not On the
--            house) is the check-in's own only within 30 seconds of it (the payment the bike picker carries over
--            from the drawer is written right behind the check-in); after that the payment stands and the answer
--            says pay_kept 'changed_since', which the app already says to staff. On the house and a fare change keep
--            the three minutes.
-- rdelta5-2  Care read an assignment closed as 'undo' (a check-in taken back) or 'reassigned' as a ride of that
--            bike: _care_bike_of and the "last two rated rides" of _care_on_rating left out 'swapped' only. Both now
--            leave out 'swapped', 'reassigned' and 'undo', as the app's own reader does.
-- portals-2  A volunteer's event certificate asked for after the shift was done but before the hours were logged was
--            issued with 0 hours and every later request (and the automatic one at the first hours) returned that
--            same row. _vol_cert_make_session now writes the event's live hours on such a 0-hour certificate (same
--            serial and code) before it returns it.
-- portals-1  staff_volunteer_hours_void took back the automatic event certificate only. It now also: revokes an
--            event certificate a volunteer or staff made (with hours on it) when the event's last live hours go, or
--            lowers it to the live hours when some remain; and revokes every period certificate of that volunteer
--            whose dates cover the voided day and whose hours are now more than the live hours of its period (the
--            volunteer can make a new one in the portal). The answer gains 'certs_revoked' (a count). Custom
--            certificates (typed by staff) are not touched. No rows are deleted.
-- portals-9  vendor_me sent the whole venue and plan rows minus a deny-list (the plan's staff-set priority and sort
--            reached every venue's browser, and any column added later would too). The venue, the plan, the series,
--            and the feedback in vendor_calendar / vendor_feedback_save are built from named columns now: the same
--            keys as today, without the plan's priority, sort and updated_at.
-- portals-13 (part)  vendor_set_password counted wrong old passwords on the sign-in's counter ('vendor:<login>'),
--            so a locked sign-in (eight wrong passwords from anyone who knows the login) also stopped a signed-in
--            owner changing the password. It keeps its own counter now ('vendorpwd:<user id>'), same limits.
--            NOT done: the sign-in lock itself (see the package notes: it needs the portal's gate secret).
-- stg-money-5  (staging; skipped on a database without the function) pay_hold_extend measured every extension with
--            the ride hold (pay.holdMinutes, 15) although a store order is held store.orderMinutes (30): Keep my
--            place was refused on its first tap for an order. The hold length follows the payment's kind now.
--
-- Every function is patched IN PLACE from the live definition (pg_get_functiondef + replace; each old text must occur
-- the expected number of times or the file stops; a re-run finds the new text and does nothing), so every earlier
-- patch, SECURITY DEFINER, search_path, volatility and grants are kept. Their text came from:
--   staff_undo_checkin(text,uuid,text,text)                   20261222230000_sc_undo_checkin
--   _care_bike_of(text), _care_on_rating()                    20261203160000_care
--   _vol_cert_make_session(text,text,text,text,text)          20261111140000_volunteer_enhancements
--   staff_volunteer_hours_void(bigint)                        20261109120001_volunteer_rework
--   vendor_me(bigint,text), vendor_calendar(bigint,text,date,date)   20261004130000_vendor_portal_hardening
--   vendor_feedback_save(bigint,text,bigint,integer,integer,text,text)   20261014120000_bh14_public
--   vendor_set_password(bigint,text,text,text)                20261110235100_bh10_live_b (+ bh22_db02's bcrypt cost)
--   pay_hold_extend(text,uuid)                                20261111163000_pay_hold_extend (staging)
-- No data is rewritten by this file.
--
-- Rollback idea: the reverse replace of each step (or re-run the files named above, then the later patches).
-- Idempotent.
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- An exact-text replacement in a function's live definition. Already there: nothing. Not the expected count: stop.
create or replace function pg_temp._bh24_sub(p_fn regprocedure, p_old text, p_new text, p_times int default 1)
returns void language plpgsql as $h$
declare d text := pg_get_functiondef(p_fn); n int;
begin
  if position(p_new in d) > 0 then
    raise notice 'bh24_db1: % already has: %', p_fn, left(btrim(p_new), 60);
    return;
  end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> p_times then
    raise exception 'bh24_db1: % holds the old text % times, expected %: %', p_fn, n, p_times, left(btrim(p_old), 90);
  end if;
  execute replace(d, p_old, p_new);
end $h$;

-- ── 1. staff_undo_checkin ────────────────────────────────────────────────────────────────────────────────────
-- rdelta5-3: the check-in hours
select pg_temp._bh24_sub('public.staff_undo_checkin(text,uuid,text,text)',
$o$  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;$o$,
$n$  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  -- the hours check-in itself asks (staff_checkin, 20261213250000): admins are never limited (bh24 db1, rdelta5-3)
  if not _staff_act_ok('checkin') then raise exception 'OUT_OF_HOURS:checkin' using errcode = '42501'; end if;$n$);

-- rdelta2-1: money taken apart from the check-in stands
select pg_temp._bh24_sub('public.staff_undo_checkin(text,uuid,text,text)',
$o$                  and not (y.actor is not distinct from a.actor and y.at <= a.at + interval '3 minutes')) then$o$,
$n$                  and not (y.actor is not distinct from a.actor and y.at <= a.at + interval '3 minutes'
                           -- money taken apart from the check-in (paid, and not on the house: the price then is not
                           -- 0) is the check-in's own only right behind it, the payment carried over from the drawer;
                           -- a Mark paid after that stands (bh24 db1, rdelta2-1)
                           and not (y.changed -> 'paid' ->> 'new' = 'true'
                                    and y.at > a.at + interval '30 seconds'
                                    and (case when y.changed ? 'price' then (y.changed -> 'price' ->> 'new')::numeric
                                              when exists (select 1 from public.audit_log z
                                                            where z.tbl = 'queue_entries' and z.row_id = q.id
                                                              and z.id > y.id and z.changed ? 'price')
                                              then (select (z.changed -> 'price' ->> 'old')::numeric from public.audit_log z
                                                     where z.tbl = 'queue_entries' and z.row_id = q.id
                                                       and z.id > y.id and z.changed ? 'price' order by z.id limit 1)
                                              else q.price end) is distinct from 0))) then$n$);

-- rdelta2-2 / rdelta5-1: the bike link as it was at the check-in, not as it is now
select pg_temp._bh24_sub('public.staff_undo_checkin(text,uuid,text,text)',
$o$  v_pre_bike := case when a.id is not null and a.changed ? 'assigned_bike_id' then a.changed -> 'assigned_bike_id' ->> 'old'
                     when a.id is not null then q.assigned_bike_id end;$o$,
$n$  -- The check-in line did not change the link (the held bike was the one claimed, or there was none): the link at
  -- that time is the 'old' of the first later change of it (a bike given or swapped after the check-in is not a hold);
  -- the row's own value only when nothing changed it since (bh24 db1, rdelta2-2 / rdelta5-1).
  if a.id is not null and a.changed ? 'assigned_bike_id' then
    v_pre_bike := a.changed -> 'assigned_bike_id' ->> 'old';
  elsif a.id is not null then
    select y.changed -> 'assigned_bike_id' ->> 'old' as o into l from public.audit_log y
     where y.tbl = 'queue_entries' and y.row_id = q.id and y.id > a.id and y.changed ? 'assigned_bike_id'
     order by y.id limit 1;
    if found then v_pre_bike := l.o; else v_pre_bike := q.assigned_bike_id; end if;
  end if;$n$);

-- ── 2. rdelta5-2: Care does not count a check-in taken back (or a bike handed on) as a ride of that bike ────────
select pg_temp._bh24_sub('public._care_bike_of(text)',
$o$coalesce(ba.return_condition, '') <> 'swapped'$o$,
$n$coalesce(ba.return_condition, '') not in ('swapped', 'reassigned', 'undo')  /* bh24 db1, rdelta5-2 */$n$);
select pg_temp._bh24_sub('public._care_on_rating()',
$o$coalesce(ba.return_condition, '') <> 'swapped'$o$,
$n$coalesce(ba.return_condition, '') not in ('swapped', 'reassigned', 'undo')  /* bh24 db1, rdelta5-2 */$n$);

-- ── 3. portals-2: a 0-hour event certificate takes the hours logged since ──────────────────────────────────────
select pg_temp._bh24_sub('public._vol_cert_make_session(text,text,text,text,text)',
$o$  if found then
    return jsonb_build_object('ok', true, 'id', _old.id, 'kind', 'session', 'serial', _old.serial, 'code', _old.code,$o$,
$n$  if found then
    -- Issued before the hours were logged (a finished shift, 0 hours): it takes the event's live hours now, same
    -- serial and code, so the certificate and its check page stop reading hour-less (bh24 db1, portals-2).
    if coalesce(_old.hours, 0) = 0 then
      select coalesce(sum(h.hours), 0) into _h from volunteer_hours h
       where h.customer_id = p_customer and h.session_id = p_session and h.voided_at is null;
      if _h > 0 then
        update volunteer_certs vc
           set hours = _h,
               sessions = case when jsonb_typeof(vc.sessions) = 'array' and jsonb_array_length(vc.sessions) = 1
                               then jsonb_set(vc.sessions, '{0,hours}', to_jsonb(_h)) else vc.sessions end
         where vc.id = _old.id
        returning * into _old;
      end if;
    end if;
    return jsonb_build_object('ok', true, 'id', _old.id, 'kind', 'session', 'serial', _old.serial, 'code', _old.code,$n$);

-- ── 4. portals-1: voided hours reach the certificates a volunteer or staff made ────────────────────────────────
select pg_temp._bh24_sub('public.staff_volunteer_hours_void(bigint)',
$o$  return jsonb_build_object('ok', true, 'total', _tot - h.hours, 'rewards_back', _back);$o$,
$n$  -- A certificate a volunteer or staff made must not say more hours than are live (bh24 db1, portals-1). The
  -- automatic event one is handled above and by _vol_cert_follow; custom certificates (typed by staff) are left.
  declare _live numeric; _n int := 0; _m int;
  begin
    if h.session_id is not null then
      select coalesce(sum(x.hours), 0) into _live from volunteer_hours x
       where x.customer_id = h.customer_id and x.session_id = h.session_id and x.voided_at is null;
      if _live <= 0 then
        update volunteer_certs set revoked_at = now(), revoked_by = _vol_op()
         where customer_id = h.customer_id and session_id = h.session_id and kind = 'session'
           and issued_by is distinct from 'auto' and revoked_at is null and hours > 0;
        get diagnostics _n = row_count;
      else
        update volunteer_certs vc
           set hours = _live,
               sessions = case when jsonb_typeof(vc.sessions) = 'array' and jsonb_array_length(vc.sessions) = 1
                               then jsonb_set(vc.sessions, '{0,hours}', to_jsonb(_live)) else vc.sessions end
         where vc.customer_id = h.customer_id and vc.session_id = h.session_id and vc.kind = 'session'
           and vc.issued_by is distinct from 'auto' and vc.revoked_at is null and vc.hours > _live;
      end if;
    end if;
    update volunteer_certs vc set revoked_at = now(), revoked_by = _vol_op()
     where vc.customer_id = h.customer_id and vc.kind = 'period' and vc.revoked_at is null
       and h.worked_on between vc.period_from and vc.period_to
       and vc.hours > (select coalesce(sum(x.hours), 0) from volunteer_hours x
                        where x.customer_id = vc.customer_id and x.voided_at is null
                          and x.worked_on between vc.period_from and vc.period_to);
    get diagnostics _m = row_count;
    return jsonb_build_object('ok', true, 'total', _tot - h.hours, 'rewards_back', _back, 'certs_revoked', _n + _m);
  end;$n$);

-- ── 5. portals-9: the vendors portal gets named columns ────────────────────────────────────────────────────────
select pg_temp._bh24_sub('public.vendor_me(bigint,text)',
$o$    'venue', to_jsonb(v) - 'staff_notes' - 'created_by',$o$,
$n$    -- named columns, so a staff-side column added later never reaches the venue (bh24 db1, portals-9)
    'venue', jsonb_build_object('id', v.id, 'name', v.name, 'name_ar', v.name_ar, 'kind', v.kind, 'area', v.area,
                                'map_url', v.map_url, 'seats', v.seats, 'contact_name', v.contact_name,
                                'contact_phone', v.contact_phone, 'contact_email', v.contact_email,
                                'offer_en', v.offer_en, 'offer_ar', v.offer_ar, 'tier_id', v.tier_id,
                                'status', v.status, 'created_at', v.created_at, 'updated_at', v.updated_at),$n$);
select pg_temp._bh24_sub('public.vendor_me(bigint,text)',
$o$    'tier', to_jsonb(t),$o$,
$n$    -- the plan without its staff-set priority and sort (bh24 db1, portals-9)
    'tier', jsonb_build_object('id', t.id, 'name_en', t.name_en, 'name_ar', t.name_ar, 'modes', t.modes,
                               'max_per_month', t.max_per_month, 'horizon_days', t.horizon_days,
                               'min_lead_days', t.min_lead_days, 'cancel_cutoff_days', t.cancel_cutoff_days,
                               'benefits', t.benefits, 'active', t.active),$n$);
select pg_temp._bh24_sub('public.vendor_me(bigint,text)',
$o$jsonb_agg(to_jsonb(s) - 'requested_by' order by s.starts_on)$o$,
$n$jsonb_agg(jsonb_build_object('id', s.id, 'venue_id', s.venue_id, 'ordinal', s.ordinal,
                                   'interval_months', s.interval_months, 'starts_on', s.starts_on, 'until', s.until,
                                   'status', s.status, 'created_at', s.created_at) order by s.starts_on)$n$);
select pg_temp._bh24_sub('public.vendor_calendar(bigint,text,date,date)',
$o$(select to_jsonb(f) - 'submitted_by' from vendor_feedback f where f.booking_id = b.id)$o$,
$n$(select jsonb_build_object('booking_id', f.booking_id, 'venue_id', f.venue_id, 'day', f.day, 'rating', f.rating,
                                                           'turnout', f.turnout, 'went_well', f.went_well, 'improve', f.improve,
                                                           'created_at', f.created_at, 'updated_at', f.updated_at)  /* bh24 db1, portals-9 */
                                              from vendor_feedback f where f.booking_id = b.id)$n$);
select pg_temp._bh24_sub('public.vendor_feedback_save(bigint,text,bigint,integer,integer,text,text)',
$o$  return to_jsonb(f) - 'submitted_by';$o$,
$n$  return jsonb_build_object('booking_id', f.booking_id, 'venue_id', f.venue_id, 'day', f.day, 'rating', f.rating,
                            'turnout', f.turnout, 'went_well', f.went_well, 'improve', f.improve,
                            'created_at', f.created_at, 'updated_at', f.updated_at);  /* named columns (bh24 db1, portals-9) */$n$);

-- ── 6. portals-13 (part): changing the password keeps its own wrong-tries counter ──────────────────────────────
-- 'vendorpwd:<user id>': a sign-in locked from outside no longer stops a signed-in owner (bh24 db1, portals-13).
select pg_temp._bh24_sub('public.vendor_set_password(bigint,text,text,text)',
$o$'vendor:' || u.login$o$,
$n$'vendorpwd:' || u.id::text$n$, 3);

-- ── 7. stg-money-5 (staging): Keep my place follows the kind's own hold ────────────────────────────────────────
do $do$
begin
  if to_regprocedure('public.pay_hold_extend(text,uuid)') is null then
    raise notice 'bh24_db1: no pay_hold_extend here (production before online payments): left alone';
    return;
  end if;
  perform pg_temp._bh24_sub('public.pay_hold_extend(text,uuid)',
$o$  mins := _pay_int('pay.holdMinutes', 15, 5, 60);$o$,
$n$  -- a store order is held store.orderMinutes (store_checkout), a ride pay.holdMinutes (bh24 db1, stg-money-5)
  mins := case when p.kind = 'order' then _pay_int('store.orderMinutes', 30, 10, 120)
               else _pay_int('pay.holdMinutes', 15, 5, 60) end;$n$);
end $do$;

do $chk$
declare f text; d text; r record;
begin
  -- every function this file wrote is still SECURITY DEFINER with a search_path, and carries the change
  for r in select * from (values
      ('public.staff_undo_checkin(text,uuid,text,text)', 'rdelta5-3'),
      ('public.staff_undo_checkin(text,uuid,text,text)', 'rdelta2-1'),
      ('public.staff_undo_checkin(text,uuid,text,text)', 'rdelta2-2 / rdelta5-1'),
      ('public._care_bike_of(text)', 'rdelta5-2'),
      ('public._care_on_rating()', 'rdelta5-2'),
      ('public._vol_cert_make_session(text,text,text,text,text)', 'portals-2'),
      ('public.staff_volunteer_hours_void(bigint)', 'portals-1'),
      ('public.vendor_me(bigint,text)', 'portals-9'),
      ('public.vendor_calendar(bigint,text,date,date)', 'portals-9'),
      ('public.vendor_feedback_save(bigint,text,bigint,integer,integer,text,text)', 'portals-9'),
      ('public.vendor_set_password(bigint,text,text,text)', 'vendorpwd:'),
      ('public.pay_hold_extend(text,uuid)', 'stg-money-5')) v(fn, mark) loop
    if r.fn = 'public.pay_hold_extend(text,uuid)' and to_regprocedure(r.fn) is null then continue; end if;
    if not exists (select 1 from pg_proc p where p.oid = r.fn::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', r.fn;
    end if;
    if position(r.mark in pg_get_functiondef(r.fn::regprocedure)) = 0 then
      raise exception '% does not carry this file''s change (%)', r.fn, r.mark;
    end if;
  end loop;
  d := pg_get_functiondef('public.vendor_me(bigint,text)'::regprocedure);
  if position('to_jsonb(' in d) > 0 then raise exception 'vendor_me still sends a whole row'; end if;
  -- grants as before: the staff and internal ones are not the public's
  foreach f in array array['public.staff_undo_checkin(text,uuid,text,text)', 'public._care_bike_of(text)',
                           'public._care_on_rating()', 'public._vol_cert_make_session(text,text,text,text,text)'] loop
    if has_function_privilege('anon', f, 'execute') then raise exception 'anon may run %', f; end if;
  end loop;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225100000', 'bh24_db1')
on conflict do nothing;

commit;

-- check: select position('OUT_OF_HOURS:checkin' in pg_get_functiondef('public.staff_undo_checkin(text,uuid,text,text)'::regprocedure)) > 0 as undo_hours,
--               position('''undo''' in pg_get_functiondef('public._care_bike_of(text)'::regprocedure)) > 0 as care_undo,
--               position('to_jsonb(' in pg_get_functiondef('public.vendor_me(bigint,text)'::regprocedure)) = 0 as vendor_named,
--               position('vendorpwd:' in pg_get_functiondef('public.vendor_set_password(bigint,text,text,text)'::regprocedure)) > 0 as pwd_counter,
--               (select version from supabase_migrations.schema_migrations where version = '20261225100000') as ledger;

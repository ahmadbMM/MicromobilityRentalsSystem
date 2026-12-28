-- ============================================================================
-- AlUla Trail Race Trip (the user, 2026-12-28: "create me a new session for a alula trip to participate in alula trail
-- race it's gonna only contain the villas the members ae gonna sleep in the night of the race, check in 21 january and
-- check out 23 january ... this is the registration website for the race put it as the last step"). Their picks: a
-- member books a place and staff assign the villa; villas for men and villas for women, as two sessions; a fixed price
-- paid by bank transfer after staff approve; community members only, each booking approved by staff; the race's page
-- as the last step with a reminder until they say they registered; the booking asks which distance they will run; a
-- badge for the trip.
--
-- ride_kind 'alula', event_kind 'community', open_to_all false (the members gate), needs_approval true, paid_ride true,
-- sessions.price the price of a place, gender_only 'male' or 'female' (_gender_entry_guard, as the pool sessions),
-- session id suffix -al. No bike. The stay is two nights: session_date is the check-in, bike_slots._out the check-out.
--   1. queue_entries.al_race: the distance the member will run at the AlUla Trail Race ('100', '50', '23', '10', '3'
--      km) or 'none' (comes along, not racing); null = not answered yet. queue_entries.villa: the villa staff put the
--      member in, a name staff type.
--   2. customer_set_al_race(p_id, p_token, p_entry, p_race) -> boolean: the member's own live place on the trip.
--      staff_set_al_villa(p_entry, p_villa) -> boolean: staff who may change Bookings.
--   3. _alula_entry_guard: one live place per account on a session of the kind (ONE_PER_SESSION); staff are exempt.
--   4. The kind wherever a server function lists 'paint' in a kind list, 'alula' after it, patched on the LIVE
--      definition: no bike (_session_no_bike, _bikecrew_session_ok, _svc_out_for, _tag_house, _wpass_rides, _lr_board2,
--      _lr_rides), its own name and words (_session_kind, _updates_key, xp_kind_ratings), the activity waiver
--      (staff_record_waiver, waiver_accept), a featured date (calendar_feed, _feed_openings), never on the website's
--      public club list (club_rides), and a place costs the session's own price (_fare_now, _price_by_rules).
--      _vol_sess_name names it; the promo kind constraint knows it; customer_set_race_reg takes its rows ("registered
--      on the race's page").
--   5. The bank transfer and its receipt are the KAUST transport's (customer_vl_ticket, vl_receipts, staff_vl_receipt,
--      staff_vl_receipt_put): each takes an alula row too. A member sends a receipt only once staff approved the
--      booking. The account is MicroMobility's own, so a confirmed transfer is our revenue (_mt_core,
--      _report_snapshot_data), as the transport's.
--   6. The badge alula_trip, earned by a place checked in or finished on the trip (the app computes it), shown only to
--      those who hold it. push_words 'kind:alula'.
--
-- Safe before the app: nothing reads 'alula' until a session of that kind exists; the two session rows are a separate
-- script (supabase/checks/alula-trip-sessions-2027-01-21.sql), run once the app that knows the kind is live.
-- Idempotent: every patch skips a definition that already carries it.
--
-- Undo: drop trigger if exists queue_entries_alula_guard on public.queue_entries; drop function if exists
--       public._alula_entry_guard(), public.customer_set_al_race(text, text, text, text), public.staff_set_al_villa(text,
--       text); alter table public.queue_entries drop column if exists al_race, drop column if exists villa; delete from
--       public.push_words where key = 'kind:alula'; delete from public.customer_badges where badge_id = 'bd_alula_trip';
--       delete from public.badges where id = 'bd_alula_trip'; in each patched function take ", 'alula'" out again.
-- Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if position(b in def) > 0 then return def; end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

-- ── 1. the distance and the villa ──────────────────────────────────────────────
alter table public.queue_entries add column if not exists al_race text;
alter table public.queue_entries add column if not exists villa text;
alter table public.queue_entries drop constraint if exists queue_entries_al_race_chk;
alter table public.queue_entries add constraint queue_entries_al_race_chk
  check (al_race is null or al_race in ('100', '50', '23', '10', '3', 'none'));
alter table public.queue_entries drop constraint if exists queue_entries_villa_chk;
alter table public.queue_entries add constraint queue_entries_villa_chk
  check (villa is null or (length(villa) between 1 and 60));
comment on column public.queue_entries.al_race is
  'AlUla Trail Race Trip: the distance the member runs, in km (100, 50, 23, 10, 3), or none (not racing); null = not answered (20261228160000).';
comment on column public.queue_entries.villa is
  'AlUla Trail Race Trip: the villa staff put the member in, as staff typed it (20261228160000).';

-- ── 2. the member''s distance, staff''s villa ─────────────────────────────────────
create or replace function public.customer_set_al_race(p_id text, p_token text, p_entry text, p_race text)
returns boolean
language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare
  v_r text := lower(btrim(coalesce(p_race, '')));
begin
  if not _cust_token_ok(p_id, p_token) then return false; end if;
  if v_r not in ('100', '50', '23', '10', '3', 'none') then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'al_race';
  end if;
  update queue_entries x
     set al_race = v_r
    from sessions s
   where s.id = x.session_id
     and coalesce(s.ride_kind, '') = 'alula'
     and x.id = p_entry
     and x.customer_id = p_id
     and coalesce(x.status, '') not in ('cancelled', 'removed', 'noshow', 'done');
  return found;
end $function$;
revoke all on function public.customer_set_al_race(text, text, text, text) from public;
grant execute on function public.customer_set_al_race(text, text, text, text) to anon, authenticated;

create or replace function public.staff_set_al_villa(p_entry text, p_villa text)
returns boolean
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_v text := nullif(left(btrim(regexp_replace(coalesce(p_villa, ''), '\s+', ' ', 'g')), 60), '');
begin
  if not coalesce((select public._staff_mod('queue', true)), false) then
    raise exception 'STAFF_ONLY: staff only' using errcode = '42501';
  end if;
  update queue_entries x
     set villa = v_v
    from sessions s
   where s.id = x.session_id
     and coalesce(s.ride_kind, '') = 'alula'
     and x.id = p_entry;
  return found;
end $function$;
revoke all on function public.staff_set_al_villa(text, text) from public, anon;
grant execute on function public.staff_set_al_villa(text, text) to authenticated;

-- ── 3. one place per account ───────────────────────────────────────────────────
create or replace function public._alula_entry_guard()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
declare
  s record;
  _live int;
begin
  if new.customer_id is null or (select is_staff()) then return new; end if;
  select x.ride_kind, x.event_kind into s from sessions x where x.id = new.session_id;
  if not found or coalesce(s.ride_kind, '') <> 'alula' or coalesce(s.event_kind, '') <> 'community' then
    return new;
  end if;
  -- leaving, finishing or being marked a no-show is never refused
  if coalesce(new.status, '') in ('cancelled', 'removed', 'noshow', 'done') then return new; end if;
  -- a live row that stays on its session is not judged again
  if tg_op = 'UPDATE' and old.session_id is not distinct from new.session_id
     and coalesce(old.status, '') not in ('cancelled', 'removed', 'noshow') then
    return new;
  end if;
  -- the same lock _solo_ride_cap and _paint_entry_guard take, so two bookings sent at once take turns
  perform pg_advisory_xact_lock(hashtext('ridecap:' || coalesce(new.session_id, '') || ':' || new.customer_id));
  select count(*) into _live
    from queue_entries q
   where q.session_id = new.session_id
     and q.customer_id = new.customer_id
     and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')
     and q.id <> new.id;
  if _live >= 1 then
    raise exception 'One place per person on this session.' using detail = 'ONE_PER_SESSION';
  end if;
  return new;
end $function$;
revoke execute on function public._alula_entry_guard() from public, anon, authenticated;

drop trigger if exists queue_entries_alula_guard on public.queue_entries;
create trigger queue_entries_alula_guard
  before insert or update of status, session_id on public.queue_entries
  for each row execute function public._alula_entry_guard();

-- ── 4. the kind ────────────────────────────────────────────────────────────────
-- the promo kind list, from the constraint as it stands
do $do$
declare v text;
begin
  select pg_get_constraintdef(c.oid) into v from pg_constraint c
   where c.conname = 'promo_codes_ride_kind_known' and c.conrelid = 'public.promo_codes'::regclass;
  if v is null then raise exception 'promo_codes_ride_kind_known is missing'; end if;
  if position($s$'alula'$s$ in v) = 0 then
    v := pg_temp._once(v, $a$'paint'::text$a$, $b$'paint'::text, 'alula'::text$b$);
    execute 'alter table public.promo_codes drop constraint promo_codes_ride_kind_known';
    execute 'alter table public.promo_codes add constraint promo_codes_ride_kind_known ' || v;
  end if;
end $do$;

-- 'alula' after 'paint' in every kind list of these functions (a list item: 'paint' after a comma or an opening
-- bracket, never the "when 'paint' then" of a name)
do $do$
declare
  names text[] := array['_session_kind', '_session_no_bike', '_bikecrew_session_ok', '_svc_out_for', '_tag_house',
                        '_wpass_rides', '_lr_board2', '_lr_rides', '_updates_key', 'xp_kind_ratings',
                        'staff_record_waiver', 'waiver_accept', 'calendar_feed', '_feed_openings', 'club_rides',
                        '_fare_now', '_price_by_rules'];
  n text; r record; v text; w text; hit int;
begin
  foreach n in array names loop
    hit := 0;
    for r in select p.oid from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
              where ns.nspname = 'public' and p.proname = n and p.prokind = 'f' loop
      hit := hit + 1;
      v := pg_get_functiondef(r.oid);
      w := regexp_replace(v, $re$([,(\[]\s*)'paint'(?!\s*,\s*'alula')$re$, $rp$\1'paint', 'alula'$rp$, 'g');
      if w <> v then execute w; end if;
      if position($s$'paint', 'alula'$s$ in pg_get_functiondef(r.oid)) = 0 then
        raise exception 'no kind list was found in %', n;
      end if;
    end loop;
    if hit = 0 then raise exception 'function % is missing', n; end if;
  end loop;
end $do$;

do $do$
declare v text;
begin
  -- its stock name where a session is named
  select pg_get_functiondef('public._vol_sess_name'::regproc) into v;
  v := pg_temp._once(v,
    $a$when 'paint' then 'Tee Painting Workshop'$a$,
    $b$when 'paint' then 'Tee Painting Workshop' when 'alula' then 'AlUla Trail Race Trip' /* 20261228160000 */$b$);
  execute v;

  -- "registered on the race's page": the member's answer on a place of the trip
  select pg_get_functiondef('public.customer_set_race_reg'::regproc) into v;
  v := pg_temp._once(v,
    $a$in ('defe5k', 'rm10k', 'ktri', 't100r')$a$,
    $b$in ('defe5k', 'rm10k', 'ktri', 't100r', 'alula')$b$);
  execute v;

  -- ── 5. the bank transfer and its receipt ──
  select pg_get_functiondef('public.customer_vl_ticket'::regproc) into v;
  v := pg_temp._once(v,
    $a$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus')$a$,
    $b$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus', 'alula')$b$);
  v := pg_temp._once(v,
    $a$if v_kind in ('arena', 'ktbus') and v_a = 'have' then return false; end if;$a$,
    $b$if v_kind in ('arena', 'ktbus', 'alula') and v_a = 'have' then return false; end if;
  -- the AlUla trip: the transfer comes after staff approve the booking (20261228160000)
  if v_kind = 'alula' and not exists (select 1 from queue_entries q where q.id = p_entry_id and q.approval = 'approved') then
    return false;
  end if;$b$);
  execute v;

  select pg_get_functiondef('public.staff_vl_receipt'::regproc) into v;
  v := pg_temp._once(v,
    $a$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus')$a$,
    $b$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus', 'alula')$b$);
  execute v;

  select pg_get_functiondef('public.staff_vl_receipt_put'::regproc) into v;
  v := pg_temp._once(v,
    $a$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus')$a$,
    $b$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus', 'alula')$b$);
  execute v;

  -- a confirmed transfer on the trip reaches MicroMobility's own account: revenue, as the transport's
  select pg_get_functiondef('public._mt_core'::regproc) into v;
  v := pg_temp._once(v,
    $a$pay_method is distinct from 'transfer' or rk = 'ktbus'$a$,
    $b$pay_method is distinct from 'transfer' or rk in ('ktbus', 'alula')$b$);
  execute v;

  select pg_get_functiondef('public._report_snapshot_data'::regproc) into v;
  v := pg_temp._once(v,
    $a$q.pay_method is distinct from 'transfer' or coalesce(s.ride_kind, '') = 'ktbus'$a$,
    $b$q.pay_method is distinct from 'transfer' or coalesce(s.ride_kind, '') in ('ktbus', 'alula')$b$);
  execute v;
end $do$;

-- _updates_key stated whole, as the patch above leaves it (the same text the two databases hold: the list a session
-- with no bike is told by, which tests/updates-list.spec.ts reads from the newest file that states the function)
create or replace function public._updates_key(p_key text, p_session text)
returns text
language sql stable security definer set search_path to 'public'
as $$
  select case when _session_kind(p_session) in ('swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'rm10k', 'blood', 'yoga', 'farm', 'ktri', 't100r', 'paint', 'alula', 'ktbus')
              then p_key || '_s' else p_key end;
$$;
revoke all on function public._updates_key(text, text) from public, anon, authenticated;

insert into public.push_words (key, lang, title, body) values
  ('kind:alula', 'en', 'AlUla Trail Race Trip', ''),
  ('kind:alula', 'ar', 'رحلة سباق درب العلا', ''),
  ('kind:alula', 'fr', 'AlUla Trail Race Trip', ''),
  ('kind:alula', 'es', 'AlUla Trail Race Trip', ''),
  ('kind:alula', 'pt', 'AlUla Trail Race Trip', ''),
  ('kind:alula', 'ur', 'AlUla Trail Race Trip', ''),
  ('kind:alula', 'hi', 'AlUla Trail Race Trip', ''),
  ('kind:alula', 'tl', 'AlUla Trail Race Trip', ''),
  ('kind:alula', 'ne', 'AlUla Trail Race Trip', ''),
  ('kind:alula', 'bn', 'AlUla Trail Race Trip', ''),
  ('kind:alula', 'ms', 'AlUla Trail Race Trip', '')
on conflict (key, lang) do update set title = excluded.title, body = excluded.body;

-- ── 6. the trip's badge ────────────────────────────────────────────────────────
insert into public.badges (id, slug, icon, color, name, name_ar, description, description_ar, system, auto, sort, held_only) values
  ('bd_alula_trip', 'alula_trip', 'alula', 'orange', 'AlUla Trail Race Trip', 'رحلة سباق درب العلا',
   'Go on the AlUla Trail Race Trip.', 'شارك في رحلة سباق درب العلا.', true, true, 98, true)
on conflict (slug) do update set icon = excluded.icon, color = excluded.color, name = excluded.name, name_ar = excluded.name_ar,
  description = excluded.description, description_ar = excluded.description_ar, system = true, auto = true, retired = false,
  sort = excluded.sort, held_only = true;

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
declare n text;
begin
  if exists (select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
              where ns.nspname = 'public'
                and p.proname in ('_session_kind', '_vol_sess_name', 'calendar_feed', '_lr_board2', '_lr_rides', '_svc_out_for',
                                  '_tag_house', '_updates_key', 'staff_record_waiver', 'waiver_accept', 'xp_kind_ratings',
                                  'customer_set_race_reg', 'club_rides', '_alula_entry_guard', 'customer_set_al_race',
                                  'staff_set_al_villa', 'customer_vl_ticket', 'staff_vl_receipt', 'staff_vl_receipt_put',
                                  '_wpass_rides', '_bikecrew_session_ok', '_price_by_rules')
                and (not p.prosecdef or p.proconfig is null)) then
    raise exception 'a definer function lost SECURITY DEFINER or its search_path';
  end if;
  foreach n in array array['_session_kind(text)', '_vol_sess_name(text)', '_alula_entry_guard()', '_updates_key(text,text)'] loop
    if has_function_privilege('anon', 'public.' || n, 'execute') or has_function_privilege('authenticated', 'public.' || n, 'execute') then
      raise exception 'an internal function is executable by a client: %', n;
    end if;
  end loop;
  foreach n in array array['customer_set_race_reg(text,text,text,text)', 'customer_set_al_race(text,text,text,text)',
                           'customer_vl_ticket(text,text,text,text,text)'] loop
    if not has_function_privilege('anon', 'public.' || n, 'execute') or not has_function_privilege('authenticated', 'public.' || n, 'execute') then
      raise exception 'a rider function lost a client grant: %', n;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.staff_set_al_villa(text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_set_al_villa(text,text)', 'execute') then
    raise exception 'staff_set_al_villa has the wrong grants';
  end if;
  if position($s$when 'alula' then 'AlUla Trail Race Trip'$s$ in pg_get_functiondef('public._vol_sess_name'::regproc)) = 0 then
    raise exception '_vol_sess_name does not name the trip';
  end if;
  if position($s$'ktbus', 'alula')$s$ in pg_get_functiondef('public.customer_vl_ticket'::regproc)) = 0
     or position($s$'ktbus', 'alula')$s$ in pg_get_functiondef('public.staff_vl_receipt'::regproc)) = 0
     or position($s$'ktbus', 'alula')$s$ in pg_get_functiondef('public.staff_vl_receipt_put'::regproc)) = 0 then
    raise exception 'the receipt functions do not take the trip';
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'queue_entries_alula_guard'
                   and tgrelid = 'public.queue_entries'::regclass and not tgisinternal) then
    raise exception 'queue_entries_alula_guard is missing';
  end if;
  if not exists (select 1 from public.badges where slug = 'alula_trip' and icon = 'alula' and system and auto and not retired and held_only) then
    raise exception 'the alula_trip badge is missing';
  end if;
  if (select count(*) from public.push_words where key = 'kind:alula') <> 11 then
    raise exception 'the kind:alula push words are not all there';
  end if;
  if position($s$'alula'$s$ in pg_get_constraintdef((select oid from pg_constraint where conname = 'promo_codes_ride_kind_known'))) = 0 then
    raise exception 'the promo kind list does not know the trip';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261228160000', 'alula_trip')
on conflict (version) do nothing;

commit;

-- Check (expect: the two columns; the three functions; the trigger; the badge; 11 push words):
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries' and column_name in ('al_race', 'villa')) as cols,
       (select count(*) from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace where ns.nspname = 'public' and p.proname in ('customer_set_al_race', 'staff_set_al_villa', '_alula_entry_guard')) as fns,
       (select count(*) from pg_trigger where tgname = 'queue_entries_alula_guard' and not tgisinternal) as trg,
       (select count(*) from public.badges where slug = 'alula_trip') as badge,
       (select count(*) from public.push_words where key = 'kind:alula') as words,
       public._session_kind('none') is null as kind_fn_ok;

-- ============================================================================
-- A problem with the bike during the ride (the owner's pick of 2026-12-25, card 27). For PROD and STAGING. Comes after
-- 20261227145000 (the desk view gets its new column at the end, behind that file's).
--
-- What it adds
--  1. queue_entries.bike_problem: the rider's open request, or the last one:
--       {at, fault, type, size, bike, report, swap_done_at, done}
--     type and size are the bike's the rider is on (the bike on the booking when there is one, else the type booked and the size its
--     height fits). done says how it ended: 'handed' (staff tapped Handed), 'bike' (another bike was put on the booking), 'off' (the
--     check-in was taken back, or the booking moved). A request counts as open only while the rider is checked in, so a return or a
--     check-out takes it away, and until 30 minutes after the session's last time. No name in it: the rider's own app reads the row.
--  2. bike_report keeps its call and gains a last argument, p_swap (false by default: a call without it answers as before). It now
--     takes a booking with no bike number, and two more words, 'small' and 'big'. With p_swap it also asks the crew for a swap;
--     a second one within ten minutes of a request still open is answered with that request ('limit', 'problem').
--  3. bike_reports: bike_id may be empty; bike_type and bike_size are new. Too small and Too big are kept as resolved: nothing to
--     repair, only to count.
--  4. staff_swap_handed (Bookings' edit right; on the first-names desk's list) and bikecrew_swap_done (the Bike crew's own; its Undo
--     takes it back) end a request.
--  5. screen_feed: an open request is a row of its area's TV, marked 'swap', with the number, first name, type and size. Never the
--     fault, never the height. It does not leave after 30 minutes as a waiting rider does. bikecrew_board: 'problem' on the row.
--
-- Changed from their live text (read 2026-12-25, the same in both databases; md5 of prosrc):
--   whole: bike_report 1e257fbbf5cfda8d560d6814eb9dadd8 (a new last argument: the old signature is dropped in this transaction)
--   in place, each piece found exactly once: screen_feed a47ba7e7c35d83f9354f969336967fdd, bikecrew_board
--   66e958f283cc0f29c93b2b2f89baf918, bikecrew_undo e848881a1425c71dcc400c434dae8cc0, _bikecrew_rpcs, _pii_min_rpcs.
-- No row that exists is changed. Rollback: supabase/rollbacks/20261227160000_xp25_bike_swap.sql.
-- Idempotent. Check (read only): supabase/checks/xp25-bike-swap.sql
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare m text;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'desk_queue_entries' and column_name = 'come_time') then
    raise exception 'apply 20261227145000 first';
  end if;
  if to_regprocedure('public.bike_report(text,text,text,text,text,text,boolean)') is null then
    select md5(prosrc) into m from pg_proc where oid = to_regprocedure('public.bike_report(text,text,text,text,text,text)');
    if m is distinct from '1e257fbbf5cfda8d560d6814eb9dadd8' then
      raise exception 'bike_report is not the text this file was written from (md5 %)', m;
    end if;
  end if;
end $pre$;

create temp table _xps_before on commit drop as
select p.proname as fn, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg, coalesce(p.proacl::text, '') as acl
  from pg_proc p where p.pronamespace = 'public'::regnamespace
   and p.proname in ('screen_feed', 'bikecrew_board', 'bikecrew_undo', '_bikecrew_rpcs', '_pii_min_rpcs');

-- ── 1. Columns ──────────────────────────────────────────────────────────────────────────────────────────────────────
alter table public.queue_entries add column if not exists bike_problem jsonb;
alter table public.bike_reports add column if not exists bike_type text;
alter table public.bike_reports add column if not exists bike_size text;
alter table public.bike_reports alter column bike_id drop not null;
do $con$
begin
  if (select pg_get_constraintdef(oid) from pg_constraint where conname = 'bike_reports_fault_check' and conrelid = 'public.bike_reports'::regclass)
       not like '%''small''%' then
    alter table public.bike_reports drop constraint bike_reports_fault_check;
    alter table public.bike_reports add constraint bike_reports_fault_check
      check (fault in ('brakes', 'gears', 'tyre', 'chain', 'saddle', 'lights', 'other', 'small', 'big'));
  end if;
  if (select pg_get_constraintdef(oid) from pg_constraint where conname = 'bikecrew_log_kind_check' and conrelid = 'public.bikecrew_log'::regclass)
       not like '%''swap''%' then
    alter table public.bikecrew_log drop constraint bikecrew_log_kind_check;
    alter table public.bikecrew_log add constraint bikecrew_log_kind_check
      check (kind in ('give', 'return', 'status', 'report', 'undo', 'swap'));
  end if;
end $con$;

-- The first-names desk reads its bookings through this view: the same columns, the new one at the end.
do $view$
declare d text; a text := E'\n   FROM queue_entries t\n';
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'desk_queue_entries' and column_name = 'bike_problem') then
    raise notice 'desk_queue_entries has bike_problem already'; return;
  end if;
  d := pg_get_viewdef('public.desk_queue_entries'::regclass);
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'desk_queue_entries: its FROM was not found exactly once'; end if;
  execute 'create or replace view public.desk_queue_entries with (security_barrier = true) as ' || replace(d, a, E',\n    bike_problem' || a);
end $view$;

-- ── 2. The rules, each in one place ─────────────────────────────────────────────────────────────────────────────────
-- An open request: asked for, not ended, the rider still checked in.
create or replace function public._swap_open(p jsonb, p_status text) returns boolean
 language sql immutable set search_path to 'public' as $fn$
  select coalesce(p_status = 'active' and jsonb_typeof(p) = 'object' and p ->> 'at' is not null and p ->> 'swap_done_at' is null, false);
$fn$;

-- The night is still on: until 30 minutes after the session's last time, as the TVs keep a session (screen_feed).
create or replace function public._swap_live(p_session text) returns boolean
 language sql stable security definer set search_path to 'public' as $fn$
  select coalesce((select now() < w.ends_at + interval '30 minutes' from sessions s, lateral _session_window(s) w where s.id = p_session), false);
$fn$;

-- The size a height fits, by the owner's chart (Settings > Business size_chart and kids_max_cm), as the app's bikeFit reads it.
create or replace function public._bike_fit(p_height integer, p_type text) returns text
 language plpgsql stable security definer set search_path to 'public' as $fn$
declare b jsonb; c jsonb; x jsonb; v_kids numeric := 144;
begin
  if coalesce(p_height, 0) <= 0 or coalesce(p_type, 'Any') in ('Any', 'Own', 'None') then return null; end if;
  select items::jsonb into b from staff_options where key = 'biz';
  if jsonb_typeof(b -> 'kids_max_cm') = 'number' and (b ->> 'kids_max_cm')::numeric between 80 and 200 then v_kids := (b ->> 'kids_max_cm')::numeric; end if;
  if p_height <= v_kids then return 'Kids'; end if;
  c := b -> 'size_chart' -> case when p_type in ('Hybrid', 'Mountain') then 'Hybrid' else 'Road' end;
  if c is null or jsonb_typeof(c) <> 'array' or jsonb_array_length(c) = 0 then
    c := case when p_type in ('Hybrid', 'Mountain') then '[[159,"XS"],[170,"S"],[185,"M"],[null,"L"]]'::jsonb
              else '[[159,"XS"],[172,"S"],[179,"M"],[189,"L"],[null,"XL"]]'::jsonb end;
  end if;
  for x in select e from jsonb_array_elements(c) e loop
    if x ->> 0 is null or p_height <= (x ->> 0)::numeric then return x ->> 1; end if;
  end loop;
  return null;
exception when others then return null;
end $fn$;

-- What ends a request without a tap: another bike on the booking (and that taken back opens it again), the check-in undone or the
-- booking cancelled, a move to another session. Never a reason to stop the save.
create or replace function public._bike_problem_follow() returns trigger
 language plpgsql set search_path to 'public' as $fn$
declare bp jsonb := new.bike_problem; v_now text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  begin
    if bp is null or bp is distinct from old.bike_problem then return new; end if;
    if bp ->> 'swap_done_at' is null then
      if new.status not in ('active', 'done') or new.session_id is distinct from old.session_id then
        new.bike_problem := bp || jsonb_build_object('swap_done_at', v_now, 'done', 'off');
      elsif new.status = 'active' and new.assigned_bike_id is distinct from old.assigned_bike_id
            and nullif(btrim(new.assigned_bike_id), '') is not null and new.assigned_bike_id is distinct from bp ->> 'bike' then
        new.bike_problem := bp || jsonb_build_object('swap_done_at', v_now, 'done', 'bike');
      end if;
    elsif bp ->> 'done' = 'bike' and new.status = 'active' and new.assigned_bike_id is distinct from old.assigned_bike_id
          and new.assigned_bike_id is not distinct from bp ->> 'bike' then
      new.bike_problem := bp - 'swap_done_at' - 'done';
    end if;
  exception when others then null;
  end;
  return new;
end $fn$;
drop trigger if exists queue_entries_bike_problem on public.queue_entries;
create trigger queue_entries_bike_problem before update of status, assigned_bike_id, session_id on public.queue_entries
  for each row when (old.bike_problem is not null) execute function public._bike_problem_follow();

-- ── 3. The rider's report ───────────────────────────────────────────────────────────────────────────────────────────
drop function if exists public.bike_report(text, text, text, text, text, text);
CREATE OR REPLACE FUNCTION public.bike_report(p_id text, p_token text, p_booking text, p_fault text, p_note text DEFAULT NULL::text, p_bike text DEFAULT NULL::text, p_swap boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare q queue_entries%rowtype; s sessions%rowtype; v_from timestamptz; v_to timestamptz;
  v_bikes text[] := '{}'; v_bike text; v_note text; v_last timestamptz; v_at timestamptz;
  v_ask boolean; v_type text; v_size text; v_id bigint; v_bp jsonb;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_fault is null or p_fault not in ('brakes', 'gears', 'tyre', 'chain', 'saddle', 'lights', 'other', 'small', 'big') then
    return jsonb_build_object('ok', false, 'error', 'fault');
  end if;
  -- the caller's own booking, checked in; locked, so two sends at once are counted one after the other
  select * into q from queue_entries where id = p_booking and customer_id = p_id for update;
  if not found or q.status not in ('active', 'done') then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  -- the booking's bike, or bikes (assigned_bike_id is one id, or a JSON array of them)
  begin
    if q.assigned_bike_id like '[%' then
      select coalesce(array_agg(x), '{}') into v_bikes from jsonb_array_elements_text(q.assigned_bike_id::jsonb) x;
    elsif nullif(trim(q.assigned_bike_id), '') is not null then
      v_bikes := array[q.assigned_bike_id];
    end if;
  exception when others then v_bikes := '{}';
  end;
  v_bike := coalesce(nullif(trim(p_bike), ''), v_bikes[1]);
  if nullif(trim(p_bike), '') is not null and not (v_bike = any(v_bikes)) then
    return jsonb_build_object('ok', false, 'error', 'none');
  end if;
  select b.id, b.type, b.size into v_bike, v_type, v_size from bikes b where b.id = v_bike;
  /* a booking without a bike number (20261227160000): checked in, on one of our bikes, on a session that hands them out */
  if v_bike is null and (q.status <> 'active' or coalesce(q.type_preference, 'Any') in ('Own', 'None')
       or exists (select 1 from sessions x where x.id = q.session_id and _session_no_bike(x.event_kind, x.ride_kind))) then
    return jsonb_build_object('ok', false, 'error', 'none');
  end if;
  v_type := coalesce(nullif(v_type, ''), nullif(q.type_preference, ''), 'Any');
  v_size := coalesce(nullif(v_size, ''), _bike_fit(q.height, v_type), nullif(q.size, ''));
  -- until 3 hours after the session's last time, 6 on a Saturday Social Ride (20261226180000)
  select * into s from sessions where id = q.session_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  select w.starts_at, w.ends_at into v_from, v_to from _session_window(s) w;
  if v_to < v_from then v_to := v_to + interval '1 day'; end if; -- a session that runs past midnight
  if v_from is null or now() >= greatest(v_from, coalesce(v_to, v_from))
       + (case when s.event_kind = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday' then interval '6 hours' else interval '3 hours' end) then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  -- the limits: one report on a booking every 10 minutes, 5 on a booking, 8 from an account in 24 hours
  /* a swap asked for (p_swap) is held to the ten minutes only while the crew still has it: the same request is answered */
  v_ask := coalesce(p_swap, false) and q.status = 'active' and _swap_live(q.session_id);
  if v_ask and _swap_open(q.bike_problem, q.status) and (q.bike_problem ->> 'at')::timestamptz > now() - interval '10 minutes' then
    return jsonb_build_object('ok', false, 'error', 'limit', 'at', q.bike_problem ->> 'at', 'problem', q.bike_problem);
  end if;
  select max(r.created_at) into v_last from bike_reports r where r.booking_id = q.id;
  if (not v_ask and v_last > now() - interval '10 minutes')
     or (select count(*) from bike_reports r where r.booking_id = q.id) >= 5
     or (select count(*) from bike_reports r where r.customer_id = p_id and r.created_at > now() - interval '24 hours') >= 8 then
    return jsonb_build_object('ok', false, 'error', 'limit', 'at', v_last);
  end if;
  v_note := nullif(left(trim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')), 300), '');
  /* too small or too big is nothing to repair: kept for the count, never on the Workshop's open list */
  insert into bike_reports (bike_id, booking_id, customer_id, session_id, fault, note, bike_type, bike_size, status, resolved_at)
  values (v_bike, q.id, p_id, q.session_id, p_fault, v_note, v_type, v_size,
          case when p_fault in ('small', 'big') then 'resolved' else 'open' end, case when p_fault in ('small', 'big') then now() end)
  returning id, created_at into v_id, v_at;
  if v_ask then
    /* the request the crew reads. Not wrapped: a request that is not kept is an error, never 'sent' */
    v_bp := jsonb_strip_nulls(jsonb_build_object('at', to_char(v_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'fault', p_fault,
              'type', v_type, 'size', v_size, 'bike', v_bike, 'report', v_id));
    update queue_entries set bike_report_at = v_at, bike_problem = v_bp where id = q.id returning bike_problem into v_bp;
    return jsonb_build_object('ok', true, 'at', v_at, 'problem', v_bp);
  end if;
  -- the ticket's chip; the report stands whatever a trigger on the booking says about this stamp
  begin
    update queue_entries set bike_report_at = v_at where id = q.id;
  exception when others then null;
  end;
  return jsonb_build_object('ok', true, 'at', v_at);
end $function$;
revoke all on function public.bike_report(text, text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.bike_report(text, text, text, text, text, text, boolean) to anon, authenticated, service_role;

-- ── 4. Handed ───────────────────────────────────────────────────────────────────────────────────────────────────────
-- Ends (or opens again) a booking's request. The rider has a bike in hand, so the collection list has nothing left to hand over.
create or replace function public._swap_end(p_id text, p_done boolean, p_by text) returns jsonb
 language plpgsql security definer set search_path to 'public' as $fn$
declare q queue_entries%rowtype;
begin
  select * into q from queue_entries where id = p_id for update;
  if not found or q.bike_problem is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if coalesce(p_done, true) then
    if q.bike_problem ->> 'swap_done_at' is null then
      update queue_entries set
             bike_problem = bike_problem || jsonb_build_object('swap_done_at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'done', 'handed'),
             handed_by = case when handed_at is null then left(nullif(btrim(p_by), ''), 80) else handed_by end, handed_at = coalesce(handed_at, now())
       where id = q.id returning * into q;
    end if;
  elsif q.bike_problem ->> 'done' = 'handed' then
    update queue_entries set bike_problem = bike_problem - 'swap_done_at' - 'done' where id = q.id returning * into q;
  end if;
  return jsonb_build_object('ok', true, 'bike_problem', q.bike_problem, 'handed_at', q.handed_at, 'handed_by', q.handed_by, 'updated_at', q.updated_at);
end $fn$;

create or replace function public.staff_swap_handed(p_id text, p_done boolean default true, p_by text default null) returns jsonb
 language plpgsql security definer set search_path to 'public' as $fn$
begin
  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  return _swap_end(p_id, p_done, p_by);
end $fn$;

create or replace function public.bikecrew_swap_done(p_booking text) returns jsonb
 language plpgsql security definer set search_path to 'public' as $fn$
declare q queue_entries%rowtype; v_res jsonb; v_log bigint;
begin
  perform public._bikecrew_gate();
  select * into q from queue_entries where id = p_booking for update;
  if not found then raise exception 'BOOKING_NOT_FOUND: no booking %', p_booking; end if;
  if not public._bikecrew_session_ok(q.session_id) then raise exception 'BIKE_CREW_SESSION' using errcode = '42501'; end if;
  if not public._swap_open(q.bike_problem, q.status) then return jsonb_build_object('ok', true, 'noop', true); end if;
  v_res := public._swap_end(q.id, true, (select left(nullif(btrim(s.display_name), ''), 60) from staff s where s.user_id = auth.uid()));
  v_log := public._bikecrew_note('swap', q.id, null, jsonb_build_object('at', q.bike_problem ->> 'at'),
             'handed another bike to #' || coalesce(q.queue_num::text, q.id));
  return jsonb_build_object('ok', true, 'noop', false, 'log', v_log);
end $fn$;

-- ── 5. The TV ───────────────────────────────────────────────────────────────────────────────────────────────────────
-- The open requests of one area, as rows of screen_feed. The area is the type's own; a Kids or Any bike shows where staff sent the
-- booking, else on both. No fault and no height: this list hangs on a wall.
create or replace function public._screen_swaps(p_sids text[], p_area text) returns jsonb
 language sql stable security definer set search_path to 'public' as $fn$
  select coalesce(jsonb_agg(jsonb_build_object('id', left(q.id, 12) || 's', 'n', q.queue_num, 'name', split_part(trim(coalesce(q.name, '')), ' ', 1),
                    'type', q.bike_problem ->> 'type', 'size', q.bike_problem ->> 'size', 'at', q.bike_problem ->> 'at',
                    'area', a.area, 'sid', q.session_id, 'swap', true)), '[]'::jsonb)
    from queue_entries q
    cross join lateral (select coalesce(_screen_area(null, q.bike_problem ->> 'type'), q.collect_area) as area) a
   where q.session_id = any(p_sids) and _swap_open(q.bike_problem, q.status) and _swap_live(q.session_id)
     and (a.area is null or a.area = p_area);
$fn$;

do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public.screen_feed(text,text)', '_swap_open(', $a$             and q.handed_at is null
$a$, $b$             and q.handed_at is null
             and not _swap_open(q.bike_problem, q.status)   -- asked for another bike: a row of its own (20261227160000)
$b$),
    ('public.screen_feed(text,text)', '_screen_swaps(', $a$v_biz jsonb;
begin$a$, $b$v_biz jsonb; v_sw jsonb;
begin$b$),
    ('public.screen_feed(text,text)', '_screen_swaps(', $a$  v_etag := md5(v_body::text);
$a$, $b$  -- riders who asked for another bike, in their place by the time they asked (20261227160000)
  v_sw := _screen_swaps(v_sids, v_s.area);
  if jsonb_array_length(v_sw) > 0 then
    v_body := jsonb_set(v_body, '{rows}', (select jsonb_agg(e.x order by (e.x ->> 'at')::timestamptz, (e.x ->> 'n')::int)
                                             from jsonb_array_elements((v_body -> 'rows') || v_sw) e(x)));
  end if;
  v_etag := md5(v_body::text);
$b$),
    ('public.bikecrew_board(text)', '''problem''', $a$             'bikes', public._bikecrew_open_bikes(e.id),
$a$, $b$             'bikes', public._bikecrew_open_bikes(e.id),
             -- asked for another bike and still waiting for it (20261227160000)
             'problem', case when public._swap_open(e.bike_problem, e.status) and public._swap_live(e.session_id)
                             then jsonb_build_object('at', e.bike_problem -> 'at', 'fault', e.bike_problem -> 'fault',
                                                     'type', e.bike_problem -> 'type', 'size', e.bike_problem -> 'size') end,
$b$),
    ('public.bikecrew_undo()', 'l.kind = ''swap''', $a$  elsif l.kind = 'report' then
$a$, $b$  elsif l.kind = 'swap' then
    -- Handed taken back: the same request is open again, unless the rider has asked anew or is back
    select * into q from queue_entries where id = l.booking_id for update;
    if not found or q.status <> 'active' or q.bike_problem ->> 'done' is distinct from 'handed' or q.bike_problem ->> 'at' is distinct from l.data ->> 'at' then
      raise exception 'BIKE_CREW_MOVED' using errcode = 'P0001';
    end if;
    perform public._swap_end(q.id, false, null);

  elsif l.kind = 'report' then
$b$),
    ('public._bikecrew_rpcs()', 'bikecrew_swap_done', $a$'bikecrew_undo']$a$, $b$'bikecrew_undo', 'bikecrew_swap_done']$b$),
    ('public._pii_min_rpcs()', 'staff_swap_handed', $a$'staff_collect_set',$a$, $b$'staff_collect_set', 'staff_swap_handed',$b$)
  ) v(fn, mark, a, b) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.b in d) > 0 then raise notice '% has its change already', p.fn; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception '%: the text to change was found % times, not once: %', p.fn, n, left(btrim(p.a), 60); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

-- ── 6. Who may call what ────────────────────────────────────────────────────────────────────────────────────────────
revoke all on function public._swap_live(text) from public, anon, authenticated;
revoke all on function public._bike_fit(integer, text) from public, anon, authenticated;
revoke all on function public._swap_end(text, boolean, text) from public, anon, authenticated;
revoke all on function public._screen_swaps(text[], text) from public, anon, authenticated;
revoke all on function public._swap_open(jsonb, text) from public, anon, authenticated;
revoke all on function public._bike_problem_follow() from public, anon, authenticated;
revoke all on function public.staff_swap_handed(text, boolean, text) from public, anon, authenticated;
revoke all on function public.bikecrew_swap_done(text) from public, anon, authenticated;
grant execute on function public.staff_swap_handed(text, boolean, text) to authenticated, service_role;
grant execute on function public.bikecrew_swap_done(text) to authenticated, service_role;

insert into supabase_migrations.schema_migrations(version, name) values ('20261227160000', 'xp25_bike_swap') on conflict do nothing;

do $chk$
declare r record;
begin
  for r in select b.fn from _xps_before b left join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = b.fn
            where p.oid is null or p.proowner <> b.proowner or p.prosecdef <> b.prosecdef or p.provolatile <> b.provolatile
               or coalesce(p.proconfig, '{}')::text <> b.cfg or coalesce(p.proacl::text, '') <> b.acl loop
    raise exception '% lost its attributes or its rights', r.fn;
  end loop;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'bike_report') <> 1
     or not has_function_privilege('anon', 'public.bike_report(text,text,text,text,text,text,boolean)', 'execute')
     or not (select prosecdef and proconfig is not null from pg_proc where oid = 'public.bike_report(text,text,text,text,text,text,boolean)'::regprocedure) then
    raise exception 'bike_report is not as it should be';
  end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
              and p.proname in ('_swap_live', '_bike_fit', '_swap_end', '_screen_swaps', '_swap_open', '_bike_problem_follow', 'staff_swap_handed', 'bikecrew_swap_done')
              and has_function_privilege('anon', p.oid, 'execute'))
     or has_function_privilege('authenticated', 'public._swap_end(text,boolean,text)', 'execute') then
    raise exception 'a function is open to who should not call it';
  end if;
  if not exists (select 1 from pg_class where oid = 'public.desk_queue_entries'::regclass and 'security_barrier=true' = any(reloptions))
     or has_table_privilege('anon', 'public.desk_queue_entries', 'select') then
    raise exception 'desk_queue_entries lost its barrier or its rights';
  end if;
end $chk$;

commit;
notify pgrst, 'reload schema';

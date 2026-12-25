-- Takes 20261227160000_xp25_bike_swap.sql back. The columns stay (they hold what riders sent); the wider fault list stays too.
-- The app that goes with it must be off the site first: it sends p_swap.
begin;
set local lock_timeout = '5s';
set local check_function_bodies = off; -- the pieces of one function go one by one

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
    if position(p.b in d) = 0 then raise notice '% is without its change already', p.fn; continue; end if;
    n := (length(d) - length(replace(d, p.b, ''))) / length(p.b);
    if n <> 1 then raise exception '%: the change was found % times, not once', p.fn, n; end if;
    execute replace(d, p.b, p.a);
  end loop;
end $patch$;

drop trigger if exists queue_entries_bike_problem on public.queue_entries;
drop function if exists public.bike_report(text, text, text, text, text, text, boolean);
CREATE OR REPLACE FUNCTION public.bike_report(p_id text, p_token text, p_booking text, p_fault text, p_note text DEFAULT NULL::text, p_bike text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare q queue_entries%rowtype; s sessions%rowtype; v_from timestamptz; v_to timestamptz;
  v_bikes text[] := '{}'; v_bike text; v_note text; v_last timestamptz; v_at timestamptz;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_fault is null or p_fault not in ('brakes', 'gears', 'tyre', 'chain', 'saddle', 'lights', 'other') then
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
  if v_bike is null or not (v_bike = any(v_bikes)) or not exists (select 1 from bikes b where b.id = v_bike) then
    return jsonb_build_object('ok', false, 'error', 'none');
  end if;
  -- until 3 hours after the session's last time
  select * into s from sessions where id = q.session_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  select w.starts_at, w.ends_at into v_from, v_to from _session_window(s) w;
  if v_to < v_from then v_to := v_to + interval '1 day'; end if; -- a session that runs past midnight
  if v_from is null or now() >= greatest(v_from, coalesce(v_to, v_from)) + interval '3 hours' then
    return jsonb_build_object('ok', false, 'error', 'closed');
  end if;
  -- the limits: one report on a booking every 10 minutes, 5 on a booking, 8 from an account in 24 hours
  select max(r.created_at) into v_last from bike_reports r where r.booking_id = q.id;
  if v_last > now() - interval '10 minutes'
     or (select count(*) from bike_reports r where r.booking_id = q.id) >= 5
     or (select count(*) from bike_reports r where r.customer_id = p_id and r.created_at > now() - interval '24 hours') >= 8 then
    return jsonb_build_object('ok', false, 'error', 'limit', 'at', v_last);
  end if;
  v_note := nullif(left(trim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g')), 300), '');
  insert into bike_reports (bike_id, booking_id, customer_id, session_id, fault, note)
  values (v_bike, q.id, p_id, q.session_id, p_fault, v_note)
  returning created_at into v_at;
  -- the ticket's chip; the report stands whatever a trigger on the booking says about this stamp
  begin
    update queue_entries set bike_report_at = v_at where id = q.id;
  exception when others then null;
  end;
  return jsonb_build_object('ok', true, 'at', v_at);
end $function$;
revoke all on function public.bike_report(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.bike_report(text, text, text, text, text, text) to anon, authenticated, service_role;
drop function if exists public.staff_swap_handed(text, boolean, text);
drop function if exists public.bikecrew_swap_done(text);
drop function if exists public._screen_swaps(text[], text);
drop function if exists public._swap_end(text, boolean, text);
drop function if exists public._bike_problem_follow();
drop function if exists public._bike_fit(integer, text);
drop function if exists public._swap_live(text);
drop function if exists public._swap_open(jsonb, text);

delete from supabase_migrations.schema_migrations where version = '20261227160000';
commit;
notify pgrst, 'reload schema';

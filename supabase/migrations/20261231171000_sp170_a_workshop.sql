-- ============================================================================
-- Workshop, bike crew and locker keys, the round of 2026-12-30 (options 77, 79 and 80)
--
--   1. bike_reports.claimed_by / claimed_at: who is on a reported bike and since when. Staff who may change the Workshop
--      write the name; the database writes the time. Opening a resolved report again clears both. Nothing here touches the
--      bike: it is not held, and its status stays as it is.
--   2. bikecrew_sync(p_op_id, p_fn, p_args, p_was, p_at): one bike crew action (give, return, report, status, swap_done,
--      incident), sent at once or later from the phone's waiting list. The op id makes a second send answer from its receipt
--      (rpc_receipts, as staff_checkin), p_at is the time it was tapped (clamped by _desk_at), and p_was is what the phone
--      showed: a rider or a bike another phone has changed since is refused in words (BIKE_CREW_CHANGED, BIKE_CREW_BACK,
--      BIKE_CREW_NOW) and a person decides. The work itself stays in the bikecrew_* functions.
--   3. staff_locker_key(p_op_id, p_act, p_rental, p_code, p_was, p_was_code, p_at): a locker key given or handed back from
--      the desk's waiting list, with the same three guards (LOCKER_CHANGED). The work stays in staff_locker_assign and
--      staff_locker_return, so a locker taken meanwhile is refused as ever.
--   4. _bikecrew_rpcs and _pii_min_rpcs name the two functions; bikecrew_return passes on the time of the tap.
--
-- Everything is additive: the site before this change works on it, and the site after it works before it.
-- Undo: take 'bikecrew_sync' out of _bikecrew_rpcs and 'staff_locker_key' out of _pii_min_rpcs, drop the two functions and put
-- back the old _bike_report_stamp; the two columns and the time in bikecrew_return can stay.
-- ============================================================================
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main
begin;
set local lock_timeout = '5s';

-- 1. Who is on it
alter table public.bike_reports add column if not exists claimed_by text;
alter table public.bike_reports add column if not exists claimed_at timestamptz;
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'bike_reports_claimed_by_check') then
    alter table public.bike_reports add constraint bike_reports_claimed_by_check check (claimed_by is null or char_length(claimed_by) <= 120);
  end if;
end $c$;
grant select (claimed_by, claimed_at) on public.bike_reports to authenticated;
grant update (claimed_by) on public.bike_reports to authenticated;

-- 2. The bike crew's waiting list
create or replace function public.bikecrew_sync(p_op_id uuid, p_fn text, p_args jsonb, p_was jsonb default null, p_at text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $function$
declare v_uid uuid := auth.uid(); v_claimed int; v_prior jsonb; v_res jsonb; q queue_entries%rowtype; b bikes%rowtype;
        v_open text[]; v_was text[]; v_bike text := p_args ->> 'p_bike'; v_cond text;
begin
  perform public._bikecrew_gate();
  if p_op_id is null or jsonb_typeof(p_args) is distinct from 'object' then raise exception 'BAD_OP' using errcode = '22023'; end if;
  insert into rpc_receipts (user_id, op_id, fn) values (v_uid, p_op_id, 'bikecrew_sync')
    on conflict do nothing returning 1 into v_claimed;
  if v_claimed is null then
    select result into v_prior from rpc_receipts where user_id = v_uid and op_id = p_op_id;
    return coalesce(v_prior, jsonb_build_object('ok', true, 'noop', true)) || jsonb_build_object('replayed', true);
  end if;

  if p_fn in ('give', 'return', 'swap_done') then
    select * into q from queue_entries where id = p_args ->> 'p_booking' for update;
    if not found then raise exception 'BOOKING_NOT_FOUND: no booking %', p_args ->> 'p_booking'; end if;
    if not public._bikecrew_session_ok(q.session_id) then raise exception 'BIKE_CREW_SESSION' using errcode = '42501'; end if;
    v_open := public._bikecrew_open_bikes(q.id);
    if jsonb_typeof(p_was) = 'array' then v_was := array(select jsonb_array_elements_text(p_was)); end if;
    if q.status = 'done' then
      select a.return_condition into v_cond from bike_assignments a
       where a.booking_id = q.id and a.return_condition in ('ok', 'needs_check', 'damaged') order by a.returned_at desc limit 1;
    end if;
  end if;

  if p_fn = 'give' then
    if q.status = 'done' then raise exception 'BIKE_CREW_BACK: %', coalesce(v_cond, 'ok'); end if;
    if q.status = 'active' and v_open = array[v_bike] then
      v_res := jsonb_build_object('ok', true, 'noop', true);
    else
      if v_was is not null and not (v_open @> v_was and v_was @> v_open) then
        raise exception 'BIKE_CREW_CHANGED: %', coalesce((select string_agg(public._bikecrew_bike_label(x), ', ') from unnest(v_open) x), '-');
      end if;
      v_res := public.bikecrew_give(q.id, v_bike);
      if v_res ->> 'assignment_id' is not null then
        update bike_assignments a
           set assigned_at = public._desk_at(p_at, q.session_date,
                 (select max(x)::text from (values (q.checked_in_at::timestamptz),
                    ((select max(o.returned_at) from bike_assignments o where o.bike_id = v_bike or o.booking_id = q.id))) v(x)))::timestamptz
         where a.id = (v_res ->> 'assignment_id')::uuid;
      end if;
    end if;

  elsif p_fn = 'return' then
    if q.status = 'done' and cardinality(v_open) = 0 then
      -- back already, by another phone or the desk: the same word is no news, a worse one is for a person
      if p_args ->> 'p_condition' = 'ok' or p_args ->> 'p_condition' = v_cond then
        v_res := jsonb_build_object('ok', true, 'noop', true);
      else
        raise exception 'BIKE_CREW_BACK: %', coalesce(v_cond, 'ok');
      end if;
    else
      if v_was is not null and not (v_open @> v_was and v_was @> v_open) then
        raise exception 'BIKE_CREW_CHANGED: %', coalesce((select string_agg(public._bikecrew_bike_label(x), ', ') from unnest(v_open) x), '-');
      end if;
      perform set_config('mm.bikecrew_at', coalesce(p_at, ''), true);
      v_res := public.bikecrew_return(q.id, p_args ->> 'p_condition', p_args ->> 'p_note', p_args ->> 'p_photo');
      perform set_config('mm.bikecrew_at', '', true);
    end if;

  elsif p_fn = 'swap_done' then
    -- the request it answered, not one the rider has sent since
    if jsonb_typeof(p_was) = 'string' and q.bike_problem ->> 'at' is distinct from p_was #>> '{}' then
      v_res := jsonb_build_object('ok', true, 'noop', true);
    else
      v_res := public.bikecrew_swap_done(q.id);
    end if;

  elsif p_fn = 'status' then
    select * into b from bikes where id = v_bike for update;
    if not found then raise exception 'BIKE_NOT_FOUND: no bike %', v_bike; end if;
    if b.status = p_args ->> 'p_to' then
      v_res := jsonb_build_object('ok', true, 'noop', true);
    elsif jsonb_typeof(p_was) = 'string' and b.status is distinct from p_was #>> '{}' then
      raise exception 'BIKE_CREW_NOW: %', b.status;
    else
      v_res := public.bikecrew_status(v_bike, p_args ->> 'p_to');
    end if;

  elsif p_fn = 'report' then
    v_res := public.bikecrew_report(v_bike, p_args ->> 'p_fault', p_args ->> 'p_note', p_args ->> 'p_photo');
    update bike_reports set created_at = public._desk_at(p_at)::timestamptz where id = (v_res ->> 'report')::bigint;

  elsif p_fn = 'incident' then
    v_res := public.bikecrew_incident(p_args ->> 'p_session', p_args ->> 'p_kind', p_args ->> 'p_severity', p_args ->> 'p_who', p_args ->> 'p_note');

  else
    raise exception 'BAD_OP' using errcode = '22023';
  end if;

  update rpc_receipts set result = v_res where user_id = v_uid and op_id = p_op_id;
  return v_res;
end $function$;
revoke all on function public.bikecrew_sync(uuid, text, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.bikecrew_sync(uuid, text, jsonb, jsonb, text) to authenticated, service_role;

-- Whether every returned bike needs a check (Settings): the crew's screen shows a bike it took back without signal as it will read.
create or replace function public.bikecrew_conf()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $function$
begin
  perform public._bikecrew_gate();
  return jsonb_build_object('ok', true, 'check_all', public._return_check_all());
end $function$;
revoke all on function public.bikecrew_conf() from public, anon, authenticated;
grant execute on function public.bikecrew_conf() to authenticated, service_role;

-- 3. A locker key from the desk's waiting list
create or replace function public.staff_locker_key(p_op_id uuid, p_act text, p_rental uuid, p_code text default null,
                                                   p_was text default null, p_was_code text default null, p_at text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $function$
declare v_uid uuid := auth.uid(); v_claimed int; v_prior jsonb; v_res jsonb; r locker_rentals%rowtype; v_now text;
begin
  if not public.is_staff() or not public._staff_mod('lockers', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_op_id is null or p_act is null or p_act not in ('give', 'back') then raise exception 'BAD_OP' using errcode = '22023'; end if;
  insert into rpc_receipts (user_id, op_id, fn) values (v_uid, p_op_id, 'staff_locker_key')
    on conflict do nothing returning 1 into v_claimed;
  if v_claimed is null then
    select result into v_prior from rpc_receipts where user_id = v_uid and op_id = p_op_id;
    return coalesce(v_prior, jsonb_build_object('ok', true, 'noop', true)) || jsonb_build_object('replayed', true);
  end if;
  select * into r from locker_rentals where id = p_rental;
  if not found then raise exception 'NOT_FOUND: no such rental' using errcode = 'P0002'; end if;
  perform public._lk_lock(r.day);
  select * into r from locker_rentals where id = p_rental for update;
  v_now := coalesce((select l.code from lockers l where l.id = r.locker_id), '');

  if (p_act = 'give' and r.status = 'in_use' and v_now = public._lk_code(p_code)) or (p_act = 'back' and r.status = 'returned') then
    v_res := jsonb_build_object('ok', true, 'noop', true, 'code', v_now); -- done already, here or on another phone
  elsif p_was is not null and (r.status is distinct from p_was or v_now is distinct from coalesce(p_was_code, '')) then
    raise exception 'LOCKER_CHANGED: %|%', v_now, r.status using errcode = 'P0001';
  elsif p_act = 'give' then
    v_res := public.staff_locker_assign(p_rental, p_code);
    update locker_rentals set assigned_at = public._desk_at(p_at, r.day::text, r.created_at::text)::timestamptz where id = p_rental;
  else
    v_res := public.staff_locker_return(p_rental) || jsonb_build_object('code', v_now);
    update locker_rentals set returned_at = public._desk_at(p_at, r.day::text, r.assigned_at::text)::timestamptz where id = p_rental;
  end if;
  update rpc_receipts set result = v_res where user_id = v_uid and op_id = p_op_id;
  return v_res;
end $function$;
revoke all on function public.staff_locker_key(uuid, text, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.staff_locker_key(uuid, text, uuid, text, text, text, text) to authenticated, service_role;

-- 4. The live functions, patched where they stand: each text is found exactly once, or the step is skipped when it is done.
do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public._bikecrew_rpcs()', $o$'bikecrew_swap_done'$o$, $n$'bikecrew_swap_done', 'bikecrew_sync', 'bikecrew_conf'$n$, $m$'bikecrew_sync'$m$),
    ('public._pii_min_rpcs()', $o$'staff_locker_return'$o$, $n$'staff_locker_return', 'staff_locker_key'$n$, $m$'staff_locker_key'$m$),
    ('public.bikecrew_return(text,text,text,text)', $o$public.staff_return(q.id, p_condition, v_note, null, null)$o$,
     $n$public.staff_return(q.id, p_condition, v_note, null, nullif(current_setting('mm.bikecrew_at', true), ''))$n$, 'mm.bikecrew_at'),
    ('public._bike_report_stamp()', E'\n  return new;\n', E'\n' ||
     $n$  if new.status = 'open' and old.status = 'resolved' then new.claimed_by := null; end if;
  new.claimed_by := nullif(btrim(new.claimed_by), '');
  if new.claimed_by is null then new.claimed_at := null;
  elsif new.claimed_by is distinct from old.claimed_by then new.claimed_at := now(); end if;
  return new;
$n$, 'claimed_by')
  ) v(fn, old, new, mark) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.mark in d) > 0 then raise notice '% has it already', p.fn; continue; end if;
    n := (length(d) - length(replace(d, p.old, ''))) / length(p.old);
    if n <> 1 then raise exception '%: the text to change stands % times', p.fn, n; end if;
    execute replace(d, p.old, p.new);
  end loop;
end $patch$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231171000', 'sp170_a_workshop') on conflict do nothing;
commit;
notify pgrst, 'reload schema';

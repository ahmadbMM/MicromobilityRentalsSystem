-- ============================================================================
-- Undo check-in as one server step (scanning and check-in round, 2026-12-22, item F08).
--
-- staff_undo_checkin(p_booking_id, p_op_id, p_bike, p_to) takes a rider who is on a bike back to where the check-in found
-- them, in one transaction, from any device (the topbar Undo, the row's Undo check-in, a party's, History > Log, Express):
--   * the status: waiting, or the waitlist with the W number the row kept (another waitlisted rider holding it: the next,
--     _wl_num_assign's rule); which one is read from the check-in's own audit_log line (status waiting|waitlist -> active),
--     p_to only when no such line is found;
--   * the bikes: every open assignment closed as 'undo', the bikes back to available (only while still in use); a bike the
--     rider had held before the check-in is held for them again while it is free;
--   * checked_in_at / checked_in_by cleared;
--   * the payment the check-in recorded (paid, price, pay_method, card_amount), read from the same audit_log line and the
--     lines the same staffer wrote within three minutes of it (On the house given after the check-in): put back as it was
--     before, unless anyone changed the payment after that (a payment taken later stands; pay_kept 'changed_since'). A
--     payment the database refuses to put back (paid online) stays too (pay_kept 'refused'); the rest of the undo goes on;
--   * the bike type and the Saturday group the check-in set, while the row still has them;
--   * a deposit taken with the check-in (held, taken from two minutes before it on) is marked handed back, kept 0.
-- Before: the three non-atomic writes of the app (_undoCheckinWrite) left the payment as the check-in made it (from another
-- device, or after a reload, an Undo left a rider "Paid (card)" with nothing collected) and never touched the deposit.
--
-- p_op_id: the desk's op id; a replay of a call that landed is answered from rpc_receipts (as staff_checkin).
-- p_bike: the bike link the device saw ('' = none); a row that has another one now answers {ok, noop, lost} and is left.
-- Answer: {ok, noop:false, to, wn, bikes, checked_in_at, by, reserved, pay (restored columns, new values) | null,
--          pay_was (their values before this undo) | null, pay_kept, deposit {id, amount, method} | null};
--         {ok, noop:true, status} when the rider is not on a bike any more.
-- Gate: staff with the Bookings edit right (_staff_mod('queue', true)), the right the app's direct writes needed; a
-- volunteer, a view-only Owner, a Door account are refused.
--
-- The app keeps working on a database without it (_rpcAbsent: the three writes as before).
-- Rollback: drop function public.staff_undo_checkin(text, uuid, text, text);
-- Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

create or replace function public.staff_undo_checkin(p_booking_id text, p_op_id uuid default null,
                                                     p_bike text default null, p_to text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_uid uuid := auth.uid(); v_claimed int; v_prior jsonb; v_res jsonb;
        q public.queue_entries%rowtype; a record; v_to text; v_wn int; v_held text[]; v_pre_bike text; v_rsv text;
        v_by text := (select left(nullif(btrim(s.display_name), ''), 60) from public.staff s where s.user_id = auth.uid());
        v_pre jsonb := '{}'::jsonb; v_was jsonb := '{}'::jsonb; v_pay jsonb := null; v_kept text := null;
        v_cur jsonb; c text; l record; v_dep record; v_house boolean;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_op_id is not null and v_uid is not null then
    insert into rpc_receipts (user_id, op_id, fn) values (v_uid, p_op_id, 'staff_undo_checkin')
      on conflict do nothing returning 1 into v_claimed;
    if v_claimed is null then
      select result into v_prior from rpc_receipts where user_id = v_uid and op_id = p_op_id;
      return coalesce(v_prior, jsonb_build_object('ok', true, 'noop', true)) || jsonb_build_object('replayed', true);
    end if;
  end if;

  select * into q from public.queue_entries where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND: no booking %', p_booking_id; end if;
  if q.status is distinct from 'active' then
    v_res := jsonb_build_object('ok', true, 'noop', true, 'status', q.status);
  elsif p_bike is not null and q.assigned_bike_id is distinct from nullif(p_bike, '') then
    v_res := jsonb_build_object('ok', true, 'noop', true, 'lost', true, 'status', q.status);   -- moved on another desk
  end if;
  if v_res is not null then
    if v_claimed is not null then update rpc_receipts set result = v_res where user_id = v_uid and op_id = p_op_id; end if;
    return v_res;
  end if;

  -- The check-in's own line: the latest move of this row from waiting / the waitlist onto a bike (a re-open, done ->
  -- active, is not a check-in).
  select x.id, x.at, x.actor, x.changed into a from public.audit_log x
   where x.tbl = 'queue_entries' and x.row_id = q.id
     and x.changed -> 'status' ->> 'new' = 'active' and x.changed -> 'status' ->> 'old' in ('waiting', 'waitlist')
   order by x.id desc limit 1;
  v_to := coalesce(a.changed -> 'status' ->> 'old', case when p_to = 'waitlist' then 'waitlist' else 'waiting' end);

  -- The payment as it was before the check-in. Every change of it since the check-in line is the check-in's own (the same
  -- staffer within three minutes: the drawer's On the house, the bike's fare), or the payment stands as it is now.
  if a.id is not null then
    if exists (select 1 from public.audit_log y
                where y.tbl = 'queue_entries' and y.row_id = q.id and y.id > a.id
                  and y.changed ?| array['paid', 'price', 'pay_method', 'card_amount']
                  and not (y.actor is not distinct from a.actor and y.at <= a.at + interval '3 minutes')) then
      v_kept := 'changed_since';
    else
      v_cur := jsonb_build_object('paid', q.paid, 'price', q.price, 'pay_method', q.pay_method, 'card_amount', q.card_amount);
      foreach c in array array['paid', 'price', 'pay_method', 'card_amount'] loop
        if a.changed ? c then
          v_pre := v_pre || jsonb_build_object(c, a.changed -> c -> 'old');
        else
          -- untouched by the check-in itself: the first change of it after (within the window), if any
          select y.changed -> c -> 'old' as o into l from public.audit_log y
           where y.tbl = 'queue_entries' and y.row_id = q.id and y.id > a.id and y.changed ? c
           order by y.id limit 1;
          if found then v_pre := v_pre || jsonb_build_object(c, l.o); end if;
        end if;
      end loop;
      -- only what differs from now is written
      for c in select k from jsonb_object_keys(v_pre) k loop
        if (v_pre -> c) is not distinct from (v_cur -> c)
           or (c in ('price', 'card_amount') and (v_pre ->> c)::numeric is not distinct from (v_cur ->> c)::numeric) then
          v_pre := v_pre - c;
        else
          v_was := v_was || jsonb_build_object(c, v_cur -> c);
        end if;
      end loop;
      if v_pre = '{}'::jsonb then v_was := '{}'::jsonb; end if;
    end if;
  end if;

  -- The bikes: every open assignment closed as an undo, each bike back on the rack while still in use.
  v_held := array(select distinct b from unnest(coalesce(public._bike_ids(q.assigned_bike_id), '{}'::text[])
                                                || array(select ba.bike_id from public.bike_assignments ba
                                                          where ba.booking_id = q.id and ba.returned_at is null)) b
                   where b is not null);
  update public.bike_assignments set returned_at = now(), returned_by = auth.uid(), return_condition = 'undo'
   where booking_id = q.id and returned_at is null;
  if array_length(v_held, 1) is not null then
    update public.bikes set status = 'available' where id = any(v_held) and status = 'in-use';
  end if;
  -- A bike held for the rider before the check-in (claimed by it) is held again while every one of it is free.
  v_pre_bike := case when a.id is not null and a.changed ? 'assigned_bike_id' then a.changed -> 'assigned_bike_id' ->> 'old'
                     when a.id is not null then q.assigned_bike_id end;
  if v_pre_bike is not null and not exists (
       select 1 from unnest(coalesce(public._bike_ids(v_pre_bike), '{}'::text[])) b
        where not exists (select 1 from public.bikes k where k.id = b and k.status = 'available')
           or exists (select 1 from public.bike_assignments ba where ba.bike_id = b and ba.returned_at is null)) then
    v_rsv := v_pre_bike;
  end if;

  v_wn := case when v_to = 'waitlist' and q.waitlist_num is not null and not exists (
                 select 1 from public.queue_entries o where o.session_id = q.session_id and o.id <> q.id
                    and o.status = 'waitlist' and o.waitlist_num = q.waitlist_num) then q.waitlist_num end;
  -- a row on the house now stays on it through this write (the type put back would ask _house_guard for a manager)
  if coalesce(q.paid, false) and coalesce(q.price, 0) = 0 then perform set_config('mm.house_ok', '1', true); end if;
  update public.queue_entries
     set status = v_to,
         assigned_bike_id = v_rsv,
         checked_in_at = null,
         checked_in_by = null,
         waitlist_num = case when v_to = 'waitlist' then v_wn else waitlist_num end,
         type_preference = case when a.id is not null and a.changed ? 'type_preference'
                                     and type_preference is not distinct from (a.changed -> 'type_preference' ->> 'new')
                                then a.changed -> 'type_preference' ->> 'old' else type_preference end,
         ride_group = case when a.id is not null and a.changed ? 'ride_group'
                                and ride_group is not distinct from (a.changed -> 'ride_group' ->> 'new')
                           then a.changed -> 'ride_group' ->> 'old' else ride_group end
   where id = q.id;
  perform set_config('mm.house_ok', '', true);

  -- The payment, apart: one the database refuses to put back (paid online) leaves the rest of the undo done.
  if v_pre <> '{}'::jsonb then
    begin
      v_house := coalesce((coalesce(v_pre -> 'paid', to_jsonb(q.paid)) #>> '{}')::boolean, false)
                 and coalesce((coalesce(v_pre -> 'price', to_jsonb(q.price)) #>> '{}')::numeric, 0) = 0;
      if v_house then perform set_config('mm.house_ok', '1', true); end if;   -- the house it already had before the check-in
      update public.queue_entries
         set paid = case when v_pre ? 'paid' then coalesce((v_pre ->> 'paid')::boolean, false) else paid end,
             price = case when v_pre ? 'price' then (v_pre ->> 'price')::numeric else price end,
             pay_method = case when v_pre ? 'pay_method' then v_pre ->> 'pay_method' else pay_method end,
             card_amount = case when v_pre ? 'card_amount' then (v_pre ->> 'card_amount')::numeric else card_amount end
       where id = q.id;
      if v_house then perform set_config('mm.house_ok', '', true); end if;
      v_pay := v_pre;
    exception when others then
      perform set_config('mm.house_ok', '', true);
      v_kept := 'refused'; v_was := '{}'::jsonb;
    end;
  end if;

  -- The deposit taken with this check-in, held: handed back, nothing kept.
  update public.deposits d
     set returned_at = now(), returned_by_name = v_by, kept_amount = 0, kept_reason = ''
   where d.booking_id = q.id and d.returned_at is null
     and d.taken_at >= coalesce(a.at, nullif(q.checked_in_at, '')::timestamptz, now()) - interval '2 minutes'
  returning d.id, d.amount, d.method into v_dep;

  v_res := jsonb_build_object('ok', true, 'noop', false, 'to', v_to,
             'wn', (select waitlist_num from public.queue_entries where id = q.id),
             'bikes', to_jsonb(v_held), 'checked_in_at', q.checked_in_at, 'by', q.checked_in_by, 'reserved', v_rsv,
             'pay', v_pay, 'pay_was', case when v_pay is null then null else v_was end, 'pay_kept', v_kept,
             'deposit', case when v_dep.id is null then null
                             else jsonb_build_object('id', v_dep.id, 'amount', v_dep.amount, 'method', v_dep.method) end);
  if v_claimed is not null then update rpc_receipts set result = v_res where user_id = v_uid and op_id = p_op_id; end if;
  return v_res;
end $function$;
revoke all on function public.staff_undo_checkin(text, uuid, text, text) from public, anon;
grant execute on function public.staff_undo_checkin(text, uuid, text, text) to authenticated, service_role;

do $chk$
begin
  if not exists (select 1 from pg_proc p where p.oid = 'public.staff_undo_checkin(text,uuid,text,text)'::regprocedure and p.prosecdef
                   and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
    raise exception 'staff_undo_checkin lost SECURITY DEFINER or its search_path';
  end if;
  if has_function_privilege('anon', 'public.staff_undo_checkin(text,uuid,text,text)', 'execute') then
    raise exception 'anon may run staff_undo_checkin';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222230000', 'sc_undo_checkin')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select to_regprocedure('public.staff_undo_checkin(text,uuid,text,text)') is not null fn,
--        (select prosecdef from pg_proc where oid = 'public.staff_undo_checkin(text,uuid,text,text)'::regprocedure) definer,
--        has_function_privilege('anon', 'public.staff_undo_checkin(text,uuid,text,text)', 'execute') anon_can;

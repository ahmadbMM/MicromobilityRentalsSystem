-- ============================================================================
-- The workshop's bank transfer on its ticket (the owner's pick 48 of the customer-experience round, 2026-12-30).
--
-- A Tee Painting Workshop place (ride_kind 'paint') is paid by bank transfer, and its ticket said only "Pending". The
-- ticket now carries what a race's ticket has: the account, and a picture of the transfer receipt that staff confirm.
-- The receipt machinery is the Arena race's and the KAUST transport's (customer_vl_ticket, vl_receipts,
-- staff_vl_receipt, staff_vl_receipt_put); this file lets the three functions take a 'paint' place. Nothing else
-- changes: no new table, column or function, no change to what an answer means, and every other kind behaves as before.
--   - customer_vl_ticket: a rider's own paint place may answer 'buy' and send the picture; 'have' (I already have a
--     ticket) is refused for it, as for the Arena race, the transport and the AlUla trip.
--   - staff_vl_receipt, staff_vl_receipt_put: staff who may change Bookings confirm, send back or upload its receipt.
-- The app asks customer_vl_ticket(..., 'buy', null) on the rider's first tap: a database without this file answers
-- false there, and the page keeps the ticket as it was.
--
-- Each function is patched in place from its live text (the kind list is found exactly once, or the file stops), so
-- SECURITY DEFINER, the search_path and the grants stay as they are. Runs twice without harm.
--
-- Undo: in each of the three functions take ", 'paint'" out of the kind list again (and out of the 'have' line of
--       customer_vl_ticket). Receipts already sent stay in vl_receipts.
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

do $mig$
declare v text;
begin
  select pg_get_functiondef('public.customer_vl_ticket(text,text,text,text,text)'::regprocedure) into v;
  v := pg_temp._once(v,
    $a$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus', 'alula')$a$,
    $b$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus', 'alula', 'paint')$b$);
  v := pg_temp._once(v,
    $a$if v_kind in ('arena', 'ktbus', 'alula') and v_a = 'have' then return false; end if;$a$,
    $b$if v_kind in ('arena', 'ktbus', 'alula', 'paint') and v_a = 'have' then return false; end if;$b$);
  execute v;

  select pg_get_functiondef('public.staff_vl_receipt(text,boolean)'::regprocedure) into v;
  v := pg_temp._once(v,
    $a$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus', 'alula')$a$,
    $b$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus', 'alula', 'paint')$b$);
  execute v;

  select pg_get_functiondef('public.staff_vl_receipt_put(text,text)'::regprocedure) into v;
  v := pg_temp._once(v,
    $a$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus', 'alula')$a$,
    $b$coalesce(s.ride_kind, '') in ('vlap', 'arena', 'ktbus', 'alula', 'paint')$b$);
  execute v;
end $mig$;

-- What must hold before the file is kept.
do $chk$
declare n text;
begin
  foreach n in array array['customer_vl_ticket(text,text,text,text,text)', 'staff_vl_receipt(text,boolean)', 'staff_vl_receipt_put(text,text)'] loop
    if position($s$'alula', 'paint')$s$ in pg_get_functiondef(('public.' || n)::regprocedure)) = 0 then
      raise exception 'a receipt function does not take the workshop: %', n;
    end if;
    if not (select p.prosecdef and p.proconfig is not null from pg_proc p where p.oid = ('public.' || n)::regprocedure) then
      raise exception 'a definer function lost SECURITY DEFINER or its search_path: %', n;
    end if;
  end loop;
  if not has_function_privilege('anon', 'public.customer_vl_ticket(text,text,text,text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.customer_vl_ticket(text,text,text,text,text)', 'execute') then
    raise exception 'customer_vl_ticket lost a client grant';
  end if;
  if has_function_privilege('anon', 'public.staff_vl_receipt(text,boolean)', 'execute')
     or has_function_privilege('anon', 'public.staff_vl_receipt_put(text,text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_vl_receipt(text,boolean)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_vl_receipt_put(text,text)', 'execute') then
    raise exception 'a staff receipt function has the wrong grants';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231140000', 'cx30_ticket')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- Check (expect three times true):
select position($s$'alula', 'paint')$s$ in pg_get_functiondef('public.customer_vl_ticket(text,text,text,text,text)'::regprocedure)) > 0 as rider_takes_workshop,
       position($s$'alula', 'paint')$s$ in pg_get_functiondef('public.staff_vl_receipt(text,boolean)'::regprocedure)) > 0 as staff_confirm_takes_workshop,
       position($s$'alula', 'paint')$s$ in pg_get_functiondef('public.staff_vl_receipt_put(text,text)'::regprocedure)) > 0 as staff_upload_takes_workshop;

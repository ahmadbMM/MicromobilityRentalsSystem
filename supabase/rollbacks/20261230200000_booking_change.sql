-- ============================================================================
-- Rollback of 20261230200000_booking_change.sql
-- Takes the three pieces back out of customer_booking_update and drops customer_booking_change. The pages work without
-- it: a change is then saved row by row as before (a full date and a full bike type are refused again, and nothing asks
-- first). Bookings already on a waitlist by their rider's own word stay where they are.
-- ============================================================================
begin;
set local lock_timeout = '5s';
do $patch$
declare p record; d text;
begin
  for p in select * from (values
    ($b$    _new_status := case when coalesce(_to.status,'') = 'full' or coalesce(_p->>'status','') = 'waitlist'   -- the rider's own word, waiting already or not (20261230200000)
                        then 'waitlist' else 'waiting' end;$b$,
     $a$    _new_status := case when coalesce(_to.status,'') = 'full' or _want = 'waitlist' then 'waitlist' else 'waiting' end;$a$),
    ($b$  elsif _want = 'waitlist' and q.status = 'waiting' then
    /* A rider gives up their place to wait for another of our bike types, their own choice, said yes to on the page
       (customer_booking_change, 20261230200000): only with that change of type, on a session that takes bookings and
       nobody approves. A full type stays shut on a Petromin night, as for a new booking there. */
    select * into _at from sessions where sessions.id = q.session_id;
    begin _ended := (select w.ends_at from _session_window(_at) w) <= now();
    exception when others then _ended := false; end;
    if _at.id is null or coalesce(_at.status,'') not in ('open','full') or coalesce(_at.needs_approval,false)
       or _at.wl_closed_at is not null or _at.session_date < _today or coalesce(_ended, false)
       or (coalesce(_at.event_kind,'') = 'community' and coalesce(_at.ride_kind,'') = 'petromin')
       or not (_p ? 'type_preference' and _type_ok(_p->>'type_preference')
               and (_p->>'type_preference') not in ('Any','Own')
               and (_p->>'type_preference') is distinct from q.type_preference) then
      return false;
    end if;
    _new_status := 'waitlist';
  elsif _want in ('waiting','waitlist') then
    if q.status <> 'cancelled' or coalesce(q.cancelled_by,'') <> 'customer' then return false; end if;$b$,
     $a$  elsif _want in ('waiting','waitlist') then
    if q.status <> 'cancelled' or coalesce(q.cancelled_by,'') <> 'customer' then return false; end if;$a$),
    ($b$  if (q.status = 'waiting' and (_new_status in ('cancelled','waitlist') or _move)) or _to_own   -- 'waitlist': a place given up to wait for another type (20261230200000)$b$,
     $a$  if (q.status = 'waiting' and (_new_status = 'cancelled' or _move)) or _to_own$a$)
  ) v(b, a) loop
    d := pg_get_functiondef('public.customer_booking_update(text,text,text,jsonb)'::regprocedure);
    if position(p.b in d) = 0 then raise notice 'customer_booking_update does not hold the change'; continue; end if;
    execute replace(d, p.b, p.a);
  end loop;
end $patch$;
drop function if exists public.customer_booking_change(text, text, jsonb);
delete from supabase_migrations.schema_migrations where version = '20261230200000';
commit;
notify pgrst, 'reload schema';

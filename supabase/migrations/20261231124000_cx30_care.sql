-- ============================================================================
-- A bike's own tag and the safety form after a rating (the owner's picks of 2026-12-30, options 58 and 62).
-- For PROD and STAGING.
--
-- What it changes
--  1. bike_report (the rider's "Problem with the bike"). A rider who opens a bike's own tag names that bike, and almost no
--     circuit booking keeps a bike number, so the report could not say which bike. It took p_bike only when the booking
--     itself kept that bike. Now it takes the bike its rider names, when the rider is checked in on one of our bikes (not
--     their own, not a session without bikes) and the bike is one of the fleet's that is not retired. That holds too for a
--     booking that keeps another bike's number: handing over a swapped bike leaves the first one's number on the booking.
--     The report and the request for another bike then carry the named bike (bike_reports.bike_id, bike_problem.bike). A
--     report that names no bike is taken as before, about the booking's own. Same arguments, same answers, same limits.
--  2. safety_send and safety_mine (the safety feedback form). The form could be sent only once the session's last time had
--     passed. A rider who has rated the ride is done with it, also when the night is still on (the return desk's code opens
--     the rating there): a rated booking counts as over. safety_mine lists it under entries and safety_send takes it; a
--     booking nobody rated waits for the session's end as before. The seven days still run from the session's end, and the
--     keys of both answers mean what they meant.
--
-- The return desk's code (option 59) needs nothing here: customer_booking_update already takes the rating of a ride of
-- today whatever its status (only a ride still ahead is not rated, 20261004100000).
--
-- Every function is changed in place on its live text: each text to change has to be found exactly once, the rest of the
-- function stays as it is, and its owner, rights and attributes are compared before and after. No table, column or row
-- is changed. Runs twice without harm.
-- Rollback: put the three texts back, each `new` below replaced by its `old`:
--   do $$ declare d text; begin
--     d := pg_get_functiondef('public.bike_report(text,text,text,text,text,text,boolean)'::regprocedure); execute replace(d, <new 1>, <old 1>);
--     d := pg_get_functiondef('public.safety_send(text,text,text,jsonb)'::regprocedure);                  execute replace(d, <new 2>, <old 2>);
--     d := pg_get_functiondef('public.safety_mine(text,text)'::regprocedure);                              execute replace(replace(d, <new 3>, <old 3>), <new 4>, <old 4>);
--   end $$;  notify pgrst, 'reload schema';
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare x text;
begin
  foreach x in array array['public.bike_report(text,text,text,text,text,text,boolean)', 'public.safety_send(text,text,text,jsonb)',
                           'public.safety_mine(text,text)', 'public._session_no_bike(text,text)'] loop
    if to_regprocedure(x) is null then raise exception 'cx30_care needs %', x; end if;
  end loop;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries' and column_name = 'rated_at') then
    raise exception 'cx30_care needs queue_entries.rated_at';
  end if;
end $pre$;

create temp table _cx30c_before on commit drop as
select p.oid::regprocedure::text as sig, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg,
       coalesce(p.proacl::text, '') as acl
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.proname in ('bike_report', 'safety_send', 'safety_mine');

do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    -- 1. the bike its rider names
    ('public.bike_report(text,text,text,text,text,text,boolean)',
     $a$  if nullif(trim(p_bike), '') is not null and not (v_bike = any(v_bikes)) then
    return jsonb_build_object('ok', false, 'error', 'none');
  end if;$a$,
     $b$  if nullif(trim(p_bike), '') is not null and not (v_bike = any(v_bikes)) then
    /* the bike's own tag (20261231124000): a booking that keeps no bike number takes the bike its checked-in rider names,
       when the rider is on one of our bikes and the bike is one of the fleet's, not retired */
    if q.status <> 'active' /* a booking that keeps another number too: a swap leaves the first bike's on it */ or coalesce(q.type_preference, 'Any') in ('Own', 'None')
       or exists (select 1 from sessions x where x.id = q.session_id and _session_no_bike(x.event_kind, x.ride_kind))
       or not exists (select 1 from bikes b where b.id = v_bike and coalesce(b.status, '') <> 'retired') then
      return jsonb_build_object('ok', false, 'error', 'none');
    end if;
  end if;$b$),

    -- 2. a ride its rider has rated is over for them
    ('public.safety_send(text,text,text,jsonb)',
     $a$  if v_end > now() then return jsonb_build_object('ok', false, 'error', 'early'); end if;$a$,
     $b$  if v_end > now() and e.rated_at is null then return jsonb_build_object('ok', false, 'error', 'early'); end if; /* rated: over for its rider (20261231124000) */$b$),
    ('public.safety_mine(text,text)',
     $a$        from (select e.id, e.session_id, e.name, s.session_date, s.title, s.title_ar,$a$,
     $b$        from (select e.id, e.session_id, e.name, s.session_date, s.title, s.title_ar, e.rated_at is not null as rated,$b$),
    ('public.safety_mine(text,text)',
     $a$       where x.ended <= now() and x.ended > now() - interval '7 days'), '[]'::jsonb));$a$,
     $b$       where (x.ended <= now() or x.rated) /* rated: over for its rider (20261231124000) */ and x.ended > now() - interval '7 days'), '[]'::jsonb));$b$)
  ) v(fn, a, b) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.b in d) > 0 then raise notice '%: already changed', p.fn; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception '%: the text to change was found % times, not once: %', p.fn, n, left(btrim(p.a), 80); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare b record;
begin
  if (select count(*) from _cx30c_before) <> 3 then raise exception 'three functions were to be read before the change'; end if;
  for b in select * from _cx30c_before loop
    if not exists (select 1 from pg_proc p where p.oid = b.sig::regprocedure and p.proowner = b.proowner and p.prosecdef = b.prosecdef
                     and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg and coalesce(p.proacl::text, '') = b.acl) then
      raise exception '% changed its owner, its rights or its attributes', b.sig;
    end if;
  end loop;
  if (select count(*) from (values ('bike_report', 'if q.status <> ''active'' /* a booking that keeps another number too'),
                                   ('safety_send', 'if v_end > now() and e.rated_at is null then'),
                                   ('safety_mine', 'e.rated_at is not null as rated,'),
                                   ('safety_mine', 'where (x.ended <= now() or x.rated)')) v(fn, x)
        join pg_proc p on p.pronamespace = 'public'::regnamespace and p.proname = v.fn and position(v.x in p.prosrc) > 0) <> 4 then
    raise exception 'the functions do not hold the changes';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231124000', 'cx30_care')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

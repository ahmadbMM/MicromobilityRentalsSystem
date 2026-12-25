-- ============================================================================
-- The rider's own calendar address (calendar_feed) holds confirmed places only. For PROD and STAGING.
--
-- Why: a ride that staff approve was in the calendar from the moment it was asked for, and since the entries ring the evening
-- before, a phone could ring for a place nobody had given. Now such a ride comes in once the booking is approved and the list
-- is published (the same moment the ticket gives its code), and leaves when the booking is rejected, cancelled or removed. A
-- partner's booking is confirmed when it is made, as on the ticket, and a rider who is checked in has their place. A ride without approval is there as before; a place on the
-- waitlist was never there and still is not. A ride still waiting for its answer does not come back as one of the club's rides.
-- Each entry also says the ride group booked ('rg': beg, int, f60, f80 or null), which /api/ics puts in the entry's words; an
-- older /api/ics does not read it.
--
-- Changed in place, in its live text (read 2026-12-25, the same in both databases): calendar_feed(text), each piece found once.
-- No row is changed. Runs twice without harm. Rollback: supabase/rollbacks/20261227165000_xp25_calendar_approved.sql
-- ============================================================================
begin;
set local lock_timeout = '5s';

do $patch$
declare p record; d text; n int; f regprocedure := 'public.calendar_feed(text)'::regprocedure;
begin
  for p in select * from (values
    ('q.approval = ''approved''', $a$       and s.session_date >= v_from
$a$, $b$       and s.session_date >= v_from
       /* confirmed places only: on a ride staff approve, approved and the list published (20261227165000) */
       and (coalesce(s.event_kind, '') <> 'community' or coalesce(s.ride_kind, '') = 'snd96' or s.needs_approval is false
            or q.status = 'active' or q.partner is not null or (q.approval = 'approved' and s.hide_queue is false))
$b$),
    ('''rg'', case when', $a$             'held', b.held) as x
      from queue_entries q$a$, $b$             /* the ride group and its own distance where staff set one; a Friday date with one ride has no groups (20261227165000) */
             'rg', case when s.bike_slots ~ '"_one"\s*:\s*(1|true)' then null else q.ride_group end,
             'km', case when q.ride_group ~ '^[a-z0-9]+$' then substring(coalesce(s.bike_slots, '') from '"_km"\s*:\s*\{[^}]*"' || q.ride_group || '"\s*:\s*"?([0-9.]+)') end,
             'held', b.held) as x
      from queue_entries q$b$)
  ) v(mark, a, b) loop
    d := pg_get_functiondef(f);
    if position(p.mark in d) > 0 then raise notice 'calendar_feed has its change already (%)', p.mark; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception 'calendar_feed: the text to change was found % times, not once: %', n, left(btrim(p.a), 80); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

do $chk$
begin
  if not exists (select 1 from pg_proc p where p.oid = 'public.calendar_feed(text)'::regprocedure and p.prosecdef and p.proconfig::text like '%search_path=public%') then
    raise exception 'calendar_feed lost SECURITY DEFINER or its search_path';
  end if;
  if not has_function_privilege('anon', 'public.calendar_feed(text)', 'execute') then raise exception 'calendar_feed lost its grant'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227165000', 'xp25_calendar_approved')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

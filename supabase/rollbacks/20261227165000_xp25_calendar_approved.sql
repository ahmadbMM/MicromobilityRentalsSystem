-- Takes 20261227165000_xp25_calendar_approved.sql back: every booking still held is in the calendar again, approved or not.
begin;
set local lock_timeout = '5s';
do $patch$
declare p record; d text; n int; f regprocedure := 'public.calendar_feed(text)'::regprocedure;
begin
  for p in select * from (values
    ($a$
       /* confirmed places only: on a ride staff approve, approved and the list published (20261227165000) */
       and (coalesce(s.event_kind, '') <> 'community' or coalesce(s.ride_kind, '') = 'snd96' or s.needs_approval is false
            or q.status = 'active' or q.partner is not null or (q.approval = 'approved' and s.hide_queue is false))$a$),
    ($a$
             /* the ride group and its own distance where staff set one; a Friday date with one ride has no groups (20261227165000) */
             'rg', case when s.bike_slots ~ '"_one"\s*:\s*(1|true)' then null else q.ride_group end,
             'km', case when q.ride_group ~ '^[a-z0-9]+$' then substring(coalesce(s.bike_slots, '') from '"_km"\s*:\s*\{[^}]*"' || q.ride_group || '"\s*:\s*"?([0-9.]+)') end,$a$)
  ) v(a) loop
    d := pg_get_functiondef(f);
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n = 0 then continue; end if;
    if n <> 1 then raise exception 'calendar_feed: found % times: %', n, left(btrim(p.a), 80); end if;
    execute replace(d, p.a, '');
  end loop;
end $patch$;
delete from supabase_migrations.schema_migrations where version = '20261227165000';
commit;
notify pgrst, 'reload schema';

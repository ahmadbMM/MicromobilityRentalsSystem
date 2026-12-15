-- ============================================================================
-- 20261215150000_type_waitlist
--
-- A full bike type is its own waitlist (the user, 2026-12-15: "on bike types when reserving a session show on the bike
-- type that it is waitlist and whatever is available make it available"). Replaces the rider half of 20261111180600.
--
-- 1. _type_full_guard: a rider's NEW booking of a type whose places are all taken joins the waitlist (it was refused
--    TYPE_FULL while another type had room). A move to another ride, a change of type, staff without Add anyway and the
--    Petromin night (its guest pages answer type_full) are refused as before.
-- 2. _wl_type_over (new): the waitlisted riders who wait for a type with no place left. They wait for that type, not
--    for a place on the ride, so they no longer use up the session's total: twenty riders waiting for a Hybrid would
--    have closed Road. Taken off the count in _capacity_guard, _out_bikes_guard, _out_bikes_room, _session_fill_recount,
--    _session_has_room and customer_booking_update (a move). 0 where the session counts no type: unchanged there.
-- 3. customer_create_booking: PLACE_GONE is asked rider by rider: only a rider who asked for a place (seat_only) and
--    would land on the waitlist refuses the call, so a party may hold one seated rider and one waiting.
-- 4. customer_booking_update: a rider who changes type frees the old type's place (the next waiting one moves up), and
--    a waitlisted rider who changes to a type with room moves up.
--
-- Safe before the app: an older page sends seat_only for every rider and is asked "Join waitlist" as on a full night.
-- Rollback: re-run the functions from their last migrations (20261111180600 and the files since), then
--   drop function public._wl_type_over(text, text).
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

create or replace function pg_temp._patch(fn text, pairs text[]) returns void language plpgsql as $f$
declare d text; i int; a text;
begin
  d := pg_get_functiondef(fn::regprocedure);
  if position('_wl_type_over' in d) > 0 or position('20261215150000' in d) > 0 then return; end if;   -- a re-run
  for i in 1 .. array_length(pairs, 1) by 2 loop
    a := pairs[i];
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
      raise exception '%: anchor not found exactly once: %', fn, left(a, 90);
    end if;
    d := replace(d, a, pairs[i + 1]);
  end loop;
  execute d;
end $f$;

create or replace function public._wl_type_over(p_session_id text, p_exclude text)
 returns integer
 language plpgsql
 stable security definer
 set search_path = public
as $function$
/* The waitlisted riders of a session who wait for a bike type with no place left (20261215150000): per type, those past
   its own places (_type_places less its bikes out), the row p_exclude left out. The app's _wlTyOver counts the same. */
declare _eff jsonb; _r record; _p int; _n int; _sum int := 0;
begin
  if not exists (select 1 from queue_entries q where q.session_id = p_session_id and q.status = 'waitlist') then return 0; end if;
  select public._out_eff(s.out_bikes, s.svc_out) into _eff from sessions s where s.id = p_session_id;
  for _r in
    select q.type_preference ty, count(*)::int n, (count(*) filter (where q.status = 'waitlist'))::int w
      from queue_entries q
     where q.session_id = p_session_id and q.id is distinct from p_exclude
       and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')
       and coalesce(q.type_preference, '') not in ('', 'Any', 'Own')
     group by 1
  loop
    continue when _r.w = 0;
    _p := _type_places(p_session_id, _r.ty);
    _n := case when jsonb_typeof(_eff -> _r.ty) = 'number' then greatest(0, floor((_eff ->> _r.ty)::numeric))::int else 0 end;
    continue when _p is null or (_p <= 0 and _n <= 0);
    _sum := _sum + least(_r.w, greatest(0, _r.n - greatest(0, _p - _n)));
  end loop;
  return _sum;
end $function$;
revoke execute on function public._wl_type_over(text, text) from public, anon, authenticated;

select pg_temp._patch('public._type_full_guard()', array[
$a$  elsif _new and not _type_room_else(s, new.type_preference, new.customer_id) then
    new.status := 'waitlist';         /* nothing else to pick on this ride: its waitlist, as on a full night */$a$,
$b$  elsif (tg_op = 'INSERT' and coalesce(s.ride_kind, '') <> 'petromin')   /* a new booking waits for its type (20261215150000) */
        or (_new and not _type_room_else(s, new.type_preference, new.customer_id)) then
    new.status := 'waitlist';         /* or nothing else to pick on this ride: its waitlist, as on a full night */$b$]);

select pg_temp._patch('public._capacity_guard()', array[
$a$      if live >= cap then$a$,
$b$      if live - _wl_type_over(new.session_id, new.id) >= cap then$b$]);

select pg_temp._patch('public._out_bikes_guard()', array[
$a$  if _live >= greatest(0, coalesce(s.capacity, 12) - _out) then$a$,
$b$  if _live - _wl_type_over(new.session_id, new.id) >= greatest(0, coalesce(s.capacity, 12) - _out) then$b$]);

select pg_temp._patch('public._out_bikes_room(text,text,text,boolean)', array[
$a$    if _live >= greatest(0, coalesce(s.capacity, 12) - _out) then$a$,
$b$    if _live - (case when p_held then 0 else _wl_type_over(p_session_id, p_exclude) end)
       >= greatest(0, coalesce(s.capacity, 12) - _out) then$b$]);

select pg_temp._patch('public._session_fill_recount(text)', array[
$a$  if _live >= _cap and _st <> 'full' then$a$,
$b$  _live := _live - _wl_type_over(p_session_id, null);
  if _live >= _cap and _st <> 'full' then$b$]);

select pg_temp._patch('public._session_has_room(text,text,text)', array[
$a$    if _live >= coalesce(s.capacity, 12) then$a$,
$b$    if _live - _wl_type_over(p_session_id, p_exclude) >= coalesce(s.capacity, 12) then$b$]);

select pg_temp._patch('public.customer_create_booking(text,text,jsonb)', array[
$a$  if exists (select 1 from jsonb_array_elements(p_entries) x where x->>'seat_only' = 'true')
     and exists (select 1 from queue_entries q where q.id = any(_ids) and q.status = 'waitlist') then$a$,
$b$  -- Rider by rider: one who chose a full type's waitlist stops nobody (20261215150000).
  if exists (select 1 from jsonb_array_elements(p_entries) with ordinality x(v, o)
              join queue_entries q on q.id = _ids[x.o::int]
              where x.v->>'seat_only' = 'true' and q.status = 'waitlist') then$b$]);

select pg_temp._patch('public.customer_booking_update(text,text,text,jsonb)', array[
$a$        if _live >= coalesce(_to.capacity, 12) then$a$,
$b$        if _live - _wl_type_over(_to.id, q.id) >= coalesce(_to.capacity, 12) then$b$,
$a$  if (q.status = 'waiting' and (_new_status = 'cancelled' or _move)) or _to_own then$a$,
$b$  if (q.status = 'waiting' and (_new_status = 'cancelled' or _move)) or _to_own
     /* a type given up frees its place; a waitlisted rider now on a type with room moves up (20261215150000) */
     or (_type is distinct from q.type_preference and _type is not null and not _move and _new_status is null
         and (q.status = 'waiting' or (q.status = 'waitlist' and _session_has_room(q.session_id, _type, q.id)))) then$b$]);

do $chk$
declare f text;
begin
  foreach f in array array['public._type_full_guard()', 'public._wl_type_over(text,text)', 'public._out_bikes_guard()',
      'public._out_bikes_room(text,text,text,boolean)', 'public._session_fill_recount(text)', 'public._session_has_room(text,text,text)',
      'public._capacity_guard()', 'public.customer_create_booking(text,text,jsonb)', 'public.customer_booking_update(text,text,text,jsonb)'] loop
    /* _capacity_guard, _session_fill_recount and _session_has_room run as their caller, as before */
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure
                     and p.prosecdef = (p.proname not in ('_capacity_guard', '_session_fill_recount', '_session_has_room'))
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if position('20261215150000' in pg_get_functiondef(f::regprocedure)) = 0
       and position('_wl_type_over' in pg_get_functiondef(f::regprocedure)) = 0 then
      raise exception '% was not patched', f;
    end if;
  end loop;
  if has_function_privilege('anon', 'public._wl_type_over(text,text)', 'execute')
     or has_function_privilege('authenticated', 'public._wl_type_over(text,text)', 'execute') then
    raise exception '_wl_type_over is open to anon or authenticated';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261215150000', 'type_waitlist')
on conflict (version) do nothing;

commit;

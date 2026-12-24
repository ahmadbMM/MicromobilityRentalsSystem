-- ============================================================================
-- 0 places for a bike type means the type waits, not "no limit" (the user, 2026-12-22: "when writing 0 in a bike type
-- limit that means it's waitlisted not unlimited").
--
-- Places per bike type on the session form (20261111180600) save a plain number beside _total (bike_slots.Road = 0).
-- Until now a type with 0 places and no bike out was not counted at all. From here a plain 0 is 0 places: every new
-- rider booking of the type joins the waitlist (_type_full_guard), the waitlist never offers that type a place
-- (_out_bikes_room, which _wl_offer_fill asks), its waiting riders take no place on the ride (_wl_type_over), and staff
-- are asked Add anyway as on any full type.
--   - _type_places: a fleet picked with none of the type, or sizes that add up to none, says nothing (null) as before,
--     so only a 0 staff typed changes meaning. No session on production or staging held a 0 when this was written.
--   - _out_bikes_room, _type_full_guard, _wl_type_over: the "no places and none out: not counted" skip is dropped.
-- The app's _n6rTypePlaces / _capLeft / _tylN / _wlTyOver and the website's typePlacesOf / typeLeftOf / waitingByType
-- read the same.
-- Patched in place from the live text (security definer and search_path kept). Idempotent.
-- Rollback: put back the four lines replaced below (each $a$ text).
-- ============================================================================

begin;

do $do$
declare d text;
begin
  -- 1 _type_places: a picked fleet / sizes adding up to none say nothing
  d := pg_get_functiondef('public._type_places(text,text)'::regprocedure);
  if position('20261222234000' in d) = 0 then
    if (length(d) - length(replace(d, $a$    return _n;$a$, ''))) / length($a$    return _n;$a$) <> 2 then
      raise exception '_type_places: "return _n;" not found exactly twice';
    end if;
    d := replace(d, $a$    return _n;$a$, $b$    return nullif(_n, 0);   /* none of the type picked or sized: not counted; a plain 0 is 0 (20261222234000) */$b$);
    execute d;
  end if;

  -- 2 _out_bikes_room: 0 places is no room
  d := pg_get_functiondef('public._out_bikes_room(text,text,text,boolean)'::regprocedure);
  if position('20261222234000' in d) = 0 then
    if (length(d) - length(replace(d, $a$  if _places is null or (_places <= 0 and _n <= 0) then return true; end if;$a$, '')))
       / length($a$  if _places is null or (_places <= 0 and _n <= 0) then return true; end if;$a$) <> 1 then
      raise exception '_out_bikes_room: anchor not found exactly once';
    end if;
    d := replace(d, $a$  if _places is null or (_places <= 0 and _n <= 0) then return true; end if;$a$,
                    $b$  if _places is null then return true; end if;   /* 0 places: the type waits (20261222234000) */$b$);
    execute d;
  end if;

  -- 3 _type_full_guard: 0 places is full
  d := pg_get_functiondef('public._type_full_guard()'::regprocedure);
  if position('20261222234000' in d) = 0 then
    if (length(d) - length(replace(d, $a$  if _places <= 0 and _n <= 0 then return new; end if;$a$, '')))
       / length($a$  if _places <= 0 and _n <= 0 then return new; end if;$a$) <> 1 then
      raise exception '_type_full_guard: anchor not found exactly once';
    end if;
    d := replace(d, $a$  if _places <= 0 and _n <= 0 then return new; end if;$a$,
                    $b$  /* 0 places is full: the type waits (20261222234000) */$b$);
    execute d;
  end if;

  -- 4 _wl_type_over: a type with 0 places has its waiting riders waiting for it
  d := pg_get_functiondef('public._wl_type_over(text,text)'::regprocedure);
  if position('20261222234000' in d) = 0 then
    if (length(d) - length(replace(d, $a$    continue when _p is null or (_p <= 0 and _n <= 0);$a$, '')))
       / length($a$    continue when _p is null or (_p <= 0 and _n <= 0);$a$) <> 1 then
      raise exception '_wl_type_over: anchor not found exactly once';
    end if;
    d := replace(d, $a$    continue when _p is null or (_p <= 0 and _n <= 0);$a$,
                    $b$    continue when _p is null;   /* 0 places: all its riders wait for the type (20261222234000) */$b$);
    execute d;
  end if;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222234000', 'type_zero_waits') on conflict (version) do nothing;

commit;

-- Check (read-only): four rows, each patched true and definer true.
-- select p.proname, position('20261222234000' in pg_get_functiondef(p.oid)) > 0 as patched, p.prosecdef as definer
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname in ('_type_places', '_out_bikes_room', '_type_full_guard', '_wl_type_over')
--  order by 1;

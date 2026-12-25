-- ============================================================================
-- Rollback of 20261227220000_xp25_places.sql: the news of a changed ride back to its text of 20261227145000 (each change undone on
-- the live text, found exactly once), what riders read and the triggers dropped, the ledger row deleted. The table stays with what
-- staff typed, closed to everybody; the migration opens it again. Sessions keep the name and pin a place gave them, and the place's
-- id in bike_slots, which nothing reads then. Run it BEFORE the rollback of 20261227145000. The app that goes with it must be off the
-- site first: without the function riders' Directions open the map as before, but staff's Places page cannot read its list.
-- ============================================================================
begin;
set local lock_timeout = '5s';

do $patch$
declare
  d text; n int; p record;
  o0 text := $o$  if coalesce(j ->> '_pl', '') <> '' and to_regclass('public.places') is not null then$o$;
  r0 text := $o$  if coalesce(j ->> '_pl', '') <> '' and not (nm is null and pin is null and coalesce(s.reveal_at > now(), false)) and to_regclass('public.places') is not null then$o$;
  o4 text := $o$  return jsonb_build_object('date', left(s.session_date, 10),$o$;
  r4 text := $o$  /* pl: the place is one of the list */
  return case when coalesce(j ->> '_pl', 'jcc') <> 'jcc' then '{"pl":true}'::jsonb else '{}'::jsonb end || jsonb_build_object('date', left(s.session_date, 10),$o$;
  o1 text := $o$      if pl.name is not null then
        nm := pl.name;$o$;
  r1 text := $o$      if pl.name is not null and nm is null and pin is null and j ->> '_pl' <> 'jcc' then
        nm := pl.name;$o$;
  o2 text := $o$ then nm := nullif(btrim(coalesce(s.location, '')), ''); end if;$o$;
  r2 text := $o$ then nm := nullif(btrim(coalesce(s.location, '')), '');
    /* a circuit night says no place in its row: it is the circuit, whether it names that place or not */
    if nm is null and pin is null and (j ->> '_pl' = 'jcc' or (coalesce(s.ride_kind, 'jcc') = 'jcc' and s.event_kind is null)) then nm := 'JCC'; end if;
  end if;$o$;
  o3 text := $o$'\s+', '', 'g'));
  pm := _pin_moved(p_was ->> 'pin', p_now ->> 'pin');$o$;
  r3 text := $o$'\s+', '', 'g'));
  pm := _pin_moved(p_was ->> 'pin', p_now ->> 'pin');
  /* the same point under a first or another name has not moved; a link and coordinates cannot be compared, so there another name counts */
  if nm and not pm and p_was ->> 'pin' is not null and p_now ->> 'pin' is not null
     and (p_was ->> 'place' is null or (p_was ->> 'pin' ~ '^https?:') = (p_now ->> 'pin' ~ '^https?:')) then nm := false; end if;
  /* a place of the list given to a session that named none: told on the ticket, not a change */
  if p_now ? 'pl' and p_was ->> 'place' is null and p_was ->> 'pin' is null then nm := false; pm := false; end if;$o$;
begin
  for p in select * from (values ('public._sess_news_state(sessions)', r0, o0), ('public._sess_news_state(sessions)', r1, o1), ('public._sess_news_state(sessions)', r2, o2),
      ('public._sess_news_state(sessions)', r4, o4), ('public._sess_news_diff(jsonb,jsonb)', r3, o3)) v(fn, new, old) loop
    if to_regprocedure(p.fn) is null then raise notice '% is not here', p.fn; continue; end if;
    d := pg_get_functiondef(p.fn::regprocedure);
    n := (length(d) - length(replace(d, p.new, ''))) / length(p.new);
    if n = 0 then raise notice '% is without its change already', p.fn; continue; end if;
    if n <> 1 then raise exception '%: the change was found % times, not once', p.fn, n; end if;
    execute replace(d, p.new, p.old);
  end loop;
end $patch$;

drop function if exists public.session_places(text, text);
do $tab$
begin
  if to_regclass('public.places') is null then return; end if;
  drop trigger if exists places_to_sessions on public.places;
  drop trigger if exists places_stamp on public.places;
  revoke all on table public.places from public, anon, authenticated;
end $tab$;
drop function if exists public._places_to_sessions();
drop function if exists public._places_stamp();
drop function if exists public._sess_place(text);

delete from supabase_migrations.schema_migrations where version = '20261227220000';
commit;
notify pgrst, 'reload schema';

-- ============================================================================
-- Relay teams on the Saudi Arabia T100 race (the user, 2026-12-10: "add a way to make relay teams group with each
-- other in our website").
--
-- The KAUST Triathlon's relay teams (20261201170000_ktri_visitors_relay: tri_team 'KT-XXXX', tri_legs, customer_tri_team,
-- tri_team_peek, customer_tri_teams) open to the T100 race's two relays, 't100_relay' and 'sprint_relay': one teammate
-- starts a team and shares its code, the others join with it, each picks one or two of swim, bike and run, each leg once,
-- three in a team at most. Nothing new is stored and nothing else changes: the three functions read a T100 date beside a
-- KAUST one, and a T100 relay race beside the KAUST ones. A team's code stays 'KT-XXXX' (one generator, one reader).
-- A code belongs to its date, so a KAUST code opens nothing on a T100 date.
--
-- Each function's LIVE text is patched in place (anchors checked, as 20261210120000_t100_race), so whatever else it
-- carries stays. Run again, it changes nothing.
--
-- Rollback: in the three functions replace "in ('ktri', 't100r')" with "= 'ktri'" and take 't100_relay',
--   'sprint_relay' out of the two relay lists of customer_tri_team; then
--   update queue_entries q set tri_team = null, tri_legs = null from sessions s
--    where s.id = q.session_id and s.ride_kind = 't100r';
-- ============================================================================
begin;
set local lock_timeout = '5s';

create or replace function pg_temp._swap(def text, a text, b text, n int) returns text language plpgsql as $f$
begin
  if position(b in def) > 0 and position(a in replace(def, b, '')) = 0 then return def; end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> n then
    raise exception 'anchor not found % time(s): %', n, left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

do $do$
declare v text;
begin
  -- start, join, change legs, leave
  select pg_get_functiondef('public.customer_tri_team(text, text, text, text, text, text)'::regprocedure) into v;
  v := pg_temp._swap(v,
    $a$x.customer_id = p_id and coalesce(s.ride_kind, '') = 'ktri'$a$,
    $b$x.customer_id = p_id and coalesce(s.ride_kind, '') in ('ktri', 't100r')$b$, 1);
  v := pg_temp._swap(v,
    $a$not in ('oly_team', 'spr_team') then$a$,
    $b$not in ('oly_team', 'spr_team', 't100_relay', 'sprint_relay') then$b$, 2);
  execute v;

  -- a code read before joining
  select pg_get_functiondef('public.tri_team_peek(text, text, text, text)'::regprocedure) into v;
  v := pg_temp._swap(v,
    $a$q.session_id = p_session_id and coalesce(s.ride_kind, '') = 'ktri'$a$,
    $b$q.session_id = p_session_id and coalesce(s.ride_kind, '') in ('ktri', 't100r')$b$, 1);
  execute v;

  -- the rider's teams, each teammate's first name and legs
  select pg_get_functiondef('public.customer_tri_teams(text, text)'::regprocedure) into v;
  v := pg_temp._swap(v,
    $a$q.customer_id = p_id and coalesce(s.ride_kind, '') = 'ktri' and q.tri_team is not null$a$,
    $b$q.customer_id = p_id and coalesce(s.ride_kind, '') in ('ktri', 't100r') and q.tri_team is not null$b$, 1);
  execute v;
end $do$;

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
declare f text; d text;
begin
  foreach f in array array['customer_tri_team(text, text, text, text, text, text)', 'tri_team_peek(text, text, text, text)',
                           'customer_tri_teams(text, text)'] loop
    d := pg_get_functiondef(('public.' || f)::regprocedure);
    if position($s$in ('ktri', 't100r')$s$ in d) = 0 then
      raise exception '% does not read a T100 date', f;
    end if;
    if not has_function_privilege('anon', ('public.' || f)::regprocedure, 'execute') then
      raise exception '% is not callable by the app', f;
    end if;
  end loop;
  if position($s$'t100_relay', 'sprint_relay'$s$ in pg_get_functiondef('public.customer_tri_team(text, text, text, text, text, text)'::regprocedure)) = 0 then
    raise exception 'customer_tri_team does not know the T100 relays';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
              where ns.nspname = 'public' and p.proname in ('customer_tri_team', 'tri_team_peek', 'customer_tri_teams')
                and (not p.prosecdef or p.proconfig is null)) then
    raise exception 'a definer function lost SECURITY DEFINER or its search_path';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261210150000', 't100_relay_teams')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;

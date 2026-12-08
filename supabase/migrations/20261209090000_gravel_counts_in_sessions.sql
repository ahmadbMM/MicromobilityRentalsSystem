-- ============================================================================
-- 20261209090000_gravel_counts_in_sessions
--
-- A Gravel bike counted as a Road or a Hybrid bike (bikes.counts_as, 20261208200000) counts as that type on a session
-- whose fleet was picked (bike_slots._bikes), and no longer as Gravel: _type_places reads a bike's type as
-- coalesce(counts_as, type). The desk's _n6rTypePlaces and the session bike pickers read the same (the user,
-- 2026-12-08: "do them all"). Only the _bikes branch changes; numbers per type are unchanged.
--
-- Rebuilt from the live text of 20261111180600 (prod md5 c2012501c99fd78db33c7ecd7e2b8513), keeping
-- SECURITY DEFINER, STABLE, search_path and the revoke.
--
-- Rollback: re-run the _type_places block of 20261111180600_type_caps.sql.
-- Idempotent: safe to re-run.
-- ============================================================================

begin;

create or replace function public._type_places(p_session_id text, p_type text)
 returns integer
 language plpgsql
 stable security definer
 set search_path = public
as $function$
/* The places bike type p_type has on a session where the session counts them by type (20261111180600): bike_slots
   gives the type a number, or a number per size (summed), or the fleet picked (_bikes) holds bikes of it. Null where
   the session counts its bikes as a total only, and where bike_slots cannot be read. The desk's _n6rTypePlaces and
   the rider's _capLeft read the same. A Gravel bike counted as Road or Hybrid (bikes.counts_as, 20261209090000)
   holds a place of that type, not Gravel. */
declare _slots jsonb; _n int;
begin
  if coalesce(p_type, '') = '' then return null; end if;
  begin
    select coalesce(nullif(s.bike_slots, '')::jsonb, '{}'::jsonb) into _slots from sessions s where s.id = p_session_id;
  exception when others then return null;
  end;
  if _slots is null or jsonb_typeof(_slots) <> 'object' then return null; end if;
  if jsonb_typeof(_slots -> '_bikes') = 'array' then
    select count(*) into _n from bikes b
     where coalesce(b.counts_as, b.type) = p_type and b.id::text in (select jsonb_array_elements_text(_slots -> '_bikes'));
    return _n;
  elsif jsonb_typeof(_slots -> p_type) = 'number' then
    return (_slots ->> p_type)::numeric::int;
  elsif jsonb_typeof(_slots -> p_type) = 'object' then
    select coalesce(sum((value #>> '{}')::numeric), 0)::int into _n
      from jsonb_each(_slots -> p_type) where jsonb_typeof(value) = 'number';
    return _n;
  end if;
  return null;
end $function$;
revoke execute on function public._type_places(text, text) from public, anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261209090000', 'gravel_counts_in_sessions')
on conflict (version) do nothing;

commit;

-- Check (read only): definer kept, the new rule in, nobody but the owner can call it, the ledger row is ours.
select p.prosecdef, pg_get_functiondef(p.oid) like '%coalesce(b.counts_as, b.type) = p_type%' as new_rule,
       has_function_privilege('anon', p.oid, 'execute') as anon_exec
  from pg_proc p where p.oid = 'public._type_places(text,text)'::regprocedure;
select version, name from supabase_migrations.schema_migrations where version = '20261209090000';

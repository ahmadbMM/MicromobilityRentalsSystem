-- ============================================================================
-- 20261213200000_sat_requests_target_notes
--
-- The Saturday ride section's Requests stage, round two (sr3, the owner's picks of 2026-12-13). Additive only.
--
--  1. sat_ride_targets: one row per Saturday ride, the turnout staff want on the morning ("we want 150"), shared
--     between staff devices. RLS on with no policy and no table grant: it is read and written only through the two
--     functions below. It holds a session id, a number and the staff account that set it; no rider's details.
--  2. staff_sat_req_extras(p_session) -> jsonb {t, n}: the ride's target (t, null when none) and, for every account
--     with a booking on the ride that is not removed, the latest desk note (queue_entries.desk_note, the staff-side
--     note) written on one of its bookings on an earlier Saturday ride (n: [{c, d, n}], d the ride's date). Staff only:
--     anyone else gets {t: null, n: []}. SECURITY DEFINER, stable. Not in _pii_min_rpcs() (a first-names-only desk
--     account does not open the section).
--  3. staff_sat_target_set(p_session, p_target) -> integer: sets the ride's target (1 to 2000), or clears it (null or
--     0). Admins and accounts with the edit right on the section ('satride'); a Saturday ride only.
--
-- The app works before this runs: without the functions the target and the notes are not shown and nothing is said.
--
-- Rollback:
--   begin;
--   drop function if exists public.staff_sat_target_set(text, integer);
--   drop function if exists public.staff_sat_req_extras(text);
--   drop table if exists public.sat_ride_targets;
--   delete from supabase_migrations.schema_migrations where version = '20261213200000';
--   commit;
--
-- Idempotent: safe to re-run.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regprocedure('public.is_staff()') is null
     or to_regprocedure('public._staff_mod(text,boolean)') is null then
    raise exception 'sat_requests_target_notes: is_staff or _staff_mod is missing on this database';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries'
                   and column_name = 'desk_note') then
    raise exception 'sat_requests_target_notes: queue_entries.desk_note is missing on this database';
  end if;
end $pre$;

-- ── 1. the ride's turnout target ─────────────────────────────────────────────────────────────────
create table if not exists public.sat_ride_targets (
  session_id text primary key references public.sessions(id) on delete cascade,
  target     integer not null check (target between 1 and 2000),
  set_by     uuid,
  set_at     timestamptz not null default now()
);
alter table public.sat_ride_targets enable row level security;
revoke all on table public.sat_ride_targets from public, anon, authenticated;
comment on table public.sat_ride_targets is
  'The Saturday ride section (20261213200000): the turnout staff want on the morning, per ride. Read and written only through staff_sat_req_extras and staff_sat_target_set.';

-- ── 2. the target and the last rides' desk notes, for the Requests and Morning stages ───────────
create or replace function public.staff_sat_req_extras(p_session text)
returns jsonb
language sql stable security definer set search_path to 'public'
as $$
  with ride as (            -- the ride, for staff only
    select s.id, s.session_date::date as d
      from sessions s
     where s.id = p_session and coalesce(is_staff(), false)
  ), me as (                -- the accounts with a booking on it
    select distinct q.customer_id as cid
      from queue_entries q
      join ride r on r.id = q.session_id
     where q.customer_id is not null and coalesce(q.status, '') <> 'removed'
  ), notes as (             -- each one's latest desk note on an earlier Saturday ride
    select distinct on (m.cid) m.cid, s.session_date::date as d, btrim(q.desk_note) as n
      from me m
      join queue_entries q on q.customer_id = m.cid
      join sessions s on s.id = q.session_id
      cross join ride r
     where s.event_kind = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday'
       and s.session_date::date < r.d
       and btrim(coalesce(q.desk_note, '')) <> ''
     order by m.cid, s.session_date::date desc, q.registered_at desc nulls last
  )
  select jsonb_build_object(
           't', (select t.target from sat_ride_targets t join ride r on r.id = t.session_id),
           'n', coalesce((select jsonb_agg(jsonb_build_object('c', x.cid, 'd', to_char(x.d, 'YYYY-MM-DD'), 'n', x.n)
                                            order by x.cid) from notes x), '[]'::jsonb))
$$;
revoke all on function public.staff_sat_req_extras(text) from public, anon;
grant execute on function public.staff_sat_req_extras(text) to authenticated;
comment on function public.staff_sat_req_extras(text) is
  'The Saturday ride section (20261213200000): the ride''s turnout target and each rider''s latest desk note from an earlier Saturday ride. Staff only.';

-- ── 3. set or clear the target ──────────────────────────────────────────────────────────────────
create or replace function public.staff_sat_target_set(p_session text, p_target integer)
returns integer
language plpgsql security definer set search_path to 'public'
as $$
begin
  if not coalesce(is_staff(), false) or not _staff_mod('satride', true) then
    raise exception 'ROLE_REFUSED' using errcode = '42501';
  end if;
  if not exists (select 1 from sessions s where s.id = p_session and s.event_kind = 'community'
                   and coalesce(s.ride_kind, 'saturday') = 'saturday') then
    raise exception 'NOT_SATURDAY_RIDE' using errcode = '22023';
  end if;
  if p_target is null or p_target = 0 then
    delete from sat_ride_targets where session_id = p_session;
    return null;
  end if;
  if p_target < 1 or p_target > 2000 then
    raise exception 'BAD_TARGET' using errcode = '22023';
  end if;
  insert into sat_ride_targets (session_id, target, set_by, set_at)
  values (p_session, p_target, auth.uid(), now())
  on conflict (session_id) do update set target = excluded.target, set_by = excluded.set_by, set_at = excluded.set_at;
  return p_target;
end $$;
revoke all on function public.staff_sat_target_set(text, integer) from public, anon;
grant execute on function public.staff_sat_target_set(text, integer) to authenticated;
comment on function public.staff_sat_target_set(text, integer) is
  'The Saturday ride section (20261213200000): set (1 to 2000) or clear (null, 0) a ride''s turnout target. Admins and the section''s editors.';

-- ── checks ─────────────────────────────────────────────────────────────────────────────────────
do $post$
begin
  if not (select prosecdef from pg_proc where oid = 'public.staff_sat_req_extras(text)'::regprocedure)
     or not (select prosecdef from pg_proc where oid = 'public.staff_sat_target_set(text,integer)'::regprocedure) then
    raise exception 'sat_requests_target_notes: a function is not SECURITY DEFINER';
  end if;
  if has_function_privilege('anon', 'public.staff_sat_req_extras(text)', 'execute')
     or has_function_privilege('anon', 'public.staff_sat_target_set(text,integer)', 'execute')
     or has_table_privilege('anon', 'public.sat_ride_targets', 'select')
     or has_table_privilege('authenticated', 'public.sat_ride_targets', 'select') then
    raise exception 'sat_requests_target_notes: wrong grants';
  end if;
end $post$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261213200000', 'sat_requests_target_notes')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- Check (read-only):
-- select p.proname, p.prosecdef, has_function_privilege('anon', p.oid, 'execute') anon_exec,
--        has_function_privilege('authenticated', p.oid, 'execute') auth_exec
--   from pg_proc p
--  where p.oid in ('public.staff_sat_req_extras(text)'::regprocedure, 'public.staff_sat_target_set(text,integer)'::regprocedure);
-- select count(*) as targets, (select relrowsecurity from pg_class where oid = 'public.sat_ride_targets'::regclass) as rls
--   from public.sat_ride_targets;

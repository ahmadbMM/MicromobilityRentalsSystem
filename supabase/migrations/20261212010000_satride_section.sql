-- ============================================================================
-- 20261212010000_satride_section
--
-- The Saturday ride, a staff section of its own (the owner, 2026-12-12: "do a full rework on the saturday social ride
-- bookings page in the staff app, put it in a separate section instead of in the bookings page"). The app's section id is
-- 'satride' (/saturday-ride): admins open it, and an account whose Team list names it. Additive only.
--
--  1. staff_set_access(uuid,text,text[],text[]): 'satride' joins the sections a Team save may name (its `allowed` list).
--     Until this runs, a save that ticks the section is refused by name. _staff_mod(text, boolean) needs nothing: a
--     section it does not map reads as itself (`else array[p_mod]`), and _staff_role_mods is left alone on purpose - no
--     role has the section by itself, only an account's own list (an admin has every section).
--  2. staff_sat_records(p_session): the one read the section's Requests stage makes per ride. For every account with a
--     booking on the ride that is not cancelled or removed: rides, the Saturday rides it was checked in on before this
--     ride's date (checked_in_at set, status active or done); given5 / missed5, over its last five places given on
--     Saturday rides before this one (approval approved, status not cancelled, removed or waitlist), how many there
--     were and how many it missed (status noshow, or noshow_at set); last, the date of its latest checked-in Saturday
--     ride. One statement, no loop. SECURITY DEFINER, stable (it writes nothing); a caller who is not staff gets an
--     empty list, and only `authenticated` may call it. It returns account ids and numbers, never a name or a phone.
--     A Saturday ride is read as staff_sat_marks reads it (event_kind community, ride_kind saturday or none), so rides
--     stored before ride_kind count too. Session dates are text: cast to date.
--
-- The app works before this runs: without the function the section shows no record numbers and says nothing.
--
-- Rollback:
--   begin;
--   drop function if exists public.staff_sat_records(text);
--   -- staff_set_access: take 'satride', out of its `allowed` array (pg_get_functiondef, replace, execute), only once no
--   -- staff row names it:  select user_id from staff where 'satride' = any(modules_view) or 'satride' = any(modules_edit);
--   delete from supabase_migrations.schema_migrations where version = '20261212010000';
--   commit;
--
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after (staff_set_access must stay as it was;
-- staff_sat_records must be SECURITY DEFINER).
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regprocedure('public.is_staff()') is null
     or to_regprocedure('public.staff_set_access(uuid,text,text[],text[])') is null
     or to_regprocedure('public._staff_mod(text,boolean)') is null then
    raise exception 'satride_section: is_staff, staff_set_access or _staff_mod is missing on this database';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries'
                   and column_name = 'noshow_at')
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries'
                   and column_name = 'checked_in_at') then
    raise exception 'satride_section: queue_entries.noshow_at or checked_in_at is missing on this database';
  end if;
end $pre$;

-- ── 1. the section 'satride' among the ones a Team save may name ───────────────────────────────
do $acc$
declare
  d text; c integer;
  a constant text := $a$allowed text[] := array['surveys','care','merch',$a$;
  b constant text := $b$allowed text[] := array['satride','surveys','care','merch',$b$;
begin
  d := pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure);
  if position(b in d) = 0 then
    c := (length(d) - length(replace(d, a, ''))) / length(a);
    if c <> 1 then
      raise exception 'satride_section: staff_set_access holds the anchor % time(s), expected 1; nothing changed', c;
    end if;
    d := replace(d, a, b);
    execute d;
  end if;
end $acc$;

-- ── 2. the riders' records, for the Requests stage ────────────────────────────────────────────
create or replace function public.staff_sat_records(p_session text)
returns jsonb
language sql stable security definer set search_path to 'public'
as $$
  with ride as (            -- the ride, for staff only: nobody else gets a row, so nobody else gets an answer
    select s.id, s.session_date::date as d
      from sessions s
     where s.id = p_session and coalesce(is_staff(), false)
  ), me as (                -- the accounts with a booking on it that is not cancelled or removed
    select distinct q.customer_id as cid
      from queue_entries q
      join ride r on r.id = q.session_id
     where q.customer_id is not null and coalesce(q.status, '') not in ('cancelled', 'removed')
  ), past as (              -- each one's bookings on Saturday rides before this ride's date
    select m.cid, q.session_id, s.session_date::date as d, q.status, q.approval, q.checked_in_at, q.noshow_at
      from me m
      join queue_entries q on q.customer_id = m.cid
      join sessions s on s.id = q.session_id
      cross join ride r
     where s.event_kind = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday'
       and s.session_date::date < r.d
  ), rode as (              -- the rides it was checked in on
    select p.cid, count(distinct p.session_id)::integer as rides, max(p.d) as last_d
      from past p
     where p.checked_in_at is not null and p.status in ('active', 'done')
     group by p.cid
  ), given as (             -- the places it was given, latest first
    select p.cid, p.status, p.noshow_at,
           row_number() over (partition by p.cid order by p.d desc, p.session_id desc) as rn
      from past p
     where p.approval = 'approved' and coalesce(p.status, '') not in ('cancelled', 'removed', 'waitlist')
  ), g5 as (                -- its last five: how many, and how many it missed
    select g.cid, count(*)::integer as given5,
           (count(*) filter (where g.status = 'noshow' or g.noshow_at is not null))::integer as missed5
      from given g
     where g.rn <= 5
     group by g.cid
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'c', m.cid,
           'rides', coalesce(ro.rides, 0),
           'given5', coalesce(g.given5, 0),
           'missed5', coalesce(g.missed5, 0),
           'last', to_char(ro.last_d, 'YYYY-MM-DD')) order by m.cid), '[]'::jsonb)
    from me m
    left join rode ro on ro.cid = m.cid
    left join g5 g on g.cid = m.cid
$$;
revoke all on function public.staff_sat_records(text) from public, anon;
grant execute on function public.staff_sat_records(text) to authenticated;
comment on function public.staff_sat_records(text) is
  'The Saturday ride section''s Requests stage (20261212010000): per account on the ride, its Saturday rides ridden, its last five places given and missed, and its last ride''s date. Staff only; ids and numbers, no names.';

-- ── checks ─────────────────────────────────────────────────────────────────────────────────────
do $post$
declare d text;
begin
  d := pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure);
  if d !~ 'allowed text\[\] := array\[[^]]*''satride''' then
    raise exception 'satride_section: staff_set_access does not allow satride after the patch';
  end if;
  if to_regprocedure('public.staff_sat_records(text)') is null
     or not (select prosecdef from pg_proc where oid = 'public.staff_sat_records(text)'::regprocedure) then
    raise exception 'satride_section: staff_sat_records is missing or not SECURITY DEFINER';
  end if;
  if has_function_privilege('anon', 'public.staff_sat_records(text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_sat_records(text)', 'execute') then
    raise exception 'satride_section: staff_sat_records has the wrong grants';
  end if;
end $post$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261212010000', 'satride_section')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- Check (read only):
-- select position('''satride''' in pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure)) > 0 as access_allows_satride,
--        (select prosecdef from pg_proc where oid = 'public.staff_sat_records(text)'::regprocedure) as records_definer,
--        has_function_privilege('anon', 'public.staff_sat_records(text)', 'execute') as anon_may_call_false,
--        has_function_privilege('authenticated', 'public.staff_sat_records(text)', 'execute') as authenticated_may_call,
--        (select public.staff_sat_records('no-such-session')) as empty_list,
--        (select name from supabase_migrations.schema_migrations where version = '20261212010000') as ledger;

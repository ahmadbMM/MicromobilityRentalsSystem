-- ============================================================================
-- 20261213210000_satride_leads_bikes
--
-- The Saturday ride section, round two (the owner's picks, 2026-12-13): ride leads per group, and bikes set aside the
-- evening before. Additive only. Riders never read any of it.
--
--  1. sat_ride_leads: who leads each ride group (beg / int) on one Saturday ride. A lead is a staff account (staff_uid),
--     a rider's account (customer_id) or a typed name (name alone); name always holds what the sheet prints. RLS on, no
--     policy, no grant: only the two functions below read or write it.
--  2. staff_sr3p_leads(p_session): the ride's leads, the staff accounts a lead may be picked from (id and the name Team
--     shows, never an email address), and the caller's own id (so a staff account that leads a group opens on it).
--     Staff who open the Saturday ride section or Bookings. STABLE: it writes nothing.
--  3. staff_sr3p_set_leads(p_session, p_group, p_leads): the group's leads replaced by the list given
--     ([{u: staff uuid} | {c: customer id} | {n: a name}], at most 8). Editors of the section or of Bookings.
--  4. staff_sr3p_set_aside(p_session, p_pairs): bikes set aside the evening before, as the desk's Reserve bike holds one
--     (queue_entries.assigned_bike_id on a booking still waiting, the bike itself left 'available'; staff_checkin claims
--     it at check-in). p_pairs = [{b: booking id, k: bike id or null}], at most 300. Only an approved booking of this
--     ride, still waiting and not on its own bike, changes; a bike given here leaves any other waiting booking of the
--     same ride first (a swap). Editors of the section or of Bookings. Returns {ok, set: [booking ids changed]}.
--
-- The riders-per-lead warning number is a business setting (staff_options 'biz', key sat_riders_per_lead, written by
-- staff_set_biz from Settings > Business); nothing here.
--
-- The app works before this runs: without staff_sr3p_leads the section shows no leads, no group balance and no
-- Set aside bikes, and says nothing.
--
-- Rollback:
--   begin;
--   drop function if exists public.staff_sr3p_set_aside(text, jsonb);
--   drop function if exists public.staff_sr3p_set_leads(text, text, jsonb);
--   drop function if exists public.staff_sr3p_leads(text);
--   drop table if exists public.sat_ride_leads;
--   delete from supabase_migrations.schema_migrations where version = '20261213210000';
--   commit;
--   (Bikes already set aside stay on their bookings as ordinary reservations; Release reserved bike clears one.)
--
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after (the three functions must be
-- SECURITY DEFINER).
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regprocedure('public.is_staff()') is null or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public._staff_mod(text,boolean)') is null then
    raise exception 'satride_leads_bikes: is_staff, is_admin or _staff_mod is missing on this database';
  end if;
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries'
        and column_name in ('assigned_bike_id', 'reserved', 'reserved_bike_no', 'to_reserve', 'approval', 'type_preference')) <> 6 then
    raise exception 'satride_leads_bikes: a queue_entries reservation column is missing on this database';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'staff'
                   and column_name = 'display_name') then
    raise exception 'satride_leads_bikes: staff.display_name is missing on this database';
  end if;
end $pre$;

-- ── 1. the leads ──────────────────────────────────────────────────────────────────────────────
create table if not exists public.sat_ride_leads (
  id bigint generated always as identity primary key,
  session_id text not null,
  grp text not null check (grp in ('beg', 'int')),
  pos smallint not null default 0,
  staff_uid uuid,
  customer_id text,
  name text not null check (length(btrim(name)) between 1 and 80),
  set_by uuid,
  set_at timestamptz not null default now()
);
create index if not exists sat_ride_leads_session on public.sat_ride_leads (session_id, grp, pos);
alter table public.sat_ride_leads enable row level security;
revoke all on public.sat_ride_leads from public, anon, authenticated;

-- ── 2. the read ───────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_sr3p_leads(p_session text)
returns jsonb
language plpgsql stable security definer set search_path to 'public', 'auth'
as $$
begin
  if not (is_admin() or _staff_mod('satride', false) or _staff_mod('queue', false)) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'me', auth.uid(),
    'leads', coalesce((select jsonb_agg(jsonb_build_object('g', l.grp, 'u', l.staff_uid, 'c', l.customer_id, 'n', l.name)
                                        order by l.grp, l.pos, l.id)
                         from sat_ride_leads l where l.session_id = p_session), '[]'::jsonb),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('u', s.user_id,
                                          'n', coalesce(nullif(btrim(s.display_name), ''), split_part(u.email::text, '@', 1), '—'))
                                        order by lower(coalesce(nullif(btrim(s.display_name), ''), u.email::text)))
                         from staff s left join auth.users u on u.id = s.user_id
                        where s.disabled_at is null and s.role is distinct from 'volunteer'), '[]'::jsonb));
end $$;
revoke execute on function public.staff_sr3p_leads(text) from public, anon;
grant execute on function public.staff_sr3p_leads(text) to authenticated;

-- ── 3. a group's leads, replaced ─────────────────────────────────────────────────────────────
create or replace function public.staff_sr3p_set_leads(p_session text, p_group text, p_leads jsonb)
returns jsonb
language plpgsql security definer set search_path to 'public', 'auth'
as $$
declare
  x jsonb; i integer := 0; v_uid uuid; v_cid text; v_name text; who text;
begin
  if not (is_admin() or _staff_mod('satride', true) or _staff_mod('queue', true)) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if p_group is null or p_group not in ('beg', 'int') then raise exception 'BAD_GROUP' using errcode = '22023'; end if;
  if p_leads is null or jsonb_typeof(p_leads) <> 'array' or jsonb_array_length(p_leads) > 8 then
    raise exception 'BAD_LEADS' using errcode = '22023';
  end if;
  if not exists (select 1 from sessions s where s.id = p_session and s.event_kind = 'community'
                   and coalesce(s.ride_kind, 'saturday') = 'saturday') then
    raise exception 'NOT_SATURDAY: % is not a Saturday ride', p_session using errcode = '22023';
  end if;
  delete from sat_ride_leads where session_id = p_session and grp = p_group;
  for x in select value from jsonb_array_elements(p_leads) loop
    v_uid := null; v_cid := null; v_name := null;
    if x ? 'u' and nullif(x ->> 'u', '') is not null then
      select s.user_id, coalesce(nullif(btrim(s.display_name), ''), split_part(u.email::text, '@', 1))
        into v_uid, v_name
        from staff s left join auth.users u on u.id = s.user_id
       where s.user_id::text = x ->> 'u' and s.disabled_at is null;
      if v_uid is null then continue; end if;
    elsif x ? 'c' and nullif(x ->> 'c', '') is not null then
      select c.id, c.name into v_cid, v_name from customers c where c.id::text = x ->> 'c';
      if v_cid is null then continue; end if;
    else
      v_name := nullif(btrim(regexp_replace(coalesce(x ->> 'n', ''), '\s+', ' ', 'g')), '');
      if v_name is null then continue; end if;
    end if;
    insert into sat_ride_leads (session_id, grp, pos, staff_uid, customer_id, name, set_by)
      values (p_session, p_group, i, v_uid, v_cid, left(coalesce(nullif(btrim(v_name), ''), '—'), 80), auth.uid());
    i := i + 1;
  end loop;
  select coalesce(nullif(btrim(s.display_name), ''), u.email) into who
    from staff s left join auth.users u on u.id = s.user_id where s.user_id = auth.uid();
  insert into staff_actions (at, action, who, device, view, user_id)
    values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            left('Ride leads (' || p_group || ') for ' || p_session || ': ' || i, 300),
            left(coalesce(who, 'staff'), 80), 'server', 'satride', auth.uid());
  return jsonb_build_object('ok', true, 'n', i);
end $$;
revoke execute on function public.staff_sr3p_set_leads(text, text, jsonb) from public, anon;
grant execute on function public.staff_sr3p_set_leads(text, text, jsonb) to authenticated;

-- ── 4. bikes set aside ───────────────────────────────────────────────────────────────────────
create or replace function public.staff_sr3p_set_aside(p_session text, p_pairs jsonb)
returns jsonb
language plpgsql security definer set search_path to 'public', 'auth'
as $$
declare
  x jsonb; v_b text; v_k text; done text[] := '{}'; n integer; who text;
begin
  if not (is_admin() or _staff_mod('satride', true) or _staff_mod('queue', true)) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if p_pairs is null or jsonb_typeof(p_pairs) <> 'array' or jsonb_array_length(p_pairs) > 300 then
    raise exception 'BAD_PAIRS' using errcode = '22023';
  end if;
  if not exists (select 1 from sessions s where s.id = p_session and s.event_kind = 'community'
                   and coalesce(s.ride_kind, 'saturday') = 'saturday') then
    raise exception 'NOT_SATURDAY: % is not a Saturday ride', p_session using errcode = '22023';
  end if;
  for x in select value from jsonb_array_elements(p_pairs) loop
    v_b := nullif(x ->> 'b', '');
    v_k := nullif(x ->> 'k', '');
    if v_b is null then continue; end if;
    if v_k is not null and not exists (select 1 from bikes b where b.id = v_k
                                         and coalesce(b.status, '') not in ('retired', 'missing', 'sold')) then
      continue;
    end if;
    if v_k is not null then  -- a bike moves: off any other booking of this ride still waiting for it
      update queue_entries q set assigned_bike_id = null
       where q.session_id = p_session and q.id <> v_b and q.assigned_bike_id = v_k and q.status in ('waiting', 'waitlist');
    end if;
    update queue_entries q
       set assigned_bike_id = v_k,
           reserved = false, reserved_bike_no = null,
           to_reserve = case when v_k is null then q.to_reserve else false end
     where q.id = v_b and q.session_id = p_session and q.status = 'waiting' and q.approval = 'approved'
       and coalesce(q.type_preference, '') <> 'Own'
       and (q.assigned_bike_id is distinct from v_k or coalesce(q.reserved, false));
    get diagnostics n = row_count;
    if n > 0 then done := done || v_b; end if;
  end loop;
  if array_length(done, 1) is not null then
    select coalesce(nullif(btrim(s.display_name), ''), u.email) into who
      from staff s left join auth.users u on u.id = s.user_id where s.user_id = auth.uid();
    insert into staff_actions (at, action, who, device, view, user_id)
      values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
              left('Bikes set aside for ' || p_session || ': ' || array_length(done, 1), 300),
              left(coalesce(who, 'staff'), 80), 'server', 'satride', auth.uid());
  end if;
  return jsonb_build_object('ok', true, 'set', to_jsonb(done));
end $$;
revoke execute on function public.staff_sr3p_set_aside(text, jsonb) from public, anon;
grant execute on function public.staff_sr3p_set_aside(text, jsonb) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261213210000', 'satride_leads_bikes')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select p.proname, p.prosecdef, has_function_privilege('anon', p.oid, 'execute') anon_exec,
--        has_function_privilege('authenticated', p.oid, 'execute') auth_exec
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname in ('staff_sr3p_leads', 'staff_sr3p_set_leads', 'staff_sr3p_set_aside')
--  order by 1;
-- select relrowsecurity, has_table_privilege('authenticated', 'public.sat_ride_leads', 'select') auth_select
--   from pg_class where oid = 'public.sat_ride_leads'::regclass;

-- ============================================================================
-- The Bike crew role (the user, 2026-12-22: "i would like to create a new role to give for bike handling staff
-- accounts"; picks on the study page 2026-12-24: package B, enforced in the database, each person their own login,
-- today and the next 7 days, a Team page choice, only sessions with bikes), 2026-12-24.
--
-- A staff account (role 'bikecrew', label "Bike crew") that hands bikes out, takes them back, swaps them, gets the
-- fleet ready and reports what is broken. It sees riders by first name, booking number, bike type, height, waiver and
-- staff note; no contact details, age, nationality, tags, money actions, booking changes or other sections.
--
-- How the database holds it:
--  1. staff_invite and staff_set_access take 'bikecrew' (rebuilt from the live definitions, prod = staging md5 checked
--     2026-12-24). Its section lists are the database's own ({queue, inventory} to read, nothing to change) and it is
--     always first-names-only (staff.pii_min true; switching the account to another role turns that off again).
--  2. _staff_role_mods: 'bikecrew' -> {queue, inventory}. _staff_cap: no capability at all.
--  3. _staff_is_bikecrew(): the caller is an active Bike crew account.
--  4. _pgrst_pre_request: a Bike crew account's every REST request is refused (BIKE_CREW_ONLY) unless it reads the staff
--     list (the sign-in reads its own row there) or is a call to
--     one of _bikecrew_rpcs(): its sign-in functions and the bikecrew_* functions below. No table, view or other
--     function answers it: not the bookings, accounts, tills or the wallet, read or write. The first-names-only rule
--     (PII_MIN) is unchanged for every other account.
--  5. The bikecrew_* functions (SECURITY DEFINER), each refusing anyone else (BIKE_CREW_ONLY):
--       bikecrew_board(p_session)   the bike sessions of today and the next 7 days, and one session's bookings
--                                   (first name only), held bikes and what each rider rides
--       bikecrew_fleet()            every bike not retired: number, name, type, size, status, tag, who has it (first
--                                   name and booking number), open reports. No prices, costs or serial numbers.
--       bikecrew_give(booking, bike)    a bike to a checked-in rider, or a swap mid-ride (the desk's staff_swap_bike)
--       bikecrew_return(booking, cond, note, photo)  the desk's staff_return; damaged files a bike report too
--       bikecrew_status(bike, to)   available -> maintenance or missing, missing -> available (found). Back from
--                                   maintenance stays the mechanic's.
--       bikecrew_report(bike, fault, note, photo)    an open bike report for Workshop > Bike reports
--       bikecrew_undo()             this account's own last action, within 5 minutes, while nothing has moved since
--     Each acts only on a bike session (not a swim, run, yoga, workshop... session: the app's KIND_TRAITS bike:false
--     kinds) dated yesterday to 7 days ahead (yesterday: a ride that ends after midnight).
--  6. staff_return lets the call through for a Bike crew account only from inside bikecrew_return (the transaction's
--     mm.bikecrew_call flag, which no client can set: set_config is not reachable through PostgREST and the
--     pre-request refuses every other function to this account). One line changed, the rest is the live text.
--  7. bikecrew_log: every action with who did it (and what Undo needs); a line in staff_actions too, so History shows
--     it. Admins read the log.
--
-- Rollback: move every Bike crew account to another role first; re-run staff_invite, staff_set_access, _staff_cap,
--   _staff_role_mods, _pgrst_pre_request and staff_return from their definitions before this file (20261111180500 and
--   the live text); drop the bikecrew_* functions, _bikecrew_rpcs(), _bikecrew_session_ok(text), _bikecrew_call(),
--   _staff_is_bikecrew() and table bikecrew_log.
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- ── 3 (first: the others use it). Is the caller a Bike crew account ─────────────────────────────
create or replace function public._staff_is_bikecrew()
 returns boolean
 language sql
 stable security definer
 set search_path = public
as $function$
  select exists(select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null and s.role = 'bikecrew')
$function$;
revoke all on function public._staff_is_bikecrew() from public, anon;
grant execute on function public._staff_is_bikecrew() to authenticated;

-- Inside a bikecrew_* function (the transaction's own flag; see 6).
create or replace function public._bikecrew_call()
 returns boolean
 language sql
 stable security definer
 set search_path = public
as $function$
  select coalesce(current_setting('mm.bikecrew_call', true), '') = '1' and public._staff_is_bikecrew()
$function$;
revoke all on function public._bikecrew_call() from public, anon;
grant execute on function public._bikecrew_call() to authenticated;

-- ── 1. The role in the two ways an account gets one ──────────────────────────────────────────
do $mig$
declare d text; n text;
begin
  -- staff_invite: the role list, and the lists and first-names-only switch it writes
  d := pg_get_functiondef('public.staff_invite(text,text,text,text)'::regprocedure);
  if position('''volunteer'', ''door'', ''bikecrew'')' in d) = 0 then
    n := replace(d, $a$'owner', 'volunteer', 'door') then$a$, $a$'owner', 'volunteer', 'door', 'bikecrew') then$a$);
    if n = d then raise exception 'staff_invite: role list not found'; end if;
    d := n;
    n := replace(d,
      $a$  insert into staff (user_id, role, must_change_pwd, display_name, volunteer_session, modules_view, modules_edit)
    values (v_uid, p_role, true, v_name, case when p_role = 'volunteer' then _volunteer_next() end,
            case when p_role = 'door' then array['queue']::text[] end,
            case when p_role = 'door' then '{}'::text[] end);$a$,
      $a$  -- a Bike crew account reads Bookings and the fleet, changes no section and sees first names only (20261224150000)
  insert into staff (user_id, role, must_change_pwd, display_name, volunteer_session, modules_view, modules_edit, pii_min)
    values (v_uid, p_role, true, v_name, case when p_role = 'volunteer' then _volunteer_next() end,
            case when p_role = 'door' then array['queue']::text[] when p_role = 'bikecrew' then array['queue','inventory']::text[] end,
            case when p_role in ('door', 'bikecrew') then '{}'::text[] end,
            p_role = 'bikecrew');$a$);
    if n = d then raise exception 'staff_invite: staff insert not found'; end if;
    execute n;
  end if;

  -- staff_set_access
  d := pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure);
  if position('''bikecrew''' in d) = 0 then
    n := replace(d, $a$'owner', 'volunteer', 'door') then$a$, $a$'owner', 'volunteer', 'door', 'bikecrew') then$a$);
    if n = d then raise exception 'staff_set_access: role list not found'; end if;
    d := n;
    n := replace(d,
      $a$         modules_view = case when p_role = 'volunteer' then '{}'::text[] when p_role = 'door' then array['queue']::text[] else p_view end,
         modules_edit = case when p_role in ('volunteer', 'door') then '{}'::text[] else p_edit end,$a$,
      $a$         modules_view = case when p_role = 'volunteer' then '{}'::text[] when p_role = 'door' then array['queue']::text[]
                             when p_role = 'bikecrew' then array['queue','inventory']::text[] else p_view end,
         modules_edit = case when p_role in ('volunteer', 'door', 'bikecrew') then '{}'::text[] else p_edit end,
         -- a Bike crew account always sees first names only; leaving the role lifts that again (20261224150000)
         pii_min = case when p_role = 'bikecrew' then true when role = 'bikecrew' then false else pii_min end,$a$);
    if n = d then raise exception 'staff_set_access: list update not found'; end if;
    execute n;
  end if;

  -- staff_return: a Bike crew account through bikecrew_return only
  d := pg_get_functiondef('public.staff_return(text,text,text,uuid,text)'::regprocedure);
  if position('_bikecrew_call()' in d) = 0 then
    n := replace(d, $a$  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY'$a$,
                    $a$  if not (_staff_mod('queue', true) or _bikecrew_call()) then raise exception 'STAFF_ONLY'$a$);
    if n = d then raise exception 'staff_return: the Bookings edit check not found'; end if;
    execute n;
  end if;
end $mig$;

-- ── 2. A role's sections; no capability ──────────────────────────────────────────────────────
create or replace function public._staff_role_mods(p_role text)
 returns text[]
 language sql
 immutable
 set search_path = public
as $function$
  select case coalesce(p_role, '')
    when 'admin' then array['surveys','care','merch','queue','dashboard','cashier','inventory','workshop','customers','community','ambassadors','vendors','fnb','website','catalog','messages','analytics','history','team','volunteers']
    when 'manager' then array['surveys','care','merch','dashboard','queue','cashier','inventory','workshop','customers','community','volunteers','messages','vendors','fnb','analytics','history']
    when 'leader' then array['queue']
    when 'mechanic' then array['inventory','workshop']
    when 'cashier' then array['cashier','inventory']
    when 'owner' then array['surveys','care','merch','dashboard','queue','cashier','inventory','workshop','customers','community','volunteers','analytics','history','messages','vendors','fnb','website','team']
    when 'volunteer' then array[]::text[]
    when 'door' then array['queue']  -- the scan screen: the day's bookings (20261111180500)
    when 'bikecrew' then array['queue','inventory']  -- the bike crew screen: bookings and the fleet (20261224150000)
    else array['queue','cashier','workshop']  -- frontdesk (DESK_TABS), and an unknown role as on the page
  end
$function$;
revoke all on function public._staff_role_mods(text) from public, anon;
grant execute on function public._staff_role_mods(text) to authenticated;

create or replace function public._staff_cap(p_cap text)
 returns boolean
 language sql
 stable security definer
 set search_path = public
as $function$
  select exists(
    select 1 from staff s
     where s.user_id = auth.uid() and s.disabled_at is null
       and s.role is distinct from 'volunteer'  -- can_refund and can_see_costs default to true (20261105090000)
       and s.role is distinct from 'door'  -- a Door account only checks riders in (20261111180500)
       and s.role is distinct from 'bikecrew'  -- a Bike crew account only handles bikes (20261224150000)
       and not (s.role = 'owner' and p_cap = 'can_refund')  /* the Owner role only looks: no refund, ticked or not (bh10) */
       and (s.role = 'admin'
            or (case when jsonb_typeof(s.caps -> p_cap) = 'boolean' then (s.caps ->> p_cap)::boolean
                     else p_cap in ('can_refund', 'can_see_costs') end
                -- an action's own hours (20261213210000)
                and _acc_open(s.access_hours, 'act', case p_cap when 'can_refund' then 'refund' when 'can_export' then 'export'
                                                               when 'can_undo' then 'undo' end))))
$function$;
revoke all on function public._staff_cap(text) from public, anon;
grant execute on function public._staff_cap(text) to authenticated;

-- ── 4. What a Bike crew account may call; everything else is refused before it runs ──────────
create or replace function public._bikecrew_rpcs()
 returns text[]
 language sql
 immutable
 set search_path = public
as $function$
  select array[
    -- signing in, the account's own settings and password, the staff shell's two modes
    'staff_my_settings', 'staff_my_prefs', 'staff_mark_pwd_changed', 'staff_last_seen', 'staff_sign_in_methods',
    'staff_passkeys', 'staff_passkey_remove', 'staff_store_mode', 'staff_market_mode',
    -- the bike crew's own
    'bikecrew_board', 'bikecrew_fleet', 'bikecrew_give', 'bikecrew_return', 'bikecrew_status', 'bikecrew_report',
    'bikecrew_undo']
$function$;
revoke all on function public._bikecrew_rpcs() from public, anon;
grant execute on function public._bikecrew_rpcs() to authenticated;

create or replace function public._pgrst_pre_request()
 returns void
 language plpgsql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_path text := coalesce(current_setting('request.path', true), '');
  v_fn text;
begin
  if auth.uid() is null then return; end if;
  -- A Bike crew account (20261224150000): its own functions only, no table or view, read or write.
  if public._staff_is_bikecrew() then
    v_fn := case when v_path like '/rpc/%' then split_part(substr(v_path, 6), '?', 1) end;
    if v_fn = any(public._bikecrew_rpcs()) then return; end if;
    -- the sign-in reads the account's own staff row (its role, the forced password change): reading staff only
    if v_path = '/staff' and coalesce(current_setting('request.method', true), '') in ('GET', 'HEAD') then return; end if;
    raise exception 'BIKE_CREW_ONLY' using errcode = '42501', detail = coalesce(v_fn, v_path);
  end if;
  if v_path not like '/rpc/%' then return; end if;
  if not public._staff_pii_min() then return; end if;
  v_fn := split_part(substr(v_path, 6), '?', 1);
  if v_fn = any(public._pii_min_rpcs()) then return; end if;
  raise exception 'PII_MIN' using errcode = '42501', detail = v_fn;
end $function$;
-- PostgREST runs it for every request (pgrst.db_pre_request on the authenticator role): as before, no grant change.

-- ── 5. The bike sessions a Bike crew account works on ────────────────────────────────────────
-- A bike session dated yesterday to 7 days ahead (Riyadh days), not cancelled, deleted or a draft. The kinds with no
-- bike are the app's KIND_TRAITS bike:false rows (community kinds); every other session has bikes.
create or replace function public._bikecrew_session_ok(p_session text)
 returns boolean
 language sql
 stable security definer
 set search_path = public
as $function$
  select exists(
    select 1 from sessions s
     where s.id = p_session
       and coalesce(s.status, '') not in ('deleted', 'cancelled') and s.cancelled_at is null and not coalesce(s.draft, false)
       and nullif(left(coalesce(s.session_date, s.id), 10), '') ~ '^\d{4}-\d{2}-\d{2}$'
       and left(coalesce(s.session_date, s.id), 10)::date
           between (now() at time zone 'Asia/Riyadh')::date - 1 and (now() at time zone 'Asia/Riyadh')::date + 7
       and not (coalesce(s.event_kind, '') = 'community'
                and coalesce(s.ride_kind, '') in ('fri','swim','workshop','event','runher','vlap','arena','defe5k','blood',
                                                  'yoga','farm','ktri','t100r','paint','ktbus')))
$function$;
revoke all on function public._bikecrew_session_ok(text) from public, anon;
grant execute on function public._bikecrew_session_ok(text) to authenticated;

-- ── 7. The log ───────────────────────────────────────────────────────────────────────────────
create table if not exists public.bikecrew_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid not null,
  by_name text,
  kind text not null check (kind in ('give', 'return', 'status', 'report', 'undo')),
  booking_id text,
  bike_id text,
  data jsonb not null default '{}'::jsonb,
  undone_at timestamptz
);
create index if not exists bikecrew_log_user_at on public.bikecrew_log (user_id, at desc);
alter table public.bikecrew_log enable row level security;
drop policy if exists "bikecrew log admin read" on public.bikecrew_log;
create policy "bikecrew log admin read" on public.bikecrew_log for select to authenticated using ((select is_admin()));
revoke all on public.bikecrew_log from anon;
revoke insert, update, delete on public.bikecrew_log from authenticated;
grant select on public.bikecrew_log to authenticated;

-- One action: the crew log line and the History line. Returns the log id.
create or replace function public._bikecrew_note(p_kind text, p_booking text, p_bike text, p_data jsonb, p_action text)
 returns bigint
 language plpgsql
 security definer
 set search_path = public
as $function$
declare v_by text := (select left(nullif(btrim(s.display_name), ''), 60) from staff s where s.user_id = auth.uid()); v_id bigint;
begin
  insert into bikecrew_log (user_id, by_name, kind, booking_id, bike_id, data)
    values (auth.uid(), v_by, p_kind, p_booking, p_bike, coalesce(p_data, '{}'::jsonb)) returning id into v_id;
  insert into staff_actions (at, action, who, device, view, user_id, kind, entity, entity_id, via)
    values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), left('Bike crew: ' || p_action, 300),
            left(coalesce(v_by, 'Bike crew'), 80), 'server', 'bikecrew', auth.uid(), 'bikecrew_' || p_kind,
            case when p_booking is not null then 'booking' else 'bike' end, coalesce(p_booking, p_bike), 'bikecrew');
  return v_id;
end $function$;
revoke all on function public._bikecrew_note(text, text, text, jsonb, text) from public, anon, authenticated;

-- The gate every bikecrew_* function starts with.
create or replace function public._bikecrew_gate()
 returns void
 language plpgsql
 stable security definer
 set search_path = public
as $function$
begin
  if not (public.is_staff() and public._staff_is_bikecrew()) then
    raise exception 'BIKE_CREW_ONLY' using errcode = '42501';
  end if;
end $function$;
revoke all on function public._bikecrew_gate() from public, anon, authenticated;

-- A bike's short label for the History line: its number, else its name.
create or replace function public._bikecrew_bike_label(p_bike text)
 returns text
 language sql
 stable security definer
 set search_path = public
as $function$
  select coalesce((select coalesce('bike ' || b.bike_number::text, b.name, b.id) from bikes b where b.id = p_bike), p_bike)
$function$;
revoke all on function public._bikecrew_bike_label(text) from public, anon, authenticated;

-- The open bikes of a booking (the assignments, else the legacy pointer).
create or replace function public._bikecrew_open_bikes(p_booking text)
 returns text[]
 language sql
 stable security definer
 set search_path = public
as $function$
  select coalesce(array_agg(distinct a.bike_id order by a.bike_id), '{}'::text[])
    from bike_assignments a where a.booking_id = p_booking and a.returned_at is null
$function$;
revoke all on function public._bikecrew_open_bikes(text) from public, anon, authenticated;

-- ── 5. The board: the sessions, and one session's riders ─────────────────────────────────────
create or replace function public.bikecrew_board(p_session text default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path = public
as $function$
declare v_today date := (now() at time zone 'Asia/Riyadh')::date; v_sess jsonb; v_rows jsonb := '[]'::jsonb;
begin
  perform public._bikecrew_gate();
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'session_date', left(coalesce(s.session_date, s.id), 10), 'day', s.day, 'title', s.title,
           'title_ar', s.title_ar, 'event_kind', s.event_kind, 'ride_kind', s.ride_kind, 'status', s.status,
           'location', s.location, 'bike_slots', s.bike_slots, 'closed_types', s.closed_types)
         order by left(coalesce(s.session_date, s.id), 10), s.day, s.id), '[]'::jsonb)
    into v_sess
    from sessions s
   where left(coalesce(s.session_date, s.id), 10) ~ '^\d{4}-\d{2}-\d{2}$'
     and left(coalesce(s.session_date, s.id), 10)::date between v_today and v_today + 7
     and public._bikecrew_session_ok(s.id);
  if p_session is not null and public._bikecrew_session_ok(p_session) then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', e.id, 'queue_num', e.queue_num, 'name', public._first_name(e.name), 'status', e.status,
             'type_preference', e.type_preference, 'size', e.size, 'height', e.height, 'group_id', e.group_id,
             'waiver', e.waiver_at is not null, 'desk_note', left(e.desk_note, 300), 'checked_in_at', e.checked_in_at,
             'checked_out_at', e.checked_out_at, 'assigned_bike_id', e.assigned_bike_id, 'to_reserve', coalesce(e.to_reserve, false),
             'reserved', coalesce(e.reserved, false), 'reserved_bike_no', e.reserved_bike_no,
             'bikes', public._bikecrew_open_bikes(e.id),
             -- still to pay at the desk (no amount): a crew return leaves it to them
             'owes', not coalesce(e.paid, false) and coalesce(e.type_preference, '') not in ('Own', 'None')
                     and coalesce(e.price, 0) > coalesce(e.wallet_paid, 0))
           order by e.queue_num nulls last, e.id), '[]'::jsonb)
      into v_rows
      from queue_entries e
     where e.session_id = p_session and e.status in ('waiting', 'active', 'done');
  end if;
  return jsonb_build_object('today', to_char(v_today, 'YYYY-MM-DD'), 'sessions', v_sess, 'session', p_session, 'rows', v_rows);
end $function$;
revoke all on function public.bikecrew_board(text) from public, anon;
grant execute on function public.bikecrew_board(text) to authenticated;

create or replace function public.bikecrew_fleet()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path = public
as $function$
begin
  perform public._bikecrew_gate();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', b.id, 'name', b.name, 'bike_number', b.bike_number, 'type', b.type, 'counts_as', b.counts_as,
             'size', b.size, 'status', b.status, 'color_names', b.color_names, 'colors', b.colors, 'location', b.location,
             'frame_type', b.frame_type, 'wheel_size', b.wheel_size, 'tag_uid', b.tag_uid,
             'off_floor_why', b.off_floor_why, 'check_due_why', b.check_due_why,
             'holder', (select jsonb_build_object('booking', e.id, 'num', e.queue_num, 'name', public._first_name(e.name),
                                                  'session', e.session_id, 'since', a.assigned_at)
                          from bike_assignments a join queue_entries e on e.id = a.booking_id
                         where a.bike_id = b.id and a.returned_at is null order by a.assigned_at desc limit 1),
             'reports', (select count(*) from bike_reports r where r.bike_id = b.id and r.status = 'open'))
           order by b.bike_number nulls last, b.name)
      from bikes b where coalesce(b.status, '') <> 'retired'), '[]'::jsonb);
end $function$;
revoke all on function public.bikecrew_fleet() from public, anon;
grant execute on function public.bikecrew_fleet() to authenticated;

-- ── 5. Give a bike (or swap one) ─────────────────────────────────────────────────────────────
create or replace function public.bikecrew_give(p_booking text, p_bike text)
 returns jsonb
 language plpgsql
 security definer
 set search_path = public
as $function$
declare q queue_entries%rowtype; v_prev text[]; v_res jsonb; v_log bigint;
begin
  perform public._bikecrew_gate();
  select * into q from queue_entries where id = p_booking for update;
  if not found then raise exception 'BOOKING_NOT_FOUND: no booking %', p_booking; end if;
  if not public._bikecrew_session_ok(q.session_id) then raise exception 'BIKE_CREW_SESSION' using errcode = '42501'; end if;
  if q.status <> 'active' then
    raise exception 'BAD_BOOKING_STATE: #% is %, not checked in', coalesce(q.queue_num::text, q.id), q.status;
  end if;
  if q.waiver_at is null then raise exception 'BIKE_CREW_NO_WAIVER' using errcode = '42501'; end if;
  v_prev := public._bikecrew_open_bikes(q.id);
  perform set_config('mm.bikecrew_call', '1', true);
  v_res := public.staff_swap_bike(q.id, p_bike);
  perform set_config('mm.bikecrew_call', '', true);
  if coalesce((v_res ->> 'noop')::boolean, false) then return v_res; end if;
  v_log := public._bikecrew_note('give', q.id, p_bike,
             jsonb_build_object('prev', to_jsonb(v_prev), 'assignment', v_res -> 'assignment_id'),
             case when cardinality(v_prev) > 0 then 'swapped #' || coalesce(q.queue_num::text, q.id) || ' to ' else 'gave #' || coalesce(q.queue_num::text, q.id) || ' ' end
             || public._bikecrew_bike_label(p_bike));
  return v_res || jsonb_build_object('log', v_log, 'swap', cardinality(v_prev) > 0);
end $function$;
revoke all on function public.bikecrew_give(text, text) from public, anon;
grant execute on function public.bikecrew_give(text, text) to authenticated;

-- ── 5. Take a bike back ──────────────────────────────────────────────────────────────────────
create or replace function public.bikecrew_return(p_booking text, p_condition text, p_note text default null, p_photo text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path = public
as $function$
declare q queue_entries%rowtype; v_bikes text[]; v_res jsonb; v_rep bigint[] := '{}'; v_id bigint; b text; v_log bigint;
        v_note text := nullif(left(btrim(coalesce(p_note, '')), 240), '');
begin
  perform public._bikecrew_gate();
  if p_condition not in ('ok', 'needs_check', 'damaged') then raise exception 'BAD_CONDITION' using errcode = '22023'; end if;
  if p_photo is not null and (p_photo !~ '^https://' or char_length(p_photo) > 600) then raise exception 'BAD_PHOTO' using errcode = '22023'; end if;
  select * into q from queue_entries where id = p_booking for update;
  if not found then raise exception 'BOOKING_NOT_FOUND: no booking %', p_booking; end if;
  if not public._bikecrew_session_ok(q.session_id) then raise exception 'BIKE_CREW_SESSION' using errcode = '42501'; end if;
  v_bikes := public._bikecrew_open_bikes(q.id);
  perform set_config('mm.bikecrew_call', '1', true);
  v_res := public.staff_return(q.id, p_condition, v_note, null, null);
  perform set_config('mm.bikecrew_call', '', true);
  if coalesce((v_res ->> 'noop')::boolean, false) then return v_res; end if;
  -- damaged: one open report per bike for Workshop, as the desk's return files it
  if p_condition = 'damaged' then
    foreach b in array v_bikes loop
      insert into bike_reports (bike_id, booking_id, customer_id, session_id, fault, note, photo)
        values (b, q.id, q.customer_id, q.session_id, 'other', left('Return: damaged' || coalesce(' · ' || v_note, ''), 300), p_photo)
        returning id into v_id;
      v_rep := v_rep || v_id;
    end loop;
  end if;
  v_log := public._bikecrew_note('return', q.id, v_bikes[1],
             jsonb_build_object('bikes', to_jsonb(v_bikes), 'condition', p_condition, 'reports', to_jsonb(v_rep),
                                'bike_status', v_res ->> 'bike_status'),
             'took back #' || coalesce(q.queue_num::text, q.id) || ' (' || p_condition || ')');
  return v_res || jsonb_build_object('log', v_log, 'owes', not coalesce(q.paid, false));
end $function$;
revoke all on function public.bikecrew_return(text, text, text, text) from public, anon;
grant execute on function public.bikecrew_return(text, text, text, text) to authenticated;

-- ── 5. A bike's status ───────────────────────────────────────────────────────────────────────
create or replace function public.bikecrew_status(p_bike text, p_to text)
 returns jsonb
 language plpgsql
 security definer
 set search_path = public
as $function$
declare b bikes%rowtype; v_log bigint; v_day text := to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD');
begin
  perform public._bikecrew_gate();
  select * into b from bikes where id = p_bike for update;
  if not found then raise exception 'BIKE_NOT_FOUND: no bike %', p_bike; end if;
  if not ((b.status = 'available' and p_to in ('maintenance', 'missing')) or (b.status = 'missing' and p_to = 'available')) then
    raise exception 'BIKE_CREW_STATUS: % to %', b.status, p_to using errcode = '42501';
  end if;
  update bikes set status = p_to, retired_date = case when p_to = 'available' then null else v_day end where id = b.id;
  v_log := public._bikecrew_note('status', null, b.id,
             jsonb_build_object('from', b.status, 'to', p_to, 'retired_date', b.retired_date),
             public._bikecrew_bike_label(b.id) || ': ' || case p_to when 'available' then 'found' else p_to end);
  return jsonb_build_object('ok', true, 'status', p_to, 'log', v_log);
end $function$;
revoke all on function public.bikecrew_status(text, text) from public, anon;
grant execute on function public.bikecrew_status(text, text) to authenticated;

-- ── 5. A bike report ─────────────────────────────────────────────────────────────────────────
create or replace function public.bikecrew_report(p_bike text, p_fault text, p_note text default null, p_photo text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path = public
as $function$
declare v_id bigint; v_log bigint; v_note text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
begin
  perform public._bikecrew_gate();
  if not exists (select 1 from bikes where id = p_bike) then raise exception 'BIKE_NOT_FOUND: no bike %', p_bike; end if;
  if p_fault is null or p_fault not in ('brakes', 'gears', 'tyre', 'chain', 'saddle', 'lights', 'other') then
    raise exception 'BAD_FAULT' using errcode = '22023';
  end if;
  if p_fault = 'other' and v_note is null then raise exception 'BIKE_CREW_NOTE' using errcode = '22023'; end if;
  if p_photo is not null and (p_photo !~ '^https://' or char_length(p_photo) > 600) then raise exception 'BAD_PHOTO' using errcode = '22023'; end if;
  insert into bike_reports (bike_id, fault, note, photo) values (p_bike, p_fault, v_note, p_photo) returning id into v_id;
  v_log := public._bikecrew_note('report', null, p_bike, jsonb_build_object('report', v_id, 'fault', p_fault),
             'reported ' || public._bikecrew_bike_label(p_bike) || ' (' || p_fault || ')');
  return jsonb_build_object('ok', true, 'report', v_id, 'log', v_log);
end $function$;
revoke all on function public.bikecrew_report(text, text, text, text) from public, anon;
grant execute on function public.bikecrew_report(text, text, text, text) to authenticated;

-- ── 5. Undo this account's own last action (5 minutes, nothing moved since) ──────────────────
create or replace function public.bikecrew_undo()
 returns jsonb
 language plpgsql
 security definer
 set search_path = public
as $function$
declare l bikecrew_log%rowtype; q queue_entries%rowtype; bk bikes%rowtype; b text; v_bikes text[]; v_status text; n int;
begin
  perform public._bikecrew_gate();
  select * into l from bikecrew_log
   where user_id = auth.uid() and kind <> 'undo' and undone_at is null and at > now() - interval '5 minutes'
   order by at desc, id desc limit 1 for update;
  if not found then raise exception 'BIKE_CREW_NO_UNDO' using errcode = 'P0002'; end if;
  -- only the very last action: an older one under a newer one stays
  if exists (select 1 from bikecrew_log x where x.user_id = auth.uid() and x.id > l.id and x.kind <> 'undo' and x.undone_at is null) then
    raise exception 'BIKE_CREW_NO_UNDO' using errcode = 'P0002';
  end if;

  if l.kind = 'give' then
    select * into q from queue_entries where id = l.booking_id for update;
    if not found or q.status <> 'active' or not exists (
         select 1 from bike_assignments a where a.id = (l.data ->> 'assignment')::uuid and a.returned_at is null) then
      raise exception 'BIKE_CREW_MOVED' using errcode = 'P0001';
    end if;
    if jsonb_array_length(coalesce(l.data -> 'prev', '[]'::jsonb)) = 1 then
      -- a swap: the rider gets the bike they had back (staff_swap_bike lets it off check for its own rider)
      perform set_config('mm.bikecrew_call', '1', true);
      perform public.staff_swap_bike(q.id, l.data -> 'prev' ->> 0);
      perform set_config('mm.bikecrew_call', '', true);
    elsif jsonb_array_length(coalesce(l.data -> 'prev', '[]'::jsonb)) = 0 then
      -- a first bike: taken off again as if never given
      perform 1 from bikes where id = l.bike_id for update;
      delete from bike_assignments where id = (l.data ->> 'assignment')::uuid;
      update bikes set status = 'available' where id = l.bike_id and status = 'in-use';
      update queue_entries set assigned_bike_id = null where id = q.id and assigned_bike_id = l.bike_id;
    else
      raise exception 'BIKE_CREW_MOVED' using errcode = 'P0001';
    end if;

  elsif l.kind = 'return' then
    select * into q from queue_entries where id = l.booking_id for update;
    if not found or q.status <> 'done' then raise exception 'BIKE_CREW_MOVED' using errcode = 'P0001'; end if;
    v_bikes := array(select jsonb_array_elements_text(coalesce(l.data -> 'bikes', '[]'::jsonb)));
    v_status := l.data ->> 'bike_status';
    foreach b in array v_bikes loop
      select * into bk from bikes where id = b for update;
      -- a bike handed to someone else, or moved on, since: the return stays
      if not found or bk.status is distinct from v_status
         or exists (select 1 from bike_assignments a where a.bike_id = b and a.returned_at is null) then
        raise exception 'BIKE_CREW_MOVED' using errcode = 'P0001';
      end if;
    end loop;
    foreach b in array v_bikes loop
      update bikes set status = 'available' where id = b and status = 'check';  -- bikes_check_hold: off check first
      update bikes set status = 'in-use', retired_date = case when v_status = 'maintenance' then null else retired_date end where id = b;
    end loop;
    update bike_assignments set returned_at = null, returned_by = null, return_condition = null, return_notes = null
     where booking_id = q.id and bike_id = any(v_bikes)
       and returned_at = (select max(a.returned_at) from bike_assignments a where a.booking_id = q.id);
    update queue_entries set status = 'active', checked_out_at = null, checked_out_by = null where id = q.id;
    delete from bike_reports where status = 'open'
       and id in (select jsonb_array_elements_text(coalesce(l.data -> 'reports', '[]'::jsonb))::bigint);

  elsif l.kind = 'status' then
    select * into bk from bikes where id = l.bike_id for update;
    if not found or bk.status is distinct from (l.data ->> 'to') then raise exception 'BIKE_CREW_MOVED' using errcode = 'P0001'; end if;
    update bikes set status = l.data ->> 'from', retired_date = l.data ->> 'retired_date' where id = bk.id;

  elsif l.kind = 'report' then
    delete from bike_reports where id = (l.data ->> 'report')::bigint and status = 'open';
    get diagnostics n = row_count;
    if n = 0 then raise exception 'BIKE_CREW_MOVED' using errcode = 'P0001'; end if;
  end if;

  update bikecrew_log set undone_at = now() where id = l.id;
  perform public._bikecrew_note('undo', l.booking_id, l.bike_id, jsonb_build_object('of', l.id, 'kind', l.kind),
            'undid ' || l.kind || coalesce(' of #' || (select queue_num::text from queue_entries where id = l.booking_id), '')
            || coalesce(' (' || public._bikecrew_bike_label(l.bike_id) || ')', ''));
  return jsonb_build_object('ok', true, 'undone', l.kind, 'booking', l.booking_id, 'bike', l.bike_id);
end $function$;
revoke all on function public.bikecrew_undo() from public, anon;
grant execute on function public.bikecrew_undo() to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261224150000', 'bike_crew_role')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select proname from pg_proc where proname like 'bikecrew_%' or proname in ('_staff_is_bikecrew','_bikecrew_rpcs','_bikecrew_session_ok','_bikecrew_call') order by 1;
-- select position('_bikecrew_call()' in pg_get_functiondef('public.staff_return(text,text,text,uuid,text)'::regprocedure)) > 0 as return_ok,
--        position('''bikecrew''' in pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure)) > 0 as access_ok,
--        position('''bikecrew''' in pg_get_functiondef('public.staff_invite(text,text,text,text)'::regprocedure)) > 0 as invite_ok,
--        position('BIKE_CREW_ONLY' in pg_get_functiondef('public._pgrst_pre_request()'::regprocedure)) > 0 as pre_ok;

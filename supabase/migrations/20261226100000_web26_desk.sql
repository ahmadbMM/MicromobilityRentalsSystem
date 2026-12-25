-- ============================================================================
-- 20261226100000_web26_desk.sql   (both databases: staging, then production)
--
-- The database half of three picked enhancement packages: the till, incidents, the desk and bike care.
--
-- staff-ops-1  A difference over a set amount. Settings > Business `till_tol` (SAR; empty = no rule, the default, so
--              nothing changes until an admin fills it in). A till closed by anyone but an admin with more than that
--              between the count and the expected cash is refused, {ok:false, reason:'OVER'}, unless it carries a note
--              AND a manager's PIN approval (p_op, p_approval, as the money moves take it: _mgr_token). Every refused
--              count is kept in till_counts. The answer never says the expected figure. till_sessions.over_by names who
--              signed. _till_stamp holds a direct write of the close to the same rule (TILL_OVER).
-- staff-ops-2  Cash out of an open drawer or into it: table till_moves (to the safe, a pay-out, more float), written
--              only by till_move_add (Sales edit rights; an open till; a pay-out needs its reason, and over till_tol a
--              manager's PIN: MANAGER_REQUIRED). _till_expected counts them, and takes them out of what the day's
--              earlier tills left with. With no moves every figure is as before.
-- staff-ops-3  The count by notes and coins: till_counts.denoms, till_sessions.denoms (till_close p_denoms).
-- staff-ops-4  An incident followed up: booking_incidents.severity (Safety feedback's own values), photo, status
--              (new / followed / closed), action_taken, reviewed_by, reviewed_name, closed_at; written by
--              staff_incident_review (admins). Incidents recorded before this file count as closed: nobody is asked to
--              go back over them, and no row is rewritten.
-- staff-ops-5  An incident with no booking: booking_id may be empty when session_id is set; the kinds near_miss and
--              hazard; rider_name then holds who, as typed. The Bike crew records one through bikecrew_incident only (it
--              still reads no incident), on the bike sessions its screen shows.
-- rental-industry-2  bike_assignments.out_photo: the picture taken when the bike was handed out. The Bike crew's goes
--              through bikecrew_hand_photo, which also answers the bike types Settings asks a picture for
--              (biz.hand_photo_types).
-- rental-industry-4  bike_costs: what a bike cost and when it was bought. Admins read and write it, nobody else.
--
-- Live texts patched in place (the newest file that wrote each):
--   _till_expected(uuid,boolean), till_close(uuid,numeric,numeric,text,text,boolean)   20261225200000
--   _till_stamp()                                                                      20261119000700
--   _bikecrew_rpcs()                                                                   20261224150000, 20261224230000
-- Rebuilt whole: _booking_incidents_stamp() (only 20261111180300 ever wrote it).
-- till_close gains p_op, p_approval and p_denoms, last, each with a default: the old signature is dropped, a call without
-- them is answered as before.
--
-- Roll back: the reverse replace of each patch (drop till_close's new signature first); drop the functions
--   till_move_add, _till_moves_net, _till_tol, _till_over, _mgr_name, staff_incident_review, bikecrew_incident,
--   bikecrew_hand_photo; _booking_incidents_stamp from 20261111180300. The columns and the two tables may stay.
-- Idempotent.
-- ============================================================================
begin;
set local lock_timeout = '5s';

drop function if exists pg_temp._w26_rep(text, text, text, text, int);
create function pg_temp._w26_rep(p_fn text, d text, p_old text, p_new text, p_times int default 1)
returns text language plpgsql as $h$
declare n int := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
begin
  if n <> p_times then
    raise exception 'web26_desk: % holds the old text % times, expected %: %', p_fn, n, p_times, left(btrim(p_old), 90);
  end if;
  return replace(d, p_old, p_new);
end $h$;

-- ── 1. The till: columns, the moves' table, the rule's helpers ─────────────────────────────────────────────────
alter table public.till_sessions add column if not exists denoms jsonb;
alter table public.till_sessions add column if not exists over_by text;
alter table public.till_counts   add column if not exists denoms jsonb;
alter table public.till_sessions drop constraint if exists till_sessions_denoms_ok;
alter table public.till_sessions add constraint till_sessions_denoms_ok
  check (denoms is null or (jsonb_typeof(denoms) = 'object' and length(denoms::text) <= 400));
alter table public.till_counts drop constraint if exists till_counts_denoms_ok;
alter table public.till_counts add constraint till_counts_denoms_ok
  check (denoms is null or (jsonb_typeof(denoms) = 'object' and length(denoms::text) <= 400));

create table if not exists public.till_moves (
  id           uuid primary key default gen_random_uuid(),
  till_id      uuid not null references public.till_sessions(id) on delete cascade,
  kind         text not null check (kind in ('drop', 'payout', 'float_add')),
  amount       numeric(10,2) not null check (amount > 0 and amount <= 1000000),
  reason       text check (reason is null or length(reason) <= 300),
  by_id        uuid,
  by_name      text check (by_name is null or length(by_name) <= 60),
  approved_by  text check (approved_by is null or length(approved_by) <= 120),
  at           timestamptz not null default now()
);
create index if not exists till_moves_till on public.till_moves (till_id, at);
alter table public.till_moves enable row level security;
revoke all on public.till_moves from anon, authenticated;
grant select on public.till_moves to authenticated;
drop policy if exists "till moves read" on public.till_moves;
create policy "till moves read" on public.till_moves
  for select to authenticated using ((select public._staff_mod('cashier', false)));
comment on table public.till_moves is
  'Cash taken out of an open till (drop: to the safe, payout) or added to it (float_add); till_move_add alone writes it (20261226100000).';

-- What the moves of a till add to its drawer (less than 0: more went out than in).
create or replace function public._till_moves_net(p_till uuid)
 returns numeric
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(sum(case when m.kind = 'float_add' then m.amount else -m.amount end), 0) from till_moves m where m.till_id = p_till
$function$;
revoke all on function public._till_moves_net(uuid) from public, anon, authenticated;

-- Settings > Business till_tol: null = no rule.
create or replace function public._till_tol()
 returns numeric
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when jsonb_typeof(o.items -> 'till_tol') = 'number' and (o.items ->> 'till_tol')::numeric >= 0 then (o.items ->> 'till_tol')::numeric end
    from staff_options o where o.key = 'biz'
$function$;
revoke all on function public._till_tol() from public, anon, authenticated;

-- Whether a count is further from the expected cash than the rule allows, for the account asking (never for an admin, nor
-- with no account: cron). _till_stamp runs as the caller, so staff may run it; it says no figure.
create or replace function public._till_over(p_counted numeric, p_expected numeric)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select auth.uid() is not null and not coalesce(public.is_admin(), false)
     and coalesce(abs(coalesce(p_counted, 0) - coalesce(p_expected, 0)) > public._till_tol(), false)
$function$;
revoke all on function public._till_over(numeric, numeric) from public, anon;
grant execute on function public._till_over(numeric, numeric) to authenticated;

-- The approver a manager's PIN approval belongs to, when it stands (_mgr_token), else null.
create or replace function public._mgr_name(p_approval text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select left(a.op_name, 120) from pin_approvals a where public._mgr_token(p_approval) and a.token = p_approval and a.user_id = auth.uid() limit 1
$function$;
revoke all on function public._mgr_name(text) from public, anon, authenticated;

create or replace function public.till_move_add(p_till uuid, p_kind text, p_amount numeric, p_reason text default null,
  p_by_name text default null, p_id uuid default null, p_op text default null, p_approval text default null)
 returns jsonb
 language plpgsql
 volatile security definer
 set search_path to 'public'
as $function$
declare t till_sessions%rowtype; m till_moves%rowtype; v_why text := nullif(btrim(coalesce(p_reason, '')), ''); v_by text;
begin
  if not coalesce((select public._staff_mod('cashier', true)), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('drop', 'payout', 'float_add') or p_amount is null or round(p_amount, 2) <= 0 or p_amount > 1000000
     or (p_kind = 'payout' and v_why is null) then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  select * into t from till_sessions where id = p_till for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  -- the same move sent again (its answer was lost)
  if p_id is not null then
    select * into m from till_moves where id = p_id;
    if found then
      if m.till_id <> p_till then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
      return jsonb_build_object('ok', true, 'row', to_jsonb(m));
    end if;
  end if;
  if t.closed_at is not null then return jsonb_build_object('ok', false, 'reason', 'CLOSED'); end if;
  if p_kind = 'payout' and public._till_over(p_amount, 0) then
    v_by := public._mgr_name(p_approval);
    if v_by is null then raise exception 'MANAGER_REQUIRED' using errcode = '42501'; end if;
  end if;
  insert into till_moves (id, till_id, kind, amount, reason, by_id, by_name, approved_by)
  values (coalesce(p_id, gen_random_uuid()), p_till, p_kind, round(p_amount, 2), left(v_why, 300), auth.uid(),
          nullif(left(btrim(coalesce(p_by_name, '')), 60), ''), v_by)
  returning * into m;
  return jsonb_build_object('ok', true, 'row', to_jsonb(m));
end $function$;
revoke all on function public.till_move_add(uuid, text, numeric, text, text, uuid, text, text) from public, anon;
grant execute on function public.till_move_add(uuid, text, numeric, text, text, uuid, text, text) to authenticated;

-- ── 2. The expected cash counts the moves; the close holds the rule ────────────────────────────────────────────
do $t$
declare d text;
begin
  d := pg_get_functiondef('public._till_expected(uuid,boolean)'::regprocedure);
  if position('_till_moves_net(' in d) = 0 then
    d := pg_temp._w26_rep('_till_expected', d, 'coalesce(x.expected_cash, 0) - coalesce(x.float, 0)',
                          'coalesce(x.expected_cash, 0) - coalesce(x.float, 0) - public._till_moves_net(x.id)');
    d := pg_temp._w26_rep('_till_expected', d, 'cash := round(coalesce(t.float, 0) + k_cash + v_dep, 2);',
                          'cash := round(coalesce(t.float, 0) + k_cash + v_dep + public._till_moves_net(t.id), 2);');
    execute d;
  end if;

  d := pg_get_functiondef('public._till_stamp()'::regprocedure);
  if position('_till_over(' in d) = 0 then
    d := pg_temp._w26_rep('_till_stamp', d, 'into new.expected_cash, new.card_expected from public._till_expected(old.id) x;',
$n$into new.expected_cash, new.card_expected from public._till_expected(old.id) x;
        if public._till_over(new.counted_cash, new.expected_cash) then raise exception 'TILL_OVER' using errcode = '42501'; end if;$n$);
    execute d;
  end if;

  if to_regprocedure('public.till_close(uuid,numeric,numeric,text,text,boolean,text,text,jsonb)') is null then
    d := pg_get_functiondef('public.till_close(uuid,numeric,numeric,text,text,boolean)'::regprocedure);
    d := pg_temp._w26_rep('till_close', d, 'p_night boolean DEFAULT false)',
                          'p_night boolean DEFAULT false, p_op text DEFAULT NULL::text, p_approval text DEFAULT NULL::text, p_denoms jsonb DEFAULT NULL::jsonb)');
    d := pg_temp._w26_rep('till_close', d, 'declare t till_sessions%rowtype;', 'declare v_by text; v_den jsonb; t till_sessions%rowtype;');
    d := pg_temp._w26_rep('till_close', d, 'from public._till_expected(p_id, coalesce(p_night, false)) e;',
$n$from public._till_expected(p_id, coalesce(p_night, false)) e;
  v_den := case when jsonb_typeof(p_denoms) = 'object' and length(p_denoms::text) <= 400 then p_denoms end;
  -- over what Settings allows (till_tol, 20261226100000): the reason and a manager's PIN, or the count is kept and refused
  if public._till_over(round(p_counted, 2), x.cash) then
    v_by := public._mgr_name(p_approval);
    if v_by is null or btrim(coalesce(p_notes, '')) = '' then
      if not exists (select 1 from till_counts k where k.till_id = p_id and k.counted_cash = round(p_counted, 2) and k.at > now() - interval '30 minutes') then
        insert into till_counts (till_id, counted_cash, counted_by_name, note, night, denoms)
        values (p_id, round(p_counted, 2), nullif(left(btrim(coalesce(p_by_name, '')), 60), ''), left(btrim(coalesce(p_notes, '')), 300),
                coalesce(p_night, false), v_den);
      end if;
      return jsonb_build_object('ok', false, 'reason', 'OVER');
    end if;
  end if;$n$);
    d := pg_temp._w26_rep('till_close', d, 'set night = coalesce(p_night, false) and session_id is null,',
                          'set denoms = v_den, over_by = v_by, night = coalesce(p_night, false) and session_id is null,');
    drop function public.till_close(uuid, numeric, numeric, text, text, boolean);
    execute d;
  end if;
  drop function if exists public.till_close(uuid, numeric, numeric, text, text, boolean);
end $t$;
revoke all on function public.till_close(uuid, numeric, numeric, text, text, boolean, text, text, jsonb) from public, anon;
grant execute on function public.till_close(uuid, numeric, numeric, text, text, boolean, text, text, jsonb) to authenticated;

-- ── 3. Incidents: the follow-up, and one with no booking ───────────────────────────────────────────────────────
alter table public.booking_incidents add column if not exists severity text;
alter table public.booking_incidents add column if not exists photo text;
alter table public.booking_incidents add column if not exists status text not null default 'closed'; -- the rows there now
alter table public.booking_incidents alter column status set default 'new';                          -- every one from here on
alter table public.booking_incidents add column if not exists action_taken text;
alter table public.booking_incidents add column if not exists reviewed_by uuid;
alter table public.booking_incidents add column if not exists reviewed_name text;
alter table public.booking_incidents add column if not exists closed_at timestamptz;
alter table public.booking_incidents alter column booking_id drop not null;
alter table public.booking_incidents drop constraint if exists booking_incidents_kind_check;
alter table public.booking_incidents add constraint booking_incidents_kind_check
  check (kind in ('near_miss', 'hazard', 'fall', 'injury', 'first_aid', 'em_called', 'bike_damage', 'other'));
alter table public.booking_incidents drop constraint if exists booking_incidents_web26_ok;
alter table public.booking_incidents add constraint booking_incidents_web26_ok check (
  (booking_id is not null or session_id is not null)
  and (severity is null or severity in ('minor', 'first_aid', 'clinic', 'hospital'))
  and status in ('new', 'followed', 'closed')
  and (photo is null or (photo ~ '^https://' and length(photo) <= 600))
  and (action_taken is null or length(action_taken) <= 1000)
  and (reviewed_name is null or length(reviewed_name) <= 120));
create index if not exists booking_incidents_open on public.booking_incidents (happened_at desc) where status <> 'closed';

create or replace function public._booking_incidents_stamp()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare q record;
begin
  if new.booking_id is not null then
    select e.session_id, e.customer_id, e.name into q from queue_entries e where e.id = new.booking_id;
    if not found then
      raise exception 'That booking is no longer there.' using errcode = 'P0001';
    end if;
    new.session_id := q.session_id;
    new.customer_id := q.customer_id;
    new.rider_name := left(q.name, 120);
  else
    -- on the session itself (20261226100000): who, as typed, and no account
    if not exists (select 1 from sessions s where s.id = new.session_id) then
      raise exception 'That session is no longer there.' using errcode = 'P0001';
    end if;
    new.customer_id := null;
    new.rider_name := nullif(left(btrim(coalesce(new.rider_name, '')), 120), '');
  end if;
  new.created_at := now();
  new.happened_at := coalesce(new.happened_at, now());
  if new.happened_at > now() + interval '10 minutes' then
    raise exception 'The time of an incident cannot be in the future.' using errcode = 'P0001';
  end if;
  new.note := nullif(btrim(coalesce(new.note, '')), '');
  -- the follow-up is staff_incident_review's
  new.status := 'new'; new.action_taken := null; new.reviewed_by := null; new.reviewed_name := null; new.closed_at := null;
  new.author_id := auth.uid();
  new.author_name := left(coalesce(
    (select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()),
    auth.jwt() ->> 'email',
    'staff'), 120);
  return new;
end $function$;
revoke all on function public._booking_incidents_stamp() from public, anon, authenticated;

create or replace function public.staff_incident_review(p_id bigint, p_status text, p_action text)
 returns jsonb
 language plpgsql
 volatile security definer
 set search_path to 'public'
as $function$
declare r booking_incidents%rowtype; v_act text := nullif(left(btrim(coalesce(p_action, '')), 1000), '');
begin
  if not coalesce(public.is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('followed', 'closed') or v_act is null then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  update booking_incidents
     set status = p_status, action_taken = v_act, reviewed_by = auth.uid(),
         reviewed_name = left(coalesce((select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()), auth.jwt() ->> 'email', 'staff'), 120),
         closed_at = case when p_status = 'closed' then coalesce(closed_at, now()) end
   where id = p_id returning * into r;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object('ok', true, 'row', to_jsonb(r));
end $function$;
revoke all on function public.staff_incident_review(bigint, text, text) from public, anon;
grant execute on function public.staff_incident_review(bigint, text, text) to authenticated;

-- ── 4. The bike handed out: its picture, and what the bike cost ────────────────────────────────────────────────
alter table public.bike_assignments add column if not exists out_photo text;
alter table public.bike_assignments drop constraint if exists bike_assignments_out_photo_ok;
alter table public.bike_assignments add constraint bike_assignments_out_photo_ok
  check (out_photo is null or (out_photo ~ '^https://' and length(out_photo) <= 600));

create table if not exists public.bike_costs (
  bike_id     text primary key references public.bikes(id) on delete cascade,
  price       numeric(10,2) check (price is null or (price >= 0 and price <= 1000000)),
  bought_on   date,
  updated_at  timestamptz not null default now()
);
alter table public.bike_costs enable row level security;
revoke all on public.bike_costs from anon, authenticated;
grant select, insert, update, delete on public.bike_costs to authenticated;
drop policy if exists "bike costs admin" on public.bike_costs;
create policy "bike costs admin" on public.bike_costs
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
comment on table public.bike_costs is 'What a bike cost and when it was bought: admins only (20261226100000).';

-- ── 5. The Bike crew's two (both databases have the role since 20261224150000) ─────────────────────────────────
do $b$
declare d text;
begin
  if to_regprocedure('public._bikecrew_rpcs()') is null then
    raise notice 'web26_desk: no Bike crew role here; its two functions are left out';
    return;
  end if;
  execute $f$
create or replace function public.bikecrew_incident(p_session text default null, p_kind text default null, p_severity text default null,
  p_who text default null, p_note text default null)
 returns jsonb
 language plpgsql
 volatile security definer
 set search_path to 'public'
as $function$
declare v_id bigint;
begin
  perform public._bikecrew_gate();
  if p_kind is null then return jsonb_build_object('ok', false, 'reason', 'KIND'); end if;   -- the screen asking whether it is here
  if not coalesce(public._bikecrew_session_ok(p_session), false) then raise exception 'BIKE_CREW_SESSION' using errcode = '42501'; end if;
  insert into booking_incidents (session_id, kind, severity, rider_name, note)
  values (p_session, p_kind, p_severity, left(p_who, 120), left(p_note, 1000)) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $function$
  $f$;
  execute $f$
create or replace function public.bikecrew_hand_photo(p_booking text default null, p_photo text default null)
 returns jsonb
 language plpgsql
 volatile security definer
 set search_path to 'public'
as $function$
declare n int; v_types jsonb; v_biz jsonb;
begin
  perform public._bikecrew_gate();
  if p_booking is null then   -- the bike types Settings asks a picture for, and the wait's two limits
    select o.items into v_biz from staff_options o where o.key = 'biz';
    if jsonb_typeof(v_biz) = 'array' then v_biz := v_biz -> 0; end if;
    v_types := case when jsonb_typeof(v_biz -> 'hand_photo_types') = 'array' then v_biz -> 'hand_photo_types' end;
    return jsonb_build_object('ok', true, 'types', coalesce(v_types, '[]'::jsonb),
      'warn', case when jsonb_typeof(v_biz -> 'co_warn_min') = 'number' then v_biz -> 'co_warn_min' end,
      'late', case when jsonb_typeof(v_biz -> 'co_late_min') = 'number' then v_biz -> 'co_late_min' end);
  end if;
  if p_photo is null or p_photo !~ '^https://' or length(p_photo) > 600 then raise exception 'BAD_PHOTO' using errcode = '22023'; end if;
  if not exists (select 1 from queue_entries q where q.id = p_booking and public._bikecrew_session_ok(q.session_id)) then
    raise exception 'BIKE_CREW_SESSION' using errcode = '42501';
  end if;
  update bike_assignments set out_photo = p_photo where booking_id = p_booking and returned_at is null;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0, 'n', n);
end $function$
  $f$;
  execute 'revoke all on function public.bikecrew_incident(text, text, text, text, text) from public, anon';
  execute 'grant execute on function public.bikecrew_incident(text, text, text, text, text) to authenticated';
  execute 'revoke all on function public.bikecrew_hand_photo(text, text) from public, anon';
  execute 'grant execute on function public.bikecrew_hand_photo(text, text) to authenticated';
  d := pg_get_functiondef('public._bikecrew_rpcs()'::regprocedure);
  if position('bikecrew_incident' in d) = 0 then
    execute pg_temp._w26_rep('_bikecrew_rpcs', d, '''bikecrew_report'',', '''bikecrew_report'', ''bikecrew_incident'', ''bikecrew_hand_photo'',');
  end if;
end $b$;

-- ── Checks ─────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['public._till_expected(uuid,boolean)', 'public._till_moves_net(uuid)', 'public._till_tol()',
      'public._till_over(numeric,numeric)', 'public._mgr_name(text)', 'public._booking_incidents_stamp()',
      'public.till_close(uuid,numeric,numeric,text,text,boolean,text,text,jsonb)',
      'public.till_move_add(uuid,text,numeric,text,text,uuid,text,text)', 'public.staff_incident_review(bigint,text,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception 'web26_desk: % is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') then raise exception 'web26_desk: anon may run %', f; end if;
  end loop;
  foreach f in array array['public._till_moves_net(uuid)', 'public._till_tol()', 'public._mgr_name(text)'] loop
    if has_function_privilege('authenticated', f, 'execute') then raise exception 'web26_desk: a client may run %', f; end if;
  end loop;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'till_close') <> 1 then
    raise exception 'web26_desk: more than one till_close';
  end if;
end $chk$;

drop function pg_temp._w26_rep(text, text, text, text, int);

insert into supabase_migrations.schema_migrations (version, name)
values ('20261226100000', 'web26_desk')
on conflict do nothing;

commit;

notify pgrst, 'reload schema';

-- check: select to_regclass('public.till_moves') is not null as till_moves, to_regclass('public.bike_costs') is not null as bike_costs,
--               to_regprocedure('public.staff_incident_review(bigint,text,text)') is not null as incidents,
--               (select version from supabase_migrations.schema_migrations where version = '20261226100000') as ledger;

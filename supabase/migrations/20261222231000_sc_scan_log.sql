-- ============================================================================
-- How the desk does, measured (scanning and check-in round, M01 / M02 / M04, 2026-12-22). For PROD and STAGING.
--
--  1. staff_actions.via / staff_actions.secs (new): a check-in line says how the rider was reached - cam (the camera),
--     gun (a scanner gun), search, row (a tap on the roster), bulk, express, door, walkin - and the seconds from opening
--     the booking to Confirm, taken on the device (null where there was no drawer: bulk, Express, the door). The action
--     text stays as it was. authenticated holds table-level INSERT on staff_actions, so the new columns need no grant.
--  2. scan_log (new): a scan that went nowhere, one row each, with nothing about the rider: when, the device, the staff
--     account, the reason (not_found, other_day, refused, cancelled, noshow, done, already_in, camera_error, reader_error,
--     not_ours, other), the ride the desk was on and the milliseconds from the read to the answer. No policy: only the
--     two functions below read or write it.
--  3. staff_scan_log_add(p_device, p_rows) (new): the device's queue (cq_scl), sent in batches of up to 100; a row sent
--     twice (its client id) goes in once. Staff only, never the volunteer role. Returns the rows taken.
--  4. staff_desk_report(p_session) (new): a ride's check-ins by way in ({v, n, med}: the median seconds) - the latest
--     line of each rider still checked in, an undone line left out - and its failed scans by reason ({r, n}). Bookings'
--     view right (_staff_mod('queue')).
--  5. Both functions join the first-names-only desk's list (_pii_min_rpcs): neither returns a name or a number.
--
-- The page works without this migration: logAction drops via/secs after the first refusal, the scan queue is let go
-- when staff_scan_log_add is missing, and the desk report shows the device's own lines.
--
-- Rollback: drop function if exists public.staff_desk_report(text);
--           drop function if exists public.staff_scan_log_add(text, jsonb);
--           drop table if exists public.scan_log;
--           alter table public.staff_actions drop constraint if exists staff_actions_via_secs,
--             drop column if exists via, drop column if exists secs;
--           remove both names from _pii_min_rpcs().
-- Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

alter table public.staff_actions add column if not exists via text;
alter table public.staff_actions add column if not exists secs integer;

do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'staff_actions_via_secs' and conrelid = 'public.staff_actions'::regclass) then
    alter table public.staff_actions add constraint staff_actions_via_secs
      check ((via is null or length(via) <= 12) and (secs is null or secs between 0 and 86400));
  end if;
end $c$;

comment on column public.staff_actions.via is
  'How a check-in was made: cam, gun, search, row, bulk, express, door, walkin (20261222231000).';
comment on column public.staff_actions.secs is
  'Seconds from opening the booking to its check-in, on the device (20261222231000).';

create table if not exists public.scan_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  at_server  timestamptz not null default now(),
  device     text,
  staff      uuid default auth.uid(),
  reason     text not null,
  session_id text,
  ms         integer,
  client_id  text,
  constraint scan_log_reason check (reason in ('not_found', 'other_day', 'refused', 'cancelled', 'noshow', 'done',
    'already_in', 'camera_error', 'reader_error', 'not_ours', 'other')),
  constraint scan_log_len check ((device is null or length(device) <= 40) and (session_id is null or length(session_id) <= 80)
    and (client_id is null or length(client_id) <= 40) and (ms is null or ms between 0 and 600000))
);
comment on table public.scan_log is
  'Failed scans per device, nothing about the rider (20261222231000): written by staff_scan_log_add, read by staff_desk_report.';
create unique index if not exists scan_log_client_key on public.scan_log (client_id) where client_id is not null;
create index if not exists scan_log_session_idx on public.scan_log (session_id, at);
alter table public.scan_log enable row level security;
revoke all on table public.scan_log from public, anon, authenticated;

create or replace function public.staff_scan_log_add(p_device text, p_rows jsonb)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
-- (20261222231000)
declare n integer;
begin
  if not coalesce(is_staff(), false)
     or exists (select 1 from staff s where s.user_id = auth.uid() and s.role = 'volunteer') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 100 then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'rows';
  end if;
  insert into scan_log (at, device, staff, reason, session_id, ms, client_id)
  select greatest(least(coalesce((x ->> 'at')::timestamptz, now()), now()), now() - interval '30 days'),
         left(nullif(btrim(p_device), ''), 40), auth.uid(), x ->> 'reason', left(nullif(x ->> 'session_id', ''), 80),
         case when (x ->> 'ms') ~ '^\d{1,9}$' then least((x ->> 'ms')::bigint, 600000)::integer end,
         left(nullif(x ->> 'c', ''), 40)
    from jsonb_array_elements(p_rows) x
   where jsonb_typeof(x) = 'object'
     and x ->> 'reason' in ('not_found', 'other_day', 'refused', 'cancelled', 'noshow', 'done',
                            'already_in', 'camera_error', 'reader_error', 'not_ours', 'other')
  on conflict (client_id) where client_id is not null do nothing;
  get diagnostics n = row_count;
  return n;
end $function$;
revoke execute on function public.staff_scan_log_add(text, jsonb) from public, anon;
grant  execute on function public.staff_scan_log_add(text, jsonb) to authenticated;

create or replace function public.staff_desk_report(p_session text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
-- (20261222231000)
declare v jsonb;
begin
  if not coalesce(_staff_mod('queue'), false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  with ids as (
    select q.id::text as id from queue_entries q
     where q.session_id = p_session and q.status in ('active', 'done')
  ), lines as (
    select distinct on (a.entity_id) a.entity_id, coalesce(a.via, '?') as via, a.secs
      from staff_actions a join ids on ids.id = a.entity_id
     where a.kind = 'checkin' and a.entity = 'booking'
       and (a.client_id is null or a.client_id not like 'u:%')
       and not (a.client_id is not null and exists (select 1 from staff_actions u where u.client_id = 'u:' || a.client_id))
     order by a.entity_id, a.at desc
  )
  select jsonb_build_object(
    'ways', coalesce((select jsonb_agg(jsonb_build_object('v', w.via, 'n', w.n, 'med', w.med) order by w.n desc)
                        from (select via, count(*) as n, round(percentile_cont(0.5) within group (order by secs))::integer as med
                                from lines group by via) w), '[]'::jsonb),
    'fails', coalesce((select jsonb_agg(jsonb_build_object('r', f.reason, 'n', f.n) order by f.n desc)
                         from (select reason, count(*) as n from scan_log where session_id = p_session group by reason) f), '[]'::jsonb))
    into v;
  return v;
end $function$;
revoke execute on function public.staff_desk_report(text) from public, anon;
grant  execute on function public.staff_desk_report(text) to authenticated;

-- The first-names-only desk may call both (neither returns a name or a number).
do $do$
declare d text;
begin
  d := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
  if position('staff_scan_log_add' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, $a$'staff_bulk_checkin',$a$, ''))) / length($a$'staff_bulk_checkin',$a$) <> 1 then
    raise exception 'anchor not found exactly once in _pii_min_rpcs';
  end if;
  d := replace(d, $a$'staff_bulk_checkin',$a$, $b$'staff_bulk_checkin', 'staff_scan_log_add', 'staff_desk_report',$b$);
  execute d;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222231000', 'sc_scan_log') on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (one row, every value true):
-- select
--   exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'staff_actions' and column_name = 'via') as col_via,
--   exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'staff_actions' and column_name = 'secs') as col_secs,
--   (select relrowsecurity from pg_class where oid = 'public.scan_log'::regclass) as log_rls,
--   not has_table_privilege('authenticated', 'public.scan_log', 'select') as log_closed,
--   (select prosecdef from pg_proc where oid = 'public.staff_scan_log_add(text,jsonb)'::regprocedure) as add_definer,
--   (select prosecdef from pg_proc where oid = 'public.staff_desk_report(text)'::regprocedure) as rep_definer,
--   not has_function_privilege('anon', 'public.staff_scan_log_add(text,jsonb)', 'execute') as no_anon,
--   'staff_scan_log_add' = any(public._pii_min_rpcs()) and 'staff_desk_report' = any(public._pii_min_rpcs()) as desk,
--   exists (select 1 from supabase_migrations.schema_migrations where version = '20261222231000') as ledger;

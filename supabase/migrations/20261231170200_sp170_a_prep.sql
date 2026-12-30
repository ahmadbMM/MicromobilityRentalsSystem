-- ============================================================================
-- 20261231170200_sp170_a_prep
--
-- The front desk, 31 December 2026: a rider reads and agrees to the waiver on their own phone from a code the check-in
-- shows; an incident keeps the place on the track where it happened, and what is known later is written on it later; the
-- bike crew ticks the bikes that stand outside on the same list as the desk.
--
--   public.desk_waiver_codes   One row per code shown at the desk: the code's SHA-256 (never the code), the booking, its
--                              session, a mark of the rider's name, who showed it, and until when (15 minutes). No role of
--                              the API reads or writes it.
--   staff_waiver_code          Makes a code for ONE booking that has no waiver yet (Bookings' edit right). A blood donation
--                              has two texts, one of them for visitors, so it stays on the desk's device ('bad').
--   waiver_open, waiver_accept The two functions behind the waiver's own page (/#wv=) also take a desk code. The page says
--                              the first name and the session, nothing else. Agreeing stamps that one booking (and the audit
--                              log says it was the rider's own phone); a booking with a waiver opens no code, so each works
--                              once. Every other code is answered exactly as before.
--   booking_incidents.spot_x, spot_y   The place, as two shares (0 to 1) of the drawn circuit. Empty: not said.
--   staff_incident_save, bikecrew_incident_save   Record an incident from its kind and place, and add the rest (how serious,
--                              a note, a photo, who, when) to it later: the one who recorded it, or an admin, until it is closed.
--   bikecrew_prep              The night's "these stand outside" ticks (session_checks, list 'open', keys prep:<type>|<size>:<n>)
--                              for the bike crew, whose account reaches no table. The desk writes the same rows itself.
--
-- Safe before or after the app: until this is applied the code's button says the database update is waited for, and an
-- incident is recorded with the form of before.
--
-- Rollback: put waiver_open, waiver_accept, _pii_min_rpcs and _bikecrew_rpcs back without the lines added here; drop the
--           functions named above and _desk_waiver_*, _incident_save. The table and the two columns may stay.
-- Idempotent: safe to re-run.
-- ============================================================================
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main

begin;
set local lock_timeout = '5s';

-- ── 1. A code for one booking's waiver ───────────────────────────────────────────────────────────
create table if not exists public.desk_waiver_codes (
  code_hash   text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  entry_id    text not null references public.queue_entries(id) on update cascade on delete cascade,
  session_id  text not null,
  name_mark   text not null,
  made_by     uuid,
  made_at     timestamptz not null default now(),
  ends_at     timestamptz not null,
  used_at     timestamptz
);
create index if not exists desk_waiver_codes_entry on public.desk_waiver_codes (entry_id, made_at);
comment on table public.desk_waiver_codes is 'Waiver codes shown at the desk, hashed (20261231170200); reached only through staff_waiver_code, waiver_open and waiver_accept';
alter table public.desk_waiver_codes enable row level security;
revoke all on public.desk_waiver_codes from public, anon, authenticated;

create or replace function public.staff_waiver_code(p_entry_id text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare q record; k text; h text; v_day date; v_end timestamptz := now() + interval '15 minutes';
begin
  if not coalesce(_staff_mod('queue', true), false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select e.id, e.name, e.status, e.session_id, e.session_date, e.waiver_version, s.event_kind, s.ride_kind, s.cancelled_at
    into q from queue_entries e join sessions s on s.id = e.session_id where e.id = p_entry_id for update of e;
  if not found or q.status not in ('waiting', 'waitlist', 'active') or q.cancelled_at is not null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if coalesce(q.waiver_version, '') <> '' then return jsonb_build_object('ok', true, 'done', true); end if;
  v_day := _safe_date(q.session_date);
  if v_day is null or v_day < _ksa_today() - 1 then return jsonb_build_object('ok', false, 'error', 'late'); end if;
  if q.event_kind = 'community' and q.ride_kind = 'blood' then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  if (select count(*) from desk_waiver_codes c where c.entry_id = q.id and c.made_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  k := encode(gen_random_bytes(24), 'hex');
  h := encode(sha256(convert_to(k, 'UTF8')), 'hex');
  insert into desk_waiver_codes (code_hash, entry_id, session_id, name_mark, made_by, ends_at)
  values (h, q.id, q.session_id, _ticket_link_mark(h, q.name), auth.uid(), v_end);
  return jsonb_build_object('ok', true, 'code', k, 'until', v_end);
end $function$;
revoke all on function public.staff_waiver_code(text) from public, anon, authenticated;
grant execute on function public.staff_waiver_code(text) to authenticated;

-- Is this a code of the desk's, used or not, still inside its 15 minutes?
create or replace function public._desk_waiver_known(p_code text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(p_code, '') ~ '^[0-9a-f]{48}$'
     and exists (select 1 from desk_waiver_codes c where c.code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex') and c.ends_at > now())
$function$;
revoke all on function public._desk_waiver_known(text) from public, anon, authenticated;

-- The booking a code still opens: not used, the same rider, the same session, no waiver yet.
create or replace function public._desk_waiver_entry(p_code text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select q.id
    from desk_waiver_codes c
    join queue_entries q on q.id = c.entry_id and q.session_id = c.session_id
    join sessions s on s.id = q.session_id
   where c.code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex') and c.used_at is null and c.ends_at > now()
     and c.name_mark = _ticket_link_mark(c.code_hash, q.name)
     and q.status in ('waiting', 'waitlist', 'active') and coalesce(q.waiver_version, '') = '' and s.cancelled_at is null
$function$;
revoke all on function public._desk_waiver_entry(text) from public, anon, authenticated;

create or replace function public._desk_waiver_open(p_code text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v jsonb;
begin
  select jsonb_build_object('ok', true, 'done', false,
           'first', split_part(btrim(regexp_replace(coalesce(q.name, ''), '\s+', ' ', 'g')), ' ', 1),
           'date', s.session_date, 'time', substring(coalesce(s.bike_slots, '') from '"_time"\s*:\s*"([^"]*)"'),
           'ek', s.event_kind, 'rk', s.ride_kind, 'title', nullif(btrim(s.title), ''), 'title_ar', nullif(btrim(s.title_ar), ''))
    into v from queue_entries q join sessions s on s.id = q.session_id where q.id = _desk_waiver_entry(p_code);
  return coalesce(v, jsonb_build_object('ok', false, 'error', 'gone'));
end $function$;
revoke all on function public._desk_waiver_open(text) from public, anon, authenticated;

create or replace function public._desk_waiver_accept(p_code text, p_version text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare c desk_waiver_codes%rowtype; v_id text; v_kind text; v_n int;
begin
  select * into c from desk_waiver_codes x where x.code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex') for update;
  if c.used_at is not null then return jsonb_build_object('ok', true); end if;  -- the answer was lost on the way: asked again, nothing is written
  v_id := _desk_waiver_entry(p_code);
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  -- the text of this kind of session and no other, in the version in force (as staff_record_waiver)
  select case when coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, '') <> 'snd96' then
           (case when s.ride_kind = 'swim' then 'swim' when s.ride_kind = 'farm' then 'farm' when s.ride_kind = 'blood' then 'blood'
                 when s.ride_kind in ('workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'rm10k', 'yoga', 'ktri', 't100r', 'paint', 'alula', 'ktbus') then 'activity'
                 else '' end)
         else '' end into v_kind from sessions s where s.id = c.session_id;
  if coalesce(p_version, '') !~ '^((swim|activity|farm)-)?[0-9]{4}-[0-9]{2}-v[0-9]{1,6}$' or _waiver_outdated(p_version)
     or coalesce(substring(p_version from '^(swim|activity|farm)-'), '') <> v_kind then
    return jsonb_build_object('ok', false, 'error', 'version');
  end if;
  update queue_entries q
     set waiver_at = to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), waiver_version = p_version
   where q.id = v_id and coalesce(q.waiver_version, '') = '';
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  update desk_waiver_codes x set used_at = now() where x.code_hash = c.code_hash;
  insert into audit_log (tbl, row_id, op, changed)
  values ('queue_entries', v_id, 'UPDATE',
          jsonb_build_object('waiver_version', jsonb_build_object('old', null, 'new', p_version),
                             'waiver_by', jsonb_build_object('old', null, 'new', 'own phone: code at the desk')));
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public._desk_waiver_accept(text, text) from public, anon, authenticated;

-- The waiver's own page asks these two; a desk code is answered first, everything else as before.
do $patch$
declare d text; f text; o text; n text; k int;
begin
  foreach f in array array['public.waiver_open(text)', 'public.waiver_accept(text,text)'] loop
    if to_regprocedure(f) is null then raise exception '% is missing', f; end if;
    d := pg_get_functiondef(f::regprocedure);
    if position('_desk_waiver_known' in d) > 0 then raise notice '% already takes a desk code', f; continue; end if;
    o := 'l := _waiver_link(p_code);';
    n := o || E'\n  if l.code is null and _desk_waiver_known(p_code) then return '
           || case when f like '%open%' then '_desk_waiver_open(p_code)' else '_desk_waiver_accept(p_code, p_version)' end || '; end if;';
    k := (length(d) - length(replace(d, o, ''))) / length(o);
    if k <> 1 then raise exception '%: the line to extend is there % times', f, k; end if;
    execute replace(d, o, n);
  end loop;
end $patch$;

-- ── 2. An incident's place, and the rest of it later ─────────────────────────────────────────────
alter table public.booking_incidents add column if not exists spot_x numeric(5,4);
alter table public.booking_incidents add column if not exists spot_y numeric(5,4);
comment on column public.booking_incidents.spot_x is 'Where on the drawn circuit, across, 0 to 1 (20261231170200); empty: not said';
comment on column public.booking_incidents.spot_y is 'Where on the drawn circuit, down, 0 to 1 (20261231170200); empty: not said';
do $con$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.booking_incidents'::regclass and conname = 'booking_incidents_spot_ok') then
    alter table public.booking_incidents add constraint booking_incidents_spot_ok
      check ((spot_x is null) = (spot_y is null) and (spot_x is null or (spot_x between 0 and 1 and spot_y between 0 and 1)));
  end if;
end $con$;

-- p_data: booking, session (a new one only), kind, x, y, severity, note, photo, who, at. A key left out changes nothing.
create or replace function public._incident_save(p_id bigint, p_data jsonb)
 returns booking_incidents
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r booking_incidents%rowtype; d jsonb := coalesce(p_data, '{}'::jsonb); v_at timestamptz;
begin
  if jsonb_typeof(d) <> 'object' then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  v_at := nullif(d ->> 'at', '')::timestamptz;
  if p_id is null then
    insert into booking_incidents (booking_id, session_id, rider_name, kind, severity, note, photo, happened_at, spot_x, spot_y)
    values (nullif(d ->> 'booking', ''), nullif(d ->> 'session', ''), left(d ->> 'who', 120), d ->> 'kind', nullif(d ->> 'severity', ''),
            left(d ->> 'note', 1000), nullif(d ->> 'photo', ''), coalesce(v_at, now()), (d ->> 'x')::numeric, (d ->> 'y')::numeric)
    returning * into r;
    return r;
  end if;
  if v_at > now() + interval '10 minutes' then raise exception 'The time of an incident cannot be in the future.' using errcode = 'P0001'; end if;
  update booking_incidents i
     set kind        = case when d ? 'kind' then d ->> 'kind' else i.kind end,
         spot_x      = case when d ? 'x' then (d ->> 'x')::numeric else i.spot_x end,
         spot_y      = case when d ? 'y' then (d ->> 'y')::numeric else i.spot_y end,
         severity    = case when d ? 'severity' then nullif(d ->> 'severity', '') else i.severity end,
         note        = case when d ? 'note' then nullif(btrim(left(d ->> 'note', 1000)), '') else i.note end,
         photo       = case when d ? 'photo' then nullif(d ->> 'photo', '') else i.photo end,
         rider_name  = case when d ? 'who' and i.booking_id is null then nullif(btrim(left(d ->> 'who', 120)), '') else i.rider_name end,
         happened_at = coalesce(v_at, i.happened_at)
   where i.id = p_id and i.status <> 'closed' and (i.author_id = auth.uid() or coalesce(is_admin(), false))
  returning * into r;
  if r.id is null then raise exception 'INCIDENT_CLOSED' using errcode = '42501'; end if;
  return r;
end $function$;
revoke all on function public._incident_save(bigint, jsonb) from public, anon, authenticated;

create or replace function public.staff_incident_save(p_id bigint default null, p_data jsonb default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r booking_incidents%rowtype;
begin
  if not coalesce(_staff_mod('queue', true), false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  r := _incident_save(p_id, p_data);
  -- a first-names-only account writes an incident and reads none back
  return jsonb_build_object('ok', true, 'id', r.id, 'row', case when not _staff_pii_min() then to_jsonb(r) end);
end $function$;
revoke all on function public.staff_incident_save(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.staff_incident_save(bigint, jsonb) to authenticated;

create or replace function public.bikecrew_incident_save(p_session text, p_id bigint default null, p_data jsonb default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r booking_incidents%rowtype;
begin
  perform public._bikecrew_gate();
  if not coalesce(public._bikecrew_session_ok(p_session), false) then raise exception 'BIKE_CREW_SESSION' using errcode = '42501'; end if;
  if p_id is not null and not exists (select 1 from booking_incidents i where i.id = p_id and i.session_id = p_session and i.booking_id is null) then
    raise exception 'BIKE_CREW_SESSION' using errcode = '42501';
  end if;
  r := _incident_save(p_id, (coalesce(p_data, '{}'::jsonb) - 'booking') || jsonb_build_object('session', p_session));
  return jsonb_build_object('ok', true, 'id', r.id);
end $function$;
revoke all on function public.bikecrew_incident_save(text, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.bikecrew_incident_save(text, bigint, jsonb) to authenticated;

-- ── 3. The bikes that stand outside, for the bike crew ───────────────────────────────────────────
create or replace function public.bikecrew_prep(p_session text, p_key text default null, p_on boolean default true)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_base text;
begin
  perform public._bikecrew_gate();
  if not coalesce(public._bikecrew_session_ok(p_session), false) then raise exception 'BIKE_CREW_SESSION' using errcode = '42501'; end if;
  if p_key is not null then
    if p_key !~ '^prep:[A-Za-z ]{1,20}\|[A-Za-z]{1,5}:[0-9]{1,3}$' then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
    if coalesce(p_on, true) then
      insert into session_checks (session_id, list, item_key) values (p_session, 'open', p_key) on conflict (session_id, list, item_key) do nothing;
    else -- taken back: every tick of that type and size
      v_base := regexp_replace(p_key, '[0-9]+$', '');
      delete from session_checks c where c.session_id = p_session and c.list = 'open' and left(c.item_key, length(v_base)) = v_base;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'ticks', coalesce((
    select jsonb_agg(jsonb_build_object('item_key', c.item_key, 'done_by_name', c.done_by_name, 'done_at', c.done_at) order by c.id)
      from session_checks c where c.session_id = p_session and c.list = 'open' and left(c.item_key, 5) = 'prep:'), '[]'::jsonb));
end $function$;
revoke all on function public.bikecrew_prep(text, text, boolean) from public, anon, authenticated;
grant execute on function public.bikecrew_prep(text, text, boolean) to authenticated;

-- ── 4. Who may call them: the first-names-only desk and the bike crew ────────────────────────────
do $patch$
declare d text; o text; n text; k int; x record;
begin
  for x in select * from (values
      ('public._pii_min_rpcs()',  '''staff_record_waiver'',', ' ''staff_waiver_code'', ''staff_incident_save'',', 'staff_waiver_code'),
      ('public._bikecrew_rpcs()', '''bikecrew_incident'',',   ' ''bikecrew_incident_save'', ''bikecrew_prep'',',  'bikecrew_prep')) v(f, a, b, mark) loop
    d := pg_get_functiondef(x.f::regprocedure);
    if position(x.mark in d) > 0 then raise notice '% already lists them', x.f; continue; end if;
    o := x.a; n := x.a || x.b;
    k := (length(d) - length(replace(d, o, ''))) / length(o);
    if k <> 1 then raise exception '%: the entry to extend is there % times', x.f, k; end if;
    execute replace(d, o, n);
  end loop;
end $patch$;

-- ── Checks ───────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['public.staff_waiver_code(text)', 'public._desk_waiver_known(text)', 'public._desk_waiver_entry(text)', 'public._desk_waiver_open(text)',
      'public._desk_waiver_accept(text,text)', 'public.waiver_open(text)', 'public.waiver_accept(text,text)', 'public._incident_save(bigint,jsonb)',
      'public.staff_incident_save(bigint,jsonb)', 'public.bikecrew_incident_save(text,bigint,jsonb)', 'public.bikecrew_prep(text,text,boolean)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.staff_waiver_code(text)', 'execute') or has_table_privilege('anon', 'public.desk_waiver_codes', 'select')
     or has_table_privilege('authenticated', 'public.desk_waiver_codes', 'select') then
    raise exception 'a desk code is open to a role that must not have it';
  end if;
  if not has_function_privilege('anon', 'public.waiver_open(text)', 'execute') or not has_function_privilege('anon', 'public.waiver_accept(text,text)', 'execute') then
    raise exception 'the waiver page lost its functions';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231170200', 'sp170_a_prep')
on conflict (version) do nothing;

commit;
notify pgrst, 'reload schema';

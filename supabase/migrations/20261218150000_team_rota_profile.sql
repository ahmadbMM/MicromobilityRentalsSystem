-- Team round (the user, 2026-12-18: "how can we enhance the team in the staff page in all aspects" ... "do them all at once").
-- Two database pieces; the rest of the round is the page itself.
--
-- 1. Access hours that follow the rota (T12). The rota is session_crew: an admin plans who works which session ahead of
--    time from Team > Rota (the desk already sets tonight's crew in the same table). staff.access_hours takes a new key
--      "rota": { "b": <minutes before the session>, "a": <minutes after it> }   (0..240 each)
--    With it the account is open while it is on the crew of a session from b minutes before its start to a minutes after
--    its end (KSA time, sessions.session_date + bike_slots._time "HH:MM - HH:MM", an end not after its start runs past
--    midnight; a session with no time counts its whole day). Weekly hours ("all") still open it too; with "rota" and no
--    weekly hours the account is open on its shifts only. A section's own hours ("sec") and an action's ("act") are
--    unchanged. Every caller of _acc_open / _acc_any_open reads the signed-in account's own row (is_staff, _staff_mod,
--    _staff_cap, _staff_act_ok), so the rota is looked up for auth.uid().
--    staff_my_rota_windows() gives the signed-in account its own shifts (next 2 days) so the page's clock agrees with the
--    server's and the locked page can say when the next shift opens.
--
-- 2. A staff profile (T17): staff.profile jsonb {languages: [text], skills: text, shirt: text}. Admins set it from the
--    person window (staff_team_set_profile); admins and the Owner role read it (staff_team_profiles).
begin;

-- ── 1. Rota ──────────────────────────────────────────────────────────────────────────────────
create or replace function public._acc_slot_time(p text)
returns text
language plpgsql immutable set search_path to 'public'
as $$
begin
  if p is null or p !~ '^\s*\{' then return null; end if;
  return p::jsonb ->> '_time';
exception when others then return null;
end $$;

-- The signed-in account is on the crew of a session whose window (with the margins) holds p_at.
create or replace function public._acc_rota_open(r jsonb, p_at timestamptz default now())
returns boolean
language plpgsql stable security definer set search_path to 'public'
as $$
declare b int; a int; d date := (p_at at time zone 'Asia/Riyadh')::date; s record; m text[]; st timestamptz; en timestamptz;
begin
  if auth.uid() is null or r is null or jsonb_typeof(r) <> 'object' then return false; end if;
  b := least(greatest(coalesce((r ->> 'b')::int, 0), 0), 240);
  a := least(greatest(coalesce((r ->> 'a')::int, 0), 0), 240);
  for s in select x.session_date, _acc_slot_time(x.bike_slots) tm
             from session_crew c join sessions x on x.id = c.session_id
            where c.staff_user_id = auth.uid() and x.cancelled_at is null
              and x.session_date in (to_char(d - 1, 'YYYY-MM-DD'), to_char(d, 'YYYY-MM-DD'), to_char(d + 1, 'YYYY-MM-DD')) loop
    m := regexp_match(coalesce(s.tm, ''), '(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})');
    if m is null then
      st := (s.session_date::date)::timestamp at time zone 'Asia/Riyadh';
      en := st + interval '1 day';
    else
      st := (s.session_date::date + make_time(least(m[1]::int, 23), least(m[2]::int, 59), 0)) at time zone 'Asia/Riyadh';
      en := (s.session_date::date + make_time(least(m[3]::int, 23), least(m[4]::int, 59), 0)) at time zone 'Asia/Riyadh';
      if en <= st then en := en + interval '1 day'; end if;
    end if;
    if p_at >= st - make_interval(mins => b) and p_at < en + make_interval(mins => a) then return true; end if;
  end loop;
  return false;
exception when others then return false;
end $$;
revoke execute on function public._acc_rota_open(jsonb, timestamptz) from public, anon;

-- A section: its own hours when it has them, else the account's (its weekly hours, or its shifts with "rota").
create or replace function public._acc_open(h jsonb, p_kind text, p_key text, p_at timestamptz default now())
returns boolean
language plpgsql stable set search_path to 'public'
as $$
begin
  if h is null or jsonb_typeof(h) <> 'object' then return true; end if;
  if p_key is not null and jsonb_typeof(h -> p_kind) = 'object' and (h -> p_kind) ? p_key then
    return _acc_win_open(h -> p_kind -> p_key, p_at);
  end if;
  if p_kind = 'act' then return true; end if;
  if jsonb_typeof(h -> 'rota') = 'object' then
    if _acc_rota_open(h -> 'rota', p_at) then return true; end if;
    if not coalesce(_acc_has(h -> 'all'), false) then return false; end if;
  end if;
  return _acc_win_open(h -> 'all', p_at);
end $$;

-- The account may come in: its hours, its shifts ("rota"), or any section's own hours are open.
create or replace function public._acc_any_open(h jsonb, p_at timestamptz default now())
returns boolean
language plpgsql stable set search_path to 'public'
as $$
declare k text;
begin
  if h is null or jsonb_typeof(h) <> 'object' then return true; end if;
  if jsonb_typeof(h -> 'rota') = 'object' then
    if _acc_rota_open(h -> 'rota', p_at) then return true; end if;
    if coalesce(_acc_has(h -> 'all'), false) and _acc_win_open(h -> 'all', p_at) then return true; end if;
  elsif _acc_win_open(h -> 'all', p_at) then return true;
  end if;
  if jsonb_typeof(h -> 'sec') = 'object' then
    for k in select jsonb_object_keys(h -> 'sec') loop
      if _acc_win_open(h -> 'sec' -> k, p_at) then return true; end if;
    end loop;
  end if;
  return false;
end $$;

create or replace function public.staff_set_access_hours(p_user uuid, p_hours jsonb)
returns boolean
language plpgsql security definer set search_path to 'public'
as $$
declare k text; g text;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_hours is not null and jsonb_typeof(p_hours) = 'null' then p_hours := null; end if;
  if p_hours is not null then
    if jsonb_typeof(p_hours) <> 'object' or length(p_hours::text) > 20000 then raise exception 'BAD_HOURS' using errcode = '22023'; end if;
    for k in select jsonb_object_keys(p_hours) loop
      if k not in ('all', 'sec', 'act', 'rota') then raise exception 'BAD_HOURS' using errcode = '22023'; end if;
    end loop;
    if p_hours ? 'all' and not _acc_valid_w(p_hours -> 'all') then raise exception 'BAD_HOURS' using errcode = '22023'; end if;
    foreach g in array array['sec', 'act'] loop
      if p_hours ? g then
        if jsonb_typeof(p_hours -> g) <> 'object' then raise exception 'BAD_HOURS' using errcode = '22023'; end if;
        for k in select jsonb_object_keys(p_hours -> g) loop
          if k !~ '^[a-z]{2,20}$' or not _acc_valid_w(p_hours -> g -> k) then raise exception 'BAD_HOURS' using errcode = '22023'; end if;
        end loop;
      end if;
    end loop;
    if p_hours ? 'rota' then
      if jsonb_typeof(p_hours -> 'rota') <> 'object' then raise exception 'BAD_HOURS' using errcode = '22023'; end if;
      for k in select jsonb_object_keys(p_hours -> 'rota') loop
        if k not in ('a', 'b') or jsonb_typeof(p_hours -> 'rota' -> k) <> 'number'
           or (p_hours -> 'rota' ->> k)::numeric not between 0 and 240
           or (p_hours -> 'rota' ->> k)::numeric <> trunc((p_hours -> 'rota' ->> k)::numeric) then
          raise exception 'BAD_HOURS' using errcode = '22023';
        end if;
      end loop;
    end if;
    if p_hours = '{}'::jsonb then p_hours := null; end if;
  end if;
  update staff set access_hours = p_hours where user_id = p_user;
  if not found then raise exception 'NO_SUCH_STAFF' using errcode = 'P0002'; end if;
  return true;
end $$;
revoke execute on function public.staff_set_access_hours(uuid, jsonb) from public, anon;
grant execute on function public.staff_set_access_hours(uuid, jsonb) to authenticated;

-- The signed-in account's own shifts from yesterday to tomorrow (KSA), for the page's clock and the locked page.
create or replace function public.staff_my_rota_windows()
returns table(session_id text, starts_at timestamptz, ends_at timestamptz, role text)
language plpgsql stable security definer set search_path to 'public'
as $$
declare d date := (now() at time zone 'Asia/Riyadh')::date; s record; m text[]; st timestamptz; en timestamptz;
begin
  if auth.uid() is null or not exists (select 1 from staff where user_id = auth.uid() and disabled_at is null) then return; end if;
  for s in select x.id, x.session_date, _acc_slot_time(x.bike_slots) tm, c.role
             from session_crew c join sessions x on x.id = c.session_id
            where c.staff_user_id = auth.uid() and x.cancelled_at is null
              and x.session_date in (to_char(d - 1, 'YYYY-MM-DD'), to_char(d, 'YYYY-MM-DD'), to_char(d + 1, 'YYYY-MM-DD'), to_char(d + 2, 'YYYY-MM-DD'))
              and x.session_date ~ '^\d{4}-\d{2}-\d{2}$' loop
    m := regexp_match(coalesce(s.tm, ''), '(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})');
    if m is null then
      st := (s.session_date::date)::timestamp at time zone 'Asia/Riyadh';
      en := st + interval '1 day';
    else
      st := (s.session_date::date + make_time(least(m[1]::int, 23), least(m[2]::int, 59), 0)) at time zone 'Asia/Riyadh';
      en := (s.session_date::date + make_time(least(m[3]::int, 23), least(m[4]::int, 59), 0)) at time zone 'Asia/Riyadh';
      if en <= st then en := en + interval '1 day'; end if;
    end if;
    session_id := s.id; starts_at := st; ends_at := en; role := s.role;
    return next;
  end loop;
end $$;
revoke execute on function public.staff_my_rota_windows() from public, anon;
grant execute on function public.staff_my_rota_windows() to authenticated;

-- ── 2. Profile ───────────────────────────────────────────────────────────────────────────────
alter table public.staff add column if not exists profile jsonb;

create or replace function public.staff_team_set_profile(p_user uuid, p_profile jsonb)
returns boolean
language plpgsql security definer set search_path to 'public'
as $$
declare k text; v jsonb;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_profile is not null and jsonb_typeof(p_profile) = 'null' then p_profile := null; end if;
  if p_profile is not null then
    if jsonb_typeof(p_profile) <> 'object' or length(p_profile::text) > 2000 then raise exception 'BAD_PROFILE' using errcode = '22023'; end if;
    for k, v in select * from jsonb_each(p_profile) loop
      if k = 'languages' then
        if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 12
           or exists (select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'string' or length(e #>> '{}') not between 1 and 30) then
          raise exception 'BAD_PROFILE' using errcode = '22023';
        end if;
      elsif k in ('skills', 'shirt') then
        if jsonb_typeof(v) <> 'string' or length(v #>> '{}') > (case k when 'shirt' then 10 else 300 end) then
          raise exception 'BAD_PROFILE' using errcode = '22023';
        end if;
      else
        raise exception 'BAD_PROFILE' using errcode = '22023';
      end if;
    end loop;
    if p_profile = '{}'::jsonb then p_profile := null; end if;
  end if;
  update staff set profile = p_profile where user_id = p_user;
  if not found then raise exception 'NO_SUCH_STAFF' using errcode = 'P0002'; end if;
  return true;
end $$;
revoke execute on function public.staff_team_set_profile(uuid, jsonb) from public, anon;
grant execute on function public.staff_team_set_profile(uuid, jsonb) to authenticated;

create or replace function public.staff_team_profiles()
returns table(user_id uuid, profile jsonb)
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if not (is_admin() or _staff_owner()) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return query select s.user_id, s.profile from staff s where s.profile is not null;
end $$;
revoke execute on function public.staff_team_profiles() from public, anon;
grant execute on function public.staff_team_profiles() to authenticated;

-- ── Checks ──────────────────────────────────────────────────────────────────────────────────
do $chk$
declare w jsonb := '{"3":[["18:30","23:30"]]}';
begin
  -- no auth.uid() here: the rota is closed, so a rota-only account is shut and weekly hours still work
  if _acc_rota_open('{"b":60,"a":60}'::jsonb, now()) then raise exception 'no signed-in account: rota should be shut'; end if;
  if _acc_any_open('{"rota":{"b":0,"a":0}}'::jsonb, now()) then raise exception 'rota only, no shift: should be shut'; end if;
  if _acc_open('{"rota":{"b":0,"a":0}}'::jsonb, 'sec', 'queue', now()) then raise exception 'rota only section: should be shut'; end if;
  if not _acc_open('{"rota":{"b":0,"a":0}}'::jsonb, 'act', 'refund', now()) then raise exception 'an action without hours follows nothing'; end if;
  if not _acc_any_open(jsonb_build_object('rota', '{"b":0,"a":0}'::jsonb, 'all', w), '2026-12-16 16:00+00') then raise exception 'rota + weekly: weekly opens'; end if;
  if _acc_any_open(jsonb_build_object('rota', '{"b":0,"a":0}'::jsonb, 'all', w), '2026-12-16 21:00+00') then raise exception 'rota + weekly: shut outside both'; end if;
  -- unchanged without rota
  if not _acc_any_open(jsonb_build_object('all', w), '2026-12-16 16:00+00') or _acc_any_open(jsonb_build_object('all', w), '2026-12-16 21:00+00') then
    raise exception 'weekly hours changed';
  end if;
  if not _acc_any_open('{}'::jsonb, now()) or not _acc_open(null, 'sec', 'queue') then raise exception 'no hours should be open'; end if;
  if _acc_slot_time('{"_time":"19:00 - 21:00"}') is distinct from '19:00 - 21:00' or _acc_slot_time('not json {') is not null then
    raise exception '_acc_slot_time';
  end if;
  if exists (select 1 from pg_proc p where p.oid in ('public.staff_set_access_hours(uuid,jsonb)'::regprocedure, 'public.staff_my_rota_windows()'::regprocedure,
               'public.staff_team_set_profile(uuid,jsonb)'::regprocedure, 'public.staff_team_profiles()'::regprocedure, 'public._acc_rota_open(jsonb,timestamptz)'::regprocedure)
               and not (p.prosecdef and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))) then
    raise exception 'a function lost SECURITY DEFINER or its search_path';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261218150000', 'team_rota_profile')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select to_regprocedure('public.staff_my_rota_windows()') is not null rota_fn,
--        to_regprocedure('public.staff_team_profiles()') is not null profile_fn,
--        position('rota' in pg_get_functiondef('public._acc_any_open(jsonb,timestamptz)'::regprocedure)) > 0 any_open,
--        position('rota' in pg_get_functiondef('public.staff_set_access_hours(uuid,jsonb)'::regprocedure)) > 0 setter,
--        exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'staff' and column_name = 'profile') col,
--        (select count(*) from supabase_migrations.schema_migrations where version = '20261218150000') ledger;

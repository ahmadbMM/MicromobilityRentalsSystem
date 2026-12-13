-- Access hours for staff accounts (the user, 2026-12-13: "add admins the ability to limit and choose the time part
-- timers and volunteers can access their staff accounts ... make it open all the time if no time was chosen, show them a
-- message when they enter or login that tells them the time that they can access the system in and allow staff to add
-- some functions that can be open at different or specific times, a separate function by function and for all too").
-- Their answers: a weekly schedule (days + a time range, KSA time, past midnight allowed); sections AND some actions can
-- have their own hours; outside the hours they may sign in but see a locked page and the database refuses them; any
-- non-admin account can be limited, admins never are.
--
-- staff.access_hours jsonb, null = open all the time:
--   { "all": W,                       the account's hours (missing or no days = open all the time)
--     "sec": { "<section>": W, ... }, a section with its OWN hours instead of the account's (Bookings, Sales, ...)
--     "act": { "<action>": W, ... } } an action with its own hours on top: checkin, house, refund, export, undo
--   W = { "0": [["18:30","23:30"]], ... "6": [...] }   0 = Sunday ... 6 = Saturday; a range whose end is not after its
--   start runs past midnight into the next day.
-- is_staff() is true while the account's hours or any section's own hours are open; _staff_mod() follows a section's own
-- hours, else the account's; _staff_cap() and the check-in / on-the-house functions follow an action's own hours.
begin;

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

alter table public.staff add column if not exists access_hours jsonb;

-- ── The clock ───────────────────────────────────────────────────────────────────────────────
create or replace function public._acc_min(p text)
returns int
language sql immutable set search_path to 'public'
as $$ select case when p ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then split_part(p, ':', 1)::int * 60 + split_part(p, ':', 2)::int end $$;

-- Does W have any day with a range (else it limits nothing)?
create or replace function public._acc_has(w jsonb)
returns boolean
language sql immutable set search_path to 'public'
as $$ select jsonb_typeof(w) = 'object' and exists (select 1 from jsonb_each(w) e where jsonb_typeof(e.value) = 'array' and jsonb_array_length(e.value) > 0) $$;

-- Is W open at p_at (KSA)? A W with no ranges is open all the time.
create or replace function public._acc_win_open(w jsonb, p_at timestamptz default now())
returns boolean
language plpgsql stable set search_path to 'public'
as $$
declare lt timestamp := p_at at time zone 'Asia/Riyadh'; d int; pd int; m int; r jsonb; f int; t int;
begin
  if not coalesce(_acc_has(w), false) then return true; end if;
  d := extract(dow from lt)::int; pd := (d + 6) % 7;
  m := extract(hour from lt)::int * 60 + extract(minute from lt)::int;
  for r in select jsonb_array_elements(case when jsonb_typeof(w -> d::text) = 'array' then w -> d::text else '[]'::jsonb end) loop
    f := _acc_min(r ->> 0); t := _acc_min(r ->> 1);
    if f is null or t is null then continue; end if;
    if (t > f and m >= f and m < t) or (t <= f and m >= f) then return true; end if;
  end loop;
  -- yesterday's ranges that run past midnight
  for r in select jsonb_array_elements(case when jsonb_typeof(w -> pd::text) = 'array' then w -> pd::text else '[]'::jsonb end) loop
    f := _acc_min(r ->> 0); t := _acc_min(r ->> 1);
    if f is null or t is null then continue; end if;
    if t <= f and m < t then return true; end if;
  end loop;
  return false;
end $$;

-- A section: its own hours when it has them, else the account's. An action: its own hours when it has them, else no
-- limit beyond the section's and the account's.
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
  return _acc_win_open(h -> 'all', p_at);
end $$;

-- The account may come in: its hours, or any section's own hours, are open.
create or replace function public._acc_any_open(h jsonb, p_at timestamptz default now())
returns boolean
language plpgsql stable set search_path to 'public'
as $$
declare k text;
begin
  if h is null or jsonb_typeof(h) <> 'object' then return true; end if;
  if _acc_win_open(h -> 'all', p_at) then return true; end if;
  if jsonb_typeof(h -> 'sec') = 'object' then
    for k in select jsonb_object_keys(h -> 'sec') loop
      if _acc_win_open(h -> 'sec' -> k, p_at) then return true; end if;
    end loop;
  end if;
  return false;
end $$;

-- The signed-in account's action is open (admins always).
create or replace function public._staff_act_ok(p_act text)
returns boolean
language sql stable security definer set search_path to 'public'
as $$ select coalesce((select s.role = 'admin' or _acc_open(s.access_hours, 'act', p_act) from staff s where s.user_id = auth.uid()), true) $$;
revoke execute on function public._staff_act_ok(text) from public, anon;

-- ── The gates ───────────────────────────────────────────────────────────────────────────────
create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path to 'public', 'extensions'
as $function$
  select exists(select 1 from staff where user_id = auth.uid() and disabled_at is null and role is distinct from 'volunteer'
                  and (role = 'admin' or _acc_any_open(access_hours)));  -- access hours (20261213250000)
$function$;

create or replace function public._staff_mod(p_mod text, p_edit boolean default false)
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select exists(
    select 1 from staff s
     where s.user_id = auth.uid() and s.disabled_at is null
       and s.role is distinct from 'volunteer'
       and not (p_edit and s.role = 'owner')  -- the Owner role only looks
       and (s.role = 'admin'
            or ((case when p_mod in ('customers', 'community', 'badgereq', 'market') then array['customers', 'community']
                      when p_mod in ('vendors', 'fnb') then array['vendors', 'fnb']
                      when p_mod in ('sessions', 'lockers', 'waitlist', 'forgotpw') then array['queue']
                      when p_mod in ('store', 'payments', 'custombikes') then array['cashier']
                      else array[p_mod] end)
                && (case when p_edit then coalesce(s.modules_edit, s.modules_view, _staff_role_mods(s.role))
                         else coalesce(s.modules_view, _staff_role_mods(s.role)) end)
                -- switched off on its own (20261213170000)
                and not (p_mod in ('forgotpw', 'custombikes')
                         and ('-' || p_mod) = any(coalesce(s.modules_view, '{}'::text[])
                                                  || case when p_edit then coalesce(s.modules_edit, '{}'::text[]) else '{}'::text[] end))
                -- the section's own hours, else the account's (20261213250000)
                and _acc_open(s.access_hours, 'sec', case p_mod when 'customers' then 'community' when 'fnb' then 'vendors' else p_mod end))))
$function$;

create or replace function public._staff_cap(p_cap text)
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select exists(
    select 1 from staff s
     where s.user_id = auth.uid() and s.disabled_at is null
       and s.role is distinct from 'volunteer'  -- can_refund and can_see_costs default to true (20261105090000)
       and s.role is distinct from 'door'  -- a Door account only checks riders in (20261111180500)
       and not (s.role = 'owner' and p_cap = 'can_refund')  /* the Owner role only looks: no refund, ticked or not (bh10) */
       and (s.role = 'admin'
            or (case when jsonb_typeof(s.caps -> p_cap) = 'boolean' then (s.caps ->> p_cap)::boolean
                     else p_cap in ('can_refund', 'can_see_costs') end
                -- an action's own hours (20261213250000)
                and _acc_open(s.access_hours, 'act', case p_cap when 'can_refund' then 'refund' when 'can_export' then 'export'
                                                               when 'can_undo' then 'undo' end))))
$function$;

do $p$
declare d text;
begin
  d := pg_get_functiondef('public.staff_checkin(text,text,boolean,numeric,text,numeric,text,text,uuid,text)'::regprocedure);
  if position('OUT_OF_HOURS' in d) = 0 then
    execute pg_temp._once(d,
$a$  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  /* Bookings' edit right$a$,
$b$  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not _staff_act_ok('checkin') then raise exception 'OUT_OF_HOURS:checkin' using errcode = '42501'; end if;  -- access hours (20261213250000)
  /* Bookings' edit right$b$);
  end if;
  d := pg_get_functiondef('public.staff_set_house(text,boolean,text,text)'::regprocedure);
  if position('OUT_OF_HOURS' in d) = 0 then
    execute pg_temp._once(d,
$a$  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if not _pin_ok(p_op, p_approval)$a$,
$b$  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if not _staff_act_ok('house') then raise exception 'OUT_OF_HOURS:house' using errcode = '42501'; end if;  -- access hours (20261213250000)
  if not _pin_ok(p_op, p_approval)$b$);
  end if;
end $p$;

-- ── Setting them (admins) ───────────────────────────────────────────────────────────────────
create or replace function public._acc_valid_w(w jsonb)
returns boolean
language plpgsql immutable set search_path to 'public'
as $$
declare k text; r jsonb;
begin
  if jsonb_typeof(w) <> 'object' then return false; end if;
  for k in select jsonb_object_keys(w) loop
    if k !~ '^[0-6]$' or jsonb_typeof(w -> k) <> 'array' or jsonb_array_length(w -> k) > 4 then return false; end if;
    for r in select jsonb_array_elements(w -> k) loop
      if jsonb_typeof(r) <> 'array' or jsonb_array_length(r) <> 2 or _acc_min(r ->> 0) is null or _acc_min(r ->> 1) is null
         or r ->> 0 = r ->> 1 then return false; end if;
    end loop;
  end loop;
  return true;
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
      if k not in ('all', 'sec', 'act') then raise exception 'BAD_HOURS' using errcode = '22023'; end if;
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
    if p_hours = '{}'::jsonb then p_hours := null; end if;
  end if;
  update staff set access_hours = p_hours where user_id = p_user;
  if not found then raise exception 'NO_SUCH_STAFF' using errcode = 'P0002'; end if;
  return true;
end $$;
revoke execute on function public.staff_set_access_hours(uuid, jsonb) from public, anon;
grant execute on function public.staff_set_access_hours(uuid, jsonb) to authenticated;

create or replace function public.staff_team_access_hours()
returns table(user_id uuid, access_hours jsonb)
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if not (is_admin() or _staff_owner()) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return query select s.user_id, s.access_hours from staff s where s.access_hours is not null;
end $$;
revoke execute on function public.staff_team_access_hours() from public, anon;
grant execute on function public.staff_team_access_hours() to authenticated;

-- ── Checks ──────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text; w jsonb := '{"3":[["18:30","23:30"]],"6":[["22:00","02:00"]]}';
begin
  foreach f in array array['public.is_staff()', 'public._staff_mod(text,boolean)', 'public._staff_cap(text)', 'public._staff_act_ok(text)',
    'public.staff_set_access_hours(uuid,jsonb)', 'public.staff_team_access_hours()',
    'public.staff_checkin(text,text,boolean,numeric,text,numeric,text,text,uuid,text)', 'public.staff_set_house(text,boolean,text,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  -- 2026-12-16 is a Wednesday, 2026-12-19 a Saturday (KSA = UTC+3)
  if not _acc_win_open(w, '2026-12-16 16:00+00') then raise exception 'Wed 19:00 should be open'; end if;
  if _acc_win_open(w, '2026-12-16 21:00+00') then raise exception 'Wed 00:00 Thu should be shut'; end if;
  if not _acc_win_open(w, '2026-12-19 22:30+00') then raise exception 'Sun 01:30 (Sat night) should be open'; end if;
  if _acc_win_open(w, '2026-12-20 00:00+00') then raise exception 'Sun 03:00 should be shut'; end if;
  if not _acc_win_open('{}'::jsonb, now()) or not _acc_open(null, 'sec', 'queue') then raise exception 'no hours should be open'; end if;
  if not _acc_open(jsonb_build_object('all', w), 'act', 'refund', '2026-12-20 00:00+00') then raise exception 'an action without hours follows nothing'; end if;
  if _acc_open(jsonb_build_object('all', w), 'sec', 'queue', '2026-12-20 00:00+00') then raise exception 'a section without hours follows the account'; end if;
  if not _acc_any_open(jsonb_build_object('all', w, 'sec', jsonb_build_object('cashier', '{"0":[["02:00","04:00"]]}'::jsonb)), '2026-12-20 00:00+00') then
    raise exception 'a section''s own hours let the account in';
  end if;
  -- nobody is locked out by this migration: no account has hours yet, every admin is still staff
  if exists (select 1 from staff where access_hours is not null) then raise notice 'some accounts already have hours'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261213250000', 'access_hours')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select to_regprocedure('public.staff_set_access_hours(uuid,jsonb)') is not null fn,
--        position('OUT_OF_HOURS' in pg_get_functiondef('public.staff_set_house(text,boolean,text,text)'::regprocedure)) > 0 house,
--        position('OUT_OF_HOURS' in pg_get_functiondef('public.staff_checkin(text,text,boolean,numeric,text,numeric,text,text,uuid,text)'::regprocedure)) > 0 checkin,
--        position('_acc_open' in pg_get_functiondef('public._staff_mod(text,boolean)'::regprocedure)) > 0 mod;

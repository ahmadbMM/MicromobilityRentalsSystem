-- JCC Volunteers beside the part-timers, where each part-timer works, and staff accounts linked to their rider accounts
-- (the user, 2026-12-13: "add a new category alongside part timers call it JCC Volunteer and for part-timers ask for where
-- are they part timing and add it to their name such JCC Part-timer, for now all part timers name them JCC Part-timers,
-- after each JCC session allow me to add hours for each volunteer and add those hours to their volunteering hours under
-- MicroMobility"). Their answers: a staff account links its own rider account (the hours land there); the places are a
-- list the admins keep (JCC first, every part-timer today at JCC); the close-out lists everyone with the night's hours to
-- tick, for part-timers too; JCC and Petromin nights, admins only; a volunteer's night is HOURS ONLY (no free ride, no
-- event certificate, no event badge: the hours levels alone).
--
-- part_timer_places   the places (JCC, ...), admins only as part_timer_kinds
-- part_timers         + place_id, + category ('part_timer' | 'volunteer'): a volunteer is never paid, Team's pay log skips them
-- staff.customer_id   the staff account's own rider account, set only by staff_link_rider (the rider sign-in proves it)
-- volunteer_hours     + crew_session_id: the night a crew volunteer's hours were for. session_id stays null on purpose, as
--                     an hours row with a session is that event worked (_vol_reward, the portal's events, certificates).
begin;

-- ── 1. The places ───────────────────────────────────────────────────────────────────────────
create table if not exists public.part_timer_places (
  id bigint generated always as identity primary key,
  name text not null check (char_length(btrim(name)) between 2 and 60),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists part_timer_places_name_uq on public.part_timer_places (lower(btrim(name)));
alter table public.part_timer_places enable row level security;
drop policy if exists "part_timer_places admin all" on public.part_timer_places;
create policy "part_timer_places admin all" on public.part_timer_places for all to authenticated
  using ((select is_admin())) with check ((select is_admin()));
drop policy if exists pii_min_block on public.part_timer_places;
create policy pii_min_block on public.part_timer_places as restrictive for all to authenticated
  using (not (select _staff_pii_min()));
revoke all on public.part_timer_places from public, anon;
grant select, insert, update on public.part_timer_places to authenticated;
insert into public.part_timer_places (name)
select 'JCC' where not exists (select 1 from public.part_timer_places where lower(btrim(name)) = 'jcc');

-- ── 2. Each part-timer's place and category ──────────────────────────────────────────────────
alter table public.part_timers add column if not exists place_id bigint references public.part_timer_places(id) on delete set null;
alter table public.part_timers add column if not exists category text not null default 'part_timer';
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'part_timers_category_check') then
    alter table public.part_timers add constraint part_timers_category_check check (category in ('part_timer', 'volunteer'));
  end if;
end $c$;
-- "for now all part timers name them JCC Part-timers"
update public.part_timers set place_id = (select id from public.part_timer_places where lower(btrim(name)) = 'jcc')
 where place_id is null;

-- ── 3. A staff account's own rider account ───────────────────────────────────────────────────
alter table public.staff add column if not exists customer_id text references public.customers(id) on update cascade on delete set null;
create unique index if not exists staff_customer_id_uq on public.staff (customer_id) where customer_id is not null;

-- the live account an id stands for (a merged one points at its keeper)
create or replace function public._cust_root(p_id text)
returns text
language plpgsql stable security definer set search_path to 'public'
as $$
declare r text := p_id; n text; i int := 0;
begin
  loop
    select c.merged_into into n from customers c where c.id = r;
    exit when n is null or i >= 5;
    r := n; i := i + 1;
  end loop;
  return r;
end $$;
revoke execute on function public._cust_root(text) from public, anon, authenticated;

-- The staff member proves the rider account is theirs by signing in to it: customer_login's own checks, throttle and lock.
-- A wrong sign-in RETURNS {ok:false} rather than raising, so the throttle rows customer_login wrote are kept (a raise would
-- roll them back and leave guessing unthrottled).
create or replace function public.staff_link_rider(p_identifier text, p_pwd text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare v_id text; v_name text;
begin
  if not exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  select l.id, l.name into v_id, v_name from customer_login(p_identifier, p_pwd) l limit 1;
  if v_id is null then return jsonb_build_object('ok', false, 'error', 'BAD_LOGIN'); end if;
  if exists (select 1 from staff s where s.customer_id = v_id and s.user_id <> auth.uid()) then
    return jsonb_build_object('ok', false, 'error', 'RIDER_TAKEN');
  end if;
  update staff set customer_id = v_id where user_id = auth.uid();
  return jsonb_build_object('ok', true, 'id', v_id, 'name', v_name);
end $$;
revoke execute on function public.staff_link_rider(text, text) from public, anon;
grant execute on function public.staff_link_rider(text, text) to authenticated;

-- Unlink: your own (no argument), or an admin unlinks anyone's.
create or replace function public.staff_unlink_rider(p_user uuid default null)
returns boolean
language plpgsql security definer set search_path to 'public'
as $$
begin
  if p_user is not null and p_user is distinct from auth.uid() and not is_admin() then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;
  update staff set customer_id = null where user_id = coalesce(p_user, auth.uid());
  return found;
end $$;
revoke execute on function public.staff_unlink_rider(uuid) from public, anon;
grant execute on function public.staff_unlink_rider(uuid) to authenticated;

-- Your own link: the account's name and its volunteering hours, or null.
create or replace function public.staff_my_rider()
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare v_id text; r record;
begin
  select _cust_root(s.customer_id) into v_id from staff s where s.user_id = auth.uid() and s.customer_id is not null;
  if v_id is null then return null; end if;
  select c.id, c.name, coalesce(c.volunteer_hours, 0) h into r from customers c where c.id = v_id;
  if r.id is null then return null; end if;
  return jsonb_build_object('id', r.id, 'name', r.name, 'hours', r.h);
end $$;
revoke execute on function public.staff_my_rider() from public, anon;
grant execute on function public.staff_my_rider() to authenticated;

-- ── 4. The night's crew volunteers' hours ────────────────────────────────────────────────────
alter table public.volunteer_hours add column if not exists crew_session_id text references public.sessions(id) on update cascade on delete set null;
create index if not exists volunteer_hours_crew_session_idx on public.volunteer_hours (crew_session_id) where crew_session_id is not null;

-- Every staff account's rider link (admins): the Team page and the close-out. With a session: the hours each linked
-- account already has for that night (crew rows not voided).
create or replace function public.staff_crew_links(p_session text default null)
returns table(user_id uuid, customer_id text, rider_name text, total_hours numeric, night_hours numeric)
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select s.user_id, c.id, c.name, coalesce(c.volunteer_hours, 0)::numeric,
           case when p_session is null then null::numeric else
             (select coalesce(sum(h.hours), 0) from volunteer_hours h
               where h.customer_id = c.id and h.crew_session_id = p_session and h.voided_at is null) end
      from staff s join customers c on c.id = _cust_root(s.customer_id)
     where s.customer_id is not null;
end $$;
revoke execute on function public.staff_crew_links(text) from public, anon;
grant execute on function public.staff_crew_links(text) to authenticated;

-- p_rows: [{user_id, hours}], each a volunteer on Team > Part-timers whose staff account has a rider account. Hours on the
-- night's date (today at the latest), session_id null, crew_session_id the night; the note names their place
-- ("JCC Volunteer"). The hours levels follow (_vol_badges with no session); no free ride, no event certificate.
create or replace function public.staff_crew_volunteer_hours(p_session text, p_rows jsonb)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $$
declare x jsonb; v_uid uuid; v_h numeric; v_cust text; v_place text; v_day date; v_n int := 0; v_bad jsonb := '[]'::jsonb;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  select least(coalesce(s.session_date::date, _vol_today()), _vol_today()) into v_day from sessions s where s.id = p_session;
  if v_day is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 200 then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  for x in select * from jsonb_array_elements(p_rows) loop
    begin
      v_uid := (x ->> 'user_id')::uuid;
      v_h := round((x ->> 'hours')::numeric, 2);
      if v_h is null or v_h <= 0 or v_h > 24 then raise exception 'BAD_HOURS'; end if;
      select _cust_root(s.customer_id), pl.name into v_cust, v_place
        from part_timers p join staff s on s.user_id = p.user_id
        left join part_timer_places pl on pl.id = p.place_id
       where p.user_id = v_uid and p.category = 'volunteer';
      if v_cust is null then raise exception 'NOT_LINKED'; end if;
      insert into volunteer_hours (customer_id, session_id, crew_session_id, hours, worked_on, source, note, added_by, added_uid)
      values (v_cust, null, p_session, v_h, v_day, 'staff', left(btrim(coalesce(v_place, '') || ' Volunteer'), 300), _vol_op(), auth.uid());
      perform _vol_slog(v_cust, null, 'staff_hours', v_h);
      perform _vol_badges(v_cust, null, _vol_op());
      v_n := v_n + 1;
    exception when others then
      v_bad := v_bad || jsonb_build_array(jsonb_build_object('user_id', x ->> 'user_id', 'error', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('ok', true, 'n', v_n, 'failed', v_bad);
end $$;
revoke execute on function public.staff_crew_volunteer_hours(text, jsonb) from public, anon;
grant execute on function public.staff_crew_volunteer_hours(text, jsonb) to authenticated;

-- ── Checks ──────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['public.staff_link_rider(text,text)', 'public.staff_unlink_rider(uuid)', 'public.staff_my_rider()',
    'public.staff_crew_links(text)', 'public.staff_crew_volunteer_hours(text,jsonb)', 'public._cust_root(text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') then raise exception '% is executable by anon', f; end if;
  end loop;
  if exists (select 1 from part_timers where place_id is null) then raise exception 'a part-timer has no place'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261213240000', 'crew_volunteers')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select (select count(*) from part_timer_places) places, (select count(*) from part_timers where place_id is not null) placed,
--        (select count(*) from part_timers) people, to_regprocedure('public.staff_crew_volunteer_hours(text,jsonb)') is not null fn;

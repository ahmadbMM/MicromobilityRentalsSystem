-- The team's days off, each person's own coming shifts, and a mobile number for the rota's messages
-- (the owner's picks of 2026-12-30, options 68, 69 and 70).
--
--  1. staff_away: a day somebody on the team cannot work. One row a person and day. Nobody reads or writes the table
--     itself: a person marks and unmarks their own days with staff_away_set, and whoever plans the rota (Bookings' edit
--     right) or looks at it (the Owner, who only looks) reads the days of a span with staff_away_days.
--  2. staff_my_shifts(): the signed-in account's own coming shifts from session_crew (the session, its place and hours,
--     the role, and who else is on), the days it has marked, and for a part-timer or a volunteer the hours counted this
--     month. No rate and no amount. An account that sees first names only gets its colleagues' first names only.
--  3. staff_team_set_profile takes one more key, 'phone' (8 to 15 digits): the number the rota's Send opens in WhatsApp.
--     Admins write it, admins and the Owner read it (staff_team_profiles), as the rest of the profile.
--  4. _pii_min_rpcs and _bikecrew_rpcs name the two functions every account may call for itself.
--
-- The account's page answers outside its access hours too, as its work check-in does: the days off and the shifts are
-- what somebody asks for at home.
--
-- Undo:
--   drop function if exists public.staff_my_shifts(); drop function if exists public.staff_away_set(date, boolean);
--   drop function if exists public.staff_away_days(date, date); drop function if exists public._staff_self();
--   drop table if exists public.staff_away;
--   and take 'staff_my_shifts', 'staff_away_set' out of _pii_min_rpcs and _bikecrew_rpcs and the 'phone' branch out of
--   staff_team_set_profile;
--   delete from supabase_migrations.schema_migrations where version = '20261231170900';
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main

begin;
set local lock_timeout = '5s';

create table if not exists public.staff_away (
  user_id uuid not null,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index if not exists staff_away_day on public.staff_away (day);
alter table public.staff_away enable row level security;
revoke all on table public.staff_away from public, anon, authenticated;
comment on table public.staff_away is 'Days a person on the team cannot work, marked by themselves (20261231170900). Read and written through functions only.';

-- the signed-in account, when it is a working staff account (its second step done when it owes one); access hours aside
create or replace function public._staff_self()
returns uuid
language sql stable security definer set search_path = public
as $$
  select s.user_id from staff s
   where s.user_id = auth.uid() and s.disabled_at is null and s.role is distinct from 'volunteer'
     and (not s.mfa_need or coalesce(auth.jwt() ->> 'aal', '') = 'aal2')
$$;
revoke all on function public._staff_self() from public, anon, authenticated;

create or replace function public.staff_away_set(p_day date, p_on boolean)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_uid uuid := _staff_self(); v_today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if v_uid is null then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if _staff_owner() then raise exception 'VIEW_ONLY' using errcode = '42501'; end if; -- the Owner role only looks
  if p_day is null or p_on is null or p_day < v_today or p_day > v_today + 366 then
    raise exception 'BAD_DAY' using errcode = '22023';
  end if;
  if p_on then
    insert into staff_away (user_id, day) values (v_uid, p_day) on conflict do nothing;
  else
    delete from staff_away where user_id = v_uid and day = p_day;
  end if;
  return jsonb_build_object('ok', true, 'away',
    coalesce((select jsonb_agg(a.day order by a.day) from staff_away a where a.user_id = v_uid and a.day >= v_today), '[]'::jsonb));
end $$;
revoke all on function public.staff_away_set(date, boolean) from public, anon, authenticated;
grant execute on function public.staff_away_set(date, boolean) to authenticated;

create or replace function public.staff_away_days(p_from date, p_to date)
returns table(user_id uuid, day date)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not (_staff_mod('queue', true) or (_staff_owner() and is_staff())) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to > p_from + 62 then raise exception 'BAD_DAY' using errcode = '22023'; end if;
  return query select a.user_id, a.day from staff_away a where a.day between p_from and p_to order by a.day;
end $$;
revoke all on function public.staff_away_days(date, date) from public, anon, authenticated;
grant execute on function public.staff_away_days(date, date) to authenticated;

create or replace function public.staff_my_shifts()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := _staff_self(); v_today date := (now() at time zone 'Asia/Riyadh')::date; v_min boolean := _staff_pii_min();
  s record; m text[]; st timestamptz; en timestamptz; v_l jsonb := '[]'::jsonb; p part_timers%rowtype; v_month jsonb; v_cust text;
begin
  if v_uid is null then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  for s in select x.*, _acc_slot_time(x.bike_slots) as tm, c.role as my_role
             from session_crew c join sessions x on x.id = c.session_id
            where c.staff_user_id = v_uid and x.cancelled_at is null and x.status <> 'deleted'
              and x.session_date ~ '^\d{4}-\d{2}-\d{2}$' and x.session_date >= to_char(v_today - 1, 'YYYY-MM-DD')
            order by x.session_date, _acc_slot_time(x.bike_slots), x.id limit 200 loop
    -- the hours as staff_my_rota_windows reads them: a night past midnight ends the next day, none written is the whole day
    m := regexp_match(coalesce(s.tm, ''), '(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})');
    if m is null then
      st := (s.session_date::date)::timestamp at time zone 'Asia/Riyadh';
      en := st + interval '1 day';
    else
      st := (s.session_date::date + make_time(least(m[1]::int, 23), least(m[2]::int, 59), 0)) at time zone 'Asia/Riyadh';
      en := (s.session_date::date + make_time(least(m[3]::int, 23), least(m[4]::int, 59), 0)) at time zone 'Asia/Riyadh';
      if en <= st then en := en + interval '1 day'; end if;
    end if;
    continue when en <= now();
    v_l := v_l || jsonb_build_array(jsonb_build_object(
      'id', s.id, 'role', s.my_role, 'starts_at', st, 'ends_at', en, 'timed', m is not null,
      'sess', jsonb_build_object('id', s.id, 'session_date', s.session_date, 'title', s.title, 'title_ar', s.title_ar,
                                 'ride_kind', s.ride_kind, 'event_kind', s.event_kind, 'needs_approval', s.needs_approval,
                                 'location', s.location, 'meet_name', s.meet_name, 'meet_name_ar', s.meet_name_ar, 'meet_url', s.meet_url,
                                 'bike_slots', case when s.tm is null then null else jsonb_build_object('_time', s.tm)::text end),
      'with', coalesce((select jsonb_agg(jsonb_build_object('n', case when v_min then _first_name(c.name) else c.name end, 'role', c.role)
                                         order by array_position(array['desk', 'bikes', 'leader', 'sweeper', 'door'], c.role), c.name)
                          from session_crew c where c.session_id = s.id and c.staff_user_id <> v_uid), '[]'::jsonb)));
  end loop;
  select * into p from part_timers where user_id = v_uid and active;
  if found then
    if p.category = 'volunteer' then
      select f.customer_id into v_cust from staff f where f.user_id = v_uid;
      v_month := to_jsonb(coalesce((select sum(h.hours) from volunteer_hours h
                   where h.customer_id = v_cust and h.voided_at is null and date_trunc('month', h.worked_on) = date_trunc('month', v_today)), 0));
    else
      v_month := to_jsonb(coalesce((select sum(h.hours) from part_timer_shifts h
                   where h.part_timer_id = v_uid and date_trunc('month', h.work_date) = date_trunc('month', v_today)), 0));
    end if;
  end if;
  return jsonb_build_object('ok', true, 'shifts', v_l, 'month_h', v_month, 'can_mark', not _staff_owner(), 'away',
    coalesce((select jsonb_agg(a.day order by a.day) from staff_away a where a.user_id = v_uid and a.day >= v_today), '[]'::jsonb));
end $$;
revoke all on function public.staff_my_shifts() from public, anon, authenticated;
grant execute on function public.staff_my_shifts() to authenticated;

-- Three live functions gain a few words each, in place: the text must hold the anchor once, or nothing is changed and it says so.
do $p$
declare f record; d text; n int;
begin
  for f in select * from (values
    ('public._pii_min_rpcs()', '''staff_clock_me'',', '''staff_clock_me'', ''staff_my_shifts'', ''staff_away_set'',', 'staff_my_shifts'),
    ('public._bikecrew_rpcs()', '''staff_clock_me'',', '''staff_clock_me'', ''staff_my_shifts'', ''staff_away_set'',', 'staff_my_shifts'),
    ('public.staff_team_set_profile(uuid,jsonb)', 'elsif k in (''skills'', ''shirt'') then',
     'elsif k = ''phone'' then
        if jsonb_typeof(v) <> ''string'' or (v #>> ''{}'') !~ ''^[0-9]{8,15}$'' then
          raise exception ''BAD_PROFILE'' using errcode = ''22023'';
        end if;
      elsif k in (''skills'', ''shirt'') then', 'k = ''phone''')) v(fn, old, new, mark) loop
    d := pg_get_functiondef(f.fn::regprocedure);
    if position(f.mark in d) > 0 then raise notice '%: already there', f.fn; continue; end if;
    n := (length(d) - length(replace(d, f.old, ''))) / length(f.old);
    if n <> 1 then raise exception '%: the text to change is there % times, not once', f.fn, n; end if;
    execute replace(d, f.old, f.new);
  end loop;
end $p$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261231170900', 'sp170_a_team') on conflict do nothing;
commit;

notify pgrst, 'reload schema';

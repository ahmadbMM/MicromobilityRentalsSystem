-- ============================================================================
-- 20261230100000_sports_day_team
--
-- Team > Open Sports Days (the user, 2026-12-30): which of a few named people attended each Open Sports Day and which
-- did not, when they came and left, and the figures of it ("visualization system to check who attended or not and stats
-- for it"). Shown to a named list of accounts only, edited by one. Additive only.
--
--  1. sports_day_people: one row an account: tracked (a column of the page), can_edit, sort. Being listed is being able
--     to open the page. Written by SQL alone; the names are never in this file (the repository is public).
--  2. sports_day_att: a person's day: attended or not, and for one attended came_at and left_at (Riyadh wall time, either
--     may be unknown). No row = nothing entered, which no figure counts. A time to leave
--     earlier than the time of coming is after midnight, and only before 06:00.
--     Neither table is granted to the app: everything goes through the two functions below.
--  3. staff_sday_book(from, to): {see:false} to an account that is not listed; else the range's Open Sports Days up to
--     today, the people and their times, and whether the caller edits.
--     staff_sday_save(day, rows): the editor's. rows = [{id, st, in, out}]; st is yes, no, or empty to clear that person's day.
--
-- An Open Sports Day is a circuit session, as the app's _rideKind reads it: not a community event, no ride_kind.
--
-- Rollback:
--   begin;
--   drop function if exists public.staff_sday_save(date, jsonb);
--   drop function if exists public.staff_sday_book(date, date);
--   drop table if exists public.sports_day_att;
--   drop table if exists public.sports_day_people;
--   delete from supabase_migrations.schema_migrations where version = '20261230100000';
--   commit;
--
-- Idempotent: safe to re-run. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

create table if not exists public.sports_day_people (
  user_id   uuid primary key,
  tracked   boolean not null default false,
  can_edit  boolean not null default false,
  sort      integer not null default 0
);
alter table public.sports_day_people enable row level security;
revoke all on public.sports_day_people from public, anon, authenticated;

create table if not exists public.sports_day_att (
  day         date not null,
  user_id     uuid not null,
  attended    boolean not null,
  came_at     time,
  left_at     time,
  updated_by  uuid,
  updated_at  timestamptz not null default now(),
  primary key (day, user_id),
  constraint sports_day_att_times check (attended or (came_at is null and left_at is null)),
  constraint sports_day_att_order check (came_at is null or left_at is null or left_at >= came_at or left_at < time '06:00')
);
alter table public.sports_day_att enable row level security;
revoke all on public.sports_day_att from public, anon, authenticated;

create or replace function public.staff_sday_book(p_from date, p_to date)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare v_edit boolean; v_today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if not coalesce(is_staff(), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  select p.can_edit into v_edit from sports_day_people p join staff s on s.user_id = p.user_id and s.disabled_at is null
   where p.user_id = auth.uid();
  if not found then return jsonb_build_object('see', false); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 370 then raise exception 'BAD_RANGE' using errcode = '22023'; end if;
  return jsonb_build_object('see', true, 'edit', v_edit,
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.user_id, 'name', coalesce(s.display_name, '')) order by p.sort, s.display_name), '[]'::jsonb)
                 from sports_day_people p join staff s on s.user_id = p.user_id where p.tracked),
    'days', (select coalesce(jsonb_agg(x.d order by x.d desc), '[]'::jsonb) from (
               select s.session_date as d from sessions s
                where s.session_date between p_from::text and least(p_to, v_today)::text
                  and s.ride_kind is null and coalesce(s.event_kind, '') <> 'community'
                  and coalesce(s.status, '') <> 'deleted' and s.cancelled_at is null and not coalesce(s.draft, false)
               union
               select a.day::text from sports_day_att a where a.day between p_from and p_to) x),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('day', a.day, 'id', a.user_id, 'yes', a.attended, 'in', to_char(a.came_at, 'HH24:MI'),
                      'out', to_char(a.left_at, 'HH24:MI'))), '[]'::jsonb)
               from sports_day_att a where a.day between p_from and p_to));
end $$;
revoke all on function public.staff_sday_book(date, date) from public, anon;
grant execute on function public.staff_sday_book(date, date) to authenticated;

create or replace function public.staff_sday_save(p_day date, p_rows jsonb)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare r jsonb; v_id uuid; v_st text; v_in time; v_out time;
begin
  if not coalesce(is_staff(), false) or not exists (select 1 from sports_day_people p join staff s on s.user_id = p.user_id
       and s.disabled_at is null where p.user_id = auth.uid() and p.can_edit) then
    raise exception 'EDITOR_ONLY' using errcode = '42501';
  end if;
  if p_day is null or p_day > (now() at time zone 'Asia/Riyadh')::date
     or not (exists (select 1 from sports_day_att a where a.day = p_day)
             or exists (select 1 from sessions s where s.session_date = p_day::text and s.ride_kind is null
                          and coalesce(s.event_kind, '') <> 'community' and coalesce(s.status, '') <> 'deleted')) then
    raise exception 'BAD_DAY' using errcode = '22023';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'BAD_ROWS' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_id := (r->>'id')::uuid;
    v_st := coalesce(r->>'st', '');
    if v_st not in ('yes', 'no', '') then raise exception 'BAD_ROWS' using errcode = '22023'; end if;
    v_in := case when v_st = 'yes' then nullif(r->>'in', '')::time end;
    v_out := case when v_st = 'yes' then nullif(r->>'out', '')::time end;
    if not exists (select 1 from sports_day_people p where p.user_id = v_id and p.tracked) then
      raise exception 'BAD_PERSON' using errcode = '22023';
    end if;
    if v_out < v_in and v_out >= time '06:00' then
      raise exception 'BAD_TIME' using errcode = '22023';
    end if;
    if v_st = '' then
      delete from sports_day_att a where a.day = p_day and a.user_id = v_id;
    else
      insert into sports_day_att (day, user_id, attended, came_at, left_at, updated_by)
      values (p_day, v_id, v_st = 'yes', v_in, v_out, auth.uid())
      on conflict (day, user_id) do update
        set attended = excluded.attended, came_at = excluded.came_at, left_at = excluded.left_at, updated_by = excluded.updated_by, updated_at = now()
        where (sports_day_att.attended, sports_day_att.came_at, sports_day_att.left_at)
              is distinct from (excluded.attended, excluded.came_at, excluded.left_at);
    end if;
  end loop;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.staff_sday_save(date, jsonb) from public, anon;
grant execute on function public.staff_sday_save(date, jsonb) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261230100000', 'sports_day_team')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

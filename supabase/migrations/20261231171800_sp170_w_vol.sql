-- The volunteer portal's round of 30 December 2026 (options 114, 115, 118, 119, 120, 121, 122; 117 uses the work points
-- functions that are there).
--
--   * volunteer_shifts: late_min, late_at ("Running late", 10, 20 or 30 minutes) and kept_in, kept_at (an arrival tapped
--     without signal: the time tapped, and when it came in).
--   * volunteer_places: written once per place by staff. say = the words that say where you are, aid = the first-aid point,
--     asks = up to ten short answers to what riders ask. EMPTY until staff fill it, and the portal shows nothing then.
--   * volunteer_settings.data.role_says: one sentence per role, EMPTY until staff write it.
--   * volunteer_me (each shift), volunteer_opportunities, volunteer_team: new keys beside the old ones.
--   * volunteer_late, volunteer_arrive_kept, volunteer_ticket_day: the volunteer's own. staff_volunteer_place_save,
--     staff_volunteer_role_say: staff who edit Volunteers.
--
-- To undo: put back volunteer_me, volunteer_opportunities(), volunteer_team and _vol_shift_reset without the text added below and drop the
-- functions below. The columns and the table can stay: nothing else reads them.
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main
begin;
set local lock_timeout = '5s';

alter table public.volunteer_shifts add column if not exists late_min integer;
alter table public.volunteer_shifts add column if not exists late_at timestamptz;
alter table public.volunteer_shifts add column if not exists kept_in timestamptz;
alter table public.volunteer_shifts add column if not exists kept_at timestamptz;
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'volunteer_shifts_late_min_check' and conrelid = 'public.volunteer_shifts'::regclass) then
    alter table public.volunteer_shifts add constraint volunteer_shifts_late_min_check check (late_min in (10, 20, 30));
  end if;
end $c$;

create table if not exists public.volunteer_places (
  place_id   text primary key references public.places(id) on update cascade on delete cascade,
  say        text check (char_length(say) <= 160),
  say_ar     text check (char_length(say_ar) <= 160),
  aid        text check (char_length(aid) <= 200),
  aid_ar     text check (char_length(aid_ar) <= 200),
  asks       jsonb not null default '[]'::jsonb check (jsonb_typeof(asks) = 'array' and jsonb_array_length(asks) <= 10),
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.volunteer_places enable row level security;
revoke all on public.volunteer_places from public, anon, authenticated;
grant select on public.volunteer_places to authenticated;
do $p$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'volunteer_places' and policyname = 'staff read') then
    create policy "staff read" on public.volunteer_places for select to authenticated using ((select _staff_mod('volunteers')));
  end if;
end $p$;

-- The place a session is at: the one staff picked for it, else the place its location names, else its kind's own.
create or replace function public._vol_place(p_kind text, p_location text, p_slots text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(
    (select p.id from places p where p.id = _sess_place(p_slots)),
    (select p.id from places p
      where nullif(btrim(coalesce(p_location, '')), '') is not null
        and lower(btrim(p_location)) in (lower(p.name), lower(coalesce(p.name_ar, '')), p.id) order by p.id limit 1),
    (select p.id from places p
      where p.id = case when coalesce(p_kind, '') in ('', 'jcc') then 'jcc' when p_kind = 'saturday' then 'saturday' end))
$function$;

-- The sentences staff wrote for these roles, by the role's name as the session has it; null when there is none.
create or replace function public._vol_role_says(p_names text[])
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select jsonb_object_agg(n.name, r.value)
    from (select distinct x as name from unnest(coalesce(p_names, '{}'::text[])) x where btrim(coalesce(x, '')) <> '') n
    join lateral (select e.value from jsonb_each(case when jsonb_typeof(_vol_settings() -> 'role_says') = 'object' then _vol_settings() -> 'role_says' else '{}'::jsonb end) e
                   where e.key = lower(btrim(n.name)) and jsonb_typeof(e.value) = 'object' limit 1) r on true
$function$;

-- What one shift carries for the day (volunteer_me): only for its own team, and the place only once it is revealed.
create or replace function public._vol_day_facts(p_shift bigint)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select jsonb_build_object(
    'late_min', sh.late_min, 'late_at', sh.late_at, 'kept_in', sh.kept_in, 'kept_at', sh.kept_at,
    'scans', case when t.team then coalesce((w.caps ->> 'checkin')::boolean, false) end,
    'role_says', _vol_role_says(array(select sh.role union select y.name from _vol_slots(sh.session_id, coalesce(sh.slots, '{}')) y)),
    'place', case when t.team and (s.reveal_at is null or s.reveal_at <= now()) then
      (select jsonb_build_object('say', p.say, 'say_ar', p.say_ar, 'aid', p.aid, 'aid_ar', p.aid_ar, 'asks', p.asks)
         from volunteer_places p where p.place_id = _vol_place(s.ride_kind, s.location, s.bike_slots)) end)
    from volunteer_shifts sh
    join sessions s on s.id = sh.session_id
    join volunteer_sessions w on w.session_id = sh.session_id
    cross join lateral (select sh.status in ('accepted', 'done') as team) t
   where sh.id = p_shift
$function$;

-- The three answers, on their live text: one line each, and nothing changes when the line is already there.
do $patch$
declare r record; d text;
begin
  for r in select * from (values
    ('public.volunteer_me(text,text)', '_vol_day_facts(',
     $a$'ends_at', case when a.team then a.ends_at end)$a$, $b$'ends_at', case when a.team then a.ends_at end) || coalesce(_vol_day_facts(sh.id), '{}'::jsonb)$b$),
    ('public.volunteer_opportunities()', '_vol_role_says(',
     $a$'skills_ar', w.skills_ar, 'gender', w.gender$a$, $b$'skills_ar', w.skills_ar, 'gender', w.gender,
           'role_says', _vol_role_says(w.roles || array(select e ->> 'name' from jsonb_array_elements(w.role_needs) e))$b$),
    ('public.volunteer_team(text,text,text)', '''late_min''',
     $a$'briefed', sh.briefed_at is not null)$a$, $b$'briefed', sh.briefed_at is not null,
            'late_min', sh.late_min)$b$),
    -- asking again starts with no "Running late" from before
    ('public._vol_shift_reset()', 'late_min',
     $a$then new.coming_at := null; end if;$a$, $b$then new.coming_at := null; end if;
      if new.late_at is not distinct from old.late_at then new.late_min := null; new.late_at := null; end if;$b$)) x(f, has, a, b)
  loop
    d := pg_get_functiondef(r.f::regprocedure);
    if position(r.has in d) > 0 then raise notice 'sp170_w_vol: % has its line already', r.f; continue; end if;
    if (length(d) - length(replace(d, r.a, ''))) <> length(r.a) then raise exception 'sp170_w_vol: % has not its one anchor; nothing changed', r.f; end if;
    execute replace(d, r.a, r.b);
  end loop;
end $patch$;

-- "Running late": 10, 20 or 30 minutes, from three hours before the start until they arrive; null takes it back.
create or replace function public.volunteer_late(p_id text, p_token text, p_session text, p_min integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare sh volunteer_shifts%rowtype; w volunteer_sessions%rowtype; s record; _start timestamptz;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then raise exception 'VOL_TOKEN' using errcode = '42501'; end if;
  if p_min is not null and p_min not in (10, 20, 30) then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  select * into sh from volunteer_shifts where session_id = p_session and customer_id = p_id for update;
  if not found or sh.status <> 'accepted' then raise exception 'VOL_NOT_ACCEPTED' using errcode = '42501'; end if;
  if sh.clock_in is not null and (sh.clock_out is null or sh.slots is null) then raise exception 'VOL_ALREADY_IN' using errcode = 'P0001'; end if;
  select * into w from volunteer_sessions where session_id = p_session;
  select x.session_date, x.bike_slots, x.cancelled_at into s from sessions x where x.id = p_session;
  if s.cancelled_at is not null or not w.enabled or now() >= w.closes_at then raise exception 'VOL_CLOSED' using errcode = '42501'; end if;
  -- the slot still to come or under way, else the session's time, else when volunteers may start
  _start := coalesce((select min(x.f) from _vol_slots(p_session, coalesce(sh.slots, '{}')) x where x.t > now()),
                     _vol_session_start(s.session_date, s.bike_slots), _vol_starts(w.opens_at, s.session_date));
  if now() < _start - interval '3 hours' then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'early'; end if;
  update volunteer_shifts set late_min = p_min, late_at = case when p_min is null then null else now() end, updated_at = now()
   where id = sh.id returning * into sh;
  return jsonb_build_object('ok', true, 'late_min', sh.late_min, 'late_at', sh.late_at);
end $function$;

-- "I have arrived" tapped without signal and sent once it is back. p_ago: how many seconds ago it was tapped, by the
-- phone's own clock both times, so a clock set wrong moves nothing. It counts for up to two hours. The time tapped becomes
-- the arrival, and kept_at says when it came in: staff see both and can correct the times as always.
create or replace function public.volunteer_arrive_kept(p_id text, p_token text, p_session text, p_ago integer, p_code text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare w volunteer_sessions%rowtype; sh volunteer_shifts%rowtype; s record; r jsonb; _at timestamptz; _opens timestamptz;
begin
  if p_ago is null or p_ago < 0 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  perform _vol_account(p_id, p_token);
  if p_ago > 7200 then raise exception 'VOL_KEPT_OLD' using errcode = 'P0001'; end if;
  select * into w from volunteer_sessions where session_id = p_session;
  if not found or not w.enabled then raise exception 'VOL_CLOSED' using errcode = '42501'; end if;
  select x.session_date, x.cancelled_at into s from sessions x where x.id = p_session;
  _opens := _vol_starts(w.opens_at, s.session_date);
  _at := greatest(now() - make_interval(secs => p_ago), _opens);
  if s.cancelled_at is not null or now() < _opens or _at >= w.closes_at then raise exception 'VOL_CLOSED' using errcode = '42501'; end if;
  select * into sh from volunteer_shifts where session_id = p_session and customer_id = p_id for update;
  if not found or sh.status not in ('accepted', 'done') then raise exception 'VOL_NOT_ACCEPTED' using errcode = '42501'; end if;

  if now() >= w.closes_at then
    -- tapped while the page was open, sent after it closed: an event with an arrival code needs the code, which only
    -- volunteer_arrive reads, and that one is closed
    if w.arrival_code is not null or sh.status <> 'accepted' then raise exception 'VOL_CLOSED' using errcode = '42501'; end if;
    if sh.clock_in is not null then return jsonb_build_object('ok', true, 'noop', true, 'clock_in', sh.clock_in, 'clock_out', sh.clock_out); end if;
    update volunteer_shifts set clock_in = _at, kept_in = _at, kept_at = now(), updated_at = now() where id = sh.id returning * into sh;
    perform _vol_log(p_id, p_session, 'arrive');
    return jsonb_build_object('ok', true, 'clock_in', sh.clock_in, 'clock_out', sh.clock_out);
  end if;

  r := volunteer_arrive(p_id, p_token, p_session, p_code);
  if r ? 'error' then return r; end if;
  if coalesce((r ->> 'noop')::boolean, false) then
    -- in already: the work page, opened as the signal came back, clocked them in by itself (volunteer_enter). Only a mark
    -- of their own moves back to the tap, never one staff or the lead made.
    if sh.clock_in is not null and sh.clock_out is null and sh.clock_in > _at and coalesce(sh.clock_in_by, 'self') = 'self'
       and coalesce((select l.action from volunteer_log l
                      where l.customer_id = p_id and l.session_id = p_session and l.action in ('arrive', 'clock_in', 'staff_in', 'staff_times')
                      order by l.at desc, l.id desc limit 1), '') in ('arrive', 'clock_in') and w.arrival_code is null then
      update volunteer_shifts set clock_in = _at, kept_in = _at, kept_at = now(), updated_at = now() where id = sh.id returning * into sh;
    end if;
    return jsonb_build_object('ok', true, 'noop', true, 'clock_in', sh.clock_in, 'clock_out', sh.clock_out);
  end if;
  -- a first arrival, or one after finishing: back by the time the tap waited (never into the time before that finish)
  if sh.clock_in is null or (sh.clock_out is not null and _at >= sh.clock_out) then
    update volunteer_shifts set clock_in = clock_in - (now() - _at), updated_at = now() where id = sh.id;
  end if;
  update volunteer_shifts set kept_in = clock_in, kept_at = now() where id = sh.id returning * into sh;
  return jsonb_build_object('ok', true, 'clock_in', sh.clock_in, 'clock_out', sh.clock_out);
end $function$;

-- The day a ticket is for, when it is not on this session's list: its date and nothing else, to a volunteer who may look
-- tickets up here, within the scanner's own limit.
create or replace function public.volunteer_ticket_day(p_id text, p_token text, p_session text, p_ref text, p_ref_num integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare _d text[];
begin
  perform _vol_gate(p_id, p_token, p_session);
  if p_ref_num is null or coalesce(p_ref, '') !~ '^[0-9A-Za-z-]{4,8}$' then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  if (select count(*) from volunteer_log l where l.customer_id = p_id and l.action = 'scan' and l.at > now() - interval '10 minutes') > 200 then
    raise exception 'VOL_SLOW' using errcode = 'P0001';
  end if;
  select array_agg(distinct left(s.session_date, 10)) into _d
    from queue_entries q join sessions s on s.id = q.session_id
   where q.queue_num = p_ref_num and lower(q.id) like lower(p_ref) || '%' and q.session_id <> p_session
     and q.status in ('waiting', 'waitlist', 'active', 'done') and s.session_date ~ '^\d{4}-\d{2}-\d{2}';
  return jsonb_build_object('ok', true, 'date', case when cardinality(_d) = 1 then _d[1] end);
end $function$;

-- Staff: a place's words. Only the keys sent change; an empty text empties it.
create or replace function public.staff_volunteer_place_save(p_place text, p_data jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v volunteer_places%rowtype; _d jsonb := '{}'::jsonb; k text; e jsonb; _t text; _row jsonb; _asks jsonb;
begin
  if not (select _staff_mod('volunteers', true)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  if not exists (select 1 from places p where p.id = p_place) then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  foreach k in array array['say', 'say_ar', 'aid', 'aid_ar'] loop
    continue when not (p_data ? k);
    if jsonb_typeof(p_data -> k) not in ('string', 'null') then raise exception 'BAD_INPUT' using errcode = '22023', detail = k; end if;
    _t := nullif(btrim(coalesce(p_data ->> k, '')), '');
    if char_length(_t) > (case when k like 'say%' then 160 else 200 end) then raise exception 'BAD_INPUT' using errcode = '22023', detail = k; end if;
    _d := _d || jsonb_build_object(k, _t);
  end loop;
  if p_data ? 'asks' then
    if jsonb_typeof(p_data -> 'asks') <> 'array' or jsonb_array_length(p_data -> 'asks') > 10 then
      raise exception 'BAD_INPUT' using errcode = '22023', detail = 'asks';
    end if;
    _asks := '[]'::jsonb;
    for e in select x from jsonb_array_elements(p_data -> 'asks') x loop
      if jsonb_typeof(e) <> 'object' then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'asks'; end if;
      _row := '{}'::jsonb;
      foreach k in array array['q', 'q_ar', 'a', 'a_ar'] loop
        _t := nullif(btrim(coalesce(e ->> k, '')), '');
        if char_length(_t) > (case when k like 'q%' then 80 else 240 end) then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'asks'; end if;
        _row := _row || jsonb_build_object(k, _t);
      end loop;
      -- a question with no answer in either language is not kept
      continue when coalesce(_row ->> 'q', _row ->> 'q_ar') is null or coalesce(_row ->> 'a', _row ->> 'a_ar') is null;
      _asks := _asks || jsonb_build_array(_row);
    end loop;
  end if;
  insert into volunteer_places as p (place_id, say, say_ar, aid, aid_ar, asks, updated_by)
  values (p_place, _d ->> 'say', _d ->> 'say_ar', _d ->> 'aid', _d ->> 'aid_ar', coalesce(_asks, '[]'::jsonb), _vol_op())
  on conflict (place_id) do update set
    say    = case when _d ? 'say'    then excluded.say    else p.say end,
    say_ar = case when _d ? 'say_ar' then excluded.say_ar else p.say_ar end,
    aid    = case when _d ? 'aid'    then excluded.aid    else p.aid end,
    aid_ar = case when _d ? 'aid_ar' then excluded.aid_ar else p.aid_ar end,
    asks   = case when _asks is not null then _asks else p.asks end,
    updated_at = now(), updated_by = excluded.updated_by
  returning * into v;
  return jsonb_build_object('ok', true, 'place', jsonb_build_object('place_id', v.place_id, 'say', v.say, 'say_ar', v.say_ar, 'aid', v.aid, 'aid_ar', v.aid_ar, 'asks', v.asks));
end $function$;

-- Staff: a role's one sentence, in English and Arabic; both empty takes it away. Kept by the role's name, whatever its case.
create or replace function public.staff_volunteer_role_say(p_role text, p_en text, p_ar text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare _k text := lower(btrim(coalesce(p_role, ''))); _en text := nullif(btrim(coalesce(p_en, '')), ''); _ar text := nullif(btrim(coalesce(p_ar, '')), ''); _s jsonb;
begin
  if not (select _staff_mod('volunteers', true)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if _k = '' or char_length(_k) > 40 or char_length(_en) > 160 or char_length(_ar) > 160 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  insert into volunteer_settings (id, data) values (1, '{}'::jsonb) on conflict (id) do nothing;
  select case when jsonb_typeof(x.data -> 'role_says') = 'object' then x.data -> 'role_says' else '{}'::jsonb end into _s from volunteer_settings x where x.id = 1 for update;
  _s := case when _en is null and _ar is null then _s - _k else _s || jsonb_build_object(_k, jsonb_build_object('en', _en, 'ar', _ar)) end;
  update volunteer_settings set data = data || jsonb_build_object('role_says', _s), updated_at = now(), updated_by = _vol_op() where id = 1;
  return jsonb_build_object('ok', true, 'role_says', _s);
end $function$;

revoke all on function public._vol_place(text, text, text) from public, anon, authenticated;
revoke all on function public._vol_role_says(text[]) from public, anon, authenticated;
revoke all on function public._vol_day_facts(bigint) from public, anon, authenticated;
revoke all on function public.volunteer_late(text, text, text, integer) from public, anon, authenticated;
revoke all on function public.volunteer_arrive_kept(text, text, text, integer, text) from public, anon, authenticated;
revoke all on function public.volunteer_ticket_day(text, text, text, text, integer) from public, anon, authenticated;
revoke all on function public.staff_volunteer_place_save(text, jsonb) from public, anon, authenticated;
revoke all on function public.staff_volunteer_role_say(text, text, text) from public, anon, authenticated;
grant execute on function public.volunteer_late(text, text, text, integer) to anon, authenticated;
grant execute on function public.volunteer_arrive_kept(text, text, text, integer, text) to anon, authenticated;
grant execute on function public.volunteer_ticket_day(text, text, text, text, integer) to anon, authenticated;
grant execute on function public.staff_volunteer_place_save(text, jsonb) to authenticated;
grant execute on function public.staff_volunteer_role_say(text, text, text) to authenticated;

do $chk$
begin
  if exists (select 1 from pg_proc p where p.oid in ('public.volunteer_me(text,text)'::regprocedure, 'public.volunteer_opportunities()'::regprocedure,
                                                     'public.volunteer_team(text,text,text)'::regprocedure)
               and (not p.prosecdef or p.proconfig is null or not has_function_privilege('anon', p.oid, 'execute'))) then
    raise exception 'sp170_w_vol: a function lost SECURITY DEFINER, its search_path or its grant';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261231171800', 'sp170_w_vol') on conflict (version) do nothing;
commit;
notify pgrst, 'reload schema';

-- ============================================================================
-- 20261231170800_sp170_a_events (round sp170, 30 December 2026: options 58, 60, 64 and 65 of the staff page)
--
--  1. event_tasks: the plan of a race or a trip. One row a task: what, by when, who, done or not. A task taken off keeps its
--     row (removed_at). Staff who may change Bookings write the plan; the person a task is given to may tick it too.
--     staff_event_brief(): what is left on each event and the signed-in person's own tasks due today or late (the Dashboard).
--     staff_event_plan(session): one event's tasks, the people a task can be given to, and its villas.
--     staff_event_task_add(session, rows) / staff_event_task_set(id, patch): the two writes.
--     The usual tasks of a race and of a trip are staff_options 'event_plans' (Settings > Business, admins only); no list is
--     written here: it is empty until an admin fills it.
--  2. event_villas: a trip's villas and their beds, one row a session. staff_villas_set(session, villas, was) writes them, and
--     a villa given another name takes its members along. Who sleeps where stays queue_entries.villa (staff_set_al_villa).
--     No villa is written here.
--  3. The switch that stops new bookings. staff_book_stop(until, en, ar), admins only: kept in staff_options 'biz' and, for the
--     two sites, in site_content 'biz.public' (key book_stop: {until, en, ar}). It always has an end, within seven days, and
--     needs a line for riders. While it is on, _book_stop_guard refuses a NEW booking or waitlist place made by a rider
--     (BOOKINGS_STOPPED, the end in the detail, the words in the hint). Staff still add riders; bookings already made, their
--     changes and their waitlist places are not touched. OFF until an admin turns it on; it ends by itself.
--     staff_set_biz learns the key, so that a save of another setting keeps the public copy.
--  4. screen_message: one line on the collection TVs, in English and Arabic, until an hour or until it is taken off.
--     screen_feed gains 'msg'; staff_screen_message() / staff_screen_message_set(en, ar, until, by) for the TV screens window.
--
-- New functions: _event_ok, _event_task_js, staff_event_brief, staff_event_plan, staff_event_task_add, staff_event_task_set,
--   staff_villas_set, _book_stop_now, _book_stop_guard, staff_book_stop, _screen_message, staff_screen_message, staff_screen_message_set.
-- Changed in place: _staff_opt_ok (+ event_plans, admins), _pii_min_rpcs (+ staff_event_brief, staff_event_task_set),
--   staff_set_biz (+ book_stop), screen_feed (+ msg).
--
-- Roll back:
--   drop trigger if exists queue_entries_book_stop on public.queue_entries;
--   drop function if exists public._book_stop_guard(), public.staff_book_stop(timestamptz,text,text), public._book_stop_now(),
--     public.staff_event_brief(), public.staff_event_plan(text), public.staff_event_task_add(text,jsonb),
--     public.staff_event_task_set(bigint,jsonb), public.staff_villas_set(text,jsonb,jsonb),
--     public.staff_screen_message(), public.staff_screen_message_set(text,text,timestamptz,text);
--   in screen_feed take the line '|| _screen_message()' out, then drop function public._screen_message();
--   take the added words out of _staff_opt_ok, _pii_min_rpcs and staff_set_biz;
--   the tables event_tasks, event_villas and screen_message may stay: nothing reads them then.
-- Runs twice without harm.
-- ============================================================================
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main

begin;
set local lock_timeout = '5s';

-- ── 1. The plan of a race or a trip ──────────────────────────────────────────────────────────────
create table if not exists public.event_tasks (
  id bigint generated always as identity primary key,
  -- a foreign key, so that staff_move_session takes the plan along when the date moves
  session_id text not null references public.sessions(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  due_on date,
  who uuid,
  done_at timestamptz,
  done_by_name text,
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  created_by_name text,
  updated_at timestamptz not null default now()
);
create index if not exists event_tasks_session on public.event_tasks (session_id);
create index if not exists event_tasks_who on public.event_tasks (who) where done_at is null and removed_at is null;
alter table public.event_tasks enable row level security;
revoke all on table public.event_tasks from public, anon, authenticated;
comment on table public.event_tasks is 'The plan of a race or a trip: its tasks, each with a date and a person (20261231170800). Read and written through functions only.';

create table if not exists public.event_villas (
  session_id text primary key references public.sessions(id) on delete cascade,
  villas jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by_name text
);
alter table public.event_villas enable row level security;
revoke all on table public.event_villas from public, anon, authenticated;
comment on table public.event_villas is 'A trip''s villas and their beds, [{n, b}] (20261231170800). Read and written through functions only.';

-- A race or a trip that is still there. The kinds are the app's (_evxKind).
create or replace function public._event_ok(p_session text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from sessions s where s.id = p_session and coalesce(s.status, '') <> 'deleted'
                   and s.ride_kind in ('runher', 'defe5k', 'rm10k', 'vlap', 'arena', 'ktri', 't100r', 'alula', 'ktbus'))
$$;
revoke all on function public._event_ok(text) from public, anon, authenticated;

create or replace function public._event_task_js(t public.event_tasks)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('id', t.id, 'sid', t.session_id, 'title', t.title, 'due', t.due_on, 'who', t.who,
    'who_name', (select coalesce(nullif(btrim(s.display_name), ''), '') from staff s where s.user_id = t.who),
    'done_at', t.done_at, 'done_by', t.done_by_name)
$$;
revoke all on function public._event_task_js(public.event_tasks) from public, anon, authenticated;

create or replace function public.staff_event_brief()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare v_day date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true, 'stop', _book_stop_now(),
    'mine', coalesce((select jsonb_agg(_event_task_js(t) order by t.due_on, t.id)
                        from event_tasks t join sessions s on s.id = t.session_id
                       where t.who = auth.uid() and t.done_at is null and t.removed_at is null and t.due_on <= v_day
                         and s.cancelled_at is null and coalesce(s.status, '') <> 'deleted'), '[]'::jsonb),
    'left', coalesce((select jsonb_object_agg(x.session_id, jsonb_build_object('n', x.n, 'late', x.late, 'all', x.a))
                        from (select t.session_id, count(*) filter (where t.done_at is null) as n,
                                     count(*) filter (where t.done_at is null and t.due_on < v_day) as late, count(*) as a
                                from event_tasks t where t.removed_at is null group by t.session_id) x), '{}'::jsonb));
end $$;
revoke all on function public.staff_event_brief() from public, anon, authenticated;
grant execute on function public.staff_event_brief() to authenticated;

create or replace function public.staff_event_plan(p_session text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not _staff_mod('queue') then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if not _event_ok(p_session) then return jsonb_build_object('ok', false, 'error', 'not_event'); end if;
  return jsonb_build_object('ok', true,
    'tasks', coalesce((select jsonb_agg(_event_task_js(t) order by t.due_on nulls last, t.id)
                         from event_tasks t where t.session_id = p_session and t.removed_at is null), '[]'::jsonb),
    -- who a task can be given to: the accounts that have a Dashboard to see it on
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', s.user_id, 'name', coalesce(nullif(btrim(s.display_name), ''), split_part(u.email::text, '@', 1)))
                                         order by coalesce(nullif(btrim(s.display_name), ''), u.email::text))
                          from staff s left join auth.users u on u.id = s.user_id
                         where s.disabled_at is null and coalesce(s.role, '') not in ('volunteer', 'door', 'bikecrew', 'owner')), '[]'::jsonb),
    'villas', coalesce((select v.villas from event_villas v where v.session_id = p_session), '[]'::jsonb));
end $$;
revoke all on function public.staff_event_plan(text) from public, anon, authenticated;
grant execute on function public.staff_event_plan(text) to authenticated;

-- p_rows: [{title, due, who}], one for a task typed by hand, several when the plan starts from the usual tasks.
create or replace function public.staff_event_task_add(p_session text, p_rows jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare r jsonb; v_title text; v_due date; v_who uuid; v_me text; t event_tasks; v_out jsonb := '[]'::jsonb;
begin
  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if not _event_ok(p_session) then return jsonb_build_object('ok', false, 'error', 'not_event'); end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 60 then
    raise exception 'BAD_TASK' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('event_tasks:' || p_session));
  if (select count(*) from event_tasks x where x.session_id = p_session and x.removed_at is null) + jsonb_array_length(p_rows) > 200 then
    raise exception 'TOO_MANY' using errcode = '22023';
  end if;
  -- a list is started once: a second tap, or another desk's, finds the plan there
  if jsonb_array_length(p_rows) > 1 and exists (select 1 from event_tasks x where x.session_id = p_session and x.removed_at is null) then
    return jsonb_build_object('ok', false, 'error', 'started');
  end if;
  v_me := coalesce((select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()), auth.jwt() ->> 'email', 'staff');
  for r in select * from jsonb_array_elements(p_rows) loop
    v_title := left(btrim(regexp_replace(coalesce(r ->> 'title', ''), '\s+', ' ', 'g')), 200);
    if v_title = '' then raise exception 'BAD_TASK' using errcode = '22023'; end if;
    begin
      v_due := nullif(r ->> 'due', '')::date; v_who := nullif(r ->> 'who', '')::uuid;
    exception when others then raise exception 'BAD_TASK' using errcode = '22023'; end;
    if v_who is not null and not exists (select 1 from staff s where s.user_id = v_who and s.disabled_at is null) then
      raise exception 'BAD_PERSON' using errcode = '22023';
    end if;
    insert into event_tasks (session_id, title, due_on, who, created_by_name) values (p_session, v_title, v_due, v_who, left(v_me, 120))
      returning * into t;
    v_out := v_out || jsonb_build_array(_event_task_js(t));
  end loop;
  return jsonb_build_object('ok', true, 'tasks', v_out);
end $$;
revoke all on function public.staff_event_task_add(text, jsonb) from public, anon, authenticated;
grant execute on function public.staff_event_task_add(text, jsonb) to authenticated;

-- p_patch: any of title, due, who, done (true / false), removed (true / false). The person a task is given to may send done alone.
create or replace function public.staff_event_task_set(p_id bigint, p_patch jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare t event_tasks; v_me text; v_ed boolean := coalesce(_staff_mod('queue', true), false);
begin
  if not is_staff() or exists (select 1 from staff s where s.user_id = auth.uid() and s.role = 'owner') then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' or exists (select 1 from jsonb_object_keys(p_patch) k where k not in ('title', 'due', 'who', 'done', 'removed')) then
    raise exception 'BAD_TASK' using errcode = '22023';
  end if;
  select * into t from event_tasks where id = p_id for update;
  if t.id is null then
    if v_ed then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if not v_ed and (t.who is distinct from auth.uid() or (p_patch - 'done') <> '{}'::jsonb) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if t.removed_at is not null and not (p_patch ? 'removed') then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if p_patch ? 'title' then
    t.title := left(btrim(regexp_replace(coalesce(p_patch ->> 'title', ''), '\s+', ' ', 'g')), 200);
    if t.title = '' then raise exception 'BAD_TASK' using errcode = '22023'; end if;
  end if;
  begin
    if p_patch ? 'due' then t.due_on := nullif(p_patch ->> 'due', '')::date; end if;
    if p_patch ? 'who' then t.who := nullif(p_patch ->> 'who', '')::uuid; end if;
  exception when others then raise exception 'BAD_TASK' using errcode = '22023'; end;
  if p_patch ? 'who' and t.who is not null and not exists (select 1 from staff s where s.user_id = t.who and s.disabled_at is null) then
    raise exception 'BAD_PERSON' using errcode = '22023';
  end if;
  if p_patch ? 'done' then
    if (p_patch ->> 'done') = 'true' then
      if t.done_at is null then
        v_me := coalesce((select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()), auth.jwt() ->> 'email', 'staff');
        t.done_at := now(); t.done_by_name := left(v_me, 120);
      end if;
    else t.done_at := null; t.done_by_name := null; end if;
  end if;
  if p_patch ? 'removed' then t.removed_at := case when (p_patch ->> 'removed') = 'true' then coalesce(t.removed_at, now()) end; end if;
  update event_tasks x set title = t.title, due_on = t.due_on, who = t.who, done_at = t.done_at, done_by_name = t.done_by_name,
         removed_at = t.removed_at, updated_at = now() where x.id = t.id;
  return jsonb_build_object('ok', true, 'task', _event_task_js(t));
end $$;
revoke all on function public.staff_event_task_set(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.staff_event_task_set(bigint, jsonb) to authenticated;

-- ── 2. The villas of a trip ──────────────────────────────────────────────────────────────────────
-- p_villas: [{n: name, b: beds, was: its name until now}]; p_was: the list this page read, so that two people do not undo each other.
create or replace function public.staff_villas_set(p_session text, p_villas jsonb, p_was jsonb default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare r jsonb; v_n text; v_b int; v_new jsonb := '[]'::jsonb; v_cur jsonb; v_names text[] := '{}'; v_me text; v_moved int := 0;
begin
  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  perform 1 from sessions s where s.id = p_session and s.ride_kind = 'alula' for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_trip'); end if;
  if p_villas is null or jsonb_typeof(p_villas) <> 'array' or jsonb_array_length(p_villas) > 60 then raise exception 'BAD_VILLA' using errcode = '22023'; end if;
  select v.villas into v_cur from event_villas v where v.session_id = p_session;
  v_cur := coalesce(v_cur, '[]'::jsonb);
  if p_was is not null and p_was <> v_cur then return jsonb_build_object('ok', false, 'error', 'changed', 'villas', v_cur); end if;
  for r in select * from jsonb_array_elements(p_villas) loop
    v_n := left(btrim(regexp_replace(coalesce(r ->> 'n', ''), '\s+', ' ', 'g')), 60);
    if v_n = '' or coalesce(r ->> 'b', '') !~ '^\d{1,2}$' then raise exception 'BAD_VILLA' using errcode = '22023'; end if;
    v_b := (r ->> 'b')::int;
    if v_b < 1 or lower(v_n) = any(v_names) then raise exception 'BAD_VILLA' using errcode = '22023'; end if;
    v_names := v_names || lower(v_n);
    v_new := v_new || jsonb_build_array(jsonb_build_object('n', v_n, 'b', v_b));
  end loop;
  -- a new name takes the villa's members along, all in one statement (two villas may swap names)
  update queue_entries q set villa = m.n
    from (select distinct on (x ->> 'was') x ->> 'was' as was, left(btrim(regexp_replace(x ->> 'n', '\s+', ' ', 'g')), 60) as n
            from jsonb_array_elements(p_villas) x where coalesce(x ->> 'was', '') <> '') m
   where q.session_id = p_session and q.villa = m.was and m.n <> m.was;
  get diagnostics v_moved = row_count;
  v_me := coalesce((select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()), auth.jwt() ->> 'email', 'staff');
  insert into event_villas (session_id, villas, updated_at, updated_by_name) values (p_session, v_new, now(), left(v_me, 120))
    on conflict (session_id) do update set villas = excluded.villas, updated_at = excluded.updated_at, updated_by_name = excluded.updated_by_name;
  return jsonb_build_object('ok', true, 'villas', v_new, 'moved', v_moved);
end $$;
revoke all on function public.staff_villas_set(text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.staff_villas_set(text, jsonb, jsonb) to authenticated;

-- ── 3. No new bookings until an hour ─────────────────────────────────────────────────────────────
-- What is on now, {until, en, ar}, or null. An entry without a readable end, or past it, is off.
create or replace function public._book_stop_now()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare b jsonb; u timestamptz;
begin
  select o.items -> 'book_stop' into b from staff_options o where o.key = 'biz' and jsonb_typeof(o.items) = 'object';
  if b is null or jsonb_typeof(b) <> 'object' then return null; end if;
  begin u := (b ->> 'until')::timestamptz; exception when others then return null; end;
  if u is null or not isfinite(u) or u <= now() then return null; end if;
  return b;
end $$;
revoke all on function public._book_stop_now() from public, anon, authenticated;

create or replace function public._book_stop_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare b jsonb;
begin
  b := _book_stop_now();
  if b is null then return new; end if;
  -- a rider's own request only: staff and the desk, the server's jobs, the service role and the SQL editor pass
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') or coalesce((select is_staff()), false) then return new; end if;
  raise exception 'BOOKINGS_STOPPED' using errcode = 'P0001',
    detail = to_char((b ->> 'until')::timestamptz at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    hint = jsonb_build_object('en', coalesce(b ->> 'en', ''), 'ar', coalesce(b ->> 'ar', ''))::text;
end $$;
revoke all on function public._book_stop_guard() from public, anon, authenticated;
drop trigger if exists queue_entries_book_stop on public.queue_entries;
create trigger queue_entries_book_stop before insert on public.queue_entries
  for each row execute function public._book_stop_guard();

-- p_until null: bookings open again now. Otherwise the hour it ends by itself, within seven days, and at least one line for riders.
create or replace function public.staff_book_stop(p_until timestamptz default null, p_en text default null, p_ar text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v jsonb; v_who text; v_en text; v_ar text;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_until is not null then
    if not isfinite(p_until) or p_until <= now() or p_until > now() + interval '7 days' then raise exception 'BAD_UNTIL' using errcode = '22023'; end if;
    v_en := left(btrim(regexp_replace(coalesce(p_en, ''), '\s+', ' ', 'g')), 160);
    v_ar := left(btrim(regexp_replace(coalesce(p_ar, ''), '\s+', ' ', 'g')), 160);
    if v_en = '' and v_ar = '' then raise exception 'NEED_WORDS' using errcode = '22023'; end if;
    v := jsonb_build_object('until', to_char(p_until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'en', v_en, 'ar', v_ar);
  end if;
  select coalesce(nullif(btrim(s.display_name), ''), u.email) into v_who
    from staff s left join auth.users u on u.id = s.user_id where s.user_id = auth.uid();
  v_who := left(coalesce(v_who, 'admin'), 80);
  insert into staff_options (key, items, updated_at) values ('biz', case when v is null then '{}'::jsonb else jsonb_build_object('book_stop', v) end, now())
    on conflict (key) do update set updated_at = excluded.updated_at,
      items = case when jsonb_typeof(staff_options.items) = 'object' then staff_options.items - 'book_stop' else '{}'::jsonb end || excluded.items;
  insert into site_content (key, value, updated_by) values ('biz.public', case when v is null then '{}'::jsonb else jsonb_build_object('book_stop', v) end, v_who)
    on conflict (key) do update set updated_by = excluded.updated_by,
      value = case when jsonb_typeof(site_content.value) = 'object' then site_content.value - 'book_stop' else '{}'::jsonb end || excluded.value;
  insert into staff_actions (at, action, who, device, view, user_id)
    values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            left(case when v is null then 'New bookings open again'
                      else 'No new bookings until ' || to_char(p_until at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI') || ': ' || coalesce(nullif(v_en, ''), v_ar) end, 300),
            v_who, 'server', 'dashboard', auth.uid());
  return jsonb_build_object('ok', true, 'stop', v);
end $$;
revoke all on function public.staff_book_stop(timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.staff_book_stop(timestamptz, text, text) to authenticated;

-- ── 4. A message on the collection TVs ───────────────────────────────────────────────────────────
create table if not exists public.screen_message (
  id boolean primary key default true check (id),
  en text not null default '' check (char_length(en) <= 120),
  ar text not null default '' check (char_length(ar) <= 120),
  until_at timestamptz,
  by_name text,
  set_at timestamptz not null default now()
);
alter table public.screen_message enable row level security;
revoke all on table public.screen_message from public, anon, authenticated;
comment on table public.screen_message is 'The one line on the collection TVs (20261231170800); both empty = none. Read and written through functions only.';

-- {"msg": {...}} while a message stands, else {}: added to what a TV reads, so its etag moves when the message comes and goes.
create or replace function public._screen_message()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce((select jsonb_build_object('msg', jsonb_build_object('en', m.en, 'ar', m.ar, 'until', m.until_at))
                     from screen_message m where (m.en <> '' or m.ar <> '') and (m.until_at is null or m.until_at > now())), '{}'::jsonb)
$$;
revoke all on function public._screen_message() from public, anon, authenticated;

create or replace function public.staff_screen_message()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not _staff_mod('queue') then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  return coalesce(_screen_message() -> 'msg', '{}'::jsonb)
    || case when _screen_message() ? 'msg' then coalesce((select jsonb_build_object('by', m.by_name, 'at', m.set_at) from screen_message m), '{}'::jsonb) else '{}'::jsonb end;
end $$;
revoke all on function public.staff_screen_message() from public, anon, authenticated;
grant execute on function public.staff_screen_message() to authenticated;

-- Both lines empty: the message comes off. p_until null: it stands until it is taken off.
create or replace function public.staff_screen_message_set(p_en text, p_ar text, p_until timestamptz default null, p_by text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare v_en text := left(btrim(regexp_replace(coalesce(p_en, ''), '\s+', ' ', 'g')), 120); v_ar text := left(btrim(regexp_replace(coalesce(p_ar, ''), '\s+', ' ', 'g')), 120);
begin
  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_until is not null and (v_en <> '' or v_ar <> '') and (not isfinite(p_until) or p_until <= now() or p_until > now() + interval '30 days') then
    raise exception 'BAD_UNTIL' using errcode = '22023';
  end if;
  insert into screen_message (id, en, ar, until_at, by_name, set_at) values (true, v_en, v_ar, p_until, left(nullif(btrim(coalesce(p_by, '')), ''), 80), now())
    on conflict (id) do update set en = excluded.en, ar = excluded.ar, until_at = excluded.until_at, by_name = excluded.by_name, set_at = excluded.set_at;
  return staff_screen_message() || '{"ok":true}'::jsonb;
end $$;
revoke all on function public.staff_screen_message_set(text, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.staff_screen_message_set(text, text, timestamptz, text) to authenticated;

-- ── Four live functions gain a few words each, in place ──────────────────────────────────────────
-- The live text must hold the anchor once, or nothing is changed and it says so.
do $p$
declare f record; d text; n int;
begin
  for f in select * from (values
    ('public._staff_opt_ok(text)', '''night_checklists'')', '''night_checklists'', ''event_plans'')', '''event_plans'''),
    ('public._pii_min_rpcs()', '''staff_set_al_villa'',', '''staff_set_al_villa'', ''staff_event_brief'', ''staff_event_task_set'',', '''staff_event_brief'''),
    ('public.staff_set_biz(jsonb)', 'array[''hours_ram'',', 'array[''book_stop'',''hours_ram'',', '''book_stop'''),
    ('public.screen_feed(text,text)', 'v_etag := md5(v_body::text);', 'v_body := v_body || _screen_message();
  v_etag := md5(v_body::text);', '_screen_message()')) v(fn, old, new, mark) loop
    d := pg_get_functiondef(f.fn::regprocedure);
    if position(f.mark in d) > 0 then raise notice '%: already there', f.fn; continue; end if;
    n := (length(d) - length(replace(d, f.old, ''))) / length(f.old);
    if n <> 1 then raise exception '%: the text to change is there % times, not once', f.fn, n; end if;
    execute replace(d, f.old, f.new);
  end loop;
end $p$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261231170800', 'sp170_a_events') on conflict do nothing;
commit;

notify pgrst, 'reload schema';

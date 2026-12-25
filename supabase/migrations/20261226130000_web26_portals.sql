-- 20261226130000_web26_portals.sql
-- The volunteer portal and the vendor portal: the staff half and the database half of what the portals already know how
-- to show (both portals and the staff panel read each new key only when it is there, so the order of release is free;
-- only the switches at the end of this header wait for the portal). Same file for production and staging.
--
-- portals-4   staff_volunteer_end filled a forgotten check-out with the opportunity's cut-off. It now takes the earliest
--             of the cut-off, the volunteer's own planned leave (plan_leave) and the end of their time slot, never before
--             the check-in plus one minute. clock_out_by stays 'staff'.
-- portals-1   volunteer_sessions.children (default false), saved by staff_volunteer_details_save ('children': boolean).
--             volunteer_me and volunteer_enter answer it ONLY while the settings switch 'conduct' is on: the portal shows
--             its lines on conduct around children with it, and those wait for the owner's yes. Off by default.
-- portals-2   volunteer_concern(...): a volunteer's concern lands in the safety inbox (safety_feedback.source =
--             'volunteer', category). kind is 'unsafe' and the text is in resp_comment, so an older staff page still shows
--             it. At most five an hour from one account (VOL_SLOW). safety_mine never returns those rows.
-- portals-3   volunteer_sessions.arrival_code, switched by staff_volunteer_arrival(session, on). volunteer_arrive takes
--             p_code; a wrong code is answered, not raised, so that it counts (8 tries, then 15 minutes: LOCKED).
--             volunteer_enter never checks in by itself while a code is set.
-- portals-5   volunteer_shifts.status 'reserve': an offer made when the team is full, or while somebody is on the reserve.
-- portals-6   time slots: role_needs entries carry slot, from, to; volunteer_shifts.slots holds the ones taken; counting,
--             refusals, the automatic check-in, the reminders and the last moment to withdraw go by them.
-- portals-7   volunteer_guardians + volunteer_guardian(...): a parent's or guardian's yes for a volunteer under 18, one
--             per event. volunteer_interest asks for it (VOL_GUARDIAN) ONLY while the settings switch 'guardian' is on:
--             off by default, until the privacy notice covers it. A minor is never team lead (VOL_MINOR), switch or not.
-- portals-9   vendor_calendar days gain riders_final: every Saturday code of that ride has closed.
-- portals-10  vendor_feedback: arrived_ok, size_ok, host_again and MicroMobility's one reply; staff_vendor_feedback_reply,
--             staff_vendor_checkins (riders checked in per Saturday, for the turnout line).
-- portals-11  vendor_venues: licence_expires, cr_number. An expired licence means no new dates (reason 'licence').
-- fix links   learn_fix_get / learn_fix_submit / community_fix_get / community_fix_submit follow merged_into: a link sent
--             before a merge now reads and saves on the row that stayed, not on the hidden duplicate.
--
-- Patched in place on the live text (each old text must occur exactly once, else the file stops; skipped when the new
-- text is there): staff_volunteer_end(text) 20261107130000; staff_volunteer_details_save(text,jsonb) and
-- staff_volunteer_settings_save(jsonb), volunteer_coming(text,text,text,boolean,text), volunteer_me(text,text)
-- 20261111140000 (+20261110235400); volunteer_enter(text,text,text), _vol_tick(), _vol_brief_notes() 20261109120001;
-- _vol_brief_reset(), volunteer_brief_ack(text,text,text) 20261107131000; volunteer_interest 20261111235100 (6 arguments
-- -> 7); volunteer_arrive 20261209230000 (3 -> 4); volunteer_opportunities() 20261206230000; _vol_shift_reset()
-- 20261111140000; _vol_session_cancelled() 20261110235400; _vol_note(text,text,text,jsonb) 20261111235000;
-- staff_volunteer_shift_save 20261107130000 + 20261110235300; staff_move_session 20261119000700; staff_volunteer_lead 20261109120001;
-- staff_safety_list(text) 20261121400000; safety_mine(text,text) 20261222210600; vendor_calendar, vendor_me,
-- vendor_feedback_save (7 -> 10) 20261225100000; vendor_profile_save 20261014120000; staff_vendor_venue_save
-- 20261028120200; _vendor_check 20261003190000; the four fix functions 20261011120000, 20261222210100.
-- Written whole: staff_volunteer_roles_save(text,jsonb) 20261107130000 (never changed since).
--
-- The owner's switches, both off, in volunteer_settings.data (an admin turns them on in Volunteers > Settings):
--   conduct  = the portal's conduct lines. Turning it on asks every volunteer to accept the terms again.
--   guardian = the parent or guardian step for under 18.
-- Rollback idea: both switches off; run the sections of the files named above again. The new columns and the table may
-- stay. No row is changed or deleted here.

begin;
set local lock_timeout = '5s';

drop function if exists pg_temp._w26_sub(regprocedure, text, text);
create function pg_temp._w26_sub(p_fn regprocedure, p_old text, p_new text)
returns void language plpgsql as $h$
declare d text := pg_get_functiondef(p_fn); n int;
begin
  if position(p_new in d) > 0 then raise notice '% already has: %', p_fn, left(p_new, 60); return; end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then raise exception 'web26_portals: % expected once in %, found %', left(p_old, 90), p_fn, n; end if;
  execute replace(d, p_old, p_new);
end $h$;
-- the same function with one argument more: made from the live text of the old one, which then goes (one overload only)
drop function if exists pg_temp._w26_arg(text, text, text);
create function pg_temp._w26_arg(p_old text, p_new text, p_arg text)
returns void language plpgsql as $h$
declare f regprocedure := to_regprocedure(p_old); d text; a text;
begin
  if f is null then
    if to_regprocedure(p_new) is null then raise exception 'web26_portals: neither % nor % is there', p_old, p_new; end if;
    return;
  end if;
  if to_regprocedure(p_new) is null then
    d := pg_get_functiondef(f); a := pg_get_function_arguments(f);
    if (length(d) - length(replace(d, '(' || a || ')', ''))) / (length(a) + 2) <> 1 then
      raise exception 'web26_portals: the argument list of % is not where it should be', p_old;
    end if;
    execute replace(d, '(' || a || ')', '(' || a || ', ' || p_arg || ')');
  end if;
  execute 'drop function ' || p_old;
end $h$;

-- == 1. columns ======================================================================================================
alter table public.volunteer_sessions add column if not exists children boolean not null default false;
alter table public.volunteer_sessions add column if not exists arrival_code text;
alter table public.volunteer_shifts add column if not exists slots text[];
alter table public.volunteer_shifts add column if not exists slot_at text;
comment on column public.volunteer_sessions.children is 'Children take part in this opportunity (portals-1).';
comment on column public.volunteer_sessions.arrival_code is 'The code at the desk that proves a volunteer has arrived; null = off. Staff read it, volunteers never (portals-3).';
comment on column public.volunteer_shifts.slots is 'The time slots taken, by the slot id in volunteer_sessions.role_needs (portals-6).';
comment on column public.volunteer_shifts.slot_at is 'The slot of the last check-in (portals-6).';
alter table public.safety_feedback add column if not exists source text not null default 'rider';
alter table public.safety_feedback add column if not exists category text;
alter table public.safety_feedback alter column entry_id drop not null;
alter table public.vendor_feedback add column if not exists arrived_ok boolean;
alter table public.vendor_feedback add column if not exists size_ok boolean;
alter table public.vendor_feedback add column if not exists host_again boolean;
alter table public.vendor_feedback add column if not exists staff_reply text not null default '';
alter table public.vendor_feedback add column if not exists staff_reply_at timestamptz;
alter table public.vendor_feedback add column if not exists staff_reply_by text;
alter table public.vendor_venues add column if not exists licence_expires date;
alter table public.vendor_venues add column if not exists cr_number text;

do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'volunteer_sessions_arrival_code_check') then
    alter table public.volunteer_sessions add constraint volunteer_sessions_arrival_code_check
      check (arrival_code is null or arrival_code ~ '^[A-Z0-9]{4,12}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'safety_feedback_source_check') then
    alter table public.safety_feedback add constraint safety_feedback_source_check
      check ((source = 'rider' and entry_id is not null and category is null)
          or (source = 'volunteer' and category is not null and category in ('safety', 'injury', 'behaviour', 'other')));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'vendor_feedback_staff_reply_check') then
    alter table public.vendor_feedback add constraint vendor_feedback_staff_reply_check check (length(staff_reply) <= 1000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'vendor_venues_cr_number_check') then
    alter table public.vendor_venues add constraint vendor_venues_cr_number_check check (cr_number is null or cr_number ~ '^[0-9]{10}$');
  end if;
  if pg_get_constraintdef((select oid from pg_constraint where conname = 'volunteer_shifts_status_check'
                              and conrelid = 'public.volunteer_shifts'::regclass)) not like '%reserve%' then
    alter table public.volunteer_shifts drop constraint volunteer_shifts_status_check;
    alter table public.volunteer_shifts add constraint volunteer_shifts_status_check
      check (status in ('interested', 'reserve', 'accepted', 'declined', 'withdrawn', 'blocked', 'no_show', 'done', 'ended'));
  end if;
end $c$;

-- A parent's or guardian's yes. No client reads the table; session_id is null between the form and the offer it is for.
create table if not exists public.volunteer_guardians (
  id              bigint generated always as identity primary key,
  customer_id     text not null references public.customers(id) on update cascade on delete cascade,
  session_id      text references public.sessions(id) on update cascade on delete cascade,
  name            text not null check (char_length(name) between 3 and 80),
  relation        text not null check (relation in ('parent', 'guardian')),
  phone           text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  privacy_version text not null check (char_length(privacy_version) <= 20),
  at              timestamptz not null default now()
);
create unique index if not exists volunteer_guardians_one on public.volunteer_guardians (customer_id, (coalesce(session_id, '')));
alter table public.volunteer_guardians enable row level security;
revoke all on public.volunteer_guardians from public, anon, authenticated;

-- == 2. helpers, inside the database only =============================================================================
-- A switch of the volunteer settings that is off until an admin turns it on.
create or replace function public._vol_on(p_key text) returns boolean
language sql stable security definer set search_path = public as $$ select coalesce(_vol_settings() ->> p_key = 'true', false) $$;

-- The time slots of an opportunity: all of them, or the ones named. An entry without times lasts the whole event.
create or replace function public._vol_slots(p_session text, p_slots text[] default null)
returns table(slot text, name text, f timestamptz, t timestamptz, needed integer, filled integer)
language sql stable security definer set search_path = public as $$
  select e ->> 'slot', e ->> 'name', (e ->> 'from')::timestamptz, (e ->> 'to')::timestamptz, (e ->> 'needed')::int,
         (select count(*)::int from volunteer_shifts x
           where x.session_id = w.session_id and x.status in ('accepted', 'done') and (e ->> 'slot') = any(x.slots))
    from volunteer_sessions w cross join lateral jsonb_array_elements(w.role_needs) e
   where w.session_id = p_session and e ? 'slot' and (p_slots is null or (e ->> 'slot') = any(p_slots))
   order by 3 nulls first, 4
$$;

-- The slots of a session moved to another day go along, by as many days.
create or replace function public._vol_needs_shift(p_needs jsonb, p_days integer) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(case when e ? 'from' then e || jsonb_build_object('from', (e ->> 'from')::timestamptz + make_interval(days => p_days),
                                                                              'to', (e ->> 'to')::timestamptz + make_interval(days => p_days)) else e end order by o), '[]'::jsonb)
    from jsonb_array_elements(coalesce(p_needs, '[]'::jsonb)) with ordinality x(e, o)
$$;

-- When a volunteer's first slot starts; null without slots, or with a role that lasts the whole event.
create or replace function public._vol_first_slot(p_session text, p_slots text[]) returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when bool_or(x.f is null) then null else min(x.f) end from _vol_slots(p_session, coalesce(p_slots, '{}')) x
$$;

-- The check-in by slot: from 30 minutes before one of the volunteer's own slots until it ends. A later slot after an
-- earlier one counts on from the time already worked (the check-in moves on, as after a check-out, bh9 db3), whoever
-- checked them out of the earlier one; a check-out forgotten there counts to that slot's end, never the night.
-- true: there was something to write. p_do false only asks.
create or replace function public._vol_slot_clock(p_shift bigint, p_do boolean default true) returns boolean
language plpgsql security definer set search_path = public as $$
declare sh volunteer_shifts%rowtype; n record; _end timestamptz; _w interval;
begin
  select * into sh from volunteer_shifts where id = p_shift for update;
  if sh.slots is null then return false; end if;
  select x.slot, y.f, y.t into n
    from volunteer_sessions w join sessions s on s.id = w.session_id
    cross join lateral _vol_slots(w.session_id, sh.slots) x
    cross join lateral (select coalesce(x.f, _vol_session_start(s.session_date, s.bike_slots)) as f, coalesce(x.t, w.closes_at) as t) y
   where w.session_id = sh.session_id and now() >= y.f - interval '30 minutes' and now() < y.t
   order by y.f limit 1;
  if not found then return false; end if;
  if sh.clock_in is null then
    if p_do then update volunteer_shifts set clock_in = now(), slot_at = n.slot, updated_at = now() where id = sh.id; end if;
    return true;
  end if;
  if sh.slot_at is not distinct from n.slot then return false; end if;
  select max(x.t) into _end from _vol_slots(sh.session_id, sh.slots) x where x.t <= n.f;
  if _end is null or sh.clock_in >= _end or sh.clock_out > n.f - interval '30 minutes' and sh.clock_out > _end
     or (sh.clock_out is null and n.f - _end < interval '1 hour') then
    -- in this slot already, or straight on from the one before
    if p_do then update volunteer_shifts set slot_at = n.slot where id = sh.id; end if;
    return false;
  end if;
  if p_do then
    _w := greatest(coalesce(sh.clock_out, _end) - sh.clock_in, interval '0');
    update volunteer_shifts set clock_in = now() - _w, clock_out = null, clock_out_by = null, slot_at = n.slot, updated_at = now()
     where id = sh.id;
  end if;
  return true;
end $$;

-- The check-out for a shift nobody checked out: the cut-off, the leave the volunteer planned, or the slot's end.
create or replace function public._vol_out_at(sh public.volunteer_shifts, p_closes timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare n record; _p timestamptz;
begin
  select x.f, x.t into n from _vol_slots(sh.session_id, coalesce(sh.slots, '{}')) x
   where case when sh.slot_at is not null then x.slot = sh.slot_at else sh.clock_in < x.t end order by x.f limit 1;
  if sh.plan_leave ~ '^\d{2}:\d{2}$' then
    _p := (((coalesce(n.f, sh.clock_in) at time zone 'Asia/Riyadh')::date)::text || ' ' || sh.plan_leave || ':00+03')::timestamptz;
    if _p <= sh.clock_in then _p := _p + interval '1 day'; end if;   -- past midnight, or a plan already behind them
  end if;
  return greatest(least(p_closes, n.t, _p), sh.clock_in + interval '1 minute');
end $$;

-- Under 18 on the day of the opportunity; null when the birth date is not on the account.
create or replace function public._vol_minor(p_cust text, p_session text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when c.birth_date ~ '^\d{4}-\d{2}-\d{2}' then
           (left(c.birth_date, 10)::date + interval '18 years')
             > coalesce((select case when s.session_date ~ '^\d{4}-\d{2}-\d{2}' then left(s.session_date, 10)::date end
                           from sessions s where s.id = p_session), _vol_today()) end
    from customers c where c.id = p_cust
$$;

-- Every Saturday code of that day's ride has closed, so the riders are the final number (portals-9).
create or replace function public._vendor_riders_final(p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(bool_and(c.closes is not null and c.closes <= now()), false)
    from (select _satcode_closes(s.id, k.code) as closes
            from sessions s cross join saturday_codes k cross join lateral _satcode_on(s.id, k.code) o
           where s.session_date = p_day::text and s.event_kind = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday'
             and s.status <> 'deleted' and coalesce(o.on_ride, false)) c
$$;

do $acl$
declare f text;
begin
  foreach f in array array['_vol_on(text)', '_vol_slots(text, text[])', '_vol_first_slot(text, text[])', '_vol_slot_clock(bigint, boolean)',
                           '_vol_out_at(public.volunteer_shifts, timestamptz)', '_vol_minor(text, text)', '_vol_needs_shift(jsonb, integer)', '_vendor_riders_final(date)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $acl$;

-- == 3. portals-4: the check-out nobody made ==========================================================================
select pg_temp._w26_sub('public.staff_volunteer_end(text)',
$o$clock_out = greatest(w.closes_at, clock_in + interval '1 minute')$o$,
$n$clock_out = _vol_out_at(volunteer_shifts, w.closes_at)$n$);

-- == 4. portals-1: children at this opportunity ======================================================================
select pg_temp._w26_sub('public.staff_volunteer_details_save(text,jsonb)',
$o$  update volunteer_sessions set
    meet_point    =$o$,
$n$  if p_data ? 'children' then
    if jsonb_typeof(p_data -> 'children') <> 'boolean' then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'children'; end if;
    _d := _d || jsonb_build_object('children', p_data -> 'children');
  end if;
  update volunteer_sessions set
    children      = case when _d ? 'children'      then (_d ->> 'children')::boolean else children end,
    meet_point    =$n$);
select pg_temp._w26_sub('public.staff_volunteer_details_save(text,jsonb)',
$o$'skills_ar', w.skills_ar, 'gender', w.gender)$o$, $n$'skills_ar', w.skills_ar, 'gender', w.gender, 'children', w.children)$n$);
-- the tick on the briefing starts again, and the note goes out, when the lines on children come on
select pg_temp._w26_sub('public._vol_brief_reset()',
$o$  update volunteer_shifts set briefed_at = null$o$,
$n$  if new.briefing is not distinct from old.briefing and not (new.children and not old.children and _vol_on('conduct')) then return null; end if;
  update volunteer_shifts set briefed_at = null$n$);
select pg_temp._w26_sub('public._vol_brief_notes()',
$o$if coalesce(btrim(new.briefing), '') <> '' and new.briefing is distinct from old.briefing and now() < new.closes_at then$o$,
$n$if ((coalesce(btrim(new.briefing), '') <> '' and new.briefing is distinct from old.briefing)
      or (new.children and not old.children and _vol_on('conduct'))) and now() < new.closes_at then$n$);
drop trigger if exists volunteer_sessions_briefing on public.volunteer_sessions;
create trigger volunteer_sessions_briefing after update of briefing, children on public.volunteer_sessions
  for each row when (old.briefing is distinct from new.briefing or old.children is distinct from new.children) execute function public._vol_brief_reset();
drop trigger if exists volunteer_sessions_brief_notes on public.volunteer_sessions;
create trigger volunteer_sessions_brief_notes after update of briefing, children on public.volunteer_sessions
  for each row execute function public._vol_brief_notes();
select pg_temp._w26_sub('public.volunteer_brief_ack(text,text,text)',
$o$nullif(btrim(coalesce(w.briefing, '')), '') is not null)$o$,
$n$(nullif(btrim(coalesce(w.briefing, '')), '') is not null or (w.children and _vol_on('conduct'))))$n$);

-- == 5. what the portal reads =========================================================================================
select pg_temp._w26_sub('public.volunteer_me(text,text)',
$o$'status', sh.status, 'role', sh.role, 'lead', sh.lead,$o$,
$n$'status', sh.status, 'role', sh.role, 'lead', sh.lead,
           'slots', (select jsonb_agg(jsonb_build_object('slot', y.slot, 'name', y.name, 'from', y.f, 'to', y.t)) from _vol_slots(sh.session_id, coalesce(sh.slots, '{}')) y),
           'children', sh.status in ('accepted', 'done') and w.children and _vol_on('conduct'),$n$);
select pg_temp._w26_sub('public.volunteer_me(text,text)',
$o$'team', _team, 'extra_hours', _extra)$o$,
$n$'team', _team, 'extra_hours', _extra, 'concern', true, 'conduct', _vol_on('conduct'))$n$);

select pg_temp._w26_sub('public.volunteer_enter(text,text,text)',
$o$  if sh.clock_in is null and sh.clock_out is null and _start is not null and now() >= _start - interval '30 minutes' then$o$,
$n$  if w.arrival_code is not null then null;   -- the code at the desk says who has arrived (portals-3)
  elsif exists (select 1 from _vol_slots(p_session, coalesce(sh.slots, '{}'))) then
    if _vol_slot_clock(sh.id) then
      select * into sh from volunteer_shifts where id = sh.id;
      perform _vol_log(p_id, p_session, 'clock_in');
    end if;
  elsif sh.clock_in is null and sh.clock_out is null and _start is not null and now() >= _start - interval '30 minutes' then$n$);
select pg_temp._w26_sub('public.volunteer_enter(text,text,text)',
$o$    'lead', sh.lead,$o$, $n$    'lead', sh.lead, 'children', w.children and _vol_on('conduct'),$n$);

select pg_temp._w26_sub('public.volunteer_opportunities()',
$o$'role_needs', (select coalesce(jsonb_agg(jsonb_build_object('name',$o$,
$n$'reserve', true,   -- an offer made when the team is full joins the reserve; whether anyone waits, never how many
           'reserve_waiting', exists (select 1 from volunteer_shifts x where x.session_id = w.session_id and x.status = 'reserve'),
           'role_needs', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('slot', e ->> 'slot', 'from', e ->> 'from', 'to', e ->> 'to'))
                            || jsonb_build_object('name',$n$);
select pg_temp._w26_sub('public.volunteer_opportunities()',
$o$and x.role = e ->> 'name')$o$,
$n$and case when e ? 'slot' then (e ->> 'slot') = any(x.slots) else x.role = e ->> 'name' end)$n$);

-- == 6. portals-3: the arrival code ===================================================================================
select pg_temp._w26_arg('public.volunteer_arrive(text,text,text)', 'public.volunteer_arrive(text,text,text,text)', 'p_code text DEFAULT NULL::text');
revoke all on function public.volunteer_arrive(text, text, text, text) from public;
grant execute on function public.volunteer_arrive(text, text, text, text) to anon, authenticated;
select pg_temp._w26_sub('public.volunteer_arrive(text,text,text,text)',
$o$sh volunteer_shifts%rowtype;$o$, $n$sh volunteer_shifts%rowtype; thr login_throttle%rowtype; _k text; _nf int;$n$);
select pg_temp._w26_sub('public.volunteer_arrive(text,text,text,text)',
$o$  if sh.clock_out is not null then
    if coalesce($o$,
$n$  if w.arrival_code is not null
     and (sh.clock_in is null or (sh.clock_out is not null and sh.clock_out_by = 'self') or _vol_slot_clock(sh.id, false)) then
    if nullif(btrim(coalesce(p_code, '')), '') is null then raise exception 'VOL_ARRIVAL_CODE' using errcode = 'P0001'; end if;
    -- a wrong code is counted per volunteer and opportunity, as a sign-in is; a raise would undo the count
    _k := 'volarrive:' || p_id || ':' || p_session;
    perform pg_advisory_xact_lock(hashtext(_k));
    select * into thr from login_throttle where identifier = _k;
    if thr.locked_until is not null and thr.locked_until > now() then raise exception 'LOCKED' using errcode = 'P0001'; end if;
    if upper(btrim(p_code)) <> w.arrival_code then
      _nf := (case when thr.locked_until is not null or thr.updated_at < now() - interval '1 day' then 0 else coalesce(thr.fails, 0) end) + 1;
      insert into login_throttle (identifier, fails, locked_until, updated_at)
      values (_k, _nf, case when _nf >= 8 then now() + interval '15 minutes' end, now())
      on conflict (identifier) do update set fails = excluded.fails, locked_until = excluded.locked_until, updated_at = excluded.updated_at;
      return jsonb_build_object('error', 'VOL_ARRIVAL_CODE');
    end if;
    delete from login_throttle where identifier = _k;
  end if;
  if _vol_slot_clock(sh.id) then
    select * into sh from volunteer_shifts where id = sh.id;
    perform _vol_log(p_id, p_session, 'arrive');
  elsif sh.clock_out is not null then
    if coalesce($n$);

-- Staff switch the code on (a new one each time) or off. The staff page reads it from the opportunity.
create or replace function public.staff_volunteer_arrival(p_session text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _c text := case when p_on then upper(left(md5(gen_random_uuid()::text), 6)) end;
begin
  if not ((select _staff_mod('volunteers', true)) or (select _staff_mod('queue', true))) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  update volunteer_sessions set arrival_code = _c, updated_at = now(), updated_by = _vol_op() where session_id = p_session;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform _vol_slog(null, p_session, 'details');
  return jsonb_build_object('ok', true, 'arrival_code', _c);
end $$;

-- == 7. portals-5 and 6: the reserve, the slots, and portals-7: the guardian ==========================================
select pg_temp._w26_arg('public.volunteer_interest(text,text,text,boolean,text,text)', 'public.volunteer_interest(text,text,text,boolean,text,text,text[])', 'p_slots text[] DEFAULT NULL::text[]');
revoke all on function public.volunteer_interest(text, text, text, boolean, text, text, text[]) from public;
grant execute on function public.volunteer_interest(text, text, text, boolean, text, text, text[]) to anon, authenticated;
do $p$
declare f regprocedure := 'public.volunteer_interest(text,text,text,boolean,text,text,text[])';
begin
  perform pg_temp._w26_sub(f, $o$sx record; _start timestamptz;$o$, $n$sx record; _start timestamptz; _slots text[]; _n int; _bad int; _full boolean; _res boolean;$n$);
  -- counting and saving under one lock on the opportunity
  perform pg_temp._w26_sub(f, $o$select * into w from volunteer_sessions where session_id = p_session;$o$,
                              $n$select * into w from volunteer_sessions where session_id = p_session for update;$n$);
  perform pg_temp._w26_sub(f, $o$_start := coalesce(_vol_session_start($o$, $n$_start := coalesce(_vol_first_slot(p_session, sh.slots), _vol_session_start($n$);
  perform pg_temp._w26_sub(f, $o$sh.status in ('interested', 'accepted', 'done')$o$, $n$sh.status in ('interested', 'reserve', 'accepted', 'done')$n$);
  perform pg_temp._w26_sub(f, $o$  if w.gender is not null and _vol_gender(c.gender)$o$,
$n$  if _vol_on('guardian') then
    if _vol_minor(p_id, p_session) is null then raise exception 'VOL_DOB' using errcode = 'P0001'; end if;
    if _vol_minor(p_id, p_session) then
      -- the yes just given is for this event; one given for it before stands
      if exists (select 1 from volunteer_guardians g where g.customer_id = p_id and g.session_id is null) then
        delete from volunteer_guardians g where g.customer_id = p_id and g.session_id = p_session;
        update volunteer_guardians g set session_id = p_session where g.customer_id = p_id and g.session_id is null;
      elsif not exists (select 1 from volunteer_guardians g where g.customer_id = p_id and g.session_id = p_session) then
        raise exception 'VOL_GUARDIAN' using errcode = 'P0001';
      end if;
    end if;
  end if;
  if w.gender is not null and _vol_gender(c.gender)$n$);
  perform pg_temp._w26_sub(f, $o$  _st := case when _auto then 'accepted' else 'interested' end;$o$,
$n$  _res := exists (select 1 from volunteer_shifts x where x.session_id = p_session and x.status = 'reserve');
  if exists (select 1 from _vol_slots(p_session)) then
    _slots := array(select distinct x from unnest(p_slots) x where x is not null);
    select count(*), count(*) filter (where y.t <= now()), coalesce(bool_or(y.filled >= y.needed), false) into _n, _bad, _full
      from _vol_slots(p_session, _slots) y;
    if _n = 0 or _n <> cardinality(_slots) or _bad > 0
       or exists (select 1 from _vol_slots(p_session, _slots) a join _vol_slots(p_session, _slots) b on a.slot < b.slot
                   where a.f is null or b.f is null or (a.f < b.t and b.f < a.t)) then
      raise exception 'VOL_SLOT' using errcode = 'P0001';
    end if;
    _res := _res or not exists (select 1 from _vol_slots(p_session) y where y.filled < y.needed and coalesce(y.t, w.closes_at) > now());
    if _full and not _res then raise exception 'VOL_SLOT_FULL' using errcode = 'P0001'; end if;
  else
    _res := _res or coalesce(w.needed > 0 and (select count(*) from volunteer_shifts x where x.session_id = p_session and x.status in ('accepted', 'done')) >= w.needed, false);
  end if;
  _st := case when _res then 'reserve' when _auto then 'accepted' else 'interested' end;$n$);
  perform pg_temp._w26_sub(f, $o$pref_role, message, decided_at, decided_by)
$o$, $n$pref_role, message, decided_at, decided_by, slots)
$n$);
  perform pg_temp._w26_sub(f, $o$  values (p_session, p_id, _st, nullif(left(btrim(coalesce(p_role, '')), 40), ''),$o$,
$n$  values (p_session, p_id, _st, coalesce(nullif(left(btrim(coalesce(p_role, '')), 40), ''),
            (select case when count(distinct y.name) = 1 then min(y.name) end from _vol_slots(p_session, coalesce(_slots, '{}')) y)),$n$);
  perform pg_temp._w26_sub(f, $o$case when _st = 'accepted' then 'auto' end)$o$, $n$case when _st = 'accepted' then 'auto' end, _slots)$n$);
  perform pg_temp._w26_sub(f, $o$decided_by = excluded.decided_by, updated_at = now();$o$, $n$decided_by = excluded.decided_by, slots = excluded.slots, updated_at = now();$n$);
end $p$;

select pg_temp._w26_sub('public.volunteer_coming(text,text,text,boolean,text)',
$o$_start := coalesce(_vol_session_start($o$, $n$_start := coalesce(_vol_first_slot(p_session, sh.slots), _vol_session_start($n$);

create or replace function public.volunteer_guardian(p_id text, p_token text, p_name text, p_relation text, p_phone text, p_privacy text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare _n text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'); _p text := regexp_replace(coalesce(p_phone, ''), '[\s()-]', '', 'g');
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then raise exception 'VOL_TOKEN' using errcode = '42501'; end if;
  if char_length(_n) not between 3 and 80 or _n !~ ' ' or _n ~ '[0-9<>"`{}@#$%^&*=+_|\\/~:;!?,]' then return jsonb_build_object('ok', false, 'error', 'name'); end if;
  if coalesce(p_relation, '') not in ('parent', 'guardian') then return jsonb_build_object('ok', false, 'error', 'relation'); end if;
  if _p !~ '^\+?[0-9]{8,15}$' then return jsonb_build_object('ok', false, 'error', 'phone'); end if;
  if coalesce(p_privacy, '') !~ '^\d{4}-\d{2}-\d{2}$' then return jsonb_build_object('ok', false, 'error', 'privacy'); end if;
  -- nothing is kept while the step is off (the owner's switch)
  if not _vol_on('guardian') then return jsonb_build_object('ok', true); end if;
  insert into volunteer_guardians (customer_id, name, relation, phone, privacy_version) values (p_id, _n, p_relation, _p, p_privacy)
  on conflict (customer_id, (coalesce(session_id, ''))) do update set name = excluded.name, relation = excluded.relation,
    phone = excluded.phone, privacy_version = excluded.privacy_version, at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.volunteer_guardian(text, text, text, text, text, text) from public;
grant execute on function public.volunteer_guardian(text, text, text, text, text, text) to anon, authenticated;

-- The volunteers under 18 on an opportunity, each with the parent or guardian who said yes. Not for the desk that sees
-- first names only.
create or replace function public.staff_volunteer_minors(p_session text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (select _staff_mod('volunteers')) or (select _staff_pii_min()) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('customer_id', sh.customer_id, 'name', g.name, 'relation', g.relation, 'phone', g.phone))
    from volunteer_shifts sh
    left join lateral (select x.name, x.relation, x.phone from volunteer_guardians x
                        where x.session_id = p_session and (x.customer_id = sh.customer_id
                              or x.customer_id in (select m.id from customers m where m.merged_into = sh.customer_id))
                        order by x.at desc limit 1) g on true
   where sh.session_id = p_session and _vol_minor(sh.customer_id, p_session)), '[]'::jsonb);
end $$;

select pg_temp._w26_sub('public.staff_volunteer_lead(text,text,boolean)',
$o$  if coalesce(p_on, false) then
$o$,
$n$  if coalesce(p_on, false) and _vol_minor(p_customer, p_session) then raise exception 'VOL_MINOR' using errcode = 'P0001'; end if;
  if coalesce(p_on, false) then
$n$);

-- The roles and their time slots, whole: an entry keeps its slot id as long as it stays on the list.
create or replace function public.staff_volunteer_roles_save(p_session text, p_needs jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare w volunteer_sessions%rowtype; _in jsonb := coalesce(p_needs, '[]'::jsonb); _out jsonb := '[]'::jsonb; e jsonb; _slotted boolean;
        _f timestamptz; _t timestamptz; _id text; _o timestamptz;
begin
  if not ((select _staff_mod('volunteers', true)) or (select _staff_mod('queue', true))) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if jsonb_typeof(_in) <> 'array' or jsonb_array_length(_in) > 20 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  select * into w from volunteer_sessions where session_id = p_session for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  select _vol_starts(w.opens_at, s.session_date) into _o from sessions s where s.id = p_session;
  _slotted := exists (select 1 from jsonb_array_elements(_in) x where coalesce(x ->> 'from', '') <> '' or coalesce(x ->> 'to', '') <> '');
  for e in select x from jsonb_array_elements(_in) x loop
    continue when btrim(coalesce(e ->> 'name', '')) = '' or coalesce(e ->> 'needed', '') !~ '^\d{1,4}$' or (e ->> 'needed')::int not between 1 and 1000;
    _id := null; _f := null; _t := null;
    if _slotted then
      _id := e ->> 'slot';
      if coalesce(_id, '') !~ '^[a-z0-9]{4,12}$' or exists (select 1 from jsonb_array_elements(_out) y where y ->> 'slot' = _id) then
        _id := left(md5(gen_random_uuid()::text), 8);
      end if;
      if coalesce(e ->> 'from', '') <> '' or coalesce(e ->> 'to', '') <> '' then
        begin
          _f := nullif(e ->> 'from', '')::timestamptz; _t := nullif(e ->> 'to', '')::timestamptz;
        exception when others then raise exception 'VOL_SLOT_TIMES' using errcode = 'P0001';
        end;
        if _f is null or _t is null or _t <= _f or _f < coalesce(_o, _f) or _t > coalesce(w.closes_at, _t) then
          raise exception 'VOL_SLOT_TIMES' using errcode = 'P0001';
        end if;
      end if;
    end if;
    _out := _out || jsonb_build_array(jsonb_build_object('name', left(btrim(e ->> 'name'), 40), 'needed', (e ->> 'needed')::int)
                 || jsonb_strip_nulls(jsonb_build_object('slot', _id, 'from', _f, 'to', _t)));
  end loop;
  update volunteer_sessions set role_needs = _out, updated_at = now(), updated_by = _vol_op() where session_id = p_session;
  return jsonb_build_object('ok', true, 'role_needs', _out);
end $function$;

-- Staff give a volunteer their slots (someone added by staff, or a change agreed by phone); none clears them.
create or replace function public.staff_volunteer_shift_slots(p_session text, p_customer text, p_slots text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _s text[] := nullif(array(select distinct x from unnest(p_slots) x where x is not null), '{}');
begin
  if not (select _staff_mod('volunteers', true)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if (select count(*) from _vol_slots(p_session, coalesce(_s, '{}'))) <> coalesce(cardinality(_s), 0) then
    raise exception 'VOL_SLOT' using errcode = 'P0001';
  end if;
  update volunteer_shifts set slots = _s, updated_at = now(), updated_by = _vol_op() where session_id = p_session and customer_id = p_customer;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform _vol_slog(p_customer, p_session, 'staff_status');
  return jsonb_build_object('ok', true, 'slots', _s);
end $$;

-- a session moved to another day takes its slots and the guardians' yes along
select pg_temp._w26_sub('public.staff_move_session(text,text,text,boolean)',
$o$closes_at = w.closes_at + make_interval(days => d - s.session_date::date)$o$,
$n$closes_at = w.closes_at + make_interval(days => d - s.session_date::date),
         role_needs = _vol_needs_shift(w.role_needs, d - s.session_date::date)$n$);
select pg_temp._w26_sub('public.staff_move_session(text,text,text,boolean)',
$o$  update volunteer_hours set session_id = v_to where session_id = p_from;$o$,
$n$  update volunteer_hours set session_id = v_to where session_id = p_from;
  update volunteer_guardians set session_id = v_to where session_id = p_from;$n$);
select pg_temp._w26_sub('public.staff_volunteer_shift_save(text,text,text,text,text)',
$o$if p_status not in ('interested', 'accepted',$o$, $n$if p_status not in ('interested', 'reserve', 'accepted',$n$);
select pg_temp._w26_sub('public._vol_shift_reset()',
$o$if new.status in ('interested', 'accepted') and old.status not in ('interested', 'accepted') then$o$,
$n$if new.status in ('interested', 'reserve', 'accepted') and old.status not in ('interested', 'reserve', 'accepted') then$n$);
select pg_temp._w26_sub('public._vol_session_cancelled()',
$o$x.status in ('interested', 'accepted')$o$, $n$x.status in ('interested', 'reserve', 'accepted')$n$);
select pg_temp._w26_sub('public._vol_tick()', $o$sh.status = 'interested' and$o$, $n$sh.status in ('interested', 'reserve') and$n$);
-- reminders by the volunteer's first slot, with its own date
select pg_temp._w26_sub('public._vol_tick()', $o$s.bike_slots, w.opens_at
$o$, $n$s.bike_slots, w.opens_at, _vol_first_slot(sh.session_id, sh.slots) as slot
$n$);
select pg_temp._w26_sub('public._vol_tick()',
$o$and s.session_date::date between _vol_today() and _vol_today() + 2 loop$o$,
$n$and (s.session_date::date between _vol_today() and _vol_today() + 2 or sh.slots is not null) loop$n$);
select pg_temp._w26_sub('public._vol_tick()', $o$_start := coalesce(_vol_session_start($o$, $n$_start := coalesce(r.slot, _vol_session_start($n$);
select pg_temp._w26_sub('public._vol_tick()', $o$'reminder_soon');$o$, $n$'reminder_soon', case when r.slot is null then '{}'::jsonb else jsonb_build_object('on', to_char(r.slot at time zone 'Asia/Riyadh', 'YYYY-MM-DD')) end);$n$);
select pg_temp._w26_sub('public._vol_tick()', $o$'reminder_day');$o$, $n$'reminder_day', case when r.slot is null then '{}'::jsonb else jsonb_build_object('on', to_char(r.slot at time zone 'Asia/Riyadh', 'YYYY-MM-DD')) end);$n$);
-- a guardian's details nobody made an offer with go after a week
select pg_temp._w26_sub('public._vol_tick()', $o$  return n;$o$,
$n$  delete from volunteer_guardians g where g.session_id is null and g.at < now() - interval '7 days';
  return n;$n$);
select pg_temp._w26_sub('public._vol_note(text,text,text,jsonb)',
$o$  _d := coalesce(_d, ''); _dm := coalesce(_dm, '');$o$,
$n$  if (p_data ->> 'on') ~ '^\d{4}-\d{2}-\d{2}$' then   -- the day of the volunteer's own slot (portals-6)
    _d := to_char((p_data ->> 'on')::date, 'FMDD Mon'); _dm := to_char((p_data ->> 'on')::date, 'DD/MM');
  end if;
  _d := coalesce(_d, ''); _dm := coalesce(_dm, '');$n$);

-- == 8. the owner's switches ==========================================================================================
select pg_temp._w26_sub('public.staff_volunteer_settings_save(jsonb)',
$o$  update volunteer_settings set data = data || _d$o$,
$n$  foreach k in array array['conduct', 'guardian'] loop
    continue when not (p_data ? k);
    if jsonb_typeof(p_data -> k) <> 'boolean' then raise exception 'BAD_INPUT' using errcode = '22023', detail = k; end if;
    continue when (p_data ->> k)::boolean = _vol_on(k);
    if not (select is_admin()) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
    _d := _d || jsonb_build_object(k, p_data -> k);
    -- the conduct lines are part of what a volunteer accepts: everyone accepts once more, never in the middle of a shift
    if k = 'conduct' and (p_data ->> k)::boolean then
      if exists (select 1 from volunteer_sessions w join sessions s on s.id = w.session_id
                  where w.enabled and s.cancelled_at is null and now() >= _vol_starts(w.opens_at, s.session_date) and now() < w.closes_at) then
        raise exception 'VOL_OPEN_NOW' using errcode = 'P0001';
      end if;
      _d := _d || jsonb_build_object('agreement_v', to_char(_vol_today(), 'YYYY-MM-DD')
                    || case when _vol_agreement_v() like to_char(_vol_today(), 'YYYY-MM-DD') || '%' then 'c' else '' end);
    end if;
  end loop;
  update volunteer_settings set data = data || _d$n$);

-- == 9. portals-2: concerns ===========================================================================================
create or replace function public.volunteer_concern(p_id text, p_token text, p_session text, p_kind text, p_text text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare _t text := btrim(coalesce(p_text, '')); _id bigint; _n text;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then raise exception 'VOL_TOKEN' using errcode = '42501'; end if;
  if coalesce(p_kind, '') not in ('safety', 'injury', 'behaviour', 'other') or char_length(_t) not between 1 and 1000 then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  if not exists (select 1 from volunteer_shifts sh where sh.session_id = p_session and sh.customer_id = p_id and sh.status in ('accepted', 'done')) then
    raise exception 'VOL_NOT_ACCEPTED' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('volconcern:' || p_id));
  if (select count(*) from safety_feedback f where f.customer_id = p_id and f.source = 'volunteer' and f.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'VOL_SLOW' using errcode = 'P0001';
  end if;
  select left(c.name, 120) into _n from customers c where c.id = p_id;
  insert into safety_feedback (customer_id, session_id, rider_name, kind, source, category, resp_comment)
  values (p_id, p_session, _n, 'unsafe', 'volunteer', p_kind, _t) returning id into _id;
  return jsonb_build_object('ok', true, 'id', _id);
end $$;
revoke all on function public.volunteer_concern(text, text, text, text, text) from public;
grant execute on function public.volunteer_concern(text, text, text, text, text) to anon, authenticated;

select pg_temp._w26_sub('public.staff_safety_list(text)',
$o$f.kind in ('crash', 'injury'))$o$,
$n$(f.source = 'rider' and f.kind in ('crash', 'injury') or f.category in ('safety', 'injury', 'behaviour')))$n$);
select pg_temp._w26_sub('public.staff_safety_list(text)', $o$f.created_at, c.name as customer_name$o$, $n$f.created_at, f.source, f.category, c.name as customer_name$n$);
select pg_temp._w26_sub('public.safety_mine(text,text)', $o$where (f.customer_id = p_id$o$, $n$where f.source = 'rider' and (f.customer_id = p_id$n$);

-- == 10. the vendor portal ============================================================================================
select pg_temp._w26_sub('public.vendor_calendar(bigint,text,date,date)',
$o$      'riders', case when m.live then _vendor_riders(d.day) end,$o$,
$n$      'riders', case when m.live then _vendor_riders(d.day) end,
      'riders_final', case when m.live then _vendor_riders_final(d.day) end,$n$);
select pg_temp._w26_sub('public.vendor_calendar(bigint,text,date,date)', $o$'feedback_open', b.status$o$, $n$'fb_questions', true, 'feedback_open', b.status$n$);
select pg_temp._w26_sub('public.vendor_calendar(bigint,text,date,date)', $o$'went_well', f.went_well, 'improve', f.improve,$o$,
$n$'went_well', f.went_well, 'improve', f.improve, 'arrived_ok', f.arrived_ok, 'size_ok', f.size_ok,
        'host_again', f.host_again, 'staff_reply', f.staff_reply, 'staff_reply_at', f.staff_reply_at,$n$);
select pg_temp._w26_arg('public.vendor_feedback_save(bigint,text,bigint,integer,integer,text,text)',
  'public.vendor_feedback_save(bigint,text,bigint,integer,integer,text,text,boolean,boolean,boolean)',
  'p_arrived_ok boolean DEFAULT NULL::boolean, p_size_ok boolean DEFAULT NULL::boolean, p_host_again boolean DEFAULT NULL::boolean');
revoke all on function public.vendor_feedback_save(bigint, text, bigint, integer, integer, text, text, boolean, boolean, boolean) from public;
grant execute on function public.vendor_feedback_save(bigint, text, bigint, integer, integer, text, text, boolean, boolean, boolean) to anon, authenticated;
do $p$
declare f regprocedure := 'public.vendor_feedback_save(bigint,text,bigint,integer,integer,text,text,boolean,boolean,boolean)';
begin
  perform pg_temp._w26_sub(f, $o$went_well, improve, submitted_by)$o$, $n$went_well, improve, submitted_by, arrived_ok, size_ok, host_again)$n$);
  perform pg_temp._w26_sub(f, $o$left(coalesce(p_improve, ''), 1000), u.id)$o$, $n$left(coalesce(p_improve, ''), 1000), u.id, p_arrived_ok, p_size_ok, p_host_again)$n$);
  -- a question left out never wipes the answer given before; the reply is staff's
  perform pg_temp._w26_sub(f, $o$submitted_by = excluded.submitted_by, updated_at = now()$o$,
$n$submitted_by = excluded.submitted_by, updated_at = now(),
     arrived_ok = coalesce(excluded.arrived_ok, x.arrived_ok), size_ok = coalesce(excluded.size_ok, x.size_ok), host_again = coalesce(excluded.host_again, x.host_again)$n$);
  perform pg_temp._w26_sub(f, $o$'went_well', f.went_well, 'improve', f.improve,$o$,
$n$'went_well', f.went_well, 'improve', f.improve, 'arrived_ok', f.arrived_ok, 'size_ok', f.size_ok,
        'host_again', f.host_again, 'staff_reply', f.staff_reply, 'staff_reply_at', f.staff_reply_at,$n$);
end $p$;

create or replace function public.staff_vendor_feedback_reply(p_booking bigint, p_reply text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare _r text := btrim(coalesce(p_reply, '')); f vendor_feedback%rowtype;
begin
  if not is_staff() or not ((_staff_mod('vendors', true) or _staff_mod('fnb', true))
          and exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null and s.role in ('admin', 'manager'))) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if length(_r) > 1000 then raise exception 'TOO_LONG' using errcode = '22023'; end if;
  update vendor_feedback set staff_reply = _r, staff_reply_at = case when _r <> '' then now() end,
         staff_reply_by = case when _r <> '' then (select s.display_name from staff s where s.user_id = auth.uid()) end
   where booking_id = p_booking returning * into f;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object('ok', true, 'staff_reply', f.staff_reply, 'staff_reply_at', f.staff_reply_at);
end $$;

-- Riders checked in (riding or back) and riders coming per Saturday: {"2026-12-26": {"in": 18, "riders": 24}}.
create or replace function public.staff_vendor_checkins(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() or not (_staff_mod('vendors') or _staff_mod('fnb')) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 400 then raise exception 'BAD_RANGE' using errcode = '22023'; end if;
  return coalesce((select jsonb_object_agg(x.day, jsonb_build_object('in', x.n, 'riders', _vendor_riders(x.day::date)))
    from (select s.session_date as day,
                 count(q.id) filter (where q.status in ('active', 'done') and coalesce(q.approval, '') not in ('pending', 'rejected')) as n
            from sessions s left join queue_entries q on q.session_id = s.id
           where s.session_date ~ '^\d{4}-\d{2}-\d{2}$' and s.session_date between p_from::text and p_to::text
             and s.event_kind = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday' and s.status <> 'deleted'
           group by s.session_date) x), '{}'::jsonb);
end $$;

select pg_temp._w26_sub('public.vendor_me(bigint,text)',
$o$'status', v.status, 'created_at', v.created_at, 'updated_at', v.updated_at)$o$,
$n$'status', v.status, 'created_at', v.created_at, 'updated_at', v.updated_at,
      'licence_expires', v.licence_expires, 'cr_number', v.cr_number)$n$);
select pg_temp._w26_sub('public.vendor_profile_save(bigint,text,jsonb)',
$o$  update vendor_venues set
$o$,
$n$  if p_data ? 'licence_expires' and coalesce(p_data ->> 'licence_expires', '') !~ '^(\d{4}-\d{2}-\d{2})?$' then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  if p_data ? 'cr_number' and coalesce(p_data ->> 'cr_number', '') !~ '^([0-9]{10})?$' then raise exception 'BAD_CR' using errcode = '22023'; end if;
  update vendor_venues set
    licence_expires = case when p_data ? 'licence_expires' then nullif(p_data ->> 'licence_expires', '')::date else licence_expires end,
    cr_number     = case when p_data ? 'cr_number' then nullif(p_data ->> 'cr_number', '') else cr_number end,
$n$);
select pg_temp._w26_sub('public.staff_vendor_venue_save(jsonb)',
$o$  if vid is null then
$o$,
$n$  if p ? 'licence_expires' and coalesce(p ->> 'licence_expires', '') !~ '^(\d{4}-\d{2}-\d{2})?$' then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  if p ? 'cr_number' and coalesce(p ->> 'cr_number', '') !~ '^([0-9]{10})?$' then raise exception 'BAD_CR' using errcode = '22023'; end if;
  if vid is null then
$n$);
select pg_temp._w26_sub('public.staff_vendor_venue_save(jsonb)',
$o$    status        = coalesce(p ->> 'status', status),$o$,
$n$    status        = coalesce(p ->> 'status', status),
    licence_expires = case when p ? 'licence_expires' then nullif(p ->> 'licence_expires', '')::date else licence_expires end,
    cr_number     = case when p ? 'cr_number' then nullif(p ->> 'cr_number', '') else cr_number end,$n$);
select pg_temp._w26_sub('public._vendor_check(bigint,text,date[],integer,integer,date,date)',
$o$    if not (p_mode = any(t.modes))$o$,
$n$    if v.licence_expires < today then verdict := 'not_allowed'; reason := 'licence';
    elsif not (p_mode = any(t.modes))$n$);

-- == 11. fix links after a merge ======================================================================================
do $fix$
declare r record; f regprocedure; tb text; o text;
begin
  for r in select * from (values ('learn_fix_get(text)', 'learn_applications', false), ('learn_fix_submit(text,jsonb)', 'learn_applications', true),
                                 ('community_fix_get(text)', 'community_applications', false), ('community_fix_submit(text,jsonb)', 'community_applications', true)) v(fn, tb, sub) loop
    f := ('public.' || r.fn)::regprocedure; tb := r.tb;
    o := case when r.sub then $o$'error', 'done'); end if;$o$ else $o$'error', 'done', 'lang', a.lang); end if;$o$ end;
    perform pg_temp._w26_sub(f, o, o || format($n$
  -- the link of a row merged into another one works on the row that stayed (portals: fix links after a merge)
  if a.merged_into is not null then
    declare t %1$I%%rowtype := a;
    begin
      for i in 1 .. 5 loop
        exit when a.merged_into is null;
        select * into a from %1$I where id = a.merged_into%2$s;
      end loop;
      if a.id is null or a.merged_into is not null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
      a.fix_fields := t.fix_fields; a.fix_note := t.fix_note;
    end;
  end if;$n$, tb, case when r.sub then ' for update' else '' end));
    if r.sub then
      -- a fix of its own still open on that row stays open; the row the link was made for is done as well
      perform pg_temp._w26_sub(f, $o$    fix_done_at = now(), fix_prev = v_prev, updated_at = now()
   where id = a.id;$o$, format($n$    fix_fields  = case when fix_token = p_token or (fix_token is not null and fix_done_at is null) then fix_fields else a.fix_fields end,
    fix_done_at = case when fix_token = p_token or fix_token is null or fix_done_at is not null then now() end,
    fix_prev    = case when fix_token = p_token or fix_token is null or fix_done_at is not null then v_prev else fix_prev end, updated_at = now()
   where id = a.id;
  update %I set fix_done_at = now(), updated_at = now() where fix_token = p_token and id <> a.id;$n$, tb));
    end if;
  end loop;
end $fix$;

-- == 12. who may call the new staff functions, and the checks ==========================================================
do $acl$
declare f text;
begin
  foreach f in array array['staff_volunteer_arrival(text, boolean)', 'staff_volunteer_minors(text)', 'staff_volunteer_shift_slots(text, text, text[])',
                           'staff_vendor_feedback_reply(bigint, text)', 'staff_vendor_checkins(date, date)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $acl$;

do $chk$
declare r record; f text;
begin
  for r in select p.oid::regprocedure::text as sig, p.prosecdef, p.proconfig from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname = any(array['staff_volunteer_end', 'staff_volunteer_details_save',
              'staff_volunteer_settings_save', 'volunteer_coming', 'volunteer_me', 'volunteer_enter', '_vol_tick', '_vol_brief_notes', '_vol_brief_reset',
              'volunteer_brief_ack', 'volunteer_interest', 'volunteer_arrive', 'volunteer_opportunities', '_vol_session_cancelled', '_vol_note',
              'staff_volunteer_shift_save', 'staff_volunteer_lead', 'staff_volunteer_roles_save', 'staff_safety_list', 'safety_mine', 'vendor_calendar',
              'vendor_me', 'vendor_feedback_save', 'vendor_profile_save', 'staff_vendor_venue_save', '_vendor_check', 'learn_fix_get', 'learn_fix_submit',
              'community_fix_get', 'community_fix_submit', 'volunteer_guardian', 'volunteer_concern', 'staff_volunteer_arrival', 'staff_volunteer_minors',
              'staff_volunteer_shift_slots', 'staff_vendor_feedback_reply', 'staff_vendor_checkins', '_vol_on', '_vol_slots', '_vol_first_slot',
              '_vol_slot_clock', '_vol_out_at', '_vol_minor', '_vol_needs_shift', '_vendor_riders_final', 'staff_move_session']) loop
    if not r.prosecdef or not exists (select 1 from unnest(coalesce(r.proconfig, '{}')) c where c like 'search_path=%') then
      raise exception '% lost SECURITY DEFINER or its search_path', r.sig;
    end if;
  end loop;
  foreach f in array array['volunteer_arrive', 'volunteer_interest', 'vendor_feedback_save'] loop
    if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = f) <> 1 then raise exception '% has two versions', f; end if;
  end loop;
  foreach f in array array['volunteer_arrive(text,text,text,text)', 'volunteer_interest(text,text,text,boolean,text,text,text[])', 'volunteer_guardian(text,text,text,text,text,text)',
                           'volunteer_concern(text,text,text,text,text)', 'vendor_feedback_save(bigint,text,bigint,integer,integer,text,text,boolean,boolean,boolean)',
                           'volunteer_me(text,text)', 'safety_mine(text,text)', 'learn_fix_submit(text,jsonb)', 'community_fix_submit(text,jsonb)'] loop
    if not has_function_privilege('anon', 'public.' || f, 'execute') then raise exception '% is no longer callable by its page', f; end if;
  end loop;
  foreach f in array array['staff_volunteer_arrival(text,boolean)', 'staff_volunteer_minors(text)', 'staff_volunteer_shift_slots(text,text,text[])',
                           'staff_vendor_feedback_reply(bigint,text)', 'staff_vendor_checkins(date,date)', '_vol_slot_clock(bigint,boolean)', '_vol_minor(text,text)'] loop
    if has_function_privilege('anon', 'public.' || f, 'execute') then raise exception '% is callable without signing in', f; end if;
  end loop;
  if has_table_privilege('authenticated', 'public.volunteer_guardians', 'select') then raise exception 'volunteer_guardians is readable'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261226130000', 'web26_portals') on conflict do nothing;
drop function if exists pg_temp._w26_sub(regprocedure, text, text);
drop function if exists pg_temp._w26_arg(text, text, text);
commit;
notify pgrst, 'reload schema';
-- check: scratch verify.sql (one row of booleans, all true), or:
-- select to_regprocedure('public.volunteer_arrive(text,text,text,text)') is not null and to_regclass('public.volunteer_guardians') is not null as ok;

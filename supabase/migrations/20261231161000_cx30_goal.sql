-- ============================================================================
-- A rider's own goal in Stats (2026-12-30, the customer experience round, option 65: "One tile in Stats, My goal: the
-- rider picks a number of sessions and an end date ... the tile then reads 5 of 8. Reaching it gives a badge. It never
-- shows on Home, never to anyone else, sends nothing, and an unmet goal simply ends without a word.").
--
--   * customer_goals: one row per account - the number of sessions, the day the goal started, its last day, and when it
--     was reached. Nobody reads the table: row level security is on with no policy and no role holds a grant, staff
--     included. The three calls below are the only way in, each for the signed-in account's own row.
--   * Sessions are counted as the badges count a ride (_goal_n; the owner, 2 October 2026: a ride counts towards a badge
--     once it is marked paid): the finished sessions (status done) that are paid, or free, or ridden on the rider's own
--     bike - the clause _wpass_rides reads - of the account and of any account merged into it, of every kind, one per
--     session however many riders the booking held, from the goal's first day to its last. A session already counted on
--     the day the goal is set is left out (base): a goal counts what is done after it was set.
--   * customer_goal answers {ok, goal, season_end, today, new_badge}. goal is null with no goal, and with one whose last
--     day passed unreached (nothing is said). The first read that finds the number reached stamps it and gives the badge
--     Goal reached (customer_badges, awarded_by 'system'); a reached goal stays until the rider sets a new one.
--     season_end is the last day of the season challenge running today (hub_goals, kind 'challenge', more than a month
--     long: the staff's monthly challenges and Ramadan are the same kind and are no season; the latest when several run),
--     or null: the app and the website offer it first as the end date.
--   * customer_goal_set(target 1-99, last day from tomorrow to 366 days ahead) starts a goal today, or changes the
--     running one and keeps its first day; a running goal's number must stay above the sessions already done. A goal
--     found reached by that very call is answered as reached, with its badge, and is not replaced: the rider sees it first.
--     customer_goal_clear removes it. Both answer what customer_goal answers, or {ok:false, error: auth | target | date |
--     low}.
--   * The badge: goal_reached, held only (a rider sees it once they hold it; never greyed under Badges to earn, never
--     offered to request). Staff see it among a rider's badges like any other, and nothing else of the goal.
--
--   * An account that is archived or anonymised loses its goal (trigger customers_goal_gone, as customers_help_gone), and
--     one that is deleted takes it along (on delete cascade). Two accounts made one: the goal moves when the kept account
--     has none (one more row in _merge_more_spec, as customer_help), and an unmerge moves it back. The rider's own copy of their data (customer_my_export,
--     Download my data) gains a "goal" part: the number, the two days, when it was set and when it was reached.
--
-- Safe before or after the app: an app or website without the tile never calls these, and one with it draws no tile on a
-- database without them. Runs twice without harm.
--
-- To undo: drop trigger customers_goal_gone on public.customers; drop function public._customer_goal_gone(),
--   public.customer_goal(text, text), public.customer_goal_set(text, text, integer, date),
--   public.customer_goal_clear(text, text), public._goal_state(text), public._goal_n(text[], date, date); take the
--   ('goal', 'customer_goals', ...) row out of customer_my_export's list and the (65, 'customer_goals', ...) row out of
--   _merge_more_spec's; drop table public.customer_goals;
--   and, only while nobody holds it: delete from public.badges where id = 'bd_goal_reached';
-- ============================================================================

begin;
set local lock_timeout = '5s';

create table if not exists public.customer_goals (
  customer_id text primary key references public.customers (id) on delete cascade,
  target      integer not null check (target between 1 and 99),
  starts_on   date not null,
  ends_on     date not null,
  base        integer not null default 0 check (base >= 0),
  reached_at  timestamptz,
  set_at      timestamptz not null default now(),
  check (ends_on >= starts_on)
);
comment on table public.customer_goals is
  'A rider''s own goal in Stats (20261231161000): sessions to finish between two days. Read and written only through customer_goal, customer_goal_set and customer_goal_clear; no role reads the table, staff included.';
alter table public.customer_goals enable row level security;
revoke all on public.customer_goals from public, anon, authenticated;

insert into public.badges (id, slug, icon, color, name, name_ar, description, description_ar, system, auto, sort, held_only) values
  ('bd_goal_reached', 'goal_reached', 'target', 'green', 'Goal reached', 'تحقق الهدف',
   'Reach a goal you set in Stats.', 'بلوغ هدف شخصي محدَّد في الإحصاءات.', true, false, 99, true)
on conflict (slug) do update set icon = excluded.icon, color = excluded.color, name = excluded.name, name_ar = excluded.name_ar,
  description = excluded.description, description_ar = excluded.description_ar, system = true, auto = false, retired = false,
  sort = excluded.sort, held_only = true;

-- The finished sessions between two days that count: paid, free, or on the rider's own bike (as _wpass_rides), one each.
create or replace function public._goal_n(p_accts text[], p_from date, p_to date)
 returns integer
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select count(distinct q.session_id)::integer from queue_entries q join sessions s on s.id = q.session_id
   where q.customer_id = any(p_accts) and q.status = 'done'
     and s.session_date >= to_char(p_from, 'YYYY-MM-DD') and s.session_date <= to_char(p_to, 'YYYY-MM-DD')
     and (coalesce(q.paid, false) or q.type_preference = 'Own'
          or (s.event_kind = 'community' and coalesce(s.ride_kind, '') <> 'snd96' and not coalesce(s.paid_ride, false)));
$function$;
revoke all on function public._goal_n(text[], date, date) from public, anon, authenticated;

-- The account's goal as it stands now, for the three calls. It writes: the first time the number is found reached it
-- stamps the goal and gives the badge (one row per rider and badge, so a second goal reached gives nothing more).
create or replace function public._goal_state(p_id text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  g customer_goals%rowtype; v_today date := (now() at time zone 'Asia/Riyadh')::date;
  v_season date; v_done integer := 0; v_new boolean := false; v_badge text; v_has boolean;
begin
  select max(h.ends_on) into v_season
    from hub_goals h
   where h.kind = 'challenge' and h.ends_on - h.starts_on > 31 and v_today >= h.starts_on and h.ends_on > v_today and h.ends_on <= v_today + 366;
  select * into g from customer_goals x where x.customer_id = p_id;
  v_has := found;
  if v_has then
    v_done := greatest(_goal_n(_accts_of(p_id), g.starts_on, least(g.ends_on, v_today)) - g.base, 0);
    if g.reached_at is null and v_done >= g.target then
      update customer_goals x set reached_at = now() where x.customer_id = p_id and x.reached_at is null returning x.reached_at into g.reached_at;
      if g.reached_at is null then
        select x.reached_at into g.reached_at from customer_goals x where x.customer_id = p_id;   -- another read stamped it first
      else
        select b.id into v_badge from badges b where b.slug = 'goal_reached' and not b.retired;
        if v_badge is not null then
          insert into customer_badges (customer_id, badge_id, awarded_by) values (p_id, v_badge, 'system') on conflict do nothing;
          v_new := found;
        end if;
      end if;
    end if;
    if g.reached_at is null and g.ends_on < v_today then v_has := false; end if;   -- its last day passed unreached: nothing is said
  end if;
  return jsonb_build_object(
    'ok', true,
    'goal', case when v_has then jsonb_build_object(
              'target', g.target, 'starts_on', g.starts_on, 'ends_on', g.ends_on,
              'done', case when g.reached_at is not null then g.target else least(v_done, g.target) end,
              'reached', g.reached_at is not null, 'reached_at', g.reached_at) end,
    'season_end', v_season,
    'today', v_today,
    'new_badge', v_new);
end $function$;
revoke all on function public._goal_state(text) from public, anon, authenticated;

create or replace function public.customer_goal(p_id text, p_token text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  return _goal_state(p_id);
end $function$;
revoke all on function public.customer_goal(text, text) from public, anon, authenticated;
grant execute on function public.customer_goal(text, text) to anon, authenticated;

create or replace function public.customer_goal_set(p_id text, p_token text, p_target integer, p_ends date)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare g customer_goals%rowtype; v_today date := (now() at time zone 'Asia/Riyadh')::date; v_done integer; v_open boolean; v_st jsonb;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  if p_target is null or p_target < 1 or p_target > 99 then return jsonb_build_object('ok', false, 'error', 'target'); end if;
  if p_ends is null or p_ends <= v_today or p_ends > v_today + 366 then return jsonb_build_object('ok', false, 'error', 'date'); end if;
  -- one change at a time for an account: two phones never write over each other
  perform 1 from customers c where c.id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  v_open := exists (select 1 from customer_goals x where x.customer_id = p_id and x.reached_at is null);
  v_st := _goal_state(p_id);   -- a goal reached and not yet stamped gets its badge before anything replaces it
  if v_open and (v_st -> 'goal' ->> 'reached')::boolean then return v_st; end if;   -- reached meanwhile: said first, never replaced unseen
  select * into g from customer_goals x where x.customer_id = p_id;
  if found and g.reached_at is null and g.ends_on >= v_today then
    -- the running goal, changed: its first day stays, and so do the sessions done since
    v_done := greatest(_goal_n(_accts_of(p_id), g.starts_on, v_today) - g.base, 0);
    if p_target <= v_done then return jsonb_build_object('ok', false, 'error', 'low', 'done', v_done); end if;
    update customer_goals x set target = p_target, ends_on = p_ends where x.customer_id = p_id;
  else
    -- a new goal starts today; what was finished today before it was set is not counted towards it
    insert into customer_goals (customer_id, target, starts_on, ends_on, base, reached_at, set_at)
    values (p_id, p_target, v_today, p_ends, _goal_n(_accts_of(p_id), v_today, v_today), null, now())
    on conflict (customer_id) do update set target = excluded.target, starts_on = excluded.starts_on, ends_on = excluded.ends_on,
      base = excluded.base, reached_at = null, set_at = excluded.set_at;
  end if;
  return _goal_state(p_id);
end $function$;
revoke all on function public.customer_goal_set(text, text, integer, date) from public, anon, authenticated;
grant execute on function public.customer_goal_set(text, text, integer, date) to anon, authenticated;

create or replace function public.customer_goal_clear(p_id text, p_token text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'auth'); end if;
  perform 1 from customers c where c.id = p_id for update;
  perform _goal_state(p_id);   -- reached and not yet stamped: the badge is given before the goal goes
  delete from customer_goals x where x.customer_id = p_id;
  return _goal_state(p_id);
end $function$;
revoke all on function public.customer_goal_clear(text, text) from public, anon, authenticated;
grant execute on function public.customer_goal_clear(text, text) to anon, authenticated;

-- An account archived, or anonymised by the deletion a rider asked for or the yearly clean-up: its goal goes, and those
-- of the accounts joined into it (the clean-up anonymises the kept account alone).
create or replace function public._customer_goal_gone()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  delete from customer_goals g where g.customer_id in (
    with recursive m(id) as (select new.id union select c.id from customers c join m on c.merged_into = m.id) select m.id from m);
  return null;
end $function$;
revoke all on function public._customer_goal_gone() from public, anon, authenticated;
drop trigger if exists customers_goal_gone on public.customers;
create trigger customers_goal_gone after update of name, archived_at on public.customers for each row
  when ((new.archived_at is not null and old.archived_at is null)
     or (new.name = 'Former Rider' and new.email is null and new.phone is null and old.name is distinct from new.name))
  execute function public._customer_goal_gone();

-- The rider's own copy of their data names the goal too: one more row in the list customer_my_export walks. The live
-- function is changed where it stands (its owner, attributes and grants stay); a database without it is left alone.
do $patch$
declare d text; n int;
  a constant text := $a$('saved_riders', 'customer_riders', 'customer_id', array['name', 'height_cm', 'bike_type', 'created_at', 'removed_at']),$a$;
  b constant text := $b$
    ('goal', 'customer_goals', 'customer_id', array['target', 'starts_on', 'ends_on', 'set_at', 'reached_at']),$b$;
begin
  if to_regprocedure('public.customer_my_export(text,text,boolean)') is null then
    raise notice 'customer_my_export is not here: the export is left as it is';
    return;
  end if;
  d := pg_get_functiondef('public.customer_my_export(text,text,boolean)'::regprocedure);
  if position($m$'customer_goals'$m$ in d) > 0 then raise notice 'customer_my_export names the goal already'; return; end if;
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  if n <> 1 then raise exception 'customer_my_export: the saved riders row was found % times, not once', n; end if;
  execute replace(d, a, a || b);
end $patch$;

-- Two accounts made one: the goal moves to the kept account when it has none, as the row of customer_help does. The live
-- list is changed where it stands; the new row goes last, whatever other rows came before it.
do $patch$
declare d text; n int;
  a constant text := $a$
  ) v(ord, t, c, keys, uniq, cond)$a$;
  b constant text := $b$,
    (65, 'customer_goals',   'customer_id', '{}'::text[],                      '{}'::text[],                      null)$b$;
begin
  if to_regprocedure('public._merge_more_spec()') is null then
    raise notice '_merge_more_spec is not here: a merge leaves the goal where it is';
    return;
  end if;
  d := pg_get_functiondef('public._merge_more_spec()'::regprocedure);
  if position($m$'customer_goals'$m$ in d) > 0 then raise notice '_merge_more_spec names the goal already'; return; end if;
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  if n <> 1 then raise exception '_merge_more_spec: the end of its list was found % times, not once', n; end if;
  execute replace(d, a, b || a);
end $patch$;

do $chk$
begin
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
               and p.proname in ('_goal_n', '_goal_state', 'customer_goal', 'customer_goal_set', 'customer_goal_clear', '_customer_goal_gone', 'customer_my_export', '_merge_more_spec')
               and (not p.prosecdef or p.proconfig is null)) then
    raise exception 'a goal function lost SECURITY DEFINER or its search_path';
  end if;
  if has_function_privilege('anon', 'public._goal_state(text)', 'execute') or has_function_privilege('authenticated', 'public._goal_state(text)', 'execute')
     or has_function_privilege('anon', 'public._goal_n(text[],date,date)', 'execute') or has_function_privilege('authenticated', 'public._goal_n(text[],date,date)', 'execute')
     or has_function_privilege('anon', 'public._customer_goal_gone()', 'execute') or has_function_privilege('authenticated', 'public._customer_goal_gone()', 'execute') then
    raise exception 'a goal helper is open to clients';
  end if;
  if not has_function_privilege('anon', 'public.customer_goal(text,text)', 'execute')
     or not has_function_privilege('anon', 'public.customer_goal_set(text,text,integer,date)', 'execute')
     or not has_function_privilege('anon', 'public.customer_goal_clear(text,text)', 'execute') then
    raise exception 'the goal calls have no client grant';
  end if;
  if has_table_privilege('anon', 'public.customer_goals', 'select') or has_table_privilege('authenticated', 'public.customer_goals', 'select') then
    raise exception 'customer_goals is readable by a client role';
  end if;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.customer_goals'::regclass) then
    raise exception 'customer_goals has no row level security';
  end if;
  if (public.customer_goal('nobody', 'x') ->> 'ok')::boolean then raise exception 'customer_goal answered without a sign-in'; end if;
  if (public.customer_goal_set('nobody', 'x', 3, current_date + 30) ->> 'ok')::boolean then raise exception 'customer_goal_set worked without a sign-in'; end if;
  if (public.customer_goal_clear('nobody', 'x') ->> 'ok')::boolean then raise exception 'customer_goal_clear worked without a sign-in'; end if;
  if (select count(*) from public.badges where id = 'bd_goal_reached' and slug = 'goal_reached' and system and not auto and not retired and held_only) <> 1 then
    raise exception 'the Goal reached badge is missing';
  end if;
  if to_regprocedure('public._merge_more_spec()') is not null and (select count(*) from public._merge_more_spec() s where s.t = 'customer_goals') <> 1 then
    raise exception '_merge_more_spec does not hold the goal once';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261231161000', 'cx30_goal') on conflict (version) do nothing;
commit;

notify pgrst, 'reload schema';

-- Check (read-only; expect every column true):
-- select to_regclass('public.customer_goals') is not null as tbl,
--        (select relrowsecurity from pg_class where oid = 'public.customer_goals'::regclass) as rls,
--        not has_table_privilege('authenticated', 'public.customer_goals', 'select') as closed,
--        has_function_privilege('anon', 'public.customer_goal(text,text)', 'execute') as read_open,
--        exists (select 1 from public.badges where id = 'bd_goal_reached' and held_only) as badge,
--        exists (select 1 from supabase_migrations.schema_migrations where version = '20261231161000') as ledger;

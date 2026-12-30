-- ============================================================================
-- The monthly challenge and the club goals count a ride never closed out (2026-12-30, the user: "make the monthly
-- challenge and club goals count unclosed rides too").
--
-- A night nobody pressed Close out on leaves its riders 'active' for good, and every count here asked for 'done'.
-- _hub_rode(status, session_date): done, or checked in and the day over, as the badges have it (_bdgOver, 20261231130000's
-- round). Paid is not asked: these counts never did. No booking is written.
--
-- Rebuilt from the live text, one condition each, everything else as it was: _hub_n, _hub_count, _hub_goal_n,
-- _hub_goal_club_n, _hub_club_n, _hub_club_row, _hub_club_lost, _hub_level_row, hub_feed (the club goal and its Saturdays
-- held), hub_overview (the goals), hub_month (the month's own count, which stands beside _hub_n's), staff_hub_numbers
-- (challenges met), _hub_tick (the 00:00 pass, which awards the night before). Not changed: the Saturday recap, kudos, the
-- year's card, first rides and who came back. The club figures kept in hub_club_cache follow within ten minutes.
--
-- Undo: the same replacements the other way round, then drop function public._hub_rode(text, text).
-- ============================================================================

begin;

-- plain SQL with no settings of its own, so the planner folds it into each query
create or replace function public._hub_rode(p_status text, p_date text)
 returns boolean
 language sql
 stable
as $function$
  select p_status = 'done' or (p_status = 'active' and p_date < to_char(public._ksa_today(), 'YYYY-MM-DD'))
$function$;
revoke all on function public._hub_rode(text, text) from public, anon, authenticated;

do $patch$
declare p record; d text; n int; v_oid oid;
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261231140000') then return; end if;
  for p in select * from (values
      ('_hub_n',             $a$q.status = 'done'$a$, $b$_hub_rode(q.status, s.session_date)$b$, 1),
      ('_hub_count',         $a$q.status = 'done'$a$, $b$_hub_rode(q.status, s.session_date)$b$, 1),
      ('_hub_goal_n',        $a$any(p_accts) and q.status = 'done'$a$, $b$any(p_accts)$b$, 1),
      ('_hub_goal_n',        $a$where g.id = p_goal$a$, $b$where g.id = p_goal and _hub_rode(q.status, s.session_date)$b$, 1),
      ('_hub_goal_club_n',   $a$q.status = 'done'$a$, $b$_hub_rode(q.status, s.session_date)$b$, 1),
      ('_hub_club_n',        $a$q.status = 'done'$a$, $b$_hub_rode(q.status, s.session_date)$b$, 1),
      ('_hub_club_row',      $a$q.status = 'done'$a$, $b$_hub_rode(q.status, s.session_date)$b$, 2),
      ('_hub_club_lost',     $a$q.status = 'done'$a$, $b$_hub_rode(q.status, s.session_date)$b$, 1),
      ('_hub_level_row',     $a$q.status = 'done'$a$, $b$_hub_rode(q.status, s.session_date)$b$, 1),
      ('hub_month',          $a$q.status = 'done'$a$, $b$_hub_rode(q.status, s.session_date)$b$, 1),
      ('hub_feed',           $a$where q.status = 'done'$a$, $b$where _hub_rode(q.status, s.session_date)$b$, 2),
      ('hub_overview',       $a$where q.status = 'done'$a$, $b$where _hub_rode(q.status, s.session_date)$b$, 1),
      ('staff_hub_numbers',  $a$where q.status = 'done'
$a$, $b$where _hub_rode(q.status, s.session_date)
$b$, 1),
      ('_hub_tick',          $a$any(a.ids) and q.status = 'done'$a$, $b$any(a.ids) and _hub_rode(q.status, s2.session_date)$b$, 1)
    ) v(fn, was, now_, times) loop
    select count(*), min(oid::bigint)::oid into n, v_oid from pg_proc where pronamespace = 'public'::regnamespace and proname = p.fn;
    if n <> 1 then raise exception 'hub counts: % functions named %', n, p.fn; end if;
    d := pg_get_functiondef(v_oid);
    n := (length(d) - length(replace(d, p.was, ''))) / length(p.was);
    if n <> p.times then raise exception 'hub counts: % has the text % times, not %', p.fn, n, p.times; end if;
    execute replace(d, p.was, p.now_);
  end loop;
end $patch$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231140000', 'hub_counts_unclosed')
on conflict (version) do nothing;

commit;

-- Check (read only): 13, 0, 1
-- select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname <> '_hub_rode' and prosrc like '%\_hub\_rode(%') as patched_13,
--        (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%\_hub\_rode(%' and p.proname <> '_hub_rode' and not p.prosecdef) as not_definer_0,
--        (select count(*) from supabase_migrations.schema_migrations where version = '20261231140000') as ledger_1;

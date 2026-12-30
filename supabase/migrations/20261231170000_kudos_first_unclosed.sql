-- ============================================================================
-- Kudos and the first-ride numbers count a ride never closed out (2026-12-31, the user: "make kudos and first ride numbers
-- count unclosed rides too").
--
-- 'done' becomes _hub_rode (20261231140000: done, or checked in and the day over) in: hub_kudos (both the giver and the
-- one thanked rode that session), staff_hub_numbers (first Saturday rides of the month, and who came back within 28 days)
-- and _hub_going (how many of those going to a coming session have never ridden). A first ride on a night never closed out now counts in its own month, so a later month can lose that person.
-- No booking is written.
--
-- Undo: the same replacements the other way round.
-- ============================================================================

begin;

do $patch$
declare p record; d text; n int; v_oid oid;
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261231170000') then return; end if;
  if to_regprocedure('public._hub_rode(text, text)') is null then raise exception 'kudos: _hub_rode (20261231140000) is missing'; end if;
  for p in select * from (values
      ('hub_kudos',         $a$q.status = 'done'$a$,  $b$_hub_rode(q.status, (select s.session_date from sessions s where s.id = q.session_id))$b$, 2),
      ('staff_hub_numbers', $a$q.status = 'done'$a$,  $b$_hub_rode(q.status, s.session_date)$b$, 1),
      ('staff_hub_numbers', $a$q2.status = 'done'$a$, $b$_hub_rode(q2.status, s2.session_date)$b$, 1),
      ('_hub_going',        $a$q2.status = 'done'$a$, $b$_hub_rode(q2.status, s2.session_date)$b$, 1)
    ) v(fn, was, now_, times) loop
    select count(*), min(oid::bigint)::oid into n, v_oid from pg_proc where pronamespace = 'public'::regnamespace and proname = p.fn;
    if n <> 1 then raise exception 'kudos: % functions named %', n, p.fn; end if;
    d := pg_get_functiondef(v_oid);
    n := (length(d) - length(replace(d, p.was, ''))) / length(p.was);
    if n <> p.times then raise exception 'kudos: % has the text % times, not %', p.fn, n, p.times; end if;
    execute replace(d, p.was, p.now_);
  end loop;
end $patch$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231170000', 'kudos_first_unclosed')
on conflict (version) do nothing;

commit;

-- Check (read only): 3, 1
-- select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('hub_kudos', 'staff_hub_numbers', '_hub_going') and prosecdef and prosrc like '%\_hub\_rode(%') as patched_3,
--        (select count(*) from supabase_migrations.schema_migrations where version = '20261231170000') as ledger_1;

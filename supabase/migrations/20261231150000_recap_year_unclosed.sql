-- ============================================================================
-- The Saturday recap and the year card count a ride never closed out (2026-12-30, the user: "make the saturday recap and
-- year card count unclosed rides too").
--
-- 'done' becomes _hub_rode (20261231140000: done, or checked in and the day over) in: _hub_auto_post (the recap's riders,
-- rides, first rides, leads and the Saturday before), hub_feed (the member's own part of the recap; the year card),
-- hub_overview (the year), hub_pulse (the recap's dot) and _hub_push_tick (who the recap is sent to). A Saturday nobody
-- closed out gets its recap from midnight, on the next _hub_tick; the counts still follow for three days. No booking is
-- written. Not changed: kudos, and staff_hub_numbers' first rides and who came back.
--
-- Undo: the same replacements the other way round.
-- ============================================================================

begin;

do $patch$
declare p record; d text; n int; v_oid oid;
begin
  if exists (select 1 from supabase_migrations.schema_migrations where version = '20261231150000') then return; end if;
  if to_regprocedure('public._hub_rode(text, text)') is null then raise exception 'recap: _hub_rode (20261231140000) is missing'; end if;
  for p in select * from (values
      ('_hub_auto_post',  $a$ q.status = 'done'$a$,  $b$ _hub_rode(q.status, s.session_date)$b$, 2),
      ('_hub_auto_post',  $a$ q2.status = 'done'$a$, $b$ _hub_rode(q2.status, s2.session_date)$b$, 2),
      ('_hub_auto_post',  $a$ q3.status = 'done'$a$, $b$ _hub_rode(q3.status, s3.session_date)$b$, 1),
      ('hub_feed',        $a$q.customer_id = any(v_accts) and q.status = 'done'$a$, $b$q.customer_id = any(v_accts) and _hub_rode(q.status, s.session_date)$b$, 2),
      ('hub_feed',        $a$q2.status = 'done'$a$,  $b$_hub_rode(q2.status, s2.session_date)$b$, 1),
      ('hub_feed',        $a$q3.status = 'done'$a$,  $b$_hub_rode(q3.status, s3.session_date)$b$, 1),
      ('hub_feed',        $a$q4.status = 'done'$a$,  $b$_hub_rode(q4.status, s4.session_date)$b$, 1),
      ('hub_overview',    $a$q.customer_id = any(v_accts) and q.status = 'done'$a$, $b$q.customer_id = any(v_accts) and _hub_rode(q.status, s.session_date)$b$, 1),
      ('hub_pulse',       $a$q.customer_id = any(v_accts) and q.status = 'done'$a$, $b$q.customer_id = any(v_accts) and _hub_rode(q.status, (select s.session_date from sessions s where s.id = q.session_id))$b$, 1),
      ('_hub_push_tick',  $a$on q.session_id = p.session_id and q.status = 'done'$a$, $b$on q.session_id = p.session_id and _hub_rode(q.status, (select s.session_date from sessions s where s.id = q.session_id))$b$, 1)
    ) v(fn, was, now_, times) loop
    select count(*), min(oid::bigint)::oid into n, v_oid from pg_proc where pronamespace = 'public'::regnamespace and proname = p.fn;
    if n <> 1 then raise exception 'recap: % functions named %', n, p.fn; end if;
    d := pg_get_functiondef(v_oid);
    n := (length(d) - length(replace(d, p.was, ''))) / length(p.was);
    if n <> p.times then raise exception 'recap: % has the text % times, not %', p.fn, n, p.times; end if;
    execute replace(d, p.was, p.now_);
  end loop;
end $patch$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231150000', 'recap_year_unclosed')
on conflict (version) do nothing;

commit;

-- Check (read only): 5, 1
-- select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_hub_auto_post', 'hub_feed', 'hub_overview', 'hub_pulse', '_hub_push_tick') and prosecdef and prosrc like '%\_hub\_rode(%') as patched_5,
--        (select count(*) from supabase_migrations.schema_migrations where version = '20261231150000') as ledger_1;

-- ============================================================================
-- 20261225200500_bh25_db6.sql   (both databases: staging, then production)
-- Full review 2026-12-25, package db6: the two database halves the app packages f2 and f4 left.
--
-- What and why, per finding:
-- lens-money#1  A walk-up's locker rung up at the till as Pending, On the house or MM Team was never linked to its rental
--               (staff_locker_paid linked paid lines only), so its fee was asked for again as the key was given. Every
--               rung-up line is linked now. Only a paid line counts as money: _lk_paid, _lk_give_back, _lk_money_back, the
--               sweep, customer_lockers and customer_locker_change all read pay = 'paid' themselves. A rental whose line is
--               on the house or MM Team keeps pay as it is: 'desk' would tell the rider to pay at the desk. The link is
--               often here before the line it names, so it says how that line was rung up (p); the stored line's own
--               word counts first, and a link without p is read as a paid line's, as before.
-- app-10#4      The note typed in Team > Log hours for a ride (p_rows[].note) was dropped; it is kept with the hours, after
--               the fixed "<place> Volunteer".
--
-- Live text each patch expects, exactly once (code, never a comment; the file stops with a message otherwise):
--   staff_locker_paid(jsonb)                          20261209210000
--   staff_crew_volunteer_hours(text, jsonb, boolean)  20261222210800
-- Same signatures, attributes and grants. No row is touched. The app works before and after this file.
--
-- Roll back: the replacements the other way round.
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

drop function if exists pg_temp._bh25_sub6(regprocedure, text, text);
create function pg_temp._bh25_sub6(p_fn regprocedure, p_old text, p_new text)
returns void language plpgsql as $h$
declare d text := pg_get_functiondef(p_fn); n int;
begin
  if position(p_new in d) > 0 then raise notice 'bh25_db6: % already has it', p_fn; return; end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then raise exception 'bh25_db6: % holds the old text % times, expected 1: %', p_fn, n, left(btrim(p_old), 90); end if;
  execute replace(d, p_old, p_new);
end $h$;

-- ── 1. lens-money#1: every locker line rung up at the till is linked to its rental ─────────────────────────────
select pg_temp._bh25_sub6('public.staff_locker_paid(jsonb)',
$o$if c.pay is distinct from 'paid' or c.voided_at is not null$o$,
$n$if coalesce(c.pay, '') not in ('paid', 'pending', 'house', 'team') or c.voided_at is not null$n$);
select pg_temp._bh25_sub6('public.staff_locker_paid(jsonb)',
$o$pay = case when pay is null and not on_bill then 'desk' else pay end$o$,
$n$pay = case when pay is null and not on_bill and coalesce(c.pay, x ->> 'p', 'paid') in ('paid', 'pending') then 'desk' else pay end$n$);

-- ── 2. app-10#4: the note typed with a volunteer's hours is kept ───────────────────────────────────────────────
select pg_temp._bh25_sub6('public.staff_crew_volunteer_hours(text,jsonb,boolean)',
$o$left(btrim(coalesce(v_place, '') || ' Volunteer'), 300)$o$,
$n$left(concat_ws(' · ', btrim(coalesce(v_place, '') || ' Volunteer'), nullif(btrim(coalesce(x ->> 'note', '')), '')), 300)$n$);

do $chk$
declare f text;
begin
  foreach f in array array['public.staff_locker_paid(jsonb)', 'public.staff_crew_volunteer_hours(text,jsonb,boolean)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))
       or not has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
      raise exception 'bh25_db6: % lost its attributes or grants', f;
    end if;
  end loop;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225200500', 'bh25_db6') on conflict (version) do nothing;

commit;
notify pgrst, 'reload schema';

-- Check (read-only): one row, both true
-- select position('c.pay, x ->> ''p''' in pg_get_functiondef('public.staff_locker_paid(jsonb)'::regprocedure)) > 0 as locker_lines,
--        position('x ->> ''note''' in pg_get_functiondef('public.staff_crew_volunteer_hours(text,jsonb,boolean)'::regprocedure)) > 0 as hours_note;

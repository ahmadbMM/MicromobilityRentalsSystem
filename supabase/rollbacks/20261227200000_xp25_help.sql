-- ============================================================================
-- Rollback of 20261227200000_xp25_help.sql
-- Takes the two lines back out of _merge_more_spec and _pii_min_rpcs and drops the functions and the trigger. The table stays
-- with its rows closed to everybody: riders gave them with a yes, so dropping it (last line) is a decision of its own.
-- The site works without the functions: the row in Account does not show and staff see no mark from it.
-- ============================================================================
begin;
set local lock_timeout = '5s';
do $patch$
declare p record; d text;
begin
  for p in select * from (values
    ('public._merge_more_spec()', $b$,
    (64, 'customer_help',    'customer_id', '{}'::text[],                      '{}'::text[],                      null)
  ) v(ord,$b$, $a$
  ) v(ord,$a$),
    ('public._pii_min_rpcs()', $b$ 'staff_help_marks',$b$, '')
  ) v(fn, b, a) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.b in d) = 0 then raise notice '% does not hold the change', p.fn; continue; end if;
    execute replace(d, p.b, p.a);
  end loop;
end $patch$;
drop trigger if exists customers_help_gone on public.customers;
drop function if exists public._customer_help_gone();
drop function if exists public.staff_help_marks();
drop function if exists public.customer_help_set(text, text, text[], boolean);
drop function if exists public.customer_help(text, text);
drop function if exists public._help_kinds_on();
delete from supabase_migrations.schema_migrations where version = '20261227200000';
commit;
notify pgrst, 'reload schema';
-- drop table public.customer_help;

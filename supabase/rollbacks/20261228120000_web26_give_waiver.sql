-- ============================================================================
-- Rollback of 20261228120000_web26_give_waiver.sql
-- Takes the two pieces back out of staff_set_biz and _pii_min_rpcs and drops the functions and the two messages. The pages
-- work without them: the two controls do not show. waiver_links (who accepted, and when) and place_gives stay, closed to
-- everybody; dropping them (last lines) is a decision of its own. A setting give_kinds already saved stays and does nothing.
-- ============================================================================
begin;
set local lock_timeout = '5s';
do $patch$
declare p record; d text;
begin
  for p in select * from (values
    ('public._pii_min_rpcs()', $b$'staff_record_waiver', 'staff_waiver_accepts',$b$, $a$'staff_record_waiver',$a$),
    ('public.staff_set_biz(jsonb)', $b$'saved_riders','bring_usual','give_kinds']$b$, $a$'saved_riders','bring_usual']$a$)
  ) v(fn, b, a) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.b in d) = 0 then raise notice '% does not hold the change', p.fn; continue; end if;
    execute replace(d, p.b, p.a);
  end loop;
end $patch$;
drop function if exists public.customer_take_place(text, text, uuid, text, boolean);
drop function if exists public.customer_given_places(text, text);
drop function if exists public.customer_give_place(text, text, text, text, text);
drop function if exists public._give_ok(text);
drop function if exists public.staff_waiver_accepts(text);
drop function if exists public.waiver_accept(text, text);
drop function if exists public.waiver_open(text);
drop function if exists public._waiver_link(text);
drop function if exists public.customer_waiver_link(text, text, text);
delete from public.push_words where key in ('gaveplace', 'placetaken');
delete from supabase_migrations.schema_migrations where version = '20261228120000';
commit;
notify pgrst, 'reload schema';
-- drop table public.waiver_links;
-- drop table public.place_gives;

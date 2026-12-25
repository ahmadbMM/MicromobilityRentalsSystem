-- ============================================================================
-- What riders usually bring, per kind of session (Settings, Business, "What to bring"). For PROD and STAGING. Comes after
-- 20261227145000 (which wrote the list of public settings this one adds to).
--
-- Why: staff tick the usual things once per kind ('bring_usual' = {kind: [thing, ...]}) and a rider's ticket and Details read them,
-- so the setting has to be in the public copy (site_content 'biz.public'). It holds words of a fixed list, never a person's.
--
-- Changed in place, one piece found once: staff_set_biz(jsonb). No row is changed: the public copy takes the key at the next save.
-- Runs twice without harm. Rollback: supabase/rollbacks/20261227166000_xp25_bring_usual.sql
-- ============================================================================
begin;
set local lock_timeout = '5s';

do $patch$
declare d text := pg_get_functiondef('public.staff_set_biz(jsonb)'::regprocedure); a text := $a$'come_last','saved_riders'$a$; n int;
begin
  if position('''bring_usual''' in d) > 0 then raise notice 'staff_set_biz has bring_usual already'; return; end if;
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  if n <> 1 then raise exception 'staff_set_biz: the list of public settings was found % times, not once (20261227145000 comes first)', n; end if;
  execute replace(d, a, a || $b$,'bring_usual'$b$);
end $patch$;

do $chk$
begin
  if not exists (select 1 from pg_proc p where p.oid = 'public.staff_set_biz(jsonb)'::regprocedure and p.prosecdef and p.proconfig::text like '%search_path=public%') then
    raise exception 'staff_set_biz lost SECURITY DEFINER or its search_path';
  end if;
  if has_function_privilege('anon', 'public.staff_set_biz(jsonb)', 'execute') or not has_function_privilege('authenticated', 'public.staff_set_biz(jsonb)', 'execute') then
    raise exception 'staff_set_biz: its rights are not as before';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227166000', 'xp25_bring_usual')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

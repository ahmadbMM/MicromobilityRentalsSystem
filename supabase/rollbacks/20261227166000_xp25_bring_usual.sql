-- Takes 20261227166000_xp25_bring_usual.sql back. The setting staff saved stays in staff_options; the public copy loses it at the next save.
begin;
set local lock_timeout = '5s';
do $patch$
declare d text := pg_get_functiondef('public.staff_set_biz(jsonb)'::regprocedure);
begin
  if position($a$,'bring_usual'$a$ in d) > 0 then execute replace(d, $a$,'bring_usual'$a$, ''); end if;
end $patch$;
delete from supabase_migrations.schema_migrations where version = '20261227166000';
commit;
notify pgrst, 'reload schema';

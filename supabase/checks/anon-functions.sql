-- Every function of public that anybody can call without signing in, as the live database has it (read-only). Compare with
-- scripts/anon-functions-allow.json, which is read from the migrations and also holds names a DO block closed.
select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as fn, p.prosecdef as definer
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and has_function_privilege('anon', p.oid, 'execute')
   and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
 order by 1;

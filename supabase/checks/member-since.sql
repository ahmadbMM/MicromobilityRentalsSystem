-- Read-only check that 20270101170000 is applied: one row, every column true.
select
  (select p.prosecdef and 'search_path=public' = any (p.proconfig) and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
     from pg_proc p where p.oid = 'public._member_since(text)'::regprocedure) as closed,
  (select position('_member_since' in p.prosrc) > 0 from pg_proc p where p.oid = 'public._mcard_data(text)'::regprocedure) as card_uses_it,
  not exists (select 1 from public.customer_tags t where t.tag_id = 'tag_saturday' and t.added_at > 1577836800000
               and public._member_since(t.customer_id) > (to_timestamp(t.added_at / 1000.0) at time zone 'Asia/Riyadh')::date) as never_later_than_the_tag,
  (select count(*) = 1 from supabase_migrations.schema_migrations where version = '20270101170000') as ledger;

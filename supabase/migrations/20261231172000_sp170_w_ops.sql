-- Two nightly jobs say more on the admins' "Behind the site" card (sp170 149, 160), through the one guarded way every job
-- reports by (ops_report, 20261231171400):
--   doors    what answered to the public key alone and should not have: how many (n) and up to 20 names (open). The run's log,
--            which is public, says only that something did.
--   backup   that the night's copy was opened and counted (opened, tables, rows), or at which step it stopped (why).
-- Nothing else changes: the same key, the same limits, and still only what the card shows is kept. It needs
-- 20261231171400 first, and stops without it.
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main
begin;
set local lock_timeout = '5s';

do $m$
declare
  f regprocedure := to_regprocedure('public.ops_report(text,text,boolean,jsonb)');
  d text; c text;
  kinds constant text := '''backup'', ''nightly'', ''uptime'', ''pages'', ''deploy'')';
  put constant text := '  insert into ops_reports (kind, at, ok, data) values';
begin
  if f is null or to_regclass('public.ops_reports') is null then
    raise exception 'sp170_w_ops: run 20261231171400_sp170_a_ops.sql first';
  end if;
  for c in select conname from pg_constraint where conrelid = 'public.ops_reports'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%''deploy''%' and pg_get_constraintdef(oid) not like '%''doors''%' loop
    execute format('alter table public.ops_reports drop constraint %I', c);
    alter table public.ops_reports add constraint ops_reports_kind_check check (kind in ('backup', 'nightly', 'uptime', 'pages', 'deploy', 'doors'));
  end loop;
  d := pg_get_functiondef(f);
  if position('''doors''' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, kinds, ''))) / length(kinds) <> 1 or (length(d) - length(replace(d, put, ''))) / length(put) <> 1 then
    raise exception 'sp170_w_ops: ops_report is not the text this was written for';
  end if;
  d := replace(d, kinds, '''backup'', ''nightly'', ''uptime'', ''pages'', ''deploy'', ''doors'')');
  d := replace(d, put, $p$  if p_kind = 'doors' then
    if d ->> 'n' ~ '^\d{1,4}$' then o := o || jsonb_build_object('n', (d ->> 'n')::int); end if;
    if jsonb_typeof(d -> 'open') = 'array' then
      o := o || jsonb_build_object('open', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select x from jsonb_array_elements_text(d -> 'open') x where x ~ '^[a-z_][a-z0-9_]{0,62}$' limit 20) y));
    end if;
  elsif p_kind = 'backup' then
    if d ->> 'opened' in ('true', 'false') then o := o || jsonb_build_object('opened', (d ->> 'opened')::boolean); end if;
    foreach k in array array['tables', 'rows'] loop
      if d ->> k ~ '^\d{1,12}$' then o := o || jsonb_build_object(k, (d ->> k)::bigint); end if;
    end loop;
    if d ->> 'why' ~ '^[a-z]{1,12}$' then o := o || jsonb_build_object('why', d ->> 'why'); end if;
  end if;
$p$ || put);
  execute d; -- create or replace of the same signature: its owner and grants stay
end $m$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261231172000', 'sp170_w_ops') on conflict do nothing;
commit;
notify pgrst, 'reload schema';

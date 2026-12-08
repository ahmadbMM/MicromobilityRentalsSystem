-- ============================================================================
-- 20261208200000_gravel_counts_as
--
-- A Gravel bike can be counted as a Hybrid or a Road bike (the user, 2026-12-08: "for gravel bikes add an option when
-- adding or modifying a gravel bike to choose whether to consider it a hybrid bike or road bike in the inventory so it
-- adds to their amounts"). bikes.counts_as holds 'Road' or 'Hybrid'; null counts the bike as Gravel only. The app
-- adds such a bike to the Road or Hybrid amounts in Inventory > Bikes, and offers it to riders booked on that type.
-- Only a Gravel bike may carry it.
--
-- Rollback:
--   revoke select (counts_as) on public.bikes from anon, authenticated;
--   alter table public.bikes drop column if exists counts_as;
-- Idempotent: safe to re-run.
-- ============================================================================

begin;

alter table public.bikes add column if not exists counts_as text;
alter table public.bikes drop constraint if exists bikes_counts_as_check;
alter table public.bikes add constraint bikes_counts_as_check
  check (counts_as is null or (counts_as in ('Road', 'Hybrid') and type = 'Gravel'));

-- the fleet is read by column (20260911120000): the new one joins the list
grant select (counts_as) on public.bikes to anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261208200000', 'gravel_counts_as')
on conflict (version) do nothing;

commit;

-- Check (read only): the column is in, anon can read it, and the ledger row is ours.
select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = 'bikes' and column_name = 'counts_as';
select has_column_privilege('anon', 'public.bikes', 'counts_as', 'select') as anon_reads;
select version, name from supabase_migrations.schema_migrations where version = '20261208200000';

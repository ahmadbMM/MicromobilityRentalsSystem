-- Staff UI round ui30 (the user, 2026-11-30: "do them all"): a product's reorder point.
--
-- The Store's products show days of stock left (the last 30 days' order moves, worked out in the staff app) and, with this
-- column, a reorder point an admin sets on the product: the product is marked Reorder in the list once its stock is at or
-- below it. It lives beside the product's other staff-only settings (supplier, its code, cost, staff note) in
-- store_product_private, which keeps its RLS (staff read, admins write) and its grants; customers never see it.
--
-- A database without this column: the app asks for it once, finds none, and shows no field and no Reorder mark.
-- Undo: alter table public.store_product_private drop column if exists reorder_at; and delete the ledger row.

begin;

alter table public.store_product_private add column if not exists reorder_at int;
alter table public.store_product_private drop constraint if exists store_product_private_reorder_check;
alter table public.store_product_private add constraint store_product_private_reorder_check
  check (reorder_at is null or reorder_at between 0 and 10000);

comment on column public.store_product_private.reorder_at is
  'Staff-only reorder point: the product is marked Reorder on the staff Products list when its stock is at or below it (ui30, 2026-11-30).';

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201110000', 'store_reorder_point')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- Check (read only).
select (select data_type from information_schema.columns
         where table_schema = 'public' and table_name = 'store_product_private' and column_name = 'reorder_at') as reorder_at_type,
       (select relrowsecurity from pg_class where oid = 'public.store_product_private'::regclass) as rls_on,
       (select version from supabase_migrations.schema_migrations where version = '20261201110000') as ledger;

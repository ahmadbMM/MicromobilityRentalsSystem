-- ============================================================================
-- 20270101140000_water_brand_safa.sql   (both databases; AFTER the app that carries assets/water/safa.webp is deployed)
-- The water brands' list gains Safa (the user, 2027-01-01: "add safa"), with its picture, after the brands it has.
-- A list that already holds a brand of that name is left as it is. No function changes.
-- Rollback: delete from public.water_brands where lower(btrim(name)) = 'safa';
--           delete from supabase_migrations.schema_migrations where version = '20270101140000';
-- Runs twice without harm.
-- ============================================================================
begin;
set local lock_timeout = '5s';

insert into public.water_brands (name, name_ar, image, sort)
select 'Safa', 'صفا', '/assets/water/safa.webp', (select coalesce(max(sort), 0) + 1 from public.water_brands)
 where not exists (select 1 from public.water_brands where lower(btrim(name)) = 'safa');

insert into supabase_migrations.schema_migrations (version, name)
values ('20270101140000', 'water_brand_safa')
on conflict (version) do nothing;

commit;

-- Check (read-only): select name, name_ar, image, active, sort from public.water_brands order by sort;   -- Safa last

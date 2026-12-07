-- ============================================================================
-- The Diplomat tag (the user, 2026-12-07: "add a new diplomat tag"). A diplomat, or anyone on an embassy's or a
-- consulate's staff. A locked tag like the Medical doctor and Banker tags (20261119700000, 20261126150000): staff give
-- it by hand (never auto-granted) and only staff see it (customer_tags is staff-only, policy "staff full"). A globe
-- drawn in lines on diplomatic navy (TAG_BRANDS.diplomat).
-- The description is what staff read when they tap the tag (_tagInfo).
-- Data only: no function, no grant, no policy changes. Idempotent.
--
-- Rollback:
--   delete from public.customer_tags where tag_id = 'tag_diplomat';
--   delete from public.tags where id = 'tag_diplomat';
-- ============================================================================

begin;

insert into public.tags (id, slug, name, color, description, auto_grant, locked, created_at)
values
  ('tag_diplomat', 'diplomat', 'Diplomat', '#1e3a6e',
   'A diplomat, or on the staff of an embassy or a consulate. Given by staff, seen only by staff. Marked beside their name on accounts and bookings and counted in the reports.',
   false, true, (extract(epoch from now()) * 1000)::bigint)
on conflict (id) do update set color = excluded.color;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261207230000', 'diplomat_tag')
on conflict (version) do nothing;

commit;

-- Check (read only): the tag is in and locked, and the ledger row is ours.
select id, slug, name, color, locked, auto_grant from public.tags where id = 'tag_diplomat';
select version, name from supabase_migrations.schema_migrations where version = '20261207230000';

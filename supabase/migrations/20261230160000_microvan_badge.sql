-- ============================================================================
-- The Drove the MicroVan badge (2026-12-30, the user: "add a new badge called Drove the MicroVan for driving the
-- micromobility van ... i want the badge to have the van in it").
--
-- Staff-given (a rider's Badges button, or Community > Badges), like Talent Scout: nothing in the data says who drove
-- the van. Held only: a rider sees it once they hold it, never greyed under Badges to earn and never offered to request
-- (the "Customers and members see it" switch in Community > Badges turns that round).
--
-- The app and the website draw it themselves (icon 'microvan': the black van with its green M and stripe on a green
-- medal, _bdgVan / Medal.tsx) and word it in every language; the columns here are the English and Arabic fallback.
--
-- Safe before or after the app: an app without the drawing shows the plain medal. Until this runs the badge cannot be given.
--
-- Undo (only while nobody has been given it):
--   delete from public.badges where id = 'bd_microvan';
-- ============================================================================

begin;

insert into public.badges (id, slug, icon, color, name, name_ar, description, description_ar, system, auto, sort, held_only) values
  ('bd_microvan', 'microvan', 'microvan', 'green', 'Drove the MicroVan', 'قيادة المايكروفان',
   'Drive the MicroVan.', 'قيادة فان مايكروموبيليتي.', true, false, 88, true)
on conflict (slug) do update set icon = excluded.icon, color = excluded.color, name = excluded.name, name_ar = excluded.name_ar,
  description = excluded.description, description_ar = excluded.description_ar, system = true, auto = false, retired = false,
  sort = excluded.sort, held_only = true;

do $chk$
begin
  if (select count(*) from public.badges where id = 'bd_microvan' and slug = 'microvan' and system and not auto and not retired and held_only) <> 1 then
    raise exception 'the Drove the MicroVan badge is missing';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261230160000', 'microvan_badge')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- check (read-only): expect one row, microvan / microvan / green / held_only true / auto false
-- select slug, icon, color, name, name_ar, system, auto, held_only, sort from public.badges where id = 'bd_microvan';

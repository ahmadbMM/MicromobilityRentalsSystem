-- ============================================================================
-- Rode the ALVAS TT Bike, and Super Licence for its holders only (2026-12-30, the user: "hide the swimming instructor
-- badge from customer who didn't earn it ... add a new rode the ALVAS TT bike badge on top of the rode the carbon club
-- one"; "hide the learn to ride badge too only for its earners show it").
--
-- 1. bd_alvas_tt: staff-given, seen by every rider, the level over Carbon Club in the app and on the website (both draw
--    it themselves, icon 'alvas_tt', and word it in every language; the columns are the English and Arabic fallback).
-- 2. bd_super_licence (Finished Learn to ride) and bd_swim_instructor: held_only. The second has been since
--    20261112223000; it is written again so this file says the whole rule.
-- The dated badges' week is the app's and the website's own (_bdgSeason near, seasonProgress near): nothing here.
--
-- number below main: applied on staging as 20261231110000 before 20261231120000 (friday_ride_ladder) reached main; the
-- two touch different rows, so their order does not matter.
--
-- Undo: update public.badges set held_only = false where id = 'bd_super_licence';
--       delete from public.badges where id = 'bd_alvas_tt';   -- only while nobody has been given it
-- ============================================================================

begin;

insert into public.badges (id, slug, icon, color, name, name_ar, description, description_ar, system, auto, sort, held_only) values
  ('bd_alvas_tt', 'alvas_tt', 'alvas_tt', 'purple', 'Rode the ALVAS TT Bike', 'ركوب دراجة ALVAS TT',
   'Ride the ALVAS TT bike.', 'ركوب دراجة ALVAS TT للسباق ضد الساعة.', true, false, 141, false)
on conflict (slug) do update set icon = excluded.icon, color = excluded.color, name = excluded.name, name_ar = excluded.name_ar,
  description = excluded.description, description_ar = excluded.description_ar, system = true, auto = false, retired = false,
  sort = excluded.sort;

update public.badges set held_only = true where slug in ('super_licence', 'swim_instructor') and not held_only;

do $chk$
begin
  if not exists (select 1 from public.badges where id = 'bd_alvas_tt' and slug = 'alvas_tt' and system and not auto and not retired) then
    raise exception 'the ALVAS TT badge is missing';
  end if;
  if (select count(*) from public.badges where slug in ('super_licence', 'swim_instructor') and held_only) <> 2 then
    raise exception 'Super Licence and Swimming Instructor are not held only';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231110000', 'alvas_tt_badge')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

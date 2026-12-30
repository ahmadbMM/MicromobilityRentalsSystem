-- ============================================================================
-- The Friday Ride's badge ladder (2026-12-30, the user: "create badges for friday rides for the number of time attended
-- the same way other signature rides are").
--
-- Eight levels at 1, 2, 3, 5, 10, 25, 50 and 100 Friday Rides, the steps of the Saturday social ride's ladder.
-- The app and the website count them from the rider's own done Friday Rides (_mrBadges, lib/ride-record.ts), as they
-- count the Saturday ladder; nothing is written to customer_badges. These rows put the levels in the catalogue, so riders
-- see the ones still to earn and staff see them in Community > Badges. The app words and draws them itself in every
-- language; the columns here are the English and Arabic fallback. Monument is drawn special, which the table cannot
-- hold: gold here, as Hall of Fame.
--
-- Safe before or after the app: until this runs a level reached still shows as earned, the rest are not listed.
--
-- Undo:
--   delete from public.badges where slug in ('first_light', 'second_wind', 'breakaway', 'tempo', 'echelon', 'road_captain', 'queen_stage', 'monument');
--   delete from supabase_migrations.schema_migrations where version = '20261231120000';
-- ============================================================================

begin;

insert into public.badges (id, slug, icon, color, name, name_ar, description, description_ar, system, auto, sort) values
  ('bd_first_light', 'first_light', 'sunrise', 'teal', 'First Light', 'أول الضوء', 'Your first Friday Ride', 'أول جولة جمعة', true, true, 262),
  ('bd_second_wind', 'second_wind', 'sunrise', 'silver', 'Second Wind', 'النفَس الثاني', '2 Friday Rides', 'جولتا جمعة', true, true, 263),
  ('bd_breakaway', 'breakaway', 'sunrise', 'orange', 'Breakaway', 'الانفراد', '3 Friday Rides', '3 جولات جمعة', true, true, 264),
  ('bd_tempo', 'tempo', 'sunrise', 'green', 'Tempo', 'الإيقاع الثابت', '5 Friday Rides', '5 جولات جمعة', true, true, 265),
  ('bd_echelon', 'echelon', 'sunrise', 'blue', 'Echelon', 'تشكيل المروحة', '10 Friday Rides', '10 جولات جمعة', true, true, 266),
  ('bd_road_captain', 'road_captain', 'sunrise', 'gold', 'Road Captain', 'قائد الطريق', '25 Friday Rides', '25 جولة جمعة', true, true, 267),
  ('bd_queen_stage', 'queen_stage', 'sunrise', 'purple', 'Queen Stage', 'المرحلة الملكية', '50 Friday Rides', '50 جولة جمعة', true, true, 268),
  ('bd_monument', 'monument', 'sunrise', 'gold', 'Monument', 'الكلاسيكية الكبرى', '100 Friday Rides', '100 جولة جمعة', true, true, 269)
on conflict (slug) do update set icon = excluded.icon, color = excluded.color, name = excluded.name, name_ar = excluded.name_ar,
  description = excluded.description, description_ar = excluded.description_ar, system = true, auto = true, retired = false,
  sort = excluded.sort;

do $chk$
begin
  if (select count(*) from public.badges where slug in ('first_light', 'second_wind', 'breakaway', 'tempo', 'echelon', 'road_captain', 'queen_stage', 'monument')
      and icon = 'sunrise' and system and auto and not retired) <> 8 then
    raise exception 'the Friday Ride ladder is not whole';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231120000', 'friday_ride_ladder')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- check (read-only): expect 8
-- select count(*) from public.badges where icon = 'sunrise' and system and auto and not retired;

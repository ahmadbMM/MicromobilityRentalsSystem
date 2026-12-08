-- Summer Splash Finisher badge (the user, 2026-12-08, on the Summer Splash Jeddah 2026 results: "create a badge only for summer
-- splash"). The race was not a MicroMobility session, so nothing computes it: it is given when staff link a finisher's result
-- on the post (race_result_links hands out the post's badge_id), or by staff by hand; shown only to holders (held_only).
-- The app and the website draw it as a race medal: SPLASH struck on the summer sea's blues, on a sunny orange ribbon
-- (BDG_RACE summer_splash). The post is found by its organiser's link, so the same file serves production (post 19) and
-- staging (its copy).
begin;

insert into public.badges (id, slug, icon, color, name, name_ar, description, description_ar, system, auto, sort, held_only) values
  ('bd_summer_splash', 'summer_splash', 'summer_splash', 'blue', 'Summer Splash Finisher', 'إنجاز سمر سبلاش',
   'Finished Summer Splash Jeddah 2026, the 5 KM or the 2 KM.', 'أكمل سمر سبلاش جدة 2026، سباق 5 كم أو 2 كم.',
   true, false, 86, true)
on conflict (slug) do update set icon = excluded.icon, color = excluded.color, name = excluded.name, name_ar = excluded.name_ar,
  description = excluded.description, description_ar = excluded.description_ar, system = true, auto = false, retired = false,
  sort = excluded.sort, held_only = true;

update public.race_results set badge_id = 'bd_summer_splash'
 where link = 'https://my.raceresult.com/413324/results' and badge_id is distinct from 'bd_summer_splash';

do $chk$
begin
  if not exists (select 1 from public.badges where id = 'bd_summer_splash' and slug = 'summer_splash' and system and not auto and not retired and held_only) then
    raise exception 'the summer_splash badge is missing';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261209160000', 'summer_splash_badge')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- check (read-only): expect the badge row, and the post's badge_id where the post exists
-- select b.slug, b.icon, b.held_only, b.auto, (select string_agg(r.id::text || ':' || r.badge_id, ',') from public.race_results r
--   where r.link = 'https://my.raceresult.com/413324/results') posts from public.badges b where b.id = 'bd_summer_splash';

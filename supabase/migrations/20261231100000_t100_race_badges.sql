-- ============================================================================
-- The Saudi Arabia T100's badges, one per race it really has (2026-12-30, the user: "from the t100 jeddah website get how
-- many races will there be and change their badges on our website based on them because i don't think there will be 3 types
-- of triathlons and add a badge for the t100 run race").
--
-- t100triathlon.com/saudi-arabia/participate lists two triathlons, the 100km (2 / 80 / 18 km) and the Sprint (750 m / 20 / 5 km),
-- and the 5 km and 1 km runs. So:
--   t100         stays: the 100km Triathlon
--   t100_sprint  new:   the Sprint Triathlon
--   t100_run     new:   the runs, 5 km or 1 km
--   t50, t25     retired: no such race. Nobody held either, no post and no request named them (read 2026-12-30); this file
--                       stops if that has changed. The rows stay, so it can be undone: update badges set retired = false.
-- customer_race_news names the race medals it shows after a race: the two new ones take the place of the two gone, in the
-- live function's own text, so its header, rights and everything else stay as they are.
--
-- Safe before the app: an app without the drawings shows the plain medal with the English or Arabic name below.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if exists (select 1 from public.customer_badges where badge_id in ('bd_t50', 'bd_t25'))
     or exists (select 1 from public.badge_requests where badge_id in ('bd_t50', 'bd_t25'))
     or exists (select 1 from public.race_results where badge_id in ('bd_t50', 'bd_t25')) then
    raise exception 'T50 or T25 is in use now: decide what those riders get first';
  end if;
end $pre$;

update public.badges set retired = true where id in ('bd_t50', 'bd_t25');

insert into public.badges (id, slug, icon, color, name, name_ar, description, description_ar, system, auto, sort) values
  ('bd_t100_sprint', 't100_sprint', 't100_sprint', 'blue', 'T100 Sprint Finisher', 'إنجاز T100 سبرنت',
   'Finished the Sprint Triathlon at the Saudi Arabia T100 in Jeddah', 'أنهيت ترايثلون السبرنت في T100 السعودية بجدة', true, false, 76),
  ('bd_t100_run', 't100_run', 't100_run', 'silver', 'T100 Run Finisher', 'إنجاز جري T100',
   'Finished the 5 km or 1 km run at the Saudi Arabia T100 in Jeddah', 'أنهيت سباق الجري 5 كم أو 1 كم في T100 السعودية بجدة', true, false, 77)
on conflict (slug) do update set icon = excluded.icon, color = excluded.color, name = excluded.name, name_ar = excluded.name_ar,
  description = excluded.description, description_ar = excluded.description_ar, system = true, auto = false, retired = false, sort = excluded.sort;

do $fn$
declare d text := pg_get_functiondef('public.customer_race_news(text,text)'::regprocedure);
  a constant text := '''t100'', ''t50'', ''t25''';
  b constant text := '''t100'', ''t100_sprint'', ''t100_run''';
begin
  if position(b in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'customer_race_news does not name the T100 medals once'; end if;
  execute replace(d, a, b);
end $fn$;

do $chk$
begin
  if (select count(*) from public.badges where slug in ('t100', 't100_sprint', 't100_run') and system and not auto and not retired) <> 3
     or exists (select 1 from public.badges where slug in ('t50', 't25') and not retired) then
    raise exception 'the T100 badges are not the three races';
  end if;
  if not exists (select 1 from pg_proc p where p.oid = 'public.customer_race_news(text,text)'::regprocedure and p.prosecdef
                  and p.provolatile = 's' and p.proconfig::text like '%search_path=public%' and p.prosrc like '%t100_run%' and p.prosrc not like '%''t50''%')
     or not has_function_privilege('anon', 'public.customer_race_news(text,text)', 'execute') then
    raise exception 'customer_race_news lost its header or its rights';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231100000', 't100_race_badges')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

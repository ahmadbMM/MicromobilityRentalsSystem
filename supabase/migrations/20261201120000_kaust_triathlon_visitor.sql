-- KAUST Triathlon Visitor badge (the user, 2026-12-01: "create a badge for KAUST Triathlon one for participants who finish the
-- race and one for visitors"). The finisher's badge kaust_triathlon came with 20261122150000_kaust_triathlon; this adds the
-- visitor's: given by staff to those who came to cheer (visitors book nothing, so nothing computes it), shown only to holders.
-- The app draws it as the KAUST medal in teal on a sand ribbon (BDG_RACE kaust_tri_vis).
begin;

insert into public.badges (id, slug, icon, color, name, name_ar, description, description_ar, system, auto, sort, held_only) values
  ('bd_kaust_triathlon_visitor', 'kaust_triathlon_visitor', 'kaust_tri_vis', 'teal', 'KAUST Triathlon Visitor', 'زائر ترايثلون كاوست',
   'Came to cheer at the KAUST Triathlon with the MicroMobility community.', 'حضر لتشجيع المتسابقين في ترايثلون كاوست مع مجتمع مايكروموبيليتي.',
   true, false, 87, true)
on conflict (slug) do update set icon = excluded.icon, color = excluded.color, name = excluded.name, name_ar = excluded.name_ar,
  description = excluded.description, description_ar = excluded.description_ar, system = true, auto = false, retired = false,
  sort = excluded.sort, held_only = true;

do $chk$
begin
  if not exists (select 1 from public.badges where slug = 'kaust_triathlon_visitor' and system and not auto and not retired and held_only) then
    raise exception 'the kaust_triathlon_visitor badge is missing';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201120000', 'kaust_triathlon_visitor')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- check (read-only):
-- select slug, icon, color, sort, held_only, auto, system, retired from public.badges where slug like 'kaust_triathlon%';

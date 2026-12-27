-- Victory Lap 2nd Edition (the user, 2026-12-27: "create a new session for the 2nd edition of victory lap ... theme it the
-- same way and create a badge for it"). Kamin Sports' second race at the Jeddah Corniche Circuit, Saturday 2 January 2027.
-- It is the same kind (ride_kind 'vlap'), look and machinery as the first: the athlete step, Doubles team codes, the
-- share gate, the ticket question, the staff's Athletes and teams and reports. What tells the editions apart is the
-- date's own mark, sessions.vl.ed = 2 (the session row: supabase/checks/victory-lap-2-session-2027-01-02.sql). The app
-- and the website read the divisions' names, distances and work off it (4K Sprint, 6K Open, 6K Elite on the entry's
-- codes so, op, el: _vl_entry_guard is unchanged).
--
--   1. The finisher's badge, victory_lap_2: the lap ring with a 2 (icon lapring2), black and white as the first. Earned
--      by a finished (done) row on a Victory Lap date marked ed 2 (the app and the website compute it, as the first);
--      shown to its holders only.
--   2. customer_race_news: the medal worked out from a finished race is the edition's own (victory_lap for a date
--      without the mark, victory_lap_2 for one with it), and customer_race_seen keeps the new medal's "seen". Both are
--      rebuilt from their live text with those two lines changed (create or replace keeps their grants; the text
--      carries SECURITY DEFINER and the search_path).
--
-- To undo: put the two functions back from 20261227180000_xp25_after_race.sql, then
--   delete from public.customer_badges where badge_id = 'bd_victory_lap_2'; delete from public.badges where id = 'bd_victory_lap_2';
begin;

-- ── 1. the finisher's badge ────────────────────────────────────────────────────
insert into public.badges (id, slug, icon, color, name, name_ar, description, description_ar, system, auto, sort, held_only) values
  ('bd_victory_lap_2', 'victory_lap_2', 'lapring2', 'purple', 'Victory Lap 2', 'فيكتوري لاب 2',
   'Finish Victory Lap 2nd Edition.', 'إكمال سباق فيكتوري لاب النسخة الثانية.', true, true, 93, true)
on conflict (slug) do update set icon = excluded.icon, color = excluded.color, name = excluded.name, name_ar = excluded.name_ar,
  description = excluded.description, description_ar = excluded.description_ar, system = true, auto = true, retired = false,
  sort = excluded.sort, held_only = true;

-- ── 2. the after-race medal knows the edition ──────────────────────────────────
do $patch$
declare
  d text;
  a constant text := $s$('vlap', 'victory_lap')) x(kind, slug) on s.ride_kind = x.kind$s$;
  b constant text := $s$('vlap', 'victory_lap'), ('vlap', 'victory_lap_2')) x(kind, slug) on s.ride_kind = x.kind and (x.kind <> 'vlap' or (x.slug = 'victory_lap_2') = (coalesce(s.vl->>'ed', '') = '2'))$s$;
  c constant text := $s$array['defe_5k', 'rm_buildup', 'victory_lap']$s$;
  e constant text := $s$array['defe_5k', 'rm_buildup', 'victory_lap', 'victory_lap_2']$s$;
begin
  d := pg_get_functiondef('public.customer_race_news(text,text)'::regprocedure);
  if position(b in d) = 0 then
    if position(a in d) = 0 then raise exception 'customer_race_news is not the text this migration was written from'; end if;
    execute replace(d, a, b);
  end if;
  d := pg_get_functiondef('public.customer_race_seen(text,text,bigint[],bigint[],text[],boolean)'::regprocedure);
  if position(e in d) = 0 then
    if position(c in d) = 0 then raise exception 'customer_race_seen is not the text this migration was written from'; end if;
    execute replace(d, c, e);
  end if;
end $patch$;

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
begin
  if not exists (select 1 from public.badges where slug = 'victory_lap_2' and icon = 'lapring2' and system and auto and not retired and held_only) then
    raise exception 'the victory_lap_2 badge is missing';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
              where ns.nspname = 'public' and p.proname in ('customer_race_news', 'customer_race_seen')
                and (not p.prosecdef or p.proconfig is null)) then
    raise exception 'a definer function lost SECURITY DEFINER or its search_path';
  end if;
  if position($s$('vlap', 'victory_lap_2')$s$ in pg_get_functiondef('public.customer_race_news(text,text)'::regprocedure)) = 0
     or position($s$'victory_lap', 'victory_lap_2']$s$ in pg_get_functiondef('public.customer_race_seen(text,text,bigint[],bigint[],text[],boolean)'::regprocedure)) = 0 then
    raise exception 'the after-race medal does not know the 2nd edition';
  end if;
  if not has_function_privilege('anon', 'public.customer_race_news(text,text)', 'execute')
     or not has_function_privilege('anon', 'public.customer_race_seen(text,text,bigint[],bigint[],text[],boolean)', 'execute') then
    raise exception 'an after-race function lost a client grant';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261228140000', 'victory_lap_2')
on conflict (version) do nothing;
commit;

-- Check (read-only; expect the badge row, and true, true):
-- select id, slug, icon, color, sort, system, auto, retired, held_only from public.badges where slug = 'victory_lap_2';
-- select position('victory_lap_2' in pg_get_functiondef('public.customer_race_news(text,text)'::regprocedure)) > 0 as news,
--        position('victory_lap_2' in pg_get_functiondef('public.customer_race_seen(text,text,bigint[],bigint[],text[],boolean)'::regprocedure)) > 0 as seen;

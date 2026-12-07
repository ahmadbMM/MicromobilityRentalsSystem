-- ============================================================================
-- A whole race keeps its groups and its doubles partners (the user, 2026-12-07, on Victory Lap by Fitness Empire:
-- "a new event that is done before i want you to publish its results in the website and booking app in the best way
-- possible, extract all possible results and details ... do the everything applicable to it that you did to kaust").
--
-- Victory Lap has five races (Women's and Men's Singles, Women's, Men's and Mixed Doubles) in four divisions each:
-- twenty lists. race_results.detail gains, all optional:
--   a contest's  grp, grp_ar  its group (the race); when every contest names one, the board shows the groups as pills
--                tab, tab_ar  its short name inside the group (the division), the tab's words
--                pair         a doubles race: a row per athlete, the two partners sharing the place and the time
--   a row's      w            the partner's name (a `pair` contest)
--                tm           the team's label as the organiser gave it ("Team 43")
-- The post itself was loaded by the lead with SQL (production post 6, staging post 5), as the KAUST Triathlon's was.
-- _rr_detail is the cleaner staff_result_detail_save runs a staff edit through: without this it dropped the new
-- fields the first time staff saved the race. Patched IN PLACE from the live definition (pg_get_functiondef keeps the
-- search_path and the grants); nothing else changes, and a race without the fields is stored exactly as before.
--
-- Rollback: take the three contest lines ('grp' .. 'pair') and the row's 'w', 'tm' pair back out of _rr_detail.
-- Idempotent. Needs 20261207003000_race_result_links.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure);
  if position('''grp_ar''' in d) > 0 then
    return;  -- already patched
  end if;
  n := replace(d, E'        ''team'', coalesce(x->''team'' = ''true''::jsonb, false),\n',
                  E'        ''team'', coalesce(x->''team'' = ''true''::jsonb, false),\n'
               || E'        ''grp'', nullif(left(btrim(coalesce(x->>''grp'', '''')), 80), ''''), ''grp_ar'', nullif(left(btrim(coalesce(x->>''grp_ar'', '''')), 80), ''''),\n'
               || E'        ''tab'', nullif(left(btrim(coalesce(x->>''tab'', '''')), 80), ''''), ''tab_ar'', nullif(left(btrim(coalesce(x->>''tab_ar'', '''')), 80), ''''),\n'
               || E'        ''pair'', case when x->''pair'' = ''true''::jsonb and x->''team'' is distinct from ''true''::jsonb then true end,\n');
  n := replace(n, E'      ''r'', _rr_int(x->''r''), ''gr'', _rr_int(x->''gr''),',
                  E'      ''w'', nullif(left(btrim(coalesce(x->>''w'', '''')), 120), ''''), ''tm'', nullif(left(btrim(coalesce(x->>''tm'', '''')), 40), ''''),\n'
               || E'      ''r'', _rr_int(x->''r''), ''gr'', _rr_int(x->''gr''),');
  if position('''grp_ar''' in n) = 0 or position('''tm'', nullif' in n) = 0 then
    raise exception '_rr_detail changed since 20261207003000: rebuild this file from the live definition';
  end if;
  execute n;
end $patch$;

-- The cleaner keeps them, and still drops what it does not know.
do $chk$
declare v jsonb;
begin
  v := public._rr_detail('{"contests":[{"k":"a","name":"A","grp":"G","grp_ar":"ج","tab":"T","tab_ar":"ت","pair":true,"zz":1},{"k":"b","name":"B","team":true,"pair":true}],
                           "rows":[{"id":"r1","k":"a","n":"One","r":1,"t":"30:00","w":"Two","tm":"Team 1","zz":1},{"id":"r2","k":"b","n":"Three"}]}'::jsonb);
  if v->'contests'->0->>'grp' <> 'G' or v->'contests'->0->>'tab_ar' <> 'ت' or (v->'contests'->0->'pair') is distinct from 'true'::jsonb
     or v->'contests'->0 ? 'zz' or v->'contests'->1 ? 'pair' or v->'contests'->1 ? 'grp'
     or v->'rows'->0->>'w' <> 'Two' or v->'rows'->0->>'tm' <> 'Team 1' or v->'rows'->0 ? 'zz' or v->'rows'->1 ? 'w' then
    raise exception '_rr_detail does not keep the groups and the partners: %', v;
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261207200000', 'race_results_groups_pairs') on conflict (version) do nothing;

commit;

-- Check (read only):
-- select position('''grp_ar''' in pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure)) > 0 as keeps_groups,
--        position('''tm'', nullif' in pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure)) > 0 as keeps_partners,
--        not has_function_privilege('anon', 'public._rr_detail(jsonb)', 'execute') as anon_cannot,
--        exists (select 1 from supabase_migrations.schema_migrations
--                 where version = '20261207200000' and name = 'race_results_groups_pairs') as ledger;

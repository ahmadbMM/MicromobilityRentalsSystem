-- ============================================================================
-- A lap race keeps its lap counts (the user, 2026-12-08: "a new event that is done before i want you to publish its
-- results in the website and booking app in the best way possible, extract all possible results and details and info
-- you can", with the 3rd Open cycling race for all at Jeddah Corniche Circuit, raceresult 395519, and Summer Splash
-- Jeddah 2026, raceresult 413324).
--
-- The cycling race (Friday 24 April 2026) is ten categories by age and gender, men 7 laps and women 4; a rider who did
-- not complete them is a DNF with the laps they rode. race_results.detail gains two optional fields:
--   a row's      lc  how many laps the rider rode
--   a contest's  lc  the race's laps
-- Times may carry hundredths (59:07.55): `t` was already free text, the clients read them.
-- Summer Splash needs nothing new (Def'e's ct, p, nat and 10K-JED's split legs).
-- _rr_detail is the cleaner staff_result_detail_save runs a staff edit through: without this it dropped the counts the
-- first time staff saved the race. Patched IN PLACE from the live definition (pg_get_functiondef keeps the search_path
-- and the grants), on top of 20261207220000.
--
-- This file's first form (applied on staging and production for an hour on 2026-12-08) named the field `lp`. A peer's
-- S3F aquathlon work names a leg's lap TIMES `lp` ({leg: [lap time, ...]}, with a contest's `lpm`), so this one is
-- `lc`: the first form's two `lp` lines are taken back out here, and production post 21's rows and contests renamed.
--
-- Rollback: take the two 'lc' lines back out of _rr_detail.
-- Idempotent. Needs 20261207220000_race_results_run_details.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure);
  -- the first form's lines, out
  n := replace(d, E'        ''lp'', case when btrim(coalesce(x->>''lp'', '''')) ~ ''^[0-9]{1,3}$'' and (x->>''lp'')::integer > 0 then (x->>''lp'')::integer end,\n', '');
  n := replace(n, E' ''an'', _rr_int(x->''an''), ''lp'', _rr_int(x->''lp''),\n', E' ''an'', _rr_int(x->''an''),\n');
  if position('''lc'', case when' in n) = 0 then
    n := replace(n, E'        ''book'', nullif(left(btrim(coalesce(x->>''book'', '''')), 40), ''''),\n',
                    E'        ''book'', nullif(left(btrim(coalesce(x->>''book'', '''')), 40), ''''),\n'
                 || E'        ''lc'', case when btrim(coalesce(x->>''lc'', '''')) ~ ''^[0-9]{1,3}$'' and (x->>''lc'')::integer > 0 then (x->>''lc'')::integer end,\n');
  end if;
  if position('''lc'', _rr_int' in n) = 0 then
    n := replace(n, E' ''an'', _rr_int(x->''an''),\n',
                    E' ''an'', _rr_int(x->''an''), ''lc'', _rr_int(x->''lc''),\n');
  end if;
  if position('''lc'', case when' in n) = 0 or position('''lc'', _rr_int' in n) = 0 or position('_rr_int(x->''lp'')' in n) > 0 then
    raise exception '_rr_detail changed since 20261207220000: rebuild this file from the live definition';
  end if;
  if n is distinct from d then execute n; end if;
end $patch$;

-- The cleaner keeps them, and still drops what it does not know.
do $chk$
declare v jsonb;
begin
  v := public._rr_detail('{"contests":[{"k":"a","name":"A","lc":7,"zz":1},{"k":"b","name":"B","lc":"x"}],
                           "rows":[{"id":"r1","k":"a","n":"One","r":1,"t":"59:07.55","lc":7,"zz":1},
                                   {"id":"r2","k":"a","n":"Two","t":"DNF","lc":5},{"id":"r3","k":"b","n":"Three"}]}'::jsonb);
  if v->'contests'->0 ? 'zz' or (v->'contests'->0->>'lc')::int <> 7 or v->'contests'->1 ? 'lc'
     or v->'rows'->0->>'t' <> '59:07.55' or (v->'rows'->0->>'lc')::int <> 7 or (v->'rows'->1->>'lc')::int <> 5
     or v->'rows'->0 ? 'zz' or v->'rows'->2 ? 'lc' then
    raise exception '_rr_detail does not keep the lap counts: %', v;
  end if;
end $chk$;

-- Production post 21 (the cycling race) was loaded with the first form's `lp`: the same numbers, now `lc`.
update race_results r
   set detail = jsonb_set(jsonb_set(r.detail,
         '{contests}', (select jsonb_agg(case when c ? 'lp' and jsonb_typeof(c->'lp') = 'number' then (c - 'lp') || jsonb_build_object('lc', c->'lp') else c end order by o)
                          from jsonb_array_elements(r.detail->'contests') with ordinality t(c, o))),
         '{rows}', (select jsonb_agg(case when x ? 'lp' and jsonb_typeof(x->'lp') = 'number' then (x - 'lp') || jsonb_build_object('lc', x->'lp') else x end order by o)
                      from jsonb_array_elements(r.detail->'rows') with ordinality t(x, o)))
 where r.link = 'https://my.raceresult.com/395519/results'
   and exists (select 1 from jsonb_array_elements(r.detail->'rows') x where jsonb_typeof(x->'lp') = 'number');

insert into supabase_migrations.schema_migrations (version, name)
values ('20261208210000', 'race_results_laps') on conflict (version) do nothing;

commit;

-- Read-only check after applying (expect: true, true, false, true, true):
-- select position('''lc'', case when' in pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure)) > 0 as contest_laps,
--        position('''lc'', _rr_int' in pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure)) > 0 as row_laps,
--        position('_rr_int(x->''lp'')' in pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure)) > 0 as first_form_left,
--        not has_function_privilege('anon', 'public._rr_detail(jsonb)', 'execute') as anon_cannot,
--        exists (select 1 from supabase_migrations.schema_migrations
--                 where version = '20261208210000' and name = 'race_results_laps') as ledger;

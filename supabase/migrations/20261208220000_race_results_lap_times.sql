-- ============================================================================
-- A leg's laps on the results board (the user, 2026-12-08, on the S3F U20 Series Jeddah 2: "add the lap times to the
-- board too").
--
-- The S3F U20 Series Jeddah 2 (Masafat, Sunday 17 May 2026, timed on Sporthive) is a youth aquathlon whose run is laps
-- of 320 m: Junior and Under 15 run 5, Under 13 runs 3. race_results.detail gains two optional fields:
--   a row's      lp   {leg: [lap time, ...]}   e.g. {"run": ["01:07", "01:11", "01:17", "01:16", "01:17"]}
--   a contest's  lpm  {leg: metres a lap}      e.g. {"run": 320}
-- The booking app and the website list the laps under their leg in an opened row (time, pace, place on the lap, the
-- fastest lap). _rr_detail is the cleaner staff_result_detail_save runs a staff edit through: without this it dropped
-- both fields the first time staff saved the race. Patched IN PLACE from the live definition (pg_get_functiondef keeps
-- the search_path and the grants), on top of 20261207210000 and 20261207220000.
--
-- 20261208210000_race_results_laps (a peer's cycling race, raceresult 395519) first named a lap COUNT `lp` (a whole
-- number on a contest and on a row) and was applied in that form; its second form renames it `lc` and takes the two `lp`
-- lines back out. This file takes the same two lines out too, so the two files run in either order: neither leaves an
-- `lp` that is a number, and each finds its own anchors (the `book` line, the `gt` line, the `an` line) untouched.
--
-- Rollback: take the 'lp' and 'lpm' lines back out of _rr_detail.
-- Idempotent. Needs 20261207210000_race_results_run_fields and 20261207220000_race_results_run_details.
-- (Written as 20261208200000, then 20261208210000: both numbers were taken that day, by gravel_counts_as and the peer's
-- race_results_laps.)
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure);
  -- the peer's first form (a lap count named lp), out
  n := replace(d, E'        ''lp'', case when btrim(coalesce(x->>''lp'', '''')) ~ ''^[0-9]{1,3}$'' and (x->>''lp'')::integer > 0 then (x->>''lp'')::integer end,\n', '');
  n := replace(n, E' ''an'', _rr_int(x->''an''), ''lp'', _rr_int(x->''lp''),\n', E' ''an'', _rr_int(x->''an''),\n');
  if position('''lpm'', case when jsonb_typeof' in n) = 0 then
    n := replace(n, E'        ''book'', nullif(left(btrim(coalesce(x->>''book'', '''')), 40), ''''),\n',
                    E'        ''book'', nullif(left(btrim(coalesce(x->>''book'', '''')), 40), ''''),\n'
                 || E'        ''lpm'', case when jsonb_typeof(x->''lpm'') = ''object'' then\n'
                 || E'                  (select jsonb_object_agg(lower(left(btrim(key), 20)), round(value::text::numeric)::integer)\n'
                 || E'                     from (select key, value from jsonb_each(x->''lpm'') where jsonb_typeof(value) = ''number''\n'
                 || E'                              and value::text::numeric between 10 and 100000 and btrim(key) <> '''' limit 8) q) end,\n');
  end if;
  if position('''lp'', case when jsonb_typeof' in n) = 0 then
    n := replace(n, E'      ''gt'', nullif(left(btrim(coalesce(x->>''gt'', '''')), 20), ''''),\n',
                    E'      ''gt'', nullif(left(btrim(coalesce(x->>''gt'', '''')), 20), ''''),\n'
                 || E'      ''lp'', case when jsonb_typeof(x->''lp'') = ''object'' then\n'
                 || E'                (select jsonb_object_agg(lower(left(btrim(key), 20)),\n'
                 || E'                          (select jsonb_agg(left(btrim(e), 20) order by eo)\n'
                 || E'                             from (select e, eo from jsonb_array_elements_text(value) with ordinality u(e, eo) order by eo limit 30) q2))\n'
                 || E'                   from (select key, value from jsonb_each(x->''lp'') where jsonb_typeof(value) = ''array''\n'
                 || E'                            and jsonb_array_length(value) > 0 and btrim(key) <> '''' limit 8) q) end,\n');
  end if;
  if position('''lpm'', case when jsonb_typeof' in n) = 0 or position('''lp'', case when jsonb_typeof' in n) = 0
     or position('_rr_int(x->''lp'')' in n) > 0 or position('(x->>''lp'')::integer' in n) > 0 then
    raise exception '_rr_detail changed since 20261207220000: rebuild this file from the live definition';
  end if;
  if n is distinct from d then execute n; end if;
end $patch$;

-- The cleaner keeps them, and still drops what it does not know.
do $chk$
declare v jsonb;
begin
  v := public._rr_detail('{"contests":[{"k":"a","name":"A","lpm":{"run":320,"bad":"x"},"zz":1}],
                           "rows":[{"id":"r1","k":"a","n":"One","r":1,"t":"12:53","lp":{"run":["01:07","01:11"]},"zz":1},
                                   {"id":"r2","k":"a","n":"Two","lp":[1,2]}]}'::jsonb);
  if v->'contests'->0 ? 'zz' or v->'contests'->0->'lpm'->>'run' <> '320' or v->'contests'->0->'lpm' ? 'bad'
     or v->'rows'->0->'lp'->'run'->>1 <> '01:11' or v->'rows'->0 ? 'zz' or v->'rows'->1 ? 'lp' then
    raise exception '_rr_detail does not keep the laps: %', v;
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261208220000', 'race_results_lap_times') on conflict (version) do nothing;

commit;

-- Read-only check after applying (expect: true, true, false, true, true):
-- select position('''lp'', case when jsonb_typeof' in pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure)) > 0 as keeps_laps,
--        position('''lpm'', case when jsonb_typeof' in pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure)) > 0 as keeps_lap_length,
--        position('_rr_int(x->''lp'')' in pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure)) > 0 as count_lp_left,
--        not has_function_privilege('anon', 'public._rr_detail(jsonb)', 'execute') as anon_cannot,
--        exists (select 1 from supabase_migrations.schema_migrations
--                 where version = '20261208220000' and name = 'race_results_lap_times') as ledger;

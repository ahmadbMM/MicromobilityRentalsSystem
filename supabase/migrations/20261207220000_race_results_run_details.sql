-- ============================================================================
-- A race ranked by its chip time keeps its gun time (the user, 2026-12-07, on Masafat's 10K-JED: "a new event that is
-- done before i want you to publish its results in the website and booking app in the best way possible, extract all
-- possible results and details and info you can").
--
-- 10K-JED (Jeddah, Friday 4 December 2026, timed on Sporthive) has four races: 10 KM, 5 KM, 3 KM Family, 3 KM Kids,
-- 1,275 finishers. The organiser ranks by the CHIP time, so a row's `t` is the chip time (20261207210000's `ct` is for
-- a race ranked by the gun). race_results.detail gains one optional field:
--   a row's  gt  the gun time, shown beside the chip time in an opened row
-- Pace and nationality are 20261207210000's `p` and `nat`. The timing mats are legs named s1 .. s8 (a leg's name was
-- already free). The post itself was loaded by the lead with SQL (production post 8).
-- _rr_detail is the cleaner staff_result_detail_save runs a staff edit through: without this it dropped the field the
-- first time staff saved the race. Patched IN PLACE from the live definition (pg_get_functiondef keeps the search_path
-- and the grants), on top of 20261207200000 and 20261207210000 whether or not they ran.
-- This file's first form (applied on staging and production for an hour on 2026-12-07) also kept a contest's `m` and a
-- row's `c`; 20261207210000 landed meanwhile with `p` and `nat` for the same things, so those two lines are taken
-- back out here.
--
-- Rollback: take the row's 'gt' line back out of _rr_detail.
-- Idempotent. Needs 20261207003000_race_result_links.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure);
  n := replace(d, E'        ''m'', case when jsonb_typeof(x->''m'') = ''number'' and (x->>''m'')::numeric between 100 and 1000000 then round((x->>''m'')::numeric)::integer end,\n', '');
  n := replace(n, E'      ''c'', case when upper(btrim(coalesce(x->>''c'', ''''))) ~ ''^[A-Z]{2}$'' then upper(btrim(x->>''c'')) end,\n', '');
  if position('''gt'', nullif' in n) = 0 then
    n := replace(n, E' ''t'', left(btrim(coalesce(x->>''t'', '''')), 20),\n',
                    E' ''t'', left(btrim(coalesce(x->>''t'', '''')), 20),\n'
                 || E'      ''gt'', nullif(left(btrim(coalesce(x->>''gt'', '''')), 20), ''''),\n');
  end if;
  if position('''gt'', nullif' in n) = 0 then
    raise exception '_rr_detail changed since 20261207003000: rebuild this file from the live definition';
  end if;
  if n is distinct from d then execute n; end if;
end $patch$;

-- The cleaner keeps it, and still drops what it does not know.
do $chk$
declare v jsonb;
begin
  v := public._rr_detail('{"contests":[{"k":"a","name":"A","m":10000,"zz":1}],
                           "rows":[{"id":"r1","k":"a","n":"One","r":1,"t":"38:23","gt":"38:25","c":"SA","zz":1,"legs":{"s1":["15:58","",1]}},
                                   {"id":"r2","k":"a","n":"Two"}]}'::jsonb);
  if v->'contests'->0 ? 'zz' or v->'contests'->0 ? 'm' or v->'rows'->0->>'gt' <> '38:25' or v->'rows'->0 ? 'c' or v->'rows'->0 ? 'zz'
     or v->'rows'->0->'legs'->'s1'->>0 <> '15:58' or v->'rows'->1 ? 'gt' then
    raise exception '_rr_detail does not keep the gun time: %', v;
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261207220000', 'race_results_run_details') on conflict (version) do nothing;

commit;

-- Read-only check after applying (expect: true, false, false, true, true):
-- select position('''gt'', nullif' in pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure)) > 0 as keeps_gun,
--        position('''m'', case when jsonb_typeof' in pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure)) > 0 as metres,
--        position('''c'', case when upper' in pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure)) > 0 as country,
--        not has_function_privilege('anon', 'public._rr_detail(jsonb)', 'execute') as anon_cannot,
--        exists (select 1 from supabase_migrations.schema_migrations
--                 where version = '20261207220000' and name = 'race_results_run_details') as ledger;

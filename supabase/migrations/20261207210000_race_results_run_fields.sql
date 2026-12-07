-- ============================================================================
-- 20261207210000 race_results_run_fields
-- A run's own details on the results board (the user, 2026-12-07, on the Def'e Breast Cancer Awareness 5K Run:
-- "extract all possible results and details and info you can"). The organiser's list of a run carries more than a
-- triathlon's: a chip time beside the gun time it ranks by, a pace, a nationality, and an age-group place with no
-- group name. race_results.detail gains, all optional:
--   a row's      ct   the chip time (t is then the gun time)
--                p    the pace as the organiser words it
--                nat  the country's two letters, upper case
--                an   how many are in the row's age group (a race that names no groups)
--   a contest's  at   the start's time of day, h:mm or h:mm:ss (the clock times are worked out from it)
-- The post itself was loaded by the lead with SQL, as the KAUST Triathlon's was. _rr_detail is the cleaner
-- staff_result_detail_save runs a staff edit through: without this it dropped the new fields the first time staff
-- saved the race. Patched IN PLACE from the live definition (pg_get_functiondef keeps the search_path and the grants;
-- 20261207200000 patched the same function the same day for Victory Lap's groups and pairs, and either order works);
-- nothing else changes, and a race without the fields is stored exactly as before.
--
-- Rollback: take the contest's 'at' line and the row's 'ct' .. 'an' lines back out of _rr_detail.
-- Idempotent. Needs 20261207003000_race_result_links.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public._rr_detail(jsonb)'::regprocedure);
  if position('''nat'', case' in d) > 0 then
    return;  -- already patched
  end if;
  n := replace(d, E'        ''book'', nullif(left(btrim(coalesce(x->>''book'', '''')), 40), ''''),\n',
                  E'        ''book'', nullif(left(btrim(coalesce(x->>''book'', '''')), 40), ''''),\n'
               || E'        ''at'', case when btrim(coalesce(x->>''at'', '''')) ~ ''^[0-9]{1,2}:[0-9]{2}(:[0-9]{2})?$'' then btrim(x->>''at'') end,\n');
  n := replace(n, E'''t'', left(btrim(coalesce(x->>''t'', '''')), 20),\n',
                  E'''t'', left(btrim(coalesce(x->>''t'', '''')), 20),\n'
               || E'      ''ct'', nullif(left(btrim(coalesce(x->>''ct'', '''')), 20), ''''), ''p'', nullif(left(btrim(coalesce(x->>''p'', '''')), 30), ''''),\n'
               || E'      ''nat'', case when btrim(coalesce(x->>''nat'', '''')) ~ ''^[A-Za-z]{2}$'' then upper(btrim(x->>''nat'')) end, ''an'', _rr_int(x->''an''),\n');
  if position('''at'', case' in n) = 0 or position('''nat'', case' in n) = 0 then
    raise exception 'race_results_run_fields: _rr_detail is not the text this patch was written for';
  end if;
  execute n;
end $patch$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261207210000', 'race_results_run_fields') on conflict (version) do nothing;

commit;

-- Read-only check after applying (expect: SA, 19:15:00, 3, 1:00, race_results_run_fields):
-- select d #>> '{rows,0,nat}' as nat, d #>> '{contests,0,at}' as at, d #>> '{rows,0,an}' as an, d #>> '{rows,0,ct}' as ct,
--        (select name from supabase_migrations.schema_migrations where version = '20261207210000') as ledger
--   from (select public._rr_detail('{"contests":[{"k":"a","at":"19:15:00"}],"rows":[{"k":"a","n":"X","ct":"1:00","nat":"sa","an":3}]}'::jsonb) d) z;

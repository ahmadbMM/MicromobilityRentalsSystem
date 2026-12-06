-- ============================================================================
-- Race results in full (the user, 2026-12-06, on the KAUST Triathlon results: "try to extract all results and show them
-- in our website even detailed results ... allow people to search by name and by bib number").
--
-- A post may now carry the whole race beside its short list of places: race_results.detail, one JSON object
--   {v: 1, source, contests: [{k, name, name_ar, team, link}], rows: [{k, b, n, ag, g, r, gr, ar, t, tr, legs}]}
-- (k = the contest a row belongs to, b = bib, n = full name or team name, ag = age group, g = F / M / '', r / gr / ar =
-- overall / gender / age-group place, t = finish time, tr = the transitions together, legs = {swim|bike|run:
-- [time, pace or speed, overall place on the leg, age-group place on the leg]}). The booking app and the website draw it
-- as a searchable results board (by name or bib). Full names, as in the list of places (the 2026-12-01 exception).
--
--  1. race_results.detail (null for a post without one), 600 KB at most.
--  2. _rr_card says whether a post has it ('detailed'); result_get hands it over with the rest of the post.
--     results_popup is unchanged: the pop-up shows the post and opens the board through result_get.
-- staff_result_save writes named columns only, so editing a post in the staff app keeps its detail.
--
-- Rollback:
--   restore _rr_card and result_get from 20261201130000; alter table public.race_results drop column if exists detail;
--   delete from supabase_migrations.schema_migrations where version = '20261206210000';
-- Numbered 20261206200000 when applied on 2026-12-06; the Tidy answers migration was given that number too, so this
-- file moved to 20261206210000 and its ledger row was moved with it on both databases (update ... set version).
-- Idempotent. Needs 20261201130000_race_results.
-- ============================================================================

begin;

alter table public.race_results add column if not exists detail jsonb;
alter table public.race_results drop constraint if exists race_results_detail_ok;
alter table public.race_results add constraint race_results_detail_ok check (
  detail is null or (jsonb_typeof(detail) = 'object' and jsonb_typeof(detail->'rows') = 'array'
                     and jsonb_typeof(detail->'contests') = 'array' and octet_length(detail::text) <= 600000));

create or replace function public._rr_card(r public.race_results)
 returns jsonb
 language sql
 stable
 set search_path to 'public'
as $function$
  select jsonb_build_object('id', r.id, 'event', r.event, 'event_ar', r.event_ar, 'title', r.title, 'title_ar', r.title_ar,
           'date', r.event_date, 'link', r.link, 'photo', r.photo is not null, 'sessions', to_jsonb(r.session_ids),
           'rows', jsonb_array_length(r.standings), 'members_only', r.members_only, 'published_at', r.published_at,
           'detailed', r.detail is not null);
$function$;

create or replace function public.result_get(p_rid bigint, p_id text default null, p_token text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v jsonb := _rr_viewer(p_id, p_token); r race_results%rowtype;
begin
  select * into r from race_results where id = p_rid and status = 'published';
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if r.members_only and not (v->>'member')::boolean then return jsonb_build_object('ok', false, 'error', 'members'); end if;
  if v->>'id' is not null then
    insert into race_result_seen (customer_id, result_id) values (v->>'id', r.id) on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'item', _rr_card(r) || jsonb_build_object(
    'body', r.body, 'body_ar', r.body_ar, 'standings', r.standings, 'photo_url', r.photo, 'detail', r.detail));
end $function$;

-- The column is the table's own: nobody outside reads the table (20261201130000 revoked it), only these functions.
do $chk$
declare f record;
begin
  for f in select p.proname, p.prosecdef, p.proconfig, p.oid from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname in ('result_get', '_rr_card') loop
    if not exists (select 1 from unnest(coalesce(f.proconfig, '{}')) c where c like 'search_path=%') then
      raise exception '% has no search_path', f.proname;
    end if;
    if f.proname = 'result_get' and not f.prosecdef then raise exception 'result_get is not SECURITY DEFINER'; end if;
    if f.proname = 'result_get' and not has_function_privilege('anon', f.oid, 'execute') then raise exception 'the pages cannot reach result_get'; end if;
  end loop;
  if has_table_privilege('anon', 'public.race_results', 'select') then raise exception 'race_results is readable from outside'; end if;
end $chk$;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20261206210000', 'race_results_detail')
on conflict (version) do nothing;

commit;

-- Read-only check after applying (expect: detail column, constraint, result_get hands detail, ledger row):
-- select (select count(*) from information_schema.columns where table_name = 'race_results' and column_name = 'detail') as col,
--        (select count(*) from pg_constraint where conname = 'race_results_detail_ok') as con,
--        (select pg_get_functiondef('public.result_get(bigint,text,text)'::regprocedure) like '%''detail'', r.detail%') as get_ok,
--        (select pg_get_functiondef('public._rr_card(public.race_results)'::regprocedure) like '%''detailed''%') as card_ok,
--        (select name from supabase_migrations.schema_migrations where version = '20261206210000') as ledger;

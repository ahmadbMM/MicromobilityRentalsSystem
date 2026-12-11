-- ============================================================================
-- 20261212090000_rider_read_batch
--
-- A rider's page asks several of its own reads in one request (the user, 2026-12-11: "on peak hours the system is
-- crashing and lagging so much, find me solutions", then "yes build 3 and 4"). The logs of 5, 6 and 8 December showed
-- a rider's page sending about 30 requests in its first minute over 24 functions and tables; with 100 to 160 riders
-- opening it in the same hour the web layer ran out of connections and every read, the desk's too, timed out.
--
-- rider_read_batch(p_calls) takes up to eight calls, [{"f": "<function>", "a": {<named arguments>}}, ...], runs each
-- as the caller (security invoker: the caller's own right to execute each function is what Postgres checks) and
-- answers a JSON array in the same order: {"v": <what the function answers>} or {"e": {code, message, details,
-- hint}} when that one call raised. One failing call does not fail the others. Only the functions named in c_ok are
-- run; the page's list (_BATCH_RPC in app.src.html) is the same one, and tests/rider-read-batch.spec.ts holds the two
-- together. They are the rider's read functions; nothing that saves is in it. A name that is not in the list, has no
-- function, or is given an argument the function does not take answers code PGRST202 for that call, which the page
-- reads as "ask this one the old way".
--
-- An answer is written as PostgREST writes it: a function returning rows gives an array of row objects, any other
-- gives its value. The whole batch runs under the caller's one statement limit (3 s for a rider), so the page sends
-- at most six calls in one.
--
-- Riders only: granted to anon and nobody else. A staff sign-in never calls it (the page batches only requests sent
-- with the public key), so the first-names-only desk's allow-list (_pgrst_pre_request) is not involved.
-- ============================================================================

begin;

create or replace function public.rider_read_batch(p_calls jsonb)
 returns json
 language plpgsql
 volatile
 security invoker
 set search_path to ''
as $function$
declare
  c_ok constant text[] := array[
    'my_bookings', 'customer_profile', 'customer_token_ok', 'customer_pwd_state', 'customer_fix_fields',
    'community_member', 'petromin_member', 'customer_my_badges', 'customer_my_titles', 'customer_emergency',
    'customer_about', 'customer_blood_type', 'customer_whatsapp', 'customer_sport', 'customer_merch', 'my_results',
    'safety_mine', 'testimonial_mine', 'ambassador_mine', 'results_popup', 'customer_wallet',
    'customer_updates_unread', 'customer_lockers', 'customer_locker_offer', 'customer_care_mine', 'volunteer_me',
    'learn_ladder', 'circuit_mine', 'customer_my_badge_requests'];
  v_out json[] := '{}';
  v_call jsonb; v_fn text; v_args jsonb; v_key text; v_idx int; v_typ text; v_list text; v_sql text; v_res json;
  v_n int; v_set boolean; v_names text[]; v_types oid[];
  v_code text; v_msg text; v_det text; v_hint text;
begin
  if p_calls is null or jsonb_typeof(p_calls) <> 'array' or jsonb_array_length(p_calls) > 8 then
    raise exception 'BATCH_SHAPE' using errcode = '22023';
  end if;
  for v_call in select t.value from jsonb_array_elements(p_calls) with ordinality as t(value, ord) order by t.ord loop
    begin
      v_fn := v_call->>'f';
      v_args := coalesce(v_call->'a', '{}'::jsonb);
      if v_fn is null or not (v_fn = any(c_ok)) or jsonb_typeof(v_args) <> 'object' then
        raise exception 'not a batched read: %', coalesce(v_fn, '(none)') using errcode = 'PT202';
      end if;
      select count(*) into v_n
        from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = v_fn;
      if v_n <> 1 then
        raise exception 'no single function public.%', v_fn using errcode = 'PT202';
      end if;
      -- unnest: an oidvector cast to an array counts from 0, this one from 1 like proargnames
      select p.proretset, p.proargnames, array(select unnest(p.proargtypes::oid[]))
        into v_set, v_names, v_types
        from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = v_fn;
      v_list := '';
      for v_key in select k from jsonb_object_keys(v_args) as k order by k loop
        v_idx := array_position(v_names[1:coalesce(array_length(v_types, 1), 0)], v_key);
        if v_idx is null then
          raise exception 'public.% takes no argument %', v_fn, v_key using errcode = 'PT202';
        end if;
        v_typ := pg_catalog.format_type(v_types[v_idx], null);
        v_list := v_list || case when v_list = '' then '' else ', ' end
          || pg_catalog.quote_ident(v_key) || ' => ($1'
          || case when v_typ in ('json', 'jsonb') then ' -> ' else ' ->> ' end
          || pg_catalog.quote_literal(v_key) || ')::' || v_typ;
      end loop;
      if v_set then
        v_sql := 'select coalesce(json_agg(x), ''[]''::json) from public.' || pg_catalog.quote_ident(v_fn) || '(' || v_list || ') x';
      else
        v_sql := 'select to_json(public.' || pg_catalog.quote_ident(v_fn) || '(' || v_list || '))';
      end if;
      execute v_sql into v_res using v_args;
      v_out := array_append(v_out, json_build_object('v', v_res));
    exception when others then
      get stacked diagnostics v_code = returned_sqlstate, v_msg = message_text,
                              v_det = pg_exception_detail, v_hint = pg_exception_hint;
      v_out := array_append(v_out, json_build_object('e', json_build_object(
        'code', case when v_code = 'PT202' then 'PGRST202' else v_code end,
        'message', v_msg, 'details', nullif(v_det, ''), 'hint', nullif(v_hint, ''))));
    end;
  end loop;
  return array_to_json(v_out);
end $function$;

revoke all on function public.rider_read_batch(jsonb) from public, anon, authenticated;
grant execute on function public.rider_read_batch(jsonb) to anon;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261212090000', 'rider_read_batch')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read only; a made-up account, so every answer is the functions' "not signed in" answer):
-- set local role anon;
-- select public.rider_read_batch('[{"f":"customer_token_ok","a":{"p_id":"x","p_token":"y"}},{"f":"my_bookings","a":{"p_id":"x","p_token":"y"}},{"f":"customer_login","a":{}},{"f":"customer_wallet","a":{"p_nope":1}}]'::jsonb);
--   expect [{"v":false},{"v":[]},{"e":{"code":"PGRST202",...}},{"e":{"code":"PGRST202",...}}]
-- reset role;
-- select has_function_privilege('anon', 'public.rider_read_batch(jsonb)', 'execute') as anon_can,
--        has_function_privilege('authenticated', 'public.rider_read_batch(jsonb)', 'execute') as staff_can,
--        (select name from supabase_migrations.schema_migrations where version = '20261212090000') as ledger;

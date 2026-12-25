-- ============================================================================
-- Rollback of 20261228110000_web26_rider.sql
-- Takes each changed piece back out of the functions and drops the new functions. The pages work without them: the
-- session list is one read again, and the new controls do not show. What staff and riders put in stays, closed to
-- everybody: session_albums, calendar_feeds.openings, ride_distances.file_km and file_date, and any GPX proof still
-- waiting (the wider checks stay with it). Dropping them (last lines) is a decision of its own.
-- ============================================================================
begin;
set local lock_timeout = '5s';
do $patch$
declare p record; d text;
begin
  for p in select * from (values
    ('public.staff_market_listings(jsonb)', $b$(h.name_en ilike v_like or position(v_nq in _mkt_norm(h.name_ar)) > 0)$b$, $a$h.name_en ilike v_like$a$),
    ('public.staff_market_listings(jsonb)', $b$(l.title ilike v_like or position(v_nq in _mkt_norm(l.title)) > 0)$b$, $a$l.title ilike v_like$a$),
    ('public.staff_market_sellers(jsonb)', $b$(c.name ilike v_like or position(v_nq in _mkt_norm(c.name)) > 0)$b$, $a$c.name ilike v_like$a$),
    ('public.staff_market_sellers(jsonb)', $b$  v_nq := nullif(_mkt_norm(v_q), ''); /* Arabic whichever way it is spelled (20261228110000) */
  v_qd := regexp_replace($b$, $a$  v_qd := regexp_replace($a$),
    ('public.staff_market_sellers(jsonb)', $b$declare v_nq text; v_status text;$b$, $a$declare v_status text;$a$),
    ('public.staff_market_listings(jsonb)', $b$(c.name ilike v_like or position(v_nq in _mkt_norm(c.name)) > 0)$b$, $a$c.name ilike v_like$a$),
    ('public.staff_market_listings(jsonb)', $b$  v_nq := nullif(_mkt_norm(v_q), ''); /* Arabic whichever way it is spelled (20261228110000) */
  v_qd := regexp_replace($b$, $a$  v_qd := regexp_replace($a$),
    ('public.staff_market_listings(jsonb)', $b$declare v_nq text; v_status text;$b$, $a$declare v_status text;$a$),
    ('public.customer_distances(text,text)', $b$  return jsonb_build_object('ok', true, 'gpx', true, 'best',$b$, $a$  return jsonb_build_object('ok', true, 'best',$a$),
    ('public.customer_distance_claim(text,text,text,numeric,date,date,text,text,text)', $b$  values ((v_g->>'km')::numeric, (v_g->>'date')::date, v_me, v_kind, v_km,$b$, $a$  values (v_me, v_kind, v_km,$a$),
    ('public.customer_distance_claim(text,text,text,numeric,date,date,text,text,text)', $b$  if v_k = 'gpx' then
    v_g := _gpx_read(v_p);
    if v_g is null then return jsonb_build_object('ok', false, 'error', 'proof'); end if;
  end if;
  insert into ride_distances (file_km, file_date, customer_id, kind, km, date_from, ride_date, source, status, note, proof, proof_kind, proof_name, created_by)
$b$, $a$  insert into ride_distances (customer_id, kind, km, date_from, ride_date, source, status, note, proof, proof_kind, proof_name, created_by)
$a$),
    ('public.customer_distance_claim(text,text,text,numeric,date,date,text,text,text)', $b$then v_k := 'pdf';
  elsif v_p ~ '^data:application/gpx\+xml;base64,' then v_k := 'gpx'; /* a recorded ride (20261228110000) */
$b$, $a$then v_k := 'pdf';
$a$),
    ('public.customer_distance_claim(text,text,text,numeric,date,date,text,text,text)', $b$  v_k text; v_id bigint; v_g jsonb;
$b$, $a$  v_k text; v_id bigint;
$a$),
    ('public.calendar_feed(text)', $b$  v := v || vc;
  if f.openings then v := v || _feed_openings(f.customer_id); end if; -- booking openings (20261228110000)
$b$, $a$  v := v || vc;
$a$),
    ('public.calendar_link(text,text,text,text)', $b$'club', coalesce(v_club, false),
    'opens', coalesce((select f.openings from calendar_feeds f where f.customer_id = p_id), false));
$b$, $a$'club', coalesce(v_club, false));
$a$),
    ('public.hub_plan_set(text,text,text,boolean)', $b$v_day >= (v_month + case when v_today >= (v_month + interval '1 month' - interval '14 days')::date
        then interval '2 months' else interval '1 month' end)::date /* and next month's near the end of one (20261228110000) */ then
$b$, $a$v_day >= (v_month + interval '1 month')::date then
$a$),
    ('public.hub_plan(text,text)', $b$              where extract(isodow from g.d) = 6),
    /* next month's, once this one has 14 days left or fewer (20261228110000) */
    'next', case when v_today >= (v_month + interval '1 month' - interval '14 days')::date then
      (select jsonb_build_object('month', to_char(v_month + interval '1 month', 'YYYY-MM'),
                'days', jsonb_agg(jsonb_build_object('date', to_char(n.x, 'YYYY-MM-DD'), 'past', false,
                          'on', exists (select 1 from hub_plans p where p.customer_id = any(v_accts) and p.plan_date = n.x::date)) order by n.x))
         from generate_series(v_month::timestamp + interval '1 month', v_month::timestamp + interval '2 months' - interval '1 day', interval '1 day') as n(x)
        where extract(isodow from n.x) = 6) end);
$b$, $a$              where extract(isodow from g.d) = 6));
$a$)
  ) v(fn, b, a) loop
    if to_regprocedure(p.fn) is null then continue; end if;
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.b in d) = 0 then raise notice '% does not hold the change', p.fn; continue; end if;
    execute replace(d, p.b, p.a);
  end loop;
end $patch$;
drop function if exists public.sessions_public();
drop function if exists public.my_gated_sessions(text, text);
drop function if exists public.calendar_opens_set(text, text, boolean);
drop function if exists public._feed_openings(text);
drop function if exists public.customer_ride_albums(text, text);
drop function if exists public.staff_session_album(text, text, boolean);
drop function if exists public._gpx_read(text);
drop function if exists public.customer_my_export(text, text, boolean);
delete from supabase_migrations.schema_migrations where version = '20261228110000';
commit;
notify pgrst, 'reload schema';
-- drop table public.session_albums;
-- alter table public.calendar_feeds drop column openings;
-- alter table public.ride_distances drop column file_km, drop column file_date;

-- ============================================================================
-- Rider round, part one (2026-12-25)
-- ----------------------------------------------------------------------------
--  1. perf-egress-13: the session list in two reads. sessions_public(): what a visitor with no account may see (the
--     answer of list_sessions to nobody, from yesterday on), the same for everyone, so the edge may keep it for a few
--     seconds. my_gated_sessions(id, token): the rest for one signed-in rider (the dates behind a tag they hold, the
--     older dates they booked, and every date they have a booking on, as they may see it). Never kept at the edge.
--  2. sql08-4: Plan my Saturdays also takes next month's Saturdays in the last 14 days of a month. hub_plan answers
--     them under a key of their own, "next" {month, days}; an older page does not read it.
--  3. engagement-6: calendar_feeds.openings, off for everyone. calendar_link says where it stands ("opens"),
--     calendar_opens_set turns it, and calendar_feed then also lists the moments booking opens on the rides this rider
--     may book, until they have booked (_feed_openings).
--  4. rental-industry-7: session_albums, one link per session to the pictures of that day, put in by staff who work on
--     bookings. A rider reads it only for a session they rode (customer_ride_albums).
--  5. rental-industry-9: a distance claim may carry a GPX file. The server reads its distance and its day
--     (_gpx_read) into ride_distances.file_km and file_date, for staff to compare. Nothing is approved by it.
--  6. enh-rider-4: customer_my_export: a rider's own copy of their data, five times an hour at most.
--  7. arabic-rtl-3 (staging only, where the marketplace is): the two staff searches read Arabic names whichever way
--     they are spelled (_mkt_norm on both sides). On a database without them: a notice, nothing else.
-- Changed in place, each piece found exactly once: hub_plan, hub_plan_set, calendar_link, calendar_feed,
--   customer_distance_claim, customer_distances, staff_market_listings, staff_market_sellers.
-- No row that exists is changed. Runs twice without harm.
-- Rollback: supabase/rollbacks/20261228110000_web26_rider.sql. Check (read only): supabase/checks/web26-rider.sql.
-- ============================================================================

begin;
set local lock_timeout = '5s';

create temp table _w26_before on commit drop as
  select p.oid, p.proname as fn, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg, coalesce(p.proacl::text, '') as acl
    from pg_proc p where p.pronamespace = 'public'::regnamespace
     and p.proname in ('hub_plan', 'hub_plan_set', 'calendar_link', 'calendar_feed', 'customer_distance_claim', 'customer_distances',
                       'staff_market_listings', 'staff_market_sellers');

-- One piece of a function's text for another: the old one must stand there exactly once; the new one there already = done.
create or replace function pg_temp._swap(p_fn text, p_old text, p_new text) returns void language plpgsql as $f$
declare d text; n int;
begin
  d := pg_get_functiondef(p_fn::regprocedure);
  if position(p_new in d) > 0 then raise notice '%: already changed', p_fn; return; end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then raise exception '%: the piece to change was found % times', p_fn, n; end if;
  execute replace(d, p_old, p_new);
end $f$;

-- ── 1. The session list in two reads ────────────────────────────────────────────────────────────────
create or replace function public.sessions_public()
returns setof sessions language sql security definer set search_path = public as $f$
  select * from list_sessions(null::text, null::text, ((now() at time zone 'Asia/Riyadh')::date - 1))
$f$;

create or replace function public.my_gated_sessions(p_id text, p_token text)
returns setof sessions language plpgsql security definer set search_path = public as $f$
declare v_from date := (now() at time zone 'Asia/Riyadh')::date - 1;
begin
  if p_id is null or p_token is null or not coalesce(_cust_token_ok(p_id, p_token), false) then return; end if;
  return query
    select l.* from list_sessions(p_id, p_token, v_from) l
     where l.required_tag_id is not null
        or l.session_date < to_char(v_from, 'YYYY-MM-DD')
        or exists (select 1 from queue_entries q where q.session_id = l.id and q.customer_id = p_id);
end $f$;

-- ── 2. Next month's Saturdays, in the last 14 days of a month ───────────────────────────────────────
select pg_temp._swap('public.hub_plan(text,text)',
$a$              where extract(isodow from g.d) = 6));
$a$,
$a$              where extract(isodow from g.d) = 6),
    /* next month's, once this one has 14 days left or fewer (20261228110000) */
    'next', case when v_today >= (v_month + interval '1 month' - interval '14 days')::date then
      (select jsonb_build_object('month', to_char(v_month + interval '1 month', 'YYYY-MM'),
                'days', jsonb_agg(jsonb_build_object('date', to_char(n.x, 'YYYY-MM-DD'), 'past', false,
                          'on', exists (select 1 from hub_plans p where p.customer_id = any(v_accts) and p.plan_date = n.x::date)) order by n.x))
         from generate_series(v_month::timestamp + interval '1 month', v_month::timestamp + interval '2 months' - interval '1 day', interval '1 day') as n(x)
        where extract(isodow from n.x) = 6) end);
$a$);

select pg_temp._swap('public.hub_plan_set(text,text,text,boolean)',
$a$v_day >= (v_month + interval '1 month')::date then
$a$,
$a$v_day >= (v_month + case when v_today >= (v_month + interval '1 month' - interval '14 days')::date
        then interval '2 months' else interval '1 month' end)::date /* and next month's near the end of one (20261228110000) */ then
$a$);

-- ── 3. Booking openings in the calendar address ─────────────────────────────────────────────────────
alter table public.calendar_feeds add column if not exists openings boolean not null default false;

-- The openings still to come on the rides this rider may book: the kinds the club part of the address lists, less a ride
-- they have booked. The members' own opening where there is one (_open_at).
create or replace function public._feed_openings(p_cid text)
returns jsonb language sql stable security definer set search_path = public as $f$
  select coalesce(jsonb_agg(t.x order by t.o, t.id), '[]'::jsonb) from (
    select o.at as o, s.id, jsonb_build_object('id', s.id, 'open', true, 'at', to_char(o.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
             'date', s.session_date, 'ek', s.event_kind, 'rk', s.ride_kind,
             'title', nullif(btrim(s.title), ''), 'title_ar', nullif(btrim(s.title_ar), '')) as x
      from sessions s
      join customers cu on cu.id = p_cid and cu.merged_into is null and cu.archived_at is null
      cross join lateral (select coalesce(_member_active(p_cid), false) as v) m
      cross join lateral (select _open_at(s, m.v) as at) o
      cross join lateral (select substring(coalesce(s.bike_slots, '') from '"_feat"\s*:\s*("[^"]*"|[^,}\s]+)') as feat,
                                 case when coalesce(s.event_kind, '') <> 'community' or s.ride_kind = 'snd96' then 'jcc'
                                      else coalesce(nullif(s.ride_kind, ''), 'saturday') end as kind) k
     where s.session_date >= to_char((now() at time zone 'Asia/Riyadh')::date, 'YYYY-MM-DD')
       and s.session_date <= to_char((now() at time zone 'Asia/Riyadh')::date + 60, 'YYYY-MM-DD')
       and o.at > now()
       and (s.status in ('open', 'full') or (s.status = 'closed' and s.opens_at is not null))
       and s.cancelled_at is null and not coalesce(s.draft, false)
       and (s.gender_only is null or s.gender_only = cu.gender)
       and _open_remind_ok(s, p_cid)
       and (k.kind <> 'fri' or m.v)
       and ((k.kind = 'saturday' and m.v)
            or (k.kind in ('saturday', 'petromin', 'swim', 'defe5k', 'rm10k', 'yoga', 'farm', 'ktri', 't100r', 'paint', 'wed', 'ktbus', 'fri', 'tyouth')
                and case when k.feat is null or k.feat = 'null' then k.kind in ('yoga', 'defe5k', 'rm10k', 'farm', 'ktri', 't100r', 'paint', 'ktbus')
                         else k.feat not in ('0', 'false', '""') end))
       and not exists (select 1 from queue_entries q where q.session_id = s.id and q.customer_id = p_cid
                          and q.status in ('waiting', 'waitlist', 'active', 'done'))
     order by o.at, s.id limit 40) t
$f$;

select pg_temp._swap('public.calendar_link(text,text,text,text)',
$a$'club', coalesce(v_club, false));
$a$,
$a$'club', coalesce(v_club, false),
    'opens', coalesce((select f.openings from calendar_feeds f where f.customer_id = p_id), false));
$a$);

create or replace function public.calendar_opens_set(p_id text, p_token text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare v boolean;
begin
  if p_id is null or p_token is null or not coalesce(_cust_token_ok(p_id, p_token), false) then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  if p_on is null then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  update calendar_feeds f set openings = p_on where f.customer_id = p_id returning f.openings into v;
  if not found then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  return jsonb_build_object('ok', true, 'opens', v);
end $f$;

select pg_temp._swap('public.calendar_feed(text)',
$a$  v := v || vc;
$a$,
$a$  v := v || vc;
  if f.openings then v := v || _feed_openings(f.customer_id); end if; -- booking openings (20261228110000)
$a$);

-- ── 4. The pictures of a day ────────────────────────────────────────────────────────────────────────
create table if not exists public.session_albums (
  session_id text primary key references public.sessions(id) on update cascade on delete cascade,
  url        text not null,
  at         timestamptz not null default now(),
  by_name    text,
  constraint session_albums_url check (url ~ '^https://[^[:space:]"<>`]+$' and char_length(url) <= 500)
);
comment on table public.session_albums is 'One link per session to its pictures (an album outside the app). Read only through customer_ride_albums (a rider who rode it) and staff_session_album.';
alter table public.session_albums enable row level security;
revoke all on table public.session_albums from public, anon, authenticated;

create or replace function public.customer_ride_albums(p_id text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
begin
  if p_id is null or p_token is null or not coalesce(_cust_token_ok(p_id, p_token), false) then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_object_agg(a.session_id, a.url) from session_albums a
     where exists (select 1 from queue_entries q where q.session_id = a.session_id and q.customer_id = p_id
                      and q.status in ('active', 'done'))), '{}'::jsonb));
end $f$;

-- p_set false: read it. true: put p_url there ('' or null takes it away).
create or replace function public.staff_session_album(p_session text, p_url text default null, p_set boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare v text := nullif(btrim(coalesce(p_url, '')), '');
begin
  if not coalesce(_staff_mod('sessions', true), false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not exists (select 1 from sessions s where s.id = p_session) then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if p_set is true then
    if v is null then
      delete from session_albums where session_id = p_session;
    elsif v !~ '^https://[^[:space:]"<>`]+$' or char_length(v) > 500 then
      return jsonb_build_object('ok', false, 'error', 'url');
    else
      insert into session_albums (session_id, url, by_name)
      values (p_session, v, (select left(nullif(btrim(coalesce(st.display_name, '')), ''), 80) from staff st where st.user_id = auth.uid()))
      on conflict (session_id) do update set url = excluded.url, at = now(), by_name = excluded.by_name;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'url', (select a.url from session_albums a where a.session_id = p_session));
end $f$;

-- ── 5. A GPX file as the proof of a distance ────────────────────────────────────────────────────────
alter table public.ride_distances add column if not exists file_km numeric(7,1);
alter table public.ride_distances add column if not exists file_date date;
do $c$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.ride_distances'::regclass and conname = 'ride_distances_pkind_chk'
                   and pg_get_constraintdef(oid) like '%gpx%') then
    alter table public.ride_distances drop constraint if exists ride_distances_pkind_chk;
    alter table public.ride_distances add constraint ride_distances_pkind_chk check (proof_kind is null or proof_kind in ('image', 'pdf', 'gpx'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.ride_distances'::regclass and conname = 'ride_distances_proof_chk'
                   and pg_get_constraintdef(oid) like '%gpx%') then
    alter table public.ride_distances drop constraint if exists ride_distances_proof_chk;
    alter table public.ride_distances add constraint ride_distances_proof_chk check (proof is null
      or (proof ~ '^data:(image/(jpeg|png|webp)|application/pdf|application/gpx\+xml);base64,' and length(proof) <= 3000000));
  end if;
end $c$;

-- The length and the day of a recorded ride: its track points in order, each segment on its own (no line is drawn over a
-- pause between two), and the first point's time, as a Riyadh day. null when the text holds no line. No XML is parsed:
-- the points are read as text, so nothing in the file is ever resolved or run.
create or replace function public._gpx_read(p_data text)
returns jsonb language plpgsql stable set search_path = public as $f$
declare x text; v_km double precision; v_n int; v_at text; v_day date;
begin
  begin
    x := convert_from(decode(split_part(p_data, ',', 2), 'base64'), 'UTF8');
  exception when others then return null;
  end;
  if x !~ '<gpx[\s>]' then return null; end if;
  with seg as (
    select g.i, g.t from regexp_split_to_table(x, '</trkseg>') with ordinality g(t, i)
  ), pt as (
    select seg.i, p.n, substring(p.m[1] from '\mlat\s*=\s*["'']\s*(-?\d{1,2}(?:\.\d+)?)') as la,
           substring(p.m[1] from '\mlon\s*=\s*["'']\s*(-?\d{1,3}(?:\.\d+)?)') as lo
      from seg cross join lateral regexp_matches(seg.t, '<trkpt\s([^>]*)>', 'g') with ordinality p(m, n)
  ), st as (
    select radians(la::float8) as a, radians(lo::float8) as o,
           lag(radians(la::float8)) over w as pa, lag(radians(lo::float8)) over w as po
      from pt where la is not null and lo is not null window w as (partition by i order by n)
  )
  select count(*), sum(case when pa is null then 0 else
           12742.0176 * asin(least(1, sqrt(power(sin((a - pa) / 2), 2) + cos(pa) * cos(a) * power(sin((o - po) / 2), 2)))) end)
    into v_n, v_km from st;
  if coalesce(v_n, 0) < 2 then return null; end if;
  v_at := substring(x from '<trkpt[\s\S]*?<time>\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))\s*</time>');
  begin v_day := (v_at::timestamptz at time zone 'Asia/Riyadh')::date; exception when others then v_day := null; end;
  return jsonb_build_object('km', round(least(v_km, 99999)::numeric, 1), 'date', v_day);
end $f$;

select pg_temp._swap('public.customer_distance_claim(text,text,text,numeric,date,date,text,text,text)',
$a$  v_k text; v_id bigint;
$a$,
$a$  v_k text; v_id bigint; v_g jsonb;
$a$);
select pg_temp._swap('public.customer_distance_claim(text,text,text,numeric,date,date,text,text,text)',
$a$then v_k := 'pdf';
$a$,
$a$then v_k := 'pdf';
  elsif v_p ~ '^data:application/gpx\+xml;base64,' then v_k := 'gpx'; /* a recorded ride (20261228110000) */
$a$);
select pg_temp._swap('public.customer_distance_claim(text,text,text,numeric,date,date,text,text,text)',
$a$  insert into ride_distances (customer_id, kind, km, date_from, ride_date, source, status, note, proof, proof_kind, proof_name, created_by)
$a$,
$a$  if v_k = 'gpx' then
    v_g := _gpx_read(v_p);
    if v_g is null then return jsonb_build_object('ok', false, 'error', 'proof'); end if;
  end if;
  insert into ride_distances (file_km, file_date, customer_id, kind, km, date_from, ride_date, source, status, note, proof, proof_kind, proof_name, created_by)
$a$);
select pg_temp._swap('public.customer_distance_claim(text,text,text,numeric,date,date,text,text,text)',
$a$  values (v_me, v_kind, v_km,$a$,
$a$  values ((v_g->>'km')::numeric, (v_g->>'date')::date, v_me, v_kind, v_km,$a$);
select pg_temp._swap('public.customer_distances(text,text)',
$a$  return jsonb_build_object('ok', true, 'best',$a$,
$a$  return jsonb_build_object('ok', true, 'gpx', true, 'best',$a$);

-- ── 6. A rider's own copy of their data ─────────────────────────────────────────────────────────────
-- Named columns only: what the rider told us or did. No staff note, no staff member, no other account, no secret.
create or replace function public.customer_my_export(p_id text, p_token text, p_peek boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare v_out jsonb := '{}'::jsonb; v_rows jsonb; v_accts text[]; v_n int; l record;
begin
  if p_id is null or p_token is null or not coalesce(_cust_token_ok(p_id, p_token), false) then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  if p_peek is true then return jsonb_build_object('ok', true); end if; -- the page asks whether the row can show
  insert into login_throttle as t (identifier, fails, locked_until, updated_at) values ('myexport:' || p_id, 1, null, now())
    on conflict (identifier) do update
      set fails = case when t.updated_at < now() - interval '1 hour' then 1 else coalesce(t.fails, 0) + 1 end,
          updated_at = case when t.updated_at < now() - interval '1 hour' then now() else t.updated_at end
    returning t.fails into v_n;
  if v_n > 5 then return jsonb_build_object('ok', false, 'error', 'busy'); end if;
  v_accts := _accts_of(p_id);
  for l in select * from (values
    ('account', 'customers', 'id', array['name', 'name_ar', 'email', 'phone', 'created_at', 'birth_date', 'gender', 'nationality', 'country', 'city',
       'height', 'type_preference', 'photo', 'socials', 'profession', 'workplace', 'heard_from', 'whatsapp_same', 'whatsapp', 'ride_news', 'ride_news_at',
       'privacy_version', 'privacy_at', 'emergency_name', 'emergency_phone', 'emergency_relation', 'emergency2_name', 'emergency2_phone',
       'emergency2_relation', 'blood_type', 'sport_competes', 'sport_federations', 'sport_other', 'board_public', 'shirt_size', 'cake_choice']),
    ('help', 'customer_help', 'customer_id', array['kinds', 'yes_at']),
    ('saved_riders', 'customer_riders', 'customer_id', array['name', 'height_cm', 'bike_type', 'created_at', 'removed_at']),
    ('bookings', 'queue_entries', 'customer_id', array['id', 'session_id', 'session_date', 'name', 'height', 'type_preference', 'status', 'registered_at',
       'price', 'paid', 'pay_method', 'addons', 'ride_group', 'waiver_at', 'waiver_version', 'data_share_at', 'checked_in_at', 'checked_out_at',
       'cancelled_at', 'rider_note', 'rating_bike', 'rating_exp', 'rating_tags', 'rating_detail', 'rated_at', 'feedback']),
    ('wallet', 'wallet_ledger', 'customer_id', array['created_at', 'kind', 'amount', 'balance_after', 'method', 'booking_id']),
    ('distances', 'ride_distances', 'customer_id', array['kind', 'km', 'date_from', 'ride_date', 'status', 'note', 'created_at']),
    ('member_applications', 'community_applications', 'customer_id', array['created_at', 'status', 'name', 'email', 'phone', 'height', 'birth_date', 'gender',
       'nationality', 'bike_type', 'own_bike', 'instagram', 'linkedin', 'profession', 'workplace', 'heard_from', 'whatsapp_same', 'whatsapp', 'ride_news',
       'lang', 'privacy_version']),
    ('learn_applications', 'learn_applications', 'customer_id', array['created_at', 'status', 'for_whom', 'name', 'email', 'phone', 'birth_date', 'gender',
       'nationality', 'height', 'profession', 'workplace', 'level', 'notes', 'lang', 'privacy_version', 'lesson_at', 'lesson_place'])
  ) v(k, tb, col, cols) loop
    execute format('select coalesce(jsonb_agg((select jsonb_object_agg(e.key, e.value) from jsonb_each(to_jsonb(x)) e where e.key = any($2) and e.value <> ''null''::jsonb)), ''[]''::jsonb)
                      from (select * from public.%I where %I = any($1) limit 5000) x', l.tb, l.col)
      into v_rows using case when l.k = 'account' then array[p_id] else v_accts end, l.cols;
    v_out := v_out || jsonb_build_object(l.k, case when l.k = 'account' then v_rows->0 else v_rows end);
  end loop;
  return jsonb_build_object('ok', true, 'data', v_out || jsonb_build_object('exported_at', now()));
end $f$;

-- ── 7. Arabic spelling in the marketplace's staff searches (staging) ────────────────────────────────
do $m$
declare f text; c text;
begin
  if to_regprocedure('public.staff_market_listings(jsonb)') is null or to_regprocedure('public._mkt_norm(text)') is null then
    raise notice 'no marketplace on this database: its searches are left out';
    return;
  end if;
  foreach f in array array['public.staff_market_listings(jsonb)', 'public.staff_market_sellers(jsonb)'] loop
    perform pg_temp._swap(f, $a$declare v_status text;$a$, $a$declare v_nq text; v_status text;$a$);
    perform pg_temp._swap(f, $a$  v_qd := regexp_replace($a$,
      $a$  v_nq := nullif(_mkt_norm(v_q), ''); /* Arabic whichever way it is spelled (20261228110000) */
  v_qd := regexp_replace($a$);
    perform pg_temp._swap(f, $a$c.name ilike v_like$a$, $a$(c.name ilike v_like or position(v_nq in _mkt_norm(c.name)) > 0)$a$);
  end loop;
  f := 'public.staff_market_listings(jsonb)';
  perform pg_temp._swap(f, $a$l.title ilike v_like$a$, $a$(l.title ilike v_like or position(v_nq in _mkt_norm(l.title)) > 0)$a$);
  perform pg_temp._swap(f, $a$h.name_en ilike v_like$a$, $a$(h.name_en ilike v_like or position(v_nq in _mkt_norm(h.name_ar)) > 0)$a$);
end $m$;

-- ── Rights ──────────────────────────────────────────────────────────────────────────────────────────
revoke all on function public._feed_openings(text) from public, anon, authenticated;
revoke all on function public._gpx_read(text) from public, anon, authenticated;
revoke all on function public.sessions_public() from public, anon, authenticated;
revoke all on function public.my_gated_sessions(text, text) from public, anon, authenticated;
revoke all on function public.calendar_opens_set(text, text, boolean) from public, anon, authenticated;
revoke all on function public.customer_ride_albums(text, text) from public, anon, authenticated;
revoke all on function public.customer_my_export(text, text, boolean) from public, anon, authenticated;
revoke all on function public.staff_session_album(text, text, boolean) from public, anon, authenticated;
grant execute on function public.sessions_public() to anon, authenticated;
grant execute on function public.my_gated_sessions(text, text) to anon, authenticated;
grant execute on function public.calendar_opens_set(text, text, boolean) to anon, authenticated;
grant execute on function public.customer_ride_albums(text, text) to anon, authenticated;
grant execute on function public.customer_my_export(text, text, boolean) to anon, authenticated;
grant execute on function public.staff_session_album(text, text, boolean) to authenticated;

do $chk$
declare b record; f text; n int := 0;
begin
  for b in select * from _w26_before loop
    n := n + 1;
    if not exists (select 1 from pg_proc p where p.oid = b.oid and p.proowner = b.proowner and p.prosecdef = b.prosecdef
                     and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg and coalesce(p.proacl::text, '') = b.acl) then
      raise exception '% changed its owner, its rights or its attributes', b.fn;
    end if;
  end loop;
  if n not in (6, 8) then raise exception 'the functions to change: % found', n; end if;
  foreach f in array array['sessions_public()', 'my_gated_sessions(text,text)', '_feed_openings(text)', 'calendar_opens_set(text,text,boolean)',
                           'customer_ride_albums(text,text)', 'staff_session_album(text,text,boolean)', 'customer_my_export(text,text,boolean)'] loop
    if not exists (select 1 from pg_proc p where p.oid = ('public.' || f)::regprocedure and p.prosecdef and 'search_path=public' = any(coalesce(p.proconfig, '{}'))) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') is distinct from (f !~ '^(_|staff_)')
       or has_function_privilege('authenticated', 'public.' || f, 'execute') is distinct from (f !~ '^_') then
      raise exception '%: its rights are not as written here', f;
    end if;
  end loop;
  if has_table_privilege('anon', 'public.session_albums', 'select,insert,update,delete') or has_table_privilege('authenticated', 'public.session_albums', 'select,insert,update,delete')
     or not (select relrowsecurity from pg_class where oid = 'public.session_albums'::regclass) then raise exception 'session_albums is open'; end if;
  if exists (select 1 from sessions_public() s where s.required_tag_id is not null) then raise exception 'sessions_public shows a date behind a tag'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261228110000', 'web26_rider')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

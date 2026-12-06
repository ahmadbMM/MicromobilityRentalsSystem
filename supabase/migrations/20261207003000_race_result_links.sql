-- ============================================================================
-- Race results linked to accounts (the user, 2026-12-06: "add a way to link each account with he's/she's ranking and
-- record from the list add me the ability as staff to do that and then people can see their rankings and previous
-- participations from their account page, give me high customizability and ability to modify and link results, and for
-- team results allow me to link the whole team to the person but only his leg/part of the race by his name").
--
-- The user's picks the same day:
--   * staff link, edit and unlink any result; a rider may tap "This is me" and it shows only after staff approve it;
--   * the app proposes links (same name, booked that race, the age group fits) and staff confirm them: nothing links itself;
--   * on linking the rider gets a one-time pop-up, the race's finisher badge, and personal bests on their results page;
--   * staff edit any row and contest of a post's whole race, and load a race from the organiser's page.
--
--  1. race_results.badge_id      the badge a linked result gives (null: none).
--     race_result_links          one row per (post, the row's id inside detail, account): legs (a team row: the legs
--                                that are this person's), status linked / claimed (the rider asked, staff decide) /
--                                declined, source staff / suggest / claim, seen_at (the pop-up was shown).
--     An individual's row holds one linked account; a team's row any number, each with its legs.
--  2. _rr_detail cleans a whole race as staff save it: every row gets a stable id (kept when it has one), fields are
--     clipped; links key on that id, so a row may be renamed or retimed and stay linked.
--  3. Riders: my_results (their linked and claimed results, each with the contest and how many finished), result_claim,
--     result_claim_cancel, result_link_seen; result_get adds `mine`; results_popup adds `linked` (the newest linked
--     result the account has not been shown).
--  4. Staff (People, _staff_mod('community'), edit to write): staff_result_links, staff_result_link_save,
--     staff_result_links_bulk, staff_result_link_delete, staff_result_detail_save; staff_results counts links and
--     claims; staff_result_get hands the detail and the badge; staff_result_save takes `badge`.
--  5. An account merged into another takes its links along (customers.merged_into).
--
-- Rollback:
--   drop trigger if exists customers_rr_links_merge on public.customers;
--   drop function if exists public._rr_links_follow_merge(), public.staff_result_detail_save(bigint, jsonb, text),
--     public.staff_result_link_delete(bigint), public.staff_result_links_bulk(bigint, jsonb, text),
--     public.staff_result_link_save(jsonb), public.staff_result_links(bigint), public.result_link_seen(text, text, bigint),
--     public.result_claim_cancel(text, text, bigint), public.result_claim(text, text, bigint, text, text[]),
--     public.my_results(text, text), public._rr_link_put(bigint, text, text, text[], text, text, text, text, boolean),
--     public._rr_link_card(public.race_result_links, public.race_results), public._rr_contest(jsonb, text),
--     public._rr_row(jsonb, text), public._rr_detail(jsonb), public._rr_int(jsonb);
--   restore result_get from 20261206210000 and results_popup, staff_results, staff_result_get, staff_result_save from
--     20261201130000; drop table if exists public.race_result_links; alter table public.race_results drop column if exists badge_id;
--   delete from supabase_migrations.schema_migrations where version = '20261207003000';
-- First written as 20261206230000, the number the Friday Ride's migration took the same hour; never applied under it.
-- Idempotent. Needs 20261201130000_race_results and 20261206210000_race_results_detail.
-- ============================================================================

begin;

-- 1. tables ------------------------------------------------------------------------------------------------------
alter table public.race_results add column if not exists badge_id text references public.badges(id) on delete set null;

create table if not exists public.race_result_links (
  id          bigint generated always as identity primary key,
  result_id   bigint not null references public.race_results(id) on delete cascade,
  row_id      text not null check (row_id ~ '^[A-Za-z0-9_-]{1,40}$'),
  customer_id text not null references public.customers(id) on delete cascade,
  legs        text[] not null default '{}' check (cardinality(legs) <= 8),
  status      text not null default 'linked' check (status in ('linked', 'claimed', 'declined')),
  source      text not null default 'staff' check (source in ('staff', 'suggest', 'claim')),
  note        text check (note is null or char_length(note) <= 300),
  seen_at     timestamptz,
  created_by  text,
  created_at  timestamptz not null default now(),
  decided_by  text,
  decided_at  timestamptz,
  unique (result_id, row_id, customer_id)
);
create index if not exists race_result_links_cust on public.race_result_links (customer_id);
alter table public.race_result_links enable row level security;
revoke all on public.race_result_links from public, anon, authenticated;

-- 2. helpers -----------------------------------------------------------------------------------------------------
-- A place from JSON: a whole number from 1, else null.
create or replace function public._rr_int(v jsonb)
 returns integer
 language sql
 immutable
 set search_path to 'public'
as $function$
  select case when jsonb_typeof(v) = 'number' and (v #>> '{}')::numeric between 1 and 99999 then floor((v #>> '{}')::numeric)::integer end;
$function$;

-- A whole race as stored: contests {k, name, name_ar, team, link, cert, d, d_ar, book, legs} (20 at most) and rows
-- {id, x, k, b, n, ag, g, r, gr, ar, t, legs} (3,000 at most), every text clipped. A row keeps its id; one without an id,
-- or with another row's, gets a new one. Rows of no contest or with no name are dropped. null when it is not a race.
create or replace function public._rr_detail(p jsonb)
 returns jsonb
 language plpgsql
 set search_path to 'public'
as $function$
declare v_c jsonb; v_r jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' or jsonb_typeof(p->'contests') is distinct from 'array'
     or jsonb_typeof(p->'rows') is distinct from 'array' then return null; end if;
  select coalesce(jsonb_agg(c order by o), '[]'::jsonb) into v_c from (
    select distinct on (k) o, jsonb_strip_nulls(jsonb_build_object(
        'k', k, 'name', coalesce(nullif(left(btrim(coalesce(x->>'name', '')), 80), ''), k),
        'name_ar', nullif(left(btrim(coalesce(x->>'name_ar', '')), 80), ''),
        'team', coalesce(x->'team' = 'true'::jsonb, false),
        'link', case when x->>'link' ~ '^https://[^\s]+$' and char_length(x->>'link') <= 500 then x->>'link' end,
        'cert', case when x->>'cert' ~ '^https://[^\s]+$' and char_length(x->>'cert') <= 500 then x->>'cert' end,
        'd', nullif(left(btrim(coalesce(x->>'d', '')), 60), ''), 'd_ar', nullif(left(btrim(coalesce(x->>'d_ar', '')), 60), ''),
        'book', nullif(left(btrim(coalesce(x->>'book', '')), 40), ''),
        'legs', case when jsonb_typeof(x->'legs') = 'array' then
                  (select jsonb_agg(lower(left(btrim(l), 20)) order by lo)
                     from (select l, lo from jsonb_array_elements_text(x->'legs') with ordinality t(l, lo) where btrim(l) <> '' order by lo limit 8) q) end)) c
      from (select o, x, left(btrim(coalesce(x->>'k', '')), 20) k
              from jsonb_array_elements(p->'contests') with ordinality t(x, o) where jsonb_typeof(x) = 'object' and o <= 20) s
     where k ~ '^[A-Za-z0-9_-]+$'
     order by k, o) z;
  if jsonb_array_length(v_c) = 0 then return null; end if;
  with src as (
    select o, x, left(btrim(coalesce(x->>'k', '')), 20) k, btrim(coalesce(x->>'id', '')) rid
      from jsonb_array_elements(p->'rows') with ordinality t(x, o) where jsonb_typeof(x) = 'object' and o <= 3000
  ), ok as (
    select s.*, case when s.rid ~ '^[A-Za-z0-9_-]{1,40}$' and row_number() over (partition by s.rid order by s.o) = 1 then s.rid
                     else 'r' || substr(md5(s.o::text || clock_timestamp()::text || random()::text), 1, 12) end id2
      from src s
     where btrim(coalesce(s.x->>'n', '')) <> '' and exists (select 1 from jsonb_array_elements(v_c) c where c->>'k' = s.k)
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', id2, 'x', nullif(left(btrim(coalesce(x->>'x', '')), 40), ''), 'k', k,
      'b', left(btrim(coalesce(x->>'b', '')), 12), 'n', left(btrim(x->>'n'), 120), 'ag', left(btrim(coalesce(x->>'ag', '')), 30),
      'g', case upper(left(btrim(coalesce(x->>'g', '')), 1)) when 'F' then 'F' when 'M' then 'M' else '' end,
      'r', _rr_int(x->'r'), 'gr', _rr_int(x->'gr'), 'ar', _rr_int(x->'ar'), 't', left(btrim(coalesce(x->>'t', '')), 20),
      'legs', coalesce((select jsonb_object_agg(lk, jsonb_build_array(left(btrim(coalesce(lv->>0, '')), 20),
                                 left(btrim(coalesce(lv->>1, '')), 30), _rr_int(lv->2), _rr_int(lv->3)))
                          from (select lower(left(btrim(key), 20)) lk, value lv
                                  from jsonb_each(case when jsonb_typeof(x->'legs') = 'object' then x->'legs' else '{}'::jsonb end)
                                 where jsonb_typeof(value) = 'array' and btrim(key) <> '' limit 8) q), '{}'::jsonb))) order by o), '[]'::jsonb)
    into v_r from ok;
  return jsonb_build_object('v', 1, 'source', left(coalesce(p->>'source', ''), 40), 'contests', v_c, 'rows', v_r);
end $function$;

-- One row of a whole race by its id, and one contest by its key (null when there is none).
create or replace function public._rr_row(d jsonb, p_row text)
 returns jsonb
 language sql
 immutable
 set search_path to 'public'
as $function$
  select x from jsonb_array_elements(case when jsonb_typeof(d->'rows') = 'array' then d->'rows' else '[]'::jsonb end) x
   where x->>'id' = p_row limit 1;
$function$;

create or replace function public._rr_contest(d jsonb, p_k text)
 returns jsonb
 language sql
 immutable
 set search_path to 'public'
as $function$
  select x from jsonb_array_elements(case when jsonb_typeof(d->'contests') = 'array' then d->'contests' else '[]'::jsonb end) x
   where x->>'k' = p_k limit 1;
$function$;

-- A link as its rider sees it: the post, the contest, the row, their legs and how many finished (the contest, their
-- gender, their age group).
create or replace function public._rr_link_card(l public.race_result_links, r public.race_results)
 returns jsonb
 language sql
 stable
 set search_path to 'public'
as $function$
  with x as (select _rr_row(r.detail, l.row_id) w),
       n as (select count(*) n,
                    count(*) filter (where e->>'g' <> '' and e->>'g' = (select w->>'g' from x)) ng,
                    count(*) filter (where e->>'ag' <> '' and e->>'ag' = (select w->>'ag' from x)) nag,
                    min(e->>'t') filter (where (e->>'r') = '1') first_t
               from jsonb_array_elements(r.detail->'rows') e where e->>'k' = (select w->>'k' from x))
  select jsonb_build_object('link', l.id, 'status', l.status, 'legs', to_jsonb(l.legs), 'at', coalesce(l.decided_at, l.created_at),
           'result', jsonb_build_object('id', r.id, 'event', r.event, 'event_ar', r.event_ar, 'title', r.title,
                                        'title_ar', r.title_ar, 'date', r.event_date),
           'contest', _rr_contest(r.detail, (select w->>'k' from x)), 'row', (select w from x),
           'n', (select n from n), 'ng', (select ng from n), 'nag', (select nag from n), 'first_t', (select first_t from n));
$function$;

-- Put a link (staff): add it or change its legs, status and note. An individual's row holds one linked account (TAKEN,
-- unless p_replace takes the other off); a team's row needs the person's legs (LEGS). Linking gives the post's badge.
-- Refusals (P0001): GONE, ROW, CUSTOMER, TAKEN, LEGS.
create or replace function public._rr_link_put(p_rid bigint, p_row text, p_cust text, p_legs text[], p_status text,
                                               p_note text, p_by text, p_source text, p_replace boolean)
 returns bigint
 language plpgsql
 set search_path to 'public'
as $function$
declare
  r race_results%rowtype; v_row jsonb; v_team boolean; v_legs text[] := '{}'; v_id bigint; v_was text;
  v_status text := case when p_status in ('linked', 'declined', 'claimed') then p_status else 'linked' end;
begin
  select * into r from race_results where id = p_rid;
  if not found or r.detail is null then raise exception 'GONE'; end if;
  v_row := _rr_row(r.detail, p_row);
  if v_row is null then raise exception 'ROW'; end if;
  if not exists (select 1 from customers c where c.id = p_cust and c.merged_into is null) then raise exception 'CUSTOMER'; end if;
  v_team := coalesce(_rr_contest(r.detail, v_row->>'k')->'team' = 'true'::jsonb, false);
  if v_team then
    select coalesce(array_agg(distinct lower(btrim(x))), '{}') into v_legs
      from unnest(coalesce(p_legs, '{}')) x where (v_row->'legs') ? lower(btrim(x));
    if v_status = 'linked' and cardinality(v_legs) = 0 then raise exception 'LEGS'; end if;
  elsif v_status = 'linked' and exists (select 1 from race_result_links o where o.result_id = p_rid and o.row_id = p_row
                                           and o.status = 'linked' and o.customer_id <> p_cust) then
    if not coalesce(p_replace, false) then raise exception 'TAKEN'; end if;
    delete from race_result_links o where o.result_id = p_rid and o.row_id = p_row and o.status = 'linked' and o.customer_id <> p_cust;
  end if;
  select l.status into v_was from race_result_links l where l.result_id = p_rid and l.row_id = p_row and l.customer_id = p_cust;
  insert into race_result_links as l (result_id, row_id, customer_id, legs, status, source, note, created_by, decided_by, decided_at)
  values (p_rid, p_row, p_cust, v_legs, v_status, case when p_source in ('staff', 'suggest') then p_source else 'staff' end,
          nullif(left(btrim(coalesce(p_note, '')), 300), ''), left(p_by, 80), left(p_by, 80), now())
  on conflict (result_id, row_id, customer_id) do update
     set legs = excluded.legs, status = excluded.status, note = excluded.note, decided_by = excluded.decided_by, decided_at = now(),
         seen_at = case when l.status = 'linked' and excluded.status = 'linked' then l.seen_at else null end
  returning l.id into v_id;
  if v_status = 'linked' and coalesce(v_was, '') <> 'linked' and r.badge_id is not null then
    insert into customer_badges (customer_id, badge_id, note, awarded_by)
    values (p_cust, r.badge_id, left('Race result: ' || r.event, 140), left(coalesce(nullif(btrim(coalesce(p_by, '')), ''), 'Results'), 60))
    on conflict do nothing;
  end if;
  return v_id;
end $function$;

-- 3. for riders --------------------------------------------------------------------------------------------------
-- The account's results: linked, and claimed (waiting for staff), newest race first. {ok, items}.
create or replace function public.my_results(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v jsonb;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  select coalesce(jsonb_agg(_rr_link_card(l, r) order by r.event_date desc nulls last, l.id desc), '[]'::jsonb) into v
    from race_result_links l join race_results r on r.id = l.result_id
   where l.customer_id = p_id and l.status in ('linked', 'claimed') and r.status = 'published' and r.detail is not null
     and _rr_row(r.detail, l.row_id) is not null;
  return jsonb_build_object('ok', true, 'items', v);
end $function$;

-- "This is me": the rider asks for a row (a team's row with their legs). It waits for staff. {ok, status, link}, or
-- {ok: false, error}: signin, gone, members, legs (a team row needs one), taken (an individual's row is someone's),
-- declined (staff said no), limit (six waiting at most).
create or replace function public.result_claim(p_id text, p_token text, p_rid bigint, p_row text, p_legs text[] default '{}')
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r race_results%rowtype; v_row jsonb; v_team boolean; v_legs text[] := '{}'; l race_result_links%rowtype;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  select * into r from race_results where id = p_rid and status = 'published';
  if not found or r.detail is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if r.members_only and not _member_active(p_id) then return jsonb_build_object('ok', false, 'error', 'members'); end if;
  v_row := _rr_row(r.detail, p_row);
  if v_row is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  v_team := coalesce(_rr_contest(r.detail, v_row->>'k')->'team' = 'true'::jsonb, false);
  if v_team then
    select coalesce(array_agg(distinct lower(btrim(x))), '{}') into v_legs
      from unnest(coalesce(p_legs, '{}')) x where (v_row->'legs') ? lower(btrim(x));
    if cardinality(v_legs) = 0 then return jsonb_build_object('ok', false, 'error', 'legs'); end if;
  elsif exists (select 1 from race_result_links o where o.result_id = p_rid and o.row_id = p_row and o.status = 'linked' and o.customer_id <> p_id) then
    return jsonb_build_object('ok', false, 'error', 'taken');
  end if;
  select * into l from race_result_links x where x.result_id = p_rid and x.row_id = p_row and x.customer_id = p_id;
  if found then
    if l.status = 'declined' then return jsonb_build_object('ok', false, 'error', 'declined'); end if;
    if l.status = 'claimed' and v_team then update race_result_links set legs = v_legs where id = l.id; end if;
    return jsonb_build_object('ok', true, 'status', l.status, 'link', l.id);
  end if;
  if (select count(*) from race_result_links x where x.customer_id = p_id and x.status = 'claimed') >= 6 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  insert into race_result_links (result_id, row_id, customer_id, legs, status, source, created_by)
  values (p_rid, p_row, p_id, v_legs, 'claimed', 'claim', 'rider') returning * into l;
  return jsonb_build_object('ok', true, 'status', 'claimed', 'link', l.id);
end $function$;

-- The rider takes back an ask staff have not decided.
create or replace function public.result_claim_cancel(p_id text, p_token text, p_link bigint)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  delete from race_result_links l where l.id = p_link and l.customer_id = p_id and l.status = 'claimed';
  return jsonb_build_object('ok', true);
end $function$;

-- The linked result's pop-up was shown: never again.
create or replace function public.result_link_seen(p_id text, p_token text, p_link bigint)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  update race_result_links l set seen_at = now() where l.id = p_link and l.customer_id = p_id and l.seen_at is null;
  return jsonb_build_object('ok', true);
end $function$;

-- One post whole (20261206210000), with the viewer's own links on it (`mine`).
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
    'body', r.body, 'body_ar', r.body_ar, 'standings', r.standings, 'photo_url', r.photo, 'detail', r.detail,
    'mine', case when v->>'id' is null then '[]'::jsonb else coalesce((
        select jsonb_agg(jsonb_build_object('link', l.id, 'row', l.row_id, 'legs', to_jsonb(l.legs), 'status', l.status) order by l.id)
          from race_result_links l where l.result_id = r.id and l.customer_id = v->>'id' and l.status in ('linked', 'claimed')), '[]'::jsonb) end));
end $function$;

-- The start-up read (20261201130000), with `linked`: the newest linked result the account has not been shown.
create or replace function public.results_popup(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v jsonb := _rr_viewer(p_id, p_token); r race_results%rowtype; v_item jsonb; v_sess jsonb; v_last jsonb; v_link jsonb;
begin
  if v->>'id' is null then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  select * into r from race_results x
   where x.status = 'published' and x.popup and x.published_at > now() - interval '14 days'
     and (not x.members_only or (v->>'member')::boolean)
     and not exists (select 1 from race_result_seen s where s.customer_id = p_id and s.result_id = x.id)
   order by x.published_at desc, x.id desc limit 1;
  if found then
    v_item := _rr_card(r) || jsonb_build_object('body', r.body, 'body_ar', r.body_ar, 'standings', r.standings, 'photo_url', r.photo);
  end if;
  select coalesce(jsonb_object_agg(s, x.id), '{}'::jsonb) into v_sess
    from (select distinct on (s) s, x.id from race_results x, unnest(x.session_ids) s
           where x.status = 'published' and (not x.members_only or (v->>'member')::boolean)
           order by s, x.published_at desc, x.id desc) x;
  select _rr_card(x) into v_last from race_results x
   where x.status = 'published' and (not x.members_only or (v->>'member')::boolean)
   order by x.published_at desc, x.id desc limit 1;
  select _rr_link_card(l, x) into v_link
    from race_result_links l join race_results x on x.id = l.result_id
   where l.customer_id = p_id and l.status = 'linked' and l.seen_at is null and x.status = 'published' and x.detail is not null
     and _rr_row(x.detail, l.row_id) is not null
   order by l.decided_at desc nulls last, l.id desc limit 1;
  return jsonb_build_object('ok', true, 'item', v_item, 'sessions', v_sess, 'latest', v_last, 'linked', v_link);
end $function$;

-- 4. for staff ---------------------------------------------------------------------------------------------------
-- Every post (20261201130000), with how many results are linked and how many riders wait for an answer.
create or replace function public.staff_results()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('community') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(_rr_card(r) || jsonb_build_object('status', r.status, 'popup', r.popup,
             'created_at', r.created_at, 'updated_at', r.updated_at, 'updated_by', r.updated_by,
             'seen', (select count(*) from race_result_seen s where s.result_id = r.id),
             'finishers', case when r.detail is null then 0 else jsonb_array_length(r.detail->'rows') end,
             'links', (select count(*) from race_result_links l where l.result_id = r.id and l.status = 'linked'),
             'claims', (select count(*) from race_result_links l where l.result_id = r.id and l.status = 'claimed'))
           order by coalesce(r.published_at, r.created_at) desc, r.id desc) from race_results r), '[]'::jsonb);
end $function$;

-- One post whole, for the editor: now with its whole race and its badge.
create or replace function public.staff_result_get(p_rid bigint)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare r race_results%rowtype;
begin
  if not _staff_mod('community') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into r from race_results where id = p_rid;
  if not found then return null; end if;
  return _rr_card(r) || jsonb_build_object('status', r.status, 'popup', r.popup, 'body', r.body, 'body_ar', r.body_ar,
           'standings', r.standings, 'photo_url', r.photo, 'detail', r.detail, 'badge', r.badge_id);
end $function$;

-- Add or change a post (20261201130000). `badge`: the badge a linked result gives ('' none; absent keeps it). BADGE when
-- it is not a badge.
create or replace function public.staff_result_save(p jsonb)
 returns bigint
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_id bigint := nullif(p->>'id', '')::bigint;
  v_event text := btrim(coalesce(p->>'event', '')); v_title text := btrim(coalesce(p->>'title', ''));
  v_link text := nullif(btrim(coalesce(p->>'link', '')), ''); v_photo text := p->>'photo';
  v_date date; v_status text := case when p->>'status' = 'published' then 'published' else 'draft' end;
  v_sess text[]; v_badge text := nullif(btrim(coalesce(p->>'badge', '')), '');
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if v_event = '' or char_length(v_event) > 120 then raise exception 'EVENT'; end if;
  if v_title = '' or char_length(v_title) > 160 then raise exception 'TITLE'; end if;
  if v_link is not null and (char_length(v_link) > 500 or v_link !~ '^https://[^\s]+$') then raise exception 'LINK'; end if;
  if v_photo is not null and v_photo <> '' and (octet_length(v_photo) > 600000
     or v_photo !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$') then raise exception 'PHOTO'; end if;
  begin v_date := nullif(p->>'date', '')::date; exception when others then raise exception 'DATE'; end;
  if v_badge is not null and not exists (select 1 from badges b where b.id = v_badge) then raise exception 'BADGE'; end if;
  select coalesce(array_agg(distinct btrim(s)) filter (where btrim(s) <> ''), '{}') into v_sess
    from jsonb_array_elements_text(case when jsonb_typeof(p->'sessions') = 'array' then p->'sessions' else '[]'::jsonb end) s;
  v_sess := v_sess[1:20];
  if v_id is null then
    insert into race_results (event, event_ar, title, title_ar, body, body_ar, event_date, link, photo, session_ids,
                              standings, members_only, popup, status, badge_id, created_by, updated_by)
    values (v_event, nullif(btrim(coalesce(p->>'event_ar', '')), ''), v_title, nullif(btrim(coalesce(p->>'title_ar', '')), ''),
            nullif(btrim(coalesce(p->>'body', '')), ''), nullif(btrim(coalesce(p->>'body_ar', '')), ''), v_date, v_link,
            nullif(v_photo, ''), v_sess, _rr_rows(p->'standings'), coalesce((p->>'members_only')::boolean, false),
            coalesce((p->>'popup')::boolean, true), v_status, v_badge, left(p->>'by', 80), left(p->>'by', 80))
    returning id into v_id;
  else
    update race_results r set event = v_event, event_ar = nullif(btrim(coalesce(p->>'event_ar', '')), ''), title = v_title,
           title_ar = nullif(btrim(coalesce(p->>'title_ar', '')), ''), body = nullif(btrim(coalesce(p->>'body', '')), ''),
           body_ar = nullif(btrim(coalesce(p->>'body_ar', '')), ''), event_date = v_date, link = v_link,
           photo = case when v_photo is null then r.photo else nullif(v_photo, '') end, session_ids = v_sess,
           standings = _rr_rows(p->'standings'), members_only = coalesce((p->>'members_only')::boolean, false),
           popup = coalesce((p->>'popup')::boolean, true), status = v_status,
           badge_id = case when p ? 'badge' then v_badge else r.badge_id end, updated_by = left(p->>'by', 80)
     where r.id = v_id;
    if not found then raise exception 'GONE'; end if;
  end if;
  return v_id;
end $function$;

-- A post's links, each with its account as the desk knows it. {links, sessions, badge}.
create or replace function public.staff_result_links(p_rid bigint)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare r race_results%rowtype;
begin
  if not _staff_mod('community') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select * into r from race_results where id = p_rid;
  if not found then return null; end if;
  return jsonb_build_object('sessions', to_jsonb(r.session_ids), 'badge', r.badge_id, 'links', coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'row', l.row_id, 'customer', l.customer_id, 'name', c.name, 'phone', c.phone,
             'legs', to_jsonb(l.legs), 'status', l.status, 'source', l.source, 'note', l.note, 'seen', l.seen_at is not null,
             'created_at', l.created_at, 'created_by', l.created_by, 'decided_at', l.decided_at, 'decided_by', l.decided_by)
           order by l.status = 'claimed' desc, l.id)
      from race_result_links l join customers c on c.id = l.customer_id where l.result_id = p_rid), '[]'::jsonb));
end $function$;

-- Link, change or decline one. p: rid, row, customer, legs, status (linked | declined | claimed), note, source
-- (staff | suggest), replace (take another account off an individual's row), by. Returns the link's id.
create or replace function public.staff_result_link_save(p jsonb)
 returns bigint
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return _rr_link_put(nullif(p->>'rid', '')::bigint, p->>'row', p->>'customer',
           case when jsonb_typeof(p->'legs') = 'array' then array(select jsonb_array_elements_text(p->'legs')) else '{}'::text[] end,
           p->>'status', p->>'note', p->>'by', p->>'source', p->'replace' = 'true'::jsonb);
end $function$;

-- Confirm many proposals at once: p_items [{row, customer, legs}]. One that cannot be linked (taken, no legs, the row or
-- the account gone) is skipped. {done, skipped}.
create or replace function public.staff_result_links_bulk(p_rid bigint, p_items jsonb, p_by text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare x jsonb; v_done integer := 0; v_skip integer := 0;
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  for x in select e from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) with ordinality t(e, o) where o <= 500 loop
    begin
      perform _rr_link_put(p_rid, x->>'row', x->>'customer',
                case when jsonb_typeof(x->'legs') = 'array' then array(select jsonb_array_elements_text(x->'legs')) else '{}'::text[] end,
                'linked', null, p_by, 'suggest', false);
      v_done := v_done + 1;
    exception when raise_exception then v_skip := v_skip + 1;
    end;
  end loop;
  return jsonb_build_object('done', v_done, 'skipped', v_skip);
end $function$;

create or replace function public.staff_result_link_delete(p_id bigint)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare n integer;
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  delete from race_result_links l where l.id = p_id;
  get diagnostics n = row_count;
  return n;
end $function$;

-- Save a post's whole race as staff edited or loaded it (null takes it away). Links of rows that are no longer there go
-- with them. {ok, rows, unlinked, detail (as stored, every row with its id)}. Refusals: GONE, DETAIL (not a race), BIG.
create or replace function public.staff_result_detail_save(p_rid bigint, p_detail jsonb, p_by text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v jsonb; n integer;
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_detail is not null and jsonb_typeof(p_detail) <> 'null' then
    v := _rr_detail(p_detail);
    if v is null then raise exception 'DETAIL'; end if;
    if octet_length(v::text) > 600000 then raise exception 'BIG'; end if;
  end if;
  update race_results r set detail = v, updated_by = left(p_by, 80) where r.id = p_rid;
  if not found then raise exception 'GONE'; end if;
  delete from race_result_links l where l.result_id = p_rid and (v is null or _rr_row(v, l.row_id) is null);
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'rows', case when v is null then 0 else jsonb_array_length(v->'rows') end, 'unlinked', n, 'detail', v);
end $function$;

-- 5. a merged account's links follow it -----------------------------------------------------------------------------
create or replace function public._rr_links_follow_merge()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.merged_into is not null and new.merged_into is distinct from old.merged_into then
    delete from race_result_links l where l.customer_id = new.id and exists (
      select 1 from race_result_links k where k.customer_id = new.merged_into and k.result_id = l.result_id and k.row_id = l.row_id);
    update race_result_links set customer_id = new.merged_into where customer_id = new.id;
  end if;
  return new;
end $function$;
create or replace trigger customers_rr_links_merge after update of merged_into on public.customers
  for each row execute function public._rr_links_follow_merge();

-- 6. who may call what ---------------------------------------------------------------------------------------------
do $acl$
declare f text;
begin
  foreach f in array array['_rr_int(jsonb)', '_rr_detail(jsonb)', '_rr_row(jsonb, text)', '_rr_contest(jsonb, text)',
                           '_rr_link_card(public.race_result_links, public.race_results)',
                           '_rr_link_put(bigint, text, text, text[], text, text, text, text, boolean)', '_rr_links_follow_merge()']
  loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['my_results(text, text)', 'result_claim(text, text, bigint, text, text[])',
                           'result_claim_cancel(text, text, bigint)', 'result_link_seen(text, text, bigint)',
                           'result_get(bigint, text, text)', 'results_popup(text, text)']
  loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array['staff_results()', 'staff_result_get(bigint)', 'staff_result_save(jsonb)', 'staff_result_links(bigint)',
                           'staff_result_link_save(jsonb)', 'staff_result_links_bulk(bigint, jsonb, text)',
                           'staff_result_link_delete(bigint)', 'staff_result_detail_save(bigint, jsonb, text)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $acl$;

-- 7. checks ------------------------------------------------------------------------------------------------------
do $chk$
declare f record;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.race_result_links'::regclass) then raise exception 'race_result_links has no RLS'; end if;
  if has_table_privilege('anon', 'public.race_result_links', 'select') or has_table_privilege('authenticated', 'public.race_result_links', 'select') then
    raise exception 'race_result_links is readable from outside';
  end if;
  for f in select p.oid, p.proname, p.prosecdef, p.proconfig from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('my_results', 'result_claim', 'result_claim_cancel', 'result_link_seen', 'result_get', 'results_popup',
                                'staff_results', 'staff_result_get', 'staff_result_save', 'staff_result_links', 'staff_result_link_save',
                                'staff_result_links_bulk', 'staff_result_link_delete', 'staff_result_detail_save', '_rr_link_put', '_rr_detail') loop
    if not exists (select 1 from unnest(coalesce(f.proconfig, '{}')) c where c like 'search_path=%') then
      raise exception '% has no search_path', f.proname;
    end if;
    if f.proname not like '\_rr\_%' and not f.prosecdef then raise exception '% is not SECURITY DEFINER', f.proname; end if;
    if f.proname like 'staff\_%' and has_function_privilege('anon', f.oid, 'execute') then raise exception '% is open to anon', f.proname; end if;
    if f.proname like '\_rr\_%' and (has_function_privilege('anon', f.oid, 'execute') or has_function_privilege('authenticated', f.oid, 'execute')) then
      raise exception '% is callable from outside', f.proname;
    end if;
    if f.proname in ('my_results', 'result_claim', 'result_get', 'results_popup') and not has_function_privilege('anon', f.oid, 'execute') then
      raise exception 'the pages cannot reach %', f.proname;
    end if;
  end loop;
end $chk$;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20261207003000', 'race_result_links')
on conflict (version) do nothing;

commit;

-- Read-only check after applying (expect: 1 table with RLS, the badge column, 16 functions, the trigger, the ledger row):
-- select (select count(*) from pg_class where relname = 'race_result_links' and relrowsecurity) as table_rls,
--        (select count(*) from information_schema.columns where table_name = 'race_results' and column_name = 'badge_id') as badge_col,
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('my_results', 'result_claim',
--           'result_claim_cancel', 'result_link_seen', 'staff_result_links', 'staff_result_link_save', 'staff_result_links_bulk',
--           'staff_result_link_delete', 'staff_result_detail_save', '_rr_link_put', '_rr_link_card', '_rr_detail', '_rr_row',
--           '_rr_contest', '_rr_int', '_rr_links_follow_merge')) as functions,
--        (select count(*) from pg_trigger where tgname = 'customers_rr_links_merge') as trg,
--        (select name from supabase_migrations.schema_migrations where version = '20261207003000') as ledger;

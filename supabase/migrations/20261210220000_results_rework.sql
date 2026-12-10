-- The Results rework (the user, 2026-12-10: "make all results searchable by a master search and an inner search inside
-- each race, add more filters and categorizations ... a massive rework and enhacement on this page and the results page
-- that shows to the customers too"). The database's part:
--
--   race_results.sport / organiser / organiser_ar / city / city_ar / thumb   how races are grouped and filtered; thumb is
--                               a small picture for a list row (a list never carries the photo itself)
--   staff_result_meta(rid, p, by)   staff set those fields (only the keys given)
--   race_result_favs, result_fav(id, token, rid, on)   a rider's favourite races; results_list and result_get say `fav`
--   race_result_idx             every row of a small post, as it is searched (kept by a trigger on race_results.detail);
--                               a big post's rows are searched in race_result_rows
--   results_search(id, token, q, limit)   the customers' master search: finishers by name, bib or team across every
--                               post the account may read. {ok, rows, more}: no count of people
--   staff_results_search(q)     the staff master search: the same over drafts too, each row with its links, and the
--                               accounts of that name or phone with all their linked results
--   staff_result_account(cust)  one account's linked results across the posts
--   staff_result_inbox()        every waiting "This is me" across the posts, and the sure proposals (one row and one
--                               account of the same name in a post whose session the account booked)
--   staff_results()             also `unmatched`: accounts that booked the post's sessions and are linked to no row
--   result_rows                 more filters on a big post: tmin, tmax (finish, seconds), pmin, pmax (pace, seconds),
--                               st (fin | dnf), tm (a team or club's words)
--
-- None of the staff functions is in _pii_min_rpcs(): a first-names-only desk account is refused them, as before.
--
-- Rollback: restore _rr_card (20261206210000), results_list (20261208160000), result_get, staff_results and result_rows
--   (20261208230000); drop function staff_result_meta, result_fav, results_search, staff_results_search,
--   staff_result_inbox, staff_result_account, _rr_find, _rr_idx_fill, _rr_idx_sync; drop trigger race_results_idx on race_results; drop table
--   race_result_idx, race_result_favs; alter table race_results drop column sport, organiser, organiser_ar, city,
--   city_ar, thumb; delete from supabase_migrations.schema_migrations where version = '20261210220000';
-- Idempotent. Needs 20261208230000_race_result_rows.

begin;

-- 1. how races are grouped ---------------------------------------------------------------------------------------
alter table public.race_results add column if not exists sport text
  check (sport is null or sport in ('triathlon', 'duathlon', 'aquathlon', 'running', 'cycling', 'swimming', 'fitness', 'other'));
alter table public.race_results add column if not exists organiser text check (organiser is null or char_length(organiser) <= 80);
alter table public.race_results add column if not exists organiser_ar text check (organiser_ar is null or char_length(organiser_ar) <= 80);
alter table public.race_results add column if not exists city text check (city is null or char_length(city) <= 60);
alter table public.race_results add column if not exists city_ar text check (city_ar is null or char_length(city_ar) <= 60);
alter table public.race_results add column if not exists thumb text
  check (thumb is null or (octet_length(thumb) <= 20000 and thumb ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$'));

create or replace function public._rr_card(r public.race_results)
 returns jsonb
 language sql
 stable
 set search_path to 'public'
as $function$
  select jsonb_build_object('id', r.id, 'event', r.event, 'event_ar', r.event_ar, 'title', r.title, 'title_ar', r.title_ar,
           'date', r.event_date, 'link', r.link, 'photo', r.photo is not null, 'sessions', to_jsonb(r.session_ids),
           'rows', jsonb_array_length(r.standings), 'members_only', r.members_only, 'published_at', r.published_at,
           'detailed', r.detail is not null)
      || jsonb_build_object('sport', r.sport, 'organiser', r.organiser, 'organiser_ar', r.organiser_ar, 'city', r.city,
           'city_ar', r.city_ar, 'thumb', r.thumb);
$function$;

-- Staff set a post's sport, organiser, city and thumb: only the keys p carries ('' clears one).
create or replace function public.staff_result_meta(p_rid bigint, p jsonb, p_by text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_sport text := nullif(btrim(coalesce(p->>'sport', '')), ''); v_thumb text := nullif(coalesce(p->>'thumb', ''), '');
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'META'; end if;
  if v_sport is not null and v_sport not in ('triathlon', 'duathlon', 'aquathlon', 'running', 'cycling', 'swimming', 'fitness', 'other') then
    raise exception 'SPORT'; end if;
  if v_thumb is not null and (octet_length(v_thumb) > 20000 or v_thumb !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$') then
    raise exception 'THUMB'; end if;
  update race_results r set
         sport = case when p ? 'sport' then v_sport else r.sport end,
         organiser = case when p ? 'organiser' then nullif(left(btrim(coalesce(p->>'organiser', '')), 80), '') else r.organiser end,
         organiser_ar = case when p ? 'organiser_ar' then nullif(left(btrim(coalesce(p->>'organiser_ar', '')), 80), '') else r.organiser_ar end,
         city = case when p ? 'city' then nullif(left(btrim(coalesce(p->>'city', '')), 60), '') else r.city end,
         city_ar = case when p ? 'city_ar' then nullif(left(btrim(coalesce(p->>'city_ar', '')), 60), '') else r.city_ar end,
         thumb = case when p ? 'thumb' then v_thumb else r.thumb end,
         updated_by = case when nullif(btrim(coalesce(p_by, '')), '') is null then r.updated_by else left(p_by, 80) end
   where r.id = p_rid;
  if not found then raise exception 'GONE'; end if;
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.staff_result_meta(bigint, jsonb, text) from public, anon;
grant execute on function public.staff_result_meta(bigint, jsonb, text) to authenticated;

-- 2. favourite races ---------------------------------------------------------------------------------------------
create table if not exists public.race_result_favs (
  customer_id text not null references public.customers(id) on delete cascade,
  result_id   bigint not null references public.race_results(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (customer_id, result_id)
);
alter table public.race_result_favs enable row level security;
revoke all on public.race_result_favs from public, anon, authenticated;

create or replace function public.result_fav(p_id text, p_token text, p_rid bigint, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb := _rr_viewer(p_id, p_token);
begin
  if v->>'id' is null then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  if coalesce(p_on, false) then
    if not exists (select 1 from race_results r where r.id = p_rid and r.status = 'published'
                      and (not r.members_only or (v->>'member')::boolean)) then
      return jsonb_build_object('ok', false, 'error', 'gone'); end if;
    if (select count(*) from race_result_favs f where f.customer_id = v->>'id') >= 200 then
      return jsonb_build_object('ok', false, 'error', 'many'); end if;
    insert into race_result_favs (customer_id, result_id) values (v->>'id', p_rid) on conflict do nothing;
  else
    delete from race_result_favs f where f.customer_id = v->>'id' and f.result_id = p_rid;
  end if;
  return jsonb_build_object('ok', true, 'fav', coalesce(p_on, false));
end $$;
revoke all on function public.result_fav(text, text, bigint, boolean) from public;
grant execute on function public.result_fav(text, text, bigint, boolean) to anon, authenticated;

create or replace function public.results_list(p_id text default null, p_token text default null, p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb := _rr_viewer(p_id, p_token); v_items jsonb;
begin
  if v->>'id' is null then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  select coalesce(jsonb_agg(_rr_card(r) || jsonb_build_object('mine', exists (
             select 1 from race_result_links l
              where l.result_id = r.id and l.customer_id = v->>'id' and l.status in ('linked', 'claimed')),
             'fav', exists (select 1 from race_result_favs f where f.result_id = r.id and f.customer_id = v->>'id'))
           order by r.published_at desc, r.id desc), '[]'::jsonb) into v_items
    from (select * from race_results r
           where r.status = 'published' and (not r.members_only or (v->>'member')::boolean)
           order by r.published_at desc, r.id desc
           limit greatest(1, least(coalesce(p_limit, 30), 300))) r;
  return jsonb_build_object('ok', true, 'items', v_items, 'signed_in', true);
end $$;

-- A post as its reader gets it: also whether it is a favourite of theirs.
create or replace function public.result_get(p_rid bigint, p_id text default null, p_token text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb := _rr_viewer(p_id, p_token); r race_results%rowtype;
begin
  if v->>'id' is null then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  select * into r from race_results where id = p_rid and status = 'published';
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if r.members_only and not (v->>'member')::boolean then return jsonb_build_object('ok', false, 'error', 'members'); end if;
  insert into race_result_seen (customer_id, result_id) values (v->>'id', r.id) on conflict do nothing;
  return jsonb_build_object('ok', true, 'item', _rr_card(r) || jsonb_build_object(
    'body', r.body, 'body_ar', r.body_ar, 'standings', r.standings, 'photo_url', r.photo, 'detail', _rr_detail_with(r, v->>'id'),
    'fav', exists (select 1 from race_result_favs f where f.result_id = r.id and f.customer_id = v->>'id'),
    'mine', coalesce((
        select jsonb_agg(jsonb_build_object('link', l.id, 'row', l.row_id, 'legs', to_jsonb(l.legs), 'status', l.status) order by l.id)
          from race_result_links l where l.result_id = r.id and l.customer_id = v->>'id' and l.status in ('linked', 'claimed')), '[]'::jsonb)));
end $$;

-- 3. the rows of a small post, as they are searched ----------------------------------------------------------------
create table if not exists public.race_result_idx (
  rid   bigint not null references public.race_results(id) on delete cascade,
  id    text   not null,
  k     text   not null default '',
  pos   integer,
  b     text   not null default '',
  n     text   not null default '',
  t     text   not null default '',
  ts    integer,
  f     text   not null default '',
  fs    text   not null default '',
  kn    text,
  kn_ar text,
  primary key (rid, id)
);
create index if not exists race_result_idx_fs on public.race_result_idx (rid, fs);
alter table public.race_result_idx enable row level security;
revoke all on public.race_result_idx from public, anon, authenticated;

-- f: the name, the team and the partner, folded (what a search reads); fs: the name's folded words in order.
create or replace function public._rr_idx_fill(p_rid bigint, d jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  delete from race_result_idx i where i.rid = p_rid;
  if d is null or _rr_big(d) is not null or jsonb_typeof(d->'rows') is distinct from 'array' then return; end if;
  insert into race_result_idx (rid, id, k, pos, b, n, t, ts, f, fs, kn, kn_ar)
  select p_rid, x->>'id', coalesce(x->>'k', ''), _rr_int(x->'r'), coalesce(x->>'b', ''), coalesce(x->>'n', ''), coalesce(x->>'t', ''),
         _rr_sec(split_part(coalesce(x->>'t', ''), '.', 1)),
         _rr_fold(concat_ws(' ', x->>'n', x->>'tm', x->>'w')), _rr_fsort(x->>'n'),
         _rr_contest(d, x->>'k')->>'name', _rr_contest(d, x->>'k')->>'name_ar'
    from jsonb_array_elements(d->'rows') x
   where jsonb_typeof(x) = 'object' and coalesce(x->>'id', '') <> ''
  on conflict (rid, id) do nothing;
end $function$;

create or replace function public._rr_idx_sync()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  perform _rr_idx_fill(new.id, new.detail);
  return null;
end $function$;

drop trigger if exists race_results_idx on public.race_results;
create trigger race_results_idx after insert or update of detail on public.race_results
  for each row execute function public._rr_idx_sync();

do $fill$
declare r record;
begin
  for r in select id, detail from race_results loop perform _rr_idx_fill(r.id, r.detail); end loop;
end $fill$;

-- The finishers a search finds: every word in the name (a small post: or its team or partner), or the bib itself.
-- An exact bib first, then the name itself, then a name that starts so; the newest race first. kn is null on a big post.
create or replace function public._rr_find(p_q text, p_all boolean, p_member boolean, p_lim integer)
 returns table (rid bigint, id text, k text, pos integer, b text, n text, t text, kn text, kn_ar text, o bigint)
 language sql
 stable
 set search_path to 'public'
as $function$
  with q as (select _rr_fold(left(coalesce(p_q, ''), 60)) f, btrim(left(coalesce(p_q, ''), 12)) bib),
       pats as (select array(select '%' || w || '%' from unnest(string_to_array((select f from q), ' ')) w where w <> '') a),
       ok as (select r.id, r.event_date from race_results r
               where p_all or (r.status = 'published' and (not r.members_only or p_member))),
       h as (
         select i.rid, i.id, i.k, i.pos, i.b, i.n, i.t, i.ts, i.f, i.kn, i.kn_ar
           from race_result_idx i, q, pats
          where (char_length(q.f) >= 2 or q.bib ~ '^[0-9]+$') and (i.b = q.bib or i.f like all (pats.a))
         union all
         select t.rid, t.id, t.k, t.pos, t.b, t."row"->>'n', coalesce(t."row"->>'t', ''), t.ts, t.f, null, null
           from race_result_rows t, q, pats
          where (char_length(q.f) >= 2 or q.bib ~ '^[0-9]+$') and (t.b = q.bib or t.f like all (pats.a)))
  select h.rid, h.id, h.k, h.pos, h.b, h.n, h.t, h.kn, h.kn_ar,
         row_number() over (order by (h.b = q.bib) desc, (h.f = q.f) desc, (h.f like q.f || '%') desc,
                                     ok.event_date desc nulls last, h.rid desc, h.ts nulls last, h.id) o
    from h join ok on ok.id = h.rid, q
   order by o
   limit greatest(1, least(coalesce(p_lim, 50), 201));
$function$;

-- The customers' master search. No count of people: `more` says there are others.
create or replace function public.results_search(p_id text default null, p_token text default null, p_q text default '', p_limit integer default 40)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb := _rr_viewer(p_id, p_token); v_lim integer := greatest(1, least(coalesce(p_limit, 40), 100)); v_rows jsonb; v_n integer;
begin
  if v->>'id' is null then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  select count(*), coalesce(jsonb_agg(jsonb_build_object('rid', h.rid, 'title', r.title, 'title_ar', r.title_ar, 'event', r.event,
             'event_ar', r.event_ar, 'date', r.event_date, 'row', h.id, 'k', h.k,
             'kn', coalesce(h.kn, case when h.kn is null and _rr_big(r.detail) is not null then _rr_contest(r.detail, h.k)->>'name' end),
             'kn_ar', coalesce(h.kn_ar, case when h.kn is null and _rr_big(r.detail) is not null then _rr_contest(r.detail, h.k)->>'name_ar' end),
             'pos', h.pos, 'b', h.b, 'n', h.n, 't', h.t) order by h.o) filter (where h.o <= v_lim), '[]'::jsonb)
    into v_n, v_rows
    from _rr_find(p_q, false, (v->>'member')::boolean, v_lim + 1) h join race_results r on r.id = h.rid;
  return jsonb_build_object('ok', true, 'rows', v_rows, 'more', v_n > v_lim);
end $$;
revoke all on function public.results_search(text, text, text, integer) from public;
grant execute on function public.results_search(text, text, text, integer) to anon, authenticated;

-- The staff master search: finishers of every post (drafts too) with who is linked to each, and the accounts of that
-- name or phone that hold a result, each with all its results.
create or replace function public.staff_results_search(p_q text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_rows jsonb; v_n integer; v_acc jsonb; v_f text := _rr_fold(left(coalesce(p_q, ''), 60));
  v_digits text := regexp_replace(left(coalesce(p_q, ''), 30), '\D', '', 'g'); v_pats text[];
begin
  if not _staff_mod('community') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select count(*), coalesce(jsonb_agg(jsonb_build_object('rid', h.rid, 'title', r.title, 'title_ar', r.title_ar, 'event', r.event,
             'event_ar', r.event_ar, 'date', r.event_date, 'status', r.status, 'row', h.id, 'k', h.k,
             'kn', coalesce(h.kn, case when h.kn is null and _rr_big(r.detail) is not null then _rr_contest(r.detail, h.k)->>'name' end),
             'kn_ar', coalesce(h.kn_ar, case when h.kn is null and _rr_big(r.detail) is not null then _rr_contest(r.detail, h.k)->>'name_ar' end),
             'pos', h.pos, 'b', h.b, 'n', h.n, 't', h.t,
             'links', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'customer', l.customer_id, 'name', c.name, 'phone', c.phone,
                                         'status', l.status, 'legs', to_jsonb(l.legs)) order by l.id)
                                  from race_result_links l join customers c on c.id = l.customer_id
                                 where l.result_id = h.rid and l.row_id = h.id and l.status in ('linked', 'claimed')), '[]'::jsonb))
           order by h.o) filter (where h.o <= 100), '[]'::jsonb)
    into v_n, v_rows
    from _rr_find(p_q, true, true, 101) h join race_results r on r.id = h.rid;
  v_pats := array(select '%' || w || '%' from unnest(string_to_array(v_f, ' ')) w where w <> '');
  if char_length(v_f) < 2 and char_length(v_digits) < 4 then v_acc := '[]'::jsonb;
  else
    select coalesce(jsonb_agg(a.j order by a.name, a.id), '[]'::jsonb) into v_acc
      from (select c.id, c.name, jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'results', (
                     select jsonb_agg(jsonb_build_object('link', l.id, 'status', l.status, 'legs', to_jsonb(l.legs), 'rid', r.id,
                                'title', r.title, 'title_ar', r.title_ar, 'date', r.event_date, 'row', l.row_id,
                                'n', coalesce(i.n, t."row"->>'n'), 't', coalesce(i.t, t."row"->>'t'), 'pos', coalesce(i.pos, t.pos),
                                'b', coalesce(i.b, t.b), 'k', coalesce(i.k, t.k), 'kn', i.kn, 'kn_ar', i.kn_ar)
                              order by r.event_date desc nulls last, r.id desc)
                       from race_result_links l join race_results r on r.id = l.result_id
                       left join race_result_idx i on i.rid = l.result_id and i.id = l.row_id
                       left join race_result_rows t on t.rid = l.result_id and t.id = l.row_id
                      where l.customer_id = c.id and l.status in ('linked', 'claimed'))) j
              from customers c
             where c.merged_into is null
               and c.id in (select l.customer_id from race_result_links l where l.status in ('linked', 'claimed'))
               and ((char_length(v_f) >= 2 and _rr_fold(c.name) like all (v_pats))
                    or (char_length(v_digits) >= 4 and regexp_replace(coalesce(c.phone, ''), '\D', '', 'g') like '%' || v_digits || '%'))
             order by c.name, c.id limit 30) a;
  end if;
  return jsonb_build_object('rows', v_rows, 'more', v_n > 100, 'accounts', v_acc);
end $function$;
revoke all on function public.staff_results_search(text) from public, anon;
grant execute on function public.staff_results_search(text) to authenticated;

-- The inbox: every waiting ask, oldest first, and the sure proposals. A proposal is sure when the account booked one of
-- the post's sessions, its name (two words at least, any order) is the name of one row only, no other such account has
-- that name, and neither the row nor the account is on the post yet. Nothing is linked here: staff approve each.
create or replace function public.staff_result_inbox()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_claims jsonb; v_sure jsonb;
begin
  if not _staff_mod('community') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('link', l.id, 'rid', r.id, 'title', r.title, 'title_ar', r.title_ar, 'date', r.event_date,
             'row', l.row_id, 'n', coalesce(i.n, t."row"->>'n'), 'b', coalesce(i.b, t.b), 't', coalesce(i.t, t."row"->>'t'),
             'pos', coalesce(i.pos, t.pos), 'k', coalesce(i.k, t.k), 'kn', i.kn, 'kn_ar', i.kn_ar,
             'customer', c.id, 'name', c.name, 'phone', c.phone, 'legs', to_jsonb(l.legs), 'note', l.note, 'at', l.created_at)
           order by l.created_at, l.id), '[]'::jsonb) into v_claims
    from race_result_links l join race_results r on r.id = l.result_id join customers c on c.id = l.customer_id
    left join race_result_idx i on i.rid = l.result_id and i.id = l.row_id
    left join race_result_rows t on t.rid = l.result_id and t.id = l.row_id
   where l.status = 'claimed';
  with bk as (select distinct r.id rid, q.customer_id cid
                from race_results r join queue_entries q on q.session_id = any(r.session_ids)
               where cardinality(r.session_ids) > 0 and q.customer_id is not null
                 and q.status not in ('cancelled', 'removed', 'noshow')),
       cand as (select bk.rid, c.id cid, c.name, c.phone, _rr_fsort(c.name) fs
                  from bk join customers c on c.id = bk.cid where c.merged_into is null),
       rws as (select i.rid, i.id, i.fs, i.n, i.b, i.t, i.pos, i.k, i.kn, i.kn_ar from race_result_idx i
                where i.rid in (select rid from bk)
               union all
               select t.rid, t.id, t.fs, t."row"->>'n', t.b, t."row"->>'t', t.pos, t.k, null, null from race_result_rows t
                where t.rid in (select rid from bk)),
       m as (select cand.rid, cand.cid, cand.name, cand.phone, rws.id, rws.n, rws.b, rws.t, rws.pos, rws.k, rws.kn, rws.kn_ar,
                    count(*) over (partition by cand.rid, cand.fs) nm
               from cand join rws on rws.rid = cand.rid and rws.fs = cand.fs
              where cand.fs like '% %')
  select coalesce(jsonb_agg(s.j order by s.rid desc, s.name, s.cid), '[]'::jsonb) into v_sure
    from (select m.rid, m.name, m.cid, jsonb_build_object('rid', m.rid, 'title', r.title, 'title_ar', r.title_ar, 'date', r.event_date,
                   'row', m.id, 'n', m.n, 'b', m.b, 't', m.t, 'pos', m.pos, 'k', m.k, 'kn', m.kn, 'kn_ar', m.kn_ar,
                   'customer', m.cid, 'name', m.name, 'phone', m.phone) j
            from m join race_results r on r.id = m.rid
           where m.nm = 1
             and not exists (select 1 from race_result_links l where l.result_id = m.rid and (l.row_id = m.id or l.customer_id = m.cid))
           order by m.rid desc, m.name, m.cid limit 300) s;
  return jsonb_build_object('claims', v_claims, 'sure', v_sure);
end $function$;
revoke all on function public.staff_result_inbox() from public, anon;
grant execute on function public.staff_result_inbox() to authenticated;

-- One account's results across the posts (the three dots menu on a linked result: its other results).
create or replace function public.staff_result_account(p_cust text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('community') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return (select jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'results', coalesce((
            select jsonb_agg(jsonb_build_object('link', l.id, 'status', l.status, 'legs', to_jsonb(l.legs), 'source', l.source,
                       'at', coalesce(l.decided_at, l.created_at), 'by', coalesce(l.decided_by, l.created_by), 'rid', r.id,
                       'title', r.title, 'title_ar', r.title_ar, 'date', r.event_date, 'row', l.row_id,
                       'n', coalesce(i.n, t."row"->>'n'), 't', coalesce(i.t, t."row"->>'t'), 'pos', coalesce(i.pos, t.pos),
                       'b', coalesce(i.b, t.b), 'k', coalesce(i.k, t.k), 'kn', i.kn, 'kn_ar', i.kn_ar)
                     order by r.event_date desc nulls last, r.id desc)
              from race_result_links l join race_results r on r.id = l.result_id
              left join race_result_idx i on i.rid = l.result_id and i.id = l.row_id
              left join race_result_rows t on t.rid = l.result_id and t.id = l.row_id
             where l.customer_id = c.id and l.status in ('linked', 'claimed')), '[]'::jsonb))
            from customers c where c.id = p_cust);
end $function$;
revoke all on function public.staff_result_account(text) from public, anon;
grant execute on function public.staff_result_account(text) to authenticated;

-- 4. the staff list: also how many who booked are linked to nothing -------------------------------------------------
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
             'finishers', case when r.detail is null then 0
                               when _rr_big(r.detail) is not null then (select count(*) from race_result_rows t where t.rid = r.id)
                               else (select count(*) from race_result_idx i where i.rid = r.id) end,
             'links', (select count(*) from race_result_links l where l.result_id = r.id and l.status = 'linked'),
             'claims', (select count(*) from race_result_links l where l.result_id = r.id and l.status = 'claimed'),
             'unmatched', case when cardinality(r.session_ids) = 0 then 0 else (
                 select count(distinct q.customer_id) from queue_entries q
                  where q.session_id = any(r.session_ids) and q.customer_id is not null
                    and q.status not in ('cancelled', 'removed', 'noshow')
                    and not exists (select 1 from race_result_links l
                                     where l.result_id = r.id and l.customer_id = q.customer_id and l.status = 'linked')) end)
           order by coalesce(r.published_at, r.created_at) desc, r.id desc) from race_results r), '[]'::jsonb);
end $function$;

-- 5. a big post's page: more filters --------------------------------------------------------------------------------
-- p also: tmin, tmax (the finish time, seconds), pmin, pmax (the pace, seconds), st (fin: placed | dnf: not placed),
-- tm (a team or club's words). They narrow a contest's page (not a search by name, nor rows asked by id).
create or replace function public.result_rows(p_rid bigint, p_id text default null, p_token text default null, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  r race_results%rowtype; v jsonb; v_staff boolean := false;
  v_k text := nullif(p->>'k', ''); v_q text := _rr_fold(left(coalesce(p->>'q', ''), 60));
  v_g text := upper(coalesce(p->>'g', '')); v_ag text := coalesce(p->>'ag', ''); v_nat text := upper(coalesce(p->>'nat', ''));
  v_sort text := coalesce(nullif(p->>'sort', ''), 'finish'); v_desc boolean := p->>'dir' = 'desc';
  v_off integer := greatest(0, coalesce(_rr_int(p->'off'), 0)); v_lim integer := greatest(1, least(coalesce(_rr_int(p->'lim'), 100), 200));
  v_ids text[]; v_fs text := nullif(btrim(coalesce(p->>'fs', '')), ''); v_bib text := btrim(left(coalesce(p->>'q', ''), 12));
  v_total integer; v_rows jsonb; v_pats text[];
  v_tmin integer := _rr_int(p->'tmin'); v_tmax integer := _rr_int(p->'tmax'); v_pmin integer := _rr_int(p->'pmin'); v_pmax integer := _rr_int(p->'pmax');
  v_st text := coalesce(p->>'st', ''); v_tm text := _rr_fold(left(coalesce(p->>'tm', ''), 60));
begin
  begin v_staff := coalesce(_staff_mod('community'), false); exception when others then v_staff := false; end;
  if not v_staff then
    v := _rr_viewer(p_id, p_token);
    if v->>'id' is null then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  end if;
  select * into r from race_results where id = p_rid and (v_staff or status = 'published');
  if not found or _rr_big(r.detail) is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if not v_staff and r.members_only and not (v->>'member')::boolean then return jsonb_build_object('ok', false, 'error', 'members'); end if;
  if jsonb_typeof(p->'ids') = 'array' then
    select array_agg(x) into v_ids from (select x from jsonb_array_elements_text(p->'ids') x limit 50) s;
    select coalesce(jsonb_agg(t."row" order by t.pos nulls last, t.id), '[]'::jsonb) into v_rows
      from race_result_rows t where t.rid = p_rid and t.id = any(v_ids);
    return jsonb_build_object('ok', true, 'total', jsonb_array_length(v_rows), 'off', 0, 'rows', v_rows);
  end if;
  if v_fs is not null then
    select coalesce(jsonb_agg(t."row" order by t.ts nulls last, t.id), '[]'::jsonb) into v_rows
      from (select * from race_result_rows t where t.rid = p_rid and t.fs = v_fs order by t.ts nulls last, t.id limit 10) t;
    return jsonb_build_object('ok', true, 'total', jsonb_array_length(v_rows), 'off', 0, 'rows', v_rows);
  end if;
  if v_q <> '' then
    -- every word in the name, or the bib itself; every contest, the fastest first
    v_pats := array(select '%' || w || '%' from unnest(string_to_array(v_q, ' ')) w where w <> '');
    select count(*) into v_total from race_result_rows t where t.rid = p_rid and (t.b = v_bib or t.f like all (v_pats));
    select coalesce(jsonb_agg(t."row" order by s.o), '[]'::jsonb) into v_rows
      from (select t.id, row_number() over (order by (t.b = v_bib) desc, t.ts nulls last, t.id) o from race_result_rows t
             where t.rid = p_rid and (t.b = v_bib or t.f like all (v_pats))
             order by o offset v_off limit v_lim) s
      join race_result_rows t on t.rid = p_rid and t.id = s.id;
    return jsonb_build_object('ok', true, 'total', v_total, 'off', v_off, 'rows', v_rows);
  end if;
  if v_k is null then return jsonb_build_object('ok', false, 'error', 'contest'); end if;
  select count(*) into v_total from race_result_rows t
   where t.rid = p_rid and t.k = v_k and (v_g = '' or t.g = v_g) and (v_ag = '' or t.ag = v_ag) and (v_nat = '' or t.nat = v_nat)
     and (v_tmin is null or t.ts >= v_tmin) and (v_tmax is null or t.ts <= v_tmax)
     and (v_st = '' or (v_st = 'fin' and t.pos is not null) or (v_st = 'dnf' and t.pos is null))
     and (v_pmin is null or _rr_sec(split_part(t."row"->>'p', ' ', 1)) >= v_pmin)
     and (v_pmax is null or _rr_sec(split_part(t."row"->>'p', ' ', 1)) <= v_pmax)
     and (v_tm = '' or _rr_fold(concat_ws(' ', t."row"->>'tm', t."row"->>'cl')) like '%' || v_tm || '%');
  -- the page's rows are picked by their keys first: only a hundred rows are read whole
  select coalesce(jsonb_agg(t."row" order by s.o), '[]'::jsonb) into v_rows
    from (select q.id, row_number() over (order by (case when v_sort in ('name', 'nat', 'ag', 'g') then q.kt is null else q.kn is null end),
                                                    case when not v_desc then q.kn end, case when v_desc then q.kn end desc,
                                                    case when not v_desc then q.kt end, case when v_desc then q.kt end desc,
                                                    q.pos nulls last, q.id) o
            from (select t.pos, t.id,
                         case v_sort when 'finish' then coalesce(t.pos, 2000000000)::numeric
                              when 'bib' then nullif(regexp_replace(t.b, '\D', '', 'g'), '')::numeric
                              when 't' then t.ts::numeric when 'name' then null when 'nat' then null when 'ag' then null when 'g' then null
                              when 'ct' then _rr_sec(t."row"->>'ct')::numeric when 'gt' then _rr_sec(t."row"->>'gt')::numeric
                              when 'p' then _rr_sec(split_part(t."row"->>'p', ' ', 1))::numeric
                              else _rr_sec(t."row"->'legs'->v_sort->>0)::numeric end kn,
                         case v_sort when 'name' then nullif(t.f, '') when 'nat' then nullif(t.nat, '') when 'ag' then nullif(t.ag, '')
                              when 'g' then nullif(t.g, '') end kt
                    from race_result_rows t
                   where t.rid = p_rid and t.k = v_k and (v_g = '' or t.g = v_g) and (v_ag = '' or t.ag = v_ag) and (v_nat = '' or t.nat = v_nat)
                     and (v_tmin is null or t.ts >= v_tmin) and (v_tmax is null or t.ts <= v_tmax)
                     and (v_st = '' or (v_st = 'fin' and t.pos is not null) or (v_st = 'dnf' and t.pos is null))
                     and (v_pmin is null or _rr_sec(split_part(t."row"->>'p', ' ', 1)) >= v_pmin)
                     and (v_pmax is null or _rr_sec(split_part(t."row"->>'p', ' ', 1)) <= v_pmax)
                     and (v_tm = '' or _rr_fold(concat_ws(' ', t."row"->>'tm', t."row"->>'cl')) like '%' || v_tm || '%')) q
           order by o offset v_off limit v_lim) s
    join race_result_rows t on t.rid = p_rid and t.id = s.id;
  return jsonb_build_object('ok', true, 'total', v_total, 'off', v_off, 'rows', v_rows);
end $$;

revoke all on function public._rr_idx_fill(bigint, jsonb), public._rr_idx_sync(), public._rr_find(text, boolean, boolean, integer)
  from public, anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261210220000', 'results_rework')
on conflict (version) do nothing;

commit;

-- Check (read-only), expect 6, 2, 1, 6, results_rework:
-- select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'race_results'
--           and column_name in ('sport', 'organiser', 'organiser_ar', 'city', 'city_ar', 'thumb')) cols,
--        (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relname in ('race_result_favs', 'race_result_idx') and relrowsecurity) tables,
--        (select count(*) from pg_trigger where tgname = 'race_results_idx' and not tgisinternal) trg,
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
--           and proname in ('staff_result_meta', 'result_fav', 'results_search', 'staff_results_search', 'staff_result_inbox', 'staff_result_account')) fns,
--        (select name from supabase_migrations.schema_migrations where version = '20261210220000') ledger;

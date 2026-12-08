-- A race too large for one post's detail (the Riyadh Marathon: 29,002 finishers) keeps its rows in a table, read a page
-- at a time, sorted and filtered by the database (the user, 2026-12-08: "this is a major race make sure to add sorts on
-- all columns available and to add all filters possible").
--
-- A big post's detail is {big: <post id>, contests, stats, rows: []}: the contests and each contest in numbers, no rows.
-- Every function that reads a row of a detail (_rr_row, _rr_link_card) reads the table when the detail says big, so
-- claims, links, My results, badges and personal bests work as on a small race.
--
--   race_result_rows            the rows (nobody reads it directly)
--   result_rows(rid, id, token, p)  a page for a signed-in account, or for staff. p: k, q, g, ag, nat, sort, dir, off,
--                               lim, ids, fs. {ok, total, off, rows}
--   result_get / staff_result_get   a big post's detail carries the rows the viewer (staff: anyone) is linked to
--   staff_result_suggest(rid)   big posts: rows whose name is an account's name, not linked yet
--   staff_result_detail_save    refuses a big post (BIG): its rows are loaded, not typed
--
-- Rollback: restore _rr_row, _rr_link_card, result_get, staff_result_get, staff_results, staff_result_detail_save from
--   20261207003000 / 20261208160000; drop function result_rows, staff_result_suggest, _rr_sec, _rr_fold, _rr_fsort,
--   _rr_big; drop table race_result_rows; delete from supabase_migrations.schema_migrations where version = '20261208230000';
-- Idempotent. Needs 20261207003000_race_result_links and 20261208160000_results_section.

create table if not exists public.race_result_rows (
  rid  bigint  not null references public.race_results(id) on delete cascade,
  id   text    not null,
  k    text    not null,
  pos  integer,
  g    text    not null default '',
  nat  text    not null default '',
  ag   text    not null default '',
  b    text    not null default '',
  f    text    not null default '',
  fs   text    not null default '',
  ts   integer,
  "row" jsonb  not null,
  primary key (rid, id)
);
create index if not exists race_result_rows_k on public.race_result_rows (rid, k, pos);
create index if not exists race_result_rows_fs on public.race_result_rows (rid, fs);
alter table public.race_result_rows enable row level security;
revoke all on public.race_result_rows from public, anon, authenticated;

-- h:mm:ss or m:ss in seconds (null when it is not a time).
create or replace function public._rr_sec(t text)
 returns integer language sql immutable set search_path to 'public'
as $function$
  select case when t ~ '^\d{1,3}(:\d{1,2}){1,2}$'
              then (select sum(x::integer * power(60, cardinality(a) - o)::integer)::integer from unnest(a) with ordinality u(x, o))
         end
    from (select string_to_array(t, ':') a) s;
$function$;

-- A name as it is searched: marks off, lower case, letters and digits, one space between words.
create or replace function public._rr_fold(s text)
 returns text language sql immutable set search_path to 'public'
as $function$
  select btrim(regexp_replace(lower(regexp_replace(normalize(coalesce(s, ''), NFD), '[' || chr(768) || '-' || chr(879) || chr(1611) || '-' || chr(1631) || chr(1648) || chr(1600) || ']', '', 'g')),
                              '[^[:alnum:]]+', ' ', 'g'));
$function$;

-- The same, its words in order: two spellings of a name in another order are equal.
create or replace function public._rr_fsort(s text)
 returns text language sql immutable set search_path to 'public'
as $function$
  select coalesce(string_agg(w, ' ' order by w), '') from unnest(string_to_array(_rr_fold(s), ' ')) w where w <> '';
$function$;

-- The post a big detail belongs to (null: the rows are in the detail).
create or replace function public._rr_big(d jsonb)
 returns bigint language sql immutable set search_path to 'public'
as $function$
  select case when jsonb_typeof(d->'big') = 'number' then (d->>'big')::bigint end;
$function$;

create or replace function public._rr_row(d jsonb, p_row text)
 returns jsonb
 language sql
 stable
 set search_path to 'public'
as $function$
  select case when _rr_big(d) is not null
              then (select t."row" from race_result_rows t where t.rid = _rr_big(d) and t.id = p_row)
              else (select x from jsonb_array_elements(case when jsonb_typeof(d->'rows') = 'array' then d->'rows' else '[]'::jsonb end) x
                     where x->>'id' = p_row limit 1) end;
$function$;

create or replace function public._rr_link_card(l public.race_result_links, r public.race_results)
 returns jsonb
 language sql
 stable
 set search_path to 'public'
as $function$
  with x as (select _rr_row(r.detail, l.row_id) w),
       e as (select t."row" e from race_result_rows t
              where _rr_big(r.detail) is not null and t.rid = r.id and t.k = (select w->>'k' from x)
             union all
             select e from jsonb_array_elements(case when _rr_big(r.detail) is null then r.detail->'rows' else '[]'::jsonb end) e
              where e->>'k' = (select w->>'k' from x)),
       n as (select count(*) n,
                    count(*) filter (where e->>'g' <> '' and e->>'g' = (select w->>'g' from x)) ng,
                    count(*) filter (where e->>'ag' <> '' and e->>'ag' = (select w->>'ag' from x)) nag,
                    min(e->>'t') filter (where (e->>'r') = '1') first_t
               from e)
  select jsonb_build_object('link', l.id, 'status', l.status, 'legs', to_jsonb(l.legs), 'at', coalesce(l.decided_at, l.created_at),
           'result', jsonb_build_object('id', r.id, 'event', r.event, 'event_ar', r.event_ar, 'title', r.title,
                                        'title_ar', r.title_ar, 'date', r.event_date),
           'contest', _rr_contest(r.detail, (select w->>'k' from x)), 'row', (select w from x),
           'n', (select n from n), 'ng', (select ng from n), 'nag', (select nag from n), 'first_t', (select first_t from n));
$function$;

-- A big post's detail with the rows of these links in it (the board finds a linked row in the detail's rows).
create or replace function public._rr_detail_with(r public.race_results, p_cust text)
 returns jsonb
 language sql
 stable
 set search_path to 'public'
as $function$
  select case when _rr_big(r.detail) is null then r.detail
              else jsonb_set(r.detail, '{rows}', coalesce((
                     select jsonb_agg(t."row" order by t.pos nulls last, t.id) from race_result_rows t
                      where t.rid = r.id and t.id in (select l.row_id from race_result_links l
                                                        where l.result_id = r.id and (p_cust is null or l.customer_id = p_cust))), '[]'::jsonb)) end;
$function$;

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
    'mine', coalesce((
        select jsonb_agg(jsonb_build_object('link', l.id, 'row', l.row_id, 'legs', to_jsonb(l.legs), 'status', l.status) order by l.id)
          from race_result_links l where l.result_id = r.id and l.customer_id = v->>'id' and l.status in ('linked', 'claimed')), '[]'::jsonb)));
end $$;

-- A page of a big post's rows. p: k (the contest), q (a name's words, or a bib), g, ag, nat, sort (finish | name | bib |
-- nat | ag | g | t | ct | gt | p | a leg's key), dir (asc | desc), off, lim (200 at most), ids (these rows), fs (the rows
-- of this name, its folded words in order). Rows without the sorted value come last either way.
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
   where t.rid = p_rid and t.k = v_k and (v_g = '' or t.g = v_g) and (v_ag = '' or t.ag = v_ag) and (v_nat = '' or t.nat = v_nat);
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
                   where t.rid = p_rid and t.k = v_k and (v_g = '' or t.g = v_g) and (v_ag = '' or t.ag = v_ag) and (v_nat = '' or t.nat = v_nat)) q
           order by o offset v_off limit v_lim) s
    join race_result_rows t on t.rid = p_rid and t.id = s.id;
  return jsonb_build_object('ok', true, 'total', v_total, 'off', v_off, 'rows', v_rows);
end $$;
revoke all on function public.result_rows(bigint, text, text, jsonb) from public;
grant execute on function public.result_rows(bigint, text, text, jsonb) to anon, authenticated;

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
           'standings', r.standings, 'photo_url', r.photo, 'detail', _rr_detail_with(r, null), 'badge', r.badge_id);
end $function$;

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
                               else jsonb_array_length(r.detail->'rows') end,
             'links', (select count(*) from race_result_links l where l.result_id = r.id and l.status = 'linked'),
             'claims', (select count(*) from race_result_links l where l.result_id = r.id and l.status = 'claimed'))
           order by coalesce(r.published_at, r.created_at) desc, r.id desc) from race_results r), '[]'::jsonb);
end $function$;

-- Big posts: the rows whose name is an account's name (the same words, any order), nobody linked to them and the
-- account not on this post yet. Staff confirm each: nothing is linked here. [{row, customer, name, phone}]
create or replace function public.staff_result_suggest(p_rid bigint)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('community') then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('row', s."row", 'customer', s.cid, 'name', s.name, 'phone', s.phone) order by s.name, s.cid)
      from (select t."row", c.id cid, c.name, c.phone
              from (select c.id, c.name, c.phone, _rr_fsort(c.name) fs from customers c where c.merged_into is null) c
              join race_result_rows t on t.rid = p_rid and t.fs = c.fs
             where c.fs like '% %'
               and not exists (select 1 from race_result_links l where l.result_id = p_rid and (l.row_id = t.id or l.customer_id = c.id))
             order by c.name, c.id limit 500) s), '[]'::jsonb);
end $function$;
revoke all on function public.staff_result_suggest(bigint) from public, anon;
grant execute on function public.staff_result_suggest(bigint) to authenticated;

create or replace function public.staff_result_detail_save(p_rid bigint, p_detail jsonb, p_by text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v jsonb; n integer;
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if exists (select 1 from race_results r where r.id = p_rid and _rr_big(r.detail) is not null) then raise exception 'BIG'; end if;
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

revoke all on function public._rr_sec(text), public._rr_fold(text), public._rr_fsort(text), public._rr_big(jsonb),
  public._rr_detail_with(public.race_results, text) from public, anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261208230000', 'race_result_rows')
on conflict (version) do nothing;

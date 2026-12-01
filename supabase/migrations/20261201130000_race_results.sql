-- ============================================================================
-- Race results (the user, 2026-12-01: "Add a feature to share race/competition results Like announce race arabia or
-- victory lap results or masafat maybe as an announcement when they enter the website or login and they can find it
-- in other places too").
--
-- The user's picks the same day:
--   * a post holds the event's name, a title and a text (English, Arabic optional), the event's date, a photo or
--     poster, a link to the full results, and an optional list of places (place, name, category, time).
--   * FULL names in a post's list: the one more exception to "members see nobody" (2026-11-04), for results only.
--   * the pop-up is for signed-in riders only, once per account (race_result_seen), on the booking app and the website.
--   * results are also found under Account > Results, on a Community tab card, on the event's own booking (a post
--     names its sessions, session_ids) and on the website's results page.
--
--  1. race_results       one row per post; staff-only, read and written through the functions below.
--     race_result_seen   one row per account per post it was shown as a pop-up (or opened), so it never pops again.
--  2. For anyone (anon key; a rider adds id + session token, _cust_token_ok, to see members-only posts and the pop-up):
--     results_list, result_get, results_popup, result_seen.
--  3. For staff (People, _staff_mod('community')): staff_results, staff_result_get, staff_result_save,
--     staff_result_delete.
--
-- Rollback:
--   drop function if exists public.staff_result_delete(bigint), public.staff_result_save(jsonb), public.staff_result_get(bigint),
--     public.staff_results(), public.result_seen(text, text, bigint), public.results_popup(text, text),
--     public.result_get(bigint, text, text), public.results_list(text, text, integer), public._rr_card(public.race_results),
--     public._rr_viewer(text, text), public._rr_rows(jsonb), public._rr_stamp();
--   drop table if exists public.race_result_seen, public.race_results cascade;
--   delete from supabase_migrations.schema_migrations where version = '20261201130000';
-- Idempotent. Needs _cust_token_ok, _member_active (20261102200000) and _staff_mod.
-- ============================================================================

begin;

-- 1. tables ------------------------------------------------------------------------------------------------------
create table if not exists public.race_results (
  id           bigint generated always as identity primary key,
  event        text not null check (char_length(btrim(event)) between 1 and 120),
  event_ar     text check (event_ar is null or char_length(event_ar) <= 120),
  title        text not null check (char_length(btrim(title)) between 1 and 160),
  title_ar     text check (title_ar is null or char_length(title_ar) <= 160),
  body         text check (body is null or char_length(body) <= 3000),
  body_ar      text check (body_ar is null or char_length(body_ar) <= 3000),
  event_date   date,
  link         text check (link is null or (char_length(link) <= 500 and link ~ '^https://[^\s]+$')),
  photo        text check (photo is null or (octet_length(photo) <= 600000 and photo ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')),
  session_ids  text[] not null default '{}' check (cardinality(session_ids) <= 20),
  standings    jsonb not null default '[]'::jsonb check (jsonb_typeof(standings) = 'array' and jsonb_array_length(standings) <= 300),
  members_only boolean not null default false,
  popup        boolean not null default true,
  status       text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_by   text,
  updated_by   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists race_results_pub on public.race_results (published_at desc) where status = 'published';
alter table public.race_results enable row level security;
revoke all on public.race_results from public, anon, authenticated;

create table if not exists public.race_result_seen (
  customer_id text not null references public.customers(id) on delete cascade,
  result_id   bigint not null references public.race_results(id) on delete cascade,
  seen_at     timestamptz not null default now(),
  primary key (customer_id, result_id)
);
alter table public.race_result_seen enable row level security;
revoke all on public.race_result_seen from public, anon, authenticated;

-- updated_at on every write; published_at the first time it is published (kept through a later edit).
create or replace function public._rr_stamp()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  new.updated_at := now();
  if new.status = 'published' and new.published_at is null then new.published_at := now(); end if;
  return new;
end $function$;
drop trigger if exists race_results_stamp on public.race_results;
create trigger race_results_stamp before insert or update on public.race_results
  for each row execute function public._rr_stamp();

-- 2. helpers -----------------------------------------------------------------------------------------------------
-- The places as staff typed them, cleaned: {p, n, c, t} (place, name, category, time), each 80 characters at most,
-- rows with no name and no place dropped.
create or replace function public._rr_rows(p jsonb)
 returns jsonb
 language sql
 immutable
 set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
           'p', left(btrim(coalesce(r->>'p', '')), 20), 'n', left(btrim(coalesce(r->>'n', '')), 80),
           'c', left(btrim(coalesce(r->>'c', '')), 80), 't', left(btrim(coalesce(r->>'t', '')), 40)) order by o), '[]'::jsonb)
    from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) with ordinality x(r, o)
   where jsonb_typeof(r) = 'object' and (btrim(coalesce(r->>'n', '')) <> '' or btrim(coalesce(r->>'p', '')) <> '')
     and o <= 300;
$function$;

-- Who is asking: {id, member} for a good token, {id: null, member: false} otherwise (a visitor).
create or replace function public._rr_viewer(p_id text, p_token text)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when p_id is not null and p_token is not null and _cust_token_ok(p_id, p_token)
              then jsonb_build_object('id', p_id, 'member', _member_active(p_id))
              else jsonb_build_object('id', null, 'member', false) end;
$function$;

-- One post as a list shows it: no photo bytes (photo = whether there is one), no list of places (rows = how many).
create or replace function public._rr_card(r public.race_results)
 returns jsonb
 language sql
 stable
 set search_path to 'public'
as $function$
  select jsonb_build_object('id', r.id, 'event', r.event, 'event_ar', r.event_ar, 'title', r.title, 'title_ar', r.title_ar,
           'date', r.event_date, 'link', r.link, 'photo', r.photo is not null, 'sessions', to_jsonb(r.session_ids),
           'rows', jsonb_array_length(r.standings), 'members_only', r.members_only, 'published_at', r.published_at);
$function$;

-- 3. for riders and the public -------------------------------------------------------------------------------------
-- The published posts, newest first. A visitor (or a bad token) gets the posts for everyone; a member also gets the
-- members-only ones. {ok, items, signed_in}.
create or replace function public.results_list(p_id text default null, p_token text default null, p_limit integer default 30)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v jsonb := _rr_viewer(p_id, p_token); v_items jsonb;
begin
  select coalesce(jsonb_agg(_rr_card(r) order by r.published_at desc, r.id desc), '[]'::jsonb) into v_items
    from (select * from race_results r
           where r.status = 'published' and (not r.members_only or (v->>'member')::boolean)
           order by r.published_at desc, r.id desc
           limit greatest(1, least(coalesce(p_limit, 30), 100))) r;
  return jsonb_build_object('ok', true, 'items', v_items, 'signed_in', v->>'id' is not null);
end $function$;

-- One post whole: the text, the list of places and the photo. A members-only post answers 'members' to anyone else,
-- a draft or a missing post 'gone'. A signed-in rider who opens it has seen it (it will not pop up).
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
    'body', r.body, 'body_ar', r.body_ar, 'standings', r.standings, 'photo_url', r.photo));
end $function$;

-- What a signed-in rider's app asks once when it opens: the newest post meant to pop up, published in the last 14
-- days, that this account has not seen (whole, as result_get gives it, but not yet marked seen), every session that
-- has a post the rider may read (so the rider's booking of it shows Results), and the newest post the rider may read
-- (latest, the Community tab's card). A visitor gets {ok:false}.
create or replace function public.results_popup(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v jsonb := _rr_viewer(p_id, p_token); r race_results%rowtype; v_item jsonb; v_sess jsonb; v_last jsonb;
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
  return jsonb_build_object('ok', true, 'item', v_item, 'sessions', v_sess, 'latest', v_last);
end $function$;

-- The pop-up was shown (closed or opened): it never comes back to this account, on any device or the website.
create or replace function public.result_seen(p_id text, p_token text, p_rid bigint)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  if not exists (select 1 from race_results where id = p_rid) then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  insert into race_result_seen (customer_id, result_id) values (p_id, p_rid) on conflict do nothing;
  return jsonb_build_object('ok', true);
end $function$;

-- 4. for staff ---------------------------------------------------------------------------------------------------
-- Every post, drafts included, newest first, with how many accounts it reached (seen).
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
             'seen', (select count(*) from race_result_seen s where s.result_id = r.id))
           order by coalesce(r.published_at, r.created_at) desc, r.id desc) from race_results r), '[]'::jsonb);
end $function$;

-- One post whole, for the editor.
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
           'standings', r.standings, 'photo_url', r.photo);
end $function$;

-- Add (no id) or change a post; returns its id. p: event, event_ar, title, title_ar, body, body_ar, date, link,
-- photo (a data: URL; '' removes it; absent keeps it), sessions, standings, members_only, popup, status, by.
-- Refusals (P0001): EVENT, TITLE, LINK, PHOTO, DATE, GONE.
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
  v_sess text[];
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if v_event = '' or char_length(v_event) > 120 then raise exception 'EVENT'; end if;
  if v_title = '' or char_length(v_title) > 160 then raise exception 'TITLE'; end if;
  if v_link is not null and (char_length(v_link) > 500 or v_link !~ '^https://[^\s]+$') then raise exception 'LINK'; end if;
  if v_photo is not null and v_photo <> '' and (octet_length(v_photo) > 600000
     or v_photo !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$') then raise exception 'PHOTO'; end if;
  begin v_date := nullif(p->>'date', '')::date; exception when others then raise exception 'DATE'; end;
  select coalesce(array_agg(distinct btrim(s)) filter (where btrim(s) <> ''), '{}') into v_sess
    from jsonb_array_elements_text(case when jsonb_typeof(p->'sessions') = 'array' then p->'sessions' else '[]'::jsonb end) s;
  v_sess := v_sess[1:20];
  if v_id is null then
    insert into race_results (event, event_ar, title, title_ar, body, body_ar, event_date, link, photo, session_ids,
                              standings, members_only, popup, status, created_by, updated_by)
    values (v_event, nullif(btrim(coalesce(p->>'event_ar', '')), ''), v_title, nullif(btrim(coalesce(p->>'title_ar', '')), ''),
            nullif(btrim(coalesce(p->>'body', '')), ''), nullif(btrim(coalesce(p->>'body_ar', '')), ''), v_date, v_link,
            nullif(v_photo, ''), v_sess, _rr_rows(p->'standings'), coalesce((p->>'members_only')::boolean, false),
            coalesce((p->>'popup')::boolean, true), v_status, left(p->>'by', 80), left(p->>'by', 80))
    returning id into v_id;
  else
    update race_results r set event = v_event, event_ar = nullif(btrim(coalesce(p->>'event_ar', '')), ''), title = v_title,
           title_ar = nullif(btrim(coalesce(p->>'title_ar', '')), ''), body = nullif(btrim(coalesce(p->>'body', '')), ''),
           body_ar = nullif(btrim(coalesce(p->>'body_ar', '')), ''), event_date = v_date, link = v_link,
           photo = case when v_photo is null then r.photo else nullif(v_photo, '') end, session_ids = v_sess,
           standings = _rr_rows(p->'standings'), members_only = coalesce((p->>'members_only')::boolean, false),
           popup = coalesce((p->>'popup')::boolean, true), status = v_status, updated_by = left(p->>'by', 80)
     where r.id = v_id;
    if not found then raise exception 'GONE'; end if;
  end if;
  return v_id;
end $function$;

create or replace function public.staff_result_delete(p_rid bigint)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare n integer;
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  delete from race_results r where r.id = p_rid;
  get diagnostics n = row_count;
  return n;
end $function$;

-- 5. who may call what -----------------------------------------------------------------------------------------------
do $acl$
declare f text;
begin
  foreach f in array array['_rr_stamp()', '_rr_rows(jsonb)', '_rr_viewer(text, text)', '_rr_card(public.race_results)']
  loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['results_list(text, text, integer)', 'result_get(bigint, text, text)',
                           'results_popup(text, text)', 'result_seen(text, text, bigint)']
  loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array['staff_results()', 'staff_result_get(bigint)', 'staff_result_save(jsonb)', 'staff_result_delete(bigint)']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $acl$;

-- 6. checks ------------------------------------------------------------------------------------------------------
do $chk$
declare t text; f record;
begin
  foreach t in array array['race_results', 'race_result_seen'] loop
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception '% has no RLS', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select')
       or has_table_privilege('anon', 'public.' || t, 'insert') or has_table_privilege('authenticated', 'public.' || t, 'insert') then
      raise exception '% is open past its functions', t;
    end if;
  end loop;
  for f in select p.oid, p.proname, p.prosecdef, p.proconfig from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('results_list', 'result_get', 'results_popup', 'result_seen', 'staff_results',
                                'staff_result_get', 'staff_result_save', 'staff_result_delete', '_rr_viewer') loop
    if not exists (select 1 from unnest(coalesce(f.proconfig, '{}')) c where c like 'search_path=%') then
      raise exception '% has no search_path', f.proname;
    end if;
    if not f.prosecdef then raise exception '% is not SECURITY DEFINER', f.proname; end if;
    if f.proname like 'staff\_%' and has_function_privilege('anon', f.oid, 'execute') then raise exception '% is open to anon', f.proname; end if;
    if f.proname like 'result%' and not has_function_privilege('anon', f.oid, 'execute') then raise exception 'the pages cannot reach %', f.proname; end if;
    if f.proname = '_rr_viewer' and has_function_privilege('anon', f.oid, 'execute') then raise exception '_rr_viewer is callable from outside'; end if;
  end loop;
end $chk$;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201130000', 'race_results')
on conflict (version) do nothing;

commit;

-- Read-only check after applying (expect: 2 tables with RLS, 12 functions, ledger row race_results):
-- select (select count(*) from pg_class where relname in ('race_results', 'race_result_seen') and relrowsecurity) as tables_rls,
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
--          and (proname like 'result%' or proname like 'staff\_result%' or proname like '\_rr\_%')) as functions,
--        (select name from supabase_migrations.schema_migrations where version = '20261201130000') as ledger;

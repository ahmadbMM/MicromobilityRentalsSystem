-- ============================================================================
-- After a race: one pop-up for those who raced, a dot on Results for the rest (the owner's pick of 2026-12-25, card 53).
-- For PROD and STAGING. Needs the results (20261201130000), their links (20261207003000) and the badges; no other 20261227 file.
--
-- Before: a post marked "Pop up" opened by itself once for every signed-in rider, raced or not, for 14 days (results_popup); a medal
-- was shown on the Account page only, for three days, remembered by the phone; a linked result was a third pop-up.
--
-- What it adds
--  1. race_results.to_all (false): staff's "Show to everyone". Off, a post pops up only for those it concerns.
--  2. race_result_seen.opened ({}): how the account came to the post and when first: self (it opened by itself), pop (the button in that
--     pop-up), dot, menu (the Results tab with and without the dot), link, ride (a past booking), card (Community), mine (My results).
--     Rows from before stay {}: nobody knows how those were opened.
--  3. race_news_seen (customer_id, key, at): 'tab' = when the account last opened the Results tab, 'm:<slug>' = a race medal the app
--     works out from the bookings that was shown. A medal staff gave keeps its own customer_badges.seen_at. Closed to everyone but the
--     functions below; moved with an account that is joined to another; gone with the account.
--  4. customer_race_news(p_id, p_token): {ok, sessions, latest, race, dot}. `race` is the one thing to show now or null:
--       {why: result | post | medal | all, post, links, medal, rids, lids, slugs}
--     in this order, 30 days back: a result linked to the account and not shown; a post of a race the account finished a booking on, or
--     holds the medal of, or has a result in; a race medal not shown; a post for everyone. A post whose medal was already shown
--     does not pop up again (it gives the dot); a result linked later does, once. `dot`: a post meant to pop up, not opened and newer
--     than the last visit to Results.
--  5. customer_race_seen(p_id, p_token, p_rids, p_links, p_medals, p_tab): what was shown, so another phone does not show it again.
--  6. result_open(p_id, p_token, p_rid, p_how): the way the open post was reached. Only a row result_get already wrote.
--  results_popup, result_seen, result_link_seen and result_get are not touched: the app before this and the website go on as they are.
--
-- Changed in place, each piece found exactly once; md5 of prosrc it starts from, read 2026-12-25, both databases the same:
--   staff_result_save c35aba6824e3f5235a77f9ce41ea5179 (to_all; a save that does not name it keeps it)
--   staff_result_get  0999698f70c0e7befcf5df6eefb99be9 (to_all)
--   staff_results     a6c95d21d2d817a63be5b8bf875afd09 (to_all, opens: how many accounts per way)
--   _merge_more_spec  f6fc799098910ce339078391517b72ed (one row more; a file that added a row before is fine)
--   rider_read_batch  632fe2516e47f6629979455ccebdaa39 (customer_race_news goes with a rider's other first reads, as results_popup did)
--
-- Rollback: drop function customer_race_news(text, text), customer_race_seen(text, text, bigint[], bigint[], text[], boolean),
--   result_open(text, text, bigint, text); put the five functions' old pieces back (the reverse of the table in section 3); drop table
--   race_news_seen; the two columns may stay.
-- ============================================================================
begin;
set local lock_timeout = '5s';

do $pre$
declare f text;
begin
  foreach f in array array['public.results_popup(text,text)', 'public.result_get(bigint,text,text)', 'public._rr_viewer(text,text)', 'public._rr_card(race_results)',
                           'public._rr_link_card(race_result_links,race_results)', 'public._rr_row(jsonb,text)', 'public._accts_of(text)',
                           'public._cust_token_ok(text,text)', 'public._session_kind(text)', 'public.staff_result_save(jsonb)',
                           'public.staff_result_get(bigint)', 'public.staff_results()', 'public._merge_more_spec()', 'public.rider_read_batch(jsonb)'] loop
    if to_regprocedure(f) is null then raise exception '% is not in this database', f; end if;
  end loop;
end $pre$;

create temp table _xpar_before on commit drop as
  select p.proname::text as fn, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg, p.proacl::text as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname in ('staff_result_save', 'staff_result_get', 'staff_results', '_merge_more_spec', 'rider_read_batch');

-- ── 1. Columns and the table ────────────────────────────────────────────────────────────────────────────────────────
alter table public.race_results add column if not exists to_all boolean not null default false;
alter table public.race_result_seen add column if not exists opened jsonb not null default '{}'::jsonb;

create table if not exists public.race_news_seen (
  customer_id text not null references public.customers(id) on delete cascade,
  key text not null check (key ~ '^(tab|m:[a-z][a-z0-9_]{1,39})$'),
  at timestamptz not null default now(),
  primary key (customer_id, key)
);
alter table public.race_news_seen enable row level security;
revoke all on public.race_news_seen from public, anon, authenticated;

-- ── 2. The new functions ────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.customer_race_news(p_id text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $fn$
declare
  v jsonb := _rr_viewer(p_id, p_token);
  me text[]; mem boolean; since constant timestamptz := now() - interval '30 days';
  rode text[]; meds jsonb; v_tab timestamptz; v_why text; po race_results%rowtype; v_md jsonb; v_links jsonb; v_lids jsonb;
  v_post jsonb; v_race jsonb; v_sess jsonb; v_last jsonb; v_dot boolean;
begin
  if v->>'id' is null then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  me := _accts_of(p_id); mem := (v->>'member')::boolean;

  -- the sessions with a finished booking (a bike or an own bike still marked out on a day that is over counts as finished)
  select coalesce(array_agg(distinct q.session_id), '{}') into rode
    from queue_entries q
   where q.customer_id = any(me)
     and (q.status = 'done' or (q.status = 'active' and left(q.session_date, 10) < to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD')));

  -- the race medals the account holds: given by staff, or worked out from a finished race of that kind
  select coalesce(jsonb_agg(to_jsonb(m) order by m.at desc), '[]'::jsonb) into meds from (
    select b.id as bid, b.slug, b.icon, b.color, b.name, b.name_ar, b.system, true as given, max(cb.note) as note, min(cb.awarded_at) as at,
           bool_or(cb.seen_at is not null) as seen, '{}'::text[] as sess
      from customer_badges cb join badges b on b.id = cb.badge_id
     where cb.customer_id = any(me)
       and (b.slug in ('t100', 't50', 't25', 'kaust_triathlon')
            or exists (select 1 from race_results x where x.badge_id = b.id and x.status = 'published'))
     group by b.id
    union all
    select b.id, b.slug, b.icon, b.color, b.name, b.name_ar, b.system, false, null, k.at,
           exists (select 1 from race_news_seen n where n.customer_id = any(me) and n.key = 'm:' || b.slug), k.sess
      from (select x.slug, min((left(s.session_date, 10) || ' 00:00+03')::timestamptz) as at, array_agg(s.id) as sess
              from sessions s
              join (values ('defe5k', 'defe_5k'), ('rm10k', 'rm_buildup'), ('vlap', 'victory_lap')) x(kind, slug) on s.ride_kind = x.kind
             where s.id = any(rode) and s.session_date ~ '^\d{4}-\d\d-\d\d'
             group by x.slug) k
      join badges b on b.slug = k.slug
     where not exists (select 1 from customer_badges cb where cb.badge_id = b.id and cb.customer_id = any(me))) m;

  -- a. a result linked to the account and not shown yet
  select x.* into po
    from race_result_links l join race_results x on x.id = l.result_id
   where l.customer_id = any(me) and l.status = 'linked' and l.seen_at is null and coalesce(l.decided_at, l.created_at) > since
     and x.status = 'published' and x.detail is not null and _rr_row(x.detail, l.row_id) is not null
   order by coalesce(l.decided_at, l.created_at) desc, l.id desc limit 1;
  if found then v_why := 'result'; end if;

  -- b. a post of a race that is theirs
  if v_why is null then
    select x.* into po from race_results x
     where x.status = 'published' and x.popup and x.published_at > since and (not x.members_only or mem)
       and not exists (select 1 from race_result_seen s where s.customer_id = any(me) and s.result_id = x.id)
       and (x.session_ids && rode
            or exists (select 1 from jsonb_array_elements(meds) m where m->>'bid' = x.badge_id)
            or exists (select 1 from race_result_links l where l.result_id = x.id and l.customer_id = any(me) and l.status = 'linked'))
       and not exists (select 1 from jsonb_array_elements(meds) m
                        where (m->>'seen')::boolean
                          and (m->>'bid' = x.badge_id or exists (select 1 from jsonb_array_elements_text(m->'sess') t where t = any(x.session_ids))))
     order by x.published_at desc, x.id desc limit 1;
    if found then v_why := 'post'; end if;
  end if;

  -- c. a race medal not shown yet, with the race's own post when there is one
  if v_why is null then
    select m into v_md from jsonb_array_elements(meds) m
     where not (m->>'seen')::boolean and (m->>'at')::timestamptz > since
     order by (m->>'at')::timestamptz desc limit 1;
    if v_md is not null then
      v_why := 'medal';
      select x.* into po from race_results x
       where x.status = 'published' and (not x.members_only or mem)
         and (x.badge_id = v_md->>'bid' or exists (select 1 from jsonb_array_elements_text(v_md->'sess') t where t = any(x.session_ids)))
       order by x.published_at desc, x.id desc limit 1;
    end if;
  end if;

  -- d. a post staff show to everyone
  if v_why is null then
    select x.* into po from race_results x
     where x.status = 'published' and x.popup and x.to_all and x.published_at > since and (not x.members_only or mem)
       and not x.session_ids && rode
       and not exists (select 1 from jsonb_array_elements(meds) m where m->>'bid' = x.badge_id)
       and not exists (select 1 from race_result_seen s where s.customer_id = any(me) and s.result_id = x.id)
     order by x.published_at desc, x.id desc limit 1;
    if found then v_why := 'all'; end if;
  end if;

  if v_why is not null then
    if po.id is not null then
      v_post := _rr_card(po);
      if v_why = 'all' then
        v_post := v_post || jsonb_build_object('body', po.body, 'body_ar', po.body_ar, 'standings', po.standings, 'photo_url', po.photo);
      else
        if v_md is null then
          select m into v_md from jsonb_array_elements(meds) m
           where m->>'bid' = po.badge_id or exists (select 1 from jsonb_array_elements_text(m->'sess') t where t = any(po.session_ids))
           limit 1;
        end if;
        if po.detail is not null then
          select jsonb_agg(_rr_link_card(l, po) order by l.id), jsonb_agg(l.id) into v_links, v_lids
            from race_result_links l
           where l.result_id = po.id and l.customer_id = any(me) and l.status = 'linked' and _rr_row(po.detail, l.row_id) is not null;
        end if;
      end if;
    end if;
    v_race := jsonb_build_object('why', v_why, 'post', v_post, 'links', coalesce(v_links, '[]'::jsonb), 'medal', v_md - 'bid' - 'sess' - 'seen',
                'rids', case when po.id is null then '[]'::jsonb else jsonb_build_array(po.id) end, 'lids', coalesce(v_lids, '[]'::jsonb),
                'slugs', case when v_md is null then '[]'::jsonb else jsonb_build_array(v_md->>'slug') end);
  end if;

  select max(n.at) into v_tab from race_news_seen n where n.customer_id = any(me) and n.key = 'tab';
  select exists (select 1 from race_results x
                  where x.status = 'published' and x.popup and x.published_at > since and (v_tab is null or x.published_at > v_tab)
                    and (not x.members_only or mem) and x.id is distinct from (case when v_why is not null then po.id end)
                    and not exists (select 1 from race_result_seen s where s.customer_id = any(me) and s.result_id = x.id)) into v_dot;

  -- as results_popup hands them: the sessions with a post, and the newest post
  select coalesce(jsonb_object_agg(s, x.id), '{}'::jsonb) into v_sess
    from (select distinct on (s) s, x.id from race_results x, unnest(x.session_ids) s
           where x.status = 'published' and (not x.members_only or mem)
           order by s, x.published_at desc, x.id desc) x;
  select _rr_card(x) into v_last from race_results x
   where x.status = 'published' and (not x.members_only or mem) order by x.published_at desc, x.id desc limit 1;

  return jsonb_build_object('ok', true, 'sessions', v_sess, 'latest', v_last, 'race', v_race, 'dot', v_dot);
end $fn$;

create or replace function public.customer_race_seen(p_id text, p_token text, p_rids bigint[] default null, p_links bigint[] default null,
                                                     p_medals text[] default null, p_tab boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare me text[];
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  me := _accts_of(p_id);
  insert into race_result_seen as s (customer_id, result_id, opened)
    select p_id, x.id, jsonb_build_object('self', now()) from race_results x
     where x.id = any(p_rids[1:5]) and x.status = 'published' and (not x.members_only or _member_active(p_id))
    on conflict (customer_id, result_id) do update set opened = excluded.opened || s.opened;
  update race_result_links l set seen_at = now()
   where l.id = any(p_links[1:10]) and l.customer_id = any(me) and l.status = 'linked' and l.seen_at is null;
  update customer_badges cb set seen_at = now() from badges b
   where b.id = cb.badge_id and b.slug = any(p_medals[1:5]) and cb.customer_id = any(me) and cb.seen_at is null;
  insert into race_news_seen (customer_id, key)
    select p_id, 'm:' || m from unnest(array['defe_5k', 'rm_buildup', 'victory_lap']) m where m = any(p_medals[1:5])
    on conflict do nothing;
  if p_tab is true then
    insert into race_news_seen (customer_id, key) values (p_id, 'tab') on conflict (customer_id, key) do update set at = now();
  end if;
  return jsonb_build_object('ok', true);
end $fn$;

create or replace function public.result_open(p_id text, p_token text, p_rid bigint, p_how text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  if p_how is null or p_how not in ('pop', 'dot', 'menu', 'link', 'ride', 'card', 'mine') then return jsonb_build_object('ok', false, 'error', 'how'); end if;
  update race_result_seen s set opened = jsonb_build_object(p_how, now()) || s.opened
   where s.customer_id = p_id and s.result_id = p_rid and not s.opened ? p_how;
  return jsonb_build_object('ok', true);
end $fn$;

revoke all on function public.customer_race_news(text, text) from public, anon, authenticated;
revoke all on function public.customer_race_seen(text, text, bigint[], bigint[], text[], boolean) from public, anon, authenticated;
revoke all on function public.result_open(text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.customer_race_news(text, text) to anon, authenticated;
grant execute on function public.customer_race_seen(text, text, bigint[], bigint[], text[], boolean) to anon, authenticated;
grant execute on function public.result_open(text, text, bigint, text) to anon, authenticated;

-- ── 3. The five live functions, piece by piece ──────────────────────────────────────────────────────────────────────
do $patch$
declare r record; d text; n int; skip text := '';
begin
  for r in select * from (values
    (1, 'public.staff_result_save(jsonb)', 'c35aba6824e3f5235a77f9ce41ea5179', 'to_all',
        'standings, members_only, popup, status, badge_id, created_by, updated_by)', 'standings, members_only, popup, to_all, status, badge_id, created_by, updated_by)'),
    (2, 'public.staff_result_save(jsonb)', '', '',
        'coalesce((p->>''popup'')::boolean, true), v_status, v_badge,', 'coalesce((p->>''popup'')::boolean, true), coalesce((p->>''to_all'')::boolean, false), v_status, v_badge,'),
    (3, 'public.staff_result_save(jsonb)', '', '',
        'popup = coalesce((p->>''popup'')::boolean, true), status = v_status,',
        'popup = coalesce((p->>''popup'')::boolean, true), to_all = coalesce((p->>''to_all'')::boolean, r.to_all), status = v_status,'),
    (4, 'public.staff_result_get(bigint)', '0999698f70c0e7befcf5df6eefb99be9', 'to_all',
        '''popup'', r.popup, ''body''', '''popup'', r.popup, ''to_all'', r.to_all, ''body'''),
    (5, 'public.staff_results()', 'a6c95d21d2d817a63be5b8bf875afd09', 'to_all',
        '''seen'', (select count(*) from race_result_seen s where s.result_id = r.id),',
        '''seen'', (select count(*) from race_result_seen s where s.result_id = r.id), ''to_all'', r.to_all,
             ''opens'', (select coalesce(jsonb_object_agg(o.k, o.n), ''{}''::jsonb) from (select k, count(*) n from race_result_seen s, jsonb_object_keys(s.opened) k
                          where s.result_id = r.id group by k) o),'),
    (6, 'public._merge_more_spec()', 'f6fc799098910ce339078391517b72ed', 'race_news_seen',
        E'\n  ) v(ord, t, c, keys, uniq, cond)',
        format(E',\n    (%s, ''race_news_seen'',   ''customer_id'', ''{key}''::text[],                   ''{key}''::text[],                   null)\n  ) v(ord, t, c, keys, uniq, cond)',
               (select max(s.ord) + 1 from public._merge_more_spec() s))),
    (7, 'public.rider_read_batch(jsonb)', '632fe2516e47f6629979455ccebdaa39', 'customer_race_news', '''results_popup'',', '''results_popup'', ''customer_race_news'',')
  ) v(i, f, h, mark, old, new) order by i loop
    d := pg_get_functiondef(r.f::regprocedure);
    if r.mark <> '' then
      if d ~ r.mark then skip := r.f; raise notice '% has it already', r.f; continue; end if;
      if (select md5(prosrc) from pg_proc where oid = r.f::regprocedure) <> r.h then
        raise notice '% is not the text of 2026-12-25: the pieces are still looked for one by one', r.f;
      end if;
    end if;
    continue when skip = r.f;
    n := (length(d) - length(replace(d, r.old, ''))) / length(r.old);
    if n <> 1 then raise exception '%: piece % found % times, not once', r.f, r.i, n; end if;
    execute replace(d, r.old, r.new);
  end loop;
end $patch$;

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare b record; f text;
begin
  if (select count(*) from _xpar_before) <> 5 then raise exception 'the five functions were not each found once before the change'; end if;
  for b in select * from _xpar_before loop
    if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = b.fn) <> 1
       or not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = b.fn and p.proowner = b.proowner
                        and p.prosecdef = b.prosecdef and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg
                        and p.proacl::text is not distinct from b.acl) then
      raise exception '% changed its owner, its rights or its attributes', b.fn;
    end if;
  end loop;
  foreach f in array array['public.customer_race_news(text,text)', 'public.customer_race_seen(text,text,bigint[],bigint[],text[],boolean)',
                           'public.result_open(text,text,bigint,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef and 'search_path=public' = any(coalesce(p.proconfig, '{}'))) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if not has_function_privilege('anon', f, 'execute') or not has_function_privilege('authenticated', f, 'execute') then raise exception '%: riders cannot call it', f; end if;
  end loop;
  if has_table_privilege('anon', 'public.race_news_seen', 'select') or has_table_privilege('authenticated', 'public.race_news_seen', 'select')
     or not (select relrowsecurity from pg_class where oid = 'public.race_news_seen'::regclass) then raise exception 'race_news_seen is open'; end if;
  if (select count(*) from _merge_more_spec() s where s.t = 'race_news_seen') <> 1
     or (select count(*) <> count(distinct s.ord) from _merge_more_spec() s) then raise exception 'the merge list is not right'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227180000', 'xp25_after_race')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

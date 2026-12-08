/* Results section (2026-12-08). The user: "search for the best way to visualize and display community leaderboard i
   want it to have a page the same way results have, in my account page change results to show only personal results
   that the account owner did and add a new result section in the app and website". Their picks (design page
   VaLRvzUGygNwweJvqVa5nX): a Results section for everyone signed in, holding Races and Leaderboards; the leaderboard as
   top 10 + the riders around you + search, your place pinned with what it takes to pass the next rider; an age-group
   filter, a Most rides board (this month / this year), a Saturday streak board and arrows for places moved since the
   week began; My results with your place on each board; the section for SIGNED-IN accounts only.

   - Sign-in only, in the functions: results_list, result_get and distance_board answer {ok:false, error:'signin'} without
     a valid account token (results_popup and my_results already did).
   - results_list cards carry `mine` (the account has a linked or claimed row on the post).
   - distance_board gains p_age (u30, 30s, 40s, 50p by birth_date) and p_q (find a rider by a word of the name), three boards
     (rides_month, rides_year: finished bike sessions counted as _lr_rides counts them; streak: Saturday rides in a row up to
     the last Saturday held) and returns rows (the first 50, as before), near (5 above and 5 below the account when it
     sits past the top 10), hits (search, 20 at most), me {r, v, n, next, pr} and every row's pr (its place at the start
     of the week; not with an age filter or 'all'). `v` is the board's figure (km, rides or Saturdays); `km` stays on the
     four distance boards for the clients already out there.
   - lr_board_snap: each board's places per gender, taken every Sunday 00:05 Riyadh (cron mm-lr-snap) and now; 10 weeks kept.
   - my_board_places: the account's place and figure on every board, its own gender's.
   No count of riders goes out anywhere (the owner's rule). */

begin;

/* -- an age band from customers.birth_date (YYYY-MM-DD text) ---------------------------------------------------------- */
create or replace function public._lr_age_band(p_bd text)
returns text language plpgsql stable set search_path = public as $$
declare a int;
begin
  if p_bd is null or p_bd !~ '^\d{4}-\d{2}-\d{2}' then return null; end if;
  a := date_part('year', age(_ksa_today(), left(p_bd, 10)::date))::int;
  return case when a < 30 then 'u30' when a < 40 then '30s' when a < 50 then '40s' else '50p' end;
exception when others then
  return null;
end $$;
revoke all on function public._lr_age_band(text) from public, anon, authenticated;

/* -- every board, one figure per account: the four distance boards as _lr_board gives them, plus the three new -------- */
create or replace function public._lr_board2(p_board text)
returns table(cid text, v numeric, d date, gender text, bd text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := _ksa_today();
  v_m date := date_trunc('month', _ksa_today())::date;
  v_y date := date_trunc('year', _ksa_today())::date;
begin
  if p_board in ('longest', 'month', 'lifetime', 'year') then
    return query select x.cid, x.km, x.d, x.gender, c.birth_date from _lr_board(p_board) x join customers c on c.id = x.cid;
    return;
  end if;
  return query
  with s as (
    select rr.cid, count(*)::numeric as v, max(rr.d) as d
      from _lr_rides() rr
     where p_board in ('rides_month', 'rides_year') and rr.src = 'session' and rr.d <= v_today
       and rr.d >= case when p_board = 'rides_month' then v_m else v_y end
     group by rr.cid),
  held as (
    select distinct left(se.session_date, 10)::date as d
      from sessions se join queue_entries q on q.session_id = se.id
     where p_board = 'streak' and se.ride_kind = 'saturday' and q.status = 'done'
       and left(se.session_date, 10) ~ '^\d{4}-\d{2}-\d{2}$' and left(se.session_date, 10)::date <= v_today),
  h as (select held.d, row_number() over (order by held.d desc) as i from held),
  att as (
    select distinct coalesce(c.merged_into, c.id) as cid, left(se.session_date, 10)::date as d
      from queue_entries q join sessions se on se.id = q.session_id join customers c on c.id = q.customer_id
     where p_board = 'streak' and se.ride_kind = 'saturday' and q.status = 'done'
       and left(se.session_date, 10) ~ '^\d{4}-\d{2}-\d{2}$'),
  m as (select att.cid, h.i, h.d from att join h on h.d = att.d),
  g as (select m.cid, m.d, m.i - row_number() over (partition by m.cid order by m.i) as grp from m),
  st as (select g.cid, count(*)::numeric as v, max(g.d) as d from g where g.grp = 0 group by g.cid),
  a as (select * from s union all select * from st)
  select a.cid, a.v, a.d, c.gender, c.birth_date
    from a join customers c on c.id = a.cid
   where a.v > 0 and c.merged_into is null and c.archived_at is null and c.deletion_requested_at is null
     and c.gender in ('male', 'female')
     and _member_active(a.cid);
end $$;
revoke all on function public._lr_board2(text) from public, anon, authenticated;

/* -- the week's starting places --------------------------------------------------------------------------------------- */
create table if not exists public.lr_board_snap (
  wk date not null,
  board text not null,
  gender text not null,
  cid text not null,
  r int not null,
  primary key (wk, board, gender, cid)
);
alter table public.lr_board_snap enable row level security;
revoke all on public.lr_board_snap from public, anon, authenticated;

create or replace function public._lr_snap()
returns void language plpgsql security definer set search_path = public as $$
declare v_wk date := _ksa_today(); b text;
begin
  foreach b in array array['longest', 'month', 'lifetime', 'year', 'rides_month', 'rides_year', 'streak'] loop
    insert into lr_board_snap (wk, board, gender, cid, r)
    select v_wk, b, x.gender, x.cid, rank() over (partition by x.gender order by x.v desc)
      from _lr_board2(b) x
    on conflict do nothing;
  end loop;
  delete from lr_board_snap where wk < v_wk - 70;
end $$;
revoke all on function public._lr_snap() from public, anon, authenticated;

/* -- the board riders see ---------------------------------------------------------------------------------------------- */
drop function if exists public.distance_board(text, text, text, text);
create or replace function public.distance_board(p_board text default 'longest', p_gender text default 'male',
                                                 p_id text default null, p_token text default null,
                                                 p_age text default null, p_q text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_b text := case when p_board in ('longest', 'month', 'lifetime', 'year', 'rides_month', 'rides_year', 'streak')
                   then p_board else 'longest' end;
  v_g text := case when p_gender in ('female', 'all') then p_gender else 'male' end;
  v_a text := case when p_age in ('u30', '30s', '40s', '50p') then p_age end;
  v_q text := nullif(btrim(regexp_replace(regexp_replace(lower(coalesce(p_q, '')), '[%\\]+', '', 'g'), '[-_\s]+', ' ', 'g')), '');
  v_km boolean := p_board in ('longest', 'month', 'lifetime', 'year') or p_board is null;
  v_me text; v_wk date; v_rows jsonb; v_near jsonb; v_hits jsonb; v_mine jsonb; c record;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'signin');
  end if;
  v_me := coalesce((select merged_into from customers where id = p_id), p_id);
  if v_a is null and v_g <> 'all' then
    select max(s.wk) into v_wk from lr_board_snap s where s.board = v_b;
  end if;
  if v_q is not null and length(v_q) < 2 then v_q := null; end if;

  with b as (
    select x.cid, x.v, x.d from _lr_board2(v_b) x
     where (v_g = 'all' or x.gender = v_g) and (v_a is null or _lr_age_band(x.bd) = v_a)),
  o as (select b.*, rank() over (order by b.v desc) as r, row_number() over (order by b.v desc, b.d, b.cid) as n from b),
  me as (select o.n, o.r, o.v from o where o.cid = v_me),
  j as (
    select o.n, o.r, o.v, o.cid,
           nullif(btrim(regexp_replace(coalesce(cu.name, ''), '[-_\s]+', ' ', 'g')), '') as nm,
           case when v_wk is not null then
             (select s.r from lr_board_snap s where s.wk = v_wk and s.board = v_b and s.gender = v_g and s.cid = o.cid) end as pr
      from o join customers cu on cu.id = o.cid),
  z as (
    select j.n, j.nm, j.cid,
           jsonb_build_object('r', j.r, 'v', j.v, 'km', case when v_km then j.v end, 'name', j.nm, 'mine', j.cid = v_me,
             'pr', j.pr,
             'medal', case when v_b = 'longest' then
                        (select case cb.badge_id when 'bd_lr_gold' then 1 when 'bd_lr_silver' then 2 else 3 end
                           from customer_badges cb
                          where cb.customer_id = j.cid and cb.badge_id in ('bd_lr_gold', 'bd_lr_silver', 'bd_lr_bronze')
                          limit 1) end) as obj
      from j)
  select coalesce(jsonb_agg(z.obj order by z.n) filter (where z.n <= 50), '[]'::jsonb),
         coalesce(jsonb_agg(z.obj order by z.n) filter (where z.n > 10 and abs(z.n - (select me.n from me)) <= 5), '[]'::jsonb),
         coalesce(jsonb_agg(z.obj order by z.n) filter (where v_q is not null and (' ' || lower(coalesce(z.nm, ''))) like '% ' || v_q || '%'), '[]'::jsonb),
         (select jsonb_build_object('r', me.r, 'v', me.v, 'km', case when v_km then me.v end, 'n', me.n,
                   'next', (select min(o.v) - me.v from o where o.v > me.v),
                   'pr', (select j.pr from j where j.cid = v_me))
            from me)
    into v_rows, v_near, v_hits, v_mine
    from z;

  if jsonb_array_length(v_hits) > 20 then
    select jsonb_agg(e) into v_hits from (select e from jsonb_array_elements(v_hits) e limit 20) t;
  end if;

  select * into c from customers where id = v_me;
  return jsonb_build_object('ok', true, 'board', v_b, 'gender', v_g, 'age', v_a,
    'unit', case when v_km then 'km' when v_b = 'streak' then 'sat' else 'rides' end,
    'rows', v_rows, 'near', v_near, 'hits', case when v_q is null then null else v_hits end, 'wk', v_wk,
    'me', coalesce(v_mine, '{}'::jsonb) || jsonb_build_object('public', coalesce(c.board_public, false),
            'member', _member_active(v_me), 'gender', c.gender, 'age', _lr_age_band(c.birth_date)));
end $$;
revoke all on function public.distance_board(text, text, text, text, text, text) from public;
grant execute on function public.distance_board(text, text, text, text, text, text) to anon, authenticated;

/* -- the account's place on every board (My results) ------------------------------------------------------------------- */
create or replace function public.my_board_places(p_id text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_me text; v_g text; b text; v_out jsonb := '[]'::jsonb; x record;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'signin');
  end if;
  v_me := coalesce((select merged_into from customers where id = p_id), p_id);
  select gender into v_g from customers where id = v_me;
  if v_g not in ('male', 'female') or not _member_active(v_me) then
    return jsonb_build_object('ok', true, 'gender', v_g, 'member', _member_active(v_me), 'places', '[]'::jsonb);
  end if;
  foreach b in array array['longest', 'month', 'year', 'lifetime', 'rides_month', 'rides_year', 'streak'] loop
    select o.r, o.v into x
      from (select y.cid, y.v, rank() over (order by y.v desc) as r from _lr_board2(b) y where y.gender = v_g) o
     where o.cid = v_me;
    if found then
      v_out := v_out || jsonb_build_array(jsonb_build_object('board', b, 'r', x.r, 'v', x.v,
                 'unit', case when b in ('longest', 'month', 'lifetime', 'year') then 'km' when b = 'streak' then 'sat' else 'rides' end));
    end if;
  end loop;
  return jsonb_build_object('ok', true, 'gender', v_g, 'member', true, 'places', v_out);
end $$;
revoke all on function public.my_board_places(text, text) from public;
grant execute on function public.my_board_places(text, text) to anon, authenticated;

/* -- race results for signed-in accounts only; a card says whether the account ran it --------------------------------- */
create or replace function public.results_list(p_id text default null, p_token text default null, p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb := _rr_viewer(p_id, p_token); v_items jsonb;
begin
  if v->>'id' is null then return jsonb_build_object('ok', false, 'error', 'signin'); end if;
  select coalesce(jsonb_agg(_rr_card(r) || jsonb_build_object('mine', exists (
             select 1 from race_result_links l
              where l.result_id = r.id and l.customer_id = v->>'id' and l.status in ('linked', 'claimed')))
           order by r.published_at desc, r.id desc), '[]'::jsonb) into v_items
    from (select * from race_results r
           where r.status = 'published' and (not r.members_only or (v->>'member')::boolean)
           order by r.published_at desc, r.id desc
           limit greatest(1, least(coalesce(p_limit, 30), 100))) r;
  return jsonb_build_object('ok', true, 'items', v_items, 'signed_in', true);
end $$;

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
    'body', r.body, 'body_ar', r.body_ar, 'standings', r.standings, 'photo_url', r.photo, 'detail', r.detail,
    'mine', coalesce((
        select jsonb_agg(jsonb_build_object('link', l.id, 'row', l.row_id, 'legs', to_jsonb(l.legs), 'status', l.status) order by l.id)
          from race_result_links l where l.result_id = r.id and l.customer_id = v->>'id' and l.status in ('linked', 'claimed')), '[]'::jsonb)));
end $$;

/* -- the weekly snapshot, and the first one now ------------------------------------------------------------------------ */
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mm-lr-snap';
    perform cron.schedule('mm-lr-snap', '5 21 * * 6', $j$select public._lr_snap()$j$);
  end if;
end $cron$;

select public._lr_snap();

do $chk$
begin
  if has_function_privilege('anon', 'public._lr_board2(text)', 'execute') or has_function_privilege('anon', 'public._lr_snap()', 'execute') then
    raise exception 'an inner leaderboard function is open to anon';
  end if;
  if has_table_privilege('anon', 'public.lr_board_snap', 'select') or has_table_privilege('authenticated', 'public.lr_board_snap', 'select') then
    raise exception 'lr_board_snap is readable';
  end if;
  if (public.distance_board('longest', 'male', null, null)) ->> 'error' is distinct from 'signin' then
    raise exception 'distance_board answers a signed-out caller';
  end if;
  if (public.results_list(null, null, 5)) ->> 'error' is distinct from 'signin' then
    raise exception 'results_list answers a signed-out caller';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261208160000', 'results_section')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read only; expect 4, 1, signin, signin, signin, snap rows > 0, results_section):
-- select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
--          and proname in ('_lr_age_band', '_lr_board2', '_lr_snap', 'my_board_places')) as new_functions,
--        (select count(*) from cron.job where jobname = 'mm-lr-snap') as snap_timer,
--        public.distance_board('streak', 'male', null, null) ->> 'error' as board_signed_out,
--        public.results_list(null, null, 5) ->> 'error' as list_signed_out,
--        public.result_get(1, null, null) ->> 'error' as post_signed_out,
--        (select count(*) from public.lr_board_snap) as snap_rows,
--        (select name from supabase_migrations.schema_migrations where version = '20261208160000') as ledger;

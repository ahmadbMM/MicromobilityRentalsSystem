-- ============================================================================
-- What each night cost, where new riders come from, and what a setting was before (2026-12-31). For PROD and STAGING.
--
--  1. session_costs: what a night cost, one row each time an admin writes an amount; the newest row of a night and a kind is
--     what stands, so nothing is lost when an amount is corrected (an empty amount takes it back). Admins only, to read and to
--     write; the kinds are the business setting cost_kinds. staff_night_costs reads them with the crew's pay, worked out from
--     the part-timers' logged hours at the rate each was logged with. Somebody with no rate is named, never counted as 0;
--     a volunteer's hours are not pay. staff_night_cost_set writes one amount; the Log says that it changed, not how much.
--  2. source_links: a name for each link, poster or QR code that is given out. customer_sources: the one link a new account came
--     from, and when: no address, no device, nothing else. customer_came_from writes it, for an account made within the last
--     two hours, once; a word that is no link of ours is ignored. staff_source_links and staff_source_link_set are the admins'.
--  3. staff_set_biz and staff_set_ride_price say in the Log what the value was before. Numbers, on or off, times and dates only:
--     a text, a list or a name is logged by its setting's name alone, as until now. A save that changed nothing writes no line.
--     The change history also keeps the night checklists, the session templates and how often bikes are serviced.
--
-- No row that exists is changed. Runs twice without harm. The app works before it runs.
-- Rollback: put back staff_set_biz (20261227145000 and after) and staff_set_ride_price (20261009161000) as they were, and the
-- trigger's two keys ('biz', 'views'); drop the five new functions. Keep the three tables: they hold what admins wrote.
-- ============================================================================
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main
begin;
set local lock_timeout = '5s';

-- ── 1. What a night cost ────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.session_costs (
  id bigint generated always as identity primary key,
  session_id text not null,
  kind text not null check (length(btrim(kind)) between 1 and 60),
  amount numeric(10, 2) check (amount is null or (amount >= 0 and amount <= 1000000)),
  by_id uuid,
  by_name text,
  at timestamptz not null default now()
);
create index if not exists session_costs_night on public.session_costs (session_id, kind, id desc);
alter table public.session_costs enable row level security;
revoke all on public.session_costs from public, anon, authenticated;
grant select on public.session_costs to authenticated;
drop policy if exists "session_costs admin read" on public.session_costs;
create policy "session_costs admin read" on public.session_costs for select to authenticated using ((select public.is_admin()));

create or replace function public.staff_night_costs(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
declare v jsonb;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 800 then raise exception 'BAD_RANGE' using errcode = '22023'; end if;
  with n as (
    select s.id from sessions s
     where s.status is distinct from 'deleted'
       and left(coalesce(nullif(s.session_date::text, ''), s.id), 10) between p_from::text and p_to::text
  ), c as (
    select distinct on (x.session_id, x.kind) x.session_id, x.kind, x.amount, x.by_name, x.at
      from session_costs x join n on n.id = x.session_id order by x.session_id, x.kind, x.id desc
  ), h as (
    select sh.session_id, sh.work_date, sh.hours, sh.amount, sh.rate, p.name,
           sh.rate = 0 and p.category = 'volunteer' as free
      from part_timer_shifts sh join part_timers p on p.user_id = sh.part_timer_id
     where sh.session_id in (select id from n) or (sh.session_id is null and sh.work_date between p_from and p_to)
  )
  select jsonb_build_object('ok', true,
    'costs', coalesce((select jsonb_agg(jsonb_build_object('s', session_id, 'k', kind, 'a', amount, 'by', by_name, 'at', at) order by session_id, kind)
                         from c where amount is not null), '[]'::jsonb),
    'crew', coalesce((select jsonb_agg(to_jsonb(g)) from (
        select session_id as s, sum(hours) filter (where not free) as h, coalesce(sum(amount) filter (where rate > 0), 0) as pay,
               coalesce(jsonb_agg(distinct name) filter (where rate = 0 and not free), '[]'::jsonb) as norate
          from h where session_id is not null group by session_id having bool_or(not free) order by session_id) g), '[]'::jsonb),
    'loose', (select jsonb_build_object('h', coalesce(sum(hours) filter (where not free), 0), 'pay', coalesce(sum(amount) filter (where rate > 0), 0))
                from h where session_id is null)) into v;
  return v;
end $fn$;
revoke all on function public.staff_night_costs(date, date) from public, anon, authenticated;
grant execute on function public.staff_night_costs(date, date) to authenticated;

create or replace function public.staff_night_cost_set(p_session text, p_kind text, p_amount numeric)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare v_kind text := btrim(coalesce(p_kind, '')); v_was numeric; v_name text; v_has boolean;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if length(v_kind) not between 1 and 60 or v_kind ~ '[[:cntrl:]]' then raise exception 'BAD_KIND' using errcode = '22023'; end if;
  if p_amount is not null and (p_amount = 'NaN'::numeric or p_amount < 0 or p_amount > 1000000) then raise exception 'BAD_AMOUNT' using errcode = '22023'; end if;
  if not exists (select 1 from sessions where id = p_session and status is distinct from 'deleted') then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('night_cost:' || p_session || ':' || v_kind, 0));
  select amount, true into v_was, v_has from session_costs where session_id = p_session and kind = v_kind order by id desc limit 1;
  if v_was is not distinct from round(p_amount, 2) then return jsonb_build_object('ok', true, 'same', true); end if;  -- a second tap
  select left(coalesce(nullif(btrim(s.display_name), ''), u.email, 'admin'), 80) into v_name
    from staff s left join auth.users u on u.id = s.user_id where s.user_id = auth.uid();
  insert into session_costs (session_id, kind, amount, by_id, by_name) values (p_session, v_kind, round(p_amount, 2), auth.uid(), v_name);
  insert into staff_actions (at, action, who, device, view, user_id)
    values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            left('Night costs changed: ' || v_kind || ', ' || p_session, 300), coalesce(v_name, 'admin'), 'server', 'analytics', auth.uid());
  return jsonb_build_object('ok', true);
end $fn$;
revoke all on function public.staff_night_cost_set(text, text, numeric) from public, anon, authenticated;
grant execute on function public.staff_night_cost_set(text, text, numeric) to authenticated;

-- ── 2. Where new riders come from ───────────────────────────────────────────────────────────────────────────────────
create table if not exists public.source_links (
  key text primary key check (key ~ '^[a-z0-9]{1,16}$' and length(regexp_replace(key, '[^0-9]', '', 'g')) < 6),
  name text not null check (length(btrim(name)) between 2 and 60),
  dest text not null default 'book' check (dest = 'book' or dest ~ '^/[a-z0-9/-]{0,60}$'),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid
);
create table if not exists public.customer_sources (
  customer_id text primary key references public.customers (id) on delete cascade,
  link text not null references public.source_links (key),
  at timestamptz not null default now()
);
create index if not exists customer_sources_link on public.customer_sources (link);
alter table public.source_links enable row level security;
alter table public.customer_sources enable row level security;
revoke all on public.source_links, public.customer_sources from public, anon, authenticated;
grant select on public.source_links, public.customer_sources to authenticated;
drop policy if exists "source_links admin read" on public.source_links;
create policy "source_links admin read" on public.source_links for select to authenticated using ((select public.is_admin()));
drop policy if exists "customer_sources admin read" on public.customer_sources;
create policy "customer_sources admin read" on public.customer_sources for select to authenticated using ((select public.is_admin()));

create or replace function public.customer_came_from(p_id text, p_token text, p_link text)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare v_at timestamptz;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  -- whatever the word was, the answer is the same: it never says which names are links of ours
  if coalesce(p_link, '') !~ '^[a-z0-9]{1,16}$' then return jsonb_build_object('ok', true); end if;
  begin
    select created_at::timestamptz into v_at from customers where id = p_id;
  exception when others then v_at := null;
  end;
  if v_at is null or v_at < now() - interval '2 hours' then return jsonb_build_object('ok', true); end if;
  insert into customer_sources (customer_id, link)
    select p_id, l.key from source_links l where l.key = p_link and l.active
    on conflict (customer_id) do nothing;
  return jsonb_build_object('ok', true);
end $fn$;
revoke all on function public.customer_came_from(text, text, text) from public, anon, authenticated;
grant execute on function public.customer_came_from(text, text, text) to anon, authenticated;

-- The links and the accounts each brought; an account merged since counts once, as the one it was merged into.
create or replace function public.staff_source_links()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $fn$
declare v jsonb;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  select jsonb_build_object('ok', true,
    'links', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'name', name, 'dest', dest, 'active', active, 'at', created_at) order by created_at, key) from source_links), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('l', x.link, 'c', x.cid, 'at', x.at)) from (
        select distinct on (k.cid) k.cid, k.link, k.at from (
          select s.link, s.at, coalesce(c3.id, c2.id, c.id) as cid
            from customer_sources s join customers c on c.id = s.customer_id
            left join customers c2 on c2.id = c.merged_into left join customers c3 on c3.id = c2.merged_into) k
         order by k.cid, k.at) x), '[]'::jsonb)) into v;
  return v;
end $fn$;
revoke all on function public.staff_source_links() from public, anon, authenticated;
grant execute on function public.staff_source_links() to authenticated;

-- A new link (no key given: one is made from its name) or one that is renamed, sent elsewhere or switched off. None is deleted:
-- its poster may still be on a wall, and what it brought stays counted.
create or replace function public.staff_source_link_set(p_key text, p_name text, p_dest text, p_active boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare v_name text := btrim(coalesce(p_name, '')); v_dest text := coalesce(nullif(btrim(p_dest), ''), 'book'); v_base text; v_key text; i int := 1; v_who text;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if length(v_name) not between 2 and 60 or v_name ~ '[[:cntrl:]]' then raise exception 'BAD_NAME' using errcode = '22023'; end if;
  if v_dest <> 'book' and v_dest !~ '^/[a-z0-9/-]{0,60}$' then raise exception 'BAD_DEST' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('source_links', 0));
  if exists (select 1 from source_links where lower(btrim(name)) = lower(v_name) and key is distinct from p_key) then
    return jsonb_build_object('ok', false, 'error', 'name_taken');
  end if;
  if p_key is null then
    v_base := left(regexp_replace(lower(v_name), '[^a-z0-9]', '', 'g'), 12);
    if length(regexp_replace(v_base, '[^0-9]', '', 'g')) > 3 then v_base := regexp_replace(v_base, '[0-9]', '', 'g'); end if;
    if v_base = '' then v_base := 'link'; end if;
    v_key := v_base;
    while exists (select 1 from source_links where key = v_key) loop i := i + 1; v_key := v_base || i; end loop;
    insert into source_links (key, name, dest, active, created_by) values (v_key, v_name, v_dest, coalesce(p_active, true), auth.uid());
  else
    v_key := p_key;
    update source_links set name = v_name, dest = v_dest, active = coalesce(p_active, active) where key = p_key;
    if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  end if;
  select left(coalesce(nullif(btrim(s.display_name), ''), u.email, 'admin'), 80) into v_who
    from staff s left join auth.users u on u.id = s.user_id where s.user_id = auth.uid();
  insert into staff_actions (at, action, who, device, view, user_id)
    values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            left('Link ' || case when p_key is null then 'added' else 'changed' end || ': ' || v_name, 300), coalesce(v_who, 'admin'), 'server', 'analytics', auth.uid());
  return jsonb_build_object('ok', true, 'key', v_key);
end $fn$;
revoke all on function public.staff_source_link_set(text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.staff_source_link_set(text, text, text, boolean) to authenticated;

-- ── 3. What a setting was before ────────────────────────────────────────────────────────────────────────────────────
-- "group_ride_max: 2 -> 3, approvers": each setting that moved, with its value when it is a number, on or off, a time, a date
-- or the waitlist's mode; anything else by its name alone. Null when nothing moved.
create or replace function public._biz_changes(p_old jsonb, p_new jsonb)
returns text language sql immutable set search_path to 'public' as $fn$
  with k as (
    select x.key, p_old -> x.key as o, p_new -> x.key as n
      from (select jsonb_object_keys(p_old) as key union select jsonb_object_keys(p_new)) x
     where p_old -> x.key is distinct from p_new -> x.key
  ), f as (
    select k.key, null::text as sub, k.o, k.n from k
     where not (coalesce(jsonb_typeof(k.o), 'null') in ('object', 'null') and coalesce(jsonb_typeof(k.n), 'null') in ('object', 'null'))
    union all
    select k.key, s.sub, k.o -> s.sub, k.n -> s.sub
      from k cross join lateral (select jsonb_object_keys(case when jsonb_typeof(k.o) = 'object' then k.o else '{}' end) as sub
                                 union select jsonb_object_keys(case when jsonb_typeof(k.n) = 'object' then k.n else '{}' end)) s
     where coalesce(jsonb_typeof(k.o), 'null') in ('object', 'null') and coalesce(jsonb_typeof(k.n), 'null') in ('object', 'null')
       and k.o -> s.sub is distinct from k.n -> s.sub
  ), w as (
    select key, sub, v.ot, v.nt,
           (sub is null or sub ~ '^[A-Za-z0-9_ ]{1,40}$') and v.ot is not null and v.nt is not null
             and key !~ '(vat_no|cr_no|phone|mail|token|secret|pass|key|url|addr|name)' as safe
      from f cross join lateral (select
        case when o is null or jsonb_typeof(o) = 'null' then '-' when jsonb_typeof(o) in ('number', 'boolean') then o #>> '{}'
             when o #>> '{}' ~ '^(([01][0-9]|2[0-3]):[0-5][0-9]|[0-9]{4}-[0-9]{2}-[0-9]{2}|auto|staff|claim)$' and jsonb_typeof(o) = 'string' then o #>> '{}' end as ot,
        case when n is null or jsonb_typeof(n) = 'null' then '-' when jsonb_typeof(n) in ('number', 'boolean') then n #>> '{}'
             when n #>> '{}' ~ '^(([01][0-9]|2[0-3]):[0-5][0-9]|[0-9]{4}-[0-9]{2}-[0-9]{2}|auto|staff|claim)$' and jsonb_typeof(n) = 'string' then n #>> '{}' end as nt) v
  )
  select string_agg(line, ', ' order by line) from (
    select distinct case when safe then key || coalesce('.' || sub, '') || ': ' || ot || ' -> ' || nt else key end as line from w) z
$fn$;
revoke all on function public._biz_changes(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public._biz_changes(jsonb, jsonb) to service_role;

create temp table _adash_before on commit drop as
select p.oid::regprocedure::text as sig, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg, coalesce(p.proacl::text, '') as acl
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('staff_set_biz', 'staff_set_ride_price');

do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public.staff_set_biz(jsonb)', $a$  insert into staff_actions (at, action, who, device, view, user_id)
    values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            left('Business settings: ' || (select string_agg(x, ', ') from jsonb_object_keys(p_patch) x), 300),
            left(coalesce(who, 'admin'), 80), 'server', 'settings', auth.uid());$a$,
     $b$  if _biz_changes(cur, nxt) is not null then insert into staff_actions (at, action, who, device, view, user_id)
    values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            left('Business settings: ' || _biz_changes(cur, nxt), 300),
            left(coalesce(who, 'admin'), 80), 'server', 'settings', auth.uid()); end if;$b$),
    ('public.staff_set_ride_price(text,numeric,numeric,numeric,text,text)', $a$left(format('Fare %s: %s -> %s (highest %s, employee %s)', p_type, coalesce(old.price::text, '-'), p_price,
                        coalesce(p_max::text, '-'), coalesce(p_employee::text, '-')), 300),$a$,
     $b$left(format('Fare %s: %s -> %s (highest %s -> %s, employee %s -> %s)', p_type, coalesce(old.price::text, '-'), p_price,
                        coalesce(old.max_price::text, '-'), coalesce(p_max::text, '-'),
                        coalesce(old.employee_price::text, '-'), coalesce(p_employee::text, '-')), 300),$b$)
  ) v(fn, a, b) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.b in d) > 0 then raise notice '%: already changed', p.fn; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception '%: the text to change was found % times, not once: %', p.fn, n, left(btrim(p.a), 80); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

-- The change history (audit_log) of these rows held business settings and saved views only.
drop trigger if exists staff_options_audit on public.staff_options;
create trigger staff_options_audit after insert or update on public.staff_options for each row
  when (new.key = any (array['biz', 'views', 'night_checklists', 'session_templates', 'service_every', 'service_every_days']))
  execute function public._audit_keyed('key');
drop trigger if exists staff_options_audit_del on public.staff_options;
create trigger staff_options_audit_del after delete on public.staff_options for each row
  when (old.key = any (array['biz', 'views', 'night_checklists', 'session_templates', 'service_every', 'service_every_days']))
  execute function public._audit_keyed('key');

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare b record; x text;
begin
  for b in select * from _adash_before loop
    if not exists (select 1 from pg_proc p where p.oid = b.sig::regprocedure and p.proowner = b.proowner and p.prosecdef = b.prosecdef
                     and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg and coalesce(p.proacl::text, '') = b.acl) then
      raise exception '% changed its owner, its rights or its attributes', b.sig;
    end if;
  end loop;
  if (select count(*) from _adash_before) <> 2 then raise exception 'two functions were to be read before the change'; end if;
  foreach x in array array['staff_night_costs(date,date)', 'staff_night_cost_set(text,text,numeric)', 'staff_source_links()', 'staff_source_link_set(text,text,text,boolean)', '_biz_changes(jsonb,jsonb)'] loop
    if has_function_privilege('anon', ('public.' || x)::regprocedure, 'execute') then raise exception '% is open to everyone', x; end if;
  end loop;
  foreach x in array array['session_costs', 'source_links', 'customer_sources'] loop
    if has_table_privilege('anon', 'public.' || x, 'select') or has_table_privilege('authenticated', 'public.' || x, 'insert, update, delete') then
      raise exception '% is open', x;
    end if;
  end loop;
  if _biz_changes('{"a_b": 2, "t": "x", "o": {"p": 1}}', '{"a_b": 3, "t": "y", "o": {"p": 1, "q": 5}}') is distinct from 'a_b: 2 -> 3, o.q: - -> 5, t' then
    raise exception '_biz_changes says %', _biz_changes('{"a_b": 2, "t": "x", "o": {"p": 1}}', '{"a_b": 3, "t": "y", "o": {"p": 1, "q": 5}}');
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261231170600', 'sp170_a_dash') on conflict (version) do nothing;
commit;
notify pgrst, 'reload schema';

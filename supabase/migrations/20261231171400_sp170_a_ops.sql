-- What runs behind the site, riders' errors, the renewals and the nightly page times (options 159, 161, 163 and 165, 2026-12-30).
--
--   ops_keys        one row: the sha256 of the key GitHub's jobs report with. The key itself is shown to an admin once, never kept.
--   ops_reports     the last word of each job: backup, nightly, uptime, pages, deploy. One row a kind.
--   ops_page_times  how long each public page took to open, one row a page and night.
--   error_solved    a group of errors an admin put away, and the last line it held then: a newer line brings it back.
--   renewals        what ends on a day: the thing, the day, who looks after it, a picture of the paper.
--   All five are closed to the API (row security on, no rule, no grant): only the functions below reach them.
--
--   ops_report(key, kind, ok, data)          anon      a job's report; without the right key it answers {"ok":false}
--   staff_ops_key_new()                      admins    a new key (the old one stops working)
--   staff_ops_state()                        admins    the card on Home: reports, timed jobs, errors in a day, page times
--   staff_ops_bell()                         admins    what the bell needs: renewals within 60 days and pages that got slow
--   staff_error_groups() / staff_error_solve(key, on)   admins    error_log in groups. No name, email, number or operator is answered.
--   staff_renewals() / _paper(id) / _save(...) / _del(id)   admins
--   Helpers, for nobody to call: _ops_every(schedule), _ops_mask(text), _ops_slow().
--
-- Nothing here sends a message, runs on a timer or changes a table that exists. Runs twice without harm.
-- Roll back: drop the functions and the five tables named above; the pages say "not ready yet" without them.
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main
begin;
set local lock_timeout = '5s';

create table if not exists public.ops_keys (
  id smallint primary key default 1 check (id = 1),
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  made_at timestamptz not null default now(),
  made_by uuid
);
create table if not exists public.ops_reports (
  kind text primary key check (kind in ('backup', 'nightly', 'uptime', 'pages', 'deploy')),
  at timestamptz not null default now(),
  ok boolean not null,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and length(data::text) <= 2000)
);
create table if not exists public.ops_page_times (
  page text not null check (page ~ '^[a-z0-9-]{1,24}$'),
  day date not null,
  ms integer not null check (ms between 1 and 120000),
  primary key (page, day)
);
create table if not exists public.error_solved (
  key text primary key check (key ~ '^[0-9a-f]{32}$'),
  upto bigint not null,
  at timestamptz not null default now(),
  by_uid uuid
);
create table if not exists public.renewals (
  id text primary key check (id ~ '^[a-z0-9-]{8,40}$'),
  what text not null check (length(btrim(what)) between 1 and 80),
  ends_on date not null check (ends_on between '2000-01-01' and '2100-12-31'),
  who text check (who is null or length(who) <= 60),
  paper text check (paper is null or (length(paper) <= 3000000 and paper ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
do $t$
declare t text;
begin
  foreach t in array array['ops_keys', 'ops_reports', 'ops_page_times', 'error_solved', 'renewals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
end $t$;

-- ── The jobs' reports ───────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.ops_report(p_key text, p_kind text, p_ok boolean, p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d jsonb := case when jsonb_typeof(p_data) = 'object' and length(p_data::text) <= 4000 then p_data else '{}'::jsonb end; o jsonb := '{}'::jsonb; k text; v jsonb; n int := 0;
begin
  if not _ip_gate('opsrep', 60, interval '10 minutes') then return jsonb_build_object('ok', false, 'error', 'busy'); end if;
  if p_key is null or length(p_key) not between 40 and 100
     or not exists (select 1 from ops_keys where hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')) then
    return jsonb_build_object('ok', false, 'error', 'key');
  end if;
  if p_kind is null or p_kind not in ('backup', 'nightly', 'uptime', 'pages', 'deploy') or p_ok is null then
    return jsonb_build_object('ok', false, 'error', 'kind');
  end if;
  -- only what the card shows is kept, each in its own shape
  if d ->> 'run' ~ '^\d{1,20}$' then o := o || jsonb_build_object('run', d ->> 'run'); end if;
  if d ->> 'build' ~ '^[a-f0-9]{10}$' then o := o || jsonb_build_object('build', d ->> 'build'); end if;
  if d ->> 'off' = 'true' then o := o || '{"off": true}'::jsonb; end if;
  foreach k in array array['passed', 'failed'] loop
    if d ->> k ~ '^\d{1,7}$' then o := o || jsonb_build_object(k, (d ->> k)::int); end if;
  end loop;
  if jsonb_typeof(d -> 'down') = 'array' then
    o := o || jsonb_build_object('down', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select x from jsonb_array_elements_text(d -> 'down') x where x in ('page', 'functions', 'database', 'website') limit 4) y));
  end if;
  if p_kind = 'pages' and jsonb_typeof(d -> 'times') = 'object' then
    for k, v in select * from jsonb_each(d -> 'times') loop
      exit when n >= 12;
      if k ~ '^[a-z0-9-]{1,24}$' and v::text ~ '^\d{1,6}$' and v::text::int between 1 and 120000 then
        insert into ops_page_times (page, day, ms) values (k, (now() at time zone 'Asia/Riyadh')::date, v::text::int)
          on conflict (page, day) do update set ms = excluded.ms;
        n := n + 1;
      end if;
    end loop;
  end if;
  insert into ops_reports (kind, at, ok, data) values (p_kind, now(), p_ok, o)
    on conflict (kind) do update set at = excluded.at, ok = excluded.ok, data = excluded.data;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.staff_ops_key_new()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v text := 'mmops_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  insert into ops_keys (id, hash, made_at, made_by) values (1, encode(sha256(convert_to(v, 'UTF8')), 'hex'), now(), auth.uid())
    on conflict (id) do update set hash = excluded.hash, made_at = excluded.made_at, made_by = excluded.made_by;
  return jsonb_build_object('ok', true, 'key', v);
end $$;

-- ── The timed jobs ──────────────────────────────────────────────────────────────────────────────────────────────────
-- How often a cron line runs, near enough to tell a job that stopped.
create or replace function public._ops_every(p text)
returns interval language sql immutable set search_path = public as $$
  select case
    when p ~ '^\s*\d+\s+seconds?\s*$' then interval '1 minute'
    when f[5] <> '*' then interval '7 days'
    when f[3] <> '*' or f[4] <> '*' then interval '31 days'
    when f[2] ~ '^\d+$' then interval '1 day'
    when f[2] ~ '^\*/\d{1,2}$' then make_interval(hours => greatest(1, substr(f[2], 3)::int))
    when f[2] <> '*' then interval '1 day'
    when f[1] = '*' then interval '1 minute'
    when f[1] ~ '^[\d*-]+/\d{1,2}$' then make_interval(mins => greatest(1, split_part(f[1], '/', 2)::int))
    else interval '1 hour' end
  from (select regexp_split_to_array(btrim(p), '\s+') f) x
$$;

create or replace function public._ops_slow()
returns jsonb language sql stable security definer set search_path = public as $$
  -- a page's last night against the week before it: a third slower or more, once three nights of that week are known
  select coalesce(jsonb_agg(jsonb_build_object('page', l.page, 'day', l.day, 'ms', l.ms, 'was', w.ms, 'n', w.n,
                                               'slow', w.n >= 3 and l.ms * 3 >= w.ms * 4) order by l.page), '[]'::jsonb)
    from (select distinct on (page) page, day, ms from ops_page_times
           where day >= (now() at time zone 'Asia/Riyadh')::date - 2 order by page, day desc) l
    cross join lateral (select round(avg(p.ms))::int ms, count(*)::int n from ops_page_times p
                         where p.page = l.page and p.day between l.day - 7 and l.day - 1) w
$$;

create or replace function public.staff_ops_state()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare j jsonb; e jsonb;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  -- The last 45,000 runs (about nine days of all the jobs): the table has no index but its key, and grows for ever.
  begin
    with r as materialized (select jobid, runid, status, start_time from cron.job_run_details order by runid desc limit 45000),
    last as (select distinct on (jobid) jobid, status, start_time from r where status in ('succeeded', 'failed') order by jobid, runid desc),
    seen as (select min(start_time) t from r),
    s as (select c.jobname, l.status, l.start_time,
                 case when l.jobid is null then case when now() - (select t from seen) > ev.e + ev.g then 'late' else 'unknown' end
                      when l.status = 'failed' then 'failed'
                      when l.start_time < now() - ev.e - ev.g then 'late' else 'ran' end st
            from cron.job c left join last l on l.jobid = c.jobid
            cross join lateral (select _ops_every(c.schedule) e) x
            cross join lateral (select x.e, least(greatest(x.e, interval '15 minutes'), interval '3 hours') g) ev
           where c.active)
    select jsonb_build_object('n', count(*), 'ran', count(*) filter (where st = 'ran'),
             'bad', coalesce(jsonb_agg(jsonb_build_object('name', left(jobname, 60), 'st', st, 'at', start_time) order by jobname) filter (where st in ('failed', 'late')), '[]'::jsonb),
             'unknown', count(*) filter (where st = 'unknown')) into j from s;
  exception when others then j := null; -- the job list cannot be read here: the card says "not known"
  end;
  -- error_log.at is the phone's own clock, as text: compared as text, never cast. Slow taps (src "inp ...") are no errors.
  with x as (select at from (select at, src from error_log order by id desc limit 20000) z
              where coalesce(src, '') not like 'inp %' and at >= to_char((now() - interval '8 days') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI')
                and at <= to_char((now() + interval '1 hour') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI'))
  select jsonb_build_object('day', count(*) filter (where at >= d), 'usual', round(count(*) filter (where at < d) / 7.0)::int) into e
    from x, (select to_char((now() - interval '1 day') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI') as d) c;
  return jsonb_build_object('ok', true, 'now', now(), 'key', exists (select 1 from ops_keys),
    'reports', (select coalesce(jsonb_object_agg(kind, jsonb_build_object('at', at, 'ok', ok, 'data', data)), '{}'::jsonb) from ops_reports),
    'jobs', j, 'errors', e, 'pages', _ops_slow());
end $$;

create or replace function public.staff_ops_bell()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true,
    'renew', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'what', what, 'on', ends_on) order by ends_on), '[]'::jsonb)
                from renewals where ends_on <= (now() at time zone 'Asia/Riyadh')::date + 60),
    'slow', (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(_ops_slow()) x where x -> 'slow' = 'true'::jsonb));
end $$;

-- ── Errors in groups ────────────────────────────────────────────────────────────────────────────────────────────────
-- An error's own words without what could point at a person: emails, long numbers, long codes, the rest of an address.
create or replace function public._ops_mask(p text)
returns text language sql immutable set search_path = public as $$
  select left(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''),
    '[^\s@"''<>()]+@[^\s@"''<>()]+\.[A-Za-z]{2,}', '(email)', 'g'),
    '(https?://[^\s/?#"'']+)[^\s"'')]*', '\1', 'g'),
    '[A-Za-z0-9_-]*[0-9][A-Za-z0-9_-]{19,}', '(code)', 'g'),
    '\+?\d[\d -]{5,}\d', '(number)', 'g'), 300)
$$;

create or replace function public.staff_error_groups()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  with raw as (
    select id, at, _ops_mask(case when src like 'inp %' then split_part(split_part(msg, ' | ', 1), ' < ', 1) else msg end) msg, coalesce(src, '') src, coalesce(ua, '') ua
      from (select * from error_log order by id desc limit 10000) z
     where at ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d:[0-5]\d'
       and at >= to_char((now() - interval '30 days') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI')
       and at <= to_char((now() + interval '1 hour') at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI')),
  x as (
    select id, left(at, 19) || 'Z' as at, msg, src like 'inp %' slow,
           md5((src like 'inp %')::text || lower(regexp_replace(msg, '\d+', '#', 'g'))) key,
           left(case when src like 'inp %' then coalesce(substring(msg from '^slow \d+ms (\S+)'), '') else coalesce(substring(src from ' @(\S*)'), '') end, 60) scr,
           coalesce(substring(src from ' b=([a-f0-9]{10})\y'), '') build,
           coalesce(nullif(substring(src from ' d=(\S+)'), ''), ua) who,
           case when ua ~ 'iPhone|iPad|iPod' then 'iphone' when ua ~ 'Android' then 'android' when ua = '' then '' else 'computer' end dev
      from raw),
  k as (select x.*, s.upto, max(x.id) over (partition by x.key) top from x left join error_solved s on s.key = x.key),
  g as (
    select key, bool_or(slow) slow, coalesce(top <= upto, false) solved, upto is not null and top > upto back,
           count(*)::int n, count(distinct who)::int people, min(at) first, max(at) last,
           (array_agg(msg order by id desc))[1] msg, (array_agg(nullif(build, '') order by (build = ''), id desc))[1] build,
           (array_agg(distinct scr) filter (where scr <> ''))[1:3] scr, (array_agg(distinct dev) filter (where dev <> ''))[1:3] dev
      from k where upto is null or top <= upto or id > upto
     group by key, top, upto)
  select coalesce(jsonb_agg(to_jsonb(y) order by y.last desc), '[]'::jsonb) into v
    from (select * from g order by solved, last desc limit 200) y;
  return jsonb_build_object('ok', true, 'rows', v);
end $$;

create or replace function public.staff_error_solve(p_key text, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_key is null or p_key !~ '^[0-9a-f]{32}$' then return jsonb_build_object('ok', false, 'error', 'key'); end if;
  if p_on then
    insert into error_solved (key, upto, at, by_uid) values (p_key, coalesce((select max(id) from error_log), 0), now(), auth.uid())
      on conflict (key) do update set upto = excluded.upto, at = excluded.at, by_uid = excluded.by_uid;
  else
    delete from error_solved where key = p_key;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ── Renewals ────────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_renewals()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true, 'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'what', what, 'on', ends_on, 'who', who, 'paper', paper is not null) order by ends_on, what), '[]'::jsonb) from renewals));
end $$;

create or replace function public.staff_renewal_paper(p_id text)
returns text language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return (select paper from renewals where id = p_id);
end $$;

-- p_paper: null keeps the picture, '' takes it away. The page makes the id, so a save sent twice is one row.
create or replace function public.staff_renewal_save(p_id text, p_what text, p_on date, p_who text, p_paper text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare w text := btrim(regexp_replace(coalesce(p_what, ''), '\s+', ' ', 'g')); h text := nullif(btrim(regexp_replace(coalesce(p_who, ''), '\s+', ' ', 'g')), '');
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_id is null or p_id !~ '^[a-z0-9-]{8,40}$' then return jsonb_build_object('ok', false, 'error', 'id'); end if;
  if length(w) not between 1 and 80 then return jsonb_build_object('ok', false, 'error', 'what'); end if;
  if p_on is null or p_on not between '2000-01-01' and '2100-12-31' then return jsonb_build_object('ok', false, 'error', 'on'); end if;
  if length(h) > 60 then return jsonb_build_object('ok', false, 'error', 'who'); end if;
  if coalesce(p_paper, '') <> '' and (length(p_paper) > 3000000 or p_paper !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$') then
    return jsonb_build_object('ok', false, 'error', 'paper');
  end if;
  insert into renewals as r (id, what, ends_on, who, paper) values (p_id, w, p_on, h, nullif(p_paper, ''))
    on conflict (id) do update set what = excluded.what, ends_on = excluded.ends_on, who = excluded.who,
      paper = case when p_paper is null then r.paper else excluded.paper end, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.staff_renewal_del(p_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  delete from renewals where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- ── Who may call what ───────────────────────────────────────────────────────────────────────────────────────────────
revoke all on function public.ops_report(text, text, boolean, jsonb), public.staff_ops_key_new(), public._ops_every(text), public._ops_slow(),
  public.staff_ops_state(), public.staff_ops_bell(), public._ops_mask(text), public.staff_error_groups(), public.staff_error_solve(text, boolean),
  public.staff_renewals(), public.staff_renewal_paper(text), public.staff_renewal_save(text, text, date, text, text), public.staff_renewal_del(text)
  from public, anon, authenticated;
grant execute on function public.ops_report(text, text, boolean, jsonb) to anon;
grant execute on function public.staff_ops_key_new(), public.staff_ops_state(), public.staff_ops_bell(), public.staff_error_groups(),
  public.staff_error_solve(text, boolean), public.staff_renewals(), public.staff_renewal_paper(text),
  public.staff_renewal_save(text, text, date, text, text), public.staff_renewal_del(text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231171400', 'sp170_a_ops')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

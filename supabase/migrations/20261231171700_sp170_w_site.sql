-- Website round, the options that need the database (104, 105, 103, 111).
--
-- 1. public_races(): the past races anyone may read of. For each published results post that is not for members alone, with
--    a day that has come: its number, name, day, sport, city, the names of its distances and the kind of session it was.
--    No names of people, no times and no counts. The results stay behind the sign-in (results_list, result_get unchanged).
-- 2. announce_asks: "Tell me when it is announced". A signed-in rider asks once for a kind of session that has no date
--    ahead; when staff publish a date of it that the rider may see, one row appears in their Updates, and the ask is spent.
--    Nothing is sent to a phone, by email or by text message.
-- 3. site_drafts: the words an admin is still typing in the website editor, for that admin's own preview. Kept a day; the
--    live words (site_content) are not touched.
--
-- Nothing is deleted or changed in what exists. It runs twice harmlessly.
-- Rollback: select cron.unschedule('mm-announce'); drop function public_races(), announce_ask_set(text,text,text,boolean),
--   announce_asks_mine(text,text), _announce_ok(sessions,text), _announce_tick(), site_draft_put(jsonb), site_draft_get();
--   drop table announce_asks, site_drafts;
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main

begin;
set local lock_timeout = '5s';

-- 1 ------------------------------------------------------------------------------------------------------------------

create or replace function public.public_races() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'name', r.event, 'name_ar', r.event_ar, 'date', to_char(r.event_date, 'YYYY-MM-DD'), 'sport', r.sport,
           'city', r.city, 'city_ar', r.city_ar,
           'distances', coalesce((select jsonb_agg(jsonb_build_object('en', c.v->>'name', 'ar', c.v->>'name_ar') order by c.n)
                                    from jsonb_array_elements(case when jsonb_typeof(r.detail->'contests') = 'array' then r.detail->'contests' else '[]'::jsonb end)
                                         with ordinality c(v, n)), '[]'::jsonb),
           'kind', (select _session_kind(s.id) from sessions s where s.id = any(r.session_ids) order by s.id limit 1))
         order by r.event_date desc, r.id desc), '[]'::jsonb)
    from (select * from race_results where status = 'published' and not members_only and event_date is not null
             and event_date <= _ksa_today() order by event_date desc, id desc limit 200) r
$$;
revoke all on function public.public_races() from public, anon, authenticated;
grant execute on function public.public_races() to anon, authenticated;

-- 2 ------------------------------------------------------------------------------------------------------------------

create table if not exists public.announce_asks (
  customer_id text not null references public.customers(id) on update cascade on delete cascade,
  kind text not null check (kind in ('jcc','saturday','swim','workshop','snd96','event','runher','vlap','defe5k','arena','yoga','ktri','paint','wed','ktbus','rm10k','alula')),
  created_at timestamptz not null default now(),
  sent_at timestamptz,          -- told, or taken back by the rider: nothing waits
  primary key (customer_id, kind)
);
create index if not exists announce_asks_wait_idx on public.announce_asks (kind) where sent_at is null;
alter table public.announce_asks enable row level security;
revoke all on public.announce_asks from public, anon, authenticated;   -- reached through the functions below alone

-- May this rider be told of this session: published, ahead, not called off, and one the website and the app list to them.
create or replace function public._announce_ok(s public.sessions, p_id text) returns boolean
language sql stable security definer set search_path = public as $$
  select s.id is not null and p_id is not null
     and s.status in ('open', 'full') and not coalesce(s.draft, false) and s.opens_at is null
     and s.cancelled_at is null and s.ride_status is distinct from 'cancelled'
     and s.session_date >= to_char(_ksa_today(), 'YYYY-MM-DD')
     and (s.required_tag_id is null
          or exists (select 1 from customer_tags ct
                      where ct.customer_id = p_id and ct.tag_id = s.required_tag_id and _ctag_active(ct.starts_at, ct.expires_at)))
     and (_session_kind(s.id) not in ('paint', 'wed', 'ktbus', 'rm10k', 'alula') or _member_active(p_id))
$$;
revoke all on function public._announce_ok(public.sessions, text) from public, anon, authenticated;

create or replace function public.announce_ask_set(p_id text, p_token text, p_kind text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_on is null or p_kind is null or not (p_kind = any (array['jcc','saturday','swim','workshop','snd96','event','runher','vlap','defe5k','arena','yoga','ktri','paint','wed','ktbus','rm10k','alula'])) then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  if not p_on then
    update announce_asks set sent_at = now() where customer_id = any(_accts_of(p_id)) and kind = p_kind and sent_at is null;
    return jsonb_build_object('ok', true, 'on', false);
  end if;
  select coalesce(c.merged_into, c.id) into v_id from customers c where c.id = p_id;
  -- a kind only members are shown is never confirmed to anyone else
  if v_id is null or (p_kind in ('paint', 'wed', 'ktbus', 'rm10k', 'alula') and not _member_active(v_id)) then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  insert into announce_asks (customer_id, kind) values (v_id, p_kind)
  on conflict (customer_id, kind) do update set sent_at = null, created_at = case when announce_asks.sent_at is null then announce_asks.created_at else now() end;
  return jsonb_build_object('ok', true, 'on', true);
end $$;
revoke all on function public.announce_ask_set(text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.announce_ask_set(text, text, text, boolean) to anon, authenticated;

create or replace function public.announce_asks_mine(p_id text, p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'kinds',
    (select coalesce(jsonb_agg(distinct a.kind), '[]'::jsonb) from announce_asks a where a.customer_id = any(_accts_of(p_id)) and a.sent_at is null));
end $$;
revoke all on function public.announce_asks_mine(text, text) from public, anon, authenticated;
grant execute on function public.announce_asks_mine(text, text) to anon, authenticated;

-- Every five minutes: each ask that waits, once a date of its kind is out. One row in Updates, for the soonest date. It is
-- written as already sent, so no phone notification follows it.
create or replace function public._announce_tick() returns integer
language plpgsql security definer set search_path = public as $$
declare v_n int := 0; r record; s sessions%rowtype; t record; v_day text; v_mon text; v_name text; v_ev text; v_lang text; v_kinds text[];
begin
  if not exists (select 1 from announce_asks where sent_at is null) then return 0; end if;
  select array_agg(distinct _session_kind(x.id)) into v_kinds from sessions x
   where x.status in ('open', 'full') and x.session_date >= to_char(_ksa_today(), 'YYYY-MM-DD');
  for r in select a.customer_id, a.kind, coalesce(c.merged_into, c.id) as to_id
             from announce_asks a join customers c on c.id = a.customer_id
            where a.sent_at is null and a.kind = any(coalesce(v_kinds, '{}'))
            order by a.created_at limit 2000 loop
    select x.* into s from sessions x
     where x.status in ('open', 'full') and x.session_date >= to_char(_ksa_today(), 'YYYY-MM-DD')
       and _session_kind(x.id) = r.kind and _announce_ok(x, r.to_id)
     order by x.session_date, x.id limit 1;
    if not found then continue; end if;
    v_name := coalesce(nullif(trim(s.title), ''), 'kind:' || r.kind);
    v_day := extract(day from left(s.session_date, 10)::date)::int::text;
    v_mon := 'kind:month' || extract(month from left(s.session_date, 10)::date)::int;
    v_ev := case when r.kind in ('snd96', 'jcc', 'event', 'workshop', 'runher', 'vlap', 'arena') then r.kind else 'community' end;
    select p.lang into v_lang from push_prefs p where p.customer_id = r.to_id;
    select * into t from _push_text(r.to_id, 'announced', array[_push_sess_name(r.to_id, s.title, r.kind), v_day,
      coalesce((select w.title from push_words w where w.key = v_mon and w.lang = coalesce(v_lang, 'en')),
               (select w.title from push_words w where w.key = v_mon and w.lang = 'en'), '')]);
    insert into push_outbox (customer_id, tag, title, body, url, cat, key, args, sent_at, result)
    values (r.to_id, 'ann-' || s.id, left(coalesce(t.title, 'A new date'), 120), left(coalesce(t.body, ''), 300),
            '/?ev=' || v_ev || '&session=' || s.id, 'rides', 'announced', array[v_name, v_day, v_mon], now(), 'inapp')
    on conflict (customer_id, tag) do nothing;
    if found then v_n := v_n + 1; end if;
    update announce_asks set sent_at = now() where customer_id = r.customer_id and kind = r.kind;
  end loop;
  return v_n;
end $$;
revoke all on function public._announce_tick() from public, anon, authenticated;

insert into public.push_words (key, lang, title, body) values
  ('announced', 'en', 'A new date is announced', '{0} · {1} {2}'),
  ('announced', 'ar', 'أُعلن عن موعد جديد', '{0} · {1} {2}'),
  ('announced', 'fr', 'Une nouvelle date est annoncée', '{0} · {1} {2}'),
  ('announced', 'es', 'Hay una nueva fecha', '{0} · {1} {2}'),
  ('announced', 'pt', 'Nova data anunciada', '{0} · {1} {2}'),
  ('announced', 'ur', 'نئی تاریخ کا اعلان ہو گیا ہے', '{0} · {1} {2}'),
  ('announced', 'hi', 'नई तारीख़ घोषित हुई है', '{0} · {1} {2}'),
  ('announced', 'tl', 'May bagong petsa na', '{0} · {2} {1}'),
  ('announced', 'ne', 'नयाँ मिति घोषणा भयो', '{0} · {1} {2}'),
  ('announced', 'bn', 'নতুন তারিখ ঘোষণা করা হয়েছে', '{0} · {1} {2}'),
  ('announced', 'ms', 'Tarikh baharu diumumkan', '{0} · {1} {2}'),
  ('announced', 'de', 'Ein neuer Termin steht fest', '{0} · {1} {2}'),
  ('announced', 'id', 'Tanggal baru diumumkan', '{0} · {1} {2}'),
  ('announced', 'ja', '新しい日程が発表されました', '{0} · {2}{1}日'),
  ('announced', 'ru', 'Объявлена новая дата', '{0} · {1} {2}'),
  ('announced', 'zh', '新日期已公布', '{0} · {2}{1}日')
on conflict (key, lang) do nothing;

do $cron$ begin
  if to_regclass('cron.job') is not null and not exists (select 1 from cron.job where jobname = 'mm-announce') then
    perform cron.schedule('mm-announce', '3-59/5 * * * *', 'select public._announce_tick()');
  end if;
end $cron$;

-- 3 ------------------------------------------------------------------------------------------------------------------

create table if not exists public.site_drafts (
  user_id uuid primary key,
  words jsonb not null default '{}'::jsonb check (jsonb_typeof(words) = 'object' and octet_length(words::text) <= 400000),
  at timestamptz not null default now()
);
alter table public.site_drafts enable row level security;
revoke all on public.site_drafts from public, anon, authenticated;   -- reached through the functions below alone

-- The words an admin has not published, as {key: value} (null: back to the original), for that admin's preview. Replaces
-- the draft before it.
create or replace function public.site_draft_put(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 400000
     or exists (select 1 from jsonb_object_keys(p) k where length(k) > 80 or k !~ '^[a-z][a-zA-Z0-9_]*([.][a-zA-Z0-9_]+)*$') then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  insert into site_drafts (user_id, words, at) values (auth.uid(), p, now())
  on conflict (user_id) do update set words = excluded.words, at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.site_draft_put(jsonb) from public, anon, authenticated;
grant execute on function public.site_draft_put(jsonb) to authenticated;

create or replace function public.site_draft_get() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'words',
    coalesce((select d.words from site_drafts d where d.user_id = auth.uid() and d.at > now() - interval '24 hours'), '{}'::jsonb));
end $$;
revoke all on function public.site_draft_get() from public, anon, authenticated;
grant execute on function public.site_draft_get() to authenticated;

insert into supabase_migrations.schema_migrations (version, name) values ('20261231171700', 'sp170_w_site') on conflict do nothing;
commit;
notify pgrst, 'reload schema';

-- ============================================================================
-- 20261217120000_applications_tools
--
-- Staff Applications section, round of 2026-12-17 (the user: "do 1 2 3 5 6 7 8 9 10 11 12" from the list of
-- enhancements for the Applications section).
--
-- 1. changed_at on community_applications and learn_applications: set on every insert and update (a staff action
--    included), indexed. The staff list reads only the rows changed since its last read instead of the whole table
--    every minute. updated_at keeps its meaning (the applicant's own last sending), so the "Updated" sort is unchanged.
-- 2. _apps_ref_broadcast: every insert or update on either table sends {op, id, changed_at} (no row, no personal
--    data) on the private staff-ref topic, event = the table's name. Staff devices then read that change at once.
--    A failed send never fails the write.
-- 3. claimed_by / claimed_at on both tables + staff_app_claim(kind, id, by, on, force): "who is reviewing this".
--    A claim older than 15 minutes counts as free. A change of status clears the claim (the changed_at trigger).
-- 4. merged_into on both tables + staff_app_merge(kind, keep, drop[], by): the duplicates' answers fill the kept
--    application's blanks (never overwrite), the duplicates are hidden and point at the kept one. A pending kept
--    application cannot swallow a decided one.
-- 5. learn_applications.track_token + learn_track(token, cid, ctoken) (anon, throttled per network: 'learntrack',
--    60 in 10 minutes) + customer_learn_track(id, token): the learn-to-ride sign-up's status page, as
--    community_track does for community applications. The change link goes only to the signed-in owner.
--
-- Safe before the app: every addition is new; an older page ignores the new columns and the broadcast events.
-- Rollback:
--   drop trigger if exists app_changed_at on public.community_applications;
--   drop trigger if exists app_changed_at on public.learn_applications;
--   drop trigger if exists apps_ref_broadcast on public.community_applications;
--   drop trigger if exists apps_ref_broadcast on public.learn_applications;
--   drop function public._app_changed_at(), public._apps_ref_broadcast(),
--     public.staff_app_claim(text,uuid,text,boolean,boolean), public.staff_app_merge(text,uuid,uuid[],text),
--     public.learn_track(text,text,text), public.customer_learn_track(text,text);
--   alter table public.community_applications drop column changed_at, drop column claimed_by, drop column claimed_at,
--     drop column merged_into;
--   alter table public.learn_applications drop column changed_at, drop column claimed_by, drop column claimed_at,
--     drop column merged_into, drop column track_token;
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- ── 1. changed_at ───────────────────────────────────────────────────────────
alter table public.community_applications
  add column if not exists changed_at timestamptz not null default now(),
  add column if not exists claimed_by text,
  add column if not exists claimed_at timestamptz,
  add column if not exists merged_into uuid;
alter table public.learn_applications
  add column if not exists changed_at timestamptz not null default now(),
  add column if not exists claimed_by text,
  add column if not exists claimed_at timestamptz,
  add column if not exists merged_into uuid,
  add column if not exists track_token text not null default encode(extensions.gen_random_bytes(24), 'hex');

create index if not exists community_applications_changed_at_idx on public.community_applications (changed_at);
create index if not exists learn_applications_changed_at_idx on public.learn_applications (changed_at);
create unique index if not exists learn_applications_track_token_key on public.learn_applications (track_token);

comment on column public.community_applications.changed_at is 'Any change to the row, staff actions included: the staff list''s delta reads (20261217120000).';
comment on column public.learn_applications.changed_at is 'Any change to the row, staff actions included: the staff list''s delta reads (20261217120000).';
comment on column public.community_applications.claimed_by is 'The staff member reviewing it (staff_app_claim); free after 15 minutes (20261217120000).';
comment on column public.learn_applications.claimed_by is 'The staff member reviewing it (staff_app_claim); free after 15 minutes (20261217120000).';
comment on column public.community_applications.merged_into is 'A duplicate merged into this application (staff_app_merge), 20261217120000.';
comment on column public.learn_applications.merged_into is 'A duplicate merged into this sign-up (staff_app_merge), 20261217120000.';
comment on column public.learn_applications.track_token is 'The sign-up''s own address for its status page (learn_track), 20261217120000.';

create or replace function public._app_changed_at()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  new.changed_at := now();
  -- a decision ends the review: nobody is "reviewing" a decided application (20261217120000)
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.claimed_by := null;
    new.claimed_at := null;
  end if;
  return new;
end $function$;

drop trigger if exists app_changed_at on public.community_applications;
create trigger app_changed_at before insert or update on public.community_applications
  for each row execute function public._app_changed_at();
drop trigger if exists app_changed_at on public.learn_applications;
create trigger app_changed_at before insert or update on public.learn_applications
  for each row execute function public._app_changed_at();

-- ── 2. the live signal ──────────────────────────────────────────────────────
create or replace function public._apps_ref_broadcast()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  begin
    perform realtime.send(
      jsonb_build_object('op', tg_op, 'id', new.id, 'changed_at', new.changed_at),
      tg_table_name,   -- the event: community_applications | learn_applications
      'staff-ref',
      true             -- private: only staff join it (the staff-ref policy)
    );
  exception when others then
    null;            -- a lost signal costs a delay (the next read finds the row), never the write (20261217120000)
  end;
  return null;
end $function$;

drop trigger if exists apps_ref_broadcast on public.community_applications;
create trigger apps_ref_broadcast after insert or update on public.community_applications
  for each row execute function public._apps_ref_broadcast();
drop trigger if exists apps_ref_broadcast on public.learn_applications;
create trigger apps_ref_broadcast after insert or update on public.learn_applications
  for each row execute function public._apps_ref_broadcast();

-- ── 3. claim ────────────────────────────────────────────────────────────────
create or replace function public.staff_app_claim(p_kind text, p_id uuid, p_by text, p_on boolean default true,
                                                  p_force boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_tbl text;
  v_by text;
  v_at timestamptz;
  v_n int;
  v_me text := nullif(btrim(coalesce(p_by, '')), '');
begin
  if p_kind = 'community' then
    if not _staff_mod('community', true) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
    v_tbl := 'community_applications';
  elsif p_kind = 'learn' then
    if not is_staff() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
    v_tbl := 'learn_applications';
  else
    return jsonb_build_object('ok', false, 'error', 'kind');
  end if;
  if _staff_is_door() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if v_me is null then return jsonb_build_object('ok', false, 'error', 'by'); end if;

  execute format('select claimed_by, claimed_at from public.%I where id = $1 for update', v_tbl)
    into v_by, v_at using p_id;
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'gone'); end if;

  -- someone else's claim of the last 15 minutes holds, unless the caller takes it over on purpose
  if v_by is not null and v_at > now() - interval '15 minutes' and v_by <> v_me and not coalesce(p_force, false) then
    return jsonb_build_object('ok', false, 'error', 'held', 'claimed_by', v_by, 'claimed_at', v_at);
  end if;

  if coalesce(p_on, true) then
    execute format('update public.%I set claimed_by = $1, claimed_at = now() where id = $2', v_tbl) using v_me, p_id;
    return jsonb_build_object('ok', true, 'claimed_by', v_me, 'claimed_at', now());
  end if;
  execute format('update public.%I set claimed_by = null, claimed_at = null where id = $1', v_tbl) using p_id;
  return jsonb_build_object('ok', true, 'claimed_by', null, 'claimed_at', null);
end $function$;

-- ── 4. merge ────────────────────────────────────────────────────────────────
create or replace function public.staff_app_merge(p_kind text, p_keep uuid, p_drop uuid[], p_by text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_tbl text;
  v_cols text[];
  k jsonb;
  d jsonb;
  c text;
  v_filled text[] := '{}';
  v_n int := 0;
  v_set text;
  v_me text := nullif(btrim(coalesce(p_by, '')), '');
begin
  if p_kind = 'community' then
    if not _staff_mod('community', true) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
    v_tbl := 'community_applications';
    v_cols := array['phone', 'email', 'whatsapp_same', 'whatsapp', 'birth_date', 'gender', 'nationality', 'height',
                    'bike_type', 'own_bike', 'instagram', 'linkedin', 'profession', 'workplace', 'heard_from',
                    'customer_id', 'guardian'];
  elsif p_kind = 'learn' then
    if not is_staff() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
    v_tbl := 'learn_applications';
    v_cols := array['phone', 'email', 'whatsapp_same', 'whatsapp', 'birth_date', 'gender', 'nationality', 'height',
                    'instagram', 'linkedin', 'profession', 'workplace', 'heard_from', 'customer_id', 'notes'];
  else
    return jsonb_build_object('ok', false, 'error', 'kind');
  end if;
  if _staff_is_door() then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_keep is null or p_drop is null or cardinality(p_drop) = 0 or p_keep = any(p_drop) then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;

  execute format('select to_jsonb(t) from public.%I t where id = $1 and merged_into is null for update', v_tbl)
    into k using p_keep;
  if k is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;

  -- newest duplicate first: its answer wins a blank both of them filled
  for d in execute format('select to_jsonb(t) from public.%I t where id = any($1) and merged_into is null
                            order by created_at desc for update', v_tbl) using p_drop loop
    v_n := v_n + 1;
    if d->>'status' <> 'pending' and k->>'status' = 'pending' then
      return jsonb_build_object('ok', false, 'error', 'keep_decided');
    end if;
    foreach c in array v_cols loop
      if (k->c is null or k->c = 'null'::jsonb or k->>c = '')
         and d->c is not null and d->c <> 'null'::jsonb and coalesce(d->>c, '') <> '' then
        k := k || jsonb_build_object(c, d->c);
        v_filled := v_filled || c;
      end if;
    end loop;
  end loop;
  if v_n <> cardinality(p_drop) then return jsonb_build_object('ok', false, 'error', 'gone'); end if;

  if cardinality(v_filled) > 0 then
    select string_agg(format('%I', x), ', ') into v_set from unnest(v_filled) x;
    execute format('update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where id = $2',
                   v_tbl, v_set, v_set, v_tbl) using k, p_keep;
  end if;
  execute format('update public.%I set merged_into = $1, hidden_at = coalesce(hidden_at, now()),
                    hidden_by = coalesce(hidden_by, $2) where id = any($3)', v_tbl) using p_keep, v_me, p_drop;

  return jsonb_build_object('ok', true, 'merged', v_n, 'filled', to_jsonb(v_filled));
end $function$;

-- ── 5. learn-to-ride status page ────────────────────────────────────────────
create or replace function public.learn_track(p_token text, p_cid text default null, p_ctoken text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  a learn_applications%rowtype;
  v_own boolean;
  v_n int;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if not _ip_gate('learntrack', 60, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'throttled');
  end if;
  select * into a from learn_applications where track_token = p_token;
  if a.id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  -- a merged duplicate shows the sign-up it was merged into
  if a.merged_into is not null then
    select * into a from learn_applications where id = a.merged_into;
    if a.id is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  end if;
  v_n := case when jsonb_typeof(a.learners) = 'array' and jsonb_array_length(a.learners) > 0
              then jsonb_array_length(a.learners) else 1 end;
  /* the change link goes only to the owner's own signed-in account, as community_track (20261119000600) */
  v_own := a.customer_id is not null and p_cid is not null and p_ctoken is not null
           and a.customer_id = p_cid and _cust_token_ok(p_cid, p_ctoken);
  return jsonb_build_object('ok', true,
    'first', split_part(btrim(coalesce(a.name, '')), ' ', 1), 'lang', a.lang, 'status', a.status,
    'learners', v_n,
    'sent_at', a.created_at, 'updated_at', case when a.submissions > 1 then a.updated_at end,
    'decided_at', case when a.status <> 'pending' then a.decided_at end,
    'lesson', case when a.status in ('scheduled', 'done') and a.lesson_at is not null
                   then jsonb_build_object('at', a.lesson_at, 'place', a.lesson_place) end,
    'fix', case when v_own and a.status = 'pending' and a.fix_token is not null and a.fix_asked_at is not null
                     and a.fix_done_at is null
                then jsonb_build_object('asked_at', a.fix_asked_at, 'fields', to_jsonb(a.fix_fields), 'note', a.fix_note,
                                        'token', a.fix_token) end,
    'fix_done_at', a.fix_done_at);
end $function$;

create or replace function public.customer_learn_track(p_id text, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'denied');
  end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('track', x.track_token, 'status', x.status, 'sent_at', x.created_at)
                     order by x.created_at desc)
      from (select track_token, status, created_at from learn_applications
             where customer_id = p_id and merged_into is null
             order by created_at desc limit 5) x), '[]'::jsonb));
end $function$;

-- ── grants ──────────────────────────────────────────────────────────────────
revoke all on function public._app_changed_at() from public, anon, authenticated;
revoke all on function public._apps_ref_broadcast() from public, anon, authenticated;
revoke all on function public.staff_app_claim(text, uuid, text, boolean, boolean) from public, anon;
grant execute on function public.staff_app_claim(text, uuid, text, boolean, boolean) to authenticated;
revoke all on function public.staff_app_merge(text, uuid, uuid[], text) from public, anon;
grant execute on function public.staff_app_merge(text, uuid, uuid[], text) to authenticated;
revoke all on function public.learn_track(text, text, text) from public;
grant execute on function public.learn_track(text, text, text) to anon, authenticated;
revoke all on function public.customer_learn_track(text, text) from public;
grant execute on function public.customer_learn_track(text, text) to anon, authenticated;

-- ── check ───────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['public._apps_ref_broadcast()', 'public.staff_app_claim(text,uuid,text,boolean,boolean)',
      'public.staff_app_merge(text,uuid,uuid[],text)', 'public.learn_track(text,text,text)',
      'public.customer_learn_track(text,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.staff_app_claim(text,uuid,text,boolean,boolean)', 'execute')
     or has_function_privilege('anon', 'public.staff_app_merge(text,uuid,uuid[],text)', 'execute') then
    raise exception 'a staff function is open to anon';
  end if;
  if not has_function_privilege('anon', 'public.learn_track(text,text,text)', 'execute') then
    raise exception 'learn_track is closed to anon';
  end if;
  if (select count(*) from pg_trigger where tgname in ('app_changed_at', 'apps_ref_broadcast') and not tgisinternal) <> 4 then
    raise exception 'the four triggers are not all there';
  end if;
  if exists (select 1 from public.learn_applications where track_token is null or track_token !~ '^[0-9a-f]{48}$') then
    raise exception 'a learn sign-up has no track token';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261217120000', 'applications_tools')
on conflict (version) do nothing;

commit;

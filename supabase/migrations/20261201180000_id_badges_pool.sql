-- ============================================================================
-- ID badges, second step (the user, 2026-12-01: "i'd like the volunteers not to have badges made for them as i will
-- assign different volunteers to the same badge on different events so make it based on the number of the badge not
-- the name of the volunteer", and "show me a list with all the names as i want to add more").
--
--  1. A volunteer no longer holds a card of their own. The volunteer cards are NUMBERED cards (1, 2, 3 ...; their own
--     sequence) with no name: id_badge_holds says who carries which card on which day. The cards made for each
--     volunteer by 20261201150000 are deleted (nothing was printed from them) and the trigger that made them goes.
--  2. id_badge_holds(code, customer_id, day): one open hold a card. A hold stands until it is returned, given to
--     someone else, or its day has passed (Saudi time). The history stays, so a lost card names its last holder.
--  3. A team member with no staff login can hold a card too: id_badges.name / phone, typed by an admin. A staff card
--     has an account OR a typed name, never both.
--  4. Numbers are unique within a kind: staff 1.., volunteers 1...
--  5. staff_id_badge_lookup / _list answer the new shapes; staff_id_badge_assign(code, customer, day),
--     staff_id_badge_return(code) and staff_id_badge_pick() (admins and whoever may change Volunteers);
--     staff_id_badge_add(count) and staff_id_badge_person(code, name, title, phone) (admins).
--  6. Five volunteer cards to start with, where there are none (the user: "5").
--
-- Rollback: drop the six functions above that are new and public.id_badge_holds; alter table public.id_badges drop
--   column name, drop column phone; re-run 20261201150000 (it re-creates the per-volunteer cards and its functions).
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

-- ── 1. No card per volunteer ────────────────────────────────────────────────────────────────────────────────────
drop trigger if exists id_badge_vol_ai on public.volunteers;
drop function if exists public._id_badge_vol_ai();

alter table public.id_badges drop constraint if exists id_badges_holder;
do $drop$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'id_badges' and column_name = 'customer_id') then
    execute 'delete from public.id_badges where kind = ''volunteer''';
    execute 'alter table public.id_badges drop column customer_id';
  end if;
end $drop$;

-- ── 3. A typed name, for a team member with no login ────────────────────────────────────────────────────────────
alter table public.id_badges add column if not exists name text;
alter table public.id_badges add column if not exists phone text;
alter table public.id_badges drop constraint if exists id_badges_name_len;
alter table public.id_badges add constraint id_badges_name_len check (name is null or char_length(btrim(name)) between 1 and 80);
alter table public.id_badges drop constraint if exists id_badges_phone_len;
alter table public.id_badges add constraint id_badges_phone_len check (phone is null or char_length(phone) between 1 and 20);
alter table public.id_badges add constraint id_badges_holder check (
  (kind = 'staff' and ((user_id is not null) <> (name is not null)))
  or (kind = 'volunteer' and user_id is null and name is null));

-- ── 4. Numbers within a kind ────────────────────────────────────────────────────────────────────────────────────
alter table public.id_badges drop constraint if exists id_badges_badge_no_key;
alter table public.id_badges drop constraint if exists id_badges_kind_no_key;
alter table public.id_badges add constraint id_badges_kind_no_key unique (kind, badge_no);
create sequence if not exists public.id_badge_vol_no_seq;
revoke all on sequence public.id_badge_vol_no_seq from public, anon, authenticated;
select setval('public.id_badge_no_seq', greatest((select coalesce(max(badge_no), 0) from public.id_badges where kind = 'staff'), 1));

-- ── 2. Who carries which volunteer card ─────────────────────────────────────────────────────────────────────────
create table if not exists public.id_badge_holds (
  id          bigint generated always as identity primary key,
  code        text not null references public.id_badges(code) on update cascade on delete cascade,
  customer_id text not null references public.customers(id) on update cascade on delete cascade,
  day         date not null,
  assigned_at timestamptz not null default now(),
  assigned_by uuid,
  returned_at timestamptz,
  returned_by uuid
);
alter table public.id_badge_holds enable row level security;
revoke all on table public.id_badge_holds from public, anon, authenticated;
create unique index if not exists id_badge_holds_one_open on public.id_badge_holds (code) where returned_at is null;
create index if not exists id_badge_holds_customer on public.id_badge_holds (customer_id);
comment on table public.id_badge_holds is
  'Which volunteer carries which numbered volunteer card, and on which day. Read and written only through the staff_id_badge_* functions (20261201180000).';

-- ── 5. What a scan shows ────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_id_badge_lookup(p_code text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'auth'
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_today date := (now() at time zone 'Asia/Riyadh')::date;
  v_b public.id_badges;
  v_h public.id_badge_holds;
  v_who jsonb;
  v_last jsonb;
  v_ok boolean;
  v_assigned boolean;
begin
  if not is_staff() or _staff_is_door() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  select * into v_b from id_badges b where b.code = v_code;
  if not found then return jsonb_build_object('found', false); end if;
  update id_badges b set scans = b.scans + 1, last_scan_at = now(), last_scan_by = auth.uid() where b.code = v_b.code;
  if v_b.kind = 'staff' and v_b.user_id is not null then
    select jsonb_build_object(
             'user_id', s.user_id,
             'name', coalesce(nullif(btrim(s.display_name), ''), u.email::text),
             'role', s.role,
             'email', u.email,
             'phone', (select p.phone from staff_phones p where lower(p.email) = lower(u.email::text) order by p.phone limit 1),
             'photo', s.photo,
             'since', s.added_at,
             'last_sign_in', u.last_sign_in_at,
             'disabled_at', s.disabled_at,
             'modules_view', to_jsonb(s.modules_view),
             'part_timer', exists (select 1 from part_timers t where t.user_id = s.user_id and t.active)),
           s.disabled_at is null
      into v_who, v_ok
      from staff s left join auth.users u on u.id = s.user_id
     where s.user_id = v_b.user_id;
  elsif v_b.kind = 'staff' then
    v_who := jsonb_build_object('name', v_b.name, 'phone', v_b.phone, 'since', v_b.issued_at, 'no_account', true);
    v_ok := true;
  else
    select * into v_h from id_badge_holds h
     where h.code = v_b.code and h.returned_at is null and h.day >= v_today;
    v_assigned := found;
    if v_assigned then
      select jsonb_build_object(
               'customer_id', c.id,
               'name', c.name,
               'name_ar', c.name_ar,
               'role', 'volunteer',
               'email', c.email,
               'phone', c.phone,
               'whatsapp', v.whatsapp,
               'photo', c.photo,
               'day', v_h.day,
               'since', coalesce(v.decided_at, v.created_at),
               'status', v.status,
               'hours', coalesce(c.volunteer_hours, 0),
               'events', (select count(*) from volunteer_shifts s where s.customer_id = c.id and s.status = 'done'),
               'last_shift', (select max(s.clock_in) from volunteer_shifts s where s.customer_id = c.id),
               'skills', v.skills,
               'shirt', v.shirt,
               'days', to_jsonb(v.days),
               'gender', c.gender,
               'nationality', c.nationality,
               'city', c.city,
               'blood_type', c.blood_type,
               'emergency_name', c.emergency_name,
               'emergency_phone', c.emergency_phone,
               'emergency_relation', c.emergency_relation),
             coalesce(v.status = 'active' and (v.expires_on is null or v.expires_on >= v_today), false)
        into v_who, v_ok
        from customers c left join volunteers v on v.customer_id = c.id
       where c.id = v_h.customer_id;
    else
      v_ok := false;
      select jsonb_build_object('name', c.name, 'day', h.day) into v_last
        from id_badge_holds h join customers c on c.id = h.customer_id
       where h.code = v_b.code order by h.assigned_at desc limit 1;
    end if;
  end if;
  return jsonb_build_object(
    'found', true, 'code', v_b.code, 'kind', v_b.kind, 'badge_no', v_b.badge_no, 'title', v_b.title,
    'issued_at', v_b.issued_at, 'revoked_at', v_b.revoked_at,
    'assigned', v_assigned, 'last', v_last,
    'valid', v_b.revoked_at is null and coalesce(v_ok, false),
    'who', coalesce(v_who, '{}'::jsonb));
end $$;
revoke execute on function public.staff_id_badge_lookup(text) from public, anon;
grant execute on function public.staff_id_badge_lookup(text) to authenticated;

-- ── The Team page's list: the team first, then the numbered volunteer cards ─────────────────────────────────────
create or replace function public.staff_id_badge_list()
returns jsonb
language plpgsql stable security definer set search_path to 'public', 'auth'
as $$
declare v_today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if not (is_admin() or _staff_owner()) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.g, x.n)
      from (
        select 0 as g, b.badge_no as n, jsonb_build_object(
                 'code', b.code, 'kind', b.kind, 'badge_no', b.badge_no, 'title', b.title, 'revoked_at', b.revoked_at,
                 'issued_at', b.issued_at, 'scans', b.scans, 'last_scan_at', b.last_scan_at,
                 'holder', b.user_id::text,
                 'name', coalesce(b.name, nullif(btrim(s.display_name), ''), u.email::text),
                 'role', s.role, 'email', u.email,
                 'phone', coalesce(b.phone, (select p.phone from staff_phones p where lower(p.email) = lower(u.email::text) order by p.phone limit 1)),
                 'no_account', b.user_id is null,
                 'off', coalesce(s.disabled_at is not null, false)) as j
          from id_badges b left join staff s on s.user_id = b.user_id left join auth.users u on u.id = s.user_id
         where b.kind = 'staff'
        union all
        select 1, b.badge_no, jsonb_build_object(
                 'code', b.code, 'kind', b.kind, 'badge_no', b.badge_no, 'title', null, 'revoked_at', b.revoked_at,
                 'issued_at', b.issued_at, 'scans', b.scans, 'last_scan_at', b.last_scan_at,
                 'holder', h.customer_id, 'name', c.name, 'phone', c.phone, 'day', h.day,
                 'no_account', false, 'off', false)
          from id_badges b
          left join id_badge_holds h on h.code = b.code and h.returned_at is null and h.day >= v_today
          left join customers c on c.id = h.customer_id
         where b.kind = 'volunteer'
      ) x), '[]'::jsonb);
end $$;
revoke execute on function public.staff_id_badge_list() from public, anon;
grant execute on function public.staff_id_badge_list() to authenticated;

-- ── A volunteer card goes to a volunteer for a day, and comes back ──────────────────────────────────────────────
create or replace function public.staff_id_badge_assign(p_code text, p_customer text, p_day date)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare
  v_day date := greatest(coalesce(p_day, (now() at time zone 'Asia/Riyadh')::date), (now() at time zone 'Asia/Riyadh')::date);
  v_b public.id_badges;
begin
  if not (is_admin() or _staff_mod('volunteers', true)) then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  select * into v_b from id_badges b where b.code = lower(btrim(coalesce(p_code, ''))) and b.kind = 'volunteer';
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if v_b.revoked_at is not null then raise exception 'BADGE_CANCELLED' using errcode = 'P0001'; end if;
  if not exists (select 1 from volunteers v where v.customer_id = p_customer and v.status = 'active') then
    raise exception 'VOL_NOT_ACTIVE' using errcode = 'P0001';
  end if;
  -- the card's open hold ends, and so does another card this volunteer carries that day: one card a person, one person a card
  update id_badge_holds h set returned_at = now(), returned_by = auth.uid()
   where h.returned_at is null
     and (h.code = v_b.code or (h.customer_id = p_customer and h.day = v_day));
  insert into id_badge_holds (code, customer_id, day, assigned_by) values (v_b.code, p_customer, v_day, auth.uid());
  return jsonb_build_object('code', v_b.code, 'badge_no', v_b.badge_no, 'customer_id', p_customer, 'day', v_day);
end $$;
revoke execute on function public.staff_id_badge_assign(text, text, date) from public, anon;
grant execute on function public.staff_id_badge_assign(text, text, date) to authenticated;

create or replace function public.staff_id_badge_return(p_code text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_n integer;
begin
  if not (is_admin() or _staff_mod('volunteers', true)) then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  update id_badge_holds h set returned_at = now(), returned_by = auth.uid()
   where h.code = lower(btrim(coalesce(p_code, ''))) and h.returned_at is null;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'returned', v_n);
end $$;
revoke execute on function public.staff_id_badge_return(text) from public, anon;
grant execute on function public.staff_id_badge_return(text) to authenticated;

-- The volunteers a card can go to: the active ones, by name.
create or replace function public.staff_id_badge_pick()
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if not (is_admin() or _staff_mod('volunteers', true)) then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'phone', c.phone) order by lower(c.name), c.id)
      from volunteers v join customers c on c.id = v.customer_id
     where v.status = 'active'), '[]'::jsonb);
end $$;
revoke execute on function public.staff_id_badge_pick() from public, anon;
grant execute on function public.staff_id_badge_pick() to authenticated;

-- ── More volunteer cards, and a team member with no login ───────────────────────────────────────────────────────
create or replace function public.staff_id_badge_add(p_count integer)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_i integer; v_n integer := least(greatest(coalesce(p_count, 0), 0), 50);
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  for v_i in 1..v_n loop
    insert into id_badges (code, kind, badge_no, issued_by)
    values (_id_badge_code(), 'volunteer', nextval('public.id_badge_vol_no_seq')::integer, auth.uid());
  end loop;
  return jsonb_build_object('added', v_n);
end $$;
revoke execute on function public.staff_id_badge_add(integer) from public, anon;
grant execute on function public.staff_id_badge_add(integer) to authenticated;

create or replace function public.staff_id_badge_person(p_code text, p_name text, p_title text, p_phone text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare
  v_name text := nullif(left(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')), 80), '');
  v_title text := nullif(left(btrim(coalesce(p_title, '')), 60), '');
  v_phone text := nullif(left(btrim(coalesce(p_phone, '')), 20), '');
  v_code text := nullif(lower(btrim(coalesce(p_code, ''))), '');
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if v_name is null then raise exception 'NAME_REQUIRED' using errcode = 'P0001'; end if;
  if v_code is null then
    insert into id_badges (code, kind, name, title, phone, issued_by)
    values (_id_badge_code(), 'staff', v_name, v_title, v_phone, auth.uid())
    returning code into v_code;
  else
    update id_badges b set name = v_name, title = v_title, phone = v_phone
     where b.code = v_code and b.kind = 'staff' and b.user_id is null;
    if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
  return jsonb_build_object('code', v_code, 'name', v_name, 'title', v_title, 'phone', v_phone);
end $$;
revoke execute on function public.staff_id_badge_person(text, text, text, text) from public, anon;
grant execute on function public.staff_id_badge_person(text, text, text, text) to authenticated;

-- ── 6. Five volunteer cards to start with ───────────────────────────────────────────────────────────────────────
do $five$
declare v_i integer;
begin
  if not exists (select 1 from public.id_badges where kind = 'volunteer') then
    for v_i in 1..5 loop
      insert into public.id_badges (code, kind, badge_no)
      values (public._id_badge_code(), 'volunteer', nextval('public.id_badge_vol_no_seq')::integer);
    end loop;
  end if;
end $five$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201180000', 'id_badges_pool')
on conflict (version) do nothing;

commit;

-- Check (read only): the volunteer cards are numbered 1..5 with no holder, the team's cards are untouched, nobody
-- may read either table, the functions are definer, and the ledger row is ours.
select (select count(*) from public.id_badges where kind = 'staff') as staff_cards,
       (select string_agg(badge_no::text, ',' order by badge_no) from public.id_badges where kind = 'volunteer') as volunteer_numbers,
       (select count(*) from public.id_badge_holds) as holds,
       (select relrowsecurity from pg_class where oid = 'public.id_badge_holds'::regclass) as holds_rls,
       has_table_privilege('authenticated', 'public.id_badge_holds', 'select') as authenticated_reads,
       not exists (select 1 from pg_trigger where tgname = 'id_badge_vol_ai') as volunteer_trigger_gone;
select p.proname, p.prosecdef as definer,
       has_function_privilege('anon', p.oid, 'execute') as anon_runs,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_runs
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname like any (array['staff\_id\_badge\_%', '\_id\_badge\_%']) order by 1;
select version, name from supabase_migrations.schema_migrations where version = '20261201180000';

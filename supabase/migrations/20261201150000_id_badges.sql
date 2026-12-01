-- ============================================================================
-- ID badges for the team and the volunteers (the user, 2026-12-01: "i am designing badges i want the rear side of it
-- to include a qr code that shows all the info of the person to staff or admins only the full name and all details of
-- their staff account and i want all badges to be linked to their staff accounts").
--
-- Every staff account and every active volunteer holds ONE badge row. The QR printed on the back of the card holds
-- only an address with the badge's random code (https://staff.micromobility.sa/?id=<code>): no name, no number, no
-- detail of the person is in the QR itself. The details are read here, by a signed-in staff account, at scan time.
--
--  1. id_badges: the code (12 characters, random), who holds it (a staff account OR a volunteer, never both), the
--     number printed on the card (badge_no, one sequence for everyone), the job title printed under the name, and
--     whether the card was cancelled. Nobody reads the table directly: RLS is on, no policy, no grant.
--  2. A badge is issued by itself: a new staff account (any role but the old blood-donation 'volunteer' role) and a
--     volunteer who becomes active get a row from a trigger. Everyone there today gets one now.
--  3. staff_id_badge_lookup(code): what a scan shows. Any signed-in staff account but the Door role; a rider, a
--     volunteer on the portal or a signed-out visitor is refused (STAFF_ONLY). It counts the scan.
--  4. staff_id_badge_list(): the Team page's list (admins and the Owner role).
--  5. staff_id_badge_set(code, title, cancelled) and staff_id_badge_replace(code): admins. Replace gives the same
--     person and number a NEW code, so a lost card's QR stops opening anything.
--
-- A volunteer's row follows the volunteers row (on update cascade): merging two accounts moves the badge with it.
--
-- Rollback:
--   drop trigger if exists id_badge_staff_ai on public.staff;
--   drop trigger if exists id_badge_vol_ai on public.volunteers;
--   drop function if exists public.staff_id_badge_lookup(text), public.staff_id_badge_list(),
--     public.staff_id_badge_set(text, text, boolean), public.staff_id_badge_replace(text),
--     public._id_badge_staff_ai(), public._id_badge_vol_ai(), public._id_badge_code();
--   drop table if exists public.id_badges;
--   drop sequence if exists public.id_badge_no_seq;
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

create sequence if not exists public.id_badge_no_seq;
revoke all on sequence public.id_badge_no_seq from public, anon, authenticated;

create table if not exists public.id_badges (
  code         text primary key,
  kind         text not null,
  user_id      uuid unique references public.staff(user_id) on delete cascade,
  customer_id  text unique references public.volunteers(customer_id) on update cascade on delete cascade,
  badge_no     integer not null unique default nextval('public.id_badge_no_seq'),
  title        text,
  revoked_at   timestamptz,
  issued_at    timestamptz not null default now(),
  issued_by    uuid,
  scans        integer not null default 0,
  last_scan_at timestamptz,
  last_scan_by uuid,
  constraint id_badges_code_shape check (code ~ '^[a-hjkmnp-z2-9]{12}$'),
  constraint id_badges_kind check (kind in ('staff', 'volunteer')),
  constraint id_badges_holder check (
    (kind = 'staff' and user_id is not null and customer_id is null)
    or (kind = 'volunteer' and customer_id is not null and user_id is null)),
  constraint id_badges_title_len check (title is null or char_length(title) between 1 and 60)
);
alter table public.id_badges enable row level security;
revoke all on table public.id_badges from public, anon, authenticated;
alter sequence public.id_badge_no_seq owned by public.id_badges.badge_no;
comment on table public.id_badges is
  'The team''s and the volunteers'' ID cards: the QR code on the back, its holder, the printed number. Read and written only through the staff_id_badge_* functions (20261201150000).';

-- ── The code: 12 characters of a 31-letter alphabet without the look-alikes (i l o 0 1) ─────────────────────────
create or replace function public._id_badge_code()
returns text
language plpgsql volatile security definer set search_path to 'public', 'extensions'
as $$
declare
  v_abc constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  v_raw bytea;
  v_out text;
  v_i int;
begin
  loop
    v_raw := gen_random_bytes(12);
    v_out := '';
    for v_i in 0..11 loop
      v_out := v_out || substr(v_abc, 1 + get_byte(v_raw, v_i) % 31, 1);
    end loop;
    exit when not exists (select 1 from id_badges b where b.code = v_out);
  end loop;
  return v_out;
end $$;
revoke execute on function public._id_badge_code() from public, anon, authenticated;

-- ── Issued by itself ────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public._id_badge_staff_ai()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  if new.role is distinct from 'volunteer' then
    insert into id_badges (code, kind, user_id, issued_by)
    values (_id_badge_code(), 'staff', new.user_id, auth.uid())
    on conflict (user_id) do nothing;
  end if;
  return null;
end $$;
revoke execute on function public._id_badge_staff_ai() from public, anon, authenticated;
drop trigger if exists id_badge_staff_ai on public.staff;
create trigger id_badge_staff_ai after insert or update of role on public.staff
  for each row execute function public._id_badge_staff_ai();

create or replace function public._id_badge_vol_ai()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  if new.status = 'active' then
    insert into id_badges (code, kind, customer_id, issued_by)
    values (_id_badge_code(), 'volunteer', new.customer_id, auth.uid())
    on conflict (customer_id) do nothing;
  end if;
  return null;
end $$;
revoke execute on function public._id_badge_vol_ai() from public, anon, authenticated;
drop trigger if exists id_badge_vol_ai on public.volunteers;
create trigger id_badge_vol_ai after insert or update of status on public.volunteers
  for each row execute function public._id_badge_vol_ai();

-- Everyone there today, the team first (oldest account first), then the active volunteers: the numbers follow that order.
do $fill$
declare r record;
begin
  for r in select s.user_id from public.staff s
            where s.role is distinct from 'volunteer'
              and not exists (select 1 from public.id_badges b where b.user_id = s.user_id)
            order by s.added_at, s.user_id loop
    insert into public.id_badges (code, kind, user_id) values (public._id_badge_code(), 'staff', r.user_id);
  end loop;
  for r in select v.customer_id from public.volunteers v
            where v.status = 'active'
              and not exists (select 1 from public.id_badges b where b.customer_id = v.customer_id)
            order by coalesce(v.decided_at, v.created_at), v.customer_id loop
    insert into public.id_badges (code, kind, customer_id) values (public._id_badge_code(), 'volunteer', r.customer_id);
  end loop;
end $fill$;

-- ── What a scan shows ───────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_id_badge_lookup(p_code text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'auth'
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_b public.id_badges;
  v_who jsonb;
  v_ok boolean;
begin
  if not is_staff() or _staff_is_door() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  select * into v_b from id_badges b where b.code = v_code;
  if not found then return jsonb_build_object('found', false); end if;
  update id_badges b set scans = b.scans + 1, last_scan_at = now(), last_scan_by = auth.uid() where b.code = v_b.code;
  if v_b.kind = 'staff' then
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
  else
    select jsonb_build_object(
             'customer_id', c.id,
             'name', c.name,
             'name_ar', c.name_ar,
             'role', 'volunteer',
             'email', c.email,
             'phone', c.phone,
             'whatsapp', v.whatsapp,
             'photo', c.photo,
             'since', coalesce(v.decided_at, v.created_at),
             'status', v.status,
             'expires_on', v.expires_on,
             'hours', coalesce(c.volunteer_hours, 0),
             'events', (select count(*) from volunteer_shifts h where h.customer_id = v.customer_id and h.status = 'done'),
             'last_shift', (select max(h.clock_in) from volunteer_shifts h where h.customer_id = v.customer_id),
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
           v.status = 'active' and (v.expires_on is null or v.expires_on >= (now() at time zone 'Asia/Riyadh')::date)
      into v_who, v_ok
      from volunteers v join customers c on c.id = v.customer_id
     where v.customer_id = v_b.customer_id;
  end if;
  return jsonb_build_object(
    'found', true, 'code', v_b.code, 'kind', v_b.kind, 'badge_no', v_b.badge_no, 'title', v_b.title,
    'issued_at', v_b.issued_at, 'revoked_at', v_b.revoked_at,
    'valid', v_b.revoked_at is null and coalesce(v_ok, false),
    'who', coalesce(v_who, '{}'::jsonb));
end $$;
revoke execute on function public.staff_id_badge_lookup(text) from public, anon;
grant execute on function public.staff_id_badge_lookup(text) to authenticated;

-- ── The Team page's list ────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_id_badge_list()
returns jsonb
language plpgsql stable security definer set search_path to 'public', 'auth'
as $$
begin
  if not (is_admin() or _staff_owner()) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.n)
      from (
        select b.badge_no as n, jsonb_build_object(
                 'code', b.code, 'kind', b.kind, 'badge_no', b.badge_no, 'title', b.title, 'revoked_at', b.revoked_at,
                 'issued_at', b.issued_at, 'scans', b.scans, 'last_scan_at', b.last_scan_at,
                 'holder', s.user_id::text,
                 'name', coalesce(nullif(btrim(s.display_name), ''), u.email::text),
                 'role', s.role, 'email', u.email,
                 'phone', (select p.phone from staff_phones p where lower(p.email) = lower(u.email::text) order by p.phone limit 1),
                 'off', s.disabled_at is not null) as j
          from id_badges b join staff s on s.user_id = b.user_id left join auth.users u on u.id = s.user_id
        union all
        select b.badge_no, jsonb_build_object(
                 'code', b.code, 'kind', b.kind, 'badge_no', b.badge_no, 'title', b.title, 'revoked_at', b.revoked_at,
                 'issued_at', b.issued_at, 'scans', b.scans, 'last_scan_at', b.last_scan_at,
                 'holder', v.customer_id,
                 'name', c.name,
                 'role', 'volunteer', 'email', c.email,
                 'phone', coalesce(nullif(btrim(v.whatsapp), ''), c.phone),
                 'off', v.status <> 'active')
          from id_badges b join volunteers v on v.customer_id = b.customer_id join customers c on c.id = v.customer_id
      ) x), '[]'::jsonb);
end $$;
revoke execute on function public.staff_id_badge_list() from public, anon;
grant execute on function public.staff_id_badge_list() to authenticated;

-- ── The title under the name, and cancelling a card ─────────────────────────────────────────────────────────────
create or replace function public.staff_id_badge_set(p_code text, p_title text, p_revoked boolean)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_b public.id_badges;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  update id_badges b
     set title = nullif(left(btrim(coalesce(p_title, '')), 60), ''),
         revoked_at = case when coalesce(p_revoked, false) then coalesce(b.revoked_at, now()) else null end
   where b.code = lower(btrim(coalesce(p_code, '')))
  returning b.* into v_b;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object('code', v_b.code, 'title', v_b.title, 'revoked_at', v_b.revoked_at);
end $$;
revoke execute on function public.staff_id_badge_set(text, text, boolean) from public, anon;
grant execute on function public.staff_id_badge_set(text, text, boolean) to authenticated;

-- ── A lost card: the same person and number, a new code. The old QR opens nothing from now on. ──────────────────
create or replace function public.staff_id_badge_replace(p_code text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_b public.id_badges;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  update id_badges b
     set code = _id_badge_code(), issued_at = now(), issued_by = auth.uid(),
         scans = 0, last_scan_at = null, last_scan_by = null, revoked_at = null
   where b.code = lower(btrim(coalesce(p_code, '')))
  returning b.* into v_b;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object('code', v_b.code, 'badge_no', v_b.badge_no, 'issued_at', v_b.issued_at);
end $$;
revoke execute on function public.staff_id_badge_replace(text) from public, anon;
grant execute on function public.staff_id_badge_replace(text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201150000', 'id_badges')
on conflict (version) do nothing;

commit;

-- Check (read only): one badge per staff account and per active volunteer, nobody may read the table, the functions
-- are definer, and the ledger row is ours.
select (select count(*) from public.staff where role is distinct from 'volunteer') as staff_accounts,
       (select count(*) from public.id_badges where kind = 'staff') as staff_badges,
       (select count(*) from public.volunteers where status = 'active') as active_volunteers,
       (select count(*) from public.id_badges where kind = 'volunteer') as volunteer_badges,
       (select relrowsecurity from pg_class where oid = 'public.id_badges'::regclass) as rls,
       has_table_privilege('authenticated', 'public.id_badges', 'select') as authenticated_reads,
       has_table_privilege('anon', 'public.id_badges', 'select') as anon_reads;
select p.proname, p.prosecdef as definer,
       has_function_privilege('anon', p.oid, 'execute') as anon_runs,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_runs
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname like any (array['staff\_id\_badge\_%', '\_id\_badge\_%']) order by 1;
select version, name from supabase_migrations.schema_migrations where version = '20261201150000';

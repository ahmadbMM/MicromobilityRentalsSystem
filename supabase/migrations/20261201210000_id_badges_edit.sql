-- ============================================================================
-- ID badges, third step (the user, 2026-12-01: "allow me to edit all id badges info whenever i want to", and their
-- answers: keep and edit the Arabic name, the mobile number, a photo and the card's colour on each card; a name
-- changed here is the account's name everywhere; admins only; a card whose printed details changed is marked
-- "Needs reprint" until an admin clears it. Also "remove the cancelled ones": a card can be removed.)
--
--  1. id_badges gains name_ar, photo, colour ('dark' | 'green', the two cards of the user's design), reprint_at,
--     edited_at, edited_by. phone may now sit on an account's card too (a contact number, apart from the sign-in one).
--  2. staff_id_badge_edit(code, patch): admins. With no code it makes a card: for a staff account that has none
--     (patch.user_id) or for a team member with no login (patch.name). The patch's keys - name, name_ar, title, phone,
--     photo, colour, reprint - are applied one by one; a key that is absent changes nothing. For an account's card
--     `name` writes staff.display_name (the name the whole app shows). A change of name, Arabic name or colour stamps
--     reprint_at; {"reprint": false} clears it. A volunteer card (numbered, no name) takes colour and reprint only.
--  3. staff_id_badge_delete(code): admins. The card and its holds go; the QR opens nothing.
--  4. staff_id_badge_spare(): the staff accounts with no card, for the Add dialog.
--  5. staff_id_badge_lookup / _list answer the new fields.
--
-- Rollback: re-run 20261201180000's staff_id_badge_lookup and staff_id_badge_list; drop the three new functions;
--   alter table public.id_badges drop column name_ar, drop column photo, drop column colour, drop column reprint_at,
--   drop column edited_at, drop column edited_by.
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

alter table public.id_badges add column if not exists name_ar text;
alter table public.id_badges add column if not exists photo text;
alter table public.id_badges add column if not exists colour text;
alter table public.id_badges add column if not exists reprint_at timestamptz;
alter table public.id_badges add column if not exists edited_at timestamptz;
alter table public.id_badges add column if not exists edited_by uuid;
alter table public.id_badges drop constraint if exists id_badges_name_ar_len;
alter table public.id_badges add constraint id_badges_name_ar_len check (name_ar is null or char_length(btrim(name_ar)) between 1 and 80);
alter table public.id_badges drop constraint if exists id_badges_photo_shape;
alter table public.id_badges add constraint id_badges_photo_shape check (
  photo is null or (char_length(photo) <= 90000 and (photo like 'https://%' or photo like 'data:image/%')));
alter table public.id_badges drop constraint if exists id_badges_colour;
alter table public.id_badges add constraint id_badges_colour check (colour is null or colour in ('dark', 'green'));

-- ── Make a card, or change what it holds ────────────────────────────────────────────────────────────────────────
create or replace function public.staff_id_badge_edit(p_code text, p_patch jsonb)
returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'auth'
as $$
declare
  v_p jsonb := coalesce(p_patch, '{}'::jsonb);
  v_code text := nullif(lower(btrim(coalesce(p_code, ''))), '');
  v_b public.id_badges;
  v_user uuid;
  v_name text;
  v_was text;
  v_txt text;
  v_print boolean := false;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if jsonb_typeof(v_p) <> 'object' then raise exception 'BAD_PATCH' using errcode = 'P0001'; end if;
  if v_p ? 'name' then
    v_name := nullif(left(btrim(regexp_replace(coalesce(v_p ->> 'name', ''), '\s+', ' ', 'g')), 80), '');
  end if;

  if v_code is null then
    -- a new card: an account that has none, or a team member with no login
    if nullif(v_p ->> 'user_id', '') is not null then
      v_user := (v_p ->> 'user_id')::uuid;
      if not exists (select 1 from staff s where s.user_id = v_user and s.role is distinct from 'volunteer') then
        raise exception 'NO_SUCH_STAFF' using errcode = 'P0002';
      end if;
      if exists (select 1 from id_badges b where b.user_id = v_user) then
        raise exception 'HAS_BADGE' using errcode = 'P0001';
      end if;
      insert into id_badges (code, kind, user_id, issued_by)
      values (_id_badge_code(), 'staff', v_user, auth.uid()) returning * into v_b;
    else
      if v_name is null then raise exception 'NAME_REQUIRED' using errcode = 'P0001'; end if;
      insert into id_badges (code, kind, name, issued_by)
      values (_id_badge_code(), 'staff', v_name, auth.uid()) returning * into v_b;
    end if;
  else
    select * into v_b from id_badges b where b.code = v_code for update;
    if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  end if;

  if v_b.kind = 'staff' then
    if v_p ? 'name' then
      if v_name is null then raise exception 'NAME_REQUIRED' using errcode = 'P0001'; end if;
      if v_b.user_id is not null then
        -- the account's own name: Team, the log and the card all read this one
        select nullif(btrim(s.display_name), '') into v_was from staff s where s.user_id = v_b.user_id;
        v_name := left(v_name, 40);  -- the length Settings allows an account's name
        if v_was is distinct from v_name then
          update staff s set display_name = v_name where s.user_id = v_b.user_id;
          v_print := v_code is not null;
        end if;
      elsif v_b.name is distinct from v_name then
        v_print := v_code is not null;
        v_b.name := v_name;
      end if;
    end if;
    if v_p ? 'name_ar' then
      v_txt := nullif(left(btrim(regexp_replace(coalesce(v_p ->> 'name_ar', ''), '\s+', ' ', 'g')), 80), '');
      if v_b.name_ar is distinct from v_txt then v_print := v_code is not null; end if;
      v_b.name_ar := v_txt;
    end if;
    if v_p ? 'title' then v_b.title := nullif(left(btrim(coalesce(v_p ->> 'title', '')), 60), ''); end if;
    if v_p ? 'phone' then v_b.phone := nullif(left(btrim(coalesce(v_p ->> 'phone', '')), 20), ''); end if;
    if v_p ? 'photo' then v_b.photo := nullif(btrim(coalesce(v_p ->> 'photo', '')), ''); end if;
  end if;
  if v_p ? 'colour' then
    v_txt := nullif(lower(btrim(coalesce(v_p ->> 'colour', ''))), '');
    if v_txt is not null and v_txt not in ('dark', 'green') then raise exception 'BAD_COLOUR' using errcode = 'P0001'; end if;
    if v_b.colour is distinct from v_txt then v_print := v_code is not null; end if;
    v_b.colour := v_txt;
  end if;
  if v_print then v_b.reprint_at := now(); end if;
  if v_p ? 'reprint' and coalesce((v_p ->> 'reprint')::boolean, true) = false then v_b.reprint_at := null; end if;

  update id_badges b
     set name = v_b.name, name_ar = v_b.name_ar, title = v_b.title, phone = v_b.phone, photo = v_b.photo,
         colour = v_b.colour, reprint_at = v_b.reprint_at, edited_at = now(), edited_by = auth.uid()
   where b.code = v_b.code;
  return jsonb_build_object('code', v_b.code, 'kind', v_b.kind, 'badge_no', v_b.badge_no, 'reprint_at', v_b.reprint_at);
end $$;
revoke execute on function public.staff_id_badge_edit(text, jsonb) from public, anon;
grant execute on function public.staff_id_badge_edit(text, jsonb) to authenticated;

create or replace function public.staff_id_badge_delete(p_code text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_n integer;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  delete from id_badges b where b.code = lower(btrim(coalesce(p_code, '')));
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.staff_id_badge_delete(text) from public, anon;
grant execute on function public.staff_id_badge_delete(text) to authenticated;

-- The staff accounts that hold no card (one was removed, or the account is older than the cards).
create or replace function public.staff_id_badge_spare()
returns jsonb
language plpgsql stable security definer set search_path to 'public', 'auth'
as $$
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'user_id', s.user_id, 'name', coalesce(nullif(btrim(s.display_name), ''), u.email::text),
             'email', u.email, 'off', s.disabled_at is not null)
           order by lower(coalesce(nullif(btrim(s.display_name), ''), u.email::text)))
      from staff s left join auth.users u on u.id = s.user_id
     where s.role is distinct from 'volunteer'
       and not exists (select 1 from id_badges b where b.user_id = s.user_id)), '[]'::jsonb);
end $$;
revoke execute on function public.staff_id_badge_spare() from public, anon;
grant execute on function public.staff_id_badge_spare() to authenticated;

-- ── What a scan shows, with the card's own details ──────────────────────────────────────────────────────────────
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
             'name_ar', v_b.name_ar,
             'role', s.role,
             'email', u.email,
             'phone', coalesce(v_b.phone, (select p.phone from staff_phones p where lower(p.email) = lower(u.email::text) order by p.phone limit 1)),
             'photo', coalesce(v_b.photo, s.photo),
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
    v_who := jsonb_build_object('name', v_b.name, 'name_ar', v_b.name_ar, 'phone', v_b.phone, 'photo', v_b.photo,
                                'since', v_b.issued_at, 'no_account', true);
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
    'colour', v_b.colour, 'issued_at', v_b.issued_at, 'revoked_at', v_b.revoked_at,
    'assigned', v_assigned, 'last', v_last,
    'valid', v_b.revoked_at is null and coalesce(v_ok, false),
    'who', coalesce(v_who, '{}'::jsonb));
end $$;
revoke execute on function public.staff_id_badge_lookup(text) from public, anon;
grant execute on function public.staff_id_badge_lookup(text) to authenticated;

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
                 'name_ar', b.name_ar, 'colour', b.colour, 'reprint_at', b.reprint_at,
                 'photo', coalesce(b.photo, s.photo), 'own_phone', b.phone,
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
                 'colour', b.colour, 'reprint_at', b.reprint_at,
                 'no_account', false, 'off', false)
          from id_badges b
          left join id_badge_holds h on h.code = b.code and h.returned_at is null and h.day >= v_today
          left join customers c on c.id = h.customer_id
         where b.kind = 'volunteer'
      ) x), '[]'::jsonb);
end $$;
revoke execute on function public.staff_id_badge_list() from public, anon;
grant execute on function public.staff_id_badge_list() to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201210000', 'id_badges_edit')
on conflict (version) do nothing;

commit;

-- Check (read only): the new columns are there, the three new functions are definer and not open to a signed-out
-- caller, and the ledger row is ours.
select string_agg(column_name, ', ' order by column_name) as new_columns
  from information_schema.columns
 where table_schema = 'public' and table_name = 'id_badges'
   and column_name in ('name_ar', 'photo', 'colour', 'reprint_at', 'edited_at', 'edited_by');
select p.proname, p.prosecdef as definer,
       has_function_privilege('anon', p.oid, 'execute') as anon_runs,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_runs
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('staff_id_badge_edit', 'staff_id_badge_delete', 'staff_id_badge_spare') order by 1;
select version, name from supabase_migrations.schema_migrations where version = '20261201210000';

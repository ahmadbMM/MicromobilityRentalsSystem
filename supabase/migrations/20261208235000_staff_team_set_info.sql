-- ============================================================================
-- Admins edit a team account's details on Team > Access (the user, 2026-12-08: "allow admin to edit team info in the
-- website like names").
--
-- staff_team_set_info(user, name, email): an admin changes another account's name, its sign-in email, or both. A null
-- argument leaves that detail as it is. Until now only the account itself could change its name (staff_my_settings),
-- and an email change was SQL by hand.
--   name   letters and spaces, 2 to 40 (as staff_invite). It goes where staff_my_settings puts the account's own:
--          staff.display_name, auth.users raw_user_meta_data.op_name, and the account's team-list entry (team_members,
--          PIN and all) moves to the new name. Another team-list entry with the name refuses it (NAME_TAKEN), as
--          staff_my_settings does since 20261110235300.
--   email  lower-cased; refused when another sign-in holds it (EMAIL_TAKEN). auth.users.email, the account's email
--          identity (identity_data.email; auth.identities.email follows it) and the phone sign-in map (staff_phones,
--          which staff_email_for_phone reads) all move together, so the password and the phone sign-in keep working.
--          The rider profile (public.customers) is a separate login and is not touched.
-- Every change is a line in staff_actions (kind 'team').
--
-- Rollback: drop function if exists public.staff_team_set_info(uuid, text, text);
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

create or replace function public.staff_team_set_info(p_user uuid, p_name text default null, p_email text default null)
returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions', 'auth'
as $$
declare
  v_name text; v_email text; v_old_name text; v_old_email text; v_who text; v_did text[] := '{}';
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  select nullif(btrim(s.display_name), ''), lower(u.email::text) into v_old_name, v_old_email
    from staff s join auth.users u on u.id = s.user_id where s.user_id = p_user;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;

  if p_name is not null then
    v_name := regexp_replace(btrim(p_name), '\s+', ' ', 'g');
    if v_name !~ '^[[:alpha:] ]{2,40}$' then raise exception 'BAD_NAME' using errcode = '22023'; end if;
    if v_name is distinct from v_old_name then
      if exists (select 1 from team_members t
                  where lower(t.name) = lower(v_name) and lower(t.name) <> lower(coalesce(v_old_name, ''))) then
        raise exception 'NAME_TAKEN' using errcode = '23505';
      end if;
      update staff set display_name = v_name where user_id = p_user;
      update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('op_name', v_name)
       where id = p_user;
      if v_old_name is not null and not exists (select 1 from team_members where name = v_name) then
        update team_members set name = v_name
         where name = coalesce((select t.name from team_members t where t.name = v_old_name),
                               (select t.name from team_members t where lower(t.name) = lower(v_old_name) order by t.name limit 1));
      end if;
      v_did := v_did || ('name ' || coalesce(v_old_name, '-') || ' -> ' || v_name);
    end if;
  end if;

  if p_email is not null then
    v_email := lower(btrim(p_email));
    if v_email !~ '^[^\s@<>"''()]+@[^\s@<>"''()]+\.[^\s@<>"''()]+$' or length(v_email) > 120 then
      raise exception 'BAD_EMAIL' using errcode = '22023';
    end if;
    if v_email is distinct from v_old_email then
      if exists (select 1 from auth.users where lower(email) = v_email and id <> p_user) then
        raise exception 'EMAIL_TAKEN' using errcode = '23505';
      end if;
      update auth.users set email = v_email, email_change = '', email_change_token_new = '', email_change_token_current = '',
                            updated_at = now()
       where id = p_user;
      update auth.identities
         set identity_data = coalesce(identity_data, '{}'::jsonb) || jsonb_build_object('email', v_email), updated_at = now()
       where user_id = p_user and provider = 'email';
      update staff_phones set email = v_email where lower(email) = v_old_email;
      v_did := v_did || ('email ' || coalesce(v_old_email, '-') || ' -> ' || v_email);
    end if;
  end if;

  if cardinality(v_did) > 0 then
    select coalesce(nullif(btrim(s.display_name), ''), u.email) into v_who
      from staff s left join auth.users u on u.id = s.user_id where s.user_id = auth.uid();
    insert into staff_actions (at, action, who, device, view, user_id, kind, entity, entity_id)
    values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            left('Team account changed: ' || array_to_string(v_did, ', '), 300),
            left(coalesce(v_who, 'staff'), 80), 'server', 'team', auth.uid(), 'team', 'staff', p_user::text);
  end if;
  return jsonb_build_object('ok', true, 'changed', cardinality(v_did) > 0,
                            'display_name', coalesce(v_name, v_old_name), 'email', coalesce(v_email, v_old_email));
end $$;
revoke all on function public.staff_team_set_info(uuid, text, text) from public, anon;
grant execute on function public.staff_team_set_info(uuid, text, text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261208235000', 'staff_team_set_info') on conflict (version) do nothing;

commit;

-- Read-only check after applying (expect: true, true, true, true):
-- select p.prosecdef as definer,
--        not has_function_privilege('anon', 'public.staff_team_set_info(uuid,text,text)', 'execute') as anon_cannot,
--        has_function_privilege('authenticated', 'public.staff_team_set_info(uuid,text,text)', 'execute') as staff_can,
--        exists (select 1 from supabase_migrations.schema_migrations
--                 where version = '20261208235000' and name = 'staff_team_set_info') as ledger
--   from pg_proc p where p.oid = 'public.staff_team_set_info(uuid,text,text)'::regprocedure;

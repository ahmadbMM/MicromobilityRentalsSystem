-- ============================================================================
-- ID badges, fourth step (the user, 2026-12-01: "add a way to link an unlinked id badge to a staff or partimer
-- account"). A card made for a team member with no login (a typed name) can be tied to a staff account later, and
-- a card can be untied again. A part-timer IS a staff account (part_timers.user_id), so one picker serves both.
--
--  1. staff_id_badge_accounts(): every staff account an admin may link a card to, with its role, whether it is a
--     part-timer, whether it is disabled, and whether it already holds a card.
--  2. staff_id_badge_link(code, user, keep): admins.
--       user given  - the card (kind staff, with no account) takes that account. The card keeps its code, so a
--                     printed card goes on working. An account gets a card by itself when it is made, so the account
--                     may already hold one: that other card is deleted (its QR opens nothing from then on).
--                     keep = 'card' (the default): the name typed on the card becomes the account's name everywhere.
--                     keep = 'account': the card goes by the account's name, and is marked Needs reprint when the
--                     two differ. An account with no name of its own always takes the card's.
--       user null   - the card is untied: it keeps the name it showed, as a typed name, and the account has no card.
--
-- Rollback: drop function public.staff_id_badge_link(text, uuid, text), public.staff_id_badge_accounts();
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

create or replace function public.staff_id_badge_accounts()
returns jsonb
language plpgsql stable security definer set search_path to 'public', 'auth'
as $$
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'user_id', s.user_id,
             'name', nullif(btrim(s.display_name), ''),
             'email', u.email,
             'role', s.role,
             'part_timer', exists (select 1 from part_timers t where t.user_id = s.user_id and t.active),
             'off', s.disabled_at is not null,
             'has_card', exists (select 1 from id_badges b where b.user_id = s.user_id))
           order by lower(coalesce(nullif(btrim(s.display_name), ''), u.email::text)))
      from staff s left join auth.users u on u.id = s.user_id
     where s.role is distinct from 'volunteer'), '[]'::jsonb);
end $$;
revoke execute on function public.staff_id_badge_accounts() from public, anon;
grant execute on function public.staff_id_badge_accounts() to authenticated;

create or replace function public.staff_id_badge_link(p_code text, p_user uuid, p_keep text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public', 'auth'
as $$
declare
  v_b public.id_badges;
  v_acct text;
  v_card text;
  v_print boolean := false;
  v_gone integer := 0;
begin
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  select * into v_b from id_badges b
   where b.code = lower(btrim(coalesce(p_code, ''))) and b.kind = 'staff' for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;

  if p_user is null then
    -- untie: the card keeps the name it showed
    if v_b.user_id is null then return jsonb_build_object('code', v_b.code, 'linked', false); end if;
    select coalesce(nullif(btrim(s.display_name), ''), u.email::text) into v_card
      from staff s left join auth.users u on u.id = s.user_id where s.user_id = v_b.user_id;
    update id_badges b
       set user_id = null, name = left(coalesce(nullif(btrim(v_card), ''), 'Staff'), 80),
           edited_at = now(), edited_by = auth.uid()
     where b.code = v_b.code;
    return jsonb_build_object('code', v_b.code, 'linked', false);
  end if;

  if v_b.user_id = p_user then return jsonb_build_object('code', v_b.code, 'linked', true, 'removed', 0); end if;
  if v_b.user_id is not null then raise exception 'ALREADY_LINKED' using errcode = 'P0001'; end if;
  if not exists (select 1 from staff s where s.user_id = p_user and s.role is distinct from 'volunteer') then
    raise exception 'NO_SUCH_STAFF' using errcode = 'P0002';
  end if;

  -- the card the account got by itself goes: one card an account
  delete from id_badges o where o.user_id = p_user and o.code <> v_b.code;
  get diagnostics v_gone = row_count;

  select nullif(btrim(s.display_name), '') into v_acct from staff s where s.user_id = p_user;
  v_card := left(v_b.name, 40);  -- the length Settings allows an account's name
  if v_acct is null or coalesce(p_keep, 'card') <> 'account' then
    if v_acct is distinct from v_card then
      update staff s set display_name = v_card where s.user_id = p_user;
    end if;
  elsif v_acct is distinct from v_b.name then
    v_print := true;  -- the print says the typed name, the card now goes by the account's
  end if;

  update id_badges b
     set user_id = p_user, name = null,
         reprint_at = case when v_print then now() else b.reprint_at end,
         edited_at = now(), edited_by = auth.uid()
   where b.code = v_b.code;
  return jsonb_build_object('code', v_b.code, 'linked', true, 'removed', v_gone);
end $$;
revoke execute on function public.staff_id_badge_link(text, uuid, text) from public, anon;
grant execute on function public.staff_id_badge_link(text, uuid, text) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201234000', 'id_badges_link')
on conflict (version) do nothing;

commit;

-- Check (read only): the two functions are definer and closed to a signed-out caller, and the ledger row is ours.
select p.proname, p.prosecdef as definer,
       has_function_privilege('anon', p.oid, 'execute') as anon_runs,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_runs
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname in ('staff_id_badge_link', 'staff_id_badge_accounts') order by 1;
select version, name from supabase_migrations.schema_migrations where version = '20261201234000';

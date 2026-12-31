-- ============================================================================
-- 20261231210000_staff_cake_reset.sql   (both databases: staging, then production; before the app that calls it)
-- Staff delete one member's birthday cake answer and the member is asked again (the user, 2026-12-31: "allow me to delete
-- someone's birthday cake and ask for a new one").
--
--   staff_cake_reset(p_customer_id text, p_at timestamptz) -> 'ok' | 'changed'
--                 Clears cake_choice, cake_pic and cake_at. _customer_asks then asks 'cake' of a live Community member again
--                 (20261218190000): the check-up at their next open, and no booking until it is answered.
--                 p_at is the cake_at staff were looking at: when the member has answered again since, nothing is deleted
--                 and it answers 'changed'.
--                 Asks for People's edit right. Refuses an account that is not a live Community member (not_member): nobody
--                 would ask it again.
--                 The picture's file is put in photo_trash, whose job (mm-photo-trash) removes it from Storage unless
--                 something else uses it.
--   _photo_in_use (patched in place) no longer counts cake_reask_backup_20261220, the copy of the answers of 20 December: a
--                 deleted picture stayed in Storage because of it.
--
-- Rollback: drop function if exists public.staff_cake_reset(text, timestamptz); the _photo_in_use patch backwards.
-- Runs twice without harm. Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

create or replace function public.staff_cake_reset(p_customer_id text, p_at timestamptz)
 returns text
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare c customers%rowtype; m text[];
begin
  if not is_staff() or not _staff_mod('customers', true) then raise exception 'not_staff' using errcode = '42501'; end if;
  select * into c from customers where customers.id = p_customer_id and archived_at is null and merged_into is null for update;
  if not found then raise exception 'no_customer' using errcode = 'P0002'; end if;
  if not exists (select 1 from customer_tags ct where ct.customer_id = c.id and ct.tag_id = 'tag_saturday'
                    and _ctag_active(ct.starts_at, ct.expires_at)) then
    raise exception 'not_member' using errcode = 'P0002';
  end if;
  if c.cake_choice is null then return 'ok'; end if; -- already cleared, by another desk
  if c.cake_at is distinct from p_at then return 'changed'; end if;
  update customers set cake_choice = null, cake_pic = null, cake_at = null where id = c.id;
  m := regexp_match(c.cake_pic, '^https://([a-z0-9]{20})\.supabase\.co/storage/v1/object/public/photos/(p/[A-Za-z0-9_-]{1,64}\.(?:jpg|jpeg|png|webp))$');
  if m is not null then
    insert into photo_trash (name, ref, owner) values (m[2], m[1], c.id)
      on conflict (name) do update set at = now(), tries = 0, owner = excluded.owner;
  end if;
  return 'ok';
end $function$;
revoke all on function public.staff_cake_reset(text, timestamptz) from public, anon;
grant execute on function public.staff_cake_reset(text, timestamptz) to authenticated;

do $do$
declare d text; a text := '''sync_deletions'')';
begin
  select pg_get_functiondef('public._photo_in_use(text, text)'::regprocedure) into d;
  if position('cake_reask_backup_20261220' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'anchor not found exactly once'; end if;
  execute replace(d, a, '''sync_deletions'', ''cake_reask_backup_20261220'')');
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231210000', 'staff_cake_reset') on conflict do nothing;

commit;

-- Check (read-only):
-- select (select prosecdef and proconfig is not null from pg_proc where oid = 'public.staff_cake_reset(text, timestamptz)'::regprocedure) as definer,
--   has_function_privilege('authenticated', 'public.staff_cake_reset(text, timestamptz)', 'execute') as staff,
--   not has_function_privilege('anon', 'public.staff_cake_reset(text, timestamptz)', 'execute') as anon_closed,
--   position('cake_reask_backup_20261220' in pg_get_functiondef('public._photo_in_use(text, text)'::regprocedure)) > 0 as patched,
--   not has_function_privilege('authenticated', 'public._photo_in_use(text, text)', 'execute') as helper_closed,
--   (select name from supabase_migrations.schema_migrations where version = '20261231210000') as ledger;

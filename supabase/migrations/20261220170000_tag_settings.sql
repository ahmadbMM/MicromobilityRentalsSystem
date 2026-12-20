-- ============================================================================
-- 20261220170000_tag_settings
--
-- Each tag carries its own settings (the user, 2026-12-20: "in the tags page i want you to make as customizable as
-- possible, for example add a show it in reports button and other things you ask me when you create tags for me").
--
--  1. tags.settings (jsonb object, default {}): what the Tags page's editor saves. The app reads show.book / acct /
--     tint / filt / rep / print (where the tag shows), and for a tag staff made ar (Arabic name), mark, wd, fin (its
--     look), cos + cosLabel (a list its holders pick from), dur (default length of a grant) and give ('staff' or
--     'admin'). A key left out keeps what the tag did before, so every existing row stays as it is.
--  2. give = 'admin': only an admin gives or takes the tag (_tag_give_guard on customer_tags, as _vip_tag_guard does for
--     VIP), and only an admin changes settings.give (_tags_admin_guard, re-made from its live definition with the same header:
--     plpgsql, set search_path public, invoker). SECURITY DEFINER functions (merges, archiving) pass both guards.
--
-- Rollback: drop trigger customer_tags_give_guard; drop function _tag_give_guard; restore _tags_admin_guard without
-- the settings.give check; alter table tags drop column settings.
-- ============================================================================

begin;

alter table public.tags add column if not exists settings jsonb not null default '{}'::jsonb;
alter table public.tags drop constraint if exists tags_settings_object;
alter table public.tags add constraint tags_settings_object check (jsonb_typeof(settings) = 'object');

create or replace function public._tags_admin_guard()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  /* the service role, cron, migrations and SECURITY DEFINER functions, and admins: as before */
  if current_user not in ('anon', 'authenticated') or coalesce((select is_admin()), false) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  /* everyone else (bh11 sql10-2): _is_vip reads the slug, _grant_auto_tags gives an auto_grant tag to every new
     account, and the app never changes the id, slug, auto_grant or locked flag, nor adds or deletes such a tag */
  if tg_op = 'INSERT' then
    if coalesce(new.auto_grant, false) or coalesce(new.locked, false) or new.id in ('tag_vip', 'tag_vvip') or lower(coalesce(new.slug, '')) in ('vip', 'vvip') then
      raise exception 'ADMIN_ONLY: tag' using errcode = '42501';
    end if;
    /* a new tag only admins give is an admin's to make (20261220170000) */
    if coalesce(new.settings ->> 'give', 'staff') = 'admin' then
      raise exception 'ADMIN_ONLY: tag' using errcode = '42501';
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    if coalesce(old.auto_grant, false) or coalesce(old.locked, false) or old.id in ('tag_vip', 'tag_vvip') or lower(coalesce(old.slug, '')) in ('vip', 'vvip') then
      raise exception 'ADMIN_ONLY: tag' using errcode = '42501';
    end if;
    return old;
  end if;
  if new.id is distinct from old.id or new.slug is distinct from old.slug
     or new.auto_grant is distinct from old.auto_grant or new.locked is distinct from old.locked then
    raise exception 'ADMIN_ONLY: tag' using errcode = '42501';
  end if;
  /* who gives a tag is an admin's to change (20261220170000) */
  if coalesce(new.settings ->> 'give', 'staff') is distinct from coalesce(old.settings ->> 'give', 'staff') then
    raise exception 'ADMIN_ONLY: tag' using errcode = '42501';
  end if;
  return new;
end $function$;

/* invoker, as _tags_admin_guard: current_user must be the caller's role for the pass above to mean anything; staff
   read tags under RLS ("staff full") */
create or replace function public._tag_give_guard()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
declare v_tag text; v_admin_only boolean;
begin
  /* the service role, cron and SECURITY DEFINER functions (merging and archiving accounts), and admins pass */
  if current_user not in ('anon', 'authenticated') or coalesce((select is_admin()), false) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  v_tag := case when tg_op = 'DELETE' then old.tag_id else new.tag_id end;
  select coalesce(settings ->> 'give', 'staff') = 'admin' into v_admin_only from public.tags where id = v_tag;
  if tg_op = 'UPDATE' and not coalesce(v_admin_only, false) and old.tag_id is distinct from new.tag_id then
    select coalesce(settings ->> 'give', 'staff') = 'admin' into v_admin_only from public.tags where id = old.tag_id;
  end if;
  if coalesce(v_admin_only, false) then
    raise exception 'ADMIN_ONLY: only an admin gives or takes this tag' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $function$;

drop trigger if exists customer_tags_give_guard on public.customer_tags;
create trigger customer_tags_give_guard before insert or update or delete on public.customer_tags
  for each row execute function public._tag_give_guard();

insert into supabase_migrations.schema_migrations (version, name)
values ('20261220170000', 'tag_settings') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'tags' and column_name = 'settings') as has_column,
--   not exists (select 1 from public.tags where settings <> '{}'::jsonb) as rows_untouched,
--   exists (select 1 from pg_trigger where tgname = 'customer_tags_give_guard') as give_guard,
--   not (select prosecdef from pg_proc where oid = 'public._tag_give_guard()'::regprocedure) as give_guard_invoker,
--   not (select prosecdef from pg_proc where oid = 'public._tags_admin_guard()'::regprocedure) as admin_guard_invoker,
--   exists (select 1 from supabase_migrations.schema_migrations where version = '20261220170000' and name = 'tag_settings') as ledger;

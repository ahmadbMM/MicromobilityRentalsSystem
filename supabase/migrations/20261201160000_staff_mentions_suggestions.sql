-- Staff UI round ui30 (the user, 2026-11-30: "do them all"), items 31 and 32.
--
--   1. @mentions in staff comments (item 31). staff_comments.mentions holds the staff accounts (auth user ids) a
--      comment names. The bell of a mentioned staffer rings on their own device, and only when that account can open
--      the section the comment lives in (a note on a person: People; a booking: Bookings). The page offers to mention
--      only the staff who can open that section, from staff_mention_list(p_section): names and ids alone, for staff.
--   2. Dismissed suggestions (item 32). The account window's suggestions (a likely duplicate account, a height from a
--      booking, a profession tag from the notes) are worked out on the page; a dismissal, with its reason, is kept in
--      account_suggestion_dismissals so no staffer is offered it again. Staff only, under RLS.
--
-- The page works before this is applied: a comment is saved without mentions and the mention picker is not offered;
-- dismissals are kept on the device only.
--
-- Rollback: alter table public.staff_comments drop column if exists mentions;
--           drop function if exists public.staff_mention_list(text);
--           drop table if exists public.account_suggestion_dismissals;
-- Idempotent: safe to re-run.

begin;
set local lock_timeout = '5s';

-- ── 1. Mentions ──────────────────────────────────────────────────────────────────────────────
alter table public.staff_comments add column if not exists mentions uuid[];
alter table public.staff_comments drop constraint if exists staff_comments_mentions_len;
alter table public.staff_comments add constraint staff_comments_mentions_len
  check (mentions is null or cardinality(mentions) <= 20);

-- The staff who can open a section: active, not a volunteer or a Door account, an admin, or the role's sections with
-- the account's own list (modules_view, null for all of the role's). Ids and names only.
create or replace function public.staff_mention_list(p_section text)
 returns table(user_id uuid, name text)
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select s.user_id, left(coalesce(nullif(btrim(s.display_name), ''), split_part(coalesce(u.email, ''), '@', 1), 'staff'), 120)
    from staff s left join auth.users u on u.id = s.user_id
   where (select public.is_staff())
     and s.user_id is not null and s.disabled_at is null
     and coalesce(s.role, '') not in ('volunteer', 'door')
     and (s.role = 'admin'
          or (coalesce(p_section, '') = any(public._staff_role_mods(s.role))
              and (s.modules_view is null or coalesce(p_section, '') = any(s.modules_view))))
   order by 2
$function$;
revoke all on function public.staff_mention_list(text) from public, anon;
grant execute on function public.staff_mention_list(text) to authenticated;

-- ── 2. Dismissed suggestions ─────────────────────────────────────────────────────────────────
create table if not exists public.account_suggestion_dismissals (
  customer_id   text not null references public.customers (id) on delete cascade,
  kind          text not null check (kind in ('dup', 'height', 'tag')),
  key           text not null check (length(key) between 1 and 120),
  reason        text check (reason is null or length(reason) <= 300),
  by_id         uuid default auth.uid(),
  by_name       text check (by_name is null or length(by_name) <= 120),
  dismissed_at  timestamptz not null default now(),
  primary key (customer_id, kind, key)
);
comment on table public.account_suggestion_dismissals is 'staff-only: suggestions on an account that staff dismissed, with the reason';

alter table public.account_suggestion_dismissals enable row level security;
drop policy if exists "suggestion dismissals staff read" on public.account_suggestion_dismissals;
create policy "suggestion dismissals staff read" on public.account_suggestion_dismissals for select to authenticated
  using ((select public.is_staff()));
drop policy if exists "suggestion dismissals staff insert" on public.account_suggestion_dismissals;
create policy "suggestion dismissals staff insert" on public.account_suggestion_dismissals for insert to authenticated
  with check ((select public.is_staff()));
drop policy if exists "suggestion dismissals admin delete" on public.account_suggestion_dismissals;
create policy "suggestion dismissals admin delete" on public.account_suggestion_dismissals for delete to authenticated
  using ((select public.is_admin()));

revoke all on public.account_suggestion_dismissals from anon, authenticated;
grant select, insert, delete on public.account_suggestion_dismissals to authenticated;

-- Who dismissed it and when come from the session, whatever the page sent.
create or replace function public._suggestion_dismissal_stamp()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  new.dismissed_at := now();
  new.by_id := auth.uid();
  new.by_name := left(coalesce(
    (select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()),
    auth.jwt() ->> 'email',
    'staff'), 120);
  new.reason := nullif(btrim(coalesce(new.reason, '')), '');
  return new;
end $function$;
revoke all on function public._suggestion_dismissal_stamp() from public, anon, authenticated;
drop trigger if exists account_suggestion_dismissals_stamp on public.account_suggestion_dismissals;
create trigger account_suggestion_dismissals_stamp before insert on public.account_suggestion_dismissals
  for each row execute function public._suggestion_dismissal_stamp();

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201160000', 'staff_mentions_suggestions')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- Check (read only).
select (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'staff_comments' and column_name = 'mentions') as mentions_col,
       (select relrowsecurity from pg_class where oid = 'public.account_suggestion_dismissals'::regclass) as dismissals_rls,
       (select prosecdef from pg_proc where oid = 'public.staff_mention_list(text)'::regprocedure) as mention_list_definer,
       (select version from supabase_migrations.schema_migrations where version = '20261201160000') as ledger;

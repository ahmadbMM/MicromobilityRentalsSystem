-- ============================================================================
-- Birthday cake picture (the user, 2026-12-18: "add a new forced field for all community members, ask them for their
-- birthday picture to when their birthday week comes to be printed on the community weekly saturday birthday cake and
-- add a choice to select just put my name instead of putting an image and save all images in the birthday section and
-- add a print birthday week names and add all images for names in the weekly report in one file and individually as
-- pdf and jpeg").
--
--  1. customers.cake_choice: 'pic' (a picture goes on the cake) or 'name' (just their name); null = not answered.
--     customers.cake_pic: the picture's public URL in the photos bucket (p/...), there exactly when the choice is 'pic'.
--     customers.cake_at: when it was last answered. Staff read the three under the table's RLS (column grants as the
--     sport answer's); a rider through the functions below.
--  2. customer_cake(p_id, p_token) -> (choice, pic, asked): the rider's own answer, and whether it is still owed (asked:
--     a live Community member with no answer). customer_set_cake(p_id, p_token, p_choice, p_pic) saves it; BAD_INPUT
--     detail 'cake' (no choice, or a choice it does not know) or 'cake_pic' ('pic' with no picture, or a URL that is not
--     one of this project's photos bucket's p/ pictures).
--  3. _customer_asks (patched in place) asks 'cake' of every live Community member (tag_saturday) with no answer: the
--     unskippable check-up at their next open or sign-in, and customer_create_booking refuses their bookings meanwhile
--     (FIX_FIRST). The app saves it with customer_set_cake, not customer_fix_save (which is not changed).
--  4. An account the retention job anonymises (_purge_old: name 'Former Rider', no email, no phone) loses its answer, by
--     a trigger, so _purge_old's live text is not rebuilt.
--
-- Ship the booking app that knows the 'cake' ask BEFORE this runs: an app that cannot draw the ask shows the "update"
-- pop-up (_fixOldHtml) until it loads the build that can.
--
-- Rollback (in this order):
--   the _customer_asks patch backwards (it carries '(20261218190000)');
--   drop trigger if exists customers_cake_anon on public.customers; drop function if exists public._customer_cake_anon();
--   drop function if exists public.customer_set_cake(text, text, text, text); drop function if exists public.customer_cake(text, text);
--   alter table public.customers drop constraint if exists customers_cake_answer,
--     drop column if exists cake_at, drop column if exists cake_pic, drop column if exists cake_choice;
-- Idempotent (the patch is skipped when _customer_asks already carries '(20261218190000)').
-- Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;


-- ── 1. the columns ───────────────────────────────────────────────────────────────────────────
alter table public.customers add column if not exists cake_choice text;
alter table public.customers add column if not exists cake_pic text;
alter table public.customers add column if not exists cake_at timestamptz;
alter table public.customers drop constraint if exists customers_cake_answer;
alter table public.customers add constraint customers_cake_answer check (
  (cake_choice is null and cake_pic is null)
  or (cake_choice = 'name' and cake_pic is null)
  or (cake_choice = 'pic' and cake_pic is not null));
grant select (cake_choice, cake_pic, cake_at) on public.customers to authenticated;


-- ── 2. reading and saving ────────────────────────────────────────────────────────────────────
create or replace function public.customer_cake(p_id text, p_token text)
 returns table(choice text, pic text, asked boolean)
 language plpgsql
 stable
 security definer
 set search_path to 'public', 'extensions'
as $function$
begin
  -- My Account's card and the check-up (20261218190000).
  if not _cust_token_ok(p_id, p_token) then return; end if;
  return query
    select c.cake_choice, c.cake_pic,
           c.cake_choice is null and exists (select 1 from customer_tags ct
                                              where ct.customer_id = c.id and ct.tag_id = 'tag_saturday'
                                                and _ctag_active(ct.starts_at, ct.expires_at))
      from customers c where c.id = p_id;
end $function$;
revoke execute on function public.customer_cake(text, text) from public;
grant  execute on function public.customer_cake(text, text) to anon, authenticated;

-- A picture is one the app uploaded: this project's public photos bucket, under p/ (the bucket's own upload policy).
create or replace function public.customer_set_cake(p_id text, p_token text, p_choice text, p_pic text default null)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare u text := btrim(coalesce(p_pic, ''));
begin
  if not _cust_token_ok(p_id, p_token) then return false; end if;
  if p_choice is null or p_choice not in ('pic', 'name') then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'cake';
  end if;
  if p_choice = 'pic' and (char_length(u) > 300
      or u !~ '^https://[a-z0-9]{20}\.supabase\.co/storage/v1/object/public/photos/p/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp)$') then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'cake_pic';
  end if;
  update customers set cake_choice = p_choice, cake_pic = case when p_choice = 'pic' then u end, cake_at = now()
   where id = p_id;
  return found;
end $function$;
revoke execute on function public.customer_set_cake(text, text, text, text) from public;
grant  execute on function public.customer_set_cake(text, text, text, text) to anon, authenticated;


-- ── 3. the Community's check-up asks it ──────────────────────────────────────────────────────
do $do$
declare d text;
begin
  select pg_get_functiondef('public._customer_asks(text)'::regprocedure) into d;
  if position('(20261218190000)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$      f := f || 'workplace'::text;
    end if;
  end if;$a$,
$b$      f := f || 'workplace'::text;
    end if;
    -- and a picture for the birthday cake, or just their name (20261218190000)
    if c.cake_choice is null and not ('cake' = any(f)) then
      f := f || 'cake'::text;
    end if;
  end if;$b$);
  execute d;
end $do$;


-- ── 4. an anonymised account keeps no picture ────────────────────────────────────────────────
create or replace function public._customer_cake_anon()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  new.cake_choice := null; new.cake_pic := null; new.cake_at := null;
  return new;
end $function$;
revoke all on function public._customer_cake_anon() from public, anon, authenticated;
drop trigger if exists customers_cake_anon on public.customers;
create trigger customers_cake_anon before update of name on public.customers
  for each row when (new.name = 'Former Rider' and new.email is null and new.phone is null and old.name is distinct from new.name)
  execute function public._customer_cake_anon();


insert into supabase_migrations.schema_migrations (version, name)
values ('20261218190000', 'birthday_cake_pic') on conflict do nothing;

commit;

-- Check (read-only):
-- select position('(20261218190000)' in pg_get_functiondef('public._customer_asks(text)'::regprocedure)) > 0 as asks,
--   (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'customers'
--     and column_name in ('cake_choice', 'cake_pic', 'cake_at')) as cols,
--   (select bool_and(prosecdef) from pg_proc where proname in ('customer_cake', 'customer_set_cake', '_customer_asks')) as definer,
--   (select count(*) from customers c where 'cake' = any(_customer_asks(c.id))) as asked,
--   (select name from supabase_migrations.schema_migrations where version = '20261218190000') as ledger;

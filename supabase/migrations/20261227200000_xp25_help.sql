-- ============================================================================
-- Help when I arrive (card 64, 2026-12-25)
-- ----------------------------------------------------------------------------
-- Why: a rider who needs a hand on arrival explains it at the booth on every visit. They can now say it once in their own
--   account, and the desk sees it on each booking still to come.
--  1. customer_help: one row per account that ticked something: which of four kinds of help, and when the rider said yes to
--     our keeping it. It is health information: no page reads the table, only the three functions below. No row = nothing
--     said. Clearing the ticks removes the row; nothing about it is written to a log.
--  2. customer_help(id, token): the rider's own ticks and the kinds that can be picked today.
--     customer_help_set(id, token, kinds, yes): saves them. Without the rider's yes nothing is saved; no kinds = cleared.
--  3. staff_help_marks(): for staff who see bookings (not the Bike crew): the accounts with ticks AND a booking from
--     yesterday on. The first-names desk may call it (_pii_min_rpcs). It gives no name.
--  4. Settings > Business help_kinds (a list; missing = all four): the kinds offered to riders. A kind switched off is no
--     longer offered; a rider who has it keeps it, and staff keep seeing it, until the rider clears it.
--  5. An account that is archived or anonymised loses its row at once, and so do the accounts joined into it. Two accounts made one: the row moves when the kept
--     account has none (_merge_more_spec), and an unmerge moves it back.
-- The Special needs tag staff give by hand is not read or written here.
-- Changed in place, each piece found exactly once: _merge_more_spec, _pii_min_rpcs. No row that exists is changed.
-- Rollback: supabase/rollbacks/20261227200000_xp25_help.sql. Check (read only): supabase/checks/xp25-help.sql. Runs twice without harm.
-- ============================================================================

begin;
set local lock_timeout = '5s';

create table if not exists public.customer_help (
  customer_id text primary key references public.customers(id) on update cascade on delete cascade,
  kinds       text[] not null,
  yes_at      timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint customer_help_kinds check (cardinality(kinds) between 1 and 4 and kinds <@ array['bike', 'walk', 'hear', 'with']::text[])
);
comment on table public.customer_help is 'Help a rider asked for on arrival. Health information, kept with the rider''s yes (yes_at). Read only through customer_help, staff_help_marks and the account''s own export.';
alter table public.customer_help enable row level security;
revoke all on table public.customer_help from public, anon, authenticated;

-- The kinds offered today, in one order.
create or replace function public._help_kinds_on()
returns text[] language sql stable security definer set search_path = public as $f$
  select coalesce((select array(select k from unnest(array['bike', 'walk', 'hear', 'with']) with ordinality u(k, n)
                                 where jsonb_typeof(o.items -> 'help_kinds') is distinct from 'array' or (o.items -> 'help_kinds') ? k order by n)
                     from staff_options o where o.key = 'biz'), array['bike', 'walk', 'hear', 'with'])
$f$;

create or replace function public.customer_help(p_id text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare h customer_help%rowtype;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into h from customer_help c where c.customer_id = p_id;
  return jsonb_build_object('ok', true, 'kinds', to_jsonb(coalesce(h.kinds, '{}'::text[])), 'on', to_jsonb(_help_kinds_on()), 'yes_at', h.yes_at);
end $f$;

create or replace function public.customer_help_set(p_id text, p_token text, p_kinds text[], p_yes boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare v text[]; v_had text[];
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if exists (select 1 from unnest(p_kinds) k where k is null or k <> all (array['bike', 'walk', 'hear', 'with'])) then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  v := array(select k from unnest(array['bike', 'walk', 'hear', 'with']) with ordinality u(k, n) where k = any(coalesce(p_kinds, '{}')) order by n);
  if cardinality(v) = 0 then
    -- cleared: here, and on the accounts joined into this one, at any depth
    delete from customer_help h where h.customer_id in (
      with recursive m(id) as (select p_id union select c.id from customers c join m on c.merged_into = m.id) select m.id from m);
    return jsonb_build_object('ok', true, 'kinds', '[]'::jsonb);
  end if;
  if p_yes is not true then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  select h.kinds into v_had from customer_help h where h.customer_id = p_id for update;
  -- a kind switched off since the page opened; one the rider has already may stay
  if exists (select 1 from unnest(v) k where k <> all (_help_kinds_on()) and k <> all (coalesce(v_had, '{}'))) then
    return jsonb_build_object('ok', false, 'error', 'gone');
  end if;
  insert into customer_help (customer_id, kinds) values (p_id, v)
    on conflict (customer_id) do update set kinds = excluded.kinds, yes_at = now(), updated_at = now();
  return jsonb_build_object('ok', true, 'kinds', to_jsonb(v));
end $f$;

-- own: the bookings in the account's own name; the ticks are the account holder's, not those of the riders they book for.
create or replace function public.staff_help_marks()
returns jsonb language plpgsql stable security definer set search_path = public as $f$
begin
  if not _staff_mod('queue', false) or _staff_is_bikecrew() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', h.customer_id, 'kinds', to_jsonb(h.kinds), 'own', b.own) order by h.customer_id)
      from customer_help h
      join customers c on c.id = h.customer_id and c.merged_into is null and c.archived_at is null
      cross join lateral (select count(*) as n,
               coalesce(jsonb_agg(q.id order by q.id) filter (where lower(btrim(q.name)) = lower(btrim(c.name))), '[]'::jsonb) as own
          from queue_entries q
         where q.customer_id = h.customer_id and q.status in ('waiting', 'waitlist', 'active')
           and q.session_date >= to_char(_ksa_today() - 1, 'YYYY-MM-DD')) b
     where b.n > 0), '[]'::jsonb);
end $f$;

create or replace function public._customer_help_gone()
returns trigger language plpgsql security definer set search_path = public as $f$
begin
  -- and the accounts joined into it, at any depth: the yearly clean-up anonymises the kept account alone
  delete from customer_help h where h.customer_id in (
    with recursive m(id) as (select new.id union select c.id from customers c join m on c.merged_into = m.id) select m.id from m);
  return null;
end $f$;
drop trigger if exists customers_help_gone on public.customers;
create trigger customers_help_gone after update of name, archived_at on public.customers for each row
  when ((new.archived_at is not null and old.archived_at is null)
     or (new.name = 'Former Rider' and new.email is null and new.phone is null and old.name is distinct from new.name))
  execute function public._customer_help_gone();

create temp table _xph_before on commit drop as
select p.proname as fn, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg, coalesce(p.proacl::text, '') as acl
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_merge_more_spec', '_pii_min_rpcs');

do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public._merge_more_spec()', '''customer_help''',
     $a$
  ) v(ord, t, c, keys, uniq, cond)$a$,
     $b$,
    (64, 'customer_help',    'customer_id', '{}'::text[],                      '{}'::text[],                      null)
  ) v(ord, t, c, keys, uniq, cond)$b$),
    ('public._pii_min_rpcs()', '''staff_help_marks''', $a$'staff_care_marks',$a$, $b$'staff_care_marks', 'staff_help_marks',$b$)
  ) v(fn, mark, a, b) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.mark in d) > 0 then raise notice '% has its change already', p.fn; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception '%: the text to change was found % times, not once: %', p.fn, n, left(btrim(p.a), 60); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

revoke all on function public._help_kinds_on() from public, anon, authenticated;
revoke all on function public._customer_help_gone() from public, anon, authenticated;
revoke all on function public.customer_help(text, text) from public, anon, authenticated;
revoke all on function public.customer_help_set(text, text, text[], boolean) from public, anon, authenticated;
revoke all on function public.staff_help_marks() from public, anon, authenticated;
grant execute on function public.customer_help(text, text) to anon, authenticated;
grant execute on function public.customer_help_set(text, text, text[], boolean) to anon, authenticated;
grant execute on function public.staff_help_marks() to authenticated;

do $chk$
declare b record; f text;
begin
  if (select count(*) from _xph_before) <> 2 then raise exception 'the two functions were not each found once before the change'; end if;
  for b in select * from _xph_before loop
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = b.fn and p.proowner = b.proowner
                     and p.prosecdef = b.prosecdef and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg
                     and coalesce(p.proacl::text, '') = b.acl) then
      raise exception '% changed its owner, its rights or its attributes', b.fn;
    end if;
  end loop;
  foreach f in array array['_help_kinds_on()', '_customer_help_gone()', 'customer_help(text,text)', 'customer_help_set(text,text,text[],boolean)', 'staff_help_marks()'] loop
    if not exists (select 1 from pg_proc p where p.oid = ('public.' || f)::regprocedure and p.prosecdef and 'search_path=public' = any(coalesce(p.proconfig, '{}'))) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') is distinct from (f ~ '^customer_')
       or has_function_privilege('authenticated', 'public.' || f, 'execute') is distinct from (f !~ '^_') then
      raise exception '%: its rights are not as written here', f;
    end if;
  end loop;
  if has_table_privilege('anon', 'public.customer_help', 'select,insert,update,delete') or has_table_privilege('authenticated', 'public.customer_help', 'select,insert,update,delete')
     or not (select relrowsecurity from pg_class where oid = 'public.customer_help'::regclass) then raise exception 'customer_help is open'; end if;
  if (select count(*) from _merge_more_spec() s where s.t = 'customer_help') <> 1 or not ('staff_help_marks' = any(_pii_min_rpcs())) then
    raise exception 'a changed list does not hold its new line';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227200000', 'xp25_help')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

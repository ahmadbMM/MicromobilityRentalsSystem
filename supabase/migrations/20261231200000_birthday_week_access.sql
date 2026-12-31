-- ============================================================================
-- 20261231200000_birthday_week_access.sql   (both databases: staging, then production; before the app that calls it)
-- One customer account prints a week of Community birthdays as the admins do (the user, 2026-12-31: a feature exclusive to
-- one customer account, "a button to print a week's birthdays the same way it's implemented in admins' accounts", the
-- Saturday chosen, with the WhatsApp and phone numbers, email, pictures and names).
--
--   birthday_week_access  the accounts allowed: a row is the permission, deleting it takes the permission away. Nobody reaches
--                 the table through the API. The row itself is put in by hand on each database: this file names nobody
--                 (the repository is public).
--   customer_birthday_week(p_id, p_token, p_sat)   the signed-in rider's own id and token.
--                 {ok:false, error:'denied'}       a token that is not theirs
--                 {ok:true, on:false}              an account without the permission, or no longer a live Community member
--                 {ok:true, on:true}               allowed, no Saturday asked
--                 {ok:true, on:true, rows:[{date, name, phone, whatsapp, email, instagram, cake, pic}]}  the week, Sunday to p_sat
--                 {ok:false, error:'date'}         not a Saturday, or more than about eight weeks back or twelve ahead
--                 whatsapp only when it is a number of its own. No account id and no birth year leaves the database. The
--                 days are _bdWkRows' (staff): live Community members, 29 February on the 28th in a year without one.
--                 Every week read is recorded in pii_reveals, as a staff export is.
--
-- This is the owner's exception to "members see nobody" (2026-11-04), for the accounts in the table only.
-- Rollback: drop function if exists public.customer_birthday_week(text, text, date); drop table if exists public.birthday_week_access;
-- Runs twice without harm. Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

create table if not exists public.birthday_week_access (
  customer_id text primary key references public.customers (id) on update cascade on delete cascade,
  granted_at  timestamptz not null default now()
);
comment on table public.birthday_week_access is 'Customer accounts that may print a week of Community birthdays (customer_birthday_week, 20261231200000). A row is the permission.';
alter table public.birthday_week_access enable row level security;
revoke all on public.birthday_week_access from public, anon, authenticated;
grant select, insert, update, delete on public.birthday_week_access to service_role;

create or replace function public.customer_birthday_week(p_id text, p_token text, p_sat date default null)
 returns jsonb
 language plpgsql
 volatile
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare v_rows jsonb; v_today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if not exists (select 1 from birthday_week_access a where a.customer_id = p_id)
     or not exists (select 1 from customer_tags ct where ct.customer_id = p_id and ct.tag_id = 'tag_saturday'
                       and _ctag_active(ct.starts_at, ct.expires_at)) then
    return jsonb_build_object('ok', true, 'on', false);
  end if;
  if p_sat is null then return jsonb_build_object('ok', true, 'on', true); end if;
  if extract(dow from p_sat) <> 6 or p_sat < v_today - 63 or p_sat > v_today + 98 then
    return jsonb_build_object('ok', false, 'error', 'date');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'date', to_char(d.day, 'YYYY-MM-DD'), 'name', c.name, 'phone', c.phone,
           'whatsapp', case when c.whatsapp_same is false then nullif(btrim(c.whatsapp), '') end,
           'email', c.email, 'instagram', c.socials ->> 'instagram',
           'cake', c.cake_choice, 'pic', c.cake_pic) order by d.day, c.name), '[]'::jsonb)
    into v_rows
    from (select p_sat - n as day from generate_series(0, 6) n) d
    join customers c
      on c.birth_date ~ '^\d{4}-\d{2}-\d{2}$'
     and (substr(c.birth_date, 6) = to_char(d.day, 'MM-DD')
          or (substr(c.birth_date, 6) = '02-29' and to_char(d.day, 'MM-DD') = '02-28'
              and to_char(d.day + 1, 'MM-DD') = '03-01'))
     and extract(year from d.day)::int - left(c.birth_date, 4)::int >= 1
   where c.archived_at is null and c.merged_into is null
     and exists (select 1 from customer_tags ct where ct.customer_id = c.id and ct.tag_id = 'tag_saturday'
                    and _ctag_active(ct.starts_at, ct.expires_at));

  insert into pii_reveals (who, fields, via, what, n_rows)
  select left('Customer account: ' || coalesce(c.name, p_id), 120), array['birth_date', 'email', 'phone', 'whatsapp'], 'export',
         'Community birthdays, week to ' || to_char(p_sat, 'YYYY-MM-DD'), jsonb_array_length(v_rows)
    from customers c where c.id = p_id;
  return jsonb_build_object('ok', true, 'on', true, 'rows', v_rows);
end $function$;
revoke execute on function public.customer_birthday_week(text, text, date) from public;
grant  execute on function public.customer_birthday_week(text, text, date) to anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231200000', 'birthday_week_access') on conflict do nothing;

commit;

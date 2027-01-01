-- ============================================================================
-- 20270101130000_birthday_week_no_contacts.sql   (both databases: staging, then production)
-- The week of birthdays a customer account prints carries no mobile number, WhatsApp number or email any more (the user,
-- 2027-01-01: "remove email and phone number and whatsapp, only keep full name and insta account").
--
--   customer_birthday_week(p_id, p_token, p_sat)   as 20261231200000 and 20270101000000 left it, but a row is now
--                 {date, name, instagram, cake, pic}: the three contacts no longer leave the database for these accounts,
--                 and the pii_reveals row of a week read names birth_date only. Staff's own sheet is untouched.
--
-- An app built before this shows a dash where the contacts were. Rollback: run 20261231200000's function again, then
-- 20270101000000's swap of customer_tags for customer_tags_held in it.
-- Runs twice without harm. Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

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
     or not exists (select 1 from customer_tags_held ct where ct.customer_id = p_id and ct.tag_id = 'tag_saturday'
                       and _ctag_active(ct.starts_at, ct.expires_at)) then
    return jsonb_build_object('ok', true, 'on', false);
  end if;
  if p_sat is null then return jsonb_build_object('ok', true, 'on', true); end if;
  if extract(dow from p_sat) <> 6 or p_sat < v_today - 63 or p_sat > v_today + 98 then
    return jsonb_build_object('ok', false, 'error', 'date');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'date', to_char(d.day, 'YYYY-MM-DD'), 'name', c.name, 'instagram', c.socials ->> 'instagram',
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
     and exists (select 1 from customer_tags_held ct where ct.customer_id = c.id and ct.tag_id = 'tag_saturday'
                    and _ctag_active(ct.starts_at, ct.expires_at));

  insert into pii_reveals (who, fields, via, what, n_rows)
  select left('Customer account: ' || coalesce(c.name, p_id), 120), array['birth_date'], 'export',
         'Community birthdays, week to ' || to_char(p_sat, 'YYYY-MM-DD'), jsonb_array_length(v_rows)
    from customers c where c.id = p_id;
  return jsonb_build_object('ok', true, 'on', true, 'rows', v_rows);
end $function$;
revoke execute on function public.customer_birthday_week(text, text, date) from public;
grant  execute on function public.customer_birthday_week(text, text, date) to anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270101130000', 'birthday_week_no_contacts') on conflict do nothing;

commit;

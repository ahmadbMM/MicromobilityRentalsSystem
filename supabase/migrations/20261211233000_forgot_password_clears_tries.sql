-- ============================================================================
-- 20261211233000_forgot_password_clears_tries
--
-- A temporary password staff set also starts the rider's sign-in tries again (the user, 2026-12-11, with the staff
-- section Forgot password: "immediately reset the number of tries of writing the password for the customer").
-- customer_login counts wrong passwords in login_throttle under the account ('acct:<id>') and under what was typed
-- (the email in small letters, or 'phone:<digits>'); eight lock that key for 15 minutes. A rider who asked for a new
-- password after locking themselves out could not use it until the lock ran out.
--
-- staff_set_customer_temp_password now deletes, once the password is saved, the rows of: the account, an account
-- merged into it, its email and Apple address, and any typed number whose last nine digits are the account's (05...,
-- 9665... and +9665... are one number). A network's own count ('loginip:...') is left alone: it is not this rider's.
-- Nothing else in the function changes: the roles, the password's rule, the token's rotation, must_change_pwd and the
-- staff_actions line are as 20261029150000 left them (the body below is the live one, md5 b1c789832be5226ff5249dc511c0dcf0
-- on both databases on 2026-12-11, plus the delete).
-- ============================================================================

begin;

create or replace function public.staff_set_customer_temp_password(p_customer_id text, p_new_pwd text)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare n int; v_name text; v_who text; v_digits text; v_email text; v_apple text;
begin
  if not is_staff() then return false; end if;
  if not (is_admin() or (_staff_mod('queue', true)
          and exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null
                        and s.role in ('manager', 'frontdesk')))) then
    raise exception 'ROLE_REFUSED' using errcode = '42501';
  end if;
  if length(coalesce(p_new_pwd, '')) < 8 or public._pwd_common(p_new_pwd) then return false; end if;
  perform set_config('mm.temp_pwd', '1', true);
  update customers
     set password_hash   = crypt(p_new_pwd, gen_salt('bf', 10)),
         session_token   = encode(gen_random_bytes(24), 'hex'),
         must_change_pwd = true
   where id = p_customer_id
  returning name, regexp_replace(coalesce(phone, ''), '\D', '', 'g'), lower(btrim(coalesce(email, ''))),
            lower(btrim(coalesce(apple_email, '')))
       into v_name, v_digits, v_email, v_apple;
  get diagnostics n = row_count;
  perform set_config('mm.temp_pwd', '', true);
  if n > 0 then
    -- the sign-in tries start again (20261211233000)
    delete from login_throttle l
     where l.identifier = 'acct:' || p_customer_id
        or l.identifier in (select 'acct:' || m.id from customers m where m.merged_into = p_customer_id)
        or (v_email <> '' and l.identifier = v_email)
        or (v_apple <> '' and l.identifier = v_apple)
        or (length(v_digits) >= 9 and l.identifier like 'phone:%'
            and right(substr(l.identifier, 7), 9) = right(v_digits, 9));
    select coalesce(nullif(btrim(s.display_name), ''), u.email) into v_who
      from staff s left join auth.users u on u.id = s.user_id where s.user_id = auth.uid();
    insert into staff_actions (at, action, who, device, view, user_id, kind, entity, entity_id)
    values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
            left('Temporary password set for ' || coalesce(nullif(btrim(v_name), ''), p_customer_id), 300),
            left(coalesce(v_who, 'staff'), 80), 'server', 'customers', auth.uid(), 'pwd', 'customer', left(p_customer_id, 200));
  end if;
  return n > 0;
end $function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261211233000', 'forgot_password_clears_tries')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read only):
-- select (select prosecdef from pg_proc where oid = 'public.staff_set_customer_temp_password(text,text)'::regprocedure) as definer,
--        (select proconfig from pg_proc where oid = 'public.staff_set_customer_temp_password(text,text)'::regprocedure) as search_path,
--        position('delete from login_throttle' in pg_get_functiondef('public.staff_set_customer_temp_password(text,text)'::regprocedure)) > 0 as clears_tries,
--        has_function_privilege('anon', 'public.staff_set_customer_temp_password(text,text)', 'execute') as anon_can,
--        (select name from supabase_migrations.schema_migrations where version = '20261211233000') as ledger;

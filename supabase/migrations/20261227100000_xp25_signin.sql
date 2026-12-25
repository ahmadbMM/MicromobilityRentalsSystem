-- ============================================================================
-- 20261227100000_xp25_signin.sql   (applies to BOTH databases: staging, then production)
-- The sign-in page says why a try was refused, and the right password opens the account even with a small slip.
--
-- What and why:
-- card 4   The password had to match letter for letter. When the typed one does not fit, customer_login now tries the near
--          forms of it on the same account (_pwd_near_forms): spaces at the ends removed, the first letter's case switched,
--          every letter's case switched (Caps Lock), Arabic, Persian/Urdu, Hindi and Bengali digits read as 0-9 and 0-9 read
--          as each of them. One slip at a time, only forms that differ from what was typed, at most 6 more checks for the whole
--          try, never on a locked account and never on one without a password. Nothing else fits: a missing, extra or different
--          letter is refused as before. The saved password stays (an old hash is written again from the form that fits, not from
--          what was typed). A try that still fails counts once, so the lock after 8 stays as it is.
--          customer_change_password takes the same forms for "Current password".
--          Each rescue is counted in the new table login_rescues: a day, which slip, how many. No account, no name, no
--          identifier. Staff with the Analytics section read it through staff_login_rescues(p_days).
--          Staff sign-in is another door (Supabase Auth) and is not touched.
-- card 1   customer_login_why(p_identifier): why the try just refused was refused.
--            {"ok":false}                      it cannot say; the page keeps its one sentence
--            {"ok":true,"why":"none"}          no account signs in with this number or email
--            {"ok":true,"why":"pwd"}           there is one, and the password does not fit
--            {"ok":true,"why":"nopwd"}         the account never had a password its rider knows (it came through Google or Apple,
--                                              or the kiosk made it with one nobody saw)
--            {"ok":true,"why":"shared"}        the number is on two accounts or more and opens one of them only; another one has
--                                              an email to sign in with, and so has the one it opens (else pwd, nopwd or
--                                              locked, as for any account)
--            {"ok":true,"why":"locked"}        too many tries; "until" is the moment the lock ends. "net": true when it is the
--                                              network that is locked, which a new password does not lift
--          "n" is how many tries in a row were refused. Nobody can look people up with it: it answers only within two minutes
--          of a refused try on that same identifier (a lock is the one exception: customer_login says LOCKED to anybody
--          anyway), 120 times in ten minutes for one address. An archived account, one merged into another, a number that is
--          saved in another way or an email saved with a space beside it: {"ok":false}, never "none".
--          A password staff set lifts the lock already (staff_set_customer_temp_password, 20261211233000). The two buttons that
--          make a new password from an application (staff_community_new_password, staff_learn_new_password) did not: they do now.
--
-- How: customer_login, customer_change_password, staff_community_new_password and staff_learn_new_password are changed in
-- place from their live text (pg_get_functiondef + replace; the old text must occur exactly once or the file stops; a second
-- run finds the new text and does nothing), so every earlier patch, attribute and grant is kept. The live texts it was
-- written against, the same in both databases (md5 of prosrc):
--   customer_login(text,text)                          ab8ab897b987371756be772db8666d9e
--   customer_change_password(text,text,text,text)      13d5c42ba531233de658c2e1b7b6cf92
--   staff_community_new_password(uuid)                 7b7e5ec1ba309fa881ca1a0634f795fc
--   staff_learn_new_password(uuid)                     294c277a5e2ce75fcdeb7dca3b8893af
-- No row of an existing table is changed. No argument and no answer of an existing function changes.
--
-- Roll back: take the blocks marked (20261227100000) out of the four functions; drop function
-- public.customer_login_why(text), public.staff_login_rescues(integer), public._pwd_near_forms(text). The table may stay.
-- The page works without the file: a missing customer_login_why leaves today's sentence.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- ── how many riders a near form let in: a day, the slip, a count. No account, no name ──────────────────────────────────
create table if not exists public.login_rescues (
  day  date not null,
  form text not null,
  n    integer not null default 0,
  primary key (day, form)
);
alter table public.login_rescues enable row level security;
revoke all on table public.login_rescues from public, anon, authenticated;
grant select, insert, update, delete on table public.login_rescues to service_role;
comment on table public.login_rescues is
  'Sign-ins a near form of the password let in, per day (Riyadh) and slip: trim, first, caps, digits. No account. Written by customer_login, read by staff_login_rescues (20261227100000)';

-- ── the near forms of what was typed ────────────────────────────────────────────────────────────────────────────────────
-- One slip each, in the order they are tried; only forms that differ from what was typed and from each other; six at most.
create or replace function public._pwd_near_forms(p_pwd text)
returns table(ord integer, form text, pwd text)
language plpgsql
immutable
set search_path = public
as $fn$
declare
  p  text := coalesce(p_pwd, '');
  -- the letters that have two cases, pair by pair (the database's own upper() follows its locale)
  lo constant text := 'abcdefghijklmnopqrstuvwxyzàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþ';
  up constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞ';
  nn constant text := '0123456789';
  dg constant text[] := array['٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹', '०१२३४५६७८९', '০১২৩৪৫৬৭৮৯'];
  -- a space, a tab, a line end, a no-break space, the marks nobody sees
  sp constant text := ' ' || chr(9) || chr(10) || chr(13) || chr(160) || chr(8199) || chr(8203) || chr(8204) || chr(8205)
                      || chr(8206) || chr(8207) || chr(8234) || chr(8235) || chr(8236) || chr(8237) || chr(8238) || chr(8239)
                      || chr(8294) || chr(8295) || chr(8296) || chr(8297) || chr(12288) || chr(65279);
  c text; i integer;
  forms text[] := '{}'; pwds text[] := '{}';
begin
  if p = '' or char_length(p) > 200 then return; end if;
  forms := forms || 'trim'::text;
  pwds  := pwds || btrim(p, sp);
  for i in 1 .. char_length(p) loop
    c := substr(p, i, 1);
    if position(c in lo || up) > 0 then
      forms := forms || 'first'::text;
      pwds  := pwds || overlay(p placing translate(c, lo || up, up || lo) from i for 1);
      exit;
    end if;
  end loop;
  forms := forms || 'caps'::text;
  pwds  := pwds || translate(p, lo || up, up || lo);
  forms := forms || 'digits'::text;
  pwds  := pwds || translate(p, dg[1] || dg[2] || dg[3] || dg[4], nn || nn || nn || nn);
  for i in 1 .. 4 loop
    forms := forms || 'digits'::text;
    pwds  := pwds || translate(p, nn, dg[i]);
  end loop;
  return query
    select (row_number() over (order by q.o))::integer, q.f, q.w
      from (select distinct on (x.w) x.o, x.f, x.w
              from unnest(forms, pwds) with ordinality x(f, w, o)
             where x.w <> '' and x.w <> p
             order by x.w, x.o) q
     order by 1
     limit 6;
end $fn$;
revoke all on function public._pwd_near_forms(text) from public, anon, authenticated;
comment on function public._pwd_near_forms(text) is
  'The near forms of a typed password customer_login and customer_change_password also try, six at most (20261227100000)';

-- ── the four live functions ─────────────────────────────────────────────────────────────────────────────────────────────
do $patch$
declare r record; d text; n integer; done integer := 0;
begin
  for r in select * from (values
    ('public.customer_login(text,text)'::text,
     $o$  if not ok then
    insert into login_throttle as l (identifier, fails, locked_until, updated_at) values (ipk, 1, null, now())$o$::text,
     $n$  /* the right password with a small slip opens the account too: spaces at the ends, the first letter's case, every
     letter's case, the digits of another script (_pwd_near_forms). Only the accounts tried above, so never a locked one,
     never one without a password, and six more checks at most for the whole try. From here on p_pwd is the form that
     fits: an old hash is written again from it. The count holds no account (20261227100000) */
  if not ok and cardinality(tried) > 0 then
    declare nf record;
    begin
      for nf in select f.form, f.pwd, cu.id as cid
                  from _pwd_near_forms(p_pwd) f
                 cross join unnest(tried) with ordinality u(cid, o)
                  join customers cu on cu.id = u.cid
                 where left(cu.password_hash, 2) = '$2' or left(cu.password_hash, 7) = 'sha256:'
                 order by f.ord, u.o
                 limit 6 loop
        select * into c from customers where customers.id = nf.cid;
        if _cust_pwd_ok(c.password_hash, nf.pwd) then
          r := c; ok := true; p_pwd := nf.pwd;
          begin
            insert into login_rescues as lr (day, form, n) values ((now() at time zone 'Asia/Riyadh')::date, nf.form, 1)
              on conflict (day, form) do update set n = lr.n + 1;
          exception when others then null; -- a count never stands in a rider's way
          end;
          exit;
        end if;
      end loop;
    end;
  end if;
  if not ok then
    insert into login_throttle as l (identifier, fails, locked_until, updated_at) values (ipk, 1, null, now())$n$::text,
     'from _pwd_near_forms(p_pwd) f'::text),
    ('public.customer_change_password(text,text,text,text)',
     $o$  if has_pwd and not _cust_pwd_ok(c.password_hash, coalesce(p_current, '')) then$o$,
     $n$  if has_pwd and not _cust_pwd_ok(c.password_hash, coalesce(p_current, ''))
     /* and none of its near forms, as customer_login takes them (20261227100000) */
     and not exists (select 1 from _pwd_near_forms(p_current) f where _cust_pwd_ok(c.password_hash, f.pwd)) then$n$,
     'from _pwd_near_forms(p_current) f'),
    ('public.staff_community_new_password(uuid)',
     $o$  perform set_config('mm.temp_pwd', '', true);$o$,
     $n$  perform set_config('mm.temp_pwd', '', true);
  /* a new password lifts the sign-in lock, as staff_set_customer_temp_password's does (20261227100000) */
  delete from login_throttle t where t.identifier in (select k.identifier from _sign_in_lock_rows(c.id) k);$n$,
     'from _sign_in_lock_rows(c.id) k'),
    ('public.staff_learn_new_password(uuid)',
     $o$  perform set_config('mm.temp_pwd', '', true);$o$,
     $n$  perform set_config('mm.temp_pwd', '', true);
  /* a new password lifts the sign-in lock, as staff_set_customer_temp_password's does (20261227100000) */
  delete from login_throttle t where t.identifier in (select k.identifier from _sign_in_lock_rows(c.id) k);$n$,
     'from _sign_in_lock_rows(c.id) k')
  ) v(fn, old, new, mark) loop
    if to_regprocedure(r.fn) is null then raise exception '% is not in this database', r.fn; end if;
    d := pg_get_functiondef(r.fn::regprocedure);
    if position(r.mark in d) > 0 then
      raise notice '% has it already', r.fn;
      continue;
    end if;
    n := (length(d) - length(replace(d, r.old, ''))) / length(r.old);
    if n <> 1 then
      raise exception '%: the text this file changes occurs % times, not once. Read the live function again', r.fn, n;
    end if;
    execute replace(d, r.old, r.new);
    done := done + 1;
  end loop;
  raise notice '% functions changed', done;
end $patch$;

-- ── why the try just refused was refused ────────────────────────────────────────────────────────────────────────────────
create or replace function public.customer_login_why(p_identifier text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  no_answer constant jsonb := '{"ok": false}'::jsonb;
  ident text; digits text; mail boolean; k text;
  thr login_throttle%rowtype; ithr login_throttle%rowtype; athr login_throttle%rowtype;
  a customers%rowtype; b customers%rowtype;
  v_main text; v_net timestamptz; v_until timestamptz; v_fresh boolean; v_n integer; v_live integer := 0;
begin
  if p_identifier is null or char_length(p_identifier) > 320 then return no_answer; end if;
  /* read as customer_login reads it: the same key, the same accounts */
  ident := lower(trim(p_identifier));
  digits := regexp_replace(p_identifier, '\D', '', 'g');
  mail := position('@' in ident) > 0;
  if not mail and length(digits) < 6 then return no_answer; end if; -- customer_login looks nobody up by it
  k := case when mail then ident else 'phone:' || digits end;
  if not _ip_gate('loginwhy', 120, interval '10 minutes') then return no_answer; end if;

  select * into thr from login_throttle where identifier = k;
  v_fresh := coalesce(thr.fails, 0) > 0 and thr.updated_at >= now() - interval '2 minutes';
  v_n := coalesce(thr.fails, 0);
  if thr.locked_until > now() then v_until := thr.locked_until; end if;
  select * into ithr from login_throttle where identifier = 'loginip:' || _client_ip();
  if ithr.locked_until > now() then v_net := ithr.locked_until; end if;

  if mail then
    for b in select * from customers
              where lower(customers.email) = ident or lower(customers.apple_email) = ident
              order by (lower(customers.email) = ident) desc nulls last, customers.created_at
              limit 2 loop
      if a.id is null then a := b; end if;
      select * into athr from login_throttle where identifier = 'acct:' || b.id;
      if athr.locked_until > now() then v_until := greatest(v_until, athr.locked_until); end if;
      if a.id = b.id then v_n := greatest(v_n, coalesce(athr.fails, 0)); end if;
    end loop;
  else
    v_main := _phone_main(digits);
    if v_main is not null then
      select * into a from customers where customers.id = v_main;
      select * into athr from login_throttle where identifier = 'acct:' || v_main;
      v_n := greatest(v_n, coalesce(athr.fails, 0));
      /* a locked account is passed over by number: it is said only after a refused try, like the rest */
      if v_fresh and athr.locked_until > now() then v_until := greatest(v_until, athr.locked_until); end if;
      select count(*) into v_live from customers
       where customers.merged_into is null and customers.id <> v_main
         and regexp_replace(customers.phone, '\D', '', 'g') = digits
         and coalesce(nullif(btrim(customers.email), ''), nullif(btrim(customers.apple_email), '')) is not null;
    else
      /* only accounts merged into another hold it: they sign in, but not as an account of their own */
      select * into a from customers
       where regexp_replace(customers.phone, '\D', '', 'g') = digits limit 1;
    end if;
  end if;

  if v_fresh and v_net is null then
    if a.id is null then
      /* "no account" only when nothing near it is saved: an archived account, the number written another way (its last
         nine digits, or with or without the 0 the mobiles of six countries start with), the email with a space beside it */
      if mail then
        if exists (select 1 from customers
                    where lower(btrim(customers.email)) = ident or lower(btrim(customers.apple_email)) = ident
                       or lower(btrim(customers.archived_email)) = ident or lower(btrim(customers.archived_apple_email)) = ident) then
          return no_answer;
        end if;
      elsif exists (select 1
                      from customers
                     cross join lateral (values (regexp_replace(coalesce(customers.phone, ''), '\D', '', 'g')),
                                                (regexp_replace(coalesce(customers.archived_phone, ''), '\D', '', 'g'))) x(d)
                     where x.d <> ''
                       and (x.d = digits
                            or (length(x.d) >= 9 and length(digits) >= 9 and right(x.d, 9) = right(digits, 9))
                            or x.d in (regexp_replace(digits, '^(225|226|229|241|242|992)0', '\1'),
                                       regexp_replace(digits, '^(225|226|229|241|242|992)([1-9])', '\10\2')))) then
        return no_answer;
      end if;
      return jsonb_build_object('ok', true, 'why', 'none', 'until', null, 'n', v_n);
    end if;
    /* merged into another account: its own password still opens it, a new one goes to the other. Not explained */
    if a.merged_into is not null or a.archived_at is not null then return no_answer; end if;
    /* only when the account the number opens can sign in by email too: its own rider, with a wrong password and no email,
       would be sent to a door they do not have, and never told of a lock */
    if v_live > 0 and coalesce(nullif(btrim(a.email), ''), nullif(btrim(a.apple_email), '')) is not null then return jsonb_build_object('ok', true, 'why', 'shared', 'until', null, 'n', v_n); end if;
    /* no hash to fit, or the kiosk's own: made without an email, never signed in to, no password set since (the kiosk is
       newer than the activity log, so its first sign-in would stand there) */
    if (left(a.password_hash, 2) <> '$2' and left(a.password_hash, 7) <> 'sha256:')
       or (a.heard_from = 'desk' and not a.must_change_pwd
           and coalesce(btrim(a.email), '') = '' and coalesce(btrim(a.apple_email), '') = ''
           and a.created_at >= '2026-10-09'
           and not exists (select 1 from customer_activity ca
                            where ca.customer_id = a.id and ca.action in ('signin', 'signup', 'pwd_change', 'pwd_reset'))) then
      return jsonb_build_object('ok', true, 'why', 'nopwd', 'until', v_until, 'n', v_n);
    end if;
  end if;

  if v_net is not null then
    return jsonb_build_object('ok', true, 'why', 'locked', 'until', greatest(v_net, v_until), 'n', v_n, 'net', true);
  end if;
  if v_until is not null then
    return jsonb_build_object('ok', true, 'why', 'locked', 'until', v_until, 'n', v_n);
  end if;
  if not v_fresh then return no_answer; end if;
  return jsonb_build_object('ok', true, 'why', 'pwd', 'until', null, 'n', v_n);
end $fn$;
revoke all on function public.customer_login_why(text) from public, anon, authenticated;
grant execute on function public.customer_login_why(text) to anon, authenticated, service_role;
comment on function public.customer_login_why(text) is
  'Why the sign-in just refused was refused: none, pwd, nopwd, shared, locked (until), n tries. Only within two minutes of a refused try on that identifier; {"ok":false} when it cannot say (20261227100000)';

-- ── the rescues, for Analytics ──────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.staff_login_rescues(p_days integer default 30)
returns table(day date, form text, n integer)
language plpgsql
stable
security definer
set search_path = public
as $fn$
begin
  if not coalesce((select is_staff()), false) or not coalesce((select _staff_mod('analytics', false)), false) then
    raise exception 'STAFF_ONLY: staff only' using errcode = '42501';
  end if;
  return query
    select lr.day, lr.form, lr.n from login_rescues lr
     where lr.day > (now() at time zone 'Asia/Riyadh')::date - least(greatest(coalesce(p_days, 30), 1), 731)
     order by lr.day, lr.form;
end $fn$;
revoke all on function public.staff_login_rescues(integer) from public, anon, authenticated;
grant execute on function public.staff_login_rescues(integer) to authenticated, service_role;
comment on function public.staff_login_rescues(integer) is
  'Sign-ins a near form of the password let in, per day and slip, for Analytics (20261227100000)';

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare r record; f text; w text;
begin
  for r in select * from (values
      ('public.customer_login(text,text)', '_pwd_near_forms(p_pwd)', true),
      ('public.customer_change_password(text,text,text,text)', '_pwd_near_forms(p_current)', true),
      ('public.staff_community_new_password(uuid)', '_sign_in_lock_rows(c.id)', false),
      ('public.staff_learn_new_password(uuid)', '_sign_in_lock_rows(c.id)', false),
      ('public.customer_login_why(text)', 'loginwhy', true),
      ('public.staff_login_rescues(integer)', 'login_rescues', false)) v(fn, mark, riders) loop
    if not exists (select 1 from pg_proc p where p.oid = r.fn::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', r.fn;
    end if;
    if position(r.mark in pg_get_functiondef(r.fn::regprocedure)) = 0 then
      raise exception '% does not carry this file''s change (%)', r.fn, r.mark;
    end if;
    if not has_function_privilege('authenticated', r.fn, 'execute') then raise exception 'authenticated lost %', r.fn; end if;
    if has_function_privilege('anon', r.fn, 'execute') is distinct from r.riders then
      raise exception 'anon and %: % expected', r.fn, r.riders;
    end if;
  end loop;
  foreach f in array array['anon', 'authenticated'] loop
    if has_function_privilege(f, 'public._pwd_near_forms(text)', 'execute') then raise exception '% may run _pwd_near_forms', f; end if;
    if has_table_privilege(f, 'public.login_rescues', 'select,insert,update,delete') then raise exception '% may touch login_rescues', f; end if;
  end loop;
  if not (select c.relrowsecurity from pg_class c where c.oid = 'public.login_rescues'::regclass) then
    raise exception 'login_rescues has no row security';
  end if;
  if position('v_live > 0 and coalesce(nullif(btrim(a.email)' in pg_get_functiondef('public.customer_login_why(text)'::regprocedure)) = 0 then
    raise exception 'customer_login_why sends a rider without an email to sign in by email';
  end if;
  /* the forms themselves: one slip each, never the typed one, six at most */
  select string_agg(x.form, ',' order by x.ord) into w from _pwd_near_forms('Bike2026') x;
  if w is distinct from 'first,caps,digits,digits,digits,digits' then raise exception 'near forms of a plain password: %', w; end if;
  select string_agg(x.form || '=' || x.pwd, ',' order by x.ord) into w from _pwd_near_forms(' ab ') x;
  if w is distinct from 'trim=ab,first= Ab ,caps= AB ' then raise exception 'near forms with spaces: %', w; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227100000', 'xp25_signin')
on conflict do nothing;

commit;

-- new functions: the API re-reads them
notify pgrst, 'reload schema';

-- check: select to_regprocedure('public.customer_login_why(text)') is not null as why,
--               position('_pwd_near_forms' in pg_get_functiondef('public.customer_login(text,text)'::regprocedure)) > 0 as near_forms,
--               (select version from supabase_migrations.schema_migrations where version = '20261227100000') as ledger;

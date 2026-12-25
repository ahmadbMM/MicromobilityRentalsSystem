-- number below main: applied to staging and production on 2026-12-25, together with 100000, 120000 and 130000, before its file came here
-- ============================================================================
-- The website round's database half, d1: six small changes the website is waiting for (2026-12-25).
-- BOTH databases. Every function is patched in place, from the text that is live, so its arguments, SECURITY DEFINER,
-- search_path and grants stay. Each old text must be there exactly once or the file stops and nothing is changed; a
-- change that is there already is skipped with a notice (the file may run twice).
--
-- locker-both      customer_locker_reserve took 'both' (6-11 PM) after 8 PM, when its first half is over, and charged for
--                  two. It answers LOCKER_NOT_OPEN, as customer_locker_book and customer_locker_change do since
--                  20261225110000. _lk_ended itself stays as it is.
-- code-guards      _blood_code_guard and _ref_code_guard judged a booking again on every write of customer_booking_update,
--                  which names promo_code, type_preference and session_id each time: a rider's rating of a ride booked with
--                  such a code was refused (a Carbon bike staff handed over, a tag that has ended since). A booking whose
--                  code, bike type and session all stay as they were is not judged again. A new code, another type and
--                  another session are judged as before. The other update triggers of queue_entries were read: each one
--                  that can refuse already lets an unchanged or finished booking pass.
-- cert-limit       volunteer_cert_issue_session: the ten-a-day limit stood in front of a certificate the volunteer already
--                  has. It counts only when there is none to give back.
-- claim-title      customer_claim_get: the session object gains title_ar, after title, as session_opening and farm_night send it.
-- digits           _ascii_digits(text), new and internal: Arabic-Indic, Persian, Devanagari, Bengali and full-width digits
--                  as 0-9 (the website's lib/digits.ts toAsciiDigits). The functions that folded only the first two use it:
--                  promo_lookup, workshop_request, staff_set_referrer, _ref_norm, ask_code on both databases; _mkt_digits,
--                  _mkt_has_phone, _pay_phone, store_checkout where they exist. The file stops if an index, a generated
--                  column or a constraint is built on one of the four immutable ones (none is, in the migrations).
-- business-message site_messages gains want_date, people, city, bikes and session_id (all empty on every row there is);
--                  site_message_send stores p->'group' = {date, people, city, bikes} of a 'business' message. A part that
--                  is missing or makes no sense is stored empty; the message is never refused for it. session_id is for
--                  staff (the session made for that group): nothing here writes it.
--
-- The live text each patch expects comes from:
--   customer_locker_reserve 20261111235000     _blood_code_guard 20261109120001     _ref_code_guard 20261108200000
--   volunteer_cert_issue_session 20261110235400 as patched since                    customer_claim_get 20261014120000
--   site_message_send 20261119000600, before or after 20261225200000 (bh25_db1); bh25_db1 also runs after this file
--
-- Locks: site_messages (small) for the new columns, and sessions for the new foreign key; both last, for the end of the
-- transaction only. queue_entries and customers are not locked: a trigger's function is replaced, not the trigger.
--
-- Roll back: the reverse replace of each patch (pg_get_functiondef, new text -> old text, execute), then
--   drop function public._ascii_digits(text);  -- only once no function calls it
-- The new columns may stay: they are empty or hold what a sender said. Without them site_message_send must go back first.
-- ============================================================================
begin;
set local lock_timeout = '5s';

drop function if exists pg_temp._w26_sub(text, text, text, text, boolean);

-- p_mark: a piece of the new text that is not in the old function. p_opt: the function may be missing (store, marketplace)
create function pg_temp._w26_sub(p_fn text, p_mark text, p_old text, p_new text, p_opt boolean default false)
returns void language plpgsql as $f$
declare d text; n int;
begin
  if to_regprocedure(p_fn) is null then
    if p_opt then raise notice 'web26_small: % is not on this database: skipped', p_fn; return; end if;
    raise exception 'web26_small: % is missing', p_fn;
  end if;
  d := pg_get_functiondef(to_regprocedure(p_fn));
  if position(p_mark in d) > 0 then raise notice 'web26_small: % has this change already', p_fn; return; end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then raise exception 'web26_small: % holds the expected text % times, not once: %', p_fn, n, p_old; end if;
  execute replace(d, p_old, p_new);
end $f$;

-- ── locker-both ─────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp._w26_sub('public.customer_locker_reserve(text,text,text[],text,text[])', '_lk_ended(d, ''early'')',
$o$if not _lk_period_ok(k, p_period) or d is null or _lk_ended(d, p_period) then$o$,
$n$if not _lk_period_ok(k, p_period) or d is null or _lk_ended(d, p_period) or (p_period = 'both' and _lk_ended(d, 'early')) then$n$);

-- ── code-guards ─────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp._w26_sub(v.fn, 'new.promo_code is not distinct from old.promo_code',
$o$if coalesce(new.promo_code, '') = '' or (select is_staff()) then return new; end if;$o$,
$n$if coalesce(new.promo_code, '') = '' or (select is_staff()) then return new; end if;
  /* a booking whose code, bike type and session stay as they are is not judged again: customer_booking_update names
     all three on every write, a rating's included (20261226010000) */
  if tg_op = 'UPDATE' and new.promo_code is not distinct from old.promo_code
     and new.type_preference is not distinct from old.type_preference
     and new.session_id is not distinct from old.session_id then
    return new;
  end if;$n$)
  from (values ('public._blood_code_guard()'), ('public._ref_code_guard()')) v(fn);

-- ── cert-limit ──────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp._w26_sub('public.volunteer_cert_issue_session(text,text,text,text)', 'c.revoked_at is null',
$o$if (select count(*) from volunteer_certs c where c.customer_id = p_id and c.issued_at > now() - interval '1 day') >= 10 then$o$,
$n$if not exists (select 1 from volunteer_certs c
                  where c.customer_id = p_id and c.session_id = p_session and c.kind = 'session' and c.revoked_at is null)
     and (select count(*) from volunteer_certs c where c.customer_id = p_id and c.issued_at > now() - interval '1 day') >= 10 then$n$);

-- ── claim-title ─────────────────────────────────────────────────────────────────────────────────────────────────
select pg_temp._w26_sub('public.customer_claim_get(text)', '''title_ar''',
$o$'title', _s.title,$o$,
$n$'title', _s.title, 'title_ar', _s.title_ar,$n$);

-- ── digits ──────────────────────────────────────────────────────────────────────────────────────────────────────
do $dep$
declare r record;
begin
  for r in
    select d.refobjid::regprocedure as fn, pg_describe_object(d.classid, d.objid, d.objsubid) as what
      from pg_depend d
     where d.refclassid = 'pg_proc'::regclass
       and d.classid in ('pg_class'::regclass, 'pg_attrdef'::regclass, 'pg_constraint'::regclass)
       and d.refobjid in (to_regprocedure('public._ref_norm(text)'), to_regprocedure('public._pay_phone(text)'),
                          to_regprocedure('public._mkt_digits(text)'), to_regprocedure('public._mkt_has_phone(text)'))
  loop
    raise exception 'web26_small: % is built on %: its stored values must be worked out again with this change', r.what, r.fn;
  end loop;
end $dep$;

create or replace function public._ascii_digits(p text)
 returns text
 language sql
 immutable
 set search_path to ''
as $function$
  select translate(p, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९০১২৩৪৫৬৭৮৯０１２３４５６７８９',
                      '01234567890123456789012345678901234567890123456789')
$function$;
comment on function public._ascii_digits(text) is
  'Arabic-Indic, Persian, Devanagari, Bengali and full-width digits as 0-9; every other character as it is (20261226010000).';
revoke all on function public._ascii_digits(text) from public, anon, authenticated;
grant execute on function public._ascii_digits(text) to service_role;   -- as _ref_norm and _pay_phone, which call it

select pg_temp._w26_sub('public.promo_lookup(text,text,text)', '_ascii_digits(',
$o$translate(btrim(coalesce(p_code, '')), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')$o$,
$n$public._ascii_digits(btrim(coalesce(p_code, '')))$n$);
select pg_temp._w26_sub('public.workshop_request(jsonb)', '_ascii_digits(',
$o$translate(btrim(coalesce(p->>'code','')), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')$o$,
$n$public._ascii_digits(btrim(coalesce(p->>'code','')))$n$);
select pg_temp._w26_sub('public.staff_set_referrer(text,text)', '_ascii_digits(',
$o$translate(coalesce(p_ref, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')$o$,
$n$public._ascii_digits(coalesce(p_ref, ''))$n$);
select pg_temp._w26_sub('public._ref_norm(text)', '_ascii_digits(',
$o$translate(btrim(coalesce(p, '')), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')$o$,
$n$public._ascii_digits(btrim(coalesce(p, '')))$n$);
select pg_temp._w26_sub('public._pay_phone(text)', '_ascii_digits(',
$o$translate(coalesce(p, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')$o$,
$n$public._ascii_digits(coalesce(p, ''))$n$, true);
-- these four spell the digits out with chr() over several lines: their text goes through the helper first and the old
-- translate(), which then finds nothing left to change, stays
select pg_temp._w26_sub('public.ask_code(text)', '_ascii_digits(',
$o$translate(coalesce(p_code, ''),$o$, $n$translate(public._ascii_digits(coalesce(p_code, '')),$n$);
select pg_temp._w26_sub('public._mkt_digits(text)', '_ascii_digits(',
$o$translate(coalesce(p, ''),$o$, $n$translate(public._ascii_digits(coalesce(p, '')),$n$, true);
select pg_temp._w26_sub('public._mkt_has_phone(text)', '_ascii_digits(',
$o$translate(coalesce(p, ''),$o$, $n$translate(public._ascii_digits(coalesce(p, '')),$n$, true);
select pg_temp._w26_sub('public.store_checkout(text,text,text,jsonb)', '_ascii_digits(',
$o$translate(addr ->> 'short',$o$, $n$translate(public._ascii_digits(addr ->> 'short'),$n$, true);

-- ── business-message ────────────────────────────────────────────────────────────────────────────────────────────
-- three pieces of one function, put in together or not at all
do $s$
declare
  d text := pg_get_functiondef('public.site_message_send(jsonb)'::regprocedure);
  r record;
begin
  if position('want_date' in d) > 0 then raise notice 'web26_small: site_message_send stores the group already'; return; end if;
  for r in select * from (values
    (1, $o$  v_cust    text;$o$,
$n$  v_cust    text;
  v_group   jsonb := '{}'::jsonb;
  v_gdate   date;
  v_gpeople int;
  v_gcity   text;
  v_gbikes  text;$n$),
    (2, $o$  if v_lang !~ '^[a-z]{2}$' then v_lang := 'en'; end if;$o$,
$n$  if v_lang !~ '^[a-z]{2}$' then v_lang := 'en'; end if;
  /* a company's or a group's enquiry: the date, how many, the city, whose bikes (20261226010000). A part that is
     missing or makes no sense is left empty: the message is never refused for it. */
  if v_kind = 'business' and jsonb_typeof(p->'group') = 'object' then
    v_group := p->'group';
    if v_group->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      begin v_gdate := (v_group->>'date')::date; exception when others then v_gdate := null; end;
      -- from today on (a day's grace for a form left open past midnight), ten years ahead at most
      if v_gdate < (now() at time zone 'Asia/Riyadh')::date - 1
         or v_gdate > (now() at time zone 'Asia/Riyadh')::date + 3660 then v_gdate := null; end if;
    end if;
    if v_group->>'people' ~ '^[0-9]{1,4}$' then
      v_gpeople := (v_group->>'people')::int;
      if v_gpeople not between 1 and 1000 then v_gpeople := null; end if;
    end if;
    if v_group->>'city' in ('jeddah', 'riyadh') then v_gcity := v_group->>'city'; end if;
    if v_group->>'bikes' in ('ours', 'own') then v_gbikes := v_group->>'bikes'; end if;
  end if;$n$),
    (3, $o$customer_id, updated_by)$o$, $n$customer_id, updated_by, want_date, people, city, bikes)$n$),
    (4, $o$v_cust, 'website')$o$, $n$v_cust, 'website', v_gdate, v_gpeople, v_gcity, v_gbikes)$n$)
  ) x(o, was, now_) order by o loop
    if (length(d) - length(replace(d, r.was, ''))) / length(r.was) <> 1 then
      raise exception 'web26_small: site_message_send does not hold the expected text once: %', r.was;
    end if;
    d := replace(d, r.was, r.now_);
  end loop;
  execute d;
end $s$;

-- the columns come last: their locks are held only to the commit below
alter table public.site_messages
  add column if not exists want_date  date,
  add column if not exists people     integer check (people is null or people between 1 and 1000),
  add column if not exists city       text    check (city is null or city in ('jeddah', 'riyadh')),
  add column if not exists bikes      text    check (bikes is null or bikes in ('ours', 'own')),
  add column if not exists session_id text    references public.sessions(id) on update cascade on delete set null;
create index if not exists site_messages_session on public.site_messages (session_id) where session_id is not null;
comment on column public.site_messages.want_date  is 'Business enquiry: the date the group asked for (site_message_send p.group.date).';
comment on column public.site_messages.people     is 'Business enquiry: how many people, 1 to 1000 (p.group.people).';
comment on column public.site_messages.city       is 'Business enquiry: jeddah or riyadh (p.group.city).';
comment on column public.site_messages.bikes      is 'Business enquiry: ours, or own when they bring their own (p.group.bikes).';
comment on column public.site_messages.session_id is 'The session staff made for this group. Set by staff only.';

drop function pg_temp._w26_sub(text, text, text, text, boolean);

-- ── what must be true before this is kept ───────────────────────────────────────────────────────────────────────
do $chk$
declare r record; p pg_proc%rowtype;
begin
  for r in select * from (values
      -- function, a piece of this file's change, definer, may anon call it, may it be missing
      ('public.customer_locker_reserve(text,text,text[],text,text[])', '_lk_ended(d, ''early'')', true, true, false),
      ('public._blood_code_guard()', 'new.promo_code is not distinct from old.promo_code', true, false, false),
      ('public._ref_code_guard()', 'new.promo_code is not distinct from old.promo_code', true, false, false),
      ('public.volunteer_cert_issue_session(text,text,text,text)', 'c.revoked_at is null', true, true, false),
      ('public.customer_claim_get(text)', '_s.title_ar', true, true, false),
      ('public.site_message_send(jsonb)', 'v_gpeople', true, true, false),
      ('public.promo_lookup(text,text,text)', '_ascii_digits(', true, true, false),
      ('public.workshop_request(jsonb)', '_ascii_digits(', true, true, false),
      ('public.ask_code(text)', '_ascii_digits(', true, true, false),
      ('public.staff_set_referrer(text,text)', '_ascii_digits(', true, false, false),
      ('public._ref_norm(text)', '_ascii_digits(', false, false, false),
      ('public._ascii_digits(text)', 'translate(', false, false, false),
      ('public._pay_phone(text)', '_ascii_digits(', false, false, true),
      ('public._mkt_digits(text)', '_ascii_digits(', false, false, true),
      ('public._mkt_has_phone(text)', '_ascii_digits(', false, false, true),
      ('public.store_checkout(text,text,text,jsonb)', '_ascii_digits(', true, true, true)) v(fn, mark, def, pub, opt) loop
    if to_regprocedure(r.fn) is null then
      if r.opt then continue; end if;
      raise exception 'web26_small: % is missing', r.fn;
    end if;
    select * into p from pg_proc x where x.oid = to_regprocedure(r.fn);
    if position(r.mark in p.prosrc) = 0 then raise exception 'web26_small: % does not carry this file''s change', r.fn; end if;
    if p.prosecdef is distinct from r.def
       or not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') then
      raise exception 'web26_small: % lost SECURITY DEFINER or its search_path', r.fn;
    end if;
    if r.pub and not has_function_privilege('anon', p.oid, 'execute') then
      raise exception 'web26_small: anon cannot run %', r.fn;
    elsif not r.pub and has_function_privilege('anon', p.oid, 'execute') then
      raise warning 'web26_small: anon may run %: this file did not grant it, look at it', r.fn;
    end if;
    if (select count(*) from pg_proc x where x.pronamespace = p.pronamespace and x.proname = p.proname) <> 1 then
      raise exception 'web26_small: % has a second signature', r.fn;
    end if;
  end loop;
  if has_function_privilege('anon', 'public._ascii_digits(text)', 'execute')
     or has_function_privilege('authenticated', 'public._ascii_digits(text)', 'execute') then
    raise exception 'web26_small: a client role may run _ascii_digits';
  end if;
  if public._ascii_digits(chr(1632) || chr(1641) || chr(1776) || chr(1785) || chr(2406) || chr(2415)
                          || chr(2534) || chr(2543) || chr(65296) || chr(65305) || ' A-7') is distinct from '0909090909 A-7' then
    raise exception 'web26_small: _ascii_digits reads digits wrong: was the file saved in another encoding?';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261226010000', 'web26_small')
on conflict do nothing;

commit;

notify pgrst, 'reload schema';

-- check: select position('_s.title_ar' in pg_get_functiondef('public.customer_claim_get(text)'::regprocedure)) > 0 as claim_title,
--               position('_lk_ended(d, ''early'')' in pg_get_functiondef('public.customer_locker_reserve(text,text,text[],text,text[])'::regprocedure)) > 0 as locker_both,
--               (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'site_messages'
--                   and column_name in ('want_date','people','city','bikes','session_id')) = 5 as message_columns,
--               exists (select 1 from supabase_migrations.schema_migrations where version = '20261226010000') as ledger;

-- ============================================================================
-- Custom bike requests (2026-12-01): the website's custom bike designer (micromobility.sa/custom-bike) sends a
-- rider's design of an ALVAS DA54 road bike here, and the staff app's Custom bikes section reads and works them.
--
--  1. custom_bike_requests   one row per request. The reference people see is 'CB-' || lpad(id, 4, '0'). `code` is
--     the design's share code (micromobility.sa/custom-bike?d=<code>), `design` the designer's own state. `factory`
--     and `shop` are the lines the customer saw, written in English by the website: [{k, v, p, pantone?}] (label,
--     value, price, and the Pantone code where a line has one). factory = the manufacturer's order; shop = the
--     accessories MicroMobility supplies locally. A snapshot, so staff read what the customer read even after the
--     price list changes. RLS on, no policy, no table grant: read and written through the functions below only.
--  2. custom_bike_request(p jsonb)   the website's Send request. Anyone may call it; metered per network
--     (_ip_gate 'custombike', 8 in 10 minutes). Keys: name, phone (+9665XXXXXXXX or another +code number, as
--     workshop_request reads it), notes, lang, customer_id + token (optional: a signed-in rider, _cust_token_ok),
--     model, code, design, factory, shop, factory_total, shop_total. Answers {ok, id, ref}, with repeat: true when
--     the same phone sent the same code in the last 10 minutes, or {ok: false, error}: throttled, name, phone,
--     notes, model, design (a bad code, design, factory or shop), total.
--  3. staff_custom_bike_list(p_status)   staff with Sales (_staff_mod('cashier'): the section comes with Sales in
--     the staff app, as the Store does, so staff_set_access never hears of it). Newest first, 300 at most, every
--     column and ref.
--  4. staff_custom_bike_set(p_id, p_status, p_note)   staff with Sales, change. The status (null keeps it) and
--     the team's note (null keeps it, '' clears it); stamps updated_at and updated_by (the account's name, else
--     its email). Answers {ok, row} or {ok: false, error: 'gone'}.
--
-- Rollback:
--   drop function if exists public.staff_custom_bike_set(bigint, text, text), public.staff_custom_bike_list(text),
--     public.custom_bike_request(jsonb), public._cbk_lines(jsonb, integer, integer);
--   drop table if exists public.custom_bike_requests;
--   delete from supabase_migrations.schema_migrations where version = '20261201235500';
-- Idempotent. Needs _ip_gate (20260922121000), _name_chars_ok (20260925190000), _cust_token_ok (20261005210100),
-- _staff_mod (20261121300000) and _ask_who (20261113010000). Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

-- 1. the table ---------------------------------------------------------------------------------------------------

create table if not exists public.custom_bike_requests (
  id            bigint generated always as identity primary key,
  customer_id   text references public.customers(id) on delete set null,
  name          text not null check (length(name) between 1 and 120),
  phone         text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  notes         text check (notes is null or length(notes) <= 600),
  lang          text not null default 'en' check (lang ~ '^[a-z]{2}$'),
  model         text not null check (model ~ '^[a-z0-9_-]{1,30}$'),
  code          text not null check (length(code) between 1 and 600 and code ~ '^[A-Za-z0-9._~-]+$'),
  design        jsonb not null check (jsonb_typeof(design) = 'object' and octet_length(design::text) <= 6000),
  factory       jsonb not null check (jsonb_typeof(factory) = 'array' and jsonb_array_length(factory) between 1 and 40),
  shop          jsonb not null default '[]'::jsonb check (jsonb_typeof(shop) = 'array' and jsonb_array_length(shop) <= 30),
  factory_total numeric not null check (factory_total between 0 and 500000),
  shop_total    numeric not null check (shop_total between 0 and 500000),
  status        text not null default 'new'
                check (status in ('new', 'contacted', 'quoted', 'ordered', 'delivered', 'cancelled')),
  staff_note    text check (staff_note is null or length(staff_note) <= 1000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  updated_by    text check (updated_by is null or length(updated_by) <= 120)
);
create index if not exists custom_bike_requests_status_created on public.custom_bike_requests (status, created_at desc);
create index if not exists custom_bike_requests_phone on public.custom_bike_requests (phone, created_at desc);
alter table public.custom_bike_requests enable row level security;
revoke all on public.custom_bike_requests from public, anon, authenticated;

-- 2. the lines of an order, as kept -----------------------------------------------------------------------------------
-- An array of p_min to p_max lines {k: label (1-60), v: value (up to 160), p: price (a number, 0 to 200000),
-- pantone: optional (up to 120)}; no <, > or backtick in the three texts. Answers the lines with only those keys,
-- in the order sent, or null when anything is off.
create or replace function public._cbk_lines(p jsonb, p_min integer, p_max integer)
 returns jsonb
 language plpgsql
 immutable
 set search_path to 'public'
as $function$
declare e jsonb; out jsonb := '[]'::jsonb; v_pan text;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) < p_min or jsonb_array_length(p) > p_max then
    return null;
  end if;
  for e in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object'
       or jsonb_typeof(e->'k') is distinct from 'string' or jsonb_typeof(e->'v') is distinct from 'string'
       or jsonb_typeof(e->'p') is distinct from 'number'
       or (e ? 'pantone' and jsonb_typeof(e->'pantone') not in ('string', 'null')) then
      return null;
    end if;
    v_pan := nullif(btrim(coalesce(e->>'pantone', '')), '');
    if length(btrim(e->>'k')) not between 1 and 60 or length(e->>'v') > 160 or coalesce(length(v_pan), 0) > 120
       or (e->>'k') ~ '[<>`]' or (e->>'v') ~ '[<>`]' or coalesce(v_pan, '') ~ '[<>`]'
       or (e->>'p')::numeric < 0 or (e->>'p')::numeric > 200000 then
      return null;
    end if;
    out := out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
             'k', btrim(e->>'k'), 'v', btrim(e->>'v'), 'p', (e->>'p')::numeric, 'pantone', v_pan)));
  end loop;
  return out;
end $function$;

-- 3. the website's Send request ----------------------------------------------------------------------------------------
create or replace function public.custom_bike_request(p jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  v_name    text := regexp_replace(trim(coalesce(p->>'name','')), '\s+', ' ', 'g');
  v_phone   text := trim(coalesce(p->>'phone',''));
  v_notes   text := nullif(trim(coalesce(p->>'notes','')), '');
  v_lang    text := coalesce(nullif(p->>'lang',''), 'en');
  v_model   text := coalesce(p->>'model','');
  v_code    text := coalesce(p->>'code','');
  v_design  jsonb := p->'design';
  v_factory jsonb;
  v_shop    jsonb;
  v_ft      numeric;
  v_st      numeric;
  v_cust    text;
  v_prev    bigint;
  v_id      bigint;
begin
  if not _ip_gate('custombike', 8, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'throttled');
  end if;
  /* name and phone exactly as workshop_request reads them (20261111235300) */
  if v_name = '' or length(v_name) > 120 or not _name_chars_ok(v_name) then return jsonb_build_object('ok', false, 'error', 'name'); end if;
  if v_phone !~ '^\+[1-9][0-9]{7,14}$' or (v_phone like '+966%' and v_phone !~ '^\+9665[0-9]{8}$') then
    return jsonb_build_object('ok', false, 'error', 'phone'); end if;
  if v_notes is not null and length(v_notes) > 600 then return jsonb_build_object('ok', false, 'error', 'notes'); end if;
  if v_lang !~ '^[a-z]{2}$' then v_lang := 'en'; end if;
  if v_model !~ '^[a-z0-9_-]{1,30}$' then return jsonb_build_object('ok', false, 'error', 'model'); end if;
  if length(v_code) not between 1 and 600 or v_code !~ '^[A-Za-z0-9._~-]+$' then return jsonb_build_object('ok', false, 'error', 'design'); end if;
  if v_design is null or jsonb_typeof(v_design) <> 'object' or octet_length(v_design::text) > 6000 then
    return jsonb_build_object('ok', false, 'error', 'design'); end if;
  v_factory := _cbk_lines(p->'factory', 1, 40);
  v_shop := _cbk_lines(coalesce(p->'shop', '[]'::jsonb), 0, 30);
  if v_factory is null or v_shop is null then return jsonb_build_object('ok', false, 'error', 'design'); end if;
  begin
    v_ft := round((p->>'factory_total')::numeric, 2);
    v_st := round((p->>'shop_total')::numeric, 2);
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'total');
  end;
  /* "not between" also refuses a missing total (null) and NaN, which sorts above every number */
  if v_ft is null or v_st is null or v_ft not between 0 and 500000 or v_st not between 0 and 500000 then
    return jsonb_build_object('ok', false, 'error', 'total'); end if;
  if coalesce(p->>'customer_id','') <> '' and coalesce(p->>'token','') <> '' and _cust_token_ok(p->>'customer_id', p->>'token') then
    v_cust := p->>'customer_id';
  end if;

  perform pg_advisory_xact_lock(hashtext('custombike:' || v_phone));
  /* The same design from the same phone again (a double tap, a lost answer) gets its reference back. */
  select id into v_prev from custom_bike_requests
   where phone = v_phone and code = v_code and created_at > now() - interval '10 minutes'
   order by id desc limit 1;
  if v_prev is not null then
    return jsonb_build_object('ok', true, 'id', v_prev, 'ref', 'CB-' || lpad(v_prev::text, 4, '0'), 'repeat', true);
  end if;

  insert into custom_bike_requests(customer_id, name, phone, notes, lang, model, code, design, factory, shop,
                                   factory_total, shop_total, updated_by)
  values (v_cust, v_name, v_phone, v_notes, v_lang, v_model, v_code, v_design, v_factory, v_shop, v_ft, v_st, 'website')
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'ref', 'CB-' || lpad(v_id::text, 4, '0'));
end $function$;

-- 4. staff: the list -----------------------------------------------------------------------------------------------
create or replace function public.staff_custom_bike_list(p_status text default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'extensions'
as $function$
begin
  if not _staff_mod('cashier', false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('new', 'contacted', 'quoted', 'ordered', 'delivered', 'cancelled') then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc)
      from (select r.*, 'CB-' || lpad(r.id::text, 4, '0') as ref
              from custom_bike_requests r
             where p_status is null or r.status = p_status
             order by r.created_at desc, r.id desc
             limit 300) x), '[]'::jsonb);
end $function$;

-- 5. staff: the status and the team's note ---------------------------------------------------------------------------
create or replace function public.staff_custom_bike_set(p_id bigint, p_status text, p_note text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare v_note text := case when p_note is null then null else btrim(p_note) end;
        r custom_bike_requests%rowtype;
begin
  if not _staff_mod('cashier', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('new', 'contacted', 'quoted', 'ordered', 'delivered', 'cancelled') then
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  if v_note is not null and length(v_note) > 1000 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  update custom_bike_requests c
     set status = coalesce(p_status, c.status),
         staff_note = case when v_note is null then c.staff_note else nullif(v_note, '') end,
         updated_at = now(),
         updated_by = left(_ask_who(), 120)
   where c.id = p_id
  returning c.* into r;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  return jsonb_build_object('ok', true, 'row', to_jsonb(r) || jsonb_build_object('ref', 'CB-' || lpad(r.id::text, 4, '0')));
end $function$;

-- 6. who may call what -----------------------------------------------------------------------------------------------
revoke all on function public._cbk_lines(jsonb, integer, integer) from public, anon, authenticated;
revoke all on function public.custom_bike_request(jsonb) from public;
grant execute on function public.custom_bike_request(jsonb) to anon, authenticated;
revoke all on function public.staff_custom_bike_list(text) from public, anon;
grant execute on function public.staff_custom_bike_list(text) to authenticated;
revoke all on function public.staff_custom_bike_set(bigint, text, text) from public, anon;
grant execute on function public.staff_custom_bike_set(bigint, text, text) to authenticated;

-- 7. checks --------------------------------------------------------------------------------------------------------
do $chk$
declare f text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.custom_bike_requests'::regclass) then
    raise exception 'custom_bike_requests has no row level security';
  end if;
  if has_table_privilege('anon', 'public.custom_bike_requests', 'select')
     or has_table_privilege('anon', 'public.custom_bike_requests', 'insert')
     or has_table_privilege('authenticated', 'public.custom_bike_requests', 'select')
     or has_table_privilege('authenticated', 'public.custom_bike_requests', 'insert')
     or has_table_privilege('authenticated', 'public.custom_bike_requests', 'update') then
    raise exception 'custom_bike_requests is open past its functions';
  end if;
  foreach f in array array['public.custom_bike_request(jsonb)', 'public.staff_custom_bike_list(text)',
                           'public.staff_custom_bike_set(bigint,text,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and 'search_path=public, extensions' = any (p.proconfig)) then
      raise exception '% is not SECURITY DEFINER, or has lost its search_path', f;
    end if;
  end loop;
  if not has_function_privilege('anon', 'public.custom_bike_request(jsonb)', 'execute')
     or not has_function_privilege('authenticated', 'public.custom_bike_request(jsonb)', 'execute') then
    raise exception 'the website cannot reach custom_bike_request';
  end if;
  if has_function_privilege('anon', 'public.staff_custom_bike_list(text)', 'execute')
     or has_function_privilege('anon', 'public.staff_custom_bike_set(bigint,text,text)', 'execute')
     or has_function_privilege('anon', 'public._cbk_lines(jsonb,integer,integer)', 'execute')
     or has_function_privilege('authenticated', 'public._cbk_lines(jsonb,integer,integer)', 'execute') then
    raise exception 'a staff or inner function is open to a signed-out caller';
  end if;
  if not has_function_privilege('authenticated', 'public.staff_custom_bike_list(text)', 'execute')
     or not has_function_privilege('authenticated', 'public.staff_custom_bike_set(bigint,text,text)', 'execute') then
    raise exception 'the staff app cannot reach its functions';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201235500', 'custom_bike_requests')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

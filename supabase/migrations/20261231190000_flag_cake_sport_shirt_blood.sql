-- ============================================================================
-- Four more fields staff can ask a rider to correct (the user, 2026-12-31: "add more fields in ask to correct", "such as
-- birthday cake image"): 'cake' (the birthday cake picture, or just the name), 'sport' (whether they compete, and under
-- which federations), 'shirt' (the T-shirt size) and 'blood_type'.
--
--  1. Both *_fields_known checks take the four names (rebuilt from the live lists), and staff_flag_customer keeps them.
--  2. customer_fix_save takes blood_type (A+ .. O-, or 'unknown'); it took sport and shirt already. The cake is saved
--     through customer_set_cake, as before.
--  3. customer_set_cake, customer_set_sport, customer_set_shirt and customer_set_blood_type (My Account, the check-up's
--     cake, the website's pages) answer a standing flag on their field, as customer_set_whatsapp does: _flag_answered.
--  4. _fix_changed compares the four: the same again is no answer (the owner, 2026-11-09). "Just my name", "No" and
--     "I don't know my blood type" are to these fields what "I don't have one" is to the others: always an answer, or a
--     rider with no picture to give, no sport or no known blood type could never book again.
--  5. The Flagged list's before and after hold each one's value (_flag_val).
--
-- Run this BEFORE the app that offers the four. Without the app nothing changes: nobody is flagged for them.
-- Rollback: withdraw standing flags on the four, then the patches backwards (each carries '(20261231190000)'), both
-- checks without the four names, drop function public._flag_answered(customers, text), public._flag_val(customers, text).
-- Idempotent (a function already carrying '(20261231190000)' is left alone).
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


-- ── 1. the names ─────────────────────────────────────────────────────────────────────────────
do $do$
declare r record; names text[]; list text;
begin
  for r in select conrelid::regclass::text as tbl, conname, pg_get_constraintdef(oid) as def
             from pg_constraint where conname in ('customers_fix_fields_known', 'customer_flags_fields_known') loop
    names := array(select m[1] from regexp_matches(r.def, '''([a-z0-9_]+)''::text', 'g') m);
    if cardinality(names) < 21 then raise exception 'names not read from %', r.conname; end if;
    names := names || array(select x from unnest(array['cake', 'sport', 'shirt', 'blood_type']) x where x <> all(names));
    list := (select string_agg(quote_literal(x), ', ' order by o) from unnest(names) with ordinality u(x, o));
    execute format('alter table public.%I drop constraint %I', r.tbl, r.conname);
    if r.tbl = 'customers' then
      execute format('alter table public.customers add constraint %I check (fix_fields is null or fix_fields <@ array[%s]::text[])', r.conname, list);
    else
      execute format('alter table public.customer_flags add constraint %I check (cardinality(fields) > 0 and fields <@ array[%s]::text[])', r.conname, list);
    end if;
  end loop;
end $do$;

do $do$
declare d text;
begin
  select pg_get_functiondef('public.staff_flag_customer(text, text[], text)'::regprocedure) into d;
  if position('(20261231190000)' in d) > 0 then return; end if;
  d := pg_temp._once(d, $a$'linkedin','emergency','emergency2'])$a$,
                        $b$'linkedin','emergency','emergency2','cake','sport','shirt','blood_type'  /* (20261231190000) */])$b$);
  execute d;
end $do$;


-- ── 2. comparing, the history's value, and a flag answered outside customer_fix_save ─────────
do $do$
declare d text;
begin
  select pg_get_functiondef('public._fix_changed(customers, text, text[], text[])'::regprocedure) into d;
  if position('(20261231190000)' in d) > 0 then return; end if;
  d := pg_temp._once(d, $a$             else false  -- the password,$a$,
$b$             -- (20261231190000) "Just my name", "No" and "I don't know" are answers however often they are given
             when k = 'cake' then n.cake_choice = 'pic' and n.cake_pic is not distinct from c.cake_pic
             when k = 'sport' then n.sport_competes and c.sport_competes
               and n.sport_federations is not distinct from c.sport_federations
               and lower(btrim(coalesce(n.sport_other, ''))) = lower(btrim(coalesce(c.sport_other, '')))
             when k = 'shirt' then n.shirt_size is not distinct from c.shirt_size
             when k = 'blood_type' then n.blood_type is distinct from 'unknown' and n.blood_type is not distinct from c.blood_type
             else false  -- the password,$b$);
  execute d;
end $do$;

create or replace function public._flag_val(c customers, k text)
 returns jsonb
 language sql
 immutable
 set search_path to 'public'
as $function$
  select case k
    when 'cake' then case when c.cake_choice is not null then jsonb_build_object('choice', c.cake_choice, 'pic', c.cake_pic) end
    when 'sport' then case when c.sport_competes is not null then
      jsonb_build_object('competes', c.sport_competes, 'federations', c.sport_federations, 'other', c.sport_other) end
    when 'shirt' then to_jsonb(c.shirt_size)
    when 'blood_type' then to_jsonb(c.blood_type)
  end;
$function$;
revoke all on function public._flag_val(customers, text) from public, anon, authenticated;

-- c: the account as it was before the save. Called by the four customer_set_* functions after theirs.
create or replace function public._flag_answered(c customers, k text)
 returns void
 language plpgsql
 set search_path to 'public'
as $function$
declare n customers%rowtype;
begin
  if not (k = any(coalesce(c.fix_fields, '{}'::text[]))) then return; end if;
  select * into n from customers where customers.id = c.id;
  if _flag_val(n, k) is null or not (k = any(_fix_changed(c, c.id, array[k]))) then return; end if; -- cleared, or the same again
  update customers set fix_fields = nullif(array_remove(fix_fields, k), '{}'::text[]) where id = c.id returning * into n;
  update customer_flags cf set
      changes = cf.changes || jsonb_build_object(k, jsonb_build_object('before', _flag_val(c, k), 'after', _flag_val(n, k), 'at', now())),
      status      = case when n.fix_fields is null then 'answered' else 'pending' end,
      answered_at = case when n.fix_fields is null then now() else null end
    where cf.customer_id = c.id and cf.status = 'pending' and k = any(cf.fields);
end $function$;
revoke all on function public._flag_answered(customers, text) from public, anon, authenticated;


-- ── 3. the savers ────────────────────────────────────────────────────────────────────────────
do $do$
declare d text;
begin
  select pg_get_functiondef('public.customer_set_cake(text, text, text, text)'::regprocedure) into d;
  if position('(20261231190000)' in d) = 0 then
    d := pg_temp._once(d, $a$declare u text := btrim(coalesce(p_pic, ''));$a$, $b$declare u text := btrim(coalesce(p_pic, '')); c customers%rowtype;$b$);
    d := pg_temp._once(d, $a$  update customers set cake_choice$a$, $b$  select * into c from customers where customers.id = p_id for update;  -- (20261231190000)
  update customers set cake_choice$b$);
    d := pg_temp._once(d, $a$  return found;$a$, $b$  if not found then return false; end if;
  perform _flag_answered(c, 'cake');
  return true;$b$);
    execute d;
  end if;

  select pg_get_functiondef('public.customer_set_sport(text, text, boolean, text[], text)'::regprocedure) into d;
  if position('(20261231190000)' in d) = 0 then
    d := pg_temp._once(d, $a$declare f text[]; o text;$a$, $b$declare f text[]; o text; c customers%rowtype;$b$);
    d := pg_temp._once(d, $a$  update customers set sport_competes$a$, $b$  select * into c from customers where customers.id = p_id for update;  -- (20261231190000)
  update customers set sport_competes$b$);
    d := pg_temp._once(d, $a$  return found;$a$, $b$  if not found then return false; end if;
  perform _flag_answered(c, 'sport');
  return true;$b$);
    execute d;
  end if;

  select pg_get_functiondef('public.customer_set_shirt(text, text, text)'::regprocedure) into d;
  if position('(20261231190000)' in d) = 0 then
    d := pg_temp._once(d, $a$declare v text := _shirt_clean(p_size);$a$, $b$declare v text := _shirt_clean(p_size); c customers%rowtype;$b$);
    d := pg_temp._once(d, $a$  update customers set shirt_size$a$, $b$  select * into c from customers where customers.id = p_id for update;  -- (20261231190000)
  update customers set shirt_size$b$);
    d := pg_temp._once(d, $a$  return found;$a$, $b$  if not found then return false; end if;
  perform _flag_answered(c, 'shirt');
  return true;$b$);
    execute d;
  end if;

  select pg_get_functiondef('public.customer_set_blood_type(text, text, text)'::regprocedure) into d;
  if position('(20261231190000)' in d) = 0 then
    d := pg_temp._once(d, $a$  v text := nullif(upper(btrim(coalesce(p_type, ''))), '');$a$, $b$  v text := nullif(upper(btrim(coalesce(p_type, ''))), '');
  c customers%rowtype;$b$);
    d := pg_temp._once(d, $a$  update customers set blood_type$a$, $b$  select * into c from customers where customers.id = p_id for update;  -- (20261231190000)
  update customers set blood_type$b$);
    d := pg_temp._once(d, $a$  return found;$a$, $b$  if not found then return false; end if;
  perform _flag_answered(c, 'blood_type');
  return true;$b$);
    execute d;
  end if;

  select pg_get_functiondef('public.customer_fix_save(text, text, jsonb)'::regprocedure) into d;
  if position('(20261231190000)' in d) = 0 then
    d := pg_temp._once(d, $a$      when 'heard_from' then
        if v not in$a$, $b$      when 'blood_type' then  -- (20261231190000)
        v := upper(v);
        if v = 'UNKNOWN' then v := 'unknown'; end if;
        if v not in ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'unknown') then continue; end if;
        update customers set blood_type = v where id = p_id;
      when 'heard_from' then
        if v not in$b$);
    d := pg_temp._once(d, $a$else to_jsonb(c)->k2 end$a$, $b$else coalesce(_flag_val(c, k2), to_jsonb(c)->k2) end$b$);
    d := pg_temp._once(d, $a$else to_jsonb(n)->k2 end$a$, $b$else coalesce(_flag_val(n, k2), to_jsonb(n)->k2) end$b$);
    execute d;
  end if;
end $do$;


insert into supabase_migrations.schema_migrations (version, name)
values ('20261231190000', 'flag_cake_sport_shirt_blood') on conflict do nothing;

commit;

-- Check (read-only):
-- select (select count(*) from pg_constraint where conname in ('customers_fix_fields_known', 'customer_flags_fields_known')
--     and convalidated and pg_get_constraintdef(oid) like '%''emergency2''%' and pg_get_constraintdef(oid) like '%''cake''%'
--     and pg_get_constraintdef(oid) like '%''blood_type''%') as checks,
--   (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and prosrc like '%(20261231190000)%') as patched,
--   (select bool_and(prosecdef) from pg_proc where proname in ('customer_set_cake', 'customer_set_sport', 'customer_set_shirt',
--     'customer_set_blood_type', 'customer_fix_save', 'staff_flag_customer')) as definer,
--   has_function_privilege('anon', 'public._flag_answered(customers, text)', 'execute') as anon_helper,
--   has_function_privilege('anon', 'public.customer_set_cake(text, text, text, text)', 'execute') as anon_cake,
--   (select name from supabase_migrations.schema_migrations where version = '20261231190000') as ledger;

-- ============================================================================
-- A Community member's profession and company or school are required (the user, 2026-12-06: "force community
-- members the next time they open the website or login to ask them for their profession and company/school
-- unskippable").
--
--  1. _customer_asks (patched in place) asks 'profession' and 'workplace' of every live Community member
--     (tag_saturday) with none on file, as the Instagram (20261009235000) and the sport (20261110233000): the
--     check-up opens at sign-in and when the site opens signed in, and customer_create_booking refuses the
--     member's bookings meanwhile (FIX_FIRST). customer_fix_save already takes both (2-80 / 2-120 characters).
--  2. customer_fix_save (patched in place): "I don't have one" never clears a member's profession or company or
--     school, as it never clears a member's Instagram. Sent anyway, the field stays asked.
--
-- Ship the booking app that treats both as the member's own asks BEFORE this runs (it then offers no "I don't
-- have one" and names the field "Company or school"); the live app already draws both boxes.
--
-- Rollback: run both patches backwards (each carries '(20261206170000)').
-- Idempotent (each patch is skipped when its function already carries '(20261206170000)').
-- ============================================================================

begin;

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

do $do$
declare d text;
begin
  select pg_get_functiondef('public._customer_asks(text)'::regprocedure) into d;
  if position('(20261206170000)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$    if c.sport_competes is null and not ('sport' = any(f)) then
      f := f || 'sport'::text;
    end if;$a$,
$b$    if c.sport_competes is null and not ('sport' = any(f)) then
      f := f || 'sport'::text;
    end if;
    -- and their profession and company or school (20261206170000)
    if coalesce(btrim(c.profession),'') = '' and not ('profession' = any(f)) then
      f := f || 'profession'::text;
    end if;
    if coalesce(btrim(c.workplace),'') = '' and not ('workplace' = any(f)) then
      f := f || 'workplace'::text;
    end if;$b$);
  execute d;
end $do$;

do $do$
declare d text;
begin
  select pg_get_functiondef('public.customer_fix_save(text,text,jsonb)'::regprocedure) into d;
  if position('(20261206170000)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$      case k
        when 'profession' then update customers set profession = null where id = p_id;$a$,
$b$      -- a community member's profession and company or school are required: never cleared here (20261206170000)
      if k in ('profession', 'workplace') and exists (select 1 from customer_tags ct
                                                        where ct.customer_id = p_id and ct.tag_id = 'tag_saturday'
                                                          and _ctag_active(ct.starts_at, ct.expires_at)) then
        continue;
      end if;
      case k
        when 'profession' then update customers set profession = null where id = p_id;$b$);
  execute d;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261206170000', 'community_profession_required') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   position('(20261206170000)' in pg_get_functiondef('public._customer_asks(text)'::regprocedure)) > 0 as asks,
--   position('(20261206170000)' in pg_get_functiondef('public.customer_fix_save(text,text,jsonb)'::regprocedure)) > 0 as fix_save,
--   (select bool_and(prosecdef) from pg_proc where pronamespace = 'public'::regnamespace
--      and proname in ('_customer_asks', 'customer_fix_save')) as definer,
--   exists (select 1 from supabase_migrations.schema_migrations
--            where version = '20261206170000' and name = 'community_profession_required') as ledger;

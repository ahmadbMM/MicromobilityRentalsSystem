-- Forgot password and Custom bikes can be switched off on an account that keeps Bookings / Sales (the user, 2026-12-13:
-- "let me switch those off separately"). A section list then carries '-forgotpw' / '-custombikes'; staff_set_access
-- takes the markers, and _staff_mod refuses that section (Forgot password reads as Bookings, Custom bikes as Sales,
-- otherwise). staff_set_customer_temp_password and the two custom bike functions ask for their own section now.
begin;

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

create or replace function public._staff_mod(p_mod text, p_edit boolean default false)
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select exists(
    select 1 from staff s
     where s.user_id = auth.uid() and s.disabled_at is null
       and s.role is distinct from 'volunteer'
       and not (p_edit and s.role = 'owner')  -- the Owner role only looks
       and (s.role = 'admin'
            or ((case when p_mod in ('customers', 'community', 'badgereq', 'market') then array['customers', 'community']
                      when p_mod in ('vendors', 'fnb') then array['vendors', 'fnb']
                      when p_mod in ('sessions', 'lockers', 'waitlist', 'forgotpw') then array['queue']
                      when p_mod in ('store', 'payments', 'custombikes') then array['cashier']
                      else array[p_mod] end)
                && (case when p_edit then coalesce(s.modules_edit, s.modules_view, _staff_role_mods(s.role))
                         else coalesce(s.modules_view, _staff_role_mods(s.role)) end)
                -- switched off on its own (20261213170000)
                and not (p_mod in ('forgotpw', 'custombikes')
                         and ('-' || p_mod) = any(coalesce(s.modules_view, '{}'::text[])
                                                  || case when p_edit then coalesce(s.modules_edit, '{}'::text[]) else '{}'::text[] end)))))
$function$;

do $p$
declare d text;
begin
  d := pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure);
  if position('(20261213170000)' in d) = 0 then
    d := pg_temp._once(d, $a$'team','volunteers'];$a$, $b$'team','volunteers','-forgotpw','-custombikes'];  -- switch-off markers (20261213170000)$b$);
    d := pg_temp._once(d, $a$if p_edit is not null and not (p_edit <@ coalesce(p_view, allowed)) then$a$,
      $b$if p_edit is not null and not (array(select x from unnest(p_edit) x where x not like '-%') <@ coalesce(p_view, allowed)) then$b$);
    execute d;
  end if;

  d := pg_get_functiondef('public.staff_set_customer_temp_password(text,text)'::regprocedure);
  if position($a$_staff_mod('forgotpw', true)$a$ in d) = 0 then
    execute pg_temp._once(d, $a$_staff_mod('queue', true)$a$, $b$_staff_mod('forgotpw', true)$b$);
  end if;

  d := pg_get_functiondef('public.staff_custom_bike_set(bigint,text,text)'::regprocedure);
  if position($a$_staff_mod('custombikes'$a$ in d) = 0 then
    execute pg_temp._once(d, $a$_staff_mod('cashier', true)$a$, $b$_staff_mod('custombikes', true)$b$);
  end if;

  d := pg_get_functiondef('public.staff_custom_bike_list(text,bigint)'::regprocedure);
  if position($a$_staff_mod('custombikes'$a$ in d) = 0 then
    execute pg_temp._once(d, $a$_staff_mod('cashier', false)$a$, $b$_staff_mod('custombikes', false)$b$);
  end if;
end $p$;

do $chk$
declare f text;
begin
  foreach f in array array['public._staff_mod(text,boolean)', 'public.staff_set_access(uuid,text,text[],text[])',
    'public.staff_set_customer_temp_password(text,text)', 'public.staff_custom_bike_set(bigint,text,text)',
    'public.staff_custom_bike_list(text,bigint)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261213170000', 'section_switch_off')
on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select position('-forgotpw' in pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure)) > 0 set_access,
--        position('custombikes' in pg_get_functiondef('public._staff_mod(text,boolean)'::regprocedure)) > 0 staff_mod,
--        position($$_staff_mod('forgotpw'$$ in pg_get_functiondef('public.staff_set_customer_temp_password(text,text)'::regprocedure)) > 0 temp_pwd,
--        position($$_staff_mod('custombikes'$$ in pg_get_functiondef('public.staff_custom_bike_list(text,bigint)'::regprocedure)) > 0 cb_list;

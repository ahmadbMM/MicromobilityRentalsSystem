-- The Saturday poster's route, set by staff (the user, 2026-12-15: "allow staff to update the route in the future").
-- The standing Saturday route behind /my-bookings?route=saturday is one site_content row, which only admins may write.
-- staff_sat_poster_route_save writes that one row for anyone who may edit the Saturday ride section: a map link (https),
-- the line's points and its turn points. Null, or a route with nothing in it, takes the row away. Run again: same result.
-- Undo: drop function if exists public.staff_sat_poster_route_save(jsonb, text);
begin;

create or replace function public.staff_sat_poster_route_save(p jsonb, p_by text default null)
returns boolean
language plpgsql security definer set search_path to 'public'
as $$
declare
  k constant text := 'route.track.saturday_2d_social_2d_ride';
  v_map text := btrim(coalesce(p ->> 'map', ''));
  v_pts jsonb := coalesce(p -> 'pts', '[]'::jsonb);
  v_turns jsonb := coalesce(p -> 'turns', '[]'::jsonb);
begin
  if not coalesce(is_staff(), false) or not coalesce(_staff_mod('satride', true), false) then
    raise exception 'ROLE_REFUSED' using errcode = '42501';
  end if;
  if v_map <> '' and (length(v_map) > 500 or v_map !~* '^https://[^[:space:]"<>`]+$') then
    raise exception 'BAD_URL' using errcode = '22023';
  end if;
  if jsonb_typeof(v_pts) <> 'array' or jsonb_typeof(v_turns) <> 'array' or pg_column_size(p) > 200000 then
    raise exception 'BAD_ROUTE' using errcode = '22023';
  end if;
  if jsonb_array_length(v_pts) > 2000 or jsonb_array_length(v_turns) > 30
     or exists (select 1 from jsonb_array_elements(v_pts) x
                 where case when jsonb_typeof(x) <> 'array' then true
                            when jsonb_typeof(x -> 0) is distinct from 'number' or jsonb_typeof(x -> 1) is distinct from 'number' then true
                            else abs((x ->> 0)::numeric) > 90 or abs((x ->> 1)::numeric) > 180 end) then
    raise exception 'BAD_ROUTE' using errcode = '22023';
  end if;
  if v_map = '' and jsonb_array_length(v_pts) < 2 and jsonb_array_length(v_turns) = 0 then
    delete from site_content where key = k;
    return true;
  end if;
  insert into site_content (key, value, updated_by)
  values (k, jsonb_build_object('v', 1, 'pts', v_pts, 'turns', v_turns)
             || case when v_map <> '' then jsonb_build_object('map', v_map) else '{}'::jsonb end,
          nullif(left(btrim(coalesce(p_by, '')), 80), ''))
  on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by;
  return true;
end $$;
revoke all on function public.staff_sat_poster_route_save(jsonb, text) from public, anon;
grant execute on function public.staff_sat_poster_route_save(jsonb, text) to authenticated;
comment on function public.staff_sat_poster_route_save(jsonb, text) is
  'The Saturday poster''s standing route (20261215120000): map link, line and turn points, by anyone who may edit the Saturday ride section.';

insert into supabase_migrations.schema_migrations (version, name)
values ('20261215120000', 'sat_poster_route')
on conflict (version) do nothing;

commit;

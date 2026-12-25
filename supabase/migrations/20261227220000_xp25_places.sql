-- The list of places: where to go, what it looks like, where to park and what is there.
--
-- Why. Directions led to a pin and nothing more. Staff now keep a short list of places (name, pin, parking pin, photo, note and
-- what is there) in Settings, Places, and pick one on a session. A session names its place in bike_slots._pl (the place's id).
--
--  1. places: read and written by staff only (written by those who edit sessions). Riders never read the table.
--  2. session_places(p_id, p_token): what riders read. Only the places of sessions the caller can see (the rule of
--     list_sessions: open ones for anybody, a tagged one for who holds the tag or a booking), from yesterday on, never of a draft
--     or a deleted one, never of a ride whose meeting point staff still hold back (reveal_at ahead and no meeting point in its row).
--     So the meeting point of a ride behind a tag does not show to others through this list.
--  3. A session with a place also carries its name and pin in meet_name, meet_url, meet_lat and meet_lng, as before: the website, the
--     Wallet passes, the calendar and the messages need no change. When staff correct the place, the coming sessions that name it
--     follow (_places_to_sessions). A circuit night keeps none of these (its place is the circuit), and stays so.
--  4. _sess_news_state and _sess_news_diff (20261227145000) are patched in place where they exist: naming the place of a session
--     that already meets there is not a change of place, and a circuit night that names the circuit is not one either. A place from
--     the list given to a session that named none is not a change (a kind's tick in Settings gives it to every coming session of that
--     kind at once), and a ride whose meeting point is held back keeps its place out of the news.
--  5. Two rows: the circuit booth (its pin has been in the app's code) and the Saturday ride's meeting point (the pin of the latest
--     Saturday ride, else the link in the app's code). No photo, no parking, no ticks: the team enters those.
--
-- Changes no booking and no session row. Runs twice without harm.
-- Rollback: supabase/rollbacks/20261227220000_xp25_places.sql. Check (read only): supabase/checks/xp25-places.sql

begin;
set local lock_timeout = '5s';

create table if not exists public.places (
  id         text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  name_ar    text check (char_length(name_ar) <= 80),
  lat        double precision check (lat between -90 and 90),
  lng        double precision check (lng between -180 and 180),
  url        text check (url ~ '^https://[^\s"<>`]+$' and char_length(url) <= 500),
  park_lat   double precision check (park_lat between -90 and 90),
  park_lng   double precision check (park_lng between -180 and 180),
  park_url   text check (park_url ~ '^https://[^\s"<>`]+$' and char_length(park_url) <= 500),
  photo      text check (photo ~ '^https://[^\s"<>`]+$' and char_length(photo) <= 500),
  note       text check (char_length(note) <= 200),
  note_ar    text check (char_length(note_ar) <= 200),
  ticks      text[] not null default '{}' check (ticks <@ array['toilets', 'prayer', 'water', 'changing', 'showers', 'lockers', 'parking', 'seats', 'stepfree', 'firstaid']::text[]),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint places_pin check ((lat is null) = (lng is null) and (lat is not null or url is not null)),
  constraint places_park check ((park_lat is null) = (park_lng is null))
);
comment on table public.places is 'Where sessions are held: pin, parking, photo, note and what is there. A session names one in bike_slots._pl. Riders read session_places().';

alter table public.places enable row level security;
revoke all on table public.places from public, anon, authenticated;
grant select, insert, update, delete on table public.places to authenticated;
grant all on table public.places to service_role;

drop policy if exists "places staff read" on public.places;
create policy "places staff read" on public.places for select to authenticated using ((select is_staff()));
drop policy if exists "places edit insert" on public.places;
create policy "places edit insert" on public.places for insert to authenticated with check ((select _staff_mod('sessions', true)));
drop policy if exists "places edit update" on public.places;
create policy "places edit update" on public.places for update to authenticated
  using ((select _staff_mod('sessions', true))) with check ((select _staff_mod('sessions', true)));
drop policy if exists "places edit delete" on public.places;
create policy "places edit delete" on public.places for delete to authenticated using ((select _staff_mod('sessions', true)));

-- The place a session's bike_slots name, or null (bike_slots is text and may hold anything).
create or replace function public._sess_place(p_slots text)
returns text
language plpgsql immutable security definer set search_path to 'public'
as $$
begin
  if p_slots is null or position('"_pl"' in p_slots) = 0 then return null; end if;
  return nullif(btrim(coalesce(p_slots::jsonb ->> '_pl', '')), '');
exception when others then return null;
end $$;
revoke all on function public._sess_place(text) from public, anon, authenticated;

create or replace function public._places_stamp()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  new.updated_at := now(); new.updated_by := auth.uid();
  return new;
end $$;
revoke all on function public._places_stamp() from public, anon, authenticated;

-- Staff corrected a place: the coming sessions that name it, and carry a meeting point, take the new name and pin.
create or replace function public._places_to_sessions()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare r record;
begin
  for r in select x.id from sessions x
            where x.session_date >= to_char(_ksa_today(), 'YYYY-MM-DD') and x.status <> 'deleted' and _sess_place(x.bike_slots) = new.id
              and (x.meet_name is not null or x.meet_url is not null or x.meet_lat is not null)
              and (x.meet_name, x.meet_name_ar, x.meet_url, x.meet_lat, x.meet_lng) is distinct from (new.name, new.name_ar, new.url, new.lat, new.lng)
  loop
    begin
      update sessions set meet_name = new.name, meet_name_ar = new.name_ar, meet_url = new.url, meet_lat = new.lat, meet_lng = new.lng where id = r.id;
    exception when others then
      raise warning 'place %: session % kept its meeting point (%)', new.id, r.id, sqlerrm;
    end;
  end loop;
  return null;
end $$;
revoke all on function public._places_to_sessions() from public, anon, authenticated;

drop trigger if exists a_door_guard on public.places;
create trigger a_door_guard before insert or delete or update on public.places for each row execute function public._door_write_guard();
drop trigger if exists places_stamp on public.places;
create trigger places_stamp before insert or update on public.places for each row execute function public._places_stamp();
drop trigger if exists places_audit on public.places;
create trigger places_audit after delete or update on public.places for each row execute function public._audit_row();
drop trigger if exists places_to_sessions on public.places;
create trigger places_to_sessions after update of name, name_ar, url, lat, lng on public.places for each row
  when ((old.name, old.name_ar, old.url, old.lat, old.lng) is distinct from (new.name, new.name_ar, new.url, new.lat, new.lng))
  execute function public._places_to_sessions();

-- What riders read. A wrong or missing sign-in answers as a signed-out visitor, as list_sessions does (the website calls it without one).
create or replace function public.session_places(p_id text default null, p_token text default null)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare mine boolean := p_id is not null and p_token is not null and _cust_token_ok(p_id, p_token); v jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'name_ar', p.name_ar, 'lat', p.lat, 'lng', p.lng, 'url', p.url,
           'park_lat', p.park_lat, 'park_lng', p.park_lng, 'park_url', p.park_url, 'photo', p.photo, 'note', p.note, 'note_ar', p.note_ar,
           'ticks', to_jsonb(p.ticks)) order by p.id), '[]'::jsonb) into v
    from places p
   where p.id in (
     select _sess_place(x.bike_slots) from sessions x
      where x.session_date >= to_char(_ksa_today() - 1, 'YYYY-MM-DD')
        and x.status <> 'deleted' and not x.draft
        and position('"_pl"' in coalesce(x.bike_slots, '')) > 0
        and not (x.reveal_at is not null and x.reveal_at > now()
                 and x.meet_url is null and x.meet_lat is null and nullif(btrim(coalesce(x.meet_name, '')), '') is null)
        and (x.required_tag_id is null
             or (mine and (
               (exists (select 1 from customer_tags ct where ct.customer_id = p_id and ct.tag_id = x.required_tag_id
                           and _ctag_active(ct.starts_at, ct.expires_at))
                 and (coalesce(x.ride_kind, '') <> 'fri' or coalesce(_member_active(p_id), false)))
               or exists (select 1 from queue_entries q where q.session_id = x.id and q.customer_id = p_id
                             and q.status in ('waiting', 'waitlist', 'active', 'done'))))));
  return jsonb_build_object('ok', true, 'rows', v);
end $$;
revoke all on function public.session_places(text, text) from public, anon, authenticated;
grant execute on function public.session_places(text, text) to anon, authenticated, service_role;

-- The news of a changed ride (20261227145000), patched in place.
do $patch$
declare
  d text; n int;
  o0 text := $o$  if coalesce(j ->> '_pl', '') <> '' and to_regclass('public.places') is not null then$o$;
  r0 text := $o$  if coalesce(j ->> '_pl', '') <> '' and not (nm is null and pin is null and coalesce(s.reveal_at > now(), false)) and to_regclass('public.places') is not null then$o$;
  o4 text := $o$  return jsonb_build_object('date', left(s.session_date, 10),$o$;
  r4 text := $o$  /* pl: the place is one of the list */
  return case when coalesce(j ->> '_pl', 'jcc') <> 'jcc' then '{"pl":true}'::jsonb else '{}'::jsonb end || jsonb_build_object('date', left(s.session_date, 10),$o$;
  o1 text := $o$      if pl.name is not null then
        nm := pl.name;$o$;
  r1 text := $o$      if pl.name is not null and nm is null and pin is null and j ->> '_pl' <> 'jcc' then
        nm := pl.name;$o$;
  o2 text := $o$ then nm := nullif(btrim(coalesce(s.location, '')), ''); end if;$o$;
  r2 text := $o$ then nm := nullif(btrim(coalesce(s.location, '')), '');
    /* a circuit night says no place in its row: it is the circuit, whether it names that place or not */
    if nm is null and pin is null and (j ->> '_pl' = 'jcc' or (coalesce(s.ride_kind, 'jcc') = 'jcc' and s.event_kind is null)) then nm := 'JCC'; end if;
  end if;$o$;
  o3 text := $o$'\s+', '', 'g'));
  pm := _pin_moved(p_was ->> 'pin', p_now ->> 'pin');$o$;
  r3 text := $o$'\s+', '', 'g'));
  pm := _pin_moved(p_was ->> 'pin', p_now ->> 'pin');
  /* the same point under a first or another name has not moved; a link and coordinates cannot be compared, so there another name counts */
  if nm and not pm and p_was ->> 'pin' is not null and p_now ->> 'pin' is not null
     and (p_was ->> 'place' is null or (p_was ->> 'pin' ~ '^https?:') = (p_now ->> 'pin' ~ '^https?:')) then nm := false; end if;
  /* a place of the list given to a session that named none: told on the ticket, not a change */
  if p_now ? 'pl' and p_was ->> 'place' is null and p_was ->> 'pin' is null then nm := false; pm := false; end if;$o$;
begin
  if to_regprocedure('public._sess_news_state(sessions)') is null or to_regprocedure('public._sess_news_diff(jsonb,jsonb)') is null then
    raise notice 'the news of a changed ride is not here: nothing to patch';
    return;
  end if;
  d := pg_get_functiondef('public._sess_news_state(sessions)'::regprocedure);
  if position(r0 in d) > 0 and position(r1 in d) > 0 and position(r2 in d) > 0 and position(r4 in d) > 0 then raise notice '_sess_news_state: already patched';
  else
    n := (length(d) - length(replace(d, o1, ''))) / length(o1);
    if n <> 1 then raise exception '_sess_news_state: the place is read % times, not once', n; end if;
    n := (length(d) - length(replace(d, o2, ''))) / length(o2);
    if n <> 1 then raise exception '_sess_news_state: the location is read % times, not once', n; end if;
    n := (length(d) - length(replace(d, o0, ''))) / length(o0) + 10 * ((length(d) - length(replace(d, o4, ''))) / length(o4));
    if n <> 11 then raise exception '_sess_news_state: its place or its answer is not there once (%)', n; end if;
    execute replace(replace(replace(replace(d, o0, r0), o1, r1), o2, r2), o4, r4);
  end if;
  d := pg_get_functiondef('public._sess_news_diff(jsonb,jsonb)'::regprocedure);
  if position(r3 in d) > 0 then raise notice '_sess_news_diff: already patched';
  else
    n := (length(d) - length(replace(d, o3, ''))) / length(o3);
    if n <> 1 then raise exception '_sess_news_diff: the pin is compared % times, not once', n; end if;
    execute replace(d, o3, r3);
  end if;
end $patch$;

-- The two places whose pin is already known. Left alone once they exist.
insert into public.places (id, name, name_ar, lat, lng, url)
values ('jcc', 'Jeddah Corniche Circuit', 'حلبة كورنيش جدة', 21.624565, 39.106812, 'https://maps.app.goo.gl/zJLjmiaJgfJDKQwY7')
on conflict (id) do nothing;
insert into public.places (id, name, name_ar, lat, lng, url)
select 'saturday', 'Saturday ride meeting point', 'نقطة تجمع جولة السبت', l.meet_lat, l.meet_lng,
       coalesce(l.meet_url, 'https://maps.app.goo.gl/pdcMn1mGcCdabia7A?g_st=ic')
  from (select 1) one
  left join lateral (select x.meet_lat, x.meet_lng, x.meet_url from sessions x
                      where x.ride_kind = 'saturday' and x.status <> 'deleted' and x.meet_url ~ '^https://[^\s"<>`]+$'
                      order by x.session_date desc, x.id desc limit 1) l on true
on conflict (id) do nothing;

do $chk$
declare f text;
begin
  foreach f in array array['_sess_place(text)', '_places_stamp()', '_places_to_sessions()', 'session_places(text,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = ('public.' || f)::regprocedure and p.prosecdef and p.proconfig::text like '%search_path=public%') then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') is distinct from (f !~ '^_') then raise exception '%: its rights are not as written here', f; end if;
  end loop;
  foreach f in array array['_sess_news_state(sessions)', '_sess_news_diff(jsonb,jsonb)'] loop
    if to_regprocedure('public.' || f) is not null and (has_function_privilege('anon', 'public.' || f, 'execute')
       or not exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.' || f) and p.prosecdef and p.proconfig::text like '%search_path=public%')) then
      raise exception '% lost its attributes', f;
    end if;
  end loop;
  if not (select relrowsecurity from pg_class where oid = 'public.places'::regclass) or has_table_privilege('anon', 'public.places', 'select') then raise exception 'places is open'; end if;
  if (select count(*) from places where id in ('jcc', 'saturday')) <> 2 then raise exception 'the first places are missing'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227220000', 'xp25_places')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- ============================================================================
-- KAUST Triathlon: visitors, and relay teams (the user, 2026-12-01: "add an option for people to book as visitors, add
-- staff a way to join relay team members and let anyone participating in a relay join his team members"). The user's
-- picks the same day: visitors are community members only, free, no cap; a relay racer joins with a team code (as
-- Victory Lap's doubles); each teammate picks the legs they do, one person up to two, so a team is two or three people
-- and each of swim, bike and run is done once; the KAUST Triathlon Visitor badge comes with a visitor's check-in.
--
--  1. queue_entries.tri_race takes 'visitor': a member coming to watch. A visitor's row is booked with no bike
--     (type_preference 'Own'), so it takes none of the racers' places: every place count already leaves an own bike out
--     on every kind but the Petromin night. customer_create_booking now stores the race it is given on a KAUST
--     Triathlon booking (it->>'tri_race'), so a visitor is a visitor from the first moment.
--  2. _ktri_entry_guard: a rider's new visitor place needs the community tag (NOT_MEMBER) and no bike (VISITOR_NO_BIKE);
--     a rider's new row carries no team (only customer_tri_team and staff set one). Staff are exempt, as before.
--  3. customer_set_tri_race: a visitor's place is not turned into a race (nor a race into a visitor) by the rider;
--     changing the race leaves the relay team (the team's race is the team's).
--  4. queue_entries.tri_team ('KT-XXXX') and tri_legs ('swim', 'bike,run', ...: one or two of swim, bike, run).
--  5. customer_tri_team(op): 'new' starts a team on the rider's own relay place and gives its code; 'join' joins one
--     with a code (takes the team's race; at most three people; a leg already taken is refused, LEG_TAKEN); 'legs'
--     changes the rider's own legs; 'leave' leaves the team. tri_team_peek reads a code before joining (the race and
--     the legs taken, no names; 30 tries in ten minutes from one address). customer_tri_teams: the rider's teams, with
--     each teammate's first name and legs (race partners may see each other's first name: the one exception to
--     members-see-nobody, the user's pick of 2026-11-04).
--  6. Staff join, split and move teams by writing tri_team / tri_legs directly (staff update policy).
--  7. The KAUST Triathlon Visitor badge's words: earned with a visitor's check-in, or given by staff.
--
-- Safe before the app: the old app sends no tri_race on the booking and never reads the new columns.
-- Rollback: drop function public.customer_tri_team(text,text,text,text,text,text), public.tri_team_peek(text,text,text,text),
--   public.customer_tri_teams(text,text), public._kt_legs_norm(text); alter table public.queue_entries drop column tri_team,
--   drop column tri_legs; restore queue_entries_tri_race_chk without 'visitor'; re-run _ktri_entry_guard and
--   customer_set_tri_race from 20261122150000 and customer_create_booking from its previous live definition.
-- ============================================================================
begin;
set local lock_timeout = '5s';

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if position(b in def) > 0 then return def; end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

-- ── 1, 4. the columns ──────────────────────────────────────────────────────────
alter table public.queue_entries drop constraint if exists queue_entries_tri_race_chk;
alter table public.queue_entries add constraint queue_entries_tri_race_chk
  check (tri_race is null or tri_race in ('oly', 'spr', 'oly_team', 'spr_team', 'champs', 'visitor'));
alter table public.queue_entries add column if not exists tri_team text;
alter table public.queue_entries add column if not exists tri_legs text;
alter table public.queue_entries drop constraint if exists queue_entries_tri_team_chk;
alter table public.queue_entries add constraint queue_entries_tri_team_chk
  check (tri_team is null or tri_team ~ '^KT-[A-Z0-9]{2,12}$');
alter table public.queue_entries drop constraint if exists queue_entries_tri_legs_chk;
alter table public.queue_entries add constraint queue_entries_tri_legs_chk
  check (tri_legs is null or tri_legs in ('swim', 'bike', 'run', 'swim,bike', 'swim,run', 'bike,run'));
comment on column public.queue_entries.tri_team is
  'KAUST Triathlon relay team code (KT-XXXX): teammates share it on the same session (20261201170000).';
comment on column public.queue_entries.tri_legs is
  'KAUST Triathlon relay legs this teammate does: one or two of swim, bike, run, in that order (20261201170000).';

-- One to two distinct legs, said in the race's order; null when the answer is not that.
create or replace function public._kt_legs_norm(p text)
 returns text
 language sql
 immutable
 set search_path to 'public'
as $function$
  select case when count(*) between 1 and 2 and count(*) = count(distinct l) and bool_and(l in ('swim', 'bike', 'run'))
              then string_agg(l, ',' order by array_position(array['swim', 'bike', 'run'], l)) end
    from (select lower(btrim(x)) l from unnest(string_to_array(coalesce(p, ''), ',')) x where btrim(x) <> '') z;
$function$;
revoke execute on function public._kt_legs_norm(text) from public, anon, authenticated;

-- ── 1. the booking stores the race it is given on a KAUST Triathlon place ─────
do $do$
declare v text;
begin
  select pg_get_functiondef('public.customer_create_booking'::regproc) into v;
  v := pg_temp._once(v,
    $a$      vl                                              -- Victory Lap and the Arena race: race, division, team (20261017210000, 20261028200000)
    ) values ($a$,
    $b$      vl,                                             -- Victory Lap and the Arena race: race, division, team (20261017210000, 20261028200000)
      tri_race                                        -- the KAUST Triathlon: the race, or visitor (20261201170000)
    ) values ($b$);
  v := pg_temp._once(v,
    $a$           then it->'vl' end
    )$a$,
    $b$           then it->'vl' end,
      case when coalesce(s.ride_kind, '') = 'ktri'
                and it->>'tri_race' in ('oly', 'spr', 'oly_team', 'spr_team', 'champs', 'visitor') then it->>'tri_race' end
    )$b$);
  execute v;
end $do$;

-- ── 2. the guard ───────────────────────────────────────────────────────────────
create or replace function public._ktri_entry_guard()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  s record;
  _live int;
begin
  if new.customer_id is null or (select is_staff()) then return new; end if;
  select x.ride_kind, x.event_kind into s from sessions x where x.id = new.session_id;
  if not found or coalesce(s.ride_kind, '') <> 'ktri' or coalesce(s.event_kind, '') <> 'community' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- a team is set by customer_tri_team or by staff, never with the booking (20261201170000)
    new.tri_team := null;
    new.tri_legs := null;
    -- a visitor is a community member coming to watch, with no bike, so the place counts against no racer's (20261201170000)
    if new.tri_race = 'visitor' then
      if not exists (select 1 from customer_tags ct join tags tg on tg.id = ct.tag_id
                      where ct.customer_id = new.customer_id and lower(tg.slug) = 'saturday'
                        and _ctag_active(ct.starts_at, ct.expires_at)) then
        raise exception 'Visitor places are for community members.' using detail = 'NOT_MEMBER';
      end if;
      if coalesce(new.type_preference, '') <> 'Own' then
        raise exception 'A visitor books no bike.' using detail = 'VISITOR_NO_BIKE';
      end if;
    end if;
  end if;
  if coalesce(new.status, '') in ('cancelled', 'removed', 'noshow', 'done') then return new; end if;
  if tg_op = 'UPDATE' and old.session_id is not distinct from new.session_id
     and coalesce(old.status, '') not in ('cancelled', 'removed', 'noshow') then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('ridecap:' || coalesce(new.session_id, '') || ':' || new.customer_id));
  select count(*) into _live
    from queue_entries q
   where q.session_id = new.session_id
     and q.customer_id = new.customer_id
     and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow')
     and q.id <> new.id;
  if _live >= 1 then
    raise exception 'One place per person on this session.' using detail = 'ONE_PER_SESSION';
  end if;
  return new;
end $function$;
revoke execute on function public._ktri_entry_guard() from public, anon, authenticated;

-- ── 3. the rider's race: never to or from visitor; a new race leaves the team ──
create or replace function public.customer_set_tri_race(p_id text, p_token text, p_entry_id text, p_race text)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  v_r text := lower(btrim(coalesce(p_race, '')));
begin
  if not _cust_token_ok(p_id, p_token) then return false; end if;
  if v_r not in ('oly', 'spr', 'oly_team', 'spr_team', 'champs') then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'tri_race';
  end if;
  update queue_entries x
     set tri_race = v_r,
         tri_team = case when x.tri_race is not distinct from v_r then x.tri_team end,   -- 20261201170000
         tri_legs = case when x.tri_race is not distinct from v_r then x.tri_legs end
    from sessions s
   where s.id = x.session_id
     and coalesce(s.ride_kind, '') = 'ktri'
     and x.id = p_entry_id
     and x.customer_id = p_id
     and coalesce(x.tri_race, '') <> 'visitor'
     and coalesce(x.status, '') not in ('cancelled', 'removed', 'noshow', 'done');
  return found;
end $function$;
revoke execute on function public.customer_set_tri_race(text, text, text, text) from public;
grant execute on function public.customer_set_tri_race(text, text, text, text) to anon, authenticated;

-- ── 5. relay teams ─────────────────────────────────────────────────────────────
create or replace function public.customer_tri_team(p_id text, p_token text, p_entry_id text, p_op text,
                                                    p_code text default null, p_legs text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  q queue_entries%rowtype;
  v_op text := lower(btrim(coalesce(p_op, '')));
  v_legs text; v_code text; v_n int; v_race text; v_taken text[]; v_try int := 0;
begin
  if p_id is null or not _cust_token_ok(p_id, p_token) then
    raise exception 'STALE_SESSION' using errcode = 'P0001';
  end if;
  if v_op not in ('new', 'join', 'legs', 'leave') then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'op';
  end if;
  select x.* into q
    from queue_entries x join sessions s on s.id = x.session_id
   where x.id = p_entry_id and x.customer_id = p_id and coalesce(s.ride_kind, '') = 'ktri'
     and coalesce(x.status, '') not in ('cancelled', 'removed', 'noshow', 'done')
     for update of x;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('ktteam:' || q.session_id));
  if v_op = 'leave' then
    update queue_entries set tri_team = null, tri_legs = null where id = q.id;
    return jsonb_build_object('team', null, 'legs', null, 'race', q.tri_race);
  end if;
  v_legs := _kt_legs_norm(p_legs);
  if v_legs is null then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'legs'; end if;

  if v_op = 'new' then
    if coalesce(q.tri_race, '') not in ('oly_team', 'spr_team') then
      raise exception 'NOT_RELAY' using errcode = 'P0001';
    end if;
    loop
      v_try := v_try + 1;
      v_code := 'KT-' || (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
                            from generate_series(1, 4));
      exit when not exists (select 1 from queue_entries o where o.session_id = q.session_id and o.tri_team = v_code);
      if v_try > 20 then raise exception 'TRY_AGAIN' using errcode = 'P0001'; end if;
    end loop;
    update queue_entries set tri_team = v_code, tri_legs = v_legs where id = q.id;
    return jsonb_build_object('team', v_code, 'legs', v_legs, 'race', q.tri_race);
  end if;

  if v_op = 'join' then
    if not _ip_gate('ktteam', 30, interval '10 minutes') then
      raise exception 'THROTTLED' using errcode = 'P0001';
    end if;
    if coalesce(q.tri_race, '') = 'visitor' then raise exception 'NOT_RELAY' using errcode = 'P0001'; end if;
    v_code := _race_code_norm(p_code, 'KT');
  else
    v_code := q.tri_team;
  end if;
  if v_code is null then raise exception 'NO_TEAM' using errcode = 'P0001'; end if;
  select count(*), min(o.tri_race),
         coalesce(array_agg(l.leg) filter (where l.leg is not null), '{}')
    into v_n, v_race, v_taken
    from queue_entries o
    left join lateral unnest(string_to_array(coalesce(o.tri_legs, ''), ',')) l(leg) on true
   where o.session_id = q.session_id and o.tri_team = v_code and o.id <> q.id
     and coalesce(o.status, '') not in ('cancelled', 'removed', 'noshow');
  select count(distinct o.id) into v_n
    from queue_entries o
   where o.session_id = q.session_id and o.tri_team = v_code and o.id <> q.id
     and coalesce(o.status, '') not in ('cancelled', 'removed', 'noshow');
  if v_op = 'join' then
    if v_n = 0 then raise exception 'NO_TEAM' using errcode = 'P0001'; end if;
    if q.tri_team is distinct from v_code and v_n >= 3 then raise exception 'TEAM_FULL' using errcode = 'P0001'; end if;
    if coalesce(v_race, '') not in ('oly_team', 'spr_team') then v_race := q.tri_race; end if;
  else
    v_race := q.tri_race;
  end if;
  if v_taken && string_to_array(v_legs, ',') then
    raise exception 'LEG_TAKEN' using errcode = 'P0001';
  end if;
  update queue_entries set tri_team = v_code, tri_legs = v_legs, tri_race = v_race where id = q.id;
  return jsonb_build_object('team', v_code, 'legs', v_legs, 'race', v_race);
end $function$;
revoke execute on function public.customer_tri_team(text, text, text, text, text, text) from public;
grant execute on function public.customer_tri_team(text, text, text, text, text, text) to anon, authenticated;

-- A code read before joining: its race, the legs taken, how many are in it. No names.
create or replace function public.tri_team_peek(p_id text, p_token text, p_session_id text, p_code text)
 returns table(team text, race text, taken text, n integer, is_full boolean)
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare _code text; m record;
begin
  if p_id is null or not _cust_token_ok(p_id, p_token) then return; end if;
  _code := _race_code_norm(p_code, 'KT');
  if _code is null then return; end if;
  if not _ip_gate('ktpeek', 30, interval '10 minutes') then
    raise exception 'THROTTLED' using errcode = 'P0001';
  end if;
  select count(distinct q.id) as n, min(q.tri_race) as race,
         string_agg(distinct l.leg, ',') as taken
    into m
    from queue_entries q join sessions s on s.id = q.session_id
    left join lateral unnest(string_to_array(coalesce(q.tri_legs, ''), ',')) l(leg) on l.leg <> ''
   where q.session_id = p_session_id and coalesce(s.ride_kind, '') = 'ktri'
     and q.tri_team = _code and coalesce(q.customer_id, '') <> p_id
     and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow');
  if coalesce(m.n, 0) = 0 then return; end if;
  team := _code; race := m.race; taken := coalesce(m.taken, ''); n := m.n;
  is_full := m.n >= 3 or (select count(*) from unnest(string_to_array(coalesce(m.taken, ''), ',')) x where x <> '') >= 3;
  return next;
end $function$;
revoke execute on function public.tri_team_peek(text, text, text, text) from public;
grant execute on function public.tri_team_peek(text, text, text, text) to anon, authenticated;

-- The rider's teams: each teammate's first name and legs.
create or replace function public.customer_tri_teams(p_id text, p_token text)
 returns table(entry_id text, team text, legs text, mates jsonb)
 language plpgsql
 stable security definer
 set search_path to 'public', 'extensions'
as $function$
begin
  if p_id is null or not _cust_token_ok(p_id, p_token) then return; end if;
  return query
    select q.id, q.tri_team, q.tri_legs,
           coalesce((select jsonb_agg(jsonb_build_object('first', nullif(split_part(btrim(coalesce(cx.name, o.name, '')), ' ', 1), ''),
                                                         'legs', o.tri_legs) order by o.registered_at)
                       from queue_entries o left join customers cx on cx.id = o.customer_id
                      where o.session_id = q.session_id and o.tri_team = q.tri_team and o.id <> q.id
                        and coalesce(o.status, '') not in ('cancelled', 'removed', 'noshow')), '[]'::jsonb)
      from queue_entries q join sessions s on s.id = q.session_id
     where q.customer_id = p_id and coalesce(s.ride_kind, '') = 'ktri' and q.tri_team is not null
       and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow');
end $function$;
revoke execute on function public.customer_tri_teams(text, text) from public;
grant execute on function public.customer_tri_teams(text, text) to anon, authenticated;

-- ── 7. the visitor badge's words ───────────────────────────────────────────────
update public.badges
   set description = 'Came to cheer at the KAUST Triathlon with the MicroMobility community.',
       description_ar = 'حضر لتشجيع المتسابقين في ترايثلون كاوست مع مجتمع مايكروموبيليتي.'
 where slug = 'kaust_triathlon_visitor';

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['_ktri_entry_guard', 'customer_set_tri_race', 'customer_tri_team', 'tri_team_peek',
                           'customer_tri_teams', 'customer_create_booking'] loop
    if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  if position('tri_race' in pg_get_functiondef('public.customer_create_booking'::regproc)) = 0 then
    raise exception 'customer_create_booking does not store tri_race';
  end if;
  if public._kt_legs_norm('Run, swim') is distinct from 'swim,run' or public._kt_legs_norm('swim,bike,run') is not null
     or public._kt_legs_norm('swim,swim') is not null or public._kt_legs_norm('') is not null then
    raise exception '_kt_legs_norm is wrong';
  end if;
  if has_function_privilege('anon', 'public._kt_legs_norm(text)', 'execute') then
    raise exception '_kt_legs_norm is executable by a client';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201170000', 'ktri_visitors_relay')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- check (read-only):
-- select pg_get_constraintdef(oid) from pg_constraint where conname in ('queue_entries_tri_race_chk','queue_entries_tri_team_chk','queue_entries_tri_legs_chk');
-- select proname, prosecdef from pg_proc where proname in ('customer_tri_team','tri_team_peek','customer_tri_teams','_kt_legs_norm');

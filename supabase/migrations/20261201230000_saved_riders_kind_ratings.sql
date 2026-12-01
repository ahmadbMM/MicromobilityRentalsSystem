-- ============================================================================
-- Saved riders, and an anonymous rating average per kind of session (the Experiences rebuild; the user's picks of
-- 2026-12-01 on the page "Experiences: look and function": XK03 "the account keeps riders (name, height, usual bike);
-- booking = ticking who is coming" and XF10 "anonymous average rating per kind, shown from 20 ratings").
-- For PROD and STAGING.
--
--  1. customer_riders: the people an account books for. One row each: the name, the height in centimetres (empty for
--     somebody who only joins sessions with no bike), the bike they usually take (empty until one is picked). Never a
--     frame size, an ID number, a birth date, a phone or anything else. Row level security on, with no policy and no
--     grant: nobody reads or writes the table but the three functions below (staff included).
--  2. customer_riders_list(p_id, p_token) -> a JSON array of {id, name, height_cm, bike_type}, oldest first, at most 12.
--     customer_rider_save(p_id, p_token, p_rider) -> the saved rider as one JSON object of the same four fields.
--       p_rider = {"id": "<uuid>"?, "name": "...", "height_cm": 172?, "bike_type": "Road"?}. With an id the account
--       holds, that rider is changed; with none, a rider is added, or, when the account already holds a rider of that
--       name (letter case aside), that one is changed, so ticking "Add rider" twice never leaves two of the same person.
--       The name: 2 to 60 characters after trimming, the account name's own characters (_name_chars_ok: letters,
--       spaces, a period after a letter; a dash becomes a space, as on every form). The height: empty, or a whole number
--       100 to 250, the booking steps' own range. The bike: empty, or one a rider may pick (Road, Hybrid, Mountain,
--       Kids, Road Carbon, Own; never Any, which is staff's). 12 riders an account at most.
--     customer_rider_remove(p_id, p_token, p_rider_id) -> true when a rider of the account was removed, false when the
--       account holds no such rider. A removed rider is only marked (removed_at) and is deleted for good 30 days later:
--       by the daily job mm-riders-purge (pg_cron, 00:45 UTC, a plain delete as mm-safety-feedback-purge is), and at
--       once the next time that account saves or removes a rider.
--     A wrong or ended sign-in gets NOT_AUTHORIZED (42501), as customer_lockers and the other customer functions that
--     answer with rows do. Bad input gets BAD_INPUT (22023) with the field in the detail (name, name_chars, height,
--     bike_type, id), a rider that is not the account's NOT_FOUND (P0002), a thirteenth rider RIDERS_FULL (P0001),
--     a name another of the account's riders holds BAD_INPUT with the detail duplicate.
--     The riders of an account merged into another are its keeper's (the keeper signs in; a merged-away account's own
--     sign-in opens nothing, _cust_token_ok). An account that is deleted for good takes its riders with it (the foreign
--     key); an account the retention job anonymises (_purge_old: the name becomes 'Former Rider') loses them at once
--     (trigger customer_riders_anon), since they name other people.
--  3. xp_kind_ratings() -> a JSON array, one {kind, avg, enough} for every kind of session the app knows. Anyone may
--     read it. What is averaged: queue_entries.rating_exp, the headline score a rider gives after a ride (1 to 10: the
--     overall score on a Saturday ride, the service score on every other kind), of finished bookings (status 'done')
--     whose session was in the last two years, halved to a score out of 5 and rounded to one decimal (numeric(2,1):
--     0.5 to 5.0). "enough" is true, and "avg" a number, only when that kind has 20 such ratings or more; otherwise avg
--     is null and enough false. Never a count, a name, a booking, a comment, a date or one session's own figure. The
--     kind is the app's (_rideKind): snd96 first, anything not event_kind 'community' a circuit night (jcc), a known
--     ride_kind as itself, every other community row the Saturday ride.
--     Staging holds an older xp_kind_ratings() (20261119300000: {kind, avg, n}, kinds under the minimum left out, staff
--     testimonials counted beside the ratings they were written from). This replaces it there: same name, same
--     arguments, same jsonb answer, so no drop is needed; the count is gone and every kind has a row.
--
-- Rollback:
--   select cron.unschedule('mm-riders-purge');
--   drop trigger if exists customer_riders_anon on public.customers;
--   drop function if exists public.customer_riders_list(text, text), public.customer_rider_save(text, text, jsonb),
--     public.customer_rider_remove(text, text, uuid), public._customer_riders_anon();
--   drop table if exists public.customer_riders;
--   drop function if exists public.xp_kind_ratings();   -- on staging, re-run section 9 of 20261119300000 instead
--   delete from supabase_migrations.schema_migrations where version = '20261201230000';
-- Idempotent (a second run changes nothing). Pure ASCII. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
begin
  if to_regclass('public.customers') is null or to_regclass('public.queue_entries') is null or to_regclass('public.sessions') is null
     or to_regprocedure('public._cust_token_ok(text, text)') is null or to_regprocedure('public._name_chars_ok(text)') is null
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'queue_entries' and column_name = 'rating_exp')
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'customers' and column_name = 'merged_into') then
    raise exception 'saved riders: this needs customers.merged_into, queue_entries.rating_exp, sessions, _cust_token_ok and _name_chars_ok';
  end if;
end $pre$;


/* -- 1. the riders an account books for ------------------------------------------------------------------- */
create table if not exists public.customer_riders (
  id          uuid primary key default gen_random_uuid(),
  customer_id text not null references public.customers (id) on delete cascade,
  name        text not null,
  height_cm   integer,
  bike_type   text,
  created_at  timestamptz not null default clock_timestamp(),  -- the clock, not the transaction's start: the list's order is the order of saving
  updated_at  timestamptz not null default clock_timestamp(),
  removed_at  timestamptz,
  constraint customer_riders_name_chk check (char_length(name) between 2 and 60 and name = btrim(name)),
  constraint customer_riders_height_chk check (height_cm is null or height_cm between 100 and 250),
  constraint customer_riders_type_chk check (bike_type is null or bike_type in ('Road', 'Hybrid', 'Mountain', 'Kids', 'Road Carbon', 'Own'))
);
comment on table public.customer_riders is
  'The people an account books for: name, height in cm, usual bike. Read and written only through customer_riders_list, customer_rider_save and customer_rider_remove (20261201230000). Never a frame size or an ID number.';
create index if not exists customer_riders_cust_idx on public.customer_riders (customer_id) where removed_at is null;

alter table public.customer_riders enable row level security;
revoke all on public.customer_riders from public, anon, authenticated;


/* -- 2. the three functions --------------------------------------------------------------------------------- */
create or replace function public.customer_riders_list(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'height_cm', r.height_cm, 'bike_type', r.bike_type)
                     order by r.created_at, r.id)
      from (select x.id, x.name, x.height_cm, x.bike_type, x.created_at
              from customer_riders x join customers c on c.id = x.customer_id
             where (c.id = p_id or c.merged_into = p_id) and x.removed_at is null
             order by x.created_at, x.id limit 12) r
  ), '[]'::jsonb);
end $function$;
revoke all on function public.customer_riders_list(text, text) from public;
grant execute on function public.customer_riders_list(text, text) to anon, authenticated;

create or replace function public.customer_rider_save(p_id text, p_token text, p_rider jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_p jsonb := case when jsonb_typeof(p_rider) = 'object' then p_rider else '{}'::jsonb end;
  -- a dash of any kind becomes a space and runs of spaces one, as rider_register and the forms do
  v_name text := regexp_replace(btrim(regexp_replace(coalesce(v_p ->> 'name', ''),
    '[-֊־᐀᠆‐-―−⸗⸚⸺⸻⹀〜〰゠︱︲﹘﹣－]', ' ', 'g')), '\s+', ' ', 'g');
  v_h_raw text := nullif(btrim(coalesce(v_p ->> 'height_cm', '')), '');
  v_type text := nullif(btrim(coalesce(v_p ->> 'bike_type', '')), '');
  v_rid_raw text := nullif(btrim(coalesce(v_p ->> 'id', '')), '');
  v_h int; v_rid uuid; v_row customer_riders;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 60 then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'name'; end if;
  if not _name_chars_ok(v_name) then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'name_chars'; end if;
  if v_h_raw is not null then
    if v_h_raw !~ '^[0-9]{3}$' or v_h_raw::int < 100 or v_h_raw::int > 250 then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'height'; end if;
    v_h := v_h_raw::int;
  end if;
  if v_type is not null and v_type not in ('Road', 'Hybrid', 'Mountain', 'Kids', 'Road Carbon', 'Own') then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'bike_type';
  end if;
  if v_rid_raw is not null then
    if v_rid_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'id'; end if;
    v_rid := v_rid_raw::uuid;
  end if;

  -- one save at a time for an account: the count and the name are judged on what is there
  perform pg_advisory_xact_lock(hashtextextended('customer_riders:' || p_id, 0));
  -- a rider removed more than 30 days ago is gone for good
  delete from customer_riders x using customers c
   where c.id = x.customer_id and (c.id = p_id or c.merged_into = p_id) and x.removed_at < now() - interval '30 days';

  if v_rid is null then
    -- the same person added again is that person changed
    select x.id into v_rid from customer_riders x join customers c on c.id = x.customer_id
     where (c.id = p_id or c.merged_into = p_id) and x.removed_at is null and lower(x.name) = lower(v_name)
     order by x.created_at, x.id limit 1;
  elsif not exists (select 1 from customer_riders x join customers c on c.id = x.customer_id
                     where x.id = v_rid and (c.id = p_id or c.merged_into = p_id) and x.removed_at is null) then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  elsif exists (select 1 from customer_riders x join customers c on c.id = x.customer_id
                 where x.id <> v_rid and (c.id = p_id or c.merged_into = p_id) and x.removed_at is null and lower(x.name) = lower(v_name)) then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'duplicate';
  end if;

  if v_rid is not null then
    update customer_riders x set name = v_name, height_cm = v_h, bike_type = v_type, updated_at = clock_timestamp()
     where x.id = v_rid returning x.* into v_row;
  else
    if (select count(*) from customer_riders x join customers c on c.id = x.customer_id
         where (c.id = p_id or c.merged_into = p_id) and x.removed_at is null) >= 12 then
      raise exception 'RIDERS_FULL' using errcode = 'P0001';
    end if;
    insert into customer_riders (customer_id, name, height_cm, bike_type) values (p_id, v_name, v_h, v_type)
    returning * into v_row;
  end if;
  return jsonb_build_object('id', v_row.id, 'name', v_row.name, 'height_cm', v_row.height_cm, 'bike_type', v_row.bike_type);
end $function$;
revoke all on function public.customer_rider_save(text, text, jsonb) from public;
grant execute on function public.customer_rider_save(text, text, jsonb) to anon, authenticated;

create or replace function public.customer_rider_remove(p_id text, p_token text, p_rider_id uuid)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('customer_riders:' || p_id, 0));
  delete from customer_riders x using customers c
   where c.id = x.customer_id and (c.id = p_id or c.merged_into = p_id) and x.removed_at < now() - interval '30 days';
  update customer_riders x set removed_at = now(), updated_at = clock_timestamp()
    from customers c
   where x.id = p_rider_id and c.id = x.customer_id and (c.id = p_id or c.merged_into = p_id) and x.removed_at is null;
  return found;
end $function$;
revoke all on function public.customer_rider_remove(text, text, uuid) from public;
grant execute on function public.customer_rider_remove(text, text, uuid) to anon, authenticated;

-- An account the retention job anonymises (_purge_old: name 'Former Rider', no email, no phone) names nobody any more,
-- and neither may its riders. A trigger rather than a line in _purge_old, so that function's live text is not rebuilt.
create or replace function public._customer_riders_anon()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  delete from customer_riders where customer_id = new.id;
  return null;
end $function$;
revoke all on function public._customer_riders_anon() from public, anon, authenticated;
drop trigger if exists customer_riders_anon on public.customers;
create trigger customer_riders_anon after update of name on public.customers
  for each row when (new.name = 'Former Rider' and new.email is null and new.phone is null and old.name is distinct from new.name)
  execute function public._customer_riders_anon();

-- A rider removed 30 days ago goes for good, whether or not the account ever comes back (the job's shape is
-- 20261127180000's and 20261121400000's; skipped where pg_cron is not installed).
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mm-riders-purge';
    perform cron.schedule('mm-riders-purge', '45 0 * * *', $j$delete from public.customer_riders where removed_at < now() - interval '30 days'$j$);
  end if;
end $cron$;


/* -- 3. the rating average per kind -------------------------------------------------------------------------- */
create or replace function public.xp_kind_ratings()
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  with kinds(kind) as (
    select unnest(array['jcc', 'saturday', 'wed', 'petromin', 'swim', 'workshop', 'snd96', 'event', 'runher', 'vlap', 'arena',
                        'defe5k', 'blood', 'yoga', 'farm', 'ktri', 'paint', 'testride'])
  ), r as (
    select case when s.ride_kind = 'snd96' then 'snd96'
                when coalesce(s.event_kind, '') <> 'community' then 'jcc'
                when s.ride_kind in ('wed', 'petromin', 'swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'blood',
                                     'yoga', 'farm', 'ktri', 'paint', 'testride') then s.ride_kind
                else 'saturday' end as kind,
           e.rating_exp::numeric / 2 as stars
      from queue_entries e
      join sessions s on s.id = e.session_id
     where e.status = 'done'
       and e.rating_exp between 1 and 10
       and e.session_date >= to_char((now() at time zone 'Asia/Riyadh')::date - 730, 'YYYY-MM-DD')
  ), a as (
    select r.kind, count(*) as n, round(avg(r.stars), 1) as avg from r group by r.kind
  )
  select jsonb_agg(jsonb_build_object(
           'kind', k.kind,
           'avg', case when coalesce(a.n, 0) >= 20 then a.avg::numeric(2, 1) end,
           'enough', coalesce(a.n, 0) >= 20) order by k.kind)
    from kinds k left join a on a.kind = k.kind
$function$;
revoke all on function public.xp_kind_ratings() from public;
grant execute on function public.xp_kind_ratings() to anon, authenticated;


/* -- checks ------------------------------------------------------------------------------------------------- */
do $chk$
declare f text;
begin
  foreach f in array array['public.customer_riders_list(text,text)', 'public.customer_rider_save(text,text,jsonb)',
      'public.customer_rider_remove(text,text,uuid)', 'public._customer_riders_anon()', 'public.xp_kind_ratings()'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  foreach f in array array['public.customer_riders_list(text,text)', 'public.customer_rider_save(text,text,jsonb)',
      'public.customer_rider_remove(text,text,uuid)', 'public.xp_kind_ratings()'] loop
    if not has_function_privilege('anon', f, 'execute') or not has_function_privilege('authenticated', f, 'execute') then
      raise exception '% is not executable by the website', f;
    end if;
  end loop;
  if has_function_privilege('anon', 'public._customer_riders_anon()', 'execute')
     or has_function_privilege('authenticated', 'public._customer_riders_anon()', 'execute') then
    raise exception '_customer_riders_anon is executable by a client';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.customer_riders'::regclass) then
    raise exception 'customer_riders has no row level security';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'customer_riders') then
    raise exception 'customer_riders has a policy: it is the functions'' alone';
  end if;
  if has_table_privilege('anon', 'public.customer_riders', 'select') or has_table_privilege('authenticated', 'public.customer_riders', 'select')
     or has_table_privilege('anon', 'public.customer_riders', 'insert') or has_table_privilege('authenticated', 'public.customer_riders', 'insert')
     or has_table_privilege('anon', 'public.customer_riders', 'update') or has_table_privilege('authenticated', 'public.customer_riders', 'update')
     or has_table_privilege('anon', 'public.customer_riders', 'delete') or has_table_privilege('authenticated', 'public.customer_riders', 'delete') then
    raise exception 'customer_riders is readable or writable by a client';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'customer_riders'
              and column_name not in ('id', 'customer_id', 'name', 'height_cm', 'bike_type', 'created_at', 'updated_at', 'removed_at')) then
    raise exception 'customer_riders holds a column it should not';
  end if;
  if exists (select 1 from jsonb_array_elements(public.xp_kind_ratings()) x
              where (select array_agg(k order by k) from jsonb_object_keys(x) k) <> array['avg', 'enough', 'kind']) then
    raise exception 'xp_kind_ratings says more than kind, avg and enough';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201230000', 'saved_riders_kind_ratings')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

-- Check (read only): supabase/checks/saved-riders-kind-ratings.sql

-- ============================================================================
-- Care: what riders tell us, and what we do about it (the user, 2026-12-03; the customer experience study's picks,
-- S01-S12, A01-A07, W01, W03, W04, and the owner's answers Q01-Q14).
--
-- A low rating (any ride's lowest score at or under Settings' care_low, 6 by default) becomes a CASE that one named
-- care person owns and contacts within 24 hours (a call for 1 to 4, WhatsApp for 5 and 6, a manager's call when the
-- rider's previous rated ride was low too). Staff record the cause, a note, what was promised and a reply the rider
-- sees in Updates, and may make it right: hold a bike next ride, half price or a free ride (free: a manager).
--
--  1. Settings (staff_options 'biz', admins through staff_set_biz): care_low (6), care_owner (staff user id) and
--     care_owner_name, google_review_url (seeded with the Jeddah Corniche Circuit pin (DIRECTIONS_URL), https://maps.app.goo.gl/zJLjmiaJgfJDKQwY7), score_public (true). care_low,
--     google_review_url and score_public are copied to site_content 'biz.public' (staff_set_biz learns them) for the rider pages.
--  2. Tables: care_cases (one per rated booking; also website feedback, first-timer answers, by hand) and
--     care_changes (the weekly review's "what we changed"). RLS on, no grants: the functions below only.
--     queue_entries.care_hold_case (the case whose hold this booking carries), queue_entries.xp_second_hold (a
--     first-timer's second ride held, A05). bikes.check_due_at / check_due_why / check_due_case ("check before next
--     ride") and bikes.off_floor_at / off_floor_why (taken off the floor by two low bike scores in a row): read by staff
--     (column grants, as every bikes column), cleared by staff_bike_check_clear.
--  3. customer_booking_update keeps three more rating answers in rating_detail: causes (bike_fault, size, not_booked,
--     seat, waiting, staff, other), got_booked (true/false), secs (seconds the form was open), and lang (the page's
--     language, used to say the recovery message in it).
--  4. Triggers on queue_entries:
--       _care_on_rating  (after a rating changes): opens or updates the booking's case when its lowest score is at or
--                        under care_low; escalated when the customer's previous rated ride was low too; unclear when
--                        every reason is under 3 letters or only digits, or the form was sent in under 8 seconds (a
--                        tag only: nothing is left out of any average). S08: a low bike score with the cause
--                        bike_fault files a bike report and marks the bike "check before next ride"; the bike's last
--                        two rated rides both low on the bike take it off the floor (status maintenance when it is
--                        available or on check).
--       _care_on_done    (a booking turns done with no rating): one Updates row "Rate your ride" (A01), once.
--       _care_on_insert  (before a new booking): S12, the customer's case with an armed hold (cause not_booked or
--                        size, or the remedy 'hold') from the last 60 days holds a bike on their next booking
--                        (to_reserve, care_hold_case, the case's promise "Hold a <type> <size>"); A05, a rider whose
--                        only done ride was in the last 120 days gets the bike held on their second booking
--                        (to_reserve, xp_second_hold). The booking's own type is held; it is never changed.
--  5. Staff (section 'care', _staff_mod('care')): staff_care_cases, staff_care_set, staff_care_remedy, staff_care_open,
--     staff_care_changes, staff_care_change_add, staff_cx_numbers; staff_care_marks (Bookings: the roster's marks);
--     staff_bike_check_clear (Workshop change).
--  6. Riders: customer_care_mine (their token). Anon (the website): public_feedback_send, public_rider_score.
--  7. push_words carerate / carerate_s / carereply in 11 languages.
--  8. staff_set_access learns the section 'care'; _staff_role_mods gives it to admin, manager and owner.
--  9. Kept 3 years (pg_cron 'mm-care-purge').
--
-- Rollback:
--   select cron.unschedule(jobid) from cron.job where jobname = 'mm-care-purge';
--   drop trigger if exists queue_entries_care_rating on public.queue_entries;
--   drop trigger if exists queue_entries_care_done on public.queue_entries;
--   drop trigger if exists queue_entries_care_insert on public.queue_entries;
--   drop function if exists public.staff_care_cases(text, date), public.staff_care_set(bigint, jsonb),
--     public.staff_care_remedy(bigint, text), public.staff_care_open(text, text, text, text),
--     public.staff_care_changes(date), public.staff_care_change_add(date, text), public.staff_cx_numbers(date, date),
--     public.staff_care_marks(), public.staff_bike_check_clear(text), public.customer_care_mine(text, text),
--     public.public_feedback_send(jsonb), public.public_rider_score(), public._care_on_rating(), public._care_on_done(),
--     public._care_on_insert(), public._care_lowest(public.queue_entries), public._care_bike_score(public.queue_entries),
--     public._care_bike_of(text), public._care_causes(jsonb), public._care_low(), public._care_set(text),
--     public._care_code(), public._care_stamp(), public._care_row(bigint), public._care_reply_note(bigint);
--   drop table if exists public.care_changes, public.care_cases;
--   alter table public.queue_entries drop column if exists care_hold_case, drop column if exists xp_second_hold;
--   alter table public.bikes drop column if exists check_due_at, drop column if exists check_due_why,
--     drop column if exists check_due_case, drop column if exists off_floor_at, drop column if exists off_floor_why;
--   delete from public.push_words where key in ('carerate', 'carerate_s', 'carereply');
--   customer_booking_update: re-run its definition from before (its changed line carries "(20261203160000)");
--   staff_set_biz, staff_set_access, _staff_role_mods: remove 'care_low', 'google_review_url', 'score_public', 'care' by hand (harmless).
--   delete from supabase_migrations.schema_migrations where version = '20261203160000';
-- Idempotent. Needs _staff_mod, _staff_role_mods, staff_set_access, staff_set_biz, _biz_int, _cust_token_ok, _accts_of,
-- _push_text, push_words / push_outbox.key, _session_kind, _ask_text, _ask_who, _cact_add, bike_reports.
-- Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $need$
begin
  if to_regclass('public.push_words') is null or to_regclass('public.bike_reports') is null
     or to_regprocedure('public._staff_mod(text, boolean)') is null or to_regprocedure('public._cust_token_ok(text, text)') is null
     or to_regprocedure('public._push_text(text, text, text[])') is null or to_regprocedure('public._session_kind(text)') is null
     or to_regprocedure('public._ask_text(text)') is null or to_regprocedure('public._ask_who()') is null
     or to_regprocedure('public._cact_add(text, text, text, jsonb, text)') is null or to_regprocedure('public._accts_of(text)') is null
     or to_regprocedure('public.staff_set_biz(jsonb)') is null or to_regprocedure('public._biz_int(text, integer)') is null then
    raise exception 'care: a function or table it builds on is missing on this database';
  end if;
end $need$;

create or replace function pg_temp._swap(def text, a text, b text) returns text language plpgsql as $f$
begin
  if b <> '' and position(b in def) > 0 then return def; end if;
  if position(a in def) = 0 then return def; end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor found more than once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;


/* -- 1. settings ----------------------------------------------------------------------------------------------------- */
-- the defaults under what admins already saved (their values win)
insert into public.staff_options (key, items, updated_at)
values ('biz', '{"care_low": 6, "score_public": true, "google_review_url": "https://maps.app.goo.gl/zJLjmiaJgfJDKQwY7"}'::jsonb, now())
on conflict (key) do update
  set items = '{"care_low": 6, "score_public": true, "google_review_url": "https://maps.app.goo.gl/zJLjmiaJgfJDKQwY7"}'::jsonb
              || case when jsonb_typeof(public.staff_options.items) = 'object' then public.staff_options.items else '{}'::jsonb end
  where jsonb_typeof(coalesce(public.staff_options.items, '{}'::jsonb)) = 'object'
    and not (coalesce(public.staff_options.items, '{}'::jsonb) ? 'care_low' and coalesce(public.staff_options.items, '{}'::jsonb) ? 'score_public'
             and coalesce(public.staff_options.items, '{}'::jsonb) ? 'google_review_url');
-- the rider pages' copy
insert into public.site_content (key, value, updated_by)
select 'biz.public', jsonb_build_object('care_low', coalesce(o.items -> 'care_low', '6'::jsonb), 'google_review_url', coalesce(o.items -> 'google_review_url', '"https://maps.app.goo.gl/zJLjmiaJgfJDKQwY7"'::jsonb),
                                        'score_public', coalesce(o.items -> 'score_public', 'true'::jsonb)), 'care migration'
  from public.staff_options o where o.key = 'biz'
on conflict (key) do update
  set value = (case when jsonb_typeof(public.site_content.value) = 'object' then public.site_content.value else '{}'::jsonb end) || excluded.value;

do $biz$
declare v text;
begin
  v := pg_get_functiondef('public.staff_set_biz(jsonb)'::regprocedure);
  if position('''care_low''' in v) = 0 then
    v := pg_temp._swap(v, 'pub_keys text[] := array[', 'pub_keys text[] := array[''care_low'',''google_review_url'',''score_public'',');
    if position('''care_low''' in v) = 0 then raise exception 'staff_set_biz: pub_keys not found'; end if;
    execute v;
  end if;
end $biz$;

create or replace function public._care_low()
 returns integer
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select least(greatest(_biz_int('care_low', 6), 1), 9)
$function$;

-- One setting as text ('' when absent).
create or replace function public._care_set(p_key text)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce((select case when jsonb_typeof(o.items) = 'object' then o.items ->> p_key end
                     from staff_options o where o.key = 'biz'), '')
$function$;


/* -- 2. tables ------------------------------------------------------------------------------------------------------- */
create table if not exists public.care_cases (
  id               bigint generated always as identity primary key,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  entry_id         text unique,
  customer_id      text references public.customers (id) on update cascade on delete cascade,
  session_id       text,
  ride_kind        text check (ride_kind is null or char_length(ride_kind) <= 24),
  ride_date        date,
  bike_id          text,
  source           text not null default 'rating' check (source in ('rating', 'feedback', 'first_timer', 'manual')),
  score            smallint check (score is null or score between 1 and 10),
  causes           text[] not null default '{}'
                   check (causes <@ array['bike_fault', 'size', 'not_booked', 'seat', 'waiting', 'staff', 'other']::text[]),
  cause            text check (cause is null or cause in ('bike_fault', 'size', 'not_booked', 'seat', 'waiting', 'staff', 'other')),
  rider_text       text check (rider_text is null or char_length(rider_text) <= 2400),
  lang             text check (lang is null or lang ~ '^[a-z]{2}$'),
  status           text not null default 'new' check (status in ('new', 'contacted', 'resolved')),
  owner_id         uuid,
  owner_name       text check (owner_name is null or char_length(owner_name) <= 120),
  due_at           timestamptz not null default (now() + interval '24 hours'),
  contact_way      text not null default 'whatsapp' check (contact_way in ('call', 'whatsapp', 'manager_call')),
  contacted_at     timestamptz,
  contacted_by     uuid,
  contacted_by_name text,
  resolved_at      timestamptz,
  resolved_by      uuid,
  resolved_by_name text,
  note             text check (note is null or char_length(note) <= 2000),
  escalated        boolean not null default false,
  remedy           text check (remedy is null or remedy in ('hold', 'half', 'free')),
  remedy_code      text,
  remedy_at        timestamptz,
  remedy_by        uuid,
  remedy_by_name   text,
  remedy_used_at   timestamptz,
  promise          text check (promise is null or char_length(promise) <= 200),
  promise_kept_at  timestamptz,
  promise_kept_by  uuid,
  promise_kept_by_name text,
  looked_after_at  timestamptz,
  looked_after_by  uuid,
  looked_after_by_name text,
  reply            text check (reply is null or char_length(reply) <= 1000),
  replied_at       timestamptz,
  unclear          boolean not null default false,
  contact_name     text check (contact_name is null or char_length(contact_name) <= 80),
  contact_phone    text check (contact_phone is null or char_length(contact_phone) <= 20),
  hold_armed       boolean not null default false,  -- S12: the next booking within 60 days gets a bike held
  hold_entry       text                             -- the booking that got it
);
comment on table public.care_cases is
  'Care (20261203160000): a low rating, a website feedback, a first-timer''s answer or a case staff opened, with its owner, contact, cause, note, promise, reply, remedy and hold. Staff and riders reach it only through the care functions.';
create index if not exists care_cases_list on public.care_cases (status, created_at desc);
create index if not exists care_cases_customer on public.care_cases (customer_id, created_at desc);
create index if not exists care_cases_phone on public.care_cases (contact_phone, created_at desc) where source = 'feedback';
alter table public.care_cases enable row level security;
revoke all on public.care_cases from public, anon, authenticated;

create table if not exists public.care_changes (
  id         bigint generated always as identity primary key,
  week       date not null,
  text       text not null check (char_length(btrim(text)) between 2 and 500),
  by         uuid,
  by_name    text,
  created_at timestamptz not null default now()
);
comment on table public.care_changes is 'Care (20261203160000): the weekly review''s "what we changed", one line each.';
create index if not exists care_changes_week on public.care_changes (week desc, id desc);
alter table public.care_changes enable row level security;
revoke all on public.care_changes from public, anon, authenticated;

create or replace function public._care_stamp()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  new.updated_at := now();
  return new;
end $function$;
drop trigger if exists care_cases_stamp on public.care_cases;
create trigger care_cases_stamp before update on public.care_cases for each row execute function public._care_stamp();

alter table public.queue_entries add column if not exists care_hold_case bigint;
alter table public.queue_entries add column if not exists xp_second_hold boolean not null default false;
comment on column public.queue_entries.care_hold_case is 'Care (20261203160000): the care case whose promised bike hold this booking carries (to_reserve set on insert).';
comment on column public.queue_entries.xp_second_hold is 'Care (20261203160000): a first-timer''s second ride, booked within 120 days of the first: a bike held (A05).';

alter table public.bikes add column if not exists check_due_at timestamptz;
alter table public.bikes add column if not exists check_due_why text;
alter table public.bikes add column if not exists check_due_case bigint;
alter table public.bikes add column if not exists off_floor_at timestamptz;
alter table public.bikes add column if not exists off_floor_why text;
-- bikes is read through column grants (20260911120000): the new ones are granted like the rest
grant select (check_due_at, check_due_why, check_due_case, off_floor_at, off_floor_why) on public.bikes to anon, authenticated;


/* -- 3. helpers ------------------------------------------------------------------------------------------------------ */
-- The score a booking is judged by, as the app's _rgLowest: the lower of service and bike on a session's form, else the
-- headline score (overall on Saturday), else the bike score.
create or replace function public._care_lowest(q public.queue_entries)
 returns integer
 language sql
 stable
 set search_path to 'public'
as $function$
  select case when q.rating_bike is not null and q.rating_detail ->> 'form' = 'rental' and (q.rating_detail -> 's' -> 'experience') is null
              then least(coalesce(q.rating_exp, q.rating_bike), q.rating_bike)
              else coalesce(q.rating_exp, q.rating_bike) end::int
$function$;

-- The bike's own score: rating_bike, or the Saturday form's ride_bike.
create or replace function public._care_bike_score(q public.queue_entries)
 returns integer
 language sql
 stable
 set search_path to 'public'
as $function$
  select coalesce(q.rating_bike::int,
                  case when (q.rating_detail -> 's' ->> 'ride_bike') ~ '^[0-9]{1,2}$' then (q.rating_detail -> 's' ->> 'ride_bike')::int end)
$function$;

-- The fleet bike a booking rode: its latest assignment (not a swapped-out one), else assigned_bike_id (one id or the
-- first of a JSON list).
create or replace function public._care_bike_of(p_entry text)
 returns text
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v text; a text;
begin
  select ba.bike_id into v from bike_assignments ba
   where ba.booking_id = p_entry and coalesce(ba.return_condition, '') <> 'swapped'
   order by ba.assigned_at desc limit 1;
  if v is not null then return v; end if;
  select q.assigned_bike_id into a from queue_entries q where q.id = p_entry;
  begin
    if a like '[%' then v := a::jsonb ->> 0; else v := nullif(btrim(a), ''); end if;
  exception when others then v := null;
  end;
  if v is not null and not exists (select 1 from bikes b where b.id = v) then v := null; end if;
  return v;
end $function$;

-- A list of cause keys as kept: the seven words only, each once, in the order given; null when none.
create or replace function public._care_causes(p jsonb)
 returns text[]
 language sql
 immutable
 set search_path to 'public'
as $function$
  select case when p is null or jsonb_typeof(p) <> 'array' then null
              else nullif((select coalesce(array_agg(x order by o), '{}')
                             from (select distinct on (x) x, o
                                     from jsonb_array_elements_text(p) with ordinality e(x, o)
                                    where x in ('bike_fault', 'size', 'not_booked', 'seat', 'waiting', 'staff', 'other')
                                    order by x, o) d), '{}'::text[]) end
$function$;

-- A one-use code: CR and 6 of 2-9 A-H J-N P-Z, not taken.
create or replace function public._care_code()
 returns text
 language plpgsql
 volatile security definer
 set search_path to 'public'
as $function$
declare c text; i int; abc text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
begin
  loop
    c := 'CR';
    for i in 1 .. 6 loop c := c || substr(abc, 1 + floor(random() * length(abc))::int, 1); end loop;
    exit when not exists (select 1 from promo_codes p where lower(p.code) = lower(c));
  end loop;
  return c;
end $function$;

-- A case as staff read it: the row, the rider, the ride, its scores and what came of the hold and the code.
create or replace function public._care_row(p_id bigint)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select to_jsonb(c) || jsonb_build_object(
           'rider_name', coalesce(nullif(btrim(cu.name), ''), c.contact_name, q.name),
           'row_name', q.name,
           'phone', coalesce(cu.phone, c.contact_phone),
           'whatsapp', cu.whatsapp,
           'lang_pref', coalesce(c.lang, pp.lang),
           'bike_type', q.type_preference, 'bike_size', q.size,
           'session_date', coalesce(s.session_date, to_char(c.ride_date, 'YYYY-MM-DD')),
           'session_title', s.title, 'session_location', s.location,
           'rating_exp', q.rating_exp, 'rating_bike', q.rating_bike, 'rating_detail', q.rating_detail,
           'feedback', q.feedback, 'rated_at', q.rated_at,
           'remedy_used', coalesce(p.uses, 0) > 0,
           'remedy_active', coalesce(p.active, false),
           'hold_date', h.session_date, 'hold_status', h.status, 'hold_type', h.type_preference, 'hold_size', h.size)
    from care_cases c
    left join customers cu on cu.id = c.customer_id
    left join queue_entries q on q.id = c.entry_id
    left join sessions s on s.id = coalesce(c.session_id, q.session_id)
    left join push_prefs pp on pp.customer_id = c.customer_id
    left join lateral (select pc.uses, pc.active from promo_codes pc where c.remedy_code is not null and lower(pc.code) = lower(c.remedy_code) limit 1) p on true
    left join queue_entries h on h.id = c.hold_entry
   where c.id = p_id
$function$;


/* -- 4. rating_detail keeps the new answers ---------------------------------------------------------------------------- */
do $cbu$
declare d text; n text;
begin
  d := pg_get_functiondef('public.customer_booking_update(text,text,text,jsonb)'::regprocedure);
  if position('(20261203160000)' in d) > 0 then return; end if;
  n := pg_temp._swap(d, $a$'skip_bf', case when (_p->'rating_detail'->>'skip_bf') = 'true' then true end));$a$,
    $b$'skip_bf', case when (_p->'rating_detail'->>'skip_bf') = 'true' then true end,
      -- Care (20261203160000): what went wrong, the booked bike, seconds on the form, the page's language
      'causes', to_jsonb(_care_causes(_p->'rating_detail'->'causes')),
      'got_booked', case (_p->'rating_detail'->>'got_booked') when 'true' then true when 'false' then false end,
      'secs', case when (_p->'rating_detail'->>'secs') ~ '^[0-9]{1,6}$' then least((_p->'rating_detail'->>'secs')::int, 86400) end,
      'lang', case when (_p->'rating_detail'->>'lang') ~ '^[a-z]{2}$' then _p->'rating_detail'->>'lang' end));$b$);
  if n = d then raise exception 'customer_booking_update: the rating_detail line was not found'; end if;
  execute n;
end $cbu$;


/* -- 5. the words ---------------------------------------------------------------------------------------------------- */
insert into public.push_words (key, lang, title, body) values
  ('carerate', 'en', 'Rate your ride', 'Tell us how it went.'),
  ('carerate', 'ar', 'قيّم جولتك', 'أخبرنا كيف كانت.'),
  ('carerate', 'fr', 'Notez votre sortie', 'Dites-nous comment ça s''est passé.'),
  ('carerate', 'es', 'Valora tu salida', 'Cuéntanos qué tal fue.'),
  ('carerate', 'pt', 'Avalie o seu passeio', 'Conte-nos como foi.'),
  ('carerate', 'ur', 'اپنی سواری کو ریٹ کریں', 'ہمیں بتائیں کہ کیسی رہی۔'),
  ('carerate', 'hi', 'अपनी राइड को रेट करें', 'हमें बताएं कि कैसी रही।'),
  ('carerate', 'tl', 'I-rate ang iyong ride', 'Sabihin sa amin kung kumusta ito.'),
  ('carerate', 'ne', 'आफ्नो राइडको मूल्याङ्कन गर्नुहोस्', 'कस्तो रह्यो, हामीलाई भन्नुहोस्।'),
  ('carerate', 'bn', 'আপনার রাইড রেট করুন', 'কেমন ছিল আমাদের জানান।'),
  ('carerate', 'ms', 'Nilai tunggangan anda', 'Beritahu kami bagaimana ia berjalan.'),
  ('carerate_s', 'en', 'Rate your session', 'Tell us how it went.'),
  ('carerate_s', 'ar', 'قيّم الفعالية', 'أخبرنا كيف كانت.'),
  ('carerate_s', 'fr', 'Notez votre séance', 'Dites-nous comment ça s''est passé.'),
  ('carerate_s', 'es', 'Valora tu sesión', 'Cuéntanos qué tal fue.'),
  ('carerate_s', 'pt', 'Avalie a sua sessão', 'Conte-nos como foi.'),
  ('carerate_s', 'ur', 'اپنے سیشن کو ریٹ کریں', 'ہمیں بتائیں کہ کیسا رہا۔'),
  ('carerate_s', 'hi', 'अपने सेशन को रेट करें', 'हमें बताएं कि कैसा रहा।'),
  ('carerate_s', 'tl', 'I-rate ang iyong session', 'Sabihin sa amin kung kumusta ito.'),
  ('carerate_s', 'ne', 'आफ्नो सत्रको मूल्याङ्कन गर्नुहोस्', 'कस्तो रह्यो, हामीलाई भन्नुहोस्।'),
  ('carerate_s', 'bn', 'আপনার সেশন রেট করুন', 'কেমন ছিল আমাদের জানান।'),
  ('carerate_s', 'ms', 'Nilai sesi anda', 'Beritahu kami bagaimana ia berjalan.'),
  ('carereply', 'en', 'A reply from our team', '{0}'),
  ('carereply', 'ar', 'رد من فريقنا', '{0}'),
  ('carereply', 'fr', 'Une réponse de notre équipe', '{0}'),
  ('carereply', 'es', 'Una respuesta de nuestro equipo', '{0}'),
  ('carereply', 'pt', 'Uma resposta da nossa equipe', '{0}'),
  ('carereply', 'ur', 'ہماری ٹیم کی طرف سے جواب', '{0}'),
  ('carereply', 'hi', 'हमारी टीम का जवाब', '{0}'),
  ('carereply', 'tl', 'Sagot mula sa aming team', '{0}'),
  ('carereply', 'ne', 'हाम्रो टोलीको जवाफ', '{0}'),
  ('carereply', 'bn', 'আমাদের টিমের উত্তর', '{0}'),
  ('carereply', 'ms', 'Balasan daripada pasukan kami', '{0}')
on conflict (key, lang) do update set title = excluded.title, body = excluded.body;


/* -- 6. a rating opens a case ------------------------------------------------------------------------------------------ */
create or replace function public._care_on_rating()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_low int := _care_low(); v_score int; v_bs int; d jsonb := coalesce(new.rating_detail, '{}'::jsonb);
  v_causes text[]; v_text text; v_why text[]; v_unclear boolean := false; v_prev int; v_esc boolean := false;
  v_lang text; v_owner uuid; v_owner_name text; v_id bigint; v_bike text; v_bwhy text; v_two int; c care_cases%rowtype;
begin
  begin
    v_score := _care_lowest(new);
    if v_score is null or v_score > v_low then return new; end if;
    v_causes := coalesce(_care_causes(d -> 'causes'), '{}');
    select coalesce(array_agg(btrim(w.v) order by w.k), '{}') into v_why
      from jsonb_each_text(case when jsonb_typeof(d -> 'why') = 'object' then d -> 'why' else '{}'::jsonb end) w(k, v)
     where btrim(w.v) <> '';
    v_text := nullif(left(array_to_string(v_why || case when nullif(btrim(coalesce(new.feedback, '')), '') is not null
                                                       then array[btrim(new.feedback)] else '{}'::text[] end, ' / '), 2400), '');
    -- S11: every reason too short or only digits, or a form sent in under 8 seconds
    v_unclear := (cardinality(v_why) > 0 and not exists (select 1 from unnest(v_why) x where char_length(x) >= 3 and x !~ '^[0-9\s.,]*$'))
                 or (coalesce(d ->> 'secs', '') ~ '^[0-9]+$' and (d ->> 'secs')::int < 8);
    v_lang := case when coalesce(d ->> 'lang', '') ~ '^[a-z]{2}$' then d ->> 'lang' end;
    select c0.* into c from care_cases c0 where c0.entry_id = new.id;
    if c.id is not null then
      -- a re-rate: the case keeps its owner and history; what the rider said is brought up to date
      if c.status <> 'resolved' then
        update care_cases set score = least(score, v_score), causes = v_causes, rider_text = v_text, unclear = v_unclear,
               lang = coalesce(v_lang, lang),
               hold_armed = hold_armed or (hold_entry is null and v_causes && array['not_booked', 'size'])
         where id = c.id;
      end if;
      v_id := c.id;
    else
      -- S05: the customer's previous rated ride was low too
      if new.customer_id is not null then
        select _care_lowest(p) into v_prev from queue_entries p
         where p.customer_id = new.customer_id and p.id <> new.id and p.status = 'done'
           and (p.rating_exp is not null or p.rating_bike is not null)
           and coalesce(p.session_date, '') <= coalesce(new.session_date, '')
         order by p.session_date desc nulls last, p.rated_at desc nulls last limit 1;
        v_esc := v_prev is not null and v_prev <= v_low;
      end if;
      v_owner := case when _care_set('care_owner') ~ '^[0-9a-f-]{36}$' then _care_set('care_owner')::uuid end;
      v_owner_name := nullif(left(_care_set('care_owner_name'), 120), '');
      insert into care_cases (entry_id, customer_id, session_id, ride_kind, ride_date, bike_id, source, score, causes, rider_text,
                              lang, owner_id, owner_name, due_at, contact_way, escalated, unclear, hold_armed)
      values (new.id, new.customer_id, new.session_id, _session_kind(new.session_id),
              case when coalesce(new.session_date, '') ~ '^\d{4}-\d{2}-\d{2}$' then new.session_date::date end,
              _care_bike_of(new.id), 'rating', v_score, v_causes, v_text, v_lang, v_owner, v_owner_name, now() + interval '24 hours',
              case when v_esc then 'manager_call' when v_score <= 4 then 'call' else 'whatsapp' end, v_esc, v_unclear,
              v_causes && array['not_booked', 'size'])
      returning id into v_id;
    end if;
    -- S08: a low bike score
    v_bs := _care_bike_score(new);
    if v_bs is not null and v_bs <= v_low then
      v_bike := _care_bike_of(new.id);
      if v_bike is not null then
        if 'bike_fault' = any(v_causes) then
          v_bwhy := coalesce(nullif(btrim(coalesce(d -> 'why' ->> 'bike', d -> 'why' ->> 'ride_bike', '')), ''), '-');
          if not exists (select 1 from bike_reports r where r.booking_id = new.id and r.note like 'Rating:%') then
            insert into bike_reports (bike_id, booking_id, customer_id, session_id, fault, note)
            values (v_bike, new.id, new.customer_id, new.session_id, 'other', left('Rating: ' || v_bwhy, 300));
          end if;
          update bikes set check_due_at = now(), check_due_why = left('Bike score ' || v_bs || '/10', 120), check_due_case = v_id
           where id = v_bike;
        end if;
        -- the bike's last two rated rides both low on the bike: off the floor
        select count(*) filter (where x.bs <= v_low) into v_two
          from (select _care_bike_score(q) as bs
                  from queue_entries q
                 where q.id in (select ba.booking_id from bike_assignments ba where ba.bike_id = v_bike and coalesce(ba.return_condition, '') <> 'swapped'
                                union select q2.id from queue_entries q2
                                       where q2.assigned_bike_id = v_bike or q2.assigned_bike_id like '%"' || v_bike || '"%'
                                union select new.id)
                   and q.rated_at is not null and _care_bike_score(q) is not null
                 order by q.rated_at desc limit 2) x;
        if v_two >= 2 then
          update bikes set off_floor_at = coalesce(off_floor_at, now()), off_floor_why = 'Two low bike scores in a row',
                           status = case when status in ('available', 'check') then 'maintenance' else status end,
                           retired_date = case when status in ('available', 'check') then to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD') else retired_date end
           where id = v_bike and off_floor_at is null;
        end if;
      end if;
    end if;
  exception when others then
    raise warning 'care: rating of % not filed: %', new.id, sqlerrm; -- a rating is never refused for its case
  end;
  return new;
end $function$;
drop trigger if exists queue_entries_care_rating on public.queue_entries;
create trigger queue_entries_care_rating after update of rating_exp, rating_bike, rating_detail, feedback on public.queue_entries
  for each row
  when (old.rating_exp is distinct from new.rating_exp or old.rating_bike is distinct from new.rating_bike
        or old.rating_detail is distinct from new.rating_detail or old.feedback is distinct from new.feedback)
  execute function public._care_on_rating();

-- A01: a booking turns done with no rating: one Updates row asking for it (push stays as the gate decides).
create or replace function public._care_on_done()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare t record; k text;
begin
  begin
    if new.customer_id is null or new.rated_at is not null or new.rating_exp is not null or new.rating_bike is not null then return new; end if;
    -- a party rates once, on the account's first row: one row a booking night
    if exists (select 1 from push_outbox o where o.customer_id = new.customer_id and o.tag = 'care-rate-' || coalesce(new.session_id, new.id)) then return new; end if;
    k := case when _session_kind(new.session_id) in ('swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'blood', 'yoga', 'paint', 'ktbus')
              then 'carerate_s' else 'carerate' end;
    select * into t from _push_text(new.customer_id, k, '{}');
    insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
    values (new.customer_id, 'care-rate-' || coalesce(new.session_id, new.id), left(coalesce(t.title, 'MicroMobility'), 120),
            left(coalesce(t.body, ''), 300), '/my-bookings?rate=' || new.id, 'rides', k, '{}')
    on conflict (customer_id, tag) do nothing;
  exception when others then
    raise warning 'care: rate ask for % not written: %', new.id, sqlerrm;
  end;
  return new;
end $function$;
drop trigger if exists queue_entries_care_done on public.queue_entries;
create trigger queue_entries_care_done after update of status on public.queue_entries
  for each row when (new.status = 'done' and old.status is distinct from 'done')
  execute function public._care_on_done();

-- S12 and A05: a bike held on the next booking.
create or replace function public._care_on_insert()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare c care_cases%rowtype; v_first queue_entries%rowtype; v_done int; v_today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  begin
    if new.customer_id is null or coalesce(new.status, '') <> 'waiting' or coalesce(new.type_preference, '') in ('', 'Own', 'None')
       or new.care_hold_case is not null or coalesce(new.xp_second_hold, false) then
      return new;
    end if;
    -- S12: a case promising a bike (cause not_booked or size, or the remedy hold), from the last 60 days, not used yet
    select * into c from care_cases k
     where k.customer_id = new.customer_id and k.hold_armed and k.hold_entry is null
       and k.created_at > now() - interval '60 days' and k.entry_id is distinct from new.id
     order by k.created_at desc limit 1
     for update;
    if c.id is not null then
      new.to_reserve := true;
      new.care_hold_case := c.id;
      update care_cases set hold_entry = new.id,
             promise = coalesce(nullif(promise, ''), left('Hold a ' || new.type_preference || coalesce(' ' || nullif(btrim(new.size), ''), ''), 200))
       where id = c.id;
      return new;
    end if;
    -- A05: their only done ride was in the last 120 days (the lead, 2026-12-03: the staff first-timers offer reaches riders 14 to 120 days after it); one row of the booking (the first that comes in)
    select count(distinct q.session_id) into v_done from queue_entries q where q.customer_id = new.customer_id and q.status = 'done';
    if v_done = 1 then
      select * into v_first from queue_entries q where q.customer_id = new.customer_id and q.status = 'done'
       order by q.session_date desc limit 1;
      if v_first.id is not null and v_first.session_id is distinct from new.session_id
         and coalesce(v_first.type_preference, '') not in ('', 'Own', 'None')
         and coalesce(v_first.session_date, '') ~ '^\d{4}-\d{2}-\d{2}$' and v_first.session_date::date >= v_today - 120
         and not exists (select 1 from queue_entries q where q.customer_id = new.customer_id and q.xp_second_hold) then
        new.to_reserve := true;
        new.xp_second_hold := true;
      end if;
    end if;
  exception when others then
    raise warning 'care: hold on % not set: %', new.id, sqlerrm;
  end;
  return new;
end $function$;
drop trigger if exists queue_entries_care_insert on public.queue_entries;
create trigger queue_entries_care_insert before insert on public.queue_entries
  for each row execute function public._care_on_insert();


/* -- 7. staff -------------------------------------------------------------------------------------------------------- */
-- Every case (the newest 3,000), with the rider, the ride, its scores and the hold and code; p_status and p_since narrow it.
create or replace function public.staff_care_cases(p_status text default null, p_since date default null)
 returns setof jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('care', false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return query
    select _care_row(c.id) from care_cases c
     where (p_status is null or c.status = p_status) and (p_since is null or c.created_at >= p_since)
     order by c.created_at desc, c.id desc
     limit 3000;
end $function$;

-- The Updates row a new reply writes for the rider.
create or replace function public._care_reply_note(p_id bigint)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare c care_cases%rowtype; v text; t record;
begin
  select * into c from care_cases where id = p_id;
  if c.customer_id is null or nullif(btrim(coalesce(c.reply, '')), '') is null then return; end if;
  v := btrim(c.reply);
  if v like 'kind:%' then v := 'K' || substr(v, 2); end if; -- _updates_text reads 'kind:' as a session kind's name
  select * into t from _push_text(c.customer_id, 'carereply', array[v]);
  insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
  values (c.customer_id, 'care-reply-' || c.id || '-' || floor(extract(epoch from now()))::bigint, left(coalesce(t.title, 'MicroMobility'), 120),
          left(v, 300), '/my-bookings', 'rides', 'carereply', array[v])
  on conflict (customer_id, tag) do nothing;
end $function$;

-- One case changed. p_patch: status, owner_id (staff user id or null), note, cause, promise, reply, contacted (true),
-- resolved (true), looked_after (true/false), promise_kept (true/false), unclear (true/false). Care change rights;
-- looked_after and promise_kept alone also with Bookings change rights (the desk). '' clears a text. Answers the row.
create or replace function public.staff_care_set(p_id bigint, p_patch jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  p jsonb := coalesce(p_patch, '{}'::jsonb); c care_cases%rowtype; k text; v_who text := _ask_who(); v_uid uuid := auth.uid();
  v_txt text; v_owner uuid; v_oname text; v_st text; v_reply_new boolean := false;
begin
  if jsonb_typeof(p) <> 'object' then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('status', 'owner_id', 'note', 'cause', 'promise', 'reply', 'contacted', 'resolved', 'looked_after', 'promise_kept', 'unclear') then
      raise exception 'BAD_INPUT' using errcode = '22023';
    end if;
  end loop;
  if not (_staff_mod('care', true)
          or ((select bool_and(x in ('looked_after', 'promise_kept')) from jsonb_object_keys(p) x) and _staff_mod('queue', true))) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  select * into c from care_cases where id = p_id for update;
  if c.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;

  v_st := case when p ? 'status' then p ->> 'status' when (p ->> 'resolved') = 'true' then 'resolved'
               when (p ->> 'contacted') = 'true' and c.status = 'new' then 'contacted' end;
  if v_st is not null and v_st not in ('new', 'contacted', 'resolved') then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  if v_st is not null and v_st <> c.status then
    c.status := v_st;
    if v_st in ('contacted', 'resolved') and c.contacted_at is null then
      c.contacted_at := now(); c.contacted_by := v_uid; c.contacted_by_name := v_who;
    end if;
    if v_st = 'resolved' then c.resolved_at := now(); c.resolved_by := v_uid; c.resolved_by_name := v_who;
    else c.resolved_at := null; c.resolved_by := null; c.resolved_by_name := null; end if;
  end if;
  if (p ->> 'contacted') = 'true' and c.contacted_at is null then
    c.contacted_at := now(); c.contacted_by := v_uid; c.contacted_by_name := v_who;
  end if;
  if p ? 'owner_id' then
    if nullif(p ->> 'owner_id', '') is null then c.owner_id := null; c.owner_name := null;
    else
      begin v_owner := (p ->> 'owner_id')::uuid; exception when others then raise exception 'BAD_INPUT' using errcode = '22023'; end;
      select left(coalesce(nullif(btrim(s.display_name), ''), u.email::text), 120) into v_oname
        from staff s left join auth.users u on u.id = s.user_id where s.user_id = v_owner and s.disabled_at is null;
      if v_oname is null then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
      c.owner_id := v_owner; c.owner_name := v_oname;
    end if;
  end if;
  if p ? 'note' then c.note := nullif(left(_ask_text(coalesce(p ->> 'note', '')), 2000), ''); end if;
  if p ? 'cause' then
    v_txt := nullif(p ->> 'cause', '');
    if v_txt is not null and v_txt not in ('bike_fault', 'size', 'not_booked', 'seat', 'waiting', 'staff', 'other') then
      raise exception 'BAD_INPUT' using errcode = '22023';
    end if;
    c.cause := v_txt;
    if v_txt in ('not_booked', 'size') and c.hold_entry is null then c.hold_armed := true; end if;
  end if;
  if p ? 'promise' then c.promise := nullif(left(_ask_text(coalesce(p ->> 'promise', '')), 200), ''); end if;
  if p ? 'reply' then
    v_txt := nullif(left(_ask_text(coalesce(p ->> 'reply', '')), 1000), '');
    if v_txt is distinct from c.reply then
      c.reply := v_txt; c.replied_at := case when v_txt is null then null else now() end;
      v_reply_new := v_txt is not null;
    end if;
  end if;
  if p ? 'looked_after' then
    if (p ->> 'looked_after') = 'true' then
      if c.looked_after_at is null then c.looked_after_at := now(); c.looked_after_by := v_uid; c.looked_after_by_name := v_who; end if;
    else c.looked_after_at := null; c.looked_after_by := null; c.looked_after_by_name := null; end if;
  end if;
  if p ? 'promise_kept' then
    if (p ->> 'promise_kept') = 'true' then
      if c.promise_kept_at is null then c.promise_kept_at := now(); c.promise_kept_by := v_uid; c.promise_kept_by_name := v_who; end if;
    else c.promise_kept_at := null; c.promise_kept_by := null; c.promise_kept_by_name := null; end if;
  end if;
  if p ? 'unclear' then c.unclear := (p ->> 'unclear') = 'true'; end if;

  update care_cases set status = c.status, contacted_at = c.contacted_at, contacted_by = c.contacted_by, contacted_by_name = c.contacted_by_name,
         resolved_at = c.resolved_at, resolved_by = c.resolved_by, resolved_by_name = c.resolved_by_name,
         owner_id = c.owner_id, owner_name = c.owner_name, note = c.note, cause = c.cause, hold_armed = c.hold_armed,
         promise = c.promise, reply = c.reply, replied_at = c.replied_at,
         looked_after_at = c.looked_after_at, looked_after_by = c.looked_after_by, looked_after_by_name = c.looked_after_by_name,
         promise_kept_at = c.promise_kept_at, promise_kept_by = c.promise_kept_by, promise_kept_by_name = c.promise_kept_by_name,
         unclear = c.unclear
   where id = c.id;
  if v_reply_new then perform _care_reply_note(c.id); end if;
  return _care_row(c.id);
end $function$;

-- Make it right: 'hold' (a bike held on the next booking), 'half' or 'free' (a one-use code for that account, 60 days).
-- Care or Bookings change rights; 'free' a manager or an admin. Every one is logged for the owner (Q06): the action log,
-- the customer's activity, and the admins' bell reads remedy_at. Answers {ok, kind, code, promise} or {ok:false, error}.
create or replace function public.staff_care_remedy(p_id bigint, p_kind text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare c care_cases%rowtype; v_who text := _ask_who(); v_code text; v_prom text; q queue_entries%rowtype; v_old_id text; v_old_uses int;
begin
  if not (_staff_mod('care', true) or _staff_mod('queue', true)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('hold', 'half', 'free') then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  if p_kind = 'free' and not exists (select 1 from staff s where s.user_id = auth.uid() and s.disabled_at is null and s.role in ('admin', 'manager')) then
    return jsonb_build_object('ok', false, 'error', 'manager');
  end if;
  select * into c from care_cases where id = p_id for update;
  if c.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if c.remedy = p_kind then return jsonb_build_object('ok', true, 'kind', c.remedy, 'code', c.remedy_code, 'promise', c.promise, 'again', true); end if;
  if c.remedy_code is not null then
    select pc.id::text, coalesce(pc.uses, 0) into v_old_id, v_old_uses from promo_codes pc where lower(pc.code) = lower(c.remedy_code) limit 1;
    if v_old_id is not null and v_old_uses > 0 then return jsonb_build_object('ok', false, 'error', 'used'); end if;
    if v_old_id is not null then update promo_codes set active = false where id::text = v_old_id; end if;
  end if;
  if c.entry_id is not null then select * into q from queue_entries where id = c.entry_id; end if;
  if p_kind = 'hold' then
    v_code := null;
    v_prom := left('Hold a ' || coalesce(nullif(q.type_preference, ''), 'bike') || coalesce(' ' || nullif(btrim(q.size), ''), ''), 200);
    update care_cases set hold_armed = hold_entry is null, promise = coalesce(nullif(promise, ''), v_prom) where id = c.id;
  else
    if c.customer_id is null then return jsonb_build_object('ok', false, 'error', 'account'); end if;
    v_code := _care_code();
    insert into promo_codes (id, code, kind, value, active, created_at, applies_to, expires_at, max_uses, uses, customer_id)
    values ('care-' || c.id || '-' || p_kind || '-' || floor(extract(epoch from now()))::bigint, v_code, 'percent',
            case when p_kind = 'free' then 100 else 50 end, true, to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
            null, (now() at time zone 'Asia/Riyadh')::date + 60, 1, 0, c.customer_id);
    v_prom := case when p_kind = 'free' then 'Free next ride' else 'Half price next ride' end || ' (' || v_code || ')';
    update care_cases set promise = case when promise is null or promise ~ '^(Free|Half price) next ride' then v_prom else promise end where id = c.id;
  end if;
  update care_cases set remedy = p_kind, remedy_code = v_code, remedy_at = now(), remedy_by = auth.uid(), remedy_by_name = v_who,
         remedy_used_at = null
   where id = c.id;
  insert into staff_actions (at, action, who, device, view, user_id, kind, entity, entity_id)
  values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
          left('Care: made it right (' || p_kind || coalesce(', ' || v_code, '') || ') for case ' || c.id, 300),
          coalesce(v_who, 'staff'), 'server', 'care', auth.uid(), 'care_remedy', 'care_cases', c.id::text);
  if c.customer_id is not null then
    perform _cact_add(c.customer_id, v_who, 'care_remedy', jsonb_build_object('kind', p_kind, 'code', v_code, 'case', c.id), c.id::text);
  end if;
  select promise into v_prom from care_cases where id = c.id;
  return jsonb_build_object('ok', true, 'kind', p_kind, 'code', v_code, 'promise', v_prom);
end $function$;

-- A case staff open by hand ('manual') or from a first-timer's answer ('first_timer'). An entry that has a case answers
-- that case (the note added under it). Answers the case id.
create or replace function public.staff_care_open(p_customer text, p_entry text, p_source text, p_note text)
 returns bigint
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_id bigint; q queue_entries%rowtype; v_note text := nullif(left(_ask_text(coalesce(p_note, '')), 2000), '');
  v_cust text := nullif(btrim(coalesce(p_customer, '')), ''); v_score int; v_owner uuid;
begin
  if not _staff_mod('care', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(p_source, '') not in ('manual', 'first_timer') then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  if nullif(btrim(coalesce(p_entry, '')), '') is not null then
    select * into q from queue_entries where id = p_entry;
    if q.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    v_cust := coalesce(v_cust, q.customer_id);
    select id into v_id from care_cases where entry_id = q.id;
    if v_id is not null then
      if v_note is not null then
        update care_cases set note = left(coalesce(note || E'\n', '') || v_note, 2000) where id = v_id;
      end if;
      return v_id;
    end if;
    v_score := _care_lowest(q);
  end if;
  if v_cust is null or not exists (select 1 from customers where id = v_cust) then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  v_owner := case when _care_set('care_owner') ~ '^[0-9a-f-]{36}$' then _care_set('care_owner')::uuid end;
  insert into care_cases (entry_id, customer_id, session_id, ride_kind, ride_date, bike_id, source, score, note, owner_id, owner_name,
                          due_at, contact_way)
  values (q.id, v_cust, q.session_id, case when q.id is not null then _session_kind(q.session_id) end,
          case when coalesce(q.session_date, '') ~ '^\d{4}-\d{2}-\d{2}$' then q.session_date::date end,
          case when q.id is not null then _care_bike_of(q.id) end, p_source,
          case when v_score between 1 and 10 then v_score end, v_note, v_owner, nullif(left(_care_set('care_owner_name'), 120), ''),
          now() + interval '24 hours', case when v_score <= 4 then 'call' else 'whatsapp' end)
  returning id into v_id;
  return v_id;
end $function$;

-- S10: what was changed, a week at a time (p_week null: the latest 200).
create or replace function public.staff_care_changes(p_week date default null)
 returns setof jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('care', false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return query
    select jsonb_build_object('id', x.id, 'week', x.week, 'text', x.text, 'by', x.by, 'by_name', x.by_name, 'created_at', x.created_at)
      from care_changes x
     where p_week is null or x.week = date_trunc('week', p_week)::date
     order by x.week desc, x.id desc
     limit 200;
end $function$;

create or replace function public.staff_care_change_add(p_week date, p_text text)
 returns bigint
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_id bigint; v text := btrim(_ask_text(coalesce(p_text, '')));
begin
  if not _staff_mod('care', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_week is null or char_length(v) not between 2 and 500 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  insert into care_changes (week, text, by, by_name) values (date_trunc('week', p_week)::date, v, auth.uid(), _ask_who())
  returning id into v_id;
  return v_id;
end $function$;

-- S09: the weekly numbers, one object per ISO week (Monday) in the range, oldest first. Shares are whole-number percents
-- (one decimal), null when there is nothing to divide by.
--   week, rides (done bookings), rated, rated_pct, top (9 or 10), top_pct, low (at or under care_low), low_pct,
--   ft (first rides that week), ft_back (back for another ride within 30 days), ft_back_pct, contact_h (median hours from
--   a case to its first contact), opened, closed (resolved that week), causes [{k, n}] (top 5, rider's and staff's),
--   repeat_low (customers with an escalated case opened that week).
create or replace function public.staff_cx_numbers(p_from date, p_to date)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_low int := _care_low(); v_from date; v_to date; v jsonb;
begin
  if not _staff_mod('care', false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  v_from := date_trunc('week', coalesce(p_from, current_date - 84))::date;
  v_to := coalesce(p_to, current_date);
  if v_to < v_from or v_to - v_from > 800 then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  with weeks as (select generate_series(v_from, v_to, interval '7 days')::date as wk),
  rides as (
    select date_trunc('week', q.session_date::date)::date as wk, _care_lowest(q) as sc
      from queue_entries q
     where q.status = 'done' and coalesce(q.session_date, '') ~ '^\d{4}-\d{2}-\d{2}$'
       and q.session_date >= to_char(v_from, 'YYYY-MM-DD') and q.session_date <= to_char(v_to + 6, 'YYYY-MM-DD')),
  firsts as (
    select f.customer_id, f.d, date_trunc('week', f.d)::date as wk,
           exists (select 1 from queue_entries q2 where q2.customer_id = f.customer_id and q2.status = 'done'
                     and coalesce(q2.session_date, '') ~ '^\d{4}-\d{2}-\d{2}$'
                     and q2.session_date::date > f.d and q2.session_date::date <= f.d + 30) as back
      from (select q.customer_id, min(q.session_date::date) as d from queue_entries q
             where q.status = 'done' and q.customer_id is not null and coalesce(q.session_date, '') ~ '^\d{4}-\d{2}-\d{2}$'
             group by q.customer_id) f
     where f.d between v_from and v_to + 6),
  cases as (select date_trunc('week', (c.created_at at time zone 'Asia/Riyadh'))::date as wk, c.* from care_cases c
             where c.created_at >= v_from - 1 and c.created_at < v_to + 8)
  select coalesce(jsonb_agg(jsonb_build_object(
           'week', w.wk,
           'rides', r.n, 'rated', r.rated, 'rated_pct', case when r.n > 0 then round(100.0 * r.rated / r.n, 1) end,
           'top', r.top, 'top_pct', case when r.rated > 0 then round(100.0 * r.top / r.rated, 1) end,
           'low', r.low, 'low_pct', case when r.rated > 0 then round(100.0 * r.low / r.rated, 1) end,
           'ft', f.n, 'ft_back', f.back, 'ft_back_pct', case when f.n > 0 then round(100.0 * f.back / f.n, 1) end,
           'contact_h', k.contact_h, 'opened', k.opened,
           'closed', (select count(*) from care_cases c2 where date_trunc('week', (c2.resolved_at at time zone 'Asia/Riyadh'))::date = w.wk),
           'causes', coalesce((select jsonb_agg(jsonb_build_object('k', z.k, 'n', z.n) order by z.n desc, z.k)
                                 from (select x.k, count(*) as n
                                         from cases c3 cross join lateral unnest(c3.causes || case when c3.cause is not null and not (c3.cause = any(c3.causes)) then array[c3.cause] else '{}'::text[] end) x(k)
                                        where c3.wk = w.wk group by x.k order by count(*) desc, x.k limit 5) z), '[]'::jsonb),
           'repeat_low', k.repeat_low) order by w.wk), '[]'::jsonb) into v
    from weeks w
    left join lateral (select count(*) as n, count(*) filter (where sc is not null) as rated,
                              count(*) filter (where sc >= 9) as top, count(*) filter (where sc <= v_low) as low
                         from rides where rides.wk = w.wk) r on true
    left join lateral (select count(*) as n, count(*) filter (where back) as back from firsts where firsts.wk = w.wk) f on true
    left join lateral (select count(*) as opened,
                              round((percentile_cont(0.5) within group (order by extract(epoch from (c.contacted_at - c.created_at)) / 3600.0))::numeric, 1) as contact_h,
                              count(distinct c.customer_id) filter (where c.escalated) as repeat_low
                         from cases c where c.wk = w.wk) k on true;
  return v;
end $function$;

-- The roster's marks (S04, Q07-Q09): the cases of the last 120 days that came from a ride, for every desk (Bookings).
create or replace function public.staff_care_marks()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if not (_staff_mod('queue', false) or _staff_mod('care', false)) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'entry_id', c.entry_id, 'customer_id', c.customer_id, 'score', c.score,
             'status', c.status, 'created_at', c.created_at, 'looked_after_at', c.looked_after_at, 'promise', c.promise,
             'promise_kept_at', c.promise_kept_at, 'hold_entry', c.hold_entry, 'remedy', c.remedy, 'escalated', c.escalated)
             order by c.created_at desc)
      from care_cases c
     where c.customer_id is not null and c.created_at > now() - interval '120 days'), '[]'::jsonb);
end $function$;

-- S08 in Workshop: the bike was checked. Clears the "check before next ride" mark and, when Care took it off the floor,
-- puts it back on (maintenance -> available).
create or replace function public.staff_bike_check_clear(p_bike text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare b record;
begin
  if not _staff_mod('workshop', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select id, status, off_floor_at, check_due_at into b from bikes where id = p_bike for update;
  if b.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  update bikes set check_due_at = null, check_due_why = null, check_due_case = null, off_floor_at = null, off_floor_why = null,
         status = case when b.off_floor_at is not null and status = 'maintenance' then 'available' else status end,
         retired_date = case when b.off_floor_at is not null and status = 'maintenance' then null else retired_date end
   where id = b.id;
  insert into staff_actions (at, action, who, device, view, user_id, kind, entity, entity_id)
  values (to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), left('Care: bike checked ' || b.id, 300),
          coalesce(_ask_who(), 'staff'), 'server', 'workshop', auth.uid(), 'care_bike', 'bikes', b.id);
  return jsonb_build_object('ok', true, 'status', (select status from bikes where id = b.id));
end $function$;


/* -- 8. riders and the website ---------------------------------------------------------------------------------------- */
-- A04: what the rider's own cases still carry for them (last 120 days), newest first, as a jsonb array (both apps show
-- whatever it returns): the reply, a promise not yet kept, a code not yet used (remedy_code; also as code, with code_until),
-- the hold. A row with none of these is left out. A wrong or expired session answers [].
create or replace function public.customer_care_mine(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.created_at desc)
      from (select c.created_at,
                   jsonb_build_object('id', c.id, 'entry_id', c.entry_id, 'reply', c.reply, 'replied_at', c.replied_at,
                     'remedy', c.remedy, 'remedy_code', k.ok_code, 'code', k.ok_code, 'code_until', case when k.ok_code is not null then p.expires_at end,
                     'remedy_used_at', coalesce(c.remedy_used_at, case when coalesce(p.uses, 0) > 0 then c.updated_at end),
                     'promise', case when c.promise_kept_at is null then c.promise end,
                     'hold_entry', case when c.promise_kept_at is null then c.hold_entry end, 'hold_type', h.type_preference, 'hold_size', h.size,
                     'created_at', c.created_at) as j,
                   c.reply, c.promise_kept_at, c.promise, k.ok_code
              from care_cases c
              left join lateral (select pc.code, pc.active, pc.uses, pc.max_uses, pc.expires_at from promo_codes pc
                                  where c.remedy_code is not null and lower(pc.code) = lower(c.remedy_code) limit 1) p on true
              cross join lateral (select case when p.code is not null and p.active and coalesce(p.uses, 0) < coalesce(p.max_uses, 1)
                                                and (p.expires_at is null or p.expires_at >= (now() at time zone 'Asia/Riyadh')::date)
                                              then p.code end as ok_code) k
              left join queue_entries h on h.id = c.hold_entry
             where c.customer_id = any(_accts_of(p_id)) and c.created_at > now() - interval '120 days') x
     where x.reply is not null or (x.promise is not null and x.promise_kept_at is null) or x.ok_code is not null), '[]'::jsonb);
end $function$;

-- W03: the website's feedback form, no account. p: name, phone, date (YYYY-MM-DD, optional), kind (circuit, petromin,
-- other), score (1-10), causes [], text (<= 1000), lang. 'ok', 'limit' (3 a phone a day, 30 a day in all) or 'bad'.
create or replace function public.public_feedback_send(p jsonb)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  d jsonb := coalesce(p, '{}'::jsonb); v_name text; v_phone text; v_date date; v_kind text; v_score int; v_causes text[];
  v_text text; v_lang text; v_cust text; v_owner uuid;
begin
  if jsonb_typeof(d) <> 'object' then return 'bad'; end if;
  v_name := btrim(regexp_replace(_ask_text(coalesce(d ->> 'name', '')), '\s+', ' ', 'g'));
  v_phone := regexp_replace(coalesce(d ->> 'phone', ''), '[^0-9]', '', 'g');
  v_kind := d ->> 'kind';
  v_text := nullif(btrim(_ask_text(coalesce(d ->> 'text', ''))), '');
  v_lang := case when coalesce(d ->> 'lang', '') ~ '^[a-z]{2}$' then d ->> 'lang' end;
  if char_length(v_name) not between 2 and 80 or char_length(v_phone) not between 8 and 15
     or coalesce(v_kind, '') not in ('circuit', 'petromin', 'other') or char_length(coalesce(v_text, '')) > 1000
     or coalesce(d ->> 'score', '') !~ '^[0-9]{1,2}$' then
    return 'bad';
  end if;
  v_score := (d ->> 'score')::int;
  if v_score not between 1 and 10 then return 'bad'; end if;
  if (d -> 'causes') is not null and jsonb_typeof(d -> 'causes') not in ('array', 'null') then return 'bad'; end if;
  v_causes := coalesce(_care_causes(d -> 'causes'), '{}');
  if nullif(d ->> 'date', '') is not null then
    if (d ->> 'date') !~ '^\d{4}-\d{2}-\d{2}$' then return 'bad'; end if;
    begin v_date := (d ->> 'date')::date; exception when others then return 'bad'; end;
    if v_date > (now() at time zone 'Asia/Riyadh')::date or v_date < (now() at time zone 'Asia/Riyadh')::date - 365 then v_date := null; end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('care_feedback'));
  if (select count(*) from care_cases c where c.source = 'feedback' and c.created_at > now() - interval '1 day') >= 30
     or (select count(*) from care_cases c where c.source = 'feedback' and c.contact_phone = v_phone and c.created_at > now() - interval '1 day') >= 3 then
    return 'limit';
  end if;
  -- the account with this number, when exactly one has it (the last 9 digits: with or without the country code)
  select min(c.id) into v_cust from customers c
   where right(regexp_replace(coalesce(c.phone, ''), '[^0-9]', '', 'g'), 9) = right(v_phone, 9)
   having count(*) = 1;
  v_owner := case when _care_set('care_owner') ~ '^[0-9a-f-]{36}$' then _care_set('care_owner')::uuid end;
  insert into care_cases (customer_id, ride_kind, ride_date, source, score, causes, rider_text, lang, owner_id, owner_name, due_at,
                          contact_way, contact_name, contact_phone)
  values (v_cust, case v_kind when 'circuit' then 'jcc' when 'petromin' then 'petromin' end, v_date, 'feedback', v_score, v_causes,
          v_text, v_lang, v_owner, nullif(left(_care_set('care_owner_name'), 120), ''), now() + interval '24 hours',
          case when v_score <= 4 then 'call' else 'whatsapp' end, v_name, v_phone);
  return 'ok';
end $function$;

-- W04: last calendar month's share of ratings at 9 or 10 (whole percent) and how many; null when Settings' score_public is
-- off or fewer than 30 ratings.
create or replace function public.public_rider_score()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_m date := date_trunc('month', (now() at time zone 'Asia/Riyadh')::date - interval '1 month')::date; n int; top int;
begin
  if _care_set('score_public') in ('false', '0') then return null; end if;
  select count(*), count(*) filter (where _care_lowest(q) >= 9) into n, top
    from queue_entries q
   where q.status = 'done' and _care_lowest(q) between 1 and 10
     and q.session_date >= to_char(v_m, 'YYYY-MM-DD') and q.session_date < to_char((v_m + interval '1 month')::date, 'YYYY-MM-DD');
  if n < 30 then return null; end if;
  return jsonb_build_object('pct', round(100.0 * top / n), 'n', n, 'month', to_char(v_m, 'YYYY-MM'));
end $function$;


/* -- 9. the section 'care' ------------------------------------------------------------------------------------------- */
do $do$
declare v text;
begin
  v := pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure);
  if v !~ 'allowed text\[\] := array\[[^]]*''care''' then
    v := pg_temp._swap(v, 'allowed text[] := array[', 'allowed text[] := array[''care'',');
    execute v;
  end if;
  v := pg_get_functiondef('public._staff_role_mods(text)'::regprocedure);
  v := pg_temp._swap(v, $a$when 'admin' then array[$a$, $b$when 'admin' then array['care',$b$);
  v := pg_temp._swap(v, $a$when 'manager' then array[$a$, $b$when 'manager' then array['care',$b$);
  v := pg_temp._swap(v, $a$when 'owner' then array[$a$, $b$when 'owner' then array['care',$b$);
  execute v;
end $do$;


/* -- 10. who may call what -------------------------------------------------------------------------------------------- */
do $acl$
declare f text;
begin
  foreach f in array array['_care_low()', '_care_set(text)', '_care_lowest(public.queue_entries)', '_care_bike_score(public.queue_entries)',
                           '_care_bike_of(text)', '_care_causes(jsonb)', '_care_code()', '_care_row(bigint)', '_care_reply_note(bigint)',
                           '_care_stamp()', '_care_on_rating()', '_care_on_done()', '_care_on_insert()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['staff_care_cases(text, date)', 'staff_care_set(bigint, jsonb)', 'staff_care_remedy(bigint, text)',
                           'staff_care_open(text, text, text, text)', 'staff_care_changes(date)', 'staff_care_change_add(date, text)',
                           'staff_cx_numbers(date, date)', 'staff_care_marks()', 'staff_bike_check_clear(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- the rider's own (token-checked); the website's two
  revoke all on function public.customer_care_mine(text, text) from public;
  grant execute on function public.customer_care_mine(text, text) to anon, authenticated;
  foreach f in array array['public_feedback_send(jsonb)', 'public_rider_score()'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $acl$;


/* -- 11. kept 3 years ------------------------------------------------------------------------------------------------- */
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mm-care-purge';
    perform cron.schedule('mm-care-purge', '50 0 * * *', $j$delete from public.care_cases where created_at < now() - interval '3 years'$j$);
  end if;
end $cron$;


/* -- 12. checks ------------------------------------------------------------------------------------------------------- */
do $chk$
declare f record; d text;
begin
  foreach d in array array['public.care_cases', 'public.care_changes'] loop
    if not (select relrowsecurity from pg_class where oid = d::regclass) then raise exception '% has no RLS', d; end if;
    if has_table_privilege('anon', d, 'select') or has_table_privilege('authenticated', d, 'select')
       or has_table_privilege('authenticated', d, 'insert') or has_table_privilege('authenticated', d, 'update') then
      raise exception '% is open past its functions', d;
    end if;
  end loop;
  for f in select p.oid, p.proname, p.prosecdef, p.proconfig from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and (p.proname like '\_care\_%' or p.proname like 'staff\_care\_%' or p.proname in
                   ('staff_cx_numbers', 'staff_bike_check_clear', 'customer_care_mine', 'public_feedback_send', 'public_rider_score')) loop
    if not exists (select 1 from unnest(coalesce(f.proconfig, '{}')) c where c like 'search_path=%') then
      raise exception '% has no search_path', f.proname;
    end if;
    if f.proname not like '\_care\_%' and not f.prosecdef then raise exception '% is not SECURITY DEFINER', f.proname; end if;
    if f.proname like '\_care\_%' and (has_function_privilege('anon', f.oid, 'execute') or has_function_privilege('authenticated', f.oid, 'execute')) then
      raise exception '% is callable from outside', f.proname;
    end if;
    if (f.proname like 'staff\_%') and has_function_privilege('anon', f.oid, 'execute') then raise exception '% is open to anon', f.proname; end if;
  end loop;
  if not has_function_privilege('anon', 'public.public_feedback_send(jsonb)', 'execute')
     or not has_function_privilege('anon', 'public.public_rider_score()', 'execute')
     or not has_function_privilege('anon', 'public.customer_care_mine(text,text)', 'execute') then
    raise exception 'a client grant is missing';
  end if;
  if position('(20261203160000)' in pg_get_functiondef('public.customer_booking_update(text,text,text,jsonb)'::regprocedure)) = 0 then
    raise exception 'customer_booking_update does not keep the care answers';
  end if;
  if not (select prosecdef from pg_proc where oid = 'public.customer_booking_update(text,text,text,jsonb)'::regprocedure) then
    raise exception 'customer_booking_update lost SECURITY DEFINER';
  end if;
  if pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure) !~ '''care''' then
    raise exception 'staff_set_access does not know the section care';
  end if;
  if not ('care' = any(_staff_role_mods('admin'))) then raise exception '_staff_role_mods(admin) lacks care'; end if;
  if position('''care_low''' in pg_get_functiondef('public.staff_set_biz(jsonb)'::regprocedure)) = 0 then
    raise exception 'staff_set_biz does not copy care_low';
  end if;
  if (select count(*) from push_words where key in ('carerate', 'carerate_s', 'carereply')) <> 33 then
    raise exception 'the care words are not all there';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261203160000', 'care')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Read-only check after applying (expect: 2 tables with RLS, the functions, 3 triggers, the purge timer, the ledger row):
-- select (select count(*) from pg_class where relname in ('care_cases', 'care_changes') and relrowsecurity) as tables_rls_2,
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
--          and (proname like '\_care\_%' or proname like 'staff\_care\_%' or proname in ('staff_cx_numbers', 'staff_bike_check_clear',
--               'customer_care_mine', 'public_feedback_send', 'public_rider_score'))) as functions_24,
--        (select count(*) from pg_trigger where tgname in ('queue_entries_care_rating', 'queue_entries_care_done', 'queue_entries_care_insert')) as triggers_3,
--        (select count(*) from cron.job where jobname = 'mm-care-purge') as purge_timer,
--        (select name from supabase_migrations.schema_migrations where version = '20261203160000') as ledger;

-- ============================================================================
-- The Saudi Arabia T100 race registration (the user, 2026-12-09: "create a new session only for community members but
-- show it for everyone ... create a tag for t100 that allows people to enter the card and register ... dont make
-- everything live until i turn the switch")
--
-- ride_kind 't100r', event_kind 'community', open_to_all false, no required_tag_id (everyone sees the date). A sibling
-- of the KAUST Triathlon ('ktri'): it shares the race step, queue_entries.tri_race and race_reg.
--
--   1. The T100 tag (tag_t100, locked, staff give it): its holder registers without being a community member.
--      _t100_holder; t100_member(p_id, p_token) is the app's answer for the card's tap (member OR holder), as
--      vlap_member; _community_booking_gate lets a holder onto a t100r date and nowhere else.
--   2. The switch: site_content 't100.on' (false until an admin turns it on in Sessions > T100 race), with 't100.at'
--      (the moment the home page's timer counts to) and 't100.prices' (the race's own bike prices, empty = the
--      circuit's). _t100_on() reads it; a rider's own booking on a t100r date is refused while it is off (T100_OFF).
--   3. The races: tri_race takes 't100', 't100_relay', 'sprint', 'sprint_relay', 'run5k', 'run1k' on a t100r date
--      (customer_create_booking stores it, customer_set_tri_race changes it); one place per person, as the triathlon.
--   4. The kind wherever the server lists kinds beside 'ktri': every function below gets 't100r' after 'ktri' in its
--      lists, patched on the LIVE definition (so a body another migration changed since is kept as it is).
--      _vol_sess_name names it; the promo constraint knows it; push_words 'kind:t100r' in eleven languages.
--   5. The T100 Finisher badge's description names the race and the event (the medals are redrawn in the app).
--
-- Safe before the app: nothing reads 't100r' until a session of that kind exists, and the switch starts off.
-- Idempotent: every patch skips a definition that already carries it.
--
-- Undo: delete from public.site_content where key in ('t100.on','t100.at','t100.prices'); delete from
--       public.push_words where key = 'kind:t100r'; delete from public.customer_tags where tag_id = 'tag_t100'; delete
--       from public.tags where id = 'tag_t100'; drop function public.t100_member(text, text), public._t100_holder(text),
--       public._t100_on(); restore queue_entries_tri_race_chk and promo_codes_ride_kind_known without the new values;
--       in each patched function replace "'ktri', 't100r'" with "'ktri'" and take out the t100r lines.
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

-- ── 1. The tag, and who registers ──────────────────────────────────────────────
insert into public.tags (id, slug, name, color, description, auto_grant, locked, created_at)
values
  ('tag_t100', 't100', 'T100', '#02162d',
   'Registers for the Saudi Arabia T100 without being a community member. Given by staff, seen only by staff.',
   false, true, (extract(epoch from now()) * 1000)::bigint)
on conflict (id) do update set color = excluded.color;

create or replace function public._t100_holder(p_customer text)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select p_customer is not null and exists (
    select 1 from customer_tags ct
     where ct.customer_id = p_customer and ct.tag_id = 'tag_t100'
       and _ctag_active(ct.starts_at, ct.expires_at));
$$;
revoke execute on function public._t100_holder(text) from public, anon, authenticated;

create or replace function public.t100_member(p_id text, p_token text)
returns boolean
language plpgsql security definer set search_path to 'public', 'extensions'
as $$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return false;
  end if;
  return _t100_holder(p_id) or exists (
    select 1 from customer_tags ct join tags tg on tg.id = ct.tag_id
     where ct.customer_id = p_id and lower(tg.slug) = 'saturday'
       and _ctag_active(ct.starts_at, ct.expires_at));
end $$;
revoke execute on function public.t100_member(text, text) from public;
grant  execute on function public.t100_member(text, text) to anon, authenticated;

-- ── 2. The switch ──────────────────────────────────────────────────────────────
insert into public.site_content (key, value) values
  ('t100.on', 'false'::jsonb),
  ('t100.at', '"2027-04-16T00:00:00+03:00"'::jsonb),
  ('t100.prices', '{}'::jsonb)
on conflict (key) do nothing;

create or replace function public._t100_on()
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select coalesce((select value = 'true'::jsonb from site_content where key = 't100.on'), false);
$$;
revoke execute on function public._t100_on() from public, anon, authenticated;

-- ── 3. The races ───────────────────────────────────────────────────────────────
alter table public.queue_entries drop constraint if exists queue_entries_tri_race_chk;
alter table public.queue_entries add constraint queue_entries_tri_race_chk
  check (tri_race is null or tri_race in ('oly', 'spr', 'oly_team', 'spr_team', 'champs', 'visitor',
                                           't100', 't100_relay', 'sprint', 'sprint_relay', 'run5k', 'run1k'));

alter table public.promo_codes drop constraint if exists promo_codes_ride_kind_known;
alter table public.promo_codes add constraint promo_codes_ride_kind_known
  check (ride_kind is null or ride_kind in ('jcc','saturday','petromin','swim','workshop','snd96','event','runher','vlap','arena','defe5k','blood','yoga','farm','ktri','paint','wed','ktbus','fri','t100r'));

do $do$
declare v text;
begin
  -- the booking stores the race of a T100 date
  select pg_get_functiondef('public.customer_create_booking'::regproc) into v;
  v := pg_temp._once(v,
    $a$and it->>'tri_race' in ('oly', 'spr', 'oly_team', 'spr_team', 'champs', 'visitor') then it->>'tri_race' end$a$,
    $b$and it->>'tri_race' in ('oly', 'spr', 'oly_team', 'spr_team', 'champs', 'visitor') then it->>'tri_race'
           when coalesce(s.ride_kind, '') = 't100r'   -- the T100 race (20261210120000)
                and it->>'tri_race' in ('t100', 't100_relay', 'sprint', 'sprint_relay', 'run5k', 'run1k') then it->>'tri_race' end$b$);
  execute v;

  -- the rider changes it: each kind's own races
  select pg_get_functiondef('public.customer_set_tri_race'::regproc) into v;
  v := pg_temp._once(v,
    $a$if v_r not in ('oly', 'spr', 'oly_team', 'spr_team', 'champs') then$a$,
    $b$if v_r not in ('oly', 'spr', 'oly_team', 'spr_team', 'champs', 't100', 't100_relay', 'sprint', 'sprint_relay', 'run5k', 'run1k') then$b$);
  v := pg_temp._once(v,
    $a$     and coalesce(s.ride_kind, '') = 'ktri'$a$,
    $b$     and ((coalesce(s.ride_kind, '') = 'ktri' and v_r in ('oly', 'spr', 'oly_team', 'spr_team', 'champs'))
          or (coalesce(s.ride_kind, '') = 't100r' and v_r in ('t100', 't100_relay', 'sprint', 'sprint_relay', 'run5k', 'run1k')))   -- 20261210120000$b$);
  execute v;

  -- one place per person, and no booking of a rider's own while the switch is off
  select pg_get_functiondef('public._ktri_entry_guard'::regproc) into v;
  v := pg_temp._once(v,
    $a$coalesce(s.ride_kind, '') <> 'ktri'$a$,
    $b$coalesce(s.ride_kind, '') not in ('ktri', 't100r')$b$);
  v := pg_temp._once(v,
    $a$    new.tri_team := null;$a$,
    $b$    if s.ride_kind = 't100r' and not _t100_on() then   -- the T100 race waits for staff's switch (20261210120000)
      raise exception 'T100 registration is not open yet.' using detail = 'T100_OFF';
    end if;
    new.tri_team := null;$b$);
  execute v;

  -- a T100 tag holder comes onto a T100 date without the Community tag
  select pg_get_functiondef('public._community_booking_gate'::regproc) into v;
  v := pg_temp._once(v,
    $a$     and not (coalesce(s.ride_kind, '') = 'vlap' and _vlap_holder(new.customer_id))$a$,
    $b$     and not (coalesce(s.ride_kind, '') = 'vlap' and _vlap_holder(new.customer_id))
     and not (coalesce(s.ride_kind, '') = 't100r' and _t100_holder(new.customer_id))   -- 20261210120000$b$);
  execute v;

  -- its name where a session is named
  select pg_get_functiondef('public._vol_sess_name'::regproc) into v;
  v := pg_temp._once(v,
    $a$when 'ktri' then 'KAUST Triathlon'$a$,
    $b$when 't100r' then 'Saudi Arabia T100' /* 20261210120000 */
                              when 'ktri' then 'KAUST Triathlon'$b$);
  execute v;
end $do$;

-- ── 4. The kind beside 'ktri' in every list ────────────────────────────────────
-- _updates_key is restated whole (its live text, 2026-12-09, with t100r): tests/updates-list.spec.ts reads the list of
-- bike-free kinds from the newest file that restates it.
create or replace function public._updates_key(p_key text, p_session text)
returns text
language sql stable security definer set search_path to 'public'
as $$
  select case when _session_kind(p_session) in ('swim', 'workshop', 'event', 'runher', 'vlap', 'arena', 'defe5k', 'blood', 'yoga', 'farm', 'ktri', 't100r', 'paint', 'ktbus')
              then p_key || '_s' else p_key end;
$$;
revoke all on function public._updates_key(text, text) from public, anon, authenticated;

do $do$
declare
  names text[] := array['_comm_no_carbon', '_lr_board2', '_lr_rides', '_session_kind', '_svc_out_for', '_tag_house',
                        '_updates_key', '_vol_sess_name', 'booking_late', 'calendar_feed', 'customer_set_race_reg',
                        'staff_record_waiver', 'xp_kind_ratings'];
  n text; r record; v text; w text; hit int;
begin
  foreach n in array names loop
    hit := 0;
    for r in select p.oid from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
              where ns.nspname = 'public' and p.proname = n and p.prokind = 'f' loop
      hit := hit + 1;
      v := pg_get_functiondef(r.oid);
      w := regexp_replace(v, $re$'ktri'(?!\s*,\s*'t100r')(\s*[,)\]])$re$, $rp$'ktri', 't100r'\1$rp$, 'g');
      if w <> v then execute w; end if;
      if position($s$'ktri', 't100r'$s$ in pg_get_functiondef(r.oid)) = 0 then
        raise exception 'no kind list was found in %', n;
      end if;
    end loop;
    if hit = 0 then raise exception 'function % is missing', n; end if;
  end loop;
end $do$;

insert into public.push_words (key, lang, title, body) values
  ('kind:t100r', 'en', 'Saudi Arabia T100', ''),
  ('kind:t100r', 'ar', 'T100 السعودية', ''),
  ('kind:t100r', 'fr', 'T100 Arabie saoudite', ''),
  ('kind:t100r', 'es', 'T100 Arabia Saudita', ''),
  ('kind:t100r', 'pt', 'T100 Arábia Saudita', ''),
  ('kind:t100r', 'ur', 'سعودی عرب T100', ''),
  ('kind:t100r', 'hi', 'सऊदी अरब T100', ''),
  ('kind:t100r', 'tl', 'Saudi Arabia T100', ''),
  ('kind:t100r', 'ne', 'साउदी अरब T100', ''),
  ('kind:t100r', 'bn', 'সৌদি আরব T100', ''),
  ('kind:t100r', 'ms', 'T100 Arab Saudi', '')
on conflict (key, lang) do update set title = excluded.title, body = excluded.body;

-- ── 5. The T100 Finisher badge's words (the medals are redrawn in the app) ────────
update public.badges
   set description = 'Finished the 100km Triathlon at the Saudi Arabia T100 in Jeddah',
       description_ar = 'أنهيت ترايثلون 100 كم في T100 السعودية بجدة'
 where id = 'bd_t100';

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
declare f text;
begin
  foreach f in array array['_t100_holder(text)', '_t100_on()', '_session_kind(text)', '_vol_sess_name(text)'] loop
    if has_function_privilege('anon', ('public.' || f)::regprocedure, 'execute') then
      raise exception 'an internal function is executable by a client: %', f;
    end if;
  end loop;
  if not has_function_privilege('anon', 'public.t100_member(text, text)', 'execute') then
    raise exception 't100_member is not callable by the app';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
              where ns.nspname = 'public'
                and p.proname in ('_t100_holder', '_t100_on', 't100_member', 'customer_create_booking', 'customer_set_tri_race',
                                  '_ktri_entry_guard', '_community_booking_gate')
                and (not p.prosecdef or p.proconfig is null)) then
    raise exception 'a definer function lost SECURITY DEFINER or its search_path';
  end if;
  if not exists (select 1 from public.tags where id = 'tag_t100' and locked and not auto_grant) then
    raise exception 'the T100 tag is missing or not locked';
  end if;
  if public._t100_on() and not exists (select 1 from public.site_content where key = 't100.on' and value = 'true'::jsonb) then
    raise exception 'the T100 switch reads on without its row';
  end if;
  if (select count(*) from public.push_words where key = 'kind:t100r') <> 11 then
    raise exception 'the kind:t100r push words are not all there';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261210120000', 't100_race')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;

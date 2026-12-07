-- ============================================================================
-- Surveys (the user, 2026-12-07: "create a new survey section in the staff website to ask customers and all accounts
-- to fill them ... i want it to be featured the same way the new collection is featured and show a skippable pop up
-- the first time it shows for the customers, the survey i am gonna give you is going to include 2 different versions
-- one for community members and the other for the rest, i want you to visualize the results as much as possible and
-- make me able to edit and customize and control the survey and its settings as much as possible").
--
-- A general survey engine: staff write a survey (its questions in one or two versions, its words, its settings), open
-- it and may feature it; a rider answers the version their account gets (an active Community tag = member), once.
-- Nothing is seeded: no survey exists until staff make one.
--
--  1. surveys            a survey: status, featured (one at a time), dates, audience, split, def, settings.
--                        Staff with the Surveys section read it and, with its edit right, write it (RLS).
--  2. survey_responses   one row per survey and account: the version, partial | done, the answers, who they were then
--                        (seg), the Privacy Notice they answered under. Nobody reads or writes it directly.
--  3. survey_reach       who saw the card, got the pop-up, skipped it, opened the page. Nobody directly.
--  4. survey_public()                                    anon: the featured live survey's card (no questions), or the
--                                                        newest closed survey's result note ("You said, we did").
--  5. customer_survey_mine(p_id, p_token)                where this account stands on that survey.
--     customer_survey(p_id, p_token, p_survey)           the questionnaire of the account's version and its answers.
--     customer_survey_mark(p_id, p_token, p_survey, p_what)   seen | pop | skip | open.
--     customer_survey_save(p_id, p_token, p_survey, p_answers, p_done, p_lang, p_secs, p_notice)
--  6. staff_survey_list(), staff_survey_results(p_survey), staff_survey_response_delete(p_id),
--     staff_survey_clear(p_survey).
--  7. _survey_purge(), daily (pg_cron mm-survey-purge): answers and reach go 3 years after they were last touched.
--     The Privacy Notice says so: keep the two together.
--  8. staff_set_access learns the section 'surveys'; _staff_role_mods gives it to admin, manager and owner.
--
-- Accounts: both tables reference customers(id) on delete cascade (as safety_feedback). Deleting an account archives it
-- (20261111200000), so its answers stay, and it leaves the "eligible" numbers. A merged account's answers stay under
-- its own id; the account it was merged into is told it has answered (state done), as _merch_tier counts merged tags.
--
-- Rollback:
--   select cron.unschedule(jobid) from cron.job where jobname = 'mm-survey-purge';
--   drop function if exists public._survey_purge(), public.staff_survey_clear(bigint),
--     public.staff_survey_response_delete(bigint), public.staff_survey_results(bigint), public.staff_survey_list(),
--     public.customer_survey_save(text, text, bigint, jsonb, boolean, text, integer, text),
--     public.customer_survey_mark(text, text, bigint, text), public.customer_survey(text, text, bigint),
--     public.customer_survey_mine(text, text), public.survey_public(), public._survey_resp(bigint, text),
--     public._survey_note(public.surveys), public._survey_pick(bigint), public._survey_shown(jsonb, jsonb), public._survey_est(jsonb),
--     public._survey_n(jsonb), public._survey_qs(public.surveys, text), public._survey_in(public.surveys, text),
--     public._survey_live(public.surveys), public._survey_version(text);
--   drop table if exists public.survey_reach, public.survey_responses, public.surveys;
--   drop function if exists public._surveys_touch();
--   (staff_set_access / _staff_role_mods: remove 'surveys' from their lists by hand; an extra id is harmless.)
--   delete from supabase_migrations.schema_migrations where version = '20261208100000';
-- Idempotent. Needs _cust_token_ok, _ctag_active, _staff_mod (20261121300000), _ask_who (20261113010000).
-- Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- A patch: an anchor to its new text (as 20261202120000). Run again, the new text is there and nothing changes.
create or replace function pg_temp._swap(def text, a text, b text) returns text language plpgsql as $f$
begin
  if b <> '' and position(b in def) > 0 then return def; end if;
  if position(a in def) = 0 then return def; end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor found more than once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;


/* -- 1. the surveys ------------------------------------------------------------------------------------------------ */
create table if not exists public.surveys (
  id         bigint generated always as identity primary key,
  status     text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  featured   boolean not null default false,
  opens_at   timestamptz,
  closes_at  timestamptz,
  audience   text not null default 'all' check (audience in ('all', 'members', 'others')),
  split      boolean not null default true,
  def        jsonb not null default '{}'::jsonb
             check (jsonb_typeof(def) = 'object' and octet_length(def::text) <= 200000),
  settings   jsonb not null default '{}'::jsonb
             check (jsonb_typeof(settings) = 'object' and octet_length(settings::text) <= 20000),
  created_by text check (created_by is null or char_length(created_by) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at  timestamptz
);
comment on table public.surveys is 'Surveys staff write: def {title,intro,thanks,outcome,card,pop,versions:{member,other:{questions}}} in en + ar, settings, one featured at a time; closed_at = when the status became closed (20261208100000).';
create index if not exists surveys_featured_idx on public.surveys (featured) where featured;

alter table public.surveys enable row level security;
revoke all on public.surveys from public, anon, authenticated;
grant select, insert, update, delete on public.surveys to authenticated;
drop policy if exists surveys_staff_read on public.surveys;
create policy surveys_staff_read on public.surveys for select to authenticated using ((select _staff_mod('surveys')));
drop policy if exists surveys_staff_insert on public.surveys;
create policy surveys_staff_insert on public.surveys for insert to authenticated
  with check ((select _staff_mod('surveys', true)));
drop policy if exists surveys_staff_update on public.surveys;
create policy surveys_staff_update on public.surveys for update to authenticated
  using ((select _staff_mod('surveys', true))) with check ((select _staff_mod('surveys', true)));
drop policy if exists surveys_staff_delete on public.surveys;
create policy surveys_staff_delete on public.surveys for delete to authenticated
  using ((select _staff_mod('surveys', true)));

-- Every write: updated_at is the server's (the editor saves over the updated_at it read), created_by is who made it,
-- closed_at follows the status, and a survey that becomes featured takes the mark off every other one.
create or replace function public._surveys_touch()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    if auth.uid() is not null then new.created_by := _ask_who(); end if;
    new.closed_at := case when new.status = 'closed' then now() end;
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    -- the mark taken off by another survey's save (the nested update below) is not an edit of this one
    if pg_trigger_depth() < 2 then new.updated_at := now(); else new.updated_at := old.updated_at; end if;
    if new.status = 'closed' and old.status <> 'closed' then new.closed_at := now();
    elsif new.status <> 'closed' then new.closed_at := null;
    else new.closed_at := old.closed_at;
    end if;
    -- a survey that told riders their answers arrive without their name keeps that promise once anyone has answered
    if coalesce((old.settings->>'anonymous') = 'true', false) and not coalesce((new.settings->>'anonymous') = 'true', false)
       and exists (select 1 from survey_responses r where r.survey_id = old.id) then
      new.settings := new.settings || '{"anonymous": true}'::jsonb;
    end if;
  end if;
  if new.featured and (tg_op = 'INSERT' or not old.featured) then
    update surveys set featured = false where featured and id is distinct from new.id;
  end if;
  return new;
end $function$;
revoke all on function public._surveys_touch() from public, anon, authenticated;
drop trigger if exists surveys_touch on public.surveys;
create trigger surveys_touch before insert or update on public.surveys
  for each row execute function public._surveys_touch();


/* -- 2. the answers -------------------------------------------------------------------------------------------------- */
create table if not exists public.survey_responses (
  id           bigint generated always as identity primary key,
  survey_id    bigint not null references public.surveys (id) on delete cascade,
  customer_id  text not null references public.customers (id) on delete cascade,
  version      text not null check (version in ('member', 'other')),
  status       text not null default 'partial' check (status in ('partial', 'done')),
  answers      jsonb not null default '{}'::jsonb
               check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 60000),
  seg          jsonb check (seg is null or jsonb_typeof(seg) = 'object'),
  lang         text check (lang is null or lang ~ '^[a-z]{2}$'),
  secs         integer check (secs is null or secs between 0 and 86400),
  notice_v     text check (notice_v is null or notice_v ~ '^\d{4}-\d{2}-\d{2}$'),
  consent_at   timestamptz not null default now(),
  started_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  submitted_at timestamptz,
  saves        integer not null default 0,
  saves_from   timestamptz not null default now(),
  unique (survey_id, customer_id)
);
comment on table public.survey_responses is 'One answer sheet per survey and account: answers {<question id>: value, <question id>:o: the Other text}, seg = who they were at the last save, notice_v = the Privacy Notice shown, consent_at = the first save, saves / saves_from = the hourly limit. Kept 3 years (20261208100000).';
create index if not exists survey_responses_customer_idx on public.survey_responses (customer_id);

alter table public.survey_responses enable row level security;
revoke all on public.survey_responses from public, anon, authenticated;

create table if not exists public.survey_reach (
  survey_id   bigint not null references public.surveys (id) on delete cascade,
  customer_id text not null references public.customers (id) on delete cascade,
  seen_at     timestamptz,
  pop_at      timestamptz,
  pop_n       integer not null default 0,
  skip_at     timestamptz,
  opened_at   timestamptz,
  primary key (survey_id, customer_id)
);
comment on table public.survey_reach is 'Per survey and account: first time the card was seen, the pop-up shown (pop_at the latest, pop_n how many times), skipped, the page opened. Signed-in riders only (20261208100000).';
create index if not exists survey_reach_customer_idx on public.survey_reach (customer_id);

alter table public.survey_reach enable row level security;
revoke all on public.survey_reach from public, anon, authenticated;


/* -- helpers ---------------------------------------------------------------------------------------------------------- */
-- The version an account answers: 'member' while it (or an account merged into it) holds an active Community tag.
create or replace function public._survey_version(p_id text)
 returns text
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select case when exists (
    select 1 from customer_tags ct join customers c on c.id = ct.customer_id
     where (c.id = p_id or c.merged_into = p_id) and ct.tag_id = 'tag_saturday'
       and _ctag_active(ct.starts_at, ct.expires_at)) then 'member' else 'other' end
$function$;
revoke all on function public._survey_version(text) from public, anon, authenticated;

-- Open now: the status and both dates.
create or replace function public._survey_live(s public.surveys)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select s.status = 'open' and (s.opens_at is null or s.opens_at <= now()) and (s.closes_at is null or s.closes_at > now())
$function$;
revoke all on function public._survey_live(public.surveys) from public, anon, authenticated;

-- Is that version in the survey's audience?
create or replace function public._survey_in(s public.surveys, p_version text)
 returns boolean
 language sql
 immutable
 security definer
 set search_path to 'public'
as $function$
  select s.audience = 'all' or (s.audience = 'members' and p_version = 'member') or (s.audience = 'others' and p_version = 'other')
$function$;
revoke all on function public._survey_in(public.surveys, text) from public, anon, authenticated;

-- The questions a version answers: its own list, or the one questionnaire (kept as 'other') when the survey is not split.
create or replace function public._survey_qs(s public.surveys, p_version text)
 returns jsonb
 language sql
 immutable
 security definer
 set search_path to 'public'
as $function$
  select case when jsonb_typeof(q) = 'array' then q else '[]'::jsonb end
    from (select s.def #> array['versions', case when s.split and p_version = 'member' then 'member' else 'other' end, 'questions'] as q) x
$function$;
revoke all on function public._survey_qs(public.surveys, text) from public, anon, authenticated;

-- How many of them take an answer (a note does not).
create or replace function public._survey_n(p_qs jsonb)
 returns integer
 language sql
 immutable
 security definer
 set search_path to 'public'
as $function$
  select count(*)::integer from jsonb_array_elements(p_qs) q
   where jsonb_typeof(q) = 'object' and coalesce(q->>'type', '') <> 'note' and coalesce(q->>'id', '') <> ''
$function$;
revoke all on function public._survey_n(jsonb) from public, anon, authenticated;

-- Minutes it takes: a minute per four questions answered by a tap, a minute per written one, one at least.
create or replace function public._survey_est(p_qs jsonb)
 returns integer
 language sql
 immutable
 security definer
 set search_path to 'public'
as $function$
  select greatest(1, ceil(count(*) filter (where q->>'type' not in ('text', 'long', 'note')) / 4.0
                          + count(*) filter (where q->>'type' in ('text', 'long')))::integer)
    from jsonb_array_elements(p_qs) q
   where jsonb_typeof(q) = 'object' and coalesce(q->>'id', '') <> ''
$function$;
revoke all on function public._survey_est(jsonb) from public, anon, authenticated;

-- Is a question shown, given the answers so far? show_if {q, any:[ids]} | {q, gte:n} | {q, lte:n} (all that are
-- written must hold). A question whose show_if names an unanswered question is not shown.
create or replace function public._survey_shown(p_q jsonb, p_ans jsonb)
 returns boolean
 language plpgsql
 immutable
 security definer
 set search_path to 'public'
as $function$
declare
  si jsonb := p_q->'show_if';
  a jsonb;
begin
  if si is null or jsonb_typeof(si) <> 'object' or coalesce(si->>'q', '') = '' then return true; end if;
  a := p_ans->(si->>'q');
  if a is null or jsonb_typeof(a) = 'null' then return false; end if;
  if jsonb_typeof(si->'any') = 'array' then
    if jsonb_typeof(a) = 'string' then
      if not (si->'any') ? (a #>> '{}') then return false; end if;
    elsif jsonb_typeof(a) = 'array' then
      if not exists (select 1 from jsonb_array_elements_text(a) x where (si->'any') ? x) then return false; end if;
    else
      return false;
    end if;
  end if;
  if jsonb_typeof(si->'gte') = 'number' then
    if jsonb_typeof(a) <> 'number' or (a #>> '{}')::numeric < (si->>'gte')::numeric then return false; end if;
  end if;
  if jsonb_typeof(si->'lte') = 'number' then
    if jsonb_typeof(a) <> 'number' or (a #>> '{}')::numeric > (si->>'lte')::numeric then return false; end if;
  end if;
  return true;
end $function$;
revoke all on function public._survey_shown(jsonb, jsonb) from public, anon, authenticated;

-- The survey the home shows: the newest featured one that is open now.
create or replace function public._survey_pick(p_survey bigint default null)
 returns public.surveys
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select s from surveys s
   where case when p_survey is null then s.featured and _survey_live(s) else s.id = p_survey end
   order by s.opens_at desc nulls last, s.id desc
   limit 1
$function$;
revoke all on function public._survey_pick(bigint) from public, anon, authenticated;

-- A closed survey's result note is shown ("You said, we did"): staff switched it on, wrote it, and it closed less
-- than 30 days ago. The time it closed: the status set to closed, or its closing date passing.
create or replace function public._survey_note(s public.surveys)
 returns boolean
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select coalesce((s.settings->>'outcome_card') = 'true', false)
     and btrim(coalesce(s.def #>> '{outcome,en}', '') || coalesce(s.def #>> '{outcome,ar}', '')) <> ''
     and s.status in ('open', 'closed') and not _survey_live(s)
     and (s.opens_at is null or s.opens_at <= now())
     and coalesce(s.closed_at, s.closes_at) > now() - interval '30 days'
     and coalesce(s.closed_at, s.closes_at) <= now()
$function$;
revoke all on function public._survey_note(public.surveys) from public, anon, authenticated;

-- The account's answer sheet on a survey: its own, else one of an account merged into it (a sent one first).
create or replace function public._survey_resp(p_survey bigint, p_id text)
 returns public.survey_responses
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  select r from survey_responses r join customers c on c.id = r.customer_id
   where r.survey_id = p_survey and (c.id = p_id or c.merged_into = p_id)
   order by (r.customer_id = p_id) desc, (r.status = 'done') desc, r.id
   limit 1
$function$;
revoke all on function public._survey_resp(bigint, text) from public, anon, authenticated;


/* -- 4. the card for anyone ------------------------------------------------------------------------------------------- */
-- The featured live survey: its words and what the card and pop-up need; never a question. When none is live, the
-- newest closed survey whose result note is on: {id, closed:true, title, card, outcome, audience, signed_out, accent}.
create or replace function public.survey_public()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare
  s surveys;
  qm jsonb;
  qo jsonb;
  st jsonb;
begin
  s := _survey_pick(null);
  if s.id is not null then
    qm := _survey_qs(s, 'member');
    qo := _survey_qs(s, 'other');
    st := s.settings;
    return jsonb_build_object(
      'id', s.id, 'title', s.def->'title', 'card', s.def->'card', 'pop', s.def->'pop',
      'est_min', case when (st->>'est_min') ~ '^[0-9]{1,3}$' and (st->>'est_min')::integer > 0 then (st->>'est_min')::integer end,
      'est_member', _survey_est(qm), 'est_other', _survey_est(qo),
      'n_member', _survey_n(qm), 'n_other', _survey_n(qo),
      'closes_at', s.closes_at, 'audience', s.audience, 'split', s.split,
      'popup', coalesce((st->>'popup') <> 'false', true),
      'pop_again_days', case when (st->>'pop_again_days') ~ '^[0-9]{1,3}$' then (st->>'pop_again_days')::integer else 0 end,
      'pop_when', case when st->>'pop_when' = 'after_booking' then 'after_booking' else 'home' end,
      'signed_out', coalesce((st->>'signed_out') <> 'false', true),
      'card_after', coalesce((st->>'card_after') = 'true', false),
      'accent', st->'accent');
  end if;
  select x.* into s from surveys x where _survey_note(x)
   order by coalesce(x.closed_at, x.closes_at) desc, x.id desc limit 1;
  if s.id is null then return null; end if;
  return jsonb_build_object(
    'id', s.id, 'closed', true, 'title', s.def->'title', 'card', s.def->'card', 'outcome', s.def->'outcome',
    'audience', s.audience, 'signed_out', coalesce((s.settings->>'signed_out') <> 'false', true),
    'accent', s.settings->'accent');
end $function$;
revoke all on function public.survey_public() from public;
grant execute on function public.survey_public() to anon, authenticated;


/* -- 5. a signed-in rider ---------------------------------------------------------------------------------------------- */
-- Where the account stands on the survey survey_public() names (the live featured one, else the closed one with a note).
create or replace function public.customer_survey_mine(p_id text, p_token text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare
  s surveys;
  r survey_responses;
  h survey_reach;
  v_ver text;
  v_closed boolean := false;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'signin');
  end if;
  s := _survey_pick(null);
  if s.id is null then
    select x.* into s from surveys x where _survey_note(x)
     order by coalesce(x.closed_at, x.closes_at) desc, x.id desc limit 1;
    v_closed := true;
  end if;
  if s.id is null then return jsonb_build_object('ok', true, 'id', null); end if;
  v_ver := _survey_version(p_id);
  r := _survey_resp(s.id, p_id);
  select * into h from survey_reach where survey_id = s.id and customer_id = p_id;
  return jsonb_build_object('ok', true, 'id', s.id,
    'state', case when r.id is null then 'new' else r.status end,
    'eligible', _survey_in(s, v_ver), 'version', v_ver,
    'allow_edit', coalesce((s.settings->>'allow_edit') = 'true', false),
    'closed', v_closed,
    'pop_n', coalesce(h.pop_n, 0), 'pop_at', h.pop_at);
end $function$;
revoke all on function public.customer_survey_mine(text, text) from public;
grant execute on function public.customer_survey_mine(text, text) to anon, authenticated;

-- The questionnaire of the account's version, with what it has answered. p_survey null = the featured one; an open
-- survey that is not featured is reached by its id (a link). Errors: signin, none (no such survey, or a draft),
-- closed (with the title and, when its result note is on, outcome), audience.
create or replace function public.customer_survey(p_id text, p_token text, p_survey bigint default null)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare
  s surveys;
  r survey_responses;
  st jsonb;
  qs jsonb;
  v_ver text;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'signin');
  end if;
  s := _survey_pick(p_survey);
  if s.id is null or s.status = 'draft' then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  if not _survey_live(s) then
    return jsonb_build_object('ok', false, 'error', 'closed', 'id', s.id, 'title', s.def->'title',
      'outcome', case when _survey_note(s) then s.def->'outcome' end);
  end if;
  v_ver := _survey_version(p_id);
  if not _survey_in(s, v_ver) then return jsonb_build_object('ok', false, 'error', 'audience'); end if;
  st := s.settings;
  qs := _survey_qs(s, v_ver);
  r := _survey_resp(s.id, p_id);
  return jsonb_build_object('ok', true,
    'survey', jsonb_build_object('id', s.id, 'title', s.def->'title', 'intro', s.def->'intro', 'thanks', s.def->'thanks',
      'questions', qs,
      'settings', jsonb_build_object(
        'layout', case when st->>'layout' = 'page' then 'page' else 'steps' end,
        'progress', case when st->>'progress' in ('bar', 'off') then st->>'progress'
                         when st->>'progress' = 'false' then 'off' else 'count' end,
        'back', coalesce((st->>'back') <> 'false', true),
        'est_min', case when (st->>'est_min') ~ '^[0-9]{1,3}$' and (st->>'est_min')::integer > 0
                        then (st->>'est_min')::integer else _survey_est(qs) end,
        'anonymous', coalesce((st->>'anonymous') = 'true', false),
        'allow_edit', coalesce((st->>'allow_edit') = 'true', false),
        'autosave', coalesce((st->>'autosave') <> 'false', true))),
    'version', v_ver,
    'state', case when r.id is null then 'new' else r.status end,
    'answers', coalesce(r.answers, '{}'::jsonb),
    'closes_at', s.closes_at);
end $function$;
revoke all on function public.customer_survey(text, text, bigint) from public;
grant execute on function public.customer_survey(text, text, bigint) to anon, authenticated;

-- The card was seen, the pop-up shown or skipped, the page opened. The first time of each is kept (pop_at is the
-- latest showing and pop_n counts them, for "once more after n days"). Never an error the page shows.
create or replace function public.customer_survey_mark(p_id text, p_token text, p_survey bigint, p_what text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  s surveys;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false); end if;
  if p_what is null or p_what not in ('seen', 'pop', 'skip', 'open') then return jsonb_build_object('ok', false); end if;
  select * into s from surveys where id = p_survey;
  if s.id is null or not _survey_live(s) then return jsonb_build_object('ok', false); end if;
  insert into survey_reach (survey_id, customer_id, seen_at, pop_at, pop_n, skip_at, opened_at)
  values (s.id, p_id, now(),
          case when p_what = 'pop' then now() end, case when p_what = 'pop' then 1 else 0 end,
          case when p_what = 'skip' then now() end, case when p_what = 'open' then now() end)
  on conflict (survey_id, customer_id) do update set
    pop_n = case when p_what = 'pop' and survey_reach.pop_n < 9
                  and (survey_reach.pop_at is null or survey_reach.pop_at < now() - interval '1 hour')
                 then survey_reach.pop_n + 1 else survey_reach.pop_n end,
    pop_at = case when p_what = 'pop' and (survey_reach.pop_at is null or survey_reach.pop_at < now() - interval '1 hour')
                  then now() else survey_reach.pop_at end,
    skip_at = coalesce(survey_reach.skip_at, case when p_what = 'skip' then now() end),
    opened_at = coalesce(survey_reach.opened_at, case when p_what = 'open' then now() end);
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.customer_survey_mark(text, text, bigint, text) from public;
grant execute on function public.customer_survey_mark(text, text, bigint, text) to anon, authenticated;

-- Keep (p_done false) or send (p_done true) the account's answers. p_answers is the whole sheet each time:
--   single | dropdown: an option id, 'other' (the question allows Other) or 'pnts' (it allows Prefer not to say);
--   yesno: 'yes' | 'no' (or 'pnts'); multi: [ids] (no more than max; 'pnts' only alone); rank: [option ids in order];
--   scale (min..max inside 0..10, 1..5 when unset) | nps (0..10) | stars (1..5): a whole number; number: a number
--   (min/max when the question sets them); text (200 at most) | long (2000 at most): a string;
--   '<question id>:o': the Other text (200), kept only beside an 'other' pick.
-- Only the keys of the account's version's questions are kept; a question its show_if hides loses its answer.
-- Errors: signin, none, closed, audience, done (sent already and the survey does not allow edits), invalid (with q,
-- the question id; no q = the sheet itself), required (with q; only on p_done), rate (60 saves an hour).
-- A sent sheet of a survey that allows edits is changed only by another send (a partial save answers state done and
-- writes nothing); with settings.autosave false a partial save writes nothing either.
create or replace function public.customer_survey_save(p_id text, p_token text, p_survey bigint, p_answers jsonb,
  p_done boolean default false, p_lang text default null, p_secs integer default null, p_notice text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  s surveys;
  r survey_responses;
  c customers;
  st jsonb;
  qs jsonb;
  q jsonb;
  a jsonb;
  o jsonb;
  ids text[];
  picks text[];
  v_ver text;
  v_id text;
  v_type text;
  v_txt text;
  v_num numeric;
  v_lo numeric;
  v_hi numeric;
  v_max integer;
  v_out jsonb := '{}'::jsonb;
  v_done boolean := coalesce(p_done, false);
  v_edit boolean;
  v_age integer;
  v_seg jsonb;
  v_lang text := case when lower(coalesce(p_lang, '')) in ('en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms')
                      then lower(p_lang) end;
  v_secs integer := case when p_secs is null then null else least(greatest(p_secs, 0), 86400) end;
  v_notice text := case when coalesce(p_notice, '') ~ '^\d{4}-\d{2}-\d{2}$' then p_notice end;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'signin');
  end if;
  select * into s from surveys where id = p_survey;
  if s.id is null or s.status = 'draft' then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  if not _survey_live(s) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  v_ver := _survey_version(p_id);
  if not _survey_in(s, v_ver) then return jsonb_build_object('ok', false, 'error', 'audience'); end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or octet_length(p_answers::text) > 60000 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  st := s.settings;
  v_edit := coalesce((st->>'allow_edit') = 'true', false);

  -- a sheet an account merged into this one sent counts as this person's
  r := _survey_resp(s.id, p_id);
  if r.id is not null and r.status = 'done' then
    if not v_edit or r.customer_id <> p_id then return jsonb_build_object('ok', false, 'error', 'done'); end if;
    if not v_done then return jsonb_build_object('ok', true, 'state', 'done'); end if;
  end if;
  if not v_done and (st->>'autosave') = 'false' then
    return jsonb_build_object('ok', true, 'state', case when r.id is null then 'new' else r.status end);
  end if;
  select * into r from survey_responses where survey_id = s.id and customer_id = p_id for update;
  if r.id is not null then
    if r.saves_from > now() - interval '1 hour' and r.saves >= 60 then
      return jsonb_build_object('ok', false, 'error', 'rate');
    end if;
  end if;

  qs := _survey_qs(s, v_ver);
  for q in select e from jsonb_array_elements(qs) with ordinality as t(e, n) order by n loop
    if jsonb_typeof(q) <> 'object' then continue; end if;
    v_id := coalesce(q->>'id', '');
    v_type := coalesce(q->>'type', '');
    if v_id = '' or v_type = 'note' then continue; end if;
    a := p_answers->v_id;
    if a is null or jsonb_typeof(a) = 'null' then continue; end if;
    if not _survey_shown(q, v_out) then continue; end if;   -- hidden by an earlier answer: not kept
    ids := array(select e->>'id' from jsonb_array_elements(case when jsonb_typeof(q->'options') = 'array' then q->'options' else '[]'::jsonb end) e
                  where coalesce(e->>'id', '') <> '' and e->>'id' not in ('other', 'pnts'));

    if v_type in ('single', 'dropdown', 'yesno') then
      if jsonb_typeof(a) <> 'string' then return jsonb_build_object('ok', false, 'error', 'invalid', 'q', v_id); end if;
      v_txt := a #>> '{}';
      if v_txt = '' then continue; end if;
      if not ((v_type = 'yesno' and v_txt in ('yes', 'no'))
              or (v_type <> 'yesno' and v_txt = any(ids))
              or (v_type <> 'yesno' and v_txt = 'other' and (q->>'other') = 'true')
              or (v_txt = 'pnts' and (q->>'pnts') = 'true')) then
        return jsonb_build_object('ok', false, 'error', 'invalid', 'q', v_id);
      end if;
      v_out := v_out || jsonb_build_object(v_id, v_txt);
      picks := array[v_txt];

    elsif v_type in ('multi', 'rank') then
      if jsonb_typeof(a) <> 'array' or jsonb_array_length(a) > 60
         or exists (select 1 from jsonb_array_elements(a) e where jsonb_typeof(e) <> 'string') then
        return jsonb_build_object('ok', false, 'error', 'invalid', 'q', v_id);
      end if;
      picks := array(select e from jsonb_array_elements_text(a) with ordinality as t(e, n) order by n);
      if cardinality(picks) = 0 then continue; end if;
      v_max := case when (q->>'max') ~ '^[0-9]{1,2}$' and (q->>'max')::integer > 0 then (q->>'max')::integer end;
      if (select count(distinct e) from unnest(picks) e) <> cardinality(picks)
         or exists (select 1 from unnest(picks) e
                     where not (e = any(ids)
                                or (v_type = 'multi' and e = 'other' and (q->>'other') = 'true')
                                or (v_type = 'multi' and e = 'pnts' and (q->>'pnts') = 'true')))
         or ('pnts' = any(picks) and cardinality(picks) > 1)
         or (v_max is not null and cardinality(picks) > v_max) then
        return jsonb_build_object('ok', false, 'error', 'invalid', 'q', v_id);
      end if;
      v_out := v_out || jsonb_build_object(v_id, to_jsonb(picks));

    elsif v_type in ('scale', 'nps', 'stars', 'number') then
      if jsonb_typeof(a) <> 'number' then return jsonb_build_object('ok', false, 'error', 'invalid', 'q', v_id); end if;
      v_num := (a #>> '{}')::numeric;
      if v_type = 'nps' then v_lo := 0; v_hi := 10;
      elsif v_type = 'stars' then v_lo := 1; v_hi := 5;
      elsif v_type = 'scale' then
        v_lo := case when jsonb_typeof(q->'min') = 'number' then greatest(0, least(10, (q->>'min')::numeric)) else 1 end;
        v_hi := case when jsonb_typeof(q->'max') = 'number' then greatest(0, least(10, (q->>'max')::numeric)) else 5 end;
      else
        v_lo := case when jsonb_typeof(q->'min') = 'number' then (q->>'min')::numeric else -1000000000 end;
        v_hi := case when jsonb_typeof(q->'max') = 'number' then (q->>'max')::numeric else 1000000000 end;
      end if;
      if v_num < v_lo or v_num > v_hi or (v_type <> 'number' and v_num <> trunc(v_num)) then
        return jsonb_build_object('ok', false, 'error', 'invalid', 'q', v_id);
      end if;
      v_out := v_out || jsonb_build_object(v_id, v_num);
      picks := '{}';

    elsif v_type in ('text', 'long') then
      if jsonb_typeof(a) <> 'string' then return jsonb_build_object('ok', false, 'error', 'invalid', 'q', v_id); end if;
      v_txt := btrim(regexp_replace(a #>> '{}', '[\x01-\x08\x0b\x0c\x0e-\x1f]', '', 'g'));
      if v_txt = '' then continue; end if;
      v_max := case when v_type = 'text' then 200 else 2000 end;
      if (q->>'maxlen') ~ '^[0-9]{1,4}$' and (q->>'maxlen')::integer between 1 and v_max then v_max := (q->>'maxlen')::integer; end if;
      if char_length(v_txt) > v_max then return jsonb_build_object('ok', false, 'error', 'invalid', 'q', v_id); end if;
      v_out := v_out || jsonb_build_object(v_id, v_txt);
      picks := '{}';

    else
      continue;   -- a type this function does not know: its answer is not kept
    end if;

    -- the Other text, beside an 'other' pick only
    if 'other' = any(picks) then
      o := p_answers->(v_id || ':o');
      if o is not null and jsonb_typeof(o) <> 'null' then
        if jsonb_typeof(o) <> 'string' then return jsonb_build_object('ok', false, 'error', 'invalid', 'q', v_id); end if;
        v_txt := btrim(regexp_replace(o #>> '{}', '[\x01-\x1f]', ' ', 'g'));
        if char_length(v_txt) > 200 then return jsonb_build_object('ok', false, 'error', 'invalid', 'q', v_id); end if;
        if v_txt <> '' then v_out := v_out || jsonb_build_object(v_id || ':o', v_txt); end if;
      end if;
    end if;
  end loop;

  if v_done then
    for q in select e from jsonb_array_elements(qs) with ordinality as t(e, n) order by n loop
      if jsonb_typeof(q) <> 'object' or coalesce(q->>'id', '') = '' or coalesce(q->>'type', '') = 'note' then continue; end if;
      if (q->>'required') = 'true' and _survey_shown(q, v_out) and not v_out ? (q->>'id') then
        return jsonb_build_object('ok', false, 'error', 'required', 'q', q->>'id');
      end if;
    end loop;
  end if;

  -- who they are now (the results cut by it; never a name)
  select * into c from customers where id = p_id;
  v_age := case when c.birth_date is not null then extract(year from age((now() at time zone 'Asia/Riyadh')::date, c.birth_date::date))::integer end;
  v_seg := jsonb_build_object(
    'g', nullif(c.gender, ''), 'nat', nullif(c.nationality, ''),
    'age', case when v_age is null or v_age < 0 or v_age > 120 then null
                when v_age < 18 then '<18' when v_age < 25 then '18-24' when v_age < 35 then '25-34'
                when v_age < 45 then '35-44' when v_age < 55 then '45-54' else '55+' end,
    'member', v_ver = 'member',
    'since', case when c.created_at::text ~ '^\d{4}' then left(c.created_at::text, 4)::integer end);

  if r.id is null then
    insert into survey_responses (survey_id, customer_id, version, status, answers, seg, lang, secs, notice_v, submitted_at, saves)
    values (s.id, p_id, v_ver, case when v_done then 'done' else 'partial' end, v_out, v_seg, v_lang, v_secs, v_notice,
            case when v_done then now() end, 1);
  else
    update survey_responses set
      version = v_ver, status = case when v_done then 'done' else 'partial' end, answers = v_out, seg = v_seg,
      lang = coalesce(v_lang, lang), secs = coalesce(v_secs, secs), notice_v = coalesce(v_notice, notice_v),
      updated_at = now(), submitted_at = case when v_done then now() else submitted_at end,
      saves = case when saves_from > now() - interval '1 hour' then saves + 1 else 1 end,
      saves_from = case when saves_from > now() - interval '1 hour' then saves_from else now() end
    where id = r.id;
  end if;
  return jsonb_build_object('ok', true, 'state', case when v_done then 'done' else 'partial' end);
end $function$;
revoke all on function public.customer_survey_save(text, text, bigint, jsonb, boolean, text, integer, text) from public;
grant execute on function public.customer_survey_save(text, text, bigint, jsonb, boolean, text, integer, text) to anon, authenticated;


/* -- 6. staff ------------------------------------------------------------------------------------------------------------ */
-- Every survey, newest first, with its numbers.
create or replace function public.staff_survey_list()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
begin
  if not _staff_mod('surveys') then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(s) || jsonb_build_object(
             'live', _survey_live(s),
             'n_done', coalesce(r.n_done, 0), 'n_partial', coalesce(r.n_partial, 0),
             'n_member_done', coalesce(r.n_member_done, 0), 'n_other_done', coalesce(r.n_other_done, 0),
             'last_at', r.last_at, 'days', coalesce(r.days, '{}'::jsonb),
             'n_seen', coalesce(h.n_seen, 0), 'n_opened', coalesce(h.n_opened, 0))
             order by s.created_at desc, s.id desc)
      from surveys s
      left join lateral (
        select count(*) filter (where x.status = 'done') as n_done,
               count(*) filter (where x.status = 'partial') as n_partial,
               count(*) filter (where x.status = 'done' and x.version = 'member') as n_member_done,
               count(*) filter (where x.status = 'done' and x.version = 'other') as n_other_done,
               max(coalesce(x.submitted_at, x.updated_at)) as last_at,
               (select jsonb_object_agg(d.day, d.n)
                  from (select to_char(y.submitted_at at time zone 'Asia/Riyadh', 'YYYY-MM-DD') as day, count(*) as n
                          from survey_responses y
                         where y.survey_id = s.id and y.status = 'done' and y.submitted_at is not null
                         group by 1) d) as days
          from survey_responses x where x.survey_id = s.id) r on true
      left join lateral (
        select count(*) filter (where x.seen_at is not null) as n_seen,
               count(*) filter (where x.opened_at is not null) as n_opened
          from survey_reach x where x.survey_id = s.id) h on true), '[]'::jsonb);
end $function$;
revoke all on function public.staff_survey_list() from public, anon;
grant execute on function public.staff_survey_list() to authenticated;

-- One survey's answers. customer_id, name and phone are null on every row of an anonymous survey.
create or replace function public.staff_survey_results(p_survey bigint)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare
  s surveys;
  v_anon boolean;
  v_m integer;
  v_o integer;
begin
  if not _staff_mod('surveys') then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  select * into s from surveys where id = p_survey;
  if s.id is null then return null; end if;
  v_anon := coalesce((s.settings->>'anonymous') = 'true', false);
  select count(*) filter (where m), count(*) filter (where not m) into v_m, v_o
    from (select _survey_version(c.id) = 'member' as m from customers c
           where c.archived_at is null and c.merged_into is null) x;
  return jsonb_build_object(
    'survey', to_jsonb(s) || jsonb_build_object('live', _survey_live(s)),
    'responses', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'version', r.version, 'status', r.status, 'answers', r.answers,
               'seg', r.seg, 'lang', r.lang, 'secs', r.secs, 'started_at', r.started_at, 'updated_at', r.updated_at,
               'submitted_at', r.submitted_at, 'notice_v', r.notice_v,
               'customer_id', case when v_anon then null else r.customer_id end,
               'name', case when v_anon then null else c.name end,
               'phone', case when v_anon then null else c.phone end)
               order by coalesce(r.submitted_at, r.updated_at) desc, r.id desc)
        from survey_responses r left join customers c on c.id = r.customer_id
       where r.survey_id = s.id), '[]'::jsonb),
    'reach', (select jsonb_build_object(
                'seen', count(*) filter (where h.seen_at is not null),
                'pop', count(*) filter (where h.pop_at is not null),
                'skip', count(*) filter (where h.skip_at is not null),
                'opened', count(*) filter (where h.opened_at is not null),
                'pop_opened', count(*) filter (where h.pop_at is not null and h.opened_at is not null))
                from survey_reach h where h.survey_id = s.id),
    'eligible', jsonb_build_object('member', case when s.audience = 'others' then 0 else v_m end,
                                   'other', case when s.audience = 'members' then 0 else v_o end));
end $function$;
revoke all on function public.staff_survey_results(bigint) from public, anon;
grant execute on function public.staff_survey_results(bigint) to authenticated;

create or replace function public.staff_survey_response_delete(p_id bigint)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  n integer;
begin
  if not _staff_mod('surveys', true) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  delete from survey_responses where id = p_id;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  return jsonb_build_object('ok', true, 'n', n);
end $function$;
revoke all on function public.staff_survey_response_delete(bigint) from public, anon;
grant execute on function public.staff_survey_response_delete(bigint) to authenticated;

-- Every answer and every reach row of one survey (the survey itself stays).
create or replace function public.staff_survey_clear(p_survey bigint)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  n integer;
begin
  if not _staff_mod('surveys', true) then raise exception 'NOT_STAFF' using errcode = '42501'; end if;
  if not exists (select 1 from surveys where id = p_survey) then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  delete from survey_responses where survey_id = p_survey;
  get diagnostics n = row_count;
  delete from survey_reach where survey_id = p_survey;
  return jsonb_build_object('ok', true, 'n', n);
end $function$;
revoke all on function public.staff_survey_clear(bigint) from public, anon;
grant execute on function public.staff_survey_clear(bigint) to authenticated;


/* -- 7. kept 3 years (the Privacy Notice says so) ------------------------------------------------------------------------ */
create or replace function public._survey_purge()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  n integer;
begin
  delete from survey_responses where coalesce(submitted_at, updated_at) < now() - interval '3 years';
  get diagnostics n = row_count;
  delete from survey_reach h
   where greatest(h.seen_at, h.pop_at, h.skip_at, h.opened_at) < now() - interval '3 years';
  return n;
end $function$;
revoke all on function public._survey_purge() from public, anon, authenticated;

do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mm-survey-purge';
    perform cron.schedule('mm-survey-purge', '50 0 * * *', $j$select public._survey_purge()$j$);
  end if;
end $cron$;


/* -- 8. the section 'surveys' ---------------------------------------------------------------------------------------------- */
do $do$
declare v text;
begin
  v := pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure);
  if v !~ 'allowed text\[\] := array\[[^]]*''surveys''' then
    v := pg_temp._swap(v, 'allowed text[] := array[', 'allowed text[] := array[''surveys'',');
    execute v;
  end if;
  v := pg_get_functiondef('public._staff_role_mods(text)'::regprocedure);
  v := pg_temp._swap(v, $a$when 'admin' then array[$a$, $b$when 'admin' then array['surveys',$b$);
  v := pg_temp._swap(v, $a$when 'manager' then array[$a$, $b$when 'manager' then array['surveys',$b$);
  v := pg_temp._swap(v, $a$when 'owner' then array[$a$, $b$when 'owner' then array['surveys',$b$);
  execute v;
end $do$;


/* -- checks ---------------------------------------------------------------------------------------------------------------- */
do $chk$
declare f text;
begin
  foreach f in array array['public._surveys_touch()', 'public._survey_version(text)', 'public._survey_live(public.surveys)',
                           'public._survey_in(public.surveys,text)', 'public._survey_qs(public.surveys,text)',
                           'public._survey_n(jsonb)', 'public._survey_est(jsonb)', 'public._survey_shown(jsonb,jsonb)',
                           'public._survey_pick(bigint)', 'public._survey_note(public.surveys)',
                           'public._survey_resp(bigint,text)', 'public._survey_purge()',
                           'public.survey_public()', 'public.customer_survey_mine(text,text)',
                           'public.customer_survey(text,text,bigint)', 'public.customer_survey_mark(text,text,bigint,text)',
                           'public.customer_survey_save(text,text,bigint,jsonb,boolean,text,integer,text)',
                           'public.staff_survey_list()', 'public.staff_survey_results(bigint)',
                           'public.staff_survey_response_delete(bigint)', 'public.staff_survey_clear(bigint)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if f like 'public.\_%' and (has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute')) then
      raise exception '% is open to a client', f;
    end if;
    if f like 'public.staff\_%' and has_function_privilege('anon', f, 'execute') then raise exception '% is open to anon', f; end if;
    if (f like 'public.customer\_%' or f = 'public.survey_public()') and not has_function_privilege('anon', f, 'execute') then
      raise exception 'the booking app cannot reach %', f;
    end if;
  end loop;
  foreach f in array array['public.surveys', 'public.survey_responses', 'public.survey_reach'] loop
    if has_table_privilege('anon', f, 'select') or has_table_privilege('anon', f, 'insert')
       or has_table_privilege('anon', f, 'update') or has_table_privilege('anon', f, 'delete') then
      raise exception '% is open to anon', f;
    end if;
    if not (select relrowsecurity from pg_class where oid = f::regclass) then raise exception '% has no RLS', f; end if;
  end loop;
  foreach f in array array['public.survey_responses', 'public.survey_reach'] loop
    if has_table_privilege('authenticated', f, 'select') or has_table_privilege('authenticated', f, 'insert')
       or has_table_privilege('authenticated', f, 'update') or has_table_privilege('authenticated', f, 'delete') then
      raise exception '% is open past its functions', f;
    end if;
  end loop;
  if pg_get_functiondef('public.staff_set_access(uuid,text,text[],text[])'::regprocedure) !~ '''surveys''' then
    raise exception 'staff_set_access does not know the section surveys';
  end if;
  if not ('surveys' = any(_staff_role_mods('admin'))) or not ('surveys' = any(_staff_role_mods('manager')))
     or not ('surveys' = any(_staff_role_mods('owner'))) then
    raise exception '_staff_role_mods lacks surveys for admin, manager or owner';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261208100000', 'surveys')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read only; expect 3 tables with RLS, 21 functions, the purge timer, the ledger row, no survey, null):
-- select (select count(*) from pg_class where relname in ('surveys', 'survey_responses', 'survey_reach') and relrowsecurity) as tables_rls,
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
--          and (proname like '\_survey%' or proname like 'survey\_%' or proname like 'customer\_survey%' or proname like 'staff\_survey\_%')) as functions,
--        (select count(*) from cron.job where jobname = 'mm-survey-purge') as purge_timer,
--        (select name from supabase_migrations.schema_migrations where version = '20261208100000') as ledger,
--        (select count(*) from public.surveys) as surveys,
--        'surveys' = any(public._staff_role_mods('manager')) as manager_has_it,
--        public.survey_public() as card;

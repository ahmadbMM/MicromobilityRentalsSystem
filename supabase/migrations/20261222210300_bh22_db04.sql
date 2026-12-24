-- Full review 2026-12-22, package db04: the desk's bulk return, sign-up's email, Ask (results, changes, reactions,
-- quiz reveal, statistics) and the Community numbers / badge awards.
--
-- sql06-1   Return all with "Mark paid" wrote paid = true, pay_method = 'card' over a payment another desk had already
--           recorded (cash, wallet, transfer): the till no longer matched. _desk_return_one now writes the payment only
--           on a booking that is not paid yet; on one already paid it leaves the payment alone and answers
--           already_paid: true (as staff_checkin does since 20261119000300). A replayed call (the same op id) says
--           nothing new.
-- app47-1   NOTHING NEW: staff_close_out, staff_bulk_return, staff_bulk_checkin and the 5-argument staff_return already
--           ask Bookings' edit right since 20261119000300_bh18_db3 (patched in place there; the review read the older
--           text). The block below only checks it, and puts the same line in if a database lacks it.
-- sql06-4   customer_signup kept any text as the email. It now trims it and refuses (BAD_INPUT, detail 'email') one
--           longer than 254 characters or not shaped as an address (the same shape the app's own form and the profile
--           save ask), refuses a name over 120 characters (detail 'name'), and its duplicate test also reads
--           apple_email, as customer_exists does. An empty email is still allowed (desk walk-ins).
-- sql07-2   NOTHING HERE (needs the owner's price list): workshop_request keeps the visitor's price as the estimate.
--           The fix is in the app (the pay pop-up must not prefill a website job's estimate), see the package notes.
-- sql07-5   Results "after answering" were sent to anyone holding the page key. ask_page now signs the key it hands a
--           signed-in member with the account (key~account~signature, same 6 h buckets), ask_live reads it, and both
--           leave out the results of an open "after answering" question for a caller who has not answered it. The
--           screen key still gets everything. No argument changed; the app and the website pass the key as they got it.
--           An answer held for review did not move the page version, so ask_send now moves it for such a question
--           (the member's next poll brings the results).
-- sql07-1   ask_send deleted a changeable choice's old answer before checking the new one; a refused change left the
--           member with no answer. The old answer now goes only once the new one has passed every check.
-- sql07-6   ask_react took reactions on any question. It now refuses (closed) a page whose look does not turn
--           reactions on and a question not shown yet on a staff-paced page, and (throttled) more than 30 in a minute
--           from one account (ask_react_log, kept one hour). _ask_live sends reaction counts only when the page's
--           look turns them on.
-- sql07-8   staff_ask_stats counted the audience with one _ask_sees call per account, and the hours with 24 scans.
--           The audience is one query now (_ask_audience_n: the same rule as _ask_sees, written over the table) and
--           the hours one grouped query; the answer's shape is the same.
-- sql07-4   staff_ask_control 'open' left a revealed quiz question revealed: the answer was public while answers were
--           taken. Opening again hides the answer (reveal = false), and ask_send refuses a quiz question while its
--           answer is revealed.
-- sql07-3   Every member's app open ran the club-wide counts once per past month and per club goal (_hub_award from
--           hub_pulse). The club's part is the same for everyone, so it is kept for 10 minutes (hub_club_cache,
--           _hub_club_met, _hub_goal_club_n) and asked only for a month in which the member rode. A club-goal badge
--           can therefore arrive up to 10 minutes after the club reaches its goal; the member's own challenge badges
--           are counted live as before.
-- perf-db-8 staff_hub_numbers: the sources filter reads hub_open_log by a range on the bare column (its index),
--           "met" is one grouped query instead of two function calls per member, and the weekly figures read the
--           member tag directly.
-- sql07-7   staff_hub_numbers' weekly "booked" figures counted removed and waitlisted bookings. They count bookings
--           that hold a place or showed no-show (not cancelled, removed or waitlist).
--
-- Every existing function is patched in place (pg_get_functiondef + exact-count text replaces; each block skips itself
-- once its mark (20261222210300) is there), so every earlier in-place change stays and SECURITY DEFINER, search_path,
-- volatility and grants are untouched:
--   _desk_return_one (20261111180000)            customer_signup (20261111235000 + in-place patches)
--   ask_page (20261119000600)                    ask_live, _ask_live, ask_react, staff_ask_control, staff_ask_stats (20261113010000)
--   ask_send (20261113010000 + 20261114210000, 20261119000600 in place)
--   _hub_award, staff_hub_numbers (20261114000100)
-- New: tables ask_react_log, hub_club_cache (no client access); functions _ask_live_for, _ask_audience_n,
--   _hub_club_met, _hub_goal_club_n (internal, no client grant).
-- No rows are changed or deleted (the two new tables purge only themselves).
--
-- Rollback: re-run the functions from the files named above with their later in-place patches (ask_send:
-- 20261114210000 and 20261119000600; the desk functions: 20261119000300); the new tables and helpers can stay.

begin;
set local lock_timeout = '5s';

-- review 2026-12-24: an earlier file run in the same SQL editor session may have left pg_temp._once in another
-- shape (64 older files make the three-argument one): two shapes make every three-argument call "not unique"
drop function if exists pg_temp._once(text, text, text);
drop function if exists pg_temp._once(text, text, text, integer);
create or replace function pg_temp._once(src text, a text, b text, n integer default 1) returns text
language plpgsql as $f$
declare c integer := (length(src) - length(replace(src, a, ''))) / greatest(length(a), 1);
begin
  if c <> n then raise exception 'bh22_db04: expected % of [%], found %', n, left(a, 90), c; end if;
  return replace(src, a, b);
end $f$;

-- ── 1. sql06-1  the bulk return never writes over a payment ────────────────────────────────────────────────────
do $ret$
declare d text;
begin
  d := pg_get_functiondef('public._desk_return_one(jsonb,text)'::regprocedure);
  if position('(20261222210300)' in d) > 0 then raise notice '_desk_return_one already patched'; return; end if;
  d := pg_temp._once(d,
$a$    update public.queue_entries set paid = true, pay_method = 'card' where id = x->>'id';
$a$,
$b$    /* only a booking not paid yet: a payment another desk recorded (cash, wallet, transfer) stays as it is, and the
       answer says so, as staff_checkin's (full review 2026-12-22, sql06-1) (20261222210300) */
    update public.queue_entries set paid = true, pay_method = 'card' where id = x->>'id' and not coalesce(paid, false);
    if not found and not coalesce((r->>'replayed')::boolean, false) then
      r := coalesce(r, '{}'::jsonb) || jsonb_build_object('already_paid', true);
    end if;
$b$);
  execute d;
end $ret$;
revoke all on function public._desk_return_one(jsonb, text) from public, anon, authenticated;   -- internal, as 20261111180000 left it

-- ── 2. app47-1  Bookings' edit right on the desk's bulk functions: already there (20261119000300); checked ────
do $desk$
declare f record; d text;
begin
  for f in select * from (values
    ('public.staff_bulk_checkin(text[],uuid[],text)',
     $g$  if not (_staff_mod('queue', true) or _staff_is_door()) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- Bookings' edit right, or a Door account (20261222210300)$g$),
    ('public.staff_bulk_return(jsonb,text)',
     $g$  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- Bookings' edit right (20261222210300)$g$),
    ('public.staff_close_out(text,jsonb,text[],text[])',
     $g$  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- Bookings' edit right (20261222210300)$g$),
    ('public.staff_return(text,text,text,uuid,text)',
     $g$  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;   -- Bookings' edit right (20261222210300)$g$)
  ) v(fn, gate) loop
    d := pg_get_functiondef(f.fn::regprocedure);
    if position($s$_staff_mod('queue', true)$s$ in d) > 0 then continue; end if;
    d := pg_temp._once(d,
$a$  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
$a$,
$b$  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
$b$ || f.gate || E'\n');
    execute d;
    raise notice '% lacked Bookings'' edit right: added', f.fn;
  end loop;
end $desk$;

-- ── 3. sql06-4  sign-up checks the email ────────────────────────────────────────────────────────────────────────
do $su$
declare d text;
begin
  d := pg_get_functiondef('public.customer_signup(text,text,text,text,text,integer,text,text,text)'::regprocedure);
  if position('(20261222210300)' in d) > 0 then raise notice 'customer_signup already patched'; return; end if;
  d := pg_temp._once(d,
$a$  if coalesce(p_id,'') !~ '^[A-Za-z0-9_-]{1,64}$' then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'id'; end if;
$a$,
$b$  if coalesce(p_id,'') !~ '^[A-Za-z0-9_-]{1,64}$' then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'id'; end if;
  /* the email is an address or empty, and the name has an end: the form's own rule, kept here too (full review
     2026-12-22, sql06-4) (20261222210300) */
  p_email := btrim(p_email);
  if coalesce(p_email, '') <> '' and (char_length(p_email) > 254
       or p_email !~ '^[^[:space:]@<>"''()]+@[^[:space:]@<>"''()]+\.[^[:space:]@<>"''()]+$') then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'email';
  end if;
  if char_length(coalesce(p_name, '')) > 120 then raise exception 'BAD_INPUT' using errcode = '22023', detail = 'name'; end if;
$b$);
  d := pg_temp._once(d,
$a$            where (coalesce(p_email,'')<>'' and lower(email)=lower(p_email))
$a$,
$b$            where (coalesce(p_email,'')<>'' and (lower(email)=lower(p_email) or lower(apple_email)=lower(p_email)))   /* apple_email too, as customer_exists */
$b$);
  execute d;
end $su$;

-- ── 4. Ask ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- sql07-6: one account's reactions in the last minute (the throttle's count); kept one hour.
create table if not exists public.ask_react_log (
  id          bigint generated always as identity primary key,
  customer_id text not null,
  at          timestamptz not null default now()
);
comment on table public.ask_react_log is
  'Ask: one row per reaction an account sent (ask_react), read only to hold one account to 30 a minute; rows older than an hour are purged by ask_react itself. No client access. (20261222210300)';
create index if not exists ask_react_log_cust_at on public.ask_react_log (customer_id, at);
alter table public.ask_react_log enable row level security;
revoke all on public.ask_react_log from public, anon, authenticated;

-- sql07-5: what ask_live / ask_page send one caller: the live answer without the results of an open "after answering"
-- question the caller has not answered (the rule member-ask.js draws by: own rows, or the question or page closed).
create or replace function public._ask_live_for(p public.ask_pages, p_live jsonb, p_cust text)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when jsonb_typeof(p_live->'results') = 'object' then
    jsonb_set(p_live, '{results}', (p_live->'results') - coalesce((
      select array_agg(q.id::text)
        from ask_questions q
       where q.page_id = p.id and q.results = 'answered' and q.open and _ask_state(p) = 'ok'
         and not (p_cust is not null
                  and exists (select 1 from ask_answers a
                               where a.question_id = q.id and a.round = p.round and a.customer_id = p_cust))), '{}'::text[]))
  else p_live end
$function$;
revoke all on function public._ask_live_for(public.ask_pages, jsonb, text) from public, anon, authenticated;

-- sql07-8: the audience of a page, counted over the table: _ask_sees' own rule (20261118210300) for every live account
-- at once. A change to _ask_sees must be made here too.
create or replace function public._ask_audience_n(p public.ask_pages)
 returns bigint
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when p.audience = 'link' then null else (
    select count(*)
      from customers c
     where c.archived_at is null and c.merged_into is null
       and (case p.audience
              when 'accounts' then true
              when 'interests' then exists (select 1 from member_interests mi where mi.customer_id = c.id and mi.keys && p.interest_keys)
                                    and _member_active(c.id)
              else exists (select 1 from customer_tags ct where ct.customer_id = c.id and ct.tag_id = any(p.tag_ids)
                              and _ctag_active(ct.starts_at, ct.expires_at)) end)
       and not exists (select 1 from customer_tags ct where ct.customer_id = c.id and ct.tag_id = any(p.not_tag_ids)
                          and _ctag_active(ct.starts_at, ct.expires_at))
       and (p.only_gender is null or c.gender = p.only_gender)
       and ((p.min_age is null and p.max_age is null)
            or _ask_age(c.birth_date) between coalesce(p.min_age, 0) and coalesce(p.max_age, 200))) end
$function$;
revoke all on function public._ask_audience_n(public.ask_pages) from public, anon, authenticated;

-- sql07-5: ask_page signs the key for the account and filters its own 'live'.
do $pg$
declare d text;
begin
  d := pg_get_functiondef('public.ask_page(text,text,text,text)'::regprocedure);
  if position('(20261222210300)' in d) > 0 then raise notice 'ask_page already patched'; return; end if;
  d := pg_temp._once(d,
$a$    'rk', _ask_key(p.id, 'rk', floor(extract(epoch from now()) / 21600)::bigint),
$a$,
$b$    /* a signed-in member's key carries the account, signed: ask_live then knows whose results "after answering" are
       (full review 2026-12-22, sql07-5) (20261222210300) */
    'rk', _ask_key(p.id, 'rk', floor(extract(epoch from now()) / 21600)::bigint)
          || case when v_cust is not null
                  then '~' || v_cust || '~' || _ask_key(p.id, 'me:' || v_cust, floor(extract(epoch from now()) / 21600)::bigint)
                  else '' end,
$b$);
  d := pg_temp._once(d,
$a$    'live', _ask_live(p));
$a$,
$b$    'live', _ask_live_for(p, _ask_live(p), v_cust));
$b$);
  execute d;
end $pg$;

do $lv$
declare d text;
begin
  d := pg_get_functiondef('public.ask_live(text,text,bigint)'::regprocedure);
  if position('(20261222210300)' in d) > 0 then raise notice 'ask_live already patched'; return; end if;
  d := pg_temp._once(d,
$a$declare p ask_pages%rowtype; v_kind text; v_state text;
$a$,
$b$declare p ask_pages%rowtype; v_kind text; v_state text;
  v_key text := p_key; v_cust text; v_bkt bigint := floor(extract(epoch from now()) / 21600)::bigint;
$b$);
  d := pg_temp._once(d,
$a$  v_kind := _ask_key_ok(p.id, p_key);
$a$,
$b$  /* a member's key, as ask_page signs it: key~account~signature (this 6 h bucket or the one before). A signature
     that does not match reads as the plain key: nobody's results "after answering" (full review 2026-12-22,
     sql07-5) (20261222210300) */
  if char_length(coalesce(p_key, '')) > 50 and substr(p_key, 25, 1) = '~' and substr(p_key, char_length(p_key) - 24, 1) = '~' then
    v_key := left(p_key, 24);
    v_cust := substr(p_key, 26, char_length(p_key) - 50);
    if right(p_key, 24) not in (_ask_key(p.id, 'me:' || v_cust, v_bkt), _ask_key(p.id, 'me:' || v_cust, v_bkt - 1)) then
      v_cust := null;
    end if;
  end if;
  v_kind := _ask_key_ok(p.id, v_key);
$b$);
  d := pg_temp._once(d,
$a$  return _ask_live(p);
$a$,
$b$  if v_kind = 'screen' then return _ask_live(p); end if;
  return _ask_live_for(p, _ask_live(p), v_cust);
$b$);
  execute d;
end $lv$;

-- sql07-6: reaction counts only when the page's look turns reactions on.
do $al$
declare d text;
begin
  d := pg_get_functiondef('public._ask_live(public.ask_pages)'::regprocedure);
  if position('(20261222210300)' in d) > 0 then raise notice '_ask_live already patched'; return; end if;
  d := pg_temp._once(d,
$a$'results', v_res, 'reactions', v_re,
$a$,
$b$'results', v_res,
           'reactions', case when p.look->'reactions' = 'true'::jsonb then v_re else '{}'::jsonb end,   /* the page's Reactions switch (20261222210300) */
$b$);
  execute d;
end $al$;

-- sql07-1, sql07-4, sql07-5: ask_send.
do $sn$
declare d text;
begin
  d := pg_get_functiondef('public.ask_send(bigint,text,text,jsonb,text)'::regprocedure);
  if position('(20261222210300)' in d) > 0 then raise notice 'ask_send already patched'; return; end if;
  d := pg_temp._once(d,
$a$  if not q.open or q.kind = 'info' or (p.pace = 'live' and q.started_at is null) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
$a$,
$b$  if not q.open or q.kind = 'info' or (p.pace = 'live' and q.started_at is null) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  /* a quiz question whose answer is on screen takes no answers (full review 2026-12-22, sql07-4) (20261222210300) */
  if q.kind in ('quiz', 'quiz_text') and q.reveal then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
$b$);
  d := pg_temp._once(d,
$a$      if q.kind = 'choice' and coalesce((c->>'change')::boolean, false) then
        delete from ask_answers a where a.question_id = q.id and a.round = p.round and a.customer_id = p_id;
      else
        return jsonb_build_object('ok', false, 'error', 'answered');
      end if;
$a$,
$b$      /* a changeable choice: the old answer goes only once the new one has passed every check, just before it is
         written (full review 2026-12-22, sql07-1) */
      if not (q.kind = 'choice' and coalesce((c->>'change')::boolean, false)) then
        return jsonb_build_object('ok', false, 'error', 'answered');
      end if;
$b$);
  d := pg_temp._once(d,
$a$  insert into ask_answers (question_id, page_id, round, customer_id, value, body, status, flagged, score, ms, lang)
  values (q.id, p.id, p.round, p_id, v_clean, v_body, v_status, v_flag, v_score, v_ms, v_lang);
$a$,
$b$  if q.kind = 'choice' and (v_mine > 0 or v_all > 0) then   /* the change, now that the new answer is good (sql07-1) */
    delete from ask_answers a where a.question_id = q.id and a.round = p.round and a.customer_id = p_id;
  end if;
  insert into ask_answers (question_id, page_id, round, customer_id, value, body, status, flagged, score, ms, lang)
  values (q.id, p.id, p.round, p_id, v_clean, v_body, v_status, v_flag, v_score, v_ms, v_lang);
  /* results "after answering": an answer held for review moves no version (_ask_answers_bump counts approved ones),
     so the member's next ask_live would answer "same" and never bring the results (sql07-5) */
  if q.results = 'answered' and v_status <> 'approved' then update ask_pages set ver = ver + 1 where id = p.id; end if;
$b$);
  execute d;
end $sn$;

-- sql07-6: ask_react.
do $rc$
declare d text;
begin
  d := pg_get_functiondef('public.ask_react(bigint,text,text,text,boolean)'::regprocedure);
  if position('(20261222210300)' in d) > 0 then raise notice 'ask_react already patched'; return; end if;
  d := pg_temp._once(d,
$a$  if not _ask_sees(p, p_id) then return jsonb_build_object('ok', false, 'error', 'audience'); end if;
$a$,
$b$  if not _ask_sees(p, p_id) then return jsonb_build_object('ok', false, 'error', 'audience'); end if;
  /* only where the page draws them: its look turns reactions on, and the question is on the page (a staff-paced
     page shows a question once it is started); and 30 a minute from one account at most (full review 2026-12-22,
     sql07-6) (20261222210300) */
  if p.look->'reactions' is distinct from 'true'::jsonb then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if not (p.pace = 'self' or q.id = p.current_q or q.started_at is not null) then return jsonb_build_object('ok', false, 'error', 'closed'); end if;
  if (select count(*) from ask_react_log l where l.customer_id = p_id and l.at > now() - interval '1 minute') >= 30 then
    return jsonb_build_object('ok', false, 'error', 'throttled');
  end if;
  insert into ask_react_log (customer_id) values (p_id);
  if random() < 0.02 then delete from ask_react_log where at < now() - interval '1 hour'; end if;
$b$);
  execute d;
end $rc$;

-- sql07-4: opening a question again hides its answer.
do $ct$
declare d text;
begin
  d := pg_get_functiondef('public.staff_ask_control(bigint,text,bigint)'::regprocedure);
  if position('(20261222210300)' in d) > 0 then raise notice 'staff_ask_control already patched'; return; end if;
  d := pg_temp._once(d,
$a$    update ask_questions set open = true where id = p_question;
$a$,
$b$    update ask_questions set open = true, reveal = false where id = p_question;   /* taking answers again hides the answer (full review 2026-12-22, sql07-4) (20261222210300) */
$b$);
  execute d;
end $ct$;

-- sql07-8: staff_ask_stats.
do $st$
declare d text;
begin
  d := pg_get_functiondef('public.staff_ask_stats(bigint,integer)'::regprocedure);
  if position('(20261222210300)' in d) > 0 then raise notice 'staff_ask_stats already patched'; return; end if;
  d := pg_temp._once(d,
$a$    'audience', case when p.audience = 'link' then null else
                  (select count(*) from customers c where c.archived_at is null and c.merged_into is null and _ask_sees(p, c.id)) end,
$a$,
$b$    'audience', _ask_audience_n(p),   /* one query, not one _ask_sees per account (full review 2026-12-22, sql07-8) (20261222210300) */
$b$);
  d := pg_temp._once(d,
$a$    'by_hour', (select jsonb_agg((select count(*) from a where extract(hour from a.at_ksa)::integer = h.h)::integer order by h.h) from generate_series(0, 23) h(h)),
$a$,
$b$    'by_hour', (select jsonb_agg(coalesce(hc.n, 0) order by h.h)
                  from generate_series(0, 23) h(h)
                  left join (select extract(hour from a.at_ksa)::integer as h, count(*)::integer as n from a group by 1) hc on hc.h = h.h),
$b$);
  execute d;
end $st$;

-- ── 5. Community: badge awards and the numbers ─────────────────────────────────────────────────────────────────
-- sql07-3: the club's part of the badge award, the same for every member, kept for 10 minutes.
create table if not exists public.hub_club_cache (
  key text primary key,
  n   integer not null,
  at  timestamptz not null default now()
);
comment on table public.hub_club_cache is
  'Community: the club-wide figures the badge award reads (a month''s club goal met, a goal''s club count), kept 10 minutes so every member''s app open does not count the whole club again (_hub_club_met, _hub_goal_club_n). No client access. (20261222210300)';
alter table public.hub_club_cache enable row level security;
revoke all on public.hub_club_cache from public, anon, authenticated;

-- A month's club goal met (_hub_club_n against _hub_club_eff, as _hub_award asked it), at most 10 minutes old. While
-- another call is counting it again, the last figure answers.
create or replace function public._hub_club_met(p_month date)
returns boolean
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_key text := 'met:' || to_char(p_month, 'YYYY-MM-DD'); v_n int; v_at timestamptz; v_has boolean; v boolean;
begin
  select c.n, c.at into v_n, v_at from hub_club_cache c where c.key = v_key;
  v_has := found;
  if v_has and v_at > now() - interval '10 minutes' then return v_n = 1; end if;
  if v_has and not pg_try_advisory_xact_lock(hashtextextended('hub_club_cache:' || v_key, 0)) then return v_n = 1; end if;
  v := coalesce(_hub_club_n(p_month, (p_month + interval '1 month' - interval '1 day')::date)
                  >= coalesce(_hub_club_eff(p_month), 2147483647), false);
  insert into hub_club_cache (key, n, at) values (v_key, case when v then 1 else 0 end, now())
    on conflict (key) do update set n = excluded.n, at = excluded.at;
  return v;
end $$;
revoke all on function public._hub_club_met(date) from public, anon, authenticated;

-- A club goal's count (members' finished rides in its dates and scope, as _hub_award counted it), at most 10 minutes old.
create or replace function public._hub_goal_club_n(p_goal text)
returns integer
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_key text := 'goal:' || p_goal; v_n int; v_at timestamptz; v_has boolean; v int;
begin
  select c.n, c.at into v_n, v_at from hub_club_cache c where c.key = v_key;
  v_has := found;
  if v_has and v_at > now() - interval '10 minutes' then return v_n; end if;
  if v_has and not pg_try_advisory_xact_lock(hashtextextended('hub_club_cache:' || v_key, 0)) then return v_n; end if;
  select count(*)::int into v from (
    select distinct q.customer_id, q.session_id
      from hub_goals g
      join sessions s on s.session_date >= to_char(g.starts_on, 'YYYY-MM-DD') and s.session_date <= to_char(g.ends_on, 'YYYY-MM-DD')
                     and (case when g.scope = 'saturday' then s.ride_kind = 'saturday' else s.event_kind = 'community' end)
      join queue_entries q on q.session_id = s.id and q.status = 'done'
      join customer_tags ct on ct.customer_id = q.customer_id and ct.tag_id = 'tag_saturday'
     where g.id = p_goal) z;
  v := coalesce(v, 0);
  insert into hub_club_cache (key, n, at) values (v_key, v, now())
    on conflict (key) do update set n = excluded.n, at = excluded.at;
  return v;
end $$;
revoke all on function public._hub_goal_club_n(text) from public, anon, authenticated;

do $aw$
declare d text;
begin
  d := pg_get_functiondef('public._hub_award(text,text[])'::regprocedure);
  if position('(20261222210300)' in d) > 0 then raise notice '_hub_award already patched'; return; end if;
  d := pg_temp._once(d,
$a$     and _hub_club_n(cg.month, (cg.month + interval '1 month' - interval '1 day')::date) >= coalesce(_hub_club_eff(cg.month), 2147483647)
     and _hub_n(p_accts, cg.month, (cg.month + interval '1 month' - interval '1 day')::date, true) > 0;
$a$,
$b$     /* the member's own rides first, and the club's figure (the same for everyone) at most 10 minutes old (full review
        2026-12-22, sql07-3) (20261222210300) */
     and case when _hub_n(p_accts, cg.month, (cg.month + interval '1 month' - interval '1 day')::date, true) > 0
              then _hub_club_met(cg.month) else false end;
$b$);
  d := pg_temp._once(d,
$a$           and (select count(*) from (select distinct q.customer_id, q.session_id
                  from queue_entries q join sessions s on s.id = q.session_id
                  join customer_tags ct on ct.customer_id = q.customer_id and ct.tag_id = 'tag_saturday'
                 where q.status = 'done'
                   and s.session_date >= to_char(g.starts_on, 'YYYY-MM-DD') and s.session_date <= to_char(g.ends_on, 'YYYY-MM-DD')
                   and (case when g.scope = 'saturday' then s.ride_kind = 'saturday' else s.event_kind = 'community' end)) z) >= g.target) then
$a$,
$b$           and _hub_goal_club_n(g.id) >= g.target) then   /* the club's count, at most 10 minutes old (sql07-3) */
$b$);
  execute d;
end $aw$;

do $hn$
declare d text;
begin
  d := pg_get_functiondef('public.staff_hub_numbers(date)'::regprocedure);
  if position('(20261222210300)' in d) > 0 then raise notice 'staff_hub_numbers already patched'; return; end if;
  -- perf-db-8: "met" in one grouped query (each member's accounts, _accts_of's rule, joined to the month's finished rides)
  d := pg_temp._once(d,
$a$    'met', (select count(*) from hub_levels h where h.month = v_m
             and _hub_n(_accts_of(h.customer_id), v_m, v_e, false) >= h.target),
$a$,
$b$    /* one grouped query, not two function calls per member (full review 2026-12-22, perf-db-8) (20261222210300) */
    'met', (select count(*) from (
              select ac.owner
                from (select h.customer_id as owner, h.customer_id as id, h.target from hub_levels h where h.month = v_m
                      union all
                      select h.customer_id, x.id, h.target from hub_levels h join customers x on x.merged_into = h.customer_id
                       where h.month = v_m) ac
                left join (select q.customer_id, q.session_id
                             from queue_entries q join sessions s on s.id = q.session_id
                            where q.status = 'done'
                              and s.session_date >= to_char(v_m, 'YYYY-MM-DD') and s.session_date <= to_char(v_e, 'YYYY-MM-DD')) rd
                       on rd.customer_id = ac.id
               group by ac.owner, ac.target
              having count(distinct rd.session_id) >= ac.target) mt),
$b$);
  -- perf-db-8: a range on the bare column, so hub_open_log_at_idx serves it (the same Riyadh days)
  d := pg_temp._once(d,
$a$              from hub_open_log where (at at time zone 'Asia/Riyadh')::date between v_m and v_e),
$a$,
$b$              from hub_open_log where at >= (v_m::timestamp at time zone 'Asia/Riyadh')
                                    and at < ((v_e + 1)::timestamp at time zone 'Asia/Riyadh')),
$b$);
  -- sql07-7: a booking that was removed or only sat on the waitlist is not "booked"; perf-db-8: the member tag read
  -- directly (as _member_active reads it), not one function call per booking
  d := pg_temp._once(d,
$a$                       and q.status <> 'cancelled' and _member_active(q.customer_id)
$a$,
$b$                       and q.status not in ('cancelled', 'removed', 'waitlist')
                       and exists (select 1 from customer_tags mt where mt.customer_id = q.customer_id and mt.tag_id = 'tag_saturday'
                                      and _ctag_active(mt.starts_at, mt.expires_at))
$b$, 1);
  d := pg_temp._once(d,
$a$                       and q.status <> 'cancelled' and _member_active(q.customer_id)),
$a$,
$b$                       and q.status not in ('cancelled', 'removed', 'waitlist')
                       and exists (select 1 from customer_tags mt where mt.customer_id = q.customer_id and mt.tag_id = 'tag_saturday'
                                      and _ctag_active(mt.starts_at, mt.expires_at))),
$b$, 1);
  execute d;
end $hn$;

-- ── 6. checks ──────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text; d text;
begin
  if exists (select 1 from pg_proc p where p.oid in (
               'public._desk_return_one(jsonb,text)'::regprocedure,
               'public.staff_bulk_checkin(text[],uuid[],text)'::regprocedure, 'public.staff_bulk_return(jsonb,text)'::regprocedure,
               'public.staff_close_out(text,jsonb,text[],text[])'::regprocedure, 'public.staff_return(text,text,text,uuid,text)'::regprocedure,
               'public.customer_signup(text,text,text,text,text,integer,text,text,text)'::regprocedure,
               'public.ask_page(text,text,text,text)'::regprocedure, 'public.ask_live(text,text,bigint)'::regprocedure,
               'public._ask_live(public.ask_pages)'::regprocedure, 'public.ask_send(bigint,text,text,jsonb,text)'::regprocedure,
               'public.ask_react(bigint,text,text,text,boolean)'::regprocedure, 'public.staff_ask_control(bigint,text,bigint)'::regprocedure,
               'public.staff_ask_stats(bigint,integer)'::regprocedure, 'public._hub_award(text,text[])'::regprocedure,
               'public.staff_hub_numbers(date)'::regprocedure, 'public._ask_live_for(public.ask_pages,jsonb,text)'::regprocedure,
               'public._ask_audience_n(public.ask_pages)'::regprocedure, 'public._hub_club_met(date)'::regprocedure,
               'public._hub_goal_club_n(text)'::regprocedure)
               and not (p.prosecdef and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%'))) then
    raise exception 'bh22_db04: a function lost SECURITY DEFINER or its search_path';
  end if;
  foreach f in array array['public.staff_bulk_checkin(text[],uuid[],text)', 'public.staff_bulk_return(jsonb,text)',
                           'public.staff_close_out(text,jsonb,text[],text[])', 'public.staff_return(text,text,text,uuid,text)'] loop
    if position($s$_staff_mod('queue', true)$s$ in pg_get_functiondef(f::regprocedure)) = 0 then
      raise exception 'bh22_db04: % does not ask Bookings'' edit right', f;
    end if;
  end loop;
  foreach f in array array['public._ask_live_for(public.ask_pages,jsonb,text)', 'public._ask_audience_n(public.ask_pages)',
                           'public._hub_club_met(date)', 'public._hub_goal_club_n(text)', 'public._desk_return_one(jsonb,text)'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception 'bh22_db04: % is open to a client role', f;
    end if;
  end loop;
  if has_table_privilege('anon', 'public.ask_react_log', 'select') or has_table_privilege('authenticated', 'public.hub_club_cache', 'select') then
    raise exception 'bh22_db04: a new table is open to a client role';
  end if;
end $chk$;

-- review 2026-12-24: the four-argument helper does not stay behind for the next file of this session
drop function if exists pg_temp._once(text, text, text, integer);

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222210300', 'bh22_db04') on conflict do nothing;

commit;

-- check (read-only; expect 11, 4, 4, 2, true):
-- select (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
--           and p.proname in ('_desk_return_one', 'customer_signup', 'ask_page', 'ask_live', '_ask_live', 'ask_send', 'ask_react',
--                             'staff_ask_control', 'staff_ask_stats', '_hub_award', 'staff_hub_numbers')
--           and position('(20261222210300)' in pg_get_functiondef(p.oid)) > 0) as patched,
--        (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
--           and p.proname in ('staff_bulk_checkin', 'staff_bulk_return', 'staff_close_out', 'staff_return')
--           and position($s$_staff_mod('queue', true)$s$ in pg_get_functiondef(p.oid)) > 0) as desk_gates,
--        (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
--           and p.proname in ('_ask_live_for', '_ask_audience_n', '_hub_club_met', '_hub_goal_club_n')) as helpers,
--        (select count(*) from pg_tables where schemaname = 'public' and tablename in ('ask_react_log', 'hub_club_cache')) as tables,
--        exists (select 1 from supabase_migrations.schema_migrations where version = '20261222210300') as ledger;

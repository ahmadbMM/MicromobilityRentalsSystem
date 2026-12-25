-- ============================================================================
-- Full review 2026-12-25, database half, package d3: Members, Ask, results, surveys, merch, ID badges, calendar
-- (bh25_db3)
--
-- What each part is for (finding ids of the reviews of 22 and 25 December 2026):
--  app32-2 / app-06#3   The staff Ask page read its 300 newest answers and every waiting one again every ten seconds.
--           staff_ask_live(p_page) is new: a few short values for the page's current round ({round, n, max, h, v}) that
--           differ whenever an answer (or an upvote) was added, removed, reviewed or edited. `h` adds up one hash per
--           answer of its id and its row version (xmin, new with every write of the row), so no text is read or sent.
--           The app compares the whole object and reads the answers only when it differs.
--  app50-8 / app-10#2   ID badges: the list's View counted as a scan. staff_id_badge_lookup gains p_peek boolean default
--           false: true answers the same card and counts nothing. A scan (no p_peek) counts as before.
--  mod12-5 / mods-2#5   customer_survey also answers can_edit: false for a survey sent from an account merged into this one
--           (customer_survey_save refuses that edit with 'done'), so Change my answers is not offered for it.
--  mod10-1 / mods-2#7   result_rows also answers nn: how many rows of the view have a value for the sort (null past the last
--           page). A descending view of a big race counts its places down from it.
--  mod10-7  "One row per contest of individuals" was kept by the app only. result_claim refuses a second one with the error
--           'one'; _rr_link_put (staff link, approve, bulk) refuses to link one with 'ONE: ...'. A row already linked can
--           still be edited, relays are not touched, and nothing already linked is changed. staff_result_link_save and
--           staff_result_links_bulk work on one account at a time (result_claim's own lock), so two links of one account made in
--           the same moment cannot both be saved.
--  mod8-6   customer_merch_order gains p_total numeric default null: the total the page showed. When the order comes to
--           another total it answers {ok: false, error: 'price', total} and takes nothing. Left out, as before.
--           customer_merch also answers checks_total: true; a page sends p_total only when it reads that.
--  mod8-2   customer_merch_order: a send whose answer was lost, sent again, answers {ok: true, ref, total, again: true} with
--           the order already saved, instead of 'ref', 'reused' or 'limit'. Only the same account (or one merged into it),
--           the same lines and collection place, and the same reference or the same receipt, on an order that is pending or
--           approved. Anything else is refused as before. New helper _merch_order_again (internal).
--  app30-3  staff_merch_orders gains p_offset integer default 0, so the list is read past its first 1,000 orders.
--  app30-5  merch_items gains updated_at, stamped by a trigger on every update, so the Page tab can see a peer's save.
--  fn1-5    calendar_feed also answers gender_only on each session, for the group line functions/api/ics.js writes.
--  app13-4  staff_volunteer_hours_add_many also answers reached: [{customer_id, hours}], the levels reached.
--
-- NOT changed here, on purpose:
--  mod10-8  _rr_link_card keeps n, ng, nag (and first_t): the website reads n, ng, nag (apps/web/src/lib/results.ts
--           readMyResult), although it shows none of them.
--  mod3-3   _ask_live keeps stats: the website reads it (apps/web/src/lib/ask.ts liveOf), although it shows it nowhere.
--
-- How the live functions are changed: each from its LIVE text (pg_get_functiondef + replace), every old text counted first;
-- a count other than the expected one stops the file with nothing changed. No old text is a comment. The old texts come from
--   staff_id_badge_lookup           20261201210000 (its sql13-5 patch of 20261222210600 stays)
--   customer_survey                 20261208100000
--   result_rows                     20261210220000
--   result_claim                    20261222210700
--   _rr_link_put, staff_result_link_save, staff_result_links_bulk   20261207003000
--   customer_merch                  20261202120000
--   customer_merch_order            20261202120000 (its patches of 20261203100000, 20261203120000, 20261203140000,
--                                   20261210010000 and 20261222210600 stay)
--   staff_merch_orders              20261202120000
--   calendar_feed                   20261206230000 (its patches of 20261210120000, 20261214120000, 20261222210700 and
--                                   20261224200000 stay)
--   staff_volunteer_hours_add_many  20261107131000
-- A signature that gains an argument replaces the old one in this transaction (one name, one function: PostgREST matches by
-- argument name), with its grants restated. New: staff_ask_live(bigint), _merch_order_again(text,jsonb,text,text,text),
-- _merch_items_stamp(), the column merch_items.updated_at. No rows are changed or deleted.
--
-- Rollback idea: take the pieces marked above out of the live texts (pg_get_functiondef, replace, execute). For the three
--   with a new argument: create the old signature from the new text, drop the new one, restate the grants
--   (staff_id_badge_lookup and staff_merch_orders: authenticated; customer_merch_order: anon, authenticated).
--   drop function public.staff_ask_live(bigint); drop trigger merch_items_stamp on public.merch_items;
--   drop function public._merch_items_stamp(); the column may stay; drop _merch_order_again last.
--   delete from supabase_migrations.schema_migrations where version = '20261225200200';
-- Idempotent.
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- An exact-text replacement in a definition. Already there: as it is. Not the expected count: stop.
drop function if exists pg_temp._bh25_swap(text, text, text, integer, text);
create function pg_temp._bh25_swap(d text, p_old text, p_new text, p_times integer, p_fn text)
returns text language plpgsql as $h$
declare n integer;
begin
  if position(p_new in d) > 0 then return d; end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> p_times then
    raise exception 'bh25_db3: % holds the old text % times, expected %: %', p_fn, n, p_times, left(btrim(p_old), 90);
  end if;
  return replace(d, p_old, p_new);
end $h$;

-- ── 1. app32-2: has anything changed on this Ask page? ──────────────────────────────────────────────────────────
create or replace function public.staff_ask_live(p_page bigint)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare v_round integer; v jsonb;
begin
  if not _staff_mod('community', false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select p.round into v_round from ask_pages p where p.id = p_page;
  if v_round is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  -- asked every ten seconds by every open screen: the rows of the round by their index, no text and no names. A row's
  -- xmin is new with every write of it, so the sum differs after an approval, an edit, a flag, a merge, an add or a delete.
  select jsonb_build_object('round', v_round, 'n', count(*), 'max', max(a.id),
           'h', coalesce(sum(hashtextextended(a.id::text || ':' || a.xmin::text, 0)::numeric), 0)::text)
    into v
    from ask_answers a where a.page_id = p_page and a.round = v_round;
  return v || jsonb_build_object('v', (
    select coalesce(sum(hashtextextended(t.answer_id::text || ':' || t.customer_id, 0)::numeric), 0)::text
      from ask_answers a join ask_votes t on t.answer_id = a.id
     where a.page_id = p_page and a.round = v_round));
end $function$;
revoke all on function public.staff_ask_live(bigint) from public, anon;
grant execute on function public.staff_ask_live(bigint) to authenticated;

-- ── 2. app50-8: a look at a badge is not a scan ─────────────────────────────────────────────────────────────────
do $do$
declare
  o regprocedure := to_regprocedure('public.staff_id_badge_lookup(text)');
  n regprocedure := to_regprocedure('public.staff_id_badge_lookup(text,boolean)');
  d text;
begin
  if n is null then
    if o is null then raise exception 'bh25_db3: staff_id_badge_lookup(text) is missing on this database'; end if;
    d := pg_get_functiondef(o);
    d := pg_temp._bh25_swap(d, 'staff_id_badge_lookup(p_code text)',
      'staff_id_badge_lookup(p_code text, p_peek boolean DEFAULT false)', 1, 'staff_id_badge_lookup');
    d := pg_temp._bh25_swap(d,
      $a$  update id_badges b set scans = b.scans + 1, last_scan_at = now(), last_scan_by = auth.uid() where b.code = v_b.code;$a$,
      $b$  if p_peek is not true then
    update id_badges b set scans = b.scans + 1, last_scan_at = now(), last_scan_by = auth.uid() where b.code = v_b.code;
  end if;$b$, 1, 'staff_id_badge_lookup');
    execute d;
  else raise notice 'staff_id_badge_lookup already takes p_peek';
  end if;
  if o is not null then drop function public.staff_id_badge_lookup(text); end if;
end $do$;
revoke all on function public.staff_id_badge_lookup(text, boolean) from public, anon;
grant execute on function public.staff_id_badge_lookup(text, boolean) to authenticated;

-- ── 3. mod12-5, mod10-1, mod10-7, fn1-5, app13-4: the same signatures, patched in place ──────────────────────────
do $do$
declare f text; d0 text; d text;
begin
  f := 'public.customer_survey(text,text,bigint)';
  d0 := pg_get_functiondef(f::regprocedure);
  d := pg_temp._bh25_swap(d0, $a$'closes_at', s.closes_at)$a$,
    $b$'closes_at', s.closes_at,
    'can_edit', coalesce((st->>'allow_edit') = 'true', false)
                and (r.id is null or r.status is distinct from 'done' or r.customer_id = p_id))$b$, 1, f);
  if d <> d0 then execute d; else raise notice '% already answers can_edit', f; end if;

  f := 'public.result_rows(bigint,text,text,jsonb)';
  d0 := pg_get_functiondef(f::regprocedure);
  d := pg_temp._bh25_swap(d0, $a$v_total integer; v_rows jsonb;$a$, $b$v_total integer; v_nn bigint; v_rows jsonb;$b$, 1, f);
  -- the page of the sorted view alone reads from q: the rows whose sort value is there, counted over the whole view
  d := pg_temp._bh25_swap(d, $a$ into v_rows
    from (select q.id, row_number() over ($a$, $b$, max(s.nn) into v_rows, v_nn
    from (select q.id, count(q.kn) over () + count(q.kt) over () as nn, row_number() over ($b$, 1, f);
  d := pg_temp._bh25_swap(d, $a$'off', v_off, 'rows', v_rows);
end$a$, $b$'off', v_off, 'rows', v_rows, 'nn', v_nn);
end$b$, 1, f);
  if d <> d0 then execute d; else raise notice '% already answers nn', f; end if;

  f := 'public.result_claim(text,text,bigint,text,text[])';
  d0 := pg_get_functiondef(f::regprocedure);
  if position($x$'error', 'one'$x$ in d0) = 0 then
    d := pg_temp._bh25_swap(d0,
      $a$  if (select count(*) from race_result_links x where x.customer_id = p_id and x.status = 'claimed') >= 6 then$a$,
      $b$  /* one row a person in a contest of individuals, linked or waiting (bh25 db3, mod10-7) */
  if not v_team and exists (select 1 from race_result_links o
                             where o.result_id = p_rid and o.customer_id = p_id and o.row_id <> p_row
                               and o.status in ('linked', 'claimed')
                               and _rr_row(r.detail, o.row_id)->>'k' = v_row->>'k') then
    return jsonb_build_object('ok', false, 'error', 'one');
  end if;
  if (select count(*) from race_result_links x where x.customer_id = p_id and x.status = 'claimed') >= 6 then$b$, 1, f);
    execute d;
  else raise notice '% already keeps one row a contest', f;
  end if;

  f := 'public._rr_link_put(bigint,text,text,text[],text,text,text,text,boolean)';
  d0 := pg_get_functiondef(f::regprocedure);
  if position($x$'ONE: $x$ in d0) = 0 then
    d := pg_temp._bh25_swap(d0, $a$  insert into race_result_links as l ($a$,
      $b$  /* one linked row a person in a contest of individuals; a row already linked stays editable (bh25 db3, mod10-7) */
  if v_status = 'linked' and not v_team and coalesce(v_was, '') <> 'linked'
     and exists (select 1 from race_result_links o
                  where o.result_id = p_rid and o.customer_id = p_cust and o.row_id <> p_row and o.status = 'linked'
                    and _rr_row(r.detail, o.row_id)->>'k' = v_row->>'k') then
    raise exception 'ONE: This account already has a result in this contest. Unlink that one first.';
  end if;
  insert into race_result_links as l ($b$, 1, f);
    execute d;
  else raise notice '% already keeps one row a contest', f;
  end if;

  f := 'public.staff_result_link_save(jsonb)';
  d0 := pg_get_functiondef(f::regprocedure);
  if position('rr_claim:' in d0) = 0 then
    d := pg_temp._bh25_swap(d0, $a$  return _rr_link_put($a$,
      $b$  /* one at a time for an account, with result_claim's own lock (bh25 db3, mod10-7) */
  perform pg_advisory_xact_lock(hashtext('rr_claim:' || coalesce(p->>'customer', '')));
  return _rr_link_put($b$, 1, f);
    execute d;
  else raise notice '% already waits its turn', f;
  end if;

  f := 'public.staff_result_links_bulk(bigint,jsonb,text)';
  d0 := pg_get_functiondef(f::regprocedure);
  if position('rr_claim:' in d0) = 0 then
    d := pg_temp._bh25_swap(d0, $a$  for x in select e from jsonb_array_elements($a$,
      $b$  /* the same lock for every account of the list, in one order, so two lists cannot wait for each other (bh25 db3, mod10-7) */
  perform pg_advisory_xact_lock(k.h)
    from (select distinct hashtext('rr_claim:' || coalesce(i.e->>'customer', '')) as h
            from jsonb_array_elements(case when jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end) with ordinality i(e, o)
           where i.o <= 500 order by 1) k;
  for x in select e from jsonb_array_elements($b$, 1, f);
    execute d;
  else raise notice '% already waits its turn', f;
  end if;

  f := 'public.calendar_feed(text)';
  d0 := pg_get_functiondef(f::regprocedure);
  -- twice: the rider's own bookings, and the club's sessions
  d := pg_temp._bh25_swap(d0, $a$'title_ar', nullif(btrim(a.sj->>'title_ar'), ''),$a$,
    $b$'title_ar', nullif(btrim(a.sj->>'title_ar'), ''), 'gender_only', nullif(btrim(a.sj->>'gender_only'), ''),$b$, 2, f);
  if d <> d0 then execute d; else raise notice '% already answers gender_only', f; end if;

  f := 'public.staff_volunteer_hours_add_many(text[],numeric,date,text,text)';
  d0 := pg_get_functiondef(f::regprocedure);
  d := pg_temp._bh25_swap(d0, $a$_bad jsonb := '[]'::jsonb;$a$, $b$_bad jsonb := '[]'::jsonb; _r jsonb; _up jsonb := '[]'::jsonb;$b$, 1, f);
  d := pg_temp._bh25_swap(d, $a$      perform staff_volunteer_hours_add(_c, p_hours, p_on, p_session, p_note);$a$,
    $b$      _r := staff_volunteer_hours_add(_c, p_hours, p_on, p_session, p_note);
      if coalesce((_r->>'reached')::integer, 0) > 0 then
        _up := _up || jsonb_build_array(jsonb_build_object('customer_id', _c, 'hours', (_r->>'reached')::integer));
      end if;$b$, 1, f);
  d := pg_temp._bh25_swap(d, $a$'failed', _bad)$a$, $b$'failed', _bad, 'reached', _up)$b$, 1, f);
  if d <> d0 then execute d; else raise notice '% already answers reached', f; end if;
end $do$;

-- ── 4. mod8-2, mod8-6: the merch order ──────────────────────────────────────────────────────────────────────────
-- The order a repeated send already placed: the same account (or one merged into it), the same reference or receipt, the
-- same lines and collection place, still pending or approved. Null when there is none, or for anything it cannot read.
create or replace function public._merch_order_again(p_id text, p_lines jsonb, p_pickup text, p_ref text, p_proof text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_ref text := upper(btrim(coalesce(p_ref, '')));
  v_p text := btrim(coalesce(p_proof, ''));
  v_sha text; v_want text; o record;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 20
     or v_p = '' or length(v_p) > 3000000 then return null; end if;
  if v_ref !~ '^MK-?[2-9A-HJ-NP-Z]{4}$' then v_ref := null; end if;
  v_sha := encode(sha256(decode(substr(v_p, position(',' in v_p) + 1), 'base64')), 'hex');
  select string_agg(concat_ws('|', x.item, x.color, x.size, x.n), ',' order by x.item, x.color, x.size) into v_want
    from (select l->>'item' item, l->>'color' color, l->>'size' size, sum((l->>'qty')::integer) n
            from jsonb_array_elements(p_lines) l group by 1, 2, 3) x;
  for o in select m.ref, m.total, m.lines from merch_orders m join customers c on c.id = m.customer_id
            where (c.id = p_id or c.merged_into = p_id) and m.status in ('pending', 'approved')
              and (m.ref = v_ref or m.proof_sha = v_sha) and m.pickup = lower(btrim(coalesce(p_pickup, '')))
            order by m.created_at desc, m.id desc loop
    if v_want = (select string_agg(concat_ws('|', x.item, x.color, x.size, x.n), ',' order by x.item, x.color, x.size)
                   from (select l->>'item' item, l->>'color' color, l->>'size' size, sum((l->>'qty')::integer) n
                           from jsonb_array_elements(o.lines) l group by 1, 2, 3) x) then
      return jsonb_build_object('ok', true, 'ref', o.ref, 'total', o.total, 'again', true);
    end if;
  end loop;
  return null;
exception when others then
  return null;  -- a body it cannot read: customer_merch_order says what is wrong with it
end $function$;
revoke all on function public._merch_order_again(text, jsonb, text, text, text) from public, anon, authenticated;

do $do$
declare
  o regprocedure := to_regprocedure('public.customer_merch_order(text,text,jsonb,text,text,text,text)');
  n regprocedure := to_regprocedure('public.customer_merch_order(text,text,jsonb,text,text,text,text,numeric)');
  f text := 'customer_merch_order'; d text; d0 text;
begin
  if n is null then
    if o is null then raise exception 'bh25_db3: customer_merch_order is missing on this database'; end if;
    d := pg_get_functiondef(o);
    d := pg_temp._bh25_swap(d, 'p_ref text DEFAULT NULL::text)', 'p_ref text DEFAULT NULL::text, p_total numeric DEFAULT NULL::numeric)', 1, f);
    d := pg_temp._bh25_swap(d, $a$  v_short jsonb;$a$, $b$  v_short jsonb;
  v_again jsonb;
  v_due numeric;$b$, 1, f);
    -- after the account's lock, so a first send still on its way is saved before this one looks for it
    d := pg_temp._bh25_swap(d, $a$  select * into v_set from merch_settings where id = 1;$a$,
      $b$  /* the same order sent again, its first answer lost: that order, not a refusal (bh25 db3, mod8-2) */
  v_again := _merch_order_again(p_id, p_lines, p_pickup, p_ref, p_proof);
  if v_again is not null then return v_again; end if;
  select * into v_set from merch_settings where id = 1;$b$, 1, f);
    d := pg_temp._bh25_swap(d, $a$  perform 1 from merch_stock s$a$,
      $b$  /* the total the page showed is not what this order comes to: nothing is taken (bh25 db3, mod8-6). The items are held
     as they are to the end, so the price stored below is the one compared here */
  if p_total is not null then
    perform 1 from merch_items i where i.id in (select a->>'item' from jsonb_array_elements(v_agg) a) order by i.id for share;
    v_tier := _merch_tier(p_id);
    select sum((a->>'qty')::integer
               * case v_tier when 'full' then i.price_full when 'member' then i.price_member else i.price_event end)
      into v_due
      from jsonb_array_elements(v_agg) a join merch_items i on i.id = a->>'item';
    if round(p_total, 2) is distinct from round(v_due, 2) then
      return jsonb_build_object('ok', false, 'error', 'price', 'total', v_due);
    end if;
  end if;
  perform 1 from merch_stock s$b$, 1, f);
    execute d;
  else raise notice 'customer_merch_order already takes p_total';
  end if;
  if o is not null then drop function public.customer_merch_order(text, text, jsonb, text, text, text, text); end if;

  d0 := pg_get_functiondef('public.customer_merch(text,text)'::regprocedure);
  d := pg_temp._bh25_swap(d0, $a$'tier', v_tier,$a$, $b$'tier', v_tier, 'checks_total', true,$b$, 1, 'customer_merch');
  if d <> d0 then execute d; else raise notice 'customer_merch already answers checks_total'; end if;
end $do$;
revoke all on function public.customer_merch_order(text, text, jsonb, text, text, text, text, numeric) from public;
grant execute on function public.customer_merch_order(text, text, jsonb, text, text, text, text, numeric) to anon, authenticated;

-- ── 5. app30-3: every merch order can be read ───────────────────────────────────────────────────────────────────
do $do$
declare
  o regprocedure := to_regprocedure('public.staff_merch_orders(text)');
  n regprocedure := to_regprocedure('public.staff_merch_orders(text,integer)');
  f text := 'staff_merch_orders'; d text;
begin
  if n is null then
    if o is null then raise exception 'bh25_db3: staff_merch_orders(text) is missing on this database'; end if;
    d := pg_get_functiondef(o);
    d := pg_temp._bh25_swap(d, '(p_status text DEFAULT NULL::text)', '(p_status text DEFAULT NULL::text, p_offset integer DEFAULT 0)', 1, f);
    d := pg_temp._bh25_swap(d, 'order by o.created_at desc', 'order by o.created_at desc, o.id desc', 1, f);
    d := pg_temp._bh25_swap(d, 'limit 1000)', 'limit 1000 offset greatest(coalesce(p_offset, 0), 0))', 1, f);
    execute d;
  else raise notice 'staff_merch_orders already takes p_offset';
  end if;
  if o is not null then drop function public.staff_merch_orders(text); end if;
end $do$;
revoke all on function public.staff_merch_orders(text, integer) from public, anon;
grant execute on function public.staff_merch_orders(text, integer) to authenticated;

-- ── 6. app30-5: when an item was last changed ───────────────────────────────────────────────────────────────────
alter table public.merch_items add column if not exists updated_at timestamptz not null default now();
create or replace function public._merch_items_stamp()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  new.updated_at := clock_timestamp();
  return new;
end $function$;
revoke all on function public._merch_items_stamp() from public, anon, authenticated;
drop trigger if exists merch_items_stamp on public.merch_items;
create trigger merch_items_stamp before update on public.merch_items for each row execute function public._merch_items_stamp();

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text; m text[];
begin
  foreach f in array array['public.staff_ask_live(bigint)', 'public.staff_id_badge_lookup(text,boolean)',
      'public.customer_survey(text,text,bigint)', 'public.result_rows(bigint,text,text,jsonb)',
      'public.result_claim(text,text,bigint,text,text[])', 'public.staff_result_link_save(jsonb)',
      'public.staff_result_links_bulk(bigint,jsonb,text)',
      'public._merch_order_again(text,jsonb,text,text,text)', 'public.customer_merch(text,text)',
      'public.customer_merch_order(text,text,jsonb,text,text,text,text,numeric)', 'public.staff_merch_orders(text,integer)',
      'public.calendar_feed(text)', 'public.staff_volunteer_hours_add_many(text[],numeric,date,text,text)'] loop
    if to_regprocedure(f) is null or not exists (select 1 from pg_proc p where p.oid = to_regprocedure(f) and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception 'bh25_db3: % is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if f like 'public.staff\_%' and (has_function_privilege('anon', f, 'execute') or not has_function_privilege('authenticated', f, 'execute')) then
      raise exception 'bh25_db3: % has the wrong grants', f;
    end if;
  end loop;
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
        and p.proname in ('staff_id_badge_lookup', 'customer_merch_order', 'staff_merch_orders', 'staff_ask_live')) <> 4 then
    raise exception 'bh25_db3: staff_id_badge_lookup, customer_merch_order, staff_merch_orders or staff_ask_live has more than one signature';
  end if;
  foreach f in array array['public.customer_survey(text,text,bigint)', 'public.result_rows(bigint,text,text,jsonb)',
      'public.result_claim(text,text,bigint,text,text[])', 'public.customer_merch(text,text)',
      'public.customer_merch_order(text,text,jsonb,text,text,text,text,numeric)', 'public.calendar_feed(text)'] loop
    if not has_function_privilege('anon', f, 'execute') then raise exception 'bh25_db3: riders cannot call %', f; end if;
  end loop;
  foreach f in array array['public._merch_order_again(text,jsonb,text,text,text)', 'public._merch_items_stamp()'] loop
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then
      raise exception 'bh25_db3: % is open to a client', f;
    end if;
  end loop;
  -- what each earlier patch of these functions put there is still there
  foreach m slice 1 in array array[
      array['public.staff_id_badge_lookup(text,boolean)', $m$'not_yet'$m$],
      array['public.customer_merch_order(text,text,jsonb,text,text,text,text,numeric)', $m$'merch_order:'$m$],
      array['public.customer_merch_order(text,text,jsonb,text,text,text,text,numeric)', $m$'error', 'ref'$m$],
      array['public.customer_merch_order(text,text,jsonb,text,text,text,text,numeric)', $m$'saturday'$m$],
      array['public.customer_merch_order(text,text,jsonb,text,text,text,text,numeric)', $m$->'pickups'$m$],
      array['public.calendar_feed(text)', $m$'testride'$m$], array['public.calendar_feed(text)', 'v_hop'],
      array['public.staff_result_link_save(jsonb)', $m$'rr_claim:'$m$],
      array['public.staff_result_links_bulk(bigint,jsonb,text)', $m$'rr_claim:'$m$],
      array['public.result_claim(text,text,bigint,text,text[])', $m$'rr_claim:'$m$]] loop
    if position(m[2] in pg_get_functiondef(to_regprocedure(m[1]))) = 0 then raise exception 'bh25_db3: % lost %', m[1], m[2]; end if;
  end loop;
end $chk$;

drop function pg_temp._bh25_swap(text, text, text, integer, text);

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225200200', 'bh25_db3')
on conflict do nothing;

commit;

-- functions were added or changed their arguments: the API reads them again
notify pgrst, 'reload schema';

-- check: select to_regprocedure('public.staff_ask_live(bigint)') is not null as ask_live,
--               to_regprocedure('public.staff_id_badge_lookup(text)') is null as one_badge_lookup,
--               to_regprocedure('public.customer_merch_order(text,text,jsonb,text,text,text,text)') is null as one_merch_order,
--               position('''nn'', v_nn' in pg_get_functiondef('public.result_rows(bigint,text,text,jsonb)'::regprocedure)) > 0 as rows_nn,
--               (select version from supabase_migrations.schema_migrations where version = '20261225200200') as ledger;

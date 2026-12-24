-- ============================================================================
-- 20261222210500_bh22_db06: full review 2026-12-22, package db06. Applied by the lead to staging, then production.
-- One file for both databases: the parts that touch a staging-only function (the store's order side, passkeys) run
-- only where that function exists and change it in place; on production they are skipped with a notice.
--
-- app46-2, sql10-1  staff_move_session asked is_staff() alone. ALREADY FIXED by 20261209210000_bh9_db1 (in place: the
--          Sessions edit right, _staff_mod('sessions', true)); the review read the function's text from before that
--          patch. Part 1 below only makes sure: when the function here does not ask a section's right yet, the same
--          line is added; otherwise nothing changes.
-- sql11-1  The store's stock functions (staff_store_stock_move / _stock_count / staff_store_receive) were gated by
--          20261209210000_bh9_db1 and the quote / after-sales ones (staging) by 20261210010100_bh9_r3stg, both in
--          place, so the review's text was again the older one. Part 1 makes sure for these too (the Store's edit
--          right, _staff_mod('store', true)); nothing changes where the line is there.
-- sql10-5  staff_move_session kept the evening-before reminder state of the old date: the rows 'rem-<booking>' in
--          push_outbox and queue_entries.reminded_at / reminded_kind. A ride moved after its reminders went out was
--          never reminded for its new date and staff saw every rider as already reminded. Now, when the date changes,
--          those reminder rows are removed (the stale Updates entry with the old time goes with them) and the marks
--          are cleared. Patched in place (the function's text is 20261119000700_bh18_r2b plus bh9_db1's gate).
-- sql16-2, sql10-2  staff_merge_customers left behind what later features keep per account. Checked table by table:
--          saved riders, distances, merch orders, survey answers, titles, kudos, the Saturday plan and the title
--          preference are already read through the merged account (c.merged_into / _accts_of), so they were never
--          lost and are left where they are. These are read by the signed-in account alone and now move to the kept
--          account: squad membership and the squads it made, hub photos and reactions, the welcome buddy link, the
--          invite code, the referral code and the referrals (invited-by and invited), the month's level, the push
--          preferences, Ask answers / votes / reactions, the contact log, the staff comments on the account, waiting
--          badge requests, race result favourites and seen marks, the calendar feed, safety feedback, rider-of-the-
--          month votes (cast and received) and wins, and on staging the Experiences purchases and bike credits.
--          Rules: nothing is deleted. A row moves only when the kept account has none in its place (one row per
--          account, or the table's own unique key); what cannot move stays on the merged account. What moved is
--          written in customer_merges.moved -> 'more' ([{t, c, k: [key, ...]}]) and staff_unmerge_customers moves
--          exactly those rows back. New: _merge_more_spec() (the list), _merge_more_move(to, from, only) (the mover,
--          both directions). staff_merge_customers / staff_unmerge_customers are patched in place (one line each;
--          their text is 20261119000900_bh18_r3 plus 20261209230000_bh9_db3's in-place part). _ask_answers_stamp
--          (rebuilt from 20261113010000_ask) kept an answer's author on every update, so an answer could not move:
--          it now lets the author change only while mm.merge is set (inside the merge and its undo).
--          A later table that names an account: add one row to _merge_more_spec().
-- sql11-3  STAGING (where store_checkout_plus exists): "hand it to me at my session" accepted only a booking already
--          checked in ('active'), which a booking on a later day never is, so the option always answered
--          STORE_SESSION. A booked place ('waiting', approved) counts now; waitlist, done and cancelled do not.
--          Patched in place (text: 20261119400100_store_catalog_plus's staging part).
-- app61-1  STAGING (where staff_passkey_remove exists): removing a rider's passkeys asked is_staff() alone; it asks
--          People's edit right now (_staff_mod('community', true)), as the account window's Remove buttons do.
--          Patched in place (text: 20261119300100_passkeys). staff_passkeys (the read) stays as it is: the Website
--          tab calls it to learn whether passkeys exist.
-- sql17-3  "store collections public read" compared a collection's start and end dates with current_date (UTC): a
--          dated collection appeared and went at 03:00 Saudi time. It reads the Riyadh date now. (Policy from
--          20261119400100_store_catalog_plus; the item policy reads through it and follows.)
-- sql11-6  staff_store_import, pass 1, rebuilt one growing document once per line and per field. Measured on a local
--          database: 2,000 lines with long descriptions (6 MB) did not finish pass 1 in 120 s; the one statement that
--          replaces the loop takes about 6 s there and gives the same errors, slug order and document. Rebuilt from
--          20261119400100_store_catalog_plus; only pass 1 changed.
-- sql11-4  _open_remind_tick marked a "remind me when booking opens" as sent, with nothing sent, when it met the
--          session closed with no timer; a session closed for a while and opened again lost every reminder. A closed
--          session waits now. Rebuilt from 20261119600200_open_reminders; only that test changed.
-- sql12-3  staff_chat_set(p_mid, false) put back any deleted chat message, also one its own author deleted. It
--          refuses that now (CHAT_SELF, P0001), and deleting an already deleted message no longer changes who
--          removed it. Rebuilt from 20261120203000_community_chat.
--
-- Client (not needed for this file to be safe; each is described in the package's return):
--   sql12-3: the staff Chat row should not offer Put back when removed_by = 'self' (today the tap is refused and said).
--
-- Data: none changed by this file. Rollback: remove the lines marked "(bh22 db06" from the functions patched in place
--   (pg_get_functiondef + replace); run again the function blocks of 20261119400100 (staff_store_import, the policy),
--   20261119600200 (_open_remind_tick), 20261120203000 (staff_chat_set), 20261113010000 (_ask_answers_stamp);
--   drop function public._merge_more_move(text, text, jsonb), public._merge_more_spec(); delete the ledger row.
-- Idempotent: a second run changes nothing.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- an earlier file run in the same SQL editor session may have left a pg_temp helper of this name
drop function if exists pg_temp._once(text, text, text);
drop function if exists pg_temp._once(text, text, text, integer);
create function pg_temp._once(src text, a text, b text, n integer default 1) returns text
language plpgsql as $f$
declare c integer := (length(src) - length(replace(src, a, ''))) / greatest(length(a), 1);
begin
  if c <> n then raise exception 'bh22_db06: expected % of [%], found %', n, left(a, 90), c; end if;
  return replace(src, a, b);
end $f$;

-- ── 1. app46-2 / sql10-1 / sql11-1: the section's edit right, where a function does not ask one yet ───────────────
-- bh9_db1 (20261209210000) and bh9_r3stg (20261210010100) added these lines; a database that has them is left alone.
do $gate$
declare f record; d text; v_gate text;
  v_old constant text := $o$if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;$o$;
begin
  for f in select p.oid::regprocedure as fn, p.proname::text as nm, p.prosrc as src
             from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('staff_move_session', 'staff_store_stock_move', 'staff_store_stock_count', 'staff_store_receive',
                                'staff_store_quote_save', 'staff_store_quote_void', 'staff_store_after_build',
                                'staff_store_after_build_clear', 'staff_store_after_seen', 'staff_store_after_claim_set')
            order by 2 loop
    if position('_staff_mod(' in f.src) > 0 then continue; end if;
    v_gate := case when f.nm = 'staff_move_session'
      then $g$ if not _staff_mod('sessions', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if; /* Sessions' edit right (bh22 db06, sql10-1) */$g$
      else $g$ if not _staff_mod('store', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if; /* the Store's edit right (bh22 db06, sql11-1) */$g$ end;
    d := pg_get_functiondef(f.fn);
    d := pg_temp._once(d, v_old, v_old || v_gate);
    execute d;
    raise notice 'bh22_db06: % asked is_staff() alone; the section''s edit right was added', f.fn;
  end loop;
end $gate$;

-- ── 2. sql10-5: a ride moved to another day is reminded again ─────────────────────────────────────────────────────
do $mv$
declare d text;
begin
  d := pg_get_functiondef('public.staff_move_session(text,text,text,boolean)'::regprocedure);
  if position('(bh22 db06, sql10-5)' in d) = 0 then
    d := pg_temp._once(d,
$a$  delete from sessions where id = p_from;
  return jsonb_build_object('ok', true, 'id', v_to, 'day', v_day);
$a$,
$b$  /* The evening-before reminder belongs to the day it was written for (bh22 db06, sql10-5): the bookings keep their
     ids, so _hub_push_tick found the old 'rem-<booking>' rows and wrote none for the new day, and the staff reminder
     list still showed every rider as reminded. When the day changes, the old reminder rows go (their Updates entry
     named the old time) and the marks are cleared; a move that keeps the day (another id, an Undo the same day)
     keeps both. */
  if _safe_date(coalesce(s.session_date, left(s.id, 10))) is distinct from d then
    delete from push_outbox o using queue_entries q
     where q.session_id = v_to and q.customer_id is not null and o.customer_id = q.customer_id and o.tag = 'rem-' || q.id;
    update queue_entries set reminded_at = null, reminded_kind = null
     where session_id = v_to and (reminded_at is not null or reminded_kind is not null);
  end if;

  delete from sessions where id = p_from;
  return jsonb_build_object('ok', true, 'id', v_to, 'day', v_day);
$b$);
    execute d;
  end if;
end $mv$;

-- ── 3. sql16-2 / sql10-2: the merge takes what later features keep per account ────────────────────────────────────
-- The list. t.c names the account; keys (with c) name one row; uniq: the kept account may hold one row per these
-- columns ('{}': one row per account; null: any number); cond: more to ask of a row r, $1 the account rows go to, $2 the
-- account they leave. Read by _merge_more_move alone; a table or column that is not in this database is skipped.
create or replace function public._merge_more_spec()
returns table(ord integer, t text, c text, keys text[], uniq text[], cond text)
language sql immutable security definer set search_path = public as $spec$
  select v.ord, v.t, v.c, v.keys, v.uniq, v.cond from (values
    ( 1, 'squad_members',    'customer_id', '{}'::text[],                      '{}'::text[],                      null::text),
    ( 2, 'squads',           'created_by',  '{id}'::text[],                    null::text[],                      null),
    ( 3, 'hub_photos',       'customer_id', '{id}'::text[],                    null,                              null),
    ( 4, 'hub_photo_reacts', 'customer_id', '{photo_id}'::text[],              '{photo_id}'::text[],              null),
    ( 5, 'member_welcome',   'customer_id', '{}'::text[],                      '{}'::text[],                      'r.buddy_id <> $1'),
    ( 6, 'member_welcome',   'buddy_id',    '{customer_id}'::text[],           null,                              'r.customer_id <> $1'),
    ( 7, 'member_invites',   'customer_id', '{}'::text[],                      '{}'::text[],                      null),
    ( 8, 'referral_codes',   'customer_id', '{}'::text[],                      '{}'::text[],                      null),
    ( 9, 'referrals',        'referrer_id', '{friend_id}'::text[],             null,                              'r.friend_id <> $1'),
    (10, 'referrals',        'friend_id',   '{}'::text[],                      '{}'::text[],                      'r.referrer_id <> $1'),
    (11, 'hub_levels',       'customer_id', '{month}'::text[],                 '{month}'::text[],                 null),
    (12, 'push_prefs',       'customer_id', '{}'::text[],                      '{}'::text[],                      null),
    (13, 'ask_answers',      'customer_id', '{id}'::text[],                    '{question_id,round}'::text[],     null),
    (14, 'ask_votes',        'customer_id', '{answer_id}'::text[],             '{answer_id}'::text[],
         'not exists (select 1 from public.ask_answers a where a.id = r.answer_id and a.customer_id in ($1, $2))'),
    (15, 'ask_reactions',    'customer_id', '{question_id,round,kind}'::text[], '{question_id,round,kind}'::text[], null),
    (16, 'customer_contacts', 'customer_id', '{id}'::text[],                   null,                              null),
    (17, 'staff_comments',   'target_id',   '{id}'::text[],                    null,                              $c$r.kind = 'customer'$c$),
    (18, 'badge_requests',   'customer_id', '{id}'::text[],                    null,
         $c$r.status = 'pending' and not exists (select 1 from public.badge_requests x where x.customer_id = $1 and x.badge_id = r.badge_id and x.status = 'pending')$c$),
    (19, 'race_result_favs', 'customer_id', '{result_id}'::text[],             '{result_id}'::text[],             null),
    (20, 'race_result_seen', 'customer_id', '{result_id}'::text[],             '{result_id}'::text[],             null),
    (21, 'calendar_feeds',   'customer_id', '{}'::text[],                      '{}'::text[],                      null),
    (22, 'safety_feedback',  'customer_id', '{id}'::text[],                    null,                              null),
    (23, 'rotm_votes',       'voter_id',    '{round_id}'::text[],              '{round_id}'::text[],              'r.choice_id <> $1'),
    (24, 'rotm_votes',       'choice_id',   '{round_id,voter_id}'::text[],     null,                              'r.voter_id <> $1'),
    (25, 'rotm_rounds',      'winner_id',   '{id}'::text[],                    null,                              null),
    (26, 'xp_purchases',     'customer_id', '{id}'::text[],                    null,                              null),
    (27, 'xp_bike_credits',  'customer_id', '{order_id}'::text[],              null,                              null)
  ) v(ord, t, c, keys, uniq, cond)
$spec$;
revoke all on function public._merge_more_spec() from public, anon, authenticated;

-- The mover: every row of the list goes from p_from to p_to where p_to has room for it; answers what moved,
-- [{t, c, k: [key, ...]}]. With p_only (what an earlier call answered) only those rows move, last table first: the undo.
create or replace function public._merge_more_move(p_to text, p_from text, p_only jsonb default null)
returns jsonb
language plpgsql volatile security definer set search_path = public as $fn$
declare sp record; rel regclass; q text; kobj text; ks jsonb; el jsonb; res jsonb := '[]'::jsonb; v_prev text;
begin
  if p_to is null or p_from is null or p_to = p_from then return res; end if;
  if p_only is not null and jsonb_typeof(p_only) is distinct from 'array' then return res; end if;
  -- the stamp triggers let the account change while mm.merge says this is a merge (_ask_answers_stamp)
  v_prev := coalesce(current_setting('mm.merge', true), '');
  perform set_config('mm.merge', '1', true);
  for sp in select s.ord, s.t, s.c, s.keys, s.uniq, s.cond from _merge_more_spec() s
             order by case when p_only is null then s.ord else -s.ord end loop
    el := null;
    if p_only is not null then
      select e.j into el from jsonb_array_elements(p_only) e(j) where e.j ->> 't' = sp.t and e.j ->> 'c' = sp.c limit 1;
      continue when el is null or jsonb_typeof(el -> 'k') is distinct from 'array' or jsonb_array_length(el -> 'k') = 0;
    end if;
    rel := to_regclass('public.' || quote_ident(sp.t));
    continue when rel is null;
    continue when exists (select 1 from unnest(array[sp.c] || sp.keys || coalesce(sp.uniq, '{}'::text[])) n(col)
                           where not exists (select 1 from pg_attribute a
                                              where a.attrelid = rel and a.attname = n.col and a.attnum > 0 and not a.attisdropped));
    select coalesce('jsonb_build_object(' || string_agg(format('%L, r.%I', n.col, n.col), ', ') || ')', '''{}''::jsonb')
      into kobj from unnest(sp.keys) n(col);
    q := format('with u as (update public.%I r set %I = $1 where r.%I = $2', sp.t, sp.c, sp.c);
    if sp.uniq is not null then
      q := q || format(' and not exists (select 1 from public.%I x where x.%I = $1%s)', sp.t, sp.c,
                       coalesce((select string_agg(format(' and x.%I is not distinct from r.%I', n.col, n.col), '')
                                   from unnest(sp.uniq) n(col)), ''));
    end if;
    if sp.cond is not null then q := q || ' and (' || sp.cond || ')'; end if;
    q := q || format(' and ($3::jsonb is null or exists (select 1 from jsonb_array_elements($3::jsonb) e(j) where e.j = %s))', kobj);
    -- only rows that did change account are answered (a trigger may keep a row where it is)
    q := q || format(' returning r.%I as c_, %s as k_) select coalesce(jsonb_agg(u.k_), ''[]''::jsonb) from u where u.c_ = $1',
                     sp.c, kobj);
    execute q into ks using p_to, p_from, case when p_only is null then null else el -> 'k' end;
    if jsonb_array_length(ks) > 0 then
      res := res || jsonb_build_array(jsonb_build_object('t', sp.t, 'c', sp.c, 'k', ks));
    end if;
  end loop;
  perform set_config('mm.merge', v_prev, true);
  return res;
end $fn$;
revoke all on function public._merge_more_move(text, text, jsonb) from public, anon, authenticated;

-- _ask_answers_stamp (20261113010000_ask): an answer's author may change inside a merge only
create or replace function public._ask_answers_stamp()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if tg_op = 'UPDATE' then
    new.question_id := old.question_id;
    new.page_id := old.page_id;
    new.round := old.round;
    /* an answer keeps its author, except while an account merge (or its undo) moves it to the account that is kept
       (bh22 db06, sql16-2): mm.merge is set only inside staff_merge_customers / staff_unmerge_customers */
    if coalesce(current_setting('mm.merge', true), '') <> '1' then new.customer_id := old.customer_id; end if;
    new.value := old.value;
    new.created_at := old.created_at;
    if new.body is distinct from old.body then
      if old.body is null then new.body := null; else new.body := nullif(_ask_text(new.body), ''); end if;
      if old.body is not null and new.body is null then raise exception 'ASK_EMPTY' using errcode = '23514'; end if;
    end if;
    if new.status is distinct from old.status then
      new.reviewed_at := now();
      new.reviewed_by := _ask_who();
    end if;
  end if;
  new.norm := case when new.body is null then null else _ask_norm(new.body) end;
  return new;
end $function$;
revoke all on function public._ask_answers_stamp() from public, anon, authenticated;

do $mg$
declare d text;
begin
  d := pg_get_functiondef('public.staff_merge_customers(text,text,text,text,text)'::regprocedure);
  if position('(bh22 db06, sql16-2)' in d) = 0 then
    d := pg_temp._once(d,
$a$  delete from customer_handoffs where customer_id = p_drop; -- two-minute sign-in codes: nothing to keep
$a$,
$b$  /* what the later features keep per account and read by the account signed in (bh22 db06, sql16-2): squad, hub
     photos, invite and referral records, the month's level, push preferences, Ask answers, the contact log and staff
     comments, waiting badge requests, favourites, the calendar feed, safety feedback, rider-of-the-month votes. The
     list is _merge_more_spec(); a row moves only where the keeper has room for it, nothing is deleted, and unmerge
     moves back what is written here. */
  mv := mv || jsonb_build_object('more', _merge_more_move(p_keep, p_drop));
  delete from customer_handoffs where customer_id = p_drop; -- two-minute sign-in codes: nothing to keep
$b$);
    execute d;
  end if;

  d := pg_get_functiondef('public.staff_unmerge_customers(bigint)'::regprocedure);
  if position('(bh22 db06, sql16-2)' in d) = 0 then
    d := pg_temp._once(d,
$a$  for tg in select x from jsonb_array_elements_text(coalesce(m.moved->'tags_moved', '[]')) x loop
$a$,
$b$  /* the rows _merge_more_move took to the keeper go back, those alone (bh22 db06, sql16-2) */
  if jsonb_typeof(m.moved->'more') = 'array' then
    perform _merge_more_move(m.drop_id, m.keep_id, m.moved->'more');
  end if;
  for tg in select x from jsonb_array_elements_text(coalesce(m.moved->'tags_moved', '[]')) x loop
$b$);
    execute d;
  end if;
end $mg$;

-- ── 4. sql11-3 (staging: where the store's checkout exists): a booked place counts for a session handover ─────────
do $co$
declare d text; f regprocedure := to_regprocedure('public.store_checkout_plus(text,text,text,jsonb)');
begin
  if f is null then
    raise notice 'bh22_db06: no store_checkout_plus here (catalog mode), sql11-3 is skipped';
    return;
  end if;
  d := pg_get_functiondef(f);
  if position('(bh22 db06, sql11-3)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$    if e.id is null or e.status is distinct from 'active' or coalesce(e.session_date::text, '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
$a$,
$b$    /* a booked place counts ('waiting', approved), not only a rider already checked in ('active'): a booking on a later
       day is never 'active', so the option always refused (bh22 db06, sql11-3). Waitlist, done and cancelled do not. */
    if e.id is null
       or (e.status = 'active' or (e.status = 'waiting' and coalesce(e.approval, 'approved') = 'approved')) is not true
       or coalesce(e.session_date::text, '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
$b$);
  execute d;
end $co$;

-- ── 5. app61-1 (staging: where passkeys exist): removing a rider's passkeys asks People's edit right ─────────────
do $pk$
declare d text; f regprocedure := to_regprocedure('public.staff_passkey_remove(text,uuid)');
begin
  if f is null then
    raise notice 'bh22_db06: no staff_passkey_remove here, app61-1 is skipped';
    return;
  end if;
  d := pg_get_functiondef(f);
  if position('(bh22 db06, app61-1)' in d) > 0 then return; end if;
  d := pg_temp._once(d,
$a$  if not (select is_staff()) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
$a$,
$b$  if not (select is_staff()) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  /* People's edit right, as the account window's Remove buttons ask (bh22 db06, app61-1): the view-only Owner and a
     staffer without People could remove any rider's passkeys by calling this directly */
  if (select _staff_mod('community', true)) is not true then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
$b$);
  execute d;
end $pk$;

-- ── 6. sql17-3: a collection's dates are Saudi days ───────────────────────────────────────────────────────────────
do $pol$
begin
  if to_regclass('public.store_collections') is null then
    raise notice 'bh22_db06: no store_collections here, sql17-3 is skipped';
    return;
  end if;
  execute $p$ drop policy if exists "store collections public read" on public.store_collections $p$;
  execute $p$ create policy "store collections public read" on public.store_collections for select to anon, authenticated
    using ((visible and (starts_on is null or starts_on <= (now() at time zone 'Asia/Riyadh')::date)
                    and (ends_on is null or ends_on >= (now() at time zone 'Asia/Riyadh')::date))
           or (select is_staff())) $p$;
end $pol$;

-- ── 7. sql11-6: the catalogue import reads its lines in one statement ─────────────────────────────────────────────
-- staff_store_import from 20261119400100_store_catalog_plus; only pass 1 changed.
create or replace function public.staff_store_import(p_rows jsonb, p_dry boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  pkeys text[] := array['name_en', 'name_ar', 'category', 'brand', 'price', 'compare_at', 'published', 'preview', 'tagline_en',
                        'tagline_ar', 'description_en', 'description_ar', 'tags', 'badge', 'badge_en', 'badge_ar', 'max_per_order',
                        'preorder', 'ships_on', 'weight_g', 'ship_ksa', 'warranty_months', 'condition', 'seo_title_en',
                        'seo_title_ar', 'seo_desc_en', 'seo_desc_ar', 'cost', 'supplier', 'supplier_sku'];
  vkeys text[] := array['sku', 'barcode', 'size', 'color_en', 'color_ar', 'color_hex', 'variant_price', 'stock', 'stock_count',
                        'variant_active', 'variant_cost'];
  nums text[] := array['price', 'compare_at', 'cost', 'variant_price', 'variant_cost'];
  ints text[] := array['max_per_order', 'weight_g', 'warranty_months', 'stock', 'stock_count'];
  bools text[] := array['published', 'preview', 'preorder', 'ship_ksa', 'variant_active'];
  dry boolean := coalesce(p_dry, true);
  total int; i int; r jsonb; k text; s text; sl text;
  slugs text[] := '{}'; prow jsonb := '{}'::jsonb;   -- slug -> {rows: [n...], f: {key: {v, row}}}
  errs jsonb := '[]'::jsonb; e jsonb;
  pc int := 0; pu int := 0; vc int := 0; vu int := 0; sc int := 0;
  f jsonb; pj jsonb; prv jsonb; vj jsonb; vcost numeric; bad boolean; pid uuid; isnew boolean; cols text; sets text;
  vid uuid; vprod uuid; sup bigint; rown int; cn text; msg text; col text; frow int; ln int;
  vstock int; vcount int; was int; newv uuid[] := '{}'; keptv uuid[] := '{}'; who text; lbl text;
begin
  if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if not is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 2000 then
    raise exception 'STORE_IMPORT' using errcode = 'P0001';
  end if;
  total := jsonb_array_length(p_rows);

  /* pass 1: each line's product (by slug) and the first non-empty value of each product field. In one statement (bh22
     db06, sql11-6): the loop it replaces rebuilt the whole slug -> fields document once per line and once per field,
     so a file near the 2,000-line limit with long descriptions copied megabytes tens of thousands of times and could
     run into the statement timeout. Same errors (in line order), same slug order (first line first), same document. */
  with rws as (
    select x.n::int as n, x.r,
           case when jsonb_typeof(x.r) = 'object'
                then lower(btrim(coalesce(case when jsonb_typeof(x.r -> 'slug') in ('string', 'number') then x.r ->> 'slug' end, ''))) end as sl
      from jsonb_array_elements(p_rows) with ordinality x(r, n)
  ), ok as (
    select w.n, w.r, w.sl from rws w where w.sl is not null and w.sl <> ''
  ), fld as (
    select distinct on (o.sl, pk.k) o.sl, pk.k, btrim(o.r ->> pk.k) as v, o.n
      from ok o cross join unnest(pkeys) pk(k)
     where jsonb_typeof(o.r -> pk.k) in ('string', 'number', 'boolean') and btrim(o.r ->> pk.k) <> ''
     order by o.sl, pk.k, o.n
  ), fa as (
    select fl.sl, jsonb_object_agg(fl.k, jsonb_build_object('v', fl.v, 'row', fl.n)) as f from fld fl group by fl.sl
  ), per as (
    select o.sl, min(o.n) as first, jsonb_agg(o.n order by o.n) as rws from ok o group by o.sl
  )
  select coalesce((select jsonb_agg(jsonb_build_object('row', w.n, 'col', case when w.sl is null then null else 'slug' end,
                                                       'code', case when w.sl is null then 'STORE_ROW' else 'STORE_REQUIRED' end) order by w.n)
                     from rws w where w.sl is null or w.sl = ''), '[]'::jsonb),
         coalesce((select array_agg(p.sl order by p.first) from per p), '{}'::text[]),
         coalesce((select jsonb_object_agg(p.sl, jsonb_build_object('rows', p.rws, 'f', coalesce(a.f, '{}'::jsonb)))
                     from per p left join fa a on a.sl = p.sl), '{}'::jsonb)
    into errs, slugs, prow;

  begin
    perform set_config('mm.stock_reason', 'import', true);
    -- pass 2: each product, then its lines' variants
    foreach sl in array slugs loop
      f := prow #> array[sl, 'f'];
      frow := (prow #>> array[sl, 'rows', '0'])::int;
      pj := '{}'::jsonb; prv := '{}'::jsonb; bad := false;
      select x.id into pid from store_products x where x.slug = sl;
      isnew := pid is null;
      foreach k in array pkeys loop
        continue when not f ? k;
        s := f #>> array[k, 'v']; rown := (f #>> array[k, 'row'])::int;
        e := null;
        if k = any(nums) then
          if s !~ '^-?[0-9]{1,9}([.][0-9]+)?$' then e := jsonb_build_object('row', rown, 'col', k, 'code', 'STORE_NUMBER');
          elsif k = 'cost' and round(s::numeric, 2) not between 0 and 100000 then
            e := jsonb_build_object('row', rown, 'col', k, 'code', 'store_product_private_check');
          elsif k = 'cost' then prv := prv || jsonb_build_object('cost', round(s::numeric, 2));
          else pj := pj || jsonb_build_object(k, round(s::numeric, 2)); end if;
        elsif k = any(ints) then
          if s !~ '^-?[0-9]{1,9}$' then e := jsonb_build_object('row', rown, 'col', k, 'code', 'STORE_INT');
          else pj := pj || jsonb_build_object(k, s::int); end if;
        elsif k = any(bools) then
          if lower(s) in ('yes', 'true', '1') then pj := pj || jsonb_build_object(k, true);
          elsif lower(s) in ('no', 'false', '0') then pj := pj || jsonb_build_object(k, false);
          else e := jsonb_build_object('row', rown, 'col', k, 'code', 'STORE_BOOL'); end if;
        elsif k = 'ships_on' then
          begin
            if s !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'x'; end if;
            pj := pj || jsonb_build_object(k, s::date);
          exception when others then e := jsonb_build_object('row', rown, 'col', k, 'code', 'STORE_DATE');
          end;
        elsif k = 'tags' then
          pj := pj || jsonb_build_object('tags', coalesce((select jsonb_agg(btrim(t) order by n) from unnest(string_to_array(s, '|')) with ordinality u(t, n)
                                                            where btrim(t) <> ''), '[]'::jsonb));
        elsif k = 'category' then
          if not exists (select 1 from store_categories c where c.slug = lower(s)) then
            e := jsonb_build_object('row', rown, 'col', k, 'code', 'STORE_CAT');
          else pj := pj || jsonb_build_object(k, lower(s)); end if;
        elsif k in ('badge', 'condition') then
          pj := pj || jsonb_build_object(k, lower(s));
        elsif k = 'supplier' then
          if length(s) > 80 then e := jsonb_build_object('row', rown, 'col', k, 'code', 'store_suppliers_text_check');
          else prv := prv || jsonb_build_object('supplier', s); end if;
        elsif k = 'supplier_sku' then
          if length(s) > 60 then e := jsonb_build_object('row', rown, 'col', k, 'code', 'store_product_private_check');
          else prv := prv || jsonb_build_object('supplier_sku', s); end if;
        else
          pj := pj || jsonb_build_object(k, s);
        end if;
        if e is not null then errs := errs || jsonb_build_array(e); bad := true; end if;
      end loop;
      if isnew then
        foreach k in array array['name_en', 'category', 'price'] loop
          if not f ? k then
            errs := errs || jsonb_build_array(jsonb_build_object('row', frow, 'col', k, 'code', 'STORE_REQUIRED')); bad := true;
          end if;
        end loop;
      end if;
      continue when bad;

      -- the product row (its own savepoint: a refusal is this product's error, and its lines are skipped)
      begin
        if isnew then
          pid := gen_random_uuid();
          pj := pj || jsonb_build_object('id', pid, 'slug', sl);
          select string_agg(quote_ident(x), ', ') into cols from jsonb_object_keys(pj) x;
          execute format('insert into store_products (%s) select %s from jsonb_populate_record(null::store_products, $1)', cols, cols) using pj;
          pc := pc + 1;
        elsif pj <> '{}'::jsonb then
          select string_agg(format('%I = q.%I', x, x), ', ') into sets from jsonb_object_keys(pj) x;
          execute format('update store_products t set %s from jsonb_populate_record(null::store_products, $1) q where t.id = $2', sets) using pj, pid;
          pu := pu + 1;
        end if;
        if prv <> '{}'::jsonb then
          sup := null;
          if prv ? 'supplier' then
            select x.id into sup from store_suppliers x where lower(x.name) = lower(prv ->> 'supplier') order by x.id limit 1;
            if sup is null then
              insert into store_suppliers (name) values (prv ->> 'supplier') returning id into sup;
              sc := sc + 1;
            end if;
          end if;
          insert into store_product_private (product_id, supplier_id, supplier_sku, cost)
          values (pid, sup, prv ->> 'supplier_sku', (prv ->> 'cost')::numeric)
          on conflict (product_id) do update
            set supplier_id = case when prv ? 'supplier' then excluded.supplier_id else store_product_private.supplier_id end,
                supplier_sku = case when prv ? 'supplier_sku' then excluded.supplier_sku else store_product_private.supplier_sku end,
                cost = case when prv ? 'cost' then excluded.cost else store_product_private.cost end;
          if not isnew and pj = '{}'::jsonb then pu := pu + 1; end if;
        end if;
      exception when others then
        get stacked diagnostics cn = constraint_name, msg = message_text;
        col := case when coalesce(cn, '') <> '' then
                 regexp_replace(regexp_replace(cn, '^store_(products|product_private|suppliers)_', ''), '_(check|key|fkey)$', '')
               else nullif(btrim(split_part(msg, ':', 2)), '') end;
        col := case cn when 'store_products_check' then 'compare_at'
                       when 'store_product_private_check' then   -- the column whose value it refused (staff_note is never imported)
                         case when length(coalesce(prv ->> 'supplier_sku', '')) > 60 then 'supplier_sku'
                              when (prv ->> 'cost')::numeric not between 0 and 100000 then 'cost' else 'staff_note' end
                       when 'store_suppliers_text_check' then 'supplier' when 'store_suppliers_name_key' then 'supplier'
                       when 'store_products_pkey' then 'slug' else col end;
        errs := errs || jsonb_build_array(jsonb_build_object(
                  'row', coalesce((f #>> array[col, 'row'])::int, frow), 'col', col,
                  'code', coalesce(nullif(cn, ''), nullif(split_part(msg, ':', 1), ''), 'STORE_IMPORT')));
        continue;
      end;

      -- its lines' variants
      for ln in select (x #>> '{}')::int from jsonb_array_elements(prow #> array[sl, 'rows']) x loop
        r := p_rows -> (ln - 1);
        vj := '{}'::jsonb; vcost := null; vstock := null; vcount := null; bad := false;
        foreach k in array vkeys loop
          s := btrim(coalesce(case when jsonb_typeof(r -> k) in ('string', 'number', 'boolean') then r ->> k end, ''));
          continue when s = '';
          e := null;
          if k = any(nums) then
            if s !~ '^-?[0-9]{1,9}([.][0-9]+)?$' then e := jsonb_build_object('row', ln, 'col', k, 'code', 'STORE_NUMBER');
            elsif k = 'variant_cost' then vcost := round(s::numeric, 2);
            else vj := vj || jsonb_build_object('price', round(s::numeric, 2)); end if;
          elsif k = any(ints) then
            if s !~ '^-?[0-9]{1,9}$' then e := jsonb_build_object('row', ln, 'col', k, 'code', 'STORE_INT');
            elsif k = 'stock_count' and s::int not between 0 and 100000 then e := jsonb_build_object('row', ln, 'col', k, 'code', 'STORE_STOCK');
            elsif k = 'stock_count' then vcount := s::int;
            else vstock := s::int; end if;
          elsif k = any(bools) then
            if lower(s) in ('yes', 'true', '1') then vj := vj || jsonb_build_object('active', true);
            elsif lower(s) in ('no', 'false', '0') then vj := vj || jsonb_build_object('active', false);
            else e := jsonb_build_object('row', ln, 'col', k, 'code', 'STORE_BOOL'); end if;
          else
            vj := vj || jsonb_build_object(k, s);
          end if;
          if e is not null then errs := errs || jsonb_build_array(e); bad := true; end if;
        end loop;
        continue when bad or (vj = '{}'::jsonb and vcost is null and vstock is null and vcount is null);
        begin
          vid := null; vprod := null;
          if vj ? 'sku' then
            select x.id, x.product_id into vid, vprod from store_variants x where x.sku = vj ->> 'sku';
            if vid is not null and vprod <> pid then raise exception 'STORE_SKU: sku' using errcode = 'P0001'; end if;
          end if;
          if vid is null then
            select x.id into vid from store_variants x
             where x.product_id = pid and x.size is not distinct from (vj ->> 'size') and x.color_en is not distinct from (vj ->> 'color_en')
             order by x.sort, x.created_at, x.id limit 1;
          end if;
          if vid is null then
            -- a new variant: its first stock is the count, else the stock cell (reason 'import')
            vid := gen_random_uuid();
            vj := vj || jsonb_build_object('id', vid, 'product_id', pid);
            if coalesce(vcount, vstock) is not null then vj := vj || jsonb_build_object('stock', coalesce(vcount, vstock)); end if;
            select string_agg(quote_ident(x), ', ') into cols from jsonb_object_keys(vj) x;
            execute format('insert into store_variants (%s) select %s from jsonb_populate_record(null::store_variants, $1)', cols, cols) using vj;
            newv := newv || vid;
            vc := vc + 1;
          else
            if vj <> '{}'::jsonb then
              select string_agg(format('%I = q.%I', x, x), ', ') into sets from jsonb_object_keys(vj) x;
              execute format('update store_variants t set %s from jsonb_populate_record(null::store_variants, $1) q where t.id = $2', sets) using vj, vid;
            end if;
            if vid = any(newv) then
              -- made by an earlier line of this file: still its first stock
              if coalesce(vcount, vstock) is not null then update store_variants set stock = coalesce(vcount, vstock) where id = vid; end if;
            elsif vcount is not null then
              -- a count: reason 'count', noted CSV; a count that finds what was there is still a move (delta 0)
              select x.stock into was from store_variants x where x.id = vid for update;
              perform set_config('mm.stock_reason', 'count', true);
              perform set_config('mm.stock_note', 'CSV', true);
              update store_variants set stock = vcount where id = vid;
              perform set_config('mm.stock_reason', 'import', true);
              perform set_config('mm.stock_note', '', true);
              if was = vcount then
                select left(coalesce(nullif(btrim(st.display_name), ''), 'Staff'), 60) into who from staff st where st.user_id = auth.uid();
                select left(concat_ws(' ' || chr(183) || ' ', p.name_en, nullif(x.size, ''), nullif(x.color_en, '')), 200) into lbl
                  from store_variants x join store_products p on p.id = x.product_id where x.id = vid;
                insert into store_stock_moves (variant_id, product_id, label, delta, stock_after, reason, note, by_name)
                values (vid, pid, lbl, 0, vcount, 'count', 'CSV', who);
              end if;
            elsif vstock is not null and not vid = any(keptv)
                  and vstock is distinct from (select x.stock from store_variants x where x.id = vid) then
              keptv := keptv || vid;   -- an existing variant's stock cell is left: its stock stays as it is
            end if;
            vu := vu + 1;
          end if;
          if vcost is not null then
            insert into store_variant_costs (variant_id, cost) values (vid, vcost)
            on conflict (variant_id) do update set cost = excluded.cost, updated_at = now();
          end if;
        exception when others then
          get stacked diagnostics cn = constraint_name, msg = message_text;
          col := case when coalesce(cn, '') <> '' then
                   regexp_replace(regexp_replace(cn, '^store_(variants|variant_costs)_', ''), '_(check|key|fkey)$', '')
                 else nullif(btrim(split_part(msg, ':', 2)), '') end;
          col := case col when 'price' then 'variant_price' when 'active' then 'variant_active' when 'cost' then 'variant_cost' else col end;
          errs := errs || jsonb_build_array(jsonb_build_object('row', ln, 'col', col,
                    'code', coalesce(nullif(cn, ''), nullif(split_part(msg, ':', 1), ''), 'STORE_IMPORT')));
        end;
      end loop;
    end loop;
    perform set_config('mm.stock_reason', '', true);
    perform set_config('mm.stock_note', '', true);
    -- a dry run, or any error: nothing is kept
    if dry or jsonb_array_length(errs) > 0 then raise exception 'STORE_IMPORT_UNDO' using errcode = 'P0001'; end if;
  exception when raise_exception then
    if sqlerrm <> 'STORE_IMPORT_UNDO' then raise; end if;
  end;

  return jsonb_build_object('ok', jsonb_array_length(errs) = 0, 'dry', dry,
                            'products', jsonb_build_object('created', pc, 'updated', pu),
                            'variants', jsonb_build_object('created', vc, 'updated', vu),
                            'suppliers', jsonb_build_object('created', sc),
                            'stock_kept', cardinality(keptv),
                            'errors', (select coalesce(jsonb_agg(x order by n), '[]'::jsonb)
                                         from jsonb_array_elements(errs) with ordinality t(x, n) where n <= 1000));
end $$;
revoke all on function public.staff_store_import(jsonb, boolean) from public, anon;
grant execute on function public.staff_store_import(jsonb, boolean) to authenticated;

-- ── 8. sql11-4: a closed session's "remind me when booking opens" waits ───────────────────────────────────────────
-- _open_remind_tick from 20261119600200_open_reminders; only the closed-with-no-timer test changed.
create or replace function public._open_remind_tick()
returns integer
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_today text := to_char(_ksa_today(), 'YYYY-MM-DD'); v_n int := 0; r record; s sessions%rowtype; t record;
  v_at timestamptz; v_name text; v_day text; v_mon text; v_ev text; v_lang text;
begin
  -- a row 30 days after it was sent (or marked done); one never sent once its date has passed or its session is gone
  delete from open_reminders o
   where (o.sent_at is not null and o.sent_at < now() - interval '30 days')
      or (o.sent_at is null and not exists (select 1 from sessions x where x.id = o.session_id and x.status <> 'deleted'
                                               and x.cancelled_at is null and x.ride_status is distinct from 'cancelled'
                                               and x.session_date >= v_today));
  for r in select o.customer_id, o.session_id, coalesce(c.merged_into, c.id) as to_id
             from open_reminders o join customers c on c.id = o.customer_id
            where o.sent_at is null
            order by o.created_at loop
    select * into s from sessions where id = r.session_id;
    -- called off, marked full, deleted, its day gone, no longer the rider's to book, or booked meanwhile: nothing to tell.
    -- A session closed with no timer is not in this list any more (bh22 db06, sql11-4): staff close one for a while and
    -- open it again, and the tick in between marked every reminder sent with nothing sent. It waits below instead; the
    -- delete above takes it once the date has passed or the session is cancelled or deleted.
    if not found or s.status in ('deleted', 'full') or s.cancelled_at is not null or s.ride_status is not distinct from 'cancelled'
       or s.session_date < v_today or not _open_remind_ok(s, r.to_id)
       or exists (select 1 from queue_entries q where q.session_id = s.id and q.customer_id = any(_accts_of(r.to_id))
                    and q.status in ('waiting', 'waitlist', 'active', 'done')) then
      update open_reminders set sent_at = now() where customer_id = r.customer_id and session_id = r.session_id;
      continue;
    end if;
    -- a draft, closed (with or without a timer still to come), or not open for this rider yet. A timer that has passed counts as open whether or
    -- not the job that opens sessions has run yet this minute.
    if not ((s.status = 'open' and not coalesce(s.draft, false)) or (s.status = 'closed' and s.opens_at is not null and s.opens_at <= now())) then
      continue;
    end if;
    v_at := _open_at(s, _member_active(r.to_id));
    if v_at is not null and v_at > now() then continue; end if;

    v_name := coalesce(nullif(trim(s.title), ''), 'kind:' || coalesce(s.ride_kind, 'jcc'));
    v_day := extract(day from left(s.session_date, 10)::date)::int::text;
    v_mon := 'kind:month' || extract(month from left(s.session_date, 10)::date)::int;
    -- the Reserve list opens on the date: the event card it lives under, as the app's _evOf reads it
    v_ev := case when s.ride_kind = 'snd96' then 'snd96'
                 when coalesce(s.event_kind, '') <> 'community' then 'jcc'
                 when s.ride_kind in ('event', 'workshop', 'runher', 'vlap', 'arena', 'blood', 'testride') then s.ride_kind
                 else 'community' end;
    -- the stored title and body (what a push would say) in the rider's own language; the list says it in the page's
    select p.lang into v_lang from push_prefs p where p.customer_id = r.to_id;
    select * into t from _push_text(r.to_id, 'bookopen', array[_push_sess_name(r.to_id, s.title, s.ride_kind), v_day,
      coalesce((select w.title from push_words w where w.key = v_mon and w.lang = coalesce(v_lang, 'en')),
               (select w.title from push_words w where w.key = v_mon and w.lang = 'en'), '')]);
    insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
    values (r.to_id, 'open-' || s.id || '-' || coalesce(floor(extract(epoch from v_at))::bigint, 0), left(coalesce(t.title, 'Booking is open'), 120), left(coalesce(t.body, ''), 300),
            '/?ev=' || v_ev || '&session=' || s.id, 'rides', 'bookopen', array[v_name, v_day, v_mon])
    on conflict (customer_id, tag) do nothing;
    if found then v_n := v_n + 1; end if;
    update open_reminders set sent_at = now() where customer_id = r.customer_id and session_id = r.session_id;
  end loop;
  return v_n;
end $$;
revoke all on function public._open_remind_tick() from public, anon, authenticated;

-- ── 9. sql12-3: a chat message its author deleted is not put back ─────────────────────────────────────────────────
-- staff_chat_set from 20261120203000_community_chat.
create or replace function public.staff_chat_set(p_mid bigint, p_removed boolean)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare r hub_chat%rowtype; v_by text; v_at timestamptz;
begin
  if (select _staff_mod('community', true)) is not true then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_removed is null then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  /* A message its own author deleted is never put back (bh22 db06, sql12-3): Put back showed it to every member again
     under the author's name. Deleting a message that is already gone leaves who removed it as it is, so a member's own
     deletion cannot be turned into a staff one and then put back. */
  select m.removed_by, m.removed_at into v_by, v_at from hub_chat m where m.id = p_mid for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if not p_removed and v_at is not null and v_by = 'self' then raise exception 'CHAT_SELF' using errcode = 'P0001'; end if;
  update hub_chat m
     set removed_at = case when p_removed then coalesce(m.removed_at, now()) else null end,
         removed_by = case when not p_removed then null when m.removed_at is not null then m.removed_by else 'staff' end,
         removed_user = case when not p_removed then null when m.removed_at is not null then m.removed_user else auth.uid() end,
         checked_at = now()
   where m.id = p_mid
  returning * into r;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  return to_jsonb(r);
end $$;
revoke all on function public.staff_chat_set(bigint, boolean) from public, anon;
grant execute on function public.staff_chat_set(bigint, boolean) to authenticated;

-- ── Checks ────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare f text; p regprocedure; v_src text;
begin
  -- the definer functions this file wrote or changed: there, still definer, still with their search_path
  foreach f in array array['public.staff_move_session(text,text,text,boolean)',
                           'public.staff_merge_customers(text,text,text,text,text)', 'public.staff_unmerge_customers(bigint)',
                           'public._merge_more_spec()', 'public._merge_more_move(text,text,jsonb)', 'public._ask_answers_stamp()',
                           'public.staff_store_import(jsonb,boolean)', 'public._open_remind_tick()',
                           'public.staff_chat_set(bigint,boolean)'] loop
    if not exists (select 1 from pg_proc x where x.oid = to_regprocedure(f) and x.prosecdef
                     and exists (select 1 from unnest(coalesce(x.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  -- the staging-only ones and the gated ones, where they exist
  for p in select x.oid::regprocedure from pg_proc x
            where x.pronamespace = 'public'::regnamespace
              and x.proname in ('store_checkout_plus', 'staff_passkey_remove', 'staff_store_stock_move', 'staff_store_stock_count',
                                'staff_store_receive', 'staff_store_quote_save', 'staff_store_quote_void', 'staff_store_after_build',
                                'staff_store_after_build_clear', 'staff_store_after_seen', 'staff_store_after_claim_set') loop
    if not exists (select 1 from pg_proc x where x.oid = p and x.prosecdef
                     and exists (select 1 from unnest(coalesce(x.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception '% lost SECURITY DEFINER or its search_path', p;
    end if;
    select x.prosrc into v_src from pg_proc x where x.oid = p;
    if p::text not like 'store_checkout_plus(%' and position('_staff_mod(' in v_src) = 0 then
      raise exception '% does not ask a section''s right', p;
    end if;
  end loop;
  select x.prosrc into v_src from pg_proc x where x.oid = 'public.staff_move_session(text,text,text,boolean)'::regprocedure;
  if position('_staff_mod(' in v_src) = 0 or position('(bh22 db06, sql10-5)' in v_src) = 0 then
    raise exception 'staff_move_session does not ask a section''s right, or does not carry sql10-5';
  end if;
  if position('(bh22 db06, sql16-2)' in (select x.prosrc from pg_proc x where x.oid = 'public.staff_merge_customers(text,text,text,text,text)'::regprocedure)) = 0
     or position('(bh22 db06, sql16-2)' in (select x.prosrc from pg_proc x where x.oid = 'public.staff_unmerge_customers(bigint)'::regprocedure)) = 0 then
    raise exception 'the merge or its undo does not carry sql16-2';
  end if;
  -- grants: the staff functions for signed-in staff only, the helpers and the job for nobody
  foreach f in array array['public.staff_move_session(text,text,text,boolean)', 'public.staff_merge_customers(text,text,text,text,text)',
                           'public.staff_unmerge_customers(bigint)', 'public.staff_store_import(jsonb,boolean)',
                           'public.staff_chat_set(bigint,boolean)'] loop
    if not has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
      raise exception '% grants are wrong', f;
    end if;
  end loop;
  foreach f in array array['public._merge_more_spec()', 'public._merge_more_move(text,text,jsonb)', 'public._ask_answers_stamp()',
                           'public._open_remind_tick()'] loop
    if has_function_privilege('authenticated', f, 'execute') or has_function_privilege('anon', f, 'execute') then
      raise exception '% is executable by a client', f;
    end if;
  end loop;
  if to_regclass('public.store_collections') is not null
     and not exists (select 1 from pg_policy y where y.polrelid = 'public.store_collections'::regclass
                        and y.polname = 'store collections public read'
                        and pg_get_expr(y.polqual, y.polrelid) like '%Asia/Riyadh%') then
    raise exception 'the collections read policy does not use the Riyadh date';
  end if;
end $chk$;

-- review 2026-12-24: the four-argument helper does not stay behind for the next file of this session
drop function if exists pg_temp._once(text, text, text, integer);

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222210500', 'bh22_db06')
on conflict do nothing;

commit;

notify pgrst, 'reload schema';

-- check: select proname, position('(bh22 db06' in prosrc) > 0 as carries
--          from pg_proc where pronamespace = 'public'::regnamespace
--           and proname in ('staff_move_session', 'staff_merge_customers', 'staff_unmerge_customers', '_ask_answers_stamp',
--                           'staff_store_import', '_open_remind_tick', 'staff_chat_set', 'store_checkout_plus',
--                           'staff_passkey_remove')
--         order by 1;   -- 7 rows true on production, 9 on staging
-- check: select pg_get_expr(polqual, polrelid) from pg_policy
--         where polrelid = 'public.store_collections'::regclass and polname = 'store collections public read';
-- check: select version from supabase_migrations.schema_migrations where version = '20261222210500';

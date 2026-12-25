-- number below main: applied to staging on 2026-12-25; on production it waits for the launch of the payments, the store and the Marketplace
-- ============================================================================
-- The website round, database half, package d3 (25 December 2026): the Marketplace's list of stolen frame and serial
-- numbers, and the photo of a listing's number (20261226021000_web26_market_serials).
-- One file for BOTH databases (the Marketplace is on both, switched off on production). On a database without the
-- Marketplace it writes its ledger row and nothing else. Idempotent: run twice, the second run changes nothing. Run it
-- whole: outside one transaction it stops.
--
-- store-payments-11, what and why
--   A frame or serial number was only compared with the other listings (hold reason 'serial'). A bike a rider reported
--   stolen could be put on sale again the next day, by the same account or a new one, and nobody ever looked whether the
--   number typed is the number on the frame.
--   1. market_serial_flags, the list: a number goes on it when staff uphold a "stolen" report on the listing that carries
--      it, or when staff enter it (somebody told us at the desk). It is taken off by staff ('clear'), or by opening again
--      or dismissing the report that put it there, unless another upheld report says the same of that number or staff
--      entered it as well. "AB-12 34" and "AB1234" are one number. One open entry a number; a cleared one stays as history.
--   2. A number on the list does not go on sale. Publishing, renewing, putting a sold listing back and changing the number
--      of a listing on sale hold the listing with the reason 'stolen' (the website has its words), and it waits in staff's
--      Held queue. A hold and not an error, because an error would undo the hold with it. Listings on sale with the number
--      are held the moment it goes on the list. One that was held already for another reason keeps that reason (its own
--      Release rules, 20261222210600 sql12-6, stay whole); one held by its seller's suspension becomes 'stolen', so that
--      lifting the suspension does not put it back on sale. Staff's Release and Restore, and MicroMobility's own listings,
--      answer MKT_STOLEN until the number is off the list.
--   3. market_listings.serial_photo: the photo of the number. A place of its own beside the photos, optional, for staff to
--      compare with the number (staff_market_serial_match). serial_ok_at / serial_ok_by: they match (both set) or do not
--      (serial_ok_by alone). Another number or another photo: looked at again. Staff send the number and the photo they
--      had on the screen, so a word on an older pair never lands on a new one.
--   4. Buyers: market_listing_get answers serial_masked (the last three characters, as before) only once staff matched the
--      number with its photo, and says so in serial_ok. MicroMobility's own listings: staff typed the number, it is shown.
--      So on listings already there the number is gone for buyers until staff match a photo. That is the point of it.
--   5. The daily job (_mkt_tick) takes for unused, and removes, every file stored a day ago that no listing names in its
--      photos: without the change here it would delete each photo of a number the next night. It also lets go of it where it
--      lets go of the photos (deleted 30 days ago, sold 60, hidden 180, expired 60, a draft at once).
--   6. market_me answers serial_photo true: the website's sell form asks for the photo from that moment on, and not before.
--   7. market_events takes 'serial_ok', 'serial_no', 'serial_undo' and 'shop_logo'. The last is what market_shop_apply logs
--      since 20261225110100 (staging) and no file allowed: a shop's logo was refused there.
--
-- Who sees what
--   * A buyer never gets the whole number, nor the photo of it or its name. A seller gets the number and the photo's name
--     of their own listing, and the reason 'stolen'; never who reported, nor what else is on the list.
--   * The list is staff's alone: no policy, no grant, reached through the functions below. Looking: the Marketplace's right
--     (People or Community, _staff_mod 'market'); changing: its edit right, which the view-only Owner role does not have.
--     The first-names-only desk and the bike crew cannot call any of them (they are not on their lists).
--   * The photo's name is answered to its seller and to staff only, and a photo that was the number's can never be put
--     among the public ones (MKT_PHOTOS). The FILE lies in the bucket 'market' like the other photos: whoever has its name
--     (128 random bits) can open it. A bucket that is not public would need a change in the website's photo route.
--
-- How, and which live text each patch expects
--   Patched in place (pg_get_functiondef + replace). Each old text is code, on one line, and must occur exactly once;
--   a patch whose own text is there already is skipped with a notice. No later file changes one of these functions
--   (looked for in every migration up to 20261225200500, both checkouts), so each patch holds before and after those.
--     20261121300000_marketplace.sql          _mkt_serial_lock(text), market_listing_save(text,text,bigint,jsonb),
--                                             market_listing_publish(text,text,bigint,text,boolean,text),
--                                             _mkt_move(market_listings,text,integer,text,text), _mkt_tick()
--     20261121300100_marketplace_staff.sql    staff_market_report_set(bigint,text,text), _mkt_staff_listing(market_listings),
--                                             staff_market_company_save(bigint,jsonb), staff_market_company_state(bigint,text,integer)
--     20261201235000_market_store_round2.sql  _mkt_store(market_listings), _mkt_mine(market_listings), market_me(text,text),
--                                             market_listing_get(bigint,text,text)
--     20261222210600_bh22_db07.sql (NEEDED)   staff_market_listing_set(bigint,text,text)
--   New: _mkt_serial_flagged(text), _mkt_need_serial_clear(text), _mkt_serial_flag(text,text,bigint,text,text),
--     _mkt_serial_report(market_reports,text,text,text), _mkt_serial_item(market_serial_flags): nobody outside;
--     staff_market_serials(text,integer,integer), staff_market_serial_set(text,text,bigint,text),
--     staff_market_serial_match(bigint,boolean,text,text,text): signed-in staff.
--   The three lists of allowed words (hold_reason, hidden_hold, market_events.action) are read from the database and get
--   the missing words added, so a word another file added stays.
--
-- Locks: the order of 20261121300000 is kept for everyone who sells (the account's, 'mkt:shops', rows, then a number's).
--   Putting a number on the list goes the other way: the number's lock, then the rows on sale (or held by a suspension) with
--   it, waited for and read again. So whoever holds such a row does not ask for the number's lock (a renewal before the
--   end, the Release of a suspension's hold), and whoever brings a row back on sale from anywhere else does (publish, a
--   changed number, a renewal after the end, an unsold listing, Restore, every other Release). None of them can pass a
--   number that is being listed at that moment, and none waits for one that waits for it.
--   The checks and the index read market_listings and market_events once: small tables (the switch is off on production).
--
-- Data: no row is changed. Reports upheld before this file put nothing on the list; staff can enter those numbers.
-- Note: 20261121300100's own checks count its staff_market_* functions (17): it could not be run again since 20261201235000.
--
-- Rollback: replace each new text by the old one (pg_get_functiondef + replace; both are in the calls below), then
--   drop function public.staff_market_serials(text,integer,integer), public.staff_market_serial_set(text,text,bigint,text),
--     public.staff_market_serial_match(bigint,boolean,text,text,text), public._mkt_serial_report(public.market_reports,text,text,text), public._mkt_serial_flag(text,text,bigint,text,text),
--     public._mkt_serial_item(public.market_serial_flags), public._mkt_need_serial_clear(text), public._mkt_serial_flagged(text);
--   update public.market_listings set hold_reason = 'staff' where hold_reason = 'stolen'; the same for hidden_hold;
--   the three checks may keep their new words; drop table public.market_serial_flags; drop index public.market_listings_serial_key;
--   the three columns may stay (let the photos go first: update public.market_photo_slots set gone_at = now()
--     where name in (select serial_photo from public.market_listings) and gone_at is null);
--   delete from supabase_migrations.schema_migrations where version = '20261226021000'; notify pgrst, 'reload schema';
--
-- Tested on a local Postgres 17 only; never run against a remote database by its author.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- ── 0. Helpers of this file ─────────────────────────────────────────────────────────────────────────────────────────

-- One function patched in place. p holds, for each change: the old text, the new text, and a mark (a piece of the new
-- text that nothing else in the function has). The mark is there: skipped. Else the old text once, or the file stops.
drop function if exists pg_temp._web26d3_patch(text, text[]);
create function pg_temp._web26d3_patch(p_fn text, variadic p text[]) returns void
language plpgsql as $f$
declare f regprocedure := to_regprocedure(p_fn); d text; s text; n integer; i integer;
begin
  if f is null then raise exception 'web26_market_serials: % is not on this database', p_fn; end if;
  if coalesce(array_length(p, 1), 0) = 0 or array_length(p, 1) % 3 <> 0 then
    raise exception 'web26_market_serials: old, new and mark expected for %', p_fn;
  end if;
  d := pg_get_functiondef(f); s := d;
  for i in 0 .. array_length(p, 1) / 3 - 1 loop
    if position(p[3 * i + 3] in p[3 * i + 2]) = 0 then
      raise exception 'web26_market_serials: the mark is not in the new text: %', p[3 * i + 3];
    end if;
    if position(p[3 * i + 3] in s) > 0 then
      raise notice 'web26_market_serials: % has it already: %', p_fn, p[3 * i + 3];
      continue;
    end if;
    n := (length(s) - length(replace(s, p[3 * i + 1], ''))) / length(p[3 * i + 1]);
    if n <> 1 then
      raise exception 'web26_market_serials: % holds the old text % times, once expected: %', p_fn, n, p[3 * i + 1];
    end if;
    s := replace(s, p[3 * i + 1], p[3 * i + 2]);
  end loop;
  if s <> d then execute s; end if;
end $f$;

-- Words added to a column's list of allowed values, whatever the list holds today.
drop function if exists pg_temp._web26d3_allow(regclass, text, text[]);
create function pg_temp._web26d3_allow(p_table regclass, p_col text, p_words text[]) returns void
language plpgsql as $f$
declare c record; d text; w text; k integer := 0;
begin
  for c in select x.conname, pg_get_constraintdef(x.oid) as def from pg_constraint x
            where x.conrelid = p_table and x.contype = 'c' and pg_get_constraintdef(x.oid) like '%ARRAY[%'
              and x.conkey = array[(select a.attnum from pg_attribute a where a.attrelid = p_table and a.attname = p_col and not a.attisdropped)] loop
    k := k + 1; d := c.def;
    foreach w in array p_words loop
      continue when position(quote_literal(w) || '::text' in d) > 0;
      if (length(d) - length(replace(d, 'ARRAY[', ''))) / 6 <> 1 then
        raise exception 'web26_market_serials: the check % does not read as one list: %', c.conname, left(d, 200);
      end if;
      d := replace(d, 'ARRAY[', 'ARRAY[' || quote_literal(w) || '::text, ');
    end loop;
    if d <> c.def then
      execute format('alter table %s drop constraint %I', p_table, c.conname);
      execute format('alter table %s add constraint %I %s', p_table, c.conname, d);
    end if;
  end loop;
  if k = 0 then raise notice 'web26_market_serials: %.% has no list of allowed values', p_table, p_col; end if;
end $f$;

-- The functions this file patches, and what must stay as it is on each of them (everything but its text).
drop function if exists pg_temp._web26d3_fns();
create function pg_temp._web26d3_fns() returns text[]
language sql immutable as $f$
  select array['public._mkt_serial_lock(text)', 'public._mkt_store(public.market_listings)', 'public._mkt_mine(public.market_listings)',
    'public.market_me(text,text)', 'public.market_listing_get(bigint,text,text)', 'public.market_listing_save(text,text,bigint,jsonb)',
    'public.market_listing_publish(text,text,bigint,text,boolean,text)', 'public._mkt_move(public.market_listings,text,integer,text,text)',
    'public._mkt_tick()', 'public._mkt_staff_listing(public.market_listings)', 'public.staff_market_listing_set(bigint,text,text)',
    'public.staff_market_report_set(bigint,text,text)', 'public.staff_market_company_save(bigint,jsonb)',
    'public.staff_market_company_state(bigint,text,integer)']
$f$;
drop function if exists pg_temp._web26d3_attrs();
create function pg_temp._web26d3_attrs() returns text
language sql stable as $f$
  select string_agg(concat_ws('|', u.f, p.proowner, p.prosecdef, p.provolatile, p.proparallel, p.proisstrict, p.prolang, p.proconfig,
                              p.proacl, pg_get_function_arguments(p.oid), pg_get_function_result(p.oid)), E'\n' order by u.ord)
    from unnest(pg_temp._web26d3_fns()) with ordinality u(f, ord) join pg_proc p on p.oid = to_regprocedure(u.f)
$f$;

-- What the block below found: is the Marketplace here. Every later step asks it. Neither yes nor no: the file is not being
-- run whole in one transaction, and it stops instead of writing its ledger row for work it did not do.
drop function if exists pg_temp._web26d3_on();
create function pg_temp._web26d3_on() returns boolean
language plpgsql stable as $f$
declare v text := current_setting('web26d3.on', true);
begin
  if v is null or v not in ('yes', 'no') then
    raise exception 'web26_market_serials: run this file whole, in one transaction';
  end if;
  return v = 'yes';
end $f$;

do $here$
declare f text;
begin
  perform set_config('web26d3.on', 'no', true);
  if to_regclass('public.market_listings') is null then
    raise notice 'web26_market_serials: no Marketplace on this database: only the ledger row is written';
    return;
  end if;
  foreach f in array pg_temp._web26d3_fns() loop
    if to_regprocedure(f) is null then
      raise exception 'web26_market_serials: % is missing: 20261121300000, 20261121300100 and 20261201235000 come first', f;
    end if;
  end loop;
  if (select count(*) from pg_attribute a where a.attrelid = 'public.market_listings'::regclass
        and a.attname in ('hidden_from', 'hidden_hold') and not a.attisdropped) <> 2 then
    raise exception 'web26_market_serials: 20261222210600_bh22_db07 comes first (hidden_from, hidden_hold)';
  end if;
  perform set_config('web26d3.was', pg_temp._web26d3_attrs(), true);
  perform set_config('web26d3.on', 'yes', true);
end $here$;

-- ── 1. The list, the columns and the allowed words ──────────────────────────────────────────────────────────────────
do $tables$
begin
  if not pg_temp._web26d3_on() then return; end if;

  execute $q$
    create table if not exists public.market_serial_flags (
      id           bigint generated always as identity primary key,
      serial       text not null check (serial ~ '^[A-Z0-9-]{4,40}$' and char_length(translate(serial, '-', '')) >= 4),
      source       text not null check (source in ('report', 'desk')),
      report_id    bigint references public.market_reports(id) on delete set null,
      note         text check (note is null or char_length(note) <= 300),
      added_by     text not null check (char_length(added_by) <= 120),
      added_at     timestamptz not null default now(),
      cleared_by   text check (cleared_by is null or char_length(cleared_by) <= 120),
      cleared_at   timestamptz,
      cleared_note text check (cleared_note is null or char_length(cleared_note) <= 300)
    )$q$;
  -- one open entry a number, whatever its dashes
  execute $q$create unique index if not exists market_serial_flags_open on public.market_serial_flags ((translate(serial, '-', '')))
             where cleared_at is null$q$;
  execute 'alter table public.market_serial_flags enable row level security';
  execute 'revoke all on public.market_serial_flags from public, anon, authenticated';
  -- the hosted service hands a new table's counter to the API roles as well
  execute format('revoke all on sequence %s from public, anon, authenticated', pg_get_serial_sequence('public.market_serial_flags', 'id'));
  execute $q$comment on table public.market_serial_flags is
    'Frame and serial numbers reported stolen, for staff alone. Open while cleared_at is null; a listing with an open number does not go on sale.'$q$;

  execute $q$
    alter table public.market_listings
      add column if not exists serial_photo text,
      add column if not exists serial_ok_at timestamptz,
      add column if not exists serial_ok_by text$q$;
  if not exists (select 1 from pg_constraint where conrelid = 'public.market_listings'::regclass and conname = 'market_listings_serial_photo_check') then
    execute $q$
      alter table public.market_listings add constraint market_listings_serial_photo_check
        check (serial_photo is null or (serial_photo ~ '^l[0-9]{1,12}/[0-9a-f]{32}\.(jpg|webp)$' and not (photos ? serial_photo)))$q$;
  end if;
  execute $q$comment on column public.market_listings.serial_photo is
    'The photo of the frame or serial number (a name in the bucket market), for its seller and staff: never among the photos, never answered to a buyer.'$q$;
  execute $q$comment on column public.market_listings.serial_ok_by is
    'Who compared the number with its photo. With serial_ok_at: they match. Without it: they do not. Null: nobody has looked yet.'$q$;
  execute $q$create index if not exists market_listings_serial_key on public.market_listings ((translate(serial, '-', '')))
             where serial is not null$q$;

  perform pg_temp._web26d3_allow('public.market_listings', 'hold_reason', array['stolen']);
  perform pg_temp._web26d3_allow('public.market_listings', 'hidden_hold', array['stolen']);
  perform pg_temp._web26d3_allow('public.market_events', 'action', array['shop_logo', 'serial_ok', 'serial_no', 'serial_undo']);
end $tables$;

-- ── 2. New functions ────────────────────────────────────────────────────────────────────────────────────────────────
do $new$
declare f text;
begin
  if not pg_temp._web26d3_on() then return; end if;

  -- Is this number on the list now.
  execute $q$
create or replace function public._mkt_serial_flagged(p_serial text) returns boolean
language sql stable security definer set search_path = public as $fn$
  select p_serial is not null
     and exists (select 1 from market_serial_flags f
                  where f.cleared_at is null and translate(f.serial, '-', '') = translate(p_serial, '-', ''))
$fn$$q$;

  -- The same, as a refusal for staff: they take it off the list first. The words after the colon are for a staff app that
  -- has none of its own for the code yet.
  execute $q$
create or replace function public._mkt_need_serial_clear(p_serial text) returns void
language plpgsql stable security definer set search_path = public as $fn$
begin
  if _mkt_serial_flagged(p_serial) then
    raise exception 'MKT_STOLEN: this frame or serial number is on the list of stolen items. Take it off the list, or open its report again, first.';
  end if;
end $fn$$q$;

  -- A number goes on the list, and every listing on sale with it is held. Answers the entry's id, whether it is new, and
  -- how many listings were held; null for a number of fewer than four letters and digits ("----" is no number, and would
  -- hold everybody who typed it).
  execute $q$
create or replace function public._mkt_serial_flag(p_serial text, p_source text, p_report bigint, p_note text, p_who text) returns jsonb
language plpgsql security definer set search_path = public as $fn$
declare v_key text := translate(coalesce(p_serial, ''), '-', ''); f market_serial_flags%rowtype; l market_listings%rowtype;
        v_new boolean := false; n integer := 0;
begin
  if char_length(v_key) < 4 then return null; end if;
  perform _mkt_serial_lock(p_serial);
  select * into f from market_serial_flags x where x.cleared_at is null and translate(x.serial, '-', '') = v_key for update;
  if not found then
    insert into market_serial_flags (serial, source, report_id, note, added_by)
    values (p_serial, p_source, p_report, p_note, left(p_who, 120)) returning * into f;
    v_new := true;
  elsif p_source = 'desk' then
    -- entered by staff as well: from here on a report that is opened again does not take it off
    update market_serial_flags x
       set source = 'desk',
           note = case when p_note is null or strpos(coalesce(x.note, ''), p_note) > 0 then x.note
                       else left(concat_ws(' / ', x.note, p_note), 300) end
     where x.id = f.id;
  end if;
  for l in select * from market_listings m
            where translate(m.serial, '-', '') = v_key
              and (m.status in ('live', 'reserved') or (m.status = 'held' and m.hold_reason = 'staff')) order by m.id for update loop
    update market_listings set status = 'held', hold_reason = 'stolen' where id = l.id;
    perform _mkt_event('staff', p_who, 'listing', 'hold', l.id, l.shop_id, null, null, l.customer_id,
                       _mkt_snap(l) || jsonb_build_object('reason', 'stolen', 'on', p_source));
    n := n + 1;
  end loop;
  return jsonb_build_object('id', f.id, 'added', v_new, 'held', n);
end $fn$$q$;

  -- What a decision on a "stolen" report does to the list. r is the report as decided, p_was its status before.
  execute $q$
create or replace function public._mkt_serial_report(r public.market_reports, p_was text, p_note text, p_who text) returns void
language plpgsql security definer set search_path = public as $fn$
declare v_serial text;
begin
  if r.reason is distinct from 'stolen' or (r.status = 'actioned') = (p_was = 'actioned') then return; end if;
  -- the listing's number, when the one reported is its seller (in a conversation the seller may report the buyer)
  select l.serial into v_serial from market_listings l
   where l.id = r.listing_id and l.customer_id is not distinct from _mkt_reported(r);
  if r.status = 'actioned' then
    perform _mkt_serial_flag(v_serial, 'report', r.id, p_note, p_who);
    return;
  end if;
  -- opened again or dismissed: off the list, unless staff entered the number themselves or another upheld report says the
  -- same of it. A listing held for it stays held until staff release it.
  perform _mkt_serial_lock(v_serial);
  update market_serial_flags f
     set cleared_at = now(), cleared_by = left(p_who, 120), cleared_note = p_note
   where f.cleared_at is null and f.source = 'report'
     and (f.report_id = r.id or translate(f.serial, '-', '') = translate(v_serial, '-', ''))
     and not exists (select 1 from market_reports x left join market_listings l on l.id = x.listing_id
                      where x.id <> r.id and x.reason = 'stolen' and x.status = 'actioned'
                        and (x.id = f.report_id
                             or (l.customer_id is not distinct from _mkt_reported(x)
                                 and translate(l.serial, '-', '') = translate(f.serial, '-', ''))));
end $fn$$q$;

  -- One entry as staff read it: the row, and the listings that carry the number.
  execute $q$
create or replace function public._mkt_serial_item(f public.market_serial_flags) returns jsonb
language sql stable security definer set search_path = public as $fn$
  select to_jsonb(f) || jsonb_build_object('listings', coalesce((
    select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'status', l.status, 'hold_reason', l.hold_reason) order by l.id desc)
      from market_listings l
     where translate(l.serial, '-', '') = translate(f.serial, '-', '') and l.status <> 'deleted'), '[]'::jsonb))
$fn$$q$;

  -- Staff: the list, open entries first, searched by number (dashes and spaces aside) or note, with the total; and what
  -- waits for a look: the listings on sale or held whose number nobody has compared with its photo yet, longest first.
  execute $q$
create or replace function public.staff_market_serials(p_q text default null, p_limit integer default 200, p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
declare v_q text := nullif(upper(btrim(left(coalesce(p_q, ''), 60))), ''); v_no text := regexp_replace(coalesce(v_q, ''), '[^A-Z0-9]', '', 'g');
        v_ids bigint[];
begin
  if not _staff_mod('market', false) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  select coalesce(array_agg(x.id order by (x.cleared_at is null) desc, x.added_at desc, x.id desc), '{}') into v_ids
    from market_serial_flags x
   where v_q is null or (v_no <> '' and strpos(translate(x.serial, '-', ''), v_no) > 0) or strpos(upper(coalesce(x.note, '')), v_q) > 0;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(_mkt_serial_item(f) order by o.ord)
                         from unnest(v_ids) with ordinality o(id, ord) join market_serial_flags f on f.id = o.id
                        where o.ord > greatest(coalesce(p_offset, 0), 0)
                          and o.ord <= greatest(coalesce(p_offset, 0), 0)::bigint + least(greatest(coalesce(p_limit, 200), 1), 500)), '[]'::jsonb),
    'total', cardinality(v_ids),
    'waiting', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'title', w.title, 'status', w.status, 'serial', w.serial,
                                                             'serial_photo', w.serial_photo, 'updated_at', w.updated_at) order by w.updated_at, w.id)
                           from (select l.* from market_listings l
                                  where l.status in ('live', 'reserved', 'held') and l.serial is not null and l.serial_photo is not null
                                    and l.serial_ok_by is null
                                  order by l.updated_at, l.id limit 200) w), '[]'::jsonb));
end $fn$$q$;

  -- Staff: a number entered ('add': p_serial, p_note), or an entry taken off ('clear': p_id, p_note). held: the listings
  -- this took off sale. added false: the number was on the list already.
  execute $q$
create or replace function public.staff_market_serial_set(p_action text, p_serial text default null, p_id bigint default null,
                                                          p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $fn$
declare v_who text; v_serial text; v_note text := nullif(left(_ask_text(p_note), 300), ''); f market_serial_flags%rowtype; r jsonb;
begin
  if not _staff_mod('market', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  v_who := _ask_who();
  if p_action = 'add' then
    v_serial := upper(regexp_replace(_ask_text(p_serial), '[[:space:]]+', '', 'g'));  -- as a seller's is read (_mkt_apply)
    if v_serial !~ '^[A-Z0-9-]{4,40}$' then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
    r := _mkt_serial_flag(v_serial, 'desk', null, v_note, v_who);
    if r is null then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
    select * into f from market_serial_flags x where x.id = (r->>'id')::bigint;
  elsif p_action = 'clear' then
    update market_serial_flags x set cleared_at = now(), cleared_by = left(v_who, 120), cleared_note = v_note
     where x.id = p_id and x.cleared_at is null returning * into f;
    if not found then raise exception 'MKT_GONE'; end if;
  else
    raise exception 'BAD_INPUT' using errcode = '22023';
  end if;
  return jsonb_build_object('item', _mkt_serial_item(f), 'added', coalesce((r->>'added')::boolean, false),
                            'held', coalesce((r->>'held')::integer, 0));
end $fn$$q$;

  -- Staff looked at a listing's number and its photo together: true, they match; false, they do not; null, not looked at
  -- yet (the way back from a wrong tap). p_serial and p_photo are the pair staff had on the screen: when the seller has
  -- changed either since, nothing is written (MKT_STATE) and the sheet is read again.
  execute $q$
create or replace function public.staff_market_serial_match(p_listing bigint, p_match boolean, p_serial text, p_photo text,
                                                            p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $fn$
declare l market_listings%rowtype; v_who text; v_note text := nullif(left(_ask_text(p_note), 300), '');
begin
  if not _staff_mod('market', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  v_who := _ask_who();
  select * into l from market_listings where id = p_listing for update;
  if not found then raise exception 'MKT_GONE'; end if;
  if l.status in ('draft', 'deleted') or l.serial is null or l.serial_photo is null
     or l.serial is distinct from p_serial or l.serial_photo is distinct from p_photo then
    raise exception 'MKT_STATE';
  end if;
  update market_listings set serial_ok_at = case when p_match then now() end, serial_ok_by = case when p_match is not null then v_who end
   where id = l.id;
  perform _mkt_event('staff', v_who, 'listing', case when p_match then 'serial_ok' when not p_match then 'serial_no' else 'serial_undo' end,
                     l.id, l.shop_id, null, null, l.customer_id,
                     _mkt_snap(l) || jsonb_build_object('serial_photo', l.serial_photo, 'note', v_note));
  return jsonb_build_object('listing', (select _mkt_staff_listing(m) from market_listings m where m.id = l.id));
end $fn$$q$;

  foreach f in array array['public._mkt_serial_flagged(text)', 'public._mkt_need_serial_clear(text)',
      'public._mkt_serial_flag(text,text,bigint,text,text)', 'public._mkt_serial_report(public.market_reports,text,text,text)',
      'public._mkt_serial_item(public.market_serial_flags)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['public.staff_market_serials(text,integer,integer)', 'public.staff_market_serial_set(text,text,bigint,text)',
      'public.staff_market_serial_match(bigint,boolean,text,text,text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $new$;

-- ── 3. The number and its photo on a listing ────────────────────────────────────────────────────────────────────────
do $listing$
begin
  if not pg_temp._web26d3_on() then return; end if;

  -- one lock for "AB-12 34" and "AB1234", as the list compares them
  perform pg_temp._web26d3_patch('public._mkt_serial_lock(text)',
    $o$'mkt:serial:' || p_serial, 0)$o$,
    $n$'mkt:serial:' || translate(p_serial, '-', ''), 0)$n$,
    $m$translate(p_serial$m$);

  -- the row is written back whole by every function that changes a listing (each read it for update)
  perform pg_temp._web26d3_patch('public._mkt_store(public.market_listings)',
    $o$serial = l.serial,$o$,
    $n$serial = l.serial, serial_photo = l.serial_photo, serial_ok_at = l.serial_ok_at, serial_ok_by = l.serial_ok_by,$n$,
    $m$serial_photo = l.serial_photo$m$);

  -- the seller's own view of their listing
  perform pg_temp._web26d3_patch('public._mkt_mine(public.market_listings)',
    $o$'photos', l.photos,$o$,
    $n$'photos', l.photos, 'serial_photo', l.serial_photo,$n$,
    $m$'serial_photo', l.serial_photo$m$);

  -- the website's form asks for the photo when it reads this
  perform pg_temp._web26d3_patch('public.market_me(text,text)',
    $o$'check_price', _mkt_check_price());$o$,
    $n$'check_price', _mkt_check_price(),
    'serial_photo', true);$n$,
    $m$'serial_photo', true$m$);

  -- the page everybody opens: the masked number, once staff matched it with its photo (our own listing: staff typed it)
  perform pg_temp._web26d3_patch('public.market_listing_get(bigint,text,text)',
    $o$'serial_masked', case when l.serial is not null then repeat(chr(8226), 3) || right(l.serial, 3) end,$o$,
    $n$'serial_masked', case when l.serial is not null and (l.serial_ok_at is not null or l.seller_kind = 'company') then repeat(chr(8226), 3) || right(l.serial, 3) end,
    'serial_ok', l.serial is not null and (l.serial_ok_at is not null or l.seller_kind = 'company'),$n$,
    $m$'serial_ok', l.serial is not null$m$);

  -- the seller's save: the photo's name is held to what a photo's is (an issued name of this account for this listing whose
  -- file is stored); it never stands among the photos, and one that was the number's never becomes one of them
  perform pg_temp._web26d3_patch('public.market_listing_save(text,text,bigint,jsonb)',
    $o$foreach x in array v_names loop$o$,
    $n$foreach x in array v_names loop
      if x = o.serial_photo then raise exception 'MKT_PHOTOS'; end if;$n$,
    $m$if x = o.serial_photo then$m$,

    $o$if l.status <> 'draft' then$o$,
    $n$if p ? 'serial_photo' then
    /* the photo of the number, for staff alone (web26 d3) */
    if jsonb_typeof(p->'serial_photo') not in ('string', 'null') then raise exception 'MKT_INPUT: serial_photo'; end if;
    x := nullif(p->>'serial_photo', '');
    if x is distinct from o.serial_photo then
      if x is not null
         and (l.photos ? x
              or not exists (select 1 from market_photo_slots s
                              where s.name = x and s.customer_id = p_id and s.listing_id = l.id
                                and s.gone_at is null and _mkt_photo_stored(s.name))) then
        raise exception 'MKT_INPUT: serial_photo';
      end if;
      if l.id is not null then perform _mkt_slots_settle('listing', l.id); end if;
      /* the one it takes the place of is let go of; one taken out of the photos to be this is kept */
      v_drop := array_remove(coalesce(v_drop, '{}') || o.serial_photo, null);
      if x is not null then v_drop := array_remove(v_drop, x); end if;
      l.serial_photo := x;
    end if;
  end if;
  if l.serial is distinct from o.serial or l.serial_photo is distinct from o.serial_photo then
    l.serial_ok_at := null; l.serial_ok_by := null;  /* another number or another photo: staff look again */
  end if;
  if l.status <> 'draft' then$n$,
    $m$l.serial_photo := x;$m$,

    $o$if v_hit is not null then v_hold := 'words';$o$,
    $n$if l.serial is distinct from o.serial and _mkt_serial_flagged(l.serial) then v_hold := 'stolen';
    elsif v_hit is not null then v_hold := 'words';$n$,
    $m$v_hold := 'stolen'$m$,

    $o$'serial', 'declarations', 'photos')$o$,
    $n$'serial', 'serial_photo', 'declarations', 'photos')$n$,
    $m$'serial', 'serial_photo', 'declarations'$m$);
end $listing$;

-- ── 4. A listed number does not go on sale ──────────────────────────────────────────────────────────────────────────
do $sale$
begin
  if not pg_temp._web26d3_on() then return; end if;

  perform pg_temp._web26d3_patch('public.market_listing_publish(text,text,bigint,text,boolean,text)',
    $o$if v_hit is not null then v_hold := 'words';$o$,
    $n$if _mkt_serial_flagged(l.serial) then v_hold := 'stolen';
  elsif v_hit is not null then v_hold := 'words';$n$,
    $m$v_hold := 'stolen'$m$);

  -- a sale that fell through, a renewal, and a draft deleted (its files go at once)
  perform pg_temp._web26d3_patch('public._mkt_move(public.market_listings,text,integer,text,text)',
    $o$if _mkt_serial_taken(l) then v_hold := 'serial'; end if;$o$,
    $n$if _mkt_serial_flagged(l.serial) then v_hold := 'stolen';
        elsif _mkt_serial_taken(l) then v_hold := 'serial'; end if;$n$,
    $m$elsif _mkt_serial_taken(l) then v_hold := 'serial'; end if;$m$,

    $o$if v_hit is not null then v_hold := 'words';$o$,
    $n$if _mkt_serial_flagged(l.serial) then v_hold := 'stolen';
      elsif v_hit is not null then v_hold := 'words';$n$,
    $m$elsif v_hit is not null then v_hold := 'words';$m$,

    $o$l.photos := '[]'::jsonb;$o$,
    $n$l.photos := '[]'::jsonb; l.serial_photo := null;$n$,
    $m$l.serial_photo := null;$m$);

  -- MicroMobility's own listings: no hold, staff are told at once
  perform pg_temp._web26d3_patch('public.staff_market_company_state(bigint,text,integer)',
    $o$if not found then raise exception 'MKT_GONE'; end if;$o$,
    $n$if not found then raise exception 'MKT_GONE'; end if;
  if p_action in ('publish', 'renew', 'live') then
    /* the number's lock only while the listing is not on sale: see the lock note of 20261226021000 (web26 d3) */
    if l.status in ('draft', 'expired', 'sold') then perform _mkt_serial_lock(l.serial); end if;
    perform _mkt_need_serial_clear(l.serial);
  end if;$n$,
    $m$perform _mkt_need_serial_clear(l.serial);$m$);
  perform pg_temp._web26d3_patch('public.staff_market_company_save(bigint,jsonb)',
    $o$if l.status <> 'draft' then perform _mkt_check(l); end if;$o$,
    $n$if l.status <> 'draft' then perform _mkt_check(l); end if;
  if l.status in ('live', 'reserved') then
    if l.serial is distinct from (select m.serial from market_listings m where m.id = l.id) then perform _mkt_serial_lock(l.serial); end if;
    perform _mkt_need_serial_clear(l.serial);
  end if;$n$,
    $m$perform _mkt_need_serial_clear(l.serial);$m$);
end $sale$;

-- ── 5. The daily job keeps a photo of a number, and lets go of it with the others ───────────────────────────────────
do $tick$
begin
  if not pg_temp._web26d3_on() then return; end if;
  perform pg_temp._web26d3_patch('public._mkt_tick()',
    -- a file stored a day ago is unused only when no listing names it, in its photos or as the photo of its number
    $o$where m.id = s.listing_id and m.photos ? s.name)$o$,
    $n$where m.id = s.listing_id and (m.photos ? s.name or m.serial_photo = s.name))$n$,
    $m$m.serial_photo = s.name$m$,

    -- the draft of a closed account
    $o$hold_reason = null, photos = '[]'::jsonb where id = l.id;$o$,
    $n$hold_reason = null, photos = '[]'::jsonb, serial_photo = null where id = l.id;$n$,
    $m$hold_reason = null, photos = '[]'::jsonb, serial_photo = null$m$,

    -- expired 60 days ago
    $o$deleted_at = now(), photos = '[]'::jsonb where id = l.id;$o$,
    $n$deleted_at = now(), photos = '[]'::jsonb, serial_photo = null where id = l.id;$n$,
    $m$deleted_at = now(), photos = '[]'::jsonb, serial_photo = null$m$,

    -- deleted 30 days ago, sold 60, hidden 180
    $o$where m.photos <> '[]'::jsonb$o$,
    $n$where (m.photos <> '[]'::jsonb or m.serial_photo is not null)$n$,
    $m$m.serial_photo is not null$m$,
    $o$update market_listings set photos = '[]'::jsonb where id = l.id;$o$,
    $n$update market_listings set photos = '[]'::jsonb, serial_photo = null where id = l.id;$n$,
    $m$update market_listings set photos = '[]'::jsonb, serial_photo = null$m$);
end $tick$;

-- ── 6. Staff: the listing's sheet, its actions, and a decision on a report ──────────────────────────────────────────
do $staff$
begin
  if not pg_temp._web26d3_on() then return; end if;

  -- serial_photo, serial_ok_at and serial_ok_by come with the row; is the number on the list now
  perform pg_temp._web26d3_patch('public._mkt_staff_listing(public.market_listings)',
    $o$'threads', (select count(*) from market_threads t where t.listing_id = l.id))$o$,
    $n$'serial_flagged', _mkt_serial_flagged(l.serial),
    'threads', (select count(*) from market_threads t where t.listing_id = l.id))$n$,
    $m$'serial_flagged', _mkt_serial_flagged(l.serial)$m$);

  -- Restore and Release: not while the number is on the list; a hold for it comes back with a listing that was hidden
  perform pg_temp._web26d3_patch('public.staff_market_listing_set(bigint,text,text)',
    $o$if l.status <> 'hidden' then raise exception 'MKT_STATE'; end if;$o$,
    $n$if l.status <> 'hidden' then raise exception 'MKT_STATE'; end if;
    perform _mkt_serial_lock(l.serial);
    perform _mkt_need_serial_clear(l.serial) where l.sold_at is null;$n$,
    $m$perform _mkt_need_serial_clear(l.serial) where l.sold_at is null;$m$,

    $o$in ('words', 'reports', 'serial')$o$,
    $n$in ('words', 'reports', 'serial', 'stolen')$n$,
    $m$in ('words', 'reports', 'serial', 'stolen')$m$,

    $o$if l.status <> 'held' or v_stopped then raise exception 'MKT_STATE'; end if;$o$,
    $n$if l.status <> 'held' or v_stopped then raise exception 'MKT_STATE'; end if;
    perform _mkt_serial_lock(l.serial) where l.hold_reason is distinct from 'staff';
    perform _mkt_need_serial_clear(l.serial);$n$,
    $m$perform _mkt_need_serial_clear(l.serial);$m$);

  -- upheld: the number goes on the list; opened again or dismissed: it comes off
  perform pg_temp._web26d3_patch('public.staff_market_report_set(bigint,text,text)',
    $o$v_note text := nullif(left(_ask_text(p_note), 300), '');$o$,
    $n$v_note text := nullif(left(_ask_text(p_note), 300), ''); v_was text;$n$,
    $m$v_was text;$m$,

    -- (Release holds the listing's row and then closes its reports: the number's lock comes before the report's row)
    $o$v_who := _ask_who();$o$,
    $n$v_who := _ask_who();
  perform _mkt_serial_lock(l.serial) from market_reports x join market_listings l on l.id = x.listing_id
    where x.id = p_report and x.reason = 'stolen';$n$,
    $m$perform _mkt_serial_lock(l.serial) from market_reports x$m$,

    $o$if not found then raise exception 'MKT_GONE'; end if;$o$,
    $n$if not found then raise exception 'MKT_GONE'; end if;
  v_was := r.status;$n$,
    $m$v_was := r.status;$m$,

    $o$perform _mkt_event('staff', v_who, 'report', 'report_set',$o$,
    $n$perform _mkt_serial_report(r, v_was, v_note, v_who);
  perform _mkt_event('staff', v_who, 'report', 'report_set',$n$,
    $m$perform _mkt_serial_report(r, v_was, v_note, v_who);$m$);
end $staff$;

-- ── 7. Ledger and checks ────────────────────────────────────────────────────────────────────────────────────────────
insert into supabase_migrations.schema_migrations (version, name)
select '20261226021000', 'web26_market_serials' where pg_temp._web26d3_on() is not null
on conflict (version) do nothing;

do $chk$
declare f text; r record; v_seq text;
begin
  if not pg_temp._web26d3_on() then return; end if;
  -- every patched function kept its owner, definer, search_path, volatility, arguments, answer and grants
  if pg_temp._web26d3_attrs() is distinct from current_setting('web26d3.was', true) then
    raise exception 'web26_market_serials: a patched function lost an attribute or a grant. Before: % After: %',
      current_setting('web26d3.was', true), pg_temp._web26d3_attrs();
  end if;
  foreach f in array pg_temp._web26d3_fns() || array['public._mkt_serial_flagged(text)', 'public._mkt_need_serial_clear(text)',
      'public._mkt_serial_flag(text,text,bigint,text,text)', 'public._mkt_serial_report(public.market_reports,text,text,text)',
      'public._mkt_serial_item(public.market_serial_flags)', 'public.staff_market_serials(text,integer,integer)',
      'public.staff_market_serial_set(text,text,bigint,text)', 'public.staff_market_serial_match(bigint,boolean,text,text,text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(f) and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception 'web26_market_serials: % is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
  end loop;
  -- one shape of each new function; the helpers for nobody outside, staff's three for signed-in accounts alone
  for r in select p.proname, count(*) as n, bool_or(has_function_privilege('anon', p.oid, 'execute')) as anon,
                  bool_or(has_function_privilege('authenticated', p.oid, 'execute')) as auth
             from pg_proc p where p.pronamespace = 'public'::regnamespace
              and p.proname in ('_mkt_serial_flagged', '_mkt_need_serial_clear', '_mkt_serial_flag', '_mkt_serial_report', '_mkt_serial_item',
                                'staff_market_serials', 'staff_market_serial_set', 'staff_market_serial_match') group by p.proname loop
    if r.n <> 1 then raise exception 'web26_market_serials: % has % shapes', r.proname, r.n; end if;
    if r.anon or r.auth <> (r.proname like 'staff\_%') then
      raise exception 'web26_market_serials: % is open to whom it should not be, or closed to staff', r.proname;
    end if;
  end loop;
  -- the list is reached through its functions only
  v_seq := pg_get_serial_sequence('public.market_serial_flags', 'id');
  foreach f in array array['anon', 'authenticated'] loop
    if has_table_privilege(f, 'public.market_serial_flags', 'select, insert, update, delete, truncate, references, trigger')
       or has_any_column_privilege(f, 'public.market_serial_flags', 'select, insert, update, references')
       or has_sequence_privilege(f, v_seq, 'usage, select, update') then
      raise exception 'web26_market_serials: % can reach the list', f;
    end if;
  end loop;
  if not (select relrowsecurity from pg_class where oid = 'public.market_serial_flags'::regclass)
     or exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'market_serial_flags') then
    raise exception 'web26_market_serials: the list has no row level security, or has a policy';
  end if;
  -- the new words may be written
  for r in select x.conname, pg_get_constraintdef(x.oid) as def, w.words
             from (values ('public.market_listings', 'hold_reason', array['stolen']), ('public.market_listings', 'hidden_hold', array['stolen']),
                          ('public.market_events', 'action', array['shop_logo', 'serial_ok', 'serial_no', 'serial_undo'])) w(tb, col, words)
             join pg_constraint x on x.conrelid = w.tb::regclass and x.contype = 'c' and pg_get_constraintdef(x.oid) like '%ARRAY[%'
              and x.conkey = array[(select a.attnum from pg_attribute a where a.attrelid = w.tb::regclass and a.attname = w.col)] loop
    if exists (select 1 from unnest(r.words) y where position(quote_literal(y) || '::text' in r.def) = 0) then
      raise exception 'web26_market_serials: % does not take the new words', r.conname;
    end if;
  end loop;
end $chk$;

drop function if exists pg_temp._web26d3_on();
drop function if exists pg_temp._web26d3_attrs();
drop function if exists pg_temp._web26d3_fns();
drop function if exists pg_temp._web26d3_allow(regclass, text, text[]);
drop function if exists pg_temp._web26d3_patch(text, text[]);

commit;

notify pgrst, 'reload schema';

-- check: select to_regclass('public.market_serial_flags') is not null as list, (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('_mkt_serial_flagged','_mkt_need_serial_clear','_mkt_serial_flag','_mkt_serial_report','_mkt_serial_item','staff_market_serials','staff_market_serial_set','staff_market_serial_match')) as functions_8, position('m.serial_photo = s.name' in pg_get_functiondef('public._mkt_tick()'::regprocedure)) > 0 as job_keeps_the_photo, position('''serial_photo'', true' in pg_get_functiondef('public.market_me(text,text)'::regprocedure)) > 0 as form_asks, (select name from supabase_migrations.schema_migrations where version = '20261226021000') as ledger;

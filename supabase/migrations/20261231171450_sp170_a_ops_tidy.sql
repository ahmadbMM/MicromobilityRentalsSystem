-- One access rule per table, role and action, and an index for every link between tables that had none (option 169, 2026-12-30).
--
-- Findings: Supabase's own advisers (scripts/db-advisors.mjs, splinter) over local copies of both databases:
--   multiple_permissive_policies on six tables, unindexed_foreign_keys on 45 links in production and 53 on staging.
--
-- RULES. Two permissive rules for one action are joined by OR, so each pair below becomes ONE rule that is the same OR,
-- written out. Nobody may read or write a row more or a row less than before.
--   table                                             action   before                                          after
--   saturday_code_rides, saturday_codes,              read     "staff read": is_staff()                        "staff read": is_staff()
--   session_partner_codes, session_partners                    OR "staff write" (for all): Bookings, edit      OR Bookings, edit
--                                                     insert,  "staff write" (for all): Bookings, edit         one rule each, the same test
--                                                     update,
--                                                     delete
--   market_categories                                 read     anon: visible                                   the same
--                                                              signed in: visible OR Marketplace, view         one rule, the same OR
--   site_content                                      read     anon: every key but the blocked words           the same
--                                                              signed in: that OR is_staff()                   one rule, the same OR
--   Writes to market_categories (none by table) and site_content (admins) are not touched. Table grants are not touched.
-- INDEXES. One plain index per link, named <link>_idx. The tables are small, so each takes milliseconds; the busiest table
-- (queue_entries) comes last. A link or table a database does not have is passed over, one that has an index already too.
--
-- No table, column or row is dropped or changed. This file stands alone: nothing in the apps needs it.
-- Roll back, rules: drop the rules named here and create the old pair again (the text is in the block "before" below).
-- Roll back, indexes: drop index public.<name>; nothing refers to them.
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main
begin;
set local lock_timeout = '5s';

do $idx$
declare p record; c record; n int := 0; v_cols text;
begin
  for p in select * from (values
    ('ask_pages','ask_pages_current_q_fkey'),
    ('ask_reactions','ask_reactions_customer_id_fkey'),
    ('ask_votes','ask_votes_customer_id_fkey'),
    ('circuit_challenges','circuit_challenges_badge_id_fkey'),
    ('circuit_laps','circuit_laps_session_id_fkey'),
    ('community_applications','community_applications_invited_by_fkey'),
    ('custom_bike_requests','custom_bike_requests_customer_id_fkey'),
    ('farm_codes','farm_codes_session_id_fkey'),
    ('hub_goals','hub_goals_badge_id_fkey'),
    ('hub_open_log','hub_open_log_customer_id_fkey'),
    ('hub_photo_reacts','hub_photo_reacts_customer_id_fkey'),
    ('market_check_requests','market_check_requests_customer_id_fkey'),
    ('market_listings','market_listings_sold_thread_id_fkey'),
    ('market_serial_flags','market_serial_flags_report_id_fkey'),
    ('member_prefs','member_prefs_shown_title_id_fkey'),
    ('mentor_checks','mentor_checks_customer_id_fkey'),
    ('merch_releases','merch_releases_session_id_fkey'),
    ('part_timer_clock','part_timer_clock_place_id_fkey'),
    ('part_timer_clock','part_timer_clock_session_id_fkey'),
    ('part_timer_clock','part_timer_clock_vh_id_fkey'),
    ('part_timer_shifts','part_timer_shifts_kind_id_fkey'),
    ('part_timers','part_timers_kind_id_fkey'),
    ('part_timers','part_timers_place_id_fkey'),
    ('passkey_challenges','passkey_challenges_customer_id_fkey'),
    ('promo_codes','promo_codes_volunteer_session_id_fkey'),
    ('race_result_favs','race_result_favs_result_id_fkey'),
    ('race_result_seen','race_result_seen_result_id_fkey'),
    ('race_results','race_results_badge_id_fkey'),
    ('ride_distances','ride_distances_session_id_fkey'),
    ('rotm_rounds','rotm_rounds_title_id_fkey'),
    ('rotm_rounds','rotm_rounds_winner_id_fkey'),
    ('rotm_votes','rotm_votes_choice_id_fkey'),
    ('rotm_votes','rotm_votes_voter_id_fkey'),
    ('saturday_code_rides','saturday_code_rides_code_fkey'),
    ('squads','squads_created_by_fkey'),
    ('store_credit_notes','store_credit_notes_return_id_fkey'),
    ('store_orders','store_orders_gift_card_id_fkey'),
    ('store_orders','store_orders_quote_id_fkey'),
    ('store_quotes','store_quotes_order_id_fkey'),
    ('store_stock_moves','store_stock_moves_supplier_id_fkey'),
    ('store_stock_requests','store_stock_requests_product_id_fkey'),
    ('till_sessions','till_sessions_session_id_fkey'),
    ('vendor_bookings','vendor_bookings_requested_by_fkey'),
    ('vendor_feedback','vendor_feedback_submitted_by_fkey'),
    ('vendor_series','vendor_series_requested_by_fkey'),
    ('vendor_venues','vendor_venues_tier_id_fkey'),
    ('volunteer_feedback','volunteer_feedback_customer_id_fkey'),
    ('volunteer_guardians','volunteer_guardians_session_id_fkey'),
    ('volunteer_updates','volunteer_updates_session_id_fkey'),
    ('wpass_devices','wpass_devices_platform_serial_fkey'),
    ('xp_purchases','xp_purchases_pack_id_fkey'),
    ('queue_entries','queue_entries_ride_code_fkey'),
    ('staff','staff_volunteer_session_fkey')
  ) v(tbl, fk) loop
    select k.conrelid, k.conkey into c from pg_constraint k
     where k.conrelid = to_regclass('public.' || quote_ident(p.tbl)) and k.conname = p.fk and k.contype = 'f';
    if not found then raise notice '%: no such link here', p.fk; continue; end if;
    if exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indisvalid and i.indpred is null
                and (string_to_array(i.indkey::text, ' ')::int2[])[1:cardinality(c.conkey)] = c.conkey) then continue; end if;
    select string_agg(quote_ident(a.attname), ', ' order by u.ord) into v_cols
      from unnest(c.conkey) with ordinality u(num, ord) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.num;
    execute format('create index if not exists %I on public.%I (%s)', regexp_replace(p.fk, '_fkey$', '_fk_idx'), p.tbl, v_cols);
    n := n + 1;
  end loop;
  raise notice '% indexes made', n;
end $idx$;

do $pol$
declare t text; r record;
  q constant text := '( SELECT _staff_mod(''queue''::text, true) AS _staff_mod)';
  s constant text := '( SELECT is_staff() AS is_staff)';
begin
  foreach t in array array['saturday_code_rides', 'saturday_codes', 'session_partner_codes', 'session_partners'] loop
    if to_regclass('public.' || t) is null then raise notice '%: not here', t; continue; end if;
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'staff write') then
      raise notice '%: already one rule each', t; continue;
    end if;
    -- before: exactly these two, or nothing is touched
    if (select count(*) from pg_policies where schemaname = 'public' and tablename = t) <> 2
       or not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'staff read' and cmd = 'SELECT'
                       and permissive = 'PERMISSIVE' and roles = '{public}' and qual = s and with_check is null)
       or not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'staff write' and cmd = 'ALL'
                       and permissive = 'PERMISSIVE' and roles = '{public}' and qual = q and with_check = q) then
      raise exception '%: its rules are not the two this file was written for', t;
    end if;
    execute format('drop policy "staff write" on public.%I', t);
    execute format('alter policy "staff read" on public.%I using ((select public.is_staff()) or (select public._staff_mod(''queue'', true)))', t);
    execute format('create policy "staff insert" on public.%I for insert with check ((select public._staff_mod(''queue'', true)))', t);
    execute format('create policy "staff update" on public.%I for update using ((select public._staff_mod(''queue'', true))) with check ((select public._staff_mod(''queue'', true)))', t);
    execute format('create policy "staff delete" on public.%I for delete using ((select public._staff_mod(''queue'', true)))', t);
  end loop;

  for r in select * from (values
    ('market_categories', 'market categories read', 'market categories staff read', 'visible',
     '( SELECT _staff_mod(''market''::text, false) AS _staff_mod)', '(visible or (select public._staff_mod(''market'', false)))'),
    ('site_content', 'site content public read', 'site content staff read', '(key <> ''marketplace.blocked_words''::text)',
     s, '(key <> ''marketplace.blocked_words'' or (select public.is_staff()))')
  ) v(tbl, pub, stf, pub_q, stf_q, new_q) loop
    if to_regclass('public.' || r.tbl) is null then raise notice '%: not here', r.tbl; continue; end if;
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = r.tbl and policyname = r.pub and roles = '{anon}') then
      raise notice '%: already one rule each', r.tbl; continue;
    end if;
    if (select count(*) from pg_policies where schemaname = 'public' and tablename = r.tbl and cmd in ('SELECT', 'ALL')) <> 2
       or not exists (select 1 from pg_policies where schemaname = 'public' and tablename = r.tbl and policyname = r.pub and cmd = 'SELECT'
                       and permissive = 'PERMISSIVE' and roles = '{anon,authenticated}' and qual = r.pub_q)
       or not exists (select 1 from pg_policies where schemaname = 'public' and tablename = r.tbl and policyname = r.stf and cmd = 'SELECT'
                       and permissive = 'PERMISSIVE' and roles = '{authenticated}' and qual = r.stf_q) then
      raise exception '%: its reading rules are not the two this file was written for', r.tbl;
    end if;
    execute format('alter policy %I on public.%I to anon', r.pub, r.tbl);
    execute format('alter policy %I on public.%I using (%s)', r.stf, r.tbl, r.new_q);
  end loop;
end $pol$;

-- after: no table left with two permissive rules for one action and one of the roles that call the API
do $chk$
declare v text;
begin
  select string_agg(distinct x.tablename || ' ' || a.act, ', ') into v
    from (select tablename, act, rol from pg_policies p, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) act, unnest(array['anon', 'authenticated']) rol
           where schemaname = 'public' and permissive = 'PERMISSIVE' and p.cmd in (act, 'ALL') and p.roles && array['public', rol]::name[]
             and tablename in ('saturday_code_rides', 'saturday_codes', 'session_partner_codes', 'session_partners', 'market_categories', 'site_content')
           group by tablename, act, rol having count(*) > 1) x(tablename, act, rol), lateral (select x.act) a(act);
  if v is not null then raise exception 'still two rules: %', v; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231171450', 'sp170_a_ops_tidy')
on conflict (version) do nothing;

commit;

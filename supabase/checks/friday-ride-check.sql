-- Read only. After migration 20261206230000_friday_ride: the Friday Ride tag, the fri kind, and the doors that keep it
-- from anyone without the tag. Expect: the tag row locked and not auto-granted; the five functions SECURITY DEFINER with a
-- search_path and naming 'fri' (calendar_feed still naming 'ktbus'); rider_sessions and volunteer_opportunities skipping required_tag_id rows; the
-- queue_public view leaving fri rows out and still readable by anon; the promo constraint naming fri; eleven kind:fri push
-- words; the ledger row. Once staff make a Friday Ride: each fri session tag-gated (required_tag_id tag_friday),
-- members only (open_to_all false), its kind and certificate name, and the fare a booking on it gets (as the Wednesday
-- ride: 57.5 Hybrid, 75 Road, null for an own bike). Nothing here writes.
select id, slug, name, color, locked, auto_grant from public.tags where id = 'tag_friday';
select count(*) as holders, count(*) filter (where public._member_active(ct.customer_id)) as holders_who_are_members
  from public.customer_tags ct where ct.tag_id = 'tag_friday' and public._ctag_active(ct.starts_at, ct.expires_at);
select p.proname, p.prosecdef, p.proconfig, p.prosrc like '%''fri''%' as knows_fri,
       p.prosrc like '%''ktbus''%' as knows_ktbus, p.prosrc like '%required_tag_id is null%' as skips_private
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('_session_kind', '_vol_sess_name', 'booking_late', 'calendar_feed', 'list_sessions', 'rider_sessions', 'volunteer_opportunities')
 order by p.proname;
select pg_get_viewdef('public.queue_public'::regclass) like '%''fri''%' as view_skips_fri,
       has_table_privilege('anon', 'public.queue_public', 'SELECT') as anon_reads_view;
select pg_get_constraintdef(c.oid) like '%''fri''%' as promo_knows_fri
  from pg_constraint c where c.conname = 'promo_codes_ride_kind_known';
select count(*) as push_words_fri from public.push_words where key = 'kind:fri';
select version, name from supabase_migrations.schema_migrations where version = '20261206230000';
-- every Friday Ride must be tag-gated and members only; a row here with gated = false or open_to_all true is a leak
select s.id, s.status, s.required_tag_id = 'tag_friday' as gated, s.open_to_all, s.paid_ride, s.price, s.needs_approval,
       s.capacity, public._session_kind(s.id) as kind, public._vol_sess_name(s.id) as cert_name,
       public._fare_now(s.id, null, 'Hybrid') as hybrid, public._fare_now(s.id, null, 'Road') as road,
       public._fare_now(s.id, null, 'Own') as own
  from public.sessions s where s.ride_kind = 'fri' or s.id like '%-fr' order by s.id limit 20;
-- what an anonymous caller is sent: no Friday Ride from the Petromin form's list or the bookings view (expect 0 and 0)
select (select count(*) from jsonb_array_elements(public.rider_sessions('fri'))) as rider_sessions_fri,
       (select count(*) from public.queue_public q join public.sessions s on s.id = q.session_id where s.ride_kind = 'fri') as view_rows_fri;

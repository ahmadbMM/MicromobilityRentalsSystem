-- ============================================================================
-- The T100 race open to everyone, and the Friday Ride shown to everyone but booked by its tag's holders alone.
--
-- The user, 2026-12-10: "allow everyone to be able to register in the t100 race in the website, for the friday ride i
-- want it to under the micromobility experiences card and only people with the tag to be able to register for it"; then
-- their picks: the Friday Ride is seen by everyone, its tag's holders book it whether or not they are members, and it
-- has no bike step.
--
--   1. _community_booking_gate: a t100r date no longer asks for a member or a T100 tag holder (20261210120000 let
--      _t100_holder through): anyone signed in registers. _ktri_entry_guard still waits for staff's switch (T100_OFF)
--      and keeps one place per person.
--      A fri date: a rider's own booking (or a booking moved onto one) is refused unless the rider holds tag_friday
--      (FRI_TAG), member or not; a holder passes the members check. Staff are never refused.
--      The function is patched where it stands (its live text, the two lines below), so every other rule in it stays;
--      CREATE OR REPLACE from pg_get_functiondef keeps SECURITY DEFINER and the search_path.
--   2. fri_holder(p_id, p_token): the app's and the website's question "may I book the Friday Ride?", with the
--      rider's own token, as t100_member.
--   3. No session changes here beyond dropping required_tag_id from any fri session (none existed on 2026-12-10): the
--      app no longer writes it, so list_sessions and the table's RLS hand the Friday Ride to everyone.
--
-- Undo: re-run 20261210120000's gate line (the t100r/_t100_holder clause), drop the fri block, drop function
--       public.fri_holder(text, text).
-- ============================================================================
begin;
set local lock_timeout = '5s';

create or replace function public._fri_holder(p_customer text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select p_customer is not null and exists (
    select 1 from customer_tags ct
     where ct.customer_id = p_customer and ct.tag_id = 'tag_friday'
       and _ctag_active(ct.starts_at, ct.expires_at));
$function$;
revoke all on function public._fri_holder(text) from public, anon, authenticated;

create or replace function public.fri_holder(p_id text, p_token text)
 returns boolean
 language plpgsql
 stable security definer
 set search_path to 'public', 'extensions'
as $function$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return false;
  end if;
  return _fri_holder(p_id);
end $function$;
revoke all on function public.fri_holder(text, text) from public;
grant execute on function public.fri_holder(text, text) to anon, authenticated;

do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('public._community_booking_gate()'::regprocedure);
  n := replace(d,
    E'     and not (coalesce(s.ride_kind, '''') = ''t100r'' and _t100_holder(new.customer_id))   -- 20261210120000\n',
    E'     -- the T100 race is open to everyone; the Friday Ride''s tag decides above (20261210180000)\n'
    || E'     and coalesce(s.ride_kind, '''') not in (''t100r'', ''fri'')\n');
  if n = d then raise exception 'gate: the t100r line was not found'; end if;
  d := n;
  n := replace(d,
    E'  if s.id is not null\n     and s.event_kind = ''community''\n     and coalesce(s.open_to_all, false) = false\n',
    E'  -- The Friday Ride (20261210180000): seen by everyone, booked by a holder of its tag alone, member or not.\n'
    || E'  if s.id is not null and coalesce(s.ride_kind, '''') = ''fri'' and not is_staff()\n'
    || E'     and (tg_op = ''INSERT'' or old.session_id is distinct from new.session_id)\n'
    || E'     and not _fri_holder(new.customer_id) then\n'
    || E'    raise exception ''The Friday Ride is for Friday Ride tag holders.'' using detail = ''FRI_TAG'';\n'
    || E'  end if;\n'
    || E'  if s.id is not null\n     and s.event_kind = ''community''\n     and coalesce(s.open_to_all, false) = false\n');
  if n = d then raise exception 'gate: the members check was not found'; end if;
  execute n;
end $do$;

update public.sessions set required_tag_id = null where ride_kind = 'fri' and required_tag_id is not null;

commit;

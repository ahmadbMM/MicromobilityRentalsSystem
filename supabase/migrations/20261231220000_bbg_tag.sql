-- ============================================================================
-- The BBG tag (the user, 2026-12-31: "create a new bagde called BBG it's for the owners, they can see do and get
-- everything for free they have access and visibility to everything"; and their picks: the booking side only, a place
-- always confirmed, lockers, merch and the guests they book free too, seen by staff and by the owner).
--
-- A locked system tag, given by hand to an owner's rider account. It opens nothing on the staff side: no staff login, no
-- staff screen and no other rider's details follow from it. While a grant is active its holder:
--   * pays nothing: every session, every bike type (Road Carbon too), every rider they book, add-ons, lockers, merch;
--   * sees and books every session: another tag's, one not revealed yet, members first, a kind of ride for one group;
--   * always gets a place: past the limit, a full or closed bike type, before the booking opens, after staff closed it,
--     with no approval. A cancelled, draft, deleted or finished session stays out of reach.
-- What stays for them: women-only and other gender sessions, ages, the waiver, a shirt size or race details a session
-- asks for, the riders-per-booking caps, one place each where a session says so, and staff's Stop bookings switch.
--
-- 1. tag_bbg (slug bbg, given and taken by admins only). Stops when another tag has that slug.
-- 2. _is_bbg(customer), _bbg_pass(customer, booked by): the two questions every rule below asks.
-- 3. The rules, each patched in place from its live text; a rule whose line is not found once stops the whole file.
-- 4. customer_profile: a column more, perks ('bbg' or null). Made again, since its columns change.
-- 5. staff_set_bbg: staff_set_staff_tag on tag_bbg, admins only.
-- 6. _bbg_locker: a locker of theirs is on the house, whichever door books it.
-- 7. The online store's checkout, where it exists (staging): their basket is free, gift cards aside (they are money).
--
-- Rollback: delete the grants (customer_tags where tag_id = 'tag_bbg'): every line here then answers as before.
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

do $$
begin
  if exists (select 1 from public.tags where lower(slug) = 'bbg' and id <> 'tag_bbg') then
    raise exception 'another tag already has the slug bbg: rename its slug first, or its holders would get everything free';
  end if;
end $$;

insert into public.tags (id, slug, name, color, description, auto_grant, locked, settings, created_at)
values ('tag_bbg', 'bbg', 'BBG', '#8a6416',
        'An owner. Everything on the house: every session and bike, the riders they book, add-ons, lockers and merch. They see every session and always get a place.',
        false, true, '{"give": "admin"}'::jsonb, (extract(epoch from now()) * 1000)::bigint)
on conflict (id) do nothing;

create or replace function public._is_bbg(p_customer text)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select p_customer is not null and exists (
    select 1
      from customer_tags ct
      join tags tg on tg.id = ct.tag_id
     where ct.customer_id = p_customer
       and lower(tg.slug) = 'bbg'
       and _ctag_active(ct.starts_at, ct.expires_at));
$$;
revoke execute on function public._is_bbg(text) from public, anon, authenticated;
grant execute on function public._is_bbg(text) to service_role;

-- an owner's own booking, or one an owner makes for a friend's account
create or replace function public._bbg_pass(p_customer text, p_booked_by text)
returns boolean
language sql stable security definer set search_path to 'public'
as $$ select _is_bbg(p_customer) or _is_bbg(p_booked_by); $$;
revoke execute on function public._bbg_pass(text, text) from public, anon, authenticated;
grant execute on function public._bbg_pass(text, text) to service_role;

-- One line of a live function for another: the line must be there exactly p_times times.
create function pg_temp._bbg_swap(p_fn text, p_pairs text[])
returns void language plpgsql as $f$
declare d text := pg_get_functiondef(p_fn::regprocedure); i int; n int; o text;
begin
  if position('_bbg_pass(' in d) > 0 or position('_is_bbg(' in d) > 0 or position('''tag_bbg''' in d) > 0 or position('20261231220000' in d) > 0 then return; end if;   -- done before
  for i in 1 .. array_length(p_pairs, 1) loop
    o := p_pairs[i][1];
    n := (length(d) - length(replace(d, o, ''))) / length(o);
    if n <> p_pairs[i][3]::int then raise exception '%: line % found % times, not %', p_fn, i, n, p_pairs[i][3]; end if;
    d := replace(d, o, p_pairs[i][2]);
  end loop;
  execute d;
end $f$;


-- What it costs: nothing
select pg_temp._bbg_swap('public._tag_house(text, text)', array[
    array[$o$when _is_vvip(p_customer) then 'all'$o$, $o$when _is_bbg(p_customer) then 'all'   -- an owner (20261231220000)
    when _is_vvip(p_customer) then 'all'$o$, '1']]);
select pg_temp._bbg_swap('public._house_earned(text, text, text, text)', array[
    array[$o$and lower(btrim(coalesce(c.name, ''))) = lower(btrim(coalesce(p_name, '')))$o$, $o$and (_is_bbg(c.id) or lower(btrim(coalesce(c.name, ''))) = lower(btrim(coalesce(p_name, ''))))   -- an owner's guests too$o$, '1']]);
select pg_temp._bbg_swap('public._apply_default_pay()', array[
    array[$o$begin
  if new.customer_id is not null and coalesce(new.paid, false)$o$, $o$begin
  -- an owner's booking, each rider they book, a friend's account too (20261231220000): never over money already paid
  if coalesce(new.status, '') not in ('cancelled', 'removed')
     and not (coalesce(new.paid, false) and coalesce(new.price, 0) > 0)
     and _bbg_pass(new.customer_id, new.booked_by) then
    new.paid := true;
    new.price := 0;
    new.promo_code := null;
    return new;
  end if;
  if new.customer_id is not null and coalesce(new.paid, false)$o$, '1']]);
select pg_temp._bbg_swap('public._price_by_rules(queue_entries, text)', array[
    array[$o$if _house_earned(n.customer_id, n.name, n.type_preference, n.session_id) then$o$, $o$if _house_earned(n.customer_id, n.name, n.type_preference, n.session_id) or _is_bbg(n.booked_by) then$o$, '1']]);
select pg_temp._bbg_swap('public._addons_price_snapshot()', array[
    array[$o$pr numeric; changed boolean := false; staff boolean;$o$, $o$pr numeric; changed boolean := false; staff boolean; bbg boolean;$o$, '1'],
    array[$o$  staff := (select is_staff());$o$, $o$  staff := (select is_staff());
  -- an owner's add-ons, while the booking is live and was not paid with money (20261231220000)
  bbg := coalesce(new.status, '') in ('waiting', 'waitlist', 'active')
         and not (coalesce(new.paid, false) and coalesce(new.price, 0) > 0)
         and _bbg_pass(new.customer_id, new.booked_by);$o$, '1'],
    array[$o$    outv := outv || jsonb_build_array(o);
$o$, $o$    if bbg and o -> 'p' is distinct from '0'::jsonb then o := o || jsonb_build_object('p', 0); changed := true; end if;
    outv := outv || jsonb_build_array(o);
$o$, '1']]);

-- Every bike type
select pg_temp._bbg_swap('public._vip_no_carbon()', array[
    array[$o$if not is_staff() and (_is_vip($o$, $o$if not is_staff() and not _is_bbg(new.customer_id) and (_is_vip($o$, '1']]);
select pg_temp._bbg_swap('public._type_room_else(sessions, text, text)', array[
    array[$o$if _is_vip(p_cust) or _is_vvip(p_cust) then$o$, $o$if not _is_bbg(p_cust) and (_is_vip(p_cust) or _is_vvip(p_cust)) then$o$, '1']]);

-- Every group's rides and pages
select pg_temp._bbg_swap('public._member_active(text)', array[
    array[$o$ct.tag_id = 'tag_saturday'$o$, $o$ct.tag_id in ('tag_saturday', 'tag_bbg')$o$, '1']]);
select pg_temp._bbg_swap('public._vlap_holder(text)', array[
    array[$o$ct.tag_id = 'tag_vlap'$o$, $o$ct.tag_id in ('tag_vlap', 'tag_bbg')$o$, '1']]);
select pg_temp._bbg_swap('public._fri_holder(text)', array[
    array[$o$ct.tag_id = 'tag_friday'$o$, $o$ct.tag_id in ('tag_friday', 'tag_bbg')$o$, '1']]);
select pg_temp._bbg_swap('public._petromin_holder(text)', array[
    array[$o$ct.tag_id = 'tag_petromin'$o$, $o$ct.tag_id in ('tag_petromin', 'tag_bbg')$o$, '1']]);
select pg_temp._bbg_swap('public.community_member(text, text)', array[
    array[$o$  return exists ($o$, $o$  return _is_bbg(p_id) or exists ($o$, '1']]);
select pg_temp._bbg_swap('public.vlap_member(text, text)', array[
    array[$o$  return _vlap_holder(p_id) or$o$, $o$  return _vlap_holder(p_id) or _is_bbg(p_id) or$o$, '1']]);
select pg_temp._bbg_swap('public.t100_member(text, text)', array[
    array[$o$  return _t100_holder(p_id) or$o$, $o$  return _t100_holder(p_id) or _is_bbg(p_id) or$o$, '1']]);
select pg_temp._bbg_swap('public.member_area(text, text)', array[
    array[$o$  if not found then return jsonb_build_object('ok', true, 'member', false$o$, $o$  if not found and not _is_bbg(p_id) then return jsonb_build_object('ok', true, 'member', false$o$, '1'],
    array[$o$       and (s.required_tag_id is null
$o$, $o$       and (s.required_tag_id is null or _is_bbg(p_id)
$o$, '1']]);
select pg_temp._bbg_swap('public.customer_community_me(text, text)', array[
    array[$o$'member', exists ($o$, $o$'member', _is_bbg(p_id) or exists ($o$, '1']]);
select pg_temp._bbg_swap('public.customer_book_kt_trans(text, text, text, text, text, boolean, text, text)', array[
    array[$o$  if not exists (select 1 from customer_tags ct join tags tg$o$, $o$  if not _is_bbg(p_id) and not exists (select 1 from customer_tags ct join tags tg$o$, '1']]);
select pg_temp._bbg_swap('public._ktri_entry_guard()', array[
    array[$o$and not _t100_on() then$o$, $o$and not _t100_on() and not _bbg_pass(new.customer_id, new.booked_by) then$o$, '1'],
    array[$o$      if not exists (select 1 from customer_tags ct$o$, $o$      if not _is_bbg(new.customer_id) and not exists (select 1 from customer_tags ct$o$, '1']]);
select pg_temp._bbg_swap('public.list_sessions(text, text, date)', array[
    array[$o$  mine boolean := p_id is not null and p_token is not null and _cust_token_ok(p_id, p_token);$o$, $o$  mine boolean := p_id is not null and p_token is not null and _cust_token_ok(p_id, p_token);
  bbg boolean := mine and _is_bbg(p_id);   -- an owner sees every session, as it will be shown (20261231220000)$o$, '1'],
    array[$o$where (x.required_tag_id is null
$o$, $o$where (x.required_tag_id is null or (bbg and x.status <> 'deleted' and not coalesce(x.draft, false))
$o$, '1'],
    array[$o$if s.reveal_at is not null and s.reveal_at > now() then$o$, $o$if s.reveal_at is not null and s.reveal_at > now() and not bbg then$o$, '1']]);
select pg_temp._bbg_swap('public.my_gated_sessions(text, text)', array[
    array[$o$     where l.required_tag_id is not null
$o$, $o$     where l.required_tag_id is not null
        or (_is_bbg(p_id) and l.reveal_at > now())   -- what the open list masks
$o$, '1']]);
select pg_temp._bbg_swap('public.session_places(text, text)', array[
    array[$o$        and not (x.reveal_at is not null and x.reveal_at > now()
$o$, $o$        and not (not (mine and _is_bbg(p_id)) and x.reveal_at is not null and x.reveal_at > now()
$o$, '1'],
    array[$o$        and (x.required_tag_id is null
$o$, $o$        and (x.required_tag_id is null or (mine and _is_bbg(p_id))
$o$, '1']]);

-- Always a place. Three of these run with the caller's rights, so the question comes after their staff line, never in it
select pg_temp._bbg_swap('public._community_booking_gate()', array[
    array[$o$  -- A Saturday Social Ride (20261108120000)$o$, $o$  if _bbg_pass(new.customer_id, case when tg_op = 'INSERT' then new.booked_by end) then return new; end if;   -- an owner, or a friend they bring (20261231220000)
  -- A Saturday Social Ride (20261108120000)$o$, '1']]);
select pg_temp._bbg_swap('public._members_first_guard()', array[
    array[$o$  if new.customer_id is not null and _member_active(new.customer_id) then return new; end if;$o$, $o$  if _bbg_pass(new.customer_id, case when tg_op = 'INSERT' then new.booked_by end) then return new; end if;
  if new.customer_id is not null and _member_active(new.customer_id) then return new; end if;$o$, '1']]);
select pg_temp._bbg_swap('public._booking_window_guard()', array[
    array[$o$  if is_staff() then return new; end if;
$o$, $o$  if is_staff() then return new; end if;
  if _bbg_pass(new.customer_id, case when tg_op = 'INSERT' then new.booked_by end) then return new; end if;   -- an owner (20261231220000)
$o$, '1']]);
select pg_temp._bbg_swap('public._type_closed_guard()', array[
    array[$o$  if is_staff() then return new; end if;
$o$, $o$  if is_staff() then return new; end if;
  if _bbg_pass(new.customer_id, case when tg_op = 'INSERT' then new.booked_by end) then return new; end if;   -- an owner (20261231220000)
$o$, '1']]);
select pg_temp._bbg_swap('public._capacity_guard()', array[
    array[$o$  if new.status='waiting' and not is_staff() then
$o$, $o$  if new.status='waiting' and not is_staff() then
    if _bbg_pass(new.customer_id, case when tg_op = 'INSERT' then new.booked_by end) then return new; end if;   -- an owner: past the limit too (20261231220000)
$o$, '1']]);
select pg_temp._bbg_swap('public._out_bikes_guard()', array[
    array[$o$  if coalesce(new.status, '') <> 'waiting' or (select is_staff()) then return new; end if;
$o$, $o$  if coalesce(new.status, '') <> 'waiting' or (select is_staff()) then return new; end if;
  if _bbg_pass(new.customer_id, case when tg_op = 'INSERT' then new.booked_by end) then return new; end if;   -- an owner (20261231220000)
$o$, '1']]);
select pg_temp._bbg_swap('public._type_full_guard()', array[
    array[$o$  _staff := (select is_staff());
$o$, $o$  _staff := (select is_staff());
  if not _staff and _bbg_pass(new.customer_id, case when tg_op = 'INSERT' then new.booked_by end) then return new; end if;   -- an owner (20261231220000)
$o$, '1']]);
select pg_temp._bbg_swap('public._approval_guard()', array[
    array[$o$    if new.approval is not null and new.approval <> 'pending' and not is_staff() then
$o$, $o$    if new.approval = 'approved' and _bbg_pass(new.customer_id, case when tg_op = 'INSERT' then new.booked_by end) then return new; end if;   -- an owner waits for no one (20261231220000)
    if new.approval is not null and new.approval <> 'pending' and not is_staff() then
$o$, '1']]);
select pg_temp._bbg_swap('public.customer_create_booking(text, text, jsonb)', array[
    array[$o$_petro boolean; _nm text; _ended boolean;
$o$, $o$_petro boolean; _nm text; _ended boolean;
  _bbg boolean := false;   -- an owner's account (20261231220000)
$o$, '1'],
    array[$o$  if cardinality(coalesce(_customer_asks(p_id)$o$, $o$  _bbg := _is_bbg(p_id);
  if cardinality(coalesce(_customer_asks(p_id)$o$, '1'],
    array[$o$     or (sessions.status = 'closed' and _farm_code_on(sessions.id)))$o$, $o$     or (sessions.status = 'closed' and _bbg and sessions.cancelled_at is null and sessions.ride_status is distinct from 'cancelled' and not coalesce(sessions.draft, false))
     or (sessions.status = 'closed' and _farm_code_on(sessions.id)))$o$, '1'],
    array[$o$  if s.required_tag_id is not null and not exists ($o$, $o$  if not _bbg and s.required_tag_id is not null and not exists ($o$, '1'],
    array[$o$  _status := case when coalesce(s.status,'') = 'full'$o$, $o$  _status := case when not _bbg and coalesce(s.status,'') = 'full'$o$, '1'],
    array[$o$    _paid := (_i = 0 and _house_first);$o$, $o$    _paid := _bbg or (_i = 0 and _house_first);$o$, '1'],
    array[$o$case when _appr then 'pending' else null end,$o$, $o$case when _appr then case when _bbg then 'approved' else 'pending' end else null end,$o$, '1']]);
select pg_temp._bbg_swap('public.customer_booking_update(text, text, text, jsonb)', array[
    array[$o$_ownc boolean; _had_offer boolean := false;   -- (20261119000200)
$o$, $o$_ownc boolean; _had_offer boolean := false;   -- (20261119000200)
  _bbg boolean := false; _bbgg boolean := false;   -- an owner's account; a place an owner booked for this one (20261231220000)
$o$, '1'],
    array[$o$  select * into _cu from customers where customers.id = p_id;
$o$, $o$  select * into _cu from customers where customers.id = p_id;
  _bbg := _is_bbg(p_id); _bbgg := _is_bbg(q.booked_by);
$o$, '1'],
    array[$o$       or coalesce(_to.status,'') not in ('open','full')
$o$, $o$       or (coalesce(_to.status,'') not in ('open','full')
           and not (_bbg and _to.status = 'closed' and _to.cancelled_at is null and _to.ride_status is distinct from 'cancelled' and not coalesce(_to.draft, false)))
$o$, '1'],
    array[$o$(_to.required_tag_id is not null and not exists ($o$, $o$(not _bbg and _to.required_tag_id is not null and not exists ($o$, '1'],
    array[$o$case when coalesce(_to.status,'') = 'full' or$o$, $o$case when (coalesce(_to.status,'') = 'full' and not _bbg) or$o$, '1'],
    array[$o$    if _new_status = 'waiting' then
$o$, $o$    if _new_status = 'waiting' and not _bbg then
$o$, '1'],
    array[$o$coalesce(_at.status,'') not in ('open','full') or _at.session_date < _today
$o$, $o$(coalesce(_at.status,'') not in ('open','full')
                             and not (_bbg and _at.status = 'closed' and _at.cancelled_at is null and _at.ride_status is distinct from 'cancelled' and not coalesce(_at.draft, false)))
       or _at.session_date < _today
$o$, '1'],
    array[$o$    if _at.required_tag_id is not null and not exists ($o$, $o$    if not _bbg and _at.required_tag_id is not null and not exists ($o$, '1'],
    array[$o$      if not coalesce(_at.open_to_all,false)
$o$, $o$      if not _bbg and not coalesce(_at.open_to_all,false)
$o$, '1'],
    array[$o$case when _want = 'waiting' and _session_has_room(q.session_id, q.type_preference, q.id)
$o$, $o$case when _bbg or (_want = 'waiting' and _session_has_room(q.session_id, q.type_preference, q.id))
$o$, '1'],
    array[$o$_reapprove := coalesce(_at.needs_approval, false);$o$, $o$_reapprove := coalesce(_at.needs_approval, false) and not _bbg;$o$, '1'],
    array[$o$  -- A paid booking keeps what it paid: it moves only$o$, $o$  if _bbg or _bbgg then _unpay := false; end if;   -- every rider an owner booked stays free
  -- A paid booking keeps what it paid: it moves only$o$, '1'],
    array[$o$              and (_is_vip(p_id) or$o$, $o$              and (_bbg or _is_vip(p_id) or$o$, '1'],
    array[$o$     and not _session_has_room(q.session_id, _type, q.id) then$o$, $o$     and not _bbg and not _session_has_room(q.session_id, _type, q.id) then$o$, '1'],
    array[$o$     and not _out_bikes_room(q.session_id, _type, q.id, true) then$o$, $o$     and not _bbg and not _out_bikes_room(q.session_id, _type, q.id, true) then$o$, '1']]);

-- Lockers. A free ride's row reads paid, which kept its rider from holding or changing a locker with it
select pg_temp._bbg_swap('public.customer_locker_reserve(text, text, text[], text, text[])', array[
    array[$o$not in ('waiting', 'waitlist') or coalesce(q.paid, false) then$o$, $o$not in ('waiting', 'waitlist') or (coalesce(q.paid, false) and not (coalesce(q.price, 0) = 0 and _is_bbg(p_id))) then$o$, '1']]);
select pg_temp._bbg_swap('public.customer_locker_change(text, text, uuid, text, text)', array[
    array[$o$  if r.booking_id is not null and coalesce((select e.paid$o$, $o$  if r.booking_id is not null and not (r.house and _is_bbg(p_id)) and coalesce((select e.paid$o$, '1']]);
select pg_temp._bbg_swap('public.customer_locker_book(text, text, date, text, text[], text, text[])', array[
    array[$o$  fee := _lk_price(p_period);
$o$, $o$  fee := _lk_price(p_period);
  if _is_bbg(p_id) then fee := 0; p_pay := 'desk'; end if;   -- an owner's locker: nothing to pay (20261231220000)
$o$, '1']]);

create or replace function public._bbg_locker()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  if _bbg_pass(new.customer_id, (select q.booked_by from queue_entries q where q.id = new.booking_id)) then
    new.price := 0;
    new.house := true;
  end if;
  return new;
end $$;
revoke execute on function public._bbg_locker() from public, anon, authenticated;
drop trigger if exists locker_rentals_bbg on public.locker_rentals;
create trigger locker_rentals_bbg before insert on public.locker_rentals for each row execute function public._bbg_locker();

-- Merch: an order of theirs is 0 and needs no transfer receipt
alter table public.merch_orders drop constraint if exists merch_orders_tier_check;
alter table public.merch_orders add constraint merch_orders_tier_check check (tier in ('full', 'member', 'attendee', 'participant', 'bbg'));
select pg_temp._bbg_swap('public._merch_tier(text)', array[
    array[$o$in ('tag_event_participant', 'tag_event_attendee', 'tag_saturday')$o$, $o$in ('tag_event_participant', 'tag_event_attendee', 'tag_saturday', 'tag_bbg')$o$, '1'],
    array[$o$  select case when exists (select 1 from t where tag_id = 'tag_event_participant')$o$, $o$  select case when exists (select 1 from t where tag_id = 'tag_bbg') then 'bbg'
              when exists (select 1 from t where tag_id = 'tag_event_participant')$o$, '1']]);

do $$
declare f text; d text; o constant text := $o$case v_tier when 'full' then i.price_full$o$; want int;
begin
  foreach f in array array['public.customer_merch(text, text)',
      'public.customer_merch_order(text, text, jsonb, text, text, text, text, numeric)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('''bbg''' in d) > 0 then continue; end if;
    want := case when f like '%merch_order(%' then 3 else 1 end;
    if (length(d) - length(replace(d, o, ''))) / length(o) <> want then raise exception '%: its price lines were not found', f; end if;
    execute replace(d, o, $o$case v_tier when 'bbg' then 0 when 'full' then i.price_full$o$);
  end loop;
end $$;
select pg_temp._bbg_swap('public.customer_merch_order(text, text, jsonb, text, text, text, text, numeric)', array[
    array[$o$  if v_again is not null then return v_again; end if;
$o$, $o$  if v_again is not null then return v_again; end if;
  -- an owner's order has no transfer, so no receipt (20261231220000); the same one sent again is known by its reference
  v_free := v_p is null and _merch_tier(p_id) = 'bbg';
  if v_free then
    select jsonb_build_object('ok', true, 'ref', o.ref, 'total', o.total, 'again', true) into v_again
      from merch_orders o where o.customer_id = p_id and o.ref = upper(btrim(coalesce(p_ref, ''))) and o.status in ('pending', 'approved');
    if v_again is not null then return v_again; end if;
  end if;
$o$, '1'],
    array[$o$  v_try integer := 0;
$o$, $o$  v_try integer := 0;
  v_free boolean := false;
$o$, '1'],
    array[$o$  if v_p is null or length(v_p) > 3000000 then$o$, $o$  if (v_p is null and not v_free) or length(v_p) > 3000000 then$o$, '1'],
    array[$o$  if v_p ~ '^data:image/(jpeg|png|webp);base64,' then v_k := 'image';
$o$, $o$  if v_free then v_k := null;
  elsif v_p ~ '^data:image/(jpeg|png|webp);base64,' then v_k := 'image';
$o$, '1']]);

-- Who gives the tag, and who changes it
do $$
declare f text; d text; n text;
begin
  foreach f in array array['public._vip_tag_guard()', 'public._tags_admin_guard()'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('tag_bbg' in d) > 0 then continue; end if;
    n := replace(replace(d, $a$('tag_vip', 'tag_vvip', 'tag_staff')$a$, $a$('tag_vip', 'tag_vvip', 'tag_staff', 'tag_bbg')$a$),
                 $a$in ('vip', 'vvip', 'staff')$a$, $a$in ('vip', 'vvip', 'staff', 'bbg')$a$);
    if n = d then raise exception '%: its VIP lines were not found - patch it by hand', f; end if;
    execute n;
  end loop;
end $$;

-- staff_set_staff_tag's text on tag_bbg, for admins alone
do $$
declare d text := pg_get_functiondef('public.staff_set_staff_tag(text[], boolean, bigint, bigint, text, text)'::regprocedure); n text;
  a constant text := $a$if not is_staff() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;$a$;
begin
  n := replace(replace(replace(d, 'staff_set_staff_tag', 'staff_set_bbg'), $a$'tag_staff'$a$, $a$'tag_bbg'$a$),
               a, a || $a$
  if not is_admin() then raise exception 'ADMIN_ONLY: tag' using errcode = '42501'; end if;$a$);
  if position('ADMIN_ONLY' in n) = 0 or position('tag_staff' in n) > 0 then raise exception 'staff_set_staff_tag reads differently: write staff_set_bbg by hand'; end if;
  execute n;
end $$;
revoke execute on function public.staff_set_bbg(text[], boolean, bigint, bigint, text, text) from public, anon;
grant execute on function public.staff_set_bbg(text[], boolean, bigint, bigint, text, text) to authenticated, service_role;

-- What the owner's own pages read
drop function if exists public.customer_profile(text, text);
create function public.customer_profile(p_id text, p_token text)
returns table(id text, name text, email text, phone text, height integer, type_preference text, created_at text, birth_date text,
  country text, city text, photo text, gender text, nationality text, socials jsonb, hidden_types text, default_pay text, perks text)
language plpgsql stable security definer set search_path to 'public', 'extensions'
as $function$
declare _tier text; _free text;
begin
  if not _cust_token_ok(p_id,p_token) then return; end if;
  _tier := case when _is_bbg(p_id) then 'bbg' when _is_vvip(p_id) then 'vvip' when _is_vip(p_id) then 'vip' end;
  _free := _tag_free(p_id);
  return query select c.id, c.name, c.email, c.phone, c.height, c.type_preference,
    c.created_at, c.birth_date, c.country, c.city, c.photo, c.gender, c.nationality, c.socials,
    case when _tier = 'bbg' then null   -- an owner picks any bike (20261231220000)
         when _tier is not null and not ('Road Carbon' = any(string_to_array(replace(coalesce(c.hidden_types, ''), ', ', ','), ',')))
         then concat_ws(',', nullif(c.hidden_types, ''), 'Road Carbon')
         else c.hidden_types end,
    case when _tier in ('bbg', 'vvip') or _free = 'all' then 'house' when _tier = 'vip' or _free = 'bikes' then 'vip' else c.default_pay end,
    case when _tier = 'bbg' then 'bbg' end
  from customers c where c.id = p_id;
end $function$;
revoke execute on function public.customer_profile(text, text) from public;
grant execute on function public.customer_profile(text, text) to anon, authenticated;

-- The online store, where its checkout exists (staging)
do $$
begin
  if to_regprocedure('public.store_checkout(text, text, text, jsonb)') is null then return; end if;
  perform pg_temp._bbg_swap('public.store_checkout(text, text, text, jsonb)', array[
    array[$o$  sub := round(sub, 2); disc := round(disc, 2);
$o$, $o$  sub := round(sub, 2); disc := round(disc, 2);
  if p_id is not null and _is_bbg(p_id) and elig > disc then   -- an owner's basket; a gift card is money, and is paid for (20261231220000)
    offs := offs || jsonb_build_array(jsonb_build_object('kind', 'bbg', 'ref', 'BBG', 'amount', round(elig - disc, 2)));
    disc := round(elig, 2);
  end if;
$o$, '1'],
    array[$o$  fee := _store_delivery_fee(fulfil, sub - disc);
$o$, $o$  fee := _store_delivery_fee(fulfil, sub - disc);
  if p_id is not null and fee is not null and _is_bbg(p_id) then fee := 0; end if;
$o$, '1']]);
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231220000', 'bbg_tag')
on conflict do nothing;

commit;

-- Check (read only; one row, every value true):
-- select exists (select 1 from tags where id = 'tag_bbg' and slug = 'bbg' and locked and settings ->> 'give' = 'admin') tag,
--        (select bool_and(prosecdef) from pg_proc where proname in ('_is_bbg', '_bbg_pass', '_bbg_locker', 'staff_set_bbg', 'customer_profile')) definers,
--        not has_function_privilege('anon', 'public._is_bbg(text)', 'execute') closed,
--        not has_function_privilege('anon', 'public.staff_set_bbg(text[],boolean,bigint,bigint,text,text)', 'execute') door_closed,
--        has_function_privilege('anon', 'public.customer_profile(text,text)', 'execute') profile_open,
--        pg_get_functiondef('public.staff_set_bbg(text[],boolean,bigint,bigint,text,text)'::regprocedure) like '%is_admin()%' admins_only,
--        (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ '(_is_bbg|_bbg_pass)\(') >= 30 rules,
--        exists (select 1 from pg_trigger where tgname = 'locker_rentals_bbg') lockers,
--        exists (select 1 from supabase_migrations.schema_migrations where version = '20261231220000') ledger;

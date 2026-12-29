-- ============================================================================
-- The W number staff give a booking (the user, 2026-12-29: "remove the whole staff list thing from the staff website, and
-- add a way to assign a new booking card thst is only visible to staff that starts W1 W2 W3" ... "make the w number
-- editable"). Their picks: the whole Waitlist section goes, and any booking can be given the next W number of its session,
-- which staff can change; the rider keeps seeing their booking number alone.
--
--   1. queue_entries.w_given: staff gave this booking its W number (waitlist_num), so it shows whatever the status. Without
--      it the number shows on a waitlisted booking only, as before. One number per booking, one series per session.
--   2. staff_w_number(p_id, p_num) -> int: p_num null = the session's next, 0 = take the given number off (a waitlisted
--      booking keeps its place in line), else that number. W_TAKEN when another live booking of the session holds it.
--   3. _w_card_guard: a booking moved to another session leaves its given number behind; one restored takes the next when
--      its number was given away meanwhile.
--   4. _wl_num_assign: a waitlisted booking never gets a number staff gave to another booking, and one with a given number
--      keeps it when it goes on the waitlist.
--   5. my_bookings leaves a given number out: it is the staff's.
--   6. The restricted desk's view of queue_entries is built again, with the new column.
-- desk_waitlist (the Waitlist section's rows) keeps its records; the app no longer reads or writes it.
-- ============================================================================
-- number below main: applied to staging and production under it (2026-12-29) before 20261229230000 reached main; the two share nothing
set lock_timeout = '4s';

alter table public.queue_entries add column if not exists w_given boolean not null default false;

create or replace function public._w_taken(p_session text, p_num integer, p_id text)
returns boolean
language sql
stable
set search_path to 'public'
as $function$
  select exists (select 1 from queue_entries q
                  where q.session_id = p_session and q.waitlist_num = p_num and q.id is distinct from p_id
                    and (q.status = 'waitlist'
                         or (q.w_given and coalesce(q.status, '') not in ('cancelled', 'removed', 'noshow'))));
$function$;
revoke all on function public._w_taken(text, integer, text) from public, anon, authenticated;
grant execute on function public._w_taken(text, integer, text) to service_role;

create or replace function public._w_card_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if tg_op = 'UPDATE' then
    if new.session_id is distinct from old.session_id then
      new.w_given := false;
      return new;
    end if;
    -- sent on to the waitlist with no number: the given one stays
    if new.waitlist_num is null then new.waitlist_num := old.waitlist_num; end if;
    if coalesce(old.status, '') not in ('cancelled', 'removed', 'noshow')
       or coalesce(new.status, '') in ('cancelled', 'removed', 'noshow') then
      return new;
    end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('wlnum:' || new.session_id));
  if new.waitlist_num is null or _w_taken(new.session_id, new.waitlist_num, new.id) then
    select coalesce(max(q.waitlist_num), 0) + 1 into new.waitlist_num from queue_entries q where q.session_id = new.session_id;
  end if;
  return new;
end $function$;
revoke all on function public._w_card_guard() from public, anon, authenticated;

-- before wl_num_assign_* (triggers fire in name order)
drop trigger if exists wk_w_card_ins on public.queue_entries;
create trigger wk_w_card_ins before insert on public.queue_entries
  for each row when (new.w_given) execute function public._w_card_guard();
drop trigger if exists wk_w_card_upd on public.queue_entries;
create trigger wk_w_card_upd before update on public.queue_entries
  for each row when (old.w_given and new.w_given) execute function public._w_card_guard();

create or replace function public._wl_num_assign()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if new.status='waitlist' then
    -- From another status, by a customer or the system: a new number at the end, so a cancel
    -- and restore never gets its old place back. Staff send the number they mean (Undo of a
    -- cancel, parking a request) and keep it (20261005210000). One staff gave stays (20261229200000).
    if tg_op = 'UPDATE' and old.status is distinct from 'waitlist' and not coalesce(new.w_given, false) and not is_staff() then
      new.waitlist_num := null;
    end if;
    perform pg_advisory_xact_lock(hashtext('wlnum:'||new.session_id));
    if new.waitlist_num is null or exists(
      select 1 from queue_entries q
      where q.session_id=new.session_id
        and (q.status='waitlist' or (q.w_given and coalesce(q.status, '') not in ('cancelled','removed','noshow')))
        and q.waitlist_num=new.waitlist_num and q.id is distinct from new.id) then
      select coalesce(max(waitlist_num),0)+1 into new.waitlist_num
      from queue_entries where session_id=new.session_id;
    end if;
  end if;
  return new;
end$function$;

create or replace function public.staff_w_number(p_id text, p_num integer default null)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare q public.queue_entries%rowtype; v_num integer := p_num;
begin
  if not coalesce(is_staff(), false) or not coalesce(_staff_mod('queue', true), false) then
    raise exception 'STAFF_ONLY' using errcode = '42501';
  end if;
  if p_num is not null and (p_num < 0 or p_num > 9999) then raise exception 'BAD_INPUT' using errcode = '22023'; end if;
  select * into q from queue_entries where id = p_id;
  if not found then raise exception 'BOOKING_NOT_FOUND' using errcode = 'P0002'; end if;
  -- the series' lock first, then the row: the order the triggers of a new waitlisted booking take
  perform pg_advisory_xact_lock(hashtext('wlnum:' || q.session_id));
  if v_num = 0 then
    update queue_entries set w_given = false where id = p_id and w_given;
    return 0;
  end if;
  if v_num is null then
    select coalesce(max(x.waitlist_num), 0) + 1 into v_num from queue_entries x
     where x.session_id = q.session_id and x.id <> p_id
       and (x.status = 'waitlist' or (x.w_given and coalesce(x.status, '') not in ('cancelled', 'removed', 'noshow')));
  elsif _w_taken(q.session_id, v_num, p_id) then
    raise exception 'W_TAKEN' using errcode = 'P0001';
  end if;
  update queue_entries set waitlist_num = v_num, w_given = true where id = p_id;
  return v_num;
end $function$;
revoke all on function public.staff_w_number(text, integer) from public, anon;
grant execute on function public.staff_w_number(text, integer) to authenticated, service_role;

create or replace function public.my_bookings(p_id text, p_token text)
returns setof queue_entries
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare r queue_entries;
begin
  if not _cust_token_ok(p_id,p_token) then return; end if;
  /* the staff's desk note stays with staff */
  for r in select * from queue_entries where customer_id = p_id loop
    r.desk_note := null;
    r.pm_visitor := false;   /* the visitor mark is staff's too (20261117120000) */
    /* and so are the check-in state staff put on the booking, when they sent "Running late?", and who checked the
       rider in and took the bike back (20261107100000, 20261107101000; bh18 sql08-4) (20261119000300) */
    r.staff_state := null;
    r.late_msg_at := null;
    r.checked_in_by := null;
    r.checked_out_by := null;
    r.handed_by := null; r.shirt_got_by := null;   /* who handed the bike over and who marked the T-shirt: staff's (full review 2026-12-22, sql09-5) (20261222210400) */
    r.bf_pass_by := null; r.bf_by := null;   /* who gave the breakfast pass and who scanned it: staff's (20261211210000) */
    r.wa_by := null; r.wa_at := null;     /* who messaged the rider, and when: staff's (20261208237000) */
    r.srl_by := null; r.srl_at := null;   /* staff's own running-late mark (20261208237000) */
    if r.w_given then r.waitlist_num := null; r.w_given := false; end if;   /* the W number staff gave: staff's (20261229200000) */
    return next r;
  end loop;
end $function$;

select public._desk_views_build();

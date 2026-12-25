-- ============================================================================
-- 20261227170000_xp25_rider_ticket.sql   (both databases: staging, then production; after 20261227145000)
-- Each rider of a group booking gets a ticket link of their own (picks page of 25 December 2026, card 51).
--
-- Why
--   A booking for two or more draws one live code. The friend who arrives first has nothing to show, so the desk looks them
--   up by name.
--
-- What
--   ticket_links: one row per link. The link holds a random code of 48 hex digits (192 bits); this table holds only its SHA-256,
--     the booking row it is for, the session it was made on, and a mark of the rider's name that says nothing without the code.
--     No client reads or writes it. A link follows the booking ROW, so another rider dropping out, or numbers that shift, change
--     nothing. One open link per row.
--   customer_ticket_link(p_id, p_token, p_entry_id, p_new) -> {ok, code, mark} a new link, or {ok, open:true, mark} when one is out
--     already and p_new is not said (its code is not known here: only its hash is kept). mark is the start of that hash: by it a
--     phone knows whether the link it holds is still the one that opens. A new one ends the last. Errors: denied, gone (not
--     this account's live booking), late (the day has passed), bad (a ride whose details are not for everyone, or a booking for
--     one), busy (more than 40 links in an hour).
--   customer_ticket_link_end(p_id, p_token, p_entry_id) -> {ok}: withdraws it.
--     Both give the row a new ticket_key when the ended link had been opened, so what that phone kept makes no valid code.
--   ticket_open(p_code) -> what one rider needs at the desk, or {ok:false, error:'gone'|'busy'}: no other rider, phone, email, price,
--     payment or account. state: 'ticket'; 'wait' (staff have not confirmed the place, or the list is not out: no code, no
--     number); 'off' (called off, its bookings cancelled with it or not); 'after' (the ride is over: the first name alone). A waitlisted rider gets no number, on the ticket or
--     in the code. A meeting point held back (reveal_at) is not given.
--
-- When a link ends
--   The row is cancelled, removed or a no-show, is deleted, moves to another session (staff moving the whole session included),
--   goes to another name, or its account is archived; the booker withdraws it or makes a new one. The ticket ends with the ride's
--   day (Riyadh), or when a session that runs past midnight ends; the day after gives the first name alone, for Create your
--   account; then nothing. Nothing is swept for this: it is read from the booking each time the link is opened.
--   Two accounts made one: the rows move with the bookings, so do their links, and the kept account can withdraw them. An
--   anonymised account's rows change name, so their links are dead. Rows go two days after the ride, a few at each new link.
--
-- Which rides: not one behind a tag, and not a Community ride for members alone (open_to_all is not on): their details are for
--   members. Nor the Arena race, the KAUST transport and the blood donation day, whose tickets carry more than a number.
--
-- A limit on tries: 40 wrong codes in ten minutes from one address, then a wrong code is answered 'busy' until the ten minutes end.
--   A code that is one always opens: a venue's wifi is one address for everybody on it, and one phone's wrong codes must not close
--   the others' tickets. 192 random bits are what keeps a code from being guessed; the limit is for the load.
--
-- Rows changed: queue_entries.ticket_key of one row, when an opened link is ended. No live function is changed.
-- Rollback: supabase/rollbacks/20261227170000_xp25_rider_ticket.sql. Runs twice without harm. Check: supabase/checks/xp25-rider-ticket.sql
-- ============================================================================
begin;
set local lock_timeout = '5s';

create table if not exists public.ticket_links (
  code_hash  text        primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  entry_id   text        not null references public.queue_entries (id) on update cascade on delete cascade,
  session_id text        not null,
  name_mark  text        not null,
  made_at    timestamptz not null default now(),
  opened_at  timestamptz,
  ended_at   timestamptz
);
comment on table public.ticket_links is
  'A rider''s own ticket link: the SHA-256 of its code, the booking row, the session it was made on, and a mark of the name. No client reads or writes it; customer_ticket_link, customer_ticket_link_end and ticket_open do (20261227170000).';
create unique index if not exists ticket_links_open_uq on public.ticket_links (entry_id) where ended_at is null;
create index if not exists ticket_links_entry_idx on public.ticket_links (entry_id);
alter table public.ticket_links enable row level security;
revoke all on public.ticket_links from public, anon, authenticated;
grant select, insert, update, delete on public.ticket_links to service_role;

create or replace function public._ticket_link_mark(p_hash text, p_name text)
returns text language sql immutable security definer set search_path = public as $f$
  select encode(sha256(convert_to(p_hash || '|' || lower(btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'))), 'UTF8')), 'hex')
$f$;

-- A ride anyone may read about, whose ticket is a number and a code.
create or replace function public._ticket_link_ride(p_session text)
returns boolean language sql stable security definer set search_path = public as $f$
  select coalesce((select s.required_tag_id is null and not coalesce(s.draft, false)
                      and coalesce(s.ride_kind, '') not in ('arena', 'ktbus', 'blood')
                      and (coalesce(s.event_kind, '') <> 'community' or coalesce(s.ride_kind, '') = 'snd96' or coalesce(s.open_to_all, false))
                     from sessions s where s.id = p_session), false)
$f$;

-- Ends a row's open link. One that had been opened takes the row's ticket secret with it. Called with the row locked.
create or replace function public._ticket_link_end(p_entry_id text)
returns void language plpgsql security definer set search_path = public as $f$
declare v_seen boolean;
begin
  with u as (update ticket_links l set ended_at = now() where l.entry_id = p_entry_id and l.ended_at is null returning l.opened_at)
  select bool_or(u.opened_at is not null) into v_seen from u;
  if v_seen then
    begin
      update queue_entries q set ticket_key = replace(gen_random_uuid()::text, '-', '') where q.id = p_entry_id;
    exception when others then null; -- a guard on the row must not keep the link open
    end;
  end if;
end $f$;

create or replace function public.customer_ticket_link(p_id text, p_token text, p_entry_id text, p_new boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions as $f$
declare q queue_entries%rowtype; l ticket_links%rowtype; k text; h text; v_today date := (now() at time zone 'Asia/Riyadh')::date;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select * into q from queue_entries x where x.id = p_entry_id and x.customer_id = p_id for update;
  if not found or q.status not in ('waiting', 'waitlist', 'active') then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if coalesce(_safe_date(q.session_date) < v_today, true) then return jsonb_build_object('ok', false, 'error', 'late'); end if;
  if not _ticket_link_ride(q.session_id)
     or not exists (select 1 from queue_entries o where o.customer_id = p_id and o.session_id = q.session_id and o.id <> q.id) then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  select * into l from ticket_links x where x.entry_id = q.id and x.ended_at is null;
  if l.code_hash is not null and p_new is not true and l.session_id = q.session_id and l.name_mark = _ticket_link_mark(l.code_hash, q.name) then
    return jsonb_build_object('ok', true, 'open', true, 'mark', left(l.code_hash, 12));
  end if;
  if (select count(*) from ticket_links x join queue_entries o on o.id = x.entry_id
       where o.customer_id = p_id and x.made_at > now() - interval '1 hour') >= 40 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  perform _ticket_link_end(q.id);
  delete from ticket_links x where x.code_hash = any (array(
    select y.code_hash from ticket_links y join queue_entries o on o.id = y.entry_id
     where _safe_date(o.session_date) < v_today - 2 limit 20 for update of y skip locked));
  k := encode(gen_random_bytes(24), 'hex');
  h := encode(sha256(convert_to(k, 'UTF8')), 'hex');
  insert into ticket_links (code_hash, entry_id, session_id, name_mark) values (h, q.id, q.session_id, _ticket_link_mark(h, q.name));
  return jsonb_build_object('ok', true, 'code', k, 'mark', left(h, 12));
end $f$;

create or replace function public.customer_ticket_link_end(p_id text, p_token text, p_entry_id text)
returns jsonb language plpgsql security definer set search_path = public as $f$
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  perform 1 from queue_entries x where x.id = p_entry_id and x.customer_id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  perform _ticket_link_end(p_entry_id);
  return jsonb_build_object('ok', true);
end $f$;

create or replace function public.ticket_open(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare
  l ticket_links%rowtype; q queue_entries%rowtype; s sessions%rowtype; j jsonb;
  d date; v_now timestamptz := now(); v_over timestamptz; m text[]; bs text; v_time text; v_from int; v_to int; v_min int;
  v_comm boolean; v_appr boolean; v_held boolean; v_kind text; v_first text; v_ref text; v_collect text; v_num int; v_ok boolean; v_off boolean;
begin
  if p_code ~ '^[0-9a-f]{48}$' then
    select * into l from ticket_links x where x.code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  end if;
  if l.code_hash is null then
    -- only a code that is none counts, and only such a one is held back: a venue's own wifi carries many riders
    return jsonb_build_object('ok', false, 'error', case when _ip_gate('tkopen', 40, interval '10 minutes') then 'gone' else 'busy' end);
  end if;
  select * into q from queue_entries x where x.id = l.entry_id;
  select * into s from sessions x where x.id = q.session_id;
  d := _safe_date(s.session_date);
  -- staff_cancel_session cancels every booking with the ride: that rider reads that it is called off, not to ask for a new link
  v_off := s.cancelled_at is not null or coalesce(s.ride_status, '') = 'cancelled';
  if l.ended_at is not null or s.id is null or d is null
     or not (q.status in ('waiting', 'waitlist', 'active', 'done')
             or (v_off and q.status = 'cancelled' and coalesce(q.cancelled_by, '') = 'staff' and coalesce(q.cancel_reason, '') = 'session_cancelled'))
     or l.session_id is distinct from q.session_id or l.name_mark is distinct from _ticket_link_mark(l.code_hash, q.name)
     or not _ticket_link_ride(s.id)
     or not exists (select 1 from customers c where c.id = q.customer_id and c.archived_at is null and c.merged_into is null) then
    return jsonb_build_object('ok', false, 'error', 'gone');
  end if;

  bs := coalesce(s.bike_slots, '');
  v_time := coalesce(nullif(substring(bs from '"_time"\s*:\s*"([^"]*)"'), ''), '09:00 - 11:00');
  m := regexp_match(v_time, '(\d{1,2}):(\d{2})(?:\s*[-–]\s*(\d{1,2}):(\d{2}))?');
  v_from := m[1]::int * 60 + m[2]::int; v_to := m[3]::int * 60 + m[4]::int;
  v_over := (d + 1)::timestamp at time zone 'Asia/Riyadh';
  if v_to < v_from then v_over := v_over + make_interval(mins => v_to); end if;
  if v_now >= (d + 2)::timestamp at time zone 'Asia/Riyadh' then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if l.opened_at is null then update ticket_links x set opened_at = v_now where x.code_hash = l.code_hash and x.opened_at is null; end if;

  v_first := split_part(btrim(regexp_replace(coalesce(q.name, ''), '\s+', ' ', 'g')), ' ', 1);
  if q.status = 'done' or v_now >= v_over then
    return jsonb_build_object('ok', true, 'state', 'after', 'first', v_first);
  end if;

  v_comm := coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, '') <> 'snd96';
  v_kind := case when v_comm then coalesce(s.ride_kind, 'saturday') when s.ride_kind = 'snd96' then 'snd96' else 'jcc' end;
  v_appr := v_comm and s.needs_approval is distinct from false;
  j := jsonb_build_object('ok', true, 'first', v_first, 'kind', v_kind, 'date', s.session_date, 'time', v_time,
         'title', case when v_kind <> 'jcc' then nullif(btrim(s.title), '') end, 'title_ar', case when v_kind <> 'jcc' then nullif(btrim(s.title_ar), '') end,
         'over', floor(extract(epoch from v_over) * 1000));
  if v_off then return j || jsonb_build_object('state', 'off'); end if;

  -- where: what the booker's own ticket names. A point held back has no name, pin or link in the row; the place it is at is held too.
  v_held := s.reveal_at is not null and s.reveal_at > v_now;
  j := j || jsonb_build_object('held', v_held and nullif(btrim(coalesce(s.meet_name, '')), '') is null and s.meet_url is null and s.meet_lat is null,
         'place', nullif(btrim(s.meet_name), ''), 'place_ar', nullif(btrim(s.meet_name_ar), ''),
         'll', case when s.meet_lat is not null and s.meet_lng is not null then s.meet_lat || ',' || s.meet_lng end,
         'url', case when v_appr or bs ~ '"_pl"\s*:\s*"[^"]+"' or v_kind not in ('jcc', 'petromin', 'snd96', 'event') then nullif(btrim(s.meet_url), '') end,
         'loc', case when not v_held then nullif(btrim(s.location), '') end);

  v_ok := not v_appr or q.partner is not null or (q.approval = 'approved' and s.hide_queue is false);
  if not v_ok then return j || jsonb_build_object('state', 'wait'); end if;

  -- when the bikes are handed out, on the rides that say it
  if v_kind in ('jcc', 'petromin') then
    if q.status = 'waitlist' then
      v_collect := case when bs ~ '"_wlCollect"\s*:' then substring(bs from '"_wlCollect"\s*:\s*"(\d{1,2}:\d{2})"')
                        when v_kind = 'jcc' then to_char(time '00:00' + make_interval(mins => v_from + 15), 'HH24:MI') end;
    else
      select case when jsonb_typeof(o.items -> 'collect_before_min') = 'number' then (o.items ->> 'collect_before_min')::numeric::int end into v_min
        from staff_options o where o.key = 'biz';
      v_collect := coalesce(substring(bs from '"_collect"\s*:\s*"(\d{1,2}:\d{2})"'),
                            case when v_from is not null then to_char(time '00:00' + make_interval(mins => greatest(0, v_from - coalesce(v_min, 45))), 'HH24:MI') end);
    end if;
  end if;
  v_num := case when not v_appr and q.status <> 'waitlist' then q.queue_num end;
  v_ref := concat_ws('-', 'MMC', v_num::text, nullif(regexp_replace(left(q.id, 6), '[^A-Za-z0-9_-]', '', 'g'), ''));
  return j || jsonb_build_object('state', 'ticket', 'num', v_num, 'wl', q.status = 'waitlist', 'in', q.status = 'active',
                                 'collect', v_collect, 'ref', v_ref, 'id', q.id, 'key', q.ticket_key);
end $f$;

revoke all on function public._ticket_link_mark(text, text)                       from public, anon, authenticated;
revoke all on function public._ticket_link_ride(text)                             from public, anon, authenticated;
revoke all on function public._ticket_link_end(text)                              from public, anon, authenticated;
revoke all on function public.customer_ticket_link(text, text, text, boolean)     from public, anon, authenticated;
revoke all on function public.customer_ticket_link_end(text, text, text)          from public, anon, authenticated;
revoke all on function public.ticket_open(text)                                   from public, anon, authenticated;
grant execute on function public.customer_ticket_link(text, text, text, boolean)  to anon, authenticated;
grant execute on function public.customer_ticket_link_end(text, text, text)       to anon, authenticated;
grant execute on function public.ticket_open(text)                                to anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227170000', 'xp25_rider_ticket') on conflict (version) do nothing;

do $chk$
declare f text;
begin
  foreach f in array array['_ticket_link_mark(text,text)', '_ticket_link_ride(text)', '_ticket_link_end(text)',
                           'customer_ticket_link(text,text,text,boolean)', 'customer_ticket_link_end(text,text,text)', 'ticket_open(text)'] loop
    if not exists (select 1 from pg_proc p where p.oid = ('public.' || f)::regprocedure and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception 'xp25_rider_ticket: % lost its attributes', f;
    end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') is distinct from (f !~ '^_')
       or has_function_privilege('authenticated', 'public.' || f, 'execute') is distinct from (f !~ '^_') then
      raise exception 'xp25_rider_ticket: % has the wrong grants', f;
    end if;
  end loop;
  if has_table_privilege('anon', 'public.ticket_links', 'select,insert,update,delete') or has_table_privilege('authenticated', 'public.ticket_links', 'select,insert,update,delete')
     or not (select c.relrowsecurity from pg_class c where c.oid = 'public.ticket_links'::regclass)
     or exists (select 1 from pg_policy where polrelid = 'public.ticket_links'::regclass) then
    raise exception 'xp25_rider_ticket: ticket_links is open to a client';
  end if;
end $chk$;

commit;
notify pgrst, 'reload schema';

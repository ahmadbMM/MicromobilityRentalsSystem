-- ============================================================================
-- The member card, on the account page and at the desk (the user, 2027-01-01). For PROD and STAGING.
-- ----------------------------------------------------------------------------
-- Every account has a card with one code (MMM-<16 hex>): on the booking app, on the website and in the phone's Wallet. Until
-- now a code existed only once a Wallet pass was made, for community members alone.
--   mcard         the codes. One live code an account; a replaced one stays, so a scan can say it was replaced.
--   mcard_scans   who scanned which card and when; a year is kept.
--   customer_member_card   what the card prints, for its own holder; gives the account its code the first time.
--   customer_card_replace  a new code; the old one and the Wallet passes that carry it stop.
--   staff_member_card      as before (the booking of the day), and says a replaced card is one. Door and the restricted desk use it.
--   staff_card_view        the account behind a card, for admins, the owner and the front desk. Not for an account that sees first
--                          names only: _pii_min_rpcs() does not name it, so the request itself is refused.
-- Changed in place: _wpass_data and wpass_issue (the member card's own lines alone): the pass is every account's now and carries
--   the account's code; a card that is not a member's says so ('card': 'rider').
-- A code's account is called `account`, as in wpass, so staff_customer_export leaves the codes out.
-- Safe to run twice. Rollback: supabase/rollbacks/20270101150000_member_card.sql. Check: supabase/checks/member-card.sql.
-- ============================================================================

begin;
set local lock_timeout = '5s';

-- ── 1. The codes and the scans ─────────────────────────────────────────────────────────────────────────────────
create table if not exists public.mcard (
  code        text primary key check (code ~ '^[0-9a-f]{16}$'),
  account     text not null,
  made_at     timestamptz not null default now(),
  replaced_at timestamptz
);
create unique index if not exists mcard_live_idx on public.mcard (account) where replaced_at is null;
create index if not exists mcard_account_idx on public.mcard (account);
comment on table public.mcard is 'Each account''s member card code. No client access (20270101150000).';

create table if not exists public.mcard_scans (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  code    text not null,
  account text not null,
  by_uid  uuid,
  by_name text,
  outcome text not null check (outcome in ('ok', 'replaced'))
);
create index if not exists mcard_scans_account_idx on public.mcard_scans (account, at desc);
create index if not exists mcard_scans_at_idx on public.mcard_scans (at);
comment on table public.mcard_scans is 'Who scanned which member card, and when; kept a year. No client access (20270101150000).';

alter table public.mcard enable row level security;
alter table public.mcard_scans enable row level security;
revoke all on public.mcard, public.mcard_scans from public, anon, authenticated;
grant select, insert, update, delete on public.mcard, public.mcard_scans to service_role;

-- the cards already in a Wallet keep their code
insert into public.mcard (code, account, made_at)
select distinct on (w.account) right(w.serial, 16), w.account, w.created_at
  from public.wpass w
 where w.kind = 'member' and w.account is not null and right(w.serial, 16) ~ '^[0-9a-f]{16}$'
   and not exists (select 1 from public.mcard m where m.account = w.account)
 order by w.account, w.created_at
on conflict do nothing;

-- ── 2. What a card is and says ─────────────────────────────────────────────────────────────────────────────────
create or replace function public._mcard_code(p_account text)
returns text language plpgsql volatile security definer set search_path = public as $f$
declare v text;
begin
  select m.code into v from mcard m where m.account = p_account and m.replaced_at is null;
  if v is not null then return v; end if;
  insert into mcard (code, account)
  values (left(replace(gen_random_uuid()::text, '-', ''), 12) || right(replace(gen_random_uuid()::text, '-', ''), 4), p_account)
  on conflict do nothing; -- two phones at once: the first one's
  select m.code into v from mcard m where m.account = p_account and m.replaced_at is null;
  return v;
end $f$;

-- What the card prints, the same on the page and in Wallet. 'member' false and no 'card': the account is gone.
create or replace function public._mcard_data(p_account text)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare v_root text := _wpass_root(p_account); v_accts text[]; c customers%rowtype; v_pref member_prefs%rowtype; v_member boolean;
  v_title jsonb; v_next jsonb; v_since text;
begin
  select * into c from customers x where x.id = v_root;
  if c.id is null or c.archived_at is not null then return jsonb_build_object('member', false); end if;
  v_member := coalesce(_member_active(v_root), false);
  v_accts := _wpass_accounts(v_root);
  if v_member then
    select * into v_pref from member_prefs p where p.customer_id = v_root;
    if not coalesce(v_pref.hidden, false) then
      select jsonb_build_object('en', h.name, 'ar', h.name_ar) into v_title from _titles_held(v_accts, _saturday_nights(v_accts)) h
       order by (h.id is not distinct from v_pref.shown_title_id) desc, h.auto, h.sort, h.auto_rides desc nulls last, h.name limit 1;
    end if;
    -- the day the account got the community tag; a stamp before 2020 is no date
    select to_char(to_timestamp(min(t.added_at) / 1000.0) at time zone 'Asia/Riyadh', 'YYYY-MM') into v_since
      from customer_tags t where t.customer_id = any (v_accts) and t.tag_id = 'tag_saturday' and t.added_at > 1577836800000;
  end if;
  select _wpass_sess(n.id) into v_next
    from (select x.id, x.session_date, z.starts_at from queue_entries b join sessions x on x.id = b.session_id cross join lateral _session_window(x) z
           where b.customer_id = v_root and b.status in ('waiting', 'active') and x.cancelled_at is null and _wpass_confirmed(b, x)
             and _safe_date(left(x.session_date::text, 10)) >= _ksa_today()
           order by x.session_date, z.starts_at, x.id limit 1) n;
  return jsonb_build_object('member', v_member, 'card', case when v_member then 'member' else 'rider' end, 'name', c.name,
    'rides', _wpass_rides(v_root), 'title', v_title, 'since', v_since, 'next', v_next);
end $f$;

-- ── 3. The holder's own ────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.customer_member_card(p_id text, p_token text)
returns jsonb language plpgsql volatile security definer set search_path = public as $f$
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'code', 'MMM-' || _mcard_code(p_id)) || _mcard_data(p_id);
end $f$;

create or replace function public.customer_card_replace(p_id text, p_token text)
returns jsonb language plpgsql volatile security definer set search_path = public as $f$
declare v_accts text[];
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  perform pg_advisory_xact_lock(hashtext('mcard:' || p_id));
  v_accts := _wpass_accounts(p_id);
  if (select count(*) from mcard m where m.account = any (v_accts) and m.replaced_at > now() - interval '1 day') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  update mcard m set replaced_at = now() where m.account = any (v_accts) and m.replaced_at is null;
  perform _wpass_touch_members(p_id); -- the passes that carry the old code are drawn again, as cards that ended
  return customer_member_card(p_id, p_token);
end $f$;

-- ── 4. The staff's ─────────────────────────────────────────────────────────────────────────────────────────────
-- One scan written down; the same person holding the card to the camera again within ten seconds is one scan.
create or replace function public._mcard_log(p_code text, p_account text, p_outcome text)
returns void language plpgsql volatile security definer set search_path = public as $f$
begin
  if exists (select 1 from mcard_scans x where x.account = p_account and x.by_uid = auth.uid() and x.code = p_code and x.at > now() - interval '10 seconds') then return; end if;
  insert into mcard_scans (code, account, by_uid, by_name, outcome)
  values (p_code, p_account, auth.uid(), (select s.display_name from staff s where s.user_id = auth.uid()), p_outcome);
  delete from mcard_scans x where x.at < now() - interval '1 year';
end $f$;

-- The ticket code of an account's booking of the day (yesterday's while it is still open), or null.
create or replace function public._mcard_ref(p_account text)
returns text language sql stable security definer set search_path = public as $f$
  select 'MMC-' || q.queue_num || '-' || left(q.id, 6) from queue_entries q
   where q.customer_id = p_account and q.status in ('waiting', 'waitlist', 'active', 'done')
     and _safe_date(left(q.session_date::text, 10)) between _ksa_today() - 1 and _ksa_today()
     and (_safe_date(left(q.session_date::text, 10)) = _ksa_today() or q.status in ('waiting', 'active'))
   order by q.session_date desc, array_position(array['waiting', 'waitlist', 'active', 'done'], q.status), q.queue_num limit 1
$f$;

create or replace function public.staff_member_card(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = public as $f$
declare m mcard%rowtype; v_root text;
begin
  if not coalesce(_staff_mod('queue', false), false) or _staff_is_bikecrew() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(p_code, '') !~* '^[0-9a-f]{16}$' then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  select * into m from mcard x where x.code = lower(p_code);
  if m.code is null then return jsonb_build_object('ok', true, 'known', false, 'ref', null); end if;
  v_root := _wpass_root(m.account);
  perform _mcard_log(m.code, v_root, case when m.replaced_at is null then 'ok' else 'replaced' end);
  if m.replaced_at is not null then return jsonb_build_object('ok', true, 'known', true, 'replaced', true, 'ref', null); end if;
  return jsonb_build_object('ok', true, 'known', true, 'ref', _mcard_ref(v_root));
end $f$;

-- p_peek: the page read again after a sale or a locker, which is not another scan.
create or replace function public.staff_card_view(p_code text, p_peek boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = public as $f$
declare m mcard%rowtype; v_root text; v_accts text[]; c customers%rowtype; v_today date := _ksa_today(); v_role text; v_pt numeric; v_work boolean;
  v_bk jsonb; v_lk jsonb; v_or jsonb := '[]'::jsonb; v_st jsonb; v_due jsonb; v_notes jsonb; v_scans jsonb; v_usual jsonb; v_wv boolean; cf record;
begin
  select s.role into v_role from staff s where s.user_id = auth.uid() and s.disabled_at is null;
  if not coalesce(_staff_mod('queue', false), false) or coalesce(v_role, '') not in ('admin', 'owner', 'manager', 'frontdesk') or _staff_pii_min() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if coalesce(p_code, '') !~* '^[0-9a-f]{16}$' then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  select * into m from mcard x where x.code = lower(p_code);
  if m.code is null then return jsonb_build_object('ok', true, 'known', false); end if;
  v_root := _wpass_root(m.account);
  select * into c from customers x where x.id = v_root;
  if c.id is null or c.archived_at is not null then return jsonb_build_object('ok', true, 'known', false); end if;
  if not coalesce(p_peek, false) then perform _mcard_log(m.code, v_root, case when m.replaced_at is null then 'ok' else 'replaced' end); end if;
  if m.replaced_at is not null then return jsonb_build_object('ok', true, 'known', true, 'replaced', true, 'name', c.name); end if;
  v_accts := _wpass_accounts(v_root);

  -- their own bookings and the ones they made on a friend's account; the newest 200 of the past
  select coalesce(jsonb_agg(z.j order by z.d desc, z.num), '[]'::jsonb) into v_bk from (
    select _safe_date(left(q.session_date::text, 10)) as d, q.queue_num as num,
           jsonb_build_object('id', q.id, 'sid', q.session_id, 'date', left(q.session_date::text, 10), 'num', q.queue_num, 'name', q.name,
             'status', q.status, 'type', q.type_preference, 'size', q.size, 'bike', q.assigned_bike_id, 'paid', coalesce(q.paid, false),
             'friend', not (q.customer_id = any (v_accts)), 'note', nullif(btrim(q.desk_note), '')) as j
      from queue_entries q
     where (q.customer_id = any (v_accts) or q.booked_by = any (v_accts)) and q.status <> 'removed'
     order by 1 desc nulls last, 2 limit 200) z;

  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'day', l.day, 'period', l.period, 'status', l.status, 'code', k.code) order by l.day, l.period), '[]'::jsonb) into v_lk
    from locker_rentals l left join lockers k on k.id = l.locker_id
   where (l.status = 'in_use' or (l.status = 'reserved' and l.day >= v_today))
     and (l.customer_id = any (v_accts) or exists (select 1 from queue_entries b where b.id = l.booking_id and b.customer_id = any (v_accts)));

  -- waiting for pickup: the collection's orders, and the store's where there is a store
  if to_regclass('public.merch_orders') is not null then
    execute $q$select coalesce(jsonb_agg(jsonb_build_object('kind', 'merch', 'no', o.ref) order by o.created_at), '[]'::jsonb)
                 from public.merch_orders o where o.customer_id = any ($1) and o.status = 'approved' and o.handed_at is null$q$ into v_or using v_accts;
  end if;
  if to_regclass('public.store_orders') is not null then
    begin
      execute $q$select coalesce(jsonb_agg(jsonb_build_object('kind', 'store', 'no', o.no::text) order by o.created_at), '[]'::jsonb)
                   from public.store_orders o where o.customer_id = any ($1) and o.status = 'ready' and o.fulfil = 'pickup'$q$ into v_st using v_accts;
      v_or := v_or || v_st;
    exception when undefined_column then null;
    end;
  end if;

  -- sales rung up as Pending and not settled
  select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'sum', s.sum) order by s.at), '[]'::jsonb) into v_due
    from (select x.name, sum(x.price * x.qty) as sum, min(x.created_at) as at from cashier_sales x
           where x.customer_id = any (v_accts) and x.pay = 'pending' and x.voided_at is null and x.refunded_at is null group by x.receipt_id, x.name) s;

  -- the account's notes, for who may open the account itself
  if _staff_mod('customers', false) then
    select coalesce(jsonb_agg(jsonb_build_object('body', left(n.body, 400), 'by', n.author_name, 'at', n.created_at) order by n.created_at desc), '[]'::jsonb) into v_notes
      from (select * from staff_comments s where s.kind = 'customer' and s.target_id = any (v_accts) order by s.created_at desc limit 3) n;
  end if;

  -- what they usually ride: the type and the size of most of their rides, and the last bike
  select jsonb_build_object(
      'type', (select r.type_preference from queue_entries r where r.customer_id = v_root and r.status = 'done' and r.type_preference not in ('Any', 'None', 'Own')
                and lower(btrim(r.name)) = lower(btrim(c.name)) group by 1 order by count(*) desc, max(r.session_date) desc limit 1),
      'size', (select r.size from queue_entries r where r.customer_id = v_root and r.status = 'done' and nullif(btrim(r.size), '') is not null
                and lower(btrim(r.name)) = lower(btrim(c.name)) group by 1 order by count(*) desc, max(r.session_date) desc limit 1),
      'bike', (select r.assigned_bike_id from queue_entries r where r.customer_id = v_root and r.status = 'done' and nullif(btrim(r.assigned_bike_id), '') is not null
                and lower(btrim(r.name)) = lower(btrim(c.name)) order by r.session_date desc, r.registered_at desc limit 1),
      'pref', nullif(c.type_preference, 'Any'), 'height', c.height) into v_usual;

  -- today's booking with no waiver, or one of a wording since replaced
  select exists (select 1 from queue_entries q where q.customer_id = any (v_accts) and _safe_date(left(q.session_date::text, 10)) = v_today
                  and q.status in ('waiting', 'waitlist') and (q.waiver_at is null or _waiver_outdated(q.waiver_version))) into v_wv;

  select * into cf from _wpt_conf();
  v_work := exists (select 1 from volunteer_hours h where h.customer_id = v_root and h.voided_at is null)
         or exists (select 1 from staff s join part_timers p on p.user_id = s.user_id where s.customer_id is not null and _wpass_root(s.customer_id) = v_root and p.active);
  if v_work and cf.on_ then v_pt := greatest(_wpt_left(v_root, cf.from_, v_today), 0); end if;

  select coalesce(jsonb_agg(jsonb_build_object('at', x.at, 'by', x.by_name) order by x.at desc), '[]'::jsonb) into v_scans
    from (select * from mcard_scans s where s.account = v_root and s.outcome = 'ok' order by s.at desc limit 10) x;

  return jsonb_build_object('ok', true, 'known', true, 'today', v_today, 'ref', _mcard_ref(v_root), 'id', v_root, 'card', _mcard_data(v_root) - 'next',
    'usual', v_usual, 'bookings', v_bk, 'lockers', v_lk, 'orders', v_or, 'sales', v_due, 'notes', coalesce(v_notes, '[]'::jsonb), 'points', v_pt,
    'no_waiver', v_wv, 'no_contact', nullif(btrim(coalesce(c.emergency_name, '')), '') is null or nullif(btrim(coalesce(c.emergency_phone, '')), '') is null,
    'badges', (select count(distinct b.badge_id) from customer_badges b where b.customer_id = any (v_accts)), 'scans', v_scans);
end $f$;

-- ── 5. The Wallet pass: every account's, with the account's own code ───────────────────────────────────────────
do $patch$
declare d text; a text; b text; n int;
begin
  d := pg_get_functiondef('public.wpass_issue(text,text,text,text,text,jsonb,text)'::regprocedure);
  if position('_mcard_code' in d) = 0 then
    a := $a$    if not coalesce(_member_active(p_id), false) then return jsonb_build_object('ok', false, 'error', 'member'); end if;
$a$;
    b := $a$    select x.serial into v_serial from wpass x where x.kind = 'member' and x.platform = p_platform and x.account = p_id order by x.created_at limit 1;
    v_serial := coalesce(v_serial, 'member-' || left(replace(gen_random_uuid()::text, '-', ''), 12) || right(replace(gen_random_uuid()::text, '-', ''), 4));
$a$;
    if position(a in d) = 0 or position(b in d) = 0 then raise exception 'member_card: wpass_issue is not the text this file was written for'; end if;
    execute replace(replace(d, a, ''), b, $a$    v_serial := 'member-' || _mcard_code(p_id); -- the account's card, the same code on every phone (20270101150000)
$a$);
  end if;

  d := pg_get_functiondef('public._wpass_data(public.wpass)'::regprocedure);
  if position('_mcard_data' in d) = 0 then
    a := $a$  elsif w.kind = 'member' then
$a$;
    b := $a$  elsif w.kind = 'petromin' then
$a$;
    n := position(a in d);
    if n = 0 or position(b in d) < n then raise exception 'member_card: _wpass_data is not the text this file was written for'; end if;
    execute left(d, n - 1) || $a$  elsif w.kind = 'member' then
    -- a card replaced is over, whoever's it is (20270101150000)
    if not exists (select 1 from mcard m where m.code = right(w.serial, 16) and m.replaced_at is null) then return jsonb_build_object('member', false); end if;
    return _mcard_data(w.account);

$a$ || substr(d, position(b in d));
  end if;
end $patch$;

-- ── 6. Who may call what ───────────────────────────────────────────────────────────────────────────────────────
revoke all on function public._mcard_code(text)                   from public, anon, authenticated;
revoke all on function public._mcard_data(text)                   from public, anon, authenticated;
revoke all on function public._mcard_log(text, text, text)        from public, anon, authenticated;
revoke all on function public._mcard_ref(text)                    from public, anon, authenticated;
revoke all on function public.customer_member_card(text, text)    from public, anon, authenticated;
revoke all on function public.customer_card_replace(text, text)   from public, anon, authenticated;
revoke all on function public.staff_member_card(text)             from public, anon, authenticated;
revoke all on function public.staff_card_view(text, boolean)      from public, anon, authenticated;
grant execute on function public.customer_member_card(text, text)  to anon, authenticated;
grant execute on function public.customer_card_replace(text, text) to anon, authenticated;
grant execute on function public.staff_member_card(text)           to authenticated;
grant execute on function public.staff_card_view(text, boolean)    to authenticated;

insert into supabase_migrations.schema_migrations (version, name) values ('20270101150000', 'member_card') on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

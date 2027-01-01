-- The member card is for Community Members only (the user, 2027-01-01: "it's for community members only"). 20270101150000,
-- applied earlier the same day, gave one to every account. An account that is not in the community gets no card, no code
-- and no Wallet pass; the card of someone who left ends: its pass is voided, and a scan of it says so and opens nothing.
-- No row is deleted. Undo: supabase/rollbacks/20270101160000_member_card_members.sql. Check: supabase/checks/member-card.sql.

begin;
set local lock_timeout = '5s';

alter table public.mcard_scans drop constraint if exists mcard_scans_outcome_check;
alter table public.mcard_scans add constraint mcard_scans_outcome_check check (outcome in ('ok', 'replaced', 'ended'));

-- What the card prints, the same on the page and in Wallet. 'member' false and no 'card': not a Community Member, or gone.
create or replace function public._mcard_data(p_account text)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare v_root text := _wpass_root(p_account); v_accts text[]; c customers%rowtype; v_pref member_prefs%rowtype;
  v_title jsonb; v_next jsonb; v_since text;
begin
  select * into c from customers x where x.id = v_root;
  if c.id is null or c.archived_at is not null then return jsonb_build_object('member', false); end if;
  if not coalesce(_member_active(v_root), false) then return jsonb_build_object('member', false); end if; -- Community Members only
  v_accts := _wpass_accounts(v_root);
  select * into v_pref from member_prefs p where p.customer_id = v_root;
  if not coalesce(v_pref.hidden, false) then
    select jsonb_build_object('en', h.name, 'ar', h.name_ar) into v_title from _titles_held(v_accts, _saturday_nights(v_accts)) h
     order by (h.id is not distinct from v_pref.shown_title_id) desc, h.auto, h.sort, h.auto_rides desc nulls last, h.name limit 1;
  end if;
  -- the day the account got the community tag; a stamp before 2020 is no date
  select to_char(to_timestamp(min(t.added_at) / 1000.0) at time zone 'Asia/Riyadh', 'YYYY-MM') into v_since
    from customer_tags t where t.customer_id = any (v_accts) and t.tag_id = 'tag_saturday' and t.added_at > 1577836800000;
  select _wpass_sess(n.id) into v_next
    from (select x.id, x.session_date, z.starts_at from queue_entries b join sessions x on x.id = b.session_id cross join lateral _session_window(x) z
           where b.customer_id = v_root and b.status in ('waiting', 'active') and x.cancelled_at is null and _wpass_confirmed(b, x)
             and _safe_date(left(x.session_date::text, 10)) >= _ksa_today()
           order by x.session_date, z.starts_at, x.id limit 1) n;
  return jsonb_build_object('member', true, 'card', 'member', 'name', c.name,
    'rides', _wpass_rides(v_root), 'title', v_title, 'since', v_since, 'next', v_next);
end $f$;

create or replace function public.customer_member_card(p_id text, p_token text)
returns jsonb language plpgsql volatile security definer set search_path = public as $f$
declare v jsonb;
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  v := _mcard_data(p_id);
  if v ->> 'card' is null then return jsonb_build_object('ok', true) || v; end if; -- no card, and no code made
  return jsonb_build_object('ok', true, 'code', 'MMM-' || _mcard_code(p_id)) || v;
end $f$;

create or replace function public.customer_card_replace(p_id text, p_token text)
returns jsonb language plpgsql volatile security definer set search_path = public as $f$
declare v_accts text[];
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if not coalesce(_member_active(_wpass_root(p_id)), false) then return jsonb_build_object('ok', false, 'error', 'member'); end if;
  perform pg_advisory_xact_lock(hashtext('mcard:' || p_id));
  v_accts := _wpass_accounts(p_id);
  if (select count(*) from mcard m where m.account = any (v_accts) and m.replaced_at > now() - interval '1 day') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'busy');
  end if;
  update mcard m set replaced_at = now() where m.account = any (v_accts) and m.replaced_at is null;
  perform _wpass_touch_members(p_id); -- the passes that carry the old code are drawn again, as cards that ended
  return customer_member_card(p_id, p_token);
end $f$;

create or replace function public.staff_member_card(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = public as $f$
declare m mcard%rowtype; v_root text; v_ended boolean;
begin
  if not coalesce(_staff_mod('queue', false), false) or _staff_is_bikecrew() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(p_code, '') !~* '^[0-9a-f]{16}$' then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  select * into m from mcard x where x.code = lower(p_code);
  if m.code is null then return jsonb_build_object('ok', true, 'known', false, 'ref', null); end if;
  v_root := _wpass_root(m.account);
  v_ended := not coalesce(_member_active(v_root), false);
  perform _mcard_log(m.code, v_root, case when m.replaced_at is not null then 'replaced' when v_ended then 'ended' else 'ok' end);
  if m.replaced_at is not null then return jsonb_build_object('ok', true, 'known', true, 'replaced', true, 'ref', null); end if;
  if v_ended then return jsonb_build_object('ok', true, 'known', true, 'ended', true, 'ref', null); end if;
  return jsonb_build_object('ok', true, 'known', true, 'ref', _mcard_ref(v_root));
end $f$;

-- p_peek: the page read again after a sale or a locker, which is not another scan.
create or replace function public.staff_card_view(p_code text, p_peek boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = public as $f$
declare m mcard%rowtype; v_root text; v_accts text[]; c customers%rowtype; v_today date := _ksa_today(); v_role text; v_pt numeric; v_work boolean;
  v_bk jsonb; v_lk jsonb; v_or jsonb := '[]'::jsonb; v_st jsonb; v_due jsonb; v_notes jsonb; v_scans jsonb; v_usual jsonb; v_wv boolean; v_ended boolean; cf record;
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
  v_ended := not coalesce(_member_active(v_root), false);
  if not coalesce(p_peek, false) then perform _mcard_log(m.code, v_root, case when m.replaced_at is not null then 'replaced' when v_ended then 'ended' else 'ok' end); end if;
  if m.replaced_at is not null then return jsonb_build_object('ok', true, 'known', true, 'replaced', true, 'name', c.name); end if;
  if v_ended then return jsonb_build_object('ok', true, 'known', true, 'ended', true, 'name', c.name); end if;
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

-- The Wallet pass: a member's, as it was before 20270101150000, with the account's own code.
do $patch$
declare d text; a text;
begin
  d := pg_get_functiondef('public.wpass_issue(text,text,text,text,text,jsonb,text)'::regprocedure);
  if position('_member_active(p_id)' in d) = 0 then
    a := $a$  elsif p_kind = 'member' then
$a$;
    if position(a in d) = 0 then raise exception 'member_card_members: wpass_issue is not the text this file was written for'; end if;
    execute replace(d, a, a || $a$    if not coalesce(_member_active(p_id), false) then return jsonb_build_object('ok', false, 'error', 'member'); end if;
$a$);
  end if;
end $patch$;

insert into supabase_migrations.schema_migrations (version, name) values ('20270101160000', 'member_card_members') on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

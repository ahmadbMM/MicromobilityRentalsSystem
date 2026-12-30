-- ============================================================================
-- Money round (30 December 2026): refunds handed back after a called-off session, the reference of a bank transfer, a
-- receipt used twice, company bills sent and paid.
--
-- 1. session_refunds: every card or cash refund staff_cancel_session leaves to be handed back by hand is kept as a row
--    until somebody ticks it (staff_refund_given): who and when. The function's answer is as it was. A session called
--    off before this has no rows: its list was only ever shown once.
-- 2. pay_refs + staff_pay_ref: the last digits (or the sender's name) of a transfer, for a booking or a merch order.
-- 3. vl_receipts.img_sha (written by a trigger) + staff_receipt_twins: the other bookings and orders that hold the same
--    receipt picture or the same transfer reference. The merch orders' proof_sha is worked out the same way.
-- 4. company_bills + staff_company_bill_set: a company's monthly bill marked sent and paid, with who and when. Admins.
--
-- New: _receipt_sha, _vl_receipt_sha, staff_refund_given, staff_pay_ref, staff_receipt_twins, staff_company_bills, staff_company_bill_set.
-- Changed in place: staff_cancel_session (one insert before its answer).
-- Safe before or after the app: until this runs, the page shows none of it.
--
-- Undo:
--   take the "session_refunds" insert out of staff_cancel_session;
--   drop function public.staff_refund_given(bigint, boolean, text), public.staff_pay_ref(text, text[], text, text),
--     public.staff_receipt_twins(text, text), public.staff_company_bill_set(date, text, text, boolean, text), public.staff_company_bills();
--   drop trigger vl_receipts_sha on public.vl_receipts; drop function public._vl_receipt_sha();
--   the three tables and the column can stay: nothing else reads them.
-- ============================================================================
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main

begin;
set local lock_timeout = '5s';

-- 1. Refunds to hand back -------------------------------------------------------------------------------------------
create table if not exists public.session_refunds (
  id bigint generated always as identity primary key,
  session_id text not null,
  booking_id text not null,
  amount numeric(10,2) not null check (amount > 0),
  card numeric(10,2),
  method text,
  created_at timestamptz not null default now(),
  given_at timestamptz,
  given_by uuid,
  given_by_name text check (given_by_name is null or length(given_by_name) <= 60),
  constraint session_refunds_given check ((given_at is null) = (given_by_name is null))
);
create index if not exists session_refunds_session_idx on public.session_refunds (session_id);
create index if not exists session_refunds_open_idx on public.session_refunds (created_at) where given_at is null;
alter table public.session_refunds enable row level security;
revoke all on table public.session_refunds from public, anon, authenticated;
grant select on table public.session_refunds to authenticated;
drop policy if exists "session_refunds read" on public.session_refunds;
create policy "session_refunds read" on public.session_refunds for select to authenticated
  using ((select _staff_mod('queue')));
drop trigger if exists session_refunds_audit on public.session_refunds;
create trigger session_refunds_audit after update or delete on public.session_refunds for each row execute function _audit_row();

do $patch$
declare
  src text; anchor text := E'  return jsonb_build_object(''ok'', true, ''id'', p_id, ''cancelled'', n, ''rows'', c_rows,'; n int; f record; seen int := 0;
begin
  for f in select oid from pg_proc where proname = 'staff_cancel_session' and pronamespace = 'public'::regnamespace loop
    seen := seen + 1;
    src := pg_get_functiondef(f.oid);
    if position('insert into session_refunds' in src) > 0 then
      raise notice 'staff_cancel_session already keeps its refunds'; continue;
    end if;
    n := (length(src) - length(replace(src, anchor, ''))) / length(anchor);
    if n <> 1 then raise exception 'staff_cancel_session: its answer was found % times, expected 1', n; end if;
    execute replace(src, anchor,
      E'  /* what staff hand back themselves stays listed until each is ticked (20261231170400) */\n'
      || E'  insert into session_refunds (session_id, booking_id, amount, card, method)\n'
      || E'  select p_id, x ->> ''id'', (x ->> ''amount'')::numeric, (x ->> ''card'')::numeric, x ->> ''method'' from jsonb_array_elements(by_hand) x;\n\n'
      || anchor);
  end loop;
  if seen <> 1 then raise exception 'staff_cancel_session: % found, expected 1', seen; end if;
end $patch$;

create or replace function public.staff_refund_given(p_id bigint, p_on boolean default true, p_by text default null)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare r session_refunds%rowtype; who text;
begin
  if not coalesce(_staff_mod('queue', true), false) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if not coalesce(_staff_cap('can_refund'), false) then raise exception 'CAP_REFUND' using errcode = '42501'; end if;
  select * into r from session_refunds where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'missing'); end if;
  if coalesce(p_on, true) then
    -- somebody else handed it back already: said, never written over
    if r.given_at is not null then
      return jsonb_build_object('ok', false, 'error', 'given', 'given_at', r.given_at, 'given_by_name', r.given_by_name);
    end if;
    who := left(coalesce(nullif(btrim(p_by), ''), (select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()), 'Staff'), 60);
    update session_refunds set given_at = now(), given_by = auth.uid(), given_by_name = who where id = p_id returning * into r;
  elsif r.given_at is not null then
    update session_refunds set given_at = null, given_by = null, given_by_name = null where id = p_id returning * into r;
  end if;
  return jsonb_build_object('ok', true, 'given_at', r.given_at, 'given_by_name', r.given_by_name);
end $f$;
revoke all on function public.staff_refund_given(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.staff_refund_given(bigint, boolean, text) to authenticated;

-- 2. The reference of a transfer ------------------------------------------------------------------------------------
create table if not exists public.pay_refs (
  id text generated always as (kind || ':' || item_id) stored primary key,
  kind text not null check (kind in ('booking', 'merch')),
  item_id text not null,
  ref text not null default '' check (length(ref) <= 60),
  -- compared by: letters and digits alone; only a reference that holds four of them and a digit is ever compared
  ref_key text generated always as (lower(regexp_replace(ref, '[^[:alnum:]]', '', 'g'))) stored,
  at timestamptz not null default now(),
  by_uid uuid,
  by_name text check (by_name is null or length(by_name) <= 60)
);
create index if not exists pay_refs_key_idx on public.pay_refs (ref_key) where ref_key <> '';
alter table public.pay_refs enable row level security;
revoke all on table public.pay_refs from public, anon, authenticated;
grant select on table public.pay_refs to authenticated;
drop policy if exists "pay_refs read" on public.pay_refs;
create policy "pay_refs read" on public.pay_refs for select to authenticated
  using (case kind when 'merch' then (select _staff_mod('merch')) else (select _staff_mod('queue')) or (select _staff_mod('cashier')) end);
drop policy if exists "pii_min_block" on public.pay_refs;
create policy "pii_min_block" on public.pay_refs as restrictive for select to authenticated using (not (select _staff_pii_min()));
drop trigger if exists pay_refs_audit on public.pay_refs;
create trigger pay_refs_audit after update or delete on public.pay_refs for each row execute function _audit_row();

create or replace function public.staff_pay_ref(p_kind text, p_ids text[], p_ref text, p_by text default null)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare v text := left(btrim(regexp_replace(coalesce(p_ref, ''), '[[:cntrl:][:space:]]+', ' ', 'g')), 60); n int; who text;
begin
  if not coalesce(case p_kind when 'booking' then _staff_mod('queue', true) when 'merch' then _staff_mod('merch', true) end, false)
     or _staff_pii_min() then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 200 then return jsonb_build_object('ok', false, 'error', 'ids'); end if;
  who := left(coalesce(nullif(btrim(p_by), ''), (select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid())), 60);
  insert into pay_refs as p (kind, item_id, ref, by_uid, by_name)
  select p_kind, x.id, v, auth.uid(), who
    from (select distinct unnest(p_ids) as id) x
   where case p_kind when 'booking' then exists (select 1 from queue_entries q where q.id = x.id)
                     else exists (select 1 from merch_orders m where m.id::text = x.id) end
  on conflict (id) do update set ref = excluded.ref, at = now(), by_uid = excluded.by_uid, by_name = excluded.by_name;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', n > 0, 'n', n, 'ref', v) || case when n > 0 then '{}'::jsonb else '{"error":"missing"}'::jsonb end;
end $f$;
revoke all on function public.staff_pay_ref(text, text[], text, text) from public, anon, authenticated;
grant execute on function public.staff_pay_ref(text, text[], text, text) to authenticated;

-- 3. The same receipt twice -----------------------------------------------------------------------------------------
create or replace function public._receipt_sha(p_img text)
returns text language plpgsql immutable set search_path = public as $f$
begin
  if p_img is null or position(',' in p_img) = 0 then return null; end if;
  return encode(sha256(decode(substr(p_img, position(',' in p_img) + 1), 'base64')), 'hex');
exception when others then return null; -- a picture whose text cannot be read is compared with nothing
end $f$;
revoke all on function public._receipt_sha(text) from public, anon, authenticated;

alter table public.vl_receipts add column if not exists img_sha text;
create index if not exists vl_receipts_sha_idx on public.vl_receipts (img_sha) where img_sha is not null;
create or replace function public._vl_receipt_sha()
returns trigger language plpgsql security definer set search_path = public as $f$
begin
  new.img_sha := _receipt_sha(new.img);
  return new;
end $f$;
revoke all on function public._vl_receipt_sha() from public, anon, authenticated;
drop trigger if exists vl_receipts_sha on public.vl_receipts;
create trigger vl_receipts_sha before insert or update on public.vl_receipts for each row execute function _vl_receipt_sha();
update public.vl_receipts set img_sha = _receipt_sha(img) where img_sha is null;

-- Who else holds the same picture or the same reference. References saved together, for one transfer that paid for a
-- whole party, are one use of it. A merch order is named only to an account that has Merch, a booking to one that has Bookings.
create or replace function public.staff_receipt_twins(p_kind text, p_id text)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare v_sha text; v_ref text; v_at timestamptz; q_ok boolean := coalesce(_staff_mod('queue'), false); m_ok boolean := coalesce(_staff_mod('merch'), false); out jsonb;
begin
  if not coalesce(case p_kind when 'booking' then q_ok when 'merch' then m_ok end, false) or _staff_pii_min() then
    raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_kind = 'booking' then select img_sha into v_sha from vl_receipts where entry_id = p_id;
  else select proof_sha into v_sha from merch_orders where id::text = p_id; end if;
  select ref_key, at into v_ref, v_at from pay_refs where kind = p_kind and item_id = p_id;
  if v_ref is null or v_ref !~ '[0-9]' or length(v_ref) < 4 then v_ref := null; end if;
  if v_sha is null and v_ref is null then return jsonb_build_object('ok', true, 'rows', '[]'::jsonb); end if;
  with hit as (
    select 'booking'::text as kind, r.entry_id as id, true as pic, false as ref from vl_receipts r where v_sha is not null and r.img_sha = v_sha
    union all
    select 'merch', m.id::text, true, false from merch_orders m where v_sha is not null and m.proof_sha = v_sha
    union all
    select p.kind, p.item_id, false, true from pay_refs p where v_ref is not null and p.ref_key = v_ref and p.at is distinct from v_at
  ), one as (
    select kind, id, bool_or(pic) as pic, bool_or(ref) as ref from hit
     where not (kind = p_kind and id = p_id) and case kind when 'merch' then m_ok else q_ok end
     group by kind, id
  ), named as (
    select o.kind, o.id, o.pic, o.ref, q.name, q.queue_num::text as no, q.session_id, q.status, coalesce(q.paid, false) as paid,
           exists (select 1 from vl_receipts v where v.entry_id = o.id) as has_pic
      from one o join queue_entries q on o.kind = 'booking' and q.id = o.id
    union all
    select o.kind, o.id, o.pic, o.ref, c.name, m.ref, null, m.status, m.status in ('approved', 'handed'), m.proof is not null
      from one o join merch_orders m on o.kind = 'merch' and m.id::text = o.id left join customers c on c.id = m.customer_id
  )
  select coalesce(jsonb_agg(to_jsonb(x) order by x.pic desc, x.kind, x.id), '[]'::jsonb) into out from (select * from named limit 20) x;
  return jsonb_build_object('ok', true, 'rows', out);
end $f$;
revoke all on function public.staff_receipt_twins(text, text) from public, anon, authenticated;
grant execute on function public.staff_receipt_twins(text, text) to authenticated;

-- 4. Company bills --------------------------------------------------------------------------------------------------
create table if not exists public.company_bills (
  id text generated always as (company || ':' || (extract(year from month)::int * 100 + extract(month from month)::int)::text) stored primary key,
  month date not null check (extract(day from month) = 1),
  company text not null check (length(btrim(company)) between 1 and 80),
  sent_at timestamptz, sent_by uuid, sent_by_name text,
  paid_at timestamptz, paid_by uuid, paid_by_name text
);
alter table public.company_bills enable row level security;
revoke all on table public.company_bills from public, anon, authenticated;
grant select on table public.company_bills to authenticated;
drop policy if exists "company_bills admin read" on public.company_bills;
create policy "company_bills admin read" on public.company_bills for select to authenticated using ((select is_admin()));
drop trigger if exists company_bills_audit on public.company_bills;
create trigger company_bills_audit after update or delete on public.company_bills for each row execute function _audit_row();

create or replace function public.staff_company_bill_set(p_month date, p_company text, p_what text, p_on boolean, p_by text default null)
returns jsonb language plpgsql security definer set search_path = public as $f$
declare b company_bills%rowtype; who text; m date := date_trunc('month', p_month)::date; co text := btrim(coalesce(p_company, ''));
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if coalesce(p_what, '') not in ('sent', 'paid') or p_on is null then return jsonb_build_object('ok', false, 'error', 'what'); end if;
  -- only a bill the month's report holds
  if not exists (select 1 from report_snapshots r, jsonb_array_elements(case when jsonb_typeof(r.data -> 'companies') = 'array' then r.data -> 'companies' else '[]'::jsonb end) c
                  where r.kind = 'month_bill' and r.period_from = m and btrim(c ->> 'name') = co) then
    return jsonb_build_object('ok', false, 'error', 'missing');
  end if;
  who := left(coalesce(nullif(btrim(p_by), ''), (select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()), 'Admin'), 60);
  insert into company_bills (month, company) values (m, co) on conflict (id) do nothing;
  select * into b from company_bills where month = m and company = co for update;
  -- a mark already there keeps its first date and name
  if p_what = 'sent' and p_on is distinct from (b.sent_at is not null) then
    update company_bills set sent_at = case when p_on then now() end, sent_by = case when p_on then auth.uid() end,
           sent_by_name = case when p_on then who end where id = b.id returning * into b;
  elsif p_what = 'paid' and p_on is distinct from (b.paid_at is not null) then
    update company_bills set paid_at = case when p_on then now() end, paid_by = case when p_on then auth.uid() end,
           paid_by_name = case when p_on then who end where id = b.id returning * into b;
  end if;
  return jsonb_build_object('ok', true, 'bill', to_jsonb(b) - 'sent_by' - 'paid_by');
end $f$;
revoke all on function public.staff_company_bill_set(date, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.staff_company_bill_set(date, text, text, boolean, text) to authenticated;

-- Every company's bill of every month, without its riders: what it comes to, when it was made, sent and paid.
create or replace function public.staff_company_bills()
returns jsonb language plpgsql stable security definer set search_path = public as $f$
begin
  if not coalesce(is_admin(), false) then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('month', r.period_from, 'company', c ->> 'name', 'rides', c -> 'rides', 'total', c -> 'total',
             'made_at', r.created_at, 'sent_at', b.sent_at, 'sent_by_name', b.sent_by_name, 'paid_at', b.paid_at, 'paid_by_name', b.paid_by_name)
             order by r.period_from desc, c ->> 'name')
      from report_snapshots r
      cross join lateral jsonb_array_elements(case when jsonb_typeof(r.data -> 'companies') = 'array' then r.data -> 'companies' else '[]'::jsonb end) c
      left join company_bills b on b.month = r.period_from and b.company = btrim(c ->> 'name')
     where r.kind = 'month_bill' and coalesce(btrim(c ->> 'name'), '') <> ''), '[]'::jsonb);
end $f$;
revoke all on function public.staff_company_bills() from public, anon, authenticated;
grant execute on function public.staff_company_bills() to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231170400', 'sp170_a_money')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

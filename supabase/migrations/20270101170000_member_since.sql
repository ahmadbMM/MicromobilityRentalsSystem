-- The member card's "Member since" is the day they really joined (the user, 2027-01-01: "add the correct date to when everyone
-- became a member"). The Community tag's own date is when staff added it: most were added together from 5 August 2026, and
-- often days or weeks after an approval. The day is now the earliest the records hold: the first Saturday Social Ride they
-- rode, their application's approval, or the tag. Read each time; no row is changed.
-- Undo: supabase/rollbacks/20270101170000_member_since.sql. Check: supabase/checks/member-since.sql.

begin;
set local lock_timeout = '5s';

create or replace function public._member_since(p_account text)
returns date language sql stable security definer set search_path = public as $f$
  with a as (select _wpass_root(p_account) as root, _wpass_accounts(_wpass_root(p_account)) as ids)
  select least(
    (select min(to_timestamp(t.added_at / 1000.0) at time zone 'Asia/Riyadh')::date from customer_tags t
      where t.customer_id = any (a.ids) and t.tag_id = 'tag_saturday' and t.added_at > 1577836800000), -- a stamp before 2020 is no date
    (to_timestamp(_bbg_member_since(a.root) / 1000.0) at time zone 'Asia/Riyadh')::date,
    (select min(c.decided_at at time zone 'Asia/Riyadh')::date from community_applications c
      where c.customer_id = any (a.ids) and c.status = 'approved'),
    (select min(_safe_date(left(q.session_date::text, 10))) from queue_entries q join sessions s on s.id = q.session_id
      where q.customer_id = any (a.ids) and q.status = 'done' and s.event_kind = 'community' and s.ride_kind = 'saturday'))
  from a
$f$;
revoke all on function public._member_since(text) from public, anon, authenticated;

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
  v_since := to_char(_member_since(v_root), 'YYYY-MM');
  select _wpass_sess(n.id) into v_next
    from (select x.id, x.session_date, z.starts_at from queue_entries b join sessions x on x.id = b.session_id cross join lateral _session_window(x) z
           where b.customer_id = v_root and b.status in ('waiting', 'active') and x.cancelled_at is null and _wpass_confirmed(b, x)
             and _safe_date(left(x.session_date::text, 10)) >= _ksa_today()
           order by x.session_date, z.starts_at, x.id limit 1) n;
  return jsonb_build_object('member', true, 'card', 'member', 'name', c.name,
    'rides', _wpass_rides(v_root), 'title', v_title, 'since', v_since, 'next', v_next);
end $f$;

insert into supabase_migrations.schema_migrations (version, name) values ('20270101170000', 'member_since') on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

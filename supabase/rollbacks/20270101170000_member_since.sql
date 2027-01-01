-- Takes 20270101170000_member_since.sql back: the card's month is the Community tag's own again.

begin;
set local lock_timeout = '5s';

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

drop function if exists public._member_since(text);
delete from supabase_migrations.schema_migrations where version = '20270101170000';

commit;

notify pgrst, 'reload schema';

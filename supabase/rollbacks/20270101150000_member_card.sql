-- Takes 20270101150000_member_card.sql back. Run it after the clients that call staff_card_view and customer_card_replace are gone.
-- The codes and the scans are kept (mcard, mcard_scans hold data): drop them by hand once nobody needs them.
-- After it: a card is a community member's alone again, and a code opens a booking only where a Wallet pass carries it.

begin;
set local lock_timeout = '5s';

drop function if exists public.staff_card_view(text, boolean);
drop function if exists public.customer_card_replace(text, text);

create or replace function public.customer_member_card(p_id text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
begin
  if not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'member', coalesce(_member_active(p_id), false));
end $f$;

create or replace function public.staff_member_card(p_code text)
returns jsonb language plpgsql stable security definer set search_path = public as $f$
declare v_root text; v_ref text;
begin
  if not coalesce(_staff_mod('queue', false), false) or _staff_is_bikecrew() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if coalesce(p_code, '') !~* '^[0-9a-f]{16}$' then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  select _wpass_root(w.account) into v_root from wpass w where w.kind = 'member' and w.serial = 'member-' || lower(p_code) limit 1;
  select 'MMC-' || q.queue_num || '-' || left(q.id, 6) into v_ref from queue_entries q
   where q.customer_id = v_root and q.status in ('waiting', 'waitlist', 'active', 'done')
     and _safe_date(left(q.session_date::text, 10)) between _ksa_today() - 1 and _ksa_today()
     and (_safe_date(left(q.session_date::text, 10)) = _ksa_today() or q.status in ('waiting', 'active'))
   order by q.session_date desc, array_position(array['waiting', 'waitlist', 'active', 'done'], q.status), q.queue_num limit 1;
  return jsonb_build_object('ok', true, 'known', v_root is not null, 'ref', v_ref);
end $f$;

do $patch$
declare d text; a text; n int;
begin
  d := pg_get_functiondef('public.wpass_issue(text,text,text,text,text,jsonb,text)'::regprocedure);
  a := $a$    v_serial := 'member-' || _mcard_code(p_id); -- the account's card, the same code on every phone (20270101150000)
$a$;
  if position(a in d) > 0 then
    d := replace(d, a, $a$    select x.serial into v_serial from wpass x where x.kind = 'member' and x.platform = p_platform and x.account = p_id order by x.created_at limit 1;
    v_serial := coalesce(v_serial, 'member-' || left(replace(gen_random_uuid()::text, '-', ''), 12) || right(replace(gen_random_uuid()::text, '-', ''), 4));
$a$);
    execute replace(d, $a$  elsif p_kind = 'member' then
$a$, $a$  elsif p_kind = 'member' then
    if not coalesce(_member_active(p_id), false) then return jsonb_build_object('ok', false, 'error', 'member'); end if;
$a$);
  end if;
  d := pg_get_functiondef('public._wpass_data(public.wpass)'::regprocedure);
  n := position($a$  elsif w.kind = 'member' then
$a$ in d);
  if position('_mcard_data' in d) > 0 then
    execute left(d, n - 1) || $a$  elsif w.kind = 'member' then
    v_root := _wpass_root(w.account);
    select * into c from customers x where x.id = v_root;
    if c.id is null or c.archived_at is not null or not coalesce(_member_active(v_root), false) then
      return jsonb_build_object('member', false);
    end if;
    v_accts := _wpass_accounts(v_root);
    select * into v_pref from member_prefs p where p.customer_id = v_root;
    if not coalesce(v_pref.hidden, false) then
      select jsonb_build_object('en', h.name, 'ar', h.name_ar) into v_title from _titles_held(v_accts, _saturday_nights(v_accts)) h
       order by (h.id is not distinct from v_pref.shown_title_id) desc, h.auto, h.sort, h.auto_rides desc nulls last, h.name limit 1;
    end if;
    select _wpass_sess(n.id) into v_next
      from (select x.id, x.session_date, z.starts_at from queue_entries b join sessions x on x.id = b.session_id cross join lateral _session_window(x) z
             where b.customer_id = v_root and b.status in ('waiting', 'active') and x.cancelled_at is null and _wpass_confirmed(b, x)
               and _safe_date(left(x.session_date::text, 10)) >= _ksa_today()
             order by x.session_date, z.starts_at, x.id limit 1) n;
    return jsonb_build_object('member', true, 'name', c.name, 'rides', _wpass_rides(v_root), 'title', v_title, 'next', v_next);

$a$ || substr(d, position($a$  elsif w.kind = 'petromin' then
$a$ in d));
  end if;
end $patch$;

drop function if exists public._mcard_ref(text);
drop function if exists public._mcard_log(text, text, text);
drop function if exists public._mcard_data(text);
drop function if exists public._mcard_code(text);

delete from supabase_migrations.schema_migrations where version = '20270101150000';

commit;

notify pgrst, 'reload schema';

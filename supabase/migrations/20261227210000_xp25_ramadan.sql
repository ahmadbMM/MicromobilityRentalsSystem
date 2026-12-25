-- ============================================================================
-- Ramadan and Eid for every rider (the owner, 2026-12-25, card 13).
--
--  1. customer_season(p_id, p_token): the first and last day of Ramadan as staff keep them (hub_ramadan: People, Activities,
--     Ramadan dates), for every signed-in rider. The page greets the rider on those days and for three days after, shows the
--     Ramadan office hours in its footer, and lets the circuit's card step aside while no circuit night is open.
--     hub_season (the Community tab's own read) stays the members' alone and is not changed.
--     It answers {ok, starts_on, ends_on} and nothing else of the setting: not whether staff confirmed the dates, not the year.
--     The Ramadan running now or the next one; kept for 28 days after its last day, so that a weekly ride whose last date was in
--     the month is not shown with that month's hour. Null dates when staff keep none: the page is then as it always was.
--  2. staff_set_biz: hours_ram (Settings, Business, Ramadan hours) joins the settings riders read (site_content biz.public),
--     beside hours. Patched in place from its live text of 2026-12-25 (the same on both databases) or from that text with
--     20261227145000's keys; the anchor is the first word of its list.
--
-- Reads only; writes no row but its own in the ledger. Safe before or after the page: a page without the function asks and shows
-- nothing. Runs twice without harm.
--
-- Rollback: drop function if exists public.customer_season(text, text);
--           staff_set_biz: take 'hours_ram', out of pub_keys again.
-- ============================================================================
begin;
set local lock_timeout = '5s';

create or replace function public.customer_season(p_id text, p_token text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare r hub_ramadan%rowtype;
begin
  if p_id is null or p_token is null or _cust_token_ok(p_id, p_token) is not true then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  select h.* into r from hub_ramadan h where h.starts_on <= h.ends_on and h.ends_on + 28 >= _ksa_today() order by h.starts_on limit 1;
  return jsonb_build_object('ok', true, 'starts_on', r.starts_on, 'ends_on', r.ends_on);
end $$;
revoke all on function public.customer_season(text, text) from public, anon, authenticated;
grant execute on function public.customer_season(text, text) to anon, authenticated; -- riders are not database accounts: the token is the check

do $patch$
declare d text := pg_get_functiondef('public.staff_set_biz(jsonb)'::regprocedure); a text := $a$pub_keys text[] := array['care_low',$a$; n int;
begin
  if position($m$'hours_ram'$m$ in d) > 0 then raise notice 'staff_set_biz has hours_ram already'; return; end if;
  n := (length(d) - length(replace(d, a, ''))) / length(a);
  if n <> 1 then raise exception 'staff_set_biz: the text to change was found % times, not once', n; end if;
  execute replace(d, a, $b$pub_keys text[] := array['hours_ram','care_low',$b$);
end $patch$;

do $chk$
declare f text;
begin
  foreach f in array array['public.customer_season(text,text)', 'public.staff_set_biz(jsonb)'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef and 'search_path=public' = any(coalesce(p.proconfig, '{}'))) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if not has_function_privilege('authenticated', f, 'execute') then raise exception '% cannot be called', f; end if;
  end loop;
  if not has_function_privilege('anon', 'public.customer_season(text,text)', 'execute') then raise exception 'the page cannot reach customer_season'; end if;
  if has_function_privilege('anon', 'public.staff_set_biz(jsonb)', 'execute') then raise exception 'staff_set_biz is open to everyone'; end if;
  if has_table_privilege('anon', 'public.hub_ramadan', 'select') then raise exception 'the table itself is open'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261227210000', 'xp25_ramadan') on conflict do nothing;
commit;

notify pgrst, 'reload schema';

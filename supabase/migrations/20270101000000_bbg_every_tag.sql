-- ============================================================================
-- BBG stands in for every tag (the user, 2027-01-01: "make the bbg tag include all tag benefits in it, current and future
-- tags and let all bbg tagged accounts show in all tags filter without having the tag itself as i will remove all their tags
-- and keep the bbg tag alone").
--
-- 1. customer_tags_held: the tags an account counts as holding. Its own rows, and for a BBG holder one row more for every
--    other tag in the tags table, on the BBG grant's own dates. A tag added later is in it by itself. Four are not carried,
--    being no benefits: BBG itself, Blacklist (a ban), No call-out and Special needs. Read by the functions below only.
-- 2. _bbg_member_since: an owner's community date once their Community tag is off, from the change log's removal line; else null.
-- 3. The functions that ask for a tag to give something (a tag's own dates, reminders, the calendar, the Community pages,
--    the birthday cake, a question for some tags, T100, the counts beside them) read the view. Each is patched in place from
--    its live text; a line not found the right number of times stops the whole file.
--
-- Still read from the account's own rows: what a tag asks of its holder (_customer_asks, customer_set_about, customer_sport,
-- customer_fix_save), who may not see a question (ask_pages.not_tag_ids), the VIP tiers (BBG is above them), every write.
-- Nothing is written to customer_tags.
--
-- A new function that opens something to a tag's holders reads customer_tags_held, not customer_tags.
-- Rollback: drop view public.customer_tags_held after the functions below are put back on customer_tags.
-- Idempotent. Needs 20261231220000. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

create or replace view public.customer_tags_held with (security_invoker = true) as
  select ct.customer_id, ct.tag_id, ct.added_at, ct.starts_at, ct.expires_at
    from public.customer_tags ct
  union all
  select b.customer_id, t.id, null::bigint, b.starts_at, b.expires_at
    from public.customer_tags b
    join public.tags t on t.id not in ('tag_bbg', 'tag_blacklist', 'tag_no_callout', 'tag_special_needs')
   where b.tag_id = 'tag_bbg'
     and not exists (select 1 from public.customer_tags o
                      where o.customer_id = b.customer_id and o.tag_id = t.id
                        and public._ctag_active(o.starts_at, o.expires_at));
revoke all on public.customer_tags_held from public, anon, authenticated;
grant select on public.customer_tags_held to service_role;

create or replace function public._bbg_member_since(p_customer text)
returns bigint
language sql stable security definer set search_path to 'public'
as $$
  select (a.changed ->> 'added_at')::bigint
    from audit_log a
   where _is_bbg(p_customer)
     and a.tbl = 'customer_tags' and a.row_id = p_customer and a.op = 'DELETE'
     and a.changed ->> 'tag_id' = 'tag_saturday'
   order by a.at desc
   limit 1;
$$;
revoke execute on function public._bbg_member_since(text) from public, anon, authenticated;
grant execute on function public._bbg_member_since(text) to service_role;

-- One line of a live function for another: the line must be there exactly p_times times.
create function pg_temp._held_swap(p_fn text, p_pairs text[])
returns void language plpgsql as $f$
declare p regprocedure; d text; i int; n int; o text;
begin
  select pr.oid::regprocedure into strict p from pg_proc pr where pr.pronamespace = 'public'::regnamespace and pr.proname = p_fn;
  d := pg_get_functiondef(p);
  if position('customer_tags_held' in d) > 0 then return; end if;   -- done before
  for i in 1 .. array_length(p_pairs, 1) loop
    o := p_pairs[i][1];
    n := (length(d) - length(replace(d, o, ''))) / length(o);
    if n <> p_pairs[i][3]::int then raise exception '%: line % found % times, not %', p_fn, i, n, p_pairs[i][3]; end if;
    d := replace(d, o, p_pairs[i][2]);
  end loop;
  execute d;
end $f$;

-- A tag's own dates: told, reminded, in the calendar
select pg_temp._held_swap('_announce_ok', array[
    array[$o$customer_tags ct$o$, $o$customer_tags_held ct$o$, '1']]);
select pg_temp._held_swap('_open_remind_ok', array[
    array[$o$customer_tags ct$o$, $o$customer_tags_held ct$o$, '1']]);
select pg_temp._held_swap('calendar_feed', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);
select pg_temp._held_swap('_t100_holder', array[
    array[$o$customer_tags ct$o$, $o$customer_tags_held ct$o$, '1']]);
select pg_temp._held_swap('_blood_code_guard', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);

-- The Community pages and their counts
select pg_temp._held_swap('_hub_club_n', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);
select pg_temp._held_swap('_hub_goal_club_n', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);
select pg_temp._held_swap('_hub_tick', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '2']]);
select pg_temp._held_swap('hub_feed', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);
select pg_temp._held_swap('hub_overview', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);
select pg_temp._held_swap('staff_goal_progress', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);
select pg_temp._held_swap('staff_hub_numbers', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1'],
    array[$o$customer_tags mt $o$, $o$customer_tags_held mt $o$, '2']]);
select pg_temp._held_swap('staff_interest_counts', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);
select pg_temp._held_swap('staff_updates_interest', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);
select pg_temp._held_swap('_updates_note', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);
select pg_temp._held_swap('_survey_version', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);
select pg_temp._held_swap('customer_community_apply', array[
    array[$o$customer_tags ct$o$, $o$customer_tags_held ct$o$, '1']]);
select pg_temp._held_swap('staff_ask_segment', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);
select pg_temp._held_swap('staff_ask_stats', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);

-- The birthday cake
select pg_temp._held_swap('customer_birthday_week', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '2']]);
select pg_temp._held_swap('customer_cake', array[
    array[$o$customer_tags ct$o$, $o$customer_tags_held ct$o$, '1']]);
select pg_temp._held_swap('staff_cake_reset', array[
    array[$o$customer_tags ct $o$, $o$customer_tags_held ct $o$, '1']]);

-- A question for some tags: asked of an owner too; the tags it leaves out stay the account's own
select pg_temp._held_swap('_ask_sees', array[
    array[$o$customer_tags ct where ct.customer_id = p_cust and ct.tag_id = any(p.tag_ids)$o$, $o$customer_tags_held ct where ct.customer_id = p_cust and ct.tag_id = any(p.tag_ids)$o$, '1']]);
select pg_temp._held_swap('_ask_audience_n', array[
    array[$o$customer_tags ct where ct.customer_id = c.id and ct.tag_id = any(p.tag_ids)$o$, $o$customer_tags_held ct where ct.customer_id = c.id and ct.tag_id = any(p.tag_ids)$o$, '1']]);

-- A member's own page, and the day they joined
select pg_temp._held_swap('_member_by_ref', array[
    array[$o$join customer_tags ct on$o$, $o$join customer_tags_held ct on$o$, '1']]);
select pg_temp._held_swap('member_area', array[
    array[$o$customer_tags ct$o$, $o$customer_tags_held ct$o$, '2'],
    array[$o$  if not found and not _is_bbg(p_id) then return jsonb_build_object('ok', true, 'member', false, 'first_name', split_part(coalesce(c.name,''), ' ', 1)); end if;
$o$, $o$  if not found and not _is_bbg(p_id) then return jsonb_build_object('ok', true, 'member', false, 'first_name', split_part(coalesce(c.name,''), ' ', 1)); end if;
  if v_since is null then v_since := _bbg_member_since(p_id); end if;   -- 20270101000000
$o$, '1']]);
select pg_temp._held_swap('club_card', array[
    array[$o$customer_tags ct$o$, $o$customer_tags_held ct$o$, '1'],
    array[$o$  if not found then return jsonb_build_object('ok', true, 'member', false); end if;
$o$, $o$  if not found then return jsonb_build_object('ok', true, 'member', false); end if;
  if v_since is null then v_since := _bbg_member_since(v_id); end if;   -- 20270101000000
$o$, '1']]);

insert into supabase_migrations.schema_migrations (version, name)
values ('20270101000000', 'bbg_every_tag')
on conflict do nothing;

commit;

-- Check (read only; one row, every value true):
-- select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ 'customer_tags_held') = 27 rules,
--        not has_table_privilege('anon', 'public.customer_tags_held', 'select') and not has_table_privilege('authenticated', 'public.customer_tags_held', 'select') closed,
--        not has_function_privilege('anon', 'public._bbg_member_since(text)', 'execute') since_closed,
--        (select bool_and(prosecdef) from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ 'customer_tags_held') definers,
--        not exists (select 1 from customer_tags b join tags t on t.id not in ('tag_bbg', 'tag_blacklist', 'tag_no_callout', 'tag_special_needs')
--                     where b.tag_id = 'tag_bbg' and not exists (select 1 from customer_tags_held h where h.customer_id = b.customer_id and h.tag_id = t.id)) every_tag,
--        not exists (select 1 from customer_tags_held h where h.tag_id in ('tag_blacklist', 'tag_no_callout', 'tag_special_needs')
--                     and not exists (select 1 from customer_tags o where o.customer_id = h.customer_id and o.tag_id = h.tag_id)) no_ban,
--        exists (select 1 from supabase_migrations.schema_migrations where version = '20270101000000') ledger;

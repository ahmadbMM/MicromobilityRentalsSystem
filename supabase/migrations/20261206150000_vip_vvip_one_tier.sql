-- ============================================================================
-- VIP and VVIP are never held together (the user, 2026-12-06: "no account can hold vip and vvip at the same time
-- because vvip is a bigger and more inclusive version of vip"). Giving one takes the other off the account: VVIP
-- given to a VIP replaces their VIP, VIP given to a VVIP replaces their VVIP. However the row arrives (staff_set_vip,
-- staff_set_vvip, an admin's own write, the service role), an AFTER trigger deletes the other tier's row for that
-- account. A grant that has already lapsed takes nothing off.
--
-- Once: an account holding both keeps VVIP (on 2026-12-06 one account, given VVIP that day while it held VIP).
--
-- Rollback: drop trigger if exists customer_tags_vip_one_tier on public.customer_tags;
--           drop function if exists public._vip_one_tier();
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;

create or replace function public._vip_one_tier()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare _was text;
begin
  if new.tag_id not in ('tag_vip', 'tag_vvip') then return null; end if;
  if new.expires_at is not null and new.expires_at <= (extract(epoch from now()) * 1000)::bigint then return null; end if;
  -- The row that arrived passed _vip_tag_guard already; its rival goes with the same approval.
  _was := coalesce(current_setting('mm.vip_ok', true), '');
  perform set_config('mm.vip_ok', '1', true);
  delete from customer_tags
   where customer_id = new.customer_id
     and tag_id = case new.tag_id when 'tag_vip' then 'tag_vvip' else 'tag_vip' end;
  perform set_config('mm.vip_ok', _was, true);
  return null;
end $$;
revoke execute on function public._vip_one_tier() from public, anon, authenticated;

drop trigger if exists customer_tags_vip_one_tier on public.customer_tags;
create trigger customer_tags_vip_one_tier
  after insert or update of tag_id, customer_id on public.customer_tags
  for each row execute function public._vip_one_tier();

delete from public.customer_tags v
 where v.tag_id = 'tag_vip'
   and exists (select 1 from public.customer_tags w
                where w.customer_id = v.customer_id and w.tag_id = 'tag_vvip'
                  and (w.expires_at is null or w.expires_at > (extract(epoch from now()) * 1000)::bigint));

insert into supabase_migrations.schema_migrations (version, name)
values ('20261206150000', 'vip_vvip_one_tier')
on conflict do nothing;

commit;

-- Check (read only):
-- select (select count(*) from (select customer_id from customer_tags where tag_id in ('tag_vip', 'tag_vvip')
--           group by 1 having count(*) > 1) x) both_held,
--        (select prosecdef from pg_proc where proname = '_vip_one_tier') definer,
--        (select count(*) from pg_trigger where tgname = 'customer_tags_vip_one_tier') trig,
--        (select version from supabase_migrations.schema_migrations where version = '20261206150000') ledger;

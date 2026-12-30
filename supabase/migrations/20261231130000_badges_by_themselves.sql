-- ============================================================================
-- Badges the database can already prove are given by themselves (2026-12-30, the user: "make sure all badges that can be
-- given automatically are being given automatically").
--
-- 1. Volunteer: _vol_badges gave the first badge only for hours logged on an event. A crew volunteer's check-in and hours
--    logged on no event brought the 10 / 25 / 50 / 100 hour levels and never the badge itself, so somebody with 7 hours
--    held nothing. Any hours bring it now.
-- 2. Super Licence (Learn to ride): the learner who is the account's own holder ('self') has every active skill of the
--    ladder ticked (learn_progress, over all their sign-ups). A child or another adult on the sign-up is not the account,
--    so staff still give those by hand. A skill un-ticked takes back the one given here, never one staff gave.
-- 3. The Scrutineer ladder: a rider's own bike reports (bike_reports) the team marked resolved, 1 / 10 / 25 / 50 / 100. The
--    same fault on the same booking counts once; the reports a return files by itself ('Return: ...') are the staff's and
--    do not count. Opened again takes back a level given here that the count no longer reaches.
-- The triggers never refuse the write they follow: a badge that cannot be written is left for the next one.
-- Then the badges already earned are given.
--
-- Undo: drop trigger learn_progress_badge on public.learn_progress; drop trigger bike_reports_badge on public.bike_reports;
--       drop function public._badge_learn_trg(); drop function public._badge_report_trg();
--       drop function public._badge_learn(text); drop function public._badge_reports(text);
--       _vol_badges from 20261107130000.
-- ============================================================================

begin;

create or replace function public._vol_badges(p_cust text, p_session text, p_op text)
 returns int
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare _tot numeric; _top int := 0; L int; _id text;
begin
  select coalesce(c.volunteer_hours, 0) into _tot from customers c where c.id = p_cust;
  if (p_session is not null or coalesce(_tot, 0) > 0) and exists (select 1 from badges b where b.id = 'bd_volunteer') then
    insert into customer_badges (customer_id, badge_id, session_id, awarded_by)
    values (p_cust, 'bd_volunteer', p_session, left(coalesce(p_op, 'staff'), 60))
    on conflict do nothing;
  end if;
  foreach L in array array[10, 25, 50, 100] loop
    exit when coalesce(_tot, 0) < L;
    _id := 'bd_volunteer_' || L;
    continue when not exists (select 1 from badges b where b.id = _id);
    insert into customer_badges (customer_id, badge_id, session_id, awarded_by)
    values (p_cust, _id, p_session, left(coalesce(p_op, 'staff'), 60))
    on conflict do nothing;
    if found then _top := L; end if;
  end loop;
  return _top;
end $function$;
revoke all on function public._vol_badges(text, text, text) from public, anon, authenticated;

-- Super Licence for one account: given when its own holder has every active skill, taken back when not (ours only).
create or replace function public._badge_learn(p_cust text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_root text := _cust_root(p_cust); v_accts text[]; v_all int; v_has int;
begin
  if v_root is null or not exists (select 1 from customers c where c.id = v_root) then return; end if;
  v_accts := _accts_of(v_root);
  select count(*) into v_all from learn_skills s where s.active;
  select count(distinct s.key) into v_has
    from learn_applications a
    join learn_progress p on p.application_id = a.id and p.learner_who = 'self'
    join learn_skills s on s.active and p.skills ? s.key
   where a.customer_id = any(v_accts) and a.status in ('scheduled', 'done')
     /* the learner at that place is still the account's holder, as learn_ladder reads it */
     and coalesce(nullif(case when jsonb_array_length(a.learners) > 0 then a.learners -> (p.learner_idx::int) ->> 'who' else a.for_whom end, ''), 'self') = 'self';
  if v_all > 0 and v_has >= v_all then
    insert into customer_badges (customer_id, badge_id, note, awarded_by)
    select v_root, b.id, 'Learn to ride', 'system' from badges b where b.slug = 'super_licence' and not b.retired
    on conflict do nothing;
  else
    delete from customer_badges cb using badges b
     where b.id = cb.badge_id and b.slug = 'super_licence' and cb.customer_id = any(v_accts)
       and cb.awarded_by = 'system' and cb.note = 'Learn to ride';
  end if;
end $function$;
revoke all on function public._badge_learn(text) from public, anon, authenticated;

-- The Scrutineer ladder for one account, from its own reports the team marked resolved.
create or replace function public._badge_reports(p_cust text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_root text := _cust_root(p_cust); v_accts text[]; v_n int;
begin
  if v_root is null or not exists (select 1 from customers c where c.id = v_root) then return; end if;
  v_accts := _accts_of(v_root);
  select count(distinct (coalesce(r.booking_id, r.id::text), r.fault)) into v_n
    from bike_reports r
   where r.customer_id = any(v_accts) and r.status = 'resolved' and coalesce(r.note, '') not like 'Return: %';
  insert into customer_badges (customer_id, badge_id, note, awarded_by)
  select v_root, b.id, 'Bike reports', 'system'
    from (values ('scrutineer', 1), ('tech_inspector', 10), ('chief_scrutineer', 25), ('tech_delegate', 50), ('chief_engineer', 100)) l(slug, n)
    join badges b on b.slug = l.slug and not b.retired
   where v_n >= l.n
  on conflict do nothing;
  delete from customer_badges cb
   using badges b, (values ('scrutineer', 1), ('tech_inspector', 10), ('chief_scrutineer', 25), ('tech_delegate', 50), ('chief_engineer', 100)) l(slug, n)
   where b.id = cb.badge_id and b.slug = l.slug and v_n < l.n and cb.customer_id = any(v_accts)
     and cb.awarded_by = 'system' and cb.note = 'Bike reports';
end $function$;
revoke all on function public._badge_reports(text) from public, anon, authenticated;

create or replace function public._badge_learn_trg()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_cust text;
begin
  select a.customer_id into v_cust from learn_applications a where a.id = new.application_id;
  if v_cust is not null then perform _badge_learn(v_cust); end if;
  return null;
exception when others then
  raise warning 'learn_progress badge: %', sqlerrm;
  return null;
end $function$;
revoke all on function public._badge_learn_trg() from public, anon, authenticated;

create or replace function public._badge_report_trg()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if new.customer_id is not null and new.status is distinct from old.status then perform _badge_reports(new.customer_id); end if;
  return null;
exception when others then
  raise warning 'bike_reports badge: %', sqlerrm;
  return null;
end $function$;
revoke all on function public._badge_report_trg() from public, anon, authenticated;

drop trigger if exists learn_progress_badge on public.learn_progress;
create trigger learn_progress_badge after insert or update on public.learn_progress
  for each row execute function public._badge_learn_trg();
drop trigger if exists bike_reports_badge on public.bike_reports;
create trigger bike_reports_badge after update of status on public.bike_reports
  for each row execute function public._badge_report_trg();

-- What is earned already.
do $fill$
declare x record;
begin
  for x in select c.id from customers c where c.merged_into is null and coalesce(c.volunteer_hours, 0) > 0 loop
    perform _vol_badges(x.id, null, 'system');
  end loop;
  for x in select distinct a.customer_id as id from learn_applications a join learn_progress p on p.application_id = a.id where a.customer_id is not null loop
    perform _badge_learn(x.id);
  end loop;
  for x in select distinct r.customer_id as id from bike_reports r where r.customer_id is not null and r.status = 'resolved' loop
    perform _badge_reports(x.id);
  end loop;
end $fill$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231130000', 'badges_by_themselves')
on conflict (version) do nothing;

commit;

-- Check (read only): 0, 2, 0, 1
-- select (select count(*) from customers c where c.merged_into is null and c.volunteer_hours > 0 and not exists (select 1 from customer_badges b where b.customer_id = c.id and b.badge_id = 'bd_volunteer')) as volunteers_without_0,
--        (select count(*) from pg_trigger where tgname in ('learn_progress_badge', 'bike_reports_badge') and tgenabled = 'O') as triggers_2,
--        (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('_vol_badges', '_badge_learn', '_badge_reports', '_badge_learn_trg', '_badge_report_trg') and (not p.prosecdef or has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))) as open_0,
--        (select count(*) from supabase_migrations.schema_migrations where version = '20261231130000') as ledger_1;

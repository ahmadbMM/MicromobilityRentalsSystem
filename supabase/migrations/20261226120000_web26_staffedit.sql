-- ============================================================================
-- Staff editing: a handover note can be marked done, and Changes names a moved or edited booking and account (2026-12-26).
-- BOTH databases. Safe to run twice.
--
-- enh-staff-3  session_notes gains done_at and done_by (empty on every note there is: a note is open until it is marked). The
--              page sends done_at only; who and when are stamped here, and taken off again when a note is opened again. Anyone
--              with Bookings' edit right may mark a note done, so the update policy lets them in; the words of a note are still
--              its author's or an admin's to change (the trigger refuses anyone else, as the policy did). The author, the night
--              and the time stay fixed, as before. _session_notes_stamp is rebuilt whole: 20261111180300 wrote it and no later
--              file touches it.
-- enh-staff-4  The audit triggers of queue_entries and customers also fire on a change of: session_id, name, phone,
--              type_preference, size, height and group_id of a booking; birth_date, nationality, height, city and country of an
--              account. A name that is not a column of the table is left out. _audit_row itself is unchanged: it already writes
--              every column that differs, and only a real change fires it. Nothing that reads audit_log looks at the new
--              columns' lines (staff_undo_checkin and the price guard ask for status, price, paid and the bike by name).
--              _purge_old: anonymising an account renames its bookings, which the wider trigger now writes down with the old
--              name and phone. The same step deletes those lines, as it already does for the account's own. Patched in place
--              (last written by 20261028120200, then patched by later files); the expected text is there exactly once.
--
-- Locks: session_notes (small), and queue_entries and customers for the moment their trigger is replaced (lock_timeout 5s: a busy
-- desk makes the file stop with nothing changed; run it again). Not during a ride.
--
-- Roll back: re-run _session_notes_stamp, its policy "session notes own or admin update" from
-- 20261111180300, queue_entries_audit_upd from 20260928200000 and customers_audit_upd from 20261029150000. The columns may stay,
-- and _purge_old may keep the extra delete.
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- ── 1. A note is open until staff mark it done ──────────────────────────────
alter table public.session_notes add column if not exists done_at timestamptz;
alter table public.session_notes add column if not exists done_by text;

create or replace function public._session_notes_stamp()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  me text := left(coalesce(
    (select nullif(btrim(s.display_name), '') from staff s where s.user_id = auth.uid()),
    auth.jwt() ->> 'email',
    'staff'), 120);
begin
  if tg_op = 'UPDATE' then
    new.session_id := old.session_id;
    new.author_id := old.author_id;
    new.author_name := old.author_name;
    new.created_at := old.created_at;
    new.body := btrim(new.body);
    if new.body is distinct from old.body then
      if auth.uid() is not null and old.author_id is distinct from auth.uid() and not is_admin() then
        raise exception 'NOT_YOUR_NOTE' using errcode = '42501';
      end if;
      new.edited_at := now();
    else
      new.edited_at := old.edited_at;
    end if;
    if new.done_at is null then
      new.done_by := null;
    elsif old.done_at is null then
      new.done_at := now();
      new.done_by := me;
    else
      new.done_at := old.done_at;
      new.done_by := old.done_by;
    end if;
    return new;
  end if;
  new.created_at := now();
  new.edited_at := null;
  new.done_at := null;
  new.done_by := null;
  new.author_id := auth.uid();
  new.author_name := me;
  new.body := btrim(new.body);
  return new;
end $function$;
revoke all on function public._session_notes_stamp() from public, anon, authenticated;

drop policy if exists "session notes own or admin update" on public.session_notes;
create policy "session notes own or admin update" on public.session_notes for update to authenticated
  using ((select public.is_staff()) and (author_id = (select auth.uid()) or (select public.is_admin()) or (select public._staff_mod('queue', true))))
  with check ((select public.is_staff()) and (author_id = (select auth.uid()) or (select public.is_admin()) or (select public._staff_mod('queue', true))));

-- ── 2. What Changes can name ────────────────────────────────────────────────
do $trg$
declare
  x record; cols text[]; missing text;
begin
  for x in select * from (values
      ('queue_entries', 'queue_entries_audit_upd',
       array['price', 'paid', 'pay_method', 'card_amount', 'status', 'assigned_bike_id', 'promo_code'],
       array['session_id', 'name', 'phone', 'type_preference', 'size', 'height', 'group_id']),
      ('customers', 'customers_audit_upd',
       array['default_pay', 'hidden_types', 'merged_into', 'email', 'phone', 'name', 'gender'],
       array['birth_date', 'nationality', 'height', 'city', 'country'])) v(tb, tg, was, more)
  loop
    -- every column the trigger watched before is still there; a new one is taken when the table has it
    select string_agg(c, ', ') into missing from unnest(x.was) c
     where not exists (select 1 from information_schema.columns i where i.table_schema = 'public' and i.table_name = x.tb and i.column_name = c);
    if missing is not null then raise exception 'web26_staffedit: % has no column %', x.tb, missing; end if;
    select array_agg(c order by n) into cols from unnest(x.was || x.more) with ordinality u(c, n)
     where exists (select 1 from information_schema.columns i where i.table_schema = 'public' and i.table_name = x.tb and i.column_name = c);
    execute format('drop trigger if exists %I on public.%I', x.tg, x.tb);
    execute format('create trigger %I after update of %s on public.%I for each row when (%s) execute function public._audit_row()',
      x.tg, (select string_agg(quote_ident(c), ', ') from unnest(cols) c), x.tb,
      (select string_agg(format('old.%I is distinct from new.%I', c, c), ' or ') from unnest(cols) c));
  end loop;
end $trg$;

do $purge$
declare
  d text := pg_get_functiondef('public._purge_old(boolean)'::regprocedure);
  o constant text := $o$delete from audit_log where tbl = 'customers' and row_id = any(ids);$o$;
  a constant text := $a$delete from audit_log where tbl = 'queue_entries' and changed ?| array['name', 'phone'] and row_id in (select q.id::text from queue_entries q where q.customer_id = any(ids));$a$;
  n int;
begin
  if position(a in d) > 0 then raise notice 'web26_staffedit: _purge_old has this change already'; return; end if;
  n := (length(d) - length(replace(d, o, ''))) / length(o);
  if n <> 1 then raise exception 'web26_staffedit: _purge_old holds the expected text % times, not once: %', n, o; end if;
  execute replace(d, o, o || E'\n      ' || a);
end $purge$;

insert into supabase_migrations.schema_migrations (version, name) values ('20261226120000', 'web26_staffedit') on conflict do nothing;

do $chk$
declare f text;
begin
  foreach f in array array['public._session_notes_stamp()', 'public._purge_old(boolean)', 'public._audit_row()'] loop
    if not exists (select 1 from pg_proc p where p.oid = to_regprocedure(f) and p.prosecdef
                     and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
      raise exception 'web26_staffedit: % is missing, or lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') then raise exception 'web26_staffedit: anon may call %', f; end if;
  end loop;
  if (select count(*) from pg_trigger t where not t.tgisinternal
        and ((t.tgrelid = 'public.queue_entries'::regclass and t.tgname = 'queue_entries_audit_upd' and pg_get_triggerdef(t.oid) like '%session_id%')
          or (t.tgrelid = 'public.customers'::regclass and t.tgname = 'customers_audit_upd' and pg_get_triggerdef(t.oid) like '%birth_date%'))) <> 2 then
    raise exception 'web26_staffedit: an audit trigger is missing or too narrow';
  end if;
  if not exists (select 1 from pg_trigger t where t.tgrelid = 'public.session_notes'::regclass and t.tgname = 'session_notes_stamp') then
    raise exception 'web26_staffedit: session_notes_stamp is missing';
  end if;
end $chk$;
commit;
notify pgrst, 'reload schema';
-- check: select done_at, done_by from public.session_notes limit 1;

-- Old nights settled from one page (the owner, 2026-12-30): a night before today whose bookings were never closed gets one
-- of three answers from staff, They rode, They did not come or Called off, and can be put back as it was.
--
-- night_settles: one row a decision (which night, how, the bookings it changed and what each was before), read by the
-- accounts that see Bookings and written only by the two functions below. Booking ids only, no name, no phone.
-- staff_night_settle: Bookings' edit right, a past day only, only the bookings named and only while still waiting or on a
-- bike; at most 100 a call, the same decision id going on with the next hundred. A rider on a bike or checked in is
-- completed whichever of the first two is pressed; a booking still on a bike is never cancelled. Nothing calls it by itself.
-- staff_night_put_back: only what the decision changed, each only while it is still what the decision made it.
-- Runs twice; touches no booking.
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main
begin;

create table if not exists public.night_settles (
  id uuid primary key,
  session_id text not null,
  how text not null check (how in ('rode', 'noshow', 'off')),
  rows jsonb not null default '[]'::jsonb check (jsonb_typeof(rows) = 'array'),
  by_id uuid not null,
  by_name text,
  at timestamptz not null default now(),
  undone_at timestamptz,
  undone_by_name text
);
create index if not exists night_settles_at on public.night_settles (at desc);
alter table public.night_settles enable row level security;
revoke all on public.night_settles from public, anon, authenticated;
grant select on public.night_settles to authenticated;
drop policy if exists "night settles queue read" on public.night_settles;
create policy "night settles queue read" on public.night_settles for select to authenticated using ((select public._staff_mod('queue', false)));

create or replace function public.staff_night_settle(p_id uuid, p_session_id text, p_how text, p_ids text[])
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare
  s public.sessions%rowtype; n public.night_settles%rowtype; q public.queue_entries%rowtype;
  v_day text; v_at timestamptz; v_id text; v_to text; v_wal boolean; v_new jsonb := '[]'; v_bad jsonb := '[]'; v_name text;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_id is null or p_how is null or p_how not in ('rode', 'noshow', 'off') then raise exception 'BAD_HOW' using errcode = '22023'; end if;
  if coalesce(cardinality(p_ids), 0) > 100 then raise exception 'TOO_MANY: at most 100 bookings at once' using errcode = '22023'; end if;
  -- Called off gives wallet money back: not from a first-names-only account, as every refund
  if p_how = 'off' and _staff_pii_min() then raise exception 'PII_MIN_MONEY: refund' using errcode = 'P0001'; end if;
  select * into s from public.sessions where id = p_session_id;
  if not found then raise exception 'SESSION_NOT_FOUND' using errcode = 'P0001'; end if;
  v_day := left(coalesce(nullif(s.session_date::text, ''), s.id), 10);
  if v_day !~ '^\d{4}-\d{2}-\d{2}$' or v_day >= to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD') then
    raise exception 'NIGHT_NOT_OVER: only a night before today' using errcode = 'P0001';
  end if;
  v_at := (v_day || ' 23:59:00+03')::timestamptz;   -- the stamps belong to the night, not to the day it was tidied
  select left(nullif(btrim(st.display_name), ''), 60) into v_name from public.staff st where st.user_id = auth.uid();
  insert into public.night_settles (id, session_id, how, by_id, by_name) values (p_id, p_session_id, p_how, auth.uid(), v_name)
    on conflict (id) do nothing;
  select * into n from public.night_settles where id = p_id for update;
  if n.session_id <> p_session_id or n.how <> p_how or n.by_id <> auth.uid() or n.undone_at is not null then
    raise exception 'BAD_SETTLE' using errcode = '22023';
  end if;

  for v_id in select distinct x from unnest(coalesce(p_ids, '{}')) x where x is not null order by x loop
    begin
      select * into q from public.queue_entries where id = v_id and session_id = p_session_id for update;
      if not found or q.status not in ('waiting', 'active') then
        -- the same call sent twice: what it did the first time is already in the list
        if not exists (select 1 from jsonb_array_elements(n.rows) r where r->>'id' = v_id) then
          v_bad := v_bad || jsonb_build_array(jsonb_build_object('id', v_id, 'code', 'CHANGED'));
        end if;
        continue;
      end if;
      v_wal := coalesce(q.paid, false) and q.pay_method = 'wallet';
      if p_how = 'off' then
        if q.status = 'active' and (q.assigned_bike_id is not null
             or exists (select 1 from public.bike_assignments a where a.booking_id = q.id and a.returned_at is null)) then
          v_bad := v_bad || jsonb_build_array(jsonb_build_object('id', v_id, 'code', 'ON_BIKE'));
          continue;
        end if;
        v_to := 'cancelled';
        update public.queue_entries set status = 'cancelled', cancelled_by = 'staff', cancel_reason = 'session_cancelled', cancelled_at = v_at where id = v_id;
      elsif p_how = 'rode' or q.status = 'active' or q.checked_in_at is not null then
        v_to := 'done';
        if q.status = 'active' then perform public._desk_return_one(jsonb_build_object('id', v_id, 'cond', 'ok'), null);
        else update public.queue_entries set status = 'done' where id = v_id; end if;
      else
        v_to := 'noshow';
        update public.queue_entries set status = 'noshow', noshow_at = v_at where id = v_id;
      end if;
      v_new := v_new || jsonb_build_array(jsonb_build_object('id', v_id, 'was', q.status, 'to', v_to, 'wal', v_wal));
    exception when others then
      v_bad := v_bad || jsonb_build_array(jsonb_build_object('id', v_id, 'code', sqlstate, 'message', sqlerrm));
    end;
  end loop;

  if n.rows = '[]'::jsonb and v_new = '[]'::jsonb then delete from public.night_settles where id = p_id;   -- a decision that changed nothing is not one
  else update public.night_settles set rows = rows || v_new where id = p_id; end if;
  return jsonb_build_object('ok', true, 'rows', v_new, 'failed', v_bad);
end $fn$;

create or replace function public.staff_night_put_back(p_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $fn$
declare n public.night_settles%rowtype; x jsonb; v_got text; v_ok jsonb := '[]'; v_bad jsonb := '[]'; v_unpaid int := 0; v_name text;
begin
  if not is_staff() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if not _staff_mod('queue', true) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  select * into n from public.night_settles where id = p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0001'; end if;
  if n.undone_at is not null then return jsonb_build_object('ok', true, 'noop', true, 'rows', '[]'::jsonb, 'failed', '[]'::jsonb, 'unpaid', 0); end if;

  for x in select value from jsonb_array_elements(n.rows) loop
    begin
      v_got := null;
      if x->>'to' = 'done' and x->>'was' = 'active' then
        if exists (select 1 from public.queue_entries where id = x->>'id' and session_id = n.session_id and status = 'done') then
          perform public.staff_unreturn(x->>'id', null, false, true);   -- a bike somebody else has by now stays theirs
          v_got := x->>'id';
        end if;
      elsif x->>'to' = 'done' then
        update public.queue_entries set status = x->>'was' where id = x->>'id' and session_id = n.session_id and status = 'done' returning id into v_got;
      elsif x->>'to' = 'noshow' then
        update public.queue_entries set status = x->>'was', noshow_at = null where id = x->>'id' and session_id = n.session_id and status = 'noshow' returning id into v_got;
      else
        update public.queue_entries set status = x->>'was', cancelled_at = null, cancelled_by = null, cancel_reason = null
         where id = x->>'id' and session_id = n.session_id and status = 'cancelled' and cancel_reason = 'session_cancelled' returning id into v_got;
        if v_got is not null and coalesce((x->>'wal')::boolean, false) then
          begin   -- paid from the wallet: taken from it again, or left to pay when it no longer holds that much
            update public.queue_entries set paid = true, pay_method = 'wallet' where id = v_got;
          exception when others then v_unpaid := v_unpaid + 1; end;
        end if;
      end if;
      if v_got is null then v_bad := v_bad || jsonb_build_array(jsonb_build_object('id', x->>'id', 'code', 'CHANGED'));
      else v_ok := v_ok || jsonb_build_array(x); end if;
    exception when others then
      v_bad := v_bad || jsonb_build_array(jsonb_build_object('id', x->>'id', 'code', sqlstate, 'message', sqlerrm));
    end;
  end loop;

  select left(nullif(btrim(st.display_name), ''), 60) into v_name from public.staff st where st.user_id = auth.uid();
  update public.night_settles set undone_at = now(), undone_by_name = v_name where id = p_id;
  return jsonb_build_object('ok', true, 'rows', v_ok, 'failed', v_bad, 'unpaid', v_unpaid);
end $fn$;

revoke all on function public.staff_night_settle(uuid, text, text, text[]) from public, anon;
revoke all on function public.staff_night_put_back(uuid) from public, anon;
grant execute on function public.staff_night_settle(uuid, text, text, text[]) to authenticated;
grant execute on function public.staff_night_put_back(uuid) to authenticated;

do $chk$
begin
  if has_function_privilege('anon', 'public.staff_night_settle(uuid,text,text,text[])', 'execute')
     or has_function_privilege('anon', 'public.staff_night_put_back(uuid)', 'execute')
     or has_table_privilege('anon', 'public.night_settles', 'select')
     or has_table_privilege('authenticated', 'public.night_settles', 'insert') then
    raise exception 'night_settles: its rights are not as written here';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261231170300', 'sp170_a_close')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

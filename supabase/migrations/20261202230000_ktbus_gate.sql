-- ============================================================================
-- KAUST Triathlon Transport: KAUST gate access (the user, 2026-12-02: "put the last step a yes or no question: do you have
-- KAUST gate access either through the link when registering for the triathlon race or when booking the hotel? if not give
-- them this link to book https://vms.kaust.edu.sa/Public/EventVisitors/VisitorsInformation?UniqueKey=...").
--   1. queue_entries.kt_gate boolean null: the rider's answer (true = has gate access, false = not yet, null = not asked,
--      a booking made before this). The answer never blocks the booking; the app shows the booking link on a No.
--   2. customer_set_kt_gate(p_id, p_token, p_entry, p_yes) -> jsonb {ok, kt_gate}: the rider's own live ktbus row only
--      (same token check as customer_set_kt_trans; NOT_KTBUS otherwise). Called right after customer_set_kt_trans, and from
--      the ticket ("I have it now"). Staff read the column in Bookings and may write it as any column.
-- Built on 20261202160000_ktri_transport (applied). Safe before the app: nothing reads the column until the app does.
-- Undo: drop function public.customer_set_kt_gate(text,text,text,boolean); alter table public.queue_entries drop column kt_gate.
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- ── 1. The answer on the booking ──────────────────────────────────────────────
alter table public.queue_entries add column if not exists kt_gate boolean;
comment on column public.queue_entries.kt_gate is
  'KAUST Triathlon Transport: the rider has KAUST gate access (true), not yet (false), not asked (null) (20261202230000).';

-- ── 2. The rider's answer ─────────────────────────────────────────────────────
create or replace function public.customer_set_kt_gate(p_id text, p_token text, p_entry text, p_yes boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare x record;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    raise exception 'DENIED' using errcode = '42501';
  end if;
  if p_yes is null then
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'kt_gate';
  end if;
  select q.id, q.status, coalesce(s.ride_kind, '') as rk into x
    from queue_entries q join sessions s on s.id = q.session_id
   where q.id = p_entry and q.customer_id = p_id
   for update of q;
  if not found or x.rk <> 'ktbus' or coalesce(x.status, '') in ('cancelled', 'removed', 'noshow', 'done') then
    raise exception 'NOT_KTBUS' using errcode = 'P0001', detail = 'NOT_KTBUS';
  end if;
  update queue_entries set kt_gate = p_yes where id = p_entry;
  return jsonb_build_object('ok', true, 'kt_gate', p_yes);
end $function$;
revoke all on function public.customer_set_kt_gate(text, text, text, boolean) from public;
grant execute on function public.customer_set_kt_gate(text, text, text, boolean) to anon, authenticated;

-- ── checks ─────────────────────────────────────────────────────────────────────
do $chk$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'queue_entries'
                   and column_name = 'kt_gate' and data_type = 'boolean') then
    raise exception 'queue_entries.kt_gate is missing';
  end if;
  if not exists (select 1 from pg_proc p where p.oid = 'public.customer_set_kt_gate(text,text,text,boolean)'::regprocedure
                   and p.prosecdef and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then
    raise exception 'customer_set_kt_gate is missing, or lost SECURITY DEFINER or its search_path';
  end if;
  if not has_function_privilege('anon', 'public.customer_set_kt_gate(text,text,text,boolean)', 'execute')
     or not has_function_privilege('authenticated', 'public.customer_set_kt_gate(text,text,text,boolean)', 'execute') then
    raise exception 'customer_set_kt_gate is not callable by the app';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261202230000', 'ktbus_gate')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
commit;

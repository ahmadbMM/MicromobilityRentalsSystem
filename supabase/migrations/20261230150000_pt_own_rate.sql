-- A part-timer's own rate per hour (the user, 2026-12-30: "allow me to change the amount per hour to charge each part
-- timer individually").
--
-- Until now the rate came from the kind of work alone (part_timer_kinds.rate), so two people doing the same work were
-- always paid the same. part_timers.own_rate is one person's rate: when it is set, a new entry for that person starts
-- from it whatever the kind of work, in Team > Part-timers > Log hours, on the close-out's hours sheet and at the
-- check-out of a work check-in. Empty (null) keeps the kind's rate, as before. An entry still keeps its own rate, so a
-- rate changed later leaves the past as it was.
--
-- The old part_timers.rate (20261007210000, "not null default 0", unread since the kinds of work arrived an hour
-- later) is left alone: a 0 there never meant "paid nothing".
--
--  1. part_timers.own_rate numeric(8,2), null or 0 to 10000. Admins write it as they write the rest of the row (the
--     table's own policies; nobody else reads the table).
--  2. _pt_clock_close: the entry a check-out writes is paid at own_rate when the person has one, else at the usual
--     kind's rate as before. The kind on the entry and the 'nokind' flag do not change. Header copied from
--     20261224230000; `create or replace` keeps its grants (none: no client execute).
--
-- Undo:
--   re-run _pt_clock_close from 20261224230000_pt_self_checkin.sql, then
--   alter table public.part_timers drop column if exists own_rate;
--   delete from supabase_migrations.schema_migrations where version = '20261230150000';

begin;

alter table public.part_timers add column if not exists own_rate numeric(8,2);
do $c$
begin
  if not exists (select 1 from pg_constraint where conname = 'part_timers_own_rate_check') then
    alter table public.part_timers add constraint part_timers_own_rate_check
      check (own_rate is null or (own_rate >= 0 and own_rate <= 10000));
  end if;
end $c$;
comment on column public.part_timers.own_rate is 'The person''s own rate per hour: a new entry starts from it whatever the kind of work; null = the kind''s rate (20261230150000).';

create or replace function public._pt_clock_close(p_id bigint, p_out timestamptz, p_by text, p_dist integer, p_acc integer)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare c part_timer_clock%rowtype; v_h numeric; v_sid text; v_kind bigint; v_rate numeric := 0; v_shift bigint; v_vh bigint;
        v_pending boolean := false; v_own numeric;
begin
  select * into c from part_timer_clock where id = p_id for update;
  if not found or c.out_at is not null or c.voided_at is not null then return jsonb_build_object('ok', false, 'error', 'none'); end if;
  v_h := _pt_clock_hours(c.count_from, p_out);
  v_sid := _pt_clock_session(c.in_at, p_out);
  update part_timer_clock
     set out_at = p_out, out_by = p_by, out_uid = auth.uid(), out_dist = p_dist, out_acc = p_acc, hours = v_h, session_id = v_sid
   where id = c.id;
  if v_h > 0 and c.category = 'part_timer' then
    begin
      select k.id, k.rate into v_kind, v_rate
        from part_timers p join part_timer_kinds k on k.id = p.kind_id where p.user_id = c.part_timer_id;
      if v_kind is null and (select count(*) from part_timer_kinds where active) = 1 then
        select k.id, k.rate into v_kind, v_rate from part_timer_kinds k where k.active;
      end if;
      -- the person's own rate comes first (20261230150000)
      select p.own_rate into v_own from part_timers p where p.user_id = c.part_timer_id;
      insert into part_timer_shifts (part_timer_id, work_date, session_id, kind_id, hours, rate, note)
      values (c.part_timer_id, (c.in_at at time zone 'Asia/Riyadh')::date, v_sid, v_kind, v_h, coalesce(v_own, v_rate, 0),
              to_char(c.in_at at time zone 'Asia/Riyadh', 'HH24:MI') || ' - ' || to_char(p_out at time zone 'Asia/Riyadh', 'HH24:MI'))
      returning id into v_shift;
      update part_timer_clock set shift_id = v_shift where id = c.id;
    exception when others then v_pending := true;
    end;
  elsif v_h > 0 then
    begin
      v_vh := _pt_clock_vol(c.id);
      if v_vh is null then v_pending := true; else update part_timer_clock set vh_id = v_vh where id = c.id; end if;
    exception when others then v_pending := true;
    end;
  end if;
  return jsonb_build_object('ok', true, 'id', c.id, 'in', c.in_at, 'out', p_out, 'h', v_h, 'sid', v_sid, 'pending', v_pending,
                            'nokind', c.category = 'part_timer' and v_h > 0 and v_kind is null and not v_pending);
end $$;
revoke all on function public._pt_clock_close(bigint, timestamptz, text, integer, integer) from public, anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261230150000', 'pt_own_rate')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;

-- Check (read-only):
-- select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'part_timers' and column_name = 'own_rate') col,
--        (select prosecdef and prosrc like '%coalesce(v_own, v_rate, 0)%' from pg_proc where proname = '_pt_clock_close') fn,
--        (select name from supabase_migrations.schema_migrations where version = '20261230150000') ledger;

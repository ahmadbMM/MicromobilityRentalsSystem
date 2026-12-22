-- ============================================================================
-- The first-names-only desk may undo a check-in (scanning and check-in round, 2026-12-22, follow-up to 20261222230000).
--
-- _pgrst_pre_request refuses a staff_pii_min desk any RPC missing from _pii_min_rpcs() (PII_MIN). staff_undo_checkin was
-- not added there, so every Undo on such a desk would have been refused. It returns no name, phone or email (status, W
-- number, bike ids, check-in time and staff uuid, payment columns, a deposit's amount and method), as staff_checkin does.
-- Idempotent. Rollback: remove 'staff_undo_checkin', from _pii_min_rpcs().
-- ============================================================================

begin;

do $do$
declare d text;
begin
  d := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
  if position('staff_undo_checkin' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, $a$'staff_checkin',$a$, ''))) / length($a$'staff_checkin',$a$) <> 1 then
    raise exception 'anchor not found exactly once in _pii_min_rpcs';
  end if;
  d := replace(d, $a$'staff_checkin',$a$, $b$'staff_checkin', 'staff_undo_checkin',$b$);
  execute d;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222233000', 'sc_undo_pii_min') on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select 'staff_undo_checkin' = any(public._pii_min_rpcs()) as allowed;

-- ============================================================================
-- The first-names-only desk may read the self check-in window (2026-12-25, follow-up to 20261225130000).
--
-- Both session forms now show the Self check-in setting's times for a Saturday ride (sat_selfci_window), and
-- _pgrst_pre_request refuses a staff_pii_min desk any RPC missing from _pii_min_rpcs() (PII_MIN), so that desk's forms
-- would have shown 05:30 and 06:45 whatever the setting is. The function returns the two times and two flags: no name,
-- phone or email. Idempotent. Rollback: remove 'sat_selfci_window', from _pii_min_rpcs().
-- ============================================================================

begin;

do $do$
declare d text;
begin
  d := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
  if position('''sat_selfci_window''' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, $a$'list_sessions',$a$, ''))) / length($a$'list_sessions',$a$) <> 1 then
    raise exception 'anchor not found exactly once in _pii_min_rpcs';
  end if;
  d := replace(d, $a$'list_sessions',$a$, $b$'list_sessions', 'sat_selfci_window',$b$);
  execute d;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225140000', 'selfci_window_pii_min') on conflict (version) do nothing;

commit;

-- Check (read-only):
-- select 'sat_selfci_window' = any(public._pii_min_rpcs()) as allowed, cardinality(public._pii_min_rpcs()) as n; -- true, 69

-- ============================================================================
-- Full review 2026-12-25, app-02#2 (rdelta1-3): a volunteer's scanner says when a ticket's live code is old or wrong.
--
-- The app checks a live code's tail against the booking's secret (queue_entries.ticket_key, 20261222232000). The desk and
-- the Door get today's secrets from staff_ticket_keys(), which answers is_staff() accounts only, so a Blood Donation
-- volunteer's phone never had one and the check never ran. staff_volunteer_find now answers 'tk', the secret of the
-- booking found, for a scanned code only: never for a search by number or by mobile. The app reads row.tk already.
--
-- Patched in place from its live text, so security definer, search_path and the grants stay. Touches no row.
-- Safe before or after the app: a page that does not know 'tk' ignores it; a page without it reads the code as before.
--
-- Rollback: the two replacements below run backwards.
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================

begin;
set local lock_timeout = '5s';

create or replace function pg_temp._once(def text, a text, b text) returns text language plpgsql as $f$
begin
  if position(b in def) > 0 then return def; end if;
  if (length(def) - length(replace(def, a, ''))) / length(a) <> 1 then
    raise exception 'anchor not found exactly once: %', left(a, 90);
  end if;
  return replace(def, a, b);
end $f$;

do $do$
declare v text;
begin
  select pg_get_functiondef('public.staff_volunteer_find'::regproc) into v;
  v := pg_temp._once(v,
    $a$select q.id, q.name, q.queue_num, q.status, q.donated_at, q.blood_role$a$,
    $b$select q.id, q.name, q.queue_num, q.status, q.donated_at, q.blood_role, q.ticket_key$b$);
  v := pg_temp._once(v,
    $a$'donated', r.donated_at is not null,$a$,
    $b$'donated', r.donated_at is not null,
             'tk', case when _scan then r.ticket_key end,  -- the live code's secret, for a scanned code only (20261225120000)$b$);
  execute v;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261225120000', 'bh25_f1_volunteer_scan_key')
on conflict (version) do nothing;

commit;

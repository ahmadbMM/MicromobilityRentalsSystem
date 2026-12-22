-- ============================================================================
-- 20261222232000_sc_ticket_code
--
-- The live ticket code (scanning and check-in round, item L07; the owner, Q7: riders share screenshots of their
-- tickets). Additive only.
--
--  1. queue_entries.ticket_key: a secret of 32 hex characters per booking, given to every booking (the default fills
--     every row in the one rewrite that adds the column: no row trigger, no realtime message per row). The rider's
--     ticket shows <ref>.<30 s window>.<HMAC-SHA256(ticket_key, "<booking id>.<window>"), first 8 hex>, which changes
--     every 30 s; the desk's scanner checks it on the phone. Who reads it:
--       - the booking's owner: my_bookings (select *, token-checked) returns the column with their own rows, unchanged;
--       - staff: staff_sync's whole rows (to_jsonb(q)) and their own reads, as every queue_entries column (no column
--         grants exist on queue_entries), and staff_ticket_keys below for today's bookings in one small read;
--       - nobody else: queue_public names its columns, and riders have no read of the table.
--  2. staff_ticket_keys(): {booking id: ticket_key} of the live bookings of today's sessions (Riyadh), for the scanner's
--     offline check. Staff only (is_staff() refuses the volunteer role); on the first-names-only desk allow-list (a
--     secret is not personal data, and the desk scans tickets).
--
-- Safe before or after the app: before this runs, tickets keep their plain code and the scanner reads codes as before.
--
-- Rollback: drop function if exists public.staff_ticket_keys(); remove 'staff_ticket_keys' from _pii_min_rpcs;
--   alter table public.queue_entries drop column if exists ticket_key;
-- Idempotent.
-- ============================================================================

begin;

alter table public.queue_entries
  add column if not exists ticket_key text default replace(gen_random_uuid()::text, '-', '');
comment on column public.queue_entries.ticket_key is
  'The live ticket code''s secret (20261222232000): the rider''s ticket shows ref.window.mac, mac = HMAC-SHA256 of '
  '"<id>.<30 s window, base 36>" under this key, first 8 hex. Owner via my_bookings, staff via staff_ticket_keys.';

create or replace function public.staff_ticket_keys()
 returns jsonb
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  -- (20261222232000) today's live bookings (Riyadh), for the scanner's check of a live ticket code
  select coalesce(jsonb_object_agg(q.id, q.ticket_key), '{}'::jsonb)
    from queue_entries q
   where coalesce(is_staff(), false)
     and left(q.session_date::text, 10) = to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM-DD')
     and coalesce(q.status, '') not in ('cancelled', 'removed')
     and q.ticket_key is not null
$function$;
revoke execute on function public.staff_ticket_keys() from public, anon;
grant  execute on function public.staff_ticket_keys() to authenticated;

do $do$
declare d text;
begin
  d := pg_get_functiondef('public._pii_min_rpcs()'::regprocedure);
  if position('staff_ticket_keys' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, $a$'staff_checkin',$a$, ''))) / length($a$'staff_checkin',$a$) <> 1 then
    raise exception 'anchor not found exactly once in _pii_min_rpcs';
  end if;
  d := replace(d, $a$'staff_checkin',$a$, $b$'staff_checkin', 'staff_ticket_keys',$b$);
  execute d;
end $do$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261222232000', 'sc_ticket_code') on conflict (version) do nothing;

commit;

-- Read-only check after applying (expect: true, 0, true, true, false; bad_keys counts a key that is not 32 hex, nulls aside):
-- select exists (select 1 from information_schema.columns where table_name = 'queue_entries' and column_name = 'ticket_key') as col,
--        (select count(*) from public.queue_entries where ticket_key !~ '^[0-9a-f]{32}$') as bad_keys,
--        (select prosecdef from pg_proc where oid = 'public.staff_ticket_keys()'::regprocedure) as definer,
--        'staff_ticket_keys' = any(public._pii_min_rpcs()) as desk,
--        has_function_privilege('anon', 'public.staff_ticket_keys()', 'execute') as anon_can;

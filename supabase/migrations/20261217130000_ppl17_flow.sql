-- ============================================================================
-- People round (2026-12-17), builder "flow": At risk becomes a to-do list (item 24).
--
--   customer_contacts.by_hand   true on a "Contacted" written from People > At risk: staff reached the rider by a call,
--                               in person, or a WhatsApp written by hand. It clears the rider from the to-do list for
--                               30 days (or until they ride again) and shows on the account's timeline. The rows the
--                               page writes itself when a WhatsApp link is opened keep false.
--   customer_contacts.note      an optional short line with it ("left a voicemail"), at most 280 characters.
--   channel                     takes 'in_person' too.
--
-- Same table, same staff-only RLS (read and insert by is_staff(), delete by is_admin(); nothing for anon), same stamp
-- trigger (when and who). The page works before this is applied: it reads the table as before and does not offer
-- Contacted until the column is there.
--
-- Team views (item 22) need nothing here: shared Accounts views already live in staff_options 'views', guarded by
-- _staff_views_guard (20261111180200).
--
-- Rollback:
--   alter table public.customer_contacts drop column if exists by_hand, drop column if exists note;
--   delete from public.customer_contacts where channel = 'in_person';
--   alter table public.customer_contacts drop constraint if exists customer_contacts_channel_check;
--   alter table public.customer_contacts add constraint customer_contacts_channel_check
--     check (channel in ('whatsapp', 'call', 'email'));
-- Idempotent: safe to re-run.
-- ============================================================================

begin;
set local lock_timeout = '5s';

alter table public.customer_contacts add column if not exists by_hand boolean not null default false;
alter table public.customer_contacts add column if not exists note text;

alter table public.customer_contacts drop constraint if exists customer_contacts_note_check;
alter table public.customer_contacts add constraint customer_contacts_note_check
  check (note is null or length(note) <= 280);

alter table public.customer_contacts drop constraint if exists customer_contacts_channel_check;
alter table public.customer_contacts add constraint customer_contacts_channel_check
  check (channel in ('whatsapp', 'call', 'email', 'in_person'));

comment on column public.customer_contacts.by_hand is 'staff-only: a Contacted written from People > At risk (20261217120000); false for an opened WhatsApp link';
comment on column public.customer_contacts.note is 'staff-only: a short line staff wrote with a Contacted (20261217120000)';

-- ── Checks ───────────────────────────────────────────────────────────────────────────────────────
do $chk$
begin
  if not (select relrowsecurity from pg_class where oid = 'public.customer_contacts'::regclass) then
    raise exception 'row level security is off on customer_contacts';
  end if;
  if has_table_privilege('anon', 'public.customer_contacts', 'select')
     or has_table_privilege('anon', 'public.customer_contacts', 'insert') then
    raise exception 'anon can reach customer_contacts';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'customer_contacts' and column_name = 'by_hand') then
    raise exception 'customer_contacts.by_hand is missing';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261217120000', 'ppl17_flow')
on conflict (version) do nothing;

commit;

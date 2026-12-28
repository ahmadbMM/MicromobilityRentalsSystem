-- Victory Lap 2nd Edition is paid on the organiser's website (the user, 2026-12-28: "the payment for victory lap is going to
-- be throught their website on this link ... make it the last step in the registration in our website, and tell them that
-- we have a ... code that discounts 30% and only show it for community members make sure the discount code is only
-- visible for community members"). The link is the date's own setting, sessions.vl.pay_url, which everybody may read. The
-- members' discount code is not: it is in no page, no session row and no file of this repository.
--
--   1. session_member_codes: one code per session, with the percent it takes off. Staff read and write it; anon and riders
--      cannot read the table at all.
--   2. customer_vl_code(p_id, p_token, p_session): the code and its percent for a signed-in Community member (an active
--      Saturday tag, _member_active), null for anybody else, a Victory Lap tag holder who is not a member included.
--
-- The code's own row is written by hand in each database, never from a file here:
--   insert into public.session_member_codes (session_id, code, pct) values ('<session id>', '<the code>', <percent>)
--   on conflict (session_id) do update set code = excluded.code, pct = excluded.pct;
--
-- To undo: drop function public.customer_vl_code(text, text, text); drop table public.session_member_codes;
begin;

create table if not exists public.session_member_codes (
  session_id text primary key references public.sessions (id) on delete cascade,
  code text not null,
  pct integer,
  created_at timestamptz not null default now(),
  constraint session_member_codes_code_chk check (code ~ '^[A-Za-z0-9_-]{3,40}$'),
  constraint session_member_codes_pct_chk check (pct is null or pct between 1 and 100)
);
comment on table public.session_member_codes is
  'A discount code at an organiser''s own checkout, told to Community members alone through customer_vl_code; staff read and write it (20261228150000).';
alter table public.session_member_codes enable row level security;
revoke all on public.session_member_codes from public, anon, authenticated;
grant select, insert, update, delete on public.session_member_codes to authenticated;
drop policy if exists session_member_codes_staff on public.session_member_codes;
create policy session_member_codes_staff on public.session_member_codes for all to authenticated using (is_staff()) with check (is_staff());

create or replace function public.customer_vl_code(p_id text, p_token text, p_session text)
returns jsonb
language plpgsql stable security definer set search_path to 'public', 'extensions'
as $function$
declare r jsonb;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return null; end if;
  if not _member_active(p_id) then return null; end if;
  select jsonb_build_object('code', c.code, 'pct', c.pct) into r from session_member_codes c where c.session_id = p_session;
  return r;
end $function$;
revoke all on function public.customer_vl_code(text, text, text) from public;
grant execute on function public.customer_vl_code(text, text, text) to anon, authenticated;

do $chk$
begin
  if has_table_privilege('anon', 'public.session_member_codes', 'select') then
    raise exception 'session_member_codes can be read without signing in';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'public.session_member_codes'::regclass) then
    raise exception 'session_member_codes has no row level security';
  end if;
  if exists (select 1 from pg_proc p where p.oid = 'public.customer_vl_code(text,text,text)'::regprocedure and (not p.prosecdef or p.proconfig is null)) then
    raise exception 'customer_vl_code lost SECURITY DEFINER or its search_path';
  end if;
  if not has_function_privilege('anon', 'public.customer_vl_code(text,text,text)', 'execute') then
    raise exception 'customer_vl_code has no client grant';
  end if;
  if public.customer_vl_code('nobody', 'x', 'none') is not null then
    raise exception 'customer_vl_code answered without a sign-in';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261228150000', 'vl_member_code')
on conflict (version) do nothing;
commit;

-- Check (read-only; expect false, true, null):
-- select has_table_privilege('anon', 'public.session_member_codes', 'select') as anon_reads,
--        has_function_privilege('anon', 'public.customer_vl_code(text,text,text)', 'execute') as callable,
--        public.customer_vl_code('nobody', 'x', 'none') as without_sign_in;

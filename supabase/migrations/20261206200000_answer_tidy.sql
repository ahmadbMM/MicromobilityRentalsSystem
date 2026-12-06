-- ============================================================================
-- Tidy answers: capital letters, and one name for answers that mean the same (the user, 2026-12-06: "add me a
-- page that has all similarities in fields and allow me to name them in one name ... make all fields have the
-- first letter uppercase force the current ones and future ones").
--
--  1. _cap_words(text, is_name): trims, folds runs of spaces into one, and gives every word a capital first
--     letter. Nothing else changes: "IT", "CEO" and "KAUST" keep their capitals. In a profession or a company a
--     short joining word that was typed in small letters ("of", "and", "at", "de" ...) stays small unless it opens
--     the answer; a name capitalises every word. A word that opens with a digit is left alone ("3rd"). Arabic
--     has no capitals and passes through (trimmed only).
--  2. answer_names (field, akey, variant, name): one name staff gave to a set of answers. akey is _answer_key(answer):
--     lower case, Arabic hamza/alef forms, taa marbuta and alef maqsura folded, diacritics and everything that is
--     not a letter or a digit dropped ("Student.", "student", " STUDENT " share one key); variant is one answer
--     with that key as it was typed, for staff to read.
--  3. _answer_tidy(field, text): the saved name for that answer's key, else _cap_words.
--  4. Triggers, BEFORE INSERT OR UPDATE (every update, so a row touched later is tidied too):
--       customers: name, emergency_name, emergency2_name (names), profession, workplace (named answers),
--                  sport_other (capitals);
--       community_applications, learn_applications: name, profession, workplace.
--     A tidy that would leave a name or sport shorter than 2 characters keeps what was there (their checks need 2).
--  5. staff_answer_name(field, from[], to, remember, by): People edit access. Every account and application whose
--     answer is one of `from` gets `to`; with remember, every key of `from` (and of `to`) is saved, so later answers
--     with those keys get `to` as they are saved; saved names that pointed at one of `from` move to `to`.
--     Returns the number of accounts changed.
--     staff_answer_forget(field, keys[]): removes saved names (People edit access).
--     Staff read answer_names directly (People view access).
--  6. Every existing row is tidied once, here (accounts, and both kinds of application).
--
-- Rollback: drop the three triggers, the two staff functions, answer_names and the helpers. The tidied text stays.
-- Idempotent: create or replace / if not exists throughout; the tidy-once updates change nothing on a second run.
-- ============================================================================

begin;

-- 1 ── capitals ─────────────────────────────────────────────────────────────────────────────────────────
create or replace function public._cap_words(p text, p_name boolean default false)
 returns text
 language plpgsql
 immutable
 set search_path to 'public'
as $function$
declare
  w text; pre text; rest text; out text := ''; i int := 0;
  small text[] := array['of','and','at','in','the','for','to','on','by','with','from','or','de','da','do','du','des',
                        'del','la','le','y','e','et','&'];
begin
  if p is null then return null; end if;
  p := btrim(regexp_replace(p, '\s+', ' ', 'g'));
  if p = '' then return p; end if;
  foreach w in array string_to_array(p, ' ') loop
    i := i + 1;
    if i > 1 then out := out || ' '; end if;
    if i > 1 and not p_name and w = any(small) then out := out || w; continue; end if;
    pre := coalesce(substring(w from '^[("''\[“‘«]+'), '');
    rest := substr(w, length(pre) + 1);
    if left(rest, 1) ~ '^[[:alpha:]]$' then
      out := out || pre || upper(left(rest, 1)) || substr(rest, 2);
    else
      out := out || w;
    end if;
  end loop;
  return out;
end $function$;

-- 2 ── one name for answers that mean the same ──────────────────────────────────────────────────────────
create or replace function public._answer_key(p text)
 returns text
 language sql
 immutable
 set search_path to 'public'
as $function$
  select regexp_replace(translate(lower(coalesce(p, '')), 'أإآٱىةـ', 'اااايه'), '[^[:alnum:]]+', '', 'g')
$function$;

create table if not exists public.answer_names (
  field   text not null check (field in ('profession', 'workplace')),
  akey    text not null check (akey <> ''),
  variant text not null check (char_length(variant) between 1 and 120),
  name    text not null check (char_length(name) between 2 and 120 and name !~ '[<>"`{}]'),
  by_name text,
  at      timestamptz not null default now(),
  primary key (field, akey)
);
comment on table public.answer_names is
  'Tidy answers (20261206200000): the name staff gave to answers that mean the same; akey = _answer_key(answer). New answers with a saved key are saved as the name.';
alter table public.answer_names enable row level security;
revoke all on public.answer_names from public, anon, authenticated;
grant select on public.answer_names to authenticated;
drop policy if exists answer_names_staff_read on public.answer_names;
create policy answer_names_staff_read on public.answer_names for select to authenticated
  using ((select _staff_mod('community', false)));

-- 3 ── the tidy of one answer ───────────────────────────────────────────────────────────────────────────
create or replace function public._answer_tidy(p_field text, p text)
 returns text
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare v text; k text; nm text;
begin
  if p is null then return null; end if;
  v := btrim(regexp_replace(p, '\s+', ' ', 'g'));
  if v = '' then return p; end if;
  k := _answer_key(v);
  if k <> '' then
    select a.name into nm from answer_names a where a.field = p_field and a.akey = k;
    if nm is not null then
      -- a learn-to-ride application's profession holds 80 characters at most
      if p_field = 'profession' and char_length(nm) > 80 then nm := null; end if;
    end if;
    if nm is not null then return nm; end if;
  end if;
  return _cap_words(v, false);
end $function$;

-- 4 ── the triggers ─────────────────────────────────────────────────────────────────────────────────────
create or replace function public._answers_tidy_row()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v text;
begin
  if new.name is not null then
    v := _cap_words(new.name, true);
    if char_length(v) >= 2 then new.name := v; end if;
  end if;
  new.profession := _answer_tidy('profession', new.profession);
  new.workplace := _answer_tidy('workplace', new.workplace);
  if tg_table_name = 'customers' then
    if new.emergency_name is not null then
      v := _cap_words(new.emergency_name, true);
      if char_length(v) >= 2 then new.emergency_name := v; end if;
    end if;
    if new.emergency2_name is not null then
      v := _cap_words(new.emergency2_name, true);
      if char_length(v) >= 2 then new.emergency2_name := v; end if;
    end if;
    if new.sport_other is not null then
      v := _cap_words(new.sport_other, false);
      if char_length(v) >= 2 then new.sport_other := v; end if;
    end if;
  end if;
  return new;
end $function$;

drop trigger if exists customers_tidy on public.customers;
create trigger customers_tidy before insert or update on public.customers
  for each row execute function public._answers_tidy_row();
drop trigger if exists community_applications_tidy on public.community_applications;
create trigger community_applications_tidy before insert or update on public.community_applications
  for each row execute function public._answers_tidy_row();
drop trigger if exists learn_applications_tidy on public.learn_applications;
create trigger learn_applications_tidy before insert or update on public.learn_applications
  for each row execute function public._answers_tidy_row();

-- 5 ── staff: name a set of answers, forget a saved name ────────────────────────────────────────────────
create or replace function public.staff_answer_name(p_field text, p_from text[], p_to text,
                                                    p_remember boolean default true, p_by text default null)
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare v_to text; v_from text[]; n integer := 0;
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  if p_field not in ('profession', 'workplace') then raise exception 'FIELD' using errcode = '22023'; end if;
  v_to := _cap_words(p_to, false);
  if v_to is null or char_length(v_to) < 2 or char_length(v_to) > (case when p_field = 'profession' then 80 else 120 end)
     or v_to ~ '[<>"`{}]' then
    raise exception 'NAME' using errcode = '22023';
  end if;
  v_from := array(select distinct btrim(regexp_replace(f, '\s+', ' ', 'g')) from unnest(coalesce(p_from, '{}'::text[])) f
                   where f is not null and btrim(f) <> '');
  if cardinality(v_from) = 0 then raise exception 'FROM' using errcode = '22023'; end if;
  if cardinality(v_from) > 500 then raise exception 'FROM' using errcode = '22023'; end if;

  if p_remember then
    update answer_names set name = v_to, by_name = left(p_by, 120), at = now()
     where field = p_field and name = any(v_from);
    insert into answer_names (field, akey, variant, name, by_name)
    select distinct on (_answer_key(f)) p_field, _answer_key(f), left(f, 120), v_to, left(p_by, 120)
      from unnest(v_from || v_to) f where _answer_key(f) <> '' order by _answer_key(f), f
    on conflict (field, akey) do update set name = excluded.name, by_name = excluded.by_name, at = now();
  end if;

  if p_field = 'profession' then
    update customers set profession = v_to
     where btrim(regexp_replace(profession, '\s+', ' ', 'g')) = any(v_from) and profession is distinct from v_to;
    get diagnostics n = row_count;
    update community_applications set profession = v_to
     where btrim(regexp_replace(profession, '\s+', ' ', 'g')) = any(v_from) and profession is distinct from v_to;
    update learn_applications set profession = v_to
     where btrim(regexp_replace(profession, '\s+', ' ', 'g')) = any(v_from) and profession is distinct from v_to
       and char_length(v_to) <= 80;
  else
    update customers set workplace = v_to
     where btrim(regexp_replace(workplace, '\s+', ' ', 'g')) = any(v_from) and workplace is distinct from v_to;
    get diagnostics n = row_count;
    update community_applications set workplace = v_to
     where btrim(regexp_replace(workplace, '\s+', ' ', 'g')) = any(v_from) and workplace is distinct from v_to;
    update learn_applications set workplace = v_to
     where btrim(regexp_replace(workplace, '\s+', ' ', 'g')) = any(v_from) and workplace is distinct from v_to;
  end if;
  return n;
end $function$;

create or replace function public.staff_answer_forget(p_field text, p_keys text[])
 returns integer
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare n integer := 0;
begin
  if not _staff_mod('community', true) then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  delete from answer_names where field = p_field and akey = any(coalesce(p_keys, '{}'::text[]));
  get diagnostics n = row_count;
  return n;
end $function$;

revoke all on function public._cap_words(text, boolean) from public, anon, authenticated;
revoke all on function public._answer_key(text) from public, anon, authenticated;
revoke all on function public._answer_tidy(text, text) from public, anon, authenticated;
revoke all on function public._answers_tidy_row() from public, anon, authenticated;
revoke all on function public.staff_answer_name(text, text[], text, boolean, text) from public, anon;
grant execute on function public.staff_answer_name(text, text[], text, boolean, text) to authenticated;
revoke all on function public.staff_answer_forget(text, text[]) from public, anon;
grant execute on function public.staff_answer_forget(text, text[]) to authenticated;

-- 6 ── tidy every row once (the triggers do the work; only rows that change are written) ───────────────
update public.customers c set name = c.name
 where c.name is distinct from (case when char_length(_cap_words(c.name, true)) >= 2 then _cap_words(c.name, true) else c.name end)
    or c.profession is distinct from _answer_tidy('profession', c.profession)
    or c.workplace is distinct from _answer_tidy('workplace', c.workplace)
    or c.emergency_name is distinct from (case when char_length(_cap_words(c.emergency_name, true)) >= 2 then _cap_words(c.emergency_name, true) else c.emergency_name end)
    or c.emergency2_name is distinct from (case when char_length(_cap_words(c.emergency2_name, true)) >= 2 then _cap_words(c.emergency2_name, true) else c.emergency2_name end)
    or c.sport_other is distinct from (case when char_length(_cap_words(c.sport_other, false)) >= 2 then _cap_words(c.sport_other, false) else c.sport_other end);
update public.community_applications a set name = a.name
 where a.name is distinct from (case when char_length(_cap_words(a.name, true)) >= 2 then _cap_words(a.name, true) else a.name end)
    or a.profession is distinct from _answer_tidy('profession', a.profession)
    or a.workplace is distinct from _answer_tidy('workplace', a.workplace);
update public.learn_applications a set name = a.name
 where a.name is distinct from (case when char_length(_cap_words(a.name, true)) >= 2 then _cap_words(a.name, true) else a.name end)
    or a.profession is distinct from _answer_tidy('profession', a.profession)
    or a.workplace is distinct from _answer_tidy('workplace', a.workplace);

insert into supabase_migrations.schema_migrations (version, name)
values ('20261206200000', 'answer_tidy') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   public._cap_words('  medical   student of kau ', false) = 'Medical Student of Kau' as caps,
--   public._cap_words('mohammed bin saleh', true) = 'Mohammed Bin Saleh' as names,
--   public._answer_key(' Student. ') = public._answer_key('student') as keys,
--   (select count(*) from customers where profession ~ '^[a-z]' or workplace ~ '^[a-z]' or emergency_name ~ '^[a-z]') = 0 as tidied,
--   (select count(*) from pg_trigger where tgname in ('customers_tidy', 'community_applications_tidy', 'learn_applications_tidy')) = 3 as triggers,
--   (select bool_and(prosecdef) from pg_proc where pronamespace = 'public'::regnamespace
--      and proname in ('_answer_tidy', '_answers_tidy_row', 'staff_answer_name', 'staff_answer_forget')) as definer,
--   not has_function_privilege('anon', 'public.staff_answer_name(text,text[],text,boolean,text)', 'execute') as anon_off,
--   exists (select 1 from supabase_migrations.schema_migrations
--            where version = '20261206200000' and name = 'answer_tidy') as ledger;

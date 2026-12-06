-- ============================================================================
-- Tidy answers, round two (the user, 2026-12-06: "mirror it to the website too, refresh and look for other
-- similarities and go beyond"). Builds on 20261206200000_answer_tidy.
--
--  1. answer_words (lw, word): every word with capitals after its first letter in a name staff gave (KAU, IMC,
--     SAUDIA, SportPlex, MicroMobility, MBBS ...), kept in step with answer_names by a statement trigger. Staff
--     were writing these by hand after the first round turned "imc" into "Imc".
--  2. _answer_tidy (replaced, same header): after the capitals, a word whose letters match one of answer_words
--     takes its casing, so "imc college" is saved as "IMC College" and "kau" as "KAU" from now on.
--  3. answer_suggestions(field) -> text[]: what the booking app and the website offer as a rider types a profession
--     or a company or school: the names staff gave that two or more live accounts hold, and any answer three or more
--     hold, most held first, no-answers ("None", "N/A", "لا يوجد" ...) left out, 400 at most. Public (anon): a list of
--     job titles and organisations, never who gave them.
--  4. Every account and application is tidied again once, so the casing reaches answers saved before it.
--
-- Rollback: drop answer_suggestions, the answer_names_words trigger, _answer_words_sync and answer_words, and
-- re-run section 3 of 20261206200000 (its _answer_tidy).
-- Idempotent: create or replace / if not exists; the tidy-again updates change nothing on a second run.
-- ============================================================================

begin;

-- 1 ── the casing staff gave ────────────────────────────────────────────────────────────────────────────
create table if not exists public.answer_words (
  lw   text primary key,
  word text not null
);
comment on table public.answer_words is
  'Tidy answers (20261207020000): words with capitals after their first letter in staff''s names (answer_names), lw = lower(word). _answer_tidy gives later answers this casing.';
alter table public.answer_words enable row level security;
revoke all on public.answer_words from public, anon, authenticated;

create or replace function public._answer_words_sync()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  delete from answer_words;
  insert into answer_words (lw, word)
  select distinct on (lower(w)) lower(w), w
    from (select regexp_replace(t, '^[^[:alnum:]]+|[^[:alnum:]]+$', '', 'g') w
            from answer_names, regexp_split_to_table(name, '\s+') t) x
   where char_length(w) >= 2 and substr(w, 2) <> lower(substr(w, 2))
   group by w
   order by lower(w), count(*) desc, w;
  return null;
end $function$;

drop trigger if exists answer_names_words on public.answer_names;
create trigger answer_names_words after insert or update or delete on public.answer_names
  for each statement execute function public._answer_words_sync();

-- fill it now
delete from public.answer_words;
insert into public.answer_words (lw, word)
select distinct on (lower(w)) lower(w), w
  from (select regexp_replace(t, '^[^[:alnum:]]+|[^[:alnum:]]+$', '', 'g') w
          from public.answer_names, regexp_split_to_table(name, '\s+') t) x
 where char_length(w) >= 2 and substr(w, 2) <> lower(substr(w, 2))
 group by w
 order by lower(w), count(*) desc, w;

-- 2 ── the tidy of one answer, with that casing ─────────────────────────────────────────────────────────
create or replace function public._answer_tidy(p_field text, p text)
 returns text
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare v text; k text; nm text; t text; core text; cw text; out text := ''; i int := 0;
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
  v := _cap_words(v, false);
  -- a word staff wrote with more capitals (KAU, IMC, SportPlex) keeps them (20261207020000)
  if exists (select 1 from answer_words) then
    foreach t in array string_to_array(v, ' ') loop
      i := i + 1;
      core := regexp_replace(t, '^[^[:alnum:]]+|[^[:alnum:]]+$', '', 'g');
      cw := null;
      if char_length(core) >= 2 then select w.word into cw from answer_words w where w.lw = lower(core); end if;
      if cw is not null then t := replace(t, core, cw); end if;
      out := out || case when i > 1 then ' ' else '' end || t;
    end loop;
    v := out;
  end if;
  return v;
end $function$;

-- 3 ── what riders are offered as they type ─────────────────────────────────────────────────────────────
create or replace function public.answer_suggestions(p_field text)
 returns text[]
 language sql
 stable
 security definer
 set search_path to 'public'
as $function$
  with held as (
    select case when p_field = 'profession' then c.profession else c.workplace end v, count(*) n
      from customers c
     where c.merged_into is null and p_field in ('profession', 'workplace')
     group by 1
  ), named as (select distinct name from answer_names where field = p_field)
  select coalesce(array_agg(v order by n desc, v), '{}'::text[])
    from (select h.v, h.n from held h
           where h.v is not null and btrim(h.v) <> ''
             and (h.n >= 3 or (h.n >= 2 and h.v in (select name from named)))
             and _answer_key(h.v) not in ('none', 'non', 'nn', 'na', 'nil', 'no', 'nothing', 'notapplicable', 'null',
                                          'idonthave', 'donthave', 'dont', 'confidential', 'private',
                                          'لايوجد', 'لاتوجد', 'لابوجد', 'لايجود', 'لا', 'ماعندي', 'خاص')
           order by h.n desc, h.v
           limit 400) s
$function$;

revoke all on function public._answer_words_sync() from public, anon, authenticated;
revoke all on function public._answer_tidy(text, text) from public, anon, authenticated;
revoke all on function public.answer_suggestions(text) from public;
grant execute on function public.answer_suggestions(text) to anon, authenticated;

-- 4 ── tidy every answer again, so the casing reaches the ones saved before it ──────────────────────────
update public.customers c set profession = c.profession
 where c.profession is distinct from _answer_tidy('profession', c.profession)
    or c.workplace is distinct from _answer_tidy('workplace', c.workplace);
update public.community_applications a set profession = a.profession
 where a.profession is distinct from _answer_tidy('profession', a.profession)
    or a.workplace is distinct from _answer_tidy('workplace', a.workplace);
update public.learn_applications a set profession = a.profession
 where a.profession is distinct from _answer_tidy('profession', a.profession)
    or a.workplace is distinct from _answer_tidy('workplace', a.workplace);

insert into supabase_migrations.schema_migrations (version, name)
values ('20261207020000', 'answer_tidy_2') on conflict (version) do nothing;

commit;

-- Check (one row, every value true):
-- select
--   (select count(*) from answer_words) > 0 as words,
--   public._answer_tidy('workplace', 'imc college') = 'IMC College' as casing,
--   public._answer_tidy('workplace', 'king abdulaziz university') = 'King Abdulaziz University' as plain,
--   cardinality(public.answer_suggestions('profession')) > 0 as suggestions,
--   not ('None' = any(public.answer_suggestions('workplace'))) as no_none,
--   has_function_privilege('anon', 'public.answer_suggestions(text)', 'execute') as anon_on,
--   not has_function_privilege('anon', 'public._answer_tidy(text,text)', 'execute') as tidy_off,
--   (select count(*) from customers where workplace = 'Imc College') = 0 as retidied,
--   exists (select 1 from supabase_migrations.schema_migrations
--            where version = '20261207020000' and name = 'answer_tidy_2') as ledger;

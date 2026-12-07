-- ============================================================================
-- 20261207170000 answer_words_where
-- Saving a name in People > Tidy answers failed with "DELETE requires a WHERE clause": the answer_names
-- trigger _answer_words_sync (20261207020000) emptied answer_words with a bare DELETE, which Supabase's
-- safeupdate refuses on every API request. The same delete now says "where true". Nothing else changes.
-- Rollback: re-run section 1 of 20261207020000.
-- Idempotent: create or replace.
-- ============================================================================

begin;

create or replace function public._answer_words_sync()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  delete from answer_words where true;
  insert into answer_words (lw, word)
  select distinct on (lower(w)) lower(w), w
    from (select regexp_replace(t, '^[^[:alnum:]]+|[^[:alnum:]]+$', '', 'g') w
            from answer_names, regexp_split_to_table(name, '\s+') t) x
   where char_length(w) >= 2 and substr(w, 2) <> lower(substr(w, 2))
   group by w
   order by lower(w), count(*) desc, w;
  return null;
end $function$;

commit;

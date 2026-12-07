-- ============================================================================
-- The Saturday ride page no longer asks for an Instagram (the user, 2026-12-07: "in the saturday ride page don't ask
-- them for their insta account").
--
-- saturday_book refused an account without an Instagram (FIX_FIRST, detail 'birth_date,nationality,instagram',
-- 20261108120000, kept by 20261119000600). It now asks only for a date of birth and a nationality. Patched IN PLACE
-- from the live definition (pg_get_functiondef keeps security definer, search_path and grants); nothing else changes.
-- A Community member's own Instagram rule (_customer_asks, 20261009235000) is untouched: customer_create_booking
-- still asks a member who has none.
--
-- Rollback: put the line `and nullif(btrim(coalesce(x.socials->>'instagram', '')), '') is not null` back after the
-- nationality line of saturday_book's check and the detail back to 'birth_date,nationality,instagram'.
-- Idempotent.
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $patch$
declare d text; n text;
begin
  d := pg_get_functiondef('public.saturday_book(text,text,text,text,jsonb)'::regprocedure);
  if position('socials->>''instagram''' in d) = 0 then
    return;  -- already patched
  end if;
  n := replace(d, E'\n                    and nullif(btrim(coalesce(x.socials->>''instagram'', '''')), '''') is not null) then',
                  ') then');
  n := replace(n, 'detail = ''birth_date,nationality,instagram''', 'detail = ''birth_date,nationality''');
  n := replace(n, '-- The details staff choose riders by: a date of birth, a nationality and an Instagram, as on the Defe',
                  '-- The details staff choose riders by: a date of birth and a nationality (no Instagram since 20261207180000), as on the Defe');
  if position('socials->>''instagram''' in n) > 0 or position('nationality, '''')), '''') is not null) then' in n) = 0 then
    raise exception 'saturday_book changed since 20261119000600: rebuild this file from the live definition';
  end if;
  execute n;
end $patch$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261207180000', 'saturday_book_no_instagram') on conflict (version) do nothing;

commit;

-- Check (read only):
-- select position('instagram' in pg_get_functiondef('public.saturday_book(text,text,text,text,jsonb)'::regprocedure)) = 0 as no_ig,
--        (select prosecdef from pg_proc where oid = 'public.saturday_book(text,text,text,text,jsonb)'::regprocedure) as definer,
--        exists (select 1 from supabase_migrations.schema_migrations
--                 where version = '20261207180000' and name = 'saturday_book_no_instagram') as ledger;

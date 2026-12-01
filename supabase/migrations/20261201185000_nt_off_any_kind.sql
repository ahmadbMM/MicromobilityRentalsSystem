-- The bell's switches in Settings save every kind the bell has (staff UI round ui30, 2026-12-01).
-- staff_my_settings kept only the 22 kinds listed in 20261110235300, so every kind added since (the s10 office
-- kinds, badge requests, mentions, chat reports, marketplace, testimonials, distance claims, store, owed, no waiver)
-- could be switched off on the page but came back on at the next sync. The list is replaced by a shape check:
-- a kind is a short lower-case word, at most 80 of them. The rest of the function is the live text unchanged
-- (read from production 2026-12-01).
begin;

create or replace function public.staff_my_settings(p_name text default null::text, p_photo text default null::text, p_set_photo boolean default false, p_nt_off text[] default null::text[])
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  _uid uuid := auth.uid(); _old text; _new text; _off text[];
begin
  -- a disabled staffer's still-valid sign-in changes nothing (bug hunt 2026-10-28)
  if _uid is null or not exists (select 1 from staff where user_id = _uid and disabled_at is null) then
    raise exception 'NOT_STAFF' using errcode = '42501';
  end if;
  if p_name is not null then
    _new := left(btrim(regexp_replace(p_name, '\s+', ' ', 'g')), 40);
    if length(_new) < 2 then raise exception 'BAD_NAME' using errcode = '22023'; end if;
    -- The account's own name only: op_name in the auth metadata is the user's to write, so it
    -- must not say which team-list entry (and PIN) moves (20261004100000).
    select nullif(btrim(s.display_name), '') into _old from staff s where s.user_id = _uid;
    /* Another team-list entry has the name (and its PIN): refused, the account keeps its own. A change of
       capitals only is the account's own entry (bug hunt 2026-11-10, 20261110235300). */
    if exists (select 1 from team_members t
                where lower(t.name) = lower(_new) and lower(t.name) <> lower(coalesce(_old, ''))) then
      raise exception 'NAME_TAKEN' using errcode = '23505';
    end if;
    update staff set display_name = _new where user_id = _uid;
    update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('op_name', _new)
     where id = _uid;
    /* the account's own entry moves, PIN and all: the one of its old name, else the one that differs from it
       only in capitals (20261110235300) */
    if _old is not null and _old <> _new and not exists (select 1 from team_members where name = _new) then
      update team_members set name = _new
       where name = coalesce((select t.name from team_members t where t.name = _old),
                             (select t.name from team_members t where lower(t.name) = lower(_old) order by t.name limit 1));
    end if;
  end if;
  if p_set_photo then
    if p_photo is not null
       and p_photo !~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/photos/p/[A-Za-z0-9_-]{1,64}\.jpg$'
       and (p_photo !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' or length(p_photo) > 200000) then
      raise exception 'BAD_PHOTO' using errcode = '22023';
    end if;
    update staff set photo = p_photo where user_id = _uid;
  end if;
  if p_nt_off is not null then
    /* any kind the bell has, by shape: a short lower-case word (20261201185000; was a fixed list of 22) */
    select coalesce(array_agg(distinct k), '{}') into _off
      from (select k from unnest(p_nt_off) k where k ~ '^[a-z][a-z0-9_]{1,23}$' limit 80) x;
    update staff set nt_off = _off where user_id = _uid;
  end if;
  return (select jsonb_build_object('display_name', display_name, 'photo', photo, 'nt_off', nt_off)
            from staff where user_id = _uid);
end $function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261201185000', 'nt_off_any_kind')
on conflict (version) do nothing;

commit;

-- read-only check:
-- select (select prosecdef from pg_proc where oid = 'public.staff_my_settings(text,text,boolean,text[])'::regprocedure) as definer,
--        (select pg_get_functiondef('public.staff_my_settings(text,text,boolean,text[])'::regprocedure) like '%20261201185000%') as patched,
--        (select version from supabase_migrations.schema_migrations where version = '20261201185000') as ledger;

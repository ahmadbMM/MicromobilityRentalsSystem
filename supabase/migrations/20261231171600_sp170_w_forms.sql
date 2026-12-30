-- Learn to ride, for a parent (round sp170, options 93, 94 and 95).
--
-- What: 1. customer_learn_apply takes a sign-up for children alone from an account that never said its gender (the form
--          does not ask a parent it any more): the empty answer is kept as "not said", not written on the account.
--       2. learn_track says whether the caller is the sign-up's own account ("own") and, to that account alone, who is on
--          it ("kids": each learner's name, age, height, level and how many lessons they have finished). Nothing of it to
--          anybody else who holds the address. A sign-up staff merged another one into says no names at all: the kept row
--          may hold learners another account sent.
--       3. customer_learn_child: the sign-up's own account corrects a learner, or adds a child, until the lesson is booked.
--       4. learn_ladder says the place of each learner's latest lesson ("lesson_place"), for the way there on Bookings.
-- Why:  parents could not see or correct whom they had signed up, and a mother had to answer nine questions about herself.
-- Back: every change adds a key or an answer; the live pages read the same functions as before. To roll back, drop
--       customer_learn_child and run the earlier text of the other three. Runs twice without harm; no row is changed.
-- number below main: applied on staging on 2026-12-31 before 20261231180000 (friend_links) reached main
begin;
set local lock_timeout = '5s';

-- In-place changes to the live text: each old text must stand there exactly once, or the file stops and changes nothing.
create or replace function pg_temp.sp170_swap(p_fn regprocedure, p_mark text, p_old text, p_new text) returns void
language plpgsql as $f$
declare d text := pg_get_functiondef(p_fn); n int;
begin
  if position(p_mark in d) > 0 then raise notice '% already has %', p_fn, p_mark; return; end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then raise exception 'sp170 w_forms: % holds the text to change % times, not once: %', p_fn, n, left(p_old, 80); end if;
  execute replace(d, p_old, p_new);
end $f$;

-- 1. a parent whose account holds no gender
select pg_temp.sp170_swap('public.customer_learn_apply(text,text,jsonb)'::regprocedure,
  $a$coalesce(gender, nullif(v_gender, ''))$a$,
  $a$update customers set gender = coalesce(gender, v_gender), height$a$,
  $a$update customers set gender = coalesce(gender, nullif(v_gender, '')), height$a$);

-- 2. who is on the sign-up, to its own account alone
select pg_temp.sp170_swap('public.learn_track(text,text,text)'::regprocedure,
  $a$'own', v_own$a$,
  $a$'fix_done_at', a.fix_done_at);$a$,
  $a$'fix_done_at', a.fix_done_at, 'own', v_own,
    'kids', case when v_own and not exists (select 1 from learn_applications m where m.merged_into = a.id) then (
      select coalesce(jsonb_agg(jsonb_build_object('i', l.ord - 1, 'who', l.item->>'who', 'name', l.item->>'name',
               'age', l.item->'age', 'height', l.item->'height', 'level', l.item->>'level',
               'lessons', (select count(*) from learn_applications d
                            where d.customer_id = a.customer_id and d.status = 'done'
                              and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(d.learners) = 'array' then d.learners else '[]'::jsonb end) x
                                           where x.value->>'who' = l.item->>'who'
                                             and lower(coalesce(x.value->>'name', '')) = lower(coalesce(l.item->>'name', '')))))
               order by l.ord), '[]'::jsonb)
        from jsonb_array_elements(case when jsonb_typeof(a.learners) = 'array' then a.learners else '[]'::jsonb end) with ordinality as l(item, ord)) end);$a$);

-- 4. where each learner's latest lesson is
select pg_temp.sp170_swap('public.learn_ladder(text,text)'::regprocedure,
  $a$select a.id, a.lesson_at, a.lesson_place,$a$,
  $a$select a.id, a.lesson_at, a.created_at, l.ord,$a$,
  $a$select a.id, a.lesson_at, a.lesson_place, a.created_at, l.ord,$a$);
select pg_temp.sp170_swap('public.learn_ladder(text,text)'::regprocedure,
  $a$n.lesson_at, n.lesson_place,$a$,
  $a$n.lesson_at, n.created_at, n.ord, p.skills$a$,
  $a$n.lesson_at, n.lesson_place, n.created_at, n.ord, p.skills$a$);
select pg_temp.sp170_swap('public.learn_ladder(text,text)'::regprocedure,
  $a$array_agg(m.lesson_place$a$,
  $a$max(m.lesson_at) as lesson_at, min(m.created_at)$a$,
  $a$max(m.lesson_at) as lesson_at, (array_agg(m.lesson_place order by m.lesson_at desc nulls last))[1] as lesson_place, min(m.created_at)$a$);
select pg_temp.sp170_swap('public.learn_ladder(text,text)'::regprocedure,
  $a$'lesson_place', w.lesson_place$a$,
  $a$'lesson_at', w.lesson_at,$a$,
  $a$'lesson_at', w.lesson_at, 'lesson_place', w.lesson_place,$a$);

-- 3. a learner corrected, or a child added, by the sign-up's own account while it waits.
--    p: {op: 'set', i, was, name, age, height, level} or {op: 'add', name, age, gender, height, level}
--    `i` the learner's place (from 0) and `was` the name shown there, so a list that changed meanwhile is never written over.
create or replace function public.customer_learn_child(p_id text, p_token text, p_track text, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  a        learn_applications%rowtype;
  v_op     text := coalesce(p->>'op', '');
  v_i      int;
  v_old    jsonb;
  v_who    text;
  v_name   text := nullif(regexp_replace(btrim(coalesce(p->>'name', '')), '\s+', ' ', 'g'), '');
  v_age    int;
  v_height int;
  v_level  text := coalesce(p->>'level', '');
  v_gender text := coalesce(p->>'gender', '');
  v_new    jsonb;
  v_list   jsonb;
  v_one    jsonb;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'signed_out');
  end if;
  if not _ip_gate('learnchild', 40, interval '10 minutes') then
    return jsonb_build_object('ok', false, 'error', 'throttled');
  end if;
  if p is null or jsonb_typeof(p) <> 'object' or v_op not in ('set', 'add') then return jsonb_build_object('ok', false, 'error', 'input'); end if;
  if p_track is null or p_track !~ '^[0-9a-f]{48}$' then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  select * into a from learn_applications where track_token = p_track for update;
  -- its own account's alone, and never one that was merged either way (it may hold another account's learners)
  if a.id is null or a.customer_id is distinct from p_id or a.merged_into is not null
     or exists (select 1 from learn_applications m where m.merged_into = a.id) then
    return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if a.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'booked'); end if;
  v_list := case when jsonb_typeof(a.learners) = 'array' then a.learners else '[]'::jsonb end;

  if v_op = 'set' then
    if coalesce(p->>'i', '') !~ '^[0-9]$' then return jsonb_build_object('ok', false, 'error', 'changed'); end if;
    v_i := (p->>'i')::int;
    v_old := v_list->v_i;
    if v_old is null or lower(coalesce(v_old->>'name', '')) <> lower(btrim(coalesce(p->>'was', ''))) then
      return jsonb_build_object('ok', false, 'error', 'changed'); end if;
    v_who := v_old->>'who';
    -- "Me" is the account's own person: their age and height are the account's
    if v_who is distinct from 'child' and v_who is distinct from 'other' then return jsonb_build_object('ok', false, 'error', 'input'); end if;
  else
    if exists (select 1 from site_content where key in ('experiences.learn.taking', 'experiences.learn.on') and value = 'false'::jsonb) then
      return jsonb_build_object('ok', false, 'error', 'closed'); end if;
    if jsonb_array_length(v_list) >= 5 then return jsonb_build_object('ok', false, 'error', 'learners_total'); end if;
    v_i := jsonb_array_length(v_list); v_old := '{}'::jsonb; v_who := 'child';
    if v_gender not in ('male', 'female') then return jsonb_build_object('ok', false, 'error', 'learner_gender'); end if;
  end if;

  -- the same rules, and the same words for a refusal, as learn_apply
  if v_name is null or length(v_name) > 60 or not _name_chars_ok(v_name) or not _name_parts_ok(v_name) then
    return jsonb_build_object('ok', false, 'error', 'learner_name'); end if;
  if coalesce(p->>'age', '') ~ '^[0-9]{1,3}$' then v_age := (p->>'age')::int; end if;
  if v_age is null or v_age < 1 or v_age > 99 then return jsonb_build_object('ok', false, 'error', 'learner_age'); end if;
  if coalesce(p->>'height', '') ~ '^[0-9]{1,3}$' then v_height := (p->>'height')::int; end if;
  if v_height is null or v_height < 80 or v_height > 250 then return jsonb_build_object('ok', false, 'error', 'learner_height'); end if;
  if v_level not in ('never', 'tried', 'refresh') then return jsonb_build_object('ok', false, 'error', 'level'); end if;
  if exists (select 1 from jsonb_array_elements(v_list) with ordinality as x(value, pos)
              where x.pos - 1 <> v_i and x.value->>'who' = v_who and lower(coalesce(x.value->>'name', '')) = lower(v_name)) then
    return jsonb_build_object('ok', false, 'error', 'learners'); end if;

  v_new := v_old || jsonb_build_object('who', v_who, 'name', v_name, 'age', v_age, 'height', v_height, 'level', v_level)
           || case when v_op = 'add' then jsonb_build_object('gender', v_gender) else '{}'::jsonb end;
  v_list := case when v_op = 'add' then v_list || jsonb_build_array(v_new) else jsonb_set(v_list, array[v_i::text], v_new) end;
  v_one := v_list->0;
  update learn_applications set learners = v_list,
    for_whom = v_one->>'who', learner_name = v_one->>'name', learner_age = (v_one->>'age')::int,
    learner_gender = v_one->>'gender', learner_height = (v_one->>'height')::int, level = v_one->>'level',
    updated_at = now()
   where id = a.id;
  return jsonb_build_object('ok', true);
end $function$;
revoke all on function public.customer_learn_child(text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.customer_learn_child(text, text, text, jsonb) to anon, authenticated, service_role;

insert into supabase_migrations.schema_migrations(version, name) values ('20261231171600', 'sp170_w_forms') on conflict do nothing;
commit;
notify pgrst, 'reload schema';

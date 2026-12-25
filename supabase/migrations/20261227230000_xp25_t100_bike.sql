-- ============================================================================
-- T100: the bike type is answered later, on the ticket (the owner's pick of 2026-12-25, card 61). For PROD and STAGING.
-- Comes after 20261225200100 (the bike follows the race) and the other 20261227 files; none of them has to be there but the
-- first one.
--
-- What it adds
--  1. A T100 registration may say "I need a bike" with no type: type_preference 'Any', on a t100r date alone. Staff read it as
--     "Bike from MicroMobility, type to be chosen" and count it among the bikes needed. A registration that has its type, its
--     own bike or no bike keeps it: no row is changed here.
--  2. site_content 't100.bikes' (false): the bike prices are out. An admin turns it on in Sessions > T100 race. While the row is
--     missing the app asks the type while registering, as before. 't100.train': the kinds of session the T100 card on Home may name
--     as the next one to train at.
--  3. customer_t100_bike(p_id, p_token, p_entry_id, p_type, p_height) -> {ok, type_preference, size, height}: the bike type and
--     the height of the rider's own T100 registration, only while the prices are out, only for a race the rider cycles in, only
--     until a bike is handed over or the race is past. 'Own' is their own bike. The frame size on the row is emptied when the
--     type or the height changes and written by the same rule as the app's size chart (p_size, checked against the known sizes).
--  4. The first time the prices are out, every rider who said they need a bike gets one line in Updates (tag 't100-bike', one per
--     account for ever). It is written by a trigger that never stops the save of the switch.
--  5. A T100 rider who had no bike on their row and moves to a race or a leg with a bike becomes "needs a bike, type to be
--     chosen" (it became "own bike", which nobody had said). The KAUST Triathlon keeps its rule.
--  6. staff_tri_save takes 'Any' on a T100 registration, with no height.
--
-- Changed in place, each piece found exactly once. md5 of prosrc in the live text it starts from, read 2026-12-25 after
-- 20261225200000-200500 went live, both databases the same:
--   customer_create_booking 8fd439d40d63d7cd527c8167a589dae5 (another text gives a notice: other files may patch it too)
--   _tri_bike_follow        0ea673e4df2d65524273fe37d64f823d (another text stops the file)
--   staff_tri_save          2afcce787cbbf9a6eafde893638a03d2 (another text stops the file)
--   _updates_sweep          809311f1cedd2ba1959451ea90221c69 (another text stops the file): it clears Updates after 90 days, and the
--                           line of point 4 stays 400, so a switch turned off and on again in spring tells nobody twice
-- customer_set_tri_race and customer_tri_team are not touched: they call _tri_bike_follow, as they do now.
--
-- Rollback: drop trigger site_content_t100_bikes on site_content; drop function _t100_bikes_out(), customer_t100_bike(text,
--   text, text, text, integer, text); delete the two site_content rows; put the four old pieces back (the reverse of the table
--   in section 4). A registration left on 'Any' then reads as "Any" and staff give it a type in Race and team.
-- ============================================================================
begin;
set local lock_timeout = '5s';

do $pre$
declare f text;
begin
  foreach f in array array['public.customer_create_booking(text,text,jsonb)', 'public._tri_bike_follow(text)', 'public._cust_token_ok(text,text)',
                           'public.staff_tri_save(text,text,text,text,text,text,integer)', 'public._push_text(text,text,text[])', 'public._ksa_today()', 'public._updates_sweep()'] loop
    if to_regprocedure(f) is null then raise exception '% is not in this database: apply 20261225200100 first', f; end if;
  end loop;
end $pre$;

create temp table _xpt_before on commit drop as
  select p.proname::text as fn, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg, p.proacl::text as acl
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname in ('customer_create_booking', '_tri_bike_follow', 'staff_tri_save', '_updates_sweep');

-- ── 1. The two settings ─────────────────────────────────────────────────────────────────────────────────────────────
insert into public.site_content (key, value, updated_by) values
  ('t100.bikes', 'false'::jsonb, 'migration'),
  ('t100.train', '["swim", "jcc", "saturday"]'::jsonb, 'migration')
on conflict (key) do nothing;

-- ── 2. The words of the Updates line ────────────────────────────────────────────────────────────────────────────────
insert into public.push_words (key, lang, title, body) values
  ('t100bike', 'en', 'T100 bike prices are out', 'The bike type and height are chosen on your T100 ticket, with the price of each type.'),
  ('t100bike', 'ar', 'أسعار دراجات T100 متوفرة الآن', 'يتم اختيار نوع الدراجة وكتابة الطول في تذكرة T100، مع سعر كل نوع.'),
  ('t100bike', 'fr', 'Les prix des vélos du T100 sont là', 'Le type de vélo et la taille se choisissent sur votre billet T100, avec le prix de chaque type.'),
  ('t100bike', 'es', 'Ya están los precios de las bicis del T100', 'El tipo de bici y la altura se eligen en tu ticket del T100, con el precio de cada tipo.'),
  ('t100bike', 'pt', 'Os preços das bicicletas do T100 já saíram', 'O tipo de bicicleta e a altura são escolhidos no seu bilhete do T100, com o preço de cada tipo.'),
  ('t100bike', 'ur', 'T100 کی سائیکلوں کی قیمتیں آ گئی ہیں', 'سائیکل کی قسم اور قد T100 ٹکٹ پر چنے جاتے ہیں، ہر قسم کی قیمت کے ساتھ۔'),
  ('t100bike', 'hi', 'T100 की साइकिलों की कीमतें आ गई हैं', 'साइकिल का प्रकार और लंबाई आपके T100 टिकट पर चुनी जाती है, हर प्रकार की कीमत के साथ।'),
  ('t100bike', 'tl', 'Lumabas na ang presyo ng mga bike sa T100', 'Pinipili ang uri ng bike at taas mo sa iyong T100 ticket, kasama ang presyo ng bawat uri.'),
  ('t100bike', 'ne', 'T100 का साइकलको मूल्य आयो', 'साइकलको प्रकार र उचाइ तपाईंको T100 टिकटमा छानिन्छ, हरेक प्रकारको मूल्यसहित।'),
  ('t100bike', 'bn', 'T100-এর সাইকেলের দাম জানানো হয়েছে', 'সাইকেলের ধরন ও উচ্চতা আপনার T100 টিকিটে বেছে নেওয়া যায়, প্রতিটি ধরনের দামসহ।'),
  ('t100bike', 'ms', 'Harga basikal T100 sudah ada', 'Jenis basikal dan ketinggian dipilih pada tiket T100 anda, dengan harga setiap jenis.')
on conflict (key, lang) do update set title = excluded.title, body = excluded.body
  where push_words.title is distinct from excluded.title or push_words.body is distinct from excluded.body;

-- ── 3. New functions ────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.customer_t100_bike(p_id text, p_token text, p_entry_id text, p_type text, p_height integer default null,
                                                     p_size text default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare q record; v_h int; v_size text; v_on boolean;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_type is null or p_type not in ('Road', 'Hybrid', 'Mountain', 'Road Carbon', 'Gravel', 'Kids', 'Own') then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  v_h := case when p_type <> 'Own' then p_height end;
  if p_type <> 'Own' and (v_h is null or v_h not between 100 and 250) then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  v_size := case when p_type <> 'Own' and p_size in ('XS', 'S', 'M', 'L', 'XL') then p_size else '' end;
  select x.id, x.status, x.assigned_bike_id, x.tri_race, x.tri_legs, coalesce(s.session_date, x.session_date) as day into q
    from queue_entries x join sessions s on s.id = x.session_id
   where x.id = p_entry_id and x.customer_id = p_id and coalesce(s.ride_kind, '') = 't100r' and coalesce(s.status, '') <> 'deleted'
     for update of x;
  if not found or coalesce(q.status, '') in ('cancelled', 'removed', 'noshow') then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if coalesce(q.status, '') not in ('waiting', 'waitlist') or coalesce(q.assigned_bike_id, '') not in ('', '[]')
     or left(coalesce(q.day, ''), 10) < to_char(_ksa_today(), 'YYYY-MM-DD') then
    return jsonb_build_object('ok', false, 'error', 'late');
  end if;
  if not coalesce((select c.value = 'true'::jsonb from site_content c where c.key = 't100.bikes'), false) then
    return jsonb_build_object('ok', false, 'error', 'early');
  end if;
  -- a race they cycle in: a relay racer on the bike leg, or with no legs picked yet
  v_on := case when q.tri_race in ('t100', 'sprint') then true
               when q.tri_race in ('t100_relay', 'sprint_relay')
                 then coalesce(q.tri_legs, '') = '' or 'bike' = any(string_to_array(q.tri_legs, ','))
               else false end;
  if not v_on then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  begin
    update queue_entries set type_preference = p_type, height = v_h, size = v_size where id = q.id
      returning type_preference, size, height into p_type, v_size, v_h;   -- a trigger may give another type
  exception when raise_exception then
    if sqlerrm like '%TYPE_FULL%' or sqlerrm like '%TYPE_CLOSED%' then return jsonb_build_object('ok', false, 'error', 'full'); end if;
    raise;
  end;
  return jsonb_build_object('ok', true, 'type_preference', p_type, 'size', v_size, 'height', v_h);
end $function$;

-- The prices are out: one line in Updates for each account whose T100 registration needs a bike from us, once for ever.
create or replace function public._t100_bikes_out()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  begin
    if new.value is distinct from 'true'::jsonb or (tg_op = 'UPDATE' and old.value is not distinct from new.value) then return null; end if;
    insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
    select m.customer_id, 't100-bike', left(t.title, 120), left(t.body, 300), '/my-bookings', 'rides', 't100bike', '{}'::text[]
      from (select distinct q.customer_id
              from queue_entries q join sessions s on s.id = q.session_id
             where s.ride_kind = 't100r' and coalesce(s.status, '') <> 'deleted' and s.cancelled_at is null
               and left(coalesce(s.session_date, s.id), 10) >= to_char(_ksa_today(), 'YYYY-MM-DD')
               and q.customer_id is not null and q.status in ('waiting', 'waitlist')
               and coalesce(q.type_preference, '') not in ('', 'None', 'Own')
               and coalesce(q.assigned_bike_id, '') in ('', '[]')) m
      cross join lateral _push_text(m.customer_id, 't100bike', '{}'::text[]) t
    on conflict (customer_id, tag) do nothing;
  exception when others then
    raise warning 't100 bikes: no Updates lines written: %', sqlerrm; -- the switch is never refused for a message
  end;
  return null;
end $function$;

drop trigger if exists site_content_t100_bikes on public.site_content;
create trigger site_content_t100_bikes after insert or update of value on public.site_content
  for each row when (new.key = 't100.bikes') execute function public._t100_bikes_out();

-- ── 4. The functions that knew no "type to be chosen" ─────────────────────────────────────────────────────────
do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public.customer_create_booking(text,text,jsonb)', '8fd439d40d63d7cd527c8167a589dae5', false, $m$not in ('saturday', 't100r') then$m$,
     $a$    if _type = 'Any' and coalesce(s.ride_kind, '') <> 'saturday' then$a$,
     $b$    if _type = 'Any' and coalesce(s.ride_kind, '') not in ('saturday', 't100r') then$b$),
    ('public._tri_bike_follow(text)', '0ea673e4df2d65524273fe37d64f823d', true, 't100r',
     $a$      update queue_entries set type_preference = 'Own', size = '', height = null where id = p_entry;$a$,
     $b$      update queue_entries e set size = '', height = null,
             type_preference = case when (select s.ride_kind from sessions s where s.id = e.session_id) = 't100r' then 'Any' else 'Own' end   -- the T100: to be chosen (20261227230000)
       where e.id = p_entry;$b$),
    ('public.staff_tri_save(text,text,text,text,text,text,integer)', '2afcce787cbbf9a6eafde893638a03d2', true, $m$'Own', 'None', 'Any'$m$,
     $a$  if p_type is not null and p_type not in ('Own', 'None') and not coalesce(p_height between 80 and 230, false) then$a$,
     $b$  if p_type = 'Any' and coalesce(v_kind, '') <> 't100r' then   -- "type to be chosen" is the T100's alone (20261227230000)
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'type_preference';
  end if;
  if p_type is not null and p_type not in ('Own', 'None', 'Any') and not coalesce(p_height between 80 and 230, false) then$b$),
    ('public._updates_sweep()', '809311f1cedd2ba1959451ea90221c69', true, 't100-bike',
     $a$  delete from push_outbox where created_at < now() - interval '90 days';$a$,
     $b$  delete from push_outbox where created_at < now() - interval '90 days'
    and (tag <> 't100-bike' or created_at < now() - interval '400 days');   -- said once for ever: its row is what remembers it (20261227230000)$b$)
  ) v(fn, md5, must_match, mark, a, b) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.mark in d) > 0 then raise notice '% has its change already', p.fn; continue; end if;
    if (select md5(x.prosrc) from pg_proc x where x.oid = p.fn::regprocedure) <> p.md5 then
      if p.must_match then raise exception '% is not the text this file was written for: read it again', p.fn; end if;
      raise notice '% has changed since this file was written: only the piece below is looked for', p.fn;
    end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception '%: the text to change was found % times, not once: %', p.fn, n, left(btrim(p.a), 80); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

revoke all on function public.customer_t100_bike(text, text, text, text, integer, text) from public, anon, authenticated;
revoke all on function public._t100_bikes_out() from public, anon, authenticated;
grant execute on function public.customer_t100_bike(text, text, text, text, integer, text) to anon, authenticated;

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare b record; f text;
begin
  if (select count(*) from _xpt_before) <> 4 then raise exception 'the four functions were not each found once before the change'; end if;
  for b in select * from _xpt_before loop
    if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = b.fn) <> 1
       or not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = b.fn and p.proowner = b.proowner
                        and p.prosecdef = b.prosecdef and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg
                        and p.proacl::text is not distinct from b.acl) then
      raise exception '% changed its owner, its rights or its attributes', b.fn;
    end if;
  end loop;
  foreach f in array array['public.customer_t100_bike(text,text,text,text,integer,text)', 'public._t100_bikes_out()'] loop
    if not exists (select 1 from pg_proc p where p.oid = f::regprocedure and p.prosecdef and 'search_path=public' = any(coalesce(p.proconfig, '{}'))) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') is distinct from (f like '%customer%')
       or has_function_privilege('authenticated', f, 'execute') is distinct from (f like '%customer%') then
      raise exception '%: its rights are not as written here', f;
    end if;
  end loop;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'customer_t100_bike') <> 1 then raise exception 'customer_t100_bike has two signatures'; end if;
  if not exists (select 1 from pg_trigger where tgname = 'site_content_t100_bikes' and tgenabled <> 'D') then raise exception 'the trigger is missing or off'; end if;
  if (select count(*) from push_words where key = 't100bike') <> 11 then raise exception 'the line is missing in a language'; end if;
  if (select count(*) from site_content where key in ('t100.bikes', 't100.train')) <> 2 then raise exception 'a setting is missing'; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227230000', 'xp25_t100_bike')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

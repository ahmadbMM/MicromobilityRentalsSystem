-- ============================================================================
-- 20261226180000_owner_answers.sql   (both databases: staging, then production; BEFORE the app that goes with it)
-- The owner's answers of 2026-12-25 to the questions left by the full review.
--
--  1. A rider of 80 to 99 cm keeps their height on the account and on the booking (100 cm was the least): customer_signup,
--     customer_oauth_signup, customer_update_profile, customer_set_height, customer_fix_save, customer_rider_save (and the
--     customer_riders check), customer_create_booking, customer_booking_update, _learn_app_to_account. The Community form
--     and the partner nights keep their own 100.
--  2. Report a bike problem stays open 6 hours after a Saturday Social Ride's last time (its _time ends as the ride
--     leaves), 3 hours on every other: bike_report.
--  3. The longest ride medals count measured rides only; the two messages about them now say so (push_words, 11 languages).
--
-- No stored rider, booking or session is changed; 22 rows of push_words are reworded.
-- Roll back: the replacements the other way round, the old check, the old words (20261127180000).
-- Idempotent. Run supabase/checks/security-attributes.sql after.
-- ============================================================================
begin;
set local lock_timeout = '5s';

drop function if exists pg_temp._oa_sub(regprocedure, text, text);
create function pg_temp._oa_sub(p_fn regprocedure, p_old text, p_new text)
returns void language plpgsql as $h$
declare d text := pg_get_functiondef(p_fn); n int;
begin
  if position(p_new in d) > 0 then raise notice 'owner_answers: % already has it', p_fn; return; end if;
  n := (length(d) - length(replace(d, p_old, ''))) / length(p_old);
  if n <> 1 then raise exception 'owner_answers: % holds the old text % times, expected 1: %', p_fn, n, left(btrim(p_old), 90); end if;
  execute replace(d, p_old, p_new);
end $h$;

-- 1. heights from 80 cm
select pg_temp._oa_sub('public.customer_signup(text,text,text,text,text,integer,text,text,text)',
  $o$(p_height < 100 or p_height > 250)$o$, $n$(p_height < 80 or p_height > 250)$n$);
select pg_temp._oa_sub('public.customer_oauth_signup(text,text,text,text,integer,text,text,text)',
  $o$(p_height < 100 or p_height > 250)$o$, $n$(p_height < 80 or p_height > 250)$n$);
select pg_temp._oa_sub('public.customer_update_profile(text,text,text,text,text,integer,text,text,text,text,text)',
  $o$when p_height between 100 and 250 then p_height$o$, $n$when p_height between 80 and 250 then p_height$n$);
select pg_temp._oa_sub('public.customer_set_height(text,text,integer)',
  $o$when p_height between 100 and 250 then p_height$o$, $n$when p_height between 80 and 250 then p_height$n$);
select pg_temp._oa_sub('public.customer_fix_save(text,text,jsonb)',
  $o$if v !~ '^[0-9]{3}$' or v::int not between 100 and 250 then$o$, $n$if v !~ '^[0-9]{2,3}$' or v::int not between 80 and 250 then$n$);
select pg_temp._oa_sub('public.customer_rider_save(text,text,jsonb)',
  $o$if v_h_raw !~ '^[0-9]{3}$' or v_h_raw::int < 100 or$o$, $n$if v_h_raw !~ '^[0-9]{2,3}$' or v_h_raw::int < 80 or$n$);
select pg_temp._oa_sub('public.customer_create_booking(text,text,jsonb)',
  $o$(it->>'height') ~ '^[0-9]{3}$' and (it->>'height')::int between 100 and 250$o$, $n$(it->>'height') ~ '^[0-9]{2,3}$' and (it->>'height')::int between 80 and 250$n$);
select pg_temp._oa_sub('public.customer_booking_update(text,text,text,jsonb)',
  $o$(_p->>'height') ~ '^[0-9]{3}$' and (_p->>'height')::int between 100 and 250$o$, $n$(_p->>'height') ~ '^[0-9]{2,3}$' and (_p->>'height')::int between 80 and 250$n$);
select pg_temp._oa_sub('public._learn_app_to_account(uuid,boolean,text[])',
  $o$v_height < 100 or v_height > 250 then v_height := null$o$, $n$v_height < 80 or v_height > 250 then v_height := null$n$);
alter table public.customer_riders drop constraint if exists customer_riders_height_chk;
alter table public.customer_riders add constraint customer_riders_height_chk check (height_cm is null or height_cm between 80 and 250);

-- 2. six hours on a Saturday Social Ride (the app's _brpFor)
select pg_temp._oa_sub('public.bike_report(text,text,text,text,text,text)',
  $o$greatest(v_from, coalesce(v_to, v_from)) + interval '3 hours' then$o$,
  $n$greatest(v_from, coalesce(v_to, v_from))
       + (case when s.event_kind = 'community' and coalesce(s.ride_kind, 'saturday') = 'saturday' then interval '6 hours' else interval '3 hours' end) then$n$);

-- 3. the medals' two messages say measured
update public.push_words p set title = w.title, body = w.body
  from (values
  ('lrtop', 'en', 'Longest measured ride: you are #{0}', 'Your measured {1} km ride puts you on the podium. Share it from the Leaderboard.'),
  ('lrtop', 'ar', 'أطول رحلة مقاسة: أنت رقم {0}', 'رحلتك المقاسة بطول {1} كم تضعك على منصة التتويج. شاركها من لوحة المتصدرين.'),
  ('lrtop', 'fr', 'Plus longue sortie mesurée : vous êtes n° {0}', 'Votre sortie mesurée de {1} km vous place sur le podium. Partagez-la depuis le classement.'),
  ('lrtop', 'es', 'Ruta medida más larga: eres el n.º {0}', 'Tu ruta medida de {1} km te sube al podio. Compártela desde la clasificación.'),
  ('lrtop', 'pt', 'Pedalada medida mais longa: você é o n.º {0}', 'A sua pedalada medida de {1} km coloca você no pódio. Partilhe-a na classificação.'),
  ('lrtop', 'ur', 'سب سے لمبی ناپی گئی سواری: آپ نمبر {0} ہیں', 'آپ کی {1} کلومیٹر کی ناپی گئی سواری آپ کو پوڈیم پر لے آئی۔ لیڈر بورڈ سے شیئر کریں۔'),
  ('lrtop', 'hi', 'सबसे लंबी मापी गई सवारी: आप नंबर {0} हैं', 'आपकी {1} किमी की मापी गई सवारी आपको पोडियम पर ले आई। लीडरबोर्ड से शेयर करें।'),
  ('lrtop', 'tl', 'Pinakamahabang nasukat na biyahe: ikaw ang #{0}', 'Ang nasukat mong {1} km na biyahe ang naglagay sa iyo sa podium. I-share ito mula sa Leaderboard.'),
  ('lrtop', 'ne', 'सबैभन्दा लामो नापिएको सवारी: तपाईं नम्बर {0}', 'तपाईंको {1} किमीको नापिएको सवारीले तपाईंलाई पोडियममा पुर्‍यायो। लिडरबोर्डबाट सेयर गर्नुहोस्।'),
  ('lrtop', 'bn', 'দীর্ঘতম মাপা রাইড: আপনি {0} নম্বরে', 'আপনার {1} কিমি মাপা রাইড আপনাকে পোডিয়ামে এনেছে। লিডারবোর্ড থেকে শেয়ার করুন।'),
  ('lrtop', 'ms', 'Kayuhan diukur terpanjang: anda #{0}', 'Kayuhan {1} km anda yang diukur membawa anda ke podium. Kongsikan dari Papan Pendahulu.'),
  ('lrpassed', 'en', 'Your longest measured ride place was passed', 'Another member’s measured ride was longer. Ride further on a measured ride to take your place back.'),
  ('lrpassed', 'ar', 'تجاوز أحدهم مركزك في أطول رحلة مقاسة', 'قطع عضو آخر مسافة أطول في رحلة مقاسة. اركب مسافة أطول في رحلة مقاسة لتستعيد مركزك.'),
  ('lrpassed', 'fr', 'Votre place de plus longue sortie mesurée a été prise', 'La sortie mesurée d’un autre membre était plus longue. Roulez plus loin lors d’une sortie mesurée pour la reprendre.'),
  ('lrpassed', 'es', 'Te han superado en la ruta medida más larga', 'La ruta medida de otro miembro fue más larga. Rueda más lejos en una ruta medida para recuperar tu puesto.'),
  ('lrpassed', 'pt', 'Passaram o seu lugar na pedalada medida mais longa', 'A pedalada medida de outro membro foi mais longa. Pedale mais longe numa pedalada medida para recuperar o seu lugar.'),
  ('lrpassed', 'ur', 'سب سے لمبی ناپی گئی سواری میں آپ کی جگہ لے لی گئی', 'ایک اور رکن کی ناپی گئی سواری زیادہ لمبی تھی۔ اپنی جگہ واپس لینے کے لیے ناپی گئی سواری میں زیادہ فاصلہ طے کریں۔'),
  ('lrpassed', 'hi', 'सबसे लंबी मापी गई सवारी में आपका स्थान किसी ने ले लिया', 'किसी और सदस्य की मापी गई सवारी ज़्यादा लंबी थी। अपना स्थान वापस पाने के लिए मापी गई सवारी में ज़्यादा दूरी तय करें।'),
  ('lrpassed', 'tl', 'Nalampasan ang puwesto mo sa pinakamahabang nasukat na biyahe', 'Mas mahaba ang nasukat na biyahe ng ibang miyembro. Bumiyahe nang mas malayo sa isang nasusukat na biyahe para mabawi ito.'),
  ('lrpassed', 'ne', 'सबैभन्दा लामो नापिएको सवारीमा तपाईंको स्थान कसैले लियो', 'अर्को सदस्यको नापिएको सवारी अझ लामो थियो। आफ्नो स्थान फिर्ता लिन नापिने सवारीमा अझ टाढा जानुहोस्।'),
  ('lrpassed', 'bn', 'দীর্ঘতম মাপা রাইডে আপনার স্থান কেউ নিয়েছে', 'অন্য একজন সদস্যের মাপা রাইড আরও দীর্ঘ ছিল। স্থান ফিরে পেতে মাপা রাইডে আরও দূরে যান।'),
  ('lrpassed', 'ms', 'Tempat kayuhan diukur terpanjang anda telah dipintas', 'Kayuhan diukur ahli lain lebih panjang. Kayuh lebih jauh dalam kayuhan yang diukur untuk merebut kembali tempat anda.')
  ) as w(key, lang, title, body)
 where p.key = w.key and p.lang = w.lang and (p.title, p.body) is distinct from (w.title, w.body);

insert into supabase_migrations.schema_migrations (version, name)
values ('20261226180000', 'owner_answers') on conflict (version) do nothing;

commit;
notify pgrst, 'reload schema';

-- the answer to look for: 9, true, 22
select (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
          and p.proname in ('customer_signup', 'customer_oauth_signup', 'customer_update_profile', 'customer_set_height', 'customer_fix_save',
                            'customer_rider_save', 'customer_create_booking', 'customer_booking_update', '_learn_app_to_account')
          and p.prosrc ~ '(between 80 and 250|< 80 or)') as heights,
       position('6 hours' in pg_get_functiondef('public.bike_report(text,text,text,text,text,text)'::regprocedure)) > 0 as saturday,
       (select count(*) from public.push_words where key in ('lrtop', 'lrpassed')
          and title ~* 'measured|مقاسة|mesurée|medida|ناپی|मापी|nasukat|नापिएको|মাপা|diukur') as words;

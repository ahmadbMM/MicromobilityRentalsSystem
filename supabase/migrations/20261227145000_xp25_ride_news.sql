-- ============================================================================
-- What changed on a ride, "On tonight", "When will you come?" and the answer to a request (the owner's picks of 2026-12-25:
-- cards 21, 22, 23, 58 and engagement-5). For PROD and STAGING. Comes after 20261227130000 and 20261227140000.
--
-- What it adds
--  1. WHAT CHANGED (card 21). session_news_log keeps the old and new value each time a session's time, bike collection time,
--     meeting point, date or state changes (session_change_push, and staff_move_session for a new date), 60 days long.
--     session_news_seen keeps when an account last read a session's changes. customer_session_news compares what was true when
--     the booking was made, or last read, with what is true now: several changes come as one, a change undone does not come.
--     A new name or price, places, a note, a pin moved less than 150 m: nothing.
--     An account has ONE Updates line per session (tag 'chg-<session>'): the next change writes over it, and one undone takes
--     it away while it is unread. With three or more sessions of one account changed and unread, one line stands for them all
--     ('chg-many'): 40 sessions saved at once are one line, not 40. A line is written for confirmed and waitlisted riders
--     alike; a time or a place up to 7 days ahead (as before), a cancel or a new date however far.
--     What a rider reads is worded from what they last knew: a ride off and on again at another time is "changed", never "On as
--     planned", and a date moved away and back is not a new date.
--     A session called off and opened again without its bookings (they stay cancelled): their riders keep the news. The line
--     becomes "Your booking was cancelled", and customer_session_news answers off true with `again` true (was / now hold the
--     status only, reason null) until it is read, they book again or staff restore the booking.
--     The server's clock says what came after a booking: a new or moved booking writes its moment in session_news_seen.
--     Bookings from before this file, and those without an account, go by registered_at.
--  2. CALLED OFF, AND WHY. sessions.off_reason: wind, dust, rain, heat, venue, other. staff_cancel_session takes it as its last
--     argument (p_off, none by default: a call without it works as before), a plain status change sends it with the status.
--     It empties by itself when the session is on again. staff_sat_notice (the Saturday ride's own words from staff) takes
--     the place of the line written here, so nobody reads the same news twice.
--  3. ON AS PLANNED (card 58). sessions.ride_status also takes 'on'. It writes its own line ("Tonight is on", "Today is on")
--     to riders who hold a place, never "Your ride has changed", and is empty on a session copied or moved to another date.
--  4. WHEN WILL YOU COME (card 23). queue_entries.come_time, 'HH:MM', set by booking_come_time for the whole party, circuit
--     nights only, from bike collection to Settings > Business come_last ('21:45'; on a night that starts at or after that
--     time, 45 minutes after its start). It counts as "I'm coming". It empties when the booking moves to another session, is
--     cancelled or goes to a waitlist.
--  5. THE ANSWER TO A REQUEST (engagement-5). A line when a ride that staff approve answers: approved, or not this time.
--     Riders read no verdict before staff publish the list, so before Publish nothing is written and Publish writes all
--     (sessions.hide_queue). Community applications: from staff_community_approve and staff_community_decide.
--  6. ask_min, come_last and saved_riders are public settings (staff_set_biz); staff_session_news_left is on the first-names desk's list;
--     a Saturday draft made from last week's ride does not take over its reason or its closed waitlist.
--
-- Push notifications are switched off today: every message is a row in push_outbox read in Account > Notifications > Updates.
-- A trigger here never stops a save or a booking: all its work is wrapped.
--
-- Changed from their live text (read 2026-12-25, the same in both databases; md5 of prosrc):
--   whole: _session_change_push e2b150f4d80429489a7a5ef01b7fd193
--   in place, each piece found exactly once: staff_cancel_session 862ad102aba238f5491b2e1989f6d83e (a new last argument: the
--   old signature is dropped and its rights are given to the new one), staff_move_session a4ca19968c1db5062d994b3d2ab23c72,
--   staff_sat_notice db7a6d97ac834f5bad74ffd37c6bf064, staff_sat_next_draft cdc0f3c25057d7921bd9cf12eada6ed5,
--   staff_community_approve cc5cf6a11ac5bf077a7f812e67f7f6ea, staff_community_decide 212e15b7eeb2234da328772c0eafc0d4,
--   staff_set_biz 1e8d8a961bfee37c1700827af72cef9c, _pii_min_rpcs (as 20261227130000 left it).
-- No row that exists is changed. Rollback: supabase/rollbacks/20261227145000_xp25_ride_news.sql.
-- Idempotent. Check (read only): supabase/checks/xp25-ride-news.sql
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare m text;
begin
  if to_regprocedure('public._sess_turn_up(sessions)') is null or to_regprocedure('public._ts_safe(text)') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'desk_queue_entries' and column_name = 'here_ok') then
    raise exception 'apply 20261227130000 and 20261227140000 first';
  end if;
  select md5(prosrc) into m from pg_proc where oid = 'public._session_change_push()'::regprocedure;
  if m <> 'e2b150f4d80429489a7a5ef01b7fd193' and to_regclass('public.session_news_log') is null then
    raise exception '_session_change_push is not the text this file was written from (md5 %)', m;
  end if;
end $pre$;

create temp table _xpn_before on commit drop as
select p.proname as fn, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg, coalesce(p.proacl::text, '') as acl
  from pg_proc p where p.pronamespace = 'public'::regnamespace
   and p.proname in ('_session_change_push', 'staff_cancel_session', 'staff_move_session', 'staff_sat_notice', 'staff_sat_next_draft',
                     'staff_community_approve', 'staff_community_decide', 'staff_set_biz', '_pii_min_rpcs');

-- ── 1. Columns and tables ───────────────────────────────────────────────────────────────────────────────────────────
alter table public.queue_entries add column if not exists come_time text;
alter table public.sessions add column if not exists off_reason text;
do $con$
begin
  if not exists (select 1 from pg_constraint where conname = 'queue_entries_come_time_check') then
    alter table public.queue_entries add constraint queue_entries_come_time_check check (come_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') not valid;
    alter table public.queue_entries validate constraint queue_entries_come_time_check;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'sessions_off_reason_check') then
    alter table public.sessions add constraint sessions_off_reason_check check (off_reason in ('wind', 'dust', 'rain', 'heat', 'venue', 'other'));
  end if;
  if (select pg_get_constraintdef(oid) from pg_constraint where conname = 'sessions_ride_status_check' and conrelid = 'public.sessions'::regclass)
       not like '%''on''%' then
    alter table public.sessions drop constraint sessions_ride_status_check;
    alter table public.sessions add constraint sessions_ride_status_check check (ride_status in ('moved', 'shortened', 'cancelled', 'on'));
  end if;
end $con$;

create table if not exists public.session_news_log (
  id bigint generated always as identity primary key,
  session_id text not null references public.sessions(id) on update cascade on delete cascade,
  at timestamptz not null default clock_timestamp(), -- not the start of the save: a booking may have been made while it waited
  was jsonb not null,
  now jsonb not null
);
create index if not exists session_news_log_session_idx on public.session_news_log (session_id, at);
create index if not exists session_news_log_at_idx on public.session_news_log (at);
alter table public.session_news_log enable row level security;
revoke all on public.session_news_log from public, anon, authenticated;

create table if not exists public.session_news_seen (
  customer_id text not null references public.customers(id) on update cascade on delete cascade,
  session_id text not null references public.sessions(id) on update cascade on delete cascade,
  at timestamptz not null default clock_timestamp(),
  primary key (customer_id, session_id)
);
create index if not exists session_news_seen_session_idx on public.session_news_seen (session_id);
create index if not exists session_news_seen_at_idx on public.session_news_seen (at);
alter table public.session_news_seen enable row level security;
revoke all on public.session_news_seen from public, anon, authenticated;

-- The first-names desk reads its bookings through this view: the same columns, the new one at the end.
do $view$
declare d text; a text := E'\n   FROM queue_entries t\n';
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'desk_queue_entries' and column_name = 'come_time') then
    raise notice 'desk_queue_entries has come_time already'; return;
  end if;
  d := pg_get_viewdef('public.desk_queue_entries'::regclass);
  if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'desk_queue_entries: its FROM was not found exactly once'; end if;
  execute 'create or replace view public.desk_queue_entries with (security_barrier = true) as ' || replace(d, a, E',\n    come_time' || a);
end $view$;

-- ── 2. The words of the Updates lines ───────────────────────────────────────────────────────────────────────────────
-- 'kind:off_<reason>' is read as an argument, as a session's name is ('kind:swim').
insert into public.push_words (key, lang, title, body) values
  ('calloff', 'en', 'Called off', '{0} will not take place'),
  ('calloff', 'ar', 'أُلغي الموعد', '{0}: لن يُقام في موعده'),
  ('calloff', 'fr', 'Annulé', '{0} n’aura pas lieu'),
  ('calloff', 'es', 'Cancelado', '{0} no se celebrará'),
  ('calloff', 'pt', 'Cancelado', '{0} não vai acontecer'),
  ('calloff', 'ur', 'منسوخ', '{0}: نہیں ہوگا'),
  ('calloff', 'hi', 'रद्द', '{0}: नहीं होगा'),
  ('calloff', 'tl', 'Kanselado', '{0}: hindi matutuloy'),
  ('calloff', 'ne', 'रद्द भयो', '{0}: हुने छैन'),
  ('calloff', 'bn', 'বাতিল', '{0}: হবে না'),
  ('calloff', 'ms', 'Dibatalkan', '{0}: tidak akan diadakan'),
  ('calloff:why', 'en', 'Called off', '{0}: {1}'),
  ('calloff:why', 'ar', 'أُلغي الموعد', '{0}: {1}'),
  ('calloff:why', 'fr', 'Annulé', '{0} : {1}'),
  ('calloff:why', 'es', 'Cancelado', '{0}: {1}'),
  ('calloff:why', 'pt', 'Cancelado', '{0}: {1}'),
  ('calloff:why', 'ur', 'منسوخ', '{0}: {1}'),
  ('calloff:why', 'hi', 'रद्द', '{0}: {1}'),
  ('calloff:why', 'tl', 'Kanselado', '{0}: {1}'),
  ('calloff:why', 'ne', 'रद्द भयो', '{0}: {1}'),
  ('calloff:why', 'bn', 'বাতিল', '{0}: {1}'),
  ('calloff:why', 'ms', 'Dibatalkan', '{0}: {1}'),
  ('calloff:bk', 'en', 'Your booking was cancelled', '{0}'),
  ('calloff:bk', 'ar', 'أُلغي حجزك', '{0}'),
  ('calloff:bk', 'fr', 'Votre réservation a été annulée', '{0}'),
  ('calloff:bk', 'es', 'Tu reserva se ha cancelado', '{0}'),
  ('calloff:bk', 'pt', 'A sua reserva foi cancelada', '{0}'),
  ('calloff:bk', 'ur', 'آپ کی بکنگ منسوخ ہو گئی', '{0}'),
  ('calloff:bk', 'hi', 'आपकी बुकिंग रद्द हो गई', '{0}'),
  ('calloff:bk', 'tl', 'Nakansela ang booking mo', '{0}'),
  ('calloff:bk', 'ne', 'तपाईंको बुकिङ रद्द भयो', '{0}'),
  ('calloff:bk', 'bn', 'আপনার বুকিং বাতিল হয়েছে', '{0}'),
  ('calloff:bk', 'ms', 'Tempahan anda telah dibatalkan', '{0}'),
  ('newdate', 'en', 'New date', '{0}: your ticket shows the new date'),
  ('newdate', 'ar', 'موعد جديد', '{0}: الموعد الجديد على التذكرة'),
  ('newdate', 'fr', 'Nouvelle date', '{0} : la nouvelle date est sur votre billet'),
  ('newdate', 'es', 'Nueva fecha', '{0}: la nueva fecha está en tu entrada'),
  ('newdate', 'pt', 'Nova data', '{0}: a nova data está no seu ingresso'),
  ('newdate', 'ur', 'نئی تاریخ', '{0}: نئی تاریخ آپ کے ٹکٹ پر ہے'),
  ('newdate', 'hi', 'नई तारीख', '{0}: नई तारीख आपके टिकट पर है'),
  ('newdate', 'tl', 'Bagong petsa', '{0}: nasa ticket mo ang bagong petsa'),
  ('newdate', 'ne', 'नयाँ मिति', '{0}: नयाँ मिति तपाईंको टिकटमा छ'),
  ('newdate', 'bn', 'নতুন তারিখ', '{0}: নতুন তারিখ আপনার টিকিটে আছে'),
  ('newdate', 'ms', 'Tarikh baharu', '{0}: tarikh baharu ada pada tiket anda'),
  ('changes', 'en', 'Several of your bookings have changed', 'Your tickets show the new details'),
  ('changes', 'ar', 'تغيّرت تفاصيل عدد من حجوزاتك', 'التفاصيل الجديدة على التذاكر'),
  ('changes', 'fr', 'Plusieurs de vos réservations ont changé', 'Les nouveaux détails sont sur vos billets'),
  ('changes', 'es', 'Varias de tus reservas han cambiado', 'Los nuevos detalles están en tus entradas'),
  ('changes', 'pt', 'Várias das suas reservas mudaram', 'Os novos detalhes estão nos seus ingressos'),
  ('changes', 'ur', 'آپ کی کئی بکنگز میں تبدیلی ہوئی ہے', 'نئی تفصیلات آپ کے ٹکٹوں پر ہیں'),
  ('changes', 'hi', 'आपकी कई बुकिंग में बदलाव हुआ है', 'नई जानकारी आपके टिकटों पर है'),
  ('changes', 'tl', 'Nagbago ang ilan sa mga booking mo', 'Nasa mga ticket mo ang mga bagong detalye'),
  ('changes', 'ne', 'तपाईंका केही बुकिङ परिवर्तन भएका छन्', 'नयाँ विवरण तपाईंका टिकटहरूमा छन्'),
  ('changes', 'bn', 'আপনার কয়েকটি বুকিংয়ে পরিবর্তন হয়েছে', 'নতুন তথ্য আপনার টিকিটগুলোতে আছে'),
  ('changes', 'ms', 'Beberapa tempahan anda telah berubah', 'Butiran baharu ada pada tiket anda'),
  ('rideon', 'en', 'On as planned', '{0}'),
  ('rideon', 'ar', 'في موعده كما هو مقرر', '{0}'),
  ('rideon', 'fr', 'Maintenu comme prévu', '{0}'),
  ('rideon', 'es', 'Sigue en pie', '{0}'),
  ('rideon', 'pt', 'Mantido como previsto', '{0}'),
  ('rideon', 'ur', 'طے شدہ وقت پر', '{0}'),
  ('rideon', 'hi', 'तय समय पर होगा', '{0}'),
  ('rideon', 'tl', 'Tuloy ayon sa plano', '{0}'),
  ('rideon', 'ne', 'तोकिएकै समयमा हुन्छ', '{0}'),
  ('rideon', 'bn', 'পরিকল্পনা অনুযায়ী হবে', '{0}'),
  ('rideon', 'ms', 'Diteruskan seperti dirancang', '{0}'),
  ('rideon:n', 'en', 'Tonight is on', '{0}'),
  ('rideon:n', 'ar', 'موعد الليلة قائم', '{0}'),
  ('rideon:n', 'fr', 'C’est maintenu ce soir', '{0}'),
  ('rideon:n', 'es', 'Esta noche sigue en pie', '{0}'),
  ('rideon:n', 'pt', 'Hoje à noite está mantido', '{0}'),
  ('rideon:n', 'ur', 'آج رات کا پروگرام برقرار ہے', '{0}'),
  ('rideon:n', 'hi', 'आज रात का कार्यक्रम तय है', '{0}'),
  ('rideon:n', 'tl', 'Tuloy ngayong gabi', '{0}'),
  ('rideon:n', 'ne', 'आज राति हुन्छ', '{0}'),
  ('rideon:n', 'bn', 'আজ রাতে হচ্ছে', '{0}'),
  ('rideon:n', 'ms', 'Malam ini diteruskan', '{0}'),
  ('rideon:d', 'en', 'Today is on', '{0}'),
  ('rideon:d', 'ar', 'موعد اليوم قائم', '{0}'),
  ('rideon:d', 'fr', 'C’est maintenu aujourd’hui', '{0}'),
  ('rideon:d', 'es', 'Hoy sigue en pie', '{0}'),
  ('rideon:d', 'pt', 'Hoje está mantido', '{0}'),
  ('rideon:d', 'ur', 'آج کا پروگرام برقرار ہے', '{0}'),
  ('rideon:d', 'hi', 'आज का कार्यक्रम तय है', '{0}'),
  ('rideon:d', 'tl', 'Tuloy ngayong araw', '{0}'),
  ('rideon:d', 'ne', 'आज हुन्छ', '{0}'),
  ('rideon:d', 'bn', 'আজ হচ্ছে', '{0}'),
  ('rideon:d', 'ms', 'Hari ini diteruskan', '{0}'),
  ('appr', 'en', 'You are approved', '{0}: your place is confirmed'),
  ('appr', 'ar', 'تمت الموافقة على طلبك', '{0}: مكانك مؤكد'),
  ('appr', 'fr', 'Votre demande est acceptée', '{0} : votre place est confirmée'),
  ('appr', 'es', 'Tu solicitud está aprobada', '{0}: tu plaza está confirmada'),
  ('appr', 'pt', 'O seu pedido foi aprovado', '{0}: a sua vaga está confirmada'),
  ('appr', 'ur', 'آپ کی درخواست منظور ہو گئی', '{0}: آپ کی جگہ کنفرم ہے'),
  ('appr', 'hi', 'आपका अनुरोध मंज़ूर हो गया', '{0}: आपकी जगह पक्की है'),
  ('appr', 'tl', 'Aprubado ang request mo', '{0}: kumpirmado na ang puwesto mo'),
  ('appr', 'ne', 'तपाईंको अनुरोध स्वीकृत भयो', '{0}: तपाईंको ठाउँ पक्का भयो'),
  ('appr', 'bn', 'আপনার অনুরোধ অনুমোদিত হয়েছে', '{0}: আপনার জায়গা নিশ্চিত'),
  ('appr', 'ms', 'Permintaan anda diluluskan', '{0}: tempat anda telah disahkan'),
  ('apprno', 'en', 'Not this time', '{0}: we could not give you a place'),
  ('apprno', 'ar', 'ليس هذه المرة', '{0}: تعذّر توفير مكان لك'),
  ('apprno', 'fr', 'Pas cette fois', '{0} : nous n’avons pas pu vous donner une place'),
  ('apprno', 'es', 'Esta vez no', '{0}: no hemos podido darte plaza'),
  ('apprno', 'pt', 'Desta vez não', '{0}: não conseguimos dar uma vaga a você'),
  ('apprno', 'ur', 'اس بار نہیں', '{0}: ہم آپ کو جگہ نہیں دے سکے'),
  ('apprno', 'hi', 'इस बार नहीं', '{0}: हम आपको जगह नहीं दे सके'),
  ('apprno', 'tl', 'Hindi sa pagkakataong ito', '{0}: hindi ka namin nabigyan ng puwesto'),
  ('apprno', 'ne', 'यस पटक होइन', '{0}: हामीले तपाईंलाई ठाउँ दिन सकेनौं'),
  ('apprno', 'bn', 'এবার নয়', '{0}: আমরা আপনাকে জায়গা দিতে পারিনি'),
  ('apprno', 'ms', 'Bukan kali ini', '{0}: kami tidak dapat memberi anda tempat'),
  ('commyes', 'en', 'Your application is approved', 'Welcome to the MicroMobility Community'),
  ('commyes', 'ar', 'تمت الموافقة على طلبك', 'أهلاً بك في مجتمع مايكروموبيليتي'),
  ('commyes', 'fr', 'Votre candidature est acceptée', 'Bienvenue dans la communauté MicroMobility'),
  ('commyes', 'es', 'Tu solicitud está aprobada', 'Te damos la bienvenida a la comunidad MicroMobility'),
  ('commyes', 'pt', 'A sua candidatura foi aprovada', 'Damos as boas-vindas à comunidade MicroMobility'),
  ('commyes', 'ur', 'آپ کی درخواست منظور ہو گئی', 'MicroMobility کمیونٹی میں خوش آمدید'),
  ('commyes', 'hi', 'आपका आवेदन मंज़ूर हो गया', 'MicroMobility कम्युनिटी में स्वागत है'),
  ('commyes', 'tl', 'Aprubado ang application mo', 'Welcome sa MicroMobility Community'),
  ('commyes', 'ne', 'तपाईंको आवेदन स्वीकृत भयो', 'MicroMobility समुदायमा स्वागत छ'),
  ('commyes', 'bn', 'আপনার আবেদন অনুমোদিত হয়েছে', 'MicroMobility কমিউনিটিতে স্বাগতম'),
  ('commyes', 'ms', 'Permohonan anda diluluskan', 'Selamat datang ke Komuniti MicroMobility'),
  ('commno', 'en', 'Not this time', 'Your Community application was not accepted this time'),
  ('commno', 'ar', 'ليس هذه المرة', 'لم يُقبل طلب الانضمام إلى المجتمع هذه المرة'),
  ('commno', 'fr', 'Pas cette fois', 'Votre candidature à la communauté n’a pas été retenue cette fois'),
  ('commno', 'es', 'Esta vez no', 'Tu solicitud para la comunidad no se ha aceptado esta vez'),
  ('commno', 'pt', 'Desta vez não', 'A sua candidatura à comunidade não foi aceita desta vez'),
  ('commno', 'ur', 'اس بار نہیں', 'کمیونٹی کے لیے آپ کی درخواست اس بار قبول نہیں ہوئی'),
  ('commno', 'hi', 'इस बार नहीं', 'कम्युनिटी के लिए आपका आवेदन इस बार स्वीकार नहीं हुआ'),
  ('commno', 'tl', 'Hindi sa pagkakataong ito', 'Hindi tinanggap ang application mo sa Community sa pagkakataong ito'),
  ('commno', 'ne', 'यस पटक होइन', 'समुदायका लागि तपाईंको आवेदन यस पटक स्वीकृत भएन'),
  ('commno', 'bn', 'এবার নয়', 'কমিউনিটির জন্য আপনার আবেদন এবার গৃহীত হয়নি'),
  ('commno', 'ms', 'Bukan kali ini', 'Permohonan Komuniti anda tidak diterima kali ini'),
  ('kind:off_wind', 'en', 'strong wind', ''),
  ('kind:off_wind', 'ar', 'رياح قوية', ''),
  ('kind:off_wind', 'fr', 'vent fort', ''),
  ('kind:off_wind', 'es', 'viento fuerte', ''),
  ('kind:off_wind', 'pt', 'vento forte', ''),
  ('kind:off_wind', 'ur', 'تیز ہوا', ''),
  ('kind:off_wind', 'hi', 'तेज़ हवा', ''),
  ('kind:off_wind', 'tl', 'malakas na hangin', ''),
  ('kind:off_wind', 'ne', 'तेज हावा', ''),
  ('kind:off_wind', 'bn', 'প্রবল বাতাস', ''),
  ('kind:off_wind', 'ms', 'angin kencang', ''),
  ('kind:off_dust', 'en', 'dust in the air', ''),
  ('kind:off_dust', 'ar', 'غبار في الجو', ''),
  ('kind:off_dust', 'fr', 'poussière dans l’air', ''),
  ('kind:off_dust', 'es', 'polvo en el aire', ''),
  ('kind:off_dust', 'pt', 'poeira no ar', ''),
  ('kind:off_dust', 'ur', 'فضا میں گرد', ''),
  ('kind:off_dust', 'hi', 'हवा में धूल', ''),
  ('kind:off_dust', 'tl', 'maalikabok ang hangin', ''),
  ('kind:off_dust', 'ne', 'हावामा धुलो', ''),
  ('kind:off_dust', 'bn', 'বাতাসে ধুলা', ''),
  ('kind:off_dust', 'ms', 'udara berdebu', ''),
  ('kind:off_rain', 'en', 'rain', ''),
  ('kind:off_rain', 'ar', 'أمطار', ''),
  ('kind:off_rain', 'fr', 'pluie', ''),
  ('kind:off_rain', 'es', 'lluvia', ''),
  ('kind:off_rain', 'pt', 'chuva', ''),
  ('kind:off_rain', 'ur', 'بارش', ''),
  ('kind:off_rain', 'hi', 'बारिश', ''),
  ('kind:off_rain', 'tl', 'ulan', ''),
  ('kind:off_rain', 'ne', 'वर्षा', ''),
  ('kind:off_rain', 'bn', 'বৃষ্টি', ''),
  ('kind:off_rain', 'ms', 'hujan', ''),
  ('kind:off_heat', 'en', 'heat', ''),
  ('kind:off_heat', 'ar', 'حرارة شديدة', ''),
  ('kind:off_heat', 'fr', 'forte chaleur', ''),
  ('kind:off_heat', 'es', 'calor extremo', ''),
  ('kind:off_heat', 'pt', 'calor extremo', ''),
  ('kind:off_heat', 'ur', 'شدید گرمی', ''),
  ('kind:off_heat', 'hi', 'तेज़ गर्मी', ''),
  ('kind:off_heat', 'tl', 'matinding init', ''),
  ('kind:off_heat', 'ne', 'अत्यधिक गर्मी', ''),
  ('kind:off_heat', 'bn', 'প্রচণ্ড গরম', ''),
  ('kind:off_heat', 'ms', 'cuaca panas', ''),
  ('kind:off_venue', 'en', 'the venue is closed', ''),
  ('kind:off_venue', 'ar', 'الموقع مغلق', ''),
  ('kind:off_venue', 'fr', 'le lieu est fermé', ''),
  ('kind:off_venue', 'es', 'el recinto está cerrado', ''),
  ('kind:off_venue', 'pt', 'o local está fechado', ''),
  ('kind:off_venue', 'ur', 'جگہ بند ہے', ''),
  ('kind:off_venue', 'hi', 'जगह बंद है', ''),
  ('kind:off_venue', 'tl', 'sarado ang venue', ''),
  ('kind:off_venue', 'ne', 'स्थल बन्द छ', ''),
  ('kind:off_venue', 'bn', 'ভেন্যু বন্ধ', ''),
  ('kind:off_venue', 'ms', 'lokasi ditutup', '')
on conflict (key, lang) do update set title = excluded.title, body = excluded.body
  where push_words.title is distinct from excluded.title or push_words.body is distinct from excluded.body;

-- ── 3. What a session tells its riders, and what differs ────────────────────────────────────────────────────────────
-- date, time ("06:00 - 06:30"), collect (bike collection, where the kind has one), place and place_ar, pin (coordinates or the
-- map link; inside only) and status (normal, on, moved, shortened, cancelled). A location still held back (reveal_at) is left out.
create or replace function public._sess_news_state(s public.sessions)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
declare j jsonb; tm text; co text; nm text; nm_ar text; pin text; pl record;
begin
  begin j := nullif(btrim(s.bike_slots), '')::jsonb; exception when others then j := null; end;
  if j is null or jsonb_typeof(j) <> 'object' then j := '{}'::jsonb; end if;
  tm := nullif(regexp_replace(btrim(coalesce(j ->> '_time', '')), '\s*-\s*', ' - ', 'g'), '');
  begin
    co := to_char(_sess_turn_up(s) at time zone 'Asia/Riyadh', 'HH24:MI');
    if co = lpad(btrim(split_part(coalesce(tm, ''), '-', 1)), 5, '0') then co := null; end if;
  exception when others then co := null; end;
  nm := nullif(btrim(coalesce(s.meet_name, '')), ''); nm_ar := nullif(btrim(coalesce(s.meet_name_ar, '')), '');
  pin := case when s.meet_lat is not null and s.meet_lng is not null then s.meet_lat || ',' || s.meet_lng
              else nullif(btrim(coalesce(s.meet_url, '')), '') end;
  -- a session that names its place from the list of places (20261227220000), where that list exists
  if coalesce(j ->> '_pl', '') <> '' and to_regclass('public.places') is not null then
    begin
      execute 'select name, name_ar, lat, lng from public.places where id = $1' into pl using j ->> '_pl';
      if pl.name is not null then
        nm := pl.name; nm_ar := pl.name_ar;
        if pl.lat is not null and pl.lng is not null then pin := pl.lat || ',' || pl.lng; end if;
      end if;
    exception when others then null; end;
  end if;
  if nm is null and (s.reveal_at is null or s.reveal_at <= now()) then nm := nullif(btrim(coalesce(s.location, '')), ''); end if;
  return jsonb_build_object('date', left(s.session_date, 10), 'time', tm, 'collect', co, 'place', nm, 'place_ar', nm_ar, 'pin', pin,
    'status', case when s.cancelled_at is not null or s.ride_status = 'cancelled' then 'cancelled'
                   when s.ride_status in ('on', 'moved', 'shortened') then s.ride_status else 'normal' end);
end $$;
revoke all on function public._sess_news_state(public.sessions) from public, anon, authenticated;

-- Two pins far enough apart to send a rider elsewhere: 150 m between coordinates, else another link. From a link to the
-- coordinates of the same place, or a pin taken away: no.
create or replace function public._pin_moved(p_was text, p_now text)
returns boolean
language plpgsql immutable security definer set search_path to 'public'
as $$
declare r text := '^-?\d+(\.\d+)?,-?\d+(\.\d+)?$'; a numeric; b numeric; c numeric; d numeric;
begin
  if p_now is null or p_was is not distinct from p_now then return false; end if;
  if p_was is null then return true; end if;
  if p_was ~ r and p_now ~ r then
    a := split_part(p_was, ',', 1)::numeric; b := split_part(p_was, ',', 2)::numeric;
    c := split_part(p_now, ',', 1)::numeric; d := split_part(p_now, ',', 2)::numeric;
    return sqrt(power((c - a) * 111320, 2) + power((d - b) * 111320 * cos(radians(a)), 2)) >= 150;
  end if;
  return p_was !~ r and p_now !~ r;
exception when others then
  return false;
end $$;
revoke all on function public._pin_moved(text, text) from public, anon, authenticated;

-- {keys, was, now}: only what differs, empty values left out; null when nothing a rider needs to know differs. now.pin is
-- true when the point itself moved. 'on' and a session with no status are the same ride.
create or replace function public._sess_news_diff(p_was jsonb, p_now jsonb)
returns jsonb
language plpgsql immutable security definer set search_path to 'public'
as $$
declare ks text[] := '{}'; w jsonb := '{}'; n jsonb := '{}'; k text; nm boolean; pm boolean;
begin
  foreach k in array array['date', 'time', 'collect'] loop
    if p_was ->> k is distinct from p_now ->> k and p_now ->> k is not null then
      ks := ks || k; w := w || jsonb_build_object(k, p_was ->> k); n := n || jsonb_build_object(k, p_now ->> k);
    end if;
  end loop;
  if replace(p_was ->> 'status', 'on', 'normal') is distinct from replace(p_now ->> 'status', 'on', 'normal') then
    ks := ks || 'status'::text; w := w || jsonb_build_object('status', p_was ->> 'status'); n := n || jsonb_build_object('status', p_now ->> 'status');
  end if;
  nm := p_now ->> 'place' is not null
        and lower(regexp_replace(coalesce(p_was ->> 'place', ''), '\s+', '', 'g')) <> lower(regexp_replace(p_now ->> 'place', '\s+', '', 'g'));
  pm := _pin_moved(p_was ->> 'pin', p_now ->> 'pin');
  if nm or pm then
    ks := ks || 'place'::text;
    if nm then w := w || jsonb_build_object('place', p_was ->> 'place', 'place_ar', p_was ->> 'place_ar'); end if;
    n := n || jsonb_build_object('place', p_now ->> 'place', 'place_ar', p_now ->> 'place_ar') || case when pm then '{"pin":true}'::jsonb else '{}'::jsonb end;
  end if;
  if cardinality(ks) = 0 then return null; end if;
  return jsonb_build_object('keys', to_jsonb(ks), 'was', jsonb_strip_nulls(w), 'now', jsonb_strip_nulls(n));
end $$;
revoke all on function public._sess_news_diff(jsonb, jsonb) from public, anon, authenticated;

-- ── 4. One change written down, and its line in Updates ─────────────────────────────────────────────────────────────
-- p_why: only the reason of a session already called off changed: the unread lines take the new one.
-- A line's args: [session's name, reason, what was true before the first change it tells of]; the third is never shown and
-- finds a change undone. 'chg-many' keeps them per session as an object in its fourth.
create or replace function public._session_news_put(p_id text, p_was jsonb, p_now jsonb, p_why boolean default false)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare
  s sessions%rowtype; df jsonb; v_key text; v_tag text := left('chg-' || p_id, 64); v_name text; v_why text; v_chg text; v_ron text := 'rideon';
  v_today text := to_char(_ksa_today(), 'YYYY-MM-DD'); v_far text := to_char(_ksa_today() + 7, 'YYYY-MM-DD');
  v_st timestamptz; v_h int; v_all text[]; v_live text[]; v_aud text[]; v_undone text[]; v_many text[] := '{}'; v_kind text;
  -- 'on' and no status are the same ride when a change is undone
  v_w jsonb := case when p_was ->> 'status' = 'on' then p_was || '{"status":"normal"}' else p_was end;
  v_n jsonb := case when p_now ->> 'status' = 'on' then p_now || '{"status":"normal"}' else p_now end;
begin
  select * into s from sessions where id = p_id;
  if not found or s.status = 'deleted' or coalesce(s.draft, false) or left(s.session_date, 10) < v_today then return; end if;
  df := _sess_news_diff(p_was, p_now);
  -- the change itself, by itself: whatever happens to the lines below, the pop-up and "Not seen" have it
  if df is not null then
    begin
      insert into session_news_log (session_id, was, now)
      select p_id, jsonb_object_agg(e.key, e.value) filter (where df -> 'keys' ? e.key or (df -> 'keys' ? 'place' and e.key in ('place_ar', 'pin'))), df -> 'now'
        from jsonb_each(p_was) e;
    exception when others then
      raise warning 'session news of % not written down: %', p_id, sqlerrm;
    end;
  end if;

  begin
    -- one save at a time writes lines: two that share riders would lock their rows in another order and one would lose its lines
    perform pg_advisory_xact_lock(hashtext('session_news_put'));
    delete from session_news_log where at < now() - interval '60 days';
    delete from session_news_seen where at < now() - interval '60 days';
    v_kind := coalesce(s.ride_kind, case when s.event_kind = 'community' then 'saturday' else 'jcc' end);
    v_name := coalesce(nullif(btrim(s.title), ''), 'kind:' || v_kind);
    v_chg := _updates_key('change', p_id); -- a session with no bike is not a ride
    select coalesce(array_agg(distinct q.customer_id), '{}'), coalesce(array_agg(distinct q.customer_id) filter (where q.status in ('waiting', 'waitlist')), '{}')
      into v_all, v_live from queue_entries q where q.session_id = p_id and q.customer_id is not null;
    if cardinality(v_all) = 0 then return; end if;
    v_why := case when p_now ->> 'status' = 'cancelled' and s.off_reason is not null and s.off_reason <> 'other' then 'kind:off_' || s.off_reason end;

    -- undone while unread: the line goes, and so does its part of a line that stands for several. Not "Called off" for a rider whose
    -- booking stays cancelled though the session is open again: theirs says what is still true.
    with gone as (delete from push_outbox o where o.customer_id = any(v_all) and o.tag = v_tag and o.read_at is null and o.args[3] = v_n::text
                    and not (o.key like 'rideon%' and p_now ->> 'status' = 'on')
                    and (o.key not like 'calloff%' or o.customer_id = any(v_live)) returning o.customer_id)
    select coalesce(array_agg(customer_id), '{}') into v_undone from gone;
    if p_was ->> 'status' = 'cancelled' and p_now ->> 'status' <> 'cancelled' then
      update push_outbox o set key = 'calloff:bk', title = left(t.title, 120), body = left(t.body, 300), args = array[v_name, '', x.args[3]]
        from push_outbox x cross join lateral _push_text(x.customer_id, 'calloff:bk', array[_push_sess_name(x.customer_id, s.title, v_kind)]) t
       where x.customer_id = any(v_all) and x.customer_id <> all(v_live) and x.tag = v_tag and x.read_at is null and x.key like 'calloff%'
         and o.customer_id = x.customer_id and o.tag = x.tag;
    end if;
    with gone as (update push_outbox o set args = array['', '', '', (o.args[4]::jsonb - p_id)::text]
                   where o.customer_id = any(v_all) and o.tag = 'chg-many' and o.read_at is null
                     and case when o.tag = 'chg-many' then o.args[4]::jsonb -> p_id = v_n end returning o.customer_id)
    select v_undone || coalesce(array_agg(customer_id), '{}') into v_undone from gone;
    delete from push_outbox o where o.customer_id = any(v_all) and o.tag = 'chg-many' and o.read_at is null and o.args[4] = '{}';

    v_key := case
      when p_why then 'calloff'
      when p_now ->> 'status' = 'cancelled' and p_was ->> 'status' <> 'cancelled' then 'calloff'
      when p_now ->> 'status' = 'cancelled' then null                                      -- a detail of a ride that is off
      when p_was ->> 'status' = 'cancelled' and v_n ->> 'status' = 'normal' and df -> 'keys' = '["status"]' then 'back' -- on again, and nothing else is new
      when df -> 'keys' ? 'date' then 'newdate'
      when p_now ->> 'status' = 'on' and coalesce(df -> 'keys', '["status"]') = '["status"]' and p_was ->> 'status' <> 'on' then 'rideon' -- said by staff, also after "moved"
      when df is not null and (left(s.session_date, 10) <= v_far or p_was ->> 'status' = 'cancelled') then v_chg end;
    if v_key is null then return; end if;
    -- a list staff have not published: no line that only the approved would get
    if v_key = 'rideon' and coalesce(s.needs_approval, false) and coalesce(s.hide_queue, false) then return; end if;
    if v_key = 'calloff' and v_why is not null then v_key := 'calloff:why'; end if;
    if v_key = 'rideon' and left(s.session_date, 10) = v_today then
      select w.starts_at into v_st from _session_window(s) w;
      v_h := extract(hour from v_st at time zone 'Asia/Riyadh');
      v_key := case when v_h >= 17 or v_h < 5 then 'rideon:n' else 'rideon:d' end;
    end if;

    select coalesce(array_agg(distinct q.customer_id), '{}') into v_aud from queue_entries q
     where q.session_id = p_id and q.customer_id is not null and coalesce(q.approval, '') <> 'rejected'
       and case when v_key like 'rideon%' then q.status = 'waiting' and coalesce(q.approval, 'approved') = 'approved'
                else q.status in ('waiting', 'waitlist') or (p_why and q.status = 'cancelled') end
       and case when p_why then exists (select 1 from push_outbox o where o.customer_id = q.customer_id and o.tag = v_tag and o.read_at is null and o.key like 'calloff%')
                when v_key like 'rideon%' then true
                when q.customer_id = any(v_undone) then false
                -- the ride is on again: said to those who had read that it was off
                when v_key = 'back' then exists (select 1 from push_outbox o where o.customer_id = q.customer_id
                       and ((o.tag = v_tag and o.key like 'calloff%') or starts_with(o.tag, left('sat-cancel-' || p_id || '-20', 64))))
                else true end;
    if v_key like 'rideon%' then v_ron := v_key; elsif v_key = 'back' then v_key := 'rideon'; end if;
    if cardinality(v_aud) = 0 then return; end if;

    -- several sessions changed for one account and none of it read yet: one line for all of them. Not where this session's own unread
    -- line says something else (called off, a new date): that one is put right below.
    if v_key = v_chg then
      select coalesce(array_agg(x.customer_id), '{}') into v_many
        from (select o.customer_id from push_outbox o
               where o.customer_id = any(v_aud) and o.read_at is null and o.tag <> v_tag
                 and (o.tag = 'chg-many' or (o.tag like 'chg-%' and o.key in ('change', 'change_s') and o.args[3] is not null))
                 and not exists (select 1 from push_outbox y where y.customer_id = o.customer_id and y.tag = v_tag and y.read_at is null and y.key not in ('change', 'change_s'))
               group by o.customer_id
              having bool_or(o.tag = 'chg-many') or count(*) >= 2) x;
      if cardinality(v_many) > 0 then
        with old as (
          delete from push_outbox o where o.customer_id = any(v_many) and o.read_at is null and o.tag <> 'chg-many'
             and o.tag like 'chg-%' and o.key in ('change', 'change_s') and o.args[3] is not null
          returning o.customer_id, substr(o.tag, 5) as sid, o.args[3] as st),
        mine as (select c.id as customer_id,
                        jsonb_build_object(p_id, v_w) || coalesce((select jsonb_object_agg(old.sid, old.st::jsonb) from old where old.customer_id = c.id), '{}'::jsonb) as st
                   from unnest(v_many) c(id))
        insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
        select m.customer_id, 'chg-many', left(t.title, 120), left(t.body, 300), '/my-bookings', 'rides', 'changes', array['', '', '', m.st::text]
          from mine m cross join lateral _push_text(m.customer_id, 'changes', '{}') t
        on conflict (customer_id, tag) do update
           set title = excluded.title, body = excluded.body, lang = excluded.lang, sent_at = excluded.sent_at, result = excluded.result,
               args = case when push_outbox.read_at is null then array['', '', '', (excluded.args[4]::jsonb || push_outbox.args[4]::jsonb)::text] else excluded.args end,
               created_at = now(), read_at = null;
        v_aud := array(select x from unnest(v_aud) x where x <> all(v_many));
      end if;
    end if;

    -- The words come from what this rider last knew: where an unread line stands, all that differs since it was first written (a new
    -- date and then a new time is a new date; a date moved away and back with another time is a change).
    insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
    select a.id, v_tag, left(t.title, 120), left(t.body, 300), '/my-bookings', 'rides', k.key, array[v_name, coalesce(v_why, ''), v_w::text]
      from unnest(v_aud) a(id)
      left join push_outbox u on u.customer_id = a.id and u.tag = v_tag and u.read_at is null and u.args[3] is not null
      cross join lateral (select case when v_key not like 'calloff%' and u.args[3] is not null then _sess_news_diff(u.args[3]::jsonb, v_n) end as j) d
      cross join lateral (select case
          when d.j is null then v_key
          when d.j -> 'keys' ? 'date' then 'newdate'
          when d.j -> 'keys' = '["status"]' and v_n ->> 'status' = 'normal' then v_ron
          else v_chg end as key) k
      cross join lateral _push_text(a.id, k.key, array[
        _push_sess_name(a.id, s.title, v_kind),
        case when v_why is not null then (_push_text(a.id, v_why, '{}')).title else '' end]) t
    on conflict (customer_id, tag) do update
       set title = excluded.title, body = excluded.body, lang = excluded.lang, sent_at = excluded.sent_at, result = excluded.result, key = excluded.key,
           args = array[excluded.args[1], excluded.args[2],
                        case when push_outbox.read_at is null then coalesce(push_outbox.args[3], excluded.args[3]) else excluded.args[3] end],
           created_at = now(), read_at = null;
  exception when others then
    raise warning 'session news of %: no lines written: %', p_id, sqlerrm;
  end;
end $$;
revoke all on function public._session_news_put(text, jsonb, jsonb, boolean) from public, anon, authenticated;

-- A session staff moved to another date (another id): the line of the old id goes along, then the new date is news.
create or replace function public._session_news_moved(p_from text, p_to text, p_was jsonb)
returns void
language plpgsql security definer set search_path to 'public'
as $$
declare s sessions%rowtype;
begin
  begin -- apart from the news itself, which is written down whatever happens here
  perform pg_advisory_xact_lock(hashtext('session_news_put'));
  update push_outbox o set tag = left('chg-' || p_to, 64)
   where o.customer_id in (select q.customer_id from queue_entries q where q.session_id = p_to) and o.tag = left('chg-' || p_from, 64)
     and not exists (select 1 from push_outbox x where x.customer_id = o.customer_id and x.tag = left('chg-' || p_to, 64));
  update push_outbox o set args = array[o.args[1], '', '', ((o.args[4]::jsonb - p_from) || jsonb_build_object(p_to, o.args[4]::jsonb -> p_from))::text]
   where o.customer_id in (select q.customer_id from queue_entries q where q.session_id = p_to) and o.tag = 'chg-many' and o.read_at is null
     and case when o.tag = 'chg-many' then o.args[4]::jsonb ? p_from end;
  exception when others then
    raise warning 'session news of %: its lines stay with the old date: %', p_to, sqlerrm;
  end;
  select * into s from sessions where id = p_to;
  perform _session_news_put(p_to, p_was, _sess_news_state(s));
exception when others then
  null; -- a move is never refused for a message
end $$;
revoke all on function public._session_news_moved(text, text, jsonb) from public, anon, authenticated;

-- What a session's save tells its riders. Before this file: one line per minute for a time, a pin or a status, up to 7 days ahead.
create or replace function public._session_change_push()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare w jsonb; n jsonb;
begin
  begin
    w := _sess_news_state(old); n := _sess_news_state(new);
    if w is distinct from n then
      perform _session_news_put(new.id, w, n);
    elsif new.off_reason is distinct from old.off_reason and n ->> 'status' = 'cancelled' then
      perform _session_news_put(new.id, w, n, true);
    end if;
  exception when others then
    null; -- a staff edit is never refused for a notification
  end;
  return null;
end $$;
drop trigger if exists session_change_push on public.sessions;
create trigger session_change_push
  after update of bike_slots, meet_url, meet_lat, meet_lng, meet_name, meet_name_ar, location, ride_status, cancelled_at, session_date, off_reason
  on public.sessions for each row
  when (old.* is distinct from new.*)
  execute function public._session_change_push();

-- The reason belongs to a session that is off; "On as planned" to the night it was said of, not to its copy.
create or replace function public._sess_off_reason()
returns trigger
language plpgsql set search_path to 'public'
as $$
begin
  if new.cancelled_at is null and new.ride_status is distinct from 'cancelled' then new.off_reason := null; end if;
  if tg_op = 'INSERT' and new.ride_status = 'on' then new.ride_status := null; end if;
  return new;
end $$;
revoke all on function public._sess_off_reason() from public, anon, authenticated;
drop trigger if exists sessions_off_reason on public.sessions;
create trigger sessions_off_reason before insert or update of off_reason, cancelled_at, ride_status on public.sessions
  for each row execute function public._sess_off_reason();

-- What came before a booking is not its rider's news, and the server says when that was (a phone's clock may be wrong): a new
-- booking, or one moved to another session, writes its moment as "read up to here". Not where the account already had a live
-- booking on that session (its news stays), and not while staff_move_session moves the whole session (mm.news_move).
create or replace function public._news_seat_mark(p_customer text, p_session text)
returns void
language sql security definer set search_path to 'public'
as $$
  insert into session_news_seen (customer_id, session_id, at)
  select c.id, s.id, clock_timestamp() from customers c, sessions s where c.id = p_customer and s.id = p_session
  on conflict (customer_id, session_id) do update set at = excluded.at;
  update push_outbox set read_at = now() where customer_id = p_customer and tag = left('chg-' || p_session, 64) and read_at is null; -- of an earlier booking
$$;
revoke all on function public._news_seat_mark(text, text) from public, anon, authenticated;

-- New bookings, a statement at a time: a party written at once does not hide itself, and an upsert of a row that exists is not new.
create or replace function public._news_seat_new()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  begin
    perform _news_seat_mark(x.customer_id, x.session_id)
       from (select distinct n.customer_id, n.session_id from new_seats n where n.customer_id is not null and n.status in ('waiting', 'waitlist')) x
      where not exists (select 1 from queue_entries q where q.session_id = x.session_id and q.customer_id = x.customer_id
                           and q.status in ('waiting', 'waitlist') and not exists (select 1 from new_seats m where m.id = q.id));
  exception when others then
    null; -- a booking is never refused for a message
  end;
  return null;
end $$;
revoke all on function public._news_seat_new() from public, anon, authenticated;
drop trigger if exists queue_entries_news_new on public.queue_entries;
create trigger queue_entries_news_new after insert on public.queue_entries referencing new table as new_seats
  for each statement execute function public._news_seat_new();

-- Moved, before the row: of a party moved in one statement the first one finds nobody there, the next ones find it. A cancelled booking
-- staff restore on the same session: "Your booking was cancelled" goes while it is unread.
create or replace function public._news_seat_moved()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  begin
    if new.customer_id is null then return new; end if;
    if old.session_id is not distinct from new.session_id then
      delete from push_outbox where customer_id = new.customer_id and tag = left('chg-' || new.session_id, 64) and key = 'calloff:bk' and read_at is null;
    elsif coalesce(current_setting('mm.news_move', true), '') <> '1' and new.status in ('waiting', 'waitlist')
       and not exists (select 1 from queue_entries q where q.session_id = new.session_id and q.customer_id = new.customer_id
                          and q.id <> new.id and q.status in ('waiting', 'waitlist')) then
      perform _news_seat_mark(new.customer_id, new.session_id);
    end if;
  exception when others then
    null;
  end;
  return new;
end $$;
revoke all on function public._news_seat_moved() from public, anon, authenticated;
drop trigger if exists queue_entries_news_moved on public.queue_entries;
create trigger queue_entries_news_moved before update of session_id, status on public.queue_entries for each row
  when (old.session_id is distinct from new.session_id or (old.status = 'cancelled' and new.status in ('waiting', 'waitlist')))
  execute function public._news_seat_moved();

-- ── 5. Who has not read what changed ────────────────────────────────────────────────────────────────────────────────
-- One row per rider (the account, or 'b:<booking>' for a booking without one) and session. p_customer null: every rider of p_sids.
-- again: the session was called off and is open again, but every booking the rider had on it stays cancelled: off true, was / now
-- the status only, at the moment it was called off.
create or replace function public._session_news_rows(p_customer text, p_sids text[])
returns table (session_id text, who text, was jsonb, now jsonb, off boolean, reason text, at timestamptz, again boolean)
language sql stable security definer set search_path to 'public'
as $$
  with qe as (
    select q.session_id as sid, coalesce(q.customer_id, 'b:' || q.id) as w, q.status in ('waiting', 'waitlist') as live,
           coalesce(_ts_safe(q.registered_at), '-infinity'::timestamptz) as since
      from queue_entries q join sessions s on s.id = q.session_id
     where (p_customer is null or q.customer_id = p_customer) and (p_sids is null or q.session_id = any(p_sids))
       and (p_customer is not null or p_sids is not null) and s.status <> 'deleted' and coalesce(q.approval, '') <> 'rejected'
       and (q.status in ('waiting', 'waitlist') or (q.status = 'cancelled' and q.cancelled_by = 'staff' and q.cancel_reason = 'session_cancelled'))),
  bk as (select qe.sid, qe.w, bool_or(qe.live) as live, coalesce(min(qe.since) filter (where qe.live), min(qe.since)) as since from qe group by 1, 2),
  lg as (
    -- the oldest value of each key since then: aggregated newest first, the last one kept. session_news_seen has the server's moment
    -- (booked, moved here, or read); registered_at is the phone's, for bookings without one
    select b.sid, b.w, b.live, max(l.at) as at, max(l.at) filter (where l.now ->> 'status' = 'cancelled') as off_at,
           jsonb_object_agg(e.key, e.value order by l.at desc, l.id desc) as base
      from bk b
      left join session_news_seen n on n.customer_id = b.w and n.session_id = b.sid
      join session_news_log l on l.session_id = b.sid and l.at > coalesce(n.at, b.since)
      cross join lateral jsonb_each(l.was) e
     group by 1, 2, 3),
  st as (select s.id, s.session_date, s.off_reason, _sess_news_state(s) as j from sessions s where s.id in (select lg.sid from lg))
  select lg.sid, lg.w, d.j -> 'was', d.j -> 'now', g.again or st.j ->> 'status' = 'cancelled',
         case when st.j ->> 'status' = 'cancelled' then st.off_reason end, m.at, g.again
    from lg join st on st.id = lg.sid
    cross join lateral (select not lg.live and st.j ->> 'status' <> 'cancelled' as again) g
    cross join lateral (select case when g.again then lg.off_at else lg.at end as at) m
    cross join lateral (select case when not g.again then _sess_news_diff(st.j || lg.base, st.j)
                                    when lg.off_at is not null then jsonb_build_object('was', jsonb_build_object('status', coalesce(nullif(lg.base ->> 'status', 'cancelled'), 'normal')),
                                                                                       'now', '{"status":"cancelled"}'::jsonb) end as j) d
   where d.j is not null and (left(st.session_date, 10) >= to_char(_ksa_today(), 'YYYY-MM-DD') or m.at > now() - interval '3 days')
$$;
revoke all on function public._session_news_rows(text, text[]) from public, anon, authenticated;

create or replace function public.customer_session_news(p_id text, p_token text)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object('session_id', r.session_id, 'was', r.was, 'now', r.now, 'off', r.off, 'again', r.again, 'reason', r.reason, 'at', r.at)
                     order by s.session_date, r.session_id)
      from _session_news_rows(p_id, null) r join sessions s on s.id = r.session_id), '[]'::jsonb));
end $$;

-- Read, up to p_at (the newest `at` the rider was shown; now when it is not given): a change made while the pop-up stood open
-- still comes. Only sessions the account has a booking on.
create or replace function public.customer_session_news_seen(p_id text, p_token text, p_session_ids text[], p_at timestamptz default null)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_ids text[];
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_session_ids is null or cardinality(p_session_ids) not between 1 and 50 then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  select array_agg(distinct q.session_id) into v_ids from queue_entries q
   where q.customer_id = p_id and q.session_id = any(p_session_ids) and exists (select 1 from sessions s where s.id = q.session_id);
  if v_ids is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  insert into session_news_seen (customer_id, session_id, at)
  select p_id, x, least(coalesce(p_at, clock_timestamp()), clock_timestamp()) from unnest(v_ids) x
  on conflict (customer_id, session_id) do update set at = greatest(session_news_seen.at, excluded.at);
  -- their lines in Updates: this file's, the older ones of a minute each, and staff's own words on a Saturday ride
  update push_outbox o set read_at = now()
   where o.customer_id = p_id and o.read_at is null and exists (select 1 from unnest(v_ids) x
           where o.tag = left('chg-' || x, 64) or o.tag ~ ('^(chg|sat-cancel|sat-move)-' || regexp_replace(x, '([^A-Za-z0-9_-])', '\\\1', 'g') || '-\d{12}$'));
  update push_outbox o set args = array['', '', '', (o.args[4]::jsonb - v_ids)::text], -- a line for several sessions is read once all of them are
         read_at = case when o.args[4]::jsonb - v_ids = '{}'::jsonb then now() end
   where o.customer_id = p_id and o.read_at is null and o.tag = 'chg-many';
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.staff_session_news_left(p_session_ids text[])
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $$
begin
  if not is_staff() or not (_staff_mod('queue', false) or _staff_mod('sessions', false)) then raise exception 'STAFF_ONLY' using errcode = '42501'; end if;
  if p_session_ids is null or cardinality(p_session_ids) > 200 then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  return jsonb_build_object('ok', true, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object('session_id', x.sid, 'booking_ids', x.ids) order by x.sid) from (
      select r.session_id as sid, jsonb_agg(q.id order by q.queue_num nulls last, q.id) as ids
        from _session_news_rows(null, p_session_ids) r
        join queue_entries q on q.session_id = r.session_id and coalesce(q.customer_id, 'b:' || q.id) = r.who
                            and coalesce(q.approval, '') <> 'rejected'
                            and (q.status in ('waiting', 'waitlist') or (r.off and q.status = 'cancelled' and q.cancelled_by = 'staff' and q.cancel_reason = 'session_cancelled'))
       group by 1) x), '[]'::jsonb));
end $$;

-- ── 6. When will you come ───────────────────────────────────────────────────────────────────────────────────────────
create or replace function public._come_guard()
returns trigger
language plpgsql set search_path to 'public'
as $$
begin
  -- a device that is not staff's writes it through booking_come_time only (as _coming_guard)
  if current_user in ('anon', 'authenticated') and not coalesce((select is_staff()), false) then
    if tg_op = 'INSERT' then new.come_time := null; else new.come_time := old.come_time; end if;
  end if;
  if tg_op = 'UPDATE' and (new.session_id is distinct from old.session_id
       or (new.status in ('cancelled', 'waitlist') and old.status is distinct from new.status)) then
    new.come_time := null;
  end if;
  return new;
end $$;
revoke all on function public._come_guard() from public, anon, authenticated;
drop trigger if exists queue_entries_come_guard on public.queue_entries;
create trigger queue_entries_come_guard before insert or update of come_time, session_id, status on public.queue_entries
  for each row execute function public._come_guard();

-- The last time a rider may choose on that night.
create or replace function public._come_last(s public.sessions)
returns timestamptz
language plpgsql stable security definer set search_path to 'public'
as $$
declare v text; st timestamptz; en timestamptz; d timestamp; t timestamptz;
begin
  select w.starts_at, w.ends_at into st, en from _session_window(s) w;
  d := left(s.session_date, 10)::timestamp;
  select o.items ->> 'come_last' into v from staff_options o where o.key = 'biz';
  if coalesce(v, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then v := '21:45'; end if;
  t := (d + v::time) at time zone 'Asia/Riyadh';
  if t <= st then t := least(st + interval '45 minutes', greatest(en, st), (d + time '23:45') at time zone 'Asia/Riyadh'); end if;
  return t;
end $$;
revoke all on function public._come_last(public.sessions) from public, anon, authenticated;

create or replace function public.booking_come_time(p_id text, p_token text, p_entry_id text, p_time text)
returns jsonb
language plpgsql volatile security definer set search_path to 'public'
as $$
declare v_sid text; s sessions%rowtype; v_go timestamptz; v_st timestamptz; v_at timestamptz; v_n int; v_c timestamptz;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then return jsonb_build_object('ok', false, 'error', 'denied'); end if;
  if p_time is not null and p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  select q.session_id into v_sid from queue_entries q
   where q.id = p_entry_id and q.customer_id = p_id and q.status = 'waiting' and coalesce(q.approval, 'approved') = 'approved';
  if v_sid is null then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  select * into s from sessions where id = v_sid;
  if not found or s.status = 'deleted' or s.cancelled_at is not null or s.ride_status is not distinct from 'cancelled' then
    return jsonb_build_object('ok', false, 'error', 'gone');
  end if;
  if _session_kind(v_sid) <> 'jcc' then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  begin
    v_go := _sess_turn_up(s);
    select w.starts_at into v_st from _session_window(s) w;
    if p_time is not null then v_at := (left(s.session_date, 10)::timestamp + p_time::time) at time zone 'Asia/Riyadh'; end if;
    if v_go is null or v_st is null or (v_at is not null and (v_at < v_go or v_at > _come_last(s))) then
      return jsonb_build_object('ok', false, 'error', 'bad');
    end if;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end;
  if (v_at is not null and v_at < now()) or (v_at is null and now() > _come_last(s)) then return jsonb_build_object('ok', false, 'error', 'late'); end if;
  update queue_entries q
     set come_time = p_time,
         coming_at = case when p_time is null or q.coming_at >= v_st - interval '48 hours' then q.coming_at else now() end
   where q.session_id = v_sid and q.customer_id = p_id and q.status = 'waiting' and coalesce(q.approval, 'approved') = 'approved';
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  select min(q.coming_at) into v_c from queue_entries q where q.session_id = v_sid and q.customer_id = p_id and q.status = 'waiting';
  return jsonb_build_object('ok', true, 'come_time', p_time, 'coming_at', v_c, 'n', v_n);
end $$;

-- ── 7. The answer to a request ──────────────────────────────────────────────────────────────────────────────────────
-- One line per account and session for a yes and one for a no. p_again: an answer given a second time is new again.
create or replace function public._answer_line(p_customer text, p_tag text, p_key text, p_title text, p_kind text, p_url text, p_again boolean)
returns void
language sql security definer set search_path to 'public'
as $$
  insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)
  select p_customer, left(p_tag, 64), left(t.title, 120), left(t.body, 300), p_url, 'rides', p_key,
         case when p_kind is null then '{}'::text[] else array[coalesce(nullif(btrim(p_title), ''), 'kind:' || p_kind)] end
    from _push_text(p_customer, p_key, case when p_kind is null then '{}'::text[] else array[_push_sess_name(p_customer, p_title, p_kind)] end) t
  on conflict (customer_id, tag) do update
     set title = excluded.title, body = excluded.body, lang = excluded.lang, key = excluded.key, args = excluded.args,
         sent_at = excluded.sent_at, result = excluded.result, created_at = now(), read_at = null
   where p_again
$$;
revoke all on function public._answer_line(text, text, text, text, text, text, boolean) from public, anon, authenticated;

create or replace function public._updates_answer()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare s sessions%rowtype; o text := coalesce(old.approval, 'pending'); n text := coalesce(new.approval, 'pending');
begin
  begin
    if o = n or new.customer_id is null then return null; end if;
    select * into s from sessions where id = new.session_id;
    if not found or not coalesce(s.needs_approval, false) or coalesce(s.event_kind, '') <> 'community' then return null; end if;
    -- a verdict taken back while unread: its line goes, unless another rider of the account keeps it true
    delete from push_outbox x where x.customer_id = new.customer_id and x.read_at is null
       and x.tag = left(case o when 'approved' then 'appr-' when 'rejected' then 'apprno-' end || new.session_id, 64)
       and not exists (select 1 from queue_entries q where q.session_id = new.session_id and q.customer_id = new.customer_id and q.id <> new.id and q.approval = o);
    if s.hide_queue or s.status = 'deleted' or s.cancelled_at is not null or s.ride_status is not distinct from 'cancelled'
       or left(s.session_date, 10) < to_char(_ksa_today(), 'YYYY-MM-DD') then return null; end if;
    if n = 'approved' and new.status = 'waiting' and old.status <> 'waitlist' then -- off the waitlist has its own line (_updates_wl_in)
      perform _answer_line(new.customer_id, 'appr-' || s.id, 'appr', s.title, coalesce(s.ride_kind, 'saturday'), '/my-bookings', true);
    elsif n = 'rejected' then
      perform _answer_line(new.customer_id, 'apprno-' || s.id, 'apprno', s.title, coalesce(s.ride_kind, 'saturday'), '/my-bookings', true);
    end if;
  exception when others then
    null; -- a decision is never refused for a message
  end;
  return null;
end $$;
revoke all on function public._updates_answer() from public, anon, authenticated;
drop trigger if exists queue_entries_answer on public.queue_entries;
create trigger queue_entries_answer after update of approval on public.queue_entries for each row
  when (old.approval is distinct from new.approval) execute function public._updates_answer();

-- Publish: every answer given so far, once.
create or replace function public._updates_published()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  begin
    if not coalesce(new.needs_approval, false) or coalesce(new.event_kind, '') <> 'community' or new.status = 'deleted' or new.cancelled_at is not null
       or new.ride_status is not distinct from 'cancelled' or left(new.session_date, 10) < to_char(_ksa_today(), 'YYYY-MM-DD') then return null; end if;
    perform _answer_line(x.customer_id, x.k || '-' || new.id, x.k, new.title, coalesce(new.ride_kind, 'saturday'), '/my-bookings', false)
       from (select distinct q.customer_id, case when q.approval = 'approved' then 'appr' else 'apprno' end as k from queue_entries q
              where q.session_id = new.id and q.customer_id is not null
                and ((q.approval = 'approved' and q.status = 'waiting') or (q.approval = 'rejected' and q.status = 'cancelled' and q.cancelled_by = 'staff'))) x;
  exception when others then
    null;
  end;
  return null;
end $$;
revoke all on function public._updates_published() from public, anon, authenticated;
drop trigger if exists sessions_answers_out on public.sessions;
create trigger sessions_answers_out after update of hide_queue on public.sessions for each row
  when (old.hide_queue and not new.hide_queue) execute function public._updates_published();

-- A Community application: p_yes null takes an unread "not this time" back (staff put it back to pending).
create or replace function public._updates_application(p_customer text, p_app uuid, p_yes boolean)
returns void
language plpgsql security definer set search_path to 'public'
as $$
begin
  if p_customer is null then return; end if;
  delete from push_outbox where customer_id = p_customer and tag = 'comm-' || p_app and read_at is null;
  if p_yes is not null then
    perform _answer_line(p_customer, 'comm-' || p_app, case when p_yes then 'commyes' else 'commno' end, null, null, '/members', true);
  end if;
exception when others then
  null;
end $$;
revoke all on function public._updates_application(text, uuid, boolean) from public, anon, authenticated;

-- ── 8. Small changes to functions that are live ─────────────────────────────────────────────────────────────────────
do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public.staff_move_session(text,text,text,boolean)', 'mm.news_move',
     $a$  update queue_entries set session_id = v_to, session_date = to_char(d, 'YYYY-MM-DD'), session_day = v_day where session_id = p_from;$a$,
     $b$  perform set_config('mm.news_move', '1', true);   -- the bookings stay on the same session (20261227145000)
  update queue_entries set session_id = v_to, session_date = to_char(d, 'YYYY-MM-DD'), session_day = v_day where session_id = p_from;
  perform set_config('mm.news_move', '', true);$b$),
    ('public.staff_move_session(text,text,text,boolean)', '_session_news_moved',
     $a$  delete from sessions where id = p_from;
  return jsonb_build_object('ok', true, 'id', v_to, 'day', v_day);$a$,
     $b$  perform _session_news_moved(p_from, v_to, _sess_news_state(s));   -- the riders hear of the new date (20261227145000)
  delete from sessions where id = p_from;
  return jsonb_build_object('ok', true, 'id', v_to, 'day', v_day);$b$),
    ('public.staff_sat_notice(text,text,text,text,text)', 'calloff',
     $a$  insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)$a$,
     $b$  -- staff's own words take the place of the line the cancel or the move wrote (20261227145000)
  delete from push_outbox o where o.customer_id in (select q.customer_id from queue_entries q where q.session_id = p_id)
     and o.tag = left('chg-' || p_id, 64) and o.read_at is null
     and case when p_kind = 'cancel' then o.key like 'calloff%' else o.key = 'newdate' end;
  insert into push_outbox (customer_id, tag, title, body, url, cat, key, args)$b$),
    ('public.staff_sat_next_draft()', 'off_reason',
     $a$    'series_id', null, 'moved_from', null,$a$,
     $b$    'series_id', null, 'moved_from', null, 'off_reason', null, 'wl_closed_at', null,$b$),
    ('public.staff_community_approve(uuid,text,boolean)', '_updates_application',
     $a$  return jsonb_build_object('ok', true, 'existing', v_pwd is null,$a$,
     $b$  perform _updates_application(v_id, a.id, true);   -- a line in Updates (20261227145000)
  return jsonb_build_object('ok', true, 'existing', v_pwd is null,$b$),
    ('public.staff_community_decide(uuid,text,text)', '_updates_application',
     $a$  return jsonb_build_object('ok', true, 'status', p_status);$a$,
     $b$  perform _updates_application(a.customer_id, a.id, case when p_status = 'rejected' then false end);   -- a line in Updates (20261227145000)
  return jsonb_build_object('ok', true, 'status', p_status);$b$),
    ('public.staff_set_biz(jsonb)', 'ask_min',
     $a$'addr','hours','vat_no'];$a$,
     $b$'addr','hours','vat_no','ask_min','come_last','saved_riders'];$b$),
    ('public._pii_min_rpcs()', 'staff_session_news_left',
     $a$'staff_wl_freed',$a$,
     $b$'staff_wl_freed', 'staff_session_news_left',$b$)
  ) v(fn, mark, a, b) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.mark in d) > 0 then raise notice '% has its change already (%)', p.fn, p.mark; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception '%: the text to change was found % times, not once: %', p.fn, n, left(btrim(p.a), 80); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

-- staff_cancel_session with the reason riders read, as a last argument. The old signature goes in the same transaction: two
-- that both fit a call would make PostgREST refuse it.
do $cancel$
declare d text; r record; o regprocedure := to_regprocedure('public.staff_cancel_session(text,text,text[],text,text)'); x text;
  a1 text := 'p_approval text DEFAULT NULL::text)'; a2 text := $a$         cancel_reason = coalesce(why, cancel_reason), opens_at = null$a$;
begin
  if o is null then raise notice 'staff_cancel_session takes p_off already'; return; end if;
  d := pg_get_functiondef(o);
  foreach x in array array[a1, a2] loop
    if (length(d) - length(replace(d, x, ''))) <> length(x) then raise exception 'staff_cancel_session: not found exactly once: %', btrim(x); end if;
  end loop;
  d := replace(d, a1, 'p_approval text DEFAULT NULL::text, p_off text DEFAULT NULL::text)');
  d := replace(d, a2, $b$         cancel_reason = coalesce(why, cancel_reason), opens_at = null,
         /* why, as riders read it (20261227145000): a word this list does not hold is 'other' */
         off_reason = coalesce(case when p_off in ('wind', 'dust', 'rain', 'heat', 'venue', 'other') then p_off when nullif(btrim(p_off), '') is not null then 'other' end, off_reason)$b$);
  create temp table _xpn_acl on commit drop as
    select coalesce(nullif(g.grantee, 0)::regrole::text, 'public') as who from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) g
     where p.oid = o and g.privilege_type = 'EXECUTE' and g.grantee <> p.proowner;
  execute 'drop function ' || o;
  execute d;
  revoke all on function public.staff_cancel_session(text, text, text[], text, text, text) from public, anon, authenticated, service_role;
  for r in select who from _xpn_acl loop
    execute format('grant execute on function public.staff_cancel_session(text, text, text[], text, text, text) to %s', r.who);
  end loop;
end $cancel$;

revoke all on function public.customer_session_news(text, text) from public, anon, authenticated;
revoke all on function public.customer_session_news_seen(text, text, text[], timestamptz) from public, anon, authenticated;
revoke all on function public.booking_come_time(text, text, text, text) from public, anon, authenticated;
revoke all on function public.staff_session_news_left(text[]) from public, anon, authenticated;
grant execute on function public.customer_session_news(text, text) to anon, authenticated;
grant execute on function public.customer_session_news_seen(text, text, text[], timestamptz) to anon, authenticated;
grant execute on function public.booking_come_time(text, text, text, text) to anon, authenticated;
grant execute on function public.staff_session_news_left(text[]) to authenticated;

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare b record; f text;
begin
  if (select count(*) from _xpn_before) <> 9 then raise exception 'the nine functions were not each found once before the change'; end if;
  for b in select * from _xpn_before loop
    if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = b.fn) <> 1
       or not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = b.fn and p.proowner = b.proowner
                        and p.prosecdef = b.prosecdef and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg
                        and (select array_agg(x::text order by x::text) from unnest(p.proacl) x) is not distinct from
                            (select array_agg(x::text order by x::text) from unnest(nullif(b.acl, '')::aclitem[]) x)) then
      raise exception '% changed its owner, its rights or its attributes', b.fn;
    end if;
  end loop;
  foreach f in array array['_sess_news_state(sessions)', '_pin_moved(text,text)', '_sess_news_diff(jsonb,jsonb)', '_session_news_put(text,jsonb,jsonb,boolean)',
      '_session_news_moved(text,text,jsonb)', '_session_news_rows(text,text[])', '_news_seat_mark(text,text)', '_news_seat_new()', '_news_seat_moved()', '_come_last(sessions)',
      '_answer_line(text,text,text,text,text,text,boolean)', '_updates_answer()', '_updates_published()', '_updates_application(text,uuid,boolean)',
      'customer_session_news(text,text)', 'customer_session_news_seen(text,text,text[],timestamptz)', 'booking_come_time(text,text,text,text)',
      'staff_session_news_left(text[])'] loop
    if not exists (select 1 from pg_proc p where p.oid = ('public.' || f)::regprocedure and p.prosecdef and 'search_path=public' = any(coalesce(p.proconfig, '{}'))) then
      raise exception '% lost SECURITY DEFINER or its search_path', f;
    end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') is distinct from (f ~ '^(customer|booking)_')
       or has_function_privilege('authenticated', 'public.' || f, 'execute') is distinct from (f !~ '^_') then
      raise exception '%: its rights are not as written here', f;
    end if;
  end loop;
  if (select count(*) from pg_trigger where tgname in ('session_change_push', 'sessions_off_reason', 'sessions_answers_out', 'queue_entries_news_moved',
        'queue_entries_news_new', 'queue_entries_come_guard', 'queue_entries_answer') and tgenabled <> 'D') <> 7 then raise exception 'a trigger here is missing or off'; end if;
  if has_table_privilege('anon', 'public.session_news_log', 'select') or has_table_privilege('authenticated', 'public.session_news_seen', 'select')
     or not (select bool_and(relrowsecurity) from pg_class where oid in ('public.session_news_log'::regclass, 'public.session_news_seen'::regclass)) then
    raise exception 'a table here is open';
  end if;
  if not exists (select 1 from pg_class where oid = 'public.desk_queue_entries'::regclass and 'security_barrier=true' = any(reloptions))
     or has_table_privilege('anon', 'public.desk_queue_entries', 'select') then raise exception 'desk_queue_entries lost its barrier or its rights'; end if;
  if exists (select 1 from push_words e where e.lang = 'en' and (e.key like 'kind:off%' or e.key in ('calloff', 'calloff:why', 'calloff:bk', 'newdate', 'changes', 'rideon',
        'rideon:n', 'rideon:d', 'appr', 'apprno', 'commyes', 'commno')) and (select count(*) from push_words w where w.key = e.key) <> 11) then
    raise exception 'a text here is missing in a language';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261227145000', 'xp25_ride_news')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

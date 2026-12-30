-- ============================================================================
-- The full hunt of 2026-12-30: the faults it found in the database. For PROD and STAGING.
--
--  1. The AlUla trip's messages. An approval said "your place is confirmed" while the bank transfer that confirms it was
--     still to come: a rider with something to pay now reads "transfer the amount and upload the receipt" (push_words
--     'appr:pay', used by _updates_answer and _updates_published). The reminder of the evening before asked them to "meet at
--     15:00": it says check-in is tomorrow ('remind:al'), and the one two hours before is not written for the trip, which is
--     whole days (_remind2_tick). The trip's name was missing in five languages and in English in six more ('kind:alula').
--  2. Work points (_wpt_left, customer_work_redeem; new column promo_codes.work_uid). A staff account linked to another
--     rider account gave its hours a second time: a code now remembers the staff account linked when it was made. A later
--     "count from" date (Settings > Business) dropped the old hours and still took off the codes they had paid for. A code
--     used on a waitlist that never gave a place kept its points: they come back once that session is over.
--  3. customer_set_al_race refuses a distance the race itself does not take at the rider's age on the first day (100 and 50
--     KM from 18, 23 KM from 16, 10 and 3 KM from 13: the app's AL_RACES), as the page already did. No birth date on the
--     account: taken, as before. It answers false.
--  4. _pii_min_rpcs: an account that reads first names only (staff.pii_min) may give a W number and an AlUla villa.
--  5. _w_card_guard: a session moved to another day as a whole (staff_move_session) keeps the W numbers staff gave.
--  6. calendar_feed: an AlUla booking carries its check-out day ('out') and stays in the calendar until it.
--  7. _session_window: a Victory Lap with one time alone has its doors and no first heat yet; it counted as over the moment
--     the doors open (bookings, moves and offers refused, and closed two hours later). It is over with its day. Any other
--     session with one time is over at it, as before.
--
-- Every function is changed in place on its live text: each text to change has to be found exactly once, the rest of the
-- function stays as it is, and its owner, rights and attributes are compared before and after.
-- Rows: push_words only (16 languages each of 'appr:pay', 'remind:al', 'kind:alula'). Runs twice without harm.
-- Rollback: supabase/rollbacks/20261230210000_hunt_dec30.sql
-- Check (read only): supabase/checks/hunt-dec30.sql
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare x text;
begin
  foreach x in array array['public._updates_answer()', 'public._updates_published()', 'public._hub_push_tick()',
                           'public._remind2_tick(timestamp with time zone)', 'public._wpt_left(text,date,date)',
                           'public.customer_work_redeem(text,text,integer)', 'public.customer_set_al_race(text,text,text,text)',
                           'public._pii_min_rpcs()', 'public._w_card_guard()', 'public.calendar_feed(text)',
                           'public._session_window(public.sessions)', 'public._safe_date(text)', 'public._ts_safe(text)', 'public._cust_root(text)'] loop
    if to_regprocedure(x) is null then raise exception 'hunt_dec30 needs %', x; end if;
  end loop;
end $pre$;

create temp table _h30_before on commit drop as
select p.oid::regprocedure::text as sig, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg,
       coalesce(p.proacl::text, '') as acl
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('_updates_answer', '_updates_published', '_hub_push_tick', '_remind2_tick', '_wpt_left', 'customer_work_redeem',
                     'customer_set_al_race', '_pii_min_rpcs', '_w_card_guard', 'calendar_feed', '_session_window');

-- ── 1. The words ────────────────────────────────────────────────────────────────────────────────────────────────────
insert into public.push_words (key, lang, title, body) values
  ('appr:pay', 'en', 'You are approved', '{0}: transfer the amount and upload the receipt to confirm your place'),
  ('appr:pay', 'ar', 'تمت الموافقة على طلبك', '{0}: يُرجى تحويل المبلغ ورفع الإيصال لتأكيد مكانك'),
  ('appr:pay', 'fr', 'Votre demande est acceptée', '{0} : virez le montant et envoyez le reçu pour confirmer votre place'),
  ('appr:pay', 'es', 'Tu solicitud está aprobada', '{0}: transfiere el importe y sube el comprobante para confirmar tu plaza'),
  ('appr:pay', 'pt', 'O seu pedido foi aprovado', '{0}: transfira o valor e envie o comprovante para confirmar a sua vaga'),
  ('appr:pay', 'ur', 'آپ کی درخواست منظور ہو گئی', '{0}: اپنی جگہ کی تصدیق کے لیے رقم ٹرانسفر کریں اور رسید اپ لوڈ کریں'),
  ('appr:pay', 'hi', 'आपका अनुरोध मंज़ूर हो गया', '{0}: अपनी जगह पक्की करने के लिए राशि ट्रांसफ़र करें और रसीद अपलोड करें'),
  ('appr:pay', 'tl', 'Aprubado ang request mo', '{0}: i-transfer ang halaga at i-upload ang resibo para makumpirma ang puwesto mo'),
  ('appr:pay', 'ne', 'तपाईंको अनुरोध स्वीकृत भयो', '{0}: आफ्नो ठाउँ पक्का गर्न रकम ट्रान्सफर गरेर रसिद अपलोड गर्नुहोस्'),
  ('appr:pay', 'bn', 'আপনার অনুরোধ অনুমোদিত হয়েছে', '{0}: আপনার জায়গা নিশ্চিত করতে টাকা ট্রান্সফার করে রসিদ আপলোড করুন'),
  ('appr:pay', 'ms', 'Permintaan anda diluluskan', '{0}: pindahkan jumlah itu dan muat naik resit untuk mengesahkan tempat anda'),
  ('appr:pay', 'de', 'Deine Anfrage ist angenommen', '{0}: Überweise den Betrag und lade den Beleg hoch, um deinen Platz zu bestätigen'),
  ('appr:pay', 'id', 'Permintaan Anda disetujui', '{0}: transfer jumlahnya dan unggah bukti untuk mengonfirmasi tempat Anda'),
  ('appr:pay', 'ja', '承認されました', '{0}：枠を確定するには、金額を振り込んで控えをアップロードしてください'),
  ('appr:pay', 'ru', 'Ваша заявка одобрена', '{0}: переведите сумму и загрузите квитанцию, чтобы подтвердить место'),
  ('appr:pay', 'zh', '您的申请已获批准', '{0}：请转账并上传收据以确认您的名额'),

  ('remind:al', 'en', 'Trip tomorrow', '{0}: check-in is tomorrow. The details are on your ticket.'),
  ('remind:al', 'ar', 'رحلتك غدًا', '{0}: تسجيل الوصول غدًا. التفاصيل على تذكرتك.'),
  ('remind:al', 'fr', 'Voyage demain', '{0} : l’arrivée est demain. Les détails sont sur votre billet.'),
  ('remind:al', 'es', 'Viaje mañana', '{0}: llegada mañana. Los detalles están en tu entrada.'),
  ('remind:al', 'pt', 'Viagem amanhã', '{0}: o check-in é amanhã. Os detalhes estão no seu bilhete.'),
  ('remind:al', 'ur', 'کل ٹرپ ہے', '{0}: چیک اِن کل ہے۔ تفصیلات آپ کے ٹکٹ پر ہیں۔'),
  ('remind:al', 'hi', 'कल ट्रिप है', '{0}: चेक-इन कल है। विवरण आपके टिकट पर है।'),
  ('remind:al', 'tl', 'May trip bukas', '{0}: bukas ang check-in. Nasa ticket mo ang mga detalye.'),
  ('remind:al', 'ne', 'भोलि यात्रा छ', '{0}: चेक-इन भोलि हो। विवरण तपाईंको टिकटमा छ।'),
  ('remind:al', 'bn', 'আগামীকাল ট্রিপ', '{0}: চেক-ইন আগামীকাল। বিস্তারিত আপনার টিকিটে আছে।'),
  ('remind:al', 'ms', 'Trip esok', '{0}: daftar masuk esok. Butirannya ada pada tiket anda.'),
  ('remind:al', 'de', 'Morgen ist deine Reise', '{0}: Der Check-in ist morgen. Die Details stehen auf deinem Ticket.'),
  ('remind:al', 'id', 'Besok perjalanan Anda', '{0}: check-in besok. Detailnya ada di tiket Anda.'),
  ('remind:al', 'ja', '明日は旅行です', '{0}：チェックインは明日です。詳細はチケットをご覧ください。'),
  ('remind:al', 'ru', 'Завтра поездка', '{0}: заезд завтра. Подробности в вашем билете.'),
  ('remind:al', 'zh', '明天出发', '{0}：明天入住。详情见您的票。'),

  -- the trip's name as the booking app writes it (evAlName)
  ('kind:alula', 'en', 'AlUla Trail Race Trip', ''),
  ('kind:alula', 'ar', 'رحلة سباق درب العلا', ''),
  ('kind:alula', 'fr', 'Voyage AlUla Trail Race', ''),
  ('kind:alula', 'es', 'Viaje AlUla Trail Race', ''),
  ('kind:alula', 'pt', 'Viagem AlUla Trail Race', ''),
  ('kind:alula', 'ur', 'العلا ٹریل ریس ٹرپ', ''),
  ('kind:alula', 'hi', 'अलउला ट्रेल रेस ट्रिप', ''),
  ('kind:alula', 'tl', 'AlUla Trail Race Trip', ''),
  ('kind:alula', 'ne', 'अलउला ट्रेल रेस यात्रा', ''),
  ('kind:alula', 'bn', 'আলউলা ট্রেইল রেস ট্রিপ', ''),
  ('kind:alula', 'ms', 'Trip AlUla Trail Race', ''),
  ('kind:alula', 'de', 'AlUla-Trail-Race-Reise', ''),
  ('kind:alula', 'id', 'Perjalanan AlUla Trail Race', ''),
  ('kind:alula', 'ja', 'アルウラ・トレイルレース・トリップ', ''),
  ('kind:alula', 'ru', 'Поездка на AlUla Trail Race', ''),
  ('kind:alula', 'zh', '埃尔奥拉越野赛之旅', '')
on conflict (key, lang) do update set title = excluded.title, body = excluded.body
  where (push_words.title, push_words.body) is distinct from (excluded.title, excluded.body);

-- ── 2. Whose hours a code was made with ─────────────────────────────────────────────────────────────────────────────
alter table public.promo_codes add column if not exists work_uid uuid;
comment on column public.promo_codes.work_uid is
  'A work points code (work_hours): the staff account linked to the rider when it was made, so its hours are not given again on another account (20261230210000).';

-- ── 3. The functions, on their live text ────────────────────────────────────────────────────────────────────────────
do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public._updates_answer()',
     $a$      perform _answer_line(new.customer_id, 'appr-' || s.id, 'appr', s.title, coalesce(s.ride_kind, 'saturday'), '/my-bookings', true);$a$,
     $b$      -- the AlUla trip is paid by transfer once approved: said so, and never "confirmed" before it (20261230210000)
      perform _answer_line(new.customer_id, 'appr-' || s.id,
                           case when s.ride_kind = 'alula' and coalesce(new.price, 0) > 0 and not coalesce(new.paid, false) then 'appr:pay' else 'appr' end,
                           s.title, coalesce(s.ride_kind, 'saturday'), '/my-bookings', true);$b$),

    ('public._updates_published()',
     $a$    perform _answer_line(x.customer_id, x.k || '-' || new.id, x.k, new.title, coalesce(new.ride_kind, 'saturday'), '/my-bookings', false)$a$,
     $b$    perform _answer_line(x.customer_id, x.k || '-' || new.id,
                         case when x.k = 'appr' and x.due and new.ride_kind = 'alula' then 'appr:pay' else x.k end,   -- (20261230210000)
                         new.title, coalesce(new.ride_kind, 'saturday'), '/my-bookings', false)$b$),
    ('public._updates_published()',
     $a$       from (select distinct q.customer_id, case when q.approval = 'approved' then 'appr' else 'apprno' end as k from queue_entries q$a$,
     $b$       from (select q.customer_id, case when q.approval = 'approved' then 'appr' else 'apprno' end as k,
                    bool_or(coalesce(q.price, 0) > 0 and not coalesce(q.paid, false)) as due from queue_entries q$b$),
    ('public._updates_published()',
     $a$ and q.status = 'cancelled' and q.cancelled_by = 'staff'))) x;$a$,
     $b$ and q.status = 'cancelled' and q.cancelled_by = 'staff')) group by 1, 2) x;$b$),

    ('public._hub_push_tick()',
     $a$      if v_key = 'remind_s' then v_key := 'remind:nc'; end if;$a$,
     $b$      if v_key = 'remind_s' then v_key := 'remind:nc'; end if;
      if r.ride_kind = 'alula' then v_key := 'remind:al'; end if;   -- whole days away: check-in tomorrow, no hour to meet at (20261230210000)$b$),

    ('public._remind2_tick(timestamp with time zone)',
     $a$              and g.go is not null and g.go > p_now and g.go <= p_now + interval '2 hours'$a$,
     $b$              and g.go is not null and g.go > p_now and g.go <= p_now + interval '2 hours'
              and s.ride_kind is distinct from 'alula'   -- whole days: no hour to meet at (20261230210000)$b$),

    ('public._wpt_left(text,date,date)',
     $a$                    where c.customer_id = p_cust and c.work_hours is not null
                      and (coalesce(c.uses, 0) > 0 or (c.active and c.expires_at >= p_today))), 0)$a$,
     $b$                    where c.work_hours is not null
                      /* this account's codes, and those the linked staff account's hours paid for while it was linked to
                         another account (20261230210000) */
                      and (c.customer_id = p_cust
                           or c.work_uid in (select s.user_id from staff s where s.customer_id is not null and _cust_root(s.customer_id) = p_cust))
                      -- the hours before p_from are not counted, so neither are the codes they paid for
                      and coalesce((_ts_safe(c.created_at) at time zone 'Asia/Riyadh')::date, p_from) >= p_from
                      and (coalesce(c.uses, 0) > 0 or (c.active and c.expires_at >= p_today))
                      -- used on a waitlist that never gave a place: the hours come back once the session is over
                      and not (coalesce(c.uses, 0) > 0
                               and exists (select 1 from queue_entries q
                                            where lower(q.promo_code) = lower(c.code) and q.status = 'waitlist')
                               and not exists (select 1 from queue_entries q
                                                where lower(q.promo_code) = lower(c.code)
                                                  and coalesce(q.status, '') not in ('cancelled', 'removed')
                                                  and not (q.status = 'waitlist'
                                                           and left(q.session_date::text, 10) < to_char(p_today, 'YYYY-MM-DD'))))), 0)$b$),

    ('public.customer_work_redeem(text,text,integer)',
     $a$applies_to, expires_at, max_uses, uses, customer_id, work_hours)$a$,
     $b$applies_to, expires_at, max_uses, uses, customer_id, work_hours, work_uid)$b$),
    ('public.customer_work_redeem(text,text,integer)',
     $a$          null, _td + cf.days, 1, 0, p_id, p_points);$a$,
     $b$          null, _td + cf.days, 1, 0, p_id, p_points,
          -- the staff account linked now: its hours are spent wherever it is linked later (20261230210000)
          (select s.user_id from staff s where s.customer_id is not null and _cust_root(s.customer_id) = p_id order by s.user_id limit 1));$b$),

    ('public.customer_set_al_race(text,text,text,text)',
     $a$  update queue_entries x
     set al_race = v_r$a$,
     $b$  -- the race's own ages, on the trip's first day: the page greys those distances (AL_RACES, 20261230210000)
  if v_r <> 'none' and exists (
       select 1 from queue_entries x join sessions s on s.id = x.session_id join customers c on c.id = x.customer_id
        where x.id = p_entry and x.customer_id = p_id and coalesce(s.ride_kind, '') = 'alula'
          and _safe_date(c.birth_date) + make_interval(years => case v_r when '100' then 18 when '50' then 18 when '23' then 16 else 13 end)
              > _safe_date(left(s.session_date, 10))) then
    return false;
  end if;
  update queue_entries x
     set al_race = v_r$b$),

    ('public._pii_min_rpcs()',
     $a$    'staff_locker_walkup', 'staff_locker_edit',$a$,
     $b$    'staff_locker_walkup', 'staff_locker_edit', 'staff_w_number', 'staff_set_al_villa',$b$),

    ('public._w_card_guard()',
     $a$      new.w_given := false;
      return new;$a$,
     $b$      -- a session moved as a whole (staff_move_session): the numbers staff gave go along (20261230210000)
      if coalesce(current_setting('mm.news_move', true), '') <> '1' then new.w_given := false; end if;
      return new;$b$),

    ('public.calendar_feed(text)',
     $a$             'id', q.id,
             'date', s.session_date,$a$,
     $b$             'id', q.id,
             'date', s.session_date,
             'out', case when s.ride_kind = 'alula' then substring(coalesce(s.bike_slots, '') from '"_out"\s*:\s*"([^"]*)"') end, -- its check-out day (20261230210000)$b$),
    ('public.calendar_feed(text)',
     $a$                 'club', true,
                 'date', s.session_date,$a$,
     $b$                 'club', true,
                 'date', s.session_date,
                 'out', case when s.ride_kind = 'alula' then substring(coalesce(s.bike_slots, '') from '"_out"\s*:\s*"([^"]*)"') end,$b$),
    ('public.calendar_feed(text)',
     $a$       and s.session_date >= v_from$a$,
     $b$       and (s.session_date >= v_from
            or (s.ride_kind = 'alula'   -- whole days: there until its check-out (20261230210000)
                and coalesce(substring(coalesce(s.bike_slots, '') from '"_out"\s*:\s*"([^"]*)"'),
                             to_char(_safe_date(left(s.session_date, 10)) + 2, 'YYYY-MM-DD')) >= v_from))$b$),

    ('public._session_window(public.sessions)',
     $a$  if b !~ '^\d{1,2}:\d{2}$' then b := a; end if;$a$,
     $b$  /* A Victory Lap with one time alone has only its doors, the first heat still to be said: it is over with its day, not as
     the doors open (20261230210000). Any other session with one time is over at it. */
  if b !~ '^\d{1,2}:\d{2}$' then b := case when s.ride_kind = 'vlap' and position('-' in tm) = 0 then '23:59' else a end; end if;$b$)
  ) v(fn, a, b) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.b in d) > 0 then raise notice '%: already changed', p.fn; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception '%: the text to change was found % times, not once: %', p.fn, n, left(btrim(p.a), 80); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare b record; v sessions%rowtype; w record;
begin
  for b in select * from _h30_before loop
    if not exists (select 1 from pg_proc p where p.oid = b.sig::regprocedure and p.proowner = b.proowner and p.prosecdef = b.prosecdef
                     and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg and coalesce(p.proacl::text, '') = b.acl) then
      raise exception '% changed its owner, its rights or its attributes', b.sig;
    end if;
  end loop;
  if (select count(*) from _h30_before) <> 11 then raise exception 'eleven functions were to be read before the change'; end if;
  if (select count(*) from public.push_words where key in ('appr:pay', 'remind:al', 'kind:alula')) <> 48 then
    raise exception 'the words are not there in the sixteen languages';
  end if;
  -- one time alone: a Victory Lap is over with its day, any other session at that time; a window is read as before
  v.session_date := '2030-01-05'; v.ride_kind := 'vlap'; v.bike_slots := '{"_time":"16:00"}';
  select * into w from _session_window(v);
  if to_char(w.starts_at at time zone 'Asia/Riyadh', 'HH24:MI') || to_char(w.ends_at at time zone 'Asia/Riyadh', ' DD HH24:MI') <> '16:00 05 23:59' then
    raise exception 'a Victory Lap with one time reads %', w; end if;
  v.ride_kind := 'defe5k';
  select * into w from _session_window(v);
  if w.ends_at <> w.starts_at then raise exception 'one time alone on another kind reads %', w; end if;
  v.ride_kind := 'vlap'; v.bike_slots := '{"_time":"16:30 - 17:15"}';
  select * into w from _session_window(v);
  if to_char(w.ends_at at time zone 'Asia/Riyadh', 'HH24:MI') <> '17:15' then raise exception 'a Victory Lap with two times reads %', w; end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261230210000', 'hunt_dec30')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';

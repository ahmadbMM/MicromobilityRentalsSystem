-- The Arabic of the phone notifications and four badges, in the words the app now uses: a ride is جولة, and a sentence that
-- does not speak to a man alone. Only a text still as it was on 2026-12-25 changes; one staff have edited since is left alone.
-- Safe to run again. Rollback: the old texts are the first of each pair.
begin;
set local lock_timeout = '5s';

update public.push_words w set title = v.new
  from (values
    ('remind',     'رحلتك غدًا', 'جولتك غدًا'),
    ('change',     'تغيّرت تفاصيل رحلتك', 'تغيّرت تفاصيل جولتك'),
    ('carerate',   'قيّم جولتك', 'تقييم جولتك'),
    ('carerate_s', 'قيّم الفعالية', 'تقييم الفعالية'),
    ('lrtop',      'أطول رحلة مقاسة: أنت رقم {0}', 'أطول جولة مقاسة: مركزك {0}'),
    ('lrpassed',   'تجاوز أحدهم مركزك في أطول رحلة مقاسة', 'انتقل مركزك في أطول جولة مقاسة')
  ) v(key, old, new)
 where w.lang = 'ar' and w.key = v.key and w.title = v.old;

update public.push_words w set body = v.new
  from (values
    ('remind',     '{0}، التجمّع الساعة {1}. إن لم تستطع الحضور، ألغِ حجزك ليأخذ راكب آخر الدراجة.', '{0}، التجمّع الساعة {1}. عند تعذّر الحضور يُرجى إلغاء الحجز لتذهب الدراجة إلى غيرك.'),
    ('remind2',    '{0}، التجمّع الساعة {1}. إن لم تستطع الحضور، ألغِ حجزك ليأخذ راكب آخر الدراجة.', '{0}، التجمّع الساعة {1}. عند تعذّر الحضور يُرجى إلغاء الحجز لتذهب الدراجة إلى غيرك.'),
    ('remind:nc',  '{0}، التجمّع الساعة {1}. إن لم تستطع الحضور، ألغِ حجزك ليأخذ غيرك مكانك.', '{0}، التجمّع الساعة {1}. عند تعذّر الحضور يُرجى إلغاء الحجز ليذهب المكان إلى غيرك.'),
    ('remind2:nc', '{0}، التجمّع الساعة {1}. إن لم تستطع الحضور، ألغِ حجزك ليأخذ غيرك مكانك.', '{0}، التجمّع الساعة {1}. عند تعذّر الحضور يُرجى إلغاء الحجز ليذهب المكان إلى غيرك.'),
    ('change',     '{0}: افتح تذكرتك لترى التفاصيل الجديدة', '{0}: التفاصيل الجديدة على التذكرة'),
    ('change_s',   '{0}: افتح تذكرتك لترى التفاصيل الجديدة', '{0}: التفاصيل الجديدة على التذكرة'),
    ('challenge',  'افتح المجتمع لترى تحدّي هذا الشهر', 'تحدّي هذا الشهر في صفحة المجتمع'),
    ('carerate',   'أخبرنا كيف كانت.', 'يهمنا رأيك.'),
    ('carerate_s', 'أخبرنا كيف كانت.', 'يهمنا رأيك.'),
    ('planopen',   'السبت {0}: احجز مكانك', 'السبت {0}: يمكنك حجز مكانك الآن'),
    ('recap',      'شاهد كيف كان هذا السبت', 'هكذا كان هذا السبت'),
    ('wloffer',    '{0}: أكّده خلال {1} دقيقة', '{0}: يُرجى التأكيد خلال {1} دقيقة'),
    ('lrtop',      'رحلتك المقاسة بطول {1} كم تضعك على منصة التتويج. شاركها من لوحة المتصدرين.', 'جولتك المقاسة بطول {1} كم على منصة التتويج. يمكنك مشاركتها من لوحة المتصدرين.'),
    ('lrpassed',   'قطع عضو آخر مسافة أطول في رحلة مقاسة. اركب مسافة أطول في رحلة مقاسة لتستعيد مركزك.', 'سُجّلت مسافة أطول في جولة مقاسة. جولة مقاسة أطول تعيد إليك المركز.')
  ) v(key, old, new)
 where w.lang = 'ar' and w.key = v.key and w.body = v.old;

update public.badges set name_ar = replace(name_ar, 'أطول رحلة', 'أطول جولة'), description_ar = replace(description_ar, 'أطول رحلة', 'أطول جولة')
 where slug in ('lr_gold', 'lr_silver', 'lr_bronze') and (name_ar like '%أطول رحلة%' or description_ar like '%أطول رحلة%');
update public.badges set description_ar = 'إكمال السباق التحضيري لماراثون الرياض.'
 where slug = 'rm_buildup' and description_ar = 'أكمل السباق التحضيري لماراثون الرياض.';

insert into supabase_migrations.schema_migrations (version, name) values ('20261227250000', 'xp25_arabic_words') on conflict (version) do nothing;
commit;

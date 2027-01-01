// The Wallet pass in the rider's language (2026-12-09, Bookings report item 27). Every word a pass prints is written
// here in English and in the app's other fifteen languages. wallet-pass.src.js builds a pass once in English (pass.json:
// its words are the keys) and once in each language, and the differences become <lang>.lproj/pass.strings, which
// Wallet reads in the phone's own language. en.lproj carries the language the rider chose in the app, so an iPhone
// set to English shows the pass in the rider's app language; an iPhone set to one of the others shows that one.
// Dates and times are Gregorian with Western digits in every language (the owner's rule for the app's _dtf).
export const PASS_LANGS = ["en", "ar", "ur", "hi", "bn", "ne", "tl", "fr", "es", "pt", "ms", "de", "id", "ja", "ru", "zh"];
const COLS = PASS_LANGS.slice(1);
// [English, ar, ur, hi, bn, ne, tl, fr, es, pt, ms, de, id, ja, ru, zh]; {0} and {1} are filled in.
const ROWS = [
  // the front's labels
  ["DATE", "التاريخ", "تاریخ", "तारीख", "তারিখ", "मिति", "PETSA", "DATE", "FECHA", "DATA", "TARIKH", "DATUM", "TANGGAL", "日付", "ДАТА", "日期"],
  ["GATHERING", "التجمع", "اجتماع", "इकट्ठा होना", "জমায়েত", "भेला", "PAGTITIPON", "RASSEMBLEMENT", "REUNIÓN", "ENCONTRO", "BERKUMPUL", "TREFFEN", "BERKUMPUL", "集合", "СБОР", "集合"],
  ["STARTS", "يبدأ", "آغاز", "शुरू", "শুরু", "सुरु", "SIMULA", "DÉBUT", "INICIO", "INÍCIO", "MULA", "START", "MULAI", "開始", "СТАРТ", "开始"],
  ["ROLE", "الصفة", "کردار", "भूमिका", "ভূমিকা", "भूमिका", "TUNGKULIN", "RÔLE", "ROL", "FUNÇÃO", "PERANAN", "ROLLE", "PERAN", "役割", "РОЛЬ", "身份"],
  ["DONOR", "تبرع", "عطیہ دہندہ", "दाता", "দাতা", "दाता", "DONOR", "DONNEUR", "DONANTE", "DOADOR", "PENDERMA", "SPENDER", "PENDONOR", "献血者", "ДОНОР", "献血者"],
  ["VISITOR", "زيارة", "مہمان", "आगंतुक", "দর্শনার্থী", "आगन्तुक", "BISITA", "VISITEUR", "VISITANTE", "VISITANTE", "PELAWAT", "BESUCHER", "PENGUNJUNG", "来場者", "ПОСЕТИТЕЛЬ", "访客"],
  ["VISITOR NO.", "رقم الزائر", "مہمان نمبر", "आगंतुक संख्या", "দর্শনার্থী নং", "आगन्तुक नं.", "BLG. NG BISITA", "N° VISITEUR", "N.º VISITANTE", "N.º VISITANTE", "NO. PELAWAT", "BESUCHERNR.", "NO. PENGUNJUNG", "来場者番号", "№ ПОСЕТИТЕЛЯ", "访客编号"],
  ["DONOR NO.", "رقم المتبرع", "عطیہ دہندہ نمبر", "दाता संख्या", "দাতা নং", "दाता नं.", "BLG. NG DONOR", "N° DONNEUR", "N.º DONANTE", "N.º DOADOR", "NO. PENDERMA", "SPENDERNR.", "NO. PENDONOR", "献血者番号", "№ ДОНОРА", "献血者编号"],
  ["RIDE", "الجولة", "سواری", "राइड", "রাইড", "राइड", "RIDE", "SORTIE", "SALIDA", "PASSEIO", "KAYUHAN", "FAHRT", "GOWES", "ライド", "ЗАЕЗД", "骑行"],
  ["RUN", "الجري", "دوڑ", "दौड़", "দৌড়", "दौड", "TAKBO", "COURSE", "CARRERA", "CORRIDA", "LARIAN", "LAUF", "LARI", "ラン", "ЗАБЕГ", "跑步"],
  ["RACE", "السباق", "ریس", "रेस", "রেস", "प्रतियोगिता", "KARERA", "ÉPREUVE", "PRUEBA", "PROVA", "PERLUMBAAN", "RENNEN", "LOMBA", "レース", "ГОНКА", "比赛"],
  ["EVENT", "الفعالية", "تقریب", "कार्यक्रम", "অনুষ্ঠান", "कार्यक्रम", "EVENT", "ÉVÉNEMENT", "EVENTO", "EVENTO", "ACARA", "EVENT", "ACARA", "イベント", "СОБЫТИЕ", "活动"],
  ["SESSION", "الجلسة", "سیشن", "सत्र", "সেশন", "सत्र", "SESYON", "SÉANCE", "SESIÓN", "SESSÃO", "SESI", "SESSION", "SESI", "セッション", "ЗАНЯТИЕ", "场次"],
  ["BOOKING NO.", "رقم الحجز", "بکنگ نمبر", "बुकिंग नं.", "বুকিং নং", "बुकिङ नं.", "BLG. NG BOOKING", "N° DE RÉSERVATION", "N.º DE RESERVA", "N.º DA RESERVA", "NO. TEMPAHAN", "BUCHUNGSNR.", "NO. PEMESANAN", "予約番号", "№ БРОНИ", "预订号"],
  ["BOOKING NUMBERS", "أرقام الحجز", "بکنگ نمبرز", "बुकिंग नंबर", "বুকিং নম্বরগুলো", "बुकिङ नम्बरहरू", "MGA BLG. NG BOOKING", "NUMÉROS DE RÉSERVATION", "NÚMEROS DE RESERVA", "NÚMEROS DA RESERVA", "NOMBOR TEMPAHAN", "BUCHUNGSNUMMERN", "NOMOR PEMESANAN", "予約番号", "НОМЕРА БРОНИ", "预订号"],
  ["RUNNER NO.", "رقم العدّاء", "رنر نمبر", "धावक संख्या", "দৌড়বিদ নং", "धावक नं.", "BLG. NG RUNNER", "DOSSARD", "DORSAL", "N.º DO CORREDOR", "NO. PELARI", "STARTNUMMER", "NO. PELARI", "ランナー番号", "№ БЕГУНА", "跑者编号"],
  ["ATHLETE NO.", "رقم الرياضي", "ایتھلیٹ نمبر", "एथलीट संख्या", "অ্যাথলিট নং", "खेलाडी नं.", "BLG. NG ATLETA", "N° ATHLÈTE", "N.º DE ATLETA", "N.º DO ATLETA", "NO. ATLET", "STARTNUMMER", "NO. ATLET", "選手番号", "№ АТЛЕТА", "运动员编号"],
  ["QUEUE", "الدور", "قطار نمبر", "कतार संख्या", "সারি নং", "लाइन नं.", "PILA", "FILE", "TURNO", "FILA", "GILIRAN", "WARTENUMMER", "ANTREAN", "順番", "ОЧЕРЕДЬ", "排队"],
  ["QUEUE NUMBERS", "أرقام الدور", "قطار نمبرز", "कतार संख्याएँ", "সারি নম্বরগুলো", "लाइन नम्बरहरू", "MGA BLG. SA PILA", "NUMÉROS DE FILE", "TURNOS", "NÚMEROS NA FILA", "NOMBOR GILIRAN", "WARTENUMMERN", "NOMOR ANTREAN", "順番待ち番号", "НОМЕРА В ОЧЕРЕДИ", "排队号"],
  ["RIDER", "المشارك", "سوار", "राइडर", "রাইডার", "राइडर", "RIDER", "CYCLISTE", "CICLISTA", "CICLISTA", "PENUNGGANG", "FAHRER", "PESEPEDA", "ライダー", "РАЙДЕР", "骑行者"],
  ["RIDERS", "المشاركون", "سوار", "राइडर्स", "রাইডাররা", "राइडरहरू", "MGA RIDER", "CYCLISTES", "CICLISTAS", "CICLISTAS", "PARA PENUNGGANG", "FAHRER", "PESEPEDA", "ライダー", "РАЙДЕРЫ", "骑行者"],
  ["RUNNER", "العدّاء", "رنر", "धावक", "দৌড়বিদ", "धावक", "RUNNER", "COUREUR", "CORREDOR", "CORREDOR", "PELARI", "LÄUFER", "PELARI", "ランナー", "БЕГУН", "跑者"],
  ["RUNNERS", "العدّاؤون", "رنرز", "धावकगण", "দৌড়বিদরা", "धावकहरू", "MGA RUNNER", "COUREURS", "CORREDORES", "CORREDORES", "PARA PELARI", "LÄUFER", "PELARI", "ランナー", "БЕГУНЫ", "跑者"],
  ["ATHLETE", "الرياضي", "ایتھلیٹ", "एथलीट", "অ্যাথলিট", "खेलाडी", "ATLETA", "ATHLÈTE", "ATLETA", "ATLETA", "ATLET", "ATHLET", "ATLET", "選手", "АТЛЕТ", "运动员"],
  ["ATHLETES", "الرياضيون", "ایتھلیٹس", "एथलीटगण", "অ্যাথলিটরা", "खेलाडीहरू", "MGA ATLETA", "ATHLÈTES", "ATLETAS", "ATLETAS", "PARA ATLET", "ATHLETEN", "ATLET", "選手", "АТЛЕТЫ", "运动员"],
  ["PARTICIPANT", "المشارك", "شریک", "प्रतिभागी", "অংশগ্রহণকারী", "सहभागी", "KALAHOK", "PARTICIPANT", "PARTICIPANTE", "PARTICIPANTE", "PESERTA", "TEILNEHMER", "PESERTA", "参加者", "УЧАСТНИК", "参与者"],
  ["PARTICIPANTS", "المشاركون", "شرکاء", "प्रतिभागीगण", "অংশগ্রহণকারীরা", "सहभागीहरू", "MGA KALAHOK", "PARTICIPANTS", "PARTICIPANTES", "PARTICIPANTES", "PARA PESERTA", "TEILNEHMER", "PESERTA", "参加者", "УЧАСТНИКИ", "参与者"],
  ["NAME", "الاسم", "نام", "नाम", "নাম", "नाम", "PANGALAN", "NOM", "NOMBRE", "NOME", "NAMA", "NAME", "NAMA", "名前", "ИМЯ", "姓名"],
  ["REPORT BY", "الحضور قبل", "حاضری کا وقت", "रिपोर्ट का समय", "রিপোর্টের সময়", "रिपोर्ट गर्ने समय", "MAG-REPORT BAGO", "PRÉSENCE AVANT", "PRESÉNTATE ANTES", "APRESENTE-SE ATÉ", "LAPOR SEBELUM", "DA SEIN BIS", "HADIR SEBELUM", "集合期限", "ЯВКА ДО", "报到截止"],
  ["ARRIVAL", "الوصول", "آمد", "आगमन", "আগমন", "आगमन", "PAGDATING", "ARRIVÉE", "LLEGADA", "CHEGADA", "KETIBAAN", "ANKUNFT", "KEDATANGAN", "到着", "ПРИБЫТИЕ", "到达"],
  ["GATHERING TIME", "وقت التجمع", "جمع ہونے کا وقت", "इकट्ठा होने का समय", "জমায়েতের সময়", "भेला हुने समय", "ORAS NG PAGTITIPON", "RASSEMBLEMENT", "REUNIÓN", "ENCONTRO", "WAKTU BERKUMPUL", "TREFFZEIT", "WAKTU BERKUMPUL", "集合時刻", "ВРЕМЯ СБОРА", "集合时间"],
  ["BIKE COLLECTION", "استلام الدراجة", "سائیکل وصولی", "साइकिल लेना", "সাইকেল সংগ্রহ", "साइकल लिने", "PAGKUHA NG BISIKLETA", "RETRAIT DU VÉLO", "RECOGIDA DE BICI", "RETIRADA DA BICICLETA", "AMBIL BASIKAL", "RADAUSGABE", "PENGAMBILAN SEPEDA", "自転車の受け取り", "ВЫДАЧА ВЕЛОСИПЕДОВ", "取车"],
  ["ARRIVE BY", "الحضور بحلول", "پہنچنے کا وقت", "पहुँचने का समय", "পৌঁছানোর সময়", "आइपुग्ने समय", "DUMATING BAGO", "ARRIVÉE AVANT", "LLEGA ANTES", "CHEGUE ATÉ", "TIBA SEBELUM", "ANKUNFT BIS", "TIBA SEBELUM", "到着期限", "ПРИБЫТЬ ДО", "最晚到达"],
  ["RACE STARTS", "بدء السباق", "ریس کا آغاز", "रेस शुरू", "রেস শুরু", "प्रतियोगिता सुरु", "SIMULA NG KARERA", "DÉPART DE L'ÉPREUVE", "SALIDA DE LA PRUEBA", "LARGADA DA PROVA", "PERLUMBAAN BERMULA", "RENNSTART", "LOMBA MULAI", "レース開始", "СТАРТ ГОНКИ", "比赛开始"],
  ["DINNER", "العشاء", "عشائیہ", "रात्रिभोज", "রাতের খাবার", "बेलुकीको खाना", "HAPUNAN", "DÎNER", "CENA", "JANTAR", "MAKAN MALAM", "ABENDESSEN", "MAKAN MALAM", "ディナー", "УЖИН", "晚餐"],
  ["RUN STARTS", "بدء الجري", "دوڑ کا آغاز", "दौड़ शुरू", "দৌড় শুরু", "दौड सुरु", "SIMULA NG TAKBO", "DÉPART DE LA COURSE", "SALIDA DE LA CARRERA", "LARGADA DA CORRIDA", "LARIAN BERMULA", "LAUFSTART", "LARI MULAI", "ラン開始", "СТАРТ ЗАБЕГА", "跑步开始"],
  ["RIDE STARTS", "انطلاق الجولة", "سواری کا آغاز", "राइड शुरू", "রাইড শুরু", "राइड सुरु", "SIMULA NG RIDE", "DÉPART DE LA SORTIE", "SALIDA EN BICI", "PARTIDA DO PASSEIO", "KAYUHAN BERMULA", "FAHRTSTART", "GOWES MULAI", "ライド開始", "СТАРТ ЗАЕЗДА", "骑行开始"],
  ["ENDS", "ينتهي", "اختتام", "समाप्त", "শেষ", "समाप्त", "TATAPOS", "FIN", "FIN", "FIM", "TAMAT", "ENDE", "SELESAI", "終了", "ОКОНЧАНИЕ", "结束"],
  ["BRING", "يلزم إحضاره", "ساتھ لائیں", "साथ लाएँ", "সঙ্গে আনুন", "साथमा ल्याउनुहोस्", "DALHIN", "À APPORTER", "TRAE", "TRAGA", "BAWA", "MITBRINGEN", "BAWA", "持ち物", "ВОЗЬМИТЕ", "请携带"],
  ["Yoga mat", "سجادة يوغا", "یوگا میٹ", "योगा मैट", "যোগা ম্যাট", "योग म्याट", "Yoga mat", "Tapis de yoga", "Esterilla de yoga", "Tapete de ioga", "Tikar yoga", "Yogamatte", "Matras yoga", "ヨガマット", "Коврик для йоги", "瑜伽垫"],
  ["YOUR RACE", "سباقك", "آپ کی ریس", "आपकी रेस", "আপনার রেস", "तपाईंको प्रतियोगिता", "IYONG KARERA", "VOTRE ÉPREUVE", "TU PRUEBA", "SUA PROVA", "PERLUMBAAN ANDA", "DEIN RENNEN", "LOMBA ANDA", "あなたのレース", "ВАША ГОНКА", "您的比赛"],
  ["BIKE", "الدراجة", "سائیکل", "साइकिल", "সাইকেল", "साइकल", "BISIKLETA", "VÉLO", "BICI", "BICICLETA", "BASIKAL", "RAD", "SEPEDA", "自転車", "ВЕЛОСИПЕД", "自行车"],
  ["Own bike", "دراجتك الخاصة", "اپنی سائیکل", "अपनी साइकिल", "নিজের সাইকেল", "आफ्नै साइकल", "Sariling bisikleta", "Votre vélo", "Bici propia", "Bicicleta própria", "Basikal sendiri", "Eigenes Rad", "Sepeda sendiri", "自転車持ち込み", "Свой велосипед", "自带自行车"],
  ["HOURS", "الساعات", "اوقات", "समय", "সময়সূচি", "समय", "ORAS", "HORAIRES", "HORARIO", "HORÁRIO", "WAKTU", "ZEITEN", "JAM", "時間", "ЧАСЫ", "时间段"],
  ["Mixed", "متنوعة", "مختلف", "मिश्रित", "মিশ্র", "मिश्रित", "Halo-halo", "Mixte", "Varias", "Variadas", "Campuran", "Gemischt", "Campuran", "男女混合", "Смешанная группа", "男女混合"],
  ["DISTANCE", "المسافة", "فاصلہ", "दूरी", "দূরত্ব", "दूरी", "LAYO", "DISTANCE", "DISTANCIA", "DISTÂNCIA", "JARAK", "DISTANZ", "JARAK", "距離", "ДИСТАНЦИЯ", "距离"],
  ["{0} km", "{0} كم", "{0} کلومیٹر", "{0} किमी", "{0} কিমি", "{0} कि.मि.", "{0} km", "{0} km", "{0} km", "{0} km", "{0} km", "{0} km", "{0} km", "{0} km", "{0} км", "{0} 公里"],
  ["TOTAL", "الإجمالي", "کل رقم", "कुल", "মোট", "जम्मा", "KABUUAN", "TOTAL", "TOTAL", "TOTAL", "JUMLAH", "GESAMT", "TOTAL", "合計", "ИТОГО", "合计"],
  ["LOCKER", "الخزانة", "لاکر", "लॉकर", "লকার", "लकर", "LOCKER", "CASIER", "TAQUILLA", "ARMÁRIO", "LOKER", "SCHLIESSFACH", "LOKER", "ロッカー", "ШКАФЧИК", "储物柜"],
  ["LOCKERS", "الخزائن", "لاکرز", "लॉकर्स", "লকারগুলো", "लकरहरू", "MGA LOCKER", "CASIERS", "TAQUILLAS", "ARMÁRIOS", "LOKER-LOKER", "SCHLIESSFÄCHER", "LOKER", "ロッカー", "ШКАФЧИКИ", "储物柜"],
  ["BIKES FROM", "الدراجات من", "سائیکلیں از", "साइकिलें कब से", "সাইকেল দেওয়া শুরু", "साइकल कहिलेदेखि", "BISIKLETA MULA", "VÉLOS DÈS", "BICIS DESDE", "BICICLETAS A PARTIR", "BASIKAL DARI", "RÄDER AB", "SEPEDA MULAI", "自転車受け取り開始", "ВЕЛОСИПЕДЫ С", "取车开始"],
  ["TIME", "الوقت", "وقت", "समय", "সময়", "समय", "ORAS", "HORAIRE", "HORA", "HORÁRIO", "MASA", "ZEIT", "WAKTU", "時刻", "ВРЕМЯ", "时间"],
  ["COMPANY", "الشركة", "کمپنی", "कंपनी", "কোম্পানি", "कम्पनी", "KOMPANYA", "ENTREPRISE", "EMPRESA", "EMPRESA", "SYARIKAT", "UNTERNEHMEN", "PERUSAHAAN", "会社", "КОМПАНИЯ", "公司"],
  ["BOOKED BY", "باسم", "بک کرنے والا", "बुक करने वाले", "বুক করেছেন", "बुक गर्ने", "NAG-BOOK", "RÉSERVÉ PAR", "RESERVADO POR", "RESERVADO POR", "DITEMPAH OLEH", "GEBUCHT VON", "DIPESAN OLEH", "予約者", "ЗАБРОНИРОВАЛ", "预订人"],
  // counts: the rider's own party, never anyone else's
  ["{0} riders", "{0} مشاركين", "{0} سوار", "{0} राइडर", "{0} জন রাইডার", "{0} जना राइडर", "{0} rider", "{0} cyclistes", "{0} ciclistas", "{0} ciclistas", "{0} penunggang", "{0} Fahrer", "{0} pesepeda", "ライダー{0}人", "Райдеров: {0}", "{0} 位骑行者"],
  ["{0} runners", "{0} عدّائين", "{0} رنرز", "{0} धावक", "{0} জন দৌড়বিদ", "{0} जना धावक", "{0} runner", "{0} coureurs", "{0} corredores", "{0} corredores", "{0} pelari", "{0} Läufer", "{0} pelari", "ランナー{0}人", "Бегунов: {0}", "{0} 位跑者"],
  ["{0} athletes", "{0} رياضيين", "{0} ایتھلیٹس", "{0} एथलीट", "{0} জন অ্যাথলিট", "{0} जना खेलाडी", "{0} atleta", "{0} athlètes", "{0} atletas", "{0} atletas", "{0} atlet", "{0} Athleten", "{0} atlet", "選手{0}人", "Атлетов: {0}", "{0} 位运动员"],
  ["{0} participants", "{0} مشاركين", "{0} شرکاء", "{0} प्रतिभागी", "{0} জন অংশগ্রহণকারী", "{0} जना सहभागी", "{0} kalahok", "{0} participants", "{0} participantes", "{0} participantes", "{0} peserta", "Teilnehmer: {0}", "{0} peserta", "参加者{0}名", "Участников: {0}", "{0} 位参与者"],
  // the KAUST Triathlon's races
  // the Victory Lap's races and divisions (the app's vlRace_ and vlDiv_ words, 2026-12-25)
  ["Women’s Singles", "فردي السيدات", "خواتین سنگلز", "महिला सिंगल्स", "নারী সিঙ্গেলস", "महिला सिंगल्स", "Babae, Isahan", "Simple femmes", "Individual femenino", "Individual feminino", "Perseorangan wanita", "Damen-Einzel", "Tunggal putri", "女子シングルス", "Женский одиночный разряд", "女子单人"],
  ["Men’s Singles", "فردي الرجال", "مردوں کے سنگلز", "पुरुष सिंगल्स", "পুরুষ সিঙ্গেলস", "पुरुष सिंगल्स", "Lalaki, Isahan", "Simple hommes", "Individual masculino", "Individual masculino", "Perseorangan lelaki", "Herren-Einzel", "Tunggal putra", "男子シングルス", "Мужской одиночный разряд", "男子单人"],
  ["Women’s Doubles", "زوجي السيدات", "خواتین ڈبلز", "महिला डबल्स", "নারী ডাবলস", "महिला डबल्स", "Babae, Dalawahan", "Double femmes", "Dobles femenino", "Duplas femininas", "Beregu wanita", "Damen-Doppel", "Ganda putri", "女子ダブルス", "Женский парный разряд", "女子双人"],
  ["Men’s Doubles", "زوجي الرجال", "مردوں کے ڈبلز", "पुरुष डबल्स", "পুরুষ ডাবলস", "पुरुष डबल्स", "Lalaki, Dalawahan", "Double hommes", "Dobles masculino", "Duplas masculinas", "Beregu lelaki", "Herren-Doppel", "Ganda putra", "男子ダブルス", "Мужской парный разряд", "男子双人"],
  ["Mixed Doubles", "زوجي مختلط", "مکسڈ ڈبلز", "मिक्स्ड डबल्स", "মিক্সড ডাবলস", "मिश्रित डबल्स", "Halo, Dalawahan", "Double mixte", "Dobles mixto", "Duplas mistas", "Beregu campuran", "Mixed-Doppel", "Ganda campuran", "ミックスダブルス", "Смешанный парный разряд", "混合双人"],
  ["Sprint Open", "سبرنت مفتوح", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open"],
  ["Sprint Elite", "سبرنت النخبة", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite"],
  ["Open", "مفتوح", "Open", "Open", "Open", "Open", "Open", "Open", "Open", "Open", "Open", "Offen", "Buka", "開く", "Открыть", "打开"],
  ["Elite", "النخبة", "Elite", "Elite", "Elite", "Elite", "Elite", "Elite", "Elite", "Elite", "Elite", "Elite", "Elit", "精鋭", "Элита", "精英"],
  ["Team code", "رمز الفريق", "ٹیم کوڈ", "टीम कोड", "টিম কোড", "टोली कोड", "Code ng koponan", "Code d’équipe", "Código de equipo", "Código da equipe", "Kod pasukan", "Teamcode", "Kode tim", "チームコード", "Код команды", "队伍代码"],
  ["Olympic", "الأولمبي", "اولمپک", "ओलंपिक", "অলিম্পিক", "ओलम्पिक", "Olympic", "Olympique", "Olímpico", "Olímpico", "Olimpik", "Olympisch", "Olimpiade", "オリンピック", "Олимпийская дистанция", "奥运距离"],
  ["Sprint", "السريع", "سپرنٹ", "स्प्रिंट", "স্প্রিন্ট", "स्प्रिन्ट", "Sprint", "Sprint", "Sprint", "Sprint", "Pecut", "Sprint", "Sprint", "スプリント", "Спринт", "短距离"],
  ["Olympic relay team", "فريق التتابع الأولمبي", "اولمپک ریلے ٹیم", "ओलंपिक रिले टीम", "অলিম্পিক রিলে দল", "ओलम्पिक रिले टोली", "Olympic relay team", "Relais olympique", "Relevo olímpico", "Revezamento olímpico", "Pasukan berganti-ganti Olimpik", "Olympische Staffel", "Tim estafet Olimpiade", "オリンピック・リレーチーム", "Олимпийская эстафета (команда)", "奥运距离接力队"],
  ["Sprint relay team", "فريق التتابع السريع", "سپرنٹ ریلے ٹیم", "स्प्रिंट रिले टीम", "স্প্রিন্ট রিলে দল", "स्प्रिन्ट रिले टोली", "Sprint relay team", "Relais sprint", "Relevo sprint", "Revezamento sprint", "Pasukan berganti-ganti Pecut", "Sprint-Staffel", "Tim estafet Sprint", "スプリント・リレーチーム", "Эстафета в спринте (команда)", "短距离接力队"],
  ["Future Champs run", "جري أبطال المستقبل", "فیوچر چیمپس دوڑ", "फ्यूचर चैंप्स दौड़", "ফিউচার চ্যাম্পস দৌড়", "फ्युचर च्याम्प्स दौड", "Future Champs run", "Course Future Champs", "Carrera Future Champs", "Corrida Future Champs", "Larian Future Champs", "Future-Champs-Lauf", "Lari Future Champs", "Future Champs ラン", "Забег Future Champs", "Future Champs 跑"],
  // bikes
  ["Road", "طريق", "روڈ", "रोड", "রোড", "रोड", "Road", "Route", "Carretera", "Estrada", "Jalan raya", "Rennrad", "Balap", "ロードバイク", "Шоссейный", "公路车"],
  ["Hybrid", "هجين", "ہائبرڈ", "हाइब्रिड", "হাইব্রিড", "हाइब्रिड", "Hybrid", "Hybride", "Híbrida", "Híbrida", "Hibrid", "Trekkingrad", "Hybrid", "クロスバイク", "Гибрид", "城市休闲车"],
  ["Mountain", "جبلي", "ماؤنٹین", "माउंटेन", "মাউন্টেন", "माउन्टेन", "Mountain", "VTT", "Montaña", "Montanha", "Gunung", "Mountainbike", "Gunung", "マウンテンバイク", "Горный", "山地车"],
  ["Gravel", "حصى", "گریول", "ग्रैवल", "গ্র্যাভেল", "ग्राभेल", "Gravel", "Gravel", "Gravel", "Gravel", "Gravel", "Gravelbike", "Gravel", "グラベルバイク", "Гревел", "砾石公路车"],
  ["Road Carbon", "طريق (كربون)", "روڈ کاربن", "रोड कार्बन", "রোড কার্বন", "रोड कार्बन", "Road Carbon", "Route carbone", "Carretera de carbono", "Estrada de carbono", "Jalan raya karbon", "Carbon-Rennrad", "Balap Karbon", "カーボンロード", "Шоссейный карбоновый", "碳纤维公路车"],
  // the back's labels
  ["Session", "الجلسة", "سیشن", "सत्र", "সেশন", "सत्र", "Sesyon", "Séance", "Sesión", "Sessão", "Sesi", "Session", "Sesi", "セッション", "Занятие", "活动"],
  ["Gathering", "التجمع", "اجتماع", "इकट्ठा होना", "জমায়েত", "भेला", "Pagtitipon", "Rassemblement", "Reunión", "Encontro", "Berkumpul", "Treffen", "Kumpul", "集合", "Сбор", "集合"],
  ["Collect your bike", "استلام الدراجة", "اپنی سائیکل لیں", "अपनी साइकिल लें", "আপনার সাইকেল নিন", "आफ्नो साइकल लिनुहोस्", "Kunin ang bisikleta", "Retrait du vélo", "Recoge tu bici", "Retire sua bicicleta", "Ambil basikal anda", "Hol dein Rad ab", "Ambil sepeda Anda", "自転車を受け取る", "Заберите велосипед", "领取您的自行车"],
  ["Arrive", "الوصول", "آمد", "आगमन", "আগমন", "आगमन", "Pagdating", "Arrivée", "Llegada", "Chegada", "Ketibaan", "Ankunft", "Tiba", "到着", "Прибытие", "到达"],
  ["From {0}", "من {0}", "{0} سے", "{0} से", "{0} থেকে", "{0} देखि", "Mula {0}", "Dès {0}", "Desde las {0}", "A partir das {0}", "Dari {0}", "Ab {0}", "Mulai {0}", "{0}から", "С {0}", "{0} 起"],
  ["the ride leaves at {0}", "تنطلق الجولة {0}", "سواری {0} پر روانہ ہوگی", "राइड {0} बजे निकलेगी", "রাইড ছাড়বে {0}", "राइड {0} मा सुरु हुन्छ", "aalis ang ride nang {0}", "départ à {0}", "la salida es a las {0}", "a partida é às {0}", "kayuhan bertolak pada {0}", "die Fahrt startet um {0}", "gowes berangkat pukul {0}", "ライドは{0}に出発", "заезд отправляется в {0}", "骑行 {0} 出发"],
  ["the run starts at {0}", "يبدأ الجري {0}", "دوڑ {0} پر شروع ہوگی", "दौड़ {0} बजे शुरू होगी", "দৌড় শুরু {0}", "दौड {0} मा सुरु हुन्छ", "magsisimula ang takbo nang {0}", "départ de la course à {0}", "la carrera empieza a las {0}", "a corrida começa às {0}", "larian bermula pada {0}", "der Lauf startet um {0}", "lari dimulai pukul {0}", "ランは{0}に開始", "забег начинается в {0}", "跑步 {0} 开始"],
  ["the race starts at {0}", "يبدأ السباق {0}", "ریس {0} پر شروع ہوگی", "रेस {0} बजे शुरू होगी", "রেস শুরু {0}", "प्रतियोगिता {0} मा सुरु हुन्छ", "magsisimula ang karera nang {0}", "départ de l'épreuve à {0}", "la prueba empieza a las {0}", "a prova começa às {0}", "perlumbaan bermula pada {0}", "das Rennen startet um {0}", "lomba dimulai pukul {0}", "レースは{0}に開始", "гонка начинается в {0}", "比赛 {0} 开始"],
  ["it starts at {0}", "يبدأ {0}", "{0} پر شروع", "{0} बजे शुरू", "শুরু {0}", "{0} मा सुरु", "magsisimula nang {0}", "début à {0}", "empieza a las {0}", "começa às {0}", "bermula pada {0}", "Start um {0}", "dimulai pukul {0}", "{0}に開始", "начало в {0}", "{0} 开始"],
  ["Venue", "المكان", "مقام", "स्थान", "স্থান", "स्थान", "Lugar", "Lieu", "Lugar", "Local", "Tempat", "Ort", "Tempat", "会場", "Место", "场地"],
  ["Directions", "الاتجاهات", "راستہ", "रास्ता", "দিকনির্দেশ", "बाटो", "Direksyon", "Itinéraire", "Cómo llegar", "Como chegar", "Arah", "Anfahrt", "Petunjuk arah", "経路案内", "Как добраться", "导航"],
  ["Open in Maps", "فتح في الخرائط", "نقشے میں کھولیں", "मैप्स में खोलें", "ম্যাপে খুলুন", "नक्सामा खोल्नुहोस्", "Buksan sa Maps", "Ouvrir dans Plans", "Abrir en Mapas", "Abrir no Mapas", "Buka dalam Peta", "In Maps öffnen", "Buka di peta", "マップで開く", "Открыть на карте", "在地图中打开"],
  ["Riders", "المشاركون", "سوار", "राइडर्स", "রাইডাররা", "राइडरहरू", "Mga rider", "Cyclistes", "Ciclistas", "Ciclistas", "Para penunggang", "Fahrer", "Pesepeda", "ライダー", "Велосипедисты", "骑行者"],
  ["Runners", "العدّاؤون", "رنرز", "धावकगण", "দৌড়বিদরা", "धावकहरू", "Mga runner", "Coureurs", "Corredores", "Corredores", "Para pelari", "Läufer", "Pelari", "ランナー", "Бегуны", "跑者"],
  ["Athletes", "الرياضيون", "ایتھلیٹس", "एथलीटगण", "অ্যাথলিটরা", "खेलाडीहरू", "Mga atleta", "Athlètes", "Atletas", "Atletas", "Para atlet", "Athleten", "Atlet", "選手", "Атлеты", "运动员"],
  ["Participants", "المشاركون", "شرکاء", "प्रतिभागीगण", "অংশগ্রহণকারীরা", "सहभागीहरू", "Mga kalahok", "Participants", "Participantes", "Participantes", "Para peserta", "Teilnehmer", "Peserta", "参加者", "Участники", "参与者"],
  ["The race", "السباق", "ریس", "रेस", "রেস", "प्रतियोगिता", "Ang karera", "L'épreuve", "La prueba", "A prova", "Perlumbaan", "Das Rennen", "Lomba", "レース", "Гонка", "比赛"],
  ["Club or community", "النادي أو المجتمع", "کلب یا کمیونٹی", "क्लब या समुदाय", "ক্লাব বা কমিউনিটি", "क्लब वा समुदाय", "Club o komunidad", "Club ou communauté", "Club o comunidad", "Clube ou comunidade", "Kelab atau komuniti", "Verein oder Community", "Klub atau komunitas", "クラブまたはコミュニティ", "Клуб или сообщество", "俱乐部或社区"],
  ["Blood type", "فصيلة الدم", "بلڈ گروپ", "ब्लड ग्रुप", "রক্তের গ্রুপ", "रक्त समूह", "Uri ng dugo", "Groupe sanguin", "Grupo sanguíneo", "Tipo sanguíneo", "Jenis darah", "Blutgruppe", "Golongan darah", "血液型", "Группа крови", "血型"],
  ["Not known", "غير معروفة", "معلوم نہیں", "पता नहीं", "জানা নেই", "थाहा छैन", "Hindi alam", "Inconnu", "Desconocido", "Desconhecido", "Tidak diketahui", "Nicht bekannt", "Tidak diketahui", "不明", "Неизвестно", "不清楚"],
  ["Add-ons", "الإضافات", "اضافی اشیاء", "ऐड-ऑन", "অ্যাড-অন", "थप सामान", "Mga add-on", "Options", "Extras", "Extras", "Tambahan", "Extras", "Tambahan", "オプション", "Дополнения", "加购项目"],
  ["Locker", "الخزانة", "لاکر", "लॉकर", "লকার", "लकर", "Locker", "Casier", "Taquilla", "Armário", "Loker", "Schließfach", "Loker", "ロッカー", "Шкафчик", "储物柜"],
  ["Lockers", "الخزائن", "لاکرز", "लॉकर्स", "লকারগুলো", "लकरहरू", "Mga locker", "Casiers", "Taquillas", "Armários", "Loker-loker", "Schließfächer", "Loker", "ロッカー", "Шкафчики", "储物柜"],
  ["Locker {0}", "الخزانة {0}", "لاکر {0}", "लॉकर {0}", "লকার {0}", "लकर {0}", "Locker {0}", "Casier {0}", "Taquilla {0}", "Armário {0}", "Loker {0}", "Schließfach {0}", "Loker {0}", "ロッカー{0}", "Шкафчик {0}", "储物柜 {0}"],
  ["Payment", "الدفع", "ادائیگی", "भुगतान", "পেমেন্ট", "भुक्तानी", "Bayad", "Paiement", "Pago", "Pagamento", "Bayaran", "Zahlung", "Pembayaran", "お支払い", "Оплата", "付款"],
  ["Pay at the booth: cash, mada or STC Pay.", "الدفع عند الكشك: نقدًا أو مدى أو STC Pay.", "بوتھ پر ادائیگی کریں: نقد، مدیٰ یا STC Pay۔", "बूथ पर भुगतान करें: नकद, mada या STC Pay।", "বুথে পরিশোধ করুন: নগদ, mada বা STC Pay।", "बुथमा भुक्तानी गर्नुहोस्: नगद, mada वा STC Pay।", "Magbayad sa booth: cash, mada o STC Pay.", "Paiement au stand : espèces, mada ou STC Pay.", "Paga en el puesto: efectivo, mada o STC Pay.", "Pague no balcão: dinheiro, mada ou STC Pay.", "Bayar di kaunter: tunai, mada atau STC Pay.", "Zahlung am Stand: bar, mada oder STC Pay.", "Bayar di loket: tunai, mada, atau STC Pay.", "お支払いはブースで：現金、mada、STC Pay。", "Оплата на стойке: наличные, mada или STC Pay.", "在服务台付款：现金、mada 或 STC Pay。"],
  ["Good to know", "معلومات مهمة", "ضروری معلومات", "जानने योग्य", "জেনে রাখুন", "जान्नुपर्ने कुरा", "Dapat malaman", "Bon à savoir", "Información útil", "Bom saber", "Perlu tahu", "Gut zu wissen", "Perlu diketahui", "知っておきたいこと", "Полезно знать", "实用须知"],
  ["Reference", "المرجع", "حوالہ", "संदर्भ", "রেফারেন্স", "सन्दर्भ", "Reference", "Référence", "Referencia", "Referência", "Rujukan", "Referenznummer", "No. referensi", "受付番号", "Номер заявки", "编号"],
  ["Company", "الشركة", "کمپنی", "कंपनी", "কোম্পানি", "कम्पनी", "Kompanya", "Entreprise", "Empresa", "Empresa", "Syarikat", "Unternehmen", "Perusahaan", "会社", "Компания", "公司"],
  // the back's words
  ["Show this pass on arrival. Bikes are assigned first come, first served, so arrive a little early to get the type you picked. A helmet comes free with every bike.",
    "يُرجى إظهار هذه البطاقة عند الوصول. توزيع الدراجات بأسبقية الحضور، والحضور المبكر يزيد فرصة الحصول على النوع المختار. ونوفّر خوذة مجانية مع كل دراجة.",
    "پہنچنے پر یہ پاس دکھائیں۔ سائیکلیں پہلے آئیں پہلے پائیں کی بنیاد پر دی جاتی ہیں، اس لیے اپنی منتخب قسم لینے کے لیے تھوڑا جلدی آئیں۔ ہر سائیکل کے ساتھ ہیلمٹ مفت ملتا ہے۔",
    "पहुँचने पर यह पास दिखाएँ। साइकिलें पहले आओ, पहले पाओ के आधार पर दी जाती हैं, इसलिए अपनी चुनी हुई किस्म पाने के लिए थोड़ा जल्दी आएँ। हर साइकिल के साथ हेलमेट मुफ़्त मिलता है।",
    "পৌঁছে এই পাসটি দেখান। সাইকেল আগে এলে আগে পাবেন ভিত্তিতে দেওয়া হয়, তাই আপনার বেছে নেওয়া ধরনটি পেতে একটু আগে আসুন। প্রতিটি সাইকেলের সঙ্গে হেলমেট বিনামূল্যে দেওয়া হয়।",
    "आइपुग्दा यो पास देखाउनुहोस्। साइकल पहिले आउनेलाई पहिले दिइन्छ, त्यसैले आफूले रोजेको किसिम पाउन अलि चाँडो आउनुहोस्। हरेक साइकलसँग हेलमेट निःशुल्क आउँछ।",
    "Ipakita ang pass na ito pagdating. Ibinibigay ang mga bisikleta ayon sa pagkakasunod ng pagdating, kaya dumating nang medyo maaga para makuha ang uri na pinili mo. May libreng helmet ang bawat bisikleta.",
    "Montrez ce pass à votre arrivée. Les vélos sont attribués par ordre d'arrivée : venez un peu en avance pour avoir le type choisi. Un casque est offert avec chaque vélo.",
    "Muestra este pase al llegar. Las bicis se asignan por orden de llegada, así que llega un poco antes para conseguir el tipo que elegiste. Cada bici incluye un casco gratis.",
    "Mostre este passe ao chegar. As bicicletas são entregues por ordem de chegada, então chegue um pouco antes para pegar o tipo que escolheu. Cada bicicleta vem com um capacete grátis.",
    "Tunjukkan pas ini semasa tiba. Basikal diberi mengikut siapa datang dahulu, jadi datang awal sedikit untuk mendapat jenis yang anda pilih. Setiap basikal disertakan topi keledar percuma.",
    "Zeig diesen Pass bei der Ankunft. Räder werden in der Reihenfolge der Ankunft vergeben, komm also etwas früher, um deinen Wunschtyp zu bekommen. Zu jedem Rad gehört kostenlos ein Helm.",
    "Tunjukkan pass ini saat tiba. Sepeda dibagikan sesuai urutan kedatangan, jadi datanglah lebih awal untuk mendapat jenis yang Anda pilih. Setiap sepeda sudah termasuk helm gratis.",
    "到着したらこのパスをご提示ください。自転車は先着順ですので、ご希望の種類に乗るには少し早めにお越しください。どの自転車にもヘルメットが無料で付きます。",
    "Покажите эту карту по прибытии. Велосипеды выдаются в порядке очереди, поэтому приходите чуть раньше, чтобы получить выбранный тип. К каждому велосипеду бесплатно прилагается шлем.",
    "到达时请出示此凭证。自行车先到先得，请稍早到达，以便拿到您选择的车型。每辆车都免费配头盔。"],
  ["Show this pass on arrival. Bikes are assigned first come, first served, so arrive a little early. A helmet comes free with every bike.",
    "يُرجى إظهار هذه البطاقة عند الوصول. توزيع الدراجات بأسبقية الحضور، ويُستحسن الحضور المبكر. ونوفّر خوذة مجانية مع كل دراجة.",
    "پہنچنے پر یہ پاس دکھائیں۔ سائیکلیں پہلے آئیں پہلے پائیں کی بنیاد پر دی جاتی ہیں، اس لیے تھوڑا جلدی آئیں۔ ہر سائیکل کے ساتھ ہیلمٹ مفت ملتا ہے۔",
    "पहुँचने पर यह पास दिखाएँ। साइकिलें पहले आओ, पहले पाओ के आधार पर दी जाती हैं, इसलिए थोड़ा जल्दी आएँ। हर साइकिल के साथ हेलमेट मुफ़्त मिलता है।",
    "পৌঁছে এই পাসটি দেখান। সাইকেল আগে এলে আগে পাবেন ভিত্তিতে দেওয়া হয়, তাই একটু আগে আসুন। প্রতিটি সাইকেলের সঙ্গে হেলমেট বিনামূল্যে দেওয়া হয়।",
    "आइपुग्दा यो पास देखाउनुहोस्। साइकल पहिले आउनेलाई पहिले दिइन्छ, त्यसैले अलि चाँडो आउनुहोस्। हरेक साइकलसँग हेलमेट निःशुल्क आउँछ।",
    "Ipakita ang pass na ito pagdating. Ibinibigay ang mga bisikleta ayon sa pagkakasunod ng pagdating, kaya dumating nang medyo maaga. May libreng helmet ang bawat bisikleta.",
    "Montrez ce pass à votre arrivée. Les vélos sont attribués par ordre d'arrivée : venez un peu en avance. Un casque est offert avec chaque vélo.",
    "Muestra este pase al llegar. Las bicis se asignan por orden de llegada, así que llega un poco antes. Cada bici incluye un casco gratis.",
    "Mostre este passe ao chegar. As bicicletas são entregues por ordem de chegada, então chegue um pouco antes. Cada bicicleta vem com um capacete grátis.",
    "Tunjukkan pas ini semasa tiba. Basikal diberi mengikut siapa datang dahulu, jadi datang awal sedikit. Setiap basikal disertakan topi keledar percuma.",
    "Zeig diesen Pass bei der Ankunft. Räder werden in der Reihenfolge der Ankunft vergeben, komm also etwas früher. Zu jedem Rad gehört kostenlos ein Helm.",
    "Tunjukkan pass ini saat tiba. Sepeda dibagikan sesuai urutan kedatangan, jadi datanglah lebih awal. Setiap sepeda sudah termasuk helm gratis.",
    "到着したらこのパスをご提示ください。自転車は先着順ですので、少し早めにお越しください。どの自転車にもヘルメットが無料で付きます。",
    "Покажите эту карту по прибытии. Велосипеды выдаются в порядке очереди, поэтому приходите чуть раньше. К каждому велосипеду бесплатно прилагается шлем.",
    "到达时请出示此凭证。自行车先到先得，请稍早到达。每辆车都免费配头盔。"],
  ["Show this pass at the registration desk.", "يُرجى إظهار هذه البطاقة عند مكتب التسجيل.", "رجسٹریشن ڈیسک پر یہ پاس دکھائیں۔", "पंजीकरण डेस्क पर यह पास दिखाएँ।", "রেজিস্ট্রেশন ডেস্কে এই পাসটি দেখান।", "दर्ता डेस्कमा यो पास देखाउनुहोस्।", "Ipakita ang pass na ito sa registration desk.", "Montrez ce pass à l'accueil des inscriptions.", "Muestra este pase en el mostrador de registro.", "Mostre este passe no balcão de inscrição.", "Tunjukkan pas ini di kaunter pendaftaran.", "Zeig diesen Pass an der Anmeldung.", "Tunjukkan pass ini di meja pendaftaran.", "受付でこのパスをご提示ください。", "Покажите эту карту на стойке регистрации.", "请在登记台出示此凭证。"],
  ["Show this pass at the registration desk, with your national ID or Iqama.", "يُرجى إظهار هذه البطاقة عند مكتب التسجيل مع الهوية الوطنية أو الإقامة.", "رجسٹریشن ڈیسک پر یہ پاس اپنے قومی شناختی کارڈ یا اقامہ کے ساتھ دکھائیں۔", "पंजीकरण डेस्क पर यह पास अपनी राष्ट्रीय आईडी या इक़ामा के साथ दिखाएँ।", "রেজিস্ট্রেশন ডেস্কে আপনার জাতীয় পরিচয়পত্র বা ইকামাসহ এই পাসটি দেখান।", "दर्ता डेस्कमा आफ्नो राष्ट्रिय परिचयपत्र वा इकामासँगै यो पास देखाउनुहोस्।", "Ipakita ang pass na ito sa registration desk, kasama ang iyong national ID o Iqama.", "Montrez ce pass à l'accueil des inscriptions, avec votre carte d'identité nationale ou votre Iqama.", "Muestra este pase en el mostrador de registro, con tu documento nacional de identidad o Iqama.", "Mostre este passe no balcão de inscrição, com sua identidade nacional ou Iqama.", "Tunjukkan pas ini di kaunter pendaftaran, bersama kad pengenalan atau Iqama anda.", "Zeig diesen Pass an der Anmeldung, zusammen mit deinem nationalen Ausweis oder deiner Iqama.", "Tunjukkan pass ini di meja pendaftaran, bersama KTP Saudi atau Iqama Anda.", "受付で、National IDまたはIqamaと一緒にこのパスをご提示ください。", "Покажите эту карту на стойке регистрации вместе с национальным удостоверением или Iqama.", "请在登记台出示此凭证，并携带身份证或 Iqama。"],
  ["Show this pass on arrival. Bring your yoga mat and wear comfortable clothing. All levels are welcome, no yoga experience needed.", "يُرجى إظهار هذه البطاقة عند الوصول، مع إحضار سجادة اليوغا وارتداء ملابس مريحة. جميع المستويات مرحب بها، ولا تلزم خبرة سابقة في اليوغا.", "پہنچنے پر یہ پاس دکھائیں۔ اپنی یوگا میٹ ساتھ لائیں اور آرام دہ کپڑے پہنیں۔ ہر سطح کے لوگ خوش آمدید ہیں، یوگا کا تجربہ ضروری نہیں۔", "पहुँचने पर यह पास दिखाएँ। अपना योगा मैट लाएँ और आरामदायक कपड़े पहनें। हर स्तर के लोगों का स्वागत है, योग का अनुभव ज़रूरी नहीं।", "পৌঁছে এই পাসটি দেখান। আপনার যোগা ম্যাট আনুন এবং আরামদায়ক পোশাক পরুন। সব স্তরের মানুষকে স্বাগত, যোগের অভিজ্ঞতা লাগবে না।", "आइपुग्दा यो पास देखाउनुहोस्। आफ्नो योग म्याट ल्याउनुहोस् र आरामदायी लुगा लगाउनुहोस्। सबै तहलाई स्वागत छ, योगको अनुभव चाहिँदैन।", "Ipakita ang pass na ito pagdating. Dalhin ang iyong yoga mat at magsuot ng komportableng damit. Welcome ang lahat ng antas, hindi kailangan ng karanasan sa yoga.", "Montrez ce pass à votre arrivée. Apportez votre tapis de yoga et portez une tenue confortable. Tous les niveaux sont les bienvenus, aucune expérience du yoga n'est requise.", "Muestra este pase al llegar. Trae tu esterilla de yoga y ropa cómoda. Todos los niveles son bienvenidos, no hace falta experiencia en yoga.", "Mostre este passe ao chegar. Traga seu tapete de ioga e use roupas confortáveis. Todos os níveis são bem-vindos, não é preciso experiência em ioga.", "Tunjukkan pas ini semasa tiba. Bawa tikar yoga anda dan pakai pakaian yang selesa. Semua tahap dialu-alukan, tiada pengalaman yoga diperlukan.", "Zeig diesen Pass bei der Ankunft. Bring deine Yogamatte mit und trag bequeme Kleidung. Alle Niveaus sind willkommen, Yogaerfahrung ist nicht nötig.", "Tunjukkan pass ini saat tiba. Bawa matras yoga dan kenakan pakaian yang nyaman. Semua tingkat dipersilakan, tanpa perlu pengalaman yoga.", "到着したらこのパスをご提示ください。ヨガマットを持参し、動きやすい服装でお越しください。どのレベルの方も歓迎です。ヨガの経験は必要ありません。", "Покажите эту карту по прибытии. Возьмите коврик для йоги и наденьте удобную одежду. Подойдёт любой уровень, опыт в йоге не нужен.", "到达时请出示此凭证。请自带瑜伽垫，穿着舒适的衣物。各种水平均欢迎，无需瑜伽经验。"],
  ["Show this pass on arrival.", "يُرجى إظهار هذه البطاقة عند الوصول.", "پہنچنے پر یہ پاس دکھائیں۔", "पहुँचने पर यह पास दिखाएँ।", "পৌঁছে এই পাসটি দেখান।", "आइपुग्दा यो पास देखाउनुहोस्।", "Ipakita ang pass na ito pagdating.", "Montrez ce pass à votre arrivée.", "Muestra este pase al llegar.", "Mostre este passe ao chegar.", "Tunjukkan pas ini semasa tiba.", "Zeig diesen Pass bei der Ankunft.", "Tunjukkan pass ini saat tiba.", "到着したらこのパスをご提示ください。", "Покажите эту карту по прибытии.", "到达时请出示此凭证。"],
  ["Bike collection: Sharafeyah branch, during working hours; the rental is paid there.", "استلام الدراجة: فرع الشرفية خلال ساعات العمل، ويُدفع الإيجار هناك.", "سائیکل وصولی: شرفیہ برانچ، کام کے اوقات میں؛ کرایہ وہیں ادا ہوگا۔", "साइकिल लेना: शरफ़िया शाखा, कामकाजी समय में; किराया वहीं दिया जाता है।", "সাইকেল সংগ্রহ: শারাফিয়া শাখা, কাজের সময়ে; ভাড়া সেখানেই দিতে হয়।", "साइकल लिने: शराफिया शाखा, कार्य समयमा; भाडा त्यहीँ तिरिन्छ।", "Pagkuha ng bisikleta: Sharafeyah branch, sa oras ng trabaho; doon babayaran ang renta.", "Retrait du vélo : agence de Sharafeyah, aux heures d'ouverture ; la location se paie sur place.", "Recogida de la bici: sucursal de Sharafeyah, en horario de apertura; el alquiler se paga allí.", "Retirada da bicicleta: filial de Sharafeyah, no horário de funcionamento; o aluguel é pago lá.", "Ambil basikal: cawangan Sharafeyah, pada waktu bekerja; sewa dibayar di sana.", "Radausgabe: Filiale Sharafeyah, während der Öffnungszeiten; die Miete wird dort bezahlt.", "Pengambilan sepeda: cabang Sharafeyah, pada jam kerja; sewa dibayar di sana.", "自転車の受け取り：Sharafeyah店、営業時間内。レンタル料金は店舗でお支払いください。", "Получение велосипеда: филиал Sharafeyah, в рабочие часы; прокат оплачивается там же.", "取车：Sharafeyah 门店，营业时间内；租金在店内支付。"],
  ["Register and pay for your race on the KAUST Triathlon registration website: {0}", "التسجيل ودفع رسوم سباقك على موقع تسجيل ترايثلون كاوست: {0}", "اپنی ریس کے لیے KAUST ٹرائتھلون رجسٹریشن ویب سائٹ پر رجسٹر کریں اور ادائیگی کریں: {0}", "अपनी रेस के लिए KAUST ट्रायथलॉन पंजीकरण वेबसाइट पर पंजीकरण और भुगतान करें: {0}", "KAUST ট্রায়াথলন রেজিস্ট্রেশন ওয়েবসাইটে আপনার রেসের জন্য নিবন্ধন ও পেমেন্ট করুন: {0}", "KAUST ट्राइएथलन दर्ता वेबसाइटमा आफ्नो प्रतियोगिताका लागि दर्ता र भुक्तानी गर्नुहोस्: {0}", "Magparehistro at magbayad para sa iyong karera sa registration website ng KAUST Triathlon: {0}", "Inscrivez-vous et payez votre épreuve sur le site d'inscription du KAUST Triathlon : {0}", "Inscríbete y paga tu prueba en la web de inscripción del KAUST Triathlon: {0}", "Inscreva-se e pague sua prova no site de inscrição do KAUST Triathlon: {0}", "Daftar dan bayar untuk perlumbaan anda di laman pendaftaran KAUST Triathlon: {0}", "Melde dich auf der Anmeldeseite des KAUST Triathlon für dein Rennen an und bezahle dort: {0}", "Daftar dan bayar lomba Anda di situs pendaftaran KAUST Triathlon: {0}", "KAUST Triathlonの登録サイトでレースに登録し、お支払いください：{0}", "Зарегистрируйтесь и оплатите гонку на сайте регистрации KAUST Triathlon: {0}", "请在 KAUST Triathlon 报名网站上报名并付款：{0}"],
  ["Not living at KAUST? Apply for your gate pass with the link the organisers send after you register.", "للقادمين من خارج كاوست: يُطلب تصريح الدخول عبر الرابط الذي يرسله المنظمون بعد التسجيل.", "KAUST میں نہیں رہتے؟ رجسٹریشن کے بعد منتظمین کے بھیجے گئے لنک سے گیٹ پاس کے لیے درخواست دیں۔", "KAUST में नहीं रहते? पंजीकरण के बाद आयोजकों के भेजे लिंक से गेट पास के लिए आवेदन करें।", "KAUST-এ থাকেন না? নিবন্ধনের পর আয়োজকদের পাঠানো লিংক দিয়ে গেট পাসের আবেদন করুন।", "KAUST मा बस्नुहुन्न? दर्तापछि आयोजकले पठाउने लिंकबाट गेट पासका लागि आवेदन दिनुहोस्।", "Hindi nakatira sa KAUST? Mag-apply ng gate pass gamit ang link na ipapadala ng mga organizer pagkatapos mong magparehistro.", "Vous n'habitez pas à KAUST ? Demandez votre laissez-passer avec le lien que les organisateurs envoient après l'inscription.", "¿No vives en KAUST? Solicita tu pase de entrada con el enlace que envían los organizadores tras la inscripción.", "Não mora na KAUST? Peça seu passe de entrada pelo link que os organizadores enviam após a inscrição.", "Tidak tinggal di KAUST? Mohon pas pintu masuk melalui pautan yang dihantar penganjur selepas anda mendaftar.", "Du wohnst nicht in KAUST? Beantrage deine Zugangsgenehmigung über den Link, den die Veranstalter nach der Anmeldung schicken.", "Tidak tinggal di KAUST? Ajukan izin masuk lewat tautan yang dikirim penyelenggara setelah Anda mendaftar.", "KAUSTにお住まいでない方は、登録後に主催者から届くリンクで入構許可証を申請してください。", "Не живёте в KAUST? Оформите пропуск по ссылке, которую организаторы пришлют после регистрации.", "不住在 KAUST？请通过主办方在您报名后发送的链接申请入门许可。"],
  // places
  ["Jeddah Corniche Circuit", "حلبة كورنيش جدة", "جدہ کورنیش سرکٹ", "जेद्दा कॉर्निश सर्किट", "জেদ্দা কর্নিশ সার্কিট", "जेद्दा कर्निस सर्किट", "Jeddah Corniche Circuit", "Circuit de la Corniche de Djeddah", "Circuito de la Corniche de Yeda", "Circuito da Corniche de Jidá", "Litar Corniche Jeddah", "Jeddah Corniche Circuit", "Sirkuit Jeddah Corniche", "ジェッダ・コーニッシュ・サーキット", "Трасса Джидда-Корниш", "吉达滨海赛道"],
  ["Jeddah Yacht Club", "نادي جدة لليخوت", "جدہ یاٹ کلب", "जेद्दा यॉट क्लब", "জেদ্দা ইয়ট ক্লাব", "जेद्दा याट क्लब", "Jeddah Yacht Club", "Jeddah Yacht Club", "Jeddah Yacht Club", "Jeddah Yacht Club", "Kelab Kapal Layar Jeddah", "Jeddah Yacht Club", "Jeddah Yacht Club", "ジェッダ・ヨットクラブ", "Яхт-клуб Джидды", "吉达游艇俱乐部"],
  ["KAUST Urban Beach", "شاطئ كاوست", "KAUST اربن بیچ", "KAUST अर्बन बीच", "KAUST আরবান বিচ", "KAUST अर्बन बिच", "KAUST Urban Beach", "KAUST Urban Beach", "KAUST Urban Beach", "KAUST Urban Beach", "KAUST Urban Beach", "KAUST Urban Beach", "KAUST Urban Beach", "KAUST Urban Beach", "KAUST Urban Beach", "KAUST Urban Beach"],
  ["Meeting point", "نقطة التجمع", "ملاقات کا مقام", "मिलने की जगह", "মিলনস্থল", "भेट्ने ठाउँ", "Tagpuan", "Point de rendez-vous", "Punto de encuentro", "Ponto de encontro", "Tempat berkumpul", "Treffpunkt", "Titik kumpul", "集合場所", "Место сбора", "集合地点"],
  ["Your ride is nearby - the Circuit is just ahead", "جولتك قريبة، الحلبة أمامك", "آپ کی سواری قریب ہے، سرکٹ سامنے ہے", "आपकी राइड पास है, सर्किट बस आगे है", "আপনার রাইড কাছেই, সার্কিট সামনেই", "तपाईंको राइड नजिकै छ, सर्किट अगाडि छ", "Malapit na ang ride mo, nasa unahan ang Circuit", "Votre sortie est proche : le circuit est juste devant", "Tu salida está cerca: el circuito está justo delante", "Seu passeio está perto: o circuito fica logo à frente", "Kayuhan anda berdekatan, litar di hadapan", "Deine Fahrt ist in der Nähe – die Rennstrecke liegt direkt vor dir", "Gowes Anda sudah dekat - sirkuit ada di depan", "ライドの会場はすぐ近くです。サーキットは目の前です", "Ваш заезд рядом: трасса прямо впереди", "您的骑行就在附近，赛道就在前方"],
  ["The Circuit is just ahead", "الحلبة أمامك", "سرکٹ سامنے ہے", "सर्किट बस आगे है", "সার্কিট সামনেই", "सर्किट अगाडि छ", "Nasa unahan ang Circuit", "Le circuit est juste devant", "El circuito está justo delante", "O circuito fica logo à frente", "Litar di hadapan", "Die Rennstrecke liegt direkt vor dir", "Sirkuit ada di depan", "サーキットは目の前です", "Трасса прямо впереди", "赛道就在前方"],
  ["Your ride's meeting point is nearby", "نقطة تجمع جولتك قريبة", "آپ کی سواری کا ملاقات کا مقام قریب ہے", "आपकी राइड की मिलने की जगह पास है", "আপনার রাইডের মিলনস্থল কাছেই", "तपाईंको राइडको भेट्ने ठाउँ नजिकै छ", "Malapit na ang tagpuan ng ride mo", "Le point de rendez-vous de votre sortie est proche", "El punto de encuentro de tu salida está cerca", "O ponto de encontro do seu passeio está perto", "Tempat berkumpul kayuhan anda berdekatan", "Der Treffpunkt deiner Fahrt ist in der Nähe", "Titik kumpul gowes Anda sudah dekat", "ライドの集合場所はすぐ近くです", "Место сбора вашего заезда рядом", "您骑行的集合地点就在附近"],
  ["Your meeting point is nearby", "نقطة التجمع قريبة", "آپ کا ملاقات کا مقام قریب ہے", "आपकी मिलने की जगह पास है", "আপনার মিলনস্থল কাছেই", "तपाईंको भेट्ने ठाउँ नजिकै छ", "Malapit na ang tagpuan mo", "Votre point de rendez-vous est proche", "Tu punto de encuentro está cerca", "Seu ponto de encontro está perto", "Tempat berkumpul anda berdekatan", "Dein Treffpunkt ist in der Nähe", "Titik kumpul Anda sudah dekat", "集合場所はすぐ近くです", "Ваше место сбора рядом", "您的集合地点就在附近"],
  // what VoiceOver and the notifications call the pass
  ["Booking {0} - {1}", "الحجز {0} - {1}", "بکنگ {0} - {1}", "बुकिंग {0} - {1}", "বুকিং {0} - {1}", "बुकिङ {0} - {1}", "Booking {0} - {1}", "Réservation {0} - {1}", "Reserva {0} - {1}", "Reserva {0} - {1}", "Tempahan {0} - {1}", "Buchung {0} - {1}", "Pemesanan {0} - {1}", "予約{0} - {1}", "Бронирование {0} - {1}", "预订 {0} - {1}"],
  ["Booking - {0}", "الحجز - {0}", "بکنگ - {0}", "बुकिंग - {0}", "বুকিং - {0}", "बुकिङ - {0}", "Booking - {0}", "Réservation - {0}", "Reserva - {0}", "Reserva - {0}", "Tempahan - {0}", "Buchung - {0}", "Pemesanan - {0}", "予約 - {0}", "Бронирование - {0}", "预订 - {0}"],
  ["Donor {0} - {1}", "المتبرع {0} - {1}", "عطیہ دہندہ {0} - {1}", "दाता {0} - {1}", "দাতা {0} - {1}", "दाता {0} - {1}", "Donor {0} - {1}", "Donneur {0} - {1}", "Donante {0} - {1}", "Doador {0} - {1}", "Penderma {0} - {1}", "Spender {0} - {1}", "Pendonor {0} - {1}", "献血者{0} - {1}", "Донор {0} - {1}", "献血者 {0} - {1}"],
  ["Visitor {0} - {1}", "الزائر {0} - {1}", "مہمان {0} - {1}", "आगंतुक {0} - {1}", "দর্শনার্থী {0} - {1}", "आगन्तुक {0} - {1}", "Bisita {0} - {1}", "Visiteur {0} - {1}", "Visitante {0} - {1}", "Visitante {0} - {1}", "Pelawat {0} - {1}", "Besucher {0} - {1}", "Pengunjung {0} - {1}", "来場者{0} - {1}", "Посетитель {0} - {1}", "访客 {0} - {1}"],
  ["Order MM-{0} - pickup", "الطلب MM-{0} - استلام", "آرڈر MM-{0} - وصولی", "ऑर्डर MM-{0} - पिकअप", "অর্ডার MM-{0} - পিকআপ", "अर्डर MM-{0} - पिकअप", "Order MM-{0} - pagkuha", "Commande MM-{0} - retrait", "Pedido MM-{0} - recogida", "Pedido MM-{0} - retirada", "Pesanan MM-{0} - pengambilan", "Bestellung MM-{0} - Abholung", "Pesanan MM-{0} - pengambilan", "注文MM-{0} - 受け取り", "Заказ MM-{0} - получение", "订单 MM-{0} - 取货"],
  // the store's pickup pass
  ["ORDER", "الطلب", "آرڈر", "ऑर्डर", "অর্ডার", "अर्डर", "ORDER", "COMMANDE", "PEDIDO", "PEDIDO", "PESANAN", "BESTELLUNG", "PESANAN", "注文", "ЗАКАЗ", "订单"],
  ["PICKUP", "الاستلام", "وصولی", "पिकअप", "পিকআপ", "पिकअप", "PAGKUHA", "RETRAIT", "RECOGIDA", "RETIRADA", "PENGAMBILAN", "ABHOLUNG", "PENGAMBILAN", "受け取り", "ПОЛУЧЕНИЕ", "取货"],
  // the member card (2026-12-25); its levels are the app's own words (tier*), "Elite" with the Victory Lap's divisions
  ["MEMBER", "العضو", "رکن", "सदस्य", "সদস্য", "सदस्य", "MIYEMBRO", "MEMBRE", "MIEMBRO", "MEMBRO", "AHLI", "MITGLIED", "ANGGOTA", "メンバー", "УЧАСТНИК", "会员"],
  ["COMMUNITY MEMBER", "عضو المجتمع", "کمیونٹی رکن", "समुदाय सदस्य", "কমিউনিটি সদস্য", "समुदाय सदस्य", "MIYEMBRO NG KOMUNIDAD", "MEMBRE DE LA COMMUNAUTÉ", "MIEMBRO DE LA COMUNIDAD", "MEMBRO DA COMUNIDADE", "AHLI KOMUNITI", "COMMUNITY-MITGLIED", "ANGGOTA KOMUNITAS", "コミュニティメンバー", "УЧАСТНИК СООБЩЕСТВА", "社区会员"],
  ["MEMBER SINCE", "عضو منذ", "رکنیت کا آغاز", "सदस्यता की शुरुआत", "সদস্য হয়েছেন", "सदस्य भएको", "MIYEMBRO MULA", "MEMBRE DEPUIS", "MIEMBRO DESDE", "MEMBRO DESDE", "AHLI SEJAK", "MITGLIED SEIT", "ANGGOTA SEJAK", "メンバー登録", "УЧАСТНИК С", "入会时间"],
  ["LEVEL", "المستوى", "درجہ", "स्तर", "স্তর", "स्तर", "ANTAS", "NIVEAU", "NIVEL", "NÍVEL", "TAHAP", "LEVEL", "LEVEL", "レベル", "УРОВЕНЬ", "等级"],
  ["TITLE", "اللقب", "خطاب", "उपाधि", "উপাধি", "उपाधि", "TITULO", "TITRE", "TÍTULO", "TÍTULO", "GELARAN", "TITEL", "GELAR", "称号", "ТИТУЛ", "称号"],
  ["NEXT RIDE", "الجولة القادمة", "اگلی سواری", "अगली राइड", "পরবর্তী রাইড", "अर्को राइड", "SUSUNOD NA RIDE", "PROCHAINE SORTIE", "PRÓXIMA SALIDA", "PRÓXIMO PASSEIO", "KAYUHAN SETERUSNYA", "NÄCHSTE FAHRT", "GOWES BERIKUTNYA", "次のライド", "СЛЕДУЮЩИЙ ЗАЕЗД", "下次骑行"],
  ["Next ride", "الجولة القادمة", "اگلی سواری", "अगली राइड", "পরবর্তী রাইড", "अर्को राइड", "Susunod na ride", "Prochaine sortie", "Próxima salida", "Próximo passeio", "Kayuhan seterusnya", "Nächste Fahrt", "Gowes berikutnya", "次のライド", "Следующий заезд", "下次骑行"],
  ["No ride booked", "لا توجد جولة محجوزة", "کوئی سواری بک نہیں", "कोई राइड बुक नहीं", "কোনো রাইড বুক করা নেই", "कुनै राइड बुक छैन", "Walang naka-book na ride", "Aucune sortie réservée", "Ninguna salida reservada", "Nenhum passeio reservado", "Tiada kayuhan ditempah", "Keine Fahrt gebucht", "Belum ada gowes yang dipesan", "予約中のライドはありません", "Нет забронированных заездов", "暂无已预订的骑行"],
  ["Your bookings", "حجوزاتك", "آپ کی بکنگز", "आपकी बुकिंग", "আপনার বুকিং", "तपाईंका बुकिङ", "Iyong mga booking", "Vos réservations", "Tus reservas", "Suas reservas", "Tempahan anda", "Deine Buchungen", "Pemesanan Anda", "あなたの予約", "Ваши бронирования", "您的预订"],
  ["Open MicroMobility Experiences", "فتح تجارب مايكروموبيليتي", "MicroMobility Experiences کھولیں", "MicroMobility Experiences खोलें", "MicroMobility Experiences খুলুন", "MicroMobility Experiences खोल्नुहोस्", "Buksan ang MicroMobility Experiences", "Ouvrir MicroMobility Experiences", "Abrir MicroMobility Experiences", "Abrir MicroMobility Experiences", "Buka MicroMobility Experiences", "MicroMobility Experiences öffnen", "Buka MicroMobility Experiences", "MicroMobility Experiencesを開く", "Открыть MicroMobility Experiences", "打开 MicroMobility Experiences"],
  ["MicroMobility member card", "بطاقة عضوية مايكروموبيليتي", "MicroMobility رکنیت کارڈ", "MicroMobility सदस्य कार्ड", "MicroMobility সদস্য কার্ড", "MicroMobility सदस्य कार्ड", "MicroMobility member card", "Carte de membre MicroMobility", "Tarjeta de miembro de MicroMobility", "Cartão de membro MicroMobility", "Kad ahli MicroMobility", "MicroMobility Mitgliedskarte", "Kartu anggota MicroMobility", "MicroMobilityメンバーカード", "Карта участника MicroMobility", "MicroMobility 会员卡"],
  ["Newcomer", "البداية", "نووارد", "नवागंतुक", "নতুন", "नवागन्तुक", "Bagong Dating", "Débutant", "Novato", "Iniciante", "Pemula", "Neuling", "Pendatang baru", "ニューカマー", "Новичок", "新人"],
  ["Regular", "الانتظام", "باقاعدہ", "नियमित", "নিয়মিত", "नियमित", "Regular", "Habitué", "Habitual", "Regular", "Pelanggan tetap", "Stammgast", "Pengunjung tetap", "常連", "Завсегдатай", "常客"],
  ["Pro", "الاحتراف", "پرو", "प्रो", "প্রো", "प्रो", "Pro", "Pro", "Pro", "Pro", "Profesional", "Profi", "Profesional", "達人", "Профи", "高手"],
  ["Legend", "الأسطورة", "لیجنڈ", "लेजेंड", "কিংবদন্তি", "लेजेन्ड", "Alamat", "Légende", "Leyenda", "Lenda", "Legenda", "Legende", "Legenda", "伝説", "Легенда", "传奇"],
  ["STATUS", "الحالة", "صورتحال", "स्थिति", "অবস্থা", "स्थिति", "STATUS", "STATUT", "ESTADO", "SITUAÇÃO", "STATUS", "STATUS", "STATUS", "ステータス", "СТАТУС", "状态"],
  ["SHOWROOM", "صالة العرض", "شوروم", "शोरूम", "শোরুম", "शोरुम", "SHOWROOM", "SHOWROOM", "TIENDA", "SHOWROOM", "BILIK PAMERAN", "SHOWROOM", "SHOWROOM", "ショールーム", "ШОУРУМ", "展厅"],
  ["Ready", "جاهز", "تیار", "तैयार", "প্রস্তুত", "तयार", "Handa na", "Prête", "Listo", "Pronto", "Sedia", "Bereit", "Siap", "準備完了", "Готово", "已就绪"],
  ["Preparing", "قيد التجهيز", "تیار ہو رہا ہے", "तैयार हो रहा है", "প্রস্তুত হচ্ছে", "तयार हुँदैछ", "Inihahanda", "En préparation", "En preparación", "Em preparação", "Sedang disediakan", "In Vorbereitung", "Sedang disiapkan", "準備中", "Готовится", "准备中"],
  ["Awaiting payment", "بانتظار الدفع", "ادائیگی کا انتظار", "भुगतान बाकी", "পেমেন্টের অপেক্ষায়", "भुक्तानी पर्खँदै", "Hinihintay ang bayad", "En attente de paiement", "Pendiente de pago", "Aguardando pagamento", "Menunggu bayaran", "Zahlung ausstehend", "Menunggu pembayaran", "入金待ち", "Ожидает оплаты", "待付款"],
  ["Paid", "مدفوع", "ادا شدہ", "भुगतान हो गया", "পরিশোধিত", "भुक्तानी भयो", "Bayad na", "Payée", "Pagado", "Pago", "Dibayar", "Bezahlt", "Lunas", "支払い済み", "Оплачено", "已付款"],
  ["Ready to collect", "جاهز للاستلام", "وصولی کے لیے تیار", "लेने के लिए तैयार", "সংগ্রহের জন্য প্রস্তুত", "लिन तयार", "Handa nang kunin", "Prête à retirer", "Listo para recoger", "Pronto para retirar", "Sedia untuk diambil", "Abholbereit", "Siap diambil", "受け取り可能", "Готов к выдаче", "可以领取"],
  ["Shipped", "تم الشحن", "روانہ کر دیا گیا", "भेज दिया गया", "পাঠানো হয়েছে", "पठाइयो", "Naipadala", "Expédiée", "Enviado", "Enviado", "Dihantar", "Versendet", "Dikirim", "発送済み", "Отправлен", "已发货"],
  ["Out for delivery", "في الطريق إليك", "ترسیل کے لیے روانہ", "डिलीवरी के लिए निकला", "ডেলিভারির পথে", "डेलिभरीमा", "Ihahatid na", "En cours de livraison", "En reparto", "Saiu para entrega", "Dalam penghantaran", "In Zustellung", "Dalam pengantaran", "配達中", "Доставляется", "派送中"],
  ["Collected", "تم الاستلام", "وصول ہو گیا", "ले लिया गया", "সংগ্রহ করা হয়েছে", "लिइयो", "Nakuha na", "Retirée", "Recogido", "Retirado", "Telah diambil", "Abgeholt", "Sudah diambil", "受け取り済み", "Получен", "已领取"],
  ["Cancelled", "ملغي", "منسوخ", "रद्द", "বাতিল", "रद्द", "Kinansela", "Annulée", "Cancelado", "Cancelado", "Dibatalkan", "Storniert", "Dibatalkan", "キャンセル済み", "Отменено", "已取消"],
  ["Refunded", "مسترد", "رقم واپس", "धनवापसी हो गई", "টাকা ফেরত দেওয়া হয়েছে", "फिर्ता गरियो", "Na-refund", "Remboursée", "Reembolsado", "Reembolsado", "Dibayar balik", "Erstattet", "Dana dikembalikan", "返金済み", "Деньги возвращены", "已退款"],
  ["Jeddah", "جدة", "جدہ", "जेद्दा", "জেদ্দা", "जेद्दा", "Jeddah", "Djeddah", "Yeda", "Jidá", "Jeddah", "Dschidda", "Jeddah", "ジェッダ", "Джидда", "吉达"],
  ["Pickup", "الاستلام", "وصولی", "पिकअप", "পিকআপ", "पिकअप", "Pagkuha", "Retrait", "Recogida", "Retirada", "Pengambilan", "Abholung", "Pengambilan", "受け取り", "Получение", "取货"],
  ["In this order", "في هذا الطلب", "اس آرڈر میں", "इस ऑर्डर में", "এই অর্ডারে", "यो अर्डरमा", "Nasa order na ito", "Dans cette commande", "En este pedido", "Neste pedido", "Dalam pesanan ini", "In dieser Bestellung", "Dalam pesanan ini", "この注文の内容", "В этом заказе", "此订单包含"],
  ["Showroom", "صالة العرض", "شوروم", "शोरूम", "শোরুম", "शोरुम", "Showroom", "Showroom", "Tienda", "Showroom", "Bilik pameran", "Showroom", "Showroom", "ショールーム", "Шоурум", "展厅"],
  ["Your order", "طلبك", "آپ کا آرڈر", "आपका ऑर्डर", "আপনার অর্ডার", "तपाईंको अर्डर", "Iyong order", "Votre commande", "Tu pedido", "Seu pedido", "Pesanan anda", "Deine Bestellung", "Pesanan Anda", "注文内容", "Ваш заказ", "您的订单"],
  ["Open your order", "فتح طلبك", "اپنا آرڈر کھولیں", "अपना ऑर्डर खोलें", "আপনার অর্ডার খুলুন", "आफ्नो अर्डर खोल्नुहोस्", "Buksan ang order mo", "Ouvrir votre commande", "Abrir tu pedido", "Abrir seu pedido", "Buka pesanan anda", "Bestellung öffnen", "Buka pesanan Anda", "注文を開く", "Открыть заказ", "打开您的订单"],
  ["At the showroom", "في صالة العرض", "شوروم پر", "शोरूम पर", "শোরুমে", "शोरुममा", "Sa showroom", "Au showroom", "En la tienda", "No showroom", "Di bilik pameran", "Im Showroom", "Di showroom", "ショールーム", "В шоуруме", "在展厅"],
  ["I'm here", "وصلت", "میں پہنچ گیا ہوں", "मैं पहुँच गया हूँ", "আমি পৌঁছেছি", "म आइपुगें", "Nandito na ako", "Je suis là", "Ya estoy aquí", "Cheguei", "Saya sudah sampai", "Ich bin da", "Saya sudah di sini", "到着しました", "Я на месте", "我到了"],
  ["Show this pass at the counter when you collect your order.", "يُرجى إظهار هذه البطاقة عند الكاونتر لاستلام الطلب.", "آرڈر لیتے وقت کاؤنٹر پر یہ پاس دکھائیں۔", "ऑर्डर लेते समय काउंटर पर यह पास दिखाएँ।", "অর্ডার নেওয়ার সময় কাউন্টারে এই পাসটি দেখান।", "अर्डर लिँदा काउन्टरमा यो पास देखाउनुहोस्।", "Ipakita ang pass na ito sa counter pagkuha mo ng order.", "Montrez ce pass au comptoir pour retirer votre commande.", "Muestra este pase en el mostrador al recoger tu pedido.", "Mostre este passe no balcão ao retirar seu pedido.", "Tunjukkan pas ini di kaunter semasa mengambil pesanan anda.", "Zeig diesen Pass am Tresen, wenn du deine Bestellung abholst.", "Tunjukkan pass ini di konter saat mengambil pesanan Anda.", "注文を受け取るときに、カウンターでこのパスをご提示ください。", "Покажите эту карту на кассе, когда будете забирать заказ.", "领取订单时，请在柜台出示此凭证。"],
];
const TABLE = new Map(ROWS.map((r) => [r[0], r]));
export const PASS_STRINGS_COUNT = ROWS.length;
/** The rider's language as one of the sixteen, else English. */
export function passLang(v) {
  const l = String(v || "").trim().toLowerCase().slice(0, 5).replace(/[-_].*$/, "");
  return PASS_LANGS.includes(l) ? l : "en";
}
/** The English words in `lang`, with {0}, {1} filled in. Words not in the table stay as they are (names, titles). */
export function tr(lang, en, ...args) {
  const row = TABLE.get(en);
  const i = COLS.indexOf(lang);
  const s = row && i >= 0 ? row[i + 1] || en : en;
  return s.replace(/\{(\d)\}/g, (_, n) => (args[+n] == null ? "" : String(args[+n])));
}
/** Is this English text one the table carries (for the specs: every word a pass prints is translated). */
export function trKnown(en) { return TABLE.has(en); }
// Intl in every language but English, which keeps the pass's own short forms ("Sat 12 Dec", "6:30 PM"): Gregorian,
// Western digits, Filipino as Intl names it.
const _loc = (lang) => `${lang === "tl" ? "fil" : lang}-u-nu-latn-ca-gregory`;
const _fmt = (lang, opts, d) => { try { return new Intl.DateTimeFormat(_loc(lang), { timeZone: "UTC", ...opts }).format(d); } catch { return ""; } };
/** Minutes after midnight as a 12-hour clock time ("6:30 PM"; "6:30 م" in Arabic). */
export function fmtTime(lang, min) {
  if (min == null || !Number.isFinite(min)) return "";
  const h24 = Math.floor(min / 60) % 24, m = ((min % 60) + 60) % 60;
  if (lang === "en") return `${h24 % 12 === 0 ? 12 : h24 % 12}:${String(m).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`;
  return _fmt(lang, { hour: "numeric", minute: "2-digit", hour12: true }, new Date(Date.UTC(2000, 0, 1, h24, m))) || fmtTime("en", min);
}
const _isoDay = (iso) => { const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(iso || "").trim()); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)) : null; };
const EN_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "Sat 12 Dec" from an ISO day; "" when it is not one. */
export function fmtDayShort(lang, iso) {
  const d = _isoDay(iso);
  if (!d) return "";
  if (lang === "en") return `${EN_DAYS[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${EN_MONTHS[d.getUTCMonth()].slice(0, 3)}`;
  return _fmt(lang, { weekday: "short", day: "numeric", month: "short" }, d) || fmtDayShort("en", iso);
}
/** "Sep 2026" from an ISO day: the month a member joined. */
export function fmtMonth(lang, iso) {
  const d = _isoDay(iso);
  if (!d) return "";
  if (lang === "en") return `${EN_MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`;
  return _fmt(lang, { month: "short", year: "numeric" }, d) || fmtMonth("en", iso);
}
/** "Saturday 12 December 2026" from an ISO day; "" when it is not one. */
export function fmtDayLong(lang, iso) {
  const d = _isoDay(iso);
  if (!d) return "";
  if (lang === "en") return `${EN_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${EN_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return _fmt(lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" }, d) || fmtDayLong("en", iso);
}
/** An amount in riyals ("SAR 75"; "75 ر.س." in Arabic). */
export function fmtSar(lang, n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  const en = `SAR ${Number.isInteger(v) ? v : v.toFixed(2)}`; // 57.50, never 57.5, as the app's _sar and the other languages
  if (lang === "en") return en;
  try { return new Intl.NumberFormat(_loc(lang), { style: "currency", currency: "SAR", minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 }).format(v).replace(/[‎‏]/g, ""); } catch { return en; }
}
// The words of one pass in English against the same pass in another language: { English: other } for every
// label, value, link text, lock-screen line, barcode text and description that differs.
const _FIELD_SETS = ["headerFields", "primaryFields", "secondaryFields", "auxiliaryFields", "backFields"];
export function passDiff(en, other) {
  const out = new Map();
  const add = (a, b) => { if (typeof a === "string" && typeof b === "string" && a && a !== b && !out.has(a)) out.set(a, b); };
  add(en.description, other.description);
  (en.locations || []).forEach((l, i) => add(l.relevantText, other.locations && other.locations[i] && other.locations[i].relevantText));
  const style = ["eventTicket", "generic", "boardingPass", "coupon", "storeCard"].find((s) => en[s]);
  if (style) for (const set of _FIELD_SETS) {
    const a = en[style][set] || [], b = (other[style] && other[style][set]) || [];
    a.forEach((f, i) => { const g = b[i] || {}; if (g.key !== f.key) return; add(f.label, g.label); add(f.value, g.value); add(f.attributedValue, g.attributedValue); });
  }
  return out;
}
// A pass.strings file ("English" = "other";), UTF-16 with its byte-order mark, as Apple's strings files are read.
export function stringsFile(map) {
  const q = (s) => `"${String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;
  const text = [...map].map(([k, v]) => `${q(k)} = ${q(v)};`).join("\n") + "\n";
  const out = new Uint8Array(2 + text.length * 2);
  out[0] = 0xff; out[1] = 0xfe;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); out[2 + i * 2] = c & 0xff; out[3 + i * 2] = c >> 8; }
  return out;
}
// The lproj folders a pass ships. Filipino is "fil" to iOS and "tl" to the app: both are shipped.
// Chinese is written in the simplified characters, "zh-Hans" to iOS.
export const LPROJ = { en: ["en"], ar: ["ar"], ur: ["ur"], hi: ["hi"], bn: ["bn"], ne: ["ne"], tl: ["fil", "tl"], fr: ["fr"], es: ["es"], pt: ["pt"], ms: ["ms"], de: ["de"], id: ["id"], ja: ["ja"], ru: ["ru"], zh: ["zh-Hans"] };
/** Every lproj file of a pass: build(lang) makes the pass in that language; riderLang is what en.lproj carries. */
export function lprojFiles(build, riderLang) {
  const en = build("en");
  const files = {};
  const maps = {};
  for (const lang of PASS_LANGS) maps[lang] = lang === "en" ? new Map() : passDiff(en, build(lang));
  for (const lang of PASS_LANGS) {
    const m = lang === "en" ? maps[riderLang] || maps.en : maps[lang];
    for (const dir of LPROJ[lang]) files[`${dir}.lproj/pass.strings`] = stringsFile(m);
  }
  return { pass: en, files };
}

// POST /api/google-wallet {customerId, token, bookingId, groupIds?, lang?} -> {ok, url}
// The rider's booking as a Google Wallet event ticket (2026-09-28; a generic pass until 2026-12-09, now in the rider's
// language and its event's colours), the Android half of the Apple
// pass in wallet-pass.js: the booking is read through the token-checked my_bookings RPC with the
// caller's own id and session token, so a rider can only ever hold a pass for their own booking,
// and the pass is a signed "save to wallet" JWT (RS256, the issuer's service account key) that
// carries the object's id once the REST API holds the class and object (created or updated on each tap), else the class
// and the object inline, which Google creates on save. The QR carries the same MMC- reference the desk scanner reads.
// GET /api/google-wallet?ready answers { ok } (200) or 501, signing nothing: the app asks it once per page
// before it offers Add to Google Wallet (2026-10-24).
// GET /api/google-wallet?selftest signs a fixed payload and answers { ok }, so a deploy is checked
// without a booking; the issuer, the account and any setting that is missing go to the function's log,
// not into the public answer (2026-10-05). Configuration (Pages env): GOOGLE_WALLET_ISSUER_ID, and the service account as
// either GOOGLE_WALLET_SA_JSON (the key file Google Cloud downloads, pasted whole) or
// GOOGLE_WALLET_SA_EMAIL + GOOGLE_WALLET_SA_KEY_PEM (its client_email and PKCS#8 private_key; the key
// may keep the file's escaped "\n" line breaks); optional SUPABASE_URL, SUPABASE_ANON_KEY (required).
// Without them the function answers 501 and the app hides its button.
const SUPA_DEFAULT = "https://qpffkzmsfyilicwcsszz.supabase.co";
// A legacy key is a token and goes in Authorization too; a publishable or secret key (sb_...) goes in apikey alone (2026-12-26).
const keyAuth = (k) => (String(k).startsWith('eyJ') ? { Authorization: `Bearer ${k}` } : {});
const SAVE_URL = "https://pay.google.com/gp/v/save/";
// Each database read gives up after this long, so a slow database answers 503 instead of holding the rider's button.
const SUPA_TIMEOUT_MS = 6000;
const KIND_NAMES = { blood: "MicroMobility Blood Donation", yoga: "Hatha Yoga for Cyclists", farm: "Farm House Night", ktri: "KAUST Triathlon", paint: "Tee Painting Workshop", wed: "Wednesday Community Ride", fri: "Friday Ride", tyouth: "Triathlon Youth Session", jcc: "Open Sports Day", saturday: "Saturday Social Ride", petromin: "Petromin ride", swim: "Swim session", workshop: "T100 Triathlon Prep", snd96: "Saudi National Day 96 Ride", runher: "Run for Her", event: "Event", vlap: "Victory Lap", defe5k: "DEFE 5KM Run", testride: "Test ride" };
// The kinds that hand out no bike (the app's KIND_TRAITS bike:false): their pass names no bike and no
// riders (the owner, 2026-10-18: "make sure all non-cycling related sessions dont include anything about
// cycling anywhere").
const NO_BIKE = { swim: true, workshop: true, event: true, runher: true, vlap: true, defe5k: true, blood: true, yoga: true, farm: true, ktri: true, paint: true };
// Each kind in its own colours (2026-12-09, the owner's rule that every pass wears its event's theme): Google draws one
// colour, so a kind whose Apple pass is white takes its accent (the Apple pass's label colour), and a dark one its field.
const KIND_COLOURS = { jcc: "#06346F", saturday: "#0B3D2C", saturday_member: "#045C38", wed: "#2F4D68", fri: "#9A3412", tyouth: "#005A2C", petromin: "#A33B2E", swim: "#0D7D8F", workshop: "#0F3F3C", snd96: "#002628", runher: "#C2416E", event: "#7C3AED", vlap: "#5B3FD6", defe5k: "#A22B63", blood: "#A00F33", blood_visitor: "#BE123C", yoga: "#7E3F98", farm: "#1C1410", ktri: "#1565B4", paint: "#C7362B", testride: "#3F3F46" }; // the dark grounds and accents of the session themes (2026-12-30)
// The pass in the rider's language (2026-12-09): the sixteen languages of the app. defaultValue is the rider's own; the
// others ride along as translatedValues, so a phone set to one of them shows that one (English is left out when the rider
// chose another, so an English phone keeps the rider's choice, as the Apple pass's en.lproj does).
const LANGS = ["en", "ar", "ur", "hi", "bn", "ne", "tl", "fr", "es", "pt", "ms", "de", "id", "ja", "ru", "zh"];
const WORDS = {
  //        en, ar, ur, hi, bn, ne, tl, fr, es, pt, ms, de, id, ja, ru, zh
  ref: ["Reference", "المرجع", "حوالہ", "संदर्भ", "রেফারেন্স", "सन्दर्भ", "Reference", "Référence", "Referencia", "Referência", "Rujukan", "Referenznummer", "No. referensi", "受付番号", "Номер заявки", "编号"],
  when: ["When", "الموعد", "وقت", "कब", "কখন", "कहिले", "Kailan", "Quand", "Cuándo", "Quando", "Bila", "Wann", "Kapan", "日時", "Когда", "时间"],
  num: ["Booking no.", "رقم الحجز", "بکنگ نمبر", "बुकिंग नं.", "বুকিং নং", "बुकिङ नं.", "Blg. ng booking", "N° de réservation", "N.º de reserva", "N.º da reserva", "No. tempahan", "Buchungsnr.", "No. pemesanan", "予約番号", "№ брони", "预订号"],
  nums: ["Booking numbers", "أرقام الحجز", "بکنگ نمبرز", "बुकिंग नंबर", "বুকিং নম্বরগুলো", "बुकिङ नम्बरहरू", "Mga blg. ng booking", "Numéros de réservation", "Números de reserva", "Números da reserva", "Nombor tempahan", "Buchungsnummern", "Nomor pemesanan", "予約番号", "Номера брони", "预订号"],
  Rider: ["Rider", "المشارك", "سوار", "राइडर", "রাইডার", "राइडर", "Rider", "Cycliste", "Ciclista", "Ciclista", "Penunggang", "Fahrer", "Pesepeda", "乗り手", "Велосипедист", "骑士"],
  Riders: ["Riders", "المشاركون", "سوار", "राइडर्स", "রাইডাররা", "राइडरहरू", "Mga rider", "Cyclistes", "Ciclistas", "Ciclistas", "Para penunggang", "Fahrer", "Pesepeda", "ライダー", "Велосипедисты", "骑行者"],
  Runner: ["Runner", "العدّاء", "رنر", "धावक", "দৌড়বিদ", "धावक", "Runner", "Coureur", "Corredor", "Corredor", "Pelari", "Läufer", "Pelari", "ランナー", "Бегун", "跑者"],
  Runners: ["Runners", "العدّاؤون", "رنرز", "धावकगण", "দৌড়বিদরা", "धावकहरू", "Mga runner", "Coureurs", "Corredores", "Corredores", "Para pelari", "Läufer", "Pelari", "ランナー", "Бегуны", "跑者"],
  Athlete: ["Athlete", "الرياضي", "ایتھلیٹ", "एथलीट", "অ্যাথলিট", "खेलाडी", "Atleta", "Athlète", "Atleta", "Atleta", "Atlet", "Athlet", "Atlet", "選手", "Атлет", "运动员"],
  Athletes: ["Athletes", "الرياضيون", "ایتھلیٹس", "एथलीटगण", "অ্যাথলিটরা", "खेलाडीहरू", "Mga atleta", "Athlètes", "Atletas", "Atletas", "Para atlet", "Athleten", "Atlet", "選手", "Атлеты", "运动员"],
  Participant: ["Participant", "المشارك", "شریک", "प्रतिभागी", "অংশগ্রহণকারী", "सहभागी", "Kalahok", "Participant", "Participante", "Participante", "Peserta", "Teilnehmer", "Peserta", "参加者", "Участник", "参与者"],
  Participants: ["Participants", "المشاركون", "شرکاء", "प्रतिभागीगण", "অংশগ্রহণকারীরা", "सहभागीहरू", "Mga kalahok", "Participants", "Participantes", "Participantes", "Para peserta", "Teilnehmer", "Peserta", "参加者", "Участники", "参与者"],
  role: ["Role", "الصفة", "کردار", "भूमिका", "ভূমিকা", "भूमिका", "Tungkulin", "Rôle", "Rol", "Função", "Peranan", "Stelle", "Posisi", "職種", "Должность", "职位"],
  Donor: ["Donor", "متبرع", "عطیہ دہندہ", "दाता", "দাতা", "दाता", "Donor", "Donneur", "Donante", "Doador", "Penderma", "Spender", "Pendonor", "ドナー", "Донор", "献血者"],
  Visitor: ["Visitor", "زائر", "مہمان", "आगंतुक", "দর্শনার্থী", "आगन्तुक", "Bisita", "Visiteur", "Visitante", "Visitante", "Pelawat", "Besucher", "Pengunjung", "来場者", "Посетитель", "访客"],
  // the Victory Lap's races and divisions (the app's words, 2026-12-25)
  "vlRace_ws": ["Women’s Singles", "فردي السيدات", "خواتین سنگلز", "महिला सिंगल्स", "নারী সিঙ্গেলস", "महिला सिंगल्स", "Babae, Isahan", "Simple femmes", "Individual femenino", "Individual feminino", "Perseorangan wanita", "Damen-Einzel", "Tunggal putri", "女子シングルス", "Женский одиночный разряд", "女子单人"],
  "vlRace_ms": ["Men’s Singles", "فردي الرجال", "مردوں کے سنگلز", "पुरुष सिंगल्स", "পুরুষ সিঙ্গেলস", "पुरुष सिंगल्स", "Lalaki, Isahan", "Simple hommes", "Individual masculino", "Individual masculino", "Perseorangan lelaki", "Herren-Einzel", "Tunggal putra", "男子シングルス", "Мужской одиночный разряд", "男子单人"],
  "vlRace_wd": ["Women’s Doubles", "زوجي السيدات", "خواتین ڈبلز", "महिला डबल्स", "নারী ডাবলস", "महिला डबल्स", "Babae, Dalawahan", "Double femmes", "Dobles femenino", "Duplas femininas", "Beregu wanita", "Damen-Doppel", "Ganda putri", "女子ダブルス", "Женский парный разряд", "女子双人"],
  "vlRace_md": ["Men’s Doubles", "زوجي الرجال", "مردوں کے ڈبلز", "पुरुष डबल्स", "পুরুষ ডাবলস", "पुरुष डबल्स", "Lalaki, Dalawahan", "Double hommes", "Dobles masculino", "Duplas masculinas", "Beregu lelaki", "Herren-Doppel", "Ganda putra", "男子ダブルス", "Мужской парный разряд", "男子双人"],
  "vlRace_xd": ["Mixed Doubles", "زوجي مختلط", "مکسڈ ڈبلز", "मिक्स्ड डबल्स", "মিক্সড ডাবলস", "मिश्रित डबल्स", "Halo, Dalawahan", "Double mixte", "Dobles mixto", "Duplas mistas", "Beregu campuran", "Mixed-Doppel", "Ganda campuran", "ミックスダブルス", "Смешанный парный разряд", "混合双人"],
  "vlDiv_so": ["Sprint Open", "سبرنت مفتوح", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open", "Sprint Open"],
  "vlDiv_sp": ["Sprint", "سبرنت", "Sprint", "Sprint", "Sprint", "Sprint", "Sprint", "Sprint", "Sprint", "Sprint", "Sprint", "Sprint", "Sprint", "Sprint", "Sprint", "Sprint"], // the second edition's name for the short race
  "vlDiv_se": ["Sprint Elite", "سبرنت النخبة", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite", "Sprint Elite"],
  "vlDiv_op": ["Open", "مفتوح", "Open", "Open", "Open", "Open", "Open", "Open", "Open", "Open", "Open", "Offen", "Buka", "開く", "Открыть", "打开"],
  "vlDiv_el": ["Elite", "النخبة", "Elite", "Elite", "Elite", "Elite", "Elite", "Elite", "Elite", "Elite", "Elite", "Elite", "Elit", "精鋭", "Элита", "精英"],
  "vlTeamCode": ["Team code", "رمز الفريق", "ٹیم کوڈ", "टीम कोड", "টিম কোড", "टोली कोड", "Code ng koponan", "Code d’équipe", "Código de equipo", "Código da equipe", "Kod pasukan", "Teamcode", "Kode tim", "チームコード", "Код команды", "队伍代码"],
  race: ["Race", "السباق", "ریس", "रेस", "রেস", "प्रतियोगिता", "Karera", "Épreuve", "Prueba", "Prova", "Perlumbaan", "Rennen", "Lomba", "レース", "Забег", "比赛"],
  bike: ["Bike", "الدراجة", "سائیکل", "साइकिल", "সাইকেল", "साइकल", "Bisikleta", "Vélo", "Bici", "Bicicleta", "Basikal", "Rad", "Sepeda", "バイク", "Велоэтап", "骑行"],
  route: ["Route", "المسار", "راستہ", "रूट", "রুট", "रुट", "Ruta", "Parcours", "Ruta", "Percurso", "Laluan", "Strecke", "Rute", "ルート", "Маршрут", "路线"],
  Locker: ["Locker", "الخزانة", "لاکر", "लॉकर", "লকার", "लकर", "Locker", "Casier", "Taquilla", "Armário", "Loker", "Schließfach", "Loker", "ロッカー", "Шкафчик", "储物柜"],
  Lockers: ["Lockers", "الخزائن", "لاکرز", "लॉकर्स", "লকারগুলো", "लकरहरू", "Mga locker", "Casiers", "Taquillas", "Armários", "Loker-loker", "Schließfächer", "Loker", "ロッカー", "Шкафчики", "储物柜"],
  gather: ["Gathering {0} · starts {1}", "التجمع {0} · البدء {1}", "اجتماع {0} · آغاز {1}", "इकट्ठा {0} · शुरू {1}", "জমায়েত {0} · শুরু {1}", "भेला {0} · सुरु {1}", "Pagtitipon {0} · simula {1}", "Rassemblement {0} · début {1}", "Reunión {0} · inicio {1}", "Encontro {0} · início {1}", "Berkumpul {0} · mula {1}", "Treffen {0} · Start {1}", "Berkumpul {0} · mulai {1}", "集合 {0} · 開始 {1}", "Сбор {0} · старт {1}", "集合 {0} · 开始 {1}"],
  // the member card (2026-12-25), in the Apple card's words; "changed" heads the note a moved session leaves on a pass
  member: ["Member", "عضو", "رکن", "सदस्य", "সদস্য", "सदस्य", "Miyembro", "Membre", "Miembro", "Membro", "Ahli", "Mitglied", "Anggota", "メンバー", "Участник", "会员"],
  communityMember: ["Community Member", "عضو المجتمع", "کمیونٹی رکن", "समुदाय सदस्य", "কমিউনিটি সদস্য", "समुदाय सदस्य", "Miyembro ng Komunidad", "Membre de la communauté", "Miembro de la comunidad", "Membro da comunidade", "Ahli Komuniti", "Community-Mitglied", "Anggota Komunitas", "コミュニティメンバー", "Участник сообщества", "社区会员"],
  memberCard: ["MicroMobility member card", "بطاقة عضوية مايكروموبيليتي", "MicroMobility رکنیت کارڈ", "MicroMobility सदस्य कार्ड", "MicroMobility সদস্য কার্ড", "MicroMobility सदस्य कार्ड", "MicroMobility member card", "Carte de membre MicroMobility", "Tarjeta de miembro de MicroMobility", "Cartão de membro MicroMobility", "Kad ahli MicroMobility", "MicroMobility Mitgliedskarte", "Kartu anggota MicroMobility", "MicroMobilityメンバーカード", "Карта участника MicroMobility", "MicroMobility 会员卡"],
  level: ["Level", "المستوى", "درجہ", "स्तर", "স্তর", "स्तर", "Antas", "Niveau", "Nivel", "Nível", "Tahap", "Level", "Level", "レベル", "Уровень", "等级"],
  title: ["Title", "اللقب", "خطاب", "उपाधि", "উপাধি", "उपाधि", "Titulo", "Titre", "Título", "Título", "Gelaran", "Titel", "Gelar", "称号", "Титул", "称号"],
  next: ["Next ride", "الجولة القادمة", "اگلی سواری", "अगली राइड", "পরবর্তী রাইড", "अर्को राइड", "Susunod na ride", "Prochaine sortie", "Próxima salida", "Próximo passeio", "Kayuhan seterusnya", "Nächste Fahrt", "Gowes berikutnya", "次のライド", "Следующий заезд", "下次骑行"],
  noNext: ["No ride booked", "لا توجد جولة محجوزة", "کوئی سواری بک نہیں", "कोई राइड बुक नहीं", "কোনো রাইড বুক করা নেই", "कुनै राइड बुक छैन", "Walang naka-book na ride", "Aucune sortie réservée", "Ninguna salida reservada", "Nenhum passeio reservado", "Tiada kayuhan ditempah", "Keine Fahrt gebucht", "Belum ada gowes yang dipesan", "予約中のライドはありません", "Нет забронированных заездов", "暂无已预订的骑行"],
  changed: ["Changed", "تغيير", "تبدیلی", "बदलाव", "পরিবর্তন", "परिवर्तन", "May pagbabago", "Modification", "Cambio", "Alteração", "Perubahan", "Geändert", "Berubah", "変更あり", "Изменено", "有变更"],
  Newcomer: ["Newcomer", "البداية", "نووارد", "नवागंतुक", "নতুন", "नवागन्तुक", "Bagong Dating", "Débutant", "Novato", "Iniciante", "Pemula", "Neuling", "Pendatang baru", "ニューカマー", "Новичок", "新人"],
  Regular: ["Regular", "الانتظام", "باقاعدہ", "नियमित", "নিয়মিত", "नियमित", "Regular", "Habitué", "Habitual", "Regular", "Pelanggan tetap", "Stammgast", "Pengunjung tetap", "常連", "Завсегдатай", "常客"],
  Pro: ["Pro", "الاحتراف", "پرو", "प्रो", "প্রো", "प्रो", "Pro", "Pro", "Pro", "Pro", "Profesional", "Profi", "Profesional", "達人", "Профи", "高手"],
  Elite: ["Elite", "النخبة", "ایلیٹ", "एलीट", "এলিট", "एलिट", "Elite", "Élite", "Élite", "Elite", "Elit", "Elite", "Elite", "エリート", "Элита", "精英"],
  Legend: ["Legend", "الأسطورة", "لیجنڈ", "लेजेंड", "কিংবদন্তি", "लेजेन्ड", "Alamat", "Légende", "Leyenda", "Lenda", "Legenda", "Legende", "Legenda", "伝説", "Легенда", "传奇"],
  mine: ["My bookings", "حجوزاتي", "میری بکنگز", "मेरी बुकिंग", "আমার বুকিং", "मेरा बुकिङहरू", "Aking mga booking", "Mes réservations", "Mis reservas", "Minhas reservas", "Tempahan saya", "Meine Buchungen", "Pemesanan saya", "予約一覧", "Мои бронирования", "我的预订"],
  dir: ["Directions", "الاتجاهات", "راستہ", "रास्ता", "দিকনির্দেশ", "बाटो", "Direksyon", "Itinéraire", "Cómo llegar", "Como chegar", "Arah", "Anfahrt", "Petunjuk arah", "経路案内", "Как добраться", "导航"],
  "Jeddah Corniche Circuit": ["Jeddah Corniche Circuit", "حلبة كورنيش جدة", "جدہ کورنیش سرکٹ", "जेद्दा कॉर्निश सर्किट", "জেদ্দা কর্নিশ সার্কিট", "जेद्दा कर्निस सर्किट", "Jeddah Corniche Circuit", "Circuit de la Corniche de Djeddah", "Circuito de la Corniche de Yeda", "Circuito da Corniche de Jidá", "Litar Corniche Jeddah", "Jeddah Corniche Circuit", "Sirkuit Jeddah Corniche", "ジェッダ・コーニッシュ・サーキット", "Трасса Джидда-Корниш", "吉达滨海赛道"],
  "Jeddah Yacht Club": ["Jeddah Yacht Club", "نادي جدة لليخوت", "جدہ یاٹ کلب", "जेद्दा यॉट क्लब", "জেদ্দা ইয়ট ক্লাব", "जेद्दा याट क्लब", "Jeddah Yacht Club", "Jeddah Yacht Club", "Jeddah Yacht Club", "Jeddah Yacht Club", "Kelab Kapal Layar Jeddah", "Jeddah Yacht Club", "Jeddah Yacht Club", "ジェッダ・ヨットクラブ", "Яхт-клуб Джидды", "吉达游艇俱乐部"],
  "Meeting point": ["Meeting point", "نقطة التجمع", "ملاقات کا مقام", "मिलने की जगह", "মিলনস্থল", "भेट्ने ठाउँ", "Tagpuan", "Point de rendez-vous", "Punto de encuentro", "Ponto de encontro", "Tempat berkumpul", "Treffpunkt", "Titik kumpul", "集合場所", "Место сбора", "集合地点"],
};
const passLang = (v) => { const l = String(v || "").trim().toLowerCase().replace(/[-_].*$/, ""); return LANGS.includes(l) ? l : "en"; };
const word = (lang, k, ...a) => { const row = WORDS[k]; const s = row ? row[LANGS.indexOf(lang)] || row[0] : k; return s.replace(/\{(\d)\}/g, (_, n) => String(a[+n] == null ? "" : a[+n])); };
// Google's language tags: Filipino is "fil"
const gTag = (lang) => (lang === "tl" ? "fil" : lang === "zh" ? "zh-CN" : lang);
// A LocalizedString: make(lang) gives the words in one language
function localized(lang, make) {
  const def = make(lang);
  const others = LANGS.filter((l) => l !== lang && !(l === "en" && lang !== "en"))
    .map((l) => ({ language: gTag(l), value: make(l) })).filter((x) => x.value && x.value !== def);
  return { defaultValue: { language: gTag(lang), value: def }, ...others.length ? { translatedValues: others } : {} };
}
// The same words for something every rider of a session shares (the class, mm_s_<session>): English by default and every
// other language beside it, so the class does not take the language of whoever tapped last (full review 2026-12-22: an
// Arabic rider's tap turned an English rider's saved venue Arabic).
function localizedAll(make) {
  const def = make("en");
  const others = LANGS.filter((l) => l !== "en").map((l) => ({ language: gTag(l), value: make(l) })).filter((x) => x.value && x.value !== def);
  return { defaultValue: { language: "en", value: def }, ...others.length ? { translatedValues: others } : {} };
}
// Dates and times on the 12-hour clock, Gregorian, Western digits in every language (the app's _dtf rule)
const _loc = (lang) => `${lang === "tl" ? "fil" : lang === "en" ? "en-GB" : lang}-u-nu-latn-ca-gregory`;
function fmtTime(lang, min) {
  if (min == null) return "";
  const h = Math.floor(min / 60) % 24, m = min % 60;
  if (lang === "en") return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  try { return new Intl.DateTimeFormat(_loc(lang), { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "UTC" }).format(new Date(Date.UTC(2000, 0, 1, h, m))); } catch { return fmtTime("en", min); }
}
function fmtDay(lang, iso) {
  const d = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(iso || ""));
  if (!d) return "";
  try { return new Intl.DateTimeFormat(_loc(lang), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(+d[1], +d[2] - 1, +d[3], 12))).replace(/,/g, lang === "en" ? "" : ","); } catch { return String(iso); }
}

function json(o, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
// The service account: the two separate settings win; otherwise they are read out of the key file.
function account(env) {
  let email = env.GOOGLE_WALLET_SA_EMAIL, pem = env.GOOGLE_WALLET_SA_KEY_PEM;
  if ((!email || !pem) && env.GOOGLE_WALLET_SA_JSON) {
    try { const j = JSON.parse(env.GOOGLE_WALLET_SA_JSON); email = email || j.client_email; pem = pem || j.private_key; } catch { /* not the key file */ }
  }
  return { email: email ? String(email).trim() : "", pem: pem || "" };
}
function configured(env) { const a = account(env); return !!(env.GOOGLE_WALLET_ISSUER_ID && a.email && a.pem); }
function missing(env) {
  const a = account(env), out = [];
  if (!env.GOOGLE_WALLET_ISSUER_ID) out.push("GOOGLE_WALLET_ISSUER_ID");
  if (!a.email || !a.pem) out.push(env.GOOGLE_WALLET_SA_JSON ? "GOOGLE_WALLET_SA_JSON (client_email and private_key)" : "GOOGLE_WALLET_SA_JSON (or GOOGLE_WALLET_SA_EMAIL + GOOGLE_WALLET_SA_KEY_PEM)");
  return out;
}
function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
async function importKey(pem) {
  // A key copied out of the JSON file keeps its escaped line breaks ("\n") and maybe its quotes.
  const body = String(pem || "").replace(/\\n/g, "\n").replace(/^\s*"|"\s*$/g, "").replace(/-----(BEGIN|END)[A-Z ]*-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}
async function signJwt(env, payload) {
  const key = await importKey(account(env).pem);
  const data = `${enc({ alg: "RS256", typ: "JWT" })}.${enc(payload)}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(data));
  return `${data}.${b64url(new Uint8Array(sig))}`;
}
// The ride's clock, from bike_slots._time ("21:00 - 23:00"); null when the session carries none.
function rideTime(sess) {
  try { const t = JSON.parse(sess && sess.bike_slots || "{}")._time; return typeof t === "string" && /^\d{1,2}:\d{2}/.test(t) ? t : null; } catch { return null; }
}
function rideKind(sess) {
  const k = sess && sess.ride_kind;
  if (k === "snd96") return "snd96";
  if (!sess || sess.event_kind !== "community") return "jcc";
  // runher as the app's _rideKind and the Apple pass read it: an untitled Run for Her was named
  // "Saturday Social Ride" here (2026-10-07).
  // arena, t100r, ktbus and testride as the app's _rideKind has them: they fell to "saturday" (full review 2026-12-22)
  return ["petromin", "swim", "workshop", "runher", "event", "vlap", "arena", "defe5k", "blood", "yoga", "farm", "ktri", "t100r", "paint", "wed", "fri", "tyouth", "ktbus", "testride", "rm10k"].includes(k) ? k : "saturday";
}
// Kinds the app's _walletOk gives no pass and this function has no ticket for: the Arena Heros race, the T100 race
// registration ("its registration is not a pass to the race"), the KAUST transport and the Riyadh Marathon Build Up Race.
const NO_PASS = { arena: true, t100r: true, ktbus: true, rm10k: true };
// The app's own tests (_isCommunity, _isApprovalRide, _commPublished), as the Apple pass reads them:
// the National Day ride left the community umbrella, and a ride staff approve is one whose
// needs_approval is anything but false.
function isCommunity(sess) { return !!sess && sess.event_kind === "community" && sess.ride_kind !== "snd96"; }
function isApproval(sess) { return isCommunity(sess) && sess.needs_approval !== false; }
function isPublished(sess) { return isCommunity(sess) && sess.hide_queue === false; }
// Rides that gather store "gathering - start" in _time and have no end (the app's KIND_TRAITS.gathering).
const GATHERS = { saturday: true, snd96: true, runher: true, vlap: true, farm: true, wed: true, fri: true }; // the Farm House Night: arrival, then dinner (bug hunt 2026-11-18)
// The ride's clock in minutes from its own day's start: a gathering ride's gather and start, any other's start and end
// (past midnight rolls into the next day). null when the session carries no clock.
function clockOf(sess) {
  const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || "").trim()); return m ? +m[1] * 60 + +m[2] : null; };
  const parts = String(rideTime(sess) || "").split("-").map((x) => x.trim()).filter(Boolean);
  const gathers = !!GATHERS[rideKind(sess)];
  let start = toMin(gathers ? parts[1] || parts[0] : parts[0]);
  if (start == null) return null;
  const gather = gathers && parts[1] ? toMin(parts[0]) : null;
  if (gather != null && start < gather) start += 1440;
  let end = gathers ? null : toMin(parts[1]);
  if (end != null && end <= start) end += 1440;
  return { start, end, gather };
}
// A Jeddah time (+03:00) on the booking's day, minutes after its midnight
function atMin(b, min) {
  const d = String(b.session_date || "").match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!d || min == null) return null;
  const t = new Date(Date.UTC(+d[1], +d[2] - 1, +d[3]) + min * 6e4);
  const p2 = (n) => String(n).padStart(2, "0");
  return `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}T${p2(t.getUTCHours())}:${p2(t.getUTCMinutes())}:00+03:00`;
}
// When the pass stops being a ticket: the ride's end on its own day, or the end of the ride's day when its clock has no end.
function validUntil(b, sess) {
  const c = clockOf(sess);
  const start = c ? c.start : 0;
  return atMin(b, c && c.end != null ? c.end : Math.floor(start / 1440) * 1440 + 23 * 60 + 59);
}
// A booking that is over, or was called off, is not a live ticket: Google shows it as such (the Apple
// pass is voided for the same statuses).
function passState(b) {
  const st = String(b.status || "");
  if (st === "done") return "COMPLETED";
  if (["cancelled", "noshow", "removed"].includes(st)) return "INACTIVE";
  return "ACTIVE";
}
const clean = (s, n) => String(s == null ? "" : s).replace(/\p{Cc}/gu, " ").trim().slice(0, n);
const idOk = (s) => /^[A-Za-z0-9._-]{1,64}$/.test(String(s || ""));

// The rider's lockers that night (customer_lockers, token-checked, 2026-11-09): on these bookings, or the rider's own
// with no booking that evening. Read here like the add-ons, never taken from the device; none read, none printed.
const LOCKER_SPANS = { early: [1080, 1200], late: [1260, 1380], both: [1080, 1380], pm: [1140, 1260] };
const _lockerLine = (l, lang = "en") => { const s = LOCKER_SPANS[l.period]; return [`${word(lang, "Locker")}${l.code ? " " + l.code : ""}`, s ? `${fmtTime(lang, s[0])} - ${fmtTime(lang, s[1])}` : ""].filter(Boolean).join(" · "); };
async function _serverLockers(SUPA, hdr, customerId, token, group, day) {
  try {
    const r = await fetch(`${SUPA}/rest/v1/rpc/customer_lockers`, { method: "POST", headers: hdr, body: JSON.stringify({ p_id: customerId, p_token: token }), signal: globalThis.AbortSignal.timeout(SUPA_TIMEOUT_MS) });
    if (!r.ok) return [];
    const rows = await r.json();
    if (!Array.isArray(rows)) return [];
    const ids = new Set(group.map((x) => x.id));
    return rows.filter((x) => x && (x.status === "reserved" || x.status === "in_use") && ((x.booking_id && ids.has(x.booking_id)) || (!x.booking_id && day && String(x.day) === day)))
      .slice(0, 6).map((x) => ({ code: x.code ? String(x.code).replace(/[^A-Za-z0-9]/g, "").slice(0, 8) : "", period: String(x.period || "") }));
  } catch {
    return [];
  }
}
// Where a kind meets when staff named no place (as the Apple pass and the app's _sessLoc read it); none for the kinds whose
// place the pass cannot know (2026-12-09: no circuit for the pool or a yoga date).
const DEFAULT_LOC = { ktri: "KAUST Urban Beach", runher: "JYC", jcc: "JCC", snd96: "JCC", saturday: "JCC", wed: "JCC", fri: "JCC", event: "JCC", vlap: "JCC", defe5k: "JCC", blood: "JCC", petromin: "JCC" };
const VENUES = { JCC: "Jeddah Corniche Circuit", JYC: "Jeddah Yacht Club" };
const DIRECTIONS = "https://maps.app.goo.gl/zJLjmiaJgfJDKQwY7";
// An event ticket (2026-12-09; it was a generic pass): its class is the session (the event's name, its place and its
// start, which Google reminds the rider of before it begins), its object the rider's booking.
function passPayload(env, b, group, sess, approvalRide, origin, lockers = [], lang = "en", member = false) {
  const issuer = env.GOOGLE_WALLET_ISSUER_ID;
  const classId = `${issuer}.mm_s_${String(b.session_id || "none").replace(/[^A-Za-z0-9._-]/g, "").slice(0, 60) || "none"}`;
  const objectId = `${issuer}.mm_${String(b.id).replace(/[^A-Za-z0-9._-]/g, "")}`;
  const ref6 = String(b.id || "").slice(0, 6);
  const num = approvalRide ? null : b.queue_num;
  const ref = ["MMC", num != null ? String(num) : null, ref6].filter(Boolean).join("-");
  const kind = rideKind(sess);
  const name = clean(sess && sess.title, 60) || KIND_NAMES[kind] || KIND_NAMES.jcc;
  const clock = clockOf(sess);
  const startAt = clock ? atMin(b, clock.start) : null;
  const doorsAt = clock && clock.gather != null ? atMin(b, clock.gather) : null;
  const until = validUntil(b, sess);
  // "Saturday 12 December 2026 · 6:00 PM - 8:00 PM", or a gathering ride's "Gathering 6:00 AM · starts 6:30 AM": the
  // 12-hour clock in words (it printed "Saturday 2026-12-12 · 06:00 - 06:30", which read as a 30-minute ride)
  const whenIn = (l) => [fmtDay(l, b.session_date) || [b.session_day, b.session_date].filter(Boolean).join(" "),
    !clock ? "" : clock.gather != null ? word(l, "gather", fmtTime(l, clock.gather), fmtTime(l, clock.start)) : `${fmtTime(l, clock.start)}${clock.end != null ? " - " + fmtTime(l, clock.end) : ""}`].filter(Boolean).join(" · ");
  const riders = group.map((r) => clean(r.name, 40)).filter(Boolean).join(", ");
  const bikes = NO_BIKE[kind] ? "" : [...new Set(group.map((r) => clean(r.type_preference, 20)).filter((x) => x && x !== "None" && x !== "Any"))].join(", ");
  const L = (make) => localized(lang, make);
  const text = (id, key, body) => { const h = L((l) => word(l, key)); const v = typeof body === "function" ? L(body) : null; return { id, header: h.defaultValue.value, localizedHeader: h, body: v ? v.defaultValue.value : body, ...v ? { localizedBody: v } : {} }; };
  const [one, many] = kind === "runher" || kind === "defe5k" ? ["Runner", "Runners"] : kind === "vlap" ? ["Athlete", "Athletes"] : NO_BIKE[kind] ? ["Participant", "Participants"] : ["Rider", "Riders"];
  const modules = [text("ref", "ref", ref), text("when", "when", (l) => whenIn(l) || "-")];
  // A Saturday Social Ride's list once it is published shows the booking number, as the app's _satNumOk and the
  // Apple pass (satNum) do. The ref keeps no number, as on Apple (bug hunt 2026-10-28).
  const satNum = approvalRide && kind === "saturday" && isPublished(sess) && group.length > 0 && group.every((r) => r.approval === "approved" && !r.partner && r.status !== "waitlist" && r.status !== "cancelled");
  const satNums = satNum ? group.map((r) => r.queue_num).filter((n) => n != null).map(Number).sort((a, c) => a - c).map((n) => `#${n}`).join(", ") : "";
  if (satNums) modules.push(text("num", group.length > 1 ? "nums" : "num", satNums));
  if (riders) modules.push(text("riders", group.length > 1 ? many : one, riders));
  if (kind === "blood") modules.push(text("role", "role", (l) => word(l, b.blood_role === "visitor" ? "Visitor" : "Donor"))); // donor or visitor (20261105140000)
  // The Victory Lap: the athlete's race and division, and the team's code (2026-12-25)
  const vl = kind === "vlap" && b.vl && typeof b.vl === "object" ? b.vl : null;
  const vlDiv = vl && "vlDiv_" + (vl.div === "so" && (Number(sess && sess.vl && sess.vl.ed) === 2 || String(sess && sess.id || "") === "2027-01-02-vl") ? "sp" : vl.div); // the second edition's Sprint (the app's _vlDivTxt)
  if (vl && WORDS["vlRace_" + vl.race]) modules.push(text("race", "race", (l) => [word(l, "vlRace_" + vl.race), WORDS[vlDiv] ? word(l, vlDiv) : ""].filter(Boolean).join(" \u00b7 ")));
  if (vl && ["wd", "md", "xd"].includes(vl.race) && vl.team) modules.push(text("team", "vlTeamCode", clean(vl.team, 20)));
  if (bikes) modules.push(text("bikes", "bike", bikes));
  if (lockers.length) modules.push(text("lockers", lockers.length > 1 ? "Lockers" : "Locker", (l) => lockers.map((x) => _lockerLine(x, l)).join("\n")));
  // the place: a point or link staff gave, the place staff named, else the kind's own; directions only where they are known
  const locRaw = clean(sess && sess.location, 80);
  const loc = locRaw || DEFAULT_LOC[kind] || "";
  const ownUrl = /^https:\/\//.test(String((sess && sess.meet_url) || "")) ? String(sess.meet_url) : "";
  const meetName = clean(sess && sess.meet_name, 80);
  const venueKey = meetName || ((ownUrl && (!locRaw || approvalRide)) ? "Meeting point" : VENUES[loc.toUpperCase()] || loc);
  const dirUrl = ownUrl || (loc.toUpperCase() === "JCC" ? DIRECTIONS : "");
  const colour = KIND_COLOURS[kind === "blood" && b.blood_role === "visitor" ? "blood_visitor" : kind === "saturday" && member ? "saturday_member" : kind] || KIND_COLOURS.jcc;
  const logo = { sourceUri: { uri: `${origin}/logo-round.png` }, contentDescription: { defaultValue: { language: "en", value: "MicroMobility" } } };
  return {
    eventTicketClasses: [{
      id: classId, issuerName: "MicroMobility", reviewStatus: "UNDER_REVIEW",
      eventName: { defaultValue: { language: "en", value: name } },
      logo, hexBackgroundColor: colour,
      ...venueKey ? { venue: { name: localizedAll((l) => word(l, venueKey)), address: localizedAll((l) => word(l, venueKey)) } } : {},
      ...startAt ? { dateTime: { start: startAt, ...doorsAt ? { doorsOpen: doorsAt } : {}, ...until ? { end: until } : {} } } : {},
    }],
    eventTicketObjects: [{
      id: objectId, classId, state: passState(b),
      ...(until ? { validTimeInterval: { ...startAt ? { start: { date: doorsAt || startAt } } : {}, end: { date: until } } } : {}),
      hexBackgroundColor: colour,
      ...riders ? { ticketHolderName: riders } : {},
      ...satNums || num != null ? { ticketNumber: satNums || `#${num}` } : {},
      reservationInfo: { confirmationCode: ref },
      barcode: { type: "QR_CODE", value: ref, alternateText: ref },
      textModulesData: modules,
      linksModuleData: { uris: [
        ...dirUrl ? [{ uri: dirUrl, description: word(lang, "dir"), localizedDescription: L((l) => word(l, "dir")), id: "dir" }] : [],
        { uri: `${origin}/my-bookings`, description: word(lang, "mine"), localizedDescription: L((l) => word(l, "mine")), id: "app" }] },
    }],
  };
}

// The Wallet REST API, for the update above: an OAuth token for the service account (a signed JWT
// grant, kept per isolate until shortly before it expires), then a PUT of the object. 404 means the
// rider never saved it - the save link creates it. Bounded, so a slow Google never holds the rider.
const WALLET_API = "https://walletobjects.googleapis.com/walletobjects/v1/";
let _token = null;
async function accessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (_token && _token.exp - 60 > now && _token.email === account(env).email) return _token.value;
  const assertion = await signJwt(env, { iss: account(env).email, scope: "https://www.googleapis.com/auth/wallet_object.issuer", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${assertion}`,
    signal: globalThis.AbortSignal.timeout(4000),
  });
  if (!res.ok) return null;
  const j = await res.json();
  if (!j || !j.access_token) return null;
  _token = { value: j.access_token, exp: now + (Number(j.expires_in) || 3600), email: account(env).email };
  return _token.value;
}
// what: "eventTicketObject" or "eventTicketClass" (a moved or retimed session updates its class: its start and place).
// Also "genericObject" / "genericClass", the member card's.
// Answers true when Google now holds it as sent, "missing" on a 404 (never saved), false otherwise.
async function updateObject(env, obj, what = "eventTicketObject") {
  try {
    const token = await accessToken(env);
    if (!token) return false;
    const res = await fetch(WALLET_API + what + "/" + encodeURIComponent(obj.id), {
      method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(obj), signal: globalThis.AbortSignal.timeout(4000),
    });
    if (res.ok) return true;
    if (res.status === 404) return "missing";
    console.warn("google-wallet: object update answered", res.status);
  } catch (e) {
    console.warn("google-wallet: object update failed", String((e && e.message) || e));
  }
  return false;
}
// A class or object Google does not have yet is created through the API (full review 2026-12-22), so the save link can
// carry its id alone: with the whole class and object inline in eleven languages the link ran to many kilobytes, past the
// length Google gives as safe for a save link. true when it exists afterwards (409: it already did).
async function insertObject(env, obj, what) {
  try {
    const token = await accessToken(env);
    if (!token) return false;
    const res = await fetch(WALLET_API + what, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(obj), signal: globalThis.AbortSignal.timeout(4000),
    });
    if (res.ok || res.status === 409) return true;
    console.warn("google-wallet: insert answered", res.status);
  } catch (e) {
    console.warn("google-wallet: insert failed", String((e && e.message) || e));
  }
  return false;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!configured(env)) return json({ ok: false, skipped: "google wallet not configured" }, 501);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "bad body" }, 400); }
  // The database's own call (mm-wpass, 20261228130000): bring the changed passes up to date.
  if (body && body.drain === true) return drainPasses(request, env);
  if (body && body.member === true) return memberCard(request, body, env);
  const { customerId, token, bookingId } = body || {};
  if (!customerId || !token || !bookingId || !idOk(customerId) || !idOk(bookingId)) return json({ ok: false, error: "missing fields" }, 400);
  const groupIds = Array.isArray(body && body.groupIds) ? body.groupIds.filter((x) => typeof x === "string").slice(0, 50) : [];
  const SUPA = env.SUPABASE_URL || SUPA_DEFAULT, ANON = env.SUPABASE_ANON_KEY;
  if (!ANON) return json({ ok: false, error: "no anon key" }, 500);
  const hdr = { apikey: ANON, ...keyAuth(ANON), "Content-Type": "application/json" };
  // This booking and its party only, not the rider's whole history (full review 2026-12-22, perf-egress-9)
  const want = [bookingId, ...groupIds];
  const only = want.every(idOk) ? `?id=in.(${want.map(encodeURIComponent).join(",")})` : "";
  let rows;
  try {
    const rpc = await fetch(`${SUPA}/rest/v1/rpc/my_bookings${only}`, { method: "POST", headers: hdr, body: JSON.stringify({ p_id: customerId, p_token: token }), signal: globalThis.AbortSignal.timeout(SUPA_TIMEOUT_MS) });
    if (!rpc.ok) return json({ ok: false, error: "lookup failed" }, 502);
    rows = await rpc.json();
  } catch {
    return json({ ok: false, error: "lookup failed" }, 503);
  }
  let b = Array.isArray(rows) ? rows.find((r) => r.id === bookingId) : null;
  if (!b) return json({ ok: false, error: "not found" }, 404);
  const off = (r) => ["cancelled", "noshow", "removed"].includes(String(r.status || ""));
  // A waitlisted seat holds no place: it is left out of the party, and a waitlisted booking alone gets no pass
  // (the app's !_wl gate); a party that holds a place is issued on that one (bug hunt 2026-10-28).
  const wl = (r) => String(r.status || "") === "waitlist";
  let group = groupIds.length ? rows.filter((r) => groupIds.includes(r.id) && r.session_id === b.session_id && (r.id === b.id || (!off(r) && !wl(r)))) : [b];
  if (!group.some((r) => r.id === b.id)) group = [b];
  if (wl(b)) {
    const held = group.find((r) => !wl(r));
    if (!held) return json({ ok: false, error: "waitlisted" }, 409);
    b = held;
    group = group.filter((r) => !wl(r));
  }
  let sess = null;
  let sessRead = false;
  if (b.session_id != null) {
    try {
      const sr = await fetch(`${SUPA}/rest/v1/rpc/list_sessions?id=eq.${encodeURIComponent(b.session_id)}`, { method: "POST", headers: hdr, body: JSON.stringify({ p_id: customerId, p_token: token }), signal: globalThis.AbortSignal.timeout(SUPA_TIMEOUT_MS) });
      if (sr.ok) { const all = await sr.json(); if (Array.isArray(all)) { sessRead = true; sess = all.find((x) => x && x.id === b.session_id) || null; } }
    } catch { /* refused below */ }
    // As the Apple pass: a failed read would draw any session as a circuit bike ride with no time
    // (and overwrite a right pass saved before), so it is refused instead.
    if (!sessRead) return json({ ok: false, error: "session unavailable" }, 503);
  }
  if (sess && NO_PASS[rideKind(sess)]) return json({ ok: false, error: "no pass" }, 409);
  // A ride staff approve: the pass is issued only to an approved rider, and without a number, as
  // the Apple pass and the app's own card hold that line.
  const approvalRide = sess ? isApproval(sess) : b.approval != null;
  if (approvalRide) {
    if (!sess) return json({ ok: false, error: "session unavailable" }, 503);
    // Approved AND the list published, as the app's _walletOk and the Apple pass hold it: until the
    // list goes out a rider's place is not theirs to know, let alone carry as a signed ticket.
    // A partner's booking (queue_entries.partner, 20261017120000) is confirmed when it is made.
    if (b.approval !== "approved" || !(isPublished(sess) || b.partner)) return json({ ok: false, error: "not confirmed" }, 409);
    group = group.filter((r) => r.approval === "approved");
  }
  const origin = new URL(request.url).origin;
  try {
    const now = Math.floor(Date.now() / 1000);
    // The lockers and, on a Saturday ride, the membership are read together (a member's Saturday ride is green, as on
    // Apple: community_member, token-checked; no answer is not a member).
    const [lockers, member] = await Promise.all([
      _serverLockers(SUPA, hdr, customerId, token, group, String(b.session_date || "").slice(0, 10)),
      rideKind(sess) !== "saturday" ? false : (async () => {
        try { const mr = await fetch(`${SUPA}/rest/v1/rpc/community_member`, { method: "POST", headers: hdr, body: JSON.stringify({ p_id: customerId, p_token: token }), signal: globalThis.AbortSignal.timeout(SUPA_TIMEOUT_MS) }); return mr.ok && (await mr.json()) === true; } catch { return false; /* the usual colour */ }
      })(),
    ]);
    const payload = passPayload(env, b, group, sess, approvalRide, origin, lockers, passLang(body && body.lang), member);
    // A save link creates the object only when it does not exist yet: a pass saved before, then
    // saved again after the time, the party or the booking's state moved, kept its first content.
    // So the class and object already in Google are brought up to date as well, both at once, and ones Google does not
    // have yet are created. When both are there the link carries the object's id alone; otherwise (Google slow or
    // refusing: best effort) it carries them whole, as before, and the save creates them.
    const cls = payload.eventTicketClasses[0], obj = payload.eventTicketObjects[0];
    await accessToken(env).catch(() => null);
    const [clsPut, objPut] = await Promise.all([updateObject(env, cls, "eventTicketClass"), updateObject(env, obj)]);
    const clsOk = clsPut === true || (clsPut === "missing" && await insertObject(env, cls, "eventTicketClass"));
    const objOk = objPut === true || (objPut === "missing" && clsOk && await insertObject(env, obj, "eventTicketObject"));
    await issue(env, { p_kind: "booking", p_serial: String(b.id), p_id: customerId, p_token: token, p_ref: { booking: String(b.id) }, p_lang: passLang(body && body.lang) });
    const jwt = await signJwt(env, { iss: account(env).email, aud: "google", typ: "savetowallet", iat: now, origins: [origin], payload: clsOk && objOk ? { eventTicketObjects: [{ id: obj.id }] } : payload });
    return json({ ok: true, url: SAVE_URL + jwt });
  } catch (e) {
    console.error("google-wallet: sign failed", (e && e.stack) || e);
    return json({ ok: false, error: "sign failed" }, 500);
  }
}

// ?selftest answers { ok } alone: the answer is public, so what it signed with and which settings
// are missing are logged instead (2026-10-05). At most SELFTEST_PER_MIN signatures a minute per isolate.
const SELFTEST_PER_MIN = 6;
let _stWindow = 0, _stSpent = 0;
export async function onRequestGet(context) {
  const { request, env } = context;
  const q = new URL(request.url).searchParams;
  if (q.has("ready")) return configured(env) ? json({ ok: true }) : json({ ok: false, skipped: "google wallet not configured" }, 501);
  if (!q.has("selftest")) return json({ ok: false, error: "POST a booking" }, 405);
  if (!configured(env)) {
    console.warn("google-wallet: selftest - not configured, missing", missing(env).join("; "));
    return json({ ok: false, skipped: "google wallet not configured" }, 501);
  }
  const now = Date.now();
  if (now - _stWindow >= 60000) { _stWindow = now; _stSpent = 0; }
  if (++_stSpent > SELFTEST_PER_MIN) return json({ ok: false, error: "rate limited" }, 429);
  try {
    const jwt = await signJwt(env, { iss: account(env).email, aud: "google", typ: "savetowallet", iat: Math.floor(Date.now() / 1000), payload: { eventTicketObjects: [] } });
    if (!jwt) throw new Error("empty token");
    console.log("google-wallet: selftest signed", JSON.stringify({ issuer: env.GOOGLE_WALLET_ISSUER_ID, account: account(env).email }));
    return json({ ok: true });
  } catch (e) {
    console.error("google-wallet: selftest failed", (e && e.stack) || e);
    return json({ ok: false, error: "sign failed" }, 500);
  }
}

// ── Passes kept up to date by the server, and the member card (2026-12-25, migration 20261228130000) ──
// The database keeps a list of the passes made here (wpass, platform 'google'). When a booking, its session or its lockers
// change, it calls this function (mm-wpass, once a minute while something waits) with the drain's secret, and the class and
// object are written again as a tap writes them. Before the migration, or without PUSH_DRAIN_KEY and SUPABASE_SERVICE_KEY,
// nothing changes: a pass is brought up to date by the rider's own tap. PASS_UPDATES "off" switches it off.
async function rpc(env, key, fn, args, ms = SUPA_TIMEOUT_MS) {
  const r = await fetch(`${env.SUPABASE_URL || SUPA_DEFAULT}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: key, ...keyAuth(key), "Content-Type": "application/json" }, body: JSON.stringify(args), signal: globalThis.AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${fn}: ${r.status}`);
  return r.status === 204 ? null : r.json();
}
// This pass on the list, or null (not applied, switched off, no answer): the pass is given all the same.
async function issue(env, args) {
  if (env.PASS_UPDATES === "off" || !env.SUPABASE_ANON_KEY) return null;
  try { const r = await rpc(env, env.SUPABASE_ANON_KEY, "wpass_issue", { p_platform: "google", ...args }, 2500); return r && r.ok === true ? r : null; } catch { return null; }
}

// The member card: a generic pass with the account page's own name, rides level and title, and the next ride. Its code is the
// card's own (MMM-<16 hex>), which the staff scanner turns into the booking of the day.
const TIERS = [[0, "Newcomer"], [3, "Regular"], [10, "Pro"], [25, "Elite"], [50, "Legend"]];
function memberPayload(env, serial, d, origin, lang) {
  const issuer = env.GOOGLE_WALLET_ISSUER_ID, code = `MMM-${String(serial).slice(-16)}`;
  const isMember = d.member === true, L = (make) => localized(lang, make);
  const field = (id, key, body) => { const h = L((l) => word(l, key)), v = L(body); return { id, header: h.defaultValue.value, localizedHeader: h, body: v.defaultValue.value, localizedBody: v }; };
  const tier = TIERS.filter((x) => (Number(d.rides) || 0) >= x[0]).pop()[1];
  const title = d.title && typeof d.title === "object" ? d.title : null;
  const sess = d.next && typeof d.next === "object" ? d.next : null, c = clockOf(sess);
  const next = (l) => !sess ? word(l, "noNext") : [fmtDay(l, sess.session_date), c ? fmtTime(l, c.gather != null ? c.gather : c.start) : ""].filter(Boolean).join(" · ");
  const ref = (id) => ({ firstValue: { fields: [{ fieldPath: `object.textModulesData['${id}']` }] } });
  return {
    genericClasses: [{ id: `${issuer}.mm_member`, classTemplateInfo: { cardTemplateOverride: { cardRowTemplateInfos: [
      { twoItems: { startItem: ref("level"), endItem: ref("title") } }, { oneItem: { item: ref("next") } }] } } }],
    genericObjects: [{
      id: `${issuer}.mm_${serial}`, classId: `${issuer}.mm_member`, state: isMember ? "ACTIVE" : "INACTIVE",
      cardTitle: { defaultValue: { language: "en", value: "MicroMobility" } },
      subheader: L((l) => word(l, "communityMember")),
      header: { defaultValue: { language: gTag(lang), value: clean(d.name, 60) || "MicroMobility" } },
      hexBackgroundColor: KIND_COLOURS.saturday_member,
      logo: { sourceUri: { uri: `${origin}/logo-round.png` }, contentDescription: { defaultValue: { language: "en", value: "MicroMobility" } } },
      barcode: { type: "QR_CODE", value: code, alternateText: code },
      textModulesData: isMember ? [field("level", "level", (l) => word(l, tier)),
        ...title && (title.en || title.ar) ? [field("title", "title", (l) => clean((l === "ar" && title.ar) || title.en || title.ar, 40))] : [], field("next", "next", next)] : [],
      linksModuleData: { uris: [{ uri: `${origin}/`, description: word(lang, "mine"), localizedDescription: L((l) => word(l, "mine")), id: "app" }] },
    }],
  };
}
async function memberCard(request, body, env) {
  const { customerId, token } = body;
  if (!customerId || typeof token !== "string" || !token || !idOk(customerId)) return json({ ok: false, error: "missing fields" }, 400);
  const lang = passLang(body.lang), origin = new URL(request.url).origin;
  const made = await issue(env, { p_kind: "member", p_serial: null, p_id: customerId, p_token: token, p_lang: lang });
  if (!made || !made.data || made.data.member !== true || !idOk(made.serial)) return json({ ok: false, error: "no card" }, 409);
  try {
    const payload = memberPayload(env, made.serial, made.data, origin, lang);
    const cls = payload.genericClasses[0], obj = payload.genericObjects[0];
    const ok = await putObject(env, obj, "genericObject", cls, "genericClass", new Set());
    const jwt = await signJwt(env, { iss: account(env).email, aud: "google", typ: "savetowallet", iat: Math.floor(Date.now() / 1000), origins: [origin], payload: ok ? { genericObjects: [{ id: obj.id }] } : payload });
    return json({ ok: true, url: SAVE_URL + jwt });
  } catch (e) {
    console.error("google-wallet: sign failed", (e && e.stack) || e);
    return json({ ok: false, error: "sign failed" }, 500);
  }
}
// The class (once a session: `seen` holds the ones written in this call), then the object; each is created when Google has none.
async function putObject(env, obj, objKind, cls, clsKind, seen) {
  if (!seen.has(cls.id)) {
    const c = await updateObject(env, cls, clsKind);
    if (c !== true && !(c === "missing" && await insertObject(env, cls, clsKind))) return false;
    seen.add(cls.id);
  }
  const o = await updateObject(env, obj, objKind);
  return o === true || (o === "missing" && await insertObject(env, obj, objKind));
}

const DRAIN_MAX = 10; // at most four calls a pass, inside the platform's 50 subrequests a request
async function drainPasses(request, env) {
  const SERVICE = env.SUPABASE_SERVICE_KEY;
  if (!env.PUSH_DRAIN_KEY || !SERVICE || env.PASS_UPDATES === "off") return json({ ok: false, skipped: "not configured" }, 501);
  if (!sameText(request.headers.get("x-drain-key") || "", String(env.PUSH_DRAIN_KEY))) return json({ ok: false, error: "forbidden" }, 403);
  const origin = new URL(request.url).origin;
  let rows;
  try { rows = await rpc(env, SERVICE, "wpass_batch", { p_platform: "google", p_limit: DRAIN_MAX }); } catch { return json({ ok: false, error: "lookup failed" }, 502); }
  const done = [], back = [], seen = new Set();
  await accessToken(env).catch(() => null);
  for (const w of Array.isArray(rows) ? rows : []) {
    let ok = false;
    try { ok = await syncOne(env, w, origin, seen); } catch (e) { console.warn("google-wallet: sync failed", String((e && e.message) || e)); }
    if (ok) done.push({ serial: w.serial, sig: w.sig, changed: w.changed }); else back.push(w.serial);
  }
  try { if (done.length || back.length) await rpc(env, SERVICE, "wpass_done", { p_platform: "google", p_done: done, p_back: back }); } catch { return json({ ok: false, error: "not recorded" }, 502); }
  return json({ ok: true, synced: done.length, waiting: back.length });
}
// One pass from what the database holds now. true: written, or nothing to write it from.
async function syncOne(env, w, origin, seen) {
  const d = w.data || {}, lang = passLang(w.lang);
  if (w.kind === "member") {
    const p = memberPayload(env, w.serial, d, origin, lang);
    return putObject(env, p.genericObjects[0], "genericObject", p.genericClasses[0], "genericClass", seen);
  }
  const sess = d.sess;
  if (w.kind !== "booking" || !sess) return true;
  const rows = Array.isArray(d.rows) ? d.rows : [], approvalRide = isApproval(sess);
  const held = rows.filter((r) => !["cancelled", "noshow", "removed", "waitlist"].includes(String(r.status || "")) && (!approvalRide || r.approval === "approved"));
  if (approvalRide && held.length && !isPublished(sess) && !held.some((r) => r.partner)) return true; // the list was taken down: no news to tell
  const off = !held.length || !!sess.cancelled_at || d.gone === true;
  const named = (list) => list.find((r) => r.id === w.serial) || list[0];
  const b = { ...(named(held) || named(rows) || { id: w.serial, session_date: sess.session_date }), session_id: sess.id };
  const group = held.length ? held : [b], ids = new Set(group.map((r) => r.id));
  const lockers = (Array.isArray(d.lockers) ? d.lockers : []).filter((l) => !l.booking_id || ids.has(l.booking_id)).slice(0, 6)
    .map((l) => ({ code: l.code ? String(l.code).replace(/[^A-Za-z0-9]/g, "").slice(0, 8) : "", period: String(l.period || "") }));
  const payload = passPayload(env, b, group, sess, approvalRide, origin, lockers, lang, d.member === true);
  const cls = payload.eventTicketClasses[0], obj = payload.eventTicketObjects[0];
  obj.id = `${env.GOOGLE_WALLET_ISSUER_ID}.mm_${String(w.serial).replace(/[^A-Za-z0-9._-]/g, "")}`; // the pass on the phone, whichever seat it names now
  if (off) obj.state = "INACTIVE";
  // The time or the place is not the one it was saved with: said on the pass's own page, without a notification (TEXT, never
  // TEXT_AND_NOTIFY: the owner's decision).
  else if (w.moved === true) {
    const L = (make) => localized(lang, make), when = obj.textModulesData.find((m) => m.id === "when");
    const place = cls.venue ? cls.venue.name : null;
    const placeIn = (l) => { const x = place && [place.defaultValue, ...(place.translatedValues || [])].find((v) => v.language === gTag(l)); return x ? x.value : place ? place.defaultValue.value : ""; };
    const whenIn = (l) => { const x = [when.localizedBody.defaultValue, ...(when.localizedBody.translatedValues || [])].find((v) => v.language === gTag(l)); return x ? x.value : when.body; };
    const h = L((l) => word(l, "changed")), v = L((l) => [whenIn(l), placeIn(l)].filter(Boolean).join("\n"));
    obj.messages = [{ id: "changed", messageType: "TEXT", header: h.defaultValue.value, body: v.defaultValue.value, localizedHeader: h, localizedBody: v }];
  }
  return putObject(env, obj, "eventTicketObject", cls, "eventTicketClass", seen);
}
// Equal texts, compared in a time that does not depend on where they first differ (push-send.js sameText).
function sameText(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}

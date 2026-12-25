// The distance leaderboards (the user, 2026-11-27: a leaderboard of the longest single ride with badges that move to whoever
// rides further, shared on social media; then "add a leaderboard for distance lifetime and distance year to date and let
// customers apply to it manually by add image or pdf that proves it and staff approves it"). Migration 20261127180000.
//
// Riders: since 2026-12-08 (the Results section) the boards are the Results tab's Leaderboards part (_dbdMount), for
// signed-in accounts only; /leaderboard and the Community card open that part. Seven boards (below), All / Men / Women and
// an age band; every row with the rider's full name (the user, 2026-11-28: "show all full names on the leaderboard"). The
// rider sees their own place pinned on top, Share (the picture is drawn by badge-share.js, kind 'dist') and Add a distance:
// one ride, or a total over dates, with a picture or a PDF as proof, for staff to approve. Nothing about anyone else but
// the place, the figure and the name; no count of riders.
// Staff: the Distance leaderboards section under Analytics > Leaderboard (_dbdStaff): the boards with full names, the
// claims waiting (proof, the km to count, a reply, Approve / Decline), Add a distance for an account, the entries with
// Remove. Gold, Silver and Bronze (lr_gold / lr_silver / lr_bronze) follow the database (_lr_podium_sync).
// A file of its own, fetched on the first open (_dbdLoad in app.src.html), with its own words in all eleven languages.
// Hand-written, not generated; the build stamps its address (DBD_V).
/* global S, sb, esc, _on, _P, closeConfirm, toast, getSession, _locale, _bdgMedal, _bdgDay, _cuIc, _shrLoad, todayStr */
const DBD_LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms'];
const DBD_T = {
  filters: ['Filters', 'التصفية', 'Filtres', 'Filtros', 'Filtros', 'فلٹرز', 'फ़िल्टर', 'Mga filter', 'फिल्टर', 'ফিল্টার', 'Penapis'],
  title: ['Leaderboards', 'لوحات المتصدرين', 'Classements', 'Clasificaciones', 'Classificações', 'لیڈر بورڈز', 'लीडरबोर्ड', 'Mga Leaderboard', 'लिडरबोर्ड', 'লিডারবোর্ড', 'Papan Pendahulu'],
  longest: ['Longest ride', 'أطول جولة', 'Plus longue sortie', 'Ruta más larga', 'Pedalada mais longa', 'سب سے لمبی سواری', 'सबसे लंबी सवारी', 'Pinakamahabang biyahe', 'सबैभन्दा लामो सवारी', 'দীর্ঘতম রাইড', 'Kayuhan terpanjang'],
  month: ['This month', 'هذا الشهر', 'Ce mois-ci', 'Este mes', 'Este mês', 'اس مہینے', 'इस महीने', 'Ngayong buwan', 'यो महिना', 'এই মাসে', 'Bulan ini'],
  lifetime: ['Lifetime', 'كل الأوقات', 'Depuis le début', 'Total', 'Total', 'اب تک', 'अब तक', 'Kabuuan', 'अहिलेसम्म', 'সর্বমোট', 'Sepanjang masa'],
  year: ['This year', 'هذا العام', 'Cette année', 'Este año', 'Este ano', 'اس سال', 'इस साल', 'Ngayong taon', 'यो वर्ष', 'এই বছর', 'Tahun ini'],
  monthP: ['Longest ride this month', 'أطول جولة هذا الشهر', 'Plus longue sortie du mois', 'Ruta más larga del mes', 'Pedalada mais longa do mês', 'اس مہینے کی سب سے لمبی سواری', 'इस महीने की सबसे लंबी सवारी', 'Pinakamahabang biyahe ngayong buwan', 'यो महिनाको सबैभन्दा लामो सवारी', 'এই মাসের দীর্ঘতম রাইড', 'Kayuhan terpanjang bulan ini'],
  lifetimeP: ['Kilometres ridden', 'الكيلومترات المقطوعة', 'Kilomètres parcourus', 'Kilómetros recorridos', 'Quilómetros percorridos', 'طے کیے گئے کلومیٹر', 'तय किए गए किलोमीटर', 'Kilometrong nabiyahe', 'पार गरिएका किलोमिटर', 'চালানো কিলোমিটার', 'Kilometer dikayuh'],
  yearP: ['Kilometres this year', 'كيلومترات هذا العام', 'Kilomètres cette année', 'Kilómetros este año', 'Quilómetros este ano', 'اس سال کے کلومیٹر', 'इस साल के किलोमीटर', 'Kilometro ngayong taon', 'यो वर्षका किलोमिटर', 'এই বছরের কিলোমিটার', 'Kilometer tahun ini'],
  men: ['Men', 'الرجال', 'Hommes', 'Hombres', 'Homens', 'مرد', 'पुरुष', 'Lalaki', 'पुरुष', 'পুরুষ', 'Lelaki'],
  all: ['All', 'الكل', 'Tous', 'Todos', 'Todos', 'سب', 'सभी', 'Lahat', 'सबै', 'সবাই', 'Semua'],
  women: ['Women', 'النساء', 'Femmes', 'Mujeres', 'Mulheres', 'خواتین', 'महिलाएँ', 'Babae', 'महिला', 'নারী', 'Wanita'],
  gL: ['Gender', 'الجنس', 'Genre', 'Género', 'Género', 'جنس', 'लिंग', 'Kasarian', 'लिङ्ग', 'লিঙ্গ', 'Jantina'],
  you: ['You', 'أنت', 'Vous', 'Tú', 'Você', 'آپ', 'आप', 'Ikaw', 'तपाईं', 'আপনি', 'Anda'],
  member: ['Member', 'عضو', 'Membre', 'Miembro', 'Membro', 'رکن', 'सदस्य', 'Miyembro', 'सदस्य', 'সদস্য', 'Ahli'],
  km: ['{0} km', '{0} كم', '{0} km', '{0} km', '{0} km', '{0} کلومیٹر', '{0} किमी', '{0} km', '{0} किमी', '{0} কিমি', '{0} km'],
  mi: ['{0} mi', '{0} ميل', '{0} mi', '{0} mi', '{0} mi', '{0} میل', '{0} मील', '{0} mi', '{0} माइल', '{0} মাইল', '{0} batu'],
  onlyMembers: ['Only community members are ranked.', 'يُرتَّب أعضاء المجتمع فقط.', 'Seuls les membres de la communauté sont classés.', 'Solo se clasifica a los miembros de la comunidad.', 'Só os membros da comunidade são classificados.', 'صرف کمیونٹی کے اراکین کی درجہ بندی ہوتی ہے۔', 'केवल कम्युनिटी के सदस्यों की रैंकिंग होती है।', 'Mga miyembro lang ng komunidad ang nira-rank.', 'समुदायका सदस्यहरूको मात्र स्थान तोकिन्छ।', 'শুধু কমিউনিটির সদস্যদের র‍্যাঙ্ক করা হয়।', 'Hanya ahli komuniti yang disenaraikan.'],
  add: ['Add a distance', 'إضافة مسافة', 'Ajouter une distance', 'Añadir una distancia', 'Adicionar uma distância', 'فاصلہ شامل کریں', 'दूरी जोड़ें', 'Magdagdag ng distansya', 'दूरी थप्नुहोस्', 'দূরত্ব যোগ করুন', 'Tambah jarak'],
  kRide: ['One ride', 'جولة واحدة', 'Une sortie', 'Una ruta', 'Uma pedalada', 'ایک سواری', 'एक सवारी', 'Isang biyahe', 'एउटा सवारी', 'একটি রাইড', 'Satu kayuhan'],
  kTotal: ['A total over dates', 'مجموع خلال فترة', 'Un total sur une période', 'Un total en un periodo', 'Um total num período', 'مدت کا کل فاصلہ', 'एक अवधि का कुल', 'Kabuuan sa mga petsa', 'अवधिको जम्मा', 'একটি সময়ের মোট', 'Jumlah dalam tempoh'],
  cKm: ['Distance (km)', 'المسافة (كم)', 'Distance (km)', 'Distancia (km)', 'Distância (km)', 'فاصلہ (کلومیٹر)', 'दूरी (किमी)', 'Distansya (km)', 'दूरी (किमी)', 'দূরত্ব (কিমি)', 'Jarak (km)'],
  cDay: ['Day of the ride', 'يوم الجولة', 'Jour de la sortie', 'Día de la ruta', 'Dia da pedalada', 'سواری کا دن', 'सवारी का दिन', 'Araw ng biyahe', 'सवारीको दिन', 'রাইডের দিন', 'Hari kayuhan'],
  opt: ['(optional)', '(اختياري)', '(facultatif)', '(opcional)', '(opcional)', '(اختیاری)', '(वैकल्पिक)', '(opsyonal)', '(ऐच्छिक)', '(ঐচ্ছিক)', '(pilihan)'],
  noDate: ['No date', 'بلا تاريخ', 'Sans date', 'Sin fecha', 'Sem data', 'تاریخ نہیں', 'कोई तारीख नहीं', 'Walang petsa', 'मिति छैन', 'তারিখ নেই', 'Tiada tarikh'],
  cFrom: ['From', 'من', 'Du', 'Desde', 'De', 'سے', 'से', 'Mula', 'देखि', 'থেকে', 'Dari'],
  cTo: ['To', 'إلى', 'Au', 'Hasta', 'Até', 'تک', 'तक', 'Hanggang', 'सम्म', 'পর্যন্ত', 'Hingga'],
  cNote: ['Comment (optional)', 'تعليق (اختياري)', 'Commentaire (facultatif)', 'Comentario (opcional)', 'Comentário (opcional)', 'تبصرہ (اختیاری)', 'टिप्पणी (वैकल्पिक)', 'Komento (opsyonal)', 'टिप्पणी (ऐच्छिक)', 'মন্তব্য (ঐচ্ছিক)', 'Komen (pilihan)'],
  cProof: ['Proof: a picture or a PDF', 'الإثبات: صورة أو ملف PDF', 'Preuve : une image ou un PDF', 'Prueba: una imagen o un PDF', 'Prova: uma imagem ou um PDF', 'ثبوت: تصویر یا PDF', 'प्रमाण: चित्र या PDF', 'Patunay: larawan o PDF', 'प्रमाण: तस्बिर वा PDF', 'প্রমাণ: ছবি বা PDF', 'Bukti: gambar atau PDF'],
  cProofG: ['Proof: a picture, a PDF or a GPX file', 'الإثبات: صورة أو ملف PDF أو ملف GPX', 'Preuve : une image, un PDF ou un fichier GPX', 'Prueba: una imagen, un PDF o un archivo GPX', 'Prova: uma imagem, um PDF ou um ficheiro GPX', 'ثبوت: تصویر، PDF یا GPX فائل', 'प्रमाण: चित्र, PDF या GPX फ़ाइल', 'Patunay: larawan, PDF o GPX file', 'प्रमाण: तस्बिर, PDF वा GPX फाइल', 'প্রমাণ: ছবি, PDF বা GPX ফাইল', 'Bukti: gambar, PDF atau fail GPX'],
  cPick: ['Choose a file', 'اختيار ملف', 'Choisir un fichier', 'Elegir un archivo', 'Escolher um ficheiro', 'فائل منتخب کریں', 'फ़ाइल चुनें', 'Pumili ng file', 'फाइल छान्नुहोस्', 'ফাইল বেছে নিন', 'Pilih fail'],
  cChange: ['Change file', 'تغيير الملف', 'Changer de fichier', 'Cambiar archivo', 'Mudar de ficheiro', 'فائل بدلیں', 'फ़ाइल बदलें', 'Palitan ang file', 'फाइल बदल्नुहोस्', 'ফাইল বদলান', 'Tukar fail'],
  cSend: ['Send for approval', 'إرسال للموافقة', 'Envoyer pour validation', 'Enviar para aprobación', 'Enviar para aprovação', 'منظوری کے لیے بھیجیں', 'मंज़ूरी के लिए भेजें', 'Ipadala para maaprubahan', 'स्वीकृतिका लागि पठाउनुहोस्', 'অনুমোদনের জন্য পাঠান', 'Hantar untuk kelulusan'],
  cSent: ['Sent. Our team will check it.', 'تم الإرسال. سيراجعه فريقنا.', 'Envoyé. Notre équipe va le vérifier.', 'Enviado. Nuestro equipo lo revisará.', 'Enviado. A nossa equipa vai verificar.', 'بھیج دیا گیا۔ ہماری ٹیم اسے دیکھے گی۔', 'भेज दिया गया। हमारी टीम इसे देखेगी।', 'Naipadala. Titingnan ito ng aming team.', 'पठाइयो। हाम्रो टोलीले जाँच गर्नेछ।', 'পাঠানো হয়েছে। আমাদের দল দেখে নেবে।', 'Dihantar. Pasukan kami akan menyemaknya.'],
  cancel: ['Cancel', 'إلغاء', 'Annuler', 'Cancelar', 'Cancelar', 'منسوخ کریں', 'रद्द करें', 'Kanselahin', 'रद्द गर्नुहोस्', 'বাতিল', 'Batal'],
  eKm: ['Enter a distance of 1 km or more.', 'يُرجى إدخال مسافة 1 كم أو أكثر.', 'Saisissez une distance d’au moins 1 km.', 'Introduce una distancia de 1 km o más.', 'Indique uma distância de 1 km ou mais.', '1 کلومیٹر یا اس سے زیادہ فاصلہ لکھیں۔', '1 किमी या उससे अधिक दूरी लिखें।', 'Maglagay ng distansyang 1 km o higit pa.', '1 किमी वा बढी दूरी लेख्नुहोस्।', '1 কিমি বা তার বেশি দূরত্ব লিখুন।', 'Masukkan jarak 1 km atau lebih.'],
  eDate: ['Check the dates: none can be after today.', 'يُرجى التحقق من التواريخ: لا يمكن أن يكون أي منها بعد اليوم.', 'Vérifiez les dates : aucune ne peut être après aujourd’hui.', 'Revisa las fechas: ninguna puede ser posterior a hoy.', 'Verifique as datas: nenhuma pode ser depois de hoje.', 'تاریخیں دیکھیں: کوئی بھی آج کے بعد کی نہیں ہو سکتی۔', 'तारीखें देखें: कोई भी आज के बाद की नहीं हो सकती।', 'Suriin ang mga petsa: walang puwedeng lampas ngayong araw.', 'मितिहरू जाँच्नुहोस्: कुनै पनि आजपछिको हुन सक्दैन।', 'তারিখগুলো দেখুন: কোনোটিই আজকের পরে হতে পারে না।', 'Semak tarikh: tiada yang boleh selepas hari ini.'],
  eOld: ['Check the dates: none can be more than 5 years ago.', 'يُرجى التحقق من التواريخ: لا يمكن أن يكون أي منها قبل أكثر من 5 سنوات.', 'Vérifiez les dates : aucune ne peut remonter à plus de 5 ans.', 'Revisa las fechas: ninguna puede ser de hace más de 5 años.', 'Verifique as datas: nenhuma pode ser de há mais de 5 anos.', 'تاریخیں چیک کریں: کوئی بھی 5 سال سے زیادہ پرانی نہیں ہو سکتی۔', 'तारीखें जाँचें: कोई भी 5 साल से ज़्यादा पुरानी नहीं हो सकती।', 'Suriin ang mga petsa: wala dapat na higit 5 taon na ang nakalipas.', 'मितिहरू जाँच्नुहोस्: कुनै पनि 5 वर्षभन्दा पुरानो हुन सक्दैन।', 'তারিখগুলো দেখুন: কোনোটিই 5 বছরের বেশি পুরোনো হতে পারে না।', 'Semak tarikh: tiada yang boleh lebih 5 tahun lalu.'],
  eProof: ['Add a picture or a PDF (2 MB at most) that shows the distance.', 'يُرجى إضافة صورة أو ملف PDF (2 ميغابايت كحد أقصى) يُظهر المسافة.', 'Ajoutez une image ou un PDF (2 Mo maximum) montrant la distance.', 'Añade una imagen o un PDF (2 MB como máximo) que muestre la distancia.', 'Adicione uma imagem ou um PDF (2 MB no máximo) que mostre a distância.', 'ایسی تصویر یا PDF (زیادہ سے زیادہ 2 MB) شامل کریں جس میں فاصلہ نظر آئے۔', 'ऐसा चित्र या PDF (अधिकतम 2 MB) जोड़ें जिसमें दूरी दिखे।', 'Magdagdag ng larawan o PDF (hanggang 2 MB) na nagpapakita ng distansya.', 'दूरी देखिने तस्बिर वा PDF (बढीमा 2 MB) थप्नुहोस्।', 'দূরত্ব দেখা যায় এমন ছবি বা PDF (সর্বোচ্চ 2 MB) যোগ করুন।', 'Tambah gambar atau PDF (maksimum 2 MB) yang menunjukkan jarak.'],
  eGpx: ['We could not read a ride in this GPX file.', 'تعذّرت قراءة جولة في ملف GPX هذا.', 'Aucune sortie n’a pu être lue dans ce fichier GPX.', 'No pudimos leer un recorrido en este archivo GPX.', 'Não foi possível ler um percurso neste ficheiro GPX.', 'اس GPX فائل میں کوئی رائیڈ نہیں پڑھی جا سکی۔', 'इस GPX फ़ाइल में कोई राइड नहीं पढ़ी जा सकी।', 'Walang nabasang ride sa GPX file na ito.', 'यो GPX फाइलमा कुनै राइड पढ्न सकिएन।', 'এই GPX ফাইলে কোনো রাইড পড়া যায়নি।', 'Kami tidak dapat membaca kayuhan dalam fail GPX ini.'],
  eLimit: ['You have 3 waiting already. Our team will answer them first.', 'لديك 3 بانتظار المراجعة. سيرد فريقنا عليها أولًا.', 'Vous en avez déjà 3 en attente. Notre équipe y répondra d’abord.', 'Ya tienes 3 pendientes. Nuestro equipo las responderá primero.', 'Já tem 3 em espera. A nossa equipa responde-lhes primeiro.', 'آپ کی 3 پہلے سے زیرِ انتظار ہیں۔ ہماری ٹیم پہلے ان کا جواب دے گی۔', 'आपकी 3 पहले से प्रतीक्षा में हैं। हमारी टीम पहले उनका जवाब देगी।', 'May 3 ka nang naghihintay. Sasagutin muna ng aming team ang mga iyon.', 'तपाईंका 3 पहिले नै पर्खाइमा छन्। हाम्रो टोलीले पहिले तिनको जवाफ दिनेछ।', 'আপনার 3টি আগে থেকেই অপেক্ষায় আছে। আমাদের দল আগে সেগুলোর উত্তর দেবে।', 'Anda sudah ada 3 yang menunggu. Pasukan kami akan menjawabnya dahulu.'],
  eNet: ['Something went wrong. Please try again.', 'حدث خطأ. يُرجى المحاولة مرة أخرى.', 'Une erreur s’est produite. Veuillez réessayer.', 'Algo salió mal. Inténtalo de nuevo.', 'Algo correu mal. Tente novamente.', 'کچھ غلط ہو گیا۔ دوبارہ کوشش کریں۔', 'कुछ गलत हो गया। फिर कोशिश करें।', 'May nangyaring mali. Subukang muli.', 'केही गडबड भयो। फेरि प्रयास गर्नुहोस्।', 'কিছু ভুল হয়েছে। আবার চেষ্টা করুন।', 'Ada yang tidak kena. Sila cuba lagi.'],
  retry: ['Try again', 'إعادة المحاولة', 'Réessayer', 'Reintentar', 'Tentar novamente', 'دوبارہ کوشش کریں', 'फिर कोशिश करें', 'Subukang muli', 'फेरि प्रयास गर्नुहोस्', 'আবার চেষ্টা করুন', 'Cuba lagi'],
  mine: ['Your distances', 'مسافاتك', 'Vos distances', 'Tus distancias', 'As suas distâncias', 'آپ کے فاصلے', 'आपकी दूरियाँ', 'Ang iyong mga distansya', 'तपाईंका दूरीहरू', 'আপনার দূরত্ব', 'Jarak anda'],
  stWait: ['Waiting', 'قيد المراجعة', 'En attente', 'Pendiente', 'Em espera', 'زیرِ انتظار', 'प्रतीक्षा में', 'Naghihintay', 'पर्खाइमा', 'অপেক্ষায়', 'Menunggu'],
  stOk: ['Approved', 'تمت الموافقة', 'Validée', 'Aprobada', 'Aprovada', 'منظور', 'मंज़ूर', 'Naaprubahan', 'स्वीकृत', 'অনুমোদিত', 'Diluluskan'],
  stNo: ['Declined', 'مرفوضة', 'Refusée', 'Rechazada', 'Recusada', 'نامنظور', 'अस्वीकृत', 'Tinanggihan', 'अस्वीकृत', 'প্রত্যাখ্যাত', 'Ditolak'],
  stStaff: ['Added by our team', 'أضافها فريقنا', 'Ajoutée par notre équipe', 'Añadida por nuestro equipo', 'Adicionada pela nossa equipa', 'ہماری ٹیم نے شامل کیا', 'हमारी टीम ने जोड़ा', 'Idinagdag ng aming team', 'हाम्रो टोलीले थपेको', 'আমাদের দল যোগ করেছে', 'Ditambah oleh pasukan kami'],
  withdraw: ['Take back', 'سحب', 'Retirer', 'Retirar', 'Retirar', 'واپس لیں', 'वापस लें', 'Bawiin', 'फिर्ता लिनुहोस्', 'ফিরিয়ে নিন', 'Tarik balik'],
  loadErr: ['We could not load the leaderboard.', 'تعذّر تحميل لوحة المتصدرين.', 'Impossible de charger le classement.', 'No se pudo cargar la clasificación.', 'Não foi possível carregar a classificação.', 'لیڈر بورڈ لوڈ نہیں ہو سکا۔', 'लीडरबोर्ड लोड नहीं हो सका।', 'Hindi ma-load ang leaderboard.', 'लिडरबोर्ड लोड हुन सकेन।', 'লিডারবোর্ড লোড করা যায়নি।', 'Papan pendahulu tidak dapat dimuatkan.'],
  // the Results section's boards (2026-12-08, migration 20261208160000)
  rides_month: ['Rides this month', 'الجولات هذا الشهر', 'Sorties ce mois-ci', 'Rutas este mes', 'Pedaladas este mês', 'اس مہینے کی سواریاں', 'इस महीने की सवारियाँ', 'Biyahe ngayong buwan', 'यो महिनाका सवारी', 'এই মাসের রাইড', 'Kayuhan bulan ini'],
  rides_year: ['Rides this year', 'الجولات هذا العام', 'Sorties cette année', 'Rutas este año', 'Pedaladas este ano', 'اس سال کی سواریاں', 'इस साल की सवारियाँ', 'Biyahe ngayong taon', 'यो वर्षका सवारी', 'এই বছরের রাইড', 'Kayuhan tahun ini'],
  streak: ['Saturday streak', 'سلسلة أيام السبت', 'Série du samedi', 'Racha de sábados', 'Sequência de sábados', 'ہفتے کی مسلسل سواریاں', 'लगातार शनिवार', 'Sunod-sunod na Sabado', 'लगातार शनिबार', 'টানা শনিবার', 'Sabtu berturut-turut'],
  rides_monthP: ['Finished rides this month', 'الجولات المكتملة هذا الشهر', 'Sorties terminées ce mois-ci', 'Rutas terminadas este mes', 'Pedaladas concluídas este mês', 'اس مہینے مکمل کی گئی سواریاں', 'इस महीने पूरी की गई सवारियाँ', 'Mga natapos na biyahe ngayong buwan', 'यो महिना पूरा गरिएका सवारी', 'এই মাসে শেষ করা রাইড', 'Kayuhan yang selesai bulan ini'],
  rides_yearP: ['Finished rides this year', 'الجولات المكتملة هذا العام', 'Sorties terminées cette année', 'Rutas terminadas este año', 'Pedaladas concluídas este ano', 'اس سال مکمل کی گئی سواریاں', 'इस साल पूरी की गई सवारियाँ', 'Mga natapos na biyahe ngayong taon', 'यो वर्ष पूरा गरिएका सवारी', 'এই বছরে শেষ করা রাইড', 'Kayuhan yang selesai tahun ini'],
  streakP: ['Saturday rides in a row', 'جولات السبت المتتالية', 'Sorties du samedi d’affilée', 'Sábados seguidos rodando', 'Sábados seguidos a pedalar', 'لگاتار ہفتے کی سواریاں', 'लगातार शनिवार की सवारियाँ', 'Sunod-sunod na biyahe tuwing Sabado', 'लगातार शनिबारका सवारी', 'টানা শনিবারের রাইড', 'Kayuhan Sabtu berturut-turut'],
  dist: ['Distance', 'المسافة', 'Distance', 'Distancia', 'Distância', 'فاصلہ', 'दूरी', 'Distansya', 'दूरी', 'দূরত্ব', 'Jarak'],
  rides: ['Rides', 'الجولات', 'Sorties', 'Rutas', 'Pedaladas', 'سواریاں', 'सवारियाँ', 'Mga biyahe', 'सवारी', 'রাইড', 'Kayuhan'],
  streakG: ['Streak', 'السلسلة', 'Série', 'Racha', 'Sequência', 'سلسلہ', 'सिलसिला', 'Sunod-sunod', 'निरन्तरता', 'ধারাবাহিকতা', 'Berturut-turut'],
  ageL: ['Age', 'العمر', 'Âge', 'Edad', 'Idade', 'عمر', 'आयु', 'Edad', 'उमेर', 'বয়স', 'Umur'],
  ageAll: ['All ages', 'كل الأعمار', 'Tous âges', 'Todas las edades', 'Todas as idades', 'تمام عمریں', 'सभी आयु', 'Lahat ng edad', 'सबै उमेर', 'সব বয়স', 'Semua umur'],
  u30: ['Under 30', 'أقل من 30', 'Moins de 30 ans', 'Menos de 30', 'Menos de 30', '30 سے کم', '30 से कम', 'Wala pang 30', '30 भन्दा कम', '30-এর কম', 'Bawah 30'],
  a30: ['30–39', '30–39', '30–39', '30–39', '30–39', '30–39', '30–39', '30–39', '30–39', '30–39', '30–39'],
  a40: ['40–49', '40–49', '40–49', '40–49', '40–49', '40–49', '40–49', '40–49', '40–49', '40–49', '40–49'],
  a50: ['50+', '50+', '50+', '50+', '50+', '50+', '50+', '50+', '50+', '50+', '50+'],
  ridesN: ['{0} rides', '{0} جولات', '{0} sorties', '{0} rutas', '{0} pedaladas', '{0} سواریاں', '{0} सवारियाँ', '{0} biyahe', '{0} सवारी', '{0}টি রাইড', '{0} kayuhan'],
  ride1: ['1 ride', 'جولة واحدة', '1 sortie', '1 ruta', '1 pedalada', '1 سواری', '1 सवारी', '1 biyahe', '1 सवारी', '1টি রাইড', '1 kayuhan'],
  satN: ['{0} Saturdays', '{0} أيام سبت', '{0} samedis', '{0} sábados', '{0} sábados', '{0} ہفتے', '{0} शनिवार', '{0} Sabado', '{0} शनिबार', '{0} শনিবার', '{0} Sabtu'],
  sat1: ['1 Saturday', 'سبت واحد', '1 samedi', '1 sábado', '1 sábado', '1 ہفتہ', '1 शनिवार', '1 Sabado', '1 शनिबार', '1 শনিবার', '1 Sabtu'],
  nextKm: ['{0} more to pass #{1}', 'تبقّى {0} لتجاوز #{1}', 'Encore {0} pour dépasser #{1}', 'Faltan {0} para pasar al #{1}', 'Faltam {0} para passar o #{1}', '#{1} سے آگے نکلنے کے لیے {0} مزید', '#{1} से आगे निकलने के लिए {0} और', '{0} pa para malampasan ang #{1}', '#{1} लाई उछिन्न अझै {0}', '#{1}-কে ছাড়াতে আরও {0}', '{0} lagi untuk memintas #{1}'],
  nextRides: ['{0} more rides to pass #{1}', 'تبقّى {0} جولات لتجاوز #{1}', 'Encore {0} sorties pour dépasser #{1}', 'Faltan {0} rutas para pasar al #{1}', 'Faltam {0} pedaladas para passar o #{1}', '#{1} سے آگے نکلنے کے لیے {0} مزید سواریاں', '#{1} से आगे निकलने के लिए {0} और सवारियाँ', '{0} biyahe pa para malampasan ang #{1}', '#{1} लाई उछिन्न अझै {0} सवारी', '#{1}-কে ছাড়াতে আরও {0}টি রাইড', '{0} kayuhan lagi untuk memintas #{1}'],
  nextRide1: ['1 more ride to pass #{1}', 'جولة واحدة أخرى لتجاوز #{1}', 'Encore 1 sortie pour dépasser #{1}', 'Falta 1 ruta para pasar al #{1}', 'Falta 1 pedalada para passar o #{1}', '#{1} سے آگے نکلنے کے لیے 1 مزید سواری', '#{1} से आगे निकलने के लिए 1 और सवारी', '1 biyahe pa para malampasan ang #{1}', '#{1} लाई उछिन्न अझै 1 सवारी', '#{1}-কে ছাড়াতে আরও 1টি রাইড', '1 kayuhan lagi untuk memintas #{1}'],
  nextSat: ['{0} more Saturdays to pass #{1}', 'تبقّى {0} أيام سبت لتجاوز #{1}', 'Encore {0} samedis pour dépasser #{1}', 'Faltan {0} sábados para pasar al #{1}', 'Faltam {0} sábados para passar o #{1}', '#{1} سے آگے نکلنے کے لیے {0} مزید ہفتے', '#{1} से आगे निकलने के लिए {0} और शनिवार', '{0} Sabado pa para malampasan ang #{1}', '#{1} लाई उछिन्न अझै {0} शनिबार', '#{1}-কে ছাড়াতে আরও {0} শনিবার', '{0} Sabtu lagi untuk memintas #{1}'],
  nextSat1: ['1 more Saturday to pass #{1}', 'سبت واحد آخر لتجاوز #{1}', 'Encore 1 samedi pour dépasser #{1}', 'Falta 1 sábado para pasar al #{1}', 'Falta 1 sábado para passar o #{1}', '#{1} سے آگے نکلنے کے لیے 1 مزید ہفتہ', '#{1} से आगे निकलने के लिए 1 और शनिवार', '1 Sabado pa para malampasan ang #{1}', '#{1} लाई उछिन्न अझै 1 शनिबार', '#{1}-কে ছাড়াতে আরও 1 শনিবার', '1 Sabtu lagi untuk memintas #{1}'],
  offKm: ['You are not on this board yet. Ride with us or add a distance to get on it.', 'اسمك ليس على هذه اللوحة بعد. يظهر عليها بعد جولة معنا أو بعد إضافة مسافة.', 'Vous n’êtes pas encore dans ce classement. Roulez avec nous ou ajoutez une distance pour y figurer.', 'Aún no estás en esta clasificación. Rueda con nosotros o añade una distancia para aparecer.', 'Ainda não está nesta classificação. Pedale connosco ou adicione uma distância para aparecer.', 'آپ ابھی اس بورڈ پر نہیں ہیں۔ اس پر آنے کے لیے ہمارے ساتھ سواری کریں یا فاصلہ شامل کریں۔', 'आप अभी इस बोर्ड पर नहीं हैं। इस पर आने के लिए हमारे साथ सवारी करें या दूरी जोड़ें।', 'Wala ka pa sa board na ito. Bumiyahe kasama namin o magdagdag ng distansya para mapasama.', 'तपाईं अझै यो बोर्डमा हुनुहुन्न। यसमा आउन हामीसँग सवारी गर्नुहोस् वा दूरी थप्नुहोस्।', 'আপনি এখনও এই বোর্ডে নেই। এতে আসতে আমাদের সাথে রাইড করুন বা দূরত্ব যোগ করুন।', 'Anda belum berada di papan ini. Berkayuh bersama kami atau tambah jarak untuk tersenarai.'],
  offRides: ['You are not on this board yet. Finish a ride with us to get on it.', 'اسمك ليس على هذه اللوحة بعد. يظهر عليها بعد إكمال جولة معنا.', 'Vous n’êtes pas encore dans ce classement. Terminez une sortie avec nous pour y figurer.', 'Aún no estás en esta clasificación. Termina una ruta con nosotros para aparecer.', 'Ainda não está nesta classificação. Conclua uma pedalada connosco para aparecer.', 'آپ ابھی اس بورڈ پر نہیں ہیں۔ اس پر آنے کے لیے ہمارے ساتھ ایک سواری مکمل کریں۔', 'आप अभी इस बोर्ड पर नहीं हैं। इस पर आने के लिए हमारे साथ एक सवारी पूरी करें।', 'Wala ka pa sa board na ito. Tapusin ang isang biyahe kasama namin para mapasama.', 'तपाईं अझै यो बोर्डमा हुनुहुन्न। यसमा आउन हामीसँग एउटा सवारी पूरा गर्नुहोस्।', 'আপনি এখনও এই বোর্ডে নেই। এতে আসতে আমাদের সাথে একটি রাইড শেষ করুন।', 'Anda belum berada di papan ini. Selesaikan satu kayuhan bersama kami untuk tersenarai.'],
  offSat: ['You are not on this board yet. Join our Saturday ride to get on it.', 'اسمك ليس على هذه اللوحة بعد. يظهر عليها بعد المشاركة في جولة السبت.', 'Vous n’êtes pas encore dans ce classement. Rejoignez notre sortie du samedi pour y figurer.', 'Aún no estás en esta clasificación. Únete a nuestra ruta del sábado para aparecer.', 'Ainda não está nesta classificação. Junte-se à nossa pedalada de sábado para aparecer.', 'آپ ابھی اس بورڈ پر نہیں ہیں۔ اس پر آنے کے لیے ہماری ہفتے کی سواری میں شامل ہوں۔', 'आप अभी इस बोर्ड पर नहीं हैं। इस पर आने के लिए हमारी शनिवार की सवारी में शामिल हों।', 'Wala ka pa sa board na ito. Sumali sa aming biyahe tuwing Sabado para mapasama.', 'तपाईं अझै यो बोर्डमा हुनुहुन्न। यसमा आउन हाम्रो शनिबारको सवारीमा सामेल हुनुहोस्।', 'আপনি এখনও এই বোর্ডে নেই। এতে আসতে আমাদের শনিবারের রাইডে যোগ দিন।', 'Anda belum berada di papan ini. Sertai kayuhan Sabtu kami untuk tersenarai.'],
  noGender: ['Add your gender to your account to get on the boards.', 'يلزم تحديد الجنس في حسابك ليظهر اسمك على اللوحات.', 'Indiquez votre genre dans votre compte pour figurer dans les classements.', 'Añade tu género en tu cuenta para aparecer en las clasificaciones.', 'Adicione o seu género na sua conta para aparecer nas classificações.', 'لیڈر بورڈز پر آنے کے لیے اپنے اکاؤنٹ میں اپنی جنس شامل کریں۔', 'बोर्ड पर आने के लिए अपने खाते में अपना लिंग जोड़ें।', 'Idagdag ang iyong kasarian sa iyong account para mapasama sa mga board.', 'बोर्डमा आउन आफ्नो खातामा आफ्नो लिङ्ग थप्नुहोस्।', 'বোর্ডে আসতে আপনার অ্যাকাউন্টে আপনার লিঙ্গ যোগ করুন।', 'Tambah jantina anda dalam akaun untuk masuk ke papan.'],
  near: ['Around you', 'من حولك', 'Autour de vous', 'A tu alrededor', 'À sua volta', 'آپ کے آس پاس', 'आपके आसपास', 'Malapit sa iyo', 'तपाईंको वरिपरि', 'আপনার আশেপাশে', 'Di sekitar anda'],
  find: ['Find a rider on this board', 'البحث عن اسم في هذه اللوحة', 'Trouver un cycliste dans ce classement', 'Buscar un ciclista en esta clasificación', 'Procurar um ciclista nesta classificação', 'اس بورڈ پر کسی رائیڈر کو تلاش کریں', 'इस बोर्ड पर किसी राइडर को खोजें', 'Maghanap ng rider sa board na ito', 'यो बोर्डमा राइडर खोज्नुहोस्', 'এই বোর্ডে রাইডার খুঁজুন', 'Cari penunggang di papan ini'],
  noHit: ['No rider on this board matches.', 'لا يوجد اسم مطابق في هذه اللوحة.', 'Aucun cycliste de ce classement ne correspond.', 'Ningún ciclista de esta clasificación coincide.', 'Nenhum ciclista desta classificação corresponde.', 'اس بورڈ پر کوئی رائیڈر میل نہیں کھاتا۔', 'इस बोर्ड पर कोई राइडर मेल नहीं खाता।', 'Walang tumugmang rider sa board na ito.', 'यो बोर्डमा कुनै राइडर मेल खाँदैन।', 'এই বোর্ডে কোনো রাইডার মেলেনি।', 'Tiada penunggang di papan ini yang sepadan.'],
  up: ['Up {0} since the week began', 'تقدّم {0} منذ بداية الأسبوع', 'Gagné {0} depuis le début de la semaine', 'Subió {0} desde el inicio de la semana', 'Subiu {0} desde o início da semana', 'ہفتے کے آغاز سے {0} اوپر', 'सप्ताह की शुरुआत से {0} ऊपर', 'Umakyat ng {0} mula simula ng linggo', 'हप्ताको सुरुदेखि {0} माथि', 'সপ্তাহের শুরু থেকে {0} উপরে', 'Naik {0} sejak awal minggu'],
  down: ['Down {0} since the week began', 'تراجع {0} منذ بداية الأسبوع', 'Perdu {0} depuis le début de la semaine', 'Bajó {0} desde el inicio de la semana', 'Desceu {0} desde o início da semana', 'ہفتے کے آغاز سے {0} نیچے', 'सप्ताह की शुरुआत से {0} नीचे', 'Bumaba ng {0} mula simula ng linggo', 'हप्ताको सुरुदेखि {0} तल', 'সপ্তাহের শুরু থেকে {0} নিচে', 'Turun {0} sejak awal minggu'],
  yourPlace: ['Your place', 'مركزك', 'Votre place', 'Tu puesto', 'A sua posição', 'آپ کی پوزیشن', 'आपका स्थान', 'Ang puwesto mo', 'तपाईंको स्थान', 'আপনার স্থান', 'Kedudukan anda'],
  podium: ['Top three', 'المراكز الثلاثة الأولى', 'Les trois premiers', 'Los tres primeros', 'Os três primeiros', 'پہلے تین', 'शीर्ष तीन', 'Nangungunang tatlo', 'शीर्ष तीन', 'শীর্ষ তিন', 'Tiga teratas'],
  emptyB: ['No one is on this board yet.', 'لا أحد على هذه اللوحة بعد.', 'Personne n’est encore dans ce classement.', 'Aún no hay nadie en esta clasificación.', 'Ainda não há ninguém nesta classificação.', 'ابھی اس بورڈ پر کوئی نہیں ہے۔', 'अभी इस बोर्ड पर कोई नहीं है।', 'Wala pang tao sa board na ito.', 'अहिलेसम्म यो बोर्डमा कोही छैन।', 'এই বোর্ডে এখনও কেউ নেই।', 'Belum ada sesiapa di papan ini.'],
  signin: ['Sign in to see the leaderboards.', 'يلزم تسجيل الدخول لعرض لوحات المتصدرين.', 'Connectez-vous pour voir les classements.', 'Inicia sesión para ver las clasificaciones.', 'Inicie sessão para ver as classificações.', 'لیڈر بورڈز دیکھنے کے لیے سائن ان کریں۔', 'लीडरबोर्ड देखने के लिए साइन इन करें।', 'Mag-sign in para makita ang mga leaderboard.', 'लिडरबोर्ड हेर्न साइन इन गर्नुहोस्।', 'লিডারবোর্ড দেখতে সাইন ইন করুন।', 'Log masuk untuk melihat papan pendahulu.'],
  signBtn: ['Sign in', 'تسجيل الدخول', 'Se connecter', 'Iniciar sesión', 'Iniciar sessão', 'سائن ان کریں', 'साइन इन करें', 'Mag-sign in', 'साइन इन गर्नुहोस्', 'সাইন ইন করুন', 'Log masuk'],
  // staff
  sTitle: ['Distance leaderboards', 'لوحات المسافات', 'Classements des distances', 'Clasificaciones de distancia', 'Classificações de distância', 'فاصلے کے لیڈر بورڈز', 'दूरी के लीडरबोर्ड', 'Mga leaderboard ng distansya', 'दूरीका लिडरबोर्ड', 'দূরত্বের লিডারবোর্ড', 'Papan pendahulu jarak'],
  sMembers: ['Members only', 'الأعضاء فقط', 'Membres seulement', 'Solo miembros', 'Só membros', 'صرف اراکین', 'केवल सदस्य', 'Mga miyembro lang', 'सदस्य मात्र', 'শুধু সদস্য', 'Ahli sahaja'],
  sWaiting: ['Waiting for approval', 'بانتظار الموافقة', 'En attente de validation', 'Pendientes de aprobación', 'À espera de aprovação', 'منظوری کے منتظر', 'मंज़ूरी की प्रतीक्षा', 'Naghihintay ng pag-apruba', 'स्वीकृतिको पर्खाइमा', 'অনুমোদনের অপেক্ষায়', 'Menunggu kelulusan'],
  sEntries: ['Distances entered', 'المسافات المُدخلة', 'Distances saisies', 'Distancias introducidas', 'Distâncias registadas', 'درج کیے گئے فاصلے', 'दर्ज दूरियाँ', 'Mga naitalang distansya', 'दर्ता गरिएका दूरी', 'লেখা দূরত্ব', 'Jarak yang direkodkan'],
  sMore: ['Show more', 'عرض المزيد', 'Afficher plus', 'Mostrar más', 'Mostrar mais', 'مزید دکھائیں', 'और दिखाएँ', 'Ipakita pa', 'थप देखाउनुहोस्', 'আরও দেখান', 'Tunjuk lagi'],
  sAcct: ['Account', 'الحساب', 'Compte', 'Cuenta', 'Conta', 'اکاؤنٹ', 'खाता', 'Account', 'खाता', 'অ্যাকাউন্ট', 'Akaun'],
  sFind: ['Search by name or phone', 'ابحث بالاسم أو الجوال', 'Rechercher par nom ou téléphone', 'Buscar por nombre o teléfono', 'Pesquisar por nome ou telefone', 'نام یا فون سے تلاش کریں', 'नाम या फ़ोन से खोजें', 'Hanapin ayon sa pangalan o telepono', 'नाम वा फोनले खोज्नुहोस्', 'নাম বা ফোন দিয়ে খুঁজুন', 'Cari dengan nama atau telefon'],
  sApprove: ['Approve', 'موافقة', 'Valider', 'Aprobar', 'Aprovar', 'منظور کریں', 'मंज़ूर करें', 'Aprubahan', 'स्वीकृत गर्नुहोस्', 'অনুমোদন', 'Luluskan'],
  sDecline: ['Decline', 'رفض', 'Refuser', 'Rechazar', 'Recusar', 'نامنظور کریں', 'अस्वीकार करें', 'Tanggihan', 'अस्वीकार गर्नुहोस्', 'প্রত্যাখ্যান', 'Tolak'],
  sRemove: ['Remove', 'حذف', 'Supprimer', 'Quitar', 'Remover', 'ہٹائیں', 'हटाएँ', 'Alisin', 'हटाउनुहोस्', 'সরান', 'Buang'],
  sRemoveQ: ['Remove this distance? The boards and badges follow at once.', 'حذف هذه المسافة؟ تتغير اللوحات والأوسمة فورًا.', 'Supprimer cette distance ? Les classements et badges suivent aussitôt.', '¿Quitar esta distancia? Las clasificaciones y las insignias cambian al momento.', 'Remover esta distância? As classificações e conquistas mudam de imediato.', 'یہ فاصلہ ہٹائیں؟ لیڈر بورڈ اور بیج فوراً بدل جائیں گے۔', 'यह दूरी हटाएँ? लीडरबोर्ड और बैज तुरंत बदल जाएँगे।', 'Alisin ang distansyang ito? Agad na susunod ang mga leaderboard at badge.', 'यो दूरी हटाउने? लिडरबोर्ड र ब्याज तुरुन्तै बदलिन्छन्।', 'এই দূরত্ব সরাবেন? লিডারবোর্ড ও ব্যাজ সঙ্গে সঙ্গে বদলাবে।', 'Buang jarak ini? Papan pendahulu dan lencana berubah serta-merta.'],
  sReply: ['Reply to the rider (optional)', 'رد على العميل (اختياري)', 'Réponse au cycliste (facultatif)', 'Respuesta al ciclista (opcional)', 'Resposta ao ciclista (opcional)', 'رائیڈر کو جواب (اختیاری)', 'राइडर को जवाब (वैकल्पिक)', 'Sagot sa rider (opsyonal)', 'राइडरलाई जवाफ (ऐच्छिक)', 'রাইডারকে উত্তর (ঐচ্ছিক)', 'Balasan kepada penunggang (pilihan)'],
  sKmCount: ['km to count', 'الكيلومترات المحتسبة', 'km retenus', 'km que cuentan', 'km a contar', 'شمار ہونے والے کلومیٹر', 'गिने जाने वाले किमी', 'km na bibilangin', 'गनिने किमी', 'গণনার কিমি', 'km dikira'],
  sProof: ['View proof', 'عرض الإثبات', 'Voir la preuve', 'Ver la prueba', 'Ver a prova', 'ثبوت دیکھیں', 'प्रमाण देखें', 'Tingnan ang patunay', 'प्रमाण हेर्नुहोस्', 'প্রমাণ দেখুন', 'Lihat bukti'],
  sDown: ['Download', 'تنزيل', 'Télécharger', 'Descargar', 'Baixar', 'ڈاؤن لوڈ کریں', 'डाउनलोड करें', 'I-download', 'डाउनलोड गर्नुहोस्', 'ডাউনলোড করুন', 'Muat turun'],
  sFile: ['Typed {0}, file says {1}', 'المكتوب {0}، والملف يُظهر {1}', 'Saisi {0}, le fichier indique {1}', 'Escrito {0}, el archivo indica {1}', 'Digitado {0}, o ficheiro indica {1}', 'لکھا گیا {0}، فائل کے مطابق {1}', 'लिखा गया {0}, फ़ाइल में {1}', 'Inilagay {0}, ayon sa file {1}', 'लेखिएको {0}, फाइलमा {1}', 'লেখা {0}, ফাইলে {1}', 'Ditaip {0}, fail menunjukkan {1}'],
  sProofT: ['Proof', 'الإثبات', 'Preuve', 'Prueba', 'Prova', 'ثبوت', 'प्रमाण', 'Patunay', 'प्रमाण', 'প্রমাণ', 'Bukti'],
  sOpenPdf: ['Open the PDF', 'فتح ملف PDF', 'Ouvrir le PDF', 'Abrir el PDF', 'Abrir o PDF', 'PDF کھولیں', 'PDF खोलें', 'Buksan ang PDF', 'PDF खोल्नुहोस्', 'PDF খুলুন', 'Buka PDF'],
  sSrcSes: ['Session', 'جلسة', 'Séance', 'Sesión', 'Sessão', 'سیشن', 'सत्र', 'Session', 'सत्र', 'সেশন', 'Sesi'],
  sSrcEnt: ['Entered', 'مُدخلة', 'Saisie', 'Introducida', 'Registada', 'درج', 'दर्ज', 'Naitala', 'दर्ता', 'লেখা', 'Direkod'],
  sPub: ['Name shown', 'الاسم ظاهر', 'Nom affiché', 'Nombre visible', 'Nome visível', 'نام دکھایا', 'नाम दिखता है', 'Nakikita ang pangalan', 'नाम देखिन्छ', 'নাম দেখানো', 'Nama ditunjukkan'],
  sNotMember: ['Not a member', 'ليس عضوًا', 'Pas membre', 'No es miembro', 'Não é membro', 'رکن نہیں', 'सदस्य नहीं', 'Hindi miyembro', 'सदस्य होइन', 'সদস্য নন', 'Bukan ahli'],
  sTotalHint: ['A total should not include sessions already counted here.', 'يجب ألا يشمل المجموع جلسات محتسبة هنا مسبقًا.', 'Un total ne doit pas inclure des séances déjà comptées ici.', 'Un total no debe incluir sesiones ya contadas aquí.', 'Um total não deve incluir sessões já contadas aqui.', 'کل میں وہ سیشن شامل نہ ہوں جو یہاں پہلے سے شمار ہیں۔', 'कुल में वे सत्र शामिल न हों जो यहाँ पहले से गिने गए हैं।', 'Hindi dapat kasama sa kabuuan ang mga session na nabilang na rito.', 'जम्मामा यहाँ पहिले नै गनिएका सत्र नराख्नुहोस्।', 'মোটে এখানে আগে গোনা সেশন যেন না থাকে।', 'Jumlah tidak patut termasuk sesi yang sudah dikira di sini.'],
  sSaved: ['Saved', 'تم الحفظ', 'Enregistré', 'Guardado', 'Guardado', 'محفوظ ہو گیا', 'सहेजा गया', 'Na-save', 'सेभ भयो', 'সেভ হয়েছে', 'Disimpan'],
  sNote: ['Note', 'ملاحظة', 'Note', 'Nota', 'Nota', 'نوٹ', 'नोट', 'Tala', 'नोट', 'নোট', 'Nota'],
  sPodium: ['Gold, Silver and Bronze go to the three longest single rides staff entered or approved, men and women apart.', 'تذهب الذهبية والفضية والبرونزية لأطول ثلاث جولات منفردة أدخلها الفريق أو وافق عليها، للرجال والنساء كل على حدة.', 'Or, Argent et Bronze vont aux trois plus longues sorties saisies ou validées par l’équipe, hommes et femmes à part.', 'Oro, Plata y Bronce van a las tres rutas más largas que el equipo introdujo o aprobó, hombres y mujeres por separado.', 'Ouro, Prata e Bronze vão para as três pedaladas mais longas registadas ou aprovadas pela equipa, homens e mulheres à parte.', 'گولڈ، سلور اور برونز ٹیم کی درج یا منظور کردہ تین سب سے لمبی سواریوں کو، مرد اور خواتین الگ۔', 'गोल्ड, सिल्वर और ब्रॉन्ज़ टीम द्वारा दर्ज या मंज़ूर तीन सबसे लंबी सवारियों को, पुरुष और महिलाएँ अलग।', 'Ang Gold, Silver at Bronze ay para sa tatlong pinakamahabang biyaheng itinala o inaprubahan ng team, hiwalay ang lalaki at babae.', 'गोल्ड, सिल्भर र ब्रोन्ज टोलीले दर्ता वा स्वीकृत गरेका तीन सबैभन्दा लामो सवारीलाई, पुरुष र महिला छुट्टै।', 'গোল্ড, সিলভার ও ব্রোঞ্জ দলের লেখা বা অনুমোদিত তিনটি দীর্ঘতম রাইডে, পুরুষ ও নারী আলাদা।', 'Emas, Perak dan Gangsa untuk tiga kayuhan terpanjang yang direkod atau diluluskan pasukan, lelaki dan wanita berasingan.'],
};
function _dT(k) { const row = DBD_T[k] || [''], i = DBD_LANGS.indexOf(S.lang); return row[i < 0 ? 0 : i] || row[0]; }
function _dF(k, ...v) { return v.reduce((s, x, i) => s.split('{' + i + '}').join(String(x)), _dT(k)); }
const _DBD_EL = { '@': 'this' }, _DBD_EV = { '@': 'event' };
const DBD_BOARDS = ['longest', 'month', 'lifetime', 'year'];
const DBD_PDF_MAX = 2 * 1024 * 1024;
const DBD_LINK = 'experiences.micromobility.sa/leaderboard';
function _dbdLent() { return window._dbdDeps || {}; }
function _dbdW(k, d) { const dep = _dbdLent(); let w = null; try { w = dep.words && dep.words(); } catch (_) {} return (w && w[k]) || d; }
function _dbdCust() { const c = S.loggedIn || (typeof getSession === 'function' ? getSession() : null); return c && c.id && c.session_token ? c : null; }
// A distance as the page writes it: a whole number without its point, else one decimal; Latin digits in every language.
function _dbdNum(v) { const n = Math.round((Number(v) || 0) * 10) / 10; return Number.isInteger(n) ? String(n) : n.toFixed(1); }
// Every distance in kilometres and miles (the user, 2026-11-28: "show the mileage in miles and km in the leaderboard"); the
// miles are worked out from the km (1 km = 0.621371 mi), to one decimal.
const DBD_MI = 0.621371;
function _dbdKm(v) { return _dF('km', _dbdNum(v)) + ' · ' + _dF('mi', _dbdNum((Number(v) || 0) * DBD_MI)); }
// A typed number: Arabic and Persian digits and a comma for the point are read too.
function _dbdRead(v) {
  const s = String(v == null ? '' : v).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776)).replace(/[٫,]/g, '.').trim();
  return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
}
const DBD_MEDAL = { 1: ['lr1', 'gold'], 2: ['lr2', 'silver'], 3: ['lr3', 'orange'] };
function _dbdMedal(n, cls) { const m = DBD_MEDAL[n]; return m && typeof _bdgMedal === 'function' ? _bdgMedal(m[0], m[1], cls) : ''; }

// ── The rider's boards: Results › Leaderboards (the Results section, 2026-12-08, migration 20261208160000) ───────────────
// The user: "search for the best way to visualize and display community leaderboard i want it to have a page the same way
// results have". Their picks: drawn inside the Results tab's Leaderboards part (_dbdMount(host, o), the app's renderRsec),
// signed-in accounts only (distance_board answers {ok:false, error:'signin'} otherwise: the sign-in line). Seven boards in
// three groups (Distance: Longest ride, This month, This year, Lifetime; Rides: this month, this year; Streak: Saturdays in
// a row), All / Men / Women (the account's own gender first), an age band (p_age); the account's place pinned on top (the
// figure, what it takes to pass the next place, the week's movement, Share, Add a distance), the podium (1-3, the number
// written on each medal), places 4-10, Around you (`near`: 5 above and 5 below once the account is past 10) and Find a
// rider (p_q, 300 ms after typing, 2 letters or more: its `hits` stand in for the list until cleared). Arrows: a row's
// `pr` (its place when the week began) against `r`; none with an age band or All (the server sends no pr then).
// No count of riders anywhere (the owner's rule): only places, names and figures.
const DBD_ALL = ['longest', 'month', 'year', 'lifetime', 'rides_month', 'rides_year', 'streak'];
const DBD_RB = [['dist', ['longest', 'month', 'year', 'lifetime']], ['rides', ['rides_month', 'rides_year']], ['streakG', ['streak']]];
const DBD_AGES = [['', 'ageAll'], ['u30', 'u30'], ['30s', 'a30'], ['40s', 'a40'], ['50p', 'a50']];
function _dbdState() { return S._dbd || (S._dbd = { b: 'longest', g: '', age: '', q: '', cache: {}, hits: {}, mine: null, host: null, forId: null }); }
function _dbdKey(b, g, a) { return b + ':' + g + ':' + (a || ''); }
function _dbdCur() { const D = _dbdState(); return D.cache[_dbdKey(D.b, D.g, D.age)]; }
function _dbdStale(hit, c) { return !hit || hit.err || hit.signin || Date.now() - hit.at > 6e4 || hit.forId !== (c ? c.id : ''); }
function _dbdUnit(b) { return DBD_BOARDS.includes(b) ? 'km' : b === 'streak' ? 'sat' : 'rides'; }
// A board's figure: km and miles on the distance boards, else rides or Saturdays (one of each said in the singular).
function _dbdFig(unit, v, km) {
  if (unit === 'km') return _dbdKm(km != null ? km : v);
  const n = Math.round(Number(v) || 0);
  return unit === 'sat' ? (n === 1 ? _dT('sat1') : _dF('satN', n)) : (n === 1 ? _dT('ride1') : _dF('ridesN', n));
}
async function _dbdFetch(b, g, a, q) {
  const D = _dbdState(), c = _dbdCust(), key = _dbdKey(b, g, a);
  let r;
  try { r = await sb.rpc('distance_board', { p_board: b, p_gender: g, p_id: c ? c.id : null, p_token: c ? c.session_token : null, p_age: a || null, p_q: q || null }); } catch (e) { r = { error: e }; }
  const now = _dbdCust(); if ((now ? now.id : '') !== (c ? c.id : '') || D !== S._dbd || D.forId !== (c ? c.id : '')) return; // signed out (or another account in) meanwhile: not theirs to see
  const x = r && !r.error && r.data, arr = (v) => (Array.isArray(v) ? v.filter((y) => y && typeof y === 'object') : []);
  const out = x && x.ok ? { at: Date.now(), unit: x.unit || _dbdUnit(b), rows: arr(x.rows), near: arr(x.near), hits: arr(x.hits), me: x.me && typeof x.me === 'object' ? x.me : null, forId: c ? c.id : '' }
    : x && x.error === 'signin' ? { at: Date.now(), signin: true } : { at: Date.now(), err: true };
  if (q) { D.hits[key + '|' + q] = out; if (D.q === q && _dbdKey(D.b, D.g, D.age) === key) _dbdListPaint(); return; }
  D.cache[key] = out;
  if (_dbdKey(D.b, D.g, D.age) === key) _dbdPaint();
}
async function _dbdMineFetch() {
  const D = _dbdState(), c = _dbdCust(); if (!c) { D.mine = null; return; }
  let r;
  try { r = await sb.rpc('customer_distances', { p_id: c.id, p_token: c.session_token }); } catch (e) { r = { error: e }; }
  const a = r && !r.error && r.data;
  if (!a || !a.ok) return;
  const was = D.mine && D.mine.forId === c.id ? JSON.stringify([D.mine.medal, D.mine.claims]) : null;
  D.mine = { ...a, forId: c.id, at: Date.now() };
  if (was !== JSON.stringify([a.medal, a.claims])) _dbdPaint(); // the same medal and claims: nothing to draw again
}
// o.board: the board to show (a Community card, My results' places, /leaderboard).
function _dbdMount(host, o) {
  const D = _dbdState(), c = _dbdCust(), opt = o || {}, fid = c ? c.id : '';
  D.host = host || null;
  if (D.forId !== fid) { D.forId = fid; D.g = ''; D.age = ''; D.q = ''; D.fOpen = false; D.cache = {}; D.hits = {}; D.mine = null; } // another account: nothing of the last one's
  if (opt.board && DBD_ALL.includes(opt.board) && opt.board !== D.b) { D.b = opt.board; D.q = ''; }
  if (!D.g) D.g = _dbdOwnG(c);
  _dbdPaint();
  if (!c) return;
  if (_dbdStale(_dbdCur(), c)) _dbdFetch(D.b, D.g, D.age);
  if (!(D.mine && D.mine.forId === c.id && Date.now() - D.mine.at < 6e4)) _dbdMineFetch(); // a claim or a withdraw asks again at once
}
function _dbdSet(k, v) {
  const D = _dbdState();
  if (k === 'b' && DBD_ALL.includes(v)) D.b = v; else if (k === 'g' && (v === 'male' || v === 'female' || v === 'all')) D.g = v;
  else if (k === 'a' && DBD_AGES.some(([x]) => x === v)) D.age = v; else return;
  D.q = ''; clearTimeout(D.qt);
  const c = _dbdCust();
  _dbdPaint();
  if (c && _dbdStale(_dbdCur(), c)) _dbdFetch(D.b, D.g, D.age);
}
function _dbdRetry() { const D = _dbdState(); delete D.cache[_dbdKey(D.b, D.g, D.age)]; _dbdPaint(); _dbdFetch(D.b, D.g, D.age); }
function _dbdSignIn() { const dep = _dbdLent(); try { if (dep.signin) dep.signin(); } catch (_) {} }
function _dbdAcct() { const dep = _dbdLent(); try { if (dep.account) dep.account(); } catch (_) {} }
function _dbdBoardName(b) { return _dT(DBD_T[b] && DBD_ALL.includes(b) ? b : 'longest'); }
// The board on screen, by its full name: the button and the picture say the same.
function _dbdSay(b) { return b === 'longest' ? _dT('longest') : _dT(b + 'P'); }
function _dbdOwnG(c) { return c && c.gender === 'female' ? 'female' : c && c.gender === 'male' ? 'male' : 'all'; }
// The top of the page (the owner, 2026-12-25): one button names the board and opens the seven in a pop-up; gender and age behind
// Filters, with how many differ from how the page starts (the rider's own gender, every age).
const DBD_CHEV = '<svg aria-hidden="true" class="cu-ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const DBD_IC_F = '<svg aria-hidden="true" class="cu-ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>';
function _dbdFilt() { const D = _dbdState(); D.fOpen = !D.fOpen; _dbdPaint(); const f = document.getElementById('dbd-fbtn'); if (f) f.focus({ preventScroll: true }); }
function _dbdPickB() {
  const m = document.getElementById('confirm-modal'), D = _dbdState(); if (!m) return;
  m.style.display = 'block';
  m.innerHTML = `<div class="modal-backdrop cm-backdrop" data-on-click="${_on('_dbdPickBd', _DBD_EV, _DBD_EL)}">
    <div class="confirm-box cm-box dbd-pick" role="dialog" aria-modal="true" aria-labelledby="dbd-pick-t">
      <div class="chrome-dh10"><div class="chrome-dt" id="dbd-pick-t">${esc(_dT('title'))}</div>
        <button type="button" data-on-click="${_on('_dbdPickClose')}" aria-label="${esc(_dbdW('close', 'Close'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="dbd-boards">${DBD_RB.map(([g, bs]) => `<div class="dbd-bg" role="group" aria-labelledby="dbd-bg-${g}"><span class="dbd-bgl" id="dbd-bg-${g}">${esc(_dT(g))}</span>${bs.map((b) => `<button type="button" class="dbd-bo${b === D.b ? ' active' : ''}" aria-pressed="${b === D.b}" data-on-click="${_on('_dbdPick', b)}"><span>${esc(_dbdBoardName(b))}</span>${b === D.b ? _cuIc('tick', 18) : ''}</button>`).join('')}</div>`).join('')}</div>
    </div></div>`;
  const f = m.querySelector('.dbd-bo.active'); if (f) try { f.focus({ preventScroll: true }); } catch (_) {}
}
function _dbdPickClose() { closeConfirm(); const f = document.getElementById('dbd-bbtn'); if (f) f.focus({ preventScroll: true }); }
function _dbdPickBd(ev, el) { if (ev.target === el) _dbdPickClose(); }
function _dbdPick(b) { closeConfirm(); _dbdSet('b', b); const f = document.getElementById('dbd-bbtn'); if (f) f.focus({ preventScroll: true }); }
function _dbdSwitch(k, list, on, label) {
  return `<div class="dbd-sw" role="group"${label ? ` aria-label="${esc(label)}"` : ''}>${list.map(([v, w]) => `<button type="button" class="dbd-sb${v === on ? ' active' : ''}" aria-pressed="${v === on}" data-on-click="${_on('_dbdSet', k, v)}">${esc(w)}</button>`).join('')}</div>`;
}
function _dbdPills(k, list, on, label) {
  return `<div class="dbd-pills" role="group"${label ? ` aria-label="${esc(label)}"` : ''}>${list.map(([v, w]) => `<button type="button" class="dbd-pl${v === on ? ' active' : ''}" aria-pressed="${v === on}" data-on-click="${_on('_dbdSet', k, v)}">${esc(w)}</button>`).join('')}</div>`;
}
// The week's movement: a drawn chevron and the places gained or lost; nothing when the same, unknown, or filtered.
function _dbdArrow(r) {
  const D = _dbdState();
  if (D.age || D.g === 'all' || !r || r.pr == null || r.r == null) return '';
  const d = Number(r.pr) - Number(r.r); if (!Number.isFinite(d) || !d) return '';
  const up = d > 0, n = Math.abs(d), say = _dF(up ? 'up' : 'down', n);
  return `<span class="dbd-mv ${up ? 'up' : 'down'}" title="${esc(say)}"><svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${up ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}"/></svg><span aria-hidden="true" dir="ltr">${n}</span><span class="sr-only">${esc(say)}</span></span>`;
}
function _dbdRowHtml(r, unit) {
  return `<li class="dbd-row${r.mine ? ' mine' : ''}"><span class="dbd-r">${esc(String(r.r))}</span>
      <bdi class="dbd-nm">${r.medal ? _dbdMedal(r.medal, 'dbd-medal') : ''}<span class="dbd-nmt">${esc(r.name || _dT('member'))}</span>${r.mine ? ` <span class="dbd-you">${esc(_dT('you'))}</span>` : ''}</bdi>
      <span class="dbd-km" dir="auto">${esc(_dbdFig(unit, r.v, r.km))}</span><span class="dbd-mvc">${_dbdArrow(r)}</span></li>`;
}
// The podium: places 1 to 3 (shared places keep their number), gold, silver and bronze with the number on the medal.
function _dbdPodHtml(P, unit) {
  return `<ol class="dbd-pod" aria-label="${esc(_dT('podium'))}">${P.map((r, i) => `<li class="dbd-pod-${i + 1}${r.mine ? ' mine' : ''}">
      <span class="dbd-pmd dbd-pmd-${Math.min(3, Math.max(1, Number(r.r) || 1))}" aria-hidden="true">${esc(String(r.r))}</span><span class="sr-only">#${esc(String(r.r))}</span>
      <bdi class="dbd-pnm">${esc(r.name || _dT('member'))}</bdi>${r.mine ? `<span class="dbd-you">${esc(_dT('you'))}</span>` : ''}
      <span class="dbd-pfig" dir="auto">${esc(_dbdFig(unit, r.v, r.km))}</span>${_dbdArrow(r)}</li>`).join('')}</ol>`;
}
function _dbdBoardHtml(hit) {
  if (!hit) return `<div class="dbd-wait" role="status"></div>`;
  if (hit.err) return `<div class="dbd-err" role="alert"><span>${esc(_dT('loadErr'))}</span><button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_dbdRetry')}">${esc(_dT('retry'))}</button></div>`;
  const top = hit.rows.slice(0, 10);
  if (!top.length) return `<p class="dbd-empty">${esc(_dT('emptyB'))}</p>`;
  let k = 0; while (k < 3 && k < top.length && Number(top[k].r) <= 3) k++;
  const rest = top.slice(k), near = hit.near.filter((r) => Number(r.r) > 0);
  return `${k ? _dbdPodHtml(top.slice(0, k), hit.unit) : ''}
    ${rest.length ? `<ol class="dbd-list">${rest.map((r) => _dbdRowHtml(r, hit.unit)).join('')}</ol>` : ''}
    ${near.length ? `<h3 class="dbd-near">${esc(_dT('near'))}</h3><ol class="dbd-list dbd-nearl">${near.map((r) => _dbdRowHtml(r, hit.unit)).join('')}</ol>` : ''}`;
}
// The place to pass: the row holding the next higher figure (rows or near), else the place above.
function _dbdNextR(hit, me) {
  const want = Number(me.v != null ? me.v : me.km) + Number(me.next);
  const x = hit.rows.concat(hit.near).find((r) => Math.abs(Number(r.v != null ? r.v : r.km) - want) < 1e-6);
  return x ? Number(x.r) : Math.max(1, Number(me.r) - 1);
}
function _dbdMeHtml(c, hit) {
  const D = _dbdState(), me = hit.me; if (!me) return '';
  const M = D.mine && D.mine.forId === c.id ? D.mine : null, unit = hit.unit, ranked = me.r != null && Number(me.r) > 0, kmB = DBD_BOARDS.includes(D.b);
  let next = '';
  if (ranked && Number(me.r) > 1 && me.next != null && Number(me.next) > 0) {
    const to = _dbdNextR(hit, me), n = Number(me.next);
    next = unit === 'km' ? _dF('nextKm', _dbdKm(n), to) : unit === 'sat' ? _dF(n === 1 ? 'nextSat1' : 'nextSat', _dbdNum(n), to) : _dF(n === 1 ? 'nextRide1' : 'nextRides', _dbdNum(n), to);
  }
  // the boards rank men and women only (_lr_board): an account with no gender is told so, with no Add (full review 2026-12-22 mod1-4)
  const noG = !ranked && me.member !== false && 'gender' in me && me.gender !== 'male' && me.gender !== 'female', acct = noG && !!_dbdLent().account;
  const off = me.member === false ? _dT('onlyMembers') : noG ? _dT('noGender') : _dT(unit === 'km' ? 'offKm' : unit === 'sat' ? 'offSat' : 'offRides');
  const add = kmB && !noG;
  return `<section class="dbd-me${ranked ? ' on' : ''}" aria-labelledby="dbd-me-h"><h3 id="dbd-me-h" class="dbd-me-h">${esc(_dT('yourPlace'))}</h3>
      ${ranked ? `<div class="dbd-me-top"><div class="dbd-me-place"><span class="dbd-me-r">#${esc(String(me.r))}</span>${_dbdArrow(me)}${D.b === 'longest' && M && M.medal ? _dbdMedal(M.medal, 'dbd-medal') : ''}</div>
        <div class="dbd-me-km" dir="auto">${esc(_dbdFig(unit, me.v, me.km))}</div></div>${next ? `<p class="dbd-next">${esc(next)}</p>` : ''}` : `<p class="dbd-note">${esc(off)}</p>`}
      ${ranked || add || acct ? `<div class="dbd-acts">
        ${ranked ? `<button type="button" class="btn-primary" data-on-click="${_on('_dbdShare')}">${_cuIc('share', 16)}<span>${esc(_dbdW('share', 'Share'))}</span></button>` : ''}
        ${add ? `<button type="button" class="btn-secondary" data-on-click="${_on('_dbdClaimOpen')}">${_cuIc('plus', 16)}<span>${esc(_dT('add'))}</span></button>` : ''}
        ${acct ? `<button type="button" class="btn-secondary" data-on-click="${_on('_dbdAcct')}">${esc(_dT('sAcct'))}</button>` : ''}
      </div>` : ''}</section>`;
}
function _dbdClaimsHtml(c) {
  const D = _dbdState(), M = D.mine && D.mine.forId === c.id ? D.mine : null, L = M && Array.isArray(M.claims) ? M.claims : [];
  if (!L.length) return '';
  const st = (x) => x.source === 'staff' ? _dT('stStaff') : x.status === 'approved' ? _dT('stOk') : x.status === 'declined' ? _dT('stNo') : _dT('stWait');
  return `<div class="dbd-mine"><h3 class="dbd-h">${esc(_dT('mine'))}</h3>${D.mErr ? `<div class="pg-net" role="alert">${esc(D.mErr)}</div>` : ''}<ul class="dbd-cl">${L.map((x) => `<li class="dbd-ci st-${esc(x.source === 'staff' ? 'staff' : x.status)}">
      <div class="dbd-ci-t"><b dir="auto">${esc(_dbdKm(x.km))}</b> <span>${esc(x.kind === 'total' ? _dT('kTotal') : _dT('kRide'))}</span></div>
      <div class="dbd-ci-d">${esc(!x.d ? _dT('noDate') : x.kind === 'total' && x.from ? _bdgDay(x.from + 'T12:00:00Z') + ' – ' + _bdgDay(x.d + 'T12:00:00Z') : _bdgDay(x.d + 'T12:00:00Z'))}</div>
      <div class="dbd-ci-s"><span class="dbd-pill">${esc(st(x))}</span>${x.reply ? ` <bdi class="dbd-reply">${esc(x.reply)}</bdi>` : ''}${x.status === 'pending' && x.source === 'claim' ? ` <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_dbdWithdraw', x.id)}">${esc(_dT('withdraw'))}</button>` : ''}</div>
    </li>`).join('')}</ul></div>`;
}
function _dbdHitsHtml() {
  const D = _dbdState(); if (D.q.length < 2) return '';
  const h = D.hits[_dbdKey(D.b, D.g, D.age) + '|' + D.q];
  if (!h) return `<div class="dbd-wait dbd-wait-s" role="status"></div>`;
  if (h.err || h.signin) return `<div class="dbd-err" role="alert"><span>${esc(_dT(h.signin ? 'signin' : 'loadErr'))}</span></div>`;
  return h.hits.length ? `<ol class="dbd-list dbd-hitl">${h.hits.map((r) => _dbdRowHtml(r, h.unit)).join('')}</ol>` : `<p class="dbd-empty">${esc(_dT('noHit'))}</p>`;
}
// Typing: only the list and the hits redraw (the field keeps its focus).
function _dbdListPaint() {
  const D = _dbdState(), l = document.getElementById('dbd-lst'), h = document.getElementById('dbd-hits');
  if (l) l.hidden = D.q.length >= 2;
  if (h) h.innerHTML = _dbdHitsHtml();
}
function _dbdQ(el) {
  const D = _dbdState(), q = String((el && el.value) || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  clearTimeout(D.qt);
  if (q.length < 2) { D.q = ''; _dbdListPaint(); return; }
  D.qt = setTimeout(() => {
    D.q = q; _dbdListPaint();
    const h = D.hits[_dbdKey(D.b, D.g, D.age) + '|' + q];
    if (!h || h.err || Date.now() - h.at > 6e4) _dbdFetch(D.b, D.g, D.age, q);
  }, 300);
}
function _dbdPaint() {
  const D = _dbdState(), host = D.host; if (!host || !host.isConnected) return;
  const c = _dbdCust(), h0 = _dbdCur(), hit = h0 && c && h0.forId != null && h0.forId !== c.id ? undefined : h0, a = document.activeElement, foc = a && a.id === 'dbd-q' && host.contains(a), live = foc ? a.value : null, was = !foc && a && host.contains(a) ? [a.id, a.getAttribute('data-on-click')] : null;
  if (!c || (hit && hit.signin)) {
    host.innerHTML = `<div class="dbd-rp"><div class="dbd-sign" role="status"><p>${esc(_dT('signin'))}</p><button type="button" class="btn-primary" data-on-click="${_on('_dbdSignIn')}">${esc(_dT('signBtn'))}</button></div></div>`;
    return;
  }
  // whose list it is, in words: the gender and the age are behind Filters
  const sub = [D.g === 'all' ? '' : _dT(D.g === 'female' ? 'women' : 'men'), D.age ? _dT((DBD_AGES.find(([v]) => v === D.age) || [])[1]) : ''].filter(Boolean).join(' · '), ok = hit && !hit.err;
  const on = (D.g === _dbdOwnG(c) ? 0 : 1) + (D.age ? 1 : 0);
  host.innerHTML = `<div class="dbd-rp">
    <div class="dbd-top"><button type="button" id="dbd-bbtn" class="dbd-bbtn" aria-haspopup="dialog" data-on-click="${_on('_dbdPickB')}"><span>${esc(_dbdSay(D.b))}</span>${DBD_CHEV}</button>
      <button type="button" id="dbd-fbtn" class="rsb-fbtn" aria-expanded="${!!D.fOpen}" aria-controls="dbd-fm" data-on-click="${_on('_dbdFilt')}">${DBD_IC_F} ${esc(_dT('filters'))}${on ? ` <span class="rsb-fn">${on}</span>` : ''}</button></div>
    <div id="dbd-fm" class="rsb-fm dbd-fm"${D.fOpen ? '' : ' hidden'}>${_dbdSwitch('g', [['all', _dT('all')], ['male', _dT('men')], ['female', _dT('women')]], D.g, _dT('gL'))}
      <div class="dbd-ages">${_dbdPills('a', DBD_AGES.map(([v, k]) => [v, _dT(k)]), D.age, _dT('ageL'))}</div></div>
    ${sub ? `<p class="dbd-sub">${esc(sub)}</p>` : ''}
    ${ok ? _dbdMeHtml(c, hit) : ''}
    <div id="dbd-lst"${D.q.length >= 2 ? ' hidden' : ''}>${_dbdBoardHtml(hit)}</div>
    ${ok ? `<div class="dbd-find"><label for="dbd-q">${esc(_dT('find'))}</label><input id="dbd-q" type="search" autocomplete="off" maxlength="40" value="${esc(D.q)}" data-on-input="${_on('_dbdQ', _DBD_EL)}"></div>` : ''}
    <div id="dbd-hits" aria-live="polite">${_dbdHitsHtml()}</div>
    ${DBD_BOARDS.includes(D.b) ? _dbdClaimsHtml(c) : ''}
  </div>`;
  // what is in the field stays as typed: D.q follows only 300 ms after the last key (full review 2026-12-22 mod1-5)
  // a button keeps the keyboard's place when the board's answer paints the page again
  if (was) { const f = was[0] ? document.getElementById(was[0]) : [...host.querySelectorAll('button[data-on-click]')].find((x) => x.getAttribute('data-on-click') === was[1]); if (f) f.focus({ preventScroll: true }); }
  if (foc) { const f = document.getElementById('dbd-q'); if (f) try { f.value = live; f.focus({ preventScroll: true }); const n = f.value.length; f.setSelectionRange(n, n); } catch (_) {} }
}
// The picture: the board's name, the figure, the place and the board's gender; the medal for a podium place on the
// longest ride, else the road; the leaderboard's address at its foot (badge-share.js draws it and hands it to the share sheet).
function _dbdShare() {
  const D = _dbdState(), c = _dbdCust(), hit = _dbdCur(), me = hit && !hit.err && !hit.signin ? hit.me : null;
  if (!c || !me || !me.r || typeof _shrLoad !== 'function') return;
  const M = D.mine && D.mine.forId === c.id ? D.mine : null, medal = D.b === 'longest' && M && M.medal ? DBD_MEDAL[M.medal] : null;
  const label = _dbdSay(D.b), ageK = D.age ? (DBD_AGES.find(([v]) => v === D.age) || [])[1] : '';
  // the place is the one inside the gender and the age band picked: both are named (full review 2026-12-22 mod1-3)
  const level = (D.g === 'all' ? '#' + me.r : '#' + me.r + ' · ' + _dT(D.g === 'female' ? 'women' : 'men')) + (ageK ? ' · ' + _dT(ageK) : '');
  _shrLoad({ kind: 'dist', sub0: {
    label, name: _dbdFig(hit.unit, me.v, me.km), level, date: '',
    medal: medal ? { icon: medal[0], color: medal[1] } : { icon: 'road', color: 'green' },
    file: 'micromobility-' + D.b, foot: DBD_LINK,
  } });
}
async function _dbdWithdraw(id) {
  const c = _dbdCust(); if (!c) return;
  let r;
  try { r = await sb.rpc('customer_distance_withdraw', { p_id: c.id, p_token: c.session_token, p_claim: id }); } catch (e) { r = { error: e }; }
  const D = _dbdState();
  if (!r || r.error) { D.mErr = _dT('eNet'); _dbdPaint(); return; } // said in the list, beside the claim (full review 2026-12-22 design-rider-5)
  if (D.mErr) { D.mErr = ''; _dbdPaint(); }
  _dbdMineFetch();
}
// ── Add a distance (a claim) ─────────────────────────────────────────────────────────────────────────────
function _dbdClaimOpen() {
  if (!_dbdCust()) return;
  S._dbdC = { kind: 'ride', km: '', d: todayStr(), from: '', note: '', proof: null, err: '', busy: false };
  _dbdClaimPaint();
  const f = document.getElementById('dbd-c-km'); if (f) try { f.focus(); } catch (_) {}
}
function _dbdClaimClose() { if (S._dbdC && S._dbdC.busy) return; const m = document.getElementById('confirm-modal'); if (m && S._dbdC) { m.style.display = 'none'; m.innerHTML = ''; } S._dbdC = null; }
function _dbdClaimIn(k, el) { const d = S._dbdC; if (!d || d.busy) return; d[k] = String(el.value || ''); if (el.removeAttribute) el.removeAttribute('aria-invalid'); }
// The rider's dates: up to today, in the last five years (customer_distance_claim's v_low; full review 2026-12-22 mod1-11).
function _dbdLow(today) { const md = today.slice(4); return (Number(today.slice(0, 4)) - 5) + (md === '-02-29' ? '-02-28' : md); }
function _dbdClaimKind(v) { const d = S._dbdC; if (!d || d.busy || (v !== 'ride' && v !== 'total')) return; d.kind = v; d.err = ''; _dbdClaimPaint(); }
function _dbdClaimPaint() {
  const d = S._dbdC, m = document.getElementById('confirm-modal'); if (!d || !m) return;
  const off = d.busy ? ' disabled' : '', pf = d.proof, today = todayStr(), lim = `min="${_dbdLow(today)}" max="${today}"`;
  const inv = (f) => d.err && d.errF === f ? ' aria-invalid="true" aria-describedby="dbd-c-err"' : '';
  const radio = (v, w) => `<button type="button" class="dbd-sb${d.kind === v ? ' active' : ''}" aria-pressed="${d.kind === v}"${off} data-on-click="${_on('_dbdClaimKind', v)}">${esc(w)}</button>`;
  m.style.display = 'block';
  m.innerHTML = `<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly', _DBD_EV, _DBD_EL, '_dbdClaimClose')}">
    <div class="confirm-box dbd-c" role="dialog" aria-modal="true" aria-labelledby="dbd-c-title">
      <div class="cmy-rej-head"><div id="dbd-c-title" class="chrome-dt">${esc(_dT('add'))}</div>
        <button type="button" data-on-click="${_on('_dbdClaimClose')}" aria-label="${esc(_dbdW('close', 'Close'))}" class="chrome-x x-close"${off}>&times;</button></div>
      <div class="dbd-sw dbd-kinds" role="group" aria-labelledby="dbd-c-title">${radio('ride', _dT('kRide'))}${radio('total', _dT('kTotal'))}</div>
      <div class="form-group"><label for="dbd-c-km">${esc(_dT('cKm'))}</label><input id="dbd-c-km" type="text" inputmode="decimal" maxlength="8" dir="ltr" value="${esc(d.km)}"${off}${inv('km')} data-on-input="${_on('_dbdClaimIn', 'km', _DBD_EL)}"></div>
      ${d.kind === 'total' ? `<div class="form-row"><div class="form-group"><label for="dbd-c-from">${esc(_dT('cFrom'))}</label><input id="dbd-c-from" type="date" ${lim} value="${esc(d.from)}"${off}${inv('d')} data-on-input="${_on('_dbdClaimIn', 'from', _DBD_EL)}"></div>
        <div class="form-group"><label for="dbd-c-d">${esc(_dT('cTo'))}</label><input id="dbd-c-d" type="date" ${lim} value="${esc(d.d)}"${off}${inv('d')} data-on-input="${_on('_dbdClaimIn', 'd', _DBD_EL)}"></div></div>`
      : `<div class="form-group"><label for="dbd-c-d">${esc(_dT('cDay'))}</label><input id="dbd-c-d" type="date" ${lim} value="${esc(d.d)}"${off}${inv('d')} data-on-input="${_on('_dbdClaimIn', 'd', _DBD_EL)}"></div>`}
      <div class="form-group bdr-proof"><label for="dbd-c-file">${esc(_dT(_dbdGpxOn() ? 'cProofG' : 'cProof'))}</label>
        ${pf ? `<div class="bdr-file">${pf.kind === 'image' ? `<img class="bdr-thumb" src="${esc(pf.url)}" alt="">` : `<span class="bdr-doc">${_cuIc('doc', 22)}</span>`}<bdi class="bdr-fname">${esc(pf.name)}</bdi></div>` : ''}
        <label class="btn-secondary vt-pick"><input type="file" id="dbd-c-file" accept="image/*,application/pdf,.pdf${_dbdGpxOn() ? ',.gpx,application/gpx+xml' : ''}" class="sr-only"${off}${inv('file')} data-on-change="${_on('_dbdClaimFile', _DBD_EL)}">${_cuIc('plus', 16)}<span>${esc(_dT(pf ? 'cChange' : 'cPick'))}</span></label></div>
      <div class="form-group"><label for="dbd-c-note">${esc(_dT('cNote'))}</label><textarea id="dbd-c-note" dir="auto" placeholder=" " rows="2" maxlength="300"${off} data-on-input="${_on('_dbdClaimIn', 'note', _DBD_EL)}">${esc(d.note)}</textarea></div>
      ${d.err ? `<div class="pg-net" id="dbd-c-err" role="alert">${esc(d.err)}</div>` : ''}
      <div class="cmy-rej-act">
        <button type="button" class="btn-secondary"${off} data-on-click="${_on('_dbdClaimClose')}">${esc(_dT('cancel'))}</button>
        <button type="button" class="btn-primary" id="dbd-c-send"${off} data-on-click="${_on('_dbdClaimSend')}">${esc(_dT('cSend'))}</button>
      </div></div></div>`;
}
// A GPX file as the proof (rental-industry-9, 2026-12-25): offered once customer_distances says the database reads one
// (migration 20261228110000). Its distance and day fill the form, where the rider can still change them; the database works
// them out again from the file, and staff see both. A file over the limit is written smaller: its points, their times, nothing else.
function _dbdGpxOn() { const M = _dbdState().mine, c = _dbdCust(); return !!(M && c && M.forId === c.id && M.gpx === true); }
function _dbdGpx(text) {
  let doc = null;
  try { doc = new DOMParser().parseFromString(text, 'application/xml'); } catch (_) { return null; }
  if (!doc || doc.getElementsByTagName('parsererror').length || !doc.documentElement || doc.documentElement.localName !== 'gpx') return null;
  const segs = [], all = (el, n) => Array.from(el.getElementsByTagNameNS('*', n)); let km = 0, n = 0, at = '';
  for (const s of all(doc, 'trkseg')) {
    const L = [];
    for (const p of all(s, 'trkpt')) {
      const la = parseFloat(p.getAttribute('lat')), lo = parseFloat(p.getAttribute('lon')); if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) continue;
      const tm = ((all(p, 'time')[0] || {}).textContent || '').trim(), q = L[L.length - 1], R = Math.PI / 180;
      if (q) { const a = Math.sin((la - q[0]) * R / 2) ** 2 + Math.cos(q[0] * R) * Math.cos(la * R) * Math.sin((lo - q[1]) * R / 2) ** 2; km += 12742.0176 * Math.asin(Math.min(1, Math.sqrt(a))); }
      if (!at && tm) at = tm;
      L.push([la, lo, tm]); n++;
    }
    if (L.length) segs.push(L);
  }
  if (n < 2 || !(km > 0)) return null;
  const ms = Date.parse(at), day = isFinite(ms) ? new Date(ms + 3 * 36e5).toISOString().slice(0, 10) : '';
  return { km: Math.round(km * 10) / 10, day, segs, n };
}
function _dbdGpxSmall(G) { // at most 9,000 points, evenly taken, each part's first and last kept
  const k = Math.max(1, Math.ceil(G.n / 9000));
  return '<?xml version="1.0"?><gpx version="1.1"><trk>' + G.segs.map((L) => '<trkseg>' + L.filter((_, i) => i % k === 0 || i === L.length - 1)
    .map((p) => `<trkpt lat="${p[0]}" lon="${p[1]}">${/^[\dT:.Z+-]{10,40}$/.test(p[2]) ? `<time>${p[2]}</time>` : ''}</trkpt>`).join('') + '</trkseg>').join('') + '</trk></gpx>';
}
// A picture is made small as a badge request's is (the long side 1600 px, a JPEG under ~2.5 MB); a PDF goes as it is,
// 2 MB at most, once its first bytes say PDF.
function _dbdClaimFile(el) {
  const d = S._dbdC, f = el && el.files && el.files[0]; if (!d || !f || d.busy) return;
  const bad = () => { if (S._dbdC !== d) return; d.err = _dT('eProof'); d.errF = 'file'; _dbdClaimPaint(); }, put = (p) => { if (S._dbdC !== d) return; d.proof = p; d.err = ''; _dbdClaimPaint(); };
  const name = String(f.name || '').slice(-120), rd = new FileReader(); rd.onerror = bad;
  if (/^application\/pdf$/i.test(f.type || '') || (!/^image\//.test(f.type || '') && /\.pdf$/i.test(name))) {
    if (f.size > DBD_PDF_MAX) { bad(); return; }
    rd.onload = () => { const s = String(rd.result || ''), b = s.slice(s.indexOf(',') + 1); if (!/^JVBER/.test(b)) { bad(); return; } put({ url: 'data:application/pdf;base64,' + b, kind: 'pdf', name: name || 'proof.pdf' }); };
    rd.readAsDataURL(f); return;
  }
  if (_dbdGpxOn() && (/\.gpx$/i.test(name) || /gpx/i.test(f.type || ''))) {
    const no = () => { if (S._dbdC !== d) return; d.err = _dT('eGpx'); d.errF = 'file'; _dbdClaimPaint(); };
    if (f.size > 3e7) { no(); return; }
    rd.onload = () => {
      const G = _dbdGpx(String(rd.result || '')); if (!G) { no(); return; }
      const bl = f.size > DBD_PDF_MAX ? new Blob([_dbdGpxSmall(G)]) : f, r2 = new FileReader(); r2.onerror = no;
      r2.onload = () => {
        if (S._dbdC !== d) return;
        d.kind = 'ride'; d.km = _dbdNum(G.km); if (G.day && G.day <= todayStr() && G.day >= _dbdLow(todayStr())) d.d = G.day;
        const s = String(r2.result || ''); put({ url: 'data:application/gpx+xml;base64,' + s.slice(s.indexOf(',') + 1), kind: 'gpx', name: name || 'ride.gpx' });
      };
      r2.readAsDataURL(bl);
    };
    rd.readAsText(f); return;
  }
  if (!/^image\//.test(f.type || '')) { bad(); return; }
  rd.onload = () => {
    const im = new Image(); im.onerror = bad;
    im.onload = () => {
      let w = im.naturalWidth, h = im.naturalHeight; const k = Math.min(1, 1600 / Math.max(w, h, 1)); w = Math.round(w * k); h = Math.round(h * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h);
      let q = 0.82, u = cv.toDataURL('image/jpeg', q); while (u.length > 2500000 && q > 0.4) { q -= 0.12; u = cv.toDataURL('image/jpeg', q); }
      put({ url: u, kind: 'image', name: name || 'proof.jpg' });
    };
    im.src = rd.result;
  };
  rd.readAsDataURL(f);
}
async function _dbdClaimSend() {
  const d = S._dbdC, c = _dbdCust(); if (!d || d.busy || !c) return;
  const km = _dbdRead(d.km), today = todayStr(), ymd = /^\d{4}-\d\d-\d\d$/, low = _dbdLow(today);
  const fail = (k) => { d.err = _dT(k); d.errF = k === 'eKm' ? 'km' : k === 'eDate' || k === 'eOld' ? 'd' : k === 'eProof' ? 'file' : ''; _dbdClaimPaint(); };
  if (!(km >= 1 && km <= 99999)) return fail('eKm'); // no maximum for a ride (the user, 2026-11-28); the column holds 99,999 km
  if (!ymd.test(d.d) || d.d > today || (d.kind === 'total' && (!ymd.test(d.from) || d.from > d.d))) return fail('eDate');
  if (d.d < low || (d.kind === 'total' && d.from < low)) return fail('eOld');
  if (!d.proof) return fail('eProof');
  d.busy = true; d.err = ''; _dbdClaimPaint();
  let r;
  try {
    r = await sb.rpc('customer_distance_claim', { p_id: c.id, p_token: c.session_token, p_kind: d.kind, p_km: Math.round(km * 10) / 10, p_date: d.d,
      p_from: d.kind === 'total' ? d.from : null, p_note: String(d.note || '').trim() || null, p_proof: d.proof.url, p_proof_name: d.proof.name });
  } catch (e) { r = { error: e }; }
  const a = r && !r.error && r.data, e = a && a.ok === false && a.error;
  if (a && a.ok === true) _dbdMineFetch(); // saved: Your distances lists it even if the pop-up has gone meanwhile (mod1-6)
  if (S._dbdC !== d) return;
  d.busy = false;
  if (!a || a.ok !== true) return fail(e === 'km' ? 'eKm' : e === 'date' ? 'eDate' : e === 'proof' ? 'eProof' : e === 'limit' ? 'eLimit' : 'eNet');
  _dbdClaimClose(); toast(_dT('cSent'), 'success');
}

// ── Staff: Analytics > Leaderboard > Distance leaderboards ──────────────────────────────────────────────
// dep: what the staff page lends (_dbdStaffMount): find(q) -> accounts, name(id), open(id) the account window, can() the
// right to change, ask(text, fn) a confirm.
function _dbdSt() { return S._dbdS || (S._dbdS = { b: 'longest', g: 'female', members: true, board: null, wait: null, done: null, lim: DBD_ST_PAGE, more: false, who: '', whoQ: '', at: 0, errB: false, errD: false, errP: false, km: {}, reply: {}, cerr: {} }); }
let _dbdHost = null, _dbdDep = null;
function _dbdStaff(host, dep) {
  _dbdHost = host; _dbdDep = dep || {};
  const T = _dbdSt();
  _dbdStPaint();
  if (!T.done || !T.wait || (T.errB && !T.board) || Date.now() - T.at > 6e4) _dbdStLoad();
}
// Every claim still waiting, oldest first, a thousand rows a page: the newest 200 entries alone dropped an older claim from
// Waiting once 200 newer rows were made (bug hunt 2026-12-09 mod1-1). The decided ones: see _dbdStDoneQ.
const DBD_ST_PAGE = 40;
const DBD_ST_COLS = 'id,customer_id,kind,km,date_from,ride_date,source,status,note,proof_kind,created_at,created_by,decided_at,decided_by,reply';
let _dbdFileCols = ',file_km,file_date'; // a GPX proof's own distance and day; '' on a database before 20261228110000
async function _dbdStPending() {
  let all = [];
  for (let from = 0; from < 20000; from += 1000) {
    const x = await sb.from('ride_distances').select(DBD_ST_COLS + _dbdFileCols).eq('status', 'pending').order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, from + 999);
    if (x && x.error && _dbdFileCols && String(x.error.code || '') === '42703') { _dbdFileCols = ''; return _dbdStPending(); }
    if (!x || x.error) return x || { error: true };
    all = all.concat(x.data || []);
    if (!x.data || x.data.length < 1000) break;
  }
  return { data: all };
}
// The decided ones, newest first, a page at a time (Show more), or one account's (the Account field): every entry can be
// reached to be removed, not only the 40 newest (full review 2026-12-22 mod1-1). One row more than drawn says there are more.
function _dbdStDoneQ(T) {
  let q = sb.from('ride_distances').select(DBD_ST_COLS).neq('status', 'pending');
  if (T.who) q = q.eq('customer_id', T.who);
  return q.order('created_at', { ascending: false }).order('id', { ascending: false }).range(0, T.lim);
}
function _dbdStDoneSet(T, r) { T.errD = !r || !!r.error; if (T.errD) return; const L = (r.data || []).filter((x) => x.status !== 'pending'); T.more = L.length > T.lim; T.done = L.slice(0, T.lim); }
function _dbdStBoardSet(T, b) { T.errB = !b || !!b.error; if (!T.errB) T.board = Array.isArray(b.data) ? b.data : []; }
function _dbdStBoardQ(T) { return sb.rpc('staff_distance_board', { p_board: T.b, p_gender: T.g, p_members: T.members }); }
// Three reads, each with its own failed flag (errB the board, errD the entries, errP the claims waiting): the banner goes
// once the read that failed has been answered, whoever asked it again (a pill, Show more, Try again).
async function _dbdStLoad() {
  const T = _dbdSt(), tok = (T.tok = (T.tok || 0) + 1), bt = (T.btok = (T.btok || 0) + 1), dt = (T.dtok = (T.dtok || 0) + 1);
  let b, r, p;
  try { [b, r, p] = await Promise.all([_dbdStBoardQ(T), _dbdStDoneQ(T), _dbdStPending()]); } catch (e) { b = { error: e }; }
  if (T.tok !== tok) return;
  T.at = Date.now();
  if (T.btok === bt) _dbdStBoardSet(T, b); // a board asked since (another pill) keeps its own answer
  T.errP = !p || !!p.error;
  if (!T.errP) T.wait = (p.data || []).filter((x) => x.status === 'pending');
  if (T.dtok === dt) _dbdStDoneSet(T, r);
  _dbdStPaint();
}
// A board or gender pill asks the board only: the claims and the entries are the same (full review 2026-12-22 mod1-10).
async function _dbdStBoard() {
  const T = _dbdSt(), bt = (T.btok = (T.btok || 0) + 1);
  let b; try { b = await _dbdStBoardQ(T); } catch (e) { b = { error: e }; }
  if (T.btok !== bt) return;
  _dbdStBoardSet(T, b);
  _dbdStPaint();
}
async function _dbdStDone() {
  const T = _dbdSt(), dt = (T.dtok = (T.dtok || 0) + 1);
  let r; try { r = await _dbdStDoneQ(T); } catch (e) { r = { error: e }; }
  if (T.dtok !== dt) return;
  _dbdStDoneSet(T, r);
  _dbdStPaint();
}
function _dbdStMore() { const T = _dbdSt(); T.lim += DBD_ST_PAGE; _dbdStDone(); }
function _dbdStWhoIn(el) {
  const T = _dbdSt(); T.whoQ = String(el.value || '');
  if (T.who) { T.who = ''; T.lim = DBD_ST_PAGE; _dbdStDone(); } // the field changed: every account's entries again
  _dbdStWhoHits();
}
function _dbdStWhoHits() {
  const T = _dbdSt(), box = document.getElementById('dbd-st-whoh'); if (!box) return;
  const L = T.who || T.whoQ.trim().length < 2 || !_dbdDep.find ? [] : _dbdDep.find(T.whoQ).slice(0, 8);
  box.innerHTML = L.map((c) => `<button type="button" class="dbd-hit" data-on-click="${_on('_dbdStWhoPick', c.id)}"><bdi>${esc(c.name || '')}</bdi> <span dir="ltr">${esc(c.phone || '')}</span></button>`).join('');
}
function _dbdStWhoPick(id) { const T = _dbdSt(); T.who = String(id); T.whoQ = _dbdStName(T.who); T.lim = DBD_ST_PAGE; T.done = null; T.errD = false; _dbdStPaint(); _dbdStDone(); }
function _dbdStSet(k, v) {
  const T = _dbdSt();
  if (k === 'b' && DBD_BOARDS.includes(v)) T.b = v; else if (k === 'g' && (v === 'male' || v === 'female' || v === 'all')) T.g = v; else if (k === 'members') T.members = !!v; else return;
  T.board = null; T.errB = false; _dbdStPaint(); _dbdStBoard();
}
function _dbdStIn(k, id, el) { const T = _dbdSt(); (T[k] = T[k] || {})[id] = String(el.value || ''); }
function _dbdStName(id) { const n = _dbdDep && _dbdDep.name ? _dbdDep.name(id) : ''; return n || String(id); }
function _dbdStPaint() {
  const h = _dbdHost; if (!h || !h.isConnected) return;
  const T = _dbdSt(), can = !_dbdDep.can || _dbdDep.can(), E = T.cerr || {};
  const a = document.activeElement, foc = a && a.id === 'dbd-st-who' && h.contains(a), live = foc ? a.value : null;
  const sw = (k, list, on) => `<div class="filter-row cmy-mb6">${list.map(([v, w]) => `<button type="button" class="filter-pill${v === on ? ' active' : ''}" aria-pressed="${v === on}" data-on-click="${_on('_dbdStSet', k, v)}">${esc(w)}</button>`).join('')}</div>`;
  const wait = T.wait || [], done = T.done || [];
  const errL = (id) => E[id] ? `<div class="pg-net" role="alert">${esc(E[id])}</div>` : ''; // a refusal said by the claim or entry (design-rider-5)
  const when = (x) => !x.ride_date ? _dT('noDate') : x.kind === 'total' && x.date_from ? x.date_from + ' – ' + x.ride_date : x.ride_date;
  const kmTxt = (x) => _dbdKm(x.km) + ' · ' + (x.kind === 'total' ? _dT('kTotal') : _dT('kRide')) + ' · ' + when(x);
  h.innerHTML = `<h2 class="dbd-st-title"><span>${esc(_dT('sTitle'))}</span>${can ? `<button type="button" class="btn-sm btn-primary" data-on-click="${_on('_dbdStAddOpen')}">${esc(_dT('add'))}</button>` : ''}</h2>
    <p class="dbd-st-hint">${esc(_dT('sPodium'))}</p>
    ${T.errB || T.errD || T.errP ? `<div class="dbd-err" role="alert"><span>${esc(_dT('loadErr'))}</span><button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_dbdStLoad')}">${esc(_dT('retry'))}</button></div>` : ''}
    ${wait.length ? `<h3 class="dbd-h">${esc(_dT('sWaiting'))} <span class="tab-badge">${wait.length}</span></h3>
    <div class="dbd-st-wait">${wait.map((x) => `<div class="dbd-st-c">
      <div class="dbd-st-ct"><button type="button" class="link-btn" data-on-click="${_on('_dbdStAcct', x.customer_id)}"><bdi>${esc(_dbdStName(x.customer_id))}</bdi></button> <span dir="ltr">${esc(kmTxt(x))}</span></div>
      ${x.file_km != null ? `<div class="dbd-st-note" dir="auto">${esc(_dT('sFile').replace('{0}', _dbdKm(x.km)).replace('{1}', _dbdKm(x.file_km)) + (x.file_date ? ' · ' + x.file_date : ''))}</div>` : ''}
      ${x.note ? `<div class="dbd-st-note"><bdi>${esc(x.note)}</bdi></div>` : ''}
      ${x.kind === 'total' ? `<div class="dbd-st-hint">${esc(_dT('sTotalHint'))}</div>` : ''}
      <div class="dbd-st-cf">
        ${x.proof_kind ? `<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_dbdStProof', x.id)}">${_cuIc(x.proof_kind === 'image' ? 'eye' : 'doc', 14)}<span>${esc(_dT('sProof'))}</span></button>` : ''}
        <label class="dbd-st-l"><span>${esc(_dT('sKmCount'))}</span><input type="text" inputmode="decimal" maxlength="8" dir="ltr" value="${esc((T.km || {})[x.id] != null ? T.km[x.id] : _dbdNum(x.km))}"${E[x.id] === _dT('eKm') ? ' aria-invalid="true"' : ''} data-on-input="${_on('_dbdStIn', 'km', x.id, _DBD_EL)}"${can ? '' : ' disabled'}></label>
        <input type="text" class="dbd-st-reply" maxlength="140" placeholder="${esc(_dT('sReply'))}" aria-label="${esc(_dT('sReply'))}" value="${esc((T.reply || {})[x.id] || '')}" data-on-input="${_on('_dbdStIn', 'reply', x.id, _DBD_EL)}"${can ? '' : ' disabled'}>
        ${can ? `<button type="button" class="btn-sm btn-primary"${(T.busy || {})[x.id] ? ' disabled' : ''} data-on-click="${_on('_dbdStAnswer', x.id, true)}">${esc(_dT('sApprove'))}</button><button type="button" class="btn-sm btn-secondary"${(T.busy || {})[x.id] ? ' disabled' : ''} data-on-click="${_on('_dbdStAnswer', x.id, false)}">${esc(_dT('sDecline'))}</button>` : ''}
      </div>${errL(x.id)}</div>`).join('')}</div>` : ''}
    ${sw('b', DBD_BOARDS.map((b) => [b, _dbdBoardName(b)]), T.b)}
    <div class="filter-row cmy-mb6">${[['all', _dT('all')], ['male', _dT('men')], ['female', _dT('women')]].map(([v, w]) => `<button type="button" class="filter-pill${v === T.g ? ' active' : ''}" aria-pressed="${v === T.g}" data-on-click="${_on('_dbdStSet', 'g', v)}">${esc(w)}</button>`).join('')}
      <button type="button" class="filter-pill dbd-st-mem${T.members ? ' active' : ''}" aria-pressed="${T.members}" data-on-click="${_on('_dbdStSet', 'members', !T.members)}">${esc(_dT('sMembers'))}</button></div>
    ${T.board ? `<table class="data-table dbd-st-t"><tbody>${T.board.map((r) => `<tr><td class="dbd-st-r">${esc(String(r.r))}</td>
      <td><button type="button" class="link-btn" data-on-click="${_on('_dbdStAcct', r.id)}"><bdi>${esc(r.name || '')}</bdi></button>${r.member ? '' : ` <span class="dbd-pill">${esc(_dT('sNotMember'))}</span>`}</td>
      <td dir="ltr">${esc(_dbdKm(r.km))}</td><td>${esc(r.src === 'entry' ? _dT('sSrcEnt') : _dT('sSrcSes'))}</td><td dir="ltr">${esc(r.d ? String(r.d) : _dT('noDate'))}</td></tr>`).join('')}</tbody></table>`
      : T.errB ? '' : `<div class="dbd-wait" role="status"></div>`}
    ${T.done || T.who ? `<h3 class="dbd-h">${esc(_dT('sEntries'))}</h3>
    <div class="form-group"><label for="dbd-st-who">${esc(_dT('sAcct'))}</label><input id="dbd-st-who" type="search" autocomplete="off" placeholder="${esc(_dT('sFind'))}" value="${esc(T.whoQ)}" data-on-input="${_on('_dbdStWhoIn', _DBD_EL)}"><div id="dbd-st-whoh" class="dbd-hits"></div></div>` : ''}
    ${!T.done && T.who && !T.errD ? `<div class="dbd-wait" role="status"></div>` : ''}
    ${done.length ? `<table class="data-table dbd-st-t"><tbody>${done.map((x) => `<tr>
      <td><button type="button" class="link-btn" data-on-click="${_on('_dbdStAcct', x.customer_id)}"><bdi>${esc(_dbdStName(x.customer_id))}</bdi></button></td>
      <td dir="ltr">${esc(kmTxt(x))}</td>
      <td><span class="dbd-pill">${esc(x.source === 'staff' ? _dT('stStaff') : x.status === 'approved' ? _dT('stOk') : _dT('stNo'))}</span>${x.decided_by ? ` <bdi>${esc(x.decided_by)}</bdi>` : ''}</td>
      <td>${can && x.status === 'approved' ? `<button type="button" class="btn-sm btn-secondary"${(T.busy || {})[x.id] ? ' disabled' : ''} data-on-click="${_on('_dbdStRemove', x.id)}">${esc(_dT('sRemove'))}</button>` : ''}${errL(x.id)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${T.done && T.more ? `<button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_dbdStMore')}">${esc(_dT('sMore'))}</button>` : ''}`;
  if (foc) { const f = document.getElementById('dbd-st-who'); if (f) try { f.value = live; f.focus({ preventScroll: true }); f.setSelectionRange(live.length, live.length); } catch (_) {} }
  if (T.whoQ && !T.who) _dbdStWhoHits();
}
function _dbdStAcct(id) { if (_dbdDep && _dbdDep.open) _dbdDep.open(id); }
async function _dbdStAnswer(id, ok) {
  const T = _dbdSt(), raw = (T.km || {})[id], km = raw == null || raw === '' ? null : _dbdRead(raw);
  T.cerr = T.cerr || {};
  if (raw != null && raw !== '' && !(km >= 1)) { T.cerr[id] = _dT('eKm'); _dbdStPaint(); return; }
  T.busy = T.busy || {}; if (T.busy[id]) return; // a second tap (or Decline after Approve) while the first answer is on its way
  T.busy[id] = true; delete T.cerr[id]; _dbdStPaint();
  let r;
  try { r = await sb.rpc('staff_distance_answer', { p_id: id, p_ok: !!ok, p_km: km == null ? null : Math.round(km * 10) / 10, p_reply: String((T.reply || {})[id] || '').trim() || null }); } catch (e) { r = { error: e }; }
  finally { delete T.busy[id]; }
  const a = r && !r.error && r.data;
  if (a && a.ok === false && a.error === 'gone') { _dbdStLoad(); return; } // already answered (by another staff member): the list says so
  if (!a || !a.ok) { T.cerr[id] = a && a.error === 'km' ? _dT('eKm') : _dT('eNet'); _dbdStLoad(); return; }
  toast(_dT('sSaved'), 'success');
  if (T.km) delete T.km[id]; if (T.reply) delete T.reply[id];
  if (_dbdDep.done) try { _dbdDep.done(); } catch (_) {}
  _dbdStLoad();
}
function _dbdStRemove(id) {
  const go = async () => {
    const T = _dbdSt(); T.busy = T.busy || {}; T.cerr = T.cerr || {}; if (T.busy[id]) return;
    T.busy[id] = true; delete T.cerr[id]; _dbdStPaint();
    let r;
    try { r = await sb.rpc('staff_distance_remove', { p_id: id }); } catch (e) { r = { error: e }; }
    finally { delete T.busy[id]; }
    if (r && !r.error && r.data && r.data.ok === false && r.data.error === 'gone') { /* already removed: the list says so */ }
    else if (!r || r.error || !r.data || !r.data.ok) { T.cerr[id] = _dT('eNet'); }
    else toast(_dT('sSaved'), 'success');
    if (_dbdDep.done) try { _dbdDep.done(); } catch (_) {}
    _dbdStLoad();
  };
  if (_dbdDep.ask) _dbdDep.ask(_dT('sRemoveQ'), go); else go();
}
let _dbdPfUrl = null, _dbdPfTok = 0;
async function _dbdStProof(id) {
  const m = document.getElementById('confirm-modal'); if (!m) return;
  const tok = ++_dbdPfTok; // the viewer shows this claim's proof only: an earlier claim's slower answer is dropped
  if (_dbdPfUrl) { try { URL.revokeObjectURL(_dbdPfUrl); } catch (_) {} _dbdPfUrl = null; }
  const paint = (inner) => { m.style.display = 'block'; m.innerHTML = `<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly', _DBD_EV, _DBD_EL, '_dbdStProofClose')}"><div class="confirm-box vt-rc-box dbd-pf" role="dialog" aria-modal="true" aria-labelledby="dbd-pf-t">
    <div class="cmy-rej-head"><div id="dbd-pf-t" class="chrome-dt">${esc(_dT('sProofT'))}</div><button type="button" data-on-click="${_on('_dbdStProofClose')}" aria-label="${esc(_dbdW('close', 'Close'))}" class="chrome-x x-close">&times;</button></div>${inner}</div></div>`; };
  paint('<div class="vt-rc-wait"></div>');
  let x;
  try { x = await sb.from('ride_distances').select('proof,proof_name').eq('id', id).maybeSingle(); } catch (e) { x = { error: e }; }
  if (tok !== _dbdPfTok || !m.querySelector('.dbd-pf')) return;
  if (!x || x.error) { paint(`<div class="vt-rc-wait">${esc(_dT('eNet'))}</div>`); return; }
  const u = String((x.data && x.data.proof) || ''), nm = String((x.data && x.data.proof_name) || '').replace(/[\\/:*?"<>|]+/g, '_') || 'proof-' + id;
  if (/^data:image\/(jpeg|png|webp);base64,/.test(u)) { paint(`<img class="vt-rc-img" src="${esc(u)}" alt="${esc(_dT('sProofT'))}">`); return; }
  let href = '';
  const gpx = /^data:application\/gpx\+xml;base64,/.test(u);
  if (gpx || /^data:application\/pdf;base64,/.test(u)) try { const s = atob(u.slice(u.indexOf(',') + 1)), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); href = URL.createObjectURL(new Blob([a], { type: gpx ? 'application/gpx+xml' : 'application/pdf' })); } catch (_) {}
  if (!href) { paint(`<div class="vt-rc-wait">${esc(_dT('eNet'))}</div>`); return; }
  _dbdPfUrl = href;
  paint(`<div class="bdr-pf-doc">${_cuIc('doc', 40)}<bdi>${esc(nm)}</bdi></div><div class="vt-rc-act"><a class="btn-primary" href="${esc(href)}"${gpx ? ` download="${esc(nm)}">${esc(_dT('sDown'))}` : ` target="_blank" rel="noopener">${esc(_dT('sOpenPdf'))}`}</a></div>`);
}
function _dbdStProofClose() { ++_dbdPfTok; const m = document.getElementById('confirm-modal'); if (m) { m.style.display = 'none'; m.innerHTML = ''; } }
// Add a distance for an account: one ride or a total, approved at once.
function _dbdStAddOpen() {
  S._dbdA = { q: '', id: '', kind: 'ride', km: '', d: '', from: '', note: '', busy: false }; // no date unless staff give one (the user, 2026-11-28)
  _dbdStAddPaint();
  const f = document.getElementById('dbd-a-q'); if (f) try { f.focus(); } catch (_) {}
}
function _dbdStAddClose() { const m = document.getElementById('confirm-modal'); if (m && S._dbdA) { m.style.display = 'none'; m.innerHTML = ''; } S._dbdA = null; }
function _dbdStAddIn(k, el) {
  const A = S._dbdA; if (!A || A.busy) return; A[k] = String(el.value || ''); if (el.removeAttribute) el.removeAttribute('aria-invalid');
  if (k === 'q') { A.id = ''; _dbdStAddHits(); }
}
function _dbdStAddKind(v) { const A = S._dbdA; if (!A || A.busy || (v !== 'ride' && v !== 'total')) return; A.kind = v; A.err = ''; _dbdStAddPaint(); }
function _dbdStAddPick(id) { const A = S._dbdA; if (!A) return; A.id = String(id); A.q = _dbdStName(id); A.err = ''; _dbdStAddPaint(); }
function _dbdStAddHits() {
  const A = S._dbdA, box = document.getElementById('dbd-a-hits'); if (!A || !box) return;
  const L = A.q.trim().length < 2 || !_dbdDep.find ? [] : _dbdDep.find(A.q).slice(0, 8);
  box.innerHTML = L.map((c) => `<button type="button" class="dbd-hit" data-on-click="${_on('_dbdStAddPick', c.id)}"><bdi>${esc(c.name || '')}</bdi> <span dir="ltr">${esc(c.phone || '')}</span></button>`).join('');
}
function _dbdStAddPaint() {
  const A = S._dbdA, m = document.getElementById('confirm-modal'); if (!A || !m) return;
  const off = A.busy ? ' disabled' : '', today = todayStr();
  const inv = (f) => A.err && A.errF === f ? ' aria-invalid="true" aria-describedby="dbd-a-err"' : '';
  const radio = (v, w) => `<button type="button" class="dbd-sb${A.kind === v ? ' active' : ''}" aria-pressed="${A.kind === v}"${off} data-on-click="${_on('_dbdStAddKind', v)}">${esc(w)}</button>`;
  m.style.display = 'block';
  m.innerHTML = `<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly', _DBD_EV, _DBD_EL, '_dbdStAddClose')}">
    <div class="confirm-box dbd-c" role="dialog" aria-modal="true" aria-labelledby="dbd-a-title">
      <div class="cmy-rej-head"><div id="dbd-a-title" class="chrome-dt">${esc(_dT('add'))}</div><button type="button" data-on-click="${_on('_dbdStAddClose')}" aria-label="${esc(_dbdW('close', 'Close'))}" class="chrome-x x-close">&times;</button></div>
      <div class="form-group"><label for="dbd-a-q">${esc(_dT('sAcct'))}</label><input id="dbd-a-q" type="search" placeholder="${esc(_dT('sFind'))}" value="${esc(A.q)}"${off}${inv('q')} data-on-input="${_on('_dbdStAddIn', 'q', _DBD_EL)}">
        <div id="dbd-a-hits" class="dbd-hits"></div></div>
      <div class="dbd-sw dbd-kinds" role="group" aria-labelledby="dbd-a-title">${radio('ride', _dT('kRide'))}${radio('total', _dT('kTotal'))}</div>
      <div class="form-group"><label for="dbd-a-km">${esc(_dT('cKm'))}</label><input id="dbd-a-km" type="text" inputmode="decimal" maxlength="8" dir="ltr" value="${esc(A.km)}"${off}${inv('km')} data-on-input="${_on('_dbdStAddIn', 'km', _DBD_EL)}"></div>
      ${A.kind === 'total' ? `<div class="form-row"><div class="form-group"><label for="dbd-a-from">${esc(_dT('cFrom'))} <span class="label-hint">${esc(_dT('opt'))}</span></label><input id="dbd-a-from" type="date" max="${today}" value="${esc(A.from)}"${off}${inv('d')} data-on-input="${_on('_dbdStAddIn', 'from', _DBD_EL)}"></div>
        <div class="form-group"><label for="dbd-a-d">${esc(_dT('cTo'))} <span class="label-hint">${esc(_dT('opt'))}</span></label><input id="dbd-a-d" type="date" max="${today}" value="${esc(A.d)}"${off}${inv('d')} data-on-input="${_on('_dbdStAddIn', 'd', _DBD_EL)}"></div></div>
        <p class="dbd-st-hint">${esc(_dT('sTotalHint'))}</p>`
      : `<div class="form-group"><label for="dbd-a-d">${esc(_dT('cDay'))} <span class="label-hint">${esc(_dT('opt'))}</span></label><input id="dbd-a-d" type="date" max="${today}" value="${esc(A.d)}"${off}${inv('d')} data-on-input="${_on('_dbdStAddIn', 'd', _DBD_EL)}"></div>`}
      <div class="form-group"><label for="dbd-a-note">${esc(_dT('sNote'))}</label><input id="dbd-a-note" type="text" maxlength="300" value="${esc(A.note)}"${off} data-on-input="${_on('_dbdStAddIn', 'note', _DBD_EL)}"></div>
      ${A.err ? `<div class="pg-net" id="dbd-a-err" role="alert">${esc(A.err)}</div>` : ''}
      <div class="cmy-rej-act"><button type="button" class="btn-secondary"${off} data-on-click="${_on('_dbdStAddClose')}">${esc(_dT('cancel'))}</button>
        <button type="button" class="btn-primary" id="dbd-a-save"${off} data-on-click="${_on('_dbdStAddSave')}">${esc(_dT('add'))}</button></div>
    </div></div>`;
  if (A.q && !A.id) _dbdStAddHits();
}
async function _dbdStAddSave() {
  const A = S._dbdA; if (!A || A.busy) return;
  const km = _dbdRead(A.km), today = todayStr(), ymd = /^\d{4}-\d\d-\d\d$/, d = String(A.d || '').trim(), f = A.kind === 'total' ? String(A.from || '').trim() : '';
  // a check is said in the dialog by its field, not in a bar that goes (full review 2026-12-22 design-rider-5)
  const fail = (k, fld) => { A.err = _dT(k); A.errF = fld; _dbdStAddPaint(); };
  if (!A.id) return fail('sFind', 'q');
  if (!(km >= 1 && km <= 99999)) return fail('eKm', 'km');
  // the dates are optional: none at all, or a day that is not after today (a total's From needs its To)
  if ((d && (!ymd.test(d) || d > today)) || (f && (!ymd.test(f) || !d || f > d))) return fail('eDate', 'd');
  A.busy = true; A.err = ''; _dbdStAddPaint();
  let r;
  try { r = await sb.rpc('staff_distance_add', { p_customer: A.id, p_kind: A.kind, p_km: Math.round(km * 10) / 10, p_date: d || null, p_from: f || null, p_note: A.note.trim() || null, p_session: null }); } catch (e) { r = { error: e }; }
  if (S._dbdA !== A) return;
  A.busy = false;
  const a = r && !r.error && r.data;
  if (!a || !a.ok) return a && a.error === 'km' ? fail('eKm', 'km') : a && a.error === 'date' ? fail('eDate', 'd') : fail('eNet', '');
  _dbdStAddClose(); toast(_dT('sSaved'), 'success');
  if (_dbdDep.done) try { _dbdDep.done(); } catch (_) {}
  if (_dbdHost && _dbdHost.isConnected) _dbdStLoad(); else _dbdSt().at = 0; // from an account window: no list to draw, the next open reads it (mod1-10)
}

// From an account's own window: Add a distance with that account already picked.
function _dbdStAddFor(id, dep) {
  _dbdDep = dep || _dbdDep || {};
  _dbdStAddOpen();
  const A = S._dbdA; if (!A) return;
  A.id = String(id || ''); A.q = _dbdStName(A.id);
  _dbdStAddPaint();
  const f = document.getElementById('dbd-a-km'); if (f) try { f.focus(); } catch (_) {}
}
window._dbdMount = _dbdMount; // Results › Leaderboards (2026-12-08)
window._dbdWords = { name: _dbdBoardName, fig: _dbdFig, unit: _dbdUnit, boards: DBD_ALL }; // My results' places (rider-results.js)
window._dbdStAddFor = _dbdStAddFor;
window._dbdStaff = _dbdStaff;

// Race results, the rider's side (the user, 2026-12-01: "Add a feature to share race/competition results Like announce race
// arabia or victory lap results or masafat maybe as an announcement when they enter the website or login and they can find
// it in other places too"; migration 20261201130000). Two things:
//   - one post in a centred pop-up (#confirm-modal): its photo, the event and its date, the title, the text, the list of
//     places (place, name, category, time: full names, the user's pick) and Full results (the organiser's page). The
//     start-up chain opens it for those who raced (customer_race_news, _rsfRacePop below); the Community card, a past
//     booking's Results and the page below open one by its id (result_get, which marks it seen).
//   - Results › Races (the Results tab, 2026-12-08): every published post the account may read, newest first
//     (results_list; a members-only post reaches members only), and Account › Results: My results, the account's own.
// The text is the post's own: Arabic when the page is Arabic and staff wrote it, else English. The page's own words are in
// eleven languages below. A file of its own, fetched when first needed; the build stamps its address (RSL_V). What it takes
// from the page comes in window._rslDeps (app.src.html _rslLoad). Hand-written, not generated.
// No style="..." in the markup: the page's policy refuses it. A run-time value goes in data-cssv (the page sets it).
/* global S, sb, esc, t, _on, _EV, _EL, _P, _cssv, closeConfirm, _rslSeen, _mrBadgeList, _bdgMineLoad, _bdgMedal, _bdgCol, _bdgName, _shrLoad, _featOpen,
   _bookOnTxt, _evName, _rideKind, allSessions, _hxHeld, _sessLive, _sessPastDay, _sessEnded, _bwOpen, _sessWl, _isApprovalRide, spotsLeft, _infoShowSess,
   _sgOk, _wasRejectedFor, _isT1, _t1On, _isBu, _buUnderAge, _sessOrder */
const RSF_LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh'];
const RSF_T = {
  empty: ['No results posted yet', 'لا توجد نتائج منشورة بعد', 'Aucun résultat publié pour le moment', 'Aún no hay resultados publicados', 'Ainda não há resultados publicados', 'ابھی کوئی نتائج شائع نہیں ہوئے', 'अभी कोई परिणाम प्रकाशित नहीं हुआ', 'Wala pang nai-post na resulta', 'अहिलेसम्म कुनै नतिजा प्रकाशित भएको छैन', 'এখনও কোনো ফলাফল প্রকাশিত হয়নি', 'Belum ada keputusan diterbitkan'],
  errLoad: ['The results could not be loaded.', 'تعذّر تحميل النتائج.', 'Impossible de charger les résultats.', 'No se pudieron cargar los resultados.', 'Não foi possível carregar os resultados.', 'نتائج لوڈ نہیں ہو سکے۔', 'परिणाम लोड नहीं हो सके।', 'Hindi ma-load ang mga resulta.', 'नतिजा लोड गर्न सकिएन।', 'ফলাফল লোড করা যায়নি।', 'Keputusan tidak dapat dimuatkan.'],
  retry: ['Try again', 'إعادة المحاولة', 'Réessayer', 'Intentar de nuevo', 'Tentar novamente', 'دوبارہ کوشش کریں', 'फिर से कोशिश करें', 'Subukan muli', 'फेरि प्रयास गर्नुहोस्', 'আবার চেষ্টা করুন', 'Cuba lagi'],
  full: ['Full results', 'النتائج الكاملة', 'Résultats complets', 'Resultados completos', 'Resultados completos', 'مکمل نتائج', 'पूरे परिणाम', 'Buong resulta', 'पूरा नतिजा', 'সম্পূর্ণ ফলাফল', 'Keputusan penuh'],
  place: ['Place', 'المركز', 'Place', 'Puesto', 'Posição', 'پوزیشن', 'स्थान', 'Puwesto', 'स्थान', 'স্থান', 'Tempat'],
  name: ['Name', 'الاسم', 'Nom', 'Nombre', 'Nome', 'نام', 'नाम', 'Pangalan', 'नाम', 'নাম', 'Nama'],
  cat: ['Category', 'الفئة', 'Catégorie', 'Categoría', 'Categoria', 'زمرہ', 'श्रेणी', 'Kategorya', 'श्रेणी', 'বিভাগ', 'Kategori'],
  time: ['Time', 'الوقت', 'Temps', 'Tiempo', 'Tempo', 'وقت', 'समय', 'Oras', 'समय', 'সময়', 'Masa'],
  close: ['Close', 'إغلاق', 'Fermer', 'Cerrar', 'Fechar', 'بند کریں', 'बंद करें', 'Isara', 'बन्द गर्नुहोस्', 'বন্ধ করুন', 'Tutup'],
  members: ['Community members', 'أعضاء المجتمع', 'Membres de la communauté', 'Miembros de la comunidad', 'Membros da comunidade', 'کمیونٹی کے اراکین', 'समुदाय के सदस्य', 'Mga miyembro ng komunidad', 'समुदायका सदस्य', 'কমিউনিটির সদস্য', 'Ahli komuniti'],
  gone: ['This post is no longer available.', 'هذا المنشور لم يعد متاحاً.', 'Cette publication n’est plus disponible.', 'Esta publicación ya no está disponible.', 'Esta publicação já não está disponível.', 'یہ پوسٹ اب دستیاب نہیں ہے۔', 'यह पोस्ट अब उपलब्ध नहीं है।', 'Hindi na available ang post na ito.', 'यो पोस्ट अब उपलब्ध छैन।', 'এই পোস্টটি আর পাওয়া যাচ্ছে না।', 'Siaran ini tidak lagi tersedia.'],
  all: ['All results', 'كل النتائج', 'Tous les résultats', 'Todos los resultados', 'Todos os resultados', 'تمام نتائج', 'सभी परिणाम', 'Lahat ng resulta', 'सबै नतिजा', 'সব ফলাফল', 'Semua keputusan'],
  // the results board (2026-12-06)
  find: ['Find your result', 'البحث عن نتيجتك', 'Trouver votre résultat', 'Busca tu resultado', 'Encontre o seu resultado', 'اپنا نتیجہ تلاش کریں', 'अपना परिणाम खोजें', 'Hanapin ang resulta mo', 'आफ्नो नतिजा खोज्नुहोस्', 'আপনার ফলাফল খুঁজুন', 'Cari keputusan anda'],
  search: ['Search by name or bib', 'البحث بالاسم أو رقم الصدرية', 'Rechercher par nom ou dossard', 'Buscar por nombre o dorsal', 'Pesquisar por nome ou dorsal', 'نام یا بب نمبر سے تلاش کریں', 'नाम या बिब नंबर से खोजें', 'Maghanap ayon sa pangalan o bib', 'नाम वा बिब नम्बरले खोज्नुहोस्', 'নাম বা বিব নম্বর দিয়ে খুঁজুন', 'Cari mengikut nama atau nombor bib'],
  bib: ['Bib', 'رقم الصدرية', 'Dossard', 'Dorsal', 'Dorsal', 'بب', 'बिब', 'Bib', 'बिब', 'বিব', 'Bib'],
  overall: ['Overall', 'الترتيب العام', 'Général', 'General', 'Geral', 'مجموعی', 'कुल', 'Pangkalahatan', 'समग्र', 'সামগ্রিক', 'Keseluruhan'],
  gender: ['Gender', 'الجنس', 'Sexe', 'Género', 'Género', 'جنس', 'लिंग', 'Kasarian', 'लिङ्ग', 'লিঙ্গ', 'Jantina'],
  ag: ['Age group', 'الفئة العمرية', 'Catégorie d’âge', 'Grupo de edad', 'Escalão etário', 'عمر گروپ', 'आयु वर्ग', 'Pangkat ng edad', 'उमेर समूह', 'বয়স বিভাগ', 'Kumpulan umur'],
  allAg: ['All age groups', 'كل الفئات العمرية', 'Toutes les catégories d’âge', 'Todos los grupos de edad', 'Todos os escalões', 'تمام عمر گروپ', 'सभी आयु वर्ग', 'Lahat ng pangkat ng edad', 'सबै उमेर समूह', 'সব বয়স বিভাগ', 'Semua kumpulan umur'],
  everyone: ['All', 'الكل', 'Tous', 'Todos', 'Todos', 'سب', 'सभी', 'Lahat', 'सबै', 'সব', 'Semua'],
  women: ['Women', 'السيدات', 'Femmes', 'Mujeres', 'Mulheres', 'خواتین', 'महिलाएँ', 'Kababaihan', 'महिला', 'মহিলা', 'Wanita'],
  men: ['Men', 'الرجال', 'Hommes', 'Hombres', 'Homens', 'مرد', 'पुरुष', 'Kalalakihan', 'पुरुष', 'পুরুষ', 'Lelaki'],
  swim: ['Swim', 'السباحة', 'Natation', 'Natación', 'Natação', 'تیراکی', 'तैराकी', 'Paglangoy', 'पौडी', 'সাঁতার', 'Renang'],
  bike: ['Bike', 'الدراجة', 'Vélo', 'Bicicleta', 'Bicicleta', 'سائیکل', 'साइकिल', 'Bisikleta', 'साइकल', 'সাইকেল', 'Basikal'],
  run: ['Run', 'الجري', 'Course à pied', 'Carrera', 'Corrida', 'دوڑ', 'दौड़', 'Takbo', 'दौड', 'দৌড়', 'Larian'],
  // a triathlon's or aquathlon's transitions (2026-12-08, the S3F U20 Series Jeddah 3), the staff tool's words
  t1: ['Transition 1', 'الانتقال 1', 'Transition 1', 'Transición 1', 'Transição 1', 'ٹرانزیشن 1', 'ट्रांज़िशन 1', 'Transisyon 1', 'ट्रान्जिसन 1', 'ট্রানজিশন 1', 'Peralihan 1'],
  t2: ['Transition 2', 'الانتقال 2', 'Transition 2', 'Transición 2', 'Transição 2', 'ٹرانزیشن 2', 'ट्रांज़िशन 2', 'Transisyon 2', 'ट्रान्जिसन 2', 'ট্রানজিশন 2', 'Peralihan 2'],
  finish: ['Finish', 'الوقت النهائي', 'Arrivée', 'Meta', 'Chegada', 'فنش', 'फिनिश', 'Tapos', 'फिनिस', 'ফিনিশ', 'Penamat'],
  sort: ['Sort by', 'ترتيب حسب', 'Trier par', 'Ordenar por', 'Ordenar por', 'ترتیب', 'क्रम', 'Ayusin ayon sa', 'क्रम', 'সাজান', 'Isih mengikut'],
  behind: ['Behind first', 'الفارق عن الأول', 'Écart avec le premier', 'Detrás del primero', 'Atrás do primeiro', 'پہلے سے فرق', 'पहले से अंतर', 'Agwat sa una', 'पहिलोसँगको फरक', 'প্রথম থেকে ব্যবধান', 'Jarak dari pertama'],
  you: ['Your result', 'نتيجتك', 'Votre résultat', 'Tu resultado', 'O seu resultado', 'آپ کا نتیجہ', 'आपका परिणाम', 'Ang resulta mo', 'तपाईंको नतिजा', 'আপনার ফলাফল', 'Keputusan anda'],
  none: ['No one matches your search.', 'لا أحد يطابق بحثك.', 'Personne ne correspond à votre recherche.', 'Nadie coincide con tu búsqueda.', 'Ninguém corresponde à sua pesquisa.', 'آپ کی تلاش سے کوئی میل نہیں کھاتا۔', 'आपकी खोज से कोई मेल नहीं खाता।', 'Walang tumugma sa hinahanap mo.', 'तपाईंको खोजसँग कोही मेल खाँदैन।', 'আপনার খোঁজের সাথে কেউ মেলেনি।', 'Tiada yang sepadan dengan carian anda.'],
  orig: ['Original results', 'النتائج الأصلية', 'Résultats officiels', 'Resultados oficiales', 'Resultados oficiais', 'اصل نتائج', 'मूल परिणाम', 'Orihinal na resulta', 'मूल नतिजा', 'মূল ফলাফল', 'Keputusan asal'],
  seeOrg: ['See on the organiser’s page', 'عرض في صفحة المنظم', 'Voir sur la page de l’organisateur', 'Ver en la página del organizador', 'Ver na página do organizador', 'منتظم کے صفحے پر دیکھیں', 'आयोजक के पेज पर देखें', 'Tingnan sa pahina ng organizer', 'आयोजकको पेजमा हेर्नुहोस्', 'আয়োজকের পাতায় দেখুন', 'Lihat di halaman penganjur'],
  leg: ['Leg', 'المرحلة', 'Épreuve', 'Segmento', 'Segmento', 'مرحلہ', 'चरण', 'Bahagi', 'चरण', 'ধাপ', 'Segmen'],
  team: ['Team', 'الفريق', 'Équipe', 'Equipo', 'Equipa', 'ٹیم', 'टीम', 'Koponan', 'टिम', 'দল', 'Pasukan'],
  withP: ['with {n}', 'مع {n}', 'avec {n}', 'con {n}', 'com {n}', '{n} کے ساتھ', '{n} के साथ', 'kasama si {n}', '{n} सँग', '{n}-এর সাথে', 'bersama {n}'],
  // the page over the whole screen and the fuller board (2026-12-06)
  title: ['Results', 'النتائج', 'Résultats', 'Resultados', 'Resultados', 'نتائج', 'परिणाम', 'Mga resulta', 'नतिजा', 'ফলাফল', 'Keputusan'],
  back: ['Back', 'رجوع', 'Retour', 'Volver', 'Voltar', 'واپس', 'वापस', 'Bumalik', 'फर्कनुहोस्', 'ফিরে যান', 'Kembali'],
  fastest: ['Fastest', 'الأسرع', 'Le plus rapide', 'Más rápido', 'Mais rápido', 'تیز ترین', 'सबसे तेज़', 'Pinakamabilis', 'सबैभन्दा छिटो', 'দ্রুততম', 'Terpantas'],
  avg: ['Average', 'المتوسط', 'Moyenne', 'Promedio', 'Média', 'اوسط', 'औसत', 'Karaniwan', 'औसत', 'গড়', 'Purata'],
  behindAg: ['Behind age group first', 'الفارق عن أول الفئة العمرية', 'Écart avec le premier de la catégorie', 'Detrás del primero del grupo', 'Atrás do primeiro do escalão', 'عمر گروپ کے پہلے سے فرق', 'आयु वर्ग के पहले से अंतर', 'Agwat sa una sa pangkat ng edad', 'उमेर समूहको पहिलोसँगको फरक', 'বয়স বিভাগের প্রথম থেকে ব্যবধান', 'Jarak dari pertama kumpulan umur'],
  faster: ['{t} faster than average', 'أسرع من المتوسط بـ {t}', '{t} plus rapide que la moyenne', '{t} más rápido que el promedio', '{t} mais rápido que a média', 'اوسط سے {t} تیز', 'औसत से {t} तेज़', '{t} mas mabilis kaysa karaniwan', 'औसतभन्दा {t} छिटो', 'গড়ের চেয়ে {t} দ্রুত', '{t} lebih pantas daripada purata'],
  slower: ['{t} slower than average', 'أبطأ من المتوسط بـ {t}', '{t} plus lent que la moyenne', '{t} más lento que el promedio', '{t} mais lento que a média', 'اوسط سے {t} سست', 'औसत से {t} धीमा', '{t} mas mabagal kaysa karaniwan', 'औसतभन्दा {t} ढिलो', 'গড়ের চেয়ে {t} ধীর', '{t} lebih perlahan daripada purata'],
  best: ['Strongest leg', 'أقوى مرحلة', 'Meilleure épreuve', 'Mejor segmento', 'Melhor segmento', 'بہترین مرحلہ', 'सबसे मज़बूत चरण', 'Pinakamalakas na bahagi', 'सबैभन्दा बलियो चरण', 'সেরা ধাপ', 'Segmen terkuat'],
  // results linked to the account (2026-12-06, migration 20261207003000)
  mine: ['My results', 'نتائجي', 'Mes résultats', 'Mis resultados', 'Os meus resultados', 'میرے نتائج', 'मेरे परिणाम', 'Mga resulta ko', 'मेरा नतिजा', 'আমার ফলাফল', 'Keputusan saya'],
  pbs: ['Personal bests', 'أفضل أرقامي', 'Records personnels', 'Mejores marcas', 'Recordes pessoais', 'ذاتی بہترین', 'व्यक्तिगत सर्वश्रेष्ठ', 'Pinakamahusay kong oras', 'व्यक्तिगत उत्कृष्ट', 'ব্যক্তিগত সেরা', 'Rekod peribadi'],
  wait: ['Waiting for approval', 'بانتظار الموافقة', 'En attente de validation', 'Pendiente de aprobación', 'A aguardar aprovação', 'منظوری کا انتظار', 'स्वीकृति की प्रतीक्षा', 'Naghihintay ng pag-apruba', 'स्वीकृतिको प्रतीक्षामा', 'অনুমোদনের অপেক্ষায়', 'Menunggu kelulusan'],
  thisMe: ['This is me', 'هذه نتيجتي', 'C’est moi', 'Soy yo', 'Sou eu', 'یہ میں ہوں', 'यह मैं हूँ', 'Ako ito', 'यो म हुँ', 'এটা আমি', 'Ini saya'],
  isYou: ['Is this you?', 'هل هذه نتيجتك؟', 'Est-ce vous ?', '¿Eres tú?', 'É você?', 'کیا یہ آپ ہیں؟', 'क्या यह आप हैं?', 'Ikaw ba ito?', 'के यो तपाईं हुनुहुन्छ?', 'এটা কি আপনি?', 'Adakah ini anda?'],
  claimSent: ['Sent. It will show on your account once our team confirms it.', 'تم الإرسال. ستظهر في حسابك بعد تأكيد فريقنا.', 'Envoyé. Il apparaîtra sur votre compte après confirmation par notre équipe.', 'Enviado. Aparecerá en tu cuenta cuando nuestro equipo lo confirme.', 'Enviado. Aparecerá na sua conta quando a nossa equipa confirmar.', 'بھیج دیا گیا۔ ہماری ٹیم کی تصدیق کے بعد یہ آپ کے اکاؤنٹ میں نظر آئے گا۔', 'भेज दिया गया। हमारी टीम की पुष्टि के बाद यह आपके खाते में दिखेगा।', 'Naipadala na. Lalabas ito sa account mo kapag nakumpirma ng aming team.', 'पठाइयो। हाम्रो टोलीले पुष्टि गरेपछि यो तपाईंको खातामा देखिनेछ।', 'পাঠানো হয়েছে। আমাদের দল নিশ্চিত করলে এটি আপনার অ্যাকাউন্টে দেখা যাবে।', 'Dihantar. Ia akan dipaparkan dalam akaun anda selepas pasukan kami mengesahkannya.'],
  eCancel: ['The request could not be cancelled. Please try again.', 'تعذّر إلغاء الطلب. يُرجى المحاولة مرة أخرى.', 'La demande n’a pas pu être annulée. Veuillez réessayer.', 'No se pudo cancelar la solicitud. Inténtalo de nuevo.', 'Não foi possível cancelar o pedido. Tente novamente.', 'درخواست منسوخ نہیں ہو سکی۔ دوبارہ کوشش کریں۔', 'अनुरोध रद्द नहीं हो सका। फिर से कोशिश करें।', 'Hindi nakansela ang hiling. Pakisubukan muli.', 'अनुरोध रद्द गर्न सकिएन। फेरि प्रयास गर्नुहोस्।', 'অনুরোধটি বাতিল করা যায়নি। আবার চেষ্টা করুন।', 'Permintaan tidak dapat dibatalkan. Sila cuba lagi.'],
  claimCancel: ['Cancel request', 'إلغاء الطلب', 'Annuler la demande', 'Cancelar solicitud', 'Cancelar pedido', 'درخواست منسوخ کریں', 'अनुरोध रद्द करें', 'Kanselahin ang hiling', 'अनुरोध रद्द गर्नुहोस्', 'অনুরোধ বাতিল করুন', 'Batalkan permintaan'],
  eTaken: ['This result is already linked to another account. Contact us if it is yours.', 'هذه النتيجة مرتبطة بحساب آخر. إن كانت لك، يُرجى التواصل معنا.', 'Ce résultat est déjà lié à un autre compte. Contactez-nous s’il est à vous.', 'Este resultado ya está vinculado a otra cuenta. Contáctanos si es tuyo.', 'Este resultado já está ligado a outra conta. Contacte-nos se for seu.', 'یہ نتیجہ پہلے ہی کسی اور اکاؤنٹ سے منسلک ہے۔ اگر یہ آپ کا ہے تو ہم سے رابطہ کریں۔', 'यह परिणाम पहले से किसी और खाते से जुड़ा है। अगर यह आपका है तो हमसे संपर्क करें।', 'Naka-link na ang resultang ito sa ibang account. Makipag-ugnayan sa amin kung sa iyo ito.', 'यो नतिजा पहिले नै अर्को खातासँग जोडिएको छ। यो तपाईंको हो भने हामीलाई सम्पर्क गर्नुहोस्।', 'এই ফলাফল ইতিমধ্যে অন্য অ্যাকাউন্টের সাথে যুক্ত। এটি আপনার হলে আমাদের সাথে যোগাযোগ করুন।', 'Keputusan ini sudah dipautkan ke akaun lain. Hubungi kami jika ia milik anda.'],
  eDeclined: ['Our team could not confirm this result as yours. Contact us if that is a mistake.', 'لم يتمكن فريقنا من تأكيد أن هذه النتيجة لك. إن كان ذلك خطأ، يُرجى التواصل معنا.', 'Notre équipe n’a pas pu confirmer que ce résultat est le vôtre. Contactez-nous en cas d’erreur.', 'Nuestro equipo no pudo confirmar que este resultado es tuyo. Contáctanos si es un error.', 'A nossa equipa não conseguiu confirmar que este resultado é seu. Contacte-nos se for um engano.', 'ہماری ٹیم اس نتیجے کی آپ کے نام تصدیق نہیں کر سکی۔ اگر یہ غلطی ہے تو ہم سے رابطہ کریں۔', 'हमारी टीम इस परिणाम की आपके नाम पुष्टि नहीं कर सकी। अगर यह गलती है तो हमसे संपर्क करें।', 'Hindi nakumpirma ng aming team na sa iyo ang resultang ito. Makipag-ugnayan sa amin kung mali ito.', 'हाम्रो टोलीले यो नतिजा तपाईंको हो भनी पुष्टि गर्न सकेन। यो गल्ती हो भने हामीलाई सम्पर्क गर्नुहोस्।', 'আমাদের দল এই ফলাফল আপনার বলে নিশ্চিত করতে পারেনি। এটি ভুল হলে আমাদের সাথে যোগাযোগ করুন।', 'Pasukan kami tidak dapat mengesahkan keputusan ini milik anda. Hubungi kami jika ini satu kesilapan.'],
  eLimit: ['You have several requests waiting. Please wait for our team to answer them.', 'لديك عدة طلبات بانتظار الرد. يُرجى انتظار رد فريقنا.', 'Vous avez plusieurs demandes en attente. Merci d’attendre la réponse de notre équipe.', 'Tienes varias solicitudes pendientes. Espera la respuesta de nuestro equipo.', 'Tem vários pedidos pendentes. Aguarde a resposta da nossa equipa.', 'آپ کی کئی درخواستیں زیر التوا ہیں۔ براہ کرم ہماری ٹیم کے جواب کا انتظار کریں۔', 'आपके कई अनुरोध लंबित हैं। कृपया हमारी टीम के उत्तर की प्रतीक्षा करें।', 'Marami kang hiling na naghihintay. Pakihintay ang sagot ng aming team.', 'तपाईंका धेरै अनुरोध पर्खाइमा छन्। कृपया हाम्रो टोलीको जवाफ पर्खनुहोस्।', 'আপনার বেশ কয়েকটি অনুরোধ অপেক্ষায় আছে। অনুগ্রহ করে আমাদের দলের উত্তরের অপেক্ষা করুন।', 'Anda mempunyai beberapa permintaan yang menunggu. Sila tunggu jawapan pasukan kami.'],
  eOne: ['You already have a result in this race.', 'لديك نتيجة في هذا السباق بالفعل.', 'Vous avez déjà un résultat dans cette course.', 'Ya tienes un resultado en esta carrera.', 'Já tem um resultado nesta prova.', 'اس ریس میں آپ کا ایک نتیجہ پہلے سے موجود ہے۔', 'इस दौड़ में आपका एक परिणाम पहले से है।', 'May resulta ka na sa karerang ito.', 'यस दौडमा तपाईंको नतिजा पहिले नै छ।', 'এই রেসে আপনার একটি ফলাফল আগে থেকেই আছে।', 'Anda sudah mempunyai keputusan dalam perlumbaan ini.'],
  eLegs: ['Choose your part of the race first.', 'يُرجى اختيار مرحلتك في السباق أولًا.', 'Choisissez d’abord votre partie de la course.', 'Elige primero tu parte de la carrera.', 'Escolha primeiro a sua parte da prova.', 'پہلے ریس میں اپنا حصہ منتخب کریں۔', 'पहले दौड़ में अपना हिस्सा चुनें।', 'Piliin muna ang bahagi mo sa karera.', 'पहिले दौडमा आफ्नो भाग छान्नुहोस्।', 'প্রথমে রেসে আপনার অংশ বেছে নিন।', 'Pilih bahagian perlumbaan anda dahulu.'],
  yourLegs: ['Your part of the race', 'مرحلتك في السباق', 'Votre partie de la course', 'Tu parte de la carrera', 'A sua parte da prova', 'ریس میں آپ کا حصہ', 'दौड़ में आपका हिस्सा', 'Ang bahagi mo sa karera', 'दौडमा तपाईंको भाग', 'রেসে আপনার অংশ', 'Bahagian perlumbaan anda'],
  seeMine: ['See my result', 'عرض نتيجتي', 'Voir mon résultat', 'Ver mi resultado', 'Ver o meu resultado', 'میرا نتیجہ دیکھیں', 'मेरा परिणाम देखें', 'Tingnan ang resulta ko', 'मेरो नतिजा हेर्नुहोस्', 'আমার ফলাফল দেখুন', 'Lihat keputusan saya'],
  onAcc: ['On your account', 'في حسابك', 'Sur votre compte', 'En tu cuenta', 'Na sua conta', 'آپ کے اکاؤنٹ میں', 'आपके खाते में', 'Nasa account mo', 'तपाईंको खातामा', 'আপনার অ্যাকাউন্টে', 'Dalam akaun anda'],
  // a run's own details (2026-12-07, the Def'e 5K: chip and gun time, pace, nationality, the clock)
  // a running race's timing mats are legs s1..s8 (2026-12-07, Masafat's 10K-JED)
  // a leg's laps (2026-12-08, the S3F U20 Series Jeddah 2: the run's 320 m laps)
  laps: ['Laps', 'اللفات', 'Tours', 'Vueltas', 'Voltas', 'چکر', 'चक्कर', 'Mga lap', 'चक्कर', 'ল্যাপ', 'Pusingan'],
  lapN: ['Lap {n}', 'اللفة {n}', 'Tour {n}', 'Vuelta {n}', 'Volta {n}', 'چکر {n}', 'चक्कर {n}', 'Lap {n}', 'चक्कर {n}', 'ল্যাপ {n}', 'Pusingan {n}'],
  fastLap: ['Fastest lap', 'أسرع لفة', 'Tour le plus rapide', 'Vuelta más rápida', 'Volta mais rápida', 'تیز ترین چکر', 'सबसे तेज़ चक्कर', 'Pinakamabilis na lap', 'सबैभन्दा छिटो चक्कर', 'দ্রুততম ল্যাপ', 'Pusingan terpantas'],
  split: ['Split {n}', 'المقطع {n}', 'Section {n}', 'Tramo {n}', 'Troço {n}', 'حصہ {n}', 'खंड {n}', 'Bahagi {n}', 'खण्ड {n}', 'অংশ {n}', 'Bahagian {n}'],
  chip: ['Chip time', 'وقت الشريحة', 'Temps réel', 'Tiempo neto', 'Tempo de chip', 'چپ ٹائم', 'चिप समय', 'Chip time', 'चिप समय', 'চিপ সময়', 'Masa cip'],
  gun: ['Gun time', 'الوقت الرسمي', 'Temps officiel', 'Tiempo oficial', 'Tempo oficial', 'گن ٹائم', 'गन समय', 'Gun time', 'गन समय', 'গান সময়', 'Masa rasmi'],
  lapsOf: ['{n} of {m}', '{n} من {m}', '{n} sur {m}', '{n} de {m}', '{n} de {m}', '{m} میں سے {n}', '{m} में से {n}', '{n} sa {m}', '{m} मध्ये {n}', '{m}টির মধ্যে {n}', '{n} daripada {m}'],
  lapsC: ['Laps', 'اللفات', 'Tours', 'Vueltas', 'Voltas', 'چکر', 'लैप', 'Laps', 'ल्याप', 'ল্যাপ', 'Pusingan'],
  pace: ['Pace', 'المعدل', 'Allure', 'Ritmo', 'Ritmo', 'رفتار', 'गति', 'Pace', 'गति', 'গতি', 'Rentak'],
  nat: ['Nationality', 'الجنسية', 'Nationalité', 'Nacionalidad', 'Nacionalidade', 'قومیت', 'राष्ट्रीयता', 'Nasyonalidad', 'राष्ट्रियता', 'জাতীয়তা', 'Kewarganegaraan'],
  allNat: ['All nationalities', 'كل الجنسيات', 'Toutes les nationalités', 'Todas las nacionalidades', 'Todas as nacionalidades', 'تمام قومیتیں', 'सभी राष्ट्रीयताएँ', 'Lahat ng nasyonalidad', 'सबै राष्ट्रियता', 'সব জাতীয়তা', 'Semua kewarganegaraan'],
  startAt: ['Started at', 'وقت الانطلاق', 'Départ à', 'Salida a las', 'Partida às', 'آغاز کا وقت', 'शुरू किया', 'Nagsimula nang', 'सुरु भएको समय', 'শুরুর সময়', 'Mula pada'],
  finAt: ['Finished at', 'وقت الوصول', 'Arrivée à', 'Llegada a las', 'Chegada às', 'اختتام کا وقت', 'समाप्त किया', 'Natapos nang', 'सकिएको समय', 'শেষের সময়', 'Tamat pada'],
  cert: ['Certificate', 'الشهادة', 'Certificat', 'Certificado', 'Certificado', 'سرٹیفکیٹ', 'प्रमाणपत्र', 'Sertipiko', 'प्रमाणपत्र', 'সনদ', 'Sijil'],
  // the Results section (2026-12-08, migration 20261208160000): Races and My results
  searchR: ['Search races', 'البحث في السباقات', 'Rechercher une course', 'Buscar carreras', 'Pesquisar provas', 'ریس تلاش کریں', 'दौड़ खोजें', 'Maghanap ng karera', 'दौड खोज्नुहोस्', 'রেস খুঁজুন', 'Cari perlumbaan'],
  noRace: ['No race matches your search.', 'لا يوجد سباق يطابق بحثك.', 'Aucune course ne correspond à votre recherche.', 'Ninguna carrera coincide con tu búsqueda.', 'Nenhuma prova corresponde à sua pesquisa.', 'آپ کی تلاش سے کوئی ریس میل نہیں کھاتی۔', 'आपकी खोज से कोई दौड़ मेल नहीं खाती।', 'Walang karerang tumugma sa hinahanap mo.', 'तपाईंको खोजसँग कुनै दौड मेल खाँदैन।', 'আপনার খোঁজের সাথে কোনো রেস মেলেনি।', 'Tiada perlumbaan yang sepadan dengan carian anda.'],
  signin: ['Sign in to see the results.', 'يلزم تسجيل الدخول لعرض النتائج.', 'Connectez-vous pour voir les résultats.', 'Inicia sesión para ver los resultados.', 'Inicie sessão para ver os resultados.', 'نتائج دیکھنے کے لیے سائن ان کریں۔', 'परिणाम देखने के लिए साइन इन करें।', 'Mag-sign in para makita ang mga resulta.', 'नतिजा हेर्न साइन इन गर्नुहोस्।', 'ফলাফল দেখতে সাইন ইন করুন।', 'Log masuk untuk melihat keputusan.'],
  signBtn: ['Sign in', 'تسجيل الدخول', 'Se connecter', 'Iniciar sesión', 'Iniciar sessão', 'سائن ان کریں', 'साइन इन करें', 'Mag-sign in', 'साइन इन गर्नुहोस्', 'সাইন ইন করুন', 'Log masuk'],
  yearH: ['Your {n}', 'عامك {n}', 'Votre année {n}', 'Tu {n}', 'O seu {n}', 'آپ کا {n}', 'आपका {n}', 'Ang {n} mo', 'तपाईंको {n}', 'আপনার {n}', '{n} anda'],
  yRaces: ['Races finished', 'سباقات أنهيتها', 'Courses terminées', 'Carreras terminadas', 'Provas concluídas', 'مکمل کی گئی ریسیں', 'पूरी की गई दौड़ें', 'Mga natapos na karera', 'पूरा गरिएका दौड', 'শেষ করা রেস', 'Perlumbaan ditamatkan'],
  yKm: ['Kilometres ridden', 'الكيلومترات المقطوعة', 'Kilomètres parcourus', 'Kilómetros recorridos', 'Quilómetros percorridos', 'طے کیے گئے کلومیٹر', 'तय किए गए किलोमीटर', 'Kilometrong nabiyahe', 'पार गरिएका किलोमिटर', 'চালানো কিলোমিটার', 'Kilometer dikayuh'],
  yBest: ['Best finish', 'أفضل مركز', 'Meilleure place', 'Mejor puesto', 'Melhor posição', 'بہترین پوزیشن', 'सर्वश्रेष्ठ स्थान', 'Pinakamahusay na puwesto', 'उत्कृष्ट स्थान', 'সেরা স্থান', 'Kedudukan terbaik'],
  placesH: ['Your places on the leaderboards', 'مراكزك في لوحات المتصدرين', 'Vos places dans les classements', 'Tus puestos en las clasificaciones', 'As suas posições nas classificações', 'لیڈر بورڈز پر آپ کی پوزیشنیں', 'लीडरबोर्ड पर आपके स्थान', 'Ang mga puwesto mo sa mga leaderboard', 'लिडरबोर्डमा तपाईंका स्थान', 'লিডারবোর্ডে আপনার স্থান', 'Kedudukan anda di papan pendahulu'],
  myRaces: ['Your races', 'سباقاتك', 'Vos courses', 'Tus carreras', 'As suas provas', 'آپ کی ریسیں', 'आपकी दौड़ें', 'Ang mga karera mo', 'तपाईंका दौड', 'আপনার রেস', 'Perlumbaan anda'],
  isYouT: ['Ran a race and your result is not here? Find the race, open it and tap This is me on your row.', 'إن لم تكن نتيجتك هنا، يمكن البحث عن السباق وفتحه ثم الضغط على «هذه نتيجتي» في صفّك.', 'Vous avez couru et votre résultat n’est pas ici ? Trouvez la course, ouvrez-la et touchez « C’est moi » sur votre ligne.', '¿Corriste una carrera y tu resultado no está aquí? Busca la carrera, ábrela y toca «Soy yo» en tu fila.', 'Fez uma prova e o seu resultado não está aqui? Procure a prova, abra-a e toque em «Sou eu» na sua linha.', 'آپ نے ریس میں حصہ لیا اور آپ کا نتیجہ یہاں نہیں؟ ریس تلاش کریں، کھولیں اور اپنی قطار پر "یہ میں ہوں" دبائیں۔', 'आपने दौड़ में भाग लिया और आपका परिणाम यहाँ नहीं है? दौड़ खोजें, खोलें और अपनी पंक्ति पर "यह मैं हूँ" दबाएँ।', 'Sumali ka sa karera at wala rito ang resulta mo? Hanapin ang karera, buksan ito at i-tap ang "Ako ito" sa row mo.', 'तपाईंले दौडमा भाग लिनुभयो र नतिजा यहाँ छैन? दौड खोज्नुहोस्, खोल्नुहोस् र आफ्नो पङ्क्तिमा "यो म हुँ" थिच्नुहोस्।', 'রেসে অংশ নিয়েছেন কিন্তু ফলাফল এখানে নেই? রেসটি খুঁজে খুলুন এবং আপনার সারিতে "এটা আমি" চাপুন।', 'Menyertai perlumbaan tetapi keputusan anda tiada di sini? Cari perlumbaan itu, bukanya dan ketik "Ini saya" pada baris anda.'],
  findRace: ['Find a race', 'البحث عن سباق', 'Trouver une course', 'Buscar una carrera', 'Procurar uma prova', 'ریس تلاش کریں', 'दौड़ खोजें', 'Maghanap ng karera', 'दौड खोज्नुहोस्', 'রেস খুঁজুন', 'Cari perlumbaan'],
  noMine: ['No results on your account yet.', 'لا توجد نتائج في حسابك بعد.', 'Aucun résultat sur votre compte pour le moment.', 'Aún no hay resultados en tu cuenta.', 'Ainda não há resultados na sua conta.', 'ابھی آپ کے اکاؤنٹ میں کوئی نتیجہ نہیں۔', 'अभी आपके खाते में कोई परिणाम नहीं है।', 'Wala pang resulta sa account mo.', 'तपाईंको खातामा अहिलेसम्म कुनै नतिजा छैन।', 'আপনার অ্যাকাউন্টে এখনও কোনো ফলাফল নেই।', 'Belum ada keputusan dalam akaun anda.'],
  // every column sorts, the filters behind one button, a big race a page at a time (2026-12-08)
  filters: ['Filters', 'التصفية', 'Filtres', 'Filtros', 'Filtros', 'فلٹرز', 'फ़िल्टर', 'Mga filter', 'फिल्टर', 'ফিল্টার', 'Penapis'],
  asc: ['Ascending', 'تصاعدي', 'Croissant', 'Ascendente', 'Ascendente', 'صعودی', 'आरोही', 'Pataas', 'आरोही', 'ঊর্ধ্বক্রম', 'Menaik'],
  desc: ['Descending', 'تنازلي', 'Décroissant', 'Descendente', 'Descendente', 'نزولی', 'अवरोही', 'Pababa', 'अवरोही', 'অধঃক্রম', 'Menurun'],
  order: ['Order', 'الترتيب', 'Ordre', 'Orden', 'Ordem', 'ترتیب', 'क्रम', 'Ayos', 'क्रम', 'ক্রম', 'Susunan'],
  clear: ['Clear filters', 'مسح التصفية', 'Effacer les filtres', 'Borrar filtros', 'Limpar filtros', 'فلٹرز صاف کریں', 'फ़िल्टर हटाएँ', 'Alisin ang mga filter', 'फिल्टर हटाउनुहोस्', 'ফিল্টার মুছুন', 'Kosongkan penapis'],
  more: ['Show more', 'عرض المزيد', 'Afficher plus', 'Mostrar más', 'Mostrar mais', 'مزید دکھائیں', 'और दिखाएँ', 'Magpakita pa', 'थप देखाउनुहोस्', 'আরও দেখান', 'Tunjuk lagi'],
  kmAt: ['{n} km', '{n} كم', '{n} km', '{n} km', '{n} km', '{n} کلومیٹر', '{n} किमी', '{n} km', '{n} किमी', '{n} কিমি', '{n} km'],
  mAt: ['{n} m', '{n} م', '{n} m', '{n} m', '{n} m', '{n} میٹر', '{n} मी', '{n} m', '{n} मि', '{n} মি', '{n} m'],
  paceKm: ['{t} min/km', '{t} د/كم', '{t} min/km', '{t} min/km', '{t} min/km', '{t} منٹ/کلومیٹر', '{t} मिनट/किमी', '{t} min/km', '{t} मिनेट/किमी', '{t} মিনিট/কিমি', '{t} min/km'],
  h1: ['First half', 'النصف الأول', 'Première moitié', 'Primera mitad', 'Primeira metade', 'پہلا نصف', 'पहला आधा', 'Unang kalahati', 'पहिलो आधा', 'প্রথম অর্ধেক', 'Separuh pertama'],
  h2: ['Second half', 'النصف الثاني', 'Seconde moitié', 'Segunda mitad', 'Segunda metade', 'دوسرا نصف', 'दूसरा आधा', 'Ikalawang kalahati', 'दोस्रो आधा', 'দ্বিতীয় অর্ধেক', 'Separuh kedua'],
  speed: ['Speed', 'السرعة', 'Vitesse', 'Velocidad', 'Velocidade', 'رفتار', 'गति', 'Bilis', 'गति', 'গতি', 'Kelajuan'],
  atMat: ['Time at this point', 'الوقت عند هذه النقطة', 'Temps à ce point', 'Tiempo en este punto', 'Tempo neste ponto', 'اس مقام پر وقت', 'इस बिंदु पर समय', 'Oras sa puntong ito', 'यस बिन्दुमा समय', 'এই স্থানে সময়', 'Masa di titik ini'],
  loading: ['Loading…', 'جارٍ التحميل…', 'Chargement…', 'Cargando…', 'A carregar…', 'لوڈ ہو رہا ہے…', 'लोड हो रहा है…', 'Naglo-load…', 'लोड हुँदैछ…', 'লোড হচ্ছে…', 'Memuatkan…'],
  // the Results rework (2026-12-10, migration 20261210220000): rows by year, favourites, four menus, the master search,
  // more filters inside a race, two finishers compared
  yours: ['Yours', 'لك', 'À vous', 'Tuyo', 'Seu', 'آپ کا', 'आपका', 'Sa iyo', 'तपाईंको', 'আপনার', 'Anda'],
  favs: ['Favourites', 'المفضلة', 'Favoris', 'Favoritos', 'Favoritos', 'پسندیدہ', 'पसंदीदा', 'Mga paborito', 'मनपर्ने', 'প্রিয়', 'Kegemaran'],
  favAdd: ['Add to favourites', 'إضافة إلى المفضلة', 'Ajouter aux favoris', 'Añadir a favoritos', 'Adicionar aos favoritos', 'پسندیدہ میں شامل کریں', 'पसंदीदा में जोड़ें', 'Idagdag sa mga paborito', 'मनपर्नेमा थप्नुहोस्', 'প্রিয়তে যোগ করুন', 'Tambah ke kegemaran'],
  favDel: ['Remove from favourites', 'إزالة من المفضلة', 'Retirer des favoris', 'Quitar de favoritos', 'Remover dos favoritos', 'پسندیدہ سے ہٹائیں', 'पसंदीदा से हटाएँ', 'Alisin sa mga paborito', 'मनपर्नेबाट हटाउनुहोस्', 'প্রিয় থেকে সরান', 'Buang daripada kegemaran'],
  sport: ['Sport', 'الرياضة', 'Sport', 'Deporte', 'Desporto', 'کھیل', 'खेल', 'Isport', 'खेल', 'খেলা', 'Sukan'],
  year: ['Year', 'السنة', 'Année', 'Año', 'Ano', 'سال', 'वर्ष', 'Taon', 'वर्ष', 'বছর', 'Tahun'],
  organiser: ['Organiser', 'المنظم', 'Organisateur', 'Organizador', 'Organizador', 'منتظم', 'आयोजक', 'Organizer', 'आयोजक', 'আয়োজক', 'Penganjur'],
  city: ['City', 'المدينة', 'Ville', 'Ciudad', 'Cidade', 'شہر', 'शहर', 'Lungsod', 'सहर', 'শহর', 'Bandar'],
  spTri: ['Triathlon', 'ترايثلون', 'Triathlon', 'Triatlón', 'Triatlo', 'ٹرائیتھلون', 'ट्रायथलॉन', 'Triathlon', 'ट्रायथलन', 'ট্রায়াথলন', 'Triatlon'],
  spDua: ['Duathlon', 'دواثلون', 'Duathlon', 'Duatlón', 'Duatlo', 'ڈوایتھلون', 'डुएथलॉन', 'Duathlon', 'डुएथलन', 'ডুয়াথলন', 'Duatlon'],
  spAqua: ['Aquathlon', 'أكواثلون', 'Aquathlon', 'Acuatlón', 'Aquatlo', 'ایکواتھلون', 'एक्वाथलॉन', 'Aquathlon', 'एक्वाथलन', 'অ্যাকুয়াথলন', 'Akuatlon'],
  spRun: ['Running', 'الجري', 'Course à pied', 'Carrera a pie', 'Corrida', 'دوڑ', 'दौड़', 'Pagtakbo', 'दौड', 'দৌড়', 'Larian'],
  spCyc: ['Cycling', 'الدراجات', 'Cyclisme', 'Ciclismo', 'Ciclismo', 'سائیکلنگ', 'साइकिलिंग', 'Pagbibisikleta', 'साइक्लिङ', 'সাইক্লিং', 'Berbasikal'],
  spSwim: ['Swimming', 'السباحة', 'Natation', 'Natación', 'Natação', 'تیراکی', 'तैराकी', 'Paglangoy', 'पौडी', 'সাঁতার', 'Renang'],
  spFit: ['Fitness', 'اللياقة', 'Fitness', 'Fitness', 'Fitness', 'فٹنس', 'फ़िटनेस', 'Fitness', 'फिटनेस', 'ফিটনেস', 'Kecergasan'],
  spOther: ['Other', 'أخرى', 'Autre', 'Otro', 'Outro', 'دیگر', 'अन्य', 'Iba pa', 'अन्य', 'অন্যান্য', 'Lain-lain'],
  tRaces: ['Races', 'السباقات', 'Courses', 'Carreras', 'Provas', 'ریسیں', 'दौड़ें', 'Mga karera', 'दौडहरू', 'রেস', 'Perlumbaan'],
  tFin: ['Finishers', 'المتسابقون', 'Participants', 'Participantes', 'Participantes', 'شرکاء', 'प्रतिभागी', 'Mga kalahok', 'सहभागी', 'অংশগ্রহণকারী', 'Peserta'],
  searchAll: ['Search races, names or bibs', 'البحث في السباقات أو الأسماء أو أرقام الصدرية', 'Rechercher une course, un nom ou un dossard', 'Buscar carreras, nombres o dorsales', 'Pesquisar provas, nomes ou dorsais', 'ریس، نام یا بب نمبر تلاش کریں', 'दौड़, नाम या बिब नंबर खोजें', 'Maghanap ng karera, pangalan o bib', 'दौड, नाम वा बिब नम्बर खोज्नुहोस्', 'রেস, নাম বা বিব নম্বর খুঁজুন', 'Cari perlumbaan, nama atau nombor bib'],
  typeMore: ['Type more to narrow', 'كتابة المزيد تضيّق النتائج', 'Tapez davantage pour affiner', 'Escribe más para afinar', 'Escreva mais para refinar', 'نتائج محدود کرنے کے لیے مزید لکھیں', 'परिणाम सीमित करने के लिए और लिखें', 'Mag-type pa para paliitin', 'थप टाइप गर्नुहोस्', 'আরও লিখে সংক্ষিপ্ত করুন', 'Taip lagi untuk menapis'],
  teamClub: ['Team or club', 'الفريق أو النادي', 'Équipe ou club', 'Equipo o club', 'Equipa ou clube', 'ٹیم یا کلب', 'टीम या क्लब', 'Koponan o club', 'टिम वा क्लब', 'দল বা ক্লাব', 'Pasukan atau kelab'],
  finT: ['Finish time', 'زمن الإنهاء', 'Temps final', 'Tiempo final', 'Tempo final', 'فنش ٹائم', 'फिनिश समय', 'Oras ng pagtatapos', 'फिनिस समय', 'ফিনিশ সময়', 'Masa tamat'],
  from: ['From', 'من', 'De', 'Desde', 'De', 'سے', 'से', 'Mula', 'देखि', 'থেকে', 'Dari'],
  to: ['To', 'إلى', 'À', 'Hasta', 'Até', 'تک', 'तक', 'Hanggang', 'सम्म', 'পর্যন্ত', 'Hingga'],
  stK: ['Status', 'الحالة', 'Statut', 'Estado', 'Estado', 'حالت', 'स्थिति', 'Katayuan', 'स्थिति', 'অবস্থা', 'Status'],
  fin: ['Finished', 'أنهى السباق', 'Arrivés', 'Terminaron', 'Terminaram', 'مکمل کی', 'पूरी की', 'Nakatapos', 'पूरा गरे', 'শেষ করেছেন', 'Tamat'],
  dnf: ['Did not finish', 'لم يُنهِ السباق', 'Non arrivés', 'No terminaron', 'Não terminaram', 'مکمل نہیں کی', 'पूरी नहीं की', 'Hindi nakatapos', 'पूरा गरेनन्', 'শেষ করেননি', 'Tidak tamat'],
  cmp: ['Compare', 'مقارنة', 'Comparer', 'Comparar', 'Comparar', 'موازنہ کریں', 'तुलना करें', 'Ihambing', 'तुलना गर्नुहोस्', 'তুলনা করুন', 'Bandingkan'],
  cmpWith: ['Comparing with {n}', 'مقارنة مع {n}', 'Comparaison avec {n}', 'Comparando con {n}', 'A comparar com {n}', '{n} سے موازنہ', '{n} से तुलना', 'Inihahambing kay {n}', '{n} सँग तुलना', '{n}-এর সাথে তুলনা', 'Membandingkan dengan {n}'],
  cmpStop: ['Stop comparing', 'إيقاف المقارنة', 'Arrêter la comparaison', 'Dejar de comparar', 'Parar de comparar', 'موازنہ بند کریں', 'तुलना बंद करें', 'Itigil ang paghahambing', 'तुलना बन्द गर्नुहोस्', 'তুলনা বন্ধ করুন', 'Henti membandingkan'],
  cmpFast: ['Faster', 'أسرع', 'Plus rapide', 'Más rápido', 'Mais rápido', 'تیز تر', 'तेज़', 'Mas mabilis', 'छिटो', 'দ্রুততর', 'Lebih pantas'],
};
function _rsfT(k) {
  const row = RSF_T[k] || [''], i = RSF_LANGS.indexOf(S.lang);
  return row[i < 0 ? 0 : i] || row[0];
}
function _rsfDep() { return window._rslDeps || {}; }
function _rsfCust() { const c = S.loggedIn; return c && c.session_token ? c : null; }
function _rsfTok() { const c = _rsfCust(); return c ? { p_id: c.id, p_token: c.session_token } : { p_id: null, p_token: null }; }
function _rsfPick(x, en, ar) { return String((x && ((S.lang === 'ar' && x[ar]) || x[en])) || ''); }
function _rsfDate(d) { const s = String(d || '').slice(0, 10); if (!/^\d{4}-\d\d-\d\d$/.test(s)) return ''; const f = _rsfDep().date; return f ? f(s) : s; }
// Nothing to list: the app's one empty block (_emptyState); `msg` is a word's key.
function _rsfNone(msg, icon) { const f = _rsfDep().none, w = esc(_rsfT(msg)); return f ? f(w, { cls: 'rsl-note', icon }) : `<p class="rsl-note">${w}</p>`; }
function _rsfIc(k, px, flip) { const f = _rsfDep().ic; return f ? f(k, px, flip) : ''; }
function _rsfLink(u) { return /^https:\/\/[^\s]+$/.test(String(u || '')) ? String(u) : ''; }

// ── One post ──────────────────────────────────────────────────────────────────────────────────────
function _rsfRowsHtml(rows) {
  const R = Array.isArray(rows) ? rows.filter((r) => r && (r.n || r.p)) : [];
  if (!R.length) return '';
  const has = (k) => R.some((r) => String(r[k] || '').trim());
  const cols = ['p', 'n', 'c', 't'].filter(has), head = { p: 'place', n: 'name', c: 'cat', t: 'time' };
  return `<div class="rsl-tab-wrap"><table class="rsl-tab"><thead><tr>${cols.map((k) => `<th scope="col" class="rsl-c-${k}">${esc(_rsfT(head[k]))}</th>`).join('')}</tr></thead>
    <tbody>${R.map((r) => `<tr>${cols.map((k) => `<td class="rsl-c-${k}"><bdi${k === 't' || k === 'p' ? ' dir="ltr"' : ''}>${esc(String(r[k] || ''))}</bdi></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
// page: the post as a page (its title in it, its places always); else the centred announcement, where a post with the
// whole race offers Find your result in place of the places.
function _rsfPostHtml(it, page) {
  const ev = _rsfPick(it, 'event', 'event_ar'), body = _rsfPick(it, 'body', 'body_ar');
  const dt = _rsfDate(it.date), link = _rsfLink(it.link), ph = /^data:image\/(jpeg|png|webp);base64,/.test(String(it.photo_url || '')) ? it.photo_url : '';
  return `${page ? _rsbTopHtml(it) : `${ph ? `<img class="rsl-photo" src="${esc(ph)}" alt="">` : ''}
    <div class="rsl-ev">${_rsfIc('flag', 16)} <bdi>${esc(ev)}</bdi>${dt ? ` · <bdi>${esc(dt)}</bdi>` : ''}${it.members_only ? ` · <span class="rsl-mem">${esc(_rsfT('members'))}</span>` : ''}</div>`}
    ${body ? `<p class="rsl-body" dir="auto">${esc(body)}</p>` : ''}
    ${it.detailed && !page ? `<button type="button" class="btn-primary rsl-find" data-on-click="${_on('_rsfPopGo', String(it.id), '')}">${_rsbIcS(18)} ${esc(_rsfT('find'))}</button>` : _rsfRowsHtml(it.standings)}
    ${link ? `<a class="btn-secondary rsl-full" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(_rsfT('full'))}</a>` : ''}`;
}
function _on_rsf_bd(event, el) { if (event.target === el) _rsfClose(); }
function _rsfClose() { S._rslShow = null; closeConfirm(); }
function _rsfModal(inner, title, plain) {
  const m = document.getElementById('confirm-modal'); if (!m) return;
  m.style.display = 'block';
  m.innerHTML = `<div class="modal-backdrop cm-backdrop" data-on-click="${_on('_on_rsf_bd', _EV, _EL)}">
    <div class="confirm-box cm-box rsl-box" role="dialog" aria-modal="true" aria-labelledby="rsl-pop-t">
      <div class="chrome-dh10"><div class="chrome-dt" id="rsl-pop-t"><bdi>${esc(title)}</bdi></div>
        <button type="button" data-on-click="${_on('_rsfClose')}" aria-label="${esc(_rsfT('close'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="rsl-pop-body">${inner}</div>
      <div class="cm-actions">${plain ? '' : `<button type="button" class="btn-secondary rsl-all" data-on-click="${_on('_rsfAll')}">${esc(_rsfT('all'))}</button>`}
        <button type="button" class="btn-primary rsl-ok" data-on-click="${_on('_rsfClose')}">${esc(_rsfT('close'))}</button></div>
    </div></div>`;
  try { const b = m.querySelector('.rsl-ok'); if (b) b.focus({ preventScroll: true }); } catch (_) {}
}
function _rsfAll() { _rsfClose(); _rsfFullClose(); const f = _rsfDep().races; if (f) f(); } // every post: Results › Races (2026-12-08)
// item: the start-up chain's new post, centred once (the announcement). An id alone: the post as a page (below).
function _rsfOpen(id, item) {
  if (item && item.title && !('detail' in item)) { S._rslShow = { id: Number(id) }; _rsfModal(_rsfPostHtml(item), _rsfPick(item, 'title', 'title_ar')); return; }
  _rsbGo(String(id), item);
}

// ── The page, over the whole screen (the user, 2026-12-06: "i want the results page for customers to be a whole page not
// a pop up") ─────────────────────────────────────────────────────────────────────────────────────────
// #rsl-pg: a bar (Back, Results) and #rsl-page holding one post (S._rsb: its whole race as a board, or its text and
// places). Since the Results section (2026-12-08) the list of posts is the Results tab's Races part, so Back closes the
// page onto whatever opened it: Races, My results, the Community card, a past booking's See results, the announcement.
function _rsfFull() {
  let el = document.getElementById('rsl-pg');
  if (!el) {
    el = document.createElement('div'); el.id = 'rsl-pg'; el.className = 'rsl-pg';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'rsl-pg-t');
    el.innerHTML = `<div class="rsl-pg-bar"><div class="rsl-pg-w"><button type="button" class="btn-secondary rsl-pg-x" data-on-click="${_on('_rsfBack')}">${_rsfIc('back', 16, 1)} ${esc(_rsfT('back'))}</button>
      <h1 id="rsl-pg-t" class="rsl-pg-t">${esc(_rsfT('title'))}</h1></div></div>
      <div class="rsl-pg-in" tabindex="-1"><div id="rsl-page" class="rsl-page rsl-pg-w"></div></div>`;
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); _rsfBack(); } });
    S._rsfFrom = document.activeElement;
    document.body.appendChild(el); document.body.classList.add('rsl-on');
    try { el.querySelector('.rsl-pg-in').focus({ preventScroll: true }); } catch (_) {}
  }
  return document.getElementById('rsl-page');
}
function _rsfTop() { const h = document.querySelector('#rsl-pg .rsl-pg-in'); if (h) h.scrollTop = 0; }
function _rsfBack() { _rsfFullClose(); } // the page holds one post since the Results section (2026-12-08): Back closes it onto the list it came from
function _rsfFullClose() {
  S._rsb = null;
  const el = document.getElementById('rsl-pg'); if (!el) return;
  el.remove(); document.body.classList.remove('rsl-on');
  const f = _rsfDep().left; if (f) try { f(); } catch (_) {}
  const from = S._rsfFrom; S._rsfFrom = null; try { if (from && from.isConnected) from.focus(); } catch (_) {}
}
// One post on the page (S._rsb); without one, the list of every post is Results › Races (2026-12-08).
function _rsfPage() {
  if (!S._rsb) { _rsfFullClose(); const f = _rsfDep().races; if (f) f(); return; }
  _rsbPage(_rsfFull());
}
// ── Results › Races (the Results section, 2026-12-08, migration 20261208160000) ──────────────────────────────────────
// The Results tab's first part (the app's renderRsec): every post the account may read, newest first (results_list), a
// "Your result" tag where the account ran (`mine`), and a search by title or event (both languages, accents off). A post
// opens the board over the whole screen as before; Back closes it onto this list. Signed-in accounts only: results_list
// answers {ok:false, error:'signin'} otherwise, said with a Sign in button. S._rslL: {id, at, items | signin}.
function _rsfSignIn() { const f = _rsfDep().signin; if (f) try { f(); } catch (_) {} }
function _rsfSignHtml() { return `<div class="rsl-note rsr-sign" role="status"><p>${esc(_rsfT('signin'))}</p><button type="button" class="btn-primary" data-on-click="${_on('_rsfSignIn')}">${esc(_rsfT('signBtn'))}</button></div>`; }
function _rsfRaces(host) {
  S._rsrHost = host || null; S._rsrErr = false;
  const c = _rsfCust(), L = c && S._rslL && S._rslL.id === c.id ? S._rslL : null;
  // the search (words, tab, finishers found, menus) belongs to the account that typed it: another account starts clean
  const who = c ? c.id : null;
  if (S._rsrWho !== who) { if (S._rsrS) clearTimeout(S._rsrS.timer); S._rsrWho = who; S._rsrQ = ''; S._rsrTab = null; S._rsrS = null; S._rsrF = null; }
  _rsrPaint();
  if (c && !(L && L.items && Date.now() - L.at < RSR_FRESH)) _rsrLoad();
}
// The list is read again after five minutes (posts change rarely; each read carries every post's thumbnail).
const RSR_FRESH = 5 * 6e4;
async function _rsrLoad() {
  const c = _rsfCust(); if (!c || S._rslLBusy) return;
  S._rslLBusy = true;
  let r; try { r = await sb.rpc('results_list', { ..._rsfTok(), p_limit: 300 }); } catch (e) { r = { error: e }; }
  S._rslLBusy = false;
  const now = _rsfCust(); if (!now || now.id !== c.id) { if (now) _rsrLoad(); else _rsrPaint(); return; } // another account signed in meanwhile: read its own
  const d = r && !r.error ? r.data : null;
  if (d && d.ok) S._rslL = { id: c.id, at: Date.now(), items: Array.isArray(d.items) ? d.items.filter((x) => x && x.id != null) : [] };
  else if (d && d.error === 'signin') S._rslL = { id: c.id, at: Date.now(), signin: true };
  else S._rsrErr = true;
  _rsrPaint();
}
function _rsrReload() { S._rsrErr = false; _rsrPaint(); _rsrLoad(); }
// The rework (2026-12-10, the owner's picks c1b, c2b, c3b, c6a; migration 20261210220000): compact rows under year
// headings (the event's date, newest first; a post without one last), a Favourites group on top (a star on each row:
// result_fav), four menus above the list (Sport, Year, Organiser, City: the values the posts carry, each with All; they
// combine) and the master search: from two letters (or a bib's digits) two tabs with no counts, Races (the posts by
// title, event, organiser, city or sport, both languages) and Finishers (results_search, once the typing rests; a stale
// answer is dropped), a finisher opening the board on their row. A database before the migration hands posts with no
// `fav`: no star and no Finishers tab then (the search stays the list's own), and a menu no post has a value for is not
// drawn. S._rsrF: the menus' picks; S._rsrTab: 'races' | 'fin'; S._rsrS: the finishers' search {q, seq, rows, more, busy, bad, signin}.
const RSR_SPORTS = { triathlon: 'spTri', duathlon: 'spDua', aquathlon: 'spAqua', running: 'spRun', cycling: 'spCyc', swimming: 'spSwim', fitness: 'spFit', other: 'spOther' };
// The sports' own drawings (no emoji): three rings, two rings, a ring over water, a shoe, a bicycle, a swimmer, a dumbbell, a medal.
const RSR_WAVE = 'c1.7 0 1.7 1.2 3.3 1.2S7 {y} 8.7 {y}s1.6 1.2 3.3 1.2 1.7-1.2 3.3-1.2 1.7 1.2 3.4 1.2S20.3 {y} 22 {y}';
const RSR_IC = {
  triathlon: '<circle cx="12" cy="7.5" r="3.5"/><circle cx="7" cy="15.5" r="3.5"/><circle cx="17" cy="15.5" r="3.5"/>',
  duathlon: '<circle cx="8" cy="12" r="4.5"/><circle cx="16" cy="12" r="4.5"/>',
  aquathlon: `<circle cx="12" cy="8" r="4"/><path d="M2 18${RSR_WAVE.replace(/\{y\}/g, '18')}"/>`,
  running: '<path d="M3 17.5h18V16c0-1.4-1-2.3-2.6-2.6l-4-.9L11 7 8.5 8.5 7 7 3 9.5z"/><path d="M3 14.5h6"/>',
  cycling: '<circle cx="6" cy="16" r="4"/><circle cx="18" cy="16" r="4"/><path d="M6 16l4-8h5l3 8M10 8l4 8M9 5.5h3"/>',
  swimming: `<circle cx="16.5" cy="7.5" r="2"/><path d="M3.5 13l5-3 4 3"/><path d="M2 17${RSR_WAVE.replace(/\{y\}/g, '17')}"/>`,
  fitness: '<path d="M3 9.5v5M6.5 6.5v11M17.5 6.5v11M21 9.5v5M6.5 12h11"/>',
  other: '<circle cx="12" cy="15" r="5"/><path d="M9.2 10.8 6 3h4l2 5 2-5h4l-3.2 7.8"/>',
};
function _rsrSportIc(k, px) { return `<svg aria-hidden="true" class="cu-ic" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${RSR_IC[k] || RSR_IC.other}</svg>`; }
function _rsrStarIc(px) { return `<svg aria-hidden="true" class="cu-ic" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>`; }
function _rsrSport(x) { const k = String((x && x.sport) || ''); return RSR_SPORTS[k] ? k : ''; }
function _rsrThumb(x) { const u = String((x && x.thumb) || ''); return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : ''; }
function _rsrYear(x) { const s = String((x && x.date) || ''); return /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 4) : ''; }
function _rsrOrg(x) { return _rsbS(x && x.organiser, 80) || _rsbS(x && x.organiser_ar, 80); }
function _rsrCity(x) { return _rsbS(x && x.city, 60) || _rsbS(x && x.city_ar, 60); }
function _rsrL() { const c = _rsfCust(), L = c && S._rslL && S._rslL.id === c.id ? S._rslL : null; return L && L.items ? L : null; }
// The database of the rework says `fav` on every post; before it, neither the star nor the finishers' search is offered.
function _rsrNew(L) { return !!L && L.items.some((x) => 'fav' in x); }
function _rsrCanFav(L) { return _rsrNew(L) && !S._rsrNoFav; }
function _rsrCanFind(L) { return _rsrNew(L) && !S._rsrNoFind; }
function _rsrPaint() {
  const host = S._rsrHost; if (!host || !host.isConnected) return;
  const c = _rsfCust(), L = c && S._rslL && S._rslL.id === c.id ? S._rslL : null;
  if (!c || (L && L.signin)) { host.innerHTML = _rsfSignHtml(); return; }
  if (!L || !L.items) {
    if (S._rsrErr) { host.innerHTML = `<div class="rsl-note" role="alert">${esc(_rsfT('errLoad'))} <button type="button" class="btn-secondary rsl-retry" data-on-click="${_on('_rsrReload')}">${esc(_rsfT('retry'))}</button></div>`; return; }
    const sk = _rsfDep().skel; host.innerHTML = sk ? sk() : ''; return;
  }
  if (!L.items.length) { host.innerHTML = _rsfNone('empty', 'trophy'); return; }
  const a = document.activeElement, foc = a && a.id === 'rsr-q', ph = _rsfT(_rsrCanFind(L) ? 'searchAll' : 'searchR');
  host.innerHTML = `<div class="rsr"><div class="rsr-find">${_rsbIcS(18)}<input id="rsr-q" type="search" autocomplete="off" maxlength="60" aria-label="${esc(ph)}" placeholder="${esc(ph)}" value="${esc(S._rsrQ || '')}" data-on-input="${_on('_rsrQ', _P('value'))}"></div>
    ${_rsrMenusHtml(L.items)}<div id="rsr-list">${_rsrListHtml(L.items)}</div></div>`;
  if (foc) { const f = document.getElementById('rsr-q'); if (f) try { f.focus({ preventScroll: true }); } catch (_) {} }
}
// The list alone is drawn again (the search box and the menus keep what is typed and picked).
function _rsrRelist() { const L = _rsrL(), el = document.getElementById('rsr-list'); if (el && L) el.innerHTML = _rsrListHtml(L.items); }
function _rsrQ(v) { S._rsrQ = String(v || '').slice(0, 60); _rsrRelist(); }
// The four menus: [key, its name, [value, as said]]. A pick no post carries any more is dropped.
function _rsrMenus(items) {
  const F = S._rsrF || (S._rsrF = { sport: '', year: '', org: '', city: '' });
  const said = (f, en, ar) => [...new Set(items.map(f).filter(Boolean))].map((v) => [v, _rsfPick(items.find((x) => f(x) === v), en, ar) || v]).sort((a, b) => a[1].localeCompare(b[1], S.lang || 'en'));
  const M = [['sport', _rsfT('sport'), Object.keys(RSR_SPORTS).filter((k) => items.some((x) => x.sport === k)).map((k) => [k, _rsfT(RSR_SPORTS[k])])],
    ['year', _rsfT('year'), [...new Set(items.map(_rsrYear).filter(Boolean))].sort().reverse().map((y) => [y, y])],
    ['org', _rsfT('organiser'), said(_rsrOrg, 'organiser', 'organiser_ar')], ['city', _rsfT('city'), said(_rsrCity, 'city', 'city_ar')]];
  for (const m of M) if (F[m[0]] && !m[2].some((o) => o[0] === F[m[0]])) F[m[0]] = '';
  return M;
}
function _rsrMenusHtml(items) {
  const F = S._rsrF || {}, M = _rsrMenus(items).filter((m) => m[2].length);
  return M.length ? `<div class="rsr-menus">${M.map((m) => `<label class="rsr-sel"><span>${esc(m[1])}</span><select id="rsr-m-${m[0]}" aria-label="${esc(m[1])}" data-on-change="${_on('_rsrSetF', m[0], _P('value'))}">
    <option value="">${esc(_rsfT('everyone'))}</option>${m[2].map((o) => `<option value="${esc(o[0])}"${(S._rsrF || F)[m[0]] === o[0] ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`).join('')}</div>` : '';
}
function _rsrSetF(k, v) { if (!S._rsrF || !(k in S._rsrF)) return; S._rsrF[k] = String(v || ''); _rsrRelist(); }
function _rsrPass(x) { const F = S._rsrF || {}; return (!F.sport || x.sport === F.sport) && (!F.year || _rsrYear(x) === F.year) && (!F.org || _rsrOrg(x) === F.org) && (!F.city || _rsrCity(x) === F.city); }
// What the search reads of a post: its title, event, organiser, city and sport, in both languages.
function _rsrHay(x) { const sp = RSR_SPORTS[_rsrSport(x)]; return ' ' + _rsbFold([x.title, x.title_ar, x.event, x.event_ar, x.organiser, x.organiser_ar, x.city, x.city_ar, sp ? RSF_T[sp][0] : '', sp ? RSF_T[sp][1] : '', sp ? _rsfT(sp) : ''].filter(Boolean).join(' ')); }
function _rsrTabSet(k) { S._rsrTab = k === 'fin' ? 'fin' : 'races'; _rsrRelist(); const b = document.querySelector('#rsr-list .rsr-tab[aria-selected="true"]'); if (b) try { b.focus({ preventScroll: true }); } catch (_) {} }
function _rsrListHtml(items) {
  const L = { items }, q = _rsbFold(S._rsrQ || ''), ws = q ? q.split(' ') : [];
  const find = _rsrCanFind(L) && (q.length >= 2 || /^\d+$/.test(q)), part = find && S._rsrTab === 'fin' ? 'fin' : 'races';
  const tb = (k, w) => `<button type="button" role="tab" class="rsr-tab" data-k="${k}" aria-selected="${k === part}" data-on-click="${_on('_rsrTabSet', k)}">${esc(_rsfT(w))}</button>`;
  const tabs = find ? `<div class="rsr-tabs" role="tablist">${tb('races', 'tRaces')}${tb('fin', 'tFin')}</div>` : ''; // no counts: customers never see how many
  const pass = items.filter(_rsrPass);
  if (part === 'fin') return tabs + _rsrFinHtml(pass.length === items.length ? null : new Set(pass.map((x) => Number(x.id))));
  const list = (ws.length ? pass.filter((x) => { const h = _rsrHay(x); return ws.every((w) => h.includes(' ' + w) || h.includes(w)); }) : pass)
    .map((x, n) => ({ x, n })).sort((a, b) => String(b.x.date || '').slice(0, 10).localeCompare(String(a.x.date || '').slice(0, 10)) || a.n - b.n).map((o) => o.x);
  if (!list.length) return `${tabs}<div role="status">${_rsfNone('noRace', 'search')}</div>`;
  const star = _rsrCanFav(L), favs = star ? list.filter((x) => x.fav === true) : [], groups = [];
  if (favs.length) groups.push({ h: _rsfT('favs'), cls: ' rsr-favs', rows: favs });
  for (const x of list) {
    if (favs.includes(x)) continue;
    const y = _rsrYear(x), g = groups.find((o) => o.y === (y || '-'));
    if (g) g.rows.push(x); else groups.push({ y: y || '-', h: y || _rsfT('spOther'), cls: '', rows: [x] });
  }
  const last = groups.findIndex((g) => g.y === '-'); if (last >= 0) groups.push(groups.splice(last, 1)[0]); // no date: last
  return tabs + groups.map((g) => `<section class="rsr-grp${g.cls}"><h2 class="rsr-h"><bdi>${esc(g.h)}</bdi></h2><ul class="rsl-list rsr-rows">${g.rows.map((x) => _rsrRowHtml(x, star)).join('')}</ul></section>`).join('');
}
// A row: the thumb (the sport's drawing when there is none), the title, "Sport · City · date" (the event when the post
// names neither), Yours, the star, the chevron. The row's button covers the row; the star sits over it.
function _rsrRowHtml(x, star) {
  const ti = _rsfPick(x, 'title', 'title_ar'), sp = _rsrSport(x), th = _rsrThumb(x), city = _rsfPick(x, 'city', 'city_ar'), dt = _rsfDate(x.date);
  const bits = [sp ? esc(_rsfT(RSR_SPORTS[sp])) : '', city ? `<bdi>${esc(city)}</bdi>` : ''].filter(Boolean);
  if (!bits.length) { const ev = _rsfPick(x, 'event', 'event_ar'); if (ev) bits.push(`<bdi>${esc(ev)}</bdi>`); }
  if (dt) bits.push(`<bdi>${esc(dt)}</bdi>`);
  return `<li class="rsr-li${x.mine ? ' rsr-mine' : ''}"><button type="button" class="rsl-item rsr-item" data-on-click="${_on('_rsfOpenId', String(x.id))}">
      <span class="rsr-th${th ? '' : ' rsr-th-ic'}">${th ? `<img src="${esc(th)}" alt="" loading="lazy">` : _rsrSportIc(sp || 'other', 22)}</span>
      <span class="rsl-item-tx"><strong><bdi>${esc(ti)}</bdi></strong><span class="rsl-item-m">${bits.join(' · ')}</span></span>${x.mine ? `<span class="rsr-tag">${esc(_rsfT('yours'))}</span>` : ''}</button>
    ${star ? _rsrStarHtml(x.id, x.fav === true) : ''}<span class="rsr-go" aria-hidden="true">${_rsfIc('go', 16, 1)}</span></li>`;
}
function _rsrStarHtml(id, on) { return `<button type="button" class="rsr-star" data-id="${esc(String(id))}" aria-pressed="${on}" aria-label="${esc(_rsfT(on ? 'favDel' : 'favAdd'))}" title="${esc(_rsfT(on ? 'favDel' : 'favAdd'))}" data-on-click="${_on('_rsfFav', String(id))}">${_rsrStarIc(20)}</button>`; }
// The star: said at once, taken back when the database refuses (result_fav). The post's card in the list holds it; a post
// opened from elsewhere holds its own when result_get says `fav`.
function _rsfFavOf(id) {
  const L = _rsrL(), x = L && _rsrCanFav(L) ? L.items.find((y) => Number(y.id) === Number(id)) : null, it = S._rsb && S._rsb.id === Number(id) ? S._rsb.item : null;
  return x || (it && 'fav' in it && !S._rsrNoFav ? it : null);
}
async function _rsfFav(id) {
  const x = _rsfFavOf(id); if (!x || x._favBusy || !_rsfCust()) return;
  const on = x.fav !== true, a = document.activeElement, foc = a && a.classList && a.classList.contains('rsr-star') ? (a.closest('#rsb-fav') ? '#rsb-fav' : '#rsr-list') : '';
  const set = (v) => { x.fav = v; const it = S._rsb && S._rsb.id === Number(id) ? S._rsb.item : null; if (it && 'fav' in it) it.fav = v; };
  const paint = () => {
    _rsrRelist();
    const el = document.getElementById('rsb-fav'); if (el && S._rsb) el.innerHTML = _rsbFavHtml(S._rsb.id);
    if (foc) { const b = document.querySelector(`${foc} .rsr-star[data-id="${Number(id)}"]`); if (b) try { b.focus({ preventScroll: true }); } catch (_) {} }
  };
  set(on); x._favBusy = true; paint();
  let r; try { r = await sb.rpc('result_fav', { ..._rsfTok(), p_rid: Number(id), p_on: on }); } catch (e) { r = { error: e }; }
  x._favBusy = false;
  const d = r && !r.error ? r.data : null;
  if (d && d.ok) return;
  set(!on); // refused, or the line dropped: as it was
  const ab = _rsfDep().absent; if (r && r.error && ab && ab(r.error)) S._rsrNoFav = true; // a database before the migration: no star
  paint();
}
// The finishers the master search found (results_search), asked once the typing rests; `only`: the races the menus leave.
function _rsrFinHtml(only) {
  const q = _rsfDigits(S._rsrQ).trim(), st = S._rsrS || (S._rsrS = { seq: 0 });
  if (st.q !== q) _rsrFind(q);
  if (st.signin) return _rsfSignHtml();
  if (st.bad) return `<div class="rsl-note" role="alert">${esc(_rsfT('errLoad'))} <button type="button" class="btn-secondary rsl-retry" data-on-click="${_on('_rsrFindAgain')}">${esc(_rsfT('retry'))}</button></div>`;
  if (!st.rows) { const sk = _rsfDep().skel; return sk ? sk() : ''; }
  const rows = only ? st.rows.filter((r) => only.has(r.rid)) : st.rows, more = st.more ? `<p class="rsl-note rsr-more" role="status">${esc(_rsfT('typeMore'))}</p>` : '';
  if (!rows.length) return only && st.more ? more : `<div role="status">${_rsfNone('none', 'search')}</div>${more}`; // the menus cut the first answers away: more may be there
  return `<ul class="rsl-list rsr-fins">${rows.map((r) => `<li><button type="button" class="rsr-fin" data-on-click="${_on('_rsrFinGo', String(r.rid), r.row)}">
      <span class="rsl-item-tx"><strong><bdi>${esc(r.n)}</bdi></strong><span class="rsl-item-m"><bdi>${esc(r.title)}</bdi>${r.b ? ` · ${esc(_rsfT('bib'))} <bdi dir="ltr">${esc(r.b)}</bdi>` : ''}</span></span>
      <span class="rsb-time" dir="ltr">${esc(r.t)}</span>${_rsfIc('go', 16, 1)}</button></li>`).join('')}</ul>${more}`;
}
function _rsrFind(q) {
  const st = S._rsrS; clearTimeout(st.timer);
  st.q = q; st.rows = null; st.more = false; st.bad = false; st.signin = false; const n = ++st.seq;
  st.timer = setTimeout(async () => {
    let r; try { r = await sb.rpc('results_search', { ..._rsfTok(), p_q: q, p_limit: 40 }); } catch (e) { r = { error: e }; }
    if (S._rsrS !== st || st.seq !== n) return; // the words moved on: this answer is stale
    const d = r && !r.error ? r.data : null, ab = _rsfDep().absent;
    if (d && d.ok) {
      st.rows = (Array.isArray(d.rows) ? d.rows : []).filter((x) => x && x.rid != null && _rsbS(x.row, 40) && _rsbS(x.n)).slice(0, 100)
        .map((x) => ({ rid: Number(x.rid), row: _rsbS(x.row, 40), n: _rsbS(x.n), b: _rsbS(x.b, 12), t: _rsbS(x.t, 20), title: _rsfPick(x, 'title', 'title_ar') }));
      st.more = d.more === true;
    } else if (d && d.error === 'signin') st.signin = true;
    else if (r && r.error && ab && ab(r.error)) { S._rsrNoFind = true; S._rsrTab = 'races'; } // a database before the migration: the list's own search
    else st.bad = true;
    _rsrRelist();
  }, 300);
}
function _rsrFindAgain() { if (S._rsrS) S._rsrS.q = null; _rsrRelist(); }
function _rsrFinGo(rid, row) { _rsbGo(String(rid), null, { row: String(row || ''), how: S._rsecVia || 'menu' }); }
function _rsfOpenId(id) { _rsbGo(String(id), null, { how: S._rsecVia || 'menu' }); }

// ── One post as a page; the results board: a post's whole race (the user, 2026-12-06, on the KAUST Triathlon: "extract
// all results and show them ... even detailed results ... allow people to search by name and by bib number", then "include
// all the details you can in the results page ... legs timings and everything"; migration 20261206210000) ─────────────
// Groups and doubles (2026-12-07, Victory Lap's results, migration 20261207200000): a contest may name its group (`grp`,
// `grp_ar`: the race) and its short name inside it (`tab`, `tab_ar`: the division): when every contest has a group, the
// groups are pills above the tabs. A contest with `pair` is a doubles race: a row per athlete, partners sharing the place
// and the time, each row naming its partner (`w`) and the team (`tm`); such a contest ranks teams, and a team stands on
// each step. A row with no place and no time (DNF, DSQ in `t`) is listed last and is not a finisher.
// race_results.detail = {contests: [{k, name, name_ar, team, link, legs, cert, d, d_ar}], rows: [{id, x, k, b, n, ag, g,
// r, gr, ar, t, legs, ct, p, nat, an}]}: every finisher with bib, age group, places (overall / gender / age group) and each leg's [time,
// pace or speed, overall place, age-group place]. A contest's `legs` is the race's order (the database hands an object's
// keys back in its own); `cert` the organiser's certificate address with {x} for the row's `x`. The board (S._rsb): the
// post's text, the organiser's own page per contest, Your result (a row whose name is the account's), search by name or
// bib across every contest, a tab per contest, the contest in numbers (finishers, the fastest, the average, each leg's
// fastest), gender / age-group filters, sort by finish or a leg, a podium and a row per finisher: on a wide screen with
// every leg's time and the gap in columns, and opening on the places, the gaps, the legs against the field's average,
// the strongest leg, the certificate and the organiser's page. Only the list redraws as the search is typed.
// A run's own details (the user, 2026-12-07, on the Def'e 5K: "extract all possible results and details and info you
// can"; migration 20261207210000): a row's `ct` (chip time; `t` is then the gun time the organiser ranks by), `p` (the
// pace as the organiser words it), `nat` (the country's two letters; its name comes from the browser in the page's
// language) and `an` (how many are in the age group, for a race that names no groups); a contest's `at` is the gun's
// time of day, from which a row's start and finish clock are worked out. They add: a Chip time and a Pace column, a
// sort by chip time, a nationality filter, a Nationalities number, and the facts of an opened row.
// A lap race (2026-12-08, the 3rd Open cycling race at Jeddah Corniche Circuit, raceresult 395519; migration
// 20261208210000): a row's `lc` (how many laps it rode; a rider who did not complete them is a DNF in `t` with the laps
// done) and a contest's `lc` (the race's laps; `lp` is a leg's lap times, the S3F aquathlon's). They add a Laps column, "5 of 7" in an opened row and a lapped rider after one with more laps.
// Times may carry hundredths (59:07.55): read, sorted and the gaps said to the hundredth.
const RSB_LEG_T = { swim: 'swim', t1: 't1', bike: 'bike', t2: 't2', run: 'run' };
const RSB_LEG_ORDER = ['swim', 't1', 'bike', 't2', 'run'];
function _rsbLegAt(k) { const i = RSB_LEG_ORDER.indexOf(String(k).toLowerCase()); return i < 0 ? RSB_LEG_ORDER.length : i; }
function _rsbLegName(k) { return RSB_LEG_T[k] ? _rsfT(RSB_LEG_T[k]) : /^s[1-8]$/.test(k) ? _rsfT('split').replace('{n}', k.slice(1)) : /^km\d+(\.\d+)?$/.test(k) ? _rsfT('kmAt').replace('{n}', k.slice(2)) : k; }
// A leg's colour: swim, bike, run and s1..s8 by their name, a kilometre mark by its turn in the race.
function _rsbLegCls(k, c) { if (!/^km/.test(k)) return 'rsb-l-' + k; const i = c && c.legs ? c.legs.indexOf(k) : -1; return 'rsb-l-s' + (((i < 0 ? 0 : i) % 8) + 1); }
function _rsbIcS(px) { return `<svg aria-hidden="true" class="cu-ic" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`; }
function _rsbIcF(px) { return `<svg aria-hidden="true" class="cu-ic" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>`; }
function _rsbOk(d) { return !!(d && typeof d === 'object' && Array.isArray(d.rows) && Array.isArray(d.contests) && d.contests.length); }
const _rsbS = (v, n) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '').slice(0, n || 120);
const _rsbN = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : null);
// The detail as drawn: every field checked, rows without a contest or a name dropped, each contest in numbers (stats).
function _rsbRead(d) {
  const contests = d.contests.filter((c) => c && typeof c === 'object' && _rsbS(c.k, 20)).slice(0, 20).map((c) => ({
    k: _rsbS(c.k, 20), name: _rsbS(c.name) || _rsbS(c.k, 20), name_ar: _rsbS(c.name_ar), team: c.team === true, link: _rsfLink(c.link),
    grp: _rsbS(c.grp, 80), grp_ar: _rsbS(c.grp_ar, 80), tab: _rsbS(c.tab, 80), tab_ar: _rsbS(c.tab_ar, 80), pair: c.pair === true && c.team !== true,
    cert: _rsfLink(_rsbS(c.cert, 500)), lc: _rsbN(c.lc), at: /^\d{1,2}:\d\d(:\d\d)?$/.test(_rsbS(c.at, 8)) ? _rsbS(c.at, 8) : '', legs: (Array.isArray(c.legs) ? c.legs : []).map((x) => _rsbS(x, 20).toLowerCase()).filter(Boolean).slice(0, 8),
    lpm: _rsbLpm(c.lpm) }));
  const byK = new Map(contests.map((c) => [c.k, c]));
  // the races in groups (Victory Lap: a race, then its divisions): only when every contest names its group and there are two
  const grps = contests.every((c) => c.grp) ? [...new Set(contests.map((c) => c.grp))] : [];
  if (grps.length < 2) grps.length = 0;
  // the race's order: the contest's own when it names one, else swim, bike, run and the rest as they came
  const at = (c, k) => { const i = c.legs.indexOf(k); return i >= 0 ? i : 100 + _rsbLegAt(k); };
  const big = typeof d.big === 'number';
  const rows = d.rows.filter((r) => r && typeof r === 'object' && byK.has(_rsbS(r.k, 20)) && _rsbS(r.n)).slice(0, 3000).map((r, i) => _rsbRow(r, i, byK));
  if (big) return { contests, rows, stats: _rsbBigStats(d.stats, contests), grps, big: true, ids: new Map(rows.map((r) => [r.id, r])) };
  const stats = {};
  for (const c of contests) {
    const R = rows.filter((r) => r.k === c.k), fin = R.map((r) => _rsbSec(r.t)).filter(Number.isFinite);
    const legKs = [...new Set(R.flatMap((r) => r.legs.map((L) => L.k)))].sort((x, y) => at(c, x) - at(c, y));
    // who finished: a place or a time (a DNF or DSQ row has neither); partners of a doubles race count once, as their team
    const done = R.filter((r) => r.r || Number.isFinite(_rsbSec(r.t)));
    const st = { n: c.pair ? new Set(done.map((r) => r.tm || 'r' + r.i)).size : done.length, g: {}, ag: {}, nat: {}, ct: R.some((r) => Number.isFinite(_rsbSec(r.ct))), gt: R.some((r) => Number.isFinite(_rsbSec(r.gt))), p: R.some((r) => r.p), b: R.some((r) => r.b), lc: R.some((r) => r.lc), tm: R.some((r) => r.tm || r.cl), dnf: done.length > 0 && done.length < R.length, legKs, legs: {}, win: null, avg: fin.length ? Math.round(fin.reduce((a, x) => a + x, 0) / fin.length) : null };
    for (const r of done) {
      const s = _rsbSec(r.t);
      if (Number.isFinite(s) && (!st.win || s < _rsbSec(st.win.t))) st.win = r;
      if (r.g) st.g[r.g] = (st.g[r.g] || 0) + 1;
      if (r.nat) st.nat[r.nat] = (st.nat[r.nat] || 0) + 1;
      if (r.ag) { const a = st.ag[r.ag] || (st.ag[r.ag] = { n: 0, win: Infinity }); a.n++; if (s < a.win) a.win = s; }
    }
    for (const k of legKs) {
      const xs = R.map((r) => ({ r, L: r.legs.find((y) => y.k === k) })).filter((x) => x.L && Number.isFinite(_rsbSec(x.L.t)));
      if (xs.length) st.legs[k] = { n: xs.length, best: xs.reduce((a, x) => (_rsbSec(x.L.t) < _rsbSec(a.L.t) ? x : a)), avg: Math.round(xs.reduce((a, x) => a + _rsbSec(x.L.t), 0) / xs.length) };
    }
    // each lap's times across the field (a leg's laps), for a lap's place
    st.laps = {};
    for (const r of R) for (const k of Object.keys(r.lp)) {
      const A = st.laps[k] || (st.laps[k] = []);
      r.lp[k].forEach((t, j) => { const s = _rsbSec(t); if (Number.isFinite(s)) (A[j] || (A[j] = [])).push(s); });
    }
    stats[c.k] = st;
  }
  return { contests, rows, stats, grps };
}
// One row as drawn (i: its index in the board's rows). A leg: [time, pace, place, age-group place, the time at its end].
function _rsbRow(r, i, byK) {
  const at = (c, k) => { const n = c.legs.indexOf(k); return n >= 0 ? n : 100 + _rsbLegAt(k); };
  const c = byK.get(_rsbS(r.k, 20)), legs = [];
  if (r.legs && typeof r.legs === 'object') for (const lk of Object.keys(r.legs).slice(0, 16)) {
    const L = Array.isArray(r.legs[lk]) ? r.legs[lk] : [], k = _rsbS(lk, 20).toLowerCase();
    if (k) legs.push({ k, t: _rsbS(L[0], 20), pace: _rsbS(L[1], 30), r: _rsbN(L[2]), ar: _rsbN(L[3]), cum: _rsbS(L[4], 20) });
  }
  legs.sort((x, y) => at(c, x.k) - at(c, y.k));
  const g = _rsbS(r.g, 2).toUpperCase(), clk = (v) => (/^\d{1,2}:\d\d(:\d\d)?$/.test(_rsbS(v, 8)) ? _rsbS(v, 8) : '');
  return { i, id: _rsbS(r.id, 40), x: _rsbS(r.x, 40), k: c.k, b: _rsbS(r.b, 12), n: _rsbS(r.n), ag: _rsbS(r.ag, 30), g: g === 'F' || g === 'M' ? g : '',
    r: _rsbN(r.r), gr: _rsbN(r.gr), ar: _rsbN(r.ar), t: _rsbS(r.t, 20), legs, f: _rsbFold(_rsbS(r.n)), w: c.team ? '' : _rsbS(r.w), tm: c.team ? '' : _rsbS(r.tm, 40), // the partner and the team: a doubles race (pair), or a race of pairs who are timed and placed one by one (Hybrid One Bahar)
    ct: _rsbS(r.ct, 20), p: _rsbS(r.p, 30), nat: /^[A-Za-z]{2}$/.test(_rsbS(r.nat, 2)) && _rsbS(r.nat, 2).toUpperCase() !== 'IL' ? _rsbS(r.nat, 2).toUpperCase() : '', an: _rsbN(r.an),
    gt: _rsbS(r.gt, 20), // gt: the gun time of a race the organiser ranks by its chip time (`t` is then the chip time; 10K-JED)
    sp: _rsbS(r.sp, 20), h1: _rsbS(r.h1, 20), h2: _rsbS(r.h2, 20), st: clk(r.st), ft: clk(r.ft), // a big run: speed, the halves, the clock at the start and the finish
    lc: _rsbN(r.lc), lp: _rsbLp(r.lp), cl: _rsbS(r.cl, 60) }; // cl: the club, read by the team or club filter // lc: a lap race's laps ridden (2026-12-08, the 3rd Open cycling race); lp: a leg's lap times (the S3F U20 Series Jeddah 2)
}
// A big race's numbers come counted by the database (the rows are not here to count): the same shape, every value checked.
function _rsbBigStats(S0, contests) {
  const out = {}, o = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), num = (m) => { const x = {}; for (const k of Object.keys(o(m)).slice(0, 400)) { const n = _rsbN(o(m)[k]); if (n) x[_rsbS(k, 30)] = n; } return x; };
  for (const c of contests) {
    const s = o(o(S0)[c.k]), legs = {}, legKs = (Array.isArray(s.legKs) ? s.legKs : []).map((k) => _rsbS(k, 20).toLowerCase()).filter(Boolean).slice(0, 16), ag = {};
    for (const k of Object.keys(o(s.ag)).slice(0, 60)) { const a = o(o(s.ag)[k]), n = _rsbN(a.n); if (n) ag[_rsbS(k, 30)] = { n, win: _rsbN(a.win) || Infinity }; }
    for (const k of legKs) { const L = o(o(s.legs)[k]), n = _rsbN(L.n); if (n) legs[k] = { n, avg: _rsbN(L.avg) || 0, best: { L: { t: _rsbS(L.t, 20) }, r: { n: _rsbS(L.by) } } }; }
    const nat = num(s.nat); delete nat.IL;
    out[c.k] = { n: _rsbN(s.n) || 0, g: num(s.g), ag, nat, ct: s.ct === true, gt: s.gt === true, p: s.p === true, b: s.b === true, tm: false, dnf: true, legKs, legs, // tm: learnt from the rows as they come (_rsbAdd)
      win: _rsbS(o(s.win).t, 20) ? { t: _rsbS(o(s.win).t, 20), n: _rsbS(o(s.win).n), w: '' } : null, avg: _rsbN(s.avg) };
  }
  return out;
}
// A leg's laps (2026-12-08): a row's lp {leg: [lap time, ...]} and a contest's lpm {leg: metres a lap}, read as the rest.
function _rsbLp(v) {
  const o = {}; if (!v || typeof v !== 'object' || Array.isArray(v)) return o;
  for (const k of Object.keys(v).slice(0, 8)) { const a = Array.isArray(v[k]) ? v[k].slice(0, 30).map((t) => _rsbS(t, 20)) : []; if (a.some((t) => Number.isFinite(_rsbSec(t)))) o[_rsbS(k, 20).toLowerCase()] = a; }
  return o;
}
function _rsbLpm(v) {
  const o = {}; if (!v || typeof v !== 'object' || Array.isArray(v)) return o;
  for (const k of Object.keys(v).slice(0, 8)) { const m = Number(v[k]); if (Number.isFinite(m) && m >= 10 && m <= 100000) o[_rsbS(k, 20).toLowerCase()] = Math.round(m); }
  return o;
}
// The laps of one leg, opened: each lap's time, pace (when the race says a lap's length), a bar (longer is faster), the
// place on that lap across the race, and the fastest lap.
function _rsbLapsHtml(r, c, k) {
  const L = r.lp[k]; if (!L || !L.length) return '';
  const st = S._rsb.d.stats[r.k], F = (st.laps && st.laps[k]) || [], m = c.lpm[k] || 0;
  const secs = L.map(_rsbSec), ok = secs.filter(Number.isFinite), min = ok.length ? Math.min(...ok) : 0;
  const fast = ok.length > 1 && secs.filter((s) => s === min).length === 1 ? secs.indexOf(min) : -1;
  const num = (n) => `<bdi dir="ltr">${esc(String(n))}</bdi>`, dist = m ? esc(_rsfT(m >= 1000 ? 'kmAt' : 'mAt')).replace('{n}', num(m >= 1000 ? +(m / 1000).toFixed(2) : m)) : '';
  const li = (t, j) => {
    const s = secs[j]; if (!Number.isFinite(s)) return '';
    const pace = m ? esc(_rsfT('paceKm')).replace('{t}', num(_rsbHms(Math.round((s * 1000) / m)))) : '';
    const pl = F[j] && F[j].length > 1 ? 1 + F[j].filter((x) => x < s).length : 0;
    return `<li class="rsb-lap"><span class="rsb-lap-n">${esc(_rsfT('lapN').replace('{n}', String(j + 1)))}${j === fast ? `<em class="rsb-best">${esc(_rsfT('fastLap'))}</em>` : ''}</span>
      <span class="rsb-lap-b" aria-hidden="true"><i class="${esc(_rsbLegCls(k, c))}" data-cssv="${_cssv({ '--rsb-w': String(min && s ? Math.round((min / s) * 100) / 100 : 0) })}"></i></span>
      <span class="rsb-leg-p">${pace}</span><span class="rsb-leg-t" dir="ltr">${esc(t)}</span>${pl ? `<span class="rsb-leg-r">${esc(_rsfT('overall'))} <bdi dir="ltr">${pl}</bdi></span>` : ''}</li>`;
  };
  return `<div class="rsb-laps-w"><p class="rsb-laps-h">${esc(_rsfT('laps'))}${dist ? ` · <bdi dir="ltr">${L.length}</bdi> × ${dist}` : ''}</p><ol class="rsb-laps">${L.map(li).join('')}</ol></div>`;
}
// Seconds from h:mm:ss / mm:ss (Infinity when there is no time, so it sorts last).
function _rsbSec(t) { const p = String(t || '').split(':'); if (!p[0] || p.some((x, i) => !(i === p.length - 1 ? /^\d{1,3}(\.\d{1,3})?$/ : /^\d{1,3}$/).test(x))) return Infinity; return p.reduce((a, x) => a * 60 + Number(x), 0); }
// h:mm:ss or m:ss, with hundredths when the time has them (a cycling race's 59:07.55)
function _rsbHms(s) { const c = Math.round(s * 100), w = Math.floor(c / 100), f = c % 100, h = Math.floor(w / 3600), m = Math.floor((w % 3600) / 60), z = (n) => String(n).padStart(2, '0'), x = z(w % 60) + (f ? '.' + z(f) : ''); return h ? `${h}:${z(m)}:${x}` : `${m}:${x}`; }
function _rsbGap(a, b) { return Number.isFinite(a) && Number.isFinite(b) ? (a > b ? '+' + _rsbHms(a - b) : '–') : ''; }
// Arabic-Indic, Persian, Devanagari and Bengali digits as 0-9 (a bib typed on such a keyboard; the bibs are kept in 0-9).
function _rsfDigits(s) { return String(s || '').replace(/[\u0660-\u0669\u06F0-\u06F9\u0966-\u096F\u09E6-\u09EF]/g, (ch) => { const c = ch.charCodeAt(0); return String(c - (c >= 0x09E6 ? 0x09E6 : c >= 0x0966 ? 0x0966 : c >= 0x06F0 ? 0x06F0 : 0x0660)); }); }
// Lower case, marks off, letters and digits only, one space between words.
function _rsbFold(s) { return _rsfDigits(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
// A row is the rider's own when its words are the account name's words (any order).
function _rsbMine(B) {
  const c = S.loggedIn, nm = _rsbFold(c && c.name); if (!nm) return [];
  const want = nm.split(' ').sort().join(' ');
  return B.rows.filter((r) => r.f.split(' ').sort().join(' ') === want);
}
function _rsbHit(r, q) {
  if (/^\d+$/.test(q) && r.b === q) return true; // as the database searches (the master search, a big race): the bib whole, a word anywhere in the name
  return q.split(' ').every((w) => r.f.includes(w));
}
function _rsbCName(c) { return (S.lang === 'ar' && c.name_ar) || c.name; }
// In groups, a tab says the contest's short name (its division) and the pill above says its group (the race).
function _rsbCTab(c, d) { return d.grps.length ? (S.lang === 'ar' && c.tab_ar) || c.tab || _rsbCName(c) : _rsbCName(c); }
function _rsbGName(c) { return (S.lang === 'ar' && c.grp_ar) || c.grp; }
function _rsbTabsHtml(B) {
  const d = B.d, cur = d.contests.find((c) => c.k === B.k) || d.contests[0];
  const tab = (c) => `<button type="button" role="tab" class="rsb-tab" data-k="${esc(c.k)}" aria-selected="${c.k === B.k}" data-on-click="${_on('_rsbTab', c.k)}"><bdi>${esc(_rsbCTab(c, d))}</bdi></button>`;
  if (!d.grps.length) return `<div class="rsb-tabs" role="tablist">${d.contests.map(tab).join('')}</div>`;
  return `<div class="rsb-pills rsb-grps" role="group">${d.grps.map((g, n) => { const c = d.contests.find((x) => x.grp === g); return `<button type="button" class="rsb-pill" aria-pressed="${cur.grp === g}" data-on-click="${_on('_rsbGrp', String(n))}"><bdi>${esc(_rsbGName(c))}</bdi></button>`; }).join('')}</div>
    <div class="rsb-tabs" role="tablist">${d.contests.filter((c) => c.grp === cur.grp).map(tab).join('')}</div>`;
}
// Another group: the same division there when it has one (its tab's words), else the group's first contest.
function _rsbGrp(n) {
  const B = S._rsb, d = B.d, g = d.grps[Number(n)], cur = d.contests.find((c) => c.k === B.k); if (!g || !cur || cur.grp === g) return;
  const to = d.contests.find((c) => c.grp === g && c.tab && c.tab === cur.tab) || d.contests.find((c) => c.grp === g);
  B.k = to.k; _rsbXOff(B); B.g = ''; B.ag = ''; B.nat = ''; B.sort = 'finish'; B.open = '';
  const host = document.getElementById('rsb-nav'); if (host) host.innerHTML = _rsbTabsHtml(B);
  _rsbList();
}
// A country's name in the page's language, from the browser (the two letters when it knows none).
let _rsbNatDn = null;
function _rsbNat(code) {
  const lang = S.lang || 'en';
  if (!_rsbNatDn || _rsbNatDn.lang !== lang) { let dn = null; try { dn = new Intl.DisplayNames([lang, 'en'], { type: 'region' }); } catch { dn = null; } _rsbNatDn = { lang, dn }; }
  let n = ''; try { n = _rsbNatDn.dn ? _rsbNatDn.dn.of(code) || '' : ''; } catch { n = ''; }
  return n || code;
}
// The time a row is sorted by, when the sort is not the finish: a leg's, or the chip time.
function _rsbSortT(r, k) { return k === 'ct' ? r.ct : k === 'gt' ? r.gt : (r.legs.find((L) => L.k === k) || {}).t || ''; }
// A clock time (the contest's `at`) moved on by so many seconds.
function _rsbClock(at, add) { const b = _rsbSec(at.split(':').length === 2 ? at + ':00' : at); if (!Number.isFinite(b) || !Number.isFinite(add) || add < 0) return ''; const s = Math.floor(b + add) % 86400, z = (n) => String(n).padStart(2, '0'); return `${Math.floor(s / 3600)}:${z(Math.floor((s % 3600) / 60))}:${z(s % 60)}`; }

// Open a post as a page. item: the whole post when the caller holds it (result_get's item, with its `detail` key).
function _rsbGo(id, item, o) {
  closeConfirm(); S._rslShow = null;
  S._rsb = { id: Number(id), item: item && typeof item === 'object' && 'detail' in item ? item : null, only: true, want: (o && o.row) || '', how: (o && o.how) || '', k: '', q: '', g: '', ag: '', nat: '', sort: 'finish', dir: 'asc', lim: RSB_PAGE, fOpen: false, open: '', tm: '', tmin: '', tmax: '', pmin: '', pmax: '', st: '', cmp: null };
  _rsfPage(); _rsfTop();
}
async function _rsbPage(host) {
  const B = S._rsb;
  if (B.item) { _rsbDraw(host); return; }
  const sk = _rsfDep().skel; host.innerHTML = sk ? sk() : '';
  if (B.busy) return; B.busy = true;
  let r; try { r = await sb.rpc('result_get', { p_rid: B.id, ..._rsfTok() }); } catch (e) { r = { error: e }; }
  B.busy = false;
  if (S._rsb !== B) return;
  const d = r && !r.error ? r.data : null, h = document.getElementById('rsl-page');
  if (d && d.ok && d.item) {
    B.item = d.item; if (h) _rsbDraw(h);
    // how riders reach a post, for the owner's count (2026-12-25): pop, dot, menu, link, ride, card or mine; never a pop-up's own opening
    if (B.how && _rsfCust()) Promise.resolve(sb.rpc('result_open', { ..._rsfTok(), p_rid: B.id, p_how: B.how })).then(() => {}, () => {});
    return;
  }
  if (h) h.innerHTML = d && d.error === 'signin' ? _rsfSignHtml() : d && (d.error === 'gone' || d.error === 'members') ? `<p class="rsl-note" role="alert">${esc(_rsfT('gone'))}</p>`
    : `<div class="rsl-note" role="alert">${esc(_rsfT('errLoad'))} <button type="button" class="btn-secondary rsl-retry" data-on-click="${_on('_rsbPostAgain')}">${esc(_rsfT('retry'))}</button></div>`;
}
function _rsbPostAgain() { const h = document.getElementById('rsl-page'); if (S._rsb && h) _rsbPage(h); }
function _rsbDraw(host) {
  const B = S._rsb, it = B.item;
  if (!_rsbOk(it.detail)) { host.innerHTML = `<article class="rsl-post">${_rsfPostHtml(it, true)}</article>`; return; } // no whole race: its text and places
  if (!B.d) B.d = _rsbRead(it.detail);
  if (!B.k || !B.d.contests.some((c) => c.k === B.k)) B.k = B.d.contests[0].k;
  const body = _rsfPick(it, 'body', 'body_ar');
  const links = B.d.contests.filter((c) => c.link);
  if (B.want) { const w = B.d.rows.find((r) => r.id === B.want); B.want = ''; if (w) { B.k = w.k; B.open = String(w.i); B.show = w.i; B.pin = w.i; } } // My results opened it on a row
  // the viewer's own rows: linked or asked for (result_get's `mine`), then rows of their name they may ask for
  const ML = _rsbLinks(), has = new Set(ML.map((m) => m.row));
  const mine = Array.isArray(it.mine) ? ML.map((m) => ({ r: B.d.rows.find((r) => r.id === m.row), m })).filter((x) => x.r)
    : _rsbMine(B.d).map((r) => ({ r, m: { row: r.id, legs: [], status: 'linked' } })); // the database before links: the rows of the account's name, as before
  if (B.d.big && _rsbCanAsk() && !B.asked) _rsbAskLoad(); // a big race: the rows of the account's name come from the database
  const ask = _rsbCanAsk() ? _rsbMine(B.d).filter((r) => r.id && !has.has(r.id) && !_rsbHasIn(r.k) && !(B.noAsk && B.noAsk.includes(r.id))) : [];
  const typing = document.activeElement && document.activeElement.id === 'rsb-q';
  host.innerHTML = `<header class="rsb-head">${_rsbTopHtml(it)}${body ? `<p class="rsl-body" dir="auto">${esc(body)}</p>` : ''}
      ${links.length || _rsfLink(it.link) ? `<div class="rsb-orig"><span class="rsb-orig-k">${_rsfIc('chain', 14)} ${esc(_rsfT('orig'))}</span>
        ${links.map((c) => `<a class="rsb-chip" href="${esc(c.link)}" target="_blank" rel="noopener noreferrer"><bdi>${esc(_rsbCName(c))}</bdi></a>`).join('')}
        ${!links.length ? `<a class="rsb-chip" href="${esc(_rsfLink(it.link))}" target="_blank" rel="noopener noreferrer">${esc(_rsfT('full'))}</a>` : ''}</div>` : ''}
    </header>
    ${mine.length ? `<section class="rsb-you" aria-label="${esc(_rsfT('you'))}"><span class="rsb-you-k">${_rsfIc('person', 16)} ${esc(_rsfT('you'))}</span>
      ${mine.slice(0, 6).map((x) => _rsbYouRow(x.r, x.m)).join('')}</section>` : ''}
    ${ask.length ? `<section class="rsb-you rsb-ask" aria-label="${esc(_rsfT('isYou'))}"><span class="rsb-you-k">${_rsfIc('help', 16)} ${esc(_rsfT('isYou'))}</span>
      ${ask.slice(0, 3).map((r) => _rsbYouRow(r, null)).join('')}</section>` : ''}
    <div id="rsb-nav">${_rsbTabsHtml(B)}</div>
    <div id="rsb-podh"></div>
    <div class="rsb-search"><span class="rsb-search-ic">${_rsbIcS(18)}</span>
      <input id="rsb-q" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="${esc(_rsfT('search'))}" aria-label="${esc(_rsfT('search'))}" value="${esc(B.q)}" data-on-input="${_on('_rsbQ', _P('value'))}"></div>
    <div id="rsb-cmp"></div>
    <div id="rsb-ctl" class="rsb-ctl"></div>
    <div id="rsb-stats"></div>
    <div id="rsb-list" class="rsb-list-wrap"></div>`;
  _rsbList();
  if (B.show != null) { const el = document.querySelector(`.rsb-row[data-i="${B.show}"]`); B.show = null; if (el) try { el.scrollIntoView({ block: 'center' }); } catch (_) {} }
  if (typing) { const q = document.getElementById('rsb-q'); if (q) { q.focus({ preventScroll: true }); try { q.setSelectionRange(q.value.length, q.value.length); } catch (_) {} } } // a redraw mid-search keeps the box
}
// Asking needs the database's links (migration 20261207003000: result_get then answers `mine`).
function _rsbCanAsk() { const it = S._rsb && S._rsb.item; return !!_rsfCust() && !!it && Array.isArray(it.mine); }
// The viewer's links on this post, and whether one is in a contest of individuals (one row there is theirs at most).
function _rsbLinks() { const it = S._rsb && S._rsb.item; return _rsfCust() && it && Array.isArray(it.mine) ? it.mine.filter((m) => m && typeof m.row === 'string') : []; }
function _rsbHasIn(k) { const B = S._rsb, c = B.d.contests.find((x) => x.k === k); return !!c && !c.team && _rsbLinks().some((m) => { const r = B.d.rows.find((y) => y.id === m.row); return r && r.k === k; }); }
// A row in Your result / Is this you?: m its link (linked or waiting), null a row of the viewer's name to ask for.
function _rsbYouRow(r, m) {
  const B = S._rsb, c = B.d.contests.find((x) => x.k === r.k), legs = m && Array.isArray(m.legs) ? m.legs.filter((k) => r.legs.some((L) => L.k === k)) : [];
  const one = c.team && legs.length === 1 ? r.legs.find((L) => L.k === legs[0]) : null; // a relay's one leg: its time is theirs
  return `<div class="rsb-you-w"><button type="button" class="rsb-you-row" data-on-click="${_on('_rsbShowRow', String(r.i))}"><span class="rsb-place">${esc(String((one ? one.r : r.r) || '–'))}</span>
      <span class="rsb-rt"><strong><bdi>${esc(r.n)}</bdi></strong><span class="rsb-sub"><bdi>${esc(_rsbCName(c))}</bdi>${r.b ? ` · ${esc(_rsfT('bib'))} <bdi dir="ltr">${esc(r.b)}</bdi>` : ''}</span>
        ${legs.length ? `<span class="rsb-sub">${esc(_rsfT('yourLegs'))}: ${legs.map((k) => { const L = r.legs.find((y) => y.k === k); return `${esc(_rsbLegName(k))} <bdi dir="ltr">${esc(L.t)}</bdi>`; }).join(' · ')}</span>` : ''}
        ${m && m.status === 'claimed' ? `<span class="rsm-wait">${esc(_rsfT('wait'))}</span>` : ''}</span>
      <span class="rsb-time" dir="ltr">${esc(one ? one.t : r.t)}</span></button>
    ${m ? '' : `<button type="button" class="btn-primary btn-sm rsb-claim" data-on-click="${_on('_rsbClaim', String(r.i))}">${esc(_rsfT('thisMe'))}</button>`}</div>`;
}
// "This is me": the ask goes to staff (result_claim). A team's row: with the legs picked in the opened row (B.pick).
async function _rsbClaim(i) {
  const B = S._rsb, r = B && B.d.rows[Number(i)]; if (!r || !r.id || B.claiming) return;
  const c = B.d.contests.find((x) => x.k === r.k), legs = c.team ? (B.pick && B.pick.i === r.i ? B.pick.legs : []) : [];
  if (c.team && !legs.length) { B.note = { i: r.i, bad: true, msg: _rsfT('eLegs') }; _rsbBring(B, r); const h0 = document.getElementById('rsl-page'); if (h0) _rsbDraw(h0); return; }
  B.claiming = true;
  let a; try { a = await sb.rpc('result_claim', { ..._rsfTok(), p_rid: B.id, p_row: r.id, p_legs: legs }); } catch (e) { a = { error: e }; }
  if (S._rsb !== B) return; B.claiming = false;
  const d = a && !a.error ? a.data : null;
  if (d && d.ok) {
    if (!Array.isArray(B.item.mine)) B.item.mine = [];
    if (!B.item.mine.some((m) => m.row === r.id)) B.item.mine.push({ link: d.link, row: r.id, legs, status: d.status || 'claimed' });
    S._rsm = null; B.pick = null; B.note = { i: r.i, bad: false, msg: _rsfT(d.status === 'linked' ? 'onAcc' : 'claimSent') };
  } else {
    const k = { taken: 'eTaken', declined: 'eDeclined', limit: 'eLimit', legs: 'eLegs', one: 'eOne', gone: 'gone', members: 'gone' }[d && d.error];
    B.note = { i: r.i, bad: true, msg: _rsfT(k || 'errLoad') };
    if (d && (d.error === 'taken' || d.error === 'declined' || d.error === 'one')) (B.noAsk || (B.noAsk = [])).push(r.id); // not theirs to ask for: off Is this you?
  }
  _rsbBring(B, r); const h = document.getElementById('rsl-page'); if (h) _rsbDraw(h);
}
// The row a claim answered, opened and in view (its note is said there): its contest with no search or filter when the
// list on screen does not hold it (the ask came from Is this you?, which lists rows of every contest).
function _rsbBring(B, r) {
  if (!document.querySelector(`#rsb-list .rsb-row[data-i="${r.i}"]`)) { B.k = r.k; B.q = ''; _rsbReset(B); B.pin = r.i; B.show = r.i; }
  B.open = String(r.i);
}
function _rsbPick(i, k) {
  const B = S._rsb; if (!B.pick || B.pick.i !== Number(i)) B.pick = { i: Number(i), legs: [] };
  B.pick.legs = B.pick.legs.includes(k) ? B.pick.legs.filter((x) => x !== k) : [...B.pick.legs, k]; B.note = null; _rsbList();
}
// In an opened row, for a signed-in rider: theirs (linked / waiting), or the ask.
function _rsbClaimHtml(r, c) {
  if (!_rsbCanAsk() || !r.id) return '';
  const B = S._rsb, m = _rsbLinks().find((x) => x.row === r.id), note = B.note && B.note.i === r.i ? `<p class="rsb-note${B.note.bad ? ' rsb-bad' : ''}" role="status">${esc(B.note.msg)}</p>` : '';
  if (m) return `<div class="rsb-mine"><span class="${m.status === 'claimed' ? 'rsm-wait' : 'rsb-on-acc'}">${esc(_rsfT(m.status === 'claimed' ? 'wait' : 'onAcc'))}</span>${note}</div>`;
  if (!c.team && _rsbHasIn(r.k)) return '';
  const picked = B.pick && B.pick.i === r.i ? B.pick.legs : [];
  return `<div class="rsb-mine">${c.team ? `<div class="rsb-pills" role="group" aria-label="${esc(_rsfT('yourLegs'))}"><span class="rsb-pills-k">${esc(_rsfT('yourLegs'))}</span>${r.legs.map((L) => `<button type="button" class="rsb-pill" aria-pressed="${picked.includes(L.k)}" data-on-click="${_on('_rsbPick', String(r.i), L.k)}">${esc(_rsbLegName(L.k))}</button>`).join('')}</div>` : ''}
    <button type="button" class="btn-secondary btn-sm rsb-claim" data-on-click="${_on('_rsbClaim', String(r.i))}">${_rsfIc('person', 14)} ${esc(_rsfT('thisMe'))}</button>${note}</div>`;
}
// ── The rework inside a race (2026-12-10, the owner's picks c4a and c5 "side by side bars in addition to the gap") ────
// The top: the photo as a banner, the event, the title with the star, chips (sport, city, date); the podium stands above
// the search. More filters behind the same Filters button, each only when the race has that data: finished / did not
// finish, team or club, the finish time and the pace from / to (a big race: result_rows' st, tm, tmin, tmax, pmin, pmax).
// Compare: an opened row's Compare marks it (a chip under the search says with whom, and stops it); Compare on a second
// row opens a centred pop-up: the two names, then the finish and each leg (matched by its key; a leg one of them has
// alone is shown for that one) as two bars side by side with the times. The faster side is the full, green bar with its
// time in bold; the slower side's bar is shorter in proportion and carries the gap (+m:ss).
function _rsbFavHtml(id) { const x = _rsfFavOf(id); return x ? _rsrStarHtml(id, x.fav === true) : ''; }
function _rsbTopHtml(it) {
  const ev = _rsfPick(it, 'event', 'event_ar'), ti = _rsfPick(it, 'title', 'title_ar'), dt = _rsfDate(it.date), sp = _rsrSport(it), city = _rsfPick(it, 'city', 'city_ar');
  const ph = /^data:image\/(jpeg|png|webp);base64,/.test(String(it.photo_url || '')) ? it.photo_url : '';
  const chips = [sp ? `<span class="rsb-mchip rsb-m-sport">${_rsrSportIc(sp, 14)} ${esc(_rsfT(RSR_SPORTS[sp]))}</span>` : '', city ? `<span class="rsb-mchip rsb-m-city"><bdi>${esc(city)}</bdi></span>` : '', dt ? `<span class="rsb-mchip rsb-m-date"><bdi>${esc(dt)}</bdi></span>` : ''].join('');
  return `${ph ? `<img class="rsl-photo rsb-ban" src="${esc(ph)}" alt="">` : ''}
    <div class="rsl-ev">${_rsfIc('flag', 16)} <bdi>${esc(ev)}</bdi>${it.members_only ? ` · <span class="rsl-mem">${esc(_rsfT('members'))}</span>` : ''}</div>
    <div class="rsb-tt"><h2 class="rsb-title"><bdi>${esc(ti)}</bdi></h2><span id="rsb-fav" class="rsb-fav">${_rsbFavHtml(it.id)}</span></div>
    ${chips ? `<div class="rsb-meta">${chips}</div>` : ''}`;
}
const RSB_X = ['tm', 'tmin', 'tmax', 'pmin', 'pmax', 'st'];
function _rsbXOff(B) { for (const k of RSB_X) B[k] = ''; }
// A time as typed: h:mm:ss or mm:ss, or minutes alone. Seconds, or null when it is no time.
function _rsbTyped(v) { const s = String(v || '').trim(); if (!s) return null; const n = /^\d{1,4}$/.test(s) ? Number(s) * 60 : _rsbSec(s); return Number.isFinite(n) ? Math.round(n) : null; }
// The extra filters that are on, as result_rows takes them.
function _rsbX(B) {
  const o = {}, tm = String(B.tm || '').trim(); if (tm) o.tm = tm;
  for (const k of ['tmin', 'tmax', 'pmin', 'pmax']) { const n = _rsbTyped(B[k]); if (n != null) o[k] = n; }
  if (B.st === 'fin' || B.st === 'dnf') o.st = B.st;
  return o;
}
function _rsbXOn(B) { return Object.keys(_rsbX(B)).length; }
function _rsbXHit(r, X) {
  const rng = (s, a, b) => (a == null && b == null) || (Number.isFinite(s) && (a == null || s >= a) && (b == null || s <= b));
  if (X.st && (X.st === 'fin') !== !!(r.r || Number.isFinite(_rsbSec(r.t)))) return false;
  if (X.tm && !_rsbFold(r.tm + ' ' + r.cl).includes(_rsbFold(X.tm))) return false;
  return rng(_rsbSec(r.t), X.tmin, X.tmax) && rng(_rsbSec(String(r.p).split(' ')[0]), X.pmin, X.pmax);
}
// A typed filter: the list is drawn once the field is left (the focus has then moved to the next field, and is kept).
function _rsbSetX(k, v) {
  const B = S._rsb; if (!B || !RSB_X.includes(k)) return;
  B[k] = String(v || '').slice(0, 60); B.open = ''; B.pin = null; B.lim = RSB_PAGE;
  setTimeout(() => { if (S._rsb === B) _rsbList(); }, 0);
}
function _rsbXHtml(B, c, st) {
  const chip = (v, label) => `<button type="button" id="rsb-p-st-${v || 'all'}" class="rsb-pill" data-st="${v}" aria-pressed="${B.st === v}" data-on-click="${_on('_rsbSet', 'st', v)}">${esc(label)}</button>`;
  const inp = (k, w, name, ph) => `<label class="rsb-rng-l"><span>${esc(_rsfT(w))}</span><input id="rsb-f-${k}" type="text" autocomplete="off" maxlength="9" dir="ltr" placeholder="${ph}" aria-label="${esc(name + ': ' + _rsfT(w))}" value="${esc(B[k])}" data-on-change="${_on('_rsbSetX', k, _P('value'))}"></label>`;
  const rng = (name, a, b, ph) => `<div class="rsb-sel rsb-rng" role="group" aria-label="${esc(name)}"><span class="rsb-pills-k">${esc(name)}</span>${inp(a, 'from', name, ph)}${inp(b, 'to', name, ph)}</div>`;
  return `${st.dnf ? `<div class="rsb-pills rsb-f-st" role="group" aria-label="${esc(_rsfT('stK'))}"><span class="rsb-pills-k">${esc(_rsfT('stK'))}</span>${chip('', _rsfT('everyone'))}${chip('fin', _rsfT('fin'))}${chip('dnf', _rsfT('dnf'))}</div>` : ''}
      ${!c.team && st.tm ? `<label class="rsb-sel rsb-f-tmw"><span class="rsb-pills-k">${esc(_rsfT('teamClub'))}</span><input id="rsb-f-tm" type="text" autocomplete="off" maxlength="60" aria-label="${esc(_rsfT('teamClub'))}" value="${esc(B.tm)}" data-on-change="${_on('_rsbSetX', 'tm', _P('value'))}"></label>` : ''}
      ${st.win ? rng(_rsfT('finT'), 'tmin', 'tmax', 'h:mm:ss') : ''}${st.p ? rng(_rsfT('pace'), 'pmin', 'pmax', 'm:ss') : ''}`;
}
function _rsbIcC(px) { return `<svg aria-hidden="true" class="cu-ic" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h11M4 12h16M4 17h7"/></svg>`; }
function _rsbCmp(i) {
  const B = S._rsb, n = Number(i), r = B && B.d.rows[n]; if (!r) return;
  if (B.cmp == null || !B.d.rows[B.cmp]) { B.cmp = n; _rsbList(); return; }
  if (B.cmp === n) { B.cmp = null; _rsbList(); return; }
  _rsbCmpOpen(B.d.rows[B.cmp], r);
}
function _rsbCmpOff() { const B = S._rsb; if (B) { B.cmp = null; _rsbList(); } }
function _rsbCmpChip(B) {
  const r = B.cmp != null ? B.d.rows[B.cmp] : null;
  return r ? `<span class="rsb-cmpc" role="status"><span>${esc(_rsfT('cmpWith')).replace('{n}', `<bdi>${esc(r.n)}</bdi>`)}</span><button type="button" class="rsb-cmpx" aria-label="${esc(_rsfT('cmpStop'))}" title="${esc(_rsfT('cmpStop'))}" data-on-click="${_on('_rsbCmpOff')}">&times;</button></span>` : '';
}
function _rsbCmpOpen(a, b) {
  const B = S._rsb, cOf = (r) => B.d.contests.find((x) => x.k === r.k), ok = (s) => Number.isFinite(s) && s > 0;
  // one side: the bar (the faster of the two is full, the slower shorter in proportion), the time, the gap on the slower side
  const side = (t, s, o) => {
    const fast = ok(s) && ok(o) && s < o, gap = ok(s) && ok(o) && s > o ? '+' + _rsbHms(s - o) : '';
    return `<div class="rsb-cmp-s${fast ? ' rsb-cmp-f' : ''}"><span class="rsb-cmp-bar" aria-hidden="true">${ok(s) ? `<i data-cssv="${_cssv({ '--rsb-w': String(ok(o) ? Math.round((Math.min(s, o) / s) * 100) / 100 : 1) })}"></i>` : ''}</span>
      <span class="rsb-cmp-v"><span class="rsb-cmp-t" dir="ltr">${esc(t || '–')}</span>${gap ? `<em class="rsb-cmp-g" dir="ltr">${esc(gap)}</em>` : ''}${fast ? `<span class="sr-only">${esc(_rsfT('cmpFast'))}</span>` : ''}</span></div>`;
  };
  const line = (label, dot, ta, tb) => `<div class="rsb-cmp-leg"><span class="rsb-cmp-k">${dot}${esc(label)}</span><div class="rsb-cmp-row">${side(ta, _rsbSec(ta), _rsbSec(tb))}${side(tb, _rsbSec(tb), _rsbSec(ta))}</div></div>`;
  const who = (r) => `<div class="rsb-cmp-who"><strong><bdi>${esc(r.n)}</bdi></strong>${a.k !== b.k ? `<span class="rsb-sub"><bdi>${esc(_rsbCName(cOf(r)))}</bdi></span>` : ''}</div>`;
  const ks = [...new Set([...a.legs, ...b.legs].map((L) => L.k))], tOf = (r, k) => (r.legs.find((L) => L.k === k) || {}).t || '';
  _rsfModal(`<div class="rsb-cmp"><div class="rsb-cmp-row rsb-cmp-hd">${who(a)}${who(b)}</div>
    ${line(_rsfT('finish'), '', a.t, b.t)}${ks.map((k) => line(_rsbLegName(k), `<i class="rsb-dot ${esc(_rsbLegCls(k, cOf(a.legs.some((L) => L.k === k) ? a : b)))}"></i>`, tOf(a, k), tOf(b, k))).join('')}</div>`, _rsfT('cmp'), true);
}
const RSB_PAGE = 100;
function _rsbQ(v) {
  const B = S._rsb; B.q = String(v || '').slice(0, 60); B.lim = RSB_PAGE;
  if (!B.d.big) { _rsbList(); return; }
  clearTimeout(B.qT); B.qT = setTimeout(() => { if (S._rsb === B) _rsbList(); }, 300); // a big race is searched by the database: once the typing rests
}
function _rsbReset(B) { _rsbXOff(B); B.g = ''; B.ag = ''; B.nat = ''; B.sort = 'finish'; B.dir = 'asc'; B.lim = RSB_PAGE; B.open = ''; B.pin = null; }
function _rsbTab(k) { const B = S._rsb; B.k = k; _rsbReset(B); _rsbList(); }
function _rsbSet(key, v) { const B = S._rsb; B[key] = v; B.open = ''; B.pin = null; B.lim = RSB_PAGE; _rsbList(); }
function _rsbToggle(i) { const B = S._rsb; B.open = B.open === String(i) ? '' : String(i); _rsbList(); }
// A column's name, tapped: sort by it, and the other way round on the second tap.
function _rsbSort(k) { const B = S._rsb; if (B.sort === k) B.dir = B.dir === 'asc' ? 'desc' : 'asc'; else { B.sort = k; B.dir = 'asc'; } B.open = ''; B.pin = null; B.lim = RSB_PAGE; _rsbList(); }
function _rsbFilt() { const B = S._rsb; B.fOpen = !B.fOpen; _rsbList(); }
function _rsbClear() { const B = S._rsb; _rsbXOff(B); B.g = ''; B.ag = ''; B.nat = ''; B.open = ''; B.pin = null; B.lim = RSB_PAGE; _rsbList(); }
function _rsbMore() {
  const B = S._rsb;
  if (B.d.big) { const P = B.pg; if (P && !P.busy && P.rows.length < P.total) _rsbFetch(P.key, P.rows.length); return; }
  B.lim += RSB_PAGE; _rsbList();
}
// Your result: its contest, no search or filter, the row open and in view.
function _rsbShowRow(i) {
  const B = S._rsb, r = B.d.rows[Number(i)]; if (!r) return;
  B.k = r.k; B.q = ''; _rsbReset(B); B.open = String(r.i); B.pin = r.i;
  const h = document.getElementById('rsl-page'); if (h) _rsbDraw(h);
  const el = document.querySelector(`.rsb-row[data-i="${r.i}"]`); if (el) try { el.scrollIntoView({ block: 'center' }); } catch (_) {}
}
// The name of the time a contest ranks by (`t`): one name in the Sort menu, the column and the opened row.
function _rsbTLab(st) { return _rsfT(st.ct ? 'gun' : st.gt ? 'chip' : 'time'); }
// What a contest's rows can be sorted by: every column it has. [key, label]
function _rsbSorts(c, st) {
  const out = [['finish', _rsfT('place')], ['name', _rsfT(c.team ? 'team' : 'name')]];
  if (st.b) out.push(['bib', _rsfT('bib')]);
  if (!c.team && st.g.F && st.g.M) out.push(['g', _rsfT('gender')]);
  if (!c.team && Object.keys(st.ag).length > 1) out.push(['ag', _rsfT('ag')]);
  if (!c.team && Object.keys(st.nat).length > 1) out.push(['nat', _rsfT('nat')]);
  out.push(['t', _rsbTLab(st)]);
  if (st.ct) out.push(['ct', _rsfT('chip')]);
  if (st.gt) out.push(['gt', _rsfT('gun')]);
  if (st.p) out.push(['p', _rsfT('pace')]);
  if (st.lc) out.push(['lc', _rsfT('lapsC')]);
  for (const k of st.legKs) out.push([k, _rsbLegName(k)]);
  return out;
}
// A row's value under a sort: a number, or text; null sorts last whichever way.
function _rsbSortV(r, k) {
  const sec = (t) => { const s = _rsbSec(t); return Number.isFinite(s) ? s : null; };
  if (k === 'name') return r.f || null;
  if (k === 'bib') { const n = Number(String(r.b).replace(/\D/g, '')); return r.b && Number.isFinite(n) ? n : null; }
  if (k === 'g') return r.g || null;
  if (k === 'ag') return r.ag || null;
  if (k === 'nat') return r.nat || null;
  if (k === 't') return sec(r.t);
  if (k === 'ct') return sec(r.ct);
  if (k === 'gt') return sec(r.gt);
  if (k === 'p') return sec(String(r.p).split(' ')[0]);
  if (k === 'lc') return r.lc ? -r.lc : null; // the most laps first, as the race ranks them
  return sec((r.legs.find((L) => L.k === k) || {}).t);
}
// The place a row shows at index n of a view of `total` rows.
// nv: how many rows of the view have a value for the sort (rows without one stand last either way, so a descending view
// counts down from nv); null when it is not known (a big race's page): a descending view then says the row's own place.
function _rsbPlace(B, r, n, total, nv) {
  if (!r.r && !Number.isFinite(_rsbSec(r.t))) return null; // DNF, DSQ: no place in any view (bug hunt 2026-12-09 mod9-3)
  const filt = B.g || B.ag || B.nat || _rsbXOn(B), asc = B.dir !== 'desc', at = asc ? n + 1 : B.sort === 'finish' ? total - n : nv == null ? null : nv - n > 0 ? nv - n : null;
  if (B.sort === 'finish') return B.nat ? at : B.ag ? r.ar || at : B.g ? r.gr || at : r.r;
  const L = r.legs.find((x) => x.k === B.sort);
  if (at === null) return L && !/^km/.test(L.k) ? L.r || null : L ? null : ['t', 'ct', 'gt', 'p'].includes(B.sort) ? (!filt ? r.r : B.nat || _rsbXOn(B) || (B.g && B.ag) ? null : B.ag ? r.ar : r.gr) || null : r.r; // inside a filter, never the whole race's place (full review 2026-12-25 mod10-1)
  if (L && !/^km/.test(L.k)) return filt || !asc ? at : L.r || at; // a leg's own place (a mat's place is the race's place there)
  return ['t', 'ct', 'gt', 'p'].includes(B.sort) || L ? at : r.r; // a time: the place by it; a name, a bib, a country: the runner's place
}
// The rows in view, sorted, each with the place this view shows. {q, rows, total, more, busy}
function _rsbView() {
  const B = S._rsb, q = _rsbFold(B.q);
  if (B.d.big) return _rsbBigView(q);
  if (q) { const all = B.d.rows.filter((r) => _rsbHit(r, q)).sort((a, b) => _rsbSec(a.t) - _rsbSec(b.t)); return { q: true, total: all.length, more: all.length > B.lim, rows: all.slice(0, B.lim).map((r) => ({ r, p: r.r })) }; }
  const X = _rsbX(B);
  let nv = null, rows = B.d.rows.filter((r) => r.k === B.k && (!B.g || r.g === B.g) && (!B.ag || r.ag === B.ag) && (!B.nat || r.nat === B.nat) && _rsbXHit(r, X));
  const fin = (a, b) => (a.r || 1e9) - (b.r || 1e9) || (b.lc || 0) - (a.lc || 0) || _rsbSec(a.t) - _rsbSec(b.t), desc = B.dir === 'desc';
  if (B.sort === 'finish') { rows = rows.sort(fin); if (desc) rows.reverse(); }
  else {
    const V = new Map(rows.map((r) => [r, _rsbSortV(r, B.sort)]));
    nv = rows.filter((r) => V.get(r) !== null).length;
    rows = rows.sort((a, b) => {
      const x = V.get(a), y = V.get(b);
      if (x === null || y === null) return x === y ? fin(a, b) : x === null ? 1 : -1;
      const d = typeof x === 'number' ? x - y : String(x).localeCompare(String(y), S.lang || 'en');
      return (desc ? -d : d) || fin(a, b);
    });
  }
  const total = rows.length;
  return { q: false, total, more: total > B.lim, rows: rows.slice(0, B.lim).map((r, n) => ({ r, p: _rsbPlace(B, r, n, total, nv) })) };
}
// A big race: the page the database sorted and filtered (result_rows), kept until the view changes.
function _rsbBigView(q) {
  const B = S._rsb, key = JSON.stringify(q ? { q: _rsfDigits(B.q).trim() } : { k: B.k, g: B.g, ag: B.ag, nat: B.nat, sort: B.sort, dir: B.dir, ..._rsbX(B) });
  if (!B.pg || B.pg.key !== key) { B.pg = { key, rows: [], total: 0, busy: false, done: false, bad: false }; _rsbFetch(key, 0); }
  const P = B.pg; let rows = P.rows.map((r, n) => ({ r, p: q ? r.r : _rsbPlace(B, r, n, P.total, P.nn) }));
  const pin = !q && B.pin != null ? B.d.rows[B.pin] : null; // the row asked for (Your result) leads when its page is not here yet
  if (pin && pin.k === B.k && !P.rows.includes(pin)) rows = [{ r: pin, p: pin.r, pin: true }, ...rows];
  return { q: !!q, total: P.total, more: P.rows.length < P.total, rows, busy: P.busy || !P.done, bad: P.bad, big: true };
}
// The database's rows join the board's own (one object a row, so an open row stays open).
function _rsbAdd(list) {
  const d = S._rsb.d, byK = new Map(d.contests.map((c) => [c.k, c])), out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    if (!raw || typeof raw !== 'object' || !byK.has(_rsbS(raw.k, 20)) || !_rsbS(raw.n)) continue;
    const id = _rsbS(raw.id, 40); let r = id ? d.ids.get(id) : null;
    if (!r) { r = _rsbRow(raw, d.rows.length, byK); d.rows.push(r); if (id) d.ids.set(id, r); }
    if ((r.tm || r.cl) && d.stats[r.k]) d.stats[r.k].tm = true;
    out.push(r);
  }
  return out;
}
async function _rsbFetch(key, off) {
  const B = S._rsb, P = B.pg; if (!P || P.key !== key || P.busy) return;
  P.busy = true; if (off) _rsbList();
  let r; try { r = await sb.rpc('result_rows', { p_rid: B.id, ..._rsfTok(), p: { ...JSON.parse(key), off, lim: RSB_PAGE } }); } catch (e) { r = { error: e }; }
  if (S._rsb !== B || B.pg !== P) return;
  P.busy = false; P.done = true;
  const d = r && !r.error ? r.data : null;
  if (d && d.ok) { P.bad = false; P.total = _rsbN(d.total) || 0; P.nn = typeof d.nn === 'number' ? d.nn : null; if (off === P.rows.length) P.rows.push(..._rsbAdd(d.rows).filter((x) => !P.rows.includes(x))); }
  else P.bad = true;
  _rsbList(true);
}
// A page of a big race that failed: asked again (the first page: the view starts over).
function _rsbRowsAgain() {
  const B = S._rsb, P = B && B.pg; if (!P || P.busy) return;
  if (!P.rows.length) { B.pg = null; _rsbList(); return; }
  P.bad = false; _rsbFetch(P.key, P.rows.length);
}
// "Is this you?" on a big race: the rows of the account's name (its words in any order), asked once.
async function _rsbAskLoad() {
  const B = S._rsb, c = _rsfCust(), fs = _rsbFold(c && c.name).split(' ').filter(Boolean).sort().join(' ');
  B.asked = true; if (!fs.includes(' ')) return;
  let r; try { r = await sb.rpc('result_rows', { p_rid: B.id, ..._rsfTok(), p: { fs } }); } catch (e) { r = { error: e }; }
  if (S._rsb !== B) return;
  const d = r && !r.error ? r.data : null;
  if (d && d.ok && _rsbAdd(d.rows).length) { const h = document.getElementById('rsl-page'); if (h) _rsbDraw(h); }
}
// The contest in numbers: the fastest, the average, each leg's fastest. No count of people (finishers, teams, women / men,
// nationalities): the owner's rule, customers never see head counts (2026-12-08).
function _rsbStatsHtml(c, st) {
  const card = (label, val, sub) => `<div class="rsb-stat"><span>${esc(label)}</span><strong dir="ltr">${esc(val)}</strong>${sub ? `<small><bdi>${esc(sub)}</bdi></small>` : ''}</div>`;
  return `<div class="rsb-stats">${st.win ? card(_rsfT('fastest'), st.win.t, c.pair && st.win.w ? `${st.win.n} & ${st.win.w}` : st.win.n) : ''}${st.avg ? card(_rsfT('avg'), _rsbHms(st.avg), '') : ''}
    ${_rsbColKs(st).map((k) => (st.legs[k] ? card(`${_rsbLegName(k)} · ${_rsfT('fastest')}`, st.legs[k].best.L.t, st.legs[k].best.r.n) : '')).join('')}</div>`;
}
// ans: an answer has arrived. The filters are not drawn again while the rider is in one of them: what is typed and not yet left
// was wiped, and an iPhone's keyboard went down (2026-12-30). Nothing in them comes from the answer.
function _rsbList(ans) {
  const B = S._rsb, host = document.getElementById('rsb-list'), ctl = document.getElementById('rsb-ctl'), sts = document.getElementById('rsb-stats'); if (!host || !B || !B.d) return;
  const c = B.d.contests.find((x) => x.k === B.k), st = B.d.stats[B.k], V = _rsbView();
  const nav = document.getElementById('rsb-nav');
  if (nav && ![...nav.querySelectorAll('.rsb-tab')].some((el) => el.dataset.k === B.k)) nav.innerHTML = _rsbTabsHtml(B); // the contest is in another group (a row opened from My results)
  document.querySelectorAll('.rsb-tabs,.rsb-grps').forEach((el) => el.classList.toggle('rsb-dim', V.q));
  document.querySelectorAll('.rsb-tab').forEach((el) => el.setAttribute('aria-selected', String(el.dataset.k === B.k)));
  if (sts) { const h = V.q ? '' : _rsbStatsHtml(c, st); if (sts.dataset.k !== (V.q ? '' : B.k)) { sts.innerHTML = h; sts.dataset.k = V.q ? '' : B.k; } }
  if (ctl && !(ans && ctl.contains(document.activeElement))) {
    const ags = Object.keys(st.ag).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const nats = c.team ? [] : Object.keys(st.nat).map((k) => ({ k, n: _rsbNat(k) })).sort((a, b) => a.n.localeCompare(b.n, S.lang || 'en'));
    const chip = (key, v, label) => `<button type="button" id="rsb-p-${key}-${v || 'all'}" class="rsb-pill" aria-pressed="${B[key] === v}" data-on-click="${_on('_rsbSet', key, v)}">${esc(label)}</button>`;
    const sorts = _rsbSorts(c, st), onN = [B.g, B.ag, B.nat].filter(Boolean).length + _rsbXOn(B);
    const fa = document.activeElement, fid = fa && fa.id && ctl.contains(fa) ? fa.id : ''; // every control has an id: the focus stays on it
    if (!sorts.some((x) => x[0] === B.sort)) { B.sort = 'finish'; B.dir = 'asc'; }
    // everything that narrows or orders the list sits behind one button (the count: the filters that are on)
    ctl.innerHTML = V.q ? '' : `<button type="button" id="rsb-fbtn" class="rsb-fbtn" aria-expanded="${B.fOpen}" aria-controls="rsb-fm" data-on-click="${_on('_rsbFilt')}">${_rsbIcF(16)} ${esc(_rsfT('filters'))}${onN ? ` <span class="rsb-fn">${onN}</span>` : ''}</button>
      <div id="rsb-fm" class="rsb-fm"${B.fOpen ? '' : ' hidden'}>
      ${!c.team && st.g.F && st.g.M ? `<div class="rsb-pills" role="group" aria-label="${esc(_rsfT('gender'))}"><span class="rsb-pills-k">${esc(_rsfT('gender'))}</span>${chip('g', '', _rsfT('everyone'))}${chip('g', 'F', _rsfT('women'))}${chip('g', 'M', _rsfT('men'))}</div>` : ''}
      ${!c.team && ags.length > 1 ? `<label class="rsb-sel"><span class="rsb-pills-k">${esc(_rsfT('ag'))}</span><select id="rsb-ag" aria-label="${esc(_rsfT('ag'))}" data-on-change="${_on('_rsbSet', 'ag', _P('value'))}">
        <option value="">${esc(_rsfT('allAg'))}</option>${ags.map((a) => `<option value="${esc(a)}"${B.ag === a ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></label>` : ''}
      ${nats.length > 1 ? `<label class="rsb-sel"><span class="rsb-pills-k">${esc(_rsfT('nat'))}</span><select id="rsb-nat" class="rsb-nat" aria-label="${esc(_rsfT('nat'))}" data-on-change="${_on('_rsbSet', 'nat', _P('value'))}">
        <option value="">${esc(_rsfT('allNat'))}</option>${nats.map((a) => `<option value="${esc(a.k)}"${B.nat === a.k ? ' selected' : ''}>${esc(a.n)}</option>`).join('')}</select></label>` : ''}
      ${_rsbXHtml(B, c, st)}
      <label class="rsb-sel"><span class="rsb-pills-k">${esc(_rsfT('sort'))}</span><select id="rsb-sortsel" class="rsb-sortsel" aria-label="${esc(_rsfT('sort'))}" data-on-change="${_on('_rsbSet', 'sort', _P('value'))}">
        ${sorts.map((x) => `<option value="${esc(x[0])}"${B.sort === x[0] ? ' selected' : ''}>${esc(x[1])}</option>`).join('')}</select></label>
      <div class="rsb-pills" role="group" aria-label="${esc(_rsfT('order'))}"><span class="rsb-pills-k">${esc(_rsfT('order'))}</span>${chip('dir', 'asc', _rsfT('asc'))}${chip('dir', 'desc', _rsfT('desc'))}</div>
      ${onN ? `<button type="button" id="rsb-clear" class="rsb-clear" data-on-click="${_on('_rsbClear')}">${esc(_rsfT('clear'))}</button>` : ''}</div>`;
    if (fid) { const f = document.getElementById(fid) || document.getElementById('rsb-fbtn'); if (f) try { f.focus({ preventScroll: true }); } catch (_) {} } // Clear goes once used: the Filters button
  }
  const podh = document.getElementById('rsb-podh'), cmpH = document.getElementById('rsb-cmp'); if (podh) podh.innerHTML = '';
  if (cmpH) cmpH.innerHTML = _rsbCmpChip(B);
  // a doubles race stands a team on each step (partners share a place); no count of finishers or teams (no head counts)
  const lead = B.dir === 'asc' && !V.q && (B.sort === 'finish' || B.sort === 't' || B.sort === 'ct' || B.sort === 'gt' || st.legKs.includes(B.sort)); // the fastest lead: a podium
  const asTeams = c.pair && !V.q && B.sort === 'finish' && B.dir === 'asc';
  const again = `<div class="rsl-note" role="alert">${esc(_rsfT('errLoad'))} <button type="button" class="btn-secondary rsl-retry" data-on-click="${_on('_rsbRowsAgain')}">${esc(_rsfT('retry'))}</button></div>`;
  if (V.busy && !V.rows.length) { const sk = _rsfDep().skel; host.innerHTML = sk ? sk() : ''; return; }
  if (V.bad && !V.rows.length) { host.innerHTML = again; return; }
  if (!V.rows.length) { host.innerHTML = _rsfNone('none', 'search'); return; }
  const legT = (r) => (B.sort === 't' ? r.t : _rsbSortT(r, B.sort));
  const top = V.rows.filter((x) => !x.pin && (x.r.r || Number.isFinite(_rsbSec(x.r.t)))); // a big race's own row put in front (x.pin) is never on the podium
  const steps = !lead ? [] : asTeams ? [...new Set(top.map((x) => x.r.tm || 'r' + x.r.i))].slice(0, 3).map((k) => top.filter((x) => (x.r.tm || 'r' + x.r.i) === k)) : top.slice(0, 3).map((x) => [x]);
  const pod = steps.length >= 3 ? `<ol class="rsb-pod">${steps.map((xs, n) => `<li class="rsb-pod-${n + 1}"><button type="button" data-on-click="${_on('_rsbToggle', String(xs[0].r.i))}">
      <span class="rsb-medal">${n + 1}</span><strong>${xs.map((x) => `<bdi>${esc(x.r.n)}</bdi>`).join(' &amp; ')}</strong><span class="rsb-time" dir="ltr">${esc(B.sort === 'finish' ? xs[0].r.t : legT(xs[0].r))}</span></button></li>`).join('')}</ol>` : '';
  // the columns' names, drawn on a wide screen only (the rows carry every leg's time there): each one sorts
  const colKs = _rsbColKs(st);
  const hk = (k, label, cls) => `<button type="button" class="rsb-hb${cls ? ' ' + cls : ' rsb-c'}${B.sort === k ? ' rsb-c-on' : ''}"${B.sort === k ? ` aria-sort="${B.dir === 'desc' ? 'descending' : 'ascending'}"` : ''} data-on-click="${_on('_rsbSort', k)}">${esc(label)}${B.sort === k ? `<i class="rsb-ar" aria-hidden="true">${B.dir === 'desc' ? '↓' : '↑'}</i>` : ''}</button>`;
  const head = V.q ? '' : `<div class="rsb-hrow">${hk('finish', _rsfT('place'), 'rsb-hb-s')}${hk('name', _rsfT(c.team ? 'team' : 'name'), 'rsb-hb-s')}${colKs.map((k) => hk(k, _rsbLegName(k))).join('')}${st.ct ? hk('ct', _rsfT('chip')) : ''}${st.gt ? hk('gt', _rsfT('gun')) : ''}${st.p ? hk('p', _rsfT('pace')) : ''}${st.lc ? hk('lc', _rsfT('lapsC')) : ''}${hk('t', _rsbTLab(st))}<span class="rsb-c">${esc(_rsfT('behind'))}</span><span></span></div>`;
  const more = V.bad && !V.busy ? again : V.more ? `<button type="button" class="btn-secondary rsb-more"${V.busy ? ' disabled' : ''} data-on-click="${_on('_rsbMore')}">${esc(_rsfT(V.busy ? 'loading' : 'more'))}</button>` : '';
  const legSort = st.legKs.includes(B.sort) || B.sort === 'ct' || B.sort === 'gt';
  if (podh) podh.innerHTML = pod; // the podium stands above the search (the rework's top of a race)
  host.innerHTML = `<div class="rsb-table${V.q ? ' rsb-q' : ''}${legSort && !V.q ? ' rsb-legsort' : ''}" data-cssv="${_cssv({ '--rsb-cols': V.q ? '44px minmax(0,1fr) 92px 16px' : `44px minmax(0,1fr) ${colKs.map(() => '84px').join(' ')}${st.ct ? ' 84px' : ''}${st.gt ? ' 84px' : ''}${st.p ? ' 104px' : ''}${st.lc ? ' 56px' : ''} 92px 84px 16px` })}">${head}<ul class="rsb-list">${V.rows.map((x) => _rsbRowHtml(x, V)).join('')}</ul></div>${more}`;
}
// The legs a wide screen gives a column each: every one, unless the race has too many (a marathon's mats stay in the opened row).
function _rsbColKs(st) { return st.legKs.length > 5 ? [] : st.legKs; }
function _rsbRowHtml(x, V) {
  const B = S._rsb, r = x.r, c = B.d.contests.find((y) => y.k === r.k), st = B.d.stats[r.k], open = B.open === String(r.i);
  const legSort = !V.q && (st.legKs.includes(B.sort) || B.sort === 'ct' || B.sort === 'gt');
  const sub = [V.q ? `<bdi>${esc(_rsbCName(c))}</bdi>` : '', r.b ? `${esc(_rsfT('bib'))} <bdi dir="ltr">${esc(r.b)}</bdi>` : '', r.ag ? `<bdi dir="ltr">${esc(r.ag)}</bdi>` : (c.team ? esc(_rsfT('team')) : ''), r.nat ? `<bdi>${esc(_rsbNat(r.nat))}</bdi>` : '', _rsbWith(r)].filter(Boolean).join(' · ');
  const cols = V.q ? '' : _rsbColKs(st).map((k) => { const L = r.legs.find((y) => y.k === k); return `<span class="rsb-c${B.sort === k ? ' rsb-c-on' : ''}" dir="ltr">${esc(L ? L.t : '')}</span>`; }).join('')
    + (st.ct ? `<span class="rsb-c${B.sort === 'ct' ? ' rsb-c-on' : ''}" dir="ltr">${esc(r.ct)}</span>` : '') + (st.gt ? `<span class="rsb-c${B.sort === 'gt' ? ' rsb-c-on' : ''}" dir="ltr">${esc(r.gt)}</span>` : '') + (st.p ? `<span class="rsb-c${B.sort === 'p' ? ' rsb-c-on' : ''}" dir="ltr">${esc(r.p)}</span>` : '') + (st.lc ? `<span class="rsb-c${B.sort === 'lc' ? ' rsb-c-on' : ''}" dir="ltr">${esc(r.lc ? String(r.lc) : '')}</span>` : '');
  const gap = V.q ? '' : `<span class="rsb-c rsb-c-gap" dir="ltr">${esc(_rsbGap(_rsbSec(r.t), st.win ? _rsbSec(st.win.t) : Infinity))}</span>`;
  return `<li class="rsb-row${open ? ' rsb-open' : ''}" data-i="${r.i}"><button type="button" class="rsb-row-b" aria-expanded="${open}" data-on-click="${_on('_rsbToggle', String(r.i))}">
      <span class="rsb-place${x.p && x.p <= 3 ? ' rsb-top' : ''}">${esc(String(x.p || '–'))}</span>
      <span class="rsb-rt"><strong><bdi>${esc(r.n)}</bdi></strong><span class="rsb-sub">${sub}</span></span>${cols}
      ${legSort ? `<span class="rsb-time rsb-time-leg rsb-c-on" dir="ltr">${esc(_rsbSortT(r, B.sort))}</span>` : ''}<span class="rsb-time rsb-time-fin${!legSort && !V.q ? ' rsb-c-on' : ''}" dir="ltr">${esc(r.t)}</span>${gap}${_rsfIc('go', 14, 1)}</button>${open ? _rsbDetail(r, c) : ''}</li>`;
}
// A doubles partner, said beside the athlete ("with Olivia Sutton").
function _rsbWith(r) { return r.w ? esc(_rsfT('withP')).replace('{n}', `<bdi>${esc(r.w)}</bdi>`) : ''; }
// A finisher, opened: the places, the gaps, the legs (each against the field) and the ways out.
function _rsbDetail(r, c) {
  const B = S._rsb, st = B.d.stats[r.k], A = r.ag ? st.ag[r.ag] : null;
  const me = _rsbSec(r.t), gap = _rsbGap(me, st.win ? _rsbSec(st.win.t) : Infinity);
  const gapAg = !c.team && A && A.n > 1 ? _rsbGap(me, A.win) : '';
  const tot = r.legs.reduce((a, L) => a + (Number.isFinite(_rsbSec(L.t)) ? _rsbSec(L.t) : 0), 0);
  const bar = tot ? `<div class="rsb-bar" aria-hidden="true">${r.legs.map((L) => { const s = _rsbSec(L.t); return Number.isFinite(s) ? `<span class="rsb-seg ${esc(_rsbLegCls(L.k, c))}" data-cssv="${_cssv({ '--rsb-f': String(s) })}"></span>` : ''; }).join('')}</div>
    <div class="rsb-key">${r.legs.map((L) => `<span><i class="rsb-dot ${esc(_rsbLegCls(L.k, c))}"></i>${esc(_rsbLegName(L.k))}</span>`).join('')}</div>` : '';
  const rank = (label, p) => (p ? `<div class="rsb-rank"><span>${esc(label)}</span><strong dir="ltr">${esc(String(p))}</strong></div>` : ''); // a place, never "of N" (no head counts)
  // the strongest leg: the best place on a leg, when the places tell two legs apart (a transition is not a leg one is strong
  // on, and a kilometre mark's place is the race's place there)
  const ranked = r.legs.filter((L) => L.r && !/^t[12]$/.test(L.k) && !/^km/.test(L.k)), bestR = ranked.length > 1 ? Math.min(...ranked.map((L) => L.r)) : 0;
  const strong = bestR && ranked.filter((L) => L.r === bestR).length === 1 ? ranked.find((L) => L.r === bestR).k : '';
  const legLi = (L) => {
    const F = st.legs[L.k], s = _rsbSec(L.t), d = F && Number.isFinite(s) && F.n > 1 ? s - F.avg : 0;
    const bits0 = [L.r ? `${esc(_rsfT('overall'))} <bdi dir="ltr">${L.r}</bdi>` : '', L.ar && !c.team ? `${esc(_rsfT('ag'))} <bdi dir="ltr">${L.ar}</bdi>` : '',
      d ? `<span class="${d < 0 ? 'rsb-up' : 'rsb-down'}">${esc(_rsfT(d < 0 ? 'faster' : 'slower').replace('{t}', _rsbHms(Math.abs(d))))}</span>` : ''].filter(Boolean);
    if (L.cum) bits0.push(`${esc(_rsfT('atMat'))} <bdi dir="ltr">${esc(L.cum)}</bdi>`);
    return `<li class="rsb-leg"><span class="rsb-leg-n"><i class="rsb-dot ${esc(_rsbLegCls(L.k, c))}"></i>${esc(_rsbLegName(L.k))}${strong === L.k ? `<em class="rsb-best">${esc(_rsfT('best'))}</em>` : ''}</span>
      <span class="rsb-leg-p" dir="ltr">${esc(L.pace)}</span><span class="rsb-leg-t" dir="ltr">${esc(L.t)}</span>${bits0.length ? `<span class="rsb-leg-r">${bits0.join(' · ')}</span>` : ''}${_rsbLapsHtml(r, c, L.k)}</li>`;
  };
  const cert = c.cert && r.x ? c.cert.replace('{x}', encodeURIComponent(r.x)) : '';
  const dAvg = st.avg && Number.isFinite(me) && st.n > 1 ? me - st.avg : 0;
  // a run's facts: [label, value, a word (not a number)]
  const chipS = _rsbSec(r.ct), facts = [];
  if (r.ct) { facts.push([_rsfT('gun'), r.t], [_rsfT('chip'), r.ct]); }
  else if (r.gt) { facts.push([_rsfT('chip'), r.t], [_rsfT('gun'), r.gt]); }
  if (r.lc) facts.push([_rsfT('lapsC'), c.lc ? _rsfT('lapsOf').replace('{n}', String(r.lc)).replace('{m}', String(c.lc)) : String(r.lc), !!c.lc]);
  if (r.p) facts.push([_rsfT('pace'), r.p]);
  if (r.sp) facts.push([_rsfT('speed'), r.sp]);
  if (r.h1) facts.push([_rsfT('h1'), r.h1]);
  if (r.h2) facts.push([_rsfT('h2'), r.h2]);
  if (r.st) facts.push([_rsfT('startAt'), r.st]);
  if (r.ft) facts.push([_rsfT('finAt'), r.ft]);
  if (c.at && Number.isFinite(me)) {
    const s0 = Number.isFinite(chipS) && chipS <= me ? _rsbClock(c.at, me - chipS) : '', f0 = _rsbClock(c.at, me);
    if (s0) facts.push([_rsfT('startAt'), s0]);
    if (f0) facts.push([_rsfT('finAt'), f0]);
  }
  if (r.nat) facts.push([_rsfT('nat'), _rsbNat(r.nat), true]);
  return `<div class="rsb-det">
    <div class="rsb-ranks">${rank(_rsfT('overall'), r.r)}${r.g ? rank(_rsfT('gender'), r.gr) : ''}${r.ag || r.an ? rank(_rsfT('ag'), r.ar) : ''}${gap ? rank(_rsfT('behind'), gap) : ''}${gapAg ? rank(_rsfT('behindAg'), gapAg) : ''}</div>
    ${dAvg ? `<p class="rsb-sum"><span class="${dAvg < 0 ? 'rsb-up' : 'rsb-down'}">${esc(_rsfT(dAvg < 0 ? 'faster' : 'slower').replace('{t}', _rsbHms(Math.abs(dAvg))))}</span></p>` : ''}
    ${r.tm || r.w ? `<p class="rsb-sum rsb-pair">${[r.tm ? `<bdi>${esc(r.tm)}</bdi>` : '', _rsbWith(r)].filter(Boolean).join(' · ')}</p>` : ''}
    ${facts.length ? `<dl class="rsb-facts">${facts.map((x) => `<div><dt>${esc(x[0])}</dt><dd${x[2] ? '' : ' dir="ltr"'}>${x[2] ? `<bdi>${esc(x[1])}</bdi>` : esc(x[1])}</dd></div>`).join('')}</dl>` : ''}
    ${bar}
    ${r.legs.length ? `<ul class="rsb-legs" aria-label="${esc(_rsfT('leg'))}">${r.legs.map(legLi).join('')}</ul>` : ''}
    ${_rsbClaimHtml(r, c)}
    <div class="rsb-outs">${Number.isFinite(me) || r.legs.length ? `<button type="button" class="btn-secondary btn-sm rsb-cmp-b" aria-pressed="${B.cmp === r.i}" data-on-click="${_on('_rsbCmp', String(r.i))}">${_rsbIcC(14)} ${esc(_rsfT('cmp'))}</button>` : ''}${cert ? `<a class="btn-secondary rsb-cert" href="${esc(cert)}" target="_blank" rel="noopener noreferrer">${_rsfIc('doc', 16)} ${esc(_rsfT('cert'))}</a>` : ''}
      ${c.link ? `<a class="rsb-org" href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">${_rsfIc('chain', 14)} ${esc(_rsfT('seeOrg'))}</a>` : ''}</div>
  </div>`;
}

// ── My results: only the account owner's own (Account › Results, the Results section, 2026-12-08) ────────────────────
// The user: "in my account page change results to show only personal results that the account owner did". The page draws
// in the account page itself (#rsl-acc, _rsmAcc): their year (races finished this year, km this year from the year
// board, the best overall place this year), personal bests, their place on each leaderboard (my_board_places; a place
// opens Results › Leaderboards on that board), each of their results newest first (opening the board on their row) and
// "Is this you?" (Results › Races, to find a race). Nobody else's posts. my_results: each linked (or asked-for, waiting)
// row with its post and contest. S._rsm: {id, at, items | signin}; S._rsmP: {id, at, places, member | signin}.
function _rsmAcc(host) { S._rsmHost = host || null; _rsmPaint(); _rsmLoad(false); _rsmPlaces(false); }
async function _rsmLoad(force) {
  const c = _rsfCust(); if (!c) return;
  const M = S._rsm && S._rsm.id === c.id ? S._rsm : null;
  if ((!force && M && Date.now() - M.at < 6e4) || S._rsmBusy) return;
  S._rsmBusy = true;
  let r; try { r = await sb.rpc('my_results', _rsfTok()); } catch (e) { r = { error: e }; }
  S._rsmBusy = false;
  const d = r && !r.error ? r.data : null;
  if (d && d.ok) S._rsm = { id: c.id, at: Date.now(), items: Array.isArray(d.items) ? d.items.filter((x) => x && x.row && x.result && x.contest) : [] };
  else if (d && d.error === 'signin') S._rsm = { id: c.id, at: Date.now(), items: [], signin: true };
  else if (!M) S._rsm = { id: c.id, at: 0, items: [], fail: true }; // a failed read with no copy: said, with Try again (not "no results")
  _rsmPaint();
}
async function _rsmPlaces(force) {
  const c = _rsfCust(); if (!c) return;
  const P = S._rsmP && S._rsmP.id === c.id ? S._rsmP : null;
  if ((!force && P && Date.now() - P.at < 6e4) || S._rsmPBusy) return;
  S._rsmPBusy = true;
  let r; try { r = await sb.rpc('my_board_places', _rsfTok()); } catch (e) { r = { error: e }; }
  S._rsmPBusy = false;
  const d = r && !r.error ? r.data : null;
  if (d && d.ok) S._rsmP = { id: c.id, at: Date.now(), member: d.member !== false, places: Array.isArray(d.places) ? d.places.filter((p) => p && p.board && p.r != null) : [] };
  else if (d && d.error === 'signin') S._rsmP = { id: c.id, at: Date.now(), places: [], signin: true };
  else if (!P) S._rsmP = { id: c.id, at: 0, places: [], fail: true };
  _rsmPaint();
}
function _rsmPaint() {
  const host = S._rsmHost; if (!host || !host.isConnected) return;
  const c = _rsfCust(), M = c && S._rsm && S._rsm.id === c.id ? S._rsm : null, P = c && S._rsmP && S._rsmP.id === c.id ? S._rsmP : null;
  if (!c || (M && M.signin) || (P && P.signin)) { host.innerHTML = _rsfSignHtml(); return; }
  if (!M || !P) { const sk = _rsfDep().skel; host.innerHTML = sk ? sk() : ''; return; }
  if (M.fail) { host.innerHTML = `<div class="rsl-note" role="alert">${esc(_rsfT('errLoad'))} <button type="button" class="btn-secondary rsl-retry" data-on-click="${_on('_rsmAgain')}">${esc(_rsfT('retry'))}</button></div>`; return; }
  const day = (x) => String((x.result && x.result.date) || ''), items = M.items.slice().sort((a, b) => day(b).localeCompare(day(a))), linked = items.filter((x) => x.status === 'linked');
  host.innerHTML = `<div class="rsm rsm-acc">
    ${_rsmYearHtml(linked, P)}
    ${_rsmPbHtml(linked)}
    ${P.fail ? `<div class="rsl-note" role="alert">${esc(_rsfT('errLoad'))} <button type="button" class="btn-secondary rsl-retry" data-on-click="${_on('_rsmAgain')}">${esc(_rsfT('retry'))}</button></div>` : _rsmPlacesHtml(P)}
    <section class="rsm-sec" aria-labelledby="rsm-mine-h"><h3 class="rsm-h3" id="rsm-mine-h">${esc(_rsfT('myRaces'))}</h3>
      ${items.length ? `<ul class="rsm-list">${items.map(_rsmCard).join('')}</ul>` : _rsfNone('noMine', 'trophy')}</section>
    <section class="rsm-you" aria-labelledby="rsm-you-h"><h3 class="rsm-h3" id="rsm-you-h">${esc(_rsfT('isYou'))}</h3><p>${esc(_rsfT('isYouT'))}</p>
      <button type="button" class="btn-secondary" data-on-click="${_on('_rsmFind')}">${_rsbIcS(16)} ${esc(_rsfT('findRace'))}</button></section>
  </div>`;
}
// The year so far (Riyadh's calendar): only the account's own numbers, and only those it has.
function _rsmYearHtml(linked, P) {
  const y = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 4), W = window._dbdWords;
  const yr = linked.filter((x) => String(x.result.date || '').slice(0, 4) === y);
  const km = P.places.find((p) => p.board === 'year'), best = yr.filter((x) => x.contest.team !== true).map((x) => _rsbN(x.row.r)).filter(Boolean);
  const cell = (k, v) => `<div class="rsb-stat"><span>${esc(_rsfT(k))}</span><strong dir="ltr">${esc(v)}</strong></div>`;
  const cells = (yr.length ? cell('yRaces', String(yr.length)) : '') + (km && Number(km.v) > 0 && W ? cell('yKm', W.fig('km', km.v)) : '') + (best.length ? cell('yBest', '#' + Math.min(...best)) : '');
  return cells ? `<section class="rsm-yr" aria-labelledby="rsm-yr-h"><h3 class="rsm-h3" id="rsm-yr-h">${esc(_rsfT('yearH').replace('{n}', y))}</h3><div class="rsb-stats">${cells}</div></section>` : '';
}
function _rsmPlacesHtml(P) {
  const W = window._dbdWords; if (!W || !P.places.length) return '';
  const L = P.places.filter((p) => W.boards.includes(p.board)).sort((a, b) => W.boards.indexOf(a.board) - W.boards.indexOf(b.board));
  if (!L.length) return '';
  return `<section class="rsm-sec" aria-labelledby="rsm-pl-h"><h3 class="rsm-h3" id="rsm-pl-h">${esc(_rsfT('placesH'))}</h3><ul class="rsm-pll">${L.map((p) => `<li><button type="button" class="rsm-plb" data-on-click="${_on('_rsmBoard', String(p.board))}">
      <span class="rsm-plr" dir="ltr">#${esc(String(p.r))}</span><span class="rsm-pln">${esc(W.name(p.board))}</span><span class="rsm-plv" dir="ltr">${esc(W.fig(p.unit || W.unit(p.board), p.v, null))}</span>${_rsfIc('go', 14, 1)}</button></li>`).join('')}</ul></section>`;
}
function _rsmAgain() { if (S._rsm && S._rsm.fail) S._rsm = null; if (S._rsmP && S._rsmP.fail) S._rsmP = null; _rsmPaint(); _rsmLoad(true); _rsmPlaces(true); }
function _rsmBoard(b) { const f = _rsfDep().board; if (f) f(String(b)); }
function _rsmFind() { const f = _rsfDep().races; if (f) f(); }
function _rsmClass(C) { return (S.lang === 'ar' && _rsbS(C.d_ar, 60)) || _rsbS(C.d, 60) || (S.lang === 'ar' && _rsbS(C.name_ar)) || _rsbS(C.name); }
function _rsmLegs(x) { const L = x.row.legs && typeof x.row.legs === 'object' ? x.row.legs : {}; return (x.contest.team === true ? (Array.isArray(x.legs) ? x.legs : []) : Object.keys(L)).filter((k) => Array.isArray(L[k])).sort((a, b) => _rsbLegAt(a) - _rsbLegAt(b)); }
function _rsmCard(x) {
  const R = x.result, C = x.contest, r = x.row, team = C.team === true, wait = x.status === 'claimed', legs = team ? _rsmLegs(x) : [];
  const one = legs.length === 1 ? r.legs[legs[0]] : null, dt = _rsfDate(R.date);
  const place = one ? _rsbN(one[2]) : _rsbN(r.r); // no "of N" on the account's own page (the owner's rule: no counts of people)
  return `<li class="rsm-li"><button type="button" class="rsm-card" data-on-click="${_on('_rsmOpen', String(R.id), _rsbS(r.id, 40))}">
      <span class="rsb-place${place && place <= 3 ? ' rsb-top' : ''}">${esc(String(place || '–'))}</span>
      <span class="rsb-rt"><strong><bdi>${esc(_rsfPick(R, 'event', 'event_ar'))}</bdi></strong>
        <span class="rsb-sub"><bdi>${esc((S.lang === 'ar' && _rsbS(C.name_ar)) || _rsbS(C.name))}</bdi>${dt ? ` · <bdi>${esc(dt)}</bdi>` : ''}</span>
        ${team ? `<span class="rsb-sub"><bdi>${esc(_rsbS(r.n))}</bdi>${legs.length ? ` · ${legs.map((k) => `${esc(_rsbLegName(k))} <bdi dir="ltr">${esc(_rsbS(r.legs[k][0], 20))}</bdi>`).join(' · ')}` : ''}</span>` : ''}
        ${wait ? `<span class="rsm-wait">${esc(_rsfT('wait'))}</span>` : ''}</span>
      <span class="rsb-time" dir="ltr">${esc(one ? _rsbS(one[0], 20) : _rsbS(r.t, 20))}</span>${_rsfIc('go', 14, 1)}</button>
    ${wait ? `<button type="button" class="btn-secondary btn-sm rsm-cancel" data-on-click="${_on('_rsmCancel', String(x.link))}">${esc(_rsfT('claimCancel'))}</button>` : ''}</li>`;
}
// The best finish (their own races, not a relay's) and the best of each leg (a relay's own legs too), per distance.
function _rsmPbHtml(linked) {
  const G = new Map();
  for (const x of linked) {
    const cls = _rsmClass(x.contest), ev = _rsfPick(x.result, 'event', 'event_ar'), g = G.get(cls) || { fin: null, legs: {} }; G.set(cls, g);
    if (x.contest.team !== true) { const s = _rsbSec(x.row.t); if (Number.isFinite(s) && (!g.fin || s < g.fin.s)) g.fin = { s, t: _rsbS(x.row.t, 20), ev }; }
    for (const k of _rsmLegs(x)) { const t = _rsbS(x.row.legs[k][0], 20), s = _rsbSec(t); if (Number.isFinite(s) && (!g.legs[k] || s < g.legs[k].s)) g.legs[k] = { s, t, ev }; }
  }
  const cell = (label, b) => `<div class="rsb-stat"><span>${esc(label)}</span><strong dir="ltr">${esc(b.t)}</strong><small><bdi>${esc(b.ev)}</bdi></small></div>`;
  const rows = [...G].map(([cls, g]) => { const ks = Object.keys(g.legs).sort((a, b) => _rsbLegAt(a) - _rsbLegAt(b));
    return g.fin || ks.length ? `<div class="rsm-pb"><h4><bdi>${esc(cls)}</bdi></h4><div class="rsb-stats rsm-pb-g">${g.fin ? cell(_rsfT('finish'), g.fin) : ''}${ks.map((k) => cell(_rsbLegName(k), g.legs[k])).join('')}</div></div>` : ''; }).join('');
  return rows ? `<div class="rsm-pbs"><h3 class="rsm-h3">${esc(_rsfT('pbs'))}</h3>${rows}</div>` : '';
}
function _rsmOpen(rid, row) { _rsbGo(String(rid), null, { row: String(row || ''), how: 'mine' }); }
async function _rsmCancel(link) {
  if (S._rsmCancelBusy) return;
  S._rsmCancelBusy = true;
  let r; try { r = await sb.rpc('result_claim_cancel', { ..._rsfTok(), p_link: Number(link) }); } catch (e) { r = { error: e }; } finally { S._rsmCancelBusy = false; }
  const d = r && !r.error ? r.data : null, c = _rsfCust();
  if (d && d.ok) { if (S._rsm) { S._rsm.items = S._rsm.items.filter((x) => String(x.link) !== String(link)); _rsmPaint(); } _rsmLoad(true); return; } // read again: staff may have answered it first
  if (d && d.error === 'signin' && c) { S._rsm = { id: c.id, at: Date.now(), items: [], signin: true }; _rsmPaint(); return; }
  if (typeof toast === 'function') toast(_rsfT('eCancel'), 'error');
}
// ── After a race: one pop-up for those who raced (the owner, 2026-12-25; migration 20261227180000) ─────────────────────
// R, customer_race_news's `race`: {why: result | post | medal | all, post (a card), links (the account's results in it), medal,
// rids, lids, slugs}. Their own place and time, the medal with Share, and a button to the next race they may book (none open: no
// button). With no linked result, Find your result. `all` is a post staff show to everyone: the announcement as it was. The page's
// _rslRead puts it in the queue of pop-ups (_popq 'race'): _rsfRaceOk is asked first, _rsfRaceReady has what it draws, then it opens
// and the account remembers (_rslSeen), so it never opens twice, on this phone or another.
const RSF_RACES = ['vlap', 'arena', 'defe5k', 'rm10k', 'ktri', 't100r'];
const RSF_CHEER = { defe_5k: 'cq_bdg_dfe_', rm_buildup: 'cq_bdg_rmb_', victory_lap: 'cq_bdg_vl_', victory_lap_2: 'cq_bdg_vl2_' }; // where a phone kept that Account's own pop-up had shown it
function _rsfMedal(R) {
  const m = R && R.medal, c = _rsfCust(); if (!m || !m.slug || !c) return null;
  const i = _mrBadgeList(c).findIndex((x) => x.on && (x.b.slug === m.slug || (x.lv && x.lv.some((y) => y.on && y.b.slug === m.slug))));
  return i < 0 && !m.given ? null : { m, i }; // one the app works out counts only when the app says so (a ride not marked paid earns none)
}
function _rsfMedalKey(m, c) { return m.given ? ['cq_bdg_seen_' + c.id, String(Date.parse(m.at || ''))] : [RSF_CHEER[m.slug] + c.id, '1']; }
function _rsfRaceOk(R) {
  const c = _rsfCust(); if (!R || !c) return false;
  if (R.why !== 'medal') return !!R.post;
  const M = _rsfMedal(R); if (!M) return false;
  let old = false; try { const [k, v] = _rsfMedalKey(M.m, c); old = localStorage.getItem(k) === v; } catch (_) {}
  if (old) _rslSeen({ p_medals: R.slugs }); // Account showed it on this phone before the account could remember
  return !old;
}
// A medal staff gave is shared from the account's own list, which may not be read yet: waited for, five seconds at most.
async function _rsfRaceReady(R) {
  const c = _rsfCust(); if (!c || !R.medal || !R.medal.given) return true;
  _bdgMineLoad(c);
  for (let n = 0; n < 25 && S._bdgMine && S._bdgMine.busy; n++) await new Promise((r) => setTimeout(r, 200));
  return true;
}
// The next race this account may book: open now, with places, not held already.
function _rsfNextRace() {
  const c = _rsfCust(), held = _hxHeld(c);
  return allSessions().filter((x) => RSF_RACES.includes(_rideKind(x)) && _sessLive(x) && !_sessPastDay(x) && !_sessEnded(x) && _bwOpen(x) && !_sessWl(x) && (_isApprovalRide(x) || spotsLeft(x.id) > 0)
    && _infoShowSess(x) && _sgOk(x, c) && !held.has(x.id) && !_wasRejectedFor(x.id) && !(_isT1(x) && !_t1On()) && !(_isBu(x) && _buUnderAge(c, x))).sort(_sessOrder)[0] || null;
}
function _rsfLinkRow(x) {
  if (!x || !x.row || !x.contest) return '';
  const C = x.contest, r = x.row, legs = C.team === true ? _rsmLegs(x) : [], place = _rsbN(r.r); // the place, never "of N" (no head counts)
  return `<div class="rsb-you-row rsl-linked-row"><span class="rsb-place${place && place <= 3 ? ' rsb-top' : ''}">${esc(String(place || '–'))}</span>
      <span class="rsb-rt"><strong><bdi>${esc(_rsbS(r.n))}</bdi></strong><span class="rsb-sub"><bdi>${esc((S.lang === 'ar' && _rsbS(C.name_ar)) || _rsbS(C.name))}</bdi></span>
        ${legs.length ? `<span class="rsb-sub">${esc(_rsfT('yourLegs'))}: ${legs.map((k) => `${esc(_rsbLegName(k))} <bdi dir="ltr">${esc(_rsbS(r.legs[k][0], 20))}</bdi>`).join(' · ')}</span>` : ''}</span>
      <span class="rsb-time" dir="ltr">${esc(_rsbS(r.t, 20))}</span></div>`;
}
function _rsfRacePop(R) {
  const m = document.getElementById('confirm-modal'), c = _rsfCust(); if (!m || !c) return;
  const P = R.post, M = _rsfMedal(R), L = (Array.isArray(R.links) ? R.links : []).slice(0, 3), rows = L.map(_rsfLinkRow).join('');
  _rslSeen({ p_rids: R.rids, p_links: R.lids, p_medals: M ? R.slugs : [] });
  if (M) try { const [k, v] = _rsfMedalKey(M.m, c); if (!M.m.given || Number(v) > (Number(localStorage.getItem(k)) || 0)) localStorage.setItem(k, v); } catch (_) {}
  if (R.why === 'all') { _rsfOpen(Number(P.id), P); return; }
  const b = M ? M.m : null, nx = _rsfNextRace(), dt = _rsfDate(P ? P.date : b.at), ev = P ? _rsfPick(P, 'event', 'event_ar') : '';
  const btn = (cls, on, w, ic) => `<button type="button" class="${cls}" data-on-click="${on}">${ic || ''}<span>${esc(w)}</span></button>`;
  const go = !P ? '' : rows ? btn('btn-primary rsl-mine', _on('_rsfPopGo', String(P.id), _rsbS(L[0].row.id, 40)), _rsfT('seeMine'))
    : P.detailed ? btn('btn-primary rsl-find', _on('_rsfPopGo', String(P.id), ''), _rsfT('find'), _rsbIcS(18)) : btn('btn-primary rsl-see', _on('_rsfPopGo', String(P.id), ''), _rsfT('all'));
  S._rslShow = { id: 'race' };
  m.style.display = 'block';
  m.innerHTML = `<div class="modal-backdrop cm-backdrop" data-on-click="${_on('_on_rsf_bd', _EV, _EL)}">
    <div class="confirm-box cm-box rsl-box rsl-race" role="dialog" aria-modal="true" aria-labelledby="rsl-pop-t">
      <div class="chrome-dh10"><div class="chrome-dt" id="rsl-pop-t"><bdi>${esc(P ? _rsfPick(P, 'title', 'title_ar') : _bdgName(b))}</bdi></div>
        <button type="button" data-on-click="${_on('_rsfClose')}" aria-label="${esc(_rsfT('close'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="rsl-pop-body">${ev || dt ? `<div class="rsl-ev">${_rsfIc('flag', 16)} ${ev ? `<bdi>${esc(ev)}</bdi>` : ''}${ev && dt ? ' · ' : ''}${dt ? `<bdi>${esc(dt)}</bdi>` : ''}</div>` : ''}
        ${b ? `<div class="rsl-race-md">${_bdgMedal(b.icon, _bdgCol(b), 'badge-pop-ic')}${P ? `<div class="badge-pop-nm">${esc(_bdgName(b))}</div>` : ''}${b.note ? `<div class="badge-pop-note"><bdi>${esc(b.note)}</bdi></div>` : ''}</div>` : ''}
        ${rows}</div>
      <div class="rsl-race-acts">${go}
        ${M && M.i >= 0 ? btn(`${go ? 'btn-secondary' : 'btn-primary'} rsl-race-shr`, _on('_rsfRaceShr', b.slug), t('tcShare'), _rsfIc('share', 16)) : ''}
        ${nx ? btn('btn-secondary rsl-race-next', _on('_rsfNextGo', nx.id), _evName(nx) + ' · ' + _bookOnTxt(nx)) : ''}
        ${btn('btn-secondary rsl-ok', _on('_rsfClose'), _rsfT('close'))}</div>
    </div></div>`;
  try { const f = m.querySelector('.rsl-race-acts button'); if (f) f.focus({ preventScroll: true }); } catch (_) {}
}
function _rsfPopGo(id, row) { _rsbGo(String(id), null, { row: String(row || ''), how: 'pop' }); }
function _rsfRaceShr(slug) {
  const M = _rsfMedal({ medal: { slug } }); if (!M) return;
  _rsfClose(); _shrLoad({ kind: 'badge', i: M.i });
}
function _rsfNextGo(id) { _rsfClose(); _featOpen(String(id)); }

window._rsfRaceOk = _rsfRaceOk;
window._rsfRaceReady = _rsfRaceReady;
window._rsfRacePop = _rsfRacePop;
window._rsbGo = _rsbGo; // staff: the board as riders see it (staff-results.js)
window._rsfPage = _rsfPage;
window._rsfOpen = _rsfOpen;
window._rsfRaces = _rsfRaces; // Results › Races (2026-12-08)
window._rsmAcc = _rsmAcc; // Account › Results: My results (2026-12-08)

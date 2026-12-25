// Staff: a race's whole results and the accounts they belong to (People > Results > Results and links; the user,
// 2026-12-06: "add a way to link each account with he's/she's ranking and record from the list add me the ability as
// staff to do that ... give me high customizability and ability to modify and link results, and for team results allow me
// to link the whole team to the person but only his leg/part of the race"; migration 20261207003000). Three parts:
//   - Finishers (was Links until 2026-12-10): riders' asks ("This is me") to approve or decline; proposals the page works out on the device (a finisher
//     and an account of the same name, with whether the account booked the race and whether its gender and age fit the
//     row), confirmed one by one or all the sure ones at once (nothing links itself); then every finisher with the
//     account(s) linked to it and Link / Unlink (an individual's row holds one account; a team's row any number, each
//     with the legs that are theirs). The badge a linked result gives is picked here.
//   - Results: every row and contest edited by hand (name, bib, contest, age group, gender, times, places, each leg),
//     rows added and removed, places worked out again from the times. Rows keep their id, so links stay.
//   - Import: a whole race from its raceresult.com page (functions/api/results-import.js reads the organiser's lists)
//     or from a spreadsheet's copy.
// A file of its own, fetched when the manager first opens; the build stamps its address (RSXM_V). What it takes from
// the page comes in window._rsxmDeps (app.src.html _rsxLinks). Its words are here, in eleven languages (RXM_LANGS).
// No style="..." in the markup (the page's policy refuses it): a run-time value goes in data-cssv.
// Since the Results rework (2026-12-10) the file is fetched when the section opens and also draws the list of posts as a
// table (_rsxlHtml), the master search, the Waiting inbox, a race's Finishers table with its bulk actions, the three
// dots pop-ups (tiles) and the exports: the names _rz*, the classes .rzt-* .rzl-* .rzs-* .rzi-* .rzf-* .rzg-* .rzp-*.
// NAMES: every top-level name here is a global beside the page's own. _rxIn and _rxView were the report viewer's too and
// replaced them once this file had loaded (reports then opened nothing): they are _rxInp and _rxSee, and a test checks
// that no function here bears a name the page has.
/* global S, sb, esc, _on, _EL, _P */
const RXM_LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms'];
const RXM_T = {
  back: ['All posts', 'كل المنشورات', 'Toutes les publications', 'Todas las publicaciones', 'Todas as publicações', 'تمام پوسٹس', 'सभी पोस्ट', 'Lahat ng post', 'सबै पोस्ट', 'সব পোস্ট', 'Semua siaran'],
  links: ['Links', 'الربط', 'Liens', 'Vínculos', 'Ligações', 'لنکس', 'लिंक', 'Mga link', 'लिङ्क', 'লিংক', 'Pautan'],
  results: ['Results', 'النتائج', 'Résultats', 'Resultados', 'Resultados', 'نتائج', 'परिणाम', 'Mga resulta', 'नतिजा', 'ফলাফল', 'Keputusan'],
  imp: ['Import', 'استيراد', 'Importer', 'Importar', 'Importar', 'امپورٹ', 'आयात', 'I-import', 'आयात', 'ইমপোর্ট', 'Import'],
  view: ['See as riders do', 'عرض كما يراه العملاء', 'Voir comme les clients', 'Ver como los clientes', 'Ver como os clientes', 'گاہکوں کی طرح دیکھیں', 'ग्राहकों की तरह देखें', 'Tingnan gaya ng mga customer', 'ग्राहकले जस्तै हेर्नुहोस्', 'গ্রাহকের মতো দেখুন', 'Lihat seperti pelanggan'],
  noDb: ['Linking needs a database update that has not been applied yet.', 'الربط يحتاج تحديثاً لقاعدة البيانات لم يُطبَّق بعد.', 'La liaison nécessite une mise à jour de la base de données qui n’a pas encore été appliquée.', 'La vinculación necesita una actualización de la base de datos que aún no se ha aplicado.', 'A ligação precisa de uma atualização da base de dados que ainda não foi aplicada.', 'منسلک کرنے کے لیے ڈیٹا بیس کی ایک اپ ڈیٹ درکار ہے جو ابھی لاگو نہیں ہوئی۔', 'लिंक करने के लिए डेटाबेस का एक अपडेट चाहिए जो अभी लागू नहीं हुआ है।', 'Kailangan ng pag-link ang update sa database na hindi pa nailalapat.', 'जोड्नका लागि डाटाबेसको अपडेट चाहिन्छ, जुन अझै लागू भएको छैन।', 'যুক্ত করার জন্য ডেটাবেসের একটি আপডেট দরকার, যা এখনও প্রয়োগ করা হয়নি।', 'Pemautan memerlukan kemas kini pangkalan data yang belum dilaksanakan.'],
  noRace: ['This post has no full results yet. Add them under Results or Import.', 'هذا المنشور لا يحتوي نتائج كاملة بعد. أضفها من النتائج أو الاستيراد.', 'Cette publication n’a pas encore de résultats complets. Ajoutez-les dans Résultats ou Importer.', 'Esta publicación aún no tiene resultados completos. Añádelos en Resultados o Importar.', 'Esta publicação ainda não tem resultados completos. Adicione-os em Resultados ou Importar.', 'اس پوسٹ میں ابھی مکمل نتائج نہیں ہیں۔ انہیں نتائج یا امپورٹ میں شامل کریں۔', 'इस पोस्ट में अभी पूरे परिणाम नहीं हैं। उन्हें परिणाम या आयात में जोड़ें।', 'Wala pang buong resulta ang post na ito. Idagdag ang mga ito sa Mga resulta o I-import.', 'यो पोस्टमा अझै पूरा नतिजा छैन। नतिजा वा आयातबाट थप्नुहोस्।', 'এই পোস্টে এখনও সম্পূর্ণ ফলাফল নেই। ফলাফল বা ইমপোর্ট থেকে যোগ করুন।', 'Siaran ini belum ada keputusan penuh. Tambahkannya di bawah Keputusan atau Import.'],
  badge: ['Badge given when a result is linked', 'الشارة التي تُمنح عند ربط نتيجة', 'Badge attribué quand un résultat est lié', 'Insignia que se da al vincular un resultado', 'Emblema atribuído ao ligar um resultado', 'نتیجہ منسلک ہونے پر دیا جانے والا بیج', 'परिणाम लिंक होने पर दिया जाने वाला बैज', 'Badge na ibinibigay kapag na-link ang resulta', 'नतिजा जोडिँदा दिइने ब्याज', 'ফলাফল যুক্ত হলে যে ব্যাজ দেওয়া হয়', 'Lencana diberi apabila keputusan dipautkan'],
  badgeNone: ['No badge', 'بدون شارة', 'Aucun badge', 'Sin insignia', 'Sem emblema', 'کوئی بیج نہیں', 'कोई बैज नहीं', 'Walang badge', 'ब्याज छैन', 'কোনো ব্যাজ নেই', 'Tiada lencana'],
  badgeSaved: ['Badge saved', 'تم حفظ الشارة', 'Badge enregistré', 'Insignia guardada', 'Emblema guardado', 'بیج محفوظ ہو گیا', 'बैज सहेजा गया', 'Na-save ang badge', 'ब्याज सेभ भयो', 'ব্যাজ সংরক্ষিত', 'Lencana disimpan'],
  claims: ['Waiting for your answer', 'بانتظار ردّك', 'En attente de votre réponse', 'Esperando tu respuesta', 'A aguardar a sua resposta', 'آپ کے جواب کا انتظار', 'आपके उत्तर की प्रतीक्षा', 'Naghihintay ng sagot mo', 'तपाईंको जवाफको प्रतीक्षामा', 'আপনার উত্তরের অপেক্ষায়', 'Menunggu jawapan anda'],
  approve: ['Approve', 'موافقة', 'Approuver', 'Aprobar', 'Aprovar', 'منظور کریں', 'स्वीकृत करें', 'Aprubahan', 'स्वीकृत गर्नुहोस्', 'অনুমোদন করুন', 'Luluskan'],
  decline: ['Decline', 'رفض', 'Refuser', 'Rechazar', 'Recusar', 'مسترد کریں', 'अस्वीकार करें', 'Tanggihan', 'अस्वीकार गर्नुहोस्', 'প্রত্যাখ্যান করুন', 'Tolak'],
  sugg: ['Suggested links', 'روابط مقترحة', 'Liens suggérés', 'Vínculos sugeridos', 'Ligações sugeridas', 'تجویز کردہ لنکس', 'सुझाए गए लिंक', 'Mga iminumungkahing link', 'सुझाइएका लिङ्क', 'প্রস্তাবিত লিংক', 'Pautan dicadangkan'],
  suggHelp: ['A finisher and an account with the same name. Check each one, then link it.', 'متسابق وحساب بالاسم نفسه. راجع كل اقتراح ثم اربطه.', 'Un classé et un compte du même nom. Vérifiez chacun, puis liez-le.', 'Un finalista y una cuenta con el mismo nombre. Revisa cada uno y luego vincúlalo.', 'Um classificado e uma conta com o mesmo nome. Verifique cada um e depois ligue-o.', 'ایک ہی نام کا مکمل کرنے والا اور اکاؤنٹ۔ ہر ایک کو دیکھیں، پھر منسلک کریں۔', 'एक ही नाम का फिनिशर और खाता। हर एक को जाँचें, फिर लिंक करें।', 'Isang nakatapos at isang account na magkapareho ang pangalan. Suriin ang bawat isa, saka i-link.', 'एउटै नामको फिनिसर र खाता। प्रत्येक जाँच्नुहोस्, अनि जोड्नुहोस्।', 'একই নামের একজন ফিনিশার ও একটি অ্যাকাউন্ট। প্রতিটি যাচাই করুন, তারপর যুক্ত করুন।', 'Seorang penamat dan satu akaun dengan nama yang sama. Semak setiap satu, kemudian pautkan.'],
  linkAll: ['Link the {0} sure ones', 'ربط الـ {0} المؤكدة', 'Lier les {0} sûrs', 'Vincular los {0} seguros', 'Ligar os {0} certos', '{0} یقینی منسلک کریں', '{0} पक्के लिंक करें', 'I-link ang {0} na sigurado', '{0} पक्का जोड्नुहोस्', '{0}টি নিশ্চিত যুক্ত করুন', 'Pautkan {0} yang pasti'],
  link: ['Link', 'ربط', 'Lier', 'Vincular', 'Ligar', 'منسلک کریں', 'लिंक करें', 'I-link', 'जोड्नुहोस्', 'যুক্ত করুন', 'Pautkan'],
  skip: ['Not them', 'ليس هو', 'Pas cette personne', 'No es esa persona', 'Não é essa pessoa', 'یہ وہ نہیں', 'यह वह नहीं', 'Hindi siya', 'यो उहाँ होइन', 'ইনি নন', 'Bukan dia'],
  rName: ['Same name', 'الاسم نفسه', 'Même nom', 'Mismo nombre', 'Mesmo nome', 'ایک ہی نام', 'वही नाम', 'Parehong pangalan', 'उही नाम', 'একই নাম', 'Nama sama'],
  rNear: ['Similar name', 'اسم مشابه', 'Nom proche', 'Nombre parecido', 'Nome parecido', 'ملتا جلتا نام', 'मिलता-जुलता नाम', 'Kahawig na pangalan', 'मिल्दोजुल्दो नाम', 'কাছাকাছি নাম', 'Nama serupa'],
  rBooked: ['Booked this race', 'حجز هذا السباق', 'A réservé cette course', 'Reservó esta carrera', 'Reservou esta prova', 'یہ ریس بک کی', 'यह दौड़ बुक की', 'Nag-book ng karerang ito', 'यो दौड बुक गरेको', 'এই রেস বুক করেছেন', 'Menempah perlumbaan ini'],
  rRace: ['Same contest', 'الفئة نفسها', 'Même catégorie', 'Misma categoría', 'Mesma categoria', 'ایک ہی زمرہ', 'वही श्रेणी', 'Parehong kategorya', 'उही श्रेणी', 'একই বিভাগ', 'Kategori sama'],
  rAge: ['Age fits', 'العمر مطابق', 'Âge cohérent', 'La edad coincide', 'Idade corresponde', 'عمر ملتی ہے', 'उम्र मेल खाती है', 'Tugma ang edad', 'उमेर मिल्छ', 'বয়স মেলে', 'Umur sepadan'],
  rAgeNo: ['Age does not fit', 'العمر غير مطابق', 'Âge incohérent', 'La edad no coincide', 'Idade não corresponde', 'عمر نہیں ملتی', 'उम्र मेल नहीं खाती', 'Hindi tugma ang edad', 'उमेर मिल्दैन', 'বয়স মেলে না', 'Umur tidak sepadan'],
  rGen: ['Gender fits', 'الجنس مطابق', 'Sexe cohérent', 'El género coincide', 'Género corresponde', 'جنس ملتی ہے', 'लिंग मेल खाता है', 'Tugma ang kasarian', 'लिङ्ग मिल्छ', 'লিঙ্গ মেলে', 'Jantina sepadan'],
  rGenNo: ['Gender differs', 'الجنس مختلف', 'Sexe différent', 'Género distinto', 'Género diferente', 'جنس مختلف ہے', 'लिंग अलग है', 'Iba ang kasarian', 'लिङ्ग फरक छ', 'লিঙ্গ আলাদা', 'Jantina berbeza'],
  rTwo: ['{0} accounts share this name', '{0} حسابات بهذا الاسم', '{0} comptes portent ce nom', '{0} cuentas tienen este nombre', '{0} contas têm este nome', '{0} اکاؤنٹس کا یہی نام ہے', '{0} खातों का यही नाम है', '{0} account ang may ganitong pangalan', '{0} खाताको यही नाम छ', '{0}টি অ্যাকাউন্টের এই একই নাম', '{0} akaun berkongsi nama ini'],
  all: ['All finishers', 'كل المتسابقين', 'Tous les classés', 'Todos los finalistas', 'Todos os classificados', 'تمام مکمل کرنے والے', 'सभी फिनिशर', 'Lahat ng nakatapos', 'सबै फिनिसर', 'সব ফিনিশার', 'Semua penamat'],
  search: ['Search by name, bib or account', 'ابحث بالاسم أو رقم الصدرية أو الحساب', 'Rechercher par nom, dossard ou compte', 'Buscar por nombre, dorsal o cuenta', 'Pesquisar por nome, dorsal ou conta', 'نام، بب نمبر یا اکاؤنٹ سے تلاش کریں', 'नाम, बिब नंबर या खाते से खोजें', 'Maghanap ayon sa pangalan, bib o account', 'नाम, बिब नम्बर वा खाताले खोज्नुहोस्', 'নাম, বিব নম্বর বা অ্যাকাউন্ট দিয়ে খুঁজুন', 'Cari mengikut nama, nombor bib atau akaun'],
  allC: ['All contests', 'كل الفئات', 'Toutes les catégories', 'Todas las categorías', 'Todas as categorias', 'تمام زمرے', 'सभी श्रेणियाँ', 'Lahat ng kategorya', 'सबै श्रेणी', 'সব বিভাগ', 'Semua kategori'],
  onlyUn: ['Not linked', 'غير مربوط', 'Non lié', 'Sin vincular', 'Não ligado', 'غیر منسلک', 'लिंक नहीं', 'Hindi naka-link', 'नजोडिएको', 'যুক্ত নয়', 'Tidak dipautkan'],
  onlyLn: ['Linked', 'مربوط', 'Lié', 'Vinculado', 'Ligado', 'منسلک', 'लिंक किया गया', 'Naka-link', 'जोडिएको', 'যুক্ত', 'Dipautkan'],
  everyone: ['Everyone', 'الكل', 'Tous', 'Todos', 'Todos', 'سب', 'सभी', 'Lahat', 'सबै', 'সব', 'Semua'],
  unlink: ['Unlink', 'إلغاء الربط', 'Délier', 'Desvincular', 'Remover ligação', 'لنک ہٹائیں', 'लिंक हटाएँ', 'Alisin ang link', 'लिङ्क हटाउनुहोस्', 'লিংক সরান', 'Nyahpaut'],
  unlinkSure: ['Tap again to unlink', 'اضغط مرة أخرى لإلغاء الربط', 'Touchez à nouveau pour délier', 'Toca otra vez para desvincular', 'Toque de novo para remover a ligação', 'لنک ہٹانے کے لیے دوبارہ دبائیں', 'लिंक हटाने के लिए फिर टैप करें', 'I-tap muli para alisin ang link', 'लिङ्क हटाउन फेरि ट्याप गर्नुहोस्', 'লিংক সরাতে আবার ট্যাপ করুন', 'Ketik sekali lagi untuk nyahpaut'],
  linkAcc: ['Link an account', 'ربط حساب', 'Lier un compte', 'Vincular una cuenta', 'Ligar uma conta', 'اکاؤنٹ منسلک کریں', 'खाता लिंक करें', 'Mag-link ng account', 'खाता जोड्नुहोस्', 'অ্যাকাউন্ট যুক্ত করুন', 'Pautkan akaun'],
  teamN: ['{0} of {1} parts linked', 'تم ربط {0} من {1} مراحل', '{0} parties sur {1} liées', '{0} de {1} partes vinculadas', '{0} de {1} partes ligadas', '{1} میں سے {0} حصے منسلک', '{1} में से {0} हिस्से लिंक', '{0} sa {1} bahagi ang naka-link', '{1} मध्ये {0} भाग जोडिएका', '{1}টির মধ্যে {0}টি অংশ যুক্ত', '{0} daripada {1} bahagian dipautkan'],
  onTeam: ['On this team', 'ضمن هذا الفريق', 'Dans cette équipe', 'En este equipo', 'Nesta equipa', 'اس ٹیم میں', 'इस टीम में', 'Sa koponang ito', 'यो टिममा', 'এই দলে', 'Dalam pasukan ini'],
  addAcc: ['Add another', 'إضافة آخر', 'Ajouter un autre', 'Añadir otra', 'Adicionar outra', 'ایک اور شامل کریں', 'एक और जोड़ें', 'Magdagdag pa', 'अर्को थप्नुहोस्', 'আরেকটি যোগ করুন', 'Tambah lagi'],
  pickAcc: ['Search an account by name or mobile', 'ابحث عن حساب بالاسم أو الجوال', 'Rechercher un compte par nom ou mobile', 'Buscar una cuenta por nombre o móvil', 'Pesquisar uma conta por nome ou telemóvel', 'نام یا موبائل سے اکاؤنٹ تلاش کریں', 'नाम या मोबाइल से खाता खोजें', 'Maghanap ng account ayon sa pangalan o mobile', 'नाम वा मोबाइलले खाता खोज्नुहोस्', 'নাম বা মোবাইল দিয়ে অ্যাকাউন্ট খুঁজুন', 'Cari akaun mengikut nama atau nombor telefon bimbit'],
  legs: ['Their part of the race', 'مرحلته في السباق', 'Sa partie de la course', 'Su parte de la carrera', 'A parte que fez na prova', 'ریس میں ان کا حصہ', 'दौड़ में उनका हिस्सा', 'Ang bahagi niya sa karera', 'दौडमा उहाँको भाग', 'রেসে তাঁর অংশ', 'Bahagian perlumbaannya'],
  legsNeed: ['Pick their part of the race first.', 'اختر مرحلته في السباق أولاً.', 'Choisissez d’abord sa partie de la course.', 'Elige primero su parte de la carrera.', 'Escolha primeiro a parte que fez na prova.', 'پہلے ریس میں ان کا حصہ منتخب کریں۔', 'पहले दौड़ में उनका हिस्सा चुनें।', 'Piliin muna ang bahagi niya sa karera.', 'पहिले दौडमा उहाँको भाग छान्नुहोस्।', 'প্রথমে রেসে তাঁর অংশ বেছে নিন।', 'Pilih bahagian perlumbaannya dahulu.'],
  taken: ['This result is linked to {0}. Link it to this account instead?', 'هذه النتيجة مربوطة بـ {0}. هل تريد ربطها بهذا الحساب بدلاً منه؟', 'Ce résultat est lié à {0}. Le lier plutôt à ce compte ?', 'Este resultado está vinculado a {0}. ¿Vincularlo a esta cuenta en su lugar?', 'Este resultado está ligado a {0}. Ligá-lo antes a esta conta?', 'یہ نتیجہ {0} سے منسلک ہے۔ اس کے بجائے اسے اس اکاؤنٹ سے منسلک کریں؟', 'यह परिणाम {0} से लिंक है। इसकी जगह इसे इस खाते से लिंक करें?', 'Naka-link ang resultang ito kay {0}. I-link na lang ito sa account na ito?', 'यो नतिजा {0} सँग जोडिएको छ। त्यसको सट्टा यो खातासँग जोड्ने?', 'এই ফলাফল {0}-এর সাথে যুক্ত। এর বদলে এই অ্যাকাউন্টের সাথে যুক্ত করবেন?', 'Keputusan ini dipautkan kepada {0}. Pautkan kepada akaun ini pula?'],
  replace: ['Replace', 'استبدال', 'Remplacer', 'Reemplazar', 'Substituir', 'تبدیل کریں', 'बदलें', 'Palitan', 'बदल्नुहोस्', 'বদলান', 'Ganti'],
  cancel: ['Cancel', 'إلغاء', 'Annuler', 'Cancelar', 'Cancelar', 'منسوخ کریں', 'रद्द करें', 'Kanselahin', 'रद्द गर्नुहोस्', 'বাতিল করুন', 'Batal'],
  linked: ['Linked {0} to {1}', 'تم ربط {0} بـ {1}', '{0} lié à {1}', '{0} vinculado a {1}', '{0} ligado a {1}', '{0} کو {1} سے منسلک کر دیا گیا', '{0} को {1} से लिंक किया गया', 'Na-link si {0} kay {1}', '{0} लाई {1} सँग जोडियो', '{0}-কে {1}-এর সাথে যুক্ত করা হয়েছে', '{0} dipautkan kepada {1}'],
  unlinked: ['Unlinked {0} from {1}', 'تم إلغاء ربط {0} من {1}', '{0} délié de {1}', '{0} desvinculado de {1}', 'Ligação de {0} a {1} removida', '{0} کا {1} سے لنک ہٹا دیا گیا', '{0} का {1} से लिंक हटाया गया', 'Inalis ang link ni {0} kay {1}', '{0} को {1} सँगको लिङ्क हटाइयो', '{0}-এর {1}-এর সাথে লিংক সরানো হয়েছে', 'Pautan {0} kepada {1} dibuang'],
  declined: ['Declined {0} for {1}', 'تم رفض {0} لـ {1}', '{0} refusé pour {1}', '{0} rechazado para {1}', '{0} recusado para {1}', '{1} کے لیے {0} مسترد کر دیا گیا', '{1} के लिए {0} अस्वीकार किया गया', 'Tinanggihan ang {0} para kay {1}', '{1} का लागि {0} अस्वीकार गरियो', '{1}-এর জন্য {0} প্রত্যাখ্যান করা হয়েছে', '{0} ditolak untuk {1}'],
  notLinkedN: ['{0} not linked', 'لم يُربط {0}', '{0} non liés', '{0} sin vincular', '{0} não ligados', '{0} منسلک نہیں ہوئے', '{0} लिंक नहीं हुए', '{0} ang hindi na-link', '{0} जोडिएन', '{0}টি যুক্ত হয়নি', '{0} tidak dipautkan'],
  bulkDone: ['{0} linked', 'تم ربط {0}', '{0} liés', '{0} vinculados', '{0} ligados', '{0} منسلک ہو گئے', '{0} लिंक किए गए', '{0} ang na-link', '{0} जोडियो', '{0}টি যুক্ত হয়েছে', '{0} dipautkan'],
  waiting: ['Waiting', 'بانتظار', 'En attente', 'Pendiente', 'A aguardar', 'انتظار میں', 'प्रतीक्षा में', 'Naghihintay', 'प्रतीक्षामा', 'অপেক্ষায়', 'Menunggu'],
  seen: ['Seen', 'شوهد', 'Vu', 'Visto', 'Visto', 'دیکھا گیا', 'देखा गया', 'Nakita na', 'हेरियो', 'দেখা হয়েছে', 'Dilihat'],
  bookedRelay: ['Booked a relay place', 'حجز مكاناً في التتابع', 'A réservé une place en relais', 'Reservó una plaza de relevos', 'Reservou um lugar na estafeta', 'ریلے میں جگہ بک کی', 'रिले में जगह बुक की', 'Nag-book ng puwesto sa relay', 'रिलेमा ठाउँ बुक गरेको', 'রিলেতে জায়গা বুক করেছেন', 'Menempah tempat relay'],
  noAcc: ['No account matches.', 'لا يوجد حساب مطابق.', 'Aucun compte ne correspond.', 'Ninguna cuenta coincide.', 'Nenhuma conta corresponde.', 'کوئی اکاؤنٹ میل نہیں کھاتا۔', 'कोई खाता मेल नहीं खाता।', 'Walang tumugmang account.', 'कुनै खाता मेल खाँदैन।', 'কোনো অ্যাকাউন্ট মেলেনি।', 'Tiada akaun yang sepadan.'],
  place: ['Place', 'المركز', 'Place', 'Puesto', 'Posição', 'پوزیشن', 'स्थान', 'Puwesto', 'स्थान', 'স্থান', 'Tempat'],
  bib: ['Bib', 'رقم الصدرية', 'Dossard', 'Dorsal', 'Dorsal', 'بب', 'बिब', 'Bib', 'बिब', 'বিব', 'Bib'],
  name: ['Name', 'الاسم', 'Nom', 'Nombre', 'Nome', 'نام', 'नाम', 'Pangalan', 'नाम', 'নাম', 'Nama'],
  team: ['Team', 'الفريق', 'Équipe', 'Equipo', 'Equipa', 'ٹیم', 'टीम', 'Koponan', 'टिम', 'দল', 'Pasukan'],
  withP: ['with {0}', 'مع {0}', 'avec {0}', 'con {0}', 'com {0}', '{0} کے ساتھ', '{0} के साथ', 'kasama si {0}', '{0} सँग', '{0}-এর সাথে', 'bersama {0}'],
  ag: ['Age group', 'الفئة العمرية', 'Catégorie d’âge', 'Grupo de edad', 'Escalão etário', 'عمر گروپ', 'आयु वर्ग', 'Pangkat ng edad', 'उमेर समूह', 'বয়স বিভাগ', 'Kumpulan umur'],
  gender: ['Gender', 'الجنس', 'Sexe', 'Género', 'Género', 'جنس', 'लिंग', 'Kasarian', 'लिङ्ग', 'লিঙ্গ', 'Jantina'],
  time: ['Finish', 'الوقت النهائي', 'Arrivée', 'Meta', 'Chegada', 'فنش', 'फिनिश', 'Tapos', 'फिनिस', 'ফিনিশ', 'Penamat'],
  contest: ['Contest', 'الفئة', 'Catégorie', 'Categoría', 'Categoria', 'زمرہ', 'श्रेणी', 'Kategorya', 'श्रेणी', 'বিভাগ', 'Kategori'],
  f: ['Women', 'سيدات', 'Femmes', 'Mujeres', 'Mulheres', 'خواتین', 'महिलाएँ', 'Kababaihan', 'महिला', 'মহিলা', 'Wanita'],
  m: ['Men', 'رجال', 'Hommes', 'Hombres', 'Homens', 'مرد', 'पुरुष', 'Kalalakihan', 'पुरुष', 'পুরুষ', 'Lelaki'],
  gr: ['Gender place', 'المركز حسب الجنس', 'Place par sexe', 'Puesto por género', 'Posição por género', 'جنس کے لحاظ سے پوزیشن', 'लिंग के अनुसार स्थान', 'Puwesto ayon sa kasarian', 'लिङ्ग अनुसार स्थान', 'লিঙ্গ অনুযায়ী স্থান', 'Tempat mengikut jantina'],
  ar: ['Age-group place', 'مركز الفئة العمرية', 'Place par catégorie d’âge', 'Puesto por grupo de edad', 'Posição no escalão etário', 'عمر گروپ میں پوزیشن', 'आयु वर्ग में स्थान', 'Puwesto sa pangkat ng edad', 'उमेर समूहमा स्थान', 'বয়স বিভাগে স্থান', 'Tempat kumpulan umur'],
  // a run's own fields (2026-12-07)
  chip: ['Chip time', 'وقت الشريحة', 'Temps réel', 'Tiempo neto', 'Tempo de chip', 'چپ ٹائم', 'चिप समय', 'Chip time', 'चिप समय', 'চিপ সময়', 'Masa cip'],
  nat2: ['Nationality (two letters)', 'الجنسية (حرفان)', 'Nationalité (deux lettres)', 'Nacionalidad (dos letras)', 'Nacionalidade (duas letras)', 'قومیت (دو حروف)', 'राष्ट्रीयता (दो अक्षर)', 'Nasyonalidad (dalawang titik)', 'राष्ट्रियता (दुई अक्षर)', 'জাতীয়তা (দুই অক্ষর)', 'Kewarganegaraan (dua huruf)'],
  lapsR: ['Laps ridden', 'اللفات المقطوعة', 'Tours effectués', 'Vueltas completadas', 'Voltas feitas', 'مکمل چکر', 'पूरे किए लैप', 'Mga lap na natapos', 'पूरा गरेका ल्याप', 'সম্পন্ন ল্যাপ', 'Pusingan diselesaikan'],
  lapsC: ['Laps in the race', 'عدد لفات السباق', 'Tours de la course', 'Vueltas de la carrera', 'Voltas da prova', 'دوڑ کے چکر', 'दौड़ के लैप', 'Mga lap ng karera', 'दौडका ल्याप', 'রেসের ল্যাপ', 'Pusingan perlumbaan'],
  agN: ['Runners in the age group', 'عدد المشاركين في الفئة العمرية', 'Participants dans la catégorie d’âge', 'Participantes en el grupo de edad', 'Participantes no escalão', 'عمر گروپ میں شرکاء', 'आयु वर्ग में प्रतिभागी', 'Mga kalahok sa pangkat ng edad', 'उमेर समूहमा सहभागी', 'বয়স বিভাগে অংশগ্রহণকারী', 'Peserta dalam kumpulan umur'],
  cAt: ['Start time of day (for the clock times)', 'وقت الانطلاق (لحساب أوقات الساعة)', 'Heure du départ (pour les heures d’horloge)', 'Hora de salida (para las horas de reloj)', 'Hora da partida (para as horas de relógio)', 'آغاز کا وقت (گھڑی کے اوقات کے لیے)', 'शुरुआत का समय (घड़ी के समय के लिए)', 'Oras ng simula (para sa mga oras sa orasan)', 'सुरु हुने समय (घडीको समयका लागि)', 'শুরুর সময় (ঘড়ির সময়ের জন্য)', 'Masa mula (untuk masa jam)'],
  orgId: ['Organiser’s id', 'معرّف المنظم', 'Identifiant de l’organisateur', 'Id. del organizador', 'ID do organizador', 'منتظم کی آئی ڈی', 'आयोजक की आईडी', 'ID ng organizer', 'आयोजकको आईडी', 'আয়োজকের আইডি', 'ID penganjur'],
  leg: ['Leg', 'المرحلة', 'Épreuve', 'Segmento', 'Segmento', 'مرحلہ', 'चरण', 'Bahagi', 'चरण', 'ধাপ', 'Segmen'],
  legT: ['Time', 'الوقت', 'Temps', 'Tiempo', 'Tempo', 'وقت', 'समय', 'Oras', 'समय', 'সময়', 'Masa'],
  legP: ['Pace or speed', 'الإيقاع أو السرعة', 'Allure ou vitesse', 'Ritmo o velocidad', 'Ritmo ou velocidade', 'پیس یا رفتار', 'पेस या गति', 'Pace o bilis', 'पेस वा गति', 'পেস বা গতি', 'Rentak atau kelajuan'],
  legR: ['Place', 'المركز', 'Place', 'Puesto', 'Posição', 'پوزیشن', 'स्थान', 'Puwesto', 'स्थान', 'স্থান', 'Tempat'],
  legA: ['Age-group place', 'مركز الفئة', 'Place par catégorie d’âge', 'Puesto por grupo de edad', 'Posição no escalão etário', 'عمر گروپ میں پوزیشن', 'आयु वर्ग में स्थान', 'Puwesto sa pangkat ng edad', 'उमेर समूहमा स्थान', 'বয়স বিভাগে স্থান', 'Tempat kumpulan umur'],
  addLeg: ['Add a leg', 'إضافة مرحلة', 'Ajouter une épreuve', 'Añadir un segmento', 'Adicionar um segmento', 'مرحلہ شامل کریں', 'चरण जोड़ें', 'Magdagdag ng bahagi', 'चरण थप्नुहोस्', 'ধাপ যোগ করুন', 'Tambah segmen'],
  edit: ['Edit', 'تعديل', 'Modifier', 'Editar', 'Editar', 'ترمیم کریں', 'संपादित करें', 'I-edit', 'सम्पादन गर्नुहोस्', 'সম্পাদনা করুন', 'Edit'],
  addRow: ['Add a finisher', 'إضافة متسابق', 'Ajouter un classé', 'Añadir un finalista', 'Adicionar um classificado', 'مکمل کرنے والا شامل کریں', 'फिनिशर जोड़ें', 'Magdagdag ng nakatapos', 'फिनिसर थप्नुहोस्', 'ফিনিশার যোগ করুন', 'Tambah penamat'],
  del: ['Delete', 'حذف', 'Supprimer', 'Eliminar', 'Eliminar', 'حذف کریں', 'हटाएँ', 'Burahin', 'मेटाउनुहोस्', 'মুছুন', 'Padam'],
  delSure: ['Tap again to delete', 'اضغط مرة أخرى للحذف', 'Touchez à nouveau pour supprimer', 'Toca otra vez para eliminar', 'Toque de novo para eliminar', 'حذف کرنے کے لیے دوبارہ دبائیں', 'हटाने के लिए फिर टैप करें', 'I-tap muli para burahin', 'मेटाउन फेरि ट्याप गर्नुहोस्', 'মুছতে আবার ট্যাপ করুন', 'Ketik sekali lagi untuk padam'],
  ok: ['Done', 'تم', 'Terminé', 'Listo', 'Concluído', 'ہو گیا', 'हो गया', 'Tapos na', 'भयो', 'হয়ে গেছে', 'Selesai'],
  recalc: ['Work out places from the times', 'احسب المراكز من الأوقات', 'Calculer les places à partir des temps', 'Calcular los puestos según los tiempos', 'Calcular as posições pelos tempos', 'اوقات سے پوزیشنیں نکالیں', 'समय से स्थान निकालें', 'Kuwentahin ang mga puwesto mula sa mga oras', 'समयबाट स्थान निकाल्नुहोस्', 'সময় থেকে স্থান বের করুন', 'Kira tempat daripada masa'],
  recalced: ['Places worked out again. Save to keep them.', 'تم حساب المراكز. احفظ للإبقاء عليها.', 'Places recalculées. Enregistrez pour les conserver.', 'Puestos recalculados. Guarda para conservarlos.', 'Posições recalculadas. Guarde para as manter.', 'پوزیشنیں دوبارہ نکالی گئیں۔ انہیں رکھنے کے لیے محفوظ کریں۔', 'स्थान फिर से निकाले गए। इन्हें रखने के लिए सहेजें।', 'Nakuwenta muli ang mga puwesto. I-save para manatili.', 'स्थान फेरि निकालियो। राख्न सेभ गर्नुहोस्।', 'স্থান আবার বের করা হয়েছে। রাখতে সংরক্ষণ করুন।', 'Tempat dikira semula. Simpan untuk mengekalkannya.'],
  save: ['Save results', 'حفظ النتائج', 'Enregistrer les résultats', 'Guardar resultados', 'Guardar resultados', 'نتائج محفوظ کریں', 'परिणाम सहेजें', 'I-save ang mga resulta', 'नतिजा सेभ गर्नुहोस्', 'ফলাফল সংরক্ষণ করুন', 'Simpan keputusan'],
  saved: ['Results saved: {0} finishers', 'تم حفظ النتائج: {0} متسابق', 'Résultats enregistrés : {0} classés', 'Resultados guardados: {0} finalistas', 'Resultados guardados: {0} classificados', 'نتائج محفوظ ہو گئے: {0} مکمل کرنے والے', 'परिणाम सहेजे गए: {0} फिनिशर', 'Na-save ang mga resulta: {0} nakatapos', 'नतिजा सेभ भयो: {0} फिनिसर', 'ফলাফল সংরক্ষিত: {0} জন ফিনিশার', 'Keputusan disimpan: {0} penamat'],
  savedUn: ['{0} links went with deleted rows', '{0} روابط حُذفت مع صفوفها', '{0} liens supprimés avec leurs lignes', '{0} vínculos se eliminaron con sus filas', '{0} ligações foram eliminadas com as suas linhas', '{0} لنکس حذف شدہ قطاروں کے ساتھ ختم ہو گئے', '{0} लिंक हटाई गई पंक्तियों के साथ हट गए', '{0} link ang nawala kasama ng mga binurang hilera', '{0} लिङ्क मेटाइएका पङ्क्तिसँगै हटे', '{0}টি লিংক মুছে ফেলা সারির সাথে চলে গেছে', '{0} pautan hilang bersama baris yang dipadam'],
  unsaved: ['Unsaved changes', 'تغييرات غير محفوظة', 'Modifications non enregistrées', 'Cambios sin guardar', 'Alterações por guardar', 'غیر محفوظ تبدیلیاں', 'बिना सहेजे बदलाव', 'Mga pagbabagong hindi pa na-save', 'सेभ नगरिएका परिवर्तन', 'অসংরক্ষিত পরিবর্তন', 'Perubahan belum disimpan'],
  leaveSure: ['Tap again to leave without saving', 'اضغط مرة أخرى للخروج دون حفظ', 'Touchez à nouveau pour quitter sans enregistrer', 'Toca otra vez para salir sin guardar', 'Toque de novo para sair sem guardar', 'محفوظ کیے بغیر نکلنے کے لیے دوبارہ دبائیں', 'बिना सहेजे बाहर जाने के लिए फिर टैप करें', 'I-tap muli para umalis nang hindi nagse-save', 'सेभ नगरी निस्कन फेरि ट्याप गर्नुहोस्', 'সংরক্ষণ না করে বেরোতে আবার ট্যাপ করুন', 'Ketik sekali lagi untuk keluar tanpa menyimpan'],
  editC: ['Edit contest', 'تعديل الفئة', 'Modifier la catégorie', 'Editar categoría', 'Editar categoria', 'زمرہ میں ترمیم کریں', 'श्रेणी संपादित करें', 'I-edit ang kategorya', 'श्रेणी सम्पादन गर्नुहोस्', 'বিভাগ সম্পাদনা করুন', 'Edit kategori'],
  addC: ['Add a contest', 'إضافة فئة', 'Ajouter une catégorie', 'Añadir una categoría', 'Adicionar uma categoria', 'زمرہ شامل کریں', 'श्रेणी जोड़ें', 'Magdagdag ng kategorya', 'श्रेणी थप्नुहोस्', 'বিভাগ যোগ করুন', 'Tambah kategori'],
  cName: ['Name', 'الاسم', 'Nom', 'Nombre', 'Nome', 'نام', 'नाम', 'Pangalan', 'नाम', 'নাম', 'Nama'],
  cNameAr: ['Name in Arabic', 'الاسم بالعربية', 'Nom en arabe', 'Nombre en árabe', 'Nome em árabe', 'عربی میں نام', 'अरबी में नाम', 'Pangalan sa Arabic', 'अरबीमा नाम', 'আরবিতে নাম', 'Nama dalam bahasa Arab'],
  cTeam: ['Teams (a relay)', 'فرق (تتابع)', 'Équipes (relais)', 'Equipos (relevos)', 'Equipas (estafeta)', 'ٹیمیں (ریلے)', 'टीमें (रिले)', 'Mga koponan (relay)', 'टिमहरू (रिले)', 'দল (রিলে)', 'Pasukan (relay)'],
  cLink: ['Organiser’s results page', 'صفحة نتائج المنظم', 'Page de résultats de l’organisateur', 'Página de resultados del organizador', 'Página de resultados do organizador', 'منتظم کا نتائج کا صفحہ', 'आयोजक का परिणाम पेज', 'Pahina ng resulta ng organizer', 'आयोजकको नतिजा पेज', 'আয়োজকের ফলাফলের পাতা', 'Halaman keputusan penganjur'],
  cCert: ['Certificate address ({x} for the id)', 'رابط الشهادة ({x} للمعرّف)', 'Adresse du certificat ({x} pour l’identifiant)', 'Dirección del certificado ({x} para el id.)', 'Endereço do certificado ({x} para o ID)', 'سرٹیفکیٹ کا پتہ (آئی ڈی کے لیے {x})', 'प्रमाणपत्र का पता (आईडी के लिए {x})', 'Address ng sertipiko ({x} para sa ID)', 'प्रमाणपत्रको ठेगाना (आईडीका लागि {x})', 'সনদের ঠিকানা (আইডির জন্য {x})', 'Alamat sijil ({x} untuk ID)'],
  cDist: ['Distance (for personal bests)', 'المسافة (لأفضل الأرقام)', 'Distance (pour les records personnels)', 'Distancia (para las mejores marcas)', 'Distância (para os recordes pessoais)', 'فاصلہ (ذاتی بہترین کے لیے)', 'दूरी (व्यक्तिगत सर्वश्रेष्ठ के लिए)', 'Distansya (para sa pinakamahusay na oras)', 'दूरी (व्यक्तिगत उत्कृष्टका लागि)', 'দূরত্ব (ব্যক্তিগত সেরার জন্য)', 'Jarak (untuk rekod peribadi)'],
  cLegs: ['Legs in order, commas between', 'المراحل بالترتيب، بينها فواصل', 'Épreuves dans l’ordre, séparées par des virgules', 'Segmentos en orden, separados por comas', 'Segmentos por ordem, separados por vírgulas', 'مراحل ترتیب سے، درمیان میں کوما', 'चरण क्रम से, बीच में अल्पविराम', 'Mga bahagi ayon sa pagkakasunod, may kuwit sa pagitan', 'चरणहरू क्रमअनुसार, बीचमा अल्पविराम', 'ধাপগুলো ক্রমানুসারে, মাঝে কমা', 'Segmen mengikut turutan, dipisahkan dengan koma'],
  cDelSure: ['Tap again: the contest and its {0} finishers go', 'اضغط مرة أخرى: ستُحذف الفئة ومتسابقوها الـ {0}', 'Touchez à nouveau : la catégorie et ses {0} classés seront supprimés', 'Toca otra vez: se eliminarán la categoría y sus {0} finalistas', 'Toque de novo: a categoria e os seus {0} classificados serão eliminados', 'دوبارہ دبائیں: زمرہ اور اس کے {0} مکمل کرنے والے حذف ہو جائیں گے', 'फिर टैप करें: श्रेणी और उसके {0} फिनिशर हट जाएँगे', 'I-tap muli: mabubura ang kategorya at ang {0} nakatapos nito', 'फेरि ट्याप गर्नुहोस्: श्रेणी र यसका {0} फिनिसर मेटिनेछन्', 'আবার ট্যাপ করুন: বিভাগ ও এর {0} জন ফিনিশার মুছে যাবে', 'Ketik sekali lagi: kategori dan {0} penamatnya akan dipadam'],
  impUrl: ['The race’s raceresult.com address', 'رابط السباق في raceresult.com', 'Adresse raceresult.com de la course', 'La dirección de la carrera en raceresult.com', 'O endereço da prova em raceresult.com', 'ریس کا raceresult.com پتہ', 'दौड़ का raceresult.com पता', 'Ang raceresult.com address ng karera', 'दौडको raceresult.com ठेगाना', 'রেসের raceresult.com ঠিকানা', 'Alamat raceresult.com perlumbaan'],
  impGo: ['Read the results', 'قراءة النتائج', 'Lire les résultats', 'Leer los resultados', 'Ler os resultados', 'نتائج پڑھیں', 'परिणाम पढ़ें', 'Basahin ang mga resulta', 'नतिजा पढ्नुहोस्', 'ফলাফল পড়ুন', 'Baca keputusan'],
  impGot: ['{0} finishers in {1} contests', '{0} متسابق في {1} فئات', '{0} classés dans {1} catégories', '{0} finalistas en {1} categorías', '{0} classificados em {1} categorias', '{1} زمروں میں {0} مکمل کرنے والے', '{1} श्रेणियों में {0} फिनिशर', '{0} nakatapos sa {1} kategorya', '{1} श्रेणीमा {0} फिनिसर', '{1}টি বিভাগে {0} জন ফিনিশার', '{0} penamat dalam {1} kategori'],
  impUse: ['Use these results', 'استخدام هذه النتائج', 'Utiliser ces résultats', 'Usar estos resultados', 'Usar estes resultados', 'یہ نتائج استعمال کریں', 'ये परिणाम इस्तेमाल करें', 'Gamitin ang mga resultang ito', 'यी नतिजा प्रयोग गर्नुहोस्', 'এই ফলাফল ব্যবহার করুন', 'Guna keputusan ini'],
  impUsed: ['Loaded. Check them under Results, then save.', 'تم التحميل. راجعها في النتائج ثم احفظ.', 'Chargé. Vérifiez-les dans Résultats, puis enregistrez.', 'Cargado. Revísalos en Resultados y luego guarda.', 'Carregado. Verifique-os em Resultados e depois guarde.', 'لوڈ ہو گئے۔ انہیں نتائج میں دیکھیں، پھر محفوظ کریں۔', 'लोड हो गए। इन्हें परिणाम में जाँचें, फिर सहेजें।', 'Na-load na. Suriin sa Mga resulta, saka i-save.', 'लोड भयो। नतिजामा जाँच्नुहोस्, अनि सेभ गर्नुहोस्।', 'লোড হয়েছে। ফলাফলে যাচাই করুন, তারপর সংরক্ষণ করুন।', 'Dimuatkan. Semak di bawah Keputusan, kemudian simpan.'],
  impBad: ['The results could not be read from that address.', 'تعذّر قراءة النتائج من هذا الرابط.', 'Impossible de lire les résultats à cette adresse.', 'No se pudieron leer los resultados de esa dirección.', 'Não foi possível ler os resultados desse endereço.', 'اس پتے سے نتائج نہیں پڑھے جا سکے۔', 'उस पते से परिणाम नहीं पढ़े जा सके।', 'Hindi mabasa ang mga resulta mula sa address na iyon.', 'त्यो ठेगानाबाट नतिजा पढ्न सकिएन।', 'ওই ঠিকানা থেকে ফলাফল পড়া যায়নি।', 'Keputusan tidak dapat dibaca daripada alamat itu.'],
  impCut: ['Not every finisher could be read from that address, so nothing was loaded.', 'تعذّرت قراءة كل المتسابقين من هذا الرابط، لذلك لم يُحمَّل شيء.', 'Tous les classés n’ont pas pu être lus à cette adresse, donc rien n’a été chargé.', 'No se pudo leer a todos los finalistas de esa dirección, así que no se cargó nada.', 'Não foi possível ler todos os classificados desse endereço, por isso nada foi carregado.', 'اس پتے سے تمام شرکاء نہیں پڑھے جا سکے، اس لیے کچھ بھی لوڈ نہیں ہوا۔', 'उस पते से सभी प्रतिभागी नहीं पढ़े जा सके, इसलिए कुछ भी लोड नहीं हुआ।', 'Hindi mabasa ang lahat ng finisher mula sa address na iyon, kaya walang na-load.', 'त्यो ठेगानाबाट सबै सहभागी पढ्न सकिएन, त्यसैले केही पनि लोड भएन।', 'ওই ঠিকানা থেকে সব প্রতিযোগী পড়া যায়নি, তাই কিছুই লোড হয়নি।', 'Tidak semua peserta dapat dibaca daripada alamat itu, jadi tiada apa-apa dimuatkan.'],
  paste: ['Or paste from a spreadsheet', 'أو الصق من جدول', 'Ou collez depuis un tableur', 'O pega desde una hoja de cálculo', 'Ou cole de uma folha de cálculo', 'یا اسپریڈ شیٹ سے پیسٹ کریں', 'या स्प्रेडशीट से पेस्ट करें', 'O i-paste mula sa spreadsheet', 'वा स्प्रेडसिटबाट पेस्ट गर्नुहोस्', 'অথবা স্প্রেডশিট থেকে পেস্ট করুন', 'Atau tampal daripada hamparan'],
  pasteHelp: ['The first line names the columns: Contest, Bib, Name, Age group, Gender, Time, then one column per leg (Swim, Bike, Run ...).', 'السطر الأول أسماء الأعمدة: Contest, Bib, Name, Age group, Gender, Time ثم عمود لكل مرحلة (Swim, Bike, Run ...).', 'La première ligne nomme les colonnes : Contest, Bib, Name, Age group, Gender, Time, puis une colonne par épreuve (Swim, Bike, Run ...).', 'La primera línea nombra las columnas: Contest, Bib, Name, Age group, Gender, Time, y luego una columna por segmento (Swim, Bike, Run ...).', 'A primeira linha indica as colunas: Contest, Bib, Name, Age group, Gender, Time, e depois uma coluna por segmento (Swim, Bike, Run ...).', 'پہلی سطر میں کالموں کے نام: Contest, Bib, Name, Age group, Gender, Time، پھر ہر مرحلے کے لیے ایک کالم (Swim, Bike, Run ...)۔', 'पहली पंक्ति में कॉलम के नाम: Contest, Bib, Name, Age group, Gender, Time, फिर हर चरण के लिए एक कॉलम (Swim, Bike, Run ...)।', 'Nasa unang linya ang mga pangalan ng column: Contest, Bib, Name, Age group, Gender, Time, saka isang column sa bawat bahagi (Swim, Bike, Run ...).', 'पहिलो लाइनमा स्तम्भका नाम: Contest, Bib, Name, Age group, Gender, Time, त्यसपछि प्रत्येक चरणका लागि एउटा स्तम्भ (Swim, Bike, Run ...)।', 'প্রথম লাইনে কলামের নাম: Contest, Bib, Name, Age group, Gender, Time, তারপর প্রতি ধাপের জন্য একটি কলাম (Swim, Bike, Run ...)।', 'Baris pertama menamakan lajur: Contest, Bib, Name, Age group, Gender, Time, kemudian satu lajur bagi setiap segmen (Swim, Bike, Run ...).'],
  pasteGo: ['Read the pasted rows', 'قراءة الصفوف الملصقة', 'Lire les lignes collées', 'Leer las filas pegadas', 'Ler as linhas coladas', 'پیسٹ کی گئی قطاریں پڑھیں', 'पेस्ट की गई पंक्तियाँ पढ़ें', 'Basahin ang mga na-paste na hilera', 'पेस्ट गरिएका पङ्क्ति पढ्नुहोस्', 'পেস্ট করা সারি পড়ুন', 'Baca baris yang ditampal'],
  pasteBad: ['No rows could be read: the first line needs Name and Time columns.', 'تعذّرت قراءة الصفوف: السطر الأول يحتاج عمودي Name و Time.', 'Aucune ligne lue : la première ligne doit contenir les colonnes Name et Time.', 'No se pudo leer ninguna fila: la primera línea necesita las columnas Name y Time.', 'Não foi possível ler nenhuma linha: a primeira linha precisa das colunas Name e Time.', 'کوئی قطار نہیں پڑھی جا سکی: پہلی سطر میں Name اور Time کالم ضروری ہیں۔', 'कोई पंक्ति नहीं पढ़ी जा सकी: पहली पंक्ति में Name और Time कॉलम चाहिए।', 'Walang nabasang hilera: kailangan ng unang linya ang mga column na Name at Time.', 'कुनै पङ्क्ति पढ्न सकिएन: पहिलो लाइनमा Name र Time स्तम्भ चाहिन्छ।', 'কোনো সারি পড়া যায়নি: প্রথম লাইনে Name ও Time কলাম থাকতে হবে।', 'Tiada baris dapat dibaca: baris pertama memerlukan lajur Name dan Time.'],
  l_swim: ['Swim', 'السباحة', 'Natation', 'Natación', 'Natação', 'تیراکی', 'तैराकी', 'Paglangoy', 'पौडी', 'সাঁতার', 'Renang'],
  l_bike: ['Bike', 'الدراجة', 'Vélo', 'Bicicleta', 'Bicicleta', 'سائیکل', 'साइकिल', 'Bisikleta', 'साइकल', 'সাইকেল', 'Basikal'],
  l_split: ['Split {n}', 'المقطع {n}', 'Section {n}', 'Tramo {n}', 'Troço {n}', 'حصہ {n}', 'खंड {n}', 'Bahagi {n}', 'खण्ड {n}', 'অংশ {n}', 'Bahagian {n}'],
  l_run: ['Run', 'الجري', 'Course à pied', 'Carrera', 'Corrida', 'دوڑ', 'दौड़', 'Takbo', 'दौड', 'দৌড়', 'Larian'],
  l_t1: ['Transition 1', 'الانتقال 1', 'Transition 1', 'Transición 1', 'Transição 1', 'ٹرانزیشن 1', 'ट्रांज़िशन 1', 'Transisyon 1', 'ट्रान्जिसन 1', 'ট্রানজিশন 1', 'Peralihan 1'],
  l_t2: ['Transition 2', 'الانتقال 2', 'Transition 2', 'Transición 2', 'Transição 2', 'ٹرانزیشن 2', 'ट्रांज़िशन 2', 'Transisyon 2', 'ट्रान्जिसन 2', 'ট্রানজিশন 2', 'Peralihan 2'],
  oneHeld: ['This account already has a result in this contest. Unlink that one first.', 'لهذا الحساب نتيجة في هذه الفئة بالفعل. ألغِ ربطها أولاً.', 'Ce compte a déjà un résultat dans cette catégorie. Déliez-le d’abord.', 'Esta cuenta ya tiene un resultado en esta categoría. Desvincúlalo primero.', 'Esta conta já tem um resultado nesta categoria. Remova primeiro essa ligação.', 'اس اکاؤنٹ کا اس زمرے میں پہلے سے ایک نتیجہ ہے۔ پہلے اس کا لنک ہٹائیں۔', 'इस अकाउंट का इस श्रेणी में पहले से एक परिणाम है। पहले उसका लिंक हटाएँ।', 'May resulta na ang account na ito sa kategoryang ito. I-unlink muna iyon.', 'यो खाताको यस श्रेणीमा पहिले नै एउटा नतिजा छ। पहिले त्यसको लिङ्क हटाउनुहोस्।', 'এই অ্যাকাউন্টের এই বিভাগে ইতিমধ্যে একটি ফলাফল আছে। আগে সেটির লিংক সরান।', 'Akaun ini sudah mempunyai keputusan dalam kategori ini. Nyahpautkan yang itu dahulu.'],
  takenBy: ['This result is already linked to {0}. Unlink it first.', 'هذه النتيجة مربوطة بـ {0}. ألغِ الربط أولاً.', 'Ce résultat est déjà lié à {0}. Déliez-le d’abord.', 'Este resultado ya está vinculado a {0}. Desvincúlalo primero.', 'Este resultado já está ligado a {0}. Remova primeiro a ligação.', 'یہ نتیجہ پہلے ہی {0} سے منسلک ہے۔ پہلے لنک ہٹائیں۔', 'यह परिणाम पहले से {0} से लिंक है। पहले लिंक हटाएँ।', 'Naka-link na ang resultang ito kay {0}. Alisin muna ang link.', 'यो नतिजा पहिले नै {0} सँग जोडिएको छ। पहिले लिङ्क हटाउनुहोस्।', 'এই ফলাফল ইতিমধ্যে {0}-এর সাথে যুক্ত। আগে লিংক সরান।', 'Keputusan ini sudah dipautkan kepada {0}. Nyahpaut dahulu.'],
  stale: ['Someone else saved this race meanwhile. Open it again and redo your change.', 'حفظ شخص آخر هذا السباق في الأثناء. افتحه مرة أخرى وأعد تعديلك.', 'Quelqu’un d’autre a enregistré cette course entre-temps. Rouvrez-la et refaites votre modification.', 'Otra persona guardó esta carrera mientras tanto. Ábrela de nuevo y repite tu cambio.', 'Outra pessoa guardou esta prova entretanto. Abra-a de novo e refaça a alteração.', 'اس دوران کسی اور نے یہ ریس محفوظ کر دی۔ اسے دوبارہ کھولیں اور اپنی تبدیلی پھر سے کریں۔', 'इस बीच किसी और ने यह दौड़ सहेज दी। इसे फिर से खोलें और अपना बदलाव दोबारा करें।', 'May ibang nag-save ng karerang ito habang nag-e-edit ka. Buksan itong muli at ulitin ang pagbabago mo.', 'यसैबीच अरू कसैले यो दौड सेभ गर्नुभयो। यसलाई फेरि खोल्नुहोस् र आफ्नो परिवर्तन फेरि गर्नुहोस्।', 'এর মধ্যে অন্য কেউ এই রেসটি সংরক্ষণ করেছেন। এটি আবার খুলুন এবং আপনার পরিবর্তনটি আবার করুন।', 'Orang lain telah menyimpan perlumbaan ini sementara itu. Buka semula dan buat perubahan anda sekali lagi.'],
  tooMany: ['Too many for one race: at most 3000 finishers in 20 contests. Nothing was added.', 'عدد كبير جدًا لسباق واحد: 3000 متسابق كحد أقصى في 20 فئة. لم تتم إضافة شيء.', 'Trop pour une seule course : 3000 classés au plus dans 20 catégories. Rien n’a été ajouté.', 'Demasiados para una carrera: como máximo 3000 finalistas en 20 categorías. No se añadió nada.', 'Demasiados para uma prova: no máximo 3000 classificados em 20 categorias. Nada foi adicionado.', 'ایک ریس کے لیے بہت زیادہ: زیادہ سے زیادہ 20 زمروں میں 3000 شرکاء۔ کچھ شامل نہیں کیا گیا۔', 'एक दौड़ के लिए बहुत अधिक: 20 श्रेणियों में अधिकतम 3000 प्रतिभागी। कुछ नहीं जोड़ा गया।', 'Sobra para isang karera: hanggang 3000 finisher sa 20 kategorya lang. Walang naidagdag.', 'एउटा दौडका लागि धेरै: 20 वर्गमा बढीमा 3000 सहभागी। केही थपिएन।', 'একটি রেসের জন্য খুব বেশি: 20টি বিভাগে সর্বোচ্চ 3000 জন। কিছুই যোগ করা হয়নি।', 'Terlalu banyak untuk satu perlumbaan: paling banyak 3000 peserta dalam 20 kategori. Tiada apa-apa ditambah.'],
  err: ['Something went wrong. Try again.', 'حدث خطأ. حاول مرة أخرى.', 'Une erreur s’est produite. Réessayez.', 'Algo salió mal. Inténtalo de nuevo.', 'Algo correu mal. Tente novamente.', 'کچھ غلط ہو گیا۔ دوبارہ کوشش کریں۔', 'कुछ गलत हो गया। फिर से कोशिश करें।', 'May nangyaring mali. Subukan muli.', 'केही गडबड भयो। फेरि प्रयास गर्नुहोस्।', 'কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।', 'Sesuatu tidak kena. Cuba lagi.'],
  n: ['{0} finishers', '{0} متسابق', '{0} classés', '{0} finalistas', '{0} concluíram', '{0} نے ریس مکمل کی', '{0} ने दौड़ पूरी की', '{0} ang nakatapos', '{0} जनाले दौड पूरा गरे', '{0} জন শেষ করেছেন', '{0} penamat'],
  nLinked: ['{0} linked', '{0} مربوط', '{0} liés', '{0} vinculados', '{0} ligados', '{0} منسلک', '{0} लिंक किए गए', '{0} naka-link', '{0} जोडिएको', '{0} যুক্ত', '{0} dipautkan'],
  // the Results rework (2026-12-10): the table of posts, the master search, the Waiting inbox, the Finishers table, the pop-ups
  fin: ['Finishers', 'المتسابقون', 'Classés', 'Finalistas', 'Classificados', 'مکمل کرنے والے', 'फिनिशर', 'Mga nakatapos', 'फिनिसर', 'ফিনিশার', 'Penamat'],
  races: ['Races', 'السباقات', 'Courses', 'Carreras', 'Provas', 'ریسیں', 'दौड़ें', 'Mga karera', 'दौडहरू', 'রেস', 'Perlumbaan'],
  race: ['Race', 'السباق', 'Course', 'Carrera', 'Prova', 'ریس', 'दौड़', 'Karera', 'दौड', 'রেস', 'Perlumbaan'],
  sport: ['Sport', 'الرياضة', 'Sport', 'Deporte', 'Desporto', 'کھیل', 'खेल', 'Isport', 'खेल', 'খেলা', 'Sukan'],
  date: ['Date', 'التاريخ', 'Date', 'Fecha', 'Data', 'تاریخ', 'तारीख', 'Petsa', 'मिति', 'তারিখ', 'Tarikh'],
  unm: ['Not matched', 'غير مطابق', 'Sans résultat', 'Sin emparejar', 'Sem correspondência', 'غیر مماثل', 'मिलान नहीं', 'Walang katugma', 'नमिलेको', 'মেলেনি', 'Tiada padanan'],
  status: ['Status', 'الحالة', 'Statut', 'Estado', 'Estado', 'حالت', 'स्थिति', 'Katayuan', 'स्थिति', 'অবস্থা', 'Status'],
  draft: ['Draft', 'مسودة', 'Brouillon', 'Borrador', 'Rascunho', 'مسودہ', 'ड्राफ़्ट', 'Draft', 'मस्यौदा', 'খসড়া', 'Draf'],
  pub: ['Published', 'منشور', 'Publié', 'Publicado', 'Publicado', 'شائع شدہ', 'प्रकाशित', 'Nailathala', 'प्रकाशित', 'প্রকাশিত', 'Diterbitkan'],
  more: ['More actions', 'إجراءات أخرى', 'Autres actions', 'Más acciones', 'Mais ações', 'مزید اقدامات', 'और कार्रवाइयाँ', 'Iba pang aksyon', 'थप कार्यहरू', 'আরও কাজ', 'Tindakan lain'],
  open: ['Open', 'فتح', 'Ouvrir', 'Abrir', 'Abrir', 'کھولیں', 'खोलें', 'Buksan', 'खोल्नुहोस्', 'খুলুন', 'Buka'],
  // how riders came to a post, counted since 2026-12-27 (race_result_seen.opened)
  opT: ['How it was opened', 'طريقة الفتح', 'Comment il a été ouvert', 'Cómo se abrió', 'Como foi aberta', 'یہ کیسے کھولی گئی', 'इसे कैसे खोला गया', 'Paano ito binuksan', 'यो कसरी खोलियो', 'এটি কীভাবে খোলা হয়েছে', 'Cara ia dibuka'],
  op_self: ['Shown by itself', 'ظهر تلقائيًا', 'Affiché tout seul', 'Se mostró solo', 'Mostrada sozinha', 'خود سے ظاہر ہوئی', 'अपने आप दिखा', 'Kusang lumabas', 'आफैं देखियो', 'নিজে থেকে দেখানো', 'Dipaparkan sendiri'],
  op_pop: ['From the pop-up', 'من النافذة', 'Depuis la fenêtre', 'Desde la ventana', 'Pela janela', 'پاپ اپ سے', 'पॉप-अप से', 'Mula sa pop-up', 'पप-अपबाट', 'পপ-আপ থেকে', 'Daripada pop-up'],
  op_dot: ['From the dot on Results', 'من النقطة على النتائج', 'Depuis le point sur Résultats', 'Desde el punto en Resultados', 'Pelo ponto em Resultados', 'نتائج کے نقطے سے', 'परिणाम के बिंदु से', 'Mula sa tuldok sa Mga resulta', 'नतिजाको थोप्लाबाट', 'ফলাফলের বিন্দু থেকে', 'Daripada titik pada Keputusan'],
  op_menu: ['From Results', 'من النتائج', 'Depuis Résultats', 'Desde Resultados', 'Por Resultados', 'نتائج سے', 'परिणाम से', 'Mula sa Mga resulta', 'नतिजाबाट', 'ফলাফল থেকে', 'Daripada Keputusan'],
  op_link: ['From a link', 'من رابط', 'Depuis un lien', 'Desde un enlace', 'Por um link', 'لنک سے', 'लिंक से', 'Mula sa link', 'लिङ्कबाट', 'লিংক থেকে', 'Daripada pautan'],
  op_ride: ['From a past booking', 'من حجز سابق', 'Depuis une réservation passée', 'Desde una reserva pasada', 'Por uma reserva passada', 'پچھلی بکنگ سے', 'पिछली बुकिंग से', 'Mula sa dating booking', 'विगतको बुकिङबाट', 'আগের বুকিং থেকে', 'Daripada tempahan lalu'],
  op_card: ['From Community', 'من المجتمع', 'Depuis Communauté', 'Desde Comunidad', 'Pela Comunidade', 'کمیونٹی سے', 'समुदाय से', 'Mula sa Komunidad', 'समुदायबाट', 'কমিউনিটি থেকে', 'Daripada Komuniti'],
  op_mine: ['From My results', 'من نتائجي', 'Depuis Mes résultats', 'Desde Mis resultados', 'Por Os meus resultados', 'میرے نتائج سے', 'मेरे परिणाम से', 'Mula sa Mga resulta ko', 'मेरो नतिजाबाट', 'আমার ফলাফল থেকে', 'Daripada Keputusan saya'],
  editPost: ['Edit post', 'تعديل المنشور', 'Modifier la publication', 'Editar publicación', 'Editar publicação', 'پوسٹ میں ترمیم', 'पोस्ट संपादित करें', 'I-edit ang post', 'पोस्ट सम्पादन', 'পোস্ট সম্পাদনা', 'Edit siaran'],
  publish: ['Publish', 'نشر', 'Publier', 'Publicar', 'Publicar', 'شائع کریں', 'प्रकाशित करें', 'Ilathala', 'प्रकाशित गर्नुहोस्', 'প্রকাশ করুন', 'Terbitkan'],
  unpublish: ['Unpublish', 'إلغاء النشر', 'Dépublier', 'Retirar', 'Despublicar', 'اشاعت ختم کریں', 'अप्रकाशित करें', 'Bawiin ang paglathala', 'अप्रकाशित गर्नुहोस्', 'প্রকাশ বাতিল', 'Nyahterbit'],
  exp: ['Export', 'تصدير', 'Exporter', 'Exportar', 'Exportar', 'ایکسپورٹ', 'निर्यात', 'I-export', 'निर्यात', 'এক্সপোর্ট', 'Eksport'],
  newPost: ['New post', 'منشور جديد', 'Nouvelle publication', 'Nueva publicación', 'Nova publicação', 'نئی پوسٹ', 'नई पोस्ट', 'Bagong post', 'नयाँ पोस्ट', 'নতুন পোস্ট', 'Siaran baharu'],
  allF: ['All', 'الكل', 'Tous', 'Todos', 'Todos', 'سب', 'सभी', 'Lahat', 'सबै', 'সব', 'Semua'],
  year: ['Year', 'السنة', 'Année', 'Año', 'Ano', 'سال', 'वर्ष', 'Taon', 'वर्ष', 'বছর', 'Tahun'],
  org: ['Organiser', 'المنظم', 'Organisateur', 'Organizador', 'Organizador', 'منتظم', 'आयोजक', 'Organizer', 'आयोजक', 'আয়োজক', 'Penganjur'],
  orgAr: ['Organiser in Arabic', 'المنظم بالعربية', 'Organisateur en arabe', 'Organizador en árabe', 'Organizador em árabe', 'منتظم عربی میں', 'आयोजक अरबी में', 'Organizer sa Arabic', 'आयोजक अरबीमा', 'আয়োজক আরবিতে', 'Penganjur dalam bahasa Arab'],
  city: ['City', 'المدينة', 'Ville', 'Ciudad', 'Cidade', 'شہر', 'शहर', 'Lungsod', 'सहर', 'শহর', 'Bandar'],
  cityAr: ['City in Arabic', 'المدينة بالعربية', 'Ville en arabe', 'Ciudad en árabe', 'Cidade em árabe', 'شہر عربی میں', 'शहर अरबी में', 'Lungsod sa Arabic', 'सहर अरबीमा', 'শহর আরবিতে', 'Bandar dalam bahasa Arab'],
  hasWait: ['Has waiting', 'فيه طلبات بانتظار', 'Avec demandes en attente', 'Con pendientes', 'Com pendentes', 'انتظار والے', 'प्रतीक्षा वाले', 'May naghihintay', 'प्रतीक्षामा भएका', 'অপেক্ষমাণ আছে', 'Ada yang menunggu'],
  qAll: ['Search races, finishers, accounts', 'ابحث في السباقات والمتسابقين والحسابات', 'Rechercher courses, classés, comptes', 'Buscar carreras, finalistas, cuentas', 'Pesquisar provas, classificados, contas', 'ریسیں، شرکاء، اکاؤنٹس تلاش کریں', 'दौड़ें, फिनिशर, खाते खोजें', 'Maghanap ng karera, nakatapos, account', 'दौड, फिनिसर, खाता खोज्नुहोस्', 'রেস, ফিনিশার, অ্যাকাউন্ট খুঁজুন', 'Cari perlumbaan, penamat, akaun'],
  accounts: ['Accounts', 'الحسابات', 'Comptes', 'Cuentas', 'Contas', 'اکاؤنٹس', 'खाते', 'Mga account', 'खाताहरू', 'অ্যাকাউন্ট', 'Akaun'],
  account: ['Account', 'الحساب', 'Compte', 'Cuenta', 'Conta', 'اکاؤنٹ', 'खाता', 'Account', 'खाता', 'অ্যাকাউন্ট', 'Akaun'],
  phone: ['Mobile', 'الجوال', 'Mobile', 'Móvil', 'Telemóvel', 'موبائل', 'मोबाइल', 'Mobile', 'मोबाइल', 'মোবাইল', 'Telefon bimbit'],
  noRes: ['Nothing found.', 'لا توجد نتائج.', 'Rien trouvé.', 'No se encontró nada.', 'Nada encontrado.', 'کچھ نہیں ملا۔', 'कुछ नहीं मिला।', 'Walang nakita.', 'केही भेटिएन।', 'কিছু পাওয়া যায়নি।', 'Tiada yang dijumpai.'],
  noPosts: ['No posts yet.', 'لا توجد منشورات بعد.', 'Aucune publication pour le moment.', 'Aún no hay publicaciones.', 'Ainda não há publicações.', 'ابھی کوئی پوسٹ نہیں۔', 'अभी कोई पोस्ट नहीं।', 'Wala pang post.', 'अझै कुनै पोस्ट छैन।', 'এখনও কোনো পোস্ট নেই।', 'Belum ada siaran.'],
  typeMore: ['Type more to narrow', 'اكتب أكثر لتضييق النتائج', 'Tapez plus pour affiner', 'Escribe más para acotar', 'Escreva mais para refinar', 'مزید لکھ کر محدود کریں', 'सीमित करने के लिए और लिखें', 'Mag-type pa para paliitin', 'साँघुरो पार्न थप टाइप गर्नुहोस्', 'সংকুচিত করতে আরও লিখুন', 'Taip lagi untuk mengecilkan'],
  sureH: ['Sure matches', 'مطابقات مؤكدة', 'Correspondances sûres', 'Coincidencias seguras', 'Correspondências certas', 'یقینی مماثلتیں', 'पक्के मिलान', 'Mga siguradong tugma', 'पक्का मिलानहरू', 'নিশ্চিত মিল', 'Padanan pasti'],
  approveN: ['Approve the {0} ticked', 'الموافقة على الـ {0} المحددة', 'Approuver les {0} cochés', 'Aprobar los {0} marcados', 'Aprovar os {0} marcados', '{0} منتخب منظور کریں', '{0} चुने हुए स्वीकृत करें', 'Aprubahan ang {0} na naka-tsek', '{0} छानिएका स्वीकृत गर्नुहोस्', '{0}টি চিহ্নিত অনুমোদন করুন', 'Luluskan {0} yang ditanda'],
  selAll: ['Select all', 'تحديد الكل', 'Tout sélectionner', 'Seleccionar todo', 'Selecionar tudo', 'سب منتخب کریں', 'सभी चुनें', 'Piliin lahat', 'सबै छान्नुहोस्', 'সব নির্বাচন করুন', 'Pilih semua'],
  selRow: ['Select {0}', 'تحديد {0}', 'Sélectionner {0}', 'Seleccionar {0}', 'Selecionar {0}', '{0} منتخب کریں', '{0} चुनें', 'Piliin si {0}', '{0} छान्नुहोस्', '{0} নির্বাচন করুন', 'Pilih {0}'],
  nothingW: ['Nothing is waiting.', 'لا يوجد شيء بالانتظار.', 'Rien en attente.', 'No hay nada pendiente.', 'Nada a aguardar.', 'کچھ انتظار میں نہیں۔', 'कुछ भी प्रतीक्षा में नहीं।', 'Walang naghihintay.', 'केही प्रतीक्षामा छैन।', 'কিছুই অপেক্ষায় নেই।', 'Tiada yang menunggu.'],
  suggested: ['Suggested', 'مقترح', 'Suggéré', 'Sugerido', 'Sugerido', 'تجویز کردہ', 'सुझाए गए', 'Iminumungkahi', 'सुझाइएको', 'প্রস্তাবিত', 'Dicadangkan'],
  booked: ['Booked with us', 'حجز معنا', 'A réservé chez nous', 'Reservó con nosotros', 'Reservou connosco', 'ہمارے ساتھ بکنگ', 'हमारे साथ बुक किया', 'Nag-book sa amin', 'हामीसँग बुक गरेको', 'আমাদের সাথে বুক করেছেন', 'Menempah dengan kami'],
  yes: ['Yes', 'نعم', 'Oui', 'Sí', 'Sim', 'ہاں', 'हाँ', 'Oo', 'हो', 'হ্যাঁ', 'Ya'],
  no: ['No', 'لا', 'Non', 'No', 'Não', 'نہیں', 'नहीं', 'Hindi', 'होइन', 'না', 'Tidak'],
  nat: ['Nationality', 'الجنسية', 'Nationalité', 'Nacionalidad', 'Nacionalidade', 'قومیت', 'राष्ट्रीयता', 'Nasyonalidad', 'राष्ट्रियता', 'জাতীয়তা', 'Kewarganegaraan'],
  showMore: ['Show more', 'عرض المزيد', 'Afficher plus', 'Mostrar más', 'Mostrar mais', 'مزید دکھائیں', 'और दिखाएँ', 'Magpakita pa', 'थप देखाउनुहोस्', 'আরও দেখান', 'Tunjuk lagi'],
  ticked: ['{0} ticked', '{0} محددة', '{0} cochés', '{0} marcados', '{0} marcados', '{0} منتخب', '{0} चुने गए', '{0} naka-tsek', '{0} छानिएका', '{0}টি চিহ্নিত', '{0} ditanda'],
  unlinkedN: ['{0} unlinked', 'تم إلغاء ربط {0}', '{0} déliés', '{0} desvinculados', '{0} ligações removidas', '{0} کے لنک ہٹا دیے گئے', '{0} के लिंक हटाए गए', '{0} ang inalisan ng link', '{0} को लिङ्क हटाइयो', '{0}টির লিংক সরানো হয়েছে', '{0} dinyahpaut'],
  badgeGive: ['Give finisher badge', 'منح شارة الإنجاز', 'Donner le badge de finisher', 'Dar insignia de finalista', 'Dar emblema de finalista', 'فنشر بیج دیں', 'फिनिशर बैज दें', 'Ibigay ang finisher badge', 'फिनिसर ब्याज दिनुहोस्', 'ফিনিশার ব্যাজ দিন', 'Beri lencana penamat'],
  badgeTake: ['Take badge back', 'سحب الشارة', 'Reprendre le badge', 'Retirar insignia', 'Retirar emblema', 'بیج واپس لیں', 'बैज वापस लें', 'Bawiin ang badge', 'ब्याज फिर्ता लिनुहोस्', 'ব্যাজ ফিরিয়ে নিন', 'Ambil semula lencana'],
  badgeGiven: ['Badge given: {0}', 'تم منح الشارة: {0}', 'Badge donné : {0}', 'Insignia dada: {0}', 'Emblema dado: {0}', 'بیج دیا گیا: {0}', 'बैज दिया गया: {0}', 'Naibigay ang badge: {0}', 'ब्याज दिइयो: {0}', 'ব্যাজ দেওয়া হয়েছে: {0}', 'Lencana diberi: {0}'],
  badgeTaken: ['Badge taken back: {0}', 'تم سحب الشارة: {0}', 'Badge repris : {0}', 'Insignia retirada: {0}', 'Emblema retirado: {0}', 'بیج واپس لیا گیا: {0}', 'बैज वापस लिया गया: {0}', 'Binawi ang badge: {0}', 'ब्याज फिर्ता लिइयो: {0}', 'ব্যাজ ফিরিয়ে নেওয়া হয়েছে: {0}', 'Lencana diambil semula: {0}'],
  openAcc: ['Open account', 'فتح الحساب', 'Ouvrir le compte', 'Abrir cuenta', 'Abrir conta', 'اکاؤنٹ کھولیں', 'खाता खोलें', 'Buksan ang account', 'खाता खोल्नुहोस्', 'অ্যাকাউন্ট খুলুন', 'Buka akaun'],
  bookings: ['Bookings', 'الحجوزات', 'Réservations', 'Reservas', 'Reservas', 'بکنگز', 'बुकिंग', 'Mga booking', 'बुकिङहरू', 'বুকিং', 'Tempahan'],
  wa: ['WhatsApp', 'واتساب', 'WhatsApp', 'WhatsApp', 'WhatsApp', 'واٹس ایپ', 'व्हाट्सऐप', 'WhatsApp', 'ह्वाट्सएप', 'হোয়াটসঅ্যাপ', 'WhatsApp'],
  other: ['Other results', 'نتائج أخرى', 'Autres résultats', 'Otros resultados', 'Outros resultados', 'دیگر نتائج', 'अन्य परिणाम', 'Iba pang resulta', 'अन्य नतिजा', 'অন্যান্য ফলাফল', 'Keputusan lain'],
  otherNone: ['No other results.', 'لا توجد نتائج أخرى.', 'Aucun autre résultat.', 'No hay otros resultados.', 'Sem outros resultados.', 'کوئی دوسرا نتیجہ نہیں۔', 'कोई अन्य परिणाम नहीं।', 'Walang ibang resulta.', 'अरू नतिजा छैन।', 'অন্য কোনো ফলাফল নেই।', 'Tiada keputusan lain.'],
  move: ['Move to another account', 'نقل إلى حساب آخر', 'Déplacer vers un autre compte', 'Mover a otra cuenta', 'Mover para outra conta', 'دوسرے اکاؤنٹ میں منتقل کریں', 'दूसरे खाते में ले जाएँ', 'Ilipat sa ibang account', 'अर्को खातामा सार्नुहोस्', 'অন্য অ্যাকাউন্টে সরান', 'Pindah ke akaun lain'],
  moved: ['Moved {0} to {1}', 'تم نقل {0} إلى {1}', '{0} déplacé vers {1}', '{0} movido a {1}', '{0} movido para {1}', '{0} کو {1} میں منتقل کر دیا گیا', '{0} को {1} में ले जाया गया', 'Nailipat si {0} kay {1}', '{0} लाई {1} मा सारियो', '{0}-কে {1}-এ সরানো হয়েছে', '{0} dipindah ke {1}'],
  legsS: ['Legs', 'المراحل', 'Épreuves', 'Segmentos', 'Segmentos', 'مراحل', 'चरण', 'Mga bahagi', 'चरणहरू', 'ধাপ', 'Segmen'],
  saveS: ['Save', 'حفظ', 'Enregistrer', 'Guardar', 'Guardar', 'محفوظ کریں', 'सहेजें', 'I-save', 'सेभ गर्नुहोस्', 'সংরক্ষণ করুন', 'Simpan'],
  savedS: ['Saved', 'تم الحفظ', 'Enregistré', 'Guardado', 'Guardado', 'محفوظ ہو گیا', 'सहेजा गया', 'Na-save', 'सेभ भयो', 'সংরক্ষিত', 'Disimpan'],
  editRow: ['Edit row', 'تعديل الصف', 'Modifier la ligne', 'Editar fila', 'Editar linha', 'قطار میں ترمیم', 'पंक्ति संपादित करें', 'I-edit ang hilera', 'पङ्क्ति सम्पादन', 'সারি সম্পাদনা', 'Edit baris'],
  asRider: ['As the rider sees it', 'كما يراه العميل', 'Comme le client le voit', 'Como lo ve el cliente', 'Como o cliente vê', 'جیسا گاہک دیکھتا ہے', 'जैसा ग्राहक देखता है', 'Gaya ng nakikita ng customer', 'ग्राहकले देखेजस्तै', 'গ্রাহক যেমন দেখেন', 'Seperti pelanggan lihat'],
  cert: ['Certificate', 'الشهادة', 'Certificat', 'Certificado', 'Certificado', 'سرٹیفکیٹ', 'प्रमाणपत्र', 'Sertipiko', 'प्रमाणपत्र', 'সনদ', 'Sijil'],
  copy: ['Copy result', 'نسخ النتيجة', 'Copier le résultat', 'Copiar resultado', 'Copiar resultado', 'نتیجہ کاپی کریں', 'परिणाम कॉपी करें', 'Kopyahin ang resulta', 'नतिजा कपी गर्नुहोस्', 'ফলাফল কপি করুন', 'Salin keputusan'],
  copied: ['Copied', 'تم النسخ', 'Copié', 'Copiado', 'Copiado', 'کاپی ہو گیا', 'कॉपी हो गया', 'Nakopya', 'कपी भयो', 'কপি হয়েছে', 'Disalin'],
  tags: ['Tags', 'الوسوم', 'Étiquettes', 'Etiquetas', 'Etiquetas', 'ٹیگز', 'टैग', 'Mga tag', 'ट्यागहरू', 'ট্যাগ', 'Tag'],
  linkedBy: ['Linked {0} by {1}', 'رُبط {0} بواسطة {1}', 'Lié le {0} par {1}', 'Vinculado el {0} por {1}', 'Ligado em {0} por {1}', '{0} کو {1} نے منسلک کیا', '{0} को {1} ने लिंक किया', 'Na-link noong {0} ni {1}', '{0} मा {1} ले जोड्नुभयो', '{0}-এ {1} যুক্ত করেছেন', 'Dipautkan pada {0} oleh {1}'],
  srcClaim: ['Rider asked', 'طلب العميل', 'Demande du client', 'Lo pidió el cliente', 'Pedido do cliente', 'گاہک کی درخواست', 'ग्राहक का अनुरोध', 'Hiniling ng customer', 'ग्राहकको अनुरोध', 'গ্রাহকের অনুরোধ', 'Permintaan pelanggan'],
  srcStaff: ['By staff', 'من الموظفين', 'Par l’équipe', 'Por el personal', 'Pela equipa', 'عملے کی طرف سے', 'स्टाफ़ द्वारा', 'Ng staff', 'कर्मचारीद्वारा', 'কর্মীর দ্বারা', 'Oleh kakitangan'],
  srcSugg: ['Suggestion', 'اقتراح', 'Suggestion', 'Sugerencia', 'Sugestão', 'تجویز', 'सुझाव', 'Mungkahi', 'सुझाव', 'প্রস্তাব', 'Cadangan'],
  close: ['Close', 'إغلاق', 'Fermer', 'Cerrar', 'Fechar', 'بند کریں', 'बंद करें', 'Isara', 'बन्द गर्नुहोस्', 'বন্ধ করুন', 'Tutup'],
  sp_triathlon: ['Triathlon', 'ترايثلون', 'Triathlon', 'Triatlón', 'Triatlo', 'ٹرائتھلون', 'ट्रायथलॉन', 'Triathlon', 'ट्रायथलन', 'ট্রায়াথলন', 'Triatlon'],
  sp_duathlon: ['Duathlon', 'دواثلون', 'Duathlon', 'Duatlón', 'Duatlo', 'ڈوآتھلون', 'डुएथलॉन', 'Duathlon', 'डुएथलन', 'ডুয়াথলন', 'Duatlon'],
  sp_aquathlon: ['Aquathlon', 'أكواثلون', 'Aquathlon', 'Acuatlón', 'Aquatlo', 'ایکواتھلون', 'एक्वाथलॉन', 'Aquathlon', 'एक्वाथलन', 'অ্যাকুয়াথলন', 'Akuatlon'],
  sp_running: ['Running', 'الجري', 'Course à pied', 'Carrera a pie', 'Corrida', 'دوڑ', 'दौड़', 'Pagtakbo', 'दौड', 'দৌড়', 'Larian'],
  sp_cycling: ['Cycling', 'الدراجات', 'Cyclisme', 'Ciclismo', 'Ciclismo', 'سائیکلنگ', 'साइक्लिंग', 'Pagbibisikleta', 'साइक्लिङ', 'সাইক্লিং', 'Berbasikal'],
  sp_swimming: ['Swimming', 'السباحة', 'Natation', 'Natación', 'Natação', 'تیراکی', 'तैराकी', 'Paglangoy', 'पौडी', 'সাঁতার', 'Renang'],
  sp_fitness: ['Fitness', 'اللياقة', 'Fitness', 'Fitness', 'Fitness', 'فٹنس', 'फिटनेस', 'Fitness', 'फिटनेस', 'ফিটনেস', 'Kecergasan'],
  sp_other: ['Other', 'أخرى', 'Autre', 'Otro', 'Outro', 'دیگر', 'अन्य', 'Iba pa', 'अन्य', 'অন্যান্য', 'Lain-lain'],
};
function _rxT(k, a, b) { const row = RXM_T[k] || [k], i = RXM_LANGS.indexOf(S.lang); let w = row[i < 0 ? 0 : i] || row[0]; if (a != null) w = w.replace('{0}', a); if (b != null) w = w.replace('{1}', b); return w; }
function _rxD() { return window._rsxmDeps || {}; }
function _rxIc(k, px) { const f = _rxD().ic; return f ? f(k, px || 16) : ''; }
function _rxM() { return S._rsxm; }
const RX_LEGS = ['swim', 't1', 'bike', 't2', 'run'];
const _rxS = (v, n) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '').slice(0, n || 120);
const _rxN = (v) => { const n = typeof v === 'number' ? v : /^\d{1,5}$/.test(String(v || '').trim()) ? Number(v) : NaN; return Number.isFinite(n) && n > 0 ? Math.floor(n) : null; };
function _rxSec(t) { const p = String(t || '').trim().split(':'); if (!p[0] || p.some((x, i) => !(i === p.length - 1 ? /^\d{1,3}(\.\d{1,3})?$/ : /^\d{1,3}$/).test(x))) return Infinity; return p.reduce((a, x) => a * 60 + Number(x), 0); }
function _rxFold(s) { return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
function _rxKey(s) { return _rxFold(s).split(' ').sort().join(' '); }
function _rxLegName(k) { return RXM_T['l_' + k] ? _rxT('l_' + k) : /^s[1-8]$/.test(k) ? _rxT('l_split').replace('{n}', k.slice(1)) : k; }
function _rxCName(c) { return (S.lang === 'ar' && c.name_ar) || c.name || c.k; }
// A run's own fields on a row (2026-12-07, migration 20261207210000): chip time, pace, nationality (two letters), how
// many are in the age group. Only the ones the row has, so a race without them is saved as it was.
function _rxRun(r) {
  const o = {}, ct = _rxS(r.ct, 20), p = _rxS(r.p, 30), nat = _rxS(r.nat, 2).toUpperCase(), an = _rxN(r.an), gt = _rxS(r.gt, 20), lc = _rxN(r.lc);
  if (lc) o.lc = lc; // how many laps a cycling race's rider rode (2026-12-08, migration 20261208210000); one who did not complete them is a DNF with the laps done
  if (gt) o.gt = gt; // the gun time of a race ranked by its chip time (10K-JED, migration 20261207220000): kept as it came, no field edits it
  if (ct) o.ct = ct; if (p) o.p = p; if (/^[A-Z]{2}$/.test(nat)) o.nat = nat; if (an) o.an = an;
  // a leg's laps (2026-12-08, the S3F U20 Series Jeddah 2; migration 20261208220000): kept as they came, no field edits them
  if (r.lp && typeof r.lp === 'object' && !Array.isArray(r.lp)) {
    const lp = {}; for (const k of Object.keys(r.lp).slice(0, 8)) if (Array.isArray(r.lp[k]) && r.lp[k].length) lp[_rxS(k, 20).toLowerCase()] = r.lp[k].slice(0, 30).map((t) => _rxS(t, 20));
    if (Object.keys(lp).length) o.lp = lp;
  }
  return o;
}
// The whole race as a working copy (plain objects, saved whole by staff_result_detail_save).
function _rxRead(d) {
  const ok = d && typeof d === 'object' && Array.isArray(d.contests) && Array.isArray(d.rows);
  const contests = (ok ? d.contests : []).filter((c) => c && _rxS(c.k, 20)).map((c) => ({ k: _rxS(c.k, 20), name: _rxS(c.name, 80), name_ar: _rxS(c.name_ar, 80), team: c.team === true,
    grp: _rxS(c.grp, 80), grp_ar: _rxS(c.grp_ar, 80), tab: _rxS(c.tab, 80), tab_ar: _rxS(c.tab_ar, 80), pair: c.pair === true && c.team !== true,
    link: _rxS(c.link, 500), cert: _rxS(c.cert, 500), d: _rxS(c.d, 60), d_ar: _rxS(c.d_ar, 60), book: _rxS(c.book, 40), at: _rxS(c.at, 8), lc: _rxN(c.lc), legs: (Array.isArray(c.legs) ? c.legs : []).map((x) => _rxS(x, 20).toLowerCase()).filter(Boolean),
    ...(c.lpm && typeof c.lpm === 'object' && !Array.isArray(c.lpm) && Object.keys(c.lpm).length ? { lpm: c.lpm } : {}) }));
  const rows = (ok ? d.rows : []).filter((r) => r && _rxS(r.n)).map((r) => {
    const legs = {}; if (r.legs && typeof r.legs === 'object') for (const k of Object.keys(r.legs)) { const L = Array.isArray(r.legs[k]) ? r.legs[k] : []; legs[_rxS(k, 20).toLowerCase()] = [_rxS(L[0], 20), _rxS(L[1], 30), _rxN(L[2]), _rxN(L[3])]; }
    return { id: _rxS(r.id, 40), x: _rxS(r.x, 40), k: _rxS(r.k, 20), b: _rxS(r.b, 12), n: _rxS(r.n), ag: _rxS(r.ag, 30), g: /^[FM]$/.test(_rxS(r.g, 1).toUpperCase()) ? _rxS(r.g, 1).toUpperCase() : '',
      r: _rxN(r.r), gr: _rxN(r.gr), ar: _rxN(r.ar), t: _rxS(r.t, 20), legs, w: _rxS(r.w), tm: _rxS(r.tm, 40), ..._rxRun(r) };
  });
  return { source: ok ? _rxS(d.source, 40) : '', contests, rows };
}
// A big race (its rows are in the database's table, migration 20261208230000): the working copy holds the linked rows,
// the rows whose name is an account's (staff_result_suggest) and the rows a search finds (result_rows). Nothing is edited.
function _rxBigAdd(M, list) {
  const got = _rxRead({ contests: M.d.contests, rows: Array.isArray(list) ? list : [] }).rows, have = new Set(M.d.rows.map((r) => r.id));
  let n = 0; for (const r of got) if (r.id && !have.has(r.id) && M.d.contests.some((c) => c.k === r.k)) { M.d.rows.push(r); have.add(r.id); n++; }
  if (n) M.sg = null;
  return n;
}
async function _rxBigSugg() {
  const M = _rxM(), a = await _rxRpc('staff_result_suggest', { p_rid: M.id });
  if (_rxM() !== M || !a || a.error || !Array.isArray(a.data)) return;
  if (_rxBigAdd(M, a.data.map((x) => x && x.row))) _rxDraw();
}
function _rxLegKeys(M, k) {
  const c = M.d.contests.find((x) => x.k === k), seen = new Set(c ? c.legs : []);
  for (const r of M.d.rows) if (r.k === k) for (const lk of Object.keys(r.legs)) seen.add(lk);
  const at = (x) => { const i = c ? c.legs.indexOf(x) : -1; if (i >= 0) return i; const j = RX_LEGS.indexOf(x); return 100 + (j < 0 ? RX_LEGS.length : j); };
  return [...seen].sort((a, b) => at(a) - at(b));
}
async function _rxRpc(fn, args) { try { return await sb.rpc(fn, args); } catch (e) { return { error: e }; } }

// ── Open, read ──────────────────────────────────────────────────────────────────────────────────────
async function _rsxmOpen() {
  const M = _rxM(); if (!M) return;
  M.tab = M.tab || 'links'; M.busy = true; M.err = ''; _rxDraw();
  const [g, l] = await Promise.all([_rxRpc('staff_result_get', { p_rid: M.id }), _rxRpc('staff_result_links', { p_rid: M.id })]);
  if (_rxM() !== M) return;
  M.busy = false;
  if (!g || g.error || !g.data) { M.err = _rxT('err'); _rxDraw(); return; }
  M.post = g.data; M.d = _rxRead(g.data.detail); M.badge = g.data.badge || ''; M.base = JSON.stringify(g.data.detail || null); M.dv = typeof g.data.dv === 'string' ? g.data.dv : null; // what was read: a save checks nobody saved since (the server too, by dv)
  M.big = !!(g.data.detail && typeof g.data.detail.big === 'number');
  M.bigN = M.big && g.data.detail.stats && typeof g.data.detail.stats === 'object' ? Object.values(g.data.detail.stats).reduce((a, x) => a + (x && Number(x.n) > 0 ? Number(x.n) : 0), 0) : 0;
  if (M.big) M.tab = 'links';
  M.linksOk = !!(l && !l.error && l.data); M.links = M.linksOk && Array.isArray(l.data.links) ? l.data.links : [];
  M.k = ''; M.q = ''; M.f = ''; M.sg = null; M.hide = new Set();
  // the Finishers table (2026-12-10): its contest, gender, age group, nationality and booked filters, its sort, its ticks
  M.fk = M.big && M.d.contests.length ? M.d.contests[0].k : ''; M.fg = ''; M.fag = ''; M.fnat = ''; M.fbk = ''; M.so = { k: M.big ? 'r' : '', dir: 'asc' }; M.lim = 100; M.tick = new Set(); M.open = M.pin || '';
  if (M.pin && M.big && !M.d.rows.some((r) => r.id === M.pin)) { // a big race opened on a row a search found: that row is read
    const a = await _rxRpc('result_rows', { p_rid: M.id, p: { ids: [M.pin] } });
    if (_rxM() !== M) return;
    if (a && !a.error && a.data && a.data.ok) _rxBigAdd(M, a.data.rows);
  }
  if (!M.d.rows.length && M.tab === 'links' && !M.big) M.tab = 'import';
  const then = M.then || ''; M.then = '';
  if (/^edit:/.test(then) && !M.big) { const i = M.d.rows.findIndex((r) => r.id === then.slice(5)); if (i >= 0) { M.tab = 'edit'; _rxDraw(); _rxRowEdit(String(i)); } }
  _rxDraw(); _rxBooked(); _rxBadges(); if (M.big) { _rxBigSugg(); _rzBigLoad(true); }
  if (then === 'exp') _rzExpOpen();
}
async function _rxLinksLoad() {
  const M = _rxM(), l = await _rxRpc('staff_result_links', { p_rid: M.id });
  if (_rxM() !== M) return;
  if (l && !l.error && l.data) { M.links = Array.isArray(l.data.links) ? l.data.links : []; M.linksOk = true; }
  M.sg = null; _rxDraw();
  if (M.big) _rxBigSugg(); // a big race's proposals come from the database, 500 at a time: linked pairs leave room for the next
}
// Who booked the post's sessions (the race a rider chose, a relay's team and legs): a proposal's best evidence.
async function _rxBooked() {
  const M = _rxM(), ids = (M.post && Array.isArray(M.post.sessions) ? M.post.sessions : []).map(String).filter(Boolean).slice(0, 20);
  M.booked = new Map(); if (!ids.length) return;
  const all = []; // paged: a read stops at 1,000 rows
  for (let from = 0; ; from += 1000) {
    let r; try { r = await sb.from('queue_entries').select('id,customer_id,status,tri_race,tri_team,tri_legs,vl').in('session_id', ids).not('status', 'in', '(cancelled,removed,noshow)').order('id').range(from, from + 999); } catch (e) { r = { error: e }; }
    if (_rxM() !== M || !r || r.error || !Array.isArray(r.data)) return;
    all.push(...r.data); if (r.data.length < 1000) break;
  }
  for (const q of all) if (q && q.customer_id && !['cancelled', 'removed', 'noshow'].includes(String(q.status || ''))) { const id = String(q.customer_id); (M.booked.get(id) || M.booked.set(id, []).get(id)).push(q); } // every booking an account holds
  M.sg = null; _rxDraw();
}
async function _rxBadges() {
  const M = _rxM(), r = await _rxRpc('badge_catalog');
  if (_rxM() !== M || !r || r.error || !Array.isArray(r.data)) return;
  M.badges = r.data.filter((b) => b && b.id && !b.retired); _rxDraw();
}

// ── Proposals: a finisher and the accounts it may be ───────────────────────────────────────────────────────
function _rxAgeFit(row, c, date) {
  const m = /(?:^|\D)(\d{1,2})\s*-\s*(\d{1,2})(?!\d)/.exec(row.ag) || null, p = !m && /(?:^|\D)(\d{1,2})\s*\+/.exec(row.ag); // whole numbers: '2008-2009' (birth years) is no age group
  const bd = /^\d{4}-\d\d-\d\d/.test(String(c.birth_date || '')) ? String(c.birth_date).slice(0, 10) : '';
  if ((!m && !p) || !bd || !date) return 0;
  let age = Number(date.slice(0, 4)) - Number(bd.slice(0, 4)); if (date.slice(5) < bd.slice(5)) age--;
  const lo = Number(m ? m[1] : p[1]), hi = m ? Number(m[2]) : 200;
  return age >= lo - 1 && age <= hi + 1 ? 1 : -1; // a year's grace: organisers count the age on different days
}
function _rxGenFit(row, c) { const g = String(c.gender || '').toLowerCase(), cg = g === 'female' ? 'F' : g === 'male' ? 'M' : ''; return !row.g || !cg ? 0 : row.g === cg ? 1 : -1; }
function _rxSugg(M) {
  if (M.sg) return M.sg;
  const custs = (_rxD().custs ? _rxD().custs() : []).filter((c) => c && c.id && !c.merged_into && c.name);
  const byKey = new Map(); for (const c of custs) { const k = _rxKey(c.name); if (!k) continue; (byKey.get(k) || byKey.set(k, []).get(k)).push(c); }
  const linkedRows = new Set(M.links.filter((l) => l.status === 'linked').map((l) => l.row)), pairs = new Set(M.links.map((l) => l.row + '|' + l.customer));
  const date = M.post && M.post.date ? String(M.post.date).slice(0, 10) : '', booked = M.booked || new Map(), out = [];
  // each booked account's name folded once, not once per finisher
  const bookedW = custs.filter((c) => booked.has(String(c.id))).map((a) => { const w = _rxFold(a.name).split(' '); return { a, n: w.length, f: w[0], l: w[w.length - 1] }; });
  // sure needs one finisher with the name, one account with it, written the same way, two words at least (the database's
  // rule for a big race), and that account on no other row
  const rowKeys = new Map(); for (const r of M.d.rows) { const k = _rxKey(r.n); rowKeys.set(k, (rowKeys.get(k) || 0) + 1); }
  const linkedCusts = new Set(M.links.filter((l) => l.status === 'linked').map((l) => String(l.customer))), conBy = new Map(M.d.contests.map((x) => [x.k, x]));
  for (const row of M.d.rows) {
    const c = conBy.get(row.k); if (!c || c.team || !row.id || linkedRows.has(row.id)) continue;
    const rk = _rxKey(row.n), rf = _rxFold(row.n), exact = byKey.get(rk) || [], words = rf.split(' ');
    const near = words.length > 1 ? bookedW.filter((b) => b.n > 1 && b.f === words[0] && b.l === words[words.length - 1] && !exact.includes(b.a)).map((b) => b.a) : [];
    for (const a of [...exact, ...near]) {
      if (pairs.has(row.id + '|' + a.id) || M.hide.has(row.id + '|' + a.id)) continue;
      const isExact = exact.includes(a), bks = booked.get(String(a.id)) || [], bk = bks.length > 0, race = !!(c.book && bks.some((b) => b.tri_race === c.book || (b.vl && typeof b.vl === 'object' && `${b.vl.race}_${b.vl.div}` === c.book))), age = _rxAgeFit(row, a, date), gen = _rxGenFit(row, a);
      const score = (isExact ? 3 : 1.5) + (bk ? 2 : 0) + (race ? 1 : 0) + (gen > 0 ? 0.5 : gen < 0 ? -3 : 0) + (age > 0 ? 0.5 : age < 0 ? -2 : 0) - (isExact && exact.length > 1 ? 1 : 0);
      out.push({ row, c, a, exact: isExact, twins: isExact ? exact.length : 1, bk: !!bk, race, age, gen, score, sure: isExact && exact.length === 1 && words.length > 1 && rowKeys.get(rk) === 1 && rf === _rxFold(a.name) && !linkedCusts.has(String(a.id)) && gen >= 0 && age >= 0 });
    }
  }
  out.sort((x, y) => y.score - x.score || x.row.n.localeCompare(y.row.n));
  return (M.sg = out);
}

// ── Draw ────────────────────────────────────────────────────────────────────────────────────────────
function _rsxmHtml() {
  const M = _rxM(); if (!M) return '';
  const sk = _rxD().skel;
  if (M.busy && !M.post) return sk ? sk() : '';
  if (M.err && !M.post) return `<div class="rxm-top"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_rxBack')}">${esc(_rxT('back'))}</button></div><p class="cu-acc-err" role="alert">${esc(M.err)}</p>`;
  if (!M.post) return sk ? sk() : ''; // opened again after Back: the file is already here and the page draws before the race is read
  const tab = (k) => `<button type="button" role="tab" class="rxm-tab" data-tab="${k}" aria-selected="${M.tab === k}" data-on-click="${_on('_rxTab', k)}">${esc(_rxT(k === 'links' ? 'fin' : k === 'edit' ? 'results' : 'imp'))}</button>`;
  const has = M.big || M.d.rows.length > 0, exp = has && M.linksOk && typeof _can === 'function' && _can('export');
  return `<div class="rxm-top"><button type="button" class="btn-sm btn-secondary rxm-back" data-on-click="${_on('_rxBack')}">${esc(M.sure === 'leave' ? _rxT('leaveSure') : _rxT('back'))}</button>
      <span class="rxm-top-r">${has ? `<button type="button" class="btn-sm btn-secondary rxm-view" data-on-click="${_on('_rxSee')}">${esc(_rxT('view'))}</button>` : ''}${exp ? `<button type="button" class="btn-sm btn-secondary rzf-exp" data-on-click="${_on('_rzExpOpen')}">${esc(_rxT('exp'))}</button>` : ''}</span></div>
    <h2 class="rxm-title"><bdi>${esc((S.lang === 'ar' && M.post.title_ar) || M.post.title || '')}</bdi></h2>
    <div class="rzg rxm-meta">${_rzFigs(M)}${M.dirty ? `<strong class="rxm-dirty">${esc(_rxT('unsaved'))}</strong>` : ''}</div>
    <div class="rxm-tabs" role="tablist">${tab('links')}${M.big ? '' : tab('edit') + tab('import')}</div>
    ${M.err ? `<p class="cu-acc-err" role="alert">${esc(M.err)}</p>` : ''}
    <div class="rxm-body">${M.tab === 'links' ? _rzFinHtml(M) : M.tab === 'edit' ? _rxEditHtml(M) : _rxImpHtml(M)}</div>`;
}
function _rxDraw() {
  const h = document.getElementById('rsxm'); if (!h) return;
  const a = document.activeElement, id = a && h.contains(a) ? a.id : '', pos = id && typeof a.selectionStart === 'number' ? a.selectionStart : null;
  h.innerHTML = _rsxmHtml();
  if (id) { const el = document.getElementById(id); if (el) { try { el.focus({ preventScroll: true }); if (pos != null) el.setSelectionRange(pos, pos); } catch (_) {} } } // a box being typed in keeps its place
}
function _rxTab(k) { const M = _rxM(); M.tab = M.big ? 'links' : k; M.err = ''; M.sure = ''; M.pick = null; M.ed = null; M.edC = null; _rxDraw(); }
function _rxBack() {
  const M = _rxM();
  if (M.dirty && M.sure !== 'leave') { M.sure = 'leave'; _rxDraw(); return; }
  const f = _rxD().back; if (f) f();
}
function _rxSee() { const M = _rxM(), f = _rxD().view; if (f) f(M.id, { ...M.post, detailed: true, detail: M.big ? M.post.detail : M.d, mine: null, photo_url: null }); }
function _rxCan() { const d = _rxD(); if (d.canEdit && !d.canEdit()) { if (d.ro) d.ro(); return false; } return true; }
function _rxSay(msg) { const d = _rxD(); try { if (d.log) d.log(msg, { k: 'results', e: 'results', id: String(_rxM().id) }); if (d.toast) d.toast(msg, 'success'); } catch (_) {} }
function _rxRowLine(row, c) { return `<bdi>${esc(row.n)}</bdi> <span class="am-meta">${esc(_rxCName(c))}${row.b ? ' · ' + esc(_rxT('bib')) + ' <bdi dir="ltr">' + esc(row.b) + '</bdi>' : ''}${row.ag ? ' · <bdi dir="ltr">' + esc(row.ag) + '</bdi>' : ''}${row.t ? ' · <bdi dir="ltr">' + esc(row.t) + '</bdi>' : ''}${row.w ? ' · ' + esc(_rxT('withP')).replace('{0}', '<bdi>' + esc(row.w) + '</bdi>') : ''}</span>`; }
function _rxAccLine(a) { const ph = String(a.phone || ''); return `<bdi>${esc(a.name || '')}</bdi>${ph ? ` <span class="am-meta" dir="ltr">${esc(ph)}</span>` : ''}`; }

// ── Links ──────────────────────────────────────────────────────────────────────────────────────────
// A team's row (the user, 2026-12-07: "allow staff to associate a leg of the team race ... to an account and to
// associate/link the team to the 2 or 3 accounts who participated"): a line per leg with its time and who did it. An
// empty leg takes an account (Link an account: the team's other members and the relay's bookers first, then any account);
// an account may hold more than one leg, so a team is two or three accounts. Unlink takes one leg off an account: with
// no leg left, the account is off the team.
function _rxTeamLegs(M, r) { const c = M.d.contests.find((x) => x.k === r.k), at = (k) => { const i = c ? c.legs.indexOf(k) : -1; if (i >= 0) return i; const j = RX_LEGS.indexOf(k); return 100 + (j < 0 ? RX_LEGS.length : j); }; return Object.keys(r.legs).sort((a, b) => at(a) - at(b)); }
function _rxSlotsHtml(M, r, c, ls) {
  const legKs = _rxTeamLegs(M, r), ro = _rzRo();
  return `<div class="rxm-slots">${legKs.map((k) => {
      const who = ls.filter((l) => (l.legs || []).includes(k)), open = M.pick && M.pick.row === r.id && M.pick.leg === k;
      return `<div class="rxm-slot${who.length ? ' rxm-on' : ''}" data-leg="${esc(k)}"><div class="rxm-slot-h"><span class="rxm-slot-k">${esc(_rxLegName(k))} <bdi dir="ltr" class="am-meta">${esc((r.legs[k] || [''])[0])}</bdi></span>
          <div class="rxm-slot-who">${who.map((l) => { const key = 'leg|' + l.id + '|' + k; return `<div class="rxm-acc">${_rxIc('person', 14)} ${_rxAccLine(l)}${l.seen ? ` <span class="am-meta">${esc(_rxT('seen'))}</span>` : ''}
              ${ro ? '' : `<button type="button" class="btn-sm ${M.sure === key ? 'btn-red' : 'btn-secondary'} rxm-un" data-on-click="${_on('_rxLegOff', String(l.id), k)}">${esc(_rxT(M.sure === key ? 'unlinkSure' : 'unlink'))}</button>`}</div>`; }).join('')}
            ${who.length || ro ? '' : `<button type="button" class="btn-sm btn-secondary rxm-pick" aria-expanded="${!!open}" data-on-click="${_on('_rxPick', r.id, k)}">${esc(_rxT('linkAcc'))}</button>`}</div></div>
        ${open ? _rxPickHtml(M, r, c, ls) : ''}</div>`; }).join('')}</div>`;
}
// The account picker: under an individual's row (its proposals first), or under a team's leg (the team's other members and
// the relay's bookers first); typing searches every account on the device by name or mobile.
function _rxPickHtml(M, r, c, ls) {
  const P = M.pick, q = _rxFold(P.q), digits = String(P.q || '').replace(/\D/g, '');
  const mates = new Map(ls.map((l) => [String(l.customer), l])), has = c.team ? new Set(ls.filter((l) => (l.legs || []).includes(P.leg)).map((l) => String(l.customer))) : new Set(mates.keys());
  const custs = (_rxD().custs ? _rxD().custs() : []).filter((a) => a && a.id && !a.merged_into && a.name && !has.has(String(a.id)));
  const why = (a) => (c.team && mates.has(String(a.id)) ? _rxT('onTeam') : '');
  let cand;
  if (q.length >= 2 || digits.length >= 4) cand = custs.filter((a) => (q.length >= 2 && _rxFold(a.name).includes(q)) || (digits.length >= 4 && String(a.phone || '').replace(/\D/g, '').includes(digits))).slice(0, 12).map((a) => ({ a, why: why(a) }));
  else if (c.team) {
    const booked = M.booked || new Map(), team = custs.filter((a) => mates.has(String(a.id))).map((a) => ({ a, why: _rxT('onTeam') }));
    cand = team.concat(custs.filter((a) => !mates.has(String(a.id)) && c.book && (booked.get(String(a.id)) || []).some((b) => b.tri_race === c.book)).slice(0, 20).map((a) => ({ a, why: _rxT('bookedRelay') })));
  } else cand = _rxSugg(M).filter((x) => x.row.id === r.id).map((x) => ({ a: x.a, why: _rxT(x.exact ? 'rName' : 'rNear') }));
  const taken = P.taken ? `<div class="rxm-taken" role="alert">${esc(_rxT('taken', P.taken.was))} <button type="button" class="btn-sm btn-red rxm-rep" data-on-click="${_on('_rxLink', r.id, P.taken.cust, 'staff', true)}">${esc(_rxT('replace'))}</button>
      <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_rxPick', r.id, '')}">${esc(_rxT('cancel'))}</button></div>` : '';
  return `<div class="rxm-picker">
    <input id="rxm-pq" type="search" placeholder="${esc(_rxT('pickAcc'))}" aria-label="${esc(_rxT('pickAcc'))}" value="${esc(P.q || '')}" data-on-input="${_on('_rxPickQ', _P('value'))}">
    ${P.err ? `<p class="cu-acc-err" role="alert">${esc(P.err)}</p>` : ''}${taken}
    <div class="rxm-cands">${cand.length ? cand.map((x) => `<div class="rxm-cand" data-cust="${esc(String(x.a.id))}"><div>${_rxAccLine(x.a)}${x.why ? ` <span class="tsm-chip">${esc(x.why)}</span>` : ''}</div>
      <button type="button" class="btn-sm btn-primary rxm-ok" data-on-click="${_on('_rxLink', r.id, String(x.a.id), 'staff')}">${esc(_rxT('link'))}</button></div>`).join('') : (q.length >= 2 || digits.length >= 4 ? `<p class="am-meta">${esc(_rxT('noAcc'))}</p>` : '')}</div></div>`;
}
function _rxSet(k, v) { const M = _rxM(); M[k] = v; M.sure = ''; _rxDraw(); }
function _rxPick(rowId, leg) { if (!rowId) return; const M = _rxM(), k = String(leg || ''); M.sure = ''; M.pick = M.pick && M.pick.row === rowId && M.pick.leg === k ? null : { row: rowId, leg: k, q: '', err: '', taken: null }; _rxDraw(); if (M.pick) { const i = document.getElementById('rxm-pq'); if (i) try { i.focus({ preventScroll: true }); } catch (_) {} } }
function _rxPickQ(v) { const M = _rxM(); if (!M.pick) return; M.pick.q = String(v || '').slice(0, 60); M.pick.err = ''; M.pick.taken = null; _rxDraw(); }
function _rxSkip(rowId, custId) { const M = _rxM(); M.hide.add(rowId + '|' + custId); M.sg = null; _rxDraw(); }
// The function is not in the database, or refuses this account: its part hides. A network blip or a timeout is not that.
function _rxGone(a) { if (!a) return true; if (!a.error) return !a.data; const c = String(a.error.code || ''), m = String(a.error.message || ''); return c === 'PGRST202' || c === '42883' || c === '42501' || /FORBIDDEN|could not find the function|permission denied/i.test(m); }
function _rxErrCode(r) { const m = String((r && r.error && r.error.message) || '').trim(); return /^ONE\b/.test(m) ? 'ONE' : m; } // ONE: the account holds another row of this contest (20261225200200)
async function _rxLink(rowId, custId, source, replace) {
  const M = _rxM(); if (!rowId || !_rxCan() || M.working) return; // a row not saved yet has no id
  const r = M.d.rows.find((x) => x.id === rowId), c = r && M.d.contests.find((x) => x.k === r.k); if (!r || !c) return;
  const P = M.pick && M.pick.row === rowId ? M.pick : null;
  let legs = [];
  if (c.team) { // the leg whose picker is open, added to the legs this account already holds on the team
    if (!P || !P.leg || !r.legs[P.leg]) { if (P) { P.err = _rxT('legsNeed'); _rxDraw(); } return; }
    const mine = M.links.find((l) => l.row === rowId && String(l.customer) === String(custId) && l.status === 'linked');
    legs = [...new Set([...(mine && Array.isArray(mine.legs) ? mine.legs : []), P.leg])];
  }
  M.working = true;
  const a = await _rxRpc('staff_result_link_save', { p: { rid: String(M.id), row: rowId, customer: String(custId), legs, status: 'linked', source: source === 'suggest' ? 'suggest' : 'staff', replace: replace === true, by: (_rxD().op && _rxD().op()) || null } });
  if (_rxM() !== M) return; M.working = false;
  if (a && a.error) {
    const code = _rxErrCode(a);
    if (code === 'TAKEN') { const was = M.links.find((l) => l.row === rowId && l.status === 'linked'); M.pick = { row: rowId, leg: '', q: P ? P.q : '', err: '', taken: { cust: String(custId), was: (was && was.name) || '' } }; _rxDraw(); return; }
    if (code === 'LEGS' && P) { P.err = _rxT('legsNeed'); _rxDraw(); return; }
    if (code === 'ONE') { if (P) P.err = _rxT('oneHeld'); else M.err = _rxT('oneHeld'); _rxDraw(); return; }
    const w = _rxD().werr; if (w) w(a, 'result link'); return;
  }
  const acc = (_rxD().custs ? _rxD().custs() : []).find((x) => String(x.id) === String(custId));
  _rxSay(_rxT('linked', c.team && P ? r.n + ' · ' + _rxLegName(P.leg) : r.n, (acc && acc.name) || ''));
  M.pick = null; M.err = ''; await _rxLinksLoad();
}
// One leg off an account, on a second tap: its other legs stay; with none left the account is off the team.
async function _rxLegOff(linkId, leg) {
  const M = _rxM(); if (!_rxCan() || M.working) return;
  const key = 'leg|' + linkId + '|' + leg;
  if (M.sure !== key) { M.sure = key; _rxDraw(); return; }
  M.sure = '';
  const l = M.links.find((x) => String(x.id) === String(linkId)), r = l && M.d.rows.find((x) => x.id === l.row); if (!l) return;
  const left = (l.legs || []).filter((k) => k !== leg);
  M.working = true;
  const a = left.length ? await _rxRpc('staff_result_link_save', { p: { rid: String(M.id), row: l.row, customer: String(l.customer), legs: left, status: 'linked', by: (_rxD().op && _rxD().op()) || null } })
    : await _rxRpc('staff_result_link_delete', { p_id: Number(linkId) });
  if (_rxM() !== M) return; M.working = false;
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'result unlink'); return; }
  _rxSay(_rxT('unlinked', ((r && r.n) || '') + ' · ' + _rxLegName(leg), l.name || ''));
  await _rxLinksLoad();
}
async function _rxDecide(linkId, status) {
  const M = _rxM(); if (!_rxCan() || M.working) return;
  const l = M.links.find((x) => String(x.id) === String(linkId)); if (!l) return;
  const r = M.d.rows.find((x) => x.id === l.row);
  M.working = true;
  const a = await _rxRpc('staff_result_link_save', { p: { rid: String(M.id), row: l.row, customer: String(l.customer), legs: l.legs || [], status, by: (_rxD().op && _rxD().op()) || null } });
  if (_rxM() !== M) return; M.working = false;
  if (a && a.error) {
    if (_rxErrCode(a) === 'TAKEN') { M.err = _rxT('takenBy', (M.links.find((x) => x.row === l.row && x.status === 'linked') || {}).name || ''); _rxDraw(); return; }
    if (_rxErrCode(a) === 'ONE') { M.err = _rxT('oneHeld'); _rxDraw(); return; }
    const w = _rxD().werr; if (w) w(a, 'result link'); return;
  }
  M.err = ''; _rxSay(_rxT(status === 'linked' ? 'linked' : 'declined', (r && r.n) || '', l.name || ''));
  await _rxLinksLoad();
}
async function _rxUnlink(linkId) {
  const M = _rxM(); if (!_rxCan()) return;
  if (M.sure !== 'un|' + linkId) { M.sure = 'un|' + linkId; _rxDraw(); return; }
  M.sure = '';
  const l = M.links.find((x) => String(x.id) === String(linkId)), r = l && M.d.rows.find((x) => x.id === l.row);
  const a = await _rxRpc('staff_result_link_delete', { p_id: Number(linkId) });
  if (_rxM() !== M) return;
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'result unlink'); return; }
  _rxSay(_rxT('unlinked', (r && r.n) || '', (l && l.name) || ''));
  await _rxLinksLoad();
}
async function _rxBulk() {
  const M = _rxM(); if (!_rxCan() || M.working) return;
  const items = _rxSugg(M).filter((x) => x.sure).map((x) => ({ row: x.row.id, customer: String(x.a.id), legs: [] })); if (!items.length) return;
  M.working = true;
  const a = await _rxRpc('staff_result_links_bulk', { p_rid: M.id, p_items: items, p_by: (_rxD().op && _rxD().op()) || null });
  if (_rxM() !== M) return; M.working = false;
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'result links'); return; }
  _rxSay(_rxT('bulkDone', (a.data && a.data.done) || 0));
  await _rxLinksLoad();
}
// The badge: saved with the post's own fields as they are (staff_result_save takes `badge`).
async function _rxBadge(v) {
  const M = _rxM(); if (!_rxCan() || M.bdgBusy) { _rxDraw(); return; }
  M.bdgBusy = true;
  const g = await _rxRpc('staff_result_get', { p_rid: M.id }); // the post as it is now: another staff member may have published or edited it since this page opened
  if (_rxM() !== M) return;
  if (!g || g.error || !g.data) { M.bdgBusy = false; const w = _rxD().werr; if (w && g && g.error) w(g, 'result badge'); else M.err = _rxT('err'); _rxDraw(); return; }
  const x = g.data;
  const p = { id: String(M.id), event: x.event, event_ar: x.event_ar, title: x.title, title_ar: x.title_ar, date: x.date || '', body: x.body, body_ar: x.body_ar, link: x.link || '',
    sessions: x.sessions || [], standings: x.standings || [], members_only: !!x.members_only, popup: x.popup !== false, status: x.status, badge: String(v || ''), by: (_rxD().op && _rxD().op()) || null };
  const a = await _rxRpc('staff_result_save', { p });
  M.bdgBusy = false;
  if (_rxM() !== M) return;
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'result badge'); _rxDraw(); return; }
  for (const k of ['event', 'event_ar', 'title', 'title_ar', 'date', 'body', 'body_ar', 'link', 'sessions', 'standings', 'members_only', 'popup', 'status']) M.post[k] = x[k];
  M.badge = String(v || ''); _rxSay(_rxT('badgeSaved'));
}

// ── Results: every row and contest by hand ───────────────────────────────────────────────────────────────
function _rxEditHtml(M) {
  if (M.edC) return _rxConForm(M);
  if (M.ed) return _rxRowForm(M);
  if (!M.k || !M.d.contests.some((c) => c.k === M.k)) M.k = M.d.contests.length ? M.d.contests[0].k : '';
  const c = M.d.contests.find((x) => x.k === M.k), rows = M.d.rows.map((r, i) => ({ r, i })).filter((x) => x.r.k === M.k).sort((a, b) => (a.r.r || 1e9) - (b.r.r || 1e9) || _rxSec(a.r.t) - _rxSec(b.r.t));
  const legKs = c ? _rxLegKeys(M, c.k) : [], linked = new Set(M.links.filter((l) => l.status === 'linked').map((l) => l.row));
  return `<div class="rxm-bar">${M.d.contests.length ? `<select aria-label="${esc(_rxT('contest'))}" data-on-change="${_on('_rxSet', 'k', _P('value'))}">${M.d.contests.map((x) => `<option value="${esc(x.k)}"${M.k === x.k ? ' selected' : ''}>${esc(_rxCName(x))}</option>`).join('')}</select>
      <button type="button" class="btn-sm btn-secondary rxm-edc" data-on-click="${_on('_rxConEdit', M.k)}">${esc(_rxT('editC'))}</button>` : ''}
      <button type="button" class="btn-sm btn-secondary rxm-addc" data-on-click="${_on('_rxConEdit', '')}">${esc(_rxT('addC'))}</button></div>
    ${c ? `<div class="tsm-acts rxm-acts"><button type="button" class="btn-sm btn-secondary rxm-add" data-on-click="${_on('_rxRowEdit', '-1')}">${esc(_rxT('addRow'))}</button>
      <button type="button" class="btn-sm btn-secondary rxm-recalc" data-on-click="${_on('_rxRecalc')}">${esc(_rxT('recalc'))}</button>
      <button type="button" class="btn-sm btn-primary rxm-save"${M.dirty ? '' : ' disabled'} data-on-click="${_on('_rxSave')}">${esc(_rxT('save'))}</button></div>
    <div class="rxm-tw"><table class="rxm-t"><thead><tr><th>${esc(_rxT('place'))}</th><th>${esc(_rxT('bib'))}</th><th>${esc(_rxT(c.team ? 'team' : 'name'))}</th>${c.team ? '' : `<th>${esc(_rxT('ag'))}</th>`}${legKs.map((k) => `<th>${esc(_rxLegName(k))}</th>`).join('')}<th>${esc(_rxT('time'))}</th><th></th></tr></thead>
      <tbody>${rows.map(({ r, i }) => `<tr data-i="${i}"${linked.has(r.id) ? ' class="rxm-on"' : ''}><td>${esc(String(r.r || '–'))}</td><td dir="ltr">${esc(r.b)}</td><td><bdi>${esc(r.n)}</bdi></td>${c.team ? '' : `<td dir="ltr">${esc(r.ag)}</td>`}${legKs.map((k) => `<td dir="ltr">${esc((r.legs[k] || [''])[0])}</td>`).join('')}<td dir="ltr"><strong>${esc(r.t)}</strong></td>
        <td><button type="button" class="btn-sm btn-secondary rxm-ed" data-on-click="${_on('_rxRowEdit', String(i))}">${esc(_rxT('edit'))}</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="am-meta">${esc(_rxT('noRace'))}</p>`}`;
}
function _rxInp(id, label, val, attrs) { return `<div class="form-group"><label for="${id}">${esc(label)}</label><input id="${id}" ${attrs || 'type="text"'} value="${esc(val == null ? '' : String(val))}" data-on-input="${_on('_rxField', id, _P('value'))}"></div>`; }
function _rxField(id, v) { const M = _rxM(), F = M.ed ? M.ed.f : M.edC ? M.edC.f : null; if (F) F[id] = v; }
function _rxRowEdit(i) {
  const M = _rxM(), n = Number(i), r = n >= 0 ? M.d.rows[n] : null, c = M.d.contests.find((x) => x.k === (r ? r.k : M.k)); if (!c) return;
  const f = { 'rx-k': r ? r.k : M.k, 'rx-b': r ? r.b : '', 'rx-n': r ? r.n : '', 'rx-ag': r ? r.ag : '', 'rx-g': r ? r.g : '', 'rx-t': r ? r.t : '', 'rx-r': r && r.r ? r.r : '', 'rx-gr': r && r.gr ? r.gr : '', 'rx-ar': r && r.ar ? r.ar : '', 'rx-x': r ? r.x : '',
    'rx-ct': r && r.ct ? r.ct : '', 'rx-p': r && r.p ? r.p : '', 'rx-nat': r && r.nat ? r.nat : '', 'rx-an': r && r.an ? r.an : '', 'rx-lc': r && r.lc ? r.lc : '' };
  const legKs = _rxLegKeys(M, c.k);
  for (const k of legKs) { const L = (r && r.legs[k]) || ['', '', null, null]; f['rx-l-' + k + '-0'] = L[0]; f['rx-l-' + k + '-1'] = L[1]; f['rx-l-' + k + '-2'] = L[2] || ''; f['rx-l-' + k + '-3'] = L[3] || ''; }
  M.ed = { i: n, f, legKs, sure: false }; M.err = ''; _rxDraw();
}
function _rxRowForm(M) {
  const E = M.ed, F = E.f, c = M.d.contests.find((x) => x.k === F['rx-k']) || M.d.contests[0];
  return `<div class="rxm-form"><div class="rsx-2"><div class="form-group"><label for="rx-k">${esc(_rxT('contest'))}</label><select id="rx-k" data-on-change="${_on('_rxField', 'rx-k', _P('value'))}">${M.d.contests.map((x) => `<option value="${esc(x.k)}"${F['rx-k'] === x.k ? ' selected' : ''}>${esc(_rxCName(x))}</option>`).join('')}</select></div>${_rxInp('rx-b', _rxT('bib'), F['rx-b'], 'type="text" maxlength="12" dir="ltr"')}</div>
    ${_rxInp('rx-n', _rxT(c.team ? 'team' : 'name'), F['rx-n'], 'type="text" maxlength="120"')}
    <div class="rsx-2">${_rxInp('rx-ag', _rxT('ag'), F['rx-ag'], 'type="text" maxlength="30" dir="ltr"')}<div class="form-group"><label for="rx-g">${esc(_rxT('gender'))}</label><select id="rx-g" data-on-change="${_on('_rxField', 'rx-g', _P('value'))}"><option value="">–</option><option value="F"${F['rx-g'] === 'F' ? ' selected' : ''}>${esc(_rxT('f'))}</option><option value="M"${F['rx-g'] === 'M' ? ' selected' : ''}>${esc(_rxT('m'))}</option></select></div></div>
    <div class="rsx-2">${_rxInp('rx-t', _rxT('time'), F['rx-t'], 'type="text" maxlength="20" dir="ltr" placeholder="1:23:45"')}${_rxInp('rx-r', _rxT('place'), F['rx-r'], 'type="text" inputmode="numeric" maxlength="5" dir="ltr"')}</div>
    <div class="rsx-2">${_rxInp('rx-gr', _rxT('gr'), F['rx-gr'], 'type="text" inputmode="numeric" maxlength="5" dir="ltr"')}${_rxInp('rx-ar', _rxT('ar'), F['rx-ar'], 'type="text" inputmode="numeric" maxlength="5" dir="ltr"')}</div>
    <div class="rsx-2">${_rxInp('rx-ct', _rxT('chip'), F['rx-ct'], 'type="text" maxlength="20" dir="ltr"')}${_rxInp('rx-p', _rxT('legP'), F['rx-p'], 'type="text" maxlength="30" dir="ltr"')}</div>
    <div class="rsx-2">${_rxInp('rx-nat', _rxT('nat2'), F['rx-nat'], 'type="text" maxlength="2" dir="ltr" placeholder="SA"')}${_rxInp('rx-an', _rxT('agN'), F['rx-an'], 'type="text" inputmode="numeric" maxlength="5" dir="ltr"')}</div>
    <div class="rsx-2">${_rxInp('rx-lc', _rxT('lapsR'), F['rx-lc'], 'type="text" inputmode="numeric" maxlength="3" dir="ltr"')}</div>
    ${E.legKs.map((k) => `<fieldset class="form-group rsx-fs rxm-legfs"><legend>${esc(_rxLegName(k))}</legend><div class="rxm-4">${_rxInp('rx-l-' + k + '-0', _rxT('legT'), F['rx-l-' + k + '-0'], 'type="text" maxlength="20" dir="ltr"')}${_rxInp('rx-l-' + k + '-1', _rxT('legP'), F['rx-l-' + k + '-1'], 'type="text" maxlength="30" dir="ltr"')}${_rxInp('rx-l-' + k + '-2', _rxT('legR'), F['rx-l-' + k + '-2'], 'type="text" inputmode="numeric" maxlength="5" dir="ltr"')}${_rxInp('rx-l-' + k + '-3', _rxT('legA'), F['rx-l-' + k + '-3'], 'type="text" inputmode="numeric" maxlength="5" dir="ltr"')}</div></fieldset>`).join('')}
    ${_rxInp('rx-x', _rxT('orgId'), F['rx-x'], 'type="text" maxlength="40" dir="ltr"')}
    ${M.err ? `<p class="cu-acc-err" role="alert">${esc(M.err)}</p>` : ''}
    <div class="tsm-acts"><button type="button" class="btn-primary rxm-rowok" data-on-click="${_on('_rxRowOk')}">${esc(_rxT('ok'))}</button>
      <button type="button" class="btn-secondary" data-on-click="${_on('_rxRowCancel')}">${esc(_rxT('cancel'))}</button>
      ${E.i >= 0 ? `<button type="button" class="${E.sure ? 'btn-red' : 'btn-secondary'} rxm-rowdel" data-on-click="${_on('_rxRowDel')}">${esc(_rxT(E.sure ? 'delSure' : 'del'))}</button>` : ''}</div></div>`;
}
function _rxRowCancel() { const M = _rxM(); M.ed = null; M.edC = null; M.err = ''; _rxDraw(); }
function _rxRowOk() {
  const M = _rxM(), E = M.ed, F = E.f, n = _rxS(F['rx-n']);
  if (!n) { M.err = _rxT('name'); _rxDraw(); return; }
  const legs = {}; for (const k of E.legKs) { const t = _rxS(F['rx-l-' + k + '-0'], 20), p = _rxS(F['rx-l-' + k + '-1'], 30); if (t || p) legs[k] = [t, p, _rxN(F['rx-l-' + k + '-2']), _rxN(F['rx-l-' + k + '-3'])]; }
  const was = E.i >= 0 ? M.d.rows[E.i] : null;
  const row = { id: was ? was.id : '', x: _rxS(F['rx-x'], 40), k: F['rx-k'], b: _rxS(F['rx-b'], 12), n, ag: _rxS(F['rx-ag'], 30), g: /^[FM]$/.test(F['rx-g']) ? F['rx-g'] : '',
    r: _rxN(F['rx-r']), gr: _rxN(F['rx-gr']), ar: _rxN(F['rx-ar']), t: _rxS(F['rx-t'], 20), legs, w: was && was.k === F['rx-k'] ? was.w : '', tm: was && was.k === F['rx-k'] ? was.tm : '',
    ..._rxRun({ ct: F['rx-ct'], p: F['rx-p'], nat: F['rx-nat'], an: F['rx-an'], lc: F['rx-lc'], gt: was ? was.gt : '', lp: was ? was.lp : null }) };
  if (was && row.tm && was.n !== row.n) for (const o of M.d.rows) if (o !== was && o.k === row.k && o.tm === row.tm && o.w === was.n) o.w = row.n;
  if (was) M.d.rows[E.i] = row; else M.d.rows.push(row);
  M.k = row.k; M.ed = null; M.err = ''; M.dirty = true; M.sg = null; _rxDraw();
}
function _rxRowDel() { const M = _rxM(), E = M.ed; if (!E.sure) { E.sure = true; _rxDraw(); return; } M.d.rows.splice(E.i, 1); M.ed = null; M.dirty = true; M.sg = null; _rxDraw(); }
function _rxConEdit(k) {
  const M = _rxM(), c = k ? M.d.contests.find((x) => x.k === k) : null;
  M.edC = { k: c ? c.k : '', sure: false, f: { 'rc-name': c ? c.name : '', 'rc-name_ar': c ? c.name_ar : '', 'rc-team': c ? c.team : false, 'rc-link': c ? c.link : '', 'rc-cert': c ? c.cert : '', 'rc-d': c ? c.d : '', 'rc-at': c ? c.at || '' : '', 'rc-lc': c && c.lc ? c.lc : '', 'rc-legs': c ? (c.legs.length ? c.legs : _rxLegKeys(M, c.k)).join(', ') : 'swim, bike, run' } };
  M.err = ''; _rxDraw();
}
function _rxConForm(M) {
  const E = M.edC, F = E.f, n = E.k ? M.d.rows.filter((r) => r.k === E.k).length : 0;
  return `<div class="rxm-form"><div class="rsx-2">${_rxInp('rc-name', _rxT('cName'), F['rc-name'], 'type="text" maxlength="80"')}${_rxInp('rc-name_ar', _rxT('cNameAr'), F['rc-name_ar'], 'type="text" maxlength="80" dir="rtl"')}</div>
    <label class="rsx-chk"><input type="checkbox" id="rc-team"${F['rc-team'] ? ' checked' : ''} data-on-change="${_on('_rxField', 'rc-team', _P('checked'))}"> <span>${esc(_rxT('cTeam'))}</span></label>
    ${_rxInp('rc-d', _rxT('cDist'), F['rc-d'], 'type="text" maxlength="60"')}${_rxInp('rc-legs', _rxT('cLegs'), F['rc-legs'], 'type="text" maxlength="160" dir="ltr"')}
    ${_rxInp('rc-at', _rxT('cAt'), F['rc-at'], 'type="text" maxlength="8" dir="ltr" placeholder="19:15:00"')}${_rxInp('rc-lc', _rxT('lapsC'), F['rc-lc'], 'type="text" inputmode="numeric" maxlength="3" dir="ltr"')}
    ${_rxInp('rc-link', _rxT('cLink'), F['rc-link'], 'type="url" maxlength="500" dir="ltr" placeholder="https://"')}${_rxInp('rc-cert', _rxT('cCert'), F['rc-cert'], 'type="url" maxlength="500" dir="ltr" placeholder="https://"')}
    ${M.err ? `<p class="cu-acc-err" role="alert">${esc(M.err)}</p>` : ''}
    <div class="tsm-acts"><button type="button" class="btn-primary rxm-conok" data-on-click="${_on('_rxConOk')}">${esc(_rxT('ok'))}</button><button type="button" class="btn-secondary" data-on-click="${_on('_rxRowCancel')}">${esc(_rxT('cancel'))}</button>
      ${E.k ? `<button type="button" class="${E.sure ? 'btn-red' : 'btn-secondary'} rxm-condel" data-on-click="${_on('_rxConDel')}">${esc(E.sure ? _rxT('cDelSure', n) : _rxT('del'))}</button>` : ''}</div></div>`;
}
function _rxConOk() {
  const M = _rxM(), E = M.edC, F = E.f, name = _rxS(F['rc-name'], 80);
  if (!name) { M.err = _rxT('cName'); _rxDraw(); return; }
  const ok = (u) => (/^https:\/\/\S+$/.test(_rxS(u, 500)) ? _rxS(u, 500) : '');
  const legs = String(F['rc-legs'] || '').split(/[,،]/).map((x) => x.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')).filter(Boolean).slice(0, 8);
  let c = E.k ? M.d.contests.find((x) => x.k === E.k) : null;
  if (!c) { const k = _rxNewK(name, (y) => M.d.contests.some((x) => x.k === y)); c = { k, book: '', d_ar: '' }; M.d.contests.push(c); }
  Object.assign(c, { name, name_ar: _rxS(F['rc-name_ar'], 80), team: F['rc-team'] === true, link: ok(F['rc-link']), cert: ok(F['rc-cert']), d: _rxS(F['rc-d'], 60), at: /^\d{1,2}:\d\d(:\d\d)?$/.test(_rxS(F['rc-at'], 8)) ? _rxS(F['rc-at'], 8) : '', lc: _rxN(F['rc-lc']), legs });
  M.k = c.k; M.edC = null; M.err = ''; M.dirty = true; M.sg = null; _rxDraw();
}
// A new contest's key: the name's first 12 letters and digits, then a number while that is taken (20 characters at most).
function _rxNewK(name, taken) { const b = String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12) || 'c'; let k = b, n = 2; while (taken(k)) k = b + n++; return k; }
function _rxConDel() { const M = _rxM(), E = M.edC; if (!E.sure) { E.sure = true; _rxDraw(); return; } M.d.contests = M.d.contests.filter((c) => c.k !== E.k); M.d.rows = M.d.rows.filter((r) => r.k !== E.k); M.k = ''; M.edC = null; M.dirty = true; M.sg = null; _rxDraw(); }
// Places from the times: overall, by gender, by age group, and each leg's (overall and in the age group).
function _rxPlaces(M) {
  for (const c of M.d.contests) {
    const R = M.d.rows.filter((r) => r.k === c.k), rank = (list, sec, set) => { let n = 0; for (const r of list.filter((x) => Number.isFinite(sec(x))).sort((a, b) => sec(a) - sec(b))) set(r, ++n); };
    for (const r of R) { r.r = null; r.gr = null; if (!c.team && !(r.an && !r.ag)) r.ar = null; } // a place in a group the race does not name (`an`) is the organiser's: kept
    if (c.pair) { // a doubles race: a place per team, said on both partners' rows
      const tk = (r) => r.tm || 'r' + M.d.rows.indexOf(r), first = [...new Map(R.map((r) => [tk(r), r])).values()];
      rank(first, (r) => _rxSec(r.t), (r, n) => { for (const o of R) if (tk(o) === tk(r)) o.r = n; });
      continue;
    }
    rank(R, (r) => _rxSec(r.t), (r, n) => { r.r = n; if (c.team) r.ar = n; });
    if (!c.team) {
      for (const g of ['F', 'M']) rank(R.filter((r) => r.g === g), (r) => _rxSec(r.t), (r, n) => { r.gr = n; });
      for (const ag of new Set(R.map((r) => r.ag).filter(Boolean))) rank(R.filter((r) => r.ag === ag), (r) => _rxSec(r.t), (r, n) => { r.ar = n; });
    }
    for (const k of _rxLegKeys(M, c.k)) {
      const has = R.filter((r) => r.legs[k]);
      for (const r of has) { r.legs[k][2] = null; r.legs[k][3] = null; }
      rank(has, (r) => _rxSec(r.legs[k][0]), (r, n) => { r.legs[k][2] = n; if (c.team) r.legs[k][3] = n; });
      if (!c.team) for (const ag of new Set(has.map((r) => r.ag).filter(Boolean))) rank(has.filter((r) => r.ag === ag), (r) => _rxSec(r.legs[k][0]), (r, n) => { r.legs[k][3] = n; });
    }
  }
}
function _rxRecalc() { const M = _rxM(); _rxPlaces(M); M.dirty = true; M.err = ''; const d = _rxD(); if (d.toast) d.toast(_rxT('recalced')); _rxDraw(); }
async function _rxSave() {
  const M = _rxM(); if (!_rxCan() || M.working || !M.dirty) return;
  M.working = true; M.err = '';
  const now = await _rxRpc('staff_result_get', { p_rid: M.id });
  if (_rxM() !== M) return;
  if (!now || now.error || !now.data) { M.working = false; M.err = _rxT('err'); _rxDraw(); return; }
  if (M.base != null && JSON.stringify(now.data.detail || null) !== M.base) { M.working = false; M.err = _rxT('stale'); _rxDraw(); return; }
  const args = { p_rid: M.id, p_detail: { v: 1, source: M.d.source || 'staff', contests: M.d.contests, rows: M.d.rows }, p_by: (_rxD().op && _rxD().op()) || null };
  // the server saves only over the copy read (p_base, bug hunt 2026-12-09 mod14-3); a database before it is asked without
  let a = await _rxRpc('staff_result_detail_save', M.dv ? { ...args, p_base: M.dv } : args);
  if (M.dv && a && a.error && (String(a.error.code || '') === 'PGRST202' || /could not find the function/i.test(String(a.error.message || '')))) a = await _rxRpc('staff_result_detail_save', args);
  if (_rxM() !== M) return; M.working = false;
  if (a && a.error && /^STALE\b/.test(String(a.error.message || ''))) { M.err = _rxT('stale'); _rxDraw(); return; }
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'results save'); M.err = _rxT('err'); _rxDraw(); return; }
  const d = a.data || {};
  M.d = _rxRead(d.detail); M.base = JSON.stringify(d.detail || null); M.dv = typeof d.dv === 'string' ? d.dv : null; M.dirty = false; M.sure = '';
  _rxSay(_rxT('saved', d.rows || 0) + (d.unlinked ? ' · ' + _rxT('savedUn', d.unlinked) : ''));
  await _rxLinksLoad();
}

// ── Import: the organiser's page, or a spreadsheet's copy ───────────────────────────────────────────────────
function _rxImpHtml(M) {
  const I = M.imp || (M.imp = { url: '', paste: '', busy: false, got: null, err: '' });
  const got = I.got ? `<div class="rxm-card rxm-got"><strong>${esc(_rxT('impGot', I.got.rows.length, I.got.contests.length))}</strong>
      <ul class="rxm-gl">${I.got.contests.map((c) => `<li><bdi>${esc(c.name)}</bdi> <span class="am-meta">${I.got.rows.filter((r) => r.k === c.k).length}</span></li>`).join('')}</ul>
      <button type="button" class="btn-primary rxm-use" data-on-click="${_on('_rxImpUse')}">${esc(_rxT('impUse'))}</button></div>` : '';
  return `<div class="form-group"><label for="rxm-url">${esc(_rxT('impUrl'))}</label><input id="rxm-url" type="url" dir="ltr" maxlength="300" placeholder="https://my.raceresult.com/123456/results" value="${esc(I.url)}" data-on-input="${_on('_rxImpIn', 'url', _P('value'))}"></div>
    <button type="button" class="btn-secondary rxm-read"${I.busy ? ' disabled' : ''} data-on-click="${_on('_rxImpGo')}">${esc(_rxT('impGo'))}</button>
    <div class="form-group rxm-paste"><label for="rxm-paste">${esc(_rxT('paste'))}</label><div class="am-meta">${esc(_rxT('pasteHelp'))}</div>
      <textarea id="rxm-paste" rows="6" dir="ltr" maxlength="400000" data-on-input="${_on('_rxImpIn', 'paste', _P('value'))}">${esc(I.paste)}</textarea></div>
    <button type="button" class="btn-secondary rxm-pread" data-on-click="${_on('_rxPasteGo')}">${esc(_rxT('pasteGo'))}</button>
    ${I.err ? `<p class="cu-acc-err" role="alert">${esc(I.err)}</p>` : ''}${got}`;
}
function _rxImpIn(k, v) { const I = _rxM().imp; if (I) I[k] = String(v || ''); }
const RX_TIME = /^\d{1,3}:\d\d(:\d\d)?(\.\d{1,3})?$/;
function _rxLegKeyOf(label) { const s = String(label || '').toLowerCase(); return /swim|سباح/.test(s) ? 'swim' : /bike|cycl|دراج/.test(s) ? 'bike' : /run|جري/.test(s) ? 'run' : s.replace(/[^a-z0-9]+/g, '').slice(0, 12); }
// The organiser's lists (functions/api/results-import.js) as contests and rows. A list's columns are told by their
// field: BIB, ID (the participant: the row's id, so a second import keeps the links), a name, TIME, and every other
// column of times is a leg named by its label.
function _rxFromLists(data) {
  const contests = [], rows = [], seen = new Set();
  for (const L of Array.isArray(data.lists) ? data.lists : []) {
    const F = Array.isArray(L.fields) ? L.fields.map((x) => String(x || '')) : [], lab = Array.isArray(L.labels) ? L.labels : [];
    const at = (re) => F.findIndex((x) => re.test(x)), iB = at(/^BIB$/i), iId = at(/^ID$/i), iT = at(/^TIME|FINISH/i);
    let iN = at(/DisplayName|LFNAME|FLNAME|^NAME$/i); const iClub = at(/^CLUB$/i), team = iN < 0 && iClub >= 0; if (team) iN = iClub;
    const iR = at(/rank/i);
    // a run's columns (2026-12-07): the chip time, the pace, the nationality (a flag's address or the letters), the gender
    const labAt = (re) => lab.findIndex((x) => re.test(String(x || ''))), iC = labAt(/chip/i) >= 0 ? labAt(/chip/i) : F.findIndex((x, i) => i !== iT && /\.CHIP\b/i.test(x) && !/;/.test(x));
    const iP = labAt(/pace/i), iNat = at(/NATION/i), iG = at(/^GENDER|^SEX$/i), iLc = at(/^NumberOfLaps$|^LAPS$/i);
    if (iN < 0 || iT < 0) continue;
    // a contest the organiser's config did not name (no id) gets a key no id can have: 'c' + a position could be another contest's 'c' + id
    const k = (L.contest ? 'c' + String(L.contest) : 'x' + (contests.length + 1)).slice(0, 20), base = String(L.url || '');
    const legIdx = F.map((_, i) => i).filter((i) => ![iB, iId, iT, iN, iR, iC, iP, iNat, iG, iLc].includes(i) && (L.groups || []).some((g) => (g.rows || []).some((r) => RX_TIME.test(String(r[i] || '')))));
    const legKeys = legIdx.map((i) => _rxLegKeyOf(lab[i] || F[i]));
    if (!contests.some((c) => c.k === k)) contests.push({ k, name: _rxS(L.contestName, 80) || k, name_ar: '', team, link: /^https:\/\/\S+$/.test(base) ? base : '', cert: '', d: '', d_ar: '', book: '', legs: legKeys });
    for (const g of L.groups || []) {
      const gname = _rxS(g.name, 30), isAg = /\d/.test(gname) && !team && _rxFold(gname) !== _rxFold(L.contestName), lgen = /^[FfWw]/.test(gname) ? 'F' : /^[Mm]/.test(gname) ? 'M' : '';
      // a gender told only by the group above ("Female" > "18-29"): the band is that gender's own, not shared with the other's
      const pname = _rxS(g.parent, 30), pgen = /^(female|women|ladies|f|w)\b/i.test(pname) ? 'F' : /^(male|men|m)\b/i.test(pname) ? 'M' : '';
      const gen = lgen || pgen, agName = isAg && !lgen && pgen ? _rxS(pname + ' ' + gname, 30) : gname;
      for (const r of g.rows || []) {
        const pid = iId >= 0 ? _rxS(r[iId], 30) : '', id = pid ? 'p' + pid.replace(/[^A-Za-z0-9_-]/g, '') : ''; if (id && seen.has(id)) continue; if (id) seen.add(id);
        const out = iR >= 0 && /^(DSQ|DNF|DNS)/i.test(_rxS(r[iR], 12)), lapped = out && iLc >= 0 && /^DNF/i.test(_rxS(r[iR], 12)) && _rxN(r[iLc]);
        if (out && !lapped) continue; // disqualified or did not finish: not a result (a lapped rider of a lap race is kept, a DNF with the laps done)
        let n = _rxS(r[iN]); if (!n) continue;
        if (!team && n.includes(',')) { const p = n.split(','); n = (p.slice(1).join(' ').trim() + ' ' + p[0].trim()).trim(); }
        const legs = {}; legIdx.forEach((i, j) => { const t = _rxS(r[i], 20); if (RX_TIME.test(t)) legs[legKeys[j]] = [t, '', null, null]; });
        rows.push({ id, x: pid, k, b: iB >= 0 ? _rxS(r[iB], 12) : '', n: n.replace(/\s*-\s*/g, team ? ' - ' : ' ').replace(/\s+/g, ' '), ag: isAg ? agName : '', g: isAg ? gen : '', r: null, gr: null, ar: iR >= 0 && isAg && !lapped ? _rxN(String(r[iR]).replace(/\D/g, '')) : null, t: lapped ? 'DNF' : _rxS(r[iT], 20), legs: lapped ? {} : legs });
        const row = rows[rows.length - 1], gv = iG >= 0 ? _rxS(r[iG], 6).toUpperCase() : '', nv = iNat >= 0 ? _rxS(r[iNat], 60) : '', nm = /([A-Za-z]{2})\.svg/.exec(nv) || /^([A-Za-z]{2})$/.exec(nv);
        if (!team && !row.g) row.g = /^[FW]/.test(gv) ? 'F' : /^M/.test(gv) ? 'M' : (!isAg && /^(female|women)/i.test(gname) ? 'F' : !isAg && /^(male|men)/i.test(gname) ? 'M' : pgen);
        if (iC >= 0 && RX_TIME.test(_rxS(r[iC], 20))) row.ct = _rxS(r[iC], 20);
        if (iP >= 0 && _rxS(r[iP], 30)) row.p = RX_TIME.test(_rxS(r[iP], 30)) ? _rxS(r[iP], 30) + ' min/km' : _rxS(r[iP], 30);
        if (nm) row.nat = nm[1].toUpperCase();
        if (iLc >= 0 && _rxN(r[iLc])) row.lc = _rxN(r[iLc]);
      }
    }
  }
  return { contests, rows };
}
async function _rxImpGo() {
  const M = _rxM(), I = M.imp; if (!_rxCan() || I.busy) return;
  const m = /^https:\/\/my[\w-]*\.raceresult\.com\/(\d{3,9})(?:\/|$)/.exec(I.url.trim());
  if (!m) { I.err = _rxT('impBad'); _rxDraw(); return; }
  I.busy = true; I.err = ''; I.got = null; _rxDraw();
  let data = null;
  try { const tok = _rxD().token ? await _rxD().token() : null; const res = await fetch('/api/results-import', { method: 'POST', signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(90000) : undefined, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ staffToken: tok, event: m[1] }) }); data = await res.json(); } catch (_) { data = null; }
  if (_rxM() !== M) return; I.busy = false;
  // a race cut short by the reader's caps is not offered: saved, its missing finishers would have no result and move every place
  if (data && data.ok && data.truncated) { I.err = _rxT('impCut'); _rxDraw(); return; }
  const got = data && data.ok ? _rxFromLists(data) : null;
  if (!got || !got.rows.length) { I.err = _rxT('impBad'); _rxDraw(); return; }
  const tmp = { d: got }; _rxPlaces(tmp); I.got = got; _rxDraw();
}
// A spreadsheet's copy: the first line names the columns (tabs or commas between).
function _rxPasteGo() {
  const M = _rxM(), I = M.imp, lines = String(I.paste || '').split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter(Boolean);
  const cut = (l) => (l.includes('\t') ? l.split('\t') : l.split(',')).map((x) => x.trim());
  const H = lines.length ? cut(lines[0]).map((x) => x.toLowerCase()) : [], at = (re) => H.findIndex((x) => re.test(x));
  const iN = at(/^(name|team|الاسم)/), iT = at(/^(time|finish|total|الوقت)/), iC = at(/^(contest|race|category|الفئة)/), iB = at(/^(bib|رقم)/), iAg = at(/^age/), iG = at(/^(gender|sex|الجنس)/), iR = at(/^(place|rank|pos)/);
  if (iN < 0 || iT < 0 || lines.length < 2) { I.err = _rxT('pasteBad'); I.got = null; _rxDraw(); return; }
  if (lines.length > 3001) { I.err = _rxT('tooMany'); I.got = null; _rxDraw(); return; }
  const legIdx = H.map((_, i) => i).filter((i) => ![iN, iT, iC, iB, iAg, iG, iR].includes(i) && lines.slice(1).some((l) => RX_TIME.test(cut(l)[i] || '')));
  const legKeys = legIdx.map((i) => _rxLegKeyOf(H[i])), contests = [], rows = [];
  for (const l of lines.slice(1, 3001)) {
    const p = cut(l), n = _rxS(p[iN]); if (!n) continue;
    const cn = iC >= 0 ? _rxS(p[iC], 80) || 'Results' : 'Results';
    let c = contests.find((x) => x.name === cn) || M.d.contests.find((x) => x.name.toLowerCase() === cn.toLowerCase());
    if (!c && contests.length >= 20) { I.err = _rxT('tooMany'); I.got = null; _rxDraw(); return; } // more contests than one race holds
    if (!c) { const k = _rxNewK(cn, (y) => contests.some((x) => x.k === y) || M.d.contests.some((x) => x.k === y)); c = { k, name: cn, name_ar: '', team: /team|relay/i.test(cn), link: '', cert: '', d: '', d_ar: '', book: '', legs: legKeys }; }
    if (!contests.includes(c)) contests.push(c);
    const g = iG >= 0 ? (/^(f|w)/i.test(p[iG] || '') ? 'F' : /^m/i.test(p[iG] || '') ? 'M' : '') : '';
    const legs = {}; legIdx.forEach((i, j) => { const t = _rxS(p[i], 20); if (RX_TIME.test(t)) legs[legKeys[j]] = [t, '', null, null]; });
    rows.push({ id: '', x: '', k: c.k, b: iB >= 0 ? _rxS(p[iB], 12) : '', n, ag: iAg >= 0 ? _rxS(p[iAg], 30) : '', g, r: null, gr: null, ar: null, t: _rxS(p[iT], 20), legs });
  }
  if (!rows.length) { I.err = _rxT('pasteBad'); I.got = null; _rxDraw(); return; }
  const tmp = { d: { contests, rows } }; _rxPlaces(tmp); I.err = ''; I.got = { contests, rows }; _rxDraw();
}
// Take what was read. A contest that is already here (the same key, the same name, or mostly the same participants) is
// replaced under its own key; a row keeps its place by id, so its links stay, and its pace when the time is the same.
function _rxImpUse() {
  const M = _rxM(), I = M.imp, G = I && I.got; if (!G) return;
  const snap = JSON.stringify({ c: M.d.contests, r: M.d.rows }); // put back when the race would pass what one race holds
  let first = '';
  for (const c of G.contests) {
    const rows = G.rows.filter((r) => r.k === c.k), ids = new Set(rows.map((r) => r.id).filter(Boolean));
    const old = M.d.contests.find((x) => x.k === c.k) || M.d.contests.find((x) => x.name.toLowerCase() === c.name.toLowerCase())
      || M.d.contests.find((x) => { const R = M.d.rows.filter((r) => r.k === x.k && r.id); return R.length > 0 && R.filter((r) => ids.has(r.id)).length * 2 > R.length; });
    const k = old ? old.k : c.k;
    if (old) Object.assign(old, { name: old.name || c.name, team: c.team, link: old.link || c.link, legs: old.legs.length ? old.legs : c.legs }); else M.d.contests.push({ ...c });
    const oldById = new Map(M.d.rows.filter((r) => r.k === k && r.id).map((r) => [r.id, r]));
    // a row read without a participant id (a pasted sheet) keeps the old row's id, and so its links, by bib, else by name
    const spare = [...oldById.values()].filter((o) => !ids.has(o.id)), used = new Set();
    const one = (f) => { const L = spare.filter((o) => !used.has(o.id) && f(o)); return L.length === 1 ? L[0] : null; };
    M.d.rows = M.d.rows.filter((r) => r.k !== k).concat(rows.map((r) => {
      let o = r.id ? oldById.get(r.id) : null;
      if (!o && !r.id) { o = (r.b && one((x) => x.b === r.b)) || one((x) => _rxKey(x.n) === _rxKey(r.n)); if (o) used.add(o.id); }
      const legs = { ...r.legs };
      if (o) for (const lk of Object.keys(legs)) if (o.legs[lk] && o.legs[lk][0] === legs[lk][0] && o.legs[lk][1]) legs[lk] = [legs[lk][0], o.legs[lk][1], legs[lk][2], legs[lk][3]];
      return o && !r.id ? { ...r, id: o.id, x: o.x || r.x, k, legs } : { ...r, k, legs };
    }));
    first = first || k;
  }
  if (M.d.contests.length > 20 || M.d.rows.length > 3000) { const b = JSON.parse(snap); M.d.contests = b.c; M.d.rows = b.r; I.err = _rxT('tooMany'); _rxDraw(); return; }
  M.d.source = M.d.source || 'import'; I.got = null; I.paste = ''; M.dirty = true; M.sg = null; M.tab = 'edit'; M.k = first;
  const d = _rxD(); if (d.toast) d.toast(_rxT('impUsed')); _rxDraw();
}

// ── The Results rework (the user, 2026-12-10: "a massive rework and enhacement on this page"; migration 20261210220000) ──
// The posts as a table with a master search and the Waiting inbox (S._rsxl), a race's Finishers as one table with its
// bulk actions, the three dots pop-ups (S._rzp, drawn centred in #confirm-modal) and the exports. A function the
// database does not have yet, or refuses this account (a first-names-only desk), hides its part: nothing is said.
/* global t, shortDate, _loadErr, listToolbar, _fField, _fS, _pill, _artIcon, _EV, _can, closeConfirm, openAccountHistory, _custJumpTags, _waDigits, _vrbXlsx, _downloadCsv, _reportShell, _openReport, _piiExport, _piiCols, _bdgMerge, _bdgDrop, _rsxEdit, _rsxStatus, _rsxDel */
const RZ_SPORTS = ['triathlon', 'duathlon', 'aquathlon', 'running', 'cycling', 'swimming', 'fitness', 'other'];
const _rzArr = (v) => (Array.isArray(v) ? v : []);
function _rzL() { return S._rsxl || (S._rsxl = { tab: 'races', q: '', sp: '', yr: '', org: '', city: '', st: '', wait: false, so: '', dir: 'asc', stab: 'races', s: null, seq: 0, inb: null, tick: new Set(), skip: new Set() }); }
function _rzLoc(x, k) { return String((x && ((S.lang === 'ar' && x[k + '_ar']) || x[k] || x[k + '_ar'])) || ''); }
function _rzSport(k) { return RZ_SPORTS.includes(k) ? _rxT('sp_' + k) : ''; }
function _rzDate(v) { const d = String(v || '').slice(0, 10); try { return d ? shortDate(d) : ''; } catch (_) { return d; } }
function _rzRo() { const d = _rxD(); return !!(d.canEdit && !d.canEdit()); }
function _rzOp() { return (_rxD().op && _rxD().op()) || null; }
function _rzKn(x) { return String((S.lang === 'ar' && x.kn_ar) || x.kn || x.k || ''); }
function _rzWords(hay, q) { const h = _rxFold(hay); return _rxFold(q).split(' ').every((w) => h.includes(w)); }
function _rzTh(fn, k, label, so, dir, cls) {
  const on = so === k;
  return `<div role="columnheader" class="rzt-c ${cls}" aria-sort="${on ? (dir === 'desc' ? 'descending' : 'ascending') : 'none'}"><button type="button" class="rzt-s" data-sort="${k}" data-on-click="${_on(fn, k)}">${esc(label)}${on ? `<span class="rzt-ar" aria-hidden="true">${dir === 'desc' ? '↓' : '↑'}</span>` : ''}</button></div>`;
}
function _rzDots(handler, label) { return `<button type="button" class="btn-sm btn-muted rzt-dots" aria-haspopup="dialog" aria-label="${esc(_rxT('more') + (label ? ' · ' + label : ''))}" data-on-click="${handler}">${_artIcon('more', 18)}</button>`; }
function _rzRedraw() {
  if (S._rsxm || S._rsxEd) return;
  const a = document.activeElement, on = !!a && a.id === 'rzl-q', pos = on ? a.selectionStart : null, f = _rxD().draw; if (f) f();
  if (on) { const el = document.getElementById('rzl-q'); if (el) try { el.focus({ preventScroll: true }); el.setSelectionRange(pos, pos); } catch (_) {} }
}

// ── The posts: a table, sport chips, Filters, the master search ──────────────────────────────────────────────
function _rsxlHtml() {
  const L = _rzL(), all = _rzArr(_rxD().list && _rxD().list()), ro = _rzRo();
  _rzInbLoad();
  const nW = L.inb ? L.inb.claims.length + L.inb.sure.filter((x) => !L.skip.has(_rzSk(x))).length : all.reduce((a, x) => a + (Number(x.claims) || 0), 0);
  if (L.inGone && L.tab === 'wait') L.tab = 'races';
  const tab = (k, label, n) => `<button type="button" role="tab" class="rxm-tab rzl-tab" data-tab="${k}" aria-selected="${L.tab === k}" data-on-click="${_on('_rzSetL', 'tab', k)}">${esc(label)}${n != null ? ` <span class="tsm-chip${n ? ' tsm-c-pending' : ''}">${n}</span>` : ''}</button>`;
  const tabs = L.inGone ? '' : `<div class="rxm-tabs rzl-tabs" role="tablist">${tab('races', _rxT('races'))}${tab('wait', _rxT('waiting'), nW)}</div>`;
  if (L.tab === 'wait') return `${tabs}<div id="rzl-body">${_rzInbHtml(L, ro)}</div>`;
  return `${tabs}<div class="filter-bar rzl-bar">${_rzBarHtml(L, all, ro)}</div><div id="rzl-body">${_rzBodyHtml(L, all)}</div>`;
}
function _rzBarHtml(L, all, ro) {
  const chip = (v, label) => `<button type="button" class="filter-pill rzl-chip${L.sp === v ? ' active' : ''}" data-sp="${esc(v)}" aria-pressed="${L.sp === v}" data-on-click="${_on('_rzSetL', 'sp', v)}">${esc(label)}</button>`;
  const sports = RZ_SPORTS.filter((k) => all.some((x) => x.sport === k));
  const pills = sports.length ? `<span class="rzl-chips" role="group" aria-label="${esc(_rxT('sport'))}">${chip('', _rxT('allF'))}${sports.map((k) => chip(k, _rzSport(k))).join('')}</span>` : '';
  const uniq = (f) => [...new Map(all.map(f).filter((p) => p[0]).map((p) => [p[0], p])).values()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const sel = (k, label, opts) => _fField(esc(label), `<select id="rzl-f-${k}" aria-label="${esc(label)}" data-on-change="${_on('_rzSetL', k, _P('value'))}"><option value="">${esc(_rxT('allF'))}</option>${opts.map((p) => `<option value="${esc(p[0])}"${L[k] === p[0] ? ' selected' : ''}>${esc(p[1])}</option>`).join('')}</select>`);
  const main = sel('yr', _rxT('year'), uniq((x) => [String(x.date || '').slice(0, 4), String(x.date || '').slice(0, 4)]).reverse())
    + sel('org', _rxT('org'), uniq((x) => [String(x.organiser || x.organiser_ar || ''), _rzLoc(x, 'organiser')]))
    + sel('city', _rxT('city'), uniq((x) => [String(x.city || x.city_ar || ''), _rzLoc(x, 'city')]))
    + sel('st', _rxT('status'), [['draft', _rxT('draft')], ['published', _rxT('pub')]])
    + `<label class="rsx-chk rzl-wait"><input type="checkbox" id="rzl-f-wait"${L.wait ? ' checked' : ''} data-on-change="${_on('_rzSetL', 'wait', _P('checked'))}"> <span>${esc(_rxT('hasWait'))}</span></label>`;
  return listToolbar({ key: 'rsxl', q: { v: L.q, fn: _on('_rzQ', _P('value')), ph: _rxT('qAll'), id: 'rzl-q' }, pills, f: [main, '', _fS(() => S._rsxl, 'yr org city st wait'), _rzRedraw],
    extra: ro ? '' : `<button type="button" class="btn-sm btn-primary rsx-new" data-on-click="${_on('_rsxEdit', '')}">${esc(_rxT('newPost'))}</button>` });
}
function _rzRaces(L, all) {
  const q = L.q.trim().length >= 2 ? L.q : '';
  const rows = all.filter((x) => (!L.sp || x.sport === L.sp) && (!L.yr || String(x.date || '').slice(0, 4) === L.yr) && (!L.org || String(x.organiser || x.organiser_ar || '') === L.org)
    && (!L.city || String(x.city || x.city_ar || '') === L.city) && (!L.st || x.status === L.st) && (!L.wait || Number(x.claims) > 0)
    && (!q || _rzWords([x.title, x.title_ar, x.event, x.event_ar, x.organiser, x.organiser_ar, x.city, x.city_ar, x.sport, _rzSport(x.sport)].join(' '), q)));
  const num = { fin: 'finishers', links: 'links', claims: 'claims', unm: 'unmatched' }[L.so];
  const key = num ? (x) => Number(x[num]) || 0 : { title: (x) => _rxFold(_rzLoc(x, 'title')), sport: (x) => _rzSport(x.sport) || '~', date: (x) => String(x.date || ''), st: (x) => String(x.status || '') }[L.so];
  if (key) { const d = L.dir === 'desc' ? -1 : 1; rows.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * d; }); }
  return rows;
}
function _rzRaceRow(x) {
  const pub = x.status === 'published', ti = _rzLoc(x, 'title');
  const fig = (k, lbl, cls) => `<div role="cell" class="rzt-c rzt-n rzt-${cls}${cls === 'w' && Number(x[k]) ? ' rzt-warn' : ''}"><span class="rzt-l">${esc(_rxT(lbl))}</span><b>${Number(x[k]) || 0}</b></div>`;
  return `<div role="row" class="rzt-r rsx-row" data-rid="${esc(String(x.id))}" data-on-click="${_on('_rzOpen', String(x.id))}">
    <div role="cell" class="rzt-c rzt-main"><button type="button" class="rzt-open rsx-t"><bdi>${esc(ti)}</bdi></button><span class="am-meta rzt-ev"><bdi>${esc(_rzLoc(x, 'event'))}</bdi></span></div>
    <div role="cell" class="rzt-c rzt-st">${_pill(pub ? 'success' : 'warning', esc(_rxT(pub ? 'pub' : 'draft')), 'rsx-st')}</div>
    <div role="cell" class="rzt-c rzt-x">${_rzDots(_on('_rzRaceMenu', _EV, String(x.id)), ti)}</div>
    <div role="cell" class="rzt-c rzt-sp">${esc(_rzSport(x.sport))}</div><div role="cell" class="rzt-c rzt-d">${esc(_rzDate(x.date))}</div>
    ${fig('finishers', 'fin', 'f')}${fig('links', 'onlyLn', 'k')}${fig('claims', 'waiting', 'w')}${fig('unmatched', 'unm', 'u')}</div>`;
}
function _rzRaceTable(L, races, nAll) {
  if (!races.length) return `<div class="am-meta tsm-none rzl-none">${esc(_rxT(nAll ? 'noRes' : 'noPosts'))}</div>`;
  const th = (k, label, cls) => _rzTh('_rzSortL', k, _rxT(label), L.so, L.dir, cls);
  return `<div class="rzt rzt-races" role="table" id="rsx-list"><div class="rzt-h" role="row">${th('title', 'race', 'rzt-main')}${th('st', 'status', 'rzt-st')}<div role="columnheader" class="rzt-c rzt-x"></div>${th('sport', 'sport', 'rzt-sp')}${th('date', 'date', 'rzt-d')}${th('fin', 'fin', 'rzt-n')}${th('links', 'onlyLn', 'rzt-n')}${th('claims', 'waiting', 'rzt-n')}${th('unm', 'unm', 'rzt-n')}</div>
    ${races.map(_rzRaceRow).join('')}</div>`;
}
// 2+ letters: three tabs with their counts. Races are found on the device; finishers and accounts by the database
// (staff_results_search), asked 300 ms after the last key; an answer to an older question is dropped.
function _rzBodyHtml(L, all) {
  const races = _rzRaces(L, all), R = L.s;
  if (L.q.trim().length < 2 || L.sGone) return _rzRaceTable(L, races, all.length);
  const cnt = (v) => (L.sBusy ? '…' : L.sErr ? '–' : v);
  const tab = (k, label, c) => `<button type="button" role="tab" class="rxm-tab rzs-tab" data-tab="${k}" aria-selected="${L.stab === k}" data-on-click="${_on('_rzSetL', 'stab', k)}">${esc(label)} <span class="tsm-chip">${esc(String(c))}</span></button>`;
  const tabs = `<div class="rxm-tabs rzs-tabs" role="tablist">${tab('races', _rxT('races'), races.length)}${tab('fin', _rxT('fin'), cnt(R ? R.rows.length + (R.more ? '+' : '') : 0))}${tab('acc', _rxT('accounts'), cnt(R ? R.accounts.length : 0))}</div>`;
  const none = `<div class="am-meta tsm-none rzl-none">${esc(_rxT('noRes'))}</div>`, sk = _rxD().skel;
  let body;
  if (L.stab === 'races') body = _rzRaceTable(L, races, all.length);
  else if (L.sBusy && !R) body = sk ? sk() : '';
  else if (L.sErr) body = _loadErr(esc(_rxT('err')), _on('_rzQ', L.q));
  else if (L.stab === 'fin') body = R && R.rows.length ? `<div class="rzs-list rzs-fin">${R.rows.map(_rzHit).join('')}</div>${R.more ? `<p class="am-meta rzs-more">${esc(_rxT('typeMore'))}</p>` : ''}` : none;
  else body = R && R.accounts.length ? `<div class="rzs-list rzs-accs">${R.accounts.map(_rzAccHtml).join('')}</div>` : none;
  return tabs + body;
}
function _rzResLine(x) { return `<span class="am-meta"><bdi>${esc(_rzLoc(x, 'title'))}</bdi>${_rzKn(x) ? ' · <bdi>' + esc(_rzKn(x)) + '</bdi>' : ''}${x.b ? ' · ' + esc(_rxT('bib')) + ' <bdi dir="ltr">' + esc(String(x.b)) + '</bdi>' : ''}</span>`; }
function _rzHit(x, i) {
  const links = _rzArr(x.links);
  return `<div class="rzs-row" data-rid="${esc(String(x.rid))}" data-row="${esc(String(x.row))}" data-on-click="${_on('_rzOpen', String(x.rid), String(x.row))}">
    <div class="rzs-main"><button type="button" class="rzt-open"><bdi>${esc(x.n || '')}</bdi></button>${_rzResLine(x)}</div>
    <bdi dir="ltr" class="rzs-t">${esc(x.t || '')}</bdi>
    <div class="rzs-acc">${links.length ? links.map((l) => `<span class="rxm-acc">${_pill(l.status === 'linked' ? 'success' : 'warning', '<bdi>' + esc(l.name || '') + '</bdi>')}${l.status === 'linked' ? _rzDots(_on('_rzResHit', _EV, i, String(l.id)), l.name) : ''}</span>`).join('') : _pill('muted', esc(_rxT('onlyUn')), 'rzs-un')}</div></div>`;
}
function _rzAccHtml(a, i) {
  return `<div class="rxm-card rzs-acct" data-cust="${esc(String(a.id))}"><div class="rzs-who">${_rxIc('person', 14)} ${_rxAccLine(a)}</div>
    ${_rzArr(a.results).map((x, j) => `<div class="rzs-row" data-rid="${esc(String(x.rid))}" data-row="${esc(String(x.row))}" data-on-click="${_on('_rzOpen', String(x.rid), String(x.row))}">
      <div class="rzs-main"><button type="button" class="rzt-open"><bdi>${esc(x.n || '')}</bdi></button>${_rzResLine(x)}</div>
      <bdi dir="ltr" class="rzs-t">${esc(x.t || '')}</bdi>
      <div class="rzs-acc">${x.status === 'linked' ? _rzDots(_on('_rzResAcc', _EV, i, j), x.n) : _pill('warning', esc(_rxT('waiting')))}</div></div>`).join('')}</div>`;
}
function _rzBody() { const h = document.getElementById('rzl-body'), L = _rzL(); if (h && L.tab === 'races' && !S._rsxm && !S._rsxEd) h.innerHTML = _rzBodyHtml(L, _rzArr(_rxD().list && _rxD().list())); }
function _rzSetL(k, v) { const L = _rzL(); L[k] = v; if (k === 'stab') _rzBody(); else _rzRedraw(); }
function _rzSortL(k) { const L = _rzL(); if (L.so === k) L.dir = L.dir === 'desc' ? 'asc' : 'desc'; else { L.so = k; L.dir = /^(date|fin|links|claims|unm)$/.test(k) ? 'desc' : 'asc'; } _rzBody(); }
function _rzQ(v) {
  const L = _rzL(); L.q = String(v || '').slice(0, 60); L.sErr = false; clearTimeout(L.qT);
  const q = L.q.trim(), seq = ++L.seq;
  if (q.length < 2 || L.sGone) { L.s = null; L.sBusy = false; _rzBody(); return; }
  L.sBusy = true; _rzBody();
  L.qT = setTimeout(async () => {
    const a = await _rxRpc('staff_results_search', { p_q: q });
    if (seq !== L.seq) return; // an older question's answer
    L.sBusy = false;
    if (!a || a.error || !a.data) { L.s = null; if (_rxGone(a)) L.sGone = true; else L.sErr = true; } // not in the database yet, or refused: the races alone are searched; a failed request says so, with Try again
    else L.s = { rows: _rzArr(a.data.rows), accounts: _rzArr(a.data.accounts), more: a.data.more === true };
    _rzBody();
  }, 300);
}
function _rzOpen(id, row, then) { const f = _rxD().open; if (f) f(String(id), row ? String(row) : '', then || ''); }
function _rzReSearch() { const L = _rzL(), d = _rxD(); if (L.q.trim().length >= 2) _rzQ(L.q); L.inAt = 0; if (d.reload) d.reload(); }

// ── Waiting: every ask and every sure proposal, of every post ───────────────────────────────────────────────
function _rzSk(x) { return 's|' + x.rid + '|' + x.row + '|' + x.customer; }
async function _rzInbLoad(force) {
  const L = _rzL(); if (L.inGone || L.inBusy || (!force && L.inAt && Date.now() - L.inAt < 6e4)) return;
  L.inBusy = true;
  const a = await _rxRpc('staff_result_inbox');
  L.inBusy = false; L.inAt = Date.now();
  if (!a || a.error || !a.data) { if (_rxGone(a)) L.inGone = true; else L.inErr = true; } // not in the database yet, or refused: no Waiting tab (a failed request keeps what was read; asked again a minute later)
  else { L.inb = { claims: _rzArr(a.data.claims), sure: _rzArr(a.data.sure) }; L.inErr = false; }
  _rzRedraw();
}
function _rzInbRetry() { _rzInbLoad(true); _rzRedraw(); }
function _rzInbItems(L) { return L.inb ? L.inb.claims.map((x) => ({ k: 'c|' + x.link, x, claim: true })).concat(L.inb.sure.filter((x) => !L.skip.has(_rzSk(x))).map((x) => ({ k: _rzSk(x), x, claim: false }))) : []; }
function _rzInbHtml(L, ro) {
  const sk = _rxD().skel;
  if (!L.inb) return L.inErr && !L.inBusy ? _loadErr(esc(_rxT('err')), _on('_rzInbRetry')) : sk ? sk() : '';
  const items = _rzInbItems(L), nT = items.filter((i) => L.tick.has(i.k)).length;
  if (!items.length) return `<div class="am-meta tsm-none rzi-none">${esc(_rxT('nothingW'))}</div>`;
  const card = (i) => { const x = i.x, legs = _rzArr(x.legs);
    return `<div class="rxm-card rzi-card${i.claim ? '' : ' rxm-sure'}" data-k="${esc(i.k)}">${ro ? '' : `<input type="checkbox" class="rzi-tick" aria-label="${esc(_rxT('selRow', x.name || ''))}"${L.tick.has(i.k) ? ' checked' : ''} data-on-change="${_on('_rzInbTick', i.k)}">`}
      <div class="rxm-pair"><div>${_rxAccLine(x)}</div><div><bdi>${esc(x.n || '')}</bdi> ${_rzResLine(x)}${x.t ? ` <bdi dir="ltr" class="am-meta">${esc(x.t)}</bdi>` : ''}${legs.length ? ` <span class="tsm-chip">${legs.map((k) => esc(_rxLegName(k))).join(' · ')}</span>` : ''}${x.note ? `<div class="am-meta rzi-note"><bdi>${esc(x.note)}</bdi></div>` : ''}</div></div>
      ${ro ? '' : `<div class="tsm-acts"><button type="button" class="btn-sm btn-primary rxm-ok" data-on-click="${_on('_rzInbDo', i.k, 'linked')}">${esc(_rxT(i.claim ? 'approve' : 'link'))}</button>
        <button type="button" class="btn-sm btn-secondary rxm-no" data-on-click="${_on('_rzInbDo', i.k, 'no')}">${esc(_rxT(i.claim ? 'decline' : 'skip'))}</button></div>`}</div>`; };
  const sec = (cls, title, list) => (list.length ? `<section class="rxm-sec ${cls}"><h3>${esc(title)} <span class="tsm-chip">${list.length}</span></h3>${list.map(card).join('')}</section>` : '');
  return `${ro ? '' : `<div class="rzi-bar" role="toolbar"><label class="rsx-chk"><input type="checkbox" class="rzi-all"${nT === items.length ? ' checked' : ''} data-on-change="${_on('_rzInbAll', _P('checked'))}"> <span>${esc(_rxT('selAll'))}</span></label>
      <button type="button" class="btn-sm btn-primary rzi-go"${nT ? '' : ' disabled'} data-on-click="${_on('_rzInbGo')}">${esc(_rxT('approveN', nT))}</button></div>`}
    ${sec('rxm-claims', _rxT('claims'), items.filter((i) => i.claim))}${sec('rxm-sugg', _rxT('sureH'), items.filter((i) => !i.claim))}`;
}
function _rzInbTick(k) { const L = _rzL(); if (L.tick.has(k)) L.tick.delete(k); else L.tick.add(k); _rzRedraw(); }
function _rzInbAll(on) { const L = _rzL(); L.tick = new Set(on ? _rzInbItems(L).map((i) => i.k) : []); _rzRedraw(); }
async function _rzInbSave(i, status) {
  const x = i.x;
  return _rxRpc('staff_result_link_save', { p: { rid: String(x.rid), row: String(x.row), customer: String(x.customer), legs: _rzArr(x.legs), status, ...(i.claim ? {} : { source: 'suggest' }), by: _rzOp() } });
}
async function _rzInbDo(k, what) {
  const L = _rzL(), i = _rzInbItems(L).find((y) => y.k === k); if (!i || !_rxCan() || L.working) return;
  if (what === 'no' && !i.claim) { L.skip.add(k); L.tick.delete(k); _rzRedraw(); return; }
  const status = what === 'linked' ? 'linked' : 'declined';
  L.working = true; const a = await _rzInbSave(i, status); L.working = false;
  if (a && a.error) {
    const d = _rxD();
    if (_rxErrCode(a) === 'TAKEN') { // who holds it, read from the race's links: the inbox does not carry it
      const h = await _rxRpc('staff_result_links', { p_rid: Number(i.x.rid) }), hl = h && !h.error && h.data && Array.isArray(h.data.links) ? h.data.links.find((l) => String(l.row) === String(i.x.row) && l.status === 'linked') : null;
      if (d.toast) d.toast(_rxT('takenBy', (hl && hl.name) || '–'), 'error');
    } else if (_rxErrCode(a) === 'ONE') { if (d.toast) d.toast(_rxT('oneHeld'), 'error'); }
    else if (d.werr) d.werr(a, 'result link');
    return;
  }
  _rzSayRid(i.x.rid, _rxT(status === 'linked' ? 'linked' : 'declined', i.x.n || '', i.x.name || ''));
  L.tick.delete(k); L.inAt = 0; const d = _rxD(); if (d.reload) d.reload(); await _rzInbLoad(true);
}
// The ticked ones at once: the asks one by one (each its own answer), the sure proposals a post at a time.
async function _rzInbGo() {
  const L = _rzL(), its = _rzInbItems(L).filter((i) => L.tick.has(i.k)); if (!its.length || !_rxCan() || L.working) return;
  L.working = true; let done = 0, no = 0; // the ones the database refused (already linked to another account) are counted too
  for (const i of its.filter((y) => y.claim)) { const a = await _rzInbSave(i, 'linked'); if (!a || !a.error) done++; else no++; }
  const by = new Map(); for (const i of its.filter((y) => !y.claim)) (by.get(i.x.rid) || by.set(i.x.rid, []).get(i.x.rid)).push({ row: String(i.x.row), customer: String(i.x.customer), legs: [] });
  for (const [rid, items] of by) { const a = await _rxRpc('staff_result_links_bulk', { p_rid: Number(rid), p_items: items, p_by: _rzOp() }); const n = a && !a.error ? (a.data && Number(a.data.done)) || 0 : 0; done += n; no += Math.max(0, items.length - n); }
  L.working = false; L.tick = new Set(); L.inAt = 0;
  _rzSayRid('', _rxT('bulkDone', done) + (no ? ' · ' + _rxT('notLinkedN', no) : ''));
  const d = _rxD(); if (d.reload) d.reload(); await _rzInbLoad(true);
}
function _rzSayRid(rid, msg) { const d = _rxD(); try { if (d.log) d.log(msg, { k: 'results', e: 'results', id: String(rid || '') }); if (d.toast) d.toast(msg, 'success'); } catch (_) {} }

// ── A race: the four figures, the Finishers table ───────────────────────────────────────────────────────────
function _rzFigs(M) {
  const ln = new Set(M.links.filter((l) => l.status === 'linked').map((l) => String(l.customer))), booked = M.booked || new Map();
  const fig = (k, n, lbl) => `<span class="rzg-i" data-k="${k}"><b>${n}</b><span>${esc(_rxT(lbl))}</span></span>`;
  return fig('fin', M.big ? M.bigN : M.d.rows.length, 'fin') + fig('ln', M.links.filter((l) => l.status === 'linked').length, 'onlyLn') + fig('wait', M.links.filter((l) => l.status === 'claimed').length, 'waiting')
    + fig('unm', [...booked.keys()].filter((id) => !ln.has(id)).length, 'unm');
}
// Who holds each row, who asks for it, whom the page proposes for it, and what that makes the row.
function _rzX(M) {
  const by = new Map(), cl = new Map(), sg = new Map(), booked = M.booked || new Map();
  for (const l of M.links) { const m = l.status === 'linked' ? by : l.status === 'claimed' ? cl : null; if (m) (m.get(l.row) || m.set(l.row, []).get(l.row)).push(l); }
  for (const x of _rxSugg(M)) if (!sg.has(x.row.id) && !cl.has(x.row.id)) sg.set(x.row.id, x);
  return { by, cl, sg, con: (r) => M.d.contests.find((c) => c.k === r.k) || { k: r.k, name: r.k, legs: [] },
    st: (r) => [cl.has(r.id) ? 'wait' : '', by.has(r.id) ? 'ln' : 'un', sg.has(r.id) ? 'sugg' : ''],
    bk: (r) => (by.get(r.id) || []).concat(cl.get(r.id) || []).some((l) => booked.has(String(l.customer))) || !!(sg.get(r.id) && sg.get(r.id).bk) };
}
function _rzFinList(M, X) {
  let rows;
  if (M.big && !M.f) { const at = new Map(M.d.rows.map((r) => [r.id, r])); rows = (M.bp ? M.bp.ids : []).map((id) => at.get(id)).filter(Boolean); } // a big race's page comes sorted and filtered by the database
  else {
    const raw = M.q.trim(), q = _rxFold(raw), dig = /^\d+$/.test(raw), loc = !M.big;
    rows = M.d.rows.filter((r) => (!loc || ((!M.fk || r.k === M.fk) && (!M.fg || r.g === M.fg) && (!M.fag || r.ag === M.fag) && (!M.fnat || r.nat === M.fnat) && (!M.fbk || (X.bk(r) ? 'y' : 'n') === M.fbk)))
      && (!M.f || X.st(r).includes(M.f))
      && (!q || _rzWords(r.n + ' ' + (r.tm || '') + ' ' + (r.w || ''), raw) || (dig && r.b.startsWith(raw)) || (X.by.get(r.id) || []).concat(X.cl.get(r.id) || []).some((l) => _rxFold(l.name).includes(q))));
    const so = M.so || { k: '' }, d = so.dir === 'desc' ? -1 : 1;
    const key = { r: (r) => r.r || 1e9, n: (r) => _rxFold(r.n), b: (r) => { const n = parseInt(String(r.b).replace(/\D/g, ''), 10); return Number.isFinite(n) ? n : 1e9; }, k: (r) => _rxFold(_rxCName(X.con(r))), t: (r) => _rxSec(r.t),
      acc: (r) => { const l = (X.by.get(r.id) || X.cl.get(r.id) || [])[0], s = X.sg.get(r.id); return l ? '0' + _rxFold(l.name) : s ? '1' + _rxFold(s.a.name) : '2'; } }[so.k];
    if (key) rows.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * d || (a.r || 1e9) - (b.r || 1e9); });
  }
  if (M.pin) { const p = M.d.rows.find((r) => r.id === M.pin); if (p) rows = [p, ...rows.filter((r) => r !== p)]; } // the row a search opened the race on leads
  return rows;
}
function _rzFacts(M, r) {
  const p = [r.ag, r.g ? _rxT(r.g === 'F' ? 'f' : 'm') : '', r.nat || '', r.ct ? _rxT('chip') + ' ' + r.ct : '', r.p || '', ..._rxLegKeys(M, r.k).filter((k) => r.legs[k] && r.legs[k][0]).map((k) => _rxLegName(k) + ' ' + r.legs[k][0])].filter(Boolean);
  return p.length ? `<div class="am-meta rzf-facts">${p.map((x) => '<bdi>' + esc(x) + '</bdi>').join(' · ')}</div>` : '';
}
// Why the page proposes an account for a row (shown when the row is opened).
function _rzWhy(x) {
  const chip = (on, k, a) => (on ? `<span class="tsm-chip${/No$|Two$/.test(k) ? ' rxm-warn' : ''}">${esc(_rxT(k, a))}</span>` : '');
  return `<div class="rxm-why">${chip(x.exact, 'rName')}${chip(!x.exact, 'rNear')}${chip(x.twins > 1, 'rTwo', x.twins)}${chip(x.bk, 'rBooked')}${chip(x.race, 'rRace')}${chip(x.gen > 0, 'rGen')}${chip(x.gen < 0, 'rGenNo')}${chip(x.age > 0, 'rAge')}${chip(x.age < 0, 'rAgeNo')}</div>`;
}
function _rzFinRow(M, r, X, ro) {
  const c = X.con(r), ls = X.by.get(r.id) || [], cl = X.cl.get(r.id) || [], sg = ls.length ? null : X.sg.get(r.id), sv = !!r.id, open = sv && (M.open === r.id || !!(M.pick && M.pick.row === r.id)); // sv: saved (a pasted or added row has no id until Save)
  const legsOf = (l) => (l.legs && l.legs.length ? ` <span class="tsm-chip">${l.legs.map((k) => esc(_rxLegName(k))).join(' · ')}</span>` : '');
  let acc = ls.map((l) => `<span class="rxm-acc" data-link="${esc(String(l.id))}">${_pill('success', '<bdi>' + esc(l.name || '') + '</bdi>')}${legsOf(l)}${_rzDots(_on('_rzResRow', String(l.id)), l.name)}</span>`).join('')
    + cl.map((l) => `<span class="rzf-wait" data-link="${esc(String(l.id))}">${_pill('warning', esc(_rxT('waiting')))} <bdi>${esc(l.name || '')}</bdi>${legsOf(l)}${ro ? '' : ` <button type="button" class="btn-sm btn-primary rxm-ok" data-on-click="${_on('_rxDecide', String(l.id), 'linked')}">${esc(_rxT('approve'))}</button>
        <button type="button" class="btn-sm btn-secondary rxm-no" data-on-click="${_on('_rxDecide', String(l.id), 'declined')}">${esc(_rxT('decline'))}</button>`}</span>`).join('');
  if (sg) acc += `<span class="rzf-sg${sg.sure ? ' rxm-sure' : ''}" data-cust="${esc(String(sg.a.id))}">${_pill('muted', esc(_rxT('suggested')))} <bdi>${esc(sg.a.name || '')}</bdi>${ro ? '' : ` <button type="button" class="btn-sm ${sg.sure ? 'btn-primary' : 'btn-secondary'} rxm-ok" data-on-click="${_on('_rxLink', r.id, String(sg.a.id), 'suggest')}">${esc(_rxT('link'))}</button>
        <button type="button" class="btn-sm btn-secondary rxm-no" data-on-click="${_on('_rxSkip', r.id, String(sg.a.id))}">${esc(_rxT('skip'))}</button>`}</span>`;
  if (c.team) { const legKs = _rxTeamLegs(M, r); acc += `<span class="am-meta rxm-teamn">${esc(_rxT('teamN', legKs.filter((k) => ls.some((l) => (l.legs || []).includes(k))).length, legKs.length))}</span>`; }
  else if (!ls.length && !cl.length && !sg && !ro) acc += `<button type="button" class="btn-sm btn-secondary rxm-pick" aria-expanded="${!!(M.pick && M.pick.row === r.id)}" data-on-click="${_on('_rxPick', r.id, '')}">${esc(_rxT('link'))}</button>`;
  if (!sv) acc = _pill('muted', esc(_rxT('unsaved')));
  const under = [r.tm, r.w ? _rxT('withP', r.w) : ''].filter(Boolean).map((x) => '<bdi>' + esc(x) + '</bdi>').join(' · ');
  return `<div role="row" class="rzt-r rxm-row${ls.length ? ' rxm-on' : ''}${c.team ? ' rxm-team' : ''}${M.pin === r.id ? ' rzf-pin' : ''}" data-row="${esc(r.id)}">
    <div role="cell" class="rzt-c rzt-tk">${ro || !sv ? '' : `<input type="checkbox" class="rzf-tick" aria-label="${esc(_rxT('selRow', r.n))}"${M.tick.has(r.id) ? ' checked' : ''} data-on-change="${_on('_rzTick', r.id)}">`}</div>
    <div role="cell" class="rzt-c rzt-pl"><span class="rzt-l">${esc(_rxT('place'))}</span><span class="rxm-pl">${esc(String(r.r || '–'))}</span></div>
    <div role="cell" class="rzt-c rzt-main">${sv ? `<button type="button" class="rzt-open rzf-open" aria-expanded="${open}" data-on-click="${_on('_rzRowOpen', r.id)}"><bdi>${esc(r.n)}</bdi></button>` : `<bdi>${esc(r.n)}</bdi>`}${under ? `<span class="am-meta rzf-under">${under}</span>` : ''}</div>
    <div role="cell" class="rzt-c rzt-b"><span class="rzt-l">${esc(_rxT('bib'))}</span><bdi dir="ltr">${esc(r.b)}</bdi></div>
    <div role="cell" class="rzt-c rzt-k"><bdi>${esc(_rxCName(c))}</bdi></div>
    <div role="cell" class="rzt-c rzt-t"><bdi dir="ltr">${esc(r.t)}</bdi></div>
    <div role="cell" class="rzt-c rzt-acc">${acc}</div>
    ${open ? `<div class="rzt-xp">${c.team ? _rxSlotsHtml(M, r, c, ls) : _rzFacts(M, r) + (sg ? _rzWhy(sg) : '') + (M.pick && M.pick.row === r.id ? _rxPickHtml(M, r, c, ls) : '')}</div>` : ''}</div>`;
}
function _rzFinHtml(M) {
  if (!M.linksOk) return `<p class="am-meta">${esc(_rxT('noDb'))}</p>`;
  if (!M.d.rows.length && !M.big) return `<p class="am-meta">${esc(_rxT('noRace'))}</p>`;
  const ro = _rzRo(), X = _rzX(M), rows = _rzFinList(M, X), paged = M.big && !M.f, B = M.bp || { ids: [], total: 0 };
  M.vis = rows.filter((r) => r.id).map((r) => r.id);
  const shown = paged ? rows : rows.slice(0, M.lim || 100), more = paged ? B.ids.length < B.total : rows.length > shown.length;
  const cnt = (f) => M.d.rows.filter((r) => X.st(r).includes(f)).length;
  const chip = (v, k, n) => `<button type="button" class="filter-pill rzf-chip${M.f === v ? ' active' : ''}" data-f="${v}" aria-pressed="${M.f === v}" data-on-click="${_on('_rzSetM', 'f', v)}">${esc(_rxT(k))} <span class="rzf-cn">${n}</span></button>`;
  const pills = `<span class="rzf-chips" role="group">${chip('', 'allF', M.big ? M.bigN : M.d.rows.length)}${chip('wait', 'waiting', cnt('wait'))}${chip('sugg', 'suggested', cnt('sugg'))}${chip('ln', 'onlyLn', cnt('ln'))}${M.big ? '' : chip('un', 'onlyUn', cnt('un'))}</span>`;
  // a big race searched: the database searches every contest, fastest first, so the filters and the sort are not in play
  const bigQ = M.big && (M.q.trim().length >= 2 || /^\d+$/.test(M.q.trim()));
  const sel = (k, label, opts) => _fField(esc(label), `<select id="rzf-f-${k}" aria-label="${esc(label)}"${bigQ ? ' disabled' : ''} data-on-change="${_on('_rzSetM', k, _P('value'))}">${k === 'fk' && M.big ? '' : `<option value="">${esc(_rxT('allF'))}</option>`}${opts.map((p) => `<option value="${esc(p[0])}"${M[k] === p[0] ? ' selected' : ''}>${esc(p[1])}</option>`).join('')}</select>`);
  const vals = (k) => [...new Set(M.d.rows.filter((r) => !M.big || r.k === M.fk).map((r) => r[k]).concat(M[k] || []).filter(Boolean))].sort().map((v) => [v, v]); // a big race: the chosen contest's rows only
  const conSel = sel('fk', _rxT('contest'), M.d.contests.map((c) => [c.k, _rxCName(c)]));
  const main = (M.big ? '' : conSel) + sel('fg', _rxT('gender'), [['F', _rxT('f')], ['M', _rxT('m')]]) + sel('fag', _rxT('ag'), vals('ag')) + sel('fnat', _rxT('nat'), vals('nat'))
    + (M.big ? '' : sel('fbk', _rxT('booked'), [['y', _rxT('yes')], ['n', _rxT('no')]]));
  const bar = listToolbar({ key: 'rsxf', q: { v: M.q, fn: _on('_rzSetM', 'q', _P('value')), ph: _rxT('search'), id: 'rxm-q' }, pills, f: [main, '', _fS(() => S._rsxm, M.big ? 'fg fag fnat' : 'fk fg fag fnat fbk'), _rzFinRe], extra: M.big ? conSel : '' });
  // the ticked rows' actions sit in the toolbar above the table, never in a bar at the foot
  const tk = M.tick, tl = M.links.filter((l) => l.status === 'linked' && tk.has(l.row)), nS = [...tk].filter((id) => (X.sg.get(id) || {}).sure).length;
  const bb = (cls, what, label) => `<button type="button" class="btn-sm ${cls}" data-on-click="${_on('_rzBulk', what)}">${esc(label)}</button>`;
  const bulk = tk.size && !ro ? `<div class="rzf-bulk" role="toolbar"><span class="am-seln">${esc(_rxT('ticked', tk.size))}</span>${nS ? bb('btn-primary rzf-bsure', 'sure', _rxT('linkAll', nS)) : ''}
      ${tl.length ? bb((M.sure === 'bun' ? 'btn-red' : 'btn-secondary') + ' rzf-bun', 'un', _rxT(M.sure === 'bun' ? 'unlinkSure' : 'unlink')) : ''}${tl.length && M.badge ? bb('btn-secondary rzf-bgive', 'give', _rxT('badgeGive')) + bb('btn-secondary rzf-btake', 'take', _rxT('badgeTake')) : ''}</div>` : '';
  const so = M.so || { k: '' }, th = (k, label, cls, plain) => (plain || bigQ ? `<div role="columnheader" class="rzt-c ${cls}">${esc(_rxT(label))}</div>` : _rzTh('_rzSortM', k, _rxT(label), so.k, so.dir, cls));
  const badge = `<div class="form-group rxm-badge"><label for="rxm-badge">${esc(_rxT('badge'))}</label><select id="rxm-badge"${ro ? ' disabled' : ''} data-on-change="${_on('_rxBadge', _P('value'))}">
      <option value="">${esc(_rxT('badgeNone'))}</option>${(M.badges || (M.badge ? [{ id: M.badge, name: M.badge }] : [])).map((b) => `<option value="${esc(b.id)}"${b.id === M.badge ? ' selected' : ''}>${esc((S.lang === 'ar' && b.name_ar) || b.name || b.slug || b.id)}</option>`).join('')}</select></div>`;
  return `${badge}<div class="filter-bar rzf-bar">${bar}</div>${bulk}
    <div class="rzt rzt-fin" role="table"><div class="rzt-h" role="row"><div role="columnheader" class="rzt-c rzt-tk">${ro ? '' : `<input type="checkbox" class="rzf-all" aria-label="${esc(_rxT('selAll'))}"${M.vis.length && M.vis.every((id) => tk.has(id)) ? ' checked' : ''} data-on-change="${_on('_rzTickAll', _P('checked'))}">`}</div>
      ${th('r', 'place', 'rzt-pl')}${th('n', 'name', 'rzt-main')}${th('b', 'bib', 'rzt-b')}${th('k', 'contest', 'rzt-k', paged)}${th('t', 'time', 'rzt-t')}${th('acc', 'account', 'rzt-acc', paged)}</div>
      ${shown.map((r) => _rzFinRow(M, r, X, ro)).join('')}</div>
    ${!shown.length && !(paged && B.busy) ? `<div class="am-meta tsm-none rzl-none">${esc(_rxT('noRes'))}</div>` : ''}
    ${more ? `<button type="button" class="btn-sm btn-secondary rzf-more" data-on-click="${_on('_rzMore')}">${esc(_rxT('showMore'))}</button>` : ''}`;
}
function _rzFinRe() { const M = _rxM(); if (!M) return; if (M.big) _rzBigLoad(true); _rxDraw(); }
function _rzSetM(k, v) {
  const M = _rxM(); M[k] = v; M.sure = ''; M.lim = 100; M.pin = '';
  if (M.big && k === 'q') { clearTimeout(M.bigT); M.bigT = setTimeout(() => _rzBigLoad(true), 350); } else if (M.big && k !== 'f') _rzBigLoad(true);
  _rxDraw();
}
function _rzSortM(k) { const M = _rxM(), so = M.so || (M.so = { k: '', dir: 'asc' }); if (so.k === k) so.dir = so.dir === 'desc' ? 'asc' : 'desc'; else { so.k = k; so.dir = 'asc'; } M.pin = ''; if (M.big && !M.f) _rzBigLoad(true); _rxDraw(); }
function _rzMore() { const M = _rxM(); if (M.big && !M.f) _rzBigLoad(false); else { M.lim = (M.lim || 100) + 100; _rxDraw(); } }
function _rzRowOpen(id) { if (!id) return; const M = _rxM(); M.open = M.open === id ? '' : id; if (M.pick && M.pick.row !== M.open) M.pick = null; M.sure = ''; _rxDraw(); }
function _rzTick(id) { if (!id) return; const M = _rxM(); if (M.tick.has(id)) M.tick.delete(id); else M.tick.add(id); M.sure = ''; _rxDraw(); }
function _rzTickAll(on) { const M = _rxM(); M.tick = new Set(on ? M.vis || [] : []); M.sure = ''; _rxDraw(); } // every row the search and the filters let through, not only those drawn
// A big race (its rows are a table in the database): a page of a hundred, searched, sorted and filtered there.
async function _rzBigLoad(reset) {
  const M = _rxM(); if (!M || !M.big) return;
  const B = M.bp || (M.bp = { ids: [], total: 0, seq: 0 }); if (reset) { B.ids = []; B.total = 0; }
  const seq = ++B.seq, q = M.q.trim(), so = M.so || { k: 'r', dir: 'asc' };
  const p = q.length >= 2 || /^\d+$/.test(q) ? { q, off: B.ids.length, lim: 100 }
    : { k: M.fk, g: M.fg, ag: M.fag, nat: M.fnat, sort: { r: 'finish', n: 'name', b: 'bib', t: 't' }[so.k] || 'finish', dir: so.dir === 'desc' ? 'desc' : 'asc', off: B.ids.length, lim: 100 };
  B.busy = true;
  const a = await _rxRpc('result_rows', { p_rid: M.id, p });
  if (_rxM() !== M || seq !== B.seq) return;
  B.busy = false;
  if (a && !a.error && a.data && a.data.ok) { const rows = _rzArr(a.data.rows); _rxBigAdd(M, rows); B.total = Number(a.data.total) || 0; for (const r of rows) if (r && r.id && !B.ids.includes(String(r.id))) B.ids.push(String(r.id)); }
  _rxDraw();
}
// The ticked rows: the sure proposals linked at once, the links taken off (a second tap), the post's badge given or taken back.
async function _rzBadgeSet(bid, custs, give) {
  if (!bid || !custs.length) return false;
  const by = String(_rzOp() || 'Staff').slice(0, 60), at = new Date().toISOString(), rows = custs.map((c) => ({ customer_id: c, badge_id: bid, note: null, awarded_by: by, awarded_at: at }));
  let a; try { a = give ? await sb.from('customer_badges').upsert(rows, { onConflict: 'customer_id,badge_id', ignoreDuplicates: true }).select('customer_id,badge_id') : await sb.from('customer_badges').delete().eq('badge_id', bid).in('customer_id', custs); } catch (e) { a = { error: e }; }
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, give ? 'give badge' : 'take badge back'); return false; }
  try { if (give && typeof _bdgMerge === 'function' && Array.isArray(S.custBadges)) _bdgMerge(rows); if (!give && typeof _bdgDrop === 'function' && Array.isArray(S.custBadges)) _bdgDrop(rows); } catch (_) {}
  return true;
}
async function _rzBulk(what) {
  const M = _rxM(); if (!_rxCan() || M.working || !M.tick.size) return;
  const tk = M.tick, tl = M.links.filter((l) => l.status === 'linked' && tk.has(l.row));
  if (what === 'un' && M.sure !== 'bun') { M.sure = 'bun'; _rxDraw(); return; }
  M.sure = ''; M.working = true;
  if (what === 'sure') {
    const X = _rzX(M), items = [...tk].map((id) => X.sg.get(id)).filter((x) => x && x.sure).map((x) => ({ row: x.row.id, customer: String(x.a.id), legs: [] }));
    const a = items.length ? await _rxRpc('staff_result_links_bulk', { p_rid: M.id, p_items: items, p_by: _rzOp() }) : null;
    if (_rxM() !== M) return; M.working = false;
    if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'result links'); return; }
    if (a) _rxSay(_rxT('bulkDone', (a.data && a.data.done) || 0));
  } else if (what === 'un') {
    let n = 0, bad = null; // eight at a time, not one after another
    for (let i = 0; i < tl.length && !bad; i += 8) {
      const res = await Promise.all(tl.slice(i, i + 8).map((l) => _rxRpc('staff_result_link_delete', { p_id: Number(l.id) })));
      if (_rxM() !== M) return;
      for (const a of res) { if (a && a.error) bad = bad || a; else n++; }
    }
    if (bad) { const w = _rxD().werr; if (w) w(bad, 'result unlink'); }
    M.working = false; if (n) { M.err = ''; _rxSay(_rxT('unlinkedN', n)); }
  } else {
    const custs = [...new Set(tl.map((l) => String(l.customer)))], ok = await _rzBadgeSet(M.badge, custs, what === 'give');
    if (_rxM() !== M) return; M.working = false;
    if (ok) _rxSay(_rxT(what === 'give' ? 'badgeGiven' : 'badgeTaken', custs.length));
  }
  M.tick = new Set(); await _rxLinksLoad();
}

// ── The three dots: a centred pop-up of tiles ───────────────────────────────────────────────────────────────
function _rzPopClose() { S._rzp = null; closeConfirm(); }
function _rzPopBd(ev, el) { if (ev.target === el) _rzPopClose(); }
function _rzTile(cls, icon, label, handler, href) {
  const inner = `${_artIcon(icon, 18)}<span>${esc(label)}</span>`;
  return href ? `<a class="rzp-tile ${cls}" href="${esc(href)}" target="_blank" rel="noopener">${inner}</a>` : `<button type="button" class="rzp-tile ${cls}" data-on-click="${handler}">${inner}</button>`;
}
function _rzPopPaint() {
  const P = S._rzp, m = document.getElementById('confirm-modal'); if (!P || !m) return;
  const a = document.activeElement, keep = !!a && a.id === 'rzp-q', pos = keep ? a.selectionStart : null;
  const title = P.kind === 'exp' ? _rxT('exp') : P.kind === 'race' ? _rzLoc(P.x, 'title') : P.R.n || '';
  m.style.display = 'block';
  m.innerHTML = `<div class="modal-backdrop" data-on-click="${_on('_rzPopBd', _EV, _EL)}"><div class="confirm-box rzp rzp-${P.kind}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="rzp-h"><strong class="rzp-t"><bdi>${esc(title)}</bdi></strong><button type="button" class="x-close rzp-x" aria-label="${esc(_rxT('close'))}" data-on-click="${_on('_rzPopClose')}">&times;</button></div>
    ${P.kind === 'exp' ? _rzExpHtml(P) : P.kind === 'race' ? _rzRaceMenuHtml(P) : _rzResHtml(P)}</div></div>`;
  if (keep) { const el = document.getElementById('rzp-q'); if (el) try { el.focus({ preventScroll: true }); el.setSelectionRange(pos, pos); } catch (_) {} }
}
// A post's own: Open, Edit post, Publish / Unpublish, View as riders, Export, Delete (a second tap).
function _rzRaceMenu(ev, id) {
  if (ev && ev.stopPropagation) ev.stopPropagation();
  const x = _rzArr(_rxD().list && _rxD().list()).find((y) => String(y.id) === String(id)); if (!x) return;
  S._rzp = { kind: 'race', x, sure: '' }; _rzPopPaint();
}
// The ways a post was reached, each account counted once per way; nothing for a post nobody opened since they are counted.
const RZ_OPENS = ['self', 'pop', 'dot', 'menu', 'link', 'ride', 'card', 'mine'];
function _rzOpensHtml(x) {
  const o = x && x.opens && typeof x.opens === 'object' ? x.opens : {}, L = RZ_OPENS.filter((k) => Number(o[k]) > 0);
  return L.length ? `<div class="rzp-opens"><h3>${esc(_rxT('opT'))}</h3><dl>${L.map((k) => `<div><dt>${esc(_rxT('op_' + k))}</dt><dd>${Number(o[k])}</dd></div>`).join('')}</dl></div>` : '';
}
function _rzRaceMenuHtml(P) {
  const x = P.x, ro = _rzRo(), pub = x.status === 'published', has = Number(x.finishers) > 0, go = (w) => _on('_rzRaceGo', w);
  return `<div class="rzp-tiles">${_rzTile('rzp-open', 'rows', _rxT('open'), go('open'))}${ro ? '' : _rzTile('rzp-edit', 'pencil', _rxT('editPost'), go('edit')) + _rzTile('rzp-pub', pub ? 'undo' : 'promote', _rxT(pub ? 'unpublish' : 'publish'), go('pub'))}
    ${has ? _rzTile('rzp-view', 'globe', _rxT('view'), go('view')) : ''}${has && typeof _can === 'function' && _can('export') ? _rzTile('rzp-exp', 'download', _rxT('exp'), go('exp')) : ''}
    ${ro ? '' : _rzTile('rzp-del' + (P.sure === 'del' ? ' rzp-red' : ''), 'close', _rxT(P.sure === 'del' ? 'delSure' : 'del'), go('del'))}</div>${_rzOpensHtml(x)}`;
}
async function _rzRaceGo(what) {
  const P = S._rzp; if (!P || P.kind !== 'race') return; const x = P.x, id = String(x.id);
  if (what === 'del') { if (P.sure !== 'del') { P.sure = 'del'; _rzPopPaint(); return; } _rzPopClose(); S._rsxSure = 'del|' + id; return _rsxDel(id); }
  _rzPopClose();
  if (what === 'open') return _rzOpen(id);
  if (what === 'exp') return _rzOpen(id, '', 'exp');
  if (what === 'edit') return _rsxEdit(id);
  if (what === 'pub') return _rsxStatus(id, x.status === 'published' ? 'draft' : 'published');
  const g = await _rxRpc('staff_result_get', { p_rid: Number(id) }), f = _rxD().view;
  if (!g || g.error || !g.data) { const d = _rxD(); if (d.toast) d.toast(_rxT('err'), 'error'); return; }
  if (f) f(id, { ...g.data, detailed: true, mine: null, photo_url: null });
}
// A linked result's own. R: {rid, row, link, customer, name, phone, legs, n, pos, t, b, k, kn, kn_ar, title, title_ar}.
function _rzResRow(linkId) {
  const M = _rxM(), l = M.links.find((x) => String(x.id) === String(linkId)), r = l && M.d.rows.find((x) => x.id === l.row); if (!l || !r) return;
  const c = M.d.contests.find((x) => x.k === r.k) || {};
  _rzResOpen({ rid: M.id, row: r.id, link: l.id, customer: String(l.customer), name: l.name, phone: l.phone, legs: _rzArr(l.legs), source: l.source, n: r.n, pos: r.r, t: r.t, b: r.b, k: r.k, kn: c.name, kn_ar: c.name_ar, title: M.post.title, title_ar: M.post.title_ar });
}
function _rzResHit(ev, i, linkId) {
  if (ev && ev.stopPropagation) ev.stopPropagation();
  const L = _rzL(), x = L.s && L.s.rows[i], l = x && _rzArr(x.links).find((y) => String(y.id) === String(linkId)); if (!l) return;
  _rzResOpen({ ...x, link: l.id, customer: String(l.customer), name: l.name, phone: l.phone, legs: _rzArr(l.legs) });
}
function _rzResAcc(ev, i, j) {
  if (ev && ev.stopPropagation) ev.stopPropagation();
  const L = _rzL(), a = L.s && L.s.accounts[i], x = a && _rzArr(a.results)[j]; if (!x) return;
  _rzResOpen({ ...x, customer: String(a.id), name: a.name, phone: a.phone, legs: _rzArr(x.legs) });
}
async function _rzResOpen(R) {
  const P = (S._rzp = { kind: 'res', R, view: '', sure: '', q: '', x: null, acc: null }), M = _rxM();
  if (M && M.post && M.id === Number(R.rid)) P.x = { post: M.post, d: M.d, big: M.big, badge: M.badge };
  _rzPopPaint();
  if (!P.x) { // opened from a search: the race is read for what the tiles need (the row's legs, its contest, the badge)
    const g = await _rxRpc('staff_result_get', { p_rid: Number(R.rid) }); if (S._rzp !== P) return;
    if (g && !g.error && g.data) {
      const big = !!(g.data.detail && typeof g.data.detail.big === 'number'), d = _rxRead(g.data.detail);
      if (big && !d.rows.some((r) => r.id === R.row)) { const a = await _rxRpc('result_rows', { p_rid: Number(R.rid), p: { ids: [R.row] } }); if (S._rzp !== P) return; if (a && !a.error && a.data && a.data.ok) d.rows.push(..._rxRead({ contests: d.contests, rows: a.data.rows }).rows); }
      P.x = { post: g.data, d, big, badge: g.data.badge || '' }; _rzPopPaint();
    }
  }
  const a = await _rxRpc('staff_result_account', { p_cust: R.customer }); if (S._rzp !== P) return;
  if (a && !a.error && a.data) { P.acc = a.data; const me = _rzArr(a.data.results).find((y) => String(y.link) === String(R.link)); if (me) { R.at = me.at; R.by = me.by; R.source = me.source || R.source; } }
  _rzPopPaint();
}
function _rzResRowOf(P) { return P.x ? P.x.d.rows.find((r) => r.id === P.R.row) : null; }
function _rzResHtml(P) {
  const R = P.R, ro = _rzRo(), row = _rzResRowOf(P), c = row && P.x ? P.x.d.contests.find((y) => y.k === row.k) : null, go = (w) => _on('_rzPopGo', w);
  const legs = _rzArr(R.legs), wa = R.phone && typeof _waDigits === 'function' ? _waDigits(R.phone) : '';
  const cert = c && c.cert && row && row.x ? c.cert.replace('{x}', encodeURIComponent(row.x)) : '';
  const src = { claim: 'srcClaim', staff: 'srcStaff', suggest: 'srcSugg' }[R.source];
  const top = `<div class="rzp-res"><div class="am-meta">${[R.pos ? esc(_rxT('place')) + ' <bdi dir="ltr">' + esc(String(R.pos)) + '</bdi>' : '', R.t ? '<bdi dir="ltr">' + esc(R.t) + '</bdi>' : '', '<bdi>' + esc(_rzLoc(R, 'title')) + '</bdi>', _rzKn(R) ? '<bdi>' + esc(_rzKn(R)) + '</bdi>' : '',
      R.b ? esc(_rxT('bib')) + ' <bdi dir="ltr">' + esc(String(R.b)) + '</bdi>' : '', legs.map((k) => esc(_rxLegName(k))).join(' · ')].filter(Boolean).join(' · ')}</div></div>
    <div class="rzp-acc">${_rxIc('person', 14)} ${_rxAccLine(R)}${R.at || src ? `<div class="am-meta rzp-by">${[R.at ? esc(_rxT('linkedBy', _rzDate(R.at), R.by || '–')) : '', src ? esc(_rxT(src)) : ''].filter(Boolean).join(' · ')}</div>` : ''}</div>`;
  let sub = '';
  if (P.view === 'other') {
    const o = P.acc ? _rzArr(P.acc.results).filter((y) => String(y.link) !== String(R.link)) : null;
    sub = `<div class="rzp-sub rzp-other">${!o ? '' : o.length ? o.map((y) => `<button type="button" class="rzp-or" data-on-click="${_on('_rzPopOther', String(y.rid), String(y.row))}"><bdi>${esc(_rzLoc(y, 'title'))}</bdi><span class="am-meta">${[_rzDate(y.date), y.t ? '<bdi dir="ltr">' + esc(y.t) + '</bdi>' : ''].filter(Boolean).join(' · ')}</span></button>`).join('') : `<p class="am-meta">${esc(_rxT('otherNone'))}</p>`}</div>`;
  } else if (P.view === 'move') {
    const q = _rxFold(P.q), digits = String(P.q || '').replace(/\D/g, '');
    const cand = q.length >= 2 || digits.length >= 4 ? (_rxD().custs ? _rxD().custs() : []).filter((a) => a && a.id && !a.merged_into && a.name && String(a.id) !== String(R.customer)
      && ((q.length >= 2 && _rxFold(a.name).includes(q)) || (digits.length >= 4 && String(a.phone || '').replace(/\D/g, '').includes(digits)))).slice(0, 12) : [];
    sub = `<div class="rzp-sub rzp-move"><input id="rzp-q" type="search" placeholder="${esc(_rxT('pickAcc'))}" aria-label="${esc(_rxT('pickAcc'))}" value="${esc(P.q || '')}" data-on-input="${_on('_rzPopQ', _P('value'))}">
      <div class="rxm-cands">${cand.length ? cand.map((a) => `<div class="rxm-cand" data-cust="${esc(String(a.id))}"><div>${_rxAccLine(a)}</div><button type="button" class="btn-sm btn-primary rxm-ok" data-on-click="${_on('_rzPopMove', String(a.id))}">${esc(_rxT('replace'))}</button></div>`).join('') : (q.length >= 2 || digits.length >= 4 ? `<p class="am-meta">${esc(_rxT('noAcc'))}</p>` : '')}</div></div>`;
  } else if (P.view === 'legs' && row) {
    sub = `<div class="rzp-sub rzp-legs">${Object.keys(row.legs).map((k) => `<label class="rsx-chk"><input type="checkbox" data-leg="${esc(k)}"${P.legs.has(k) ? ' checked' : ''} data-on-change="${_on('_rzPopLeg', k)}"> <span>${esc(_rxLegName(k))} <bdi dir="ltr" class="am-meta">${esc((row.legs[k] || [''])[0])}</bdi></span></label>`).join('')}
      <button type="button" class="btn-sm btn-primary rzp-legsok" data-on-click="${_on('_rzPopLegs')}">${esc(_rxT('saveS'))}</button></div>`;
  }
  const badge = P.x && P.x.badge && !ro;
  return `${top}${P.err ? `<p class="cu-acc-err" role="alert">${esc(P.err)}</p>` : ''}<div class="rzp-tiles">${_rzTile('rzp-acct', 'person', _rxT('openAcc'), go('acc'))}${_rzTile('rzp-bk', 'ticket', _rxT('bookings'), go('bk'))}${wa ? _rzTile('rzp-wa', 'whatsapp', _rxT('wa'), '', 'https://wa.me/' + wa) : ''}
    ${P.acc ? _rzTile('rzp-oth', 'medal', _rxT('other'), go('other')) : ''}${ro ? '' : _rzTile('rzp-un' + (P.sure === 'un' ? ' rzp-red' : ''), 'close', _rxT(P.sure === 'un' ? 'unlinkSure' : 'unlink'), _on('_rzPopUn')) + _rzTile('rzp-mv', 'cycle', _rxT('move'), go('move'))}
    ${!ro && c && c.team && row ? _rzTile('rzp-lg', 'grid', _rxT('legsS'), go('legs')) : ''}${!ro && row && P.x && !P.x.big ? _rzTile('rzp-er', 'pencil', _rxT('editRow'), go('editrow')) : ''}
    ${P.x ? _rzTile('rzp-rd', 'globe', _rxT('asRider'), go('rider')) : ''}${cert ? _rzTile('rzp-ct', 'star', _rxT('cert'), '', cert) : ''}${_rzTile('rzp-cp', 'copy', _rxT('copy'), go('copy'))}
    ${badge ? _rzTile('rzp-bg', 'medal', _rxT('badgeGive'), _on('_rzPopBadge', true)) + _rzTile('rzp-bt', 'undo', _rxT('badgeTake'), _on('_rzPopBadge', false)) : ''}${_rzTile('rzp-tg', 'tag', _rxT('tags'), go('tags'))}</div>${sub}`;
}
function _rzPopQ(v) { const P = S._rzp; if (!P) return; P.q = String(v || '').slice(0, 60); _rzPopPaint(); }
function _rzPopOther(rid, row) { _rzPopClose(); _rzOpen(rid, row); }
function _rzPopLeg(k) { const P = S._rzp; if (!P || !P.legs) return; if (P.legs.has(k)) P.legs.delete(k); else P.legs.add(k); }
function _rzPopGo(what) {
  const P = S._rzp; if (!P || P.kind !== 'res') return; const R = P.R, M = _rxM(), here = !!(M && M.post && M.id === Number(R.rid));
  if (what === 'other' || what === 'move' || what === 'legs') { P.view = P.view === what ? '' : what; P.sure = ''; P.err = ''; if (what === 'legs') P.legs = new Set(_rzArr(R.legs)); _rzPopPaint(); if (P.view === 'move') { const i = document.getElementById('rzp-q'); if (i) try { i.focus({ preventScroll: true }); } catch (_) {} } return; }
  if (what === 'copy') {
    const txt = [R.n, _rzLoc(R, 'title'), _rzKn(R), R.pos ? _rxT('place') + ' ' + R.pos : '', R.b ? _rxT('bib') + ' ' + R.b : '', R.t].filter(Boolean).join(' · '), d = _rxD();
    try { navigator.clipboard.writeText(txt).then(() => { if (d.toast) d.toast(_rxT('copied'), 'success'); }, () => {}); } catch (_) {}
    return;
  }
  const x = P.x; _rzPopClose();
  if (what === 'acc') openAccountHistory(R.customer);
  else if (what === 'bk') openAccountHistory(R.customer, false, 'tl');
  else if (what === 'tags') _custJumpTags(R.customer);
  else if (what === 'rider' && x) { const f = _rxD().view; if (f) f(R.rid, { ...x.post, detailed: true, detail: x.big ? x.post.detail : x.d, mine: null, photo_url: null }, R.row); }
  else if (what === 'editrow') { if (here) { const i = M.d.rows.findIndex((r) => r.id === R.row); if (i >= 0) { M.tab = 'edit'; _rxRowEdit(String(i)); } } else _rzOpen(R.rid, R.row, 'edit:' + R.row); }
}
async function _rzPopAfter(R) { const M = _rxM(); if (M && M.post && M.id === Number(R.rid)) { M.err = ''; await _rxLinksLoad(); } else _rzReSearch(); } // a refusal above the list was about the links as they were
async function _rzPopUn() {
  const P = S._rzp; if (!P || !_rxCan() || P.busy) return; const R = P.R;
  if (P.sure !== 'un') { P.sure = 'un'; _rzPopPaint(); return; }
  P.busy = true; const a = await _rxRpc('staff_result_link_delete', { p_id: Number(R.link) }); P.busy = false;
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'result unlink'); return; }
  if (S._rzp === P) _rzPopClose();
  _rzSayRid(R.rid, _rxT('unlinked', R.n || '', R.name || '')); await _rzPopAfter(R);
}
// To another account: an individual's row is replaced in one call; a team's row gives the new account these legs, then the old link goes.
async function _rzPopMove(custId) {
  const P = S._rzp; if (!P || !_rxCan() || P.busy) return; const R = P.R, row = _rzResRowOf(P), c = row && P.x.d.contests.find((y) => y.k === row.k), team = !!(c && c.team);
  P.busy = true;
  let legs = team ? _rzArr(R.legs) : [];
  if (team) { // the account may already hold a leg of this team: the moved legs are added to it, never put in its place
    const t = await _rxRpc('staff_result_account', { p_cust: String(custId) });
    if (t && t.error && !_rxGone(t)) { P.busy = false; const w = _rxD().werr; if (w) w(t, 'result link'); return; } // refused this account (first names only): moved as before
    const have = _rzArr(t && t.data && t.data.results).find((y) => y.status === 'linked' && String(y.rid) === String(R.rid) && String(y.row) === String(R.row)); // a leg only asked for stays unapproved
    if (have) legs = [...new Set([..._rzArr(have.legs), ...legs])];
  }
  let a = await _rxRpc('staff_result_link_save', { p: { rid: String(R.rid), row: String(R.row), customer: String(custId), legs, status: 'linked', source: 'staff', replace: !team, by: _rzOp() } });
  if (team && (!a || !a.error)) a = await _rxRpc('staff_result_link_delete', { p_id: Number(R.link) });
  P.busy = false;
  if (_rxErrCode(a) === 'ONE') { P.err = _rxT('oneHeld'); _rzPopPaint(); return; }
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'result link'); return; }
  const acc = (_rxD().custs ? _rxD().custs() : []).find((y) => String(y.id) === String(custId));
  if (S._rzp === P) _rzPopClose();
  _rzSayRid(R.rid, _rxT('moved', R.n || '', (acc && acc.name) || '')); await _rzPopAfter(R);
}
async function _rzPopLegs() {
  const P = S._rzp; if (!P || !_rxCan() || P.busy || !P.legs) return; const R = P.R, legs = [...P.legs];
  if (!legs.length) { P.err = _rxT('legsNeed'); _rzPopPaint(); return; }
  P.busy = true; const a = await _rxRpc('staff_result_link_save', { p: { rid: String(R.rid), row: String(R.row), customer: String(R.customer), legs, status: 'linked', by: _rzOp() } }); P.busy = false;
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'result link'); return; }
  if (S._rzp === P) _rzPopClose();
  _rzSayRid(R.rid, _rxT('savedS')); await _rzPopAfter(R);
}
async function _rzPopBadge(give) {
  const P = S._rzp; if (!P || !P.x || !_rxCan() || P.busy) return; const R = P.R;
  P.busy = true; const ok = await _rzBadgeSet(P.x.badge, [String(R.customer)], give === true); P.busy = false;
  if (ok) _rzSayRid(R.rid, _rxT(give === true ? 'badgeGiven' : 'badgeTaken', R.name || ''));
}

// ── Export: the race as it is filtered now, as Excel, CSV or PDF (the page's own makers) ─────────────────────────
function _rzExpOpen() { const M = _rxM(); if (!M || !M.post) return; S._rzp = { kind: 'exp', busy: false }; _rzPopPaint(); }
function _rzExpHtml(P) {
  return `<div class="rzp-tiles">${_rzTile('rzp-xlsx', 'download', 'Excel', _on('_rzExp', 'xlsx'))}${_rzTile('rzp-csv', 'download', 'CSV', _on('_rzExp', 'csv'))}${_rzTile('rzp-pdf', 'download', 'PDF', _on('_rzExp', 'pdf'))}</div>${P.busy ? '<div class="rzp-wait am-meta" aria-busy="true">…</div>' : ''}`;
}
async function _rzExpData(M) {
  const X = _rzX(M); let rows;
  if (M.big && !M.f) { // every page of what the database lets through, 200 at a time (30,000 rows at most)
    rows = []; const q = M.q.trim(), so = M.so || {};
    for (let off = 0; off < 30000; off += 200) {
      const p = q.length >= 2 || /^\d+$/.test(q) ? { q, off, lim: 200 } : { k: M.fk, g: M.fg, ag: M.fag, nat: M.fnat, sort: { r: 'finish', n: 'name', b: 'bib', t: 't' }[so.k] || 'finish', dir: so.dir === 'desc' ? 'desc' : 'asc', off, lim: 200 };
      let a = await _rxRpc('result_rows', { p_rid: M.id, p });
      if (!a || a.error || !a.data || !a.data.ok) a = await _rxRpc('result_rows', { p_rid: M.id, p }); // a page that failed is asked once more
      if (!a || a.error || !a.data || !a.data.ok) return null;
      const got = _rxRead({ contests: M.d.contests, rows: a.data.rows }).rows; rows.push(...got);
      if (got.length < 200 || rows.length >= (Number(a.data.total) || 0)) break;
    }
  } else rows = _rzFinList(M, X);
  const at = (k) => { const j = RX_LEGS.indexOf(k); return j < 0 ? RX_LEGS.length : j; }, legKs = [...new Set(rows.flatMap((r) => Object.keys(r.legs)))].sort((a, b) => at(a) - at(b));
  const head = ['contest', 'place', 'bib', 'name', 'team', 'gender', 'ag', 'nat', 'time'].map((k) => _rxT(k)).concat(legKs.map(_rxLegName), [_rxT('account'), _rxT('phone'), _rxT('status')]);
  const lines = rows.map((r) => { const c = X.con(r), all = (X.by.get(r.id) || []).concat(X.cl.get(r.id) || []);
    return [_rxCName(c), r.r || '', r.b, r.n, r.tm || (c.team ? r.n : ''), r.g ? _rxT(r.g === 'F' ? 'f' : 'm') : '', r.ag, r.nat || '', r.t, ...legKs.map((k) => (r.legs[k] || [''])[0] || ''),
      all.map((l) => l.name || '').join(' / '), all.map((l) => l.phone || '').filter(Boolean).join(' / '), all.length ? [...new Set(all.map((l) => _rxT(l.status === 'linked' ? 'onlyLn' : 'waiting')))].join(' / ') : _rxT('onlyUn')]; });
  return { head, lines };
}
async function _rzExp(fmt) {
  const P = S._rzp, M = _rxM(), d = _rxD(); if (!P || P.busy || !M || !M.post) return;
  P.busy = true; _rzPopPaint();
  const D = await _rzExpData(M);
  if (_rxM() !== M) return;
  if (S._rzp === P) _rzPopClose();
  if (!D || !D.lines.length) { if (d.toast) d.toast(_rxT(D ? 'noRes' : 'err'), D ? 'warning' : 'error'); return; }
  const title = _rzLoc(M.post, 'title'), file = (String(M.post.title || 'results').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'results') + '_' + new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10); // the Saudi day (UTC+3, no summer time)
  try { if (typeof _piiExport === 'function') _piiExport(title, D.lines.length, typeof _piiCols === 'function' ? _piiCols(D.head) : D.head, 'export'); } catch (_) {}
  if (fmt === 'csv') return _downloadCsv(file + '.csv', [D.head, ...D.lines], title, D.lines.length);
  if (fmt === 'xlsx') { _vrbXlsx([{ name: _rxT('results').slice(0, 28), head: D.head, widths: D.head.map((_, i) => (i === 3 || i === D.head.length - 3 ? 28 : 14)), rows: D.lines, st: D.lines.map(() => 0), filter: 1 }], file + '.xlsx'); if (d.log) d.log(_rxT('exp') + ': ' + title, { k: 'results', e: 'results', id: String(M.id) }); return; }
  const cell = (v) => `<td><bdi>${esc(String(v == null ? '' : v))}</bdi></td>`;
  const html = _reportShell({ rid: 'raceres', kind: esc(_rxT('results')), title: esc(title), subtitle: esc(_rzLoc(M.post, 'event')), maxWidth: '1500px',
    body: `<table><thead><tr>${D.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${D.lines.map((r) => `<tr>${r.map(cell).join('')}</tr>`).join('')}</tbody></table>` });
  S._rxAuto = { until: Date.now() + 300000, tab: '' }; // saved as a PDF, not shown (the report viewer's own maker)
  if (_openReport(html, 1300, 760, null) === null && d.toast) d.toast(_rxT('err'), 'error');
  if (d.log) d.log(_rxT('exp') + ': ' + title, { k: 'results', e: 'results', id: String(M.id) });
}

// ── The post editor's part: sport, organiser, city; the thumb of its photo (staff_result_meta) ─────────────────
const RZ_META = ['sport', 'organiser', 'organiser_ar', 'city', 'city_ar'];
function _rsxmEdMeta(F, dis) {
  const inp = (k, lbl, attrs, max) => `<div class="form-group"><label for="rsx-${k}">${esc(_rxT(lbl))}</label><input id="rsx-${k}" type="text" maxlength="${max || 80}"${attrs || ''} value="${esc(F[k] || '')}"${dis} data-on-input="${_on('_rsxIn', k, _EL)}"></div>`;
  return `<div class="rsx-2"><div class="form-group"><label for="rsx-sport">${esc(_rxT('sport'))}</label><select id="rsx-sport"${dis} data-on-change="${_on('_rsxIn', 'sport', _EL)}"><option value="">–</option>${RZ_SPORTS.map((k) => `<option value="${k}"${F.sport === k ? ' selected' : ''}>${esc(_rzSport(k))}</option>`).join('')}</select></div><div></div></div>
    <div class="rsx-2">${inp('organiser', 'org')}${inp('organiser_ar', 'orgAr', ' dir="rtl"')}</div><div class="rsx-2">${inp('city', 'city', '', 60)}${inp('city_ar', 'cityAr', ' dir="rtl"', 60)}</div>`;
}
// A picture for a list row: about 80 px on its long side, a JPEG data URL under 8,000 bytes (the database's limit); none when it cannot get there.
async function _rzThumb(u) {
  try {
    const im = await new Promise((ok, no) => { const x = new Image(); x.onload = () => ok(x); x.onerror = () => no(new Error('img')); x.src = u; });
    const W = im.naturalWidth || im.width, H = im.naturalHeight || im.height;
    for (let side = 80; side >= 40; side -= 20) {
      const k = Math.min(1, side / Math.max(W, H, 1)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
      const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(im, 0, 0, c.width, c.height);
      for (let q = 0.8; q >= 0.3; q -= 0.1) { const o = c.toDataURL('image/jpeg', q); if (o.length < 8000 && /^data:image\/jpeg;base64,/.test(o)) return o; }
    }
  } catch (_) {}
  return '';
}
// After staff_result_save: only what changed is sent; a database without the function yet is left alone.
async function _rsxmMeta(rid, E) {
  const F = E && E.f, was = (E && E.m0) || {}, p = {}; if (!F || !rid) return;
  for (const k of RZ_META) { const v = String(F[k] || '').trim(); if (v !== String(was[k] || '')) p[k] = v; }
  if (E.ph !== null && E.ph !== undefined) { if (!E.ph) p.thumb = ''; else { const th = await _rzThumb(E.ph); if (th) p.thumb = th; } }
  if (!Object.keys(p).length) return;
  const a = await _rxRpc('staff_result_meta', { p_rid: Number(rid), p, p_by: _rzOp() });
  if (a && a.error && !(typeof _rpcAbsent === 'function' && _rpcAbsent(a.error))) { const w = _rxD().werr; if (w) w(a, 'results meta'); }
}

window._rsxlHtml = _rsxlHtml;
window._rsxmEdMeta = _rsxmEdMeta;
window._rsxmMeta = _rsxmMeta;
window._rsxmOpen = _rsxmOpen;
window._rsxmHtml = _rsxmHtml;

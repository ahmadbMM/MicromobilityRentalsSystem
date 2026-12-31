// ── WhatsApp announcements: the week's and each session's (the user, 2026-11-16) ─────────────────────────────────
// "add a weekly announcement template that fills automatically depending on the sessions of the week starting from
// sunday until saturday, dont extract the announcement if there was a new session ask the staff to update it if this
// happens, and create a template for each session for whatsapp annoucement". The user's picks: the week's message is
// the schedule they chose that day (option A): an opening, one block per session in day order, a closing. A block is
// its session TYPE's (wk_<type>, ANN_TYPES), so a second Petromin night fills in by itself, and a type with no block
// (Yoga, the Farmhouse Night...) stops the message until an admin writes one (Settings > Message templates; the
// others are told to ask an admin). Each session's own announcement is its type's (ann_<type>; the Saturday ride's is
// rm_ride). English, Arabic on the switch; a language the type has no text in is missing in that language only.
// The built-in texts are ANN_TPL, which only this part carries (_annDef answers _tplDefault and the editor).
const ANN_JCC_MAP='https://maps.app.goo.gl/zJLjmiaJgfJDKQwY7'; // the circuit's pin, as the page's own address gives it
const ANN_POOL_MAP='https://maps.app.goo.gl/YNkckRBXt5Z3r3pf6'; // the men's pool, for a session staff gave no link of its own
const ANN_MON={en:['January','February','March','April','May','June','July','August','September','October','November','December'],
  ar:['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر']};
// A session with no title of its own is called by its type.
const ANN_NAME={en:{jcc:'Jeddah Corniche Circuit',petromin:'Petromin Night',saturday:'Saturday Community Ride',swim_m:'Men’s Swimming',swim_f:'Women’s Swimming',swim:'Triathlon Pool Session',yoga:'Hatha Yoga for Cyclists',farm:'The Farmhouse Night',paint:'Tee Painting Workshop',alula:'AlUla Trail Race Trip',wed:'Wednesday Community Ride',fri:'Friday Ride',event:'Event',runher:'Run for Her',vlap:'Victory Lap',arena:'Arena Heros Hybrid Race',defe5k:'DEFE 5KM Run',rm10k:'Riyadh Marathon Build Up Race',blood:'Blood Donation',workshop:'T100 Triathlon Prep',snd96:'Saudi National Day 96 Ride',ktri:'KAUST Triathlon',t100r:'Saudi Arabia T100',ktbus:'KAUST Triathlon Transport',tyouth:'Triathlon Youth Session',testride:'Test ride'},
  ar:{jcc:'حلبة كورنيش جدة',petromin:'ليلة بترومين',saturday:'جولة السبت الاجتماعية',swim_m:'سباحة الرجال',swim_f:'سباحة السيدات',swim:'جلسة السباحة للترايثلون',yoga:'يوغا هاثا لراكبي الدراجات',farm:'ليلة فارم هاوس',paint:'ورشة الرسم على التيشيرت',alula:'رحلة سباق درب العلا',wed:'جولة الأربعاء المجتمعية',fri:'جولة الجمعة',event:'فعالية',runher:'نركض لأجلها',vlap:'فيكتوري لاب',arena:'سباق أرينا هيروز الهجين',defe5k:'سباق دفء 5 كم',rm10k:'السباق التحضيري لماراثون الرياض',blood:'التبرع بالدم',workshop:'T100 التحضير للترايثلون',snd96:'جولة اليوم الوطني 96',ktri:'ترايثلون كاوست',t100r:'T100 السعودية',ktbus:'النقل إلى ترايثلون كاوست',tyouth:'جلسة الترايثلون للناشئين',testride:'تجربة دراجة'}};
// The built-in texts. A line whose fill-in is empty is left out (_tplFill), so a place or a link a session lacks takes
// its line with it. The booking link comes before the place, the first link in the message (2026-11-14).
// The invitation in the other nine languages the app speaks (ui30, 2026-11-30: "do them all"): its sentences and words,
// and its built-in message (ann_invite), so an invite opens in the rider's own language with no template written first.
const IVT_MSG9={
  fr:{saved:'Nous vous avons réservé une place.',pending:'Nous vous avons réservé une place et nous la confirmerons avant le jour J.',
    wl:'Vous êtes sur la liste d’attente et nous vous préviendrons dès qu’une place se libère.',book:'Réservez votre place avec le lien ci-dessous.',
    next:'*Et maintenant*',signin:'Ouvrez le lien de réservation et connectez-vous à votre compte MicroMobility. Votre réservation est dans « Réservations ».',
    waiver:'Acceptez la décharge de la séance quand l’application vous la demande.',bookit:'Ouvrez le lien de réservation et réservez votre place.',
    arrive:'Arrivez avant {0} et montrez votre code QR à l’accueil.',arrive0:'Montrez votre code QR à l’accueil.',
    cancel:'Vous ne pouvez pas venir ? Annulez depuis « Réservations » pour qu’une autre personne prenne votre place.',
    tell:'Vous ne pouvez pas venir ? Répondez à ce message pour qu’une autre personne prenne votre place.',
    own:'Votre propre vélo',size:'taille {0}',km:'{0} km',helmet:'*Le casque est offert avec chaque vélo*',
    ty:{Road:'Route',Hybrid:'Hybride',Mountain:'VTT',Kids:'Enfant',Gravel:'Gravel','Road Carbon':'Route carbone'},
    rg:{beg:'Groupe débutants',int:'Groupe intermédiaires'}},
  es:{saved:'Te hemos reservado una plaza.',pending:'Te hemos reservado una plaza y te la confirmaremos antes del día.',
    wl:'Estás en la lista de espera y te avisaremos en cuanto se libere una plaza.',book:'Reserva tu plaza con el enlace de abajo.',
    next:'*Qué hacer ahora*',signin:'Abre el enlace de reserva e inicia sesión en tu cuenta de MicroMobility. Tu reserva está en «Reservas».',
    waiver:'Acepta el descargo de la sesión cuando la app te lo pida.',bookit:'Abre el enlace de reserva y reserva tu plaza.',
    arrive:'Llega antes de las {0} y muestra tu código QR al registrarte.',arrive0:'Muestra tu código QR al registrarte.',
    cancel:'¿No puedes venir? Cancela desde «Reservas» para que otra persona ocupe tu plaza.',
    tell:'¿No puedes venir? Responde a este mensaje para que otra persona ocupe tu plaza.',
    own:'Tu propia bici',size:'talla {0}',km:'{0} km',helmet:'*El casco es gratis con cada bici*',
    ty:{Road:'Carretera',Hybrid:'Híbrida',Mountain:'Montaña',Kids:'Infantil',Gravel:'Gravel','Road Carbon':'Carretera de carbono'},
    rg:{beg:'Grupo de principiantes',int:'Grupo intermedio'}},
  pt:{saved:'Reservamos um lugar para você.',pending:'Reservamos um lugar para você e vamos confirmá-lo antes do dia.',
    wl:'Você está na lista de espera e avisaremos assim que abrir uma vaga.',book:'Reserve seu lugar pelo link abaixo.',
    next:'*Próximos passos*',signin:'Abra o link de reserva e entre na sua conta MicroMobility. Sua reserva está em “Reservas”.',
    waiver:'Aceite o termo de responsabilidade da sessão quando o app pedir.',bookit:'Abra o link de reserva e reserve seu lugar.',
    arrive:'Chegue até {0} e mostre seu QR code no check-in.',arrive0:'Mostre seu QR code no check-in.',
    cancel:'Não pode ir? Cancele em “Reservas” para que outra pessoa fique com seu lugar.',
    tell:'Não pode ir? Responda a esta mensagem para que outra pessoa fique com seu lugar.',
    own:'Sua própria bicicleta',size:'tamanho {0}',km:'{0} km',helmet:'*O capacete é grátis com cada bicicleta*',
    ty:{Road:'Estrada',Hybrid:'Híbrida',Mountain:'Mountain bike',Kids:'Infantil',Gravel:'Gravel','Road Carbon':'Estrada carbono'},
    rg:{beg:'Grupo iniciante',int:'Grupo intermediário'}},
  ur:{saved:'ہم نے آپ کے لیے جگہ محفوظ کر لی ہے۔',pending:'ہم نے آپ کے لیے جگہ محفوظ کر لی ہے، اور دن سے پہلے اس کی تصدیق کریں گے۔',
    wl:'آپ انتظار کی فہرست میں ہیں، اور جگہ خالی ہوتے ہی ہم آپ کو بتا دیں گے۔',book:'نیچے دیے گئے لنک سے اپنی جگہ بک کریں۔',
    next:'*اگلے مراحل*',signin:'بکنگ کا لنک کھولیں اور اپنے MicroMobility اکاؤنٹ میں سائن اِن کریں۔ آپ کی بکنگ «بکنگز» میں ہے۔',
    waiver:'جب ایپ کہے تو سیشن کا اقرار نامہ قبول کریں۔',bookit:'بکنگ کا لنک کھولیں اور اپنی جگہ بک کریں۔',
    arrive:'{0} تک پہنچیں اور چیک اِن پر اپنا QR کوڈ دکھائیں۔',arrive0:'چیک اِن پر اپنا QR کوڈ دکھائیں۔',
    cancel:'نہیں آ سکتے؟ «بکنگز» سے منسوخ کریں تاکہ کسی اور کو آپ کی جگہ مل سکے۔',
    tell:'نہیں آ سکتے؟ اس پیغام کا جواب دیں تاکہ کسی اور کو آپ کی جگہ مل سکے۔',
    own:'آپ کی اپنی سائیکل',size:'سائز {0}',km:'{0} کلومیٹر',helmet:'*ہر سائیکل کے ساتھ ہیلمٹ مفت ہے*',
    ty:{Road:'روڈ',Hybrid:'ہائبرڈ',Mountain:'ماؤنٹین',Kids:'بچوں کی',Gravel:'گریول','Road Carbon':'روڈ کاربن'},
    rg:{beg:'ابتدائی گروپ',int:'درمیانہ گروپ'}},
  hi:{saved:'हमने आपके लिए जगह बचा ली है।',pending:'हमने आपके लिए जगह बचा ली है, और दिन से पहले इसकी पुष्टि करेंगे।',
    wl:'आप प्रतीक्षा सूची में हैं, और जगह खुलते ही हम आपको बताएँगे।',book:'नीचे दिए लिंक से अपनी जगह बुक करें।',
    next:'*आगे क्या करें*',signin:'बुकिंग लिंक खोलें और अपने MicroMobility खाते में साइन इन करें। आपकी बुकिंग “बुकिंग” में है।',
    waiver:'ऐप पूछे तो सत्र की सहमति स्वीकार करें।',bookit:'बुकिंग लिंक खोलें और अपनी जगह बुक करें।',
    arrive:'{0} तक पहुँचें और चेक-इन पर अपना QR कोड दिखाएँ।',arrive0:'चेक-इन पर अपना QR कोड दिखाएँ।',
    cancel:'नहीं आ सकते? “बुकिंग” से रद्द करें ताकि किसी और को आपकी जगह मिल सके।',
    tell:'नहीं आ सकते? इस संदेश का जवाब दें ताकि किसी और को आपकी जगह मिल सके।',
    own:'आपकी अपनी साइकिल',size:'साइज़ {0}',km:'{0} किमी',helmet:'*हर साइकिल के साथ हेलमेट मुफ़्त है*',
    ty:{Road:'रोड',Hybrid:'हाइब्रिड',Mountain:'माउंटेन',Kids:'बच्चों की',Gravel:'ग्रेवल','Road Carbon':'रोड कार्बन'},
    rg:{beg:'शुरुआती समूह',int:'मध्यम समूह'}},
  tl:{saved:'Naglaan kami ng puwesto para sa iyo.',pending:'Naglaan kami ng puwesto para sa iyo, at kukumpirmahin namin ito bago ang araw.',
    wl:'Nasa waitlist ka, at sasabihan ka namin agad kapag may bakanteng puwesto.',book:'I-book ang puwesto mo sa link sa ibaba.',
    next:'*Ano ang susunod*',signin:'Buksan ang booking link at mag-sign in sa iyong MicroMobility account. Nasa “Mga Booking” ang booking mo.',
    waiver:'Tanggapin ang waiver ng session kapag hiningi ng app.',bookit:'Buksan ang booking link at i-book ang puwesto mo.',
    arrive:'Dumating bago mag-{0} at ipakita ang QR code mo sa check-in.',arrive0:'Ipakita ang QR code mo sa check-in.',
    cancel:'Hindi makakapunta? Magkansela sa “Mga Booking” para mapunta sa iba ang puwesto mo.',
    tell:'Hindi makakapunta? Sumagot sa mensaheng ito para mapunta sa iba ang puwesto mo.',
    own:'Sarili mong bisikleta',size:'size {0}',km:'{0} km',helmet:'*Libre ang helmet sa bawat bisikleta*',
    ty:{Road:'Road',Hybrid:'Hybrid',Mountain:'Mountain',Kids:'Pambata',Gravel:'Gravel','Road Carbon':'Road Carbon'},
    rg:{beg:'Grupo ng mga baguhan',int:'Grupo ng mga intermediate'}},
  ne:{saved:'हामीले तपाईंका लागि ठाउँ राखेका छौँ।',pending:'हामीले तपाईंका लागि ठाउँ राखेका छौँ, र दिनअघि नै पुष्टि गर्नेछौँ।',
    wl:'तपाईं प्रतीक्षा सूचीमा हुनुहुन्छ, ठाउँ खुल्नेबित्तिकै हामी तपाईंलाई खबर गर्नेछौँ।',book:'तलको लिङ्कबाट आफ्नो ठाउँ बुक गर्नुहोस्।',
    next:'*अब के गर्ने*',signin:'बुकिङ लिङ्क खोल्नुहोस् र आफ्नो MicroMobility खातामा साइन इन गर्नुहोस्। तपाईंको बुकिङ “बुकिङ” मा छ।',
    waiver:'एपले सोधेपछि सत्रको सहमति स्वीकार गर्नुहोस्।',bookit:'बुकिङ लिङ्क खोल्नुहोस् र आफ्नो ठाउँ बुक गर्नुहोस्।',
    arrive:'{0} सम्म आइपुग्नुहोस् र चेक-इनमा आफ्नो QR कोड देखाउनुहोस्।',arrive0:'चेक-इनमा आफ्नो QR कोड देखाउनुहोस्।',
    cancel:'आउन सक्नुहुन्न? “बुकिङ” बाट रद्द गर्नुहोस्, ताकि अरू कसैले तपाईंको ठाउँ पाओस्।',
    tell:'आउन सक्नुहुन्न? यो सन्देशको जवाफ दिनुहोस्, ताकि अरू कसैले तपाईंको ठाउँ पाओस्।',
    own:'तपाईंको आफ्नै साइकल',size:'साइज {0}',km:'{0} किमी',helmet:'*हरेक साइकलसँग हेलमेट निःशुल्क छ*',
    ty:{Road:'रोड',Hybrid:'हाइब्रिड',Mountain:'माउन्टेन',Kids:'बालबालिकाको',Gravel:'ग्रेभल','Road Carbon':'रोड कार्बन'},
    rg:{beg:'सुरुआती समूह',int:'मध्यम समूह'}},
  bn:{saved:'আমরা আপনার জন্য একটি জায়গা রেখেছি।',pending:'আমরা আপনার জন্য একটি জায়গা রেখেছি, আর দিনের আগেই তা নিশ্চিত করব।',
    wl:'আপনি অপেক্ষার তালিকায় আছেন, জায়গা খালি হলেই আমরা আপনাকে জানাব।',book:'নিচের লিংক থেকে আপনার জায়গা বুক করুন।',
    next:'*এরপর কী করবেন*',signin:'বুকিং লিংক খুলুন এবং আপনার MicroMobility অ্যাকাউন্টে সাইন ইন করুন। আপনার বুকিং “বুকিং”-এ আছে।',
    waiver:'অ্যাপ চাইলে সেশনের সম্মতিপত্র গ্রহণ করুন।',bookit:'বুকিং লিংক খুলুন এবং আপনার জায়গা বুক করুন।',
    arrive:'{0}-এর মধ্যে পৌঁছান এবং চেক-ইনে আপনার QR কোড দেখান।',arrive0:'চেক-ইনে আপনার QR কোড দেখান।',
    cancel:'আসতে পারবেন না? “বুকিং” থেকে বাতিল করুন, যাতে অন্য কেউ আপনার জায়গা পান।',
    tell:'আসতে পারবেন না? এই বার্তার উত্তর দিন, যাতে অন্য কেউ আপনার জায়গা পান।',
    own:'আপনার নিজের সাইকেল',size:'সাইজ {0}',km:'{0} কিমি',helmet:'*প্রতিটি সাইকেলের সাথে হেলমেট বিনামূল্যে*',
    ty:{Road:'রোড',Hybrid:'হাইব্রিড',Mountain:'মাউন্টেন',Kids:'শিশুদের',Gravel:'গ্রাভেল','Road Carbon':'রোড কার্বন'},
    rg:{beg:'শিক্ষানবিশ দল',int:'মাঝারি দল'}},
  ms:{saved:'Kami telah menyimpan tempat untuk anda.',pending:'Kami telah menyimpan tempat untuk anda, dan akan mengesahkannya sebelum hari itu.',
    wl:'Anda dalam senarai menunggu, dan kami akan memaklumkan anda sebaik sahaja ada tempat kosong.',book:'Tempah tempat anda melalui pautan di bawah.',
    next:'*Langkah seterusnya*',signin:'Buka pautan tempahan dan log masuk ke akaun MicroMobility anda. Tempahan anda ada dalam “Tempahan”.',
    waiver:'Terima penepian sesi apabila aplikasi memintanya.',bookit:'Buka pautan tempahan dan tempah tempat anda.',
    arrive:'Tiba sebelum {0} dan tunjukkan kod QR anda semasa daftar masuk.',arrive0:'Tunjukkan kod QR anda semasa daftar masuk.',
    cancel:'Tidak dapat hadir? Batalkan dalam “Tempahan” supaya orang lain boleh mengambil tempat anda.',
    tell:'Tidak dapat hadir? Balas mesej ini supaya orang lain boleh mengambil tempat anda.',
    own:'Basikal anda sendiri',size:'saiz {0}',km:'{0} km',helmet:'*Topi keledar percuma dengan setiap basikal*',
    ty:{Road:'Jalan raya',Hybrid:'Hibrid',Mountain:'Gunung',Kids:'Kanak-kanak',Gravel:'Gravel','Road Carbon':'Jalan raya karbon'},
    rg:{beg:'Kumpulan permulaan',int:'Kumpulan pertengahan'}},
};
// the nine languages' invitation from its words (a plain object, so it stays in the staff half: an IIFE runs at load)
function _annInvT(hi,inv,time,meet,start,bikes,bike,grp,dist,no,bk,loc,see,team){return`${hi}

${inv}
{status}

*{day}, {date}*
${time}: {time}
${meet}: {meet_time}
${start}: {start_time}
${bikes}: {bikes_from}
${bike}: {bike}
${grp}: {group}
${dist}: {distance}
${no}: {booking_no}

${bk}:
{booking_link}

${loc}: {place}
{place_link}

{steps}

{helmet}

${see}
*${team}*`;}
const ANN_INV9={

  fr:{ann_invite:_annInvT('Bonjour {first_name},','Vous êtes invité(e) à *{title}* avec MicroMobility.','Horaire','Rendez-vous','Départ','Vélos à partir de','Vélo','Groupe','Distance','Numéro de réservation','Réservation','Lieu','Au plaisir de vous y voir.','L’équipe MicroMobility')},
  es:{ann_invite:_annInvT('Hola, {first_name}:','Te invitamos a *{title}* con MicroMobility.','Horario','Hora de encuentro','Hora de salida','Bicis desde','Bici','Grupo','Distancia','Número de reserva','Reserva','Lugar','Esperamos verte allí.','Equipo MicroMobility')},
  pt:{ann_invite:_annInvT('Olá, {first_name}!','Você está convidado(a) para *{title}* com a MicroMobility.','Horário','Encontro','Saída','Bicicletas a partir de','Bicicleta','Grupo','Distância','Número da reserva','Reserva','Local','Esperamos ver você lá.','Equipe MicroMobility')},
  ur:{ann_invite:_annInvT('السلام علیکم {first_name}،','آپ کو MicroMobility کے ساتھ *{title}* میں مدعو کیا جاتا ہے۔','وقت','ملنے کا وقت','آغاز کا وقت','سائیکلیں ملنے کا وقت','سائیکل','گروپ','فاصلہ','بکنگ نمبر','بکنگ','مقام','وہاں آپ سے ملنے کی امید ہے۔','MicroMobility ٹیم')},
  hi:{ann_invite:_annInvT('नमस्ते {first_name},','आपको MicroMobility के साथ *{title}* में आमंत्रित किया जाता है।','समय','मिलने का समय','शुरू होने का समय','साइकिलें मिलेंगी','साइकिल','समूह','दूरी','बुकिंग नंबर','बुकिंग','स्थान','वहाँ आपसे मिलने की उम्मीद है।','MicroMobility टीम')},
  tl:{ann_invite:_annInvT('Hi {first_name},','Iniimbitahan ka sa *{title}* kasama ang MicroMobility.','Oras','Oras ng pagkikita','Oras ng simula','Bisikleta mula','Bisikleta','Grupo','Layo','Numero ng booking','Booking','Lugar','Sana makita ka namin doon.','MicroMobility Team')},
  ne:{ann_invite:_annInvT('नमस्ते {first_name},','तपाईंलाई MicroMobility सँग *{title}* मा निम्तो छ।','समय','भेट हुने समय','सुरु हुने समय','साइकल पाइने समय','साइकल','समूह','दूरी','बुकिङ नम्बर','बुकिङ','स्थान','त्यहाँ भेटौँला।','MicroMobility टिम')},
  bn:{ann_invite:_annInvT('নমস্কার {first_name},','MicroMobility-এর সাথে *{title}*-এ আপনাকে আমন্ত্রণ জানাই।','সময়','মিলনের সময়','শুরুর সময়','সাইকেল পাওয়া যাবে','সাইকেল','দল','দূরত্ব','বুকিং নম্বর','বুকিং','স্থান','সেখানে আপনার দেখা পাওয়ার আশায় রইলাম।','MicroMobility টিম')},
  ms:{ann_invite:_annInvT('Hai {first_name},','Anda dijemput ke *{title}* bersama MicroMobility.','Masa','Masa berkumpul','Masa mula','Basikal dari','Basikal','Kumpulan','Jarak','Nombor tempahan','Tempahan','Lokasi','Kami harap dapat berjumpa anda di sana.','Pasukan MicroMobility')},
};
const ANN_TPL={en:{
wk_head:`*MicroMobility’s Weekly Schedule*
{week}

Hi everyone! Here’s when and where to find the MicroMobility team this week.

Booking:
{booking_link}`,
wk_jcc:`*{day} | Jeddah Corniche Circuit (JCC)*
Running hours: 6:00 PM – 8:00 PM
Cycling hours: {time} (bikes from {bikes_from})
Open to everyone. Bike rental is paid.`,
wk_petromin:`*{day} | Petromin Night at JCC*
Cycling hours: {time} (bikes from {bikes_from})
Community Members only, each welcome to bring 1 guest. Bike rental is paid.`,
wk_saturday:`*{day} | Community Ride | Jeddah Corniche*
Meet up {meet_time}, start {start_time}, breakfast after the ride
Community Members and confirmed invitees only.
Bikes are free, subject to availability and confirmation.`,
wk_wed:`*{day} | Wednesday Community Ride*
Meet up {meet_time}, start {start_time}, where the Saturday ride starts
Community Members only. Bike rental is paid; bring your own bike and ride free.`,
wk_fri:`*{day} | Friday Ride*
Meet up {meet_time}, start {start_time}, {ride_short}
Your place is confirmed once your booking is approved.`,
wk_swim_m:`*{day} | Men’s Swimming*
Al Andalus Private School, Az Zahra Branch
{time}
Male Community Members only. All levels welcome.`,
wk_swim_f:`*{day} | Women’s Swimming*
{time}
Female Community Members only. All levels welcome.`,
wk_foot:`Every bike comes with a free helmet.
Pass by JCC on {jcc_days} to say hello and ask us anything about bikes, cycling or MicroMobility.

*MicroMobility Team*`,
ann_jcc:`*MicroMobility’s Circuit Night*

An evening of riding on the Jeddah Corniche Circuit.

*{day}, {date}*
Cycling hours: *{time}*
Bikes from: *{bikes_from}*

Open to everyone. Bike rental is paid.

Booking:
{booking_link}

Location: {place}
{place_link}

*Helmet comes free with every bike*

See you there,
*MicroMobility Team*`,
ann_petromin:`*MicroMobility’s Petromin Circuit Night*

A night on the circuit for our Petromin riders.

*{day}, {date}*
Bike collection: *{bikes_from}*
Ride time: *{time}*

For Petromin, Petrolube and Dukan employees and their invited guests.

Booking:
https://micromobility.sa/petromin

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*
*Helmet comes free with every bike*

See you there,
*MicroMobility Team*`,
ann_swim_m:`*MicroMobility’s Men’s Pool Session*

Pool time to work on our technique.

*{day}, {date}*
{time}

A swimming coach will be available to help with our technique.

Booking:
{booking_link}

Meet Up Location:
Gate 8, Al Andalus Private School, Az Zahra Branch
{place_link}

*No Registration & QR Code = No Participation*
*No Speedos Allowed, Shorts or Suits Only*
*Men Only*

See you there,
*MicroMobility Team*`,
ann_swim_f:`*MicroMobility’s Women’s Pool Session*

A pool session for the women of our community.

*{day}, {date}*
{time}

All swimming levels are welcome.

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*
*Women Only*

See you there,
*MicroMobility Team*`,
ann_yoga:`*MicroMobility’s {title}*

Look after your body between rides.

*{day}, {date}*
{time}

A session for our community, designed to help cyclists with mobility, tension and recovery. All levels welcome.

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*
*Bring Your Own Yoga Mat & Wear Comfortable Clothing*
*Community Members Only*

See you there,
*MicroMobility Team*`,
ann_wed:`*{title} with MicroMobility*

A midweek evening ride with the community.

*{day}, {date}*
Meet up: *{meet_time}*
Ride starts: *{start_time}*

No set distance or route. Bike rental at the standard fare, paid at the desk; bring your own bike and ride free.

Booking:
{booking_link}

Meeting point, where the Saturday Social Ride starts:
{place_link}

*No Registration & QR Code = No Participation*
*Helmet comes free with every bike*
*Community Members Only*

See you there,
*MicroMobility Team*`,
ann_fri:`*{title} with MicroMobility*

An early Friday ride with the community.

*{day}, {date}*
Meet up: *{meet_time}*
Ride starts: *{start_time}*
{ride}

Booking:
{booking_link}

{meet_head}:
{place_link}

*No Registration & QR Code = No Participation*
Your place is confirmed once your booking is approved

See you there,
*MicroMobility Team*`,
ann_paint:`*{title} with MicroMobility*

Make a MicroMobility T-shirt that is only yours.

*{day}, {date}*
{time}

Paint and colour your own MicroMobility T-shirt with the community.

Price: 130 SAR per person

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*
*Community Members Only*

See you there,
*MicroMobility Team*`,
ann_farm:`*{title}*

A farm evening and dinner with the community.

*{day}, {date}*
Arrival time: *{meet_time}*
Dinner time: *{start_time}*

Booking:
{booking_link}

Location: {place}
{place_link}

Instagram: {instagram}

*No Registration & QR Code = No Entry*
Members and their families: up to 4 people per booking (you + 3)
Your place is confirmed once your booking is approved

See you there,
*MicroMobility Team*`,
ann_event:`*{title}*

Join MicroMobility for {title}.

*{day}, {date}*
{time}

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*

See you there,
*MicroMobility Team*`,
ann_ktbus:`*{title}*

Travel to the KAUST Triathlon with the community.

*{day}, {date}*
{time}

Book your seat; the details are on the booking page.

Booking:
{booking_link}

Location: {place}
{place_link}

See you there,
*MicroMobility Team*`,
ann_testride:`*{title}*

Try a bike before you choose.

*{day}, {date}*
{time}

Book your time; the details are on the booking page.

Booking:
{booking_link}

Location: {place}
{place_link}

See you there,
*MicroMobility Team*`,
// The invitation to a session (2026-11-19, _ivtText): one text for every kind of session, the rider's first name on top;
// since 2026-11-20 where the place stands, the bike, group or distance it holds, its number and the steps to take (IVT_MSG)
wk_swim:`*{day} | {title}*
{place}
{time}
Community Members only. All levels welcome.`,
wk_yoga:`*{day} | {title}*
{place}
{time}
Community Members only. Bring your own yoga mat.`,
wk_farm:`*{day} | {title}*
{place}
Arrival {meet_time}, dinner {start_time}
Community Members and their families, once the booking is approved.`,
wk_paint:`*{day} | {title}*
{place}
{time}
Community Members only. 130 SAR per person.`,
wk_t100r:`*{title} | 23-24 April 2027, Jeddah*
Register with MicroMobility, rent a bike or bring your own, then enter your race on the T100 website with code MICROMOBILITY15.`,
wk_alula:`*{day} | {title}*
{place}
Check-in {date}, check-out {check_out}
Community Members only, once the booking is approved.`,
wk_ktri:`*{day} | {title}*
{place}
{time}
Community Members go together. Book your place with us, then enter the race on the KAUST Triathlon registration website.`,
wk_event:`*{day} | {title}*
{place}
{time}
Details on the booking page.`,
// the KAUST Triathlon bus and a test ride (full review 2026-12-22): every kind a session can be has its text
wk_ktbus:`*{day} | {title}*
{place}
{time}
Details on the booking page.`,
wk_testride:`*{day} | {title}*
{place}
{time}
Details on the booking page.`,
wk_runher:`*{day} | {title}*
{place}
Meet up {meet_time}, run starts {start_time}
Community Members only. Free, 3 km or 5 km.`,
wk_vlap:`*{day} | {title}*
{place}
Doors {meet_time}, first heat {start_time}
Singles and Doubles. Paid per athlete.`,
wk_arena:`*{day} | {title}*
{place}
{time}
Teams of two. Community Members only. Paid per athlete.`,
wk_defe5k:`*{day} | {title}*
{place}
{time}
Community Members only. Free.`,
wk_rm10k:`*{day} | {title}*
{place}
Meet {meet_time}, first wave {start_time}
10 km. Community Members only. Free.`,
wk_blood:`*{day} | {title}*
{place}
{time}
Open to everyone. Donors and visitors welcome.`,
wk_workshop:`*{day} | {title}*
{place}
{time}
Open to everyone. Free.`,
wk_snd96:`*{day} | {title}*
{place}
Meet up {meet_time}, start {start_time}
Open to everyone. Bike rental is paid.`,
ann_swim:`*MicroMobility’s {title}*

Pool time for our triathletes.

*{day}, {date}*
{time}

All levels welcome.

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*
*Community Members Only*

See you there,
*MicroMobility Team*`,
ann_t100r:`*{title} with MicroMobility*

The T100 Triathlon World Tour comes to Jeddah, and our community races it together.

*23-24 April 2027, Jeddah*

Booking:
{booking_link}

Location: {place}
{place_link}

*Races*
- 100km Triathlon: 2 km swim, 80 km bike, 18 km run (relay option)
- Sprint Triathlon: 750 m swim, 20 km bike, 5 km run (relay option)
- 5 km Run and 1 km Run

*Bikes*
Rent a MicroMobility bike for the race or bring your own. Road Carbon is subject to availability; if it is not available you will be given an alloy road bike.

*Your discount code*
Use *MICROMOBILITY15* when you enter your race on the T100 website. Don't forget it:
https://in.registrations.protriathletes.org/saudi-arabia-t100-2027

*Community Members and T100 tag holders*

See you there,
*MicroMobility Team*`,
ann_alula:`*{title} with MicroMobility*

Our community is going to AlUla for the AlUla Trail Race.

Check-in: *{day}, {date}*
Check-out: *{check_out}*

Villas for men and villas for women; our team assigns your villa. The stay is paid by bank transfer after your booking is approved.

Booking:
{booking_link}

Location: {place}
{place_link}

Then register for the race on its own page:
${AL_RACE_URL.replace('{0}','en')}

*Community Members Only*
Your place is confirmed once your booking is approved

See you there,
*MicroMobility Team*`,
ann_ktri:`*{title} with MicroMobility*

Our community goes to the KAUST Triathlon together.

*{day}, {date}*
{time}

Swim, bike and run at KAUST Urban Beach: the Olympic or the Sprint race, on your own or as a relay team of three, and the Future Champs run for ages 10 to 15. Book your place in the MicroMobility group first.

Booking:
{booking_link}

Then enter the race on the KAUST Triathlon registration website:
https://rec.coastline-fm.com/events/kaust-triathlon-2026/register

Location: {place}
{place_link}

*Community Members Only*

See you there,
*MicroMobility Team*`,
ann_runher:`*{title} with MicroMobility*

A run for our community.

*{day}, {date}*
Meet up: *{meet_time}*
Run starts: *{start_time}*

Choose 3 km or 5 km when you book. Free.

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*
*Community Members Only*

See you there,
*MicroMobility Team*`,
ann_vlap:`*{title} with MicroMobility*

A hybrid fitness race with our community.

*{day}, {date}*
Doors open: *{meet_time}*
First heat: *{start_time}*

Singles or Doubles; a Doubles partner joins with the team code. Paid per athlete: the price and how to pay are on the booking page.

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*

See you there,
*MicroMobility Team*`,
ann_arena:`*{title} with MicroMobility*

A hybrid race for teams of two.

*{day}, {date}*
{time}

Two men or two women, Open or Elite. Paid per athlete: the price and how to pay are on the booking page.

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*
*Community Members Only*

See you there,
*MicroMobility Team*`,
ann_defe5k:`*{title} with MicroMobility*

5 km, together with the community.

*{day}, {date}*
{time}

Free.

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*
*Community Members Only*

See you there,
*MicroMobility Team*`,
ann_rm10k:`*{title} with MicroMobility*

10 km on the road to the Riyadh Marathon.

*{day}, {date}*
Meet {meet_time}, first wave {start_time}

Run the 10 km build-up race together with the MicroMobility community. Free.

Booking:
{booking_link}

Register on the race's official page too:
${BU_RACE_URL}

*Bib and race kit collection*
Race Village, Jeddah Promenade
Friday 25 December, 2 PM to 10 PM

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*
*Community Members Only*

See you there,
*MicroMobility Team*`,
ann_blood:`*{title}*

One donation can help someone in need.

*{day}, {date}*
{time}

Donate blood, or come to visit and support. Free and open to everyone.

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*

See you there,
*MicroMobility Team*`,
ann_workshop:`*{title} with MicroMobility*

Getting ready for your triathlon starts here.

*{day}, {date}*
{time}

Triathlon preparation in partnership with the Saudi Triathlon Federation. Free and open to everyone.

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*

See you there,
*MicroMobility Team*`,
ann_snd96:`*{title} with MicroMobility*

Celebrate Saudi National Day on a ride with us.

*{day}, {date}*
Meet up: *{meet_time}*
Ride starts: *{start_time}*

Open to everyone. Bike rental is paid.

Booking:
{booking_link}

Location: {place}
{place_link}

*No Registration & QR Code = No Participation*
*Helmet comes free with every bike*

See you there,
*MicroMobility Team*`,
ann_invite:`Hi {first_name},

You are invited to *{title}* with MicroMobility.
{status}

*{day}, {date}*
Time: {time}
Meet up time: {meet_time}
Start time: {start_time}
Bikes from: {bikes_from}
Bike: {bike}
Group: {group}
Distance: {distance}
Booking number: {booking_no}

Booking:
{booking_link}

Location: {place}
{place_link}

{steps}

{helmet}

We hope to see you there.
*MicroMobility Team*`},
ar:{
wk_head:`*جدول مايكروموبيليتي الأسبوعي*
{week}

مرحباً بالجميع! إليكم مواعيد وأماكن تواجد فريق مايكروموبيليتي هذا الأسبوع.

الحجز:
{booking_link}`,
wk_jcc:`*{day} | حلبة كورنيش جدة (JCC)*
ساعات الجري: 6:00 م – 8:00 م
ساعات ركوب الدراجات: {time} (استلام الدراجات من {bikes_from})
مفتوحة للجميع. استئجار الدراجة مدفوع.`,
wk_petromin:`*{day} | ليلة بترومين في حلبة كورنيش جدة*
ساعات ركوب الدراجات: {time} (استلام الدراجات من {bikes_from})
لأعضاء المجتمع فقط، ويمكن لكل عضو إحضار ضيف واحد. استئجار الدراجة مدفوع.`,
wk_saturday:`*{day} | جولة المجتمع | كورنيش جدة*
التجمّع {meet_time}، الانطلاق {start_time}، والإفطار بعد الجولة
لأعضاء المجتمع والمدعوين المؤكَّدين فقط.
الدراجات مجانية حسب التوفر وبعد التأكيد.`,
wk_wed:`*{day} | جولة الأربعاء المجتمعية*
التجمّع {meet_time}، الانطلاق {start_time}، من نقطة انطلاق جولة السبت
لأعضاء المجتمع فقط. استئجار الدراجة مدفوع، ومن يحضر دراجته يركب مجانًا.`,
wk_fri:`*{day} | جولة الجمعة*
التجمّع {meet_time}، الانطلاق {start_time}، {ride_short}
يتأكد مكانك بعد الموافقة على حجزك.`,
wk_swim_m:`*{day} | سباحة الرجال*
مدارس الأندلس الأهلية، فرع الزهراء
{time}
لأعضاء المجتمع من الرجال فقط. جميع المستويات مرحَّب بها.`,
wk_swim_f:`*{day} | سباحة السيدات*
{time}
لعضوات المجتمع فقط. جميع المستويات مرحَّب بها.`,
wk_foot:`الخوذة مجانية مع كل دراجة.
نسعد بلقائكم في حلبة كورنيش جدة يوم {jcc_days}، وبأي سؤال عن الدراجات وركوبها ومايكروموبيليتي.

*فريق مايكروموبيليتي*`,
ann_jcc:`*ليلة مايكروموبيليتي في حلبة كورنيش جدة*

أمسية ركوب على حلبة كورنيش جدة.

*{day} {date}*
ساعات ركوب الدراجات: *{time}*
استلام الدراجات من: *{bikes_from}*

مفتوحة للجميع. استئجار الدراجة مدفوع.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*الخوذة مجانية مع كل دراجة*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_petromin:`*ليلة بترومين في الحلبة مع مايكروموبيليتي*

ليلة على الحلبة لدرّاجي بترومين.

*{day} {date}*
استلام الدراجات: *{bikes_from}*
وقت الركوب: *{time}*

لموظفي الشركات المشاركة وضيوفهم المدعوين.

التسجيل:
https://micromobility.sa/petromin

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*الخوذة مجانية مع كل دراجة*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_swim_m:`*جلسة السباحة للرجال من مايكروموبيليتي*

وقت في المسبح لتحسين أسلوبنا.

*{day} {date}*
{time}

سيتواجد مدرب سباحة لمساعدتنا في تحسين أسلوبنا.

الحجز:
{booking_link}

موقع التجمّع:
البوابة 8، مدارس الأندلس الأهلية، فرع الزهراء
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*لا يُسمح بالسبيدو، الشورت أو بدلة السباحة فقط*
*للرجال فقط*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_swim_f:`*جلسة السباحة للسيدات من مايكروموبيليتي*

جلسة سباحة لسيدات مجتمعنا.

*{day} {date}*
{time}

جميع مستويات السباحة مرحَّب بها.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*للسيدات فقط*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_yoga:`*{title} مع مايكروموبيليتي*

عناية بالجسم بعد ساعات الركوب.

*{day} {date}*
{time}

جلسة لمجتمعنا تساعد راكبي الدراجات على المرونة وتخفيف الشد والاستشفاء. جميع المستويات مرحَّب بها.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*يُرجى إحضار سجادة اليوغا وارتداء ملابس مريحة*
*لأعضاء المجتمع فقط*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_wed:`*{title} مع مايكروموبيليتي*

جولة مسائية في منتصف الأسبوع مع المجتمع.

*{day} {date}*
التجمّع: *{meet_time}*
الانطلاق: *{start_time}*

بلا مسافة أو مسار محدد. استئجار الدراجة بالسعر المعتاد ويُدفع عند الكشك، ومن يحضر دراجته يركب مجانًا.

الحجز:
{booking_link}

نقطة التجمع، من حيث تنطلق جولة السبت الاجتماعية:
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*الخوذة مجانية مع كل دراجة*
*لأعضاء المجتمع فقط*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_fri:`*{title} مع مايكروموبيليتي*

جولة صباحية يوم الجمعة مع المجتمع.

*{day} {date}*
التجمّع: *{meet_time}*
الانطلاق: *{start_time}*
{ride}

الحجز:
{booking_link}

{meet_head}:
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
يتأكد مكانك بعد الموافقة على حجزك

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_paint:`*{title} مع مايكروموبيليتي*

تيشيرت مايكروموبيليتي بلمسة خاصة.

*{day} {date}*
{time}

الرسم والتلوين على تيشيرت مايكروموبيليتي الخاص بك مع المجتمع.

السعر: 130 ريال للشخص

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*لأعضاء المجتمع فقط*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_farm:`*{title}*

أمسية في المزرعة وعشاء مع المجتمع.

*{day} {date}*
وقت الوصول: *{meet_time}*
وقت العشاء: *{start_time}*

الحجز:
{booking_link}

الموقع: {place}
{place_link}

Instagram: {instagram}

*لا دخول دون تسجيل ورمز QR*
للأعضاء وعائلاتهم: حتى 4 أشخاص في الحجز الواحد (أنت + 3)
يتأكد مكانك بعد الموافقة على حجزك

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_event:`*{title}*

{title} مع مايكروموبيليتي.

*{day} {date}*
{time}

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_ktbus:`*{title}*

التنقل إلى ترايثلون كاوست مع المجتمع.

*{day} {date}*
{time}

حجز المقعد من الرابط، والتفاصيل في صفحة الحجز.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_testride:`*{title}*

تجربة الدراجة قبل الاختيار.

*{day} {date}*
{time}

حجز الوقت من الرابط، والتفاصيل في صفحة الحجز.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

نراكم هناك
*فريق مايكروموبيليتي*`,
wk_swim:`*{day} | {title}*
{place}
{time}
لأعضاء المجتمع فقط. جميع المستويات مرحب بها.`,
wk_yoga:`*{day} | {title}*
{place}
{time}
لأعضاء المجتمع فقط. يُرجى إحضار سجادة اليوغا.`,
wk_farm:`*{day} | {title}*
{place}
الوصول {meet_time}، العشاء {start_time}
لأعضاء المجتمع وعائلاتهم، بعد الموافقة على الحجز.`,
wk_paint:`*{day} | {title}*
{place}
{time}
لأعضاء المجتمع فقط. 130 ريال للشخص.`,
wk_t100r:`*{title} | 23-24 أبريل 2027، جدة*
التسجيل مع مايكروموبيليتي، مع استئجار دراجة أو إحضار دراجتك، ثم التسجيل في السباق عبر موقع T100 باستخدام الرمز MICROMOBILITY15.`,
wk_alula:`*{day} | {title}*
{place}
الدخول {date}، المغادرة {check_out}
لأعضاء المجتمع فقط، بعد الموافقة على الحجز.`,
wk_ktri:`*{day} | {title}*
{place}
{time}
مجتمعنا يشارك معًا. حجز المكان معنا، ثم التسجيل في السباق عبر موقع تسجيل ترايثلون كاوست.`,
wk_event:`*{day} | {title}*
{place}
{time}
التفاصيل في صفحة الحجز.`,
wk_ktbus:`*{day} | {title}*
{place}
{time}
التفاصيل في صفحة الحجز.`,
wk_testride:`*{day} | {title}*
{place}
{time}
التفاصيل في صفحة الحجز.`,
wk_runher:`*{day} | {title}*
{place}
التجمّع {meet_time}، انطلاق الجري {start_time}
لأعضاء المجتمع فقط. مجانًا، 3 كم أو 5 كم.`,
wk_vlap:`*{day} | {title}*
{place}
فتح الأبواب {meet_time}، أول جولة {start_time}
فردي وزوجي. مدفوع لكل رياضي.`,
wk_arena:`*{day} | {title}*
{place}
{time}
فرق من شخصين. لأعضاء المجتمع فقط. مدفوع لكل رياضي.`,
wk_defe5k:`*{day} | {title}*
{place}
{time}
لأعضاء المجتمع فقط. مجانًا.`,
wk_rm10k:`*{day} | {title}*
{place}
التجمع {meet_time}، الدفعة الأولى {start_time}
10 كم. لأعضاء المجتمع فقط. مجانًا.`,
wk_blood:`*{day} | {title}*
{place}
{time}
مفتوحة للجميع. المتبرعون والزوار مرحب بهم.`,
wk_workshop:`*{day} | {title}*
{place}
{time}
مفتوحة للجميع. مجانًا.`,
wk_snd96:`*{day} | {title}*
{place}
التجمّع {meet_time}، الانطلاق {start_time}
مفتوحة للجميع. استئجار الدراجة مدفوع.`,
ann_swim:`*{title} من مايكروموبيليتي*

وقت في المسبح لرياضيي الترايثلون.

*{day} {date}*
{time}

جميع المستويات مرحب بها.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*لأعضاء المجتمع فقط*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_t100r:`*{title} مع مايكروموبيليتي*

جولة T100 العالمية للترايثلون تصل إلى جدة، ومجتمعنا يشارك فيها معًا.

*23-24 أبريل 2027، جدة*

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*السباقات*
- ترايثلون 100 كم: سباحة 2 كم، دراجة 80 كم، جري 18 كم (مع خيار التتابع)
- ترايثلون السبرنت: سباحة 750 م، دراجة 20 كم، جري 5 كم (مع خيار التتابع)
- جري 5 كم وجري 1 كم

*الدراجات*
استئجار دراجة من مايكروموبيليتي للسباق أو إحضار دراجتك. دراجة الطريق (كربون) حسب التوفر، والبديل دراجة طريق من الألمنيوم.

*رمز الخصم*
*MICROMOBILITY15* عند التسجيل في سباقك عبر موقع T100:
https://in.registrations.protriathletes.org/saudi-arabia-t100-2027

*لأعضاء المجتمع وحاملي وسم T100*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_alula:`*{title} مع مايكروموبيليتي*

مجتمعنا في العلا لسباق درب العلا.

الدخول: *{day} {date}*
المغادرة: *{check_out}*

فلل للرجال وفلل للسيدات، ويحدد فريقنا الفيلا لكل عضو. يُدفع مبلغ الإقامة بتحويل بنكي بعد الموافقة على الحجز.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

ثم التسجيل في السباق عبر صفحته:
${AL_RACE_URL.replace('{0}','ar')}

*لأعضاء المجتمع فقط*
يتأكد مكانك بعد الموافقة على حجزك

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_ktri:`*{title} مع مايكروموبيليتي*

مجتمعنا يشارك في ترايثلون كاوست معًا.

*{day} {date}*
{time}

سباحة ودراجة وجري في شاطئ كاوست الحضري: السباق الأولمبي أو السريع، فرديًا أو ضمن فريق تتابع من ثلاثة، وجري أبطال المستقبل للأعمار من 10 إلى 15. يبدأ ذلك بحجز المكان في مجموعة مايكروموبيليتي.

الحجز:
{booking_link}

ثم التسجيل في السباق عبر موقع تسجيل ترايثلون كاوست:
https://rec.coastline-fm.com/events/kaust-triathlon-2026/register

الموقع: {place}
{place_link}

*لأعضاء المجتمع فقط*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_runher:`*{title} مع مايكروموبيليتي*

جري لمجتمعنا.

*{day} {date}*
التجمّع: *{meet_time}*
انطلاق الجري: *{start_time}*

تُختار مسافة 3 كم أو 5 كم عند الحجز. مجانًا.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*لأعضاء المجتمع فقط*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_vlap:`*{title} مع مايكروموبيليتي*

سباق لياقة هجين مع مجتمعنا.

*{day} {date}*
فتح الأبواب: *{meet_time}*
أول جولة: *{start_time}*

فردي أو زوجي؛ ينضم الشريك في الزوجي برمز الفريق. مدفوع لكل رياضي: السعر وطريقة الدفع في صفحة الحجز.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_arena:`*{title} مع مايكروموبيليتي*

سباق هجين لفرق من شخصين.

*{day} {date}*
{time}

رجلان أو سيدتان، مستوى مفتوح أو نخبة. مدفوع لكل رياضي: السعر وطريقة الدفع في صفحة الحجز.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*لأعضاء المجتمع فقط*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_defe5k:`*{title} مع مايكروموبيليتي*

5 كم مع المجتمع.

*{day} {date}*
{time}

مجانًا.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*لأعضاء المجتمع فقط*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_rm10k:`*{title} مع مايكروموبيليتي*

10 كم في الطريق إلى ماراثون الرياض.

*{day} {date}*
التجمع {meet_time}، الدفعة الأولى {start_time}

السباق التحضيري (10 كم) مع مجتمع مايكروموبيليتي. مجانًا.

الحجز:
{booking_link}

يلزم التسجيل أيضًا في الصفحة الرسمية للسباق:
${BU_RACE_URL}

*استلام رقم السباق والعُدّة*
قرية السباق، بروميناد جدة
الجمعة 25 ديسمبر، من 2 م إلى 10 م

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*لأعضاء المجتمع فقط*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_blood:`*{title}*

تبرع واحد قد يساعد محتاجًا.

*{day} {date}*
{time}

للتبرع بالدم، أو للزيارة والدعم. مجانًا ومفتوحة للجميع.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_workshop:`*{title} مع مايكروموبيليتي*

التحضير للترايثلون يبدأ من هنا.

*{day} {date}*
{time}

تحضير للترايثلون بالشراكة مع الاتحاد السعودي للترايثلون. مجانًا ومفتوحة للجميع.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_snd96:`*{title} مع مايكروموبيليتي*

احتفال باليوم الوطني السعودي في جولة معنا.

*{day} {date}*
التجمّع: *{meet_time}*
الانطلاق: *{start_time}*

مفتوحة للجميع. استئجار الدراجة مدفوع.

الحجز:
{booking_link}

الموقع: {place}
{place_link}

*لا مشاركة دون تسجيل ورمز QR*
*الخوذة مجانية مع كل دراجة*

نراكم هناك
*فريق مايكروموبيليتي*`,
ann_invite:`مرحباً {first_name}،

يسعدنا دعوتك إلى *{title}* مع مايكروموبيليتي.
{status}

*{day} {date}*
الوقت: {time}
وقت التجمّع: {meet_time}
وقت الانطلاق: {start_time}
استلام الدراجات من: {bikes_from}
الدراجة: {bike}
المجموعة: {group}
المسافة: {distance}
رقم الحجز: {booking_no}

الحجز:
{booking_link}

الموقع: {place}
{place_link}

{steps}

{helmet}

نتطلع لرؤيتك هناك.
*فريق مايكروموبيليتي*`},...ANN_INV9};
function _annDef(id,lang){const v=(ANN_TPL[lang]||{})[id];return typeof v==='string'?v:'';} // any language ANN_TPL carries (ui30: the invitation in all eleven)
// The admins' text in that language, else the built-in one, else null: missing in that language.
function _annSrc(id,L){return _tplOver(id,L)??(_annDef(id,L)||null);}
function _annType(s){const k=_rideKind(s);if(k!=='swim')return k;return s.gender_only==='male'?'swim_m':s.gender_only==='female'?'swim_f':'swim';}
function _annTypeLbl(k){const r=ANN_TYPES.find(x=>x[0]===k);return r?t(r[1]):k;}
// 19:00 -> "7:00 PM" / "7:00 م"
function _annTm(v,L){const m=/^(\d{1,2}):(\d{2})$/.exec(String(v||'').trim());if(!m)return'';if(L!=='en'&&L!=='ar')return _remTime(m[0],L);const h=+m[1];return`${h%12||12}:${m[2]} ${L==='ar'?(h<12?'ص':'م'):(h<12?'AM':'PM')}`;}
function _annDay(iso,L){if(L!=='en'&&L!=='ar')try{return _dtf(_langOf(L).locale,{weekday:'long',timeZone:'UTC'}).format(new Date(iso+'T12:00:00Z'));}catch(_){}const n=DAY_NAMES[new Date(iso+'T12:00:00Z').getUTCDay()];return L==='ar'?DAY_NAMES_AR[n]:n;}
// "16th of November" / "16 نوفمبر", as the Saturday ride's message writes a date
function _annDate(iso,L){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));if(!m)return String(iso);if(L!=='en'&&L!=='ar')try{return _dtf(_langOf(L).locale,{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(iso+'T12:00:00Z'));}catch(_){}const n=+m[3],mo=ANN_MON[L][+m[2]-1];if(L==='ar')return`${n} ${mo}`;const sf=(n%100>=11&&n%100<=13)?'th':({1:'st',2:'nd',3:'rd'}[n%10]||'th');return`${n}${sf} of ${mo}`;}
// "15 – 21 November", "29 November – 5 December"
// The month names of a language with none written here, from the browser (ui30)
function _annMon(L){if(ANN_MON[L])return ANN_MON[L];try{const f=_dtf(_langOf(L).locale,{month:'long',timeZone:'UTC'});return ANN_MON[L]=Array.from({length:12},(_,i)=>f.format(new Date(Date.UTC(2026,i,15))));}catch(_){return ANN_MON.en;}}
function _annWeekLbl(sun,L){const a=/^\d{4}-(\d{2})-(\d{2})$/.exec(sun),b=/^\d{4}-(\d{2})-(\d{2})$/.exec(_ssPlus(sun,6));if(!a||!b)return'';const ma=_annMon(L)[+a[1]-1],mb=_annMon(L)[+b[1]-1];return a[1]===b[1]?`${+a[2]} – ${+b[2]} ${mb}`:`${+a[2]} ${ma} – ${+b[2]} ${mb}`;}
// "Sunday, Tuesday or Wednesday" / "الأحد أو الثلاثاء أو الأربعاء"
function _annJoin(l,L){if(L==='ar')return l.join(' أو ');if(L!=='en')try{return new Intl.ListFormat(_langOf(L).locale,{type:'disjunction'}).format(l);}catch(_){}return l.length<2?(l[0]||''):l.slice(0,-1).join(', ')+' or '+l[l.length-1];}
function _annCirc(s){const k=_rideKind(s);return k==='jcc'||k==='petromin';}
function _annPlace(s,L){
  const nm=(L==='ar'&&s.meet_name_ar)||s.meet_name;if(nm)return String(nm);
  const loc=String(s.location||'').trim();
  if(loc==='JCC'||(!loc&&_annCirc(s)))return(ANN_NAME[L]||ANN_NAME.en).jcc;
  // The venue in the message's language, not the desk's (bug hunt 2026-11-18, as _waRiderMsg): t() reads the desk's.
  const Lp=LANG[L]||LANG.en;
  return loc&&_own(VENUE_WORD,loc)?(Lp[VENUE_WORD[loc]]||LANG.en[VENUE_WORD[loc]]||loc):loc;
}
// The session's location link: its own, its pin, else where its kind meets, else a map search of the place it names (the
// user, 2026-12-31: "make sure to add each session's location link"). None while the meeting point is held back.
function _annLink(s){
  const u=_safeUrl(s.meet_url);if(u)return u;
  const la=Number(s.meet_lat),ln=Number(s.meet_lng);if(s.meet_lat!=null&&s.meet_lng!=null&&isFinite(la)&&isFinite(ln))return`https://maps.google.com/?q=${la},${ln}`;
  if(_plHeld(s))return'';
  const loc=String(s.location||'').trim();
  if(_annCirc(s)||loc==='JCC')return ANN_JCC_MAP;
  if(_isWed(s)||_isKtbus(s))return _wcMeetUrl(); // both gather where the Saturday ride starts
  if(_annType(s)==='swim_m')return ANN_POOL_MAP;
  const at=String(s.meet_name||'').trim()||(_own(VENUE_WORD,loc)?LANG.en[VENUE_WORD[loc]]:loc);
  return at?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(at+(_own(VENUE_KEY,loc)?', Jeddah':', Saudi Arabia')):'';
}
function _annIg(s){const h=String((parseSlots(s.bike_slots)||{})._ig||'').trim().replace(/^@/,'');return /^[A-Za-z0-9._]{1,30}$/.test(h)?`https://www.instagram.com/${h}/`:'';}
// One session's fill-ins in English or Arabic. A ride that gathers stores "gathering - start" (the Saturday ride's
// meet up and start, the farm's arrival and dinner); any other stores its window.
function _annVars(s,L){
  const p=_timeText((parseSlots(s.bike_slots)||{})._time).split('-').map(x=>x.trim()).filter(Boolean),g=_gathersTime(s),a=_annTm(p[0],L),b=_annTm(p[1],L),d=_ssDay(s);
  return{title:(L==='ar'&&s.title_ar)||s.title||(ANN_NAME[L]||ANN_NAME.en)[_annType(s)]||'',day:_annDay(d,L),date:_annDate(d,L),
    time:a&&b?a+' – '+b:a,start_time:g?b:a,end_time:g?'':b,meet_time:g?a:'',bikes_from:_needsBike(s)?_annTm(sessionCollectTime(s),L):'',
    place:_annPlace(s,L),place_link:_annLink(s),instagram:_annIg(s),booking_link:_sessLink(s,L),check_out:_isAl(s)?_annDay(_alOut(s),L)+(L==='ar'?' ':', ')+_annDate(_alOut(s),L):'',..._annFriVars(s,L)}; // the session's own link, so WhatsApp shows its headline (2026-12-31)
}
// The Friday Ride's {ride} block, {ride_short} and {meet_head} (a line whose value is empty is dropped, so the heading is whole) (2026-12-21, as the user's 25 Dec message reads): a one-ride
// date says "*75 km with 475 m elevation gain* (Difficulty level: Hard, *Experienced riders only*) (3 hr ride, <what to
// bring>)", a date with options lists them; the meeting point's note goes in brackets after "Meeting point".
function _annFriVars(s,L){
  if(!_isFri(s))return{};
  const W=k=>{const v=(LANG[L]||{})[k]||(typeof LANG_STAFF!=='undefined'&&LANG_STAFF[L]&&LANG_STAFF[L][k]);return typeof v==='string'?v:LANG.en[k];},ar=L==='ar',pick=(en,a)=>ar?(a||en):(en||a);
  const M=_moreOf(s)||{},Lv=_lvlOf(s,'all'),note=pick(M.me,M.ma);
  const out={meet_head:(ar?'نقطة التجمع':L==='en'?'Meeting point':W('meetPointLbl'))+(note?` (${note})`:'')};
  if(_friOne(s)){
    const km=_rideKm(s),head=[km?W('annFriRide1').replace('{0}',km):'',M.el?W('annFriElev').replace('{0}',M.el):''].filter(Boolean).join(' ');
    const who=Lv?(pick(Lv.ce,Lv.ca)||(Lv.t.length?_lvlTiersTxt(Lv.t):'')):'',lv=Lv&&Lv.d?[W('annFriLvl').replace('{0}',W(LVL_DIFF_KEY[Lv.d])),who?`*${who}*`:''].filter(Boolean).join(ar?'، ':', '):(who?`*${who}*`:'');
    const bring=pick(M.be,M.ba),dur=[M.hr?W('annFriDur').replace('{0}',M.hr):'',bring].filter(Boolean).join(ar?'، ':', ');
    out.ride=[head?`*${head}*`:'',lv?`(${lv})`:'',dur?`(${dur})`:''].filter(Boolean).join(' ');
    out.ride_short=head||W('annFriRide1').replace('{0}',km||FRI_KMS.f60);
  }else{
    // each group's pace as its ride level says it (bike_slots._lvl, what the cards show); 28 and 32 only where none is set
    const a=_rgKm(s,'f60'),b=_rgKm(s,'f80'),pa=(_lvlOf(s,'f60')||{}).p||28,pb=(_lvlOf(s,'f80')||{}).p||32;
    if(ar||L==='en'){
      out.ride=ar?`تُختار الجولة عند الحجز:\n*${a} كم* · بمتوسط ${pa} كم/س\n*${b} كم* · بمتوسط ${pb} كم/س`:`Choose your ride when you book:\n*${a} km* · average ${pa} km/h\n*${b} km* · average ${pb} km/h`;
      out.ride_short=ar?`${a} كم أو ${b} كم`:`${a} km or ${b} km`;
    }else{ // a text the admins wrote in another language gets its block in that language
      const km=x=>W('annFriRide1').replace('{0}',x),pc=p=>W('lvlPace').replace('{0}',String(p));
      out.ride=`${W('annFriPick')}\n*${km(a)}* · ${pc(pa)}\n*${km(b)}* · ${pc(pb)}`;
      out.ride_short=`${km(a)} / ${km(b)}`;
    }
  }
  return out;
}
// The sessions an announcement speaks of: the week's, not called off, not a draft.
function _annWeekSess(sun){return _wkSessions(sun).filter(s=>!s.cancelled_at&&!s.draft&&!s.required_tag_id);} // never a tag-gated session (the Triathlon Youth Session, 2026-12-14): a WhatsApp message goes to a group, not to the tag's holders // the Friday Ride too since 2026-12-10: everyone sees it
// {txt} or {miss:[types]} (no text of theirs in L) or {none:true} (no session). skip: the types staff left out of this week's
// message (the user, 2026-11-20: "in the weekly schedule message allow staff to skip creating a message for the new session
// type"): their sessions are not in it, and the circuit days at the foot are counted without them.
function _annWeek(sun,L,skip){
  const sk=skip||[],ss=_annWeekSess(sun).filter(s=>!sk.includes(_annType(s)));if(!ss.length)return{none:true};
  const miss=[...new Set(ss.map(_annType))].filter(k=>_annSrc('wk_'+k,L)==null);if(miss.length)return{miss};
  const days=[...new Set(ss.filter(_annCirc).map(s=>_annDay(_ssDay(s),L)))];
  const head=_tplFill(_annSrc('wk_head',L)||'',{week:_annWeekLbl(sun,L),booking_link:CA_SITE+'/'});
  const foot=_tplFill(_annSrc('wk_foot',L)||'',{jcc_days:_annJoin(days,L)});
  return{txt:[head,...ss.map(s=>_tplFill(_annSrc('wk_'+_annType(s),L),{..._annVars(s,L),booking_link:CA_SITE+'/'})),foot].filter(x=>x&&x.trim()).join('\n\n')};
}
function _annOne(s,L){
  const k=_annType(s);if(k==='saturday'){const x=_rmRideText({...s,meet_url:_annLink(s)},L,_sessLink(s,L));return x==null?{miss:[k]}:{txt:x};}
  const src=_annSrc('ann_'+k,L);return src==null?{miss:[k]}:{txt:_tplFill(src,_annVars(s,L))};
}
// ── The dialog: the week's message first, then each session of the week ──
function _annOpen(sun){
  S._ann={sun:/^\d{4}-\d{2}-\d{2}$/.test(String(sun||''))?_wkSunOf(sun):_wkShown(),k:'',lang:_rmLangPref(),skip:[]};
  _tplLoad().then(()=>{if(S._ann)_annRender();});_annRender();_annWords(S._ann.lang);
}
// Copy beside a session card (2026-12-31): the message goes straight to the clipboard, in the language last picked here; the toast
// says which. A type with no text in it, or a phone that refuses the copy, opens the pop-up on that session instead.
async function _annQuick(sid){
  const s=_sessGet(sid);if(!s)return;
  const L=_rmLangPref(),txt=async()=>{await _tplLoad();if(!_langLoaded(L))await loadLangPack(L);const r=_annOne(s,L);if(!r.txt)throw new Error('no text');return r.txt;};
  try{
    // Safari takes the copy only inside the tap: it is handed the promise of the text, not the text after a wait
    if(window.ClipboardItem&&navigator.clipboard&&navigator.clipboard.write)await navigator.clipboard.write([new ClipboardItem({'text/plain':txt().then(x=>new Blob([x],{type:'text/plain'}))})]);
    else await navigator.clipboard.writeText(await txt());
    toast(t('caCopied')+' · '+_msgLangLbl(L),'success');
  }catch(_){S._wkPop=false;S._ann={sun:_wkSunOf(_ssDay(s)),k:s.id,lang:L,skip:[]};_annRender();_annWords(L);}
}
// The words of the message's language, not the screen's: this desk may not have fetched them, and the Friday Ride's block fell to English.
function _annWords(g){if(!_langLoaded(g))loadLangPack(g).then(ok=>{if(ok&&S._ann&&S._ann.lang===g)_annRender();},()=>{});}
function _annPick(k){if(S._ann){S._ann.k=k||'';_annRender();}}
function _annLang(g){if(!S._ann||!_msgLangOk(g))return;S._ann.lang=g;_msgLangKeep(g);_annRender();_annWords(g);}
function _annClose(){S._ann=null;closeConfirm();}
// Skip leaves a type with no block out of the week's message, while this pop-up is open; Put back asks for its block again.
function _annSkip(k){const m=S._ann;if(!m||m.k!=='week')return;m.skip=[...new Set([...(m.skip||[]),String(k)])];_annRender();}
function _annUnskip(){const m=S._ann;if(!m)return;m.skip=[];_annRender();}
function _on__annRender_1(event,el){if(event.target===el)_annClose()}
function _annRes(m){const L=_msgLangOk(m.lang)?m.lang:'en';if(m.k==='week')return _annWeek(m.sun,L,m.skip);const s=_sessGet(m.k);return s?_annOne(s,L):{none:true};}
function _annRowLbl(s){const at=_sessAt(s);return`${_dayShort(_ssDow(s))} ${shortDate(_ssDay(s))} · ${_evName(s)}${at?' · '+at:''}`;}
function _annRender(){
  const m=S._ann,host=document.getElementById('confirm-modal');if(!m||!host)return;
  let body;
  if(!m.k){
    body=`<div class="ca-msg-sub">${esc(shortDate(m.sun))} – ${esc(shortDate(_ssPlus(m.sun,6)))}</div>
      <div class="rm-list ann-list"><button type="button" class="rm-opt" data-ann="week" data-on-click="${_on("_annPick",'week')}"><b>${esc(t('annWeek'))}</b><span>${esc(t('annWeekSub'))}</span></button>${_annWeekSess(m.sun).map(s=>`<button type="button" class="rm-opt" data-ann="${esc(s.id)}" data-on-click="${_on("_annPick",s.id)}"><b>${esc(_annRowLbl(s))}</b></button>`).join('')}<button type="button" class="rm-opt" data-ann="pics" data-on-click="${_on("_annPick",'pics')}"><b>${esc(t('annPics'))}</b><span>${esc(t('annPicsSub'))}</span></button></div>`;
  }else if(m.k==='pics'){
    body=`<div class="ca-msg-sub"><b>${esc(t('annPics'))}</b></div>
      <div class="ann-pics">${_annPicList().map(o=>`<div class="ann-pic-cell"><button type="button" class="ann-pic-one" disabled data-pic="${esc(o.id)}" aria-label="${esc(t('vtRcptSave')+': '+o.head)}" data-on-click="${_on('_annPicsSave',o.id)}"><img class="ann-pic" width="${ANN_PIC_W}" height="${ANN_PIC_H}" alt="" hidden></button>${_annPicLinks(o)}</div>`).join('')}</div>
      <div class="ca-actions"><button type="button" class="btn-primary ann-pics-all" disabled data-on-click="${_on('_annPicsAll')}">${esc(t('annPicsAll'))}</button><button type="button" class="btn-secondary ann-back" data-on-click="${_on("_annPick",'')}">${t('regBackBtn')}</button></div>`;
  }else{
    const L=_msgLangOk(m.lang)?m.lang:'en',r=_annRes(m),ss=m.k==='week'?null:_sessGet(m.k),lbl=ss?_annRowLbl(ss):t('annWeek');
    const back=`<button type="button" class="btn-secondary ann-back" data-on-click="${_on("_annPick",'')}">${t('regBackBtn')}</button>`;
    const left=m.k==='week'?(m.skip||[]):[]; // what Skip left out says so, with Put back
    const leftHtml=left.length?`<div class="ann-skipped" role="status"><span>${esc(t('annSkipped').replace('{0}',left.map(_annTypeLbl).join(', ')))}</span><button type="button" class="btn-sm btn-secondary ann-unskip" data-on-click="${_on('_annUnskip')}">${esc(t('annUnskip'))}</button></div>`:'';
    let main;
    if(r.miss){
      const adm=isAdmin();
      const wk=m.k==='week'; // the week's message can go without a type (Skip); a session's own cannot
      main=`<div class="ann-miss" role="status"><p>${esc(t(wk?'annMissWk':'annMissOne').replace('{0}',_msgLangLbl(L)))}</p>
        <ul>${r.miss.map(k=>`<li><b>${esc(_annTypeLbl(k))}</b>${adm||wk?`<span class="ann-miss-acts">${adm?`<button type="button" class="btn-sm btn-secondary ann-write" data-on-click="${_on('_annWrite',k)}">${esc(t('annWrite'))}</button>`:''}${wk?`<button type="button" class="btn-sm btn-secondary ann-skip" data-ann-skip="${esc(k)}" data-on-click="${_on('_annSkip',k)}">${esc(t('annSkip'))}</button>`:''}</span>`:''}</li>`).join('')}</ul>
        ${adm?'':`<p>${esc(t('annAskAdmin'))}</p>`}</div>${leftHtml}<div class="ca-actions">${back}</div>`;
    }else if(!r.txt){
      main=`${leftHtml}<div class="ca-msg-sub">${esc(t('annNoSess'))}</div><div class="ca-actions">${back}</div>`;
    }else{
      // no number on the link, so WhatsApp asks where it goes (a group, as the Saturday ride's messages)
      main=`${leftHtml}<img id="ann-pic" class="ann-pic" width="${ANN_PIC_W}" height="${ANN_PIC_H}" alt="" hidden><button type="button" class="btn-secondary ann-pic-save" disabled data-on-click="${_on("_annPicSave")}">${esc(t('vtRcptSave'))}</button>
      <textarea id="ann-text" class="ca-msg" readonly dir="${_isRtl(L)?'rtl':'ltr'}" aria-label="${esc(lbl)}">${esc(r.txt)}</textarea>
      <div class="ca-actions"><button type="button" class="btn-primary ann-copy" data-on-click="${_on("_annCopy")}">${t('caCopyBtn')}</button>
        <a class="btn-secondary ann-wa" href="${esc('https://wa.me/?text='+encodeURIComponent(r.txt))}" target="_blank" rel="noopener noreferrer">${t('caWaBtn')}</a>${back}</div>`;
    }
    body=`<div class="ca-msg-sub"><b>${esc(lbl)}</b></div>
      ${_msgLangs(L,'ann-lang','_annLang')}
      ${main}`;
  }
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__annRender_1",_EV,_EL)}">
    <div class="modal-box ca-msg-box ann-box" role="dialog" aria-modal="true" aria-labelledby="ann-title">
      <div class="ca-msg-head"><div class="modal-title cmy-m0" id="ann-title">${esc(t('annBtn'))}</div>
        <button type="button" class="ca-x x-close" data-on-click="${_on("_annClose")}" aria-label="${t('closeBtn')}">&times;</button></div>
      ${body}
    </div></div>`;
  if(m.k==='pics')_annPicsShow();else _annPicShow();
}
// ── The picture above the text (the owner, 2026-12-30: "for the announcement images i want them to be headline only and
// make it thin and rectangular as the details will be written as text under them"): the session's name over its drawing, in
// the message's language, 1500 x 500; the week's says "This week" on the brand's green. Drawn from the drawings the booking
// app wears (--art2-*, --kb and --ko by kind in styles.css; they are scoped to the rider's screens, so they are read off the
// sheet's rules), on a canvas; Save picture downloads it, or opens the phone's share sheet.
const ANN_PIC_W=1500,ANN_PIC_H=500;
const ANN_PIC_SAT='Saturday Social Ride';
let _annSkins=null;
function _annSkinMap(){
  if(_annSkins)return _annSkins;
  const art={},kind={};
  for(const sh of document.styleSheets){
    let rs;try{rs=sh.cssRules;}catch(_){continue;}
    for(const r of rs){
      if(!r.style||!r.selectorText)continue;
      if(r.style.getPropertyValue('--art2-wed'))for(const p of r.style)if(p.startsWith('--art2-'))art[p]=r.style.getPropertyValue(p);
      const m=/^body:not\(\.view-staff\) \.ev-([a-z0-9]+)$/.exec(r.selectorText),a=m&&/var\((--art2-[a-z0-9]+)\)/.exec(r.style.getPropertyValue('--k-art'));
      if(a)kind[m[1]]={a:a[1],kb:r.style.getPropertyValue('--kb').trim(),ko:r.style.getPropertyValue('--ko').trim()};
    }
  }
  return _annSkins={art,kind};
}
function _annSkin(k){
  const M=_annSkinMap(),d=M.kind[k],v=d&&M.art[d.a]||'',u=/url\("([^"]+)"\)/.exec(v),g=/linear-gradient\(to bottom,\s*([^,]+),\s*([^)]+\)?)\)/.exec(v);
  return u?{kb:d.kb,ko:d.ko,url:u[1],to:g?g[2].trim():'',tall:!!g}:{kb:'#077A4B',ko:'#FFFFFF',url:'',to:'#0B5D3B',tall:false};
}
function _annPicHead(m,L){
  if(m.k==='week'){const W=(LANG[L]||{}).wkThis||(typeof LANG_STAFF!=='undefined'&&LANG_STAFF[L]&&LANG_STAFF[L].wkThis);return typeof W==='string'?W:LANG.en.wkThis;}
  const s=_sessGet(m.k);if(!s)return'';
  // The picture says Saturday Social Ride (the user, 2026-12-30); the message under it keeps its own opening words.
  if(L!=='ar'&&!s.title&&_annType(s)==='saturday')return ANN_PIC_SAT;
  return String(_annVars(s,L).title||_evName(s)).trim();
}
function _annImgOf(src){return new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('picture'));i.src=src;});}
// Up to three lines at the largest size that fits: never a word cut in two.
function _annPicFit(x,txt,font,w,h){
  const words=txt.split(/\s+/).filter(Boolean);
  for(let z=118;z>=30;z-=4){
    x.font=font(z);const lines=[];let cur='';
    for(const q of words){const n=cur?cur+' '+q:q;if(cur&&x.measureText(n).width>w){lines.push(cur);cur=q;}else cur=n;}
    if(cur)lines.push(cur);
    if(lines.length<=3&&lines.length*z*1.14<=h&&lines.every(l=>x.measureText(l).width<=w)||z===30)return{z,lines:lines.slice(0,4)};
  }
}
// W and H: 1200 x 630 for a link's preview (scripts/share-pictures.mjs), where the drawing stands under the headline's end.
async function _annPicDraw(head,kind,L,W=ANN_PIC_W,H=ANN_PIC_H){
  const rtl=_isRtl(L),K=_annSkin(kind);
  const face=/^(ar|ur)$/.test(L)?"'IBM Plex Sans Arabic'":"'Space Grotesk','Noto Sans Devanagari','Noto Sans Bengali','IBM Plex Sans Arabic'",font=z=>`700 ${z}px ${face},sans-serif`;
  try{await document.fonts.load(font(80),head);}catch(_){}
  const light=/^#f{3,6}$/i.test(K.ko),[pic,logo]=await Promise.all([K.url?_annImgOf(K.url.replace(/^(data:image\/svg\+xml,)%3Csvg /,K.tall?`$1%3Csvg width='4139' height='370' `:`$1%3Csvg width='${W}' height='${H}' `)):null,_annImgOf(light?'/assets/logo-stack-white.svg':'/assets/logo-stack.svg')]);
  const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
  const bg=x.createLinearGradient(0,0,0,H);bg.addColorStop(0,K.kb);bg.addColorStop(1,K.to||K.kb);x.fillStyle=bg;x.fillRect(0,0,W,H);
  if(pic){
    x.save();if(rtl){x.translate(W,0);x.scale(-1,1);}
    if(K.tall){const h=370,w=1208*h/108;x.drawImage(pic,W-w,H-h,w,h);}
    else{x.drawImage(pic,0,0,W,H);const v=x.createLinearGradient(0,0,W*.8,0);v.addColorStop(0,K.kb);v.addColorStop(.6,K.kb+'E0');v.addColorStop(1,K.kb+'00');x.fillStyle=v;x.fillRect(0,0,W,H);}
    x.restore();
  }
  const P=64,lh=140,lw=323*lh/464,tw=pic?W*.52:W-2*P;
  x.drawImage(logo,rtl?W-P-lw:P,36,lw,lh); // the user's own logo: the name in two lines, its green, the TM (2026-12-30)
  const top=36+lh+30,f=_annPicFit(x,head,font,tw,H-top-36),bh=f.lines.length*f.z*1.14;
  x.font=font(f.z);x.fillStyle=K.ko;x.textBaseline='middle';x.textAlign=rtl?'right':'left';try{x.direction=rtl?'rtl':'ltr';}catch(_){}
  let y=top+(H-top-36-bh)/2+f.z*.57;for(const l of f.lines){x.fillText(l,rtl?W-P:P,y);y+=f.z*1.14;}
  return c;
}
// The preview fills in after the pop-up is drawn; one made for a session or a language since left is dropped.
async function _annPicShow(){
  const m=S._ann,el=document.getElementById('ann-pic');if(!m||!m.k||!el)return;
  const L=_msgLangOk(m.lang)?m.lang:'en',key=m.k+'|'+L+'|'+_annPicHead(m,L);
  try{
    if(!m.pic||m.pic.key!==key){const ps=m.k==='week'?null:_sessGet(m.k),c=await _annPicDraw(_annPicHead(m,L),ps?_rideKind(ps):'',L),u=c.toDataURL('image/png');c.width=c.height=0;if(S._ann!==m)return;m.pic={key,url:u,name:_annPicHead(m,L)};}
    const now=document.getElementById('ann-pic');if(!now||S._ann!==m||m.k+'|'+(_msgLangOk(m.lang)?m.lang:'en')+'|'+_annPicHead(m,_msgLangOk(m.lang)?m.lang:'en')!==key)return;
    now.src=m.pic.url;now.alt=m.pic.name;now.hidden=false;const b=document.querySelector('.ann-pic-save');if(b)b.disabled=false;
  }catch(e){try{_logError('announcement picture: '+((e&&e.message)||e),'announce',true);}catch(_){}}
}
async function _annPicSave(){
  const m=S._ann;if(!m||!m.pic)return;
  // not fetch(): the page's CSP takes no data: address there
  await _annFile(new Blob([Uint8Array.from(atob(m.pic.url.split(',')[1]),q=>q.charCodeAt(0))],{type:'image/png'}),'MicroMobility-'+(m.k==='week'?'week-'+m.sun:String(m.k)).replace(/[^A-Za-z0-9-]+/g,'-')+'.png');
}
// A picture opens the phone's share sheet; anything else, and every file on a computer, downloads.
async function _annFile(b,file){
  try{if(b.type==='image/png'&&matchMedia('(pointer:coarse)').matches&&navigator.canShare){const f=new File([b],file,{type:b.type});if(navigator.canShare({files:[f]})){await navigator.share({files:[f]});return;}}}catch(e){if(e&&e.name==='AbortError')return;}
  const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=file;a.rel='noopener';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(u);a.remove();},1500);
}
// ── Headline pictures (the user, 2026-12-30: "create me a fast way to get them from the website"): every kind's picture in
// English and Arabic on one screen of Announcements, with no session needed. A tap saves one; Download all is one .zip.
let _annPics=null; // id -> {b: the PNG, u: its small preview}, kept until the page is left
function _annPicList(){
  const out=[];
  for(const k of ['week',...Object.keys(ANN_NAME.en)])for(const L of ['en','ar']){
    const en=k==='week'?'This week':k==='saturday'?ANN_PIC_SAT:ANN_NAME.en[k],head=k==='week'?_annPicHead({k},L):L==='en'?en:ANN_NAME.ar[k];
    out.push({id:k+'-'+L,L,head,kind:k==='week'?'':/^swim_/.test(k)?'swim':k,file:(L==='ar'?'Arabic/':'English/')+en.replace(/[^A-Za-z0-9 ]+/g,'')+'.png'});
  }
  return out;
}
// The kind's two links in the picture's language, a tap to copy each (2026-12-31): pasted in WhatsApp, either shows this
// headline. The main website has one page for the pool and none for a test ride.
function _annPicUrl(id,web){const [k,L]=id.split('-');return web?SITE_URL+'/experiences/'+SHARE_SLUG[k]+(L==='ar'?'?lang=ar':''):_shareLink(k,L);}
function _annPicLinks(o){
  const k=o.id.split('-')[0];if(!_own(SHARE_SLUG,k))return'';
  const b=(w,lb)=>`<button type="button" class="btn-sm btn-secondary" data-lk="${o.id}${w?'-web':''}" aria-label="${esc(t(lb)+': '+o.head)}" data-on-click="${_on('_annPicCopy',o.id,w)}">${esc(t(lb))}</button>`;
  return`<div class="ann-pic-lk">${b(0,'annLkApp')}${/^swim_|^testride$/.test(k)?'':b(1,'annLkWeb')}</div>`;
}
async function _annPicCopy(id,web){try{await navigator.clipboard.writeText(_annPicUrl(id,web));toast(t('n6rCopied'),'success');}catch(_){toast(_annPicUrl(id,web));}}
async function _annPicsShow(){
  const m=S._ann,P=_annPics||(_annPics={}),on=()=>S._ann===m&&m.k==='pics';let bad=0;
  if(!_langLoaded('ar'))try{await loadLangPack('ar');}catch(_){} // "This week" in Arabic
  for(const o of _annPicList()){
    if(!on())return;
    try{
      if(!P[o.id]){
        const c=await _annPicDraw(o.head,o.kind,o.L),b=await new Promise(ok=>c.toBlob(ok,'image/png')),z=document.createElement('canvas');z.width=600;z.height=200;
        z.getContext('2d').drawImage(c,0,0,600,200);if(b)P[o.id]={b,u:z.toDataURL('image/png')};c.width=c.height=z.width=z.height=0;
      }
      const el=on()&&document.querySelector(`.ann-pic-one[data-pic="${o.id}"]`),img=el&&el.firstElementChild;if(!el)continue;
      if(!P[o.id]){bad++;continue;}
      img.src=P[o.id].u;img.alt=o.head;img.hidden=false;el.disabled=false;
    }catch(e){if(!bad++)try{_logError('headline picture '+o.id+': '+((e&&e.message)||e),'announce',true);}catch(_){}}
  }
  const all=on()&&document.querySelector('.ann-pics-all');if(all)all.disabled=!!bad; // never a file with a picture missing
}
function _annPicsSave(id){const o=_annPicList().find(x=>x.id===id),p=_annPics&&_annPics[id];if(o&&p)_annFile(p.b,'MicroMobility-'+o.file.replace('/','-').replace(/ /g,'-'));}
async function _annPicsAll(){
  const fs=[];for(const o of _annPicList()){const p=_annPics&&_annPics[o.id];if(!p)return;fs.push([o.file,new Uint8Array(await p.b.arrayBuffer())]);}
  _annFile(_annZip(fs),'MicroMobility-headline-pictures.zip');
}
// A stored (uncompressed) zip, as the ID badges' one: each staff section loads alone, so it cannot borrow Team's.
function _annZip(files){
  const enc=new TextEncoder(),tb=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;tb[n]=c>>>0;}
  const le=f=>{const u=new Uint8Array(f.reduce((a,x)=>a+x[1],0)),v=new DataView(u.buffer);let o=0;for(const[x,z]of f){if(z===4)v.setUint32(o,x,true);else v.setUint16(o,x,true);o+=z;}return u;};
  const out=[],cd=[];let off=0,cds=0;
  for(const[nm,b]of files){
    const n=enc.encode(nm);let c=-1;for(const x of b)c=tb[(c^x)&255]^(c>>>8);c=(c^-1)>>>0;
    const lh=le([[0x04034b50,4],[20,2],[0,2],[0,2],[0,2],[33,2],[c,4],[b.length,4],[b.length,4],[n.length,2],[0,2]]);
    const ch=le([[0x02014b50,4],[20,2],[20,2],[0,2],[0,2],[0,2],[33,2],[c,4],[b.length,4],[b.length,4],[n.length,2],[0,2],[0,2],[0,2],[0,2],[0,4],[off,4]]);
    out.push(lh,n,b);cd.push(ch,n);off+=lh.length+n.length+b.length;cds+=ch.length+n.length;
  }
  return new Blob([...out,...cd,le([[0x06054b50,4],[0,2],[0,2],[files.length,2],[files.length,2],[cds,4],[off,4],[0,2]])],{type:'application/zip'});
}
async function _annCopy(){
  const m=S._ann,r=m&&m.k?_annRes(m):null;if(!r||!r.txt)return;
  try{await navigator.clipboard.writeText(r.txt);toast(t('caCopied'),'success');}
  catch(_e){const el=document.getElementById('ann-text');if(el){el.focus();el.select();try{if(document.execCommand('copy'))toast(t('caCopied'),'success');}catch(_){}}}
}
// An admin writes the missing text in the templates editor; closing it (saved or not) comes back to this announcement.
function _annWrite(k){
  const m=S._ann;if(!m||!m.k||!isAdmin())return;
  if(!_tplDef((m.k==='week'?'wk_':'ann_')+k))return; // a kind with no row in the editor: nothing would open, and the pop-up was left dead
  const keep={...m};S._ann=null;
  S._afterConfirm=()=>{if(S._ann||S._tplEd)return;S._ann=keep;_annRender();};
  _tplOpen((m.k==='week'?'wk_':'ann_')+k);
}

// ── Invite to a session (the user, 2026-11-19: "add a feature to include an invite button to any booking to invite its
// customer and on all accounts include an invite button to invite to any current or future session, include a ready
// message to any session he is invited to") ──────────────────────────────────────────────────────────────────────────
// Invite is a tile on every booking's ⋯ menu (Account group, whatever the booking's status) and a button in sight on every
// account window. Both open this centred pop-up: the sessions running now or still to come (_sessEnded false; not deleted,
// called off or a draft; a ride staff approve for admins only, as the week and Ctrl K show them), in day and start order,
// with a find box. A pick shows the ready message - ann_invite, which admins rewrite in Settings > Message templates >
// Announcements - in English or Arabic (the switch the announcements share, cq_rm_lang), with Copy, WhatsApp to the
// rider's own number (the account's WhatsApp, else the booking's mobile) and Back. The WhatsApp tap writes its line to the
// log (_waTap reads data-wa-t/c/b) and a Copy writes one of its own, both of kind whatsapp, so the account's Messages sent
// shows them.
// The invite books the rider too (the user, 2026-11-20: "whenever an account is invited to a session especially saturday
// social ride make sure to add him to the session not only show the inviation message, give me more details to anc steps to
// add in the invitation message"). A session the account holds no place on, of a kind staff add riders to (_noAddRider: not
// a circuit night, Petromin or the blood donation, where riders book themselves), opens the add step first: Final list or
// Waiting on a ride staff approve, the ride group on the Saturday ride, the distance on Run for Her, the own-bike box where
// owners ride; Add to the session books the account as the Add rider dialog does (_commBook: one place per account, its bike
// type, its on-the-house terms) and then shows the message, which says where the place stands and what to do next. With no
// account (none on the booking, none on its mobile, _linkCustomer), and on those three kinds, the row says Message only and
// the message asks them to book. One they hold a place on says Booked and opens its message at once, so a message closed
// unsent is never lost; one closed to their gender (_sgNo) is greyed with the reason.
const IVT_LIVE=['waiting','waitlist','active','done'];
const IVT_EV=['testride','blood','workshop','snd96','event','runher','vlap','arena','petromin']; // kinds with a card of their own (_evMatch)
// The invitation's own sentences and words, in the message's language (not UI: the rider reads them). The desk holds the
// app's Arabic words only when it runs in Arabic, so the bike types and groups the message names are here too.
const IVT_MSG={
  en:{saved:'We have saved you a place.',pending:'We have saved you a place, and we will confirm it before the day.',
    wl:'You are on the waitlist, and we will let you know as soon as a place opens.',book:'Book your place at the link below.',
    next:'*What to do next*',signin:'Open the booking link and sign in to your MicroMobility account. Your booking is in “Bookings”.',
    waiver:'Accept the session’s waiver when the app asks for it.',bookit:'Open the booking link and book your place.',
    arrive:'Arrive by {0} and show your QR code at check-in.',arrive0:'Show your QR code at check-in.',
    cancel:'Can’t make it? Cancel from “Bookings” so someone else can take your place.',
    tell:'Can’t make it? Reply to this message so someone else can take your place.',
    own:'Your own bike',size:'size {0}',km:'{0} km',helmet:'*Helmet comes free with every bike*',
    ty:{Road:'Road',Hybrid:'Hybrid',Mountain:'Mountain',Kids:'Kids',Gravel:'Gravel','Road Carbon':'Road Carbon'},
    rg:{beg:'Beginners’ group',int:'Intermediates’ group'}},
  ar:{saved:'حجزنا لك مكانًا.',pending:'حجزنا لك مكانًا، وسنؤكده لك قبل الموعد.',
    wl:'اسمك في قائمة الانتظار، وسنخبرك فور توفّر مكان.',book:'حجز مكانك من الرابط أدناه.',
    next:'*الخطوات التالية*',signin:'فتح رابط الحجز وتسجيل الدخول إلى حسابك في مايكروموبيليتي. حجزك في «الحجوزات».',
    waiver:'الموافقة على إقرار الجلسة عندما يطلبه التطبيق.',bookit:'فتح رابط الحجز وحجز مكانك.',
    arrive:'الحضور بحلول {0} وإظهار رمز QR عند تسجيل الحضور.',arrive0:'إظهار رمز QR عند تسجيل الحضور.',
    cancel:'عند تعذّر الحضور، يُرجى إلغاء حجزك من «الحجوزات» ليحصل غيرك على مكانك.',
    tell:'عند تعذّر الحضور، يُرجى الرد على هذه الرسالة ليحصل غيرك على مكانك.',
    own:'دراجتك الخاصة',size:'مقاس {0}',km:'{0} كم',helmet:'*الخوذة مجانية مع كل دراجة*',
    ty:{Road:'طريق',Hybrid:'هجين',Mountain:'جبلي',Kids:'أطفال',Gravel:'حصى','Road Carbon':'طريق (كربون)'},
    rg:{beg:'مجموعة المبتدئين',int:'مجموعة المتوسطين'}},
  ...IVT_MSG9,
};
function _ivtOpen(cid,bid){
  const e=bid?_qGet(bid):null;let c=cid?_custById(cid):null;if(!e&&!c)return;
  if(!c&&e&&e.customerId)c=_custById(e.customerId)||null;
  if(!c&&e&&!e.customerId)c=_linkCustomer(e.name,e.phone,e.email)||null; // a booking typed without one: the account on its mobile, as a walk-in is linked
  S._ivt={cid:c?String(c.id):e&&e.customerId?String(e.customerId):'',bid:e?String(e.id):'',k:'',q:'',lang:_msgRiderLang(c?c.id:e&&e.customerId),add:false,bk:'',row:null,dest:'list',rg:null,km:null,own:false};
  _tplLoad().then(()=>{if(S._ivt)_ivtRender();});_ivtRender();
}
// The rider's name and WhatsApp digits: the account's, else the booking's (a walk-in typed without an account).
function _ivtWho(m){const c=m.cid?_custById(m.cid):null,e=m.bid?_qGet(m.bid):null;return{name:String((c&&c.name)||(e&&e.name)||'').trim(),ph:_waDigits((c&&_waNum(c))||(e&&e.phone)||'')};}
function _ivtSess(){
  const adm=isAdmin();
  return(S.sessions||[]).filter(s=>s&&s.status!=='deleted'&&!s.cancelled_at&&!s.draft&&!_sessEnded(s)&&(adm||!_apprSessIds.has(s.id)))
    .sort((a,b)=>_ssDay(a).localeCompare(_ssDay(b))||_soStart(a).localeCompare(_soStart(b))||String(a.id).localeCompare(String(b.id)));
}
// The place the rider holds on it, if any: the booking itself, the account's bookings, or (no account) the same mobile.
function _ivtRow(m,s,ph){return(_qBySession().get(s.id)||[]).find(x=>IVT_LIVE.includes(x.status)&&(String(x.id)===m.bid||(m.cid?String(x.customerId||'')===m.cid:!!ph&&_waDigits(x.phone)===ph)))||null;}
// Can the invite book them there: an account, on a kind staff add riders to.
function _ivtCanBook(m,s){return!!m.cid&&!!_custById(m.cid)&&!_noAddRider(s);}
function _ivtListHtml(m){
  const ph=_ivtWho(m).ph,c=m.cid?_custById(m.cid):null,q=String(m.q||'').trim().toLowerCase(),all=_ivtSess().filter(s=>(!_isFri(s)||(!!c&&_hasTagNow(c.id,TAG_FRIDAY)))&&(!s.required_tag_id||(!!c&&_hasTagNow(c.id,s.required_tag_id)))); // the Friday Ride only to a holder of its tag (2026-12-06)
  const rows=q?all.filter(s=>_sxHit([_annRowLbl(s),s.title_ar,s.location],q)):all;
  if(!rows.length)return`<div class="am-meta ivt-none">${esc(t(all.length?'wkNone':'ivtNone'))}</div>`;
  return rows.map(s=>{
    const bk=!!_ivtRow(m,s,ph),sg=!bk&&_sgNo(s,c);
    const sub=[bk?t('ivtBooked'):sg?_sgErr(s):_ivtCanBook(m,s)?'':t('ivtMsgOnly'),s.status==='closed'?t('ivtClosed'):''].filter(Boolean).join(' · ');
    return`<button type="button" class="rm-opt ivt-opt${bk?' ivt-has':''}" data-ivt="${esc(s.id)}"${sg?' disabled':''} data-on-click="${_on('_ivtPick',s.id)}"><b>${esc(_annRowLbl(s))}</b>${sub?`<span>${esc(sub)}</span>`:''}</button>`;
  }).join('');
}
function _ivtFind(v){const m=S._ivt;if(!m)return;m.q=String(v||'');_debRender('ivtq',()=>{const l=document.getElementById('ivt-list');if(l&&S._ivt===m)l.innerHTML=_ivtListHtml(m);});}
// A pick: its message when they hold a place there (or the invite cannot book them), else the add step.
function _ivtPick(k){
  const m=S._ivt;if(!m)return;
  m.k=k||'';m.add=false;m.bk='';m.row=null;
  const s=m.k?_sessGet(m.k):null,c=m.cid?_custById(m.cid):null;
  if(s){
    if(_sgNo(s,c)){m.k='';_ivtRender();return;} // closed to their gender: the row is greyed, never picked
    const r=_ivtRow(m,s,_ivtWho(m).ph);
    if(r)m.bk=String(r.id);
    else if(_ivtCanBook(m,s)){m.add=true;m.dest='list';m.rg=null;m.km=null;m.own=!!c&&c.type_preference==='Own'&&_needsBike(s)&&_ownOffered(s);}
  }
  _ivtRender();
}
function _ivtDest(d){const m=S._ivt;if(!m)return;m.dest=d==='waiting'?'waiting':'list';_ivtRender();}
function _ivtRg(g){const m=S._ivt;if(!m)return;m.rg=_rgOk(g)?g:null;_ivtRender();}
function _ivtKm(k){const m=S._ivt;if(!m)return;m.km=_runKmOk(k)?Number(k):null;_ivtRender();}
function _ivtOwn(v){const m=S._ivt;if(m)m.own=!!v;}
function _ivtLang(g){const m=S._ivt;if(!m||!_msgLangOk(g))return;m.lang=g;_msgLangKeep(g);_ivtRender();}
function _ivtClose(){S._ivt=null;closeConfirm();}
function _on__ivtRender_1(event,el){if(event.target===el)_ivtClose()}
// The add step's fields, as the Add rider dialog asks them; Add waits for a group or a distance where one is needed.
function _ivtAddHtml(m,s){
  const rh=_rideKind(s)==='runher',ownOk=_needsBike(s)&&_ownOffered(s);
  const ok=!(_hasRideGroups(s)&&!_rgFor(s,m.rg))&&!(rh&&!_runKmOk(m.km));
  return(_isApprovalRide(s)?`<div class="form-group ivt-dest"><label>${t('commAddDestLbl')}</label><div class="ivt-row">${[['list','commAddDestList'],['waiting','statusWaiting']].map(([d,l])=>`<button type="button" class="toggle-btn${m.dest===d?' active':''}" aria-pressed="${m.dest===d}" data-ivt-dest="${d}" data-on-click="${_on('_ivtDest',d)}">${t(l)}</button>`).join('')}</div></div>`:'')
    +(_hasRideGroups(s)?_rgField(m.rg,'_ivtRg',s):'')
    +(rh?_runKmField(m.km,'_ivtKm'):'')
    +(ownOk?`<label class="ivt-own"><input type="checkbox"${m.own?' checked':''} data-on-change="${_on('_ivtOwn',_P('checked'))}">${t('commAddOwnBike')}</label>`:'')
    +`<div class="ca-actions"><button type="button" class="btn-primary ivt-add"${ok?'':' disabled'} data-on-click="${_on('_ivtAdd')}">${t('ivtAdd')}</button>
        <button type="button" class="btn-secondary ivt-back" data-on-click="${_on('_ivtPick','')}">${t('regBackBtn')}</button></div>`;
}
function _ivtAdd(){return _busyRun('ivtAdd',_ivtAddGo);}
async function _ivtAddGo(){
  const m=S._ivt,s=m&&m.add?_sessDisp(m.k):null,c=m&&m.cid?_custById(m.cid):null;if(!s||!c||!_ivtCanBook(m,s))return;
  const rh=_rideKind(s)==='runher';
  if(_hasRideGroups(s)&&!_rgFor(s,m.rg)){toast(t('errPickGroup'),'error');return;}
  if(rh&&!_runKmOk(m.km)){toast(t('errRunKm'),'error');return;}
  if(rh&&_runUnder18(c,s)){toast(t('runAgeTitle')+': '+(c.name||''),'error');return;} // 18 and over on the day, as Add rider
  if(_sgRefuse(s,[c]))return;
  const pending=_isApprovalRide(s)&&m.dest==='waiting',own=m.own&&_needsBike(s)&&_ownOffered(s);
  const who={id:c.id,name:c.name||'',email:c.email||'',phone:c.phone||'',height:c.height||null,type_preference:c.type_preference||'Any'};
  const b=await _commBook(s,[who],{pending,own,rideGroup:m.rg,runKm:m.km});
  if(S._ivt!==m)return; // closed meanwhile
  if(b.dup)toast(t('commAddDup'),'warning'); // on it already, from another device: its message
  else{
    // refused, or a full type's question answered Pick another (it closed this pop-up): the add step again
    if(!b.entries.length||_writeErr(b.res,'add rider')){_ivtRender();return;}
    logAction(_lgw(()=>t('commAddBtn')+': '+who.name+' ('+(pending?t('statusWaiting'):t('commAddDestList'))+' · '+_annRowLbl(s)+')'));
    toast(t('commAddedToast').replace('{0}',who.name)+_capWlSay(b.entries));
    m.bk=String(b.entries[0].id);m.row=b.entries[0]; // what was booked, until the reload brings the row
  }
  m.add=false;
  await loadDataLight();
  if(S._ivt!==m)return;
  renderStaffQueue();
  const r=_ivtRow(m,s,_ivtWho(m).ph);if(r)m.bk=String(r.id);else if(!m.bk)m.bk='?'; // booked, though this device does not hold the row
  _ivtRender();
}
// The session in the booking app: its own card's flow, opened on that date.
function _ivtLink(s){const k=_rideKind(s),ev=IVT_EV.includes(k)?k:_isCommunity(s)?'community':'jcc';return CA_SITE+'/?ev='+ev+'&session='+encodeURIComponent(s.id)+(ev==='community'?'&kind='+k:'');}
// The announcements' fill-ins, with the window as time only for a session that does not gather (one that does has its meet up
// and start lines instead, and no bikes-from line: the Saturday ride's would repeat the meet up), the first name, and the
// place's own: where it stands, the bike (type and size, or their own), the group and its distance, Run for Her's distance,
// the booking number (as the rider's ticket has it: not on a ride staff approve until its list is published, _satNumOk; never a waitlist's),
// the numbered steps and the helmet line where a bike comes. A booked account's link opens its Bookings (?tab=bookings);
// anyone else's opens the session. The booking link stays the first link (_bkFirst).
function _ivtText(m,s,L){
  const v=_annVars(s,L),g=_gathersTime(s),M=IVT_MSG[L]||IVT_MSG.en,first=_ivtWho(m).name.split(/\s+/)[0]||'';
  const booked=!!m.bk,r=booked?(_qGet(m.bk)||(m.row&&String(m.row.id)===m.bk?m.row:null)):null,acct=!!m.cid,wl=!!r&&r.status==='waitlist';
  const at=g?v.meet_time:(v.bikes_from||v.start_time),arrive=at?M.arrive.replace('{0}',at):M.arrive0;
  const steps=!booked?[M.bookit,arrive]:acct?(wl?[M.signin,M.waiver,M.cancel]:[M.signin,M.waiver,arrive,M.cancel]):wl?[M.tell]:[arrive,M.tell];
  const ty=r&&_needsBike(s)?String(r.typePreference||''):'';
  const bike=ty==='Own'?M.own:_own(M.ty,ty)?M.ty[ty]+(r.size?', '+M.size.replace('{0}',r.size):''):'';
  const rg=r&&_hasRideGroups(s)&&_rgFor(s,r.rideGroup)?r.rideGroup:'';
  return _bkFirst(_tplFill(_annSrc('ann_invite',L)||'',{...v,first_name:first,time:g?'':v.time,start_time:g?v.start_time:'',bikes_from:g?'':v.bikes_from,
    status:!booked?M.book:wl?M.wl:r&&r.approval==='pending'?M.pending:M.saved,bike,
    group:rg?M.rg[rg]+' ('+M.km.replace('{0}',String(_rgKm(s,rg)))+')':'',
    distance:r&&_rideKind(s)==='runher'&&_runKmOk(r.runKm)?M.km.replace('{0}',String(r.runKm)):'',
    booking_no:r&&!wl&&r.queueNum&&(!_isApprovalRide(s)||_satNumOk(s,[r]))?'#'+r.queueNum:'', // as the rider's ticket shows it
    booking_link:booked&&acct?CA_SITE+'/?tab=bookings':_ivtLink(s),
    steps:[M.next,...steps.map((x,i)=>`${i+1}. ${x}`)].join('\n'),helmet:_needsBike(s)?M.helmet:''}));
}
function _ivtRender(){
  const m=S._ivt,host=document.getElementById('confirm-modal');if(!m||!host)return;
  const who=_ivtWho(m),s=m.k?_sessGet(m.k):null;
  let body;
  if(!s){
    m.k='';m.add=false;m.bk='';m.row=null;
    body=`<div class="ca-msg-sub">${esc(t('ivtPick'))}</div>
      <input type="search" id="ivt-q" class="ivt-q" autocomplete="off" aria-label="${esc(t('ivtFind'))}" placeholder="${esc(t('ivtFind'))}" value="${esc(m.q)}" data-on-input="${_on('_ivtFind',_P('value'))}">
      <div class="rm-list ivt-list" id="ivt-list">${_ivtListHtml(m)}</div>`;
  }else if(m.add){
    body=`<div class="ca-msg-sub"><b>${esc(_annRowLbl(s))}</b></div>
      <div class="ivt-add-step">${_ivtAddHtml(m,s)}</div>`;
  }else{
    const L=_msgLangOk(m.lang)?m.lang:'en',txt=_ivtText(m,s,L);
    body=`<div class="ca-msg-sub"><b>${esc(_annRowLbl(s))}</b></div>
      ${_msgLangs(L,'ivt-lang','_ivtLang')}
      <textarea id="ivt-text" class="ca-msg" readonly dir="${_isRtl(L)?'rtl':'ltr'}" aria-label="${esc(t('ivtTpl'))}">${esc(txt)}</textarea>
      <div class="ca-actions"><button type="button" class="btn-primary ivt-copy" data-on-click="${_on('_ivtCopy')}">${t('caCopyBtn')}</button>
        <a class="btn-secondary ivt-wa" href="${esc('https://wa.me/'+who.ph+'?text='+encodeURIComponent(txt))}" target="_blank" rel="noopener noreferrer" data-wa-t="ann_invite"${m.cid?` data-wa-c="${esc(m.cid)}"`:''}${m.bid?` data-wa-b="${esc(m.bid)}"`:''}>${t('caWaBtn')}</a>
        <button type="button" class="btn-secondary ivt-back" data-on-click="${_on('_ivtPick','')}">${t('regBackBtn')}</button></div>`;
  }
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__ivtRender_1',_EV,_EL)}">
    <div class="modal-box ca-msg-box ivt-box" role="dialog" aria-modal="true" aria-labelledby="ivt-title">
      <div class="ca-msg-head"><div class="modal-title cmy-m0" id="ivt-title">${esc(who.name?t('ivtTitle').replace('{0}',who.name):t('ivtBtn'))}</div>
        <button type="button" class="ca-x x-close" data-on-click="${_on('_ivtClose')}" aria-label="${t('closeBtn')}">&times;</button></div>
      ${body}
    </div></div>`;
}
async function _ivtCopy(){
  const m=S._ivt,s=m&&m.k?_sessGet(m.k):null;if(!s)return;
  const txt=_ivtText(m,s,_msgLangOk(m.lang)?m.lang:'en'),who=_ivtWho(m);
  let ok=false;
  try{await navigator.clipboard.writeText(txt);ok=true;}
  catch(_e){const el=document.getElementById('ivt-text');if(el){el.focus();el.select();try{ok=!!document.execCommand('copy');}catch(_){}}}
  if(!ok)return;
  toast(t('caCopied'),'success');
  logAction(_lgw(()=>t('ivtLog').replace('{0}',who.name||(who.ph?'+'+who.ph:'')).replace('{1}',_annRowLbl(s))),m.bid?{k:'whatsapp',e:'booking',id:m.bid}:m.cid?{k:'whatsapp',e:'account',id:m.cid}:{k:'whatsapp'});
}

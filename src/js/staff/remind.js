// ── Ride reminders and the waitlist's offers (2026-10-09, R7): staff part 'remind' ─────────────────────
// No WhatsApp Business API and no e-mail: staff send each message from a wa.me link, one chat at a time,
// with the Next / Skip / Stop run of the segment messages (_segPaint's seg-prog). What went out is kept on
// the booking (queue_entries.reminded_at / reminded_kind, 20261009225000), so a second phone sees it and
// the bell stops asking. Every message is a template (Settings > Message templates): remind_24h, remind_2h
// and wl_offer, built in here in all ten languages and sent in the rider's language (the account's
// nationality chooses it; staff change it per rider in the sheet).
const REM_MSG={
  en:{moved:"Hi {first_name},\nGood news from MicroMobility: a place has opened and it is yours: {ride}, {date} at {time}. See you there!\n\nCan't come? Please cancel in Bookings so the next person on the waitlist gets it:\n{cancel_link}",
    r24:"Hi {first_name},\nThis is MicroMobility with a reminder: your ride {ride} is on {date} at {time}. See you there!\n\nCan't come? Please cancel in Bookings so a rider on the waitlist gets your place:\n{cancel_link}",
    r2:"Hi {first_name},\nYour MicroMobility ride {ride} starts today at {time}. See you soon!\n\nCan't come? Please cancel in Bookings so someone else can ride:\n{cancel_link}",
    offer:"Hi {first_name},\nGood news from MicroMobility: a place has opened on {ride}, {date} at {time}.\n\nIt is yours if you claim it within {minutes} minutes:\n{claim_link}\n\nAfter that it goes to the next rider on the waitlist."},
  ar:{moved:"مرحبًا {first_name}،\nخبر سار من مايكروموبيليتي: أصبح لك مكان في {ride}، {date} الساعة {time}. نراك هناك!\n\nعند تعذّر الحضور، يُرجى الإلغاء من الحجوزات ليحصل عليه التالي في قائمة الانتظار:\n{cancel_link}",
    r24:"مرحباً {first_name}،\nتذكير من مايكروموبيليتي: جولتك {ride} يوم {date} الساعة {time}. نراك هناك!\n\nعند تعذّر الحضور، يُرجى إلغاء الحجز من «الحجوزات» ليحصل أحد المنتظرين على مكانك:\n{cancel_link}",
    r2:"مرحباً {first_name}،\nجولتك مع مايكروموبيليتي {ride} تبدأ اليوم الساعة {time}. نراك قريباً!\n\nعند تعذّر الحضور، يُرجى إلغاء الحجز من «الحجوزات» ليتمكن غيرك من الركوب:\n{cancel_link}",
    offer:"مرحباً {first_name}،\nخبر سار من مايكروموبيليتي: توفّر مكان في {ride}، يوم {date} الساعة {time}.\n\nالمكان لك عند تأكيده خلال {minutes} دقيقة:\n{claim_link}\n\nبعد ذلك ينتقل المكان إلى التالي في قائمة الانتظار."},
  fr:{moved:"Bonjour {first_name},\nBonne nouvelle de MicroMobility : une place s'est libérée et elle est à vous : {ride}, {date} à {time}. À bientôt !\n\nVous ne pouvez pas venir ? Merci d'annuler dans Réservations pour que la personne suivante sur la liste d'attente en profite :\n{cancel_link}",
    r24:"Bonjour {first_name},\nUn petit rappel de MicroMobility : votre sortie {ride} a lieu le {date} à {time}. À bientôt !\n\nVous ne pouvez pas venir ? Annulez dans Réservations pour qu'une personne en liste d'attente prenne votre place :\n{cancel_link}",
    r2:"Bonjour {first_name},\nVotre sortie MicroMobility {ride} commence aujourd'hui à {time}. À tout à l'heure !\n\nVous ne pouvez pas venir ? Annulez dans Réservations pour qu'une autre personne puisse rouler :\n{cancel_link}",
    offer:"Bonjour {first_name},\nBonne nouvelle de MicroMobility : une place s'est libérée pour {ride}, le {date} à {time}.\n\nElle est à vous si vous la confirmez dans les {minutes} minutes :\n{claim_link}\n\nEnsuite, elle passe à la personne suivante sur la liste d'attente."},
  es:{moved:"Hola {first_name},\nBuenas noticias de MicroMobility: se ha liberado una plaza y es tuya: {ride}, {date} a las {time}. ¡Nos vemos allí!\n\n¿No puedes venir? Cancela en Reservas para que la siguiente persona en la lista de espera la reciba:\n{cancel_link}",
    r24:"Hola {first_name}:\nTe recordamos desde MicroMobility que tu salida {ride} es el {date} a las {time}. ¡Nos vemos allí!\n\n¿No puedes venir? Cancela en Reservas para que alguien de la lista de espera ocupe tu plaza:\n{cancel_link}",
    r2:"Hola {first_name}:\nTu salida de MicroMobility {ride} empieza hoy a las {time}. ¡Hasta pronto!\n\n¿No puedes venir? Cancela en Reservas para que otra persona pueda montar:\n{cancel_link}",
    offer:"Hola {first_name}:\nBuenas noticias de MicroMobility: se ha liberado una plaza en {ride}, el {date} a las {time}.\n\nEs tuya si la confirmas en los próximos {minutes} minutos:\n{claim_link}\n\nDespués pasará a la siguiente persona de la lista de espera."},
  pt:{moved:"Olá {first_name},\nBoas notícias da MicroMobility: abriu-se um lugar e é seu: {ride}, {date} às {time}. Até lá!\n\nNão pode vir? Cancele em Reservas para que a pessoa seguinte na lista de espera fique com ele:\n{cancel_link}",
    r24:"Olá {first_name},\nUm lembrete da MicroMobility: o seu passeio {ride} é em {date} às {time}. Até lá!\n\nNão pode vir? Cancele em Reservas para que alguém da lista de espera fique com a sua vaga:\n{cancel_link}",
    r2:"Olá {first_name},\nO seu passeio MicroMobility {ride} começa hoje às {time}. Até já!\n\nNão pode vir? Cancele em Reservas para que outra pessoa possa pedalar:\n{cancel_link}",
    offer:"Olá {first_name},\nBoa notícia da MicroMobility: abriu uma vaga em {ride}, em {date} às {time}.\n\nA vaga é sua se a confirmar nos próximos {minutes} minutos:\n{claim_link}\n\nDepois disso, passa para a próxima pessoa da lista de espera."},
  ur:{moved:"سلام {first_name}،\nمائیکرو موبیلٹی کی طرف سے خوشخبری: ایک جگہ خالی ہوئی ہے اور اب وہ آپ کی ہے: {ride}، {date} کو {time} بجے۔ وہاں ملاقات ہوگی!\n\nنہیں آ سکتے؟ براہِ کرم بکنگز میں منسوخ کریں تاکہ انتظار کی فہرست میں اگلے شخص کو یہ مل جائے:\n{cancel_link}",
    r24:"السلام علیکم {first_name}،\nمائیکرو موبیلیٹی کی طرف سے یاد دہانی: آپ کی رائیڈ {ride} {date} کو {time} بجے ہے۔ وہاں ملاقات ہوگی!\n\nنہیں آ سکتے؟ براہ کرم بکنگز میں جا کر منسوخ کریں تاکہ انتظار کی فہرست میں موجود کسی رائیڈر کو آپ کی جگہ مل سکے:\n{cancel_link}",
    r2:"السلام علیکم {first_name}،\nآپ کی مائیکرو موبیلیٹی رائیڈ {ride} آج {time} بجے شروع ہو رہی ہے۔ جلد ملاقات ہوگی!\n\nنہیں آ سکتے؟ براہ کرم بکنگز میں جا کر منسوخ کریں تاکہ کوئی اور رائیڈ کر سکے:\n{cancel_link}",
    offer:"السلام علیکم {first_name}،\nمائیکرو موبیلیٹی کی طرف سے خوشخبری: {ride} میں ایک جگہ خالی ہوئی ہے، {date} کو {time} بجے۔\n\nاگر آپ {minutes} منٹ کے اندر تصدیق کر دیں تو یہ جگہ آپ کی ہے:\n{claim_link}\n\nاس کے بعد یہ انتظار کی فہرست میں اگلے رائیڈر کو مل جائے گی۔"},
  hi:{moved:"नमस्ते {first_name},\nमाइक्रोमोबिलिटी की ओर से अच्छी खबर: एक जगह खाली हुई है और अब वह आपकी है: {ride}, {date} को {time} बजे। वहाँ मिलते हैं!\n\nनहीं आ सकते? कृपया बुकिंग में रद्द करें ताकि प्रतीक्षा सूची के अगले व्यक्ति को यह मिल जाए:\n{cancel_link}",
    r24:"नमस्ते {first_name},\nमाइक्रोमोबिलिटी की ओर से याद दिलाना: आपकी राइड {ride} {date} को {time} बजे है। वहीं मिलते हैं!\n\nनहीं आ सकते? कृपया बुकिंग में जाकर रद्द करें, ताकि प्रतीक्षा सूची के किसी राइडर को आपकी जगह मिल सके:\n{cancel_link}",
    r2:"नमस्ते {first_name},\nआपकी माइक्रोमोबिलिटी राइड {ride} आज {time} बजे शुरू हो रही है। जल्द मिलते हैं!\n\nनहीं आ सकते? कृपया बुकिंग में जाकर रद्द करें, ताकि कोई और राइड कर सके:\n{cancel_link}",
    offer:"नमस्ते {first_name},\nमाइक्रोमोबिलिटी से खुशखबरी: {ride} में एक जगह खाली हुई है, {date} को {time} बजे।\n\nअगर आप {minutes} मिनट के अंदर इसे पक्का कर लें, तो यह जगह आपकी है:\n{claim_link}\n\nउसके बाद यह प्रतीक्षा सूची के अगले राइडर को मिल जाएगी।"},
  tl:{moved:"Hi {first_name},\nMagandang balita mula sa MicroMobility: may nabakanteng puwesto at sa iyo na ito: {ride}, {date} nang {time}. Kita-kits doon!\n\nHindi makakarating? Pakikansela sa Bookings para makuha ito ng susunod sa waitlist:\n{cancel_link}",
    r24:"Hi {first_name},\nPaalala mula sa MicroMobility: ang ride mo na {ride} ay sa {date} nang {time}. Kita tayo roon!\n\nHindi makakapunta? Pakikansela sa Mga Booking para mapunta ang puwesto mo sa nasa waitlist:\n{cancel_link}",
    r2:"Hi {first_name},\nMagsisimula ngayong araw nang {time} ang MicroMobility ride mo na {ride}. Kita tayo mamaya!\n\nHindi makakapunta? Pakikansela sa Mga Booking para may ibang makasakay:\n{cancel_link}",
    offer:"Hi {first_name},\nMagandang balita mula sa MicroMobility: may nabakanteng puwesto sa {ride}, sa {date} nang {time}.\n\nSa iyo ito kung kukunin mo sa loob ng {minutes} minuto:\n{claim_link}\n\nPagkatapos noon, mapupunta ito sa susunod sa waitlist."},
  ne:{moved:"नमस्ते {first_name},\nमाइक्रोमोबिलिटीबाट खुसीको खबर: एउटा ठाउँ खाली भएको छ र अब त्यो तपाईंको हो: {ride}, {date} मा {time} बजे। त्यहाँ भेटौँला!\n\nआउन सक्नुहुन्न? कृपया बुकिङमा रद्द गर्नुहोस्, ताकि प्रतीक्षा सूचीको अर्को व्यक्तिले यो पाऊन्:\n{cancel_link}",
    r24:"नमस्ते {first_name},\nमाइक्रोमोबिलिटीबाट सम्झना: तपाईंको राइड {ride} {date} मा {time} बजे छ। त्यहीँ भेटौँला!\n\nआउन सक्नुहुन्न? कृपया बुकिङमा गएर रद्द गर्नुहोस्, ताकि प्रतीक्षा सूचीमा रहेका कसैले तपाईंको ठाउँ पाउन्:\n{cancel_link}",
    r2:"नमस्ते {first_name},\nतपाईंको माइक्रोमोबिलिटी राइड {ride} आज {time} बजे सुरु हुँदैछ। छिट्टै भेटौँला!\n\nआउन सक्नुहुन्न? कृपया बुकिङमा गएर रद्द गर्नुहोस्, ताकि अरू कसैले राइड गर्न पाउन्:\n{cancel_link}",
    offer:"नमस्ते {first_name},\nमाइक्रोमोबिलिटीबाट खुसीको खबर: {ride} मा एउटा ठाउँ खाली भएको छ, {date} मा {time} बजे।\n\n{minutes} मिनेटभित्र पक्का गर्नुभयो भने यो ठाउँ तपाईंको हो:\n{claim_link}\n\nत्यसपछि यो प्रतीक्षा सूचीको अर्को राइडरलाई जान्छ।"},
  bn:{moved:"নমস্কার {first_name},\nমাইক্রোমোবিলিটির পক্ষ থেকে সুখবর: একটি জায়গা খালি হয়েছে এবং সেটি এখন আপনার: {ride}, {date} তারিখে {time}-এ। সেখানে দেখা হবে!\n\nআসতে পারবেন না? দয়া করে বুকিং থেকে বাতিল করুন, যাতে অপেক্ষমাণ তালিকার পরের জন এটি পান:\n{cancel_link}",
    r24:"নমস্কার {first_name},\nমাইক্রোমোবিলিটির পক্ষ থেকে মনে করিয়ে দিচ্ছি: আপনার রাইড {ride} {date} তারিখে {time}-এ। সেখানে দেখা হবে!\n\nআসতে পারবেন না? দয়া করে বুকিং থেকে বাতিল করুন, যাতে অপেক্ষমাণ তালিকার কেউ আপনার জায়গা পান:\n{cancel_link}",
    r2:"নমস্কার {first_name},\nআপনার মাইক্রোমোবিলিটি রাইড {ride} আজ {time}-এ শুরু হচ্ছে। শিগগিরই দেখা হবে!\n\nআসতে পারবেন না? দয়া করে বুকিং থেকে বাতিল করুন, যাতে অন্য কেউ রাইড করতে পারেন:\n{cancel_link}",
    offer:"নমস্কার {first_name},\nমাইক্রোমোবিলিটি থেকে সুখবর: {ride}-এ একটি জায়গা খালি হয়েছে, {date} তারিখে {time}-এ।\n\n{minutes} মিনিটের মধ্যে নিশ্চিত করলে জায়গাটি আপনার:\n{claim_link}\n\nএরপর এটি অপেক্ষমাণ তালিকার পরের জনের কাছে যাবে।"},
  ms:{"moved":"Hai {first_name},\nBerita baik daripada MicroMobility: satu tempat telah kosong dan ia milik anda: {ride}, {date} pada {time}. Jumpa di sana!\n\nTidak dapat hadir? Sila batalkan dalam Tempahan supaya orang seterusnya dalam senarai menunggu mendapatnya:\n{cancel_link}","r24":"Hai {first_name},\nIni peringatan daripada MicroMobility: kayuhan anda {ride} adalah pada {date} pada {time}. Jumpa di sana!\n\nTidak dapat hadir? Sila batalkan dalam Tempahan supaya penunggang dalam senarai menunggu mendapat tempat anda:\n{cancel_link}","r2":"Hai {first_name},\nKayuhan MicroMobility anda {ride} bermula hari ini pada {time}. Jumpa nanti!\n\nTidak dapat hadir? Sila batalkan dalam Tempahan supaya orang lain boleh berkayuh:\n{cancel_link}","offer":"Hai {first_name},\nBerita baik daripada MicroMobility: satu tempat telah kosong untuk {ride}, {date} pada {time}.\n\nIa milik anda jika anda menuntutnya dalam masa {minutes} minit:\n{claim_link}\n\nSelepas itu, ia akan diberikan kepada penunggang seterusnya dalam senarai menunggu."},
};
// A session with no bike (a swim, a workshop, an event, a run, Victory Lap) is reminded of by its name, never as a
// ride, and its freed place goes to the next person, not the next rider (the owner, 2026-10-18). A language whose
// offer already says person keeps REM_MSG's.
const REM_MSG_NC={
  en:{r24:"Hi {first_name},\nThis is MicroMobility with a reminder: {ride} is on {date} at {time}. See you there!\n\nCan't come? Please cancel in Bookings so someone on the waitlist gets your place:\n{cancel_link}",
    r2:"Hi {first_name},\n{ride} with MicroMobility starts today at {time}. See you soon!\n\nCan't come? Please cancel in Bookings so someone else can take your place:\n{cancel_link}",
    offer:"Hi {first_name},\nGood news from MicroMobility: a place has opened on {ride}, {date} at {time}.\n\nIt is yours if you claim it within {minutes} minutes:\n{claim_link}\n\nAfter that it goes to the next person on the waitlist."},
  ar:{r24:"مرحباً {first_name}،\nتذكير من مايكروموبيليتي: موعد {ride} يوم {date} الساعة {time}. نراك هناك!\n\nعند تعذّر الحضور، يُرجى إلغاء الحجز من «الحجوزات» ليحصل أحد المنتظرين على مكانك:\n{cancel_link}",
    r2:"مرحباً {first_name}،\nموعد {ride} مع مايكروموبيليتي اليوم الساعة {time}. نراك قريباً!\n\nعند تعذّر الحضور، يُرجى إلغاء الحجز من «الحجوزات» ليحصل غيرك على مكانك:\n{cancel_link}"},
  fr:{r24:"Bonjour {first_name},\nUn petit rappel de MicroMobility : {ride} a lieu le {date} à {time}. À bientôt !\n\nVous ne pouvez pas venir ? Annulez dans Réservations pour qu'une personne en liste d'attente prenne votre place :\n{cancel_link}",
    r2:"Bonjour {first_name},\n{ride} avec MicroMobility commence aujourd'hui à {time}. À tout à l'heure !\n\nVous ne pouvez pas venir ? Annulez dans Réservations pour qu'une autre personne prenne votre place :\n{cancel_link}"},
  es:{r24:"Hola {first_name}:\nTe recordamos desde MicroMobility que {ride} es el {date} a las {time}. ¡Nos vemos allí!\n\n¿No puedes venir? Cancela en Reservas para que alguien de la lista de espera ocupe tu plaza:\n{cancel_link}",
    r2:"Hola {first_name}:\n{ride} con MicroMobility empieza hoy a las {time}. ¡Hasta pronto!\n\n¿No puedes venir? Cancela en Reservas para que otra persona ocupe tu plaza:\n{cancel_link}"},
  pt:{r24:"Olá {first_name},\nUm lembrete da MicroMobility: {ride} é em {date} às {time}. Até lá!\n\nNão pode vir? Cancele em Reservas para que alguém da lista de espera fique com a sua vaga:\n{cancel_link}",
    r2:"Olá {first_name},\n{ride} com a MicroMobility começa hoje às {time}. Até já!\n\nNão pode vir? Cancele em Reservas para que outra pessoa fique com a sua vaga:\n{cancel_link}"},
  ur:{r24:"السلام علیکم {first_name}،\nمائیکرو موبیلیٹی کی طرف سے یاد دہانی: {ride} {date} کو {time} بجے ہے۔ وہاں ملاقات ہوگی!\n\nنہیں آ سکتے؟ براہ کرم بکنگز میں جا کر منسوخ کریں تاکہ انتظار کی فہرست میں موجود کسی شخص کو آپ کی جگہ مل سکے:\n{cancel_link}",
    r2:"السلام علیکم {first_name}،\nمائیکرو موبیلیٹی کے ساتھ {ride} آج {time} بجے شروع ہو رہا ہے۔ جلد ملاقات ہوگی!\n\nنہیں آ سکتے؟ براہ کرم بکنگز میں جا کر منسوخ کریں تاکہ کسی اور کو آپ کی جگہ مل سکے:\n{cancel_link}",
    offer:"السلام علیکم {first_name}،\nمائیکرو موبیلیٹی کی طرف سے خوشخبری: {ride} میں ایک جگہ خالی ہوئی ہے، {date} کو {time} بجے۔\n\nاگر آپ {minutes} منٹ کے اندر تصدیق کر دیں تو یہ جگہ آپ کی ہے:\n{claim_link}\n\nاس کے بعد یہ انتظار کی فہرست میں اگلے شخص کو مل جائے گی۔"},
  hi:{r24:"नमस्ते {first_name},\nमाइक्रोमोबिलिटी की ओर से याद दिलाना: {ride} {date} को {time} बजे है। वहीं मिलते हैं!\n\nनहीं आ सकते? कृपया बुकिंग में जाकर रद्द करें, ताकि प्रतीक्षा सूची में किसी को आपकी जगह मिल सके:\n{cancel_link}",
    r2:"नमस्ते {first_name},\nमाइक्रोमोबिलिटी के साथ {ride} आज {time} बजे शुरू हो रहा है। जल्द मिलते हैं!\n\nनहीं आ सकते? कृपया बुकिंग में जाकर रद्द करें, ताकि किसी और को आपकी जगह मिल सके:\n{cancel_link}",
    offer:"नमस्ते {first_name},\nमाइक्रोमोबिलिटी से खुशखबरी: {ride} में एक जगह खाली हुई है, {date} को {time} बजे।\n\nअगर आप {minutes} मिनट के अंदर इसे पक्का कर लें, तो यह जगह आपकी है:\n{claim_link}\n\nउसके बाद यह प्रतीक्षा सूची के अगले व्यक्ति को मिल जाएगी।"},
  tl:{r24:"Hi {first_name},\nPaalala mula sa MicroMobility: ang {ride} ay sa {date} nang {time}. Kita tayo roon!\n\nHindi makakapunta? Pakikansela sa Mga Booking para mapunta ang puwesto mo sa nasa waitlist:\n{cancel_link}",
    r2:"Hi {first_name},\nMagsisimula ngayong araw nang {time} ang {ride} kasama ang MicroMobility. Kita tayo mamaya!\n\nHindi makakapunta? Pakikansela sa Mga Booking para may ibang makakuha ng puwesto mo:\n{cancel_link}"},
  ne:{r24:"नमस्ते {first_name},\nमाइक्रोमोबिलिटीबाट सम्झना: {ride} {date} मा {time} बजे छ। त्यहीँ भेटौँला!\n\nआउन सक्नुहुन्न? कृपया बुकिङमा गएर रद्द गर्नुहोस्, ताकि प्रतीक्षा सूचीमा रहेका कसैले तपाईंको ठाउँ पाउन्:\n{cancel_link}",
    r2:"नमस्ते {first_name},\nमाइक्रोमोबिलिटीसँग {ride} आज {time} बजे सुरु हुँदैछ। छिट्टै भेटौँला!\n\nआउन सक्नुहुन्न? कृपया बुकिङमा गएर रद्द गर्नुहोस्, ताकि अरू कसैले तपाईंको ठाउँ पाउन्:\n{cancel_link}",
    offer:"नमस्ते {first_name},\nमाइक्रोमोबिलिटीबाट खुसीको खबर: {ride} मा एउटा ठाउँ खाली भएको छ, {date} मा {time} बजे।\n\n{minutes} मिनेटभित्र पक्का गर्नुभयो भने यो ठाउँ तपाईंको हो:\n{claim_link}\n\nत्यसपछि यो प्रतीक्षा सूचीको अर्को व्यक्तिलाई जान्छ।"},
  bn:{r24:"নমস্কার {first_name},\nমাইক্রোমোবিলিটির পক্ষ থেকে মনে করিয়ে দিচ্ছি: {ride} {date} তারিখে {time}-এ। সেখানে দেখা হবে!\n\nআসতে পারবেন না? দয়া করে বুকিং থেকে বাতিল করুন, যাতে অপেক্ষমাণ তালিকার কেউ আপনার জায়গা পান:\n{cancel_link}",
    r2:"নমস্কার {first_name},\nমাইক্রোমোবিলিটির সঙ্গে {ride} আজ {time}-এ শুরু হচ্ছে। শিগগিরই দেখা হবে!\n\nআসতে পারবেন না? দয়া করে বুকিং থেকে বাতিল করুন, যাতে অন্য কেউ আপনার জায়গা পান:\n{cancel_link}"},
  ms:{"r24":"Hai {first_name},\nIni peringatan daripada MicroMobility: {ride} adalah pada {date} pada {time}. Jumpa di sana!\n\nTidak dapat hadir? Sila batalkan dalam Tempahan supaya seseorang dalam senarai menunggu mendapat tempat anda:\n{cancel_link}","r2":"Hai {first_name},\n{ride} bersama MicroMobility bermula hari ini pada {time}. Jumpa nanti!\n\nTidak dapat hadir? Sila batalkan dalam Tempahan supaya orang lain boleh mengambil tempat anda:\n{cancel_link}","offer":"Hai {first_name},\nBerita baik daripada MicroMobility: satu tempat telah kosong untuk {ride}, {date} pada {time}.\n\nIa milik anda jika anda menuntutnya dalam masa {minutes} minit:\n{claim_link}\n\nSelepas itu, ia akan diberikan kepada orang seterusnya dalam senarai menunggu."},
};
function _remDefault(id,lang,sess){if(id.startsWith('wm_'))return(WM_MSG[lang]||WM_MSG.en)[id.slice(3)]||'';if(id==='remind_late')return N6C_LATE_MSG[lang]||N6C_LATE_MSG.en;const m=REM_MSG[lang]||REM_MSG.en,nc=_noCycle(sess)?(REM_MSG_NC[lang]||REM_MSG_NC.en):null,k=id==='remind_24h'?'r24':id==='remind_2h'?'r2':id==='wl_offer'?'offer':id==='wl_moved'?'moved':'';return !k?'':(nc&&nc[k])||m[k];}
// "Running late?" (BK13, 2026-11-07): to a rider not here once the ride began. No cycling words, so it reads right on
// a swim or a run too (the owner, 2026-10-18). Template remind_late.
const N6C_LATE_MSG={
  en:"Hi {first_name},\nThis is MicroMobility. {ride} started at {time} and we have not seen you yet. Are you on your way? Please reply to let us know.\n\nCan't come? Please cancel in Bookings so someone else can take your place:\n{cancel_link}",
  ar:"مرحبًا {first_name}،\nمعك مايكروموبيليتي. بدأ {ride} الساعة {time} ولم نرك بعد. هل ما زلت في الطريق؟ يُرجى الرد لإعلامنا.\n\nعند تعذّر الحضور، يُرجى إلغاء الحجز من «الحجوزات» ليأخذ مكانك شخص آخر:\n{cancel_link}",
  fr:"Bonjour {first_name},\nIci MicroMobility. {ride} a commencé à {time} et nous ne vous avons pas encore vu. Êtes-vous en route ? Merci de nous répondre.\n\nVous ne pouvez pas venir ? Annulez dans Réservations pour qu'une autre personne prenne votre place :\n{cancel_link}",
  es:"Hola {first_name}:\nTe escribimos desde MicroMobility. {ride} empezó a las {time} y todavía no te hemos visto. ¿Estás en camino? Respóndenos, por favor.\n\n¿No puedes venir? Cancela en Reservas para que otra persona ocupe tu plaza:\n{cancel_link}",
  pt:"Olá {first_name},\nAqui é a MicroMobility. {ride} começou às {time} e ainda não o vimos. Está a caminho? Por favor, responda para nos avisar.\n\nNão pode vir? Cancele em Reservas para que outra pessoa fique com a sua vaga:\n{cancel_link}",
  ur:"السلام علیکم {first_name}،\nیہ مائیکرو موبیلیٹی ہے۔ {ride} {time} بجے شروع ہو چکا ہے اور ہم نے ابھی تک آپ کو نہیں دیکھا۔ کیا آپ راستے میں ہیں؟ براہ کرم جواب دے کر بتائیں۔\n\nنہیں آ سکتے؟ براہ کرم بکنگز میں جا کر منسوخ کریں تاکہ کسی اور کو آپ کی جگہ مل سکے:\n{cancel_link}",
  hi:"नमस्ते {first_name},\nयह माइक्रोमोबिलिटी है। {ride} {time} बजे शुरू हो चुका है और हमने आपको अभी तक नहीं देखा। क्या आप रास्ते में हैं? कृपया जवाब देकर बताएँ।\n\nनहीं आ सकते? कृपया बुकिंग में जाकर रद्द करें, ताकि किसी और को आपकी जगह मिल सके:\n{cancel_link}",
  tl:"Hi {first_name},\nAng MicroMobility ito. Nagsimula na ang {ride} nang {time} at hindi ka pa namin nakikita. Papunta ka na ba? Pakisagot para malaman namin.\n\nHindi makakapunta? Pakikansela sa Mga Booking para mapunta sa iba ang puwesto mo:\n{cancel_link}",
  ne:"नमस्ते {first_name},\nयो माइक्रोमोबिलिटी हो। {ride} {time} बजे सुरु भइसकेको छ र हामीले तपाईंलाई अझै देखेका छैनौँ। के तपाईं बाटोमा हुनुहुन्छ? कृपया जवाफ दिएर जानकारी दिनुहोस्।\n\nआउन सक्नुहुन्न? कृपया बुकिङमा गएर रद्द गर्नुहोस्, ताकि अरू कसैले तपाईंको ठाउँ पाउन्:\n{cancel_link}",
  bn:"নমস্কার {first_name},\nআমরা মাইক্রোমোবিলিটি থেকে বলছি। {ride} {time}-এ শুরু হয়ে গেছে, কিন্তু আমরা এখনও আপনাকে দেখিনি। আপনি কি পথে আছেন? দয়া করে উত্তর দিয়ে জানান।\n\nআসতে পারবেন না? দয়া করে বুকিং থেকে বাতিল করুন, যাতে অন্য কেউ আপনার জায়গা পান:\n{cancel_link}",
  ms:"Hai {first_name},\nIni MicroMobility. {ride} telah bermula pada {time} dan kami belum nampak anda lagi. Adakah anda dalam perjalanan? Sila balas untuk memaklumkan kami.\n\nTidak dapat hadir? Sila batalkan dalam Tempahan supaya orang lain boleh mengambil tempat anda:\n{cancel_link}",
};
// The ready words for a booking's moment (the owner's picks 10, 11 and 25, 30 December 2026), behind the roster's WhatsApp sign (_wmId says
// which), the ticked riders' Message and Still out. No cycling words but where a bike is out. Templates wm_later, wm_out ...
const WM_MSG={
  en:{later:"Hi {first_name}, this is MicroMobility about your booking:\n{ride}, {date} at {time}.",
    out:"Hi {first_name}, this is MicroMobility.\nYour ride time is over. Please bring the bike back to the booth.",
    close:"Hi {first_name}, this is MicroMobility.\nWe close at {end_time}.\nPlease bring the bike back to the booth.",
    pay:"Hi {first_name}, this is MicroMobility.\nYour booking for {ride} on {date} still has SAR {amount} to pay. You can pay at the booth.",
    done:"Hi {first_name}, thank you for coming to {ride} with MicroMobility.\nHow was it? Rate it here: {link}",
    start:"Hi {first_name}, this is MicroMobility.\n{ride} on {date} now starts at {time}. See you there."},
  ar:{later:"مرحبًا {first_name}، معك مايكروموبيليتي بخصوص حجزك:\n{ride}، {date} الساعة {time}.",
    out:"مرحبًا {first_name}، معك مايكروموبيليتي.\nانتهى وقت الجولة. يُرجى إعادة الدراجة إلى الكشك.",
    close:"مرحبًا {first_name}، معك مايكروموبيليتي.\nنغلق الساعة {end_time}.\nيُرجى إعادة الدراجة إلى الكشك.",
    pay:"مرحبًا {first_name}، معك مايكروموبيليتي.\nيتبقى على حجز {ride} يوم {date} مبلغ {amount} ريال. يمكن الدفع عند الكشك.",
    done:"مرحبًا {first_name}، شكرًا على الحضور إلى {ride} مع مايكروموبيليتي.\nكيف كانت التجربة؟ التقييم هنا: {link}",
    start:"مرحبًا {first_name}، معك مايكروموبيليتي.\nموعد بدء {ride} يوم {date} أصبح الساعة {time}. نراك هناك."},
  fr:{later:"Bonjour {first_name}, ici MicroMobility au sujet de votre réservation :\n{ride}, {date} à {time}.",
    out:"Bonjour {first_name}, ici MicroMobility.\nVotre temps de sortie est terminé. Merci de rapporter le vélo au stand.",
    close:"Bonjour {first_name}, ici MicroMobility.\nNous fermons à {end_time}.\nMerci de rapporter le vélo au stand.",
    pay:"Bonjour {first_name}, ici MicroMobility.\nIl reste {amount} SAR à payer pour votre réservation {ride} du {date}. Vous pouvez payer au stand.",
    done:"Bonjour {first_name}, merci de votre venue à {ride} avec MicroMobility.\nComment était-ce ? Votre avis ici : {link}",
    start:"Bonjour {first_name}, ici MicroMobility.\n{ride}, le {date}, commence désormais à {time}. À bientôt."},
  es:{later:"Hola {first_name}, te escribimos de MicroMobility por tu reserva:\n{ride}, {date} a las {time}.",
    out:"Hola {first_name}, somos MicroMobility.\nTu tiempo de salida ha terminado. Por favor, devuelve la bici en el puesto.",
    close:"Hola {first_name}, somos MicroMobility.\nCerramos a las {end_time}.\nPor favor, devuelve la bici en el puesto.",
    pay:"Hola {first_name}, somos MicroMobility.\nTu reserva de {ride} del {date} tiene SAR {amount} por pagar. Puedes pagar en el puesto.",
    done:"Hola {first_name}, gracias por venir a {ride} con MicroMobility.\n¿Qué tal fue? Valóralo aquí: {link}",
    start:"Hola {first_name}, somos MicroMobility.\n{ride} del {date} empieza ahora a las {time}. Nos vemos allí."},
  pt:{later:"Olá {first_name}, aqui é a MicroMobility sobre a sua reserva:\n{ride}, {date} às {time}.",
    out:"Olá {first_name}, aqui é a MicroMobility.\nO seu tempo de passeio terminou. Por favor, devolva a bicicleta no balcão.",
    close:"Olá {first_name}, aqui é a MicroMobility.\nFechamos às {end_time}.\nPor favor, devolva a bicicleta no balcão.",
    pay:"Olá {first_name}, aqui é a MicroMobility.\nA sua reserva para {ride} em {date} tem SAR {amount} por pagar. Pode pagar no balcão.",
    done:"Olá {first_name}, agradecemos a sua presença em {ride} com a MicroMobility.\nComo foi? Avalie aqui: {link}",
    start:"Olá {first_name}, aqui é a MicroMobility.\n{ride} em {date} começa agora às {time}. Até lá."},
  ur:{later:"السلام علیکم {first_name}، مائیکرو موبیلیٹی کی طرف سے آپ کی بکنگ کے بارے میں:\n{ride}، {date} کو {time} بجے۔",
    out:"السلام علیکم {first_name}، یہ مائیکرو موبیلیٹی ہے۔\nآپ کی رائیڈ کا وقت ختم ہو گیا ہے۔ براہ کرم سائیکل بوتھ پر واپس لے آئیں۔",
    close:"السلام علیکم {first_name}، یہ مائیکرو موبیلیٹی ہے۔\nہم {end_time} بجے بند کرتے ہیں۔\nبراہ کرم سائیکل بوتھ پر واپس لے آئیں۔",
    pay:"السلام علیکم {first_name}، یہ مائیکرو موبیلیٹی ہے۔\n{date} کی {ride} کی بکنگ پر SAR {amount} ادا کرنا باقی ہے۔ ادائیگی بوتھ پر کی جا سکتی ہے۔",
    done:"السلام علیکم {first_name}، مائیکرو موبیلیٹی کے ساتھ {ride} میں آنے کا شکریہ۔\nکیسا رہا؟ یہاں ریٹنگ دیں: {link}",
    start:"السلام علیکم {first_name}، یہ مائیکرو موبیلیٹی ہے۔\n{date} کو {ride} اب {time} بجے شروع ہوگی۔ وہاں ملاقات ہوگی۔"},
  hi:{later:"नमस्ते {first_name}, माइक्रोमोबिलिटी की ओर से आपकी बुकिंग के बारे में:\n{ride}, {date} को {time} बजे।",
    out:"नमस्ते {first_name}, यह माइक्रोमोबिलिटी है।\nआपकी राइड का समय पूरा हो गया है। कृपया साइकिल बूथ पर वापस ले आएँ।",
    close:"नमस्ते {first_name}, यह माइक्रोमोबिलिटी है।\nहम {end_time} बजे बंद करते हैं।\nकृपया साइकिल बूथ पर वापस ले आएँ।",
    pay:"नमस्ते {first_name}, यह माइक्रोमोबिलिटी है।\n{date} की {ride} की बुकिंग पर SAR {amount} बाकी है। भुगतान बूथ पर किया जा सकता है।",
    done:"नमस्ते {first_name}, माइक्रोमोबिलिटी के साथ {ride} में आने के लिए धन्यवाद।\nकैसा रहा? यहाँ रेटिंग दें: {link}",
    start:"नमस्ते {first_name}, यह माइक्रोमोबिलिटी है।\n{date} को {ride} अब {time} बजे शुरू होगा। वहीं मिलते हैं।"},
  tl:{later:"Hi {first_name}, MicroMobility ito tungkol sa booking mo:\n{ride}, {date} nang {time}.",
    out:"Hi {first_name}, MicroMobility ito.\nTapos na ang oras ng ride mo. Pakibalik ang bike sa booth.",
    close:"Hi {first_name}, MicroMobility ito.\nMagsasara kami nang {end_time}.\nPakibalik ang bike sa booth.",
    pay:"Hi {first_name}, MicroMobility ito.\nMay SAR {amount} pang babayaran sa booking mo sa {ride} noong {date}. Puwedeng magbayad sa booth.",
    done:"Hi {first_name}, salamat sa pagpunta sa {ride} kasama ang MicroMobility.\nKumusta ito? Mag-rate dito: {link}",
    start:"Hi {first_name}, MicroMobility ito.\nAng {ride} sa {date} ay magsisimula na nang {time}. Kita tayo roon."},
  ne:{later:"नमस्ते {first_name}, माइक्रोमोबिलिटीबाट तपाईंको बुकिङबारे:\n{ride}, {date} मा {time} बजे।",
    out:"नमस्ते {first_name}, यो माइक्रोमोबिलिटी हो।\nतपाईंको राइडको समय सकियो। कृपया साइकल बुथमा फिर्ता ल्याउनुहोस्।",
    close:"नमस्ते {first_name}, यो माइक्रोमोबिलिटी हो।\nहामी {end_time} बजे बन्द गर्छौँ।\nकृपया साइकल बुथमा फिर्ता ल्याउनुहोस्।",
    pay:"नमस्ते {first_name}, यो माइक्रोमोबिलिटी हो।\n{date} को {ride} को बुकिङमा SAR {amount} तिर्न बाँकी छ। भुक्तानी बुथमा गर्न सकिन्छ।",
    done:"नमस्ते {first_name}, माइक्रोमोबिलिटीसँग {ride} मा आउनुभएकोमा धन्यवाद।\nकस्तो रह्यो? यहाँ रेटिङ दिनुहोस्: {link}",
    start:"नमस्ते {first_name}, यो माइक्रोमोबिलिटी हो।\n{date} को {ride} अब {time} बजे सुरु हुन्छ। त्यहीँ भेटौँला।"},
  bn:{later:"নমস্কার {first_name}, মাইক্রোমোবিলিটি থেকে আপনার বুকিং সম্পর্কে:\n{ride}, {date} তারিখে {time}-এ।",
    out:"নমস্কার {first_name}, আমরা মাইক্রোমোবিলিটি থেকে বলছি।\nআপনার রাইডের সময় শেষ। দয়া করে সাইকেলটি বুথে ফিরিয়ে আনুন।",
    close:"নমস্কার {first_name}, আমরা মাইক্রোমোবিলিটি থেকে বলছি।\nআমরা {end_time}-এ বন্ধ করি।\nদয়া করে সাইকেলটি বুথে ফিরিয়ে আনুন।",
    pay:"নমস্কার {first_name}, আমরা মাইক্রোমোবিলিটি থেকে বলছি।\n{date} তারিখের {ride} বুকিংয়ে SAR {amount} বাকি আছে। বুথে পরিশোধ করা যাবে।",
    done:"নমস্কার {first_name}, মাইক্রোমোবিলিটির সঙ্গে {ride}-এ আসার জন্য ধন্যবাদ।\nকেমন লাগল? এখানে রেটিং দিন: {link}",
    start:"নমস্কার {first_name}, আমরা মাইক্রোমোবিলিটি থেকে বলছি।\n{date} তারিখের {ride} এখন {time}-এ শুরু হবে। সেখানে দেখা হবে।"},
  ms:{later:"Hai {first_name}, ini MicroMobility tentang tempahan anda:\n{ride}, {date} pada {time}.",
    out:"Hai {first_name}, ini MicroMobility.\nMasa kayuhan anda sudah tamat. Sila pulangkan basikal ke gerai.",
    close:"Hai {first_name}, ini MicroMobility.\nKami tutup pada {end_time}.\nSila pulangkan basikal ke gerai.",
    pay:"Hai {first_name}, ini MicroMobility.\nTempahan anda untuk {ride} pada {date} masih ada SAR {amount} untuk dibayar. Bayaran boleh dibuat di gerai.",
    done:"Hai {first_name}, terima kasih kerana hadir ke {ride} bersama MicroMobility.\nBagaimana pengalaman anda? Beri penilaian di sini: {link}",
    start:"Hai {first_name}, ini MicroMobility.\n{ride} pada {date} kini bermula pada {time}. Jumpa di sana."},
};
// The ready text of a booking, filled in, in the rider's language.
function _wmText(e,id){const s=_sessGet(e.sessionId);return s&&id?_remText(id,e,s,_remLangOf(e)):'';}
// The rider's language, as their nationality suggests it (no account stores a language); staff change it per rider.
const REM_NAT_LANG={ur:['PK'],hi:['IN'],bn:['BD'],ms:['MY','BN'],ne:['NP'],tl:['PH'],fr:['FR','BE','CH','LU','MC','SN','CI','CM','ML','BF','NE','TD','GA','CG','CD','BJ','TG','GN','MG','DJ','KM','HT','CF','RW','BI'],es:['ES','MX','AR','CO','CL','PE','VE','EC','GT','CU','BO','DO','HN','PY','SV','NI','CR','PA','UY','GQ'],pt:['PT','BR','AO','MZ','CV','GW','ST','TL'],
  ar:['SA','AE','KW','QA','BH','OM','YE','IQ','SY','JO','LB','PS','EG','SD','LY','TN','DZ','MA','MR','SO','DJ','KM']};
function _remLangOf(e){
  const g=S._rem||S._wlo,o=g&&g.lang&&g.lang[e.id];if(o)return o;
  const c=e.customerId?_custById(e.customerId):null,n=String((c&&c.nationality)||'').trim(),code=(_NAT_CODE[n]||n).toUpperCase();
  for(const[l,list]of Object.entries(REM_NAT_LANG))if(list.includes(code))return l;
  return'en';
}
function _remPhone(e){const c=e.customerId?_custById(e.customerId):null;return _waDigits(c?_waNum(c):e.phone||'');}
function _remTime(hhmm,lang){
  const m=/^(\d{1,2}):(\d{2})$/.exec(String(hhmm||'').trim());if(!m)return'';
  try{return _dtf(_langOf(lang).locale,{hour:'numeric',minute:'2-digit',timeZone:'UTC',...(lang==='en'?{hourCycle:'h12'}:{})}).format(new Date(Date.UTC(2000,0,1,+m[1],+m[2])));}catch(_){return m[0];} // 12-hour in English, as the invitation (_caInvWhen) and every screen
}
function _remDate(d,lang){try{return _fmtD(new Date(String(d).slice(0,10)+'T12:00:00Z'),{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'},_langOf(lang).locale);}catch(_){return String(d).slice(0,10);}}
// The message's fill-ins: the first name, the ride, its day and start time in the rider's language, and the links.
// The ride's name in the language the text is written in, whatever language the desk reads.
function _remName(s,l){const was=S.lang;try{S.lang=l;return _evName(s);}finally{S.lang=was;}}
function _remVars(e,sess,lang,extra){
  const raw=_timeText((parseSlots(sess&&sess.bike_slots)||{})._time||'09:00 - 11:00').split('-').map(x=>x.trim());
  const start=_gathersTime(sess)&&raw[1]?raw[1]:raw[0];
  return{first_name:String(e.name||'').trim().split(/\s+/)[0]||'',ride:_remName(sess,lang),date:_remDate(sess.session_date||sess.id,lang),time:_remTime(start,lang),
    cancel_link:CA_SITE+'/'+CUST_PATHS.myrides+'?lang='+encodeURIComponent(lang),
    end_time:_sessEnded(sess)?'':_remTime(raw[_gathersTime(sess)?2:1],lang),amount:_brOwes(e)?String(_brAmt(e)):'',link:_rgRated(e)?'':CA_SITE,...(extra||{})}; // an hour already past, nothing to pay, or a ride already rated: that line is left out
}
function _remText(id,e,sess,lang,extra){const v=_remVars(e,sess,lang,extra);return _bkFirst(_tplUse(id,lang,v)??_tplFill(_remDefault(id,lang,sess),v));}
// What this device marked before the database had the columns (kept for the session only).
function _remWhen(e){const l=S._remLocal&&S._remLocal[e.id];return l||(e.remindedAt?{at:e.remindedAt,kind:e.remindedKind}:null);}
// The rows carry reminded_at once the database has it (entryFromDB keeps undefined for a row read without it).
function _remColOk(){return(S.queue||[]).some(e=>e.remindedAt!==undefined);}
// ── The sheet ────────────────────────────────────────────────────────────────────────────────────
// The riders of the sheet's kind, in its order: Still out the longest on a bike first; Message the ticked ones as ticked.
function _remRows(g){
  if(g.kind==='msg')return g.ids.map(id=>_qGet(id)).filter(Boolean);
  if(g.kind==='out')return(_qBySession().get(g.sid)||[]).filter(e=>e.status==='active'&&!_isOwnBike(e)&&!_ncEntry(e)).sort((a,b)=>(_activeMinutes(b)||0)-(_activeMinutes(a)||0));
  return _n6cRemRows(g.sid,g.kind).slice().sort((a,b)=>(a.queueNum||0)-(b.queueNum||0));
}
function _remSess(g,e){return _sessGet(g.kind==='msg'?e.sessionId:g.sid);}
// Written to about the bike still out: by this sheet, or by any desk in the last half hour (the booking keeps when: wa_at).
function _remOutAt(e){const l=(S._remOutL||{})[e.id];return l||(e.waAt&&Date.now()-Date.parse(e.waAt)<18e5?e.waAt:null);}
function _remOutOpen(sid){openRemindSheet(sid,'out');}
// Message the ticked riders: a ready text or the desk's own, one chat after another, each in the rider's language.
const WM_PICK=['wm_start','wm_later','wm_out','wm_close','wm_pay','wm_done','remind_24h','remind_2h','remind_late'];
function _remMsgOpen(){
  const ids=(S.sfSelected||[]).filter(id=>_qGet(id));if(!ids.length)return;
  if(!_editOk('queue')){toast(t('roMode'),'info');return;}
  {const ae=document.activeElement;S._remRet=ae&&ae!==document.body?ae:null;}
  S._rem={sid:_qGet(ids[0]).sessionId,kind:'msg',run:null,lang:{},only:null,ids,tpl:'',txt:{},tab:'',sent:{}};
  _tplLoad().then(()=>{const g=S._rem;if(g&&g.kind==='msg'&&!g.run&&!Object.keys(g.txt).length)_remPaint();});
  _remPaint();
}
// The text of one language as it stands in the sheet: what staff typed, else the ready text's; their own starts at the greeting.
function _wmSrc(g,l){return g.txt[l]!=null?g.txt[l]:g.tpl?_tplOver(g.tpl,l)??(l!=='ar'?_tplOver(g.tpl,'en'):null)??_bkFirst(_remDefault(g.tpl,l,_sessGet(g.sid))):_wmHi(l);}
function _wmHi(l){return _remDefault('wm_start',l).split('{first_name}')[0]+'{first_name}'+(l==='ar'||l==='ur'?'،':',')+'\n';}
function _wmBlank(g,l){const v=_wmSrc(g,l).trim();return!v||v===_wmHi(l).trim();}
// The rider's language where it has words, else English, else the first language staff wrote.
function _wmLang(g,e){const l=_remLangOf(e);return[l,'en',..._wmLangs(g)].find(x=>!_wmBlank(g,x))||'';}
function _wmLangs(g){return[...new Set([..._remRows(g).map(_remLangOf),'en'])].sort((a,b)=>LANGS_ST.findIndex(l=>l.code===a)-LANGS_ST.findIndex(l=>l.code===b));}
function _wmFor(g,e){
  const l=_wmLang(g,e),s=_remSess(g,e);if(!l||!s||(/\{amount\}/.test(_wmSrc(g,l))&&!_brOwes(e)))return''; // nothing to pay: no message about paying
  if(g.tpl&&g.txt[l]==null)return _remText(g.tpl,e,s,l);
  return _bkFirst(_tplFill(_wmSrc(g,l),_remVars(e,s,l)));
}
function _wmPick(v){const g=S._rem;if(!g)return;g.tpl=WM_PICK.includes(v)?v:'';g.txt={};_remPaint();}
function _wmTab(l){const g=S._rem;if(!g)return;g.tab=l;_remPaint();}
function _wmTyped(v){
  const g=S._rem;if(!g)return;const l=g.tab||'en';g.txt[l]=String(v||'');
  document.querySelectorAll('#confirm-modal [data-wm-to]').forEach(b=>{const e=_qGet(b.getAttribute('data-wm-to'));b.disabled=!e||!_remPhone(e)||!_wmFor(g,e);});
  const go=document.getElementById('wm-go');if(go)go.disabled=!_remRows(g).some(e=>!g.sent[e.id]&&_remPhone(e)&&_wmFor(g,e));
}
function _wmHead(g){
  const ls=_wmLangs(g);if(!ls.includes(g.tab))g.tab=ls.includes(S.lang)?S.lang:ls[0];
  const lb=c=>(LANGS_ST.find(l=>l.code===c)||{}).label||c;
  return`<label class="rpt-fld" for="wm-tpl">${esc(t('wmText'))}<select id="wm-tpl" class="filter-select rpt-w100" data-on-change="${_on('_wmPick',_P('value'))}"><option value="">${esc(t('wmWrite'))}</option>${WM_PICK.map(id=>`<option value="${id}"${g.tpl===id?' selected':''}>${esc(t((_tplDef(id)||[])[1]||id))}</option>`).join('')}</select></label>
    ${ls.length>1?`<div class="seg-kind wm-tabs" role="group" aria-label="${esc(t('setLanguage'))}">${ls.map(l=>`<button type="button" class="toggle-btn${g.tab===l?' active':''}" aria-pressed="${g.tab===l}" lang="${l}" data-on-click="${_on('_wmTab',l)}">${esc(lb(l))}</button>`).join('')}</div>`:''}
    <textarea id="wm-txt" class="ca-msg wm-txt" dir="${_isRtl(g.tab)?'rtl':'ltr'}" aria-label="${esc(t('wmText')+' · '+lb(g.tab))}" data-on-input="${_on('_wmTyped',_P('value'))}">${esc(_wmSrc(g,g.tab))}</textarea>`;
}
function openRemindSheet(sid,kind,only){ // only: the bookings to list (the Saturday ride section's "Message the silent ones", 2026-12-12)
  const sess=_sessGet(sid);if(!sess)return;
  if(!_editOk('queue')){toast(t('roMode'),'info');return;}
  if(!kind){const st=_hhmmToMin(String((parseSlots(sess.bike_slots)||{})._time||'').split('-')[0].trim());
    let now=0;try{now=_hhmmToMin(_dtf('en-GB',{timeZone:KSA_TZ,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()))||0;}catch(_){}
    kind=String(sess.session_date||sid).slice(0,10)===todayStr()&&st!=null&&st-now<=6*60?'2h':'24h';
    if(kind==='2h'&&_n6cRemRows(sid,'late',1).length)kind='late';
    {const en=_ksaAt(String(sess.session_date||sid).slice(0,10),(String((parseSlots(sess.bike_slots)||{})._time||'').split('-')[1]||'').trim());if(!only&&kind!=='24h'&&Number.isFinite(en)&&Date.now()>=en-Math.min(27e5,st!=null?(en-_ksaAt(String(sess.session_date||sid).slice(0,10),String((parseSlots(sess.bike_slots)||{})._time||'').split('-')[0].trim()))/2:27e5)&&_remRows({sid,kind:'out'}).length)kind='out';}} // the last three quarters of an hour with bikes out (half of a ride shorter than that): Still out // the ride has begun with riders not here: Running late? (BK13), even when every one of them already said so (the list then has nobody to send to)
  {const ae=document.activeElement;S._remRet=ae&&ae!==document.body?ae:null;}
  S._rem={sid,kind,run:null,lang:{},only:Array.isArray(only)?new Set(only):null};
  _tplLoad().then(()=>{if(S._rem&&S._rem.sid===sid)_remPaint();});
  _remPaint();
}
function _remClose(){if(S._rem&&S._rem.run)_remRunEnd();S._rem=null;closeConfirm();const r=S._remRet;S._remRet=null;if(r&&document.contains(r))try{r.focus({preventScroll:true});}catch(_){}}
function _on_rem_bd(event,el){const R=S._rem&&S._rem.run;if(event.target===el&&!(R&&R.i<R.list.length))_remClose();} // not mid-run (app48-4)
function _remSet(k,v){const g=S._rem;if(!g||g.run)return;g[k]=v;_remPaint();}
function _remLangSet(id,v){const g=S._rem;if(!g)return;g.lang[id]=v;_remPaint();}
function _remTplId(){return S._rem&&S._rem.kind==='out'?'wm_close':S._rem&&S._rem.kind==='2h'?'remind_2h':S._rem&&S._rem.kind==='late'?'remind_late':'remind_24h';}
// Not reminded yet with this reminder: a 24 h reminder counts once any reminder went; a 2 h one only a 2 h one. The server's
// push the evening before (reminded_kind 'push', 20261114000200) counts as the day before's, so the WhatsApp run skips that rider.
function _remKindKey(k){return k==='2h'?'remKind2':k==='late'?'n6cLateKind':k==='push'?'remKindPush':'remKind24';}
function _remDone(e,kind){if(kind==='msg')return!!(S._rem&&S._rem.sent&&S._rem.sent[e.id]);if(kind==='out')return!!_remOutAt(e);if(kind==='late')return !!_n6cLateAt(e);const w=_remWhen(e);return !!w&&(kind==='24h'||w.kind==='2h');}
function _remPaint(){
  const g=S._rem,m=document.getElementById('confirm-modal');if(!g||!m)return;
  const sess=_sessGet(g.sid);if(!sess){_remClose();return;}
  const msg=g.kind==='msg',out=g.kind==='out',rows=_remRows(g),todo=rows.filter(e=>!_remDone(e,g.kind)&&_remPhone(e)&&(!msg||_wmFor(g,e)));
  const noNum=rows.filter(e=>!_remPhone(e)).length;
  let body='';
  if(g.run){
    const R=g.run,cur=R.list[R.i];
    body=cur?`<div class="seg-prog" aria-live="polite"><div class="seg-pn">${esc(t('segMsgProg').replace('{0}',R.i+1).replace('{1}',R.list.length))}</div>
      <div class="seg-who"><bdi>${esc(cur.name||'')}</bdi> · #${esc(String(cur.queueNum??''))} · <bdi dir="ltr">${_pii('phone',cur.phone||'',cur.customerId,cur.id)}</bdi> · ${esc(_langOf(msg?_wmLang(g,cur)||'en':_remLangOf(cur)).label)}</div>
      ${msg||out?`<div class="wm-prev" dir="auto">${esc(msg?_wmFor(g,cur):_remText('wm_close',cur,sess,_remLangOf(cur)))}</div>`:''}
      <div class="seg-acts"><button type="button" class="btn-green" data-on-click="${_on("_remRunOpen")}">${_artIcon('whatsapp',13)} ${t('segMsgOpen')}</button><button type="button" class="btn-secondary" data-on-click="${_on("_remRunSkip")}">${t('segMsgSkip')}</button><button type="button" class="btn-secondary" data-on-click="${_on("_remRunStop")}">${t('segMsgStop')}</button></div>
      <div class="am-meta">${esc(t('segMsgDone').replace('{0}',R.sent).replace('{1}',R.skipped))}</div></div>`
      :`<div class="seg-prog" aria-live="polite"><b>${esc(t('segMsgFinished'))}</b><div class="am-meta">${esc(t('segMsgDone').replace('{0}',R.sent).replace('{1}',R.skipped))}</div>
      <div class="seg-acts"><button type="button" class="btn-secondary" data-on-click="${_on("_remRunBack")}">${t('remBackToList')}</button></div></div>`;
  }else{
    const lopts=cur=>LANGS_ST.map(l=>`<option value="${l.code}" lang="${l.code}"${l.code===cur?' selected':''}>${esc(l.label)}</option>`).join('');
    body=`${msg?_wmHead(g):`<div class="seg-kind rem-kinds" role="group" aria-label="${esc(t('remKindLbl'))}">${[['24h','remKind24'],['2h','remKind2'],['late','n6cLateKind'],..._needsBike(sess)?[['out','remKindOut']]:[]].map(([k,l])=>`<button type="button" class="toggle-btn${g.kind===k?' active':''}" aria-pressed="${g.kind===k}" data-on-click="${_on("_remSet","kind",k)}">${t(l)}</button>`).join('')}</div>`}
      <div class="am-meta">${esc(_tnk(msg?'wmSummary':out?'remOutSum':'remSummary',rows.length).replace('{0}',rows.length).replace('{1}',todo.length).replace('{2}',noNum))}</div>
      ${msg||out||(g.kind==='late'?_n6cLateColOk():_remColOk())||!rows.length?'':`<div class="am-meta rem-local">${t('remLocalOnly')}</div>`}
      <div class="seg-acts"><button type="button" id="wm-go" class="btn-primary" data-on-click="${_on("_remRunStart")}"${todo.length?'':' disabled'}>${esc(t(msg||out?'wmSendAll':'remSendAll').replace('{0}',todo.length))}</button></div>
      ${rows.length?`<ul class="rem-list">${rows.map(e=>{const at=msg?g.sent[e.id]:out?_remOutAt(e):null,w=g.kind==='late'?(_n6cLateAt(e)?{at:_n6cLateAt(e),kind:'late'}:null):_remWhen(e),ph=_remPhone(e),lg=_remLangOf(e);
        return `<li class="rem-row${_remDone(e,g.kind)?' done':''}"><div class="rem-who"><b><bdi>${esc(e.name||'')}</bdi></b> <span class="rem-num">#${esc(String(e.queueNum??''))}</span>
          <div class="rem-st">${msg||out?(out?`${esc(t('remOutFor').replace('{0}',fmtDur(_activeMinutes(e))))} · `:'')+esc(at?t('wmSentAt').replace('{0}',_n6cHm(at)):t('wmNotYet')):w?esc(t('remRemindedAt').replace('{0}',fmt12h(_fmtD(new Date(w.at),{timeZone:KSA_TZ,hour:'2-digit',minute:'2-digit',hour12:false},'en-GB'))).replace('{1}',t(_remKindKey(w.kind)))):t('remNotYet')}${ph?'':' · '+esc(t('remNoNumber'))}</div></div>
          <select class="filter-select rem-lang" aria-label="${esc(t('remLangLbl').replace('{0}',e.name||''))}" data-on-change="${_on("_remLangSet",e.id,_P("value"))}">${lopts(lg)}</select>
          <button type="button" class="btn-sm btn-green rem-send" data-wm-to="${esc(e.id)}" data-on-click="${_on("_remSendOne",e.id)}"${ph&&(!msg||_wmFor(g,e))?'':' disabled'}>${_artIcon('whatsapp',13)} ${t('remSend')}</button></li>`;}).join('')}</ul>`:_emptyState(t(out?'remOutNone':'remNone'))}`;
  }
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_rem_bd",_EV,_EL)}"><div class="confirm-box seg-dlg rem-dlg" role="dialog" aria-modal="true" aria-labelledby="rem-title">
    <div class="bdg-head"><h2 class="bdg-title" id="rem-title">${esc(msg?t('wmTitle'):t('remTitle').replace('{0}',_evName(sess)+' '+shortDate(sess.session_date||sess.id)))}</h2><button type="button" class="bdg-x x-close" data-on-click="${_on("_remClose")}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
    <div class="seg-body">${body}</div>
  </div></div>`;
}
// One rider: their chat opens with the message in their language, and the booking says it was sent.
async function _remSendOne(id){
  const g=S._rem;if(!g)return;const e=_qGet(id),sess=e&&_remSess(g,e);if(!e||!sess)return;
  const ph=_remPhone(e);if(!ph)return;
  const lang=_remLangOf(e),txt=g.kind==='msg'?_wmFor(g,e):_remText(_remTplId(),e,sess,lang);if(!txt)return;
  try{window.open('https://wa.me/'+ph+'?text='+encodeURIComponent(txt),'_blank','noopener');}catch(_){}
  _piiLog(e.customerId,e.id,['phone'],'whatsapp'); // the number left the mask: recorded like a wa.me tap
  _waLog('https://wa.me/'+ph,{t:g.kind==='msg'?g.tpl:_remTplId(),b:e.id}); // and the shared log's WhatsApp line (s10b)
  await _remMark([e],g.kind);
  _remPaint();
}
async function _remMark(list,kind){
  if(kind==='msg'){const g=S._rem;if(g&&g.sent)list.forEach(e=>{g.sent[e.id]=new Date().toISOString();});return;}
  if(kind==='out'){S._remOutL=S._remOutL||{};list.forEach(e=>{S._remOutL[e.id]=new Date().toISOString();});return;}
  if(kind==='late')return _n6cLateMark(list); // its own column (late_msg_at): a 24 h or 2 h mark stays as it was
  const at=new Date().toISOString();
  S._remLocal=S._remLocal||{};
  // A day-before send never takes a 2-hour mark back (full review 2026-12-22, app52-5): the 2-hour run then sent to that rider again.
  if(kind==='24h')list=list.filter(e=>{const w=_remWhen(e);return!(w&&w.kind==='2h');});
  if(!list.length)return;
  list.forEach(e=>{S._remLocal[e.id]={at,kind};});
  if(!_remColOk())return; // the database has no columns for it yet: this device remembers, nothing is written
  const ids=list.map(e=>e.id);
  if(await _wr(sb.from('queue_entries').update({reminded_at:at,reminded_kind:kind}).in('id',ids),'ride reminder'))return;
  list.forEach(e=>{e.remindedAt=at;e.remindedKind=kind;delete S._remLocal[e.id];});
  S.queue=(S.queue||[]).slice();
}
function _remRunStart(){
  const g=S._rem;if(!g)return;
  const list=_remRows(g).filter(e=>!_remDone(e,g.kind)&&_remPhone(e)&&(g.kind!=='msg'||_wmFor(g,e)));
  if(!list.length)return;
  g.run={list,i:0,sent:0,skipped:0};_remPaint();
}
async function _remRunOpen(){
  const g=S._rem,R=g&&g.run,cur=R&&R.list[R.i];if(!cur)return;
  const sess=_remSess(g,cur);if(!sess)return;
  try{window.open('https://wa.me/'+_remPhone(cur)+'?text='+encodeURIComponent(g.kind==='msg'?_wmFor(g,cur):_remText(_remTplId(),cur,sess,_remLangOf(cur))),'_blank','noopener');}catch(_){}
  _waLog('https://wa.me/'+_remPhone(cur),{t:g.kind==='msg'?g.tpl:_remTplId(),b:cur.id}); // the shared log's WhatsApp line (s10b)
  _piiLog(cur.customerId,cur.id,['phone'],'whatsapp');
  R.sent++;R.i++;
  if(R.i>=R.list.length)_remRunEnd();
  _remPaint();
  await _remMark([cur],g.kind);
  _remPaint();
}
function _remRunSkip(){const R=S._rem&&S._rem.run;if(!R)return;R.skipped++;R.i++;if(R.i>=R.list.length)_remRunEnd();_remPaint();}
function _remRunStop(){const R=S._rem&&S._rem.run;if(!R)return;R.skipped+=R.list.length-R.i;R.i=R.list.length;_remRunEnd();_remPaint();}
function _remRunBack(){const g=S._rem;if(!g)return;g.run=null;_remPaint();}
function _remRunEnd(){const g=S._rem,R=g&&g.run;if(!R||R.logged)return;R.logged=true;const s=_sessGet(g.sid);if(g.kind==='msg'){logAction(_lgw(()=>t('wmLog').replace('{0}',R.sent)));return;}logAction(_lgw(()=>t('remLog').replace('{0}',t(g.kind==='out'?'remKindOut':g.kind==='2h'?'remKind2':g.kind==='late'?'n6cLateKind':'remKind24')).replace('{1}',R.sent).replace('{2}',s?_evName(s)+' '+shortDate(s.session_date||s.id):g.sid)));}

// ── A place is free: who gets it ─────────────────────────────────────────────────────────────────
// 'staff': the next riders in line, each with Give the place (the promotion the desk always made, now by
// hand). 'claim': the offers still open on the ride (Send on WhatsApp with the rider's link, Withdraw) and
// Offer beside Give. The offers come from waitlist_offers; a database without it reads as 'staff'.
const WLO_SHOW=6;
function openWlOffers(sid,auto){
  const sess=_sessGet(sid);if(!sess)return;
  if(!_editOk('queue')){if(!auto)toast(t('roMode'),'info');return;}
  if(!auto){const ae=document.activeElement;S._wloRet=ae&&ae!==document.body?ae:null;}
  S._wlo={sid,offers:_wlMode()==='claim'?null:[],busy:false,given:[],lang:{},by:auto?S._wlAskBy:null}; // by: the booking whose place it asks about
  {const g=S._wlo;g.sync=()=>{if(S._wlo===g&&!g.busy&&g.sig!==_wtSig(g.sid))_wloPaint();};} // another desk's change, a rider's I'm here
  _wloPaint();
  if(_wlMode()==='claim')_wloLoad(sid);
}
async function _wloLoad(sid){
  let r;try{r=await sb.from('waitlist_offers').select('id,booking_id,status,offered_at,expires_at,sent_at,token,type,size').eq('session_id',sid).eq('status','open');}catch(e){r={error:e};}
  const g=S._wlo;if(!g||g.sid!==sid)return;
  if(r.error){
    if(_rpcAbsent(r.error)||/PGRST205|42P01/.test(String(r.error.code||''))){S._wlNoDb=true;g.offers=[];toast(t('dbPending'),'info');}
    else{g.offers=null;g.err=true;} // nothing is free while the offers are unknown (bug hunt 2026-11-11): an empty list let Give take a place out on another rider's offer
  }else{g.offers=(r.data||[]).filter(o=>Date.parse(o.expires_at)>Date.now());g.err=false;}
  _wloPaint();
}
function _wloClose(){S._wlo=null;closeConfirm();const r=S._wloRet;S._wloRet=null;if(r&&document.contains(r))try{r.focus({preventScroll:true});}catch(_){}}
function _on_wlo_bd(event,el){if(event.target===el&&!(S._wlo&&S._wlo.busy))_wloClose();}
function _wloLangSet(id,v){const g=S._wlo;if(!g)return;g.lang[id]=v;_wloPaint();}
function _wloPaint(){
  const g=S._wlo,m=document.getElementById('confirm-modal');if(!g||!m)return;
  const sess=_sessGet(g.sid);if(!sess){_wloClose();return;}
  const claim=_wlMode()==='claim',free=_wlFree(g.sid),line=_wlLine(g.sid),dis=g.busy?' disabled':'';
  // only the offers still open: one that ran out while the dialog was up has no Send left (bug hunt 2026-11-10)
  const live=_wlOffLive(g.offers,null,null),offered=new Set(live.map(o=>o.booking_id)),room=id=>_wloRoom(g,id)>0?dis:' disabled';
  const lopts=cur=>LANGS_ST.map(l=>`<option value="${l.code}" lang="${l.code}"${l.code===cur?' selected':''}>${esc(l.label)}</option>`).join('');
  const until=o=>fmt12h(_fmtD(new Date(o.expires_at),{timeZone:KSA_TZ,hour:'2-digit',minute:'2-digit',hour12:false},'en-GB'));
  const offersHtml=!claim?'':g.offers===null?(g.err?'':`<div class="am-meta">${t('loadingLabel')}</div>`)
    :live.length?`<h3 class="wlo-h">${t('wloOpenOffers')}</h3><ul class="rem-list">${live.map(o=>{const e=_qGet(o.booking_id);if(!e||e.status!=='waitlist')return'';const ph=_remPhone(e); // a rider off the waitlist has no offer left to send (bug hunt 2026-10-28)
      return `<li class="rem-row"><div class="rem-who"><b><bdi>${esc(e.name||'')}</bdi></b> <span class="rem-num">W${esc(String(e.waitlistNum??''))}</span>
        <div class="rem-st">${esc(t('wloClaimBy').replace('{0}',until(o)))}${o.sent_at?' · '+esc(t('wloSent')):''}</div></div>
        <select class="filter-select rem-lang" aria-label="${esc(t('remLangLbl').replace('{0}',e.name||''))}" data-on-change="${_on("_wloLangSet",e.id,_P("value"))}">${lopts(_remLangOf(e))}</select>
        <span class="wlo-acts"><button type="button" class="btn-sm btn-green" data-on-click="${_on("_wloSend",o.id)}"${ph?dis:' disabled'}>${_artIcon('whatsapp',13)} ${t(o.sent_at?'wloSendAgain':'wloSend')}</button>
        <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_wloWithdraw",o.id)}"${dis}>${t('wloWithdraw')}</button></span></li>`;}).join('')}</ul>`:'';
  const given=g.given.map(e=>{const ph=_remPhone(e);return `<li class="rem-row done"><div class="rem-who"><b><bdi>${esc(e.name||'')}</bdi></b> <span class="rem-num">#${esc(String(e.queueNum??''))}</span><div class="rem-st">${t('wloGiven')}</div></div>
    ${ph?`<a class="btn-sm btn-green" data-wa-t="wl_moved" href="${esc(_ptLink(e))}" target="_blank" rel="noopener" data-on-click="${_on(['_piiUse',null,'whatsapp',e.customerId||'',e.id||'','phone'],['_wloTold',e.id])}">${_artIcon('whatsapp',13)} WhatsApp</a>`:''}</li>`;}).join('');
  // On the night (the owner's pick 57, 2026-12-25): the riders who are here first, in the list's own order, with since when; the
  // others folded under Not here. Here is their own tap, or the tick staff give a rider without a phone.
  const night=_wtNight(sess),shut=!!sess.wl_closed_at,nb=_needsBike(sess);
  const row=e=>{const al=_wloAlso(sess,e),bk=nb?`${typeLabel(e.typePreference)}${_entryFitText(e)?' '+esc(_entryFitText(e)):''}${_orTxt(e)}`:'';
    return`<li class="rem-row"><div class="rem-who"><b><bdi>${esc(e.name||'')}</bdi></b> <span class="rem-num">W${esc(String(e.waitlistNum??''))}</span>
      <div class="rem-st">${bk?bk+' · ':''}${e.hereAt&&night?`<b class="wt-since">${esc(t('wtHereAt').replace('{0}',_tkHm(e.hereAt)))}${e.hereOk?' · '+esc(t('wtAtVenue')):''}</b>`:esc(t('wloWaitingSince').replace('{0}',shortDate(_ksaDayOf(e.registeredAt))))}${offered.has(e.id)?' · '+esc(t('wloOffered')):''}</div></div>
      <span class="wlo-acts">${night&&e.hereAt!==undefined?`<button type="button" class="btn-sm toggle-btn wt-tick${e.hereAt?' active':''}" aria-pressed="${!!e.hereAt}" aria-label="${esc(t('wtHereTick')+' · '+(e.name||''))}" data-on-click="${_on('_wtTick',e.id)}"${dis}>${t('wtHereTick')}</button>`:''}${claim&&!offered.has(e.id)?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_wloOffer",e.id)}"${room(e.id)}>${t('wloOffer')}</button>`:''}
      ${al&&!_wloOwn(sess,e)?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("_wloGive",e.id,al)}"${room(e.id)}>${esc(t('wtGiveTy').replace('{0}',typeLabel(al)))}</button>`
        :`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("_wloGive",e.id)}"${_wloOwn(sess,e)?room(e.id):' disabled'}>${t('wloGive')}</button>`}</span></li>`;};
  const hereL=night?line.filter(e=>e.hereAt):[],restL=night?line.filter(e=>!e.hereAt):line;
  if(night&&g.fold===undefined)g.fold=!hereL.length;
  // Before the day (the owner's pick 9, 30 December 2026): the riders whose bike has a place come first, in their order, the rest under
  // Waiting for another type. When nobody's bike has one, the line stands as it is.
  const can=night?[]:line.filter(e=>_wloOwn(sess,e)||_wloAlso(sess,e)),first=can.length?can:line,other=can.length?line.filter(e=>!can.includes(e)):[];
  const lineHtml=night&&line.length?`${hereL.length?`<h3 class="wlo-h">${t('wtHereH')} (${hereL.length})</h3><ul class="rem-list">${hereL.map(row).join('')}</ul>`:''}
      ${restL.length?`<h3 class="wlo-h"><button type="button" class="wt-fold" aria-expanded="${!!g.fold}" data-on-click="${_on('_wtFold')}">${t('wtNotHere')} (${restL.length}) ${_artIcon('chev',12)}</button></h3>${g.fold?`<ul class="rem-list">${restL.map(row).join('')}</ul>`:''}`:''}`
    :line.length?`<h3 class="wlo-h">${t('wloNextUp')}</h3><ul class="rem-list">${(g.all?first:first.slice(0,WLO_SHOW)).map(row).join('')}</ul>
      ${g.all?'':_nOfM(Math.min(first.length,WLO_SHOW),first.length,_on('_wloAll'),0,'wlo-all')}
      ${other.length?`<h3 class="wlo-h"><button type="button" class="wt-fold" aria-expanded="${!!g.oth}" data-on-click="${_on('_wloOth')}">${t('wloOther')} (${other.length}) ${_artIcon('chev',12)}</button></h3>${g.oth?`<ul class="rem-list">${other.map(row).join('')}</ul>`:''}`:''}`:`<div class="am-meta">${t('wloNobody')}</div>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_wlo_bd",_EV,_EL)}"><div class="confirm-box seg-dlg rem-dlg" role="dialog" aria-modal="true" aria-labelledby="wlo-title">
    <div class="bdg-head"><h2 class="bdg-title" id="wlo-title">${esc(t('wloTitle').replace('{0}',_evName(sess)+' '+shortDate(sess.session_date||sess.id)))}</h2><button type="button" class="bdg-x x-close" data-on-click="${_on("_wloClose")}" aria-label="${esc(t('closeBtn'))}"${dis}>&times;</button></div>
    <div class="seg-body"><div class="am-meta" aria-live="polite">${esc(t('wloSummary').replace('{0}',claim&&g.offers?Math.max(0,free-live.length):free).replace('{1}',line.length))}</div>
    <div class="am-meta">${_tnk(claim?'wloHintClaim':'wloHintStaff',_wlClaimMin()).replace('{0}',String(_wlClaimMin()))}</div>
    ${shut?`<div class="wt-shut" role="status">${_artIcon('lock',14)} ${t('wtNoMoreOn')} <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_wtReopen')}"${dis}>${t('reopenBtn')}</button></div>`:''}
    ${given?`<ul class="rem-list">${given}</ul>`:''}${offersHtml}${lineHtml}${g.err?`<div class="am-meta" role="alert">${t('errConnection')} <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_wloLoad",g.sid)}"${dis}>${t('retryBtn')}</button></div>`:''}</div>
    <div class="chrome-dact">${shut||!line.length?'':`<button type="button" class="btn-secondary wt-nomore" data-on-click="${_on('_wtNoMore')}"${dis}>${t('wtNoMore')}</button>`}<button type="button" class="btn-secondary" data-on-click="${_on("_wloClose")}"${dis}>${t('closeBtn')}</button></div>
  </div></div>`;
  g.sig=_wtSig(g.sid);
  // read again once the first offer still open runs out: it leaves the list, and the place shows as it is then
  clearTimeout(S._wloT);const nx=live.reduce((a,o)=>Math.min(a,Date.parse(o.expires_at)),Infinity);
  if(nx<Infinity)S._wloT=setTimeout(()=>{if(S._wlo===g)_wloLoad(g.sid);},Math.max(1000,nx-Date.now()+1000));
}
// The rider's own bike type has a place (or the session does not count it); the first other type they would take that has one.
function _wloOwn(s,e){const l=_needsBike(s)?_capLeft(s,e.typePreference):null;return l==null||l>0;}
function _wloAlso(s,e){return Object.keys(e.wlAlso||{}).find(ty=>!_typeClosed(s,ty)&&_capLeft(s,ty)>0)||'';}
// The dialog follows what other desks and the riders do while it is open (renderStaffQueue calls it).
function _wtSig(sid){const s=_sessGet(sid)||{};return[_wlFree(sid),s.wl_closed_at||'',..._wlLine(sid).map(e=>[e.id,e.hereAt||'',e.hereOk,e.typePreference,_orTxt(e)].join())].join('|');}
function _wloAll(){const g=S._wlo;if(!g)return;g.all=true;_wloPaint();const x=document.querySelectorAll('#confirm-modal .rem-list .btn-primary')[WLO_SHOW];if(x)try{x.focus({preventScroll:true});}catch(_){}}
function _wloOth(){const g=S._wlo;if(!g)return;g.oth=!g.oth;_wloPaint();const b=document.querySelector('#confirm-modal .wt-fold');if(b)b.focus({preventScroll:true});}
function _wtFold(){const g=S._wlo;if(!g)return;g.fold=!g.fold;_wloPaint();const b=document.querySelector('#confirm-modal .wt-fold');if(b)b.focus({preventScroll:true});}
// Here, or not after all: for a rider without a phone, or one who went home.
async function _wtTick(id){
  const g=S._wlo,e=_qGet(id);if(!g||g.busy||!e||e.status!=='waitlist')return;
  const at=e.hereAt?null:new Date().toISOString();
  g.busy=true;_wloPaint();
  try{
    const r=await sb.from('queue_entries').update({here_at:at,here_ok:null}).eq('id',id).eq('status','waitlist').select('id').then(x=>x,x=>({error:x}));
    if(_writeErr(r,'here'))return;
    if(!_landed(r)){await _lostRace();return;}
    const n=_qGet(id);if(n){n.hereAt=at;n.hereOk=null;}
  }finally{g.busy=false;if(S._wlo===g)_wloPaint();renderStaffQueue();}
}
// No more places (the owner's pick 18, 2026-12-25): the waitlist gives and offers nothing more, and the session reads Full, no waitlist.
// Its waiting riders read No place opened, with the next night. Asked once; the undo and Re-open bring both back.
async function _wtNoMore(){
  const g=S._wlo,s=g&&_sessGet(g.sid);if(!s||g.busy)return;
  const sid=g.sid;S._wlo=null;
  if(!await askConfirm({title:t('wtNoMore'),body:esc(t('wtNoMoreQ')),confirmLabel:t('wtNoMore'),confirmClass:'btn-red'})){openWlOffers(sid);return;}
  // the session as it is now: the copy from before the question took a time or places another desk changed meanwhile back with it
  let n;try{n=await sb.from('sessions').select('*').eq('id',sid).maybeSingle();}catch(e){n={error:e};}
  if(n.error||!n.data){toast(t('errConnection'),'error');return;}
  const now=n.data,was={status:now.status,...('draft' in now?{draft:!!now.draft}:{}),...('opens_at' in now?{opens_at:now.opens_at||null}:{})},had=!!(parseSlots(now.bike_slots)||{})._fbk;
  if(_writeErr(await sb.from('sessions').update({wl_closed_at:new Date().toISOString(),status:'closed',bike_slots:JSON.stringify(_fbkSlots(now,true))}).eq('id',sid),'no more places'))return;
  await _sessReload([sid]);renderStaffQueue();toast(t('wtNoMoreOn'));
  pushUndo(_lgw(()=>`${t('wtNoMore')} · ${shortDate(s.session_date||sid)}`),async()=>{
    const r=await sb.from('sessions').select('bike_slots').eq('id',sid).maybeSingle();if(r.error||!r.data){toast(t('errConnection'),'error');return false;}
    if(_writeErr(await sb.from('sessions').update({...was,bike_slots:JSON.stringify(_fbkSlots(r.data,had)),wl_closed_at:null}).eq('id',sid),'undo no more places'))return false;
    await _sessReload([sid]);await loadDataLight();renderStaffQueue(); // the waitlist moves again: whoever got a place shows
  });
}
async function _wtReopen(){const g=S._wlo;if(!g||g.busy)return;const sid=g.sid;g.busy=true;_wloPaint();try{await toggleSession(sid,'open');await loadDataLight();}finally{g.busy=false;if(S._wlo===g)_wloPaint();}}
// The places staff's pick can take (bug hunt 2026-11-10): in 'claim' the ones out on another rider's open offer are
// that rider's until it ends, as the database's _wl_offer_fill counts them, and nothing is free while the offers are read.
function _wloRoom(g,id){return _wlMode()!=='claim'?_wlFree(g.sid):g.offers===null?0:_wlFree(g.sid)-_wlOffLive(g.offers,null,id).length;}
function _wlClaimMin(){const n=Number(_biz('wl_claim_min',30));return Number.isInteger(n)&&n>=5&&n<=720?n:30;}
// Give the place now: the promotion _autoPromoteOldestWaitlist makes in 'auto', for the rider staff chose.
// ty: the other type they would take, where their own has no place (staff_give_also, 20261227140000): type and place in one write, or neither.
async function _wloGive(id,ty){
  const g=S._wlo;if(!g||g.busy)return;let e=_qGet(id);if(!e||e.status!=='waitlist')return;
  if(_wloRoom(g,id)<=0){toast(t('wloFull'),'info');_wloPaint();return;}
  g.busy=true;_wloPaint();
  try{
    // The places as the server holds them now, read just before the write (bug hunt 2026-11-18): another desk's Give, or
    // an offer the server made on a rider's own cancel, took a place this dialog still counted free.
    await loadDataLight();if(_wlMode()==='claim'){await _wloLoad(g.sid);if(g.err)return;} // offers unknown: the dialog says the connection
    e=_qGet(id);if(!e||e.status!=='waitlist'){await _lostRace();return;}
    if(_wloRoom(g,id)<=0){toast(t('wloFull'),'info');return;}
    // The database gives it, counting the places under the ride's promotion lock (bug hunt 2026-11-18, app33-3: staff_give_spot):
    // two desks never both give the last place. Where it is missing, the update as before.
    const was=ty&&{type_preference:e.typePreference,size:e.size||'',price:e.price,wl_also:e.wlAlso||null};
    let r;try{r=await(ty?sb.rpc('staff_give_also',{p_session_id:g.sid,p_booking_id:id,p_type:ty}):sb.rpc('staff_give_spot',{p_session_id:g.sid,p_booking_id:id}));}catch(er){r={error:er};}
    if(ty&&r.error&&_rpcAbsent(r.error)){toast(t('dbPending'),'info');return;}
    if(ty&&!r.error&&r.data&&r.data.ok)Object.assign(e,{typePreference:r.data.type,size:r.data.size,price:r.data.price,wlAlso:null});
    if(r.error&&_rpcAbsent(r.error))r=await sb.from('queue_entries').update({status:'waiting'}).eq('id',id).eq('status','waitlist').select('id');
    else if(r.error&&/NO_PLACE/.test(String(r.error.message||''))){toast(t('wloFull'),'info');_wloLoad(g.sid);return;} // as _wloOffer
    else if(r.error&&/NOT_WAITLISTED/.test(String(r.error.message||''))){await _lostRace();return;}
    else if(!r.error)r={data:r.data&&r.data.ok?[{id}]:[],error:null};
    if(_writeErr(r,'promote from waitlist'))return;
    if(!_landed(r)){await _lostRace();return;}
    e.status='waiting';S.queue=(S.queue||[]).slice();
    await _consumeAddonsOnEnter(e);
    if(VAPID_PUBLIC_KEY)pushNotify(e.customerId,t('pushPromotedTitle'),t('pushPromotedBody').replace('{0}',e.queueNum),'/','booking-'+e.id); // a push only once the site sends them
    g.given.push(e);
    g.offers=(g.offers||[]).filter(o=>o.booking_id!==id); // the database closed this rider's offer; its Send would invite a claim of a place they hold (bug hunt 2026-10-28)
    logAction(_lgw(()=>`${t('wloGive')}: #${e.queueNum} ${e.name}`));
    toast(t('toastPromoted'),'success');
    pushUndo(_lgw(()=>`${t('wloGive')} · ${e.name}`),async()=>{
      const u=await sb.from('queue_entries').update({status:'waitlist',...(was||{})}).eq('id',id).eq('status','waiting').select('id');
      if(_writeErr(u,'undo')||!_landed(u)){await loadDataLight();renderStaffQueue();return false;}
      await _restockAddonsOnExit(e);
      await loadDataLight();renderStaffQueue();
    },{k:'promote',e:'booking',id});
    await loadDataLight();
  }finally{g.busy=false;renderStaffQueue();_wloPaint();}
}
// The Given row's WhatsApp was tapped: that rider is told, and their row's Tell them goes (bug hunt 2026-11-18).
function _wloTold(id){(S._ptGone=S._ptGone||{})[id]=1;setTimeout(()=>{if(S.view==='staff'&&S.staffTab==='queue')renderStaffQueue();},0);}
// Offer the place with a timed link (staff_offer_spot); the dialog then shows it with its Send.
async function _wloOffer(id){
  const g=S._wlo;if(!g||g.busy)return;
  if(_wloRoom(g,id)<=0){toast(t('wloFull'),'info');_wloPaint();return;} // the place is out on another offer (bug hunt 2026-11-10)
  g.busy=true;_wloPaint();
  let r;try{r=await sb.rpc('staff_offer_spot',{p_session_id:g.sid,p_booking_id:id||null});}catch(e){r={error:e};}
  g.busy=false;
  if(r.error){
    if(_rpcAbsent(r.error)){S._wlNoDb=true;toast(t('dbPending'),'info');_wloPaint();return;}
    if(/NO_PLACE/.test(String(r.error.message||''))){toast(t('wloFull'),'info');_wloLoad(g.sid);return;} // the database counts the places as _wloRoom does
    _writeErr(r,'offer a place');_wloPaint();return;
  }
  const o=r.data;
  if(o&&o.id&&g.by!=null&&!(g.offers||[]).some(x=>x.id===o.id)){(S._wlOffOf=S._wlOffOf||{})[g.by]=[o.id];g.by=null;} // that booking's undo takes it back (_wlOffBack)
  if(o&&o.id){g.offers=(g.offers||[]).filter(x=>x.id!==o.id).concat([{...o,sent_at:null}]);logAction(_lgw(()=>t('wloOfferLog').replace('{0}',((_qGet(o.booking_id)||{}).name)||'')));}
  _wloPaint();
}
async function _wloSend(oid){
  const g=S._wlo;if(!g)return;const o=(g.offers||[]).find(x=>x.id===oid);if(!o)return;
  // ended while the dialog was up (bug hunt 2026-11-10): a link that can only answer EXPIRED is not sent, and the list is read again
  if(!(Date.parse(o.expires_at)>Date.now())){g.offers=(g.offers||[]).filter(x=>x.id!==oid);toast(t('wlcLateTitle'),'info');_wloPaint();_wloLoad(g.sid);return;}
  const e=_qGet(o.booking_id),sess=_sessGet(g.sid);if(!e||!sess)return;
  const ph=_remPhone(e);if(!ph)return;const lang=_remLangOf(e);
  const mins=Math.max(1,Math.round((Date.parse(o.expires_at)-Date.now())/6e4));
  try{window.open('https://wa.me/'+ph+'?text='+encodeURIComponent(_remText('wl_offer',e,sess,lang,{minutes:String(mins),claim_link:CA_SITE+'/?claim='+o.token+'&lang='+encodeURIComponent(lang)})),'_blank','noopener');}catch(_){}
  _piiLog(e.customerId,e.id,['phone'],'whatsapp');_waLog('https://wa.me/'+ph,{t:'wl_offer',b:e.id}); // the shared log's WhatsApp line (s10b)
  if(VAPID_PUBLIC_KEY)pushNotify(e.customerId,t('wloPushTitle'),_tnk('wloPushBody',mins).replace('{0}',String(mins)),'/?claim='+o.token,'offer-'+o.id);
  if(!o.sent_at){const at=new Date().toISOString();if(!await _wr(sb.from('waitlist_offers').update({sent_at:at}).eq('id',o.id),'offer sent'))o.sent_at=at;}
  _wloPaint();
}
async function _wloWithdraw(oid){
  const g=S._wlo;if(!g||g.busy)return;
  g.busy=true;_wloPaint();let r;
  try{
    try{r=await sb.from('waitlist_offers').update({status:'cancelled'}).eq('id',oid).eq('status','open').select('id');}catch(er){r={error:er};}
    if(_writeErr(r,'withdraw offer'))return;
    // No row changed: the rider claimed it, or it ended, a moment before (bug hunt 2026-12-09). Said, and read again, not shown as withdrawn.
    if(!_landed(r)){await loadDataLight();renderStaffQueue();toast(t('errChangedElsewhere'),'warning');}
    else g.offers=(g.offers||[]).filter(x=>x.id!==oid);
    await _wloLoad(g.sid); // the free places and Next up as the server holds them now
  }finally{g.busy=false;if(S._wlo===g)_wloPaint();}
}

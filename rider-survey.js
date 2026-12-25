// Surveys, the rider's page (the user, 2026-12-07: "create a new survey section in the staff website to ask customers and
// all accounts to fill them ... i want it to be featured the same way the new collection is featured and show a skippable
// pop up the first time it shows for the customers, the survey i am gonna give you is going to include 2 different versions
// one for community members and the other for the rest"; migration 20261208100000). One centred pop-up, opened from the
// home's pinned card, the once-per-person pop-up, the sign-in page's card or the address /survey[/<id>] (app.src.html
// _svyOpen):
//   - the intro: the survey's title and words, how many questions and about how long, the consent line (answers are linked
//     to the account, or reach the team without the name; optional; who sees them) with the Privacy Notice, Start;
//   - the questions, one a screen (layout steps) or all on one page (layout page): single, multi (with its most picks),
//     dropdown, yes or no, a scale drawn as numbered buttons with its two end labels (the row follows the page's reading
//     direction, the stored value is the same), 0 to 10 in two rows on a narrow phone, drawn stars, a short or long text,
//     a number, a ranking made by tapping and moved by up and down buttons, a note. Other with its text, Prefer not to
//     say. Nothing is required unless the survey says so; an optional question has a quiet Skip. A question's show_if is
//     honoured; a shuffled list is in the same order for the same person every time;
//   - answers are kept as the rider goes (customer_survey_save, p_done false) and the page reopens at the first question
//     without an answer; Send, then the survey's thank-you;
//   - a sent survey reopened shows the answers, read only, or Change my answers when the survey allows it;
//   - a closed survey's result note ("You said, we did"); every refusal in words.
// The server checks every answer again (customer_survey_save). The questions come in English and Arabic (staff write
// them); the page's own words are in eleven languages (SVY_T). A file of its own, fetched when first opened; the build
// stamps its address (SVY_V). What it takes from the page comes in window._svyDeps (app.src.html _svyLoad).
// Hand-written, not generated. The staff Surveys section's Preview draws the same markup and classes: keep them in step.
/* global S, sb, esc, _on, _EL, _EV, _P */
const SVY_LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh'];
const SVY_T = {
  title: ['Survey', 'استبيان', 'Enquête', 'Encuesta', 'Inquérito', 'سروے', 'सर्वे', 'Survey', 'सर्वेक्षण', 'জরিপ', 'Tinjauan'],
  close: ['Close', 'إغلاق', 'Fermer', 'Cerrar', 'Fechar', 'بند کریں', 'बंद करें', 'Isara', 'बन्द गर्नुहोस्', 'বন্ধ করুন', 'Tutup'],
  loadErr: ['Could not load the survey. Check your connection and try again.', 'تعذّر تحميل الاستبيان. يُرجى التحقق من الاتصال والمحاولة مرة أخرى.', "Impossible de charger l'enquête. Vérifiez votre connexion et réessayez.", 'No se pudo cargar la encuesta. Revisa tu conexión e inténtalo de nuevo.', 'Não foi possível carregar o inquérito. Verifique a ligação e tente novamente.', 'سروے لوڈ نہیں ہو سکا۔ اپنا کنکشن چیک کریں اور دوبارہ کوشش کریں۔', 'सर्वे लोड नहीं हो सका। अपना कनेक्शन जाँचें और फिर कोशिश करें।', 'Hindi ma-load ang survey. Tingnan ang koneksyon at subukan muli.', 'सर्वेक्षण लोड हुन सकेन। आफ्नो जडान जाँचेर फेरि प्रयास गर्नुहोस्।', 'জরিপ লোড করা যায়নি। সংযোগ দেখে আবার চেষ্টা করুন।', 'Tinjauan tidak dapat dimuatkan. Semak sambungan anda dan cuba lagi.'],
  retry: ['Try again', 'إعادة المحاولة', 'Réessayer', 'Reintentar', 'Tentar novamente', 'دوبارہ کوشش کریں', 'फिर कोशिश करें', 'Subukan muli', 'फेरि प्रयास गर्नुहोस्', 'আবার চেষ্টা করুন', 'Cuba lagi'],
  start: ['Start', 'بدء', 'Commencer', 'Empezar', 'Começar', 'شروع کریں', 'शुरू करें', 'Simulan', 'सुरु गर्नुहोस्', 'শুরু করুন', 'Mula'],
  next: ['Next', 'التالي', 'Suivant', 'Siguiente', 'Seguinte', 'اگلا', 'आगे', 'Susunod', 'अर्को', 'পরবর্তী', 'Seterusnya'],
  back: ['Back', 'السابق', 'Retour', 'Atrás', 'Voltar', 'پیچھے', 'पीछे', 'Bumalik', 'पछाडि', 'পেছনে', 'Kembali'],
  skip: ['Skip', 'تخطٍّ', 'Passer', 'Omitir', 'Saltar', 'چھوڑیں', 'छोड़ें', 'Laktawan', 'छोड्नुहोस्', 'বাদ দিন', 'Langkau'],
  send: ['Send', 'إرسال', 'Envoyer', 'Enviar', 'Enviar', 'بھیجیں', 'भेजें', 'Ipadala', 'पठाउनुहोस्', 'পাঠান', 'Hantar'],
  sending: ['Sending…', 'جارٍ الإرسال…', 'Envoi…', 'Enviando…', 'A enviar…', 'بھیجا جا رہا ہے…', 'भेजा जा रहा है…', 'Ipinapadala…', 'पठाउँदै…', 'পাঠানো হচ্ছে…', 'Menghantar…'],
  done: ['Done', 'تم', 'Terminé', 'Listo', 'Concluído', 'ہو گیا', 'हो गया', 'Tapos', 'भयो', 'হয়ে গেছে', 'Selesai'],
  meta: ['{0} questions · about {1} min', '{0} أسئلة · نحو {1} د', '{0} questions · environ {1} min', '{0} preguntas · unos {1} min', '{0} perguntas · cerca de {1} min', '{0} سوالات · تقریباً {1} منٹ', '{0} सवाल · लगभग {1} मिनट', '{0} tanong · mga {1} min', '{0} प्रश्न · लगभग {1} मिनेट', '{0}টি প্রশ্ন · প্রায় {1} মিনিট', '{0} soalan · kira-kira {1} min'],
  consent: ['Your answers are linked to your account and seen by our team. Answering is optional, and you can skip any question.', 'إجاباتك مرتبطة بحسابك ويراها فريقنا. الإجابة اختيارية، ويمكنك تخطي أي سؤال.', 'Vos réponses sont liées à votre compte et vues par notre équipe. Répondre est facultatif et vous pouvez passer toute question.', 'Tus respuestas quedan vinculadas a tu cuenta y las ve nuestro equipo. Responder es opcional y puedes omitir cualquier pregunta.', 'As suas respostas ficam ligadas à sua conta e são vistas pela nossa equipa. Responder é opcional e pode saltar qualquer pergunta.', 'آپ کے جوابات آپ کے اکاؤنٹ سے منسلک ہیں اور ہماری ٹیم انہیں دیکھتی ہے۔ جواب دینا اختیاری ہے، اور آپ کوئی بھی سوال چھوڑ سکتے ہیں۔', 'आपके जवाब आपके खाते से जुड़े हैं और हमारी टीम उन्हें देखती है। जवाब देना वैकल्पिक है, और आप कोई भी सवाल छोड़ सकते हैं।', 'Naka-link sa account mo ang mga sagot mo at nakikita ng aming team. Opsyonal ang pagsagot, at puwede mong laktawan ang anumang tanong.', 'तपाईंका उत्तरहरू तपाईंको खातासँग जोडिएका छन् र हाम्रो टोलीले हेर्छ। उत्तर दिनु ऐच्छिक हो, र कुनै पनि प्रश्न छोड्न सक्नुहुन्छ।', 'আপনার উত্তরগুলো আপনার অ্যাকাউন্টের সাথে যুক্ত এবং আমাদের টিম দেখে। উত্তর দেওয়া ঐচ্ছিক, আর যেকোনো প্রশ্ন বাদ দিতে পারেন।', 'Jawapan anda dipautkan ke akaun anda dan dilihat oleh pasukan kami. Menjawab adalah pilihan, dan anda boleh langkau mana-mana soalan.'],
  consentAnon: ['Your answers reach our team without your name. Answering is optional, and you can skip any question.', 'تصل إجاباتك إلى فريقنا بدون اسمك. الإجابة اختيارية، ويمكنك تخطي أي سؤال.', 'Vos réponses parviennent à notre équipe sans votre nom. Répondre est facultatif et vous pouvez passer toute question.', 'Tus respuestas llegan a nuestro equipo sin tu nombre. Responder es opcional y puedes omitir cualquier pregunta.', 'As suas respostas chegam à nossa equipa sem o seu nome. Responder é opcional e pode saltar qualquer pergunta.', 'آپ کے جوابات آپ کے نام کے بغیر ہماری ٹیم تک پہنچتے ہیں۔ جواب دینا اختیاری ہے، اور آپ کوئی بھی سوال چھوڑ سکتے ہیں۔', 'आपके जवाब आपके नाम के बिना हमारी टीम तक पहुँचते हैं। जवाब देना वैकल्पिक है, और आप कोई भी सवाल छोड़ सकते हैं।', 'Nakakarating sa aming team ang mga sagot mo nang wala ang pangalan mo. Opsyonal ang pagsagot, at puwede mong laktawan ang anumang tanong.', 'तपाईंका उत्तरहरू तपाईंको नाम बिना हाम्रो टोलीमा पुग्छन्। उत्तर दिनु ऐच्छिक हो, र कुनै पनि प्रश्न छोड्न सक्नुहुन्छ।', 'আপনার উত্তরগুলো আপনার নাম ছাড়াই আমাদের টিমের কাছে পৌঁছায়। উত্তর দেওয়া ঐচ্ছিক, আর যেকোনো প্রশ্ন বাদ দিতে পারেন।', 'Jawapan anda sampai kepada pasukan kami tanpa nama anda. Menjawab adalah pilihan, dan anda boleh langkau mana-mana soalan.'],
  privacy: ['Privacy Notice', 'إشعار الخصوصية', 'Avis de confidentialité', 'Aviso de privacidad', 'Aviso de privacidade', 'رازداری کا نوٹس', 'गोपनीयता सूचना', 'Abiso sa Privacy', 'गोपनीयता सूचना', 'গোপনীয়তা বিজ্ঞপ্তি', 'Notis Privasi'],
  required: ['Required', 'مطلوب', 'Obligatoire', 'Obligatoria', 'Obrigatória', 'لازمی', 'ज़रूरी', 'Kailangan', 'आवश्यक', 'আবশ্যক', 'Wajib'],
  errReq: ['Please answer this question.', 'يُرجى الإجابة عن هذا السؤال.', 'Veuillez répondre à cette question.', 'Responde a esta pregunta, por favor.', 'Responda a esta pergunta, por favor.', 'براہ کرم اس سوال کا جواب دیں۔', 'कृपया इस सवाल का जवाब दें।', 'Pakisagot ang tanong na ito.', 'कृपया यो प्रश्नको उत्तर दिनुहोस्।', 'অনুগ্রহ করে এই প্রশ্নের উত্তর দিন।', 'Sila jawab soalan ini.'],
  errInvalid: ['This answer is not valid. Please check it.', 'هذه الإجابة غير صالحة. يُرجى مراجعتها.', "Cette réponse n'est pas valide. Veuillez la vérifier.", 'Esta respuesta no es válida. Revísala, por favor.', 'Esta resposta não é válida. Verifique-a, por favor.', 'یہ جواب درست نہیں۔ براہ کرم اسے دیکھ لیں۔', 'यह जवाब सही नहीं है। कृपया इसे जाँचें।', 'Hindi wasto ang sagot na ito. Pakisuri.', 'यो उत्तर मान्य छैन। कृपया जाँच्नुहोस्।', 'এই উত্তরটি সঠিক নয়। অনুগ্রহ করে দেখে নিন।', 'Jawapan ini tidak sah. Sila semak.'],
  errMax: ['Choose up to {0}.', 'يمكن اختيار حتى {0}.', "Choisissez jusqu'à {0}.", 'Elige hasta {0}.', 'Escolha até {0}.', 'زیادہ سے زیادہ {0} چنیں۔', 'अधिकतम {0} चुनें।', 'Pumili ng hanggang {0}.', 'बढीमा {0} छान्नुहोस्।', 'সর্বোচ্চ {0}টি বেছে নিন।', 'Pilih sehingga {0}.'],
  errRange: ['Enter a number from {0} to {1}.', 'يُرجى إدخال رقم من {0} إلى {1}.', 'Saisissez un nombre de {0} à {1}.', 'Escribe un número de {0} a {1}.', 'Introduza um número de {0} a {1}.', '{0} سے {1} تک کا نمبر لکھیں۔', '{0} से {1} तक की संख्या लिखें।', 'Maglagay ng numero mula {0} hanggang {1}.', '{0} देखि {1} सम्मको संख्या लेख्नुहोस्।', '{0} থেকে {1} পর্যন্ত একটি সংখ্যা লিখুন।', 'Masukkan nombor dari {0} hingga {1}.'],
  yes: ['Yes', 'نعم', 'Oui', 'Sí', 'Sim', 'ہاں', 'हाँ', 'Oo', 'हो', 'হ্যাঁ', 'Ya'],
  no: ['No', 'لا', 'Non', 'No', 'Não', 'نہیں', 'नहीं', 'Hindi', 'होइन', 'না', 'Tidak'],
  other: ['Other', 'أخرى', 'Autre', 'Otra', 'Outra', 'دیگر', 'अन्य', 'Iba pa', 'अन्य', 'অন্যান্য', 'Lain-lain'],
  otherText: ['Your answer', 'إجابتك', 'Votre réponse', 'Tu respuesta', 'A sua resposta', 'آپ کا جواب', 'आपका जवाब', 'Ang sagot mo', 'तपाईंको उत्तर', 'আপনার উত্তর', 'Jawapan anda'],
  pnts: ['Prefer not to say', 'أفضّل عدم الإجابة', 'Je préfère ne pas répondre', 'Prefiero no decirlo', 'Prefiro não dizer', 'بتانا نہیں چاہتا/چاہتی', 'बताना नहीं चाहता/चाहती', 'Mas gustong hindi sabihin', 'भन्न चाहन्नँ', 'বলতে চাই না', 'Tidak mahu nyatakan'],
  choose: ['Choose…', 'اختيار…', 'Choisir…', 'Elegir…', 'Escolher…', 'چنیں…', 'चुनें…', 'Pumili…', 'छान्नुहोस्…', 'বেছে নিন…', 'Pilih…'],
  ofN: ['{0} of {1}', '{0} من {1}', '{0} sur {1}', '{0} de {1}', '{0} de {1}', '{1} میں سے {0}', '{1} में से {0}', '{0} sa {1}', '{1} मध्ये {0}', '{1}-এর মধ্যে {0}', '{0} daripada {1}'],
  up: ['Move up', 'تحريك لأعلى', 'Monter', 'Subir', 'Subir', 'اوپر کریں', 'ऊपर करें', 'Itaas', 'माथि सार्नुहोस्', 'উপরে নিন', 'Naikkan'],
  down: ['Move down', 'تحريك لأسفل', 'Descendre', 'Bajar', 'Descer', 'نیچے کریں', 'नीचे करें', 'Ibaba', 'तल सार्नुहोस्', 'নিচে নিন', 'Turunkan'],
  remove: ['Remove', 'إزالة', 'Retirer', 'Quitar', 'Remover', 'ہٹائیں', 'हटाएँ', 'Alisin', 'हटाउनुहोस्', 'সরান', 'Buang'],
  thanks: ['Thank you', 'شكرًا لك', 'Merci', 'Gracias', 'Obrigado', 'شکریہ', 'धन्यवाद', 'Salamat', 'धन्यवाद', 'ধন্যবাদ', 'Terima kasih'],
  thanksText: ['Your answers are in. Thank you for helping us improve.', 'وصلتنا إجاباتك. شكرًا لمساعدتنا على التحسّن.', 'Vos réponses sont enregistrées. Merci de nous aider à nous améliorer.', 'Hemos recibido tus respuestas. Gracias por ayudarnos a mejorar.', 'Recebemos as suas respostas. Obrigado por nos ajudar a melhorar.', 'آپ کے جوابات مل گئے۔ بہتر بننے میں مدد کا شکریہ۔', 'आपके जवाब मिल गए। बेहतर बनने में मदद के लिए धन्यवाद।', 'Natanggap na ang mga sagot mo. Salamat sa pagtulong sa aming gumanda pa.', 'तपाईंका उत्तरहरू प्राप्त भए। सुधार गर्न मद्दत गर्नुभएकोमा धन्यवाद।', 'আপনার উত্তর পেয়েছি। আমাদের আরও ভালো হতে সাহায্য করার জন্য ধন্যবাদ।', 'Jawapan anda telah diterima. Terima kasih kerana membantu kami bertambah baik.'],
  yours: ['Your answers', 'إجاباتك', 'Vos réponses', 'Tus respuestas', 'As suas respostas', 'آپ کے جوابات', 'आपके जवाब', 'Mga sagot mo', 'तपाईंका उत्तरहरू', 'আপনার উত্তর', 'Jawapan anda'],
  edit: ['Change my answers', 'تعديل إجاباتي', 'Modifier mes réponses', 'Cambiar mis respuestas', 'Alterar as minhas respostas', 'میرے جوابات بدلیں', 'मेरे जवाब बदलें', 'Baguhin ang mga sagot ko', 'मेरा उत्तर बदल्नुहोस्', 'আমার উত্তর বদলান', 'Tukar jawapan saya'],
  noAnswer: ['Not answered', 'لم تتم الإجابة', 'Sans réponse', 'Sin respuesta', 'Sem resposta', 'جواب نہیں دیا', 'जवाब नहीं दिया', 'Walang sagot', 'उत्तर दिइएको छैन', 'উত্তর দেওয়া হয়নি', 'Tidak dijawab'],
  signIn: ['Sign in to start', 'تسجيل الدخول للبدء', 'Connectez-vous pour commencer', 'Inicia sesión para empezar', 'Inicie sessão para começar', 'شروع کرنے کے لیے سائن اِن کریں', 'शुरू करने के लिए साइन इन करें', 'Mag-sign in para magsimula', 'सुरु गर्न साइन इन गर्नुहोस्', 'শুরু করতে সাইন ইন করুন', 'Log masuk untuk mula'],
  outKick: ['You said, we did', 'رأيكم، وما فعلناه', 'Vous avez dit, nous avons fait', 'Dijiste, hicimos', 'Disseram, fizemos', 'آپ نے کہا، ہم نے کیا', 'आपने कहा, हमने किया', 'Sinabi ninyo, ginawa namin', 'तपाईंले भन्नुभयो, हामीले गर्‍यौं', 'আপনারা বলেছেন, আমরা করেছি', 'Anda cakap, kami buat'],
  eClosed: ['This survey has closed.', 'انتهى هذا الاستبيان.', 'Cette enquête est terminée.', 'Esta encuesta ha terminado.', 'Este inquérito terminou.', 'یہ سروے بند ہو چکا ہے۔', 'यह सर्वे बंद हो चुका है।', 'Sarado na ang survey na ito.', 'यो सर्वेक्षण बन्द भइसकेको छ।', 'এই জরিপটি বন্ধ হয়ে গেছে।', 'Tinjauan ini telah ditutup.'],
  eAudience: ['This survey is not for your account.', 'هذا الاستبيان ليس لحسابك.', "Cette enquête n'est pas destinée à votre compte.", 'Esta encuesta no es para tu cuenta.', 'Este inquérito não se destina à sua conta.', 'یہ سروے آپ کے اکاؤنٹ کے لیے نہیں ہے۔', 'यह सर्वे आपके खाते के लिए नहीं है।', 'Hindi para sa account mo ang survey na ito.', 'यो सर्वेक्षण तपाईंको खाताका लागि होइन।', 'এই জরিপটি আপনার অ্যাকাউন্টের জন্য নয়।', 'Tinjauan ini bukan untuk akaun anda.'],
  eNone: ['This survey is not available.', 'هذا الاستبيان غير متاح.', "Cette enquête n'est pas disponible.", 'Esta encuesta no está disponible.', 'Este inquérito não está disponível.', 'یہ سروے دستیاب نہیں ہے۔', 'यह सर्वे उपलब्ध नहीं है।', 'Hindi available ang survey na ito.', 'यो सर्वेक्षण उपलब्ध छैन।', 'এই জরিপটি পাওয়া যাচ্ছে না।', 'Tinjauan ini tidak tersedia.'],
  eDone: ['You have already answered this survey.', 'سبقت الإجابة عن هذا الاستبيان.', 'Vous avez déjà répondu à cette enquête.', 'Ya has respondido a esta encuesta.', 'Já respondeu a este inquérito.', 'آپ اس سروے کا جواب پہلے ہی دے چکے ہیں۔', 'आप इस सर्वे का जवाब पहले ही दे चुके हैं।', 'Nasagutan mo na ang survey na ito.', 'तपाईंले यो सर्वेक्षणको उत्तर दिइसक्नुभएको छ।', 'আপনি এই জরিপের উত্তর আগেই দিয়েছেন।', 'Anda sudah menjawab tinjauan ini.'],
  eRate: ['Too many saves. Please try again in a while.', 'محاولات حفظ كثيرة. يُرجى المحاولة بعد قليل.', "Trop d'enregistrements. Réessayez dans un moment.", 'Demasiados guardados. Inténtalo de nuevo en un rato.', 'Demasiadas gravações. Tente novamente daqui a pouco.', 'بہت زیادہ بار محفوظ کیا گیا۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔', 'बहुत बार सहेजा गया। थोड़ी देर बाद फिर कोशिश करें।', 'Masyadong maraming pag-save. Subukan muli maya-maya.', 'धेरै पटक बचत गरियो। केही बेरपछि फेरि प्रयास गर्नुहोस्।', 'অনেকবার সেভ করা হয়েছে। একটু পরে আবার চেষ্টা করুন।', 'Terlalu banyak simpanan. Cuba lagi sebentar lagi.'],
  eSignin: ['Please sign in again.', 'يُرجى تسجيل الدخول مرة أخرى.', 'Veuillez vous reconnecter.', 'Vuelve a iniciar sesión, por favor.', 'Inicie sessão novamente, por favor.', 'براہ کرم دوبارہ سائن اِن کریں۔', 'कृपया फिर से साइन इन करें।', 'Mag-sign in muli.', 'कृपया फेरि साइन इन गर्नुहोस्।', 'অনুগ্রহ করে আবার সাইন ইন করুন।', 'Sila log masuk semula.'],
  leaveQ: ['Leave without sending your answers?', 'المغادرة دون إرسال إجاباتك؟', 'Partir sans envoyer vos réponses ?', '¿Salir sin enviar tus respuestas?', 'Sair sem enviar as suas respostas?', 'کیا اپنے جوابات بھیجے بغیر چھوڑنا چاہتے ہیں؟', 'क्या अपने जवाब भेजे बिना छोड़ना है?', 'Umalis nang hindi ipinapadala ang mga sagot mo?', 'उत्तरहरू नपठाई छोड्ने हो?', 'উত্তর না পাঠিয়ে চলে যাবেন?', 'Keluar tanpa menghantar jawapan anda?'],
  eKeep: ['Your latest answers could not be kept. Check your connection and try again.', 'تعذّر حفظ آخر إجاباتك. يُرجى التحقق من الاتصال والمحاولة مرة أخرى.', "Vos dernières réponses n'ont pas pu être enregistrées. Vérifiez votre connexion et réessayez.", 'No se pudieron guardar tus últimas respuestas. Revisa tu conexión e inténtalo de nuevo.', 'Não foi possível guardar as suas últimas respostas. Verifique a ligação e tente novamente.', 'آپ کے تازہ جوابات محفوظ نہیں ہو سکے۔ اپنا کنکشن چیک کریں اور دوبارہ کوشش کریں۔', 'आपके नए जवाब सहेजे नहीं जा सके। अपना कनेक्शन जाँचें और फिर कोशिश करें।', 'Hindi na-save ang mga huling sagot mo. Tingnan ang koneksyon at subukan muli.', 'तपाईंका पछिल्ला उत्तरहरू बचत हुन सकेनन्। आफ्नो जडान जाँचेर फेरि प्रयास गर्नुहोस्।', 'আপনার শেষ উত্তরগুলো রাখা যায়নি। সংযোগ দেখে আবার চেষ্টা করুন।', 'Jawapan terkini anda tidak dapat disimpan. Semak sambungan anda dan cuba lagi.'],
  stay: ['Keep answering', 'متابعة الإجابة', 'Continuer', 'Seguir respondiendo', 'Continuar a responder', 'جواب دیتے رہیں', 'जवाब देते रहें', 'Magpatuloy sa pagsagot', 'उत्तर दिँदै जानुहोस्', 'উত্তর দিতে থাকুন', 'Teruskan menjawab'],
  eSend: ['Could not send. Check your connection and try again.', 'تعذّر الإرسال. يُرجى التحقق من الاتصال والمحاولة مرة أخرى.', "Envoi impossible. Vérifiez votre connexion et réessayez.", 'No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.', 'Não foi possível enviar. Verifique a ligação e tente novamente.', 'بھیجا نہیں جا سکا۔ اپنا کنکشن چیک کریں اور دوبارہ کوشش کریں۔', 'भेजा नहीं जा सका। अपना कनेक्शन जाँचें और फिर कोशिश करें।', 'Hindi maipadala. Tingnan ang koneksyon at subukan muli.', 'पठाउन सकिएन। आफ्नो जडान जाँचेर फेरि प्रयास गर्नुहोस्।', 'পাঠানো যায়নি। সংযোগ দেখে আবার চেষ্টা করুন।', 'Tidak dapat dihantar. Semak sambungan anda dan cuba lagi.'],
};
const SVY_ERR = { closed: 'eClosed', audience: 'eAudience', none: 'eNone', done: 'eDone', rate: 'eRate', signin: 'eSignin', invalid: 'errInvalid', required: 'errReq' };
const SVY_ACC = ['green', 'black', 'orange', 'blue', 'red', 'purple'];
const SVY_PICK = ['single', 'multi', 'dropdown', 'rank']; // the types that carry a list of options
const SVY_TAP = ['single', 'yesno', 'scale', 'nps', 'stars']; // one tap answers: the next screen follows by itself
const SVY_STAR = '<svg aria-hidden="true" class="svy-star-i" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="m12 3.2 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17.1l-5.4 2.9 1.1-6.1-4.5-4.3 6.1-.8L12 3.2Z"/></svg>';
const SVY_TICK = '<svg aria-hidden="true" class="svy-tick" width="56" height="56" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="20"/><path d="m15 24.5 6 6 12-13"/></svg>';
const SVY_ARROW = { up: '<path d="m6 14 6-6 6 6"/>', down: '<path d="m6 10 6 6 6-6"/>', x: '<path d="M7 7l10 10M17 7 7 17"/>' };
function _svpSvg(k) { return `<svg aria-hidden="true" class="cu-ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${SVY_ARROW[k] || ''}</svg>`; }
function _svpL(r) { const i = SVY_LANGS.indexOf(S.lang); return r[i < 0 ? 0 : i] || r[0] || ''; }
function _svpT(k) { return _svpL(SVY_T[k] || []); }
function _svpDep() { return window._svyDeps || {}; }
function _svpObj(o) { return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
// A word staff wrote: Arabic for an Arabic reader when it is written, else English, else the page's own.
function _svpTx(o, def) { o = _svpObj(o); for (const k of [S.lang === 'ar' ? 'ar' : 'en', 'en']) { const v = o[k]; if (typeof v === 'string' && v.trim()) return v.trim(); } return def || ''; }
function _svpSession() { const d = _svpDep(); const c = d.session ? d.session() : null; return c && c.id && c.session_token ? c : null; }
function _svpState() { return S._svp || (S._svp = _svpFresh(null)); }
function _svpFresh(id) { return { id: id == null ? null : id, d: null, ver: '', st: 'new', ans: {}, mode: 'load', err: '', step: 0, qerr: {}, sendErr: '', busy: false, load: false, edit: false, note: null, t0: Date.now(), saveT: 0, dirty: false, focus: '', changed: false, leave: '', tries: 0, closing: false, cid: '' }; }
function _svpQs() { const M = _svpState(); return M.d && Array.isArray(M.d.questions) ? M.d.questions.filter((q) => q && typeof q === 'object' && q.type && (q.id || q.type === 'note')) : []; }
function _svpSet() { const M = _svpState(); return _svpObj(M.d && M.d.settings); }
function _svpAsk(q) { return q.type !== 'note' && !!q.id; }
function _svpHas(q) { const v = _svpState().ans[q.id]; return !(v == null || v === '' || (Array.isArray(v) && !v.length)); }
// show_if, as the server reads it (_survey_shown): every condition written must hold; an unanswered question hides.
function _svpShown(q) {
  const si = q.show_if; if (!si || typeof si !== 'object' || !si.q) return true;
  const a = _svpState().ans[si.q]; if (a == null || a === '' || (Array.isArray(a) && !a.length)) return false;
  if (Array.isArray(si.any)) { if (typeof a === 'string') { if (!si.any.includes(a)) return false; } else if (Array.isArray(a)) { if (!a.some((x) => si.any.includes(x))) return false; } else return false; }
  if (typeof si.gte === 'number' && !(typeof a === 'number' && a >= si.gte)) return false;
  if (typeof si.lte === 'number' && !(typeof a === 'number' && a <= si.lte)) return false;
  return true;
}
// The questions on show now, in order. A hidden one loses its answer, so one that hung on it hides too (as the server does).
function _svpList() {
  const M = _svpState(), out = [];
  for (const q of _svpQs()) { if (_svpShown(q)) out.push(q); else if (q.id && q.id in M.ans) { delete M.ans[q.id]; delete M.ans[q.id + ':o']; } }
  return out;
}
// A shuffled list is the same for the same person every time: the order is drawn from the account and the question.
function _svpOpts(q) {
  const o = (Array.isArray(q.options) ? q.options : []).filter((x) => x && x.id && x.id !== 'other' && x.id !== 'pnts');
  if (!q.shuffle || o.length < 3) return o;
  const c = _svpSession(); let h = 2166136261; const seed = String((c && c.id) || '') + '|' + q.id;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  const rnd = () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = o.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function _svpRange(q) {
  if (q.type === 'nps') return [0, 10]; if (q.type === 'stars') return [1, 5];
  const c = (v, d) => (typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(10, Math.round(v))) : d);
  const lo = c(q.min, 1), hi = c(q.max, 5); return hi > lo ? [lo, hi] : [1, 5];
}
function _svpMax(q) { const n = Number(q.max); return (q.type === 'multi' || q.type === 'rank') && n > 0 && n < 100 ? Math.floor(n) : 0; }
function _svpSecsKey() { const M = _svpState(), c = _svpSession(); return 'mm_survey_secs:' + (M.d ? M.d.id : '') + ':' + (c ? c.id : ''); }
function _svpSecs() { const M = _svpState(); let b = 0; try { b = Number(localStorage.getItem(_svpSecsKey())) || 0; } catch (_) {} return Math.max(0, Math.min(86400, Math.round(b + (Date.now() - M.t0) / 1000))); }
function _svpSecsKeep(done) { const M = _svpState(); try { if (done) localStorage.removeItem(_svpSecsKey()); else localStorage.setItem(_svpSecsKey(), String(_svpSecs())); } catch (_) {} M.t0 = Date.now(); }

// ── open, read ───────────────────────────────────────────────────────────────────────────────────────────────────────────
function _svyPage(id) {
  S._svp = _svpFresh(id);
  const M = S._svp, d = _svpDep(), p = d.pub ? d.pub() : null, own = p && (id == null || String(id) === String(p.id));
  if (own && p.closed) { M.mode = 'note'; M.note = { title: p.title, outcome: p.outcome }; _svpPaint(true); return; }
  if (!_svpSession()) { M.mode = 'signin'; _svpPaint(true); return; }
  _svpPaint(true); _svpFetch();
}
async function _svpFetch() {
  const M = _svpState(); if (M.load) return; M.load = true; M.err = ''; M.mode = 'load'; _svpPaint();
  const c = _svpSession(), d = _svpDep(); M.cid = c ? c.id : '';
  let r; try { r = await sb.rpc('customer_survey', { p_id: c.id, p_token: c.session_token, p_survey: M.id == null ? null : Number(M.id) }); } catch (e) { r = { error: e }; }
  M.load = false;
  if (S._svp !== M) return;
  const v = r && !r.error ? r.data : null;
  if (!v || typeof v !== 'object') { M.mode = 'err'; M.err = d.absent && r && r.error && d.absent(r.error) ? _svpT('eNone') : _svpT('loadErr'); _svpPaint(); return; }
  if (!v.ok) {
    if (v.error === 'signin') M.mode = 'signin';
    else if (v.error === 'closed' && _svpTx(v.outcome, '')) { M.mode = 'note'; M.note = { title: v.title, outcome: v.outcome }; }
    else { M.mode = 'refuse'; M.err = _svpT(SVY_ERR[v.error] || 'eNone'); M.note = { title: v.title }; }
    _svpPaint(); return;
  }
  M.d = _svpObj(v.survey); M.ver = v.version || ''; M.st = v.state || 'new'; M.ans = { ..._svpObj(v.answers) }; M.t0 = Date.now();
  M.canEdit = v.can_edit !== false; // a sheet sent from an account merged into this one cannot be changed here (review 2026-12-22 mod12-5)
  if (d.mark) d.mark('open', M.d.id);
  const back = _svpStashTake(c.id); // what was answered before a sign-in asked for in the middle (review 2026-12-22 mod12-4)
  if (back && M.st === 'done' && back.e && _svpSet().allow_edit === true && M.canEdit) { M.ans = back.a; M.edit = true; M.changed = true; M.mode = 'q'; M.step = 0; }
  else if (back && M.st !== 'done') { M.ans = { ...M.ans, ...back.a }; M.mode = 'q'; M.step = 0; _svpTouch(); _svpKeepSoon(); M.step = _svpFirstOpen(); }
  else if (M.st === 'done') M.mode = 'view';
  else if (M.st === 'partial') { M.mode = 'q'; M.step = _svpFirstOpen(); }
  else M.mode = 'intro';
  _svpPaint(); _svpFocusQ();
}
// Where a kept answer sheet picks up: the first question on show without an answer (the last one when all have one).
function _svpFirstOpen() { const L = _svpList(); const i = L.findIndex((q) => _svpAsk(q) && !_svpHas(q)); return i < 0 ? Math.max(0, L.length - 1) : i; }
// A close never drops answers without a word: unsent changes that nothing keeps ask first, and a keep that fails says so
// and lets the rider stay (review 2026-12-22 mod12-1, mod12-3). A second Close, or Close on that question, leaves. A keep
// that has no answer after four seconds counts as failed: a stalled connection never holds the rider on the page.
async function _svpClose(force) {
  const M = _svpState(); if (M.busy || M.closing) return;
  if (force !== true && M.mode === 'q' && !M.leave) {
    if (M.changed && !_svpCanKeep()) { M.leave = 'q'; _svpPaint(); _svpLeaveFocus(); return; }
    const p = _svpFlush() || M.saving;
    if (p) {
      M.closing = true; let r; try { r = await Promise.race([p, new Promise((ok) => setTimeout(() => ok({ error: 'net' }), 4000))]); } catch (_) { r = { error: 'net' }; } M.closing = false;
      if (S._svp !== M) return;
      if (r && r.error) { M.leave = r.error; _svpPaint(); _svpLeaveFocus(); return; }
    }
  }
  if (S._svp === M) clearTimeout(M.saveT);
  const m = document.getElementById('svy-page'); if (m) m.innerHTML = '';
  document.body.classList.remove('svy-open'); S._svp = null;
  const d = _svpDep(); if (d.home) d.home();
}
function _svpLeave() { _svpClose(true); }
function _svpStay() { const M = _svpState(); M.leave = ''; _svpPaint(); _svpFocusQ(); }
function _svpLeaveFocus() { const b = document.querySelector('#svy-page .svy-stay'); if (b) try { b.focus({ preventScroll: true }); } catch (_) {} }
function _on_svpBd(event, el) { if (event.target === el) _svpClose(); }
function _on_svpKey(event) { if (event.key === 'Escape') { event.preventDefault(); _svpClose(); } } // handled here: the page's own Escape must not click the backdrop as a second close
// Answers on screen when a sign-in is asked for are kept in this tab for the same account and put back after it.
function _svpStashKey(cid) { const M = _svpState(); return 'mm_survey_ans:' + (M.d ? M.d.id : M.id) + ':' + (cid || ''); }
function _svpStashTake(cid) { let v = null; try { const k = _svpStashKey(cid); v = JSON.parse(sessionStorage.getItem(k) || 'null'); sessionStorage.removeItem(k); } catch (_) { v = null; } return v && typeof v === 'object' && v.a && typeof v.a === 'object' ? v : null; }
function _svpGoSignIn() {
  { const M = _svpState(), c = _svpSession(), cid = c ? c.id : M.cid; if (M.mode === 'q' && M.d && M.changed && cid) try { sessionStorage.setItem(_svpStashKey(cid), JSON.stringify({ a: _svpSheet(), e: !!M.edit })); } catch (_) {} } // signed out behind the open page: the account it was read for
  const M = _svpState(), id = M.id, d = _svpDep(); const m = document.getElementById('svy-page'); if (m) m.innerHTML = ''; document.body.classList.remove('svy-open'); S._svp = null;
  // a session the server refused is signed out first: with it still held, the sign-in would lead to the home and back here
  const go = () => { if (d.signIn) d.signIn(id); };
  if (_svpSession() && d.sessionCheck) Promise.resolve(d.sessionCheck()).catch(() => {}).then(go); else go(); }
function _svpPrivacy() { const d = _svpDep(); if (d.privacy) d.privacy(); }

// ── keep and send ────────────────────────────────────────────────────────────────────────────────────────────────────────
function _svpSheet() { const M = _svpState(), o = {}; _svpList(); for (const k of Object.keys(M.ans)) { const v = M.ans[k]; if (!(v == null || v === '' || (Array.isArray(v) && !v.length))) o[k] = v; } return o; }
async function _svpSave(done) {
  const M = _svpState(), c = _svpSession(), d = _svpDep(); if (!c || !M.d) return { error: 'signin' };
  let r; try { r = await sb.rpc('customer_survey_save', { p_id: c.id, p_token: c.session_token, p_survey: M.d.id, p_answers: _svpSheet(), p_done: !!done, p_lang: S.lang, p_secs: M.edit ? null : _svpSecs(), p_notice: d.notice || null }); } catch (e) { r = { error: e }; }
  if (!r || r.error || !r.data || typeof r.data !== 'object') return { error: 'net' };
  return r.data.ok ? r.data : { error: r.data.error || 'net', q: r.data.q };
}
// Answers are kept a moment after the rider moves on; a sent sheet is only changed by another Send.
function _svpCanKeep() { const M = _svpState(); return !!M.d && !M.edit && M.st !== 'done' && _svpSet().autosave !== false; }
function _svpTouch() { const M = _svpState(); M.changed = true; M.leave = ''; if (_svpCanKeep()) { M.dirty = true; if (_svpSet().layout === 'page') _svpKeepSoon(); } }
function _svpKeepSoon() {
  const M = _svpState(); if (!_svpCanKeep() || !M.dirty) return;
  clearTimeout(M.saveT); M.saveT = setTimeout(_svpFlush, 900);
}
// Answers that were not kept stay to be kept: asked again a little later (three times at most), and a close says so.
function _svpFlush() {
  const M = S._svp; if (!M || !M.dirty || !M.d || M.busy) return null;
  clearTimeout(M.saveT); M.dirty = false; _svpSecsKeep(false);
  const p = _svpSave(false).then((r) => {
    if (r && r.error) {
      if (S._svp === M && !M.dirty && !['closed', 'audience', 'none', 'done'].includes(r.error)) {
        M.dirty = true;
        if (r.error !== 'signin' && ++M.tries <= 3) { clearTimeout(M.saveT); M.saveT = setTimeout(_svpFlush, 2000 * M.tries); }
      }
      return r;
    }
    M.tries = 0;
    if (r && r.state === 'partial' && M.st === 'new') { M.st = 'partial'; const d = _svpDep(); if (d.state) d.state(M.d.id, 'partial'); }
    return r;
  });
  M.saving = p; p.finally(() => { if (M.saving === p) M.saving = null; }).catch(() => {}); // Send waits for it, so a late keep never lands after the Send
  return p;
}
// A phone that puts the page away keeps what is answered now, not 900 ms later.
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && S._svp) _svpFlush(); });
window.addEventListener('pagehide', () => { if (S._svp) _svpFlush(); });
// One question's answer, checked as the server will: '' when fine, else the words.
function _svpCheck(q, need) {
  const M = _svpState(), v = M.ans[q.id];
  if (!_svpAsk(q)) return '';
  if (!_svpHas(q)) return need && q.required === true ? _svpT('errReq') : '';
  if (q.type === 'number') {
    if (typeof v !== 'number' || !isFinite(v)) return _svpT('errInvalid');
    const lo = typeof q.min === 'number' ? q.min : null, hi = typeof q.max === 'number' ? q.max : null;
    if ((lo != null && v < lo) || (hi != null && v > hi)) return lo != null && hi != null ? _svpT('errRange').replace('{0}', lo).replace('{1}', hi) : _svpT('errInvalid');
  }
  if (q.type === 'multi' && _svpMax(q) && v.length > _svpMax(q)) return _svpT('errMax').replace('{0}', _svpMax(q));
  return '';
}
async function _svpSend() {
  const M = _svpState(); if (M.busy || !M.d) return;
  const L = _svpList(); M.qerr = {}; M.sendErr = '';
  let bad = -1; L.forEach((q, i) => { const e = _svpCheck(q, true); if (e) { M.qerr[q.id] = e; if (bad < 0) bad = i; } });
  if (bad >= 0) { M.step = bad; _svpPaint(); _svpFocusQ(L[bad]); return; }
  clearTimeout(M.saveT); M.dirty = false; M.busy = true; _svpPaint();
  if (M.saving) try { await M.saving; } catch (_) {}
  const r = await _svpSave(true);
  M.busy = false;
  if (S._svp !== M) return;
  if (r.error) {
    const q = r.q ? L.findIndex((x) => x.id === r.q) : -1;
    if (q >= 0) { M.qerr[r.q] = _svpT(SVY_ERR[r.error] || 'errInvalid'); M.step = q; _svpPaint(); _svpFocusQ(L[q]); return; }
    if (r.error === 'closed' || r.error === 'audience' || r.error === 'none') { M.mode = 'refuse'; M.err = _svpT(SVY_ERR[r.error]); _svpPaint(); return; }
    if (r.error === 'signin') { M.leave = 'signin'; _svpPaint(); _svpLeaveFocus(); return; } // a way forward, as on opening (review 2026-12-22 mod12-4)
    M.sendErr = _svpT(SVY_ERR[r.error] || 'eSend'); _svpPaint(); return;
  }
  _svpSecsKeep(true);
  M.st = 'done'; M.edit = false; M.changed = false; M.leave = ''; M.mode = 'thanks';
  const d = _svpDep(); if (d.state) d.state(M.d.id, 'done');
  _svpPaint(); const b = document.querySelector('#svy-page .svy-done'); if (b) try { b.focus({ preventScroll: true }); } catch (_) {}
}

// ── moving ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
function _svpStart() { const M = _svpState(); M.mode = 'q'; M.step = M.st === 'partial' ? _svpFirstOpen() : 0; M.t0 = Date.now(); _svpPaint(); _svpFocusQ(); }
function _svpEdit() { const M = _svpState(); M.edit = true; M.mode = 'q'; M.step = 0; M.qerr = {}; M.t0 = Date.now(); _svpPaint(); _svpFocusQ(); }
function _svpNext(skip) {
  const M = _svpState(); if (M.busy) return; const L = _svpList(), q = L[M.step]; if (!q) return;
  clearTimeout(M.advT);
  if (skip === true && q.id) { const had = q.id in M.ans || (q.id + ':o') in M.ans; delete M.ans[q.id]; delete M.ans[q.id + ':o']; delete M.qerr[q.id]; if (had) _svpTouch(); } // a kept answer skipped is taken off the server too (review 2026-12-22 mod12-2)
  else { const e = _svpCheck(q, true); if (e) { M.qerr[q.id] = e; _svpPaint(); _svpFocusQ(q, true); return; } delete M.qerr[q.id]; }
  const L2 = _svpList(), at = L2.indexOf(q);
  if (at >= L2.length - 1) { _svpSend(); return; }
  M.step = at + 1; _svpKeepSoon(); _svpPaint(); _svpFocusQ();
}
function _svpSkip() { _svpNext(true); }
function _svpBack() { const M = _svpState(); if (M.busy) return; clearTimeout(M.advT); if (M.step > 0) { M.step--; _svpPaint(); _svpFocusQ(); } }
// The focus goes to the question's heading on each screen (a screen reader says it), or to its error.
function _svpFocusQ(q, err) {
  const M = _svpState(); if (M.mode !== 'q') return;
  if (!q) { if (_svpSet().layout === 'page') return; q = _svpList()[M.step]; }
  if (!q) return;
  const el = document.getElementById('svy-q-' + (q.id || 'n' + M.step)); if (!el) return;
  try { el.focus({ preventScroll: !err && _svpSet().layout !== 'page' }); if (_svpSet().layout === 'page' || err) el.scrollIntoView({ block: 'center' }); } catch (_) {}
  if (_svpSet().layout !== 'page') { const b = document.querySelector('#svy-page .svy-body'); if (b && !err) b.scrollTop = 0; }
}
// After a tap that answers a one-pick question, the next screen follows by itself (never past the last one: Send is a tap).
function _svpAuto(q) {
  const M = _svpState(); clearTimeout(M.advT);
  if (_svpSet().layout === 'page' || !SVY_TAP.includes(q.type) || !_svpHas(q) || M.ans[q.id] === 'other') return;
  const L = _svpList(); if (L.indexOf(q) >= L.length - 1) return;
  M.advT = setTimeout(() => { if (S._svp === M && M.mode === 'q' && _svpList()[M.step] === q) _svpNext(); }, 380);
}

// ── answering ────────────────────────────────────────────────────────────────────────────────────────────────────────────
function _svpQ(id) { return _svpQs().find((q) => q.id === id) || null; }
function _svpAfter(q, fk) { const M = _svpState(); delete M.qerr[q.id]; M.sendErr = ''; M.focus = fk || ''; _svpPaint(); _svpTouch(); _svpAuto(q); }
function _svpPick(id, v) {
  const M = _svpState(), q = _svpQ(id); if (!q || M.busy) return;
  if (q.type === 'multi') {
    let a = Array.isArray(M.ans[id]) ? M.ans[id].slice() : [];
    if (a.includes(v)) a = a.filter((x) => x !== v);
    else if (v === 'pnts') a = ['pnts'];
    else { a = a.filter((x) => x !== 'pnts'); const mx = _svpMax(q); if (mx && a.length >= mx) { M.qerr[id] = _svpT('errMax').replace('{0}', mx); M.focus = 'o:' + id + ':' + v; _svpPaint(); return; } a.push(v); }
    if (a.length) M.ans[id] = a; else delete M.ans[id];
    if (!a.includes('other')) delete M.ans[id + ':o'];
  } else {
    if (M.ans[id] === v) delete M.ans[id]; else M.ans[id] = v;
    if (M.ans[id] !== 'other') delete M.ans[id + ':o'];
  }
  _svpAfter(q, 'o:' + id + ':' + v);
  if (v === 'other' && _svpHas(q)) { const i = document.getElementById('svy-o-' + id); if (i) try { i.focus(); } catch (_) {} }
}
function _svpNum(id, n) { const M = _svpState(), q = _svpQ(id); if (!q || M.busy) return; n = Number(n); if (M.ans[id] === n) delete M.ans[id]; else M.ans[id] = n; _svpAfter(q, 'o:' + id + ':' + n); }
function _svpSel(id, v) { const M = _svpState(), q = _svpQ(id); if (!q) return; if (v) M.ans[id] = v; else delete M.ans[id]; if (v !== 'other') delete M.ans[id + ':o']; _svpAfter(q, 's:' + id); }
// Typing never redraws the page: the value is kept, an error under the field goes once it is touched.
function _svpType(id, el) {
  const M = _svpState(), q = _svpQ(id); if (!q) return; let v = String(el.value || '');
  if (q.type === 'number') { const n = v.trim() === '' ? null : Number(v); if (n == null || !isFinite(n)) delete M.ans[id]; else M.ans[id] = n; }
  else { v = v.trim(); if (v) M.ans[id] = v; else delete M.ans[id]; }
  if (M.qerr[id]) { delete M.qerr[id]; const e = document.getElementById('svy-e-' + id); if (e) e.textContent = ''; }
  _svpTouch();
  // on one page, a typed number another question hangs on shows or hides it, a moment after typing stops (review 2026-12-22 mod12-6)
  if (q.type === 'number' && _svpSet().layout === 'page') { clearTimeout(M.numT); M.numT = setTimeout(() => _svpNumShown(id), 500); }
}
function _svpNumShown(id) {
  const M = S._svp; if (!M || M.mode !== 'q' || M.busy) return;
  const on = [...document.querySelectorAll('#svy-page .svy-q[data-q]')].map((e) => e.getAttribute('data-q')).join('|');
  if (_svpList().filter(_svpAsk).map((q) => q.id).join('|') === on) return;
  const el = document.getElementById('svy-i-' + id), raw = el ? el.value : '', had = el && document.activeElement === el;
  if (had) M.focus = 'i:' + id;
  _svpPaint();
  const nl = document.getElementById('svy-i-' + id); if (nl && raw && nl.value !== raw) nl.value = raw;
}
function _on_svpEnter(event) { if (event.key === 'Enter' && _svpSet().layout !== 'page') { event.preventDefault(); _svpNext(); } }
function _svpOther(id, el) { const M = _svpState(); const v = String(el.value || '').trim(); if (v) M.ans[id + ':o'] = v; else delete M.ans[id + ':o']; _svpTouch(); }
function _svpRank(id, v, how) {
  const M = _svpState(), q = _svpQ(id); if (!q || M.busy) return;
  let a = Array.isArray(M.ans[id]) ? M.ans[id].slice() : []; const i = a.indexOf(v), mx = _svpMax(q);
  if (how === 'add') { if (i < 0) { if (mx && a.length >= mx) { M.qerr[id] = _svpT('errMax').replace('{0}', mx); M.focus = 'r:' + id + ':' + v + ':add'; _svpPaint(); return; } a.push(v); } }
  else if (how === 'x') { if (i >= 0) a.splice(i, 1); }
  else if (i >= 0) { const j = how === 'up' ? i - 1 : i + 1; if (j >= 0 && j < a.length) { [a[i], a[j]] = [a[j], a[i]]; } }
  if (a.length) M.ans[id] = a; else delete M.ans[id];
  const at = a.indexOf(v);
  _svpAfter(q, how === 'add' ? 'r:' + id + ':' + v + ':x' : how === 'x' ? 'r:' + id + ':' + v + ':add' : 'r:' + id + ':' + v + ':' + (how === 'up' ? (at > 0 ? 'up' : 'down') : (at < a.length - 1 ? 'down' : 'up')));
}
// Arrow keys move inside a group of one-pick buttons, as in a radio group.
function _on_svpArrows(event, el) {
  const k = event.key; if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) return;
  const b = [...el.querySelectorAll('[role="radio"]:not([disabled])')], i = b.indexOf(document.activeElement); if (i < 0) return;
  const rtl = getComputedStyle(el).direction === 'rtl', fwd = k === 'ArrowDown' || k === (rtl ? 'ArrowLeft' : 'ArrowRight');
  event.preventDefault(); const n = b[(i + (fwd ? 1 : -1) + b.length) % b.length]; if (n) try { n.focus(); } catch (_) {}
}

// ── the page ────────────────────────────────────────────────────────────────────────────────────────────────────────────
function _svpAccCls() { const M = _svpState(), d = _svpDep(), p = d.pub ? d.pub() : null, a = p && (M.id == null || String(M.id) === String(p.id)) && p.accent; return SVY_ACC.includes(a) ? ' svy-acc svy-acc-' + a : ''; }
function _svpOptBtn(q, id, label, on, role) { const fk = 'o:' + q.id + ':' + id; return `<button type="button" class="svy-opt${on ? ' on' : ''}" role="${role}" aria-checked="${on}" data-fk="${esc(fk)}" data-on-click="${_on('_svpPick', q.id, id)}"><span class="svy-opt-m" aria-hidden="true"></span><span class="svy-opt-l" dir="auto">${esc(label)}</span></button>`; }
function _svpOtherHtml(q, on) { const M = _svpState(); return on ? `<input type="text" class="svy-in svy-other" dir="auto" id="svy-o-${esc(q.id)}" maxlength="200" autocomplete="off" aria-label="${esc(_svpT('otherText'))}" placeholder="${esc(_svpT('otherText'))}" value="${esc(M.ans[q.id + ':o'] || '')}" data-on-input="${_on('_svpOther', q.id, _EL)}">` : ''; }
function _svpCtlHtml(q, hid) {
  const M = _svpState(), v = M.ans[q.id], id = esc(q.id), lbl = `aria-labelledby="${hid}"`;
  if (q.type === 'single' || q.type === 'yesno' || q.type === 'multi') {
    const multi = q.type === 'multi', a = multi ? (Array.isArray(v) ? v : []) : [v], role = multi ? 'checkbox' : 'radio';
    const os = q.type === 'yesno' ? [{ id: 'yes', l: _svpT('yes') }, { id: 'no', l: _svpT('no') }] : _svpOpts(q).map((o) => ({ id: o.id, l: _svpTx(o.label, o.id) }));
    if (q.type !== 'yesno' && q.other === true) os.push({ id: 'other', l: _svpT('other') });
    if (q.pnts === true) os.push({ id: 'pnts', l: _svpT('pnts') });
    return `<div class="svy-opts${q.type === 'yesno' ? ' svy-yn' : ''}" role="${multi ? 'group' : 'radiogroup'}" ${lbl}${multi ? '' : ` data-on-keydown="${_on('_on_svpArrows', _EV, _EL)}"`}>${os.map((o) => _svpOptBtn(q, o.id, o.l, a.includes(o.id), role)).join('')}</div>${_svpOtherHtml(q, a.includes('other'))}`;
  }
  if (q.type === 'dropdown') {
    const os = _svpOpts(q).map((o) => ({ id: o.id, l: _svpTx(o.label, o.id) }));
    if (q.other === true) os.push({ id: 'other', l: _svpT('other') });
    if (q.pnts === true) os.push({ id: 'pnts', l: _svpT('pnts') });
    return `<select class="svy-sel" ${lbl} data-fk="s:${id}" data-on-change="${_on('_svpSel', q.id, _P('value'))}"><option value="">${esc(_svpT('choose'))}</option>${os.map((o) => `<option value="${esc(o.id)}"${v === o.id ? ' selected' : ''}>${esc(o.l)}</option>`).join('')}</select>${_svpOtherHtml(q, v === 'other')}`;
  }
  if (q.type === 'scale' || q.type === 'nps') {
    const [lo, hi] = _svpRange(q), n = hi - lo + 1, page = _svpSet().layout === 'page', L = Array.isArray(q.labels) ? q.labels : [];
    let h = '';
    for (let i = lo; i <= hi; i++) { const t = _svpTx(L[i - lo], ''), on = v === i; h += `<button type="button" class="svy-pt${on ? ' on' : ''}" role="radio" aria-checked="${on}" aria-label="${esc(t ? i + ' · ' + t : String(i))}" data-fk="o:${id}:${i}" data-on-click="${_on('_svpNum', q.id, i)}"><span class="svy-pt-n">${i}</span>${page && t ? `<span class="svy-pt-l" dir="auto">${esc(t)}</span>` : ''}</button>`; }
    const a = _svpTx(q.lo, ''), b = _svpTx(q.hi, '');
    return `<div class="svy-scale svy-sc-${n}${n > 7 ? ' svy-scale-w' : ''}" role="radiogroup" ${lbl} data-on-keydown="${_on('_on_svpArrows', _EV, _EL)}">${h}</div>${a || b ? `<div class="svy-ends"><span class="svy-lo" dir="auto">${esc(a)}</span><span class="svy-hi" dir="auto">${esc(b)}</span></div>` : ''}`;
  }
  if (q.type === 'stars') {
    let h = ''; for (let i = 1; i <= 5; i++) { const on = v === i; h += `<button type="button" class="svy-star${typeof v === 'number' && i <= v ? ' on' : ''}" role="radio" aria-checked="${on}" aria-label="${esc(_svpT('ofN').replace('{0}', i).replace('{1}', 5))}" data-fk="o:${id}:${i}" data-on-click="${_on('_svpNum', q.id, i)}">${SVY_STAR}</button>`; }
    return `<div class="svy-stars" role="radiogroup" ${lbl} data-on-keydown="${_on('_on_svpArrows', _EV, _EL)}">${h}</div>`;
  }
  if (q.type === 'text') { const mx = Math.max(1, Math.min(200, Number(q.maxlen) || 200)); return `<input type="text" class="svy-in" id="svy-i-${id}" dir="auto" placeholder=" " maxlength="${mx}" autocomplete="off" ${lbl} value="${esc(typeof v === 'string' ? v : '')}" data-on-input="${_on('_svpType', q.id, _EL)}" data-on-keydown="${_on('_on_svpEnter', _EV)}">`; }
  if (q.type === 'long') { const mx = Math.max(1, Math.min(2000, Number(q.maxlen) || 2000)); return `<textarea class="svy-ta" id="svy-i-${id}" dir="auto" placeholder=" " rows="5" maxlength="${mx}" ${lbl} data-on-input="${_on('_svpType', q.id, _EL)}">${esc(typeof v === 'string' ? v : '')}</textarea>`; }
  if (q.type === 'number') { return `<input type="text" data-num class="svy-in svy-num" id="svy-i-${id}" data-fk="i:${id}" inputmode="decimal"${typeof q.min === 'number' ? ` min="${q.min}"` : ''}${typeof q.max === 'number' ? ` max="${q.max}"` : ''} ${lbl} value="${typeof v === 'number' ? v : ''}" data-on-input="${_on('_svpType', q.id, _EL)}" data-on-keydown="${_on('_on_svpEnter', _EV)}">`; }
  if (q.type === 'rank') {
    const os = _svpOpts(q), a = (Array.isArray(v) ? v : []).filter((x) => os.some((o) => o.id === x)), name = (x) => _svpTx((os.find((o) => o.id === x) || {}).label, x);
    const rb = (x, how, off) => `<button type="button" class="svy-rank-b" aria-label="${esc(_svpT(how === 'x' ? 'remove' : how) + ' · ' + name(x))}"${off ? ' disabled' : ''} data-fk="r:${id}:${esc(x)}:${how}" data-on-click="${_on('_svpRank', q.id, x, how)}">${_svpSvg(how)}</button>`;
    return `${a.length ? `<ol class="svy-rank" ${lbl}>${a.map((x, i) => `<li class="svy-rank-i"><span class="svy-rank-n">${i + 1}</span><span class="svy-rank-l" dir="auto">${esc(name(x))}</span>${rb(x, 'up', i === 0)}${rb(x, 'down', i === a.length - 1)}${rb(x, 'x')}</li>`).join('')}</ol>` : ''}
      <div class="svy-opts svy-rank-pool" role="group" ${lbl}>${os.filter((o) => !a.includes(o.id)).map((o) => `<button type="button" class="svy-opt" data-fk="r:${id}:${esc(o.id)}:add" data-on-click="${_on('_svpRank', q.id, o.id, 'add')}"><span class="svy-opt-l" dir="auto">${esc(_svpTx(o.label, o.id))}</span></button>`).join('')}</div>`;
  }
  return '';
}
function _svpQHtml(q, i) {
  const M = _svpState(), key = q.id || 'n' + i, hid = 'svy-q-' + esc(key), help = _svpTx(q.help, '');
  if (q.type === 'note') return `<div class="svy-q svy-note" data-type="note"><h3 class="svy-q-l" id="${hid}" tabindex="-1" dir="auto">${esc(_svpTx(q.label, ''))}</h3>${help ? `<p class="svy-q-h" dir="auto">${esc(help)}</p>` : ''}</div>`;
  return `<div class="svy-q" data-q="${esc(q.id)}" data-type="${esc(q.type)}">
    <h3 class="svy-q-l" id="${hid}" tabindex="-1"><span dir="auto">${esc(_svpTx(q.label, ''))}</span>${q.required === true ? ` <span class="svy-req">${esc(_svpT('required'))}</span>` : ''}</h3>
    ${help ? `<p class="svy-q-h" dir="auto">${esc(help)}</p>` : ''}
    ${_svpCtlHtml(q, hid)}
    <p class="svy-err" id="svy-e-${esc(q.id)}" role="alert">${esc(M.qerr[q.id] || '')}</p>
  </div>`;
}
function _svpMetaTxt() { const L = _svpQs().filter(_svpAsk).length, m = Math.max(1, Number(_svpSet().est_min) || 1); return _svpT('meta').replace('{0}', L).replace('{1}', m); }
function _svpConsentHtml() { return `<p class="svy-consent">${esc(_svpT(_svpSet().anonymous === true ? 'consentAnon' : 'consent'))} <button type="button" class="svy-pv" data-on-click="${_on('_svpPrivacy')}">${esc(_svpT('privacy'))}</button></p>`; }
// What a sent answer reads as, on the read-only page.
function _svpAnsTxt(q) {
  const M = _svpState(), v = M.ans[q.id], os = Array.isArray(q.options) ? q.options : [];
  const name = (x) => (x === 'other' ? _svpT('other') + (M.ans[q.id + ':o'] ? ': ' + M.ans[q.id + ':o'] : '') : x === 'pnts' ? _svpT('pnts') : x === 'yes' && q.type === 'yesno' ? _svpT('yes') : x === 'no' && q.type === 'yesno' ? _svpT('no') : _svpTx((os.find((o) => o && o.id === x) || {}).label, String(x)));
  if (!_svpHas(q)) return '';
  if (Array.isArray(v)) return v.map((x, i) => (q.type === 'rank' ? i + 1 + '. ' : '') + name(x)).join(q.type === 'rank' ? '\n' : ', ');
  if (q.type === 'stars') return _svpT('ofN').replace('{0}', v).replace('{1}', 5);
  if (typeof v === 'number') return String(v);
  return SVY_PICK.includes(q.type) || q.type === 'yesno' ? name(v) : String(v);
}
function _svpBodyHtml() {
  const M = _svpState(), d = _svpDep(), st = _svpSet();
  if (M.mode === 'load') return '<div class="svy-skel" aria-hidden="true"><span></span><span></span><span></span></div>';
  if (M.mode === 'err') return `<div class="svy-refuse" role="alert"><p>${esc(M.err)}</p><button type="button" class="btn-primary" data-on-click="${_on('_svpFetch')}">${esc(_svpT('retry'))}</button></div>`;
  if (M.mode === 'refuse') return `<div class="svy-refuse" role="alert"><p>${esc(M.err)}</p><button type="button" class="btn-primary svy-done" data-on-click="${_on('_svpClose')}">${esc(_svpT('close'))}</button></div>`;
  if (M.mode === 'note') return `<div class="svy-out"><p class="svy-out-k">${esc(_svpT('outKick'))}</p><p class="svy-out-t" dir="auto">${esc(_svpTx(M.note && M.note.outcome, ''))}</p><button type="button" class="btn-primary svy-done" data-on-click="${_on('_svpClose')}">${esc(_svpT('done'))}</button></div>`;
  if (M.mode === 'signin') {
    const p = d.pub ? d.pub() : null, own = p && !p.closed && (M.id == null || String(M.id) === String(p.id)), l = own && d.len ? d.len() : null;
    return `<div class="svy-intro">${own && _svpTx(_svpObj(p.pop).text, '') ? `<p class="svy-intro-t" dir="auto">${esc(_svpTx(_svpObj(p.pop).text, ''))}</p>` : ''}
      ${l ? `<p class="svy-meta">${esc(_svpT('meta').replace('{0}', l.n).replace('{1}', l.min))}</p>` : ''}
      <button type="button" class="btn-primary svy-start svy-signin" data-on-click="${_on('_svpGoSignIn')}">${esc(_svpT('signIn'))}</button></div>`;
  }
  if (M.mode === 'intro') {
    const intro = _svpTx(M.d.intro, '');
    return `<div class="svy-intro">${intro ? `<p class="svy-intro-t" dir="auto">${esc(intro)}</p>` : ''}<p class="svy-meta">${esc(_svpMetaTxt())}</p>${_svpConsentHtml()}
      <button type="button" class="btn-primary svy-start" data-on-click="${_on('_svpStart')}">${esc(_svpT('start'))}</button></div>`;
  }
  if (M.mode === 'thanks') return `<div class="svy-thanks">${SVY_TICK}<h3 class="svy-thanks-t">${esc(_svpT('thanks'))}</h3><p class="svy-thanks-p" dir="auto">${esc(_svpTx(M.d.thanks, _svpT('thanksText')))}</p><button type="button" class="btn-primary svy-done" data-on-click="${_on('_svpClose')}">${esc(_svpT('done'))}</button></div>`;
  if (M.mode === 'view') {
    return `<div class="svy-view"><p class="svy-view-h">${esc(_svpT('yours'))}</p>${_svpList().filter(_svpAsk).map((q) => { const a = _svpAnsTxt(q); return `<div class="svy-view-q"><h3 class="svy-view-l" dir="auto">${esc(_svpTx(q.label, ''))}</h3><p class="svy-view-a${a ? '' : ' svy-view-none'}" dir="auto">${esc(a || _svpT('noAnswer'))}</p></div>`; }).join('')}
      <div class="svy-view-act">${st.allow_edit === true && M.canEdit !== false ? `<button type="button" class="btn-secondary svy-edit" data-on-click="${_on('_svpEdit')}">${esc(_svpT('edit'))}</button>` : ''}<button type="button" class="btn-primary svy-done" data-on-click="${_on('_svpClose')}">${esc(_svpT('done'))}</button></div></div>`;
  }
  const L = _svpList();
  if (st.layout === 'page') return `<div class="svy-qs svy-qs-page">${L.map(_svpQHtml).join('')}</div>`;
  if (M.step >= L.length) M.step = Math.max(0, L.length - 1);
  const q = L[M.step];
  return `<div class="svy-qs">${q ? _svpQHtml(q, M.step) : ''}</div>`;
}
function _svpProgHtml() {
  const M = _svpState(), st = _svpSet(); if (M.mode !== 'q' || st.layout === 'page' || st.progress === 'off') return '';
  const L = _svpList(), A = L.filter(_svpAsk), q = L[M.step]; if (!A.length) return '';
  const at = Math.max(1, q && _svpAsk(q) ? A.indexOf(q) + 1 : A.filter((x) => L.indexOf(x) < M.step).length), txt = _svpT('ofN').replace('{0}', at).replace('{1}', A.length);
  return st.progress === 'bar' ? `<div class="svy-prog"><progress class="svy-bar" max="${A.length}" value="${at}" aria-label="${esc(txt)}"></progress></div>` : `<div class="svy-prog"><span class="svy-count">${esc(txt)}</span></div>`;
}
function _svpFootHtml() {
  const M = _svpState(), st = _svpSet(); if (M.mode !== 'q') return '';
  const L = _svpList(), q = L[M.step], page = st.layout === 'page', last = page || M.step >= L.length - 1, off = M.busy ? ' disabled' : '';
  if (M.leave) {
    const msg = _svpT(M.leave === 'q' ? 'leaveQ' : SVY_ERR[M.leave] || 'eKeep');
    return `<div class="svy-foot"><p class="svy-err svy-send-err" role="alert">${esc(msg)}</p><div class="svy-foot-row">
      <button type="button" class="btn-secondary svy-stay" data-on-click="${_on('_svpStay')}">${esc(_svpT('stay'))}</button><span class="svy-foot-sp"></span>
      ${M.leave === 'signin' ? `<button type="button" class="btn-primary svy-signin" data-on-click="${_on('_svpGoSignIn')}">${esc(_svpT('signIn'))}</button>` : `<button type="button" class="btn-primary svy-leave" data-on-click="${_on('_svpLeave')}">${esc(_svpT('close'))}</button>`}</div></div>`;
  }
  const err = M.sendErr ? `<p class="svy-err svy-send-err" role="alert">${esc(M.sendErr)}</p>` : '';
  if (page) return `<div class="svy-foot">${err}<div class="svy-foot-row"><span class="svy-foot-sp"></span><button type="button" class="btn-primary svy-send"${off} data-on-click="${_on('_svpSend')}">${esc(_svpT(M.busy ? 'sending' : 'send'))}</button></div></div>`;
  return `<div class="svy-foot">${err}<div class="svy-foot-row">
    ${M.step > 0 && st.back !== false ? `<button type="button" class="btn-secondary svy-back"${off} data-on-click="${_on('_svpBack')}">${esc(_svpT('back'))}</button>` : ''}
    <span class="svy-foot-sp"></span>
    ${q && _svpAsk(q) && q.required !== true && !last ? `<button type="button" class="svy-skip"${off} data-on-click="${_on('_svpSkip')}">${esc(_svpT('skip'))}</button>` : ''}
    <button type="button" class="btn-primary ${last ? 'svy-send' : 'svy-next'}"${off} data-on-click="${_on('_svpNext')}">${esc(_svpT(last ? (M.busy ? 'sending' : 'send') : 'next'))}</button></div></div>`;
}
function _svpPaint(open) {
  let m = document.getElementById('svy-page');
  if (!m) { if (!open) return; m = document.createElement('div'); m.id = 'svy-page'; document.body.appendChild(m); }
  else if (!open && !m.firstChild) return;
  const M = _svpState(), d = _svpDep(), p = d.pub ? d.pub() : null;
  document.body.classList.add('svy-open');
  const title = _svpTx(M.d && M.d.title, '') || _svpTx(M.note && M.note.title, '') || (p && (M.id == null || String(M.id) === String(p.id)) ? _svpTx(p.title, '') : '') || _svpT('title');
  const keep = M.focus; M.focus = '';
  const at = M.mode + ':' + M.step + ':' + (M.edit ? 1 : 0), ob = open ? null : m.querySelector('.svy-body'), top = ob && m.getAttribute('data-at') === at ? ob.scrollTop : 0; // a tap keeps the list where it was
  m.setAttribute('data-at', at);
  m.innerHTML = `<div class="modal-backdrop svy-bd" data-on-click="${_on('_on_svpBd', _EV, _EL)}" data-on-keydown="${_on('_on_svpKey', _EV)}">
    <div class="svy-box${_svpAccCls()}" role="dialog" aria-modal="true" aria-labelledby="svy-t" data-mode="${esc(M.mode)}">
      <div class="svy-head"><h2 id="svy-t" class="svy-title" dir="auto">${esc(title)}</h2>
        <button type="button" class="chrome-x x-close svy-x" aria-label="${esc(_svpT('close'))}"${M.busy ? ' disabled' : ''} data-on-click="${_on('_svpClose')}">&times;</button></div>
      ${_svpProgHtml()}
      <div class="svy-body">${_svpBodyHtml()}</div>
      ${_svpFootHtml()}
    </div></div>`;
  if (top) { const nb = m.querySelector('.svy-body'); if (nb) nb.scrollTop = top; }
  if (open) { const x = m.querySelector('.svy-x'); if (x) try { x.focus({ preventScroll: true }); } catch (_) {} }
  else if (keep) { const el = [...m.querySelectorAll('[data-fk]')].find((e) => e.getAttribute('data-fk') === keep); if (el) try { el.focus({ preventScroll: true }); } catch (_) {} }
}
window._svyPage = _svyPage;

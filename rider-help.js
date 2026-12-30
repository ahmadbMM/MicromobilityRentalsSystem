// Help (the user, 2026-11-16: "do 1 5" of the booking app's new sections): Account > Help, at /account/help. The answers
// staff keep under Website > Help > "Rides & bookings" (site_content help.topics.rides, the same list micromobility.sa/help
// shows), else this file's own; a message to the team through site_message_send (kind help, topic app: it lands in the
// staff page's Messages, linked to the account by its session token); and WhatsApp us / Call us on the business line.
// The answers are drafted from rules already set (cancelling from Bookings, helmets with every bike, things left behind
// kept 14 days); nothing about refunds, which are not settled for every experience. Since 2026-12-30 (the owner's picks 15,
// 16, 91) the list also answers a first-timer: the price, paying at the booth, who each session is for, the minimum age,
// where we meet, what to bring, lockers, what helps with access, the store; each from a fact the sites already state.
// Parking, arriving late and the rain rule are not stated anywhere, so they are not answered until staff write them. The
// two weather questions are asked only once staff have answered them (_rhWx).
// Words staff saved: English and Arabic as they wrote them. Any other language shows this file's translation of an answer
// staff left as shipped, else their English (nobody has translated their change yet), as the event sheets do (_infoText).
// A file of its own, fetched when the page first opens (_rhPageOpen in app.src.html), with its own words in ten languages.
// Hand-written, not generated; the build stamps its address (RH_V).
/* global S, sb, esc, _on, _EL, getSession */
const RH_LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh'];
const RH_T = {
  askH: ['Send us a message', 'مراسلتنا', 'Envoyez-nous un message', 'Envíanos un mensaje', 'Envie-nos uma mensagem', 'ہمیں پیغام بھیجیں', 'हमें संदेश भेजें', 'Magpadala sa amin ng mensahe', 'हामीलाई सन्देश पठाउनुहोस्', 'আমাদের মেসেজ পাঠান', 'Hantar mesej kepada kami'],
  msgL: ['Your message', 'رسالتك', 'Votre message', 'Tu mensaje', 'A sua mensagem', 'آپ کا پیغام', 'आपका संदेश', 'Ang mensahe mo', 'तपाईंको सन्देश', 'আপনার মেসেজ', 'Mesej anda'],
  send: ['Send message', 'إرسال الرسالة', 'Envoyer le message', 'Enviar mensaje', 'Enviar mensagem', 'پیغام بھیجیں', 'संदेश भेजें', 'Ipadala ang mensahe', 'सन्देश पठाउनुहोस्', 'মেসেজ পাঠান', 'Hantar mesej'],
  sent: ['Message sent', 'تم إرسال رسالتك', 'Message envoyé', 'Mensaje enviado', 'Mensagem enviada', 'پیغام بھیج دیا گیا', 'संदेश भेज दिया गया', 'Naipadala ang mensahe', 'सन्देश पठाइयो', 'মেসেজ পাঠানো হয়েছে', 'Mesej dihantar'],
  again: ['Write another', 'كتابة رسالة أخرى', 'Écrire un autre message', 'Escribir otro', 'Escrever outra', 'ایک اور لکھیں', 'एक और लिखें', 'Sumulat ng isa pa', 'अर्को लेख्नुहोस्', 'আরেকটি লিখুন', 'Tulis mesej lain'],
  errEmpty: ['Write your message first.', 'يُرجى كتابة الرسالة أولًا.', "Écrivez d'abord votre message.", 'Escribe primero tu mensaje.', 'Escreva primeiro a sua mensagem.', 'پہلے اپنا پیغام لکھیں۔', 'पहले अपना संदेश लिखें।', 'Isulat muna ang mensahe mo.', 'पहिले आफ्नो सन्देश लेख्नुहोस्।', 'আগে আপনার মেসেজ লিখুন।', 'Tulis mesej anda dahulu.'],
  errBusy: ['Too many messages. Please try again in a few minutes.', 'رسائل كثيرة. يُرجى المحاولة بعد دقائق.', 'Trop de messages. Réessayez dans quelques minutes.', 'Demasiados mensajes. Inténtalo de nuevo en unos minutos.', 'Demasiadas mensagens. Tente novamente daqui a alguns minutos.', 'بہت زیادہ پیغامات۔ چند منٹ بعد دوبارہ کوشش کریں۔', 'बहुत सारे संदेश। कुछ मिनट बाद फिर कोशिश करें।', 'Masyadong maraming mensahe. Subukang muli pagkalipas ng ilang minuto.', 'धेरै सन्देशहरू। केही मिनेटपछि फेरि प्रयास गर्नुहोस्।', 'অনেক বেশি মেসেজ। কয়েক মিনিট পরে আবার চেষ্টা করুন।', 'Terlalu banyak mesej. Sila cuba lagi dalam beberapa minit.'],
  errContact: ['Add a phone number or email under Contact first.', 'يُرجى إضافة رقم جوال أو بريد إلكتروني في «التواصل» أولًا.', "Ajoutez d'abord un numéro ou un e-mail dans Coordonnées.", 'Añade primero un teléfono o un correo en Contacto.', 'Adicione primeiro um telefone ou e-mail em Contato.', 'پہلے «رابطہ» میں فون نمبر یا ای میل شامل کریں۔', 'पहले «संपर्क» में फ़ोन नंबर या ईमेल जोड़ें।', 'Magdagdag muna ng numero o email sa Contact.', 'पहिले «सम्पर्क» मा फोन नम्बर वा इमेल थप्नुहोस्।', 'আগে «যোগাযোগ»-এ ফোন নম্বর বা ইমেইল যোগ করুন।', 'Tambah nombor telefon atau e-mel di bawah Maklumat hubungan dahulu.'],
  err: ['We could not send it. Please try again.', 'تعذّر الإرسال. يُرجى المحاولة مرة أخرى.', 'Envoi impossible. Veuillez réessayer.', 'No se pudo enviar. Inténtalo de nuevo.', 'Não foi possível enviar. Tente novamente.', 'بھیجا نہیں جا سکا۔ دوبارہ کوشش کریں۔', 'भेजा नहीं जा सका। फिर कोशिश करें।', 'Hindi naipadala. Pakisubukang muli.', 'पठाउन सकिएन। फेरि प्रयास गर्नुहोस्।', 'পাঠানো যায়নি। আবার চেষ্টা করুন।', 'Kami tidak dapat menghantarnya. Sila cuba lagi.'],
  // the two questions about the weather, asked only once staff have answered them (_rhWx), and what a map's address in an answer is called (_rhAns)
  qWx: ['What if the weather is bad?', 'ماذا لو كان الطقس سيئًا؟', 'Et s’il fait mauvais temps ?', '¿Y si hace mal tiempo?', 'E se o tempo estiver ruim?', 'اگر موسم خراب ہو تو؟', 'अगर मौसम ख़राब हो तो?', 'Paano kung masama ang panahon?', 'मौसम खराब भयो भने के हुन्छ?', 'আবহাওয়া খারাপ হলে কী হবে?', 'Bagaimana jika cuaca buruk?'],
  qHeat: ['Is it too hot to ride?', 'هل الجو حار جدًا للركوب؟', 'Fait-il trop chaud pour rouler ?', '¿Hace demasiado calor para montar?', 'Está quente demais para pedalar?', 'کیا سائیکل چلانے کے لیے گرمی بہت زیادہ ہے؟', 'क्या राइड के लिए बहुत ज़्यादा गर्मी है?', 'Masyado bang mainit para mag-ride?', 'के साइकल चलाउन धेरै गर्मी छ?', 'সাইকেল চালানোর জন্য কি খুব বেশি গরম?', 'Adakah cuaca terlalu panas untuk berkayuh?'],
  map: ['Map', 'الخريطة', 'Carte', 'Mapa', 'Mapa', 'نقشہ', 'नक्शा', 'Mapa', 'नक्सा', 'মানচিত্র', 'Peta'],
};
// The answers this file ships: the website's "Rides & bookings" defaults in English and Arabic (apps/web/src/content/
// pages/help.ts), word for word and in its order, so a list staff save there still finds its translations here by the
// English; the other languages are the website's own translations of them. An https address in an answer reads as a link
// (_rhAns).
const RH_QA = [
  {
    q: ['How do I book?', 'كيف يتم الحجز؟', 'Comment réserver ?', '¿Cómo reservo?', 'Como faço uma reserva?', 'بکنگ کیسے کروں؟', 'बुकिंग कैसे करूँ?', 'Paano mag-book?', 'बुकिङ कसरी गर्ने?', 'কীভাবে বুক করব?', 'Bagaimana saya membuat tempahan?'],
    a: ['Choose an experience and a date, add who is coming and confirm. Your booking then shows under Bookings.', 'باختيار التجربة والتاريخ، وإضافة المشاركين، ثم التأكيد. يظهر حجزك بعدها في «الحجوزات».', 'Choisissez une expérience et une date, ajoutez les participants et confirmez. Votre réservation apparaît ensuite dans Réservations.', 'Elige una experiencia y una fecha, añade quién viene y confirma. Tu reserva aparecerá en Reservas.', 'Escolha uma experiência e uma data, adicione quem vai e confirme. A sua reserva aparece depois em Reservas.', 'تجربہ اور تاریخ منتخب کریں، آنے والوں کو شامل کریں اور تصدیق کریں۔ پھر آپ کی بکنگ «بکنگز» میں نظر آئے گی۔', 'कोई अनुभव और तारीख चुनें, आने वालों को जोड़ें और पुष्टि करें। फिर आपकी बुकिंग «बुकिंग» में दिखेगी।', 'Pumili ng experience at petsa, idagdag kung sino ang sasama, at kumpirmahin. Makikita mo ang booking mo sa Mga Booking.', 'अनुभव र मिति छान्नुहोस्, को-को आउँदै हुनुहुन्छ थप्नुहोस् र पुष्टि गर्नुहोस्। त्यसपछि तपाईंको बुकिङ «बुकिङ» मा देखिन्छ।', 'একটি অভিজ্ঞতা ও তারিখ বেছে নিন, কারা আসছেন যোগ করুন এবং নিশ্চিত করুন। এরপর আপনার বুকিং «বুকিং»-এ দেখাবে।', 'Pilih pengalaman dan tarikh, tambah siapa yang akan datang, kemudian sahkan. Tempahan anda akan dipaparkan di bawah Tempahan.'],
  },
  {
    q: ['How much does it cost, and what is included?', 'كم السعر، وماذا يشمل؟', 'Combien ça coûte et qu’est-ce qui est inclus ?', '¿Cuánto cuesta y qué incluye?', 'Quanto custa e o que está incluído?', 'اس کی قیمت کتنی ہے، اور اس میں کیا شامل ہے؟', 'कितना खर्च आता है, और इसमें क्या शामिल है?', 'Magkano ito, at ano ang kasama?', 'कति लाग्छ, र त्यसमा के-के समावेश छ?', 'খরচ কত, আর এতে কী কী অন্তর্ভুক্ত?', 'Berapakah harganya, dan apa yang disertakan?'],
    a: ['A paid experience shows its price before you book. On Open Sports Day the price is per bike, for the session, and a helmet comes with every bike.', 'يظهر سعر كل تجربة مدفوعة قبل الحجز. في يوم الرياضة المفتوح يكون السعر لكل دراجة في الجلسة، ومع كل دراجة خوذة.', 'Le prix des expériences payantes s’affiche avant la réservation. Pour la Journée sportive ouverte, le prix est par vélo, pour la séance, et un casque est fourni avec chaque vélo.', 'Las experiencias de pago muestran su precio antes de reservar. En la Jornada deportiva abierta, el precio es por bicicleta y por sesión, y cada bicicleta incluye casco.', 'As experiências pagas mostram o preço antes da reserva. No Dia de esporte aberto, o preço é por bicicleta, pela sessão, e cada bicicleta vem com capacete.', 'بامعاوضہ تجربے کی قیمت بکنگ سے پہلے نظر آتی ہے۔ اوپن اسپورٹس ڈے پر قیمت فی سائیکل، پورے سیشن کے لیے ہے، اور ہر سائیکل کے ساتھ ہیلمٹ ملتا ہے۔', 'सशुल्क अनुभव की कीमत बुकिंग से पहले दिखती है। ओपन स्पोर्ट्स डे पर कीमत प्रति साइकिल, पूरे सेशन के लिए होती है, और हर साइकिल के साथ हेलमेट मिलता है।', 'Makikita ang presyo ng may bayad na experience bago ka mag-book. Sa Open Sports Day, ang presyo ay bawat bisikleta para sa session, at may kasamang helmet ang bawat bisikleta.', 'शुल्क लाग्ने अनुभवको मूल्य बुक गर्नुअघि नै देखिन्छ। खुला खेल दिवसमा मूल्य प्रति साइकल, पूरा सेसनका लागि हो, र हरेक साइकलसँग हेलमेट आउँछ।', 'পেইড অভিজ্ঞতার দাম বুক করার আগেই দেখানো হয়। ওপেন স্পোর্টস ডে-তে দাম প্রতি সাইকেল, পুরো সেশনের জন্য, আর প্রতিটি সাইকেলের সাথে হেলমেট থাকে।', 'Harga pengalaman berbayar dipaparkan sebelum anda menempah. Pada Hari Sukan Terbuka, harga adalah bagi setiap basikal untuk satu sesi, dan setiap basikal disertakan topi keledar.'],
  },
  {
    q: ['How do I pay?', 'كيف يتم الدفع؟', 'Comment payer ?', '¿Cómo pago?', 'Como faço o pagamento?', 'ادائیگی کیسے ہوگی؟', 'भुगतान कैसे करूँ?', 'Paano magbayad?', 'भुक्तानी कसरी गर्ने?', 'কীভাবে পেমেন্ট করব?', 'Bagaimanakah cara membayar?'],
    a: ['At the booth when you arrive, by card or cash. Some events are paid by bank transfer instead, and say so when you book.', 'عند الكشك لدى الوصول، بالبطاقة أو نقدًا. وبعض الفعاليات تُدفع بتحويل بنكي، ويظهر ذلك عند الحجز.', 'Au stand à l’arrivée, par carte ou en espèces. Certains événements se paient par virement bancaire ; c’est indiqué lors de la réservation.', 'En el puesto al llegar, con tarjeta o en efectivo. Algunos eventos se pagan por transferencia bancaria, y se indica al reservar.', 'No estande, na chegada, com cartão ou dinheiro. Alguns eventos são pagos por transferência bancária, e isso é informado na reserva.', 'پہنچنے پر بوتھ پر، کارڈ یا نقد سے۔ کچھ ایونٹس کی ادائیگی بینک ٹرانسفر سے ہوتی ہے، اور یہ بکنگ کے وقت بتایا جاتا ہے۔', 'पहुँचने पर बूथ पर, कार्ड या नकद से। कुछ इवेंट का भुगतान बैंक ट्रांसफ़र से होता है, और यह बुकिंग के समय बताया जाता है।', 'Sa booth pagdating mo, card o cash. Ang ilang event ay binabayaran sa bank transfer, at sinasabi ito kapag nag-book ka.', 'आइपुगेपछि बुथमा, कार्ड वा नगदले। केही कार्यक्रमको भुक्तानी बैंक ट्रान्सफरबाट हुन्छ, र बुक गर्दा त्यो भनिन्छ।', 'পৌঁছানোর পর বুথে, কার্ড বা নগদে। কিছু ইভেন্টের পেমেন্ট ব্যাংক ট্রান্সফারে হয়, এবং বুক করার সময় তা জানানো হয়।', 'Di kaunter semasa tiba, dengan kad atau tunai. Sesetengah acara dibayar melalui pindahan bank, dan perkara ini dinyatakan semasa anda menempah.'],
  },
  {
    q: ['Who is each session for?', 'لمن كل جلسة؟', 'À qui s’adresse chaque séance ?', '¿Para quién es cada sesión?', 'Para quem é cada sessão?', 'کون سا سیشن کس کے لیے ہے؟', 'कौन सा सेशन किसके लिए है?', 'Para kanino ang bawat session?', 'कुन सेसन कसका लागि हो?', 'কোন সেশন কাদের জন্য?', 'Setiap sesi untuk siapa?'],
    a: ['Open Sports Day is open to everyone with an account. The Saturday and Wednesday community rides, the pool sessions and yoga are for Community members. Each experience says who it is for.\nTo join the Community, apply here and our team reviews it: https://micromobility.sa/community/registration', 'يوم الرياضة المفتوح متاح لكل من لديه حساب. جولتا السبت والأربعاء وجلسات المسبح واليوغا لأعضاء المجتمع. وتوضح كل تجربة لمن هي.\nللانضمام إلى المجتمع، يُقدَّم الطلب هنا ويراجعه فريقنا: https://micromobility.sa/community/registration', 'La Journée sportive ouverte est ouverte à toute personne ayant un compte. Les sorties communautaires du samedi et du mercredi, les séances de piscine et le yoga sont réservés aux membres de la communauté. Chaque expérience précise à qui elle s’adresse.\nPour rejoindre la communauté, faites votre demande ici et notre équipe l’examine : https://micromobility.sa/community/registration', 'La Jornada deportiva abierta es para cualquier persona con una cuenta. Los recorridos comunitarios del sábado y del miércoles, las sesiones de piscina y el yoga son para miembros de la comunidad. Cada experiencia indica para quién es.\nPara unirte a la comunidad, envía tu solicitud aquí y nuestro equipo la revisa: https://micromobility.sa/community/registration', 'O Dia de esporte aberto é para qualquer pessoa com uma conta. Os passeios comunitários de sábado e quarta-feira, as sessões de piscina e a ioga são para membros da comunidade. Cada experiência informa para quem é.\nPara entrar na comunidade, faça o pedido aqui e nossa equipe o analisa: https://micromobility.sa/community/registration', 'اوپن اسپورٹس ڈے ہر اس شخص کے لیے ہے جس کا اکاؤنٹ ہے۔ ہفتے اور بدھ کی کمیونٹی رائیڈز، پول سیشنز اور یوگا کمیونٹی ممبران کے لیے ہیں۔ ہر تجربے پر لکھا ہوتا ہے کہ وہ کس کے لیے ہے۔\nکمیونٹی میں شامل ہونے کے لیے یہاں درخواست دیں، ہماری ٹیم اس کا جائزہ لیتی ہے: https://micromobility.sa/community/registration', 'ओपन स्पोर्ट्स डे उन सभी के लिए है जिनका अकाउंट है। शनिवार और बुधवार की कम्युनिटी राइड, पूल सेशन और योग कम्युनिटी सदस्यों के लिए हैं। हर अनुभव में लिखा होता है कि वह किसके लिए है।\nकम्युनिटी से जुड़ने के लिए यहाँ आवेदन करें, हमारी टीम उसे देखेगी: https://micromobility.sa/community/registration', 'Bukas ang Open Sports Day sa lahat ng may account. Ang mga community ride tuwing Sabado at Miyerkules, ang mga pool session at ang yoga ay para sa mga miyembro ng komunidad. Nakasulat sa bawat experience kung para kanino ito.\nPara sumali sa komunidad, mag-apply dito at susuriin ito ng aming team: https://micromobility.sa/community/registration', 'खुला खेल दिवस खाता भएका सबैका लागि खुला छ। शनिबार र बुधबारका समुदायिक राइड, पूल सेसन र योग समुदायका सदस्यहरूका लागि हुन्। हरेक अनुभवमा त्यो कसका लागि हो भनेर लेखिएको हुन्छ।\nसमुदायमा सहभागी हुन यहाँ आवेदन दिनुहोस्, हाम्रो टोलीले हेर्छ: https://micromobility.sa/community/registration', 'ওপেন স্পোর্টস ডে অ্যাকাউন্ট আছে এমন সবার জন্য খোলা। শনিবার ও বুধবারের কমিউনিটি রাইড, পুল সেশন ও যোগব্যায়াম কমিউনিটি সদস্যদের জন্য। প্রতিটি অভিজ্ঞতায় লেখা থাকে সেটি কাদের জন্য।\nকমিউনিটিতে যোগ দিতে এখানে আবেদন করুন, আমাদের টিম তা দেখবে: https://micromobility.sa/community/registration', 'Hari Sukan Terbuka dibuka kepada semua yang mempunyai akaun. Kayuhan komuniti hari Sabtu dan Rabu, sesi kolam dan yoga adalah untuk ahli komuniti. Setiap pengalaman menyatakan untuk siapa ia diadakan.\nUntuk menyertai komuniti, mohon di sini dan pasukan kami akan menyemaknya: https://micromobility.sa/community/registration'],
  },
  {
    q: ['What is the minimum age?', 'ما الحد الأدنى للعمر؟', 'Quel est l’âge minimum ?', '¿Cuál es la edad mínima?', 'Qual é a idade mínima?', 'کم از کم عمر کیا ہے؟', 'न्यूनतम उम्र क्या है?', 'Ano ang pinakamababang edad?', 'न्यूनतम उमेर कति हो?', 'সর্বনিম্ন বয়স কত?', 'Berapakah umur minimum?'],
    a: ["Riders must be at least 5 years old. Kids' bikes are for riders up to 144 cm tall. Some events have a minimum age of their own, shown on the event.", 'يجب ألا يقل عمر المشارك عن 5 سنوات. دراجات الأطفال لمن لا يزيد طولهم على 144 سم. ولبعض الفعاليات حد أدنى خاص بها للعمر، يظهر في صفحة الفعالية.', 'Il faut avoir au moins 5 ans pour participer. Les vélos enfant sont pour les cyclistes jusqu’à 144 cm. Certains événements ont leur propre âge minimum, indiqué sur l’événement.', 'La edad mínima para participar es de 5 años. Las bicis infantiles son para ciclistas de hasta 144 cm. Algunos eventos tienen su propia edad mínima, indicada en el evento.', 'A idade mínima para participar é de 5 anos. As bikes infantis são para ciclistas de até 144 cm. Alguns eventos têm idade mínima própria, informada no evento.', 'رائیڈر کی عمر کم از کم 5 سال ہونی چاہیے۔ بچوں کی سائیکل 144 سینٹی میٹر تک قد والے رائیڈرز کے لیے ہے۔ کچھ ایونٹس کی اپنی کم از کم عمر ہوتی ہے، جو ایونٹ پر لکھی ہوتی ہے۔', 'राइडर की उम्र कम से कम 5 साल होनी चाहिए। बच्चों की साइकिल 144 सेमी तक लंबाई वाले राइडर्स के लिए है। कुछ इवेंट की अपनी न्यूनतम उम्र होती है, जो इवेंट पर दिखती है।', 'Dapat hindi bababa sa 5 taong gulang ang rider. Ang mga pambatang bike ay para sa mga rider na hanggang 144 cm. May sariling pinakamababang edad ang ilang event, na nakasulat sa event.', 'राइडरको उमेर कम्तीमा 5 वर्ष हुनुपर्छ। बालबालिकाको साइकल 144 सेमीसम्म उचाइ भएका राइडरका लागि हो। केही कार्यक्रमको आफ्नै न्यूनतम उमेर हुन्छ, जुन कार्यक्रममा देखाइएको हुन्छ।', 'রাইডারের বয়স কমপক্ষে 5 বছর হতে হবে। শিশুদের সাইকেল 144 সেমি পর্যন্ত উচ্চতার রাইডারদের জন্য। কিছু ইভেন্টের নিজস্ব সর্বনিম্ন বয়স আছে, যা ইভেন্টে দেখানো থাকে।', 'Penunggang mesti berumur sekurang-kurangnya 5 tahun. Basikal kanak-kanak untuk penunggang setinggi 144 cm ke bawah. Sesetengah acara mempunyai umur minimum tersendiri, yang dipaparkan pada acara itu.'],
  },
  {
    q: ['Where do we meet?', 'أين نلتقي؟', 'Où se retrouve-t-on ?', '¿Dónde nos encontramos?', 'Onde nos encontramos?', 'ہم کہاں ملیں گے؟', 'हम कहाँ मिलेंगे?', 'Saan tayo magkikita?', 'हामी कहाँ भेट्छौं?', 'আমরা কোথায় দেখা করব?', 'Di mana kita berjumpa?'],
    a: ['Open Sports Day is at the Jeddah Corniche Circuit: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nThe Saturday Social Ride usually starts here: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\nYour ticket under Bookings shows where and when to meet.', 'يوم الرياضة المفتوح في حلبة كورنيش جدة: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nجولة السبت الاجتماعية تنطلق عادةً من هنا: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\nتذكرتك في «الحجوزات» تبيّن مكان اللقاء ووقته.', "La Journée sportive ouverte a lieu au Circuit de la Corniche de Djeddah : https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nLa Sortie sociale du samedi part en général d’ici : https://maps.app.goo.gl/pdcMn1mGcCdabia7A\nVotre billet dans Réservations indique le lieu et l'heure du rendez-vous.", 'La Jornada deportiva abierta es en el Circuito de la Corniche de Yeda: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nEl Recorrido social del sábado suele salir de aquí: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\nTu entrada en Reservas indica el lugar y la hora del encuentro.', 'O Dia de esporte aberto é no Circuito da Corniche de Jeddah: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nO Passeio social de sábado geralmente sai daqui: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\nO seu bilhete em Reservas mostra o local e a hora do encontro.', 'اوپن اسپورٹس ڈے جدہ کورنیش سرکٹ پر ہوتا ہے: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nہفتے کی سوشل رائیڈ عموماً یہاں سے شروع ہوتی ہے: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\n«بکنگز» میں آپ کا ٹکٹ ملنے کی جگہ اور وقت بتاتا ہے۔', 'ओपन स्पोर्ट्स डे जेद्दाह कॉर्निश सर्किट पर होता है: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nशनिवार सोशल राइड आम तौर पर यहाँ से शुरू होती है: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\n«बुकिंग» में आपका टिकट मिलने की जगह और समय बताता है।', 'Ang Open Sports Day ay sa Jeddah Corniche Circuit: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nKaraniwang dito nagsisimula ang Saturday Social Ride: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\nMakikita sa ticket mo sa Mga Booking kung saan at kailan magkikita.', 'खुला खेल दिवस जेद्दा कोर्निश सर्किटमा हुन्छ: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nशनिबार सामाजिक राइड प्रायः यहाँबाट सुरु हुन्छ: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\n«बुकिङ» मा तपाईंको टिकटले भेट्ने ठाउँ र समय देखाउँछ।', 'ওপেন স্পোর্টস ডে হয় জেদ্দা কর্নিশ সার্কিটে: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nশনিবারের সোশ্যাল রাইড সাধারণত এখান থেকে শুরু হয়: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\n«বুকিং»-এ আপনার টিকিটে দেখা করার জায়গা ও সময় দেখানো থাকে।', 'Hari Sukan Terbuka diadakan di Litar Corniche Jeddah: https://maps.app.goo.gl/RgRGuy6gDT4F6Lve8\nKayuhan Sosial Sabtu biasanya bermula di sini: https://maps.app.goo.gl/pdcMn1mGcCdabia7A\nTiket anda di bawah Tempahan (Bookings) menunjukkan tempat dan masa untuk berjumpa.'],
  },
  {
    q: ['What should I bring?', 'ماذا يلزم إحضاره؟', 'Que faut-il apporter ?', '¿Qué debo llevar?', 'O que devo levar?', 'ساتھ کیا لانا چاہیے؟', 'क्या साथ लाना चाहिए?', 'Ano ang dapat kong dalhin?', 'के-के ल्याउने?', 'কী কী সঙ্গে আনব?', 'Apa yang perlu dibawa?'],
    a: ['If you ride one of our bikes, the bike and the helmet are ready for you. The Friday Ride is on your own bike. For yoga, bring your mat and wear comfortable clothing.', 'عند ركوب إحدى دراجاتنا، تكون الدراجة والخوذة جاهزتين لك. جولة الجمعة على دراجتك الخاصة. ولليوغا تلزم سجادة اليوغا مع ملابس مريحة.', 'Si vous roulez sur l’un de nos vélos, le vélo et le casque sont prêts pour vous. La Sortie du vendredi se fait sur votre propre vélo. Pour le yoga, apportez votre tapis et portez une tenue confortable.', 'Si usas una de nuestras bicicletas, la bicicleta y el casco te esperan listos. El Recorrido del viernes es en tu propia bicicleta. Para el yoga, trae tu esterilla y ven con ropa cómoda.', 'Se você usar uma das nossas bicicletas, a bicicleta e o capacete já estarão prontos para você. O Passeio de sexta-feira é na sua própria bicicleta. Para a ioga, leve o seu tapete e venha com roupa confortável.', 'ہماری سائیکل چلانے پر سائیکل اور ہیلمٹ آپ کے لیے تیار ہوتے ہیں۔ جمعہ کی رائیڈ آپ کی اپنی سائیکل پر ہوتی ہے۔ یوگا کے لیے اپنی میٹ لائیں اور آرام دہ لباس پہنیں۔', 'हमारी साइकिल चलाने पर साइकिल और हेलमेट आपके लिए तैयार मिलते हैं। शुक्रवार राइड आपकी अपनी साइकिल पर होती है। योग के लिए अपनी मैट लाएँ और आरामदायक कपड़े पहनें।', 'Kung isa sa mga bisikleta namin ang gagamitin mo, handa na para sa iyo ang bisikleta at helmet. Ang Friday Ride ay sa sarili mong bisikleta. Para sa yoga, dalhin ang iyong mat at magsuot ng komportableng damit.', 'हाम्रो साइकल चलाउँदा साइकल र हेलमेट तपाईंका लागि तयार हुन्छन्। शुक्रबार राइड आफ्नै साइकलमा हुन्छ। योगका लागि आफ्नो म्याट ल्याउनुहोस् र आरामदायी लुगा लगाउनुहोस्।', 'আমাদের সাইকেলে চালালে সাইকেল ও হেলমেট আপনার জন্য প্রস্তুত থাকে। শুক্রবারের রাইড আপনার নিজের সাইকেলে। যোগব্যায়ামের জন্য নিজের ম্যাট আনুন এবং আরামদায়ক পোশাক পরুন।', 'Jika anda menunggang basikal kami, basikal dan topi keledar sudah tersedia untuk anda. Kayuhan Jumaat menggunakan basikal anda sendiri. Untuk yoga, bawa tikar anda dan pakai pakaian yang selesa.'],
  },
  {
    q: ['Do I need my own helmet?', 'هل تلزم خوذة خاصة؟', 'Ai-je besoin de mon propre casque ?', '¿Necesito mi propio casco?', 'Preciso do meu próprio capacete?', 'کیا مجھے اپنا ہیلمٹ چاہیے؟', 'क्या मुझे अपना हेलमेट चाहिए?', 'Kailangan ko ba ng sariling helmet?', 'के मलाई आफ्नै हेलमेट चाहिन्छ?', 'আমার কি নিজের হেলমেট লাগবে?', 'Adakah saya perlu membawa topi keledar sendiri?'],
    a: ['No. Helmets are required. One comes with every bike.', 'لا. الخوذة إلزامية، ونوفّرها مع كل دراجة.', 'Non. Le casque est obligatoire. Un casque est fourni avec chaque vélo.', 'No. El casco es obligatorio. Cada bicicleta incluye uno.', 'Não. O capacete é obrigatório. Cada bicicleta vem com um.', 'نہیں۔ ہیلمٹ لازمی ہے۔ ہر سائیکل کے ساتھ ایک ہیلمٹ ملتا ہے۔', 'नहीं। हेलमेट ज़रूरी है। हर साइकिल के साथ एक हेलमेट मिलता है।', 'Hindi. Kailangan ang helmet. May kasamang helmet ang bawat bisikleta.', 'चाहिँदैन। हेलमेट अनिवार्य छ। हरेक साइकलसँग एउटा हेलमेट दिइन्छ।', 'না। হেলমেট বাধ্যতামূলক। প্রতিটি সাইকেলের সাথে একটি হেলমেট দেওয়া হয়।', 'Tidak. Topi keledar diwajibkan. Setiap basikal disertakan satu topi keledar.'],
  },
  {
    q: ['Can I reserve a locker?', 'هل يمكن حجز خزانة؟', 'Puis-je réserver un casier ?', '¿Puedo reservar una taquilla?', 'Posso reservar um cacifo?', 'کیا لاکر بک ہو سکتا ہے؟', 'क्या मैं लॉकर रिज़र्व कर सकता/सकती हूँ?', 'Puwede ba akong magreserba ng locker?', 'के म लकर रिजर्भ गर्न सक्छु?', 'আমি কি লকার রিজার্ভ করতে পারি?', 'Bolehkah saya menempah loker?'],
    a: ['Yes, on evenings that have lockers: add one when you book. Our team keeps the key and opens the locker for you. Collect everything the same evening.', 'نعم، في الأمسيات التي تتوفر فيها الخزائن: تُضاف الخزانة عند الحجز. يبقى المفتاح مع فريقنا الذي يفتح لك الخزانة. ويلزم استلام كل الأغراض في الأمسية نفسها.', 'Oui, les soirs où il y a des casiers : ajoutez-en un lors de la réservation. Notre équipe garde la clé et vous ouvre le casier. Récupérez toutes vos affaires le soir même.', 'Sí, las noches en que hay taquillas: añade una al reservar. Nuestro equipo guarda la llave y te abre la taquilla. Recoge todo esa misma noche.', 'Sim, nas noites em que há cacifos: adicione um ao reservar. Nossa equipe guarda a chave e abre o cacifo para você. Retire tudo na mesma noite.', 'جی ہاں، جن شاموں میں لاکر ہوتے ہیں: بکنگ کے وقت لاکر شامل کریں۔ چابی ہماری ٹیم کے پاس رہتی ہے اور وہی آپ کے لیے لاکر کھولتی ہے۔ اپنا سارا سامان اسی شام لے جائیں۔', 'हाँ, जिन शामों में लॉकर होते हैं: बुकिंग के समय लॉकर जोड़ें। चाबी हमारी टीम के पास रहती है और वही आपके लिए लॉकर खोलती है। अपना सारा सामान उसी शाम ले जाएँ।', 'Oo, sa mga gabing may locker: magdagdag nito kapag nag-book ka. Nasa team namin ang susi at sila ang magbubukas ng locker para sa iyo. Kunin ang lahat ng gamit mo sa gabi ring iyon.', 'सक्नुहुन्छ, लकर भएका साँझहरूमा: बुक गर्दा लकर थप्नुहोस्। साँचो हाम्रो टोलीसँग रहन्छ र उनीहरूले नै तपाईंका लागि लकर खोलिदिन्छन्। सबै सामान त्यही साँझ लैजानुहोस्।', 'হ্যাঁ, যেসব সন্ধ্যায় লকার থাকে: বুক করার সময় লকার যোগ করুন। চাবি আমাদের টিমের কাছে থাকে, তারাই আপনার জন্য লকার খুলে দেয়। একই সন্ধ্যায় সবকিছু নিয়ে যান।', 'Ya, pada malam yang mempunyai loker: tambah loker semasa menempah. Pasukan kami menyimpan kunci dan membuka loker untuk anda. Ambil semua barang anda pada malam yang sama.'],
  },
  {
    q: ['Can I cancel my booking?', 'هل يمكنني إلغاء حجزي؟', 'Puis-je annuler ma réservation ?', '¿Puedo cancelar mi reserva?', 'Posso cancelar a minha reserva?', 'کیا میں اپنی بکنگ منسوخ کر سکتا ہوں؟', 'क्या मैं अपनी बुकिंग रद्द कर सकता हूँ?', 'Puwede ko bang kanselahin ang booking ko?', 'के म मेरो बुकिङ रद्द गर्न सक्छु?', 'আমি কি বুকিং বাতিল করতে পারি?', 'Bolehkah saya membatalkan tempahan saya?'],
    a: ['Yes. Find it under Bookings and tap Cancel, so someone else can take the place.', 'نعم، بالضغط على «إلغاء» على الحجز في «الحجوزات»، ليأخذ مكانك شخص آخر.', "Oui. Retrouvez-la dans Réservations et touchez Annuler, pour que quelqu'un d'autre puisse prendre la place.", 'Sí. Búscala en Reservas y toca Cancelar, para que otra persona pueda ocupar la plaza.', 'Sim. Encontre-a em Reservas e toque em Cancelar, para que outra pessoa possa ficar com o lugar.', 'جی ہاں۔ اسے «بکنگز» میں تلاش کریں اور «منسوخ کریں» دبائیں، تاکہ کوئی اور یہ جگہ لے سکے۔', 'हाँ। उसे «बुकिंग» में ढूँढें और «रद्द करें» दबाएँ, ताकि कोई और यह जगह ले सके।', 'Oo. Hanapin ito sa Mga Booking at pindutin ang Kanselahin, para may ibang makakuha ng puwesto.', 'सक्नुहुन्छ। «बुकिङ» मा यसलाई फेला पार्नुहोस् र «रद्द गर्नुहोस्» थिच्नुहोस्, ताकि अरू कसैले त्यो ठाउँ लिन सकून्।', 'হ্যাঁ। «বুকিং»-এ সেটি খুঁজে «বাতিল» চাপুন, যাতে অন্য কেউ জায়গাটি নিতে পারেন।', 'Ya. Cari tempahan itu di bawah Tempahan dan ketik Batal, supaya orang lain boleh mengambil tempat itu.'],
  },
  {
    q: ['What if I need help during a ride?', 'ماذا عن المساعدة أثناء الجولة؟', "Et si j'ai besoin d'aide pendant une sortie ?", '¿Y si necesito ayuda durante una salida?', 'E se eu precisar de ajuda durante um passeio?', 'اگر سواری کے دوران مدد چاہیے ہو تو؟', 'अगर राइड के दौरान मदद चाहिए तो?', 'Paano kung kailangan ko ng tulong habang nasa ride?', 'सवारीको बेला सहयोग चाहियो भने?', 'রাইডের সময় সাহায্য লাগলে কী করব?', 'Bagaimana jika saya memerlukan bantuan semasa kayuhan?'],
    a: ['Tap Need help? on your ticket under Bookings to message or call us, with your location.', 'زر «طلب المساعدة» على تذكرتك في «الحجوزات» لمراسلتنا أو الاتصال بنا، مع موقعك.', "Touchez Besoin d'aide ? sur votre billet dans Réservations pour nous écrire ou nous appeler, avec votre position.", 'Toca ¿Necesitas ayuda? en tu entrada en Reservas para escribirnos o llamarnos, con tu ubicación.', 'Toque em Precisa de ajuda? no seu bilhete em Reservas para nos escrever ou ligar, com a sua localização.', '«بکنگز» میں اپنے ٹکٹ پر «مدد چاہیے؟» دبائیں اور اپنی لوکیشن کے ساتھ ہمیں پیغام بھیجیں یا کال کریں۔', '«बुकिंग» में अपने टिकट पर «मदद चाहिए?» दबाएँ और अपनी लोकेशन के साथ हमें मैसेज या कॉल करें।', 'Pindutin ang Kailangan ng tulong? sa ticket mo sa Mga Booking para mag-message o tumawag sa amin, kasama ang lokasyon mo.', '«बुकिङ» मा आफ्नो टिकटमा «सहयोग चाहिन्छ?» थिच्नुहोस् र आफ्नो लोकेसनसहित हामीलाई सन्देश पठाउनुहोस् वा फोन गर्नुहोस्।', '«বুকিং»-এ আপনার টিকিটে «সাহায্য দরকার?» চাপুন, আপনার লোকেশনসহ আমাদের মেসেজ বা কল করতে।', 'Ketik Perlu bantuan? pada tiket anda di bawah Tempahan untuk menghantar mesej atau menghubungi kami, bersama lokasi anda.'],
  },
  {
    q: ['I left something behind.', 'ماذا عن الأغراض المنسية بعد الجولة؟', "J'ai oublié quelque chose.", 'Olvidé algo.', 'Esqueci-me de algo.', 'میں کچھ بھول گیا ہوں۔', 'मैं कुछ भूल गया।', 'May naiwan ako.', 'मैले केही छोडें।', 'আমি কিছু ফেলে এসেছি।', 'Saya tertinggal sesuatu.'],
    a: ['Things left behind are kept for 14 days. Send us a message below with your booking date and what you left.', 'نحتفظ بالأغراض المنسية 14 يومًا. يُرجى إرسال رسالة من الأسفل بتاريخ حجزك ووصف الغرض.', 'Les objets oubliés sont gardés 14 jours. Envoyez-nous un message ci-dessous avec la date de votre réservation et ce que vous avez oublié.', 'Los objetos olvidados se guardan 14 días. Envíanos un mensaje abajo con la fecha de tu reserva y lo que olvidaste.', 'Os objetos esquecidos ficam guardados 14 dias. Envie-nos uma mensagem abaixo com a data da reserva e o que deixou.', 'بھولی ہوئی چیزیں 14 دن تک رکھی جاتی ہیں۔ نیچے ہمیں اپنی بکنگ کی تاریخ اور بھولی ہوئی چیز کے بارے میں پیغام بھیجیں۔', 'भूली हुई चीज़ें 14 दिन तक रखी जाती हैं। नीचे हमें अपनी बुकिंग की तारीख और भूली हुई चीज़ के बारे में संदेश भेजें।', 'Itinatago namin ang mga naiwang gamit nang 14 na araw. Magpadala sa amin ng mensahe sa ibaba kasama ang petsa ng booking mo at kung ano ang naiwan.', 'छुटेका सामान 14 दिनसम्म राखिन्छन्। तल आफ्नो बुकिङको मिति र छुटेको सामानबारे हामीलाई सन्देश पठाउनुहोस्।', 'ফেলে যাওয়া জিনিস 14 দিন রাখা হয়। নিচে আপনার বুকিংয়ের তারিখ ও কী ফেলে এসেছেন লিখে আমাদের মেসেজ পাঠান।', 'Barang yang tertinggal disimpan selama 14 hari. Hantar mesej kepada kami di bawah dengan tarikh tempahan anda dan barang yang tertinggal.'],
  },
  {
    q: ['What accessibility help is there?', 'ما التسهيلات المتاحة لذوي الإعاقة؟', 'Quelles aides à l’accessibilité existent ?', '¿Qué ayudas de accesibilidad hay?', 'Que recursos de acessibilidade existem?', 'رسائی کے لیے کیا سہولتیں ہیں؟', 'सुलभता के लिए क्या मदद है?', 'Anong tulong sa accessibility ang mayroon?', 'पहुँचयोग्यताका लागि के सहयोग छ?', 'কী কী অ্যাক্সেসিবিলিটি সহায়তা আছে?', 'Apakah bantuan kebolehcapaian yang ada?'],
    a: ["The website and the booking app come in 16 languages: change the language at the top of the page or in Account. On an iPhone the booking app follows the phone's text size, and Account has a text size of its own. This page and its message form work with a keyboard alone.\nIf you need a hand at the booth, tick it under Help when I arrive in Account, Riding.\nIf something is hard to use, message tech support on WhatsApp: https://wa.me/966579543997", 'الموقع وتطبيق الحجز متاحان بـ 16 لغة، ويمكن تغيير اللغة من أعلى الصفحة أو من الحساب. على iPhone يتبع تطبيق الحجز حجم النص في الهاتف، وفي الحساب خيار خاص لحجم النص. ويمكن استخدام هذه الصفحة ونموذج الرسالة فيها بلوحة المفاتيح وحدها.\nللمساعدة عند الكشك، يمكن تحديدها في «المساعدة عند وصولي» ضمن الحساب ثم الركوب.\nعند صعوبة استخدام أي شيء، يُرجى مراسلة الدعم الفني عبر واتساب: https://wa.me/966579543997', 'Le site et l’application de réservation existent en 16 langues : changez de langue en haut de la page ou dans Compte. Sur iPhone, l’application de réservation suit la taille du texte du téléphone, et Compte propose sa propre taille de texte. Cette page et son formulaire de message s’utilisent au clavier seul.\nSi vous avez besoin d’aide au stand, cochez-la sous « Aide à mon arrivée » dans Compte, Vélo.\nSi quelque chose est difficile à utiliser, écrivez à l’assistance technique sur WhatsApp : https://wa.me/966579543997', 'El sitio web y la app de reservas están en 16 idiomas: cambia el idioma en la parte superior de la página o en Cuenta. En un iPhone, la app de reservas sigue el tamaño de texto del teléfono, y en Cuenta hay un tamaño de texto propio. Esta página y su formulario de mensaje se pueden usar solo con el teclado.\nSi necesitas ayuda en el puesto, márcala en «Ayuda al llegar», en Cuenta, Ciclismo.\nSi algo es difícil de usar, escribe al soporte técnico por WhatsApp: https://wa.me/966579543997', 'O site e o app de reservas estão em 16 idiomas: mude o idioma no topo da página ou em Conta. No iPhone, o app de reservas segue o tamanho do texto do telefone, e Conta tem um tamanho de texto próprio. Esta página e o formulário de mensagem podem ser usados só com o teclado.\nSe precisar de ajuda no estande, marque em “Ajuda na chegada”, em Conta, Ciclismo.\nSe algo for difícil de usar, escreva para o suporte técnico no WhatsApp: https://wa.me/966579543997', 'ویب سائٹ اور بکنگ ایپ 16 زبانوں میں ہیں: زبان صفحے کے اوپر یا «اکاؤنٹ» میں بدلیں۔ iPhone پر بکنگ ایپ فون کے متن کے سائز کے مطابق چلتی ہے، اور «اکاؤنٹ» میں متن کا اپنا سائز بھی ہے۔ یہ صفحہ اور اس کا پیغام فارم صرف کی بورڈ سے استعمال ہو سکتے ہیں۔\nبوتھ پر مدد چاہیے ہو تو «اکاؤنٹ»، «سائیکلنگ» میں «پہنچنے پر مدد» کے تحت اسے منتخب کریں۔\nکچھ استعمال کرنا مشکل ہو تو WhatsApp پر تکنیکی معاونت کو پیغام بھیجیں: https://wa.me/966579543997', 'वेबसाइट और बुकिंग ऐप 16 भाषाओं में हैं: भाषा पेज के ऊपर या «खाता» में बदलें। iPhone पर बुकिंग ऐप फ़ोन के टेक्स्ट साइज़ के अनुसार चलता है, और «खाता» में अलग से टेक्स्ट साइज़ चुना जा सकता है। यह पेज और इसका संदेश फ़ॉर्म सिर्फ़ कीबोर्ड से इस्तेमाल हो सकते हैं।\nबूथ पर मदद चाहिए तो «खाता», «साइकिलिंग» में «पहुँचने पर मदद» में उसे चुनें।\nकुछ इस्तेमाल करना मुश्किल हो तो WhatsApp पर तकनीकी सहायता को संदेश भेजें: https://wa.me/966579543997', 'Nasa 16 na wika ang website at ang booking app: palitan ang wika sa itaas ng page o sa Account. Sa iPhone, sinusunod ng booking app ang laki ng text ng telepono, at may sariling laki ng text sa Account. Magagamit ang page na ito at ang message form nito gamit lang ang keyboard.\nKung kailangan mo ng tulong sa booth, i-tick ito sa “Tulong pagdating ko” sa Account, Pagbibisikleta.\nKung may mahirap gamitin, mag-message sa technical support sa WhatsApp: https://wa.me/966579543997', 'वेबसाइट र बुकिङ एप 16 भाषामा छन्: भाषा पेजको माथि वा «खाता» मा बदल्नुहोस्। iPhone मा बुकिङ एपले फोनको अक्षरको आकार पछ्याउँछ, र «खाता» मा छुट्टै अक्षरको आकार छान्न सकिन्छ। यो पेज र यसको सन्देश फारम किबोर्डले मात्र चलाउन सकिन्छ।\nबुथमा सहयोग चाहिए «खाता», «साइकलिङ» मा गई «आइपुग्दा मद्दत» मा त्यो छान्नुहोस्।\nकेही चलाउन गाह्रो भए WhatsApp मा प्राविधिक सहयोगलाई सन्देश पठाउनुहोस्: https://wa.me/966579543997', 'ওয়েবসাইট ও বুকিং অ্যাপ 16টি ভাষায় আছে: পেজের উপরে বা «অ্যাকাউন্ট»-এ ভাষা বদলান। iPhone-এ বুকিং অ্যাপ ফোনের লেখার আকার অনুসরণ করে, আর «অ্যাকাউন্ট»-এ আলাদা করে লেখার আকার বেছে নেওয়া যায়। এই পেজ ও এর মেসেজ ফর্ম শুধু কিবোর্ড দিয়েই ব্যবহার করা যায়।\nবুথে সাহায্য লাগলে «অ্যাকাউন্ট», «সাইক্লিং»-এ গিয়ে «পৌঁছালে সাহায্য»-এ তা টিক দিন।\nকিছু ব্যবহার করা কঠিন হলে WhatsApp-এ প্রযুক্তিগত সহায়তায় মেসেজ করুন: https://wa.me/966579543997', 'Laman web dan aplikasi tempahan tersedia dalam 16 bahasa: tukar bahasa di bahagian atas halaman atau dalam Akaun. Pada iPhone, aplikasi tempahan mengikut saiz teks telefon, dan Akaun mempunyai saiz teksnya sendiri. Halaman ini dan borang mesejnya boleh digunakan dengan papan kekunci sahaja.\nJika anda memerlukan bantuan di kaunter, tandakannya di “Bantuan semasa saya tiba” dalam Akaun, Berbasikal.\nJika ada yang sukar digunakan, hantar mesej kepada sokongan teknikal di WhatsApp: https://wa.me/966579543997'],
  },
  {
    q: ['Where is the store, and when is it open?', 'أين يقع المتجر، ومتى يفتح؟', 'Où se trouve le magasin et quand est-il ouvert ?', '¿Dónde está la tienda y cuándo abre?', 'Onde fica a loja e quando ela abre?', 'اسٹور کہاں ہے، اور کب کھلتا ہے؟', 'स्टोर कहाँ है, और कब खुला रहता है?', 'Nasaan ang tindahan, at kailan ito bukas?', 'स्टोर कहाँ छ, र कहिले खुल्छ?', 'স্টোরটি কোথায়, আর কখন খোলা থাকে?', 'Di manakah kedai, dan bilakah ia dibuka?'],
    a: ['Thu Al-Nurayn St, Al Sharafeyah, Jeddah. Saturday to Thursday, 2pm to 10pm; closed on Friday.', 'شارع ذي النورين، الشرفية، جدة. من السبت إلى الخميس، 2\u00a0م - 10\u00a0م، والجمعة مغلق.', 'Rue Thu Al-Nurayn, Al Sharafeyah, Djeddah. Du samedi au jeudi, de 14 h à 22 h ; fermé le vendredi.', 'Calle Thu Al-Nurayn, Al Sharafeyah, Yeda. De sábado a jueves, de 14:00 a 22:00; cerrado los viernes.', 'Rua Thu Al-Nurayn, Al Sharafeyah, Jeddah. De sábado a quinta, das 14h às 22h; fechado às sextas.', 'ذو النورین اسٹریٹ، الشرفیہ، جدہ۔ ہفتہ سے جمعرات، دوپہر 2 بجے سے رات 10 بجے تک؛ جمعہ کو بند۔', 'Thu Al-Nurayn स्ट्रीट, Al Sharafeyah, जेद्दाह। शनिवार से गुरुवार, दोपहर 2 बजे से रात 10 बजे तक; शुक्रवार को बंद।', 'Thu Al-Nurayn St, Al Sharafeyah, Jeddah. Sabado hanggang Huwebes, 2 ng hapon hanggang 10 ng gabi; sarado tuwing Biyernes.', 'Thu Al-Nurayn स्ट्रिट, Al Sharafeyah, जेद्दा। शनिबारदेखि बिहीबारसम्म, दिउँसो 2 बजेदेखि राति 10 बजेसम्म; शुक्रबार बन्द।', 'Thu Al-Nurayn স্ট্রিট, Al Sharafeyah, জেদ্দা। শনিবার থেকে বৃহস্পতিবার, দুপুর 2টা থেকে রাত 10টা; শুক্রবার বন্ধ।', 'Jalan Thu Al-Nurayn, Al Sharafeyah, Jeddah. Sabtu hingga Khamis, 2.00 petang hingga 10.00 malam; tutup pada hari Jumaat.'],
  },
];
function _rhT(k) { return _rhL(RH_T[k] || []); }
function _rhL(r) { const i = RH_LANGS.indexOf(S.lang); return r[i < 0 ? 0 : i] || r[0] || ''; }
// ── The answers: staff's list when Website > Help has one saved, read once every ten minutes ─────────────────────
// With it, the two answers about the weather staff keep for every place that says them (Website > Experiences: session
// facts > All sessions; site_content xp.general.weather and xp.general.heat, 2026-12-30): S._rhQ.wx.
const RH_KEYS = ['help.topics.rides', 'xp.general.weather', 'xp.general.heat'];
function _rhQaLoad() {
  const Q = S._rhQ;
  if (!sb || (Q && (Q.busy || Date.now() - Q.at < 6e5))) return;
  S._rhQ = { busy: true, at: Date.now(), list: Q ? Q.list : null, wx: Q ? Q.wx : null };
  Promise.resolve(sb.from('site_content').select('key,value').in('key', RH_KEYS)).then((r) => {
    const ok = !!r && !r.error && Array.isArray(r.data), by = {};
    if (ok) r.data.forEach((x) => { if (x && RH_KEYS.includes(x.key)) by[x.key] = x.value; });
    const v = by[RH_KEYS[0]];
    S._rhQ = { busy: false, at: Date.now(), list: Array.isArray(v) ? v : ok ? null : Q ? Q.list : null, wx: ok ? { weather: by[RH_KEYS[1]], heat: by[RH_KEYS[2]] } : Q ? Q.wx : null };
    _rhQaPaint();
  }, () => { S._rhQ = { busy: false, at: Date.now(), list: Q ? Q.list : null, wx: Q ? Q.wx : null }; });
}
// "What if the weather is bad?" all year and "Is it too hot to ride?" from May to October (today's month in Riyadh), at the
// end of the list, once staff have written the answer: nothing of this file's own, and no question while its answer is
// empty. Staff's words in the reader's language under the question in it, else their English under the English question.
function _rhWx() {
  const W = (S._rhQ && S._rhQ.wx) || {}, L = S.lang || 'en', m = new Date(Date.now() + 108e5).getUTCMonth() + 1;
  return [['weather', 'qWx'], m >= 5 && m <= 10 && ['heat', 'qHeat']].filter(Boolean).map(([f, k]) => {
    const v = W[f], g = (c) => (typeof v === 'string' ? (c === 'en' ? v.trim() : '') : v && typeof v[c] === 'string' ? v[c].trim() : ''), a = g(L);
    return a ? { q: _rhT(k), a } : { q: RH_T[k][0], a: g('en') };
  }).filter((x) => x.a);
}
function _rhQa() {
  const L = S.lang || 'en', list = S._rhQ && S._rhQ.list, s = (v) => (typeof v === 'string' ? v.trim() : '');
  const own = !list ? RH_QA.map((x) => ({ q: _rhL(x.q), a: _rhL(x.a) })) : list.map((it) => {
    const q = (it && it.q) || {}, a = (it && it.a) || {};
    // a staff pair in the reader's language only when both halves are there; otherwise the English pair (or the
    // built-in one), so a question never sits over an answer in another language (mod7-5)
    if (s(q[L]) && s(a[L])) return { q: s(q[L]), a: s(a[L]) };
    const k = RH_QA.find((d) => d.q[0] === s(q.en) && d.a[0] === s(a.en));
    return k ? { q: _rhL(k.q), a: _rhL(k.a) } : { q: s(q.en), a: s(a.en) };
  }).filter((x) => x.q && x.a);
  const low = (x) => x.trim().toLowerCase(), asked = new Set(own.map((x) => low(x.q))); // a question staff's list asks already is not asked twice
  return own.concat(_rhWx().filter((x) => !asked.has(low(x.q))));
}
// An answer is plain text; an https address in it reads as a link, as on micromobility.sa/help (lib/help-answer.ts): a place
// on a map as "Map", a WhatsApp chat as its number, anything else as the address without its https://. The sentence's own
// full stop is not the address's. Line breaks stay (.rh-q p). The community application's address opens as the app's own
// Apply does (_commApply): the rider's language and sign-in go along.
const RH_APPLY = 'https://micromobility.sa/community/registration';
function _rhAns(a) {
  a = String(a);
  let h = '', at = 0;
  for (const m of a.matchAll(/https:\/\/[^\s<>"'«»“”]+/g)) {
    const href = m[0].replace(/[.,;:!?)\]،؛؟。]+$/, '');
    let u; try { u = new URL(href); } catch (_) { continue; }
    const wa = u.hostname === 'wa.me' ? (/^\/(\d{8,15})$/.exec(u.pathname) || [])[1] : '';
    const map = ['maps.app.goo.gl', 'maps.google.com', 'maps.apple.com'].includes(u.hostname) || (/^(www\.)?google\.com$/.test(u.hostname) && u.pathname.startsWith('/maps'));
    const txt = wa ? (/^9665\d{8}$/.test(wa) ? `+966 ${wa.slice(3, 5)} ${wa.slice(5, 8)} ${wa.slice(8)}` : '+' + wa) : map ? _rhT('map') : href.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '');
    h += esc(a.slice(at, m.index)) + (href === RH_APPLY ? `<button type="button" class="rh-lnk" dir="ltr" data-on-click="${_on('_commApply')}">${esc(txt)}</button>` : `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer"${map ? '' : ' dir="ltr"'}>${esc(txt)}</a>`);
    at = m.index + href.length;
  }
  return h + esc(a.slice(at));
}
function _rhQaHtml() {
  return _rhQa().map((x) => `<details class="rh-q"><summary><span dir="auto">${esc(x.q)}</span></summary><p dir="auto">${_rhAns(x.a)}</p></details>`).join('');
}
function _rhQaPaint() {
  const h = document.getElementById('rh-qs');
  if (!h) return;
  // the ones open stay open, by their place in the list
  const open = [...h.querySelectorAll('details')].map((d) => d.open);
  h.innerHTML = _rhQaHtml();
  _rhOpenSet(h, open);
}
// The answers open, kept in S._rhOpen as the rider opens and closes them, so a repaint of the whole account page opens
// them again (mod7-6). 'toggle' does not bubble: listened for once, in the capture phase.
function _rhOpenSet(h, open) { h.querySelectorAll('details').forEach((d, i) => { if (open && open[i]) d.open = true; }); }
document.addEventListener('toggle', (e) => {
  const h = e.target && e.target.closest ? e.target.closest('#rh-qs') : null;
  if (h) S._rhOpen = [...h.querySelectorAll('details')].map((d) => d.open);
}, true);
// ── The page ─────────────────────────────────────────────────────────────────────────────────────────────────────
// S._rhM: {id: the account, text: what is typed (kept through the account page's repaints), ref: the reference of the
// message sent, err, busy}.
function _rhPage() {
  const h = document.getElementById('rh-help'), c = S.loggedIn || getSession(), dep = window._rhDeps || {};
  if (!h || !c) return;
  _rhQaLoad();
  const M = S._rhM && S._rhM.id === c.id ? S._rhM : (S._rhM = { id: c.id, text: '', ref: '', err: '', busy: false });
  const ic = (k, px) => (dep.ic ? dep.ic(k, px) : ''), w = (k) => (dep.words ? dep.words(k) : k), biz = dep.biz || '966566668818';
  const qs0 = document.getElementById('rh-qs'), open = qs0 ? [...qs0.querySelectorAll('details')].map((d) => d.open) : S._rhOpen;
  h.innerHTML = `<div class="rh-qs" id="rh-qs">${_rhQaHtml()}</div>
    <section class="form-section acc-pg-card rh-ask" aria-labelledby="rh-ask-h">
      <h3 class="rh-ask-h" id="rh-ask-h">${_rhT('askH')}</h3>
      <div id="rh-ask-body">${_rhAskHtml(M, ic)}</div>
    </section>
    <div class="rh-talk">
      <a class="btn-secondary rh-talk-wa" href="https://wa.me/${esc(biz)}" target="_blank" rel="noopener noreferrer">${ic('chat', 18)}<span>${esc(w('rhWa'))}</span></a>
      <a class="btn-secondary rh-talk-call" href="tel:+${esc(biz)}">${ic('phone', 18)}<span>${esc(w('rhCall'))}</span></a>
    </div>`;
  const qs = document.getElementById('rh-qs'); if (qs) _rhOpenSet(qs, open);
}
function _rhAskHtml(M, ic) {
  if (M.ref) {
    return `<p class="rh-sent" id="rh-sent" role="status" tabindex="-1">${ic('tick', 18)}<span>${_rhT('sent')}</span><bdi dir="ltr" class="rh-ref">${esc(M.ref)}</bdi></p>
      <button type="button" class="btn-secondary rh-again" data-on-click="${_on('_rhAgain')}">${_rhT('again')}</button>`;
  }
  return `<label class="rh-lbl" for="rh-msg">${_rhT('msgL')}</label>
      <textarea id="rh-msg" dir="auto" placeholder=" " class="rh-ta" maxlength="2000" rows="4" data-on-input="${_on('_rhInput', _EL)}">${esc(M.text)}</textarea>
      <div id="rh-err" class="rh-err" role="alert">${esc(M.err)}</div>
      <button type="button" class="btn-primary rh-send" data-on-click="${_on('_rhSend')}"${M.busy ? ' disabled' : ''}>${_rhT('send')}</button>`;
}
function _rhAskPaint(focus) {
  const b = document.getElementById('rh-ask-body'), dep = window._rhDeps || {};
  if (!b || !S._rhM) return;
  b.innerHTML = _rhAskHtml(S._rhM, (k, px) => (dep.ic ? dep.ic(k, px) : ''));
  if (focus) { const el = document.getElementById(focus); if (el) try { el.focus({ preventScroll: true }); } catch (_) {} }
}
function _rhInput(el) { if (S._rhM) { S._rhM.text = el.value; if (S._rhM.err) { S._rhM.err = ''; const e = document.getElementById('rh-err'); if (e) e.textContent = ''; } } }
function _rhAgain() { if (S._rhM) { S._rhM.ref = ''; S._rhM.text = ''; S._rhM.err = ''; _rhAskPaint('rh-msg'); } }
function _rhErr(k) {
  const msg = k ? _rhT(k) : '', e = document.getElementById('rh-err');
  if (S._rhM) S._rhM.err = msg;
  if (e) e.textContent = msg;
}
// The reply-to the server asks for (a name, and a mobile or an email): the account's own, each only in a shape the
// function takes (a Saudi mobile is +9665 and eight digits; one kept as 05xxxxxxxx is written that way).
function _rhPhone(p) { p = String(p || '').replace(/[\s-]/g, ''); if (/^05\d{8}$/.test(p)) p = '+966' + p.slice(1); return /^\+[1-9][0-9]{7,14}$/.test(p) && (!/^\+966/.test(p) || /^\+9665[0-9]{8}$/.test(p)) ? p : null; }
function _rhEmail(e) { e = String(e || '').trim().toLowerCase(); return /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e) && e.length <= 254 ? e : null; }
async function _rhSend() {
  const c = S.loggedIn || getSession(), M = S._rhM, ta = document.getElementById('rh-msg'), dep = window._rhDeps || {};
  if (!c || !M || M.busy || !ta) return;
  const msg = ta.value.trim().slice(0, 2000);
  // M.pre: the ride and its date that Help in a ticket's More wrote into the box (app.src.html): alone they are no message yet
  if (!msg || msg === String(M.pre || '').trim()) { _rhErr('errEmpty'); try { ta.focus(); } catch (_) {} return; }
  if (dep.offline && dep.offline(() => _rhSend())) return;
  const phone = _rhPhone(c.phone), email = _rhEmail(c.email);
  if (!phone && !email) { _rhErr('errContact'); return; }
  M.busy = true; _rhErr('');
  const btn = document.querySelector('#rh-help .rh-send');
  if (btn) btn.disabled = true;
  // the account's name as site_message_send's name check takes it (_name_chars_ok: letters, marks, spaces and a period
  // after a letter): a name staff typed with a dash or a digit, or one from before the name rule, is refused with 'name'
  // otherwise, which the rider cannot change here (bug hunt 2026-11-18 mods0-6). The message carries the account's id.
  // ...nor what _name_chars_ok refuses although it is a letter or a mark: U+2000-U+2BFF and the emoji selector U+FE0F (mod7-1)
  let name = String(c.name || '').replace(/[^\p{L}\p{M}\s.]+/gu, ' ').replace(/[\u2000-\u2bff\ufe0f]+/gu, ' ').replace(/(^|[\s.])\.+/gu, '$1').replace(/\s+/g, ' ').trim().slice(0, 120).trim() || 'Rider';
  let r;
  for (let n = 0; n < 2; n++) {
    try {
      r = await sb.rpc('site_message_send', { p: { kind: 'help', topic: 'app', name, phone, email, message: msg, lang: S.lang || 'en', customer_id: c.id, token: c.session_token || '' } });
    } catch (e) { r = { error: e }; }
    if (!(r && !r.error && r.data && r.data.ok === false && r.data.error === 'name' && name !== 'Rider')) break;
    name = 'Rider'; // a name the check still refuses: the message goes as 'Rider' (it carries the account's id)
  }
  M.busy = false;
  const d = r && !r.error ? r.data : null;
  if (S._rhM !== M) return; // another account meanwhile
  if (d && d.ok === true) {
    M.ref = String(d.ref || ''); M.text = ''; M.err = '';
    _rhAskPaint('rh-sent'); // the page says it (a status line in place of the form), so no toast as well
    return;
  }
  const b = document.querySelector('#rh-help .rh-send');
  if (b) b.disabled = false;
  _rhErr(d && d.error === 'throttled' ? 'errBusy' : d && d.error === 'contact' ? 'errContact' : 'err');
}
window._rhPage = _rhPage;

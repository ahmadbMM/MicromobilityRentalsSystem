// The MMC x KAUST collection, the rider's page (the owner, 2026-12-02: "create a new featured t-shirts and hoodies selling
// page on both website and booking app ... put the micromobility bank account details and ask them to transfer the money to
// it in order to purchase it and ask them to attach the payment proof and let staff approve it later in order to reserve
// them a t-shirt"; migration 20261202120000). One centred pop-up, opened from the home's pinned card, its once-per-person
// pop-up, or the sign-in page's card (app.src.html _mchOpen):
//   - each item (T-shirt, Hoodie): its pictures per colour, front and back; Black or White; S to 2XL, a sold-out size
//     disabled (the database says in stock or sold out, never how many); the rider's own price, the full one struck through
//     when theirs is lower, named Member price or Event price; incl. VAT;
//   - the size chart staff fill in (merch_settings.size_chart), else a line that says it comes soon: no invented numbers;
//   - the order (several lines), where it is collected (KAUST Triathlon only until its day ends, Riyadh), the bank details
//     with copy buttons, the reference to write in the transfer note (MK and four characters, no hyphen; made here, kept by the server when free), the proof
//     (a picture made small, or a PDF of 2 MB at most: required) and Send;
//   - My orders with their status (Waiting for check, Reserved, Handed over, Not accepted with our note, Cancelled), and
//     Cancel while one waits;
//   - the returns policy, the seller, the contact and the VAT and CR numbers once staff set them.
// Signed out, the page reads merch_public (full and member prices) and offers Sign in to order. Signed in, customer_merch.
// The prices are the server's: customer_merch_order works them out again from the account's tier.
// A file of its own, fetched when first opened, with its words in eleven languages; the build stamps its address (MCH_V).
// What it takes from the page comes in window._mchDeps (app.src.html _mchLoad). Hand-written, not generated.
/* global S, sb, esc, _on, _EL, _EV */
const MCH_LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh'];
const MCH_T = {
  title: ['MMC x KAUST collection', 'مجموعة MMC x KAUST', 'Collection MMC x KAUST', 'Colección MMC x KAUST', 'Coleção MMC x KAUST', 'MMC x KAUST کلیکشن', 'MMC x KAUST कलेक्शन', 'MMC x KAUST na koleksyon', 'MMC x KAUST संग्रह', 'MMC x KAUST কালেকশন', 'Koleksi MMC x KAUST'],
  intro: ['T-shirts and hoodies. Order here, pay by bank transfer, and collect your order once our team has checked the payment.', 'تيشيرتات وهوديز. الطلب من هنا، والدفع بتحويل بنكي، والاستلام بعد أن يتحقق فريقنا من الدفع.', 'T-shirts et sweats à capuche. Commandez ici, payez par virement et retirez votre commande une fois le paiement vérifié par notre équipe.', 'Camisetas y sudaderas. Pide aquí, paga por transferencia y recoge tu pedido cuando nuestro equipo haya comprobado el pago.', 'T-shirts e hoodies. Encomende aqui, pague por transferência e levante a encomenda depois de a nossa equipa confirmar o pagamento.', 'ٹی شرٹس اور ہوڈیز۔ یہاں آرڈر کریں، بینک ٹرانسفر سے ادائیگی کریں، اور ہماری ٹیم کی تصدیق کے بعد اپنا آرڈر وصول کریں۔', 'टी-शर्ट और हुडी। यहाँ ऑर्डर करें, बैंक ट्रांसफ़र से भुगतान करें, और हमारी टीम के भुगतान जाँचने के बाद अपना ऑर्डर लें।', 'Mga T-shirt at hoodie. Mag-order dito, magbayad sa bank transfer, at kunin ang order kapag nasuri na ng aming team ang bayad.', 'टी-सर्ट र हुडी। यहाँ अर्डर गर्नुहोस्, बैंक ट्रान्सफरबाट तिर्नुहोस्, र हाम्रो टोलीले भुक्तानी जाँचेपछि अर्डर लिनुहोस्।', 'টি-শার্ট ও হুডি। এখানে অর্ডার করুন, ব্যাংক ট্রান্সফারে টাকা দিন, আর আমাদের টিম পেমেন্ট যাচাই করার পর অর্ডার নিন।', 'Baju-T dan hoodie. Pesan di sini, bayar melalui pindahan bank, dan ambil pesanan selepas pasukan kami menyemak bayaran.'],
  tee: ['T-shirt', 'تيشيرت', 'T-shirt', 'Camiseta', 'T-shirt', 'ٹی شرٹ', 'टी-शर्ट', 'T-shirt', 'टी-सर्ट', 'টি-শার্ট', 'Baju-T'],
  hoodie: ['Hoodie', 'هودي', 'Sweat à capuche', 'Sudadera', 'Hoodie', 'ہوڈی', 'हुडी', 'Hoodie', 'हुडी', 'হুডি', 'Hoodie'],
  black: ['Black', 'أسود', 'Noir', 'Negro', 'Preto', 'سیاہ', 'काला', 'Itim', 'कालो', 'কালো', 'Hitam'],
  white: ['White', 'أبيض', 'Blanc', 'Blanco', 'Branco', 'سفید', 'सफ़ेद', 'Puti', 'सेतो', 'সাদা', 'Putih'],
  front: ['Front', 'الأمام', 'Devant', 'Delante', 'Frente', 'سامنے', 'आगे', 'Harap', 'अगाडि', 'সামনে', 'Depan'],
  back: ['Back', 'الخلف', 'Dos', 'Espalda', 'Costas', 'پیچھے', 'पीछे', 'Likod', 'पछाडि', 'পেছনে', 'Belakang'],
  colour: ['Colour', 'اللون', 'Couleur', 'Color', 'Cor', 'رنگ', 'रंग', 'Kulay', 'रङ', 'রং', 'Warna'],
  size: ['Size', 'المقاس', 'Taille', 'Talla', 'Tamanho', 'سائز', 'साइज़', 'Sukat', 'साइज', 'সাইজ', 'Saiz'],
  qty: ['Quantity', 'الكمية', 'Quantité', 'Cantidad', 'Quantidade', 'تعداد', 'मात्रा', 'Dami', 'संख्या', 'পরিমাণ', 'Kuantiti'],
  fewer: ['One fewer', 'أقل بواحد', 'Un de moins', 'Uno menos', 'Menos um', 'ایک کم', 'एक कम', 'Bawasan ng isa', 'एउटा कम', 'একটি কম', 'Kurang satu'],
  more: ['One more', 'واحد إضافي', 'Un de plus', 'Uno más', 'Mais um', 'ایک اور', 'एक और', 'Dagdagan ng isa', 'एउटा थप', 'আরও একটি', 'Tambah satu'],
  inclVat: ['incl. VAT', 'شامل الضريبة', 'TVA incluse', 'IVA incluido', 'IVA incluído', 'VAT سمیت', 'VAT सहित', 'kasama ang VAT', 'VAT सहित', 'VAT সহ', 'termasuk VAT'],
  memberPrice: ['Member price', 'سعر الأعضاء', 'Prix membre', 'Precio de miembro', 'Preço de membro', 'ممبر قیمت', 'सदस्य मूल्य', 'Presyo ng miyembro', 'सदस्य मूल्य', 'সদস্য মূল্য', 'Harga ahli'],
  eventPrice: ['Event price', 'سعر الفعالية', 'Prix événement', 'Precio de evento', 'Preço de evento', 'ایونٹ قیمت', 'इवेंट मूल्य', 'Presyo para sa event', 'कार्यक्रम मूल्य', 'ইভেন্ট মূল্য', 'Harga acara'],
  membersAt: ['Community members: {0}', 'أعضاء المجتمع: {0}', 'Membres de la communauté : {0}', 'Miembros de la comunidad: {0}', 'Membros da comunidade: {0}', 'کمیونٹی ممبرز: {0}', 'कम्युनिटी सदस्य: {0}', 'Mga miyembro ng community: {0}', 'सामुदायिक सदस्य: {0}', 'কমিউনিটি সদস্য: {0}', 'Ahli komuniti: {0}'],
  soldOut: ['Sold out', 'نفدت الكمية', 'Épuisé', 'Agotado', 'Esgotado', 'ختم ہو گیا', 'स्टॉक ख़त्म', 'Ubos na', 'सकियो', 'স্টক শেষ', 'Habis dijual'],
  allSoldOut: ['This colour is sold out in every size.', 'هذا اللون نفد بكل المقاسات.', 'Cette couleur est épuisée dans toutes les tailles.', 'Este color está agotado en todas las tallas.', 'Esta cor está esgotada em todos os tamanhos.', 'یہ رنگ ہر سائز میں ختم ہو گیا ہے۔', 'यह रंग हर साइज़ में ख़त्म हो गया है।', 'Ubos na ang kulay na ito sa lahat ng sukat.', 'यो रङ सबै साइजमा सकियो।', 'এই রং সব সাইজে শেষ।', 'Warna ini habis dalam semua saiz.'],
  pickSize: ['Pick a size', 'اختيار المقاس', 'Choisissez une taille', 'Elige una talla', 'Escolha um tamanho', 'سائز منتخب کریں', 'साइज़ चुनें', 'Pumili ng sukat', 'साइज छान्नुहोस्', 'সাইজ বেছে নিন', 'Pilih saiz'],
  add: ['Add to order', 'إضافة إلى الطلب', 'Ajouter à la commande', 'Añadir al pedido', 'Adicionar à encomenda', 'آرڈر میں شامل کریں', 'ऑर्डर में जोड़ें', 'Idagdag sa order', 'अर्डरमा थप्नुहोस्', 'অর্ডারে যোগ করুন', 'Tambah ke pesanan'],
  added: ['Added to your order', 'أُضيفت إلى طلبك', 'Ajouté à votre commande', 'Añadido a tu pedido', 'Adicionado à sua encomenda', 'آپ کے آرڈر میں شامل ہو گیا', 'आपके ऑर्डर में जुड़ गया', 'Naidagdag sa iyong order', 'तपाईंको अर्डरमा थपियो', 'আপনার অর্ডারে যোগ হয়েছে', 'Ditambah ke pesanan anda'],
  maxLine: ['At most 10 of one size and colour, and 20 lines in one order.', 'بحد أقصى 10 من المقاس واللون نفسه، و20 سطرًا في الطلب الواحد.', '10 au plus par taille et couleur, et 20 lignes par commande.', 'Como máximo 10 de una talla y color, y 20 líneas por pedido.', 'No máximo 10 de um tamanho e cor, e 20 linhas por encomenda.', 'ایک سائز اور رنگ کے زیادہ سے زیادہ 10، اور ایک آرڈر میں 20 لائنیں۔', 'एक साइज़ और रंग के अधिकतम 10, और एक ऑर्डर में 20 पंक्तियाँ।', 'Hanggang 10 bawat sukat at kulay, at 20 linya bawat order.', 'एउटै साइज र रङका बढीमा 10, र एउटा अर्डरमा 20 लाइन।', 'একই সাইজ ও রঙে সর্বোচ্চ 10টি, আর এক অর্ডারে 20 লাইন।', 'Paling banyak 10 bagi satu saiz dan warna, dan 20 baris dalam satu pesanan.'],
  chartT: ['Size chart', 'جدول المقاسات', 'Guide des tailles', 'Guía de tallas', 'Tabela de tamanhos', 'سائز چارٹ', 'साइज़ चार्ट', 'Size chart', 'साइज चार्ट', 'সাইজ চার্ট', 'Carta saiz'],
  chartNone: ['The measurements of each size will be posted here soon. Message us on WhatsApp if you need help choosing.', 'ستُنشر قياسات كل مقاس هنا قريبًا. للمساعدة في الاختيار، يُرجى مراسلتنا عبر واتساب.', 'Les mesures de chaque taille seront bientôt publiées ici. Écrivez-nous sur WhatsApp si vous avez besoin d’aide pour choisir.', 'Pronto publicaremos aquí las medidas de cada talla. Escríbenos por WhatsApp si necesitas ayuda para elegir.', 'As medidas de cada tamanho serão publicadas aqui em breve. Fale connosco no WhatsApp se precisar de ajuda a escolher.', 'ہر سائز کی پیمائش جلد یہاں دی جائے گی۔ انتخاب میں مدد چاہیے تو ہمیں واٹس ایپ پر پیغام بھیجیں۔', 'हर साइज़ का माप जल्द ही यहाँ दिया जाएगा। चुनने में मदद चाहिए तो हमें WhatsApp पर संदेश भेजें।', 'Ilalagay dito sa lalong madaling panahon ang sukat ng bawat size. Mag-message sa amin sa WhatsApp kung kailangan mo ng tulong.', 'हरेक साइजको नाप छिट्टै यहाँ राखिनेछ। छनोटमा सहयोग चाहिए भने WhatsApp मा सन्देश पठाउनुहोस्।', 'প্রতিটি সাইজের মাপ শিগগিরই এখানে দেওয়া হবে। বেছে নিতে সাহায্য লাগলে WhatsApp-এ আমাদের লিখুন।', 'Ukuran setiap saiz akan disiarkan di sini tidak lama lagi. Hubungi kami di WhatsApp jika perlu bantuan memilih.'],
  cartT: ['Your order', 'طلبك', 'Votre commande', 'Tu pedido', 'A sua encomenda', 'آپ کا آرڈر', 'आपका ऑर्डर', 'Ang iyong order', 'तपाईंको अर्डर', 'আপনার অর্ডার', 'Pesanan anda'],
  cartEmpty: ['Nothing in your order yet. Pick a colour and a size above.', 'لا شيء في طلبك بعد. يبدأ الطلب باختيار اللون والمقاس في الأعلى.', 'Votre commande est vide. Choisissez une couleur et une taille plus haut.', 'Tu pedido está vacío. Elige un color y una talla arriba.', 'A sua encomenda está vazia. Escolha uma cor e um tamanho acima.', 'آپ کے آرڈر میں ابھی کچھ نہیں۔ اوپر سے رنگ اور سائز منتخب کریں۔', 'आपके ऑर्डर में अभी कुछ नहीं है। ऊपर से रंग और साइज़ चुनें।', 'Wala pang laman ang order mo. Pumili ng kulay at sukat sa itaas.', 'तपाईंको अर्डरमा अहिलेसम्म केही छैन। माथि रङ र साइज छान्नुहोस्।', 'আপনার অর্ডারে এখনও কিছু নেই। ওপরে রং ও সাইজ বেছে নিন।', 'Belum ada apa-apa dalam pesanan anda. Pilih warna dan saiz di atas.'],
  remove: ['Remove', 'إزالة', 'Retirer', 'Quitar', 'Remover', 'ہٹائیں', 'हटाएँ', 'Alisin', 'हटाउनुहोस्', 'সরান', 'Buang'],
  total: ['Total', 'الإجمالي', 'Total', 'Total', 'Total', 'کل', 'कुल', 'Kabuuan', 'जम्मा', 'মোট', 'Jumlah'],
  pickT: ['Where will you collect it?', 'مكان استلام الطلب', 'Où retirerez-vous votre commande ?', '¿Dónde lo recogerás?', 'Onde vai levantar?', 'آپ کہاں سے وصول کریں گے؟', 'आप कहाँ से लेंगे?', 'Saan mo ito kukunin?', 'तपाईं कहाँबाट लिनुहुन्छ?', 'কোথা থেকে নেবেন?', 'Di mana anda akan mengambilnya?'],
  pkKtri: ['At KAUST Triathlon, Fri 4 Dec', 'في ترايثلون كاوست، الجمعة 4 ديسمبر', 'Au KAUST Triathlon, ven. 4 déc.', 'En el KAUST Triathlon, vie. 4 dic.', 'No KAUST Triathlon, sex. 4 dez.', 'KAUST Triathlon پر، جمعہ 4 دسمبر', 'KAUST Triathlon पर, शुक्र 4 दिसंबर', 'Sa KAUST Triathlon, Biy 4 Dis', 'KAUST Triathlon मा, शुक्र 4 डिसेम्बर', 'KAUST Triathlon-এ, শুক্র 4 ডিসেম্বর', 'Di KAUST Triathlon, Jumaat 4 Dis'],
  pkBranch: ['At the MicroMobility branch, Sharafeyah', 'في فرع مايكروموبيليتي، الشرفية', 'À l’agence MicroMobility, Sharafeyah', 'En la tienda MicroMobility, Sharafeyah', 'Na loja MicroMobility, Sharafeyah', 'مائیکرو موبیلیٹی برانچ، شرفیہ', 'MicroMobility ब्रांच, शराफ़िया', 'Sa MicroMobility branch, Sharafeyah', 'MicroMobility शाखा, शराफिया', 'MicroMobility শাখা, শারাফিয়া', 'Di cawangan MicroMobility, Sharafeyah'],
  pkJcc: ['At the Jeddah Corniche Circuit (JCC)', 'في حلبة كورنيش جدة', 'Au Jeddah Corniche Circuit (JCC)', 'En el Jeddah Corniche Circuit (JCC)', 'No Jeddah Corniche Circuit (JCC)', 'جدہ کورنیش سرکٹ (JCC) پر', 'जेद्दा कॉर्निश सर्किट (JCC) पर', 'Sa Jeddah Corniche Circuit (JCC)', 'जेद्दा कर्निस सर्किट (JCC) मा', 'জেদ্দা কর্নিশ সার্কিট (JCC)-এ', 'Di Jeddah Corniche Circuit (JCC)'],
  pkSat: ['At the Saturday Social Ride', 'في جولة السبت الاجتماعية', 'À la Sortie sociale du samedi', 'En el Recorrido social del sábado', 'No Passeio social de sábado', 'ہفتے کی سوشل رائیڈ پر', 'शनिवार सोशल राइड पर', 'Sa Saturday Social Ride', 'शनिबार सामाजिक राइडमा', 'শনিবারের সোশ্যাল রাইডে', 'Di Kayuhan Sosial Sabtu'], // the Saturday Social Ride (the user, 2026-12-03)
  pickupK: ['Collection', 'الاستلام', 'Retrait', 'Recogida', 'Levantamento', 'وصولی', 'लेने की जगह', 'Kukunin sa', 'लिने ठाउँ', 'সংগ্রহ', 'Pengambilan'],
  payT: ['Pay by bank transfer', 'الدفع بتحويل بنكي', 'Payez par virement', 'Paga por transferencia', 'Pague por transferência', 'بینک ٹرانسفر سے ادائیگی کریں', 'बैंक ट्रांसफ़र से भुगतान करें', 'Magbayad sa bank transfer', 'बैंक ट्रान्सफरबाट तिर्नुहोस्', 'ব্যাংক ট্রান্সফারে টাকা দিন', 'Bayar melalui pindahan bank'],
  payHow: ['Transfer the exact total to this account, then attach the receipt below. We reserve your items once we see the payment in our bank.', 'يُرجى تحويل الإجمالي بالضبط إلى هذا الحساب، ثم إرفاق الإيصال أدناه. نحجز قطعك عندما نرى الدفعة في حسابنا البنكي.', 'Virez le total exact sur ce compte, puis joignez le reçu ci-dessous. Nous réservons vos articles dès que le paiement apparaît sur notre compte.', 'Transfiere el total exacto a esta cuenta y adjunta el comprobante abajo. Reservamos tus artículos cuando veamos el pago en nuestro banco.', 'Transfira o total exato para esta conta e anexe o comprovativo abaixo. Reservamos os seus artigos quando virmos o pagamento no nosso banco.', 'پوری رقم اس اکاؤنٹ میں ٹرانسفر کریں، پھر نیچے رسید منسلک کریں۔ ہمارے بینک میں ادائیگی دکھنے پر ہم آپ کی اشیاء ریزرو کر دیتے ہیں۔', 'पूरी कुल राशि इस खाते में ट्रांसफ़र करें, फिर नीचे रसीद जोड़ें। हमारे बैंक में भुगतान दिखते ही हम आपका सामान रिज़र्व कर देते हैं।', 'I-transfer ang eksaktong kabuuan sa account na ito, saka ilakip ang resibo sa ibaba. Irereserba namin ang mga item kapag nakita namin ang bayad sa aming bangko.', 'ठ्याक्कै जम्मा रकम यो खातामा ट्रान्सफर गर्नुहोस्, अनि तल रसिद जोड्नुहोस्। हाम्रो बैंकमा भुक्तानी देखेपछि हामी सामान आरक्षित गर्छौं।', 'মোট টাকা ঠিক এই অ্যাকাউন্টে ট্রান্সফার করুন, তারপর নিচে রসিদ যুক্ত করুন। আমাদের ব্যাংকে টাকা দেখলেই আমরা আপনার জিনিস রিজার্ভ করি।', 'Pindahkan jumlah tepat ke akaun ini, kemudian lampirkan resit di bawah. Kami menempah barangan anda sebaik sahaja bayaran kelihatan dalam bank kami.'],
  amount: ['Amount', 'المبلغ', 'Montant', 'Importe', 'Montante', 'رقم', 'राशि', 'Halaga', 'रकम', 'পরিমাণ', 'Amaun'],
  benef: ['Beneficiary', 'المستفيد', 'Bénéficiaire', 'Beneficiario', 'Beneficiário', 'وصول کنندہ', 'लाभार्थी', 'Benepisyaryo', 'लाभग्राही', 'সুবিধাভোগী', 'Penerima'],
  bank: ['Bank', 'البنك', 'Banque', 'Banco', 'Banco', 'بینک', 'बैंक', 'Bangko', 'बैंक', 'ব্যাংক', 'Bank'],
  iban: ['IBAN', 'الآيبان', 'IBAN', 'IBAN', 'IBAN', 'IBAN', 'IBAN', 'IBAN', 'IBAN', 'IBAN', 'IBAN'],
  acct: ['Account number', 'رقم الحساب', 'Numéro de compte', 'Número de cuenta', 'Número de conta', 'اکاؤنٹ نمبر', 'खाता संख्या', 'Account number', 'खाता नम्बर', 'অ্যাকাউন্ট নম্বর', 'Nombor akaun'],
  refK: ['Reference', 'المرجع', 'Référence', 'Referencia', 'Referência', 'حوالہ', 'संदर्भ', 'Reference', 'सन्दर्भ', 'রেফারেন্স', 'Rujukan'],
  refNote: ['Write {0} in the transfer note so we can match your payment.', 'يُرجى كتابة {0} في ملاحظة التحويل حتى نطابق دفعتك.', 'Indiquez {0} dans le libellé du virement pour que nous retrouvions votre paiement.', 'Escribe {0} en el concepto de la transferencia para que identifiquemos tu pago.', 'Escreva {0} na descrição da transferência para identificarmos o pagamento.', 'ٹرانسفر نوٹ میں {0} لکھیں تاکہ ہم آپ کی ادائیگی پہچان سکیں۔', 'ट्रांसफ़र नोट में {0} लिखें ताकि हम आपका भुगतान पहचान सकें।', 'Isulat ang {0} sa transfer note para matukoy namin ang bayad mo.', 'ट्रान्सफर नोटमा {0} लेख्नुहोस् ताकि हामी तपाईंको भुक्तानी चिनौं।', 'ট্রান্সফার নোটে {0} লিখুন যাতে আমরা আপনার পেমেন্ট মেলাতে পারি।', 'Tulis {0} dalam nota pindahan supaya kami dapat memadankan bayaran anda.'],
  copy: ['Copy', 'نسخ', 'Copier', 'Copiar', 'Copiar', 'کاپی', 'कॉपी', 'Kopyahin', 'कपी', 'কপি', 'Salin'],
  copied: ['Copied', 'تم النسخ', 'Copié', 'Copiado', 'Copiado', 'کاپی ہو گیا', 'कॉपी हो गया', 'Nakopya', 'कपी भयो', 'কপি হয়েছে', 'Disalin'],
  proofT: ['Payment receipt (screenshot or PDF)', 'إيصال الدفع (لقطة شاشة أو PDF)', 'Reçu de paiement (capture d’écran ou PDF)', 'Recibo de pago (captura de pantalla o PDF)', 'Recibo de pagamento (captura de ecrã ou PDF)', 'ادائیگی کی رسید (اسکرین شاٹ یا PDF)', 'भुगतान की रसीद (स्क्रीनशॉट या PDF)', 'Resibo ng bayad (screenshot o PDF)', 'भुक्तानीको रसिद (स्क्रिनसट वा PDF)', 'পেমেন্টের রসিদ (স্ক্রিনশট বা PDF)', 'Resit bayaran (tangkapan skrin atau PDF)'],
  proofPick: ['Attach the receipt', 'إرفاق الإيصال', 'Joindre le reçu', 'Adjuntar el comprobante', 'Anexar o comprovativo', 'رسید منسلک کریں', 'रसीद जोड़ें', 'Ilakip ang resibo', 'रसिद जोड्नुहोस्', 'রসিদ যুক্ত করুন', 'Lampirkan resit'],
  proofChange: ['Change file', 'تغيير الملف', 'Changer de fichier', 'Cambiar archivo', 'Alterar ficheiro', 'فائل بدلیں', 'फ़ाइल बदलें', 'Palitan ang file', 'फाइल बदल्नुहोस्', 'ফাইল বদলান', 'Tukar fail'],
  proofBad: ['Attach a picture, or a PDF of 2 MB at most.', 'يُرجى إرفاق صورة، أو ملف PDF لا يتجاوز 2 ميغابايت.', 'Joignez une image, ou un PDF de 2 Mo au plus.', 'Adjunta una imagen o un PDF de 2 MB como máximo.', 'Anexe uma imagem ou um PDF com 2 MB no máximo.', 'تصویر یا زیادہ سے زیادہ 2 MB کی PDF منسلک کریں۔', 'तस्वीर या अधिकतम 2 MB की PDF जोड़ें।', 'Maglakip ng larawan, o PDF na hindi lalampas sa 2 MB.', 'तस्बिर वा बढीमा 2 MB को PDF जोड्नुहोस्।', 'ছবি বা সর্বোচ্চ 2 MB-এর PDF যুক্ত করুন।', 'Lampirkan gambar, atau PDF tidak melebihi 2 MB.'],
  send: ['Send order', 'إرسال الطلب', 'Envoyer la commande', 'Enviar pedido', 'Enviar encomenda', 'آرڈر بھیجیں', 'ऑर्डर भेजें', 'Ipadala ang order', 'अर्डर पठाउनुहोस्', 'অর্ডার পাঠান', 'Hantar pesanan'],
  sending: ['Sending…', 'جارٍ الإرسال…', 'Envoi…', 'Enviando…', 'A enviar…', 'بھیجا جا رہا ہے…', 'भेजा जा रहा है…', 'Ipinapadala…', 'पठाउँदै…', 'পাঠানো হচ্ছে…', 'Menghantar…'],
  signInT: ['Sign in to order', 'تسجيل الدخول للطلب', 'Connectez-vous pour commander', 'Inicia sesión para pedir', 'Inicie sessão para encomendar', 'آرڈر کے لیے سائن ان کریں', 'ऑर्डर के लिए साइन इन करें', 'Mag-sign in para mag-order', 'अर्डर गर्न साइन इन गर्नुहोस्', 'অর্ডার করতে সাইন ইন করুন', 'Log masuk untuk memesan'],
  signInP: ['You need a MicroMobility account to order. Member and event prices show once you sign in.', 'يلزم حساب في مايكروموبيليتي للطلب. تظهر أسعار الأعضاء والفعاليات بعد تسجيل الدخول.', 'Il faut un compte MicroMobility pour commander. Les prix membre et événement s’affichent une fois connecté.', 'Necesitas una cuenta de MicroMobility para pedir. Los precios de miembro y de evento aparecen al iniciar sesión.', 'Precisa de uma conta MicroMobility para encomendar. Os preços de membro e de evento aparecem depois de iniciar sessão.', 'آرڈر کے لیے مائیکرو موبیلیٹی اکاؤنٹ چاہیے۔ سائن ان کے بعد ممبر اور ایونٹ قیمتیں نظر آتی ہیں۔', 'ऑर्डर के लिए MicroMobility खाता चाहिए। साइन इन करने पर सदस्य और इवेंट मूल्य दिखते हैं।', 'Kailangan mo ng MicroMobility account para mag-order. Lalabas ang presyo para sa miyembro at event kapag naka-sign in ka.', 'अर्डर गर्न MicroMobility खाता चाहिन्छ। साइन इन गरेपछि सदस्य र कार्यक्रम मूल्य देखिन्छ।', 'অর্ডার করতে MicroMobility অ্যাকাউন্ট লাগবে। সাইন ইন করলে সদস্য ও ইভেন্ট মূল্য দেখা যাবে।', 'Anda perlu akaun MicroMobility untuk memesan. Harga ahli dan acara dipaparkan selepas log masuk.'],
  closed: ['Orders are closed for now.', 'الطلبات مغلقة حاليًا.', 'Les commandes sont fermées pour le moment.', 'Los pedidos están cerrados por ahora.', 'As encomendas estão fechadas de momento.', 'فی الحال آرڈرز بند ہیں۔', 'अभी ऑर्डर बंद हैं।', 'Sarado muna ang pag-order.', 'अहिले अर्डर बन्द छ।', 'এখন অর্ডার বন্ধ।', 'Pesanan ditutup buat masa ini.'],
  sentT: ['Order sent', 'تم إرسال الطلب', 'Commande envoyée', 'Pedido enviado', 'Encomenda enviada', 'آرڈر بھیج دیا گیا', 'ऑर्डर भेज दिया गया', 'Naipadala ang order', 'अर्डर पठाइयो', 'অর্ডার পাঠানো হয়েছে', 'Pesanan dihantar'],
  sentP: ['Order {0} is with our team. We check the transfer in our bank, then reserve your items. Follow it under My orders.', 'الطلب {0} لدى فريقنا. نتحقق من التحويل في حسابنا البنكي، ثم نحجز قطعك. تظهر حالته في «طلباتي».', 'La commande {0} est entre les mains de notre équipe. Nous vérifions le virement, puis réservons vos articles. Suivez-la dans Mes commandes.', 'El pedido {0} está con nuestro equipo. Comprobamos la transferencia en el banco y reservamos tus artículos. Síguelo en Mis pedidos.', 'A encomenda {0} está com a nossa equipa. Verificamos a transferência no banco e reservamos os seus artigos. Acompanhe-a em As minhas encomendas.', 'آرڈر {0} ہماری ٹیم کے پاس ہے۔ ہم بینک میں ٹرانسفر چیک کر کے آپ کی اشیاء ریزرو کرتے ہیں۔ میرے آرڈرز میں دیکھیں۔', 'ऑर्डर {0} हमारी टीम के पास है। हम बैंक में ट्रांसफ़र जाँचकर आपका सामान रिज़र्व करते हैं। मेरे ऑर्डर में देखें।', 'Nasa aming team na ang order {0}. Susuriin namin ang transfer sa bangko, saka irereserba ang mga item mo. Tingnan sa Aking mga order.', 'अर्डर {0} हाम्रो टोलीसँग छ। हामी बैंकमा ट्रान्सफर जाँचेर सामान आरक्षित गर्छौं। मेरा अर्डरमा हेर्नुहोस्।', 'অর্ডার {0} আমাদের টিমের কাছে। আমরা ব্যাংকে ট্রান্সফার যাচাই করে আপনার জিনিস রিজার্ভ করি। আমার অর্ডারে দেখুন।', 'Pesanan {0} ada dengan pasukan kami. Kami menyemak pindahan dalam bank, kemudian menempah barangan anda. Ikuti di Pesanan saya.'],
  mineT: ['My orders', 'طلباتي', 'Mes commandes', 'Mis pedidos', 'As minhas encomendas', 'میرے آرڈرز', 'मेरे ऑर्डर', 'Aking mga order', 'मेरा अर्डर', 'আমার অর্ডার', 'Pesanan saya'],
  stPending: ['Waiting for check', 'بانتظار التحقق', 'En attente de vérification', 'Pendiente de comprobación', 'A aguardar verificação', 'تصدیق کا انتظار', 'जाँच का इंतज़ार', 'Hinihintay ang pagsusuri', 'जाँचको पर्खाइमा', 'যাচাইয়ের অপেক্ষায়', 'Menunggu semakan'],
  stApproved: ['Reserved', 'محجوز', 'Réservé', 'Reservado', 'Reservado', 'ریزرو', 'रिज़र्व', 'Nakareserba', 'आरक्षित', 'রিজার্ভড', 'Ditempah'],
  stHanded: ['Handed over', 'تم التسليم', 'Remis', 'Entregado', 'Entregue', 'حوالے کر دیا گیا', 'सौंप दिया गया', 'Naibigay na', 'हस्तान्तरण भयो', 'হস্তান্তর করা হয়েছে', 'Telah diserahkan'],
  stRejected: ['Not accepted', 'لم يُقبل', 'Non acceptée', 'No aceptado', 'Não aceite', 'قبول نہیں ہوا', 'स्वीकार नहीं हुआ', 'Hindi tinanggap', 'स्वीकार भएन', 'গৃহীত হয়নি', 'Tidak diterima'],
  stCancelled: ['Cancelled', 'أُلغي', 'Annulée', 'Cancelado', 'Cancelada', 'منسوخ', 'रद्द', 'Kinansela', 'रद्द', 'বাতিল', 'Dibatalkan'],
  replyK: ['Our note', 'ملاحظتنا', 'Notre note', 'Nuestra nota', 'A nossa nota', 'ہمارا نوٹ', 'हमारा नोट', 'Aming tala', 'हाम्रो टिप्पणी', 'আমাদের নোট', 'Nota kami'],
  orderedOn: ['Ordered {0}', 'طُلب في {0}', 'Commandée le {0}', 'Pedido el {0}', 'Encomendada a {0}', '{0} کو آرڈر کیا', '{0} को ऑर्डर किया', 'Inorder noong {0}', '{0} मा अर्डर गरियो', '{0} তারিখে অর্ডার', 'Dipesan {0}'],
  cancel: ['Cancel order', 'إلغاء الطلب', 'Annuler la commande', 'Cancelar pedido', 'Cancelar encomenda', 'آرڈر منسوخ کریں', 'ऑर्डर रद्द करें', 'Kanselahin ang order', 'अर्डर रद्द गर्नुहोस्', 'অর্ডার বাতিল করুন', 'Batalkan pesanan'],
  cancelSure: ['Tap again to cancel', 'الضغط مرة أخرى للإلغاء', 'Touchez encore pour annuler', 'Toca otra vez para cancelar', 'Toque de novo para cancelar', 'منسوخ کرنے کے لیے دوبارہ ٹیپ کریں', 'रद्द करने के लिए फिर टैप करें', 'I-tap ulit para kanselahin', 'रद्द गर्न फेरि थिच्नुहोस्', 'বাতিল করতে আবার চাপুন', 'Ketik sekali lagi untuk membatalkan'],
  cancelled: ['Order cancelled', 'أُلغي الطلب', 'Commande annulée', 'Pedido cancelado', 'Encomenda cancelada', 'آرڈر منسوخ ہو گیا', 'ऑर्डर रद्द हुआ', 'Nakansela ang order', 'अर्डर रद्द भयो', 'অর্ডার বাতিল হয়েছে', 'Pesanan dibatalkan'],
  cancelNo: ['This order can no longer be cancelled.', 'لم يعد بالإمكان إلغاء هذا الطلب.', 'Cette commande ne peut plus être annulée.', 'Este pedido ya no se puede cancelar.', 'Esta encomenda já não pode ser cancelada.', 'یہ آرڈر اب منسوخ نہیں ہو سکتا۔', 'यह ऑर्डर अब रद्द नहीं हो सकता।', 'Hindi na makakansela ang order na ito.', 'यो अर्डर अब रद्द गर्न मिल्दैन।', 'এই অর্ডার আর বাতিল করা যাবে না।', 'Pesanan ini tidak boleh dibatalkan lagi.'],
  errStock: ['Some sizes in your order just sold out. They are marked in your order: change them and send again.', 'نفدت بعض المقاسات في طلبك للتو، وهي معلّمة في طلبك: يُرجى تغييرها ثم الإرسال مرة أخرى.', 'Certaines tailles viennent d’être épuisées. Elles sont signalées dans votre commande : modifiez-les et renvoyez.', 'Algunas tallas se acaban de agotar. Están marcadas en tu pedido: cámbialas y vuelve a enviar.', 'Alguns tamanhos acabaram de esgotar. Estão assinalados na encomenda: altere-os e envie de novo.', 'آپ کے آرڈر کے کچھ سائز ابھی ختم ہو گئے۔ ان پر نشان لگا ہے: بدل کر دوبارہ بھیجیں۔', 'आपके ऑर्डर के कुछ साइज़ अभी ख़त्म हो गए। उन पर निशान है: बदलकर फिर भेजें।', 'Naubos ang ilang sukat sa order mo. Minarkahan ang mga ito: palitan at ipadala ulit.', 'तपाईंको अर्डरका केही साइज भर्खरै सकिए। तिनमा चिनो छ: बदलेर फेरि पठाउनुहोस्।', 'আপনার অর্ডারের কিছু সাইজ এইমাত্র শেষ হয়েছে। সেগুলো চিহ্নিত: বদলে আবার পাঠান।', 'Beberapa saiz dalam pesanan anda baru habis. Ia ditanda dalam pesanan: tukar dan hantar semula.'],
  errPrice: ['The price of your order has changed. The new amount is with the bank details: check it, then send again.', 'تغيّر سعر طلبك. المبلغ الجديد مع بيانات البنك: يُرجى مراجعته ثم الإرسال مرة أخرى.', 'Le prix de votre commande a changé. Le nouveau montant figure avec les coordonnées bancaires : vérifiez-le, puis renvoyez.', 'El precio de tu pedido ha cambiado. El nuevo importe está con los datos bancarios: revísalo y vuelve a enviar.', 'O preço da sua encomenda mudou. O novo valor está com os dados bancários: verifique-o e envie de novo.', 'آپ کے آرڈر کی قیمت بدل گئی ہے۔ نئی رقم بینک کی تفصیلات کے ساتھ ہے: اسے چیک کریں، پھر دوبارہ بھیجیں۔', 'आपके ऑर्डर की कीमत बदल गई है। नई राशि बैंक विवरण के साथ है: उसे जाँचें, फिर दोबारा भेजें।', 'Nagbago ang presyo ng order mo. Nasa tabi ng bank details ang bagong halaga: suriin ito, saka ipadala ulit.', 'तपाईंको अर्डरको मूल्य बदलिएको छ। नयाँ रकम बैंक विवरणसँगै छ: जाँचेर फेरि पठाउनुहोस्।', 'আপনার অর্ডারের দাম বদলেছে। নতুন পরিমাণ ব্যাংকের বিবরণের সাথে আছে: দেখে নিয়ে আবার পাঠান।', 'Harga pesanan anda telah berubah. Jumlah baharu ada bersama butiran bank: semak, kemudian hantar semula.'],
  errReused: ['This receipt is already attached to another order. Attach the receipt of this transfer.', 'هذا الإيصال مرفق بطلب آخر. يُرجى إرفاق إيصال هذا التحويل.', 'Ce reçu est déjà joint à une autre commande. Joignez le reçu de ce virement.', 'Este comprobante ya está en otro pedido. Adjunta el de esta transferencia.', 'Este comprovativo já está noutra encomenda. Anexe o desta transferência.', 'یہ رسید پہلے سے کسی اور آرڈر کے ساتھ ہے۔ اس ٹرانسفر کی رسید منسلک کریں۔', 'यह रसीद पहले से किसी और ऑर्डर में है। इस ट्रांसफ़र की रसीद जोड़ें।', 'Nakalakip na ang resibong ito sa ibang order. Ilakip ang resibo ng transfer na ito.', 'यो रसिद अर्को अर्डरमा जोडिइसकेको छ। यो ट्रान्सफरको रसिद जोड्नुहोस्।', 'এই রসিদ অন্য অর্ডারে যুক্ত আছে। এই ট্রান্সফারের রসিদ যুক্ত করুন।', 'Resit ini sudah dilampirkan pada pesanan lain. Lampirkan resit pindahan ini.'],
  errPickup: ['Pick where you will collect your order.', 'يُرجى اختيار مكان استلام الطلب.', 'Choisissez où retirer votre commande.', 'Elige dónde recogerás tu pedido.', 'Escolha onde vai levantar a encomenda.', 'منتخب کریں کہ آرڈر کہاں سے وصول کریں گے۔', 'चुनें कि ऑर्डर कहाँ से लेंगे।', 'Piliin kung saan mo kukunin ang order.', 'अर्डर कहाँबाट लिने छान्नुहोस्।', 'অর্ডার কোথা থেকে নেবেন বেছে নিন।', 'Pilih tempat anda akan mengambil pesanan.'],
  errKtri: ['Collection at KAUST Triathlon has closed. Pick another place.', 'انتهى الاستلام في ترايثلون كاوست. يُرجى اختيار مكان آخر.', 'Le retrait au KAUST Triathlon est terminé. Choisissez un autre lieu.', 'La recogida en el KAUST Triathlon ha terminado. Elige otro lugar.', 'O levantamento no KAUST Triathlon terminou. Escolha outro local.', 'KAUST Triathlon پر وصولی بند ہو گئی۔ کوئی اور جگہ منتخب کریں۔', 'KAUST Triathlon पर लेना बंद हो गया। दूसरी जगह चुनें।', 'Sarado na ang pagkuha sa KAUST Triathlon. Pumili ng ibang lugar.', 'KAUST Triathlon मा लिने समय सकियो। अर्को ठाउँ छान्नुहोस्।', 'KAUST Triathlon-এ সংগ্রহ বন্ধ হয়েছে। অন্য জায়গা বেছে নিন।', 'Pengambilan di KAUST Triathlon telah ditutup. Pilih tempat lain.'],
  errLines: ['Something in your order is no longer available. Check it and send again.', 'أحد عناصر طلبك لم يعد متاحًا. يُرجى مراجعته ثم الإرسال مرة أخرى.', 'Un article de votre commande n’est plus disponible. Vérifiez-la et renvoyez.', 'Algo de tu pedido ya no está disponible. Revísalo y vuelve a enviar.', 'Algo na encomenda já não está disponível. Verifique e envie de novo.', 'آپ کے آرڈر میں کچھ اب دستیاب نہیں۔ چیک کر کے دوبارہ بھیجیں۔', 'आपके ऑर्डर में कुछ अब उपलब्ध नहीं है। जाँचकर फिर भेजें।', 'May item sa order mo na hindi na available. Suriin at ipadala ulit.', 'तपाईंको अर्डरमा केही अब उपलब्ध छैन। जाँचेर फेरि पठाउनुहोस्।', 'আপনার অর্ডারের কিছু আর পাওয়া যাচ্ছে না। দেখে আবার পাঠান।', 'Sesuatu dalam pesanan anda tiada lagi. Semak dan hantar semula.'],
  errLimit: ['You have 3 orders waiting for our check. Wait for our answer, or cancel one to send another.', 'لديك 3 طلبات بانتظار تحقق فريقنا. يمكن إرسال طلب آخر بعد ردّنا، أو بعد إلغاء أحدها.', 'Vous avez 3 commandes en attente de vérification. Attendez notre réponse ou annulez-en une pour en envoyer une autre.', 'Tienes 3 pedidos pendientes de comprobación. Espera nuestra respuesta o cancela uno para enviar otro.', 'Tem 3 encomendas a aguardar verificação. Aguarde a nossa resposta ou cancele uma para enviar outra.', 'آپ کے 3 آرڈر ہماری تصدیق کے منتظر ہیں۔ ہمارے جواب کا انتظار کریں، یا دوسرا بھیجنے کے لیے ایک منسوخ کریں۔', 'आपके 3 ऑर्डर हमारी जाँच के इंतज़ार में हैं। हमारे जवाब का इंतज़ार करें, या दूसरा भेजने के लिए एक रद्द करें।', 'May 3 order ka na naghihintay ng aming pagsusuri. Hintayin ang aming sagot, o kanselahin ang isa para makapagpadala ng bago.', 'तपाईंका 3 अर्डर हाम्रो जाँचको पर्खाइमा छन्। हाम्रो जवाब पर्खनुहोस्, वा अर्को पठाउन एउटा रद्द गर्नुहोस्।', 'আপনার 3টি অর্ডার আমাদের যাচাইয়ের অপেক্ষায়। আমাদের উত্তরের অপেক্ষা করুন, অথবা আরেকটি পাঠাতে একটি বাতিল করুন।', 'Anda mempunyai 3 pesanan menunggu semakan kami. Tunggu jawapan kami, atau batalkan satu untuk menghantar yang lain.'],
  errToken: ['Please sign in again.', 'يُرجى تسجيل الدخول مرة أخرى.', 'Veuillez vous reconnecter.', 'Vuelve a iniciar sesión.', 'Inicie sessão novamente.', 'براہ کرم دوبارہ سائن ان کریں۔', 'कृपया फिर से साइन इन करें।', 'Mag-sign in ulit.', 'कृपया फेरि साइन इन गर्नुहोस्।', 'আবার সাইন ইন করুন।', 'Sila log masuk semula.'],
  errNet: ['Could not send. Check your connection and try again.', 'تعذّر الإرسال. يُرجى التحقق من الاتصال والمحاولة مرة أخرى.', 'Envoi impossible. Vérifiez votre connexion et réessayez.', 'No se pudo enviar. Revisa tu conexión e inténtalo de nuevo.', 'Não foi possível enviar. Verifique a ligação e tente de novo.', 'بھیجا نہ جا سکا۔ کنکشن چیک کر کے دوبارہ کوشش کریں۔', 'भेजा नहीं जा सका। कनेक्शन जाँचकर फिर कोशिश करें।', 'Hindi naipadala. Suriin ang koneksyon at subukan ulit.', 'पठाउन सकिएन। जडान जाँचेर फेरि प्रयास गर्नुहोस्।', 'পাঠানো যায়নি। সংযোগ দেখে আবার চেষ্টা করুন।', 'Tidak dapat dihantar. Semak sambungan dan cuba lagi.'],
  errRef: ['That reference was already taken by another order. Your new reference is with the bank details: use it in the transfer note if you have not transferred yet, then send again.', 'هذا المرجع مستخدم في طلب آخر. مرجعك الجديد مع بيانات البنك: يُكتب في ملاحظة التحويل إن لم يتم التحويل بعد، ثم يُرسل الطلب مرة أخرى.', 'Cette référence est déjà prise par une autre commande. Votre nouvelle référence figure avec les coordonnées bancaires : indiquez-la dans le motif du virement si vous n’avez pas encore viré, puis renvoyez.', 'Esa referencia ya la tiene otro pedido. Tu nueva referencia está con los datos bancarios: úsala en el concepto de la transferencia si aún no has transferido y vuelve a enviar.', 'Essa referência já pertence a outra encomenda. A sua nova referência está com os dados bancários: use-a na descrição da transferência se ainda não transferiu e envie de novo.', 'یہ ریفرنس کسی اور آرڈر میں استعمال ہو چکا ہے۔ آپ کا نیا ریفرنس بینک کی تفصیلات کے ساتھ ہے: اگر ابھی رقم نہیں بھیجی تو اسے ٹرانسفر نوٹ میں لکھیں، پھر دوبارہ بھیجیں۔', 'यह संदर्भ किसी दूसरे ऑर्डर में लिया जा चुका है। आपका नया संदर्भ बैंक विवरण के साथ है: अगर अभी ट्रांसफर नहीं किया है तो इसे ट्रांसफर नोट में लिखें, फिर दोबारा भेजें।', 'Nagamit na ng ibang order ang reference na iyon. Nasa tabi ng bank details ang bago mong reference: gamitin ito sa transfer note kung hindi ka pa nakapag-transfer, saka ipadala ulit.', 'यो सन्दर्भ अर्को अर्डरले लिइसकेको छ। तपाईंको नयाँ सन्दर्भ बैंक विवरणसँगै छ: अझै ट्रान्सफर गर्नुभएको छैन भने यसलाई ट्रान्सफर नोटमा लेख्नुहोस्, त्यसपछि फेरि पठाउनुहोस्।', 'এই রেফারেন্সটি অন্য একটি অর্ডারে নেওয়া হয়ে গেছে। আপনার নতুন রেফারেন্স ব্যাংকের বিবরণের সাথে আছে: এখনও ট্রান্সফার না করে থাকলে এটি ট্রান্সফার নোটে লিখুন, তারপর আবার পাঠান।', 'Rujukan itu sudah digunakan oleh pesanan lain. Rujukan baharu anda ada bersama butiran bank: gunakannya dalam nota pemindahan jika anda belum memindahkan wang, kemudian hantar semula.'],
  loadErr: ['Could not load the collection.', 'تعذّر تحميل المجموعة.', 'Impossible de charger la collection.', 'No se pudo cargar la colección.', 'Não foi possível carregar a coleção.', 'کلیکشن لوڈ نہ ہو سکا۔', 'कलेक्शन लोड नहीं हो सका।', 'Hindi ma-load ang koleksyon.', 'संग्रह लोड हुन सकेन।', 'কালেকশন লোড হয়নি।', 'Koleksi tidak dapat dimuatkan.'],
  retry: ['Try again', 'إعادة المحاولة', 'Réessayer', 'Reintentar', 'Tentar de novo', 'دوبارہ کوشش کریں', 'फिर कोशिश करें', 'Subukan ulit', 'फेरि प्रयास गर्नुहोस्', 'আবার চেষ্টা করুন', 'Cuba lagi'],
  close: ['Close', 'إغلاق', 'Fermer', 'Cerrar', 'Fechar', 'بند کریں', 'बंद करें', 'Isara', 'बन्द गर्नुहोस्', 'বন্ধ করুন', 'Tutup'],
  returnsT: ['Returns', 'الاستبدال والاسترجاع', 'Retours', 'Devoluciones', 'Devoluções', 'واپسی', 'वापसी', 'Pagbabalik', 'फिर्ता', 'ফেরত', 'Pemulangan'],
  returnsP: ['Size exchange only: unworn, with its tags, within 7 days of collection, while stock lasts. No cash refund once your order is approved. If we cannot supply an item, we refund it in full by bank transfer.', 'استبدال المقاس فقط: غير ملبوسة، ببطاقاتها، خلال 7 أيام من الاستلام، وحسب توفر المخزون. لا يُسترد المبلغ نقدًا بعد قبول طلبك. وإن لم نتمكن من توفير قطعة، نعيد مبلغها كاملًا بتحويل بنكي.', 'Échange de taille uniquement : non porté, avec ses étiquettes, dans les 7 jours suivant le retrait, dans la limite des stocks. Aucun remboursement une fois la commande acceptée. Si nous ne pouvons pas fournir un article, nous le remboursons intégralement par virement.', 'Solo cambio de talla: sin usar, con etiquetas, en los 7 días siguientes a la recogida y hasta agotar existencias. Sin reembolso una vez aprobado el pedido. Si no podemos suministrar un artículo, te lo reembolsamos íntegramente por transferencia.', 'Apenas troca de tamanho: por usar, com etiquetas, até 7 dias após o levantamento e enquanto houver stock. Sem reembolso depois de a encomenda ser aceite. Se não conseguirmos fornecer um artigo, reembolsamos o valor total por transferência.', 'صرف سائز تبدیلی: بغیر پہنے، ٹیگز کے ساتھ، وصولی کے 7 دن کے اندر، اسٹاک رہنے تک۔ آرڈر منظور ہونے کے بعد نقد رقم واپس نہیں ہوگی۔ اگر ہم کوئی چیز فراہم نہ کر سکیں تو پوری رقم بینک ٹرانسفر سے واپس کریں گے۔', 'केवल साइज़ बदलना: बिना पहने, टैग के साथ, लेने के 7 दिनों के भीतर, स्टॉक रहने तक। ऑर्डर स्वीकार होने के बाद नकद वापसी नहीं। अगर हम कोई सामान नहीं दे पाए, तो पूरी राशि बैंक ट्रांसफ़र से लौटाएँगे।', 'Palit ng sukat lamang: hindi pa naisusuot, may tag, sa loob ng 7 araw mula pagkuha, habang may stock. Walang cash refund kapag naaprubahan na ang order. Kung hindi namin maibigay ang item, ibabalik namin ang buong bayad sa bank transfer.', 'साइज साटफेर मात्र: नलगाएको, ट्यागसहित, लिएको 7 दिनभित्र, स्टक रहुन्जेल। अर्डर स्वीकृत भएपछि नगद फिर्ता हुँदैन। हामीले सामान दिन नसके पूरा रकम बैंक ट्रान्सफरबाट फिर्ता गर्छौं।', 'শুধু সাইজ বদল: না পরা, ট্যাগসহ, সংগ্রহের 7 দিনের মধ্যে, স্টক থাকা পর্যন্ত। অর্ডার অনুমোদনের পর নগদ ফেরত নেই। কোনো জিনিস দিতে না পারলে পুরো টাকা ব্যাংক ট্রান্সফারে ফেরত দেব।', 'Tukar saiz sahaja: belum dipakai, bersama tag, dalam 7 hari selepas pengambilan, selagi stok ada. Tiada bayaran balik tunai selepas pesanan diluluskan. Jika kami tidak dapat membekalkan sesuatu barang, kami memulangkan bayaran penuh melalui pindahan bank.'],
  sellerT: ['Seller', 'البائع', 'Vendeur', 'Vendedor', 'Vendedor', 'فروخت کنندہ', 'विक्रेता', 'Nagbebenta', 'विक्रेता', 'বিক্রেতা', 'Penjual'],
  sellerP: ['Sold by MicroMobility Company Ltd. (شركة التنقل الدقيق المحدودة), Jeddah. Prices in Saudi riyals, VAT included.', 'تبيعها شركة التنقل الدقيق المحدودة (مايكروموبيليتي)، جدة. الأسعار بالريال السعودي وشاملة ضريبة القيمة المضافة.', 'Vendu par MicroMobility Company Ltd. (شركة التنقل الدقيق المحدودة), Djeddah. Prix en riyals saoudiens, TVA incluse.', 'Vendido por MicroMobility Company Ltd. (شركة التنقل الدقيق المحدودة), Yeda. Precios en riales saudíes, IVA incluido.', 'Vendido por MicroMobility Company Ltd. (شركة التنقل الدقيق المحدودة), Jedá. Preços em riais sauditas, IVA incluído.', 'فروخت کنندہ: MicroMobility Company Ltd. (شركة التنقل الدقيق المحدودة)، جدہ۔ قیمتیں سعودی ریال میں، VAT سمیت۔', 'विक्रेता: MicroMobility Company Ltd. (شركة التنقل الدقيق المحدودة), जेद्दा। कीमतें सऊदी रियाल में, VAT सहित।', 'Ibinebenta ng MicroMobility Company Ltd. (شركة التنقل الدقيق المحدودة), Jeddah. Presyo sa Saudi riyal, kasama ang VAT.', 'विक्रेता: MicroMobility Company Ltd. (شركة التنقل الدقيق المحدودة), जेद्दा। मूल्य साउदी रियालमा, VAT सहित।', 'বিক্রেতা: MicroMobility Company Ltd. (شركة التنقل الدقيق المحدودة), জেদ্দা। দাম সৌদি রিয়ালে, VAT সহ।', 'Dijual oleh MicroMobility Company Ltd. (شركة التنقل الدقيق المحدودة), Jeddah. Harga dalam riyal Saudi, termasuk VAT.'],
  contact: ['Questions? WhatsApp us', 'لأي سؤال: مراسلتنا عبر واتساب', 'Une question ? Écrivez-nous sur WhatsApp', '¿Preguntas? Escríbenos por WhatsApp', 'Dúvidas? Fale connosco no WhatsApp', 'سوالات؟ واٹس ایپ کریں', 'सवाल? WhatsApp करें', 'May tanong? I-WhatsApp kami', 'प्रश्न? WhatsApp गर्नुहोस्', 'প্রশ্ন? WhatsApp করুন', 'Ada soalan? WhatsApp kami'],
  vat: ['VAT number', 'الرقم الضريبي', 'Numéro de TVA', 'Número de IVA', 'Número de IVA', 'VAT نمبر', 'VAT नंबर', 'VAT number', 'VAT नम्बर', 'VAT নম্বর', 'Nombor VAT'],
  cr: ['Commercial registration', 'السجل التجاري', 'Registre du commerce', 'Registro mercantil', 'Registo comercial', 'کمرشل رجسٹریشن', 'वाणिज्यिक पंजीकरण', 'Commercial registration', 'व्यापारिक दर्ता', 'বাণিজ্যিক নিবন্ধন', 'Pendaftaran komersial'],
};
// The canonical orders. Which colours and sizes an item has comes from the data (merch_stock's rows, as merch_public sends
// them in item.sizes): since 20261202220000 the T-shirt is black and white, XS to 2XL, the hoodie black only, S to 3XL.
const MCH_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];
const MCH_COLORS = ['black', 'white'];
function _mchColorsOf(it) { const z = (it && it.sizes) || {}; return MCH_COLORS.filter((c) => z[c] && typeof z[c] === 'object'); }
function _mchSizesOf(it, c) { const z = ((it && it.sizes) || {})[c] || {}; return MCH_SIZES.filter((s) => s in z); }
const MCH_PDF_MAX = 2000000;
const MCH_REF_KEY = 'mm_merch_ref';
const MCH_ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const MCH_ST = { pending: 'stPending', approved: 'stApproved', handed: 'stHanded', rejected: 'stRejected', cancelled: 'stCancelled' };
// the page's own marks: a copy mark, the shirt on the empty order
const MCH_IC = {
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
  shirt: '<path d="M8.5 3.5 4 6l1.8 4 2.2-1v11.5h8V9l2.2 1L20 6l-4.5-2.5c-.6 1.6-1.9 2.5-3.5 2.5s-2.9-.9-3.5-2.5Z"/>',
};
function _mchSvg(k, px) { px = px || 16; return `<svg aria-hidden="true" class="cu-ic" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${MCH_IC[k] || ''}</svg>`; }
function _mchL(r) { const i = MCH_LANGS.indexOf(S.lang); return r[i < 0 ? 0 : i] || r[0] || ''; }
function _mchT(k) { return _mchL(MCH_T[k] || []); }
function _mchDep() { return window._mchDeps || {}; }
// The look staff set on the Merch section's Page tab (merch_settings.look and merch_items.look, migration 20261203120000).
// Every key is optional: a word is the rider's language, then English, then the built-in one; a switch hides only when
// false; a picture only from the photos bucket or micromobility.sa. {} = the page as built. S._mchPrev: staff's unsaved
// look ({look, items: {id: look}}) while they preview it.
const MCH_ACC = ['green', 'black', 'orange', 'blue', 'red', 'purple'];
const MCH_IMG_OK = /^https:\/\/([a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/photos\/[^\s"'<>]+|(experiences\.)?micromobility\.sa\/[^\s"'<>]*)$/;
function _mchImgOk(u) { return typeof u === 'string' && u.length <= 600 && MCH_IMG_OK.test(u); }
function _mchObj(o) { return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
function _mchLook() { const p = S._mchPrev; if (p) return _mchObj(p.look); const M = _mchState(); return _mchObj(M.d && M.d.look); }
function _mchILook(it) { const p = S._mchPrev; return _mchObj(p ? _mchObj(p.items)[it && it.id] : it && it.look); }
function _mchLx(m, def) { m = _mchObj(m); for (const k of [S.lang, 'en']) { const v = m[k]; if (typeof v === 'string' && v.trim()) return v.trim(); } return def; }
function _mchTx(k, def) { return _mchLx(_mchObj(_mchLook().text)[k], def); }
function _mchShow(k) { return _mchObj(_mchLook().show)[k] !== false; }
function _mchPkOn(v) { return _mchObj(_mchLook().pickups)[v] !== false; }
function _mchPkLbl(v, k) { return _mchLx(_mchObj(_mchLook().pickup_text)[v], _mchT(k)); }
function _mchAccCls() { const a = _mchLook().accent; return MCH_ACC.includes(a) ? ' mch-acc mch-acc-' + a : ''; }
function _mchPhotos(it, c) { const p = _mchObj(_mchILook(it).photos)[c]; return Array.isArray(p) ? p.filter(_mchImgOk).slice(0, 8) : []; }
function _mchColName(it, c) { return _mchLx(_mchObj(_mchILook(it).colors)[c], _mchT(c)); }
function _mchITx(it, k) { return _mchLx(_mchObj(_mchILook(it).text)[k], ''); }
function _mchAr() { return S.lang === 'ar'; } // an Urdu reader reads the English (the owner, 2026-12-25)
function _mchSar(n) { const d = _mchDep(); const s = d.sar ? d.sar(n) : 'SAR ' + n; return d.sarA ? d.sarA(esc(s)) : esc(s); }
function _mchToast(m, k) { const d = _mchDep(); if (d.toast) d.toast(m, k); }
function _mchSession() { const d = _mchDep(); const c = d.session ? d.session() : null; return c && c.id && c.session_token ? c : null; }
function _mchItemName(it) { return _mchITx(it, 'name') || (MCH_T[it.id] ? _mchT(it.id) : (S.lang === 'ar' ? it.name_ar : it.name) || it.name || it.id); }
function _mchDay(v) { try { return new Date(v).toLocaleDateString((_mchDep().locale && _mchDep().locale()) || 'en-GB', { calendar: 'gregory', numberingSystem: 'latn', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Riyadh' }); } catch (_) { return String(v || '').slice(0, 10); } }
// The reference the rider writes in the transfer note: made once, kept on the device until an order is sent with it.
function _mchRef() {
  let r = ''; try { r = localStorage.getItem(MCH_REF_KEY) || ''; } catch (_) {}
  if (/^MK[2-9A-HJ-NP-Z]{4}$/.test(r)) return r; // no hyphen: a bank's transfer note refuses one (the user, 2026-12-03); an old MK-XXXX kept here is made again
  const a = new Uint32Array(4); try { crypto.getRandomValues(a); } catch (_) { for (let i = 0; i < 4; i++) a[i] = Math.floor(Math.random() * 1e9); }
  r = 'MK' + Array.from(a, (x) => MCH_ABC[x % MCH_ABC.length]).join('');
  try { localStorage.setItem(MCH_REF_KEY, r); } catch (_) {}
  return r;
}
function _mchRefDone() { try { localStorage.removeItem(MCH_REF_KEY); } catch (_) {} }
function _mchState() {
  // the page is one account's: another account signed in drops the last one's orders, cart and receipt (bug hunt 2026-12-09 mod8-1)
  const sid = (_mchSession() || {}).id || '';
  if (S._mch && S._mch.forId && sid && S._mch.forId !== sid) S._mch = null;
  if (S._mch && sid && !S._mch.forId) S._mch.forId = sid;
  return S._mch || (S._mch = { forId: sid,  d: null, err: false, busy: false, load: false, cart: [], pick: {}, pickup: '', proof: null, sendErr: '', short: [], sent: null, cancelAsk: '', cancelBusy: '' });
}
function _mchPick(id) { const M = _mchState(); return M.pick[id] || (M.pick[id] = { color: 'black', side: 'front', size: '', qty: 1 }); }
function _mchItem(id) { const M = _mchState(); return ((M.d && M.d.items) || []).find((x) => x.id === id) || null; }
function _mchIn(it, color, size) { return !!(it && it.sizes && it.sizes[color] && it.sizes[color][size] === true); }
function _mchSigned() { const M = _mchState(); return !!(_mchSession() && M.d && M.d.tier); }
function _mchOwn() { const M = _mchState(); return !!(M.d && M.d.tier === 'bbg'); }
function _mchUnit(it) { if (!it) return 0; return it.unit != null ? Number(it.unit) : Number(it.price_full); } // an item staff switched off: its line shows sold out
function _mchTotal() { const M = _mchState(); return M.cart.reduce((n, l) => n + l.qty * _mchUnit(_mchItem(l.item)), 0); }

// ── open, read ───────────────────────────────────────────────────────────────────────────────────────────────────────────
function _mchPage(prev) {
  const M = _mchState(); M.sent = null; M.sendErr = ''; M.cancelAsk = '';
  S._mchPrev = prev && typeof prev === 'object' ? prev : null;
  _mchPaint(true); _mchFetch();
}
async function _mchFetch() {
  const M = _mchState(); if (M.load) return; M.load = true; M.err = false;
  const c = _mchSession();
  let r; try { r = c ? await sb.rpc('customer_merch', { p_id: c.id, p_token: c.session_token }) : await sb.rpc('merch_public'); } catch (e) { r = { error: e }; }
  if (c && r && !r.error && r.data == null) { _mchDead(); try { r = await sb.rpc('merch_public'); } catch (e) { r = { error: e }; } } // a token the server no longer knows: the page without the account
  M.load = false;
  if (S._mch !== M) { _mchPaint(); return; } // signed out (or another account in) meanwhile: not this page's to show
  if (r && !r.error && r.data && typeof r.data === 'object') {
    M.d = r.data;
    if (S._mchP) Object.assign(S._mchP, { open: r.data.open, ktri_open: r.data.ktri_open, items: r.data.items });
    if ((!M.d.ktri_open && M.pickup === 'ktri') || (M.pickup && !_mchPkOn(M.pickup))) M.pickup = '';
  } else M.err = true;
  _mchPaint();
}
function _mchClose() {
  const M = _mchState(); if (M.busy) return;
  const m = document.getElementById('mch-page'); if (m) m.innerHTML = '';
  document.body.classList.remove('mch-open'); S._mchPrev = null;
  const d = _mchDep(); if (d.home) d.home();
}
function _on_mchBd(event, el) { if (event.target === el) _mchClose(); }
function _on_mchKey(event) { if (event.key === 'Escape') _mchClose(); }
// Escape with the focus outside the pop-up (on the page behind) closes it too, as the app's other pop-ups do (mod8-4).
if (!window._mchEscOn) { window._mchEscOn = true; document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; const m = document.getElementById('mch-page'); if (m && m.firstChild && !m.contains(e.target)) _mchClose(); }); }
// The session the page holds was refused by the server: the app's own check signs it out and says so, so that Sign in to
// order opens the sign-in form instead of the home again (full review 2026-12-22 mod8-8).
function _mchDead() { const d = _mchDep(); if (!d.sessionCheck || S._mchDead) return; S._mchDead = true; Promise.resolve().then(() => d.sessionCheck()).catch(() => {}).then(() => { S._mchDead = false; _mchPaint(); }); }
// The control that had the focus, found again after a repaint (its handler and its place among the same ones).
function _mchFocusKey(m) {
  const a = document.activeElement; if (!a || a === document.body || !m.contains(a)) return null;
  if (a.id) return { id: a.id };
  for (const k of ['data-on-click', 'data-on-change']) { const v = a.getAttribute(k); if (v) return { k, v, n: [...m.querySelectorAll(`[${k}]`)].filter((x) => x.getAttribute(k) === v).indexOf(a) }; }
  return {};
}
function _mchFocusBack(m, f) {
  if (!f || m.contains(document.activeElement)) return;
  let el = f.id ? document.getElementById(f.id) : f.k ? [...m.querySelectorAll(`[${f.k}]`)].filter((x) => x.getAttribute(f.k) === f.v)[f.n] : null;
  if (!el || el.disabled) el = m.querySelector('.mch-x');
  if (el) try { el.focus({ preventScroll: true }); } catch (_) {}
}

// ── the page ────────────────────────────────────────────────────────────────────────────────────────────────────────────
function _mchPaint(open) {
  let m = document.getElementById('mch-page');
  if (!m) { if (!open) return; m = document.createElement('div'); m.id = 'mch-page'; document.body.appendChild(m); }
  else if (!open && !m.firstChild) return;
  const M = _mchState();
  if (!M.d && !M.err && !M.load) _mchFetch(); // a sign-out behind the open page dropped what it held: read again, or the skeleton would stay for good
  document.body.classList.add('mch-open');
  let body;
  if (!M.d) body = M.err ? `<div class="mch-load-err" role="alert"><p>${esc(_mchT('loadErr'))}</p><button type="button" class="btn-primary" data-on-click="${_on('_mchFetch')}">${esc(_mchT('retry'))}</button></div>` : '<div class="mch-skel" aria-hidden="true"><span></span><span></span><span></span></div>';
  else if (M.sent) body = _mchSentHtml() + _mchMineHtml() + _mchInfoHtml();
  else body = `${_mchHeroHtml()}<p class="mch-intro">${esc(_mchTx('intro', _mchT('intro')))}</p>
    ${M.d.open ? '' : `<p class="mch-closed" role="status">${esc(_mchT('closed'))}</p>`}
    <div class="mch-items">${(M.d.items || []).map(_mchItemHtml).join('')}</div>
    ${_mchShow('size_chart') ? _mchChartHtml() : ''}
    ${M.d.open ? _mchOrderHtml() : ''}
    ${_mchMineHtml()}
    ${_mchInfoHtml()}`;
  // a repaint keeps the pop-up's shell and its scroller: the page stays where the rider was and the focus on the control
  // they used, so Escape still closes it (full review 2026-12-22 mod8-1, mod8-4)
  const box = !open && m.querySelector('.mch-box'), bd = box && box.querySelector('.mch-body');
  if (bd) {
    const fk = _mchFocusKey(m), y = bd.scrollTop;
    box.className = 'mch-box' + (M.d ? _mchAccCls() : '');
    const tt = box.querySelector('#mch-t'); if (tt) tt.textContent = M.d ? _mchTx('title', _mchT('title')) : _mchT('title');
    const x = box.querySelector('.mch-x'); if (x) x.disabled = !!M.busy;
    bd.innerHTML = body; bd.scrollTop = y;
    _mchFocusBack(m, fk);
    return;
  }
  m.innerHTML = `<div class="modal-backdrop mch-bd" data-on-click="${_on('_on_mchBd', _EV, _EL)}" data-on-keydown="${_on('_on_mchKey', _EV)}">
    <div class="mch-box${M.d ? _mchAccCls() : ''}" role="dialog" aria-modal="true" aria-labelledby="mch-t">
      <div class="mch-head"><h2 id="mch-t" class="mch-title">${esc(M.d ? _mchTx('title', _mchT('title')) : _mchT('title'))}</h2>
        <button type="button" class="chrome-x x-close mch-x" aria-label="${esc(_mchT('close'))}"${M.busy ? ' disabled' : ''} data-on-click="${_on('_mchClose')}">&times;</button></div>
      <div class="mch-body">${body}</div>
    </div></div>`;
  if (open) { const x = m.querySelector('.mch-x'); if (x) try { x.focus({ preventScroll: true }); } catch (_) {} }
}
function _mchHeroHtml() { const u = _mchLook().hero; return _mchImgOk(u) ? `<img class="mch-hero" src="${esc(u)}" alt="" decoding="async">` : ''; }
function _mchPriceHtml(it) {
  const M = _mchState(), full = Number(it.price_full);
  if (!_mchSigned()) return `<div class="mch-price"><b>${_mchSar(full)}</b> <small>${esc(_mchT('inclVat'))}</small></div>
    <div class="mch-price-mem">${esc(_mchT('membersAt')).replace('{0}', _mchSar(it.price_member))}</div>`;
  const u = _mchUnit(it), tier = M.d.tier, lbl = tier === 'member' ? 'memberPrice' : tier === 'attendee' || tier === 'participant' ? 'eventPrice' : '';
  return `<div class="mch-price">${u < full ? `<s class="mch-was">${_mchSar(full)}</s> ` : ''}<b>${_mchSar(u)}</b> <small>${esc(_mchT('inclVat'))}</small></div>
    ${lbl && u < full ? `<div class="mch-tier">${esc(_mchT(lbl))}</div>` : ''}`;
}
function _mchItemHtml(it) {
  const P = _mchPick(it.id), id = esc(it.id), open = _mchState().d.open, cols = _mchColorsOf(it);
  if (cols.length && !cols.includes(P.color)) { P.color = cols[0]; P.size = ''; }
  const ph = _mchPhotos(it, P.color), pn = Math.min(Math.max(0, P.pic | 0), Math.max(0, ph.length - 1));
  const img = ph.length ? ph[pn] : `/assets/merch/${encodeURIComponent(it.id)}-${P.color}-${P.side}.webp`;
  const tog = (k, v, lbl, fn) => `<button type="button" class="mch-tog${P[k] === v ? ' on' : ''}" aria-pressed="${P[k] === v}" data-on-click="${_on(fn, it.id, v)}">${lbl}</button>`;
  const zs = _mchSizesOf(it, P.color), anyIn = zs.some((z) => _mchIn(it, P.color, z));
  const sizes = zs.map((z) => { const ok = _mchIn(it, P.color, z); return `<button type="button" class="mch-size${P.size === z ? ' on' : ''}${ok ? '' : ' out'}" aria-pressed="${P.size === z}"${ok && open ? '' : ' disabled'} aria-label="${esc(z + (ok ? '' : ', ' + _mchT('soldOut')))}" data-on-click="${_on('_mchSize', it.id, z)}"><span dir="ltr">${z}</span>${ok ? '' : `<small>${esc(_mchT('soldOut'))}</small>`}</button>`; }).join('');
  return `<section class="mch-item" data-item="${id}" aria-labelledby="mch-n-${id}">
    <div class="mch-pic"><img src="${esc(img)}" alt="${esc(_mchItemName(it) + ', ' + _mchColName(it, P.color) + (ph.length ? '' : ', ' + _mchT(P.side)))}" loading="lazy" decoding="async">
      ${ph.length ? (ph.length > 1 ? `<div class="mch-sides">${ph.map((u, n) => `<button type="button" class="mch-tog${n === pn ? ' on' : ''}" aria-pressed="${n === pn}" aria-label="${esc(_mchItemName(it) + ' ' + (n + 1))}" data-on-click="${_on('_mchPic', it.id, n)}">${n + 1}</button>`).join('')}</div>` : '')
        : `<div class="mch-sides">${tog('side', 'front', esc(_mchT('front')), '_mchSide')}${tog('side', 'back', esc(_mchT('back')), '_mchSide')}</div>`}</div>
    <div class="mch-info">
      <h3 class="mch-name" id="mch-n-${id}">${esc(_mchItemName(it))}</h3>
      ${_mchITx(it, 'badge') ? `<span class="mch-badge">${esc(_mchITx(it, 'badge'))}</span>` : ''}
      ${_mchITx(it, 'desc') ? `<p class="mch-desc">${esc(_mchITx(it, 'desc'))}</p>` : ''}
      ${_mchPriceHtml(it)}
      <div class="mch-lbl">${esc(_mchT('colour'))}</div>
      <div class="mch-colors">${cols.map((c) => tog('color', c, `<span class="mch-dot mch-dot-${c}" aria-hidden="true"></span>${esc(_mchColName(it, c))}`, '_mchColor')).join('')}</div>
      <div class="mch-lbl">${esc(_mchT('size'))}</div>
      <div class="mch-sizes">${sizes}</div>
      ${anyIn ? '' : `<p class="mch-none">${esc(_mchT('allSoldOut'))}</p>`}
      ${open ? `<div class="mch-addrow"><div class="mch-qty" role="group" aria-label="${esc(_mchT('qty'))}">
          <button type="button" class="mch-step" aria-label="${esc(_mchT('fewer'))}"${P.qty <= 1 ? ' disabled' : ''} data-on-click="${_on('_mchQty', it.id, -1)}">&minus;</button>
          <span class="mch-n" aria-live="polite">${P.qty}</span>
          <button type="button" class="mch-step" aria-label="${esc(_mchT('more'))}"${P.qty >= 10 ? ' disabled' : ''} data-on-click="${_on('_mchQty', it.id, 1)}">+</button></div>
        <button type="button" class="btn-primary mch-add"${P.size && _mchIn(it, P.color, P.size) ? '' : ' disabled'} data-on-click="${_on('_mchAdd', it.id)}">${esc(P.size ? _mchT('add') : _mchT('pickSize'))}</button></div>` : ''}
    </div></section>`;
}
function _mchChartHtml() {
  const M = _mchState(), ch = M.d.size_chart, items = M.d.items || [];
  const has = ch && typeof ch === 'object' && items.some((it) => ch[it.id] && MCH_SIZES.some((z) => String(ch[it.id][z] || '').trim()));
  const of = (it) => new Set(_mchColorsOf(it).flatMap((c) => _mchSizesOf(it, c))), any = items.map(of), rows = MCH_SIZES.filter((z) => any.some((x) => x.has(z)));
  const tbl = has ? `<table class="mch-chart"><thead><tr><th scope="col">${esc(_mchT('size'))}</th>${items.map((it) => `<th scope="col">${esc(_mchItemName(it))}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((z) => `<tr><th scope="row" dir="ltr">${z}</th>${items.map((it, n) => `<td dir="auto">${any[n].has(z) ? esc(String((ch[it.id] || {})[z] || '').trim() || '—') : ''}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    : `<p class="mch-muted">${esc(_mchT('chartNone'))}</p>`;
  return `<details class="mch-sec mch-chartbox"><summary>${esc(_mchT('chartT'))}</summary>${tbl}</details>`;
}
function _mchLineName(l) { const it = _mchItem(l.item); return `${it ? _mchItemName(it) : l.item} · ${it ? _mchColName(it, l.color) : _mchT(l.color)} · `; }
function _mchOrderHtml() {
  const M = _mchState(), signed = _mchSigned(), off = M.busy ? ' disabled' : '';
  const short = (l) => M.short.some((x) => x.item === l.item && x.color === l.color && x.size === l.size) || !_mchIn(_mchItem(l.item), l.color, l.size);
  const lines = M.cart.length ? `<ul class="mch-cart">${M.cart.map((l, i) => {
    const it = _mchItem(l.item), so = short(l);
    return `<li class="mch-line${so ? ' short' : ''}"><span class="mch-line-n">${esc(_mchLineName(l))}<span dir="ltr">${esc(l.size)}</span>${so ? ` <b class="mch-line-out">${esc(_mchT('soldOut'))}</b>` : ''}</span>
      <span class="mch-qty mch-qty-sm" role="group" aria-label="${esc(_mchT('qty'))}"><button type="button" class="mch-step" aria-label="${esc(_mchT('fewer'))}"${l.qty <= 1 || M.busy ? ' disabled' : ''} data-on-click="${_on('_mchLineQty', i, -1)}">&minus;</button><span class="mch-n">${l.qty}</span><button type="button" class="mch-step" aria-label="${esc(_mchT('more'))}"${l.qty >= 10 || M.busy ? ' disabled' : ''} data-on-click="${_on('_mchLineQty', i, 1)}">+</button></span>
      <span class="mch-line-p">${_mchSar(l.qty * _mchUnit(it))}</span>
      <button type="button" class="mch-rm" aria-label="${esc(_mchT('remove') + ': ' + _mchLineName(l) + l.size)}"${off} data-on-click="${_on('_mchRemove', i)}">&times;</button></li>`;
  }).join('')}</ul><div class="mch-total"><span>${esc(_mchT('total'))}</span><b>${_mchSar(_mchTotal())}</b></div>`
    : `<p class="mch-empty">${_mchSvg('shirt', 18)}<span>${esc(_mchT('cartEmpty'))}</span></p>`;
  if (!signed) return `<section class="mch-sec mch-order" aria-labelledby="mch-cart-t"><h3 id="mch-cart-t" class="mch-h">${esc(_mchT('cartT'))}</h3>${lines}
    <div class="mch-signin"><p>${esc(_mchT('signInP'))}</p><button type="button" class="btn-primary mch-signin-btn" data-on-click="${_on('_mchGoSignIn')}">${esc(_mchT('signInT'))}</button></div></section>`;
  const pk = (v, k) => `<label class="mch-pk"><input type="radio" name="mch-pickup" value="${v}"${M.pickup === v ? ' checked' : ''}${off} data-on-change="${_on('_mchPickup', v)}"><span>${esc(_mchPkLbl(v, k))}</span></label>`;
  const ref = _mchRef(), tot = _mchTotal(), b = M.d.bank || {}, ar = _mchAr();
  const row = (k, v, cp, ltr) => `<div class="mch-row"><span class="mch-k">${esc(_mchT(k))}</span><span class="mch-v"${ltr ? ' dir="ltr"' : ''}>${v}</span>${cp ? `<button type="button" class="btn-sm btn-secondary mch-cp" aria-label="${esc(_mchT('copy') + ' ' + _mchT(k))}" data-on-click="${_on('_mchCopy', cp)}">${_mchSvg('copy', 14)}<span>${esc(_mchT('copy'))}</span></button>` : ''}</div>`;
  const iban = String(b.iban || ''), pf = M.proof, own = _mchOwn(); // an owner's order is free: no transfer, no receipt (20261231220000)
  const ready = M.cart.length && M.pickup && (pf || own) && !M.cart.some(short);
  return `<section class="mch-sec mch-order" aria-labelledby="mch-cart-t"><h3 id="mch-cart-t" class="mch-h">${esc(_mchT('cartT'))}</h3>${lines}</section>
    <div class="mch-sec mch-pickup" role="radiogroup" aria-labelledby="mch-pk-t"><h3 id="mch-pk-t" class="mch-h">${esc(_mchT('pickT'))}</h3>
      ${_mchTx('collect_note', '') ? `<p class="mch-muted mch-pknote">${esc(_mchTx('collect_note', ''))}</p>` : ''}
      ${M.d.ktri_open && _mchPkOn('ktri') ? pk('ktri', 'pkKtri') : ''}${_mchPkOn('branch') ? pk('branch', 'pkBranch') : ''}${_mchPkOn('jcc') ? pk('jcc', 'pkJcc') : ''}${_mchPkOn('saturday') ? pk('saturday', 'pkSat') : ''}</div>
    ${own ? '' : `<section class="mch-sec mch-pay" aria-labelledby="mch-pay-t"><h3 id="mch-pay-t" class="mch-h">${esc(_mchT('payT'))}</h3>
      <p class="mch-muted">${esc(_mchT('payHow'))}</p>
      <div class="mch-bank">
        ${row('amount', _mchSar(tot), tot ? (Math.round(tot * 100) / 100).toFixed(2) : '', true)}
        ${row('benef', esc((ar ? b.beneficiary_ar : b.beneficiary) || b.beneficiary || ''), '')}
        ${row('bank', esc((ar ? b.bank_name_ar : b.bank_name) || b.bank_name || ''), '')}
        ${row('iban', esc(iban.replace(/(.{4})/g, '$1 ').trim()), iban, true)}
        ${row('acct', esc(b.account_no || ''), b.account_no || '', true)}
        ${row('refK', `<b>${esc(ref)}</b>`, ref, true)}
      </div>
      <p class="mch-refnote">${esc(_mchT('refNote')).replace('{0}', `<b dir="ltr">${esc(ref)}</b>`)}</p>
    </section>
    <section class="mch-sec mch-proof" aria-labelledby="mch-proof-t"><h3 id="mch-proof-t" class="mch-h">${esc(_mchT('proofT'))}</h3>
      ${pf ? `<div class="mch-file">${pf.kind === 'image' ? `<img class="mch-thumb" src="${esc(pf.thumb || pf.url)}" alt="">` : `<span class="mch-doc">PDF</span>`}<bdi class="mch-fname">${esc(pf.name)}</bdi></div>` : ''}
      <label class="btn-secondary mch-pick"><input type="file" id="mch-file" accept="image/*,application/pdf,.pdf" class="sr-only"${off} data-on-change="${_on('_mchFile', _EL)}"><span>${esc(_mchT(pf ? 'proofChange' : 'proofPick'))}</span></label>
    </section>`}
    ${M.sendErr ? `<div class="pg-net mch-err" role="alert">${esc(M.sendErr)}</div>` : ''}
    <div class="mch-send-row"><button type="button" class="btn-primary mch-send"${ready && !M.busy ? '' : ' disabled'} data-on-click="${_on('_mchSend')}">${esc(M.busy ? _mchT('sending') : _mchT('send'))}${ready ? ` · <span dir="ltr">${_mchSar(tot)}</span>` : ''}</button></div>`;
}
function _mchSentHtml() {
  const M = _mchState(), s = M.sent;
  return `<div class="mch-sent" role="status"><h3 class="mch-h">${esc(_mchT('sentT'))}</h3><p>${esc(_mchT('sentP')).replace('{0}', `<b dir="ltr">${esc(s.ref)}</b>`)}</p>
    <div class="mch-total"><span>${esc(_mchT('total'))}</span><b>${_mchSar(s.total)}</b></div></div>`;
}
function _mchMineHtml() {
  const M = _mchState(), L = (M.d && M.d.orders) || [];
  if (!L.length) return '';
  const pk = { ktri: 'pkKtri', branch: 'pkBranch', jcc: 'pkJcc', saturday: 'pkSat' };
  return `<section class="mch-sec mch-mine" aria-labelledby="mch-mine-t"><h3 id="mch-mine-t" class="mch-h">${esc(_mchT('mineT'))}</h3>
    ${L.map((o) => {
      const ask = M.cancelAsk === o.ref, busy = M.cancelBusy === o.ref;
      return `<div class="mch-o" data-ref="${esc(o.ref)}" data-status="${esc(o.status)}">
      <div class="mch-o-head"><b dir="ltr">${esc(o.ref)}</b><span class="mch-st mch-st-${esc(o.status)}">${esc(_mchT(MCH_ST[o.status] || 'stPending'))}</span></div>
      <div class="mch-muted">${esc(_mchT('orderedOn').replace('{0}', _mchDay(o.created_at)))} · ${esc(_mchPkLbl(o.pickup, pk[o.pickup] || 'pkBranch'))}</div>
      <ul class="mch-o-lines">${(o.lines || []).map((l) => `<li>${l.qty} × ${esc(_mchLineName(l))}<span dir="ltr">${esc(l.size)}</span></li>`).join('')}</ul>
      <div class="mch-total"><span>${esc(_mchT('total'))}</span><b>${_mchSar(o.total)}</b></div>
      ${o.reply ? `<p class="mch-reply"><span>${esc(_mchT('replyK'))}:</span> <bdi>${esc(o.reply)}</bdi></p>` : ''}
      ${o.status === 'pending' ? `<button type="button" class="btn-sm btn-secondary mch-cancel${ask ? ' sure' : ''}"${busy ? ' disabled' : ''} data-on-click="${_on('_mchCancel', o.ref)}">${esc(_mchT(ask ? 'cancelSure' : 'cancel'))}</button>` : ''}
    </div>`;
    }).join('')}</section>`;
}
function _mchInfoHtml() {
  const M = _mchState(), d = M.d || {}, wa = String(_mchDep().wa || '');
  const ret = _mchShow('returns'), vat = _mchShow('vat');
  return `<section class="mch-sec mch-legal"${ret ? ' aria-labelledby="mch-ret-t"' : ''}>${ret ? `<h3 id="mch-ret-t" class="mch-h">${esc(_mchT('returnsT'))}</h3><p class="mch-muted">${esc(_mchTx('returns', _mchT('returnsP')))}</p>` : ''}
    ${_mchShow('seller') ? `<h3 class="mch-h">${esc(_mchT('sellerT'))}</h3><p class="mch-muted">${esc(_mchT('sellerP'))}</p>` : ''}
    ${d.vat_no && vat ? `<p class="mch-muted">${esc(_mchT('vat'))}: <span dir="ltr">${esc(d.vat_no)}</span></p>` : ''}
    ${d.cr_no && vat ? `<p class="mch-muted">${esc(_mchT('cr'))}: <span dir="ltr">${esc(d.cr_no)}</span></p>` : ''}
    ${wa ? `<p class="mch-muted"><a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener noreferrer">${esc(_mchT('contact'))} <span dir="ltr">+${esc(wa.slice(0, 3))} ${esc(wa.slice(3, 5))} ${esc(wa.slice(5, 8))} ${esc(wa.slice(8))}</span></a></p>` : ''}
  </section>`;
}

// ── picking ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
function _mchSide(id, v) { _mchPick(id).side = v === 'back' ? 'back' : 'front'; _mchPaint(); }
function _mchPic(id, n) { _mchPick(id).pic = Math.max(0, n | 0); _mchPaint(); }
function _mchColor(id, v) { const P = _mchPick(id); P.pic = 0; const cs = _mchColorsOf(_mchItem(id)); P.color = cs.includes(v) ? v : cs[0] || 'black'; if (P.size && !_mchIn(_mchItem(id), P.color, P.size)) P.size = ''; _mchPaint(); }
function _mchSize(id, z) { const P = _mchPick(id); if (!_mchIn(_mchItem(id), P.color, z)) return; P.size = z; _mchPaint(); }
function _mchQty(id, d) { const P = _mchPick(id); P.qty = Math.max(1, Math.min(10, P.qty + d)); _mchPaint(); }
function _mchAdd(id) {
  const M = _mchState(), P = _mchPick(id), it = _mchItem(id); if (!it || !P.size || !_mchIn(it, P.color, P.size) || M.busy) return;
  const l = M.cart.find((x) => x.item === id && x.color === P.color && x.size === P.size);
  if (l) { if (l.qty + P.qty > 10) { _mchToast(_mchT('maxLine'), 'error'); l.qty = 10; } else l.qty += P.qty; }
  else { if (M.cart.length >= 20) { _mchToast(_mchT('maxLine'), 'error'); return; } M.cart.push({ item: id, color: P.color, size: P.size, qty: P.qty }); }
  P.qty = 1; M.sendErr = ''; M.short = [];
  _mchToast(_mchT('added'), 'success'); _mchPaint();
}
// a changed line is no longer the one the server found short: Send is free again and the server checks once more (mod8-3)
function _mchUnshort(M, l) { M.short = M.short.filter((x) => !(x.item === l.item && x.color === l.color && x.size === l.size)); M.sendErr = ''; }
function _mchLineQty(i, d) { const M = _mchState(), l = M.cart[i]; if (!l || M.busy) return; const q = Math.max(1, Math.min(10, l.qty + d)); if (q !== l.qty) { l.qty = q; _mchUnshort(M, l); } _mchPaint(); }
function _mchRemove(i) { const M = _mchState(); if (M.busy) return; const l = M.cart.splice(i, 1)[0]; if (l) _mchUnshort(M, l); M.sendErr = ''; _mchPaint(); }
function _mchPickup(v) { const M = _mchState(); if (M.busy) return; M.pickup = ['ktri', 'branch', 'jcc', 'saturday'].includes(v) && _mchPkOn(v) ? v : ''; M.sendErr = ''; _mchPaint(); }
async function _mchCopy(v) { try { await navigator.clipboard.writeText(String(v)); _mchToast(_mchT('copied'), 'success'); } catch (_) { _mchToast(String(v), 'info'); } }
function _mchGoSignIn() { const d = _mchDep(); const m = document.getElementById('mch-page'); if (m) m.innerHTML = ''; document.body.classList.remove('mch-open'); if (d.signIn) d.signIn(); }

// ── the proof: a picture made small as a receipt is (the long side 1600 px, a JPEG under ~2.5 MB); a PDF as it is, 2 MB at
// most, once its first bytes say PDF (as a badge request's proof is taken).
function _mchFile(el) {
  const M = _mchState(), f = el && el.files && el.files[0]; if (!f || M.busy) return;
  const bad = () => { M.sendErr = _mchT('proofBad'); _mchPaint(); }, put = (p) => { M.proof = p; M.sendErr = ''; _mchPaint(); };
  const name = String(f.name || '').slice(-120), rd = new FileReader(); rd.onerror = bad;
  if (/^application\/pdf$/i.test(f.type || '') || (!/^image\//.test(f.type || '') && /\.pdf$/i.test(name))) {
    if (f.size > MCH_PDF_MAX) { bad(); return; }
    rd.onload = () => { const s = String(rd.result || ''), b = s.slice(s.indexOf(',') + 1); if (!/^JVBER/.test(b)) { bad(); return; } put({ url: 'data:application/pdf;base64,' + b, kind: 'pdf', name: name || 'receipt.pdf' }); };
    rd.readAsDataURL(f); return;
  }
  if (!/^image\//.test(f.type || '')) { bad(); return; }
  rd.onload = () => {
    const im = new Image(); im.onerror = bad;
    im.onload = () => {
      let w = im.naturalWidth, h = im.naturalHeight; const k = Math.min(1, 1600 / Math.max(w, h, 1)); w = Math.round(w * k); h = Math.round(h * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h);
      let q = 0.82, u = cv.toDataURL('image/jpeg', q); while (u.length > 2500000 && q > 0.4) { q -= 0.12; u = cv.toDataURL('image/jpeg', q); }
      // the page draws a 160 px copy: the full receipt (up to 2.5 MB) is not parsed again on every tap (full review 2026-12-22 mod8-5)
      let th = ''; try { const k2 = Math.min(1, 160 / Math.max(w, h, 1)), tv = document.createElement('canvas'); tv.width = Math.max(1, Math.round(w * k2)); tv.height = Math.max(1, Math.round(h * k2)); tv.getContext('2d').drawImage(cv, 0, 0, tv.width, tv.height); th = tv.toDataURL('image/jpeg', 0.7); } catch (_) {}
      put({ url: u, thumb: th, kind: 'image', name: name || 'receipt.jpg' });
    };
    im.src = rd.result;
  };
  rd.readAsDataURL(f);
}

// ── send, cancel ────────────────────────────────────────────────────────────────────────────────────────────────────────
const MCH_ERR = { price: 'errPrice', ref: 'errRef', limit: 'errLimit', stock: 'errStock', reused: 'errReused', proof: 'proofBad', lines: 'errLines', token: 'errToken', closed: 'closed' };
// The page read afresh: a read already on its way is let in first, it may be older than what just happened.
async function _mchFetchNow(M) { for (let i = 0; M.load && i < 100; i++) await new Promise((z) => setTimeout(z, 100)); await _mchFetch(); }
// The rider's own order a lost answer left behind: this reference, the same lines and place, not cancelled or refused.
function _mchSentAlready(M, ref) {
  const key = (L) => (L || []).map((l) => [l.item, l.color, l.size, Number(l.qty)].join('|')).sort().join(',');
  return ((M.d && M.d.orders) || []).find((x) => x && x.ref === ref && x.pickup === M.pickup && x.status !== 'cancelled' && x.status !== 'rejected' && key(x.lines) === key(M.cart)) || null;
}
async function _mchSend() {
  const M = _mchState(), c = _mchSession();
  if (M.busy || !c || !M.cart.length || !M.pickup || !(M.proof || _mchOwn())) return;
  M.busy = true; M.sendErr = ''; M.short = []; _mchPaint();
  const ref = _mchRef();
  // the total on this screen goes along once the database compares it (customer_merch says checks_total, 20261225200200): an
  // older order function has no p_total and would refuse the whole call (full review 2026-12-25 mod8-6)
  const due = M.d && M.d.checks_total === true ? { p_total: Math.round(_mchTotal() * 100) / 100 } : {};
  let r; try { r = await sb.rpc('customer_merch_order', { p_id: c.id, p_token: c.session_token, p_lines: M.cart.map((l) => ({ item: l.item, color: l.color, size: l.size, qty: l.qty })), p_pickup: M.pickup, p_proof: M.proof ? M.proof.url : null, p_proof_name: M.proof ? M.proof.name : null, p_ref: ref, ...due }); } catch (e) { r = { error: e }; }
  const a = r && !r.error ? r.data : null;
  // no answer, or a retry refused as this receipt's or this reference's: the order may have been saved and its answer lost.
  // My orders is read again; an order with this reference is the rider's own, shown as sent (full review 2026-12-22 mod8-2).
  if (!(a && a.ok === true) && (!a || a.error === 'reused' || a.error === 'ref')) {
    await _mchFetchNow(M);
    const o = S._mch === M ? _mchSentAlready(M, ref) : null;
    if (o) {
      M.busy = false; M.sent = { ref: o.ref, total: o.total != null ? o.total : _mchTotal() };
      M.cart = []; M.proof = null; M.pickup = ''; M.sendErr = ''; _mchRefDone();
      _mchPaint();
      const b = document.querySelector('#mch-page .mch-body'); if (b) b.scrollTop = 0;
      return;
    }
  }
  M.busy = false;
  if (a && a.ok === true) {
    M.sent = { ref: a.ref || ref, total: a.total != null ? a.total : _mchTotal() };
    M.cart = []; M.proof = null; M.pickup = ''; _mchRefDone();
    _mchToast(_mchT('sentT'), 'success');
    _mchPaint(); _mchFetch();
    const b = document.querySelector('#mch-page .mch-body'); if (b) b.scrollTop = 0;
    return;
  }
  const e = a && a.ok === false ? a.error : '';
  if (e === 'stock') { M.short = Array.isArray(a.lines) ? a.lines : []; _mchFetch(); }
  if (e === 'closed') _mchFetch();
  if (e === 'price') { M.busy = true; await _mchFetchNow(M); M.busy = false; if (S._mch !== M) return; } // the new amount is on the page before the words that name it
  if (e === 'ref') _mchRefDone(); // the reference is another order's: a new one is made and shown (bug hunt 2026-12-09 mod8-5)
  if (e === 'token') _mchDead();
  M.sendErr = e === 'pickup' ? (M.pickup === 'ktri' ? _mchT('errKtri') : _mchT('errPickup')) : _mchT(MCH_ERR[e] || 'errNet');
  if (e === 'pickup') { M.pickup = ''; _mchFetch(); }
  _mchPaint();
  const x = document.querySelector('#mch-page .mch-err'); if (x) try { x.scrollIntoView({ block: 'nearest' }); } catch (_) {}
}
async function _mchCancel(ref) {
  const M = _mchState(), c = _mchSession(); if (!c || M.cancelBusy) return;
  if (M.cancelAsk !== ref) { M.cancelAsk = ref; _mchPaint(); return; }
  M.cancelBusy = ref; _mchPaint();
  let r; try { r = await sb.rpc('customer_merch_cancel', { p_id: c.id, p_token: c.session_token, p_ref: ref }); } catch (e) { r = { error: e }; }
  M.cancelBusy = ''; M.cancelAsk = '';
  const a = r && !r.error ? r.data : null;
  if (a && a.ok === true) { const o = ((M.d && M.d.orders) || []).find((x) => x.ref === ref); if (o) o.status = 'cancelled'; _mchToast(_mchT('cancelled'), 'success'); _mchFetch(); }
  else {
    // the server's reason, not always the connection (full review 2026-12-22 mod8-7): the list is read again when the order moved on
    const e = a && a.ok === false ? a.error : '';
    _mchToast(e === 'token' ? _mchT('errToken') : e === 'state' || e === 'gone' ? _mchT('cancelNo') : _mchT('errNet'), 'error');
    if (e === 'state' || e === 'gone') _mchFetch(); else if (e === 'token') _mchDead();
  }
  _mchPaint();
}
window._mchPage = _mchPage;

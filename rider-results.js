// Race results, the rider's side (the user, 2026-12-01: "Add a feature to share race/competition results Like announce race
// arabia or victory lap results or masafat maybe as an announcement when they enter the website or login and they can find
// it in other places too"; migration 20261201130000). Two things:
//   - one post in a centred pop-up (#confirm-modal): its photo, the event and its date, the title, the text, the list of
//     places (place, name, category, time: full names, the user's pick) and Full results (the organiser's page). The
//     start-up chain opens the newest post a signed-in rider has not seen (results_popup); the Community card, a past
//     booking's Results and the page below open one by its id (result_get, which marks it seen).
//   - the page Account > Results (/account/results): every published post the rider may read, newest first (results_list;
//     a members-only post reaches members only).
// The text is the post's own: Arabic when the page is Arabic and staff wrote it, else English. The page's own words are in
// eleven languages below. A file of its own, fetched when first needed; the build stamps its address (RSL_V). What it takes
// from the page comes in window._rslDeps (app.src.html _rslLoad). Hand-written, not generated.
/* global S, sb, esc, _on, _EV, _EL, closeConfirm */
const RSF_LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms'];
const RSF_T = {
  empty: ['No results posted yet', 'لا توجد نتائج منشورة بعد', 'Aucun résultat publié pour le moment', 'Aún no hay resultados publicados', 'Ainda não há resultados publicados', 'ابھی کوئی نتائج شائع نہیں ہوئے', 'अभी कोई परिणाम प्रकाशित नहीं हुआ', 'Wala pang nai-post na resulta', 'अहिलेसम्म कुनै नतिजा प्रकाशित भएको छैन', 'এখনও কোনো ফলাফল প্রকাশিত হয়নি', 'Belum ada keputusan diterbitkan'],
  errLoad: ['The results could not be loaded.', 'تعذّر تحميل النتائج.', 'Impossible de charger les résultats.', 'No se pudieron cargar los resultados.', 'Não foi possível carregar os resultados.', 'نتائج لوڈ نہیں ہو سکے۔', 'परिणाम लोड नहीं हो सके।', 'Hindi ma-load ang mga resulta.', 'नतिजा लोड गर्न सकिएन।', 'ফলাফল লোড করা যায়নি।', 'Keputusan tidak dapat dimuatkan.'],
  retry: ['Try again', 'حاول مرة أخرى', 'Réessayer', 'Intentar de nuevo', 'Tentar novamente', 'دوبارہ کوشش کریں', 'फिर से कोशिश करें', 'Subukan muli', 'फेरि प्रयास गर्नुहोस्', 'আবার চেষ্টা করুন', 'Cuba lagi'],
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
  find: ['Find your result', 'ابحث عن نتيجتك', 'Trouver votre résultat', 'Busca tu resultado', 'Encontre o seu resultado', 'اپنا نتیجہ تلاش کریں', 'अपना परिणाम खोजें', 'Hanapin ang resulta mo', 'आफ्नो नतिजा खोज्नुहोस्', 'আপনার ফলাফল খুঁজুন', 'Cari keputusan anda'],
  search: ['Search by name or bib', 'ابحث بالاسم أو رقم الصدرية', 'Rechercher par nom ou dossard', 'Buscar por nombre o dorsal', 'Pesquisar por nome ou dorsal', 'نام یا بب نمبر سے تلاش کریں', 'नाम या बिब नंबर से खोजें', 'Maghanap ayon sa pangalan o bib', 'नाम वा बिब नम्बरले खोज्नुहोस्', 'নাম বা বিব নম্বর দিয়ে খুঁজুন', 'Cari mengikut nama atau nombor bib'],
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
  finish: ['Finish', 'الوقت النهائي', 'Arrivée', 'Meta', 'Chegada', 'فنش', 'फिनिश', 'Tapos', 'फिनिस', 'ফিনিশ', 'Penamat'],
  sort: ['Sort by', 'ترتيب حسب', 'Trier par', 'Ordenar por', 'Ordenar por', 'ترتیب', 'क्रम', 'Ayusin ayon sa', 'क्रम', 'সাজান', 'Isih mengikut'],
  behind: ['Behind first', 'الفارق عن الأول', 'Écart avec le premier', 'Detrás del primero', 'Atrás do primeiro', 'پہلے سے فرق', 'पहले से अंतर', 'Agwat sa una', 'पहिलोसँगको फरक', 'প্রথম থেকে ব্যবধান', 'Jarak dari pertama'],
  you: ['Your result', 'نتيجتك', 'Votre résultat', 'Tu resultado', 'O seu resultado', 'آپ کا نتیجہ', 'आपका परिणाम', 'Ang resulta mo', 'तपाईंको नतिजा', 'আপনার ফলাফল', 'Keputusan anda'],
  none: ['No one matches your search.', 'لا أحد يطابق بحثك.', 'Personne ne correspond à votre recherche.', 'Nadie coincide con tu búsqueda.', 'Ninguém corresponde à sua pesquisa.', 'آپ کی تلاش سے کوئی میل نہیں کھاتا۔', 'आपकी खोज से कोई मेल नहीं खाता।', 'Walang tumugma sa hinahanap mo.', 'तपाईंको खोजसँग कोही मेल खाँदैन।', 'আপনার খোঁজের সাথে কেউ মেলেনি।', 'Tiada yang sepadan dengan carian anda.'],
  finishers: ['{n} finishers', 'أنهى السباق: {n}', '{n} classés', '{n} finalistas', '{n} concluíram', '{n} نے ریس مکمل کی', '{n} ने दौड़ पूरी की', '{n} ang nakatapos', '{n} जनाले दौड पूरा गरे', '{n} জন শেষ করেছেন', '{n} penamat'],
  orig: ['Original results', 'النتائج الأصلية', 'Résultats officiels', 'Resultados oficiales', 'Resultados oficiais', 'اصل نتائج', 'मूल परिणाम', 'Orihinal na resulta', 'मूल नतिजा', 'মূল ফলাফল', 'Keputusan asal'],
  seeOrg: ['See on the organiser’s page', 'عرض في صفحة المنظم', 'Voir sur la page de l’organisateur', 'Ver en la página del organizador', 'Ver na página do organizador', 'منتظم کے صفحے پر دیکھیں', 'आयोजक के पेज पर देखें', 'Tingnan sa pahina ng organizer', 'आयोजकको पेजमा हेर्नुहोस्', 'আয়োজকের পাতায় দেখুন', 'Lihat di halaman penganjur'],
  leg: ['Leg', 'المرحلة', 'Épreuve', 'Segmento', 'Segmento', 'مرحلہ', 'चरण', 'Bahagi', 'चरण', 'ধাপ', 'Segmen'],
  team: ['Team', 'الفريق', 'Équipe', 'Equipo', 'Equipa', 'ٹیم', 'टीम', 'Koponan', 'टिम', 'দল', 'Pasukan'],
  // the page over the whole screen and the fuller board (2026-12-06)
  title: ['Results', 'النتائج', 'Résultats', 'Resultados', 'Resultados', 'نتائج', 'परिणाम', 'Mga resulta', 'नतिजा', 'ফলাফল', 'Keputusan'],
  back: ['Back', 'رجوع', 'Retour', 'Volver', 'Voltar', 'واپس', 'वापस', 'Bumalik', 'फर्कनुहोस्', 'ফিরে যান', 'Kembali'],
  finN: ['Finishers', 'أنهوا السباق', 'Classés', 'Finalistas', 'Concluíram', 'مکمل کرنے والے', 'फिनिशर', 'Mga nakatapos', 'फिनिसर', 'ফিনিশার', 'Penamat'],
  fastest: ['Fastest', 'الأسرع', 'Le plus rapide', 'Más rápido', 'Mais rápido', 'تیز ترین', 'सबसे तेज़', 'Pinakamabilis', 'सबैभन्दा छिटो', 'দ্রুততম', 'Terpantas'],
  avg: ['Average', 'المتوسط', 'Moyenne', 'Promedio', 'Média', 'اوسط', 'औसत', 'Karaniwan', 'औसत', 'গড়', 'Purata'],
  top: ['Top {n}%', 'ضمن أفضل {n}%', 'Top {n} %', 'Top {n} %', 'Top {n}%', 'ٹاپ {n}%', 'शीर्ष {n}%', 'Top {n}%', 'शीर्ष {n}%', 'শীর্ষ {n}%', '{n}% teratas'],
  behindAg: ['Behind age group first', 'الفارق عن أول الفئة العمرية', 'Écart avec le premier de la catégorie', 'Detrás del primero del grupo', 'Atrás do primeiro do escalão', 'عمر گروپ کے پہلے سے فرق', 'आयु वर्ग के पहले से अंतर', 'Agwat sa una sa pangkat ng edad', 'उमेर समूहको पहिलोसँगको फरक', 'বয়স বিভাগের প্রথম থেকে ব্যবধান', 'Jarak dari pertama kumpulan umur'],
  faster: ['{t} faster than average', 'أسرع من المتوسط بـ {t}', '{t} plus rapide que la moyenne', '{t} más rápido que el promedio', '{t} mais rápido que a média', 'اوسط سے {t} تیز', 'औसत से {t} तेज़', '{t} mas mabilis kaysa karaniwan', 'औसतभन्दा {t} छिटो', 'গড়ের চেয়ে {t} দ্রুত', '{t} lebih pantas daripada purata'],
  slower: ['{t} slower than average', 'أبطأ من المتوسط بـ {t}', '{t} plus lent que la moyenne', '{t} más lento que el promedio', '{t} mais lento que a média', 'اوسط سے {t} سست', 'औसत से {t} धीमा', '{t} mas mabagal kaysa karaniwan', 'औसतभन्दा {t} ढिलो', 'গড়ের চেয়ে {t} ধীর', '{t} lebih perlahan daripada purata'],
  best: ['Strongest leg', 'أقوى مرحلة', 'Meilleure épreuve', 'Mejor segmento', 'Melhor segmento', 'بہترین مرحلہ', 'सबसे मज़बूत चरण', 'Pinakamalakas na bahagi', 'सबैभन्दा बलियो चरण', 'সেরা ধাপ', 'Segmen terkuat'],
  cert: ['Certificate', 'الشهادة', 'Certificat', 'Certificado', 'Certificado', 'سرٹیفکیٹ', 'प्रमाणपत्र', 'Sertipiko', 'प्रमाणपत्र', 'সনদ', 'Sijil'],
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
  const ev = _rsfPick(it, 'event', 'event_ar'), ti = _rsfPick(it, 'title', 'title_ar'), body = _rsfPick(it, 'body', 'body_ar');
  const dt = _rsfDate(it.date), link = _rsfLink(it.link), ph = /^data:image\/(jpeg|png|webp);base64,/.test(String(it.photo_url || '')) ? it.photo_url : '';
  return `${ph ? `<img class="rsl-photo" src="${esc(ph)}" alt="">` : ''}
    <div class="rsl-ev">${_rsfIc('flag', 16)} <bdi>${esc(ev)}</bdi>${dt ? ` · <bdi>${esc(dt)}</bdi>` : ''}${it.members_only ? ` · <span class="rsl-mem">${esc(_rsfT('members'))}</span>` : ''}</div>
    ${page ? `<h2 class="rsb-title"><bdi>${esc(ti)}</bdi></h2>` : ''}
    ${body ? `<p class="rsl-body" dir="auto">${esc(body)}</p>` : ''}
    ${it.detailed && !page ? `<button type="button" class="btn-primary rsl-find" data-on-click="${_on('_rsbGo', String(it.id))}">${_rsbIcS(18)} ${esc(_rsfT('find'))}</button>` : _rsfRowsHtml(it.standings)}
    ${link ? `<a class="btn-secondary rsl-full" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(_rsfT('full'))}</a>` : ''}`;
}
function _on_rsf_bd(event, el) { if (event.target === el) _rsfClose(); }
function _rsfClose() { S._rslShow = null; closeConfirm(); }
function _rsfModal(inner, title) {
  const m = document.getElementById('confirm-modal'); if (!m) return;
  m.style.display = 'block';
  m.innerHTML = `<div class="modal-backdrop cm-backdrop" data-on-click="${_on('_on_rsf_bd', _EV, _EL)}">
    <div class="confirm-box cm-box rsl-box" role="dialog" aria-modal="true" aria-labelledby="rsl-pop-t">
      <div class="chrome-dh10"><div class="chrome-dt" id="rsl-pop-t"><bdi>${esc(title)}</bdi></div>
        <button type="button" data-on-click="${_on('_rsfClose')}" aria-label="${esc(_rsfT('close'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="rsl-pop-body">${inner}</div>
      <div class="cm-actions"><button type="button" class="btn-secondary rsl-all" data-on-click="${_on('_rsfAll')}">${esc(_rsfT('all'))}</button>
        <button type="button" class="btn-primary rsl-ok" data-on-click="${_on('_rsfClose')}">${esc(_rsfT('close'))}</button></div>
    </div></div>`;
  try { const b = m.querySelector('.rsl-ok'); if (b) b.focus({ preventScroll: true }); } catch (_) {}
}
function _rsfAll() { _rsfClose(); S._rsb = null; _rsfPage(true); }
// item: the start-up chain's new post, centred once (the announcement). An id alone: the post as a page (below).
function _rsfOpen(id, item) {
  if (item && item.title && !('detail' in item)) { S._rslShow = { id: Number(id) }; _rsfModal(_rsfPostHtml(item), _rsfPick(item, 'title', 'title_ar')); return; }
  _rsbGo(String(id), item);
}

// ── The page, over the whole screen (the user, 2026-12-06: "i want the results page for customers to be a whole page not
// a pop up") ─────────────────────────────────────────────────────────────────────────────────────────
// #rsl-pg: a bar (Back, Results) and #rsl-page. It shows every post (results_list) or one post (S._rsb: its whole race
// as a board, or its text and places). Back goes from a post to the list, from the list off the page. Account > Results
// opens it; so do the Community card, a past booking's See results and the announcement's buttons.
// S._rslL: {id, at, items}. Read when the list opens, again after a minute.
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
function _rsfBack() {
  if (S._rsb && !S._rsb.only) { S._rsb = null; _rsfPage(false); _rsfTop(); return; }
  _rsfFullClose();
}
function _rsfFullClose() {
  S._rsb = null;
  const el = document.getElementById('rsl-pg'); if (!el) return;
  el.remove(); document.body.classList.remove('rsl-on');
  const f = _rsfDep().left; if (f) try { f(); } catch (_) {}
  const from = S._rsfFrom; S._rsfFrom = null; try { if (from && from.isConnected) from.focus(); } catch (_) {}
}
async function _rsfPage(force) {
  const host = _rsfFull();
  if (S._rsb) { _rsbPage(host); return; } // one post is open
  const c = _rsfCust(), id = c ? c.id : '';
  const L = S._rslL && S._rslL.id === id ? S._rslL : null;
  if (L && L.items) host.innerHTML = _rsfListHtml(L.items);
  else { const sk = _rsfDep().skel; host.innerHTML = sk ? sk() : ''; }
  if (!force && L && L.items && Date.now() - L.at < 6e4) return;
  if (S._rslLBusy) return; S._rslLBusy = true;
  let r; try { r = await sb.rpc('results_list', { ..._rsfTok(), p_limit: 50 }); } catch (e) { r = { error: e }; }
  S._rslLBusy = false;
  const d = r && !r.error ? r.data : null, h = document.getElementById('rsl-page'); if (!h) return;
  if (d && d.ok) S._rslL = { id, at: Date.now(), items: Array.isArray(d.items) ? d.items : [] };
  if (S._rsb) return; // a post opened meanwhile: the list waits for its Back
  if (d && d.ok) { h.innerHTML = _rsfListHtml(S._rslL.items); return; }
  if (!(L && L.items)) h.innerHTML = `<div class="rsl-note" role="alert">${esc(_rsfT('errLoad'))} <button type="button" class="btn-secondary rsl-retry" data-on-click="${_on('_rsfReload')}">${esc(_rsfT('retry'))}</button></div>`;
}
function _rsfReload() { _rsfPage(true); }
function _rsfListHtml(items) {
  if (!items.length) return `<p class="rsl-note">${esc(_rsfT('empty'))}</p>`;
  return `<ul class="rsl-list">${items.map((x) => {
    const ev = _rsfPick(x, 'event', 'event_ar'), ti = _rsfPick(x, 'title', 'title_ar'), dt = _rsfDate(x.date || x.published_at);
    return `<li><button type="button" class="rsl-item" data-on-click="${_on('_rsfOpenId', String(x.id))}">
      <span class="rsl-item-ic">${_rsfIc('flag', 20)}</span><span class="rsl-item-tx"><strong><bdi>${esc(ti)}</bdi></strong>
      <span class="rsl-item-m"><bdi>${esc(ev)}</bdi>${dt ? ` · <bdi>${esc(dt)}</bdi>` : ''}</span>${x.detailed ? `<span class="rsl-item-s">${_rsbIcS(14)} ${esc(_rsfT('search'))}</span>` : ''}</span>${_rsfIc('go', 16, 1)}</button></li>`;
  }).join('')}</ul>`;
}
function _rsfOpenId(id) { _rsfOpen(Number(id), null); }

// ── One post as a page; the results board: a post's whole race (the user, 2026-12-06, on the KAUST Triathlon: "extract
// all results and show them ... even detailed results ... allow people to search by name and by bib number", then "include
// all the details you can in the results page ... legs timings and everything"; migration 20261206210000) ─────────────
// race_results.detail = {contests: [{k, name, name_ar, team, link, legs, cert, d, d_ar}], rows: [{id, x, k, b, n, ag, g,
// r, gr, ar, t, legs}]}: every finisher with bib, age group, places (overall / gender / age group) and each leg's [time,
// pace or speed, overall place, age-group place]. A contest's `legs` is the race's order (the database hands an object's
// keys back in its own); `cert` the organiser's certificate address with {x} for the row's `x`. The board (S._rsb): the
// post's text, the organiser's own page per contest, Your result (a row whose name is the account's), search by name or
// bib across every contest, a tab per contest, the contest in numbers (finishers, the fastest, the average, each leg's
// fastest), gender / age-group filters, sort by finish or a leg, a podium and a row per finisher: on a wide screen with
// every leg's time and the gap in columns, and opening on the places, the gaps, the legs against the field's average,
// the strongest leg, the certificate and the organiser's page. Only the list redraws as the search is typed.
const RSB_LEG_T = { swim: 'swim', bike: 'bike', run: 'run' };
const RSB_LEG_ORDER = ['swim', 't1', 'bike', 't2', 'run'];
function _rsbLegAt(k) { const i = RSB_LEG_ORDER.indexOf(String(k).toLowerCase()); return i < 0 ? RSB_LEG_ORDER.length : i; }
function _rsbLegName(k) { return RSB_LEG_T[k] ? _rsfT(RSB_LEG_T[k]) : k; }
function _rsbIcS(px) { return `<svg aria-hidden="true" class="cu-ic" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`; }
function _rsbOk(d) { return !!(d && typeof d === 'object' && Array.isArray(d.rows) && Array.isArray(d.contests) && d.contests.length); }
const _rsbS = (v, n) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '').slice(0, n || 120);
const _rsbN = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : null);
// The detail as drawn: every field checked, rows without a contest or a name dropped, each contest in numbers (stats).
function _rsbRead(d) {
  const contests = d.contests.filter((c) => c && typeof c === 'object' && _rsbS(c.k, 20)).slice(0, 20).map((c) => ({
    k: _rsbS(c.k, 20), name: _rsbS(c.name) || _rsbS(c.k, 20), name_ar: _rsbS(c.name_ar), team: c.team === true, link: _rsfLink(c.link),
    cert: _rsfLink(_rsbS(c.cert, 500)), legs: (Array.isArray(c.legs) ? c.legs : []).map((x) => _rsbS(x, 20).toLowerCase()).filter(Boolean).slice(0, 8) }));
  const byK = new Map(contests.map((c) => [c.k, c]));
  // the race's order: the contest's own when it names one, else swim, bike, run and the rest as they came
  const at = (c, k) => { const i = c.legs.indexOf(k); return i >= 0 ? i : 100 + _rsbLegAt(k); };
  const rows = d.rows.filter((r) => r && typeof r === 'object' && byK.has(_rsbS(r.k, 20)) && _rsbS(r.n)).slice(0, 3000).map((r, i) => {
    const c = byK.get(_rsbS(r.k, 20)), legs = [];
    if (r.legs && typeof r.legs === 'object') for (const lk of Object.keys(r.legs).slice(0, 8)) {
      const L = Array.isArray(r.legs[lk]) ? r.legs[lk] : [], k = _rsbS(lk, 20).toLowerCase();
      if (k) legs.push({ k, t: _rsbS(L[0], 20), pace: _rsbS(L[1], 30), r: _rsbN(L[2]), ar: _rsbN(L[3]) });
    }
    legs.sort((x, y) => at(c, x.k) - at(c, y.k));
    const g = _rsbS(r.g, 2).toUpperCase();
    return { i, id: _rsbS(r.id, 40), x: _rsbS(r.x, 40), k: c.k, b: _rsbS(r.b, 12), n: _rsbS(r.n), ag: _rsbS(r.ag, 30), g: g === 'F' || g === 'M' ? g : '',
      r: _rsbN(r.r), gr: _rsbN(r.gr), ar: _rsbN(r.ar), t: _rsbS(r.t, 20), legs, f: _rsbFold(_rsbS(r.n)) };
  });
  const stats = {};
  for (const c of contests) {
    const R = rows.filter((r) => r.k === c.k), fin = R.map((r) => _rsbSec(r.t)).filter(Number.isFinite);
    const legKs = [...new Set(R.flatMap((r) => r.legs.map((L) => L.k)))].sort((x, y) => at(c, x) - at(c, y));
    const st = { n: R.length, g: {}, ag: {}, legKs, legs: {}, win: null, avg: fin.length ? Math.round(fin.reduce((a, x) => a + x, 0) / fin.length) : null };
    for (const r of R) {
      const s = _rsbSec(r.t);
      if (Number.isFinite(s) && (!st.win || s < _rsbSec(st.win.t))) st.win = r;
      if (r.g) st.g[r.g] = (st.g[r.g] || 0) + 1;
      if (r.ag) { const a = st.ag[r.ag] || (st.ag[r.ag] = { n: 0, win: Infinity }); a.n++; if (s < a.win) a.win = s; }
    }
    for (const k of legKs) {
      const xs = R.map((r) => ({ r, L: r.legs.find((y) => y.k === k) })).filter((x) => x.L && Number.isFinite(_rsbSec(x.L.t)));
      if (xs.length) st.legs[k] = { n: xs.length, best: xs.reduce((a, x) => (_rsbSec(x.L.t) < _rsbSec(a.L.t) ? x : a)), avg: Math.round(xs.reduce((a, x) => a + _rsbSec(x.L.t), 0) / xs.length) };
    }
    stats[c.k] = st;
  }
  return { contests, rows, stats };
}
// Seconds from h:mm:ss / mm:ss (Infinity when there is no time, so it sorts last).
function _rsbSec(t) { const p = String(t || '').split(':'); if (!p[0] || p.some((x) => !/^\d{1,3}$/.test(x))) return Infinity; return p.reduce((a, x) => a * 60 + Number(x), 0); }
function _rsbHms(s) { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60, z = (n) => String(n).padStart(2, '0'); return h ? `${h}:${z(m)}:${z(x)}` : `${m}:${z(x)}`; }
function _rsbGap(a, b) { return Number.isFinite(a) && Number.isFinite(b) ? (a > b ? '+' + _rsbHms(a - b) : '–') : ''; }
// Lower case, marks off, letters and digits only, one space between words.
function _rsbFold(s) { return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
// A row is the rider's own when its words are the account name's words (any order).
function _rsbMine(B) {
  const c = S.loggedIn, nm = _rsbFold(c && c.name); if (!nm) return [];
  const want = nm.split(' ').sort().join(' ');
  return B.rows.filter((r) => r.f.split(' ').sort().join(' ') === want);
}
function _rsbHit(r, q) {
  if (/^\d+$/.test(q) && r.b.startsWith(q)) return true;
  const words = q.split(' ');
  return words.every((w) => r.f.split(' ').some((x) => x.startsWith(w)));
}
function _rsbCName(c) { return (S.lang === 'ar' && c.name_ar) || c.name; }

// Open a post as a page. item: the whole post when the caller holds it (result_get's item, with its `detail` key).
function _rsbGo(id, item, o) {
  closeConfirm(); S._rslShow = null;
  S._rsb = { id: Number(id), item: item && typeof item === 'object' && 'detail' in item ? item : null, only: !!(o && o.only), k: '', q: '', g: '', ag: '', sort: 'finish', open: '' };
  _rsfPage(true); _rsfTop();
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
  if (d && d.ok && d.item) { B.item = d.item; if (h) _rsbDraw(h); return; }
  if (h) h.innerHTML = `<p class="rsl-note" role="alert">${esc(d && (d.error === 'gone' || d.error === 'members') ? _rsfT('gone') : _rsfT('errLoad'))}</p>`;
}
function _rsbDraw(host) {
  const B = S._rsb, it = B.item;
  if (!_rsbOk(it.detail)) { host.innerHTML = `<article class="rsl-post">${_rsfPostHtml(it, true)}</article>`; return; } // no whole race: its text and places
  if (!B.d) B.d = _rsbRead(it.detail);
  if (!B.k || !B.d.contests.some((c) => c.k === B.k)) B.k = B.d.contests[0].k;
  const ev = _rsfPick(it, 'event', 'event_ar'), ti = _rsfPick(it, 'title', 'title_ar'), body = _rsfPick(it, 'body', 'body_ar'), dt = _rsfDate(it.date);
  const links = B.d.contests.filter((c) => c.link);
  const mine = _rsbMine(B.d), typing = document.activeElement && document.activeElement.id === 'rsb-q';
  const ph = /^data:image\/(jpeg|png|webp);base64,/.test(String(it.photo_url || '')) ? it.photo_url : '';
  host.innerHTML = `<header class="rsb-head">${ph ? `<img class="rsl-photo" src="${esc(ph)}" alt="">` : ''}
      <div class="rsl-ev">${_rsfIc('flag', 16)} <bdi>${esc(ev)}</bdi>${dt ? ` · <bdi>${esc(dt)}</bdi>` : ''}</div>
      <h2 class="rsb-title"><bdi>${esc(ti)}</bdi></h2>${body ? `<p class="rsl-body" dir="auto">${esc(body)}</p>` : ''}
      ${links.length || _rsfLink(it.link) ? `<div class="rsb-orig"><span class="rsb-orig-k">${_rsfIc('chain', 14)} ${esc(_rsfT('orig'))}</span>
        ${links.map((c) => `<a class="rsb-chip" href="${esc(c.link)}" target="_blank" rel="noopener noreferrer"><bdi>${esc(_rsbCName(c))}</bdi></a>`).join('')}
        ${!links.length ? `<a class="rsb-chip" href="${esc(_rsfLink(it.link))}" target="_blank" rel="noopener noreferrer">${esc(_rsfT('full'))}</a>` : ''}</div>` : ''}
    </header>
    ${mine.length ? `<section class="rsb-you" aria-label="${esc(_rsfT('you'))}"><span class="rsb-you-k">${_rsfIc('person', 16)} ${esc(_rsfT('you'))}</span>
      ${mine.slice(0, 3).map((r) => { const c = B.d.contests.find((x) => x.k === r.k);
        return `<button type="button" class="rsb-you-row" data-on-click="${_on('_rsbShowRow', String(r.i))}"><span class="rsb-place">${esc(String(r.r || '–'))}</span>
          <span class="rsb-rt"><strong><bdi>${esc(r.n)}</bdi></strong><span class="rsb-sub"><bdi>${esc(_rsbCName(c))}</bdi>${r.b ? ` · ${esc(_rsfT('bib'))} <bdi dir="ltr">${esc(r.b)}</bdi>` : ''}</span></span>
          <span class="rsb-time" dir="ltr">${esc(r.t)}</span></button>`; }).join('')}</section>` : ''}
    <div class="rsb-search"><span class="rsb-search-ic">${_rsbIcS(18)}</span>
      <input id="rsb-q" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="${esc(_rsfT('search'))}" aria-label="${esc(_rsfT('search'))}" value="${esc(B.q)}" data-on-input="${_on('_rsbQ', _P('value'))}"></div>
    <div class="rsb-tabs" role="tablist">${B.d.contests.map((c) => `<button type="button" role="tab" class="rsb-tab" aria-selected="${c.k === B.k}" data-on-click="${_on('_rsbTab', c.k)}"><bdi>${esc(_rsbCName(c))}</bdi></button>`).join('')}</div>
    <div id="rsb-stats"></div>
    <div id="rsb-ctl" class="rsb-ctl"></div>
    <div id="rsb-list" class="rsb-list-wrap"></div>`;
  _rsbList();
  if (typing) { const q = document.getElementById('rsb-q'); if (q) { q.focus({ preventScroll: true }); try { q.setSelectionRange(q.value.length, q.value.length); } catch (_) {} } } // a redraw mid-search keeps the box
}
function _rsbQ(v) { S._rsb.q = String(v || '').slice(0, 60); _rsbList(); }
function _rsbTab(k) { const B = S._rsb; B.k = k; B.g = ''; B.ag = ''; B.sort = 'finish'; B.open = ''; _rsbList(); }
function _rsbSet(key, v) { const B = S._rsb; B[key] = v; B.open = ''; _rsbList(); }
function _rsbToggle(i) { const B = S._rsb; B.open = B.open === String(i) ? '' : String(i); _rsbList(); }
// Your result: its contest, no search or filter, the row open and in view.
function _rsbShowRow(i) {
  const B = S._rsb, r = B.d.rows[Number(i)]; if (!r) return;
  B.k = r.k; B.q = ''; B.g = ''; B.ag = ''; B.sort = 'finish'; B.open = String(r.i);
  const h = document.getElementById('rsl-page'); if (h) _rsbDraw(h);
  const el = document.querySelector(`.rsb-row[data-i="${r.i}"]`); if (el) try { el.scrollIntoView({ block: 'center' }); } catch (_) {}
}
// The rows in view, sorted, each with the place this view shows.
function _rsbView() {
  const B = S._rsb, q = _rsbFold(B.q);
  if (q) return { q: true, rows: B.d.rows.filter((r) => _rsbHit(r, q)).sort((a, b) => _rsbSec(a.t) - _rsbSec(b.t)).map((r) => ({ r, p: r.r })) };
  let rows = B.d.rows.filter((r) => r.k === B.k && (!B.g || r.g === B.g) && (!B.ag || r.ag === B.ag));
  if (B.sort === 'finish') rows = rows.sort((a, b) => (a.r || 1e9) - (b.r || 1e9) || _rsbSec(a.t) - _rsbSec(b.t));
  else {
    const lt = (r) => { const L = r.legs.find((x) => x.k === B.sort); return L ? _rsbSec(L.t) : Infinity; };
    rows = rows.sort((a, b) => lt(a) - lt(b));
  }
  return { q: false, rows: rows.map((r, n) => {
    if (B.sort !== 'finish') return { r, p: B.g || B.ag ? n + 1 : ((r.legs.find((x) => x.k === B.sort) || {}).r || n + 1) };
    return { r, p: B.ag ? r.ar : B.g ? r.gr : r.r };
  }) };
}
// The contest in numbers: finishers (women, men), the fastest, the average, each leg's fastest.
function _rsbStatsHtml(c, st) {
  const card = (label, val, sub) => `<div class="rsb-stat"><span>${esc(label)}</span><strong dir="ltr">${esc(val)}</strong>${sub ? `<small><bdi>${esc(sub)}</bdi></small>` : ''}</div>`;
  const mix = !c.team && (st.g.F || st.g.M) ? `${st.g.F || 0} ${_rsfT('women')} · ${st.g.M || 0} ${_rsfT('men')}` : '';
  return `<div class="rsb-stats">${card(_rsfT('finN'), String(st.n), mix)}${st.win ? card(_rsfT('fastest'), st.win.t, st.win.n) : ''}${st.avg ? card(_rsfT('avg'), _rsbHms(st.avg), '') : ''}
    ${st.legKs.map((k) => (st.legs[k] ? card(`${_rsbLegName(k)} · ${_rsfT('fastest')}`, st.legs[k].best.L.t, st.legs[k].best.r.n) : '')).join('')}</div>`;
}
function _rsbList() {
  const B = S._rsb, host = document.getElementById('rsb-list'), ctl = document.getElementById('rsb-ctl'), sts = document.getElementById('rsb-stats'); if (!host || !B || !B.d) return;
  const c = B.d.contests.find((x) => x.k === B.k), st = B.d.stats[B.k], V = _rsbView();
  const tabs = document.querySelector('.rsb-tabs'); if (tabs) tabs.classList.toggle('rsb-dim', V.q);
  document.querySelectorAll('.rsb-tab').forEach((el, n) => el.setAttribute('aria-selected', String(B.d.contests[n] && B.d.contests[n].k === B.k)));
  if (sts) { const h = V.q ? '' : _rsbStatsHtml(c, st); if (sts.dataset.k !== (V.q ? '' : B.k)) { sts.innerHTML = h; sts.dataset.k = V.q ? '' : B.k; } }
  if (ctl) {
    const inC = B.d.rows.filter((r) => r.k === B.k), ags = [...new Set(inC.map((r) => r.ag).filter(Boolean))];
    const chip = (key, v, label) => `<button type="button" class="rsb-pill" aria-pressed="${B[key] === v}" data-on-click="${_on('_rsbSet', key, v)}">${esc(label)}</button>`;
    ctl.innerHTML = V.q ? '' : `${!c.team && inC.some((r) => r.g) ? `<div class="rsb-pills" role="group" aria-label="${esc(_rsfT('gender'))}">${chip('g', '', _rsfT('everyone'))}${chip('g', 'F', _rsfT('women'))}${chip('g', 'M', _rsfT('men'))}</div>` : ''}
      ${!c.team && ags.length > 1 ? `<label class="rsb-sel"><span class="sr-only">${esc(_rsfT('ag'))}</span><select aria-label="${esc(_rsfT('ag'))}" data-on-change="${_on('_rsbSet', 'ag', _P('value'))}">
        <option value="">${esc(_rsfT('allAg'))}</option>${ags.map((a) => `<option value="${esc(a)}"${B.ag === a ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></label>` : ''}
      ${st.legKs.length ? `<div class="rsb-pills" role="group" aria-label="${esc(_rsfT('sort'))}"><span class="rsb-pills-k">${esc(_rsfT('sort'))}</span>${chip('sort', 'finish', _rsfT('finish'))}${st.legKs.map((k) => chip('sort', k, _rsbLegName(k))).join('')}</div>` : ''}`;
  }
  const count = `<p class="rsb-count">${esc(_rsfT('finishers').replace('{n}', String(V.rows.length)))}</p>`;
  if (!V.rows.length) { host.innerHTML = `${count}<p class="rsl-note">${esc(_rsfT('none'))}</p>`; return; }
  const legT = (r) => (r.legs.find((L) => L.k === B.sort) || {}).t || '';
  const pod = !V.q && V.rows.length >= 3 ? `<ol class="rsb-pod">${V.rows.slice(0, 3).map((x, n) => `<li class="rsb-pod-${n + 1}"><button type="button" data-on-click="${_on('_rsbToggle', String(x.r.i))}">
      <span class="rsb-medal">${n + 1}</span><strong><bdi>${esc(x.r.n)}</bdi></strong><span class="rsb-time" dir="ltr">${esc(B.sort === 'finish' ? x.r.t : legT(x.r))}</span></button></li>`).join('')}</ol>` : '';
  // the columns' names, drawn on a wide screen only (the rows carry every leg's time there)
  const hk = (k, label) => `<span class="rsb-c${B.sort === k ? ' rsb-c-on' : ''}">${esc(label)}</span>`;
  const head = V.q ? '' : `<div class="rsb-hrow" aria-hidden="true"><span>${esc(_rsfT('place'))}</span><span>${esc(_rsfT(c.team ? 'team' : 'name'))}</span>${st.legKs.map((k) => hk(k, _rsbLegName(k))).join('')}${hk('finish', _rsfT('finish'))}<span class="rsb-c">${esc(_rsfT('behind'))}</span><span></span></div>`;
  host.innerHTML = `${count}${pod}<div class="rsb-table${V.q ? ' rsb-q' : ''}${B.sort !== 'finish' && !V.q ? ' rsb-legsort' : ''}" style="--rsb-cols:${V.q ? '44px minmax(0,1fr) 92px 16px' : `44px minmax(0,1fr) ${st.legKs.map(() => '84px').join(' ')} 92px 84px 16px`}">${head}<ul class="rsb-list">${V.rows.map((x) => _rsbRowHtml(x, V)).join('')}</ul></div>`;
}
function _rsbRowHtml(x, V) {
  const B = S._rsb, r = x.r, c = B.d.contests.find((y) => y.k === r.k), st = B.d.stats[r.k], open = B.open === String(r.i);
  const legSort = B.sort !== 'finish' && !V.q;
  const sub = [V.q ? `<bdi>${esc(_rsbCName(c))}</bdi>` : '', r.b ? `${esc(_rsfT('bib'))} <bdi dir="ltr">${esc(r.b)}</bdi>` : '', r.ag ? `<bdi dir="ltr">${esc(r.ag)}</bdi>` : (c.team ? esc(_rsfT('team')) : '')].filter(Boolean).join(' · ');
  const cols = V.q ? '' : st.legKs.map((k) => { const L = r.legs.find((y) => y.k === k); return `<span class="rsb-c${B.sort === k ? ' rsb-c-on' : ''}" dir="ltr">${esc(L ? L.t : '')}</span>`; }).join('');
  const gap = V.q ? '' : `<span class="rsb-c rsb-c-gap" dir="ltr">${esc(_rsbGap(_rsbSec(r.t), st.win ? _rsbSec(st.win.t) : Infinity))}</span>`;
  return `<li class="rsb-row${open ? ' rsb-open' : ''}" data-i="${r.i}"><button type="button" class="rsb-row-b" aria-expanded="${open}" data-on-click="${_on('_rsbToggle', String(r.i))}">
      <span class="rsb-place${x.p && x.p <= 3 ? ' rsb-top' : ''}">${esc(String(x.p || '–'))}</span>
      <span class="rsb-rt"><strong><bdi>${esc(r.n)}</bdi></strong><span class="rsb-sub">${sub}</span></span>${cols}
      ${legSort ? `<span class="rsb-time rsb-time-leg rsb-c-on" dir="ltr">${esc((r.legs.find((L) => L.k === B.sort) || {}).t || '')}</span>` : ''}<span class="rsb-time rsb-time-fin${B.sort === 'finish' && !V.q ? ' rsb-c-on' : ''}" dir="ltr">${esc(r.t)}</span>${gap}${_rsfIc('go', 14, 1)}</button>${open ? _rsbDetail(r, c) : ''}</li>`;
}
// A finisher, opened: the places, the gaps, the legs (each against the field) and the ways out.
function _rsbDetail(r, c) {
  const B = S._rsb, st = B.d.stats[r.k], A = r.ag ? st.ag[r.ag] : null;
  const me = _rsbSec(r.t), gap = _rsbGap(me, st.win ? _rsbSec(st.win.t) : Infinity);
  const gapAg = !c.team && A && A.n > 1 ? _rsbGap(me, A.win) : '';
  const top = r.r && st.n > 1 ? Math.max(1, Math.ceil((r.r / st.n) * 100)) : 0;
  const tot = r.legs.reduce((a, L) => a + (Number.isFinite(_rsbSec(L.t)) ? _rsbSec(L.t) : 0), 0);
  const bar = tot ? `<div class="rsb-bar" aria-hidden="true">${r.legs.map((L) => { const s = _rsbSec(L.t); return Number.isFinite(s) ? `<span class="rsb-seg rsb-l-${esc(L.k)}" style="flex:${s} 1 0"></span>` : ''; }).join('')}</div>
    <div class="rsb-key">${r.legs.map((L) => `<span><i class="rsb-dot rsb-l-${esc(L.k)}"></i>${esc(_rsbLegName(L.k))}</span>`).join('')}</div>` : '';
  const rank = (label, p, n) => (p ? `<div class="rsb-rank"><span>${esc(label)}</span><strong dir="ltr">${esc(String(p))}${n ? `<small>/${n}</small>` : ''}</strong></div>` : '');
  // the strongest leg: the best place on a leg, when the places tell two legs apart
  const ranked = r.legs.filter((L) => L.r), bestR = ranked.length > 1 ? Math.min(...ranked.map((L) => L.r)) : 0;
  const strong = bestR && ranked.filter((L) => L.r === bestR).length === 1 ? ranked.find((L) => L.r === bestR).k : '';
  const legLi = (L) => {
    const F = st.legs[L.k], s = _rsbSec(L.t), d = F && Number.isFinite(s) && F.n > 1 ? s - F.avg : 0;
    const bits = [L.r ? `${esc(_rsfT('overall'))} <bdi dir="ltr">${L.r}${F ? '/' + F.n : ''}</bdi>` : '', L.ar && !c.team ? `${esc(_rsfT('ag'))} <bdi dir="ltr">${L.ar}${A ? '/' + A.n : ''}</bdi>` : '',
      d ? `<span class="${d < 0 ? 'rsb-up' : 'rsb-down'}">${esc(_rsfT(d < 0 ? 'faster' : 'slower').replace('{t}', _rsbHms(Math.abs(d))))}</span>` : ''].filter(Boolean).join(' · ');
    return `<li class="rsb-leg"><span class="rsb-leg-n"><i class="rsb-dot rsb-l-${esc(L.k)}"></i>${esc(_rsbLegName(L.k))}${strong === L.k ? `<em class="rsb-best">${esc(_rsfT('best'))}</em>` : ''}</span>
      <span class="rsb-leg-p" dir="ltr">${esc(L.pace)}</span><span class="rsb-leg-t" dir="ltr">${esc(L.t)}</span>${bits ? `<span class="rsb-leg-r">${bits}</span>` : ''}</li>`;
  };
  const cert = c.cert && r.x ? c.cert.replace('{x}', encodeURIComponent(r.x)) : '';
  const dAvg = st.avg && Number.isFinite(me) && st.n > 1 ? me - st.avg : 0;
  return `<div class="rsb-det">
    <div class="rsb-ranks">${rank(_rsfT('overall'), r.r, st.n)}${r.g ? rank(_rsfT('gender'), r.gr, st.g[r.g]) : ''}${r.ag ? rank(_rsfT('ag'), r.ar, A ? A.n : 0) : ''}${gap ? rank(_rsfT('behind'), gap, 0) : ''}${gapAg ? rank(_rsfT('behindAg'), gapAg, 0) : ''}</div>
    ${top || dAvg ? `<p class="rsb-sum">${[top ? `<strong>${esc(_rsfT('top').replace('{n}', String(top)))}</strong>` : '', dAvg ? `<span class="${dAvg < 0 ? 'rsb-up' : 'rsb-down'}">${esc(_rsfT(dAvg < 0 ? 'faster' : 'slower').replace('{t}', _rsbHms(Math.abs(dAvg))))}</span>` : ''].filter(Boolean).join(' · ')}</p>` : ''}
    ${bar}
    ${r.legs.length ? `<ul class="rsb-legs" aria-label="${esc(_rsfT('leg'))}">${r.legs.map(legLi).join('')}</ul>` : ''}
    <div class="rsb-outs">${cert ? `<a class="btn-secondary rsb-cert" href="${esc(cert)}" target="_blank" rel="noopener noreferrer">${_rsfIc('doc', 16)} ${esc(_rsfT('cert'))}</a>` : ''}
      ${c.link ? `<a class="rsb-org" href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">${_rsfIc('chain', 14)} ${esc(_rsfT('seeOrg'))}</a>` : ''}</div>
  </div>`;
}

window._rsfPage = _rsfPage;
window._rsfOpen = _rsfOpen;

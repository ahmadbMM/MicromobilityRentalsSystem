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
function _rsfPostHtml(it) {
  const ev = _rsfPick(it, 'event', 'event_ar'), ti = _rsfPick(it, 'title', 'title_ar'), body = _rsfPick(it, 'body', 'body_ar');
  const dt = _rsfDate(it.date), link = _rsfLink(it.link), ph = /^data:image\/(jpeg|png|webp);base64,/.test(String(it.photo_url || '')) ? it.photo_url : '';
  return `${ph ? `<img class="rsl-photo" src="${esc(ph)}" alt="">` : ''}
    <div class="rsl-ev">${_rsfIc('flag', 16)} <bdi>${esc(ev)}</bdi>${dt ? ` · <bdi>${esc(dt)}</bdi>` : ''}${it.members_only ? ` · <span class="rsl-mem">${esc(_rsfT('members'))}</span>` : ''}</div>
    ${body ? `<p class="rsl-body" dir="auto">${esc(body)}</p>` : ''}
    ${it.detailed ? `<button type="button" class="btn-primary rsl-find" data-on-click="${_on('_rsbGo', String(it.id))}">${_rsbIcS(18)} ${esc(_rsfT('find'))}</button>` : _rsfRowsHtml(it.standings)}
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
function _rsfAll() { _rsfClose(); const f = _rsfDepAcc(); if (f) f(); }
function _rsfDepAcc() { return _rsfDep().acc; }
// id: read whole (result_get); item: already whole (the start-up pop-up's post).
async function _rsfOpen(id, item) {
  S._rslShow = { id: Number(id) };
  if (item && item.title) { _rsfModal(_rsfPostHtml(item), _rsfPick(item, 'title', 'title_ar')); return; }
  const sk = _rsfDep().skel;
  _rsfModal(sk ? sk() : '', _rsfT('all'));
  let r; try { r = await sb.rpc('result_get', { p_rid: Number(id), ..._rsfTok() }); } catch (e) { r = { error: e }; }
  if (!S._rslShow || S._rslShow.id !== Number(id)) return; // closed or another post opened meanwhile
  const d = r && !r.error ? r.data : null;
  if (d && d.ok && d.item && _rsbOk(d.item.detail)) { _rsbGo(String(id), d.item); return; } // the whole race: the board
  if (d && d.ok && d.item) { _rsfModal(_rsfPostHtml(d.item), _rsfPick(d.item, 'title', 'title_ar')); return; }
  const msg = d && (d.error === 'gone' || d.error === 'members') ? _rsfT('gone') : _rsfT('errLoad');
  _rsfModal(`<p class="rsl-note" role="alert">${esc(msg)}</p>`, _rsfT('all'));
}

// ── The page: Account > Results ────────────────────────────────────────────────────────────────────
// S._rslL: {id, at, items, err}. Read when the page opens, again after a minute.
async function _rsfPage(force) {
  const host = document.getElementById('rsl-page'); if (!host) return;
  if (S._rsb) { _rsbPage(host); return; } // a post's whole race is open (the board, below)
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
  if (S._rsb) return; // a board opened meanwhile: the list waits for its Back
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

// ── The results board: a post's whole race (the user, 2026-12-06, on the KAUST Triathlon: "extract all results and show
// them ... even detailed results ... allow people to search by name and by bib number"; migration 20261206210000) ───────
// race_results.detail = {contests: [{k, name, name_ar, team, link}], rows: [{k, b, n, ag, g, r, gr, ar, t, legs}]}: every
// finisher with bib, age group, places (overall / gender / age group) and each leg's [time, pace or speed, overall place,
// age-group place]. It takes Account > Results' page (#rsl-page) while it is open (S._rsb): the post's text, the
// organiser's own page per contest, Your result (a row whose name is the account's), search by name or bib across every
// contest, a tab per contest, gender / age-group filters, sort by finish or a leg, a podium and a row per finisher that
// opens on its legs. Only the list redraws as the search is typed (the box keeps its focus).
const RSB_LEG_T = { swim: 'swim', bike: 'bike', run: 'run' };
const RSB_LEG_ORDER = ['swim', 't1', 'bike', 't2', 'run'];
function _rsbLegAt(k) { const i = RSB_LEG_ORDER.indexOf(String(k).toLowerCase()); return i < 0 ? RSB_LEG_ORDER.length : i; }
function _rsbIcS(px) { return `<svg aria-hidden="true" class="cu-ic" width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`; }
function _rsbOk(d) { return !!(d && typeof d === 'object' && Array.isArray(d.rows) && Array.isArray(d.contests) && d.contests.length); }
const _rsbS = (v, n) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '').slice(0, n || 120);
const _rsbN = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : null);
// The detail as drawn: every field checked, rows without a contest or a name dropped.
function _rsbRead(d) {
  const contests = d.contests.filter((c) => c && typeof c === 'object' && _rsbS(c.k, 20)).slice(0, 20).map((c) => ({
    k: _rsbS(c.k, 20), name: _rsbS(c.name) || _rsbS(c.k, 20), name_ar: _rsbS(c.name_ar), team: c.team === true, link: _rsfLink(c.link) }));
  const ks = new Set(contests.map((c) => c.k));
  const rows = d.rows.filter((r) => r && typeof r === 'object' && ks.has(_rsbS(r.k, 20)) && _rsbS(r.n)).slice(0, 3000).map((r, i) => {
    const legs = [];
    // the database hands an object's keys back in its own order (run, bike, swim): the race's order is put back
    if (r.legs && typeof r.legs === 'object') for (const lk of Object.keys(r.legs).slice(0, 8).sort((x, y) => _rsbLegAt(x) - _rsbLegAt(y))) {
      const L = Array.isArray(r.legs[lk]) ? r.legs[lk] : [];
      legs.push({ k: _rsbS(lk, 20), t: _rsbS(L[0], 20), pace: _rsbS(L[1], 30), r: _rsbN(L[2]), ar: _rsbN(L[3]) });
    }
    const g = _rsbS(r.g, 2).toUpperCase();
    return { i, k: _rsbS(r.k, 20), b: _rsbS(r.b, 12), n: _rsbS(r.n), ag: _rsbS(r.ag, 30), g: g === 'F' || g === 'M' ? g : '',
      r: _rsbN(r.r), gr: _rsbN(r.gr), ar: _rsbN(r.ar), t: _rsbS(r.t, 20), legs, f: _rsbFold(_rsbS(r.n)) };
  });
  return { contests, rows };
}
// Seconds from h:mm:ss / mm:ss (Infinity when there is no time, so it sorts last).
function _rsbSec(t) { const p = String(t || '').split(':'); if (!p[0] || p.some((x) => !/^\d{1,3}$/.test(x))) return Infinity; return p.reduce((a, x) => a * 60 + Number(x), 0); }
function _rsbHms(s) { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60, z = (n) => String(n).padStart(2, '0'); return h ? `${h}:${z(m)}:${z(x)}` : `${m}:${z(x)}`; }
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

async function _rsbGo(id, item) {
  closeConfirm(); S._rslShow = null;
  S._rsb = { id: Number(id), item: item && item.detail ? item : null, k: '', q: '', g: '', ag: '', sort: 'finish', open: '' };
  const f = _rsfDepAcc(); if (f) f(); // Account > Results: its page draws the board (_rsfPage)
  else _rsfPage(true);
  try { window.scrollTo(0, 0); } catch (_) {}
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
  if (d && d.ok && d.item && _rsbOk(d.item.detail)) { B.item = d.item; if (h) _rsbDraw(h); return; }
  if (h) h.innerHTML = `${_rsbBack()}<p class="rsl-note" role="alert">${esc(d && (d.error === 'gone' || d.error === 'members') ? _rsfT('gone') : _rsfT('errLoad'))}</p>`;
}
function _rsbBack() { return `<button type="button" class="btn-secondary rsb-back" data-on-click="${_on('_rsbClose')}">${_rsfIc('back', 16, 1)} ${esc(_rsfT('all'))}</button>`; }
function _rsbClose() { S._rsb = null; _rsfPage(false); }
function _rsbDraw(host) {
  const B = S._rsb, it = B.item;
  if (!B.d) B.d = _rsbRead(it.detail);
  if (!B.k || !B.d.contests.some((c) => c.k === B.k)) B.k = B.d.contests[0].k;
  const ev = _rsfPick(it, 'event', 'event_ar'), ti = _rsfPick(it, 'title', 'title_ar'), body = _rsfPick(it, 'body', 'body_ar'), dt = _rsfDate(it.date);
  const links = B.d.contests.filter((c) => c.link);
  const mine = _rsbMine(B.d), typing = document.activeElement && document.activeElement.id === 'rsb-q';
  host.innerHTML = `${_rsbBack()}
    <header class="rsb-head"><div class="rsl-ev">${_rsfIc('flag', 16)} <bdi>${esc(ev)}</bdi>${dt ? ` · <bdi>${esc(dt)}</bdi>` : ''}</div>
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
function _rsbList() {
  const B = S._rsb, host = document.getElementById('rsb-list'), ctl = document.getElementById('rsb-ctl'); if (!host || !B || !B.d) return;
  const c = B.d.contests.find((x) => x.k === B.k), V = _rsbView();
  const tabs = document.querySelector('.rsb-tabs'); if (tabs) tabs.classList.toggle('rsb-dim', V.q);
  document.querySelectorAll('.rsb-tab').forEach((el, n) => el.setAttribute('aria-selected', String(B.d.contests[n] && B.d.contests[n].k === B.k)));
  if (ctl) {
    const inC = B.d.rows.filter((r) => r.k === B.k), ags = [...new Set(inC.map((r) => r.ag).filter(Boolean))];
    const legKs = [...new Set(inC.flatMap((r) => r.legs.map((L) => L.k)))];
    const chip = (key, v, label) => `<button type="button" class="rsb-pill" aria-pressed="${B[key] === v}" data-on-click="${_on('_rsbSet', key, v)}">${esc(label)}</button>`;
    ctl.innerHTML = V.q ? '' : `${!c.team && inC.some((r) => r.g) ? `<div class="rsb-pills" role="group" aria-label="${esc(_rsfT('gender'))}">${chip('g', '', _rsfT('everyone'))}${chip('g', 'F', _rsfT('women'))}${chip('g', 'M', _rsfT('men'))}</div>` : ''}
      ${!c.team && ags.length > 1 ? `<label class="rsb-sel"><span class="sr-only">${esc(_rsfT('ag'))}</span><select aria-label="${esc(_rsfT('ag'))}" data-on-change="${_on('_rsbSet', 'ag', _P('value'))}">
        <option value="">${esc(_rsfT('allAg'))}</option>${ags.map((a) => `<option value="${esc(a)}"${B.ag === a ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></label>` : ''}
      ${legKs.length ? `<div class="rsb-pills" role="group" aria-label="${esc(_rsfT('sort'))}"><span class="rsb-pills-k">${esc(_rsfT('sort'))}</span>${chip('sort', 'finish', _rsfT('finish'))}${legKs.map((k) => chip('sort', k, RSB_LEG_T[k] ? _rsfT(RSB_LEG_T[k]) : k)).join('')}</div>` : ''}`;
  }
  const count = `<p class="rsb-count">${esc(_rsfT('finishers').replace('{n}', String(V.rows.length)))}</p>`;
  if (!V.rows.length) { host.innerHTML = `${count}<p class="rsl-note">${esc(_rsfT('none'))}</p>`; return; }
  const pod = !V.q && V.rows.length >= 3 ? `<ol class="rsb-pod">${V.rows.slice(0, 3).map((x, n) => `<li class="rsb-pod-${n + 1}"><button type="button" data-on-click="${_on('_rsbToggle', String(x.r.i))}">
      <span class="rsb-medal">${n + 1}</span><strong><bdi>${esc(x.r.n)}</bdi></strong><span class="rsb-time" dir="ltr">${esc(B.sort === 'finish' ? x.r.t : ((x.r.legs.find((L) => L.k === B.sort) || {}).t || ''))}</span></button></li>`).join('')}</ol>` : '';
  host.innerHTML = `${count}${pod}<ul class="rsb-list">${V.rows.map((x) => _rsbRowHtml(x)).join('')}</ul>`;
}
function _rsbRowHtml(x) {
  const B = S._rsb, r = x.r, c = B.d.contests.find((y) => y.k === r.k), open = B.open === String(r.i);
  const t = B.sort !== 'finish' && !B.q ? ((r.legs.find((L) => L.k === B.sort) || {}).t || '') : r.t;
  const sub = [B.q ? `<bdi>${esc(_rsbCName(c))}</bdi>` : '', r.b ? `${esc(_rsfT('bib'))} <bdi dir="ltr">${esc(r.b)}</bdi>` : '', r.ag ? `<bdi dir="ltr">${esc(r.ag)}</bdi>` : (c.team ? esc(_rsfT('team')) : '')].filter(Boolean).join(' · ');
  return `<li class="rsb-row${open ? ' rsb-open' : ''}" data-i="${r.i}"><button type="button" class="rsb-row-b" aria-expanded="${open}" data-on-click="${_on('_rsbToggle', String(r.i))}">
      <span class="rsb-place${x.p && x.p <= 3 ? ' rsb-top' : ''}">${esc(String(x.p || '–'))}</span>
      <span class="rsb-rt"><strong><bdi>${esc(r.n)}</bdi></strong><span class="rsb-sub">${sub}</span></span>
      <span class="rsb-time" dir="ltr">${esc(t)}</span>${_rsfIc('go', 14, 1)}</button>${open ? _rsbDetail(r, c) : ''}</li>`;
}
function _rsbDetail(r, c) {
  const B = S._rsb, inC = B.d.rows.filter((x) => x.k === r.k);
  const nG = r.g ? inC.filter((x) => x.g === r.g).length : 0, nA = r.ag ? inC.filter((x) => x.ag === r.ag).length : 0;
  const win = inC.reduce((m, x) => Math.min(m, _rsbSec(x.t)), Infinity), me = _rsbSec(r.t);
  const gap = Number.isFinite(win) && Number.isFinite(me) ? (me - win > 0 ? '+' + _rsbHms(me - win) : '–') : '';
  const tot = r.legs.reduce((a, L) => a + (Number.isFinite(_rsbSec(L.t)) ? _rsbSec(L.t) : 0), 0);
  const lname = (k) => (RSB_LEG_T[k] ? _rsfT(RSB_LEG_T[k]) : k);
  const bar = tot ? `<div class="rsb-bar" aria-hidden="true">${r.legs.map((L) => { const s = _rsbSec(L.t); return Number.isFinite(s) ? `<span class="rsb-seg rsb-l-${esc(L.k)}" style="flex:${s} 1 0"></span>` : ''; }).join('')}</div>
    <div class="rsb-key">${r.legs.map((L) => `<span><i class="rsb-dot rsb-l-${esc(L.k)}"></i>${esc(lname(L.k))}</span>`).join('')}</div>` : '';
  const rank = (label, p, n) => (p ? `<div class="rsb-rank"><span>${esc(label)}</span><strong dir="ltr">${p}${n ? `<small>/${n}</small>` : ''}</strong></div>` : '');
  return `<div class="rsb-det">
    <div class="rsb-ranks">${rank(_rsfT('overall'), r.r, inC.length)}${r.g ? rank(_rsfT('gender'), r.gr, nG) : ''}${r.ag ? rank(_rsfT('ag'), r.ar, nA) : ''}${gap ? `<div class="rsb-rank"><span>${esc(_rsfT('behind'))}</span><strong dir="ltr">${esc(gap)}</strong></div>` : ''}</div>
    ${bar}
    ${r.legs.length ? `<ul class="rsb-legs" aria-label="${esc(_rsfT('leg'))}">${r.legs.map((L) => `<li class="rsb-leg"><span class="rsb-leg-n"><i class="rsb-dot rsb-l-${esc(L.k)}"></i>${esc(lname(L.k))}</span>
      <span class="rsb-leg-p" dir="ltr">${esc(L.pace)}</span><span class="rsb-leg-t" dir="ltr">${esc(L.t)}</span>
      ${L.r || L.ar ? `<span class="rsb-leg-r">${[L.r ? `${esc(_rsfT('overall'))} ${L.r}` : '', L.ar && !c.team ? `${esc(_rsfT('ag'))} ${L.ar}` : ''].filter(Boolean).join(' · ')}</span>` : ''}</li>`).join('')}</ul>` : ''}
    ${c.link ? `<a class="rsb-org" href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">${_rsfIc('chain', 14)} ${esc(_rsfT('seeOrg'))}</a>` : ''}
  </div>`;
}

window._rsfPage = _rsfPage;
window._rsfOpen = _rsfOpen;

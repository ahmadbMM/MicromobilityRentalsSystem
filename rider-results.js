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
    ${_rsfRowsHtml(it.standings)}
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
  if (d && d.ok && d.item) { _rsfModal(_rsfPostHtml(d.item), _rsfPick(d.item, 'title', 'title_ar')); return; }
  const msg = d && (d.error === 'gone' || d.error === 'members') ? _rsfT('gone') : _rsfT('errLoad');
  _rsfModal(`<p class="rsl-note" role="alert">${esc(msg)}</p>`, _rsfT('all'));
}

// ── The page: Account > Results ────────────────────────────────────────────────────────────────────
// S._rslL: {id, at, items, err}. Read when the page opens, again after a minute.
async function _rsfPage(force) {
  const host = document.getElementById('rsl-page'); if (!host) return;
  const c = _rsfCust(), id = c ? c.id : '';
  const L = S._rslL && S._rslL.id === id ? S._rslL : null;
  if (L && L.items) host.innerHTML = _rsfListHtml(L.items);
  else { const sk = _rsfDep().skel; host.innerHTML = sk ? sk() : ''; }
  if (!force && L && L.items && Date.now() - L.at < 6e4) return;
  if (S._rslLBusy) return; S._rslLBusy = true;
  let r; try { r = await sb.rpc('results_list', { ..._rsfTok(), p_limit: 50 }); } catch (e) { r = { error: e }; }
  S._rslLBusy = false;
  const d = r && !r.error ? r.data : null, h = document.getElementById('rsl-page'); if (!h) return;
  if (d && d.ok) { S._rslL = { id, at: Date.now(), items: Array.isArray(d.items) ? d.items : [] }; h.innerHTML = _rsfListHtml(S._rslL.items); return; }
  if (!(L && L.items)) h.innerHTML = `<div class="rsl-note" role="alert">${esc(_rsfT('errLoad'))} <button type="button" class="btn-secondary rsl-retry" data-on-click="${_on('_rsfReload')}">${esc(_rsfT('retry'))}</button></div>`;
}
function _rsfReload() { _rsfPage(true); }
function _rsfListHtml(items) {
  if (!items.length) return `<p class="rsl-note">${esc(_rsfT('empty'))}</p>`;
  return `<ul class="rsl-list">${items.map((x) => {
    const ev = _rsfPick(x, 'event', 'event_ar'), ti = _rsfPick(x, 'title', 'title_ar'), dt = _rsfDate(x.date || x.published_at);
    return `<li><button type="button" class="rsl-item" data-on-click="${_on('_rsfOpenId', String(x.id))}">
      <span class="rsl-item-ic">${_rsfIc('flag', 20)}</span><span class="rsl-item-tx"><strong><bdi>${esc(ti)}</bdi></strong>
      <span class="rsl-item-m"><bdi>${esc(ev)}</bdi>${dt ? ` · <bdi>${esc(dt)}</bdi>` : ''}</span></span>${_rsfIc('go', 16, 1)}</button></li>`;
  }).join('')}</ul>`;
}
function _rsfOpenId(id) { _rsfOpen(Number(id), null); }

window._rsfPage = _rsfPage;
window._rsfOpen = _rsfOpen;

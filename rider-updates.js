// The Updates page (new features build F3, 2026-11-13): every message the app addressed to this rider, newest first - a
// reminder the evening before, a session that changed, a place off the waitlist, the month's challenge, the Saturday
// recap, a note from staff - each with a short title, its text, its date and where it leads. It is the in-app half of
// "in-app and web push only": the rows are there with push on or off (migration 20261114080300), kept 90 days.
// One read, customer_updates, in the page's language; the read marks every row read, so the rows that were unread show a
// dot this once. A rider reads only their own rows (the database checks their token). No bar, no toast, no hint line.
// A file of its own, fetched when Account > Updates opens (_inbShow in app.src.html), with its own words in all ten
// languages; the words it shares with the page (the tabs' names, Try again) are the page's own, which rider code names
// already. Hand-written, not generated; the build stamps its address (INB_V).
/* global S, sb, esc, t, _on, getSession, shortDate, _cuIc, _dayWord, _ksaYmd, _skelHtml, _rpcAbsent, setCustTab, _parsePath,
   _wlcOk, _wlcOpen, _commNavOn, _hubGo, VOL_PORTAL, _inbMark, _featOpen, _stcSeek, _dvId, _tkHm, _commaJoin, askConfirm, _accOutAll, _accPwdOpen */
const INB_LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh'];
const INB_T = {
  empty: ['No updates yet', 'لا توجد تحديثات بعد', 'Aucune nouveauté pour le moment', 'Aún no hay novedades', 'Ainda não há novidades', 'ابھی کوئی اپ ڈیٹ نہیں', 'अभी कोई अपडेट नहीं', 'Wala pang update', 'अहिलेसम्म कुनै अपडेट छैन', 'এখনও কোনো আপডেট নেই', 'Belum ada kemas kini'],
  isNew: ['New', 'جديد', 'Nouveau', 'Nuevo', 'Novo', 'نیا', 'नया', 'Bago', 'नयाँ', 'নতুন', 'Baharu'],
  signin: ['Please sign in again.', 'يُرجى تسجيل الدخول مرة أخرى.', 'Veuillez vous reconnecter.', 'Vuelve a iniciar sesión.', 'Inicie sessão novamente.', 'براہ کرم دوبارہ سائن ان کریں۔', 'कृपया फिर से साइन इन करें।', 'Pakimag-sign in muli.', 'कृपया फेरि साइन इन गर्नुहोस्।', 'অনুগ্রহ করে আবার সাইন ইন করুন।', 'Sila log masuk semula.'],
  newPhone: ['Signed in on a new phone', 'تسجيل دخول من هاتف جديد', 'Connexion sur un nouveau téléphone', 'Inicio de sesión en un teléfono nuevo', 'Sessão iniciada num telemóvel novo', 'نئے فون پر سائن اِن', 'नए फ़ोन पर साइन इन', 'Nag-sign in sa bagong phone', 'नयाँ फोनमा साइन इन', 'নতুন ফোনে সাইন ইন', 'Log masuk pada telefon baharu'],
  newPc: ['Signed in on a new computer', 'تسجيل دخول من حاسوب جديد', 'Connexion sur un nouvel ordinateur', 'Inicio de sesión en un ordenador nuevo', 'Sessão iniciada num computador novo', 'نئے کمپیوٹر پر سائن اِن', 'नए कंप्यूटर पर साइन इन', 'Nag-sign in sa bagong computer', 'नयाँ कम्प्युटरमा साइन इन', 'নতুন কম্পিউটারে সাইন ইন', 'Log masuk pada komputer baharu'],
  notMe: ['Not me', 'دخول لا يخصني', 'Ce n’est pas moi', 'No he sido yo', 'Não fui eu', 'یہ میں نہیں', 'यह मैं नहीं', 'Hindi ako ito', 'म होइन', 'আমি নই', 'Bukan saya'],
  notMeQ: ['Every other device is signed out, then a new password is asked for.', 'سيُسجَّل الخروج من كل الأجهزة الأخرى، ثم تُطلب كلمة مرور جديدة.', 'Tous les autres appareils sont déconnectés, puis un nouveau mot de passe est demandé.', 'Se cierra la sesión en los demás dispositivos y después se pide una contraseña nueva.', 'A sessão termina nos outros dispositivos e depois é pedida uma nova palavra-passe.', 'باقی سب آلات سائن آؤٹ ہوں گے، پھر نیا پاس ورڈ مانگا جائے گا۔', 'बाकी सब डिवाइस साइन आउट होंगे, फिर नया पासवर्ड माँगा जाएगा।', 'Masa-sign out ang lahat ng ibang device, saka hihingi ng bagong password.', 'अरू सबै उपकरण साइन आउट हुन्छन्, अनि नयाँ पासवर्ड मागिन्छ।', 'অন্য সব ডিভাইস সাইন আউট হবে, তারপর নতুন পাসওয়ার্ড চাওয়া হবে।', 'Semua peranti lain dilog keluar, kemudian kata laluan baharu diminta.'],
  claim: ['Take your place', 'تأكيد مكانك', 'Prendre votre place', 'Toma tu plaza', 'Garantir a sua vaga', 'اپنی جگہ لیں', 'अपनी जगह लें', 'Kunin ang puwesto mo', 'आफ्नो ठाउँ लिनुहोस्', 'আপনার জায়গা নিন', 'Ambil tempat anda'],
};
// Each kind of message wears a drawn glyph (the app's own icons).
const INB_IC = { reminder: 'clock', change: 'again', waitlist: 'ticket', challenge: 'flag', recap: 'people', note: 'chat', info: 'bell', signin: 'lock' }; // each a name in the rider set, _CU
function _iT(k) {
  const row = INB_T[k] || [''], i = INB_LANGS.indexOf(S.lang);
  return row[i < 0 ? 0 : i] || row[0];
}
function _inbCust() { return S.loggedIn || getSession(); }
function _inbMine() { const c = _inbCust(), h = S._inbList; return c && h && h.id === c.id ? h : null; }

// ── Where a row leads ─────────────────────────────────────────────────────────────────────────────
// One of the app's own pages ('register', 'myrides', 'account', 'rsec' (Results) and 'members' for a member), a freed waitlist place's
// claim ('claim', the pop-up /?claim= opens), the volunteer portal ('vol', a new tab), or nowhere ('').
const INB_TO = { register: 'homeBtn', myrides: 'tabMyRides', account: 'tabAccount', members: 'mbTitle', vol: 'accVolTitle', rsec: 'tabResults' };
function _inbWhere(url) {
  try {
    const s = String(url || ''); if (!s) return '';
    if (s === VOL_PORTAL || s.startsWith(VOL_PORTAL + '/')) return 'vol';
    const u = new URL(s, location.origin); if (u.origin !== location.origin) return '';
    if (_wlcOk((u.searchParams.get('claim') || '').toLowerCase())) return 'claim';
    const pn = _parsePath(u.pathname);
    if (pn && pn.root) return 'register';
    if (!pn || pn.view !== 'customer' || !INB_TO[pn.ctab] || (pn.ctab === 'members' && !_commNavOn())) return '';
    return pn.ctab;
  } catch (_) { return ''; }
}
function _inbNav(url) {
  const w = _inbWhere(url); if (!w || w === 'vol') return;
  const u = new URL(String(url), location.origin);
  if (w === 'claim') _wlcOpen(u.searchParams.get('claim').toLowerCase());
  else if (w === 'members') { if (u.searchParams.get('hv') === 'suggest') S._hubView = 'suggest'; _hubGo('link'); } // a suggestion's news opens the member's suggestions (20261118210500)
  else if (w === 'register' && /^\d{4}-\d{2}-\d{2}/.test(u.searchParams.get('session') || '')) _featOpen(u.searchParams.get('session')); // "Booking is open" opens that date on Reserve (20261119600200)
  else if (w === 'rsec') setCustTab('rsec', (_parsePath(u.pathname) || {}).sub === 'leaderboards' ? 'board' : 'races'); // a leaderboard message (mod13-1)
  else if (w === 'myrides' && u.searchParams.get('tk')) { setCustTab('myrides'); _stcSeek(u.searchParams.get('tk').slice(0, 80), 40, u.searchParams.get('no') === '1'); } // a reminder opens its ticket, as the push does (mod13-3)
  else setCustTab(w, w === 'account' ? (_parsePath(u.pathname) || {}).sub : undefined);
}
// The read marked every row read: the count the page holds (S._inb) goes to none, and with it the dot and the icon's badge.
function _inbSeen(c) {
  let u = S._inb && S._inb.id === c.id ? S._inb : null;
  if (!u) u = S._inb = { id: c.id, ok: false, n: 0, comm: 0, at: 0, asked: 0 };
  u.ok = true; u.n = 0; u.comm = 0; u.at = u.asked = Date.now(); // a count asked before this read lands after it: dropped (asked moved)
  _inbMark();
}

// ── The read ──────────────────────────────────────────────────────────────────────────────────────
// S._inbList: {id, lang, at, rows, fail}. Asked when the page opens, again when its language changes or the copy is a
// minute old. A database before the list answers "no such function": the page is empty, never an error.
async function _inbFetch() {
  const c = _inbCust(); if (!c || S._inbBusy) return;
  if (!c.session_token) { S._inbList = { id: c.id, lang: S.lang || 'en', at: Date.now(), rows: null, signin: true }; _inbDraw(); return; } // no session: say so, not an endless skeleton (mod13-6)
  if (!sb) return;
  const lang = S.lang || 'en';
  S._inbBusy = true;
  const dev = _inbNews(c); // sign-ins on a new device (2026-12-31), beside the messages
  let r; try { r = await sb.rpc('customer_updates', { p_id: c.id, p_token: c.session_token, p_lang: lang }); } catch (e) { r = { error: e }; }
  const news = await dev;
  S._inbBusy = false;
  const now = _inbCust(); if (!now || now.id !== c.id) { if (now && document.getElementById('inb-body')) _inbFetch(); return; } // signed out, or another account, meanwhile: not theirs (the one signed in now gets its own read)
  const d = r && !r.error && r.data, had = _inbMine();
  if (d && d.ok === true && Array.isArray(d.rows)) {
    S._inbList = { id: c.id, lang, at: Date.now(), rows: [...news, ...d.rows].sort((a, b) => (Date.parse(b && b.at) || 0) - (Date.parse(a && a.at) || 0)) };
    _inbSeen(c);
  } else if (d && d.ok === false && d.error === 'denied') {
    S._inbList = { id: c.id, lang, at: Date.now(), rows: null, signin: true }; // a token the database refused: Try again cannot help (mod13-6)
  } else if (r && r.error && _rpcAbsent(r.error)) {
    S._inbList = { id: c.id, lang, at: Date.now(), rows: [] };
  } else {
    S._inbList = { id: c.id, lang: had ? had.lang : lang, at: Date.now(), rows: had ? had.rows : null, fail: true };
  }
  _inbDraw();
  if ((S.lang || 'en') !== lang && document.getElementById('inb-body')) _inbFetch(); // the language changed while this read was out (mod13-5)
}
// The account's sign-ins on a device it was never used on (customer_signin_news marks them read): a line each, with Not me.
async function _inbNews(c, notMe) {
  let r; try { r = await sb.rpc('customer_signin_news', { p_id: c.id, p_token: c.session_token, p_device: _dvId(), p_not_me: notMe || null }); } catch (_) {}
  const l = r && !r.error && r.data && r.data.ok === true && Array.isArray(r.data.rows) ? r.data.rows : [];
  return l.map((x) => ({ dv: x.id, kind: 'signin', at: x.at, unread: x.unread, title: _iT(x.k === 'computer' ? 'newPc' : 'newPhone') }));
}
// Not me: that sign-in is marked, every other device is signed out, and the account's own new-password box opens.
async function _inbNotMe(id) {
  const c = _inbCust(); if (!c || !c.session_token || !sb || S._inbNo) return;
  if (!await askConfirm({ title: _iT('notMe'), body: esc(_iT('notMeQ')), confirmLabel: t('logOut'), confirmClass: 'btn-red' })) return;
  S._inbNo = true;
  try {
    if (await _accOutAll(1) !== true) return; // it has said why; the line stays
    const now = _inbCust(); if (!now || now.id !== c.id) return;
    await _inbNews(now, id);
    const h = _inbMine(); if (h && h.rows) h.rows = h.rows.filter((m) => m.dv !== id);
    _inbDraw(); _accPwdOpen();
  } finally { S._inbNo = false; }
}
function _inbRetry() { const h = _inbMine(); if (h) h.fail = false; _inbDraw(); _inbFetch(); }

// ── The page ──────────────────────────────────────────────────────────────────────────────────────
function _inbRender() {
  const c = _inbCust(); if (!c) return;
  if (S._inbList && S._inbList.id !== c.id) S._inbList = null;
  const h = _inbMine();
  _inbDraw();
  if (!h || h.lang !== (S.lang || 'en') || Date.now() - h.at >= 6e4) _inbFetch();
}
function _inbDraw() {
  const body = document.getElementById('inb-body'); if (!body) return;
  const h = _inbMine();
  if (!h || !h.rows) {
    body.innerHTML = h && h.signin
      ? `<div class="inb-card" role="status"><strong>${esc(_iT('signin'))}</strong></div>`
      : h && h.fail
      ? `<div class="inb-card" role="alert"><strong>${esc(t('mbErr'))}</strong><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_inbRetry')}">${esc(t('mbRetry'))}</button></div>`
      : _skelHtml(3, 'inb-skel');
    return;
  }
  if (!h.rows.length) { body.innerHTML = `<div class="inb-card inb-empty" role="status">${_cuIc('bell', 24)}<strong>${esc(_iT('empty'))}</strong></div>`; return; }
  // Keep the focused row across a repaint, found again by what it does.
  const key = (x) => x.getAttribute('data-on-click') || x.getAttribute('href');
  const was = document.activeElement && body.contains(document.activeElement) ? key(document.activeElement) : null;
  body.innerHTML = `<ul class="inb-list">${h.rows.map(_inbRowHtml).join('')}</ul>`;
  if (was) { const el = [...body.querySelectorAll('[data-on-click],a[href]')].find((x) => key(x) === was); if (el) try { el.focus({ preventScroll: true }); } catch (_) {} }
}
// One message: its glyph, its title (with a dot while it is new), its text, then its date and where a tap leads.
function _inbRowHtml(m, i) {
  m = m || {};
  const where = _inbWhere(m.url);
  const day = m.at ? _ksaYmd(m.at) : '', dd = /^\d{4}-\d\d-\d\d$/.test(day) ? (_dayWord(day) || shortDate(day)) : '', date = m.dv ? _commaJoin([dd, _tkHm(m.at)]) : dd;
  const to = where === 'claim' ? _iT('claim') : where ? t(INB_TO[where]) : '';
  const cls = `inb-row${m.unread ? ' inb-unread' : ''}`;
  const inner = `<span class="inb-ic">${_cuIc(INB_IC[m.kind] || 'bell', 20)}</span>
    <span class="inb-main"><strong class="inb-t"><bdi>${esc(m.title || '')}</bdi>${m.unread ? `<span class="inb-new"><span class="sr-only">${esc(_iT('isNew'))}</span></span>` : ''}</strong>
      ${m.body ? `<span class="inb-b"><bdi>${esc(m.body)}</bdi></span>` : ''}
      <span class="inb-m">${date ? `<bdi>${esc(date)}</bdi>` : ''}${date && to ? ' · ' : ''}${esc(to)}${where === 'vol' ? `<span class="sr-only"> ${esc(t('opensNewTab'))}</span>` : ''}</span></span>
    ${where ? _cuIc('go', 16, 1) : m.dv ? `<button type="button" class="btn-sm btn-secondary inb-no" data-on-click="${_on('_inbNotMe', m.dv)}">${esc(_iT('notMe'))}</button>` : ''}`;
  if (where === 'vol') return `<li><a class="${cls}" href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${inner}</a></li>`;
  return where ? `<li><button type="button" class="${cls}" data-on-click="${_on('_inbGo', i)}">${inner}</button></li>` : `<li><div class="${cls}">${inner}</div></li>`;
}
function _inbGo(i) { const h = _inbMine(), m = h && h.rows && h.rows[i]; if (m) _inbNav(m.url); }

window._inbRender = _inbRender;

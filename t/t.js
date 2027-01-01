// One rider's own ticket, opened by a link their booker sent (/t/#<code>; 2026-12-27, migration 20261227170000). A page of its
// own, not the app: no account, no library but the QR one. It never puts the code in an address a server sees, a log, a
// title or a report: the code sits after the # (which browsers do not send), goes to the database in the body of one POST
// (ticket_open), and what the page keeps for a venue with no signal is locked with a key made from the code itself, so the
// copy is unreadable without the link. SUPABASE_URL and SUPABASE_KEY are stamped by scripts/build-html.mjs from
// app.src.html, as in display.js; never edit them by hand.
(function () {
  'use strict';
const SUPABASE_URL = 'https://qpffkzmsfyilicwcsszz.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFwZmZrem1zZnlpbGljd2Nzc3p6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAyNDQwODAsImV4cCI6MjEwNTgyMDA4MH0.K6qZpK0oR4MXIaFk4DRJGy-H_m6BYnJ-S31swTiHMhQ';

  var LANGS = [['en', 'English', 'en-GB'], ['ar', 'العربية', 'ar'], ['fr', 'Français', 'fr-FR'], ['es', 'Español', 'es-ES'], ['pt', 'Português', 'pt-BR'],
    ['ur', 'اردو', 'ur-PK'], ['hi', 'हिन्दी', 'hi-IN'], ['tl', 'Tagalog', 'fil-PH'], ['ne', 'नेपाली', 'ne-NP'], ['bn', 'বাংলা', 'bn-BD'], ['ms', 'Bahasa Melayu', 'ms-MY'],
    ['de', 'Deutsch', 'de-DE'], ['id', 'Bahasa Indonesia', 'id-ID'], ['ja', '日本語', 'ja-JP'], ['ru', 'Русский', 'ru-RU'], ['zh', '简体中文', 'zh-CN']];
  // The last five are read by few, so their words are a file of their own (words-more.js), asked for when one of them is chosen.
  var MORE = document.querySelector('script[data-more]').getAttribute('data-more'), more = 0;
  // The app's own words for a kind of session, and which kinds name two moments (KIND_TRAITS, _gathersTime in app.src.html).
  var KIND = { petromin: 'evPetroName', swim: 'evSwimName', workshop: 'evWorkshopName', snd96: 'evSnd96Name', event: 'evEventName', runher: 'evRunHerName', vlap: 'evVlapName', defe5k: 'evDefeName',
    rm10k: 'evBuName', yoga: 'evYogaName', farm: 'evFarmName', paint: 'evPaintName', wed: 'evWedName', fri: 'evFriName', ktri: 'evKtriName', t100r: 'evT1Name', testride: 'evTestName', saturday: 'evSatName', jcc: 'landJccCardTitle' };
  var TWO = { saturday: 1, wed: 1, fri: 1, snd96: 1, runher: 1, rm10k: 1, farm: ['fhArrive', 'fhDinner'], vlap: ['vlDoorsShort', 'vlHeatShort'] };
  var LOC = { runher: 'JYC', vlap: 'JCC', defe5k: 'JCC', rm10k: 'Jeddah Promenade', ktri: 'KAUST Urban Beach', t100r: 'Jeddah', jcc: 'JCC' };
  var VENUE = { JCC: 'evJccName', JYC: 'venueJyc', 'Jeddah Promenade': 'venueProm' }, JCC_LL = '21.624565,39.106812';
  var STEP = 30000, OPEN_MS = 10000;

  var $m = document.getElementById('m'), $l = document.getElementById('lang');
  var code = '', keys = null, now = { s: 'load' }, shown = '', win = -1, busy = false, again = false, timer = 0, lang = 'en';

  function esc(s) { return s == null ? '' : String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function put(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* storage off: no copy is kept */ } }

  // ── words ──
  function has(l) { return !!window.TW && Object.prototype.hasOwnProperty.call(window.TW, l); }
  function speaks(l) { return LANGS.some(function (x) { return x[0] === l; }); }
  function getMore() {
    if (more) return;
    more = 1;
    var s = document.createElement('script'); s.src = MORE;
    s.onload = function () {
      setLang(lang);
      // Kept beside the page's own files for a venue with no signal, as t/sw.js keeps those.
      if (window.caches) caches.open('mm-t-1').then(function (c) { return c.match(MORE).then(function (r) { return r || c.add(MORE); }); }).catch(function () { /* the page needs signal for them then */ });
    };
    s.onerror = function () { more = 0; s.remove(); }; // English until the next try: the signal back, or the language chosen again
    document.head.appendChild(s);
  }
  function t(k) { return (window.TW && ((window.TW[lang] || {})[k] || window.TW.en[k])) || ''; }
  function pickLang() {
    var c = [get('mm_tl'), get('cq_lang_pick') === '1' || get('cq_lang') !== 'en' ? get('cq_lang') : ''].concat(navigator.languages || [navigator.language || '']);
    for (var i = 0; i < c.length; i++) { var x = String(c[i] || '').toLowerCase().split('-')[0]; if (x === 'fil') x = 'tl'; if (speaks(x)) return x; }
    return 'en';
  }
  function loc() {
    var l = LANGS.filter(function (x) { return x[0] === lang; })[0][2];
    return (Intl.DateTimeFormat.supportedLocalesOf([l]).length ? l : 'en-GB') + '-u-ca-gregory-nu-latn';
  }
  function setLang(l) {
    lang = l; if (!has(l)) getMore();
    var d = document.documentElement; d.lang = l; d.dir = l === 'ar' || l === 'ur' ? 'rtl' : 'ltr';
    $l.value = l; $l.setAttribute('aria-label', t('settingsLanguage'));
    document.title = t('ttl') + ' · MicroMobility'; // never whose
    shown = ''; paint();
  }
  // A clock time as the app writes it (fmt12h); an Arabic or Urdu mark takes its own direction, any other reads left to right.
  // A language that writes the day in 24 hours reads 21:00 (the app's _hcOf); English keeps 9 PM.
  var H24 = /^(fr|es|pt|ne|de|id|ja|ru|zh)$/;
  function hm(s) {
    var x = String(s || '').replace(/(\d{1,2}):(\d{2})/g, function (y, h, m) {
      h = Number(h);
      if (H24.test(lang)) try { return new Intl.DateTimeFormat(loc(), { hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }).format(Date.UTC(2000, 0, 1, h, Number(m))); } catch (e) { return y; }
      var u = lang === 'ur' ? (h < 4 || h >= 20 ? 'رات' : h < 12 ? 'صبح' : h < 16 ? 'دوپہر' : h < 18 ? 'سہ پہر' : 'شام') : lang === 'ar' ? (h >= 12 ? 'م' : 'ص') : (h >= 12 ? 'PM' : 'AM');
      return (h % 12 || 12) + (m === '00' ? '' : ':' + m) + (lang === 'ar' ? '\u00a0' : ' ') + u;
    });
    return '<bdi' + (/[\u0600-\u06ff]/.test(x) ? '' : ' dir="ltr"') + '>' + esc(x) + '</bdi>';
  }
  // The zone is said on a phone whose clock is not Riyadh's on that day (the app's sessionTimeZ).
  function when(d) {
    var at = new Date(String(d.date || '').slice(0, 10) + 'T12:00:00+03:00'), x = hours(d);
    return /\d/.test(x) && (isNaN(at) ? new Date() : at).getTimezoneOffset() !== -180 ? fill('tzRiyadh', x) : x;
  }
  function hours(d) {
    var k = TWO[d.kind], p = String(d.time || '').split('-').map(function (x) { return x.trim(); });
    if (k && p.length === 2) return esc(t(k === 1 ? 'commGatherShort' : k[0])) + ' ' + hm(p[0]) + ' · ' + esc(t(k === 1 ? 'commStartShort' : k[1])) + ' ' + hm(p[1]);
    return hm(d.time);
  }
  function day(d) {
    var x = new Date(d.date + 'T12:00:00+03:00'); if (isNaN(x)) return '';
    var s = new Intl.DateTimeFormat(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Riyadh' }).format(x);
    return lang === 'ar' ? s.replace(/^(\S+)، /, '$1 ') : s; // Arabic: no comma after the weekday, as the app writes a day (_fmtD)
  }
  function fill(k, h) { return esc(t(k)).replace('{0}', function () { return h; }); }

  // ── where (the app's _venueName and _dirBtnHtml) ──
  function where(d) {
    var l = String(d.loc || LOC[d.kind] || '').trim(), n = String((lang === 'ar' && d.place_ar) || d.place || '').trim();
    if (d.held) return { n: t('meetPointLbl'), u: '' };
    var u = /^https:\/\/[^\s"<>`]+$/i.test(d.url || '') ? d.url : '', ll = /^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/.test(d.ll || '') ? d.ll : '';
    if (!n) n = u || ll ? (l && !TWO[d.kind] ? '' : t('meetPointLbl')) : '';
    if (!n) n = l ? (Object.prototype.hasOwnProperty.call(VENUE, l) ? t(VENUE[l]) : l) : t(d.kind === 'jcc' || !KIND[d.kind] ? 'evJccName' : 'meetPointLbl');
    if (!u || ll) {
      var q = ll || (l === 'JCC' ? JCC_LL : l ? (Object.prototype.hasOwnProperty.call(VENUE, l) ? window.TW.en[VENUE[l]] + ', Jeddah' : l) : '');
      u = q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : '';
    }
    return { n: n, u: u };
  }

  // ── what the page shows ──
  var PIN = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
  function clock() { return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Riyadh' }).format(new Date()); }
  function msg(h, p, btn) { return '<section class="card say"><h1>' + esc(h) + '</h1>' + (p ? '<p>' + esc(p) + '</p>' : '') + (btn || '') + '</section>'; }
  function html() {
    var d = now.d, s = now.s;
    if (s === 'load') return '<p class="load" role="status">' + esc(t('loadingLabel')) + '</p>';
    if (s === 'gone') return msg(t('gone'), t('goneSub'));
    if (s === 'busy') return msg(t('busy'));
    if (s === 'net') return msg(t(lost ? 'errNoInternet' : 'errConnection'), '', '<button type="button" class="btn go" id="again">' + esc(t('retryBtn')) + '</button>');
    if (d.state === 'after') return '<section class="card say"><h1><bdi>' + esc(d.first) + '</bdi></h1><p>' + esc(t('over')) + '</p><a class="btn go" id="mk" href="/signup">' + esc(t('mkAcc')) + '</a></section>';
    var own = d.kind !== 'jcc' && ((lang === 'ar' && d.title_ar) || d.title), w = d.state === 'off' ? null : where(d), tk = d.state === 'ticket';
    var h = '<section class="card"><h1><bdi>' + esc(d.first) + '</bdi></h1><p class="ride"><bdi>' + esc(own || t(KIND[d.kind] || 'evEventName')) + '</bdi></p>'
      + '<p class="day">' + esc(day(d)) + '</p><p class="hrs">' + when(d) + '</p>';
    if (d.state === 'off') return h + '<p class="st off" role="status">' + esc(t('newsOff')) + '</p></section>';
    if (d.state === 'wait') h += '<p class="st" role="status">' + esc(t('commCuePending')) + '</p>';
    if (tk) {
      if (d.wl) h += '<p class="st" role="status">' + esc(t('wlOnList')) + '</p>';
      else if (d.in) h += '<p class="st in" role="status">' + esc(t('tkStIn')) + '</p>';
      h += '<div class="qr" id="qr" role="button" tabindex="0" aria-expanded="false" aria-label="' + esc(t('tkQrLbl') + ' ' + d.ref) + '"><canvas id="cv" hidden></canvas><svg class="ring" aria-hidden="true" viewBox="0 0 100 100"><path d="M8 2H92A6 6 0 0 1 98 8V92A6 6 0 0 1 92 98H8A6 6 0 0 1 2 92V8A6 6 0 0 1 8 2Z" pathLength="100"/></svg><p class="fb" id="fb" hidden>' + esc(t('qrNoSignal')) + '</p></div>'
        + '<p class="ref"><bdi dir="ltr">' + esc(d.ref) + '</bdi></p><p class="clk" role="timer" aria-live="off" aria-label="' + esc(t('tkClockNow')) + '"><i></i><bdi dir="ltr" id="clk">' + clock() + '</bdi></p>';
      if (d.num != null) h += '<p class="num"><span>' + esc(t('satNumLabel')) + '</span> <b><bdi dir="ltr">#' + esc(d.num) + '</bdi></b></p>';
    }
    h += '<div class="at"><p><bdi>' + esc(w.n) + '</bdi></p>' + (w.u ? '<a class="btn" target="_blank" rel="noopener noreferrer" href="' + esc(w.u) + '" aria-label="' + esc(t('ticketDirections') + t('opensNewTab')) + '">' + PIN + '<span>' + esc(t('ticketDirections')) + '</span></a>' : '') + '</div>';
    if (tk && d.collect) h += '<p class="col">' + fill(d.wl ? 'wlCollectAt' : 'ticketCollectAt', hm(d.collect)) + '</p>';
    h += '</section>';
    if (now.at) h += '<p class="old" role="status">' + (now.busy ? esc(t('busy')) : fill('old', hm(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Riyadh' }).format(new Date(now.at))))) + '</p>';
    return h;
  }
  function paint() {
    if (now.d && now.d.over && Date.now() >= now.d.over && now.d.state !== 'after') { now = { s: 'ok', d: { state: 'after', first: now.d.first } }; drop(); }
    var h = html().replace(/(id="clk">)[^<]*/, '$1'); // the clock moves by itself
    if (h !== shown) { var b = isBig(); shown = h; win = -1; $m.innerHTML = html(); if (b) big(true); }
    tick();
  }
  // The code tapped fills the screen, and a tap or Escape puts it away (the app's _qrFull, 2027-01-01).
  function isBig() { var q = document.getElementById('qr'); return !!q && q.classList.contains('big'); }
  function big(on) {
    var q = document.getElementById('qr'); if (!q || (on && q.classList.contains('nolib'))) return;
    q.classList.toggle('big', on); q.setAttribute('aria-expanded', String(on)); win = -1; tick();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isBig()) big(false);
    else if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'qr') { e.preventDefault(); big(!isBig()); }
  });
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('#qr')) { big(!isBig()); return; }
    var b = e.target.closest ? e.target.closest('#again,#mk') : null; if (!b) return;
    if (b.id === 'again') { now = { s: 'load' }; paint(); load(); }
    // The first name goes over to Create account in this tab alone; nothing joins the two accounts.
    else try { sessionStorage.setItem('mm_tn', String(now.d && now.d.first || '').slice(0, 60)); } catch (x) { /* typed by hand then */ }
  });

  // ── the live code: the booker's own ticket makes the same one (_tcdCode in app.src.html), so the desk reads it the same way ──
  function hex(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function bytes(s) { return new TextEncoder().encode(s); }
  function live(d, w) {
    if (!/^[0-9a-f]{32}$/.test(d.key || '') || !window.crypto || !crypto.subtle) return Promise.resolve(d.ref);
    return crypto.subtle.importKey('raw', bytes(d.key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
      .then(function (k) { return crypto.subtle.sign('HMAC', k, bytes(d.id + '.' + w.toString(36))); })
      .then(function (m) { return d.ref + '.' + w.toString(36) + '.' + hex(m).slice(0, 8); });
  }
  function tick() {
    var d = now.d, c = document.getElementById('clk'); if (!c || !d) return;
    c.textContent = clock();
    if (d.over && Date.now() >= d.over) { paint(); return; }
    var w = Math.floor(Date.now() / STEP); if (w === win) return; win = w;
    live(d, w).then(function (x) {
      var cv = document.getElementById('cv'); if (now.d !== d || w !== win || !cv) return;
      var ok = false; try { ok = draw(cv, x); } catch (e) { /* no library: the reference stands in, the desk types it */ }
      cv.hidden = !ok; document.getElementById('fb').hidden = ok; document.getElementById('qr').classList.toggle('nolib', !ok);
      cv.setAttribute('data-ok', ok ? '1' : '0');
    });
  }
  // QR.paint of app.src.html: the same margins, ink and rounded corners, every module on whole device pixels.
  function draw(cv, text) {
    if (typeof window.qrcode === 'undefined') return false;
    var qr = window.qrcode(0, 'M'); qr.addData(text); qr.make();
    var n = qr.getModuleCount(), px = 232, k = Math.min(3, Math.max(1, window.devicePixelRatio || 1)) * (isBig() ? Math.max(1, Math.min(window.innerWidth, window.innerHeight, 1000) / 232) : 1), W = Math.round(px * k), cell = (px - 12) * k / (n + 8), o = 6 * k, g = cv.getContext('2d');
    if (!g) return false;
    cv.width = W; cv.height = W;
    function at(i) { return Math.round(o + (i + 4) * cell); }
    function eye(r, c) { return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7); }
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, W); g.fillStyle = '#0b2018';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c) && !eye(r, c)) g.fillRect(at(c), at(r), at(c + 1) - at(c), at(r + 1) - at(r));
    function box(r, c, span, rad, f) {
      var x = at(c), y = at(r); g.fillStyle = f; g.beginPath();
      if (g.roundRect) g.roundRect(x, y, at(c + span) - x, at(r + span) - y, rad * cell); else g.rect(x, y, at(c + span) - x, at(r + span) - y);
      g.fill();
    }
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (e) { box(e[0], e[1], 7, 1.8, '#0b2018'); box(e[0] + 1, e[1] + 1, 5, 1.2, '#ffffff'); box(e[0] + 2, e[1] + 2, 3, 0.8, '#0b2018'); });
    return true;
  }

  // ── the copy for a venue with no signal: AES-GCM under a key made from the code, filed under another hash of it ──
  function prep(c) {
    if (!window.crypto || !crypto.subtle) return Promise.resolve(null);
    return Promise.all([crypto.subtle.digest('SHA-256', bytes('mm-t-id:' + c)), crypto.subtle.digest('SHA-256', bytes('mm-t-key:' + c))]).then(function (h) {
      return crypto.subtle.importKey('raw', h[1], 'AES-GCM', false, ['encrypt', 'decrypt']).then(function (k) { return { n: 'mm_t_' + hex(h[0]).slice(0, 24), k: k }; });
    }).catch(function () { return null; });
  }
  function b64(b) { return btoa(String.fromCharCode.apply(null, new Uint8Array(b))); }
  function unb64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function keep(d) {
    if (!keys) return;
    var K = keys, iv = crypto.getRandomValues(new Uint8Array(12));
    crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, K.k, bytes(JSON.stringify({ d: d, at: Date.now() })))
      .then(function (x) { if (keys === K && now.d === d) put(K.n, (d.over || Date.now() + 864e5) + '.' + b64(iv) + '.' + b64(x)); }).catch(function () {});
  }
  function kept() {
    var p = keys ? get(keys.n).split('.') : []; if (p.length !== 3) return Promise.resolve(null);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p[1]) }, keys.k, unb64(p[2])).then(function (x) { return JSON.parse(new TextDecoder().decode(x)); }).catch(function () { return null; });
  }
  function drop() { if (keys) put(keys.n, ''); }
  function sweep() { try { Object.keys(localStorage).forEach(function (k) { if (/^mm_t_[0-9a-f]{24}$/.test(k) && !(parseInt(localStorage.getItem(k), 10) > Date.now())) localStorage.removeItem(k); }); } catch (e) { /* storage off */ } }

  // ── reading ──
  function ask(c) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, OPEN_MS);
    return fetch(SUPABASE_URL + '/rest/v1/rpc/ticket_open', {
      method: 'POST', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl ? ctl.signal : undefined,
      headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: c })
    }).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); }).then(function (d) { clearTimeout(to); if (!d || typeof d.ok !== 'boolean') throw new Error('shape'); return d; },
      function (e) { clearTimeout(to); throw e; });
  }
  var lost = false; // the request never left this phone, or the phone says it is offline: said as "No connection", else it is ours
  function load() {
    if (now.s === 'gone') return;
    if (busy) { again = true; return; }
    busy = true; clearTimeout(timer);
    var c = code, K = keys;
    ask(c).then(function (d) {
      if (c !== code) return;
      if (d.ok) { now = { s: 'ok', d: d }; if (d.state === 'after') drop(); else keep(d); }
      else if (d.error === 'gone') { drop(); now = { s: 'gone' }; }
      else return fall('busy');
    }).catch(function (e) { lost = navigator.onLine === false || !!(e && e.name === 'TypeError'); return c === code ? fall('net') : null; }).then(function () {
      busy = false; if (c === code) paint();
      if (again || K !== keys) { again = false; load(); return; }
      next();
    });
  }
  // No answer: the ticket on screen stays, else the copy; either says since when.
  function fall(s) {
    if (now.d) { if (now.d.state !== 'after') now = { s: 'ok', d: now.d, at: now.at || seen, busy: s === 'busy' }; return null; }
    return kept().then(function (x) { now = x && x.d && !(x.d.over && Date.now() >= x.d.over) ? { s: 'ok', d: x.d, at: x.at, busy: s === 'busy' } : { s: s }; });
  }
  var seen = 0;
  function next() {
    if (now.s === 'ok' && !now.at) seen = Date.now();
    clearTimeout(timer); if (document.hidden || now.s === 'gone' || (now.d && now.d.state === 'after')) return;
    var today = now.d && now.d.over && now.d.over - Date.now() < 864e5;
    timer = setTimeout(load, now.s === 'busy' || now.busy ? 6e5 : today || now.at || now.s === 'net' ? STEP : 3e5);
  }
  function open() {
    code = location.hash.slice(1); keys = null; clearTimeout(timer);
    if (!/^[0-9a-f]{48}$/.test(code)) { code = ''; now = { s: 'gone' }; paint(); return; } // not one of ours: nothing is asked
    now = { s: 'load' }; paint();
    var c = code; prep(c).then(function (k) { if (c !== code) return; keys = k; load(); });
  }

  LANGS.forEach(function (l) { var o = document.createElement('option'); o.value = l[0]; o.textContent = l[1]; $l.appendChild(o); });
  $l.addEventListener('change', function () { put('mm_tl', $l.value); setLang($l.value); });
  setLang(pickLang()); sweep(); open();
  addEventListener('hashchange', open);
  addEventListener('online', function () { if (!has(lang)) getMore(); if (code) load(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && code) { paint(); load(); } });
  setInterval(function () { if (!document.hidden) tick(); }, 1000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/t/sw.js').catch(function () { /* the page needs signal then */ });
})();

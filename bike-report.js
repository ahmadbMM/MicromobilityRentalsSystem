// A problem with the bike (new features build F15, 2026-11-13; a swap during the ride, the owner's pick 27 of 2026-12-25).
// The ticket of a rider who is checked in on one of our bikes carries one button (_tkProblemHtml in app.src.html); this file is
// its pop-up: whose bike it is when the account has several riders in, a short list of faults as real radios, an optional
// short note, and Send. bike_report takes it (migrations 20261114081500 and 20261227160000): a report for the Workshop
// with the bike's type and size and, while the night is on, a request for another bike the crew sees until Handed. The ticket
// then says where to bring the bike (_brpAsks); a tap on that, or a second report within ten minutes, opens the same request.
// What the server did not take is never said to be sent: the pop-up says so and offers Call us.
// A file of its own, fetched as the ticket draws the button (_brpLoad), with its own words in all eleven languages.
// Hand-written, not generated; the build stamps its address (BRP_V).
/* global S, sb, esc, _on, _EV, _EL, getSession, getQueue */
const BRP_LANGS = ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh'];
// The faults, as the database names them (bike_reports.fault).
const BRP_FAULTS = ['brakes', 'gears', 'tyre', 'chain', 'saddle', 'lights', 'small', 'big', 'other'];
const BRP_SIZE = ['small', 'big']; // asked only where a swap can be (a booking read with bike_problem)
const BRP_T = {
  bike: ['Bike', 'الدراجة', 'Vélo', 'Bici', 'Bicicleta', 'سائیکل', 'साइकिल', 'Bike', 'साइकल', 'সাইকেল', 'Basikal'],
  brakes: ['Brakes', 'المكابح', 'Freins', 'Frenos', 'Travões', 'بریک', 'ब्रेक', 'Preno', 'ब्रेक', 'ব্রেক', 'Brek'],
  gears: ['Gears', 'ناقل السرعات', 'Vitesses', 'Cambios', 'Mudanças', 'گیئر', 'गियर', 'Gear', 'गियर', 'গিয়ার', 'Gear'],
  tyre: ['Tyre', 'الإطار', 'Pneu', 'Neumático', 'Pneu', 'ٹائر', 'टायर', 'Gulong', 'टायर', 'টায়ার', 'Tayar'],
  chain: ['Chain', 'السلسلة', 'Chaîne', 'Cadena', 'Corrente', 'چین', 'चेन', 'Kadena', 'चेन', 'চেইন', 'Rantai'],
  saddle: ['Saddle', 'المقعد', 'Selle', 'Sillín', 'Selim', 'سیٹ', 'सीट', 'Upuan', 'सिट', 'সিট', 'Pelana'],
  lights: ['Lights', 'الأضواء', 'Éclairage', 'Luces', 'Luzes', 'لائٹس', 'लाइट', 'Ilaw', 'बत्ती', 'লাইট', 'Lampu'],
  other: ['Other', 'أخرى', 'Autre', 'Otro', 'Outro', 'دیگر', 'अन्य', 'Iba pa', 'अन्य', 'অন্যান্য', 'Lain-lain'],
  small: ['Too small', 'صغيرة جداً', 'Trop petit', 'Demasiado pequeña', 'Pequena demais', 'بہت چھوٹی', 'बहुत छोटी', 'Masyadong maliit', 'धेरै सानो', 'খুব ছোট', 'Terlalu kecil'],
  big: ['Too big', 'كبيرة جداً', 'Trop grand', 'Demasiado grande', 'Grande demais', 'بہت بڑی', 'बहुत बड़ी', 'Masyadong malaki', 'धेरै ठूलो', 'খুব বড়', 'Terlalu besar'],
  whose: ['Whose bike?', 'دراجة مَن؟', 'Le vélo de qui ?', '¿De quién es la bici?', 'De quem é a bicicleta?', 'کس کی سائیکل؟', 'किसकी साइकिल?', 'Kaninong bike?', 'कसको साइकल?', 'কার সাইকেল?', 'Basikal siapa?'],
  who: ['Choose whose bike it is.', 'يُرجى تحديد الدراجة.', 'Indiquez à qui est le vélo.', 'Elige de quién es la bici.', 'Escolha de quem é a bicicleta.', 'بتائیں سائیکل کس کی ہے۔', 'चुनें कि साइकिल किसकी है।', 'Piliin kung kaninong bike.', 'साइकल कसको हो छान्नुहोस्।', 'সাইকেলটি কার, বেছে নিন।', 'Pilih basikal siapa.'],
  hm: ['Bring it to the Hybrid/Mountain area', 'يُرجى إحضارها إلى منطقة الهجين/الجبلي', 'Apportez-le à la zone hybride/VTT', 'Llévala a la zona híbrida/montaña', 'Leve-a à zona híbrida/montanha', 'اسے ہائبرڈ/ماؤنٹین ایریا میں لائیں', 'इसे हाइब्रिड/माउंटेन क्षेत्र में लाएँ', 'Dalhin ito sa lugar ng hybrid/mountain', 'यसलाई हाइब्रिड/माउन्टेन क्षेत्रमा ल्याउनुहोस्', 'এটি হাইব্রিড/মাউন্টেন এলাকায় আনুন', 'Bawa ke kawasan hibrid/gunung'],
  road: ['Bring it to the Road area', 'يُرجى إحضارها إلى منطقة دراجات الطريق', 'Apportez-le à la zone route', 'Llévala a la zona de carretera', 'Leve-a à zona de estrada', 'اسے روڈ ایریا میں لائیں', 'इसे रोड क्षेत्र में लाएँ', 'Dalhin ito sa lugar ng road', 'यसलाई रोड क्षेत्रमा ल्याउनुहोस्', 'এটি রোড এলাকায় আনুন', 'Bawa ke kawasan jalan raya'],
  any: ['Bring it to bike collection', 'يُرجى إحضارها إلى منطقة استلام الدراجات', 'Apportez-le au retrait des vélos', 'Llévala a la recogida de bicis', 'Leve-a à recolha de bicicletas', 'اسے سائیکل لینے کی جگہ لائیں', 'इसे साइकिल लेने की जगह लाएँ', 'Dalhin ito sa kuhanan ng bike', 'यसलाई साइकल लिने ठाउँमा ल्याउनुहोस्', 'এটি সাইকেল নেওয়ার জায়গায় আনুন', 'Bawa ke tempat ambil basikal'],
  see: ['We will see what is free', 'سنرى المتاح من الدراجات', 'Nous verrons ce qui est libre', 'Veremos qué hay libre', 'Veremos o que está livre', 'ہم دیکھیں گے کیا دستیاب ہے', 'हम देखेंगे क्या उपलब्ध है', 'Titingnan namin kung may bakante', 'के खाली छ, हामी हेर्छौं', 'কী খালি আছে, আমরা দেখব', 'Kami akan lihat yang ada'],
  nosig: ['There is no signal, so nothing was sent.', 'لا توجد شبكة، لم يُرسل شيء.', 'Pas de réseau : rien n’a été envoyé.', 'No hay señal: no se envió nada.', 'Sem rede: nada foi enviado.', 'سگنل نہیں ہے، کچھ نہیں بھیجا گیا۔', 'सिग्नल नहीं है, कुछ नहीं भेजा गया।', 'Walang signal, kaya walang naipadala.', 'सिग्नल छैन, केही पठाइएन।', 'সিগন্যাল নেই, কিছু পাঠানো হয়নি।', 'Tiada isyarat, jadi tiada apa dihantar.'],
  note: ['Note (optional)', 'ملاحظة (اختياري)', 'Note (facultatif)', 'Nota (opcional)', 'Nota (opcional)', 'نوٹ (اختیاری)', 'नोट (वैकल्पिक)', 'Tala (opsyonal)', 'टिप्पणी (ऐच्छिक)', 'নোট (ঐচ্ছিক)', 'Nota (pilihan)'],
  send: ['Send report', 'إرسال البلاغ', 'Envoyer le signalement', 'Enviar aviso', 'Enviar aviso', 'اطلاع بھیجیں', 'रिपोर्ट भेजें', 'Ipadala ang report', 'रिपोर्ट पठाउनुहोस्', 'রিপোর্ট পাঠান', 'Hantar laporan'],
  close: ['Close', 'إغلاق', 'Fermer', 'Cerrar', 'Fechar', 'بند کریں', 'बंद करें', 'Isara', 'बन्द गर्नुहोस्', 'বন্ধ করুন', 'Tutup'],
  pick: ['Choose what is wrong.', 'يُرجى اختيار نوع المشكلة.', 'Choisissez le problème.', 'Elige el problema.', 'Escolha o problema.', 'خرابی منتخب کریں۔', 'समस्या चुनें।', 'Piliin ang problema.', 'समस्या छान्नुहोस्।', 'সমস্যাটি বেছে নিন।', 'Pilih bahagian yang bermasalah.'],
  err: ['We could not send it. Please try again.', 'تعذّر الإرسال. يُرجى المحاولة مرة أخرى.', 'Envoi impossible. Veuillez réessayer.', 'No se pudo enviar. Inténtalo de nuevo.', 'Não foi possível enviar. Tente novamente.', 'بھیجا نہیں جا سکا۔ دوبارہ کوشش کریں۔', 'भेजा नहीं जा सका। फिर कोशिश करें।', 'Hindi naipadala. Pakisubukang muli.', 'पठाउन सकिएन। फेरि प्रयास गर्नुहोस्।', 'পাঠানো যায়নি। আবার চেষ্টা করুন।', 'Kami tidak dapat menghantarnya. Sila cuba lagi.'],
};
function _brpT(k) {
  const r = BRP_T[k] || [], i = BRP_LANGS.indexOf(S.lang);
  return r[i < 0 ? 0 : i] || r[0] || '';
}
// The pop-up's host, made on first use (a [data-host], as every dialog of the page is drawn into one).
function _brpHost() {
  let m = document.getElementById('brp-modal');
  if (!m) { m = document.createElement('div'); m.id = 'brp-modal'; m.setAttribute('data-host', ''); document.body.appendChild(m); }
  return m;
}
function _brpClose() {
  const m = document.getElementById('brp-modal');
  if (m) { m.style.display = 'none'; m.innerHTML = ''; }
  S._brp = null;
}
function _brpBack(event, el) { if (event.target === el) _brpClose(); }
function _brpErr(msg, call) {
  const el = document.getElementById('brp-err'), c = document.getElementById('brp-callw');
  if (el) el.textContent = msg || '';
  if (c && call) c.hidden = false;
}
function _brpBike(i) { if (S._brp) { S._brp.i = +i; _brpErr(''); } }
function _brpFault(k) { if (S._brp) { S._brp.fault = k; _brpErr(''); } }
function _brpBox(inner) {
  const m = _brpHost();
  m.style.display = 'flex';
  m.innerHTML = `<div class="modal-backdrop" data-on-click="${_on('_brpBack', _EV, _EL)}">
    <div class="modal-box brp-box" role="dialog" aria-modal="true" aria-labelledby="brp-title">${inner}</div>
  </div>`;
}
// ── The request, on the ticket and opened ──
// The area by the type the rider is on; a Kids bike's is where staff sent the booking (as _coSwapArea reads it).
function _brpArea(e) {
  const ty = (e.bikeProblem || {}).type;
  return ['Road', 'Road Carbon', 'Gravel'].includes(ty) ? 'road' : ['Hybrid', 'Mountain'].includes(ty) ? 'hm' : ['road', 'hm'].includes(e.collectArea) ? e.collectArea : 'any';
}
// One line per open request: where to bring the bike; with several riders in, whose it is.
function _brpAsks(rows, several) {
  const ic = window._brpDeps.ic;
  _brpWatch();
  return rows.map((e) => `<button type="button" class="brp-ask" data-on-click="${_on('_brpAskOpen', e.id)}">${ic('pin', 20)}<span class="brp-ask-t">${several ? `<small><bdi>${esc(e.name || '')}</bdi></small>` : ''}<b>${_brpT(_brpArea(e))}</b><small>${_brpT('see')}</small></span>${ic('go', 16, 1)}</button>`).join('');
}
function _brpAskOpen(id) {
  const dep = window._brpDeps || {}, e = getQueue().find((x) => x.id === id);
  if (!e || !dep.on || !dep.on(e, dep.sess(e.sessionId))) { if (dep.paint) dep.paint(); return; }
  const p = e.bikeProblem, party = getQueue().filter((x) => x.customerId === e.customerId && x.sessionId === e.sessionId && x.status === 'active').length > 1;
  S._brp = null;
  _brpBox(`<div class="modal-title" id="brp-title">${esc(dep.label())}</div>
      <div class="brp-sent">${party ? `<div><bdi>${esc(e.name || '')}</bdi></div>` : ''}<div>${dep.type(p.type)} · ${_brpT(BRP_FAULTS.includes(p.fault) ? p.fault : 'other')}</div><b>${_brpT(_brpArea(e))}</b><div>${_brpT('see')}</div></div>
      <div class="brp-acts">${dep.call()}<button type="button" class="btn-secondary brp-close" data-on-click="${_on('_brpClose')}">${_brpT('close')}</button></div>`);
}
// While a ticket shows a request it is read again every 30 seconds, so Handed reaches it: a booking's change is no live event
// on a rider's page. It ends with the line.
let _brpWatchT = 0;
function _brpWatch() {
  if (_brpWatchT) return;
  _brpWatchT = setInterval(async () => {
    const dep = window._brpDeps || {};
    if (!document.querySelector('.brp-ask')) { clearInterval(_brpWatchT); _brpWatchT = 0; return; }
    if (document.hidden || S._brp || (dep.offline && dep.offline())) return;
    try { if (await dep.light() === false) return; } catch (_) { return; }
    if (document.querySelector('.brp-ask') && !S._brp) dep.paint();
  }, 30000);
}
// ── The form ──
// Opens for the booking a ticket's button names: every rider of the account who may ask on that session now, as the ticket
// reads them (dep.rows is the ticket's own rule).
// tag ({id, n}, 2026-12-30): the bike whose own tag the rider opened (the page's link reader), named on a line of its own. When a booking
// here keeps that bike it is chosen already. When none does, it is the bike of every rider, also of one whose booking keeps another
// number: a swap leaves the first bike's number on the booking.
function _brpShow(id, tag) {
  const dep = window._brpDeps || {}, c = S.loggedIn || getSession();
  if (!c || !c.session_token || !dep.rows) return;
  const e0 = getQueue().find((e) => e.id === id);
  if (!e0) return;
  const s = dep.sess(e0.sessionId), rows = dep.rows(s, getQueue().filter((e) => e.customerId === c.id && e.sessionId === e0.sessionId));
  const opts = [], has = !!tag && rows.some((e) => dep.bikes(e).some((b) => b.id === tag.id));
  rows.forEach((e) => {
    const L = dep.bikes(e);
    if (L.length && (!tag || has)) L.forEach((b) => opts.push({ id: e.id, bike: b.id, name: b.name || '', who: e.name || '' }));
    else opts.push({ id: e.id, bike: tag ? tag.id : null, tag: !!tag, name: '', ty: dep.type(e.typePreference || 'Any'), who: e.name || '' });
  });
  if (!opts.length) { if (dep.on(e0, s)) _brpAskOpen(id); else if (dep.paint) dep.paint(); return; }
  const several = new Set(opts.map((o) => o.id)).size > 1, swap = rows.some((e) => e.bikeProblem !== undefined);
  const own = tag ? opts.findIndex((o) => !o.tag && o.bike === tag.id) : -1, named = !!tag && (own >= 0 || opts.some((o) => o.tag));
  S._brp = { opts, i: own >= 0 ? own : several && swap ? -1 : 0, fault: '', busy: false };
  const pill = (name, v, label, fn, on) => `<label class="brp-opt"><input type="radio" name="${name}" value="${esc(v)}"${on ? ' checked' : ''} data-on-change="${_on(fn, v)}"><span>${label}</span></label>`;
  const off = !!(dep.offline && dep.offline());
  _brpBox(`<div class="modal-title" id="brp-title">${esc(dep.label ? dep.label() : '')}</div>
      ${named ? `<div class="brp-tag">${dep.ic('bike', 18)}<span>${_brpT('bike')} <bdi>${esc(tag.n)}</bdi></span></div>` : ''}
      ${opts.length > 1 ? `<div class="brp-lbl brp-lbl-top" id="brp-bike-lbl">${_brpT(several ? 'whose' : 'bike')}</div>
      <div class="brp-opts brp-bikes" role="radiogroup" aria-labelledby="brp-bike-lbl">${opts.map((o, i) => pill('brp-bike', i, several ? `<bdi>${esc(o.who)}</bdi> · <bdi>${o.name ? esc(o.name) : o.ty}</bdi>` : `<bdi>${esc(o.name)}</bdi>`, '_brpBike', i === S._brp.i)).join('')}</div>` : ''}
      <div class="brp-opts" role="radiogroup" aria-labelledby="brp-title">${BRP_FAULTS.filter((k) => swap || !BRP_SIZE.includes(k)).map((k) => pill('brp-fault', k, _brpT(k), '_brpFault', false)).join('')}</div>
      <label class="brp-lbl" for="brp-note">${_brpT('note')}</label>
      <textarea id="brp-note" dir="auto" placeholder=" " class="brp-ta" maxlength="300" rows="2"></textarea>
      <div id="brp-err" class="brp-err" role="alert"></div>
      <div class="brp-acts">
        <button type="button" class="btn-primary brp-send" data-on-click="${_on('_brpSend')}">${_brpT('send')}</button>
        <div id="brp-callw" class="brp-callw"${off ? '' : ' hidden'}>${dep.call ? dep.call() : ''}</div>
        <button type="button" class="btn-secondary brp-close" data-on-click="${_on('_brpClose')}">${_brpT('close')}</button>
      </div>`);
}
async function _brpSend() {
  const B = S._brp, dep = window._brpDeps || {}, c = S.loggedIn || getSession();
  if (!B || B.busy || !c || !c.session_token) return;
  if (B.i < 0) { _brpErr(_brpT('who')); return; }
  if (!B.fault) { _brpErr(_brpT('pick')); return; }
  const o = B.opts[B.i] || B.opts[0], ta = document.getElementById('brp-note'), btn = document.querySelector('#brp-modal .brp-send');
  const note = ta ? ta.value.trim().slice(0, 300) : '', of = (id) => getQueue().find((e) => e.id === id), swap = (of(o.id) || {}).bikeProblem !== undefined;
  if (dep.offline && dep.offline()) { _brpErr(_brpT('nosig'), true); return; }
  B.busy = true; _brpErr('');
  if (btn) btn.disabled = true;
  let r;
  const ask = (bike) => sb.rpc('bike_report', { p_id: c.id, p_token: c.session_token, p_booking: o.id, p_fault: B.fault, p_note: note || null, p_bike: bike, ...(swap ? { p_swap: true } : {}) });
  try {
    r = await ask(o.bike);
    // a database that takes only the bike a booking keeps (before 20261231164000) answers 'none' to the tag's: sent as before, without it
    if (o.tag && r && !r.error && r.data && r.data.error === 'none') r = await ask(null);
  } catch (e) { r = { error: e }; }
  B.busy = false;
  const open = S._brp === B, d = r && !r.error ? r.data : null, row = of(o.id), now = new Date().toISOString(); // open: not closed meanwhile
  if (r && r.error && dep.absent && dep.absent(r.error)) S._brpOff = true; // a database without the function: the button goes, without a word
  else if (d && d.ok === true) { if (row) { row.bikeReportAt = d.at || now; if (d.problem) row.bikeProblem = d.problem; } }
  else if (d && d.error === 'limit' && d.problem) { if (row) row.bikeProblem = d.problem; } // sent before (another phone, an answer that was lost): the same request
  else if (d && d.error === 'limit' && !swap) { if (row) row.bikeReportAt = now; } // refused quietly: the same chip as after a report taken
  else if (d && (d.error === 'none' || d.error === 'closed')) {
    // the bike left the booking, or the time to report is over: what the server knows wins
    if (open) _brpClose();
    try { if (dep.reload) await dep.reload(); } catch (_) {}
    if (dep.paint) dep.paint();
    return;
  } else {
    if (!open) return;
    if (btn) btn.disabled = false;
    _brpErr(_brpT(dep.offline && dep.offline() ? 'nosig' : 'err'), true);
    return;
  }
  if (open) _brpClose();
  if (dep.paint) dep.paint();
}
window._brpShow = _brpShow;
window._brpAsks = _brpAsks;

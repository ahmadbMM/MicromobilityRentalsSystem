// Staff: a race's whole results and the accounts they belong to (People > Results > Results and links; the user,
// 2026-12-06: "add a way to link each account with he's/she's ranking and record from the list add me the ability as
// staff to do that ... give me high customizability and ability to modify and link results, and for team results allow me
// to link the whole team to the person but only his leg/part of the race"; migration 20261207003000). Three parts:
//   - Links: riders' asks ("This is me") to approve or decline; proposals the page works out on the device (a finisher
//     and an account of the same name, with whether the account booked the race and whether its gender and age fit the
//     row), confirmed one by one or all the sure ones at once (nothing links itself); then every finisher with the
//     account(s) linked to it and Link / Unlink (an individual's row holds one account; a team's row any number, each
//     with the legs that are theirs). The badge a linked result gives is picked here.
//   - Results: every row and contest edited by hand (name, bib, contest, age group, gender, times, places, each leg),
//     rows added and removed, places worked out again from the times. Rows keep their id, so links stay.
//   - Import: a whole race from its raceresult.com page (functions/api/results-import.js reads the organiser's lists)
//     or from a spreadsheet's copy.
// A file of its own, fetched when the manager first opens; the build stamps its address (RSXM_V). What it takes from
// the page comes in window._rsxmDeps (app.src.html _rsxLinks). Its words are here, in English and Arabic.
// No style="..." in the markup (the page's policy refuses it): a run-time value goes in data-cssv.
/* global S, sb, esc, _on, _EL, _P */
const RXM_T = {
  back: ['All posts', 'كل المنشورات'], links: ['Links', 'الربط'], results: ['Results', 'النتائج'], imp: ['Import', 'استيراد'],
  view: ['See as riders do', 'عرض كما يراه العملاء'], noDb: ['Linking needs a database update that has not been applied yet.', 'الربط يحتاج تحديثاً لقاعدة البيانات لم يُطبَّق بعد.'],
  noRace: ['This post has no full results yet. Add them under Results or Import.', 'هذا المنشور لا يحتوي نتائج كاملة بعد. أضفها من النتائج أو الاستيراد.'],
  badge: ['Badge given when a result is linked', 'الشارة التي تُمنح عند ربط نتيجة'], badgeNone: ['No badge', 'بدون شارة'], badgeSaved: ['Badge saved', 'تم حفظ الشارة'],
  claims: ['Waiting for your answer', 'بانتظار ردّك'], approve: ['Approve', 'موافقة'], decline: ['Decline', 'رفض'],
  sugg: ['Suggested links', 'روابط مقترحة'], suggHelp: ['A finisher and an account with the same name. Check each one, then link it.', 'متسابق وحساب بالاسم نفسه. راجع كل اقتراح ثم اربطه.'],
  linkAll: ['Link the {0} sure ones', 'ربط الـ {0} المؤكدة'], link: ['Link', 'ربط'], skip: ['Not them', 'ليس هو'],
  rName: ['Same name', 'الاسم نفسه'], rNear: ['Similar name', 'اسم مشابه'], rBooked: ['Booked this race', 'حجز هذا السباق'], rRace: ['Same contest', 'الفئة نفسها'],
  rAge: ['Age fits', 'العمر مطابق'], rAgeNo: ['Age does not fit', 'العمر غير مطابق'], rGen: ['Gender fits', 'الجنس مطابق'], rGenNo: ['Gender differs', 'الجنس مختلف'], rTwo: ['{0} accounts share this name', '{0} حسابات بهذا الاسم'],
  all: ['All finishers', 'كل المتسابقين'], search: ['Search by name, bib or account', 'ابحث بالاسم أو رقم الصدرية أو الحساب'], allC: ['All contests', 'كل الفئات'],
  onlyUn: ['Not linked', 'غير مربوط'], onlyLn: ['Linked', 'مربوط'], everyone: ['Everyone', 'الكل'],
  unlink: ['Unlink', 'إلغاء الربط'], unlinkSure: ['Tap again to unlink', 'اضغط مرة أخرى لإلغاء الربط'], linkAcc: ['Link an account', 'ربط حساب'], addAcc: ['Add another', 'إضافة آخر'],
  pickAcc: ['Search an account by name or mobile', 'ابحث عن حساب بالاسم أو الجوال'], legs: ['Their part of the race', 'مرحلته في السباق'], legsNeed: ['Pick their part of the race first.', 'اختر مرحلته في السباق أولاً.'],
  taken: ['This result is linked to {0}. Link it to this account instead?', 'هذه النتيجة مربوطة بـ {0}. هل تريد ربطها بهذا الحساب بدلاً منه؟'], replace: ['Replace', 'استبدال'], cancel: ['Cancel', 'إلغاء'],
  linked: ['Linked {0} to {1}', 'تم ربط {0} بـ {1}'], unlinked: ['Unlinked {0} from {1}', 'تم إلغاء ربط {0} من {1}'], declined: ['Declined {0} for {1}', 'تم رفض {0} لـ {1}'], bulkDone: ['{0} linked', 'تم ربط {0}'],
  waiting: ['Waiting', 'بانتظار'], seen: ['Seen', 'شوهد'], bookedRelay: ['Booked a relay place', 'حجز مكاناً في التتابع'], noAcc: ['No account matches.', 'لا يوجد حساب مطابق.'],
  place: ['Place', 'المركز'], bib: ['Bib', 'رقم الصدرية'], name: ['Name', 'الاسم'], team: ['Team', 'الفريق'], ag: ['Age group', 'الفئة العمرية'], gender: ['Gender', 'الجنس'], time: ['Finish', 'الوقت النهائي'], contest: ['Contest', 'الفئة'],
  f: ['Women', 'سيدات'], m: ['Men', 'رجال'], gr: ['Gender place', 'المركز حسب الجنس'], ar: ['Age-group place', 'مركز الفئة العمرية'], orgId: ['Organiser’s id', 'معرّف المنظم'],
  leg: ['Leg', 'المرحلة'], legT: ['Time', 'الوقت'], legP: ['Pace or speed', 'الإيقاع أو السرعة'], legR: ['Place', 'المركز'], legA: ['Age-group place', 'مركز الفئة'], addLeg: ['Add a leg', 'إضافة مرحلة'],
  edit: ['Edit', 'تعديل'], addRow: ['Add a finisher', 'إضافة متسابق'], del: ['Delete', 'حذف'], delSure: ['Tap again to delete', 'اضغط مرة أخرى للحذف'], ok: ['Done', 'تم'],
  recalc: ['Work out places from the times', 'احسب المراكز من الأوقات'], recalced: ['Places worked out again. Save to keep them.', 'تم حساب المراكز. احفظ للإبقاء عليها.'],
  save: ['Save results', 'حفظ النتائج'], saved: ['Results saved: {0} finishers', 'تم حفظ النتائج: {0} متسابق'], savedUn: ['{0} links went with deleted rows', '{0} روابط حُذفت مع صفوفها'], unsaved: ['Unsaved changes', 'تغييرات غير محفوظة'],
  leaveSure: ['Tap again to leave without saving', 'اضغط مرة أخرى للخروج دون حفظ'], editC: ['Edit contest', 'تعديل الفئة'], addC: ['Add a contest', 'إضافة فئة'],
  cName: ['Name', 'الاسم'], cNameAr: ['Name in Arabic', 'الاسم بالعربية'], cTeam: ['Teams (a relay)', 'فرق (تتابع)'], cLink: ['Organiser’s results page', 'صفحة نتائج المنظم'], cCert: ['Certificate address ({x} for the id)', 'رابط الشهادة ({x} للمعرّف)'],
  cDist: ['Distance (for personal bests)', 'المسافة (لأفضل الأرقام)'], cLegs: ['Legs in order, commas between', 'المراحل بالترتيب، بينها فواصل'], cDelSure: ['Tap again: the contest and its {0} finishers go', 'اضغط مرة أخرى: ستُحذف الفئة ومتسابقوها الـ {0}'],
  impUrl: ['The race’s raceresult.com address', 'رابط السباق في raceresult.com'], impGo: ['Read the results', 'قراءة النتائج'], impGot: ['{0} finishers in {1} contests', '{0} متسابق في {1} فئات'],
  impUse: ['Use these results', 'استخدام هذه النتائج'], impUsed: ['Loaded. Check them under Results, then save.', 'تم التحميل. راجعها في النتائج ثم احفظ.'], impBad: ['The results could not be read from that address.', 'تعذّر قراءة النتائج من هذا الرابط.'],
  paste: ['Or paste from a spreadsheet', 'أو الصق من جدول'], pasteHelp: ['The first line names the columns: Contest, Bib, Name, Age group, Gender, Time, then one column per leg (Swim, Bike, Run ...).', 'السطر الأول أسماء الأعمدة: Contest, Bib, Name, Age group, Gender, Time ثم عمود لكل مرحلة (Swim, Bike, Run ...).'],
  pasteGo: ['Read the pasted rows', 'قراءة الصفوف الملصقة'], pasteBad: ['No rows could be read: the first line needs Name and Time columns.', 'تعذّرت قراءة الصفوف: السطر الأول يحتاج عمودي Name و Time.'],
  l_swim: ['Swim', 'السباحة'], l_bike: ['Bike', 'الدراجة'], l_run: ['Run', 'الجري'], l_t1: ['Transition 1', 'الانتقال 1'], l_t2: ['Transition 2', 'الانتقال 2'],
  takenBy: ['This result is already linked to {0}. Unlink it first.', 'هذه النتيجة مربوطة بـ {0}. ألغِ الربط أولاً.'],
  err: ['Something went wrong. Try again.', 'حدث خطأ. حاول مرة أخرى.'], n: ['{0} finishers', '{0} متسابق'], nLinked: ['{0} linked', '{0} مربوط'],
};
function _rxT(k, a, b) { const row = RXM_T[k] || [k]; let w = row[S.lang === 'ar' ? 1 : 0] || row[0]; if (a != null) w = w.replace('{0}', a); if (b != null) w = w.replace('{1}', b); return w; }
function _rxD() { return window._rsxmDeps || {}; }
function _rxIc(k, px) { const f = _rxD().ic; return f ? f(k, px || 16) : ''; }
function _rxM() { return S._rsxm; }
const RX_LEGS = ['swim', 't1', 'bike', 't2', 'run'];
const _rxS = (v, n) => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '').slice(0, n || 120);
const _rxN = (v) => { const n = typeof v === 'number' ? v : /^\d{1,5}$/.test(String(v || '').trim()) ? Number(v) : NaN; return Number.isFinite(n) && n > 0 ? Math.floor(n) : null; };
function _rxSec(t) { const p = String(t || '').trim().split(':'); if (!p[0] || p.some((x) => !/^\d{1,3}$/.test(x))) return Infinity; return p.reduce((a, x) => a * 60 + Number(x), 0); }
function _rxFold(s) { return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
function _rxKey(s) { return _rxFold(s).split(' ').sort().join(' '); }
function _rxLegName(k) { return RXM_T['l_' + k] ? _rxT('l_' + k) : k; }
function _rxCName(c) { return (S.lang === 'ar' && c.name_ar) || c.name || c.k; }
// The whole race as a working copy (plain objects, saved whole by staff_result_detail_save).
function _rxRead(d) {
  const ok = d && typeof d === 'object' && Array.isArray(d.contests) && Array.isArray(d.rows);
  const contests = (ok ? d.contests : []).filter((c) => c && _rxS(c.k, 20)).map((c) => ({ k: _rxS(c.k, 20), name: _rxS(c.name, 80), name_ar: _rxS(c.name_ar, 80), team: c.team === true,
    link: _rxS(c.link, 500), cert: _rxS(c.cert, 500), d: _rxS(c.d, 60), d_ar: _rxS(c.d_ar, 60), book: _rxS(c.book, 40), legs: (Array.isArray(c.legs) ? c.legs : []).map((x) => _rxS(x, 20).toLowerCase()).filter(Boolean) }));
  const rows = (ok ? d.rows : []).filter((r) => r && _rxS(r.n)).map((r) => {
    const legs = {}; if (r.legs && typeof r.legs === 'object') for (const k of Object.keys(r.legs)) { const L = Array.isArray(r.legs[k]) ? r.legs[k] : []; legs[_rxS(k, 20).toLowerCase()] = [_rxS(L[0], 20), _rxS(L[1], 30), _rxN(L[2]), _rxN(L[3])]; }
    return { id: _rxS(r.id, 40), x: _rxS(r.x, 40), k: _rxS(r.k, 20), b: _rxS(r.b, 12), n: _rxS(r.n), ag: _rxS(r.ag, 30), g: /^[FM]$/.test(_rxS(r.g, 1).toUpperCase()) ? _rxS(r.g, 1).toUpperCase() : '',
      r: _rxN(r.r), gr: _rxN(r.gr), ar: _rxN(r.ar), t: _rxS(r.t, 20), legs };
  });
  return { source: ok ? _rxS(d.source, 40) : '', contests, rows };
}
function _rxLegKeys(M, k) {
  const c = M.d.contests.find((x) => x.k === k), seen = new Set(c ? c.legs : []);
  for (const r of M.d.rows) if (r.k === k) for (const lk of Object.keys(r.legs)) seen.add(lk);
  const at = (x) => { const i = c ? c.legs.indexOf(x) : -1; if (i >= 0) return i; const j = RX_LEGS.indexOf(x); return 100 + (j < 0 ? RX_LEGS.length : j); };
  return [...seen].sort((a, b) => at(a) - at(b));
}
async function _rxRpc(fn, args) { try { return await sb.rpc(fn, args); } catch (e) { return { error: e }; } }

// ── Open, read ──────────────────────────────────────────────────────────────────────────────────────
async function _rsxmOpen() {
  const M = _rxM(); if (!M) return;
  M.tab = M.tab || 'links'; M.busy = true; M.err = ''; _rxDraw();
  const [g, l] = await Promise.all([_rxRpc('staff_result_get', { p_rid: M.id }), _rxRpc('staff_result_links', { p_rid: M.id })]);
  if (_rxM() !== M) return;
  M.busy = false;
  if (!g || g.error || !g.data) { M.err = _rxT('err'); _rxDraw(); return; }
  M.post = g.data; M.d = _rxRead(g.data.detail); M.badge = g.data.badge || '';
  M.linksOk = !!(l && !l.error && l.data); M.links = M.linksOk && Array.isArray(l.data.links) ? l.data.links : [];
  M.k = ''; M.q = ''; M.f = ''; M.sg = null; M.hide = new Set();
  if (!M.d.rows.length && M.tab === 'links') M.tab = 'import';
  _rxDraw(); _rxBooked(); _rxBadges();
}
async function _rxLinksLoad() {
  const M = _rxM(), l = await _rxRpc('staff_result_links', { p_rid: M.id });
  if (_rxM() !== M) return;
  if (l && !l.error && l.data) { M.links = Array.isArray(l.data.links) ? l.data.links : []; M.linksOk = true; }
  M.sg = null; _rxDraw();
}
// Who booked the post's sessions (the race a rider chose, a relay's team and legs): a proposal's best evidence.
async function _rxBooked() {
  const M = _rxM(), ids = (M.post && Array.isArray(M.post.sessions) ? M.post.sessions : []).map(String).filter(Boolean).slice(0, 20);
  M.booked = new Map(); if (!ids.length) return;
  let r; try { r = await sb.from('queue_entries').select('customer_id,status,tri_race,tri_team,tri_legs').in('session_id', ids); } catch (e) { r = { error: e }; }
  if (_rxM() !== M || !r || r.error || !Array.isArray(r.data)) return;
  for (const q of r.data) if (q && q.customer_id && !['cancelled', 'removed', 'noshow'].includes(String(q.status || ''))) M.booked.set(String(q.customer_id), q);
  M.sg = null; _rxDraw();
}
async function _rxBadges() {
  const M = _rxM(), r = await _rxRpc('badge_catalog');
  if (_rxM() !== M || !r || r.error || !Array.isArray(r.data)) return;
  M.badges = r.data.filter((b) => b && b.id && !b.retired); _rxDraw();
}

// ── Proposals: a finisher and the accounts it may be ───────────────────────────────────────────────────────
function _rxAgeFit(row, c, date) {
  const m = /(\d{1,2})\s*-\s*(\d{1,2})/.exec(row.ag) || null, p = !m && /(\d{1,2})\s*\+/.exec(row.ag);
  const bd = /^\d{4}-\d\d-\d\d/.test(String(c.birth_date || '')) ? String(c.birth_date).slice(0, 10) : '';
  if ((!m && !p) || !bd || !date) return 0;
  let age = Number(date.slice(0, 4)) - Number(bd.slice(0, 4)); if (date.slice(5) < bd.slice(5)) age--;
  const lo = Number(m ? m[1] : p[1]), hi = m ? Number(m[2]) : 200;
  return age >= lo - 1 && age <= hi + 1 ? 1 : -1; // a year's grace: organisers count the age on different days
}
function _rxGenFit(row, c) { const g = String(c.gender || '').toLowerCase(), cg = g === 'female' ? 'F' : g === 'male' ? 'M' : ''; return !row.g || !cg ? 0 : row.g === cg ? 1 : -1; }
function _rxSugg(M) {
  if (M.sg) return M.sg;
  const custs = (_rxD().custs ? _rxD().custs() : []).filter((c) => c && c.id && !c.merged_into && c.name);
  const byKey = new Map(); for (const c of custs) { const k = _rxKey(c.name); if (!k) continue; (byKey.get(k) || byKey.set(k, []).get(k)).push(c); }
  const linkedRows = new Set(M.links.filter((l) => l.status === 'linked').map((l) => l.row)), pairs = new Set(M.links.map((l) => l.row + '|' + l.customer));
  const date = M.post && M.post.date ? String(M.post.date).slice(0, 10) : '', booked = M.booked || new Map(), out = [];
  const bookedCusts = custs.filter((c) => booked.has(String(c.id)));
  for (const row of M.d.rows) {
    const c = M.d.contests.find((x) => x.k === row.k); if (!c || c.team || !row.id || linkedRows.has(row.id)) continue;
    const exact = byKey.get(_rxKey(row.n)) || [], words = _rxFold(row.n).split(' ');
    const near = bookedCusts.filter((a) => !exact.includes(a) && (() => { const w = _rxFold(a.name).split(' '); return w.length > 1 && words.length > 1 && w[0] === words[0] && w[w.length - 1] === words[words.length - 1]; })());
    for (const a of [...exact, ...near]) {
      if (pairs.has(row.id + '|' + a.id) || M.hide.has(row.id + '|' + a.id)) continue;
      const isExact = exact.includes(a), bk = booked.get(String(a.id)), race = !!(bk && c.book && bk.tri_race === c.book), age = _rxAgeFit(row, a, date), gen = _rxGenFit(row, a);
      const score = (isExact ? 3 : 1.5) + (bk ? 2 : 0) + (race ? 1 : 0) + (gen > 0 ? 0.5 : gen < 0 ? -3 : 0) + (age > 0 ? 0.5 : age < 0 ? -2 : 0) - (isExact && exact.length > 1 ? 1 : 0);
      out.push({ row, c, a, exact: isExact, twins: isExact ? exact.length : 1, bk: !!bk, race, age, gen, score, sure: isExact && exact.length === 1 && gen >= 0 && age >= 0 });
    }
  }
  out.sort((x, y) => y.score - x.score || x.row.n.localeCompare(y.row.n));
  return (M.sg = out);
}

// ── Draw ────────────────────────────────────────────────────────────────────────────────────────────
function _rsxmHtml() {
  const M = _rxM(); if (!M) return '';
  const sk = _rxD().skel;
  if (M.busy && !M.post) return sk ? sk() : '';
  if (M.err && !M.post) return `<div class="rxm-top"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_rxBack')}">${esc(_rxT('back'))}</button></div><p class="cu-acc-err" role="alert">${esc(M.err)}</p>`;
  const tab = (k) => `<button type="button" role="tab" class="rxm-tab" aria-selected="${M.tab === k}" data-on-click="${_on('_rxTab', k)}">${esc(_rxT(k === 'links' ? 'links' : k === 'edit' ? 'results' : 'imp'))}</button>`;
  const nL = M.links.filter((l) => l.status === 'linked').length;
  return `<div class="rxm-top"><button type="button" class="btn-sm btn-secondary rxm-back" data-on-click="${_on('_rxBack')}">${esc(M.sure === 'leave' ? _rxT('leaveSure') : _rxT('back'))}</button>
      ${M.d.rows.length ? `<button type="button" class="btn-sm btn-secondary rxm-view" data-on-click="${_on('_rxView')}">${esc(_rxT('view'))}</button>` : ''}</div>
    <h2 class="rxm-title"><bdi>${esc((S.lang === 'ar' && M.post.title_ar) || M.post.title || '')}</bdi></h2>
    <div class="am-meta rxm-meta">${esc(_rxT('n', M.d.rows.length))} · ${esc(_rxT('nLinked', nL))}${M.dirty ? ` · <strong class="rxm-dirty">${esc(_rxT('unsaved'))}</strong>` : ''}</div>
    <div class="rxm-tabs" role="tablist">${tab('links')}${tab('edit')}${tab('import')}</div>
    ${M.err ? `<p class="cu-acc-err" role="alert">${esc(M.err)}</p>` : ''}
    <div class="rxm-body">${M.tab === 'links' ? _rxLinksHtml(M) : M.tab === 'edit' ? _rxEditHtml(M) : _rxImpHtml(M)}</div>`;
}
function _rxDraw() {
  const h = document.getElementById('rsxm'); if (!h) return;
  const a = document.activeElement, id = a && h.contains(a) ? a.id : '', pos = id && typeof a.selectionStart === 'number' ? a.selectionStart : null;
  h.innerHTML = _rsxmHtml();
  if (id) { const el = document.getElementById(id); if (el) { try { el.focus({ preventScroll: true }); if (pos != null) el.setSelectionRange(pos, pos); } catch (_) {} } } // a box being typed in keeps its place
}
function _rxTab(k) { const M = _rxM(); M.tab = k; M.err = ''; M.sure = ''; M.pick = null; M.ed = null; M.edC = null; _rxDraw(); }
function _rxBack() {
  const M = _rxM();
  if (M.dirty && M.sure !== 'leave') { M.sure = 'leave'; _rxDraw(); return; }
  const f = _rxD().back; if (f) f();
}
function _rxView() { const M = _rxM(), f = _rxD().view; if (f) f(M.id, { ...M.post, detailed: true, detail: M.d, mine: null, photo_url: null }); }
function _rxCan() { const d = _rxD(); if (d.canEdit && !d.canEdit()) { if (d.ro) d.ro(); return false; } return true; }
function _rxSay(msg) { const d = _rxD(); try { if (d.log) d.log(msg, { k: 'results', e: 'results', id: String(_rxM().id) }); if (d.toast) d.toast(msg, 'success'); } catch (_) {} }
function _rxRowLine(row, c) { return `<bdi>${esc(row.n)}</bdi> <span class="am-meta">${esc(_rxCName(c))}${row.b ? ' · ' + esc(_rxT('bib')) + ' <bdi dir="ltr">' + esc(row.b) + '</bdi>' : ''}${row.ag ? ' · <bdi dir="ltr">' + esc(row.ag) + '</bdi>' : ''}${row.t ? ' · <bdi dir="ltr">' + esc(row.t) + '</bdi>' : ''}</span>`; }
function _rxAccLine(a) { const ph = String(a.phone || ''); return `<bdi>${esc(a.name || '')}</bdi>${ph ? ` <span class="am-meta" dir="ltr">${esc(ph)}</span>` : ''}`; }

// ── Links ──────────────────────────────────────────────────────────────────────────────────────────
function _rxLinksHtml(M) {
  if (!M.linksOk) return `<p class="am-meta">${esc(_rxT('noDb'))}</p>`;
  if (!M.d.rows.length) return `<p class="am-meta">${esc(_rxT('noRace'))}</p>`;
  const rowOf = (id) => M.d.rows.find((r) => r.id === id), conOf = (r) => M.d.contests.find((c) => c.k === r.k) || { k: r.k, name: r.k, legs: [] };
  const claims = M.links.filter((l) => l.status === 'claimed').map((l) => ({ l, r: rowOf(l.row) })).filter((x) => x.r);
  const sg = _rxSugg(M), sure = sg.filter((x) => x.sure);
  const badge = `<div class="form-group rxm-badge"><label for="rxm-badge">${esc(_rxT('badge'))}</label><select id="rxm-badge" data-on-change="${_on('_rxBadge', _P('value'))}">
      <option value="">${esc(_rxT('badgeNone'))}</option>${(M.badges || (M.badge ? [{ id: M.badge, name: M.badge }] : [])).map((b) => `<option value="${esc(b.id)}"${b.id === M.badge ? ' selected' : ''}>${esc((S.lang === 'ar' && b.name_ar) || b.name || b.slug || b.id)}</option>`).join('')}</select></div>`;
  const claimHtml = claims.length ? `<section class="rxm-sec rxm-claims"><h3>${esc(_rxT('claims'))} <span class="tsm-chip tsm-c-pending">${claims.length}</span></h3>
      ${claims.map(({ l, r }) => `<div class="rxm-card" data-link="${esc(String(l.id))}"><div class="rxm-pair"><div>${_rxAccLine(l)}</div><div>${_rxRowLine(r, conOf(r))}${l.legs && l.legs.length ? ` <span class="tsm-chip">${l.legs.map((k) => esc(_rxLegName(k))).join(' · ')}</span>` : ''}</div></div>
        <div class="tsm-acts"><button type="button" class="btn-sm btn-primary rxm-ok" data-on-click="${_on('_rxDecide', String(l.id), 'linked')}">${esc(_rxT('approve'))}</button>
          <button type="button" class="btn-sm btn-secondary rxm-no" data-on-click="${_on('_rxDecide', String(l.id), 'declined')}">${esc(_rxT('decline'))}</button></div></div>`).join('')}</section>` : '';
  const chip = (on, k, a) => (on ? `<span class="tsm-chip${/No$|Two$/.test(k) ? ' rxm-warn' : ''}">${esc(_rxT(k, a))}</span>` : '');
  const sgHtml = sg.length ? `<section class="rxm-sec rxm-sugg"><h3>${esc(_rxT('sugg'))} <span class="tsm-chip">${sg.length}</span></h3><p class="am-meta">${esc(_rxT('suggHelp'))}</p>
      ${sure.length > 1 ? `<button type="button" class="btn-sm btn-primary rxm-all" data-on-click="${_on('_rxBulk')}">${esc(_rxT('linkAll', sure.length))}</button>` : ''}
      ${sg.slice(0, 60).map((x) => `<div class="rxm-card${x.sure ? ' rxm-sure' : ''}" data-row="${esc(x.row.id)}" data-cust="${esc(String(x.a.id))}"><div class="rxm-pair"><div>${_rxRowLine(x.row, x.c)}</div><div>${_rxAccLine(x.a)}</div></div>
        <div class="rxm-why">${chip(x.exact, 'rName')}${chip(!x.exact, 'rNear')}${chip(x.twins > 1, 'rTwo', x.twins)}${chip(x.bk, 'rBooked')}${chip(x.race, 'rRace')}${chip(x.gen > 0, 'rGen')}${chip(x.gen < 0, 'rGenNo')}${chip(x.age > 0, 'rAge')}${chip(x.age < 0, 'rAgeNo')}</div>
        <div class="tsm-acts"><button type="button" class="btn-sm ${x.sure ? 'btn-primary' : 'btn-secondary'} rxm-ok" data-on-click="${_on('_rxLink', x.row.id, String(x.a.id), 'suggest')}">${esc(_rxT('link'))}</button>
          <button type="button" class="btn-sm btn-secondary rxm-no" data-on-click="${_on('_rxSkip', x.row.id, String(x.a.id))}">${esc(_rxT('skip'))}</button></div></div>`).join('')}</section>` : '';
  // every finisher
  const q = _rxFold(M.q), byRow = new Map(); for (const l of M.links) if (l.status === 'linked') (byRow.get(l.row) || byRow.set(l.row, []).get(l.row)).push(l);
  const rows = M.d.rows.filter((r) => (!M.k || r.k === M.k) && (M.f === 'un' ? !byRow.has(r.id) : M.f === 'ln' ? byRow.has(r.id) : true)
    && (!q || _rxFold(r.n).includes(q) || (/^\d+$/.test(q) && r.b.startsWith(q)) || (byRow.get(r.id) || []).some((l) => _rxFold(l.name).includes(q)))).slice(0, 400);
  const fb = (v, k) => `<button type="button" class="rxm-f" aria-pressed="${M.f === v}" data-on-click="${_on('_rxSet', 'f', v)}">${esc(_rxT(k))}</button>`;
  const list = `<section class="rxm-sec rxm-rows"><h3>${esc(_rxT('all'))}</h3>
      <div class="rxm-bar"><input id="rxm-q" type="search" placeholder="${esc(_rxT('search'))}" aria-label="${esc(_rxT('search'))}" value="${esc(M.q)}" data-on-input="${_on('_rxSet', 'q', _P('value'))}">
        <select aria-label="${esc(_rxT('contest'))}" data-on-change="${_on('_rxSet', 'k', _P('value'))}"><option value="">${esc(_rxT('allC'))}</option>${M.d.contests.map((c) => `<option value="${esc(c.k)}"${M.k === c.k ? ' selected' : ''}>${esc(_rxCName(c))}</option>`).join('')}</select>
        <span class="rxm-fs" role="group">${fb('', 'everyone')}${fb('un', 'onlyUn')}${fb('ln', 'onlyLn')}</span></div>
      <div class="rxm-list">${rows.map((r) => _rxRowHtml(M, r, conOf(r), byRow.get(r.id) || [])).join('')}</div></section>`;
  return badge + claimHtml + sgHtml + list;
}
function _rxRowHtml(M, r, c, ls) {
  const open = M.pick && M.pick.row === r.id, can = c.team || !ls.length;
  return `<div class="rxm-row${ls.length ? ' rxm-on' : ''}" data-row="${esc(r.id)}"><div class="rxm-row-h"><span class="rxm-pl">${esc(String(r.r || '–'))}</span><div class="rxm-row-t">${_rxRowLine(r, c)}
        ${ls.map((l) => `<div class="rxm-acc">${_rxIc('person', 14)} ${_rxAccLine(l)}${l.legs && l.legs.length ? ` <span class="tsm-chip">${l.legs.map((k) => esc(_rxLegName(k))).join(' · ')}</span>` : ''}${l.seen ? ` <span class="am-meta">${esc(_rxT('seen'))}</span>` : ''}
          <button type="button" class="btn-sm ${M.sure === 'un|' + l.id ? 'btn-red' : 'btn-secondary'} rxm-un" data-on-click="${_on('_rxUnlink', String(l.id))}">${esc(_rxT(M.sure === 'un|' + l.id ? 'unlinkSure' : 'unlink'))}</button></div>`).join('')}</div>
      ${can || !c.team ? `<button type="button" class="btn-sm btn-secondary rxm-pick" aria-expanded="${!!open}" data-on-click="${_on('_rxPick', r.id)}">${esc(_rxT(ls.length ? (c.team ? 'addAcc' : 'edit') : 'linkAcc'))}</button>` : ''}</div>
    ${open ? _rxPickHtml(M, r, c, ls) : ''}</div>`;
}
// The account picker under a row: proposals and relay bookers first, then a search of every account on the device.
function _rxPickHtml(M, r, c, ls) {
  const P = M.pick, q = _rxFold(P.q), digits = String(P.q || '').replace(/\D/g, ''), has = new Set(ls.map((l) => String(l.customer)));
  const custs = (_rxD().custs ? _rxD().custs() : []).filter((a) => a && a.id && !a.merged_into && a.name && !has.has(String(a.id)));
  let cand;
  if (q.length >= 2 || digits.length >= 4) cand = custs.filter((a) => (q.length >= 2 && _rxFold(a.name).includes(q)) || (digits.length >= 4 && String(a.phone || '').replace(/\D/g, '').includes(digits))).slice(0, 12).map((a) => ({ a, why: '' }));
  else if (c.team) cand = custs.filter((a) => { const b = (M.booked || new Map()).get(String(a.id)); return b && c.book && b.tri_race === c.book; }).slice(0, 20).map((a) => ({ a, why: _rxT('bookedRelay'), legs: ((M.booked.get(String(a.id)) || {}).tri_legs || []) }));
  else cand = _rxSugg(M).filter((x) => x.row.id === r.id).map((x) => ({ a: x.a, why: _rxT(x.exact ? 'rName' : 'rNear') }));
  const legKs = c.team ? Object.keys(r.legs).sort((a, b) => RX_LEGS.indexOf(a) - RX_LEGS.indexOf(b)) : [];
  const taken = P.taken ? `<div class="rxm-taken" role="alert">${esc(_rxT('taken', P.taken.was))} <button type="button" class="btn-sm btn-red rxm-rep" data-on-click="${_on('_rxLink', r.id, P.taken.cust, 'staff', true)}">${esc(_rxT('replace'))}</button>
      <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_rxPick', r.id)}">${esc(_rxT('cancel'))}</button></div>` : '';
  return `<div class="rxm-picker">${c.team ? `<div class="rxm-legs" role="group" aria-label="${esc(_rxT('legs'))}"><span class="am-meta">${esc(_rxT('legs'))}</span>${legKs.map((k) => `<button type="button" class="rxm-f rxm-leg" aria-pressed="${P.legs.includes(k)}" data-on-click="${_on('_rxLeg', k)}">${esc(_rxLegName(k))}</button>`).join('')}</div>` : ''}
    <input id="rxm-pq" type="search" placeholder="${esc(_rxT('pickAcc'))}" aria-label="${esc(_rxT('pickAcc'))}" value="${esc(P.q || '')}" data-on-input="${_on('_rxPickQ', _P('value'))}">
    ${P.err ? `<p class="cu-acc-err" role="alert">${esc(P.err)}</p>` : ''}${taken}
    <div class="rxm-cands">${cand.length ? cand.map((x) => `<div class="rxm-cand" data-cust="${esc(String(x.a.id))}"><div>${_rxAccLine(x.a)}${x.why ? ` <span class="tsm-chip">${esc(x.why)}</span>` : ''}</div>
      <button type="button" class="btn-sm btn-primary rxm-ok" data-on-click="${_on('_rxLink', r.id, String(x.a.id), 'staff')}">${esc(_rxT('link'))}</button></div>`).join('') : (q.length >= 2 || digits.length >= 4 ? `<p class="am-meta">${esc(_rxT('noAcc'))}</p>` : '')}</div></div>`;
}
function _rxSet(k, v) { const M = _rxM(); M[k] = v; M.sure = ''; _rxDraw(); }
function _rxPick(rowId) { const M = _rxM(); M.sure = ''; M.pick = M.pick && M.pick.row === rowId ? null : { row: rowId, q: '', legs: [], err: '', taken: null }; _rxDraw(); if (M.pick) { const i = document.getElementById('rxm-pq'); if (i) try { i.focus({ preventScroll: true }); } catch (_) {} } }
function _rxPickQ(v) { const M = _rxM(); if (!M.pick) return; M.pick.q = String(v || '').slice(0, 60); M.pick.err = ''; M.pick.taken = null; _rxDraw(); }
function _rxLeg(k) { const P = _rxM().pick; if (!P) return; P.legs = P.legs.includes(k) ? P.legs.filter((x) => x !== k) : [...P.legs, k]; P.err = ''; _rxDraw(); }
function _rxSkip(rowId, custId) { const M = _rxM(); M.hide.add(rowId + '|' + custId); M.sg = null; _rxDraw(); }
function _rxErrCode(r) { return String((r && r.error && r.error.message) || '').trim(); }
async function _rxLink(rowId, custId, source, replace) {
  const M = _rxM(); if (!_rxCan() || M.working) return;
  const r = M.d.rows.find((x) => x.id === rowId), c = r && M.d.contests.find((x) => x.k === r.k); if (!r || !c) return;
  const P = M.pick && M.pick.row === rowId ? M.pick : null;
  let legs = []; if (c.team) { legs = P ? P.legs : []; if (!legs.length) { const b = (M.booked || new Map()).get(String(custId)); legs = b && Array.isArray(b.tri_legs) ? b.tri_legs.filter((k) => r.legs[k]) : []; }
    if (!legs.length) { if (P) { P.err = _rxT('legsNeed'); _rxDraw(); } else _rxPick(rowId); return; } }
  M.working = true;
  const a = await _rxRpc('staff_result_link_save', { p: { rid: String(M.id), row: rowId, customer: String(custId), legs, status: 'linked', source: source === 'suggest' ? 'suggest' : 'staff', replace: replace === true, by: (_rxD().op && _rxD().op()) || null } });
  if (_rxM() !== M) return; M.working = false;
  if (a && a.error) {
    const code = _rxErrCode(a);
    if (code === 'TAKEN') { const was = M.links.find((l) => l.row === rowId && l.status === 'linked'); M.pick = { row: rowId, q: P ? P.q : '', legs, err: '', taken: { cust: String(custId), was: (was && was.name) || '' } }; _rxDraw(); return; }
    if (code === 'LEGS' && P) { P.err = _rxT('legsNeed'); _rxDraw(); return; }
    const w = _rxD().werr; if (w) w(a, 'result link'); return;
  }
  const acc = (_rxD().custs ? _rxD().custs() : []).find((x) => String(x.id) === String(custId));
  _rxSay(_rxT('linked', r.n, (acc && acc.name) || ''));
  M.pick = null; await _rxLinksLoad();
}
async function _rxDecide(linkId, status) {
  const M = _rxM(); if (!_rxCan() || M.working) return;
  const l = M.links.find((x) => String(x.id) === String(linkId)); if (!l) return;
  const r = M.d.rows.find((x) => x.id === l.row);
  M.working = true;
  const a = await _rxRpc('staff_result_link_save', { p: { rid: String(M.id), row: l.row, customer: String(l.customer), legs: l.legs || [], status, by: (_rxD().op && _rxD().op()) || null } });
  if (_rxM() !== M) return; M.working = false;
  if (a && a.error) {
    if (_rxErrCode(a) === 'TAKEN') { M.err = _rxT('takenBy', (M.links.find((x) => x.row === l.row && x.status === 'linked') || {}).name || ''); _rxDraw(); return; }
    const w = _rxD().werr; if (w) w(a, 'result link'); return;
  }
  M.err = ''; _rxSay(_rxT(status === 'linked' ? 'linked' : 'declined', (r && r.n) || '', l.name || ''));
  await _rxLinksLoad();
}
async function _rxUnlink(linkId) {
  const M = _rxM(); if (!_rxCan()) return;
  if (M.sure !== 'un|' + linkId) { M.sure = 'un|' + linkId; _rxDraw(); return; }
  M.sure = '';
  const l = M.links.find((x) => String(x.id) === String(linkId)), r = l && M.d.rows.find((x) => x.id === l.row);
  const a = await _rxRpc('staff_result_link_delete', { p_id: Number(linkId) });
  if (_rxM() !== M) return;
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'result unlink'); return; }
  _rxSay(_rxT('unlinked', (r && r.n) || '', (l && l.name) || ''));
  await _rxLinksLoad();
}
async function _rxBulk() {
  const M = _rxM(); if (!_rxCan() || M.working) return;
  const items = _rxSugg(M).filter((x) => x.sure).map((x) => ({ row: x.row.id, customer: String(x.a.id), legs: [] })); if (!items.length) return;
  M.working = true;
  const a = await _rxRpc('staff_result_links_bulk', { p_rid: M.id, p_items: items, p_by: (_rxD().op && _rxD().op()) || null });
  if (_rxM() !== M) return; M.working = false;
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'result links'); return; }
  _rxSay(_rxT('bulkDone', (a.data && a.data.done) || 0));
  await _rxLinksLoad();
}
// The badge: saved with the post's own fields as they are (staff_result_save takes `badge`).
async function _rxBadge(v) {
  const M = _rxM(); if (!_rxCan()) { _rxDraw(); return; }
  const x = M.post;
  const p = { id: String(M.id), event: x.event, event_ar: x.event_ar, title: x.title, title_ar: x.title_ar, date: x.date || '', body: x.body, body_ar: x.body_ar, link: x.link || '',
    sessions: x.sessions || [], standings: x.standings || [], members_only: !!x.members_only, popup: x.popup !== false, status: x.status, badge: String(v || ''), by: (_rxD().op && _rxD().op()) || null };
  const a = await _rxRpc('staff_result_save', { p });
  if (_rxM() !== M) return;
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'result badge'); _rxDraw(); return; }
  M.badge = String(v || ''); _rxSay(_rxT('badgeSaved'));
}

// ── Results: every row and contest by hand ───────────────────────────────────────────────────────────────
function _rxEditHtml(M) {
  if (M.edC) return _rxConForm(M);
  if (M.ed) return _rxRowForm(M);
  if (!M.k || !M.d.contests.some((c) => c.k === M.k)) M.k = M.d.contests.length ? M.d.contests[0].k : '';
  const c = M.d.contests.find((x) => x.k === M.k), rows = M.d.rows.map((r, i) => ({ r, i })).filter((x) => x.r.k === M.k).sort((a, b) => (a.r.r || 1e9) - (b.r.r || 1e9) || _rxSec(a.r.t) - _rxSec(b.r.t));
  const legKs = c ? _rxLegKeys(M, c.k) : [], linked = new Set(M.links.filter((l) => l.status === 'linked').map((l) => l.row));
  return `<div class="rxm-bar">${M.d.contests.length ? `<select aria-label="${esc(_rxT('contest'))}" data-on-change="${_on('_rxSet', 'k', _P('value'))}">${M.d.contests.map((x) => `<option value="${esc(x.k)}"${M.k === x.k ? ' selected' : ''}>${esc(_rxCName(x))}</option>`).join('')}</select>
      <button type="button" class="btn-sm btn-secondary rxm-edc" data-on-click="${_on('_rxConEdit', M.k)}">${esc(_rxT('editC'))}</button>` : ''}
      <button type="button" class="btn-sm btn-secondary rxm-addc" data-on-click="${_on('_rxConEdit', '')}">${esc(_rxT('addC'))}</button></div>
    ${c ? `<div class="tsm-acts rxm-acts"><button type="button" class="btn-sm btn-secondary rxm-add" data-on-click="${_on('_rxRowEdit', '-1')}">${esc(_rxT('addRow'))}</button>
      <button type="button" class="btn-sm btn-secondary rxm-recalc" data-on-click="${_on('_rxRecalc')}">${esc(_rxT('recalc'))}</button>
      <button type="button" class="btn-sm btn-primary rxm-save"${M.dirty ? '' : ' disabled'} data-on-click="${_on('_rxSave')}">${esc(_rxT('save'))}</button></div>
    <div class="rxm-tw"><table class="rxm-t"><thead><tr><th>${esc(_rxT('place'))}</th><th>${esc(_rxT('bib'))}</th><th>${esc(_rxT(c.team ? 'team' : 'name'))}</th>${c.team ? '' : `<th>${esc(_rxT('ag'))}</th>`}${legKs.map((k) => `<th>${esc(_rxLegName(k))}</th>`).join('')}<th>${esc(_rxT('time'))}</th><th></th></tr></thead>
      <tbody>${rows.map(({ r, i }) => `<tr data-i="${i}"${linked.has(r.id) ? ' class="rxm-on"' : ''}><td>${esc(String(r.r || '–'))}</td><td dir="ltr">${esc(r.b)}</td><td><bdi>${esc(r.n)}</bdi></td>${c.team ? '' : `<td dir="ltr">${esc(r.ag)}</td>`}${legKs.map((k) => `<td dir="ltr">${esc((r.legs[k] || [''])[0])}</td>`).join('')}<td dir="ltr"><strong>${esc(r.t)}</strong></td>
        <td><button type="button" class="btn-sm btn-secondary rxm-ed" data-on-click="${_on('_rxRowEdit', String(i))}">${esc(_rxT('edit'))}</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="am-meta">${esc(_rxT('noRace'))}</p>`}`;
}
function _rxIn(id, label, val, attrs) { return `<div class="form-group"><label for="${id}">${esc(label)}</label><input id="${id}" ${attrs || 'type="text"'} value="${esc(val == null ? '' : String(val))}" data-on-input="${_on('_rxField', id, _P('value'))}"></div>`; }
function _rxField(id, v) { const M = _rxM(), F = M.ed ? M.ed.f : M.edC ? M.edC.f : null; if (F) F[id] = v; }
function _rxRowEdit(i) {
  const M = _rxM(), n = Number(i), r = n >= 0 ? M.d.rows[n] : null, c = M.d.contests.find((x) => x.k === (r ? r.k : M.k)); if (!c) return;
  const f = { 'rx-k': r ? r.k : M.k, 'rx-b': r ? r.b : '', 'rx-n': r ? r.n : '', 'rx-ag': r ? r.ag : '', 'rx-g': r ? r.g : '', 'rx-t': r ? r.t : '', 'rx-r': r && r.r ? r.r : '', 'rx-gr': r && r.gr ? r.gr : '', 'rx-ar': r && r.ar ? r.ar : '', 'rx-x': r ? r.x : '' };
  const legKs = _rxLegKeys(M, c.k);
  for (const k of legKs) { const L = (r && r.legs[k]) || ['', '', null, null]; f['rx-l-' + k + '-0'] = L[0]; f['rx-l-' + k + '-1'] = L[1]; f['rx-l-' + k + '-2'] = L[2] || ''; f['rx-l-' + k + '-3'] = L[3] || ''; }
  M.ed = { i: n, f, legKs, sure: false }; M.err = ''; _rxDraw();
}
function _rxRowForm(M) {
  const E = M.ed, F = E.f, c = M.d.contests.find((x) => x.k === F['rx-k']) || M.d.contests[0];
  return `<div class="rxm-form"><div class="rsx-2"><div class="form-group"><label for="rx-k">${esc(_rxT('contest'))}</label><select id="rx-k" data-on-change="${_on('_rxField', 'rx-k', _P('value'))}">${M.d.contests.map((x) => `<option value="${esc(x.k)}"${F['rx-k'] === x.k ? ' selected' : ''}>${esc(_rxCName(x))}</option>`).join('')}</select></div>${_rxIn('rx-b', _rxT('bib'), F['rx-b'], 'type="text" maxlength="12" dir="ltr"')}</div>
    ${_rxIn('rx-n', _rxT(c.team ? 'team' : 'name'), F['rx-n'], 'type="text" maxlength="120"')}
    <div class="rsx-2">${_rxIn('rx-ag', _rxT('ag'), F['rx-ag'], 'type="text" maxlength="30" dir="ltr"')}<div class="form-group"><label for="rx-g">${esc(_rxT('gender'))}</label><select id="rx-g" data-on-change="${_on('_rxField', 'rx-g', _P('value'))}"><option value="">–</option><option value="F"${F['rx-g'] === 'F' ? ' selected' : ''}>${esc(_rxT('f'))}</option><option value="M"${F['rx-g'] === 'M' ? ' selected' : ''}>${esc(_rxT('m'))}</option></select></div></div>
    <div class="rsx-2">${_rxIn('rx-t', _rxT('time'), F['rx-t'], 'type="text" maxlength="20" dir="ltr" placeholder="1:23:45"')}${_rxIn('rx-r', _rxT('place'), F['rx-r'], 'type="text" inputmode="numeric" maxlength="5" dir="ltr"')}</div>
    <div class="rsx-2">${_rxIn('rx-gr', _rxT('gr'), F['rx-gr'], 'type="text" inputmode="numeric" maxlength="5" dir="ltr"')}${_rxIn('rx-ar', _rxT('ar'), F['rx-ar'], 'type="text" inputmode="numeric" maxlength="5" dir="ltr"')}</div>
    ${E.legKs.map((k) => `<fieldset class="form-group rsx-fs rxm-legfs"><legend>${esc(_rxLegName(k))}</legend><div class="rxm-4">${_rxIn('rx-l-' + k + '-0', _rxT('legT'), F['rx-l-' + k + '-0'], 'type="text" maxlength="20" dir="ltr"')}${_rxIn('rx-l-' + k + '-1', _rxT('legP'), F['rx-l-' + k + '-1'], 'type="text" maxlength="30" dir="ltr"')}${_rxIn('rx-l-' + k + '-2', _rxT('legR'), F['rx-l-' + k + '-2'], 'type="text" inputmode="numeric" maxlength="5" dir="ltr"')}${_rxIn('rx-l-' + k + '-3', _rxT('legA'), F['rx-l-' + k + '-3'], 'type="text" inputmode="numeric" maxlength="5" dir="ltr"')}</div></fieldset>`).join('')}
    ${_rxIn('rx-x', _rxT('orgId'), F['rx-x'], 'type="text" maxlength="40" dir="ltr"')}
    ${M.err ? `<p class="cu-acc-err" role="alert">${esc(M.err)}</p>` : ''}
    <div class="tsm-acts"><button type="button" class="btn-primary rxm-rowok" data-on-click="${_on('_rxRowOk')}">${esc(_rxT('ok'))}</button>
      <button type="button" class="btn-secondary" data-on-click="${_on('_rxRowCancel')}">${esc(_rxT('cancel'))}</button>
      ${E.i >= 0 ? `<button type="button" class="${E.sure ? 'btn-red' : 'btn-secondary'} rxm-rowdel" data-on-click="${_on('_rxRowDel')}">${esc(_rxT(E.sure ? 'delSure' : 'del'))}</button>` : ''}</div></div>`;
}
function _rxRowCancel() { const M = _rxM(); M.ed = null; M.edC = null; M.err = ''; _rxDraw(); }
function _rxRowOk() {
  const M = _rxM(), E = M.ed, F = E.f, n = _rxS(F['rx-n']);
  if (!n) { M.err = _rxT('name'); _rxDraw(); return; }
  const legs = {}; for (const k of E.legKs) { const t = _rxS(F['rx-l-' + k + '-0'], 20), p = _rxS(F['rx-l-' + k + '-1'], 30); if (t || p) legs[k] = [t, p, _rxN(F['rx-l-' + k + '-2']), _rxN(F['rx-l-' + k + '-3'])]; }
  const was = E.i >= 0 ? M.d.rows[E.i] : null;
  const row = { id: was ? was.id : '', x: _rxS(F['rx-x'], 40), k: F['rx-k'], b: _rxS(F['rx-b'], 12), n, ag: _rxS(F['rx-ag'], 30), g: /^[FM]$/.test(F['rx-g']) ? F['rx-g'] : '',
    r: _rxN(F['rx-r']), gr: _rxN(F['rx-gr']), ar: _rxN(F['rx-ar']), t: _rxS(F['rx-t'], 20), legs };
  if (was) M.d.rows[E.i] = row; else M.d.rows.push(row);
  M.k = row.k; M.ed = null; M.err = ''; M.dirty = true; M.sg = null; _rxDraw();
}
function _rxRowDel() { const M = _rxM(), E = M.ed; if (!E.sure) { E.sure = true; _rxDraw(); return; } M.d.rows.splice(E.i, 1); M.ed = null; M.dirty = true; M.sg = null; _rxDraw(); }
function _rxConEdit(k) {
  const M = _rxM(), c = k ? M.d.contests.find((x) => x.k === k) : null;
  M.edC = { k: c ? c.k : '', sure: false, f: { 'rc-name': c ? c.name : '', 'rc-name_ar': c ? c.name_ar : '', 'rc-team': c ? c.team : false, 'rc-link': c ? c.link : '', 'rc-cert': c ? c.cert : '', 'rc-d': c ? c.d : '', 'rc-legs': c ? (c.legs.length ? c.legs : _rxLegKeys(M, c.k)).join(', ') : 'swim, bike, run' } };
  M.err = ''; _rxDraw();
}
function _rxConForm(M) {
  const E = M.edC, F = E.f, n = E.k ? M.d.rows.filter((r) => r.k === E.k).length : 0;
  return `<div class="rxm-form"><div class="rsx-2">${_rxIn('rc-name', _rxT('cName'), F['rc-name'], 'type="text" maxlength="80"')}${_rxIn('rc-name_ar', _rxT('cNameAr'), F['rc-name_ar'], 'type="text" maxlength="80" dir="rtl"')}</div>
    <label class="rsx-chk"><input type="checkbox" id="rc-team"${F['rc-team'] ? ' checked' : ''} data-on-change="${_on('_rxField', 'rc-team', _P('checked'))}"> <span>${esc(_rxT('cTeam'))}</span></label>
    ${_rxIn('rc-d', _rxT('cDist'), F['rc-d'], 'type="text" maxlength="60"')}${_rxIn('rc-legs', _rxT('cLegs'), F['rc-legs'], 'type="text" maxlength="160" dir="ltr"')}
    ${_rxIn('rc-link', _rxT('cLink'), F['rc-link'], 'type="url" maxlength="500" dir="ltr" placeholder="https://"')}${_rxIn('rc-cert', _rxT('cCert'), F['rc-cert'], 'type="url" maxlength="500" dir="ltr" placeholder="https://"')}
    ${M.err ? `<p class="cu-acc-err" role="alert">${esc(M.err)}</p>` : ''}
    <div class="tsm-acts"><button type="button" class="btn-primary rxm-conok" data-on-click="${_on('_rxConOk')}">${esc(_rxT('ok'))}</button><button type="button" class="btn-secondary" data-on-click="${_on('_rxRowCancel')}">${esc(_rxT('cancel'))}</button>
      ${E.k ? `<button type="button" class="${E.sure ? 'btn-red' : 'btn-secondary'} rxm-condel" data-on-click="${_on('_rxConDel')}">${esc(E.sure ? _rxT('cDelSure', n) : _rxT('del'))}</button>` : ''}</div></div>`;
}
function _rxConOk() {
  const M = _rxM(), E = M.edC, F = E.f, name = _rxS(F['rc-name'], 80);
  if (!name) { M.err = _rxT('cName'); _rxDraw(); return; }
  const ok = (u) => (/^https:\/\/\S+$/.test(_rxS(u, 500)) ? _rxS(u, 500) : '');
  const legs = String(F['rc-legs'] || '').split(/[,،]/).map((x) => x.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')).filter(Boolean).slice(0, 8);
  let c = E.k ? M.d.contests.find((x) => x.k === E.k) : null;
  if (!c) { let k = name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12) || 'c'; while (M.d.contests.some((x) => x.k === k)) k = (k + '2').slice(0, 20); c = { k, book: '', d_ar: '' }; M.d.contests.push(c); }
  Object.assign(c, { name, name_ar: _rxS(F['rc-name_ar'], 80), team: F['rc-team'] === true, link: ok(F['rc-link']), cert: ok(F['rc-cert']), d: _rxS(F['rc-d'], 60), legs });
  M.k = c.k; M.edC = null; M.err = ''; M.dirty = true; M.sg = null; _rxDraw();
}
function _rxConDel() { const M = _rxM(), E = M.edC; if (!E.sure) { E.sure = true; _rxDraw(); return; } M.d.contests = M.d.contests.filter((c) => c.k !== E.k); M.d.rows = M.d.rows.filter((r) => r.k !== E.k); M.k = ''; M.edC = null; M.dirty = true; M.sg = null; _rxDraw(); }
// Places from the times: overall, by gender, by age group, and each leg's (overall and in the age group).
function _rxPlaces(M) {
  for (const c of M.d.contests) {
    const R = M.d.rows.filter((r) => r.k === c.k), rank = (list, sec, set) => { let n = 0; for (const r of list.filter((x) => Number.isFinite(sec(x))).sort((a, b) => sec(a) - sec(b))) set(r, ++n); };
    for (const r of R) { r.r = null; r.gr = null; if (!c.team) r.ar = null; }
    rank(R, (r) => _rxSec(r.t), (r, n) => { r.r = n; if (c.team) r.ar = n; });
    if (!c.team) {
      for (const g of ['F', 'M']) rank(R.filter((r) => r.g === g), (r) => _rxSec(r.t), (r, n) => { r.gr = n; });
      for (const ag of new Set(R.map((r) => r.ag).filter(Boolean))) rank(R.filter((r) => r.ag === ag), (r) => _rxSec(r.t), (r, n) => { r.ar = n; });
    }
    for (const k of _rxLegKeys(M, c.k)) {
      const has = R.filter((r) => r.legs[k]);
      for (const r of has) { r.legs[k][2] = null; r.legs[k][3] = null; }
      rank(has, (r) => _rxSec(r.legs[k][0]), (r, n) => { r.legs[k][2] = n; if (c.team) r.legs[k][3] = n; });
      if (!c.team) for (const ag of new Set(has.map((r) => r.ag).filter(Boolean))) rank(has.filter((r) => r.ag === ag), (r) => _rxSec(r.legs[k][0]), (r, n) => { r.legs[k][3] = n; });
    }
  }
}
function _rxRecalc() { const M = _rxM(); _rxPlaces(M); M.dirty = true; M.err = ''; const d = _rxD(); if (d.toast) d.toast(_rxT('recalced')); _rxDraw(); }
async function _rxSave() {
  const M = _rxM(); if (!_rxCan() || M.working || !M.dirty) return;
  M.working = true; M.err = '';
  const a = await _rxRpc('staff_result_detail_save', { p_rid: M.id, p_detail: { v: 1, source: M.d.source || 'staff', contests: M.d.contests, rows: M.d.rows }, p_by: (_rxD().op && _rxD().op()) || null });
  if (_rxM() !== M) return; M.working = false;
  if (a && a.error) { const w = _rxD().werr; if (w) w(a, 'results save'); M.err = _rxT('err'); _rxDraw(); return; }
  const d = a.data || {};
  M.d = _rxRead(d.detail); M.dirty = false; M.sure = '';
  _rxSay(_rxT('saved', d.rows || 0) + (d.unlinked ? ' · ' + _rxT('savedUn', d.unlinked) : ''));
  await _rxLinksLoad();
}

// ── Import: the organiser's page, or a spreadsheet's copy ───────────────────────────────────────────────────
function _rxImpHtml(M) {
  const I = M.imp || (M.imp = { url: '', paste: '', busy: false, got: null, err: '' });
  const got = I.got ? `<div class="rxm-card rxm-got"><strong>${esc(_rxT('impGot', I.got.rows.length, I.got.contests.length))}</strong>
      <ul class="rxm-gl">${I.got.contests.map((c) => `<li><bdi>${esc(c.name)}</bdi> <span class="am-meta">${I.got.rows.filter((r) => r.k === c.k).length}</span></li>`).join('')}</ul>
      <button type="button" class="btn-primary rxm-use" data-on-click="${_on('_rxImpUse')}">${esc(_rxT('impUse'))}</button></div>` : '';
  return `<div class="form-group"><label for="rxm-url">${esc(_rxT('impUrl'))}</label><input id="rxm-url" type="url" dir="ltr" maxlength="300" placeholder="https://my.raceresult.com/123456/results" value="${esc(I.url)}" data-on-input="${_on('_rxImpIn', 'url', _P('value'))}"></div>
    <button type="button" class="btn-secondary rxm-read"${I.busy ? ' disabled' : ''} data-on-click="${_on('_rxImpGo')}">${esc(_rxT('impGo'))}</button>
    <div class="form-group rxm-paste"><label for="rxm-paste">${esc(_rxT('paste'))}</label><div class="am-meta">${esc(_rxT('pasteHelp'))}</div>
      <textarea id="rxm-paste" rows="6" dir="ltr" maxlength="400000" data-on-input="${_on('_rxImpIn', 'paste', _P('value'))}">${esc(I.paste)}</textarea></div>
    <button type="button" class="btn-secondary rxm-pread" data-on-click="${_on('_rxPasteGo')}">${esc(_rxT('pasteGo'))}</button>
    ${I.err ? `<p class="cu-acc-err" role="alert">${esc(I.err)}</p>` : ''}${got}`;
}
function _rxImpIn(k, v) { const I = _rxM().imp; if (I) I[k] = String(v || ''); }
const RX_TIME = /^\d{1,3}:\d\d(:\d\d)?$/;
function _rxLegKeyOf(label) { const s = String(label || '').toLowerCase(); return /swim|سباح/.test(s) ? 'swim' : /bike|cycl|دراج/.test(s) ? 'bike' : /run|جري/.test(s) ? 'run' : s.replace(/[^a-z0-9]+/g, '').slice(0, 12); }
// The organiser's lists (functions/api/results-import.js) as contests and rows. A list's columns are told by their
// field: BIB, ID (the participant: the row's id, so a second import keeps the links), a name, TIME, and every other
// column of times is a leg named by its label.
function _rxFromLists(data) {
  const contests = [], rows = [], seen = new Set();
  for (const L of Array.isArray(data.lists) ? data.lists : []) {
    const F = Array.isArray(L.fields) ? L.fields.map((x) => String(x || '')) : [], lab = Array.isArray(L.labels) ? L.labels : [];
    const at = (re) => F.findIndex((x) => re.test(x)), iB = at(/^BIB$/i), iId = at(/^ID$/i), iT = at(/^TIME|FINISH/i);
    let iN = at(/DisplayName|LFNAME|FLNAME|^NAME$/i); const iClub = at(/^CLUB$/i), team = iN < 0 && iClub >= 0; if (team) iN = iClub;
    const iR = at(/rank/i);
    if (iN < 0 || iT < 0) continue;
    const k = ('c' + String(L.contest || contests.length + 1)).slice(0, 20), base = String(L.url || '');
    const legIdx = F.map((_, i) => i).filter((i) => ![iB, iId, iT, iN, iR].includes(i) && (L.groups || []).some((g) => (g.rows || []).some((r) => RX_TIME.test(String(r[i] || '')))));
    const legKeys = legIdx.map((i) => _rxLegKeyOf(lab[i] || F[i]));
    if (!contests.some((c) => c.k === k)) contests.push({ k, name: _rxS(L.contestName, 80) || k, name_ar: '', team, link: /^https:\/\/\S+$/.test(base) ? base : '', cert: '', d: '', d_ar: '', book: '', legs: legKeys });
    for (const g of L.groups || []) {
      const gname = _rxS(g.name, 30), isAg = /\d/.test(gname) && !team, gen = /^[FfWw]/.test(gname) ? 'F' : /^[Mm]/.test(gname) ? 'M' : '';
      for (const r of g.rows || []) {
        const pid = iId >= 0 ? _rxS(r[iId], 30) : '', id = pid ? 'p' + pid.replace(/[^A-Za-z0-9_-]/g, '') : ''; if (id && seen.has(id)) continue; if (id) seen.add(id);
        let n = _rxS(r[iN]); if (!n) continue;
        if (!team && n.includes(',')) { const p = n.split(','); n = (p.slice(1).join(' ').trim() + ' ' + p[0].trim()).trim(); }
        const legs = {}; legIdx.forEach((i, j) => { const t = _rxS(r[i], 20); if (RX_TIME.test(t)) legs[legKeys[j]] = [t, '', null, null]; });
        rows.push({ id, x: pid, k, b: iB >= 0 ? _rxS(r[iB], 12) : '', n: n.replace(/\s*-\s*/g, team ? ' - ' : ' ').replace(/\s+/g, ' '), ag: isAg ? gname : '', g: isAg ? gen : '', r: null, gr: null, ar: iR >= 0 && isAg ? _rxN(String(r[iR]).replace(/\D/g, '')) : null, t: _rxS(r[iT], 20), legs });
      }
    }
  }
  return { contests, rows };
}
async function _rxImpGo() {
  const M = _rxM(), I = M.imp; if (!_rxCan() || I.busy) return;
  const m = /^https:\/\/my[\w-]*\.raceresult\.com\/(\d{3,9})(?:\/|$)/.exec(I.url.trim());
  if (!m) { I.err = _rxT('impBad'); _rxDraw(); return; }
  I.busy = true; I.err = ''; I.got = null; _rxDraw();
  let data = null;
  try { const tok = _rxD().token ? await _rxD().token() : null; const res = await fetch('/api/results-import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ staffToken: tok, event: m[1] }) }); data = await res.json(); } catch (_) { data = null; }
  if (_rxM() !== M) return; I.busy = false;
  const got = data && data.ok ? _rxFromLists(data) : null;
  if (!got || !got.rows.length) { I.err = _rxT('impBad'); _rxDraw(); return; }
  const tmp = { d: got }; _rxPlaces(tmp); I.got = got; _rxDraw();
}
// A spreadsheet's copy: the first line names the columns (tabs or commas between).
function _rxPasteGo() {
  const M = _rxM(), I = M.imp, lines = String(I.paste || '').split(/\r?\n/).map((l) => l.replace(/\s+$/, '')).filter(Boolean);
  const cut = (l) => (l.includes('\t') ? l.split('\t') : l.split(',')).map((x) => x.trim());
  const H = lines.length ? cut(lines[0]).map((x) => x.toLowerCase()) : [], at = (re) => H.findIndex((x) => re.test(x));
  const iN = at(/^(name|team|الاسم)/), iT = at(/^(time|finish|total|الوقت)/), iC = at(/^(contest|race|category|الفئة)/), iB = at(/^(bib|رقم)/), iAg = at(/^age/), iG = at(/^(gender|sex|الجنس)/), iR = at(/^(place|rank|pos)/);
  if (iN < 0 || iT < 0 || lines.length < 2) { I.err = _rxT('pasteBad'); I.got = null; _rxDraw(); return; }
  const legIdx = H.map((_, i) => i).filter((i) => ![iN, iT, iC, iB, iAg, iG, iR].includes(i) && lines.slice(1).some((l) => RX_TIME.test(cut(l)[i] || '')));
  const legKeys = legIdx.map((i) => _rxLegKeyOf(H[i])), contests = [], rows = [];
  for (const l of lines.slice(1, 3001)) {
    const p = cut(l), n = _rxS(p[iN]); if (!n) continue;
    const cn = iC >= 0 ? _rxS(p[iC], 80) || 'Results' : 'Results';
    let c = contests.find((x) => x.name === cn) || M.d.contests.find((x) => x.name.toLowerCase() === cn.toLowerCase());
    if (!c) { let k = cn.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 12) || 'c'; while (contests.concat(M.d.contests).some((x) => x.k === k)) k = (k + '2').slice(0, 20); c = { k, name: cn, name_ar: '', team: /team|relay/i.test(cn), link: '', cert: '', d: '', d_ar: '', book: '', legs: legKeys }; }
    if (!contests.includes(c)) contests.push(c);
    const g = iG >= 0 ? (/^(f|w)/i.test(p[iG] || '') ? 'F' : /^m/i.test(p[iG] || '') ? 'M' : '') : '';
    const legs = {}; legIdx.forEach((i, j) => { const t = _rxS(p[i], 20); if (RX_TIME.test(t)) legs[legKeys[j]] = [t, '', null, null]; });
    rows.push({ id: '', x: '', k: c.k, b: iB >= 0 ? _rxS(p[iB], 12) : '', n, ag: iAg >= 0 ? _rxS(p[iAg], 30) : '', g, r: null, gr: null, ar: null, t: _rxS(p[iT], 20), legs });
  }
  if (!rows.length) { I.err = _rxT('pasteBad'); I.got = null; _rxDraw(); return; }
  const tmp = { d: { contests, rows } }; _rxPlaces(tmp); I.err = ''; I.got = { contests, rows }; _rxDraw();
}
// Take what was read. A contest that is already here (the same key, the same name, or mostly the same participants) is
// replaced under its own key; a row keeps its place by id, so its links stay, and its pace when the time is the same.
function _rxImpUse() {
  const M = _rxM(), I = M.imp, G = I && I.got; if (!G) return;
  let first = '';
  for (const c of G.contests) {
    const rows = G.rows.filter((r) => r.k === c.k), ids = new Set(rows.map((r) => r.id).filter(Boolean));
    const old = M.d.contests.find((x) => x.k === c.k) || M.d.contests.find((x) => x.name.toLowerCase() === c.name.toLowerCase())
      || M.d.contests.find((x) => { const R = M.d.rows.filter((r) => r.k === x.k && r.id); return R.length > 0 && R.filter((r) => ids.has(r.id)).length * 2 > R.length; });
    const k = old ? old.k : c.k;
    if (old) Object.assign(old, { name: old.name || c.name, team: c.team, link: old.link || c.link, legs: old.legs.length ? old.legs : c.legs }); else M.d.contests.push({ ...c });
    const oldById = new Map(M.d.rows.filter((r) => r.k === k && r.id).map((r) => [r.id, r]));
    M.d.rows = M.d.rows.filter((r) => r.k !== k).concat(rows.map((r) => {
      const o = r.id ? oldById.get(r.id) : null, legs = { ...r.legs };
      if (o) for (const lk of Object.keys(legs)) if (o.legs[lk] && o.legs[lk][0] === legs[lk][0] && o.legs[lk][1]) legs[lk] = [legs[lk][0], o.legs[lk][1], legs[lk][2], legs[lk][3]];
      return { ...r, k, legs };
    }));
    first = first || k;
  }
  M.d.source = M.d.source || 'import'; I.got = null; I.paste = ''; M.dirty = true; M.sg = null; M.tab = 'edit'; M.k = first;
  const d = _rxD(); if (d.toast) d.toast(_rxT('impUsed')); _rxDraw();
}

window._rsxmOpen = _rsxmOpen;
window._rsxmHtml = _rsxmHtml;

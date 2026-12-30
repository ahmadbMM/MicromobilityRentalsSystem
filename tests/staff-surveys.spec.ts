import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
import { toolTap } from './helpers/phone-tools';

// Surveys, the staff section (the user, 2026-12-07: "create a new survey section in the staff website to ask customers
// and all accounts to fill them ... i want you to visualize the results as much as possible and make me able to edit and
// customize and control the survey and its settings as much as possible"; migration 20261208100000).
// /surveys: the list, the editor (Questions, Texts, Settings, the phone preview), the Results. The functions and the
// surveys table are stubbed here as the migration answers them (scratchpad A-CONTRACT.md).

const J = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
type Row = Record<string, unknown>;
type Call = { fn: string; body: Row };
type Write = { method: string; url: string; body: Row };
const L = (en: string, ar = '') => ({ en, ar });
const O = (...ids: string[]) => ids.map((id) => ({ id, label: L('Option ' + id.slice(1).toUpperCase(), 'خيار ' + id.slice(1)) }));
const Q = (id: string, type: string, en: string, x: Row = {}) => ({ id, type, label: L(en, 'س ' + id), help: L(''), required: false, ...x });
const MEMBER = [
  Q('q1', 'single', 'What do you ride most?', { options: O('oa', 'ob', 'oc'), other: true, pnts: true }),
  Q('q2', 'multi', 'Which rides do you join?', { options: O('oa', 'ob', 'oc'), max: 2 }),
  Q('q3', 'scale', 'I feel part of the Community.', { min: 1, max: 5, lo: L('Disagree', 'لا أوافق'), hi: L('Agree', 'أوافق') }),
  Q('q4', 'nps', 'How likely are you to recommend us?'),
  Q('q5', 'long', 'Why?'),
  Q('n1', 'note', 'Almost done.'),
  Q('q6', 'stars', 'Rate the last ride'),
  Q('q7', 'number', 'Rides this month'),
  Q('q8', 'rank', 'Rank these', { options: O('oa', 'ob', 'oc') }),
  Q('qd', 'dropdown', 'Your branch', { options: O('oa', 'ob') }),
  Q('qy', 'yesno', 'Did you feel safe?', { pnts: true }),
];
const OTHER = [MEMBER[0], MEMBER[3], MEMBER[4], Q('qo', 'text', 'Your city')];
const survey = (o: Row = {}): Row => ({
  id: 7, status: 'open', featured: true, opens_at: '2026-12-01T06:00:00+00:00', closes_at: null, closed_at: null, audience: 'all', split: true, live: true,
  def: { title: L('Rider pulse', 'نبض الراكبين'), intro: L('Tell us'), thanks: L('Thanks'), card: {}, pop: {}, versions: { member: { questions: MEMBER }, other: { questions: OTHER } } },
  settings: { goal: 12, min_n: 2, warn_n: 30 }, created_by: 'Spec Staff', created_at: '2026-11-30T10:00:00+00:00', updated_at: '2026-12-01T05:00:00.123456+00:00', ...o,
});
const seg = (g: string, nat: string, age: string, member: boolean) => ({ g, nat, age, member, since: 2025 });
const R = (id: number, version: string, status: string, answers: Row, s: Row, lang: string, secs: number | null, sent: string | null): Row => ({
  id, version, status, answers, seg: s, lang, secs, started_at: '2026-12-01T07:00:00+00:00', updated_at: sent || '2026-12-03T09:00:00+00:00', submitted_at: sent, notice_v: '2026-12-08',
  customer_id: 'c' + id, name: 'Rider ' + id, phone: '050000000' + id,
});
const RESP = (): Row[] => [
  R(1, 'member', 'done', { q1: 'oa', q2: ['oa', 'ob'], q3: 5, q4: 10, q5: 'Great bikes and great routes', q6: 5, q7: 10, q8: ['oa', 'ob', 'oc'], qd: 'oa', qy: 'yes' }, seg('male', 'Saudi Arabia', '25-34', true), 'en', 60, '2026-12-01T08:00:00+00:00'),
  R(2, 'member', 'done', { q1: 'oa', q2: ['oa'], q3: 4, q4: 9, q5: 'Great routes', q6: 4, q7: 20, q8: ['ob', 'oa', 'oc'], qd: 'ob', qy: 'no' }, seg('male', 'Saudi Arabia', '25-34', true), 'ar', 120, '2026-12-01T09:00:00+00:00'),
  R(3, 'member', 'done', { q1: 'ob', q2: ['oc', 'ob'], q3: 3, q4: 7, q6: 3, q7: 30, q8: ['oa', 'oc'], qy: 'pnts' }, seg('female', 'Egypt', '35-44', true), 'en', 90, '2026-12-02T09:00:00+00:00'),
  R(4, 'member', 'partial', { q1: 'other', 'q1:o': 'Night rides', q2: ['oa'], q3: 1 }, seg('female', 'Egypt', '35-44', true), 'ar', null, null),
  R(5, 'member', 'done', { q1: 'pnts', q3: 2, q4: 3, q5: 'Bikes need service' }, seg('male', 'Saudi Arabia', '18-24', true), 'en', 30, '2026-12-04T09:00:00+00:00'),
  R(6, 'other', 'done', { q1: 'oa', q4: 10, q5: 'Love the routes', qo: 'Jeddah' }, seg('female', 'India', '25-34', false), 'en', 45, '2026-12-04T10:00:00+00:00'),
  R(7, 'other', 'done', { q1: 'ob', q4: 6, qo: 'Riyadh' }, seg('male', 'India', '25-34', false), 'hi', 75, '2026-12-04T11:00:00+00:00'),
  R(8, 'other', 'partial', { q1: 'oa' }, seg('male', 'Saudi Arabia', '45-54', false), 'ar', null, null),
];
const counts = (s: Row, rs: Row[]): Row => ({ ...s, n_done: rs.filter((r) => r.status === 'done').length, n_partial: rs.filter((r) => r.status !== 'done').length, n_member_done: 4, n_other_done: 2, n_seen: 50, n_opened: 20, last_at: '2026-12-04T11:00:00+00:00',
  days: rs.length ? { '2026-12-01': 2, '2026-12-02': 1, '2026-12-04': 3 } : {} });
type Db = { list: Row[]; resp: Record<number, Row[]>; calls: Call[]; writes: Write[]; peer?: boolean; anon?: boolean };
const newDb = (o: Partial<Db> = {}): Db => {
  const resp = { 7: RESP(), 8: [] as Row[] };
  return { list: [counts(survey(), resp[7]), counts(survey({ id: 8, status: 'draft', featured: false, opens_at: null, live: false, def: { title: L('Empty draft'), versions: { member: { questions: [] }, other: { questions: [] } } }, settings: {} }), [])], resp, calls: [], writes: [], ...o };
};
const calls = (db: Db, fn: string) => db.calls.filter((c) => c.fn === fn);
async function surveyDb(page: Page, db: Db) {
  await page.route(/\/rest\/v1\/rpc\/staff_survey_(list|results|response_delete|clear)\b/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1];
    let body: Row = {};
    try { body = route.request().postDataJSON() as Row; } catch { /* no body */ }
    db.calls.push({ fn, body });
    const ok = (v: unknown) => route.fulfill({ status: 200, headers: J, body: JSON.stringify(v) });
    if (fn === 'staff_survey_list') return ok(db.list);
    const id = Number(body.p_survey);
    if (fn === 'staff_survey_results') {
      const s = db.list.find((x) => x.id === id);
      if (!s) return ok(null);
      const rs = (db.resp[id] || []).map((r) => (db.anon ? { ...r, customer_id: null, name: null, phone: null } : r));
      return ok({ survey: db.anon ? { ...s, settings: { ...(s.settings as Row), anonymous: true } } : s, responses: rs, reach: { seen: 50, pop: 30, skip: 10, opened: 20, pop_opened: 12 }, eligible: { member: 40, other: 60 } });
    }
    if (fn === 'staff_survey_clear') { db.resp[id] = []; const s = db.list.find((x) => x.id === id); if (s) Object.assign(s, { n_done: 0, n_partial: 0, days: {} }); return ok({ ok: true, n: 8 }); }
    for (const k of Object.keys(db.resp)) { const i = db.resp[+k].findIndex((r) => r.id === body.p_id); if (i >= 0) { db.resp[+k].splice(i, 1); return ok({ ok: true, n: 1 }); } }
    return ok({ ok: false, error: 'gone' });
  });
  await page.route(/\/rest\/v1\/surveys\b/, async (route) => {
    const req = route.request(), url = decodeURIComponent(req.url()), m = req.method();
    if (m === 'GET') { const id = Number((/id=eq\.(\d+)/.exec(url) || [])[1]); const s = db.list.find((x) => x.id === id) || null; return route.fulfill({ status: 200, headers: J, body: JSON.stringify(req.headers()['accept']?.includes('vnd.pgrst.object') ? s : s ? [s] : []) }); }
    let body: Row = {};
    try { body = req.postDataJSON() as Row; } catch { /* a delete */ }
    db.writes.push({ method: m, url, body });
    if (m === 'POST') { const row = counts({ ...survey({ id: 20 + db.writes.length, created_at: '2026-12-08T10:00:00+00:00', updated_at: '2026-12-08T10:00:00.5+00:00', live: false }), ...body }, []); db.list.unshift(row); return route.fulfill({ status: 201, headers: J, body: JSON.stringify([row]) }); }
    const id = Number((/id=eq\.(\d+)/.exec(url) || [])[1]), s = db.list.find((x) => x.id === id);
    if (m === 'DELETE') { db.list = db.list.filter((x) => x.id !== id); return route.fulfill({ status: 200, headers: J, body: JSON.stringify(s ? [{ id }] : []) }); }
    if (db.peer || !s) return route.fulfill({ status: 200, headers: J, body: '[]' }); // a peer saved meanwhile: updated_at moved, no row matches
    Object.assign(s, body, { updated_at: '2026-12-08T11:00:00.9+00:00' });
    if (body.featured) db.list.forEach((x) => { if (x !== s) x.featured = false; }); // the database's trigger
    return route.fulfill({ status: 200, headers: J, body: JSON.stringify([s]) });
  });
}
async function staff(page: Page, db: Db, path = '/surveys') {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], site_content: [] });
  await surveyDb(page, db);
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
  await page.waitForFunction(`S.view==='staff'&&S.staffTab==='surveys'`);
}
const tab = (page: Page) => page.locator('#tab-surveys');
const card = (page: Page, id: number) => tab(page).locator(`.svs-row[data-sid="${id}"]`);
const qc = (page: Page, id: string) => tab(page).locator(`.svs-qc[data-q="${id}"]`);
const bars = (l: ReturnType<typeof qc>) => l.locator('> .svs-bars .svs-bar').evaluateAll((b) => b.map((x) => [x.querySelector('.svs-bar-l')!.textContent, x.querySelector('.svs-bar-v')!.textContent]));
const openResults = async (page: Page, id = 7) => { await card(page, id).locator('.svs-res').click(); await expect(tab(page).locator('.svs-tiles')).toBeVisible(); };
// the results' four views: sum (Summary), q (Questions), txt (Written answers), ppl (Answer sheets)
const view = async (page: Page, k: string) => { await tab(page).locator(`.svs-views [data-view="${k}"]`).click(); await expect(tab(page).locator(`.svs-view[data-view="${k}"]`)).toBeVisible(); };
// the numbers of one question as the page works them out, from the sheets on screen
const stat = (page: Page, id: string, ver = '') => page.evaluate(`(()=>{const C=_svs().cur,it=_svsQList(C.row).find(x=>x.q.id===${JSON.stringify(id)}),rows=_svsRows().q.filter(r=>it.vers.includes(r.version)&&(!${JSON.stringify(ver)}||r.version===${JSON.stringify(ver)}));const s=_svsStat(it.q,rows,it.q2);if(s.opts)s.opts=s.opts.map(o=>({id:o.id,n:o.n,pct:o.pct,avg:o.avg}));if(s.list)s.list=s.list.map(x=>x.txt);return JSON.parse(JSON.stringify(s));})()`) as Promise<Row>;

test.describe('@staff:surveys the Surveys section', () => {
  test('the section: a view of the Community desk under People, its address, its name, who opens it', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    await expect(tab(page).locator('h1.page-title')).toHaveText('Surveys');
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="surveys"]')).toHaveCount(0); // no rail button of its own since 2026-12-08: People's is lit
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="community"]')).toHaveAttribute('aria-current', 'page');
    await expect(tab(page).locator('#ppl-desk-nav [data-ppl-desk="surveys"]')).toHaveText('Surveys'); // no number
    await expect(tab(page).locator('#ppl-desk-nav [data-ppl-desk="surveys"]')).toHaveAttribute('aria-pressed', 'true');
    expect(new URL(page.url()).pathname).toBe('/people/surveys'); // the old /surveys opens it there
    const opens = (role: string) => page.evaluate(`(()=>{setStaffRole('${role}');const ok=_deskTabOk('surveys');setStaffRole('admin');return ok;})()`);
    for (const r of ['admin', 'manager', 'owner']) expect(await opens(r), r).toBe(true);
    for (const r of ['frontdesk', 'leader', 'mechanic', 'cashier', 'door', 'volunteer']) expect(await opens(r), r).toBe(false);
    expect(await page.evaluate(`JSON.stringify(_modSend(['cashier','surveys']))`)).toBe('["cashier","surveys"]'); // its own id: staff_set_access knows it (20261208100000)
    expect(await page.evaluate(`_sectionName('surveys')`)).toBe('Surveys');
    expect(await page.evaluate(`_staffSections().includes('surveys')&&STAFF_PATHS.surveys`)).toBe('surveys');
    await page.evaluate(`setLang('ar');setStaffTab('surveys')`); // the roles tried above left the section
    await expect(tab(page).locator('#ppl-desk-nav [data-ppl-desk="surveys"]')).toHaveText('الاستبيانات');
  });

  test('the list: state, Featured, answers, the line of answers per day, Copy link, Duplicate, Delete only when it holds no answers', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    const db = newDb();
    await staff(page, db);
    await expect(tab(page).locator('.svs-row')).toHaveCount(2);
    const a = card(page, 7);
    await expect(a.locator('.svs-name')).toHaveText('Rider pulse');
    await expect(a.locator('.svs-st')).toHaveText('Open');
    await expect(a.locator('.svs-feat')).toHaveText('Featured');
    await expect(a.locator('.svs-nums')).toContainText('6 sent');
    await expect(a.locator('.svs-nums')).toContainText('2 unfinished');
    await expect(a.locator('.svs-nums')).toContainText('12% of the 50 who saw it');
    await expect(a.locator('svg.svs-spark')).toHaveAttribute('aria-label', 'Answers per day, last 30 days: 6 in all, 3 on the busiest day');
    await expect(card(page, 8).locator('.svs-st')).toHaveText('Draft');
    await expect(card(page, 8).locator('svg.svs-spark')).toHaveCount(0);
    // status pills
    await tab(page).locator('.filter-pill', { hasText: 'Draft' }).click();
    await expect(tab(page).locator('.svs-row')).toHaveCount(1);
    await tab(page).locator('.filter-pill', { hasText: 'All' }).click();
    // the link is the booking app's /survey/<id>
    expect(await page.evaluate(`_svsUrl(7)`)).toMatch(/\/survey\/7$/);
    // a survey with answers is not deleted
    await a.locator('.svs-del').click();
    await expect(page.locator('.toast').last()).toContainText('Clear them in Results first');
    expect(db.writes).toHaveLength(0);
    // an empty one: a second tap
    const b = card(page, 8);
    await b.locator('.svs-del').click();
    await expect(b.locator('.svs-del')).toHaveText('Tap again');
    expect(db.writes).toHaveLength(0);
    await b.locator('.svs-del').click();
    await expect.poll(() => db.writes.length).toBe(1);
    expect(db.writes[0].method).toBe('DELETE');
    expect(db.writes[0].url).toContain('id=eq.8');
    await expect(tab(page).locator('.svs-row')).toHaveCount(1);
    // Duplicate: a draft copy, not featured, its own name
    await a.locator('.svs-dup').click();
    await expect.poll(() => db.writes.length).toBe(2);
    const dup = db.writes[1].body as { status: string; featured: boolean; def: { title: Row; versions: { member: { questions: Row[] } } } };
    expect(db.writes[1].method).toBe('POST');
    expect(dup.status).toBe('draft');
    expect(dup.featured).toBe(false);
    expect(dup.def.title.en).toBe('Rider pulse (copy)');
    expect(dup.def.versions.member.questions).toHaveLength(11);
    await expect(tab(page).locator('.svs-row')).toHaveCount(2);
    // Preview: the phone, in a centred pop-up
    await a.locator('.svs-prev').click();
    await expect(page.locator('#confirm-modal .svs-pop .svs-phone .svy-title')).toHaveText('Rider pulse');
    await page.locator('#confirm-modal .svs-pop [data-pv="lang-ar"]').click();
    await expect(page.locator('#confirm-modal .svs-phone')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('#confirm-modal .svs-phone .svy-title')).toHaveText('نبض الراكبين');
    await page.locator('#confirm-modal .svs-pop-h .x-close').click();
    await expect(page.locator('#confirm-modal .svs-pop')).toHaveCount(0);
  });

  test('a new survey from a starter: edit a question, reorder, two versions, copy between them, the preview, Save inserts', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    await tab(page).locator('.svs-new').click();
    await expect(page.locator('#confirm-modal .svs-tpl')).toHaveCount(4);
    await page.locator('#confirm-modal .svs-tpl[data-tpl="nps"]').click();
    await expect(tab(page).locator('.svs-ed-t')).toHaveText('How are we doing?');
    await expect(tab(page).locator('.svs-q')).toHaveCount(3);
    await expect(tab(page).locator('#svs-dirty')).toBeVisible(); // a new survey is unsaved work
    const ids = () => tab(page).locator('.svs-q').evaluateAll((q) => q.map((x) => (x as HTMLElement).dataset.qid));
    const [a, b, c] = await ids();
    // nothing is required by default; the starter's questions carry Arabic
    expect(await page.evaluate(`_svs().cur.d.def.versions.other.questions.every(q=>q.required===false&&q.label.ar)`)).toBe(true);
    // edit in place: the label repaints the row's name and the phone without redrawing the form
    await tab(page).locator(`.svs-q[data-qid="${a}"] .svs-q-t`).click();
    const en = tab(page).locator(`.svs-q[data-qid="${a}"] input[id$="-label-en"]`);
    await en.fill('Would you recommend MicroMobility?');
    await expect(en).toBeFocused();
    await expect(tab(page).locator(`.svs-q[data-qid="${a}"] .svs-q-lbl`)).toHaveText('Would you recommend MicroMobility?');
    await expect(tab(page).locator('#svs-pv .svy-box[data-mode="q"] .svy-q-l')).toContainText('Would you recommend MicroMobility?');
    await tab(page).locator(`.svs-q[data-qid="${a}"] .svs-sws input[id$="-required"]`).check();
    await expect(tab(page).locator('#svs-pv .svy-req')).toHaveText('Required');
    // move down, then back up
    await tab(page).locator(`.svs-q[data-qid="${a}"] [data-act="down"]`).click();
    expect(await ids()).toEqual([b, a, c]);
    await tab(page).locator(`.svs-q[data-qid="${a}"] [data-act="up"]`).click();
    expect(await ids()).toEqual([a, b, c]);
    // duplicate: a new id, never the old one
    await tab(page).locator(`.svs-q[data-qid="${c}"] [data-act="dup"]`).click();
    const four = await ids();
    expect(four).toHaveLength(4);
    expect(new Set(four).size).toBe(4);
    // delete on a second tap
    const d = four[3];
    await tab(page).locator(`.svs-q[data-qid="${d}"] [data-act="del"]`).click();
    expect(await ids()).toHaveLength(4);
    await tab(page).locator(`.svs-q[data-qid="${d}"] [data-act="del"]`).click();
    expect(await ids()).toEqual([a, b, c]);
    // add a question from the type picker (twelve types, each with its drawn miniature)
    await tab(page).locator('.svs-addq').click();
    await expect(page.locator('#confirm-modal .svs-type')).toHaveCount(12);
    await expect(page.locator('#confirm-modal .svs-type svg.svs-mini')).toHaveCount(12);
    await page.locator('#confirm-modal .svs-type[data-type="scale"]').click();
    const four2 = await ids();
    const s = four2[3];
    await tab(page).locator(`.svs-q[data-qid="${s}"] input[id$="-label-en"]`).fill('The bikes are well kept.');
    await tab(page).locator(`.svs-q[data-qid="${s}"] .svs-seg .filter-pill`, { hasText: '1–7' }).click();
    expect(await page.evaluate(`(()=>{const q=_svsQGet('other',${JSON.stringify(s)});return q.min+'-'+q.max;})()`)).toBe('1-7');
    // shown only if: an earlier question and a number
    await tab(page).locator(`.svs-q[data-qid="${s}"] .svs-if select`).first().selectOption(a!);
    await tab(page).locator(`.svs-q[data-qid="${s}"] .svs-ifn select`).selectOption('lte');
    await tab(page).locator(`.svs-q[data-qid="${s}"] .svs-ifn input`).fill('6');
    expect(await page.evaluate(`JSON.stringify(_svsQGet('other',${JSON.stringify(s)}).show_if)`)).toBe(JSON.stringify({ q: a, lte: 6 }));
    // two versions: the members' list starts as a copy (same ids, so the results compare), then each is its own
    await tab(page).locator('#svs-split').check();
    await expect(tab(page).locator('.svs-vers [data-ver="member"]')).toHaveAttribute('aria-pressed', 'true');
    expect(await ids()).toEqual(four2);
    await tab(page).locator(`.svs-q[data-qid="${b}"] [data-act="del"]`).click();
    await tab(page).locator(`.svs-q[data-qid="${b}"] [data-act="del"]`).click();
    expect(await ids()).toEqual([a, c, s]);
    await tab(page).locator('.svs-vers [data-ver="other"]').click();
    expect(await ids()).toEqual(four2);
    // copy one question to the other version (same id), and all from the other (second tap, this list is not empty)
    await tab(page).locator('.svs-vers [data-ver="member"]').click();
    await tab(page).locator('.svs-addq').click();
    await page.locator('#confirm-modal .svs-type[data-type="yesno"]').click();
    const y = (await ids())[3];
    await tab(page).locator(`.svs-q[data-qid="${y}"] [data-act="copy"]`).click();
    expect(await page.evaluate(`_svs().cur.d.def.versions.other.questions.map(q=>q.id)`)).toEqual([...four2, y]);
    await tab(page).locator('.svs-copyall').click();
    await expect(tab(page).locator('.svs-copyall')).toHaveText('Tap again');
    await tab(page).locator('.svs-copyall').click();
    expect(await ids()).toEqual([...four2, y]);
    // the preview: as a member or everyone else, English or Arabic, the survey, the home card, the pop-up
    await tab(page).locator('#svs-pvbar [data-pv="mode-card"]').click();
    await expect(tab(page).locator('#svs-pv .svy-card')).toContainText('How are we doing?');
    await expect(tab(page).locator('#svs-pv .svy-card')).toContainText('5 questions · about 2 min');
    await tab(page).locator('#svs-pvbar [data-pv="mode-pop"]').click();
    await expect(tab(page).locator('#svs-pv .svy-pop')).toContainText('Not now');
    await tab(page).locator('#svs-pvbar [data-pv="lang-ar"]').click();
    await expect(tab(page).locator('#svs-pv .svs-phone')).toHaveAttribute('dir', 'rtl');
    // Texts: English and Arabic side by side
    await tab(page).locator('.svs-tabs [data-tab="texts"]').click();
    await tab(page).locator('#svs-def-intro-en').fill('Two minutes of your time.');
    await tab(page).locator('#svs-def-intro-ar').fill('دقيقتان من وقتك.');
    await expect(tab(page).locator('#svs-def-card-kick-en')).toHaveAttribute('placeholder', 'Survey');
    // Save: one insert, the draft as the database keeps it
    await tab(page).locator('.svs-save').click();
    await expect.poll(() => db.writes.length).toBe(1);
    const w = db.writes[0], body = w.body as { status: string; split: boolean; def: { intro: Row; versions: Record<string, { questions: Row[] }> }; settings: Row };
    expect(w.method).toBe('POST');
    expect(body.status).toBe('draft');
    expect(body.split).toBe(true);
    expect(body.def.intro).toEqual({ en: 'Two minutes of your time.', ar: 'دقيقتان من وقتك.' });
    expect(body.def.versions.member.questions.map((q) => q.id)).toEqual([...four2, y]);
    const sq = body.def.versions.member.questions[3];
    expect(sq).toMatchObject({ id: s, type: 'scale', min: 1, max: 7, required: false, show_if: { q: a, lte: 6 } });
    expect(body.def.versions.member.questions[0].required).toBe(true);
    expect(body.settings).toMatchObject({ popup: true, pop_when: 'home', pop_again_days: 0, layout: 'steps', progress: 'count', back: true, anonymous: false, autosave: true, min_n: 5, warn_n: 30, est_min: null, goal: null });
    expect(body).not.toHaveProperty('updated_at'); // the database's own stamp
    await expect(tab(page).locator('#svs-dirty')).toBeHidden();
    await expect(page.locator('.toast').last()).toContainText('Survey created');
    await expect(tab(page).locator('.svs-tabs [data-tab="results"]')).toHaveCount(1); // a saved survey has results
  });

  test('settings: Open lists what is missing and asks a second tap, Featured says which survey it replaces, every setting is saved over the stamp it was read with; a peer’s save is said', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    // the empty draft cannot open
    await card(page, 8).locator('.svs-open').click();
    await tab(page).locator('.svs-tabs [data-tab="settings"]').click();
    await tab(page).locator('.svs-status [data-st="open"]').click();
    await expect(tab(page).locator('.svs-miss li')).toHaveText(['There are no questions.']);
    expect(await page.evaluate(`_svs().cur.d.status`)).toBe('draft');
    // what is missing, by name (pure)
    const miss = (d: string) => page.evaluate(`JSON.stringify(_svsMissing(${d}).map(m=>m.k+(m.ver?':'+m.ver:'')))`);
    const q = `{id:'q1',type:'text',label:{en:'A'}}`;
    expect(await miss(`{split:true,audience:'all',def:{title:{en:''},versions:{member:{questions:[${q}]},other:{questions:[]}}}}`)).toBe('["title","other"]');
    expect(await miss(`{split:false,def:{title:{en:'T'},versions:{member:{questions:[]},other:{questions:[{id:'q2',type:'single',label:{en:'B'},options:[{id:'oa',label:{en:'x'}}]}]}}}}`)).toBe('["opts:other"]');
    expect(await miss(`{split:false,def:{title:{en:'T'},versions:{member:{questions:[]},other:{questions:[${q}]}}}}`)).toBe('[]');
    // Featured on the draft: the one it would replace is named
    await tab(page).locator('#svs-featured').check();
    await expect(tab(page).locator('label[for="svs-featured"]')).toContainText('Replaces "Rider pulse" on the home when saved.');
    await tab(page).locator('#svs-featured').uncheck();
    // leaving with unsaved work asks
    await tab(page).locator('#svs-settings-goal').fill('40');
    await tab(page).locator('.svs-back').click();
    await expect(page.locator('#confirm-modal .confirm-box')).toContainText('Leave without saving');
    await page.locator('#confirm-modal .btn-secondary').click();
    await expect(tab(page).locator('.svs-ed-t')).toHaveText('Empty draft');
    await page.locator('#confirm-modal').evaluate(() => 0);
    await tab(page).locator('.svs-back').click();
    await page.locator('#confirm-modal .btn-red').click();
    await expect(tab(page).locator('.svs-row')).toHaveCount(2);
    // the open survey: every setting
    await card(page, 7).locator('.svs-open').click();
    await tab(page).locator('.svs-tabs [data-tab="settings"]').click();
    await expect(tab(page).locator('.svs-status [data-st="open"]')).toHaveAttribute('aria-pressed', 'true');
    await tab(page).locator('.svs-status [data-st="closed"]').click();
    await tab(page).locator('.svs-status [data-st="open"]').click(); // back to open: nothing missing, a second tap
    await expect(tab(page).locator('.svs-status [data-st="open"]')).toHaveText('Tap again to open');
    expect(await page.evaluate(`_svs().cur.d.status`)).toBe('closed');
    await tab(page).locator('.svs-status [data-st="open"]').click();
    expect(await page.evaluate(`_svs().cur.d.status`)).toBe('open');
    await tab(page).locator('#svs-audience').selectOption('members');
    await tab(page).locator('#svs-closes-at').fill('2026-12-20T21:00');
    await tab(page).locator('#svs-settings-popup').uncheck();
    await expect(tab(page).locator('#svs-settings-signed-out')).toHaveCount(0); // never before sign-in (2026-12-22): no switch
    await tab(page).locator('#svs-settings-card-after').check();
    await tab(page).locator('#svs-settings-outcome-card').check();
    await tab(page).locator('#svs-settings-pop-when').selectOption('after_booking');
    await tab(page).locator('#svs-settings-pop-again-days').fill('7');
    await tab(page).locator('#svs-settings-accent').selectOption('blue');
    await tab(page).locator('#svs-settings-layout').selectOption('page');
    await tab(page).locator('#svs-settings-progress').selectOption('bar');
    await tab(page).locator('#svs-settings-est-min').fill('3');
    await tab(page).locator('#svs-settings-back').uncheck();
    await tab(page).locator('#svs-settings-autosave').uncheck();
    await tab(page).locator('#svs-settings-allow-edit').check();
    await tab(page).locator('#svs-settings-anonymous').check();
    await tab(page).locator('#svs-settings-goal').fill('200');
    await tab(page).locator('#svs-settings-min-n').fill('8');
    await tab(page).locator('#svs-settings-warn-n').fill('25');
    await tab(page).locator('.svs-save').click();
    await expect.poll(() => db.writes.length).toBe(1);
    const w = db.writes[0];
    expect(w.method).toBe('PATCH');
    expect(w.url).toContain('id=eq.7');
    expect(w.url).toContain('updated_at=eq.2026-12-01T05:00:00.123456+00:00'); // over the stamp it was read with
    expect(w.body).toMatchObject({ status: 'open', featured: true, audience: 'members', split: true, closes_at: '2026-12-20T18:00:00.000Z',
      settings: { popup: false, card_after: true, outcome_card: true, pop_when: 'after_booking', pop_again_days: 7, accent: 'blue', layout: 'page', progress: 'bar', est_min: 3, back: false, autosave: false, allow_edit: true, anonymous: true, goal: 200, min_n: 8, warn_n: 25 } });
    await expect(page.locator('.toast').last()).toContainText('Survey saved: Rider pulse');
    // the next save goes over the NEW stamp; a peer's save meanwhile writes nothing and is said
    db.peer = true;
    await tab(page).locator('#svs-settings-goal').fill('300');
    await tab(page).locator('.svs-save').click();
    await expect.poll(() => db.writes.length).toBe(2);
    expect(db.writes[1].url).toContain('updated_at=eq.2026-12-08T11:00:00.9+00:00');
    await expect(tab(page).locator('.svs-peer')).toContainText('Someone else saved this survey meanwhile');
    await expect(tab(page).locator('#svs-dirty')).toBeVisible(); // the draft is still here
  });

  test('a condition the save would drop is said: the advice names it, the mark follows it, and a move above its question asks first (full review 2026-12-22)', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    const q = (id: string, type: string, x = '') => `{id:'${id}',type:'${type}',label:{en:'L ${id}',ar:'س'},required:false${x}}`;
    const L = (qs: string[]) => `[${qs.join(',')}]`;
    const ok = (qs: string[], i: number) => page.evaluate(`(()=>{const L=${L(qs)};return _svsIfOk(L[${i}],L);})()`);
    expect(await ok([q('a', 'yesno'), q('b', 'long', `,show_if:{q:'a',any:['yes']}`)], 1)).toBe(true);
    expect(await ok([q('a', 'yesno'), q('b', 'long', `,show_if:{q:'a',any:[]}`)], 1)).toBe(false);     // no answer ticked
    expect(await ok([q('a', 'nps'), q('b', 'long', `,show_if:{q:'a'}`)], 1)).toBe(false);              // no number typed
    expect(await ok([q('a', 'nps'), q('b', 'long', `,show_if:{q:'a',lte:6}`)], 1)).toBe(true);
    expect(await ok([q('b', 'long', `,show_if:{q:'a',any:['yes']}`), q('a', 'yesno')], 0)).toBe(false); // its question is below it
    expect(await page.evaluate(`JSON.stringify(_svsChecks({split:false,settings:{},def:{versions:{member:{questions:[]},other:{questions:${L([q('a', 'nps'), q('b', 'long', `,show_if:{q:'a'}`)])}}}}}).map(c=>c.k+':'+c.i))`)).toContain('cond:2');
    expect(await page.evaluate(`_svsPct(12,Math.max(8,0,12+1))<=100`)).toBe(true);
    expect(await page.evaluate(`[_jsonbLen({a:'x',b:[1,2]}),_jsonbLen({a:'س'})]`)).toEqual(['{"a": "x", "b": [1, 2]}'.length, 11]); // as jsonb::text, in bytes (the Arabic letter is two)
  });

  test('the editor’s advice names the question; a type change on a survey with answers warns first', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    const ck = (d: string) => page.evaluate(`JSON.stringify(_svsChecks(${d}).map(c=>c.k+(c.i?':'+c.i:'')))`);
    const q = (id: string, type: string, x = '') => `{id:'${id}',type:'${type}',label:{en:'L ${id}',ar:'س'},required:false${x}}`;
    const d = (qs: string[], x = '') => `{split:false,settings:{${x}},def:{versions:{member:{questions:[]},other:{questions:[${qs.join(',')}]}}}}`;
    expect(await ck(d([q('a', 'yesno'), q('b', 'long')]))).toBe('[]');
    expect(await ck(d(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => q(k, 'yesno'))))).toBe('["many"]'); // 8 taps = 2 minutes: not long
    expect(await ck(d(['a', 'b', 'c'].map((k) => q(k, 'text'))))).toBe('["long","textlast:1","textlast:2"]'); // 3 written = 3 minutes
    expect(await ck(d(['a', 'b', 'c'].map((k) => q(k, 'text'))).replace('settings:{}', 'settings:{est_min:2}'))).toBe('["textlast:1","textlast:2"]');
    expect(await ck(d([q('a', 'yesno', ',required:true').replace('required:false,', ''), q('b', 'yesno').replace('required:false', 'required:true')]))).toBe('["req"]');
    expect(await ck(d([q('a', 'single', `,options:[${[1, 2, 3, 4, 5, 6, 7, 8].map((i) => `{id:'o${i}',label:{en:'x',ar:'ص'}}`).join(',')}]`)]))).toBe('["opts:1"]');
    expect(await ck(d([q('a', 'scale')]))).toBe('["labels:1"]');
    expect(await ck(d([q('a', 'scale', `,lo:{en:'Bad'},hi:{en:'Good'}`)]))).toBe('[]');
    expect(await ck(d([`{id:'a',type:'yesno',label:{en:'Was it fast and friendly?',ar:'س'}}`]))).toBe('["and:1"]');
    expect(await ck(d([`{id:'a',type:'yesno',label:{en:'Fast?',ar:''}}`]))).toBe('["ar:1"]');
    expect(await ck(d([q('a', 'nps'), q('b', 'yesno')]))).toBe('["npswhy:1"]');
    expect(await ck(d([q('a', 'nps'), q('b', 'long'), q('c', 'yesno')]))).toBe('[]'); // the why after the score is where it belongs
    // the minutes riders are told: a minute per four taps and one per written answer, at least one
    expect(await page.evaluate(`[_svsEst([]),_svsEst([{id:'a',type:'yesno'}]),_svsEst([1,2,3,4,5].map(i=>({id:'q'+i,type:'single'}))),_svsEst([{id:'a',type:'nps'},{id:'b',type:'long'},{id:'n',type:'note'}])]`)).toEqual([1, 1, 2, 2]);
    // show_if
    expect(await page.evaluate(`[_svsShown({show_if:{q:'a',any:['x']}},{a:'x'}),_svsShown({show_if:{q:'a',any:['x']}},{a:['y','x']}),_svsShown({show_if:{q:'a',any:['x']}},{a:'y'}),_svsShown({show_if:{q:'a',lte:6}},{a:6}),_svsShown({show_if:{q:'a',lte:6}},{a:7}),_svsShown({show_if:{q:'a',gte:9}},{}),_svsShown({},{})]`)).toEqual([true, true, false, true, false, false, true]);
    // on screen: the list under the questions
    await card(page, 7).locator('.svs-open').click();
    await expect(tab(page).locator('#svs-checks .svs-ck[data-ck="many"]')).toContainText('more than 7 questions');
    await expect(tab(page).locator('#svs-checks .svs-ck[data-ck="many"]')).toContainText('Community members');
    await expect(tab(page).locator('#svs-checks .svs-ck[data-ck="npswhy"]')).toHaveCount(0); // each score is followed by its why
    // a type change with answers in: asked first, nothing changes until confirmed
    await tab(page).locator('.svs-q[data-qid="q1"] .svs-q-t').click();
    await tab(page).locator('.svs-q[data-qid="q1"] select[id$="-type"]').selectOption('multi');
    await expect(page.locator('#confirm-modal .confirm-box')).toContainText('already has 8 answers');
    expect(await page.evaluate(`_svsQGet('member','q1').type`)).toBe('single');
    await page.locator('#confirm-modal .btn-red').click();
    expect(await page.evaluate(`_svsQGet('member','q1').type`)).toBe('multi');
    expect(await page.evaluate(`_svsQGet('member','q1').options.map(o=>o.id)`)).toEqual(['oa', 'ob', 'oc']); // the options stay
    // removing an option warns the same way
    await tab(page).locator('.svs-q[data-qid="q1"] .svs-opt[data-oid="oc"] .svs-ib').last().click();
    await expect(page.locator('#confirm-modal .confirm-box')).toContainText('already has 8 answers');
    await page.locator('#confirm-modal .btn-secondary').click();
    expect(await page.evaluate(`_svsQGet('member','q1').options.length`)).toBe(3);
  });

  test('results: the tiles, the funnel, answers per day, and every question type’s numbers', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    await openResults(page);
    expect(calls(db, 'staff_survey_results')[0].body).toEqual({ p_survey: 7 });
    const tile = (k: string) => tab(page).locator(`.svs-tile[data-tile="${k}"]`);
    await expect(tile('done').locator('b')).toHaveText('6');
    await expect(tile('done')).toContainText('small sample'); // under 30 answers
    await expect(tile('rate').locator('b')).toHaveText('6%'); // 6 of the 100 accounts asked
    await expect(tile('rate')).toContainText('of 100 accounts asked');
    await expect(tile('completion').locator('b')).toHaveText('75%'); // 6 of 8 who started
    await expect(tile('median').locator('b')).toHaveText('1:08'); // 30 45 60 75 90 120 -> 67.5 s
    await expect(tile('split').locator('b')).toHaveText('4 / 2');
    await expect(tile('goal').locator('b')).toHaveText('50%'); // 6 of 12
    await expect(tab(page).locator('.svs-bench')).toContainText('15%');
    // the funnel, each step with its number and share of the first
    expect(await bars(tab(page).locator('.svs-funnel'))).toEqual([['Saw the card or pop-up', '50 · 100%'], ['Opened it', '20 · 40%'], ['Started', '8 · 16%'], ['Sent', '6 · 12%']]);
    await expect(tab(page).locator('.svs-popline')).toHaveText('The pop-up reached 30: 12 tapped Start, 10 tapped Not now.');
    // answers per day (Riyadh days), every day in between, the opening day marked
    expect(await page.evaluate(`JSON.stringify(_svsDays(_svsRows().all,_svs().cur.row).map(d=>[d.d,d.n,d.open]))`)).toBe(JSON.stringify([['2026-12-01', 2, true], ['2026-12-02', 1, false], ['2026-12-03', 0, false], ['2026-12-04', 3, false]]));
    await expect(tab(page).locator('.svs-days .svs-col')).toHaveCount(4);
    await expect(tab(page).locator('.svs-days .svs-col-mark .svs-col-m')).toHaveText('Opened');
    // drop-off: who reached and who answered each question, unfinished sheets counted
    expect(await page.evaluate(`JSON.stringify(['q1','q4','q5','qo'].map(k=>[_svs().cur._drop[k].reached,_svs().cur._drop[k].answered]))`)).toBe(JSON.stringify([[8, 8], [8, 6], [6, 4], [2, 2]]));
    await expect(tab(page).locator('.svs-drop .svs-bar-v').nth(3)).toHaveText('6 answered of 8 who reached it');
    await view(page, 'q');
    // one choice: sorted by count, Prefer not to say out of the percentages, Other's words listed
    expect(await stat(page, 'q1')).toMatchObject({ n: 8, base: 7, pnts: 1, other: ['Night rides'], opts: [{ id: 'oa', n: 4, pct: 57.1 }, { id: 'ob', n: 2, pct: 28.6 }, { id: 'other', n: 1, pct: 14.3 }, { id: 'oc', n: 0, pct: 0 }] });
    expect(await bars(qc(page, 'q1'))).toEqual([['Option A', '57% · 4'], ['Option B', '29% · 2'], ['Other', '14% · 1'], ['Option C', '0% · 0']]);
    await expect(qc(page, 'q1').locator('> .svs-pnts')).toHaveText('Prefer not to say: 1 (not in the percentages)');
    await expect(qc(page, 'q1').locator('.svs-others li')).toHaveText([/^Night rides\s*Rider 4/]); // with who wrote it
    // bars start at zero: the widest is its own share of the track
    expect(await qc(page, 'q1').locator('> .svs-bars .svs-bar-t i').first().evaluate((i) => (i as HTMLElement).style.getPropertyValue('--w'))).toBe('57.1%');
    // the table alternative
    await qc(page, 'q1').locator('> .svs-numt summary').click();
    await expect(qc(page, 'q1').locator('> .svs-numt tbody tr').first()).toHaveText(/Option A\s*4\s*57.1%/);
    // several choices: share of the people who answered
    expect(await stat(page, 'q2')).toMatchObject({ base: 4, opts: [{ id: 'oa', n: 3, pct: 75 }, { id: 'ob', n: 2, pct: 50 }, { id: 'oc', n: 1, pct: 25 }] });
    // scale: the distribution with the mean, median, top and bottom two; a diverging bar centred on the midpoint
    expect(await stat(page, 'q3')).toMatchObject({ n: 5, lo: 1, hi: 5, mean: 3, median: 3, top2: 40, bot2: 40, neg: 40, neu: 20, pos: 40, dist: [{ v: 1, n: 1, pct: 20 }, { v: 2, n: 1, pct: 20 }, { v: 3, n: 1, pct: 20 }, { v: 4, n: 1, pct: 20 }, { v: 5, n: 1, pct: 20 }] });
    await expect(qc(page, 'q3').locator('.svs-stack.svs-div')).toHaveCount(1);
    expect(await qc(page, 'q3').locator('.svs-stack > span').evaluateAll((s) => s.map((x) => [x.className, (x as HTMLElement).style.getPropertyValue('--w')]))).toEqual([['svs-stack-pad', '25%'], ['svs-seg-neg', '10%'], ['svs-seg-neg svs-pale', '10%'], ['svs-seg-neu', '10%'], ['svs-seg-pos svs-pale', '10%'], ['svs-seg-pos', '10%']]);
    // a pale segment (the answers next to the middle) takes dark figures in the light theme, a strong one keeps white
    const ink = (sel: string) => qc(page, 'q3').locator(`.svs-stack > ${sel} b`).evaluate((b) => getComputedStyle(b).color);
    expect(await ink('.svs-pale.svs-seg-pos')).not.toBe('rgb(255, 255, 255)');
    expect(await ink('.svs-seg-pos:not(.svs-pale)')).toBe('rgb(255, 255, 255)');
    await expect(qc(page, 'q3').locator('.svs-legend li').first()).toContainText('1 Disagree');
    await expect(qc(page, 'q3').locator('.svs-facts')).toContainText('Top two');
    // nps: promoters, passives, detractors and the score
    expect(await stat(page, 'q4')).toMatchObject({ n: 6, prom: 3, pass: 1, det: 2, score: 17, mean: 7.5, median: 8 });
    await expect(qc(page, 'q4').locator('.svs-legend li')).toHaveText([/Detractors \(0 to 6\)\s*33% · 2/, /Passives \(7 to 8\)\s*17% · 1/, /Promoters \(9 to 10\)\s*50% · 3/]);
    await expect(qc(page, 'q4').locator('.svs-facts div').first()).toHaveText(/NPS\s*17/);
    await expect(qc(page, 'q4').locator('.svs-bars-num .svs-bar')).toHaveCount(11); // 0 to 10
    // text: newest first, the words said most (stop words out), a search
    const tx = await stat(page, 'q5');
    expect(tx.list).toEqual(['Love the routes', 'Bikes need service', 'Great routes', 'Great bikes and great routes']);
    expect(tx.words).toEqual([{ w: 'routes', n: 3 }, { w: 'bikes', n: 2 }, { w: 'great', n: 2 }]);
    expect(await page.evaluate(`JSON.stringify(_svsWords(['الدراجات ممتازة جداً','الدراجات في حالة ممتازة','خدمة سريعة']))`)).toBe(JSON.stringify([{ w: 'الدراجات', n: 2 }, { w: 'ممتازة', n: 2 }]));
    await qc(page, 'q5').locator('.svs-tq').fill('service');
    await expect(qc(page, 'q5').locator('.svs-texts li')).toHaveCount(1);
    await qc(page, 'q5').locator('.svs-words .filter-pill', { hasText: 'routes' }).click();
    await expect(qc(page, 'q5').locator('.svs-texts li')).toHaveCount(3);
    // stars, number, ranking, dropdown, yes or no
    expect(await stat(page, 'q6')).toMatchObject({ n: 3, mean: 4, median: 4, top2: 66.7, bot2: 0 });
    const num = await stat(page, 'q7') as { hist: { n: number }[] };
    expect(num).toMatchObject({ n: 3, min: 10, max: 30, mean: 20, median: 20 });
    expect(num.hist.map((h) => h.n)).toEqual([1, 0, 0, 1, 0, 1]);
    expect(await page.evaluate(`JSON.stringify(_svsHist([1,2,2,4]))`)).toBe(JSON.stringify([{ lo: 1, hi: 1, n: 1 }, { lo: 2, hi: 2, n: 2 }, { lo: 3, hi: 3, n: 0 }, { lo: 4, hi: 4, n: 1 }]));
    expect(await stat(page, 'q8')).toMatchObject({ n: 3, opts: [{ id: 'oa', n: 3, avg: 1.33 }, { id: 'ob', n: 2, avg: 1.5 }, { id: 'oc', n: 3, avg: 2.67 }] });
    expect(await bars(qc(page, 'q8'))).toEqual([['Option A', 'place 1.33 · 3'], ['Option B', 'place 1.5 · 2'], ['Option C', 'place 2.67 · 3']]);
    expect(await stat(page, 'qd')).toMatchObject({ base: 2, opts: [{ id: 'oa', n: 1, pct: 50 }, { id: 'ob', n: 1, pct: 50 }] });
    expect(await stat(page, 'qy')).toMatchObject({ n: 3, base: 2, pnts: 1, opts: [{ id: 'yes', n: 1, pct: 50 }, { id: 'no', n: 1, pct: 50 }] });
    await expect(qc(page, 'qo').locator('.svs-qc-m')).toContainText('Everyone else'); // asked in one version only
    await expect(tab(page).locator('.svs-qc[data-q="n1"]')).toHaveCount(0); // a note takes no answer
    // every mean and percentage from fewer than 30 answers is marked
    await expect(qc(page, 'q4').locator('.svs-qc-m .svs-small')).toHaveText('small sample');
  });

  test('compare: versions side by side by default, Split by, small groups folded under min_n, the language note; filters and unfinished answers', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    await openResults(page);
    await view(page, 'q');
    // a question asked in both versions: members beside everyone else, the same option order as the whole
    const cmp = qc(page, 'q1').locator('.svs-cmp');
    await expect(cmp).toHaveAttribute('data-by', 'version');
    await expect(cmp.locator('.svs-sm h4')).toHaveText([/Community members\s*n=5/, /Everyone else\s*n=3/]);
    expect(await cmp.locator('.svs-sm').first().locator('.svs-bar').evaluateAll((b) => b.map((x) => [x.querySelector('.svs-bar-l')!.textContent, x.querySelector('.svs-bar-v')!.textContent]))).toEqual([['Option A', '50% · 2'], ['Option B', '25% · 1'], ['Other', '25% · 1'], ['Option C', '0% · 0']]);
    await expect(qc(page, 'q2').locator('.svs-cmp')).toHaveCount(0); // members only: nothing to compare by default
    await expect(qc(page, 'q4').locator('.svs-cmp .svs-sm')).toHaveCount(2);
    await expect(qc(page, 'q4').locator('.svs-cmp .svs-sm').first().locator('.svs-facts div').first()).toHaveText(/NPS\s*25/); // members 10 9 7 3
    // the groups (pure): largest first, a group under min_n folded into one, the top eight nationalities
    const groups = (by: string, n: number) => page.evaluate(`JSON.stringify(_svsGroups(_svsRows().q,'${by}',${n}).map(g=>[g.k,g.n,g.of||0]))`);
    expect(await groups('nat', 2)).toBe(JSON.stringify([['Saudi Arabia', 4, 0], ['Egypt', 2, 0], ['India', 2, 0]]));
    expect(await groups('nat', 3)).toBe(JSON.stringify([['Saudi Arabia', 4, 0], ['~few', 4, 2]]));
    expect(await groups('version', 1)).toBe(JSON.stringify([['member', 5, 0], ['other', 3, 0]]));
    expect(await groups('age', 1)).toBe(JSON.stringify([['18-24', 1, 0], ['25-34', 4, 0], ['35-44', 2, 0], ['45-54', 1, 0]]));
    expect(await page.evaluate(`_svsGroups(Array.from({length:30},(_, i)=>({seg:{nat:'N'+(i%10)}})),'nat',1).map(g=>g.k).join()`)).toBe('N0,N1,N2,N3,N4,N5,N6,N7,~few');
    // Split by gender (min_n 2 on this survey); on a phone the choices are in Filters
    const inFilters = !(await tab(page).locator('#svs-rv-by').isVisible());
    if (inFilters) await tab(page).locator('.svs-rbar .f-show').click();
    await tab(page).locator('#svs-rv-by').selectOption('g');
    await expect(qc(page, 'q1').locator('.svs-cmp .svs-sm h4')).toHaveText([/Male\s*n=5/, /Female\s*n=3/]);
    // by language: ar 3, en 4 answered q1, hi 1 is too few; the note about languages
    await tab(page).locator('#svs-rv-by').selectOption('lang');
    await expect(qc(page, 'q1').locator('.svs-cmp .svs-sm h4')).toHaveText([/English\s*n=4/, /العربية\s*n=3/]);
    await expect(qc(page, 'q1').locator('.svs-fewline')).toHaveText('Other groups (too few to compare): 1 answer, under 2 each.');
    await expect(qc(page, 'q1').locator('.svs-langnote')).toContainText('differently from one language to another');
    await tab(page).locator('#svs-rv-by').selectOption('none');
    await expect(tab(page).locator('.svs-cmp')).toHaveCount(0);
    // 100% stacked instead of centred
    await tab(page).locator('#svs-rv-full').check();
    await expect(qc(page, 'q3').locator('.svs-stack.svs-div')).toHaveCount(0);
    expect(await qc(page, 'q3').locator('.svs-stack > span').first().evaluate((x) => (x as HTMLElement).style.getPropertyValue('--w'))).toBe('20%');
    // unfinished answers are in by default; without them q1 has 6 sheets
    await tab(page).locator('#svs-rv-inc').uncheck();
    expect(await stat(page, 'q1')).toMatchObject({ n: 6, base: 5, pnts: 1 });
    await tab(page).locator('#svs-rv-inc').check();
    // the filters sit behind the Filters button
    const fbtn = tab(page).locator('.svs-rbar .f-show');
    if (inFilters) await fbtn.click(); // closed again
    await expect(fbtn).toHaveAttribute('aria-expanded', 'false');
    await expect(tab(page).locator('#fm-svsr')).not.toHaveClass(/open/);
    await fbtn.click();
    await tab(page).locator('#fm-svsr select[aria-label="Gender"]').selectOption('female');
    await expect(tab(page).locator('.svs-rbar .f-show')).toContainText('(1)');
    await view(page, 'sum');
    await expect(tab(page).locator('.svs-tile[data-tile="done"] b')).toHaveText('2');
    await view(page, 'ppl');
    await expect(tab(page).locator('.svs-resp .svs-r')).toHaveCount(3);
    await tab(page).locator('#fm-svsr select[aria-label="Status"]').selectOption('done');
    await expect(tab(page).locator('.svs-resp .svs-r')).toHaveCount(2);
    await tab(page).locator('.svs-rbar .f-clr').click();
    await expect(tab(page).locator('.svs-resp .svs-r')).toHaveCount(8);
    expect(await page.evaluate(`[_svsFilter(_svsRes().responses,{ver:'other'}).length,_svsFilter(_svsRes().responses,{from:'2026-12-02',to:'2026-12-03'}).length,_svsFilter(_svsRes().responses,{nat:'India',lang:'hi'}).length,_svsFilter(_svsRes().responses,{age:'25-34'}).length]`)).toEqual([3, 3, 1, 4]);
  });

  test('answer sheets: the name opens the account, a sheet reads every answer, Delete on a second tap, Clear all by typing; the exports', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    await openResults(page);
    await view(page, 'ppl');
    const rows = tab(page).locator('.svs-resp .svs-r');
    await expect(rows).toHaveCount(8);
    await expect(rows.first().locator('.svs-who')).toContainText('Rider 1');
    await expect(rows.first().locator('.svs-who')).toContainText('0500000001');
    expect(await rows.first().locator('.svs-who').getAttribute('data-on-click')).toBe('["openAccountHistory","c1"]');
    // the sheet
    await tab(page).locator('.svs-r[data-rid="4"] .svs-r-open').click();
    const sheet = page.locator('#confirm-modal .svs-pop');
    await expect(sheet.locator('#svs-pop-t')).toHaveText('Rider 4');
    await expect(sheet.locator('.svs-sheet div').first()).toHaveText(/1\. What do you ride most\?\s*Other: Night rides/);
    await expect(sheet.locator('.svs-sheet div').nth(1)).toContainText('Option A');
    await expect(sheet.locator('.svs-sheet div').nth(3)).toContainText('No answer');
    await sheet.locator('.x-close').click();
    expect(await page.evaluate(`(()=>{const C=_svs().cur,r=_svsRes().responses[0],q=id=>C.row.def.versions.member.questions.find(x=>x.id===id);return [_svsAnsTxt(q('q2'),r.answers,'en'),_svsAnsTxt(q('q8'),r.answers,'en'),_svsAnsTxt(q('qy'),r.answers,'en'),_svsAnsTxt(q('q3'),r.answers,'en')];})()`)).toEqual(['Option A; Option B', 'Option A > Option B > Option C', 'Yes', '5']);
    // CSV: a row per sheet, a column per question, several picks as "a; b", names and mobiles while not anonymous
    await toolTap(page, tab(page), '.svs-x-csv');
    const csv = String(await page.evaluate(`S._svsCsvLast`)).split('\n');
    expect(csv).toHaveLength(10); // the last line says who took the file and when (2026-12-31)
    expect(csv[0]).toContain('Name,Mobile,Gender,Nationality,Age,Member since (year),1. What do you ride most?,2. Which rides do you join?');
    expect(csv[1]).toContain('Rider 1');
    expect(csv[1]).toContain('Option A; Option B');
    expect(csv[1]).toMatch(/,10,Great bikes and great routes,5,10,Option A > Option B > Option C,Option A,Yes,$/);
    expect(csv[4]).toContain('Other: Night rides');
    // the printable sheet goes through the reports' shell
    await page.evaluate(`S._rxTap=(h)=>{window.__rep=h;return true;}`);
    await toolTap(page, tab(page), '.svs-x-pdf');
    const rep = String(await page.evaluate(`window.__rep`));
    expect(rep).toContain('Rider pulse');
    expect(rep).toContain('4. How likely are you to recommend us?');
    expect(rep).not.toContain('Rider 1'); // the numbers only
    // Delete one sheet: a second tap, logged
    const del = tab(page).locator('.svs-r[data-rid="8"] .svs-r-del');
    await del.click();
    await expect(del).toHaveText('Tap again');
    expect(calls(db, 'staff_survey_response_delete')).toHaveLength(0);
    await del.click();
    await expect.poll(() => calls(db, 'staff_survey_response_delete').length).toBe(1);
    expect(calls(db, 'staff_survey_response_delete')[0].body).toEqual({ p_id: 8 });
    await expect(rows).toHaveCount(7);
    await expect(page.locator('.toast').last()).toContainText('Survey answer 8 deleted');
    // Clear all: the word typed
    await tab(page).locator('.svs-clear').click();
    await page.locator('#confirm-modal .svs-clear-go').click();
    expect(calls(db, 'staff_survey_clear')).toHaveLength(0);
    await page.locator('#svs-clear-in').fill('delete');
    await page.locator('#confirm-modal .svs-clear-go').click();
    await expect.poll(() => calls(db, 'staff_survey_clear').length).toBe(1);
    expect(calls(db, 'staff_survey_clear')[0].body).toEqual({ p_survey: 7 });
    await expect(rows).toHaveCount(0);
    await expect(tab(page).locator('.svs-clear')).toHaveCount(0);
  });

  // The user, 2026-12-24: "i want to be able to know each long answer's owner, and more features and try organize them and
  // filter them and sort them in the best way possible".
  test('written answers carry their owner; search, sort and group them; an answer on a chart filters everything; the sheet steps to the next', async ({ page }) => {
    const db = newDb();
    await staff(page, db);
    await openResults(page);
    // the four views with their counts
    await expect(tab(page).locator('.svs-views .filter-pill')).toHaveText([/^Summary$/, /Questions\s*11/, /Written answers\s*7/, /Answer sheets\s*8/]);
    // every written answer: the texts and what "Other" said, each with who wrote it
    expect(await page.evaluate(`JSON.stringify(_svsTxItems(_svs().cur.row,_svsRes().responses).map(x=>[x.qid,x.o,x.txt,x.r.name]))`)).toBe(JSON.stringify([['q1', true, 'Night rides', 'Rider 4'], ['q5', false, 'Great bikes and great routes', 'Rider 1'], ['q5', false, 'Great routes', 'Rider 2'], ['q5', false, 'Bikes need service', 'Rider 5'], ['q5', false, 'Love the routes', 'Rider 6'], ['qo', false, 'Jeddah', 'Rider 6'], ['qo', false, 'Riyadh', 'Rider 7']]));
    // the question's own card names the owner too
    await view(page, 'q');
    await expect(qc(page, 'q5').locator('.svs-texts li').first()).toContainText('Rider 6');
    await expect(qc(page, 'q5').locator('.svs-texts li').first().locator('.svs-by-who')).toContainText('0500000006');
    // kinds of question, and by how many answered
    await tab(page).locator('.svs-qks [data-qk="txt"]').click();
    await expect(tab(page).locator('.svs-qc')).toHaveCount(2);
    await tab(page).locator('.svs-qks [data-qk=""]').click();
    await tab(page).locator('#svs-rv-qs').selectOption('most');
    await expect(tab(page).locator('.svs-qc').first()).toHaveAttribute('data-q', 'q1');
    await tab(page).locator('#svs-rv-qs').selectOption('');
    // Written answers: grouped by question, newest first, the owner opens the whole sheet
    await view(page, 'txt');
    const tx = tab(page).locator('.svs-txv');
    await expect(tx.locator('.svs-txg')).toHaveCount(3);
    await expect(tx.locator('.svs-txg').nth(1).locator('.svs-txg-h')).toHaveText(/5\.\s*Why\?\s*4/);
    await expect(tx.locator('.svs-txg').nth(1).locator('.svs-tx .svs-tx-t')).toHaveText(['Love the routes', 'Bikes need service', 'Great routes', 'Great bikes and great routes']);
    await expect(tx.locator('.svs-txg').nth(1).locator('.svs-tx .svs-by-who')).toHaveText([/Rider 6/, /Rider 5/, /Rider 2/, /Rider 1/]);
    await expect(tx.locator('.svs-txg').first().locator('.svs-tx')).toContainText('Other');
    // one question, longest first
    await tx.locator('#svs-tx-q').selectOption('q5');
    await tx.locator('#svs-tx-sort').selectOption('long');
    await expect(tx.locator('.svs-tx .svs-tx-t')).toHaveText(['Great bikes and great routes', 'Bikes need service', 'Love the routes', 'Great routes']);
    await tx.locator('#svs-tx-sort').selectOption('name');
    await expect(tx.locator('.svs-tx .svs-by-who')).toHaveText([/Rider 1/, /Rider 2/, /Rider 5/, /Rider 6/]);
    // the search reads the answer and the name; the box keeps the focus while the list is drawn again
    await tx.locator('#svs-tx-q').selectOption('');
    await tx.locator('#svs-tx-s').pressSequentially('rider 6');
    await expect(tx.locator('.svs-tx')).toHaveCount(2);
    await expect(tx.locator('#svs-tx-s')).toBeFocused();
    await tx.locator('#svs-tx-s').fill('');
    await tx.locator('.svs-words .filter-pill', { hasText: 'routes' }).click();
    await expect(tx.locator('.svs-tx')).toHaveCount(3);
    await tx.locator('.svs-words .filter-pill', { hasText: 'routes' }).click();
    // by person: one block each, the question named on every answer
    await tx.locator('#svs-tx-grp').selectOption('p');
    await expect(tx.locator('.svs-txg')).toHaveCount(6);
    const r6 = tx.locator('.svs-txg[data-g="6"]');
    await expect(r6.locator('.svs-txg-h')).toContainText('Rider 6');
    await expect(r6.locator('.svs-tx-q')).toHaveText([/5\. Why\?/, /Your city/]);
    // the written answers as a file, a row each with its owner
    await tx.locator('.svs-tx-csv').click();
    const csv = String(await page.evaluate(`S._svsCsvLast`)).split('\n');
    expect(csv).toHaveLength(9); // the last line says who took the file and when (2026-12-31)
    expect(csv[0]).toMatch(/^Question,Answer,Name,Mobile,Version,Status,Sent,Response$/);
    expect(csv.some((l) => /^5\. Why\?,Love the routes,Rider 6,/.test(l))).toBe(true);
    expect(csv.some((l) => /^1\. What do you ride most\? \(Other\),Night rides,Rider 4,/.test(l))).toBe(true);
    // the owner opens the sheet: who it is, the account, the one before and the one after
    await r6.locator('.svs-txg-h .svs-by-who').click();
    const sheet = page.locator('#confirm-modal .svs-pop');
    await expect(sheet.locator('#svs-pop-t')).toHaveText('Rider 6');
    await expect(sheet.locator('.svs-sheet-who')).toContainText('0500000006');
    await expect(sheet.locator('.svs-sheet-m')).toContainText('Female · India · 25-34');
    expect(await sheet.locator('.svs-sheet-acct').getAttribute('data-on-click')).toBe('["_svsAcct","c6"]');
    await expect(sheet.locator('.svs-sheet-nav')).toContainText('6 of 8');
    await sheet.locator('.svs-sheet-next').click();
    await expect(sheet.locator('#svs-pop-t')).toHaveText('Rider 7');
    await sheet.locator('.svs-sheet-prev').click();
    await sheet.locator('.svs-sheet-prev').click();
    await expect(sheet.locator('#svs-pop-t')).toHaveText('Rider 5');
    await sheet.locator('.x-close').click();
    // an answer on a chart: only the people who gave it, everywhere; its chip takes it off
    await view(page, 'q');
    await qc(page, 'q1').locator('> .svs-bars .svs-pick', { hasText: 'Option A' }).click();
    await expect(tab(page).locator('.svs-ansf-x')).toHaveText(/1\. Option A/);
    await expect(qc(page, 'q1').locator('> .svs-bars .svs-pick.active')).toHaveText('Option A');
    expect(await page.evaluate(`_svsRows().all.map(r=>r.id).join()`)).toBe('1,2,6,8');
    await expect(tab(page).locator('.svs-views [data-view="ppl"]')).toHaveText(/Answer sheets\s*4/);
    await view(page, 'txt');
    await expect(tab(page).locator('.svs-txv .svs-tx')).toHaveCount(4); // Riders 1, 2 and 6 (twice)
    await tab(page).locator('.svs-ansf-x').click();
    await expect(tab(page).locator('.svs-ansf')).toHaveCount(0);
    expect(await page.evaluate(`[_svsFilter(_svsRes().responses,{ans:{q2:'ob'}}).length,_svsFilter(_svsRes().responses,{ans:{q4:'10'}}).length,_svsFilter(_svsRes().responses,{ans:{q1:'oa',q4:'10'},ver:'other'}).length]`)).toEqual([2, 2, 1]);
    // Summary: who answered; a group's name filters to it
    await view(page, 'sum');
    const who = tab(page).locator('.svs-whoc');
    expect(await who.locator('.svs-sm[data-by="g"] .svs-bar').evaluateAll((b) => b.map((x) => [x.querySelector('.svs-bar-l')!.textContent, x.querySelector('.svs-bar-v')!.textContent]))).toEqual([['Male', '63% · 5'], ['Female', '38% · 3']]);
    await who.locator('.svs-sm[data-by="nat"] .svs-pick', { hasText: 'Egypt' }).click();
    expect(await page.evaluate(`_svsRows().all.map(r=>r.id).join()`)).toBe('3,4');
    await tab(page).locator('.svs-rbar .f-clr').click();
    // Answer sheets: how much each answered; search, Wrote an answer, the order
    await view(page, 'ppl');
    const rows = tab(page).locator('.svs-resp .svs-r');
    await expect(rows.first()).toContainText('10 of 10 answered');
    await expect(tab(page).locator('.svs-r[data-rid="8"]')).toContainText('1 of 4 answered');
    await tab(page).locator('#svs-pp-w').check();
    await expect(rows).toHaveCount(6);
    await tab(page).locator('#svs-pp-w').uncheck();
    await tab(page).locator('#svs-pp-s').pressSequentially('service');
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator('.svs-who')).toContainText('Rider 5');
    await tab(page).locator('#svs-pp-s').fill('0500000003');
    await expect(rows).toHaveCount(1);
    await tab(page).locator('#svs-pp-s').fill('');
    await tab(page).locator('#svs-pp-sort').selectOption('few');
    await expect(rows.first()).toHaveAttribute('data-rid', '8');
    await tab(page).locator('#svs-pp-sort').selectOption('slow');
    await expect(rows.first()).toHaveAttribute('data-rid', '2');
    expect(await page.evaluate(`JSON.stringify([_svsAnsCount(_svs().cur.row,_svsRes().responses[3]),_svsAnsCount(_svs().cur.row,_svsRes().responses[6])])`)).toBe(JSON.stringify([{ n: 3, of: 10 }, { n: 3, of: 4 }]));
  });

  test('an anonymous survey: no names on screen, in a sheet or in the export', async ({ page }) => {
    const db = newDb({ anon: true });
    db.list[0].settings = { ...(db.list[0].settings as Row), anonymous: true };
    await staff(page, db);
    await openResults(page);
    // the database keeps Anonymous on once anyone has answered: the switch is locked and says so
    await tab(page).locator('.svs-tabs [data-tab="settings"]').click();
    await expect(tab(page).locator('#svs-settings-anonymous')).toBeChecked();
    await expect(tab(page).locator('#svs-settings-anonymous')).toBeDisabled();
    await expect(tab(page).locator('label[for="svs-settings-anonymous"]')).toContainText('Cannot be turned off once someone has answered.');
    await tab(page).locator('.svs-tabs [data-tab="results"]').click();
    await view(page, 'ppl');
    await expect(tab(page).locator('.svs-anon')).toContainText('anonymous');
    await expect(tab(page).locator('.svs-resp .svs-who')).toHaveCount(0);
    await expect(tab(page).locator('.svs-resp .svs-who-n').first()).toHaveText('Response #1');
    await tab(page).locator('.svs-r[data-rid="1"] .svs-r-open').click();
    await expect(page.locator('#confirm-modal #svs-pop-t')).toHaveText('Response #1');
    await page.locator('#confirm-modal .svs-pop-h .x-close').click();
    await toolTap(page, tab(page), '.svs-x-csv');
    const csv = String(await page.evaluate(`S._svsCsvLast`));
    expect(csv.split('\n')[0]).not.toContain('Name');
    expect(csv.split('\n')[0]).not.toContain('Mobile');
    expect(csv).not.toContain('Rider 1');
    expect(csv).not.toContain('0500000001');
  });

  test('a read-only account reads everything and changes nothing; the address reopens a survey’s results', async ({ page }) => {
    const db = newDb();
    await staff(page, db, '/surveys?survey=7.results');
    await expect(tab(page).locator('.svs-tiles')).toBeVisible(); // the address named the survey and its tab
    expect(new URL(page.url()).search).toBe('?survey=7.results');
    await page.evaluate(`setStaffRole('owner');S._myEdit=[];_svsPaint()`);
    await view(page, 'ppl');
    await expect(tab(page).locator('.svs-save')).toHaveCount(0);
    await expect(tab(page).locator('.svs-r-del')).toHaveCount(0);
    await expect(tab(page).locator('.svs-clear')).toHaveCount(0);
    await expect(tab(page).locator('.svs-r-open').first()).toBeVisible();
    await tab(page).locator('.svs-tabs [data-tab="questions"]').click();
    await expect(tab(page).locator('.svs-addq')).toHaveCount(0);
    await expect(tab(page).locator('.svs-q-acts')).toHaveCount(0);
    await expect(tab(page).locator('#svs-split')).toBeDisabled();
    await tab(page).locator('.svs-q[data-qid="q1"] .svs-q-t').click();
    await expect(tab(page).locator('.svs-q[data-qid="q1"] input[id$="-label-en"]')).toBeDisabled();
    await tab(page).locator('.svs-tabs [data-tab="settings"]').click();
    await expect(tab(page).locator('.svs-status [data-st="closed"]')).toBeDisabled();
    await expect(tab(page).locator('#svs-settings-anonymous')).toBeDisabled();
    await tab(page).locator('.svs-back').click();
    await expect(tab(page).locator('.svs-new')).toHaveCount(0);
    await expect(tab(page).locator('.svs-dup')).toHaveCount(0);
    await expect(tab(page).locator('.svs-del')).toHaveCount(0);
    await expect(card(page, 7).locator('.svs-open')).toHaveText('View');
    expect(await page.evaluate(`(async()=>{await _svsSave();await _svsDel(8);await _svsRespDel(1);return 1;})()`)).toBe(1);
    expect(db.writes).toHaveLength(0);
    expect(calls(db, 'staff_survey_response_delete')).toHaveLength(0);
  });
});

import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';
import { appSrc } from './helpers/app-src';

// Surveys (the user, 2026-12-07: "create a new survey section in the staff website to ask customers and all accounts to
// fill them ... i want it to be featured the same way the new collection is featured and show a skippable pop up the
// first time it shows for the customers, the survey i am gonna give you is going to include 2 different versions one for
// community members and the other for the rest"; migration 20261208100000).
// Riders: the home's pinned card under the collection's, the once-per-person pop-up, the page (rider-survey.js) at
// /survey. Every function is stubbed here as the migration answers it.

const J = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
type Row = Record<string, unknown>;
type Call = { fn: string; body: Row };
const L = (en: string, ar = '') => ({ en, ar });
const O = (id: string, en: string, ar = '') => ({ id, label: L(en, ar) });

// One question of every type, as staff would write them (the member version); the other version is shorter.
const MEMBER_QS: Row[] = [
  { id: 'q1', type: 'single', label: L('Which bike do you ride most?', 'أي دراجة تركب غالبًا؟'), required: true, options: [O('o1', 'Road', 'طريق'), O('o2', 'Mountain', 'جبلية')], other: true, pnts: true },
  { id: 'q2', type: 'multi', label: L('What do you come for?'), options: [O('a', 'Fitness'), O('b', 'Friends'), O('c', 'Coffee')], max: 2 },
  { id: 'q3', type: 'dropdown', label: L('How did you hear about us?'), options: [O('ig', 'Instagram'), O('fr', 'A friend')] },
  { id: 'q4', type: 'yesno', label: L('Would you ride with us again?') },
  { id: 'q5', type: 'scale', label: L('The rides are well organised', 'الجولات منظمة جيدًا'), min: 1, max: 5, lo: L('Disagree', 'لا أوافق'), hi: L('Agree', 'أوافق'), labels: [L('Strongly disagree'), L('Disagree'), L('Neither'), L('Agree'), L('Strongly agree')] },
  { id: 'q6', type: 'nps', label: L('How likely are you to recommend us?'), lo: L('Not likely'), hi: L('Very likely') },
  { id: 'q6w', type: 'long', label: L('What should we fix first?'), required: true, show_if: { q: 'q6', lte: 6 } },
  { id: 'q7', type: 'stars', label: L('Rate the bikes') },
  { id: 'q8', type: 'text', label: L('One word for the club'), maxlen: 20 },
  { id: 'q9', type: 'number', label: L('Rides a month'), min: 0, max: 60 },
  { id: 'q10', type: 'rank', label: L('Rank what matters'), options: [O('x', 'Route'), O('y', 'Pace'), O('z', 'People')] },
  { type: 'note', label: L('Almost done'), help: L('One last question.') },
  { id: 'q11', type: 'long', label: L('Anything else?') },
];
const OTHER_QS: Row[] = [
  { id: 'q4', type: 'yesno', label: L('Would you ride with us again?') },
  { id: 'q11', type: 'long', label: L('Anything else?') },
];
const SET = { layout: 'steps', progress: 'count', back: true, est_min: 4, anonymous: false, allow_edit: false, autosave: true };
const pub = (o: Row = {}) => ({ id: 7, title: L('Rider survey 2026', 'استبيان الراكبين 2026'), card: null, pop: null, est_min: null, est_member: 5, est_other: 1, n_member: 12, n_other: 2,
  closes_at: null, audience: 'all', split: true, popup: true, pop_again_days: 0, pop_when: 'home', signed_out: true, card_after: false, accent: null, ...o });
type Db = { pub: Row | null; version: string; eligible: boolean; state: string; answers: Row; settings: Row; canEdit?: boolean; qs?: Row[]; err?: string; outcome?: Row; saveErr?: Row; popN: number; calls: Call[] };
const newDb = (o: Partial<Db> = {}): Db => ({ pub: pub(), version: 'member', eligible: true, state: 'new', answers: {}, settings: { ...SET }, popN: 0, calls: [], ...o });
async function surveyDb(page: Page, db: Db) {
  await page.route(/\/rest\/v1\/rpc\/(survey_public|customer_survey_mine|customer_survey|customer_survey_mark|customer_survey_save)\b/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1];
    let body: Row = {};
    try { body = route.request().postDataJSON() as Row; } catch { /* no body */ }
    db.calls.push({ fn, body });
    const ok = (v: unknown) => route.fulfill({ status: 200, headers: J, body: JSON.stringify(v) });
    if (fn === 'survey_public') return ok(db.pub);
    if (fn === 'customer_survey_mine') return ok(db.pub ? { ok: true, id: db.pub.id, state: db.state, eligible: db.eligible, version: db.version, allow_edit: db.settings.allow_edit, closed: !!db.pub.closed, pop_n: db.popN, pop_at: db.popN ? '2026-12-01T10:00:00Z' : null } : { ok: true, id: null });
    if (fn === 'customer_survey_mark') return ok({ ok: true });
    if (fn === 'customer_survey') {
      if (db.err) return ok({ ok: false, error: db.err, id: 7, title: L('Rider survey 2026'), outcome: db.outcome ?? null });
      return ok({ ok: true, survey: { id: body.p_survey ?? 7, title: L('Rider survey 2026', 'استبيان الراكبين 2026'), intro: L('Five minutes to make our rides better.'), thanks: L('See you on Saturday.'),
        questions: db.qs ?? (db.version === 'member' ? MEMBER_QS : OTHER_QS), settings: db.settings }, version: db.version, state: db.state, answers: db.answers, closes_at: null, ...(db.canEdit === undefined ? {} : { can_edit: db.canEdit }) });
    }
    if (db.saveErr) return ok(db.saveErr);
    db.answers = body.p_answers as Row; db.state = body.p_done ? 'done' : 'partial';
    return ok({ ok: true, state: db.state });
  });
}
const calls = (db: Db, fn: string) => db.calls.filter((c) => c.fn === fn);
const marks = (db: Db) => calls(db, 'customer_survey_mark').map((c) => c.body.p_what);
async function rider(page: Page, db: Db, o: { signedIn?: boolean; url?: string; lang?: string; merch?: boolean } = {}) {
  // the collection's pop-up waits for a rider who has booked before (2026-12-27)
  const old = o.merch ? [{ id: 'q-old', customer_id: 'c1', session_id: 's-old', name: 'Spec Rider', status: 'done', type_preference: 'Hybrid', joined_at: '2026-11-01T10:00:00Z' }] : [];
  await stubSupabase(page, { bikes: [], customers: [], sessions: [], queue_entries: old, 'rpc:my_bookings': old });
  await surveyDb(page, db);
  if (o.merch) await page.route(/\/rest\/v1\/rpc\/merch_public\b/, (route) => route.fulfill({ status: 200, headers: J, body: JSON.stringify({ open: true, ktri_open: false, ktri_until: '2026-12-04', vat_no: null, cr_no: null, size_chart: null,
    items: [{ id: 'tee', name: 'T-shirt', name_ar: 'تي شيرت', price_full: 165, price_member: 132, sizes: { black: { M: true } } }] }) }));
  if (o.lang) await page.addInitScript((l) => { try { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); } catch { /* storage off */ } }, o.lang);
  if (o.signedIn !== false) await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto(o.url ?? '/');
  await waitForSb(page);
}
const card = (page: Page) => page.locator('#land-events .svy-card');
const popup = (page: Page) => page.locator('#svy-pop .svy-pop');
const box = (page: Page) => page.locator('#svy-page .svy-box');
const head = (page: Page) => box(page).locator('.svy-q .svy-q-l');
const next = (page: Page) => box(page).locator('.svy-next, .svy-send').click();
const opt = (page: Page, text: string) => box(page).locator('.svy-opt', { hasText: text });
/** Opens the page from the card (the pop-up is off in these specs) and starts. */
async function start(page: Page) {
  await card(page).click();
  await expect(box(page)).toBeVisible();
  await box(page).locator('.svy-start').click();
}
const quiet = (o: Row = {}) => pub({ popup: false, ...o });

test.describe('@customer:survey the card and the pop-up', () => {
  test('the card is pinned on the home; the pop-up shows once per account and survey, and Start opens the page', async ({ page }) => {
    const db = newDb();
    await rider(page, db);
    await expect(card(page)).toBeVisible();
    await expect(page.locator('#land-events > .svy-land > .svy-card.svy-feat')).toHaveCount(1); // first on the home, above the T100 countdown (2026-12-24)
    await expect(page.locator('#land-events .hx-fy-row .svy-card')).toHaveCount(0);
    await expect(card(page).locator('.svy-card-cta')).toHaveText('Start');
    expect(await page.evaluate(`(()=>{S._t1Cd=true;renderLandingAvail();const a=document.querySelector('#land-events .svy-land'),b=document.querySelector('#land-events .t1-land');return !!a&&!!b&&!!(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING);})()`)).toBe(true);
    await expect(card(page)).toContainText('Rider survey 2026');
    await expect(card(page)).toContainText('12 questions · about 5 min'); // the member version's numbers
    await expect(popup(page)).toBeVisible();
    await expect(popup(page).locator('.svy-pop-go')).toHaveText('Start');
    await expect(popup(page).locator('.svy-pop-no')).toHaveText('Not now');
    expect(JSON.parse(await page.evaluate(`localStorage.getItem('mm_survey_pop:7:c1')`)).n).toBe(1);
    await expect.poll(() => marks(db)).toContain('pop');
    await popup(page).locator('.svy-pop-go').click();
    await expect(box(page)).toBeVisible();
    await expect(popup(page)).toHaveCount(0);
    await expect(box(page).locator('.svy-title')).toHaveText('Rider survey 2026');
    await expect.poll(() => marks(db)).toContain('open');
    expect(marks(db)).toContain('seen');
    expect(marks(db)).not.toContain('skip');
    await box(page).locator('.svy-x').click();
    await expect(box(page)).toHaveCount(0);
    await page.reload();
    await waitForSb(page);
    await expect(card(page)).toBeVisible();
    await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
    await expect(popup(page)).toHaveCount(0); // seen once on this account
  });

  test('skippable three ways: the X, the backdrop and Not now; each is a skip, and the card stays', async ({ page }) => {
    const db = newDb();
    await rider(page, db);
    for (const way of ['x', 'backdrop', 'later']) {
      await expect(popup(page)).toBeVisible();
      const before = marks(db).filter((m) => m === 'skip').length;
      if (way === 'x') await popup(page).locator('.svy-pop-x').click();
      else if (way === 'backdrop') await page.locator('#svy-pop .svy-pop-bd').click({ position: { x: 5, y: 5 } });
      else await popup(page).locator('.svy-pop-no').click();
      await expect(popup(page)).toHaveCount(0);
      await expect.poll(() => marks(db).filter((m) => m === 'skip').length).toBe(before + 1);
      await expect(box(page)).toHaveCount(0);
      await expect(card(page)).toBeVisible();
      await page.evaluate(`localStorage.removeItem('mm_survey_pop:7:c1');_popqOne=null;renderLandingAvail()`); // as a person who has not met it, on another visit
    }
  });

  test('a pop-up the account met on another phone is not shown again; with pop_again_days it comes once more, and never a third time', async ({ page }) => {
    const db = newDb({ popN: 1 });
    await rider(page, db);
    await expect(card(page)).toBeVisible();
    await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
    await expect(popup(page)).toHaveCount(0);
    // once more after n days: the first showing was on 1 Dec (the server's pop_at), well over 3 days ago
    db.pub = pub({ pop_again_days: 3 });
    await page.reload();
    await waitForSb(page);
    await expect(popup(page)).toBeVisible();
    expect(JSON.parse(await page.evaluate(`localStorage.getItem('mm_survey_pop:7:c1')`)).n).toBe(2);
    await popup(page).locator('.svy-pop-no').click();
    await page.evaluate(`localStorage.setItem('mm_survey_pop:7:c1',JSON.stringify({n:2,at:0}))`);
    await page.reload();
    await waitForSb(page);
    await expect(card(page)).toBeVisible();
    await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
    await expect(popup(page)).toHaveCount(0);
  });

  test('the collection and the survey never pop together: the card sits under the collection\'s, and the second pop-up waits for the first', async ({ page }) => {
    const db = newDb();
    await rider(page, db, { merch: true });
    await expect(page.locator('#land-events .mch-card')).toBeVisible();
    await expect(card(page)).toBeVisible();
    await expect(page.locator('#land-events > .svy-land > .svy-card')).toHaveCount(1); // the survey first on the home, the collection in the For you row
    const up = () => page.evaluate(`[!!document.querySelector('#mch-pop .mch-pop'),!!document.querySelector('#svy-pop .svy-pop')]`) as Promise<boolean[]>;
    await expect.poll(async () => (await up()).filter(Boolean).length).toBe(1);
    for (let i = 0; i < 6; i++) { await page.evaluate(`renderLandingAvail()`); expect((await up()).filter(Boolean).length).toBe(1); } // repaints never add the other
    const first = (await up())[0] ? 'mch' : 'svy';
    await page.locator(first === 'mch' ? '#mch-pop .mch-pop-no' : '#svy-pop .svy-pop-no').click();
    for (let i = 0; i < 3; i++) await page.evaluate(`renderLandingAvail()`); // later paints of the home, the same visit
    expect((await up()).filter(Boolean).length).toBe(0); // one pop-up a visit: the other waits for the next one
    await page.reload();
    await expect(page.locator(first === 'mch' ? '#svy-pop .svy-pop' : '#mch-pop .mch-pop')).toBeVisible();
    expect((await up()).filter(Boolean).length).toBe(1);
  });

  test('no survey, a draft the server hides, an account outside the audience, an answered one: no card and no pop-up', async ({ page }) => {
    const db = newDb({ pub: null });
    await rider(page, db);
    await expect.poll(() => calls(db, 'survey_public').length).toBeGreaterThan(0);
    await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
    await expect(page.locator('.svy-card')).toHaveCount(0);
    await expect(popup(page)).toHaveCount(0);
    expect(calls(db, 'customer_survey_mine')).toHaveLength(0);
    for (const o of [{ eligible: false }, { state: 'done' }] as Partial<Db>[]) {
      Object.assign(db, { pub: pub(), eligible: true, state: 'new' }, o);
      await page.reload();
      await waitForSb(page);
      await expect.poll(() => calls(db, 'customer_survey_mine').length).toBeGreaterThan(0);
      await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
      await expect(page.locator('.svy-card')).toHaveCount(0);
      await expect(popup(page)).toHaveCount(0);
      db.calls.length = 0;
    }
  });

  test('the card: the other version\'s numbers, staff\'s own words, Continue on a kept answer, Thank you after sending when the survey keeps it', async ({ page }) => {
    const db = newDb({ version: 'other', pub: quiet({ card: { kick: L('Two minutes'), title: L('Help us plan 2027'), meta: L('') }, accent: 'blue' }) });
    await rider(page, db);
    await expect(card(page)).toContainText('Two minutes');
    await expect(card(page)).toContainText('Help us plan 2027');
    await expect(card(page)).toContainText('2 questions · about 1 min');
    await expect(card(page)).toHaveClass(/svy-acc-blue/);
    await expect(card(page).locator('.svy-card-cta')).toHaveText('Start');
    Object.assign(db, { state: 'partial', pub: quiet() });
    await page.reload();
    await waitForSb(page);
    await expect(card(page).locator('.svy-card-cta')).toHaveText('Continue');
    Object.assign(db, { state: 'done', pub: quiet({ card_after: true }) });
    await page.reload();
    await waitForSb(page);
    await expect(card(page)).toHaveClass(/svy-card-done/);
    await expect(card(page)).toContainText('Thank you');
    await expect(page.locator('#land-events .hx-fy-row > .svy-card')).toHaveCount(1); // answered: the quiet card in the For you row
    await expect(page.locator('#land-events .svy-land')).toHaveCount(0);
  });

  test('pop_when after_booking: nothing pops on the home; it shows once on "You\'re booked"', async ({ page }) => {
    const db = newDb({ pub: pub({ pop_when: 'after_booking' }) });
    await rider(page, db);
    await expect(card(page)).toBeVisible();
    await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
    await expect(popup(page)).toHaveCount(0);
    await page.evaluate(`_svyPopMaybe('booked')`); // the booking's confirmation calls it
    await expect(popup(page)).toBeVisible();
    await popup(page).locator('.svy-pop-no').click();
    await page.evaluate(`_svyPopMaybe('booked')`);
    await expect(popup(page)).toHaveCount(0);
  });

  test('signed out: the sign-in page shows no survey card and no pop-up (2026-12-22), whatever the survey says', async ({ context }) => {
    for (const o of [{}, { audience: 'members' }, { signed_out: false }, { closed: true, outcome: L('A note.') }]) {
      const page = await context.newPage();
      const db = newDb({ pub: pub(o) });
      await rider(page, db, { signedIn: false });
      await expect.poll(() => calls(db, 'survey_public').length).toBeGreaterThan(0);
      await page.waitForTimeout(300);
      await expect(page.locator('.svy-card')).toHaveCount(0);
      await expect(page.locator('#svy-auth')).toHaveCount(0);
      await expect(popup(page)).toHaveCount(0);
      expect(await page.evaluate(`localStorage.getItem('mm_survey_pop:7:device')`)).toBeNull();
      await page.close();
    }
  });

  test('signed out: a survey opened by its link leads to sign-in, and comes back after, without the pop-up on top', async ({ page }) => {
    const db = newDb();
    await rider(page, db, { signedIn: false });
    await page.evaluate(`_svyOpen()`);
    await expect(box(page).locator('.svy-signin')).toHaveText('Sign in to start');
    expect(calls(db, 'customer_survey')).toHaveLength(0);
    await box(page).locator('.svy-signin').click();
    await expect(box(page)).toHaveCount(0);
    expect(await page.evaluate(`S._svyAfter`)).toBe(true);
    await page.evaluate(`(()=>{const c={id:'c1',name:'Spec Rider',email:'spec@example.com',phone:'0500000001',session_token:'tok-spec'};localStorage.setItem('cq_session',JSON.stringify(c));S.loggedIn=c;renderLandingAvail();})()`);
    await expect(box(page).locator('.svy-start')).toBeVisible();
    expect(await page.evaluate(`S._svyAfter`)).toBeNull();
    await box(page).locator('.svy-x').click();
    await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
    await expect(popup(page)).toHaveCount(0);
  });

  test('a closed survey with its result note: the card says You said, we did and opens the note only', async ({ page }) => {
    const db = newDb({ state: 'done', pub: { id: 7, closed: true, title: L('Rider survey 2026'), card: null, outcome: L('You asked for a later start. From January we roll out at 6:30.'), audience: 'all', signed_out: true, accent: null } });
    await rider(page, db);
    await expect(card(page)).toContainText('You said, we did');
    await expect(card(page)).toContainText('From January we roll out at 6:30');
    await page.waitForTimeout(1500); // the pop-ups take their turn in one queue (2026-12-30): one that is due opens within a second
    await expect(popup(page)).toHaveCount(0);
    await card(page).click();
    await expect(box(page).locator('.svy-out-t')).toContainText('From January we roll out at 6:30');
    expect(calls(db, 'customer_survey')).toHaveLength(0);
    await box(page).locator('.svy-done').click();
    await expect(box(page)).toHaveCount(0);
  });
});

test.describe('@customer:survey the page', () => {
  test('the intro: the words, the count and minutes, the consent line with the Privacy Notice; anonymous says so', async ({ page }) => {
    const db = newDb({ pub: quiet() });
    await rider(page, db);
    await card(page).click();
    await expect(box(page).locator('.svy-intro-t')).toHaveText('Five minutes to make our rides better.');
    await expect(box(page).locator('.svy-meta')).toHaveText('12 questions · about 4 min');
    await expect(box(page).locator('.svy-consent')).toContainText('linked to your account');
    await expect(box(page).locator('.svy-consent')).toContainText('optional');
    await box(page).locator('.svy-pv').click();
    await expect(page.locator('#privacy-backdrop')).toBeVisible();
    await page.evaluate(`document.getElementById('privacy-backdrop').remove()`);
    await box(page).locator('.svy-x').click();
    db.settings.anonymous = true;
    await card(page).click();
    await expect(box(page).locator('.svy-consent')).toContainText('without your name');
  });

  test('every question type, one a screen: taps move on by themselves, the count, Skip, Back, and Send carries each answer in its shape', async ({ page }) => {
    const db = newDb({ pub: quiet() });
    await rider(page, db);
    await start(page);
    const count = box(page).locator('.svy-count');
    // single, required: no Skip; Next without an answer says so; a tap answers and moves on
    await expect(head(page)).toContainText('Which bike do you ride most?');
    await expect(head(page)).toBeFocused();
    await expect(count).toHaveText('1 of 11'); // q6w is hidden until the 0-10 answer is low
    await expect(box(page).locator('.svy-req')).toHaveText('Required');
    await expect(box(page).locator('.svy-skip')).toHaveCount(0);
    await expect(box(page).locator('.svy-back')).toHaveCount(0);
    await next(page);
    await expect(box(page).locator('.svy-err')).toHaveText('Please answer this question.');
    await expect(box(page).locator('.svy-opts')).toHaveAttribute('role', 'radiogroup');
    await opt(page, 'Other').click();
    await expect(opt(page, 'Other')).toHaveAttribute('aria-checked', 'true');
    await box(page).locator('.svy-other').fill('Gravel');
    await next(page);
    // multi: at most two
    await expect(head(page)).toContainText('What do you come for?');
    await expect(count).toHaveText('2 of 11');
    await expect(box(page).locator('.svy-skip')).toBeVisible();
    await opt(page, 'Fitness').click();
    await opt(page, 'Coffee').click();
    await opt(page, 'Friends').click();
    await expect(box(page).locator('.svy-err')).toHaveText('Choose up to 2.');
    await expect(opt(page, 'Friends')).toHaveAttribute('aria-checked', 'false');
    await next(page);
    // dropdown
    await expect(head(page)).toContainText('How did you hear about us?');
    await box(page).locator('.svy-sel').selectOption('fr');
    await next(page);
    // yes or no: the tap moves on
    await expect(head(page)).toContainText('Would you ride with us again?');
    await opt(page, 'Yes').click();
    // scale: numbered buttons, the two end labels, each point's full label as its name
    await expect(head(page)).toContainText('The rides are well organised');
    await expect(box(page).locator('.svy-pt')).toHaveCount(5);
    await expect(box(page).locator('.svy-lo')).toHaveText('Disagree');
    await expect(box(page).locator('.svy-hi')).toHaveText('Agree');
    await expect(box(page).locator('.svy-pt').nth(4)).toHaveAttribute('aria-label', '5 · Strongly agree');
    await box(page).locator('.svy-pt').nth(3).click();
    // 0 to 10
    await expect(head(page)).toContainText('How likely are you to recommend us?');
    await expect(box(page).locator('.svy-pt')).toHaveCount(11);
    await box(page).locator('.svy-pt', { hasText: /^9$/ }).click();
    // stars (q6w stayed hidden: 9 is not low), then Back shows the kept answer
    await expect(head(page)).toContainText('Rate the bikes');
    await box(page).locator('.svy-back').click();
    await expect(head(page)).toContainText('How likely are you to recommend us?');
    await expect(box(page).locator('.svy-pt.on')).toHaveText('9');
    await next(page);
    await expect(head(page)).toContainText('Rate the bikes');
    await expect(box(page).locator('.svy-star svg')).toHaveCount(5);
    await box(page).locator('.svy-star').nth(3).click();
    // short text: Enter moves on
    await expect(head(page)).toContainText('One word for the club');
    await expect(box(page).locator('.svy-in')).toHaveAttribute('maxlength', '20');
    await box(page).locator('.svy-in').fill('Family');
    await box(page).locator('.svy-in').press('Enter');
    // number: outside its range is said
    await expect(head(page)).toContainText('Rides a month');
    await box(page).locator('.svy-num').fill('99');
    await next(page);
    await expect(box(page).locator('.svy-err')).toHaveText('Enter a number from 0 to 60.');
    await box(page).locator('.svy-num').fill('6');
    await next(page);
    // rank: tap to add, up and down to move, no drag
    await expect(head(page)).toContainText('Rank what matters');
    await opt(page, 'Route').click();
    await opt(page, 'People').click();
    await expect(box(page).locator('.svy-rank-l')).toHaveText(['Route', 'People']);
    await box(page).locator('.svy-rank-i', { hasText: 'People' }).locator('.svy-rank-b').first().click(); // up
    await expect(box(page).locator('.svy-rank-l')).toHaveText(['People', 'Route']);
    await next(page);
    // a note: words only
    await expect(head(page)).toContainText('Almost done');
    await expect(box(page).locator('.svy-skip')).toHaveCount(0);
    await next(page);
    // the last one: Skip gives way to Send; nothing is sent by a tap alone
    await expect(head(page)).toContainText('Anything else?');
    await expect(count).toHaveText('11 of 11');
    await box(page).locator('.svy-ta').fill('  More night rides.  ');
    await expect(box(page).locator('.svy-send')).toHaveText('Send');
    await next(page);
    await expect(box(page).locator('.svy-thanks')).toBeVisible();
    await expect(box(page).locator('.svy-thanks-p')).toHaveText('See you on Saturday.');
    const sent = calls(db, 'customer_survey_save').filter((c) => c.body.p_done === true);
    expect(sent).toHaveLength(1);
    expect(sent[0].body.p_answers).toEqual({ q1: 'other', 'q1:o': 'Gravel', q2: ['a', 'c'], q3: 'fr', q4: 'yes', q5: 4, q6: 9, q7: 4, q8: 'Family', q9: 6, q10: ['z', 'x'], q11: 'More night rides.' });
    expect(sent[0].body.p_survey).toBe(7);
    expect(sent[0].body.p_lang).toBe('en');
    expect(sent[0].body.p_notice).toBe(await page.evaluate('PRIVACY_VERSION'));
    expect(typeof sent[0].body.p_secs).toBe('number');
    // Done: the card goes (the survey does not keep it)
    await box(page).locator('.svy-done').click();
    await expect(box(page)).toHaveCount(0);
    await expect(page.locator('.svy-card')).toHaveCount(0);
  });

  test('show_if: a low 0-10 answer brings its required why; a higher one hides it again and drops what was written', async ({ page }) => {
    const db = newDb({ pub: quiet(), qs: MEMBER_QS.filter((q) => ['q6', 'q6w', 'q11'].includes(q.id as string)) });
    await rider(page, db);
    await start(page);
    await expect(box(page).locator('.svy-count')).toHaveText('1 of 2');
    await box(page).locator('.svy-pt', { hasText: /^3$/ }).click();
    await expect(head(page)).toContainText('What should we fix first?');
    await expect(box(page).locator('.svy-count')).toHaveText('2 of 3');
    await next(page);
    await expect(box(page).locator('.svy-err')).toHaveText('Please answer this question.');
    await box(page).locator('.svy-ta').fill('The meeting point');
    await next(page);
    await expect(head(page)).toContainText('Anything else?');
    await box(page).locator('.svy-back').click();
    await box(page).locator('.svy-back').click();
    await box(page).locator('.svy-pt', { hasText: /^10$/ }).click();
    await expect(head(page)).toContainText('Anything else?');
    await next(page);
    await expect(box(page).locator('.svy-thanks')).toBeVisible();
    expect(calls(db, 'customer_survey_save').filter((c) => c.body.p_done === true)[0].body.p_answers).toEqual({ q6: 10 });
  });

  test('Prefer not to say stands alone on a multi; a second tap takes an answer back; a required one the server refuses is shown on its question', async ({ page }) => {
    const db = newDb({ pub: quiet(), qs: [{ id: 'm', type: 'multi', label: L('Pick any'), options: [O('a', 'Alpha'), O('b', 'Beta')], pnts: true, other: true }, { id: 's', type: 'single', label: L('Pick one'), options: [O('a', 'Alpha'), O('b', 'Beta')] }] });
    await rider(page, db);
    await start(page);
    await opt(page, 'Alpha').click();
    await opt(page, 'Prefer not to say').click();
    await expect(opt(page, 'Alpha')).toHaveAttribute('aria-checked', 'false');
    await expect(opt(page, 'Prefer not to say')).toHaveAttribute('aria-checked', 'true');
    await opt(page, 'Beta').click();
    await expect(opt(page, 'Prefer not to say')).toHaveAttribute('aria-checked', 'false');
    await next(page);
    await expect(head(page)).toContainText('Pick one');
    await opt(page, 'Alpha').click(); // the last screen: no move by itself
    await expect(opt(page, 'Alpha')).toHaveAttribute('aria-checked', 'true');
    await opt(page, 'Alpha').click();
    await expect(opt(page, 'Alpha')).toHaveAttribute('aria-checked', 'false');
    db.saveErr = { ok: false, error: 'required', q: 'm' };
    await next(page);
    await expect(head(page)).toContainText('Pick any');
    await expect(box(page).locator('.svy-err')).toHaveText('Please answer this question.');
    db.saveErr = { ok: false, error: 'rate' };
    await next(page);
    await next(page);
    await expect(box(page).locator('.svy-send-err')).toHaveText('Too many saves. Please try again in a while.');
  });

  test('answers are kept as the rider goes; closed and reopened, the page picks up at the first question without one', async ({ page }) => {
    const db = newDb({ pub: quiet() });
    await rider(page, db);
    await start(page);
    await opt(page, 'Road').click();
    await expect(head(page)).toContainText('What do you come for?');
    await expect.poll(() => calls(db, 'customer_survey_save').length).toBeGreaterThan(0);
    const kept = calls(db, 'customer_survey_save')[0].body;
    expect(kept.p_done).toBe(false);
    expect(kept.p_answers).toEqual({ q1: 'o1' });
    await opt(page, 'Friends').click();
    await box(page).locator('.svy-x').click(); // closing keeps what was tapped on the open screen too
    await expect.poll(() => calls(db, 'customer_survey_save').at(-1)!.body.p_answers).toEqual({ q1: 'o1', q2: ['b'] });
    await expect(card(page).locator('.svy-card-cta')).toHaveText('Continue');
    await card(page).click();
    await expect(head(page)).toContainText('How did you hear about us?'); // no intro again: straight to the third
    await expect(box(page).locator('.svy-count')).toHaveText('3 of 11');
    await box(page).locator('.svy-back').click();
    await expect(opt(page, 'Friends')).toHaveAttribute('aria-checked', 'true');
  });

  test('autosave off: nothing is kept before Send', async ({ page }) => {
    const db = newDb({ pub: quiet(), settings: { ...SET, autosave: false }, version: 'other' });
    await rider(page, db);
    await start(page);
    await opt(page, 'No').click();
    await expect(head(page)).toContainText('Anything else?');
    await page.waitForTimeout(1200);
    expect(calls(db, 'customer_survey_save')).toHaveLength(0);
    await next(page);
    await expect(box(page).locator('.svy-thanks')).toBeVisible();
    expect(calls(db, 'customer_survey_save')).toHaveLength(1);
  });

  test('a close never drops answers without a word: unsent answers ask first, a failed keep says so and lets the rider stay', async ({ page }) => {
    const db = newDb({ pub: quiet(), settings: { ...SET, autosave: false }, version: 'other' });
    await rider(page, db);
    await start(page);
    await opt(page, 'No').click();
    await expect(head(page)).toContainText('Anything else?');
    await page.keyboard.press('Escape');
    await expect(box(page).locator('.svy-send-err')).toHaveText('Leave without sending your answers?');
    await box(page).locator('.svy-stay').click();
    await expect(box(page).locator('.svy-send-err')).toHaveCount(0);
    await expect(head(page)).toContainText('Anything else?');
    await box(page).locator('.svy-x').click();
    await box(page).locator('.svy-leave').click();
    await expect(box(page)).toHaveCount(0);
    expect(calls(db, 'customer_survey_save')).toHaveLength(0);

    db.settings.autosave = true; db.saveErr = { ok: false, error: 'rate' };
    await card(page).click();
    await box(page).locator('.svy-start').click();
    await opt(page, 'Yes').click();
    await expect(head(page)).toContainText('Anything else?');
    await expect.poll(() => calls(db, 'customer_survey_save').length).toBeGreaterThan(0);
    await box(page).locator('.svy-x').click();
    await expect(box(page).locator('.svy-send-err')).toHaveText('Too many saves. Please try again in a while.'); // the server's reason, not the connection (full review 2026-12-25 mods-2#6)
    delete db.saveErr;
    await box(page).locator('.svy-stay').click();
    await box(page).locator('.svy-x').click();
    await expect(box(page)).toHaveCount(0);
    expect(calls(db, 'customer_survey_save').at(-1)!.body.p_answers).toEqual({ q4: 'yes' });
  });

  // full review 2026-12-25 mods-2#3: the close waited for the keep, up to 90 seconds, with every further tap ignored
  test('a close on a stalled connection says so within seconds, Back keeps the page behind, and a second Close leaves', async ({ page }) => {
    const db = newDb({ pub: quiet(), version: 'other' });
    await rider(page, db);
    await page.evaluate(`goCustomer('register')`);
    await page.evaluate(`setCustTab('myrides')`);
    await page.route(/\/rest\/v1\/rpc\/customer_survey_save\b/, () => { /* no answer ever comes */ });
    await page.evaluate(`_svyOpen()`);
    await box(page).locator('.svy-start').click();
    await opt(page, 'No').click();
    await expect(head(page)).toContainText('Anything else?');
    await page.evaluate(`history.back()`);
    await expect(box(page).locator('.svy-send-err')).toHaveText('Your latest answers could not be kept. Check your connection and try again.', { timeout: 10_000 });
    expect(await page.evaluate(`S.view+'/'+S.custTab`)).toBe('customer/myrides');
    await box(page).locator('.svy-x').click();
    await expect(box(page)).toHaveCount(0);
  });

  // full review 2026-12-25 mods-2#2: the dead session was still held, so Sign in led to the home and back to the survey
  test('a session no longer valid at Send: Sign in reaches the sign-in form, and the answers are back after it', async ({ page }) => {
    const db = newDb({ pub: quiet(), version: 'other' });
    await rider(page, db);
    await start(page);
    await opt(page, 'No').click();
    await expect(head(page)).toContainText('Anything else?');
    await box(page).locator('.svy-ta').fill('More water stops');
    db.saveErr = { ok: false, error: 'signin' }; db.err = 'signin';
    await page.route(/\/rest\/v1\/rpc\/customer_token_ok\b/, (r) => r.fulfill({ status: 200, headers: J, body: 'false' }));
    await next(page);
    await expect(box(page).locator('.svy-send-err')).toHaveText('Please sign in again.');
    await box(page).locator('.svy-signin').click();
    await expect(page.locator('#a-identifier')).toBeFocused();
    await expect(box(page)).toHaveCount(0);
    expect(await page.evaluate(`!!(S.loggedIn||getSession())`)).toBe(false);
    delete db.saveErr; delete db.err;
    await page.evaluate(`(()=>{const c={id:'c1',name:'Spec Rider',email:'spec@example.com',phone:'0500000001',session_token:'tok-new'};localStorage.setItem('cq_session',JSON.stringify(c));S.loggedIn=c;renderLandingAvail();})()`);
    await expect(box(page).locator('.svy-ta')).toHaveValue('More water stops');
    await next(page);
    await expect(box(page).locator('.svy-thanks')).toBeVisible();
    expect(calls(db, 'customer_survey_save').at(-1)!.body.p_answers).toEqual({ q4: 'no', q11: 'More water stops' });
  });

  test('a sent survey reopened: the answers read only; Change my answers when the survey allows it, sent again whole', async ({ page }) => {
    const db = newDb({ pub: quiet({ card_after: true }), state: 'done', version: 'other', answers: { q4: 'yes', q11: 'Thanks' } });
    await rider(page, db);
    await card(page).click();
    await expect(box(page).locator('.svy-view-a')).toHaveText(['Yes', 'Thanks']);
    await expect(box(page).locator('.svy-opt, .svy-ta, .svy-edit')).toHaveCount(0);
    await box(page).locator('.svy-done').click();
    db.settings.allow_edit = true;
    await card(page).click();
    await box(page).locator('.svy-edit').click();
    await expect(opt(page, 'Yes')).toHaveAttribute('aria-checked', 'true');
    await opt(page, 'No').click();
    await expect(head(page)).toContainText('Anything else?');
    await page.waitForTimeout(1100);
    expect(calls(db, 'customer_survey_save')).toHaveLength(0); // an edit is only ever sent
    await next(page);
    await expect(box(page).locator('.svy-thanks')).toBeVisible();
    expect(calls(db, 'customer_survey_save')[0].body).toMatchObject({ p_done: true, p_answers: { q4: 'no', q11: 'Thanks' } });
  });

  // full review 2026-12-22 mod12-5, 2026-12-25: a sheet an account merged into this one sent cannot be changed here
  test('Change my answers is not offered for a survey sent from another account of the rider', async ({ page }) => {
    const db = newDb({ pub: quiet({ card_after: true }), state: 'done', version: 'other', answers: { q4: 'yes', q11: 'Thanks' }, settings: { ...SET, allow_edit: true }, canEdit: false });
    await rider(page, db);
    await card(page).click();
    await expect(box(page).locator('.svy-view-a')).toHaveText(['Yes', 'Thanks']);
    await expect(box(page).locator('.svy-edit')).toHaveCount(0);
    await box(page).locator('.svy-done').click();
    db.canEdit = true;
    await card(page).click();
    await expect(box(page).locator('.svy-edit')).toBeVisible();
  });

  test('every refusal has its words: closed, not for this account, not available; a closed one with a note shows the note', async ({ page }) => {
    const db = newDb({ pub: quiet(), err: 'closed' });
    await rider(page, db);
    for (const [err, words] of [['closed', 'This survey has closed.'], ['audience', 'This survey is not for your account.'], ['none', 'This survey is not available.']]) {
      db.err = err;
      await card(page).click();
      await expect(box(page).locator('.svy-refuse')).toHaveText(new RegExp(words.replace('.', '\\.')));
      await expect(box(page).locator('.svy-refuse')).toHaveAttribute('role', 'alert');
      await box(page).locator('.svy-done').click();
      await expect(box(page)).toHaveCount(0);
    }
    Object.assign(db, { err: 'closed', outcome: L('We added a second pace group.') });
    await card(page).click();
    await expect(box(page).locator('.svy-out-t')).toHaveText('We added a second pace group.');
    await box(page).locator('.svy-done').click();
    // the survey closes while the rider is on it
    Object.assign(db, { err: undefined, version: 'other', saveErr: { ok: false, error: 'closed' } });
    await start(page);
    await box(page).locator('.svy-skip').click();
    await next(page);
    await expect(box(page).locator('.svy-refuse')).toContainText('This survey has closed.');
  });

  test('layout page: every question on one page, no count, errors under their question, kept as the rider answers', async ({ page }) => {
    const db = newDb({ pub: quiet(), settings: { ...SET, layout: 'page' }, qs: MEMBER_QS.filter((q) => ['q1', 'q5', 'q11'].includes(q.id as string)) });
    await rider(page, db);
    await start(page);
    await expect(box(page).locator('.svy-q')).toHaveCount(3);
    await expect(box(page).locator('.svy-prog')).toHaveCount(0);
    await expect(box(page).locator('.svy-next, .svy-back, .svy-skip')).toHaveCount(0);
    await expect(box(page).locator('.svy-pt-l').first()).toHaveText('Strongly disagree'); // the points' labels under the numbers
    await box(page).locator('.svy-send').click();
    await expect(box(page).locator('.svy-q[data-q="q1"] .svy-err')).toHaveText('Please answer this question.');
    await opt(page, 'Mountain').click();
    await box(page).locator('.svy-pt').nth(1).click();
    await expect.poll(() => calls(db, 'customer_survey_save').at(-1)?.body.p_answers).toEqual({ q1: 'o2', q5: 2 });
    await box(page).locator('.svy-send').click();
    await expect(box(page).locator('.svy-thanks')).toBeVisible();
  });

  test('progress: a bar when the survey says so, nothing when off; back off hides Back', async ({ page }) => {
    const db = newDb({ pub: quiet(), settings: { ...SET, progress: 'bar', back: false }, version: 'other' });
    await rider(page, db);
    await start(page);
    await expect(box(page).locator('progress.svy-bar')).toHaveAttribute('max', '2');
    await expect(box(page).locator('progress.svy-bar')).toHaveAttribute('aria-label', '1 of 2');
    await expect(box(page).locator('.svy-count')).toHaveCount(0);
    await box(page).locator('.svy-skip').click();
    await expect(head(page)).toContainText('Anything else?');
    await expect(box(page).locator('.svy-back')).toHaveCount(0);
    await box(page).locator('.svy-x').click();
    db.settings.progress = 'off';
    await card(page).click();
    await box(page).locator('.svy-start').click();
    await expect(box(page).locator('.svy-prog')).toHaveCount(0);
  });

  test('a shuffled list is in the same order for the same person every time; Other and Prefer not to say stay last', async ({ page }) => {
    const os = 'abcdefgh'.split('').map((c) => O(c, 'Option ' + c.toUpperCase()));
    const db = newDb({ pub: quiet(), qs: [{ id: 'sh', type: 'single', label: L('Pick'), options: os, shuffle: true, other: true, pnts: true }] });
    await rider(page, db);
    await start(page);
    const order = () => box(page).locator('.svy-opt-l').allTextContents();
    const a = await order();
    expect(a.slice(-2)).toEqual(['Other', 'Prefer not to say']);
    expect([...a.slice(0, 8)].sort()).toEqual(os.map((o) => o.label.en));
    expect(a.slice(0, 8)).not.toEqual(os.map((o) => o.label.en));
    await box(page).locator('.svy-x').click();
    await page.reload();
    await waitForSb(page);
    await start(page);
    expect(await order()).toEqual(a);
  });

  test('Arabic: the questions in Arabic, the scale mirrored with the page and storing the same value', async ({ page }) => {
    const db = newDb({ pub: quiet(), qs: MEMBER_QS.filter((q) => ['q5', 'q11'].includes(q.id as string)) });
    await rider(page, db, { lang: 'ar' });
    await expect(card(page)).toContainText('استبيان الراكبين 2026');
    await card(page).click();
    await box(page).locator('.svy-start').click();
    await expect(head(page)).toContainText('الجولات منظمة جيدًا');
    const pts = box(page).locator('.svy-pt');
    const x1 = (await pts.nth(0).boundingBox())!.x, x5 = (await pts.nth(4).boundingBox())!.x;
    expect(x1).toBeGreaterThan(x5); // 1 on the right, 5 on the left
    await expect(pts.nth(0)).toHaveText('1');
    const lo = (await box(page).locator('.svy-lo').boundingBox())!.x, hi = (await box(page).locator('.svy-hi').boundingBox())!.x;
    expect(lo).toBeGreaterThan(hi);
    await expect(box(page).locator('.svy-lo')).toHaveText('لا أوافق');
    await pts.nth(4).click();
    await expect(head(page)).toContainText('Anything else?'); // no Arabic written: English
    await next(page);
    await expect(box(page).locator('.svy-thanks')).toBeVisible();
    expect(calls(db, 'customer_survey_save').filter((c) => c.body.p_done === true)[0].body).toMatchObject({ p_answers: { q5: 5 }, p_lang: 'ar' });
  });

  test('0 to 10 on a narrow phone: two rows, every number a 44px target', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const db = newDb({ pub: quiet(), qs: MEMBER_QS.filter((q) => ['q6', 'q11'].includes(q.id as string)) });
    await rider(page, db);
    await start(page);
    const boxes = await box(page).locator('.svy-pt').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { y: Math.round(r.top), w: r.width, h: r.height }; }));
    expect(boxes).toHaveLength(11);
    expect(new Set(boxes.map((b) => b.y)).size).toBe(2);
    for (const b of boxes) { expect(b.h).toBeGreaterThanOrEqual(44); expect(b.w).toBeGreaterThanOrEqual(44); }
  });

  test('the address /survey opens the featured survey over the home; /survey/<id> one by its number, after sign-in when signed out', async ({ page, context, browser }) => {
    const db = newDb({ pub: quiet() });
    await rider(page, db, { url: '/survey' });
    await expect(box(page).locator('.svy-start')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/');
    expect(calls(db, 'customer_survey')[0].body.p_survey).toBeNull();
    const p2 = await context.newPage();
    const db2 = newDb({ pub: null });
    await rider(p2, db2, { url: '/survey/12' });
    await expect(box(p2).locator('.svy-start')).toBeVisible();
    expect(calls(db2, 'customer_survey')[0].body.p_survey).toBe(12);
    const fresh = await browser.newContext(); // its own storage: nobody signed in
    const p3 = await fresh.newPage();
    const db3 = newDb({ pub: null });
    await rider(p3, db3, { url: '/survey/12', signedIn: false });
    await expect(box(p3).locator('.svy-signin')).toBeVisible();
    await box(p3).locator('.svy-signin').click();
    expect(await p3.evaluate(`S._svyAfter`)).toBe('12');
    await fresh.close();
    expect(await page.evaluate(`[_parsePath('/survey'),_parsePath('/survey/12'),_parsePath('/survey/x'),_parsePath('/survey/1/2')].map(x=>x&&x.survey)`)).toEqual([true, '12', null, null]);
  });

  test('keyboard: arrows move inside a one-pick group, and Escape closes the page', async ({ page }) => {
    const db = newDb({ pub: quiet(), version: 'other' });
    await rider(page, db);
    await start(page);
    await opt(page, 'Yes').focus();
    await page.keyboard.press('ArrowRight');
    await expect(opt(page, 'No')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(opt(page, 'Yes')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(box(page)).toHaveCount(0);
  });
});

test.describe('@build surveys', () => {
  const read = (f: string) => readFileSync(resolve(__dirname, '..', f), 'utf8');
  test('the page\'s words come in eleven languages with the same placeholders, and no native digits', () => {
    const src = read('rider-survey.js');
    const body = /const SVY_T = (\{[\s\S]*?\n\});/.exec(src)![1];
    const T = new Function('return ' + body)() as Record<string, string[]>;
    const ph = (s: string) => (s.match(/\{\d\}/g) || []).sort().join();
    for (const [k, row] of Object.entries(T)) {
      expect(row, k).toHaveLength(11);
      for (const v of row) { expect(v.trim(), k).not.toBe(''); expect(ph(v), k).toBe(ph(row[0])); expect(v, k).not.toMatch(/[٠-٩۰-۹०-९০-৯]/); }
    }
    for (const k of new Set([...src.matchAll(/_svpT\('([a-zA-Z]+)'\)/g)].map((m) => m[1]))) expect(T[k], k).toBeTruthy();
  });
  test('the module is shipped, stamped and left out of lint; the notice names survey answers', () => {
    expect(read('scripts/assemble-dist.mjs')).toContain("'rider-survey.js'");
    expect(read('eslint.config.mjs')).toContain("'rider-survey.js'");
    expect(read('scripts/build-html.mjs')).toContain("const SVY_V=''");
    expect(appSrc()).toContain("const SVY_V=''");
    expect(read('app.js')).toMatch(/const SVY_V="[0-9a-f]{10}"/);
    const app = appSrc();
    expect(app).toContain('Survey answers: what you answer in a survey we invite you to');
    expect(app).toContain('<strong>Survey answers:</strong> kept 3 years');
    expect(app).toContain('إجابات الاستبيانات');
  });
  test('the migration: every function a definer with its search_path and listed in the attributes check; the tables locked', () => {
    const sql = read('supabase/migrations/20261208100000_surveys.sql'), attrs = read('supabase/checks/security-attributes.sql');
    const fns = [...sql.matchAll(/create or replace function public\.(\w+)\(/g)].map((m) => m[1]);
    expect(fns.length).toBeGreaterThanOrEqual(21);
    for (const f of fns) expect(attrs, f).toContain(`('${f}', true,`);
    const defs = sql.split(/create or replace function public\./).slice(1);
    for (const d of defs) { const h = d.slice(0, d.indexOf('as $function$')); expect(h).toContain('security definer'); expect(h).toContain("set search_path to 'public'"); }
    for (const t of ['surveys', 'survey_responses', 'survey_reach']) {
      expect(sql).toContain(`alter table public.${t} enable row level security;`);
      expect(sql).toContain(`revoke all on public.${t} from public, anon, authenticated;`);
    }
    expect(sql).not.toMatch(/grant [^;]*on public\.survey_(responses|reach)/);
    expect(sql).toContain("'mm-survey-purge'");
    expect(sql).toContain("interval '3 years'");
  });
});

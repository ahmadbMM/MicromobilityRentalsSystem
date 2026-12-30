import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// 25 December 2026: a locked ride's pop-up carries that ride's name and says when an application already waits; the three newest
// badges stand on the Account card; Home's booking card grows into its ticket.

const NOW = Date.parse('2026-12-25T09:00:00Z'); // Friday 25 December 2026, noon in Riyadh
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
type Row = Record<string, unknown>;
const base = (id: string, o: Row = {}): Row => ({ id, session_date: id.slice(0, 10), day: DOW[new Date(id.slice(0, 10) + 'T12:00:00Z').getUTCDay()], status: 'open', capacity: 40, spots: 40, created_at: 1, ...o });
const jcc = (d: string, o: Row = {}) => base(d, { location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 40 }), ...o });
const com = (id: string, k: string, o: Row = {}) => base(id, { event_kind: 'community', ride_kind: k, needs_approval: false, bike_slots: JSON.stringify({ _time: '18:00 - 19:30' }), ...o });
const SESS = [com('2026-12-26-sat', 'saturday', { needs_approval: true, title: 'Saturday Social Ride' }), com('2026-12-28-sw', 'swim', { title: 'Triathlon Pool Session' }), com('2027-01-01-fr', 'fri'), jcc('2026-12-29'), jcc('2026-12-31')];
const TRACK = 'trk0123456789abcdef';
const bk = (o: Row = {}): Row => ({ id: 'q1', customer_id: 'c1', session_id: '2026-12-29', session_date: '2026-12-29', session_day: 'Tuesday', status: 'waiting', queue_num: 4, name: 'Sara Haddad', type_preference: 'Road', height: 168, price: 57.5, created_at: 5, waiver_version: 'x', ...o });
const done = (id: string, d: string, o: Row = {}) => bk({ id, session_id: d, session_date: d, status: 'done', paid: true, rating_bike: 9, rating_exp: 9, rating_detail: { got_booked: true }, ...o });

async function rider(page: Page, fx: Row = {}, o: { lang?: string; init?: () => void } = {}) {
  await page.clock.setFixedTime(NOW);
  const rows = (fx.queue_entries as Row[]) || [];
  await stubSupabase(page, { sessions: SESS, bikes: [], queue_entries: rows, 'rpc:my_bookings': rows, 'rpc:community_member': false, 'rpc:customer_community_me': { pending: false, member: false, track: null }, 'rpc:saturday_link_only': false, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', gender: 'female', birth_date: '1995-05-05', nationality: 'SA', height: 168, session_token: 'tok' });
  if (o.init) await page.addInitScript(o.init);
  await page.goto('/' + (o.lang ? '?lang=' + o.lang : ''));
  await waitForSb(page);
  await page.waitForFunction(`S._qMine==='c1'`);
}
const calls = (page: Page, fn: string) => { const n: string[] = []; page.on('request', (r) => { if (r.url().includes('/rpc/' + fn)) n.push(r.method()); }); return n; };
const box = (page: Page) => page.locator('#confirm-modal .cm-box');

test.describe('@customer:locked a locked ride', () => {
  test('names itself; a pool is a session, the Friday Ride says whose it is, and each keeps Apply', async ({ page }) => {
    const asked = calls(page, 'customer_community_me');
    await rider(page);
    await expect.poll(() => asked.length).toBe(1); // asked with Home, before any tap
    for (const [k, name, who, word] of [['swim', 'Triathlon Pool Session', 'Community members', 'sessions'], ['saturday', 'Saturday Social Ride', 'Community members', 'rides'], ['fri', 'Friday Ride', 'Friday Ride tag holders', 'rides']]) {
      await page.locator(`#land-events .hx-x[data-hx="${k}"]`).click();
      await expect(box(page).locator('#cm-title')).toHaveText(name);
      await expect(box(page).locator(`.lkr-band.ev-${k} .k-art`)).toHaveCount(1);
      await expect(box(page).locator('.lkr-who')).toHaveText(who);
      await expect(box(page).locator('.lkr-m')).toHaveText(`Our community ${word} are for our community members. Apply for membership, and our team will review your application.`);
      await expect(box(page).locator('.cm-actions button')).toHaveText(['Apply for MicroMobility’s Community Membership', 'Book Open Sports Day']); // and the ride open to everyone, by name (2026-12-30)
      await box(page).locator('.x-close').click();
      await expect(box(page)).toHaveCount(0);
    }
    expect(asked.length).toBe(1);
  });

  test('an application already in: said, with its own page behind the one button', async ({ page }) => {
    await rider(page, { 'rpc:customer_community_me': { pending: true, member: false, track: TRACK } });
    await page.route('https://micromobility.sa/community/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>status</title>' }));
    await page.locator('#land-events .hx-x[data-hx="swim"]').click();
    await expect(box(page).locator('.lkr-m')).toHaveText('Your application is with our team.');
    await expect(box(page).locator('.cm-actions button')).toHaveText(['See my application', 'Book Open Sports Day']);
    await box(page).locator('.lkr-see').click();
    await page.waitForURL('https://micromobility.sa/community/registration**');
    expect(page.url()).toBe(`https://micromobility.sa/community/registration?track=${TRACK}&lang=en`);
  });

  test('no answer about the application: Apply stays, and the pop-up does not wait for it', async ({ page }) => {
    await rider(page, { 'rpc:customer_community_me': { __rpcError: { status: 500, code: 'XX000', message: 'boom' } } });
    await page.locator('#land-events .hx-x[data-hx="swim"]').click();
    await expect(box(page).locator('.cm-apply')).toBeVisible();
    await page.evaluate(`closeConfirm();S._lkMe={id:'c1',at:0,on:false,track:'',p:new Promise(()=>{})}`);
    await page.locator('#land-events .hx-x[data-hx="swim"]').click();
    await page.locator('#land-events .hx-x[data-hx="swim"]').click({ force: true, timeout: 800 }).catch(() => {}); // a second tap
    await expect(box(page).locator('.cm-apply')).toBeVisible({ timeout: 4000 });
    await expect(box(page)).toHaveCount(1);
  });

  test('an old yes stands while it is asked again without an answer', async ({ page }) => {
    await rider(page, { 'rpc:customer_community_me': { pending: true, member: false, track: TRACK } });
    await page.waitForFunction(`S._lkMe&&S._lkMe.on&&!S._lkMe.p`);
    await page.evaluate(`S._lkMe.at=Date.now()-11*6e4;(()=>{const f=sb.rpc.bind(sb);sb.rpc=(n,...a)=>n==='customer_community_me'?new Promise(()=>{}):f(n,...a);})()`);
    await page.locator('#land-events .hx-x[data-hx="swim"]').click();
    await expect(box(page).locator('.lkr-m')).toHaveText('Your application is with our team.', { timeout: 4000 });
    await expect(box(page).locator('.cm-apply')).toHaveCount(0);
  });

  test('a sign-in that ends takes the box with it: the next person on the phone does not read of an application', async ({ page }) => {
    await rider(page, { 'rpc:customer_community_me': { pending: true, member: false, track: TRACK } });
    await page.locator('#land-events .hx-x[data-hx="swim"]').click();
    await expect(box(page).locator('.lkr-in')).toBeVisible();
    await page.evaluate(`doLogout(true)`);
    await expect(box(page)).toHaveCount(0);
    expect(await page.evaluate(`[S._lkMe,S._acb,localStorage.getItem('mm_acb')]`)).toEqual([null, null, null]);
  });

  test('Arabic: the name, the waiting line and the button', async ({ page }) => {
    await rider(page, { 'rpc:customer_community_me': { pending: true, member: false, track: TRACK } }, { lang: 'ar' });
    await page.locator('#land-events .hx-x[data-hx="fri"]').click();
    await expect(box(page).locator('#cm-title')).toHaveText('جولة الجمعة');
    await expect(box(page).locator('.lkr-m')).toHaveText('طلبك لدى فريقنا.');
    await expect(box(page).locator('.lkr-see')).toHaveText('عرض طلبي');
  });
});

const GIVEN = [{ slug: 'spirit', icon: 'heart', color: 'red', name: 'Race Spirit', system: true, at: '2026-12-22T10:00:00Z' }];
const BADGES = { 'rpc:customer_my_badges': GIVEN, 'rpc:badge_catalog': [], 'rpc:badge_weeks': [], 'rpc:badge_seasons': [], 'rpc:customer_referral': { ok: true, on: true, code: 'K7MQ2X', joined: 0, rode: 0, rewards: [] } };
const RIDES = ['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-24', '2026-12-10'].map((d, i) => done('d' + i, d, { queue_num: i === 4 ? 1 : 9 }));

test.describe('@customer:account the newest badges on the card', () => {
  test('three newest, newest first, with the count; a tap opens Badges, where the strip is left out; the next visit draws it at once', async ({ page }) => {
    await rider(page, { ...BADGES, sessions: [...SESS, ...RIDES.map((r) => jcc(String(r.session_id), { status: 'closed' }))], queue_entries: RIDES });
    await page.evaluate(`localStorage.setItem('cq_bdg_seen_c1',String(Date.now()+864e5*30));setCustTab('account')`); // no new-badge pop-up over the card
    const h0 = await page.evaluate(() => document.querySelector('#tab-account .acc-idc')!.getBoundingClientRect().height); // the place is kept before the badges are known
    const strip = page.locator('#tab-account button#acb');
    await expect(strip.locator('.bdg-m')).toHaveCount(3);
    expect(await page.evaluate(() => document.querySelector('#tab-account .acc-idc')!.getBoundingClientRect().height)).toBe(h0);
    // given on the 22nd; the fifth ride on the 10th brought Regular and a first number 1
    await expect.poll(() => page.evaluate(`S._acb.b.map(b=>b.slug)`)).toEqual(['spirit', 'regular', 'front_row']);
    await expect.poll(() => page.evaluate(`JSON.parse(localStorage.getItem('mm_acb')||'{}').n===S._acb.n`)).toBe(true);
    const n = await strip.locator('.acb-n').textContent();
    await strip.click();
    await expect(page.locator('#mr-badges-host .mr-badges-n')).toHaveText(n!);
    await expect(strip).toBeHidden();
    await page.locator('#acc-id').click();
    await expect.poll(() => page.evaluate(`S.accPage`)).toBe('personal');
    // from the kept copy, in the first paint
    await page.evaluate(`S._acb=null;setCustTab('myrides')`);
    expect(await page.evaluate(`(()=>{setCustTab('account');return document.querySelectorAll('#acb .bdg-m').length;})()`)).toBe(3);
    await page.evaluate(`doLogout()`);
    await expect.poll(() => page.evaluate(`localStorage.getItem('mm_acb')`)).toBeNull();
  });

  test('no badge: the card as it was; a first one that arrives late waits for the next visit', async ({ page }) => {
    await rider(page, { ...BADGES, 'rpc:customer_my_badges': [] });
    await page.evaluate(`setCustTab('account')`);
    await expect.poll(() => page.evaluate(`S._acb&&S._acb.n`)).toBe(0);
    await expect(page.locator('#acb')).toHaveCount(0);
    await expect(page.locator('#tab-account .acc-idc')).toHaveCount(0);
    await page.evaluate(`S._bdgMine.list=${JSON.stringify(GIVEN)};_mrBadgesPaint()`);
    await expect.poll(() => page.evaluate(`S._acb.n`)).toBe(1);
    await page.evaluate(`renderAccount()`);
    await expect(page.locator('#acb')).toHaveCount(0); // nothing grows under a thumb
    await page.evaluate(`setCustTab('myrides');setCustTab('account')`);
    await expect(page.locator('#acb .bdg-m')).toHaveCount(1);
  });
});

test.describe('@customer:home the booking card grows into its ticket', () => {
  const watch = () => { const w = window as unknown as { __vt: string[] }; w.__vt = []; const d = document as unknown as { startViewTransition?: (f: () => void) => unknown }, o = d.startViewTransition; if (o) d.startViewTransition = function (f: () => void) { const t = o.call(d, f) as { ready: Promise<void> }; t.ready.then(() => w.__vt.push('ran'), () => w.__vt.push('skipped')); return t; }; };
  const vt = (page: Page) => page.evaluate(`window.__vt`);
  const clean = (page: Page) => page.evaluate(() => !document.documentElement.classList.contains('tk-grow') && !document.querySelector('.tk-grow-el'));
  const open = async (page: Page, rows: Row[], init: () => void = watch) => {
    await rider(page, { queue_entries: rows }, { init });
    await page.evaluate(() => document.documentElement.classList.remove('lite')); // whatever the machine running this holds
    await page.waitForFunction(`S._lkOn===1`);
  };

  test('one movement, taps keep working through it, and Back has none', async ({ page }) => {
    await open(page, [bk()]);
    await page.locator('.land-today-b').click();
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
    await expect.poll(() => vt(page)).toEqual(['ran']);
    await expect.poll(() => clean(page)).toBe(true);
    await page.goBack();
    await expect(page.locator('.land-today-b')).toBeVisible();
    expect(await vt(page)).toEqual(['ran']);
    // stretched to four seconds, a tap on the bar is taken at once and ends it
    await page.addStyleTag({ content: 'html.tk-grow::view-transition-group(mm-tk){animation-duration:4s!important}' });
    await page.locator('.land-today-b').click();
    await expect.poll(() => vt(page)).toEqual(['ran', 'ran']);
    const b = (await page.evaluate(() => { const r = [...document.querySelectorAll('#customer-tab-nav [data-ctab="account"],#cust-bottom-nav button:last-of-type')].map((e) => e.getBoundingClientRect()).find((x) => x.width > 0)!; return [r.x + r.width / 2, r.y + r.height / 2]; }));
    await page.mouse.click(b[0], b[1]);
    await expect.poll(() => page.evaluate('S.custTab'), { timeout: 2000 }).toBe('account');
    await expect.poll(() => clean(page), { timeout: 2000 }).toBe(true);
    if (!test.info().project.use.hasTouch) return;
    await page.evaluate('custHome()'); // and by touch
    await page.locator('.land-today-b').click();
    await expect.poll(() => vt(page)).toEqual(['ran', 'ran', 'ran']);
    await page.touchscreen.tap(b[0], b[1]);
    await expect.poll(() => page.evaluate('S.custTab'), { timeout: 2000 }).toBe('account');
  });

  test('two quick taps leave one page and nothing behind', async ({ page }) => {
    await open(page, [bk()]);
    await page.evaluate(() => { const b = document.querySelector('.land-today-b') as HTMLElement; b.click(); b.click(); });
    await expect.poll(() => page.evaluate('[S.view,S.custTab]')).toEqual(['customer', 'myrides']);
    await expect.poll(() => clean(page)).toBe(true);
    await page.goBack();
    await expect.poll(() => page.evaluate('S.view')).toBe('landing');
  });

  for (const [why, set] of [['a phone short of memory', `document.documentElement.classList.add('lite')`], ['a browser without it', `document.startViewTransition=undefined`], ['the code not here yet', `S._lkOn=0`]]) {
    test(`plain: ${why}`, async ({ page }) => {
      await open(page, [bk()]);
      await page.evaluate(set);
      await page.locator('.land-today-b').click();
      await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
      expect(await vt(page)).toEqual([]);
    });
  }
  test('plain: the stylesheet of the movement did not come', async ({ page }) => {
    await page.route('**/rider-parts/locked.css*', (r) => r.abort());
    await open(page, [bk()]);
    await page.locator('.land-today-b').click();
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
    expect(await vt(page)).toEqual([]);
    expect(await clean(page)).toBe(true);
  });
  // the rows that joined the card after it: I'm coming / Can't come on a booked one, I'm here on a waiting one
  test('with rows on the card: the card still grows, a tap on a row is the row’s own', async ({ page }) => {
    await page.clock.install({ time: NOW });
    await open(page, [bk({ session_id: '2026-12-29', coming_at: null })]);
    await page.clock.setFixedTime(Date.parse('2026-12-29T15:30:00Z')); // 6:30 PM, bikes from 8:15
    await page.evaluate(`renderLandingAvail()`);
    const yes = page.locator('.land-today .stc-yes');
    await expect(yes).toBeVisible();
    await page.locator('.land-today .stc-no').click();
    expect(await page.evaluate(`[S.view,document.documentElement.classList.contains('tk-grow')]`)).toEqual(['landing', false]);
    expect(await vt(page)).toEqual([]);
    await page.evaluate(`closeConfirm();document.querySelectorAll('.modal-backdrop').forEach(m=>m.remove())`);
    await page.locator('.land-today-b').click({ position: { x: 20, y: 20 } });
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
    await expect.poll(() => vt(page)).toEqual(['ran']);
    await expect.poll(() => clean(page)).toBe(true);
  });
  test('plain: less movement asked for', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, [bk()]);
    await page.locator('.land-today-b').click();
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
    expect(await vt(page)).toEqual([]);
  });
  test('plain: a page that must be answered opens over Bookings first', async ({ page }) => {
    await open(page, [bk()]);
    await page.evaluate(`_forceRatingPrompt=()=>{document.body.classList.add('fix-open')}`);
    await page.locator('.land-today-b').click();
    await expect.poll(() => page.evaluate('S.custTab')).toBe('myrides');
    await expect.poll(() => vt(page)).toEqual(['skipped']);
    await expect.poll(() => clean(page)).toBe(true);
  });
});

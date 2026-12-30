import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// Home, 25 December 2026: the rider's own booking first, then tonight's circuit night, then the survey and race cards; a full
// night says so and offers both ways on; the second ride after a first circuit night; a ride that cannot be booked steps back;
// a weekly ride keeps its row in a week without an open date.

const NOW = Date.parse('2026-12-27T15:15:00Z'); // Sunday 27 December 2026, 18:15 in Riyadh
const TON = '2026-12-27', TUE = '2026-12-29', SUN = '2027-01-03';
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
type Row = Record<string, unknown>;
const base = (id: string, o: Row = {}): Row => ({ id, session_date: id.slice(0, 10), day: DOW[new Date(id.slice(0, 10) + 'T12:00:00Z').getUTCDay()], status: 'open', capacity: 40, spots: 40, created_at: 1, ...o });
const jcc = (d: string, o: Row = {}) => base(d, { location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 40 }), ...o });
const FBK = { status: 'closed', bike_slots: '{"_time":"21:00 - 23:00","_fbk":1}' };
const com = (id: string, k: string, tm: string, o: Row = {}) => base(id, { event_kind: 'community', ride_kind: k, needs_approval: false, bike_slots: JSON.stringify({ _time: tm }), ...o });
const SATS = ['2026-12-05', '2026-12-12', '2026-12-19'].map((d) => com(d + '-sat', 'saturday', '06:00 - 06:30', { status: 'closed' }));
const bk = (o: Row = {}): Row => ({ id: 'q1', customer_id: 'c1', session_id: TON, session_date: TON, status: 'waiting', queue_num: 4, name: 'Sara Haddad', type_preference: 'Road', height: 168, price: 57.5, created_at: 5, waiver_version: 'x', ...o });
const old = (o: Row = {}) => bk({ id: 'o1', session_id: '2026-12-20', session_date: '2026-12-20', status: 'done', paid: true, rating_bike: 9, rating_exp: 9, rating_detail: { got_booked: true }, ...o });
const PARTY = [old(), old({ id: 'o2', name: 'Omar Haddad', type_preference: 'Hybrid', height: 180, queue_num: 5, rating_bike: null, rating_exp: null, rating_detail: null })];
const GONE = old({ id: 'x1', status: 'cancelled', rating_bike: null, rating_detail: null }); // an account that has booked before, with nothing now

async function rider(page: Page, sessions: Row[], rows: Row[], o: { mem?: boolean; lang?: string; before?: () => Promise<void> } = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions, bikes: [], site_content: [{ key: 't100.countdown', value: true }, { key: 't100.at', value: '2027-04-23T00:00:00+03:00' }], queue_entries: rows, 'rpc:my_bookings': rows, 'rpc:community_member': !!o.mem });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', gender: 'female', birth_date: '1995-05-05', nationality: 'SA', height: 168, session_token: 'tok' });
  if (o.before) await o.before();
  await page.goto('/' + (o.lang ? '?lang=' + o.lang : ''));
  if (o.before) return;
  await waitForSb(page);
  await page.waitForFunction(`S._qMine==='c1'&&_t1LandOn()`);
}
const order = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#land-events :is(.land-today,.hx-hold,.osd-hero-w,.t1-land,.hx)')].filter((e) => e.getClientRects().length).map((e) => e.classList[0]));
const step = (page: Page) => page.evaluate(`[S.view,S.selSession,S.regStep]`);
const form = (page: Page) => page.evaluate(`[S.regQty,S.regBikeTypes,S.regBikeHeights]`); // one rider is the account's own: no name is kept
const pick = (page: Page) => page.evaluate(`[S.view,S.selEvent,S.selSession]`);
// the lowest contrast a text has on the plain colour behind it, worked out in the page
const ratio = (page: Page, fg: string, bg: string) => page.evaluate(([f, b]) => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const rgb = (x: string) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 1, 1); c.fillStyle = x; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const L = (x: string) => { const [r, g, b2] = rgb(x).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
  const [hi, lo] = [L(f), L(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05);
}, [fg, bg]);

// the lowest contrast a colour has against any pixel of a row's picture, over the part its words may fill (three quarters)
const darkest = (page: Page, fg: string, png: string) => page.evaluate(async ([f, b64]) => {
  const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
  const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
  const c = cv.getContext('2d', { willReadFrequently: true })!;
  const lum = (d: ArrayLike<number>, i: number) => { const v = [0, 1, 2].map((j) => { const x = d[i + j] / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  c.fillStyle = f; c.fillRect(0, 0, 1, 1); const t = lum(c.getImageData(0, 0, 1, 1).data, 0);
  c.drawImage(im, 0, 0); const x0 = Math.round(im.width * 0.04), y0 = Math.round(im.height * 0.2);
  const d = c.getImageData(x0, y0, Math.round(im.width * 0.72), Math.round(im.height * 0.6)).data;
  let min = 99; for (let i = 0; i < d.length; i += 4) { const g = lum(d, i); min = Math.min(min, (Math.max(g, t) + 0.05) / (Math.min(g, t) + 0.05)); } return min;
}, [fg, png]);

test.describe('@customer:home-order the own booking first', () => {
  test('a booking on any day, then the race card; the circuit card goes back under it', async ({ page }) => {
    await rider(page, [jcc(TON), jcc(TUE), jcc(SUN)], [bk({ session_id: TUE, session_date: TUE }), bk({ id: 'q2', name: 'Omar Haddad', session_id: TON, session_date: TON, status: 'cancelled' })]);
    expect(await order(page)).toEqual(['land-today', 'osd-hero-w', 't1-land', 'hx']); // tonight has no place of theirs
    await expect(page.locator('.land-today-n')).toHaveText('#4');
    await page.locator('.land-today').click();
    await page.waitForFunction(`S.view==='customer'&&S.custTab==='myrides'`);
  });
  test('a place on tonight: the booking, then the race card', async ({ page }) => {
    await rider(page, [jcc(TON), jcc(TUE)], [bk()]);
    expect(await order(page)).toEqual(['land-today', 't1-land', 'osd-hero-w', 'hx']);
    await expect(page.locator('.osd-hero-s')).toContainText('Tue 29 Dec');
  });
  test('no circuit tonight and booked before: the page as it was', async ({ page }) => {
    await rider(page, [jcc(TUE)], [GONE]);
    expect(await order(page)).toEqual(['t1-land', 'osd-hero-w', 'hx']);
  });
  test('never booked: the circuit card first on any day', async ({ page }) => {
    await rider(page, [jcc(TUE)], []);
    expect(await order(page)).toEqual(['osd-hero-w', 't1-land', 'hx']);
  });
  test('until the bookings are read an empty card holds the top, and the booking takes its place', async ({ page }) => {
    let let0 = () => {};
    const gate = new Promise<void>((r) => { let0 = r; });
    await rider(page, [jcc(TUE)], [bk({ session_id: TUE, session_date: TUE })], { before: async () => {
      await page.addInitScript(() => localStorage.setItem('mm_hx', JSON.stringify({ id: 'c1', d: '2026-12-29', h: 188 })));
      await page.route(/rest\/v1\/(rpc\/my_bookings|queue_public|queue_entries)/, async (r) => { await gate; await r.fallback(); });
    } });
    const hold = page.locator('#hx-hold');
    await expect(hold).toBeVisible();
    await expect(page.locator('#land-events .t1-land')).toHaveCount(0); // nothing to tap that could move
    let a = { y: 0, height: 0 }; // Home is drawn once more as it opens: measured between two drawings there is no box
    await expect.poll(async () => { a = (await hold.boundingBox()) || a; return Math.round(a.height); }).toBe(188);
    let0();
    await expect(page.locator('#land-events .land-today')).toBeVisible();
    await expect(hold).toHaveCount(0);
    await expect.poll(async () => { const b = await page.locator('#land-events .land-today').boundingBox(); return b ? Math.abs(b.y - a.y) : 99; }).toBeLessThan(1);
    await expect(page.locator('#land-events .t1-land')).toBeVisible();
    await expect.poll(() => page.evaluate(`JSON.parse(localStorage.getItem('mm_hx')).d`)).toBe(TUE);
  });
  test('a rider this phone knows has nothing booked never sees the empty card; a read that failed lets the page through', async ({ page }) => {
    let let0 = () => {};
    const gate = new Promise<void>((r) => { let0 = r; });
    await rider(page, [jcc(TUE)], [GONE], { before: async () => {
      await page.addInitScript(() => localStorage.setItem('mm_hx', JSON.stringify({ id: 'c1', d: '', h: 0 })));
      await page.route(/rest\/v1\/(rpc\/my_bookings|queue_public|queue_entries)/, async (r) => { await gate; await r.fulfill({ status: 500, body: '{"message":"x"}' }); });
    } });
    await expect(page.locator('#lq-greet')).toBeVisible();
    await expect(page.locator('#hx-hold')).toHaveCount(0);
    let0();
    await expect(page.locator('#land-events .t1-land')).toBeVisible();
    await expect(page.locator('#hx-hold')).toHaveCount(0);
  });
  test('an account this phone does not know yet: the empty card and placeholders, nothing to tap that could move', async ({ page }) => {
    let let0 = () => {};
    const gate = new Promise<void>((r) => { let0 = r; });
    await rider(page, [jcc(TUE)], [GONE], { before: async () => {
      await page.route(/rest\/v1\/(rpc\/my_bookings|queue_public|queue_entries)/, async (r) => { await gate; await r.fallback(); });
    } });
    await expect(page.locator('#hx-hold')).toBeVisible();
    await expect(page.locator('#land-events :is(.t1-land,.osd-hero-w,.hx-x)')).toHaveCount(0);
    let0();
    await expect(page.locator('#land-events .t1-land')).toBeVisible();
    await expect(page.locator('#hx-hold')).toHaveCount(0);
  });
  test('no signal and nothing kept on the phone: the empty card goes and the page stands', async ({ page }) => {
    await rider(page, [jcc(TUE)], [], { before: async () => { await page.route(/rest\/v1\/(rpc\/my_bookings|queue_public|queue_entries)/, (r) => r.abort()); } });
    await expect(page.locator('#land-events .t1-land')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('#hx-hold')).toHaveCount(0);
    await expect(page.locator('#osd-hero-go')).toHaveText('Book');
  });
  test('two bookings on one day and a waitlisted one: the card keeps its words', async ({ page }) => {
    await rider(page, [jcc(TON), jcc(TUE)], [bk({ status: 'waitlist' }), bk({ id: 'q2', name: 'Omar Haddad', status: 'waitlist', queue_num: 5 })]);
    await expect(page.locator('.land-today')).toHaveClass(/\bwl\b/);
    await expect(page.locator('.land-today-n')).toHaveText('#4, #5'); // the booking numbers (the owner, 2026-12-25), never the waitlist's
    for (const q of ['.land-today-k', '.land-today-v', '.wl-collect']) {
      const col = await page.locator('.land-today ' + q).evaluate((e) => getComputedStyle(e).color);
      expect(await ratio(page, col, q === '.land-today-k' ? '#F2C66D' : '#FFFFFF'), q).toBeGreaterThan(4.5); // an outline on white, its mark filled
    }
  });
  test('signing out drops the phone\'s notes', async ({ page }) => {
    await rider(page, [jcc(TUE), ...SATS], [bk({ session_id: TUE, session_date: TUE })]);
    await expect.poll(() => page.evaluate(`!!localStorage.getItem('mm_hx')&&!!localStorage.getItem('mm_wk')`)).toBe(true);
    await page.evaluate(`doLogout()`);
    expect(await page.evaluate(`[localStorage.getItem('mm_hx'),localStorage.getItem('mm_wk')]`)).toEqual([null, null]);
  });
  test('the countdown on the card reads on its ground', async ({ page }) => {
    await rider(page, [jcc(TON)], [bk()]);
    const cd = page.locator('.land-today .tk-cd');
    await expect(cd).toBeVisible();
    const col = await cd.evaluate((e) => getComputedStyle(e).color);
    for (const g of ['#06346F', '#0A4C96']) expect(await ratio(page, col, g)).toBeGreaterThan(4.5); // the circuit card's navy, dark to light
  });
  test('a booking further away than tomorrow names its day and counts no hours', async ({ page }) => {
    await rider(page, [jcc(TON), jcc(TUE)], [bk({ session_id: TUE, session_date: TUE })]);
    await expect(page.locator('.land-today-n')).toHaveText('#4');
    await expect(page.locator('.land-today .tk-cd')).toHaveCount(0);
  });
});

test.describe('@customer:home-full a full night answered', () => {
  test('full with a waitlist: tonight is named, with its waitlist and the next night with places', async ({ page }) => {
    await rider(page, [jcc(TON, { status: 'full' }), jcc(TUE, { status: 'full' }), jcc(SUN)], [GONE]);
    expect((await order(page))[0]).toBe('osd-hero-w');
    await expect(page.locator('.osd-hero-s')).toContainText('Today · 9 PM');
    await expect(page.locator('.osd-hero-st')).toHaveText('Waitlist');
    await expect(page.locator('#osd-hero-go')).toHaveText('Join waitlist');
    await expect(page.locator('#osd-hero-nx')).toHaveText('Book Sun 3 Jan');
    await expect(page.locator(`.hx-d[data-hx-d="${SUN}"]`)).toHaveCount(0); // said once
    await page.locator('#osd-hero-go').click();
    await expect.poll(() => pick(page)).toEqual(['customer', 'jcc', TON]);
    await page.evaluate(`custHome()`);
    await page.locator('#osd-hero-nx').click();
    await expect.poll(() => pick(page)).toEqual(['customer', 'jcc', SUN]);
  });
  test('fully booked with no waitlist: those words and the next night alone; places back: Book again', async ({ page }) => {
    await rider(page, [jcc(TON, FBK), jcc(TUE)], [GONE]);
    await expect(page.locator('.osd-hero-st')).toHaveText('Fully booked');
    await expect(page.locator('#osd-hero-go')).toHaveCount(0);
    await expect(page.locator('#osd-hero-nx')).toHaveText('Book Tue 29 Dec');
    await page.evaluate(`(()=>{const s=S.sessions.find(x=>x.id==='${TON}');s.status='open';renderLandingAvail();})()`);
    await expect(page.locator('#osd-hero-go')).toHaveText('Book');
    await expect(page.locator('#osd-hero-nx')).toHaveCount(0);
  });
  test('every bike type taken while the night still counts as open is a waitlist, as in the dates list; no later night: one button', async ({ page }) => {
    await rider(page, [jcc(TON)], [GONE]);
    await page.evaluate(`_sessWl=()=>true;renderLandingAvail()`);
    await expect(page.locator('#osd-hero-go')).toHaveText('Join waitlist');
    await expect(page.locator('#osd-hero-nx')).toHaveCount(0);
  });
  test('a Fully booked date in the list: the next date is a button to it', async ({ page }) => {
    await rider(page, [jcc(TON, FBK), jcc(TUE), jcc(SUN)], [GONE]);
    await page.evaluate(`selectEvent('jcc')`);
    const go = page.locator('#tab-register .sess-fbk-go');
    await expect(go).toHaveText('Book Tue 29 Dec');
    await expect(page.locator('#tab-register .sess-fbk-l')).toHaveCount(0);
    expect((await go.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const box = (await go.boundingBox())!, st = (await page.locator('#tab-register .sess-card-fbk .sess-card-spots').boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(st.y + st.height - 8); // under "Fully booked", not over it (the button's own words sit in its middle)
    await page.evaluate(`document.querySelector('.sess-fbk-go').click();document.querySelector('.sess-fbk-go').click()`); // two taps are one
    await expect.poll(() => step(page)).toEqual(['customer', TUE, 2]); // a button that names a night goes on to the next question
    await page.goBack();
    await expect.poll(() => step(page)).toEqual(['customer', TUE, 1]);
    await expect(page.locator(`[id="sc-${TUE}"]`)).toHaveAttribute('aria-checked', 'true');
    await page.goBack();
    await expect.poll(() => page.evaluate('S.view')).toBe('landing');
  });
  test('a Fully booked date in the list, a rider whose last night was for one: the last step with that bike', async ({ page }) => {
    await rider(page, [jcc('2026-12-20', { status: 'closed' }), jcc(TON, FBK), jcc(TUE)], [old({ rating_bike: 5 })]);
    await page.evaluate(`selectEvent('jcc')`);
    await page.locator('#tab-register .sess-fbk-go').click();
    await expect.poll(() => step(page)).toEqual(['customer', TUE, 3]);
    expect(await form(page)).toEqual([1, ['Road'], ['168']]);
  });
  test('the next date not open yet: the words stay with its Remind me bell', async ({ page }) => {
    await rider(page, [jcc(TON, FBK), jcc(SUN)], [GONE]);
    await page.evaluate(`_bwOpensOn=(s)=>s&&s.id==='${SUN}'?{day:'2027-01-01',at:''}:null;_bwWinOn=_bwOpensOn;selectEvent('jcc')`);
    const wrap = page.locator('#tab-register .sess-wrap').first();
    await expect(wrap.locator('.sess-fbk-l')).toHaveText('See you at the next session');
    await expect(wrap.locator('.orm-btn')).toHaveText('Remind me');
  });
  test('the last place goes at Confirm: the next date by name beside the two ways on', async ({ page }) => {
    await rider(page, [jcc(TON, { status: 'full' }), jcc(TUE)], [GONE]);
    await page.evaluate(`selectEvent('jcc').then(()=>selectSessCard('${TON}')).then(()=>{S.regQty=2;S.regBikeTypes=['Road','Hybrid'];S.regBikeHeights=['168','180'];_placeGone(_sessGet('${TON}'));})`);
    const d = page.locator('.pg-dlg');
    await expect(d.locator('button')).toHaveText(['Choose another ride', 'Book Tue 29 Dec', 'Join waitlist']);
    await d.locator('button', { hasText: 'Book Tue' }).click();
    await expect.poll(() => pick(page)).toEqual(['customer', 'jcc', TUE]);
    await expect.poll(() => step(page)).toEqual(['customer', TUE, 2]);
    expect(await page.evaluate(`[S.regQty,S.regBikeTypes,S.regBikeHeights]`)).toEqual([2, ['Road', 'Hybrid'], ['168', '180']]);
  });
  test('the last place goes at Confirm: the bike just chosen goes along, not the one of the last booking', async ({ page }) => {
    await rider(page, [jcc('2026-12-20', { status: 'closed' }), jcc(TON, { status: 'full' }), jcc(TUE)], [old({ rating_bike: 5 })]);
    await page.evaluate(`(S.loggedIn||getSession()).type_preference='Hybrid';selectEvent('jcc').then(()=>selectSessCard('${TON}')).then(()=>{S.regRiderNames=['Sara Haddad'];S.regBikeTypes=['Hybrid'];S.regBikeHeights=['168'];S.regStep=3;renderRegister();_placeGone(_sessGet('${TON}'));})`);
    await page.locator('.pg-dlg button', { hasText: 'Book Tue' }).click();
    await expect.poll(() => step(page)).toEqual(['customer', TUE, 2]);
    expect(await form(page)).toEqual([1, ['Hybrid'], ['168']]);
  });
  test('Arabic: the full night in its words, with no command', async ({ page }) => {
    await rider(page, [jcc(TON, { status: 'full' }), jcc(TUE)], [GONE], { lang: 'ar' });
    await expect(page.locator('.osd-hero-st')).toHaveText('قائمة الانتظار');
    await expect(page.locator('#osd-hero-nx')).toHaveText(/^حجز الثلاثاء 29/);
  });
});

test.describe('@customer:home-again the second ride', () => {
  const NIGHTS = [jcc('2026-12-20', { status: 'closed' }), jcc(TUE), jcc(SUN)];
  test('Ride again: last time\'s bikes on the card, the whole party filled in on the night', async ({ page }) => {
    await rider(page, NIGHTS, PARTY);
    await expect(page.locator('.osd-hero-t')).toHaveText('Ride again');
    await expect(page.locator('.osd-hero-ag')).toHaveText('As last time: Road, Hybrid');
    await expect(page.locator('.osd-hero-s')).toContainText('Tue 29 Dec');
    await page.locator('#osd-hero-go').click();
    await page.waitForFunction(`S.regStep===2`);
    expect(await page.evaluate(`[S.selSession,S.regQty,S.regRiderNames,S.regBikeTypes,S.regBikeHeights]`)).toEqual([TUE, 2, ['Sara Haddad', 'Omar Haddad'], ['Road', 'Hybrid'], ['168', '180']]);
    await expect(page.locator('#tab-register .rcx-home')).toHaveCount(0); // the old offer on the first step went
  });
  test('one rider: the last step, filled in, whatever the form held; the phone\'s Back is Home', async ({ page }) => {
    await rider(page, NIGHTS, [old()]);
    await page.evaluate(`S.regQty=2;S.regRiderNames=['Someone','Else'];S.regBikeTypes=['Mountain','Mountain'];S.regBikeHeights=['150','150']`);
    await page.evaluate(`document.getElementById('osd-hero-go').click();document.getElementById('osd-hero-go').click()`);
    await expect.poll(() => step(page)).toEqual(['customer', TUE, 3]);
    expect(await form(page)).toEqual([1, ['Road'], ['168']]);
    await expect(page.locator('#reg-waiver-cb')).not.toBeChecked();
    await page.goBack();
    await expect.poll(() => page.evaluate('S.view')).toBe('landing');
  });
  test('a party: the phone\'s Back from the bikes is Home', async ({ page }) => {
    await rider(page, NIGHTS, PARTY);
    await page.locator('#osd-hero-go').click();
    await expect.poll(() => step(page)).toEqual(['customer', TUE, 2]);
    await page.goBack();
    await expect.poll(() => page.evaluate('S.view')).toBe('landing');
  });
  test('the riders of the night they rode, not of one they missed since', async ({ page }) => {
    await rider(page, [...NIGHTS, jcc('2026-12-22', { status: 'closed' })], [old(), old({ id: 'n1', session_id: '2026-12-22', session_date: '2026-12-22', status: 'no_show', paid: false, type_preference: 'Mountain', rating_bike: null, rating_exp: null, rating_detail: null })]);
    await expect(page.locator('.osd-hero-ag')).toHaveText('As last time: Road');
    await page.locator('#osd-hero-go').click();
    await expect.poll(() => step(page)).toEqual(['customer', TUE, 3]);
    expect(await form(page)).toEqual([1, ['Road'], ['168']]);
  });
  test('one rider whose bike is closed that night: the bike step', async ({ page }) => {
    await rider(page, [NIGHTS[0], jcc(TUE, { closed_types: ['Road'] })], [old()]);
    await page.locator('#osd-hero-go').click();
    await expect.poll(() => step(page)).toEqual(['customer', TUE, 2]);
    expect(await page.evaluate(`S.regBikeTypes[0]||null`)).toBeNull();
  });
  test('a type closed that night is left to pick', async ({ page }) => {
    await rider(page, [NIGHTS[0], jcc(TUE, { closed_types: ['Hybrid'] })], PARTY);
    await page.locator('#osd-hero-go').click();
    await page.waitForFunction(`S.regStep===2`);
    expect(await page.evaluate(`[S.regBikeTypes[0],S.regBikeTypes[1]||null]`)).toEqual(['Road', null]);
  });
  for (const [why, sessions, rows] of [
    ['the bike scored 6', NIGHTS, [old({ rating_bike: 6 })]],
    ['not the bike they booked', NIGHTS, [old({ rating_detail: { got_booked: false } })]],
    ['nobody said which bike', NIGHTS, [old({ rating_detail: {} })]],
    ['the next night is a week away', [NIGHTS[0], jcc(SUN)], [old()]],
    ['the one ride was somebody else\'s', NIGHTS, [old({ name: 'Omar Haddad', height: 180 })]],
    ['a second night ridden', [...NIGHTS, jcc('2026-12-13', { status: 'closed' })], [old(), old({ id: 'o9', session_id: '2026-12-13', session_date: '2026-12-13' })]],
    ['more than 30 days ago', [jcc('2026-11-22', { status: 'closed' }), jcc(TUE)], [old({ session_id: '2026-11-22', session_date: '2026-11-22' })]],
    ['something booked', NIGHTS, [old(), bk({ session_id: SUN, session_date: SUN })]],
  ] as [string, Row[], Row[]][]) test('the ordinary card: ' + why, async ({ page }) => {
    await rider(page, sessions, rows);
    await expect(page.locator('.osd-hero-t')).toHaveText('Open Sports Day');
    await expect(page.locator('#osd-hero-go')).toHaveText('Book');
  });
});

test.describe('@customer:home-colour what can be booked stands out', () => {
  test('a locked row is pale in its own hue and reads on every ride\'s ground; an open one keeps its colour', async ({ page }) => {
    await rider(page, [jcc(TUE), com('2027-01-02-sat', 'saturday', '06:00 - 06:30')], [GONE]);
    const row = page.locator('.hx-x[data-hx="saturday"]');
    await expect(row).toHaveClass(/hx-lock/);
    expect((await row.boundingBox())!.height).toBeLessThan(76);
    await page.evaluate('renderLandingAvail=()=>{}'); // Home stands still while its row is dressed as one ride after another: a slow phone draws it again between two pictures
    for (const k of ['saturday', 'wed', 'fri', 'swim', 'workshop', 'yoga', 'farm', 'paint', 'blood', 'ktbus', 'petromin', 'runher', 'defe5k', 'ktri', 'tyouth', 'rm10k', 'jcc']) {
      const col = await row.evaluate((e, kind) => { e.setAttribute('class', 'hx-x hx-lock ev-' + kind); const c = e.querySelector('.hx-x-c') as HTMLElement; c.style.visibility = 'hidden'; return getComputedStyle(e).color; }, k);
      const png = (await row.screenshot({ animations: 'disabled' })).toString('base64');
      expect(await darkest(page, col, png), k).toBeGreaterThanOrEqual(4.7);
    }
  });
  test('a member meets the drawn circuit card in place of the white one, and no circuit row', async ({ page }) => {
    await rider(page, [jcc(TUE), com('2027-01-02-sat', 'saturday', '06:00 - 06:30')], [GONE], { mem: true });
    await expect(page.locator('#land-events .hx-a .osd-hero-w')).toBeVisible();
    await expect(page.locator('#osd-hero-go')).toHaveText('Book');
    await expect(page.locator('#land-next')).toHaveCount(0);
    await expect(page.locator('.hx-x[data-hx="jcc"]')).toHaveCount(0);
    await expect(page.locator('.hx-x[data-hx="saturday"]')).not.toHaveClass(/hx-lock/);
  });
});

test.describe('@customer:home-weekly a weekly ride between dates', () => {
  const CLOSED = com('2027-01-02-sat', 'saturday', '06:00 - 06:30', { status: 'closed' });
  const sat = (page: Page) => page.locator('.hx-x[data-hx="saturday"]');
  test('a member reads its day and hour; its list says the same', async ({ page }) => {
    await rider(page, [jcc(TUE), ...SATS, CLOSED, com('2027-01-05-sw', 'swim', '19:00 - 20:00')], [GONE], { mem: true });
    await expect(sat(page)).toContainText('Every Saturday, 6 AM');
    await sat(page).click();
    await expect(page.locator('#tab-register .cu-empty .es-msg')).toHaveText('Every Saturday, 6 AM');
    await expect(page.locator('#tab-register .reg-kind.ev-saturday')).toHaveAttribute('aria-pressed', 'true');
  });
  test('a week staff called off is named; a date that is open is the line, as before', async ({ page }) => {
    await rider(page, [jcc(TUE), ...SATS, { ...CLOSED, cancelled_at: '2026-12-26T10:00:00Z' }], [GONE], { mem: true });
    await expect(sat(page)).toContainText('No ride on Sat 2 Jan');
    await page.evaluate(`(()=>{const s=S.sessions.find(x=>x.id==='2027-01-02-sat');s.status='open';s.cancelled_at=null;renderLandingAvail();})()`);
    await expect(sat(page)).toContainText('Sat 2 Jan · 6 AM');
  });
  test('not a member: the lock and no date', async ({ page }) => {
    await rider(page, [jcc(TUE), ...SATS, CLOSED], [GONE]);
    await expect(sat(page)).toHaveClass(/hx-lock/);
    await expect(sat(page)).toHaveText(/Community members\s*$/);
    await expect(sat(page)).not.toContainText(/Every|Dec|Jan/);
  });
  test('two dates, or the last one more than three weeks ago: no row', async ({ page }) => {
    await rider(page, [jcc(TUE), ...SATS.slice(1), ...['2026-11-13', '2026-11-20', '2026-11-27'].map((d) => com(d + '-fri', 'fri', '05:30 - 06:00', { status: 'closed' }))], [GONE], { mem: true });
    await expect.poll(() => page.evaluate(`(S._wk||[]).length`)).toBe(5);
    await page.evaluate(`renderLandingAvail()`);
    await expect(page.locator('.hx-x')).toHaveCount(0);
  });
  test('a pool session called off uses no ride word', async ({ page }) => {
    await rider(page, [jcc(TUE), ...['2026-12-09', '2026-12-16', '2026-12-23'].map((d) => com(d + '-sw', 'swim', '19:00 - 20:00', { status: 'closed' })), com('2026-12-30-sw', 'swim', '19:00 - 20:00', { status: 'closed', cancelled_at: '2026-12-26T10:00:00Z' })], [GONE], { mem: true });
    await expect(page.locator('.hx-x[data-hx="swim"]')).toContainText('No session on Wed 30 Dec');
  });
});

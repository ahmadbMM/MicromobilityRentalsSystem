import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, captureBookingRows, type Fixtures } from './helpers/supabase';

// The Experiences review of 2026-12-01 (the owner marked every item "Fix"), the booking app's share:
//   XG05  a short name for every kind on the kind switch, a row that scrolls with a fading end, the List / Calendar
//         switch on its own line under it
//   XL06-B / XG09  no customer screen counts places: "Few spots left", the waitlist word, "Fully booked", or nothing
//   XG10  the Open Sports Day card's line is read from the circuit's dates ("Next: Tue 1 Dec · 9 PM")
//   XG11  Details / About: a close mark in the top corner, and the buttons stay inside the box on a 390 x 844 screen
//   XG12  two sessions on one day keep their own heights
//   XG13  the step's name alone until a date is picked, then "Step N of M" for that kind
//   XG14  the plus of "Number of bikes" is disabled at the account's limit and says nothing
//   XG15  the chat button stays off Reserve (the booking steps, the booked screen) and clears the lists elsewhere
//   XG16  the booked screen says the number once, on the ticket
//   XG17  44px touch areas, 12px as the smallest type on the review
//   XG18  the page's description and the install description
//   XG19  a members-only card or date says so with a lock and "Community members"
//   XQ03  "booth", not "desk", on rider screens
// "Can't come" in one tap on every kind (XK06-B) is in tests/still-coming.spec.ts. All Supabase traffic is stubbed.

const NOW = '2026-12-01T10:00:00+03:00'; // a Tuesday
const comm = { status: 'open', created_at: 1, event_kind: 'community', open_to_all: false };
const jcc = (d: string, day: string, o: Record<string, unknown> = {}, slots: Record<string, unknown> = {}) => ({
  id: d, session_date: d.slice(0, 10), day, status: 'open', capacity: 250, created_at: 1,
  bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 250, _collect: '20:15', ...slots }), ...o,
});
const TUE = jcc('2026-12-01', 'Tuesday');
const SUN = jcc('2026-12-06', 'Sunday');
const LOW = jcc('2026-12-08', 'Tuesday', { capacity: 2 }, { _total: 2 }); // two places left on a night that counts
const FULL = jcc('2026-12-13', 'Sunday', { status: 'full' });
const FBK = jcc('2026-12-15', 'Tuesday', { status: 'closed' }, { _fbk: 1 });
const SAT = { ...comm, id: '2026-12-05', session_date: '2026-12-05', day: 'Saturday', capacity: 200, ride_kind: 'saturday', needs_approval: true, hide_queue: true, spots: 200, breakfast_name: 'Harbour Cafe', bike_slots: '{"_time":"06:00 - 06:30"}' };
const POOL_SAT = { ...comm, id: '2026-12-05-2', session_date: '2026-12-05', day: 'Saturday', capacity: 20, ride_kind: 'swim', needs_approval: true, hide_queue: true, spots: 20, bike_slots: '{"_time":"11:30 - 12:45"}' };
const POOL_THU = { ...comm, id: '2026-12-03', session_date: '2026-12-03', day: 'Thursday', capacity: 20, ride_kind: 'swim', needs_approval: true, hide_queue: true, spots: 20, bike_slots: '{"_time":"18:00 - 19:00"}' };
const WED = { ...comm, id: '2026-12-02-wc', session_date: '2026-12-02', day: 'Wednesday', capacity: 500, ride_kind: 'wed', needs_approval: false, hide_queue: true, spots: 500, paid_ride: true, title: 'Wednesday Community Ride', bike_slots: '{"_time":"18:30 - 19:00"}' };
const KTRI = { ...comm, id: '2026-12-04-kt', session_date: '2026-12-04', day: 'Friday', capacity: 50, ride_kind: 'ktri', needs_approval: false, hide_queue: true, spots: 50, open_to_all: true, location: 'KAUST Urban Beach', bike_slots: '{"_time":"06:00 - 11:00"}' };
const PETRO = { ...comm, id: '2026-12-09-pw', session_date: '2026-12-09', day: 'Wednesday', capacity: 40, ride_kind: 'petromin', needs_approval: false, hide_queue: false, paid_ride: true, title: "Petromin's Wednesdays", bike_slots: '{"_time":"19:00 - 21:00","_total":40}' };
const YOGA = { ...comm, id: '2026-12-10-yg', session_date: '2026-12-10', day: 'Thursday', capacity: 15, ride_kind: 'yoga', needs_approval: false, hide_queue: true, spots: 15, paid_ride: false, location: 'SILKDEER', bike_slots: '{"_time":"16:00 - 17:30"}' };
const PAINT = { ...comm, id: '2026-12-11-tp', session_date: '2026-12-11', day: 'Friday', capacity: 2, ride_kind: 'paint', needs_approval: false, hide_queue: true, spots: 2, paid_ride: true, price: 130, location: 'Red Mug Caffe', bike_slots: '{"_time":"15:00 - 18:00"}' };
const DEFE = { ...comm, id: '2026-12-12-df', session_date: '2026-12-12', day: 'Saturday', capacity: 300, ride_kind: 'defe5k', needs_approval: false, hide_queue: true, spots: 300, paid_ride: false, location: 'JCC', bike_slots: '{"_time":"19:00"}' };
const FARM = { ...comm, id: '2026-12-17-fh', session_date: '2026-12-17', day: 'Thursday', capacity: 130, ride_kind: 'farm', needs_approval: true, hide_queue: true, spots: 130, paid_ride: false, title: 'The Farmhouse Night', location: 'Farmhouse, Dhahban', bike_slots: '{"_time":"16:30 - 20:30"}' };
const ALL = [TUE, SUN, LOW, FULL, FBK, WED, POOL_THU, KTRI, SAT, POOL_SAT, PETRO, YOGA, PAINT, DEFE, FARM];
const PHONE = { width: 390, height: 844 };

async function boot(page: Page, o: { sessions?: Record<string, unknown>[]; member?: boolean; lang?: string; fx?: Fixtures; rows?: Record<string, unknown>[] } = {}) {
  await page.clock.setFixedTime(new Date(NOW));
  const rows = o.rows || [];
  await stubSupabase(page, { sessions: o.sessions || ALL, bikes: [], queue_entries: rows, queue_public: [], 'rpc:my_bookings': rows,
    'rpc:community_member': o.member !== false, 'rpc:chat_peek': { ok: true, n: 0 }, ...(o.fx || {}) });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', birth_date: '1995-05-05', nationality: 'SA', gender: 'male', height: 175 });
  await page.goto('/' + (o.lang ? `?lang=${o.lang}` : ''));
  await waitForSb(page);
  await page.evaluate('goLanding()');
}
const openList = async (page: Page, ev: 'community' | 'jcc') => {
  await page.evaluate(`selectEvent('${ev}')`);
  await expect(page.locator('#tab-register .sess-card').first()).toBeVisible();
};
/** The riders step of a circuit night, one rider. */
const ridersStep = async (page: Page, id: string) => {
  await page.evaluate(`S.selEvent='jcc';goCustomer('register')`);
  await page.evaluate(`S.selSession='${id}';S.regStep=2;S.regQty=1;S.regRiderNames=['Spec Rider'];S.regBikeHeights=['175'];S.regBikeTypes=['Hybrid'];ensureBikeSizes();renderRegister()`);
  await expect(page.locator('#tab-register #reg-qty-inc')).toBeVisible();
};
const rect = async (page: Page, sel: string) => (await page.locator(sel).first().boundingBox())!;
const reg = (page: Page) => page.locator('#tab-register');

test.describe('@customer:reserve XG05 the kind switch', () => {
  test('every kind has a short name, the row scrolls with a fading end, and the List / Calendar switch sits under it', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await boot(page);
    await openList(page, 'community');
    const chips = reg(page).locator('.reg-kind');
    await expect(chips).toHaveText(['All', 'Saturday', 'Wednesday', 'Pool', 'Petromin', 'Yoga', 'Farm night', 'DEFE 5K', 'Triathlon', 'Painting']);
    for (const b of await chips.all()) expect((await b.boundingBox())!.height, 'a 44px chip').toBeGreaterThanOrEqual(44);
    // the row scrolls sideways and fades at its end; the page itself does not scroll sideways
    const row = await reg(page).locator('.reg-kinds').evaluate((el) => {
      const c = getComputedStyle(el);
      return { over: el.scrollWidth > el.clientWidth + 40, mask: c.maskImage || c.webkitMaskImage, x: c.overflowX };
    });
    expect(row.over).toBe(true);
    expect(row.mask).toContain('linear-gradient');
    expect(row.x).toBe('auto');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(PHONE.width);
    // the switch on its own line under the chips, each button 44px
    const kr = await rect(page, '#tab-register .reg-kinds'), sw = await rect(page, '#tab-register .rc-views');
    expect(sw.y).toBeGreaterThanOrEqual(kr.y + kr.height);
    for (const b of await reg(page).locator('.rc-v').all()) { const r = (await b.boundingBox())!; expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44); }
    // a kind picked at the far end of the row is brought into sight, clear of the fade
    await reg(page).locator('.reg-kinds').evaluate((el) => { el.scrollLeft = el.scrollWidth; });
    await reg(page).locator('.reg-kind', { hasText: 'Painting' }).click();
    const on = await rect(page, '#tab-register .reg-kind.on'), kr2 = await rect(page, '#tab-register .reg-kinds');
    await expect(reg(page).locator('.reg-kind.on')).toHaveText('Painting');
    expect(on.x).toBeGreaterThanOrEqual(kr2.x);
    expect(on.x + on.width).toBeLessThanOrEqual(kr2.x + kr2.width - 30);
    await expect(reg(page).locator('.sess-card')).toHaveCount(1);
  });

  test('Arabic: short names, the row mirrored, no sideways page scroll', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await boot(page, { lang: 'ar' });
    await openList(page, 'community');
    await expect(reg(page).locator('.reg-kind')).toHaveText(['الكل', 'السبت', 'الأربعاء', 'المسبح', 'بترومين', 'يوغا', 'ليلة المزرعة', 'دفء 5 كم', 'ترايثلون', 'رسم']);
    const all = await rect(page, '#tab-register .reg-kind'), kr = await rect(page, '#tab-register .reg-kinds');
    expect(all.x + all.width).toBeGreaterThan(kr.x + kr.width - 60); // "All" at the right-hand start
    expect(await reg(page).locator('.reg-kinds').evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage)).toContain('to left');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(PHONE.width);
  });
});

test.describe('@customer:reserve XL06-B no count of places on a customer screen', () => {
  test('a card says "Few spots left" at three or fewer, and Details say a word or nothing', async ({ page }) => {
    await boot(page);
    // the picker's Featured card of a date with two places
    await expect(page.locator('#land-events .feat-card.feat-tp .sess-card-spots')).toHaveText('Few spots left');
    await expect(page.locator('#land-events')).not.toContainText(/\d+\s+spots?\s+left/i);
    // the circuit's list
    await openList(page, 'jcc');
    const card = (id: string) => reg(page).locator(`.sess-wrap:has(#sc-${id}), .sess-wrap:has([data-session="${id}"])`);
    await expect(card(LOW.id).locator('.sess-card-spots')).toHaveText('Few spots left');
    await expect(card(FULL.id).locator('.sess-card-spots')).toHaveText('Waitlist');
    await expect(card(FBK.id).locator('.sess-card-spots')).toHaveText('Fully booked');
    await expect(card(TUE.id).locator('.sess-card-spots')).toHaveCount(0);
    await expect(reg(page)).not.toContainText(/\d+\s+spots?\s+left/i);
    // Details: no Places row while open; a word otherwise
    const places = page.locator('#bike-info-modal .ev-info-facts > div', { has: page.locator('dt', { hasText: /^Places$/ }) });
    for (const [id, word] of [[TUE.id, ''], [LOW.id, 'Few spots left'], [FULL.id, 'Waitlist'], [FBK.id, 'Fully booked']] as const) {
      await page.evaluate(`showSessInfo('${id}')`);
      await expect(page.locator('#bike-info-modal .ev-info')).toBeVisible();
      if (word) await expect(places.locator('dd')).toHaveText(word); else await expect(places).toHaveCount(0);
      await expect(page.locator('#bike-info-modal')).not.toContainText(/\d+\s+spots?\s+left/i);
      await expect(page.locator('#bike-info-modal .ev-info-facts')).not.toContainText(/\b(250|248|2)\b\s*(spots|places)/i);
      await page.evaluate('closeEventInfo()');
    }
    // About this event (the picker): the next date's facts, without a count
    await page.evaluate(`goLanding();showEventInfo('jcc')`);
    await expect(page.locator('#bike-info-modal .ev-info')).toBeVisible();
    await expect(places).toHaveCount(0);
    await expect(page.locator('#bike-info-modal')).not.toContainText(/spots?\s+left/i);
    await page.evaluate('closeEventInfo()');
    // the Experiences list: the tee painting's own card and its Details
    await openList(page, 'community');
    await expect(reg(page).locator('.sess-card.tp-card .sess-card-spots')).toHaveText('Few spots left');
    await expect(reg(page)).not.toContainText(/\d+\s+spots?\s+left/i);
    await page.evaluate(`showSessInfo('${PAINT.id}')`);
    await expect(places.locator('dd')).toHaveText('Few spots left');
  });

  test('Arabic says the word too, with no number', async ({ page }) => {
    await boot(page, { lang: 'ar' });
    await openList(page, 'jcc');
    const low = reg(page).locator(`.sess-wrap:has(#sc-${LOW.id}) .sess-card-spots`);
    await expect(low).toHaveText(await page.evaluate(`t('fewSpots')`) as string);
    await expect(low).not.toContainText(/\d/);
  });
});

test.describe('@customer:landing XG10 the Open Sports Day card reads its line from the dates', () => {
  test('"Next: Tue 1 Dec · 9 PM", in the page\'s language; with no open date, no line; the Experiences card keeps its marks', async ({ page }) => {
    await boot(page);
    const line = page.locator('#land-events .landing-event-card.ev-jcc .lec-meta');
    await expect(line).toHaveText('Next: Tue 1 Dec · 9 PM');
    await expect(page.locator('#land-events')).not.toContainText('Sun & Tue');
    // the Experiences card: its kind marks, no date
    const xp = page.locator('#land-events .landing-event-card.ev-community');
    await expect(xp.locator('.lec-marks')).toHaveCount(1);
    await expect(xp).not.toContainText(/Next:|\bDec\b/);
    // tonight's ride over and the next one closed: the following open night; none open: no line
    await page.evaluate(`S.sessions=S.sessions.filter(s=>s.id!=='${TUE.id}');renderLandingAvail()`);
    await expect(line).toHaveText('Next: Sun 6 Dec · 9 PM');
    await page.evaluate(`S.sessions=S.sessions.filter(s=>s.event_kind==='community');renderLandingAvail()`);
    await expect(page.locator('#land-events .landing-event-card.ev-jcc')).toHaveCount(1);
    await expect(line).toHaveCount(0);
  });

  test('Arabic and Spanish build it with their own words and Latin digits', async ({ page }) => {
    await boot(page, { lang: 'ar' });
    const line = page.locator('#land-events .landing-event-card.ev-jcc .lec-meta');
    await expect(line).toContainText('الثلاثاء');
    await expect(line).toContainText('1 ديسمبر');
    await expect(line).toContainText('9 م');
    await expect(line).not.toContainText(/[٠-٩]/);
    await page.evaluate(`setLang('es')`);
    await expect(line).toHaveText(/^Siguiente: mar\.? 1 dic\.? · 9 PM$/);
  });
});

test.describe('@customer:reserve XG11 the Details pop-up', () => {
  test('a close mark in the top corner, and the buttons inside the box on a 390 x 844 screen', async ({ page }) => {
    await page.setViewportSize(PHONE);
    // a tall date: the Saturday ride with a line of its own under the words
    const tall = { ...SAT, description: 'Bring water, a spare tube and lights. We ride in two groups and wait at every turn; the sweep rides last. Coffee and breakfast together after the ride, at the spot we announce on the morning.' };
    await boot(page, { sessions: ALL.map((s) => (s.id === SAT.id ? tall : s)) });
    await openList(page, 'community');
    await page.evaluate(`showSessInfo('${SAT.id}')`);
    const boxEl = page.locator('#bike-info-modal .ev-info');
    await expect(boxEl).toBeVisible();
    await expect(boxEl.locator('.modal-footer button')).toHaveText(['Close', 'Choose this date']);
    await boxEl.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null)))); // the pop-up has settled
    const b = (await boxEl.boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.y + b.height).toBeLessThanOrEqual(PHONE.height);
    for (const btn of await boxEl.locator('.modal-footer button').all()) {
      const r = (await btn.boundingBox())!;
      expect(r.y, 'inside the box').toBeGreaterThanOrEqual(b.y);
      expect(r.y + r.height, 'inside the box').toBeLessThanOrEqual(b.y + b.height);
      expect(r.height).toBeGreaterThanOrEqual(44);
    }
    // the text scrolls inside the box; the buttons do not move with it
    const body = boxEl.locator('.bike-info-body');
    expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY === 'auto')).toBe(true);
    const before = (await boxEl.locator('.modal-footer .btn-primary').boundingBox())!.y;
    await body.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    expect((await boxEl.locator('.modal-footer .btn-primary').boundingBox())!.y).toBe(before);
    await expect(boxEl.locator('.ev-info-facts > div').last()).toBeInViewport();
    // the close mark: 44px, in the top end corner, a drawn icon, named
    const x = boxEl.locator('.ev-info-x'), xr = (await x.boundingBox())!;
    expect(xr.width).toBeGreaterThanOrEqual(44);
    expect(xr.height).toBeGreaterThanOrEqual(44);
    expect(xr.y - b.y).toBeLessThan(12);
    expect(b.x + b.width - (xr.x + xr.width)).toBeLessThan(12);
    await expect(x).toHaveAttribute('aria-label', 'Close');
    await expect(x.locator('svg.cu-ic')).toHaveCount(1);
    await x.click();
    await expect(boxEl).toHaveCount(0);
    // About (an event), in Arabic: the mark sits at the left
    await page.evaluate(`setLang('ar');goLanding();showEventInfo('community')`);
    await expect(boxEl).toBeVisible();
    const b2 = (await boxEl.boundingBox())!, x2 = (await boxEl.locator('.ev-info-x').boundingBox())!;
    expect(x2.x - b2.x).toBeLessThan(12);
    await page.keyboard.press('Escape');
    await expect(boxEl).toHaveCount(0);
  });
});

test.describe('@customer:reserve XG12 and XG13 the date list', () => {
  test('two sessions on one day keep their own heights', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await boot(page);
    // as a rider checked in on the ride: since 2026-12-11 the Saturday ride's breakfast stop is theirs alone (tests/breakfast-pass.spec.ts)
    await page.evaluate(`window._bfMine=()=>true`);
    await openList(page, 'community');
    const h = async (id: string) => (await rect(page, `#sc-${id}`)).height;
    const sat = await h(SAT.id), poolSat = await h(POOL_SAT.id), poolThu = await h(POOL_THU.id);
    expect(sat).toBeGreaterThan(poolSat + 10); // the ride's card carries more lines than the pool's
    expect(Math.abs(poolSat - poolThu)).toBeLessThanOrEqual(1); // the same card, alone on its day or not
  });

  test('the step\'s name alone until a date is picked, then "Step N of M" for that kind', async ({ page }) => {
    await boot(page);
    await openList(page, 'community');
    const st = reg(page).locator('.reg-stepper');
    await expect(st).toHaveAttribute('aria-label', 'Date');
    await expect(st.locator('.cu-step-lbl')).toHaveText('Date');
    await expect(st.locator('.cu-prog-n')).toHaveCount(0);
    await expect(st).not.toContainText(/Step \d of \d/);
    await expect(page).toHaveTitle('Date · MicroMobility Experiences');
    await page.evaluate(`selectSessCard('${POOL_THU.id}')`);
    await expect(st).toHaveAttribute('aria-label', 'Step 1 of 2');
    await expect(st.locator('.cu-prog-n')).toHaveText('Step 1 of 2');
    await expect(page).toHaveTitle('Date · Step 1 of 2 · MicroMobility Experiences');
    await page.evaluate(`selectSessCard('${SAT.id}')`);
    await expect(st.locator('.cu-prog-n')).toHaveText('Step 1 of 3');
    // a list whose dates all take the same steps says its count from the start, as before
    await page.evaluate(`goLanding();selectEvent('jcc')`);
    await expect(reg(page).locator('.reg-stepper')).toHaveAttribute('aria-label', 'Step 1 of 3');
  });
});

test.describe('@customer:reserve XG14 the plus at the account\'s limit', () => {
  test('disabled at three riders, silent, and the keyboard focus moves to the minus', async ({ page }) => {
    await boot(page);
    await ridersStep(page, SUN.id);
    const inc = reg(page).locator('#reg-qty-inc'), dec = reg(page).locator('#reg-qty-dec');
    await expect(inc).toBeEnabled();
    await inc.focus();
    await page.keyboard.press('Enter');
    await expect(reg(page).locator('.qty-val')).toHaveText('2');
    await expect(inc).toBeEnabled();
    await expect(inc).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(reg(page).locator('.qty-val')).toHaveText('3');
    await expect(inc).toBeDisabled();
    await expect(dec).toBeFocused(); // the plus went grey under the keyboard: the minus takes the focus
    await expect(reg(page).locator('.qty-cap-note')).toHaveCount(0); // a disabled button stays silent
    await expect(reg(page)).not.toContainText('One account can book up to');
    await dec.click();
    await expect(reg(page).locator('.qty-val')).toHaveText('2');
    await expect(inc).toBeEnabled();
  });
});

test.describe('@customer:shell XG15 the chat button never covers content', () => {
  test('off on Reserve (the date list, the steps, the booked screen); on the picker the last card clears it', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await boot(page);
    const fab = page.locator('#cht-fab');
    await expect(fab).toBeVisible();
    // the picker: at the page's end no event card lies under the button
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const f = (await fab.boundingBox())!;
    for (const c of await page.locator('#land-events .landing-event-card, #land-events .lec-about').all()) {
      const r = (await c.boundingBox())!;
      expect(r.y + r.height <= f.y || r.x + r.width <= f.x || r.y >= f.y + f.height, 'clear of the chat button').toBe(true);
    }
    // Reserve: the date list (a list with nothing to pick has no Continue bar; the button stays off all the same)
    await openList(page, 'community');
    await expect(fab).toBeHidden();
    await page.evaluate(`S.sessions.forEach(s=>{if(s.event_kind!=='community'){s.status='closed';s.bike_slots=JSON.stringify({_time:'21:00 - 23:00',_fbk:1});}});goLanding();selectEvent('jcc')`);
    await expect(reg(page).locator('.sess-card-fbk').first()).toBeVisible();
    await expect(reg(page).locator('.mm-reg-foot')).toHaveCount(0);
    await expect(fab).toBeHidden();
    // the booked screen
    await page.evaluate(`S.lastTickets=[{id:'t1',queueNum:3,name:'Spec Rider',sessionId:'${TUE.id}',sessionDay:'Tuesday',sessionDate:'${TUE.id}',status:'waiting'}];setCustTab('register')`);
    await expect(reg(page).locator('.bk-ok')).toBeVisible();
    await expect(fab).toBeHidden();
    // back on Bookings it returns
    await page.evaluate(`S.lastTickets=[];setCustTab('myrides')`);
    await expect(fab).toBeVisible();
    // and a long tab's last row ends above it
    await page.evaluate(`setCustTab('account')`);
    await expect(page.locator('#tab-account')).toBeVisible();
    const top = (await fab.boundingBox())!.y;
    await expect.poll(() => page.evaluate(() => { window.scrollTo(0, document.documentElement.scrollHeight); return document.getElementById('tab-account')!.getBoundingClientRect().bottom; })).toBeLessThanOrEqual(top);
  });
});

test.describe('@customer:reserve XG16 the booked screen says the number once', () => {
  test('no box of its own: the ticket under it carries the number', async ({ page }) => {
    await boot(page, { sessions: [SUN] });
    await captureBookingRows(page);
    await ridersStep(page, SUN.id);
    await page.evaluate(`regNextToReview();toggleWaiver(true)`);
    await reg(page).locator('.mm-reg-foot .btn-primary').click();
    const ok = reg(page).locator('.bk-ok');
    await expect(ok).toBeVisible();
    await expect(ok.locator('.bk-ok-t')).toHaveText('You’re booked');
    await expect(reg(page).locator('.bk-ok-q')).toHaveCount(0);
    await expect(ok).not.toContainText('Queue number');
    await expect(ok).not.toContainText(/#\d/);
    const labels = reg(page).locator('.ticket-card .ticket-num-label');
    await expect(labels).toHaveCount(1);
    await expect(labels).toHaveText('Queue number');
    await expect(reg(page).locator('.ticket-card .ticket-num').first()).toContainText(/#?\d+/);
  });
});

test.describe('@customer:a11y XG17 touch areas of 44px, type of 12px', () => {
  test('the About links, the "i" beside a bike type, the review\'s type', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await boot(page);
    const abouts = page.locator('#land-events .lec-about');
    await expect(abouts).toHaveText(['About', 'About this event']);
    for (const a of await abouts.all()) {
      const r = (await a.boundingBox())!;
      expect(r.height).toBeGreaterThanOrEqual(44);
      expect(r.width).toBeGreaterThanOrEqual(44);
      const card = (await a.locator('xpath=..').locator('.landing-event-card').boundingBox())!;
      expect(r.y + r.height, 'inside its card').toBeLessThanOrEqual(card.y + card.height);
    }
    // the riders step: the "i" beside each bike type
    await ridersStep(page, SUN.id);
    const infos = reg(page).locator('.type-info-btn');
    expect(await infos.count()).toBeGreaterThan(2);
    for (const i of await infos.all()) { const r = (await i.boundingBox())!; expect(r.width).toBeGreaterThanOrEqual(44); expect(r.height).toBeGreaterThanOrEqual(44); }
    for (const p of await reg(page).locator('.type-pick > .toggle-btn').all()) expect(await p.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'the pill keeps its words').toBe(true);
    // the review: no words under 12px, both Change links at 44px
    await page.evaluate(`regNextToReview()`);
    await expect(reg(page).locator('.cu-rv-chg')).toHaveCount(2);
    const small = await reg(page).evaluate((host) => [...host.querySelectorAll('*')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && [...e.childNodes].some((n) => n.nodeType === 3 && (n.textContent || '').trim()) && parseFloat(getComputedStyle(e).fontSize) < 12;
    }).map((e) => `${e.className} ${getComputedStyle(e).fontSize}`));
    expect(small).toEqual([]);
    for (const c of await reg(page).locator('.cu-rv-chg').all()) expect((await c.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test('the members pop-up\'s close mark', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await boot(page, { member: false });
    await page.locator('#land-events .landing-event-card.ev-community').click();
    const boxEl = page.locator('#confirm-modal .cm-box');
    await expect(boxEl.locator('#cm-title')).toHaveText('Community members only');
    const x = boxEl.locator('.x-close'), r = (await x.boundingBox())!, b = (await boxEl.boundingBox())!;
    expect(r.width).toBeGreaterThanOrEqual(44);
    expect(r.height).toBeGreaterThanOrEqual(44);
    expect(r.x + r.width).toBeLessThanOrEqual(b.x + b.width);
    expect(r.y).toBeGreaterThanOrEqual(b.y);
    await x.click();
    await expect(boxEl).toHaveCount(0);
  });
});

test.describe('@customer:shell XG18 the descriptions', () => {
  test('the page\'s description names what is booked here, in the page\'s language; the install description speaks of sessions', async ({ page, request }) => {
    await boot(page);
    const desc = () => page.locator('meta[name="description"]').getAttribute('content');
    expect(await desc()).toBe('Bike nights at the Jeddah Corniche Circuit, community rides, pool sessions and more. Book in a few taps.');
    await page.evaluate(`setLang('ar')`);
    await expect.poll(desc).toBe('أمسيات الدراجات في حلبة كورنيش جدة، والجولات المجتمعية، وجلسات المسبح وغيرها. احجز ببضع نقرات.');
    await page.evaluate(`setLang('fr')`);
    await expect.poll(desc).toContain('Circuit de la Corniche de Djeddah');
    // the page as served, before any script: the same English
    const html = await (await request.get('/')).text();
    expect(html).toMatch(/<meta name="?description"? content="Bike nights at the Jeddah Corniche Circuit, community rides, pool sessions and more\. Book in a few taps\.">/);
    expect(html).not.toContain('Pick a location');
    const man = await (await request.get('/manifest.json')).json();
    expect(man.description).toBe('Book bike nights at the Jeddah Corniche Circuit, community rides, pool sessions and more.');
    // every language's pack
    for (const code of ['bn', 'es', 'fr', 'hi', 'ms', 'ne', 'pt', 'tl', 'ur']) {
      const pack = JSON.parse(readFileSync(resolve(__dirname, `../i18n/${code}.json`), 'utf8')) as Record<string, string>;
      expect(pack.pageDesc, code).not.toMatch(/location|lokasi|lugar|lieu|local\b|জায়গা|लोकेशन|जगह|स्थान|جگہ/i);
      expect(pack.pageDesc.length, code).toBeGreaterThan(40);
    }
  });
});

test.describe('@customer:reserve XG19 members only is said on the card', () => {
  const mark = (root: ReturnType<Page['locator']>) => root.locator('.mo-mark');
  test('a member: the Experiences card, a Featured card and each members-only date carry a lock and "Community members"', async ({ page }) => {
    await boot(page);
    const xp = page.locator('#land-events .landing-event-card.ev-community');
    await expect(mark(xp)).toHaveText('Community members');
    await expect(mark(xp).locator('svg.cu-ic')).toHaveCount(1);
    expect(parseFloat(await mark(xp).evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
    await expect(mark(page.locator('#land-events .landing-event-card.ev-jcc'))).toHaveCount(0);
    await expect(mark(page.locator('#land-events .feat-card.feat-yg'))).toHaveText('Community members');
    expect(parseFloat(await mark(page.locator('#land-events .feat-card.feat-yg')).evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
    await expect(mark(page.locator('#land-events .feat-card.feat-kt'))).toHaveCount(0); // the race is everyone's
    await openList(page, 'community');
    const row = (id: string) => reg(page).locator(`.sess-wrap:has(#sc-${id})`);
    for (const s of [SAT, POOL_SAT, POOL_THU, WED, YOGA, PAINT]) {
      await expect(mark(row(s.id)), s.id).toHaveText('Community members');
      await expect(mark(row(s.id)).locator('svg.cu-ic'), s.id).toHaveCount(1);
      expect(parseFloat(await mark(row(s.id)).evaluate((el) => getComputedStyle(el).fontSize)), s.id).toBeGreaterThanOrEqual(12);
    }
    await expect(mark(reg(page).locator('.sess-card.defe-card'))).toHaveText('Community members');
    await expect(mark(row(KTRI.id))).toHaveCount(0); // open to everyone
    await expect(mark(row(PETRO.id))).toHaveText('Community members and Petromin\'s team'); // its Details' own words: the team books too
    // the farm night says it in its own words, with the lock
    const farm = row(FARM.id).locator('.fh-card-with');
    await expect(farm).toHaveText('Members and their families');
    await expect(farm.locator('svg.cu-ic')).toHaveCount(1);
    // the circuit's nights are everyone's
    await page.evaluate(`goLanding();selectEvent('jcc')`);
    await expect(reg(page).locator('.sess-card').first()).toBeVisible();
    await expect(mark(reg(page))).toHaveCount(0);
  });

  test('someone who is not a member reads it on the Experiences card before the tap, in Arabic too', async ({ page }) => {
    await boot(page, { member: false });
    const xp = page.locator('#land-events .landing-event-card.ev-community');
    await expect(mark(xp)).toHaveText('Community members');
    await expect(mark(xp).locator('svg.cu-ic')).toHaveCount(1);
    await page.evaluate(`setLang('ar')`);
    await expect(mark(xp)).toHaveText('أعضاء المجتمع');
  });
});

test.describe('@customer:reserve XQ03 booth, not desk', () => {
  test('the review\'s note, the Wednesday ride\'s Details and the other rider texts, in every language', async ({ page }) => {
    await boot(page);
    await ridersStep(page, SUN.id);
    await page.evaluate(`regNextToReview()`);
    await expect(reg(page).locator('#reg-note-open')).toHaveText('Note for the booth');
    await reg(page).locator('#reg-note-open').click();
    await expect(reg(page).locator('label[for="reg-note"]')).toHaveText('Note for the booth');
    await expect(reg(page)).not.toContainText(/\bdesk\b/i);
    await page.evaluate(`setLang('ar')`);
    await expect(reg(page).locator('label[for="reg-note"]')).toHaveText('ملاحظة لفريق الكشك');
    await page.evaluate(`setLang('en')`);
    // Details of the Wednesday ride
    await page.evaluate(`goLanding();selectEvent('community');showSessInfo('${WED.id}')`);
    await expect(page.locator('#bike-info-modal .ev-info-text')).toContainText('paid at the booth');
    await expect(page.locator('#bike-info-modal .ev-info')).not.toContainText(/\bdesk\b/i);
    // the words themselves, English and Arabic as the page holds them
    const KEYS = ['dntLabel', 'dntFail', 'infoDtWed', 'lkErrOffline', 'lkErrJustTaken', 'lkPayDesk', 'custPurchEmpty'];
    for (const k of KEYS) {
      const v = await page.evaluate(`t('${k}')`) as string;
      expect(v, k).toMatch(/booth/);
      expect(v, k).not.toMatch(/desk/i);
    }
    await page.evaluate(`setLang('ar')`);
    for (const k of KEYS) {
      const v = await page.evaluate(`t('${k}')`) as string;
      expect(v, k).toMatch(/الكشك|كشكنا/);
      expect(v, k).not.toMatch(/المكتب|مكتبنا|الاستقبال/);
    }
    // the nine packs: the language's word for the booth (as "Pay ... at the booth" says it), not its word for a desk
    const WORD: Record<string, [RegExp, RegExp]> = {
      bn: [/বুথ/, /ডেস্ক|কাউন্টার/], es: [/puesto/, /mostrador/], fr: [/stand/, /comptoir|accueil/], hi: [/बूथ/, /डेस्क|काउंटर/], ms: [/gerai/, /kaunter/],
      ne: [/बुथ/, /डेस्क|काउन्टर/], pt: [/estande/, /balcão/], tl: [/booth/, /desk/], ur: [/بوتھ/, /ڈیسک|کاؤنٹر/],
    };
    for (const [code, [booth, desk]] of Object.entries(WORD)) {
      const pack = JSON.parse(readFileSync(resolve(__dirname, `../i18n/${code}.json`), 'utf8')) as Record<string, string>;
      expect(pack.tkPayAmount, `${code}: the booth's own word`).toMatch(booth);
      for (const k of KEYS) { expect(pack[k], `${code}.${k}`).toMatch(booth); expect(pack[k], `${code}.${k}`).not.toMatch(desk); }
    }
  });
});

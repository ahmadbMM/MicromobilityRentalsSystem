import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'fs';
import { stubSupabase, loginCustomer, captureBookingRows, waitForSb, unlockStaff } from './helpers/supabase';
import { otherPhone } from './helpers/iphone';

// "You're booked", the calendar entry and the outline of a place still waiting (the owner's picks, 2026-12-25; cards 17, 26, 37).
const NOW = Date.parse('2026-12-25T14:30:00Z'); // Friday 25 December 2026, 17:30 in Riyadh
const D = '2026-12-25', LATER = '2026-12-27', SAT = '2026-12-26';
type Row = Record<string, unknown>;
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const sess = (id: string, o: Row = {}) => ({ id, session_date: id.slice(0, 10), day: DOW[new Date(id.slice(0, 10) + 'T12:00:00Z').getUTCDay()], status: 'open', capacity: 40, created_at: 1, location: 'JCC',
  bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 12 }), ...o });
const satRide = sess(SAT, { location: null, event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, paid_ride: false, title: 'Saturday Social Ride', bike_slots: JSON.stringify({ _time: '06:00 - 06:30' }), meet_url: 'https://maps.google.com/?q=21.601,39.105' });
const SESSIONS = [sess(D), sess(LATER), satRide];
const bk = (id: string, sid: string, n: number, o: Row = {}) => ({ id, customer_id: 'c1', session_id: sid, session_date: sid.slice(0, 10), session_day: 'Friday', status: 'waiting', queue_num: n, name: 'Sara Haddad',
  type_preference: 'Hybrid', height: 165, price: 80, paid: false, registered_at: '2026-12-20T10:00:00Z', waiver_signed_at: '2026-12-20T10:00:00Z', ...o });

async function open(page: Page, rows: Row[], o: { lang?: string; feed?: unknown; sessions?: Row[] } = {}) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions: o.sessions || SESSIONS, bikes: [], queue_entries: rows, 'rpc:my_bookings': rows, 'rpc:community_member': true, ...(o.feed ? { 'rpc:calendar_link': o.feed } : {}) });
  await loginCustomer(page, { id: 'c1', name: 'Sara Haddad', session_token: 'tok', birth_date: '1995-05-05' });
  await captureBookingRows(page);
  await page.goto(`/?lang=${o.lang || 'en'}`);
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded===true&&S.sessions.length>0`);
}
const done = (page: Page, ...ids: string[]) => page.evaluate(`(()=>{S.selEvent='jcc';goCustomer('register');S.lastTickets=${JSON.stringify(ids)}.map(i=>_qGet(i));S._okPlay=false;renderRegister();window.scrollTo(0,0);})()`);
const ok = (page: Page) => page.locator('#tab-register .bk-ok');
const rowText = (page: Page) => ok(page).locator('.bk-rows .bk-row').allInnerTexts();
// The file a tap saves, as text.
const icsOf = (page: Page, sid: string, id: string) => page.evaluate(`(()=>{let txt='';const B=window.Blob;window.Blob=function(p){txt=p.join('');return new B(p);};
  const U=URL.createObjectURL;URL.createObjectURL=()=>'blob:x';try{downloadBookingICS('${sid}','${id}');}finally{window.Blob=B;URL.createObjectURL=U;}return txt.replace(/\\r\\n /g,'');})()`) as Promise<string>;

test.describe('@customer:booked you are booked', () => {
  test('a ride today: the number, the code, what to pay, when and where on the first screen', async ({ page }) => {
    await open(page, [bk('q1aaaaaa', D, 14)]);
    await done(page, 'q1aaaaaa');
    await expect(ok(page).locator('.bk-ok-t')).toHaveText('You’re booked');
    await expect(ok(page).locator('.bk-face .ticket-num')).toHaveText('#14');
    const qr = await ok(page).locator('.bk-face-q').boundingBox();
    expect(qr!.y + qr!.height).toBeLessThan(844);
    const rows = await rowText(page);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatch(/^Pay\s+.*80.*at the booth$/s);
    expect(rows[1]).toMatch(/^Bikes\s+from 8:15\sPM$/s);
    expect(rows[2]).toMatch(/^Where\s+Jeddah Corniche Circuit/s);
    await expect(page.locator('#tab-register')).not.toContainText('Show my ticket');
    // one code: the ticket under it does not draw it again
    await expect(page.locator('#tab-register .bk-face :is(.qr-lazy, .cu-qr-box)')).toHaveCount(1);
    await expect(page.locator('#tab-register :is(.qr-lazy, .cu-qr-box)')).toHaveCount(1);
    await expect(page.locator('#tab-register .bk-more')).toHaveCount(1);
    expect(await page.evaluate('document.documentElement.scrollWidth<=innerWidth')).toBe(true);
  });

  test('a party today: the numbers on one line over the one code its ticket in Bookings has', async ({ page }) => {
    await open(page, [bk('p1aaaaaa', D, 114), bk('p2aaaaaa', D, 115, { name: 'Ali Haddad' })]);
    await done(page, 'p1aaaaaa', 'p2aaaaaa');
    await expect(ok(page).locator('.bk-face .ticket-num')).toHaveText('#114–115');
    const code = ok(page).locator('.bk-face-q');
    await expect(code).toHaveCount(1);
    const b = await code.boundingBox();
    expect(b!.y + b!.height).toBeLessThan(844);
    expect((await rowText(page))[0]).toContain('160');
  });

  test('a waiting place today: its number and code, its own collection time, nothing to pay, no Wallet, no calendar', async ({ page }) => {
    await open(page, [bk('w1aaaaaa', D, 23, { status: 'waitlist', waitlist_num: 2 })]);
    await page.evaluate(`window._hasWallet=()=>true`);
    await done(page, 'w1aaaaaa');
    const face = ok(page).locator('.bk-face');
    await expect(face).toHaveClass(/tk-out/);
    await expect(face).toContainText('Booking number');
    await expect(face.locator('.ticket-num')).toHaveText('#23');
    const rows = await rowText(page);
    expect(rows.join('|')).not.toMatch(/Pay/);
    expect(rows.join('|')).toMatch(/Bikes/);
    await expect(ok(page).locator('.btn-wallet, .bk-cal')).toHaveCount(0);
    await expect(page.locator('#tab-register')).not.toContainText('W2');
  });

  test('a later ride: the calendar comes before the Wallet and the way there, then the ticket with its code', async ({ page }, info) => {
    await otherPhone(page, info); // an iPhone's Directions is a button
    await open(page, [bk('l1aaaaaa', LATER, 4)]);
    await page.evaluate(`window._hasWallet=()=>true`);
    await done(page, 'l1aaaaaa');
    await expect(ok(page).locator('.bk-face')).toHaveCount(0);
    const order = await ok(page).evaluate((el) => ['.bk-rows', '.bk-cal', '.btn-wallet', '.bk-two a'].map((q) => { const r = el.querySelector(q)!.getBoundingClientRect(); return [r.top, r.left]; }));
    expect(order[1][0]).toBeGreaterThan(order[0][0]);
    expect(order[2][0]).toBeGreaterThan(order[1][0]);
    expect(order[3][1]).toBeGreaterThan(order[2][1]); // the Wallet and the directions side by side
    await expect(page.locator('#tab-register .ticket-card')).toContainText('#4');
  });

  test('a free ride has no Pay row; one staff approve has no number, no code and no calendar yet', async ({ page }) => {
    await open(page, [bk('f1aaaaaa', D, 8, { price: 0, paid: true }), bk('s1aaaaaa', SAT, 7, { price: 0 })]);
    await done(page, 'f1aaaaaa');
    expect((await rowText(page)).join('|')).not.toMatch(/Pay/);
    await done(page, 's1aaaaaa');
    await expect(ok(page)).toBeVisible();
    await expect(page.locator('#tab-register')).not.toContainText('#7');
    await expect(page.locator('#tab-register .bk-face, #tab-register .bk-cal')).toHaveCount(0);
    await expect(page.locator('#tab-register .ticket-card')).toHaveClass(/tk-out/);
  });

  test('the first booking’s pop-up waits until today’s ride is over', async ({ page }) => {
    await open(page, [bk('q1aaaaaa', D, 14)]);
    await page.evaluate(`(()=>{S._fbpDue=null;_fbpArm([{id:'q1aaaaaa'}]);})()`);
    const kept = await page.evaluate(`localStorage.getItem(FBP_KEY+':w:c1')`);
    expect(kept).toBe('q1aaaaaa');
    expect(await page.evaluate(`!!S._fbpDue`)).toBe(false);
    await page.evaluate(`_fbpWake()`);
    expect(await page.evaluate(`!!S._fbpDue`)).toBe(false); // still ahead today
    await page.evaluate(`window._pendingRatingId=()=>null;window._pendingWaiver=()=>null;window._fbpHome=()=>'ios'`);
    await page.evaluate(`_fbpWake()`);
    expect(await page.evaluate(`_POPQ.length`)).toBe(0);
    await page.clock.setFixedTime(NOW + 24 * 36e5);
    await page.evaluate(`_fbpWake()`);
    await expect(page.locator('.fbp-dlg')).toBeVisible();
  });

  test('that pop-up is kept until it has been shown: a visit it could not open on loses nothing, and it comes once', async ({ page }) => {
    await open(page, [bk('q1aaaaaa', '2026-12-24', 14, { status: 'done', price: 0, paid: true, rating_exp: 9, rating_bike: 9 })], { sessions: [sess('2026-12-24'), ...SESSIONS] });
    await page.evaluate(`localStorage.setItem(FBP_KEY+':w:c1','q1aaaaaa')`);
    await page.reload();
    await waitForSb(page);
    await page.waitForFunction(`S.dataLoaded===true&&S.queue.length===1`);
    await page.evaluate(`window._pendingRatingId=()=>null;window._pendingWaiver=()=>null;window._fbpHome=()=>'';renderLandingAvail()`); // Android has not offered the app
    await page.waitForTimeout(900);
    await expect(page.locator('.fbp-dlg')).toHaveCount(0);
    expect(await page.evaluate(`localStorage.getItem(FBP_KEY+':w:c1')`)).toBe('q1aaaaaa');
    await page.evaluate(`window._fbpHome=()=>'ios';renderLandingAvail()`);
    await expect(page.locator('.fbp-dlg')).toBeVisible();
    expect(await page.evaluate(`[localStorage.getItem(FBP_KEY+':w:c1'),localStorage.getItem(FBP_KEY+':c1')]`)).toEqual([null, '1']);
    await page.evaluate(`_fbpClose();renderLandingAvail()`);
    await page.waitForTimeout(900);
    await expect(page.locator('.fbp-dlg')).toHaveCount(0);
  });

  test('a booking still on the phone says Not sent yet, with no number, no code and no calendar', async ({ page }) => {
    await open(page, [bk('q1aaaaaa', D, 14)]);
    await page.evaluate(`window._tkPending=()=>true`);
    await done(page, 'q1aaaaaa');
    await expect(ok(page)).toHaveClass(/bk-pend/);
    await expect(ok(page)).toContainText('Not sent yet');
    await expect(page.locator('#tab-register .bk-face, #tab-register .bk-cal, #tab-register .btn-wallet')).toHaveCount(0);
    await expect(page.locator('#tab-register')).not.toContainText('#14');
  });

  test('in Arabic the rows and the buttons are in Arabic', async ({ page }) => {
    await open(page, [bk('q1aaaaaa', D, 14)], { lang: 'ar' });
    await page.waitForFunction(`document.documentElement.dir==='rtl'`);
    await done(page, 'q1aaaaaa');
    expect((await rowText(page))[0]).toContain('عند الكشك');
    await expect(ok(page).locator('.bk-cal')).toHaveText('إضافة إلى التقويم');
  });
});

test.describe('@customer:booked the calendar', () => {
  test('two choices, On once the account has its address; Back to the page on Close', async ({ page }) => {
    await open(page, [bk('l1aaaaaa', LATER, 4)], { feed: { ok: true, has: true } });
    await done(page, 'l1aaaaaa');
    await page.waitForFunction(`S._calf&&S._calf.on===true`);
    await ok(page).locator('.bk-cal').click();
    const dlg = page.locator('#confirm-modal .tk-acts-dlg');
    await expect(dlg.locator('#cal-one')).toHaveText('This booking');
    await expect(dlg.locator('#cal-all')).toContainText('All my bookings');
    await expect(dlg.locator('#cal-on')).toBeVisible();
    await dlg.locator('.x-close').click();
    await expect(dlg).toHaveCount(0);
  });

  test('no signal, or a database without the address: this booking’s file at once, no choice', async ({ page }) => {
    await open(page, [bk('l1aaaaaa', LATER, 4)]);
    await done(page, 'l1aaaaaa');
    await page.waitForFunction(`S._calf&&!S._calf.busy`);
    await page.evaluate(`window.__f=[];window.downloadBookingICS=(...a)=>{window.__f.push(a);}`);
    await ok(page).locator('.bk-cal').click();
    await expect(page.locator('#cal-one')).toHaveCount(0);
    expect(await page.evaluate(`window.__f`)).toEqual([[LATER, 'l1aaaaaa']]);
  });

  test('the file rings the evening before a morning ride and two hours before any other, names the day and place, and opens that ticket', async ({ page }, info) => {
    await otherPhone(page, info);
    await open(page, [bk('l1aaaaaa', LATER, 4), bk('s1aaaaaa', SAT, 7, { price: 0, approval: 'approved' })]);
    const night = await icsOf(page, LATER, 'l1aaaaaa');
    expect(night.match(/TRIGGER[^\r\n]*/g)).toEqual(['TRIGGER:-PT2H']);
    expect(night).toContain('/my-bookings?tk=l1aaaaaa');
    expect(night).toContain('GEO:21.624565;39.106812');
    expect(night).toContain('X-APPLE-STRUCTURED-LOCATION');
    expect(night).toMatch(/DESCRIPTION:[^\r\n]*27 Dec · 9\s?PM · Jeddah Corniche Circuit/);
    const early = await icsOf(page, SAT, 's1aaaaaa');
    const t = early.match(/TRIGGER[^\r\n]*/g)!;
    expect(t).toHaveLength(2);
    expect(t[0]).toBe('TRIGGER:-PT10H'); // 06:00 gathering back to 20:00 on Friday
    expect(t[1]).toBe('TRIGGER:-PT1H');
    await page.clock.setFixedTime(Date.parse('2026-12-25T17:30:00Z')); // 20:30: that evening alert is past
    expect((await icsOf(page, SAT, 's1aaaaaa')).match(/TRIGGER[^\r\n]*/g)).toEqual(['TRIGGER:-PT1H']);
  });

  test('a meeting point staff hold back is not in the file', async ({ page }, info) => {
    await otherPhone(page, info);
    const held = { ...satRide, meet_url: null, meet_held: true, reveal_at: '2026-12-26T00:00:00Z' };
    await open(page, [bk('s1aaaaaa', SAT, 7, { price: 0, approval: 'approved' })], { sessions: [held] });
    expect(await page.evaluate(`_meetHeld(_sessDisp('${SAT}'))`)).toBe(true);
    const t = await icsOf(page, SAT, 's1aaaaaa');
    expect(t).toContain('BEGIN:VEVENT');
    expect(t).not.toMatch(/GEO:|X-APPLE-STRUCTURED/);
  });

  test('both files keep to 75 bytes a line, never cut a letter, and end on a line', async ({ page }, info) => {
    await otherPhone(page, info);
    const bytes = (l: string) => Buffer.byteLength(l, 'utf8');
    const check = (t: string, what: string) => {
      expect(t.endsWith('END:VCALENDAR\r\n'), what).toBe(true);
      expect(t.replace(/\r\n/g, ''), what).not.toMatch(/[\r\n]/);
      for (const l of t.split('\r\n')) { expect(bytes(l), l).toBeLessThanOrEqual(75); expect(l).not.toContain('\ufffd'); }
    };
    await open(page, [bk('l1aaaaaa', LATER, 4)], { lang: 'ar' });
    await page.waitForFunction(`document.documentElement.dir==='rtl'`);
    const raw = await page.evaluate(`(()=>{let t='';window._icsSave=x=>{t=x;};downloadBookingICS('${LATER}','l1aaaaaa');return t;})()`) as string;
    check(raw, 'the phone’s file');
    expect(raw.replace(/\r\n /g, '')).toContain('حلبة كورنيش جدة');
    const src = readFileSync('functions/api/ics.js', 'utf8');
    const m = await import(`data:text/javascript;base64,${Buffer.from(src).toString('base64')}`) as { feedBody: (i: unknown[], l: string, o: string, n: number) => string; icsBody: (e: unknown) => string };
    const item = { id: 'k1', date: '2026-12-29', time: '06:00 - 06:30', ek: 'community', rk: 'ktri', appr: false, title: null, title_ar: null, meet: null, loc: null, held: false };
    const feed = m.feedBody([item], 'ar', 'https://x.test', NOW);
    check(feed, 'the subscribed calendar');
    expect(feed).not.toContain('GEO:'); // the KAUST race is not at the circuit
    check(m.icsBody({ uid: 'u', st: '20261227T180000Z', en: '20261227T200000Z', ti: 'a, b; c\\d', lo: 'x "y"', pt: '21.6,39.1', de: 'ن'.repeat(300), al: 'z', url: 'https://x.test' }), 'the iPhone’s file');
  });

  test('a party’s entry is the seated rider’s, whoever the ticket is named by', async ({ page }, info) => {
    await otherPhone(page, info);
    await open(page, [bk('p1aaaaaa', LATER, 4, { status: 'waitlist', waitlist_num: 1 }), bk('p2aaaaaa', LATER, 5, { name: 'Ali Haddad' })]);
    expect(await icsOf(page, LATER, 'p1aaaaaa')).toContain('UID:booking-p2aaaaaa@');
  });

  test('the entry’s link waits for a slow sign-in, then opens that ticket; a booking of somebody else opens nothing', async ({ page }) => {
    await open(page, [bk('q1aaaaaa', D, 14), bk('l1aaaaaa', LATER, 4)]);
    await page.evaluate(`goCustomer('myrides')`);
    const row = page.locator(`#tab-myrides [id="up-${await page.evaluate(`_wlKey(_qGet('l1aaaaaa'))`)}"]`);
    await expect(row).not.toHaveClass(/wl-open/);
    await page.evaluate(`(()=>{window.__in=[S.loggedIn,getSession];S.loggedIn=null;window.getSession=()=>null;S.custTab='home';_stcSeek('l1aaaaaa',1);_stcSeek('nobody01',1);})()`);
    await page.waitForTimeout(1700); // longer than the tries it has
    await page.evaluate(`(()=>{S.loggedIn=window.__in[0];window.getSession=window.__in[1];S.custTab='myrides';})()`);
    await expect(row).toHaveClass(/wl-open/);
  });

  test('the server’s alarms and the circuit’s point are the app’s', async ({ page }) => {
    const src = readFileSync('functions/api/ics.js', 'utf8');
    const { rideAlarms } = await import(`data:text/javascript;base64,${Buffer.from(src).toString('base64')}`) as { rideAlarms: (s: number, n: number) => string[] };
    await open(page, []);
    for (const hm of ['05:30', '06:00', '09:59', '10:00', '21:00']) {
      const [h, m] = hm.split(':').map(Number);
      expect(rideAlarms(Date.parse(`${LATER}T${hm}:00+03:00`), NOW), hm).toEqual(await page.evaluate(`_icsAlarms('${LATER}',${h * 60 + m})`));
    }
    expect(src).toContain(`JCC_PT = '${await page.evaluate('JCC_LL')}'`);
  });
});

test.describe('@customer:booked a waiting place', () => {
  test('an outline with its booking number on the ticket, the row and Home, never the W number', async ({ page }) => {
    await open(page, [bk('w1aaaaaa', D, 23, { status: 'waitlist', waitlist_num: 2 })]);
    const home = page.locator('.land-today');
    await expect(home).toHaveClass(/tk-out/);
    await expect(home).toContainText('#23');
    await expect(home).toContainText('Show my booking');
    await page.evaluate(`goCustomer('myrides')`);
    const card = page.locator('#tab-myrides .ticket-card').first();
    await expect(card).toHaveClass(/tk-out/);
    await expect(card).toContainText('#23');
    await expect(card).toContainText('On the waitlist');
    await expect(page.locator('#tab-myrides')).not.toContainText('W2');
    await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  });

  test('the desk finds a waiting rider by the booking number they read out', async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await stubSupabase(page, { sessions: SESSIONS, bikes: [], queue_entries: [bk('w1aaaaaa', D, 23, { status: 'waitlist', waitlist_num: 2 })] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('queue')`);
    await page.waitForFunction(`typeof _searchExact==='function'&&getQueue().length===1`);
    const hit = (q: string) => page.evaluate(`!!_searchExact(getQueue()[0],'${q}')`);
    expect([await hit('23'), await hit('W2'), await hit('24'), await hit('W23')]).toEqual([true, true, false, false]);
  });

  test('booking 5 read out comes before the waitlist’s W5, on the camera’s search and the roster', async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await stubSupabase(page, { sessions: SESSIONS, bikes: [], queue_entries: [bk('w5aaaaaa', D, 3, { status: 'waitlist', waitlist_num: 5, customer_id: 'c2' }), bk('n5aaaaaa', D, 5, { name: 'Ali Haddad', customer_id: 'c3' })] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('queue')`);
    await page.waitForFunction(`typeof _dkXExactFirst==='function'&&typeof _scanFindLines==='function'&&getQueue().length===2`);
    const got = (q: string) => page.evaluate(`[_scanFindLines('${q}'),_dkXExactFirst(getQueue().slice().sort((a,b)=>a.queueNum-b.queueNum),'${q}')].map(l=>l[0].id)`);
    expect(await got('5')).toEqual(['n5aaaaaa', 'n5aaaaaa']);
    expect(await got('W5')).toEqual(['w5aaaaaa', 'w5aaaaaa']);
    expect(await page.evaluate(`_scanFindListHtml('3')`)).toContain('#3 · W5'); // the number the rider reads out is on the line
  });

  test('on white: the countdown of a ride awaiting approval, and the donor lines inside the card', async ({ page }) => {
    const blood = sess('2026-12-27-bd', { event_kind: 'community', ride_kind: 'blood', needs_approval: false, title: 'Blood Donation' });
    await open(page, [bk('s1aaaaaa', SAT, 7, { price: 0 }), bk('b1aaaaaa', '2026-12-27-bd', 9, { status: 'waitlist', waitlist_num: 1, price: 0 })], { sessions: [...SESSIONS, blood] });
    const cd = page.locator('.land-today.tk-out .land-today-cd');
    await expect(cd).toBeVisible();
    expect(await cd.evaluate((e) => { const p = document.createElement('i'); p.style.color = 'var(--ink-2)'; e.parentElement!.append(p); const same = getComputedStyle(p).color === getComputedStyle(e).color; p.remove(); return same; })).toBe(true);
    await done(page, 'b1aaaaaa');
    // polled: the event's own rules come with the page's full stylesheet
    await expect.poll(() => page.locator('#tab-register .ticket-card.tk-out .bld-tk').evaluate((e) => e.getBoundingClientRect().left - e.closest('.ticket-card')!.getBoundingClientRect().left)).toBeGreaterThan(16);
  });

  test('a held place keeps its full colours; one awaiting approval is an outline without a number', async ({ page }) => {
    await open(page, [bk('q1aaaaaa', D, 14), bk('s1aaaaaa', SAT, 7, { price: 0 })]);
    await page.evaluate(`goCustomer('myrides')`);
    await expect(page.locator('#tab-myrides .ticket-card').first()).not.toHaveClass(/tk-out/);
    const ask = page.locator('#tab-myrides .ticket-card.tk-out');
    await expect(ask).toHaveCount(1);
    await expect(ask).not.toContainText('#7');
  });
});

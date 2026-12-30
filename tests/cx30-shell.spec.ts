import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb, staffReady } from './helpers/supabase';

// The shell a rider never thinks about (30 December 2026).
// No signal: riders read one quiet line that says what matters at the gate, "No internet. Your ticket and code still
// work.", and only when this phone holds such a ticket; the red band, the staff sentence and the dark "Connection lost"
// box stay on the staff side.
// A new version: a rider's open app takes it by itself only while the loader is still on screen; once a page shows it
// waits for the next opening or the next time the app is hidden, with no bar, unless the release carries a higher
// "must take now" number than the page (<meta name="mm-take">). Staff screens keep the Refresh bar.

const sessions = [{ id: '2099-07-07', session_date: '2099-07-07', day: 'Sunday', status: 'open', capacity: 10, created_at: 1 }];
const booking = (over: Record<string, unknown> = {}) => ({
  id: 'q1', session_id: '2099-07-07', session_day: 'Sunday', session_date: '2099-07-07', queue_num: 5, name: 'Spec Rider',
  phone: '0500000001', type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 75, customer_id: 'c1',
  registered_at: '2099-07-01T10:00:00Z', ...over,
});

async function rider(page: Page, rows: Record<string, unknown>[], lang = '') {
  await stubSupabase(page, { sessions, queue_entries: rows, bikes: [] });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  if (lang) await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  await page.goto('/');
  await waitForSb(page);
  await expect(page.locator('#loading-screen')).toBeHidden();
}
// The browser's own word for the network is held at "online": these tests set the state themselves, and a computer that lost
// its Wi-Fi for a moment failed three of them.
test.beforeEach(async ({ page }) => { await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })); });
/** The server stops answering, as the poll finds it. */
const down = (page: Page) => page.evaluate(`(()=>{S._netDown=true;_updateConnUI();})()`);
const band = (page: Page) => page.locator('#conn-banner');
const RED = 'rgb(185, 28, 28)';

test.describe('@customer:offline the band with no signal', () => {
  test('a rider who holds a ticket reads one quiet line, and no dark box', async ({ page }) => {
    await rider(page, [booking()]);
    await down(page);
    await expect(band(page)).toHaveText('No internet. Your ticket and code still work.');
    await expect(band(page)).toHaveClass(/cb-quiet/);
    await expect(band(page)).not.toHaveCSS('background-color', RED);
    await expect(band(page)).toHaveCSS('color', 'rgb(26, 25, 25)');
    // it takes its own line: the top bar starts under it, nothing is cut through
    const at = () => page.evaluate(`({band:(document.getElementById('conn-banner')||document.body).getBoundingClientRect().height,bar:document.getElementById('topbar').getBoundingClientRect().top})`) as Promise<{ band: number; bar: number }>;
    const up = await at();
    expect(up.band).toBeGreaterThan(20);
    expect(Math.abs(up.bar - up.band)).toBeLessThan(0.6);
    // the load that failed says nothing more while the band is up
    await page.evaluate(`_connStaleSay()`);
    await expect(page.locator('#toast-container .toast')).toHaveCount(0);
    // the signal is back: the band goes
    await page.evaluate(`(()=>{S._netDown=false;_updateConnUI();})()`);
    await expect(band(page)).toHaveCount(0);
    expect(await page.evaluate(`document.getElementById('topbar').getBoundingClientRect().top`)).toBe(0); // and the page is back where it was
  });

  test('the ticket is promised only to a rider whose phone can show one with its code', async ({ page }) => {
    await rider(page, [booking({ status: 'waitlist' })]);
    await down(page);
    await expect(band(page)).toHaveText('No internet.'); // waiting for a place: no place to promise
    // a booking made with no signal has not been sent: it shows "Not sent yet" and no code
    await page.evaluate(`(()=>{S.queue=[];localStorage.setItem('cq_book_outbox',JSON.stringify([{id:'ob1',session_id:'2099-07-07',session_date:'2099-07-07',status:'waiting',customer_id:'c1',registered_at:new Date().toISOString()}]));
      S.queue=[{id:'ob1',sessionId:'2099-07-07',sessionDate:'2099-07-07',status:'waiting',customerId:'c1'}];_updateConnUI();})()`);
    await expect(band(page)).toHaveText('No internet.');
  });

  test('a ride staff approve: the ticket is promised once the list is published and the place approved', async ({ page }) => {
    const id = '2099-07-11-s';
    await stubSupabase(page, {
      sessions: [{ id, session_date: '2099-07-11', day: 'Saturday', status: 'open', capacity: 20, created_at: 1, event_kind: 'community', ride_kind: 'saturday', paid_ride: false, needs_approval: true, hide_queue: false, bike_slots: '{"_time":"06:30 - 07:00"}' }],
      queue_entries: [booking({ session_id: id, session_date: '2099-07-11', session_day: 'Saturday', price: 0, approval: 'approved' })], bikes: [], 'rpc:community_member': true,
    });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
    await page.goto('/');
    await waitForSb(page);
    await expect(page.locator('#loading-screen')).toBeHidden();
    await down(page);
    const LONG = 'No internet. Your ticket and code still work.';
    await expect(band(page)).toHaveText(LONG);
    const set = (js: string) => page.evaluate(`(()=>{const s=_sessGet('${id}'),e=S.queue.find(x=>x.id==='q1');${js};_updateConnUI();})()`);
    await set(`e.status='active'`); // checked in: the same ticket
    await expect(band(page)).toHaveText(LONG);
    await set(`e.status='waiting';e.approval='pending'`);
    await expect(band(page)).toHaveText('No internet.');
    await set(`e.approval='approved';s.hide_queue=true`); // approved, and the rider not told yet: the ticket draws no code
    await expect(band(page)).toHaveText('No internet.');
    await set(`s.hide_queue=false;s.cancelled_at='2099-07-01T10:00:00Z'`); // called off: no ticket works
    await expect(band(page)).toHaveText('No internet.');
  });

  test('the race results page and what sticks under the top bar start under the band', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 700 });
    await rider(page, [booking()]);
    await down(page);
    await expect(band(page)).toBeVisible();
    // the three blocks alone, in the places their rules name: what is asked here is where the band puts them
    const at = await page.evaluate(`(()=>{const h=document.getElementById('conn-banner').getBoundingClientRect().height,bar=document.getElementById('topbar').getBoundingClientRect().bottom;
      const top=(cls,host)=>{const d=document.createElement('div');d.className=cls;host.appendChild(d);const t=parseFloat(getComputedStyle(d).top);d.remove();return t;};
      return{h,bar,page:top('rsl-pg',document.body),side:top('reg-side',document.body),pane:top('mr2-pane',document.getElementById('tab-myrides'))};})()`) as { h: number; bar: number; page: number; side: number; pane: number };
    expect(Math.abs(at.page - at.h)).toBeLessThan(0.6);
    expect(at.side).toBeGreaterThanOrEqual(at.bar);
    expect(at.pane).toBeGreaterThanOrEqual(at.bar);
  });

  test('the reminder\'s link opens the ticket under the top bar, band or no band', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    const dates = ['2099-07-07', '2099-07-14', '2099-07-21'];
    await stubSupabase(page, { sessions: dates.map((d) => ({ ...sessions[0], id: d, session_date: d })), queue_entries: dates.map((d, i) => booking({ id: `q${i + 1}`, session_id: d, session_date: d })), bikes: [] });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
    await page.goto('/my-bookings');
    await waitForSb(page);
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
    // how far under the end of the top bar the second booking's ticket starts once the link's own function has landed on it
    const gap = async () => {
      await page.evaluate(`(()=>{window.scrollTo(0,0);_stcSeek('q2',0);})()`);
      await expect.poll(() => page.evaluate('window.scrollY')).toBeGreaterThan(0);
      return page.evaluate(`[...document.querySelectorAll('#tab-myrides .ticket-card')].find(x=>x.querySelector('.cu-tk-more[data-on-click*="q2"]')).getBoundingClientRect().top-document.getElementById('topbar').getBoundingClientRect().bottom`) as Promise<number>;
    };
    expect(Math.abs(await gap() - 12)).toBeLessThan(1.5);
    await down(page);
    await expect(band(page)).toBeVisible();
    expect(Math.abs(await gap() - 12)).toBeLessThan(1.5);
  });

  test('a person who is not signed in reads the short line', async ({ page }) => {
    await stubSupabase(page, { sessions, queue_entries: [booking()], bikes: [] });
    await page.goto('/');
    await waitForSb(page);
    await down(page);
    await expect(band(page)).toHaveText('No internet.');
    await expect(band(page)).toHaveClass(/cb-quiet/);
  });

  test('Arabic', async ({ page }) => {
    await rider(page, [booking()], 'ar');
    await page.waitForFunction(`S.lang==='ar'&&typeof LANG.ar.offlineBannerTk==='string'`);
    await down(page);
    await expect(band(page)).toHaveText('لا يوجد اتصال بالإنترنت. تذكرتك ورمزها يعملان دون اتصال.');
  });

  test('a load that failed with the band down is still said', async ({ page }) => {
    await rider(page, [booking()]);
    await page.evaluate(`_connStaleSay()`); // a server error: no band to say it
    await expect(page.locator('#toast-container .toast')).toHaveText(/Connection lost/);
  });

  test('staff keep the red band, their own sentence and the box', async ({ page }) => {
    await stubSupabase(page, { sessions, queue_entries: [], bikes: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await staffReady(page);
    await page.evaluate(`(()=>{S.staffTab='sessions';S._netDown=true;_updateConnUI();})()`);
    await expect(band(page)).toContainText('can’t be reached');
    await expect(band(page)).not.toHaveClass(/cb-quiet/);
    await expect(band(page)).toHaveCSS('background-color', RED);
    await page.evaluate(`_connStaleSay()`);
    await expect(page.locator('#toast-container .toast')).toHaveText(/Connection lost/);
  });
});

// What the service worker says when a new version is stored (shell-updated), handed to the page as the worker would.
const told = (page: Page, take?: number) => page.evaluate((n) => {
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'shell-updated', mark: '0000000000', take: n } }));
}, take);
const mark = (page: Page) => page.evaluate(() => { (window as unknown as { __mark?: number }).__mark = 1; }); // gone if the page reloads
const marked = (page: Page) => page.evaluate(() => (window as unknown as { __mark?: number }).__mark === 1).catch(() => false);
// The page decides as it is told (the worker's message is handled at once): two frames later a reload would have begun.
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))).catch(() => {});
const hide = (page: Page) => page.evaluate(() => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  document.dispatchEvent(new Event('visibilitychange'));
});

test.describe('@customer:shell a new version and an open app', () => {
  test('once a page shows, a rider sees no bar and the app is not restarted; it takes the version when it is hidden', async ({ page }) => {
    await rider(page, [booking()]);
    await mark(page);
    await told(page, 0);
    await frames(page);
    await expect(page.locator('#upd-bar')).toHaveCount(0);
    expect(await marked(page)).toBe(true);
    await hide(page);
    await expect.poll(() => marked(page), { timeout: 15000 }).toBe(false); // reloaded into the new version
    await expect(page.locator('#upd-bar')).toHaveCount(0);
  });

  test('a release that must be taken now is offered to a rider at once', async ({ page }) => {
    await rider(page, [booking()]);
    await page.keyboard.press('Shift'); // somebody is using the page
    await mark(page);
    await told(page, 1); // the page runs 0
    await expect(page.locator('#upd-bar')).toBeVisible();
    await expect(page.locator('#upd-bar button')).toHaveText('Refresh');
    await expect(page.locator('#upd-bar button')).toHaveCSS('color', 'rgb(255, 255, 255)'); // white on a rider's dark green
    expect(await marked(page)).toBe(true); // offered, never taken from under a hand
  });

  test('while the loader is still on screen the rider\'s app takes the version by itself', async ({ page }) => {
    await rider(page, [booking()]);
    await mark(page);
    await page.evaluate(`window.mmLoading.show()`);
    await told(page, 0);
    await expect.poll(() => marked(page), { timeout: 15000 }).toBe(false);
  });

  test('a version that arrives while the app is hidden is taken then', async ({ page }) => {
    await rider(page, [booking()]);
    await mark(page);
    await page.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }));
    await told(page, 0);
    await expect.poll(() => marked(page), { timeout: 15000 }).toBe(false);
  });

  test('a booking in hand is never reloaded away', async ({ page }) => {
    await rider(page, [booking()]);
    await mark(page);
    await page.evaluate(`(()=>{S.view='customer';S.custTab='register';S.regStep=2;})()`);
    await told(page, 0);
    await hide(page);
    await frames(page);
    expect(await marked(page)).toBe(true);
  });

  test('staff screens keep the Refresh bar', async ({ page }) => {
    await stubSupabase(page, { sessions, queue_entries: [], bikes: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await staffReady(page);
    await page.keyboard.press('Shift');
    await mark(page);
    await told(page, 0);
    await expect(page.locator('#upd-bar')).toBeVisible();
    expect(await marked(page)).toBe(true);
  });
});

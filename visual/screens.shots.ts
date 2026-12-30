import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from '../tests/helpers/supabase';

declare const _langLoaded: (l: string) => boolean; // app global

// The main screens, on a phone and a computer, in English and Arabic (playwright.shots.config.ts says how and why). Every name
// and number here is invented. A screen that cannot be opened has no picture; scripts/screens-compare.mjs says so.
const OUT = resolve(process.env.SHOTS_OUT || 'test-results/shots');
const NOW = Date.parse('2026-09-24T17:30:00Z'), TODAY = '2026-09-24'; // Thursday, 20:30 in Riyadh
type Row = Record<string, unknown>;
const js = (o: unknown) => JSON.stringify(o);
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayOf = (d: string) => DOW[new Date(d + 'T12:00:00Z').getUTCDay()];
const sess = (d: string, o: Row = {}) => ({ id: d, day: dayOf(d), session_date: d, capacity: 12, status: 'open', location: 'JCC', bike_slots: js({ _time: '21:00 - 23:00', _total: 12 }), created_at: 1, ...o });
const q = (id: string, n: number, sid: string, o: Row) => ({
  id, session_id: sid, session_day: dayOf(sid), session_date: sid, queue_num: n, status: 'waiting', paid: false, price: 57.5,
  type_preference: 'Hybrid', size: 'M', height: 172, registered_at: '2026-09-15T10:00:00Z', ...o,
});
const FIX = {
  sessions: [sess('2026-09-17', { status: 'closed' }), sess(TODAY), sess('2026-09-26'), sess('2026-09-28'), sess('2026-10-01')],
  bikes: [
    { id: 'b01', name: 'Road 1', type: 'Road', size: 'M', status: 'in-use', bike_number: 1, colors: ['#111'] },
    { id: 'b02', name: 'Hybrid 1', type: 'Hybrid', size: 'L', status: 'in-use', bike_number: 2, colors: ['#0a0'] },
    { id: 'b03', name: 'Mountain 1', type: 'Mountain', size: 'M', status: 'available', bike_number: 3 },
    { id: 'b04', name: 'Road 2', type: 'Road', size: 'M', status: 'available', bike_number: 4 },
    { id: 'b05', name: 'Kids 1', type: 'Kids', size: 'S', status: 'maintenance', bike_number: 5, rental_price: 0 },
  ],
  customers: [
    { id: 'c1', name: 'Sara Ali', email: 'sara@example.test', phone: '0551234567', height: 165, type_preference: 'Road', created_at: '2026-08-20T10:00:00Z' },
    { id: 'c2', name: 'Omar Hassan', email: 'omar@example.test', phone: '0551234568', height: 180, type_preference: 'Hybrid', created_at: '2025-01-05T10:00:00Z' },
  ],
  queue_entries: [
    q('t1', 1, TODAY, { name: 'Sara Ali', customer_id: 'c1', phone: '0551234567', status: 'active', paid: true, type_preference: 'Road', assigned_bike_id: 'b01', checked_in_at: '2026-09-24T17:05:00Z' }),
    q('t2', 2, TODAY, { name: 'Omar Hassan', customer_id: 'c2', phone: '0551234568' }),
    q('t3', 3, TODAY, { name: 'Tariq Salim with a rather long name', phone: '0550000004', status: 'active', assigned_bike_id: 'b02', size: 'L', checked_in_at: '2026-09-24T17:10:00Z' }),
    q('t4', 4, TODAY, { name: 'Noura Saad', phone: '0550000008', paid: true }),
    q('t5', 1, TODAY, { name: 'Reem Karim', status: 'waitlist', waitlist_num: 1 }),
    q('r1', 1, '2026-09-26', { name: 'Sara Ali', customer_id: 'c1', phone: '0551234567', type_preference: 'Road' }),
  ],
  inventory: [
    { id: 'i1', name: 'Water', category: 'Drinks', qty: 30, price: 5, addon: true },
    { id: 'i2', name: 'Energy bar', category: 'Snacks', qty: 3, price: 8, addon: true },
  ],
};
FIX.queue_entries.forEach((e) => { (e as Row).waiver_version = '2026-09-28'; });

const VIEWS = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  computer: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
};
const RIDER: [string, string, boolean][] = [['home', '/', false], ['book', '/reserve', true], ['bookings', '/my-bookings', true], ['account', '/account', true], ['results', '/results', true]];
const STAFF = ['queue', 'dashboard', 'sessions', 'cashier', 'inventory', 'workshop', 'community', 'reports', 'settings'];

async function ready(page: Page, lang: string) {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript((l) => {
    localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1');
    let n = 7; Math.random = () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; // the same picks in both versions
  }, lang);
}
async function settle(page: Page, lang: string) {
  await waitForSb(page);
  await page.waitForFunction((l) => typeof _langLoaded === 'function' && _langLoaded(l) && document.documentElement.lang === l, lang);
  await page.waitForFunction(`getComputedStyle(document.getElementById('loading-screen')).display==='none'`);
  await page.evaluate(`window._tickRefreshLabel=function(){}`);
}
async function photo(page: Page, name: string) {
  // still: nothing on the page has changed for half a second (eight at the most), and its fonts and pictures are in
  await page.evaluate(() => new Promise<void>((ok) => {
    let t = 0; const done = () => { o.disconnect(); ok(); }, o = new MutationObserver(() => { clearTimeout(t); t = window.setTimeout(done, 500); });
    o.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    t = window.setTimeout(done, 500); window.setTimeout(done, 8000);
  }));
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter((i) => !i.complete && i.loading !== 'lazy').map((i) => new Promise((r) => { i.onload = i.onerror = r; })));
    window.scrollTo(0, 0);
  });
  mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: join(OUT, name + '.png'), animations: 'disabled', caret: 'hide', fullPage: true });
}

for (const [v, use] of Object.entries(VIEWS)) test.describe(`@shots ${v}`, () => {
  test.use(use);
  for (const lang of ['en', 'ar']) {
    for (const [name, path, signed] of RIDER) test(`rider ${name} ${lang}`, async ({ page }) => {
      await ready(page, lang);
      await stubSupabase(page, { ...FIX, 'rpc:my_bookings': FIX.queue_entries.filter((e) => (e as Row).customer_id === 'c1') });
      if (signed) await loginCustomer(page, { id: 'c1', name: 'Sara Ali', email: 'sara@example.test', phone: '0551234567' });
      await page.goto(path);
      await settle(page, lang);
      await photo(page, `rider-${name}-${v}-${lang}`);
    });
    for (const tab of STAFF) test(`staff ${tab} ${lang}`, async ({ page }) => {
      await ready(page, lang);
      await stubSupabase(page, FIX);
      await unlockStaff(page);
      await page.goto('/');
      await settle(page, lang);
      await page.waitForFunction(`S.view==='staff'`);
      await page.evaluate(`setStaffTab(${js(tab)})`);
      await photo(page, `staff-${tab}-${v}-${lang}`);
    });
  }
});

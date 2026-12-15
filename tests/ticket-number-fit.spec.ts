import { test, expect } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The user, 2026-12-15: "on small screens the booking number overlaps". The ticket's number has the room beside its QR
// code and no more: one to four digits, a party's range and a party's list, on the circuit's card and the other rides',
// from a 320px phone up; one number or a range is never broken across lines. The text itself is measured, as a number too wide for its block spills out of it.
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { (window as unknown as Record<string, unknown>).__mrAllWhole = true; }); });

const PARTIES = [[7], [88], [45], [128], [1288], [45, 46, 47], [128, 129, 130], [1021, 1022, 1023], [3, 7], [131, 145, 167]];
const KINDS: Record<string, Record<string, unknown>> = {
  jcc: {},
  saturday: { event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: false, title: 'Saturday Social Ride' },
};
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const off = (n: number) => { const [y, m, d] = today.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

for (const lang of ['en', 'ar']) for (const [kind, extra] of Object.entries(KINDS)) {
  test(`the booking number stays clear of the QR code on a small phone (${kind}, ${lang})`, async ({ page }) => {
    const sessions = PARTIES.map((_, i) => ({ id: 's' + i, day: 'Sunday', session_date: off(i + 3), capacity: 20, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":20}', ...extra }));
    const queue_entries = PARTIES.flatMap((nums, i) => nums.map((n) => ({ id: `q${i}n${n}abcdef`, name: 'Spec Rider', customer_id: 'c1', session_id: 's' + i, session_day: 'Sunday', session_date: off(i + 3), queue_num: n, status: 'waiting', approval: 'approved', paid: false, price: 75, type_preference: 'Road', registered_at: '2026-01-01T10:00:00Z' })));
    await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, queue_entries, bikes: [], 'rpc:community_member': true });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto('/?lang=' + lang);
    await waitForSb(page);
    await page.evaluate(`goCustomer('myrides')`);
    await expect(page.locator('#tab-myrides .ticket-num')).toHaveCount(PARTIES.length);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 344, 360, 375, 390, 430]) {
      await page.setViewportSize({ width, height: 900 });
      const r = await page.evaluate(() => [...document.querySelectorAll('#tab-myrides .ticket-card')].map((c) => {
        const num = c.querySelector('.ticket-num')!, g = document.createRange();
        g.selectNodeContents(num);
        const card = c.getBoundingClientRect(), qr = c.querySelector('.ticket-right')!.getBoundingClientRect();
        const hit = [...g.getClientRects()].some((t) => Math.min(t.right, qr.right) - Math.max(t.left, qr.left) > 0.5 && Math.min(t.bottom, qr.bottom) - Math.max(t.top, qr.top) > 0.5);
        const out = [...g.getClientRects()].some((t) => t.left < card.left || t.right > card.right);
        // one number, or a range, is one line: "#128" once broke into "#12" and "8"
        const lines = new Set([...g.getClientRects()].map((t) => Math.round(t.top))).size;
        return { text: num.textContent, split: lines > 1 && !num.textContent!.includes(','), size: parseFloat(getComputedStyle(num).fontSize), qr: Math.round(qr.width), hit, out };
      }));
      if (process.env.FIT_LOG) console.log(width, kind, lang, r.map((x) => `${x.text} ${x.size.toFixed(0)}px qr${x.qr}${x.hit ? ' HIT' : ''}${x.out ? ' OUT' : ''}${x.split ? ' SPLIT' : ''}`).join(' | '));
      expect.soft(r.filter((x) => x.hit || x.out || x.split), `at ${width}px`).toEqual([]);
      for (const x of r) expect.soft(x.size, `${x.text} at ${width}px stays readable`).toBeGreaterThanOrEqual(17);
      for (const x of r) expect.soft(x.qr, `the code keeps its size at ${width}px`).toBeGreaterThanOrEqual(130);
      if (process.env.FIT_SHOT && (width === 320 || width === 390)) await page.locator('#tab-myrides').screenshot({ path: `${process.env.FIT_SHOT}-${kind}-${lang}-${width}.png` });
    }
  });
}

// the ride's day (no small code, the status may sit beside the number) and a past ride (its status there)
for (const lang of ['en', 'ar', 'fr']) test(`a past or a live ticket's number stays clear of its status (${lang})`, async ({ page }) => {
  const days = [today, off(-4)];
  const sessions = days.map((d, i) => ({ id: 's' + i, day: 'Sunday', session_date: d, capacity: 20, status: i ? 'closed' : 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"00:00 - 23:59","_total":20}' }));
  const queue_entries = days.flatMap((d, i) => [128, 129, 130].map((n) => ({ id: `q${i}n${n}abcdef`, name: 'Spec Rider', customer_id: 'c1', session_id: 's' + i, session_day: 'Sunday', session_date: d, queue_num: n, status: i ? 'done' : 'active', paid: true, price: 75, type_preference: 'Road', registered_at: '2026-01-01T10:00:00Z', rating_detail: { form: 'rental', s: { service: 10, bike: 10, experience: 10 } } })));
  await page.addInitScript(() => { (window as unknown as Record<string, unknown>).__noRateGate = true; });
  await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, queue_entries, bikes: [] });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/?lang=' + lang);
  await waitForSb(page);
  await page.evaluate(`goCustomer('myrides')`);
  await expect(page.locator('#tab-myrides .ticket-num').first()).toBeVisible();
  await page.locator('#mr-past .wl-strip').first().click(); // a past ride is a row until tapped
  await expect(page.locator('#tab-myrides .ticket-num')).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready);
  const r = await page.evaluate(() => [...document.querySelectorAll('#tab-myrides .ticket-card')].map((c) => {
    const num = c.querySelector('.ticket-num')!, g = document.createRange();
    g.selectNodeContents(num);
    const t = g.getBoundingClientRect(), q = c.querySelector('.ticket-right')!.getBoundingClientRect(), b = c.getBoundingClientRect();
    return { text: num.textContent, hit: q.width > 0 && Math.min(t.right, q.right) - Math.max(t.left, q.left) > 0.5 && Math.min(t.bottom, q.bottom) - Math.max(t.top, q.top) > 0.5, out: t.left < b.left || t.right > b.right };
  }));
  expect(r.filter((x) => x.hit || x.out)).toEqual([]);
});

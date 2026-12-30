import { test, expect, type Page, type Worker } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// pwa-app-8: a booking made with no signal is sent when the signal is back even if the page was closed (Chromium's Background
// Sync). An open page is woken and sends it as before; with none open the worker sends the rider's own copy. Made-up data.
const row = (id: string, o: object = {}) => ({ id, session_id: '2099-07-07', session_day: 'Tuesday', session_date: '2099-07-07', queue_num: 5, name: 'Offline Rider', type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 75,
  customer_id: 'c1', group_id: null, registered_at: '2099-01-01T00:00:00Z', ...o });
const job = (page: Page) => page.evaluate(`(async()=>{await _bsP;return new Promise(ok=>{const q=indexedDB.open('mm-bsync',1);q.onupgradeneeded=()=>q.result.createObjectStore('k');q.onsuccess=()=>{const g=q.result.transaction('k').objectStore('k').get('job');g.onsuccess=()=>{q.result.close();ok(g.result||null)}}})})()`) as Promise<{ id: string; token: string; rows: { id: string }[] } | null>;

test.use({ serviceWorkers: 'allow' });

async function start(page: Page): Promise<Worker> {
  await stubSupabase(page, { sessions: [{ id: '2099-07-07', session_date: '2099-07-07', day: 'Tuesday', status: 'open', capacity: 10, created_at: 1 }], queue_entries: [], bikes: [] });
  await loginCustomer(page, { id: 'c1', name: 'Offline Rider' });
  await page.goto('/'); await waitForSb(page);
  await page.evaluate('navigator.serviceWorker.ready.then(()=>1)');
  await page.evaluate(`sb=null`); // nothing the page sends lands: the worker's part is what is looked at
  await expect.poll(() => page.context().serviceWorkers().length).toBeGreaterThan(0);
  return page.context().serviceWorkers()[0];
}

test('the copy holds this rider\'s waiting bookings only, and goes with the sign-in and when nothing waits', async ({ page }) => {
  await start(page);
  await page.evaluate(`localStorage.setItem('cq_book_outbox',${JSON.stringify(JSON.stringify([row('o1', { customer_id: 'c-other' })]))})`);
  await page.evaluate(`_bookOutboxAdd(${JSON.stringify({ ...row('b1'), _tries: 2 })})`);
  const j = await job(page);
  expect(j!.rows.map((r) => r.id)).toEqual(['b1']); expect(j!.token).toBe('tok-spec'); expect(j!.rows[0]).not.toHaveProperty('_tries');
  await page.evaluate(`_bookOutboxSave([])`); expect(await job(page)).toBeNull();
  await page.evaluate(`_bookOutboxAdd(${JSON.stringify(row('b2'))})`); expect((await job(page))!.rows).toHaveLength(1);
  await page.evaluate(`clearSession()`); expect(await job(page)).toBeNull();
});

test('a page that is open is asked and sends it itself; the worker sends nothing', async ({ page }) => {
  const sw = await start(page);
  await page.evaluate(`window.__n=0;_bookOutboxFlush=()=>{window.__n++}`).catch(() => {});
  // a page still busy opening answers late, and the worker waits four seconds for it: asked until it is free to answer
  await expect.poll(() => sw.evaluate(() => (self as unknown as { askPages(): Promise<boolean> }).askPages()), { timeout: 25000 }).toBe(true);
  const got = await sw.evaluate(async () => {
    const w = self as unknown as { fetch: unknown; __c: number; sendWaiting(): Promise<void>; askPages(): Promise<boolean> }; w.__c = 0;
    w.fetch = async () => { w.__c++; return new Response('[]'); };
    const answered = await w.askPages(); await w.sendWaiting(); return { answered, sent: w.__c };
  });
  expect(got).toEqual({ answered: true, sent: 0 });
});

test('with the page closed the worker sends a party in one call; refused leaves the copy, a server error is tried again', async ({ page }) => {
  const sw = await start(page);
  await page.evaluate(`_bookOutboxAddAll(${JSON.stringify([row('p1', { group_id: 'g1' }), row('p2', { group_id: 'g1' }), row('s1', { session_id: '2099-07-08' })])})`);
  expect((await job(page))!.rows).toHaveLength(3);
  await page.goto('about:blank');
  const run = (statuses: number[]) => sw.evaluate(async (st) => {
    const w = self as unknown as { fetch: unknown; sendWaiting(): Promise<void>; waiting(): Promise<{ rows: { id: string }[] } | null> };
    const calls: { url: string; body: { p_id: string; p_token: string; p_entries: { id: string }[] } }[] = [];
    w.fetch = async (url: string, o: { body: string }) => { calls.push({ url, body: JSON.parse(o.body) }); return new Response('[]', { status: st[calls.length - 1] || 200 }); };
    let failed = false; try { await w.sendWaiting(); } catch { failed = true; }
    const j = await w.waiting();
    return { failed, left: j ? j.rows.map((r) => r.id) : [], sent: calls.map((c) => c.body.p_entries.map((e) => e.id)), who: calls.map((c) => c.body.p_id + '/' + c.body.p_token), url: calls.map((c) => c.url) };
  }, statuses);
  const a = await run([503]); expect(a.failed).toBe(true); expect(a.left).toEqual(['p1', 'p2', 's1']); // the browser asks again later
  const b = await run([200, 400]);
  expect(b.failed).toBe(false); expect(b.sent).toEqual([['p1', 'p2'], ['s1']]); expect(b.left).toEqual([]);
  expect(b.who).toEqual(['c1/tok-spec', 'c1/tok-spec']); expect(b.url[0]).toMatch(/\/rest\/v1\/rpc\/customer_create_booking$/);
  expect((await run([])).sent).toEqual([]);
});

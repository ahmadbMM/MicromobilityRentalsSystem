import { test, expect, type Page, type Route } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The owner's picks of 2026-12-30: one page that closes the night, with a button on every open line and who is on a step
// (20, 22), the summary kept on a closed night and shared as numbers without a name (26), and the old nights settled from
// one page, each with three answers and Put back (21). Invented riders only; the clock is fixed on the night.
const DAY = '2099-05-05', NOW = new Date(`${DAY}T22:30:00+03:00`);
const slots = JSON.stringify({ Road: 6, _time: '20:00 - 22:00' });
const sess = (id: string, date: string, extra: Record<string, unknown> = {}) => ({ id, day: 'Tuesday', session_date: date, capacity: 12, status: 'open', created_at: 1, bike_slots: slots, ...extra });
const A = 'aaaa1111-0000-4000-8000-0000000000a1', B = 'bbbb2222-0000-4000-8000-0000000000b2', C = 'cccc3333-0000-4000-8000-0000000000c3';
const row = (id: string, n: number, name: string, status: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, session_id: 's0', session_day: 'Tuesday', session_date: DAY, queue_num: n, name, phone: '+966500000001', customer_id: null, group_id: null,
  status, paid: true, price: 75, walk_in: true, registered_at: `${DAY}T15:00:00Z`, height: 175, type_preference: 'Road', ...extra });
const head = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };

async function boot(page: Page, rows: Record<string, unknown>[], extra: Record<string, unknown> = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { queue_entries: rows, sessions: [sess('s0', DAY)], bikes: [], till_sessions: [], till_counts: [], session_checks: [], night_settles: [], ...extra });
  await unlockStaff(page);
}
async function checks(page: Page, held: Record<string, unknown>[]) {
  const sent: { m: string; key?: string }[] = [];
  await page.route(/\/rest\/v1\/session_checks/, async (r: Route) => {
    const m = r.request().method(), url = decodeURIComponent(r.request().url());
    if (m === 'POST') {
      const b = r.request().postDataJSON() as Record<string, unknown>; sent.push({ m, key: String(b.item_key) });
      const x = { ...b, id: held.length + 100, done_by: 'me', done_by_name: 'Desk Dana', done_at: NOW.toISOString() }; held.push(x);
      return r.fulfill({ status: 201, headers: head, body: JSON.stringify([x]) });
    }
    if (m === 'DELETE') {
      const i = held.findIndex((x) => String(x.id) === url.match(/id=eq\.(\d+)/)?.[1]), gone = i >= 0 ? held.splice(i, 1) : []; sent.push({ m, key: String(gone[0]?.item_key) });
      return r.fulfill({ status: 200, headers: head, body: JSON.stringify(gone.map((x) => ({ id: x.id }))) });
    }
    if (m === 'GET') return r.fulfill({ status: 200, headers: head, body: JSON.stringify(held) });
    return r.fallback();
  });
  return sent;
}
async function open(page: Page) { await page.goto('/'); await waitForSb(page); await page.evaluate(`setStaffTab('queue');setSfSession('s0')`); }
const sheet = (page: Page) => page.locator('#desk-sheet [role="dialog"]');
const step = (page: Page, name: string) => sheet(page).locator('.ck-li').filter({ hasText: name });

test.describe('@staff:bookings closing the night on one page', () => {
  test('an open line has its button, the page is there again after it, and another phone can take a step over', async ({ page }) => {
    await boot(page, [row(A, 1, 'Amal Road', 'active', { checked_in_at: `${DAY}T17:05:00Z` }), row(B, 2, 'Badr Road', 'done', { paid: false, checked_in_at: `${DAY}T17:06:00Z` })]);
    const held: Record<string, unknown>[] = [{ id: 7, session_id: 's0', list: 'close', item_key: 'on:Owed', done_by: 'omar', done_by_name: 'Omar', done_at: NOW.toISOString() }];
    const sent = await checks(page, held);
    await open(page);
    await page.evaluate(`closeOutSession('s0')`);
    await step(page, 'Riders back').getByRole('button', { name: 'See them' }).click();
    await expect(step(page, 'Riders back').getByRole('link', { name: /WhatsApp/ })).toBeVisible();
    await expect(step(page, 'Riders back').getByRole('link', { name: /Call/ })).toHaveAttribute('href', 'tel:+966500000001');
    // money: the pay menu opens over the page, Leave owing beside it
    await expect(step(page, 'Money owed').getByRole('button', { name: 'Leave owing' })).toBeVisible();
    await step(page, 'Money owed').getByRole('button', { name: 'Take payment' }).click();
    await expect(page.locator('.pay-menu-popup')).toBeVisible();
    await page.locator('.pay-menu-popup').getByRole('menuitemradio', { name: 'Paid', exact: true }).click();
    await expect(sheet(page)).toBeVisible();
    await expect(step(page, 'Money owed')).toContainText('Nobody owes');
    // a sheet that takes the page's place comes back to it
    await step(page, 'Handover note').getByRole('button', { name: 'Notes' }).click();
    await expect(sheet(page).locator('.ck-body')).toHaveCount(0);
    await sheet(page).locator('.x-close').click();
    await expect(sheet(page).locator('.ck-body')).toBeVisible();
    await sheet(page).locator('.x-close').click();
    await expect(sheet(page)).toHaveCount(0);           // and closing the page itself closes it
    held.push({ id: 8, session_id: 's0', list: 'close', item_key: 'on:Drawer', done_by: 'omar', done_by_name: 'Omar', done_at: NOW.toISOString() });
    await page.evaluate(`_ckOpen('close','s0')`);
    await expect(step(page, 'Riders back')).toBeVisible();
    await step(page, 'Riders back').getByRole('button', { name: 'I am on it' }).click();
    await expect(step(page, 'Riders back')).toContainText('Desk Dana is on it');
    expect(sent.at(-1)).toEqual({ m: 'POST', key: 'on:Bikes' });
  });

  test('Take over replaces who is on the step', async ({ page }) => {
    await boot(page, [row(A, 1, 'Amal Road', 'active', { checked_in_at: `${DAY}T17:05:00Z` })]);
    const sent = await checks(page, [{ id: 7, session_id: 's0', list: 'close', item_key: 'on:Bikes', done_by: 'omar', done_by_name: 'Omar', done_at: NOW.toISOString() }]);
    await open(page);
    await page.evaluate(`_ckOpen('close','s0')`);
    await expect(step(page, 'Riders back')).toContainText('Omar is on it');
    await step(page, 'Riders back').getByRole('button', { name: 'Take over' }).click();
    await expect(step(page, 'Riders back')).toContainText('Desk Dana is on it');
    expect(sent).toEqual([{ m: 'DELETE', key: 'on:Bikes' }, { m: 'POST', key: 'on:Bikes' }]);
  });

  test('a closed night keeps its summary: Share sends numbers, never a name', async ({ page }) => {
    await boot(page, [row(A, 1, 'Amal Road', 'done', { checked_in_at: `${DAY}T17:05:00Z`, pay_method: 'cash' }), row(B, 2, 'Badr Road', 'noshow'), row(C, 3, 'Carim Road', 'done', { paid: false, checked_in_at: `${DAY}T17:05:00Z` })]);
    await checks(page, []);
    await open(page);
    const btn = page.locator('#tab-queue .eon-head');
    if (await btn.isVisible()) await btn.click();
    else { await page.locator('#tab-queue .sh-more').first().click(); await page.getByRole('menuitem', { name: /Night summary/ }).click(); }
    const sum = page.locator('#eon-modal [role="dialog"]');
    await expect(sum).toBeVisible();
    const url = await page.evaluate(`(()=>{let u='';const o=window.open;window.open=x=>{u=String(x);return null;};try{document.getElementById('eon-share').click();}finally{window.open=o;}return u;})()`) as string;
    const txt = decodeURIComponent(url.replace('https://wa.me/?text=', ''));
    expect(url).toContain('https://wa.me/?text=');
    expect(txt).toContain('Completed: 2');
    expect(txt).toContain('No-show: 1');
    expect(txt).toContain('Still owed: SAR 75 (1)');
    expect(txt).not.toMatch(/Amal|Badr|Carim|9665/);
    await sum.getByRole('button', { name: 'Closing steps' }).click();
    await expect(step(page, 'Close out')).toContainText('Every booking is closed');
    await expect(sheet(page).locator('.ck-go')).toHaveCount(0);
  });
});

test.describe('@staff:bookings old nights on one page', () => {
  const OLD = '2099-04-20', OLD2 = '2099-04-13';
  const old = (id: string, n: number, sid: string, date: string, extra: Record<string, unknown> = {}) => row(id, n, 'Rider ' + n, 'waiting', { session_id: sid, session_date: date, ...extra });
  const seed = () => [old(A, 1, 'o1', OLD), old(B, 2, 'o1', OLD, { checked_in_at: `${OLD}T17:00:00Z` }), old(C, 3, 'o2', OLD2)];
  const sessions = [sess('s0', DAY), sess('o1', OLD), sess('o2', OLD2)];

  test('three answers a night, asked first; the settled one can be put back', async ({ page }) => {
    const rows = seed(), settled: Record<string, unknown>[] = [], calls: { fn: string; body: Record<string, unknown> }[] = [];
    await boot(page, rows, { sessions });
    await page.route(/\/rest\/v1\/night_settles/, (r: Route) => r.fulfill({ status: 200, headers: head, body: JSON.stringify(settled) }));
    await page.route(/\/rest\/v1\/rpc\/staff_night_/, async (r: Route) => {
      if (r.request().method() === 'OPTIONS') return r.fallback();
      const fn = r.request().url().split('/rpc/')[1], body = r.request().postDataJSON() as Record<string, unknown>; calls.push({ fn, body });
      if (fn === 'staff_night_settle') {
        const out = (body.p_ids as string[]).map((id) => { const q = rows.find((x) => x.id === id)!, to = q.checked_in_at ? 'done' : 'noshow'; q.status = to; return { id, was: 'waiting', to }; });
        settled.push({ id: body.p_id, session_id: body.p_session_id, how: body.p_how, rows: out, by_name: 'Desk Dana', at: NOW.toISOString() });
        return r.fulfill({ status: 200, headers: head, body: JSON.stringify({ ok: true, rows: out, failed: [] }) });
      }
      const s = settled.splice(0, 1)[0]; (s.rows as { id: string }[]).forEach((x) => { rows.find((q) => q.id === x.id)!.status = 'waiting'; });
      return r.fulfill({ status: 200, headers: head, body: JSON.stringify({ ok: true, rows: s.rows, failed: [], unpaid: 0 }) });
    });
    await open(page);
    await page.evaluate(`setStaffTab('dashboard')`);
    await page.locator('#dash-ong').click();
    const li = sheet(page).locator('.ong-li');
    await expect(li).toHaveCount(2);
    await expect(li.first()).toContainText('Bookings still open: 2');
    await expect(li.first().getByRole('button')).toHaveText(['They rode', 'They did not come', 'Called off']);
    await li.first().getByRole('button', { name: /They did not come/ }).click();
    const box = page.locator('#confirm-modal .confirm-box');
    await expect(box).toContainText('Become No-show: 1');
    await expect(box).toContainText('Checked in, so they become Completed: 1');
    expect(calls).toHaveLength(0);                      // nothing before the word is given
    await box.getByRole('button', { name: 'They did not come' }).click();
    await expect(sheet(page).locator('.ong-done')).toContainText('They did not come (2) · Desk Dana');
    expect(calls[0].body).toMatchObject({ p_session_id: 'o1', p_how: 'noshow', p_ids: [A, B] });
    await expect(sheet(page).locator('.ong-li:not(.ong-done)')).toHaveCount(1);
    await sheet(page).getByRole('button', { name: /Put back/ }).click();
    await expect(sheet(page).locator('.ong-done')).toHaveCount(0);
    await expect(sheet(page).locator('.ong-li')).toHaveCount(2);
  });

  test('before the migration is in, a night opens its Close out instead; a view-only account gets no buttons; Arabic', async ({ page }) => {
    await boot(page, seed(), { sessions });
    await page.route(/\/rest\/v1\/night_settles/, (r: Route) => r.fulfill({ status: 404, headers: head, body: JSON.stringify({ code: 'PGRST205', message: 'Could not find the table' }) }));
    await page.addInitScript(() => localStorage.setItem('cq_lang', 'ar'));
    await open(page);
    await page.evaluate('_ongOpen()');
    await expect(sheet(page)).toContainText('ليالٍ سابقة ما زالت مفتوحة');
    await expect(sheet(page).locator('.ong-li').first().getByRole('button')).toHaveText(['إنهاء الليلة']);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.evaluate(`_dkClose();setStaffRole('owner');_ongOpen()`);
    await expect(sheet(page).locator('.ong-li')).toHaveCount(2);
    await expect(sheet(page).locator('.ong-li button')).toHaveCount(0);
  });
});

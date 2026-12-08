import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, checkinAsRow } from './helpers/supabase';

// The desk's fast path (2026-09-28):
//  - Express: with the scanner's Express switch on, a scanned ticket whose rider has paid is checked
//    in on the spot, the whole party with them, with one Undo; a rider who still owes gets the usual
//    check-in modal, since payment is what happens next.
//  - Hand-over (Bookings > Hand-over, /bookings/handover) was removed on 2026-12-08: its address opens Bookings.
//  - A tag tapped on a bike that is out opens its rider's return: the condition, notes and Return.
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const row = (id: string, qn: number, name: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  id, session_id: 's0', session_day: 'Friday', session_date: today, queue_num: qn, name, phone: '', customer_id: null,
  group_id: null, status: 'waiting', paid: true, price: 30, walk_in: true, registered_at: '2026-01-01T10:00:00Z', height: 175, ...extra,
});
const A = 'aaaa1111-0000-4000-8000-000000000001', B = 'bbbb2222-0000-4000-8000-000000000002', C = 'cccc3333-0000-4000-8000-000000000003';
const D = 'dddd4444-0000-4000-8000-000000000004', E = 'eeee5555-0000-4000-8000-000000000005', F = 'ffff6666-0000-4000-8000-000000000006';
const rows = () => [
  row(A, 1, 'Paid Amal'),
  row(B, 2, 'Party Badr', { group_id: 'g1' }),
  row(C, 3, 'Party Cala', { group_id: 'g1' }),
  row(D, 4, 'Owes Dina', { paid: false }),
  row(E, 5, 'Riding Eid', { status: 'active', assigned_bike_id: 'bk-in', checked_in_at: '2026-01-01T18:00:00Z' }),
  row(F, 6, 'Bikeless Fadi', { status: 'active', assigned_bike_id: null, checked_in_at: '2026-01-01T17:50:00Z' }),
];
const sessions = [{ id: 's0', day: 'Friday', session_date: today, capacity: 12, status: 'open', created_at: 1 }];
const bikes = [
  { id: 'bk-42', bike_number: 42, name: 'Hybrid M 042', type: 'Hybrid', size: 'M', status: 'available', colors: [] },
  { id: 'bk-43', bike_number: 43, name: 'Hybrid M 043', type: 'Hybrid', size: 'M', status: 'available', colors: [] },
  { id: 'bk-in', bike_number: 9, name: 'Road S 009', type: 'Road', size: 'S', status: 'in-use', colors: [] },
];

// The stub serves its fixture rows as given; the writes are kept on a fresh copy per test, as the
// database would keep them, so a re-read after a check-in comes back 'active'.
async function boot(page: Page, fixtures: Record<string, unknown> = {}, init?: () => void) {
  const q = rows();
  await stubSupabase(page, { queue_entries: q, sessions, bikes, ...fixtures });
  await page.route(/\/rest\/v1\/queue_entries/, async (route) => {
    const r = route.request();
    if (r.method() === 'PATCH') {
      const id = (r.url().match(/id=eq\.([^&]+)/) || [])[1];
      let body: Record<string, unknown> = {};
      try { body = r.postDataJSON() || {}; } catch { /* not JSON */ }
      const row = q.find((x) => x.id === id);
      if (row) Object.assign(row, body);
    }
    return route.fallback();
  });
  await page.route(/\/rest\/v1\/rpc\/staff_checkin/, async (route) => {
    const ci = checkinAsRow(route.request());
    const row = ci && q.find((x) => x.id === ci.id);
    if (row && ci) Object.assign(row, ci, { checked_in_at: new Date().toISOString() }); // as the server stamps it
    return route.fallback();
  });
  // staff_swap_bike lands the bike on the row in the database; the stub's copy follows suit.
  await page.route(/\/rest\/v1\/rpc\/staff_swap_bike/, async (route) => {
    let body: Record<string, unknown> = {};
    try { body = route.request().postDataJSON() || {}; } catch { /* not JSON */ }
    const row = q.find((x) => x.id === body.p_booking_id);
    if (row && (fixtures['rpc:staff_swap_bike'] as { ok?: boolean } | undefined)?.ok) row.assigned_bike_id = body.p_new_bike_id;
    return route.fallback();
  });
  await unlockStaff(page);
  if (init) await page.addInitScript(init);
  await page.goto('/');
  await waitForSb(page);
}
function watch(page: Page, table: string) {
  const writes: Array<{ id: string; body: Record<string, unknown> }> = [];
  page.on('request', (r) => {
    if (r.method() === 'PATCH' && r.url().includes(`/rest/v1/${table}`)) {
      const id = (r.url().match(/id=eq\.([^&]+)/) || [])[1];
      let body: Record<string, unknown> = {};
      try { body = r.postDataJSON() || {}; } catch { /* not JSON */ }
      if (id) writes.push({ id, body });
    }
    const ci = table === 'queue_entries' ? checkinAsRow(r) : null; // a check-in is one staff_checkin call (2026-10-04)
    if (ci) writes.push({ id: String(ci.id), body: ci });
  });
  return writes;
}
function rpcs(page: Page, name: string) {
  const calls: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.url().includes(`/rest/v1/rpc/${name}`)) { try { calls.push(r.postDataJSON() || {}); } catch { calls.push({}); } } });
  return calls;
}
async function openScanner(page: Page) {
  await page.evaluate(`S.staffTab='queue';renderStaffQueue();openScanModal()`);
  // Headless has no camera: let its error land first so it cannot overwrite what a scan says.
  await expect(page.locator('#scan-msg')).toContainText(/camera/i, { timeout: 15000 });
}
const scan = (page: Page, code: string) => page.evaluate((c) => {
  // @ts-expect-error app global
  _onScanPayload(c);
}, code);

test.describe('Express', () => {
  test('a paid rider is checked in on the scan, the camera stays open, and Undo puts them back', async ({ page }) => {
    await boot(page, {}, () => localStorage.setItem('cq_scan_express', '1'));
    const writes = watch(page, 'queue_entries');
    await openScanner(page);
    await expect(page.locator('#scan-express-btn')).toHaveAttribute('aria-pressed', 'true');

    await scan(page, 'MMC-1-aaaa1111');
    await expect(page.locator('#scan-msg')).toContainText('#1 Paid Amal checked in');
    const w = writes.find((x) => x.id === A);
    expect(w && w.body.status).toBe('active');
    // the arrival stamp is the server's, in the same call
    await expect(page.locator('#scan-modal [role="dialog"]')).toBeVisible(); // no modal took the camera's place
    expect(await page.evaluate(`!!S._ciId`)).toBe(false);
    await expect(page.locator('#scan-tally')).toContainText('1');

    // Undo: the rider back in the line, guarded on still being on the ride.
    await page.evaluate(`doUndo()`);
    await expect.poll(() => writes.filter((x) => x.id === A && x.body.status === 'waiting').length).toBe(1);
  });

  test('a party goes in together, and the member who still owes is counted back', async ({ page }) => {
    await boot(page, {}, () => localStorage.setItem('cq_scan_express', '1'));
    const writes = watch(page, 'queue_entries');
    await openScanner(page);
    await scan(page, 'MMC-2-bbbb2222');
    await expect(page.locator('#scan-msg')).toContainText('2 riders checked in');
    await expect.poll(() => writes.filter((x) => (x.id === B || x.id === C) && x.body.status === 'active').length).toBe(2);
    expect(writes.some((x) => x.id === D)).toBe(false);
  });

  test('a rider who still owes opens the usual check-in, since payment comes next', async ({ page }) => {
    await boot(page, {}, () => localStorage.setItem('cq_scan_express', '1'));
    const writes = watch(page, 'queue_entries');
    await openScanner(page);
    await scan(page, 'MMC-4-dddd4444');
    await expect(page.locator('#ci-confirm')).toBeVisible();
    expect(await page.evaluate(`S._ciId`)).toBe(D);
    expect(writes.filter((x) => x.id === D).length).toBe(0);
  });

  test('with Express off a scan opens the modal, as before; the switch is remembered', async ({ page }) => {
    await boot(page);
    await openScanner(page);
    await expect(page.locator('#scan-express-btn')).toHaveAttribute('aria-pressed', 'false');
    await scan(page, 'MMC-1-aaaa1111');
    await expect(page.locator('#ci-confirm')).toBeVisible();
    await page.evaluate(`closeCheckinModal();openScanModal()`);
    await page.locator('#scan-express-btn').click();
    expect(await page.evaluate(`localStorage.getItem('cq_scan_express')`)).toBe('1');
    await expect(page.locator('#scan-express-hint')).not.toBeEmpty();
  });
});

test.describe('After Hand-over', () => {
  // The Hand-over page and the Give bike step were removed for good (2026-12-08). The return by tag still runs, and
  // the old address opens Bookings.
  test("a tag tapped on a bike that is out opens its rider's return: the condition, notes and Return", async ({ page }) => {
    await boot(page, { 'rpc:staff_resolve_bike': { found: true, bike: bikes[2], rented_to: { name: 'Riding Eid', since: '2026-01-01T18:00:00Z' } }, 'rpc:staff_return': { ok: true } });
    const rets = rpcs(page, 'staff_return');
    await page.evaluate(`S.staffTab='queue';S.queueView='bookings';renderStaffQueue();_bikeArrived('9','nfc')`);
    const m = page.locator('#return-modal');
    await expect(m).toHaveCSS('display', 'flex');
    await expect(m.locator('#ret-title')).toContainText('#5 Riding Eid');
    await expect(m).toContainText('Road S 009');
    await expect(m.getByRole('button', { name: 'OK', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#confirm-modal')).toBeHidden(); // no chooser in front of it any more
    await m.getByRole('button', { name: 'Needs a check' }).click();
    await m.locator('#ret-notes').fill('Rear brake rubs');
    await m.locator('#ret-confirm').click();
    await expect.poll(() => rets.length).toBe(1);
    expect(rets[0]).toMatchObject({ p_booking_id: E, p_return_condition: 'needs_check', p_notes: 'Rear brake rubs' });
    await expect(m).toBeHidden();
  });

  test('/bookings/handover (the removed page) lands on Bookings', async ({ page }) => {
    await stubSupabase(page, { queue_entries: rows(), sessions, bikes });
    await unlockStaff(page);
    await page.goto('/bookings/handover');
    await waitForSb(page);
    await expect.poll(() => page.evaluate(`S.queueView`)).toBe('bookings');
    await expect(page.locator('#ho-host')).toHaveCount(0);
    await expect(page.locator('#tab-queue .page-title').first()).toBeVisible();
    expect(await page.evaluate(`typeof renderHandover+typeof _hoRows+typeof _awaitsBike+typeof GIVE_BIKE_STEP`)).toBe('undefinedundefinedundefinedundefined');
    await page.evaluate(`setStaffTab('handover')`); // a saved tab of that name
    await expect.poll(() => page.evaluate(`S.staffTab+'/'+S.queueView`)).toBe('queue/bookings');
  });
});

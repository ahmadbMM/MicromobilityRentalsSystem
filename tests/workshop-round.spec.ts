import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// Repairs in the Workshop's Bike reports (2026-12-31, options 75-78): Fixed opens the bike's repair log and closes the
// report with it; common work and parts by tap; "I'm on it"; the bikes the next ride is short of first.

const NOW = '2099-05-05T17:00:00+03:00', DAY = '2099-05-05';
const sessions = [{ id: DAY, day: 'Tuesday', session_date: DAY, capacity: 40, status: 'open', created_at: 1, bike_slots: '{"_time":"21:00 - 23:00"}' }];
const bk = (id: string, o: Record<string, unknown> = {}) => ({ id, name: id.toUpperCase(), type: 'Hybrid', size: 'M', status: 'maintenance', retired_date: '2099-05-04', colors: [], color_names: [], ...o });
const bikes = [bk('h1'), bk('r1', { type: 'Road', size: 'L' }), bk('r2', { type: 'Road', size: 'L', status: 'available', retired_date: null })];
const rep = (id: number, o: Record<string, unknown> = {}) => ({ id, created_at: '2099-05-05T10:00:00Z', bike_id: 'h1', booking_id: null, customer_id: null, session_id: null, fault: 'brakes', note: 'The rear brake does not bite',
  status: 'open', resolved_at: null, resolved_by: null, updated_at: '2099-05-05T10:00:00Z', bike_type: null, bike_size: null, claimed_by: null, claimed_at: null, ...o });
const rider = (id: string, n: number, o: Record<string, unknown> = {}) => ({ id, session_id: DAY, session_date: DAY, session_day: 'Tuesday', name: 'Lina Haddad', queue_num: n, status: 'waiting', paid: true, price: 75, type_preference: 'Hybrid', size: 'M', registered_at: '2099-05-01T10:00:00Z', ...o });
const inventory = [
  { id: 'bar', name: 'Almond bar', category: 'ProteinBars', qty: 40, price: 12, cost: 6 },
  { id: 'helm', name: 'Adult helmet', category: 'Helmet', qty: 9, price: 90, cost: 40 },
  { id: 'pads', name: 'Brake pads', category: 'Brakes', qty: 6, price: 45, cost: 20 },
  { id: 'tube', name: 'Inner tube 700c', category: 'Tubes', qty: 8, price: 25, cost: 11.5 },
];

type Call = { name: string; method: string; url: string; body: Record<string, unknown> };
async function open(page: Page, fx: Fixtures = {}, lang = '') {
  await page.clock.setFixedTime(new Date(NOW));
  await stubSupabase(page, { sessions, queue_entries: [rider('q1', 1)], customers: [], bikes, inventory, workshop_jobs: [], workshop_job_events: [], bike_reports: [rep(5)], bike_service_log: [], 'rpc:staff_inventory_move': { ok: true, qty: 5, move_id: 7 }, ...fx } as Fixtures);
  await unlockStaff(page);
  const calls: Call[] = [];
  page.on('request', (r) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(r.method())) return;
    const m = r.url().match(/\/rest\/v1\/(?:rpc\/)?([a-z_]+)/); if (!m) return;
    let body = {}; try { body = r.postDataJSON(); } catch { /* none */ }
    calls.push({ name: m[1], method: r.method(), url: decodeURIComponent(r.url()), body: Array.isArray(body) ? body[0] : body });
  });
  await page.goto('/');
  await waitForSb(page);
  if (lang) await page.evaluate(`setLang('${lang}')`);
  await page.waitForFunction('getBikes().length>0 && (S.inventory||[]).length>0');
  await page.evaluate(`setStaffTab('workshop')`);
  await page.locator('#tab-workshop [data-ws-filter="reports"]').click();
  return calls;
}
const row = (page: Page, id: number) => page.locator(`#ws-list .wsr-row[data-br-id="${id}"]`);
const dlg = (page: Page) => page.locator('#confirm-modal .ws-dlg');
const of = (calls: Call[], name: string) => calls.filter((c) => c.name === name && c.method !== 'GET');

test.describe('@staff:workshop a repair closed in one place', () => {
  test('Fixed on a report: the log by taps, the bike back and both its reports closed by one save', async ({ page }) => {
    const calls = await open(page, { bike_reports: [rep(5), rep(6, { created_at: '2099-05-04T20:00:00Z', fault: 'chain', note: null }), rep(7, { fault: 'small', note: null })] });
    await row(page, 5).locator('.br-set').click();
    const d = dlg(page);
    await expect(d.locator('#ws-dlg-title')).toContainText('H1');
    await expect(d.locator('.svc-reps input')).toHaveCount(3);
    await expect(d.locator('.svc-reps input:checked')).toHaveCount(2); // a complaint about the size is not answered by a repair
    await expect(d.locator('#svc-kind')).toHaveValue('repair');
    await expect(d.locator('#svc-from')).toHaveValue('2099-05-04T23:00'); // the first report, Riyadh time, until now
    await expect(d.locator('#svc-to')).toHaveValue('2099-05-05T17:00');
    const tap = (n: string) => d.locator('#svc-quick').getByRole('button', { name: n, exact: true });
    await expect(d.locator('#svc-quick button')).toHaveText(['Tyre', 'Brakes', 'Gears', 'Chain', 'Wash']);
    await tap('Brakes').click(); await tap('Wash').click(); await tap('Gears').click(); await tap('Gears').click();
    await expect(d.locator('#svc-work')).toHaveValue('Brakes, Wash');
    await expect(tap('Brakes')).toHaveAttribute('aria-pressed', 'true');
    await expect(tap('Gears')).toHaveAttribute('aria-pressed', 'false');
    // the workshop's parts first, the helmets after them, no snacks until looked for
    await expect(d.locator('#svc-pl button')).toHaveText(['Brake pads (6)', 'Inner tube 700c (8)', 'Adult helmet (9)']);
    await d.locator('#svc-pf').fill('tube');
    await expect(d.locator('#svc-pl button')).toHaveCount(1);
    await d.locator('#svc-pl button').click();
    await d.locator('#svc-pl').getByRole('button', { name: /Inner tube/ }).click(); // one more
    await expect(d.locator('#svc-pq-0')).toHaveValue('2');
    await expect(d.locator('#svc-work')).toHaveValue('Brakes, Wash');
    await d.getByRole('button', { name: 'Save' }).click();
    await expect(row(page, 5).locator('.ca-status')).toHaveText('Resolved');
    await expect(row(page, 6).locator('.ca-status')).toHaveText('Resolved');
    await expect(row(page, 7).locator('.ca-status')).toHaveText('Open');
    await expect(dlg(page)).toHaveCount(0);
    expect(of(calls, 'bike_service_log')).toHaveLength(1);
    expect(of(calls, 'bike_service_log')[0].body).toMatchObject({ bike_id: 'h1', kind: 'repair', work: 'Brakes, Wash', parts_cost: 23, down_from: '2099-05-04T23:00:00+03:00', down_to: '2099-05-05T17:00:00+03:00' });
    expect(of(calls, 'bikes')[0].body).toMatchObject({ status: 'available' });
    expect(of(calls, 'bikes')[0].url).toContain('status=eq.maintenance');
    const w = of(calls, 'bike_reports');
    expect(w).toHaveLength(1);
    expect(w[0].body).toEqual({ status: 'resolved', resolved_by: 'Spec Staff' });
    expect(w[0].url).toContain('id=in.(6,5)');
    expect(w[0].url).toContain('status=eq.open');
  });

  test('the same from the bike: its open report is listed, and closed with the log; unticked it stays open', async ({ page }) => {
    const calls = await open(page);
    await page.evaluate(`setStaffTab('inventory');openBikeProfile('h1')`);
    await page.locator('#bp-fleet').getByRole('button', { name: /Add entry/ }).click();
    await expect(dlg(page).locator('.svc-reps input:checked')).toHaveCount(1);
    await dlg(page).locator('#svc-r-0').uncheck();
    await dlg(page).locator('#svc-work').fill('Looked over');
    await dlg(page).getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => of(calls, 'bikes').length).toBe(1);
    await expect(page.locator('#bp-fleet')).toBeVisible();
    expect(of(calls, 'bike_reports')).toHaveLength(0);
    await page.locator('#bp-fleet').getByRole('button', { name: /Add entry/ }).click();
    await dlg(page).locator('#svc-quick button').first().click();
    await dlg(page).getByRole('button', { name: 'Save' }).click();
    await expect.poll(() => of(calls, 'bike_reports').length).toBe(1);
  });

  test('a report that would not close is said, and Try again closes it without a second log', async ({ page }) => {
    const calls = await open(page);
    let bad = true;
    await page.route('**/rest/v1/bike_reports*', (r) => r.request().method() === 'PATCH' && bad
      ? r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{"code":"XX000","message":"boom"}' }) : r.fallback());
    await row(page, 5).locator('.br-set').click();
    await dlg(page).locator('#svc-quick button').first().click();
    await dlg(page).getByRole('button', { name: 'Save' }).click();
    const again = page.getByRole('button', { name: 'Try again' });
    await expect(again).toBeVisible();
    await expect(row(page, 5).locator('.ca-status')).toHaveText('Open');
    bad = false;
    await again.click();
    await expect(row(page, 5).locator('.ca-status')).toHaveText('Resolved');
    expect(of(calls, 'bike_service_log')).toHaveLength(1);
  });

  test('the common work is the owner’s list once Settings holds one', async ({ page }) => {
    await open(page, { staff_options: [{ key: 'biz', items: { work_quick: ['Wheel trued', 'Bar tape'] } }] });
    await row(page, 5).locator('.br-set').click();
    await expect(dlg(page).locator('#svc-quick button')).toHaveText(['Wheel trued', 'Bar tape']);
  });
});

test.describe('@staff:workshop who is on a report, and which comes first', () => {
  test('I’m on it writes the name alone on the report nobody has; Let go takes it off', async ({ page }) => {
    const calls = await open(page);
    await row(page, 5).locator('.brn-claim').click();
    await expect(row(page, 5).locator('.brn-on')).toContainText('Spec Staff is on it');
    let w = of(calls, 'bike_reports');
    expect(w[0].body).toEqual({ claimed_by: 'Spec Staff' });
    expect(w[0].url).toContain('claimed_by=is.null');
    await expect(row(page, 5).locator('.brn-claim')).toHaveText('Let go');
    await row(page, 5).locator('.brn-claim').click();
    await expect(row(page, 5).locator('.brn-on')).toHaveCount(0);
    w = of(calls, 'bike_reports');
    expect(w[1].body).toEqual({ claimed_by: null });
    expect(of(calls, 'bikes')).toHaveLength(0); // the bike is not held or moved by it
  });

  test('somebody else was first: nothing is written over, and their name is shown', async ({ page }) => {
    await open(page);
    await page.route('**/rest/v1/bike_reports*', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify(r.request().method() === 'PATCH' ? [] : [rep(5, { claimed_by: 'Omar', claimed_at: '2099-05-05T13:30:00Z' })]) }));
    await row(page, 5).locator('.brn-claim').click();
    await expect(row(page, 5).locator('.brn-on')).toContainText('Omar is on it');
    await row(page, 5).locator('.brn-claim').click(); // taken over only once asked
    await expect(page.locator('#confirm-modal')).toContainText('Take this over from Omar?');
  });

  test('a database without the columns: the list reads as before, with no button', async ({ page }) => {
    await stubSupabase(page, {});
    await open(page);
    await page.route('**/rest/v1/bike_reports*', (r) => /claimed_by/.test(r.request().url())
      ? r.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{"code":"42703","message":"column bike_reports.claimed_by does not exist"}' }) : r.fallback());
    await page.evaluate(`S._ws=null;setStaffTab('workshop')`);
    await page.locator('#tab-workshop [data-ws-filter="reports"]').click();
    await expect(row(page, 5)).toBeVisible();
    await expect(row(page, 5).locator('.br-set')).toHaveText('Fixed');
    await expect(row(page, 5).locator('.brn-claim')).toHaveCount(0);
  });

  test('the bike tonight’s ride is short of comes first, then the oldest', async ({ page }) => {
    await open(page, { queue_entries: [rider('q1', 1), rider('q2', 2, { type_preference: 'Road', size: 'L' })], bike_reports: [
      rep(1, { bike_id: 'r1', created_at: '2099-05-03T10:00:00Z' }), rep(2, { bike_id: 'r1', created_at: '2099-05-01T10:00:00Z' }), rep(3, { created_at: '2099-05-05T13:00:00Z' }), rep(4, { status: 'resolved', resolved_at: '2099-05-04T10:00:00Z' })] });
    await expect(page.locator('#ws-list .wsr-row')).toHaveCount(4);
    expect(await page.locator('#ws-list .wsr-row').evaluateAll((l) => l.map((x) => (x as HTMLElement).dataset.brId))).toEqual(['3', '2', '1', '4']);
    await expect(row(page, 3).locator('.brn-need')).toHaveText('Needed tonight'); // no Hybrid M left; a Road L stands ready
    await expect(page.locator('.brn-need')).toHaveCount(1);
  });

  test('in Arabic', async ({ page }) => {
    await open(page, {}, 'ar');
    await expect(row(page, 5).locator('.brn-need')).toHaveText('مطلوبة الليلة');
    await expect(row(page, 5).locator('.br-set')).toHaveText('تم الإصلاح');
    await row(page, 5).locator('.br-set').click();
    await expect(dlg(page).locator('.svc-reps legend')).toHaveText('إغلاق هذه البلاغات');
  });
});

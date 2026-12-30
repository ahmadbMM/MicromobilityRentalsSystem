import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Edit booking: an added rider's name box searches the accounts (the user, 2026-12-31). Picking one books the rider on that
// account, in the booking's party; a name nobody is picked for is saved as typed, on the booking's own account.

const ksaDay = (n = 0) => new Date(Date.now() + 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10);
const D1 = ksaDay(1);
const sess = { id: 's1', day: 'Sunday', session_date: D1, capacity: 40, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":40}' };
const bk = (id: string, n: number, over: Record<string, unknown> = {}) => ({
  id, session_id: 's1', session_day: 'Sunday', session_date: D1, queue_num: n, name: `Rider ${id}`, phone: `05500000${String(n).padStart(2, '0')}`,
  customer_id: null, type_preference: 'Road', size: 'M', height: 178, status: 'waiting', paid: false, price: 75, registered_at: '2099-01-01T10:00:00Z', ...over,
});
const customers = [
  { id: 'p1', name: 'Parent Rider', email: 'p@example.com', phone: '+966550000001', height: 178, type_preference: 'Road', created_at: '2026-01-01T00:00:00Z' },
  { id: 'k1', name: 'Lina Haddad', email: 'lina@example.com', phone: '+966551119999', height: 165, type_preference: 'Hybrid', created_at: '2026-01-02T00:00:00Z' },
  { id: 'k2', name: 'Lina Saleh', email: 'saleh@example.com', phone: '+966552228888', height: 170, type_preference: 'Road', created_at: '2026-01-03T00:00:00Z' },
];

async function open(page: Page) {
  await stubSupabase(page, { bikes: [], sessions: [sess], customers, queue_entries: [bk('e1', 1, { name: 'Parent Rider', customer_id: 'p1' }), bk('e2', 2, { name: 'Guest of Parent', customer_id: 'p1' })] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('allSessions().length>0&&(S.customers||[]).length===3');
  const rows: Record<string, unknown>[] = [];
  const patches: { url: string; body: Record<string, unknown> }[] = [];
  page.on('request', (r) => {
    if (!/\/rest\/v1\/queue_entries(\?|$)/.test(r.url())) return;
    if (r.method() === 'POST') rows.push(...[r.postDataJSON()].flat());
    if (r.method() === 'PATCH') patches.push({ url: decodeURIComponent(r.url()), body: r.postDataJSON() });
  });
  await page.evaluate(`showBookingEditModal('e1')`);
  const m = page.locator('#booking-edit-modal');
  await m.getByRole('button', { name: '+ Add rider' }).click();
  return { m, rows, patches };
}

test.describe('@staff:bookings Edit booking added rider search (2026-12-31)', () => {
  test('an account picked books the rider on it, in the same party', async ({ page }) => {
    const { m, rows, patches } = await open(page);
    const name = m.locator('#be-nr-name-0'), list = m.locator('#be-nr-sug-0');
    await expect(list).toBeHidden(); // no empty line under the box before anything is typed
    await name.fill('Lina');
    await expect(list.locator('.mw-sug:not(.wi-sug-new)')).toHaveCount(2);
    await expect(name).toHaveAttribute('aria-expanded', 'true');
    // the list stays inside the dialog, under its own box
    const nb = (await name.boundingBox())!, lb = (await list.boundingBox())!;
    expect(lb.y).toBeGreaterThanOrEqual(nb.y + nb.height - 1);
    expect(Math.abs(lb.width - nb.width)).toBeLessThan(3);
    await expect(list.getByRole('option', { name: /Lina Haddad/ })).toBeInViewport(); // opened in sight, not under the fold
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/sug-${test.info().project.name}.png` });
    await list.getByRole('option', { name: /Lina Haddad/ }).click();
    await expect(name).toHaveValue('Lina Haddad');
    await expect(list).toBeHidden();
    await expect(m.locator('#be-nr-height-0')).toHaveValue('165');
    await expect(m.locator('#be-nr-type-0')).toHaveValue('Hybrid');
    await page.evaluate('saveBookingEdit()');
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ name: 'Lina Haddad', customer_id: 'k1', email: 'lina@example.com', phone: '+966551119999', type_preference: 'Hybrid' });
    const g = rows[0].group_id;
    expect(g).toBeTruthy();
    expect(patches.find((p) => p.url.includes('id=eq.e1'))!.body.group_id).toBe(g);       // the booking joins the group
    expect(patches.find((p) => p.url.includes('id=in.(e2)'))!.body).toEqual({ group_id: g }); // and the rider it already had
  });

  test('a name nobody is picked for is saved as typed, on the booking’s own account', async ({ page }) => {
    const { m, rows, patches } = await open(page);
    await m.locator('#be-nr-name-0').fill('Lina');
    await m.locator('#be-nr-sug-0 .wi-sug-new').click();
    await expect(m.locator('#be-nr-name-0')).toHaveValue('Lina');
    await page.evaluate('saveBookingEdit()');
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ name: 'Lina', customer_id: 'p1', email: '', type_preference: 'Road' });
    expect(rows[0].group_id ?? null).toBeNull();
    expect(patches.some((p) => 'group_id' in p.body)).toBe(false);
  });

  test('retyping lets the account go; a phone finds one, and a number alone is no name', async ({ page }) => {
    const { m, rows } = await open(page);
    const name = m.locator('#be-nr-name-0');
    await name.fill('0552228888');
    await expect(m.locator('#be-nr-sug-0 .mw-sug')).toHaveCount(1);
    await page.evaluate('saveBookingEdit()');
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(rows.length).toBe(0);
    await name.fill('0552228888');
    await expect(m.locator('#be-nr-sug-0 .mw-sug')).toHaveCount(1);
    await name.press('Enter');
    await expect(name).toHaveValue('Lina Saleh');
    await expect(m.locator('#be-nr-height-0')).toHaveValue('170');
    await name.fill('Somebody Else');
    await expect(m.locator('#be-nr-height-0')).toHaveValue('');
    await page.evaluate('saveBookingEdit()');
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ name: 'Somebody Else', customer_id: 'p1' });
  });

  test('a picked account survives a repaint of the form', async ({ page }) => {
    const { m, rows } = await open(page);
    await m.locator('#be-nr-name-0').fill('Lina Had');
    await m.locator('#be-nr-sug-0').getByRole('option', { name: /Lina Haddad/ }).click();
    await m.getByRole('button', { name: '+ Add rider' }).click();
    await m.locator('#be-nr-name-1').fill('Plain Name');
    await page.evaluate('saveBookingEdit()');
    await expect.poll(() => rows.length).toBe(2);
    expect(rows.map((r) => [r.name, r.customer_id])).toEqual([['Lina Haddad', 'k1'], ['Plain Name', 'p1']]);
    expect(rows[1].group_id).toBe(rows[0].group_id);
  });

  test('a rider already on the booking: the Name box searches, and picking an account moves their booking onto it', async ({ page }) => {
    const { m, rows, patches } = await open(page);
    await expect(m.locator('#be-sug')).toHaveCount(0); // the one who booked keeps a plain Name box
    await page.evaluate(`closeBookingEditModal();showBookingEditModal('e2')`);
    const name = m.locator('#be-name'), list = m.locator('#be-sug');
    await expect(list).toBeHidden();
    await name.focus();
    await expect(list).toBeHidden(); // the name it holds is not searched until it is changed
    await name.fill('Lina');
    await expect(list.getByRole('option', { name: /Lina Haddad/ })).toBeInViewport();
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/me-${test.info().project.name}.png` });
    await list.getByRole('option', { name: /Lina Haddad/ }).click();
    await expect(m.locator('#be-phone')).toHaveValue('+966551119999');
    await m.getByRole('button', { name: 'Road', exact: true }).click(); // a repaint keeps the pick
    await expect(name).toHaveValue('Lina Haddad');
    await page.evaluate('saveBookingEdit()');
    await expect.poll(() => patches.length).toBe(2);
    const mine = patches.find((p) => p.url.includes('id=eq.e2'))!.body, g = mine.group_id;
    expect(mine).toMatchObject({ name: 'Lina Haddad', customer_id: 'k1', email: 'lina@example.com', phone: '+966551119999' });
    expect(g).toBeTruthy();
    expect('price' in mine || 'paid' in mine).toBe(false);
    expect(patches.find((p) => p.url.includes('id=in.(e1)'))!.body).toEqual({ group_id: g }); // the party stays together
    expect(rows.length).toBe(0);
  });

  test('a rider already on the booking renamed without a pick: the name as typed, the account untouched', async ({ page }) => {
    const { m, patches } = await open(page);
    await page.evaluate(`closeBookingEditModal();showBookingEditModal('e2')`);
    const name = m.locator('#be-name');
    await name.fill('Lina');
    await m.locator('#be-sug').getByRole('option', { name: /Lina Haddad/ }).click();
    await name.fill('Lina Cousin'); // changed after the pick: the account and its phone go
    await expect(m.locator('#be-phone')).toHaveValue('0550000002');
    await page.evaluate('saveBookingEdit()');
    await expect.poll(() => patches.length).toBe(1);
    expect(patches[0].body.name).toBe('Lina Cousin');
    expect('customer_id' in patches[0].body || 'group_id' in patches[0].body).toBe(false);
  });
});

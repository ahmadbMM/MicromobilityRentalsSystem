import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The Edit payment amount modal must show the FULL total (rental + add-ons), list each add-on
// with steppers, and offer an "add add-ons" button.
test('edit-price modal shows the rental+add-ons total and per-add-on steppers', async ({ page }) => {
  await stubSupabase(page, {
    sessions: [{ id: 's1', day: 'Friday', session_date: '2099-01-09', capacity: 12, status: 'open', created_at: 1, addons: JSON.stringify(['g1','w1']) }],
    inventory: [
      { id: 'g1', name: 'Energy Gel', category: 'EnergyGels', qty: 10, price: 10, low_threshold: 1 },
      { id: 'w1', name: 'Water', category: 'Drinks', qty: 10, price: 5, low_threshold: 1 },
    ],
    queue_entries: [{ id: 'q1', name: 'Sara', session_id: 's1', session_day: 'Friday', session_date: '2099-01-09',
      queue_num: 1, status: 'active', paid: false, price: 30, registered_at: '2099-01-09T10:00:00Z',
      addons: JSON.stringify([{ id: 'g1', qty: 2 }, { id: 'w1', qty: 1 }]) }],
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('showEditPriceModal("q1")');

  const html = await page.evaluate('document.getElementById("edit-price-modal").innerHTML') as string;
  // Total = rental 30 + gel 2×10 + water 1×5 = 55
  expect(html).toContain('SAR 55');
  expect(html).toContain('Energy Gel');
  expect(html).toContain('Water');
  expect(html).toContain('_epAddonStep');   // per-add-on steppers present
  expect(html).toContain('_epOpenAddons');  // add-more button present

  // Removing the single Water via a stepper drops the total to 50 and restocks it.
  await page.evaluate('_epAddonStep("q1","w1",-1)');
  const after = await page.evaluate('document.getElementById("edit-price-modal").innerHTML') as string;
  expect(after).toContain('SAR 50');
  expect(after).not.toContain('Water');
  const wStock = await page.evaluate('(S.inventory.find(i=>i.id==="w1")||{}).qty');
  expect(wStock).toBe(11); // restocked on removal
});

test('the custom amount and discount act on the TOTAL (rental + add-ons)', async ({ page }) => {
  await stubSupabase(page, {
    sessions: [{ id: 's1', day: 'Friday', session_date: '2099-01-09', capacity: 12, status: 'open', created_at: 1 }],
    inventory: [{ id: 'g1', name: 'Gel', category: 'EnergyGels', qty: 10, price: 8, low_threshold: 1 }],
    queue_entries: [{ id: 'q1', name: 'Ahmed', session_id: 's1', session_day: 'Friday', session_date: '2099-01-09',
      queue_num: 1, status: 'active', paid: false, price: 75, registered_at: '2099-01-09T10:00:00Z',
      addons: JSON.stringify([{ id: 'g1', qty: 1 }]) }],
  });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('showEditPriceModal("q1")');

  // Total = 75 + 8 = 83, and the custom field defaults to the TOTAL, not the rental.
  const val = await page.evaluate('document.getElementById("ep-custom").value');
  expect(String(val)).toBe('83');

  // The custom save derives rental = total - add-ons (8), and the discount acts on the total:
  // -10% of 83 = 74.7, minus 8 add-ons = 66.7 saved as the rental.
  const html = await page.evaluate('document.getElementById("edit-price-modal").innerHTML') as string;
  expect(html).toMatch(/data-ep="66\.7"/);   // -10% discount computed off the total
});

// A tap only picks (the owner, 2026-12-30): the new total shows beside the one now, and nothing is written before Save.
test('a tap picks the price and shows the new total; Save alone writes it', async ({ page }) => {
  await stubSupabase(page, {
    sessions: [{ id: 's1', day: 'Friday', session_date: '2099-01-09', capacity: 12, status: 'open', created_at: 1 }],
    inventory: [{ id: 'g1', name: 'Gel', category: 'EnergyGels', qty: 10, price: 8, low_threshold: 1 }],
    queue_entries: [{ id: 'q1', name: 'Ahmed', session_id: 's1', session_day: 'Friday', session_date: '2099-01-09',
      queue_num: 1, status: 'active', paid: false, price: 75, registered_at: '2099-01-09T10:00:00Z',
      addons: JSON.stringify([{ id: 'g1', qty: 1 }]) }],
    'rpc:staff_set_price': { ok: true },
  });
  const sent: unknown[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('/rpc/staff_set_price')) sent.push(r.postDataJSON()); });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('showEditPriceModal("q1")');
  const box = page.locator('#edit-price-modal [role="dialog"]');
  await box.getByRole('button', { name: '-10%' }).click();
  await expect(box.locator('.dk-ep-now')).toContainText('SAR 83');
  await expect(box.locator('#ep-new')).toHaveText('SAR 74.70');
  await expect(box.getByRole('button', { name: '-10%' })).toHaveAttribute('aria-pressed', 'true');
  expect(sent).toHaveLength(0);
  await box.locator('#ep-custom').fill('');
  await expect(box.locator('#ep-new')).toHaveText('—');
  await box.locator('#ep-save').click();
  await expect(box.locator('.field-err')).toBeVisible(); // a blank amount is refused, in words
  expect(sent).toHaveLength(0);
  await box.locator('#ep-custom').fill('58');
  await expect(box.locator('#ep-new')).toHaveText('SAR 58');
  await box.locator('#ep-save').click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ p_booking_id: 'q1', p_price: 50 });
});

// Full review 2026-12-22 (app35-1, app35-3): a cancelled booking gave its add-ons back to stock when it was cancelled, so its
// Edit payment amount shows them with no steppers and a step moves nothing; and a live booking's step is written only on
// the list this device read, so a second desk cannot write its older list over the first desk's line.
test('a cancelled booking\'s add-ons cannot be stepped, and a live step is written on the list the device read', async ({ page }) => {
  const held = JSON.stringify([{ id: 'g1', qty: 2 }]);
  await stubSupabase(page, {
    sessions: [{ id: 's1', day: 'Friday', session_date: '2099-01-09', capacity: 12, status: 'open', created_at: 1, addons: JSON.stringify(['g1']) }],
    inventory: [{ id: 'g1', name: 'Energy Gel', category: 'EnergyGels', qty: 10, price: 10, low_threshold: 1 }],
    queue_entries: [
      { id: 'q1', name: 'Sara', session_id: 's1', session_day: 'Friday', session_date: '2099-01-09', queue_num: 1, status: 'cancelled', paid: false, price: 30, registered_at: '2099-01-09T10:00:00Z', addons: held },
      { id: 'q2', name: 'Huda', session_id: 's1', session_day: 'Friday', session_date: '2099-01-09', queue_num: 2, status: 'waiting', paid: false, price: 30, registered_at: '2099-01-09T10:01:00Z', addons: held },
    ],
  });
  const patches: string[] = [];
  page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/queue_entries')) patches.push(decodeURIComponent(r.url())); });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.queue||[]).length===2');

  await page.evaluate('showEditPriceModal("q1")');
  const gone = await page.evaluate('document.getElementById("edit-price-modal").innerHTML') as string;
  expect(gone).toContain('Energy Gel');
  expect(gone).not.toContain('_epAddonStep');
  expect(gone).not.toContain('_epOpenAddons');
  expect(await page.evaluate('_entryAddonMutate("q1","g1",-1)')).toBe(false);
  expect(await page.evaluate('_entryAddonMutate("q1","g1",1)')).toBe(false);
  expect(await page.evaluate('(S.inventory.find(i=>i.id==="g1")||{}).qty')).toBe(10); // no stock moved either way
  expect(patches).toHaveLength(0);

  expect(await page.evaluate('_entryAddonMutate("q2","g1",1)')).toBe(true);
  expect(patches).toHaveLength(1);
  expect(patches[0]).toContain('id=eq.q2');
  expect(patches[0]).toContain('addons=eq.' + held); // only on the list this device read
  expect(await page.evaluate('entryAddons(_qGet("q2"))[0].qty')).toBe(3);
  expect(await page.evaluate('(S.inventory.find(i=>i.id==="g1")||{}).qty')).toBe(9);
});

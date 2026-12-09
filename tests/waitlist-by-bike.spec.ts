import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
import { answerWlAsk } from './helpers/waitlist';

// The Waitlist by bike (the user, 2026-12-08): "divide it into hybrid mountain road pages, when staff adds a booking to
// waitlist ask him what type of bike do the customer want allow to select one or more selections and if more than one
// selection was chosen put them in all sections in order and make sure all bookings in waitlist show the bike size and
// customer height".

const sessions = [{ id: 's1', day: 'Friday', session_date: '2099-02-10', capacity: 12, status: 'open', created_at: 1 }];
const bikes = [
  { id: 'b1', name: 'R-01', type: 'Road', size: 'M', status: 'available', colors: [] },
  { id: 'b2', name: 'R-02', type: 'Road', size: 'L', status: 'available', colors: [] },
  { id: 'b3', name: 'H-01', type: 'Hybrid', size: 'M', status: 'in-use', colors: [] },
];
const qe = (id: string, n: number, extra: Record<string, unknown> = {}) => ({
  id, name: 'Rider ' + n, phone: '05000000' + n, session_id: 's1', session_day: 'Friday', session_date: '2099-02-10',
  queue_num: n, status: 'waiting', paid: false, price: 30, type_preference: 'Hybrid', registered_at: '2099-02-01T10:00:00Z', ...extra,
});
const row = (id: string, name: string, so: number, extra: Record<string, unknown> = {}) => ({
  id, name, phone: '0511111111', bike_type: 'Road', status: 'waiting', kind: 'managed', sort_order: so, author: null,
  created_at: '2099-02-01T10:00:00Z', resolved_at: null, ...extra,
});

async function open(page: Page, fx: Record<string, unknown>) {
  await stubSupabase(page, { sessions, bikes, queue_entries: [], desk_waitlist: [], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded===true`);
  await page.evaluate(`setStaffTab('waitlist')`);
}
function writes(page: Page, method: string, table: string) {
  const out: Record<string, unknown>[] = [];
  page.on('request', (r) => {
    if (r.method() === method && r.url().includes('/rest/v1/' + table)) {
      const b = r.postDataJSON();
      (Array.isArray(b) ? b : [b]).forEach((x: Record<string, unknown>) => out.push({ ...x, _url: r.url() }));
    }
  });
  return out;
}
const names = (page: Page) => page.locator('#mw-list .rq-mwname').allTextContents();

test('a rider with several choices waits on each of those pages, in the list order', async ({ page }) => {
  await open(page, {
    desk_waitlist: [
      row('w1', 'Ana Road', 1, { bike_types: ['Road'], height: 182 }),
      row('w2', 'Badr Both', 2, { bike_type: 'Hybrid', bike_types: ['Hybrid', 'Road'], height: 168 }),
      row('w3', 'Cyan Mtb', 3, { bike_type: 'Mountain', bike_types: ['Mountain'], height: 150 }),
      row('w4', 'Dina Any', 4, { bike_type: 'Any', height: 175 }),
      row('w5', 'Eli Kid', 5, { bike_type: 'Kids', bike_types: ['Kids'], height: 120 }),
    ],
  });
  const pill = (p: string) => page.locator(`#tab-waitlist .wl-page[data-wl-page="${p}"]`);
  await expect(pill('all')).toContainText('5');
  await expect(pill('Road')).toContainText('3');
  await expect(pill('Hybrid')).toContainText('2');
  await expect(pill('Mountain')).toContainText('2');
  await expect(pill('other')).toContainText('1');
  await pill('Road').click();
  expect(new URL(page.url()).pathname).toBe('/waitlist/road');
  expect(await names(page)).toEqual(['Ana Road', 'Badr Both', 'Dina Any']);
  await pill('Hybrid').click();
  expect(new URL(page.url()).pathname).toBe('/waitlist/hybrid');
  expect(await names(page)).toEqual(['Badr Both', 'Dina Any']);
  await pill('Mountain').click();
  expect(await names(page)).toEqual(['Cyan Mtb', 'Dina Any']);
  await pill('other').click();
  expect(await names(page)).toEqual(['Eli Kid']);
  // Badr's choices are numbered in his order on All
  await pill('all').click();
  const badr = page.locator('#mw-list .rq-mwrow', { hasText: 'Badr Both' });
  await expect(badr.locator('.wl-ch')).toHaveText([/1\s*Hybrid/, /2\s*Road/]);
});

test('every rider shows their height and the size that suits them; one without a height says so', async ({ page }) => {
  await open(page, {
    desk_waitlist: [
      row('w1', 'Tall One', 1, { bike_types: ['Road', 'Hybrid'], height: 182 }),
      row('w2', 'No Height', 2, { bike_types: ['Road'] }),
    ],
  });
  const tall = page.locator('#mw-list .rq-mwrow', { hasText: 'Tall One' });
  await expect(tall.locator('.wl-h')).toContainText('182');
  await expect(tall.locator('.wl-ch[data-ty="Road"] .wl-ch-sz')).toHaveText('L');   // Road 180-189
  await expect(tall.locator('.wl-ch[data-ty="Hybrid"] .wl-ch-sz')).toHaveText('M'); // Hybrid 171-185
  await expect(tall.locator('.rq-avail')).toContainText('2');                        // two Road bikes free...
  await expect(tall.locator('.rq-avail')).toContainText('1 in L');                   // ...one of them his size
  await expect(page.locator('#mw-list .rq-mwrow', { hasText: 'No Height' }).locator('button.wl-h-none')).toBeVisible();
  // the Road page sums up what its riders need against what is free
  await page.locator('#tab-waitlist .wl-page[data-wl-page="Road"]').click();
  await expect(page.locator('#tab-waitlist .wl-sum')).toContainText('2 waiting');
});

test('Move to waitlist asks the bike, takes several in order, and puts the booking on each page', async ({ page }) => {
  await open(page, { queue_entries: [qe('e1', 1, { height: null })] });
  const dw = writes(page, 'POST', 'desk_waitlist');
  const qp = writes(page, 'PATCH', 'queue_entries');
  await page.evaluate(`staffToWaitlist('e1');0`);
  const ask = page.locator('#wl-ask-modal');
  await expect(ask.locator('.wla-ty[data-ty="Hybrid"]')).toHaveClass(/on/);     // the booking's own type comes ticked
  await ask.locator('.wla-ty[data-ty="Mountain"]').click();                      // second choice
  await expect(ask.locator('.wla-ty[data-ty="Mountain"] .wla-n')).toHaveText('2');
  await ask.locator('.wla-ok').click();
  await expect(ask.locator('.wla-err')).toBeVisible();                           // no height: asked for one
  await ask.locator('#wla-h-0').fill('176');
  await expect(ask.locator('.wla-ty[data-ty="Hybrid"] .wla-sz')).toHaveText('M');
  await ask.locator('.wla-ok').click();
  await expect.poll(() => dw.length).toBe(1);
  expect(dw[0]).toMatchObject({ booking_id: 'e1', bike_type: 'Hybrid', bike_types: ['Hybrid', 'Mountain'], height: 176 });
  await expect.poll(() => qp.some((p) => p.status === 'waitlist')).toBe(true);
  await expect.poll(() => qp.some((p) => p.height === 176)).toBe(true);          // the booking keeps the height too
  await page.evaluate(`setStaffTab('waitlist');_wlSetPage('Mountain')`);
  expect(await names(page)).toEqual(['Rider 1']);
});

// Bug hunt 2026-12-09 (app47-1): a reload while the pop-up was open made a new object for the same booking, and the move
// was dropped without a word.
test('a reload while the bike pop-up is open still moves and parks the booking', async ({ page }) => {
  await open(page, { queue_entries: [qe('e1', 1, { height: 176 })] });
  const dw = writes(page, 'POST', 'desk_waitlist');
  const qp = writes(page, 'PATCH', 'queue_entries');
  await page.evaluate(`staffToWaitlist('e1');0`);
  const ask = page.locator('#wl-ask-modal');
  await expect(ask.locator('.wla-ty[data-ty="Hybrid"]')).toHaveClass(/on/);
  await page.evaluate(`S.queue=S.queue.map(x=>({...x}));0`); // what a sync does: every row rebuilt, nothing changed
  await ask.locator('.wla-ok').click();
  await expect.poll(() => qp.some((p) => p.status === 'waitlist')).toBe(true);
  await expect.poll(() => dw.length).toBe(1);
  expect(dw[0]).toMatchObject({ booking_id: 'e1', bike_type: 'Hybrid' });
});

test('closing the pop-up moves and parks nobody', async ({ page }) => {
  await open(page, { queue_entries: [qe('e1', 1)] });
  const dw = writes(page, 'POST', 'desk_waitlist');
  const qp = writes(page, 'PATCH', 'queue_entries');
  await page.evaluate(`staffToWaitlist('e1');0`);
  await page.locator('#wl-ask-modal .modal-footer .btn-secondary').click();
  await page.waitForTimeout(300);
  expect(dw).toHaveLength(0);
  expect(qp).toHaveLength(0);
  expect(await page.evaluate(`_qGet('e1').status`)).toBe('waiting');
});

test('a walk-up handed a bike from the Road page is booked on Road, their second choice, with their height', async ({ page }) => {
  await open(page, { desk_waitlist: [row('w1', 'Two Choices', 1, { bike_type: 'Hybrid', bike_types: ['Hybrid', 'Road'], height: 183 })] });
  const ins = writes(page, 'POST', 'queue_entries');
  await page.evaluate(`_wlSetPage('Road');S._mwSess='s1';window.showCheckinModal=()=>{};giveDeskBike('w1');0`);
  await expect.poll(() => ins.length).toBe(1);
  expect(ins[0]).toMatchObject({ type_preference: 'Road', height: 183, size: 'L' });
});

test('Change on a row asks again and writes the new order', async ({ page }) => {
  await open(page, { desk_waitlist: [row('w1', 'Walk Up', 1, { bike_types: ['Road'], height: 170 })] });
  const dp = writes(page, 'PATCH', 'desk_waitlist');
  await page.locator('#mw-list .wl-chg').first().click();
  await answerWlAsk(page, ['Mountain', 'Hybrid'], '190');
  await expect.poll(() => dp.length).toBe(1);
  expect(dp[0]).toMatchObject({ bike_type: 'Mountain', bike_types: ['Mountain', 'Hybrid'], height: 190 });
});

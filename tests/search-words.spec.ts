import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The staff search boxes read what is typed as words (the user, 2026-12-11: "when i search for example for amer hayan
// tulimat and i type amer tulimat show him consider the middle name the last name and the opposite and vice versa").
// Every word must be found, in any order and in any field: a middle name may be left out, a name may be spelt another
// way or with a slip, and Arabic finds Latin and the other way round. One matcher (_sxHit) answers every box.

const S1 = '2099-03-03';
const sessions = [{ id: S1, session_date: S1, day: 'Tuesday', status: 'open', capacity: 20, created_at: 1 }];
const row = (id: string, qn: number, name: string, extra: Record<string, unknown> = {}) => ({
  id, session_id: S1, session_day: 'Tuesday', session_date: S1, queue_num: qn, name,
  phone: '0561000' + String(qn).padStart(3, '0'), type_preference: 'Road', status: 'waiting',
  paid: true, price: 75, size: 'M', registered_at: '2099-01-01T10:00:00Z', ...extra,
});
const queue_entries = [
  row('r1', 11, 'Amer Hayan Tulimat', { email: 'amer.t@example.com' }),
  row('r2', 12, 'Omar Khan'),
  row('r3', 13, 'Mohammed Al-Ghamdi'),
  row('r4', 14, 'عامر حيان تليمات'),
  row('r5', 15, 'Abdul Rahman Saleh'),
  row('r6', 16, 'Yousef Khalid'),
  row('r7', 17, 'Samer Ali'),
];
const customers = [
  { id: 'c1', name: 'Amer Hayan Tulimat', phone: '0555123456', email: 'amer.t@example.com' },
  { id: 'c2', name: 'Omar Khan', phone: '0555000001', email: 'omar@example.com' },
  { id: 'c3', name: 'Mohammed Al-Ghamdi', phone: '0555000002', email: 'mg@example.com' },
  { id: 'c4', name: 'Samer Tulimat Amer', phone: '0555000003', email: 's@example.com' },
  { id: 'c5', name: 'Amer Tulimat', phone: '0555000004', email: 'at@example.com' },
  { id: 'c6', name: 'Ali Hassan', phone: '0555000005', email: 'ali@example.com' },
];

async function boot(page: Page) {
  await stubSupabase(page, { sessions, queue_entries, bikes: [], customers });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`getQueue().length>0&&(S.customers||[]).length>0`);
  await page.evaluate(`setStaffTab('queue');S.queueView='bookings';renderStaffQueue()`);
}
const bookings = (page: Page, q: string) => page.evaluate(`getQueue().filter(e=>_searchHit(e,${JSON.stringify(q)})).map(e=>e.queueNum).sort().join(',')`);
const accounts = (page: Page, q: string) => page.evaluate(`S.customers.filter(c=>_dkXAcctHit(c,${JSON.stringify(q)})).map(c=>c.id).sort().join(',')`);

test('a booking is found by its words in any order, with the middle name left out', async ({ page }) => {
  await boot(page);
  for (const q of ['amer tulimat', 'tulimat amer', 'hayan amer', 'Amer  Hayan  Tulimat', 'tul am', ' AMER TULIMAT ']) {
    expect(await bookings(page, q), q).toContain('11');
    expect(await bookings(page, q), q).not.toContain('12');
  }
  expect(await bookings(page, 'amer khan')).toBe(''); // every word must be there
  expect(await bookings(page, 'amer')).not.toContain('12'); // Omar is not Amer
});

test('another spelling, a slip of the hand and a missing space still find the name', async ({ page }) => {
  await boot(page);
  expect(await bookings(page, 'ameer tolimat')).toContain('11');
  expect(await bookings(page, 'amer tulimta')).toContain('11');
  expect(await bookings(page, 'muhammad alghamdi')).toBe('13');
  expect(await bookings(page, 'mohamed ghamdi')).toBe('13');
  expect(await bookings(page, 'abdulrahman')).toBe('15');
  expect(await bookings(page, 'yusuf khaled')).toBe('16');
});

test('Arabic finds the Latin name and Latin the Arabic one', async ({ page }) => {
  await boot(page);
  expect(await bookings(page, 'عامر تليمات')).toBe('11,14');
  expect(await bookings(page, 'tulimat amer')).toBe('11,14');
  expect(await bookings(page, 'الغامدي')).toBe('13');
});

test('words may sit in different fields, and a number is never guessed', async ({ page }) => {
  await boot(page);
  expect(await bookings(page, 'amer 11')).toBe('11'); // the name and the booking number
  expect(await bookings(page, 'tulimat example.com')).toBe('11'); // the name and the email
  expect(await bookings(page, '11')).toBe('11');
  expect(await bookings(page, '0561000012')).toBe('12');
  expect(await accounts(page, 'amer 0555123456')).toBe('c1');
  expect(await accounts(page, 'tulimat amer')).toBe('c1,c4,c5');
  expect(await accounts(page, '0555123457')).toBe(''); // one digit off is another number
  expect(await accounts(page, 'علي')).toBe('c6');
  expect(await accounts(page, 'zzzz')).toBe('');
});

test('a box that offers a few accounts puts the nearest name first', async ({ page }) => {
  await boot(page);
  const top = (q: string) => page.evaluate(`_sxTop(S.customers.filter(c=>_dkXAcctHit(c,${JSON.stringify(q)})),${JSON.stringify(q)},8).map(c=>c.id).join(',')`);
  expect(await top('amer tulimat')).toBe('c5,c1,c4'); // the name itself, then the one it starts, then the words anywhere
  expect((await page.evaluate(`_custPool('amer tulimat',8).map(c=>c.id).join(',')`))).toBe('c5,c1,c4');
});

test('the Bookings box filters the rows the same way', async ({ page }) => {
  await boot(page);
  const open = page.locator('[data-srch="q"] .srch-btn');
  if (await open.isVisible()) await open.click(); // on a phone the search is a button until tapped
  await page.locator('#sf-search-input').fill('tulimat amer');
  await expect.poll(async () => {
    const html = await page.evaluate(`document.getElementById('tab-queue').innerText`) as string;
    return html.includes('Amer Hayan Tulimat') && !html.includes('Omar Khan') && !html.includes('Samer Ali');
  }, { timeout: 4000 }).toBe(true);
});

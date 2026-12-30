import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// Nobody under five, nobody over a hundred, and no birth date in the future. The birth date is three typed boxes
// (2026-12-30; they were three lists whose years stopped five years back): what is wrong is said under them on leaving
// them. Every save checks again, which also catches a date stored before the rule.

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const [Y, M, D] = today().split('-').map(Number);
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const FIVE = iso(Y - 5, M, D);    // five today: the youngest allowed
const FOUR = iso(Y - 4, M, D);    // four today: refused
const YOUNG = 'Riders must be at least 5 years old. Check the birth date.';
const FUTURE = "A birth date can't be in the future.";
const REAL = 'Check the birth date: day, month and year.';
async function type(page: Page, d: number | string, m: number | string, y: number | string) {
  await page.fill('#acc-birth-d', String(d)); await page.fill('#acc-birth-m', String(m)); await page.fill('#acc-birth-y', String(y));
  await page.locator('#acc-birth-y').blur();
}

async function account(page: Page, birth_date: string | null = null) {
  const saves: Record<string, unknown>[] = [];
  // The account as the server holds it: Account reads it before painting and before saving.
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [],
    'rpc:customer_profile': [{ id: 'c1', name: 'Lina Haddad', email: 'spec@example.com', phone: '0500000001', birth_date }] });
  await page.route(/\/rest\/v1\/rpc\/customer_update_profile/, async r => {
    saves.push(r.request().postDataJSON());
    await r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: 'true' });
  });
  await loginCustomer(page, { id: 'c1', name: 'Lina Haddad', session_token: 'tok', birth_date });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setCustTab('account','personal')`); // the birth date is on Personal details (2026-11-10)
  await expect(page.locator('#acc-birth-y')).toBeVisible();
  return saves;
}

test('three typed boxes: five today is taken; a day younger, the future, over a hundred and no date at all are said on leaving them', async ({ page }) => {
  await account(page);
  // the number pad, the phone's own birthday, and each box under its label
  expect(await page.evaluate(`['d','m','y'].map(k=>{const e=document.getElementById('acc-birth-'+k);return [e.tagName,e.inputMode,e.autocomplete,e.maxLength,e.closest('label').querySelector('span').textContent].join()})`))
    .toEqual(['INPUT,numeric,bday-day,2,Day', 'INPUT,numeric,bday-month,2,Month', 'INPUT,numeric,bday-year,4,Year']);
  await type(page, D, M, Y - 5);
  await expect(page.locator('#acc-birth')).toHaveValue(FIVE);
  await expect(page.locator('#acc-birth-d-err')).toHaveCount(0);
  const next = new Date(Date.UTC(Y - 5, M - 1, D + 1));           // a day younger than five
  await type(page, next.getUTCDate(), next.getUTCMonth() + 1, next.getUTCFullYear());
  await expect(page.locator('#acc-birth-d-err')).toHaveText(YOUNG);
  await type(page, 1, 1, Y + 1);
  await expect(page.locator('#acc-birth-d-err')).toHaveText(FUTURE);
  await type(page, 31, 2, 1990);                                  // no such day
  await expect(page.locator('#acc-birth-d-err')).toHaveText(REAL);
  await expect(page.locator('#acc-birth')).toHaveValue('31/2/1990'); // kept as typed: no save takes it
  await type(page, 3, 7, Y - 101);                                // over a hundred
  await expect(page.locator('#acc-birth-d-err')).toHaveText(REAL);
  await type(page, 3, 7, 90);                                     // a year of two digits
  await expect(page.locator('#acc-birth-d-err')).toHaveText(REAL);
  await page.fill('#acc-birth-y', '1990');                        // typing takes the message away
  await expect(page.locator('#acc-birth-d-err')).toHaveCount(0);
  await expect(page.locator('#acc-birth')).toHaveValue('1990-07-03');
  await type(page, '٣', '٧', '١٩٩٠');                             // Arabic digits are read
  expect(await page.evaluate(`['d','m','y'].map(k=>document.getElementById('acc-birth-'+k).value).join('.')`)).toBe('3.7.1990');
  await expect(page.locator('#acc-birth')).toHaveValue('1990-07-03');
  await type(page, '', '', '');                                   // emptied: no date, and nothing to say
  await expect(page.locator('#acc-birth')).toHaveValue('');
  await expect(page.locator('#acc-birth-d-err')).toHaveCount(0);
});

// An iPhone on iOS 17.2 laid en-CA dates out as 10/27/2026: today read wrong, the year list came
// out empty and every date comparison went astray (2026-10-27). The app now counts Riyadh's day
// itself; this fakes that phone's layout for en-CA and sv-SE.
test('a phone that lays out en-CA dates as 10/27/2026 still gets the years, today and the save', async ({ page }) => {
  await page.addInitScript(() => {
    const us = (l?: string | string[]) => (l === 'en-CA' || l === 'sv-SE' ? 'en-US' : l);
    const Real = Intl.DateTimeFormat;
    const Fake = function (l?: string | string[], o?: Intl.DateTimeFormatOptions) { return new Real(us(l), o); };
    Object.assign(Fake, { supportedLocalesOf: Real.supportedLocalesOf, prototype: Real.prototype });
    Intl.DateTimeFormat = Fake as unknown as typeof Intl.DateTimeFormat;
    const day = Date.prototype.toLocaleDateString, full = Date.prototype.toLocaleString;
    Date.prototype.toLocaleDateString = function (this: Date, l?: string | string[], o?: Intl.DateTimeFormatOptions) { return day.call(this, us(l), o); };
    Date.prototype.toLocaleString = function (this: Date, l?: string | string[], o?: Intl.DateTimeFormatOptions) { return full.call(this, us(l), o); };
  });
  const saves = await account(page);
  expect(await page.evaluate(`new Date(2026,9,27,12).toLocaleDateString('en-CA')`)).toBe('10/27/2026');
  expect(await page.evaluate('todayStr()')).toBe(today());
  expect(await page.evaluate(`fmtDate(new Date('2026-10-27T21:30:00Z'))`)).toBe('2026-10-28');
  await type(page, D, M, Y - 5);
  await expect(page.locator('#acc-birth')).toHaveValue(FIVE);
  await expect(page.locator('#acc-birth-d-err')).toHaveCount(0);
  await page.evaluate(`_accPgSave('personal')`);
  await expect.poll(() => saves.length).toBe(1);
  expect(saves[0].p_birth_date).toBe(FIVE);
});

test('a half-typed date is never saved, nor taken for an empty one', async ({ page }) => {
  const saves = await account(page, '1990-07-03');
  await expect(page.locator('#acc-birth-d')).toHaveValue('3');
  await expect(page.locator('#acc-birth-m')).toHaveValue('7');
  await page.fill('#acc-birth-y', '19');
  await page.evaluate(`_accPgSave('personal')`);
  await expect(page.locator('#acc-err-personal')).toHaveText(REAL);
  expect(saves).toHaveLength(0);
});

test('Account refuses a rider of four or a future date, and saves one of five', async ({ page }) => {
  const saves = await account(page);
  await page.evaluate(`document.getElementById('acc-birth').value='${FOUR}';_accPgSave('personal')`);
  await expect(page.locator('#acc-err-personal')).toHaveText(YOUNG);
  await page.evaluate(`document.getElementById('acc-birth').value='${iso(Y + 1, 1, 1)}';_accPgSave('personal')`);
  await expect(page.locator('#acc-err-personal')).toHaveText(FUTURE);
  expect(saves).toHaveLength(0);
  await page.evaluate(`document.getElementById('acc-birth').value='${FIVE}';_accPgSave('personal')`);
  await expect.poll(() => saves.length).toBe(1);
  expect(saves[0].p_birth_date).toBe(FIVE);
});

test('a date stored before the rule shows as it is and has to be fixed before the next save', async ({ page }) => {
  const saves = await account(page, '2099-01-01');
  await expect(page.locator('#acc-birth-y')).toHaveValue('2099');
  await page.evaluate(`_accPgSave('personal')`);
  await expect(page.locator('#acc-err-personal')).toHaveText(FUTURE);
  expect(saves).toHaveLength(0);
});

test('the staff account editor holds to the same rule', async ({ page }) => {
  const writes: string[] = [];
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], tags: [], customer_tags: [], customers: [
    { id: 'c1', name: 'Lina Haddad', email: 'lina.haddad@gmail.com', phone: '+966551876215', gender: 'female', height: 165, created_at: '2026-06-10T09:00:00Z' },
  ] });
  await unlockStaff(page);
  page.on('request', r => { if (/rest\/v1\/customers/.test(r.url()) && r.method() === 'PATCH') writes.push(r.url()); });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length===1');
  await page.evaluate(`showEditCustomerModal('c1')`);
  await page.evaluate(`document.getElementById('cf-birth').value='${FOUR}';saveCustForm()`);
  await expect(page.locator('.toast')).toContainText(YOUNG);
  expect(writes).toHaveLength(0);
  await page.evaluate(`document.getElementById('cf-birth').value='${FIVE}';saveCustForm()`);
  await expect.poll(() => writes.length).toBe(1);
});

test('the rule itself: five today passes, a day younger does not, the future never does, nor what is not a date', async ({ page }) => {
  await account(page);
  const dayAfter = new Date(Date.UTC(Y - 5, M - 1, D + 1)).toISOString().slice(0, 10);
  expect(await page.evaluate(`[_dobErr(''),_dobErr('${FIVE}'),_dobErr('${dayAfter}'),_dobErr('${FOUR}'),_dobErr('2099-01-01'),_dobErr('1990-05-05')]`))
    .toEqual(['', '', YOUNG, YOUNG, FUTURE, '']);
  expect(await page.evaluate(`[_dobErr('31/2/1990'),_dobErr('3/7/'),_dobErr('1990-7-3')]`)).toEqual([REAL, REAL, REAL]);
});

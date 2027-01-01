import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// Account > Print a week of birthdays (the user, 31 Dec 2026): one customer account prints a week of Community birthdays as
// the admins do. The database says who may (customer_birthday_week, 20261231200000); every other account sees nothing of it.
// Its sheet holds the day, the full name, the Instagram account and the cake: no mobile number, WhatsApp or email (the user,
// 1 Jan 2027; 20270101130000 sends none).

const PIC = 'https://qpffkzmsfyilicwcsszz.supabase.co/storage/v1/object/public/photos/p/cake1.png';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const rows = [
  { date: '2026-12-28', name: 'Sami Haddad', instagram: 'sami.rides', cake: 'pic', pic: PIC },
  { date: '2027-01-01', name: 'Lina Omar', instagram: null, cake: 'name', pic: null },
  { date: '2027-01-02', name: 'Omar Saleh', instagram: null, cake: null, pic: null },
];
const allowed = { ok: true, on: true, rows };
// what a database before 20270101130000 still sends: the page shows none of it
const old = { ok: true, on: true, rows: rows.map((r, i) => ({ ...r, phone: '+96655111222' + i, whatsapp: i ? null : '+966557778888', email: `m${i}@example.com` })) };

async function boot(page: Page, fx: Record<string, unknown> = {}, path = '/') {
  await page.clock.setFixedTime(new Date('2026-12-31T12:00:00Z'));
  await stubSupabase(page, { sessions: [], queue_entries: [], 'rpc:customer_cake': [{ choice: 'name', pic: null, asked: false }], ...fx });
  await page.route(PIC, (r) => r.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PNG }));
  await loginCustomer(page);
  await page.goto(path);
  await waitForSb(page);
}
const asked = (page: Page) => {
  const calls: { p_id?: string; p_token?: string; p_sat?: string }[] = [];
  page.on('request', (r) => { if (r.url().endsWith('/rpc/customer_birthday_week')) calls.push(JSON.parse(r.postData() || '{}')); });
  return calls;
};
const row = (page: Page) => page.locator('#acc-r-bdweek');
const info = (page: Page) => page.locator('#bd-wk-info');

test.describe('@customer:account print a week of birthdays', () => {
  test('an allowed account picks a Saturday and prints the week with names, Instagram accounts and pictures, and no other contact', async ({ page, context }) => {
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
    const calls = asked(page);
    await boot(page, { 'rpc:customer_birthday_week': old });
    await page.evaluate(`setCustTab('account')`);
    await expect(row(page)).toBeVisible();
    await expect(row(page)).toContainText('Print a week of birthdays');
    expect(calls).toHaveLength(1); expect(calls[0]!.p_sat).toBeUndefined();               // the menu asks only whether it may
    await row(page).click();
    expect(new URL(page.url()).pathname).toBe('/account/bdweek');
    const sel = page.locator('#bd-wk-sat');
    await expect(sel).toHaveValue('2027-01-02');                                            // the coming Saturday
    await expect(page.locator('#bd-wk-inc, #bd-wk-ph, #bd-wk-em, #bd-wk-ig')).toHaveCount(0); // no contacts to tick
    expect(await sel.locator('option').evaluateAll((o) => o.map((x) => new Date((x as HTMLOptionElement).value + 'T00:00:00Z').getUTCDay()))).toEqual(Array(21).fill(6));
    await expect(info(page).locator('.bd-ck-li')).toHaveCount(3);
    await expect(info(page).locator('img.bd-ck-th')).toHaveAttribute('src', PIC);
    await sel.selectOption('2027-01-09');
    await expect.poll(() => calls.at(-1)!.p_sat).toBe('2027-01-09');
    await sel.selectOption('2027-01-02');
    await expect(info(page).locator('.bd-ck-li')).toHaveCount(3);

    // the sheet is a frame the page prints from, in the reports' own look; each frame's print is counted here
    await context.addInitScript(() => { window.print = () => { const w = window.top as unknown as { __n?: number }; w.__n = (w.__n || 0) + 1; }; });
    await page.locator('#bd-wk-go').click();
    const sheet = page.frameLocator('.bwk-fr');
    await expect(sheet.locator('thead th')).toHaveText(['Day', 'Name', 'Instagram', 'Birthday cake']);
    const body = sheet.locator('tbody tr');
    await expect(body).toHaveCount(3);
    await expect(body.nth(0)).toContainText('Sami Haddad');
    await expect(body.nth(0)).toContainText('@sami.rides');
    await expect(body.nth(0).locator('img.bd-ck-img')).toHaveAttribute('src', PIC);
    await expect(body.nth(1).locator('.bd-ck-name')).toHaveText('Lina Omar');
    expect(await sheet.locator('a.rx-lk').evaluateAll((a) => a.map((x) => (x as HTMLAnchorElement).href.replace(/\/$/, '')))).toEqual(
      ['https://www.instagram.com/sami.rides']);
    expect(await sheet.locator('body').innerHTML()).not.toMatch(/wa\.me|mailto:|WhatsApp|5511122|5577788|example\.com/);
    await expect.poll(() => page.evaluate(`window.__n||0`)).toBe(1);
    expect(await page.evaluate(`(()=>{const d=document.querySelector('.bwk-fr').contentDocument;return [d.body.style.getPropertyValue('--rp-mw'),[...d.querySelectorAll('link')].every(l=>!!l.sheet),d.querySelector('.rx-logo').naturalWidth>0,d.querySelector('.bd-ck-img').naturalWidth>0]})()`)).toEqual(['720px', true, true, true]);
    // what staff ticked on this device does not reach this sheet, and a second print replaces the first
    await page.evaluate(`S._bdWkInc={ph:true,em:true,ig:false}`);
    await page.locator('#bd-wk-go').click();
    await expect(page.locator('.bwk-fr')).toHaveCount(1);
    await expect(sheet.locator('thead th')).toHaveText(['Day', 'Name', 'Instagram', 'Birthday cake']);
    expect(await page.evaluate(`S._bwk.W.rows.every(r=>Object.keys(r.c).sort().join()==='id,name,socials')`)).toBe(true);
    expect(errors).toEqual([]);
  });

  test('the week comes as one PDF with the Instagram accounts and no number, and each person as a file', async ({ page }) => {
    await boot(page, { 'rpc:customer_birthday_week': old }, '/account/bdweek');
    await expect(info(page).locator('.bd-ck-li')).toHaveCount(3);                           // its own address opens it too
    let dl = page.waitForEvent('download');
    await page.locator('.bd-ck-all button', { hasText: 'PDF' }).click();
    const f = await dl; expect(f.suggestedFilename()).toBe('birthday-cake-2027-01-02-all.pdf');
    const pdf = readFileSync((await f.path())!).toString('latin1');
    expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(2);
    expect([...pdf.matchAll(/\/URI \(([^)]*)\)/g)].map((m) => m[1])).toEqual(['https://www.instagram.com/sami.rides']);
    dl = page.waitForEvent('download');
    await info(page).locator('.bd-ck-li').nth(1).locator('button', { hasText: 'JPEG' }).click();
    expect((await dl).suggestedFilename()).toBe('birthday-cake-2027-01-02-Lina-Omar.jpg');
  });

  for (const [what, answer] of [
    ['an account the database does not allow', { ok: true, on: false }],
    ['a database without the function', { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.customer_birthday_week in the schema cache' } }],
  ] as const) test(`${what} sees no row, and the address leads to the menu`, async ({ page }) => {
    await boot(page, { 'rpc:customer_birthday_week': answer });
    await page.evaluate(`setCustTab('account')`);
    await expect(page.locator('#acc-r-cake')).toBeVisible();
    await expect(row(page)).toBeHidden();
    await page.evaluate(`setCustTab('account','bdweek')`);
    await expect.poll(() => page.evaluate(`_accPage()`)).toBeNull();
    await expect(page.locator('#bd-wk-sat')).toHaveCount(0);
  });

  test('a week that did not come says so, and Try again reads it', async ({ page }) => {
    await boot(page, { 'rpc:customer_birthday_week': { ok: true, on: true } });
    await page.evaluate(`setCustTab('account','bdweek')`);
    await expect(info(page).locator('[role="alert"]')).toBeVisible();
    await expect(page.locator('#bd-wk-go')).toBeDisabled();
    await page.route('**/rpc/customer_birthday_week', (r) => r.fulfill({ json: allowed }));
    await info(page).locator('button').click();
    await expect(info(page).locator('.bd-ck-li')).toHaveCount(3);
  });

  test('signing out drops the week from the page', async ({ page }) => {
    await boot(page, { 'rpc:customer_birthday_week': allowed }, '/account/bdweek');
    await expect(info(page).locator('.bd-ck-li')).toHaveCount(3);
    await page.evaluate(`doLogout(true)`);
    await expect.poll(() => page.evaluate(`[S._bwk,S._bdCk].map(x=>x==null)`)).toEqual([true, true]);
  });

  test('the migration: closed table, token and permission checked before any row is read, no id, names nobody', () => {
    const sql = readFileSync('supabase/migrations/20261231200000_birthday_week_access.sql', 'utf8');
    expect(sql).toContain('revoke all on public.birthday_week_access from public, anon, authenticated');
    const fn = sql.slice(sql.indexOf('create or replace function'));
    expect(fn.indexOf('_cust_token_ok(p_id, p_token)')).toBeLessThan(fn.indexOf('from birthday_week_access'));
    expect(fn.indexOf('from birthday_week_access')).toBeLessThan(fn.indexOf('jsonb_agg'));
    expect(fn).not.toMatch(/jsonb_build_object\([^;]*'id'/);
    expect(sql).not.toMatch(/insert into (public\.)?birthday_week_access|\d{9,}'\s*\)\s*on conflict.*birthday/);
  });

  test('the later migration: the same checks in the same order, and no mobile number, WhatsApp or email in a row or in the record', () => {
    const sql = readFileSync('supabase/migrations/20270101130000_birthday_week_no_contacts.sql', 'utf8');
    const fn = sql.slice(sql.indexOf('create or replace function'));
    expect(fn).toContain('security definer'); expect(fn).toContain("set search_path to 'public', 'extensions'");
    expect(fn.indexOf('_cust_token_ok(p_id, p_token)')).toBeLessThan(fn.indexOf('from birthday_week_access'));
    expect(fn.indexOf('from birthday_week_access')).toBeLessThan(fn.indexOf('jsonb_agg'));
    expect(fn).not.toMatch(/'(phone|whatsapp|email)'|c\.(phone|whatsapp|email)/);
    expect(fn).not.toMatch(/jsonb_build_object\([^;]*'id'/);
    expect(fn.match(/customer_tags_held ct/g)).toHaveLength(2);
    expect(fn).toContain("array['birth_date']");
  });
});

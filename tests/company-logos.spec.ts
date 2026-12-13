import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Company logos (the user, 2026-12-13: "in the pif tag when a company name is chosen make sure to extract all pif
// companies logos and save them to add them besides the tag ... do the same thing to banker tag"): a listed company or
// bank shows as its own logo (assets/co/) beside the PIF or Banker mark, inside the tag's chip and in the tag's pop-up; a
// name typed under Other stays words. All Supabase traffic is stubbed.

const LIVE = '2099-03-01';
const sessions = [{ id: LIVE, day: 'Sunday', session_date: LIVE, status: 'open', capacity: 20, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":20}' }];
const tag = (id: string, slug: string, name: string, color: string, description: string | null) => ({ id, slug, name, color, description, locked: true, auto_grant: false });
const tags = [
  tag('tag_saturday', 'saturday', 'Community', '#0c7a3d', 'Marks Saturday Social Ride regulars.'),
  tag('tag_pif', 'pif', 'PIF & subsidiaries', '#8c6a2c', 'Works at PIF.'),
  tag('tag_banker', 'banker', 'Banker', '#14532d', 'Works in banking or finance.'),
];
const cust = (id: string, name: string) => ({ id, name, email: id + '@example.test', phone: '05000000' + id.slice(1).padStart(2, '0'), height: 170, created_at: '2026-01-01T00:00:00Z' });
const customers = [cust('c1', 'Bilal Bank'), cust('c2', 'Tala Typed'), cust('c3', 'Nada Nobank'), cust('c4', 'Nora Nobody'), cust('c5', 'Pia Pif')];
const ct = (customer_id: string, tag_id: string, note: string | null) => ({ customer_id, tag_id, added_by: 'staff', added_at: 1, note });
const customer_tags = [ct('c1', 'tag_banker', 'Al Rajhi Bank'), ct('c2', 'tag_banker', 'Emirates NBD'), ct('c3', 'tag_banker', null), ct('c5', 'tag_pif', 'NEOM')];
const row = (n: number, cid: string, name: string) => ({
  id: 'q' + n, session_id: LIVE, session_day: 'Sunday', session_date: LIVE, queue_num: n, name, customer_id: cid, phone: '', email: '',
  type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 75, registered_at: '2026-11-26T10:00:00Z',
});
const queue_entries = customers.map((c, i) => row(i + 1, c.id, c.name));

async function boot(page: Page, width = 1440) {
  await page.setViewportSize({ width, height: 1000 });
  await stubSupabase(page, { sessions, queue_entries, bikes: [], tags, customers, customer_tags, staff_options: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>0&&(S.customerTags||[]).length>0');
}
const accounts = (page: Page) => page.evaluate(`setStaffTab('customers');S.communityTab='accounts';renderCustomers()`);
const nameRow = (page: Page, name: string) => page.locator('#am-cust-rows .am-cust', { has: page.locator('.am-cust-name', { hasText: name }) });
const loaded = (img: ReturnType<Page['locator']>) => img.evaluate(async (el: HTMLImageElement) => { await el.decode().catch(() => {}); return el.naturalWidth; });

test.describe('@staff:tags Company logos on the PIF and Banker tags', () => {
  test('every listed company but PIF has a logo file, and each one loads', async ({ page }) => {
    await boot(page);
    const r = await page.evaluate(`(async () => {
      const listed = [...PIF_COS, ...BANK_COS].filter((c) => c !== 'PIF');
      const missing = listed.filter((c) => !_coLogoSrc(c));
      const stray = Object.keys(CO_LOGOS).filter((c) => !listed.includes(c));
      const bad = [];
      for (const c of listed) { const res = await fetch(_coLogoSrc(c)); if (!res.ok || !(res.headers.get('content-type') || '').includes('png')) bad.push(c); }
      return { missing, stray, bad, pif: _coLogoSrc('PIF'), typed: _coLogo('Emirates NBD'), lower: _coLogoSrc(' neom ') };
    })()`);
    expect(r).toEqual({ missing: [], stray: [], bad: [], pif: '', typed: '', lower: expect.stringMatching(/\/assets\/co\/neom\.png$/) });
  });

  test('Accounts: the logo beside the mark after the name and inside the chip; a typed bank stays words', async ({ page }) => {
    await boot(page);
    await accounts(page);
    const bilal = nameRow(page, 'Bilal Bank');
    const after = bilal.locator('.am-c-nm .bnk-mk + .colg-mk');
    await expect(after).toHaveCount(1);
    await expect(after).toHaveAttribute('title', 'Al Rajhi Bank');
    await expect(after.locator('img')).toHaveAttribute('src', /\/assets\/co\/alrajhi\.png$/);
    expect(await loaded(after.locator('img'))).toBeGreaterThan(0);
    const chip = bilal.locator('.am-chip.tag-brand', { has: page.locator('.tag-svg-bnk') });
    await expect(chip.locator('.colg-mk img')).toHaveAttribute('src', /alrajhi\.png$/);
    await expect(chip).toHaveAttribute('title', 'Banker · Al Rajhi Bank');
    await expect(chip).not.toContainText('Al Rajhi Bank');
    const pia = nameRow(page, 'Pia Pif');
    await expect(pia.locator('.am-c-nm .pif-mk + .colg-mk img')).toHaveAttribute('src', /neom\.png$/);
    await expect(pia.locator('.am-chip.tag-brand .colg-mk img')).toHaveAttribute('src', /neom\.png$/);
    const tala = nameRow(page, 'Tala Typed');
    await expect(tala.locator('.colg-mk')).toHaveCount(0);
    await expect(tala.locator('.am-chip.tag-brand', { has: page.locator('.tag-svg-bnk') })).toContainText('Emirates NBD');
    await expect(nameRow(page, 'Nada Nobank').locator('.colg-mk')).toHaveCount(0);
  });

  test('the tag pop-up shows the logo before the company name', async ({ page }) => {
    await boot(page);
    await accounts(page);
    await nameRow(page, 'Bilal Bank').locator('.am-c-nm .bnk-mk').click();
    const cov = page.locator('#confirm-modal .tag-info .tag-info-cov');
    await expect(cov).toContainText('Al Rajhi Bank');
    await expect(cov.locator('.colg-mk img')).toHaveAttribute('src', /alrajhi\.png$/);
  });
});

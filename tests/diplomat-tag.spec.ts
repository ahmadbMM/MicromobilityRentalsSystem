import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The Diplomat tag (the user, 2026-12-07: "add a new diplomat tag"): the word Diplomat on diplomatic navy
// #1e3a6e (2026-12-31: "change the diplomat to be a text instead of a shape"), for a diplomat or anyone on an embassy's or a consulate's staff. Shown where the Doctor and PIF tags show
// (the mark after the name on bookings and beside the account's name, the band, filters, report counts, off the
// printed sheets). It carries no company. All Supabase traffic is stubbed.

const LIVE = '2099-03-01';
const NAVY = 'rgb(30, 58, 110)';
const sessions = [{ id: LIVE, day: 'Sunday', session_date: LIVE, status: 'open', capacity: 20, created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":20}' }];
const tag = (id: string, slug: string, name: string, color: string, description: string | null) => ({ id, slug, name, color, description, locked: true, auto_grant: false });
const tags = [
  tag('tag_saturday', 'saturday', 'Community', '#0c7a3d', 'Marks Saturday Social Ride regulars.'),
  tag('tag_diplomat', 'diplomat', 'Diplomat', '#1e3a6e', 'A diplomat, or on the staff of an embassy or a consulate.'),
];
const cust = (id: string, name: string) => ({ id, name, email: id + '@example.test', phone: '05000000' + id.slice(1).padStart(2, '0'), height: 170, created_at: '2026-01-01T00:00:00Z' });
const customers = [cust('c1', 'Dana Diplomat'), cust('c2', 'Nora Nobody')];
const customer_tags = [{ customer_id: 'c1', tag_id: 'tag_diplomat', added_by: 'staff', added_at: 1, note: null }];
const row = (n: number, cid: string, name: string) => ({
  id: 'q' + n, session_id: LIVE, session_day: 'Sunday', session_date: LIVE, queue_num: n, name, customer_id: cid, phone: '', email: '',
  type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 75, registered_at: '2026-12-07T10:00:00Z',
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
const tr = (page: Page, id: string) => page.locator(`#tab-queue .queue-table tbody tr[data-id="${id}"]`);
const roster = (page: Page) => page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${LIVE}';S.sfShowFinished=true;renderStaffQueue()`);
const accounts = (page: Page) => page.evaluate(`setStaffTab('customers');S.communityTab='accounts';renderCustomers()`);
const sh = (page: Page, id: string) => tr(page, id).locator('td').first().evaluate((el) => getComputedStyle(el).boxShadow);
// bkx 8 (2026-12-08): the row keeps a fixed set of marks and the start edge means only a community member; a tag's mark is
// in the booking's ⋯ menu summary (and the check-in pop-up)
const sheet = async (page: Page, id: string) => {
  await page.evaluate(`document.querySelectorAll('.pay-menu-popup').forEach(m=>m.remove())`);
  await tr(page, id).locator('[aria-haspopup="menu"]').first().click();
  return page.locator('.row-sheet .rmt-chips');
};
const nameRow = (page: Page, name: string) => page.locator('#am-cust-rows .am-cust', { has: page.locator('.am-cust-name', { hasText: name }) });

test.describe('@staff:tags The Diplomat tag', () => {
  test('its chip, and the mark beside the account\'s name', async ({ page }) => {
    await boot(page);
    await accounts(page);
    const chip = nameRow(page, 'Dana Diplomat').locator('.am-chip.tag-brand', { has: page.locator('.tag-svg-dip') });
    await expect(chip).toHaveCount(1);
    await expect(chip).toHaveCSS('background-color', NAVY);
    await expect(chip).toHaveText('Diplomat');
    await expect(chip.locator('svg')).toHaveCount(0);
    await expect(nameRow(page, 'Dana Diplomat').locator('.am-c-nm .dip-mk')).toHaveText('Diplomat');
    await expect(nameRow(page, 'Nora Nobody').locator('.am-c-nm .pro-mk')).toHaveCount(0);
  });

  test('Bookings: the mark in the booking\'s menu, no band; the name keeps its own colour; tapping the mark names the tag', async ({ page }) => {
    await boot(page);
    await roster(page);
    const plain = await tr(page, 'q2').locator('.rider-name').first().evaluate((el) => getComputedStyle(el).color);
    await expect(tr(page, 'q1')).toHaveClass(/\bpro-row\b.*\bdip-row\b.*\bpro-nt\b/);
    await expect(tr(page, 'q1').locator('.dip-mk')).toHaveCount(0);
    const mk = (await sheet(page, 'q1')).locator('.dip-mk');
    await expect(mk).toHaveCSS('background-color', NAVY);
    await expect(mk).toHaveAttribute('title', 'Diplomat');
    await expect(mk).toHaveText('Diplomat');
    await expect(mk.locator('svg')).toHaveCount(0);
    expect(await sh(page, 'q1')).not.toContain(NAVY);
    await expect(tr(page, 'q1').locator('.rider-name').first()).toHaveCSS('color', plain);
    await expect(tr(page, 'q2').locator('.pro-mk')).toHaveCount(0);
    await mk.click();
    await expect(page.locator('#dlgt-taginfo')).toHaveText('Diplomat');
    await expect(page.locator('#confirm-modal .tag-info')).toContainText('embassy');
    await expect(page.locator('#confirm-modal .tag-info-co')).toHaveCount(0); // no company on this tag
    await page.evaluate(`document.documentElement.setAttribute('data-staff-theme','dark')`);
    await roster(page);
    expect(await sh(page, 'q1')).not.toContain('rgb(111, 155, 240)');
  });

  test('off the printed sheets, still counted, filtered and in the account report', async ({ page }) => {
    await boot(page);
    expect(await page.evaluate(`_proChips(getQueue().find(e=>e.id==='q1'),1)`)).not.toContain('dip-mk');
    expect(await page.evaluate(`_proTiles(getQueue())`)).toContain('Diplomat');
    const pick = (v: string): Promise<string[]> => page.evaluate(`(()=>{const d=_amDefs(true).find(x=>x[0]==='amDip');return S.customers.filter(c=>d[3](c,${JSON.stringify(v)})).map(c=>c.id).sort();})()`);
    expect(await pick('yes')).toEqual(['c1']);
    expect(await pick('no')).toEqual(['c2']);
    const opts: string[] = await page.evaluate(`_amDefs(true).find(x=>x[0]==='amDip')[2].map(o=>o[1])`);
    expect(opts).toEqual(['Yes', 'No']);
    await roster(page);
    await page.evaluate(`S.sfDip='yes';renderStaffQueue()`);
    await expect(tr(page, 'q1')).toHaveCount(1);
    await expect(tr(page, 'q2')).toHaveCount(0);
    expect(await page.evaluate(`_accReportHtml()`)).toContain('<h2>Diplomat</h2>');
    expect(await page.evaluate(`_ACC_COLS.some(c=>c.k==='proDip')&&_ACC_SECTIONS.some(c=>c.k==='proDip')`)).toBe(true);
  });

  test('giving it asks no company', async ({ page }) => {
    const posts: Record<string, unknown>[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/rest/v1/customer_tags')) { const b = r.postDataJSON(); posts.push(...(Array.isArray(b) ? b : [b])); }
    });
    await boot(page);
    await accounts(page);
    await page.evaluate(`showTagGrantModal('c2','tag_diplomat')`);
    await expect(page.locator('#confirm-modal .btn-primary', { hasText: 'Add tag' })).toHaveCount(1);
    await expect(page.locator('#pif-co')).toHaveCount(0);
    await page.locator('#confirm-modal .btn-primary', { hasText: 'Add tag' }).click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0]).toMatchObject({ customer_id: 'c2', tag_id: 'tag_diplomat' });
  });

  test('every language names it', async () => {
    for (const c of ['ar', 'bn', 'es', 'fr', 'hi', 'ms', 'ne', 'pt', 'tl', 'ur']) {
      // the build keeps the desk's own words in the staff pack (lang/staff-<code>.json), the shared ones in lang/<code>.json
      const pack = { ...JSON.parse(readFileSync(`lang/${c}.json`, 'utf8')), ...JSON.parse(readFileSync(`lang/staff-${c}.json`, 'utf8')) };
      expect(pack.dipLabel, c).toBeTruthy();
    }
    expect({ ...JSON.parse(readFileSync('lang/ar.json', 'utf8')), ...JSON.parse(readFileSync('lang/staff-ar.json', 'utf8')) }.dipLabel).toBe('دبلوماسي');
  });
});

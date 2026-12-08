import { test, expect, type Page, type Request } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The user, 2026-12-08: "add me a new page in staff for suggested tags to be given to people do your deep research and
// implement it". People > More > Suggested tags (/people/suggested-tags): who should probably hold a staff tag, read from
// their profession, company or school and Instagram followers; Give (the usual grant dialog), Give to all likely, Not a
// fit (the team's, staff_options tag_suggest_no) and Suggest again. No migration. All Supabase traffic is stubbed.
const tag = (id: string, name: string, color: string) => ({ id, slug: id.slice(4), name, color, description: name, locked: true, auto_grant: false });
const tags = [
  tag('tag_saturday', 'Community', '#0c7a3d'), tag('tag_doctor', 'Medical doctor', '#1971c2'), tag('tag_banker', 'Banker', '#14532d'),
  tag('tag_pif', 'PIF & subsidiaries', '#8c6a2c'), tag('tag_lawyer', 'Lawyer', '#7d6b5d'), tag('tag_senior', 'Senior', '#8a4b1f'),
  tag('tag_petromin', 'Petromin', '#e30613'), tag('tag_diplomat', 'Diplomat', '#1e3a6e'),
];
const cust = (id: string, name: string, profession: string, workplace = '') =>
  ({ id, name, email: `${id}@example.test`, gender: 'male', created_at: '2026-08-20T10:00:00Z', profession, workplace });
const customers = [
  cust('c1', 'Adel Surgeon', 'Neurosurgeon', 'KFSHRC'),
  cust('c2', 'Basma Student', 'Medical Student', 'King Abdulaziz University'),
  cust('c3', 'Hana Holds', 'Doctor', 'Fakeeh Hospital'), // already a Medical doctor
  cust('c4', 'Ziad Bank', 'Engineer', 'Saudi National Bank SNB'),
  cust('c5', 'Nour Neom', 'Architect', 'NEOM'),
  cust('c6', 'Dina Dentist', 'Dentist', 'Nahdi Care Clinic'),
  cust('c7', 'Pete Petromin', 'Sales', 'Petromin'), // a Community member: never offered Petromin
  cust('c8', 'Omar Consul', 'دبلوماسي', 'قنصلية العراق في جدة'),
  cust('c9', 'Rami Coordinator', 'Coordinator', 'Nsn'),
  cust('c10', 'Lana Lawyer', 'Lawyer', 'Law Firm'),
];
const customer_tags = [
  { customer_id: 'c3', tag_id: 'tag_doctor', added_by: 'staff', added_at: 1, note: null },
  { customer_id: 'c7', tag_id: 'tag_saturday', added_by: 'staff', added_at: 1, note: null },
];

async function open(page: Page, extra: Record<string, unknown> = {}) {
  const fx = { sessions: [], queue_entries: [], bikes: [], customers, tags, customer_tags, staff_options: [], ...extra };
  await stubSupabase(page, fx);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`getCustomers().length===${customers.length}`);
  await page.evaluate(`_listOk.riders=true;setStaffTab('community');setCommTab('sugtags')`);
  await expect(page.locator('#tab-community .sgt-page')).toBeVisible();
}
const card = (page: Page, tid: string) => page.locator(`#tab-community .sgt-card[data-tag="${tid}"]`);
const row = (page: Page, cid: string) => page.locator(`#tab-community .sgt-row[data-cust="${cid}"]`);
const tagWrites = (page: Page) => {
  const out: unknown[] = [];
  page.on('request', (r: Request) => { if (r.url().includes('/rest/v1/customer_tags') && r.method() === 'POST') out.push(JSON.parse(r.postData() || '[]')); });
  return out;
};

test.describe('@staff:people Suggested tags', () => {
  test('its own address under People > More, a card per tag with who and why', async ({ page }) => {
    await open(page);
    await expect(page).toHaveURL(/\/people\/suggested-tags$/);
    await expect(page.locator('#tab-community .ppl-sub .filter-pill', { hasText: 'Suggested tags' })).toHaveAttribute('aria-pressed', 'true');
    await expect(row(page, 'c1').locator('.sgt-lvl')).toHaveText('Likely');
    await expect(row(page, 'c1').locator('.sgt-why')).toContainText('Profession: Neurosurgeon');
    await expect(card(page, 'tag_doctor').locator('.sgt-row[data-cust="c6"] .sgt-lvl')).toHaveText('Maybe'); // a dentist
    await expect(card(page, 'tag_banker').locator('.sgt-row[data-cust="c4"] .sgt-why')).toContainText('Bank: Saudi National Bank (SNB)');
    await expect(card(page, 'tag_pif').locator('.sgt-row[data-cust="c5"] .sgt-why')).toContainText('Company: NEOM');
    await expect(card(page, 'tag_diplomat').locator('.sgt-row[data-cust="c8"]')).toHaveCount(1); // Arabic answers
    await expect(card(page, 'tag_lawyer').locator('.sgt-row[data-cust="c10"]')).toHaveCount(1);
    // a student, a tag already held, a rival tag held (Community and Petromin), a word inside another (coordinator: coo)
    await expect(row(page, 'c2')).toHaveCount(0);
    await expect(row(page, 'c3')).toHaveCount(0);
    await expect(row(page, 'c7')).toHaveCount(0);
    await expect(row(page, 'c9')).toHaveCount(0);
  });

  test('Give opens the grant dialog with the bank the answer named already picked', async ({ page }) => {
    const writes = tagWrites(page);
    await open(page);
    await row(page, 'c4').getByRole('button', { name: 'Give', exact: true }).click();
    const dlg = page.locator('#confirm-modal');
    await expect(dlg.locator('#pif-co')).toHaveValue('Saudi National Bank (SNB)');
    await dlg.locator('.chrome-dact .btn-primary').click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0]).toMatchObject({ customer_id: 'c4', tag_id: 'tag_banker', note: 'Saudi National Bank (SNB)' });
    await expect(row(page, 'c4')).toHaveCount(0);
  });

  test('Give to all likely asks a second tap, then gives the likely ones only', async ({ page }) => {
    const writes = tagWrites(page);
    await open(page);
    const all = card(page, 'tag_doctor').locator('.sgt-all');
    await expect(all).toHaveText('Give to all 1 likely');
    await all.click();
    await expect(card(page, 'tag_doctor').locator('.sgt-all')).toHaveText('Tap again to give to 1');
    expect(writes.length).toBe(0);
    await card(page, 'tag_doctor').locator('.sgt-all').click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0]).toEqual([expect.objectContaining({ customer_id: 'c1', tag_id: 'tag_doctor', starts_at: null, expires_at: null })]);
    await expect(row(page, 'c1')).toHaveCount(0);
    await expect(card(page, 'tag_doctor').locator('.sgt-row[data-cust="c6"]')).toHaveCount(1); // the maybe stays
  });

  test('Not a fit is the team\'s; Marked not a fit lists it, Suggest again brings it back', async ({ page }) => {
    await open(page);
    await row(page, 'c10').getByRole('button', { name: 'Not a fit' }).click();
    await expect(row(page, 'c10')).toHaveCount(0);
    expect(await page.evaluate(`S.staffOptions.tag_suggest_no`)).toEqual(['c10|tag_lawyer']);
    await page.evaluate(`_sgtSet('show','no')`);
    await expect(row(page, 'c10')).toHaveCount(0);
    await page.locator('#tab-community .sgt-row', { hasText: 'Lana Lawyer' }).getByRole('button', { name: 'Suggest again' }).click();
    await expect.poll(() => page.evaluate(`S.staffOptions.tag_suggest_no`)).toEqual([]);
    await page.evaluate(`_sgtSet('show','sug')`);
    await expect(row(page, 'c10')).toHaveCount(1);
  });

  test('Filters: one tag, and how sure', async ({ page }) => {
    await open(page);
    await page.locator('[aria-controls="fm-sgt"]').click();
    await page.locator('#sgt-lvl').selectOption('1');
    await expect(page.locator('#tab-community .sgt-row')).toHaveCount(1);
    await expect(row(page, 'c6')).toHaveCount(1);
    await page.locator('#sgt-lvl').selectOption('');
    await page.locator('#sgt-tag').selectOption('tag_pif');
    await expect(page.locator('#tab-community .sgt-card')).toHaveCount(1);
    await expect(row(page, 'c5')).toHaveCount(1);
  });
});

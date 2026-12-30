import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
import { tapReports, waitReport } from './helpers/reports';
import { toolTap } from './helpers/phone-tools';

// The merch report builder and the Orders view (the user, 2026-12-03: "add a way to extract a report builder for merch and
// include customizationn as much as possible in the report builder and in the merch page too"). Staff: Merch > Orders,
// Report builder (rows an order, an item line or a person; columns picked, ordered and renamed; sets, sections, filters,
// sorts, groups; PDF, Excel, CSV, Copy; saved setups) and View (the card's details, compact cards, sort, group, page size,
// saved views). Every Supabase call is stubbed; the people are invented.
type Row = Record<string, unknown>;
const J = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
const customers = [
  { id: 'c1', name: 'Lina Haddad', phone: '+966551112222', email: 'lina@example.com', gender: 'female', birth_date: '1995-05-01', nationality: 'Saudi Arabia', city: 'Riyadh', created_at: '2026-01-05T08:00:00Z' },
  { id: 'c2', name: 'Omar Saleh', phone: '+966553334444', email: 'omar@example.com', gender: 'male', city: 'Jeddah', created_at: '2026-02-05T08:00:00Z' },
  { id: 'c3', name: 'Sara Ali', phone: '+966555556666', email: 'sara@example.com', created_at: '2026-03-05T08:00:00Z' },
];
const L = (item: string, color: string, size: string, qty: number, unit: number) => ({ item, color, size, qty, unit });
const O = (id: number, cid: string, o: Row): Row => {
  const c = customers.find((x) => x.id === cid)!;
  return { id, ref: 'MK-00' + id, customer_id: cid, name: c.name, phone: c.phone, email: c.email, tier: 'member', pickup: 'ktri', proof_kind: 'image', proof_name: 'r.png',
    has_proof: true, status: 'pending', decided_at: null, decided_by: null, reply: null, handed_at: null, handed_by: null, ...o };
};
// the newest first, as staff_merch_orders answers
const orders = () => [
  O(3, 'c1', { status: 'approved', lines: [L('hoodie', 'black', 'M', 1, 220)], total: 220, created_at: '2026-12-02T12:00:00Z', decided_at: '2026-12-02T13:00:00Z', decided_by: 'Mona' }),
  O(2, 'c2', { status: 'approved', pickup: 'branch', tier: 'full', lines: [L('tee', 'white', 'L', 1, 165), L('hoodie', 'black', 'XL', 1, 275)], total: 440, created_at: '2026-12-02T09:00:00Z', decided_at: '2026-12-02T10:00:00Z', decided_by: 'Mona' }),
  O(4, 'c3', { status: 'handed', pickup: 'jcc', tier: 'attendee', lines: [L('tee', 'black', 'S', 1, 82.5)], total: 82.5, created_at: '2026-12-01T10:00:00Z', decided_by: 'Ali', handed_by: 'Ali' }),
  O(1, 'c1', { lines: [L('tee', 'black', 'M', 2, 132)], total: 264, created_at: '2026-12-01T08:00:00Z' }),
  O(5, 'c2', { status: 'rejected', pickup: 'branch', tier: 'full', has_proof: false, proof_kind: null, lines: [L('tee', 'black', 'XL', 1, 165)], total: 165, created_at: '2026-11-30T08:00:00Z', decided_by: 'Ali', reply: 'No transfer' }),
];
async function staff(page: Page, setups: Row[] = []) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers, site_content: [] });
  await page.route(/\/rest\/v1\/rpc\/staff_merch_orders\b/, (r) => r.fulfill({ status: 200, headers: J, body: JSON.stringify(orders()) }));
  await page.route(/\/rest\/v1\/report_setups\b/, async (r) => {
    const q = r.request();
    if (q.method() === 'POST') {
      const row = { id: 900 + setups.length, created_by: '', by_name: 'Spec Staff', updated_at: '2026-12-03T08:00:00Z', ...(q.postDataJSON() as Row) };
      setups.push(row);
      return r.fulfill({ status: 201, headers: J, body: JSON.stringify(q.headers()['accept']?.includes('vnd.pgrst.object') ? row : [row]) });
    }
    return r.fulfill({ status: 200, headers: J, body: JSON.stringify(setups) });
  });
  await unlockStaff(page);
  await page.goto('/merch-orders');
  await waitForSb(page);
  await page.waitForFunction(`S.view==='staff'&&S.staffTab==='merch'&&!!S._mrc`);
  await page.locator('#tab-merch .mrc-row').first().waitFor();
}
const dlg = (page: Page) => page.locator('#print-opts-modal [role="dialog"]');
const count = (page: Page) => page.locator('#mrb-count');
const field = (page: Page, label: string) => dlg(page).locator(`select[aria-label="${label}"], input[aria-label="${label}"]`);
async function openBuilder(page: Page) {
  await toolTap(page, page.locator('#tab-merch'), '.mrb-btn');
  await expect(dlg(page).locator('.modal-title')).toHaveText('Merch report');
}
/** A report's title line, headings and tables, read from its page. */
async function readReport(page: Page, html: string) {
  return page.evaluate((h) => {
    const d = new DOMParser().parseFromString(h, 'text/html'), tx = (e: Element) => (e.textContent || '').replace(/\s+/g, ' ').trim();
    return { title: tx(d.querySelector('.rx-title') || d.body), h2: [...d.querySelectorAll('.rx-main h2')].map(tx),
      tiles: [...d.querySelectorAll('.total-item')].map((e) => tx(e.querySelector('.total-lbl')!) + '=' + tx(e.querySelector('.total-num')!)),
      or: d.documentElement.getAttribute('data-or'),
      tables: [...d.querySelectorAll('.rx-main table')].map((t) => ({ head: [...t.querySelectorAll('thead th')].map(tx).join('|'),
        rows: [...t.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].map(tx).join('|')) })) };
  }, html);
}
async function pdf(page: Page) {
  await tapReports(page);
  await dlg(page).locator('.rpt-acts .btn-primary').click();
  return readReport(page, await waitReport(page));
}

test.describe('@staff:merch the merch report builder and the Orders view', () => {
  test('the builder: the collection sheet by place with signatures, sets, columns moved and renamed, filters, sorts, groups, a line a row and a person a row', async ({ page }) => {
    await staff(page);
    await openBuilder(page);
    await expect(dlg(page).locator('[data-mrb-set="collect"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(count(page)).toHaveText('On the report: 2 / 5'); // reserved only
    let r = await pdf(page);
    expect(r.title).toContain('Collection sheet');
    expect(r.h2).toEqual(['By collection place', 'KAUST Triathlon · 1', 'Branch (Sharafeyah) · 1']);
    expect(r.tables[0]).toEqual({ head: 'Collection|Orders|Units|Total', rows: ['KAUST Triathlon|1|1|SAR 220.00', 'Branch (Sharafeyah)|1|2|SAR 440.00'] });
    expect(r.tables[1].head).toBe('No.|Reference|Name|Phone|What was ordered|Status|Signature|Collected');
    expect(r.tables[1].rows).toEqual(['1|MK-003|Lina Haddad|+966551112222|1 × Hoodie · Black · M|Reserved||']);
    expect(r.tables[2].rows).toEqual(['2|MK-002|Omar Saleh|+966553334444|1 × T-shirt · White · L / 1 × Hoodie · Black · XL|Reserved||']);
    // every field an order and its buyer's account carry is offered
    const cols = await dlg(page).locator('[data-rep^="cols:"]').evaluateAll((b) => b.map((x) => x.getAttribute('data-rep')!.slice(5)));
    for (const k of ['ref', 'status', 'created', 'decAt', 'decBy', 'reply', 'handAt', 'handBy', 'tier', 'total', 'nLines', 'units', 'items', 'linesTxt', 'pickup', 'proofKind',
      'hasProof', 'name', 'phone', 'wa', 'email', 'gender', 'age', 'dob', 'nat', 'country', 'city', 'member', 'tags', 'joined', 'emName', 'emPhone', 'acct', 'sign', 'got']) expect(cols).toContain(k);
    for (const k of ['item', 'qty', 'orders', 'refs']) expect(cols).not.toContain(k);
    // Payments check: every status, grouped by status, with the summary and the price table
    await dlg(page).locator('[data-mrb-set="pay"]').click();
    await expect(count(page)).toHaveText('On the report: 5 / 5');
    r = await pdf(page);
    expect(r.tiles).toEqual(['Orders=5', 'Units=7', 'Total=SAR 1,171.50', 'Reserved and handed over=SAR 742.50']);
    expect(r.h2.slice(0, 2)).toEqual(['By status', 'By price']);
    expect(r.tables[0].rows).toEqual(['Waiting for check|1|2|SAR 264.00', 'Reserved|2|3|SAR 660.00', 'Handed over|1|1|SAR 82.50', 'Not accepted|1|1|SAR 165.00']);
    expect(r.h2.slice(2)).toEqual(['Waiting for check · 1', 'Reserved · 2', 'Handed over · 1', 'Not accepted · 1']);
    // a column added, moved to the front and renamed; another renamed; money without SAR
    await dlg(page).locator('[data-rep="cols:email"]').click();
    await expect(dlg(page).locator('.mrb-col').last()).toHaveAttribute('data-col', 'email');
    for (let i = 0; i < 9; i++) await dlg(page).locator('.mrb-col[data-col="email"] button[aria-label="Move up"]').click();
    await expect(dlg(page).locator('.mrb-col').first()).toHaveAttribute('data-col', 'email');
    await expect(dlg(page).locator('.mrb-col[data-col="email"] button[aria-label="Move up"]')).toBeDisabled();
    await field(page, 'Column name · Name').fill('Buyer');
    await field(page, 'Column name · Name').dispatchEvent('change');
    await dlg(page).locator('[data-rep="sar"]').click();
    await field(page, 'Group by').selectOption('none');
    await field(page, 'Sort by').selectOption('hi');
    r = await pdf(page);
    const list = r.tables[r.tables.length - 1];
    expect(list.head).toBe('Email|No.|Reference|Buyer|Total|Price|Status|Payment proof|Decided at|Decided by');
    expect(list.rows.map((x) => x.split('|').slice(0, 5).join('|'))).toEqual(['omar@example.com|1|MK-002|Omar Saleh|440.00', 'lina@example.com|2|MK-001|Lina Haddad|264.00',
      'lina@example.com|3|MK-003|Lina Haddad|220.00', 'omar@example.com|4|MK-005|Omar Saleh|165.00', 'sara@example.com|5|MK-004|Sara Ali|82.50']);
    expect(await dlg(page).locator('[data-mrb-set="pay"]').getAttribute('aria-pressed')).toBe('false'); // changed: no set any more
    await dlg(page).locator('[data-rep="sar"]').click(); // SAR again
    // the filters: statuses and places are many at once; the rest behind Filters
    await dlg(page).locator('[data-rep="fSt:approved"]').click();
    await dlg(page).locator('[data-rep="fSt:handed"]').click();
    await expect(count(page)).toHaveText('On the report: 3 / 5');
    await dlg(page).locator('[data-rep="fPk:ktri"]').click();
    await expect(count(page)).toHaveText('On the report: 1 / 5');
    await dlg(page).locator('[data-rep="fPk:ktri"]').click();
    await dlg(page).locator('[aria-controls="fa-mrb"]').click();
    await field(page, 'Item').selectOption('hoodie');
    await expect(count(page)).toHaveText('On the report: 2 / 5');
    await field(page, 'Total from').fill('250');
    await field(page, 'Total from').dispatchEvent('change');
    await expect(count(page)).toHaveText('On the report: 1 / 5');
    await field(page, 'Total from').fill('');
    await field(page, 'Total from').dispatchEvent('change');
    await field(page, 'Item').selectOption('');
    await field(page, 'Decided by').selectOption('Ali');
    await expect(count(page)).toHaveText('On the report: 1 / 5');
    await field(page, 'Decided by').selectOption('');
    // Stock to hand out: a line a row, waiting and reserved, the units matrix
    await dlg(page).locator('[data-mrb-set="stock"]').click();
    await expect(dlg(page).locator('[data-mrb-lay="l"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(count(page)).toHaveText('On the report: 4 / 6');
    r = await pdf(page);
    expect(r.h2[0]).toBe('Units by item, colour and size');
    expect(r.tables[0]).toEqual({ head: '|M|L|XL|Total', rows: ['T-shirt · Black|2|—|—|2', 'T-shirt · White|—|1|—|1', 'Hoodie · Black|1|—|1|2', 'Total|3|1|1|5'] });
    expect(r.h2.slice(1)).toEqual(['T-shirt · Black · 1', 'T-shirt · White · 1', 'Hoodie · Black · 2']);
    expect(r.tables[1].head).toBe('No.|Item|Colour|Size|Qty|Reference|Buyer|Collection|Status');
    expect(r.tables[3].rows).toEqual(['3|Hoodie|Black|M|1|MK-003|Lina Haddad|KAUST Triathlon|Reserved', '4|Hoodie|Black|XL|1|MK-002|Omar Saleh|Branch (Sharafeyah)|Reserved']);
    // Contacts: a person a row, their orders summed; landscape asked for
    await dlg(page).locator('[data-mrb-set="contacts"]').click();
    await expect(count(page)).toHaveText('On the report: 3 / 3');
    await field(page, 'Page').selectOption('l');
    r = await pdf(page);
    expect(r.or).toBe('l');
    expect(r.tables[0].head).toBe('No.|Buyer|Phone|WhatsApp number|Email|Orders|Units|Total');
    expect(r.tables[0].rows.map((x) => x.split('|').filter((_, i) => i !== 3).join('|'))).toEqual([
      '1|Lina Haddad|+966551112222|lina@example.com|2|3|SAR 484.00', '2|Omar Saleh|+966553334444|omar@example.com|2|3|SAR 605.00', '3|Sara Ali|+966555556666|sara@example.com|1|1|SAR 82.50']);
    // the Reports section lists it
    expect(await page.evaluate(`_rp2Cat().some(c=>c[0]==='merch'&&c[3]==='merch')`)).toBe(true);
  });

  test('Excel, CSV and Copy carry the list; a setup saved for the team comes back', async ({ page }) => {
    const setups: Row[] = [];
    await staff(page, setups);
    await openBuilder(page);
    await dlg(page).locator('[data-mrb-set="contacts"]').click();
    const [x] = await Promise.all([page.waitForEvent('download'), dlg(page).locator('.mrb-xlsx').click()]);
    expect(x.suggestedFilename()).toMatch(/^merch-contacts_\d{4}-\d\d-\d\d\.xlsx$/);
    const buf = readFileSync((await x.path())!).toString('utf8');
    expect(buf).toContain('name="The list"');
    for (const n of ['Summary tiles', 'Units by item, colour and size']) expect(buf).not.toContain(`name="${n}"`); // a sheet a ticked section, as the PDF: Contacts ticks the list alone (full review 2026-12-22)
    const s1 = buf.slice(buf.indexOf('<worksheet'), buf.indexOf('</worksheet>'));
    expect(s1.indexOf('Lina Haddad')).toBeLessThan(s1.indexOf('Omar Saleh'));
    expect(s1).toContain('<v>484</v>'); // the money a number in Excel
    const [c] = await Promise.all([page.waitForEvent('download'), dlg(page).locator('.mrb-csv').click()]);
    expect(c.suggestedFilename()).toMatch(/^merch-contacts_.*\.csv$/);
    const csv = readFileSync((await c.path())!).toString('utf8').replace(/^\uFEFF/, '').split('\n');
    expect(csv[0]).toBe('No.,Name,Phone,WhatsApp number,Email,Orders,Units,Total');
    expect(csv[1]).toBe('1,Lina Haddad,+966551112222,,lina@example.com,2,3,SAR 484.00');
    await page.evaluate(`window.__clip='';navigator.clipboard.writeText=(s)=>{window.__clip=s;return Promise.resolve();}`);
    await dlg(page).locator('.mrb-copy').click();
    await expect.poll(() => page.evaluate(`window.__clip`)).toContain('Contacts');
    const clip = String(await page.evaluate(`window.__clip`));
    expect(clip).toContain('No.\tName\tPhone');
    expect(clip).toContain('3\tSara Ali\t+966555556666');
    // a setup saved for the team, read back and put in place
    await dlg(page).locator('.rb-bar button', { hasText: 'Save for the team' }).click();
    await page.locator('#prompt-input').fill('Desk contacts');
    await page.locator('#prompt-input').press('Enter');
    await expect.poll(() => setups.length).toBe(1);
    expect(setups[0]).toMatchObject({ report: 'merch', name: 'Desk contacts', scope: 'team' });
    expect((setups[0].opts as Row).set).toBe('contacts');
    await dlg(page).locator('.rpt-acts button', { hasText: 'Reset' }).click();
    await expect(dlg(page).locator('[data-mrb-set="collect"]')).toHaveAttribute('aria-pressed', 'true');
    await dlg(page).locator('.rb-bar select').selectOption({ label: 'Desk contacts' });
    await expect(dlg(page).locator('[data-mrb-set="contacts"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(count(page)).toHaveText('On the report: 3 / 3');
    expect(await page.evaluate(`JSON.parse(localStorage.getItem('cq_merch_rep_opts')).set`)).toBe('contacts'); // kept on this device
  });

  test('the Orders view: details on each card, compact cards, sort, groups, page size, the new filters and saved views', async ({ page }) => {
    await staff(page);
    const tab = page.locator('#tab-merch'), rows = tab.locator('.mrc-row');
    // the standard view is the list as it was: the waiting ones, every detail
    await expect(rows).toHaveCount(1);
    await expect(rows.first().locator('.mrc-wa')).toBeVisible();
    await tab.locator('.filter-pill', { hasText: 'All' }).click();
    await expect(rows).toHaveCount(5);
    const refs = () => tab.locator('.mrc-row .mrc-ref').allTextContents();
    expect(await refs()).toEqual(['MK-003', 'MK-002', 'MK-004', 'MK-001', 'MK-005']);
    await toolTap(page, tab, '.mrv-btn');
    await expect(dlg(page).locator('.modal-title')).toHaveText('Orders view');
    await dlg(page).locator('[data-rep="show:phone"]').click();
    await dlg(page).locator('[data-rep="show:lines"]').click();
    await expect(rows.first().locator('.mrc-wa')).toHaveCount(0);
    await expect(rows.first().locator('.mrc-lines')).toHaveCount(0);
    await dlg(page).locator('button', { hasText: 'Compact' }).click();
    await expect(rows.first()).toHaveClass(/mrc-cmp/);
    await field(page, 'Sort by').selectOption('total');
    expect(await refs()).toEqual(['MK-002', 'MK-001', 'MK-003', 'MK-005', 'MK-004']);
    await field(page, 'Group by').selectOption('place');
    await expect(tab.locator('.mrc-grp')).toHaveText(['KAUST Triathlon · 2', 'Branch (Sharafeyah) · 2', 'JCC · 1']);
    await field(page, 'Per page').selectOption('20');
    // saved: the view and the filters, on this device
    await dlg(page).locator('.mrv-save').click();
    await page.locator('#prompt-input').fill('Big orders');
    await page.locator('#prompt-input').press('Enter');
    await expect.poll(() => page.evaluate(`(JSON.parse(localStorage.getItem('cq_merch_views')||'{}').list||[]).map(v=>v.name).join()`)).toBe('Big orders');
    await dlg(page).locator('.rpt-acts button', { hasText: 'Standard view' }).click();
    await expect(tab.locator('.mrc-grp')).toHaveCount(0);
    await expect(rows.first()).not.toHaveClass(/mrc-cmp/);
    expect(await refs()).toEqual(['MK-003', 'MK-002', 'MK-004', 'MK-001', 'MK-005']);
    await field(page, 'Saved views').selectOption('Big orders');
    await expect(tab.locator('.mrc-grp')).toHaveCount(3);
    await expect(rows.first()).toHaveClass(/mrc-cmp/);
    await dlg(page).locator('.rpt-acts button', { hasText: 'Close' }).click();
    await expect(dlg(page)).toHaveCount(0);
    // the new filters behind the Filters button: price, colour, proof
    await tab.locator('.f-show').click();
    await tab.locator('select[aria-label="Price"]').selectOption('full');
    await expect(rows).toHaveCount(2);
    await tab.locator('select[aria-label="Payment proof"]').selectOption('no');
    await expect(rows).toHaveCount(1);
    await expect(tab.locator('.f-show')).toContainText('(2)');
    await tab.locator('.f-clr').click();
    await expect(rows).toHaveCount(5);
    await tab.locator('select[aria-label="Colour"]').selectOption('white');
    await expect(tab.locator('.mrc-row .mrc-ref')).toHaveText(['MK-002']);
    // kept on this device: a reload opens on the view last used
    await page.reload();
    await waitForSb(page);
    await page.waitForFunction(`S.staffTab==='merch'&&!!S._mrc`);
    await expect(rows.first()).toHaveClass(/mrc-cmp/);
  });
});

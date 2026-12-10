import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
import { tapReports, waitReport, reports } from './helpers/reports';

// Accounts by ride code (the user, 2026-12-09: "add a way to get the accounts of people registered using each saturday
// social ride code in a report make it a report builder"). One builder over every Saturday ride's ride-code bookings,
// read from the server, with the accounts behind them: rides, codes, one row an account or a booking, columns, filters,
// sort, grouping, sections; PDF, Excel and CSV. Every Supabase call is stubbed.
const SAT1 = '2099-01-10', SAT2 = '2099-01-17';
const satur = (id: string) => ({
  id, session_date: id, day: 'Saturday', status: 'open', capacity: 120, created_at: 1, event_kind: 'community', ride_kind: 'saturday',
  paid_ride: false, needs_approval: true, hide_queue: true, spots: 120, title: 'Saturday Social Ride', bike_slots: '{"_time":"06:30 - 07:00"}',
});
const row = (o: Record<string, unknown>) => ({
  session_day: 'Saturday', size: 'M', type_preference: 'Hybrid', status: 'waiting', paid: false, price: 0, approval: 'approved',
  registered_at: '2099-01-01T10:00:00Z', ...o,
});
const queue_entries = [
  row({ id: 'a1', session_id: SAT1, session_date: SAT1, queue_num: 1, name: 'Amal Rider', customer_id: 'c1', ride_code: 'IMC', status: 'done', height: 165, rating_exp: 9, feedback: 'Lovely morning', desk_note: 'Left ID', ride_group: 'beg' }),
  row({ id: 'a3', session_id: SAT2, session_date: SAT2, queue_num: 6, name: 'Amal Rider', customer_id: 'c1', ride_code: 'CLUB', status: 'noshow' }),
  row({ id: 'a2', session_id: SAT2, session_date: SAT2, queue_num: 1, name: 'Amal Rider', customer_id: 'c1', ride_code: 'IMC' }),
  row({ id: 'b1', session_id: SAT2, session_date: SAT2, queue_num: 2, name: 'Bader Rider', customer_id: 'c2', ride_code: 'IMC' }),
  row({ id: 'g1', session_id: SAT2, session_date: SAT2, queue_num: 3, name: 'Gone Rider', customer_id: 'c3', ride_code: 'IMC', status: 'cancelled', cancel_reason: 'weather' }),
  row({ id: 'k1', session_id: SAT1, session_date: SAT1, queue_num: 4, name: 'Club Rider', customer_id: 'c4', ride_code: 'CLUB', status: 'done' }),
  row({ id: 'm1', session_id: SAT1, session_date: SAT1, queue_num: 5, name: 'No Code', customer_id: 'c5' }),
];
const customers = [
  { id: 'c1', name: 'Amal Rider', phone: '0551000001', email: 'amal@example.com', gender: 'female', nationality: 'Saudi Arabia', birth_date: '1990-05-01', country: 'Saudi Arabia', city: 'Jeddah', profession: 'Engineer', heard_from: 'instagram', created_at: '2026-01-05T10:00:00Z', emergency_name: 'Sara', emergency_phone: '0559999999', emergency_relation: 'sibling' },
  { id: 'c2', name: 'Bader Rider', phone: '0551000002', gender: 'male', nationality: 'Egypt' },
  { id: 'c3', name: 'Gone Rider', phone: '0551000003' },
  { id: 'c4', name: 'Club Rider', phone: '0551000004', gender: 'male' },
  { id: 'c5', name: 'No Code', phone: '0551000005' },
];
const saturday_codes = [
  { code: 'IMC', name: 'IMC staff', places: 20, active: true, created_at: '2026-11-08T10:00:00Z' },
  { code: 'CLUB', name: '', places: null, active: true, created_at: '2026-11-08T10:01:00Z' },
];

async function staff(page: Page, qe = queue_entries) {
  await stubSupabase(page, { sessions: [satur(SAT1), satur(SAT2)], queue_entries: qe, customers, bikes: [], saturday_codes, saturday_code_rides: [], saturday_settings: [{ link_only: false }], report_setups: [] });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`localStorage.removeItem('cq_codeacc_rep_opts');S._scbO=null;S.staffRole='admin'`);
}
const dlg = (page: Page) => page.locator('#print-opts-modal [role="dialog"]');
async function read(page: Page, html: string) {
  return page.evaluate((h) => {
    const d = new DOMParser().parseFromString(h, 'text/html'), tx = (e: Element) => (e.textContent || '').replace(/\s+/g, ' ').trim();
    return { h2: [...d.querySelectorAll('.rx-main h2')].map(tx), tiles: [...d.querySelectorAll('.rx-main .total-item')].map(tx),
      tables: [...d.querySelectorAll('.rx-main table')].map((t) => ({ head: [...t.querySelectorAll('thead th')].map(tx).join('|'),
        rows: [...t.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].map(tx).join('|')) })) };
  }, html);
}
async function pdf(page: Page) {
  const n = (await reports(page)).length;
  await dlg(page).locator('.scb-pdf').click();
  return read(page, await waitReport(page, n + 1));
}

test.describe('@staff:reports accounts by ride code', () => {
  test('Reports opens the builder: one row an account under each code, its rides counted, every Saturday ride', async ({ page }) => {
    await staff(page);
    await page.evaluate(`setStaffTab('reports')`);
    const card = page.locator('#tab-reports .rp2-card[data-rp2="codeacc"]');
    await expect(card).toContainText('Accounts by ride code');
    await card.locator('.rp2-go').click();
    await expect(dlg(page).locator('.modal-title')).toHaveText('Accounts by ride code');
    await expect(dlg(page).locator('#scb-count')).toContainText('Accounts: 3 · Bookings: 5'); // the cancelled one left out
    await expect(dlg(page).locator('[data-scb-code="IMC"]')).toContainText('IMC staff · IMC · 3');
    await tapReports(page);
    const r = await pdf(page);
    expect(r.tiles.join(' ')).toContain('3Accounts');
    expect(r.h2[0]).toBe('Accounts per code');
    expect(r.tables[0].head).toBe('Ride code|Accounts|Bookings|Rides checked in|First ride|Last ride');
    expect(r.tables[0].rows[0]).toMatch(/^IMC staff · IMC\|2\|3\|1\|/);
    expect(r.tables[0].rows[1]).toMatch(/^CLUB\|2\|2\|1\|/);
    expect(r.tables[0].rows[2]).toMatch(/^Total\|3\|5\|2\|/);
    expect(r.h2[1]).toBe('IMC staff · IMC · Accounts: 2');
    expect(r.h2[2]).toBe('CLUB · Accounts: 2');
    const imc = r.tables[1];
    expect(imc.head).toBe('No.|Name|Ride code|Phone Number|Gender|Age|Nationality|Membership|Rides booked|Rides checked in|First ride|Last ride');
    expect(imc.rows).toHaveLength(2);
    expect(imc.rows[0]).toMatch(/^1\|Amal Rider\|IMC staff · IMC\|0551000001\|Female\|\d+\|Saudi Arabia\|Non-member\|2\|1\|10 Jan 2099\|17 Jan 2099$/);
    expect(imc.rows[1]).toMatch(/^2\|Bader Rider\|/);
    expect(JSON.stringify(r)).not.toContain('Gone Rider');
    expect(JSON.stringify(r)).not.toContain('No Code');
  });

  test('one row a booking, one ride, one code, cancelled ones too; grouping by ride; Excel', async ({ page }) => {
    await staff(page);
    await page.evaluate(`_scbOpen('${SAT2}','IMC')`);
    await expect(dlg(page).locator('#scb-count')).toContainText('Accounts: 2 · Bookings: 2');
    await expect(dlg(page).locator('[data-scb-code="CLUB"]')).toHaveAttribute('aria-pressed', 'false');
    await dlg(page).locator('[data-scb-unit="b"]').click();
    await dlg(page).locator('select[data-scb-f="fSt"]').selectOption('all');
    await expect(dlg(page).locator('#scb-count')).toContainText('Accounts: 3 · Bookings: 3');
    await dlg(page).locator('select[data-scb-f="group"]').selectOption('ride');
    await tapReports(page);
    const r = await pdf(page);
    const list = r.tables[r.tables.length - 1];
    expect(r.h2[r.h2.length - 1]).toMatch(/· Bookings: 3$/);
    expect(list.head.startsWith('No.|Status|Name|Ride code')).toBe(true); // the ride is the group's heading
    expect(list.rows.map((x) => x.split('|')[2])).toEqual(['Amal Rider', 'Bader Rider', 'Gone Rider']);
    expect(list.rows[2]).toContain('|Cancelled|');
    const dl = page.waitForEvent('download');
    await dlg(page).locator('.scb-xlsx').click();
    expect((await dl).suggestedFilename()).toMatch(/^ride-code-accounts_.*\.xlsx$/);
  });

  // The user, 2026-12-10: "when i am changing the sort by its still stuck in alphabetical order". Riders on the same
  // Saturday with one ride each tied on every sort and fell back to the name; ties now go by when they booked.
  test('every sort but the name ones orders a shared Saturday by booking time, not A to Z', async ({ page }) => {
    const at = (h: string) => `2099-01-0${h}T10:00:00Z`;
    await staff(page, [
      row({ id: 's1', session_id: SAT2, session_date: SAT2, queue_num: 1, name: 'Amal Rider', customer_id: 'c1', ride_code: 'IMC', registered_at: at('5') }),
      row({ id: 's2', session_id: SAT2, session_date: SAT2, queue_num: 2, name: 'Bader Rider', customer_id: 'c2', ride_code: 'IMC', registered_at: at('2') }),
      row({ id: 's3', session_id: SAT2, session_date: SAT2, queue_num: 3, name: 'Club Rider', customer_id: 'c4', ride_code: 'IMC', registered_at: at('3') }),
      row({ id: 's4', session_id: SAT1, session_date: SAT1, queue_num: 1, name: 'Club Rider', customer_id: 'c4', ride_code: 'IMC', status: 'done', registered_at: at('1') }),
    ]);
    await page.evaluate(`_scbOpen('','')`);
    await expect(dlg(page).locator('#scb-count')).toContainText('Accounts: 3 · Bookings: 4');
    const names = async (sort: string) => {
      await dlg(page).locator('select[data-scb-f="sort"]').selectOption(sort);
      await tapReports(page);
      const r = await pdf(page);
      return r.tables[r.tables.length - 1].rows.map((x) => x.split('|')[1]);
    };
    expect(await names('name')).toEqual(['Amal Rider', 'Bader Rider', 'Club Rider']);
    expect(await names('nameZ')).toEqual(['Club Rider', 'Bader Rider', 'Amal Rider']);
    expect(await names('most')).toEqual(['Club Rider', 'Amal Rider', 'Bader Rider']); // 2 rides; then the latest booking first
    expect(await names('first')).toEqual(['Club Rider', 'Bader Rider', 'Amal Rider']); // 10 Jan; then booked 2nd before 5th
    expect(await names('last')).toEqual(['Amal Rider', 'Club Rider', 'Bader Rider']); // all 17 Jan: the latest booked first
    expect(await names('code')).toEqual(['Club Rider', 'Bader Rider', 'Amal Rider']); // one code: in the order they booked
  });

  test('the Ride codes panel has Accounts by code', async ({ page }) => {
    await staff(page);
    await page.waitForFunction(`getQueue().length>0`);
    await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${SAT1}';renderStaffQueue()`);
    const b = page.locator('#tab-queue .satc-panel .satc-acc');
    await expect(b).toContainText('Accounts by ride code');
    await b.click();
    await expect(dlg(page).locator('.modal-title')).toHaveText('Accounts by ride code');
  });

  test('more fields: the account details, counts and other codes; the booking bike, rating, notes and why it was cancelled', async ({ page }) => {
    await staff(page);
    await page.evaluate(`_scbOpen('','')`);
    await expect(dlg(page).locator('#scb-count')).toContainText('Bookings: 5');
    await dlg(page).locator('[data-scb-cols="on"]').click();
    await tapReports(page);
    let r = await pdf(page);
    let list = r.tables[1], h = list.head.split('|');
    const amal = list.rows.find((x) => x.includes('Amal Rider'))!.split('|');
    const at = (k: string) => amal[h.indexOf(k)];
    expect(at('Country of residence')).toBe('Saudi Arabia');
    expect(at('City')).toBe('Jeddah');
    expect(at('Profession')).toBe('Engineer');
    expect(at('Heard of us from')).toBe('Instagram');
    expect(at('Emergency contact')).toBe('Sara');
    expect(at('Emergency contact phone')).toBe('0559999999');
    expect(at('Other ride codes')).toBe('CLUB');
    expect(at('Rides booked')).toBe('2');
    expect(h).not.toContain('Bike type'); // a booking's own columns are for one row a booking
    await dlg(page).locator('[data-scb-unit="b"]').click();
    await dlg(page).locator('select[data-scb-f="fSt"]').selectOption('all');
    await dlg(page).locator('[data-scb-cols="on"]').click();
    r = await pdf(page);
    list = r.tables[1]; h = list.head.split('|');
    const row = (n: string, k: string) => list.rows.map((x) => x.split('|')).find((x) => x[h.indexOf('Name')] === n && x[h.indexOf('Ride')].startsWith('10 Jan'))?.[h.indexOf(k)];
    expect(row('Amal Rider', 'Bike type')).toBe('Hybrid');
    expect(row('Amal Rider', 'Height')).toBe('165 cm');
    expect(row('Amal Rider', 'Rating (out of 10)')).toBe('9');
    expect(row('Amal Rider', 'Rating comment')).toBe('Lovely morning');
    expect(row('Amal Rider', 'Desk note')).toBe('Left ID');
    expect(h).toContain('Price (SAR)'); // an admin's sheet
    const gone = r.tables.flatMap((t) => t.rows).find((x) => x.includes('Gone Rider'))!;
    expect(gone).toContain('The weather (heat, wind or dust)');
  });
});

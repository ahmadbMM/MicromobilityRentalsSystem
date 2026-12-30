import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';
import { tapReports, waitReport } from './helpers/reports';
import { toolTap } from './helpers/phone-tools';

// Bike types and prices (the user, 2026-12-03: "add an option to extract a report builder out of all sessions applicable to
// contain all bike types and sizes and prices"). Reports > Rides and bookings and the Sessions section's head open one builder:
// every session a bike is ridden on, each bike type it offers, its price there, the sizes it comes in with their heights, places,
// bookings and what is closed; a price list and the fleet by type and size. Every Supabase call is stubbed.
const sess = (id: string, extra: Record<string, unknown> = {}) => ({
  id, day: 'Tuesday', session_date: id, capacity: 20, spots: 20, status: 'open', created_at: 1,
  bike_slots: '{"_time":"21:00 - 23:00","_total":20}', ...extra,
});
const JCC = '2099-03-03', SHUT = '2099-03-10', SAT = '2099-03-14', SWIM = '2099-03-15', PAST = '2020-01-07';
const sessions = [
  sess(JCC),
  sess(SHUT, { closed_types: ['Road'] }),
  sess(SAT, { day: 'Saturday', event_kind: 'community', ride_kind: 'saturday', bike_slots: '{"_time":"06:00 - 06:30","_total":40}' }),
  sess(SWIM, { day: 'Sunday', event_kind: 'community', ride_kind: 'swim' }),
  sess(PAST),
];
const bike = (id: number, type: string, size: string, status = 'available') => ({ id, name: 'B' + id, type, size, status, colors: [] });
const bikes = [bike(1, 'Road', 'M'), bike(2, 'Road', 'M', 'in-use'), bike(3, 'Road', 'L'), bike(4, 'Hybrid', 'S'), bike(5, 'Road', 'XL', 'retired')];
const queue_entries = [{ id: 'q1', session_id: JCC, status: 'active', type_preference: 'Road', customer_name: 'Spec Rider', created_at: '2099-03-01T08:00:00Z' }];

async function staff(page: Page) {
  await stubSupabase(page, { sessions, queue_entries, bikes });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`localStorage.removeItem('cq_bikeprice_rep_opts');S._bprO=null`);
}
const dlg = (page: Page) => page.locator('#print-opts-modal [role="dialog"]');
async function readReport(page: Page, html: string) {
  return page.evaluate((h) => {
    const d = new DOMParser().parseFromString(h, 'text/html'), tx = (e: Element) => (e.textContent || '').replace(/\s+/g, ' ').trim();
    return { h2: [...d.querySelectorAll('.rx-main h2')].map(tx),
      tables: [...d.querySelectorAll('.rx-main table')].map((t) => ({ head: [...t.querySelectorAll('thead th')].map(tx).join('|'),
        rows: [...t.querySelectorAll('tbody tr')].map((r) => [...r.querySelectorAll('td')].map(tx).join('|')) })) };
  }, html);
}
async function pdf(page: Page) {
  await tapReports(page);
  await dlg(page).locator('.bpr-pdf').click();
  return readReport(page, await waitReport(page));
}

test.describe('@staff:reports bike types and prices', () => {
  test('a card on Reports opens the builder: every bike session, its types, prices, sizes, places and what is closed', async ({ page }) => {
    await staff(page);
    await page.evaluate(`setStaffTab('reports')`);
    const card = page.locator('#tab-reports .rp2-card[data-rp2="bikeprice"]');
    await expect(card).toContainText('Bike types and prices');
    await card.locator('.rp2-go').click();
    await expect(dlg(page).locator('.modal-title')).toHaveText('Bike types and prices');
    // coming sessions with bikes: the two circuit nights and the Saturday ride; not the swim, not the past night
    await expect(dlg(page).locator('#bpr-count')).toContainText('3 sessions');
    const r = await pdf(page);
    expect(r.h2[0]).toBe('Price list');
    expect(r.h2[1]).toBe('Fleet by type and size');
    const [prices, fleet] = r.tables;
    expect(prices.rows.find((x) => x.startsWith('Road|'))).toBe('Road|75.00|—|XS 145-159 cm · S 160-172 cm · M 173-179 cm · L 180-189 cm · XL 190+ cm');
    expect(prices.rows.find((x) => x.startsWith('Hybrid|'))).toBe('Hybrid|57.50|50.00|XS 145-159 cm · S 160-170 cm · M 171-185 cm · L 186+ cm');
    expect(prices.rows.some((x) => x.startsWith('Road Carbon|250.00'))).toBe(true);
    expect(fleet.head).toBe('Bike type|XS|S|M|L|XL|All sizes');
    expect(fleet.rows[0]).toBe('Road|—|—|1 / 2|1 / 1|—|2 / 3'); // the retired XL is not counted
    // a section a session, grouped by session
    const lists = r.tables.slice(2);
    expect(lists).toHaveLength(3);
    const jcc = lists[0].rows, shut = lists[1].rows, sat = lists[2].rows;
    expect(lists[0].head).toBe('No.|Date|Time|Session|Bike type|Price (SAR)|Sizes|Sizes and heights|Places|Booked|Left|Closed');
    expect(jcc.find((x) => x.includes('|Road|'))).toMatch(/\|Road\|75\.00\|XS, S, M, L, XL\|.*\|—\|1\|—\|—$/);
    expect(jcc.some((x) => x.includes('|Road Carbon|250.00|'))).toBe(true);
    expect(jcc.some((x) => x.includes('|Kids|57.50|Kids|Kids ≤ 144 cm|'))).toBe(true);
    expect(shut.find((x) => x.includes('|Road|'))).toMatch(/\|Closed$/);
    // the Saturday ride is free, offers no carbon; own bike only when asked for
    expect(sat.every((x) => !x.includes('Road Carbon'))).toBe(true);
    expect(sat.find((x) => x.includes('|Road|'))).toContain('|Road|0.00|');
    expect(sat.some((x) => x.includes('Bike owner'))).toBe(false);
  });

  test('choices: a size a row, closed types left out, own bike, past sessions, one type; Excel and CSV', async ({ page }) => {
    await staff(page);
    await page.evaluate(`setStaffTab('sessions')`);
    await toolTap(page, page.locator('#tab-sessions'), '.ss-bpr');
    await expect(dlg(page).locator('.modal-title')).toHaveText('Bike types and prices');
    await dlg(page).locator('[data-bpr-lay="z"]').click();
    await dlg(page).locator('[data-bpr="secs:prices"]').click();
    await dlg(page).locator('[data-bpr="secs:fleet"]').click();
    await dlg(page).locator('[data-bpr="types:Hybrid"]').click();
    await dlg(page).locator('[data-bpr="own"]').click();
    let r = await pdf(page);
    expect(r.h2.every((h) => !/Price list|Fleet/.test(h))).toBe(true);
    const rows = r.tables.flatMap((x) => x.rows);
    // only Hybrid (own bike shows on the Saturday ride alone, and the type filter keeps it out): four sizes a session
    expect(rows.filter((x) => x.includes('|Hybrid|'))).toHaveLength(12);
    expect(rows.some((x) => /\|Hybrid\|57\.50\|M\|171-185 cm\|/.test(x))).toBe(true);
    // all types again, own bike on: the Saturday ride offers it at 0
    await dlg(page).locator('[data-bpr="types:Hybrid"]').click();
    r = await pdf(page);
    expect(r.tables.flatMap((x) => x.rows).some((x) => x.includes('|Bike owner|0.00|'))).toBe(true);
    // closed types out, the past only
    await dlg(page).locator('[data-bpr="closed"]').click();
    await dlg(page).locator('[data-bpr-when="past"]').click();
    await expect(dlg(page).locator('#bpr-count')).toContainText('1 session '); // the past night
    await dlg(page).locator('[data-bpr-when="up"]').click();
    await dlg(page).locator('[data-bpr-lay="t"]').click();
    r = await pdf(page);
    expect(r.tables.flatMap((x) => x.rows).some((x) => x.includes('Closed'))).toBe(false);
    // Excel and CSV download
    await page.evaluate(`window.__x=[];const u=URL.createObjectURL;URL.createObjectURL=b=>{window.__x.push(b);return u.call(URL,b);}`);
    await dlg(page).locator('.bpr-xlsx').click();
    await dlg(page).locator('.bpr-csv').click();
    await expect.poll(() => page.evaluate(`window.__x.length`)).toBe(2);
    const csv = await page.evaluate(`window.__x[1].text()`);
    expect(String(csv)).toContain('Price (SAR)');
    expect(String(csv)).toContain('Road Carbon');
  });
});

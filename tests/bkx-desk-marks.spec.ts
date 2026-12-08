import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The Bookings round of 2026-12-08, items 22, 25 and 26 (migration 20261208237000_bkx_desk_marks):
//  22  the WhatsApp mark: opening a rider's chat from Bookings records who and when on the booking (wa_by / wa_at); the
//      row's icon and the ⋯ pop-up say it, and it reaches the other desks as any column.
//  25  the return's outcome: OK is still the sheet's own answer; Damaged files the bike for Workshop (bike_reports); Out
//      of service takes it out of the fleet and names a rider it is held for.
//  26  Running late set by staff (srl_by / srl_at): a ⋯ tile on a waiting rider of today's session, a mark on the row,
//      in the Said-running-late filter, left out of Select all, gone at the check-in.
// All Supabase traffic is stubbed; the riders are invented.

const ksaDay = (ms: number) => new Date(ms + 3 * 3600e3).toISOString().slice(0, 10);
const TODAY = ksaDay(Date.now()), TOMORROW = ksaDay(Date.now() + 864e5);
const sess = (id: string, date: string, over: Record<string, unknown> = {}) => ({
  id, day: 'Sunday', session_date: date, capacity: 40, status: 'open', created_at: 1, location: 'JCC',
  bike_slots: '{"_time":"00:00 - 23:59","_total":40}', ...over,
});
// the new columns are on every row, as the database sends them after the migration
const bk = (id: string, sid: string, date: string, n: number, over: Record<string, unknown> = {}) => ({
  id, session_id: sid, session_day: 'Sunday', session_date: date, queue_num: n, name: `Rider ${id}`,
  phone: `05500000${String(n).padStart(2, '0')}`, customer_id: null, type_preference: 'Road', size: 'M', height: 178,
  status: 'waiting', paid: false, price: 75, registered_at: '2099-01-01T10:00:00Z',
  wa_by: null, wa_at: null, srl_by: null, srl_at: null, ...over,
});
type Row = Record<string, unknown>;
async function desk(page: Page, sessions: Row[], rows: Row[], fx: Row = {}, sid = 's1') {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.context().route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>chat</p>' }));
  await stubSupabase(page, { sessions, bikes: [], queue_entries: rows, customers: [], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('getQueue().length>0');
  await page.evaluate(`setStaffTab('queue');S.queueView='bookings';S.sfSession='${sid}';renderStaffQueue()`);
}
/** The PATCHes to queue_entries that carry `col`; each is written into the fixture's row, as the database would. */
const patchesOf = (page: Page, col: string, rows: Row[]) => {
  const out: Row[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'PATCH' || !/\/rest\/v1\/queue_entries/.test(r.url()) || !(r.postData() || '').includes(col)) return;
    const b = r.postDataJSON() as Row, id = (r.url().match(/[?&]id=eq\.([^&]+)/) || [])[1];
    out.push(b);
    const row = rows.find((x) => x.id === id); if (row) Object.assign(row, b);
  });
  return out;
};
const menuOf = (page: Page, id: string) => page.evaluate((i) => {
  return ((S._rowMenus || {})[i] || []).map((x: { run: string; g: string }) => [String(x.run || '').split('(')[0], x.g]);
}, id) as Promise<[string, string][]>;
const row = (page: Page, id: string) => page.locator(`#q-results [data-id="${id}"]`).first();

test.describe('@staff:bookings bkx 22: the WhatsApp mark', () => {
  test('opening the rider’s chat from the row records who and when; the icon and the ⋯ pop-up say it', async ({ page }) => {
    const rows = [bk('a', 's1', TODAY, 1), bk('b', 's1', TODAY, 2, { wa_by: 'Noura', wa_at: '2026-12-08T09:15:00Z' })];
    await desk(page, [sess('s1', TODAY)], rows);
    const patches = patchesOf(page, 'wa_at', rows);
    const wa = row(page, 'a').locator('a.rq-ccl[href*="wa.me"]').first();
    await expect(wa).not.toHaveClass(/rq-wad/);
    await expect(wa).toHaveAttribute('title', 'WhatsApp');
    // a booking another desk already messaged says so as it arrives
    const waB = row(page, 'b').locator('a.rq-ccl[href*="wa.me"]').first();
    await expect(waB).toHaveClass(/rq-wad/);
    await expect(waB).toHaveAttribute('title', /^Messaged · Noura · .*2026/);
    const pop = page.waitForEvent('popup');
    await wa.click();
    await (await pop).close();
    await expect.poll(() => patches.length).toBe(1);
    expect(patches[0]).toEqual({ wa_at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/), wa_by: 'Spec Staff' });
    const waA = row(page, 'a').locator('a.rq-ccl[href*="wa.me"]').first();
    await expect(waA).toHaveClass(/rq-wad/);
    await expect(waA).toHaveAttribute('title', /^Messaged · Spec Staff · /);
    await expect(waA).toHaveAttribute('aria-label', /^WhatsApp · Messaged · Spec Staff/);
    // no bar and no extra line: the mark is the icon's own
    await expect(page.locator('.toast')).toHaveCount(0);
    expect(await waA.evaluate((el) => getComputedStyle(el, '::after').width)).toBe('9px');
    // the ⋯ pop-up names it too (what a phone reads: no title there)
    await row(page, 'a').locator('.rq-more').first().click();
    await expect(page.locator('.row-sheet .rmt-wam')).toContainText('Messaged · Spec Staff');
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/bkx22-pop-${test.info().project.name}.png` });
  });

  test('a message sheet’s own opening marks the booking; another desk’s mark arrives live; no column, no write', async ({ page }) => {
    const rows = [bk('a', 's1', TODAY, 1), bk('b', 's1', TODAY, 2)];
    await desk(page, [sess('s1', TODAY)], rows);
    const patches = patchesOf(page, 'wa_at', rows);
    await page.evaluate(`_waLog('https://wa.me/966550000001',{t:'wa_turn',b:'a'})`); // what the reminder and offer sheets call
    await expect.poll(() => patches.length).toBe(1);
    await expect(row(page, 'a').locator('a.rq-ccl.rq-wad')).toHaveCount(1);
    // the live channel's row, merged: the other desk's name on this one
    await page.evaluate((r) => {
      // @ts-expect-error app globals
      window.__noWiden = false; _onRt({ table: 'queue_entries', eventType: 'UPDATE', new: { ...r, wa_by: 'Huda', wa_at: '2026-12-08T10:00:00Z' }, old: { id: 'b' } });
    }, rows[1]);
    await expect(row(page, 'b').locator('a.rq-ccl.rq-wad')).toHaveAttribute('title', /^Messaged · Huda · /);
    // a database before the migration: the page knows the table's columns and writes nothing
    await page.evaluate(`_qCols=['id','status','session_id']`);
    await page.evaluate(`_waLog('https://wa.me/966550000002',{b:'b'})`);
    await page.waitForTimeout(300);
    expect(patches.length).toBe(1);
  });
});

test.describe('@staff:bookings bkx 26: Running late, set by staff', () => {
  test('the tile is a waiting rider’s on today’s session only, under Status', async ({ page }) => {
    await desk(page, [sess('s1', TODAY), sess('s2', TOMORROW)], [
      bk('a', 's1', TODAY, 1),
      bk('in', 's1', TODAY, 2, { status: 'active', checked_in_at: new Date().toISOString() }),
      bk('wl', 's1', TODAY, 3, { status: 'waitlist', waitlist_num: 1 }),
      bk('t', 's2', TOMORROW, 1),
    ]);
    expect(await menuOf(page, 'a')).toContainEqual(['_srlToggle', 'st']);
    for (const id of ['in', 'wl']) expect((await menuOf(page, id)).map((x) => x[0])).not.toContain('_srlToggle');
    await page.evaluate(`S.sfSession='s2';renderStaffQueue()`);
    await expect(row(page, 't')).toBeVisible();
    expect((await menuOf(page, 't')).map((x) => x[0])).not.toContain('_srlToggle');
  });

  test('marking: one write, the row says it, the filter holds it, Select all leaves the rider out; again clears it', async ({ page }) => {
    const rows = [bk('a', 's1', TODAY, 1), bk('b', 's1', TODAY, 2), bk('c', 's1', TODAY, 3)];
    await desk(page, [sess('s1', TODAY)], rows);
    const patches = patchesOf(page, 'srl_at', rows);
    await row(page, 'a').locator('.rq-more').first().click();
    await page.locator('.row-sheet button', { hasText: 'Running late' }).first().click();
    await expect.poll(() => patches.length).toBe(1);
    expect(patches[0]).toEqual({ srl_at: expect.stringMatching(/^\d{4}-\d\d-\d\dT/), srl_by: 'Spec Staff' });
    const mark = row(page, 'a').locator('.rq-srl');
    await expect(mark).toHaveText(/Running late/);
    await expect(mark).toHaveAttribute('title', /^Running late · Spec Staff · /);
    await expect(row(page, 'b').locator('.rq-srl')).toHaveCount(0);
    expect(await page.locator('.toast').allTextContents()).toEqual([]); // said on the row, no bar
    if (process.env.SHOT_DIR) await row(page, 'a').screenshot({ path: `${process.env.SHOT_DIR}/bkx26-row-${test.info().project.name}.png` });
    // Select all: never the rider marked running late; their own box still takes them
    expect(await page.evaluate('_sfSelectable()')).toEqual(['b', 'c']);
    // the existing "Said running late" filter, offered here because a rider is marked (this night has no gathering time)
    expect(await page.evaluate(`(()=>{S.sfStatus='rlsaid';renderStaffQueue();return S._qOrder.slice();})()`)).toEqual(['a']);
    expect(await page.evaluate(`S.sfStatus`)).toBe('rlsaid'); // the option is there, so the pick stays
    await page.evaluate(`S.sfStatus='all';renderStaffQueue()`);
    // the tile now takes it back
    expect(await page.evaluate(`(S._rowMenus.a.find(x=>/^_srlToggle/.test(x.run))||{}).label.replace(/<svg[\\s\\S]*?<\\/svg>\\s*/,'')`)).toBe('Not running late');
    await page.evaluate(`_srlToggle('a')`);
    await expect.poll(() => patches.length).toBe(2);
    expect(patches[1]).toEqual({ srl_at: null, srl_by: null });
    await expect(row(page, 'a').locator('.rq-srl')).toHaveCount(0);
    expect(await page.evaluate('_sfSelectable()')).toEqual(['a', 'b', 'c']);
  });

  test('the mark is a waiting rider’s: a checked-in row shows none; before the column, nothing is written', async ({ page }) => {
    const at = new Date().toISOString();
    await desk(page, [sess('s1', TODAY)], [bk('a', 's1', TODAY, 1, { srl_at: at, srl_by: 'Noura' }), bk('b', 's1', TODAY, 2, { status: 'active', checked_in_at: at, srl_at: at, srl_by: 'Noura' })]);
    await expect(row(page, 'a').locator('.rq-srl')).toHaveAttribute('title', /^Running late · Noura · /);
    await expect(row(page, 'b').locator('.rq-srl')).toHaveCount(0);
    expect(await page.evaluate(`_srlOn(_qGet('b'))`)).toBe(false);
    // the check-in pop-up says it where the rider's own answer is said
    await page.evaluate(`showCheckinModal('a')`);
    await expect(page.locator('.rl-ci')).toContainText('Running late · Noura');
    // a database without the columns
    await page.evaluate(`_qCols=['id','status','session_id']`);
    const patches = patchesOf(page, 'srl_at', []);
    await page.evaluate(`_srlToggle('a')`);
    await page.waitForTimeout(300);
    expect(patches).toEqual([]);
  });
});

test.describe('@staff:bookings bkx 25: the return’s outcome', () => {
  const BIKE = { id: 'b1', name: 'Road 042', bike_number: 42, type: 'Road', size: 'M', status: 'in-use', colors: [], color_names: [] };
  const out = (over: Row = {}) => bk('e1', 's1', TODAY, 7, { name: 'Rider Seven', status: 'active', paid: true, price: 30, assigned_bike_id: 'b1', checked_in_at: new Date().toISOString(), ...over });
  async function fleet(page: Page, rows: Row[]) {
    const rpcs: Row[] = [], reports: Row[][] = [];
    page.on('request', (r) => {
      if (r.method() !== 'POST') return;
      if (/\/rest\/v1\/rpc\/staff_return/.test(r.url())) rpcs.push(r.postDataJSON());
      if (/\/rest\/v1\/bike_reports/.test(r.url())) reports.push(r.postDataJSON());
    });
    await desk(page, [sess('s1', TODAY)], rows, { bikes: [BIKE], 'rpc:staff_return': { ok: true, noop: false, bikes_freed: 1 } });
    await page.waitForFunction('getBikes().length>0');
    await page.evaluate("doReturn('e1')");
    await expect(page.locator('#return-modal')).toHaveCSS('display', 'flex');
    return { rpcs, reports, m: page.locator('#return-modal') };
  }
  const conds = '[role=group][aria-labelledby=ret-cond-lbl] button';

  test('OK is the sheet’s own answer: one tap returns the bike as before and files nothing', async ({ page }) => {
    const { rpcs, reports, m } = await fleet(page, [out()]);
    await expect(m.locator(conds)).toHaveText(['OK', 'Needs a check', 'Damaged', 'Out of service']); // the tick is drawn (UX round 2026-12-08), not a text glyph
    await expect(m.locator(conds + '[aria-pressed=true]')).toHaveText('OK');
    await m.locator('#ret-confirm').click();
    await expect.poll(() => rpcs.length).toBe(1);
    expect(rpcs[0]).toMatchObject({ p_booking_id: 'e1', p_return_condition: 'ok', p_notes: null });
    await page.waitForTimeout(300);
    expect(reports).toEqual([]);
  });

  test('Damaged goes to maintenance and is filed for Workshop with its note', async ({ page }) => {
    const { rpcs, reports, m } = await fleet(page, [out({ customer_id: 'c9' })]);
    await m.getByRole('button', { name: 'Damaged' }).click();
    await m.locator('#ret-notes').fill('bent derailleur');
    await m.locator('#ret-confirm').click();
    await expect.poll(() => rpcs.length).toBe(1);
    expect(rpcs[0]).toMatchObject({ p_return_condition: 'damaged', p_notes: 'bent derailleur' });
    await expect.poll(() => reports.length).toBe(1);
    expect(reports[0]).toEqual([{ bike_id: 'b1', booking_id: 'e1', customer_id: 'c9', session_id: 's1', fault: 'other', note: 'Return: damaged · bent derailleur' }]);
  });

  test('Out of service: the bike leaves the fleet with no report, and a rider it is held for is named first', async ({ page }) => {
    const { rpcs, reports, m } = await fleet(page, [out(), bk('h', 's1', TODAY, 9, { name: 'Next Rider', assigned_bike_id: 'b1' })]);
    await expect(m.locator('#ret-hint')).toHaveText('');
    await m.getByRole('button', { name: 'Out of service' }).click();
    await expect(m.locator('#ret-hint')).toContainText('maintenance');
    await expect(m.locator('#ret-hint .ret-held')).toContainText('Held for #9 Next Rider');
    if (process.env.SHOT_DIR) await m.screenshot({ path: `${process.env.SHOT_DIR}/bkx25-out-${test.info().project.name}.png` });
    await m.locator('#ret-notes').fill('recalled fork');
    await m.locator('#ret-confirm').click();
    await expect.poll(() => rpcs.length).toBe(1);
    expect(rpcs[0]).toMatchObject({ p_return_condition: 'damaged', p_notes: 'Out of service · recalled fork' });
    await page.waitForTimeout(300);
    expect(reports).toEqual([]);
    await expect(m).toBeHidden(); // the server's 'damaged' rule is what takes the bike out of the fleet (staff_return, in the same transaction)
  });

  test('Workshop’s Bike reports shows the picture of a report filed at a return', async ({ page }) => {
    await desk(page, [sess('s1', TODAY)], [out()], { bikes: [BIKE], bike_reports: [{ id: 5, created_at: new Date().toISOString(), bike_id: 'b1', booking_id: 'e1', customer_id: null, session_id: 's1', fault: 'other', note: 'Return: damaged · bent derailleur', status: 'open', resolved_at: null, resolved_by: null, updated_at: new Date().toISOString(), photo: 'https://example.com/p.jpg' }] });
    await page.route('https://example.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/jpeg', body: '' }));
    await page.evaluate(`setStaffTab('workshop')`);
    await page.locator('[data-ws-filter="reports"]').click();
    const r = page.locator('[data-br-id="5"]');
    await expect(r).toContainText('Return: damaged · bent derailleur');
    await expect(r.locator('a.wsr-ph')).toHaveAttribute('href', 'https://example.com/p.jpg');
  });
});

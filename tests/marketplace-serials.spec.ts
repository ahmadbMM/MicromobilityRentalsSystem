import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Stolen numbers (store-payments-11, migration 20261226021000): the list of frame and serial numbers known to be stolen, and
// a listing's number beside its photo with Match and No match. Every staff function is stubbed; the names are invented.
type Row = Record<string, unknown>;
const J = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const AT = '2099-01-10T09:00:00+00:00', PHOTO = `l11/${'e'.repeat(32)}.jpg`;
const listing = (o: Row = {}): Row => ({ id: 11, title: 'Trek Domane', status: 'live', hold_reason: null, seller_kind: 'private', customer_id: 'c1', customer_name: 'Sara Haddad', category: 'cycling-bike-road', city: 'jeddah', price: 6500, serial: 'WTU123456789',
  serial_photo: PHOTO, serial_ok_at: null, serial_ok_by: null, photos: [], facts: {}, declarations: {}, reports: [], events: [], updated_at: AT, published_at: AT, ...o });
type Db = { items: Row[]; l: Row; calls: { fn: string; body: Row }[]; absent?: boolean };

async function staff(page: Page, db: Db) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], site_content: [], market_categories: [] });
  await page.route(/\/storage\/v1\/object\/public\/market\//, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'image/png' }, body: PNG }));
  await page.route(/\/rest\/v1\/rpc\/staff_market_/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1], body = (route.request().postDataJSON() as Row) || {};
    db.calls.push({ fn, body });
    const ok = (v: unknown) => route.fulfill({ status: 200, headers: J, body: JSON.stringify(v) });
    const no = (message: string, code = 'P0001', status = 400) => route.fulfill({ status, headers: J, body: JSON.stringify({ code, message }) });
    if (fn === 'staff_market_mode') return ok('full');
    if (fn === 'staff_market_counts') return ok({ on: false, held: 0, reports: 0, shops_pending: 0, commission_due: 0, live: 1, checks: 0 });
    if (fn === 'staff_market_listings') return ok({ items: [{ ...db.l, photo: null, photos: 0, reports_open: 0 }], total: 1 });
    if (fn === 'staff_market_listing_get') return ok(db.l);
    if (fn === 'staff_market_listing_set') return no('MKT_STOLEN: this frame or serial number is on the list of stolen items.');
    if (fn.startsWith('staff_market_serial') && db.absent) return no('Could not find the function public.' + fn, 'PGRST202', 404);
    if (fn === 'staff_market_serials') {
      const q = String(body.p_q || '').toUpperCase(), items = db.items.filter((x) => !q || String(x.serial).includes(q));
      return ok({ items, total: items.length, waiting: db.l.serial_ok_by ? [] : [{ id: 11, title: db.l.title, status: db.l.status, serial: db.l.serial, serial_photo: PHOTO, updated_at: AT }] });
    }
    if (fn === 'staff_market_serial_set') {
      const x = body.p_action === 'add' ? { id: 9, serial: body.p_serial, source: 'desk', note: body.p_note, added_by: 'Spec Staff', added_at: AT, cleared_at: null, listings: [] } : db.items.find((i) => i.id === body.p_id)!;
      if (body.p_action === 'add') db.items.unshift(x); else Object.assign(x, { cleared_at: AT, cleared_by: 'Spec Staff' });
      return ok({ item: x, added: body.p_action === 'add', held: body.p_action === 'add' ? 1 : 0 });
    }
    if (fn === 'staff_market_serial_match') { const m = body.p_match; Object.assign(db.l, { serial_ok_at: m ? AT : null, serial_ok_by: m === null ? null : 'Spec Staff' }); return ok({ listing: db.l }); }
    return ok(null);
  });
  await unlockStaff(page);
  await page.goto('/marketplace');
  await waitForSb(page);
  await page.waitForFunction(`S.view==='staff'&&S.staffTab==='market'`);
  await expect(sec(page).locator('.mk-views')).toBeVisible();
}
const sec = (page: Page) => page.locator('#tab-market');
const pop = (page: Page) => page.locator('#mk-modal [role="dialog"]');
const tab = (page: Page) => sec(page).locator('[data-mkv="stolen"]');
const sent = (db: Db, fn: string) => db.calls.filter((c) => c.fn === fn).map((c) => c.body);
const flag = (o: Row = {}): Row => ({ id: 1, serial: 'ABC-1234', source: 'report', note: 'Reported by its owner', added_by: 'Spec Staff', added_at: AT, cleared_at: null, listings: [{ id: 11, title: 'Trek Domane', status: 'held', hold_reason: 'stolen' }], ...o });

test.describe('@staff:market Stolen numbers', () => {
  test('the list: a number put on, one taken off, a wrong one refused before it is sent, and search', async ({ page }) => {
    const db: Db = { items: [flag()], l: listing(), calls: [] };
    await staff(page, db);
    await expect(tab(page)).toContainText('1'); // one number still to compare with its photo
    await tab(page).click();
    await expect(page).toHaveURL(/\/marketplace\/stolen-numbers$/);
    await expect(sec(page)).toContainText('ABC-1234');
    await expect(sec(page)).toContainText('Reported by its owner');
    await sec(page).locator('#mk-sn-no').fill('a!');
    await sec(page).getByRole('button', { name: 'Add', exact: true }).click();
    await expect(sec(page).getByRole('alert')).toHaveText('4 to 40 letters, digits or dashes.');
    expect(sent(db, 'staff_market_serial_set')).toHaveLength(0);
    await sec(page).locator('#mk-sn-no').fill('xyz 98-76');
    await sec(page).locator('#mk-sn-note').fill('Shop window');
    await sec(page).getByRole('button', { name: 'Add', exact: true }).click();
    await expect.poll(() => sent(db, 'staff_market_serial_set')).toEqual([{ p_action: 'add', p_serial: 'XYZ98-76', p_id: null, p_note: 'Shop window' }]);
    await expect(sec(page).locator('.mk-sn', { hasText: 'XYZ98-76' })).toBeVisible();
    await expect(sec(page).locator('#mk-sn-no')).toHaveValue('');
    const r = sec(page).locator('.mk-sn', { hasText: 'ABC-1234' });
    await r.getByRole('button', { name: 'Take off the list' }).click();
    await expect.poll(() => sent(db, 'staff_market_serial_set').at(-1)).toEqual({ p_action: 'clear', p_serial: null, p_id: 1, p_note: null });
    await expect(r).toContainText('Taken off the list');
    await sec(page).locator('#mk-sn-q').fill('xyz');
    await expect(r).toHaveCount(0);
    expect(sent(db, 'staff_market_serials').at(-1)).toMatchObject({ p_q: 'xyz' });
  });

  test('a listing: the number beside its photo, No match, taken back, then Match', async ({ page }) => {
    const db: Db = { items: [], l: listing(), calls: [] };
    await staff(page, db);
    await page.evaluate('_mkOpen(11)');
    const p = pop(page).locator('.mk-sn-pair');
    await expect(p).toContainText('WTU123456789');
    await expect(p.locator('img')).toHaveAttribute('src', new RegExp('e'.repeat(32)));
    await p.getByRole('button', { name: 'No match' }).click();
    await expect(p.locator('.mk-chip')).toHaveText('No match');
    await p.getByRole('button', { name: 'Undo' }).click();
    await p.getByRole('button', { name: 'Match', exact: true }).click();
    await expect(p.locator('.mk-chip')).toHaveText('Match');
    expect(sent(db, 'staff_market_serial_match').map((b) => b.p_match)).toEqual([false, null, true]);
    expect(sent(db, 'staff_market_serial_match')[0]).toEqual({ p_listing: 11, p_match: false, p_serial: 'WTU123456789', p_photo: PHOTO, p_note: null });
  });

  test('held for a stolen number: said in words, and Release says why it cannot', async ({ page }) => {
    const db: Db = { items: [flag()], l: listing({ status: 'held', hold_reason: 'stolen', events: [{ id: 1, at: AT, action: 'hold', actor_kind: 'system', actor: '', detail: { reason: 'stolen' } }, { id: 2, at: AT, action: 'serial_no', actor_kind: 'staff', actor: 'Spec Staff', detail: {} }] }), calls: [] };
    await staff(page, db);
    await page.evaluate('_mkOpen(11)');
    await expect(pop(page).locator('.mk-tags')).toContainText('Number on the stolen list');
    await expect(pop(page).locator('.mk-tl')).toContainText('No match');
    await pop(page).getByRole('button', { name: 'Release' }).click();
    await expect(page.locator('#toast-container')).toContainText('Take it off the list first');
  });

  test('a database before it: no view, and the address opens the listings', async ({ page }) => {
    await staff(page, { items: [], l: listing({ serial_photo: undefined }), calls: [], absent: true });
    await expect(tab(page)).toHaveCount(0);
    await page.evaluate(`_mkOpen(11)`);
    await expect(pop(page)).toContainText('WTU123456789');
    await expect(pop(page).locator('.mk-sn-pair')).toHaveCount(0);
  });
});

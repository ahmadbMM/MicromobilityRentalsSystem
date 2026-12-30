import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Merch > Releases (the user, 2026-12-30: "add a new feature in merch to add something to a session for a release and in
// that release is specific sizes and if there were quantities for each size and colors and prices and then staff can add
// people to it with the amount and price for each customer and it gets linked to the customer and so we know who took
// what and when and create visualizations and reports for it"; migration 20261230170000). The five functions are stood
// in for here as the migration answers them.

const J = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
type Row = Record<string, unknown>;
type Item = { id: number; item: string; color: string; size: string; qty: number | null; price: number };
type Take = { id: number; item_id: number; customer_id: string; name: string; phone: string; qty: number; price: number; note: string | null; taken_at: string; taken_by: string; void_at: string | null; void_by: string | null };
type Rel = { id: number; name: string; session_id: string | null; session_date: string | null; session_title: string | null; note: string | null; closed: boolean; created_by: string; created_at: string; items: Item[]; takes: Take[] };
type Db = { rel: Rel[]; calls: { fn: string; body: Row }[]; seq: number; short?: boolean };
// Tomorrow in Riyadh: a ride the editor offers whatever the hour the suite runs at.
const DAY = new Date(Date.now() + 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const PEOPLE = [{ id: 'c1', name: 'Lina Haddad', phone: '+966550000001', email: 'lina@example.com' }, { id: 'c2', name: 'Omar Saleh', phone: '+966550000002', email: 'omar@example.com' },
  { id: 'c3', name: 'Noura Faisal', phone: '+966550000003', email: 'noura@example.com' }];
const BOOK = (n: number, o: Row = {}) => ({ id: 'q' + n, session_id: DAY, session_day: 'Saturday', session_date: DAY, queue_num: n, name: PEOPLE[n - 1].name, phone: PEOPLE[n - 1].phone,
  customer_id: 'c' + n, type_preference: 'Road', size: 'M', status: 'waiting', paid: false, price: 75, registered_at: DAY + 'T10:00:00Z', ...o });
const used = (r: Rel, iid: number, but?: number | null) => r.takes.filter((k) => k.item_id === iid && !k.void_at && k.id !== but).reduce((n, k) => n + k.qty, 0);
const calls = (db: Db, fn: string) => db.calls.filter((c) => c.fn === fn);
async function relDb(page: Page, db: Db) {
  await page.route(/\/rest\/v1\/rpc\/staff_merch_release(s|_save|_take|_void|_delete)\b/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1];
    let b: Row = {};
    try { b = route.request().postDataJSON() as Row; } catch { /* no body */ }
    db.calls.push({ fn, body: b });
    const ok = (v: unknown) => route.fulfill({ status: 200, headers: J, body: JSON.stringify(v) });
    const bad = (m: string) => route.fulfill({ status: 400, headers: J, body: JSON.stringify({ code: '22023', message: m }) });
    if (fn === 'staff_merch_releases') return ok(db.rel);
    if (fn === 'staff_merch_release_save') {
      let r = db.rel.find((x) => x.id === b.p_id);
      if (!r) { r = { id: ++db.seq, name: '', session_id: null, session_date: null, session_title: null, note: null, closed: false, created_by: 'Spec Staff', created_at: new Date().toISOString(), items: [], takes: [] }; db.rel.unshift(r); }
      Object.assign(r, { name: b.p_name, session_id: b.p_session, session_date: b.p_session ? DAY : null, note: b.p_note, closed: b.p_closed == null ? r.closed : b.p_closed });
      if (b.p_items == null) return ok({ ok: true, id: r.id });
      const L = b.p_items as Row[], keys = L.map((i) => [i.item, i.color, i.size].join('|'));
      if (new Set(keys).size !== keys.length) return bad('MRL_DUP');
      if (r.items.some((i) => !L.some((x) => x.id === i.id) && r!.takes.some((k) => k.item_id === i.id))) return bad('MRL_USED');
      r.items = L.map((i) => ({ id: (i.id as number) || ++db.seq, item: String(i.item), color: String(i.color), size: String(i.size), qty: i.qty === '' ? null : Number(i.qty), price: Number(i.price) }));
      return ok({ ok: true, id: r.id });
    }
    if (fn === 'staff_merch_release_take') {
      const r = db.rel.find((x) => x.id === b.p_release), it = r?.items.find((i) => i.id === b.p_item), c = PEOPLE.find((p) => p.id === b.p_customer);
      if (!r) return ok({ ok: false, error: 'gone' });
      if (r.closed) return ok({ ok: false, error: 'closed' });
      if (!it) return ok({ ok: false, error: 'item' });
      if (!c) return ok({ ok: false, error: 'customer' });
      const u = used(r, it.id, b.p_id as number | null) + (db.short ? 99 : 0);
      if (it.qty != null && u + Number(b.p_qty) > it.qty) return ok({ ok: false, error: 'stock', left: Math.max(0, it.qty - u) });
      const row = { item_id: it.id, customer_id: c.id, name: c.name, phone: c.phone, qty: Number(b.p_qty), price: Number(b.p_price), note: (b.p_note as string) ?? null };
      const old = r.takes.find((k) => k.id === b.p_id);
      if (old) { Object.assign(old, row); return ok({ ok: true, id: old.id }); }
      const id = ++db.seq;
      r.takes.unshift({ id, ...row, taken_at: '2026-12-30T07:15:00Z', taken_by: 'Spec Staff', void_at: null, void_by: null });
      return ok({ ok: true, id });
    }
    if (fn === 'staff_merch_release_void') {
      const k = db.rel.flatMap((r) => r.takes).find((x) => x.id === b.p_id);
      if (!k) return ok({ ok: false, error: 'gone' });
      k.void_at = b.p_back ? null : '2026-12-30T08:00:00Z'; k.void_by = b.p_back ? null : 'Spec Staff';
      return ok({ ok: true });
    }
    const r = db.rel.find((x) => x.id === b.p_id);
    if (r?.takes.length) return ok({ ok: false, error: 'used' });
    db.rel = db.rel.filter((x) => x.id !== b.p_id);
    return ok({ ok: true });
  });
}
const REL = (o: Partial<Rel> = {}): Rel => ({ id: 1, name: 'Winter jersey', session_id: DAY, session_date: DAY, session_title: null, note: null, closed: false, created_by: 'Spec Staff', created_at: '2026-12-29T10:00:00Z',
  items: [{ id: 11, item: 'Jersey', color: 'Black', size: 'M', qty: 2, price: 150 }, { id: 12, item: 'Jersey', color: 'Black', size: 'L', qty: null, price: 150 }, { id: 13, item: 'Jersey', color: 'White', size: 'M', qty: 5, price: 160 }], takes: [], ...o });
const TAKE = (id: number, n: number, item_id: number, o: Partial<Take> = {}): Take => ({ id, item_id, customer_id: 'c' + n, name: PEOPLE[n - 1].name, phone: PEOPLE[n - 1].phone, qty: 1, price: 150, note: null,
  taken_at: '2026-12-29T16:30:00Z', taken_by: 'Spec Staff', void_at: null, void_by: null, ...o });
async function open(page: Page, db: Db) {
  await stubSupabase(page, { sessions: [{ id: DAY, session_date: DAY, day: 'Saturday', status: 'open', capacity: 20, created_at: 1 }], queue_entries: [BOOK(1), BOOK(2), BOOK(3, { status: 'cancelled' })], bikes: [], customers: PEOPLE, site_content: [] });
  await relDb(page, db);
  await unlockStaff(page);
  await page.goto('/merch-orders');
  await waitForSb(page);
  await page.waitForFunction(`S.view==='staff'&&S.staffTab==='merch'`);
  await page.locator('#tab-merch .mrc-seg .filter-pill', { hasText: 'Releases' }).click();
}
const tab = (page: Page) => page.locator('#tab-merch');
const dlg = (page: Page) => page.locator('#print-opts-modal .mrl-box');
const said = (page: Page) => page.locator('#err-bar-el, .toast').first();

test.describe('@staff:merch Merch > Releases', () => {
  test('a new release: its name, its session, and an item in its colours and sizes with a count and a price', async ({ page }) => {
    const db: Db = { rel: [], calls: [], seq: 100 };
    await open(page, db);
    await expect(tab(page)).toContainText('No releases yet');
    await tab(page).locator('.mrl-new').click();
    await dlg(page).locator('#mrl-e-name').fill('Winter jersey');
    await page.evaluate(`(()=>{const s=document.getElementById('mrl-e-sess');s.value=${JSON.stringify(DAY)};s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await dlg(page).locator('#mrl-g-item').fill('Jersey');
    await dlg(page).locator('#mrl-g-colors').fill('Black, White');
    await dlg(page).locator('#mrl-g-sizes').fill('M, L');
    // a count for each size: a box a size, as the sizes are typed
    await expect(dlg(page).locator('#mrl-g-qs input')).toHaveCount(2);
    await dlg(page).locator('[data-mrl-gq="M"]').fill('2');
    await dlg(page).locator('[data-mrl-gq="L"]').fill('9');
    await dlg(page).locator('#mrl-g-price').fill('150');
    await dlg(page).locator('.mrl-gen-add').click();
    await expect(dlg(page).locator('.mrl-etbl tbody tr')).toHaveCount(4);
    // the same again adds nothing; one row's count emptied = not counted; one row taken out
    await dlg(page).locator('#mrl-g-item').fill('Jersey');
    await dlg(page).locator('#mrl-g-colors').fill('Black');
    await dlg(page).locator('.mrl-gen-add').click();
    await expect(said(page)).toContainText('on the list already');
    await expect(dlg(page).locator('.mrl-etbl tbody tr')).toHaveCount(4);
    await dlg(page).locator('tr[data-mrl-row="1"] input[aria-label="Count"]').fill('');
    await dlg(page).locator('tr[data-mrl-row="3"] .mrl-e-rm').click();
    await expect(dlg(page).locator('.mrl-etbl tbody tr')).toHaveCount(3);
    await dlg(page).locator('.mrl-e-save').click();
    await expect.poll(() => calls(db, 'staff_merch_release_save').length).toBe(1);
    expect(calls(db, 'staff_merch_release_save')[0].body).toEqual({ p_id: null, p_name: 'Winter jersey', p_session: DAY, p_note: null, p_closed: null, p_items: [
      { id: null, item: 'Jersey', color: 'Black', size: 'M', qty: '2', price: '150' }, { id: null, item: 'Jersey', color: 'Black', size: 'L', qty: '', price: '150' },
      { id: null, item: 'Jersey', color: 'White', size: 'M', qty: '2', price: '150' }] });
    // saved: the release is open on the page, with its session
    await expect(dlg(page)).toHaveCount(0);
    await expect(tab(page).locator('.mrl-one .mrl-name')).toContainText('Winter jersey');
    await expect(tab(page).locator('.mrl-one .mrl-sess')).toContainText('Session');
    await expect(tab(page).locator('.mrl-one')).toContainText('Nobody took anything yet');
  });

  test('a person is added: the session’s riders are offered, the item, how many and their own price; the count is kept', async ({ page }) => {
    const db: Db = { rel: [REL()], calls: [], seq: 100 };
    await open(page, db);
    await tab(page).locator('.mrl-card .mrl-open').click();
    await tab(page).locator('.mrl-add').click();
    // the session's riders who did not cancel, before anything is typed
    await expect(dlg(page).locator('.mrl-t-head')).toContainText('Riders of this session · 2');
    await expect(dlg(page).locator('.mrl-t-hit')).toHaveCount(2);
    // any account by what is typed
    await dlg(page).locator('#mrl-t-q').fill('noura');
    await expect(dlg(page).locator('.mrl-t-hit')).toHaveCount(1);
    await dlg(page).locator('#mrl-t-q').fill('');
    await dlg(page).locator('.mrl-t-hit[data-cust="c1"]').click();
    await dlg(page).locator('#mrl-t-item').selectOption('11');
    await expect(dlg(page).locator('#mrl-t-price')).toHaveValue('150'); // the item's price, until staff write this person's
    await dlg(page).locator('.mrl-qty button').last().click();
    await expect(dlg(page).locator('#mrl-t-qty')).toHaveValue('2');
    await dlg(page).locator('#mrl-t-price').fill('120');
    await expect(dlg(page).locator('#mrl-t-sum')).toHaveText('SAR 240');
    await dlg(page).locator('#mrl-t-note').fill('Paid cash');
    await dlg(page).locator('.mrl-t-more').click();
    await expect.poll(() => calls(db, 'staff_merch_release_take').length).toBe(1);
    expect(calls(db, 'staff_merch_release_take')[0].body).toEqual({ p_release: 1, p_item: 11, p_customer: 'c1', p_qty: 2, p_price: 120, p_note: 'Paid cash', p_id: null });
    // Save and add the next person: the dialog is back on the person, Lina marked, the black M gone (2 of 2 given)
    await expect(dlg(page).locator('.mrl-t-hit[data-cust="c1"] .mrl-took')).toHaveText('Took one');
    await dlg(page).locator('.mrl-t-hit[data-cust="c2"]').click();
    await expect(dlg(page).locator('#mrl-t-item option[value="11"]')).toBeDisabled();
    await expect(dlg(page).locator('#mrl-t-item option[value="11"]')).toContainText('none left');
    await expect(dlg(page).locator('#mrl-t-item option[value="13"]')).toContainText('5 left');
    // the server is the one that counts: taken by another desk meanwhile is said with what is left
    db.short = true;
    await dlg(page).locator('#mrl-t-item').selectOption('13');
    await dlg(page).locator('.mrl-t-save').click();
    await expect(said(page)).toContainText('Only 0 left');
    db.short = false;
    await dlg(page).locator('.mrl-t-save').click();
    await expect(dlg(page)).toHaveCount(0);
    // the page: who, what, how many at what price, when and by whom
    const rows = tab(page).locator('.mrl-row');
    await expect(rows).toHaveCount(2);
    const lina = tab(page).locator('.mrl-row', { hasText: 'Lina Haddad' });
    await expect(lina).toContainText('2 × Jersey · Black · M');
    await expect(lina.locator('.mrl-amt')).toContainText('SAR 240');
    await expect(lina.locator('.mrl-amt')).toContainText('2 × SAR 120');
    await expect(lina).toContainText('Spec Staff');
    await expect(lina).toContainText('Paid cash');
    await expect(tab(page).locator('.mrl-tile').nth(0)).toHaveText(/^3\s*Given$/); // one size is not counted, so no "/ count" here
    await expect(tab(page).locator('.mrl-tile').nth(1)).toContainText('2');
    await expect(tab(page).locator('.mrl-tile').nth(2)).toContainText('SAR 400');
    await expect(tab(page).locator('.mrl-tile').nth(3)).toContainText('4');
  });

  test('a take is changed, taken back on a second tap and put back; Stock, Charts and Find a person read the same takes', async ({ page }) => {
    const db: Db = { rel: [REL({ takes: [TAKE(21, 1, 11, { qty: 2 }), TAKE(22, 2, 13, { price: 160, taken_at: '2026-12-30T07:10:00Z' })] }), REL({ id: 2, name: 'Caps', session_id: null, session_date: null, items: [{ id: 31, item: 'Cap', color: '', size: '', qty: null, price: 40 }], takes: [TAKE(41, 1, 31, { price: 40 })] })], calls: [], seq: 100 };
    await open(page, db);
    // Find a person, over every release
    await tab(page).locator('#mrl-who').fill('lina');
    const p = tab(page).locator('.mrl-person');
    await expect(p).toHaveCount(1);
    await expect(p.locator('.mrc-lines li')).toHaveCount(2);
    await expect(p.locator('.mrl-amt')).toContainText('SAR 340');
    await p.locator('.mrl-link', { hasText: 'Winter jersey' }).click();
    // changed
    const lina = tab(page).locator('.mrl-row[data-mrl-take="21"]');
    await lina.locator('.mrl-edit').click();
    await dlg(page).locator('#mrl-t-qty').fill('1');
    await dlg(page).locator('.mrl-t-save').click();
    await expect.poll(() => calls(db, 'staff_merch_release_take').length).toBe(1);
    expect(calls(db, 'staff_merch_release_take')[0].body).toMatchObject({ p_id: 21, p_qty: 1, p_customer: 'c1', p_item: 11 });
    await expect(lina).toContainText('1 × Jersey · Black · M');
    // Stock: given / count per size, a size not counted reads its number alone
    await tab(page).locator('[data-mrl-tab="stock"]').click();
    const st = tab(page).locator('.mrl-stock tbody tr');
    await expect(st).toHaveCount(2);
    await expect(st.nth(0)).toContainText('Jersey · Black');
    await expect(st.nth(0).locator('td').nth(0)).toContainText('1 /');
    await expect(st.nth(0).locator('[data-mrl-s="11"]')).toHaveValue('2');
    await expect(st.nth(0).locator('[data-mrl-s="12"]')).toHaveValue(''); // not counted
    await expect(st.nth(1).locator('[data-mrl-s="13"]')).toHaveValue('5');
    // the counts are typed in the grid, a size at a time, and saved together
    await st.nth(0).locator('[data-mrl-s="11"]').fill('6');
    await st.nth(0).locator('[data-mrl-s="12"]').fill('4');
    expect(await page.evaluate(`_mrlSDirty()`)).toBe(true);
    await tab(page).locator('.mrl-s-save').click();
    await expect.poll(() => calls(db, 'staff_merch_release_save').length).toBe(1);
    expect(calls(db, 'staff_merch_release_save')[0].body).toMatchObject({ p_id: 1, p_closed: null, p_items: [
      { id: 11, item: 'Jersey', color: 'Black', size: 'M', qty: '6', price: '150' }, { id: 12, item: 'Jersey', color: 'Black', size: 'L', qty: '4', price: '150' },
      { id: 13, item: 'Jersey', color: 'White', size: 'M', qty: '5', price: '160' }] });
    await expect(st.nth(0).locator('td').last()).toContainText('1 / 10');
    await expect(tab(page).locator('.mrl-tile').nth(0)).toHaveText(/^2\s*\/ 15\s*Given$/);
    // Charts: the session's riders who took something, by size, by colour, by day
    await tab(page).locator('[data-mrl-tab="charts"]').click();
    const ch = tab(page).locator('.mrl-chart');
    await expect(ch.filter({ hasText: 'Session riders who took something' })).toContainText('2 / 2 · 100%');
    await expect(ch.filter({ hasText: 'By size' }).locator('.mrl-bar-row')).toHaveCount(1);
    await expect(ch.filter({ hasText: 'By colour' }).locator('.mrl-bar-row')).toHaveCount(2);
    await expect(ch.filter({ hasText: 'By day' }).locator('.mrl-bar-row')).toHaveCount(2);
    expect(await ch.filter({ hasText: 'By size' }).locator('.mrl-bar > span').evaluate((el) => getComputedStyle(el).width)).not.toBe('0px');
    // taken back: a second tap; it leaves every figure, stays on show behind its button, and can be put back
    await tab(page).locator('[data-mrl-tab="people"]').click();
    await lina.locator('.mrl-void').click();
    await expect(lina.locator('.mrl-void')).toHaveText('Take back?');
    expect(calls(db, 'staff_merch_release_void')).toHaveLength(0);
    await lina.locator('.mrl-void').click();
    await expect.poll(() => calls(db, 'staff_merch_release_void').length).toBe(1);
    expect(calls(db, 'staff_merch_release_void')[0].body).toEqual({ p_id: 21, p_back: false });
    await expect(tab(page).locator('.mrl-row')).toHaveCount(1);
    await expect(tab(page).locator('.mrl-tile').nth(0)).toHaveText(/^1\s*\/ 15\s*Given$/);
    await tab(page).locator('.mrl-voids-btn').click();
    await expect(lina).toContainText('Taken back by Spec Staff');
    await lina.locator('.mrl-back').click();
    await expect.poll(() => calls(db, 'staff_merch_release_void').length).toBe(2);
    expect(calls(db, 'staff_merch_release_void')[1].body).toEqual({ p_id: 21, p_back: true });
    await expect(tab(page).locator('.mrl-tile').nth(0)).toHaveText(/^2\s*\/ 15\s*Given$/);
  });

  test('closed, nobody is added; a release someone took from is not deleted; the file says who took what and when; read-only reads', async ({ page }) => {
    const db: Db = { rel: [REL({ takes: [TAKE(21, 1, 11, { qty: 2, note: 'Paid cash' })] }), REL({ id: 2, name: 'Caps', items: [], takes: [] })], calls: [], seq: 100 };
    await open(page, db);
    await tab(page).locator('.mrl-card[data-mrl="1"] .mrl-open').click();
    await expect(tab(page).locator('.mrl-del')).toHaveCount(0);
    const [c] = await Promise.all([page.waitForEvent('download'), tab(page).locator('.mrl-csv').click()]);
    expect(c.suggestedFilename()).toMatch(/^merch-release-Winter-jersey_\d{4}-\d\d-\d\d\.csv$/);
    const csv = readFileSync((await c.path())!, 'utf8').split('\n');
    expect(csv[0]).toContain('No.,Name,Phone,Item,Colour,Size,Qty,Price of one,Total,When,By,Note');
    expect(csv[1]).toContain('Lina Haddad');
    expect(csv[1]).toContain('Jersey,Black,M,2,150,300');
    expect(csv[1]).toContain('Spec Staff,Paid cash');
    const [x] = await Promise.all([page.waitForEvent('download'), tab(page).locator('.mrl-xlsx').click()]);
    expect(x.suggestedFilename()).toMatch(/\.xlsx$/);
    await tab(page).locator('.mrl-shut').click();
    await expect.poll(() => calls(db, 'staff_merch_release_save').length).toBe(1);
    expect(calls(db, 'staff_merch_release_save')[0].body).toMatchObject({ p_id: 1, p_closed: true, p_items: null }); // the items are left as they are
    await expect(tab(page).locator('.mrl-one .mrl-pill').first()).toHaveText('Closed');
    await expect(tab(page).locator('.mrl-add')).toHaveCount(0);
    await expect(tab(page).locator('.mrl-row .mrl-edit')).toHaveCount(0);
    // an empty release goes on a second tap
    await tab(page).locator('.mrl-backbtn').click();
    await tab(page).locator('.mrl-card[data-mrl="2"] .mrl-open').click();
    await tab(page).locator('.mrl-del').click();
    await expect(tab(page).locator('.mrl-del')).toHaveText('Delete for good?');
    await tab(page).locator('.mrl-del').click();
    await expect.poll(() => calls(db, 'staff_merch_release_delete').length).toBe(1);
    await expect(tab(page).locator('.mrl-card')).toHaveCount(1);
    // a read-only account: no New release, no Add person, no Edit
    await page.evaluate(`window._editOk=()=>false;renderMerch()`);
    await expect(tab(page).locator('.mrl-new')).toHaveCount(0);
    await tab(page).locator('.mrl-card .mrl-open').click();
    await expect(tab(page).locator('.mrl-add, .mrl-editbtn, .mrl-shut, .mrl-void')).toHaveCount(0);
    await expect(tab(page).locator('.mrl-row')).toHaveCount(1);
  });

  test('Reports has a card that opens Merch on Releases; a database without the functions says so', async ({ page }) => {
    const db: Db = { rel: [REL()], calls: [], seq: 100 };
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: PEOPLE, site_content: [],
      'rpc:staff_merch_releases': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.staff_merch_releases in the schema cache' } } });
    await unlockStaff(page);
    await page.goto('/merch-orders');
    await waitForSb(page);
    await page.waitForFunction(`S.view==='staff'&&S.staffTab==='merch'`);
    await page.locator('#tab-merch .mrc-seg .filter-pill', { hasText: 'Releases' }).click();
    await expect(tab(page)).toContainText('Releases are not on this database yet');
    await relDb(page, db);
    expect(await page.evaluate(`_rp2Cat().some(c=>c[0]==='merchrel'&&c[3]==='merch')`)).toBe(true);
    await page.evaluate(`S._mrlAt=0;_mrcV().tab='orders';_rp2Cat().find(c=>c[0]==='merchrel')[5]()`);
    await expect(tab(page).locator('.mrl-card')).toHaveCount(1);
  });
});

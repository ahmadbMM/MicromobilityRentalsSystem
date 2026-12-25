import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Custom bikes (2026-12-01, migration 20261201235500): the website's custom bike designer sends a rider's design
// through custom_bike_request; staff read and work the requests in the section Custom bikes (/custom-bikes, in Money
// after the Store, from the Sales right). The two staff functions are stubbed here as the migration answers them:
// staff_custom_bike_list(p_status) = the rows, newest first, each with ref; staff_custom_bike_set(p_id, p_status,
// p_note) = {ok, row} (null keeps the status or the note, '' clears the note).

const J = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
type Row = Record<string, unknown>;
type Call = { fn: string; body: Row };
type Db = { items: Row[]; calls: Call[]; absent?: boolean };
const R = (id: number, o: Row = {}): Row => ({
  id, ref: 'CB-' + String(id).padStart(4, '0'), customer_id: null, name: 'Huda Saleh', phone: '+966551234567', notes: 'Please call after five.', lang: 'en',
  model: 'da54', code: 'eyJ2IjoxfQ.abc_DEF-' + id, design: { v: 1 },
  factory: [{ k: 'Frame colour', v: 'Gloss red', p: 0, pantone: 'PANTONE 186 C' }, { k: 'Groupset', v: 'Shimano 105 Di2', p: 4200.5 }, { k: 'Frameset', v: 'DA54, size 54', p: 9000 }],
  shop: [{ k: 'Pedals', v: 'Look Keo Classic', p: 350 }, { k: 'Bottle cage', v: 'Carbon, black', p: 120 }],
  factory_total: 13200.5, shop_total: 470, status: 'new', staff_note: null,
  created_at: '2026-12-01T18:30:00Z', updated_at: '2026-12-01T18:30:00Z', updated_by: 'website', ...o });
async function staffDb(page: Page, db: Db) {
  await page.route(/\/rest\/v1\/rpc\/staff_custom_bike_/, async (route) => {
    const fn = /rpc\/(\w+)/.exec(route.request().url())![1];
    let body: Row = {};
    try { body = route.request().postDataJSON() as Row; } catch { /* none */ }
    db.calls.push({ fn, body });
    if (db.absent) {
      return route.fulfill({ status: 404, headers: J, body: JSON.stringify({ code: 'PGRST202', message: `Could not find the function public.${fn} in the schema cache`, details: null, hint: null }) });
    }
    const ok = (v: unknown) => route.fulfill({ status: 200, headers: J, body: JSON.stringify(v) });
    if (fn === 'staff_custom_bike_list') return ok(db.items.filter((x) => !body.p_status || x.status === body.p_status));
    const x = db.items.find((y) => y.id === body.p_id);
    if (!x) return ok({ ok: false, error: 'gone' });
    if (body.p_status) x.status = body.p_status;
    if (body.p_note != null) x.staff_note = body.p_note || null;
    x.updated_by = 'Spec Staff'; x.updated_at = '2026-12-02T09:00:00Z';
    return ok({ ok: true, row: x });
  });
}
const calls = (db: Db, fn: string) => db.calls.filter((c) => c.fn === fn);
async function staff(page: Page, db: Db, init: Record<string, string> = {}) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], site_content: [] });
  await staffDb(page, db);
  await unlockStaff(page);
  await page.addInitScript((o) => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, init);
  await page.goto('/custom-bikes');
  await waitForSb(page);
  await page.waitForFunction(`S.view==='staff'&&S.staffTab==='custombikes'`);
}
const tab = (page: Page) => page.locator('#tab-custombikes');
const card = (page: Page, id: number) => tab(page).locator(`.cbk-row[data-cbk="${id}"]`);

test.describe('@staff:custombikes the section', () => {
  test('the list: a card per request, the totals and their sum, the mobile as a WhatsApp link, the rail’s number, the status filter behind Filters', async ({ page }) => {
    const db: Db = { items: [R(3, { name: 'Omar Khalid', phone: '+447911123456', shop: [], shop_total: 0, notes: null }), R(2, { status: 'quoted', staff_note: 'Quote sent on WhatsApp' }), R(1)], calls: [] };
    await staff(page, db);
    await expect(page).toHaveURL(/\/store\/custom-bikes$/); // a view of the Store since 2026-12-08: the old /custom-bikes opens it there
    await expect(tab(page).locator('h1.page-title')).toHaveText('Custom bikes');
    await expect(tab(page).locator('.cbk-row')).toHaveCount(3);
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="custombikes"]')).toHaveCount(0); // no rail button of its own: the Store's is lit and carries its number
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="store"]')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="store"] .tab-badge')).toHaveText('2'); // the new ones
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="store"] .tab-badge')).toHaveAttribute('title', 'Custom bikes: 2 new');
    await expect(tab(page).locator('.sec-fold [data-fold-tab="custombikes"]')).toHaveText('Custom bikes 2');
    // a card: reference, name, when it came (Riyadh: 18:30 UTC is 21:30), the status, the mobile, the two totals and their sum
    const c1 = card(page, 1);
    await expect(c1.locator('.cbk-ref')).toHaveText('CB-0001');
    await expect(c1.locator('.ca-name')).toContainText('Huda Saleh');
    await expect(c1.locator('.ca-when')).toContainText('21:30');
    await expect(c1.locator('.cbk-pill')).toHaveText('New');
    await expect(c1.locator('a.cbk-wa')).toHaveAttribute('href', 'https://wa.me/966551234567');
    await expect(c1.locator('a.cbk-wa')).toHaveAttribute('target', '_blank');
    await expect(c1.locator('a.cbk-wa')).toContainText('+966 55 123 4567');
    await expect(c1.locator('.ca-kv').nth(1)).toHaveText(/Factory order\s*SAR 13,200.50/);
    await expect(c1.locator('.ca-kv').nth(2)).toHaveText(/MicroMobility order\s*SAR 470/);
    await expect(c1.locator('.ca-kv').nth(3)).toHaveText(/Total\s*SAR 13,670.50/);
    await expect(card(page, 2).locator('.cbk-pill')).toHaveText('Quoted');
    await expect(card(page, 3).locator('a.cbk-wa')).toHaveAttribute('href', 'https://wa.me/447911123456');
    // no filter is open until Filters is pressed; the status filter narrows the list and the button counts it
    await expect(tab(page).locator('#fm-cbk')).not.toHaveClass(/open/);
    await tab(page).locator('[aria-controls="fm-cbk"]').click();
    await expect(tab(page).locator('#fm-cbk select[aria-label="Status"] option')).toHaveText(['All', 'New', 'Contacted', 'Quoted', 'Ordered', 'Delivered', 'Cancelled']);
    await tab(page).locator('#fm-cbk select[aria-label="Status"]').selectOption('quoted');
    await expect(tab(page).locator('.cbk-row')).toHaveCount(1);
    await expect(card(page, 2)).toBeVisible();
    await expect(tab(page).locator('[aria-controls="fm-cbk"]')).toContainText('(1)');
    await tab(page).locator('#fm-cbk select[aria-label="Status"]').selectOption('delivered');
    await expect(tab(page).locator('.cbk-row')).toHaveCount(0);
    await expect(tab(page).locator('#cbk-list')).toContainText('No request matches.');
    await tab(page).locator('#fm-cbk select[aria-label="Status"]').selectOption('');
    await expect(tab(page).locator('.cbk-row')).toHaveCount(3);
    // search: a reference, a name, a mobile typed the local way
    const q = async (v: string) => { await page.evaluate(`_cbkQ(${JSON.stringify(v)})`); };
    await q('cb-0002'); await expect(tab(page).locator('.cbk-row')).toHaveCount(1);
    await q('omar'); await expect(card(page, 3)).toBeVisible(); await expect(tab(page).locator('.cbk-row')).toHaveCount(1);
    await q('0551234567'); await expect(tab(page).locator('.cbk-row')).toHaveCount(2);
    await q('');
    // no bar at the foot, and nothing but labels and controls under the title
    await expect(tab(page).locator('.page-sub')).toHaveCount(0);
  });

  test('Details: the factory order and the MicroMobility order apart, the Pantone code on its line, the customer’s note', async ({ page }) => {
    const db: Db = { items: [R(2, { shop: [], shop_total: 0, notes: null }), R(1)], calls: [] };
    await staff(page, db);
    const c1 = card(page, 1);
    await expect(c1.locator('.cbk-det')).toHaveCount(0);
    await c1.locator('.cbk-open').click();
    await expect(c1.locator('.cbk-open')).toHaveAttribute('aria-expanded', 'true');
    await expect(c1.locator('.cbk-open')).toHaveText('Hide details');
    const fac = c1.locator('.cbk-grp.cbk-fac'), shop = c1.locator('.cbk-grp.cbk-shop');
    await expect(fac.locator('.cbk-gh')).toHaveText(/Factory order\s*SAR 13,200.50/);
    await expect(fac.locator('tr')).toHaveCount(3);
    await expect(fac.locator('tr').nth(0)).toHaveText(/Frame colour\s*Gloss red\s*Pantone: PANTONE 186 C\s*SAR 0/);
    await expect(fac.locator('tr').nth(1)).toHaveText(/Groupset\s*Shimano 105 Di2\s*SAR 4,200.50/);
    await expect(fac.locator('tr').nth(1).locator('.cbk-pan')).toHaveCount(0);
    await expect(shop.locator('.cbk-gh')).toHaveText(/MicroMobility order\s*SAR 470/);
    await expect(shop.locator('tr')).toHaveText([/Pedals\s*Look Keo Classic\s*SAR 350/, /Bottle cage\s*Carbon, black\s*SAR 120/]);
    await expect(fac).not.toContainText('Pedals'); // the accessories are not part of the factory order
    await expect(c1.locator('.cbk-txt')).toHaveText(/Customer's note\s*Please call after five\./);
    // a request with no accessories and no note
    const c2 = card(page, 2);
    await c2.locator('.cbk-open').click();
    await expect(c2.locator('.cbk-grp.cbk-shop')).toContainText('No accessories');
    await expect(c2.locator('.cbk-txt')).toHaveCount(0);
    await expect(c2.locator('.cbk-copy-s')).toBeDisabled();
    // folded again
    await c1.locator('.cbk-open').click();
    await expect(c1.locator('.cbk-det')).toHaveCount(0);
  });

  test('the status and the staff note are saved through staff_custom_bike_set, each alone', async ({ page }) => {
    const db: Db = { items: [R(1)], calls: [] };
    await staff(page, db);
    const c1 = card(page, 1);
    await c1.locator('.cbk-open').click();
    await expect(c1.locator('#cbk-st-1 option')).toHaveText(['New', 'Contacted', 'Quoted', 'Ordered', 'Delivered', 'Cancelled']);
    await c1.locator('#cbk-st-1').selectOption('contacted');
    await expect.poll(() => calls(db, 'staff_custom_bike_set').length).toBe(1);
    expect(calls(db, 'staff_custom_bike_set')[0].body).toEqual({ p_id: 1, p_status: 'contacted', p_note: null });
    await expect(c1.locator('.cbk-pill')).toHaveText('Contacted');
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="store"] .tab-badge')).toHaveCount(0); // none new any more
    await expect(c1.locator('.cbk-det')).toBeVisible(); // the card stays open
    // the note, as typed
    await c1.locator('#cbk-note-1').fill('  Called, wants a quote by Thursday ');
    await c1.locator('.cbk-save').click();
    await expect.poll(() => calls(db, 'staff_custom_bike_set').length).toBe(2);
    expect(calls(db, 'staff_custom_bike_set')[1].body).toEqual({ p_id: 1, p_status: null, p_note: 'Called, wants a quote by Thursday' });
    await expect(c1.locator('#cbk-note-1')).toHaveValue('Called, wants a quote by Thursday');
    // cleared with an empty note
    await c1.locator('#cbk-note-1').fill('');
    await c1.locator('.cbk-save').click();
    await expect.poll(() => calls(db, 'staff_custom_bike_set').length).toBe(3);
    expect(calls(db, 'staff_custom_bike_set')[2].body).toEqual({ p_id: 1, p_status: null, p_note: '' });
    // an unchanged note writes nothing
    await c1.locator('#cbk-note-1').fill(' ');
    await c1.locator('.cbk-save').click();
    await page.waitForTimeout(200);
    expect(calls(db, 'staff_custom_bike_set').length).toBe(3);
    // every change is in the action log
    const log = await page.evaluate(`JSON.stringify((S.fullLog||[]).map(l=>l.label))`);
    expect(log).toContain('CB-0001 is now Contacted');
    expect(log).toContain('Note saved on CB-0001');
  });

  test('Open design opens the design on the website in a new tab; the two Copy buttons put plain-text sheets on the clipboard', async ({ page }) => {
    const db: Db = { items: [R(1)], calls: [] };
    await staff(page, db);
    const c1 = card(page, 1);
    const a = c1.locator('a.cbk-design');
    await expect(a).toHaveText('Open design');
    await expect(a).toHaveAttribute('href', 'https://micromobility.sa/custom-bike?d=eyJ2IjoxfQ.abc_DEF-1');
    await expect(a).toHaveAttribute('target', '_blank');
    await expect(a).toHaveAttribute('rel', /noopener/);
    await page.evaluate(`window.__copied=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:(t)=>{window.__copied.push(t);return Promise.resolve();}}})`);
    await c1.locator('.cbk-copy-f').click();
    await expect.poll(() => page.evaluate(`window.__copied.length`)).toBe(1);
    const f = await page.evaluate(`window.__copied[0]`) as string;
    expect(f).toBe(['MicroMobility custom bike: factory order', 'Reference: CB-0001', 'Model: DA54', '',
      'Frame colour: Gloss red (Pantone: PANTONE 186 C)', 'Groupset: Shimano 105 Di2', 'Frameset: DA54, size 54'].join('\n'));
    expect(f).not.toMatch(/SAR|4200|9000|\+966|551234567|Huda|Pedals/); // no prices, nothing about the customer, no accessories
    await c1.locator('.cbk-copy-s').click();
    await expect.poll(() => page.evaluate(`window.__copied.length`)).toBe(2);
    expect(await page.evaluate(`window.__copied[1]`)).toBe(['MicroMobility order: accessories', 'Reference: CB-0001', '',
      'Pedals: Look Keo Classic, SAR 350', 'Bottle cage: Carbon, black, SAR 120', '', 'Total: SAR 470'].join('\n'));
  });

  test('a database without the functions: the could-not-load state with Try again, and the rest of the staff app works', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const db: Db = { items: [R(1)], calls: [], absent: true };
    await staff(page, db);
    await expect(tab(page).locator('.empty-state.es-err')).toContainText('Could not load the custom bike requests.');
    await expect(tab(page).locator('.cbk-row')).toHaveCount(0);
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="store"] .tab-badge')).toHaveCount(0);
    // another section opens as ever, and coming back still says so
    await page.evaluate(`setStaffTab('queue')`);
    await expect(page.locator('#tab-queue')).toHaveClass(/active/);
    await page.evaluate(`setStaffTab('custombikes')`);
    await expect(tab(page).locator('.empty-state.es-err')).toBeVisible();
    // the migration applied: Try again reads the list
    db.absent = false;
    await tab(page).locator('.es-err button').click();
    await expect(card(page, 1)).toBeVisible();
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="store"] .tab-badge')).toHaveText('1');
    expect(errors).toEqual([]);
  });

  test('the section comes with Sales: the front desk opens it, an owner reads it and changes nothing, a mechanic does not see it', async ({ page }) => {
    const db: Db = { items: [R(1, { staff_note: 'Quote sent' })], calls: [] };
    await staff(page, db);
    expect(await page.evaluate(`JSON.stringify(_modIds(['cashier']))`)).toContain('"custombikes"');
    expect(await page.evaluate(`_MOD_PARENT.custombikes`)).toBe('cashier');
    expect(await page.evaluate(`JSON.stringify(_modSend(['cashier','custombikes']))`)).toBe('["cashier"]'); // staff_set_access never hears of it
    expect(await page.evaluate(`_sectionName('custombikes')`)).toBe('Custom bikes');
    const opens = (role: string) => page.evaluate(`(()=>{setStaffRole('${role}');const ok=_deskTabOk('custombikes');setStaffRole('admin');return ok;})()`);
    expect(await opens('frontdesk')).toBe(true);
    expect(await opens('manager')).toBe(true);
    expect(await opens('cashier')).toBe(true);
    expect(await opens('owner')).toBe(true);
    expect(await opens('mechanic')).toBe(false);
    expect(await opens('leader')).toBe(false);
    // an account that may open Sales but not change it: no status control, no note box, the note as text
    await page.evaluate(`_accessSet({modules_view:['queue','cashier'],modules_edit:['queue']},'u1')`);
    await page.evaluate(`setStaffTab('custombikes')`);
    const c1 = card(page, 1);
    await c1.locator('.cbk-open').click();
    await expect(c1.locator('select')).toHaveCount(0);
    await expect(c1.locator('textarea')).toHaveCount(0);
    await expect(c1.locator('.cbk-txt').last()).toHaveText(/Staff note\s*Quote sent/);
    await expect(c1.locator('.cbk-pill')).toHaveText('New');
  });

  test('in Arabic the section, its statuses and its two orders are named in Arabic', async ({ page }) => {
    const db: Db = { items: [R(1)], calls: [] };
    await staff(page, db, { cq_lang: 'ar' });
    await page.evaluate(`setLang('ar')`);
    await expect(tab(page).locator('.sec-fold [data-fold-tab="custombikes"]')).toContainText('الدراجات المخصّصة');
    await expect(tab(page).locator('h1.page-title')).toHaveText('الدراجات المخصّصة');
    const c1 = card(page, 1);
    await expect(c1.locator('.cbk-pill')).toHaveText('جديد');
    await c1.locator('.cbk-open').click();
    await expect(c1.locator('.cbk-fac .cbk-gh')).toContainText('طلب المصنع');
    await expect(c1.locator('.cbk-shop .cbk-gh')).toContainText('طلب MicroMobility');
    await expect(c1.locator('.cbk-fac tr').first()).toContainText('Gloss red'); // the lines stay the English snapshot the customer saw
  });
});

test.describe('@build custom bikes', () => {
  test('on the Team page it has a chip of its own (2026-12-13): on with Sales, and it can be switched off alone', async ({ page }) => {
    await staff(page, { items: [], calls: [] });
    const follow = (list: string[]) => page.evaluate(`_tmFollow(${JSON.stringify(list)},['queue','cashier','custombikes','workshop'])`);
    expect(await follow(['queue', 'custombikes', 'workshop'])).toEqual(['queue', 'workshop']); // Sales taken off: Custom bikes goes with it
    expect(await follow(['queue', 'cashier'])).toEqual(['queue', 'cashier']); // switched off alone, it stays off
    expect(await follow(['queue', 'cashier', 'custombikes'])).toEqual(['queue', 'cashier', 'custombikes']);
    expect(await page.evaluate(`_modSend(_tmFollow(['queue','workshop','custombikes'],['queue','cashier','custombikes','workshop']))`)).toEqual(['queue', 'workshop']);
    // the wire: on with its parent says nothing, off says '-custombikes' / '-forgotpw'
    expect(await page.evaluate(`_modSend(['queue','forgotpw','cashier','custombikes'])`)).toEqual(['queue', 'cashier']);
    expect(await page.evaluate(`_modSend(['queue','cashier'],_roleTabs('frontdesk'))`)).toEqual(['queue', 'cashier', '-forgotpw', '-custombikes']);
    expect(await page.evaluate(`_modSend(['queue','cashier'])`)).toEqual(['queue', 'cashier']); // no role named: no marker
    expect(await page.evaluate(`_modSend(['queue'],_roleTabs('leader'))`)).toEqual(['queue']); // a role without the section: no marker
    // read back, the marker keeps the section off, also on a second read (the cached cq_access)
    const v = await page.evaluate(`_modIds(['queue','cashier','-forgotpw','-custombikes'])`) as string[];
    expect(v).not.toContain('forgotpw');
    expect(v).not.toContain('custombikes');
    expect(v).toContain('waitlist');
    expect(v).toContain('lockers');
    expect(await page.evaluate(`JSON.stringify(_modIds(_modIds(['queue','cashier','-forgotpw','-custombikes'])))`)).toBe(JSON.stringify(v));
    expect(await page.evaluate(`(()=>{setStaffRole('frontdesk');_accessSet({modules_view:['queue','cashier','-forgotpw','-custombikes'],modules_edit:['queue','cashier','-forgotpw','-custombikes']},'u1');const r=[_deskTabOk('custombikes'),_deskTabOk('waitlist'),_deskTabOk('lockers'),_deskTabOk('cashier')];setStaffRole('admin');return r;})()`)).toEqual([false, true, true, true]);
    // the Team toggle: switching Sales on brings Custom bikes back on
    expect(await page.evaluate(`(()=>{const T=_tm();T.accts=[{user_id:'x',email:'x@x.x',role:'frontdesk',modules_view:['queue'],modules_edit:['queue']}];T.more={x:{}};T.edit={};_tmDraft('x');_tmToggle('x','view','cashier');return _tm().edit.x.view.includes('custombikes');})()`)).toBe(true);
  });

  test('the migration: the table is closed, every callable function is definer with its search_path, and only the website’s is open to anon', () => {
    const sql = readFileSync('supabase/migrations/20261201235500_custom_bike_requests.sql', 'utf8');
    expect(sql).toMatch(/alter table public\.custom_bike_requests enable row level security;/);
    expect(sql).toMatch(/revoke all on public\.custom_bike_requests from public, anon, authenticated;/);
    expect(sql).not.toMatch(/create policy/i);
    for (const fn of ['custom_bike_request\\(p jsonb\\)', 'staff_custom_bike_list\\(p_status text default null\\)', 'staff_custom_bike_set\\(p_id bigint, p_status text, p_note text\\)']) {
      expect(sql).toMatch(new RegExp(`create or replace function public\\.${fn}\\s+returns jsonb\\s+language plpgsql\\s+(?:stable )?security definer\\s+set search_path to 'public', 'extensions'`));
    }
    expect(sql).toMatch(/revoke all on function public\.custom_bike_request\(jsonb\) from public;\s*grant execute on function public\.custom_bike_request\(jsonb\) to anon, authenticated;/);
    expect(sql).toMatch(/revoke all on function public\.staff_custom_bike_list\(text\) from public, anon;\s*grant execute on function public\.staff_custom_bike_list\(text\) to authenticated;/);
    expect(sql).toMatch(/revoke all on function public\.staff_custom_bike_set\(bigint, text, text\) from public, anon;\s*grant execute on function public\.staff_custom_bike_set\(bigint, text, text\) to authenticated;/);
    expect(sql).toMatch(/_ip_gate\('custombike', 8, interval '10 minutes'\)/);
    expect(sql).toMatch(/_staff_mod\('cashier', false\)/);
    expect(sql).toMatch(/_staff_mod\('cashier', true\)/);
    // Postgres takes no repetition count above 255 in a pattern: the share code's length is checked apart
    expect(sql).not.toMatch(/\{1,600\}/);
    expect(sql).toMatch(/values \('20261201235500', 'custom_bike_requests'\)/);
  });

  test('the section is its own staff part, and its words are there in every language', () => {
    const part = readFileSync('staff-parts/custombike.js', 'utf8');
    expect(part).toContain('function renderCustomBikes(');
    expect(readFileSync('staff.js', 'utf8')).not.toContain('function _cbkRow('); // the desk's core carries the rail's number only
    const en = /Object\.assign\(LANG\.en,(\{.*?\})\);/.exec(part);
    expect(en).not.toBeNull();
    const keys = [...en![1].matchAll(/(cbk[A-Za-z]+):/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(20);
    for (const code of ['ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms']) {
      const pack = JSON.parse(readFileSync(`lang/staff-custombike-${code}.json`, 'utf8')) as Record<string, string>;
      for (const k of keys) expect(pack[k], `${code} ${k}`).toBeTruthy();
      expect(pack.cbkFactory, `${code} is translated`).not.toBe('Factory order');
    }
  });
});

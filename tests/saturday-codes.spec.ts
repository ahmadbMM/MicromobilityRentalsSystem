import { test, expect } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// Saturday ride codes (the owner, 2026-11-08, migration 20261108120000): riders book a Saturday Social Ride at
// micromobility.sa/saturday with a code staff give out; a valid code is needed and is enough. One list of codes
// serves every Saturday ride and each ride can change it. While staff have switched the page on, a Saturday date
// in the app sends the rider there; staff see the code's name beside each booking, filter and sort by it.

const SAT = '2099-01-10';
const satur = (over: Record<string, unknown> = {}) => ({
  id: SAT, session_date: SAT, day: 'Saturday', status: 'open', capacity: 120, created_at: 1,
  event_kind: 'community', ride_kind: 'saturday', paid_ride: false, needs_approval: true, hide_queue: true,
  spots: 120, title: 'Saturday Social Ride', bike_slots: '{"_time":"06:30 - 07:00"}', ...over,
});
const row = (over: Record<string, unknown> = {}) => ({
  id: 'bk1', session_id: SAT, session_day: 'Saturday', session_date: SAT, queue_num: 4, name: 'Spec Rider',
  phone: '0550000001', size: 'M', type_preference: 'Hybrid', status: 'waiting', paid: false, price: 0,
  customer_id: 'c1', approval: 'pending', registered_at: '2099-01-01T10:00:00Z', ride_group: 'beg', ...over,
});
const HANDOFF = 'cd34'.repeat(12);
// A code that never closes and a ride with no closing time of its own, as every write of a code now carries them
// (2026-12-24, migration 20261224190000).
const NOCUT = { close_mode: null, close_dow: null, close_time: null, close_mins: null, close_at: null, close_show: true, close_note: null, close_note_ar: null };
const NORC = { own_close: false, close_at: null };
// How many bookings name the codes being removed (the dialog's count before a delete); the preflight goes to the stub.
const countRoute = (page: import('@playwright/test').Page, n: number) => page.route(/\/rest\/v1\/queue_entries\?.*ride_code=in/, (r) => (r.request().method() === 'OPTIONS' ? r.fallback()
  : r.fulfill({ status: 200, headers: { 'content-range': `*/${n}`, 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': 'content-range' }, body: '' })));

test.describe('@customer:saturday Saturday rides at micromobility.sa/saturday', () => {
  test('switched on: a Saturday date opens the way to micromobility.sa/saturday, signed in there', async ({ page }) => {
    await stubSupabase(page, { sessions: [satur()], bikes: [], queue_entries: [], 'rpc:community_member': true, 'rpc:saturday_link_only': true, 'rpc:customer_handoff_create': HANDOFF });
    await page.route('https://micromobility.sa/saturday**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>saturday</title>' }));
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`S.selEvent='community';goCustomer('register');selectSessCard('${SAT}')`);
    const dlg = page.locator('#confirm-modal [role="dialog"][aria-labelledby="sat-link-title"]');
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText('Saturday Social Ride places are booked at micromobility.sa/saturday, with the ride code you were given.');
    expect(await page.evaluate('S.selSession')).not.toBe(SAT); // no booking steps here
    await dlg.locator('.sat-link-go').click();
    await page.waitForURL('https://micromobility.sa/saturday**');
    expect(page.url()).toBe(`https://micromobility.sa/saturday?lang=en&code=${HANDOFF}`);
  });

  test('switched off, or a database without the switch: the Saturday date books here as before', async ({ page }) => {
    await stubSupabase(page, { sessions: [satur()], bikes: [], queue_entries: [], 'rpc:community_member': true, 'rpc:saturday_link_only': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.saturday_link_only' } } });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`S.selEvent='community';goCustomer('register');selectSessCard('${SAT}')`);
    await expect.poll(() => page.evaluate('S.selSession')).toBe(SAT);
    await expect(page.locator('#confirm-modal [aria-labelledby="sat-link-title"]')).toHaveCount(0);
    await expect.poll(() => page.evaluate('S._satLink')).toBe(false);
  });

  test('a SATURDAY_LINK refusal (switched on while the rider was booking) opens the way there', async ({ page }) => {
    await stubSupabase(page, { sessions: [satur()], bikes: [], queue_entries: [], 'rpc:community_member': true });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`_bookRefused({code:'P0001',message:'Saturday Social Ride places are booked at micromobility.sa/saturday.',details:'SATURDAY_LINK'},_sessGet('${SAT}'))`);
    await expect(page.locator('#confirm-modal [aria-labelledby="sat-link-title"]')).toBeVisible();
    expect(await page.evaluate('S._satLink')).toBe(true);
  });

  test('a rider who is not a member is offered the code way to the Saturday ride, only while it is switched on', async ({ page }) => {
    await stubSupabase(page, { sessions: [satur()], bikes: [], queue_entries: [], 'rpc:community_member': false, 'rpc:saturday_link_only': true });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`showCommMembersModal(false)`);
    const box = page.locator('#confirm-modal .cm-box');
    await expect(box.locator('.cm-apply')).toBeVisible();
    await expect(box.locator('.cm-sat')).toHaveText('I have a Saturday ride code');
    // a bike-free session's gate (Run for Her and the like) is not about the Saturday ride
    await page.evaluate(`closeConfirm();showCommMembersModal(true)`);
    await expect(box.locator('.cm-apply')).toBeVisible();
    await expect(box.locator('.cm-sat')).toHaveCount(0);
  });

  test('switched off, the members pop-up is as it was', async ({ page }) => {
    await stubSupabase(page, { sessions: [satur()], bikes: [], queue_entries: [], 'rpc:community_member': false, 'rpc:saturday_link_only': false });
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`showCommMembersModal(false)`);
    await expect(page.locator('#confirm-modal .cm-apply')).toBeVisible();
    await expect.poll(() => page.evaluate('S._satLink')).toBe(false);
    await expect(page.locator('#confirm-modal .cm-sat')).toHaveCount(0);
  });

  test('?handoff=saturday sends a signed-in rider back to micromobility.sa/saturday, signed in there', async ({ page }) => {
    await stubSupabase(page, { sessions: [satur()], bikes: [], queue_entries: [], 'rpc:customer_handoff_create': HANDOFF });
    await page.route('https://micromobility.sa/saturday**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>saturday</title>' }));
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
    await page.goto('/?handoff=saturday&lang=ar');
    await page.waitForURL('https://micromobility.sa/saturday**');
    expect(page.url()).toBe(`https://micromobility.sa/saturday?lang=ar&code=${HANDOFF}`);
  });
});

test.describe('@staff:bookings Saturday ride codes', () => {
  const entries = [
    row({ id: 'r1', name: 'Imc Rider', customer_id: 'c2', ride_code: 'IMC', queue_num: 11 }),
    row({ id: 'r2', name: 'Imc Two', customer_id: 'c3', ride_code: 'IMC', queue_num: 12, status: 'cancelled' }),
    row({ id: 'r3', name: 'Club Rider', customer_id: 'c4', ride_code: 'CLUB', queue_num: 13 }),
    row({ id: 'm1', name: 'Member One', customer_id: 'c5', queue_num: 1 }),
  ];
  const codes = [
    { code: 'IMC', name: 'IMC staff', places: 20, active: true, created_at: '2026-11-08T10:00:00Z' },
    { code: 'CLUB', name: '', places: null, active: true, created_at: '2026-11-08T10:01:00Z' },
    { code: 'ONLYHERE', name: 'Guests', places: null, active: false, created_at: '2026-11-08T10:02:00Z' },
    { code: 'SPARE', name: 'Spare', places: 5, active: true, created_at: '2026-11-08T10:03:00Z' },
  ];
  async function boot(page: import('@playwright/test').Page, extra: Record<string, unknown> = {}) {
    await stubSupabase(page, {
      sessions: [satur()], queue_entries: entries, bikes: [],
      saturday_codes: codes,
      saturday_code_rides: [{ session_id: SAT, code: 'ONLYHERE', active: true, own_places: true, places: 3 }, { session_id: SAT, code: 'SPARE', active: false, own_places: false, places: null }],
      saturday_settings: [{ link_only: false }],
      ...extra,
    });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`getQueue().length>0`);
    await page.evaluate(`S.staffRole='admin';setStaffTab('queue');S.queueView='bookings';S.sfSession='${SAT}';renderStaffQueue()`);
  }
  const names = (page: import('@playwright/test').Page) => page.evaluate(`[...document.querySelectorAll('#q-results tbody tr, #q-results .q-card')].map(r=>r.innerText).join('|')`) as Promise<string>;

  test('the summary: the codes on for this ride with their bookings, the switch, and each booking\'s code by name', async ({ page }) => {
    await boot(page);
    const panel = page.locator('#tab-queue .satc-panel');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.ptn-title')).toContainText('Ride codes · micromobility.sa/saturday');
    const items = panel.locator('.satc-li');
    await expect(items).toHaveCount(3); // IMC, CLUB, ONLYHERE (on for this ride); SPARE is off here
    await expect(items.nth(0)).toContainText('IMC staff');
    await expect(items.nth(0)).toContainText('IMC · 1 of 20 booked'); // the cancelled booking gives its place back
    await expect(items.nth(1)).toContainText('CLUB · 1 booked');
    await expect(items.nth(2)).toContainText('Guests');
    await expect(items.nth(2)).toContainText('ONLYHERE · 0 of 3 booked');
    await expect(panel.locator('#satc-link')).not.toBeChecked();
    // a drawn switch (track and knob), not a bare checkbox that appearance:none left invisible (bug hunt 2026-11-18)
    expect(await panel.locator('#satc-link').evaluate((el) => { const c = getComputedStyle(el); return [c.width, /gradient/.test(c.backgroundImage)]; })).toEqual(['38px', true]);
    await expect(panel).toContainText('Riders can still book Saturday rides in the app too.');
    // each booking that came with a code wears its name (a code without a name, the code itself)
    await expect(page.locator('#q-results .satc-chip').filter({ hasText: 'IMC staff' }).first()).toBeVisible();
    await expect(page.locator('#q-results .satc-chip').filter({ hasText: /^CLUB$/ }).first()).toBeVisible();
    expect(await page.evaluate(`_ptnChip(getQueue().find(e=>e.id==='m1'))`)).toBe('');
    // the roster's export carries a Ride code column: the name and the code, or the code alone
    const rows = await page.evaluate(`(()=>{let out=null;const o=window._downloadCsv;window._downloadCsv=(n,r)=>{out=r;};try{exportSessionExcel();}finally{window._downloadCsv=o;}return out;})()`) as string[][] | null;
    expect(rows).not.toBeNull();
    const col = rows![0].indexOf('Ride code');
    expect(col).toBeGreaterThan(0);
    const byName = Object.fromEntries(rows!.slice(1).map((r) => [r[1], r[col]]));
    expect(byName['Imc Rider']).toBe('IMC staff · IMC');
    expect(byName['Club Rider']).toBe('CLUB');
    expect(byName['Member One']).toBe('');
  });

  test('the arrow on the panel\'s title folds it to one line and opens it again, and the device keeps it folded', async ({ page }) => {
    await boot(page);
    const panel = page.locator('#tab-queue .satc-panel');
    const arrow = panel.locator('.satc-fold');
    await expect(arrow).toHaveAttribute('aria-expanded', 'true');
    await expect(panel.locator('.satc-li').first()).toBeVisible();
    await arrow.click();
    await expect(arrow).toHaveAttribute('aria-expanded', 'false');
    await expect(panel.locator('#satc-body')).toBeHidden();
    await expect(panel.locator('.satc-copy')).toBeVisible(); // Copy link and Edit codes stay on the title line
    await expect(panel.locator('.satc-edit')).toBeVisible();
    await page.evaluate(`renderStaffQueue()`); // a repaint keeps it folded
    await expect(page.locator('#tab-queue #satc-body')).toBeHidden();
    await page.reload();
    await waitForSb(page);
    await page.waitForFunction(`getQueue().length>0`);
    await page.evaluate(`S.staffRole='admin';setStaffTab('queue');S.queueView='bookings';S.sfSession='${SAT}';renderStaffQueue()`);
    await expect(page.locator('#tab-queue .satc-fold')).toHaveAttribute('aria-expanded', 'false'); // and so does the next visit
    await page.locator('#tab-queue .satc-fold').click();
    await expect(page.locator('#tab-queue .satc-fold')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#tab-queue .satc-li')).toHaveCount(3);
  });

  test('the Bookings table gives each booking\'s code its name in a Ride code column of its own', async ({ page }) => {
    test.skip(test.info().project.name === 'mobile', 'the desktop roster table, which a phone does not show (its cards keep the name beside the rider\'s)');
    await boot(page);
    // beside the rider's name in the one-line Rider cell, a long code name cut the rider's name to "O." (2026-11-08): the
    // column lines up under its header, a dash where no code was used, and the Rider cell keeps the whole name
    const table = page.locator('#q-results .queue-table');
    await expect(table.locator('tbody tr[data-id="r1"]')).toBeVisible();
    const heads = await table.locator('thead th').allInnerTexts();
    const rcCol = heads.findIndex((h) => /Ride code/.test(h));
    expect(rcCol).toBeGreaterThan(heads.findIndex((h) => /Rider/.test(h)));
    for (const id of ['r1', 'r3', 'm1']) expect(await table.locator(`tbody tr[data-id="${id}"] > td`).count()).toBe(heads.length);
    const cell = (id: string) => table.locator(`tbody tr[data-id="${id}"] > td`).nth(rcCol);
    await expect(cell('r1')).toHaveText('IMC staff');
    await expect(cell('r1').locator('.satc-chip')).toHaveAttribute('title', 'Ride code: IMC staff · IMC');
    await expect(cell('r3')).toHaveText('CLUB');
    await expect(cell('m1')).toHaveText('—');
    await expect(table.locator('tbody tr[data-id="r1"] .rq-rider .satc-chip')).toHaveCount(0); // not twice
    for (const id of ['r1', 'r3']) expect(await table.locator(`tbody tr[data-id="${id}"] .rq-nm`).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    // its header sorts by the code's name
    await table.locator('thead th').nth(rcCol).locator('button').click();
    await expect.poll(() => page.evaluate('S.sfSort')).toBe('rc');
  });

  test('the Ride code filter and sort', async ({ page }) => {
    await boot(page);
    await page.evaluate(`S.sfRc='IMC';renderStaffQueue()`);
    let n = await names(page);
    expect(n).toContain('Imc Rider');
    expect(n).not.toContain('Club Rider');
    expect(n).not.toContain('Member One');
    await page.evaluate(`S.sfRc='none';renderStaffQueue()`);
    n = await names(page);
    expect(n).toContain('Member One');
    expect(n).not.toContain('Imc Rider');
    await page.evaluate(`S.sfRc='all';S.sfSort='rc';S.sfSortDir=1;renderStaffQueue()`);
    n = await names(page);
    expect(n.indexOf('Club Rider')).toBeLessThan(n.indexOf('Imc Rider')); // CLUB before IMC staff, no code last
    expect(n.indexOf('Imc Rider')).toBeLessThan(n.indexOf('Member One'));
    // the Filter panel offers each code by its name, and no code
    const opts = await page.evaluate(`(()=>{const h=document.createElement('div');h.innerHTML=_qSel('sfRc','x',[['all','All'],..._qxCols(getQueue(),false).rcs.map(c=>[c,_satcName(c)])]);return [...h.querySelectorAll('option')].map(o=>o.value+'='+o.textContent).join('|');})()`);
    expect(opts).toContain('IMC=IMC staff');
    expect(opts).toContain('SPARE=Spare');
  });

  test('the switch: on asks first and saves; off saves at once', async ({ page }) => {
    await boot(page);
    const patches: unknown[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/rest/v1/saturday_settings')) patches.push(r.postDataJSON()); });
    await page.locator('#satc-link').click();
    const ask = page.locator('#confirm-modal [aria-labelledby="dlgt-confirm"]');
    await expect(ask).toContainText('Riders will no longer book Saturday rides in the app.');
    await expect(page.locator('#satc-link')).not.toBeChecked(); // the saved state while it asks
    expect(patches).toEqual([]);
    await ask.locator('.chrome-dact button').last().click();
    await expect.poll(() => patches.length).toBe(1);
    expect(patches[0]).toMatchObject({ link_only: true });
    await expect(page.locator('#satc-link')).toBeChecked();
    await expect(page.locator('#tab-queue .satc-panel')).toContainText('Riders book Saturday rides only at micromobility.sa/saturday');
    await page.locator('#satc-link').click();
    await expect.poll(() => patches.length).toBe(2);
    expect(patches[1]).toMatchObject({ link_only: false });
  });

  test('Edit codes, All rides: rename, set places, switch off, remove an unused code, add one', async ({ page }) => {
    await boot(page);
    await countRoute(page, 0);
    const writes: { m: string; url: string; body: unknown }[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && r.method() !== 'HEAD' && /saturday_code/.test(r.url())) writes.push({ m: r.method(), url: decodeURIComponent(r.url()), body: r.postDataJSON() }); });
    await page.locator('#tab-queue .satc-edit').click();
    const dlg = page.locator('#confirm-modal .satc-dlg');
    await expect(dlg.locator('#satc-title')).toContainText('Ride codes');
    await dlg.locator('.satc-tab').filter({ hasText: 'All rides' }).click();
    const imc = dlg.locator('.satc-row[data-code="IMC"]');
    await expect(imc.locator('.satc-del')).toBeDisabled(); // it has bookings
    await imc.locator('input[type=text]:not([data-num])').fill('IMC team');
    await imc.locator('input[data-num]').fill('25');
    await dlg.locator('.satc-row[data-code="CLUB"] input[id^="satc-la-"]').uncheck();
    await dlg.locator('.satc-row[data-code="SPARE"] .satc-del').click();
    await expect(dlg.locator('.satc-row[data-code="SPARE"]')).toHaveCount(0);
    // a new code: one already there in another case is refused before anything is written
    await dlg.locator('.satc-add').click();
    await dlg.locator('#satc-anc-0').fill('club');
    await dlg.locator('.satc-save').click();
    await expect(page.locator('.toast').last()).toContainText('The code club is there twice.');
    expect(writes).toEqual([]);
    await dlg.locator('#satc-anc-0').fill('NEW26');
    await dlg.locator('#satc-anm-0').fill('Run club');
    await dlg.locator('.satc-save').click();
    await expect.poll(() => writes.length).toBe(4);
    expect(writes[0].m).toBe('DELETE');
    expect(writes[0].url).toContain('/saturday_codes?code=in.(SPARE)');
    // each code is sent only what was changed in it (full review 2026-12-25), a new one whole and never over one that is there
    expect(writes[1]).toMatchObject({ m: 'PATCH', url: expect.stringContaining('code=eq.IMC') });
    expect(writes[1].body).toEqual({ name: 'IMC team', places: 25 });
    expect(writes[2]).toMatchObject({ m: 'PATCH', url: expect.stringContaining('code=eq.CLUB') });
    expect(writes[2].body).toEqual({ active: false });
    expect(writes[3].m).toBe('POST');
    expect(writes[3].url).not.toContain('on_conflict');
    expect(writes[3].body).toEqual([{ code: 'NEW26', name: 'Run club', places: null, active: true, fee: null, logo: null, ...NOCUT }]);
    await expect(page.locator('#confirm-modal .satc-dlg')).toHaveCount(0);
  });

  test('Edit codes, This ride: off here, own places, back to the list, and a code for this ride only', async ({ page }) => {
    await boot(page);
    const writes: { m: string; url: string; body: unknown }[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && r.method() !== 'HEAD' && /saturday_code/.test(r.url())) writes.push({ m: r.method(), url: decodeURIComponent(r.url()), body: r.postDataJSON() }); });
    await page.locator('#tab-queue .satc-edit').click();
    const dlg = page.locator('#confirm-modal .satc-dlg');
    const imc = dlg.locator('.satc-row[data-code="IMC"]');
    await expect(imc).toContainText('1 booked');
    await expect(imc.locator('select').first()).toHaveValue('list');
    await imc.locator('select').first().selectOption('off');
    await dlg.locator('.satc-row[data-code="CLUB"] select').nth(1).selectOption('num');
    await expect(dlg.locator('.satc-row[data-code="CLUB"] input[data-num]')).toBeVisible();
    await dlg.locator('.satc-row[data-code="CLUB"] input[data-num]').fill('7');
    await dlg.locator('.satc-row[data-code="ONLYHERE"] select').first().selectOption('list');
    await dlg.locator('.satc-row[data-code="ONLYHERE"] select').nth(1).selectOption('list');
    // a typed value survives a redraw (another select's change paints the dialog again)
    await dlg.locator('.satc-add').click();
    await dlg.locator('#satc-rnc-0').fill('VIPS1');
    await dlg.locator('#satc-rnp-0').fill('4');
    await dlg.locator('.satc-row[data-code="SPARE"] select').nth(1).selectOption('none');
    await expect(dlg.locator('#satc-rnc-0')).toHaveValue('VIPS1');
    await dlg.locator('.satc-save').click();
    await expect.poll(() => writes.length).toBe(5);
    expect(writes[0]).toMatchObject({ m: 'POST', body: [{ code: 'VIPS1', name: '', places: null, active: false, fee: null, logo: null }] }); // made for this ride: off for the others
    // the ride's settings: only what was changed on each code, one write for each set of columns
    for (const w of writes.slice(1)) { expect(w.m).toBe('POST'); expect(w.url).toContain('on_conflict=session_id,code'); }
    expect(writes.slice(1).map((w) => w.body)).toEqual([
      [{ session_id: SAT, code: 'IMC', active: false }],
      [{ session_id: SAT, code: 'CLUB', own_places: true, places: 7 }, { session_id: SAT, code: 'SPARE', own_places: true, places: null }],
      [{ session_id: SAT, code: 'ONLYHERE', active: null, own_places: false, places: null }], // back to the list
      [{ session_id: SAT, code: 'VIPS1', active: true, own_places: true, places: 4, own_fee: false, fee: null, ...NORC }],
    ]);
  });

  // A code may cost money (the user, 2026-12-07, 20261207140000): a Paid code switch and an amount on the list, which a
  // ride can change; switched off, the code is free. The amount is only shown (the panel here, the page to the rider).
  test('a paid code: the amount on the summary, the Paid code switch and amount on the list, and this ride\'s own price', async ({ page }) => {
    await boot(page, {
      saturday_codes: codes.map((c) => (c.code === 'IMC' ? { ...c, fee: 50 } : { ...c, fee: null })),
      saturday_code_rides: [{ session_id: SAT, code: 'ONLYHERE', active: true, own_places: true, places: 3, own_fee: true, fee: 12.5 }, { session_id: SAT, code: 'SPARE', active: false, own_places: false, places: null }],
    });
    const items = page.locator('#tab-queue .satc-panel .satc-li');
    await expect(items.nth(0).locator('.satc-fee')).toContainText('50');
    await expect(items.nth(1).locator('.satc-fee')).toHaveText('Free');
    await expect(items.nth(2).locator('.satc-fee')).toContainText('12.50');
    const writes: { m: string; url: string; body: unknown }[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && r.method() !== 'HEAD' && /saturday_code/.test(r.url())) writes.push({ m: r.method(), url: decodeURIComponent(r.url()), body: r.postDataJSON() }); });
    await page.locator('#tab-queue .satc-edit').click();
    const dlg = page.locator('#confirm-modal .satc-dlg');
    // This ride: CLUB is paid here only, IMC is free here
    const club = dlg.locator('.satc-row[data-code="CLUB"]');
    await expect(club.locator('select').nth(2).locator('option').first()).toHaveText('As the list (Free)');
    await club.locator('select').nth(2).selectOption('paid');
    await club.locator('.satc-fee-in').fill('0');
    await dlg.locator('.satc-save').click();
    await expect(page.locator('.toast').last()).toContainText('Type the amount to pay');
    expect(writes).toEqual([]);
    await club.locator('.satc-fee-in').fill('30');
    await dlg.locator('.satc-row[data-code="IMC"] select').nth(2).selectOption('free');
    await expect(dlg.locator('.satc-row[data-code="ONLYHERE"] .satc-fee-in')).toHaveValue('12.5');
    // All rides: SPARE becomes a paid code, IMC's switch goes off (free)
    await dlg.locator('.satc-tab').filter({ hasText: 'All rides' }).click();
    const imc = dlg.locator('.satc-row[data-code="IMC"]');
    await expect(imc.locator('.satc-fee-in')).toHaveValue('50');
    await imc.locator('input[id$="-pd"]').uncheck();
    await expect(imc.locator('.satc-fee-in')).toHaveCount(0);
    const spare = dlg.locator('.satc-row[data-code="SPARE"]');
    await spare.locator('input[id$="-pd"]').check();
    await spare.locator('.satc-fee-in').fill('75.5');
    await dlg.locator('.satc-save').click();
    await expect.poll(() => writes.length).toBe(3);
    expect(writes[0]).toMatchObject({ m: 'PATCH', url: expect.stringContaining('code=eq.IMC') });
    expect(writes[0].body).toEqual({ fee: null });
    expect(writes[1]).toMatchObject({ m: 'PATCH', url: expect.stringContaining('code=eq.SPARE') });
    expect(writes[1].body).toEqual({ fee: 75.5 });
    expect(writes[2].body).toEqual([
      { session_id: SAT, code: 'IMC', own_fee: true, fee: null },
      { session_id: SAT, code: 'CLUB', own_fee: true, fee: 30 },
    ]);
  });

  // A code's tag (the user, 2026-12-07, saturday_codes.logo): a picture staff add in Edit codes, drawn beside the code's
  // name on each booking that came with it and on the summary.
  test('a code\'s tag picture: beside the code on its bookings and the summary, added and removed in Edit codes', async ({ page }) => {
    const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwHwQZGBgAOuUD/W2nV/UAAAAASUVORK5CYII=';
    await boot(page, { saturday_codes: codes.map((c) => ({ ...c, logo: c.code === 'IMC' ? PNG : null })) });
    await expect(page.locator('#tab-queue .satc-panel .satc-li').nth(0).locator('img.code-logo')).toHaveAttribute('src', PNG);
    await expect(page.locator('#tab-queue .satc-panel .satc-li').nth(1).locator('img.code-logo')).toHaveCount(0);
    await expect.poll(() => page.locator('#q-results .satc-chip img.code-logo').count()).toBeGreaterThan(0);
    const writes: { m: string; url: string; body: unknown }[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && r.method() !== 'HEAD' && /saturday_code/.test(r.url())) writes.push({ m: r.method(), url: decodeURIComponent(r.url()), body: r.postDataJSON() }); });
    await page.locator('#tab-queue .satc-edit').click();
    const dlg = page.locator('#confirm-modal .satc-dlg');
    await dlg.locator('.satc-tab').filter({ hasText: 'All rides' }).click();
    const imc = dlg.locator('.satc-row[data-code="IMC"]');
    await expect(imc.locator('.satc-tag-img')).toHaveAttribute('src', PNG);
    await imc.locator('.satc-tag-del').click();
    await expect(imc.locator('.satc-tag-img')).toHaveCount(0);
    await expect(imc.locator('.satc-tag-pick')).toHaveText('Add a tag image');
    const club = dlg.locator('.satc-row[data-code="CLUB"]');
    await club.locator('input[type=file]').setInputFiles({ name: 'tag.png', mimeType: 'image/png', buffer: Buffer.from(PNG.split(',')[1], 'base64') });
    await expect(club.locator('.satc-tag-img')).toHaveAttribute('src', /^data:image\/(webp|png);base64,/);
    // not a picture: refused, nothing changes
    await dlg.locator('.satc-row[data-code="SPARE"] input[type=file]').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
    await expect(page.locator('.toast').last()).toContainText('This picture could not be used.');
    await dlg.locator('.satc-save').click();
    await expect.poll(() => writes.length).toBe(2);
    expect(writes[0].url).toContain('code=eq.IMC');
    expect(writes[0].body).toEqual({ logo: null });
    expect(writes[1].url).toContain('code=eq.CLUB');
    expect(writes[1].body).toEqual({ logo: expect.stringMatching(/^data:image\/(webp|png);base64,/) });
  });

  test('a code the database finds bookings for is not removed', async ({ page }) => {
    await boot(page);
    await countRoute(page, 2);
    const deletes: string[] = [];
    page.on('request', (r) => { if (r.method() === 'DELETE' && /saturday_code/.test(r.url())) deletes.push(r.url()); });
    await page.locator('#tab-queue .satc-edit').click();
    const dlg = page.locator('#confirm-modal .satc-dlg');
    await dlg.locator('.satc-tab').filter({ hasText: 'All rides' }).click();
    await dlg.locator('.satc-row[data-code="SPARE"] .satc-del').click();
    await dlg.locator('.satc-save').click();
    await expect(page.locator('.toast').last()).toContainText('This code has bookings, so it stays. Switch it off instead.');
    expect(deletes).toEqual([]);
    await expect(dlg.locator('.satc-save')).toBeEnabled();
  });

  test('an account that may not edit Bookings sees the summary only', async ({ page }) => {
    await boot(page);
    await page.evaluate(`S._myEdit=['cashier'];renderStaffQueue()`); // only admins open a Saturday ride; this one may look, not change
    const panel = page.locator('#tab-queue .satc-panel');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.satc-edit')).toHaveCount(0);
    await expect(panel.locator('#satc-link')).toHaveCount(0);
    await expect(panel).toContainText('Only at micromobility.sa/saturday: Off');
  });

  test('without the tables (a database before the migration) there is no panel and the roster draws as before', async ({ page }) => {
    await stubSupabase(page, { sessions: [satur()], queue_entries: entries.map((e) => ({ ...e, ride_code: undefined })), bikes: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`getQueue().length>0`);
    await page.evaluate(`S.staffRole='admin';setStaffTab('queue');S.queueView='bookings';S.sfSession='${SAT}';renderStaffQueue()`);
    await expect.poll(() => page.evaluate('S._satc')).toBe(null);
    await expect(page.locator('#tab-queue .satc-panel')).toHaveCount(0);
    expect(await names(page)).toContain('Member One');
    // and no Ride code column, with no booking made with a code
    expect((await page.locator('#q-results .queue-table thead th').allInnerTexts()).join('|')).not.toContain('Ride code');
    await expect(page.locator('#q-results .satc-cell')).toHaveCount(0);
  });
});

// Riders by ride code (the user, 2026-12-08: "add a way to extract a report with names under a code in saturday social
// ride so i can know who is participating under that code").
test.describe('@staff:reports Saturday ride codes: riders by code', () => {
  const entries = [
    row({ id: 'r1', name: 'Imc Rider', customer_id: 'c2', ride_code: 'IMC', queue_num: 11, phone: '0551110001', registered_at: '2099-01-01T09:00:00Z' }),
    row({ id: 'r2', name: 'Imc Gone', customer_id: 'c3', ride_code: 'IMC', queue_num: 12, status: 'cancelled' }),
    row({ id: 'r3', name: 'Imc Came', customer_id: 'c6', ride_code: 'IMC', queue_num: 14, status: 'done', registered_at: '2099-01-01T08:00:00Z' }),
    row({ id: 'r4', name: 'Club Rider', customer_id: 'c4', ride_code: 'CLUB', queue_num: 13 }),
    row({ id: 'm1', name: 'Member One', customer_id: 'c5', queue_num: 1 }),
  ];
  const codes = [
    { code: 'IMC', name: 'IMC staff', places: 20, active: true, created_at: '2026-11-08T10:00:00Z' },
    { code: 'CLUB', name: '', places: null, active: true, created_at: '2026-11-08T10:01:00Z' },
  ];
  async function boot(page: import('@playwright/test').Page) {
    await stubSupabase(page, { sessions: [satur()], queue_entries: entries, bikes: [], saturday_codes: codes, saturday_code_rides: [], saturday_settings: [{ link_only: false }] });
    await page.route(/\/rest\/v1\/rpc\/report_log_add/, (r) => r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: 9, no: 'MM-RPT-2099-00009' }) }));
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`getQueue().length>0`);
    await page.evaluate(`S.staffRole='admin';setStaffTab('queue');S.queueView='bookings';S.sfSession='${SAT}';renderStaffQueue()`);
    await page.evaluate(`window.__rep=[];S._rxTap=(h)=>{window.__rep.push(h);return true;};`);
  }
  const last = (page: import('@playwright/test').Page) => page.evaluate(`(window.__rep||[]).slice(-1)[0]||''`) as Promise<string>;

  test('the panel\'s Riders by code lists every code\'s riders by name; each code\'s Riders lists that code alone', async ({ page }) => {
    await boot(page);
    const panel = page.locator('#tab-queue .satc-panel');
    await expect(panel.locator('.satc-rep')).toContainText('Riders by code');
    await panel.locator('.satc-rep').click();
    await expect.poll(() => last(page)).toContain('Riders by code');
    const all = await last(page);
    expect(all).toContain('IMC staff &middot; <bdi>IMC</bdi> &middot; Riders: 2');
    expect(all).toContain('CLUB &middot; Riders: 1');
    expect(all).toContain('Imc Rider');
    expect(all).toContain('Imc Came');
    expect(all).toContain('Club Rider');
    expect(all).toContain('0551110001');
    expect(all).not.toContain('Imc Gone'); // cancelled
    expect(all).not.toContain('Member One'); // booked without a code
    expect(all.indexOf('Imc Came')).toBeLessThan(all.indexOf('Imc Rider')); // in the order they booked
    // the IMC line's own button: that code alone
    await panel.locator('.satc-li').filter({ hasText: 'IMC staff' }).locator('.satc-rep1').click();
    await expect.poll(() => page.evaluate(`(window.__rep||[]).length`)).toBe(2);
    const one = await last(page);
    expect(one).toContain('Riders with the code IMC staff');
    expect(one).toContain('Imc Rider');
    expect(one).not.toContain('Club Rider');
  });

  test('a card of its own in Reports, for a Saturday ride', async ({ page }) => {
    await boot(page);
    await page.evaluate(`setStaffTab('reports')`);
    await expect(page.locator('#tab-reports .rp2-card[data-rp2="ridecode"]')).toContainText('Riders by code');
    await page.evaluate(`_rp2Cat().find(c=>c[0]==='ridecode')[5]('${SAT}')`);
    await expect.poll(() => last(page)).toContain('Club Rider');
  });
});

// When a code closes (the user, 2026-12-24: "for saturday social ride codes add a date and time to close certain codes
// add a lot of customizability for them, i want imc code to close every thursday on 11:59 p.m."; migration
// 20261224190000). The database decides (_satcode_closes) and micromobility.sa/saturday says it; staff set the rule in
// Edit codes and read "Closes ..." / "Closed ..." on the code's line. The ride here is Saturday 10 Jan 2099, 06:30.
test.describe('@staff:bookings Saturday ride codes: when a code closes', () => {
  const entries = [row({ id: 'r1', name: 'Imc Rider', customer_id: 'c2', ride_code: 'IMC', queue_num: 11 })];
  const codes = [
    { code: 'IMC', name: 'IMC staff', places: 20, active: true, created_at: '2026-11-08T10:00:00Z', ...NOCUT, close_mode: 'weekly', close_dow: 4, close_time: '23:59:00' },
    { code: 'CLUB', name: 'Club', places: null, active: true, created_at: '2026-11-08T10:01:00Z', ...NOCUT },
    { code: 'EARLY', name: 'Early', places: null, active: true, created_at: '2026-11-08T10:02:00Z', ...NOCUT, close_mode: 'before', close_mins: 2160 },
    { code: 'ENDS', name: 'Campaign', places: null, active: true, created_at: '2026-11-08T10:03:00Z', ...NOCUT, close_mode: 'at', close_at: '2099-01-09T15:00:00+00:00', close_show: false, close_note: 'See you next week', close_note_ar: null },
  ];
  type W = { m: string; url: string; body: unknown };
  async function boot(page: import('@playwright/test').Page, now: string, extra: Record<string, unknown> = {}) {
    await page.clock.setFixedTime(new Date(now));
    await stubSupabase(page, { sessions: [satur()], queue_entries: entries, bikes: [], saturday_codes: codes, saturday_code_rides: [], saturday_settings: [{ link_only: false }], ...extra });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`getQueue().length>0`);
    await page.evaluate(`S.staffRole='admin';setStaffTab('queue');S.queueView='bookings';S.sfSession='${SAT}';renderStaffQueue()`);
    await expect(page.locator('#tab-queue .satc-panel .satc-li')).toHaveCount(4);
  }
  const watch = (page: import('@playwright/test').Page) => {
    const writes: W[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET' && r.method() !== 'HEAD' && /saturday_code/.test(r.url())) writes.push({ m: r.method(), url: decodeURIComponent(r.url()), body: r.postDataJSON() }); });
    return writes;
  };
  const open = async (page: import('@playwright/test').Page, all: boolean) => {
    await page.locator('#tab-queue .satc-edit').click();
    const dlg = page.locator('#confirm-modal .satc-dlg');
    await expect(dlg.locator('#satc-title')).toContainText('Ride codes');
    if (all) await dlg.locator('.satc-tab').filter({ hasText: 'All rides' }).click();
    return dlg;
  };

  test('the rule gives the same moment as the database for every kind', async ({ page }) => {
    await boot(page, '2099-01-07T12:00:00+03:00');
    // the cases the migration's own function (_satcode_close_at) was run on: [kind, weekday, hour, minutes, date, ride start, closes]
    const cases: [string | null, number | null, string | null, number | null, string | null, string | null, string | null][] = [
      ['weekly', 4, '23:59', null, null, '2026-12-26T06:00:00+03:00', '2026-12-24T23:59:00+03:00'],
      ['weekly', 4, '23:59:00', null, null, '2027-01-09T06:00:00+03:00', '2027-01-07T23:59:00+03:00'],
      ['weekly', 5, '23:59', null, null, '2026-12-26T06:00:00+03:00', '2026-12-25T23:59:00+03:00'],
      ['weekly', 6, '05:00', null, null, '2026-12-26T06:00:00+03:00', '2026-12-26T05:00:00+03:00'],
      ['weekly', 6, '06:00', null, null, '2026-12-26T06:00:00+03:00', '2026-12-26T06:00:00+03:00'],
      ['weekly', 6, '08:00', null, null, '2026-12-26T06:00:00+03:00', '2026-12-19T08:00:00+03:00'],
      ['weekly', 0, '00:00', null, null, '2026-12-26T06:00:00+03:00', '2026-12-20T00:00:00+03:00'],
      ['weekly', 4, '23:59', null, null, '2026-12-26T00:30:00+03:00', '2026-12-24T23:59:00+03:00'], // a ride just after midnight in Riyadh is still Friday in UTC
      ['weekly', 4, '23:59', null, null, '2026-12-26T23:30:00+03:00', '2026-12-24T23:59:00+03:00'],
      ['weekly', 4, '23:59', null, null, '2026-12-24T20:00:00+03:00', '2026-12-17T23:59:00+03:00'],
      ['weekly', 4, '23:59', null, null, '2027-01-02T06:00:00+03:00', '2026-12-31T23:59:00+03:00'],
      ['before', null, null, 2160, null, '2026-12-26T06:00:00+03:00', '2026-12-24T18:00:00+03:00'],
      ['before', null, null, 1, null, '2026-12-26T06:00:00+03:00', '2026-12-26T05:59:00+03:00'],
      ['before', null, null, 43200, null, '2026-12-26T06:00:00+03:00', '2026-11-26T06:00:00+03:00'],
      ['at', null, null, null, '2027-01-31T23:59:00+03:00', '2026-12-26T06:00:00+03:00', '2027-01-31T23:59:00+03:00'],
      ['at', null, null, null, '2027-01-31T23:59:00+03:00', null, '2027-01-31T23:59:00+03:00'],
      [null, 4, '23:59', 60, '2027-01-31T23:59:00+03:00', '2026-12-26T06:00:00+03:00', null],
      ['weekly', 4, '23:59', null, null, null, null],
      ['weekly', null, '23:59', null, null, '2026-12-26T06:00:00+03:00', null],
      ['monthly', 4, '23:59', 60, '2027-01-31T23:59:00+03:00', '2026-12-26T06:00:00+03:00', null],
    ];
    const got = await page.evaluate((cs) => cs.map(([m, d, tm, n, at, st]) => {
      const v = (window as unknown as { _satcCutRule: (...a: unknown[]) => number | null })._satcCutRule(m, d, tm, n, at, st ? Date.parse(st) : NaN);
      return v == null ? null : new Date(v).toISOString();
    }), cases);
    expect(got).toEqual(cases.map((c) => (c[6] ? new Date(c[6]).toISOString() : null)));
    // this ride (Saturday 10 Jan 2099, 06:30): its start as the database reads it, and each code's closing on it
    expect(await page.evaluate(`new Date(_satcStart('${SAT}')).toISOString()`)).toBe('2099-01-10T03:30:00.000Z');
    expect(await page.evaluate(`S._satc.codes.map(c=>{const v=_satcCutAt(c,'${SAT}');return v==null?null:new Date(v).toISOString();})`)).toEqual(
      ['2099-01-08T20:59:00.000Z', null, '2099-01-08T15:30:00.000Z', '2099-01-09T15:00:00.000Z']);
  });

  test('the panel says when each code closes on this ride, and marks one that has closed', async ({ page }) => {
    await boot(page, '2099-01-07T12:00:00+03:00'); // Wednesday noon: nothing has closed yet
    const items = page.locator('#tab-queue .satc-panel .satc-li');
    await expect(items.nth(0).locator('.satc-cut')).toHaveText('Closes Thu 8 Jan, 23:59'); // every Thursday at 23:59, Saudi time
    await expect(items.nth(0).locator('.satc-cut')).not.toHaveClass(/is-shut/);
    await expect(items.nth(1).locator('.satc-cut')).toHaveCount(0); // a code that never closes says nothing
    await expect(items.nth(2).locator('.satc-cut')).toHaveText('Closes Thu 8 Jan, 18:30'); // 36 hours before 06:30
    await expect(items.nth(3).locator('.satc-cut')).toHaveText('Closes Fri 9 Jan, 18:00');
    await page.clock.setFixedTime(new Date('2099-01-09T08:00:00+03:00')); // Friday morning
    await page.evaluate(`renderStaffQueue()`);
    await expect(items.nth(0).locator('.satc-cut')).toHaveText('Closed Thu 8 Jan, 23:59');
    await expect(items.nth(0).locator('.satc-cut')).toHaveClass(/is-shut/);
    await expect(items.nth(2).locator('.satc-cut')).toHaveText('Closed Thu 8 Jan, 18:30');
    await expect(items.nth(3).locator('.satc-cut')).toHaveText('Closes Fri 9 Jan, 18:00');
    await expect(items.nth(3).locator('.satc-cut')).not.toHaveClass(/is-shut/);
  });

  test('a ride\'s own closing time comes before the list\'s rule on the panel', async ({ page }) => {
    await boot(page, '2099-01-09T08:00:00+03:00', { saturday_code_rides: [
      { session_id: SAT, code: 'IMC', active: null, own_places: false, places: null, own_fee: false, fee: null, own_close: true, close_at: null }, // never closes here
      { session_id: SAT, code: 'CLUB', active: null, own_places: false, places: null, own_fee: false, fee: null, own_close: true, close_at: '2099-01-09T04:00:00+00:00' }, // closed here at 07:00
    ] });
    const items = page.locator('#tab-queue .satc-panel .satc-li');
    await expect(items.nth(0).locator('.satc-cut')).toHaveCount(0);
    await expect(items.nth(1).locator('.satc-cut')).toHaveText('Closed Fri 9 Jan, 07:00');
    await expect(items.nth(1).locator('.satc-cut')).toHaveClass(/is-shut/);
  });

  test('Edit codes, All rides: every week, before each ride, on a date, the switch and the notes', async ({ page }) => {
    await boot(page, '2099-01-07T12:00:00+03:00');
    const writes = watch(page);
    const dlg = await open(page, true);
    // IMC is on "Every week, Thursday 23:59" already, and the line under it says what that gives on this ride
    const imc = dlg.locator('.satc-row[data-code="IMC"]');
    await expect(imc.locator('.satc-cut-kind')).toHaveValue('weekly');
    await expect(imc.locator('select[id$="-cd"]')).toHaveValue('4');
    await expect(imc.locator('select[id$="-cd"] option:checked')).toHaveText('Thursday');
    await expect(imc.locator('input[type=time]')).toHaveValue('23:59');
    await expect(imc.locator('.satc-cut-say')).toHaveText('This ride: Closes Thu 8 Jan, 23:59');
    // a typed hour renews that line without a redraw (the field keeps its focus), a weekday redraws
    await imc.locator('input[type=time]').fill('20:00');
    await expect(imc.locator('.satc-cut-say')).toHaveText('This ride: Closes Thu 8 Jan, 20:00');
    await expect(imc.locator('input[type=time]')).toBeFocused();
    await imc.locator('select[id$="-cd"]').selectOption('5');
    await expect(imc.locator('.satc-cut-say')).toHaveText('This ride: Closes Fri 9 Jan, 20:00');
    await imc.locator('input[id$="-cno"]').fill('  IMC bookings close   every Friday evening ');
    await imc.locator('input[id$="-cna"]').fill('تُغلق حجوزات IMC مساء كل جمعة');
    // CLUB never closes: no rule fields until a kind is picked, then 24 hours before by default
    const club = dlg.locator('.satc-row[data-code="CLUB"]');
    await expect(club.locator('.satc-cut-kind')).toHaveValue('');
    await expect(club.locator('.satc-note')).toHaveCount(0);
    await club.locator('.satc-cut-kind').selectOption('before');
    await expect(club.locator('input[id$="-cn"]')).toHaveValue('24');
    await expect(club.locator('select[id$="-cu"]')).toHaveValue('h');
    await expect(club.locator('.satc-cut-say')).toHaveText('This ride: Closes Fri 9 Jan, 06:30');
    await club.locator('input[id$="-cn"]').fill('');
    await dlg.locator('.satc-save').click();
    await expect(page.locator('.toast').last()).toContainText('Set when the code closes, or choose Never.');
    expect(writes).toEqual([]);
    await club.locator('input[id$="-cn"]').fill('3');
    await club.locator('select[id$="-cu"]').selectOption('d');
    await expect(club.locator('.satc-cut-say')).toHaveText('This ride: Closed Wed 7 Jan, 06:30'); // 06:30 this morning has passed
    // EARLY (36 hours before) reads as 36 hours; it goes back to never
    const early = dlg.locator('.satc-row[data-code="EARLY"]');
    await expect(early.locator('input[id$="-cn"]')).toHaveValue('36');
    await expect(early.locator('select[id$="-cu"]')).toHaveValue('h');
    await early.locator('.satc-cut-kind').selectOption('');
    await expect(early.locator('.satc-cut-say')).toHaveCount(0);
    // ENDS closes on a date (shown in Saudi time), riders are not told the time; the time is moved and the switch put on
    const ends = dlg.locator('.satc-row[data-code="ENDS"]');
    await expect(ends.locator('input[type=datetime-local]')).toHaveValue('2099-01-09T18:00');
    await expect(ends.locator('input[id$="-cs"]')).not.toBeChecked();
    await expect(ends.locator('input[id$="-cno"]')).toHaveValue('See you next week');
    await ends.locator('input[type=datetime-local]').fill('2099-01-09T21:45');
    await ends.locator('input[id$="-cs"]').check();
    await dlg.locator('.satc-save').click();
    await expect.poll(() => writes.length).toBe(4);
    expect(writes.every((w) => w.m === 'PATCH')).toBe(true);
    // the rule's five columns are one choice and go together; nothing else of the code is sent
    const RULE = { close_mode: null, close_dow: null, close_time: null, close_mins: null, close_at: null };
    expect(writes.map((w) => [/code=eq\.(\w+)/.exec(w.url)![1], w.body])).toEqual([
      ['IMC', { ...RULE, close_mode: 'weekly', close_dow: 5, close_time: '20:00', close_note: 'IMC bookings close every Friday evening', close_note_ar: 'تُغلق حجوزات IMC مساء كل جمعة' }],
      ['CLUB', { ...RULE, close_mode: 'before', close_mins: 4320 }],
      ['EARLY', RULE],
      ['ENDS', { ...RULE, close_mode: 'at', close_at: '2099-01-09T18:45:00.000Z', close_show: true }],
    ]);
  });

  test('Edit codes: a code left as it is is not written, and a new code can carry its rule', async ({ page }) => {
    await boot(page, '2099-01-07T12:00:00+03:00');
    const writes = watch(page);
    let dlg = await open(page, true);
    await dlg.locator('.satc-save').click(); // nothing changed: the rule read from the database is the rule held
    await expect(page.locator('#confirm-modal .satc-dlg')).toHaveCount(0);
    expect(writes).toEqual([]);
    dlg = await open(page, true);
    await dlg.locator('.satc-add').click();
    await dlg.locator('#satc-anc-0').fill('NEW27');
    const nu = dlg.locator('.satc-row.satc-new');
    await nu.locator('.satc-cut-kind').selectOption('weekly'); // Thursday 23:59 to start with
    await expect(nu.locator('select[id$="-cd"]')).toHaveValue('4');
    await expect(nu.locator('input[type=time]')).toHaveValue('23:59');
    await expect(dlg.locator('#satc-anc-0')).toHaveValue('NEW27'); // the redraw kept what was typed
    await dlg.locator('.satc-save').click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0].body).toEqual([{ code: 'NEW27', name: '', places: null, active: true, fee: null, logo: null, ...NOCUT, close_mode: 'weekly', close_dow: 4, close_time: '23:59' }]);
  });

  test('Edit codes, This ride: as the list, never, its own time, close it now, and back to the list', async ({ page }) => {
    await boot(page, '2099-01-07T12:00:00+03:00', { saturday_code_rides: [
      { session_id: SAT, code: 'ENDS', active: null, own_places: false, places: null, own_fee: false, fee: null, own_close: true, close_at: '2099-01-08T09:00:00+00:00' },
    ] });
    const writes = watch(page);
    const dlg = await open(page, false);
    const sel = (code: string) => dlg.locator(`.satc-row[data-code="${code}"] select[id^="satc-rc-"]`);
    // the list's own time on this ride is said in "As the list"
    await expect(sel('IMC')).toHaveValue('list');
    await expect(sel('IMC').locator('option').first()).toHaveText('As the list (Thu 8 Jan, 23:59)');
    await expect(sel('CLUB').locator('option').first()).toHaveText('As the list (Never)');
    await expect(dlg.locator('.satc-row[data-code="IMC"] .satc-who .satc-cut')).toHaveText('Closes Thu 8 Jan, 23:59');
    // IMC never closes on this ride; CLUB gets a time of its own; EARLY is closed this minute; ENDS goes back to the list
    await sel('IMC').selectOption('never');
    await expect(dlg.locator('.satc-row[data-code="IMC"] .satc-who .satc-cut')).toHaveCount(0);
    await sel('CLUB').selectOption('at');
    await dlg.locator('.satc-save').click(); // a time of its own with no time typed
    await expect(page.locator('.toast').last()).toContainText('Set when the code closes, or choose Never.');
    expect(writes).toEqual([]);
    await dlg.locator('.satc-row[data-code="CLUB"] input[type=datetime-local]').fill('2099-01-09T20:15');
    await sel('EARLY').selectOption('now');
    await expect(dlg.locator('.satc-row[data-code="EARLY"] .satc-who .satc-cut')).toHaveText('Closed Wed 7 Jan, 12:00');
    await expect(dlg.locator('.satc-row[data-code="EARLY"] .satc-who .satc-cut')).toHaveClass(/is-shut/);
    await expect(sel('ENDS')).toHaveValue('at');
    await expect(dlg.locator('.satc-row[data-code="ENDS"] input[type=datetime-local]')).toHaveValue('2099-01-08T12:00');
    await sel('ENDS').selectOption('list');
    await expect(dlg.locator('.satc-row[data-code="CLUB"] input[type=datetime-local]')).toHaveValue('2099-01-09T20:15'); // kept through the redraws
    await dlg.locator('.satc-save').click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0].url).toContain('on_conflict=session_id,code');
    expect(writes[0].body).toEqual([
      { session_id: SAT, code: 'IMC', own_close: true, close_at: null },
      { session_id: SAT, code: 'CLUB', own_close: true, close_at: '2099-01-09T17:15:00.000Z' },
      { session_id: SAT, code: 'EARLY', own_close: true, close_at: '2099-01-07T09:00:00.000Z' },
      { session_id: SAT, code: 'ENDS', own_close: false, close_at: null }, // nothing of its own left on this ride
    ]);
  });

  // Full review 2026-12-25 (app-09#1): the five-minute refresh named its columns and the closing ones were not among them,
  // so every rule left the panel, and the dialog's next Save (a new name) wrote "never closes" over the database's rules.
  test('the refresh without the logos keeps every other column, and a new name leaves the closing rule alone', async ({ page }) => {
    await boot(page, '2099-01-07T12:00:00+03:00');
    const line = page.locator('#tab-queue .satc-panel .satc-li').nth(0);
    await expect(line.locator('.satc-cut')).toHaveText('Closes Thu 8 Jan, 23:59');
    const asked: string[] = [];
    // the database answers the columns it is asked for, as PostgREST does
    await page.route(/\/rest\/v1\/saturday_codes\?/, (r) => {
      if (r.request().method() !== 'GET') return r.fallback();
      const sel = new URL(r.request().url()).searchParams.get('select') || '*';asked.push(sel);
      const out = codes.map((c) => ({ ...c, added_later: 'x' }) as Record<string, unknown>).map((c) => (sel === '*' ? c : Object.fromEntries(sel.split(',').map((k) => [k, c[k] ?? null]))));
      return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(out) });
    });
    await page.evaluate(`S._satc.at=0;_satcLoad()`);
    await expect.poll(() => page.evaluate(`S._satc.busy`)).toBe(false);
    expect(asked).toHaveLength(1);
    expect(asked[0].split(',')).not.toContain('logo');
    expect(asked[0]).not.toBe('*');
    await expect(line.locator('.satc-cut')).toHaveText('Closes Thu 8 Jan, 23:59');
    // a column added later comes with the next whole read, and the refreshes after it keep it
    await page.evaluate(`_satcLoad(true)`);
    await expect.poll(() => page.evaluate(`S._satc.busy===false&&S._satc.codes[0].added_later`)).toBe('x');
    await page.evaluate(`S._satc.at=0;_satcLoad()`);
    await expect.poll(() => page.evaluate(`S._satc.busy`)).toBe(false);
    expect(asked[2].split(',')).toEqual(expect.arrayContaining(['added_later', 'close_mode', 'close_note_ar']));
    const writes = watch(page);
    const dlg = await open(page, true);
    await expect(dlg.locator('.satc-row[data-code="IMC"] .satc-cut-kind')).toHaveValue('weekly');
    await dlg.locator('.satc-row[data-code="IMC"] input[id^="satc-ln-"]').fill('IMC team');
    // a rule a colleague changes while the dialog is open is not written back either
    await page.evaluate(`S._satc.codes=S._satc.codes.map(c=>c.code==='EARLY'?{...c,close_mins:60}:c)`);
    await dlg.locator('.satc-save').click();
    await expect(dlg).toHaveCount(0);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ m: 'PATCH', url: expect.stringContaining('code=eq.IMC') });
    expect(writes[0].body).toEqual({ name: 'IMC team' });
  });

  test('Save again after a refused write sends a new code over itself, and a code removed elsewhere leaves the dialog', async ({ page }) => {
    await boot(page, '2099-01-07T12:00:00+03:00');
    const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    let refuse = true;
    await page.route(/\/rest\/v1\/saturday_code_rides\?/, (r) => (r.request().method() === 'POST' && refuse
      ? r.fulfill({ status: 403, headers: cors, body: JSON.stringify({ code: '42501', message: 'permission denied' }) }) : r.fallback()));
    const writes = watch(page);
    let dlg = await open(page, false);
    await dlg.locator('.satc-add').click();
    await dlg.locator('#satc-rnc-0').fill('NEW28');
    await dlg.locator('.satc-save').click();
    await expect.poll(() => writes.length).toBe(2);
    await expect(dlg.locator('.satc-save')).toBeEnabled();
    expect(writes[0].url).not.toContain('on_conflict');
    refuse = false;
    await page.evaluate(`closeErrorBar()`); // the refusal's bar lies over the dialog's foot at this width
    await dlg.locator('.satc-save').click();
    await expect(dlg).toHaveCount(0);
    expect(writes).toHaveLength(4);
    expect(writes[2].url).toContain('saturday_codes?on_conflict=code'); // already added: over itself, not refused as a double
    // CLUB was removed on another device: nothing is made again under its name, the rest of the dialog stays
    await page.route(/\/rest\/v1\/saturday_codes\?.*code=eq\.CLUB/, (r) => (r.request().method() === 'PATCH' ? r.fulfill({ status: 200, headers: cors, body: '[]' }) : r.fallback()));
    await page.route(/\/rest\/v1\/saturday_codes\?select=code$/, (r) => (r.request().method() === 'GET' ? r.fulfill({ status: 200, headers: cors, body: JSON.stringify([{ code: 'IMC' }, { code: 'EARLY' }, { code: 'ENDS' }]) }) : r.fallback()));
    dlg = await open(page, true);
    await dlg.locator('.satc-row[data-code="CLUB"] input[id^="satc-ln-"]').fill('Club two');
    await dlg.locator('.satc-row[data-code="ENDS"] input[id^="satc-ln-"]').fill('Campaign two');
    await dlg.locator('.satc-save').click();
    await expect(page.locator('.toast').last()).toContainText('just changed on another device');
    await expect(dlg.locator('.satc-row[data-code="CLUB"]')).toHaveCount(0);
    await expect(dlg.locator('.satc-row[data-code="ENDS"] input[id^="satc-ln-"]')).toHaveValue('Campaign two');
    await dlg.locator('.satc-save').click();
    await expect(dlg).toHaveCount(0);
    expect(writes.at(-1)!.body).toEqual({ name: 'Campaign two' });
  });

  // The database answers an update it turns away with no row and no error: the edit right gone (the codes still read), or the
  // account's access hours over (nothing reads any more).
  for (const [why, left] of [['the edit right was taken away', null], ['the access hours ended', []]] as [string, unknown[] | null][]) {
    test(`a changed code the database turns away stays in the dialog as typed, and the refusal is said: ${why}`, async ({ page }) => {
      await boot(page, '2099-01-07T12:00:00+03:00');
      const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      await page.route(/\/rest\/v1\/saturday_codes\?.*code=eq\./, (r) => (r.request().method() === 'PATCH' ? r.fulfill({ status: 200, headers: cors, body: '[]' }) : r.fallback()));
      if (left) await page.route(/\/rest\/v1\/saturday_codes\?select=code$/, (r) => (r.request().method() === 'GET' ? r.fulfill({ status: 200, headers: cors, body: JSON.stringify(left) }) : r.fallback()));
      const writes = watch(page);
      const dlg = await open(page, true);
      const places = dlg.locator('.satc-row[data-code="IMC"] input[id^="satc-lp-"]');
      await places.fill('35');
      await dlg.locator('.satc-save').click();
      await expect(page.locator('#err-bar-el')).toContainText(await page.evaluate(`t('errWritePerm')`) as string);
      await expect(page.locator('.toast').filter({ hasText: 'just changed on another device' })).toHaveCount(0);
      await expect(places).toHaveValue('35');
      await page.evaluate(`closeErrorBar()`);
      await dlg.locator('.satc-save').click(); // still to be saved: sent again, not closed as if done
      await expect.poll(() => writes.length).toBe(2);
      expect(writes[1].body).toEqual({ places: 35 });
      await expect(places).toHaveValue('35');
    });
  }

  test('the words are in Arabic too, and the day and hour follow the language', async ({ page }) => {
    await boot(page, '2099-01-07T12:00:00+03:00');
    await page.evaluate(`setLang('ar')`);
    await page.waitForFunction(`_langLoaded('ar')`);
    await page.evaluate(`renderStaffQueue()`);
    const cut = page.locator('#tab-queue .satc-panel .satc-li').nth(0).locator('.satc-cut');
    await expect(cut).toContainText('يُغلق');
    await expect(cut).toContainText('11:59');
  });
});


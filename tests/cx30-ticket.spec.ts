import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// The customer-experience round of 30 Dec 2026, the ticket's package: a circuit night is named Open Sports Day after the booking
// too (44), a ride we called off keeps its reason and the next date to book (45), Cancel offers Move to another date first (46),
// the move has one name (47), a total with money in it says VAT included (40), the workshop's ticket carries its bank transfer
// (48), and a bike type that ran out today is said on the ticket (57). Invented names, stubbed data.

const NOW = '2027-01-06T09:00:00Z', today = '2027-01-06'; // noon in Jeddah on a fixed day: tonight's ride is still ahead whenever the suite runs
const off = (k: number) => { const [y, m, d] = today.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10); };
const jcc = (id: string, date: string, o: Record<string, unknown> = {}) => ({ id, day: 'Sunday', session_date: date, capacity: 20, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":20}', ...o });
let n = 0;
const bk = (sid: string, date: string, o: Record<string, unknown> = {}) => ({ id: 'q' + (++n) + 'abcdefg', name: 'Spec Rider', customer_id: 'c1', session_id: sid, session_day: 'Sunday', session_date: date, queue_num: n, status: 'waiting', paid: false, price: 75, type_preference: 'Road', height: 175, size: 'M', created_at: '2027-01-04T10:00:00Z', ...o });
const offRow = (sid: string, date: string, o: Record<string, unknown> = {}) => bk(sid, date, { status: 'cancelled', cancelled_by: 'staff', cancel_reason: 'session_cancelled', cancelled_at: '2027-01-05T10:00:00Z', ...o });
const calledOff = { status: 'closed', cancelled_at: '2027-01-05T10:00:00Z', ride_status: 'cancelled' };
const TP = off(6) + '-tp';
const paint = { id: TP, day: 'Saturday', session_date: off(6), status: 'open', capacity: 20, created_at: 1, event_kind: 'community', ride_kind: 'paint', needs_approval: false, hide_queue: true, spots: 20, open_to_all: false, paid_ride: true, price: 130, location: 'Red Mug Caffe', meet_name: 'Red Mug Caffe', bike_slots: '{"_time":"15:00 - 18:00"}' };
const tpRow = (o: Record<string, unknown> = {}) => bk(TP, off(6), { type_preference: 'None', size: '', price: 130, height: null, ...o });

async function open(page: Page, sessions: unknown[], queue: unknown[], fx: Record<string, unknown> = {}, lang = 'en') {
  n = 0;
  await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }, lang);
  await stubSupabase(page, { bikes: [], sessions, queue_entries: queue, 'rpc:community_member': true, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`goCustomer('myrides')`);
  await expect(page.locator('#tab-myrides .page-title')).toBeVisible();
}
const idOf = (page: Page, sid: string) => page.evaluate(`getQueue().find(e=>e.sessionId===${JSON.stringify(sid)}).id`) as Promise<string>;
const rides = (page: Page) => page.locator('#tab-myrides');

test.describe('@customer:bookings cx30 the night is Open Sports Day, the circuit is its place (44)', () => {
  test('Bookings rows, the More title, the cancel box and past rides name the night; the row prints the circuit as its logo only', async ({ page }) => {
    await open(page, [jcc('u1', off(1)), jcc('u3', off(3)), jcc('p5', off(-5), { status: 'closed' })],
      [bk('u1', off(1)), bk('u3', off(3)), bk('p5', off(-5), { status: 'done', paid: true })]);
    const row = rides(page).locator('#up-u3');
    await expect(row.locator('.mr-up-n')).toHaveText('Open Sports Day');
    await expect(row).not.toContainText('Jeddah Corniche Circuit');
    await expect(rides(page).locator('.ticket-card:not(.mr-up)').first()).toHaveAttribute('aria-label', /^Open Sports Day/);
    await expect(rides(page)).not.toContainText('Jeddah Corniche Circuit ·');
    const id = await idOf(page, 'u3');
    await page.evaluate(`_tkActsOpen(${JSON.stringify(id)},'cal.share.edit.resch.cancel')`);
    await expect(page.locator('.tk-acts-dlg .chrome-dt')).toContainText('Open Sports Day');
    await page.locator('.tk-act-cancel').click();
    await expect(page.locator('#cancel-reason-modal #cr-bk')).toContainText('Open Sports Day');
    // staff screens keep the circuit's name
    expect(await page.evaluate(`(()=>{const v=S.view;S.view='staff';const a=[_evName(_sessGet('u3')),_evKindName('jcc')];S.view=v;return a.concat([_evName(_sessGet('u3')),_evKindName('jcc')]);})()`))
      .toEqual(['Jeddah Corniche Circuit', 'Jeddah Corniche Circuit', 'Open Sports Day', 'Open Sports Day']);
  });

  test('"You\'re booked" says the name once and the circuit once, as the place', async ({ page }) => {
    await open(page, [jcc('u2', off(2))], [bk('u2', off(2))]);
    await page.evaluate(`(()=>{S.lastTickets=[getQueue().find(e=>e.sessionId==='u2')];S.custTab='register';renderRegister();})()`);
    const ok = page.locator('#tab-register .bk-ok');
    await expect(ok.locator('.bk-ok-s')).toContainText('Open Sports Day');
    await expect(ok.locator('.bk-ok-s')).not.toContainText('Jeddah Corniche Circuit');
    expect(((await ok.innerText()).match(/Jeddah Corniche Circuit/g) || []).length).toBe(1);
  });

  test('Arabic', async ({ page }) => {
    await open(page, [jcc('u1', off(1)), jcc('u3', off(3))], [bk('u1', off(1)), bk('u3', off(3))], {}, 'ar');
    await expect(rides(page).locator('#up-u3 .mr-up-n')).toHaveText('يوم الرياضة المفتوح');
  });
});

test.describe('@customer:bookings cx30 a ride we called off (45)', () => {
  test('its row says why and keeps Book with the next date that has places, which opens that date', async ({ page }) => {
    await open(page, [jcc('u2', off(2), { ...calledOff, off_reason: 'wind' }), jcc('u4', off(4), { status: 'full' }), jcc('u6', off(6))], [offRow('u2', off(2))]);
    const row = rides(page).locator('#mrcx-u2');
    await expect(row.locator('.mr-cx-chip')).toHaveText('Cancelled by us');
    await expect(row.locator('.mr-cx-why')).toHaveText('Strong wind');
    const b = row.locator('.mr-cx-nx');
    await expect(b).toHaveText(/^Book \w{3} \d{1,2} \w{3}$/);
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(`_bookOnTxt(_sessGet('u6'))`)).toBe(await b.innerText()); // the full night is passed over
    await b.click();
    await expect.poll(() => page.evaluate(`S.custTab+'|'+S.selSession`)).toBe('register|u6');
  });

  test('no reason given: the button alone; no date ahead: the quiet row', async ({ page }) => {
    await open(page, [jcc('u2', off(2), calledOff), jcc('u6', off(6)), jcc('u9', off(9), { ...calledOff, off_reason: 'other' })], [offRow('u2', off(2)), offRow('u9', off(9))]);
    await expect(rides(page).locator('#mrcx-u2 .mr-cx-why')).toHaveCount(0);
    await expect(rides(page).locator('#mrcx-u2 .mr-cx-nx')).toHaveCount(1);
    await expect(rides(page).locator('#mrcx-u9 .mr-cx-why')).toHaveCount(0);
    await expect(rides(page).locator('#mrcx-u9 button')).toHaveCount(0); // nothing after it
  });

  test('a booking staff cancelled for another reason, and one the rider cancelled, are as before', async ({ page }) => {
    await open(page, [jcc('u2', off(2)), jcc('u4', off(4)), jcc('u6', off(6))],
      [offRow('u2', off(2), { cancel_reason: 'duplicate' }), bk('u4', off(4), { status: 'cancelled', cancelled_by: 'customer', cancel_reason: 'plans', cancelled_at: '2027-01-05T10:00:00Z' })]);
    await expect(rides(page).locator('#mrcx-u2 button')).toHaveCount(0);
    await expect(rides(page).locator('#mrcx-u2 .mr-cx-why')).toHaveCount(0);
    await expect(rides(page).locator('#mrcx-u4 .mr-cx-back')).toHaveText('Book again');
  });

  test('Arabic', async ({ page }) => {
    await open(page, [jcc('u2', off(2), { ...calledOff, off_reason: 'dust' }), jcc('u6', off(6))], [offRow('u2', off(2))], {}, 'ar');
    await expect(rides(page).locator('#mrcx-u2 .mr-cx-why')).toHaveText('غبار');
    await expect(rides(page).locator('#mrcx-u2 .mr-cx-nx')).toContainText('حجز');
  });
});

test.describe('@customer:bookings cx30 Move to another date first, then Cancel (46, 47)', () => {
  test('a circuit booking with another date: the dates to move to first and Cancel under them, the reasons only after Cancel', async ({ page }) => {
    await open(page, [jcc('u2', off(2)), jcc('u4', off(4)), jcc('u6', off(6))], [bk('u2', off(2))]);
    const id = await idOf(page, 'u2');
    await page.evaluate(`_tkActsOpen(${JSON.stringify(id)},'cal.share.edit.resch.cancel')`);
    await expect(page.locator('.tk-acts-dlg .tk-act')).toHaveText(['Add to calendar', 'Share', 'Edit', 'Move to another date', 'Cancel']);
    await page.locator('.tk-act-cancel').click();
    const dlg = page.locator('#cancel-reason-modal');
    await expect(dlg.locator('#cr-mvt')).toHaveText('Move to another date');
    await expect(dlg.locator('#cr-mvl button')).toHaveCount(2);
    await expect(dlg.locator('#cr-mvl .dk-rs-st')).toHaveText(['Available', 'Available']);
    await expect(dlg.locator('.cr-acts button')).toHaveText(['Cancel booking', 'Keep booking']);
    await expect(dlg.locator('input[name="cr-reason"]')).toHaveCount(0);
    await expect(dlg.locator('#cr-title')).toHaveCount(0);
    await expect(dlg.getByRole('dialog')).toHaveAccessibleName(/Open Sports Day/);
    for (const b of await dlg.locator('button:visible').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const top = async (l: string) => (await dlg.locator(l).first().boundingBox())!.y;
    expect(await top('#cr-mvl button')).toBeLessThan(await top('.cr-acts .cr-go')); // the move stands before Cancel
    await dlg.locator('.cr-go').click();
    await expect(dlg.locator('#cr-title')).toHaveText('Why are you cancelling?');
    await expect(dlg.locator('input[name="cr-reason"]').first()).toBeFocused();
    await expect(dlg.locator('#cr-mvl')).toHaveCount(0);
    await expect(dlg.locator('.cr-acts button')).toHaveText(['Cancel booking', 'Keep booking']);
  });

  test('many dates on a small phone: they scroll on their own, and Cancel stays in sight under them', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, [2, 3, 4, 5, 6, 7, 8, 9].map((k) => jcc('u' + k, off(k))), [bk('u2', off(2))]);
    await page.evaluate(`showCancelReasonModal(${JSON.stringify(await idOf(page, 'u2'))})`);
    const dlg = page.locator('#cancel-reason-modal');
    await expect(dlg.locator('#cr-mvl button')).toHaveCount(7);
    await expect(dlg.locator('.cr-go')).toBeInViewport({ ratio: 1 });
    await dlg.locator('#cr-mvl button').last().scrollIntoViewIfNeeded();
    await expect(dlg.locator('#cr-mvl button').last()).toBeInViewport();
    await expect(dlg.locator('.cr-go')).toBeInViewport({ ratio: 1 });
  });

  // a move answered after `wait` ms, and what was sent
  async function moves(page: Page, id: string, wait = 0) {
    const sent: Record<string, unknown>[] = [];
    await page.route(/\/rest\/v1\/rpc\/customer_booking_change/, async (route) => {
      sent.push((route.request().postDataJSON() as { p_change: Record<string, unknown> }).p_change);
      if (wait) await new Promise((r) => setTimeout(r, wait));
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
        body: JSON.stringify({ ok: true, applied: true, rows: [{ id, name: 'Spec Rider', now: { status: 'waiting' } }], wait: [], more: 0, lockers: 0 }) });
    });
    await page.evaluate(`S.loggedIn=getSession();S._chgGone=false`);
    return sent;
  }

  test('two quick taps on Cancel in More move nothing, and the keyboard starts on the dialog, not on a date', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, [1, 3, 4, 5, 6, 7, 8, 9].map((k) => jcc('u' + k, off(k))), [bk('u1', off(1))]);
    const id = await idOf(page, 'u1'), sent = await moves(page, id);
    await page.evaluate(`_loadRiderPart('attend')`);
    await page.evaluate(`_tkActsOpen(${JSON.stringify(id)},'cal.share.edit.resch.cancel')`);
    const at = await spot(page, '.tk-act-cancel');
    await page.mouse.click(...at);
    const dlg = page.locator('#cancel-reason-modal');
    await expect(dlg.locator('#cr-mvl button')).toHaveCount(7);
    await expect(dlg.locator('.modal-box')).toBeFocused();
    await page.mouse.click(...at);
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(`document.getElementById('cr-mvl').inert`)).toBe(false);
    expect(sent).toEqual([]);
    await expect(dlg.locator('#cr-mvl button')).toHaveCount(7); // still there, and now it can be used
    await dlg.locator('#cr-mvl button').first().click();
    await expect.poll(() => sent.map((c) => c.to)).toEqual(['u3']);
  });

  // where a finger on that button lands, once a tap there reaches it (the start screen has gone, the pop-up stands still)
  async function spot(page: Page, sel: string): Promise<[number, number]> {
    await page.locator(sel).click({ trial: true });
    const b = (await page.locator(sel).boundingBox())!;
    return [b.x + b.width / 2, b.y + b.height / 2];
  }
  // the first tap on the button at `sel`, then at once a second one at the very same place
  async function twice(page: Page, sel: string) {
    const at = await spot(page, sel);
    await page.mouse.click(...at);
    const box = page.locator('#reschedule-modal .modal-box');
    await expect(box).toBeFocused();
    await page.mouse.click(...at);
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(`[...document.querySelectorAll('#reschedule-modal .dk-rs-opt')].filter(b=>b.inert).length`)).toBe(0);
  }
  for (const dates of [2, 4, 7])
    test(`two quick taps on Move to another date in More move nothing, ${dates} dates to go to; then one tap on a date moves`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, [1, 3, 4, 5, 6, 7, 8, 9].slice(0, dates + 1).map((k) => jcc('u' + k, off(k))), [bk('u1', off(1))]);
      const id = await idOf(page, 'u1'), sent = await moves(page, id), L = page.locator('#reschedule-modal .dk-rs-opt');
      await page.evaluate(`_loadRiderPart('attend')`);
      await page.evaluate(`_tkActsOpen(${JSON.stringify(id)},'cal.share.edit.resch.cancel')`);
      await twice(page, '.tk-act-resch');
      expect(sent).toEqual([]);
      await expect(L).toHaveCount(dates);
      await L.first().click();
      await expect.poll(() => sent.map((c) => c.to)).toEqual(['u3']);
    });

  test('two quick taps on Move to another date under a type that ran out move nothing', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, [jcc('t0', off(0), { closed_types: ['Hybrid'] }), ...[1, 3, 4, 5].map((k) => jcc('u' + k, off(k)))], [bk('t0', off(0), { type_preference: 'Hybrid' })]);
    const sent = await moves(page, await idOf(page, 't0'));
    await page.evaluate(`_loadRiderPart('attend')`);
    await twice(page, '.tk-tyo button:last-child'); // on a date it does nothing, beside the dialog it closes it: where the ticket stands decides
    expect(sent).toEqual([]);
  });

  test('a move on its way: no second date, no Cancel and no Keep booking until the answer is here', async ({ page }) => {
    await open(page, [jcc('u2', off(2)), jcc('u4', off(4)), jcc('u6', off(6))], [bk('u2', off(2))]);
    const id = await idOf(page, 'u2'), sent = await moves(page, id, 1500);
    await page.evaluate(`showCancelReasonModal(${JSON.stringify(id)})`);
    const dlg = page.locator('#cancel-reason-modal');
    await dlg.locator('#cr-mvl button').first().click();
    await expect(dlg.locator('#cr-mvl button').first()).toHaveAttribute('aria-busy', 'true');
    await expect(dlg.locator('button:not([disabled])')).toHaveCount(0);
    await page.evaluate(`closeCancelReasonModal();_crMoveTo('u6')`);
    await page.mouse.click(4, 4); // beside the dialog
    await expect(dlg.locator('#cr-mvl')).toBeVisible();
    await expect(dlg.locator('[role="dialog"]')).toHaveCount(0);
    expect(sent.map((c) => c.to)).toEqual(['u4']);
  });

  test('a move that got no answer: the dialog can be used again', async ({ page }) => {
    await open(page, [jcc('u2', off(2)), jcc('u4', off(4))], [bk('u2', off(2))]);
    await page.route(/\/rest\/v1\/rpc\/customer_booking_change/, (route) => route.abort());
    await page.evaluate(`S.loggedIn=getSession();S._chgGone=false;showCancelReasonModal(${JSON.stringify(await idOf(page, 'u2'))})`);
    const dlg = page.locator('#cancel-reason-modal');
    await dlg.locator('#cr-mvl button').click();
    await expect(dlg.locator('#err-note')).toBeVisible();
    await expect(dlg.locator('#cr-mvl button')).toBeEnabled();
    await dlg.getByRole('button', { name: 'Keep booking' }).click();
    await expect(dlg.locator('[role="dialog"]')).toHaveCount(0);
  });

  for (const [w, h, riders, dates] of [[390, 844, 3, 5], [360, 640, 4, 5], [320, 640, 3, 3]])
    test(`a party of ${riders} at ${w}x${h}: Cancel and Keep booking stay in sight, over the riders and the dates`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await open(page, [jcc('u1', off(1)), ...Array.from({ length: dates }, (_, k) => jcc('d' + k, off(3 + k)))],
        Array.from({ length: riders }, (_, k) => bk('u1', off(1), { name: ['Sara Rider', 'Omar Rider', 'Lina Rider', 'Nora Rider'][k] })));
      await page.evaluate(`showCancelReasonModal(getQueue()[0].id)`);
      const dlg = page.locator('#cancel-reason-modal'), acts = dlg.locator('.cr-acts button');
      for (const b of [acts.first(), acts.last()]) await expect(b).toBeInViewport({ ratio: 1 });
      const inBox = () => page.evaluate(`(()=>{const b=document.querySelector('#cancel-reason-modal .modal-box').getBoundingClientRect(),k=document.querySelector('#cancel-reason-modal .cr-acts button:last-child').getBoundingClientRect();return k.bottom<=b.bottom;})()`);
      expect(await inBox()).toBe(true);
      await dlg.locator('#cr-mvl button').first().click(); // nobody ticked: who is asked, and it can be read over the buttons
      const err = dlg.locator('.cr-err').last();
      await expect(err).not.toBeEmpty();
      expect((await err.boundingBox())!.y + (await err.boundingBox())!.height).toBeLessThanOrEqual((await acts.first().boundingBox())!.y);
      expect(await inBox()).toBe(true);
    });

  test('a date tapped there moves the booking, and the dialog goes', async ({ page }) => {
    const rows = [bk('u2', off(2))];
    const moved: string[] = [];
    await open(page, [jcc('u2', off(2)), jcc('u4', off(4))], rows);
    page.on('request', (r) => { if (r.method() === 'POST' && /rpc\/customer_booking_update/.test(r.url())) moved.push(r.postData() || ''); });
    await page.evaluate(`S.loggedIn=getSession();showCancelReasonModal(${JSON.stringify(await idOf(page, 'u2'))})`);
    await page.locator('#cancel-reason-modal #cr-mvl button').click();
    await expect.poll(() => moved.join(' ')).toContain('"session_id":"u4"');
    await expect(page.locator('#cancel-reason-modal [role="dialog"]')).toHaveCount(0);
    expect(moved.join(' ')).not.toContain('cancelled');
  });

  test('a full date tapped there is asked first, over the dialog; Keep booking leaves both the booking and the dialog', async ({ page }) => {
    const sent: Record<string, unknown>[] = [];
    await open(page, [jcc('u2', off(2)), jcc('u4', off(4), { status: 'full' })], [bk('u2', off(2))]);
    const id = await idOf(page, 'u2');
    const rows = [{ id, name: 'Spec Rider', why: 'full', was: { status: 'waiting', type: 'Road', price: 75, paid: false, session: 'u2' }, now: { status: 'waitlist', type: 'Road', price: 75, paid: false, session: 'u4', queue_num: 3 } }];
    await page.route(/\/rest\/v1\/rpc\/customer_booking_change/, async (route) => {
      const c = (route.request().postDataJSON() as { p_change: Record<string, unknown> }).p_change; sent.push(c);
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
        body: JSON.stringify(c.agreed ? { ok: true, applied: true, rows, wait: [id], more: 0, lockers: 0 } : { ok: false, applied: false, error: 'confirm', rows, wait: [id], more: 0, lockers: 0 }) });
    });
    await page.evaluate(`S.loggedIn=getSession();S._chgGone=false;showCancelReasonModal(${JSON.stringify(id)})`);
    const dlg = page.locator('#cancel-reason-modal [role="dialog"]');
    await expect(dlg.locator('#cr-mvl .dk-rs-st-full')).toHaveText('Waitlist');
    await dlg.locator('#cr-mvl button').click();
    const ask = page.locator('#confirm-modal .chg-ask');
    await expect(ask).toBeVisible();
    await expect(ask.locator('.chg-no')).toHaveText('Keep booking');
    await ask.locator('.chg-no').click();
    await expect(ask).toHaveCount(0);
    await expect(dlg.locator('#cr-mvl button')).toBeVisible(); // nothing moved: the dialog as it was
    expect(sent.every((c) => !c.agreed)).toBe(true);
    await dlg.locator('#cr-mvl button').click();
    await page.locator('#confirm-modal .chg-yes').click();
    await expect.poll(() => sent.some((c) => !!c.agreed)).toBe(true);
    await expect(dlg).toHaveCount(0);
  });

  test('a party: who is ticked on the first step is still ticked when the reasons come, and nobody moves unticked', async ({ page }) => {
    await open(page, [jcc('u2', off(2)), jcc('u4', off(4))], [bk('u2', off(2)), bk('u2', off(2), { name: 'Sara Rider' })]);
    const id = await idOf(page, 'u2');
    await page.evaluate(`showCancelReasonModal(${JSON.stringify(id)})`);
    const dlg = page.locator('#cancel-reason-modal');
    await dlg.locator('#cr-mvl button').click();
    await expect(dlg.locator('.cr-err').last()).not.toBeEmpty(); // who is asked before anything moves
    await dlg.locator('.cr-who label').nth(1).click();
    await expect(dlg.locator('.cr-go')).toHaveText('Free 1 place');
    await dlg.locator('.cr-go').click();
    await expect(dlg.locator('#cr-title')).toBeVisible();
    expect(await dlg.locator('.cr-who input').evaluateAll((L) => L.map((i) => (i as HTMLInputElement).checked))).toEqual([false, true, false]);
    await expect(dlg.locator('.cr-go')).toHaveText('Free 1 place');
  });

  test('no other date to go to, or not a circuit night: the reasons at once, as before', async ({ page }) => {
    await open(page, [jcc('u2', off(2))], [bk('u2', off(2))]);
    await page.evaluate(`showCancelReasonModal(${JSON.stringify(await idOf(page, 'u2'))})`);
    await expect(page.locator('#cancel-reason-modal #cr-title')).toBeVisible();
    await expect(page.locator('#cancel-reason-modal #cr-mvl')).toHaveCount(0);
  });

  test('the dates to move to: those with a place first, then the full ones, each by date', async ({ page }) => {
    await open(page, [jcc('u2', off(2)), jcc('u3', off(3), { status: 'full' }), jcc('u5', off(5)), jcc('u7', off(7), { status: 'full' }), jcc('u9', off(9))], [bk('u2', off(2))],
      { 'rpc:customer_booking_change': { ok: false, error: 'confirm', wait: [], more: 0, lockers: 0, rows: [] } });
    await page.evaluate(`S.loggedIn=getSession();showRescheduleModal('u2')`);
    const L = page.locator('#reschedule-modal .dk-rs-opt, #reschedule-modal .dk-rs-opt-full');
    await expect(L).toHaveCount(4);
    expect(await L.evaluateAll((B) => B.map((b) => (b.querySelector('.dk-rs-st,.dk-rs-st-full') as HTMLElement).innerText.trim()))).toEqual(['Available', 'Available', 'Waitlist', 'Waitlist']);
    expect(await page.evaluate(`[...document.querySelectorAll('#reschedule-modal [data-on-click*="rescheduleBooking"]')].map(b=>JSON.parse(b.getAttribute('data-on-click'))[2])`)).toEqual(['u5', 'u9', 'u3', 'u7']);
  });

  test('Arabic: one name on the More list, the box and the dialog', async ({ page }) => {
    await open(page, [jcc('u2', off(2)), jcc('u4', off(4))], [bk('u2', off(2))], {}, 'ar');
    const id = await idOf(page, 'u2');
    await page.evaluate(`_tkActsOpen(${JSON.stringify(id)},'edit.resch.cancel')`);
    await expect(page.locator('.tk-act-resch')).toHaveText('نقل إلى موعد آخر');
    await page.locator('.tk-act-cancel').click();
    await expect(page.locator('#cancel-reason-modal #cr-mvt')).toHaveText('نقل إلى موعد آخر');
    await page.evaluate(`closeCancelReasonModal();S.loggedIn=getSession();showRescheduleModal('u2')`);
    await expect(page.locator('#dlgt-rescheduleTitle')).toHaveText('نقل إلى موعد آخر');
  });
});

test.describe('@customer:bookings cx30 a total says VAT included (40)', () => {
  test('the ticket and the review of a paid ride; a free one keeps the bare word', async ({ page }) => {
    const swim = { ...jcc('sw1', off(3), { event_kind: 'community', ride_kind: 'swim', location: null }) };
    await open(page, [jcc('u2', off(2)), jcc('u4', off(4)), swim], [bk('u2', off(2)), bk('sw1', off(3), { price: 0, type_preference: 'None' })], { 'rpc:customer_comm_access': true });
    await expect(rides(page).locator('.ticket-card:not(.mr-up) .cu-tk-total-k').first()).toHaveText('Total VAT included');
    await rides(page).locator('#up-sw1 .mr-up-strip').click();
    await expect(rides(page).locator('#up-sw1 .cu-tk-total-k')).toHaveText('Total');
    await expect(rides(page).locator('#up-sw1')).not.toContainText('VAT');
    await page.evaluate(`S.lastTickets=[];S.selEvent='jcc';S.selSession='u4';S.regQty=1;S.regRiderNames=[undefined];S.regBikeHeights=['175'];S.regBikeTypes=['Hybrid'];S.regStep=3;setCustTab('register')`);
    await expect(page.locator('#tab-register .cu-rv .cu-sum-lbl')).toHaveText('Total VAT included');
    await expect(page.locator('#tab-register .cu-rv .cu-sum-lbl .tot-vat')).toHaveText('VAT included');
  });

  test('a computer’s side card: the words go with a total of 0 and come back with a price', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const pw = off(6) + '-pw';
    await open(page, [{ id: pw, day: 'Tuesday', session_date: off(6), capacity: 30, status: 'open', created_at: 2, event_kind: 'community', ride_kind: 'petromin', paid_ride: true, needs_approval: false, hide_queue: false, title: 'Petromin Wednesday Ride', bike_slots: '{"_time":"20:00 - 22:00"}' }], []);
    await page.evaluate(`S.selEvent='community';S.selSession=${JSON.stringify(pw)};S.regQty=1;S.regRiderNames=['Spec Rider'];S.regBikeHeights=['175'];S.regBikeTypes=['Road'];S.regStep=2;setCustTab('register')`);
    const k = page.locator('#reg-side-lbl'), sum = page.locator('#reg-side-sum'), pill = (ty: string) => page.locator(`[data-type-slot="0"][data-type="${ty}"]`);
    await expect(k).toHaveText('Total VAT included');
    await pill('Own').click();
    await expect(sum).not.toHaveText(/[1-9]/);
    await expect(k).toHaveText('Total');
    await pill('Road').click();
    await expect(sum).toHaveText(/[1-9]/);
    await expect(k).toHaveText('Total VAT included');
  });

  test('Arabic', async ({ page }) => {
    await open(page, [jcc('u2', off(2))], [bk('u2', off(2))], {}, 'ar');
    await expect(rides(page).locator('.cu-tk-total-k').first()).toHaveText('الإجمالي شامل الضريبة'); // the Total, then the two words beside it
  });
});

test.describe('@customer:paint cx30 the workshop ticket carries its bank transfer (48)', () => {
  test('Pay by bank transfer and Upload receipt; the pop-up has the account with Copy, the reference and the receipt, and no date to pay by', async ({ page }) => {
    await open(page, [paint], [tpRow()], { 'rpc:customer_vl_ticket': true });
    const tk = rides(page).locator('.ticket-card').first();
    await expect(tk.locator('.vt-tk .vt-tk-q')).toHaveText('Transfer the amount and upload the receipt.');
    await expect(tk.locator('.cu-pay-due')).toContainText('Pending');
    const calls: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (/rpc\/customer_vl_ticket/.test(r.url())) calls.push(r.postDataJSON()); });
    await tk.locator('.vt-tk .btn-primary').click();
    const box = page.locator('#vl-ticket-gate .vt-box');
    await expect(box.locator('#vt-title')).toHaveText('Pay by bank transfer');
    expect(calls[0]).toMatchObject({ p_answer: 'buy', p_img: null });
    await expect(box.locator('#vt-sub')).toHaveText('Transfer the amount below to MicroMobility’s account and write your reference in the transfer note, then upload a picture of the receipt.');
    await expect(box.locator('.vt-row .vt-k')).toHaveText(['Amount', 'Account name', 'Bank', 'IBAN', 'Account number', 'Reference']);
    await expect(box.locator('.vt-row').first()).toContainText('130');
    await expect(box.locator('.vt-row').last().locator('.vt-v')).toHaveText(/^KB[A-Z0-9]{1,6}$/); // MicroMobility's own account and its reference, as the website's ticket
    await expect(box.locator('.vt-cp')).toHaveCount(4);
    await expect(box.locator('.pg-btn')).toHaveText('Send receipt');
    await expect(box.locator('.pg-btn')).toBeDisabled();
    const x = (await box.locator('.vt-x').boundingBox())!; // its close button has the size of the others
    expect(Math.min(x.width, x.height)).toBeGreaterThanOrEqual(44);
    await expect(box).not.toContainText(/QR|deadline|before|by \d/i);
  });

  test('a database that does not take it yet: the first tap puts the ticket back as it was, with nothing said', async ({ page }) => {
    await open(page, [paint], [tpRow()], { 'rpc:customer_vl_ticket': false, 'rpc:customer_token_ok': true });
    const tk = rides(page).locator('.ticket-card').first();
    await tk.locator('.vt-tk .btn-primary').click();
    await expect(rides(page).locator('.vt-tk')).toHaveCount(0);
    await expect(page.locator('#vl-ticket-gate .vt-box')).toHaveCount(0);
    await expect(page.locator('.toast')).toHaveCount(0);
    await expect(rides(page).locator('.cu-pay-due')).toContainText('Pending');
  });

  test('answered no because the sign-in ended, or because the place is gone: said as that, and the way to pay is not lost', async ({ page }) => {
    await open(page, [paint], [tpRow()], { 'rpc:customer_vl_ticket': false, 'rpc:customer_token_ok': true });
    // staff cancelled the place a minute ago: this phone does not know yet
    await page.evaluate(`(()=>{const o=loadData;loadData=async()=>{getQueue()[0].status='cancelled';loadData=o;};})()`);
    await rides(page).locator('.vt-tk .btn-primary').click();
    await expect(page.locator('.toast')).toContainText(await page.evaluate(`t('errChangedElsewhere')`) as string);
    expect(await page.evaluate(`!!S._tpNo`)).toBe(false);
    await page.evaluate(`(()=>{getQueue()[0].status='waiting';renderMyRides();})()`);
    await expect(rides(page).locator('.vt-tk')).toHaveCount(1);
    // the sign-in ended in another place
    await page.route(/rpc\/customer_token_ok/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: 'false' }));
    await rides(page).locator('.vt-tk .btn-primary').click();
    await expect.poll(() => page.evaluate(`!!getSession()`)).toBe(false);
    expect(await page.evaluate(`!!S._tpNo`)).toBe(false);
  });

  test('staff on a computer: the row has the reference and the receipt, one tap away, under its own heading', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.clock.setFixedTime(new Date(NOW));
    n = 0;
    await stubSupabase(page, { bikes: [], sessions: [paint, jcc('u2', off(2))], vl_receipts: [{ entry_id: 'q1abcdefg', img: 'data:image/png;base64,iVBORw0KGgo=' }],
      queue_entries: [tpRow({ vl_ticket: 'buy', vl_receipt_at: '2027-01-05T10:00:00Z' }), tpRow({ name: 'Paid Rider', customer_id: 'c2', paid: true, pay_method: 'cash' }), tpRow({ name: 'Owing Rider', customer_id: 'c4' }), bk('u2', off(2), { name: 'Night Rider', customer_id: 'c3' })] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('queue');S.sfSession='${TP}';renderStaffQueue()`);
    const table = page.locator('#tab-queue .queue-table-desktop-wrap'), row = (name: string) => table.locator('tbody tr', { hasText: name });
    await expect(table.locator('thead th', { hasText: 'Transfer receipt' })).toHaveCount(1);
    await expect(row('Spec Rider').locator('.ktb-ref')).toHaveText(/^KB[A-Z0-9]{1,6}$/);
    await expect(row('Spec Rider').locator('.vt-chip')).toHaveCount(1);
    await expect(row('Owing Rider').locator('.vt-chip')).toHaveText('Buying, no receipt'); // nothing was asked, so nothing is unanswered
    await expect(row('Paid Rider').locator('.vt-chip, .ktb-ref')).toHaveCount(0); // paid at the booth: nothing to look for
    await row('Spec Rider').locator('.vt-chip').click();
    await expect(page.locator('#vt-rc-title')).toHaveText('Transfer receipt');
    await page.locator('.vt-rc-box .x-close').click();
    // every session together: a circuit booking has no receipt, and its bike is not said a second time
    await page.evaluate(`S.sfSession='all';renderStaffQueue()`);
    await expect(row('Night Rider')).toHaveCount(1);
    await expect(row('Night Rider').locator('.kt-bike-cell, .vt-chip, .ktb-ref')).toHaveCount(0);
  });

  test('a paid place, a receipt sent, and a party of staff’s making', async ({ page }) => {
    await open(page, [paint], [tpRow({ paid: true })]);
    await expect(rides(page).locator('.vt-tk')).toHaveCount(0);
    await page.evaluate(`(()=>{const e=getQueue()[0];e.paid=false;e.vlTicket='buy';e.vlReceiptAt='2027-01-05T10:00:00Z';renderMyRides();})()`);
    await expect(rides(page).locator('.vt-tk-sent')).toContainText('Receipt sent');
    // a party (staff's booking): a block for each place still to pay, named
    await page.evaluate(`(()=>{const e=getQueue()[0];e.vlReceiptAt=null;e.vlTicket=null;S.queue.push({...e,id:'q9zzzzzzz',name:'Sara Rider',queueNum:9});_qbsMap=null;renderMyRides();})()`);
    await expect(rides(page).locator('.vt-tk .vt-tk-q')).toHaveText(['Spec Rider: Transfer the amount and upload the receipt.', 'Sara Rider: Transfer the amount and upload the receipt.']);
  });

  test('Arabic', async ({ page }) => {
    await open(page, [paint], [tpRow()], { 'rpc:customer_vl_ticket': true }, 'ar');
    await expect(rides(page).locator('.vt-tk .vt-tk-q')).toHaveText('يُرجى تحويل المبلغ ورفع الإيصال.');
    await rides(page).locator('.vt-tk .btn-primary').click();
    await expect(page.locator('#vl-ticket-gate #vt-sub')).toHaveText('يُرجى تحويل المبلغ أدناه إلى حساب مايكروموبيليتي مع كتابة الرقم المرجعي في ملاحظة التحويل، ثم رفع صورة الإيصال.');
  });
});

test.describe('@customer:bookings cx30 a bike type that ran out tonight (57)', () => {
  test('the riders booked on it read it on today’s ticket, with another type and another date; nobody else does', async ({ page }) => {
    await open(page, [jcc('t0', off(0), { closed_types: ['Hybrid'] }), jcc('u2', off(2), { closed_types: ['Hybrid'] }), jcc('u4', off(4))],
      [bk('t0', off(0), { type_preference: 'Hybrid' }), bk('u2', off(2), { type_preference: 'Hybrid' })]);
    const box = rides(page).locator('.tk-tyo');
    await expect(box).toHaveCount(1); // today's ticket only
    await expect(box.locator('.tk-tyo-t')).toHaveText('Hybrid has run out tonight');
    await expect(box.locator('button')).toHaveText(['Choose another bike type', 'Move to another date']);
    for (const b of await box.locator('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(box).not.toContainText(/\d/); // a type's name, never a count
    await box.locator('button').nth(1).click();
    await expect(page.locator('#dlgt-rescheduleTitle')).toHaveText('Move to another date');
    await page.locator('#reschedule-modal .x-close').click();
    await box.locator('button').first().click();
    await expect.poll(() => page.evaluate(`S.custTab+'|'+S.selSession`)).toBe('register|t0');
  });

  test('the only type still open is one this rider is not offered: Move to another date alone', async ({ page }) => {
    const all = ['Hybrid', 'Road', 'Mountain', 'Gravel', 'Kids'], btn = rides(page).locator('.tk-tyo button');
    await open(page, [jcc('t0', off(0), { closed_types: all }), jcc('u4', off(4))], [bk('t0', off(0), { type_preference: 'Hybrid' })]);
    await expect(btn).toHaveText(['Choose another bike type', 'Move to another date']); // Road Carbon is left, and offered
    await page.evaluate(`(()=>{const c=S.loggedIn||getSession(),r=(S.customers||[]).find(x=>x.id===c.id)||c;r.hidden_types='Road Carbon';renderMyRides();})()`);
    await expect(btn).toHaveText(['Move to another date']);
  });

  test('staff closing a type on a circuit night read that its riders are told; on another ride they do not', async ({ page }) => {
    await page.clock.setFixedTime(new Date(NOW));
    await stubSupabase(page, { bikes: [], sessions: [jcc('t0', off(0)), jcc('w1', off(1), { ride_kind: 'wed', event_kind: 'community' })], queue_entries: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('sessions')`);
    await expect.poll(() => page.evaluate(`typeof showTypeClose`)).toBe('function');
    const body = page.locator('#tc-box .chrome-dbody');
    await page.evaluate(`showTypeClose('t0')`);
    await expect(body).toContainText('read on their ticket that it has run out');
    await page.evaluate(`closeConfirm();showTypeClose('w1')`);
    await expect(body).toContainText('Tap a type to close it.');
    await expect(body).not.toContainText('run out');
  });

  test('not for a type still open, a rider checked in, or one with a bike set aside', async ({ page }) => {
    await open(page, [jcc('t0', off(0), { closed_types: ['Mountain'] }), jcc('u4', off(4))], [bk('t0', off(0), { type_preference: 'Hybrid' })]);
    await expect(rides(page).locator('.ticket-card').first()).toBeVisible();
    await expect(rides(page).locator('.tk-tyo')).toHaveCount(0);
    await page.evaluate(`(()=>{_sessGet('t0').closed_types=['Hybrid'];renderMyRides();})()`);
    await expect(rides(page).locator('.tk-tyo')).toHaveCount(1);
    await page.evaluate(`(()=>{getQueue()[0].toReserve=true;renderMyRides();})()`);
    await expect(rides(page).locator('.tk-tyo')).toHaveCount(0);
    await page.evaluate(`(()=>{const e=getQueue()[0];e.toReserve=false;e.checkedInAt='2027-01-06T08:00:00Z';renderMyRides();})()`);
    await expect(rides(page).locator('.tk-tyo')).toHaveCount(0);
  });

  test('Arabic', async ({ page }) => {
    await open(page, [jcc('t0', off(0), { closed_types: ['Hybrid'] }), jcc('u4', off(4))], [bk('t0', off(0), { type_preference: 'Hybrid' })], {}, 'ar');
    await expect(rides(page).locator('.tk-tyo-t')).toHaveText('لم يعد نوع هجين متوفراً الليلة');
    await expect(rides(page).locator('.tk-tyo button')).toHaveText(['اختيار نوع دراجة آخر', 'نقل إلى موعد آخر']);
  });
});

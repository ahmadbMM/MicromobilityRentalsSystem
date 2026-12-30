import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// A rider's change is said first (the user, 2026-12-30: "if modifying or editing their booking would make them have to pay
// more or move them to the waitlist make them confirm it while telling them clearly what will happen especially the waitlist
// and that they would need to wait"). A move and an edit go to customer_booking_change (20261230200000) as one write. Where
// a rider would wait, the booking would cost more or a locker could not come along, the database answers "confirm" with the
// facts and keeps nothing: the page asks, and sends the change again with what the rider said yes to. A full night can now be
// picked in the list of nights (it says Waitlist), and a rider already on a booking can pick a bike type with no place left.
// A database without the function saves row by row, as before. All Supabase traffic is stubbed; invented riders only.

const NOW = new Date('2099-05-04T12:00:00+03:00');
const A = '2099-05-05', B = '2099-05-07', C = '2099-05-08', D = '2099-05-09';
const night = (id: string, day: string, extra: Record<string, unknown> = {}) => ({
  id, day, session_date: id, capacity: 3, status: 'open', created_at: 1, bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 3 }), ...extra,
});
const sessions = [
  night(A, 'Tuesday'), night(B, 'Thursday'),
  night(C, 'Friday', { status: 'full' }),                                   // staff said Full
  night(D, 'Saturday', { bike_slots: JSON.stringify({ _time: '21:00 - 23:00', Road: 1, Hybrid: 2 }) }),   // its one Road is taken
];
const row = (id: string, sid: string, name: string, extra: Record<string, unknown> = {}) => ({
  id, session_id: sid, session_day: sessions.find((s) => s.id === sid)!.day, session_date: sid, queue_num: 1, name, phone: '0500000001',
  customer_id: 'c1', type_preference: 'Hybrid', height: 175, size: 'M', status: 'waiting', paid: false, price: 80, registered_at: '2099-05-01T10:00:00Z', ...extra,
});
const other = (id: string, sid: string, ty = 'Hybrid', qn = 7) => row(id, sid, 'Other ' + id, { customer_id: 'zz', phone: '', type_preference: ty, queue_num: qn });

type Call = { p_change: Record<string, unknown> };
type Answer = Record<string, unknown> | ((change: Record<string, unknown>, n: number) => Record<string, unknown>);

/** Answers customer_booking_change with `answers` in turn (the last one again after that) and keeps what was sent. */
async function change(page: Page, ...answers: Answer[]) {
  const calls: Record<string, unknown>[] = [];
  await page.route(/\/rest\/v1\/rpc\/customer_booking_change/, async (route) => {
    const sent = (route.request().postDataJSON() as Call).p_change;
    calls.push(sent);
    const a = answers[Math.min(calls.length, answers.length) - 1];
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(typeof a === 'function' ? a(sent, calls.length) : a) });
  });
  return calls;
}
const now = (status: string, session: string, type = 'Hybrid', price = 80) => ({ status, type, price, paid: false, session, queue_num: 4 });
const was = (session: string, type = 'Hybrid', price = 80, status = 'waiting') => ({ status, type, price, paid: false, session });
const applied = (rows: Record<string, unknown>[] = []) => ({ ok: true, applied: true, rows, wait: [], more: 0, lockers: 0 });
const confirm = (rows: Record<string, unknown>[], wait: string[], more = 0, lockers = 0) => ({ ok: false, applied: false, error: 'confirm', rows, wait, more, lockers });

async function rider(page: Page, queue_entries: Record<string, unknown>[], fx: Fixtures = {}) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, queue_entries, bikes: [], 'rpc:customer_booking_update': true, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Sara Ali', height: 175 });
  await page.goto('/');
  await waitForSb(page);
}
const rpc = (page: Page, name: string) => {
  const calls: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes(`/rest/v1/rpc/${name}`)) calls.push(r.postDataJSON() as Record<string, unknown>); });
  return calls;
};
const openMove = (page: Page, sid = A) => page.evaluate(`S.loggedIn=getSession();showRescheduleModal('${sid}')`);
const opt = (page: Page, day: string) => page.locator('#reschedule-modal .dk-rs-opt', { hasText: day });
const ask = (page: Page) => page.locator('.chg-ask');

test.describe('@customer:bookings a move is said first', () => {
  test('a full night can be picked and says Waitlist; a night with room says Available', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali'), other('o1', D, 'Road')]);
    await openMove(page);
    await expect(opt(page, 'Thursday')).toContainText('Available');
    await expect(opt(page, 'Friday')).toContainText('Waitlist');           // staff said Full: it was not listed at all
    await expect(opt(page, 'Friday')).toBeEnabled();
    await expect(opt(page, 'Saturday')).toContainText('Available');        // a Hybrid rider: Road being full there is nothing to them
    await expect(page.locator('#reschedule-modal .dk-rs-opt-full')).toHaveCount(0);
  });

  test('a night with too few places for the party, or none for a rider\'s bike type, says Waitlist', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali', { type_preference: 'Road' }), row('m2', A, 'Noor Ali', { queue_num: 2 }),
      other('o1', B, 'Hybrid', 1), other('o2', B, 'Hybrid', 2), other('o3', D, 'Road')]);
    await openMove(page);
    await expect(opt(page, 'Thursday')).toContainText('Waitlist');         // one place left, two riders
    await expect(opt(page, 'Saturday')).toContainText('Waitlist');         // its one Road is taken
  });

  test('a move with nothing to say is made at once, in one write for the whole party', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali'), row('m2', A, 'Noor Ali', { queue_num: 2 })]);
    const calls = await change(page, applied([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waiting', B) }, { id: 'm2', name: 'Noor Ali', was: was(A), now: now('waiting', B) }]));
    const updates = rpc(page, 'customer_booking_update');
    await openMove(page);
    await opt(page, 'Thursday').click();
    await expect(page.locator('#reschedule-modal')).toBeHidden();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ session: A, to: B, ids: ['m1', 'm2'], apply: true });
    expect(calls[0]).not.toHaveProperty('agreed');
    expect(updates).toHaveLength(0);                                       // never row by row beside it
    await expect(ask(page)).toHaveCount(0);
  });

  test('a full night asks first: the waitlist, the place given up, the wait; Keep booking changes nothing', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali')]);
    const facts = confirm([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waitlist', C), why: 'date' }], ['m1']);
    const calls = await change(page, facts, facts, applied([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waitlist', C) }]));
    await openMove(page);
    await opt(page, 'Friday').click();
    await expect(ask(page)).toBeVisible();
    await expect(ask(page)).toHaveAttribute('role', 'alertdialog');
    await expect(ask(page).locator('#dlgt-chg')).toHaveText('You will be on the waitlist');
    const lines = ask(page).locator('.chg-b > div');
    await expect(lines).toHaveText([
      'Friday 8 May 2099 is fully booked.',
      'The place you have now is given up and goes to the next person waiting.',
      'You will have to wait: you only get a place if one opens up, and none may open. Your ticket will say so if one does.',
    ]);
    await expect(ask(page).locator('.chg-yes')).toHaveText('Join waitlist');
    await expect(ask(page).locator('.chg-no')).toHaveText('Keep booking');
    await expect(ask(page).locator('.chg-no')).toBeFocused();              // the safe answer has the keyboard
    await ask(page).locator('.chg-no').click();
    await expect(ask(page)).toHaveCount(0);
    await expect(opt(page, 'Friday')).toBeVisible();                       // the list again, for another night
    expect(calls).toHaveLength(1);                                         // nothing was sent after the no
    // and a yes sends the same move with what was agreed to
    await opt(page, 'Friday').click();
    await ask(page).locator('.chg-yes').click();
    await expect(page.locator('#reschedule-modal')).toBeHidden();
    expect(calls).toHaveLength(3);
    expect(calls[2]).toMatchObject({ session: A, to: C, ids: ['m1'], apply: true, agreed: { wait: ['m1'], more: 0, lockers: 0 } });
  });

  test('closing the question is a no', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali')]);
    const calls = await change(page, confirm([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waitlist', C), why: 'date' }], ['m1']));
    await openMove(page);
    await expect(opt(page, 'Friday')).toBeVisible();
    const run = page.evaluate(`rescheduleBooking('${A}','${C}').then(()=>'over')`);   // the move itself, so its end can be waited for
    await expect(ask(page)).toBeVisible();
    await ask(page).locator('.x-close').click();
    await expect(page.locator('#reschedule-modal')).toBeHidden();
    expect(await run).toBe('over');                                        // the move has run to its end: nothing more can be sent
    expect(calls).toHaveLength(1);
  });

  test('a bike type with no place there is named; some of a party are named; a locker lost is said', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali', { type_preference: 'Road', price: 100 }), row('m2', A, 'Noor Ali', { queue_num: 2 }), other('o3', D, 'Road')]);
    await change(page, confirm([
      { id: 'm1', name: 'Sara Ali', was: was(A, 'Road', 100), now: now('waitlist', D, 'Road', 100), why: 'type' },
      { id: 'm2', name: 'Noor Ali', was: was(A), now: now('waiting', D) }], ['m1'], 0, 1));
    await openMove(page);
    await opt(page, 'Saturday').click();
    await expect(ask(page).locator('#dlgt-chg')).toHaveText('Part of your booking will be on the waitlist');
    await expect(ask(page).locator('.chg-b > div')).toHaveText([
      'No place is left on this date for: Road.',
      'On the waitlist: Sara Ali',
      'Their place is given up and goes to the next person waiting.',
      /^You will have to wait/,
      'Your locker is not free on that date, so it will be cancelled.',
    ]);
  });

  test('a place that went between the question and the yes asks again, with the new facts', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali'), row('m2', A, 'Noor Ali', { queue_num: 2 })]);
    const one = confirm([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waiting', B) }, { id: 'm2', name: 'Noor Ali', was: was(A), now: now('waitlist', B), why: 'date' }], ['m2']);
    const two = confirm([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waitlist', B), why: 'date' }, { id: 'm2', name: 'Noor Ali', was: was(A), now: now('waitlist', B), why: 'date' }], ['m1', 'm2']);
    const calls = await change(page, one, two, applied());
    await openMove(page);
    await opt(page, 'Thursday').click();
    await expect(ask(page).locator('.chg-b')).toContainText('On the waitlist: Noor Ali');
    await ask(page).locator('.chg-yes').click();
    await expect(ask(page).locator('#dlgt-chg')).toHaveText('You will be on the waitlist');   // both now
    await expect(ask(page).locator('.chg-b')).not.toContainText('On the waitlist:');
    await ask(page).locator('.chg-yes').click();
    await expect(page.locator('#reschedule-modal')).toBeHidden();
    expect(calls.map((c) => (c.agreed as { wait: string[] } | undefined)?.wait)).toEqual([undefined, ['m2'], ['m1', 'm2']]);
  });

  test('a refusal is said in words in the list, which stays open; nothing is sent row by row', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali')]);
    await change(page, { ok: false, error: 'refused', id: 'm1', db: { code: 'P0001', message: 'WAITLIST_FULL', details: 'WAITLIST_FULL' } });
    const updates = rpc(page, 'customer_booking_update');
    await openMove(page);
    await opt(page, 'Friday').click();
    await expect(page.locator('#reschedule-modal')).toContainText('The waitlist for this session is full.');
    await expect(opt(page, 'Thursday')).toBeVisible();
    expect(updates).toHaveLength(0);
  });

  test('a paid booking onto another fare stays the desk\'s, in the same words as before', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali', { paid: true })]);
    await change(page, { ok: false, error: 'refused', id: 'm1', db: { code: 'P0001', message: 'PAID_MOVE' } });
    await openMove(page);
    await opt(page, 'Thursday').click();
    await expect(page.locator('#reschedule-modal')).toContainText('This booking is paid. To move it to a session with a different price, ask at the booth.');
  });

  test('a database without the function moves row by row, as before, and a full night is refused there', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali'), other('o1', B, 'Hybrid', 1), other('o2', B, 'Hybrid', 2), other('o3', B, 'Hybrid', 3)]);
    const updates = rpc(page, 'customer_booking_update');
    await openMove(page);
    await opt(page, 'Thursday').click();                                   // full: the old rule, said once the page knows
    await expect(page.locator('#reschedule-modal')).toContainText('Not enough room in that session.');
    expect(await page.evaluate('S._chgGone')).toBe(true);
    expect(updates).toHaveLength(0);
    await page.evaluate(`closeRescheduleModal();showRescheduleModal('${A}')`);
    await expect(page.locator('#reschedule-modal .dk-rs-opt-full', { hasText: 'Thursday' })).toBeDisabled();   // and the list says Fully Booked again
    await expect(page.locator('#reschedule-modal .dk-rs-opt-full', { hasText: 'Thursday' })).toContainText('Fully Booked');
    await expect(page.locator('#reschedule-modal', { hasText: 'Friday' })).toHaveCount(0);                      // staff's Full is no target there
  });

  test('the question reads in Arabic too', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali')]);
    await change(page, confirm([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waitlist', C), why: 'date' }], ['m1'], 20));
    await page.evaluate(`setLang('ar')`);
    await page.waitForFunction(`S.lang==='ar'&&typeof LANG.ar.bkcWlT==='string'`);
    await openMove(page);
    await page.locator('#reschedule-modal .dk-rs-opt').nth(1).click();
    await expect(ask(page).locator('#dlgt-chg')).toHaveText('ستكون على قائمة الانتظار');
    await expect(ask(page).locator('.chg-b')).toContainText('سيتعيّن عليك الانتظار');
    await expect(ask(page).locator('.chg-b')).toContainText('20');
    await expect(ask(page).locator('.chg-yes')).toHaveText('الانضمام إلى قائمة الانتظار');
  });
});

const atRiders = (sid: string) => `S.lastTickets=[];S.selEvent='jcc';S.selSession='${sid}';S.regStep=2;setCustTab('register')`;
const pill = (page: Page, ty: string, slot = 0) => page.locator(`#tab-register [data-type-slot="${slot}"][data-type="${ty}"]`);

test.describe('@customer:reserve an edit is said first', () => {
  test('a rider with a place can pick a bike type with none left: the tile says Waitlist, and the review marks them', async ({ page }) => {
    await rider(page, [row('m1', D, 'Sara Ali'), other('o3', D, 'Road')]);
    await page.evaluate(atRiders(D));
    await expect.poll(() => page.evaluate('S.modifyEntryId')).toBe('m1');
    await expect(pill(page, 'Road')).toContainText('Waitlist');
    await expect(pill(page, 'Road')).toBeEnabled();
    await expect(pill(page, 'Mountain')).not.toContainText('Waitlist');
    await pill(page, 'Road').click();
    await page.evaluate('regGoStep(3)');
    await expect(page.locator('#tab-register .cu-rv-rider .cu-wl-chip')).toHaveText('Waitlist');
  });

  test('a dearer bike asks before it is saved, and the yes carries the amount agreed to', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali')]);
    const facts = confirm([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waiting', A, 'Road', 100) }], [], 20);
    const calls = await change(page, facts, applied([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waiting', A, 'Road', 100) }]));
    const updates = rpc(page, 'customer_booking_update');
    await page.evaluate(atRiders(A));
    await expect.poll(() => page.evaluate('S.modifyEntryId')).toBe('m1');
    await page.evaluate(`S.regBikeTypes=['Road'];S.regStep=3;renderRegister();submitModifyBooking();0`);
    await expect(ask(page)).toBeVisible();
    await expect(ask(page).locator('#dlgt-confirm')).toHaveText('Check this change');
    await expect(ask(page).locator('.chg-b > div')).toHaveText([/^You will pay .*20.* more than now\.$/]);
    await expect(ask(page).locator('.chg-yes')).toHaveText('Yes, change my booking');
    expect(calls[0]).toMatchObject({ session: A, expected: ['m1'], apply: true, rows: [{ id: 'm1', patch: { type_preference: 'Road' } }], remove: [], add: [] });
    await ask(page).locator('.chg-yes').click();
    await expect(page.locator('.toast')).toContainText(/updated/i);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ agreed: { wait: [], more: 20, lockers: 0 } });
    expect(updates).toHaveLength(0);
  });

  test('Keep booking leaves the booking and the form as they are', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali')]);
    const calls = await change(page, confirm([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waitlist', A, 'Road', 100), why: 'type' }], ['m1'], 20));
    await page.evaluate(atRiders(A));
    await expect.poll(() => page.evaluate('S.modifyEntryId')).toBe('m1');
    await page.evaluate(`S.regBikeTypes=['Road'];S.regStep=3;renderRegister();submitModifyBooking();0`);
    await expect(ask(page).locator('#dlgt-confirm')).toHaveText('You will be on the waitlist');
    await expect(ask(page).locator('.chg-b > div')).toHaveText([
      'No place is left on this date for: Road.',
      'The place you have now is given up and goes to the next person waiting.',
      /^You will have to wait/,
      /^You will pay .*20.* more than now\.$/,
    ]);
    await ask(page).locator('.chg-no').click();
    await expect(ask(page)).toHaveCount(0);
    await expect(page.locator('#reg-book')).toBeEnabled();                  // the form is free again
    expect(await page.evaluate('S.regBikeTypes[0]')).toBe('Road');         // what was picked stays picked
    expect(await page.evaluate('S.modifyEntryId')).toBe('m1');
    expect(calls).toHaveLength(1);
  });

  test('a rider added goes in the same write, with the waiver and no place asked for in advance', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali')]);
    const calls = await change(page, (c) => confirm([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waiting', A) },
      { id: (c.add as { id: string }[])[0].id, name: 'Noor Ali', new: true, now: now('waitlist', A), why: 'date' }], [(c.add as { id: string }[])[0].id], 80),
    (c) => applied([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waiting', A) }, { id: (c.add as { id: string }[])[0].id, name: 'Noor Ali', new: true, now: now('waitlist', A) }]));
    const creates = rpc(page, 'customer_create_booking');
    await page.evaluate(atRiders(A));
    await expect.poll(() => page.evaluate('S.modifyEntryId')).toBe('m1');
    await page.evaluate(`changeRegQty(1);S.regBikeTypes=['Hybrid','Hybrid'];S.regBikeHeights=['175','165'];S.regRiderNames=['Sara Ali','Noor Ali'];S.waiverOk=true;S._waiverSess='${A}';S.regStep=3;renderRegister();submitModifyBooking();0`);
    await expect(ask(page).locator('#dlgt-confirm')).toHaveText('Part of your booking will be on the waitlist');
    await expect(ask(page).locator('.chg-b > div')).toHaveText([
      'This date is fully booked.',
      'On the waitlist: Noor Ali',
      /^You will have to wait/,
      /^You will pay .*80.* more than now\.$/,
    ]);                                                                    // no place given up: the rider added had none
    const add = (calls[0].add as Record<string, unknown>[])[0];
    expect(add).toMatchObject({ session_id: A, name: 'Noor Ali', type_preference: 'Hybrid', height: 165, status: 'waiting' });
    expect(add.waiver_version).toBe(await page.evaluate('WAIVER_VERSION'));
    expect(add).not.toHaveProperty('seat_only');
    await ask(page).locator('.chg-yes').click();
    await expect(page.locator('.toast').last()).toContainText('Added to the waitlist');
    expect((calls[1].agreed as { wait: string[]; more: number })).toMatchObject({ wait: [add.id], more: 80 });
    expect(creates).toHaveLength(0);                                       // not booked a second time beside it
  });

  test('a rider taken off goes in the same write, and nothing asks', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali'), row('m2', A, 'Noor Ali', { queue_num: 2 })]);
    const calls = await change(page, applied([{ id: 'm1', name: 'Sara Ali', was: was(A), now: now('waiting', A) }, { id: 'm2', name: 'Noor Ali', was: was(A), gone: true }]));
    const updates = rpc(page, 'customer_booking_update');
    await page.evaluate(atRiders(A));
    await expect.poll(() => page.evaluate('S.modifyEntryId')).toBe('m1');
    await page.evaluate(`changeRegQty(-1);S.regStep=3;renderRegister();submitModifyBooking();0`);
    await expect(page.locator('.toast')).toContainText(/updated/i);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ session: A, expected: ['m1', 'm2'], remove: ['m2'], rows: [], add: [] });
    expect(updates).toHaveLength(0);
    await expect(ask(page)).toHaveCount(0);
  });

  test('an edit with nothing changed sends nothing at all', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali')]);
    const calls = await change(page, applied());
    await page.evaluate(atRiders(A));
    await expect.poll(() => page.evaluate('S.modifyEntryId')).toBe('m1');
    await page.evaluate(`S.regStep=3;renderRegister();submitModifyBooking();0`);
    await expect(page.locator('.toast')).toContainText(/updated/i);
    expect(calls).toHaveLength(0);
  });

  test('a booking that changed underneath is filled in again; a paid booking onto a dearer bike is the desk\'s', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali')]);
    const calls = await change(page, { ok: false, error: 'changed' }, { ok: false, error: 'paid_type', id: 'm1' });
    await page.evaluate(atRiders(A));
    await expect.poll(() => page.evaluate('S.modifyEntryId')).toBe('m1');
    await page.evaluate(`S.regBikeTypes=['Mountain'];S.regStep=3;renderRegister();submitModifyBooking();0`);
    await expect(page.locator('.toast.warning, .toast-warning').last()).toContainText('This booking changed while you were editing it.');
    await expect.poll(() => page.evaluate('S.regStep')).toBe(2);
    await expect.poll(() => page.evaluate('S.modifyEntryId')).toBe('m1');    // filled again from the booking
    await page.evaluate(`S.regBikeTypes=['Road'];S.regStep=3;renderRegister();submitModifyBooking();0`);
    await expect(page.locator('#err-note')).toContainText('This booking is already paid. To change to a bike that costs more, ask at the booth.');
    expect(calls).toHaveLength(2);
  });

  test('a database without the function saves the edit row by row, as before', async ({ page }) => {
    await rider(page, [row('m1', A, 'Sara Ali')]);
    const updates = rpc(page, 'customer_booking_update');
    await page.evaluate(atRiders(A));
    await expect.poll(() => page.evaluate('S.modifyEntryId')).toBe('m1');
    await page.evaluate(`S.regBikeTypes=['Road'];S.regStep=3;renderRegister();submitModifyBooking();0`);
    await expect(page.locator('.toast')).toContainText(/updated/i);
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ p_entry_id: 'm1', p_patch: { type_preference: 'Road' } });
    expect(await page.evaluate('S._chgGone')).toBe(true);
  });
});

import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The Bookings page after the Bookings research (bk9 items 15-24, 2026-12-09; reports/Bookings tickets and Wallet pass
// 2026-12-09.md): the next booking and today's whole, later ones as two-line rows that open in place, day headings,
// links to each section, today's ticket in the top bar, quieter cancelled chips, a past strip that says money is owed,
// compact locker rows, "You're booked" naming the circuit as the ticket does with one Wallet button, a cancel dialog that
// names the booking, and a ticket that reads in a set order with a QR named for its purpose.

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const off = (k: number) => { const [y, m, d] = today.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10); };
const jcc = (id: string, date: string, o: Record<string, unknown> = {}) => ({ id, day: 'Sunday', session_date: date, capacity: 20, status: 'open', created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":20}', ...o });
let n = 0;
const bk = (sid: string, date: string, o: Record<string, unknown> = {}) => ({ id: 'q' + (++n) + 'abcdefg', name: 'Spec Rider', customer_id: 'c1', session_id: sid, session_day: 'Sunday', session_date: date, queue_num: n, status: 'waiting', paid: false, price: 75, type_preference: 'Road', registered_at: '2026-01-01T10:00:00Z', rating_detail: { form: 'rental', s: { service: 10, bike: 10, experience: 10 } }, ...o });

async function open(page: Page, sessions: unknown[], queue: unknown[], fx: Record<string, unknown> = {}, lang = 'en') {
  await page.addInitScript((l) => { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); (window as unknown as Record<string, unknown>).__noRateGate = true; }, lang);
  await stubSupabase(page, { bikes: [], sessions, queue_entries: queue, 'rpc:community_member': true, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`goCustomer('myrides')`);
  await expect(page.locator('#tab-myrides .page-title')).toBeVisible();
}

test.describe('@customer:bookings bk9 the Bookings page', () => {
  test('the next booking is whole; later ones are rows under day headings that open in place one at a time', async ({ page }) => {
    const S = [jcc('u1', off(1)), jcc('u3', off(3)), jcc('u10', off(10)), jcc('u12', off(12))];
    await open(page, S, [bk('u1', off(1)), bk('u3', off(3)), bk('u3', off(3), { name: 'Sara Rider' }), bk('u10', off(10), { status: 'waitlist' }), bk('u12', off(12), { paid: true })]);
    const grid = page.locator('#tab-myrides .myrides-grid');
    await expect(grid.locator('.ticket-card:not(.mr-up)')).toHaveCount(1);
    await expect(grid.locator('.mr-up')).toHaveCount(3);
    expect(await grid.locator('.mr-day').allTextContents()).toEqual(['Tomorrow', 'This week', 'Later']);
    const row = grid.locator('#up-u3');
    await expect(row.locator('.mr-up-n')).toHaveText('Open Sports Day'); // the night's name after the booking too (the owner's pick 44, 2026-12-30)
    await expect(row.locator('.mr-up-chip')).toHaveText('Pay at the booth');
    await expect(row.locator('.mr-up-l2')).toContainText('2 bikes'); // the rider's own party
    await expect(row.locator('.mr-up-l2')).toContainText(/#\d+–\d+/);
    await expect(row.locator('.mr-up-l2')).toContainText('9 PM');
    await expect(grid.locator('#up-u10 .mr-up-chip')).toHaveText('Waitlist');
    await expect(grid.locator('#up-u10 .mr-up-num')).toHaveText(/^#\d+$/); // its booking number (the owner, 2026-12-25), never its place in line
    await expect(grid.locator('#up-u12 .mr-up-chip')).toHaveText('Booked');
    const strip = row.locator('.mr-up-strip');
    await expect(strip).toHaveAttribute('aria-expanded', 'false');
    const h = await strip.boundingBox();
    expect(h!.height).toBeGreaterThanOrEqual(44);
    await strip.click();
    await expect(grid.locator('#up-u3.wl-open .wl-head')).toHaveAttribute('aria-expanded', 'true');
    await expect(grid.locator('#up-u3 .cu-tk-more')).toBeVisible();
    await expect(grid.locator('#up-u3 .wl-head')).toBeFocused();
    await grid.locator('#up-u12 .mr-up-strip').click(); // one open at a time
    await expect(grid.locator('.wl-open')).toHaveCount(1);
    await expect(grid.locator('#up-u3 .mr-up-strip')).toHaveAttribute('aria-expanded', 'false');
    await expect(grid.locator('#up-u12 .wl-head')).toBeFocused();
    await page.keyboard.press('Enter'); // its top, from the keyboard, puts it back
    await expect(grid.locator('.wl-open')).toHaveCount(0);
    await expect(grid.locator('#up-u12 .mr-up-strip')).toBeFocused();
    // a reminder's link to a later booking opens its row first
    const id = await page.evaluate(`getQueue().find(e=>e.sessionId==='u10').id`);
    await page.evaluate(`_stcSeek(${JSON.stringify(id)},0)`);
    await expect(grid.locator('#up-u10.wl-open')).toHaveCount(1);
  });

  test('all of today\'s bookings stay whole; the top bar\'s ticket opens Bookings at today\'s code from another tab', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, [jcc('t0', off(0)), jcc('t0b', off(0), { bike_slots: '{"_time":"06:00 - 08:00","_total":20}' }), jcc('u9', off(9))], [bk('t0', off(0)), bk('t0b', off(0)), bk('u9', off(9))]);
    const grid = page.locator('#tab-myrides .myrides-grid');
    await expect(grid.locator('.ticket-card:not(.mr-up)')).toHaveCount(2);
    await expect(grid.locator('.mr-up')).toHaveCount(1);
    expect(await grid.locator('.mr-day').allTextContents()).toEqual(['Today', 'Later']);
    const tb = page.locator('#topbar .chrome-today');
    await expect(tb).toBeVisible();
    const b = await tb.boundingBox();
    expect(b!.height).toBeGreaterThanOrEqual(44);
    expect(b!.width).toBeGreaterThanOrEqual(44);
    await expect(tb).toHaveAttribute('aria-label', "Today's ticket");
    await page.evaluate(`setCustTab('account')`);
    await tb.click();
    await expect.poll(() => page.evaluate('S.custTab')).toBe('myrides');
    await expect(page.locator('#tab-myrides .tk-qr-big').first()).toBeInViewport();
  });

  test('no booking today: no ticket in the top bar', async ({ page }) => {
    await open(page, [jcc('u2', off(2))], [bk('u2', off(2))]);
    await expect(page.locator('#topbar .chrome-today')).toBeHidden();
  });

  test('the section links count the rider\'s own items and jump; a short page has none', async ({ page }) => {
    await open(page, [jcc('u1', off(1)), jcc('u4', off(4)), jcc('c3', off(3)), jcc('p2', off(-2))], [
      bk('u1', off(1)), bk('u4', off(4)), bk('c3', off(3), { status: 'cancelled', cancelled_by: 'customer' }), bk('p2', off(-2), { status: 'done', paid: true }),
    ]);
    const nav = page.locator('#tab-myrides nav.mr-jump');
    await expect(nav.locator('button')).toHaveText(['Upcoming 2', 'Cancelled 1', 'Past 1']);
    await nav.getByRole('button', { name: /Past/ }).click();
    await expect(page.locator('#mr-h-past')).toBeInViewport();
    await expect(page.locator('#mr-h-past')).toBeFocused();
  });

  test('a short page shows no section links', async ({ page }) => {
    await open(page, [jcc('u1', off(1)), jcc('p2', off(-2))], [bk('u1', off(1)), bk('p2', off(-2), { status: 'done', paid: true })]);
    await expect(page.locator('#tab-myrides .mr-jump')).toHaveCount(0);
  });

  test('cancelled by you is neutral, by us amber; a past strip owed carries a mark; opened it offers Rate and Book again', async ({ page }) => {
    await open(page, [jcc('u1', off(1)), jcc('c3', off(3)), jcc('c4', off(4)), jcc('p2', off(-2)), jcc('p5', off(-5))], [
      bk('u1', off(1)), bk('c3', off(3), { status: 'cancelled', cancelled_by: 'staff' }), bk('c4', off(4), { status: 'cancelled', cancelled_by: 'customer' }),
      bk('p2', off(-2), { status: 'done', paid: false, rating_detail: null }), bk('p5', off(-5), { status: 'done', paid: true }),
    ]);
    const us = page.locator('#tab-myrides .mr-cx-chip.mr-cx-us'), you = page.locator('#tab-myrides .mr-cx-chip.mr-cx-you');
    await expect(us).toHaveText('Cancelled by us');
    await expect(you).toHaveText('Cancelled by you');
    const col = (l: typeof us) => l.evaluate((e) => getComputedStyle(e).color);
    expect(await col(us)).not.toBe(await col(you));
    expect(await col(us)).not.toBe('rgb(163, 59, 46)'); // never the alarm red
    expect(await col(you)).not.toBe('rgb(163, 59, 46)');
    await expect(page.locator('#wl-p2 .wl-owed')).toHaveCount(1);
    await expect(page.locator('#wl-p5 .wl-owed')).toHaveCount(0);
    await page.locator('#wl-p2 .wl-strip').click();
    await expect(page.locator('#wl-p2').getByRole('button', { name: /Rate/ })).toBeVisible();
    await expect(page.locator('#wl-p2').getByRole('button', { name: /Book again/ })).toBeVisible();
  });

  test('a locker is one compact row with its code and no helper line; its desk code folds under Details', async ({ page }) => {
    const lockers = [{ id: 'r1', booking_id: null, day: off(0), period: 'early', status: 'reserved', price: 10, on_bill: false, pay: 'desk', paid: false, code: '7' }];
    await open(page, [jcc('u2', off(2))], [bk('u2', off(2))], { 'rpc:customer_lockers': lockers });
    await page.evaluate(`_lkMineLoad(null,true)`);
    await page.waitForFunction(`_lkMine().length===1`);
    await page.evaluate(`renderMyRides()`);
    const own = page.locator('#tab-myrides .lk-own');
    await expect(own.locator('.lk-own-row')).toHaveCount(1);
    await expect(own.locator('.lk-own-n')).toHaveText('7');
    await expect(own).not.toContainText('Show this at the booth');
    await expect(own.locator('.cu-qr-box, .qr-lazy')).toBeHidden();
    await own.getByRole('button', { name: 'Details' }).click();
    await expect(own.locator('[data-qr]').first()).toHaveAttribute('data-qr', /\/lockers\/r\/r1$/);
  });

  test('the cancel dialog names the booking: the ride, its date and time, and the riders', async ({ page }) => {
    await open(page, [jcc('u3', off(3))], [bk('u3', off(3)), bk('u3', off(3), { name: 'Sara Rider' })]);
    const id = await page.evaluate(`getQueue().find(e=>e.sessionId==='u3').id`);
    await page.evaluate(`showCancelReasonModal(${JSON.stringify(id)})`);
    const dlg = page.getByRole('dialog');
    await expect(dlg.locator('#cr-bk')).toContainText('Open Sports Day');
    await expect(dlg.locator('#cr-bk')).toContainText('9 PM');
    await expect(dlg.locator('.cr-who label')).toHaveText(['Spec Rider', 'Sara Rider', 'Everyone']); // a tick box each since 2026-12-25
    await expect(dlg).toHaveAccessibleName(/Open Sports Day/);
  });

  test('a ticket reads event, status, date, place, number first; its code is named for the booth; small links are 44px', async ({ page }) => {
    await open(page, [jcc('u2', off(2))], [bk('u2', off(2))]);
    const tk = page.locator('#tab-myrides .ticket-card').first();
    await expect(tk).toHaveAttribute('role', 'group');
    const txt = (await tk.getAttribute('aria-label')) || '';
    const at = (s: string) => txt.indexOf(s);
    expect(at('Open Sports Day')).toBe(0);
    expect(at('Booked')).toBeGreaterThan(0);
    expect(at('9 PM')).toBeGreaterThan(at('Booked'));
    expect(at('#')).toBeGreaterThan(at('9 PM'));
    await expect(tk.locator('.ticket-num')).toHaveAttribute('aria-hidden', 'true');
    await expect(tk.locator('canvas.qr-cv, svg[role="img"]').first()).toHaveAttribute('aria-label', /^Check-in code to scan at the booth MMC-/);
    const hgt = await page.evaluate(`(()=>{const d=document.createElement('div');d.className='ticket-card';d.innerHTML='<a class="ktb-map" href="#">Map</a>';document.getElementById('tab-myrides').appendChild(d);const r=d.firstChild.getBoundingClientRect();d.remove();return [r.width,r.height];})()`) as number[];
    expect(hgt[0]).toBeGreaterThanOrEqual(44);
    expect(hgt[1]).toBeGreaterThanOrEqual(44);
  });

  test('"You\'re booked" names the night as its ticket does, the circuit as its place, and shows the Wallet button once on an iPhone', async ({ page }) => {
    await open(page, [jcc('u2', off(2))], [bk('u2', off(2))]);
    await page.evaluate(`(()=>{window._hasWallet=()=>true;S.lastTickets=[getQueue().find(e=>e.sessionId==='u2')];S.custTab='register';renderRegister();})()`);
    const ok = page.locator('#tab-register .bk-ok');
    await expect(ok.locator('.bk-ok-s')).toContainText('Open Sports Day'); // the owner's pick 44 (2026-12-30): the name, and the circuit once as the place
    await expect(ok.locator('.bk-ok-s')).not.toContainText('Jeddah Corniche Circuit');
    await expect(ok.locator('.bk-rows')).toContainText('Jeddah Corniche Circuit');
    await expect(page.locator('#tab-register .btn-wallet:not(.gwallet)')).toHaveCount(1);
  });

  test('Arabic: the day headings and the section links are in Arabic', async ({ page }) => {
    await open(page, [jcc('u1', off(1)), jcc('u4', off(4)), jcc('u20', off(20))], [bk('u1', off(1)), bk('u4', off(4)), bk('u20', off(20))], {}, 'ar');
    const tm = await page.evaluate(`t('mrTomorrow')`) as string;
    expect(await page.locator('#tab-myrides .mr-day').allTextContents()).toEqual([tm, 'هذا الأسبوع', 'لاحقًا']);
    await expect(page.locator('#topbar .chrome-today')).toBeHidden();
  });
});

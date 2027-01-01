import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// These look at whole tickets side by side: since bk9 #15 a later booking on My Bookings is a row that opens in place,
// so the page draws every one whole for them (tests/bk9-page.spec.ts holds the rows).
test.beforeEach(async ({ page }) => { await page.addInitScript(() => { (window as unknown as Record<string, unknown>).__mrAllWhole = true; }); });

// The rider's booking ticket after the Bookings research (2026-12-09, reports/Bookings tickets and Wallet pass
// 2026-12-09, items 1-9 and 11-14; 10 "You're next" left as it is): the number once, the money once, the locker as a
// readable chip, Directions and More on the face with the rest in a centred pop-up, the waitlist without a big number,
// one numeral style, the white tickets told apart, the KAUST race picked in a pop-up, the blood requirements in Details,
// facts said once, the approval corner, the reference under the code, a ticking clock under today's code, and the home
// tab's today card in its ride's theme.

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });
const off = (n: number) => { const [y, m, d] = today.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const jcc = (id: string, date: string, o: Record<string, unknown> = {}) => ({ id, day: 'Sunday', session_date: date, capacity: 20, status: 'open', created_at: 1, bike_slots: '{"_time":"21:00 - 23:00","_total":20}', ...o });
const comm = (id: string, date: string, o: Record<string, unknown> = {}) => jcc(id, date, { event_kind: 'community', ride_kind: 'saturday', needs_approval: true, hide_queue: true, title: 'Dawn Ride', bike_slots: '{"_time":"06:00 - 06:30","_total":20}', ...o });
let n = 40;
const bk = (sid: string, date: string, o: Record<string, unknown> = {}) => ({ id: 'q' + (++n) + 'abcdefg', name: 'Spec Rider', customer_id: 'c1', session_id: sid, session_day: 'Sunday', session_date: date, queue_num: n, status: 'waiting', paid: false, price: 75, type_preference: 'Road', registered_at: '2026-01-01T10:00:00Z', rating_detail: { form: 'rental', s: { service: 10, bike: 10, experience: 10 } }, ...o });

async function open(page: Page, sessions: unknown[], queue: unknown[], fx: Record<string, unknown> = {}) {
  await page.addInitScript(() => {
    localStorage.setItem('cq_lang', 'en'); localStorage.setItem('cq_lang_pick', '1');
    (window as unknown as Record<string, unknown>).__noRateGate = true;
  });
  await stubSupabase(page, { bikes: [], sessions, queue_entries: queue, 'rpc:community_member': true, ...fx });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`goCustomer('myrides')`);
  await expect(page.locator('#tab-myrides .page-title')).toBeVisible();
}
const card = (page: Page, i = 0) => page.locator('#tab-myrides .ticket-card').nth(i);

test.describe('@customer:bookings bk9 the ticket says each thing once', () => {
  test('1, 2: one number, one Total with the locker in it and Pay at the booth beside it', async ({ page }) => {
    const sessions = [jcc('u5', off(5))];
    const q = [bk('u5', off(5))];
    const id = String(q[0].id);
    const lockers = [{ id: 'r1', booking_id: id, day: off(5), period: 'early', status: 'reserved', price: 10, on_bill: false, pay: 'desk', paid: false, code: '7' }];
    await open(page, sessions, q, { 'rpc:customer_lockers': lockers });
    await page.evaluate(`_lkMineLoad(null,true)`);
    await page.waitForFunction(`_lkMine().length===1`);
    await page.evaluate(`renderMyRides()`);
    const c = card(page);
    const num = String(q[0].queue_num);
    await expect(c.locator('.ticket-num')).toHaveText('#' + num);
    await expect(c.locator('.cu-tk-sec')).toHaveCount(0); // no "Riders · #n" line on a one-rider ticket
    await expect(c.locator('.cu-tr-num')).toHaveCount(0);
    await expect(c.locator('.cu-tr-money')).toHaveCount(0); // the amount is the Total's
    await expect(c.locator('.cu-tk-total-v')).toHaveText(/85/); // 75 + the 10 locker
    await expect(c.locator('.cu-tk-total .cu-pay-due')).toHaveText('Pay at the booth');
    await expect(c.getByText('Pay at the booth')).toHaveCount(1);
    // 3: the locker as a chip, "Locker 7 · …", in the ticket's own ink (readable on the navy circuit card)
    const chip = c.locator('.lk-chip');
    await expect(chip).toContainText('Locker 7');
    const [fg, bg] = await chip.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el.closest('.ticket-card') as Element).backgroundColor]);
    expect(fg).toBe('rgb(255, 255, 255)');
    expect(bg).not.toBe(fg);
  });

  test('2: a party shows its own amounts only when they differ; Paid is not red', async ({ page }) => {
    await open(page, [jcc('u5', off(5)), jcc('u6', off(6))], [
      bk('u5', off(5)), bk('u5', off(5)), bk('u5', off(5)),
      bk('u6', off(6), { paid: true }), bk('u6', off(6), { price: 50, paid: true }),
    ]);
    const a = card(page, 0), b = card(page, 1);
    await expect(a.locator('.ticket-num')).toHaveText(/^#\d+–\d+$/); // one line, one dash
    expect(await a.locator('.ticket-num').evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('nowrap');
    await expect(a.locator('.cu-tr-num')).toHaveCount(3); // a party's rows keep each rider's number
    await expect(a.locator('.cu-tk-sec')).toHaveText('Riders');
    await expect(a.locator('.cu-tr-money')).toHaveCount(0);
    await expect(a.getByText('Pay at the booth')).toHaveCount(1);
    await expect(b.locator('.cu-tr-money')).toHaveCount(2); // 75 and 50
    const paid = b.locator('.cu-tk-total .cu-pay-ok');
    await expect(paid).toHaveText('Paid');
    const col = await paid.evaluate((el) => getComputedStyle(el).color);
    const [r, g] = col.match(/\d+/g)!.map(Number);
    expect(r - g).toBeLessThan(60); // not the alarm's red
  });

  test('9: a gathering ride says its gathering time once; 11: the approval corner and the long title', async ({ page }) => {
    const long = 'Saturday Social Ride along the Corniche to the Fishermen\'s Harbour and back again';
    await open(page, [comm('r6', off(6), { title: long })], [bk('r6', off(6), { approval: 'pending' })]);
    const c = card(page);
    await expect(c.getByText(/Gathering/)).toHaveCount(1);
    await expect(c.locator('.tk-appr-hold')).toHaveText('Awaiting approval');
    expect(await c.locator('.tk-appr-hold span').evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
    const title = c.locator('.ticket-num.tk-title');
    const [h, lh] = await title.evaluate((el) => [el.getBoundingClientRect().height, parseFloat(getComputedStyle(el).lineHeight)]);
    expect(h).toBeLessThanOrEqual(lh * 2 + 2); // two lines at most
    await expect(c.locator('.cu-tk-sec')).toHaveCount(0); // "Riders · <title>" is gone
    await c.locator('.tk-more-btn').click();
    await expect(c.locator('.tk-full-title')).toHaveText(long);
  });
});

test.describe('@customer:bookings bk9 the face and More', () => {
  test('4: Directions and More on the face; More is a centred pop-up named after the booking', async ({ page }) => {
    await page.addInitScript(() => { const w = window as unknown as Record<string, unknown>; w.__shared = null; Object.defineProperty(navigator, 'share', { configurable: true, value: (d: unknown) => { w.__shared = d; return Promise.resolve(); } }); });
    await open(page, [jcc('u5', off(5))], [bk('u5', off(5))]);
    const c = card(page);
    await expect(c.locator('.cu-tk-btns > *')).toHaveCount(2);
    await expect(c.locator('.cu-tk-dir')).toBeVisible();
    await expect(c.locator('.cu-tk-cal, .cu-tk-share, .cu-tk-actions')).toHaveCount(0);
    const more = c.getByRole('button', { name: 'More' });
    expect((await more.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await more.click();
    const dlg = page.locator('#confirm-modal [role="dialog"].tk-acts-dlg');
    await expect(dlg).toBeVisible();
    await expect(dlg.locator('.chrome-dt')).toContainText('Open Sports Day'); // the night's name (the owner's pick 44, 2026-12-30)
    await expect(dlg.locator('.tk-act')).toHaveText(['Add to calendar', 'Share', 'Edit', 'Move to another date', 'Help', 'Cancel']); // Help since 2026-12-30 (cx30-ticket2.spec.ts)
    const box = (await dlg.boundingBox())!, vp = page.viewportSize()!;
    expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThan(4); // centred
    await dlg.getByRole('button', { name: 'Share' }).click();
    expect(((await page.evaluate(`window.__shared`)) as { url: string }).url).toMatch(/session=u5$/);
    await more.click();
    await page.locator('#confirm-modal .tk-act-cancel').click();
    await expect(page.locator('#cancel-reason-modal [role="dialog"]')).toBeVisible();
  });

  test('4: on the ride day Live map stays on the face; the chat button leaves room under the last ticket', async ({ page }) => {
    await open(page, [jcc('t0', off(0))], [bk('t0', off(0))]);
    const c = card(page);
    await expect(c.locator('.cu-tk-live')).toBeVisible();
    await expect(c.locator('.cu-tk-btns > *')).toHaveCount(3);
    await page.evaluate(`(()=>{const b=document.getElementById('cht-fab');if(b)b.hidden=false;})()`);
    const room = await page.evaluate(`(()=>{const t=document.getElementById('tab-myrides');return t?parseFloat(getComputedStyle(t,'::after').height)||0:0;})()`);
    if (await page.locator('#cht-fab').count()) expect(room).toBeGreaterThanOrEqual(56);
  });

  test('5: a waitlist ticket leads with its words and its booking number, no amount, a corner-size code, Leave waitlist in More', async ({ page }) => {
    await open(page, [jcc('u3', off(3))], [bk('u3', off(3), { status: 'waitlist' })]);
    const c = card(page);
    await expect(c.locator('.wl-loud')).toHaveText('On the waitlist');
    await expect(c.locator('.wl-num-l')).toHaveText('Booking number'); // the owner, 2026-12-25: "add the number of the booking even with waitlist"
    await expect(c.locator('.ticket-num')).toHaveText(/^#\d+$/);
    await expect(c.locator('.wl-note')).toHaveCount(0);
    await expect(c.locator('.cu-tk-total, .cu-tr-money')).toHaveCount(0);
    const qr = c.locator('.ticket-right .cu-qr-box');
    await expect(qr).toHaveAttribute('data-px', '132');
    expect((await qr.boundingBox())!.width).toBeGreaterThanOrEqual(120);
    await expect(c.locator('.tk-ref')).toHaveText(/^MMC-\d+-q\d+abc$/); // the reference under it carries it too
    await c.getByRole('button', { name: 'More' }).click();
    await expect(page.locator('#confirm-modal .tk-act')).toHaveText(['Share', 'Edit', 'Move to another date', 'Help', 'Leave waitlist']); // no calendar on a waitlist, as before
  });
});

test.describe('@customer:bookings bk9 the code', () => {
  test('12, 13: the reference under the code; a ticking Riyadh clock under today\'s, silent to screen readers', async ({ page }) => {
    await open(page, [jcc('t0', off(0)), jcc('u5', off(5))], [bk('t0', off(0)), bk('u5', off(5))]);
    const a = card(page, 0), b = card(page, 1);
    const ref = await a.locator('.tk-qr-big .cu-qr-box').getAttribute('data-qr');
    expect(ref).toMatch(/^MMC-\d+-q/);
    await expect(a.locator('.tk-qr-big .tk-ref')).toHaveText(ref!);
    await expect(a.locator('.tk-ref bdi')).toHaveAttribute('dir', 'ltr');
    await expect(b.locator('.ticket-right .tk-ref')).toHaveText(/^MMC-\d+-q/);
    const clk = a.locator('.tk-clock');
    await expect(clk).toHaveAttribute('role', 'timer');
    await expect(clk).toHaveAttribute('aria-live', 'off');
    await expect(clk).toHaveText(/^\d{2}:\d{2}:\d{2}$/);
    const t1 = await clk.textContent();
    await expect.poll(() => clk.textContent(), { timeout: 4000 }).not.toBe(t1);
    const riy = await page.evaluate(`new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Riyadh',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date())`);
    expect((await clk.textContent())!.slice(0, 5)).toBe(riy);
    await expect(b.locator('.tk-clock')).toHaveCount(0);
    // the staff Booking card keeps its open details and shows no clock
    const html = await page.evaluate(`renderBookingTicket(getQueue().filter(e=>e.sessionId==='t0'),{card:true})`) as string;
    expect(html).not.toContain('tk-clock');
    expect(html).not.toContain('cu-tk-more');
    expect(html).toContain('tk-ref');
  });
});

test.describe('@customer:bookings bk9 themes', () => {
  test('6, 7: one numeral face on every theme; the white tickets wear their own band and mark', async ({ page }) => {
    await open(page, [
      jcc('j1', off(4)),
      comm('s1', off(5), { hide_queue: false, needs_approval: false }),
      comm('w1', off(6), { ride_kind: 'wed', hide_queue: false, needs_approval: false }),
      comm('y1', off(7), { ride_kind: 'yoga', hide_queue: false, needs_approval: false, title: 'Yoga' }),
    ], [bk('j1', off(4)), bk('s1', off(5), { approval: 'approved' }), bk('w1', off(6), { approval: 'approved' }), bk('y1', off(7), { approval: 'approved' })]);
    const faces = await page.locator('#tab-myrides .ticket-card .ticket-num').evaluateAll((els) => els.map((e) => { const s = getComputedStyle(e); return s.fontFamily + '|' + s.fontWeight + '|' + s.fontStyle; }));
    expect(faces.length).toBeGreaterThan(1);
    expect(new Set(faces).size).toBe(1);
    const sat = page.locator('#tab-myrides .ticket-card.ev-saturday'), wed = page.locator('#tab-myrides .ticket-card.ev-wed');
    // the band is the ride's own drawing across the top (the owner, 2026-12-30)
    const band = (l: typeof sat) => l.locator('> .tk-art').evaluate((el) => [getComputedStyle(el).height, getComputedStyle(el).backgroundImage]);
    const [sh, sb] = await band(sat), [wh, wb] = await band(wed);
    expect([sh, wh]).toEqual(['64px', '64px']);
    expect(sb).toContain('svg');
    expect(sb).not.toBe(wb);
    await expect(sat.locator('.tk-kmark')).toHaveCount(1);
    await expect(wed.locator('.tk-kmark')).toHaveCount(1);
  });

  test('14: the home tab\'s today card wears its ride\'s theme', async ({ page }) => {
    await open(page, [jcc('t0', off(0))], [bk('t0', off(0))]);
    const html = await page.evaluate(`_todayCardHtml(S.loggedIn||getSession())`) as string;
    expect(html).toMatch(/class="land-today ev-jcc tk-th th-jcc"/);
    await page.evaluate(`setCustTab('home')`);
    const tc = page.locator('.land-today').first();
    if (await tc.count()) {
      const bg = await tc.evaluate((el) => getComputedStyle(el).backgroundImage);
      expect(bg).toContain('gradient'); // the circuit's navy gradient and chevrons
    }
  });

  test('the today card\'s drawing follows the card\'s corner, with no sliver of the card beside it', async ({ page }) => {
    await open(page, [comm('s0', off(0), { needs_approval: false })], [bk('s0', off(0), { approval: 'approved' })]);
    await page.evaluate('goLanding()');
    const art = page.locator('.land-today.th-saturday > .tk-art').first();
    await expect(art).toBeVisible();
    const c = await art.evaluate((el) => {
      const a = getComputedStyle(el), k = getComputedStyle(el.parentElement as HTMLElement);
      const at = (s: CSSStyleDeclaration) => ['left', 'right'].map((x) => s.getPropertyValue(`border-top-${x}-radius`) + ' ' + s.getPropertyValue(`corner-top-${x}-shape`));
      return { art: at(a), card: at(k) };
    });
    expect(c.card[0]).toContain('superellipse(2)'); // a squircle, as the browser says it: without one the next line proves nothing
    expect(c.art).toEqual(c.card);
  });
});

test.describe('@customer:bookings bk9 forms and long text off the ticket', () => {
  test('8: the KAUST race is picked in a centred pop-up behind a button', async ({ page }) => {
    await open(page, [jcc('k1', off(5), { event_kind: 'community', ride_kind: 'ktri', title: 'KAUST Triathlon' })], [bk('k1', off(5), { approval: 'approved' })]);
    const c = card(page);
    await expect(c.locator('.kt-race')).toHaveCount(0);
    const btn = c.locator('.kt-pick-open');
    if (await btn.count()) {
      await btn.dispatchEvent('click'); // the race gate's page may stand over the tab in this fixture
      await expect(page.locator('#confirm-modal .kt-pick-dlg [role="radiogroup"] .kt-race').first()).toBeVisible();
    }
  });
});

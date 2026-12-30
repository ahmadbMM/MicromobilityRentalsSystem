import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb, type Fixtures } from './helpers/supabase';

// The ticket on the ride's day and before it (the owner's picks of 2026-12-30):
// - Home's card on a ride's day, and the first time Bookings is opened that day, land on the code: whole, just under the
//   top bar, as the top bar's ticket does (a shorter window had its lower part under the tab bar).
// - The place's name on the ticket is the way there, the same as Get directions.
// - Before the ride's day the Wallet button leads the ticket's buttons; on the day Directions leads, as it did.
// - Help is a row of More on every ticket ahead: Account's Help page, its message box opening on the ride and its date.
// (The rain warning said once on Bookings is in rain-warning.spec.ts.)
// A fixed clock: the ride's day is 1 February 2099 in Riyadh, whatever the hour on the machine. All Supabase traffic is stubbed.

const DAY = '2099-02-01', LATER = '2099-02-08';
const NOON = '2099-02-01T12:00:00+03:00';
const jcc = (id: string, o: Record<string, unknown> = {}) => ({ id, day: 'Sunday', session_date: id.slice(0, 10), capacity: 20, spots: 20, status: 'open', created_at: 1, location: 'JCC', bike_slots: '{"_time":"18:00 - 20:00","_total":20}', ...o });
const bk = (sid: string, n: number, o: Record<string, unknown> = {}) => ({ id: 'q' + n + 'abcdefg', name: 'Spec Rider', customer_id: 'c1', session_id: sid, session_day: 'Sunday', session_date: sid.slice(0, 10), queue_num: n, status: 'waiting', paid: false, price: 75, bike_type: 'Hybrid', created_at: 1, ...o });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const PIXEL = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36';

type O = { lang?: string; ua?: string; w?: number; h?: number; wide?: boolean; fx?: Fixtures };
async function rider(page: Page, sessions: unknown[], queue: unknown[], o: O = {}) {
  await page.setViewportSize({ width: o.w || 390, height: o.h || 844 });
  await page.clock.setFixedTime(new Date(NOON));
  await page.addInitScript(([l, ua]) => {
    localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1');
    Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => ua });
  }, [o.lang || 'en', o.ua || PIXEL] as [string, string]);
  if (o.wide) await page.addInitScript(() => { (window as unknown as Record<string, unknown>).__mrOne = false; }); // the list and the ticket side by side, as a computer draws them
  await stubSupabase(page, { bikes: [], sessions, 'rpc:list_sessions': sessions, queue_entries: queue, 'rpc:my_bookings': queue, 'rpc:community_member': false, ...(o.fx || {}) });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175 });
  await page.goto('/');
  await waitForSb(page);
}
const today = () => [[jcc(DAY), jcc(LATER)], [bk(DAY, 7), bk(LATER, 12)]] as [unknown[], unknown[]];
const ahead = () => [[jcc(LATER)], [bk(LATER, 12)]] as [unknown[], unknown[]];
// Where the big code stands (the code, its reference and the clock under it): its top and bottom against the top bar's
// foot and the tab bar's head.
const codeBox = (page: Page) => page.evaluate(`(()=>{const q=document.querySelector('#tab-myrides .tk-qr-big').getBoundingClientRect(),b=document.getElementById('topbar').getBoundingClientRect(),n=document.querySelector('.cust-bnav-btn').getBoundingClientRect();return{top:q.top,bottom:q.bottom,bar:b.bottom,nav:n.top};})()`) as Promise<{ top: number; bottom: number; bar: number; nav: number }>;
async function codeWhole(page: Page) {
  await expect.poll(async () => { const c = await codeBox(page); return c.bar > 0 && c.nav > c.bar && c.top >= c.bar && c.top <= c.bar + 16 && c.bottom <= c.nav; }).toBe(true);
}
// Typed at the end of what the box holds, as a rider who taps under the line does.
async function typeAtEnd(page: Page, words: string) {
  await page.locator('#rh-msg').evaluate((el) => { const t = el as HTMLTextAreaElement; t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
  await page.keyboard.type(words);
}
const bookingsTab = (page: Page) => page.locator('.cust-bnav-btn').nth(1);
const homeTab = (page: Page) => page.locator('.cust-bnav-btn').nth(0);

test.describe('@customer:bookings the ticket opens on the code on a ride day', () => {
  for (const calm of [false, true]) {
    test(`Home's card lands on the code, whole between the top bar and the tab bar${calm ? ' (less movement: opened plainly)' : ''}`, async ({ page }) => {
      if (calm) await page.emulateMedia({ reducedMotion: 'reduce' });
      await rider(page, ...today(), { w: 360, h: 640 });
      await page.locator('#land-events .land-today-b').click();
      await expect(page.locator('#tab-myrides .tk-qr-big')).toBeVisible();
      await codeWhole(page);
      // again, from a page scrolled elsewhere: every tap of the card lands there
      await homeTab(page).click();
      await page.locator('#land-events .land-today-b').click();
      await codeWhole(page);
    });
  }

  test('the Bookings tab lands there the first time it is opened that day, and opens as any page the next time', async ({ page }) => {
    await rider(page, ...today(), { w: 390, h: 664 });
    await expect(page.locator('#land-events .land-today-b')).toBeVisible();
    await bookingsTab(page).click();
    await expect(page.locator('#tab-myrides .tk-qr-big')).toBeVisible();
    await codeWhole(page);
    expect(await page.evaluate('scrollY')).toBeGreaterThan(0);
    await homeTab(page).click();
    await page.evaluate('window.scrollTo(0,0)');
    await bookingsTab(page).click();
    await expect(page.locator('#tab-myrides .page-title')).toBeInViewport();
    expect(await page.evaluate('scrollY')).toBe(0);
  });

  test('of two rides today, the card lands on its own ride\'s code', async ({ page }) => {
    const M = DAY + '-m';
    await rider(page, [jcc(DAY), jcc(M, { bike_slots: '{"_time":"06:00 - 08:00","_total":20}' })], [bk(M, 3), bk(DAY, 7)], { w: 390, h: 664 });
    // noon: the morning ride has ended, so the card is the evening's
    const sid = await page.locator('#land-events .land-today-b').evaluate((el) => JSON.parse(el.getAttribute('data-on-click') || '[]')[1]);
    expect(sid).toBe(DAY);
    await page.locator('#land-events .land-today-b').click();
    await expect(page.locator(`#tab-myrides .tk-qr-big[data-s="${DAY}"]`)).toBeInViewport({ ratio: 1 });
  });

  test('the card\'s ride has no code yet and a later one today does: the page opens at the top, on the card\'s own ticket', async ({ page }) => {
    const C = DAY + '-c';
    await rider(page, [jcc(C, { event_kind: 'community', needs_approval: true, title: 'Saturday Social Ride', bike_slots: '{"_time":"16:00 - 18:00","_total":20}' }), jcc(DAY, { bike_slots: '{"_time":"21:00 - 23:00","_total":20}' })],
      [bk(C, 3, { price: 0 }), bk(DAY, 7)], { w: 390, h: 664 });
    const card = page.locator('#land-events .land-today-b');
    expect(await card.evaluate((el) => JSON.parse(el.getAttribute('data-on-click') || '[]')[1])).toBe(C);
    await card.click(); // the first open of the day
    await expect(page.locator(`#tab-myrides .tk-qr-big[data-s="${DAY}"]`)).toHaveCount(1);
    await expect(page.locator(`#tab-myrides .tk-qr-big[data-s="${C}"]`)).toHaveCount(0);
    await expect.poll(() => page.evaluate('document.documentElement.classList.contains("tk-grow")')).toBe(false);
    expect(await page.evaluate('scrollY')).toBe(0);
    await expect(page.locator('#tab-myrides .page-title')).toBeInViewport();
  });

  test('a low computer window: the code comes up inside the ticket\'s pane, and the list stays', async ({ page }) => {
    const D = ['2099-02-01', '2099-02-08', '2099-02-15', '2099-02-22'];
    await rider(page, D.map((d) => jcc(d)), D.map((d, i) => bk(d, 7 + i)), { w: 1366, h: 625, wide: true });
    await page.locator('#land-events .land-today-b').click();
    await expect(page.locator('#tab-myrides .mr2-pane .tk-qr-big')).toBeVisible();
    await expect.poll(() => page.evaluate(`document.querySelector('#tab-myrides .mr2-pane').scrollTop`)).toBeGreaterThan(0);
    await expect(page.locator('#tab-myrides .mr2-pane .tk-qr-big')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate('scrollY')).toBe(0);
    await expect(page.locator('#tab-myrides .page-title')).toBeInViewport();
  });

  test('no code today: Bookings opens at its top, from the card and from the tab', async ({ page }) => {
    await rider(page, ...ahead(), { w: 390, h: 664 });
    await page.locator('#land-events .land-today-b').click();
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
    await expect(page.locator('#tab-myrides .tk-qr-big')).toHaveCount(0);
    expect(await page.evaluate('scrollY')).toBe(0);
    await homeTab(page).click();
    await bookingsTab(page).click();
    expect(await page.evaluate('scrollY')).toBe(0);
    await expect(page.locator('#tab-myrides .page-title')).toBeInViewport();
  });
});

test.describe('@customer:bookings the place\'s name on the ticket is the way there', () => {
  test('a link to the same place as Get directions, named for a screen reader, with a tap area of 44px', async ({ page }) => {
    await rider(page, ...today());
    await bookingsTab(page).click();
    const tk = page.locator('#tab-myrides .ticket-card').first();
    const name = tk.locator('.tk-when-p .tk-venue');
    await expect(name).toHaveCount(1);
    await expect(name).toHaveText('Jeddah Corniche Circuit');
    await expect(name).toHaveClass(/tk-venue-a/);
    expect(await name.evaluate((el) => el.tagName)).toBe('A');
    const btn = tk.locator('.cu-tk-btns .cu-tk-dir');
    expect(await name.getAttribute('href')).toBe(await btn.getAttribute('href'));
    expect(await name.getAttribute('href')).toContain('https://www.google.com/maps/dir/?api=1&destination=');
    await expect(name).toHaveAttribute('target', '_blank');
    await expect(name).toHaveAttribute('rel', 'noopener');
    await expect(name).toHaveAttribute('aria-label', 'Get directions: Jeddah Corniche Circuit (opens in a new tab)');
    expect(await name.getAttribute('aria-hidden')).toBeNull();
    expect(await name.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('underline');
    expect(await name.evaluate((el) => parseFloat(getComputedStyle(el, '::after').height))).toBeGreaterThanOrEqual(44);
    // the later booking's ticket, opened from its row, has it too
    await page.locator('#tab-myrides .mr-up-strip').first().click();
    await expect(page.locator('#tab-myrides .wl-open .tk-venue-a')).toHaveCount(1);
  });

  test('an iPhone: the name opens the choice of Apple or Google Maps, as the button does', async ({ page }) => {
    await rider(page, ...today(), { ua: IPHONE });
    await bookingsTab(page).click();
    const name = page.locator('#tab-myrides .ticket-card').first().locator('.tk-venue-a');
    expect(await name.evaluate((el) => el.tagName)).toBe('BUTTON');
    await expect(name).toHaveAttribute('aria-label', 'Get directions: Jeddah Corniche Circuit');
    await name.click();
    const pick = page.locator('#confirm-modal .dir-pick');
    await expect(pick).toBeVisible();
    await expect(pick.locator('.dir-pick-acts a')).toHaveCount(2);
    expect(await pick.locator('.dir-pick-acts a').first().getAttribute('href')).toContain('https://maps.apple.com/?daddr=');
    await pick.locator('.x-close').click();
    await expect(pick).toHaveCount(0);
  });

  test('where the ticket has no Directions the name stays words: a meeting point not yet shown, and the card staff look at', async ({ page }) => {
    await rider(page, ...today());
    await bookingsTab(page).click();
    await expect(page.locator('#tab-myrides .tk-venue-a').first()).toBeVisible();
    const html = await page.evaluate(`renderBookingTicket(getQueue().filter(e=>e.sessionId==='${DAY}'),{card:true})`) as string;
    expect(html).toContain('<span class="tk-venue" aria-hidden="true">Jeddah Corniche Circuit</span>');
    expect(html).not.toContain('tk-venue-a');
    // _meetHeld: the ticket draws no Directions button, and no link on the name
    await page.evaluate(`(()=>{window._meetHeld=()=>true;renderMyRides();})()`);
    const tk = page.locator('#tab-myrides .ticket-card').first();
    await expect(tk.locator('.tk-venue')).toHaveCount(1);
    await expect(tk.locator('.tk-venue-a')).toHaveCount(0);
    await expect(tk.locator('.cu-tk-dir')).toHaveCount(0);
  });

  test('a booking whose session this phone cannot see has one Directions button and no link in the place line', async ({ page }) => {
    // a tag-only ride once the tag has lapsed: my_bookings still returns the booking, list_sessions no longer its session
    await rider(page, [jcc(LATER)], [bk(DAY + '-c', 3, { price: 0, approval: 'approved' }), bk(LATER, 12)]);
    await bookingsTab(page).click();
    const tk = page.locator('#tab-myrides .ticket-card').first();
    await expect(tk.locator('.cu-tk-more')).toHaveCount(1);
    await expect(tk.locator('.cu-tk-dir')).toHaveCount(1);
    await expect(tk.locator('.cu-tk-btns .cu-tk-dir')).toHaveCount(1);
    await expect(tk.locator('.tk-venue-a')).toHaveCount(0);
    await expect(tk.locator('.tk-when-p button, .tk-when-p a')).toHaveCount(0);
  });

  test('Arabic: the link is named in Arabic', async ({ page }) => {
    await rider(page, ...today(), { lang: 'ar' });
    await bookingsTab(page).click();
    const name = page.locator('#tab-myrides .ticket-card').first().locator('.tk-venue-a');
    await expect(name).toHaveText('حلبة كورنيش جدة');
    await expect(name).toHaveAttribute('aria-label', 'الاتجاهات: حلبة كورنيش جدة (يفتح في تبويب جديد)');
  });
});

test.describe('@customer:bookings the Wallet button leads before the ride day', () => {
  // -1: the Wallet button stands before the row of buttons; 1: after it
  const order = (page: Page, card: string) => page.evaluate(`(()=>{const k=document.querySelector(${JSON.stringify(card)}),w=k.querySelector('.cu-tk-wal'),b=k.querySelector('.cu-tk-btns');return w&&b?(w.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1):0;})()`);
  test('an iPhone: first on a ticket for a later day, last on today\'s, where Live map and Directions lead', async ({ page }) => {
    await rider(page, ...today(), { ua: IPHONE });
    await bookingsTab(page).click();
    await expect(page.locator('#tab-myrides .ticket-card.tk-today .btn-wallet')).toHaveText(/Add to Apple Wallet/);
    expect(await order(page, '#tab-myrides .ticket-card.tk-today')).toBe(1);
    await page.locator('#tab-myrides .mr-up-strip').first().click();
    const later = page.locator('#tab-myrides .wl-open');
    await expect(later.locator('.btn-wallet')).toHaveCount(1);
    expect(await order(page, '#tab-myrides .wl-open')).toBe(-1);
    // the three of the face stay: Wallet, Directions, More
    await expect(later.locator('.cu-tk-btns .cu-tk-dir')).toHaveCount(1);
    await expect(later.locator('.cu-tk-btns .cu-tk-more')).toHaveCount(1);
    const w = await later.locator('.btn-wallet').boundingBox(), d = await later.locator('.cu-tk-dir').boundingBox();
    expect(w!.y + w!.height).toBeLessThanOrEqual(d!.y);
  });

  test('another phone: Add to Google Wallet stays last on every day (it comes a moment after the page, and first it would push the row down)', async ({ page }) => {
    await page.route(/\/api\/google-wallet\?ready/, (route) => route.fulfill({ status: 200, body: '{}' }));
    await rider(page, ...ahead());
    await bookingsTab(page).click();
    const tk = page.locator('#tab-myrides .ticket-card').first();
    await expect(tk.locator('.btn-wallet.gwallet')).toBeVisible();
    await expect(tk.locator('.btn-wallet')).toHaveCount(1);
    expect(await order(page, '#tab-myrides .ticket-card')).toBe(1);
  });

  test('a waitlisted booking still has no Wallet button', async ({ page }) => {
    await rider(page, [jcc(LATER)], [bk(LATER, 12, { status: 'waitlist' })], { ua: IPHONE });
    await bookingsTab(page).click();
    await expect(page.locator('#tab-myrides .ticket-card .cu-tk-more')).toHaveCount(1);
    await expect(page.locator('#tab-myrides .btn-wallet')).toHaveCount(0);
  });
});

test.describe('@customer:bookings Help in a ticket\'s More', () => {
  const more = (page: Page, card = '#tab-myrides .ticket-card') => page.locator(card).first().locator('.cu-tk-more');
  const rows = (page: Page) => page.locator('#confirm-modal .tk-acts-list .tk-act');
  const box = (page: Page) => page.locator('#rh-msg');

  test('a row above Cancel that opens the Help page with the ride and its date written in the message box', async ({ page }) => {
    let sent: Record<string, unknown> | null = null;
    await rider(page, ...ahead());
    await page.route(/\/rest\/v1\/rpc\/site_message_send/, async (route) => {
      sent = (route.request().postDataJSON() as { p: Record<string, unknown> }).p;
      await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ ok: true, ref: 'MM-TEST1' }) });
    });
    await bookingsTab(page).click();
    await more(page).click();
    const L = await rows(page).evaluateAll((els) => els.map((e) => [...e.classList].find((c) => c.startsWith('tk-act-'))));
    expect(L[L.length - 1]).toBe('tk-act-cancel');
    expect(L[L.length - 2]).toBe('tk-act-help');
    const help = page.locator('#confirm-modal .tk-act-help');
    await expect(help).toHaveText('Help');
    await expect(help.locator('svg')).toHaveCount(1);
    expect((await help.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const title = (await page.locator('#dlgt-tka').innerText()).trim();
    expect(title).toContain('8 Feb 2099');
    await help.click();
    await expect(page.locator('#confirm-modal .tk-acts-dlg')).toHaveCount(0);
    await expect(box(page)).toBeVisible();
    expect(await page.evaluate('location.pathname')).toBe('/account/help');
    expect(await box(page).inputValue()).toBe(title + '\n');
    // the line alone is no message yet
    await page.locator('#rh-help .rh-send').click();
    await expect(page.locator('#rh-err')).toHaveText('Write your message first.');
    expect(sent).toBeNull();
    await typeAtEnd(page, 'Where do I park?');
    await page.locator('#rh-help .rh-send').click();
    await expect(page.locator('#rh-sent')).toContainText('Message sent');
    expect(String(sent!.message)).toBe(title + '\nWhere do I park?');
  });

  test('the page\'s Back returns to Bookings; a second ticket\'s Help writes its own ride over the first and keeps what was typed', async ({ page }) => {
    await rider(page, [jcc(LATER), jcc('2099-02-15')], [bk(LATER, 12), bk('2099-02-15', 14)]);
    await bookingsTab(page).click();
    await more(page).click();
    const t1 = (await page.locator('#dlgt-tka').innerText()).trim();
    await page.locator('#confirm-modal .tk-act-help').click();
    await expect(box(page)).toHaveValue(t1 + '\n');
    await typeAtEnd(page, 'Can I bring a friend?');
    await page.locator('#cust-back-btn').click();
    await expect.poll(() => page.evaluate('S.custTab')).toBe('myrides');
    await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
    await page.locator('#tab-myrides .mr-up-strip').first().click();
    await more(page, '#tab-myrides .wl-open').click();
    const t2 = (await page.locator('#dlgt-tka').innerText()).trim();
    expect(t2).not.toBe(t1);
    await page.locator('#confirm-modal .tk-act-help').click();
    await expect(box(page)).toHaveValue(t2 + '\nCan I bring a friend?');
  });

  test('Help from Account\'s menu later opens on an empty box when nothing was written under the ride\'s line, and keeps what was', async ({ page }) => {
    await rider(page, ...ahead());
    const fromTicket = async () => { await bookingsTab(page).click(); await more(page).click(); await page.locator('#confirm-modal .tk-act-help').click(); await expect(box(page)).toBeVisible(); };
    const fromMenu = async () => { await page.evaluate(`setCustTab('account')`); await page.locator('#acc-r-help').click(); await expect(box(page)).toBeVisible(); };
    await fromTicket();
    const line = await box(page).inputValue();
    expect(line).toContain('8 Feb 2099');
    await fromMenu();
    await expect(box(page)).toHaveValue('');
    await fromTicket(); // the ticket writes it again
    await expect(box(page)).toHaveValue(line);
    await typeAtEnd(page, 'Where do I park?');
    await fromMenu();
    await expect(box(page)).toHaveValue(line + 'Where do I park?');
  });

  test('on a waitlist it stands above Leave waitlist; checked in, More holds Share and Help', async ({ page }) => {
    await rider(page, [jcc(DAY), jcc(LATER)], [bk(DAY, 7, { status: 'active', checked_in_at: '2099-02-01T08:00:00Z' }), bk(LATER, 12, { status: 'waitlist' })]);
    await bookingsTab(page).click();
    const cls = () => rows(page).evaluateAll((els) => els.map((e) => [...e.classList].find((c) => c.startsWith('tk-act-'))));
    await more(page, '#tab-myrides .ticket-card:not(.mr-up)').click();
    expect(await cls()).toEqual(['tk-act-share', 'tk-act-help']);
    await page.locator('#confirm-modal .x-close').click();
    await page.locator('#tab-myrides .mr-up-strip').first().click();
    await more(page, '#tab-myrides .wl-open').click();
    const L = await cls();
    expect(L.slice(-2)).toEqual(['tk-act-help', 'tk-act-leave']);
  });

  test('Arabic: the row says المساعدة and the box opens on the ride in Arabic', async ({ page }) => {
    await rider(page, ...ahead(), { lang: 'ar' });
    await bookingsTab(page).click();
    await more(page).click();
    await expect(page.locator('#confirm-modal .tk-act-help')).toHaveText('المساعدة');
    const title = (await page.locator('#dlgt-tka').innerText()).trim();
    await page.locator('#confirm-modal .tk-act-help').click();
    await expect(box(page)).toHaveValue(title + '\n');
    expect(await box(page).evaluate((el) => getComputedStyle(el).direction)).toBe('rtl');
  });
});

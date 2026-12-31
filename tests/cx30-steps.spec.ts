import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The experiences list and the booking steps (the owner's picks of 30 Dec 2026): a locked ride's pop-up also offers a ride
// open to everyone, by name; a bike type that says Waitlist offers the next night that still has it; the link beside the
// rider's name says Another rider and Compare the bikes lists the Kids bike; Book my usual and the List / Calendar switch
// share a row; a row's colour stands under its words as far as they go; Back in the steps' bar is a pill; an experience
// opened from Home moves as a step does. The clock is fixed: the dates are named on the buttons.

const N1 = '2026-12-31', N2 = '2027-01-03', N3 = '2027-01-05';
const night = (id: string, day: string, slots: Record<string, unknown> = {}, x: Record<string, unknown> = {}) => ({
  id, session_date: id, day, status: 'open', capacity: 100, created_at: 1, location: 'JCC',
  bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 100, ...slots }), ...x,
});
const comm = (id: string, x: Record<string, unknown>) => ({ id, session_date: id.slice(0, 10), status: 'open', capacity: 200, spots: 200, created_at: 1, event_kind: 'community', needs_approval: true, hide_queue: true, ...x });
const SAT = comm('2027-01-02', { day: 'Saturday', ride_kind: 'saturday', title: 'Saturday Social Ride', bike_slots: '{"_time":"06:00 - 06:30"}' });
const FRI = comm('2027-01-01-fr', { day: 'Friday', ride_kind: 'fri', title: 'Friday Ride', spots: 500, capacity: 500, open_to_all: false, bike_slots: '{"_time":"06:00 - 08:00"}' });
const NIGHTS = [
  night(N1, 'Thursday', { Hybrid: 10, Road: 0, Mountain: 10 }),
  night(N2, 'Sunday', { Hybrid: 10, Road: 6, Mountain: 10 }),
  night(N3, 'Tuesday', { Hybrid: 10, Road: 6, Mountain: 10 }),
];
const PAST = night('2026-12-22', 'Tuesday', {}, { status: 'closed' });
const rode = { id: 'q0', session_id: '2026-12-22', session_day: 'Tuesday', session_date: '2026-12-22', queue_num: 4, name: 'Lina Example', phone: '0500000001', customer_id: 'c1', type_preference: 'Road', height: 168, status: 'done', paid: true, price: 75, registered_at: '2026-12-22T10:00:00Z' };

type Opt = { sessions?: Record<string, unknown>[]; rows?: Record<string, unknown>[]; lang?: string; cust?: Record<string, unknown> };
async function boot(page: Page, o: Opt = {}) {
  await page.clock.setFixedTime(new Date('2026-12-30T12:00:00Z'));
  const all = o.sessions || [...NIGHTS, SAT, FRI], rows = o.rows || [];
  await stubSupabase(page, { sessions: all, 'rpc:list_sessions': all, queue_entries: rows, 'rpc:my_bookings': rows, 'rpc:community_member': false });
  await loginCustomer(page, { id: 'c1', name: 'Lina Example', height: 168, type_preference: 'Any', ...(o.cust || {}) });
  if (o.lang) await page.addInitScript((l) => localStorage.setItem('cq_lang', l), o.lang);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate('goLanding()');
}
const ridersStep = async (page: Page, id = N1) => {
  await page.evaluate(`S.lastTickets=[];S.selEvent='jcc';S.selSession='${id}';S.regQty=1;S.regRiderNames=[undefined];S.regBikeHeights=['168'];S.regBikeTypes=['Hybrid'];S.regStep=2;setCustTab('register')`);
  await expect(page.locator('#reg-type-wrap-0')).toBeVisible();
};
const tile = (page: Page, ty: string, i = 0) => page.locator(`#tab-register [data-type-slot="${i}"][data-type="${ty}"]`);
const next = (page: Page) => page.locator('#tab-register .rd-nx-b');

test.describe('@customer:reserve cx30: the experiences list and the booking steps', () => {
  test('a locked ride\'s pop-up offers, under Apply, the ride open to everyone by its name; its tap opens the dates with none chosen', async ({ page }) => {
    await boot(page);
    await page.locator('#land-events .hx-x[data-hx="saturday"]').click();
    const pop = page.locator('#confirm-modal .lkr-box');
    await expect(pop.locator('.cm-actions button')).toHaveText(['Apply for MicroMobility’s Community Membership', 'Book Open Sports Day']);
    await expect(pop).not.toContainText(/\d+ (going|riders|places|waiting)/i); // a name, never a count or a date
    await expect(pop.locator('.lkr-open')).not.toContainText(/Thu|Dec|31/);
    await pop.locator('.lkr-open').click();
    await expect(page.locator('#confirm-modal')).toBeHidden();
    await expect(page.locator('#tab-register .sess-card').first()).toBeVisible();
    expect(await page.evaluate('[S.selEvent,S.selSession,S.regStep]')).toEqual(['jcc', null, 1]);
  });

  test('no ride anyone can book: the pop-up keeps its one button; in Arabic the button names the ride', async ({ page }) => {
    await boot(page, { sessions: [SAT] });
    await page.evaluate(`showCommMembersModal('saturday')`);
    await expect(page.locator('#confirm-modal .cm-actions button')).toHaveText(['Apply for MicroMobility’s Community Membership']);
  });
  test('the pop-up in Arabic', async ({ page }) => {
    await boot(page, { lang: 'ar' });
    await page.evaluate(`showCommMembersModal('saturday')`);
    await expect(page.locator('#confirm-modal .lkr-open')).toHaveText('حجز يوم الرياضة المفتوح');
  });
  test('a night whose bikes all wait is not the ride offered: the next one with places is', async ({ page }) => {
    await boot(page, { sessions: [night(N1, 'Thursday', {}, { status: 'full' }), SAT] });
    await page.evaluate(`showCommMembersModal('saturday')`);
    await expect(page.locator('#confirm-modal .cm-apply')).toBeVisible();
    await expect(page.locator('#confirm-modal .lkr-open')).toHaveCount(0);
  });

  const yoga = (day: string) => comm(day + '-yg', { day: 'Thursday', ride_kind: 'yoga', title: 'Sunset Yoga', open_to_all: true, needs_approval: false, bike_slots: '{"_time":"17:00 - 18:00"}' });
  test('an Experiences ride open to everyone comes sooner: its tap opens that ride\'s dates, none chosen, without the members gate', async ({ page }) => {
    await boot(page, { sessions: [yoga(N1), yoga('2027-01-07'), NIGHTS[1], SAT] });
    await page.locator('#land-events .hx-x[data-hx="saturday"]').click();
    const go = page.locator('#confirm-modal .lkr-open');
    await expect(go).toHaveText('Book Sunset Yoga');
    await go.click();
    await expect(page.locator('#confirm-modal')).toBeHidden();
    await expect(page.locator('#tab-register .sess-card')).toHaveCount(2); // both yoga dates, not the members' ride
    expect(await page.evaluate('[S.selEvent,S.selSession,S.regStep,S.regKind]')).toEqual(['community', null, 1, 'yoga']);
  });

  test('a type that says Waitlist offers the next night that still has it; the tap moves there with the rider as filled in', async ({ page }) => {
    await boot(page);
    await ridersStep(page);
    await expect(next(page)).toHaveCount(0); // Hybrid has places tonight
    await expect(tile(page, 'Road')).toContainText('Waitlist');
    await tile(page, 'Road').click();
    await expect(next(page)).toHaveText('Book Sun 3 Jan');
    expect(await page.evaluate('S.selSession')).toBe(N1); // nothing is chosen for the rider
    await tile(page, 'Mountain').click();
    await expect(next(page)).toHaveCount(0);
    await tile(page, 'Road').click();
    await next(page).click();
    await expect.poll(() => page.evaluate('S.selSession+"|"+S.regStep')).toBe(`${N2}|2`);
    await expect(tile(page, 'Road')).toHaveAttribute('aria-checked', 'true');
    await expect(tile(page, 'Road')).not.toContainText('Waitlist');
    await expect(page.locator('#reg-height-0')).toHaveValue('168');
    await expect(next(page)).toHaveCount(0);
    // Back finds the list of dates
    await page.evaluate('custBack()');
    expect(await page.evaluate('S.regStep')).toBe(1);
  });

  test('no coming night has the type: no button; a night without room for the whole party is passed over', async ({ page }) => {
    await boot(page, { sessions: [NIGHTS[0], night(N2, 'Sunday', { Hybrid: 10, Road: 0, Mountain: 10 }), night(N3, 'Tuesday', { Hybrid: 10, Road: 1, Mountain: 10 })] });
    await ridersStep(page);
    await tile(page, 'Road').click();
    await expect(next(page)).toHaveText('Book Tue 5 Jan'); // 3 Jan has no Road either
    // two riders on Road: 5 Jan has one Road bike, so no night takes them both
    await page.evaluate(`S.regQty=2;S.regRiderNames=[undefined,'Sami Example'];S.regBikeHeights=['168','175'];S.regBikeTypes=['Road','Road'];S._rdAt=0;renderRegister()`);
    await expect(page.locator('#reg-type-wrap-0')).toBeVisible();
    await expect(page.locator('.rd-nx-b')).toHaveCount(0);
  });

  test('a party: one button under all the riders, there while a folded rider waits, gone when nobody does', async ({ page }) => {
    await boot(page);
    await ridersStep(page);
    await tile(page, 'Road').click();
    await page.locator('#reg-qty-inc').click();
    await expect(page.locator('.rd-line')).toContainText('Waitlist'); // rider 1, folded
    await expect(next(page)).toHaveText('Book Sun 3 Jan');
    await page.locator('#reg-rider-name-1').fill('Sami Example');
    await page.locator('#reg-height-1').fill('175');
    await tile(page, 'Hybrid', 1).click();
    await expect(next(page)).toHaveCount(1);
    await tile(page, 'Road', 1).click();
    await expect(next(page)).toHaveCount(1); // both wait: still one button
    const below = await page.evaluate(`document.querySelector('.rd-rows').getBoundingClientRect().bottom<=document.querySelector('.rd-nx-b').getBoundingClientRect().top`);
    expect(below).toBe(true);
    await next(page).click();
    await expect.poll(() => page.evaluate('S.selSession+"|"+S.regStep+"|"+S.regQty+"|"+S.regBikeTypes.slice(0,2)')).toBe(`${N2}|2|2|Road,Road`);
    await expect(next(page)).toHaveCount(0);
  });

  test('the next night in Arabic: the words its other buttons use', async ({ page }) => {
    await boot(page, { lang: 'ar' });
    await ridersStep(page);
    await tile(page, 'Road').click();
    await expect(next(page)).toHaveText(/^حجز .*3/);
  });

  test('the link beside the rider\'s name says Another rider; a folded rider keeps Change', async ({ page }) => {
    await boot(page);
    await ridersStep(page);
    await expect(page.locator('.rd-solo #rd-c-0')).toHaveText('Another rider');
    await page.locator('#rd-c-0').click();
    await expect(page.locator('#reg-rider-name-0')).toBeFocused();
    await page.evaluate(`S.regQty=2;S.regRiderNames=[undefined,'Sami Example'];S.regBikeHeights=['168','175'];S.regBikeTypes=['Hybrid','Hybrid'];S._rdAt=null;renderRegister()`);
    await expect(page.locator('.rd-line #rd-c-0')).toHaveText('Change');
  });
  test('Another rider in Arabic', async ({ page }) => {
    await boot(page, { lang: 'ar' });
    await ridersStep(page);
    await expect(page.locator('.rd-solo #rd-c-0')).toHaveText('شخص آخر');
  });

  test('Compare the bikes lists the Kids bike for a grown rider too, with its price and nothing to choose', async ({ page }) => {
    await boot(page);
    await ridersStep(page);
    await expect(tile(page, 'Kids')).toHaveCount(0); // 168 cm: not among the rider's own tiles
    await page.locator('#bk-i-0').click();
    const cards = page.locator('#bike-info-modal .bk-c');
    await expect(cards.locator('.bk-n')).toHaveText(['Hybrid', 'Road', 'Mountain', 'Kids', 'Road Carbon']);
    const kids = cards.filter({ has: page.locator('.bk-n', { hasText: 'Kids' }) });
    await expect(kids.locator('.bike-info-level')).toHaveText('For young riders');
    await expect(kids.locator('.tp-price')).toBeVisible();
    await expect(kids.locator('button')).toHaveCount(0);
    await expect(cards.first().locator('button')).toHaveText('Choose');
  });

  // One night left to book beside one already held, as on the owner's picture: no Several dates switch on the row.
  const held = { ...rode, id: 'q1', session_id: N2, session_day: 'Sunday', session_date: N2, queue_num: 9, status: 'waiting', paid: false, registered_at: '2026-12-29T10:00:00Z' };
  test('Book my usual and the List / Calendar switch share one row: the usual at the start, the switch at the end', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await boot(page, { sessions: [PAST, night(N1, 'Thursday'), night(N2, 'Sunday')], rows: [rode, held], cust: { type_preference: 'Road' } });
    await page.evaluate(`selectEvent('jcc')`);
    const usual = page.locator('#tab-register .reg-tools>.cu-usual'), sw = page.locator('#tab-register .reg-tools>.rc-views');
    await expect(usual).toHaveText(/Book my usual/);
    await expect(page.locator('#tab-register .cu-usual')).toHaveCount(1);
    await expect(async () => { // once the page has settled in
      const [u, v, tl] = await Promise.all([usual.boundingBox(), sw.boundingBox(), page.locator('#tab-register .reg-tools').boundingBox()]);
      expect(Math.abs(u!.y + u!.height / 2 - (v!.y + v!.height / 2))).toBeLessThanOrEqual(2); // one row
      expect(Math.abs(u!.x - tl!.x)).toBeLessThanOrEqual(1); // the usual at the start
      expect(Math.abs(v!.x + v!.width - (tl!.x + tl!.width))).toBeLessThanOrEqual(1); // the switch at the end
    }).toPass({ timeout: 5000 });
    await usual.click(); // still the shortcut it was
    await expect.poll(() => page.evaluate('S.regStep')).toBeGreaterThan(1);
  });
  test('the same row in Arabic, mirrored', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await boot(page, { sessions: [PAST, night(N1, 'Thursday'), night(N2, 'Sunday')], rows: [rode, held], cust: { type_preference: 'Road' }, lang: 'ar' });
    await page.evaluate(`selectEvent('jcc')`);
    const usual = page.locator('#tab-register .reg-tools>.cu-usual'), sw = page.locator('#tab-register .reg-tools>.rc-views');
    await expect(usual).toBeVisible();
    await expect(sw).toBeVisible();
    const [u, v] = await Promise.all([usual.boundingBox(), sw.boundingBox()]);
    expect(Math.abs(u!.y + u!.height / 2 - (v!.y + v!.height / 2))).toBeLessThanOrEqual(2);
    expect(u!.x).toBeGreaterThan(v!.x); // the start is the right-hand side
  });
  test('several nights to book: the Several dates switch joins the row where the three have room, the List / Calendar switch still at its end', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page, { sessions: [PAST, ...NIGHTS], rows: [rode], cust: { type_preference: 'Road' } });
    await page.evaluate(`selectEvent('jcc')`);
    const tools = page.locator('#tab-register .reg-tools');
    await expect(tools.locator('>.mdt-sw')).toBeVisible();
    await expect(tools.locator('>.cu-usual')).toBeVisible();
    const [u, m, v, tl] = await Promise.all(['>.cu-usual', '>.mdt-sw', '>.rc-views'].map((q) => tools.locator(q).boundingBox()).concat(tools.boundingBox()));
    const mid = (b: { y: number; height: number } | null) => b!.y + b!.height / 2;
    expect(Math.abs(mid(u) - mid(v))).toBeLessThanOrEqual(2);
    expect(Math.abs(mid(m) - mid(v))).toBeLessThanOrEqual(2);
    expect(u!.x).toBeLessThan(m!.x);
    expect(m!.x).toBeLessThan(v!.x);
    expect(Math.abs(v!.x + v!.width - (tl!.x + tl!.width))).toBeLessThanOrEqual(1);
  });

  test('Back in the steps\' bar is a pill, as the main button', async ({ page }) => {
    await boot(page);
    await ridersStep(page);
    const r = await page.locator('#tab-register .mm-reg-foot').evaluate((f) => {
      const b = f.querySelector('.btn-secondary') as HTMLElement, p = f.querySelector('.btn-primary') as HTMLElement;
      return { back: getComputedStyle(b).borderRadius, main: getComputedStyle(p).borderRadius, h: b.getBoundingClientRect().height, border: getComputedStyle(b).borderTopWidth };
    });
    expect(r.back).toBe(r.main);
    expect(r.h).toBeGreaterThanOrEqual(44);
    expect(r.border).toBe('1px'); // an outline
  });

  test('a row\'s colour stands under its words to their end', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page);
    const row = page.locator('#land-events .hx-x[data-hx="fri"] .hx-x-c');
    await expect(row).toBeVisible();
    const v = await row.evaluate((c) => { const s = getComputedStyle(c, '::before'); return { content: s.content, bg: s.backgroundImage, end: parseFloat(s.right), start: parseFloat(s.left), z: s.zIndex }; });
    expect(v.content).not.toBe('none');
    expect(v.bg).toContain('linear-gradient');
    expect(v.end).toBeLessThan(0); // past the words' end
    expect(v.start).toBeLessThan(0); // from the row's edge
    expect(v.z).toBe('-1'); // under the words, over the drawing
  });

  test('an experience opened from Home comes in as a step does, and Home comes back the other way; the bar never moves', async ({ page }) => {
    await boot(page);
    await expect.poll(() => page.evaluate('!!S._lkOn')).toBe(true);
    await page.evaluate(`window.__an=[];const a=Element.prototype.animate;Element.prototype.animate=function(k,o){window.__an.push([this.closest('#tab-register')?'reg':this.closest('#land-events')?'home':'?',this.className,JSON.stringify(k)]);return a.call(this,k,o);}`);
    await page.locator('#osd-hero').click();
    await expect(page.locator('#tab-register .sess-card').first()).toBeVisible();
    await expect.poll(() => page.evaluate('window.__an.filter(x=>x[0]==="reg").length')).toBeGreaterThan(0);
    const reg = (await page.evaluate('window.__an')) as string[][];
    expect(reg.filter((x) => x[0] === 'reg').every((x) => !/mm-reg-foot|reg-hd/.test(x[1]))).toBe(true); // never the bar, nor the ride's strip
    expect(reg.find((x) => x[0] === 'reg')![2]).toContain('translateX(28px)');
    await page.evaluate('window.__an=[]');
    await page.locator('#cust-back-btn').click();
    await expect(page.locator('#land-events .hx-x').first()).toBeVisible();
    await expect.poll(() => page.evaluate('window.__an.filter(x=>x[0]==="home").length')).toBeGreaterThan(0);
    expect(((await page.evaluate('window.__an')) as string[][]).find((x) => x[0] === 'home')![2]).toContain('translateX(-28px)');
  });
  test('the phone\'s own swipe back has moved Home in already: it does not slide a second time', async ({ page }) => {
    await boot(page);
    await expect.poll(() => page.evaluate('!!S._lkOn')).toBe(true);
    const slid = (own: boolean) =>
      page.evaluate(`(async()=>{await selectEvent('jcc');const n=[],a=Element.prototype.animate;Element.prototype.animate=function(k,o){if(this.closest('#land-events'))n.push(1);return a.call(this,k,o);};
        window.dispatchEvent(new PopStateEvent('popstate',{state:{view:'landing'},hasUAVisualTransition:${own}}));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));Element.prototype.animate=a;return[S.view,n.length>0];})()`);
    expect(await slid(true)).toEqual(['landing', false]);
    expect(await slid(false)).toEqual(['landing', true]);
  });
});

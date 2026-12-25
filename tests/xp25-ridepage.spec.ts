import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';

// A ride's own top on its dates (2026-12-27): its drawing with the place, Map and riders' score, two lines for who has not ridden
// it yet and More, which opens in place. And a Saturday on a new route (bike_slots._nrt): the mark, that route's own line and
// turning points, and none of the usual ones. Every place, name and route here is invented; the clock is fixed.

const NOW = Date.parse('2026-12-25T14:30:00Z'); // Friday 25 December 2026, 17:30 in Riyadh
const base = (id: string, day: string, o: Record<string, unknown>) => ({ id, session_date: id.slice(0, 10), day, status: 'open', capacity: 40, spots: 40, created_at: 1, ...o });
const jcc = (id: string, day: string) => base(id, day, { location: 'JCC', bike_slots: '{"_time":"21:00 - 23:00","_total":12}' });
const com = (id: string, day: string, k: string, sl: Record<string, unknown>, o: Record<string, unknown> = {}) => base(id, day, { event_kind: 'community', ride_kind: k, needs_approval: true, hide_queue: true, paid_ride: false, bike_slots: JSON.stringify(sl), ...o });
const NIGHTS = [jcc('2026-12-27', 'Sunday'), jcc('2026-12-29', 'Tuesday')];
const PAST = { ...jcc('2026-12-15', 'Tuesday'), status: 'closed' };
const SAT = '2026-12-26-sat';
const sat = (sl: Record<string, unknown> = {}, o: Record<string, unknown> = {}) => com(SAT, 'Saturday', 'saturday', { _time: '06:00 - 06:30', _km: { beg: 10, int: 26 }, ...sl }, { title: 'Saturday Social Ride', route_slug: 'north-loop', ...o });
const SWIM = com('2026-12-28-sw', 'Monday', 'swim', { _time: '18:00 - 19:30' }, { title: 'Triathlon Pool Session' });
const bk = (id: string, sid: string, o: Record<string, unknown> = {}) => ({ id, name: 'Spec Rider', customer_id: 'c1', session_id: sid, session_date: sid.slice(0, 10), session_day: 'Saturday', queue_num: 7, status: 'waiting', paid: true, price: 0, size: 'M', type_preference: 'Hybrid', registered_at: '2026-12-20T10:00:00Z', ...o });
const ROUTES = { key: 'routes.routes.items', value: [{ slug: { en: 'north-loop', ar: 'north-loop' }, name: { en: 'North loop', ar: 'المسار الشمالي' }, km: 26 }] };
const TRACK = { key: 'route.track.north_2d_loop', value: { v: 1, pts: [[21.6, 39.1], [21.62, 39.1], [21.64, 39.105], [21.66, 39.11], [21.7, 39.11], [21.72, 39.1]], turns: [{ km: 4.5, en: 'Blue Gate', ar: 'البوابة الزرقاء' }, { km: 13, en: 'North Lighthouse', ar: 'المنارة الشمالية' }] } };
const RATES = [{ kind: 'jcc', avg: 4.72, enough: true }, { kind: 'saturday', avg: 4.9, enough: false }];
type Row = { key: string; value: unknown };

async function site(page: Page, rows: Row[]) {
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
  await page.route('**://*.supabase.co/rest/v1/site_content*', async (route) => {
    const req = route.request(); if (req.method() !== 'GET') return route.fallback();
    const k = new URL(req.url()).searchParams.get('key') || '';
    const want = k.startsWith('eq.') ? [k.slice(3)] : k.startsWith('in.(') ? k.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')) : null;
    const out = want ? rows.filter((r) => want.includes(r.key)) : rows;
    return route.fulfill({ status: 200, headers: { ...headers, 'content-range': `0-${out.length}/${out.length}` }, body: JSON.stringify(out) });
  });
}
async function rider(page: Page, sessions: unknown[], o: { fx?: Record<string, unknown>; rows?: Row[]; lang?: string } = {}) {
  await page.addInitScript((l) => {
    if (!localStorage.getItem('cq_lang')) { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }
    (window as unknown as Record<string, unknown>).__noRateGate = true; (window as unknown as Record<string, unknown>).__mrAllWhole = true;
  }, o.lang || 'en');
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions, 'rpc:list_sessions': sessions, bikes: [], queue_entries: [], 'rpc:community_member': true, 'rpc:xp_kind_ratings': RATES, ...(o.fx || {}) });
  await site(page, o.rows || []);
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175, gender: 'male' });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`allSessions().length>0`);
}
const dates = (page: Page, ev: string, kind = '') => page.evaluate(`S.selEvent='${ev}';S.regKind=${kind ? `'${kind}'` : 'null'};goCustomer('register')`);
const top = (page: Page) => page.locator('#tab-register .rstp-t');

test.describe('@customer:reserve a ride on top of its dates', () => {
  test('a newcomer reads two lines, the place with Map and the score, and still sees the first date', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await rider(page, NIGHTS);
    await dates(page, 'jcc');
    await expect(top(page).locator('.rstp-h b')).toHaveText('Open Sports Day');
    await expect(top(page).locator('.rstp-w')).toHaveText('Jeddah Corniche Circuit');
    await expect(top(page).locator('.rstp-m')).toHaveText('Map');
    await expect(top(page).getByRole('img', { name: 'Rated 4.7 out of 5' })).toBeVisible();
    await expect(page.locator('#rd .rd-ln')).toContainText('Ride the Formula 1 track in the evening');
    await expect(page.locator('#rd-in')).toHaveCount(0);
    const b = await page.locator('#sc-2026-12-27').boundingBox();
    expect(b!.y + b!.height).toBeLessThan(844);
  });

  test('More opens in place: the times in order, three answers, where to pay and how to cancel; a second tap closes it', async ({ page }) => {
    await rider(page, NIGHTS);
    await dates(page, 'jcc');
    const more = page.locator('#rd-more');
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(more).toBeFocused();
    await expect(page.locator('.rd-tm b')).toHaveText(['8:15 PM', '9 PM', '11 PM']);
    await expect(page.locator('.rd-qa dt')).toHaveText(['Do I need my own bike?', 'How far do we ride?', 'Can I book for other people?']);
    await expect(page.locator('.rd-f')).toContainText('At the booth, on arrival');
    await expect(page.locator('.rd-f')).toContainText('from Bookings, any time before the start');
    await expect(page.locator('.rd-f')).not.toContainText('Led by'); // staff named nobody
    await more.click();
    await expect(page.locator('#rd-in')).toHaveCount(0);
  });

  test('after the first finished ride of that kind only More stays', async ({ page }) => {
    await rider(page, [PAST, ...NIGHTS], { fx: { queue_entries: [bk('q1', '2026-12-15', { status: 'done' })] } });
    await dates(page, 'jcc');
    await expect(page.locator('#rd-more')).toBeVisible();
    await expect(page.locator('#rd .rd-ln')).toHaveCount(0);
  });

  test('what staff wrote on the website wins, and no score is said when the read fails', async ({ page }) => {
    await rider(page, NIGHTS, { rows: [
      { key: 'xp.jcc.pitch', value: { en: 'A line staff wrote.', ar: 'سطر كتبه الفريق.' } },
      { key: 'xp.jcc.host', value: { en: 'The desk team', ar: 'فريق المكتب' } },
      { key: 'xp.jcc.faq', value: [{ q: { en: 'Where do I park?', ar: '' }, a: { en: 'By the gate.', ar: '' } }, { q: { en: 'No answer yet?', ar: '' }, a: { en: '', ar: '' } }] },
    ], fx: { 'rpc:xp_kind_ratings': { __rpcError: { status: 500, code: 'XX000', message: 'down' } } } });
    await dates(page, 'jcc');
    await expect(page.locator('#rd .rd-ln')).toContainText('A line staff wrote.');
    await page.locator('#rd-more').click();
    await expect(page.locator('.rd-qa dt')).toHaveText(['Where do I park?']);
    await expect(page.locator('.rd-f')).toContainText('The desk team');
    await expect(top(page).locator('.rstp-r')).toHaveText('');
  });

  test('Experiences shows the ride once it is narrowed to one kind, and the pool says no cycling words and no price', async ({ page }) => {
    await rider(page, [sat(), SWIM]);
    await dates(page, 'community');
    await expect(page.locator('#tab-register .reg-band')).toHaveCount(1);
    await expect(page.locator('#rd')).toHaveCount(0);
    await page.locator('.reg-kind.ev-swim').click();
    await expect(page.locator('#tab-register .reg-band')).toHaveCount(0);
    await expect(top(page).locator('.rstp-h b')).toHaveText('Triathlon Pool Session');
    await page.locator('#rd-more').click();
    await expect(page.locator('.rd-qa dt')).toHaveCount(3);
    const said = await page.locator('#rd').innerText();
    expect(said).not.toMatch(/bike|helmet|cycl|ride|\bpay at\b|booth/i);
  });

  test('an answer stands only when it is true of every date listed', async ({ page }) => {
    const paid = com('2026-12-30-sw', 'Wednesday', 'swim', { _time: '18:00 - 19:30' }, { title: 'Triathlon Pool Session', paid_ride: true, needs_approval: false });
    await rider(page, [SWIM, paid]);
    await dates(page, 'community');
    await page.locator('#rd-more').click();
    await expect(page.locator('.rd-qa dt')).toHaveText(['Do I need to know how to swim?']); // free, and confirmed by our team, on one of the two only
    await expect(page.locator('.rd-f')).not.toContainText('At the booth');
  });

  test('a Wednesday that is free says no pay words, and names its own meeting point', async ({ page }) => {
    const wed = (id: string, day: string, o: Record<string, unknown>) => com(id, day, 'wed', { _time: '18:30 - 19:00' }, { title: 'Wednesday Community Ride', needs_approval: false, ...o });
    await rider(page, [wed('2026-12-30-wc', 'Wednesday', { meet_name: 'Harbour Steps', meet_url: 'https://maps.app.goo.gl/harbour' })]);
    await dates(page, 'community');
    await page.waitForFunction(`typeof _rdTopHtml==='function'`);
    const said = await page.evaluate(`(()=>{const x=document.createElement('div');S._rdOpen='wed';x.innerHTML=_rdTopHtml('wed',[_sessGet('2026-12-30-wc')],false);return x.textContent})()`) as string;
    expect(said).not.toMatch(/\bpay\b|booth|Payment/i);
    expect(said).toContain('Harbour Steps');
    expect(said).not.toContain('Saturday Social Ride starts');
  });

  test('two dates that meet at different points give no map for the list', async ({ page }) => {
    const at = (id: string, day: string, u: string) => com(id, day, 'swim', { _time: '18:00 - 19:30' }, { title: 'Triathlon Pool Session', meet_url: u });
    await rider(page, [at('2026-12-28-sw', 'Monday', 'https://maps.app.goo.gl/one'), at('2026-12-30-sw', 'Wednesday', 'https://maps.app.goo.gl/two')]);
    await dates(page, 'community');
    await expect(page.locator('#rd')).toHaveCount(1);
    await expect(top(page).locator('.rstp-r')).toHaveCount(1); // the row is drawn
    await expect(top(page).locator('.rstp-m')).toHaveCount(0);
  });

  test('in Arabic', async ({ page }) => {
    await rider(page, NIGHTS, { lang: 'ar' });
    await dates(page, 'jcc');
    await expect(page.locator('#rd .rd-ln')).toContainText('الفورمولا 1');
    await page.locator('#rd-more').click();
    await expect(page.locator('.rd-qa dt').first()).toHaveText('هل أحتاج إلى دراجة خاصة بي؟');
  });
});

test.describe('@customer:reserve a Saturday on a new route', () => {
  const USUAL = /Yacht|Marine Sciences/i;
  test('the card is marked, and Details say that route with its own turning points', async ({ page }) => {
    await rider(page, [sat({ _nrt: 1 }), SWIM], { rows: [ROUTES, TRACK] });
    await dates(page, 'community');
    await expect(page.locator(`#sc-${SAT}`).locator('xpath=ancestor-or-self::*[contains(@class,"sess-wrap") or contains(@class,"sess-card")]').first().locator('.nr-mark')).toHaveText('New route');
    await page.evaluate(`showSessInfo('${SAT}')`);
    const d = page.locator('.ev-info');
    await expect(d.locator('.nr-mark')).toHaveText('New route');
    await expect(d.locator('.nr-l > div')).toHaveText([/Beginners.*10 km.*Turns at Blue Gate/, /Intermediates.*26 km.*Turns at North Lighthouse/]);
    await expect(d.locator('.nr-rt svg .sr-tn')).toHaveCount(2);
    await expect(d.locator('.ev-info-text')).toContainText('on a new route');
    expect(await d.innerText()).not.toMatch(USUAL);
  });

  test('the steps and the ticket show it too, with no picture of the usual turn', async ({ page }) => {
    await rider(page, [sat({ _nrt: 1 })], { rows: [ROUTES, TRACK], fx: { queue_entries: [bk('q1', SAT, { approval: 'approved', ride_group: 'beg' })] } });
    await page.evaluate(`goCustomer('myrides')`);
    const tk = page.locator('#tab-myrides');
    await expect(tk.locator('.nr-l').first()).toContainText('Blue Gate');
    expect(await tk.innerText()).not.toMatch(USUAL);
    await page.evaluate(`S.selEvent='community';S.selSession='${SAT}';document.body.insertAdjacentHTML('beforeend','<div id="probe">'+_satRouteSvg(_sessDisp('${SAT}'))+_rgPills('beg','setRegGroup','reg',_sessDisp('${SAT}'))+'</div>')`);
    await expect(page.locator('#probe .nr-l')).toContainText('North Lighthouse');
    await expect(page.locator('#probe .type-info-btn')).toHaveCount(0);
    await page.evaluate(`showGroupInfo('beg','reg')`);
    await expect(page.locator('#bike-info-modal .bike-info-box')).toHaveCount(0);
  });

  test('a route held back shows the mark alone, and a route with no tick changes nothing', async ({ page }) => {
    await rider(page, [sat({ _nrt: 1 }, { route_slug: null, reveal_at: '2026-12-25T20:00:00Z', location: '', breakfast_name: '' }), com('2027-01-02-sat', 'Saturday', 'saturday', { _time: '06:00 - 06:30' }, { title: 'Saturday Social Ride', route_slug: 'north-loop' })], { rows: [ROUTES, TRACK] });
    await page.evaluate(`showSessInfo('${SAT}')`);
    const d = page.locator('.ev-info');
    await expect(d.locator('.nr-mark')).toHaveCount(1);
    await expect(d.locator('.sr-route, .nr-rt')).toHaveCount(0);
    expect(await d.innerText()).not.toMatch(USUAL);
    await page.evaluate(`closeEventInfo();showSessInfo('2027-01-02-sat')`);
    await expect(d.locator('.nr-mark, .nr-rt')).toHaveCount(0);
    await expect(d.locator('svg.sr-route')).toHaveCount(1);
    await expect(d.locator('.ev-info-text')).toContainText('Jeddah Yacht Club');
  });

  test('staff\'s own answers, which may name the usual turns, are not said for that date', async ({ page }) => {
    const rows = [ROUTES, TRACK, { key: 'xp.saturday.pitch', value: { en: 'Ride to the Jeddah Yacht Club.' } }, { key: 'xp.saturday.faq', value: [{ q: { en: 'How far?' }, a: { en: 'To the Marine Sciences roundabout.' } }] }];
    await rider(page, [sat({ _nrt: 1 }), com('2027-01-02-sat', 'Saturday', 'saturday', { _time: '06:00 - 06:30' }, { title: 'Saturday Social Ride' })], { rows });
    await dates(page, 'community');
    await expect(page.locator('#rd')).toContainText('Yacht Club');
    const said = (id: string) => page.evaluate(`(()=>{const x=document.createElement('div');S._rdOpen='saturday';x.innerHTML=_rdTopHtml('saturday',[_sessGet('${id}')],false);return x.textContent})()`);
    expect(await said(SAT)).not.toMatch(USUAL);
    expect(await said(SAT)).toContain('Beginners 10 km');
    expect(await said('2027-01-02-sat')).toMatch(USUAL);
  });

  test('no signal: the names wait, and nothing usual is drawn in their place', async ({ page }) => {
    await page.route('**/route-page.js*', (r) => r.abort());
    await rider(page, [sat({ _nrt: 1 })], { rows: [ROUTES, TRACK] });
    await page.evaluate(`showSessInfo('${SAT}')`);
    const d = page.locator('.ev-info');
    await expect(d.locator('.nr-l > div')).toHaveText([/Beginners.*10 km$/, /Intermediates.*26 km$/]);
    await expect(d.locator('.sr-route')).toHaveCount(0);
    await expect(page.locator('.toast')).toHaveCount(0);
  });
});

test.describe('@staff:sessions New route on a Saturday', () => {
  test('the tick shows once a route is picked, is saved with the date, and does not travel to a copy', async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    const writes: string[] = [];
    await stubSupabase(page, { sessions: [sat({ _nrt: 1 })], bikes: [], queue_entries: [] });
    await site(page, [ROUTES, TRACK]);
    page.on('request', (r) => { if (r.method() === 'PATCH' && r.url().includes('/sessions')) writes.push(r.postData() || ''); });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction(`S.staffOptions&&allSessions().length>0`);
    await page.evaluate(`setStaffTab('sessions')`);
    await page.waitForFunction(`typeof _nsCopy==='function'&&typeof _n6sCopyRow==='function'`);
    const form = `S.showAddSession=true;S.newSessEvent='community';S.newSessRoute='';renderSessions()`;
    await page.evaluate(form);
    await page.waitForFunction(`Array.isArray(S._routes)&&S._routes.length===1`);
    await page.evaluate(form);
    await expect(page.locator('#ns-route-nrt')).toBeHidden();
    await page.locator('#ns-route').selectOption('north-loop');
    await expect(page.locator('#ns-route-nrt')).toBeVisible();
    await page.locator('#ns-route-nrt').check();
    expect(await page.evaluate(`_nsSlots('06:00 - 06:30','').slots._nrt`)).toBe(1);
    await page.locator('#ns-route').selectOption('');
    expect(await page.evaluate(`_nsSlots('06:00 - 06:30','').slots._nrt`)).toBeUndefined();
    // a copy goes back to the usual route
    const c = await page.evaluate(`(()=>{const s=_sessGet('${SAT}'),T={};_nsCopy(s,T);const r=_n6sCopyRow(s,7);return[T.newSessRoute,T.newSessNrt,r.route_slug,/_nrt|_km/.test(String(r.bike_slots)),T.newSessKm]})()`);
    expect(c).toEqual(['', false, null, false, {}]); // its distances stay behind too: the usual turns have their own
  });
});

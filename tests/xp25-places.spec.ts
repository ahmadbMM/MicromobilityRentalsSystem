import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, unlockStaff, waitForSb } from './helpers/supabase';
import { otherPhone } from './helpers/iphone';

// The place of a session (2026-12-27): staff keep a list of places (Settings, Places); a session names one (bike_slots._pl) and
// Directions and Map open the place's pop-up: photo, name, note, what is there, Google Maps, Apple Maps on an iPhone, Parking and
// Send. A place with nothing more than its pin opens the map as before. A women's or men's pool date says what staff confirmed for
// it (bike_slots._pt), and a date for the other gender opens its Details, whose button leads to the next one the rider can book.
// Every place, name and photo here is invented.

const PHU = 'https://photos.example.test/place-a.jpg';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const day = (n: number) => new Date(Date.now() + 3 * 36e5 + n * 864e5).toISOString().slice(0, 10);
const bare = { photo: null, note: null, note_ar: null, park_lat: null, park_lng: null, park_url: null, ticks: [] };
const RICH = { ...bare, id: 'yard', name: 'North Yard', name_ar: 'الساحة الشمالية', lat: 21.6, lng: 39.1, url: 'https://maps.example.test/yard',
  park_lat: 21.61, park_lng: 39.11, photo: PHU, note: 'Second gate, by the blue fence.', note_ar: 'البوابة الثانية، عند السور الأزرق.', ticks: ['water', 'toilets'] };
const PLAIN = { ...RICH, ...bare };
const night = (o: Record<string, unknown> = {}, sl: Record<string, unknown> = {}) => ({ id: day(3), day: 'Sunday', session_date: day(3), capacity: 20, status: 'open', created_at: 1,
  bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 20, _pl: 'yard', ...sl }), ...o });
const swim = (id: string, n: number, g: string | null, sl: Record<string, unknown> = {}) => ({ id, day: 'Thursday', session_date: day(n), capacity: 20, status: 'open', created_at: 2,
  event_kind: 'community', ride_kind: 'swim', needs_approval: true, hide_queue: true, spots: 20, title: 'Triathlon Pool Session', gender_only: g,
  bike_slots: JSON.stringify({ _time: '18:00 - 19:30', ...sl }) });
const bk = (s: { id: string; session_date: string }) => ({ id: 'b1abcdef', name: 'Spec Rider', customer_id: 'c1', session_id: s.id, session_day: 'Sunday', session_date: s.session_date, queue_num: 12, status: 'waiting', paid: false, price: 75, bike_type: 'Road', created_at: 1 });

async function rider(page: Page, sessions: unknown[], fx: Record<string, unknown> = {}, o: { lang?: string; gender?: string | null; ready?: string } = {}) {
  await page.addInitScript((l) => {
    if (!localStorage.getItem('cq_lang')) { localStorage.setItem('cq_lang', l); localStorage.setItem('cq_lang_pick', '1'); }
    (window as unknown as Record<string, unknown>).__noRateGate = true; (window as unknown as Record<string, unknown>).__mrAllWhole = true;
  }, o.lang || 'en');
  await stubSupabase(page, { sessions, bikes: [], queue_entries: [], 'rpc:community_member': true, 'rpc:session_places': { ok: true, rows: [RICH] }, ...fx });
  await page.route(PHU, (r) => r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PNG }));
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider', height: 175, ...(o.gender === null ? {} : { gender: o.gender || 'male' }) });
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(o.ready || `allSessions().length>0&&(S.places||[]).length>0`);
}
const pop = (page: Page) => page.locator('#confirm-modal .pl-pop');
const where = (page: Page) => page.locator('.ev-info .pl-ticks li');

test.describe('@customer:bookings the place behind Directions', () => {
  test('Directions on the ticket opens the pop-up, closes on Escape, and the photo is kept on the phone', async ({ page }, info) => {
    await otherPhone(page, info);
    const s = night();
    await rider(page, [s], { queue_entries: [bk(s)] });
    await page.evaluate(`goCustomer('myrides')`);
    const dir = page.locator('#tab-myrides button.cu-tk-dir');
    await expect(dir).toHaveCount(1);
    await dir.click();
    await expect(pop(page).locator('.pl-t')).toHaveText('North Yard');
    await expect(pop(page).locator('.pl-note')).toHaveText('Second gate, by the blue fence.');
    await expect(pop(page).locator('.pl-ticks li')).toHaveText(['Toilets', 'Water']); // always in the list's own order
    await expect(pop(page).locator('.pl-acts > *')).toHaveText(['Google Maps', 'Parking', 'Send']); // no Apple Maps away from an iPhone
    await expect(pop(page).locator('.pl-acts a').first()).toHaveAttribute('href', /21\.6(,|%2C)39\.1/);
    await expect(pop(page).locator('.pl-acts a').nth(1)).toHaveAttribute('href', /21\.61(,|%2C)39\.11/);
    await page.keyboard.press('Escape');
    await expect(pop(page)).toHaveCount(0);
    await expect.poll(() => page.evaluate(`Object.keys(JSON.parse(localStorage.getItem('mm_place_ph')||'{}'))`)).toEqual([PHU]);
    // at the venue without signal: the photo is the kept one
    await page.unroute(PHU); await page.route(PHU, (r) => r.abort());
    await dir.dblclick(); // a double tap opens it once and leaves it open
    await expect(pop(page)).toHaveCount(1);
    await expect(pop(page).locator('.pl-ph img')).toHaveAttribute('src', /^data:image\/png/);
  });

  test('a photo that is not kept and cannot be read leaves no broken picture', async ({ page }) => {
    const s = night();
    await rider(page, [s]);
    await page.unroute(PHU); await page.route(PHU, (r) => r.abort());
    await page.evaluate(`localStorage.removeItem('mm_place_ph');showSessInfo('${s.id}')`);
    await page.locator('.ev-info-map').click();
    await expect(pop(page).locator('.pl-t')).toBeVisible();
    await expect(pop(page).locator('.pl-ph')).toHaveCount(0);
  });

  test('Details: Where carries what is there and Map; Escape closes the pop-up alone', async ({ page }) => {
    const s = night();
    await rider(page, [s]);
    await page.evaluate(`showSessInfo('${s.id}')`);
    await expect(where(page)).toHaveText(['Toilets', 'Water']);
    await page.locator('.ev-info-map').click();
    await expect(pop(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(pop(page)).toHaveCount(0);
    expect(await page.evaluate('!!S._info')).toBe(true);
  });

  test('Send copies the name and the link where the phone has no share menu', async ({ page }) => {
    const s = night();
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (x: string) => { (window as unknown as Record<string, unknown>).__copied = x; } }, configurable: true });
    });
    await rider(page, [s]);
    await page.evaluate(`showSessInfo('${s.id}')`);
    await page.locator('.ev-info-map').click();
    await pop(page).getByRole('button', { name: 'Send' }).click();
    await expect(pop(page).locator('.pl-acts button')).toHaveText('Copied');
    expect(await page.evaluate('window.__copied')).toBe('North Yard\nhttps://maps.example.test/yard');
  });

  test('an iPhone gets Apple Maps too', async ({ page }) => {
    const s = night();
    await rider(page, [s]);
    await page.evaluate(`_isAppleTouch=()=>true;showSessInfo('${s.id}')`);
    await page.locator('.ev-info-map').click();
    await expect(pop(page).locator('.pl-acts a')).toHaveText(['Google Maps', 'Apple Maps', 'Parking']);
    await expect(pop(page).locator('.pl-acts a').nth(1)).toHaveAttribute('href', /^https:\/\/maps\.apple\.com\/\?daddr=21\.6/);
  });

  test('a place with nothing more than its pin opens the map at once, as before', async ({ page }) => {
    const s = night();
    await rider(page, [s], { queue_entries: [bk(s)], 'rpc:session_places': { ok: true, rows: [PLAIN] } });
    await page.evaluate(`goCustomer('myrides')`);
    await expect(page.locator('#tab-myrides .ticket-card')).toHaveCount(1);
    await expect(page.locator('#tab-myrides button.cu-tk-dir[aria-haspopup]')).toHaveCount(0);
    await page.evaluate(`showSessInfo('${s.id}')`);
    await expect(page.locator('.ev-info-map')).toHaveCount(0);
    await expect(where(page)).toHaveCount(0);
  });

  test('a session without a place, and a database without the list, are as before', async ({ page }) => {
    const s = night({}, { _pl: undefined });
    let asked = 0; page.on('request', (r) => { if (/rpc\/session_places/.test(r.url())) asked++; });
    await rider(page, [s], {}, { ready: 'allSessions().length>0' });
    await page.evaluate(`showSessInfo('${s.id}')`);
    await expect(page.locator('.ev-info-map')).toHaveCount(0);
    expect(asked).toBe(0); // nothing to ask for
    await page.route(/rpc\/session_places/, (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"PGRST202","message":"Could not find the function"}' }));
    await page.evaluate(`_placesAsk([{...allSessions()[0],bike_slots:'{"_pl":"yard"}'}])`);
    await page.waitForTimeout(300);
    expect(await page.evaluate(`(S.places||[]).length`)).toBe(0);
  });

  for (const until of ['a time ahead', 'staff show it']) test('a meeting point held back until ' + until + ' names no place anywhere', async ({ page }) => {
    const s = swim('sw-h', 6, null, { _pl: 'yard' });
    await rider(page, [{ ...s, reveal_at: until === 'staff show it' ? 'infinity' : new Date(Date.now() + 864e5).toISOString() }], { queue_entries: [bk(s)] }, { ready: 'allSessions().length>0' });
    await page.evaluate(`S.places=${JSON.stringify([RICH])};goCustomer('myrides')`);
    expect(await page.evaluate(`_placeOf(allSessions()[0])`)).toBeNull();
    await page.evaluate(`showSessInfo('sw-h')`);
    await expect(page.locator('.ev-info-map')).toHaveCount(0);
    await expect(page.getByText('North Yard')).toHaveCount(0);
  });

  test('the ticket: one line above Details, and no dot left alone where the collection time wraps', async ({ page }) => {
    const s = night();
    await page.setViewportSize({ width: 390, height: 844 });
    await rider(page, [s], { queue_entries: [bk(s)] });
    await page.evaluate(`goCustomer('myrides')`);
    const card = page.locator('#tab-myrides .ticket-card').first();
    await expect(card.locator('.tk-more')).toHaveCount(1);
    expect(await card.evaluate((c) => getComputedStyle(c.querySelector('.cu-tr-row:has(+.tk-more)')!).borderBottomWidth)).toBe('0px');
    const g = await card.evaluate((c) => {
      const b = (q: string) => c.querySelector(q)!.getBoundingClientRect(), line = c.querySelector('.tk-when-p')!;
      return { line: b('.tk-when-p').left, venue: b('.tk-venue'), dot: b('.tk-when-p .tk-cw .tk-sep'), time: b('.tk-collect'), clip: getComputedStyle(line).overflowX };
    });
    expect(g.time.top).toBeGreaterThan(g.venue.top + 5); // on a line of its own at this width
    expect(Math.abs(g.time.left - g.line)).toBeLessThan(1.5); // under the place's name
    expect(g.dot.right).toBeLessThanOrEqual(g.line + 0.5); // the dot is outside the line, where it is cut away
    expect(g.clip).toBe('clip');
    // the date's line, the same (2026-12-30): "Friday 1 Jan 2027 ·" kept the dot when the hours went to a line of their own
    const h = await card.evaluate((c) => {
      const line = c.querySelector('.tk-when-d')!, hours = line.querySelector('.tk-cw .tk-seg')!, was = hours.textContent;
      hours.textContent = 'Gathering 6:00 AM · Start 6:30 AM, then breakfast';
      const L = line.getBoundingClientRect(), H = hours.getBoundingClientRect(), D = line.querySelector('.tk-cw .tk-sep')!.getBoundingClientRect(), day = line.querySelector('.tk-seg')!.getBoundingClientRect();
      const out = { below: H.top - day.top, left: H.left - L.left, dot: D.right - L.left, right: H.right - L.right, clip: getComputedStyle(line).overflowX };
      hours.textContent = was;
      return out;
    });
    expect(h.below).toBeGreaterThan(5);
    expect(Math.abs(h.left)).toBeLessThan(1.5);
    expect(h.dot).toBeLessThanOrEqual(0.5);
    expect(h.right).toBeLessThanOrEqual(0.5);
    expect(h.clip).toBe('clip');
    // the longer languages on a narrow phone: the time goes on to a second line, it is not cut
    await page.setViewportSize({ width: 320, height: 640 });
    const cut = await card.evaluate((c) => {
      const t = c.querySelector('.tk-collect bdi')!; t.textContent = 'Retirada das bicicletas a partir das 8:15 PM';
      return t.getBoundingClientRect().right - c.querySelector('.tk-when-p')!.getBoundingClientRect().right;
    });
    expect(cut).toBeLessThanOrEqual(0.5);
  });

  test('signing out takes the places and the photo off the phone', async ({ page }) => {
    const s = night();
    await rider(page, [s], { queue_entries: [bk(s)] });
    await page.evaluate(`goCustomer('myrides')`);
    await expect.poll(() => page.evaluate(`!!localStorage.getItem('mm_place_ph')&&!!localStorage.getItem('mm_places')`)).toBe(true);
    await page.evaluate(`doLogout(true)`);
    expect(await page.evaluate(`[localStorage.getItem('mm_place_ph'),localStorage.getItem('mm_places')]`)).toEqual([null, null]);
  });

  test('in Arabic the name, the note and the words are Arabic', async ({ page }) => {
    const s = night();
    await rider(page, [s], {}, { lang: 'ar' });
    await page.evaluate(`showSessInfo('${s.id}')`);
    await page.locator('.ev-info-map').click();
    await expect(pop(page).locator('.pl-t')).toHaveText('الساحة الشمالية');
    await expect(pop(page).locator('.pl-note')).toHaveText('البوابة الثانية، عند السور الأزرق.');
    expect(await pop(page).locator('.pl-ticks').innerText()).not.toMatch(/[A-Za-z]/);
  });
});

test.describe('@customer:bookings pool dates say what is confirmed', () => {
  const W = swim('sw-w', 4, 'female', { _pt: ['closed', 'coach', 'nophoto'] }), M = swim('sw-m', 5, 'male', { _pt: ['coach'] });
  const go = (page: Page, list: unknown[]) => rider(page, list, {}, { ready: 'allSessions().length>0' });
  test('a women-only date a man opens leads to the next one he can book', async ({ page }) => {
    await go(page, [W, M]);
    await page.evaluate(`showSessInfo('sw-w')`);
    await expect(where(page)).toHaveText(['Woman coach', 'No photos', 'Closed to others during the session']);
    const b = page.locator('[data-on-click*="_infoBook"]');
    await expect(b).toHaveCount(1);
    await expect(b).not.toHaveText('Choose this date');
    await b.click();
    await expect.poll(() => page.evaluate('S.selSession')).toBe('sw-m');
  });
  test('no other date he can book: no button', async ({ page }) => {
    await go(page, [W]);
    await page.evaluate(`showSessInfo('sw-w')`);
    await expect(where(page)).toHaveCount(3);
    await expect(page.locator('[data-on-click*="_infoBook"]')).toHaveCount(0);
  });
  test('his own date books as before, and a mixed date says nothing of a coach', async ({ page }) => {
    await go(page, [M, swim('sw-x', 7, null, { _pt: ['coach'] })]);
    await page.evaluate(`showSessInfo('sw-m')`);
    await expect(where(page)).toHaveText(['Man coach']);
    await expect(page.locator('[data-on-click*="_infoBook"]')).toHaveCount(1);
    await page.evaluate(`closeEventInfo();showSessInfo('sw-x')`);
    await expect(where(page)).toHaveCount(0);
  });
});

test.describe('@staff:settings the list of places', () => {
  const sessions = [night({}, { _pl: undefined }), swim('sw-w', 4, 'female')];
  async function staff(page: Page, fx: Record<string, unknown> = {}) {
    await stubSupabase(page, { sessions, bikes: [], queue_entries: [], places: [PLAIN], ...fx });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('S.staffOptions&&allSessions().length>0');
  }
  const sent = (page: Page, table: string, method: string) => {
    const rows: Record<string, unknown>[] = [];
    page.on('request', (r) => { if (r.method() === method && new RegExp(`/rest/v1/${table}(\\?|$)`).test(r.url())) { const b = r.postDataJSON(); rows.push(...(Array.isArray(b) ? b : [b])); } });
    return rows;
  };

  test('a new place needs a name in both languages and a pin that can be read, then saves once', async ({ page }) => {
    await staff(page);
    const rows = sent(page, 'places', 'POST');
    await page.evaluate(`setStaffTab('settings');setSettingsView('places')`);
    await expect(page.locator('.pl-row')).toHaveCount(1);
    await expect(page.locator('.pl-row small')).toContainText('No photo');
    await page.locator('#pl-add').click();
    await page.locator('#pl-save').click();
    await expect(page.locator('#pl-name-err')).toBeVisible();
    await page.locator('#pl-name').fill('South Yard');
    await page.locator('#pl-name_ar').fill('الساحة الجنوبية');
    await page.locator('#pl-pin').fill('by the sea');
    await page.locator('#pl-save').click();
    await expect(page.locator('#pl-pin-err')).toBeVisible();
    await page.locator('#pl-pin').fill('21.51, 39.12');
    await page.locator('#pl-park').fill('https://maps.app.goo.gl/invented');
    await page.locator('[data-pl-tick="showers"]').click();
    expect(rows).toHaveLength(0);
    await page.locator('#pl-save').dblclick();
    await expect.poll(() => rows.length).toBe(1);
    expect(rows[0]).toMatchObject({ name: 'South Yard', name_ar: 'الساحة الجنوبية', lat: 21.51, lng: 39.12, park_lat: null, park_url: 'https://maps.app.goo.gl/invented', ticks: ['showers'], photo: null });
  });

  test('removing a place asks first; Escape there keeps the form, and once removed no pop-up stays', async ({ page }) => {
    await staff(page);
    let gone = 0;
    await page.route(/\/rest\/v1\/places\?.*id=eq/, (r) => { if (r.request().method() !== 'DELETE') return r.fallback(); gone++; return r.fulfill({ status: 200, contentType: 'application/json', body: '[{"id":"yard"}]' }); });
    await page.evaluate(`setStaffTab('settings');setSettingsView('places')`);
    await page.locator('[data-pl="yard"]').click();
    await page.locator('.pl-del').click();
    await expect(page.getByText('North Yard', { exact: false }).last()).toBeVisible();
    await expect(page.locator('.pl-ed')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.pl-ed')).toHaveCount(1);
    expect(gone).toBe(0);
    await page.locator('.pl-del').click();
    await expect(page.locator('.pl-ed')).toHaveCount(0);
    await page.locator('#confirm-modal .btn-red').click();
    await expect.poll(() => gone).toBe(1);
    await page.waitForTimeout(300);
    await expect(page.locator('#confirm-modal .modal-backdrop')).toHaveCount(0);
    await expect(page.locator('.pl-row')).toHaveCount(0);
  });

  test('a photo is shrunk to about 120 KB before it is sent', async ({ page }) => {
    await staff(page);
    const sizes: number[] = [];
    await page.route(/\/storage\/v1\/object\/photos\//, (r) => { if (r.request().method() === 'POST') sizes.push(r.request().postDataBuffer()?.length || 0); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"Key":"photos/p/x.jpg","Id":"1"}' }); });
    await page.evaluate(`setStaffTab('settings');setSettingsView('places')`);
    await page.locator('[data-pl="yard"]').click();
    await page.evaluate(`(async()=>{const c=document.createElement('canvas');c.width=2400;c.height=1600;const x=c.getContext('2d'),d=x.createImageData(2400,1600);
      let n=7;for(let i=0;i<d.data.length;i+=4){n=(n*1103515245+12345)&0x7fffffff;d.data[i]=n>>8;d.data[i+1]=n>>12;d.data[i+2]=n>>16;d.data[i+3]=255;}x.putImageData(d,0,0);x.fillStyle='#cde';x.fillRect(0,0,2400,1300);
      const b=await new Promise(r=>c.toBlob(r,'image/png'));await _plPhUp(new File([b],'a.png',{type:'image/png'}));})()`);
    expect(sizes).toHaveLength(1);
    expect(sizes[0]).toBeLessThan(126000); // the file and the form around it
    await expect(page.locator('.pl-ph-fld img')).toHaveCount(1);
  });

  test('a session picks a place: the pasted link goes, and the name and pin are written with it', async ({ page }) => {
    await staff(page);
    const rows = sent(page, 'sessions', 'PATCH');
    await page.evaluate(`setStaffTab('sessions');startEditSession('sw-w')`);
    await expect(page.locator('#es-place')).toBeVisible();
    await page.locator('#es-place').selectOption('yard');
    await expect(page.locator('#es-map')).toHaveCount(0);
    await page.locator('.pt-pick [data-pt="nophoto"]').click();
    await page.evaluate(`_saveSessionEdit()`);
    await expect.poll(() => rows.length).toBeGreaterThan(0);
    expect(rows[0]).toMatchObject({ meet_name: 'North Yard', meet_name_ar: 'الساحة الشمالية', meet_lat: 21.6, meet_lng: 39.1, meet_url: 'https://maps.example.test/yard' });
    expect(JSON.parse(String(rows[0].bike_slots))).toMatchObject({ _pl: 'yard', _pt: ['nophoto'] });
  });

  test('a kind given to a place leaves other places, typed points and points held back as they are, and says how many', async ({ page }) => {
    const list = [swim('k-none', 4, null), swim('k-same', 5, null), swim('k-other', 6, null, { _pl: 'pool' }), swim('k-typed', 7, null), swim('k-held', 8, null)] as Record<string, unknown>[];
    Object.assign(list[1], { meet_url: PLAIN.url }); Object.assign(list[3], { meet_url: 'https://maps.example.test/gate', meet_name: 'Gate 3' }); Object.assign(list[4], { reveal_at: 'infinity' });
    await staff(page, { sessions: list, places: [PLAIN, { ...PLAIN, id: 'pool', name: 'Pool B', url: 'https://maps.example.test/pool', lat: 21.9 }] });
    const ids: string[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && /\/rest\/v1\/sessions\?/.test(r.url())) ids.push(new URL(r.url()).searchParams.get('id')!.replace('eq.', '')); });
    await page.route(/\/rest\/v1\/places\?.*id=eq/, (r) => (r.request().method() === 'PATCH' ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([PLAIN]) }) : r.fallback()));
    await page.evaluate(`setStaffTab('settings');setSettingsView('places')`);
    await page.locator('[data-pl="yard"]').click();
    await page.locator('[data-pl-kind="swim"]').check();
    await page.locator('#pl-save').click();
    await expect(page.locator('.pl-ed')).toHaveCount(0);
    expect(ids.sort()).toEqual(['k-none', 'k-same']);
    await expect(page.getByText('3 sessions keep the place or meeting point they already have')).toBeVisible();
  });

  test('a place added on another device is read before the form decides; one taken off leaves its meeting point', async ({ page }) => {
    const s = night({ meet_name: 'New Yard', meet_url: 'https://maps.example.test/new' }, { _pl: 'newer' });
    await staff(page, { sessions: [s] });
    let more = false;
    await page.route(/\/rest\/v1\/places\?/, (r) => (r.request().method() === 'GET' ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(more ? [PLAIN, { ...PLAIN, id: 'newer', name: 'New Yard', url: 'https://maps.example.test/new', lat: null, lng: null }] : [PLAIN]) }) : r.fallback()));
    await page.evaluate(`_plStaffLoad()`);
    await page.waitForFunction(`S._plSt==='ok'`);
    more = true;
    const rows = sent(page, 'sessions', 'PATCH');
    await page.evaluate(`setStaffTab('sessions');startEditSession('${s.id}')`);
    await expect(page.locator('#es-place option:checked')).toHaveText('New Yard');
    await page.evaluate(`_saveSessionEdit()`);
    await expect.poll(() => rows.length).toBe(1);
    expect(JSON.parse(String(rows[0].bike_slots))._pl).toBe('newer');
    more = false; // removed from the list since
    await page.evaluate(`S._plSt='';S._plMiss='';S.places=null;startEditSession('${s.id}')`);
    await expect(page.locator('#es-place')).toHaveValue('');
    await expect.poll(() => page.evaluate(`S._plSt==='ok'&&S.editSessPlace`)).toBe('');
    await page.evaluate(`_saveSessionEdit()`);
    await expect.poll(() => rows.length).toBe(2);
    expect('meet_name' in rows[1] || 'meet_url' in rows[1]).toBe(false);
  });

  test('a template takes no confirmation along: a woman coach does not become a man coach', async ({ page }) => {
    await staff(page);
    await page.evaluate(`S.staffOptions.session_templates=[{id:'t1',label:'Men',form:{newSessEvent:'swim',newSessGender:'male'}}];setStaffTab('sessions');S.showAddSession=true;S.newSessEvent='swim';S.newSessGender='female';S.newSessPt=['coach','closed'];_nsTplApply('t1')`);
    expect(await page.evaluate(`[S.newSessGender,S.newSessPt.length]`)).toEqual(['male', 0]);
  });

  test('a database without the list: no field on the form, the pasted link as before', async ({ page }) => {
    await staff(page);
    await page.route(/\/rest\/v1\/places/, (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"PGRST205","message":"Could not find the table"}' }));
    await page.evaluate(`setStaffTab('sessions');startEditSession('sw-w')`);
    await expect(page.locator('#es-map')).toBeVisible();
    await expect(page.locator('#es-place-w')).toHaveCount(0);
  });
});

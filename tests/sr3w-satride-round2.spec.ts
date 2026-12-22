import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// The Saturday ride section, round two (sr3w, the owner's picks of 2026-12-13; migration 20261213230000): the weather for
// the ride hours (n7), cancel or move in one step (n8), the route (n9), next Saturday made by itself as a hidden draft
// (n24). Invented riders only; every call is read off the wire.

const ksa = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).slice(0, 10);
const NOW = Date.now();
const TODAY = ksa(new Date(NOW));
const TMR = ksa(new Date(NOW + 864e5));
const IN3 = ksa(new Date(NOW + 3 * 864e5));
const WEEK_AGO = ksa(new Date(NOW - 7 * 864e5));
type Row = Record<string, unknown>;
const sess = (id: string, x: Row = {}) => ({
  id, session_date: id.slice(0, 10), day: 'Saturday', status: 'open', capacity: 200, spots: 12, created_at: 1, event_kind: 'community', ride_kind: 'saturday',
  paid_ride: false, needs_approval: true, hide_queue: false, meet_url: 'https://maps.app.goo.gl/meetHere123', meet_name: 'Corniche gate 4',
  bike_slots: '{"_time":"06:00 - 06:30"}', ...x,
});
const uuid = (n: number) => `b${String(n).padStart(7, '0')}-0000-4000-8000-000000000001`;
const rows = (sid: string, n = 3) => Array.from({ length: n }, (_, i) => ({
  id: uuid(i + 1), name: ['Sara Haddad', 'Omar Aziz', 'Lina Farouk'][i] || 'Rider ' + i, customer_id: 'c' + (i + 1), phone: '05500000' + String(i + 1).padStart(2, '0'),
  session_id: sid, session_day: 'Saturday', session_date: sid.slice(0, 10), queue_num: i + 1, status: 'waiting', paid: false, price: 0,
  registered_at: `2099-01-01T10:0${i}:00Z`, approval: 'approved', type_preference: 'Any', height: 170, ride_group: 'beg', waiver_version: '2026-10-v3',
  coming_at: null, cancelled_at: null, cancel_reason: null, checked_in_at: null,
}));
const tags = [{ id: 'tag_saturday', slug: 'saturday', name: 'Community', color: '#0c7a3d', locked: true, auto_grant: false }];
const customers = [1, 2, 3].map((i) => ({ id: 'c' + i, name: 'C' + i, email: `c${i}@example.test`, phone: '05500000' + String(i).padStart(2, '0'), created_at: '2026-01-01T00:00:00Z' }));
const customer_tags = [{ customer_id: 'c1', tag_id: 'tag_saturday', added_by: 'staff', added_at: 1 }];

async function boot(page: Page, sessions: Row[], queue: Row[], o: { w?: number; fx?: Fixtures; at?: string; pre?: () => Promise<unknown> } = {}) {
  await page.setViewportSize({ width: o.w || 1440, height: 900 });
  if (o.at) await page.clock.setFixedTime(new Date(o.at));
  await stubSupabase(page, { sessions, queue_entries: queue, bikes: [], tags, customers, customer_tags, staff_options: [], saturday_codes: [], saturday_code_rides: [],
    saturday_settings: [{ link_only: false }], 'rpc:staff_sat_records': [], 'rpc:staff_sat_marks': { ok: true, riders: [] }, ...(o.fx || {}) });
  if (o.pre) await o.pre(); // after the suite's own open-meteo answer, so this one is asked first
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('S.dataLoaded&&(S.sessions||[]).length>0');
}
const open = async (page: Page) => {
  await page.evaluate(`S.staffRole='admin';setStaffTab('satride')`);
  await expect(page.locator('#tab-satride .sr2')).toBeVisible();
};
const sec = (page: Page) => page.locator('#tab-satride');
function rpcs(page: Page) {
  const out: { n: string; body: Row }[] = [];
  page.on('request', (r) => { const m = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(r.url()); if (m && r.method() === 'POST') out.push({ n: m[1], body: (r.postDataJSON() || {}) as Row }); });
  return out;
}
const hours = (d: string) => [3, 4, 5, 6, 7, 8, 9, 10].map((h) => `${d}T${String(h).padStart(2, '0')}:00`);
async function weather(page: Page, d: string, t: number[], dust: number[]) {
  const asked: string[] = [];
  await page.route('**/api.open-meteo.com/v1/forecast**', (r) => { asked.push(r.request().url()); return r.fulfill({ json: { hourly: { time: hours(d),
    temperature_2m: t, wind_speed_10m: [5, 6, 12, 18, 22, 20, 15, 40], precipitation_probability: [0, 0, 10, 20, 10, 0, 0, 90], visibility: [9000, 9000, 8000, 7000, 7000, 8000, 9000, 1000] } } }); });
  await page.route('**/air-quality-api.open-meteo.com/**', (r) => { asked.push(r.request().url()); return r.fulfill({ json: { hourly: { time: hours(d), dust } } }); });
  return asked;
}

test.describe('@staff:satride round two (sr3w)', () => {
  test('n7 the evening before: the ride hours\' forecast leads the List stage, with the warning past the limits', async ({ page }) => {
    let asked: string[] = [];
    await boot(page, [sess(TMR, { meet_lat: 21.5, meet_lng: 39.2 })], rows(TMR), { at: `${TODAY}T19:30:00+03:00`,
      pre: async () => { asked = await weather(page, TMR, [30, 30, 33, 35, 39, 41, 42, 50], [10, 10, 20, 40, 60, 30, 20, 900]); } });
    await open(page);
    const band = sec(page).locator('.sr3w-band');
    await expect(band).toBeVisible();
    // 05:00 to 09:00 only: the 03:00, 04:00 and 10:00 hours are left out
    await expect(band.locator('.sr3w-f').first()).toContainText('42°');
    await expect(band).toContainText('22 km/h');
    await expect(band).toContainText('20%');
    await expect(band).toContainText('60 µg/m³');
    await expect(band.locator('.sr3w-band-w')).toHaveText('Past the limits: heat'); // 42 over the default 38
    await expect(band.locator('.sr3w-band-cx')).toBeVisible(); // an admin can call it off from there
    await expect(sec(page).locator('.sr2-facts .sr3w-wx.sr3w-warn')).toBeVisible();
    expect(asked.some((u) => u.includes('latitude=21.5') && u.includes('longitude=39.2') && u.includes(`start_date=${TMR}`))).toBe(true);
    expect(asked.some((u) => u.includes('air-quality-api') && u.includes('hourly=dust'))).toBe(true);
    // kept on the device: a repaint does not ask again
    const n = asked.length;
    await page.evaluate(`_sr2Paint()`);
    await page.waitForTimeout(300);
    expect(asked.length).toBe(n);
    // the admins' limits from the server: 45 C lets 42 through
    await page.evaluate(`S._sr3wSet={wx:{temp:45,wind:30,rain:40,dust:150},skip:[]};_sr2Paint()`);
    await expect(band.locator('.sr3w-band-w')).toHaveCount(0);
  });

  test('n7 a phone: before 18:00 the evening before the forecast is only the header chip, and the page fits', async ({ page }) => {
    await boot(page, [sess(IN3)], rows(IN3), { w: 390, pre: () => weather(page, IN3, [28, 28, 30, 31, 32, 33, 33, 35], [5, 5, 5, 5, 5, 5, 5, 5]) });
    await open(page);
    await expect(sec(page).locator('.sr2-facts .sr3w-wx')).toBeVisible();
    await expect(sec(page).locator('.sr3w-band')).toHaveCount(0);
    expect(await page.evaluate(`document.documentElement.scrollWidth<=window.innerWidth+1`)).toBe(true);
  });
  test('n7 no forecast, no error', async ({ page }) => {
    await boot(page, [sess(TMR)], rows(TMR), { at: `${TODAY}T20:00:00+03:00`, pre: () => page.route(/open-meteo\.com/, (r) => r.abort()) });
    await open(page);
    await page.waitForTimeout(500);
    await expect(sec(page).locator('.sr3w-band,.sr3w-wx')).toHaveCount(0);
    await expect(page.locator('.toast-error,.toast.error')).toHaveCount(0);
  });

  test('n9 the route: admins edit it in one dialog; the header, the briefing and the rider\'s ticket show it', async ({ page }) => {
    const ride = sess(IN3, { hide_queue: false, route_url: 'https://maps.app.goo.gl/route42', route_km: 42.5, route_note: 'Corniche north loop', route_note_ar: 'حلقة الكورنيش الشمالية' });
    await boot(page, [ride], rows(IN3), { fx: { 'rpc:staff_sat_route_save': { ok: true } } });
    const sent = rpcs(page);
    await open(page);
    const rt = sec(page).locator('.sr2-facts a.sr3w-rt');
    await expect(rt).toHaveAttribute('href', 'https://maps.app.goo.gl/route42');
    await expect(rt).toContainText('42.5 km');
    await expect(sec(page).locator('.sr2-facts .sr3w-rt-n')).toHaveText('Corniche north loop');
    await expect(sec(page).locator('.sr2-card-brief .sr3w-rt-line')).toContainText('Corniche north loop');
    // the dialog: a link that is not https is refused on the page
    await page.evaluate(`_sr3wRtOpen()`);
    const m = page.locator('.sr3w-pop');
    await expect(m).toBeVisible();
    await m.locator('#sr3w-rt-url').fill('http://example.test/x');
    await m.locator('.sr3w-rt-save').click();
    await expect(m.locator('#sr3w-rt-err')).toHaveText('The link must start with https://');
    await m.locator('#sr3w-rt-url').fill('https://example.test/route');
    await m.locator('#sr3w-rt-km').fill('38,5');
    await m.locator('#sr3w-rt-ll').fill('21.61, 39.10');
    await m.locator('.sr3w-rt-save').click();
    await expect.poll(() => sent.filter((x) => x.n === 'staff_sat_route_save').length).toBe(1);
    expect(sent.find((x) => x.n === 'staff_sat_route_save')!.body).toEqual({ p_id: IN3, p: { url: 'https://example.test/route', km: 38.5, note: 'Corniche north loop', note_ar: 'حلقة الكورنيش الشمالية', lat: 21.61, lng: 39.1 } });
    await expect(m).toHaveCount(0);
    // the rider's ticket: the route once the breakfast spot is told, the ride called off or moved
    const tk = await page.evaluate(`[_sr3wTkRoute(${JSON.stringify(ride)}),_sr3wTkRoute({...${JSON.stringify(ride)},reveal_at:'2999-01-01T00:00:00Z'}),_sr3wTk({...${JSON.stringify(ride)},cancelled_at:'2026-01-01T00:00:00Z'}),_sr3wTk({...${JSON.stringify(ride)},moved_from:'2020-01-04'}),_sr3wTk(${JSON.stringify(ride)}),_sr3wTkRoute({...${JSON.stringify(ride)},route_url:'javascript:alert(1)',route_km:null,route_note:null,route_note_ar:null})]`) as string[];
    expect(tk[0]).toContain('href="https://maps.app.goo.gl/route42"');
    expect(tk[0]).toContain('42.5 km');
    expect(tk[1]).toBe('');
    expect(tk[2]).toContain('Ride cancelled');
    expect(tk[3]).toContain('Ride moved to');
    expect(tk[4]).toBe('');
    expect(tk[5]).toBe('');
  });

  test('n8 cancel: the desk\'s own cancel, then the in-app notice and the prepared WhatsApp message', async ({ page }) => {
    const sessions = [sess(IN3)];
    const answer = { ok: true, id: IN3, cancelled: 3, rows: rows(IN3).map((r) => ({ id: r.id, was: 'waiting' })), total: 0, to_wallet: 0, wallet: [], by_hand: [], wallet_back: 0, online: 0, organiser: 0, codes: 0, extended: [], bikes: [], previous_status: 'open' };
    const queue = rows(IN3);
    await boot(page, sessions, queue, { fx: { 'rpc:staff_cancel_session': answer, 'rpc:staff_sat_notice': { ok: true, sent: 3 } } });
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_cancel_session')) { Object.assign(sessions[0], { status: 'closed', cancelled_at: new Date().toISOString() }); queue.forEach((q) => Object.assign(q, { status: 'cancelled', cancel_reason: 'session_cancelled' })); } });
    const sent = rpcs(page);
    await open(page);
    await page.evaluate(`_sr3wCxOpen()`);
    const m = page.locator('.sr3w-pop');
    await expect(m.locator('.sr3w-cx-k .sr2-opt')).toHaveCount(2);
    await expect(m).toContainText('3 bookings are cancelled with the ride');
    await m.locator('#sr3w-cx-why').fill('Dust storm');
    await m.locator('.sr3w-cx-go').click();
    await expect.poll(() => sent.filter((x) => x.n === 'staff_sat_notice').length).toBe(1);
    expect(sent.find((x) => x.n === 'staff_cancel_session')!.body).toMatchObject({ p_id: IN3, p_reason: 'Dust storm' });
    const nb = sent.find((x) => x.n === 'staff_sat_notice')!.body;
    expect(nb).toMatchObject({ p_id: IN3, p_kind: 'cancel', p_from: null });
    expect(String(nb.p_en)).toMatch(/^The Saturday ride on .+ is cancelled\. Dust storm$/);
    expect(String(nb.p_ar)).toContain('أُلغيت جولة السبت');
    const wa = page.locator('.sr3w-pop .sr3w-wa');
    await expect(wa.locator('.sr3w-wa-row')).toHaveCount(3);
    await expect(wa.locator('a').first()).toHaveAttribute('href', /^https:\/\/wa\.me\/9665\d+\?text=The%20Saturday%20ride/);
    await page.locator('.sr3w-pop .sr2-opt[lang="ar"]').click();
    await expect(wa.locator('a').first()).toHaveAttribute('href', new RegExp(encodeURIComponent('أُلغيت').slice(0, 9)));
  });

  test('n8 move: the calendar\'s move to the new date, bookings with it, then the notice with the old date', async ({ page }) => {
    const sessions = [sess(IN3)];
    const queue = rows(IN3);
    const to = ksa(new Date(NOW + 10 * 864e5));
    await boot(page, sessions, queue, { fx: { 'rpc:staff_move_session': { ok: true, id: to }, 'rpc:staff_sat_notice': { ok: true, sent: 3 } } });
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_move_session')) { Object.assign(sessions[0], { id: to, session_date: to }); queue.forEach((q) => Object.assign(q, { session_id: to, session_date: to })); } });
    const sent = rpcs(page);
    await open(page);
    await page.evaluate(`_sr3wCxOpen()`);
    const m = page.locator('.sr3w-pop');
    await m.locator('.sr3w-cx-k .sr2-opt').nth(1).click();
    await m.locator('.sr3w-cx-go').click();
    await expect(m.locator('#sr3w-cx-err')).toHaveText('Pick a new date from tomorrow on.');
    await m.locator('#sr3w-cx-d').fill(to);
    await m.locator('#sr3w-cx-d').dispatchEvent('change');
    await m.locator('.sr3w-cx-go').click();
    await expect.poll(() => sent.filter((x) => x.n === 'staff_sat_notice').length).toBe(1);
    expect(sent.find((x) => x.n === 'staff_move_session')!.body).toMatchObject({ p_from: IN3, p_to_id: to, p_date: to });
    expect(sent.find((x) => x.n === 'staff_sat_notice')!.body).toMatchObject({ p_id: to, p_kind: 'move', p_from: IN3 });
    await expect(page.locator('.sr3w-pop .sr3w-wa-row')).toHaveCount(3);
    expect(await page.evaluate(`_sr2S().sid`)).toBe(to);
  });

  // Full review 2026-12-22 (app46-1, app46-3): the date already holds a Saturday ride, so the server gives the moved one
  // "-2"; the notice went to the first Saturday ride found on the date, and a notice that failed was not said.
  test('n8 move onto a date with a Saturday ride: said first, the notice goes to the moved ride, and a failed notice is said and sent again', async ({ page }) => {
    const to = ksa(new Date(NOW + 10 * 864e5)), moved = to + '-2';
    const sessions = [sess(IN3), sess(to, { status: 'closed', draft: true })];
    const queue = rows(IN3);
    await boot(page, sessions, queue, { fx: { 'rpc:staff_move_session': { ok: true, id: moved }, 'rpc:staff_sat_notice': { ok: true, sent: 3 } } });
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_move_session')) { Object.assign(sessions[0], { id: moved, session_date: to }); queue.forEach((q) => Object.assign(q, { session_id: moved, session_date: to })); } });
    let fail = true;
    await page.route('**/rest/v1/rpc/staff_sat_notice', (r) => (fail ? r.fulfill({ status: 500, json: { code: 'XX000', message: 'boom' } }) : r.fallback()));
    const sent = rpcs(page);
    await open(page);
    await page.evaluate(`_sr2S().sid=${JSON.stringify(IN3)};_sr2Paint();_sr3wCxOpen()`);
    const m = page.locator('.sr3w-pop');
    await m.locator('.sr3w-cx-k .sr2-opt').nth(1).click();
    await m.locator('#sr3w-cx-d').fill(to);
    await m.locator('#sr3w-cx-d').dispatchEvent('change');
    await m.locator('.sr3w-cx-go').click();
    await expect(m.locator('#sr3w-cx-err')).toContainText('is the same kind on that date');
    await expect(m.locator('.sr3w-cx-go')).toHaveText('Go ahead anyway');
    expect(sent.filter((x) => x.n === 'staff_move_session')).toHaveLength(0);
    await m.locator('.sr3w-cx-go').click();
    await expect.poll(() => sent.filter((x) => x.n === 'staff_sat_notice').length).toBe(1);
    expect(sent.find((x) => x.n === 'staff_sat_notice')!.body).toMatchObject({ p_id: moved, p_kind: 'move', p_from: IN3 });
    expect(await page.evaluate(`_sr2S().sid`)).toBe(moved);
    // the notice was refused: the sheet says so and sends it again
    const nt = page.locator('.sr3w-pop .sr3w-nt');
    await expect(nt.locator('[role="alert"]')).toHaveText("The riders' note in Updates did not save.");
    await expect(page.locator('.sr3w-pop .sr3w-wa-row')).toHaveCount(3);
    fail = false;
    await nt.locator('.sr3w-nt-go').click();
    await expect(nt).toHaveCount(0);
    expect(sent.filter((x) => x.n === 'staff_sat_notice')).toHaveLength(2);
    expect(sent.filter((x) => x.n === 'staff_sat_notice')[1].body).toMatchObject({ p_id: moved, p_kind: 'move', p_from: IN3 });
  });

  test('n24 no Saturday ride ahead: next Saturday is made as a draft, marked Draft, opened by hand; the settings save', async ({ page }) => {
    const sessions: Row[] = [sess(WEEK_AGO, { status: 'closed' })];
    const nx = ksa(new Date(NOW + 5 * 864e5));
    await boot(page, sessions, rows(WEEK_AGO), { fx: { 'rpc:staff_sat_next_draft': { ok: true, created: true, id: nx, date: nx },
      'rpc:staff_sat_settings': { wx: { temp: 38, wind: 30, rain: 40, dust: 150 }, skip: [] }, 'rpc:staff_sat_settings_save': { wx: { temp: 40, wind: 30, rain: 40, dust: 150 }, skip: ['2099-10-24'] } } });
    page.on('request', (r) => { if (r.url().includes('/rpc/staff_sat_next_draft') && !sessions.some((s) => s.id === nx)) sessions.push(sess(nx, { status: 'closed', draft: true, opens_at: null })); });
    const sent = rpcs(page);
    const writes: { u: string; b: Row }[] = [];
    page.on('request', (r) => { if (r.method() === 'PATCH' && /rest\/v1\/sessions/.test(r.url())) writes.push({ u: decodeURIComponent(r.url()), b: r.postDataJSON() }); });
    await open(page);
    await expect.poll(() => sent.filter((x) => x.n === 'staff_sat_next_draft').length).toBe(1);
    await expect(sec(page).locator('#sr2-ride option', { hasText: 'Draft' })).toHaveCount(1);
    await page.evaluate(`_sr2SetRide('${nx}')`);
    const ob = sec(page).locator('.sr3w-open');
    await expect(ob).toHaveText('Open for requests');
    await expect(sec(page).locator('.sr3w-draft')).toHaveText('Draft');
    // the backstop asks once, not on every paint
    await page.evaluate(`_sr2Paint();_sr2Paint()`);
    await page.waitForTimeout(200);
    expect(sent.filter((x) => x.n === 'staff_sat_next_draft').length).toBe(1);
    await ob.click();
    await expect.poll(() => writes.some((w) => w.u.includes(`id=eq.${nx}`) && w.b.status === 'open')).toBe(true);
    // the settings: limits and a skip date (Saturdays only)
    await page.evaluate(`_sr3wSetOpen()`);
    const m = page.locator('.sr3w-pop');
    await m.locator('#sr3w-l-temp').fill('40');
    await m.locator('#sr3w-sk-add').fill('2099-10-23');
    await m.locator('#sr3w-sk-add').dispatchEvent('change');
    await m.locator('.sr3w-sk-go').click();
    await expect(m.locator('.sr2-pop-err')).toHaveText('Pick a Saturday.');
    await m.locator('#sr3w-sk-add').fill('2099-10-24');
    await m.locator('#sr3w-sk-add').dispatchEvent('change');
    await m.locator('.sr3w-sk-go').click();
    await expect(m.locator('.sr3w-sk li')).toHaveCount(1);
    await m.locator('.sr3w-set-save').click();
    await expect.poll(() => sent.filter((x) => x.n === 'staff_sat_settings_save').length).toBe(1);
    expect(sent.find((x) => x.n === 'staff_sat_settings_save')!.body).toEqual({ p: { wx: { temp: 40, wind: 30, rain: 40, dust: 150 }, skip: ['2099-10-24'] } });
  });

  test('a database without the functions: no tools that need them, no error', async ({ page }) => {
    await boot(page, [sess(WEEK_AGO, { status: 'closed' })], rows(WEEK_AGO), { fx: {
      'rpc:staff_sat_next_draft': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.staff_sat_next_draft' } },
      'rpc:staff_sat_settings': { __rpcError: { status: 404, code: 'PGRST202', message: 'Could not find the function public.staff_sat_settings' } } } });
    await open(page);
    await page.waitForFunction(`S._sr3wNxOff===true&&S._sr3wSetOff===true`);
    await expect(page.locator('.toast-error,.toast.error')).toHaveCount(0);
    expect(await page.evaluate(`_sr3wTools(_sr2Sess())`)).not.toContain('sr3w-set');
  });
});

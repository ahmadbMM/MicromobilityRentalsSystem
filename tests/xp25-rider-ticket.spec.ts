import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';
import { freshModule } from './helpers/fresh-module';
import { appSrc } from './helpers/app-src';

// Card 51: every rider of a group booking has a link of their own to their ticket. The page behind it (/t/, no account, no
// app), its headers and addresses, and the two buttons on the booker's side. All data is made up.
const jsQR = createRequire(resolve(__dirname, 'x.js'))(resolve(__dirname, '../vendor/jsqr-1.4.0.min.js')) as (d: Uint8ClampedArray, w: number, h: number) => { data: string } | null;
const CODE = 'c0de'.repeat(12), KEY = '0123456789abcdef'.repeat(2), NIGHT = '2099-02-03', NOW = '2099-02-03T19:00:00+03:00';
const T = { ok: true, state: 'ticket', first: 'Salma', kind: 'jcc', date: NIGHT, time: '21:00 - 23:00', title: null, title_ar: null, over: Date.parse('2099-02-04T00:00:00+03:00'), held: false, place: null, place_ar: null, ll: null, url: null,
  loc: 'JCC', num: 8, wl: false, in: false, collect: '20:15', ref: 'MMC-8-q2abcd', id: 'q2abcdef', key: KEY };
type A = object | 'down';
const H = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

async function open(ctx: BrowserContext, page: Page, ans: { v: A }, o: { now?: string; lang?: string; path?: string } = {}) {
  const seen: { url: string; body: string; headers: Record<string, string> }[] = [];
  await ctx.route(/\/rest\/v1\/rpc\/ticket_open/, async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
    seen.push({ url: r.request().url(), body: r.request().postData() || '', headers: r.request().headers() });
    return ans.v === 'down' ? r.abort() : r.fulfill({ status: 200, headers: H, body: JSON.stringify(ans.v) });
  });
  await page.clock.setFixedTime(new Date(o.now || NOW));
  if (o.lang) await page.addInitScript((l) => localStorage.setItem('mm_tl', l), o.lang);
  await page.goto(o.path || '/t/#' + CODE);
  return seen;
}
/** What the desk's camera would read off the page. */
const scan = async (page: Page) => {
  await expect(page.locator('#cv')).toHaveAttribute('data-ok', '1');
  const p = await page.evaluate(() => { const c = document.getElementById('cv') as HTMLCanvasElement; const i = c.getContext('2d')!.getImageData(0, 0, c.width, c.height); let d = ''; for (let k = 0; k < i.data.length; k += 4) d += i.data[k] > 127 ? '1' : '0'; return { d, w: i.width, h: i.height }; }); // as text: a phone's canvas as an array of numbers took half a minute
  const d = new Uint8ClampedArray(p.d.length * 4).fill(255); for (let k = 0; k < p.d.length; k++) if (p.d[k] === '0') d.fill(0, k * 4, k * 4 + 3);
  return jsQR(d, p.w, p.h)?.data;
};

test.describe('the page', () => {
  test.use({ bypassCSP: false, timezoneId: 'Asia/Riyadh' }); // on another clock the hours say Riyadh time (web26-zone.spec.ts)

  test('the code tapped fills the screen and still scans; a tap and Escape put it away', async ({ context, page }) => {
    await open(context, page, { v: T });
    await scan(page);
    const qr = page.locator('#qr'), { width: w, height: h } = page.viewportSize()!;
    await qr.click();
    await expect(qr).toHaveAttribute('aria-expanded', 'true');
    const b = (await page.locator('#cv').boundingBox())!;
    expect(Math.round(b.width)).toBe(Math.min(w, h));
    expect(Math.round(b.height)).toBe(Math.min(w, h));
    expect(await scan(page)).toMatch(/^MMC-8-q2abcd\.[0-9a-z]+\.[0-9a-f]{8}$/);
    if (process.env.QR_SHOTS) await page.screenshot({ path: `${process.env.QR_SHOTS}/t-${test.info().project.name}.png` });
    await qr.click();
    await expect(qr).toHaveAttribute('aria-expanded', 'false');
    await qr.focus();
    await page.keyboard.press('Enter');
    await expect(qr).toHaveClass(/big/);
    await page.keyboard.press('Escape');
    await expect(qr).not.toHaveClass(/big/);
    expect(Math.round((await qr.boundingBox())!.width)).toBe(232);
  });

  test('one rider\'s ticket: name, ride, day, time, number, where, and nothing of the code outside one POST', async ({ context, page }) => {
    const urls: string[] = [], bad: string[] = [];
    page.on('request', (r) => urls.push(r.url())); page.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()); }); page.on('pageerror', (e) => bad.push(String(e)));
    const seen = await open(context, page, { v: T });
    const m = page.locator('main');
    await expect(m.locator('h1')).toHaveText('Salma');
    await expect(m.locator('.ride')).toHaveText('Open Sports Day');
    await expect(m.locator('.day')).toHaveText(/Tuesday.*3 February 2099/);
    await expect(m.locator('.hrs')).toHaveText('9 PM - 11 PM');
    await expect(m.locator('.num')).toHaveText('Booking number #8');
    await expect(m.locator('.at')).toContainText('Jeddah Corniche Circuit');
    await expect(m.locator('.col')).toHaveText('Collect bikes from 8:15 PM');
    await expect(m.locator('.at a')).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(m.locator('button')).toHaveCount(0); // no Edit, no Cancel
    expect(await page.title()).toBe('Your ticket · MicroMobility');
    expect(seen).toHaveLength(1); expect(JSON.parse(seen[0].body)).toEqual({ p_code: CODE });
    expect(seen[0].headers.referer).toBeUndefined();
    expect(urls.filter((u) => u.split('#')[0].includes(CODE))).toEqual([]);
    expect(bad).toEqual([]);
    expect(urls.some((u) => /\/(app|staff)\.js|supabase-js/.test(u))).toBe(false); // the app does not come down
  });

  test('a waitlisted rider has no number; a held point names no place and links nowhere; a pending rider has no code', async ({ context, page }) => {
    const ans: { v: A } = { v: { ...T, wl: true, num: null, ref: 'MMC-q2abcd', collect: '21:15' } };
    await open(context, page, ans);
    await expect(page.locator('main')).toContainText('On the waitlist');
    await expect(page.locator('.num')).toHaveCount(0);
    await expect(page.locator('.col')).toHaveText('Waitlisted riders collect bikes from 9:15 PM');
    ans.v = { ...T, state: 'wait', kind: 'workshop', title: 'Made-up Clinic', held: true, loc: null, num: undefined, key: undefined, ref: undefined };
    await page.reload();
    await expect(page.locator('.ride')).toHaveText('Made-up Clinic');
    await expect(page.locator('main')).toContainText('Reserved. Waiting for confirmation.');
    await expect(page.locator('.at')).toHaveText('Meeting point');
    await expect(page.locator('main a, canvas')).toHaveCount(0);
  });

  test('a gathering ride names its two times; a meeting point opens by its pin; a link that is not https is dropped', async ({ context, page }) => {
    const ans: { v: A } = { v: { ...T, kind: 'snd96', loc: null, time: '17:00 - 17:30', place: 'North gate', ll: '21.5,39.1', collect: null } };
    await open(context, page, ans);
    await expect(page.locator('.hrs')).toHaveText('Gathering 5 PM · Start 5:30 PM');
    await expect(page.locator('.at a')).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=21.5%2C39.1');
    ans.v = { ...T, kind: 'snd96', loc: null, place: '<img src=x onerror=alert(1)>', url: 'javascript:alert(1)', collect: null };
    await page.reload();
    await expect(page.locator('.at p')).toHaveText('<img src=x onerror=alert(1)>');
    await expect(page.locator('.at a')).toHaveCount(0);
  });

  test('called off, withdrawn, too many tries, not a code at all', async ({ context, page }) => {
    const ans: { v: A } = { v: { ...T, state: 'off' } };
    const seen = await open(context, page, ans);
    await expect(page.locator('.st')).toHaveText('Called off'); await expect(page.locator('canvas')).toHaveCount(0);
    ans.v = { ok: false, error: 'gone' }; await page.reload();
    await expect(page.locator('h1')).toHaveText('This link no longer works');
    await expect(page.locator('main')).not.toContainText('Salma');
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mm_t_')))).toEqual([]);
    ans.v = { ok: false, error: 'busy' }; await page.goto('about:blank'); await page.goto('/t/#' + 'ab12'.repeat(12));
    await expect(page.locator('h1')).toHaveText('Too many tries. Wait 10 minutes and try again.');
    const n = seen.length; await page.goto('about:blank'); await page.goto('/t/#nonsense');
    await expect(page.locator('h1')).toHaveText('This link no longer works'); expect(seen).toHaveLength(n);
  });

  test('after the ride: Create your account, the first name goes over and nothing else', async ({ context, page }) => {
    await open(context, page, { v: { ok: true, state: 'after', first: 'Salma' } });
    await expect(page.locator('canvas, .at')).toHaveCount(0);
    await expect(page.locator('#mk')).toHaveText('Create your account'); await expect(page.locator('#mk')).toHaveAttribute('href', '/signup');
    await page.route('**/signup', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>x</title>' }));
    await page.locator('#mk').click(); await page.waitForURL('**/signup');
    expect(await page.evaluate(() => ({ ...sessionStorage }))).toEqual({ mm_tn: 'Salma' });
  });

  test('no signal: the copy is locked with the code, opens with the link, ends with the ride', async ({ context, page }) => {
    const ans: { v: A } = { v: T };
    await open(context, page, ans); await scan(page);
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mm_t_')).length)).toBe(1);
    const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    for (const x of [CODE, KEY, 'Salma', 'q2abcd']) expect(kept).not.toContain(x);
    ans.v = 'down'; await page.reload();
    await expect(page.locator('h1')).toHaveText('Salma'); await expect(page.locator('.old')).toHaveText('No signal. Last updated 7 PM.');
    expect(await scan(page)).toMatch(/^MMC-8-q2abcd\./);
    await page.goto('about:blank'); await page.goto('/t/#' + 'ab12'.repeat(12)); // another link on this phone opens nothing of it
    await expect(page.locator('h1')).toHaveText('No connection. Check your internet and try again.');
    await page.clock.setFixedTime(new Date('2099-02-04T00:00:30+03:00'));
    await page.goto('about:blank'); await page.goto('/t/#' + CODE);
    await expect(page.locator('h1')).toHaveText('No connection. Check your internet and try again.');
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('mm_t_')))).toEqual([]);
  });

  test('every language, right to left where it is read so, whole at 320 px', async ({ context, page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(context, page, { v: T });
    const L = page.locator('#lang'); await expect(L.locator('option')).toHaveCount(16); await expect(page.locator('.card')).toBeVisible();
    for (const l of ['en', 'ar', 'fr', 'es', 'pt', 'ur', 'hi', 'tl', 'ne', 'bn', 'ms', 'de', 'id', 'ja', 'ru', 'zh']) {
      await L.selectOption(l);
      if (['de', 'id', 'ja', 'ru', 'zh'].includes(l)) await expect.poll(() => page.evaluate((x) => !!(window as unknown as { TW: Record<string, object> }).TW[x], l)).toBe(true); // a file of their own
      await expect(page.locator('html')).toHaveAttribute('dir', l === 'ar' || l === 'ur' ? 'rtl' : 'ltr');
      expect(await page.evaluate(() => document.documentElement.scrollWidth), l).toBe(320);
      await expect(page.locator('main')).not.toContainText(/undefined|\{0\}|NaN/);
    }
    await page.reload(); await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
  });
});

test('the page\'s words are the app\'s own', async ({ page }) => {
  await stubSupabase(page, {}); await page.goto('/'); await waitForSb(page);
  const W = {} as { TW: Record<string, Record<string, string>> }; new Function('window', readFileSync('t/words.js', 'utf8') + readFileSync('t/words-more.js', 'utf8'))(W);
  expect(Object.keys(W.TW)).toHaveLength(16);
  const own = new Set(['ttl', 'gone', 'goneSub', 'busy', 'old', 'over', 'mkAcc']), app = await page.evaluate(`({en:{...LANG.en}})`) as Record<string, Record<string, string>>;
  const src = appSrc(), str = (v: string) => `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const keys = Object.keys(W.TW.en).sort();
  for (const l of Object.keys(W.TW)) {
    expect(Object.keys(W.TW[l]).sort(), l).toEqual(keys);
    const pack = l === 'en' || l === 'ar' ? null : JSON.parse(readFileSync(`i18n/${l}.json`, 'utf8')) as Record<string, string>;
    for (const k of keys.filter((x) => !own.has(x))) {
      if (pack) expect(W.TW[l][k], `${l}.${k}`).toBe(pack[k]);
      else expect(src.includes(`${k}:${str(W.TW[l][k])}`) || src.includes(`${k}:${JSON.stringify(W.TW[l][k])}`), `${l}.${k}`).toBe(true);
    }
  }
  expect(app.en.newsOff).toBe(W.TW.en.newsOff);
});

test('the desk reads the page\'s code as the booker\'s own ticket', async ({ context, page }) => {
  await open(context, page, { v: T });
  const got = await scan(page);
  const app = await context.newPage(); await app.clock.setFixedTime(new Date(NOW)); await stubSupabase(app, {}); await unlockStaff(app); await app.goto('/'); await waitForSb(app); await app.waitForFunction('typeof _tcdCheck==="function"');
  const r = await app.evaluate(`[_tcdCode('MMC-8-q2abcd',{id:'q2abcdef',tkKey:'${KEY}'}),_tcdCheck(_tcdSplit(${JSON.stringify(got)}),{id:'q2abcdef',tkKey:'${KEY}'}),_tcdCheck(_tcdSplit(${JSON.stringify(got)}),{id:'q2abcdef',tkKey:'${'f'.repeat(32)}'})]`);
  expect(r).toEqual([got, 'ok', 'bad']); // the same words to the letter; once withdrawn (a new secret), refused
});

test('the desk: the friend\'s ticket, then the booker\'s: each rider in once', async ({ page }) => {
  const today = '2099-02-03', q = PARTY.slice(0, 2).map((r) => ({ ...r, paid: true, phone: '', group_id: null })) as Record<string, unknown>[], ins: string[] = [];
  await page.clock.setFixedTime(new Date(NOW));
  await stubSupabase(page, { sessions: [sess()], bikes: [], queue_entries: q } as never); await unlockStaff(page);
  await page.route(/\/rest\/v1\/rpc\/staff_checkin/, (r) => { const id = String(r.request().postDataJSON().p_booking_id), was = q.find((x) => x.id === id)!, noop = was.status === 'active'; ins.push(id); was.status = 'active'; was.checked_in_at = NOW; return r.fulfill({ status: 200, headers: H, body: JSON.stringify({ ok: true, noop }) }); });
  await page.goto('/'); await waitForSb(page);
  await page.evaluate(`S.staffTab='queue';S.sfSession='${today}';renderStaffQueue();openScanModal();_scanExpress=true`);
  await expect(page.locator('#scan-msg')).toContainText(/camera/i, { timeout: 15000 });
  const code = (id: string, ref: string) => page.evaluate(`_tcdCode('${ref}',{id:'${id}',tkKey:'${KEY}'})`) as Promise<string>;
  const read = async (id: string, ref: string) => page.evaluate((c) => { (window as unknown as { _onScanPayload: (x: string) => void })._onScanPayload(c); }, await code(id, ref));
  await read('q2abcdef', 'MMC-8-q2abcd');
  await expect.poll(() => ins.slice().sort()).toEqual(['q1aaaaaa', 'q2abcdef']);
  await expect.poll(() => page.evaluate(`getQueue().filter(e=>e.status==='active').length`)).toBe(2);
  await read('q1aaaaaa', 'MMC-7-q1aaaa'); await read('q2abcdef', 'MMC-8-q2abcd');
  await expect.poll(() => page.evaluate('_exBusy')).toBeNull();
  expect(ins).toHaveLength(2); expect(await page.evaluate('S._ciId||null')).toBeNull();
});

test.describe('the address', () => {
  type Fn = (c: object) => Promise<Response>;
  const ask = async (url: string, res = () => new Response('page', { headers: { 'content-security-policy': "default-src 'self'; connect-src 'self' https://abcdefghij.supabase.co", 'referrer-policy': 'strict-origin-when-cross-origin', 'reporting-endpoints': 'csp="/api/csp-report"' } }), env = {}) => {
    const on = (await freshModule('functions/_middleware.js')).onRequest as Fn;
    return on({ request: new Request(url, { headers: { 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' } }), env, next: async () => res() });
  };
  test('never kept, indexed, framed, or named to another site; no analytics and no reports', async () => {
    const r = await ask('https://experiences.micromobility.sa/t/');
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store'); expect(r.headers.get('referrer-policy')).toBe('no-referrer');
    expect(r.headers.get('x-robots-tag')).toContain('noindex'); expect(r.headers.get('reporting-endpoints')).toBeNull();
    const csp = r.headers.get('content-security-policy')!;
    expect(csp).toContain("default-src 'none'"); expect(csp).toContain("connect-src 'self' https://abcdefghij.supabase.co;"); expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/unsafe|insights|report|https:;/);
    expect((await ask('https://experiences.micromobility.sa/t/sw.js')).headers.get('cache-control')).toBe('no-store');
  });
  test('a former address and the staff one send the browser on with a bare redirect, never the hand-over page', async () => {
    for (const h of ['micromobilityrentals.pages.dev', 'staff.micromobility.sa']) {
      const r = await ask(`https://${h}/t/`); expect(r.status, h).toBe(302);
      expect(r.headers.get('location')).toBe('https://experiences.micromobility.sa/t/'); expect(await r.text()).toBe('');
    }
    expect((await ask('https://experiences.micromobility.sa/t')).headers.get('location')).toBe('/t/');
    const held = await ask('https://experiences.micromobility.sa/t/', undefined, { MM_HOLD: 'on' }); expect(held.status).toBe(503);
  });
  test('the page as it is served says nothing of a rider or a booking to a chat\'s preview', async ({ request }) => {
    const r = await request.get('/t/', { headers: { 'user-agent': 'WhatsApp/2.23' } }), h = await r.text();
    expect(r.headers()['cache-control']).toBe('no-store'); expect(r.headers()['x-robots-tag']).toContain('noindex');
    expect(h).toContain('<title>MicroMobility</title>'); expect(h).not.toMatch(/og:(description|image)|name="description"/);
    const { routesJson } = await import('../scripts/assemble-dist.mjs' as string) as { routesJson: () => { exclude: string[] } };
    expect(routesJson().exclude.filter((x) => /^\/t(\/|$)/.test(x))).toEqual([]); // the middleware runs on it
  });
});

test('a weak signal or a server\'s error opens the kept page, not a white one', async () => {
  const run = async (net: () => Promise<Response>, kept: string | null) => {
    const on: Record<string, (e: object) => void> = {}, cache = { match: async () => (kept === null ? undefined : new Response(kept)), put: async () => {}, keys: async () => [], delete: async () => true };
    new Function('self', 'caches', 'fetch', 'setTimeout', readFileSync('t/sw.js', 'utf8'))({ addEventListener: (k: string, f: (e: object) => void) => { on[k] = f; }, location: { origin: 'https://x.test' } }, { open: async () => cache }, net, (f: () => void) => setTimeout(f, 20));
    let out: Promise<Response> | undefined;
    on.fetch({ request: { method: 'GET', mode: 'navigate', url: 'https://x.test/t/' }, waitUntil: () => {}, respondWith: (r: Promise<Response>) => { out = r; } });
    return Promise.race([out!.then((r) => r.text(), () => 'failed'), new Promise((r) => setTimeout(() => r('waiting'), 300))]);
  };
  const slow = () => new Promise<Response>(() => {}), bad = async () => new Response('error page', { status: 522 }), good = async () => new Response('new'), none = async () => { throw new TypeError('no'); };
  expect(await run(good, 'kept')).toBe('new');
  expect(await run(slow, 'kept')).toBe('kept'); expect(await run(bad, 'kept')).toBe('kept'); expect(await run(none, 'kept')).toBe('kept');
  expect(await run(slow, null)).toBe('waiting'); expect(await run(bad, null)).toBe('error page'); // a first visit has nothing kept
});

test.describe('the workers', () => {
  test.use({ serviceWorkers: 'allow' });
  test('one visit, then no signal at all: the page opens; its cache holds its own files only; the app\'s worker leaves both alone', async ({ context, page }) => {
    const ans: { v: A } = { v: T };
    const app = await context.newPage(); await stubSupabase(app, {}); await app.goto('/'); await app.evaluate('navigator.serviceWorker.ready.then(()=>0)'); await app.close(); // the app's worker first
    await open(context, page, ans); await scan(page);
    const names = () => page.evaluate(async () => { const out: string[] = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) out.push(n.slice(0, 5) + ' ' + new URL(r.url).pathname + new URL(r.url).hash); return out; });
    await expect.poll(async () => (await names()).filter((x) => x === 'mm-t- /t/').length, { timeout: 20000 }).toBe(1);
    const all = await names();
    expect(all.filter((x) => x.startsWith('mm-t-') && !/ \/(t\/|vendor\/qrcode|fonts\/(SpaceGrotesk|IBMPlexArabic)|logo\.webp|favicon\.png)/.test(x))).toEqual([]);
    expect(all.filter((x) => x.startsWith('mmcq-') && / \/t(\/|$)/.test(x))).toEqual([]);
    expect(all.join()).not.toContain(CODE);
    ans.v = 'down'; await context.setOffline(true);
    await page.goto('about:blank'); await page.goto('/t/#' + CODE);
    await expect(page.locator('h1')).toHaveText('Salma'); expect(await scan(page)).toMatch(/^MMC-8-q2abcd\./);
    await context.setOffline(false);
  });
});

// ── the booker's side ──
const sess = (o: object = {}) => ({ id: NIGHT, day: 'Tuesday', session_date: NIGHT, capacity: 20, status: 'open', created_at: 1, location: 'JCC', bike_slots: JSON.stringify({ _time: '21:00 - 23:00', _total: 20 }), ...o });
const bk = (id: string, name: string, num: number, o: object = {}) => ({ id, session_id: NIGHT, session_date: NIGHT, session_day: 'Tuesday', name, customer_id: 'c1', queue_num: num, status: 'waiting', paid: false, price: 75, height: 176, size: 'M',
  type_preference: 'Hybrid', registered_at: '2099-01-01T10:00:00Z', ticket_key: KEY, ...o });
const PARTY = [bk('q1aaaaaa', 'Omar Rider', 7), bk('q2abcdef', 'Salma Rider', 8, { type_preference: 'Road' }), bk('q3cccccc', 'Third Rider', 9)];
const FIX = (o: { s?: object; rows?: unknown[] } = {}) => { const s = sess(o.s); return { sessions: [s], 'rpc:list_sessions': [s], bikes: [], customers: [], queue_entries: o.rows || PARTY, 'rpc:my_bookings': o.rows || PARTY, site_content: [] } as never; };
async function booker(page: Page, o: { s?: object; rows?: unknown[]; share?: boolean; lang?: string } = {}) {
  await page.clock.setFixedTime(new Date('2099-02-01T12:00:00+03:00'));
  await stubSupabase(page, FIX(o)); await loginCustomer(page, { id: 'c1', name: 'Omar Rider' });
  await page.addInitScript((on) => {
    const w = window as unknown as { __sh: unknown[] }; w.__sh = [];
    Object.defineProperty(navigator, 'share', { configurable: true, value: on ? async (d: unknown) => { w.__sh.push(d); } : undefined });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x: string) => { w.__sh.push(x); } } });
  }, o.share !== false);
  await page.goto('/'); await waitForSb(page); await page.evaluate(`setLang('${o.lang || 'en'}');setCustTab('myrides')`);
  await expect(page.locator('#tab-myrides .ticket-card').first()).toBeVisible();
}
const rpc = async (page: Page, fn: string, ans: (b: Record<string, unknown>) => { status?: number; body: unknown }) => {
  const calls: Record<string, unknown>[] = [];
  await page.route(new RegExp(`/rest/v1/rpc/${fn}(\\?|$)`), (r) => { const b = r.request().postDataJSON(); calls.push(b); const a = ans(b); return r.fulfill({ status: a.status || 200, headers: H, body: JSON.stringify(a.body) }); });
  return calls;
};
const sent = (page: Page) => page.evaluate('window.__sh') as Promise<{ text: string; url?: string }[]>;

test('Send ticket is on every rider but the booker, and shares that rider\'s link without a name', async ({ page }) => {
  await booker(page); const calls = await rpc(page, 'customer_ticket_link', () => ({ body: { ok: true, code: CODE } }));
  const rows = page.locator('#tab-myrides .cu-tr-row');
  await expect(rows).toHaveCount(3); await expect(rows.nth(0).locator('.mt-send')).toHaveCount(0);
  await rows.nth(1).locator('.mt-send').click();
  await expect(page.locator('.mt-pop .mt-for')).toHaveText('Salma Rider');
  await page.locator('#mt-go').click();
  await expect.poll(async () => (await sent(page)).length).toBe(1);
  const s = (await sent(page))[0]; expect(s.url).toMatch(new RegExp(`/t/#${CODE}$`));
  expect(s.text).toContain('Your ticket\nOpen Sports Day'); expect(s.text).not.toMatch(/Salma|Omar|75|SAR/);
  expect(calls).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_entry_id: 'q2abcdef', p_new: false }]);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain(CODE); // in memory alone
  await page.locator('.mt-pop .ev-info-x').click(); await rows.nth(1).locator('.mt-send').click();
  await expect(page.locator('#mt-go')).toBeEnabled(); expect(calls.map((c) => c.p_new)).toEqual([false, false]); // asked again, never a new one unasked
});

test('a link made on this page is sent again only while it is the one that opens', async ({ page }) => {
  await booker(page); let a: object = { ok: true, code: CODE, mark: 'aaaaaaaaaaaa' }; await rpc(page, 'customer_ticket_link', () => ({ body: a }));
  const b = page.locator('.mt-send').first(), x = page.locator('.mt-pop .ev-info-x'), go = page.locator('#mt-go');
  await b.click(); await expect(go).toBeEnabled(); await x.click();
  a = { ok: true, open: true, mark: 'aaaaaaaaaaaa' }; await b.click(); await expect(go).toBeEnabled(); await go.click();
  await expect.poll(async () => (await sent(page))[0]?.url).toMatch(new RegExp(`#${CODE}$`)); await x.click();
  a = { ok: true, open: true, mark: 'bbbbbbbbbbbb' }; await b.click(); // another phone of the booker made a new one
  await expect(page.locator('.mt-say')).toHaveText('A link was sent before. A new one stops it.'); await expect(go).toHaveCount(0); await x.click();
  a = { ok: true, code: 'ab12'.repeat(12), mark: 'cccccccccccc' }; await b.click(); await expect(go).toBeEnabled(); await go.click(); // moved or renamed: the server made a new one
  await expect.poll(async () => (await sent(page))[1]?.url).toMatch(/#(ab12){12}$/);
});

test('a browser that refuses to share copies; one that refuses both says so', async ({ page }) => {
  await booker(page); await rpc(page, 'customer_ticket_link', () => ({ body: { ok: true, code: CODE } }));
  await page.evaluate(() => { Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw new DOMException('no', 'NotAllowedError'); } }); });
  await page.locator('.mt-send').first().click(); const go = page.locator('#mt-go'); await go.click();
  await expect(go).toHaveText('Copied'); expect(String((await sent(page))[0])).toContain('/t/#' + CODE);
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('no'); } } }); });
  await go.click(); await expect(page.locator('.toast.error')).toHaveCount(1); await expect(page.locator('.toast')).not.toContainText(CODE);
  await page.evaluate(() => { document.querySelectorAll('.toast').forEach((x) => x.remove()); Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw new DOMException('closed', 'AbortError'); } }); });
  await go.click(); await page.waitForTimeout(200); await expect(page.locator('.toast.error')).toHaveCount(0); // the person closed the menu: nothing to say
});

test('a place cancelled and booked again is still the booker\'s own; signed out, no link is left on the page', async ({ page }) => {
  await booker(page);
  expect(await page.evaluate(`(()=>{const q=S.queue;S.queue=[{...q[0],id:'q0zzzzzz',status:'cancelled'},q[0]];const r=getQueue().map(e=>_rktBtn(e,S.sessions[0])?1:0).join('');S.queue=q;return r})()`)).toBe('00');
  await rpc(page, 'customer_ticket_link', () => ({ body: { ok: true, code: CODE, mark: 'aaaaaaaaaaaa' } }));
  await page.locator('.mt-send').first().click(); await expect(page.locator('#mt-go')).toBeEnabled();
  await page.evaluate('doLogout(true)');
  await expect(page.locator('.mt-pop')).toHaveCount(0); expect(await page.evaluate('S._rkt')).toBeNull();
});

test('a link sent before: a new one or withdrawn, and this phone reads the changed secret', async ({ page }) => {
  await booker(page); const calls = await rpc(page, 'customer_ticket_link', (b) => ({ body: b.p_new ? { ok: true, code: CODE } : { ok: true, open: true } }));
  const ends = await rpc(page, 'customer_ticket_link_end', () => ({ body: { ok: true } }));
  await page.locator('.mt-send').first().click();
  await expect(page.locator('.mt-say')).toHaveText('A link was sent before. A new one stops it.');
  await page.locator('#mt-new').click(); await expect(page.locator('#mt-go')).toBeVisible(); expect(calls.map((c) => c.p_new)).toEqual([false, true]);
  const rows = PARTY.map((x) => (x.id === 'q2abcdef' ? { ...x, ticket_key: 'e'.repeat(32) } : x));
  await page.route(/\/rest\/v1\/rpc\/my_bookings/, (r) => r.fulfill({ status: 200, headers: H, body: JSON.stringify(rows) }));
  await page.locator('#mt-end').click(); await expect(page.locator('.mt-say')).toHaveText('The link no longer works');
  expect(ends).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_entry_id: 'q2abcdef' }]);
  await expect.poll(() => page.evaluate(`_qGet('q2abcdef').tkKey`)).toBe('e'.repeat(32));
  expect(await page.evaluate(() => localStorage.getItem('cq_snapshot'))).toContain('e'.repeat(32)); // and the copy a reload with no signal opens
});

test('a refusal, no signal and a database without it are said, never a success', async ({ page }) => {
  await booker(page); let a: { status?: number; body: unknown } = { body: { ok: false, error: 'late' } }; await rpc(page, 'customer_ticket_link', () => a);
  const b = page.locator('.mt-send').first(), x = page.locator('.mt-pop .ev-info-x');
  await b.click(); await expect(page.locator('.mt-say')).toHaveText('This ticket cannot be sent any more'); await expect(page.locator('#mt-go')).toHaveCount(0); await x.click();
  a = { body: { ok: false, error: 'busy' } }; await b.click(); await expect(page.locator('.mt-say')).toHaveText('Too many links. Try again in an hour.'); await x.click();
  a = { status: 500, body: { message: 'boom' } }; await b.click(); await expect(page.locator('.mt-say')).toHaveText('Something went wrong on our side. Try again in a minute.'); await x.click();
  a = { status: 404, body: { code: 'PGRST202', message: 'Could not find the function public.customer_ticket_link' } };
  await b.click(); await expect(page.locator('.mt-say')).toHaveText('This ticket cannot be sent any more'); await x.click();
  await page.evaluate('renderMyRides()'); await expect(page.locator('.mt-send')).toHaveCount(0);
});

test('nothing to send on a members\' ride, a ride behind a tag, or a booking for one; an open event has it', async ({ page }) => {
  await booker(page);
  expect(await page.evaluate(`[{},{event_kind:'community',ride_kind:'petromin',open_to_all:false},{event_kind:'community',ride_kind:'workshop',open_to_all:true},{required_tag_id:'tag_x'},{event_kind:'community',ride_kind:'ktbus',open_to_all:true},{ride_kind:'snd96'}].map(o=>_rktOk({...S.sessions[0],...o}))`)).toEqual([true, false, true, false, false, true]);
  const btns = (js: string) => page.evaluate(`(()=>{${js};return getQueue().map(e=>_rktBtn(e,S.sessions[0])?1:0).join('')})()`);
  expect(await btns('')).toBe('011');
  expect(await btns(`S.queue[0].acctHolder=false;S.queue[2].acctHolder=true`)).toBe('110');
  expect(await btns(`S.queue[2].acctHolder=false;S.queue[0].status='cancelled'`)).toBe('011'); // the booker left the ride: the others keep theirs
  expect(await btns(`S.queue=S.queue.slice(1,2)`)).toBe('0');
});

test('the plan for the group: when, where, the bikes and the pay line, no names and no amounts', async ({ page }) => {
  await booker(page);
  await page.locator('#tab-myrides .ticket-card').first().getByRole('button', { name: /^More/ }).click();
  await page.locator('.tk-act-plan').click();
  await expect.poll(async () => (await sent(page)).length).toBe(1);
  const x = (await sent(page))[0].text;
  expect(x.split('\n')).toEqual([expect.stringMatching(/^Open Sports Day · Tuesday .* · 9 PM - 11 PM$/), 'Be there at 8:15 PM', 'Jeddah Corniche Circuit', 'https://www.google.com/maps/dir/?api=1&destination=21.624565%2C39.106812', '3 bikes: Hybrid 2 · Road 1', 'Pay at the booth']);
  // a point held back is not told; a free ride has no pay line
  const y = await page.evaluate(`(()=>{Object.assign(S.sessions[0],{event_kind:'community',ride_kind:'workshop',open_to_all:true,paid_ride:false,location:null,reveal_at:'2099-02-03T00:00:00Z'});return _rktPlanText('q1aaaaaa')})()`) as string;
  expect(y).not.toMatch(/maps|Pay at/);
});

test('Create account takes the first name from the ticket page once', async ({ page }) => {
  await stubSupabase(page, {}); await page.addInitScript(() => { if (!sessionStorage.getItem('was')) { sessionStorage.setItem('was', '1'); sessionStorage.setItem('mm_tn', 'Salma'); } });
  await page.goto('/signup'); await waitForSb(page);
  await expect(page.locator('#a-first')).toHaveValue('Salma');
  expect(await page.evaluate(() => sessionStorage.getItem('mm_tn'))).toBeNull();
});

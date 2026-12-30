import { test, expect, type Page } from '@playwright/test';
import { freshModule } from './helpers/fresh-module';
import { stubSupabase, waitForSb } from './helpers/supabase';
import { onIphone } from './helpers/iphone';

// A ride's link sent to a friend (2026-12-27): with nobody signed in it opens the same ride on the main website (mmGo in the
// page's head), a chat's preview is answered with that page's own card (functions/_middleware.js), and the trip by the old
// address says in one word what it brought back (_hopTell).

const APP = 'https://experiences.micromobility.sa', STAFF = 'https://staff.micromobility.sa', WEB = 'https://micromobility.sa', OLD = 'https://micromobilityrentals.pages.dev';
const RIDER = { id: 'c1', name: 'Spec Rider', email: 'spec@example.com', phone: '0500000001', session_token: 'tok-spec' };
type Fn = (ctx: { request: Request; env?: Record<string, string>; next?: () => Response }) => Promise<Response>;
const HERE: [string, string][] = [['jcc', '2027-01-03'], ['community', '2027-01-02'], ['community', '2027-01-02-yg'], ['community', '2027-01-02-df'], ['community', '2027-01-02-kt'], ['event', '2027-01-02-ev'], ['runher', '2027-01-02-rh-2'], ['workshop', '2027-01-02-tw'], ['snd96', '2027-09-23-nd']];
// Hidden behind a tag or membership, booked in the app alone, or no ride at all.
const STAY: [string, string][] = [['community', '2027-01-02-fr'], ['community', '2027-01-02-ty'], ['community', '2027-01-02-rm'], ['community', '2027-01-02-fh'], ['community', '2027-01-02-tp'], ['community', '2027-01-02-wc'], ['community', '2027-01-02-kb'], ['community', '2027-01-02-t1'], ['petromin', '2027-01-06-pw'], ['community', '2027-01-06-pw'], ['blood', '2027-01-02-bd'], ['vlap', '2027-01-02-vl'], ['arena', '2027-01-02-ah'], ['testride', '2027-01-02-tr'], ['jcc', ''], ['jcc', '2027-01-03"><x'], ['', '2027-01-03'], ['runher', '2027-01-02']];

async function serve(page: Page, baseURL: string) {
  await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [], 'rpc:customer_token_ok': true });
  // the staff's address too: ?staff goes on to it, and it must not be the live one
  await page.route((u) => u.origin === APP || u.origin === STAFF, async (route) => { const u = new URL(route.request().url()); await route.fulfill({ response: await route.fetch({ url: baseURL + u.pathname + u.search }) }); });
  const seen: string[] = [];
  await page.route(`${WEB}/**`, (r) => { if (r.request().isNavigationRequest()) seen.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'text/html', body: '<title>website</title><p>ride</p>' }); });
  return seen;
}

test.describe('@build chat previews', () => {
  const at = async (path: string, ua: string) => {
    const on = (await freshModule('functions/_middleware.js')).onRequest as Fn;
    const r = await on({ request: new Request(APP + path, { headers: { 'user-agent': ua } }), next: () => new Response('app') });
    return [r.status, r.headers.get('location')];
  };
  const WA = 'WhatsApp/2.24.1.78 A';
  test('a preview of a ride everyone sees gets that ride\'s page, in the link\'s language', async () => {
    for (const ua of [WA, 'facebookexternalhit/1.1', 'Twitterbot/1.0', 'TelegramBot (like TwitterBot)', 'LinkedInBot/1.0', 'Slackbot-LinkExpanding 1.0', 'Mozilla/5.0 (compatible; Discordbot/2.0)', 'Pinterestbot/1.0'])
      expect(await at('/reserve?ev=community&session=2027-01-02&lang=ar', ua), ua).toEqual([302, `${WEB}/experiences?ev=community&session=2027-01-02&lang=ar`]);
    for (const [ev, id] of HERE) expect(await at(`/reserve?ev=${ev}&session=${id}`, WA), id).toEqual([302, `${WEB}/experiences?ev=${ev}&session=${id}`]);
  });
  test('hidden and members\' kinds, the front page, search engines and people keep the app', async () => {
    for (const [ev, id] of STAY) expect(await at(`/reserve?ev=${encodeURIComponent(ev)}&session=${encodeURIComponent(id)}`, WA), ev + id).toEqual([200, null]);
    expect(await at('/', WA)).toEqual([200, null]);
    for (const ua of ['Mozilla/5.0 (compatible; Googlebot/2.1)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Snapchat/13.1', 'Mozilla/5.0 (iPhone) AppleWebKit/605 [Pinterest/iOS]'])
      expect(await at('/reserve?ev=jcc&session=2027-01-03', ua), ua).toEqual([200, null]);
  });
});

test.describe('@customer a ride\'s link', () => {
  test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });

  test('nobody signed in: the same ride on the main website, in the same language, before the form shows', async ({ page, baseURL }) => {
    const seen = await serve(page, baseURL!);
    await page.goto(`${APP}/reserve?ev=community&session=2027-01-02&lang=ar`).catch(() => {});
    await page.waitForURL(`${WEB}/**`);
    expect(seen).toEqual([`${WEB}/experiences?ev=community&session=2027-01-02&lang=ar`]);
    // Sent back by a page that names no referrer: this tab stays here, so nobody goes round in circles.
    await page.goto(`${APP}/reserve?ev=community&session=2027-01-02&lang=ar`);
    await waitForSb(page);
    await expect(page.locator('#a-identifier')).toBeVisible({ timeout: 15000 });
    expect(seen.length).toBe(1);
  });

  test('the word of our own link goes on with it, and nothing else a link carries', async ({ page, baseURL }) => {
    const seen = await serve(page, baseURL!);
    await page.goto(`${APP}/reserve?ev=community&session=2027-01-02&from=poster1&utm_source=x`).catch(() => {});
    await page.waitForURL(`${WEB}/**`);
    expect(seen).toEqual([`${WEB}/experiences?ev=community&session=2027-01-02&from=poster1`]);
  });

  test('signed in, known to one of our servers, sent by the website, or carrying a question of its own: it opens here', async ({ page, context, baseURL }) => {
    test.slow(); // nine whole loads of the app, one of them the staff's
    const seen = await serve(page, baseURL!);
    const link = `${APP}/reserve?ev=jcc&session=2027-01-03`;
    await page.goto(link, { referer: `${WEB}/experiences` });
    await waitForSb(page);
    for (const q of ['&handoff=site', '&signin=abc', '&ref=RFAB12', '&staff', '&tab=bookings']) { await page.goto(link + q); await waitForSb(page); }
    await page.route(/\/api\/(account\/)?keep$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false,"error":"gone"}' }));
    await context.addCookies([{ name: 'mm_in', value: 'b', domain: '.micromobility.sa', path: '/', secure: true, sameSite: 'Lax' }]);
    await page.goto(link); await waitForSb(page);
    await context.clearCookies();
    await page.evaluate((r) => localStorage.setItem('cq_session', JSON.stringify(r)), RIDER);
    await page.goto(link); await waitForSb(page);
    expect(seen).toEqual([]);
  });

  test('no signal: the saved app opens, not the browser\'s error page', async ({ page, baseURL }) => {
    const seen = await serve(page, baseURL!);
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false }));
    await page.goto(`${APP}/reserve?ev=jcc&session=2027-01-03`);
    await waitForSb(page);
    expect(seen).toEqual([]);
  });

  test('the page and the middleware hold one list', async ({ page, baseURL }) => {
    await serve(page, baseURL!);
    await page.goto(APP + '/'); await waitForSb(page);
    const on = (await freshModule('functions/_middleware.js')).rideOnWeb as (a: string, b: string) => boolean;
    for (const [list, want] of [[HERE, true], [STAY, false]] as const)
      for (const [ev, id] of list) expect([await page.evaluate(([a, b]) => (window as unknown as { mmRide: (a: string, b: string) => boolean }).mmRide(a, b), [ev, id]), on(ev, id)], ev + id).toEqual([want, want]);
  });

  test('Share: a Saturday ride\'s link carries its date, a hidden kind\'s is the front page', async ({ page, baseURL }) => {
    await serve(page, baseURL!);
    await page.goto(APP + '/'); await waitForSb(page);
    const url = (id: string, kind: string) => page.evaluate(([i, k]) => {
      const w = window as unknown as { S: { sessions: unknown[] }; _tkShareUrl: (e: unknown) => string };
      S.sessions = [{ id: i, session_date: i.slice(0, 10), event_kind: 'community', ride_kind: k, status: 'open' }];
      return w._tkShareUrl({ sessionId: i });
    }, [id, kind]);
    expect(await url('2027-01-02', 'saturday')).toBe(`${APP}/reserve?ev=community&session=2027-01-02`);
    expect(await url('2027-01-02-fr', 'fri')).toBe(`${APP}/`);
    expect(await url('2027-01-06-pw', 'petromin')).toBe(`${APP}/`);
  });
});

test.describe('@customer the trip by the old address', () => {
  test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); });
  // the old address as the middleware answers it, with or without a sign-in left there
  async function old(page: Page, sess: boolean) {
    const on = (await freshModule('functions/_middleware.js')).onRequest as Fn, trips: string[] = [], words: unknown[] = [];
    await page.route(`${OLD}/**`, async (route) => {
      const u = route.request().url();
      if (u.includes('/api/')) return route.fulfill({ status: 200, contentType: 'text/html', body: '<p>old</p>' });
      trips.push(u);
      const r = await on({ request: new Request(u, { headers: { 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' } }) });
      return route.fulfill({ status: r.status, headers: Object.fromEntries(r.headers), body: await r.text() });
    });
    await page.route(/\/rpc\/reserve_funnel_add/, (r) => { words.push(...(JSON.parse(r.request().postData()!).p_events as { ev: string }[]).filter((e) => e.ev.startsWith('hop_'))); return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' }, body: '' }); });
    await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }); const now = Date.now.bind(Date), by = Date.UTC(2027, 0, 5) - now(); Date.now = () => now() + by; });
    if (sess) { await page.goto(`${OLD}/api/seed`); await page.evaluate((r) => localStorage.setItem('cq_session', JSON.stringify(r)), RIDER); }
    return { trips, words };
  }
  for (const [found, word] of [[true, 'hop_found'], [false, 'hop_empty']] as const) {
    test(`it says ${word}, once, and no more`, async ({ page, baseURL }, info) => {
      await serve(page, baseURL!);
      const o = await old(page, found);
      await page.goto(`${APP}/?lang=en`).catch(() => {});
      await expect.poll(() => o.words, { timeout: 15000 }).toEqual([expect.objectContaining({ ev: word, d: onIphone(info) ? 'ios' : 'other' })]);
      expect(o.trips.length).toBe(1);
      await page.reload(); await waitForSb(page);
      await page.waitForTimeout(500);
      expect([o.trips.length, o.words.length]).toEqual([1, 1]);
    });
  }
  test('no trip when a letter says who holds the sign-in, nor before a ride\'s own page', async ({ page, context, baseURL }) => {
    const seen = await serve(page, baseURL!);
    const o = await old(page, false);
    await page.route(/\/api\/(account\/)?keep$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":false,"error":"gone"}' }));
    await page.goto(`${APP}/reserve?ev=jcc&session=2027-01-03`).catch(() => {});
    await page.waitForURL(`${WEB}/**`);
    await context.addCookies([{ name: 'mm_in', value: 'w', domain: '.micromobility.sa', path: '/', secure: true, sameSite: 'Lax' }]);
    await page.goto(`${APP}/`); await waitForSb(page);
    expect([o.trips, seen.length]).toEqual([[], 1]);
  });
});

import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb } from './helpers/supabase';
import { appSrc } from './helpers/app-src';
import { toolTap } from './helpers/phone-tools';

// Every section and sub-view has its own address (owner, 2026-09-27): the staff sections are the
// rail's words (/bookings, /sales, /website/bikes...), a sub-view is a second segment, the customer
// pages are /reserve, /my-bookings and /account. The address follows the page, a deep link opens
// on that page, Back and Forward walk the addresses, and the old ?tab= / ?staff links still work.
// The test server (scripts/serve.mjs) answers these addresses with the app, as functions/_middleware.js
// does on Cloudflare, so a deep link and a reload behave here as they do there.

const sessions = [
  { id: '2099-05-05', day: 'Tuesday', session_date: '2099-05-05', capacity: 40, status: 'open', created_at: 1, bike_slots: '{"_time":"21:00 - 23:00"}' },
  { id: '2099-05-12', day: 'Tuesday', session_date: '2099-05-12', capacity: 40, status: 'open', created_at: 2, bike_slots: '{"_time":"21:00 - 23:00"}' },
];
const base = { sessions, queue_entries: [], bikes: [], catalog_categories: [], catalog_spec_fields: [], catalog_models: [], catalog_colors: [], catalog_photos: [] };

async function staff(page: Page, path = '/') {
  await stubSupabase(page, base);
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
}
const at = (page: Page) => { const u = new URL(page.url()); return u.pathname + u.search; };

test.describe('the three lists of addresses agree', () => {
  const read = (f: string) => readFileSync(resolve(__dirname, '..', f), 'utf8');
  const names = (src: string, re: RegExp) => { const m = src.match(re); if (!m) throw new Error('list not found'); return m[1].split('|').sort(); };
  test('router, middleware and service worker name the same sections', () => {
    const app = appSrc();
    const staffPaths = [...app.match(/const STAFF_PATHS=\{([^}]+)\}/)![1].matchAll(/:'([a-z/-]+)'/g)].map((m) => m[1].split('/')[0]);
    const custPaths = [...app.match(/const CUST_PATHS=\{([^}]+)\}/)![1].matchAll(/:'([a-z-]+)'/g)].map((m) => m[1]);
    const signupPath = app.match(/const SIGNUP_PATH='([a-z-]+)'/)![1]; // Create account, a signed-out visitor's second page
    const boardPath = app.match(/const BOARD_PATH='([a-z-]+)'/)![1]; // the distance leaderboards' link (2026-11-27)
    const surveyPath = app.match(/const SURVEY_PATH='([a-z-]+)'/)![1]; // a survey's link (2026-12-08)
    const resetPath = app.match(/const RESET_PATH='([a-z-]+)'/)![1]; // a one-use sign-in link (2026-12-27)
    const legacy = ['community', 'customers', 'waitlist']; // People's addresses before 2026-11-06, still served and still opening it; /waitlist opens Bookings (2026-12-29)
    const router = [...new Set([...staffPaths, ...legacy, ...custPaths, signupPath, boardPath, surveyPath, resetPath])].sort();
    const mw = names(read('functions/_middleware.js'), /const APP_ROUTE = \/\^\\\/\(\?:([a-z|-]+)\)/);
    const sw = names(read('service-worker.js'), /const APP_ROUTE = \/\^\\\/\(\?:([a-z|-]+)\)/);
    expect(mw).toEqual(router);
    expect(sw).toEqual(router);
    expect(names(read('scripts/serve.mjs'), /const APP_ROUTE = \/\^\\\/\(\?:([a-z|-]+)\)/)).toEqual(router);
    const staffOnly = [...new Set([...staffPaths, ...legacy])].sort();
    // the <head> script that picks the stylesheet before the app exists (_stw) names the same staff paths
    expect(names(app, /\|\|\/\^\\\/\(\?:([a-z|-]+)\)\(\?:\\\/\|\$\)\/\.test\(location\.pathname\)/)).toEqual(staffOnly);
    expect(names(read('functions/_middleware.js'), /const STAFF_ROUTE = \/\^\\\/\(\?:([a-z|-]+)\)/)).toEqual(staffOnly);
    expect(names(read('service-worker.js'), /const STAFF_ROUTE = \/\^\\\/\(\?:([a-z|-]+)\)/)).toEqual(staffOnly);
  });
  test('the built page loads its files from the root, so a deep address still finds them', () => {
    const html = read('index.html') + read('app.js'); // the page's script is a file since 2026-10-01
    expect(html).not.toMatch(/(?:href|src)="\.\//);
    expect(html).toContain('href="/app.css?v=');
    expect(html).toContain('src="/app.js?v=');
    expect(html).toMatch(/register\(["']\/service-worker\.js["']\)/); // the minifier picks the quotes
    // Addresses built at run time too: the printed reports' logo used to be new URL('logo.png', location.href),
    // which from /bookings/riders asked for /bookings/logo.png.
    expect(html).not.toMatch(/new URL\(["'][a-z][^"']*["'],\s*location/);
  });
});

test.describe('the server', () => {
  const mw = async (url: string, opts: { status?: number; headers?: Record<string, string>; assets?: boolean } = {}) => {
    const mod = await import(pathToFileURL(resolve(__dirname, '..', 'functions/_middleware.js')).href + '?p=' + Math.random());
    const ctx = {
      request: new Request(url, { headers: opts.headers || { 'sec-fetch-mode': 'navigate', accept: 'text/html' } }),
      next: () => new Response(opts.status === 404 ? 'not found' : 'asset', { status: opts.status || 200 }),
      env: opts.assets === false ? {} : { ASSETS: { fetch: async (u: URL) => new Response('shell ' + new URL(String(u)).pathname, { headers: { 'content-type': 'text/html' } }) } },
    };
    return mod.onRequest(ctx) as Promise<Response>;
  };
  test('answers a deep address with the app when Pages has no file for it', async () => {
    for (const path of ['/bookings', '/waitlist', '/bookings/waitlist', '/community/applications', '/website/bikes/fields', '/my-bookings', '/sales/', '/people/a/3f2c9a1e-0b6f-4c1d-9e2a-5d7b8c9a0f12']) {
      const r = await mw('https://staff.micromobility.sa' + path, { status: 404 });
      expect(r.status, path).toBe(200);
      expect(await r.text(), path).toBe('shell /'); // the root, never /index.html (a 308 on Pages)
    }
  });
  test('leaves a real file, an unknown address and a non-page request alone', async () => {
    expect(await (await mw('https://staff.micromobility.sa/bookings', { status: 200 })).text()).toBe('asset');
    expect((await mw('https://staff.micromobility.sa/nope', { status: 404 })).status).toBe(404);
    expect((await mw('https://staff.micromobility.sa/bookings/a/b/c', { status: 404 })).status).toBe(404);
    expect((await mw('https://staff.micromobility.sa/bookings', { status: 404, headers: { 'sec-fetch-mode': 'cors', accept: '*/*' } })).status).toBe(404);
    expect((await mw('https://staff.micromobility.sa/bookings', { status: 404, headers: { accept: 'application/json' } })).status).toBe(404);
    expect((await mw('https://staff.micromobility.sa/bookings', { status: 404, headers: { 'sec-fetch-dest': 'script', accept: '*/*' } })).status).toBe(404);
  });
  test('answers a link-preview fetcher (Accept: */*, no Sec-Fetch headers) and a HEAD with the app, not the 404', async () => {
    for (const headers of [{ accept: '*/*' }, {}, { 'user-agent': 'facebookexternalhit/1.1', accept: '*/*' }] as Record<string, string>[]) {
      const r = await mw('https://experiences.micromobility.sa/results', { status: 404, headers });
      expect(r.status, JSON.stringify(headers)).toBe(200);
      expect(await r.text()).toBe('shell /');
    }
    const mod = await import(pathToFileURL(resolve(__dirname, '..', 'functions/_middleware.js')).href + '?p=' + Math.random());
    const head = await mod.onRequest({
      request: new Request('https://experiences.micromobility.sa/leaderboard', { method: 'HEAD', headers: { accept: '*/*' } }),
      next: () => new Response(null, { status: 404 }),
      env: { ASSETS: { fetch: async () => new Response('shell', { headers: { 'content-type': 'text/html' } }) } },
    }) as Response;
    expect(head.status).toBe(200);
    expect(head.headers.get('content-type')).toBe('text/html');
  });
  test('sends a staff address on the live customer host to the staff address, path and query kept', async () => {
    const live = 'https://experiences.micromobility.sa';
    for (const [path, to] of [['/sales', '/sales'], ['/bookings/waitlist?lang=ar', '/bookings/waitlist?lang=ar'], ['/waitlist', '/waitlist'], ['/website/bikes/', '/website/bikes'], ['/team', '/team']]) {
      const r = await mw(live + path);
      expect(r.status, path).toBe(302);
      expect(r.headers.get('location'), path).toBe('https://staff.micromobility.sa' + to);
    }
    // The customer's own pages stay where they are.
    for (const path of ['/reserve', '/my-bookings', '/account', '/members', '/']) expect((await mw(live + path)).status, path).toBe(200);
  });
});

test.describe('staff', () => {
  test('opens on /bookings, and the address follows the section and its sub-view', async ({ page }) => {
    await staff(page);
    expect(at(page)).toBe('/bookings');
    await page.evaluate(`setStaffTab('cashier')`);
    expect(at(page)).toBe('/sales');
    await page.evaluate(`setStaffTab('sessions')`);
    expect(at(page)).toBe('/sessions');
    await page.evaluate(`setStaffTab('community');setCommTab('applications')`);
    expect(at(page)).toBe('/people/applications');
    await page.evaluate(`setStaffTab('catalog');_cat().view='fields';renderCatalog()`);
    expect(at(page)).toBe('/website/bikes/fields');
    await page.evaluate(`setStaffTab('history');S.histView='log';renderHistory()`);
    expect(at(page)).toBe('/history/log');
    // Back walks the addresses and the pages together.
    await page.goBack();
    await page.waitForFunction(`S.staffTab==='history'&&S.histView==='rides'`);
    expect(at(page)).toBe('/history');
    await page.goBack();
    await page.waitForFunction(`S.staffTab==='catalog'`);
    expect(at(page)).toBe('/website/bikes/fields');
    await page.goForward();
    await page.waitForFunction(`S.staffTab==='history'`);
  });

  test('the top-bar logo loads on a two-segment address: its path is root-relative', async ({ page }) => {
    // The bare name logo-mark-dark.png resolved under /bookings/ or /website/ and 404ed, so the
    // staff top bar had no logo on any sub-view (2026-09-27).
    for (const path of ['/bookings/waitlist', '/website/bikes']) {
      await staff(page, path);
      const img = page.locator('#topbar-logo-img');
      await expect(img).toBeVisible();
      expect(await img.getAttribute('src'), path).toMatch(/^\/logo/);
      await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth > 0), { message: path }).toBe(true);
    }
  });

  test('the Waitlist section\'s old addresses open Bookings (2026-12-29)', async ({ page }) => {
    for (const path of ['/bookings/waitlist', '/waitlist', '/waitlist/road']) {
      await staff(page, path);
      await page.waitForFunction(`S.staffTab==='queue'`);
      expect(at(page), path).toBe('/bookings');
    }
  });

  test('a deep link opens on that section and sub-view', async ({ page }) => {
    await staff(page, '/website/bikes/categories');
    expect(await page.evaluate('S.staffTab')).toBe('catalog');
    expect(await page.evaluate('_cat().view')).toBe('categories');
    await expect(page.locator('#tab-catalog .cat-pills .filter-pill.active')).toContainText('Categories');
    expect(at(page)).toBe('/website/bikes/categories');
  });

  test('Vendors: /vendors is the calendar, a sub-view is a second segment', async ({ page }) => {
    await staff(page, '/vendors/venues');
    await page.waitForFunction(`S.staffTab==='vendors'`);
    expect(await page.evaluate('S.vendorView')).toBe('venues');
    expect(at(page)).toBe('/vendors/venues');
    await page.evaluate(`_vendorView('tiers')`);
    expect(at(page)).toBe('/vendors/tiers');
    await page.evaluate(`_vendorView('feedback')`);
    expect(at(page)).toBe('/vendors/feedback');
    await page.evaluate(`_vendorView('calendar')`);
    expect(at(page)).toBe('/vendors');
    // the section's id until 2026-10-03, as a saved tab or an account's section list may still hold it
    await page.evaluate(`setStaffTab('dashboard');setStaffTab('fnb')`);
    expect(await page.evaluate('S.staffTab')).toBe('vendors');
    expect(await page.evaluate(`JSON.stringify(_modIds(['queue','fnb']))`)).toBe('["queue","vendors","sessions","lockers","safety","forgotpw"]'); // Forgot password too (2026-12-11) // a list naming Bookings names Sessions too (a view of it until 2026-11-06), Lockers (2026-11-09) and the Waitlist (a view of it until 2026-11-09)
  });

  test('Analytics: /analytics is the overview, each view is a second segment (2026-10-05)', async ({ page }) => {
    await staff(page, '/analytics/ratings');
    await page.waitForFunction(`S.staffTab==='analytics'`);
    expect(await page.evaluate('S.anView')).toBe('ratings');
    await expect(page.locator('#tab-analytics .an-nav-btn.active')).toHaveAttribute('data-anview', 'ratings');
    expect(at(page)).toBe('/analytics/ratings');
    // The sub-nav's buttons (behind All views since 2026-12-30) move the address, and Back walks it.
    await page.locator('#tab-analytics .an-views-btn:visible').first().click();
    await page.locator('#tab-analytics .an-nav-btn[data-anview="revenue"]').click();
    expect(at(page)).toBe('/analytics/revenue');
    await page.locator('#tab-analytics .an-views-btn:visible').first().click();
    await page.locator('#tab-analytics .an-nav-btn[data-anview="overview"]').click();
    expect(at(page)).toBe('/analytics');
    for (const v of ['ridership', 'operations', 'fleet', 'customers', 'growth']) {
      await page.evaluate(`setAnView('${v}')`);
      expect(at(page)).toBe('/analytics/' + v);
    }
    await page.goBack();
    await page.waitForFunction(`S.anView==='customers'`);
    expect(at(page)).toBe('/analytics/customers');
    await expect(page.locator('#tab-analytics .an-nav-btn.active')).toHaveAttribute('data-anview', 'customers');
    // An unknown view opens the overview, and the address says so.
    await staff(page, '/analytics/nope');
    await page.waitForFunction(`S.staffTab==='analytics'`);
    expect(await page.evaluate('S.anView')).toBe('overview');
    expect(at(page)).toBe('/analytics');
  });

  test('Analytics > Reports moved to the Reports section: its old address lands there (bug hunt 2026-11-18)', async ({ page }) => {
    await staff(page, '/analytics/reports');
    await page.waitForFunction(`S.staffTab==='reports'`);
    expect(await page.evaluate('S.anView')).toBe('overview');
    await expect(page.locator('#tab-reports .page-title')).toBeVisible();
    expect(await page.evaluate('_rp2().area')).toBe('auto'); // an admin: on the automatic ones, as the Analytics button opens them
    await expect.poll(() => at(page)).toBe('/reports');
  });

  test('Sessions: its layouts are /sessions, /sessions/table and /sessions/calendar (2026-11-06)', async ({ page }) => {
    await staff(page, '/sessions/calendar');
    await page.waitForFunction(`S.staffTab==='sessions'`);
    expect(await page.evaluate('S.sessView')).toBe('cal');
    expect(at(page)).toBe('/sessions/calendar');
    await toolTap(page, page.locator('#tab-sessions'), 'Cards');
    expect(await page.evaluate('S.sessView')).toBe('list');
    expect(at(page)).toBe('/sessions');
    await toolTap(page, page.locator('#tab-sessions'), 'Table');
    expect(at(page)).toBe('/sessions/table');
    await toolTap(page, page.locator('#tab-sessions'), 'Calendar');
    expect(at(page)).toBe('/sessions/calendar');
    await page.goBack();
    await page.waitForFunction(`S.sessView==='table'`);
    expect(at(page)).toBe('/sessions/table');
  });

  test('the figures are Sessions\' and People\'s Summary: /sessions/summary and /people/summary (staff round s10)', async ({ page }) => {
    await staff(page, '/sessions/summary');
    await page.waitForFunction(`S.staffTab==='sessions'&&S.sessView==='sum'`);
    expect(at(page)).toBe('/sessions/summary');
    await expect(page.locator('#tab-sessions .ss-figs')).toBeVisible();
    await toolTap(page, page.locator('#tab-sessions'), 'Cards');
    expect(at(page)).toBe('/sessions');
    await expect(page.locator('#tab-sessions .ss-figs')).toHaveCount(0);
    await staff(page, '/people/summary'); // one page with the overview since the people round (2026-12-17): the old address opens it
    await page.waitForFunction(`S.staffTab==='community'&&S.communityTab==='overview'`);
    await expect.poll(() => at(page)).toBe('/people');
    await expect(page.locator('#tab-community .dash-kpi').first()).toBeVisible();
    // History > Incidents (staff round s10) has its own address too
    await staff(page, '/history/incidents');
    await page.waitForFunction(`S.staffTab==='history'&&S.histView==='incidents'`);
    expect(at(page)).toBe('/history/incidents');
  });

  test('the old Bookings > Sessions addresses open the Sessions section (2026-11-06)', async ({ page }) => {
    await staff(page, '/bookings/sessions/calendar');
    await page.waitForFunction(`S.staffTab==='sessions'&&S.sessView==='cal'`);
    expect(at(page)).toBe('/sessions/calendar');
    await staff(page, '/bookings/sessions');
    await page.waitForFunction(`S.staffTab==='sessions'&&S.sessView==='list'`);
    expect(at(page)).toBe('/sessions');
  });

  test('/bookings/riders opens the Petromin page; an unknown sub-view opens the section itself', async ({ page }) => {
    await staff(page, '/bookings/riders');
    expect(await page.evaluate('[S.staffTab,S.queueView]')).toEqual(['queue', 'petromin']);
    expect(at(page)).toBe('/bookings/riders');
    await staff(page, '/bookings/nope');
    expect(await page.evaluate('[S.staffTab,S.queueView]')).toEqual(['queue', 'bookings']);
    expect(at(page)).toBe('/bookings');
  });

  test('a picked ride goes in the address; a plain /bookings still opens on the current ride', async ({ page }) => {
    await staff(page);
    expect(at(page)).toBe('/bookings'); // the current ride, unnamed
    await page.evaluate(`setSfSession('2099-05-12')`);
    expect(at(page)).toBe('/bookings?session=2099-05-12');
    await page.evaluate(`setStaffTab('cashier')`);
    expect(at(page)).toBe('/sales'); // Bookings' own query leaves with it
    // The shared link names the ride.
    await staff(page, '/bookings?session=2099-05-12');
    expect(await page.evaluate('S.sfSession')).toBe('2099-05-12');
    expect(at(page)).toBe('/bookings?session=2099-05-12');
    // A ride that does not exist is ignored: the current one, and a clean address.
    await staff(page, '/bookings?session=2099-09-09');
    expect(await page.evaluate('S.sfSession')).not.toBe('2099-09-09');
    expect(at(page)).toBe('/bookings');
  });

  test('the old ?staff link still opens staff, and comes off the address; ?lang stays', async ({ page }) => {
    await staff(page, '/?staff&lang=en');
    expect(await page.evaluate('S.view')).toBe('staff');
    expect(at(page)).toBe('/bookings?lang=en');
  });

  test('an address that is not one of the app\'s is a 404 on the server, and inside the app opens as / does', async ({ page, request }) => {
    expect((await request.get('/no-such-section')).status()).toBe(404);
    await staff(page);
    await page.evaluate(`history.pushState(null,'','/no-such-section');dispatchEvent(new PopStateEvent('popstate',{state:null}))`);
    await page.waitForFunction(`S.view==='staff'`);
    expect(at(page)).toBe('/bookings');
  });
});

test.describe('customers', () => {
  test('a signed-in rider opens Bookings and Account by their addresses', async ({ page }) => {
    await stubSupabase(page, base);
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
      await page.goto('/my-bookings');
    await waitForSb(page);
    await page.waitForFunction(`S.view==='customer'&&S.custTab==='myrides'`);
    expect(at(page)).toBe('/my-bookings');
    await page.goto('/account');
    await waitForSb(page);
    await page.waitForFunction(`S.view==='customer'&&S.custTab==='account'`);
    expect(at(page)).toBe('/account');
    // Moving between the tabs moves the address; /reserve is the event picker, at /.
    await page.evaluate(`setCustTab('myrides')`);
    expect(at(page)).toBe('/my-bookings');
    await page.evaluate(`goLanding()`);
    expect(at(page)).toBe('/');
    await page.goBack();
    await page.waitForFunction(`S.view==='customer'&&S.custTab==='myrides'`);
    expect(at(page)).toBe('/my-bookings');
  });

  test('/reserve is the event picker', async ({ page }) => {
    await stubSupabase(page, base);
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
      await page.goto('/reserve?lang=en');
    await waitForSb(page);
    expect(await page.evaluate('S.view')).toBe('landing');
    expect(at(page)).toBe('/?lang=en');
  });

  test('a signed-out visitor keeps /my-bookings for after signing in', async ({ page }) => {
    await stubSupabase(page, base);
      await page.goto('/my-bookings');
    await waitForSb(page);
    expect(await page.evaluate(`sessionStorage.getItem('cq_open_tab')`)).toBe('myrides');
    expect(await page.evaluate('S.view')).toBe('landing');
    expect(at(page)).toBe('/');
  });

  test('the old ?tab=bookings link becomes /my-bookings', async ({ page }) => {
    await stubSupabase(page, base);
    await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
    await page.goto('/?lang=en&tab=bookings');
    await waitForSb(page);
    await page.waitForFunction(`S.view==='customer'&&S.custTab==='myrides'`);
    expect(at(page)).toBe('/my-bookings?lang=en');
  });
});

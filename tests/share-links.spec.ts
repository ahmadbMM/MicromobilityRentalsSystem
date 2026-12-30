import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { freshModule } from './helpers/fresh-module';
import { loginCustomer, stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// A session's own link shows its headline in WhatsApp (the user, 2026-12-31: "the newly created headlines i want them to
// appear automatically whenever their session link is typed or pasted in a whatsapp message, create links for all types of
// sessions"): /s/<slug>[/<session id>], answered by functions/_middleware.js.
const APP = 'https://experiences.micromobility.sa', STAFF = 'https://staff.micromobility.sa';
const WA = 'WhatsApp/2.24.1.78 A';
type Link = [string, string, string, string, string, number?];
type Mod = { onRequest: (ctx: { request: Request; env?: Record<string, string>; next?: () => Response }) => Promise<Response>; LINKS: Link[]; linkOf: (ev: string, id: string, kind?: string) => Link | null };
const mod = async () => (await freshModule('functions/_middleware.js')) as unknown as Mod;

test.describe('@build session links', () => {
  const get = async (url: string, ua = WA) => {
    const r = await (await mod()).onRequest({ request: new Request(url.startsWith('http') ? url : APP + url, { headers: { 'user-agent': ua } }), next: () => new Response('app') });
    const h = await r.text(), og = (p: string) => new RegExp(`<meta property="og:${p}" content="([^"]*)">`).exec(h)?.[1];
    return { status: r.status, to: r.headers.get('location'), h, title: og('title'), about: og('description'), pic: og('image'), url: og('url'), go: /location\.replace\("([^"]+)"\)/.exec(h)?.[1] };
  };

  test('every kind has a link, with its own headline picture in English and Arabic', async () => {
    const { LINKS } = await mod();
    for (const [slug, ev, kind, en, ar] of LINKS) {
      const a = await get(`/s/${slug}`), b = await get(`/s/${slug}?lang=ar`, 'Mozilla/5.0 (iPhone)');
      expect([a.status, a.title, a.pic, a.go], slug).toEqual([200, en, `${APP}/assets/share/${slug}.jpg?v=1`, `/reserve?ev=${ev}&kind=${kind}&stay=1`]);
      expect([b.title, b.pic, b.go], slug).toEqual([ar, `${APP}/assets/share/${slug}-ar.jpg?v=1`, `/reserve?ev=${ev}&kind=${kind}&lang=ar&stay=1`]);
      for (const end of ['', '-ar']) {
        const f = readFileSync(`assets/share/${slug}${end}.jpg`);
        expect(f.length, slug).toBeLessThan(300 * 1024); // past it WhatsApp may leave the picture out
        let i = 2; while (f[i + 1] < 0xc0 || f[i + 1] > 0xc2) i += 2 + f.readUInt16BE(i + 2); // the frame's size
        expect([f.readUInt16BE(i + 7), f.readUInt16BE(i + 5)], slug).toEqual([1200, 630]);
      }
    }
    expect(readdirSync('assets/share')).toHaveLength(2 * LINKS.length);
    expect(existsSync('assets/share/nothing.jpg')).toBe(false);
  });

  test('a dated link opens that date and says its day; a hidden kind\'s says its name alone', async () => {
    const f = await get('/s/friday-ride/2027-01-01-fr');
    expect([f.title, f.about, f.go, f.url]).toEqual(['Friday Ride', 'Friday 1 January', '/reserve?ev=community&kind=fri&session=2027-01-01-fr&stay=1', `${APP}/s/friday-ride/2027-01-01-fr`]);
    expect((await get('/s/pool/2027-01-07?lang=ar')).about).toMatch(/^[^0-9٠-٩]*7[^0-9٠-٩]*$/);
    const h = await get('/s/farm-night/2027-02-04-fh');
    expect([h.title, h.about]).toEqual(['The Farmhouse Night', 'Book on MicroMobility Experiences']);
  });

  test('what is no link of ours, or tries to write into the page, gets nothing of itself back', async () => {
    expect([(await get('/s/nothing')).status, (await get('/s/nothing')).to]).toEqual([302, '/']);
    const x = await get('/s/pool/2027-01-07x"><script>?lang=%22%3E%3Cb%3E');
    expect(x.h).not.toMatch(/<b>|2027-01-07x/);
    expect((await get('/s/pool/not-a-date')).go).toBe('/reserve?ev=community&kind=swim&stay=1');
    expect((await get(`${STAFF}/s/pool?lang=ar`)).to).toBe(`${APP}/s/pool?lang=ar`);
  });

  test('a link as the app wrote it before shows the same headline to a chat, and the app to a person', async () => {
    const { linkOf } = await mod();
    const of = (ev: string, id: string, k?: string) => linkOf(ev, id, k)?.[0];
    for (const [ev, id, slug] of [['jcc', '2027-01-03', 'open-sports-day'], ['community', '2027-01-02', 'saturday-ride'], ['community', '2027-01-02-2', 'saturday-ride'], ['community', '2027-01-07', 'pool'], ['community', '2027-01-01-fr', 'friday-ride'], ['community', '2027-01-06-pw', 'petromin'], ['petromin', '2027-01-06-pw', 'petromin'], ['community', '2027-02-04-kv', 'kaust-transport'], ['vlap', '2027-01-02-vl', 'victory-lap'], ['runher', '2027-01-02-rh-2', 'run-for-her']])
      expect(of(ev, id), ev + id).toBe(slug);
    expect(of('community', '2027-01-02', 'swim')).toBe('pool'); // the link's own word over the day of the week
    for (const [ev, id] of [['', '2027-01-03'], ['runher', '2027-01-02'], ['jcc', ''], ['community', '2027-01-02-zz']]) expect(of(ev, id), ev + id).toBeUndefined();
    const c = await get('/?ev=community&session=2027-01-07&kind=swim&lang=ar');
    expect([c.title, c.go]).toEqual(['جلسة السباحة للترايثلون', undefined]);
    for (const [u, ua] of [['/', WA], ['/reserve?ev=jcc&session=2027-01-03', 'Mozilla/5.0 (compatible; Googlebot/2.1)'], ['/reserve?ev=jcc&session=2027-01-03', 'Mozilla/5.0 (iPhone) Mobile/15E148 Snapchat/13.1']]) expect((await get(u, ua)).h, u + ua).toBe('app');
  });
});

const comm = { event_kind: 'community', needs_approval: false, open_to_all: true, capacity: 20, spots: 20, status: 'open', created_at: 1, bike_slots: '{"_time":"18:00 - 19:00"}' };
const sessions = [
  { id: '2099-11-19', session_date: '2099-11-19', day: 'Thursday', ...comm, ride_kind: 'swim', gender_only: 'male' },
  { id: '2099-11-26', session_date: '2099-11-26', day: 'Thursday', ...comm, ride_kind: 'swim' },
  { id: '2099-11-21', session_date: '2099-11-21', day: 'Saturday', ...comm, ride_kind: 'saturday' },
  { id: '2099-11-28', session_date: '2099-11-28', day: 'Saturday', ...comm, ride_kind: 'saturday' },
];
const boot = async (page: Page) => {
  await page.clock.setFixedTime(new Date('2099-11-16T12:00:00+03:00'));
  await stubSupabase(page, { sessions, queue_entries: [], bikes: [], tags: [], customer_tags: [], customers: [], site_content: [], 'rpc:customer_token_ok': true });
};

test('@customer a kind\'s link opens its next date, a dated one its own, and neither leaves a word in the address', async ({ page }) => {
  await boot(page);
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  // what the middleware's page sends a person on to (/s/<slug>), and the date the app then opens
  for (const [q, want] of [['kind=saturday', '2099-11-21'], ['kind=swim_m', '2099-11-19'], ['kind=saturday&session=2099-11-28', '2099-11-28']]) {
    await page.goto(`/reserve?ev=community&${q}&lang=en&stay=1`);
    await waitForSb(page);
    await page.waitForFunction(`S.view==='customer'&&S.selEvent==='community'&&S.selSession==='${want}'`);
    expect(new URL(page.url()).search, q).toBe('?lang=en');
  }
  // a kind with no date ahead: the list, no date chosen for them
  await page.goto('/reserve?ev=community&kind=swim_f&lang=en&stay=1');
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded&&!sessionStorage.getItem('cq_open_event')`);
  expect(await page.evaluate('S.selSession')).toBeNull();
});

test('@staff:bookings announcements carry the session\'s own link, and Headline pictures copies a kind\'s', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await boot(page); await unlockStaff(page);
  await page.goto('/'); await waitForSb(page); await page.waitForFunction('allSessions().length>0');
  await page.evaluate(`setStaffTab('queue');S.queueView='bookings';renderStaffQueue()`);
  await page.locator('#sess-strip .wk-ann').first().click();
  const dlg = page.locator('#confirm-modal .ann-box');
  await expect(dlg.locator('.rm-opt[data-ann="pics"]')).toBeVisible();
  const one = (id: string, L: string) => page.evaluate(`_annOne(_sessGet('${id}'),'${L}').txt`);
  expect(await one('2099-11-21', 'en')).toContain(`Booking:\n${APP}/s/saturday-ride/2099-11-21\n`);
  expect(await one('2099-11-21', 'ar')).toContain(`${APP}/s/saturday-ride/2099-11-21?lang=ar`);
  expect(await one('2099-11-19', 'en')).toContain(`${APP}/s/pool-men/2099-11-19`);
  // the week's message, and a rider's own, keep the front page
  expect(await page.evaluate(`_annWeek('2099-11-15','en').txt`)).not.toContain('/s/');
  expect(await page.evaluate(`_rmRideText(_sessGet('2099-11-21'),'en')`)).toContain(`${APP}/\n`);

  // one list of slugs, here and in the middleware, under the pictures' own names
  const { LINKS } = await mod();
  expect(await page.evaluate('SHARE_SLUG')).toEqual(Object.fromEntries(LINKS.map((l) => [l[2], l[0]])));
  expect(await page.evaluate(`Object.fromEntries(Object.keys(SHARE_SLUG).map(k=>[k,[k==='saturday'?ANN_PIC_SAT:ANN_NAME.en[k],ANN_NAME.ar[k]]]))`)).toEqual(Object.fromEntries(LINKS.map((l) => [l[2], [l[3], l[4]]])));

  await page.evaluate(`window.__cp=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.__cp.push(t)}}})`);
  await dlg.locator('.rm-opt[data-ann="pics"]').click();
  for (const k of ['fri-en', 'fri-en-web', 'wed-ar', 'wed-ar-web']) await dlg.locator(`[data-lk="${k}"]`).click();
  expect(await page.evaluate('window.__cp')).toEqual([`${APP}/s/friday-ride`, 'https://micromobility.sa/experiences/friday-ride', `${APP}/s/wednesday-ride?lang=ar`, 'https://micromobility.sa/experiences/wednesday-ride?lang=ar']);
  await expect(dlg.locator('[data-lk="testride-en-web"], [data-lk^="week"]')).toHaveCount(0);
  if (process.env.SHOT) { await expect(dlg.locator('.ann-pics-all')).toBeEnabled({ timeout: 45000 }); await dlg.screenshot({ path: process.env.SHOT }); }
});

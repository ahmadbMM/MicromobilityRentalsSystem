import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { freshModule } from './helpers/fresh-module';
import { stubSupabase, waitForSb } from './helpers/supabase';

// The sign-in this site's server keeps (2026-12-27): functions/api/keep.js with its cookies, and the page that asks it when
// nobody is signed in (_kpBoot), tells it of a sign-in (_kpSave) and of a log out (_kpOut). The function is called as
// Cloudflare calls it, over a stand-in for the database's three functions (their own proof is the migration's).

const APP = 'https://experiences.micromobility.sa', WEB = 'https://micromobility.sa';
type Fn = (ctx: { request: Request; env: Record<string, string>; waitUntil?: (p: Promise<unknown>) => void }) => Promise<Response>;
const ENV = { SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'anon' };
const TOK = 'tok-keep-0123456789abcdef', CODE = 'ab'.repeat(24);
const RIDER = { id: 'k1', name: 'Spec Keeper', email: 'keep@example.com', phone: '+966500000001', session_token: TOK };

// The database's side: keys by value, and what was asked.
function db() {
  const keys = new Map<string, string>(), asked: string[] = [], state = { down: false, refuseService: false, keys, asked };
  const next = () => randomBytes(32).toString('hex'); // random, as the real ones: a drop tried again after its test has ended must meet no other test's key
  const answer = (fn: string, a: Record<string, string>): unknown => {
    if (fn === 'customer_keep_create') { if (a.p_token !== TOK) return { ok: false, error: 'denied' }; const k = next(); keys.set(k, a.p_id); return { ok: true, key: k }; }
    if (fn === 'customer_keep_open') { const id = keys.get(a.p_key); if (!id) return { ok: false, error: 'gone' }; keys.delete(a.p_key); const k = next(); keys.set(k, id); return { ok: true, id, name: RIDER.name, token: TOK, key: k }; }
    if (fn === 'customer_keep_drop') { keys.delete(a.p_key); return { ok: true }; }
    return CODE;
  };
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
    const url = String(u instanceof Request ? u.url : u);
    if (!url.startsWith('https://db.test/')) return real(u as string, init);
    const fn = url.split('/rpc/')[1];
    asked.push(fn);
    if (state.down) throw new TypeError('no route');
    if (state.refuseService && String((init!.headers as Record<string, string>).apikey) === 'service') return new Response('{}', { status: 401 });
    return new Response(JSON.stringify(answer(fn, JSON.parse(String(init!.body)))), { status: 200 });
  }) as typeof fetch;
  return { ...state, set: (o: Partial<{ down: boolean; refuseService: boolean }>) => Object.assign(state, o), back: () => { globalThis.fetch = real; } };
}
const fn = async () => (await freshModule('functions/api/keep.js')).onRequest as Fn;
const ask = (on: Fn, body: unknown, o: { origin?: string; host?: string; cookie?: string; type?: string; method?: string; env?: Record<string, string> } = {}) => {
  const headers: Record<string, string> = { 'content-type': o.type ?? 'application/json', cookie: o.cookie ?? '' };
  if (o.origin !== '') headers.origin = o.origin ?? APP;
  const method = o.method ?? 'POST';
  return on({ request: new Request((o.host ?? APP) + '/api/keep', { method, headers, ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) }), env: { ...ENV, ...o.env }, waitUntil: () => {} });
};
const jar = (r: Response) => Object.fromEntries(r.headers.getSetCookie().map((c) => [c.split('=')[0], c]));
const val = (c: string) => c.split(';')[0].split('=')[1];

test.describe('@build the function that keeps a sign-in', () => {
  let d: ReturnType<typeof db>;
  test.beforeEach(() => { d = db(); });
  test.afterEach(() => d.back());

  test('a sign-in is kept in a cookie no script reads, and the letter both sites read holds no secret', async () => {
    const r = await ask(await fn(), { do: 'save', id: 'k1', token: TOK });
    expect(await r.json()).toEqual({ ok: true });
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    const c = jar(r);
    expect(c['__Host-mm_keep']).toMatch(/^__Host-mm_keep=[0-9a-f]{64}; Path=\/; Max-Age=34560000; HttpOnly; Secure; SameSite=Lax$/);
    expect(c.mm_in).toBe('mm_in=b; Domain=.micromobility.sa; Path=/; Max-Age=34560000; Secure; SameSite=Lax');
    expect(c['__Host-mm_off']).toBeUndefined(); // the page takes that mark away, at the sign-in itself
  });

  test('it opens for this page alone, changes its key each time, and says gone with the cookies cleared once it opens nothing', async () => {
    const on = await fn();
    const k = val(jar(await ask(on, { do: 'save', id: 'k1', token: TOK }))['__Host-mm_keep']);
    const r = await ask(on, { do: 'open' }, { cookie: `__Host-mm_keep=${k}; mm_in=bw` });
    expect(await r.json()).toEqual({ ok: true, id: 'k1', name: RIDER.name, token: TOK });
    const k2 = val(jar(r)['__Host-mm_keep']);
    expect(k2).not.toBe(k);
    expect(val(jar(r).mm_in)).toBe('bw');
    const g = await ask(on, { do: 'open' }, { cookie: `__Host-mm_keep=${k}; mm_in=bw` });
    expect(await g.json()).toEqual({ ok: false, error: 'gone' });
    expect(jar(g)['__Host-mm_keep']).toContain('Max-Age=0');
    expect(val(jar(g).mm_in)).toBe('w');
  });

  test('the main website gets a one-time code, never the token, and nobody else gets anything', async () => {
    const on = await fn();
    const k = val(jar(await ask(on, { do: 'save', id: 'k1', token: TOK }))['__Host-mm_keep']), cookie = `__Host-mm_keep=${k}; mm_in=b`;
    d.asked.length = 0;
    for (const origin of ['https://evil.example', 'https://shop.micromobility.sa', 'https://staging.micromobility.sa', 'http://micromobility.sa', 'https://micromobility.sa.evil.example', 'null', '']) {
      for (const what of ['open', 'code', 'drop', 'save']) {
        const r = await ask(on, { do: what, id: 'k1', token: TOK }, { origin, cookie });
        expect([r.status, r.headers.get('access-control-allow-origin'), r.headers.getSetCookie()], `${origin} ${what}`).toEqual([403, null, []]);
      }
    }
    // The website may not open or save, this page may not ask for a code, and the staff address keeps nothing.
    expect((await ask(on, { do: 'open' }, { origin: WEB, cookie })).status).toBe(403);
    expect((await ask(on, { do: 'save', id: 'k1', token: TOK }, { origin: WEB, cookie })).status).toBe(403);
    expect((await ask(on, { do: 'code' }, { cookie })).status).toBe(403);
    expect((await ask(on, { do: 'open' }, { host: 'https://staff.micromobility.sa', origin: 'https://staff.micromobility.sa', cookie })).status).toBe(403);
    expect(d.asked).toEqual([]);
    const pre = await ask(on, null, { origin: WEB, method: 'OPTIONS' });
    expect([pre.status, pre.headers.get('access-control-allow-origin'), pre.headers.get('access-control-allow-credentials')]).toEqual([204, WEB, 'true']);
    const r = await ask(on, { do: 'code' }, { origin: WEB, cookie }), body = await r.text();
    expect(JSON.parse(body)).toEqual({ ok: true, code: CODE });
    expect(body).not.toContain(TOK);
    expect(r.headers.get('access-control-allow-origin')).toBe(WEB);
  });

  test('a log out clears the cookies whatever the database says; one on the main website marks this site too', async () => {
    const on = await fn();
    const k = val(jar(await ask(on, { do: 'save', id: 'k1', token: TOK }))['__Host-mm_keep']), cookie = `__Host-mm_keep=${k}; mm_in=bw`;
    const w = jar(await ask(on, { do: 'drop' }, { origin: WEB, cookie }));
    expect([d.keys.size, w['__Host-mm_keep'].includes('Max-Age=0'), val(w.mm_in), val(w['__Host-mm_off'])]).toEqual([0, true, 'w', '1']);
    d.set({ down: true });
    const r = await ask(on, { do: 'drop' }, { cookie });
    expect(await r.json()).toEqual({ ok: true });
    expect(jar(r)['__Host-mm_keep']).toContain('Max-Age=0');
  });

  test('no database: nothing is claimed and no cookie is taken away', async () => {
    const on = await fn();
    d.set({ down: true });
    const cookie = `__Host-mm_keep=${'a'.repeat(64)}; mm_in=b`;
    for (const b of [{ do: 'open' }, { do: 'save', id: 'k1', token: TOK }]) {
      const r = await ask(on, b, { cookie });
      expect([r.status, (await r.json()).error, r.headers.getSetCookie()]).toEqual([503, 'busy', []]);
    }
  });

  test('forms, long bodies, wrong tokens and other words are refused; a refused service key falls back to the public one', async () => {
    const on = await fn();
    expect((await ask(on, 'do=drop', { type: 'text/plain' })).status).toBe(415);
    expect((await ask(on, { do: 'save', id: 'k1', token: 'x'.repeat(4000) })).status).toBe(400);
    expect((await ask(on, { do: 'other' })).status).toBe(400);
    expect((await ask(on, null, { method: 'GET' })).status).toBe(405);
    const bad = await ask(on, { do: 'save', id: 'k1', token: 'tok-of-somebody-else-1234' });
    expect([await bad.json(), bad.headers.getSetCookie()]).toEqual([{ ok: false, error: 'denied' }, []]);
    d.set({ refuseService: true });
    expect(await (await ask(on, { do: 'save', id: 'k1', token: TOK }, { env: { SUPABASE_SERVICE_KEY: 'service' } })).json()).toEqual({ ok: true });
  });

  test('the page may talk to the main website: the policy names it', () => {
    expect(readFileSync(resolve(__dirname, '..', '_headers'), 'utf8')).toMatch(/connect-src [^;]*https:\/\/micromobility\.sa /);
  });
});

// ── The page ──
// Served under its real address, with the real function behind /api/keep and the main website's own endpoint played here.
type Site = { d: ReturnType<typeof db>; own: string[]; web: string[]; opt: { fail?: boolean; slow?: number; webCode?: boolean; webFail?: boolean } };
async function site(page: Page, context: BrowserContext, baseURL: string, fixtures: Record<string, unknown> = {}, wait = 20000): Promise<Site> {
  const d = db(), on = await fn(), own: string[] = [], web: string[] = [], opt: Site['opt'] = {};
  await page.addInitScript((ms) => { (window as unknown as { __kpWait?: number }).__kpWait = ms; }, wait);
  await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [], 'rpc:customer_token_ok': true, 'rpc:customer_profile': [RIDER], ...fixtures } as never);
  await page.route(`${APP}/**`, async (route) => { const u = new URL(route.request().url()); await route.fulfill({ response: await route.fetch({ url: baseURL + u.pathname + u.search }) }); });
  await page.route(`${APP}/api/keep`, async (route) => {
    const body = route.request().postData() || '';
    own.push(JSON.parse(body).do);
    if (opt.fail) return route.abort();
    const cookie = (await context.cookies(APP)).map((c) => `${c.name}=${c.value}`).join('; ');
    const r = await ask(on, body, { cookie });
    if (opt.slow) await new Promise((x) => setTimeout(x, opt.slow));
    await route.fulfill({ status: r.status, headers: { 'content-type': 'application/json', 'set-cookie': r.headers.getSetCookie().join('\n') }, body: await r.text() }).catch(() => {});
  });
  await page.route(`${WEB}/api/account/keep`, async (route) => {
    const cors = { 'access-control-allow-origin': APP, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const what = JSON.parse(route.request().postData() || '{}').do;
    web.push(what);
    if (opt.webFail) return route.abort();
    if (what === 'drop') await context.clearCookies({ name: 'mm_in' });
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(what === 'code' ? (opt.webCode ? { ok: true, code: CODE } : { ok: false, error: 'gone' }) : { ok: true }) });
  });
  return { d, own, web, opt };
}
const letters = async (c: BrowserContext) => (await c.cookies(APP)).find((x) => x.name === 'mm_in')?.value ?? '';
const kept = async (c: BrowserContext) => !!(await c.cookies(APP)).find((x) => x.name === '__Host-mm_keep');
const mark = (c: BrowserContext, value: string) => c.addCookies([{ name: 'mm_in', value, domain: '.micromobility.sa', path: '/', secure: true, sameSite: 'Lax' }]);
const who = (page: Page) => page.evaluate('(S.loggedIn||{}).id||null');
const signIn = async (page: Page, remember = true) => {
  await page.evaluate(`S.rememberMe=${remember};S.loggedIn=${JSON.stringify(RIDER)};setSession(S.loggedIn);renderTopbarRight();goLanding();`);
};
const forget = (page: Page) => page.evaluate(`localStorage.removeItem('cq_session');sessionStorage.removeItem('cq_session')`); // what Safari does after seven days
const up = async (page: Page, path = '/') => { await page.goto(APP + path); await waitForSb(page); await page.waitForFunction('_bootDone&&document.querySelector("#loading-screen").style.display==="none"', null, { timeout: 15000 }); };

test.describe('@customer the page and the kept sign-in', () => {
  let s: Site;
  test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); s.d.back(); });

  test('a newcomer asks nothing', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await up(page);
    expect([await who(page), s.own, s.web]).toEqual([null, [], []]);
    await expect(page.locator('#a-identifier')).toBeVisible();
  });

  test('a sign-in outlives what Safari deletes, and the page the rider wanted opens', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await up(page);
    await signIn(page);
    await expect.poll(() => letters(context)).toBe('b');
    await forget(page);
    await up(page, '/my-bookings');
    expect(await who(page)).toBe('k1');
    expect(s.own).toEqual(['save', 'open']); // its own answer is not saved again
    await expect(page.locator('#auth-modal')).toBeHidden(); // nor is the sign-in form left standing over the page
    expect(new URL(page.url()).pathname).toBe('/my-bookings');
    await up(page); // a remembered sign-in asks nothing more
    expect(s.own).toEqual(['save', 'open']);
  });

  test('a profile saved is no sign-in; a new token is', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await up(page);
    await signIn(page);
    await page.evaluate(`setSession({...S.loggedIn,height:180})`);
    await expect.poll(() => s.own).toEqual(['save']);
    await page.evaluate(`setSession({...S.loggedIn,session_token:'another-token-0123456789'})`);
    await expect.poll(() => s.own).toEqual(['save', 'save']);
  });

  test('a rider signed in before this came is kept without a word', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await page.addInitScript((r) => { if (location.origin === 'https://experiences.micromobility.sa') localStorage.setItem('cq_session', JSON.stringify(r)); }, RIDER);
    await up(page);
    await expect.poll(() => kept(context), { timeout: 10000 }).toBe(true);
    expect(s.own).toEqual(['save']);
  });

  test('signed in on the main website: a one-time code signs in here, once', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!, { 'rpc:customer_handoff_redeem': [{ id: RIDER.id, name: RIDER.name, session_token: TOK }] });
    s.opt.webCode = true;
    await mark(context, 'w');
    await up(page);
    expect([await who(page), s.web]).toEqual(['k1', ['code']]);
    await expect(page.locator('#auth-modal')).toBeHidden();
    await expect.poll(() => letters(context)).toBe('bw');
  });

  test('Log out ends both, and a reload signs nobody in', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    s.opt.webCode = true;
    await up(page);
    await signIn(page);
    await expect.poll(() => letters(context)).toBe('b');
    await mark(context, 'bw');
    await page.evaluate('doLogout()');
    await expect.poll(() => s.web).toEqual(['drop']);
    expect([s.own, s.d.keys.size, await kept(context), await letters(context)]).toEqual([['save', 'drop'], 0, false, '']);
    await up(page);
    expect([await who(page), s.own.length, s.web.length]).toEqual([null, 2, 1]);
  });

  test('Log out right after a sign-in waits for its answer and takes it away', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await up(page);
    s.opt.slow = 700;
    await signIn(page);
    await expect.poll(() => s.own).toEqual(['save']);
    await page.evaluate('doLogout()');
    await expect.poll(() => s.own).toEqual(['save', 'drop']);
    await expect.poll(async () => [s.d.keys.size, await kept(context), await letters(context)]).toEqual([0, false, '']);
    expect(await who(page)).toBeNull();
  });

  test('Log out with no signal: nothing signs in afterwards, and it is told once there is one', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    s.opt.webCode = true;
    await up(page);
    await signIn(page);
    await expect.poll(() => letters(context)).toBe('b');
    await mark(context, 'bw');
    s.opt.fail = true; s.opt.webFail = true;
    await page.evaluate('doLogout()');
    await expect.poll(() => s.web.length).toBe(1);
    expect([await kept(context), await letters(context)]).toEqual([true, '']); // the key itself could not be reached
    await up(page);
    expect([await who(page), s.own.includes('open'), s.web.includes('code')]).toEqual([null, false, false]);
    s.opt.fail = false; s.opt.webFail = false;
    await up(page);
    await expect.poll(async () => [s.d.keys.size, await kept(context), await page.evaluate(`localStorage.getItem('cq_out')`)]).toEqual([0, false, null]);
    expect(await who(page)).toBeNull();
  });

  test('logged out on the main website: this site is too, at the next start and behind an open page', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await up(page);
    await signIn(page);
    await expect.poll(() => kept(context)).toBe(true);
    const off = () => context.addCookies([{ name: '__Host-mm_off', value: '1', url: APP, secure: true, sameSite: 'Lax' }]);
    await off();
    await page.evaluate(`document.dispatchEvent(new Event('visibilitychange'))`);
    expect(await who(page)).toBeNull();
    await signIn(page); // a sign-in here takes the mark away
    expect((await context.cookies(APP)).some((c) => c.name === '__Host-mm_off')).toBe(false);
    await off(); // at once: the save still on its way must not take it away
    await expect.poll(() => s.d.keys.size).toBe(1);
    await up(page);
    expect([await who(page), await page.evaluate(`localStorage.getItem('cq_session')`)]).toEqual([null, null]);
    await expect(page.locator('#a-identifier')).toBeVisible();
  });

  test('no answer in three seconds: the sign-in page, and the late answer signs nobody in', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!, {}, 0); // the page's own three seconds
    await up(page);
    await signIn(page);
    await expect.poll(() => letters(context)).toBe('b');
    await forget(page);
    s.opt.slow = 5000;
    const at = Date.now();
    await page.goto(APP + '/');
    await expect.poll(() => s.own).toContain('open');
    await expect(page.locator('#loading-screen')).toBeVisible(); // the calm first screen, not the form
    await expect(page.locator('#a-identifier')).toBeVisible({ timeout: 15000 });
    await page.waitForFunction('_bootDone');
    await page.waitForTimeout(Math.max(0, 7000 - (Date.now() - at)));
    expect(await who(page)).toBeNull();
  });

  test('a slow answer for the last sign-in never takes the place of the next person\'s key', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!, {}, 300);
    await up(page);
    await signIn(page);
    await expect.poll(() => letters(context)).toBe('b');
    await forget(page);
    s.opt.slow = 6000; // the question is still on its way when they sign in by hand
    await up(page);
    expect(await who(page)).toBeNull();
    s.opt.slow = 0;
    await signIn(page);
    await expect.poll(() => s.own, { timeout: 15000 }).toEqual(['save', 'open', 'save']);
    await page.waitForTimeout(6000);
    expect((await context.cookies(APP)).find((c) => c.name === '__Host-mm_keep')?.value).toBe([...s.d.keys.keys()].pop());
  });

  test('Log out deletes the key even when the letter that names it is lost', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await up(page);
    await signIn(page);
    await expect.poll(() => kept(context)).toBe(true);
    await up(page); // another visit
    await context.clearCookies({ name: 'mm_in' });
    await page.evaluate('doLogout()');
    await expect.poll(async () => [s.d.keys.size, await kept(context)]).toEqual([0, false]);
  });

  test('logged out on the main website and signed in there again: this page ends its own sign-in alone', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await up(page);
    await signIn(page);
    await expect.poll(() => kept(context)).toBe(true);
    await context.addCookies([{ name: '__Host-mm_off', value: '1', url: APP, secure: true, sameSite: 'Lax' }]);
    await mark(context, 'w');
    await page.evaluate(`setSession({...S.loggedIn,height:180})`); // a profile read that lands first takes no mark away
    await page.evaluate(`document.dispatchEvent(new Event('visibilitychange'))`);
    expect(await who(page)).toBeNull();
    await expect.poll(() => s.own).toEqual(['save', 'drop']);
    await page.waitForTimeout(300);
    expect([s.web, await letters(context)]).toEqual([[], 'w']);
  });

  test('a log out nobody heard is still told when the next person signs in without Remember me', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await up(page);
    await signIn(page);
    await expect.poll(() => kept(context)).toBe(true);
    s.opt.fail = true;
    await page.evaluate('doLogout()');
    await expect.poll(() => s.own).toEqual(['save', 'drop']);
    s.opt.fail = false;
    await signIn(page, false);
    await expect.poll(async () => [s.d.keys.size, await kept(context)]).toEqual([0, false]);
    expect(await who(page)).toBe('k1');
  });

  test('a log out still owed to the main website is dropped once they signed in there again', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await up(page);
    await signIn(page);
    await expect.poll(() => kept(context)).toBe(true);
    await mark(context, 'bw');
    await page.evaluate(`localStorage.setItem('cq_out','w')`);
    await up(page);
    await page.evaluate(`window.dispatchEvent(new Event('online'))`);
    await page.waitForTimeout(500);
    expect([s.web, await page.evaluate(`localStorage.getItem('cq_out')`), await who(page)]).toEqual([[], null, 'k1']);
  });

  test('a ?signin= link never swaps the kept rider for its own account without asking', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!, { 'rpc:customer_handoff_redeem': [{ id: 'x9', name: 'Spec Sender', session_token: 'tok-sender-0123456789abcdef' }] });
    await up(page);
    await signIn(page);
    await expect.poll(() => letters(context)).toBe('b');
    await forget(page);
    await up(page, `/?signin=${CODE}`);
    expect(await who(page)).toBe('k1');
    expect(await page.evaluate(`JSON.parse(localStorage.getItem('cq_session')).id`)).toBe('k1');
    await expect(page.locator('#confirm-modal .confirm-box')).toContainText('Sign in as'); // they are asked
  });

  test('Remember me off keeps nothing, and lets go of what was kept', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await up(page);
    await signIn(page, false);
    await page.waitForTimeout(300);
    expect([s.own, await kept(context)]).toEqual([[], false]);
    await page.evaluate('doLogout()');
    await signIn(page);
    await expect.poll(() => kept(context)).toBe(true);
    await page.evaluate(`S.rememberMe=false;setSession({...S.loggedIn,session_token:'another-token-0123456789'})`);
    await expect.poll(() => kept(context)).toBe(false);
    expect(await who(page)).toBe('k1');
  });

  test('never on a staff or kiosk device', async ({ page, context, baseURL }) => {
    s = await site(page, context, baseURL!);
    await mark(context, 'b');
    await page.addInitScript(() => localStorage.setItem('cq_kiosk', '1'));
    await up(page);
    await signIn(page);
    await page.waitForTimeout(300);
    expect([s.own, s.web]).toEqual([[], []]);
  });
});

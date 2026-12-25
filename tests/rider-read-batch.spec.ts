import { test, expect, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { stubSupabase, waitForSb } from './helpers/supabase';

// "On peak hours the system is crashing and lagging so much" (the user, 2026-12-11). A rider's page sent about 30
// requests in its first minute and 100 to 160 riders opening it in the same hour ran the database's web layer out of
// connections. A rider's own reads asked together now go as one request (rider_read_batch), what every rider gets the
// same answer to comes from Cloudflare's cache (/api/pub), and the error log is not written while the server is strained.

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const json = { ...cors, 'content-type': 'application/json' };
const ARGS = { p_id: 'c1', p_token: 'tok' };

async function boot(page: Page, init?: () => void) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [] });
  if (init) await page.addInitScript(init);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForTimeout(400); // the boot's own reads are done
}

/** Counts the requests to each RPC from now on. */
function countRpcs(page: Page) {
  const seen: string[] = [];
  page.on('request', (r) => {
    const m = /\/rest\/v1\/rpc\/([^/?]+)/.exec(r.url());
    if (m && r.method() === 'POST') seen.push(m[1]);
  });
  return seen;
}

test.describe('@customer:load a rider\'s reads in one request', () => {
  test('reads asked together travel as one request and each caller gets its own answer', async ({ page }) => {
    await boot(page);
    let sent: { p_calls: { f: string; a: Record<string, unknown> }[] } | null = null;
    await page.route(/\/rest\/v1\/rpc\/rider_read_batch/, async (route) => {
      sent = route.request().postDataJSON();
      const out = sent!.p_calls.map((c) => {
        if (c.f === 'customer_wallet') return { v: { balance: 25, rows: [] } };
        if (c.f === 'my_bookings') return { v: [{ id: 'b1' }] };
        if (c.f === 'customer_token_ok') return { v: true };
        if (c.f === 'customer_lockers') return { e: { code: 'P0001', message: 'LOCKERS_OFF', details: null, hint: null } };
        if (c.f === 'customer_blood_type') return { v: null };
        return { e: { code: 'PGRST202', message: 'not a batched read', details: null, hint: null } };
      });
      return route.fulfill({ status: 200, headers: json, body: JSON.stringify(out) });
    });
    await page.route(/\/rest\/v1\/rpc\/volunteer_me/, (route) => route.fulfill({ status: 200, headers: json, body: JSON.stringify({ alone: true }) }));
    const seen = countRpcs(page);
    const got = await page.evaluate<{ data?: unknown; code?: unknown; message?: unknown }[]>(`(async (a) => {
      const names = ['customer_wallet', 'my_bookings', 'customer_token_ok', 'customer_lockers', 'customer_blood_type', 'volunteer_me'];
      const r = await Promise.all(names.map((n) => sb.rpc(n, a)));
      return r.map((x) => ({ data: x.data, code: x.error && x.error.code, message: x.error && x.error.message }));})(${JSON.stringify(ARGS)})`);
    expect(sent!.p_calls.map((c) => c.f)).toEqual(['customer_wallet', 'my_bookings', 'customer_token_ok', 'customer_lockers', 'customer_blood_type', 'volunteer_me']);
    expect(sent!.p_calls[0].a).toEqual(ARGS);
    expect(got[0].data).toEqual({ balance: 25, rows: [] });
    expect(got[1].data).toEqual([{ id: 'b1' }]);
    expect(got[2].data).toBe(true);
    expect(got[3]).toMatchObject({ data: null, code: 'P0001', message: 'LOCKERS_OFF' }); // one refusal is that caller's alone
    expect(got[4]).toMatchObject({ data: null, code: null });
    expect(got[5].data).toEqual({ alone: true }); // the one the function did not know was asked the old way
    expect(seen.filter((n) => n === 'rider_read_batch')).toHaveLength(1);
    expect(seen.filter((n) => n !== 'rider_read_batch')).toEqual(['volunteer_me']);
  });

  test('a database without the function: every read goes alone, and the page stops asking for it', async ({ page }) => {
    await boot(page);
    await page.evaluate('_batchOff=false'); // a top-level let: not a property of window
    const seen = countRpcs(page);
    const got = await page.evaluate<unknown[]>(`(async (a) => {
      const one = await Promise.all(['customer_wallet', 'customer_care_mine'].map((n) => sb.rpc(n, a)));
      const two = await Promise.all(['customer_wallet', 'customer_care_mine'].map((n) => sb.rpc(n, a)));
      return [...one, ...two].map((x) => x.error);})(${JSON.stringify(ARGS)})`);
    expect(got).toEqual([null, null, null, null]);
    expect(seen.filter((n) => n === 'rider_read_batch').length).toBeLessThanOrEqual(1);
    expect(seen.filter((n) => n === 'customer_wallet')).toHaveLength(2);
    expect(seen.filter((n) => n === 'customer_care_mine')).toHaveLength(2);
  });

  test('the server\'s own refusal reaches every caller, and one read alone is not wrapped', async ({ page }) => {
    await boot(page);
    await page.route(/\/rest\/v1\/rpc\/rider_read_batch/, (route) => route.fulfill({
      status: 500, headers: json, body: JSON.stringify({ code: '57014', message: 'canceling statement due to statement timeout', details: null, hint: null }),
    }));
    await page.evaluate('_batchOff=false'); // a top-level let: not a property of window
    const seen = countRpcs(page);
    const got = await page.evaluate<unknown[]>(`(async (a) => {
      const r = await Promise.all(['customer_wallet', 'customer_care_mine'].map((n) => sb.rpc(n, a)));
      const alone = await sb.rpc('customer_care_mine', a);
      return [...r.map((x) => x.error && x.error.code), alone.error];})(${JSON.stringify(ARGS)})`);
    expect(got).toEqual(['57014', '57014', null]);
    expect(seen).toEqual(['rider_read_batch', 'customer_care_mine']);
  });

  test('the page\'s list and the function\'s list are the same, and every name is a read', () => {
    const src = readFileSync(join(__dirname, '..', 'app.src.html'), 'utf8');
    const names = (re: RegExp) => [...(re.exec(src) as RegExpExecArray)[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    const page = names(/const _BATCH_RPC=new Set\(\[([^\]]+)\]\)/);
    const reads = new Set(names(/const _READ_RPC=new Set\(\[([\s\S]+?)\]\);/));
    const dir = join(__dirname, '..', 'supabase', 'migrations');
    const file = readdirSync(dir).filter((f) => /rider_read_batch/.test(f)).sort().pop() as string;
    const sql = readFileSync(join(dir, file), 'utf8');
    const fn = [...(/c_ok constant text\[\] := array\[([^\]]+)\]/.exec(sql) as RegExpExecArray)[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    // a later migration puts a name in place: ('public.rider_read_batch(jsonb)', the md5 it starts from, the name, ...)
    for (const f of readdirSync(dir).filter((x) => x > file)) for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/'public\.rider_read_batch\(jsonb\)', '[0-9a-f]{32}', '([a-z_]+)'/g)) fn.push(m[1]);
    expect(page.length).toBeGreaterThan(20);
    expect([...page].sort()).toEqual([...fn].sort());
    expect(page.filter((n) => !reads.has(n))).toEqual([]);
    expect(reads.has('rider_read_batch')).toBe(true);
  });

  // Full review 2026-12-22 (app07-2): the hand-kept list had drifted, and 86 reads went out as saves (no lane, the 90 s
  // timeout, the shared cache held off). A function the app calls whose latest definition is STABLE cannot save.
  test('every function the app calls that the database declares STABLE travels as a read', () => {
    const root = join(__dirname, '..');
    const files = ['app.src.html', ...readdirSync(root).filter((f) => /\.js$/.test(f) && !['app.js', 'staff.js', 'service-worker.js'].includes(f))];
    const called = new Set<string>();
    for (const f of files) for (const m of readFileSync(join(root, f), 'utf8').matchAll(/\.rpc\(\s*['"]([a-z_0-9]+)['"]/g)) called.add(m[1]);
    const src = readFileSync(join(root, 'app.src.html'), 'utf8');
    const reads = new Set([...(/const _READ_RPC=new Set\(\[([\s\S]+?)\]\);/.exec(src) as RegExpExecArray)[1].matchAll(/'([a-z_0-9]+)'/g)].map((m) => m[1]));
    const dir = join(root, 'supabase', 'migrations');
    const stable = new Map<string, boolean>(); // the latest definition of each function wins
    const def = /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z_0-9]+)\s*\(([\s\S]*?)\bas\s+(\$[a-z_]*\$)[\s\S]*?\3([^;]*);/gi;
    for (const f of readdirSync(dir).filter((x) => /\.sql$/.test(x)).sort()) {
      for (const m of readFileSync(join(dir, f), 'utf8').matchAll(def)) stable.set(m[1], /\b(stable|immutable)\b/i.test((m[2] + ' ' + m[4]).replace(/--.*/g, '')));
    }
    expect(called.size).toBeGreaterThan(300);
    expect([...called].filter((n) => stable.get(n) && !reads.has(n)).sort()).toEqual([]);
  });
});

test.describe('@customer:load what every rider reads comes from the cache', () => {
  const edgeOn = () => { localStorage.setItem('cq_edge', '1'); };

  test('the shared reads are asked of /api/pub; a save sends the changing ones to the database for a while', async ({ page }) => {
    const pub: string[] = [];
    await page.route(/\/api\/pub\?/, (route) => {
      const u = new URL(route.request().url());
      pub.push(u.searchParams.get('p') || '');
      const p = u.searchParams.get('p') || '';
      const body = p.startsWith('ride_prices') ? [{ id: 'edge-price' }] : p.startsWith('bikes') ? [{ id: 'edge-bike' }] : p === 'rpc/merch_public' ? { edge: true } : [];
      return route.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'x-pub': 'hit' }, body: JSON.stringify(body) });
    });
    await boot(page, edgeOn);
    pub.length = 0;
    const direct: string[] = [];
    page.on('request', (r) => { const m = /\/rest\/v1\/(tags|bikes|ride_prices|rpc\/merch_public)(\?|$)/.exec(r.url()); if (m && r.method() !== 'OPTIONS') direct.push(m[1]); });
    const got = await page.evaluate<unknown[]>(`(async () => {
      const a = await sb.from('ride_prices').select('*');
      const b = await sb.from('bikes').select('id,status');
      const c = await sb.rpc('merch_public');
      const d = await sb.from('tags').select('*'); // not one of the shared reads
      await sb.from('tags').update({ name: 'Q' }).eq('id', 't1'); // a save
      const e = await sb.from('bikes').select('id,status');
      const f = await sb.from('ride_prices').select('*');
      return [a.data, b.data, c.data, d.data, e.data, f.data];})()`);
    expect(got[0]).toEqual([{ id: 'edge-price' }]);
    expect(got[1]).toEqual([{ id: 'edge-bike' }]);
    expect(got[2]).toEqual({ edge: true });
    expect(got[4]).toEqual([]); // the bikes after a save: the database's (the stub's empty list)
    expect(got[5]).toEqual([{ id: 'edge-price' }]); // the prices do not change with a rider's save
    expect(pub).toEqual(['ride_prices?select=*', 'bikes?select=id%2Cstatus', 'rpc/merch_public', 'ride_prices?select=*']);
    expect(direct).toEqual(['tags', 'tags', 'bikes']);
  });

  test('anything but the function\'s own clean answer and the database is asked, once', async ({ page }) => {
    let asked = 0;
    await page.route(/\/api\/pub\?/, (route) => { asked++; return route.fulfill({ status: 502, headers: { 'content-type': 'application/json' }, body: '{"ok":false}' }); });
    await boot(page, edgeOn);
    await page.evaluate('_pubBad.clear();_pubFails=0;_pubOffUntil=0');
    asked = 0;
    const direct: string[] = [];
    page.on('request', (r) => { const m = /\/rest\/v1\/(tags|bikes|ride_prices|rpc\/merch_public)(\?|$)/.exec(r.url()); if (m && r.method() !== 'OPTIONS') direct.push(m[1]); });
    const got = await page.evaluate<unknown[]>(`(async () => {
      const a = await sb.from('ride_prices').select('*');
      const b = await sb.from('ride_prices').select('*');
      return [a.error, b.error, a.data];})()`);
    expect(got).toEqual([null, null, []]);
    expect(asked).toBe(1);
    expect(direct).toEqual(['ride_prices', 'ride_prices']);
    // A failed answer keeps the read off the cache for five minutes, not for the life of the page (full review
    // 2026-12-22, app07-4); a read the function refuses outright (a 4xx) is never asked again.
    expect(await page.evaluate('[..._pubBad.values()].every(v=>v>Date.now()&&v<Date.now()+300001)')).toBe(true);
    await page.evaluate('_pubBad.forEach((v,k)=>_pubBad.set(k,Date.now()-1));_pubFails=0;_pubOffUntil=0');
    await page.evaluate(`sb.from('ride_prices').select('*')`);
    expect(asked).toBe(2);
    await page.unroute(/\/api\/pub\?/);
    await page.route(/\/api\/pub\?/, (route) => { asked++; return route.fulfill({ status: 400, headers: { 'content-type': 'application/json' }, body: '{"ok":false}' }); });
    await page.evaluate('_pubBad.clear();_pubFails=0;_pubOffUntil=0');
    await page.evaluate(`sb.from('ride_prices').select('*')`);
    expect(await page.evaluate('[..._pubBad.values()]')).toEqual([Infinity]); // for good
  });

  test('off the live address nothing is asked of /api/pub', async ({ page }) => {
    let asked = 0;
    await page.route(/\/api\/pub\?/, (route) => { asked++; return route.fulfill({ status: 404, body: '' }); });
    await boot(page);
    await page.evaluate(`sb.from('ride_prices').select('*').then(()=>1)`);
    expect(asked).toBe(0);
  });
});

test.describe('@customer:load the error log under strain', () => {
  test('no line is written while the server is strained, and at most five a minute', async ({ page }) => {
    await boot(page);
    let lines = 0;
    await page.route(/\/rest\/v1\/error_log/, (route) => { lines++; return route.fulfill({ status: 201, headers: json, body: '[]' }); });
    await page.route(/\/api\/log-error/, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: '{"ok":true}' }));
    await page.evaluate(`_errLogN=0;_errLogAt=0;_sbStrain();_logError('while strained','spec',true)`);
    await page.waitForTimeout(200);
    expect(lines).toBe(0);
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('cq_errors') || '[]').some((e: { msg: string }) => e.msg === 'while strained'));
    expect(kept).toBe(true); // the device's own list still has it
    await page.evaluate(`_sbCoolUntil=0;_errLogN=0;_errLogAt=0;for(let i=0;i<9;i++)_logError('line '+i,'spec',true)`);
    await expect.poll(() => lines).toBe(5);
    await page.waitForTimeout(200);
    expect(lines).toBe(5);
  });
});

// functions/api/pub.js, called the way Cloudflare calls it, with the network and the cache stood in for.
test.describe('@build /api/pub answers the shared reads from the cache', () => {
  type Ctx = { request: Request; env: Record<string, string>; waitUntil(p: Promise<unknown>): void };
  const env = { SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'eyJ.anon.key' };

  async function withEdge(run: (get: (path: string, e?: Record<string, string>) => Promise<Response>, calls: { url: string; method: string; auth: string; accept: string; body: string }[], answer: { status: number }) => Promise<void>) {
    const { freshModule } = await import('./helpers/fresh-module');
    const onRequestGet = (await freshModule('functions/api/pub.js')).onRequestGet as (c: Ctx) => Promise<Response>;
    const g = globalThis as unknown as { fetch: unknown; caches?: unknown };
    const realFetch = g.fetch, realCaches = g.caches;
    const store = new Map<string, Response>();
    const calls: { url: string; method: string; auth: string; accept: string; body: string }[] = [];
    const answer = { status: 200 };
    g.fetch = async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
      const h = init.headers || {};
      calls.push({ url: String(url), method: init.method || 'GET', auth: h.Authorization || '', accept: h.Accept || '', body: init.body || '' });
      return new Response(JSON.stringify(answer.status === 200 ? [{ id: 'r' + calls.length }] : { message: 'no' }), { status: answer.status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Range': '0-0/*' } });
    };
    g.caches = { default: { match: async (k: Request) => { const r = store.get(k.url); return r ? r.clone() : undefined; }, put: async (k: Request, r: Response) => { store.set(k.url, r); } } };
    const get = async (path: string, e: Record<string, string> = env) => {
      const waits: Promise<unknown>[] = [];
      const res = await onRequestGet({ request: new Request('https://site.test' + path, { headers: { Authorization: 'Bearer a-staff-sign-in' } }), env: e, waitUntil: (p) => { waits.push(p); } });
      await Promise.all(waits);
      return res;
    };
    try { await run(get, calls, answer); } finally { g.fetch = realFetch; g.caches = realCaches; }
  }

  test('the database is asked once, with the public key, and the next caller gets the kept answer', async () => {
    await withEdge(async (get, calls) => {
      const q = '/api/pub?p=' + encodeURIComponent('bikes?select=id%2Cstatus');
      const a = await get(q);
      expect(a.status).toBe(200);
      expect(a.headers.get('x-pub')).toBe('miss');
      expect(a.headers.get('cache-control')).toBe('no-store');
      expect(a.headers.get('content-range')).toBe('0-0/*');
      expect(await a.json()).toEqual([{ id: 'r1' }]);
      expect(calls).toEqual([{ url: 'https://db.test/rest/v1/bikes?select=id%2Cstatus', method: 'GET', auth: 'Bearer eyJ.anon.key', accept: 'application/json', body: '' }]);
      const b = await get(q);
      expect(b.headers.get('x-pub')).toBe('hit');
      expect(await b.json()).toEqual([{ id: 'r1' }]);
      expect(calls).toHaveLength(1);
      // one object is another answer than the list, kept apart
      const c = await get(q + '&o=1');
      expect(c.headers.get('x-pub')).toBe('miss');
      expect(calls[1].accept).toBe('application/vnd.pgrst.object+json');
      // a function with no arguments is called, not read
      const d = await get('/api/pub?p=rpc/merch_public');
      expect(d.headers.get('x-pub')).toBe('miss');
      expect(calls[2]).toMatchObject({ url: 'https://db.test/rest/v1/rpc/merch_public', method: 'POST', body: '{}' });
    });
  });

  test('what is not one of the shared reads, and what the database refuses, is not answered as its own', async () => {
    await withEdge(async (get, calls, answer) => {
      for (const p of ['customers?select=*', 'rpc/customer_login', 'rpc/merch_public?x=1', 'bikes/../customers', 'bikes?select=id#x', '']) {
        const r = await get('/api/pub?p=' + encodeURIComponent(p));
        expect(r.status, p).toBe(400);
        expect(r.headers.get('x-pub'), p).toBeNull();
      }
      expect(calls).toHaveLength(0);
      answer.status = 401;
      const refused = await get('/api/pub?p=' + encodeURIComponent('inventory?select=*'));
      expect(refused.status).toBe(502);
      expect(refused.headers.get('x-pub')).toBeNull();
      answer.status = 200;
      const after = await get('/api/pub?p=' + encodeURIComponent('inventory?select=*'));
      expect(after.headers.get('x-pub')).toBe('miss'); // the refusal was not kept
      const unset = await get('/api/pub?p=ride_prices', {});
      expect(unset.status).toBe(501);
    });
  });
});

// Full review 2026-12-22 (resilience-3): the browser's own notices are not the app's errors.
test.describe('@customer:load harmless browser noise', () => {
  test('a ResizeObserver notice or a foreign "Script error." is not logged; a real error still is; a cancelled request has no red message', async ({ page }) => {
    await boot(page);
    await page.route(/\/rest\/v1\/error_log/, (route) => route.fulfill({ status: 201, headers: json, body: '[]' }));
    await page.route(/\/api\/log-error/, (route) => route.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: '{"ok":true}' }));
    const kept = () => page.evaluate(`JSON.parse(localStorage.getItem('cq_errors')||'[]').map(x=>x.msg)`) as Promise<string[]>;
    await page.evaluate(`localStorage.removeItem('cq_errors');_errToastAt=0;
      window.dispatchEvent(new ErrorEvent('error',{message:'ResizeObserver loop completed with undelivered notifications.'}));
      window.dispatchEvent(new ErrorEvent('error',{message:'Script error.'}));`);
    expect(await kept()).toEqual([]);
    expect(await page.evaluate('_errToastAt')).toBe(0);
    await page.evaluate(`window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection',{promise:Promise.resolve(),reason:new DOMException('The user aborted a request.','AbortError')}))`);
    expect(await kept()).toEqual(['The user aborted a request.']);
    expect(await page.evaluate('_errToastAt')).toBe(0);
    await page.evaluate(`window.dispatchEvent(new ErrorEvent('error',{message:'Script error.',filename:location.origin+'/app.js',lineno:3}))`);
    expect((await kept()).length).toBe(2);
    expect(await page.evaluate('_errToastAt')).toBeGreaterThan(0);
  });
});

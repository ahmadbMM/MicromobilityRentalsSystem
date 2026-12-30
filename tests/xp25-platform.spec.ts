import { test, expect, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { brotliCompressSync } from 'node:zlib';
import { join, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AddressInfo } from 'node:net';
import { stubRealtime, stubSupabase, waitForSb } from './helpers/supabase';
import { freshModule } from './helpers/fresh-module';
import { appSrc } from './helpers/app-src';

// The app opens once, each phone fetches the language it reads, and the big files go out tightly packed (25 December 2026).
// The worker specs run a real one against a server that answers as the live site does: the page with NO ETag, and no two
// answers of it the same bytes. The suite's own server sends an ETag, which is why the double start was never seen here.
declare const _mT: Record<string, unknown>, _mW: Record<string, unknown>; // app.src.html: the later pages' tables and words
const ROOT = process.cwd();
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
};
type Ship = { code: string; files: Record<string, string>; hash: string; rows: number };
type Cut = { lazyModules: (src: string) => { name: string; file: string; v: string }[]; shipModule: (name: string, src: string) => Promise<Ship> };
const cutter = () => import(pathToFileURL(join(ROOT, 'scripts/cut-words.mjs')).href) as Promise<Cut>;
const MARK = /<meta name="mm-build" content="([a-f0-9]{10})">/;
const NEXT = 'abcdef0123';

/** page: the page is the next build's; worker: the worker is too; bare: neither page carries a mark; cut: the lazy modules
 *  ship as in dist/ (English, each other language apart); noWords: those files do not come; down: nothing does. */
type State = { page?: boolean; worker?: boolean; bare?: boolean; cut?: boolean; noWords?: boolean; arV?: string; down?: boolean; slow?: string };
async function site(state: State) {
  const asked: string[] = [];
  let n = 0;
  const ships = new Map<string, Promise<Ship>>();
  const ship = (name: string) => {
    if (!ships.has(name)) ships.set(name, cutter().then((c) => c.shipModule(name, readFileSync(join(ROOT, `${name}.js`), 'utf8'))));
    return ships.get(name)!;
  };
  const server = createServer((req, res) => {
    void (async () => {
      if (state.down) { req.socket.destroy(); return; }
      const path = decodeURIComponent(new URL(req.url || '/', 'http://x').pathname);
      asked.push(path);
      const send = (body: Buffer | string, type: string, status = 200) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-cache' }); res.end(body); };
      if (path === '/api/push-key') { send('', 'text/plain', 204); return; }
      if (path.startsWith('/api/')) { send('no', 'text/plain', 404); return; }
      const words = /^\/lang\/m-(.+)-([a-z]{2})\.js$/.exec(path);
      if (words) {
        const file = state.cut && !state.noWords ? (await ship(words[1])).files[words[2]] : undefined;
        send(file || '', TYPES['.js'], file ? 200 : 404); return;
      }
      if (state.cut && /^\/[a-z-]+\.js$/.test(path) && !/^\/(?:app|staff|service-worker)\.js$/.test(path)) {
        const { code } = await ship(path.slice(1, -3));
        if (state.slow === path) await expect.poll(() => state.slow, { timeout: 15000 }).toBeUndefined(); // held until the spec lets it go
        send(code, TYPES['.js']); return;
      }
      let body: Buffer | string = await readFile(join(ROOT, path === '/' ? 'index.html' : path));
      if (path === '/') {
        let html = body.toString('utf8');
        if (state.page) html = html.replace(MARK, `<meta name="mm-build" content="${NEXT}">`);
        if (state.bare) html = html.replace(MARK, '');
        if (state.arV) html = html.replace(/"?ar"?:"[a-f0-9]{10}"/g, `ar:"${state.arV}"`);
        body = `${html}<!-- ${++n} -->`;
      }
      if (path === '/service-worker.js') {
        let sw = body.toString('utf8');
        if (state.worker) sw = sw.replace(/const CACHE = '[^']*';/, `const CACHE = 'mmcq-${NEXT}';`);
        if (state.arV) sw = sw.replace(/"ar":"[a-f0-9]{10}"/, `"ar":"${state.arV}"`);
        body = sw;
      }
      send(body, TYPES[extname(path === '/' ? '.html' : path)] || TYPES[extname(path)] || (path === '/' ? 'text/html' : 'application/octet-stream'));
    })().catch(() => { res.writeHead(404); res.end('not found'); });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, asked, close: () => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()); }) };
}
/** Opens the page and waits until a worker looks after it; `loads` counts every page start from then on. */
async function visit(page: Page, url: string, path = '') {
  const loads: string[] = [];
  page.on('domcontentloaded', () => { loads.push(page.url()); });
  await page.route(/supabase\.co|open-meteo\.com|cloudflareinsights\.com/, (r) => r.abort());
  await stubRealtime(page);
  await page.goto(url + path, { waitUntil: 'load' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });
  await page.waitForFunction(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!r && !!r.active && r.active.state === 'activated'; });
  return loads;
}
const mark = (page: Page) => page.evaluate(() => (document.querySelector('meta[name="mm-build"]') as HTMLMetaElement | null)?.content || '');
const kept = (page: Page) => page.evaluate(async () => {
  const out: string[] = [];
  for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) { const u = new URL(r.url); out.push(u.pathname + u.search); }
  return out;
});
const update = (page: Page) => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r!.update(); });

test.describe('@platform the app opens once', () => {
  test.use({ serviceWorkers: 'allow' });

  test('a second visit starts the page once: the fresh copy has the same mark, though no byte tells', async ({ page }) => {
    const s = await site({});
    try {
      const loads = await visit(page, s.url);
      loads.length = 0;
      const before = s.asked.filter((p) => p === '/').length;
      await page.goto(s.url, { waitUntil: 'load' });
      await expect.poll(() => s.asked.filter((p) => p === '/').length).toBe(before + 1); // the worker did ask for the fresh page
      await page.waitForTimeout(4000);
      expect(loads).toHaveLength(1);
      await expect(page.locator('#upd-bar')).toHaveCount(0);
    } finally { await s.close(); }
  });

  // cx30 96: with a page already on screen (the sign-in form is there from the first paint) a rider's visit is not restarted
  test('a new build waits for the next opening: this visit is not restarted and shows no bar, the next one runs it', async ({ page }) => {
    const state: State = {};
    const s = await site(state);
    try {
      const loads = await visit(page, s.url);
      expect(await mark(page)).toBe(MARK.exec(readFileSync(join(ROOT, 'index.html'), 'utf8'))![1]);
      state.page = true; state.worker = true;
      loads.length = 0;
      await page.goto(s.url, { waitUntil: 'load' }).catch(() => {});
      await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('mmcq-'))).catch(() => []), { timeout: 20000 }).toEqual([`mmcq-${NEXT}`]);
      await page.waitForTimeout(2500);
      expect(loads.length).toBe(1);
      await expect(page.locator('#upd-bar')).toHaveCount(0);
      await page.goto(s.url, { waitUntil: 'load' });
      expect(await mark(page)).toBe(NEXT);
      await page.waitForTimeout(2500);
      expect(loads.length).toBe(2);
      await expect(page.locator('#upd-bar')).toHaveCount(0);
    } finally { await s.close(); }
  });

  test('a worker that arrives late with the build the page already runs says nothing; one with another build waits, with no bar', async ({ page }) => {
    const state: State = {};
    const s = await site(state);
    try {
      await visit(page, s.url);
      await page.keyboard.press('Shift'); // in use
      const own = await mark(page);
      const tell = (m?: string) => page.evaluate((x) => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'shell-updated', ...(x ? { mark: x } : {}) } })), m);
      await tell(own);
      await page.waitForTimeout(500);
      await expect(page.locator('#upd-bar')).toHaveCount(0);
      state.worker = true; state.page = true;
      await update(page);
      await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((k) => k.startsWith('mmcq-'))).catch(() => []), { timeout: 20000 }).toEqual([`mmcq-${NEXT}`]);
      await page.waitForTimeout(1000);
      await expect(page.locator('#upd-bar')).toHaveCount(0);
      expect(await mark(page)).toBe(own);
      await page.goto(s.url, { waitUntil: 'load' });
      expect(await mark(page)).toBe(NEXT);
    } finally { await s.close(); }
  });

  test('a page from before the mark counts as another build: the next opening has the mark', async ({ page }) => {
    const state: State = { bare: true };
    const s = await site(state);
    try {
      await visit(page, s.url);
      state.bare = false;
      await page.goto(s.url, { waitUntil: 'load' }).catch(() => {});
      await expect.poll(async () => { await page.goto(s.url, { waitUntil: 'load' }).catch(() => {}); return mark(page); }, { timeout: 20000 }).toMatch(/^[a-f0-9]{10}$/);
    } finally { await s.close(); }
  });

  test('the phone asks for a new version when the page comes back on screen, once in five minutes', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-28T09:00:00Z') });
    const s = await site({});
    try {
      await visit(page, s.url);
      await page.waitForTimeout(500);
      const asks = () => s.asked.filter((p) => p === '/service-worker.js').length;
      const back = () => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
      const n = asks();
      await back(); await page.waitForTimeout(500);
      expect(asks()).toBe(n); // just opened
      await page.clock.fastForward(5 * 60 * 1000 + 1000);
      await back(); await back();
      await expect.poll(asks).toBe(n + 1);
      await page.waitForTimeout(500);
      expect(asks()).toBe(n + 1);
    } finally { await s.close(); }
  });
});

test.describe('@platform each phone keeps the language it reads', () => {
  test.use({ serviceWorkers: 'allow' });

  test('English: no other language is fetched or kept; Arabic picked later is kept then', async ({ page }) => {
    const s = await site({});
    try {
      await visit(page, s.url);
      await page.waitForTimeout(1500);
      expect(s.asked.filter((p) => p.startsWith('/lang/'))).toEqual([]);
      expect((await kept(page)).filter((p) => p.startsWith('/lang/'))).toEqual([]);
      await page.evaluate(`setLang('ar')`);
      await expect.poll(async () => (await kept(page)).some((p) => /^\/lang\/ar\.json\?v=/.test(p))).toBe(true);
    } finally { await s.close(); }
  });

  test('Arabic: one visit, then no signal, and the app opens in Arabic; the next version brings its new words with it', async ({ page }) => {
    const state: State = {};
    const s = await site(state);
    try {
      await visit(page, s.url, '?lang=ar');
      await expect.poll(async () => (await kept(page)).some((p) => /^\/lang\/ar\.json\?v=/.test(p))).toBe(true);
      state.down = true;
      await page.goto(`${s.url}?lang=ar`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(`typeof S!=='undefined'&&S.lang==='ar'&&Object.keys(LANG.ar).length>500`);
      expect(await page.evaluate(() => document.documentElement.dir)).toBe('rtl');
      state.down = false; state.worker = true; state.page = true; state.arV = '0123456789';
      await update(page);
      await expect.poll(() => kept(page).then((k) => k.includes('/lang/ar.json?v=0123456789')).catch(() => false), { timeout: 20000 }).toBe(true);
    } finally { await s.close(); }
  });
});

test.describe('@platform the later pages\' words, one file per language', () => {

  test('every module, every language: the words put back are the ones the source holds', async ({ page }) => {
    test.slow();
    const cut = await cutter();
    const mods = cut.lazyModules(appSrc());
    expect(mods.length).toBeGreaterThan(17);
    // each module's top tables, whole and cut + filled, read in the page's own _mFill
    await stubSupabase(page, {});
    await page.goto('/'); await waitForSb(page);
    let rows = 0;
    for (const m of mods) {
      const src = readFileSync(join(ROOT, m.file), 'utf8'), ship = await cut.shipModule(m.name, src);
      rows += ship.rows;
      if (!ship.rows) { expect(Object.keys(ship.files)).toEqual([]); continue; }
      expect(Object.keys(ship.files).sort()).toEqual(m.name === 'staff-results' ? ['ar', 'bn', 'es', 'fr', 'hi', 'ms', 'ne', 'pt', 'tl', 'ur'] : ['ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ja', 'ms', 'ne', 'pt', 'ru', 'tl', 'ur', 'zh']);
      const bad = await page.evaluate(({ name, whole, small, files }) => {
        const names = /_mTables\("[a-z-]+",\{([\w$,:]+)\}\)/.exec(small)![1].split(',').map((x) => x.split(':')[0]);
        // the statements that make the tables: run each text in a function of its own, its page code never called
        const run = (code: string) => (0, eval)(`(function(){${code.replace(/window\._mTables&&_mTables\(/, 'window.__t&&window.__t(')}\n;return{${names.map((n) => `${n}:typeof ${n}==='undefined'?null:${n}`).join(',')}};})()`) as Record<string, unknown>;
        const A = run(whole), B = run(small);
        _mT[name] = B;
        for (const f of files) (0, eval)(f);
        const out: string[] = [];
        const walk = (a: unknown, b: unknown, at: string) => {
          if (Array.isArray(a) && a.length === 11 && a.every((x) => typeof x === 'string')) {
            const y = b as string[];
            a.forEach((w, i) => { if ((y[i] || y[0]) !== (w || a[0])) out.push(`${at}[${i}]`); });
            return;
          }
          if (a && typeof a === 'object') for (const k of Object.keys(a)) walk((a as Record<string, unknown>)[k], (b as Record<string, unknown>)?.[k], `${at}.${k}`);
        };
        for (const n of names) walk(A[n], B[n], n);
        delete _mT[name]; delete _mW[name];
        return out.slice(0, 5);
      }, { name: m.name, whole: src, small: ship.code, files: Object.values(ship.files) });
      expect(bad, m.file).toEqual([]);
    }
    expect(rows).toBeGreaterThan(500);
  });
});

test.describe('@platform a language file fetched with its page', () => {
  const open = async (page: Page, state: State, lang: string) => {
    const s = await site(state);
    await stubSupabase(page, {});
    await page.goto(`${s.url}?lang=${lang}`); await waitForSb(page);
    await page.waitForFunction(`S.lang==='${lang}'&&_langLoaded('${lang}')`);
    return s;
  };
  // one row of rider-results.js that differs in every language
  const row = async () => { const src = readFileSync(join(ROOT, 'rider-results.js'), 'utf8'); const m = /\n {2}(\w+): (\['(?:[^'\\]|\\.)*'(?:, '(?:[^'\\]|\\.)*'){10}\])/.exec(src)!; return { key: m[1], cells: (0, eval)(m[2]) as string[] }; };

  test('the reader\'s words come in front of the page, English fetches none, a language picked later is added', async ({ page }) => {
    const s = await open(page, { cut: true }, 'fr');
    try {
      const r = await row();
      expect(await page.evaluate(`_rslLoad()`)).toBe(true);
      expect(await page.evaluate(`[RSF_T.${r.key}[0],RSF_T.${r.key}[2],RSF_T.${r.key}[1]||'']`)).toEqual([r.cells[0], r.cells[2], '']);
      expect(s.asked.filter((p) => p.startsWith('/lang/m-'))).toEqual(['/lang/m-rider-results-fr.js']);
      await page.evaluate(`setLang('ar')`);
      await page.waitForFunction(`_langLoaded('ar')`);
      expect(await page.evaluate(`RSF_T.${r.key}[1]`)).toBe(r.cells[1]);
      await page.evaluate(`setLang('en')`);
      s.asked.length = 0;
      expect(await page.evaluate(`_mchLoad()`)).toBe(true);
      expect(s.asked.filter((p) => p.startsWith('/lang/m-'))).toEqual([]);
    } finally { await s.close(); }
  });

  test('a language changed while the page is on its way: that one\'s words are asked for at once', async ({ page }) => {
    const state: State = { cut: true, slow: '/rider-results.js' };
    const s = await open(page, state, 'fr');
    try {
      const r = await row();
      await page.evaluate(`loadLangPack('ar')`); // Arabic's main words are here already, so the change itself has nothing to wait for
      await page.evaluate(`void _rslLoad()`);
      await expect.poll(() => s.asked.includes('/rider-results.js')).toBe(true);
      await page.evaluate(`setLang('ar')`);
      state.slow = undefined;
      await page.waitForFunction(`typeof RSF_T!=='undefined'`);
      await page.waitForFunction(`_langLoaded('ar')`, null, { timeout: 3000 }); // it was the retry's first wait, 5 s of English
      expect(await page.evaluate(`RSF_T.${r.key}[1]`)).toBe(r.cells[1]);
    } finally { await s.close(); }
  });

  test('a file that does not come leaves English, and the next try puts the words in', async ({ page }) => {
    const state: State = { cut: true, noWords: true };
    const s = await open(page, state, 'ar');
    try {
      const r = await row();
      expect(await page.evaluate(`_rslLoad()`)).toBe(true); // the page itself came
      expect(await page.evaluate(`RSF_T.${r.key}[1]||RSF_T.${r.key}[0]`)).toBe(r.cells[0]);
      state.noWords = false;
      await page.waitForFunction(`_langLoaded('ar')`, null, { timeout: 15000 }); // _langRetryLater's first wait is 5 s
      expect(await page.evaluate(`RSF_T.${r.key}[1]`)).toBe(r.cells[1]);
    } finally { await s.close(); }
  });
});

test.describe('@platform the packed copies', () => {
  type Ctx = { method?: string; headers?: Record<string, string>; cf?: { clientAcceptEncoding?: string }; path?: string; assets?: (req: Request) => Promise<Response> | Response; env?: Record<string, unknown> };
  const TAG = '"copy-1"';
  const store = (req: Request) => (req.headers.get('if-none-match') === TAG ? new Response(null, { status: 304, headers: { etag: TAG } })
    : new Response('PACKED', { headers: { etag: TAG, 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff' } }));
  const ask = async (o: Ctx) => {
    const { onRequest } = await import(pathToFileURL(join(ROOT, 'functions/_middleware.js')).href) as { onRequest: (c: unknown) => Promise<Response> };
    const request = new Request(`https://experiences.micromobility.sa${o.path || '/app.js?v=0123456789'}`, { method: o.method || 'GET', headers: o.headers || {} });
    if (o.cf) Object.defineProperty(request, 'cf', { value: o.cf });
    const seen: string[] = [];
    const assets = { fetch: async (r: Request) => { seen.push(new URL(r.url).pathname); return (o.assets || store)(r); } };
    const res = await onRequest({ request, env: { ASSETS: assets, ...(o.env || {}) }, next: () => new Response('PLAIN', { headers: { 'content-type': 'application/javascript' } }) });
    return { res, seen, text: await res.text() };
  };
  const BR = { 'accept-encoding': 'gzip, deflate, br, zstd' };

  test('a browser that reads brotli gets the copy, named and kept as the plain file is', async () => {
    for (const [path, type] of [['/app.js?v=0123456789', 'text/javascript'], ['/app.css?v=0123456789', 'text/css'], ['/staff.js?v=0123456789', 'text/javascript']]) {
      const { res, seen, text } = await ask({ path, headers: BR });
      expect(text).toBe('PACKED');
      expect(seen).toEqual([`${path.split('?')[0]}.br`]);
      expect(res.headers.get('content-encoding')).toBe('br');
      expect(res.headers.get('content-type')).toContain(type);
      expect(res.headers.get('vary')).toBe('Accept-Encoding');
      expect(res.headers.get('etag')).toBe(TAG);
      expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    }
    const same = await ask({ headers: { ...BR, 'if-none-match': TAG } });
    expect([same.res.status, same.text, same.res.headers.get('content-encoding')]).toEqual([304, '', null]);
    const weak = await ask({ headers: { ...BR, 'if-none-match': `W/${TAG}` } });
    expect(weak.res.status).toBe(304);
    const head = await ask({ method: 'HEAD', headers: BR });
    expect([head.res.status, head.text, head.res.headers.get('content-encoding')]).toEqual([200, '', 'br']);
  });

  test('anything else gets the plain file', async () => {
    const plain = async (o: Ctx) => { const { res, text } = await ask(o); expect([text, res.headers.get('content-encoding')], JSON.stringify(o)).toEqual(['PLAIN', null]); };
    await plain({});
    await plain({ headers: { 'accept-encoding': 'gzip, deflate' } });
    await plain({ headers: { 'accept-encoding': 'gzip, br;q=0' } });
    await plain({ headers: BR, cf: { clientAcceptEncoding: 'gzip' } }); // Cloudflare writes br into the header whatever the browser said
    await plain({ headers: BR, cf: { clientAcceptEncoding: '' } });
    await plain({ headers: { ...BR, range: 'bytes=0-99' } });
    await plain({ headers: BR, method: 'POST' });
    await plain({ headers: BR, env: { MM_PLAIN: 'on' } });
    await plain({ headers: BR, env: { ASSETS: undefined } });
    await plain({ headers: BR, assets: () => new Response('no', { status: 404 }) });
    await plain({ headers: BR, assets: () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html; charset=utf-8' } }) });
    await plain({ headers: BR, assets: () => new Response('x', { headers: { 'content-encoding': 'gzip' } }) });
    await plain({ headers: BR, assets: () => { throw new Error('down'); } });
    expect((await ask({ path: '/app.js.br', headers: BR })).res.status).toBe(404); // the copy has no address of its own
  });

  test('the files the build packs, the ones the middleware serves and the ones that run it are the same', async () => {
    const { PACKED, routesJson } = await import(pathToFileURL(join(ROOT, 'scripts/assemble-dist.mjs')).href) as { PACKED: string[]; routesJson: () => { exclude: string[] } };
    const mw = /const PACKED = \{([^}]*)\}/.exec(readFileSync(join(ROOT, 'functions/_middleware.js'), 'utf8'))![1];
    expect([...mw.matchAll(/'\/([a-z.]+)':/g)].map((m) => m[1])).toEqual(PACKED);
    for (const f of PACKED) expect(routesJson().exclude).not.toContain(`/${f}`);
  });
});

test.describe('@platform the check after a release', () => {
  /** scripts/check-live.mjs against a small site of the built folder's files; `o` is what differs. */
  const check = async (o: { hold?: boolean; noTag?: boolean; mark?: string; js?: string; plain?: boolean }) => {
    const dir = await mkdtemp(join(tmpdir(), 'mm-live-')), M = '0123456789';
    const files: Record<string, string> = { 'index.html': `<meta name="mm-build" content="${M}">`, 'app.js': 'app()', 'app.css': 'a{}', 'staff.js': 'staff()' };
    for (const [f, text] of Object.entries(files)) { await writeFile(join(dir, f), text); if (f !== 'index.html') await writeFile(join(dir, `${f}.br`), brotliCompressSync(text)); }
    const asked: string[] = [];
    const server = createServer((req, res) => {
      asked.push(req.url || '/');
      const path = new URL(req.url || '/', 'http://x').pathname, held = { 'x-mm-hold': '1' };
      if (path === '/') { if (o.hold) res.writeHead(503, held); res.end(o.hold ? 'back soon' : files['index.html'].replace(M, o.mark || M)); return; }
      if (path === '/api/push-key') { res.writeHead(o.hold ? 503 : 204, o.hold ? held : {}); res.end(); return; }
      if (path === '/service-worker.js') { res.end(`const CACHE = 'mmcq-${M}';`); return; }
      const f = path.slice(1), br = req.headers['accept-encoding'] === 'br' && !o.plain, tag = o.noTag ? {} : { etag: `"${f}${br}"` };
      if (!o.noTag && req.headers['if-none-match'] === `"${f}${br}"`) { res.writeHead(304, tag); res.end(); return; }
      const text = f === 'app.js' && o.js ? o.js : files[f];
      res.writeHead(200, { ...tag, ...(br ? { 'content-encoding': 'br' } : {}) }); res.end(br ? brotliCompressSync(text) : text);
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    try {
      return await new Promise<{ code: number; out: string; asked: string[] }>((done) => {
        execFile(process.execPath, [join(ROOT, 'scripts/check-live.mjs'), `http://127.0.0.1:${(server.address() as AddressInfo).port}`, dir], (err, out) => done({ code: err ? 1 : 0, out, asked }));
      });
    } finally { server.closeAllConnections(); server.close(); await rm(dir, { recursive: true, force: true }); }
  };

  test('a right release passes: also one that puts the site on hold, one with the packed copies off, and one without ETags', async () => {
    for (const o of [{}, { hold: true }, { plain: true }, { noTag: true }]) { const { code, out } = await check(o); expect(code, `${JSON.stringify(o)}\n${out}`).toBe(0); }
    expect((await check({ plain: true })).out).toContain('app.js does not go out as the packed copy');
    expect((await check({ noTag: true })).out).toContain('app.js carries no ETag');
  });

  test('while the last release still answers, no file is asked for: the cache in front would keep it under the new address', async () => {
    const { code, asked } = await check({ mark: 'fedcba9876' });
    expect(code).toBe(1);
    expect(asked.filter((u) => /\.(?:js|css)\?/.test(u))).toEqual([]);
    // and once it is this build's, the riders' address comes last, after the files were right at one of the check's own
    const right = (await check({})).asked.filter((u) => u.startsWith('/app.js?'));
    expect(right.at(-1)).toBe('/app.js?v=0123456789');
    expect(right.slice(0, -1).every((u) => u.includes('&check='))).toBe(true);
    expect((await check({ js: 'old()' })).asked).not.toContain('/app.js?v=0123456789');
  });

  test('another build\'s page or another build\'s file fails it', async () => {
    expect((await check({ mark: 'fedcba9876' })).code).toBe(1);
    expect((await check({ js: 'old()' })).code).toBe(1);
    expect((await check({ hold: true, js: 'old()' })).code).toBe(1);
  });
});

test.describe('@platform are notifications on?', () => {
  test('the key is given only when all three values are there and the two keys belong together', async () => {
    const { onRequestGet } = await freshModule(join(ROOT, 'functions/api/push-key.js')) as { onRequestGet: (c: unknown) => Promise<Response> };
    const pair = async () => {
      const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
      return { pub: Buffer.from(await crypto.subtle.exportKey('raw', k.publicKey)).toString('base64url'), priv: Buffer.from(await crypto.subtle.exportKey('pkcs8', k.privateKey)).toString('base64url') };
    };
    const a = await pair(), b = await pair();
    const env = { VAPID_PUBLIC_KEY: a.pub, VAPID_PRIVATE_KEY: a.priv, SUPABASE_SERVICE_KEY: 'svc' };
    const on = await onRequestGet({ env });
    expect(on.status).toBe(200);
    expect(await on.json()).toEqual({ key: a.pub }); // nothing else leaves the server
    for (const bad of [{}, { ...env, VAPID_PUBLIC_KEY: '' }, { ...env, VAPID_PRIVATE_KEY: '' }, { ...env, SUPABASE_SERVICE_KEY: '' },
      { ...env, VAPID_PUBLIC_KEY: a.priv, VAPID_PRIVATE_KEY: a.pub }, { ...env, VAPID_PRIVATE_KEY: b.priv }, { ...env, VAPID_PRIVATE_KEY: 'x' }]) {
      const off = await onRequestGet({ env: bad });
      expect([off.status, await off.text()]).toEqual([204, '']);
    }
  });
});

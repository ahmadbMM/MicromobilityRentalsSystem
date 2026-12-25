import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freshModule } from './helpers/fresh-module';

// Small server-side hardening of 2026-12-26: the JSON functions refuse to be loaded by another site, the Trusted Types trial
// (off unless switched on, a small share, never what was written), security.txt, and the named crawlers of robots.txt.

const ROOT = join(__dirname, '..');
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');
type Fn = (ctx: Record<string, unknown>) => Promise<Response>;
const load = async (rel: string, name: string) => (await freshModule(rel))[name] as Fn;
const SITE = 'https://experiences.micromobility.sa';

test.describe('Cross-Origin-Resource-Policy', () => {
  test('the page\'s own JSON functions answer same-origin', async () => {
    for (const [f, name] of [['booking-confirm', 'onRequestPost'], ['ig-followers', 'onRequestPost'], ['log-error', 'onRequestPost'], ['push-send', 'onRequestPost'], ['results-import', 'onRequestPost'], ['pub', 'onRequestGet']]) {
      const fn = await load(`functions/api/${f}.js`, name);
      const r = await fn({ request: new Request(`${SITE}/api/${f}`, name === 'onRequestGet' ? {} : { method: 'POST', body: '{}' }), env: {}, waitUntil: () => {} });
      expect(r.headers.get('content-type'), f).toContain('json');
      expect(r.headers.get('cross-origin-resource-policy'), f).toBe('same-origin');
    }
  });
  test('what the website or a calendar fetches carries none', () => {
    for (const f of ['wallet-pass', 'google-wallet', 'ics', 'contact']) expect(read(`functions/api/${f}.js`), f).not.toContain('Cross-Origin-Resource-Policy');
  });
});

test.describe('the Trusted Types trial', () => {
  test.use({ bypassCSP: false }); // the suite's browser drops every policy otherwise, the report-only one too
  const shell = () => new Response('<!DOCTYPE html><html><head><title>x</title></head></html>', { headers: { 'content-type': 'text/html', etag: '"a1"', 'cache-control': 'public, max-age=0' } });
  const rand = Math.random;
  test.afterEach(() => { Math.random = rand; });
  const ask = async (env: Record<string, string>, path = '/', next = shell) => (await load('functions/_middleware.js', 'onRequest'))({ request: new Request(SITE + path), env, next });

  test('off by default, and for anything that is not a number', async () => {
    const onRequest = await load('functions/_middleware.js', 'onRequest');
    Math.random = () => 0;
    for (const env of [{}, { MM_TT_REPORT: '' }, { MM_TT_REPORT: 'on' }, { MM_TT_REPORT: '0' }, { MM_TT_REPORT: '-1' }]) {
      const r = await onRequest({ request: new Request(SITE + '/'), env, next: shell });
      expect(r.headers.get('content-security-policy-report-only')).toBeNull();
      expect(await r.text()).not.toContain('tt-probe');
    }
  });
  test('5% of page loads at most, report only, no address for the browser\'s own reports, the ETag kept', async () => {
    Math.random = () => 0.051;
    expect((await ask({ MM_TT_REPORT: '100' })).headers.get('content-security-policy-report-only')).toBeNull();
    Math.random = () => 0.049;
    const r = await ask({ MM_TT_REPORT: '100' }, '/reserve');
    expect(r.headers.get('content-security-policy-report-only')).toBe("require-trusted-types-for 'script'");
    expect(r.headers.get('etag')).toBe('"a1"');
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await r.text()).toContain('<head><script src="/tt-probe.js"></script><title>');
    const png = await ask({ MM_TT_REPORT: '5' }, '/', () => new Response('x', { headers: { 'content-type': 'image/png' } }));
    expect(png.headers.get('content-security-policy-report-only')).toBeNull();
  });
  test('a page in the trial works, and says once, for five places at most, where it writes and never what', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Trusted Types events');
    await page.addInitScript(() => {
      const w = window as unknown as { __sent: string[]; __n: number };
      w.__sent = []; w.__n = 0;
      navigator.sendBeacon = (u, b) => { w.__sent.push(`${String(u)} ${String(b)}`); return true; };
      document.addEventListener('securitypolicyviolation', () => { w.__n++; });
    });
    await page.route('**/robots.txt', (r) => r.fulfill({ contentType: 'text/html', headers: { 'content-security-policy-report-only': "require-trusted-types-for 'script'" },
      body: `<head><script src="/tt-probe.js"></script></head><body><p id="p"></p><script>\n${Array.from({ length: 9 }, (_, i) => `p.innerHTML='<b>Lina Haddad ${i}</b>';`).join('\n')}\nfor(let i=0;i<500;i++)p.innerHTML='<i>Lina</i>';</script></body>` }));
    await page.goto('/robots.txt');
    await expect(page.locator('#p i')).toHaveText('Lina'); // nothing is refused
    await expect.poll(() => page.evaluate('__n')).toBeGreaterThan(500); // the page's writes, each an event
    await page.evaluate(() => { for (let i = 0; i < 3; i++) window.dispatchEvent(new Event('pagehide')); });
    const sent = (await page.evaluate('__sent')) as string[];
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatch(/^\/api\/csp-report /);
    const list = JSON.parse(sent[0].slice(sent[0].indexOf('['))) as { body: Record<string, string> }[];
    expect(list).toHaveLength(5);
    expect(new Set(list.map((x) => x.body.lineNumber)).size).toBe(5);
    expect(list[0].body.sample).toBe('Element innerHTML');
    expect(sent[0]).not.toContain('Lina');
  });
  test('its reports are logged and never pinged', async () => {
    const real = globalThis.fetch, warn = console.warn, pings: unknown[] = [], logged: string[] = [];
    globalThis.fetch = (async (...a: unknown[]) => { pings.push(a); return new Response('{}'); }) as typeof fetch;
    console.warn = (m: string) => { logged.push(m); };
    try {
      const post = await load('functions/api/csp-report.js', 'onRequestPost');
      const body = [{ body: { effectiveDirective: 'require-trusted-types-for', blockedURL: 'trusted-types-sink', sourceFile: SITE + '/staff.js', lineNumber: '1:4821', sample: 'Element innerHTML' } }];
      await post({ request: new Request(SITE + '/api/csp-report', { method: 'POST', headers: { 'sec-fetch-site': 'same-origin' }, body: JSON.stringify(body) }), env: { DISCORD_WEBHOOK: 'https://discord.test/h' } });
    } finally { globalThis.fetch = real; console.warn = warn; }
    expect(pings).toEqual([]);
    expect(logged[0]).toContain('/staff.js:1:4821 sample: Element innerHTML');
  });
});

test.describe('security.txt', () => {
  type Check = { problems: (t: string, o: string, now?: number) => string[] };
  const origin = (JSON.parse(read('site.config.json')) as { origin: string }).origin;
  test('names the contact page, this site and its languages; the check speaks 30 days ahead', async () => {
    const { problems } = await import('../scripts/check-security-txt.mjs' as string) as Check;
    const txt = read('.well-known/security.txt'), end = Date.parse(/^Expires: (.*)$/m.exec(txt)![1]);
    expect(problems(txt, origin, end - 200 * 864e5)).toEqual([]);
    expect(problems(txt, origin, end - 31 * 864e5)).toEqual([]);
    expect(problems(txt, origin, end - 29 * 864e5).join()).toContain('under 30 days');
    expect(problems(txt.replace('https://micromobility.sa', 'mailto:x@micromobility.sa'), origin, end - 200 * 864e5).join()).toContain('Contact');
    expect(problems(txt, 'https://other.example', end - 200 * 864e5).join()).toContain('Canonical');
    expect(read('package.json')).toMatch(/"lint": "[^"]*check:security-txt/);
  });
  test('it ships, through CI\'s artifact too, and the middleware lets it by', async () => {
    const { FILES, routesJson } = await import('../scripts/assemble-dist.mjs' as string) as { FILES: string[]; routesJson: () => { exclude: string[] } };
    expect(FILES).toContain('.well-known/security.txt');
    expect(routesJson().exclude).not.toContain('/.well-known/security.txt'); // a former address must still redirect it
    expect(read('.github/workflows/ci.yml')).toMatch(/name: dist\n\s+path: dist\n\s+include-hidden-files: true/); // upload-artifact leaves dot folders out otherwise
    const onRequest = await load('functions/_middleware.js', 'onRequest');
    const r = await onRequest({ request: new Request(`${SITE}/.well-known/security.txt`), env: {}, next: () => new Response('asset') });
    expect(await r.text()).toBe('asset');
  });
});

test('robots.txt allows the search and answer crawlers by name, with every private path of the first group', () => {
  const txt = read('robots.txt'), [all, bots] = txt.split('# Search and answer crawlers');
  const paths = (t: string) => t.match(/^Disallow: .*$/gm);
  for (const b of ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', 'Bingbot']) expect(txt.split(`User-agent: ${b}\n`)).toHaveLength(2);
  expect(paths(bots)).toEqual(paths(all));
  expect(paths(all)!.length).toBeGreaterThan(1);
  expect(txt).not.toMatch(/GPTBot|Google-Extended|CCBot/); // training crawlers: the owner's choice, not made here
  expect(txt.match(/^Sitemap: /gm)).toHaveLength(1);
});

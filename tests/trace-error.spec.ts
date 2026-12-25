import { expect, test } from '@playwright/test';
import { minify } from 'terser';
import { stubSupabase, waitForSb } from './helpers/supabase';

// An error's place in the shipped (minified) code is kept with it and reads back to the line it was written on (2026-12-25).
test.beforeEach(() => { test.skip(test.info().project.name !== 'chromium', 'one browser is enough'); });

test('a place in the minified code leads to its function and line in the source', async () => {
  const { trace } = await import('../scripts/trace-error.mjs' as string) as { trace(shipped: string, line: number, col: number, source: string): { fn: string; line: number; exact: boolean } | null };
  const source = ['// a note', 'function _one(alpha) {', '  return alpha.name;', '}', 'function _two(beta) {', '  const inner = beta.first; // why', '', '  function deep(x) { return x.second; }',
    '  if (beta["k"]) return `${beta.third}`;', '  return deep(inner).last;', '}'].join('\n');
  const { code } = await minify(source, { compress: false, mangle: { toplevel: false }, format: { comments: false } });
  const at = (name: string) => trace(code!, 1, code!.indexOf('.' + name) + 2, source);
  expect(at('name')).toEqual({ fn: '_one', line: 3, exact: true });
  expect(at('second')).toEqual({ fn: '_two', line: 8, exact: true });
  expect(at('third')).toEqual({ fn: '_two', line: 9, exact: true });
  expect(at('last')).toEqual({ fn: '_two', line: 10, exact: true });
});

test('the log row carries the column and the first places of the stack, the alert only the app\'s own shape', async ({ page }) => {
  const rows: { msg: string; src: string }[] = [], pings: { src: string }[] = [];
  await stubSupabase(page, {});
  await page.goto('/');
  await waitForSb(page);
  await page.route(/\/rest\/v1\/error_log/, (r) => { rows.push(r.request().postDataJSON()); return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '[]' }); });
  await page.route('**/api/log-error', (r) => { pings.push(r.request().postDataJSON()); return r.fulfill({ json: { ok: true } }); });
  await page.evaluate(`_errPingAt=0;_errLogN=0;_errLogAt=0;setTimeout(()=>_noSuchSpecName(),0)`);
  await expect.poll(() => rows.length).toBe(1);
  await page.evaluate(`Promise.reject(new TypeError('spec rejected'));void 0`);
  await expect.poll(() => rows.length).toBe(2);
  expect(rows[1].src).toMatch(/^promise @/);
  // the shape scripts/trace-error.mjs takes, from Chromium's stack lines and from WebKit's and Firefox's
  const at = await page.evaluate(`[_errAt({stack:'TypeError: x\\n    at _fn (https://a.test/app.js?v=ab12:3:44)\\n    at https://a.test/staff-parts/zone.js?v=c:1:9\\n    at new Promise (<anonymous>)'}),_errAt({stack:'_fn@https://a.test/app.js?v=ab12:3:44\\nhttps://a.test/:7:1'}),_errAt(null),_errAt('text')]`);
  expect(at).toEqual(['app.js:3:44 _fn < staff-parts/zone.js:1:9', 'app.js:3:44 _fn < /:7:1', '', '']);
  await expect.poll(() => pings.length).toBe(1);
  expect(pings[0].src).not.toContain(' at ');
});

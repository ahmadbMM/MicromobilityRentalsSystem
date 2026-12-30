import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { stubSupabase, waitForSb } from './helpers/supabase';

// One trouble, two sentences (31 December 2026): "No connection" only when the phone says it is offline or the request never
// left it, and otherwise that it is ours. The website, the forms and the portals say the same two (their packages/net-words).
const ROOT = resolve(__dirname, '..');
const LOST = 'No connection. Check your internet and try again.', OURS = 'Something went wrong on our side. Try again in a minute.';

test('@build both sentences are in every language, and no text brings a third way to say it', () => {
  test.skip(test.info().project.name !== 'chromium', 'one browser is enough');
  const src = readFileSync(join(ROOT, 'app.src.html'), 'utf8');
  expect(src).toContain(`errNoInternet:'${LOST}'`); expect(src).toContain(`errConnection:'${OURS}'`);
  const seen = new Set<string>();
  for (const f of readdirSync(join(ROOT, 'i18n')).filter((x) => x.endsWith('.json'))) {
    const d = JSON.parse(readFileSync(join(ROOT, 'i18n', f), 'utf8')) as Record<string, string>;
    for (const k of ['errNoInternet', 'errConnection']) { expect(d[k], `${f} ${k}`).toBeTruthy(); expect(seen.has(d[k]), `${f} ${k}`).toBe(false); seen.add(d[k]); }
  }
  // Every other English text that sends somebody to look at their connection. Those t() turns into the two above are in
  // _NET_SAID; the rest say what else is wrong or what became of the work, and no new one is taken in.
  const said = new Set([...(/_NET_SAID=new Set\(\[([^\]]+)\]/.exec(src) as RegExpExecArray)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]));
  const own = ['webEdErr', 'qclNotSent', 'hlpOffline', 'bkInErr', 'errNoInternet'];
  const en = src;
  const found = [...en.matchAll(/(\w+):'([^']*(?:[Cc]heck (?:your|the) (?:connection|internet|network)|[Cc]onnection (?:error|problem)|look offline)[^']*)'/g)].map((m) => m[1]);
  expect(found.filter((k) => !said.has(k) && !own.includes(k))).toEqual([]);
});

test('offline, or a request that never left, is "No connection"; an answer that is an error is ours', async ({ page, context }) => {
  await stubSupabase(page, {});
  await page.goto('/'); await waitForSb(page);
  const says = (k: string) => page.evaluate(`t('${k}')`);
  const ask = () => page.evaluate(`sb.rpc('customer_exists',{p_identifier:'x'}).then(()=>{},()=>{})`);
  await page.route('**/rest/v1/rpc/customer_exists*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"x"}' })); await ask();
  for (const k of ['errConnection', 'mbErr', 'errServerError']) expect(await says(k), k).toBe(OURS);
  await page.unroute('**/rest/v1/rpc/customer_exists*'); await page.route('**/rest/v1/rpc/customer_exists*', (r) => r.abort()); await ask();
  expect(await says('errConnection')).toBe(LOST);
  await page.unroute('**/rest/v1/rpc/customer_exists*'); await page.route('**/rest/v1/rpc/customer_exists*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: 'false' })); await ask();
  expect(await says('errConnection')).toBe(OURS);
  await context.setOffline(true); expect(await says('mbErr')).toBe(LOST);
});

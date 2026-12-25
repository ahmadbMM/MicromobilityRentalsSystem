import { test, expect } from '@playwright/test';
import { stubSupabase } from './helpers/supabase';

// The iPhone run's twin of no-production.spec.ts: WebKit takes no host rules, so a dead proxy stands between it and the
// real project (playwright.config.ts).
test.describe('@build the iPhone run cannot reach production', () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== 'iphone', 'the other projects have no-production.spec.ts'); });
  const PROD = 'https://qpffkzmsfyilicwcsszz.supabase.co/rest/v1/sessions?select=id&limit=1';
  const ask = (url: string) => fetch(url).then((r) => r.status, () => 'no answer');

  test('a tab nobody stubbed gets no answer; a stubbed one is answered as before', async ({ page, context }) => {
    const tab = await context.newPage();
    await tab.goto('/robots.txt');
    expect(await tab.evaluate(ask, PROD)).toBe('no answer');
    await stubSupabase(page, { sessions: [] });
    await page.goto('/robots.txt');
    expect(await page.evaluate(ask, PROD)).toBe(200);
  });
});

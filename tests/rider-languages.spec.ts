import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stubSupabase, waitForSb } from './helpers/supabase';

// German, Indonesian, Japanese, Russian and Chinese on the rider pages (26 December 2026). Their packs carry the rider
// strings only (i18n/<code>.json); the lazy modules' words come from i18n/rows/<code>.json through scripts/cut-words.mjs.
const FIVE = ['de', 'id', 'ja', 'ru', 'zh'];
const json = (p: string) => JSON.parse(readFileSync(resolve(__dirname, '..', p), 'utf8')) as Record<string, string>;
const fixtures = { sessions: [], bikes: [], queue_entries: [] };

test.describe('@customer the website\'s other five languages', () => {
  test('an English visit fetches none of their files, and each one\'s come when it is chosen', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/lang/')) asked.push(u.pathname); });
    await stubSupabase(page, fixtures);
    await page.goto('/');
    await waitForSb(page);
    expect(asked).toEqual([]);
    for (const l of FIVE) {
      await page.locator('#lang-btn').selectOption(l);
      await expect(page.locator('html')).toHaveAttribute('lang', l);
      await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
      await expect(page.locator('#land-sub')).toHaveText(json(`lang/${l}.json`).landingSub);
    }
    expect(asked.filter((u) => /staff/.test(u))).toEqual([]);
    expect([...new Set(asked)].sort()).toEqual(FIVE.map((l) => `/lang/${l}.json`));
  });

  test('a page fetched later speaks them too', async ({ page }) => {
    await stubSupabase(page, fixtures);
    await page.goto('/?lang=ru');
    await waitForSb(page);
    expect(await page.evaluate('_rslLoad()')).toBe(true);
    const en = await page.evaluate('RSF_T.close?RSF_T.close[0]:Object.values(RSF_T)[0][0]') as string;
    for (const l of ['ru', 'ja', 'de']) {
      await page.evaluate(`setLang('${l}')`);
      const want = json(`i18n/rows/${l}.json`)[en];
      expect(want).toBeTruthy();
      await expect.poll(() => page.evaluate(`(Object.values(RSF_T).find(r=>r[0]===${JSON.stringify(en)})||[])[RSF_LANGS.indexOf('${l}')]`)).toBe(want);
    }
  });

  test('Russian counts in three forms, Japanese in one', async ({ page }) => {
    await stubSupabase(page, fixtures);
    await page.goto('/?lang=ru');
    await waitForSb(page);
    expect(await page.evaluate(`[1,2,5,11,21,24].map(n=>_tn('bikesN',n))`)).toEqual(['1 велосипед', '2 велосипеда', '5 велосипедов', '11 велосипедов', '21 велосипед', '24 велосипеда']);
    await page.evaluate(`setLang('ja')`);
    await expect.poll(() => page.evaluate(`_langLoaded('ja')`)).toBe(true);
    const ja = await page.evaluate(`[1,2,5].map(n=>_tn('bikesN',n).replace(/\\d+/,'N'))`) as string[];
    expect(new Set(ja).size).toBe(1);
  });

  test('the panel is not written in them: it opens in English, and its own lists keep the eleven', async ({ page }) => {
    await stubSupabase(page, fixtures);
    await page.goto('/?lang=zh');
    await waitForSb(page);
    expect(await page.evaluate('S.lang')).toBe('zh');
    await page.evaluate(`showView('staff')`);
    expect(await page.evaluate('S.lang')).toBe('en');
    await page.evaluate(`setLang('de')`);
    expect(await page.evaluate('S.lang')).toBe('en');
    await expect(page.locator('select#lang-btn option')).toHaveCount(11);
  });
});

test('the migration carries the words of every push message and skill in the five, with the English blanks', () => {
  const sql = readFileSync(resolve(__dirname, '../supabase/migrations/20261228135000_rider_languages.sql'), 'utf8');
  const rows = [...sql.matchAll(/^\s*\('([a-z_:0-9]+)', '([a-z]{2})', '((?:[^']|'')*)', '((?:[^']|'')*)'\)/gm)];
  const keys = [...new Set(rows.map((m) => m[1]))];
  expect(keys.length).toBeGreaterThan(60);
  for (const k of keys) expect(rows.filter((m) => m[1] === k).map((m) => m[2]).sort(), k).toEqual([...FIVE].sort());
  const blanks = (s: string) => (s.match(/\{\d\}/g) || []).sort().join();
  for (const k of keys) expect(new Set(rows.filter((m) => m[1] === k).map((m) => blanks(m[3]) + '|' + blanks(m[4]))).size, k).toBe(1);
  for (const m of rows) expect(m[3].trim(), `${m[1]} ${m[2]}`).not.toBe('');
  expect([...sql.matchAll(/^\s*\('([a-z_]+)', jsonb_build_object\('de', /gm)]).toHaveLength(16);
  expect(sql).toMatch(/pg_get_functiondef\(r\.oid\)/);
});

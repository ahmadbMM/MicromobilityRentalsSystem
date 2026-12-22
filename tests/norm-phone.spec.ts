import { test, expect } from '@playwright/test';
import { stubSupabase } from './helpers/supabase';

// Phone normalization is country-agnostic: it uses the SELECTED country code and never
// doubles it, whatever format the customer types.
test('_normPhone never doubles the country code (any country)', async ({ page }) => {
  await stubSupabase(page);
  await page.goto('/');
  const cases: [string, string, string][] = [
    // input, country code, expected
    ['551234567', '+966', '+966551234567'],
    ['0551234567', '+966', '+966551234567'],
    ['966551234567', '+966', '+966551234567'],
    ['+966551234567', '+966', '+966551234567'],
    ['00966551234567', '+966', '+966551234567'],
    ['501234567', '+971', '+971501234567'],      // UAE
    ['+971501234567', '+971', '+971501234567'],
    ['00971501234567', '+971', '+971501234567'],
    ['5551234567', '+1', '+15551234567'],         // US
    ['15551234567', '+1', '+15551234567'],
    ['07911123456', '+44', '+447911123456'],      // UK (trunk 0)
    ['+447911123456', '+44', '+447911123456'],    // the 0 that is part of the number stays (Ivory Coast, the Republic of the Congo)
    ['0712345678', '+225', '+2250712345678'],
    ['+2250712345678', '+225', '+2250712345678'],
    ['061234567', '+242', '+242061234567'],
    // Brazil's area code 55 is not the country code typed again
    ['55991234567', '+55', '+5555991234567'],
    ['5511991234567', '+55', '+5511991234567'],
  ];
  for (const [input, cc, expected] of cases) {
    expect(await page.evaluate(`_normPhone(${JSON.stringify(input)}, ${JSON.stringify(cc)})`)).toBe(expected);
  }
});

// One count, each language's own plural forms (Arabic: one, two, 3-10, 11-99, 100+).
test('bikes, participants and days are counted in Arabic plural forms', async ({ page }) => {
  await stubSupabase(page);
  await page.goto('/');
  await page.evaluate(`setLang('ar')`);
  await expect.poll(() => page.evaluate(`_nBikes(2)`)).toBe('دراجتان'); // the Arabic pack comes in a moment after the switch
  const say = (fn: string, n: number) => page.evaluate(`${fn}(${n})`);
  expect(await say('_nBikes', 2)).toBe('دراجتان');
  expect(await say('_nBikes', 5)).toBe('5 دراجات');
  expect(await say('_nBikes', 12)).toBe('12 دراجة');
  expect(await say('_nPeople', 3)).toBe('3 مشاركين');
  expect(await say('_nPeople', 15)).toBe('15 مشاركًا');
  expect(await page.evaluate(`_tn('mrInDays', 2)`)).toBe('بعد يومين');
  expect(await page.evaluate(`_tn('mrInDays', 15)`)).toBe('بعد 15 يومًا');
  await page.evaluate(`setLang('en')`);
  await expect.poll(() => say('_nBikes', 1)).toBe('1 bike');
  expect(await say('_nBikes', 1)).toBe('1 bike');
  expect(await say('_nBikes', 4)).toBe('4 bikes');
});

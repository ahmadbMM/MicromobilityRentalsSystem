import { test, expect } from '@playwright/test';
import { stubSupabase, waitForSb } from './helpers/supabase';

// Urdu's sentences and titles are set in Noto Nastaliq Urdu (26 December 2026); its buttons, fields and tabs stay in IBM
// Plex Sans Arabic, where a tall line would leave the box. No other language fetches the face.
const fixtures = { sessions: [], bikes: [], queue_entries: [] };

test('@customer Urdu reads in Nastaliq, its buttons in Plex, and no other language asks for the face', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (/Nastaliq/.test(r.url())) asked.push(new URL(r.url()).pathname); });
  await stubSupabase(page, fixtures);
  await page.goto('/?lang=ar');
  await waitForSb(page);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(`setLang('en')`);
  await page.evaluate(() => document.fonts.ready);
  expect(asked).toEqual([]);
  await page.evaluate(`setLang('ur')`);
  await expect.poll(() => page.evaluate(`_langLoaded('ur')`)).toBe(true);
  const face = (tag: string) => page.evaluate((x) => {
    const e = document.createElement(x); e.textContent = 'خوش آمدید'; document.querySelector('main')!.appendChild(e);
    const c = getComputedStyle(e), r = { font: c.fontFamily.split(',')[0].replace(/["']/g, ''), tall: parseFloat(c.lineHeight) / parseFloat(c.fontSize) };
    return r;
  }, tag);
  const p = await face('p'), h = await face('h2'), b = await face('button');
  expect(p.font).toBe('Noto Nastaliq Urdu'); expect(p.tall).toBeGreaterThan(2);
  expect(h.font).toBe('Noto Nastaliq Urdu'); expect(h.tall).toBeGreaterThan(1.9);
  expect(b.font).not.toBe('Noto Nastaliq Urdu');
  await expect.poll(() => asked).toContain('/fonts/NotoNastaliqUrdu-var-arabic.woff2');
  // the staff pages are as they were
  await page.evaluate(() => document.body.classList.add('view-staff'));
  expect((await face('p')).font).not.toBe('Noto Nastaliq Urdu');
});

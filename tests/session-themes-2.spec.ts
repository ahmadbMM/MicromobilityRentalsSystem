import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The owner's second round of session themes (2026-12-30): every kind has a drawing and one symbol, staff cards wear the
// session's colour, and Announcements has a headline-only picture to save ("i want them to be headline only and make it
// thin and rectangular as the details will be written as text under them").
const TODAY = '2099-11-16';
const comm = { event_kind: 'community', needs_approval: false, open_to_all: true, capacity: 80, spots: 80, status: 'open', created_at: 1, bike_slots: '{"_time":"06:00 - 06:30"}' };
const sessions = [
  { id: '2099-11-18-wc', session_date: '2099-11-18', day: 'Wednesday', ...comm, ride_kind: 'wed' },
  { id: '2099-11-19-ev', session_date: '2099-11-19', day: 'Thursday', ...comm, ride_kind: 'event', title: 'Winter Market', title_ar: 'سوق الشتاء' },
  { id: '2099-11-21', session_date: '2099-11-21', day: 'Saturday', ...comm, ride_kind: 'saturday' },
];
test.describe('@staff:bookings session themes, the second round', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00+03:00`));
    await stubSupabase(page, { sessions, queue_entries: [], bikes: [], tags: [], customer_tags: [], customers: [], site_content: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    await page.waitForFunction('allSessions().length>0');
    await page.evaluate(`setStaffTab('queue');S.queueView='bookings';renderStaffQueue()`);
  });
  test('every kind draws, wears one symbol, and a week card has its session’s colour on its edge', async ({ page }) => {
    expect(await page.evaluate(`Object.keys(KIND_IC).filter(k=>!KIND_ART.includes(k)||!_CU[KIND_IC[k]])`)).toEqual([]);
    const edge = (id: string) => page.locator(`.sess-summary-chip[data-sid="${id}"]`).first().evaluate((e) => getComputedStyle(e).borderInlineStartColor);
    expect(await edge('2099-11-18-wc')).toBe('rgb(53, 86, 111)');
    expect(await edge('2099-11-19-ev')).toBe('rgb(124, 58, 237)');
    // the Saturday ride's own page (the same evening): "Good talk" in forest, two speech bubbles for a symbol
    expect(await edge('2099-11-21')).toBe('rgb(15, 90, 64)');
    expect(await page.evaluate(`KIND_IC.saturday`)).toBe('talk');
  });
  // "it must be the same shape in the logo that's used" (the owner, 2026-12-30): the files were squeezed to 1.065
  test('every MicroMobility logo file keeps the official mark’s proportions', async ({ page }) => {
    const ratio = (src: string) => page.evaluate(async (u) => {
      const i = new Image(); i.src = u; await i.decode();
      const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
      const x = c.getContext('2d')!; x.drawImage(i, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data; let l = 1e9, r = -1, t = 1e9, b = -1;
      for (let p = 0; p < d.length; p += 4) if (d[p + 3] > 127 && d[p + 1] > d[p] + 50) { const X = (p / 4) % c.width, Y = (p / 4 / c.width) | 0; l = Math.min(l, X); r = Math.max(r, X); t = Math.min(t, Y); b = Math.max(b, Y); }
      return (r - l + 1) / (b - t + 1);
    }, src);
    for (const f of ['/logo.png', '/logo.webp', '/logo-dark.png', '/logo-dark.webp', '/logo-mark-dark.png', '/logo-mark-dark.webp', '/favicon.png', '/assets/logo-stack.svg', '/assets/logo-stack-white.svg']) expect(Math.abs(await ratio(f) - 1.13), f).toBeLessThan(0.025);
  });
  test('an announcement opens with its picture, in the message’s language, and saves it', async ({ page }) => {
    await page.locator('#sess-strip .wk-ann').first().click();
    const dlg = page.locator('#confirm-modal .ann-box');
    await dlg.locator('.rm-opt[data-ann="2099-11-19-ev"]').click();
    const pic = dlg.locator('#ann-pic');
    await expect(pic).toBeVisible();
    await expect(pic).toHaveAttribute('alt', 'Winter Market');
    expect(await pic.evaluate((e) => [(e as HTMLImageElement).naturalWidth, (e as HTMLImageElement).naturalHeight])).toEqual([1500, 500]);
    // the drawing is there, not the plain ground alone: the drawing's half holds more colours than the headline's ink
    expect(await page.evaluate(`['wed','event','jcc','rm10k'].map(k=>!!_annSkin(k).url)`)).toEqual([true, true, true, true]);
    const [dl] = await Promise.all([page.waitForEvent('download'), dlg.locator('.ann-pic-save').click()]);
    expect(dl.suggestedFilename()).toBe('MicroMobility-2099-11-19-ev.png');
    await dlg.locator('[data-ann-lang="ar"]').click();
    await expect(pic).toHaveAttribute('alt', 'سوق الشتاء');
    await dlg.locator('.ann-back').click();
    await dlg.locator('.rm-opt[data-ann="week"]').click();
    await expect(pic).toHaveAttribute('alt', 'هذا الأسبوع');
    await dlg.locator('.ann-back').click();
    await dlg.locator('.rm-opt[data-ann="2099-11-21"]').click();
    await expect(pic).toHaveAttribute('alt', 'جولة السبت الاجتماعية');
    await dlg.locator('[data-ann-lang="en"]').click();
    await expect(pic).toHaveAttribute('alt', 'Saturday Social Ride');
  });
  // "create me a fast way to get them from the website" (the user, 2026-12-30)
  test('Headline pictures: every kind in English and Arabic, one saved with a tap, all of them in one file', async ({ page }) => {
    await page.locator('#sess-strip .wk-ann').first().click();
    const dlg = page.locator('#confirm-modal .ann-box');
    await dlg.locator('.rm-opt[data-ann="pics"]').click();
    const all = dlg.locator('.ann-pics-all');
    await expect(all).toBeEnabled({ timeout: 45000 });
    const n = await page.evaluate(`2*(1+Object.keys(ANN_NAME.en).length)`) as number;
    await expect(dlg.locator('.ann-pic-one:enabled img:not([hidden])')).toHaveCount(n);
    expect(await page.evaluate(`KIND_ART.filter(k=>!ANN_NAME.en[k]||!ANN_NAME.ar[k])`)).toEqual([]);
    await expect(dlg.locator('[data-pic="saturday-en"] img')).toHaveAttribute('alt', 'Saturday Social Ride');
    const [one] = await Promise.all([page.waitForEvent('download'), dlg.locator('[data-pic="saturday-ar"]').click()]);
    expect(one.suggestedFilename()).toBe('MicroMobility-Arabic-Saturday-Social-Ride.png');
    const [zip] = await Promise.all([page.waitForEvent('download'), all.click()]);
    expect(zip.suggestedFilename()).toBe('MicroMobility-headline-pictures.zip');
    const b = fs.readFileSync((await zip.path())!);
    expect(b.readUInt16LE(b.length - 12)).toBe(n); // the end record's count
    expect(b.includes('English/Saturday Social Ride.png')).toBe(true);
    await dlg.locator('.ann-back').click();
    await expect(dlg.locator('.rm-opt[data-ann="week"]')).toBeVisible();
  });
});

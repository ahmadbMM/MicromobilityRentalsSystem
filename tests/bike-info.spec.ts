import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The one "i" beside "Bike type preference" opens the bikes side by side: picture, how easy each is, who it is for, its price
// and a Choose (2026-12-25; five pop-ups, one per bike, before). All Supabase traffic is stubbed (helpers/supabase.ts).

const openSession = {
  id: 's1', day: 'Friday', session_date: '2099-01-09', capacity: 12,
  status: 'open', created_at: 1, bike_slots: null, location: 'JCC', addons: null,
};

async function toRiderStep(page: Page) {
  await stubSupabase(page, { sessions: [openSession] });
  await loginCustomer(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`S.lastTickets=[];S.selEvent='jcc';S.selSession='s1';S.regStep=2;setCustTab('register')`);
  await expect(page.locator('[data-type-slot="0"]').first()).toBeVisible();
}
const dlg = (page: Page) => page.locator('#bike-info-modal [role="dialog"]');
const card = (page: Page, n: string) => dlg(page).getByRole('group', { name: n, exact: true });

test.describe('bike type info', () => {
  test('one "i" opens every bike side by side, the easiest first; Any is not offered to riders', async ({ page }) => {
    await toRiderStep(page);
    await expect(page.locator('#reg-type-wrap-0 .type-info-btn')).toHaveCount(1);
    await expect(page.locator('#bk-i-0')).toHaveAttribute('aria-label', 'Compare the bikes');
    await page.locator('#bk-i-0').click();
    await expect(dlg(page).locator('.bk-n')).toHaveText(['Hybrid', 'Road', 'Mountain', 'Kids', 'Road Carbon']);
    await expect(card(page, 'Hybrid')).toContainText('Beginner friendly');
    await expect(card(page, 'Hybrid')).toContainText('First-timers');
    await expect(card(page, 'Hybrid')).toContainText('57.50');
    await expect(card(page, 'Hybrid').locator('.bike-info-level')).toHaveClass(/easy/);
    await expect(card(page, 'Road Carbon')).toContainText('For experienced riders');
    await expect(card(page, 'Road Carbon').locator('.bike-info-level')).not.toHaveClass(/easy/);
    // at least two on a line, at every width
    const tops = await dlg(page).locator('.bk-c').evaluateAll((e) => e.map((x) => Math.round(x.getBoundingClientRect().top)));
    expect(tops[0]).toBe(tops[1]);
    // the picture is the small copy, asked for with the build's stamp
    const img = card(page, 'Hybrid').locator('img');
    expect(await img.getAttribute('src')).toMatch(/^\/assets\/bikes\/hybrid-s\.webp\?v=[0-9a-f]{10}$/);
    await expect.poll(() => img.evaluate((e: HTMLImageElement) => e.complete && e.naturalWidth)).toBe(320);
  });

  test('Choose picks the type and closes the sheet, the focus back on its "i"', async ({ page }) => {
    await toRiderStep(page);
    await page.locator('#bk-i-0').click();
    await card(page, 'Hybrid').getByRole('button', { name: 'Choose' }).click();
    await expect(dlg(page)).toBeHidden();
    await expect(page.locator('[data-type-slot="0"][data-type="Hybrid"]')).toHaveClass(/active/);
    expect(await page.evaluate('S.regBikeTypes[0]')).toBe('Hybrid');
    await expect(page.locator('#bk-i-0')).toBeFocused();
  });

  // Pop-ups sit in the middle of the screen at every width (the owner, 2026-09-30: "always center
  // pages that pop up in the website why is it always at the bottom of the page").
  test('the sheet opens in the middle of the screen, not at the bottom', async ({ page }) => {
    await toRiderStep(page);
    await page.locator('#bk-i-0').click();
    const box = page.locator('#bike-info-modal .modal-box');
    await expect(box).toBeVisible();
    await box.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
    const r = (await box.boundingBox())!;
    const vp = page.viewportSize()!;
    expect(Math.abs(r.x + r.width / 2 - vp.width / 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.y + r.height / 2 - vp.height / 2)).toBeLessThanOrEqual(1);
    expect(r.y).toBeGreaterThan(0);
  });

  test('a picture that cannot be fetched gives way to the bike glyph, on the tile and on the sheet', async ({ page }) => {
    await page.route('**/assets/bikes/*.webp*', (r) => r.abort());
    await toRiderStep(page);
    const tile = page.locator('[data-type-slot="0"][data-type="Hybrid"]');
    await expect(tile.locator('.bk-pic-0')).toBeVisible();
    await expect(tile.locator('img')).toBeHidden();
    await expect(tile).toContainText('Hybrid');
    await page.locator('#bk-i-0').click();
    await expect(card(page, 'Hybrid').locator('.bk-pic-0')).toBeVisible();
  });

  test('Escape, the x and the backdrop close the sheet without choosing', async ({ page }) => {
    await toRiderStep(page);
    const before = await page.evaluate('S.regBikeTypes[0]||null');
    const shut = [() => page.keyboard.press('Escape'), () => dlg(page).getByRole('button', { name: 'Close' }).click(),
      () => page.locator('#bike-info-modal .modal-backdrop').click({ position: { x: 4, y: 4 } })];
    for (const f of shut) {
      await page.locator('#bk-i-0').click();
      await expect(dlg(page)).toBeVisible();
      await f();
      await expect(dlg(page)).toBeHidden();
      expect(await page.evaluate('S.regBikeTypes[0]||null')).toBe(before);
    }
  });

  test('the account page has the same "i", and Choose sets the saved preference', async ({ page }) => {
    await stubSupabase(page, { sessions: [openSession] });
    await loginCustomer(page);
    await page.goto('/account/riding'); // the bike type is on the account's Riding page (2026-11-10)
    await waitForSb(page);
    await expect(page.locator('#atp-Road')).toBeVisible();
    await page.locator('#bk-i-acc').click();
    await card(page, 'Mountain').getByRole('button', { name: 'Choose' }).click();
    await expect(page.locator('#atp-Mountain')).toHaveClass(/active/);
    await expect(page.locator('#atp-Road')).not.toHaveClass(/active/);
  });

  // No name, price or picture leaves its tile at any width or in a long language (the owner, 2026-10-05).
  test('the tiles are even, touchable, and nothing spills out of them', async ({ page }) => {
    await toRiderStep(page);
    for (const lang of ['en', 'pt']) {
      if (lang !== 'en') { await page.evaluate(`setLang('${lang}')`); await page.waitForFunction(`_langLoaded('${lang}')`); }
      for (const width of [320, 390, 1024]) {
        await page.setViewportSize({ width, height: 900 });
        const bad: string[] = await page.locator('#reg-type-wrap-0 .bk-tiles').evaluate((g) => {
          const out: string[] = [], rows = new Map<number, number[]>();
          for (const c of [...g.children] as HTMLElement[]) {
            const r = c.getBoundingClientRect(), name = c.textContent!.trim(), k = Math.round(r.top);
            rows.set(k, (rows.get(k) || []).concat(r.height));
            if (c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1) out.push('clipped ' + name);
            if (r.height < 44) out.push('low ' + name);
          }
          for (const h of rows.values()) if (Math.max(...h) - Math.min(...h) > 1) out.push('uneven ' + h.map(Math.round));
          return out;
        });
        expect(bad, `${lang} at ${width}px`).toEqual([]);
      }
    }
  });
});

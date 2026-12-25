import { test, expect } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The rail's group headings (Rides, Commerce, People...) are read whole at any screen height: on a
// 768px screen the flex column squeezed them to half a line once Settings made the rail one row
// taller than the screen (2026-10-02). The rail scrolls instead.
for (const h of [600, 768, 1000]) {
  test(`every group heading and section is whole on a ${h}px-high desk screen`, async ({ page }) => {
    test.skip(test.info().project.name !== 'chromium', 'the desk rail');
    await page.setViewportSize({ width: 1280, height: h });
    await stubSupabase(page, { sessions: [], bikes: [], queue_entries: [] });
    await unlockStaff(page);
    await page.goto('/');
    await waitForSb(page);
    // the hover rail (Keep sidebar open off), opened under the pointer: the headings unfold there
    await page.evaluate(`document.body.classList.add('rail-hover')`);
    await page.locator('#staff-tab-nav').hover();
    await page.waitForTimeout(300);
    const sizes = await page.locator('#staff-tab-nav .snav-group, #staff-tab-nav .tab-btn').evaluateAll((els) =>
      els.filter((e) => getComputedStyle(e).display !== 'none').map((e) => ({ t: e.textContent!.trim(), h: e.getBoundingClientRect().height, sh: e.scrollHeight })));
    for (const s of sizes) expect(s.h, s.t).toBeGreaterThanOrEqual(s.sh - 1);
    await expect(page.locator('#staff-tab-nav .tab-btn[data-stab="settings"]')).toBeAttached();
  });
}

// A touch tablet has no pointer to open the 64px art rail with, and styles.css ships with its :hover rules gated to a real
// one: the rail stays whole there, whatever the pin was set to, and no pin is offered (review 2026-12-25).
test('a landscape tablet keeps the whole rail; a desk with a mouse still has the art rail and its pin', async ({ page, browser }) => {
  test.skip(test.info().project.name !== 'chromium', 'the desk rail');
  const open = async (p: typeof page) => {
    await stubSupabase(p, { sessions: [], bikes: [], queue_entries: [] });
    await unlockStaff(p);
    await p.goto('/');
    await waitForSb(p);
    await p.evaluate(() => document.body.classList.add('rail-hover'));
  };
  const rail = (p: typeof page) => p.locator('#staff-tab-nav');
  const width = (p: typeof page) => rail(p).evaluate((e) => Math.round(e.getBoundingClientRect().width));
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, bypassCSP: true, serviceWorkers: 'block' });
  try {
    const tab = await ctx.newPage();
    await open(tab);
    await expect.poll(() => width(tab)).toBeGreaterThan(200);
    await expect(rail(tab).locator('.tab-btn[data-stab="settings"] .snav-lbl')).toHaveCSS('opacity', '1');
    await expect(tab.locator('#rail-pin')).toBeHidden();
  } finally { await ctx.close(); }
  await page.setViewportSize({ width: 1280, height: 820 });
  await open(page);
  await page.mouse.move(900, 400);
  await expect.poll(() => width(page)).toBe(64);
  await expect(page.locator('#rail-pin')).toBeVisible();
  // the keyboard opens it too
  await page.keyboard.press('Tab');
  await rail(page).locator('.tab-btn').first().focus();
  await expect.poll(() => width(page)).toBe(232);
});

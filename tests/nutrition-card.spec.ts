import { test, expect } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// The nutrition facts card is the logo's green, in the light and the dark theme, and every word on it reads (the user, 2027-01-01).
for (const theme of ['light', 'dark'])
  test(`@customer:booking the nutrition facts card is green and its words read, ${theme} theme`, async ({ page }) => {
    await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [] });
    await loginCustomer(page);
    await page.goto('/');
    await waitForSb(page);
    await page.evaluate(`document.documentElement.setAttribute('data-theme','${theme}');
      S.inventory=[{id:'n1',name:'Test bar',category:'ProteinSnacks',qty:3,nutrition:JSON.stringify({serving:'60 g',kcal:210,protein:20,carbs:18,fat:8,ingredients:'Milk, cocoa',micros:[{n:'Calcium',a:120,u:'mg',nrv:15}]})}];
      showNutrition('n1');`);
    const card = page.locator('#nutrition-modal-backdrop .sl-nbox');
    await expect(card).toBeVisible();
    await expect(card).toHaveCSS('background-color', 'rgb(112, 193, 117)');
    const low = await card.evaluate((box) => {
      const lum = (c: string) => {
        const [r, g, b] = (c.match(/[\d.]+/g) || []).slice(0, 3).map((n) => { const v = +n / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const bg = lum(getComputedStyle(box).backgroundColor);
      return [...box.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
        .map((e) => { const l = lum(getComputedStyle(e).color); return { w: e.textContent!.trim().slice(0, 20), c: (Math.max(l, bg) + 0.05) / (Math.min(l, bg) + 0.05) }; }).filter((x) => x.c < 4.5);
    });
    expect(low).toEqual([]);
    if (process.env.SHOT) await card.screenshot({ path: `${process.env.SHOT}/nutri-${theme}.png`, animations: 'disabled' });
  });

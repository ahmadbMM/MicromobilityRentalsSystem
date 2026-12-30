import { expect, type Page, type Locator } from '@playwright/test';

// A Workshop job and a website message keep one green button, call and WhatsApp on the row (sp170, 133); every other action
// is behind the row's More. Opens it and taps the action by its words.
export async function jobPick(page: Page, row: Locator, words: string | RegExp) {
  await row.locator('.job-more').click();
  await page.locator('.row-sheet .pay-menu-opt', { hasText: words }).first().click();
}
// Whether a row's More offers an action: read from what the page registered for it, no menu opened.
export const jobHas = (page: Page, words: string) =>
  page.evaluate(`Object.entries(S._shMenus||{}).some(([k,m])=>k.startsWith('job:')&&JSON.stringify(m.grp).includes(${JSON.stringify(words)}))`) as Promise<boolean>;
// Taps an action of a job wherever it sits: the green button on the row, or the row's More.
export async function jobTap(page: Page, row: Locator, name: string, exact = false) {
  const on = row.getByRole('button', { name, exact });
  await expect.poll(async () => (await on.count()) > 0 || jobHas(page, name)).toBe(true);
  if (await on.count()) await on.first().click();
  else await jobPick(page, row, name);
}

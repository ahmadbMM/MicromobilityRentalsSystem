import type { Page, Locator } from '@playwright/test';

// A row's ⋯ (people round 2026-12-17): Applications cards keep Reject, Ask for changes and Hide there, Tags rows Edit,
// Archive and Delete. Opens the row's ⋯ and taps the item named by its class.
export async function menuPick(page: Page, row: Locator, cls: string) {
  await row.locator('.rq-more').last().click();
  await page.locator('.pay-menu-opt.' + cls).click();
}
// Whether the menu registered for a row (S._rowMenus[id]) offers the item of that class.
export function menuHas(page: Page, id: string, cls: string) {
  // S is the app's top-level const, not a property of window: read it in the page's own scope
  return page.evaluate(`((S._rowMenus||{})[${JSON.stringify(id)}]||[]).some(x=>x.cls===${JSON.stringify(cls)})`) as Promise<boolean>;
}

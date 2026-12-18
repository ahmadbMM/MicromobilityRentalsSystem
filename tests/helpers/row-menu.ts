import type { Page, Locator } from '@playwright/test';

// A row's ⋯ (people round 2026-12-17): Applications cards keep Reject, Ask for changes and Hide there, Tags rows Edit,
// Archive and Delete. Opens the row's ⋯ and taps the item named by its class.
export async function menuPick(page: Page, row: Locator, cls: string) {
  await row.locator('.rq-more').last().click();
  await page.locator('.pay-menu-opt.' + cls).click();
}
// Whether the menu registered for a row (S._rowMenus[id]) offers the item of that class.
export function menuHas(page: Page, id: string, cls: string) {
  return page.evaluate(([i, c]) => ((window as unknown as { S: { _rowMenus?: Record<string, { cls?: string }[]> } }).S._rowMenus?.[i] || []).some((x) => x.cls === c), [id, cls]);
}

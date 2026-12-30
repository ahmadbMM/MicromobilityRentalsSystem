import { expect, type Page, type Locator } from '@playwright/test';

// A list's tools (sp170, 131). On a computer they stand in the toolbar; on a phone Select, Export, the saved views and the
// section's own tools are behind the list's ⋯. These act on the tool wherever it is, as a person would: in sight, or through ⋯.
// `tool` is a CSS selector (it starts with . # or [) or the tool's words.
type In = { menu: number; tile: string } | null;
const find = (scope: Locator, tool: string | RegExp) =>
  scope.first().evaluate((root, a): In => {
    const btns = [...root.querySelectorAll<HTMLElement>('.ltp-more,.sh-more')];
    if (root.matches('.ltp-more,.sh-more')) btns.unshift(root as HTMLElement);
    const menus = ((0, eval)('S')._shMenus || {}) as Record<string, { grp: [string, string][]; vis?: string; fold?: boolean }>;
    for (let i = 0; i < btns.length; i++) {
      if (!btns[i].offsetParent) continue;
      const m = menus[JSON.parse(btns[i].dataset.onClick || '[]')[2]];
      if (!m) continue;
      const tp = document.createElement('template');
      tp.innerHTML = (m.fold ? m.vis || '' : '') + m.grp.map((g) => g[1]).join('');
      const words = (b: Element) => (b.textContent || '').trim() || b.getAttribute('title') || b.getAttribute('aria-label') || '';
      const b = a.css ? tp.content.querySelector(a.css) : [...tp.content.querySelectorAll('button,a')].find((x) => (a.re ? new RegExp(a.re, a.fl).test(words(x)) : words(x) === a.txt));
      if (b) return { menu: i, tile: words(b).replace(/\s+/g, ' ').trim() };
    }
    return null;
  }, { css: typeof tool === 'string' && /^[.#[]/.test(tool) ? tool : '', re: tool instanceof RegExp ? tool.source : '', fl: tool instanceof RegExp ? tool.flags : '', txt: String(tool) });
const inSight = (scope: Locator, tool: string | RegExp) =>
  (typeof tool === 'string' && /^[.#[]/.test(tool) ? scope.locator(tool) : scope.getByRole('button', { name: tool, exact: typeof tool === 'string' })).filter({ visible: true }).first();

/** Whether staff can reach the tool from here: on the screen, or behind the ⋯. */
export const toolHas = async (scope: Locator, tool: string | RegExp) => (await inSight(scope, tool).count()) > 0 || ((await scope.count()) > 0 && !!(await find(scope, tool)));

/** Taps the tool where it stands, or through the ⋯. */
export async function toolTap(page: Page, scope: Locator, tool: string | RegExp) {
  await expect.poll(() => toolHas(scope, tool), { message: `the tool ${tool} is on the screen or behind the ⋯` }).toBe(true);
  const b = inSight(scope, tool);
  if (await b.count()) return b.click();
  const at = (await find(scope, tool))!;
  await scope.first().locator('.ltp-more,.sh-more').nth(at.menu).click();
  await page.locator('.row-sheet .pay-menu-opt').filter({ hasText: at.tile }).first().click();
}

/** Saved views: the bar's select and Save view on a computer, the pop-up of one button on a phone. */
export async function viewSave(page: Page, scope: Locator) {
  if (await scope.locator('.sv-save').count()) return scope.locator('.sv-save').first().click();
  await viewsOpen(page, scope);
  await page.locator('#confirm-modal .sv-pop .sv-save').click();
}
export async function viewsOpen(page: Page, scope: Locator) {
  const chip = scope.locator('.ltp-view'); // a view in use is named on the line
  if (await chip.count()) await chip.first().click();
  else await toolTap(page, scope, '.sv-open');
  await expect(page.locator('#confirm-modal .sv-pop')).toBeVisible();
}
export async function viewPick(page: Page, scope: Locator, name: string) {
  const pick = scope.locator('.sv-pick');
  if (await pick.count()) return void (await pick.first().selectOption((await pick.first().locator('option', { hasText: name }).getAttribute('value')) || ''));
  await viewsOpen(page, scope);
  await page.locator('#confirm-modal .sv-row', { hasText: name }).click();
}

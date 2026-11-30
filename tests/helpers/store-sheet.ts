import type { Page } from '@playwright/test';

// The Store order sheet's footer (staff UI round ui30, item 9): Close, one primary and, when more than one other action is
// offered, a ⋯ menu holding them. These read and press an action wherever it sits.
export async function sheetActs(page: Page): Promise<string[]> {
  return page.evaluate(`(()=>{const a=document.querySelector('#sto-modal .sto-acts');if(!a)return[];
    const out=[...a.querySelectorAll('button:not(.rq-more)')].map(b=>b.textContent.trim());
    if(a.querySelector('.rq-more'))out.push(...((S._rowMenus||{})['sto:sheet']||[]).map(i=>{const d=document.createElement('div');d.innerHTML=i.label;return d.textContent.trim();}));
    return out;})()`) as Promise<string[]>;
}
export async function sheetAct(page: Page, label: string | RegExp) {
  const sh = page.locator('#sto-modal [role="dialog"]');
  const b = sh.locator('.sto-acts button:not(.rq-more)', { hasText: label });
  if (await b.count()) { await b.first().click(); return; }
  await sh.locator('.sto-acts .rq-more').click();
  await page.locator('.row-sheet .pay-menu-opt', { hasText: label }).click();
}

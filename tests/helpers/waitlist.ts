import { expect, type Page } from '@playwright/test';

// The Waitlist's bike pop-up (#wl-ask-modal, the Waitlist by bike, 2026-12-08): every way onto the list asks it. This
// answers it the way staff would: each rider gets the types given (in that order, those the rider may have) and the
// height typed into the box, then the pop-up's OK. Start the action that opens it WITHOUT awaiting its promise
// (page.evaluate(`addDeskWaitlist();0`)): it only settles once the pop-up is answered.
export async function answerWlAsk(page: Page, tys: string[] = ['Road'], h = '170') {
  const ask = page.locator('#wl-ask-modal');
  await expect(ask.locator('.wla-r').first()).toBeVisible();
  // S is the app's top-level `const` (not a window property), so this is evaluated as page source.
  await page.evaluate(`(()=>{const t=${JSON.stringify(tys)},h=${JSON.stringify(h)};
    S._wla.riders.forEach((r,i)=>{r.tys=t.filter(x=>r.opts.includes(x));const el=document.getElementById('wla-h-'+i);if(el)el.value=h;});
    _wlaDone(true);})()`);
  await expect(ask.locator('.wla-r')).toHaveCount(0);
}

import type { Page, TestInfo } from '@playwright/test';

// The nightly's iphone project (playwright.config.ts): every rider spec in WebKit, as an iPhone. Most say the same on every
// phone. A few are about what only the other phones do (the calendar file the page saves itself, one link for Directions, the
// browser's own install prompt): those ask for the other phone here. What an iPhone does instead has tests of its own beside them.
export const onIphone = (info: TestInfo) => info.project.name === 'iphone';

/** Before the page opens: on the iphone project it takes itself for an Android phone; on the others nothing changes. */
export async function otherPhone(page: Page, info: TestInfo) {
  if (!onIphone(info)) return;
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36' });
  });
}

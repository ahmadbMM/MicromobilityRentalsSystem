// How long the six main pages take on a slow phone (31 December 2026), run by .github/workflows/page-times.yml every night.
//   node scripts/page-times.mjs            prints one line a page and, on GitHub, the times for scripts/ops-report.mjs
// A 390-pixel phone whose processor is four times slower, on 1.6 Mbit/s with 150 ms to the server; nothing kept from an
// earlier visit, nobody signed in, nothing tapped. The time is when the page's largest piece stood on the screen; each page
// is opened three times and the middle one counts. Only the names and the milliseconds are kept.
//   PAGE_TIMES: {"name":"address"} in place of the list (tests/page-times.spec.ts); PAGE_TRIES: how many times each.
import { appendFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

// The names are the ones OPS_PAGES (src/js/staff/ops.js) knows.
export const PAGES = { app: 'https://experiences.micromobility.sa/', 'app-book': 'https://experiences.micromobility.sa/reserve', web: 'https://micromobility.sa/', 'web-experiences': 'https://micromobility.sa/experiences', 'web-store': 'https://micromobility.sa/store', 'web-workshop': 'https://micromobility.sa/workshop' };
const list = process.env.PAGE_TIMES ? JSON.parse(process.env.PAGE_TIMES) : PAGES, tries = Number(process.env.PAGE_TRIES || 3);

async function open(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'Asia/Riyadh' });
  try {
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const r = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    if (!r || r.status() !== 200) throw new Error(`answered ${r ? r.status() : 'nothing'}`);
    await page.waitForTimeout(3000); // what draws itself after the page has loaded
    return await page.evaluate(() => new Promise((ok) => {
      const last = () => Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd);
      let at = 0; const o = new PerformanceObserver((l) => { for (const e of l.getEntries()) at = Math.max(at, e.startTime); });
      o.observe({ type: 'largest-contentful-paint', buffered: true });
      setTimeout(() => ok(Math.round(at) || last()), 200);
    }));
  } finally { await ctx.close(); }
}
const times = {}, bad = [], browser = await chromium.launch();
for (const [name, url] of Object.entries(list)) {
  const got = [];
  for (let i = 0; i < tries; i++) try { got.push(await open(browser, url)); } catch (e) { console.log(`${name}: ${String(e.message).split('\n')[0].slice(0, 80)}`); }
  got.sort((a, b) => a - b);
  if (got.length * 2 > tries) { times[name] = got[Math.floor(got.length / 2)]; console.log(`${name}: ${times[name]} ms`); } else bad.push(name);
}
await browser.close();
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `data=${JSON.stringify({ times })}\n`);
if (bad.length) { console.log(`::error::No time for ${bad.join(', ')}`); process.exitCode = 1; }

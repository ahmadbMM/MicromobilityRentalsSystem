import { defineConfig, devices } from '@playwright/test';
import { startClock } from './scripts/clock-shift';

startClock(); // the nightly run at 23:30 or on the last of the month; nothing without NIGHTLY_CLOCK

// E2E safety net for the strangler rewrite.
// All Supabase traffic is stubbed in tests/helpers/supabase.ts —
// the suite never reads or writes production data.
// Two checkouts of this repo run their suites at once on this machine; each takes its own
// port, or the second one silently tests whatever the first one is serving.
const PORT = process.env.PW_PORT || '4173';

// WebKit, the engine of every iPhone, only when asked for (npx playwright install webkit once): PW_WEBKIT=smoke runs the
// rider's main flows (one more CI job, iphone in ci.yml), PW_WEBKIT=rider every rider spec (nightly). The host rule above
// is Chromium's own; here a proxy nobody listens on keeps everything but the test server out of reach.
const SMOKE = ['auth-page', 'auth-forms', 'country-search', 'reserve-calendar', 'fix5-customer-reserve', 'waiver-gate', 'cancel-time', 'offline-ticket', 'customer-back', 'account-menu', 'privacy-ride-news', 'webkit-guard'];
const iphone = process.env.PW_WEBKIT ? [{
  name: 'iphone',
  ...(process.env.PW_WEBKIT === 'smoke' ? { testMatch: SMOKE.map((f) => `**/${f}.spec.ts`) } : { grep: /@customer/ }),
  timeout: 60_000, // the longest rider specs need more than half a minute in WebKit on CI's machines
  use: { ...devices['iPhone 15'], launchOptions: {}, proxy: { server: 'http://127.0.0.1:9', bypass: '127.0.0.1' } },
}] : [];

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  // CI's runner has 4 CPUs; Playwright's default is half of them. Three workers per shard measured
  // fastest for these browser-heavy specs (2026-09-27); local runs keep the default.
  workers: process.env.CI ? 3 : undefined,
  retries: process.env.CI ? 2 : 0,
  // A stray test.only made every CI shard green after running only the focused test, and the deploy
  // (needs build + test) shipped on it (bug hunt 2026-10-28).
  forbidOnly: !!process.env.CI,
  // Every run also leaves a JSON record (gitignored): a test that failed and then passed on a retry
  // is "flaky" there, which the console reporters do not make visible. CI lists them for the whole run
  // (scripts/ci-test-summary.mjs); locally it is the last run's ground truth.
  reporter: [
    [process.env.CI ? 'github' : 'list'],
    ['json', { outputFile: 'tests/.results/last-run.json' }],
    // Each shard's own part, traces included; the report job of ci.yml joins them into one page.
    ...(process.env.CI ? [['blob'] as ['blob']] : []),
  ],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    serviceWorkers: 'block',
    trace: 'on-first-retry',
    // The server sends the site's real Content-Security-Policy (scripts/serve.mjs applies _headers),
    // which allows no eval - and Playwright's string-form evaluate()/waitForFunction() run through
    // eval inside the page. The suite therefore bypasses the policy in the browser; tests/csp.spec.ts
    // turns it back on for itself and drives the page with function-form calls only.
    bypassCSP: true,
    // The stubs work a page at a time, so a tab, popup or context nobody stubbed read the real project: thousands of
    // requests a day, and a spec that failed whenever production was slow (2026-11-03). Its host does not resolve in
    // the browsers the suite starts. A stubbed request never reaches the network, so it does not notice
    // (tests/no-production.spec.ts). A second tab needs its own stubSupabase.
    launchOptions: { args: ['--host-resolver-rules=MAP *.supabase.co ~NOTFOUND'] },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    ...iphone,
  ],
  webServer: {
    command: `node scripts/serve.mjs ${PORT}`, // Pages and its middleware, stood in for (the app's own addresses answer with the app)
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    // bypassCSP does not cover eval in WebKit, so its run is served without the policy.
    env: process.env.PW_WEBKIT ? { SERVE_CSP: 'off' } : {},
  },
});

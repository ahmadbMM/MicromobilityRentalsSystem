import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

// The main screens photographed for "what did this change do to the pages" (.github/workflows/screens.yml, 2026-12-31).
// Never the suite and never the gate: run once for the version before and once for the version after, on one machine, then
// scripts/screens-compare.mjs shows the ones that differ side by side. Invented data, a frozen clock, no movement.
//   SHOTS_ROOT=<folder of a version> SHOTS_OUT=<folder for its pictures> npx playwright test -c playwright.shots.config.ts
// The pictures go to SHOTS_OUT, never into the repository.
const PORT = process.env.SHOTS_PORT || '4797';

export default defineConfig({
  testDir: 'visual',
  testMatch: '**/screens.shots.ts',
  fullyParallel: true,
  retries: 1,
  timeout: 60000,
  reporter: [['line']],
  outputDir: resolve(process.env.SHOTS_OUT || 'test-results/shots', '_run'),
  use: { baseURL: `http://127.0.0.1:${PORT}`, browserName: 'chromium', serviceWorkers: 'block', bypassCSP: true, colorScheme: 'light', reducedMotion: 'reduce', timezoneId: 'Asia/Riyadh' },
  webServer: {
    command: `node ${JSON.stringify(resolve('scripts/serve.mjs'))} ${PORT}`,
    cwd: resolve(process.env.SHOTS_ROOT || '.'),
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
  },
});

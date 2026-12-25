import type { Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// The audit used to run the instant page.goto() resolved — while #loading-screen was still
// up — so axe was inspecting a spinner and reported "clean". Wait for the app to actually
// paint before looking at it.
async function settle(page: Page) {
  await page.waitForFunction(
    () => {
      const ld = document.getElementById('loading-screen');
      return !ld || getComputedStyle(ld).display === 'none' || ld.getClientRects().length === 0;
    },
    null,
    { timeout: 15000 },
  ).catch(() => {});
  await page.waitForTimeout(400);
}

// How many violation types axe finds on the page as it stands. `impacts` counts those kinds only; the rest are still printed.
export async function audit(page: Page, label: string, impacts?: string[]) {
  await settle(page);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  // axe files anything it could not decide (notably colour-contrast over gradients/opacity)
  // under `incomplete`. Reading only `violations` is how a real contrast defect stayed hidden.
  const incomplete = results.incomplete ?? [];
  if (results.violations.length === 0 && incomplete.length === 0) {
    console.log(`[a11y] ${label}: clean`);
    return 0;
  }
  console.log(`[a11y] ${label}: ${results.violations.length} violation type(s), ${incomplete.length} needing review`);
  for (const v of results.violations) {
    console.log(`  - [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} node(s))`);
    for (const n of v.nodes.slice(0, 3)) {
      const d = (n.any || [])[0]?.data as { fgColor?: string; bgColor?: string; contrastRatio?: number } | undefined;
      console.log(`      ${n.target.join(' ')}${d && d.contrastRatio ? ` (${d.fgColor} on ${d.bgColor}: ${d.contrastRatio})` : ''}`);
    }
  }
  for (const v of incomplete) {
    console.log(`  ? [review] ${v.id}: ${v.help} (${v.nodes.length} node(s))`);
    for (const n of v.nodes.slice(0, 3)) console.log(`      ${n.target.join(' ')}`);
  }
  return results.violations.filter((v) => !impacts || impacts.includes(v.impact || '')).length;
}

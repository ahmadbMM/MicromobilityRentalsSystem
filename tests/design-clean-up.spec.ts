import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { stubSupabase, waitForSb } from './helpers/supabase';

// The design clean-up of 2026-12-25: one set of brand tokens with the website, one motion switch, one icon stroke, and the
// build check that holds them (scripts/check-design.mjs).
const run = (code: string) => execFileSync(process.execPath, ['--input-type=module', '-e', `import * as m from './scripts/check-design.mjs';\n${code}`], { encoding: 'utf8' });

test.describe('@build the design check', () => {
  test('styles.css and the sources pass it', () => {
    expect(execFileSync(process.execPath, ['scripts/check-design.mjs'], { encoding: 'utf8' })).toMatch(/check-design: 0 offender\(s\)/);
  });

  test('a blur drawn by hand is a finding; a step, a ring, a hairline and an inset line are not', () => {
    const v = ['0 4px 12px rgba(0,0,0,.2)', '0 0 0 2px red,0 6px 16px rgba(0,0,0,.2)', 'var(--sh-md,0 4px 14px rgba(0,0,0,.1))', '0 0 0 1px rgba(0,0,0,.1)', '0 1px 0 var(--line)', 'inset 0 1px 3px red', 'none'];
    expect(JSON.parse(run(`console.log(JSON.stringify(${JSON.stringify(v)}.map(m.rawShadow)))`))).toEqual([true, true, false, false, false, false, false]);
  });

  test('a declaration a later one of the same selector beats is dead, and only that one', () => {
    const dead = (css: string) => JSON.parse(run(`console.log(JSON.stringify(m.deadDecls(${JSON.stringify(css)}).map((x)=>x.decl.prop+':'+x.decl.value)))`));
    expect(dead('.a{color:red;top:0}.b{color:red}.a{color:blue}')).toEqual(['color:red']);
    expect(dead('@media (max-width:767px){.a{color:red}}.a{color:blue}')).toEqual(['color:red']);
    // a narrower group, more weight, half of a list, another selector, an older browser's fallback: all still apply
    expect(dead('.a{color:red}@media (max-width:767px){.a{color:blue}}')).toEqual([]);
    expect(dead('.a{color:red!important}.a{color:blue}')).toEqual([]);
    expect(dead('.a,.b{color:red}.a{color:blue}')).toEqual([]);
    expect(dead('.a{height:100vh}.a{height:100dvh}')).toEqual([]);
  });

  test('a width off the scale and an icon of another weight are findings', () => {
    expect(JSON.parse(run(`console.log(JSON.stringify([m.offScale('@media (max-width:767px)'),m.offScale('@media (min-width:733px) and (max-width:1023px)')]))`))).toEqual([[], ['min-width:733px']]);
    const svg = (px: number, w: number) => `<svg width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}">`;
    const got = JSON.parse(run(`console.log(JSON.stringify(m.lineIcons(${JSON.stringify(svg(18, 2) + svg(18, 1.75) + svg(12, 2.2))}).map((i)=>i.stroke===i.want)))`));
    expect(got).toEqual([false, true, true]);
  });

  test('a brand value that leaves the website\'s is refused', () => {
    const css = readFileSync('styles.css', 'utf8').replace('--mm-green-ink:#077a4b', '--mm-green-ink:#0a7a4b');
    expect(run(`import {readFileSync as r} from 'node:fs';console.log(m.brandFaults(${JSON.stringify(css.slice(0, 6000))},JSON.parse(r('scripts/brand-tokens.json','utf8'))).filter((x)=>/green-ink/.test(x)).join())`)).toContain("the website's --mm-green-ink is #077A4B");
  });
});

test('a rider who asks for less motion gets none from the shared times, on every rule that names them @customer', async ({ page }) => {
  await stubSupabase(page);
  await page.goto('/');
  await waitForSb(page);
  const times = () => page.evaluate(() => { const c = getComputedStyle(document.documentElement); return ['--t-fast', '--t-base', '--t-slow', '--face'].map((n) => c.getPropertyValue(n).trim()); });
  const secs = (v: string) => (v.endsWith('ms') ? parseFloat(v) / 1000 : parseFloat(v));
  expect((await times()).slice(0, 3).map(secs)).toEqual([0.15, 0.2, 0.5]);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/^"?Space Grotesk/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const v of (await times()).slice(0, 3)) expect(secs(v)).toBeLessThan(0.001);
});

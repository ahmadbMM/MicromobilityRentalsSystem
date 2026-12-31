import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, loginCustomer, waitForSb, staffReady } from './helpers/supabase';

// The two installed apps: the riders' and the staff's (enhancement a05, 2026-12-25). Made-up data.
const root = resolve(__dirname, '..');
const SHIPS = readFileSync(resolve(root, 'scripts/assemble-dist.mjs'), 'utf8').split('export const FILES')[1].split('];')[0];
type M = { name: string; id: string; start_url: string; orientation: string; shortcuts: { url: string; icons: { src: string; sizes: string }[] }[]; screenshots?: { src: string; sizes: string }[]; icons: { src: string }[] };
const man = (f: string) => JSON.parse(readFileSync(resolve(root, f), 'utf8')) as M;
const spy = (page: Page) => page.addInitScript(`window.zzB=[];window.zzP=0;
  navigator.setAppBadge=n=>{zzB.push(n);return Promise.resolve();};navigator.clearAppBadge=()=>{zzB.push(0);return Promise.resolve();};
  Object.defineProperty(navigator.storage,'persist',{value:()=>{zzP++;return Promise.resolve(true);}});
  Object.defineProperty(navigator.storage,'persisted',{value:()=>Promise.resolve(window.zzKept!==false)});
  Object.defineProperty(navigator.storage,'estimate',{value:()=>Promise.resolve({usage:12.5*1048576,quota:3*1073741824})});`);

test('both manifests ship, with every picture they name', () => {
  for (const f of ['manifest.json', 'manifest-staff.json']) {
    expect(SHIPS).toContain(`'${f}'`); const m = man(f);
    for (const i of [...m.icons, ...m.shortcuts.flatMap((s) => s.icons), ...(m.screenshots || [])] as { src: string; sizes: string }[]) {
      const p = resolve(root, i.src.replace(/^\//, '').split('?')[0]); expect(existsSync(p), i.src).toBe(true);
      if (p.endsWith('.png') && i.sizes) { const b = readFileSync(p); expect(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`).toBe(i.sizes); }
    }
  }
  const s = man('manifest-staff.json');
  expect([s.name, s.start_url, s.orientation]).toEqual(['MicroMobility Staff', '/bookings', 'any']);
  expect(s.id).not.toBe(man('manifest.json').id); expect(man('manifest.json').orientation).toBe('portrait');
});

test('the middleware lets the staff manifest through', async () => {
  const src = readFileSync(resolve(root, 'functions/_middleware.js'), 'utf8');
  expect(src).toContain("path !== '/manifest-staff.json'");
});

test('the riders\' address names the riders\' app', async ({ page }) => {
  await stubSupabase(page); await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.json');
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Experiences');
});

test('the staff address names the staff app', async ({ page, baseURL }) => {
  await stubSupabase(page);
  await page.route('http://staff.localhost/**', async (r) => { if (r.request().resourceType() !== 'document') return r.abort(); const u = new URL(r.request().url()); const a = await page.request.get(baseURL + u.pathname + u.search); await r.fulfill({ response: a }); });
  await page.goto('http://staff.localhost/', { waitUntil: 'commit' });
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest-staff.json');
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Staff');
  await expect(page.locator('meta[name="application-name"]')).toHaveAttribute('content', 'MicroMobility Staff');
});

for (const s of man('manifest.json').shortcuts) test(`the shortcut to ${s.url} opens its tab for a signed-in rider`, async ({ page }) => {
  await stubSupabase(page, { 'rpc:community_member': true }); await loginCustomer(page); await page.goto(s.url); await waitForSb(page);
  // Reserve starts where the bar's own first tab does: on Home, whose cards are what there is to book
  await expect.poll(() => page.evaluate(`S.view==='landing'?'home':S.custTab`)).toBe(({ '/my-bookings': 'myrides', '/reserve': 'home', '/members': 'members', '/results': 'rsec' } as Record<string, string>)[s.url]);
});

test('a signed-out rider\'s Bookings shortcut asks them to sign in first, then opens Bookings', async ({ page }) => {
  await stubSupabase(page); await page.goto('/my-bookings'); await waitForSb(page);
  await expect(page.locator('#auth-modal input[type="password"]').first()).toBeVisible();
  expect(await page.evaluate(`sessionStorage.getItem('cq_open_tab')`)).toBe('myrides');
});

test('the staff bell\'s count is on the app icon, and signing out clears it', async ({ page }) => {
  await spy(page); await stubSupabase(page); await unlockStaff(page); await page.goto('/'); await staffReady(page); await waitForSb(page);
  await page.evaluate(`(()=>{const r=_ntItems;window._ntItems=function(){return[{k:'zz',id:'1'},{k:'zz',id:'2'},{k:'zz',id:'3'}];};window._ntPaint=()=>{};_ntSync();_ntSync();})()`);
  expect(await page.evaluate(`zzB.filter(n=>n===3).length`)).toBe(1); // said once, not at every redraw
  await page.evaluate(`_inbBadge()`); expect(await page.evaluate(`zzB.at(-1)`)).toBe(3); // the rider's own count leaves it alone here
  await page.evaluate(`_appBadge(0)`); expect(await page.evaluate(`zzB.at(-1)`)).toBe(0);
});

test('a rider is asked for nothing until there is a booking to keep, and then once', async ({ page }) => {
  await spy(page); await stubSupabase(page); await loginCustomer(page); await page.goto('/'); await waitForSb(page);
  expect(await page.evaluate('zzP')).toBe(0);
  await page.evaluate(`_bookOutboxAdd({id:'zz1',customer_id:'c1'})`); await page.evaluate(`_bookOutboxAdd({id:'zz2',customer_id:'c1'})`);
  expect(await page.evaluate('zzP')).toBe(1);
});

for (const [lang, kept, word] of [['en', true, 'Kept'], ['en', false, 'Not kept'], ['ar', true, 'محفوظ'], ['ar', false, 'غير محفوظ']] as const) test(`Settings > This device says ${word}`, async ({ page }) => {
  await spy(page); await page.addInitScript(`window.zzKept=${kept}`);
  await stubSupabase(page); await unlockStaff(page); await page.goto('/?lang=' + lang); await staffReady(page); await waitForSb(page);
  await page.evaluate(`setStaffTab('settings')`);
  await expect(page.locator('#set-store')).toHaveText(new RegExp(`^${word} · .?12\\.5 MB / 3\\.0 GB.?$`));
});

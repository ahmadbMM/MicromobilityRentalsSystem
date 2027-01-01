import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import * as acorn from 'acorn';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The practice desk (2026-12-30): invented riders and bikes in the page's memory. The promise is that nothing is saved, so it is
// held three ways: the names its code may use, the requests a whole run sends, and the desk's own data and storage before and after.
const DAY = '2099-05-05';
const row = (i: number, name: string, x = {}) => ({ id: `aaaa1111-0000-4000-8000-0000000000a${i}`, session_id: 's0', session_day: 'Tuesday', session_date: DAY, queue_num: i, name, phone: '', customer_id: null, group_id: null, status: 'waiting', paid: false, price: 75, walk_in: false, registered_at: `${DAY}T15:0${i}:00Z`, height: 175, type_preference: 'Road', ...x });

type N = { type: string; [k: string]: unknown };
/** Every name the code reads that it does not declare itself (property names aside). */
function freeNames(code: string): string[] {
  const own = new Set<string>(), used = new Set<string>();
  const pat = (p: N | null) => {
    if (!p) return;
    if (p.type === 'Identifier') own.add(p.name as string);
    else if (p.type === 'ArrayPattern') (p.elements as N[]).forEach(pat);
    else if (p.type === 'ObjectPattern') (p.properties as N[]).forEach((q) => pat((q.value || q.argument) as N));
    else if (p.type === 'AssignmentPattern') pat(p.left as N);
    else if (p.type === 'RestElement') pat(p.argument as N);
  };
  const walk = (n: N, parent?: N, key?: string) => {
    if (n.type === 'FunctionDeclaration') own.add((n.id as N).name as string);
    if (/Function/.test(n.type)) (n.params as N[]).forEach(pat);
    if (n.type === 'VariableDeclarator') pat(n.id as N);
    if (n.type === 'CatchClause') pat(n.param as N);
    if (n.type === 'Identifier' && !(parent && ((parent.type === 'MemberExpression' && key === 'property' && !parent.computed) || (parent.type === 'Property' && key === 'key' && !parent.computed && !parent.shorthand)))) used.add(n.name as string);
    for (const k of Object.keys(n)) { const v = n[k]; (Array.isArray(v) ? v : [v]).forEach((c) => { if (c && typeof (c as N).type === 'string') walk(c as N, n, k); }); }
  };
  walk(acorn.parse(code, { ecmaVersion: 'latest' }) as unknown as N);
  return [...used].filter((x) => !own.has(x)).sort();
}

test.describe('@staff:desk practice desk', () => {
  test('its code uses drawing and wording helpers only, and handlers of its own', () => {
    const src = readFileSync('src/js/staff/practice.js', 'utf8');
    expect(freeNames(src)).toEqual(['DEFAULT_PRICE', 'Number', 'RIDE_PRICES', 'S', 'Set', '_EL', '_EV', '_P', '_artIcon', '_asciiDigits', '_money', '_on', 'document', 'esc', 'heightToSize', 't', 'typeLabel']);
    // what it touches of the page's state is its own two fields
    expect([...new Set([...src.matchAll(/\bS\.(\w+)/g)].map((m) => m[1]))].sort()).toEqual(['_prc', '_prcFrom']);
    // a handler by name runs through the page: each one is this file's
    const names = [...src.matchAll(/_on\('(\w+)'/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(8);
    expect(names.filter((n) => !n.startsWith('_prc'))).toEqual([]);
    expect(src).not.toMatch(/\bRIDE_PRICES\[[^\]]*\]\s*=[^=]|DEFAULT_PRICE\s*=[^=]/); // the fares are read, never set
    expect(src).not.toMatch(/document\.cookie|defaultView|\bimport\(|\bsrc=|\baction=/);
  });

  test('a whole run ticks the five off, sends nothing and leaves the desk as it was', async ({ page }) => {
    await page.clock.setFixedTime(new Date(`${DAY}T20:00:00+03:00`));
    await stubSupabase(page, {
      sessions: [{ id: 's0', day: 'Tuesday', session_date: DAY, capacity: 12, status: 'open', created_at: 1, bike_slots: JSON.stringify({ Road: 4, Hybrid: 4, _time: '20:00 - 23:00' }) }],
      queue_entries: [row(1, 'Amal Road'), row(2, 'Badr Hybrid', { type_preference: 'Hybrid', paid: true })],
      bikes: [{ id: 'b1', bike_number: 11, name: 'Road 011', type: 'Road', size: 'M', status: 'available', colors: ['#111111'] }],
    });
    await unlockStaff(page);
    await page.goto('/#staff');
    await waitForSb(page);
    await page.evaluate(`setStaffTab('queue')`);
    await expect(page.locator('#tab-queue')).toContainText('Amal Road');
    await page.waitForLoadState('networkidle');
    // cq_staff_seen is the idle clock: when staff last touched the page, whatever they touched
    const state = () => page.evaluate(`JSON.stringify([S.queue,S.bikes,S.sessions,S.customers,Object.entries(localStorage).filter(([k])=>k!=='cq_staff_seen').sort(),Object.entries(sessionStorage).sort()])`);

    await page.evaluate(`_prcOpen()`); // fetches its part, then opens
    const box = page.getByRole('dialog', { name: 'Practice desk' });
    await expect(box).toContainText('Nothing is saved.');
    await page.waitForLoadState('networkidle');
    const before = await state(), sent: string[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.method() + ' ' + r.url()); });

    const rowOf = (n: number) => box.locator(`.prc-r[data-n="${n}"]`), did = (k: string) => box.locator(`.prc-try li[data-do="${k}"]`);
    // check in: a number nobody has is refused, the suggested bike goes through
    await rowOf(1).getByRole('button', { name: 'Check in' }).click();
    const dlg = page.locator('#prc-dlg [role="dialog"]');
    await dlg.getByLabel('Bike number').fill('77');
    await dlg.getByRole('button', { name: 'Check in' }).click();
    await expect(dlg.getByRole('alert')).toHaveText('No free bike has this number.');
    await dlg.locator('#prc-sug').click();
    await dlg.getByRole('button', { name: 'Check in' }).click();
    await expect(rowOf(1)).toContainText('On bike');
    await expect(did('in')).toHaveClass(/on/);
    // a walk-in: the height is checked as the desk checks it
    await box.getByRole('button', { name: 'Add walk-in' }).click();
    await dlg.getByLabel('Full name').fill('Test Practice');
    await dlg.getByLabel('Height (cm)').fill('20');
    await dlg.getByRole('button', { name: 'Add walk-in' }).click();
    await expect(dlg.getByRole('alert')).toContainText('between 100 and 250');
    await dlg.getByLabel('Height (cm)').fill('170');
    await dlg.getByRole('button', { name: 'Road' }).click();
    await dlg.getByRole('button', { name: 'Add walk-in' }).click();
    await expect(rowOf(5)).toContainText('Test Practice');
    // another bike, a payment, a return
    await rowOf(3).getByRole('button', { name: /More actions/ }).click();
    await rowOf(3).getByRole('button', { name: 'Change bike' }).click();
    await dlg.getByLabel('Bike number').fill('6');
    await dlg.getByRole('button', { name: 'Change bike' }).click();
    await expect(rowOf(3)).toContainText('P06');
    await rowOf(3).getByRole('button', { name: /More actions/ }).click();
    await rowOf(3).getByRole('button', { name: 'Record payment' }).click();
    await dlg.getByRole('button', { name: 'Card' }).click();
    await dlg.getByRole('button', { name: 'Record payment' }).click();
    await expect(rowOf(3)).toContainText('Paid');
    await rowOf(3).getByRole('button', { name: 'Return bike' }).click();
    await expect(rowOf(3)).toContainText('Complete');
    await expect(box.locator('.prc-try li.on')).toHaveCount(5);

    // Escape closes a window first, then the desk
    await box.getByRole('button', { name: 'Add walk-in' }).click();
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveCount(0);
    await expect(box).toBeVisible();
    expect(await state()).toBe(before);
    await box.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(box).toHaveCount(0);
    expect(await page.evaluate(`S._prc`)).toBeNull();
    await expect(page.locator('#tab-queue')).toContainText('Amal Road');
    await expect(page.locator('#tab-queue')).not.toContainText('Test Practice');
    await page.waitForLoadState('networkidle');
    expect(sent).toEqual([]); // not one request but the page's own reads, from the first tap to after it closed
  });

  test('Arabic: its own names, right to left', async ({ page }) => {
    await stubSupabase(page, {});
    await unlockStaff(page);
    await page.goto('/#staff');
    await waitForSb(page);
    await page.evaluate(`setLang('ar')`);
    await page.waitForFunction(`S.lang==='ar'&&_langLoaded('ar')`);
    await page.evaluate(`_prcOpen()`);
    const box = page.locator('#prc-modal .prc-box');
    await expect(box.locator('.prc-r').first()).toContainText('هدى تجربة');
    await expect(box).toContainText('لا يُحفظ شيء');
    expect(await box.evaluate((e) => getComputedStyle(e).direction)).toBe('rtl');
  });
});

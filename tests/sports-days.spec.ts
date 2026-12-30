import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Team > Open Sports Days (the user, 2026-12-30; migration 20261230100000): who of a few people attended each Open Sports
// Day, when they came and left. Only the listed accounts see it (staff_sday_book answers see:false to the rest); one edits.
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const book = (x: Record<string, unknown> = {}) => ({ see: true, edit: true, people: [{ id: A, name: 'Amal One' }, { id: B, name: 'Badr Two' }],
  days: ['2026-12-29', '2026-12-27'], rows: [{ day: '2026-12-29', id: A, yes: true, in: '17:40', out: '23:10' }, { day: '2026-12-27', id: A, yes: false, in: null, out: null },
    { day: '2026-12-29', id: B, yes: true, in: '18:20', out: '00:10' }], ...x });

async function boot(page: Page, answer: unknown, path = '/team/sports-days') {
  await stubSupabase(page, { 'rpc:staff_operator_list': [], 'rpc:staff_team_list': [], 'rpc:staff_sday_book': answer });
  await unlockStaff(page);
  await page.goto(path);
  await waitForSb(page);
}

test.describe('@staff:team Open Sports Days', () => {
  test('the editor sees who came and left, and saves a day', async ({ page }) => {
    await boot(page, book());
    const sent: Record<string, unknown>[] = [];
    await page.route('**/rest/v1/rpc/staff_sday_save', (r) => {
      sent.push(r.request().postDataJSON());
      return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: '{"ok":true}' });
    });
    await expect(page.locator('#sdy-book tbody tr')).toHaveCount(2);
    await expect(page.locator('#sdy-book tr[data-day="2026-12-29"]')).toContainText('17:40–23:10');
    await expect(page.locator('#sdy-book tr[data-day="2026-12-27"] .sdy-no')).toContainText('Did not attend');
    await expect(page.locator('#sdy-book tr[data-day="2026-12-27"] .sdy-wait')).toContainText('Not entered');
    const card = (id: string) => page.locator(`#sdy-stats [data-p="${id}"]`);
    await expect(card(A)).toContainText('50%');
    await expect(card(A)).toContainText('1 of 2');
    await expect(card(A).locator('dd')).toHaveText(['17:40', '23:10', '05:30']);
    await expect(card(B)).toContainText('1 of 1'); // a day not entered is not a day missed
    await expect(card(B).locator('dd')).toHaveText(['18:20', '00:10', '05:50']); // left after midnight
    await page.locator('#sdy-book tr[data-day="2026-12-27"] button').click();
    const inp = (k: string, id: string) => page.locator(`#confirm-modal [data-sdy="${k}"][data-id="${id}"]`);
    await expect(inp('in', B)).toBeHidden();
    await inp('st', B).selectOption('yes');
    await inp('in', B).fill('18:00');
    await inp('out', B).fill('17:00');
    await page.locator('#sdy-go').click();
    await expect(page.locator('#sdy-err')).toContainText('Check the times');
    expect(sent).toHaveLength(0);
    await inp('out', B).fill('00:20'); // after midnight
    await page.locator('#sdy-go').click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ p_day: '2026-12-27', p_rows: [{ id: A, st: 'no', in: '', out: '' }, { id: B, st: 'yes', in: '18:00', out: '00:20' }] });
    await expect(page.locator('#sdy-go')).toHaveCount(0);
  });

  test('a listed account that does not edit reads it only', async ({ page }) => {
    await boot(page, book({ edit: false }));
    await expect(page.locator('#sdy-book tbody tr')).toHaveCount(2);
    await expect(page.locator('#sdy-book button')).toHaveCount(0);
  });

  test('another admin gets neither the pill nor the page', async ({ page }) => {
    await boot(page, { see: false });
    await expect(page.locator('#tab-team .tm-views')).toBeVisible();
    await page.waitForFunction('S._sdy&&S._sdy.d&&S._sdy.d.see===false');
    await page.evaluate('renderTeam()');
    await expect(page.locator('[data-view="sportsdays"]')).toHaveCount(0);
    await expect(page.locator('#sdy-book')).toHaveCount(0);
    await expect(page.locator('#tab-team .filter-pill.active')).toHaveAttribute('data-view', 'access');
  });
});

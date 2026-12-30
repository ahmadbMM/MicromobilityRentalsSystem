import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, loginCustomer, waitForSb } from './helpers/supabase';

// My goal on Stats (the customer experience round of 30 December 2026, option 65): one card on Stats for every rider - a
// number of sessions and a last day the rider picks, then "5 of 8". The database counts and gives the badge Goal reached
// (customer_goal, customer_goal_set, customer_goal_clear; migration 20261231161000). It is on Stats alone, a database
// without the functions draws no card, and a goal whose last day passed unreached is simply not there (the database
// answers no goal). All Supabase traffic is stubbed; the three calls are answered here by a small stand-in.

type Goal = { target: number; starts_on: string; ends_on: string; done: number; reached: boolean; reached_at: string | null } | null;
type Api = { goal: Goal; season: string | null; calls: { fn: string; body: Record<string, unknown> }[]; next?: (fn: string, body: Record<string, unknown>) => unknown; fail?: boolean; badge?: boolean };
const TODAY = '2099-03-10';
const running = (done: number, target = 8, ends = '2099-04-30'): Goal => ({ target, starts_on: '2099-03-01', ends_on: ends, done, reached: false, reached_at: null });
const answer = (a: Api, extra: Record<string, unknown> = {}) => ({ ok: true, goal: a.goal, season_end: a.season, today: TODAY, new_badge: false, ...extra });

async function open(page: Page, a: Partial<Api> = {}, o: { lang?: string; path?: string; fixtures?: Record<string, unknown> } = {}): Promise<Api> {
  const api: Api = { goal: null, season: null, calls: [], ...a };
  await page.clock.setFixedTime(new Date(TODAY + 'T12:00:00+03:00'));
  await stubSupabase(page, { sessions: [], 'rpc:list_sessions': [], queue_entries: [], 'rpc:my_bookings': [], ...(o.fixtures || {}) });
  await page.route('**/rest/v1/rpc/customer_goal*', async (route) => {
    const fn = new URL(route.request().url()).pathname.split('/').pop()!, body = (route.request().postDataJSON() || {}) as Record<string, unknown>;
    api.calls.push({ fn, body });
    const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    if (api.fail) return route.fulfill({ status: 500, headers: cors, body: JSON.stringify({ code: 'XX000', message: 'boom' }) });
    let out: unknown = api.next ? api.next(fn, body) : undefined;
    if (out === undefined) {
      if (fn === 'customer_goal_set') api.goal = { target: Number(body.p_target), starts_on: api.goal && !api.goal.reached ? api.goal.starts_on : TODAY, ends_on: String(body.p_ends), done: api.goal && !api.goal.reached ? api.goal.done : 0, reached: false, reached_at: null };
      if (fn === 'customer_goal_clear') api.goal = null;
      out = answer(api, { new_badge: !!api.badge && fn === 'customer_goal' });
    }
    return route.fulfill({ status: 200, headers: cors, body: JSON.stringify(out) });
  });
  await loginCustomer(page, { id: 'c1', name: 'Spec Rider' });
  await page.goto((o.path || '/account/stats') + '?lang=' + (o.lang || 'en'));
  await waitForSb(page);
  return api;
}
const card = (page: Page) => page.locator('#acc-pane-stats #gl-host');
const pop = (page: Page) => page.locator('#confirm-modal .gl-pop');
const text = (l: ReturnType<Page['locator']>) => l.evaluate((e) => (e as HTMLElement).innerText.replace(/\s+/g, ' ').trim());

test.describe('@customer:account My goal on Stats', () => {
  test('no goal: the card offers Set a goal; the pop-up takes a number and a last day and the card then counts', async ({ page }) => {
    const api = await open(page);
    await expect(card(page).locator('.myr-h')).toHaveText('My goal');
    await expect(card(page).locator('#gl-btn')).toHaveText('Set a goal');
    await expect(card(page).locator('.lap-bar')).toHaveCount(0);
    // under the season's card, before the record
    expect(await page.evaluate(`document.querySelector('#acc-pane-stats .mr-season').nextElementSibling.id`)).toBe('gl-host');

    await card(page).locator('#gl-btn').click();
    await expect(pop(page)).toBeVisible();
    await expect(pop(page)).toHaveAttribute('aria-labelledby', 'dlgt-gl');
    await expect(pop(page).locator('#dlgt-gl')).toHaveText('My goal');
    // nothing is picked for the rider: no number, no day
    await expect(pop(page).locator('#gl-n')).toHaveValue('');
    await expect(pop(page).locator('.gl-ends .toggle-btn[aria-pressed="true"]')).toHaveCount(0);
    // the ends of the coming three months, this month's too while it is a week or more away; no season, so no season's end
    expect(await pop(page).locator('.gl-ends .toggle-btn').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.trim()))).toEqual(['31 Mar 2099', '30 Apr 2099', '31 May 2099']);
    await expect(pop(page).locator('#gl-rm')).toHaveCount(0);

    // Save with nothing picked says what is missing, and asks nothing of the server
    await pop(page).locator('#gl-save').click();
    await expect(pop(page).locator('.gl-err')).toHaveText('Choose a number of sessions and an end date.');
    expect(api.calls.filter((c) => c.fn === 'customer_goal_set')).toHaveLength(0);

    // the number is typed or stepped, digits only, 1 to 99
    await pop(page).locator('#gl-n').fill('7x');
    await expect(pop(page).locator('#gl-n')).toHaveValue('7');
    await expect(pop(page).locator('.gl-err')).toHaveText('');
    await pop(page).locator('#gl-inc').click();
    await expect(pop(page).locator('#gl-n')).toHaveValue('8');
    await pop(page).locator('.gl-ends .toggle-btn', { hasText: '30 Apr 2099' }).click();
    await expect(pop(page).locator('.gl-ends .toggle-btn[aria-pressed="true"]')).toHaveText('30 Apr 2099');
    await pop(page).locator('#gl-save').click();
    await expect(pop(page)).toHaveCount(0);
    expect(api.calls.filter((c) => c.fn === 'customer_goal_set').map((c) => c.body)).toEqual([{ p_id: 'c1', p_token: 'tok-spec', p_target: 8, p_ends: '2099-04-30' }]);
    await expect.poll(() => text(card(page))).toBe('My goal 0 of 8 Sessions Until 30 Apr 2099 Change');
    await expect(card(page).locator('#gl-btn')).toBeFocused();
    // the phone notes only that a goal runs for this account, to hold the card's height at the next visit
    expect(await page.evaluate(`localStorage.getItem('mm_gl')`)).toBe('c1');
  });

  test('a running goal: 5 of 8 with its bar and last day; Change cannot go under the sessions done; Remove goal asks first', async ({ page }) => {
    const api = await open(page, { goal: running(5) });
    await expect.poll(() => text(card(page))).toBe('My goal 5 of 8 Sessions Until 30 Apr 2099 Change');
    expect(await card(page).locator('.lap-bar i').evaluate((e) => getComputedStyle(e).getPropertyValue('--w').trim())).toBe('63%');
    await card(page).locator('#gl-btn').click();
    await expect(pop(page).locator('#gl-n')).toHaveValue('8');
    await expect(pop(page).locator('.gl-ends .toggle-btn[aria-pressed="true"]')).toHaveText('30 Apr 2099');
    await pop(page).locator('#gl-dec').click();
    await pop(page).locator('#gl-dec').click();
    await expect(pop(page).locator('#gl-n')).toHaveValue('6');
    await expect(pop(page).locator('#gl-dec')).toBeDisabled();
    // typed under it: said, not sent
    await pop(page).locator('#gl-n').fill('5');
    await pop(page).locator('#gl-save').click();
    await expect(pop(page).locator('.gl-err')).toHaveText('Choose a number above the sessions already done.');
    expect(api.calls.filter((c) => c.fn === 'customer_goal_set')).toHaveLength(0);
    // a change keeps the sessions done
    await pop(page).locator('#gl-n').fill('10');
    await pop(page).locator('.gl-ends .toggle-btn', { hasText: '31 May 2099' }).click();
    await pop(page).locator('#gl-save').click();
    await expect(pop(page)).toHaveCount(0);
    await expect.poll(() => text(card(page))).toBe('My goal 5 of 10 Sessions Until 31 May 2099 Change');

    // Remove goal: asked first, then gone; the card offers Set a goal again and the phone's note goes
    await card(page).locator('#gl-btn').click();
    await pop(page).locator('#gl-rm').click();
    await expect(page.locator('#confirm-modal #dlgt-confirm')).toHaveText('Remove this goal?');
    expect(api.calls.filter((c) => c.fn === 'customer_goal_clear')).toHaveLength(0);
    await page.locator('#confirm-modal .btn-red').click();
    await expect(card(page).locator('#gl-btn')).toHaveText('Set a goal');
    expect(api.calls.filter((c) => c.fn === 'customer_goal_clear').map((c) => c.body)).toEqual([{ p_id: 'c1', p_token: 'tok-spec' }]);
    expect(await page.evaluate(`localStorage.getItem('mm_gl')`)).toBeNull();
  });

  test('the season\'s end is offered first; a goal set elsewhere on another day keeps its day in the list', async ({ page }) => {
    await open(page, { season: '2099-04-15', goal: running(1, 4, '2099-06-12') });
    await card(page).locator('#gl-btn').click();
    const ends = pop(page).locator('.gl-ends .toggle-btn');
    expect(await ends.evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText.replace(/\s+/g, ' ').trim()))).toEqual(['End of the season 15 Apr 2099', '31 Mar 2099', '30 Apr 2099', '31 May 2099', '12 Jun 2099']);
    await expect(pop(page).locator('.gl-ends .toggle-btn[aria-pressed="true"]')).toHaveText('12 Jun 2099');
    // every control a thumb can hit
    for (const b of await pop(page).locator('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test('reached: 8 of 8, Goal reached, and the badge is read with the others; a new goal starts with nothing picked', async ({ page }) => {
    const api = await open(page, { goal: { target: 8, starts_on: '2099-01-01', ends_on: '2099-02-28', done: 8, reached: true, reached_at: '2099-03-10T08:00:00Z' }, badge: true },
      { fixtures: {
        'rpc:customer_my_badges': [{ slug: 'goal_reached', icon: 'target', color: 'green', name: 'Goal reached', name_ar: 'تحقق الهدف', system: true, note: null, at: '2099-03-10T08:00:00Z' }],
        'rpc:badge_catalog': [{ slug: 'first_lap', icon: 'flag', color: 'green', name: 'First Lap', system: true, auto: true, sort: 100 }, { slug: 'goal_reached', icon: 'target', color: 'green', name: 'Goal reached', system: true, auto: false, sort: 99, held_only: true }],
      } });
    const badges: string[] = [];
    page.on('request', (r) => { if (/\/rpc\/customer_my_badges/.test(r.url())) badges.push(r.url()); });
    await expect(card(page).locator('.gl-ok')).toHaveText('Goal reached');
    await expect(card(page).locator('#gl-btn')).toHaveText('Set a new goal');
    await expect.poll(() => text(card(page))).toBe('My goal 8 of 8 Sessions Goal reached Set a new goal');
    expect(await card(page).locator('.lap-bar i').evaluate((e) => getComputedStyle(e).getPropertyValue('--w').trim())).toBe('100%');
    // the badge the database just gave is read again, and it is the app's own, named in the reader's language
    await expect.poll(() => badges.length).toBeGreaterThan(0);
    expect(await page.evaluate(`[BD_SYS.goal_reached,BDG_HELD_ONLY.has('goal_reached'),t('bdgGoalReached'),_bdgName({slug:'goal_reached',system:true})]`)).toEqual([['target', 'green', 'bdgGoalReached'], true, 'Goal reached', 'Goal reached']);
    // and it is shown as any new badge is: its pop-up, once, with what it means
    const bp = page.locator('#badge-pop');
    await expect(bp).toBeVisible({ timeout: 15000 });
    await expect(bp).toContainText('Goal reached');
    await expect(bp.locator('.badge-pop-about')).toContainText('For setting yourself a number of sessions and finishing them in time.');
    await expect(bp.locator('svg.bdg-m, svg.badge-pop-ic').first()).toBeVisible();
    // the rider's own doing: Earned, never "Given by the MicroMobility team"
    await expect(bp.locator('.badge-pop-earned')).toHaveText(/^\s*Earned\s*$/);
    await expect(bp).not.toContainText('Given by');
    await page.evaluate(`_bdgPopClose()`);
    await expect(bp).toHaveCount(0);
    await card(page).locator('#gl-btn').click();
    await expect(pop(page).locator('#gl-n')).toHaveValue('');
    await expect(pop(page).locator('#gl-rm')).toHaveCount(0);
    await pop(page).locator('#gl-inc').click();
    await expect(pop(page).locator('#gl-n')).toHaveValue('1');
    await pop(page).locator('.gl-ends .toggle-btn').first().click();
    await pop(page).locator('#gl-save').click();
    await expect(pop(page)).toHaveCount(0);
    expect(api.calls.filter((c) => c.fn === 'customer_goal_set').map((c) => c.body.p_target)).toEqual([1]);
    await expect.poll(() => text(card(page))).toBe('My goal 0 of 1 Sessions Until 31 Mar 2099 Change');
  });

  test('a refusal and a failed save are said in the pop-up and nothing is claimed', async ({ page }) => {
    const api = await open(page, { goal: running(5) });
    await card(page).locator('#gl-btn').click();
    // a session was finished meanwhile: the server refuses the number, and the stepper learns the new floor
    api.next = (fn) => (fn === 'customer_goal_set' ? { ok: false, error: 'low', done: 7 } : undefined);
    await pop(page).locator('#gl-n').fill('7');
    await pop(page).locator('#gl-save').click();
    await expect(pop(page).locator('.gl-err')).toHaveText('Choose a number above the sessions already done.');
    await expect(pop(page).locator('#gl-save')).toBeEnabled();
    await pop(page).locator('#gl-n').fill('9');
    await pop(page).locator('#gl-dec').click();
    await expect(pop(page).locator('#gl-n')).toHaveValue('8');
    await expect(pop(page).locator('#gl-dec')).toBeDisabled();
    // the server fails: said, the pop-up stays with what was picked, the card keeps what it showed
    api.next = undefined; api.fail = true;
    await pop(page).locator('#gl-n').fill('9');
    await pop(page).locator('#gl-save').click();
    await expect(pop(page).locator('.gl-err')).toHaveText('Something went wrong on our side. Try again in a minute.');
    await expect(pop(page).locator('#gl-n')).toHaveValue('9');
    await expect.poll(() => text(card(page))).toBe('My goal 5 of 8 Sessions Until 30 Apr 2099 Change');
    // Close, Escape and a tap beside it all leave without saving
    await page.keyboard.press('Escape');
    await expect(pop(page)).toHaveCount(0);
    await expect.poll(() => text(card(page))).toBe('My goal 5 of 8 Sessions Until 30 Apr 2099 Change');
  });

  test('Change on a goal reached meanwhile: the card says so with its badge, nothing new is started', async ({ page }) => {
    const api = await open(page, { goal: running(7) });
    await expect(card(page).locator('.rec-n')).toHaveText('7 of 8');
    const badges: string[] = [];
    page.on('request', (r) => { if (/\/rpc\/customer_my_badges/.test(r.url())) badges.push(r.url()); });
    await card(page).locator('#gl-btn').click();
    await pop(page).locator('#gl-n').fill('10');
    // the eighth session was closed while the page stood open: the database answers the goal as reached and keeps it
    api.next = (fn) => (fn === 'customer_goal_set' ? answer(api, { goal: { ...running(8)!, reached: true, reached_at: '2099-03-10T09:00:00Z' }, new_badge: true }) : undefined);
    await pop(page).locator('#gl-save').click();
    await expect(pop(page)).toHaveCount(0);
    await expect.poll(() => text(card(page))).toBe('My goal 8 of 8 Sessions Goal reached Set a new goal');
    await expect.poll(() => badges.length).toBeGreaterThan(0);
  });

  test('a read that finds the goal reached while Change stands open: Save closes it, sends nothing and the card keeps Goal reached', async ({ page }) => {
    const api = await open(page, { goal: running(7) });
    await expect(card(page).locator('.rec-n')).toHaveText('7 of 8');
    // Stats opened again six minutes later: the card asks again, and that answer is held until the pop-up is open
    let release: (() => void) | null = null;
    await page.route('**/rest/v1/rpc/customer_goal', async (route) => {
      if (release) return route.fallback();
      await new Promise<void>((r) => { release = r; });
      api.goal = { ...running(8)!, reached: true, reached_at: '2099-03-10T09:05:00Z' };
      return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(answer(api, { new_badge: true })) });
    });
    await page.clock.setFixedTime(new Date(TODAY + 'T12:06:00+03:00'));
    await page.locator('#tab-account [data-acc-view="account"]').click();
    await page.locator('#tab-account [data-acc-view="stats"]').click();
    await expect.poll(() => !!release).toBe(true);
    await card(page).locator('#gl-btn').click();
    await pop(page).locator('#gl-n').fill('10');
    release!();
    await expect(card(page).locator('.rec-n')).toHaveText('8 of 8');
    await expect(pop(page).locator('#gl-n')).toHaveValue('10'); // what is being typed is left alone
    await pop(page).locator('#gl-save').click();
    await expect(pop(page)).toHaveCount(0);
    expect(api.calls.filter((c) => c.fn === 'customer_goal_set')).toHaveLength(0);
    await expect.poll(() => text(card(page))).toBe('My goal 8 of 8 Sessions Goal reached Set a new goal');
    // a new goal is then the rider's own choice, and is sent
    await card(page).locator('#gl-btn').click();
    await expect(pop(page).locator('#gl-n')).toHaveValue('');
    await pop(page).locator('#gl-n').fill('10');
    await pop(page).locator('.gl-ends .toggle-btn').first().click();
    await pop(page).locator('#gl-save').click();
    await expect.poll(() => text(card(page))).toBe('My goal 0 of 10 Sessions Until 31 Mar 2099 Change');
  });

  test('a read asked before a save or a removal and answered after it never brings the old goal back', async ({ page }) => {
    const api = await open(page, { goal: running(5) });
    const n = card(page).locator('.rec-n');
    await expect(n).toHaveText('5 of 8');
    // Stats opened again six minutes later: the card keeps what it has and asks again; that answer is held here
    let release: (() => void) | null = null, hold = false;
    await page.route('**/rest/v1/rpc/customer_goal', async (route) => {
      if (!hold) return route.fallback();
      hold = false;
      const body = JSON.stringify(answer(api));
      await new Promise<void>((r) => { release = r; });
      return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body });
    });
    const again = async (at: string) => {
      await page.clock.setFixedTime(new Date(TODAY + 'T' + at + ':00+03:00'));
      release = null; hold = true;
      await page.locator('#tab-account [data-acc-view="account"]').click();
      await page.locator('#tab-account [data-acc-view="stats"]').click();
      await expect.poll(() => !!release).toBe(true);
    };
    const late = async () => {
      const done = page.waitForResponse((r) => /\/rpc\/customer_goal$/.test(new URL(r.url()).pathname));
      release!(); await (await done).finished();
      await expect.poll(() => page.evaluate(`S._gl.busy`)).toBe(false);
    };
    await again('12:06');
    await card(page).locator('#gl-btn').click();
    await pop(page).locator('#gl-n').fill('12');
    await pop(page).locator('#gl-save').click();
    await expect(n).toHaveText('5 of 12');
    await late();
    await expect(n).toHaveText('5 of 12');
    await again('12:12');
    await card(page).locator('#gl-btn').click();
    await pop(page).locator('#gl-rm').click();
    await page.locator('#confirm-modal .btn-red').click();
    await expect(card(page).locator('#gl-btn')).toHaveText('Set a goal');
    await late();
    await expect(card(page).locator('#gl-btn')).toHaveText('Set a goal');
    await expect(n).toHaveCount(0);
  });

  test('a read that fails offers Try again; a database without the goal draws no card', async ({ page }) => {
    const api = await open(page, { fail: true });
    await expect(card(page).locator('.gl-no')).toContainText('Something went wrong on our side. Try again in a minute.');
    await expect(card(page).locator('#gl-btn')).toHaveCount(0);
    api.fail = false; api.goal = running(2, 3);
    await card(page).getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => text(card(page))).toBe('My goal 2 of 3 Sessions Until 30 Apr 2099 Change');
  });

  test('no function in the database: Stats is as it was', async ({ page }) => {
    await open(page, { next: () => null });
    await expect(page.locator('#acc-pane-stats .mr-season')).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    // and it stays away when the page is drawn again
    await page.evaluate(`renderAccount()`);
    await expect(card(page)).toHaveCount(0);
    expect(await page.evaluate(`S._glOff`)).toBe(true);
  });

  test('on Stats alone: not on Home, not on Account or Badges, asked only when Stats opens, gone at sign-out', async ({ page }) => {
    const api = await open(page, { goal: running(5) }, { path: '/account' });
    await expect(page.locator('#tab-account .acc-views')).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(api.calls).toHaveLength(0); // the Account part asks nothing of the goal
    await page.locator('#tab-account [data-acc-view="stats"]').click();
    await expect(card(page).locator('.rec-n')).toHaveText('5 of 8');
    expect(api.calls.map((c) => c.fn)).toEqual(['customer_goal']);
    await expect(page.locator('#acc-pane-account #gl-host, #acc-pane-badges #gl-host')).toHaveCount(0);
    await page.evaluate(`custHome()`);
    await expect(page.locator('#view-landing')).toBeVisible();
    expect(await page.evaluate(`document.getElementById('view-landing').innerText`)).not.toMatch(/My goal|5 of 8/);
    // sign-out on a shared phone: the goal in memory and the phone's note go
    await page.evaluate(`doLogout(true)`);
    expect(await page.evaluate(`[S._gl,localStorage.getItem('mm_gl')]`)).toEqual([null, null]);
  });

  test('Arabic: the card and the pop-up read right to left in the app\'s words, digits 0-9', async ({ page }) => {
    await open(page, { goal: running(5), season: '2099-04-15' }, { lang: 'ar' });
    await expect(card(page).locator('.myr-h')).toHaveText('هدفي');
    await expect(card(page).locator('.rec-n')).toHaveText('5 من 8');
    await expect(card(page).locator('.rec-l')).toHaveText('الجلسات');
    await expect(card(page).locator('.gl-l')).toContainText('حتى');
    await expect.poll(() => text(card(page).locator('.gl-l'))).toMatch(/^حتى 30 أبريل 2099$/);
    await card(page).locator('#gl-btn').click();
    expect(await pop(page).evaluate((e) => getComputedStyle(e).direction)).toBe('rtl');
    await expect(pop(page).locator('#dlgt-gl')).toHaveText('هدفي');
    await expect(pop(page).locator('.gl-ends .toggle-btn').first()).toContainText('نهاية الموسم');
    await expect(pop(page).locator('#gl-save')).toHaveText('حفظ');
    await expect(pop(page).locator('#gl-rm')).toHaveText('إزالة الهدف');
    // digits typed on an Arabic keyboard are taken as 0-9
    await pop(page).locator('#gl-n').fill('١٢');
    await expect(pop(page).locator('#gl-n')).toHaveValue('12');
    expect(await pop(page).innerText()).not.toMatch(/[٠-٩!]/);
  });
});

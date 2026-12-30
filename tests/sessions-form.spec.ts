import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The new session form: date, times, places and name open with Create beside the title, the other fields in groups
// that say their values in one line, and the rider's card beside it (behind Preview on a phone), in English or Arabic.
// The day is held at Tuesday 5 January 2027, 13:00 in Riyadh.
const NOW = new Date('2027-01-05T10:00:00Z');
const night = (id: string, extra: Record<string, unknown> = {}) => ({
  id, session_date: id.slice(0, 10), day: 'Tuesday', status: 'open', capacity: 20, created_at: 1,
  bike_slots: '{"_time":"21:00 - 23:00","_total":20}', title: '', location: '', draft: false, opens_at: null, ...extra,
});
async function open(page: Page, sessions: unknown[] = [night('2027-01-04')], lang?: string) {
  await page.clock.setFixedTime(NOW);
  await stubSupabase(page, { sessions });
  await unlockStaff(page);
  await page.addInitScript((l) => { // a device that has opened no group
    if (!sessionStorage.getItem('nsf')) { sessionStorage.setItem('nsf', '1'); localStorage.setItem('cq_ns_open', ''); if (l) localStorage.setItem('cq_lang', l); }
  }, lang);
  await page.goto('/sessions');
  await waitForSb(page);
  await page.waitForFunction(`S.dataLoaded&&S.staffTab==='sessions'`);
  await page.evaluate(`_n6rNsOpen('2027-01-12')`);
  await expect(page.locator('#sess-add-form')).toBeVisible();
}
const kind = (page: Page, k: string) => page.evaluate(`S.newSessEvent='${k}';_nsFill();renderSessions()`);
const posts = (page: Page) => {
  const l: Record<string, unknown>[] = [];
  page.on('request', (r) => { if (r.method() === 'POST' && /\/rest\/v1\/sessions/.test(r.url())) { const b = r.postDataJSON(); l.push(...(Array.isArray(b) ? b : [b])); } });
  return l;
};
const form = (page: Page) => page.locator('#sess-add-form');
const card = (page: Page, host = '.nsf-aside') => page.frameLocator(`${host} .nsf-frame`);

test.describe('@staff:sessions the new session form', () => {
  test('date, times and places stand open; the rest is folded, each group with its values', async ({ page }) => {
    await open(page);
    for (const id of ['ns-date', 'ns-start', 'ns-end', 'ns-total']) await expect(page.locator('#' + id)).toBeVisible();
    for (const id of ['ns-repeat', 'ns-desc', 'ns-wl', 'ns-collect', 'ns-wlcollect', 'ns-host', 'n6s-every', 'n6s-until']) {
      await expect(page.locator('#' + id)).toHaveCount(1);
      await expect(page.locator('#' + id)).toBeHidden();
    }
    await expect(page.locator('#nsf-bikes-s')).toContainText('168 bikes');
    await expect(page.locator('#nsf-rep-s')).toHaveText('Just this date');
    await expect(page.locator('#nsf-wl-s')).toContainText('No limit');
    await page.locator('#ns-total').fill('40');
    await expect(page.locator('#nsf-bikes-s')).toContainText('40 bikes');
    const tog = page.locator('#nsf-wl-t');
    await tog.click();
    await expect(tog).toHaveAttribute('aria-expanded', 'true');
    await page.locator('#ns-wl').fill('12');
    await expect(page.locator('#nsf-wl-s bdi')).toHaveText(/^12 · /);
    await page.evaluate('renderSessions()');
    await expect(page.locator('#ns-wl')).toBeVisible(); // stays open over a redraw
    await expect(page.locator('#ns-wl')).toHaveValue('12');
  });

  test('every kind keeps its fields, each once', async ({ page }) => {
    await open(page);
    const want: Record<string, string[]> = {
      jcc: ['ns-date', 'ns-start', 'ns-end', 'ns-collect', 'ns-wlcollect', 'ns-total', 'ns-wl', 'ns-desc', 'ns-repeat', 'ns-host', 'ns-lockers', 'ns-few', 'ns-mf', 'ns-bup', 'ns-feat', 'vsf-host', 'ns-place'],
      community: ['ns-spots', 'ns-map', 'ns-wl', 'ns-desc', 'ns-few', 'ns-feat', 'ns-host', 'vsf-host'],
      petromin: ['ns-title', 'ns-collect', 'ns-wlcollect', 'ns-lockers', 'ns-desc'],
      swim: ['ns-title', 'ns-spots', 'ns-map', 'ns-sg-lbl'],
      event: ['ns-title', 'ns-price', 'ns-spots', 'ns-map', 'ns-desc'],
      vlap: ['ns-title', 'ns-price', 'ns-spots'],
      ktbus: ['ns-spots', 'ns-desc'],
    };
    for (const [k, ids] of Object.entries(want)) {
      await kind(page, k);
      for (const id of ids) await expect(page.locator(`#sess-add-form #${id}`), `${k} ${id}`).toHaveCount(1);
      const twice = await page.evaluate(`(()=>{const l=[...document.querySelectorAll('#sess-add-form [id]')].map(e=>e.id);return l.filter((x,i)=>l.indexOf(x)!==i)})()`);
      expect(twice, k).toEqual([]);
    }
  });

  test('Create beside the title saves what a folded group holds; a refused field opens its group', async ({ page }) => {
    const made = posts(page);
    await open(page);
    await page.locator('#nsf-see-t').click();
    await page.locator('#ns-desc').fill('Bring lights');
    await page.locator('#nsf-see-t').click();
    await expect(page.locator('#nsf-see-s')).toContainText('Bring lights');
    await page.locator('#nsf-place-t').click();
    await page.locator('#ns-collect').fill('22:30'); // later than the start
    await page.locator('#nsf-place-t').click();
    await expect(page.locator('#ns-collect')).toBeHidden();
    await form(page).getByRole('button', { name: 'Create session' }).click();
    await expect(page.locator('#ns-collect')).toBeFocused();
    expect(made).toHaveLength(0);
    await page.locator('#ns-collect').fill('20:15');
    await form(page).getByRole('button', { name: 'Create session' }).click();
    await expect.poll(() => made.length).toBe(1);
    expect(made[0].description).toBe('Bring lights');
    expect(JSON.parse(String(made[0].bike_slots))).toMatchObject({ _time: '21:00 - 23:00', _collect: '20:15', _total: 168 });
  });

  test('with no bikes yet Create opens Bikes', async ({ page }) => {
    await open(page);
    await page.evaluate(`S.newSessMode='fleet';S.newSessAssignedIds=[];renderSessions()`);
    await expect(page.locator('#nsf-cnt')).toBeVisible();
    await form(page).getByRole('button', { name: 'Create session' }).click();
    await expect(page.locator('#nsf-bikes-t')).toHaveAttribute('aria-expanded', 'true');
  });

  test('Save as draft makes a draft whatever the opening choice says', async ({ page }) => {
    const made = posts(page);
    await open(page);
    await expect(form(page).getByRole('button', { name: 'Save as draft' })).toHaveCount(0); // Create makes a draft already
    await page.evaluate(`_n6sPubSet('open')`);
    await form(page).getByRole('button', { name: 'Save as draft' }).click();
    await expect.poll(() => made.length).toBe(1);
    expect(made[0].status).toBe('closed');
    expect(made[0].draft).toBe(true);
  });

  test('filled from a session with one start time, the new one keeps one time', async ({ page }) => {
    const made = posts(page);
    await open(page, [night('2027-01-04-ev', { event_kind: 'community', ride_kind: 'event', spots: 20, needs_approval: false, open_to_all: true, bike_slots: '{"_time":"18:30"}' })]);
    await kind(page, 'event');
    await expect(page.locator('#ns-start')).toHaveValue('18:30');
    await expect(page.locator('#ns-end')).toHaveValue('');
    await form(page).getByRole('button', { name: 'Create session' }).click();
    await expect.poll(() => made.length).toBe(1);
    expect(JSON.parse(String(made[0].bike_slots))._time).toBe('18:30');
  });

  test('the rider’s card follows the form, in English and in Arabic', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    await expect(card(page).locator('.sess-card-time')).toContainText('9');
    await page.locator('#ns-start').fill('19:00');
    await expect(card(page).locator('.sess-card-time')).toContainText('7');
    await kind(page, 'event');
    await page.locator('#ns-title').fill('Night Market Ride');
    await expect(card(page).locator('.sess-card')).toContainText('Night Market Ride');
    await expect(page.locator('#nsf-see-s')).toContainText('No Arabic name');
    await page.locator('.nsf-aside').getByRole('button', { name: 'العربية' }).click();
    await expect(card(page).locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(card(page).locator('.sess-card')).toContainText('Night Market Ride'); // the missing Arabic name shows
    await page.evaluate(`S.newSessTitleAr='جولة السوق الليلي';renderSessions()`);
    await expect(card(page).locator('.sess-card')).toContainText('جولة السوق الليلي');
    expect(await page.evaluate('S.lang')).toBe('en');
    await expect(page.locator('#sess-add-form h2')).toHaveText('New session');
  });

  test('every kind draws a card', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page);
    for (const k of ['community', 'petromin', 'swim', 'workshop', 'snd96', 'event', 'runher', 'defe5k', 'rm10k', 'yoga', 'farm', 'ktri', 't100r', 'paint', 'ktbus', 'wed', 'fri', 'tyouth', 'vlap', 'arena']) {
      await kind(page, k);
      await expect(card(page).locator('.sess-card'), k).toBeVisible();
    }
  });

  test('on a phone the card is behind Preview', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await expect(page.locator('.nsf-aside')).toBeHidden();
    await form(page).getByRole('button', { name: 'Preview' }).click();
    const dlg = page.getByRole('dialog', { name: 'As riders see it' });
    await expect(dlg).toBeVisible();
    await expect(card(page, '#confirm-modal').locator('.sess-card-time')).toContainText('9');
    await dlg.getByRole('button', { name: 'العربية' }).click();
    await expect(card(page, '#confirm-modal').locator('html')).toHaveAttribute('dir', 'rtl');
    await dlg.getByRole('button', { name: 'Done' }).click();
    await expect(form(page)).toBeVisible();
    expect(await page.evaluate('document.documentElement.scrollWidth<=innerWidth')).toBe(true);
  });

  test('in Arabic the groups read in Arabic', async ({ page }) => {
    await open(page, undefined, 'ar');
    await expect(page.locator('#nsf-see-t .nsf-ttl')).toHaveText('ما يراه المشاركون');
    await expect(page.locator('#nsf-ext-t .nsf-ttl')).toHaveText('إضافات');
  });
});

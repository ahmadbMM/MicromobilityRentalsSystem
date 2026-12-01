import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb, type Fixtures } from './helpers/supabase';

// Staff UI round ui30 (2026-11-30, the user: "do them all"), the shared look across sections:
// item 5  one section header (_secHead): the title, its .page-sub, the buttons at the row's end; Collection's title
//         above its tabs and the week strip;
// item 13 one tab style (.sec-tabs, the underline tabs), one count style (_cnt: "Held 2", nothing at 0), Everyone /
//         Members / Not members a segmented switch;
// item 16 one status pill (_pill, six tones) that Store, Payments, Marketplace, Safety, Chat and passkeys draw;
// item 38 density Auto (compact with a mouse, comfortable on touch) / Compact / Comfortable on Settings, and J/K (and the
//         arrows once a row is marked) with Enter on every staff list, off with "Single-key shortcuts";
// item 41 the row marks drawn by one rule from custom properties, mirrored for right to left by --rm-dir.

const day = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });

async function staff(page: Page, fx: Fixtures = {}, init?: () => void) {
  const ops = [{ name: 'Spec Staff', has_pin: false }];
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], staff_options: [], 'rpc:staff_operator_list': ops, 'rpc:staff_store_ready': true, ...fx });
  await unlockStaff(page);
  if (init) await page.addInitScript(init);
  await page.goto('/?staff');
  await waitForSb(page);
  await page.evaluate(`S._opPins=${JSON.stringify(ops)};S._opPinsAt=Date.now();S.staffRole='admin';renderStaffTabs();`);
}

const deskOnly = () => test.beforeEach(async () => test.skip(test.info().project.name !== 'chromium', 'a desk with a mouse'));

test.describe('@staff:ui30 one section header', () => {
  deskOnly();
  test('the new sections open with the title, a one-line page-sub and their buttons on one header row', async ({ page }) => {
    await staff(page);
    for (const [tab, panel] of [['store', 'store'], ['payments', 'payments'], ['safety', 'safety'], ['testimonials', 'testimonials'], ['ask', 'ask'], ['chat', 'chat'], ['reports', 'reports'], ['lockers', 'lockers']]) {
      await page.evaluate(`setStaffTab('${tab}')`);
      const head = page.locator(`#tab-${panel} .sec-head`).first();
      await expect(head, tab).toBeVisible();
      await expect(head.locator('h1.page-title'), tab).not.toBeEmpty();
      await expect(head.locator('.page-sub'), tab).not.toBeEmpty();
    }
    // the Marketplace where the database has none yet: the same header over its empty state
    await page.evaluate(`S._mkMode='absent';renderMarket()`);
    await expect(page.locator('#tab-market .sec-head .page-sub')).toHaveText(/marketplace/);
  });

  test("History's log keeps the header with its sub, and the title stays put between views", async ({ page }) => {
    await staff(page);
    await page.evaluate(`S.histView='log';setStaffTab('history')`);
    await expect(page.locator('#tab-history .sec-head .page-sub')).toHaveText(/action log/);
    await page.evaluate(`setStaffTab('store')`);
    const y1 = await page.locator('#tab-store .sec-head h1').evaluate((h) => h.getBoundingClientRect().top);
    await page.evaluate(`S.stoView='codes';setStaffTab('store')`);
    const y2 = await page.locator('#tab-store .sec-head h1').evaluate((h) => h.getBoundingClientRect().top);
    expect(Math.abs(y1 - y2)).toBeLessThan(1);
  });

  test("Collection's title comes before its tabs and the week strip", async ({ page }) => {
    const sid = day(0);
    await staff(page, { sessions: [{ id: sid, day: 'Friday', session_date: sid, capacity: 20, status: 'open', created_at: 1, bike_slots: '{"_time":"19:00 - 21:00"}' }] });
    await page.evaluate(`S.queueView='collect';setStaffTab('queue')`);
    const h1 = page.locator('#tab-queue .sec-head h1');
    await expect(h1).toHaveText('Collection');
    const order = await page.evaluate(() => {
      const q = document.getElementById('tab-queue')!, h = q.querySelector('.sec-head')!, v = q.querySelector('.q-views');
      return v ? !!(h.compareDocumentPosition(v) & Node.DOCUMENT_POSITION_FOLLOWING) : true;
    });
    expect(order).toBe(true);
    await expect(page.locator('#co-host h1.page-title')).toHaveCount(0); // not drawn twice
  });
});

test.describe('@staff:ui30 one tab style, one count style, one pill', () => {
  deskOnly();
  test('the section views are underline tabs; counts are a badge and none at 0', async ({ page }) => {
    await staff(page, { 'rpc:staff_store_ready': true });
    await page.evaluate(`setStaffTab('store')`);
    const act = page.locator('#tab-store .sto-views .sec-tabs > .filter-pill.active');
    await expect(act).toBeVisible();
    const st = await act.evaluate((b) => { const c = getComputedStyle(b); return { top: c.borderTopWidth, bottom: c.borderBottomWidth, radius: c.borderTopLeftRadius }; });
    expect(st.top).toBe('0px');
    expect(st.bottom).toBe('2px');
    expect(st.radius).toBe('0px');
    expect(await page.evaluate(`_cnt(2)`)).toBe(' <span class="num">2</span>');
    expect(await page.evaluate(`_cnt(0)`)).toBe('');
    // a status filter row: the count is a badge after the label, never "(N)"
    await page.evaluate(`setStaffTab('lockers')`);
    await expect(page.locator('#tab-lockers .sec-tabs')).toBeVisible();
  });

  test("People's Everyone / Members / Not members is a segmented switch", async ({ page }) => {
    await staff(page);
    await page.evaluate(`setStaffTab('community');setCommTab('accounts')`);
    await expect(page.locator('.ppl-scope.seg-switch')).toBeVisible();
    await expect(page.locator('.ppl-scope.seg-switch > .toggle-btn')).toHaveCount(3);
  });

  test('one status pill: six tones, and the old status classes map onto them', async ({ page }) => {
    await staff(page);
    const r = await page.evaluate(`[_pill('warning','Open'),_stTone('sto-p-paid'),_stTone('mk-p-hidden'),_stTone('sfs-c-followed'),_stTone('pay-p-refunded'),_stTone('nothing')]`) as string[];
    expect(r[0]).toBe('<span class="st-pill st-warning">Open</span>');
    expect(r.slice(1)).toEqual(['warning', 'danger', 'success', 'muted', 'neutral']);
    const c = await page.evaluate(() => {
      const h = document.createElement('div'); h.innerHTML = (window as unknown as { _pill: (a: string, b: string) => string })._pill('danger', 'X');
      document.getElementById('tab-store')!.appendChild(h);
      const s = getComputedStyle(h.firstElementChild!); const red = getComputedStyle(document.body).getPropertyValue('--red');
      h.remove(); return { color: s.color, border: s.borderTopColor, red };
    });
    expect(c.color).toBe(c.border);
  });
});

test.describe('@staff:ui30 density and keys', () => {
  deskOnly();
  test('Settings offers Auto, Compact and Comfortable; Auto is compact with a mouse', async ({ page }) => {
    await staff(page);
    await expect.poll(() => page.evaluate(`document.documentElement.getAttribute('data-staff-density')`)).toBe('compact');
    await page.evaluate(`S.settingsView='account';setStaffTab('settings')`);
    const seg = page.locator('[data-set-dn]');
    await expect(seg).toHaveCount(3);
    await expect(page.locator('[data-set-dn="auto"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-set-dn="comfortable"]').click();
    await expect.poll(() => page.evaluate(`document.documentElement.getAttribute('data-staff-density')`)).toBe(null);
    expect(await page.evaluate(`localStorage.getItem('cq_staff_density')`)).toBe('comfortable');
    await page.locator('[data-set-dn="auto"]').click();
    await expect.poll(() => page.evaluate(`document.documentElement.getAttribute('data-staff-density')`)).toBe('compact');
    expect(await page.evaluate(`localStorage.getItem('cq_staff_density')`)).toBe(null);
    await expect(page.locator('#set-kb + span')).toContainText('Single-key shortcuts');
  });

  test('J and K walk any staff list, the arrows follow a mark, and the switch turns them off', async ({ page }) => {
    await staff(page);
    await page.evaluate(`setStaffTab('reports')`);
    // three rows of a list in the open section (a stand-in table, as any section's list draws)
    await page.evaluate(() => {
      const t = document.createElement('table'); t.id = 'ui30-t';
      t.innerHTML = '<tbody><tr><td><button type="button" id="ui30-b1">One</button></td></tr><tr><td>Two</td></tr><tr><td>Three</td></tr></tbody>';
      document.getElementById('tab-reports')!.appendChild(t);
    });
    const rows = page.locator('#ui30-t tbody tr');
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    await page.evaluate(`document.activeElement&&document.activeElement.blur&&document.activeElement.blur()`);
    await page.keyboard.press('j');
    await expect(rows.nth(0)).toHaveClass(/kb-cur/);
    await page.keyboard.press('j');
    await expect(rows.nth(1)).toHaveClass(/kb-cur/);
    await page.keyboard.press('ArrowDown');
    await expect(rows.nth(2)).toHaveClass(/kb-cur/);
    await page.keyboard.press('k');
    await expect(rows.nth(1)).toHaveClass(/kb-cur/);
    await expect(page.locator('#ui30-t .kb-cur')).toHaveCount(1);
    await page.keyboard.press('k');
    await page.keyboard.press('Enter'); // no click handler on the row: the keyboard goes to its first control
    await expect(page.locator('#ui30-b1')).toBeFocused();
    await page.evaluate(`document.activeElement.blur();_setKbOn(false)`);
    await page.keyboard.press('j');
    await expect(rows.nth(0)).toHaveClass(/kb-cur/); // unchanged
    await expect(page.locator('#ui30-t .kb-cur')).toHaveCount(1);
  });
});

test.describe('@staff:ui30 density on a touch screen', () => {
  deskOnly();
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1024, height: 768 } });
  test('Auto is comfortable under a coarse pointer', async ({ page }) => {
    await staff(page);
    await expect.poll(() => page.evaluate(`matchMedia('(pointer:coarse)').matches`)).toBe(true);
    expect(await page.evaluate(`document.documentElement.getAttribute('data-staff-density')`)).toBe(null);
  });
});

test.describe('@staff:ui30 row marks', () => {
  for (const dir of ['ltr', 'rtl']) {
    test(`partner, member and influencer bands stack from the start edge (${dir})`, async ({ page }) => {
      await staff(page);
      const sh = await page.evaluate((d) => {
        document.documentElement.setAttribute('dir', d);
        const t = document.createElement('table'); t.className = 'queue-table';
        t.innerHTML = '<tbody><tr class="cm-row-mark ptn-row-mark inf-row"><td>1</td></tr><tr class="cm-row-mark"><td>2</td></tr><tr class="bdf-row cm-row-mark"><td>3</td></tr></tbody>';
        document.getElementById('tab-queue')!.appendChild(t);
        const out = [...t.querySelectorAll('td')].map((x) => getComputedStyle(x).boxShadow);
        t.remove(); return out;
      }, dir);
      const s = dir === 'rtl' ? '-' : '';
      expect(sh[0]).toContain(`rgb(215, 130, 160) ${s}4px 0px 0px 0px inset`);
      expect(sh[0]).toContain(`rgb(12, 122, 61) ${s}7px 0px 0px 0px inset`);
      expect(sh[0]).toContain(`rgb(134, 46, 156) ${s}10px 0px 0px 0px inset`);
      expect(sh[1]).toContain(`rgb(12, 122, 61) ${s}3px 0px 0px 0px inset`);
      expect(sh[2]).toContain(`rgb(200, 16, 46) ${s}6px 0px 0px 0px inset`); // a donor's red stands alone
      expect(sh[2]).not.toContain('rgb(12, 122, 61) ' + s + '3px');
    });
  }
});

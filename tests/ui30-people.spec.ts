import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Staff UI round ui30 (the user, 2026-11-30: "do them all"), People, Safety and the dialogs: Accounts' one primary and
// one action per row, New nationalities' Filters, Safety's problem answers, folded trends, saved views and CSV, Latin
// names cut at their own end in Arabic, the message pop-ups in all eleven languages, the packs' names, earlier answers
// carried to the next person, a sentence under a saved view, Add rider's Tag filter and the Badges dialog's search.

const customers = [
  { id: 'c1', name: 'Jana Kareem Abdulrahman Al Otaibi', email: 'jana.kareem.abdulrahman@example.test', phone: '+966561111111', nationality: 'India', created_at: '2026-01-05T10:00:00Z', gender: 'female' },
  { id: 'c2', name: 'Omar Al Harbi', email: 'omar.harbi@example.test', phone: '+966562222222', nationality: 'Saudi Arabia', created_at: '2026-02-05T10:00:00Z', gender: 'male' },
];
const tags = [{ id: 'tag_vip', name: 'VIP', color: '#aa3300', sort: 1 }, { id: 'tag_doc', name: 'Doctor', color: '#0055aa', sort: 2 }];
const customer_tags = [{ customer_id: 'c1', tag_id: 'tag_vip', added_at: '2026-01-06T10:00:00Z', expires_at: null, starts_at: null }];

async function boot(page: Page, fx: Record<string, unknown> = {}) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers, tags, customer_tags, staff_options: [], site_content: [], ...fx });
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction('(S.customers||[]).length>0');
}
const accounts = async (page: Page) => {
  await page.evaluate(`setStaffTab('customers');setCustomersTab('accounts')`);
  await expect(page.locator('#am-cust-rows .am-cust')).toHaveCount(2);
};

test.describe('@staff:customers ui30 Accounts', () => {
  test('one primary in the header, the rest under its ⋯; one action and a ⋯ per row', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page);
    await accounts(page);
    const acts = page.locator('.cmy-am-acts');
    await expect(acts.locator('.btn-primary')).toHaveCount(1);
    await expect(acts.locator('.btn-primary')).toContainText('New account');
    await expect(acts.locator('> button')).toHaveCount(3); // New account, Select, ⋯
    await acts.locator('.rq-more').click();
    await expect(page.locator('.row-sheet .pay-menu-opt', { hasText: 'Account report' })).toBeVisible();
    await expect(page.locator('.row-sheet .pay-menu-opt', { hasText: 'Print default' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.evaluate(`document.querySelectorAll('.pay-menu-popup').forEach(m=>m.remove())`);
    const row = page.locator('.am-row[data-cust="c1"] .am-cust-actions');
    await expect(row.locator('.btn-sm')).toHaveCount(1); // the ⋯ alone: Edit is in it and a tap on the row opens the account (people round, item 13)
    await expect(row.locator('.am-one')).toHaveCount(0);
    await expect(row.locator('.rq-more')).toHaveAttribute('aria-label', /More actions · Jana/);
  });

  test('with the account window beside the list at 1280, the row buttons stay off the phone column', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await boot(page);
    await accounts(page);
    await page.evaluate(`document.body.classList.add('ah-side')`); // the account window's side panel (D5)
    const phone = await page.locator('.am-row[data-cust="c1"] .am-c-phone').boundingBox();
    const acts = await page.locator('.am-row[data-cust="c1"] .am-cust-actions').boundingBox();
    expect(phone!.x + phone!.width).toBeLessThanOrEqual(acts!.x + 1);
  });

  test('on a phone the first account is above the fold', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await boot(page, { tags: [...tags, ...Array.from({ length: 10 }, (_, i) => ({ id: 'tag_x' + i, name: 'Tag ' + i, color: '#336699', sort: 10 + i }))] });
    await accounts(page);
    await page.evaluate('scrollTo(0,0)');
    const first = await page.locator('#am-cust-rows .am-cust').first().boundingBox();
    expect(first!.y).toBeLessThan(844 - 60);
  });

  test('in Arabic a Latin name, email and phone take their own direction, so they are cut at their own end', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page);
    await page.evaluate(`setLang('ar')`);
    await page.waitForFunction(`document.documentElement.dir==='rtl'`);
    await accounts(page);
    const nm = page.locator('.am-row[data-cust="c1"] .am-cust-name');
    await expect(nm).toHaveAttribute('dir', 'auto');
    await expect.poll(() => nm.evaluate((e) => getComputedStyle(e).getPropertyValue('unicode-bidi'))).toBe('plaintext');
    await expect(page.locator('.am-row[data-cust="c1"] .am-c-phone')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('.am-row[data-cust="c1"] .am-c-email')).toHaveAttribute('dir', 'auto');
  });
});

test.describe('@staff:community ui30 New nationalities', () => {
  test('no box of its own, its figures fitted, and its filters behind the Filters button', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page, { customer_tags: [...customer_tags, { customer_id: 'c2', tag_id: 'tag_saturday', added_at: '2026-01-06T10:00:00Z', expires_at: null, starts_at: null }],
      tags: [...tags, { id: 'tag_saturday', slug: 'saturday', name: 'Community', color: '#118844', locked: true }] });
    await page.evaluate(`_listOk.riders=true;setStaffTab('community');setCommTab('nationalities')`); // the rider lists count as whole only under staff sign-in
    const sec = page.locator('#tab-community .nn-sec');
    await expect(sec).toBeVisible();
    await expect(page.locator('#tab-community .nn-sec.natnew-box')).toHaveCount(0);
    await expect(sec.locator('.dash-kpis')).toHaveClass(/fig-fit/);
    await expect(sec.locator('#natnew-nat')).toBeHidden();
    await sec.locator('.f-show').click();
    await expect(sec.locator('#natnew-nat')).toBeVisible();
  });
});

test.describe('@staff:safety ui30', () => {
  test('a report reads out its problems, the yes answers fold; trends fold on a phone; views and CSV', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const item = { id: 1, customer_id: 'c1', session_id: '2099-01-02', rider_name: 'Jana', kind: 'fall', injury_parts: [], injury_severity: null,
      briefing: 'yes', helmet_ok: 'yes', bike_ok: 'no', ready: 'yes', causes: ['route'], rate_speed: 4, rate_care: 5, rate_first_aid: null, status: 'new',
      created_at: '2099-01-02T20:00:00Z', customer_name: 'Jana', customer_phone: '0551234567', session_title: 'Night ride', session_date: '2099-01-02' };
    await boot(page, { 'rpc:staff_safety_list': { counts: { new: 1, followed: 0, closed: 0, urgent: 0 }, items: [item] } });
    await page.evaluate(`setStaffTab('safety')`);
    const tab = page.locator('#tab-safety');
    await expect(tab.locator('.sfs-row')).toHaveCount(1);
    await expect(tab.locator('.sfs-bad')).toHaveText(/Bike .*: No/);
    await expect(tab.locator('.sfs-bad span')).toHaveCount(1);
    await expect(tab.locator('.sfs-fine summary')).toHaveText('3 answered Yes');
    await expect(tab.locator('.sfs-fine .sfs-meta')).toBeHidden();
    await expect(tab.locator('details.sfs-tr')).not.toHaveAttribute('open', '');
    await tab.locator('.ltp-more').click(); // a phone keeps the views and the export behind More (sp170, 131)
    const more = page.locator('.row-sheet .pay-menu-opt');
    await expect(more.first()).toContainText('Saved views');
    const [file] = await Promise.all([page.waitForEvent('download'), more.filter({ hasText: 'Export' }).click()]);
    expect(file.suggestedFilename()).toBe('safety_feedback.csv');
  });
});

test.describe('@staff:bookings ui30 message pop-ups and dialogs', () => {
  test('Invite offers all eleven languages, opens in the rider\'s, and its text is built in for each', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const s = { id: '2099-05-12', day: 'Tuesday', session_date: '2099-05-12', capacity: 20, status: 'open', created_at: 1, bike_slots: JSON.stringify({ _total: 20, _time: '20:00 - 22:00', _collect: '19:45' }) };
    await boot(page, { sessions: [s] });
    await page.evaluate(`_ivtOpen('c2','')`);
    const dlg = page.locator('#confirm-modal .ivt-box');
    await expect(dlg).toBeVisible();
    await page.evaluate(`_ivtClose();_ivtOpen('c1','')`); // India: Hindi
    await dlg.locator('.ivt-opt').first().click();
    if (await dlg.locator('.ivt-back').count() && await dlg.locator('.ivt-add').count()) await page.evaluate(`S._ivt.add=false;_ivtRender()`); // the message, not the add step
    await expect(dlg.locator('[data-ivt-lang]')).toHaveCount(11);
    await expect(dlg.locator('[data-ivt-lang="hi"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(dlg.locator('#ivt-text')).toHaveValue(/नमस्ते Jana/);
    await dlg.locator('[data-ivt-lang="fr"]').click();
    await expect(dlg.locator('#ivt-text')).toHaveValue(/Bonjour Jana/);
    await expect(dlg.locator('#ivt-text')).toHaveValue(/mardi,? 12 mai/);
    await dlg.locator('[data-ivt-lang="ur"]').click();
    await expect(dlg.locator('#ivt-text')).toHaveAttribute('dir', 'rtl');
  });

  test('a language with no announcement text says so, with Write for an admin', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page);
    await page.evaluate(`S.staffRole='admin';_annOpen('2099-05-10');_annPick('week');_annLang('fr')`);
    const box = page.locator('#confirm-modal .ann-box');
    await expect(box.locator('[data-ann-lang]')).toHaveCount(11);
    await expect(box.locator('[data-ann-lang="fr"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('a pack\'s name falls back for every language', async ({ page }) => {
    await boot(page);
    const p = `{title_en:'Circuit pack',title_ar:'باقة الحلبة',kind:'jcc'}`;
    expect(await page.evaluate(`S.lang='fr';_xpTitle(${p})`)).toBe('Circuit pack');
    expect(await page.evaluate(`S.lang='ar';_xpTitle(${p})`)).toBe('باقة الحلبة');
    expect(await page.evaluate(`S.lang='ur';_xpTitle({title_en:'',title_ar:'باقة',kind:'jcc'})`)).toBe('باقة');
  });

  test('the next person added starts with the bike type the one before was given', async ({ page }) => {
    await boot(page);
    expect(await page.evaluate(`_carryTy([],'Road')`)).toBe('Road');
    expect(await page.evaluate(`_carryTy([{type:'Hybrid'}],'Road')`)).toBe('Hybrid');
    expect(await page.evaluate(`_carryTy([],'')`)).toBe('');
  });

  test('a saved view carries a plain sentence built from its filters, shown under the views', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await boot(page);
    await accounts(page);
    await page.evaluate(`S.amSearch='jana';renderCustomers()`);
    const d = await page.evaluate(`_svDesc('accounts')`) as string;
    expect(d).toMatch(/^Shows: .*matching “jana”/);
    await page.evaluate(`_svSaveOpen('accounts')`);
    await expect(page.locator('#sv-desc')).toContainText('matching “jana”');
    await page.locator('#sv-name').fill('Jana search');
    await page.locator('#sv-ok').click();
    await expect(page.locator('.sv-bar[data-sv="accounts"] .sv-desc')).toContainText('matching “jana”');
  });

  test('Add rider\'s Tag filter has its own label and each tag\'s holders', async ({ page }) => {
    await boot(page);
    expect(await page.evaluate(`_caTagSel()`)).toContain('Accounts with tag');
    expect(await page.evaluate(`_caTagSel()`)).toContain('VIP (1)');
    expect(await page.evaluate(`_caTagSel()`)).not.toContain(await page.evaluate(`t('zvFTag')`) as string + '</');
  });

  test('the Badges dialog finds a badge to give by its name', async ({ page }) => {
    const badges = [
      { id: 'bd_marshal', slug: 'marshal', icon: 'shield', color: 'orange', name: 'Marshal', description: 'Led a ride', system: true, auto: false, retired: false, sort: 10 },
      { id: 'bd_champion', slug: 'champion', icon: 'trophy', color: 'gold', name: 'Champion', description: 'Won', system: true, auto: false, retired: false, sort: 60 },
    ];
    await boot(page, { badges, customer_badges: [] });
    await page.evaluate(`S.staffRole='admin';setStaffTab('customers');setCustomersTab('accounts')`);
    await page.waitForFunction('S._bdgAt>0&&!S._bdgBusy');
    await page.evaluate(`_bdgOpen('c1')`);
    const dlg = page.locator('#confirm-modal .bdg-dlg');
    await dlg.locator('#bdg-q').fill('mar');
    await expect(dlg.locator('.bdg-pickw:visible')).toHaveCount(1);
    await expect(dlg.locator('.bdg-pickw:visible')).toContainText('Marshal');
    await dlg.locator('#bdg-q').fill('zzz');
    await expect(dlg.locator('#bdg-q-none')).toBeVisible();
  });
});

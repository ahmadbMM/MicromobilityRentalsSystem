import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// Staff lists (2026-12-26): the office lists export the rows they show, five more open with the shared toolbar, and a tab row
// follows the arrow keys. Invented people only.

const at = '2026-12-01T18:30:00Z';
const kase = (n: number, o: Record<string, unknown> = {}) => ({ id: n, created_at: at, entry_id: null, customer_id: `cu-${n}`, session_id: null, ride_kind: 'jcc', source: 'rating', score: 5,
  causes: ['size'], cause: null, rider_text: 'Too big', status: 'new', owner_id: null, owner_name: null, due_at: '2099-05-06T21:00:00Z', contact_way: 'whatsapp', escalated: false, remedy: null, remedy_code: null,
  promise: null, reply: null, unclear: false, rider_name: `Rider ${n}`, phone: '0500000123', lang_pref: 'en', bike_type: 'Road', bike_size: 'M', session_date: '2026-12-01', ...o });
const bike = { id: 3, ref: 'CB-0003', customer_id: null, name: 'Huda Saleh', phone: '+966551234567', notes: 'After five', lang: 'en', model: 'da54', code: 'x', design: { v: 1 },
  factory: [{ k: 'Frame colour', v: 'Gloss red', p: 0 }], shop: [{ k: 'Pedals', v: 'Classic', p: 350 }], factory_total: 1000, shop_total: 350, status: 'new', staff_note: null, created_at: at, updated_at: at, updated_by: 'website' };
const badge = { revoked_at: null, issued_at: at, scans: 0, last_scan_at: null, off: false, no_account: false, name_ar: 'سارة', colour: 'green', reprint_at: null, photo: null, own_phone: null,
  code: 'abcdefgh2345', kind: 'staff', badge_no: 1, title: 'Operations', holder: 'u1', name: 'Sara Desk', role: 'frontdesk', email: 'sara@example.test', phone: '+966500000001' };
const catalog = { catalog_categories: [{ id: 'c-road', parent_id: null, slug: 'road', name_en: 'Road', name_ar: 'طريق', blurb_en: '', blurb_ar: '', cover: null, sort: 1, published: true, updated_at: at }],
  catalog_spec_fields: [], catalog_colors: [], catalog_photos: [],
  catalog_models: [{ id: 'm-1', category_id: 'c-road', subtype_id: null, slug: 'aero', brand: 'Battle', name: 'Aero 3', model_year: 2026, ride_type: 'Road', tagline_en: '', tagline_ar: '', description_en: '', description_ar: '', specs: {}, spec_sheet: null, sort: 0, published: true, updated_at: at }] };

async function open(page: Page, path: string, lang = '') {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], customers: [], site_content: [], ...catalog, 'rpc:staff_care_cases': [kase(1), kase(2, { status: 'contacted' })], 'rpc:staff_owner_choices': [],
    'rpc:staff_custom_bike_list': [bike], 'rpc:staff_id_badge_list': [badge], 'rpc:staff_operator_list': [], 'rpc:staff_team_list': [] });
  await unlockStaff(page);
  if (lang) await page.addInitScript((l) => localStorage.setItem('cq_lang', l), lang);
  await page.goto(path);
  await waitForSb(page);
}
async function csv(page: Page, tab: string) {
  const dl = page.waitForEvent('download');
  await page.locator(tab).locator('.lt-csv, [aria-label="Export CSV"]').or(page.locator(tab).getByRole('button', { name: 'Export CSV' })).first().click();
  const d = await dl;
  return { name: d.suggestedFilename(), body: String(await (await d.createReadStream()).toArray().then((c) => Buffer.concat(c))) };
}

for (const [path, tab, row, name, text] of [
  ['/care', '#tab-care', '.cr-row', 'care_cases.csv', 'Rider 1'],
  ['/custom-bikes', '#tab-custombikes', '.cbk-row', 'custom_bikes.csv', 'CB-0003'],
  ['/team/id-badges', '#tab-team', '.ibg-row', 'id_badges.csv', 'Sara Desk'],
  ['/website/bikes', '#tab-catalog', '.cat-pills', 'catalogue.csv', 'Aero 3'],
] as const) test(`@staff:lists ${name}: Export takes the rows the list shows, and needs the export right`, async ({ page }) => {
  await open(page, path);
  await expect(page.locator(tab).locator(row).first()).toBeVisible();
  const f = await csv(page, tab);
  expect(f.name).toContain(name.replace('.csv', ''));
  expect(f.body).toContain(text);
  await page.evaluate(`isAdmin=()=>false;S._myCaps={can_export:false};({care:()=>renderCare(),custombikes:()=>renderCustomBikes(),team:()=>renderTeam(),catalog:()=>renderCatalog()})[S.staffTab]()`);
  await expect(page.locator(tab).getByRole('button', { name: 'Export CSV' })).toHaveCount(0);
});

for (const lang of ['', 'ar']) test(`@staff:lists the Care tabs follow the arrow keys${lang ? ', mirrored in Arabic' : ''}`, async ({ page }) => {
  await open(page, '/care', lang);
  const tabs = page.locator('#tab-care [role="tab"]');
  await expect(tabs.first()).toBeVisible();
  const n = await tabs.count();
  expect(n).toBeGreaterThan(1);
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(1)).toHaveAttribute('tabindex', '-1');
  await tabs.nth(0).focus();
  await page.keyboard.press(lang ? 'ArrowLeft' : 'ArrowRight');
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(tabs.nth(n - 1)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(tabs.nth(0)).toBeFocused();
  await expect(page.locator('#cr-panel')).toHaveAttribute('aria-labelledby', (await tabs.nth(0).getAttribute('id'))!);
});

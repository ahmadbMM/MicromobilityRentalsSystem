import { test, expect, type Page } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The website editor (the owner's picks 109 and 111, 2026-12-30): Preview shows the words that are not published yet, on a
// computer's screen and a phone's; they go live on Publish alone; and an item whose last day has passed is grey.
const SCHEMA = { version: 1, pages: [{ page: 'site', label: { en: 'Whole site', ar: 'الموقع' }, sections: [{ id: 'announce', label: { en: 'Bar', ar: 'الشريط' }, fields: [
  { id: 'title', type: 'text', max: 60, label: { en: 'Title', ar: 'العنوان' }, def: { en: 'Old words', ar: 'نص' } },
  { id: 'messages', type: 'list', maxItems: 6, over: ['until'], label: { en: 'Messages', ar: 'الرسائل' }, def: [], item: [
    { id: 'text', type: 'text', max: 60, label: { en: 'Text', ar: 'النص' }, def: { en: '', ar: '' } },
    { id: 'until', type: 'date', optional: true, label: { en: 'Show until', ar: 'حتى' }, def: '' }] },
] }] }] };
const ROWS = [{ key: 'site.announce.messages', value: [{ text: { en: 'Gone', ar: '' }, until: '2020-01-01' }, { text: { en: 'On', ar: '' }, until: '2099-01-01' }, { text: { en: 'Always', ar: '' } }], updated_at: '2026-12-01T00:00:00Z' }];

async function open(page: Page, more = {}) {
  await stubSupabase(page, { sessions: [], queue_entries: [], bikes: [], site_content: ROWS, site_content_history: [], ...more });
  await page.route('https://micromobility.sa/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(SCHEMA) }));
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.evaluate(`setStaffTab('website')`);
  await expect(page.locator('[data-web-save="site.announce"]')).toHaveText('Publish');
  await page.evaluate(`window.__put=[];{const f=sb.rpc.bind(sb);sb.rpc=(n,a)=>{if(n!=='site_draft_put')return f(n,a);window.__put.push(a);return Promise.resolve(window.__no?{data:null,error:{code:'PGRST202',message:'Could not find the function public.site_draft_put'}}:{data:{ok:true},error:null});};}
    window.__to=[];window.open=(u)=>{window.__to.push(u);return{location:{replace:x=>window.__to.push(x)},close(){}};};sb.auth.getSession=async()=>({data:{session:{access_token:'aaa.bbb.ccc'}}});`);
}
test('an item past its last day is grey and says so, the others are not', async ({ page }) => {
  await open(page);
  await expect(page.locator('.web-ed-item')).toHaveCount(3);
  await expect(page.locator('.web-ed-over')).toHaveCount(1);
  await expect(page.locator('.web-ed-item').first()).toHaveClass(/web-ed-over/);
  await expect(page.locator('.web-ed-over .web-ed-item-head strong')).toContainText('Ended');
  await expect(page.locator('.web-ed-item input[type="date"]').nth(1)).toHaveValue('2099-01-01');
});
test('Preview carries the words typed and publishes nothing', async ({ page }) => {
  await open(page);
  const live: string[] = [];
  page.on('request', r => { if (/site_content/.test(r.url()) && !['GET', 'OPTIONS', 'HEAD'].includes(r.method())) live.push(r.method()); });
  await page.locator('#we-site-announce-title').fill('New words');
  await page.getByRole('button', { name: 'Preview website' }).click();
  await expect.poll(() => page.evaluate('window.__to')).toEqual(['', 'https://micromobility.sa/en/preview#t=aaa.bbb.ccc&draft=1']);
  expect(await page.evaluate('window.__put')).toEqual([{ p: { 'site.announce.title': { en: 'New words', ar: 'نص' } } }]);
  await page.evaluate(`_webPhonePreview('')`);
  await expect(page.locator('.web-phone-screen')).toHaveAttribute('src', /&draft=1$/);
  expect(live).toEqual([]);
});
test('a database without the function previews the live words', async ({ page }) => {
  await open(page);
  await page.evaluate('window.__no=true');
  await page.locator('#we-site-announce-title').fill('New words');
  await page.getByRole('button', { name: 'Preview website' }).click();
  await expect.poll(() => page.evaluate('window.__to.at(-1)')).toBe('https://micromobility.sa/en/preview#t=aaa.bbb.ccc');
});

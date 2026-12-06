import { test, expect, type Page, type Request } from '@playwright/test';
import { stubSupabase, unlockStaff, waitForSb } from './helpers/supabase';

// The user, 2026-12-06: "add me a page that has all similarities in fields and allow me to name them in one name, for
// example if someones profession is student and another one is college or stdent show it to me and allow me to unify
// answers as much as possible and show me answers that may look wrong to correct them or for me to ask them to correct
// them". People > Tidy answers (/people/tidy-answers), migration 20261206200000.
const cust = (id: string, name: string, profession: string, workplace = '') =>
  ({ id, name, email: `${id}@example.test`, gender: 'male', created_at: '2026-08-20T10:00:00Z', profession, workplace });
const people = [
  cust('p1', 'Ali Hassan', 'Student', 'King Abdulaziz University'),
  cust('p2', 'Badr Omar', 'student', 'KAU'),
  cust('p3', 'Carl Smith', 'Students', 'Student'),
  cust('p4', 'Dana Lee', 'Studen'),
  cust('p5', 'Eli Park', 'College'),
  cust('p6', 'Fahd Saleh', 'طالبة'),
  cust('p7', 'Ghada Ali', 'Engineer', 'Aramco'),
  cust('p8', 'Hadi Noor', 'Eng'),
  cust('p9', 'Iman Rashid', 'Engineering'),
  cust('p10', 'Jana Fares', 'None'),
  cust('p11', 'Kamal Yusuf', 'Abcd'),
  cust('p12', 'Lina Murad', 'Mr'),
  cust('p13', 'Majed Amin', 'Saudia Airlines'),
  cust('p14', 'Nasser Zaid', 'Nasser'),
  cust('p15', 'Omar Bakr', 'Doctor', 'Doctor'),
];

async function open(page: Page, extra: Record<string, unknown> = {}) {
  const fx = { sessions: [], queue_entries: [], bikes: [], customers: people, tags: [], customer_tags: [], ...extra };
  await stubSupabase(page, fx);
  await unlockStaff(page);
  await page.goto('/');
  await waitForSb(page);
  await page.waitForFunction(`getCustomers().length===${(fx.customers as unknown[]).length}`);
  await page.evaluate(`_listOk.riders=true;setStaffTab('community');setCommTab('tidy')`);
  await expect(page.locator('#tab-community .ans-page, #tab-community .dc-page')).toBeVisible();
}
const rpcBodies = (page: Page, name: string) => {
  const out: Record<string, unknown>[] = [];
  page.on('request', (r: Request) => { if (r.url().includes(`/rpc/${name}`)) out.push(JSON.parse(r.postData() || '{}')); });
  return out;
};
const card = (page: Page, text: string) => page.locator('#tab-community .dc-card', { hasText: text });
// a May look wrong row by its answer, exactly
const wrongRow = (page: Page, v: string) => page.locator('#tab-community .dc-wrong').filter({ has: page.locator('.dc-w-head strong', { hasText: new RegExp(`^${v}$`) }) });

test.describe('@staff:people Tidy answers', () => {
  test('its own address under People > Accounts, with profession and company or school', async ({ page }) => {
    await open(page);
    await expect(page).toHaveURL(/\/people\/tidy-answers$/);
    await expect(page.locator('#tab-community .ppl-sub .filter-pill', { hasText: 'Tidy answers' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#tab-community .dc-fields .filter-pill')).toHaveText(['Profession', /Company/]);
  });

  test('similar answers are grouped: student, Students, Studen, College and طالبة; Engineer, Eng and Engineering', async ({ page }) => {
    await open(page);
    const st = card(page, 'Studen');
    expect((await st.locator('.dc-var bdi').allInnerTexts()).sort()).toEqual(['College', 'Student', 'Studen', 'Students', 'student', 'طالبة'].sort());
    await expect(st.locator('input[type=text]')).toHaveValue('Student');
    const en = card(page, 'Engineering');
    expect((await en.locator('.dc-var bdi').allInnerTexts()).sort()).toEqual(['Eng', 'Engineer', 'Engineering']);
    await expect(en.locator('input[type=text]')).toHaveValue('Engineer');
    // no-answers and junk are never a group
    await expect(page.locator('#tab-community .dc-card', { hasText: 'None' })).toHaveCount(0);
  });

  test('Use this name: the ticked answers take one name, remembered for new answers', async ({ page }) => {
    const calls = rpcBodies(page, 'staff_answer_name');
    await open(page, { 'rpc:staff_answer_name': 5 });
    const st = card(page, 'Studen');
    await st.locator('.dc-var', { hasText: 'طالبة' }).locator('input').uncheck();
    await expect(st.locator('.dc-var', { hasText: 'طالبة' })).toHaveClass(/off/);
    await st.getByRole('button', { name: 'Use this name' }).click();
    const dlg = page.locator('#confirm-modal');
    await expect(dlg.locator('#dlgt-confirm')).toHaveText('Name these answers');
    await expect(dlg.locator('#dc-dlg-to')).toHaveValue('Student');
    await expect(dlg.locator('.dc-rem input')).toBeChecked();
    await dlg.locator('#dc-dlg-to').fill('university student');
    await dlg.getByRole('button', { name: 'Save name' }).click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ p_field: 'profession', p_to: 'University Student', p_remember: true });
    expect((calls[0].p_from as string[]).sort()).toEqual(['College', 'Student', 'Studen', 'Students', 'student'].sort());
    await expect(page.locator('#toast-container, .toast').last()).toContainText('5 accounts now say University Student');
    expect(await page.evaluate(`S.customers.filter(c=>c.profession==='University Student').length`)).toBe(5);
    expect(await page.evaluate(`S.customers.find(c=>c.id==='p6').profession`)).toBe('طالبة');
  });

  test('May look wrong: no-answers, junk, a title, a place as a job and the rider\'s own name; Ask to correct ticks the field', async ({ page }) => {
    await open(page);
    await page.locator('#tab-community .dc-views .filter-pill', { hasText: 'May look wrong' }).click();
    await expect(wrongRow(page, 'None').locator('.dc-why')).toHaveText('Says they have none');
    await expect(wrongRow(page, 'Abcd').locator('.dc-why')).toHaveText('Not a real answer');
    await expect(wrongRow(page, 'Mr').locator('.dc-why')).toHaveText('A title, not a job');
    await expect(wrongRow(page, 'Saudia Airlines').locator('.dc-why')).toHaveText('A place, not a job');
    await expect(wrongRow(page, 'Nasser').locator('.dc-why')).toHaveText('Their own name');
    await expect(wrongRow(page, 'Engineer')).toHaveCount(0);
    await wrongRow(page, 'Abcd').getByRole('button', { name: 'Ask to correct' }).click();
    await expect(page.locator('#confirm-modal .fl-row[data-flag="profession"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('Correct names one wrong answer without remembering it; Looks right takes it off for the team', async ({ page }) => {
    const calls = rpcBodies(page, 'staff_answer_name');
    await open(page, { 'rpc:staff_answer_name': 1, staff_options: [] });
    await page.locator('#tab-community .dc-views .filter-pill', { hasText: 'May look wrong' }).click();
    await wrongRow(page, 'Abcd').getByRole('button', { name: 'Correct', exact: true }).click();
    const dlg = page.locator('#confirm-modal');
    await expect(dlg.locator('.dc-rem input')).not.toBeChecked();
    await dlg.locator('#dc-dlg-to').fill('pilot');
    await dlg.getByRole('button', { name: 'Save name' }).click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ p_field: 'profession', p_from: ['Abcd'], p_to: 'Pilot', p_remember: false });
    await expect(wrongRow(page, 'Abcd')).toHaveCount(0);
    await wrongRow(page, 'Mr').getByRole('button', { name: 'Looks right' }).click();
    await expect(wrongRow(page, 'Mr')).toHaveCount(0);
    expect(await page.evaluate(`S.staffOptions.answers_tidy_ok`)).toEqual(['w|profession|Mr']);
  });

  test('company or school: a job given as the company, and the same answer as the profession', async ({ page }) => {
    await open(page);
    await page.locator('#tab-community .dc-fields .filter-pill', { hasText: 'Company' }).click();
    await page.locator('#tab-community .dc-views .filter-pill', { hasText: 'May look wrong' }).click();
    await expect(wrongRow(page, 'Student').locator('.dc-why')).toHaveText(['A job, not a company or school', 'Same as their profession']); // Carl: Students / Student
    await expect(wrongRow(page, 'Doctor').locator('.dc-why')).toHaveText(['A job, not a company or school', 'Same as their profession']);
    await expect(wrongRow(page, 'Aramco')).toHaveCount(0);
  });

  test('All answers: pick any answers by hand and give them one name', async ({ page }) => {
    const calls = rpcBodies(page, 'staff_answer_name');
    await open(page, { 'rpc:staff_answer_name': 2 });
    await page.locator('#tab-community .dc-fields .filter-pill', { hasText: 'Company' }).click();
    await page.locator('#tab-community .dc-views .filter-pill', { hasText: 'All answers' }).click();
    await page.locator('#dc-q').fill('k');
    await expect(page.locator('#tab-community .dc-li')).toHaveCount(2); // King Abdulaziz University, KAU
    const go = page.locator('#dc-pick-go');
    await expect(go).toBeDisabled();
    for (const v of ['King Abdulaziz University', 'KAU']) await page.locator('#tab-community .dc-li', { hasText: v }).locator('input').check();
    await expect(go).toHaveText('Name the picked (2)');
    await go.click();
    await page.locator('#confirm-modal').getByRole('button', { name: 'Save name' }).click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ p_field: 'workplace', p_to: 'King Abdulaziz University', p_remember: true });
  });

  test('Saved names: grouped by name, Forget takes one off', async ({ page }) => {
    const calls = rpcBodies(page, 'staff_answer_forget');
    await open(page, {
      answer_names: [
        { field: 'profession', akey: 'student', variant: 'student', name: 'Student', by_name: 'Desk', at: '2026-12-06T10:00:00Z' },
        { field: 'profession', akey: 'studen', variant: 'Studen', name: 'Student', by_name: 'Desk', at: '2026-12-06T10:00:00Z' },
        { field: 'workplace', akey: 'kau', variant: 'KAU', name: 'King Abdulaziz University', by_name: 'Desk', at: '2026-12-06T10:00:00Z' },
      ],
      'rpc:staff_answer_forget': 1,
    });
    await page.locator('#tab-community .dc-views .filter-pill', { hasText: 'Saved names' }).click();
    const c = card(page, 'Student');
    await expect(c.locator('strong')).toHaveText('Student');
    await expect(c.locator('.dc-var bdi')).toHaveText(['student', 'Studen']);
    await c.getByRole('button', { name: 'Forget: Studen', exact: true }).click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toEqual({ p_field: 'profession', p_keys: ['studen'] });
    await expect(card(page, 'Student').locator('.dc-var bdi')).toHaveText(['student']);
  });

  test('capitals as the database writes them', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(`[_dcCap('  medical   student of kau '),_dcCap('IT engineer'),_dcCap('3rd year'),_dcCap('(eng) at aramco'),_dcCap('طالب')]`))
      .toEqual(['Medical Student of Kau', 'IT Engineer', '3rd Year', '(Eng) at Aramco', 'طالب']);
  });

  // Round two (the user, 2026-12-06: "refresh and look for other similarities and go beyond")
  const orgs = [
    cust('w1', 'Ahmad One', 'Engineer', 'KAU'), cust('w2', 'Basim Two', 'Engineer', 'King Abdulaziz University'),
    cust('w3', 'Celia Three', 'طالبة طب', 'جامعة الملك عبدالعزيز'), cust('w4', 'Dalia Four', 'Medical Student', 'MOH'),
    cust('w5', 'Ezra Five', 'Physician', 'Ministry of Health'), cust('w6', 'Faris Six', 'Doctor', 'وزارة الصحة'),
    cust('w7', 'Ghalia Seven', 'Nurse', 'IMC'), cust('w8', 'Hamza Eight', 'Nursing', 'Imc College'),
    cust('w9', 'Ibrahim Nine', 'Sales', 'Bupa'), cust('w10', 'Jamal Ten', 'Sales', 'Bupa Arabia'),
    cust('w11', 'Karim Eleven', 'Sales', 'Turner & Townsend'), cust('w12', 'Laith Twelve', 'Sales', 'Turner and Townsend Co.'),
    cust('w13', 'Mona Thirteen', 'Sales', 'King Fahd'), cust('w14', 'Nadia Fourteen', 'Sales', 'King Fahad Hospital'),
    cust('w15', 'Osama Fifteen', 'Sales', 'Dar'), cust('w16', 'Rami Sixteen', 'Sales', 'Dar Alhekma'),
    cust('w17', 'Sami Seventeen', 'Sales', 'Nwc'),
  ];

  test('round two, company or school: abbreviations, Arabic names, a carried abbreviation, shorter forms and legal forms', async ({ page }) => {
    await open(page, { customers: orgs });
    await page.locator('#tab-community .dc-fields .filter-pill', { hasText: 'Company' }).click();
    const set = async (t: string) => (await card(page, t).locator('.dc-var bdi').allInnerTexts()).sort();
    expect(await set('King Abdulaziz University')).toEqual(['KAU', 'King Abdulaziz University', 'جامعة الملك عبدالعزيز'].sort());
    await expect(card(page, 'King Abdulaziz University').locator('input[type=text]')).toHaveValue('King Abdulaziz University');
    expect(await set('Ministry of Health')).toEqual(['MOH', 'Ministry of Health', 'وزارة الصحة'].sort());
    expect(await set('Imc College')).toEqual(['IMC', 'Imc College']);
    expect(await set('Bupa Arabia')).toEqual(['Bupa', 'Bupa Arabia']);
    expect(await set('Townsend')).toEqual(['Turner & Townsend', 'Turner and Townsend Co.']);
    // one generic word never takes in what starts with it
    await expect(page.locator('#tab-community .dc-card', { hasText: 'King Fahd' })).toHaveCount(0);
    await expect(page.locator('#tab-community .dc-card', { hasText: 'Dar Alhekma' })).toHaveCount(0);
  });

  test('round two, profession: word order, physician, nursing and Arabic job words', async ({ page }) => {
    await open(page, { customers: orgs });
    const set = async (t: string) => (await card(page, t).locator('.dc-var bdi').allInnerTexts()).sort();
    expect(await set('Medical Student')).toEqual(['Medical Student', 'طالبة طب'].sort());
    expect(await set('Physician')).toEqual(['Doctor', 'Physician']);
    expect(await set('Nursing')).toEqual(['Nurse', 'Nursing']);
  });

  test('round two: an abbreviation written small is made capitals in one tap; reasons filter; Ask all shown', async ({ page }) => {
    const calls = rpcBodies(page, 'staff_answer_name');
    await open(page, { customers: [...people, ...orgs], 'rpc:staff_answer_name': 1 });
    await page.locator('#tab-community .dc-fields .filter-pill', { hasText: 'Company' }).click();
    await page.locator('#tab-community .dc-views .filter-pill', { hasText: 'May look wrong' }).click();
    await page.locator('#tab-community .dc-whys .filter-pill', { hasText: 'Maybe an abbreviation' }).click();
    await expect(page.locator('#tab-community .dc-wrong')).toHaveCount(1);
    await expect(wrongRow(page, 'Nwc').locator('.dc-why')).toHaveText('Maybe an abbreviation');
    await page.locator('#tab-community .dc-whys .filter-pill', { hasText: 'Every reason' }).click();
    await expect(page.locator('#tab-community .dc-wrong')).not.toHaveCount(1);
    await page.getByRole('button', { name: /^Ask all \d+ to correct$/ }).click();
    await expect(page.locator('#confirm-modal .fl-row[data-flag="workplace"]')).toHaveAttribute('aria-pressed', 'true');
    await page.evaluate(`_flagClose()`);
    await page.locator('#tab-community .dc-whys .filter-pill', { hasText: 'Maybe an abbreviation' }).click();
    await wrongRow(page, 'Nwc').getByRole('button', { name: 'Make it NWC' }).click();
    await expect.poll(() => calls.length).toBe(1);
    expect(calls[0]).toMatchObject({ p_field: 'workplace', p_from: ['Nwc'], p_to: 'NWC', p_remember: true });
  });

  test('riders are offered the agreed names as they type (answer_suggestions, a datalist, kept a day)', async ({ page }) => {
    const calls = rpcBodies(page, 'answer_suggestions');
    await open(page, { 'rpc:answer_suggestions': ['Student', 'Engineer', 'Doctor'] });
    await page.evaluate(`localStorage.removeItem('cq_ans_profession')`);
    expect(await page.evaluate(`_ansList('profession')`)).toBe(' list="ans-dl-profession"');
    await expect(page.locator('#ans-dl-profession option')).toHaveCount(3);
    expect(await page.locator('#ans-dl-profession option').evaluateAll(o => o.map(x => (x as HTMLOptionElement).value))).toEqual(['Student', 'Engineer', 'Doctor']);
    expect(calls).toEqual([{ p_field: 'profession' }]);
    const kept = await page.evaluate(`JSON.parse(localStorage.getItem('cq_ans_profession')).l`);
    expect(kept).toEqual(['Student', 'Engineer', 'Doctor']);
  });
});

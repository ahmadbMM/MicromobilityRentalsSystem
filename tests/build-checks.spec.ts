import { test, expect } from '@playwright/test';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { appSrc } from './helpers/app-src';

// Node-side checks of the source and the built files: no browser, no server. They run the same
// functions the build runs (scripts/split-staff.mjs), so a regression is caught even when nobody ran
// `npm run build:html` - CI's stale-build check covers the generated files, this covers the rules.
// The module is an ES module outside the TypeScript program (tsconfig includes tests/ only), imported
// the way tests/pages-functions.spec.ts imports the wallet signer.

const ROOT = resolve(__dirname, '..');
const read = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');
// The staff half's section files (staff-parts/, 2026-10-01), each with its own text.
const partFiles = () => readdirSync(resolve(ROOT, 'staff-parts')).filter((f) => f.endsWith('.js')).map((f) => `staff-parts/${f}`);
const staffAllText = () => [read('staff.js'), ...partFiles().map(read)].join('\n');

type Offender = { name: string; line: number; how: string; why: string; text: string };
type WriteSite = { table: string; op: string; line: number; text: string; via?: string };
type Checks = {
  STAFF_ENTRY: string[];
  SIZE_BUDGET_DEFAULT_KB: { customer: number; staff: number; core: number; rider: number };
  FIRE_AND_FORGET: string;
  resolveIncludes(text: string, root?: URL): Promise<string>;
  appSource(root?: URL): string;
  ownLines(report: string, root?: URL): string;
  globalFunctionNames(html: string): Set<string>;
  checkHandlerNames(raw: string, resolved?: string): { offenders: Offender[]; checked: number; dynamic: number; declared: number };
  formatHandlerOffenders(r: { offenders: Offender[] }): string;
  checkBareWrites(raw: string, o?: { script?: boolean }): { total: number; checked: number; log: number; marker: number; returned: WriteSite[]; self: WriteSite[]; bare: WriteSite[] };
  formatBareWrites(r: ReturnType<Checks['checkBareWrites']>, limit?: number, file?: string): string;
  gzipBytes(text: string | Buffer): number;
  checkSizeBudget(
    bytes: { customer: number; staff: number; core?: number; rider?: number },
    env?: Record<string, string | undefined>,
  ): { rows: { half: string; bytes: number; kb: number; limitKb: number; over: boolean }[]; over: unknown[]; text: string };
  checkCustomerColors(css: string, allow?: string[]): { found: boolean; offenders: { prop: string; value: string; line: number }[]; after: { prop: string; value: string; line: number; key: string }[]; stale: string[] };
  checkNoEmoji(text: string): { line: number; ch: string; text: string }[];
  includedFiles(text: string): string[];
  checkPhoneRulesVersion(src: string, rulesJson: string): string | null;
  staffOnlyLangKeys(keys: string[], customerText: string, staffText: string): Set<string>;
  customerCss(css: string, customerText: string, staffText: string): { css: string; kept: number; dropped: number; droppedBytes: number };
  cssTokens(css: string): { kind: string; text: string }[];
  gateHover(css: string): { css: string; gated: number };
  checkFieldNames(raw: string, scope?: Set<string> | { except: Set<string> } | null): { half: string; total: number; named: number; unnamed: { line: number; tag: string; fn: string; text: string }[] };
  formatFieldNames(r: ReturnType<Checks['checkFieldNames']>, limit?: number): string;
};
const load = () => import('../scripts/split-staff.mjs' as string) as Promise<Checks>;

/** A page shaped like the app's: the main script follows the supabase-js tag and closes on its own line. */
const page = (script: string, markup = '') =>
  `<!doctype html><html><body>${markup}\n<script defer src="/vendor/supabase-js-0.js"></script>\n<script>\n${script}\n</script>\n</body></html>`;

test.describe('@build build checks', () => {
  test('no top-level function is declared twice: the later one would silently stand in for the first', () => {
    const seen = new Set<string>(), twice: string[] = [];
    for (const m of appSrc().matchAll(/^(?:async )?function ([A-Za-z_$][\w$]*)/gm)) {
      if (seen.has(m[1])) twice.push(m[1]);
      seen.add(m[1]);
    }
    expect(seen.size).toBeGreaterThan(5000);
    expect(twice).toEqual([]);
  });
  test('the field-name check tells a named field from an unnamed one, and lists the unnamed', async () => {
    const { checkFieldNames, formatFieldNames } = await load();
    const script = [
      'function staffForm(){return`',
      '<label for="a">A</label><input id="a">',          // label for
      '<label>B <input type="text"></label>',             // wrapped
      '<input aria-label="${esc(t(\'c\'))}" type="number">', // aria-label, with a > inside ${}
      '<select aria-labelledby="x"></select>',
      '<input type="hidden" name="h"><button type="button">ok</button><input type="submit">',
      '<label>D</label><input id="d" placeholder="D">',   // a label that names nothing, a placeholder: unnamed
      '<textarea data-on-input="${_on(\'f\',x=>x>1)}"></textarea>', // unnamed
      '`;}',
      'function customerForm(){return`<input id="z">`;}',
    ].join('\n');
    const r = checkFieldNames(page(script), new Set(['staffForm']));
    expect(r.total).toBe(6);
    expect(r.unnamed.map((x) => x.tag)).toEqual(['input', 'textarea']);
    expect(r.unnamed.every((x) => x.fn === 'staffForm')).toBe(true);
    expect(formatFieldNames(r)).toContain('WARNING - 2 of 6 staff form field(s)');
    expect(checkFieldNames(page(script), null).unnamed.length, 'without a filter the customer field counts too').toBe(3);
  });

  test('the customer half is read too: its functions and the page markup, not the staff functions, not a comment', async () => {
    const { checkFieldNames, formatFieldNames } = await load();
    const script = [
      'function staffForm(){return`<input id="s">`;}',
      '// a comment that names an <input> is not a field',
      'function customerForm(){return`<label for="c1">C</label><input id="c1"><select id="c2"></select>`;}',
      'function waiverStep(){return`<label class="wg"><input type="checkbox" class="wg-cb"> I agree</label>`;}', // a wrapping label names it
    ].join('\n');
    const markup = '<input id="m" aria-label="Search"><textarea id="m2"></textarea>';
    const staff = new Set(['staffForm']);
    const c = checkFieldNames(page(script, markup), { except: staff });
    expect(c.half).toBe('customer');
    expect(c.total).toBe(5); // c1, c2, the waiver box, and the markup's two
    expect(c.unnamed.map((x) => [x.tag, x.fn])).toEqual([['textarea', ''], ['select', 'customerForm']]);
    expect(formatFieldNames(c)).toContain('WARNING - 2 of 5 customer form field(s)');
    expect(formatFieldNames(c)).toContain('<textarea> in (markup)');
    const s = checkFieldNames(page(script, markup), staff);
    expect([s.half, s.total, s.unnamed.length]).toEqual(['staff', 1, 1]);
    expect(formatFieldNames(s)).toContain('WARNING - 1 of 1 staff form field(s)');
    const ok = checkFieldNames(page('function customerForm(){return`<input aria-label="x">`;}'), { except: staff });
    expect(formatFieldNames(ok)).toBe('build: every customer form field has an accessible name (1 checked)');
  });

  test('every form field in app.src.html has an accessible name, on both halves', async () => {
    const { checkFieldNames, formatFieldNames } = await load();
    const raw = appSrc();
    const staff = new Set([...staffAllText().matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]));
    const s = checkFieldNames(raw, staff), c = checkFieldNames(raw, { except: staff });
    expect(s.total, 'the staff half was read').toBeGreaterThan(300);
    expect(c.total, 'the customer half was read').toBeGreaterThan(50);
    expect(s.unnamed, formatFieldNames(s)).toEqual([]);
    expect(c.unnamed, formatFieldNames(c)).toEqual([]);
  });

  test('every staff popup in app.src.html has a name (aria-label or aria-labelledby)', async () => {
    const raw = appSrc();
    const unnamed = [...raw.matchAll(/<[a-z]+\b[^<>]*role="dialog"[^<>]*>/g)].map((m) => m[0]).filter((tag) => !/aria-label(?:ledby)?=/.test(tag));
    expect(unnamed).toEqual([]);
    // and each aria-labelledby points at an id that is written somewhere
    for (const m of raw.matchAll(/role="dialog"[^<>]*aria-labelledby="([\w-]+)"/g)) expect(raw.includes(`id="${m[1]}"`), m[1]).toBe(true);
  });

  test('every handler in app.src.html names a top-level function', async () => {
    const { checkHandlerNames, formatHandlerOffenders } = await load();
    const r = checkHandlerNames(appSrc());
    expect(r.checked, 'the check read the handlers').toBeGreaterThan(500);
    expect(r.declared, 'the check read the declarations').toBeGreaterThan(500);
    expect(r.offenders, formatHandlerOffenders(r)).toEqual([]);
  });

  test('the handler check catches a misspelt name in every place a name is written', async () => {
    const { checkHandlerNames } = await load();
    const script = [
      "const _ON_TYPES=['click','input','change'];",
      'function esc(s){return s}',
      'function _on(...spec){return esc(JSON.stringify(spec));}',
      'function good(){} function alsoGood(){} function _on_backdropOnly(){} function closeIt(){}',
      'function render(cond){return `<b data-on-click="${_on(\'good\',1)}" data-on-input="${_on(cond?\'alsoGood\':\'nope1\')}"></b>'
        + '<i data-on-click="${_on([\'good\'],[\'nope2\',2])}"></i>'
        + '<u data-on-click="${_on(\'_on_backdropOnly\',_EV,_EL,\'nope3\')}" data-on-change="${_on(\'_on_backdropOnly\',_EV,_EL,\'closeIt\')}"></u>'
        + '<s data-on-click="${_on(dynamicName, 1)}"></s>`;}',
      "function concat(){return '<a data-on-click=\"'+_on('good')+'\"></a>';}",
      "// _on('inAComment') and data-on-click='[\"inAComment\"]' are not handlers",
    ].join('\n');
    const markup = '<button data-on-click=\'["good"]\'></button><button data-on-click=\'["nope4"]\'></button>'
      + '<button data-on-focus=\'["good"]\'></button><button data-on-click=\'not json\'></button>'
      + '<button data-on-click=\'[["good"],["nope5",true]]\'></button><!-- <button data-on-click=\'["inAComment"]\'></button> -->';
    const r = checkHandlerNames(page(script, markup));
    expect(r.offenders.map((o) => o.name).sort()).toEqual(['focus', 'nope1', 'nope2', 'nope3', 'nope4', 'nope5', 'not json'].sort());
    expect(r.offenders.find((o) => o.name === 'focus')?.why).toContain('_ON_TYPES');
    expect(r.offenders.find((o) => o.name === 'not json')?.why).toContain('JSON');
    expect(r.offenders.find((o) => o.name === 'nope3')?.how).toContain('_on_backdropOnly');
    expect(r.dynamic, 'a variable as the name is left alone').toBe(1);
    for (const o of r.offenders) expect(o.line, o.name).toBeGreaterThan(0);
  });

  test('every STAFF_ENTRY name is a plain top-level function declaration', async () => {
    const { STAFF_ENTRY, globalFunctionNames } = await load();
    const declared = globalFunctionNames(appSrc());
    expect(STAFF_ENTRY.filter((n) => !declared.has(n))).toEqual([]);
  });

  test('the write check tells a checked write from a bare one', async () => {
    const { checkBareWrites, formatBareWrites, FIRE_AND_FORGET } = await load();
    const script = [
      "async function a(){ await _wr(sb.from('t1').update({x:1}).eq('id',1),'ctx'); }",
      "async function b(){ const res=await sb.from('t2').insert({}); if(_writeErr(res,'ctx'))return; }",
      "async function c(){ try{await sb.from('t3').delete().eq('id',1);}catch(e){} }",
      `async function d(){ await sb.from('t4').update({}).eq('id',1); } ${FIRE_AND_FORGET}: a best-effort touch`,
      "function e(){ sb.from('staff_actions').insert({}).then(()=>{}); }",
      "async function f(){ const{error}=await sb.from('t5').update({}); if(error)return; }",
      "async function g(){ const calls=[]; [1,2].forEach(i=>calls.push(sb.from('t6').update({i}).eq('id',i))); const res=await Promise.all(calls); if(_writeErr(res,'ctx'))return; }",
      "async function h(){ return sb.from('t7').update({}).eq('id',1); }",
      "async function i(){ await Promise.all([1].map(x=>sb.from('t8').delete().eq('id',x))).catch(()=>{}); }",
      "async function j(){ let q=sb.from('t9').update({}).eq('id',1); q=q.select('id'); const r=await q; if(_writeErr(r,'ctx'))return; }",
      "// sb.from('t10').update({}) in a comment is not a write",
    ].join('\n');
    const r = checkBareWrites(page(script));
    expect(r.total).toBe(10);
    expect(r.checked, 'a, b, g and j').toBe(4);
    expect(r.bare.map((w) => w.table).sort()).toEqual(['t3', 't8']);
    expect(r.self.map((w) => w.table)).toEqual(['t5']);
    expect(r.marker).toBe(1);
    expect(r.log).toBe(1);
    expect(r.returned.map((w) => w.table)).toEqual(['t7']);
    const text = formatBareWrites(r);
    expect(text).toContain('neither wrapped');
    expect(text).toContain(FIRE_AND_FORGET);
    expect(text).toContain('t3.delete');
    expect(formatBareWrites({ ...r, bare: [], self: [] })).toContain('every database write is checked');
  });

  // Full review 2026-12-22: a write whose result is overwritten before the check, a name inside a string or after a dot, and a
  // helper that returns the write to a caller who drops it are bare; a caller who checks it is not.
  test('the write check follows a new value, the name itself and the callers of a returning helper', async () => {
    const { checkBareWrites, formatBareWrites } = await load();
    const r = checkBareWrites(page([
      "async function a(){ let res=await sb.from('t1').update({}).eq('id',1); res=await sb.from('t2').update({}).eq('id',2); if(_writeErr(res,'ctx'))return; }",
      "async function b(){ const res=await sb.from('t3').update({}); if(_writeErr('res',x.res))return; }",
      "async function c(){ let r; try{ r=await sb.from('t4').insert({}); }catch(e){ r={error:e}; } if(_writeErr(r,'ctx'))return; }",
      "function save(){ return sb.from('t5').update({}).eq('id',1); }",
      "async function d(){ await save(); }",
      "async function e(){ const r=await save(); if(_writeErr(r,'ctx'))return; }",
      "async function f(){ const go=()=>sb.from('t6').update({}); let x=await go(); return x; }",
      "async function g(){ const x=await f(); if(_writeErr(x,'ctx'))return; }",
    ].join('\n')));
    expect(r.total).toBe(6);
    expect(r.checked, 't2 and t4').toBe(2);
    expect(r.bare.map((w) => w.table + (w.via ? ' via ' + w.via : ''))).toEqual(['t1', 't3', 't5 via save']);
    expect(r.returned.map((w) => w.table)).toEqual(['t5', 't6']);
    expect(formatBareWrites(r)).toContain('through save()');
  });

  test('a hand-written module is read as a script, where dep.wr is the page\'s checked write', async () => {
    const { checkBareWrites, formatBareWrites } = await load();
    const r = checkBareWrites([
      "async function a(E){ const bad=await E.dep.wr(sb.from('t1').upsert({}),'ctx'); return !bad; }",
      "async function b(){ let x; try{ x=await sb.from('t2').delete().eq('id',1); }catch(e){ x={error:e}; } if(x.error)werr(x); }",
      "async function c(){ await sb.from('t3').insert({}); }",
    ].join('\n'), { script: true });
    expect(r.checked).toBe(1);
    expect(r.self.map((w) => w.table)).toEqual(['t2']);
    expect(r.bare.map((w) => `${w.table}:${w.line}`)).toEqual(['t3:3']);
    expect(formatBareWrites(r, 20, 'route-page.js')).toContain('route-page.js:3  t3.insert');
  });

  // The tail was worked down to zero on 2026-10-05; since 2026-12-25 the build refuses a new one.
  test('every write in app.src.html is checked, marked, logging or handed to a checking caller', async () => {
    const { checkBareWrites, formatBareWrites } = await load();
    const r = checkBareWrites(appSrc());
    expect(r.total).toBeGreaterThan(100);
    expect(r.checked).toBeGreaterThan(200);
    expect([...r.bare, ...r.self], formatBareWrites(r)).toEqual([]);
  });

  test('the customer system keeps its colours in its tokens', async () => {
    const { checkCustomerColors } = await load();
    const r = checkCustomerColors(read('styles.css'), JSON.parse(read('scripts/customer-colors-baseline.json')) as string[]);
    expect(r.found).toBe(true);
    expect(r.offenders).toEqual([]);
    expect(r.after, 'a rider rule after the end banner with a raw colour').toEqual([]);
    // full review 2026-12-22: rider rules after the end banner are read too (less the listed ones), and named colours are raw
    const tail = checkCustomerColors([
      '/* CUSTOMER SYSTEM (2026-09-30) */',
      'body:not(.view-staff) .a{color:white;background:url("x.svg#white");border-color:var(--white);}',
      '/* END CUSTOMER SYSTEM */',
      'body:not(.view-staff) .b{color:#1a7f4b;}',
      '@media (min-width:9px){body:not(.view-staff) .c{background:black;}}',
      'body:not(.view-staff) .d{color:#fff;}',
      '.staff-only{color:#fff;}',
    ].join('\n'), ['body:not(.view-staff) .d { color: #fff }', 'body:not(.view-staff) .gone { color: #000 }']);
    expect(tail.offenders.map((o) => `${o.prop}: ${o.value}`)).toEqual(['color: white']);
    expect(tail.after.map((o) => `${o.line} ${o.prop}: ${o.value}`)).toEqual(['4 color: #1a7f4b', '5 background: black']);
    expect(tail.stale).toEqual(['body:not(.view-staff) .gone { color: #000 }']);
    const css = [
      '/* CUSTOMER SYSTEM (2026-09-30) - a raw #abc in a comment is fine */',
      'body:not(.view-staff){--ink:#1A1919;--scrim:rgba(0,0,0,.5);}',
      'body:not(.view-staff) .x{color:#123456;background:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.2);}',
      '/* END CUSTOMER SYSTEM */',
      '.after{color:#fff;}',
    ].join('\n');
    const bad = checkCustomerColors(css);
    expect(bad.offenders.map((o) => o.prop)).toEqual(['color', 'box-shadow']);
    expect(bad.offenders.every((o) => o.line === 3)).toBe(true);
    expect(checkCustomerColors('.no-block{color:#fff}').found).toBe(false);
    // round two (2026-11-08): the wider colour functions are raw colours too; a token may hold them, color-mix() of tokens is fine
    const wide = checkCustomerColors([
      '/* CUSTOMER SYSTEM (2026-09-30) */',
      'body:not(.view-staff){--a:oklch(70% .1 150);--b:color(display-p3 0 1 .5);}',
      'body:not(.view-staff) .a{color:oklch(70% .1 150);}',
      'body:not(.view-staff) .b{background:oklab(.7 -.1 .1);}',
      'body:not(.view-staff) .c{border-color:lab(50% 20 30);}',
      'body:not(.view-staff) .d{outline-color:lch(50% 20 30);}',
      'body:not(.view-staff) .e{fill:hwb(150 10% 20%);}',
      'body:not(.view-staff) .f{stroke:color(display-p3 0 1 .5);}',
      'body:not(.view-staff) .g{color:color-mix(in oklab,var(--a),var(--b));background:var(--a);}',
      '/* END CUSTOMER SYSTEM */',
    ].join('\n'));
    expect(wide.offenders.map((o) => o.prop)).toEqual(['color', 'background', 'border-color', 'outline-color', 'fill', 'stroke']);
  });

  test('no emoji anywhere in the source: icons are drawn', async () => {
    const { checkNoEmoji } = await load();
    expect(checkNoEmoji(appSrc())).toEqual([]);
    const found = checkNoEmoji(['const a = "Paid \u2713";', "toast('Happy birthday \u{1F382}');", '// a comment \u{1F6B2}', 'ok \u2605 \u2715']
      .join('\n'));
    expect(found.map((f) => f.line)).toEqual([2, 3]);
    // drawn as emoji by default with no FE0F after them: the alarm clock, the stopwatch, the watch (bug hunt 2026-12-09)
    expect(checkNoEmoji(['wake \u23F0', 'lap \u23F1', 'time \u231A', 'plain \u2192 arrow'].join('\n')).map((f) => f.line)).toEqual([1, 2, 3]);
  });

  test('a kind colour that is not a 3, 4, 6 or 8 digit hex fails the contrast check instead of passing', async () => {
    const m = await import('../scripts/split-staff.mjs' as string) as { checkKindContrast(css: string): { kinds: string[]; short: { what: string; why?: string }[] }; CUSTOMER_SYSTEM_START: string; CUSTOMER_SYSTEM_END: string };
    const css = (body: string) => `${m.CUSTOMER_SYSTEM_START}\n:root{${body}}\n${m.CUSTOMER_SYSTEM_END}`;
    expect(m.checkKindContrast(css('--k-sat:#0c5a2d;--k-sat-tint:#eef7f0;--k-sat-ink:#0c3a1d;')).short).toEqual([]);
    expect(m.checkKindContrast(css('--k-sat:#0c5a2d;--k-sat-tint:#eef7f0;--k-sat-ink:#012f;')).short).toEqual([]); // #RGBA reads as #RGB (#001122): dark on light
    expect(m.checkKindContrast(css('--k-sat:#0c5a2d;--k-sat-tint:#eef7f0;--k-sat-ink:#eee8;')).short.map((x) => x.what)).toEqual(['--k-sat-ink on --k-sat-tint']);
    expect(m.checkKindContrast(css('--k-sat:#0c5a2d;--k-sat-tint:#e6f2e;--k-sat-ink:#0c3a1d;')).short.map((x) => x.why)).toEqual(['unparsed']); // 5 digits: no colour
    // full review 2026-12-22: a kind with a digit in its name, an accent that is no hex, and a second definition are all measured
    const more = m.checkKindContrast(css('--k-t100r:#9AA0A6;--k-t100r-tint:#eef7f0;--k-t100r-ink:#0c3a1d;--k-swim:rgb(1 2 3);--k-swim-tint:#fff;--k-swim-ink:#000;--k-art:var(--x);--k-lean:-9deg;--k-sat:#0c5a2d;--k-sat-tint:#eef7f0;--k-sat-ink:#0c3a1d;--k-sat:#9AA0A6;'));
    expect(more.kinds.sort()).toEqual(['sat', 'swim', 't100r']);
    expect(more.short.map((x) => x.what + (x.why ? ' ' + x.why : ''))).toEqual(['--k-t100r on white', '--k-swim on white unparsed', '--k-sat on white']);
  });

  test('a file kept in src/js/ stands in the source exactly where its marker is, and a report names that file and its line', async () => {
    const { appSource, ownLines, resolveIncludes } = await load();
    expect(appSource()).toBe(appSrc()); // what the specs read is what the build reads
    const dir = test.info().outputPath('src');
    mkdirSync(join(dir, 'js'), { recursive: true });
    const code = 'function a(){}\n// the queue\nfunction b(){}\nfunction c(){}\nfunction d(){}\n';
    const cut = code.replace('// the queue\nfunction b(){}\nfunction c(){}\n', '<!--include:js/queue.js-->\n');
    writeFileSync(join(dir, 'app.src.html'), cut);
    writeFileSync(join(dir, 'js/queue.js'), '// the queue\nfunction b(){}\nfunction c(){}\n');
    const root = pathToFileURL(dir + '/');
    expect(appSource(root)).toBe(code);
    expect(await resolveIncludes(cut, root)).toBe(code);
    expect(ownLines([1, 2, 4, 5].map((n) => `app.src.html:${n}`).join(' '), root)).toBe('app.src.html:1 js/queue.js:1 js/queue.js:3 app.src.html:3');
  });

  test('no emoji in the files app.src.html includes either', async () => {
    const { checkNoEmoji, includedFiles } = await load();
    const files = includedFiles(read('app.src.html'));
    expect(files.length, 'the include markers were read').toBeGreaterThan(0);
    for (const f of files) expect(checkNoEmoji(read(f)), f).toEqual([]);
    // full review 2026-12-22: the hand-written modules that ship as they are, the worker, styles.css, the Pages Functions
    // (less the generated wallet-pass.js) and the wallet pass's sources, as the build reads them
    const shipped = readdirSync(ROOT).filter((f) => /\.js$/.test(f) && !['app.js', 'staff.js'].includes(f) && !f.endsWith('.config.js'));
    const fns = (readdirSync(resolve(ROOT, 'functions'), { recursive: true }) as string[]).filter((f) => /\.m?js$/.test(f) && f !== 'api/wallet-pass.js').map((f) => `functions/${f}`);
    const wallet = readdirSync(resolve(ROOT, 'scripts/wallet')).filter((f) => /\.m?js$/.test(f)).map((f) => `scripts/wallet/${f}`);
    expect(shipped).toContain('member-hub.js');
    for (const f of [...shipped, 'styles.css', ...fns, ...wallet]) expect(checkNoEmoji(read(f)), f).toEqual([]);
    expect(includedFiles('a<!--include:src/js/a.js-->b<!-- include: src/b.js -->')).toEqual(['src/js/a.js', 'src/b.js']);
  });

  test('no emoji in the hand-written modules the site ships (member-hub.js, rider-results.js ...)', async () => {
    const { checkNoEmoji } = await load();
    const { FILES } = await import('../scripts/assemble-dist.mjs' as string) as { FILES: string[] };
    const files = FILES.filter((f) => /\.(js|html)$/.test(f) && !['index.html', 'app.js', 'staff.js'].includes(f));
    expect(files, 'the shipped list was read').toContain('member-hub.js');
    for (const f of files) expect(checkNoEmoji(read(f)), f).toEqual([]);
  });

  test('the phone-number rules are asked for by the version the file carries', async () => {
    const { checkPhoneRulesVersion } = await load();
    expect(checkPhoneRulesVersion(appSrc(), read('assets/phone-rules.json'))).toBeNull();
    expect(checkPhoneRulesVersion("const PHONE_RULES_V='1.0';", '{"v":"1.1","codes":{}}')).toContain("PHONE_RULES_V='1.0'");
    expect(checkPhoneRulesVersion('nothing here', '{"v":"1"}')).toContain('not found');
  });

  test('the staff half never ships the site-origin placeholder', () => {
    for (const f of ['index.html', 'app.js', 'staff.js', ...partFiles()]) expect(read(f).includes('__SITE_ORIGIN__'), f).toBe(false);
  });

  test('the two halves stay within the gzip budget', async () => {
    const { checkSizeBudget, gzipBytes } = await load();
    const bytes = {
      customer: gzipBytes(readFileSync(resolve(ROOT, 'index.html'))) + gzipBytes(readFileSync(resolve(ROOT, 'app.js'))),
      staff: gzipBytes(readFileSync(resolve(ROOT, 'staff.js'))) + partFiles().reduce((n, f) => n + gzipBytes(readFileSync(resolve(ROOT, f))), 0),
      core: gzipBytes(readFileSync(resolve(ROOT, 'staff.js'))),
      // full review 2026-12-22: the rider parts (.js, .css), app.css and the hand-written rider modules
      rider: [
        ...readdirSync(resolve(ROOT, 'rider-parts')).filter((f) => /\.(js|css)$/.test(f)).map((f) => `rider-parts/${f}`),
        'app.css', 'member-hub.js', 'member-ask.js', 'route-page.js', 'distance-board.js', 'calendar-feed.js', 'learn-ladder.js', 'lap-page.js', 'bike-report.js', 'rider-help.js', 'rider-testimonial.js', 'rider-safety.js', 'rider-results.js', 'rider-merch.js', 'rider-survey.js', 'rider-updates.js', 'badge-share.js', 'helper-path.js', 'company-challenge.js',
      ].reduce((n, f) => n + gzipBytes(readFileSync(resolve(ROOT, f))), 0),
    };
    const r = checkSizeBudget(bytes, process.env);
    test.info().annotations.push({ type: 'size', description: r.text });
    expect(r.over, r.text).toEqual([]);
  });

  // Full review 2026-12-22: the customer figure is frozen; a new kind ships as a rider part (RIDER_PARTS), and the figure only goes down.
  test('the customer half\'s budget is not raised again', async () => {
    const { SIZE_BUDGET_DEFAULT_KB } = await load();
    expect(SIZE_BUDGET_DEFAULT_KB.customer).toBeLessThanOrEqual(433); // 426 -> 433 on 2026-12-31, the 170 picks and the riders' round together // 426 since 2026-12-30: the sign-in form is drawn by the page itself, in every language, before the script comes (the owner's pick 95) // 404 when frozen; 414 since the fix round of 2026-12-24 was merged with main's 406; 416 since it was merged again on 2026-12-25 with main's Riyadh Marathon race and featured survey
    // the others are the size measured on 2026-12-25 and about 1 %: raised on purpose, here and in scripts/split-staff.mjs together
    expect(SIZE_BUDGET_DEFAULT_KB).toEqual({ customer: SIZE_BUDGET_DEFAULT_KB.customer, staff: 1978, core: 535, rider: 713 }); // rider 710 -> 713 on 2027-01-01, two pop-ups moved out of the customer half // rider 706 -> 710 on 2027-01-01, the member card // staff 1970 -> 1978 on 2027-01-01, the water of a session // rider 702 -> 706 on 2027-01-01, the Volunteering page in full // 1795, 468 and 692 until 2026-12-31, the 170 picks // 659 -> 692 on 2026-12-30, the customer experience picks // // 655 -> 659 on 2026-12-30, the second round of session drawings; staff 1781 -> 1795 the same day, Merch > Releases; // 652 -> 655 the same day, the calendar file's code moved out of app.js into the place part; 648 -> 652 on 2026-12-30 for a race badge's time (badge-share.js and its words); rider 640 until 2026-12-28 (Victory Lap 2nd Edition's last step, in the race part), 644 -> 648 the same day for the AlUla trip's part, its words and the two pop-ups that left app.js
  });

  test('the budget is read from the environment and says what is over', async () => {
    const { checkSizeBudget, SIZE_BUDGET_DEFAULT_KB } = await load();
    const big = { customer: (SIZE_BUDGET_DEFAULT_KB.customer + 1) * 1000, staff: 1000 };
    const r = checkSizeBudget(big, {});
    expect(r.over.map((x) => (x as { half: string }).half)).toEqual(['customer']);
    expect(r.text).toContain('OVER');
    expect(checkSizeBudget(big, { SIZE_BUDGET_CUSTOMER_KB: String(SIZE_BUDGET_DEFAULT_KB.customer + 2) }).over).toEqual([]);
    expect(checkSizeBudget({ customer: 1000, staff: 2000 }, { SIZE_BUDGET_STAFF_KB: '1' }).over.map((x) => (x as { half: string }).half)).toEqual(['staff']);
    expect(() => checkSizeBudget(big, { SIZE_BUDGET_STAFF_KB: 'lots' })).toThrow(/SIZE_BUDGET_STAFF_KB/);
  });
});

test('every fonts.css the built halves ask for carries the file\'s hash: the print windows are drawn by staff.js', () => {
  // /fonts/ is cached as immutable for a year, so a link without the hash could keep an old copy that
  // long; the report and receipt windows' links live in the staff half, which the build once skipped.
  // the staff half counts as one: the print windows may sit in staff.js or in a section's part
  for (const [rel, text] of [['index.html', read('index.html')], ['app.js', read('app.js')], ['staff.js + staff-parts', staffAllText()]]) {
    const refs = text.match(/fonts\/fonts\.css[^"'`\s)]*/g) || [];
    if (rel !== 'app.js') expect(refs.length, rel).toBeGreaterThan(0); // the customer script links none since the print windows went to staff.js (2026-10-04)
    for (const r of refs) expect(r, rel).toMatch(/^fonts\/fonts\.css\?v=[a-f0-9]{10}$/);
  }
});

// ── What a customer's page carries (2026-10-01) ──────────────────────────────────────────────────
// The build moves the strings and the CSS rules only staff screens use out of the customer's files
// (staffOnlyLangKeys, customerCss in scripts/split-staff.mjs). Too much moved is a raw key or an
// unstyled element on a rider's screen, so the rules are pinned here, and the built files are
// checked against them.
test.describe('@build the customer page leaves the staff half\'s strings and styles out', () => {
  test('a key stays with the customer whenever the page could ask for it', async () => {
    const { staffOnlyLangKeys } = await load();
    const cust = "t('landTitle'); t('heard_'+x); t(`rateTag${y}`); t(n[2]+'D'); _tn('bikesCount',n); const L=['bdgWeek'];";
    const staff = "t('snavTeam'); t('heard_desk'); t('rateTagFun'); t('bdgWeekD'); t('bikesCount_one'); t('landTitle'); t('rowsN')";
    const keys = ['landTitle', 'heard_desk', 'rateTagFun', 'bdgWeekD', 'bikesCount_one', 'snavTeam', 'rowsN', 'nobodySaysThis'];
    expect([...staffOnlyLangKeys(keys, cust, staff)].sort()).toEqual(['rowsN', 'snavTeam']);
  });

  test('a rule leaves app.css only when every selector needs a class the customer page never writes', async () => {
    const { customerCss } = await load();
    const css = [
      '.shared{a:1}', '.st-only{a:2}', '.st-only,.shared{a:3}', 'body.view-staff .shared{a:4}',
      '.shared:not(.st-only){a:5}', '[class*="st-only"]{a:6}', '.cu-g-male{a:7}', '.chip-live{a:8}',
      '@media (max-width:9px){.st-only{a:9}}', '@media print{.st-only{a:10}.shared{a:11}}', '@font-face{font-family:x}',
    ].join('\n');
    const cust = "<b class='shared'></b> x.className='cu-g-'+g; y.className=`chip-${state}`; showView: document.body.classList.toggle('view-staff')";
    const staff = "'st-only cu-g-male chip-live shared view-staff'";
    const out = customerCss(css, cust, staff).css;
    for (const kept of ['{a:1}', '{a:3}', '{a:5}', '{a:6}', '{a:7}', '{a:8}', '{a:11}', '@font-face', '@media print']) expect(out, kept).toContain(kept);
    for (const gone of ['{a:2}', '{a:4}', '{a:9}', '{a:10}', 'max-width:9px']) expect(out, gone).not.toContain(gone);
  });

  test('a rider\'s hover styles need a pointer: a tap on a phone leaves nothing stuck', async () => {
    const { gateHover, cssTokens } = await load();
    type Tk = { kind: string; text: string; prelude?: string; body?: string | null };
    const r = gateHover('.a:hover{x:1}.b,.c:hover{x:2}@media (min-width:9px){.d:hover{x:3}.e{x:4}}.f:focus{x:5}');
    expect(r.gated).toBe(3);
    expect(r.css).toBe('@media (hover:hover) and (pointer:fine){.a:hover{x:1}}.b{x:2}@media (hover:hover) and (pointer:fine){.c:hover{x:2}}'
      + '@media (min-width:9px){@media (hover:hover) and (pointer:fine){.d:hover{x:3}}.e{x:4}}.f:focus{x:5}');
    // the built app.css: every :hover sits inside the pointer's @media
    const flat = (css: string, at = ''): string[] => (cssTokens(css) as Tk[]).flatMap((t) => t.kind === 'rule' ? [at + t.text]
      : t.kind === 'at' && t.body != null && /^@(media|supports)/.test(t.prelude || '') ? flat(t.body, at + t.prelude + '|') : []);
    const loose = flat(read('app.css')).filter((x) => x.includes(':hover') && !x.includes('hover:hover'));
    expect(loose.slice(0, 5)).toEqual([]);
  });

  test('app.css is styles.css with rules taken out, never added or reordered', async () => {
    const { cssTokens, gateHover } = await load();
    // app.css is the build's clean-css pass over a filtered styles.css (its :hover rules moved under a
    // pointer's @media), so against the same passes over the whole file every rule it keeps (with the
    // @media around it) must be found, in the same order.
    const { default: CleanCSS } = (await import('clean-css' as string)) as { default: new (o: object) => { minify(css: string): { styles: string } } };
    const flat = (css: string, at = ''): string[] => cssTokens(css).flatMap((t) => {
      const tk = t as { kind: string; text: string; prelude?: string; body?: string | null };
      if (tk.kind === 'rule') return [at + tk.text];
      if (tk.kind === 'at' && tk.body != null && /^@(media|supports)/.test(tk.prelude || '')) return flat(tk.body, at + tk.prelude + '|');
      return [];
    });
    const full = flat(new CleanCSS({ level: 1 }).minify(gateHover(read('styles.css')).css).styles);
    const cust = flat(read('app.css'));
    expect(cust.length).toBeGreaterThan(1000);
    expect(cust.length).toBeLessThan(full.length);
    let i = 0;
    const lost: string[] = [];
    for (const r of cust) { const j = full.indexOf(r, i); if (j < 0) lost.push(r.slice(0, 80)); else i = j + 1; }
    expect(lost.slice(0, 5)).toEqual([]);
  });

  test('no string the customer page names was moved to the staff packs', async () => {
    const { staffOnlyLangKeys } = await load();
    const app = read('app.js');
    // The LANG object, braces matched with strings minded (its strings hold braces of their own).
    const at = app.indexOf('{', app.indexOf('const LANG={'));
    let end = at, depth = 0, q = '';
    for (; end < app.length; end++) {
      const c = app[end];
      if (q) { if (c === '\\') end++; else if (c === q) q = ''; continue; }
      if (c === '"' || c === "'" || c === '`') q = c;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) break;
    }
    const LANG = new Function(`return (${app.slice(at, end + 1)});`)() as Record<string, Record<string, string>>;
    const custText = read('index.html') + app.slice(0, at) + app.slice(end + 1);
    const staffKeys = Object.keys(JSON.parse(read('lang/staff-ar.json')));
    expect(staffKeys.length).toBeGreaterThan(1000);
    // Every key the build moved still counts as staff-only against the files as they ship.
    const again = staffOnlyLangKeys(staffKeys, custText, staffAllText());
    expect(staffKeys.filter((k) => !again.has(k))).toEqual([]);
    // English keeps them in staff.js, and none of them is in the page's own English.
    expect(Object.keys(LANG.en).length).toBeGreaterThan(800);
    expect(staffKeys.filter((k) => k in LANG.en)).toEqual([]);
    expect(read('staff.js')).toContain('Object.assign(LANG.en,');
    // and the parts are whole: every section named in STAFF_PARTS has its file, and staff.js knows its hash
    const core = read('staff.js');
    for (const f of partFiles()) expect(core.includes(`"${f.slice('staff-parts/'.length, -3)}":"`), f).toBe(true);
  });
});

// ── Selectors that made every realtime repaint restyle the whole roster (2026-10-01) ─────────────
// Each party is its own <tbody> and each piece of the roster carries data-ck. A backward positional
// pseudo-class over the parties (:last-of-type, :nth-last-*) restyled every other party's cells when
// one was replaced (5,200 elements), and a :has() looking for [data-ck=...] sent Chrome over the
// whole page for every card. Traced with the invalidation tracking of a Chrome trace; see
// _qBulkSync in app.src.html and the .queue-table rules in styles.css.
test('@build no selector makes one roster row restyle the rest', () => {
  const css = read('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
  expect(css).not.toMatch(/tbody:(?:last-of-type|nth-last-child|nth-last-of-type|nth-of-type)/);
  expect(css).not.toMatch(/:has\([^)]*data-ck/);
});

// Supabase stops granting new tables to the API roles on 2026-10-30 (github.com/orgs/supabase/discussions/45329):
// a table a migration creates from then on is reachable from the app only through the grants the migration
// gives it, and one that forgets them answers "permission denied" on its first read. So every migration that
// creates a table in public says who may touch it (a grant, or a revoke that says nobody) and turns row level
// security on. The loops older migrations use (foreach t in array['a','b'] loop execute format('alter table
// public.%I enable row level security', t)) count when the table's name is in the list.
const sqlCode = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
function tableGaps(sql: string): string[] {
  const body = sqlCode(sql);
  const made = new Set([...body.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?\s*\(/gi)].map((m) => m[1].toLowerCase()));
  const inLoop = (t: string, verb: RegExp) => new RegExp(`array\\s*\\[[^\\]]*'${t}'`, 'i').test(body) && verb.test(body);
  const gaps: string[] = [];
  for (const t of made) {
    const name = `(?:public\\.)?"?${t}"?(?![a-z0-9_])`;
    const rls = new RegExp(`alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:only\\s+)?${name}\\s+enable\\s+row\\s+level\\s+security`, 'i').test(body)
      || inLoop(t, /format\s*\(\s*'alter\s+table\s+(?:public\.)?%I\s+enable\s+row\s+level\s+security/i);
    // one statement may name several tables: grant ... on public.a, public.b to authenticated
    const said = new RegExp(`\\b(?:grant|revoke)\\b[^;]*?\\bon\\s+(?:table\\s+)?(?:(?:public\\.)?"?[a-z_][a-z0-9_]*"?\\s*,\\s*)*${name}`, 'i').test(body)
      || inLoop(t, /format\s*\(\s*'(?:grant|revoke)\b[^']*\bon\s+(?:table\s+)?(?:public\.)?%I/i);
    if (!rls) gaps.push(`${t}: row level security is not turned on`);
    if (!said) gaps.push(`${t}: no grant or revoke says who may use it`);
  }
  return gaps;
}

test.describe('@build every table a migration creates is granted and row-level secured', () => {
  test('the check tells a granted, secured table from one that is not', () => {
    expect(tableGaps(`create table public.a (id int); alter table public.a enable row level security;
      revoke all on public.a from anon, authenticated; grant select on public.a to authenticated;`)).toEqual([]);
    expect(tableGaps(`create table if not exists b (id int);
      do $$ declare t text; begin foreach t in array array['b'] loop
        execute format('alter table public.%I enable row level security', t);
        execute format('revoke all on public.%I from anon, authenticated', t);
      end loop; end $$;`)).toEqual([]);
    expect(tableGaps(`create table public.f (id int); alter table public.f enable row level security;
      revoke all on public.x, public.f from public, anon; grant select on public.x, public.f to authenticated;`)).toEqual([]);
    expect(tableGaps(`create table public.c (id int); alter table public.c enable row level security;`))
      .toEqual(['c: no grant or revoke says who may use it']);
    expect(tableGaps(`create table public.d (id int); grant select on public.d to authenticated;`))
      .toEqual(['d: row level security is not turned on']);
    // a comment is not a statement, and a grant on another table or on a function does not count
    expect(tableGaps(`create table public.e (id int); -- alter table public.e enable row level security;
      /* grant select on public.e to anon */ grant select on public.ex to anon; revoke all on function public.e() from anon;`))
      .toEqual(['e: row level security is not turned on', 'e: no grant or revoke says who may use it']);
  });

  test('every migration in supabase/migrations grants each table it creates and turns RLS on', () => {
    const dir = resolve(ROOT, 'supabase/migrations');
    const gaps = readdirSync(dir).filter((f) => f.endsWith('.sql')).flatMap((f) => tableGaps(readFileSync(resolve(dir, f), 'utf8')).map((g) => `${f}: ${g}`));
    expect(gaps).toEqual([]);
  });
});

test.describe('@build what the build stamps, and what the deploy job puts live (review 2026-12-25)', () => {
  test('the TV page and the 404 page are stamped before the worker\'s cache name hashes them: one build is enough', () => {
    const src = read('scripts/build-html.mjs');
    const stamp = src.indexOf("['display.html', ['display.css', 'display.js']]"), db = src.indexOf("new URL('../display.js'"), hash = src.indexOf('const shellHasher =');
    expect(db).toBeGreaterThan(0);
    expect(stamp).toBeGreaterThan(db); // display.html carries the hash of display.js as stamped
    expect(hash).toBeGreaterThan(stamp);
    for (const [page, f] of [['display.html', 'display.css'], ['display.html', 'display.js'], ['404.html', '404.css']])
      expect(read(page), f).toContain(`"/${f}?v=${createHash('sha256').update(readFileSync(resolve(ROOT, f))).digest('hex').slice(0, 10)}"`);
    for (const f of ['.github/workflows/ci.yml', 'scripts/deploy-now.sh']) expect(read(f), f).toContain(' display.js display.html 404.html ');
  });

  test('the staff art rail is one block for a real pointer: its keyboard way in ships ungated', async () => {
    const { gateHover } = await load();
    const css = gateHover(read('styles.css')).css;
    const at = css.indexOf('@media (min-width:1024px) and (hover:hover) and (pointer:fine){');
    expect(at).toBeGreaterThan(0);
    expect(css.slice(at, css.indexOf('\n    }', at))).toContain('\n      body.view-staff.rail-hover #staff-tab-nav:is(:hover,:has(:focus-visible)){width:232px;');
  });

  // The upload step of ci.yml, run as the runner runs it (bash -e) with Cloudflare and wrangler stood in for, over a real
  // little history: old <- mine <- newer (main).
  const yml = () => read('.github/workflows/ci.yml');
  const uploadStep = () => {
    const lines = yml().split('\n'), id = lines.findIndex((l) => l.trim() === 'id: upload');
    const from = lines.findIndex((l, i) => i > id && l === '        run: |') + 1;
    let to = from;
    while (lines[to] === '' || lines[to].startsWith('          ')) to++;
    return lines.slice(from, to).map((l) => l.slice(10)).join('\n');
  };
  type Live = { hash?: string | null; stage?: string }[] | 'down';
  function deployJob(box: string) {
    const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-C', join(box, 'repo'), ...a], { encoding: 'utf8' }).trim();
    mkdirSync(join(box, 'repo')); mkdirSync(join(box, 'bin'));
    execFileSync('git', ['init', '-q', '-b', 'main', join(box, 'repo')]);
    git('config', 'uploadpack.allowFilter', 'true'); git('config', 'uploadpack.allowAnySHA1InWant', 'true');
    const commit = (m: string) => { git('commit', '-q', '--allow-empty', '-m', m); return git('rev-parse', 'HEAD'); };
    const old = commit('old'), mine = commit('mine'), newer = commit('newer');
    const bin = (name: string, body: string) => { writeFileSync(join(box, 'bin', name), `#!/bin/bash\n${body}\n`); chmodSync(join(box, 'bin', name), 0o755); };
    bin('curl', `[ -f "${box}/live2.json" ] && [ -s "${box}/npx.log" ] && exec cat "${box}/live2.json"; [ -f "${box}/live.json" ] || exit 28; cat "${box}/live.json"`);
    bin('timeout', 'shift; exec "$@"');
    bin('npx', `echo "$@" >> "${box}/npx.log"; [ -f "${box}/fail" ] && exit 1; echo "Take a peek over at https://0123abcd.micromobilityrentals.pages.dev"`);
    const list = (l: Exclude<Live, 'down'>) => JSON.stringify({ success: true, result: l.map((d) => ({ latest_stage: { name: 'deploy', status: d.stage || 'success' }, deployment_trigger: { metadata: d.hash == null ? {} : { commit_hash: d.hash } } })) });
    const run = (sha: string, live: Live, o: { then?: Live; fail?: boolean; repo?: string } = {}) => {
      for (const f of ['live.json', 'live2.json', 'npx.log', 'fail', 'out', 'env']) rmSync(join(box, f), { force: true });
      for (const d of ['work', 'tmp']) { rmSync(join(box, d), { recursive: true, force: true }); mkdirSync(join(box, d)); }
      mkdirSync(join(box, 'work', 'dist'));
      if (live !== 'down') writeFileSync(join(box, 'live.json'), list(live));
      if (o.then && o.then !== 'down') writeFileSync(join(box, 'live2.json'), list(o.then));
      if (o.fail) writeFileSync(join(box, 'fail'), '');
      writeFileSync(join(box, 'step.sh'), uploadStep());
      const r = spawnSync('bash', ['-e', join(box, 'step.sh')], { cwd: join(box, 'work'), encoding: 'utf8', env: { ...process.env, PATH: `${join(box, 'bin')}:${process.env.PATH}`, SHA: sha,
        REPO_URL: o.repo || `file://${join(box, 'repo')}`, CLOUDFLARE_API_TOKEN: 't', CLOUDFLARE_ACCOUNT_ID: 'a', RUNNER_TEMP: join(box, 'tmp'), GITHUB_OUTPUT: join(box, 'out'), GITHUB_ENV: join(box, 'env'), RETRY_WAIT: '0' } });
      const file = (f: string) => existsSync(join(box, f)) ? readFileSync(join(box, f), 'utf8') : '';
      return { code: r.status, uploads: file('npx.log').split('\n').filter(Boolean), uploaded: file('out').includes('uploaded=true'), text: r.stdout + r.stderr };
    };
    return { old, mine, newer, run };
  }

  test('the deploy job: a green run goes live though main has moved on, and an older commit never replaces a newer one', () => {
    test.skip(test.info().project.name !== 'chromium', 'no browser in it');
    test.slow(); // some thirty short git runs
    const box = mkdtempSync(join(tmpdir(), 'mm-ci-'));
    try {
      const { old, mine, newer, run } = deployJob(box);
      // main moved during the run: what is live is older, so this commit goes up, and says which it is
      const moved = run(mine, [{ hash: old }]);
      expect(moved, moved.text).toMatchObject({ code: 0, uploaded: true });
      expect(moved.uploads).toHaveLength(1);
      expect(moved.uploads[0]).toContain(`pages deploy . --project-name=micromobilityrentals --branch=main --commit-hash=${mine}`);
      // a newer commit is live (deploy:now, or an old run started again): nothing is uploaded and the run stays green
      expect(run(mine, [{ hash: newer }, { hash: old }])).toMatchObject({ code: 0, uploaded: false, uploads: [] });
      expect(run(old, [{ hash: mine }])).toMatchObject({ code: 0, uploaded: false, uploads: [] });
      // an upload that failed or is still going is not what is live
      expect(run(mine, [{ hash: newer, stage: 'failure' }, { hash: newer, stage: 'active' }, { hash: old }])).toMatchObject({ code: 0, uploaded: true });
      // the same commit again (the probe failed), a live deployment that names no commit, and the first deployment of all
      for (const live of [[{ hash: mine }], [{ hash: null }, { hash: newer }], [{ hash: '' }], []]) expect(run(mine, live), JSON.stringify(live)).toMatchObject({ code: 0, uploaded: true });
      // the newer commit went live while the first attempt was failing: the second is not made
      expect(run(mine, [{ hash: old }], { fail: true, then: [{ hash: newer }] })).toMatchObject({ code: 0, uploaded: false, uploads: [expect.any(String)] });
      expect(run(mine, [{ hash: old }], { fail: true })).toMatchObject({ code: 1, uploaded: false, uploads: [expect.any(String), expect.any(String)] });
      // Cloudflare does not say what is live: the head of main cannot be older than it; anything else fails aloud
      expect(run(newer, 'down')).toMatchObject({ code: 0, uploaded: true });
      const blind = run(mine, 'down');
      expect(blind).toMatchObject({ code: 1, uploaded: false, uploads: [] });
      expect(blind.text).toContain('re-run this job');
      // nor does the history
      expect(run(mine, [{ hash: newer }], { repo: `file://${join(box, 'none')}` })).toMatchObject({ code: 1, uploaded: false, uploads: [] });
      // a live commit main does not hold
      expect(run(newer, [{ hash: 'f'.repeat(40) }])).toMatchObject({ code: 0, uploaded: true });
    } finally { rmSync(box, { recursive: true, force: true }); }
  });

  test('staging takes only the commit production took, and deploy:now names its commit', () => {
    const staging = yml().slice(yml().indexOf('\n  staging:\n'));
    expect(/^ {4}if: (.*)$/m.exec(staging)![1]).toContain("needs.deploy.outputs.uploaded == 'true'");
    expect(yml()).toContain('uploaded: ${{ steps.upload.outputs.uploaded }}');
    expect(read('scripts/deploy-now.sh')).toContain('--commit-hash="$(git rev-parse HEAD)"');
  });
});

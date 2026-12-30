import { expect, test } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '..');
const run = (script: string, args: string[], env: Record<string, string>) => new Promise<{ code: number | null; out: string }>((done) => {
  const p = spawn(process.execPath, [join(ROOT, 'scripts', script), ...args], { env: { ...process.env, GITHUB_RUN_ID: '77', GITHUB_OUTPUT: '', GITHUB_STEP_SUMMARY: '', ...env } });
  let out = '';
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (code) => done({ code, out }));
});
const listen = async (h: Parameters<typeof createServer>[1]) => { const s = createServer(h); await new Promise<void>((ok) => { s.listen(0, '127.0.0.1', () => ok()); }); return { s, at: `http://127.0.0.1:${(s.address() as AddressInfo).port}` }; };

test.describe('@build the nightly jobs report', () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== 'chromium', 'one browser is enough'); });

  test('a job says how it went with the key, keeps the key out of its log, and never fails the job', async () => {
    const got: { url?: string; body: Record<string, unknown> }[] = []; let answer = '{"ok":true}', status = 200;
    const { s, at } = await listen((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { got.push({ url: q.url, body: JSON.parse(b) }); r.statusCode = status; r.end(answer); }); });
    try {
      const none = await run('ops-report.mjs', ['nightly', 'ok'], { OPS_REPORT_KEY: '', OPS_DB: at });
      expect(none.code).toBe(0); expect(none.out).toContain('no OPS_REPORT_KEY secret'); expect(got).toEqual([]);
      const dir = mkdtempSync(join(tmpdir(), 'mm-ops-')), key = 'mmops_' + 'a1'.repeat(32), f = join(dir, 'late.json'), g = join(dir, 'iphone.json');
      writeFileSync(f, '{"stats":{"expected":100,"flaky":2,"unexpected":1,"skipped":5}}'); writeFileSync(g, '{"stats":{"expected":50,"flaky":0,"unexpected":0,"skipped":0}}');
      const sent = await run('ops-report.mjs', ['nightly', 'fail'], { OPS_REPORT_KEY: key, OPS_DB: at, OPS_FILES: `${f} ${g} ` });
      expect(sent.out).toBe('ops-report: nightly sent\n');
      expect(got[0]).toEqual({ url: '/rest/v1/rpc/ops_report', body: { p_key: key, p_kind: 'nightly', p_ok: false, p_data: { run: '77', passed: 152, failed: 1 } } });
      // where there is no checkout (the deploy job) the built folder names the database, the public key and the build
      mkdirSync(join(dir, 'dist')); const D = (n: string, x: string) => writeFileSync(join(dir, 'dist', n), x);
      D('app.js', 'const a="eyJabc.def.ghi"'); D('_headers', "connect-src 'self' https://abcdefghijabcdefghij.supabase.co"); D('index.html', '<meta name="mm-build" content="0123456789">');
      await run('ops-report.mjs', ['deploy', 'ok'], { OPS_REPORT_KEY: key, OPS_DB: at, OPS_DIST: join(dir, 'dist') });
      expect(got[1].body.p_data).toEqual({ run: '77', build: '0123456789' });
      answer = '{"ok":false,"error":"key"}';
      const refused = await run('ops-report.mjs', ['uptime', 'ok', '{"down":[]}'], { OPS_REPORT_KEY: key, OPS_DB: at });
      expect(refused.code).toBe(0); expect(refused.out).toContain('was not taken (200, key)'); expect(refused.out).not.toContain(key);
      status = 500; answer = '<html>';
      expect((await run('ops-report.mjs', ['uptime', 'ok'], { OPS_REPORT_KEY: key, OPS_DB: at })).code).toBe(0);
    } finally { s.close(); }
    expect((await run('ops-report.mjs', ['uptime', 'ok'], { OPS_REPORT_KEY: 'x', OPS_DB: at })).code, 'the database away').toBe(0);
    expect((await run('ops-report.mjs', ['other', 'ok'], { OPS_REPORT_KEY: 'x', OPS_DB: at })).code).toBe(0);
  });

  test('every job that reports does it with the secret, after its own work, whatever came of it', () => {
    for (const [f, kind] of [['backup', 'backup'], ['nightly', 'nightly'], ['uptime', 'uptime'], ['page-times', 'pages'], ['ci', 'deploy'], ['public-doors', 'doors']]) {
      const s = readFileSync(join(ROOT, `.github/workflows/${f}.yml`), 'utf8'), at = s.indexOf(`ops-report.mjs${f === 'ci' ? '"' : ''} ${kind} "$HOW"`);
      expect(at, f).toBeGreaterThan(0);
      const step = s.slice(s.lastIndexOf('\n      - ', at), at);
      expect(step, f).toContain('!cancelled()'); expect(step, f).toContain('OPS_REPORT_KEY: ${{ secrets.OPS_REPORT_KEY }}');
    }
    // a backup that is not set up is said to be off, never fine
    const b = readFileSync(join(ROOT, '.github/workflows/backup.yml'), 'utf8');
    expect(b).toContain("HOW: ${{ steps.check.outcome == 'success' && 'ok' || 'fail' }}"); expect(b).toContain('\'{"off":true}\'');
    // the copy is opened only after it was stored, and what it held goes to the card alone, never into a log
    expect(b.indexOf('run: scripts/db-backup-check.sh')).toBeGreaterThan(b.indexOf('scripts/db-backup.sh\n'));
    expect(b).toContain("if: steps.copy.outcome == 'success'"); expect(b).not.toContain('upload-artifact'); expect(b).not.toMatch(/\bcat\b/);
    const c = readFileSync(join(ROOT, 'scripts/db-backup-check.sh'), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    expect(c).not.toMatch(/\bcat "|set -x|echo [^\n]*\$(box|name|notes)/); expect(c).toContain('trap done_ EXIT');
    // the pictures of a change stand beside CI, not in it
    expect(readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')).not.toContain('playwright.shots');
  });

  test('the page timer keeps the middle of its tries, names the page that did not open and nothing else', async () => {
    test.slow();
    const { s, at } = await listen((q, r) => { r.statusCode = q.url === '/gone' ? 404 : 200; r.setHeader('content-type', 'text/html'); r.end('<h1 style="font-size:60px">A page</h1>'); });
    try {
      const out = join(mkdtempSync(join(tmpdir(), 'mm-times-')), 'out');
      const r = await run('page-times.mjs', [], { PAGE_TIMES: JSON.stringify({ app: `${at}/`, web: `${at}/gone` }), PAGE_TRIES: '1', GITHUB_OUTPUT: out });
      expect(r.code).toBe(1); expect(r.out).toContain('::error::No time for web');
      const d = JSON.parse(readFileSync(out, 'utf8').replace(/^data=/, ''));
      expect(Object.keys(d.times)).toEqual(['app']); expect(d.times.app).toBeGreaterThan(100); expect(d.times.app).toBeLessThan(30000);
    } finally { s.close(); }
  });

  test('two versions of a screen: the one that changed is shown, the one that did not is left out', async ({ page }) => {
    const dir = mkdtempSync(join(tmpdir(), 'mm-shots-'));
    for (const [v, word] of [['a', 'Open'], ['b', 'Closed']]) {
      mkdirSync(join(dir, v));
      await page.setContent(`<h1>${word}</h1>`); await page.screenshot({ path: join(dir, v, 'staff-queue-phone-en.png') });
      await page.setContent('<h1>Same</h1>'); await page.screenshot({ path: join(dir, v, 'rider-home-phone-en.png') });
    }
    const r = await run('screens-compare.mjs', [join(dir, 'a'), join(dir, 'b'), join(dir, 'out')], {});
    expect(r).toEqual({ code: 0, out: '1 of 2 screens look different:\n- staff queue phone en\n' });
    const html = readFileSync(join(dir, 'out/index.html'), 'utf8');
    expect(html).toContain('before/staff-queue-phone-en.png'); expect(html).not.toContain('rider-home');
  });
});

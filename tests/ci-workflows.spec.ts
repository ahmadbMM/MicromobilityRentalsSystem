import { test, expect } from '@playwright/test';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { shiftFor } from '../scripts/clock-shift';

const ROOT = resolve(__dirname, '..');
const DIR = join(ROOT, '.github/workflows');
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const files = readdirSync(DIR).filter((f) => f.endsWith('.yml'));

// The `run: |` text of the step with this id in ci.yml.
function stepText(id: string) {
  const lines = read('.github/workflows/ci.yml').split('\n'), at = lines.findIndex((l) => l.trim() === `id: ${id}`);
  const from = lines.findIndex((l, i) => i > at && l === '        run: |') + 1;
  let to = from;
  while (lines[to] === '' || lines[to].startsWith('          ')) to++;
  return lines.slice(from, to).map((l) => l.slice(10)).join('\n');
}

test.describe('@build the workflows', () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== 'chromium', 'no browser in it'); });

  test('every action is named by its full commit, no checkout keeps the token, and no workflow holds more than it needs', () => {
    for (const f of files) {
      const s = readFileSync(join(DIR, f), 'utf8');
      for (const [line, what] of s.matchAll(/^\s*(?:- )?uses: (.+)$/gm)) expect(what, `${f}: ${line.trim()}`).toMatch(/^[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/);
      expect(s, f).toMatch(/^permissions:\n {2}contents: read$/m);
      expect((s.match(/persist-credentials: false/g) || []).length, f).toBe((s.match(/actions\/checkout@/g) || []).length);
    }
  });

  test('the deploy waits for the build, the lint and every shard, and for nothing that only informs', () => {
    expect(read('.github/workflows/ci.yml')).toContain('\n  deploy:\n    needs: [build, lint, test]\n');
  });

  // The last step of the deploy job, run as the runner runs it, with the network stood in for.
  test('a version that is broken once live is taken back, and a site that is fine or in doubt is left alone', () => {
    test.slow();
    const box = mkdtempSync(join(tmpdir(), 'mm-rollback-'));
    try {
      mkdirSync(join(box, 'bin'));
      const bin = (name: string, body: string) => { writeFileSync(join(box, 'bin', name), `#!/bin/bash\n${body}\n`); chmodSync(join(box, 'bin', name), 0o755); };
      // curl: the url is the last argument (Discord's too); -o names the file of the answer.
      bin('curl', `out=/dev/stdout; url="\${@: -1}"; prev=''; for a in "$@"; do [ "$prev" = -o ] && out="$a"; prev="$a"; done
case "$url" in
  *api.cloudflare.com*/rollback) echo "$url" >> "${box}/back.log"; echo '{"success":'"$BACK_OK"'}' ;;
  *api.cloudflare.com*) echo "{\\"result\\":{\\"canonical_deployment\\":{\\"id\\":\\"$LIVE_ID\\",\\"deployment_trigger\\":{\\"metadata\\":{\\"commit_hash\\":\\"$LIVE_SHA\\"}}}}}" ;;
  *discord.example*) cat >> "${box}/discord.log" ;;
  https://prev.example/api/*) echo '{"ok":false}' > "$out"; printf 200 ;;
  https://prev.example/*) echo "$PREV_PAGE" > "$out"; printf 200 ;;
  */api/log-error) echo "$FN_BODY" > "$out"; printf "$FN_CODE" ;;
  *) echo "$PAGE_BODY" > "$out"; printf "$PAGE_CODE" ;;
esac`);
      const page = '<script defer src="/app.js?v=abc123"></script>';
      const run = (env: Record<string, string>) => {
        for (const f of ['back.log', 'discord.log', 'summary']) rmSync(join(box, f), { force: true });
        writeFileSync(join(box, 'step.sh'), stepText('rollback'));
        const r = spawnSync('bash', ['-e', join(box, 'step.sh')], { encoding: 'utf8', env: { ...process.env, PATH: `${join(box, 'bin')}:${process.env.PATH}`, RUNNER_TEMP: box, GITHUB_STEP_SUMMARY: join(box, 'summary'), RETRY_WAIT: '0',
          SHA: 'mine', PREV_ID: 'before', PREV_URL: 'https://prev.example', PREV_PAGE: page, RUN_URL: 'https://run.example/1', CLOUDFLARE_API_TOKEN: 't', CLOUDFLARE_ACCOUNT_ID: 'a', DISCORD_WEBHOOK: '',
          LIVE_ID: 'new', LIVE_SHA: 'mine', BACK_OK: 'true', FN_CODE: '405', FN_BODY: '', PAGE_CODE: '200', PAGE_BODY: page, ...env } });
        const file = (f: string) => existsSync(join(box, f)) ? readFileSync(join(box, f), 'utf8') : '';
        return { code: r.status, back: file('back.log').split('\n').filter(Boolean), discord: file('discord.log'), said: file('summary'), err: r.stderr };
      };
      const gone = run({ DISCORD_WEBHOOK: 'https://discord.example/x' });
      expect(gone.code, gone.err).toBe(0);
      expect(gone.back).toEqual(['https://api.cloudflare.com/client/v4/accounts/a/pages/projects/micromobilityrentals/deployments/before/rollback']);
      expect(gone.said).toContain('the version before it is live again');
      expect(JSON.parse(gone.discord).content).toContain('https://run.example/1');
      expect(run({ FN_CODE: '200', FN_BODY: '{"ok":false}', PAGE_CODE: '500', PAGE_BODY: '' }).back).toHaveLength(1);

      const none = (env: Record<string, string>) => { const r = run(env); expect(r.back, JSON.stringify(env)).toEqual([]); expect(r.discord).toBe(''); return r; };
      expect(none({ FN_CODE: '200', FN_BODY: '{"ok":false}' }).said).toContain('looks good');
      expect(none({ FN_CODE: '000', PAGE_CODE: '000', PAGE_BODY: '' }).said).toContain('looks unsure'); // the runner's own network
      expect(none({ FN_CODE: '403', PAGE_CODE: '403', PAGE_BODY: '' }).said).toContain('looks unsure'); // a check meant for robots
      for (const [k, v] of [['LIVE_SHA', 'other'], ['LIVE_ID', 'before'], ['PREV_ID', ''], ['PREV_PAGE', 'nothing']]) expect(none({ [k]: v }).code).toBe(1);
      expect(run({ BACK_OK: 'false' }).said).toContain('refused the way back');
    } finally { rmSync(box, { recursive: true, force: true }); }
  });

  test('the list of failed and flaky tests is short lines, whatever the titles hold', () => {
    const box = mkdtempSync(join(tmpdir(), 'mm-sum-'));
    try {
      const spec = (title: string, status: string) => ({ title, file: 'a.spec.ts', line: 3, tests: [{ status, projectName: 'mobile', results: [{}, {}] }] });
      writeFileSync(join(box, 'r.json'), JSON.stringify({ suites: [{ specs: [spec('fine', 'expected')], suites: [{ specs: [spec('x'.repeat(5000), 'flaky'), spec('broken', 'unexpected')] }] }] }));
      const r = spawnSync('node', [join(ROOT, 'scripts/ci-test-summary.mjs'), join(box, 'r.json'), 'late'], { encoding: 'utf8', env: { ...process.env, GITHUB_STEP_SUMMARY: join(box, 's.md') } });
      expect(r.stdout).toContain('### late: 3 run, 1 failed, 1 flaky');
      expect(r.stdout).toContain('- `a.spec.ts:3 broken [mobile, 2 attempt(s)]`');
      expect(Math.max(...r.stdout.split('\n').map((l) => l.length))).toBeLessThan(300);
      expect(readFileSync(join(box, 's.md'), 'utf8')).toContain('1 flaky');
    } finally { rmSync(box, { recursive: true, force: true }); }
  });

  test('the nightly clock: 23:30 Saudi time today, and on the last day of the month', () => {
    const at = (want: string, now: string) => new Date(Date.parse(now) + shiftFor(want, Date.parse(now))).toISOString();
    expect(at('late', '2026-12-25T23:17:00Z')).toBe('2026-12-26T20:30:00.000Z'); // already the 26th in Riyadh
    expect(at('month-end', '2027-02-03T10:00:00Z')).toBe('2027-02-28T20:30:00.000Z');
    expect(at('month-end', '2026-12-31T22:00:00Z')).toBe('2027-01-31T20:30:00.000Z');
    expect(at('2027-03-01T00:00:00+03:00', '2026-12-25T10:00:00Z')).toBe('2027-02-28T21:00:00.000Z');
    expect(() => shiftFor('soon', 0)).toThrow('NIGHTLY_CLOCK');
  });
});

type Ev = { name: string; file: string; kind: string };
test.describe('@build the migration checks', () => {
  test.beforeEach(() => { test.skip(test.info().project.name !== 'chromium', 'no browser in it'); });
  const load = async () => ({
    ...await import('../scripts/sql-functions.mjs' as string) as { functionEvents(files: string[], read: (f: string) => string): Ev[] },
    ...await import('../scripts/check-function-attributes.mjs' as string) as { attributeProblems(e: Ev[], allow?: object): { bad: string[]; count: number } },
    ...await import('../scripts/check-migrations.mjs' as string) as { nameProblems(f: string[]): string[]; orderProblems(f: string[], main: string[], read: (f: string) => string): string[]; tokenProblems(e: Ev[], allow?: object): string[] },
  });
  const DEF = `create or replace function public.book(p_id text, p_token text default null) returns text language plpgsql security definer set search_path = public as $$ begin if not _cust_token_ok(p_id, p_token) then raise exception 'x; y'; end if; end $$;\nrevoke all on function public.book(text, text) from public;`;

  test('a rebuilt function that lost its attributes is refused, and one that kept them passes', async () => {
    const m = await load();
    const run = (...sql: string[]) => { const files = sql.map((_, i) => `f${i}.sql`); return m.functionEvents(files, (f) => sql[Number(f[1])]); };
    const bad = (...sql: string[]) => m.attributeProblems(run(...sql)).bad;
    expect(bad(DEF, DEF)).toEqual([]);
    expect(bad(DEF, 'CREATE OR REPLACE FUNCTION book(p_id text) RETURNS text LANGUAGE sql AS $_$ select 1 $_$;')[0]).toContain('without SECURITY DEFINER');
    expect(bad(DEF, `create or replace function public.book(p_id text) returns text language sql as $$ select 1 $$ security definer;`)[0]).toContain('no "set search_path"');
    expect(bad(DEF, 'drop function public.book(text, text);' + DEF.split('\n')[0])[0]).toContain('does not revoke that');
    // put back in a line of its own, and a definition that is only a comment or a text
    expect(bad(DEF, 'create or replace function book(p_id text) returns text language sql as $$ select 1 $$; alter function public.book(text) security definer set search_path = public;')).toEqual([]);
    expect(bad(DEF, "-- create or replace function book() returns int language sql as 'x';\nselect 'create or replace function book() returns int';")).toEqual([]);
  });

  test('a token nobody checks, a number twice, a file numbered before the newest on main', async () => {
    const m = await load();
    const token = (sql: string) => m.tokenProblems(m.functionEvents(['a.sql'], () => sql));
    expect(token(DEF + 'create function mine(p_id text, p_token text) returns text language sql as $$ select book(p_id, p_token) $$;')).toEqual([]);
    expect(token('create function mine(p_id text, p_token text) returns text language sql as $$ select name from customers where id = p_id $$;')[0]).toContain('never checks it');
    expect(m.nameProblems(['20270101000000_a.sql', '20270101000000_b.sql', '2027_c.sql'])).toHaveLength(2);
    const order = (text: string) => m.orderProblems(['20270101000000_a.sql', '20270103000000_c.sql', '20270102000000_b.sql'], ['20270101000000_a.sql', '20270103000000_c.sql'], () => text);
    expect(order('begin;')[0]).toContain('main already has 20270103000000_c.sql');
    expect(order('-- number below main: applied on both databases already\nbegin;')).toEqual([]);
  });
});

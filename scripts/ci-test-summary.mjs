// The run's failed tests and its flaky ones (failed, then passed on a retry) as one list, from Playwright's JSON report:
// printed, as warnings on the run, and in the job summary. Run by the report job of .github/workflows/ci.yml and nightly.yml.
// Run: node scripts/ci-test-summary.mjs <report.json> [heading]
// Every line is cut short: a very long line hangs the runner's log.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const [file, heading = 'Tests'] = process.argv.slice(2);
if (!file || !existsSync(file)) { console.log('no report file: the run did not get as far as the reporter'); process.exit(0); }
const run = JSON.parse(readFileSync(file, 'utf8'));
const clean = (s) => String(s).replace(/[\r\n`|]+/g, ' ').slice(0, 240);
const lists = { unexpected: [], flaky: [] };
let total = 0;
(function walk(suite) {
  for (const s of suite.suites || []) walk(s);
  for (const spec of suite.specs || []) for (const t of spec.tests || []) {
    total++;
    if (lists[t.status]) lists[t.status].push(clean(`${spec.file}:${spec.line} ${spec.title} [${t.projectName}, ${t.results.length} attempt(s)]`));
  }
})(run);
const out = [`### ${clean(heading)}: ${total} run, ${lists.unexpected.length} failed, ${lists.flaky.length} flaky`];
for (const [status, word] of [['unexpected', 'Failed'], ['flaky', 'Flaky (passed on a retry)']]) {
  const l = lists[status].sort();
  if (!l.length) continue;
  out.push('', `${word}:`, ...l.slice(0, 200).map((x) => `- \`${x}\``));
  if (l.length > 200) out.push(`- and ${l.length - 200} more`);
}
console.log(out.join('\n'));
for (const x of lists.flaky.slice(0, 50)) console.log(`::warning::flaky: ${x}`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, out.join('\n') + '\n\n');

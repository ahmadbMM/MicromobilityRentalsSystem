// AGENTS.md holds the rules that hold everywhere, and an index; what one feature needs is in docs/features/<name>.md
// (2026-12-25: it had grown to 853 KB, more than a session can read beside the code, so its rules were applied unevenly).
//   node scripts/split-agents.mjs           moves every "## " section of AGENTS.md that is not in KEEP to its file, and writes the
//                                           index again. Run it after a merge that brings sections into AGENTS.md; safe to run twice.
//   node scripts/split-agents.mjs --check   (npm run lint) fails when AGENTS.md is over LIMIT_KB, or when the index names no such file
// A new feature: write its section in the file it belongs to (or a new one), then run this for the index.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.AGENTS_ROOT || fileURLToPath(new URL('../', import.meta.url));
const DOCS = 'docs/features', LIMIT_KB = 60;
const INDEX = '## Features: read the file before you touch the feature';
// The sections that stay, by how their title starts.
const KEEP = ['⚠️ The #1 rule', 'Layout', 'Backend / Supabase', 'Workflow', 'Build checks', 'Do not expose internal files', 'Traps in the one-file app',
  'A refused write is said', 'Handlers live in attributes', 'No Google or Apple sign-in', 'No bar when an action is done', 'No ID or Iqama numbers'];
// Where the others go: the first line that matches the title. A title nothing matches goes to more.md.
const TO = [
  ['staff-round-s10', /^Staff round s10/], ['race-results', /^Race results/], ['reports', /\breports?\b(?! \(2026-12-09, items)|Bike types and prices/i],
  ['wallet', /wallet pass|^The wallet\b|Wallet passes/i], ['tags', /\btags?\b(?! \(2026-12-06, migration 20261206230000)|VVIP|five tag chips/i],
  ['petromin', /Petromin/], ['badges', /^Badge|^Titles/], ['breakfast', /breakfast/i], ['saturday-ride', /Saturday|WhatsApp announcements/],
  ['volunteers', /volunteer/i], ['waitlist', /waitlist/i], ['surveys', /^Surveys/], ['care-and-safety', /^Care|Safety feedback|Low rating|^Help and|Testimonials|Last feedback/],
  ['store', /\bstore\b|Store,|KAUST collection|Merch page|Custom bikes|Vendors/i], ['lockers', /^Lockers/],
  ['events', /^Run for Her|^Victory Lap|^DEFE|Marathon|^Yoga|KAUST Triathlon|Tee Painting|Wednesday Community|^Friday Ride|Farm House|T100|^Featured|Blood Donation|Arena Heros|Build-up plan|Ramadan|birthday week|Distance leaderboards|^About this event|collection areas/],
  ['community', /Community|Mentorship|^Ask\b|interests|Suggest a ride|Club calendar|Helper path|Members book first|Competing in a sport/],
  ['applications', /^Applications|A Customer button on every application/], ['people', /^People|Tidy answers|Flag every field|Customer activity|Deleting an account|Personal data hidden|Blood type|emergency contact|New nationalities|Accounts and Members/],
  ['team', /^Team|^ID badges|Bike crew|Door role|First names only|Access hours|Work check-in|^Forgot password|Tonight's crew/],
  ['sessions', /^Sessions|^Closing one bike type|bike type|Few spots|^Full,|^Cancel session|theme per session|event's colours|Gravel|session without bikes/i],
  ['staff-bookings', /^Bookings|check-in|roster|calling screen|^Move N|New since you|Late arrivals|Lost and found|^Booking card|code a booking used|On the house|Staff comments|^The week on/i],
  ['staff-panel', /staff panel|staff half|staff round|Staff UI|simple phone view|Desk speed|request lane|^Home\b|^Addresses|^Staff /i],
  ['rider-pages', /ticket|My Bookings|customer system|template|Rider|Reserve research|rating page|account page|My records|^Referrals|Bookings page|customer features|Experiences|Invite to a session|Ride reminders/i],
];
const START = '<!-- index: scripts/split-agents.mjs -->', END = '<!-- /index -->';

/** The text before the first "## ", then each "## " section whole. A "## " inside a code fence is not a heading. */
export function sections(md) {
  const out = [{ title: '', text: [] }];
  let fence = false;
  for (const line of md.split('\n')) {
    if (/^\s*```/.test(line)) fence = !fence;
    if (!fence && line.startsWith('## ')) out.push({ title: line.slice(3).trim(), text: [] });
    out[out.length - 1].text.push(line);
  }
  return out.map((s) => ({ title: s.title, text: s.text.join('\n').trim() }));
}
export const fileFor = (title) => (TO.find(([, re]) => re.test(title)) || ['more'])[0];

const at = (f) => `${ROOT}/${f}`;
if (process.argv[1] && fileURLToPath(import.meta.url).endsWith('/split-agents.mjs') && process.argv[1].endsWith('split-agents.mjs')) {
  const md = readFileSync(at('AGENTS.md'), 'utf8');
  if (process.argv.includes('--check')) {
    const kb = Buffer.byteLength(md) / 1024, bad = [];
    if (kb > LIMIT_KB) bad.push(`AGENTS.md is ${kb.toFixed(0)} KB (at most ${LIMIT_KB}): put what one feature needs in ${DOCS}/, or run node scripts/split-agents.mjs`);
    for (const [, f] of md.matchAll(/\]\((docs\/features\/[\w-]+\.md)\)/g)) if (!existsSync(at(f))) bad.push(`AGENTS.md names ${f}, which is not there`);
    if (bad.length) { console.error(`split-agents: ${bad.join('\n  ')}`); process.exit(1); }
    console.log(`split-agents: AGENTS.md ${kb.toFixed(0)} KB of ${LIMIT_KB}`);
  } else {
    mkdirSync(at(DOCS), { recursive: true });
    const [intro, ...rest] = sections(md), stay = [], moved = {};
    for (const s of rest) {
      if (s.title === INDEX.slice(3)) continue; // written again below
      if (KEEP.some((k) => s.title.startsWith(k))) stay.push(s.text); else (moved[fileFor(s.title)] ||= []).push(s);
    }
    let n = 0;
    for (const [f, list] of Object.entries(moved)) {
      const p = at(`${DOCS}/${f}.md`), old = existsSync(p) ? readFileSync(p, 'utf8') : `# ${f[0].toUpperCase()}${f.slice(1).replace(/-/g, ' ')}\n`;
      const parts = sections(old);
      // a section that is there already is replaced by the one that came in (a merge brings the newer text)
      for (const s of list) { const i = parts.findIndex((x) => x.title === s.title); if (i > 0) parts[i] = s; else parts.push(s); n++; }
      writeFileSync(p, parts.map((x) => x.text).join('\n\n') + '\n');
    }
    const index = readdirSync(at(DOCS)).filter((f) => f.endsWith('.md')).sort().map((f) => {
      const titles = sections(readFileSync(at(`${DOCS}/${f}`), 'utf8')).slice(1).map((s) => s.title.replace(/\s*\([^()]*(20\d\d|migration)[^()]*\)/g, ''));
      return `- [${f.slice(0, -3)}](${DOCS}/${f}): ${titles.join('; ')}`;
    });
    writeFileSync(at('AGENTS.md'), [intro.text, INDEX + '\n\nEach file holds what one part of the app does, why, and what must not break. Read the one you are about to change, and write what you\nchange there, not here; then run `node scripts/split-agents.mjs` for this list. "See ... below" in a section may mean another file: search\n`docs/features`.\n\n' + START + '\n' + index.join('\n') + '\n' + END, ...stay].join('\n\n') + '\n');
    console.log(`split-agents: ${n} section(s) moved to ${DOCS}/`);
  }
}

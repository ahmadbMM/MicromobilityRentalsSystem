// .well-known/security.txt (RFC 9116) must say when it runs out, and a file past that date is worth nothing. This fails
// (npm run lint) under 30 days from it, so a push says so in time: look at the Contact page, then move Expires on a year.
// Run: node scripts/check-security-txt.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const DAY = 864e5, MIN_DAYS = 30, MAX_DAYS = 398; // a year ahead, as the RFC recommends, with a month to spare
export function problems(text, origin, now = Date.now()) {
  const of = (k) => [...text.matchAll(new RegExp(`^${k}: *(.*)$`, 'gim'))].map((m) => m[1].trim());
  const bad = [], contact = of('Contact'), expires = of('Expires'), at = Date.parse(expires[0] || '');
  if (!contact.length || contact.some((c) => !/^https:\/\//.test(c))) bad.push('Contact must be an https address');
  if (expires.length !== 1 || Number.isNaN(at)) bad.push('one Expires line with a date is needed');
  else if (at - now < MIN_DAYS * DAY) bad.push(`it expires on ${expires[0]}, under ${MIN_DAYS} days away: check the Contact page and move Expires on a year`);
  else if (at - now > MAX_DAYS * DAY) bad.push(`Expires (${expires[0]}) is more than a year ahead`);
  if (of('Canonical')[0] !== `${origin}/.well-known/security.txt`) bad.push(`Canonical must be ${origin}/.well-known/security.txt (site.config.json)`);
  if (of('Preferred-Languages')[0] !== 'en, ar') bad.push('Preferred-Languages must be en, ar');
  return bad;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const bad = problems(read('.well-known/security.txt'), JSON.parse(read('site.config.json')).origin);
  if (bad.length) { console.error(`check-security-txt: ${bad.join('; ')}`); process.exit(1); }
  console.log('check-security-txt: .well-known/security.txt is in date');
}

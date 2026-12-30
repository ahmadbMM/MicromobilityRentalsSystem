// The Arabic a rider reads speaks to women and men alike (the owner, 25 December 2026): a button names the action
// (حجز، حفظ، إرسال), a request uses يُرجى, and a text never describes the reader in the masculine (أنت مسجّل). One thing has
// one name on every page. This file finds what slips back in; scripts/build-html.mjs calls it and WARNS, it stops nothing.
//
// What it reads: the words a rider's page carries (lang/ar.json, as the build writes it), the hand-written lazy pages
// (member-hub.js, rider-results.js ...), the Wallet pass, the calendar file and the Google pass.
// What it looks for: see COMMANDS, STARTS, SPOKEN_TO and TERMS below. Marks (shadda, tanween ...) are ignored.
//
// A warning names the key or the file, and the word. Then: write it as a noun or with يُرجى; or, when the word is right,
// add the key to STAFF_KEYS (a word only staff read, that happens to ride with the rider's page), or the exact text to
// ALLOW with its reason. By hand, after a build: node scripts/check-arabic.mjs
import { readFileSync, existsSync } from 'node:fs';

const bare = (s) => String(s).replace(/[\u064B-\u0652\u0670\u0640\u2060\u200E\u200F]/g, '');
const list = (s) => s.trim().split(/\s+/).map(bare);

// A command and nothing else, wherever it stands: no noun, no past tense is written like this.
const COMMANDS = list(`احجز احجزي اختر اختاري أدخل ادخل اكتب اضغط افتح أضف اضف ارفع ادفع احضر اقرأ اطلب ابحث اركب اسأل أنشئ ابدأ
  اعرض أظهر أجب احفظ اذهب ادع اسحب انقر امسح انسخ ألغ اترك استأجر احمل ارسم اجر امش اربط اشتر ارتد ابق استعرض اسمح اعثر اعثروا اضبط
  أعد احذف أزل ارجع انظر اتبع حاول`);
// Written like a past tense (سجّل الفريق) or a noun: a command only where a sentence, or its next step, begins.
const STARTS = list(`راجع حدد قدم شارك ساعد تحقق تأكد تذكر تواصل تعال راسلنا اتصل حول وافق فعل خذ قل كن نم أكد جرب انضم أرسل أحضر استلم
  استخدم انتظر أكمل أخبر أخبرنا أبلغ أرفق انتقل التزم احتفل استمتع اقترح قيم شاهد تابع تابعنا قارن حافظ تناول تجنب افحص انشر أصلح`);
// The same letters are an everyday noun or "un-" (غير، سجل، علم): a command only when it is written with its shadda.
const DOUBLED = list('حدث غير سجل صحح علم حمل سلم تبرع تطوع عدل');
// The reader described, or asked, in the masculine.
const SPOKEN_TO = [
  /(?:^|\s)أنت (?:غير )?(?:متصل|مسجل|مشترك|متأكد|مستعد|عضو|مدعو|جاهز)/,
  /(?:^|\s)إبقائي (?:مسجلا|متصلا)/,
  /(?:^|\s)لست (?:عضوا|مسجلا|متأكدا|مستعدا)/,
  /(?:^|\s)هل (?:تريد|ترغب|تود|تحتاج|تستطيع|تعرف|تسكن|ستحضر|تنافس|تركب|تملك|تسمح|أنت)(?=[\s؟])/,
  /(?:^|\s)(?:لم|لن|لا) (?:تتمكن|تستطيع|تستطع|تقدر) من/,
  /(?:^|\s)لا (?:تستطيع|تنس|تنسه|تنسى|تضع|تترك|تستخدم|تتردد|تقلق|تغلق|تركب|تدخل|تكتب|تتوقف|تتبع|تجعل|تضغط)(?=[\s؟.،]|$)/,
  /(?:^|\s)(?:الرجاء|رجاء|من فضلك)(?=\s|[.،]|$)/,
];
// One name for one thing. [what must not come back, what is written instead]
const TERMS = [
  [/الخريطة الحية/, 'الخريطة المباشرة'],
  [/بيانات الراكب(?!\S)/, 'بيانات المشاركين'],
  [/(?:^|\s)الركاب(?!\S)/, 'المشاركون'],
  [/المقاعد محدودة/, 'الأماكن محدودة'],
  [/طريق كربون/, 'طريق (كربون)'],
  [/الفطور/, 'الإفطار'],
  [/رقم (?:ال)?هاتف/, 'رقم الجوال'],
  [/[\u0621-\u064A][^A-Za-z]*(?<![\w./@])MicroMobility(?![\w.])|(?<![\w./@])MicroMobility(?![\w.])[^A-Za-z]*[\u0621-\u064A]/, 'مايكروموبيليتي'],
  [/[\u0621-\u064A].*WhatsApp|WhatsApp.*[\u0621-\u064A]/, 'واتساب'],
  [/\d\s?km(?![\w/])/, 'كم'],
];

// Words only staff read that ride with the rider's page (the desk, the bell, the search, the queue of changes sent later).
const STAFF_KEYS = /^(?:dep[A-Z]|dash|nti?[A-Z]|gs[A-Z]|dq[A-Z]|bk(?:Bulk|Person|Tag|Year)|errBike(?:Number|Frame)|errWrite|errStock|errStorage|fixDup|fixDlg|fixBulk|flg|tm[A-Z]|toast(?:Undo|Bike|Session|Reopened)|drawer|dna|daySheet|sr3mErr|opChange|nfcSent|mbFullStaff|ridersSearch|amSearch|staffPwd|a11yStaff|pageTitleStaff|unsent|offlineBannerStaff|s13|errChangedElsewhere|syncNeedPin|syncNow|payOnline|pinRequired|chsBySelf|pmVisPaid|dntRider|dntSt|cap[A-Z]|giveBike)/;
// The waiver and the consents keep the text that was agreed to.
const LEGAL_KEYS = /(?:[wW]aiver(?:Body|Agree|Title)|ShAgree|rshAgree|^privacyAck|^ktMust|^t1Must)/;
// Texts that look like a fault and are not. [how the text begins, why]
const ALLOW = [
  ['زمنك', 'your time, a noun'],
  ['تحقق الهدف', 'the goal was reached: a past tense, the name of the badge'],
  ['تحقق سريع', 'a quick check, a noun'],
  ['ابحث بالاسم أو الجوال', 'the staff search of the leaderboard'],
];

// After one of these the verb tells what somebody did: أكمل صديق, انضم شريكك, أدخلها الفريق.
const DOER = '(?!\\s(?:فريقنا|الفريق|فريق|صديق|شريكك|شريك|أحد|ثلاثة|خمسة|\\{))';
const START = '(?:^|[.؟!:؛،\\n«(>]\\s*(?:و|ف|ثم )?|\\sثم )';
const TAIL = `(?:ها|ه|هم|هما|ني)?(?![\\u0621-\\u064A])${DOER}`;
const RE_ANY = new RegExp(`(?:^|[^\\u0621-\\u064A])(?:و|ف)?(${COMMANDS.join('|')})${TAIL}`);
const RE_START = new RegExp(`${START}(${STARTS.join('|')})${TAIL}`);
// Read with the marks: the shadda (\u0651) after the letter before the last. The passive (أُرسل، سُجّل) is not a command.
const RE_DOUBLED = new RegExp(`${START}(${DOUBLED.map((w) => `${w.slice(0, -1)}[\\u064B-\\u0650]?\\u0651[\\u064B-\\u0650]?${w.slice(-1)}`).join('|')})[\\u064B-\\u0652]*${TAIL}`);
const PASSIVE = /(^|[^\u0621-\u064A])(?:است|[\u0621-\u064A])\u064F[\u0621-\u0652]*/g;

/** What is wrong with one Arabic text: a list of short reasons, empty when it is fine. */
export function arabicFaults(text) {
  const s = bare(text);
  if (!/[\u0621-\u064A]/.test(s) || ALLOW.some(([a]) => s.startsWith(bare(a)))) return [];
  const out = [];
  const act = bare(String(text).replace(PASSIVE, '$1-')); // a passive is said about a thing, never to the reader
  const c = RE_ANY.exec(act) || RE_START.exec(act) || RE_DOUBLED.exec(String(text));
  if (c) out.push(`speaks to a man: ${c[1]}`);
  for (const re of SPOKEN_TO) { const m = re.exec(s); if (m) { out.push(`speaks to a man: ${m[0].trim()}`); break; } }
  for (const [re, instead] of TERMS) if (re.test(s)) out.push(`write ${instead}`);
  return out;
}

/** The Arabic texts of a hand-written page: every string with Arabic letters and none of Urdu's own. */
export function arabicStrings(code) {
  const out = [];
  for (const l of code.split('\n')) {
    if (/^\s*\/\//.test(l)) continue;
    for (const m of l.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g)) {
      const s = m[1] ?? m[2];
      if (/[\u0621-\u064A]/.test(s) && !/[ہگےیٹںھڑڈکپچۓ]/.test(s)) out.push(s);
    }
  }
  return out;
}

/** @returns {string[]} one line for each fault, `words` being {key: Arabic} and `files` {name: code}. */
export function checkArabic(words, files) {
  const out = [];
  for (const [k, v] of Object.entries(words)) {
    if (STAFF_KEYS.test(k) || LEGAL_KEYS.test(k)) continue;
    for (const f of arabicFaults(v)) out.push(`${k}: ${f}`);
  }
  for (const [name, code] of Object.entries(files)) {
    for (const s of new Set(arabicStrings(code))) for (const f of arabicFaults(s)) out.push(`${name} "${s.slice(0, 60)}": ${f}`);
  }
  return out;
}

export const ARABIC_FILES = ['member-hub.js', 'member-ask.js', 'rider-help.js', 'rider-merch.js', 'rider-results.js', 'rider-safety.js',
  'rider-survey.js', 'rider-testimonial.js', 'rider-updates.js', 'route-page.js', 'distance-board.js', 'learn-ladder.js', 'helper-path.js',
  'company-challenge.js', 'badge-share.js', 'lap-page.js', 'calendar-feed.js', 'bike-report.js', 'scripts/wallet/pass-i18n.js',
  'functions/api/ics.js', 'functions/api/google-wallet.js'];

/** The check over the repo: the words as the build wrote them, and the pages beside the app. */
export function arabicReport(words, root = new URL('../', import.meta.url)) {
  const files = {};
  for (const f of ARABIC_FILES) { const u = new URL(f, root); if (existsSync(u)) files[f] = readFileSync(u, 'utf8'); }
  return checkArabic(words, files);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const rows = arabicReport(JSON.parse(readFileSync(process.argv[2] || new URL('../lang/ar.json', import.meta.url), 'utf8')));
  console.log(rows.length ? rows.join('\n') : 'check-arabic: OK');
}

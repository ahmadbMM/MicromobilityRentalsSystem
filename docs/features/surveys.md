# Surveys

## Surveys (2026-12-08, migration 20261208100000)

The user, 2026-12-07: "create a new survey section in the staff website to ask customers and all accounts to fill them ...
i want it to be featured the same way the new collection is featured and show a skippable pop up the first time it shows
for the customers, the survey i am gonna give you is going to include 2 different versions one for community members and
the other for the rest, i want you to visualize the results as much as possible and make me able to edit and customize and
control the survey and its settings as much as possible". A general survey engine: nothing is seeded, staff write each one.

- **Stored.** `surveys` (staff read with `_staff_mod('surveys')`, write with its edit right, through RLS): `status`
  draft/open/closed, `featured` (one at a time: the trigger `_surveys_touch` takes the mark off the others, and sets
  `updated_at`, `created_by` and `closed_at` itself; the editor saves over the `updated_at` it read), `opens_at`,
  `closes_at`, `audience` all/members/others, `split` (false = one questionnaire, kept as `other`), `def` and `settings`.
  `survey_responses` (one per survey and account: `version`, partial/done, `answers`, `seg` = gender, nationality, age
  band, member, year joined as they were at the last save, `lang`, `secs`, `notice_v`, `consent_at`) and `survey_reach`
  (card seen, pop-up shown and how often, skipped, page opened): RLS on, nobody reads or writes them directly. Kept 3
  years (pg_cron `mm-survey-purge`, `_survey_purge`), as the Privacy Notice says: keep the two together.
- **`def`** (English and Arabic; an empty Arabic falls back to English, every other language reads English):
  `{title, intro, thanks, outcome, card:{kick,title,meta}, pop:{title,text}, versions:{member:{questions}, other:{questions}}}`.
  A question: `{id, type, label, help, required, options:[{id,label}], other, pnts, shuffle, max, min, lo, hi, labels,
  maxlen, show_if:{q, any|gte|lte}}`; types single, multi, dropdown, yesno, scale, nps, stars, text, long, number, rank,
  note. The same id in both versions is the same question. Option ids `other` and `pnts` are reserved (the Other text is
  the answer key `<id>:o`); a question id holds no colon. **Answers:** an option id, `'yes'|'no'`, a list of ids (rank:
  in order), a number, a string.
- **`settings`**: `popup`, `pop_when` (home | after_booking), `pop_again_days`, `card_after`, `signed_out`, `layout`
  (steps | page), `progress` (count | bar | off), `back`, `est_min`, `accent`, and on the server `anonymous` (staff never
  get who answered), `allow_edit`, `autosave`, `outcome_card`; `goal`, `min_n`, `warn_n` are the staff results' own.
- **The version** is the account's: `_survey_version` says member while it, or an account merged into it, holds an active
  `tag_saturday`. A merged account's sent sheet counts as the person's (`_survey_resp`).
- **Riders** (token-checked): `survey_public()` (anon; the newest featured survey open now: its words, how many
  questions and minutes per version, the pop-up's settings, never a question; else the newest closed survey whose result
  note is on, `closed:true` with `outcome`, for 30 days after it closed; else null), `customer_survey_mine` (state new /
  partial / done, eligible, version, `pop_n`), `customer_survey(p_id, p_token, p_survey)` (the account's version's
  questions and its answers; null = the featured one, a number = any open survey, which is how a link works; refuses
  `signin`, `none`, `closed`, `audience`), `customer_survey_mark` (seen | pop | skip | open) and
  `customer_survey_save(…, p_answers, p_done, p_lang, p_secs, p_notice)`: keeps only the version's questions, checks every
  value (`invalid` with `q`), drops what a `show_if` hides, on `p_done` asks for each required question on show
  (`required` with `q`); `done` once sent unless `allow_edit` (then only another send changes it); 60 saves an hour
  (`rate`). The three reads, and staff's two, are in `_READ_RPC`.
- **The card and the pop-up** (app.src.html `_svy*`, keys `svy*`, styles `.svy-*` after the collection's): the landing reads
  `survey_public` once a load and `customer_survey_mine` per account (`_svyPubLoad`). A survey still to answer (new or begun) is the
  FIRST thing on the home, above the T100 countdown: `_svyLandHtml`, a large card filled with the survey's colour with its
  own Start / Continue button (`.svy-land > .svy-card.svy-feat`; the user, 2026-12-24: "put the survey on top of the t100
  countdown make it so featured"). Answered or closed, it is the quiet `_svyCardHtml` in the For you row. Signed-in
  accounts only, never on the sign-in page (2026-12-22). Nothing for an account outside the audience or one that has answered (`card_after`: a quiet Thank you);
  Continue on a kept answer; "You said, we did" with the note for a closed one. `_svyPopMaybe` shows the centred pop-up
  once per person and survey (localStorage `mm_survey_pop:<survey>:<account|device>` = `{n, at}`, read with the server's
  `pop_n`/`pop_at`; `pop_again_days` once more, twice in all), on the home or, with `pop_when` after_booking, on "You're
  booked" (`_svyPopMaybe('booked')`). Skipped by the X, the backdrop, Escape or Not now. **Never two at once:** it waits
  while any backdrop is drawn (asked of its boxes: a fixed backdrop has no `offsetParent`) or the collection's page is
  open, and `_mchPopMaybe` waits on `_svyUp()`; the one that waited shows at the next paint of the home. Signed out, Start
  leads to sign-in and `S._svyAfter` brings the survey back (`_svyAfterMaybe`). Never on the staff host.
- **The address** `/survey` (the featured one) and `/survey/<id>` (`SURVEY_PATH`, `_parsePath` -> `{root, survey}`; in
  `APP_ROUTE` of the middleware, the worker and serve.mjs): the start page with the survey open over it.
- **The page** (`rider-survey.js`, `SVY_V`, deps `window._svyDeps`, its own names `_svp*`, words in eleven languages in
  `SVY_T`): the intro with the consent line (linked to the account, or without the name when `anonymous`; optional; the
  Privacy Notice) and Start; one question a screen (`steps`: the focus goes to the question's heading, a one-pick tap
  moves on by itself except on the last screen, Next / Back / a quiet Skip on an optional one, "2 of 6" or a
  `<progress>` bar) or all on one page (`page`); a scale as numbered buttons with its end labels, mirrored by the page's
  direction (the stored value is the same), 0 to 10 in two rows on a phone, drawn stars, a ranking made by tapping and
  moved by up and down buttons, Other with its text, Prefer not to say (alone on a multi), `max` on a multi; a shuffled
  list in the same order for the same account every time. Answers are kept 0.9 s after the rider moves on and on close
  (`p_done` false); reopened, the page starts at the first question without an answer. Send, then the survey's thank-you.
  A sent survey reopened is read only, or Change my answers with `allow_edit`. Every refusal has its words (`SVY_ERR`).
  The staff section's Preview draws the same markup: keep the classes in step.
- **Staff**: the section id `surveys` (`staff_set_access` knows it; `_staff_role_mods` gives it to admin, manager and
  owner). `staff_survey_list()`, `staff_survey_results(p_survey)` (answers with `seg`; `customer_id`, `name`, `phone` null
  when anonymous; reach counts; eligible accounts per version), `staff_survey_response_delete(p_id)`,
  `staff_survey_clear(p_survey)`.
- Privacy Notice 2026-12-08 (no re-ask): a Survey answers row and a 3-year retention line, English and Arabic. The
  website's copy must be synced from it. Spec: `tests/survey.spec.ts` (`@customer:survey`, `@build`).
- Budget: customer half local 410.1 -> 412.9 KB (the card, the pop-up, the loader, the notice rows and the words).

## Surveys: the staff section (2026-12-08, migration 20261208100000)

The user, 2026-12-07: "create a new survey section in the staff website to ask customers and all accounts to fill them ...
i want you to visualize the results as much as possible and make me able to edit and customize and control the survey and
its settings as much as possible". The database and the riders' side are the section "Surveys" (builder A's); this is the
staff half.

- **Where.** `data-stab="surveys"`, `/surveys`, the rail's People group after Results (Testimonials is a People sub-view,
  not a rail entry), no rail number (`_svsRailSync` in the core only names it), part `staff-parts/surveys.js`
  (`STAFF_PARTS.surveys=['renderSurveys']`), its own section id: `ROLE_TABS` admin (all), manager and owner,
  `_staffSections`, `SECTION_KEY` (`svsTitle`, a core word), `STAFF_PATHS`, `GS_AKA`, `_bootStaffTab`, the three
  route lists (functions/_middleware.js, scripts/serve.mjs, service-worker.js), `tab-surveys` in check-staff-css. The
  icon is `_ART.clip` (a clipboard with ticks, set in `_fillNavIcons`). Names `_svs*`, keys `svs*` (all in the part's
  pack but `svsTitle`), classes `.svs-*`; state `S._svsS` (`{list, cur, res, pop}`). Read-only without
  `_editOk('surveys')`. `?survey=<id>[.texts|.settings|.results]` reopens a survey (`_svsAddr`).
- **The list** (`staff_survey_list`): a card per survey with its state (`_svsState`: Draft / Open / Scheduled = opens
  later / Closed = status or `closes_at` passed), Featured, dates, sent and unfinished answers, sent / seen, and
  `_svsSpark` (the row's `days`, last 30). New (Blank or a starter: `_svsTpl` nps / ride / pulse, EN + AR, one list),
  Duplicate (a draft copy, never featured), Delete (second tap; refused in the client while the survey holds answers:
  the database would cascade), Copy link (the booking app's `/survey/<id>`), Preview (the phone in a centred pop-up).
- **The editor.** The draft is `cur.d` (`_svsDraft(row)`: every text `{en, ar}`, settings over `SVS_SET`); `_svsClean`
  is what is written: each question with its own type's fields only, an option with no words dropped, a `show_if` kept
  only while it names an earlier question that can carry it. Save is ONE insert or one
  `update(...).eq('id').eq('updated_at', as read)`: no row back = a peer saved (`cur.peer`, the banner's "Load their
  version"; nothing written). The database's trigger owns `updated_at`, `created_by`, `closed_at`, unfeatures every
  other survey when one becomes featured (so Settings only SAYS which one is replaced) and keeps `settings.anonymous`
  on once a survey has an answer (the switch is locked then; the row the save returns is what the page keeps).
  `_draftReg('svs','surveys')` asks before leaving unsaved work. Question and option ids are random (`_svsId`, `q…` /
  `o…`), never one the survey holds or held while open; Duplicate makes new ids, Copy to the other version keeps the id
  (the same id in both versions is the same question in the results).
  - *Questions*: the Two versions switch (turning it on copies the one list to the members' side), a list per version,
    Copy all from the other version (second tap), per question: up, down, duplicate, copy across, delete (second tap),
    edit in place (type, label and help EN + AR, required, options with Other / shuffle / Prefer not to say / most
    picks, the scale's range presets, end labels and a label per point, text length, a number's bounds, Shown only
    if). A type change, a removed option or question, or a new range on a survey WITH answers asks first (`_svsWarn`).
    The type picker draws a miniature of each of the twelve types (`_svsMini`). Under the list, `_svsChecks`: advice
    that never blocks (over 7 questions, over 2 minutes, more than one required, an open question that is not last
    unless it follows the score, over 7 options unshuffled, a scale without labels, "and" in a label, a missing Arabic,
    a score with no why after it).
  - *Texts*: title, intro, thank-you, the card's three lines, the pop-up's two, the result note; placeholders are the
    app's default words (`SVS_PH`, a copy of the riders' `svy*` defaults: keep in step).
  - *Settings*: status (Open asks a second tap; `_svsMissing` lists what stops it: no title, no questions, an empty
    version that the audience needs, a choice with under two options), Featured, opens / closes (Riyadh time), the
    audience, and every `settings` key.
  - *The phone preview* (`_svsPvHtml`, beside Questions / Texts / Settings): as a member or everyone else, EN or AR,
    the survey screen by screen, the home card, the pop-up. It writes the SAME markup and classes as rider-survey.js
    (`.svy-box` and inside; `_svsPvQ` mirrors `_svpQHtml` / `_svpCtlHtml`) and is styled by the riders' own rules;
    only the home card's rules are rider-scoped, so `.svs-phone .svy-card` repeats them. The rider module is never
    loaded by the part; a change of the rider page's markup is made in both.
- **Results** (`staff_survey_results`, kept a minute; `_svsRows()` = the filters, then "Include unfinished answers" for
  everything a question draws). All maths are pure functions the spec reads: `_svsStat(q, rows, q2)` per type
  (choice: `base` leaves Prefer not to say out of every percentage, options sorted by count; multi: share of the
  people who answered; scale / stars / nps: distribution, mean, median, top and bottom two, nps's three groups and
  score; number: min / median / mean / max and `_svsHist`; rank: average place, best first; text: newest first and
  `_svsWords`, EN + AR stop words in `_svsStop`), `_svsTiles`, `_svsFunnel`, `_svsDays`, `_svsDrop`,
  `_svsGroups(rows, by, minN)` (largest first, the top eight nationalities, anything under `min_n` folded into one
  "too few" group), `_svsFilter`. Charts are CSS only: a bar is `--w` on the track (from zero), a column `--h`
  (`data-cssv`), the staff chart tokens `--ck-*` (one hue for a series; orange / grey / blue for below / middle /
  above, the strength as `--o`), a number on every bar and segment, a "Show numbers" table under each (`_svsNumT`),
  logical properties so Arabic mirrors. An agreement scale is a diverging bar centred on the midpoint (`_svsStack(segs,
  true)`: widths halved, a spacer first) or, with "Stacked to 100%", a full bar. "small sample" (`_svsSmall`) marks
  anything under `settings.warn_n` (30). Split by: auto (a question asked in both versions: members beside everyone
  else), none, version, gender, nationality, age, language (with the note that languages answer scales differently),
  member since; small multiples in the whole's option order. Filters behind the Filters button (`_fPanel('svsr')`).
  Answer sheets: the name opens the account (`openAccountHistory`), "Response #n" when anonymous; Open (the sheet),
  Delete (second tap, `staff_survey_response_delete`, logged), Clear all (type DELETE, `staff_survey_clear`, logged).
  Exports (`_can('export')`): CSV and Excel (`_vrbXlsx`: a row per sheet, a column per question, several picks "a; b",
  a Summary sheet), PDF (`_reportShell` rid `surveys`: the numbers only); names and mobiles only while the survey is
  not anonymous, on the personal-data line (`_piiExport`).
- **Results, four views (2026-12-24).** The user: "i want to be able to know each long answer's owner, and more features
  and try organize them and filter them and sort them in the best way possible". No database change: the sheets already
  carry `name` / `phone` unless the survey is anonymous. `rv.view` (`_svsView`, `.svs-views`): **Summary** (tiles, funnel,
  per day, Who answered = `_svsWhoCard`, drop-off), **Questions** (the cards; All / Choices / Scores / Written pills
  `rv.qk`, order `rv.qs`; Split by and Stacked to 100% show only here), **Written answers** (`_svsTxHtml`) and **Answer
  sheets**. The Filters button, Include unfinished, the exports and Refresh are on all four.
  - *The owner.* `_svsWhoB(r)`: the name and mobile (or "Response #n") as a button that opens that sheet; on every row
    of a text question's card, of "What Other said" (`st.otherR` beside `st.other`) and of Written answers.
  - *Written answers*: `_svsTxItems(row, rows)` = every text / long answer and every Other text, `{qid, qi, q, o, txt, r,
    at}`; `rv.tx` = the question picked, the search (answer, name, mobile), the order (`_svsTxSort`: newest, oldest,
    longest, shortest, name), the grouping (question / person / none), the words said most, 60 at a time; CSV of what
    is listed (`_svsTxCsv`), and a third Excel sheet.
  - *An answer on a chart filters everything*: an option's or a score's name on a question's own chart is a button
    (`_svsPick`, `rv.ans[question id]`, read by `_svsFilter`'s `f.ans`); the chips (`_svsAnsChips`) take it off. Who
    answered's group names set the Filters' own fields.
  - *Answer sheets*: `_svsPplList` (`rv.pp`: search over name, mobile and anything written, "Wrote an answer", the
    order; '' keeps the server's newest first), "n of m answered" (`_svsAnsCount`, questions a `show_if` hides not
    asked). The sheet pop-up: mobile, Open account (`_svsAcct`), gender / nationality / age / member since, Previous
    and Next over the list it was opened from.
  - Do not write `'x'+id` for a map key in this part (the language split reads it as a key prefix): the groups are Maps.
- **Traps met.** A top-level `const X=new Set(...)` (any call in an initialiser) stays in the CUSTOMER half: the stop
  words are a function (`_svsStop`). A class built from a variable (`svs-pop-${kind}`) keeps its CSS rule in app.css:
  the classes are spelled out in `SVS_POPC` / `SVS_SEGC` / `SVS_SC` / `SVS_ACCC`. `'n'+i` in a part is a key PREFIX to
  the language split: every staff key starting with n moved to the core (+5 KB) until it went.
- Spec: tests/staff-surveys.spec.ts (`@staff:surveys`).

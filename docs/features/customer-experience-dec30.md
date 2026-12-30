# The customer-experience round (30 December 2026)

The owner picked 107 of 111 options for the booking app and the website; this file holds what the app's half needs known. Migrations
20261231164000 (care), 161000 (My goal), 162000 (the workshop's transfer, the night's name) and 163000 (photo captions).

## Locked rides, the riders step and movement between screens

- Locked ride pop-up (_lkDraw, rider part locked): second button .lkr-open from _lkrOpen() (soonest bookable circuit night or open-to-all Experiences row, never a members' date, never one held / refused / waitlisted). _lkrOpenGo opens that ride's DATES with none chosen: selectEvent('jcc'), or S._evPass='community' + _hxGo(kind) for a ride open to all (not _featOpen: that picks the date). Trap: _lkOpen is the lockers'.
- Riders step (rider part riders): one box #rd-nx-0 holds _rdNxHtml(s), the first rider with a night from _rdNxNight(s,i): under the tiles for one rider (_rdRowHtml), after all the rows for a party (_rdRowsHtml), because a finished rider folds to a line. Only when the picked type's pill says Waitlist (_regPillWl, not _regTypeShut), no change in progress, no several dates; next night of the same kind with places for the whole form and each picked type (_capLeft). _rdNxGo moves there through _nightPick(id,false,false). setBikeType repaints it through the run way-in _rdNxPaint.
- The solo rider's link uses the key otherRider ('Another rider' / 'شخص آخر'); lkChange stays on folded riders. showBikes lists Kids for a rider past KIDS_MAX_CM with no Choose (kid flag).
- Date step: usualBtn is inside .reg-tools; natural flex wrap, so with the Several dates switch at phone width the List / Calendar switch drops under.
- Home rows: .hx-x-c::before is the words' own veil (86% of --kb, 56 px fade, 270deg in RTL), over .k-art, under the words.
- Steps bar: .mm-reg-foot .btn-secondary is a pill (the shape rule's comment in styles.css names the exception).
- Movement: _stpMove(back) (rider part locked, called only when S._lkOn): from Home, _regVT(false, noop) on the next frame, only with a user activation; back to Home the children of #land-events slide the other way, not when the popstate event says hasUAVisualTransition (the phone's own swipe). Trap: a spec that opens a page from Home and measures at once must emulate reduced motion.

## Home, the race card and one queue of pop-ups

- Home's next booking (_todayCardHtml): two named moments side by side from _sessTwo(sess) ([[word, hour],[word, hour]] or null; sessionTime builds its one line from the same function), the number in .land-today-n as a chip inside .land-today-top; a plain window keeps .land-today-t alone.
- T100 on Home: _t1CdParts() answers [first, second, daysStill] in whole minutes (days+hours, under 24 h hours+minutes), _t1Tick runs every 60 s and repaints only when the mode changes (data-t1m d/h/f) or the moment has come; the word t1CdS is gone.
- The race card folds (_t1Fold, _t1RowHtml): mark mm_t1op_<id> written by _t1Info ('1' read with registration open, '0' read while it said opens soon; '0' folds only until _t1On()); S._t1Op keeps the card whole for the visit and goLanding clears it (not set when the row itself is tapped); never folded for _t1Mine() or within 14 days of _t1At().
- One queue of pop-ups (_popq): order >= 40 is an EXTRA (40 fbp, 45 pls / bdg, 50 svy, 52 mch, 60 tst): one a visit (_popqOne, reset after 30 min hidden) and none on a ride day (_popqRideDay); _popqRun takes held extras out and their owners register again at each paint; an extra's open() may answer false. _popqLate(): while customer_session_news (S._newsW) or customer_race_news (S._rslP.busy, .at) is out, 8 s at most, extras stay in the queue. Trap: a new pop-up registered under 40 escapes both rules.
- The collection's and the survey's pop-ups: _mchPopWant / _svyPopWant decide, _mchPopShow / _svyPopShow draw (rider part pops, loaded by _popsLoad); _svyPopMaybe('booked') asks may(), fetches the part, asks may() again and only then takes the visit's one; held, with the first booking's pop-up due (S._fbpDue and _fbpHome()), with the next booking begun or without its file it writes mm_survey_pop:<survey>:<id>:w and the Home queue shows it later. S._popOnce is gone.
- Badge cheers go through _bdgCheerQ (Account) and _plsCheer(go) (Community badges); the old-comment ask through _tstAskCheck(go), whose day is counted only once the queue lets it run.
- Account dot: _accDotPaint (called by _commNavPaint and renderTopbarRight) puts .has-dot on [data-ctab=account], #bnav-account and the avatar, aria-label accDotLbl on the two tabs only (the avatar has its own words: its .sr-only prefix changes), while _inbN()>0 and Account is not open. Updates is row('updates','inbox'), first in Settings; the Notifications page no longer holds it (.inb-entry removed).
- Bookings: #mr-h-up gets .mr-h-off (1 px, clipped, still the jump target) when _mrJumpHtml drew links and there is an upcoming booking.
- Trap for specs: a due pop-up opens about half a second later than before (queue), so a 'no pop-up' check needs a wait on the queue (_POPQ.length===0) or 1500 ms.

## The ticket: moving, cancelling, called-off rides and the workshop transfer

- Rider name of a circuit night: _jccNm() (landJccCardTitle for riders, evJccName for staff), used by _evName and _evKindName; the place stays _venueName.
- Totals: _totLbl(sum, session) adds totVat when the sum is over 0, never on the Arena race. The side card's label is #reg-side-lbl: whatever writes #reg-side-sum writes it too.
- Called-off row: _cxOff / _cxOffHtml (rider part attend): cancel_reason session_cancelled, sessions.off_reason, _nextFree.
- Cancel dialog: showCancelReasonModal(id, why): first step lists dates (_crMvList, _rsListHtml, _crMoveTo), _crWhy opens the reasons; ticks are kept in S._crw.
- _rsListHtml is shared with the Move dialog: places first, then waitlist, each by date.
- Workshop transfer: _tkXferHtml in the ticket, _tpPayAsk on the tap (asks customer_vl_ticket 'buy' with no picture; false hides the block, S._tpNo).
- Type ran out: _tkTypeOutHtml (core rule), _tyoHtml / _tyoEdit (rider part waits; the other types leave out _regTypeHidden); website twin typesOut in lib/ticket-plus.ts.
- Trap: functions/api/ics.js FEED_WORDS.ride and the Wallet sources carry the night's name by hand; change them together.
- _mvHold(m, sel) makes what sel names inert for 600 ms (a timer, the specs freeze the clock) and focuses .modal-box: the Cancel dialog's first step (.cr-mvl, .cr-acts) and every draw of the Move list (.dk-rs-opt).
- _crMoveTo(to, el): S._crMvBusy (an object per move) while it runs (S._crBusy is the staff Care list's); closeCancelReasonModal() does nothing meanwhile, closeCancelReasonModal(1) (from closeRescheduleModal(1)) always closes.
- .cr-acts is sticky at the dialog's foot when #cr-mvl is there; the dialog then has no bottom padding of its own.
- _tpPayAsk: false from customer_vl_ticket asks customer_token_ok and reads the bookings again before S._tpNo; doLogout clears S._tpNo.
- Staff: _tpStCell (reference and chip) on the phone card and, through _ktRaceCell and _listCols().tp, in the Bookings table.
- Trap: the night's name also lives in push_words 'kind:jcc' (Updates page and notifications); it must follow landJccCardTitle.

## The ticket on a ride day

- Ticket round cx30 (2026-12-30), no migration, no new words. _tkLand(sid,how,any) scrolls Bookings to today's code (.tk-qr-big[data-s=session]) under the top bar; used by _goTodayTk, _tkShow(sid) (Home's card through _tkGo/_tkGrow, every tap, 'auto'; no code for that ride = top of the page) and setCustTab('myrides') once per account and day (S._tkDay, memory only); on >=1024 px it does not move a code already whole, and a cut one is scrolled inside .mr2-pane where the pane scrolls by itself (600 px high and up), else by the window.
- _dirBtnHtml(sess,v): with v the place's name is the link (class tk-venue tk-venue-a, aria-label 'Get directions: <place>'); the ticket's place line uses it unless opts.card, _meetHeld or AlUla without a map link. _dirPick (iPhone map choice) is in rider part place.
- Wallet: const _walH (Apple) leads .cu-tk-btns unless _today; Google's slot stays last (it is shown late, _gwWait).
- Rain: _rainTk sits after .tk-when (after .ticket-cols on the after-booking ticket); _rainDraw hides #rain-warn while S.custTab==='myrides' and #tab-myrides holds a .ticket-card:not(.wl-open)>.rain-warn-tk (a row opened in its place leaves the band); renderMyRides ends with _rainSync(1) and _mr2Pick calls it, so the band follows the tickets at once: anything new that swaps the ticket on Bookings must call it too.
- More: _TK_ACT.help -> _tkHelpGo(id) (rider part attend): S._rhM.text = '<ride> · <date>\n' + draft, S._rhM.pre = that line (rider-help.js refuses a message equal to it), _accOpen('help') empties a box that holds that line alone, setCustTab('account','help'), S._accFromMenu=1 so the page's Back is the browser's Back to Bookings.
- Traps: a part function named in a side file's comment stays in app.js; specs that list More's rows must include Help; never try the rain warning on a prod session.
- Specs: tests/cx30-ticket2.spec.ts, tests/rain-warning.spec.ts.

## My goal

- My goal (option 65, 2026-12-30): card on Account > Stats for every rider, drawn by rider part 'goal' (_glDraw, _glPaint, _glOpen, _glSave, _glRemove, _glEnds); the core holds only _glHostHtml and _glGo.
- State S._gl {id, at, busy, err, v, w}; S._glOff when the database has no customer_goal (no card). w counts writes as sent and as answered: _glLoad drops a read a write overtook. mm_gl on the phone = account id, holds the card's height; cleared at sign-out.
- Server: customer_goals, one row per account, no role reads it; customer_goal / customer_goal_set / customer_goal_clear over _goal_state (20261231161000).
- Counts with _goal_n: done AND (paid, free or own bike), the clause of _wpass_rides (owner's badge rule of 2 Oct), any kind, one per session, from the day the goal was set; sessions already counted that day are left out (base). Not _hub_n: that counts unpaid nights.
- A change keeps the first day and must stay above the sessions done (error 'low' with done). A goal found reached by customer_goal_set itself is answered as reached with its badge and is not replaced; one the card's own read found reached while Change stood open closes the pop-up on Save and sends nothing (_glSave).
- The first read that finds the number reached stamps it and gives badge goal_reached (held only, awarded_by 'system'); customer_goal therefore writes and must never go in _READ_RPC.
- The badge pop-up says Earned, never 'Given by the MicroMobility team'.
- Season end = the latest running hub_goals row of kind 'challenge' longer than 31 days (monthly templates and Ramadan are the same kind). The website's lib/goal.ts goalEnds must stay equal to _glEnds.
- Merge: _merge_more_spec row 65 moves the goal when the kept account has none. Trap: an archived or anonymised account loses its goal (trigger customers_goal_gone).

## A bike's own tag, the return desk's code and the safety form

- Bike tag for riders (58): _readCareLink (core) takes ?bikeproblem= off the address into sessionStorage cq_bike_tag ("<number>.<ms>", ".s" = signed in on arrival, 15 min); _btgLink (rider part selfci) waits for any pop-up, goes to Bookings once and calls _brpShow(id,{id,n}).
- Trap: S.dataLoaded is true from the phone's saved snapshot. "No ride" is decided only when S._qMine is the rider's id (this page read their bookings) and S._sessErr is false, in _btgLink and _dkrLink.
- The tag wins over the booking's assigned bike (a swap leaves the first bike's number on the booking): _brpShow and bike_report hold the same rule; when a booking of the party keeps the tag's bike, that one is chosen.
- Trap: Home signed in is S.view 'landing', not 'customer'; and Home picks the only session by itself (S.selSession), so "in the booking steps" is regStep>1 or modifyEntryId.
- /?bike= is a rider's when mm_in has b and mm_staff_tap is absent: _staffRedirectFor and functions/_middleware.js hold the same rule; keep them together.
- Return desk's code (59): micromobility.sa/feedback -> /my-bookings?rate=tonight -> _dkrLink -> openRateModal; otherwise _dkrOut back to /feedback?from=app, never sent twice.
- Safety form after a bike fault (62): _rcxSfyFor asks safety_mine once after the rating is saved, 3 s at most, and takes the rated entry first; _rcxSfyGo opens the form.
- Server: bike_report, safety_send, safety_mine patched in place by cx30_care.

## A receipt on WhatsApp

- Option 63 (2026-12-30): staff send a receipt on WhatsApp on request; no rider button, no public link, no SQL.
- Sales: tile in a receipt's More actions (cashier-3.js), _rcpWaSend(key) in cashier-2.js; _rcpText(rows,word) is shared with Share, word is the heading (sendReceipt on WhatsApp, because cashReceiptWord is 'invoice' in Arabic).
- _rcpWaNum(lines): the linked account's WhatsApp number (_waNum), from the shown lines only (_rcShown); '' with no account, no number, no paid line, or a pending or refunded line.
- History: showReceipt's pop-up (history-2.js), _rcpHistWa(id); _rcpHistLines(e) is the receipt, _rcpHistText strips the frame and padding and ends lines with a full stop instead of !.
- _rcpHistNum(e): the account's own separate WhatsApp number, else the booking's phone, else the account's mobile; '' on an unpaid ride (a paid drink on it or not), a free or on the house one, and a place paid to the organiser (_paidToOrg).
- Text is Arabic on an Arabic desk, English on any other (S.lang is swapped while it is built, then put back).
- The tap is recorded through _piiLog and _waLog ('WhatsApp: Receipt · name').
- Trap: an edited receipt can keep a spare discount row at quantity 0, still pending: judge a receipt by its shown lines.
- Trap: keep the two halves in their own staff parts; calling one from the other pulls code into the desk core.

## Riders I book for, Text size, the Privacy Notice row

- Account additions, 2026-12-30 (options 61, 88, 112).
- Riders I book for: page 'riders', functions _abf* in rider part 'arrive', state S._abf (memory only, 60 s), shown by _accRowsPaint while _svrOn().
- A removed name goes into S._rdOut ('account|name', memory, dropped by doLogout), from Account and from the names to tap alike; _rdPicks leaves it out of the past bookings' names; _svrKeep takes it off again when that rider is booked.
- The public settings can arrive after Account is drawn: _bizPubBoot repaints the rows and calls _abfOpen(true). A missing customer_riders_list sets S._abf.off: no row, back to the menu.
- Text size: page 'textsize', _atsNow / _atsOpen / _atsSet, localStorage cq_rider_fs, html[data-rfs=115|130] set by the head script before the first paint; styles.css multiplies --fs-u on body:not(.view-staff). Not the staff setting (cq_text_size, zoom).
- iPhone (ios-dt): clamp keeps the 1.35px ceiling.
- Trap: the menu's value-under-name rules hold at every width, the rest of the larger sizes' rules sit in @media 480 and 380 under html[data-rfs]; a new rider block with nowrap text, fixed columns or a line clamp needs a look at 130% on 320 px in a long language.
- The language list has a maximum height of the screen less 16 px and scrolls, at every text size.
- Privacy Notice: #acc-pv-btn after _mdRow, calls showPrivacyNotice.

## Keyboard and screen reader

- Screen change (2026-12-31): _a11yScreen (core, called by _pushNav, _applyNav and the top bar's first drawing) compares S._a11yK; _a11yGo and _a11yHeadFocus live in rider part 'locked'.
- _a11yGo gives the heading its place back for 3 s if a redraw drops it; it stops when the person moves to a control, and never acts under an open pop-up.
- A new rider screen needs a visible h1 or h2 in its #tab-<name>.
- Titles: _pageTitle maps the tab to an existing key; booking steps still use S._regTitle.
- Pop-ups: _syncModalFocus falls back to the heading for signed-in riders; _mfTap / _mfTapOr remember the last tapped control for phones that do not focus it.
- Bars: #topbar is a size container (mm-top); the globe replaces the pill below 102px + 4.875rem (152px + on a ride day); from 768 px, with the tabs in the bar, below 217px + 25.25rem (269px +), and from 1044 px inside below 538px + 25.25rem (590px +), where the account's name goes too. .cust-bnav-btn --bn-w switches to icons alone at --fs-u 1.45.
- Skip link: riders with body.arl-in only.
- Trap: Playwright's page.evaluate counts as a user touch, so a test of 'nothing before a touch' must stub navigator.userActivation.
- Saving an edit and Book another end with _regFocus like every other step. (pointer:coarse) never draws the ring round a heading.
- Trap: a percentage inside clamp() on .cust-bnav-btn span is dropped in the button's own width, which spaced the icons unevenly.

## Empty lists, select arrows and wide screens

- _emptyState(msg,{cls,icon,act}) draws both looks: staff .es-staff (_artIcon, 18 px), riders .es-r (_cuIc, 40 px in a 72 px circle, .es-msg, .es-act). icon is a key of _CU for riders; none named = the bike, the only one mirrored in Arabic and Urdu.
- New _CU icons: trophy (the Results tab's drawing) and search.
- rider-results.js gets it as _rslDeps.none through _rsfNone(word, icon); member-hub.js, distance-board.js, rider-updates.js and rider-safety.js call the global.
- Old class names stay as hooks for tests: rsl-note, dbd-empty, cht-empty, inb-empty, sfy-none, rides-zero, cu-empty.
- --sel-chev (customer tokens) is every rider select's arrow; ar-skin sets a light one; body.snd96 select uses the common dark one, because the customer block paints that select white on the National Day page too.
- Trap: a `background` shorthand on a select wipes the arrow; staff selects keep their own rule.
- Community and Results: max-width 720px from 1024 px; Back lives outside the panels, so it is offset with calc((100% - 720px)/2).
- Bookings: an empty Upcoming section carries Reserve; _noIc in renderMyRides gives the empty sections a calendar once the account holds a bike-free session (_anyNc).
- Tests: tests/rider-look.spec.ts.

## Hours, dates and counts in each language

- 2026-12-30 (81, 85, 86): Arabic wording, hours and dates; 24-hour languages.
- fmt12h: fr es pt ne de id ja ru zh print 24 hours through _fmtD and _hcOf; en stays 12-hour although _hcOf('en') is h23; Arabic puts U+00A0 before ص / م.
- _fmtD drops the comma after an Arabic weekday; _dtf alone does not, so use _fmtD for a day with a weekday.
- _cdDur(min) is the one writer of a countdown: _tn('cdHr'), _tn('cdMn'), joined by cdHM. The Arabic forms are in the case that follows بعد (ساعتين), not for a duration standing alone.
- mrRidesN_* carries the number inside the text (جولة واحدة, جولتان); mrRidesU_* is the unit alone.
- t/t.js (hm, day) and functions/api/ics.js (feedTime, feedDay) hold their own copies of these rules: change them together.
- Trap: a raw string comparison of an Arabic hour in a spec needs \u00a0.
- cdHr_one in hi and ur is the oblique form on purpose: every line that uses it puts में / میں after the time.
- lmLine has a second copy, LM_LINE_DEF, for the Message templates editor: change both.

## Sign in, on screen before the app

- Sign-in form at first paint: inline script after #auth-modal draws it when the device holds no session, only at / with plain parameters; words from PF_KEYS (__PF_WORDS__), build mark __PF_V__ = _PF_V.
- Takeover: _pfKeep keeps the page's own nodes and fills dial codes, rain warning, Staff Access and the card; _pfGo ends it through window._pfEnd and carries out the kept taps. A page of another build is redrawn with its text and focus.
- Trap: the sweep that hides every [data-host] at start must skip data-pre; hiding the form for a moment drops the keyboard and loses the text.
- Trap: setLang must not draw the form again after the landing did (S._authN).
- Mobile / Email: _idk, _idkSet, _idkTap, _idInput; localStorage cq_idk (m or e); one input named username.
- Answering hours: site_content site.contact.supportHours (FG_HRS_KEY), S._fgH, _fgHrsOf, _fgHrsText, _fgHrsPaint in rider part signin; a closing time before the opening one is the next day's.
- Tests: stubs set window.__noPre; PW_PRE=1 runs any spec through the page's own form.
- Kept taps (page script): lng (language, with the value picked, as the start writes the old one back into the list), eye (twice is none), pend (Sign in / Create account / Forgot password; the logo replaces none), replayed in that order.
- Ten seconds after load the page lets go only when typeof _pfGo is 'function'; otherwise it stays 'dead' and answers every tap with Connection error. Never remove its submit listener without the script: the form is method=post and the browser would send the password to /.
- Remember me is read from the page's box in renderAuthModal for any build mark, not in _pfKeep.
- With S._fgH set the part 'signin' is fetched while the sign-in form stands (renderAuthModal, _bizPubBoot); nothing extra while it is empty.
- Trap: the page's form is taken over only once S._lg is set (setLang has run). The first data load ends earlier, while S.lang is still 'en'; taking the form there makes setLang draw it again, in English when the language's file is late. _mchHomePaint waits for S._lg too.

## Create account in three screens

- Create account: S.suStep (1-3), _suShow(n, by), _suBack, _suNext; SU_AT maps a box to its screen, any box not named is on screen 3.
- All boxes stay in one form, hidden by screen, so nothing is lost and password managers see one form.
- _suVals / _suErrs / _suSay: one set of rules, used by Continue (one screen) and doSignup (all). _suTaken asks customer_exists; 4 s limit on Continue; S._suFree remembers the pair already asked about.
- A screen just opened ignores Continue for 0.6 s unless it was used (S._suAt): specs must wait or type first.
- mousedown on Continue/Back is prevented: a message appearing on blur moved the button from under the tap.
- Draft: SU_DRAFT mm_su_draft in localStorage, 12 h, _suKeep / _suInit / _suDraft / _suDraftOff; k holds the event and tab links.
- dobFieldHtml is three typed boxes over a hidden input: YYYY-MM-DD when real, '' when empty, otherwise the raw d/m/y. Every save MUST run _dobErr before using the value.
- doSignup and _suNext ride in the rider part 'signin'.
- _suTaken with a time limit (Continue) drops any answer when the screen, email or number is no longer the one asked about, and returns true so that _suNext stays; doSignup's own call has no limit and always speaks.
- _suNext repeats the 0.6 s guard: while the part 'signin' loads, _rpGo queues every tap and runs them together.
- dobFieldHtml: pass auto:1 wherever the reader gives their OWN birth date (autofill is off without it); staff forms and the kiosk leave it out. _dobLeave is silent while the page's own .pg-msg stands beside the boxes.

## Help's answers, bad weather and the AlUla plan

- Help (Account > Help, rider-help.js), 2026-12-30: RH_QA ships the website's fourteen "Rides & bookings" answers word for word (help.ts) with the website's translations; edit both sites together.
- _rhAns turns an https address in an answer into a link (map -> RH_T.map, wa.me -> the number, else the bare address); .rh-q p keeps line breaks.
- _rhQaLoad reads help.topics.rides, xp.general.weather and xp.general.heat in one .in() read and filters by key itself; _rhWx appends the two weather questions only when staff answered (heat May to October, today's month in Riyadh).
- A ride's More: _rdWx(k,l) below _rdQa does the same on kinds that rent bikes and on fri (heat by the soonest listed date); _rdAsk reads the two keys; all in rider part ride.
- AlUla trip: _alPlanHtml(s) (rider part alula) draws a second .al-know.al-plan box from site_content xp.alula.day1/day2/day3 (text) and included/bring (lines), called from _alPanelHtml and _alTkHtml; read every ten minutes, kept on the phone under mm_alpl; empty means no box.
- Links in an answer are inline-block with 11px padding: as inline boxes the second Map link lay over the first in Arabic, Chinese, Hindi, Nepali and Tagalog. The address https://micromobility.sa/community/registration in an answer is a button (.rh-lnk) that runs _commApply.
- The price answer says "A paid experience shows its price": the Friday Ride, the Blood Donation event and a Victory Lap paid on the organiser's website show none (_sessFromPrice).
- The accessibility answer says the text size of the iPhone only: on Android nothing follows the phone.
- Traps: staff's words fall back to their English, never to a translation; the app writes no rule, hour, plan or price itself; a list saved under Website > Help replaces the shipped fourteen; i18n/rows must lose a row whose English no longer stands alone or check:i18n fails; ms and id sharing a text needs scripts/i18n-allow.json.

## No signal, new versions and first-load weight

- No signal (52): _updateConnBanner draws the rider's band (.cb-quiet, body.cb-on, --cb-h = its height by ResizeObserver); _cbStaff (staff half) draws the red one with Sync now.
- _cbTicket() decides offlineBannerTk or offlineBanner: a waiting or active booking ahead, sent, on a ride not called off, and _stcReady (the ticket's own rule for its code: approved + published on an approval ride, no transfer pending).
- _connStaleSay() is the only way to say toastConnStale from a load: silent on a rider's screen while the band is up.
- New version (96): <meta name="mm-take"> in app.src.html; the worker reads it (takeOf, shellTake) and sends it in every shell-updated; _swMsg in the page decides. The build fails if the tag is missing or written otherwise.
- Rider: reload only on the loader (_swLoader) or hidden, and only if _updSafe(); otherwise _updPending until visibilitychange. Staff: bar as before.
- #upd-bar .rp-upd-b is white by default; the staff allow-list needs the body.view-staff rule to stay.
- T100 lettering: ArchivoWide (125%, 700-900, 25 KB) and ArchivoText (84-100%, 400-900, 56 KB). Any element inside .t1-hero without font-stretch:125% pulls the text file onto Home.
- hero.webp is loading=lazy and is precached only off the live customer host. The collection card uses tee-black-back-card.webp (216 px); the pop-up keeps the large one.
- Anything fixed or sticky at the top of a rider page needs a body.cb-on rule with var(--cb-h,0px), beside the others in styles.css.
- A script that lands something under the top bar counts the band too: bar height + --cb-h while body.cb-on (_stcSeek, _tkLand).

## Text sizes and weights

- Type scale (30 Dec 2026): --fw-body 400, --fw-label 500, --fw-strong 600, --fw-title 700 beside --fs-* in the rider token block of styles.css.
- Text of 15px or smaller sits one step lighter than a title or a button; typed text is --fw-body.
- Arabic and Urdu: --fs-12..15 are 13..16 (one rule under the token block); titles unchanged. The Arabic face draws two weights: 400-500 and 600-700.
- --fs-tab: the bottom bar's names, 12px capped at 14px.
- scripts/check-rider-css.mjs refuses a raw font-weight, calc(N * var(--fs-u)) with N under 12, and min(a step, a share of the box); a numeral (--fs-34, --tk-cap) may. OWN_FACE lists the event designs that keep their weights: all .t1-* but .t1-bp-, .t1-sw, .t1-sum; the T100 ticket's number; .kt-k.
- In a rule that also reaches staff, write var(--fw-strong,600): the staff page has no --fw-* tokens and uses the fallback.
- Trap: words inside an SVG shrink with the drawing. .sr-route and .rf-route are 320 units wide, so --sr-k (1.06 up to 480px, 1.32 up to 380px) draws their words larger by as much; measure them by the drawing's width.
- _satRouteSvg / _nrIn: _srPw(txt) is a distance pill's width (62 to 84; Urdu writes the unit out); the roundabout takes a third row when the two end labels are over 39 letters together, 26 on a phone of 380px or less.
- Trap: Arabic body text is 16 on a phone but 17px from 768px up, so measure at phone width.
- --fs-pic: min(--fs-12, 13px), the size of words inside a drawing: they stop growing when the text size is raised. --sr-k also covers .rtp-map (route-page.js), and is .8 from 481px and .75 from 641px on .sr-route only (.rf-route is 416px wide at 900 and would fall under 12px).

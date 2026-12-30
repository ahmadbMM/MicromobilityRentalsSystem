// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderDashboard_1(event,el,a0){_n6tToRide(a0)}
function _on_renderDashboard_2(event,el){_n6tCmd('newsess')}
// Where a Dashboard figure or alert leads, only when this account may open it (2026-11-06, ST02).
function _n6tDashOk(go){
  if(!Array.isArray(go))return false;
  const f=go[0],a=go[1];
  if(f==='setStaffTab')return _deskTabOk(a==='waitlist'||a==='handover'||a==='riders'?'queue':a);
  if(f==='_on_goCommunity')return _deskTabOk('community');
  if(f==='_on_goInventoryBikes')return _deskTabOk('inventory');
  if(f==='_on_goRatings'||f==='_on_goReports')return _deskTabOk('analytics');
  if(f==='_on_goVendorLate')return _deskTabOk('vendors');
  return true;
}
// This month against the team's targets (Settings > Business, KPI targets; 2026-10-09): rides (_isRide), the
// occupancy of the sessions held so far (_anYOcc, as Analytics reads it: the staff review, 2026-10-28,
// S08-analytics-10/-18), the average overall rating riders gave, and the money: ride fares, till sales and the two
// together (money in, _moneyIn), each against its own target (S08-analytics-01). Nothing when no target is set.
function _kpiNow(){
  const today=todayStr(),mo=today.slice(0,7);
  const ss=allSessions().filter(x=>x.status!=='deleted'&&String(x.session_date||x.id).slice(0,7)===mo&&String(x.session_date||x.id).slice(0,10)<=today);
  const ids=new Set(ss.map(x=>x.id)),q=getQueue().filter(e=>ids.has(e.sessionId));
  const rated=q.map(e=>Number(e.ratingExp)).filter(v=>v>=1&&v<=10),fares=_revenueOf(q),sales=_moneyIn([...ids]);
  return{rides:q.filter(_isRide).length,occupancy:_anYOcc(ss).pct,rating:rated.length?Math.round(rated.reduce((a,b)=>a+b,0)/rated.length*10)/10:null,
    revenue:fares,till:Math.round((sales-fares)*100)/100,sales};
}
function _kpiCard(){
  const T=_biz('kpi_targets',null);if(!T||typeof T!=='object')return'';
  const keys=[['rides','kpiRides'],['occupancy','kpiOccupancy'],['rating','kpiRating'],['revenue','kpiFares'],['till','kpiTill'],['sales','kpiSales']].filter(([k])=>Number(T[k])>0);
  if(!keys.length)return'';
  const N=_kpiNow(),fmt=(k,v)=>v==null?'—':k==='sales'||k==='revenue'||k==='till'?_money(v,_NOISO):k==='occupancy'?v+'%':String(v); // _NOISO: the text is escaped below, an isolating <bdi> printed as text
  return`<div class="form-section dash-card kpi-card" data-dash="kpi" aria-labelledby="kpi-h"><h2 class="form-title" id="kpi-h">${t('kpiTitle')}</h2><div class="kpi-rows">${keys.map(([k,l])=>{
    const tg=Number(T[k]),v=N[k],pct=v==null?0:Math.max(0,Math.min(100,Math.round(v/tg*100)));
    return`<div class="kpi-row" data-kpi="${k}"><div class="kpi-top"><span>${t(l)}</span><b>${esc(fmt(k,v))} / ${esc(fmt(k,tg))}</b></div>
      <div class="kpi-bar" role="progressbar" aria-label="${esc(t(l))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span data-cssv="${_cssv({'--kpi-w':pct+'%'})}"></span></div></div>`;}).join('')}</div></div>`;
}
// The figures at the top of a section (.dash-kpis, .stats-row) never leave one alone on a row (2026-10-27): one row
// when they all fit at 96px, otherwise as few rows as fit, split evenly - Customers' nine read 7 + 2, 8 + 1 or 6 + 3
// on a tablet and now 5 + 4, Community's eight 7 + 1 and now 4 + 4, the fleet's four 3 + 1 on a phone and now 2 + 2.
// Where equal columns cannot help (the Dashboard's seven on a phone: 3 + 3 + 1) the last two rows hold one figure
// fewer, each a little wider (3 + 2 + 2). The count changes with the role and the room with the sidebar, so each
// grid is measured as it is drawn and again when its width changes (in the next frame: a layout set inside the
// observer's own callback changes the grid's height, which the browser reports as an error).
let _figRo=null;
function _figFit(root){
  if(!root)return;
  root.querySelectorAll('.dash-kpis,.stats-row').forEach(g=>{
    _figLay(g);
    try{
      if(!_figRo)_figRo=new ResizeObserver(es=>es.forEach(e=>{const x=e.target;if(!x.isConnected){_figRo.unobserve(x);return;}requestAnimationFrame(()=>_figLay(x));}));
      _figRo.observe(g);
    }catch(e){}
  });
}
function _figLay(g){
  const w=g.clientWidth,n=g.children.length;
  if(!w||!n||(g._figW===w&&g._figN===n))return;
  g._figW=w;g._figN=n;
  const gap=parseFloat(getComputedStyle(g).columnGap)||0,fit=Math.max(1,Math.floor((w+gap)/(96+gap)));
  let c=n,wide=0;
  if(n>fit){
    const r=Math.ceil(n/fit);c=Math.ceil(n/r);
    // a lone last figure: the last c-1 rows hold c-1 each, on a grid of c(c-1) columns
    if(n-(r-1)*c===1&&c>2&&r>=c-1)wide=(c-1)*(c-1);
  }
  g.style.setProperty('--fig-c',String(wide?c*(c-1):c));
  g.style.setProperty('--fig-s',String(wide?c-1:1));
  g.style.setProperty('--fig-w',String(wide?c:1));
  [...g.children].forEach((k,i)=>k.classList.toggle('fig-wide',i>=n-wide));
  g.classList.add('fig-fit');
}
function renderDashboard(){
  const el=document.getElementById('tab-dashboard');if(!el)return;
  if(!S.dataLoaded){el.innerHTML=skeletonList();return;}
  _dmoTick();
  const today=todayStr();
  const sess=allSessions().filter(x=>x.status!=='deleted'&&!x.cancelled_at&&!x.draft&&String(x.session_date||x.id).slice(0,10)===today).sort((a,b)=>_sessStart(a).localeCompare(_sessStart(b))); // a called-off night (closed, with cancelled_at) and a draft are not today's places
  const ids=new Set(sess.map(x=>x.id)),q=getQueue().filter(e=>ids.has(e.sessionId));
  const riders=sess.reduce((a,x)=>a+_placesTaken(x),0); // the Analytics live board's "booked", same rule
  const waiting=q.filter(e=>e.status==='waiting').length,done=q.filter(e=>e.status==='done').length;
  const onBikes=q.filter(e=>e.status==='active').length,_dnc=sess.some(_noCycle); // today's sessions only: a past night's never-returned row is not on a bike tonight (bug hunt 2026-10-28)
  const collected=_moneyIn([...ids]); // the paid rentals and the sales rung up on today's sessions, as the session report counts them
  const openSess=allSessions().filter(x=>x.status==='open'&&String(x.session_date||x.id).slice(0,10)>=today).length,avail=getBikes().filter(b=>b.status==='available').length;
  // A figure, a row and an action lead only where this account may go (2026-11-06, ST02): a manager was sent to Sessions it
  // cannot open and landed elsewhere with no word, and the Owner preset (no changes) had Check in next and New sale.
  const okQ=_deskTabOk('queue'),okSs=_deskTabOk('sessions'),newSs=okSs&&_editOk('sessions');
  // Round two (2026-11-08, s_dash): one main figure - today's riders against today's places, what they are made of
  // in one bar and its key - then three that support it, each with a line of context from what the device holds.
  const kpi=(l,v,sub,go)=>{if(go&&!_n6tDashOk(go))go=null;return`<button type="button" class="dash-kpi dash-k2"${go?` data-on-click="${_on(...go)}"`:' disabled'}><span>${esc(l)}</span><strong>${v}</strong>${sub?`<em>${sub}</em>`:''}</button>`;};
  const cap=sess.reduce((a,x)=>a+_placesCap(x),0),free=Math.max(0,cap-riders),pc=n=>(cap?Math.min(100,n/cap*100):0).toFixed(2)+'%';
  const leg=(c,l,n)=>`<span><i class="db-${c}"></i>${esc(l)} <b>${n}</b></span>`;
  const heroGo=_n6tDashOk(['setStaffTab','queue']);
  const hero=`<button type="button" class="dash-hero"${heroGo?` data-on-click="${_on('setStaffTab','queue')}"`:' disabled'}><span class="dash-hero-k">${esc(t(_dnc?'dashBookedTodayNc':'dashBookedToday'))}</span>
    <span class="dash-hero-n"><strong>${riders}</strong>${cap?`<span>${esc(t('dashOfPlaces').replace('{0}',cap))}</span>`:''}</span>
    ${cap?`<span class="dash-bar" aria-hidden="true">${[['on',onBikes],['done',done],['wait',waiting]].map(([c,n])=>`<i class="db-${c}" data-cssv="${_cssv({'--w':pc(n)})}"></i>`).join('')}</span>`:''}
    <span class="dash-leg">${leg('on',t(_dnc?'dashInNow':'dashOnBikes'),onBikes)}${leg('done',t(_dnc?'dashDoneTodayNc':'dashDoneToday'),done)}${leg('wait',t('dashWaiting'),waiting)}${cap?leg('free',t('dashPlacesFree'),free):''}</span></button>`;
  // the same weekday a week ago, only when its bookings are on this device (a boot that holds the live nights alone would
  // read 0); else what tonight's riders still owe, as the roster's figures bar says it
  const lw=_ksaYmd(Date.now()-7*864e5),lwIds=allSessions().filter(x=>x.status!=='deleted'&&String(x.session_date||x.id).slice(0,10)===lw).map(x=>x.id);
  const owe=Math.round(q.filter(e=>_n6bOwing(e)).reduce((a,e)=>a+_brAmt(e),0)*100)/100;
  const colSub=lwIds.some(id=>(_qBySession().get(id)||[]).length)?esc(t('dashLastWeek')).replace('{0}',_money(_moneyIn(lwIds))):owe>0?`${esc(t('n6bOwing'))} ${_money(owe)}`:'';
  const fleet=getBikes().filter(b=>b.status!=='retired').length;
  const nx=allSessions().filter(x=>x.status==='open'&&!_sessEnded(x)).sort((a,b)=>(String(a.session_date||a.id).slice(0,10)+_sessStart(a)).localeCompare(String(b.session_date||b.id).slice(0,10)+_sessStart(b)))[0];
  const nxAt=nx?_sessLabel(nx):''; // "Circuit · Today · 9 PM", the label every list uses
  const sessHtml=sess.length?sess.map(x=>{
    const n=_placesTaken(x);
    return`<button type="button" class="dash-row"${okQ?` data-on-click="${_on("_on_renderDashboard_1",_EV,_EL,x.id)}"`:okSs?` data-on-click="${_on("_gsGo","sess",x.id)}"`:' disabled'}>${_sessMk(x,16)}
      <span class="dash-row-main"><strong>${esc(_evName(x))}${_sgChip(x)?' '+_sgChip(x):''}</strong><small>${esc(_sessAt(x))} · <span class="dash-st st-${esc(x.status||'')}">${esc(t(_own(SESS_STATUS_KEY,x.status)?SESS_STATUS_KEY[x.status]:'statusClosed'))}</span></small></span>
      <em>${n}/${_placesCap(x)}</em></button>${_n6uJumps(x)}`;}).join(''):`<div class="empty-state">${t('daySheetNone')}${newSs?`<div class="dash-empty-go"><button type="button" class="btn-secondary" data-on-click="${_on("_on_renderDashboard_2",_EV,_EL)}">${t('newSession')}</button></div>`:''}</div>`;
  const alerts=_ntRows().filter(x=>x.k!=='news'); // an update to read is the bell's alone
  // an alert: its mark, what it is and how many, as a count badge in its tone (the bell's sentence without its number)
  const alertHtml=alerts.length?alerts.map(r=>{const lbl=t(r.key).replace(/\s*[:\uFF1A]\s*\{0\}\s*$/,'');
    const one=r.k==='safepl'&&r.items.length===1&&r.items[0]; // the number is in its words, with Open beside them
    return`<button type="button" class="dash-row dash-alert"${_n6tDashOk(r.go)?` data-on-click="${_on(...(one?one.go:r.go))}"`:' disabled'}>${_artIcon(_own(DASH_AL_IC,r.k)?DASH_AL_IC[r.k]:'bell',16)}<span class="dash-row-main">${esc(one?one.txt:lbl.includes('{0}')?r.txt:lbl)}</span><span class="dash-n ${r.c}">${one?t('openBtn'):r.n}</span></button>`;}).join(''):_emptyState(t('dashAllClear'));
  const tz=ts=>{try{return _ksaYmd(ts);}catch(_){return'';}};
  const seen=new Set(),feed=[...(S._dbLog||[]),...(S.fullLog||[])].filter(i=>i&&i.ts&&tz(i.ts)===today)
    .sort((a,b)=>b.ts-a.ts).filter(i=>{const k=`${i.label}|${i.by}|${Math.round(i.ts/1000)}`;if(seen.has(k))return false;seen.add(k);return true;}).slice(0,8);
  const hhmm=ts=>{try{return _fmtD(new Date(ts),{hour:'2-digit',minute:'2-digit',timeZone:KSA_TZ});}catch(_){return'';}};
  const feedHtml=feed.length?feed.map(i=>`<div class="dash-feed-row"><span><strong>${esc(i.by||'')}</strong> — ${esc([_stgLine,_stgDiff][0](i.label))}</span><small>${esc(hhmm(i.ts))}</small></div>`).join(''):_emptyState(t('dashNoActivity'));
  // A figure this account cannot open gives its place to one of its own (s10, item 34), and without Bookings or Sessions the
  // main figure is its own too: a mechanic sees the workshop's queue and the bikes due, not three greyed tiles.
  const kps=[[t('dashCollected'),_money(collected),colSub,['setStaffTab','cashier']],[t('dashAvailBikes'),avail,fleet?esc(t('dashOfFleet').replace('{0}',fleet)):'',['_on_goInventoryBikes']],
    [t('dashOpenSessions'),openSess,nxAt?esc(t('dashNextAt').replace('{0}',nxAt)):'',['setStaffTab','sessions']]].filter(x=>_n6tDashOk(x[3])),own=_dashRole();
  let top=hero;
  if(!heroGo&&!okSs&&own.length){const[l,v,sub,go]=own.shift();top=`<button type="button" class="dash-hero" data-on-click="${_on(...go)}"><span class="dash-hero-k">${esc(l)}</span><span class="dash-hero-n"><strong>${v}</strong></span>${sub?`<span class="dash-leg">${sub}</span>`:''}</button>`;}
  while(kps.length<3&&own.length)kps.push(own.shift());
  el.innerHTML=`<h1 class="page-title">${t('dashTitle')}</h1><div class="page-sub">${t('dashSub')}</div>
    ${_bstDash()}${_dnaCard(q)}
    <div class="dash-top">${top}<div class="dash-kpis">${kps.map(x=>kpi(...x)).join('')}</div></div>
    ${_dashWeek()}${_dashGiven()?'':_kpiCard()}
    <div class="dash-grid">
      ${_s10W('_ck'+'Dash',ids)}${_evxDash()}
      <div class="form-section dash-card" data-dash="sessions"><h2 class="form-title">${t('dashSessionsToday')}</h2>${sessHtml}</div>
      ${_s10W('_snt'+'Dash',ids)}
      <div class="form-section dash-card" data-dash="alerts"><h2 class="form-title">${t('dashAlerts')}</h2>${alertHtml}</div>
      ${_n6uDashCards(ids)}
      <div class="form-section dash-card" data-dash="quick"><h2 class="form-title">${t('dashQuick')}</h2><div class="dash-actions">
        ${okQ&&_editOk('queue')?`<button type="button" class="btn-primary" data-on-click="${_on("_kbCheckInNext")}">${t('dashCheckinNext')}</button>`:''}
        ${_deskTabOk('cashier')&&_editOk('cashier')?`<button type="button" class="btn-secondary" data-on-click="${_on("setStaffTab","cashier")}">${t('cashNewSale')}</button>`:''}
        ${newSs?`<button type="button" class="btn-secondary" data-on-click="${_on("_on_renderDashboard_2",_EV,_EL)}">${t('newSession')}</button>`:''}
        <button type="button" class="btn-secondary" data-on-click="${_on("printDaySheet")}">${ICON_PRINT} ${t('daySheetBtn')}</button>${_bstQuick()}
      </div></div>
      ${_dashGiven()?'':`<div class="form-section dash-card" data-dash="activity"><h2 class="form-title">${t('dashActivity')}</h2>${feedHtml}</div>`}
      ${isAdmin()?_opsW('_ops'+'Dash'):''}
    </div>`;
  _dashOrder(el); // the same cards in the order this person's job needs (settings-5.js)
  _figFit(el);
}
// ── Needs action (staff round ui30, item 29; the user, 2026-11-30: "do them all") ──
// The Dashboard opens on what is waiting for someone: one count per queue, each opening the list that holds exactly
// those (Bookings with its status or payment filter, the application list, Badge requests, the Marketplace's held
// listings, Safety, Follow-ups, People's At risk view). Only the queues this account can open, only the ones with
// something in them; read from what the device already holds (the counts the bell and the rail read), nothing new.
// q: today's bookings, as renderDashboard reads them.
function _dnaQ(st,pay,sid,od){
  setStaffTab('queue',sid?{sid}:undefined);S.queueView='bookings';S.sfStatus=st||'all';S.sfPay=pay||'all';S.sfOverdueFirst=!!od; // the session that holds the rows the tile counted, the longest out first for Bikes overdue
  try{_saveQueueView();}catch(_){}
  renderStaffQueue();
}
function _dnaMk(){setStaffTab('market');setTimeout(()=>{const f=globalThis['_mk'+'View'];if(typeof f==='function')f('held');},0);}
// Every ride of an earlier night still owed, as History's Pending counts it (2026-12-30), and History opened on exactly those.
function _dnaEarlier(){return _ntLoaded().year?getQueue().filter(_owedEarlier):[];}
function _dnaGoEarlier(){
  Object.assign(S,{histView:'rides',histStatus:'all',histPay:'pending',histRange:'custom',histFrom:'',histTo:_isoAddDays(todayStr(),-1),histSess:'all',histType:'all',histSize:'all',histSearch:'',histSort:'date',histSortDir:-1,histLimit:60});
  setStaffTab('history');
}
function _dnaGoBills(){S._rp2Want='auto';setStaffTab('reports');}
function _dnaCall(){Object.assign(_sm(),{filter:'call',kind:'all',who:'',q:''});setStaffTab('messages');}
function _dnaRows(q){
  const ok=_deskTabOk,out=[],r=(sec,key,n,go,tone)=>{n=Number(n)||0;if(n>0&&ok(sec))out.push({key,n,go,tone:tone||'warn'});};
  const nw=globalThis['_dkY'+'NoWv'],noWv=typeof nw==='function'?nw:e=>!!e&&e.waiverVersion===null&&e.status==='waiting';
  // A Bookings tile counts one session and opens that session's list: on a day with two (a circuit night and a Petromin
  // night share a date) one tile over both read 5 and opened the current session's 2 (full review 2026-12-22). With more
  // than one session holding rows there is a tile for each, named by its session.
  const rq=(key,rows,st,pay,tone,od)=>{
    const by=new Map();rows.forEach(e=>{const k=e.sessionId;by.set(k,(by.get(k)||0)+1);});
    const ids=[...by.keys()].sort((a,b)=>_sessStart(_sessGet(a)||{}).localeCompare(_sessStart(_sessGet(b)||{})));
    ids.forEach(k=>{const x=_sessGet(k),m=out.length;r('queue',key,by.get(k),['_dnaQ',st,pay,k,od?1:0],tone);if(out.length>m&&ids.length>1&&x)out[m].sub=_sessShortG(x)+(_sessStart(x)?' '+_sessStart(x):'');});
  };
  rq('dnaOwed',q.filter(e=>_n6bOwing(e)),'owing','all','bad');
  const amt=(L,f)=>_money(Math.round(L.reduce((a,x)=>a+f(x),0)*100)/100,_NOISO),sub=(m,v)=>{if(out.length>m)out[m].sub=v.replace(/ /g,'\u00a0');};
  {const L=_deskTabOk('history')?_dnaEarlier():[],m=out.length;r('history','dnaEarlier',L.length,['_dnaGoEarlier'],'bad');sub(m,L.length?_money(_dueOf(L),_NOISO):'');}
  {const L=((S._dmo&&S._dmo.rf)||[]).filter(x=>!x.given_at),m=out.length;r('queue','dnaRefund',L.length,['_dmoRfOpen',''],'bad');sub(m,amt(L,x=>Number(x.amount)||0));}
  if(isAdmin()){const L=((S._dmo&&S._dmo.bl)||[]).filter(_billLate),m=out.length;r('reports','dnaBillLate',L.length,['_dnaGoBills'],'bad');sub(m,amt(L,x=>Number(x.total)||0));}
  rq('dnaUnpaid',q.filter(e=>e.status==='waiting'&&!e.paid&&!_freeSessIds.has(e.sessionId)&&_brAmt(e)>0),'waiting','pending');
  rq('dnaOverdue',q.filter(e=>e.status==='active'&&!_ncEntry(e)&&(_activeMinutes(e)||0)>=OVERDUE_RIDE_MIN),'active','all','bad',1);
  rq('dnaWaiver',q.filter(noWv),'nowaiver','all');
  r('community','dnaApps',Array.isArray(S._caApps)?_caPending().length:S._caWaitN,['_on_goCommunity','applications'],'info');
  r('badgereq','dnaBadges',(S._bdrRows||[]).filter(x=>x.status==='pending'&&!x.hidden_at).length,['setStaffTab','badgereq'],'info');
  r('market','dnaHeld',S._mkCounts&&S._mkCounts.held,['_dnaMk']);
  r('safety','dnaSafety',S._sfsN,['setStaffTab','safety'],'bad');
  r('messages','dnaCall',_smCalls().length,['_dnaCall']);
  r('care','dnaCare',S._crN,['setStaffTab','care'],S._crLate?'bad':'warn'); // Care (2026-12-03): cases still New; red when one is past its 24 hours
  {const f=globalThis['_fup'+'Due'];if(typeof f==='function')r('community','dnaFup',f(),['_on_goCommunity','followups']);}
  {const f=globalThis['_ar'+'Count'];if(typeof f==='function')r('community','dnaRisk',f(),['_on_goCommunity','atrisk'],'info');}
  return out;
}
function _dnaCard(q){
  const secs=['queue','history','reports','community','badgereq','market','safety','care','messages'];if(!secs.some(_deskTabOk))return'';
  const rows=_dnaRows(q||[]);
  return`<div class="form-section dash-card dash-needs" data-dash="needs" aria-labelledby="dna-h"><h2 class="form-title" id="dna-h">${esc(t('dnaTitle'))}</h2>${rows.length?`<div class="dna-grid">${rows.map(x=>{const l=t(x.key)+(x.sub?' · '+x.sub:'');
    return`<button type="button" class="dna-tile dna-${x.tone}" data-dna="${esc(x.key)}" data-on-click="${_on(...x.go)}" aria-label="${esc(l+': '+x.n)}"><strong>${x.n}</strong><span>${esc(l)}</span></button>`;}).join('')}</div>`:_emptyState(t('dashAllClear'))}</div>`;
}
// The Dashboard's alert marks, one per bell kind (_ntKindsNow); the bell's own mark for any other.
const DASH_AL_IC={mention:'note',bdr:'medal',stoord:'bag',refowed:'wallet',flags:'flag',long:'clock',coopen:'flag',kiosk:'walk',ws:'wrench',apps:'people',learn:'person',bday:'cake',msgs:'note',attn:'bike',lowrate:'star',stock:'box',vlate:'cup',natnew:'globe',closeout:'print',remind:'bell',renew:'clock',slowpage:'clock',wlfree:'ticket',sneeds:'info',sfull:'chart',vsign:'hand',vopen:'hand',gonogo:'warn',safepl:'ticket'};
// ── The fuller Today page (2026-11-06, ST10) ──
// Each of today's sessions carries its own ways on: its Bookings, its card in Sessions and its Volunteers, each only
// for an account that can open that section. Then three cards: today's volunteers, the people waiting on staff
// (applications, learn-to-ride sign-ups, birthdays, flags) and the nights before today never closed out. Everything
// is read from what this device already holds; the applications are asked for once, as the bell does.
function _n6uToBk(id){setStaffTab('queue');S.queueView='bookings';setSfSession(id);}
function _n6uToSess(id){S.selSessionDetail=id||null;if(S.sessView==='cal'||S.sessView==='table')S.sessView='list';setStaffTab('sessions');}
// The Volunteers part keeps its picked session in S.vm.vd (_vd there); before that part has run, it opens on today's.
function _n6uToVol(id){S.volView='shift';const W=S.vm;if(W&&id)W.vd={...(W.vd||{pill:'team',q:'',sort:'name'}),sid:id,sel:null,role:''};setStaffTab('volunteers');}
function _n6uGoVol(v){S.volView=v||'shift';setStaffTab('volunteers');}
function _n6uVolOn(sid){const W=S.vm;return !W||!Array.isArray(W.sess)||W.sess.some(w=>w.session_id===sid);}
function _n6uJumps(x){
  const nm=_evName(x),b=(fn,lbl)=>`<button type="button" class="btn-sm btn-muted" data-on-click="${_on(fn,x.id)}" aria-label="${esc(lbl+' · '+nm)}">${esc(lbl)}</button>`;
  const h=(_deskTabOk('queue')?b('_n6uToBk',t('tabQueue')):'')+(_deskTabOk('sessions')?b('_n6uToSess',t('dashJumpSess')):'')+(_deskTabOk('volunteers')&&_n6uVolOn(x.id)?b('_n6uToVol',t('tabVolunteers')):'');
  return h?`<div class="dash-jumps">${h}</div>`:'';
}
// A shift's state, as the Volunteers page reads it (_vdState lives in that part).
function _n6uVolState(x){return x.clock_in&&!x.clock_out?'in':(x.clock_in||x.status==='done')?'out':x.status==='accepted'?'wait':x.status==='interested'?'asked':'off';}
function _n6uDashRow(txt,n,go){return`<button type="button" class="dash-row" data-on-click="${_on(...go)}"><span class="dash-row-main">${esc(txt)}</span>${n!=null?`<em>${esc(String(n))}</em>`:'<span class="dash-go" aria-hidden="true">›</span>'}</button>`;}
// Workshop jobs not done or cancelled, for the office card and a mechanic's figures (s10, item 34).
function _dashWsOpen(){return((S._ws&&S._ws.jobs)||[]).filter(j=>j.status!=='completed'&&j.status!=='cancelled').length;}
// The next seven nights (s10, item 34): each day of the coming week that has a session, its places booked against its
// places, from the sessions and bookings this device holds. A night opens its Bookings, or its card in Sessions.
function _dashWeek(){
  const okQ=_deskTabOk('queue');if(!okQ&&!_deskTabOk('sessions'))return'';
  const td=todayStr(),end=_ksaYmd(Date.now()+6*864e5),by={};
  allSessions().forEach(x=>{const d=String(x.session_date||x.id).slice(0,10);if(x.status!=='deleted'&&!x.cancelled_at&&!x.draft&&d>=td&&d<=end)(by[d]=by[d]||[]).push(x);}); // a called-off night is closed with cancelled_at (no session has status 'cancelled'), and a draft is not on yet
  const days=Object.keys(by).sort();if(!days.length)return'';
  // the people each night still needs, where Settings > Business says how many (2026-12-30): the day's roles added up, a ride's spare hands never covering another's
  const nd=okQ&&!S._piiMin?days.flatMap(d=>by[d]).filter(_atnNeed):[];if(nd.length)_crwNeed(nd.map(x=>x.id));
  const crew=d=>{const r={};let got=0;by[d].forEach(x=>(nd.includes(x)&&_atnRows(x)||[]).forEach(y=>{got=1;const o=r[y.r]||(r[y.r]={n:0,on:0});o.n+=y.n;o.on+=Math.min(y.on,y.n);}));if(!got)return'';
    const less=CRW_ROLES.filter(k=>r[k]&&r[k].on<r[k].n);
    return`<span class="dash-crew">${less.length?less.map(k=>`<small>${esc(t('atnOf').replace('{0}',t(CRW_K[k])).replace('{1}',r[k].on).replace('{2}',r[k].n))}</small>`).join(''):`<small class="ok">${_artIcon('people',12)} ${esc(t('atnFull'))}</small>`}</span>`;};
  return`<div class="form-section dash-card dash-wk" data-dash="week"><h2 class="form-title">${esc(t('dashWeek'))}</h2><div class="dash-week">${days.map(d=>{
    const ss=by[d],n=ss.reduce((a,x)=>a+_placesTaken(x),0),c=ss.reduce((a,x)=>a+_placesCap(x),0),p=c?Math.min(100,Math.round(n/c*100)):0,id=ss[0].id;
    return`<button type="button" class="dash-night${p>=100?' full':''}" data-on-click="${okQ?_on('_n6tToRide',id):_on('_n6uToSess',id)}"><span>${esc(_coXDay(d))}</span><strong>${n}<small>/${c}</small></strong><i class="dash-fill" data-cssv="${_cssv({'--w':p+'%'})}"></i>${crew(d)}</button>`;}).join('')}</div></div>`;
}
// A role without Bookings, Sessions or Sales (a mechanic, say) sees its own figures in their places (s10, item 34): the
// workshop's queue, the bikes due for service, badge requests and store orders where it has them.
function _dashRole(){
  const ok=_deskTabOk,W=S._ws,out=[],f=(sec,l,v,sub,go)=>{if(ok(sec)&&v!=null)out.push([l,v,sub,go]);};
  const mech=_dashJob()==='mech';if(mech)f('inventory',t('ntkAttn'),_ntLoaded().year?_bkAttnRows(getBikes()).length:null,'',['_on_goInventoryBikes']); // a mechanic starts with the bikes to fix
  f('workshop',t('dashWsQueue'),W&&W.jobs?_dashWsOpen():null,W&&W.jobs?esc(t('ntWs').replace('{0}',_wsNew().length)):'',['setStaffTab','workshop']);
  if(!mech)f('inventory',t('ntkAttn'),_ntLoaded().year?_bkAttnRows(getBikes()).length:null,'',['_on_goInventoryBikes']);
  else f('inventory',t('dashParts'),_ntLoaded().inv?(S.inventory||[]).filter(it=>{const n=Number(it.qty)||0,lo=Number(it.low_threshold)||0;return n<=0||(lo>0&&n<=lo);}).length:null,'',['setStaffTab','inventory']);
  f('badgereq',t('ntkBdr'),Array.isArray(S._bdrRows)?S._bdrRows.filter(x=>x.status==='pending'&&!x.hidden_at).length:null,'',['setStaffTab','badgereq']);
  if(S._storeReady)f('store',t('ntkStoOrd'),S._stoWaitN,'',['setStaffTab','store']);
  return out;
}
function _n6uDashCards(ids){
  const card=(id,title,body)=>`<div class="form-section dash-card" data-dash="${id}"><h2 class="form-title">${esc(title)}</h2>${body}</div>`;
  let out='';
  if(_deskTabOk('volunteers')){
    const W=S.vm;let body;
    if(!W||!Array.isArray(W.shifts))body=_n6uDashRow(t('dashVolLoad'),null,['_n6uGoVol','shift']);
    else{
      const sh=W.shifts.filter(x=>ids.has(x.session_id)),c={in:0,wait:0,out:0,asked:0};
      sh.forEach(x=>{const st=_n6uVolState(x);if(st in c)c[st]++;});
      const first=(sh[0]||{}).session_id||[...ids].find(_n6uVolOn)||'';
      body=sh.length?[['in','zdFigIn'],['wait','zdFigWait'],['out','zdFigOut'],['asked','zdFigAsked']].filter(([k])=>c[k]).map(([k,l])=>_n6uDashRow(t(l),c[k],['_n6uToVol',first])).join('')
        :_emptyState(t('dashVolNone'));
    }
    out+=card('vol',t('dashVolToday'),body);
  }
  // Waiting on the office (staff round s10, item 34; it was People waiting): every queue waiting for staff, each a count that
  // opens its list, for the sections this account has. Nothing is read for it: the applications are counted by their probe
  // (_appsProbe) until People or the bell has read them, and until then the card offers the way to them.
  {
    const ok=_deskTabOk,rows=[],r=(key,n,go)=>{if(n)rows.push(_n6uDashRow(t(key).replace('{0}',n),null,go));};
    if(ok('community')){
      const ca=Array.isArray(S._caApps)?_caPending().length:S._caWaitN;
      if(ca==null)rows.push(_n6uDashRow(t('dashPplApps'),null,['_on_goCommunity','applications']));else r('ntApps',ca,['_on_goCommunity','applications']);
      r('ntLearn',Array.isArray(S._laApps)?_laPending().length:S._laWaitN,['_on_goCommunity','learning']);
      if(_ntLoaded().riders)r('ntBday',_bdTodayOpen().length,['_on_goCommunity','birthdays']);
      r('ntFlags',_pplWaitN(),['_on_goCommunity','flagged']);
      {const f=globalThis['_fup'+'Due'];if(typeof f==='function')r('ntFup',f(),['_on_goCommunity','followups']);} // follow-ups due today or overdue (s10b): People's part, by name
    }
    if(ok('badgereq'))r('ntBdr',(S._bdrRows||[]).filter(x=>x.status==='pending'&&!x.hidden_at).length,['setStaffTab','badgereq']);
    if(S._storeReady&&ok('store'))r('stoWaitBadge',S._stoWaitN,['setStaffTab','store']);
    if(S._storeReady&&ok('payments'))r('payOwedBadge',S._payOwedN,['_on_goPayRefunds']);
    if(ok('workshop'))r('dashWsOpen',_dashWsOpen(),['setStaffTab','workshop']);
    if(['community','badgereq','store','payments','workshop'].some(ok))out+=card('office',t('dashOffice'),rows.join('')||_emptyState(t('dashPplNone')));
  }
  if(_deskTabOk('queue')){
    const td=todayStr(),ed=_editOk('queue'),adm=isAdmin();
    const open=(S.sessions||[]).filter(s=>s&&s.status!=='deleted'&&String(s.session_date||s.id).slice(0,10)<td&&(adm||!_apprSessIds.has(s.id))).map(s=>[s,_coCount(s.id)]).filter(x=>x[1])
      .sort((a,b)=>String(b[0].session_date||b[0].id).localeCompare(String(a[0].session_date||a[0].id)));
    const body=open.length?open.slice(0,8).map(([s,n])=>{const d=String(s.session_date||s.id).slice(0,10);
      return _n6uDashRow(t('ntiCoOpen').replace('{0}',_coXDay(d)+' · '+_evName(s)).replace('{1}',String(n)),null,ed?['_coXGo',s.id]:['_n6uToBk',s.id]);}).join('')
      +`<button type="button" class="btn-sm btn-muted" id="dash-ong" aria-haspopup="dialog" data-on-click="${_on('_ongOpen')}">${esc(t('ongAll').replace('{0}',open.length))}</button>`:_emptyState(t('dashOpenNone'));
    out+=card('open',t('dashOpenNights'),body);
  }
  return out;
}

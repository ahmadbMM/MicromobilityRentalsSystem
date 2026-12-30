function _anObjId(o){if(!o||typeof o!=='object')return 0;let n=_anIds.get(o);if(!n){n=++_anIdN;_anIds.set(o,n);}return n;}
const _AN_ST={waiting:1,active:2,done:3,noshow:4,cancelled:5,removed:6,waitlist:7};
function _anRowsSum(q){
  let h=q.length|0;
  for(let i=0;i<q.length;i++){const e=q[i];if(!e)continue;
    h=(Math.imul(h,31)+(_AN_ST[e.status]||9)+(e.paid?16:0)+(((Number(e.price)||0)*32)|0)+((e.rideDuration|0)<<3)+((e.ratingBike|0)<<6)+((e.ratingExp|0)<<10)
      +((e.purchases&&e.purchases.length|0)<<14)+((e.addons&&e.addons.length|0)<<17)+(e.assignedBikeId?_anStrSum(e.assignedBikeId)<<20:0)
      +((e.approval==='approved'?1:e.approval==='rejected'?2:e.approval?3:0)<<24)+(e.card_amount!=null?(Number(e.card_amount)|0)<<4:0)+((Number(e.height)|0)<<2)
      +(e.pay_method?_anStrSum(e.pay_method)<<26:0))|0;} // the method decides card, cash or not recorded (2026-10-28)
  return h;
}
function _anStrSum(v){const s=String(v);let n=0;for(let i=0;i<s.length;i++)n=(n*33+s.charCodeAt(i))|0;return n;}
function _anSalesSum(rows){let h=rows.length|0;for(let i=0;i<rows.length;i++){const r=rows[i];if(!r)continue;h=(Math.imul(h,31)+(r.pay==='paid'?1:r.pay==='refunded'?2:r.pay==='team'?3:4)+((Number(r.qty)|0)<<3)+(((Number(r.price)||0)*8)|0))|0;}return h;}
function _anModelKey(){
  const q=S.queue||[],cs=S.cashSales||[],id=_anObjId;
  // + the product, the targets, the registrations (billed to companies) and each session's status (held or to come):
  // the staff review, 2026-10-28, S08-analytics-01/-02/-04/-05
  let tg='';try{tg=JSON.stringify(_biz('kpi_targets',null));}catch(_){}
  _n6pCsEnsure();
  return[S._n6pCsV||0,id(S.queue),_anRowsSum(q),id(S.cashSales),_anSalesSum(cs),id(S.sessions),(S.sessions||[]).length,(S.sessions||[]).map(s=>s&&s.status).join(),id(S.bikes),(S.bikes||[]).map(b=>b&&b.status).join(),
    id(S.customers),(S.customers||[]).length,id(S.inventory),id(S.anWeather),id(S._tpl),id(S._extraBikes),id(S.riders),(S.riders||[]).length,
    S.analyticsRange,S.analyticsDateFrom||'',S.analyticsDateTo||'',S.anSession||'',S.anKind||'',tg,S.lang,_langLoaded(S.lang),S.anRevTarget||0,_vatRate(),S.analyticsTrendSort||'',S.analyticsTrendDir||0,
    todayStr(),S.staffRole||'',document.documentElement.getAttribute('data-theme')||'',S._anSrvV||0].join('\u0001');
}
// The Reserve funnel (the Reserve research, 2026-11-10, row 20): how many booking attempts of the last 30 days reached each
// step, from the app and the website (reserve_funnel, 20261111050000). Fetched once a visit; nothing before the database has it.
// The card fills its own box when the counts come (never a repaint of Analytics under the reader).
function _rsFnlCard(){
  if(S._rsFnl===undefined){S._rsFnl=null;
    Promise.resolve(sb&&sb.rpc('staff_reserve_funnel',{p_days:30})).then(r=>{S._rsFnl=r&&!r.error&&Array.isArray(r.data)?r.data:false;const el=document.getElementById('an-rsf');if(el)el.innerHTML=_rsFnlInner();}).catch(()=>{S._rsFnl=false;});}
  return`<div id="an-rsf">${_rsFnlInner()}</div>`;
}
function _rsFnlInner(){
  if(!S._rsFnl)return'';
  const rows=S._rsFnl,sum=(ev,src)=>rows.filter(r=>r.ev===ev&&(!src||r.src===src)).reduce((a,r)=>a+(Number(r.visits)||0),0),top=Math.max(1,sum('list'));
  const head=`<div class="chart-card-title">${t('anRsTitle')}</div><div class="chart-card-sub">${t('anRsSub')}</div>`;
  if(!rows.length)return`<div class="chart-card">${head}<p class="an-muted-600">${t('anRsNone')}</p></div>`;
  return`<div class="chart-card">${head}${['list','pick','step2','step3','waiver','confirm','booked','waitlisted','refused','place_gone'].map(ev=>{
    const v=sum(ev);if(!v&&['waitlisted','refused','place_gone'].includes(ev))return'';const pct=Math.round(v/top*100);
    return`<div class="an-funnel-row an-mb10"><div class="an-funnel-head"><span>${t('anRsEv_'+ev)}</span><span>${v} <span class="an-muted-600">${pct}% · ${t('anRsApp')} ${sum(ev,'app')} · ${t('anRsSite')} ${sum(ev,'site')}</span></span></div><div class="an-funnel-track"><div class="an-pfill" data-cssv="${_cssv({'--an-w':pct+'%','--an-bg':'var(--green)'})}"></div></div></div>`;}).join('')}</div>`;
}
// From the sign-in page to the booking (the owner, 2026-12-25): the nameless visits of the last seven days beside the weeks
// before (staff_visit_counts, 20261227120000), what refused them, how they got in, and what the counts say of Home and the
// bikes. The menu narrows picked and booked to one kind of ride. Fetched once a visit and again per kind; no card before the
// database has it. The answer fills its own box, so the menu keeps the focus and nothing else is drawn again.
function _vcCard(){if(S._vc===undefined)_vcLoad('');return`<div id="an-vc">${_vcHtml()}</div>`;}
async function _vcLoad(k){
  _READ_RPC.add('staff_visit_counts').add('staff_login_rescues'); // reads: a view-only account may ask
  const n=S._vcN=(S._vcN||0)+1;S._vcK=k;if(!S._vc)S._vc=null;
  const ask=async(f,a)=>{try{return await sb.rpc(f,a);}catch(e){return{error:e};}};
  const [r,q]=await Promise.all([ask('staff_visit_counts',{p_kind:k||null}),S._vcSl?null:ask('staff_login_rescues',{p_days:35})]);
  if(n!==S._vcN)return;
  if(q&&!q.error&&Array.isArray(q.data))S._vcSl=q.data;
  S._vc=r&&!r.error&&r.data&&r.data.ok?r.data:{off:r&&r.error&&!_rpcAbsent(r.error)?2:1};
  const b=document.getElementById('an-vc-b'),el=document.getElementById('an-vc');
  if(b&&S._vc.bars)b.innerHTML=_vcBody();else if(el)el.innerHTML=_vcHtml();
}
function _vcAgain(){S._vc=null;return _vcLoad(S._vcK||'');}
function _vcHtml(){
  const v=S._vc,head=`<div class="chart-card-title">${t('anVcTitle')}</div><div class="chart-card-sub">${t('anVcSub')}</div>`;
  if(!v)return`<div class="chart-card an-vc-wait" aria-busy="true">${head}</div>`; // its room, until the counts come
  if(v.off===1)return'';
  if(v.off)return`<div class="chart-card">${head}<p class="an-muted-600">${t('errConnection')}</p><div class="an-vc-re"><button type="button" class="btn-secondary an-btn-sm" data-on-click="${_on('_vcAgain')}">${t('retryBtn')}</button></div></div>`;
  if(!v.rows.length&&!v.bars.now.door&&!S._vcK)return`<div class="chart-card">${head}<p class="an-muted-600">${t('anVcNone')}</p></div>`;
  return`<div class="chart-card"><div class="an-vc-head"><div>${head}</div><select class="filter-select" aria-label="${esc(t('anKindLabel'))}" data-on-change="${_on('_vcLoad',_P('value'))}"><option value="">${t('anKindAll')}</option>${v.kinds.map(k=>`<option value="${esc(k)}"${S._vcK===k?' selected':''}>${esc(_evKindName(k))}</option>`).join('')}</select></div><div id="an-vc-b">${_vcBody()}</div></div>`;
}
// A row's words; a word this build does not know is shown as it is.
function _vcLbl(g,x){
  const p=x.split(' '),kn=k=>k&&(k==='jcc'?t('landJccCardTitle'):_evKindName(k)),tt=(k,d)=>{const s=t(k);return s===k?d:s;};
  if(g==='no')return tt('anVcNo_'+(x==='many'?'locked':x),x);
  if(g==='way')return x==='new'?t('naBtn'):tt('anVcW_'+x,x);
  if(g==='app')return{instagram:'Instagram',snapchat:'Snapchat',tiktok:'TikTok'}[x]||tt('anVcA_'+x,x);
  if(g==='lang')return(LANGS.find(l=>l.code===x)||{label:x}).label;
  if(g==='card'){const c={ticket:t('anVcC_ticket'),info:t('infoDetails'),soon:t('landUp'),survey:t('svyKick'),shop:t('mchKick'),free:t('anVcC_free'),feat:t('landFy'),race:t('evBuName'),t100:t('evT1Name')}[p[0]];return[c,c&&p[0]!=='soon'&&p[0]!=='feat'&&p[0]!=='info'?'':kn(p[1])].filter(Boolean).join(' · ')||(p[0]==='night'?kn('jcc'):x);}
  if(g==='hop')return t(p[0]==='found'?'anVcHopF':'anVcHopE')+' · '+(p[1]==='ios'?'iPhone':t('logCatOther'));
  return x==='first'?t('rrWhoFirst'):x==='back'?t('anVcBack'):x==='wl'?t('anVcWl'):x==='unk'?t('anVcUnk'):g==='qty'?t('anRiders')+': '+(x==='3'?'3+':x):x;
}
function _vcBody(){
  const v=S._vc,w=Number(v.weeks)||0,avg=n=>{const a=(Number(n)||0)/w;return a>=10||Number.isInteger(a)?Math.round(a):a.toFixed(1);},pc=(n,d)=>d?Math.round(n/d*100)+'%':'';
  const bar=(k,l)=>{const a=v.bars.now[k],b=v.bars.was[k],f=(n,p,c,x)=>`<div class="an-vc-l"><span>${x}</span><div class="an-funnel-track"><div class="an-pfill" data-cssv="${_cssv({'--an-w':p||'0%','--an-bg':c})}"></div></div><span><b>${n}</b> ${p}</span></div>`;
    return`<div class="an-vc-bar"><div class="an-vc-t">${t(l)}</div>${f(a,pc(a,v.bars.now.door),'var(--green)',t('histRange7'))}${w?f(avg(b),pc(b,v.bars.was.door),'var(--muted-l)',t('anVcWas')):''}</div>`;};
  const tb=(h,rows,bk)=>rows.length?`<div><h3 class="an-vc-h">${h}</h3><table class="analytics-trend-table an-vc-tb"><thead><tr><th><span class="sr-only">${h}</span></th><th class="ck-num">${t('histRange7')}</th>${w?`<th class="ck-num">${t('anVcWas')}</th>`:''}${bk?`<th class="ck-num">${t('anFunnelBooked')}</th>`:''}</tr></thead><tbody>${rows.map(r=>`<tr><td><bdi>${esc(r.l)}</bdi></td><td class="ck-num">${r.n}</td>${w?`<td class="ck-num">${avg(r.n0)}</td>`:''}${bk?`<td class="ck-num">${pc(r.b,r.n)||'\u2014'}</td>`:''}</tr>`).join('')}</tbody></table></div>`:'';
  const g=(...gs)=>{const m=new Map();gs.forEach(k=>v.rows.filter(r=>r.g===k).forEach(r=>{const l=_vcLbl(k,String(r.x)),o=m.get(l);if(o)['n','b','n0','b0'].forEach(f=>{o[f]+=r[f];});else m.set(l,{...r,l});}));return[...m.values()];};
  // the passwords let in with a small slip, by day: the same seven days, and the same weeks before
  const td=todayStr(),ago=d=>Math.round((Date.parse(td)-Date.parse(d))/864e5),sl=(a,b)=>(S._vcSl||[]).reduce((n,r)=>{const d=ago(r.day);return n+(d>=a&&d<b?Number(r.n)||0:0);},0);
  const door=[...(S._vcSl&&S._vcSl.length?[{l:t('anVcSlip'),n:sl(0,7),n0:sl(7,7+7*w)}]:[]),...g('hop')];
  return`<div class="an-vc-bars">${bar('door','anVcDoor')}${bar('in','anVcIn')}${bar('pick','anVcPick')}${bar('book','anVcBook')}</div><div class="an-vc-grid">${tb(t('anVcWhy'),g('no'))}${tb(t('anVcWays'),g('way'),1)}${tb(t('anVcApps'),g('app'),1)}${tb(t('anVcAtDoor'),door)}${tb(t('anVcCards'),g('card'),1)}${tb(t('anVcBikes'),g('who','qty','wl'),1)}${tb(t('settingsLanguage'),g('lang'),1)}${tb(t('anVcFrom'),g('from'),1)}</div>`;
}
function renderAnalytics(){
  _stLoad('analytics');
  if(S.anRevTarget==null){try{S.anRevTarget=Number(localStorage.getItem('cq_an_rev_target'))||0;}catch(e){S.anRevTarget=0;}}
  if(S.anWeather==null){try{const _c=JSON.parse(localStorage.getItem('cq_weather')||'null');if(_c&&_c.w&&Date.now()-_c.at<86400000){S.anWeather=_c.w;S._anWeatherDone=true;}}catch(e){}}
  try{_anEnsureWeather();}catch(e){}
  if(S.analyticsRange==='custom')S.analyticsRange='all'; // 'custom' (last-N) range was removed; fall back to All time
  const cont=document.getElementById('tab-analytics');if(!cont)return;
  if(S.dataLoaded){_rpRun('rate',()=>showRatingsReport('team'));_rpRun('bf',()=>showRatingsReport('bf'));_rpRun('height',()=>printHeightBikeReport());}
  const c=_anCache;
  if(c&&c.key&&c.el===cont&&c.first&&cont.firstElementChild===c.first&&c.key===_anModelKey()){
    _applyAnView(document.querySelector(`#tab-analytics .an-nav-btn[data-anview="${S.anView}"]`)?S.anView:'overview');
    return;
  }
  _cashScope(_renderAnalyticsNow);
  if(_anCache&&_anCache.el===cont)_anCache.key=_anModelKey(); // after the build: it may have settled the range and the session focus
}
// The markup of each sub-view, cut at its anchors; a lazy section (<!--an-lazy:x-->) is computed
// the first time its view is drawn.
const _AN_ANCHOR_RE=/<div class="an-anchor" data-anview="([a-z]+)"><\/div>/g;
function _anChunk(p){
  const c=_anCache;
  if(p.html.indexOf('<!--an-lazy:')<0)return p.html;
  return p.html.replace(/<!--an-lazy:([a-z]+)-->/g,(_,k)=>{if(c.lazyHtml[k]==null)c.lazyHtml[k]=c.lazy[k]?_cashScope(c.lazy[k]):'';return c.lazyHtml[k];});
}
function _anMount(html,lazy){
  const cont=document.getElementById('tab-analytics');if(!cont)return;
  const parts=[];let head='',last=0,view=null,m;_AN_ANCHOR_RE.lastIndex=0;
  while((m=_AN_ANCHOR_RE.exec(html))){const chunk=html.slice(last,m.index);if(view===null)head=chunk;else parts.push({view,html:chunk});view=m[1];last=_AN_ANCHOR_RE.lastIndex;}
  if(view===null)head=html;else parts.push({view,html:html.slice(last)});
  _anCache={key:null,el:cont,parts,lazy:lazy||{},lazyHtml:{},painted:new Set(),first:null};
  const v=parts.some(p=>p.view===S.anView)?S.anView:'overview';
  _anCache.painted.add(v);
  cont.innerHTML=head+parts.map(p=>'<div class="an-anchor" data-anview="'+p.view+'"></div>'+(p.view===v?_anChunk(p):'')).join('');
  _anCache.first=cont.firstElementChild;
  // Every anchor must be a direct child, one per part, for the later fills to land; markup that
  // breaks that is drawn whole, as before.
  if(cont.querySelectorAll(':scope > .an-anchor').length!==parts.length){
    parts.forEach(p=>_anCache.painted.add(p.view));
    cont.innerHTML=head+parts.map(p=>'<div class="an-anchor" data-anview="'+p.view+'"></div>'+_anChunk(p)).join('');
    _anCache.first=cont.firstElementChild;
  }
  _cssvApply(cont); // the bars' widths and the colours from the data (data-cssv)
  // show only the active sub-tab's sections; a view that has left Analytics lands on Overview
  _applyAnView(document.querySelector(`#tab-analytics .an-nav-btn[data-anview="${S.anView}"]`)?S.anView:'overview');
}
// The sessions still to come in the range, a line of their own (the staff review, 2026-10-28, S08-analytics-04): how
// many, and the places booked on them now (_placesTaken) of the places they offer.
function _anYUpHtml(up){
  if(!up||!up.length)return'';
  const cap=up.reduce((a,s)=>a+_placesCap(s),0),took=up.reduce((a,s)=>a+_placesTaken(s),0);
  return`<div class="an-fc-note an-up-line">${esc(_tnk('anUpLine',cap,2).replace('{0}',up.length).replace('{1}',took).replace('{2}',cap))}</div>`;
}
// By product (S08-analytics-05): one row a product for the range's dates (the session focus and the product picked
// aside, so they compare), over its sessions held: those that ran, the rides, places used of places offered
// (_anYOcc), the no-show rate, the fares collected, what is owed at the desk and billed to companies, and our money
// per ride and per session (_anYOurs). The product picked is marked.
function _anYProductHtml(ss){
  const qbs=_qBySession(),by=new Map();
  (ss||[]).forEach(s=>{const k=_anYKind(s);let a=by.get(k);if(!a)by.set(k,a=[]);a.push(s);});
  const rows=_anYKinds.filter(([k])=>by.has(k)).map(([k,l])=>{
    const g=by.get(k),oc=_anYOcc(g,sid=>qbs.get(sid)||[]),q=[];
    g.forEach(s=>{if(_anYHeld(s))q.push(...(qbs.get(s.id)||[]));});
    const rides=q.filter(_isRide),no=q.filter(e=>e.status==='noshow').length,ours=rides.filter(_anYOurs),owe=rides.filter(e=>!e.paid),money=_amountOf(ours);
    return{k,l,oc,rides:rides.length,nsr:rides.length+no?Math.round(no/(rides.length+no)*100):0,fares:_revenueOf(q),pend:_dueOf(owe.filter(e=>_anYOurs(e)&&!_anYBilled(e))),
      billed:_amountOf(owe.filter(_anYBilled)),perRide:ours.length?Math.round(money/ours.length*100)/100:0,perSess:oc.n?Math.round(money/oc.n):0};
  });
  if(!rows.length)return'';
  const bc=rows.some(r=>r.billed>0),m=v=>_money(v); // _money isolates the figure itself
  return`<div class="chart-card an-prod-card"><div class="chart-card-title">${t('anByProduct')}</div><div class="chart-card-sub">${t('anByProductSub')}</div>
    <div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="an-scroll-x"><table class="t-cards analytics-trend-table an-w100 an-prod" data-nosort><thead><tr><th>${t('anKindLabel')}</th><th>${t('anSessionsHeld')}</th><th>${t('anColRiders')}</th><th>${t('anPlacesUsed')}</th><th>${t('anNoShowRate')}</th><th>${t('repFares')}</th><th>${t('anColPending')}</th>${bc?`<th>${t('anBilledCo')}</th>`:''}<th>${t('anRevPerRide')}</th><th>${t('anAvgPerSession')}</th></tr></thead>
    <tbody>${rows.map(r=>`<tr data-kind="${r.k}"${S.anKind===r.k?' class="an-prod-on"':''}><td>${t(r.l)}</td><td>${r.oc.n}</td><td>${r.rides}</td><td><span><bdi>${r.oc.used} / ${r.oc.cap}</bdi> · ${r.oc.pct}%</span></td><td>${r.nsr}%</td><td>${m(Math.round(r.fares))}</td><td>${m(Math.round(r.pend))}</td>${bc?`<td>${m(Math.round(r.billed))}</td>`:''}<td>${m(r.perRide)}</td><td>${m(r.perSess)}</td></tr>`).join('')}</tbody></table></div></div>`;
}
function _renderAnalyticsNow(){
  try{_anSrv(AN_EPOCH,todayStr());}catch(_){} // all time on the server: the "All" label, its strip, the Months view
  const allQ=getQueue();
  const allSess=allSessions();

  let sessCandidates=_anRangeSessions(allSess); // deleted out, KSA date-string boundaries
  const _anRangeList=[...sessCandidates]; // range-filtered list (for the session dropdown)
  _anSessionInRange(_anRangeList); // a focus left over from another range would zero every card
  if(S.anSession&&S.anSession!=='all')sessCandidates=sessCandidates.filter(s=>s.id===S.anSession); // optional single-session focus
  const sessIds=new Set(sessCandidates.map(s=>s.id));
  const queue=allQ.filter(e=>sessIds.has(e.sessionId));
  const sessions=sessCandidates;
  // One definition of a ride (the staff review, 2026-10-28, S08-analytics-18): _isRide, the owner's 12 August cutover
  // (before it a paid booking, from it a check-in), as "Number of Rides" always counted. Every other figure counted
  // status done, so June to mid-August's paid rides never checked out were missing from all of them. done keeps its name.
  const done=queue.filter(_isRide);
  // Completed rides per session, built once. The per-session cards below used to filter the whole
  // done list once per session, several times over - quadratic on "All time", on every repaint.
  const doneBySess=new Map();done.forEach(e=>{let a=doneBySess.get(e.sessionId);if(!a)doneBySess.set(e.sessionId,a=[]);a.push(e);});
  const _dn=sid=>doneBySess.get(sid)||[];
  // The range's rows by session, built once: the best-session card below filtered the whole range once
  // per session (2026-10-05), and the trend table and the CSV read it too.
  const qBySessR=new Map();queue.forEach(e=>{let a=qBySessR.get(e.sessionId);if(!a)qBySessR.set(e.sessionId,a=[]);a.push(e);});
  const _qs=sid=>qBySessR.get(sid)||[];
  // Sessions held and sessions to come (S08-analytics-04): every rate reads the held ones (_anYHeld) - occupancy and
  // the seats offered over those that ran (_anYOcc) - and the ones to come are a line of their own.
  const heldSess=sessions.filter(_anYHeld),heldIds=new Set(heldSess.map(s=>s.id));
  const upSess=sessions.filter(s=>!_anYHeld(s)&&s.status!=='cancelled'&&!s.cancelled_at);
  const qHeld=queue.filter(e=>heldIds.has(e.sessionId)),doneHeld=done.filter(e=>heldIds.has(e.sessionId));
  const occ=_anYOcc(heldSess,_qs);
  const heldRan=heldSess.filter(s=>_qs(s.id).some(e=>_isRide(e)||e.status==='noshow'));
  if(!S.ridersLoaded&&done.some(e=>!e.paid&&_rideKind(_sessGet(e.sessionId))==='petromin'))_anYRiders(); // billed to companies needs the registrations
  // Weekday keys come off the booking row, which the booking call accepts as sent. Only the seven
  // real day names are counted, so nothing else can reach the busiest-day card or its label.
  const _DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const _isDay=d=>_DAYS.indexOf(d)>=0;
  // A bike type's label as HTML. The type comes off the booking row, so a value that is not one of
  // ours is text: escaped here (a label typeLabel already made safe comes back changed and is left
  // alone, so nothing is escaped twice).
  const _tl=k=>{const m=typeLabel(k);return m===k?esc(k):m;};
  const _tcls=k=>Object.prototype.hasOwnProperty.call(TYPE_CLS,k)?TYPE_CLS[k]:'type-any';
  // Revenue counts a booking the moment it is marked PAID — no check-in or completion
  // needed. Cancelled/removed rows stay out (refunds/mistakes).
  const _paidRows=arr=>arr.filter(e=>e.paid&&e.status!=='cancelled'&&e.status!=='removed'&&!_paidToOrg(e)); // money rows: a transfer to the organiser is not ours
  const noshow=qHeld.filter(e=>e.status==='noshow'); // of the sessions held (S08-analytics-04)
  // Product sales for the in-range sessions (cashier sales + rental add-ons)
  const anSalesLines=_cashLinesOf(sessIds);
  const anSales=_salesTotals(anSalesLines);
  const anTopItems=(()=>{const c={};anSalesLines.filter(l=>l.cat!=='__discount__'&&l.cat!=='__cardmeta__'&&l.pay!=='refunded'&&(Number(l.qty)||0)>0).forEach(l=>{const k=l.name||'—';if(!c[k])c[k]={name:k,qty:0,value:0};c[k].qty+=(Number(l.qty)||0);c[k].value+=l.pay==='house'||l.pay==='team'?0:(Number(l.qty)||0)*(Number(l.price)||0);});return Object.values(c).sort((a,b)=>b.qty-a.qty||b.value-a.value).slice(0,8);})();
  // ── Approved onto the social ride ──────────────────────────────────────────
  // On an approval ride, staff pick who comes, so "approved" IS the attendance decision —
  // the number worth watching is how many DIFFERENT people that reached. A rider approved on
  // six Saturdays is one customer here, which is what makes this a reach number rather than
  // an attendance one. Cancelled and removed rows are out: a place given back was not taken.
  const _apprRangeIds=new Set(sessCandidates.filter(s2=>_isApprovalRide(s2)).map(s2=>s2.id));
  const _apprRows=allQ.filter(e=>_apprRangeIds.has(e.sessionId)&&e.approval==='approved'
    &&e.status!=='cancelled'&&e.status!=='removed');
  // Identity: the account when there is one, otherwise name+digits — staff add riders by hand
  // and those rows carry no customer_id, and counting each of them as a new person would
  // quietly inflate exactly the number this card exists to report.
  const _apprWho=e=>e.customerId||('n:'+String(e.name||'').trim().toLowerCase()+'|'+String(e.phone||'').replace(/\D/g,''));
  const apprUnique=new Set(_apprRows.map(_apprWho)).size;
  const apprTotal=_apprRows.length;
  const apprAvg=apprUnique?Math.round(apprTotal/apprUnique*10)/10:0;

  // Rider height distribution for the dashboard (riders in range with a valid height)
  const _htVals=queue.filter(e=>e.status!=='cancelled'&&e.status!=='removed').map(e=>Number(e.height)).filter(h=>h>=100&&h<=250);
  const _htAvg=_htVals.length?Math.round(_htVals.reduce((a,b)=>a+b,0)/_htVals.length):0;
  const _htBk=[['<160',0],['160-169',0],['170-179',0],['180+',0]];
  _htVals.forEach(h=>{if(h<160)_htBk[0][1]++;else if(h<170)_htBk[1][1]++;else if(h<180)_htBk[2][1]++;else _htBk[3][1]++;});
  const _htMax=Math.max(1,..._htBk.map(b=>b[1]));
  const heightCard=`<div class="chart-card"><div class="chart-card-title">${t('anHeightTitle')}</div><div class="chart-card-sub">${t('anHeightSub')}</div><div class="an-ht-head"><span class="an-ht-avg">${_htAvg||'\u2014'}${_htAvg?' cm':''}</span><span class="an-muted-12">${t('anHeightAvg')} \u00b7 ${_htVals.length} ${t('anRiders').toLowerCase()}</span></div>${_htBk.map(([l,n])=>`<div class="analytics-bar-row"><div class="analytics-bar-label an-minw66">${l} cm</div><div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(n/_htMax*100))+'%','--an-bg':'var(--blue)'})}"></div></div><div class="analytics-bar-value">${n}</div></div>`).join('')}</div>`;

  function _rangeBar(){
    const _sh=heldRan.length; // sessions held (S08-analytics-04)
    const _td=done.length;
    const rangeLabels={all:S._anSrvHas?t('anAllTimeReal'):t('anAllTime'),week:t('wkThis'),lastweek:t('anLastWeek'),month:t('anThisMonth'),year:t('anThisYear')||'This Year',custom:t('anCustom')||'Custom',daterange:t('anDateRange')||'Date Range'}; // "All" is all time once the server's totals answer (M14)
    return`<div class="an-range-bar">
      <span class="an-range-label">${t('anShowing')}</span>
      ${['week','lastweek','month','year','all','daterange'].map(r=>
        `<button type="button" class="filter-pill${S.analyticsRange===r?' active':''}" aria-pressed="${(S.analyticsRange===r)?'true':'false'}" data-on-click="${_on("setAnRange",r)}">${rangeLabels[r]}</button>`
      ).join('')}
      <div class="an-range-fields">${S.analyticsRange==='daterange'?`
        <label class="an-fld"><span>${t('anFromDate')}</span><input aria-label="${esc(t('anFromDate'))}" type="date" value="${esc(S.analyticsDateFrom||'')}"
          class="an-date"
          data-on-change="${_on("_on_renderAnalytics_1",_EV,_EL)}"></label>
        <label class="an-fld"><span>${t('anToDate')}</span><input aria-label="${esc(t('anToDate'))}" type="date" value="${esc(S.analyticsDateTo||'')}"
          class="an-date"
          data-on-change="${_on("_on_renderAnalytics_2",_EV,_EL)}"></label>
      `:''}
      ${_fPanel('an',`<label class="an-fld"><span>${t('anSessionLabel')}</span>
      ${_spk(`<select id="an-sess-sel" class="filter-select" aria-label="${esc(t('colSession'))}" data-on-change="${_on("_on_renderAnalytics_3",_EV,_EL)}">
        <option value="all"${(S.anSession==='all'||!S.anSession)?' selected':''}>${t('anSessionAll')}</option>
        ${_anRangeList.slice().sort(_sessOrder).map(s=>`<option value="${esc(s.id)}"${S.anSession===s.id?' selected':''}>${esc(_sessLabel(s))}${s.location?' · '+esc(s.location):''}</option>`).join('')}
      </select>`)}</label>
      <label class="an-fld"><span>${t('anKindLabel')}</span>
      <select class="filter-select an-kind-sel" aria-label="${esc(t('anKindLabel'))}" data-on-change="${_on('_anYKindSet',_P('value'))}">
        <option value="all"${_anYKindOn()?'':' selected'}>${t('anKindAll')}</option>
        ${_anYKinds.map(([k,l])=>`<option value="${k}"${S.anKind===k?' selected':''}>${t(l)}</option>`).join('')}
      </select></label>
      ${_svBar('analytics')}`,'',[{isOn:()=>!!S.anSession&&S.anSession!=='all',clear:()=>{S.anSession='all';}},{isOn:_anYKindOn,clear:()=>{S.anKind='all';}}],renderAnalytics)}<span class="result-count an-ml4">${_sh} ${t('anSessionsHeld').toLowerCase()} · ${_td} ${t('anRidesLabel')}</span></div>
    </div>
`;
  }

  

  
  const revCollected=_revenueOf(queue);
  // Pending is what riders owe at the desk (S08-analytics-02): the organiser's places (_anYOurs) and the rides a company
  // pays on its invoice (_anYBilled, their own figure) are not. The collection rate reads the two together.
  const unpaid=done.filter(e=>!e.paid),billedRows=unpaid.filter(_anYBilled),pendRows=unpaid.filter(e=>_anYOurs(e)&&!_anYBilled(e));
  const revPending  =_dueOf(pendRows),revBilled=_amountOf(billedRows);
  const revTotal    =revCollected+revPending;

  function excVAT(v){return v/(1+_vatRate());}
  function sarBoth(v,precision=0){
    const r=x=>precision?Math.round(x*100)/100:Math.round(x); // through _money, the one format (2026-10-09)
    return`${_money(r(v))}<div class="an-vat">${_money(r(excVAT(v)))} <span class="an-fs10">${t('vatExcl')}</span></div>`;
  }
  const sessionsWithDone=heldRan; // the sessions held that ran (S08-analytics-04)
  const sessionsHeld=sessionsWithDone.length;
  // The per-ride, per-session and per-customer averages divide by rides that happened, so their
  // money is those rides' fares (paid or still owed). revTotal also holds places paid ahead for
  // nights not yet ridden and paid no-shows, which pushed "revenue per ride" well above any fare.
  // Our fares only (S08-analytics-02): an organiser's ride is out of the money and of the count it is divided by;
  // a ride a company pays on its invoice is our fare and stays. Per session: the sessions held.
  const doneOurs=done.filter(_anYOurs);
  const doneRev=_amountOf(doneOurs);
  const avgRevPerSession=sessionsHeld?Math.round(_amountOf(doneOurs.filter(e=>heldIds.has(e.sessionId)))/sessionsHeld):0;
  const collectionRate=revTotal>0?Math.round((revCollected/revTotal)*100):0;

  
  const totalDone=done.length;
  const uniqueCustIds=[...new Set(done.filter(e=>e.customerId).map(e=>e.customerId))];
  // Per-customer "rides" = distinct sessions attended (visits). A group booking creates one
  // entry per rider, all under the account holder, so counting entries over-counts the booker;
  // counting distinct sessions gives their real visit count.
  const custRideCounts={};
  (()=>{const _cs={};done.filter(e=>e.customerId).forEach(e=>{(_cs[e.customerId]=_cs[e.customerId]||new Set()).add(e.sessionId);});Object.keys(_cs).forEach(id=>{custRideCounts[id]=_cs[id].size;});})();
  const repeatCustomers=Object.values(custRideCounts).filter(c=>c>=2).length;
  const repeatRideCount=Object.values(custRideCounts).filter(c=>c>=2).reduce((s,c)=>s+c,0);
  // Completion, no-shows and cancellations over the sessions held (S08-analytics-04): a night still to come has its
  // cancellations and none of its rides yet.
  const totalAttempted=doneHeld.length+noshow.length;
  const noShowRate=totalAttempted>0?Math.round((noshow.length/totalAttempted)*100):0;
  const cancelCount=qHeld.filter(e=>e.status==='cancelled').length;
  const cancelRate=totalAttempted+cancelCount>0?Math.round(cancelCount/(totalAttempted+cancelCount)*100):0;
  // Off the waitlist (2026-10-09, P13): the riders the server stamped promoted (promoted_at), and how long they
  // waited from booking to the place, in hours; this was not reported before because nothing said when.
  const wlProm=(()=>{const w=queue.filter(e=>e.promotedAt&&e.status!=='cancelled'&&e.status!=='removed').map(e=>(Date.parse(e.promotedAt)-Date.parse(e.registeredAt||''))/36e5).filter(h=>isFinite(h)&&h>=0);return{n:w.length,h:w.length?Math.round(w.reduce((a,b)=>a+b,0)/w.length*10)/10:0};})();
  const noShowLost=Math.round(noshow.reduce((s,e)=>s+(e.paid||!_anYOurs(e)?0:(e.price??DEFAULT_PRICE)),0)); // a paid no-show's fare is in the drawer, not lost (2026-10-05); an organiser's place was never ours (S08-analytics-02)
  const noShowByDay=(()=>{const m={};noshow.forEach(e=>{if(_isDay(e.sessionDay))m[e.sessionDay]=(m[e.sessionDay]||0)+1;});
    return Object.fromEntries(_DAYS.filter(d=>m[d]).map(d=>[dayLabel(d),m[d]]));})();
  // Cash vs card mix: paid rentals (pay_method/card_amount) + cashier receipts (card meta lines).
  // Same row basis as revCollected (every paid row except cancelled/removed — a paid no-show's
  // money is in the drawer) and same whole-take attribution as the close-out (rental + add-ons).
  // Paid rows with no method are their own figure, Method not recorded, not cash (the staff review, 2026-10-28,
  // S08-analytics-03); purchases rung up on bookings go by the method recorded, cash without one (S05-core5-08).
  // Lockers beside rides and shop sales (2026-12-30): a locker's fee inside a paid booking and one rung up at the till, taken out
  // of the other two, so the three add up to what the two figures above came to.
  const moneyOf=(()=>{const r=v=>Math.round(v*100)/100,lb=r(_paidRows(queue).reduce((a,e)=>a+(_bookingRevenue(e)>0?_lkFeeOf(e):0),0)),lt=r(_salesTotals(_lkTillLines(anSalesLines)).collected);
    return{rides:r(revCollected-lb),shop:r(anSales.collected-lt),lockers:r(lb+lt),all:r(revCollected+anSales.collected)};})();
  const payMix=(()=>{const ms=_mnySum(_paidRows(queue));let card=ms.card,cash=ms.cash;
    [...sessIds].forEach(sid=>{const cc=_cashCardCash(sid),pu=_mnyPurch(_cashSessionLines(sid));card+=cc.card+pu.card;cash+=cc.cash+pu.cash;});
    return{card:Math.round(card),cash:Math.round(cash),unknown:Math.round(ms.unknown),online:Math.round(ms.online||0),wallet:Math.round(ms.wallet||0),transfer:Math.round(ms.transfer||0)};})();
  // The card share is of every riyal collected, the wallet and online buckets too (they have tiles of their own beside it).
  const payMixAll=payMix.card+payMix.cash+payMix.unknown+payMix.online+payMix.wallet+payMix.transfer;
  // Team-account consumption per member (products taken on the MM Team account). A till sale
  // keeps the member in team_name (a rental purchase line keeps it in team); reading .team off the
  // sale put every till line under "—".
  const teamByMember=(()=>{const m={};const add=(nm,v)=>{if(v<=0)return;const k=String(nm||'').trim()||'—';m[k]=(m[k]||0)+v;};
    (S.cashSales||[]).filter(r=>sessIds.has(r.session_id)&&r.pay==='team'&&r.category!=='__cardmeta__'&&r.category!=='__discount__').forEach(r=>add(r.team_name||r.team,(Number(r.qty)||0)*(Number(r.price)||0)));
    queue.forEach(e=>entryPurchases(e).forEach(p=>{if(p.pay==='team'&&p.cat!=='__discount__')add(p.team,(Number(p.qty)||0)*(Number(p.price)||0));}));
    return Object.fromEntries(Object.entries(m).sort((a,b)=>b[1]-a[1]).map(([k,v])=>[k,Math.round(v*100)/100]));})();
  // Occupancy, the one definition (_anYOcc, S08-analytics-10): places used over places offered on the sessions held
  // that ran, own bikes out but on Petromin, an approval ride's spots its places. Revenue per seat: what those
  // sessions earned (paid, and our rides still owed or billed) over the same places.
  const avgOccupancy=occ.pct;


  const totalSeatsOffered=occ.cap;
  const revPAS=totalSeatsOffered>0?(()=>{const q=[];heldRan.forEach(s=>q.push(..._qs(s.id)));return(_revenueOf(q)+_amountOf(q.filter(e=>!e.paid&&_isRide(e)&&_anYOurs(e))))/totalSeatsOffered;})():0;
  const completionRate=totalAttempted>0?Math.round((doneHeld.length/totalAttempted)*100):0;

  
  const typeBreak={};
  done.forEach(e=>{const rt=resolvedType(e);typeBreak[rt]=(typeBreak[rt]||0)+1;});
  const dayBreak={};
  done.forEach(e=>{if(_isDay(e.sessionDay))dayBreak[e.sessionDay]=(dayBreak[e.sessionDay]||0)+1;});
  const revByType={};
  _paidRows(queue).forEach(e=>{const rt=resolvedType(e);revByType[rt]=(revByType[rt]||0)+_bookingRevenue(e);});
  
  const revByDay={};
  const countByDay={};
  const paidOurs=done.filter(e=>e.paid&&_anYOurs(e)); // paid to us, not to a race's organiser (S08-analytics-02)
  // The weekday bars are the same money as Revenue by type and the Collected tile: fare and add-ons of every paid row
  // (they were the fares of rides ridden alone, and never added up to the card beside them; full review 2026-12-22, app74-4).
  _paidRows(queue).forEach(e=>{if(_isDay(e.sessionDay))revByDay[e.sessionDay]=(revByDay[e.sessionDay]||0)+_bookingRevenue(e);});
  paidOurs.forEach(e=>{
    if(!_isDay(e.sessionDay))return;
    countByDay[e.sessionDay]=(countByDay[e.sessionDay]||0)+1;
  });

  // Revenue per ride by type: the fares of paid rides that happened, over those same rides. It
  // used to divide ALL paid money of a type (paid-ahead nights and paid no-shows included) by the
  // paid completed rides alone.
  const typeRevPerRide={};
  (()=>{const sum={},cnt={};paidOurs.forEach(e=>{const ty=resolvedType(e);sum[ty]=(sum[ty]||0)+(e.price??DEFAULT_PRICE);cnt[ty]=(cnt[ty]||0)+1;});
    Object.keys(sum).forEach(ty=>{typeRevPerRide[ty]=sum[ty]/cnt[ty];});})();
  const typeColor={Road:'var(--text)',Hybrid:'var(--green)',Mountain:'var(--text)',Any:'var(--muted-l)'};
  const typeColorHex={Road:'#0c7a3d',Hybrid:'#58a17b',Mountain:'#123019',Any:'#8a938c'}; // green-family ladder: segments stay tellable without off-brand hues
  const dayColorHex=_thc('--green','#03ff89');
  const dayOrder=_DAYS;
  const dayBreakOrdered=Object.fromEntries(dayOrder.filter(d=>dayBreak[d]).map(d=>[dayLabel(d),dayBreak[d]]));
  const topType=Object.keys(typeBreak).sort((a,b)=>typeBreak[b]-typeBreak[a])[0]||'—';
  const topDay=Object.keys(dayBreak).sort((a,b)=>dayBreak[b]-dayBreak[a])[0]||'—';
  // Peak time-of-day: group completed rides by their session's time slot (e.g. "9:00 AM – 11:00 AM")
  const _sessTimeById=(()=>{const m={};sessions.forEach(s=>{m[s.id]=fmt12h(_sessRawTime(s));});return m;})();
  const timeBreak={};
  done.forEach(e=>{const tm=_sessTimeById[e.sessionId];if(tm)timeBreak[tm]=(timeBreak[tm]||0)+1;});
  const topTime=Object.keys(timeBreak).sort((a,b)=>timeBreak[b]-timeBreak[a])[0]||'—';
  const revPerRide=doneOurs.length>0?(doneRev/doneOurs.length):0;
  const revPerCustomer=(()=>{const c=doneOurs.filter(e=>e.customerId),n=new Set(c.map(e=>e.customerId)).size;return n?_amountOf(c)/n:0;})();
  const bestSession=sessionsWithDone.length
    ?sessionsWithDone.reduce((best,s)=>{
        const r=_revenueOf(_qs(s.id));
        return r>best.r?{s,r}:best;
      },{s:null,r:-1})
    :{s:null,r:0};

  
  // The minutes ridden by the Ride minutes tile's rule (_rideMinutes): the server's check-in and check-out first, and
  // nothing of a day or more (a rider closed out two nights later read "Longest ride 48 h" and lifted every average).
  const _durM=new Map();done.forEach(e=>{const d=_rideMinutes(e);if(d>0)_durM.set(e,d);});const _dm=e=>_durM.get(e)||0;
  const ridesWithDur=done.filter(e=>_durM.has(e));
  const avgDurOverall=ridesWithDur.length?Math.round(ridesWithDur.reduce((s,e)=>s+_dm(e),0)/ridesWithDur.length):0;
  const maxDurEntry=ridesWithDur.length?ridesWithDur.reduce((best,e)=>_dm(e)>_dm(best)?e:best,ridesWithDur[0]):null;
  const minDurEntry=ridesWithDur.length?ridesWithDur.reduce((best,e)=>_dm(e)<_dm(best)?e:best,ridesWithDur[0]):null;
  const durBuckets={'<15 min':0,'15-30 min':0,'30-60 min':0,'1h+':0};
  ridesWithDur.forEach(e=>{const d=_dm(e);
    if(d<15)durBuckets['<15 min']++;
    else if(d<30)durBuckets['15-30 min']++;
    else if(d<60)durBuckets['30-60 min']++;
    else durBuckets['1h+']++;
  });
  const durBySession={};
  ridesWithDur.forEach(e=>{if(!durBySession[e.sessionId])durBySession[e.sessionId]={sum:0,cnt:0};durBySession[e.sessionId].sum+=_dm(e);durBySession[e.sessionId].cnt++;});
  // By session, not by its label (2026-10-05): two rides on one day share the weekday and the date, and
  // their durations were merged into one bar. The label carries the start time to tell them apart.
  const avgDurBySession={};
  const _sessById=new Map(allSess.map(x=>[x.id,x]));
  Object.entries(durBySession).forEach(([sid,{sum,cnt}])=>{const s=_sessById.get(sid);if(!s)return;const st=_sessStart(s);
    avgDurBySession[sid]={label:`${dayLabel(s.day)} ${shortDate(s.session_date||s.id)}${st?' · '+fmt12h(_timeText(st)):''}`,avg:Math.round(sum/cnt)};});
  const avgDurSessMax=Math.max(1,...Object.values(avgDurBySession).map(x=>x.avg));
  const durSumByType={},durCntByType={};
  ridesWithDur.forEach(e=>{const ty=resolvedType(e);durSumByType[ty]=(durSumByType[ty]||0)+_dm(e);durCntByType[ty]=(durCntByType[ty]||0)+1;});
  const avgDurByType={};Object.keys(durSumByType).forEach(k=>{avgDurByType[k]=Math.round(durSumByType[k]/durCntByType[k]);});
  const durSumByModel={},durCntByModel={};

  
  const allBikes=getBikes();
  ridesWithDur.forEach(e=>{getAssignedBikeIds(e).forEach(bId=>{const bk=bikeById(bId);if(!bk)return;const mk=bk.brand&&bk.model?`${bk.brand} - ${bk.model}`:bk.name;durSumByModel[mk]=(durSumByModel[mk]||0)+_dm(e);durCntByModel[mk]=(durCntByModel[mk]||0)+1;});});
  const avgDurByModel={};Object.keys(durSumByModel).forEach(k=>{avgDurByModel[k]=Math.round(durSumByModel[k]/durCntByModel[k]);});
  const brandRentals={};
  const modelRentals={};
  done.forEach(e=>{
    getAssignedBikeIds(e).forEach(bId=>{
      const bk=bikeById(bId);
      if(!bk)return;
      const brand=bk.brand||'';
      const model=bk.model||'';
      if(brand) brandRentals[brand]=(brandRentals[brand]||0)+1;
      if(brand&&model){
        const mk=`${brand} - ${model}`;
        modelRentals[mk]=(modelRentals[mk]||0)+1;
      }
    });
  });
  
  const modelPieces={};
  allBikes.forEach(bk=>{
    if(!bk.brand||!bk.model)return;
    const mk=`${bk.brand} - ${bk.model}`;
    modelPieces[mk]=(modelPieces[mk]||0)+1;
  });
  
  const modelAvgPerPiece={};
  Object.keys(modelRentals).forEach(mk=>{
    const pieces=modelPieces[mk]||1;
    modelAvgPerPiece[mk]=modelRentals[mk]/pieces;
  });
  
  const modelRevenue={};
  paidOurs.forEach(e=>{
    const ids=getAssignedBikeIds(e); // one fare, shared by the booking's bikes (each bike was given the whole fare)
    ids.forEach(bId=>{
      const bk=bikeById(bId);
      if(!bk||!bk.brand||!bk.model)return;
      const mk=`${bk.brand} - ${bk.model}`;
      modelRevenue[mk]=(modelRevenue[mk]||0)+(e.price??DEFAULT_PRICE)/ids.length;
    });
  });
  
  const _fleetPalette=['#0c7a3d','#58a17b','#123019','#9fc4ab','#8a938c']; // green-family ladder (bars are labeled per row, hue only decorates)
  const _brandKeys=Object.keys(brandRentals).sort((a,b)=>brandRentals[b]-brandRentals[a]);
  const _modelKeys=Object.keys(modelRentals).sort((a,b)=>modelRentals[b]-modelRentals[a]);
  const brandColorMap={};_brandKeys.forEach((k,i)=>{brandColorMap[k]=_fleetPalette[i%_fleetPalette.length];});
  const modelColorMap={};_modelKeys.forEach((k,i)=>{modelColorMap[k]=_fleetPalette[i%_fleetPalette.length];});


  // Per session: the sessions held (S08-analytics-04), each session's occupancy by the one definition (_anYUsed over
  // _placesCap, S08-analytics-10) and its pending without the organiser's or a company's (S08-analytics-02).
  const trendData=heldSess
    .filter(s=>doneBySess.has(s.id)||_qs(s.id).some(e=>e.status==='noshow'||(e.paid&&e.status!=='cancelled'&&e.status!=='removed')))
    .sort((a,b)=>new Date(a.session_date||a.id)-new Date(b.session_date||b.id))
    .map(s=>{
      const sDone=_dn(s.id);
      const sNo  =_qs(s.id).filter(e=>e.status==='noshow');
      const cap  =_placesCap(s);
      const rev  =_revenueOf(_qs(s.id));
      const pend =_dueOf(sDone.filter(e=>!e.paid&&_anYOurs(e)&&!_anYBilled(e)));
      const occ  =_anYOccOne(s,_qs(s.id));
      const types={};sDone.forEach(e=>{const rt=resolvedType(e);types[rt]=(types[rt]||0)+1;});
      const topT =Object.keys(types).sort((a,b)=>types[b]-types[a])[0]||'—';
      const lbl  =shortDate(s.session_date||s.id).replace(/,.*$/,'');
      return{s,sDone,sNo,cap,rev,pend,occ,topT,lbl,riders:sDone.length,revTotal:rev+pend,noShows:sNo.length};
    });

  
  let cumRev=0;
  const cumData=trendData.map(d=>{cumRev+=d.rev;return{...d,cumRev};});

  
  function insightCard(type,icon,title,body){
    return`<div class="insight-card ${type}"><div class="insight-icon">${icon}</div><div><div class="insight-title">${title}</div><div class="insight-body">${body}</div></div></div>`;
  }
  const insights=[];
  // No money in the range at all (the 1st of the month, a future night picked) is not a low
  // collection rate: the 0% it computes to used to raise the red alert anyway.
  if(revTotal>0){
    if(collectionRate>=70) insights.push(insightCard('good','',t('anCollectionRate'),t('anInsightGoodCollection')));
    else insights.push(insightCard('alert','',t('anCollectionRate'),t('anInsightLowCollection').replace('{0}',revPending.toFixed(0))));
  }
  if(revPending>0&&revTotal>0&&(revPending/revTotal)>0.2)
    insights.push(insightCard('warn','',t('pendingLabel'),t('anInsightPendingHigh').replace('{0}',revPending.toFixed(0)).replace('{1}',Math.round(revPending/revTotal*100))));
  // An average of no rides is not a low one (2026-10-03): with no session held in the range, the 0% it
  // computes to told staff to market harder on a page that also said "0 sessions held".
  if(sessionsHeld>0&&avgOccupancy>=75) insights.push(insightCard('good','',t('anAvgOccupancy'),t('anInsightHighOcc')));
  else if(sessionsHeld>0&&avgOccupancy<50) insights.push(insightCard('warn','',t('anAvgOccupancy'),t('anInsightLowOcc')));
  if(topDay&&topDay!=='—') insights.push(insightCard('info','',t('anBusiestDayLabel'),t('anInsightTopDay').replace('{0}',esc(dayLabel(topDay)||topDay))));
  if(topTime&&topTime!=='—') insights.push(insightCard('info','',t('anPeakTimeLabel'),_tnk('anInsightPeakTime',timeBreak[topTime],1).replace('{0}',esc(topTime)).replace('{1}',timeBreak[topTime])));
  if(topType&&topType!=='—') insights.push(insightCard('info','',t('anMostPopType'),t('anInsightTopType').replace('{0}',_tl(topType))));
  const retentionPct=uniqueCustIds.length>0?Math.round(repeatCustomers/uniqueCustIds.length*100):0;
  if(retentionPct>=30) insights.push(insightCard('purple','',t('anCustRetention'),t('anInsightRetention').replace('{0}',retentionPct)));
  // Anomaly/trend alert: compare the latest session's ridership to the median of the prior ones.
  (function(){const sd=sessionsWithDone.slice().sort((a,b)=>new Date(a.session_date||a.id)-new Date(b.session_date||b.id));if(sd.length<4)return;const cnt=s=>_dn(s.id).length;const last=cnt(sd[sd.length-1]);const prior=sd.slice(0,-1).map(cnt).sort((a,b)=>a-b);const med=prior[Math.floor(prior.length/2)]||0;if(med<=0)return;const dev=Math.round((last-med)/med*100);if(dev<=-40)insights.push(insightCard('alert','',t('anAnomalyTitle'),_tnk('anAnomalyDown',med,1).replace('{0}',Math.abs(dev)).replace('{1}',med)));else if(dev>=50)insights.push(insightCard('good','',t('anAnomalyTitle'),_tnk('anAnomalyUp',med,1).replace('{0}',dev).replace('{1}',med)));})();


  function occGauge(pct){
    const st=pct>=80?'ok':pct>=50?'warn':'bad';
    return`<div class="ck-fig"><span class="ck-fig-l">${t('anAvgOccupancy')}</span><b class="ck-fig-v">${pct}%</b>${_ckMeter(pct,st,t('anAvgOccupancy'))}<span class="ck-fig-s">${esc(t(st==='ok'?'ckOccHigh':st==='warn'?'ckOccMid':'ckOccLow'))}</span></div>`;
  }

  
  // isType: the keys are bike types, labelled through typeLabel. Every other key (a day label, a
  // team member's name) is text and is escaped - a name typed at the till is not markup.
  function bars(data,colorFn,valueFmt,isType){
    const max=Math.max(...Object.values(data),1);
    return Object.entries(data).sort((a,b)=>b[1]-a[1]).filter(([,v])=>v>0).map(([k,v])=>{
      const lbl=isType?_tl(k):esc(k),tip=isType?String(lbl).replace(/<[^>]*>/g,''):String(k); // the tooltip escapes the raw name once (a till name "A&B" read "A&amp;B")
      return`<div class="analytics-bar-row" title="${esc(tip)}: ${valueFmt?esc(String(valueFmt(v)).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim()):v}">
        <div class="analytics-bar-label">${lbl}</div>
        <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(v/max*100))+'%','--an-bg':_ckBarC(colorFn(k))})}"></div></div>
        <div class="analytics-bar-value">${valueFmt?valueFmt(v):v}</div>
      </div>`;}).join('');
  }

  
  const sd=S.analyticsTrendDir,ss=S.analyticsTrendSort;
  const sortedTrend=[...trendData].sort((a,b)=>{
    if(ss==='riders')    return sd*(a.riders-b.riders);
    if(ss==='revenue')   return sd*(a.rev-b.rev);
    if(ss==='pending')   return sd*(a.pend-b.pend);
    if(ss==='occupancy') return sd*(a.occ-b.occ);
    if(ss==='noshow')    return sd*(a.noShows-b.noShows);
    if(ss==='day')       return sd*(((_ksaParts(String(a.s.session_date||a.s.id).slice(0,10)+'T12:00:00+03:00')||{}).dow||0)-((_ksaParts(String(b.s.session_date||b.s.id).slice(0,10)+'T12:00:00+03:00')||{}).dow||0)); // the KSA weekday: a bare date parsed as UTC read the day before west of UTC
    if(ss==='toptype')   return sd*String(a.topT||'').localeCompare(String(b.topT||''));
    return sd*(new Date(a.s.session_date||a.s.id)-new Date(b.s.session_date||b.s.id));
  });
  // A button inside each heading, and the order said on it (2026-10-05): the shared table sort skips a
  // table whose headings sort it themselves (_tsOk), so these were never reachable by the keyboard and a
  // screen reader heard no order. The table carries data-nosort so the shared sort keeps out of it.
  function thSort(col,label){
    const active=ss===col;
    return`<th class="an-sort-th${active?' an-sort-active':''}${active&&sd===-1?' desc':''}" aria-sort="${active?(sd===1?'ascending':'descending'):'none'}"><button type="button" class="an-sort-btn" data-on-click="${_on("setAnSort",col)}">${label}</button></th>`;
  }
  const trendRows=sortedTrend.map(({s,sDone,sNo,cap,rev,pend,occ,topT,riders,noShows})=>{
    const occColor=occ>=50?'var(--green)':'var(--muted-l)';
    return`<tr>
      <td class="an-td-date">${esc(shortDate(s.session_date||s.id))}</td>
      <td class="an-muted-12">${esc(dayLabel(s.day)||'')}</td>
      <td class="an-td-riders">${riders}<span class="an-sub11"> / ${cap}</span></td>
      <td class="an-td-rev">${sarBoth(rev)}</td>
      <td class="an-td-pend">${pend>0?sarBoth(pend):'<span class="an-c-muted">—</span>'}</td>
      <td class="an-b700 ${noShows>0?'an-c-red':'an-c-muted'}">${noShows||'—'}</td>
      <td><div class="analytics-occ-bar">
        <div class="analytics-occ-track"><div class="analytics-occ-fill an-fill" data-cssv="${_cssv({'--an-w':(occ)+'%','--an-bg':occColor})}"></div></div>
        <span class="an-occ-pct" data-cssv="${_cssv({'--an-fg':occColor})}">${occ}%</span>
      </div></td>
      <td>${topT!=='—'?`<span class="type-badge ${_tcls(topT)}">${_tl(topT)}</span>`:'<span class="an-c-muted">—</span>'}</td>
    </tr>`;
  });

  
  const chartLabels=trendData.map(d=>d.lbl);
  const revenueChart=_areaChart([
    {vals:trendData.map(d=>d.rev),     color:_thc('--green','#03ff89'),label:t('anCollected'),fill:true},
    {vals:trendData.map(d=>d.revTotal),color:'rgba(var(--green-rgb),.3)',label:t('anTotal'),fill:false,dashed:true},
  ],chartLabels,{unitPfx:'SAR '});

  const ridersChart=_areaChart([
    {vals:trendData.map(d=>d.riders),color:'#0c7a3d',label:t('anRiders'),fill:true},
    {vals:trendData.map(d=>d.cap),   color:'rgba(var(--tint-rgb),.15)',label:t('anCapacity'),fill:false,dashed:true},
  ],chartLabels);

  const occChart=_vbars(
    trendData.map(d=>({label:d.lbl,v:d.occ,st:d.occ<50?'bad':''})),
    {suf:'%',refVal:100,name:t('anChartOccupancy'),stKey:[['bad',t('ckOccLow')]]}
  );

  const cumChart=_areaChart([
    {vals:cumData.map(d=>d.cumRev),color:'#0c7a3d',label:t('anChartCumRev'),fill:true},
  ],chartLabels,{unitPfx:'SAR '});

  // Our rides: paid, owed at the desk, billed to a company (S08-analytics-02); the organiser's are none of the three.
  const payDonut=_donut([
    {v:paidOurs.length,k:'ck-c1',label:t('paidLabel')},
    {v:pendRows.length,k:'ck-st-warn',label:t('pendingLabel')},
    {v:billedRows.length,k:'ck-c2',label:t('anBilledCo')},
  ]);
  const payLegend=`<div class="ck-total"><b>${sarBoth(revCollected)}</b><span>${t('anCollected')} · ${collectionRate}%</span></div>`;

  const typeSegs=Object.entries(typeBreak).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({v,k:_ckTypeK(k),label:_tl(k),key:k})); // a bike type keeps its colour whatever its rank (_ckTypeK)
  const typeDonut=_donut(typeSegs);

  
  const revByDayOrdered=Object.fromEntries(dayOrder.filter(d=>revByDay[d]).map(d=>[dayLabel(d),revByDay[d]]));
  
  const typeRevPerRideOrdered=Object.fromEntries(
    Object.keys(typeRevPerRide).filter(k=>typeRevPerRide[k]>0)
      .sort((a,b)=>typeRevPerRide[b]-typeRevPerRide[a])
      .map(k=>[k,typeRevPerRide[k]])
  );

  const noDataStr=`<div class="an-nodata">${t('anNoData2')}</div>`;

  // ── Add-on sales (within the selected range) ──
  // One group per account per session (a party's add-ons are counted together), built in one
  // pass; it used to re-scan the whole range once per rider.
  const anGroups=[];(()=>{const byKey=new Map();
    queue.forEach(e=>{if(e.status!=='done'&&e.status!=='active')return;
      if(!e.customerId){anGroups.push([e]);return;}
      const k=e.customerId+'\u0000'+e.sessionId;let g=byKey.get(k);if(!g){byKey.set(k,g=[]);anGroups.push(g);}g.push(e);});})();
  const anAddons=addonSalesFromGroups(anGroups);
  const anAddonMax=Math.max(1,...anAddons.items.map(a=>a.units));

  // The account holder by name and number, not whoever rode last on the account (2026-10-05): a party's
  // rows carry each companion's name, and the newest row named the lapsed rider, the top customer and the
  // WhatsApp chips after a companion, with the companion's number. The rows answer only for an account
  // this device does not hold. The number is the one for WhatsApp (_waNum: the separate one a rider gave, else the
  // mobile), since it only feeds the wa.me links of the lapsed riders and the RFM chips.
  const _anWho=(id,name,phone)=>{const a=_custById(id);return a?{name:a.name||name||'',phone:_waNum(a)||''}:{name:name||'',phone:phone||''};};
  // ── Retention (all-time, independent of range) ──
  // A rider's count is VISITS (distinct sessions), as in the in-range numbers above: a party of
  // three on one booking is one visit by its booker, not three rides that made them a repeat rider.
  const _allDone=allQ.filter(e=>_isRide(e)&&e.customerId); // a ride, the one definition (S08-analytics-18)
  const custAll={};
  _allDone.forEach(e=>{const d=e.sessionDate||'';const c=custAll[e.customerId]||(custAll[e.customerId]={count:0,_s:new Set(),last:'',name:e.name,phone:''});c._s.add(e.sessionId);c.count=c._s.size;if(e.phone)c.phone=e.phone;if(d>=c.last){c.last=d;c.name=e.name||c.name;}});
  const _riderIds=Object.keys(custAll);
  _riderIds.forEach(id=>{const c=custAll[id],w=_anWho(id,c.name,c.phone);c.name=w.name;c.phone=w.phone;});
  const retTotalRiders=_riderIds.length;
  const retRepeatRiders=_riderIds.filter(id=>custAll[id].count>=2).length;
  const retRepeatPct=retTotalRiders?Math.round(retRepeatRiders/retTotalRiders*100):0;
  const _cutISO=_isoAddDays(todayStr(),-30); // 30 days back from the KSA date
  const retLapsed=_riderIds.filter(id=>custAll[id].last&&custAll[id].last<_cutISO)
    .map(id=>({id,name:custAll[id].name,last:custAll[id].last,count:custAll[id].count}))
    .sort((a,b)=>b.last.localeCompare(a.last));
  // Top customers by spend (within range)
  const topCustomers=(()=>{const m={};done.filter(e=>e.customerId).forEach(e=>{
    const c=m[e.customerId]||(m[e.customerId]={id:e.customerId,name:e.name,_s:new Set(),spent:0,last:''});
    c._s.add(e.sessionId);c.spent+=_bookingRevenue(e);const d=e.sessionDate||'';if(d>=c.last){c.last=d;c.name=e.name||c.name;}});
    return Object.values(m).map(c=>({id:c.id,name:_anWho(c.id,c.name).name,rides:c._s.size,spent:c.spent,last:c.last})).sort((a,b)=>b.spent-a.spent).slice(0,10);})();
  // The phone is the account's (_anWho above), the booking rows' only for an account this device does
  // not hold. _waDigits, not bare digits: a number kept as 05xx made the link point at wa.me/05….
  const _custPhone=id=>{const c=custAll[id];return c&&c.phone?_waDigits(c.phone):'';};
  const _waReengage=id=>{const ph=_custPhone(id);if(!ph)return'';
    return`<a class="btn-sm btn-green an-nodeco" data-wa-t="wa_miss" href="https://wa.me/${ph}?text=${encodeURIComponent(_waRiderMsg('wa_miss','waMissYouMsg'))}" target="_blank" rel="noopener">WhatsApp</a>`;};
  const _cohorts={};
  // String(): created_at is text in the schema and every writer sends an ISO string, but a row
  // hand-inserted through the dashboard can hold a number — and .slice on one throws, taking
  // the whole Analytics tab down with it. The sibling sort above already guards this way.
  // The sign-up month is KSA's (2026-10-07): created_at is written in UTC, and its first seven
  // characters put a sign-up before 03:00 on the 1st into the month before.
  (S.customers||[]).forEach(c=>{const s=String(c.created_at||''),k=/^\d{4}-\d{2}-\d{2}T/.test(s)?_ksaParts(s):null;const m=k?k.y+'-'+String(k.m).padStart(2,'0'):s.slice(0,7);if(!/^\d{4}-\d{2}$/.test(m))return;
    const ent=_cohorts[m]||(_cohorts[m]={month:m,signups:0,rode:0,repeat:0});ent.signups++;
    const rc=custAll[c.id]?custAll[c.id].count:0;if(rc>=1)ent.rode++;if(rc>=2)ent.repeat++;});
  const cohortRows=Object.values(_cohorts).sort((a,b)=>b.month.localeCompare(a.month)).slice(0,6);

  // ── Demand: fill rate per session (within range) ──
  // Places booked of places offered (_placesCap), the booked side of the one occupancy (the staff review, 2026-10-28,
  // S08-analytics-10): on a session held every place that was taken, no-shows too, so the gap to occupancy is the
  // no-shows; on one to come the places taken now (_placesTaken). The average reads the sessions held that ran
  // (S08-analytics-04); sessions to come are their own line (_anYUpHtml).
  const ranIds=new Set(heldRan.map(s=>s.id));
  const demandRows=sessions.filter(s=>s.status!=='cancelled'&&!s.cancelled_at).map(s=>{
    const cap=_placesCap(s),r=_qs(s.id),held=heldIds.has(s.id),own=_ownTakesPlace(s);
    const booked=held?Math.min(cap,r.filter(e=>['waiting','active','done','noshow'].includes(e.status)&&(own||!_isOwnBike(e))).length):_placesTaken(s,r);
    return{s,cap,booked,held,fill:cap?Math.round(booked/cap*100):0,soldOut:cap>0&&booked>=cap};
  }).sort((a,b)=>b.fill-a.fill);
  const demandSoldOut=demandRows.filter(r=>r.soldOut).length;
  const demandHeld=demandRows.filter(r=>ranIds.has(r.s.id)),demandCap=demandHeld.reduce((x,r)=>x+r.cap,0);
  const demandAvgFill=demandCap?Math.round(demandHeld.reduce((x,r)=>x+r.booked,0)/demandCap*100):0;

  // ── Promo redemptions (within range): count every RIDER who rode on a code ──
  // A code's limit counts riders, because that is what a discount is given to: a party of
  // three on one code is three discounts. The database counter (_promo_count, one per
  // queue_entries row) has always worked this way. This panel used to dedupe to one per
  // booking, so the admin table and this table reported different numbers for the same code.
  // A cancelled or removed booking gives its use back there (_promo_count counts live rows only), so it
  // is not a redemption here either (2026-10-05).
  const _promoTally={};let promoRiders=0;
  queue.forEach(e=>{
    if(!e.promoCode||e.status==='cancelled'||e.status==='removed')return;
    _promoTally[e.promoCode]=(_promoTally[e.promoCode]||0)+1;promoRiders++;
  });
  const promoRows=Object.entries(_promoTally).sort((a,b)=>b[1]-a[1]);

  // ── Period-over-period comparison: compute the same headline metrics for the preceding equivalent window ──
  // Each window read as the tiles read the range, so a pill sets like against like (the staff review, 2026-10-28):
  // the product picked, rides by _isRide, occupancy and the rates over the sessions held, our money only.
  function _anMetricsFor(fromISO,toISO){
    const f=_anFigOf(_anSessIn(fromISO,toISO,S.anKind&&_anYKindOn()?S.anKind:'all')),{q,held,dn,dh,oc,att}=f,no=f.no.length;
    const ids=new Set(f.ss.map(s=>s.id)),can=q.filter(e=>held.has(e.sessionId)&&e.status==='cancelled').length;
    const sales=_salesTotals(_cashLinesOf(ids)).collected;
    return{revCollected:_revenueOf(q),rides:dn.length,occ:oc.pct,uniq:new Set(dn.filter(e=>e.customerId).map(e=>e.customerId)).size,comp:att?Math.round(dh.length/att*100):0,
      sales,nsr:att?Math.round(no/att*100):0,cr:att+can>0?Math.round(can/(att+can)*100):0,avgSess:oc.n?Math.round(_amountOf(dh.filter(_anYOurs))/oc.n):0};
  }
  // Both sides are measured the same way over windows of the same length, on KSA dates. "This
  // Month" used to set the whole of last month against the month so far, so every card read about
  // -80% in red for most of the month; it now sets the 1st-to-today against the 1st-to-the-same-date
  // last month (the year likewise). A single-session focus has no previous period, so no arrows.
  // The windows themselves are _anWins': this week's days against the same days a week earlier, last week against the one
  // before it, and none before the bookings this device holds (it would read as about zero beside the server's y/y pill).
  let prevM=null,curM=null,_anWin=null;
  {const w=_anWins();if(w){curM=_anMetricsFor(w[0],w[1]);if(w[2])prevM=_anMetricsFor(w[2],w[3]);_anWin=[w[0],w[1]];}}
  // Small delta pills for metric `key`: ▲/▼ % vs the previous period (the two windows above), vs the same
  // dates a year earlier (the server's monthly totals, both sides read there: _anYoy), and against the
  // target when one is set (_anYTgtPills: This Month also its pace). invert=true means "lower is better".
  // With a product picked there is neither (S08-analytics-05): the server's totals and the targets count every product.
  const yoy=curM&&!_anYKindOn()?_anYoy(_anWin):null,tgtWin=_anWin;
  function deltaBadge(key,invert){
    let out='';
    if(prevM!==null&&curM!==null)out+=_anPill(curM[key],prevM[key],invert,t('anVsPrev'),'');
    if(yoy)out+=_anPill(yoy.cur[key],yoy.ly[key],invert,t('anVsLy'),t('anLyShort'));
    if(curM&&!_anYKindOn())out+=_anYTgtPills(key,curM[key],tgtWin,S.analyticsRange==='month');
    return out;
  }

  function liveBoard(){
    const ymd=todayStr(); // KSA day — browser-local components blanked the live board for any off-KSA viewer
    const todaySess=allSess.filter(s=>(s.session_date||'')===ymd&&s.status!=='deleted'&&(!_anYKindOn()||_anYKind(s)===S.anKind)); // the product picked (S08-analytics-05)
    if(!todaySess.length)return'';
    const tIds=new Set(todaySess.map(s=>s.id));
    const tq=allQ.filter(e=>tIds.has(e.sessionId));
    const tDone=tq.filter(_isRide); // a ride, the one definition (S08-analytics-18): on a bike now counts
    const tActive=tq.filter(e=>e.status==='active').length; // today's sessions only, as the Dashboard (bug hunt 2026-10-28)
    const rev=_moneyIn([...tIds]); // the Dashboard's "Collected today", same rule
    // Booked = places held (_placesTaken): the server's count, capped at each ride's capacity, so a
    // full night with riders waiting reads 40/40 and never "53/40".
    const cap=todaySess.reduce((a,s)=>a+_placesCap(s),0);
    const booked=todaySess.reduce((a,s)=>a+_placesTaken(s),0);
    // The Dashboard's own tiles (staff round s10, item 23): label above, the figure in ink, no coloured numbers.
    const stat=(v,l)=>`<div class="dash-kpi dash-k2 an-live-stat"><span>${l}</span><strong class="an-live-num"><bdi>${v}</bdi></strong></div>`;
    return`<div class="an-live-card"><div class="chart-card-title">${t('anLiveTitle')}</div><div class="chart-card-sub">${t('anLiveSub')}</div><div class="dash-kpis an-live-row">${stat(tDone.length,t('anLiveRides'))}${stat(_money(rev,_NOISO),t('anLiveRev'))}${stat(tActive,t('anLiveActive'))}${stat(booked+'/'+cap,t('anLiveFill'))}</div></div>`;
  }
  function growthSection(){
    const _JSDOW=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    // Funnel: the sessions held (S08-analytics-04), Booked the places taken, cancellations a step of their own
    const fn=_anFunnelCounts(qHeld),fmax=Math.max(1,fn.booked,cancelCount);
    // A stacked row of its own (label line over a full-width bar). It used to borrow
    // .analytics-bar-row, whose flex row put the bar BESIDE the label with no width of its own, so
    // every funnel bar rendered zero pixels wide.
    const frow=(lbl,v,prev,col)=>{const pct=Math.round(v/fmax*100),drop=prev!=null?prev-v:0;return`<div class="an-funnel-row an-mb10"><div class="an-funnel-head"><span>${lbl}</span><span>${v}${drop>0?` <span class="an-muted-600">−${drop}</span>`:''}</span></div><div class="an-funnel-track"><div class="an-pfill" data-cssv="${_cssv({'--an-w':pct+'%','--an-bg':col||'var(--green)'})}"></div></div></div>`;};
    const funnel=`<div class="chart-card"><div class="chart-card-title">${t('anFunnelTitle')}</div><div class="chart-card-sub">${t('anFunnelSub')}</div>${frow(t('anFunnelBooked'),fn.booked,null)}${frow(t('anFunnelCheckedIn'),fn.checkedIn,fn.booked)}${frow(t('anFunnelCompleted'),fn.completed,fn.checkedIn)}${cancelCount?frow(t('statusCancelled'),cancelCount,null,'var(--orange)'):''}<div class="an-funnel-foot">${t('anCompletionRate')}: <b class="an-c-green">${completionRate}%</b> · ${t('anNoShowRate')}: <b class="an-c-orange">${noShowRate}%</b></div></div>`;
    // Heatmap (day × 2-hour slot)
    const heat=_anHeatGrid(done);let heatCard='';
    if(heat.hours.length){
      const hLabel=h=>{try{return _fmtD(new Date(Date.UTC(2024,0,7,h)),{hour:'numeric',hour12:true,timeZone:'UTC'}).replace(/\s/g,'');}catch(e){return`${((h+11)%12)+1}${h<12?'a':'p'}`;}};
      const dow=d=>_dayShort(d);
      const cell=(d,h)=>{const v=(heat.grid[d]&&heat.grid[d][h])||0,a=heat.max?v/heat.max:0,bg=v?`rgba(var(--green-rgb),${(0.15+a*0.75).toFixed(2)})`:'var(--s3)';return`<td class="an-p0"><div title="${v}" class="an-heat-cell" data-cssv="${_cssv({'--an-bg':bg,'--an-fg':a>0.55?'#04150c':'var(--muted-l)'})}">${v||''}</div></td>`;};
      heatCard=`<div class="chart-card"><div class="chart-card-title">${t('anHeatTitle')}</div><div class="chart-card-sub">${t('anHeatSub')}</div><div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="an-scroll-x"><table class="an-collapse"><thead><tr><th><span class="sr-only">${t('colDay')}</span></th>${heat.hours.map(h=>`<th class="an-heat-th">${hLabel(h)}</th>`).join('')}</tr></thead><tbody>${_JSDOW.map((_,d)=>heat.grid[d]?`<tr><td class="an-heat-day">${dow(d)}</td>${heat.hours.map(h=>cell(d,h)).join('')}</tr>`:'').join('')}</tbody></table></div></div>`;
    }
    // Trend sparklines across recent in-range sessions held (oldest → newest; S08-analytics-04, occupancy -10)
    const chron=heldRan.slice().sort((a,b)=>new Date(a.session_date||a.id)-new Date(b.session_date||b.id));
    const sRev=chron.map(s=>Math.round(_revenueOf(_qs(s.id))));
    const sRides=chron.map(s=>_dn(s.id).length);
    const sOcc=chron.map(s=>_anYOccOne(s,_qs(s.id)));
    const _spark=(label,series,fmt,color)=>`<div class="an-spark"><div class="an-spark-lbl">${label}</div><div class="an-spark-val">${series.length?fmt(series[series.length-1]):'—'}</div>${_anSparkline(series,color)}</div>`;
    const trends=chron.length>=2?`<div class="chart-card"><div class="chart-card-title">${t('anTrendsTitle')}</div><div class="chart-card-sub">${t('anTrendsSub')}</div><div class="an-spark-row">${_spark(t('anRevCollected'),sRev,v=>_money(v),'var(--green)')}${_spark(t('anRidership'),sRides,v=>String(v),'var(--blue)')}${_spark(t('anAvgOccupancy'),sOcc,v=>v+'%','var(--orange)')}</div>${_splDaysLine(chron)}</div>`:'';
    // Retail attach + this-month forecast
    const at=_anAttachStats(done),fc=_anMonthForecast(_anYKindOn()?allSess.filter(s=>_anYKind(s)===S.anKind):allSess,allQ); // the product picked (S08-analytics-05)
    const kpis=`<div class="analytics-kpi-grid">
      <div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-green">${at.attachPct}%</div><div class="analytics-kpi-label">${t('anAttachRate')}</div><div class="analytics-kpi-sub">${at.withAddon} ${t('anAttachRateSub')}</div></div>
      <div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-green">${_money(at.addonRevPerRide)}</div><div class="analytics-kpi-label">${t('anAddonRevRide')}</div></div>
      <div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-blue">${fc.projRides}</div><div class="analytics-kpi-label">${t('anProjRides')}</div><div class="analytics-kpi-sub">${fc.rides} ${t('anForecastSoFar')}</div></div>
      <div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-blue">${_money(fc.projRev)}</div><div class="analytics-kpi-label">${t('anProjRev')}</div><div class="analytics-kpi-sub">${_money(fc.coll)} ${t('anForecastSoFar')}</div></div>
    </div><div class="an-fc-note">${t('anFcBasis').replace('{0}',fc.booked).replace('{1}',fc.walkins).replace('{2}',fc.upSess)}</div>
    ${fc.upSess?`<div class="analytics-kpi-grid">
      <div class="analytics-kpi-card"><div class="analytics-kpi-value">${fc.booked}<span class="an-sub11"> / ${fc.upCap}</span></div><div class="analytics-kpi-label">${t('anFcBooked')}</div><div class="analytics-kpi-sub">${_money(fc.bookedRev)} ${t('anFcBookedRev')}</div></div>
      <div class="analytics-kpi-card"><div class="analytics-kpi-value">${fc.walkins}</div><div class="analytics-kpi-label">${t('anFcWalkins')}</div><div class="analytics-kpi-sub">${_money(fc.walkRev)}</div></div>
      <div class="analytics-kpi-card"><div class="analytics-kpi-value ${fc.upFillProj>=50?'an-c-green':'an-c-orange'}">${fc.upFill}% → ${fc.upFillProj}%</div><div class="analytics-kpi-label">${t('anFcOcc')}</div><div class="analytics-kpi-sub">${_tnk('anFcOccSub',fc.upSess).replace('{0}',fc.upSess)}</div></div>
    </div>`:''}`;
    // Monthly ride fares target & pace: the team's (kpi_targets.revenue) or this device's (S08-analytics-01); the whole
    // business's, so not drawn with a product picked
    const tgt=_anYFaresTgt();
    const targetCard=_anYKindOn()?'':`<div class="chart-card"><div class="an-target-head"><div class="an-minw0"><div class="chart-card-title">${t('anTargetTitle')}</div><div class="chart-card-sub">${tgt?`${t('anTargetProjEnd').replace('{0}',()=>_money(fc.projRev))} · ${fc.projRev>=tgt?`<b class="an-c-green">${t('anTargetOnPace')}</b>`:`<b class="an-c-orange">${t('anTargetBehind')}</b>`}`:t('anTargetNone')}</div></div>${_anCanSetTgt()?`<button class="btn-secondary an-btn-sm-fixed" data-on-click="${_on("_anSetTarget")}">${t('anTargetSet')}</button>`:''}</div>${tgt?`<div class="an-mt10"><div class="an-target-nums"><span>${_money(fc.coll)}</span><span class="an-c-muted">${_money(tgt)}</span></div><div class="an-target-track"><div class="an-pfill" data-cssv="${_cssv({'--an-w':Math.min(100,Math.round(fc.coll/tgt*100))+'%','--an-bg':fc.coll>=tgt?'var(--green)':'var(--blue)'})}"></div></div></div>`:''}</div>`;
    // RFM segments (all-time recency/frequency/money)
    const cust={};
    // rides by the one definition (S08-analytics-18)
    allQ.filter(e=>_isRide(e)&&e.customerId).forEach(e=>{const id=e.customerId;const c=cust[id]||(cust[id]={sess:new Set(),spend:0,last:0,name:'',phone:''});c.sess.add(e.sessionId);c.spend+=_bookingRevenue(e);const ts=new Date(e.checkedInAt||e.registeredAt||0).getTime();if(ts>=c.last){c.last=ts;if(e.name)c.name=e.name;if(e.phone)c.phone=e.phone;}});
    const nowMs=Date.now(),segs={champions:[],loyal:[],newbie:[],atrisk:[],lost:[]};
    Object.keys(cust).forEach(id=>{const c=cust[id],w=_anWho(id,c.name,c.phone),rides=c.sess.size,rec=c.last?Math.round((nowMs-c.last)/86400000):9999;segs[_anRFMSegment(rec,rides)].push({id,name:w.name,phone:w.phone,rides,recencyDays:rec,spend:Math.round(c.spend)});});
    Object.values(segs).forEach(a=>a.sort((x,y)=>y.spend-x.spend||x.recencyDays-y.recencyDays));
    // Segment id -> the translation key's stem. Capitalising the id built anRfmNewbie and
    // anRfmAtrisk, keys that exist in no language, so two headings showed the raw key.
    const _rfmStem={champions:'Champions',loyal:'Loyal',newbie:'New',atrisk:'AtRisk',lost:'Lost'};
    const cap=k=>_rfmStem[k];
    const rfmChip=r=>{const ph=_waDigits(r.phone),lbl=`${esc(r.name||'—')} · ${r.rides} ${_artIcon('bike',11)} · ${_money(r.spend)}`;return ph?`<a class="an-rfm-chip" data-wa-t="an_rfm" href="https://wa.me/${ph}?text=${encodeURIComponent(_bkFirst(_tplUse('an_rfm',S.lang,{first_name:(r.name||'').split(' ')[0]||''})??t('anRfmMsg').replace('{0}',(r.name||'').split(' ')[0]||'')))}" target="_blank" rel="noopener">${lbl}</a>`:`<span class="an-rfm-chip-off">${lbl}</span>`;};
    const segMeta=[['champions','var(--green)'],['loyal','var(--blue)'],['newbie','var(--green)'],['atrisk','var(--orange)'],['lost','var(--muted-l)']];
    const rfm=`<div class="chart-card"><div class="chart-card-title">${t('anRfmTitle')}</div><div class="chart-card-sub">${t('anRfmSub')}</div>${segMeta.map(([k,col])=>{const list=segs[k];return`<div class="an-mt10"><div class="an-rfm-title" data-cssv="${_cssv({'--an-fg':col})}">${t('anRfm'+cap(k))} <span class="an-muted-700">${list.length}</span> <span class="an-rfm-desc">· ${t('anRfm'+cap(k)+'D')}</span></div><div class="an-rfm-chips">${list.length?list.slice(0,10).map(rfmChip).join('')+(list.length>10?`<span class="an-rfm-more">${t('anRfmMore').replace('{0}',list.length-10)}</span>`:''):`<span class="an-rfm-none">${t('anRfmNone')}</span>`}</div></div>`;}).join('')}</div>`;
    // Market-basket: product pairs sharing a receipt (cashier sales in range)
    const rcpt={};(S.cashSales||[]).filter(r=>sessIds.has(r.session_id)&&r.pay!=='refunded'&&r.category!=='__cardmeta__'&&r.category!=='__discount__'&&(Number(r.qty)||0)>0).forEach(r=>{const k=r.receipt_id||r.id;(rcpt[k]=rcpt[k]||[]).push(r.name||'—');});
    const pairs=_anBasketPairs(Object.values(rcpt)),pmax=pairs.length?pairs[0].count:1;
    const basket=`<div class="chart-card"><div class="chart-card-title">${t('anBasketTitle')}</div><div class="chart-card-sub">${t('anBasketSub')}</div>${pairs.length?pairs.map(p=>`<div class="analytics-bar-row"><div class="analytics-bar-label an-minw150">${esc(p.pair)}</div><div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(p.count/pmax*100))+'%','--an-bg':'var(--blue)'})}"></div></div><div class="analytics-bar-value">${p.count}×</div></div>`).join(''):_emptyState(t('anBasketNone'))}</div>`;
    // Retention curve (all-time first-ride cohorts)
    const _allDoneQ=allQ.filter(_isRide),_jny=_anCustJourneys(_allDoneQ); // built once for both cards; rides by the one definition (S08-analytics-18)
    const ret=_anRetentionCurve(_allDoneQ,0,_jny);
    const retCard=`<div class="chart-card" id="an-back"><div class="chart-card-title">${t('anRetCurveTitle')}</div><div class="chart-card-sub">${t('anRetCurveSub')}</div>${[7,30,90].map(w=>{const r=ret[w];const col=r.pct>=40?'var(--green)':r.pct>=20?'var(--blue)':'var(--orange)';return`<div class="analytics-bar-row"><div class="analytics-bar-label an-minw80">${_tn('cntDays',w)}</div><div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(r.pct)+'%','--an-bg':col})}"></div></div><div class="analytics-bar-value">${r.pct}% <span class="an-muted-600">· ${_tnk('anRetElig',r.eligible,1).replace('{0}',r.returned).replace('{1}',r.eligible)}</span></div></div>`;}).join('')}</div>`;
    // LTV by first-ride cohort
    const ltv=_anLTVByCohort(_allDoneQ,_jny);
    const ltvCard=ltv.length?`<div class="chart-card"><div class="chart-card-title">${t('anLtvTitle')}</div><div class="chart-card-sub">${t('anLtvSub')}</div><div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="an-scroll-x"><table class="t-cards analytics-trend-table an-w100"><thead><tr><th>${t('anLtvCohort')}</th><th>${t('anLtvRiders')}</th><th>${t('anLtvAvg')}</th></tr></thead><tbody>${ltv.map(r=>`<tr><td>${r.month}</td><td>${r.customers}</td><td>${_money(r.avgLtv)}</td></tr>`).join('')}</tbody></table></div></div>`:'';
    // Gross margin (needs item costs; card hidden until at least one sold item has a cost)
    const costById={};(S.inventory||[]).forEach(i=>{if(i.cost!=null&&!isNaN(Number(i.cost)))costById[i.id]=Number(i.cost);});
    const mg=_anMargin(anSalesLines,costById);
    const marginCard=mg.haveCost&&_can('costs')?`<div class="chart-card"><div class="chart-card-title">${t('anMarginTitle')}</div><div class="chart-card-sub">${t('anMarginSub')}</div><div class="analytics-kpi-grid an-mt6"><div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-green">${mg.marginPct}%</div><div class="analytics-kpi-label">${t('anMargin')}</div></div><div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-green">${_money(mg.profit)}</div><div class="analytics-kpi-label">${t('anGrossProfit')}</div></div><div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-orange">${_money(mg.cogs)}</div><div class="analytics-kpi-label">${t('anCogs')}</div></div></div></div>`:'';
    // Weather & demand: rides vs daily-high temperature (Open-Meteo)
    const wx=S.anWeather||{};
    const wrows=chron.map(sx=>({date:sx.session_date||sx.id,rides:_dn(sx.id).length,temp:wx[sx.session_date]})).filter(r=>r.temp!=null);
    let weatherCard='';
    if(wrows.length>=3){
      const corr=_anCorrelation(wrows.map(r=>r.temp),wrows.map(r=>r.rides));
      const takeaway=corr>0.3?t('anWeatherWarmMore'):corr<-0.3?t('anWeatherWarmLess'):t('anWeatherFlat');
      const rmax=Math.max(1,...wrows.map(r=>r.rides));
      weatherCard=`<div class="chart-card"><div class="chart-card-title">${t('anWeatherTitle')}</div><div class="chart-card-sub">${t('anWeatherSub')}</div><div class="an-wx-line"><b>${takeaway}</b> <span class="an-c-muted">· r=${corr.toFixed(2)}</span></div>${wrows.slice(-8).map(r=>`<div class="analytics-bar-row"><div class="analytics-bar-label an-minw96">${esc(shortDate(r.date))} · ${Math.round(r.temp)}°</div><div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(r.rides/rmax*100))+'%','--an-bg':'var(--blue)'})}"></div></div><div class="analytics-bar-value">${r.rides} ${_artIcon('bike',11)}</div></div>`).join('')}</div>`;
    }
    return`
    <div class="analytics-section-title">${t('anNavGrowth')}</div>
    ${kpis}${targetCard}${trends}${marginCard}${funnel}${_vcCard()}${_rsFnlCard()}${heatCard}${rfm}${basket}${retCard}${_anFirstBackCard(_allDoneQ)}${ltvCard}${weatherCard}`;
  }

  // Rows behind the "Export CSV" button (per-session summary for the current range).
  // The product picked narrows it (S08-analytics-05); occupancy by the one definition, for a session held (-10, -04).
  S._anCsvRows=sessions.map(s=>{const sd=_dn(s.id);const rev=_revenueOf(_qs(s.id));return{date:s.session_date||s.id,day:s.day||'',product:t(_anYKinds.find(k=>k[0]===_anYKind(s))[1]),riders:sd.length,no_shows:_qs(s.id).filter(e=>e.status==='noshow').length,revenue_sar:Math.round(rev),occupancy_pct:_anYHeld(s)?_anYOccOne(s,_qs(s.id)):''};});
  // Text behind the "Share digest" button (WhatsApp-friendly summary of the current range).
  S._anDigestText=`MicroMobility — ${t('tabAnalytics')}${_anYKindOn()?' · '+t(_anYKinds.find(k=>k[0]===S.anKind)[1]):''}\n• ${t('anCntRides')}: ${done.length}\n• ${t('anRevCollected')}: ${_money(Math.round(revCollected),_NOISO)}${revPending>0?` (+${_money(Math.round(revPending),_NOISO)} ${t('printPending').toLowerCase()})`:''}${revBilled>0?`\n• ${t('anBilledCo')}: ${_money(Math.round(revBilled),_NOISO)}`:''}\n• ${t('anAvgOccupancy')}: ${avgOccupancy}%${anTopItems.length?`\n• ${t('anTopSellers')}: ${anTopItems[0].name}`:''}${noshow.length?`\n• ${t('anNoShowRate')}: ${noShowRate}% (${noshow.length})`:''}`;
  const _anHtml=`
    <h1 class="page-title an-title-row"><span>${t('tabAnalytics')}</span><span class="an-title-btns">${_shTools('sh:an',{title:t('tabAnalytics'),fold:1,visH:'shGrpShare',vis:`<button class="btn-secondary an-btn-sm" data-on-click="${_on("_anShareDigest")}">${_artIcon('share',12)} ${t('anDigestShare')}</button><button class="btn-secondary an-btn-sm" data-on-click="${_on("_anExportCSV")}">${_artIcon('download',12)} ${t('anExportCsv')}</button>`,grp:[['shGrpReports',`<button class="btn-secondary an-btn-sm" data-on-click="${_on("printHeightBikeReport")}" title="${t('anHeightReportSub')}">${_artIcon('print',12)} ${t('anHeightReport')}</button><button class="btn-secondary an-btn-sm" data-on-click="${_on("exportHeightBikeCsv")}">${_artIcon('download',12)} ${t('anHeightReport')} CSV</button>`]]})}</span></h1>
    <div class="an-sticky">
      ${_rangeBar()}
      <div class="an-views-row"><button type="button" class="btn-sm btn-muted" data-on-click="${_on('setAnView','overview')}">${esc(t('anNavOverview'))}</button><button type="button" class="btn-sm btn-muted an-views-btn" aria-expanded="false" aria-controls="an-subnav" data-on-click="${_on('_anNavTog')}">${esc(t('a6Views'))}<span class="f-arrow" aria-hidden="true">▾</span></button></div>
      <div id="an-hd-views"><div class="an-subnav" id="an-subnav">
        ${(()=>{
          // Thirteen views in two named rows (2026-10-27; they wrapped 10 + 3 on a laptop and ran off a phone's edge):
          // the business's figures, then its people.
          const b=([v,l])=>`<button class="an-nav-btn${S.anView===v?' active':''}" aria-current="${(S.anView===v)?'page':'false'}" data-anview="${v}" data-on-click="${_on("setAnView",v)}">${l}</button>`;
          const grp=(g,items)=>`<div class="an-navgrp" role="group" aria-label="${esc(g)}"><span class="an-navgrp-lbl" aria-hidden="true">${esc(g)}</span>${items.map(b).join('')}</div>`;
          return grp(t('setTabBusiness'),[['overview',t('anNavOverview')],['week',t('anLastWeek')],['highlights',t('anHighlights')],['revenue',t('anRevenue')],['ridership',t('anRidership')],['operations',t('anOperations')],['fleet',t('anFleetSection')],['waited',t('a6WtT')],['months',t('anNavMonths')],['reports',t('anNavReports')],...(isAdmin()?[['nights',t('ncsTitle')]]:[])])
            +grp(t('snavPeople'),[['ratings',t('anRatingsNav')],...(isAdmin()||_deskTabOk('care')?[['cx',t('anNavCx')]]:[]),['customers',t('anNavCustomers')],['growth',t('anNavGrowth')],['leaderboard',t('commTabLeaderboard')],['distances',t('anNavDistances')],['community',t('anNavCommunity')],['sports',t('anNavSports')],...(_deskTabOk('volunteers')?[['volunteers',t('tabVolunteers')]]:[]),...(isAdmin()?[['sources',t('slkTitle')],['team',t('anNavTeam')]]:[])]);
        })()}
      </div></div>
    </div>

    <div class="an-anchor" data-anview="ratings"></div>
    <!--an-lazy:ratings-->
    <div class="an-anchor" data-anview="leaderboard"></div>
    <div id="an-lb-host"></div>
    <div class="an-anchor" data-anview="distances"></div>
    <div class="form-section dbd-st" id="an-dist-host"></div>
    <div class="an-anchor" data-anview="community"></div>
    <div id="an-cs-host"></div>
    <div class="an-anchor" data-anview="week"></div>
    <div id="an-wk-host"></div>
    <div class="an-anchor" data-anview="waited"></div>
    <div id="an-wt-host"></div>
    <div class="an-anchor" data-anview="months"></div>
    <div id="an-mo-host"></div>
    <div class="an-anchor" data-anview="reports"></div>
    <div id="an-rp-host"></div>
    <div class="an-anchor" data-anview="team"></div>
    <div id="an-team-host"></div>
    <div class="an-anchor" data-anview="volunteers"></div>
    <div id="an-vl-host"></div>
    <div class="an-anchor" data-anview="sports"></div>
    <div id="an-sp-host"></div>
    <div class="an-anchor" data-anview="nights"></div>
    <div id="an-nights-host"></div>
    <div class="an-anchor" data-anview="sources"></div>
    <div id="an-sources-host"></div>
    <div class="an-anchor" data-anview="cx"></div>
    <div id="an-cx-host"></div>
    <div class="an-anchor" data-anview="overview"></div>
    ${_an6Html(sessions)}
    <div class="an-anchor" data-anview="highlights"></div>
    ${liveBoard()}
    ${_anYUpHtml(upSess)}
    ${S.analyticsRange==='all'&&!(S.anSession&&S.anSession!=='all')&&!_anYKindOn()?_anAllStrip():''}

    <div class="analytics-section-title">${t('anInsights')}</div>
    <div class="insights-grid">${insights.join('')}</div>
    ${S.anSession&&S.anSession!=='all'?'':_anYProductHtml(_anRangeSessions(allSess,true))}

    
    <div class="an-anchor" data-anview="revenue"></div>
    <div class="analytics-section-title">${t('anRevenue')}</div>
    <div class="analytics-kpi-grid">
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value an-c-green">${sarBoth(revCollected)}</div>
        <div class="analytics-kpi-label">${t('anCollected')} ${deltaBadge('revCollected')}</div>
        <div class="analytics-kpi-sub">${collectionRate}% ${t('anCollRateLabel')}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value an-c-mutedl">${sarBoth(revPending)}</div>
        <div class="analytics-kpi-label">${t('pendingLabel')}</div>
        <div class="analytics-kpi-sub">${pendRows.length} ${t('anUnpaidRides')}</div>
      </div>
      ${billedRows.length?`<div class="analytics-kpi-card an-billed">
        <div class="analytics-kpi-value an-c-blue">${sarBoth(revBilled)}</div>
        <div class="analytics-kpi-label">${t('anBilledCo')}</div>
        <div class="analytics-kpi-sub">${esc(t('anBilledCoSub').replace('{0}',billedRows.length))}</div>
      </div>`:''}
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value an-c-green">${sarBoth(revPAS,2)}</div>
        <div class="analytics-kpi-label">${t('anRevPAS')}</div>
        <div class="analytics-kpi-sub">${totalSeatsOffered} ${t('anTotalSeats').toLowerCase()}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value">${sarBoth(avgRevPerSession)}</div>
        <div class="analytics-kpi-label">${t('anAvgPerSession')} ${deltaBadge('avgSess')}</div>
        <div class="analytics-kpi-sub">${sarBoth(revPerRide,1)} ${t('anPerRide')}</div>
      </div>
    </div>
    <div class="chart-card dmo-money"><div class="chart-card-title">${t('amMnT')}</div>
      ${[['histTabRides',moneyOf.rides],['amAcShop',moneyOf.shop],['tabLockers',moneyOf.lockers],['anTotal',moneyOf.all]].map(([k,v],i)=>`<div class="rpi-line${i===3?' dmo-tot':''}" data-mn="${k}"><span>${esc(t(k))}</span><b><bdi>${_money(v)}</bdi></b></div>`).join('')}
    </div>
    <div class="chart-grid-wide">
      <div class="chart-card">
        <div class="chart-card-title">${t('anChartRevPerSession')}</div>
        <div class="chart-card-sub">${t('anChartRevSub')}</div>
        ${revenueChart}${_splDaysLine(trendData.map(d=>d.s))}
      </div>
      <div class="chart-card">
        <div class="chart-card-title">${t('anChartCumRev')}</div>
        <div class="chart-card-sub">${t('anChartCumSub')}</div>
        ${cumChart}${_splDaysLine(trendData.map(d=>d.s))}
      </div>
    </div>
    <div class="chart-grid-wide">
      <div class="chart-card">
        <div class="chart-card-title">${t('anChartPaySplit')}</div>
        <div class="chart-card-sub">${t('anChartPaySub')}</div>
        <div class="ck-wrap">${payLegend}${payDonut}</div>
      </div>
      <div class="chart-card">
        <div class="chart-card-title">${t('anRevByDay')}</div>
        <div class="chart-card-sub">${t('anRevByDaySub')}</div>
        ${Object.keys(revByDayOrdered).length?bars(revByDayOrdered,()=>dayColorHex,v=>sarBoth(v)):noDataStr}
      </div>
    </div>

    
    <div class="an-anchor" data-anview="ridership"></div>
    <div class="analytics-section-title">${t('anRidership')}</div>
    <div class="analytics-kpi-grid">
      ${(()=>{
        const _rides=done; // _isRide (S08-analytics-18)
        // A party rides on its booker's account, one row a person: the account and the rider's name
        // together are one rider (2026-10-05: four friends on one account counted as one).
        const _nm=e=>String(e.name||'').trim().toLowerCase().replace(/\s+/g,' ');
        const _riderCnt=new Set(_rides.map(e=>e.customerId?'c:'+e.customerId+'|'+_nm(e):'n:'+_nm(e)+'|'+(e.phone||''))).size;
        const _min=_rides.reduce((s,e)=>s+_rideMinutes(e),0);
        const _measured=_rides.filter(e=>_rideMinutes(e)>0).length;
        return`<div class="analytics-kpi-card">
        <div class="analytics-kpi-value an-c-green">${_riderCnt}</div>
        <div class="analytics-kpi-label">${t('anCntRiders')}</div>
        <div class="analytics-kpi-sub">${t('anCntRidersSub')}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value">${_rides.length}</div>
        <div class="analytics-kpi-label">${t('anCntRides')} ${deltaBadge('rides')}</div>
        <div class="analytics-kpi-sub">${t('anRideDefSub')}</div>
        <div class="analytics-kpi-sub">${noshow.length} ${t('filterNoshow').toLowerCase()} · ${cancelCount} ${t('anCancellations')}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value an-c-blue">${_min>0?fmtDur(_min):'0 '+t('unitMin')}</div>
        <div class="analytics-kpi-label">${t('anRideMinutes')}</div>
        <div class="analytics-kpi-sub">${_measured} ${t('anMeasuredRides')}</div>
      </div>`;})()}
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value ${completionRate>=70?'an-c-green':'an-c-red'}">${completionRate}%</div>
        <div class="analytics-kpi-label">${t('anCompletionRate')} ${deltaBadge('comp')}</div>
        <div class="analytics-kpi-sub">${_tnk('anOfAttempts',totalAttempted,1).replace('{0}',doneHeld.length).replace('{1}',totalAttempted)}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value an-c-green">${uniqueCustIds.length}</div>
        <div class="analytics-kpi-label">${t('anUniqueCustomers')} ${deltaBadge('uniq')}</div>
        <div class="analytics-kpi-sub">${sarBoth(revPerCustomer,1)} ${t('anAvgSpend')}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value an-c-green">${uniqueCustIds.length>0?Math.round(repeatCustomers/uniqueCustIds.length*100):0}%</div>
        <div class="analytics-kpi-label">${t('anCustRetention')}</div>
        <div class="analytics-kpi-sub">${t('anOfReturned').replace('{0}',repeatCustomers).replace('{1}',uniqueCustIds.length)}</div>
      </div>
    </div>
    <div class="chart-grid-wide">
      ${heightCard}
      <div class="chart-card">
        <div class="chart-card-title">${t('anChartRidersPerSession')}</div>
        <div class="chart-card-sub">${t('anChartRidersSub')}</div>
        ${ridersChart}${_splDaysLine(trendData.map(d=>d.s))}
      </div>
      <div class="chart-card">
        <div class="chart-card-title">${t('anChartTypeDistrib')}</div>
        <div class="chart-card-sub">${t('anChartTypeSubtext')}</div>
        <div class="ck-wrap">${typeDonut}</div>
      </div>
    </div>

    
    <div class="an-anchor" data-anview="operations"></div>
    <div class="analytics-section-title">${t('anOperations')}</div>
    <div class="an-fc-note an-held-note">${t('anHeldNote')}</div>
    <div class="analytics-kpi-grid">
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value">${sessionsHeld}</div>
        <div class="analytics-kpi-label">${t('anSessionsHeld')}</div>
        <div class="analytics-kpi-sub">${totalSeatsOffered} ${t('anTotalSeats').toLowerCase()}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value ${avgOccupancy>=50?'an-c-green':'an-c-red'}">${avgOccupancy}%</div>
        <div class="analytics-kpi-label">${t('anAvgOccupancy')} ${deltaBadge('occ')}</div>
        <div class="analytics-kpi-sub"><bdi>${occ.used} / ${occ.cap}</bdi> · ${t('anRidersCapacity')}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value ${noShowRate>15?'an-c-red':'an-c-green'}">${noShowRate}%</div>
        <div class="analytics-kpi-label">${t('anNoShowRate')} ${deltaBadge('nsr',true)}</div>
        <div class="analytics-kpi-sub">${_tnk('anOfAttempts',totalAttempted,1).replace('{0}',noshow.length).replace('{1}',totalAttempted)} · ~${_money(noShowLost)} ${t('anNoShowLost')}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value ${cancelRate>10?'an-c-red':'an-c-mutedl'}">${cancelRate}%</div>
        <div class="analytics-kpi-label">${t('anCancellationRate')} ${deltaBadge('cr',true)}</div>
        <div class="analytics-kpi-sub">${cancelCount} ${t('anCancellations')}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value">${wlProm.n}</div>
        <div class="analytics-kpi-label">${t('anWlPromoted')}</div>
        <div class="analytics-kpi-sub">${wlProm.n?t('anWlWait').replace('{0}',wlProm.h):t('anWlNone')}</div>
      </div>
    </div>
    <div class="chart-grid-3">
      <div class="chart-card">
        <div class="chart-card-title">${t('anChartOccupancy')}</div>
        <div class="chart-card-sub">${t('anChartOccSub')}</div>
        ${occChart}${_splDaysLine(trendData.map(d=>d.s))}
      </div>
      <div class="chart-card an-gauge-card">
        ${occGauge(avgOccupancy)}
      </div>
      <div class="chart-card">
        <div class="chart-card-title">${t('anByDay')}</div>
        <div class="chart-card-sub">${t('anChartDaySub')}</div>
        ${Object.keys(dayBreakOrdered).length?bars(dayBreakOrdered,()=>_thc('--green','#03ff89')):noDataStr}
      </div>
    </div>
    ${Object.keys(noShowByDay).length?`<div class="chart-card an-mt14">
      <div class="chart-card-title">${t('anNoShowByDay')}</div>
      <div class="chart-card-sub">${t('anNoShowByDaySub')}</div>
      ${bars(noShowByDay,()=>_thc('--red','#d90909'))}
    </div>`:''}

    
    <div class="an-anchor" data-anview="revenue"></div>
    ${_anYKindOn()||(S.anSession&&S.anSession!=='all')?'':_anWorkshopCard()}
    <div class="analytics-section-title">${t('anByRevType')}</div>
    <div class="chart-grid-wide">
      <div class="chart-card">
        <div class="chart-card-title">${t('anByRevType')}</div>
        <div class="chart-card-sub">${t('anCollectedOnly')}</div>
        ${Object.keys(revByType).length?bars(revByType,k=>typeColorHex[k]||'#777',v=>sarBoth(v),true):noDataStr}
      </div>
      <div class="chart-card">
        <div class="chart-card-title">${t('anTypeRevPerRide')}</div>
        <div class="chart-card-sub">${t('anTypeRevPerRideSub')}</div>
        ${Object.keys(typeRevPerRideOrdered).length?bars(typeRevPerRideOrdered,k=>typeColorHex[k]||'#777',v=>sarBoth(v,2),true):noDataStr}
      </div>
    </div>

    
    <div class="an-anchor" data-anview="fleet"></div>
    <div class="analytics-section-title">${t('anFleetSection')}</div>
    <div class="chart-grid-3">
      <div class="chart-card">
        <div class="chart-card-title">${t('anByBrand')}</div>
        <div class="chart-card-sub">${t('anByBrandSub')}</div>
        ${_brandKeys.length
          ? _brandKeys.filter(k=>brandRentals[k]>0).map(k=>`<div class="analytics-bar-row">
              <div class="analytics-bar-label">${esc(k)}</div>
              <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(brandRentals[k]/Math.max(...Object.values(brandRentals),1)*100))+'%','--an-bg':brandColorMap[k]})}"></div></div>
              <div class="analytics-bar-value">${brandRentals[k]}</div>
            </div>`).join('')
          : noDataStr}
      </div>
      <div class="chart-card">
        <div class="chart-card-title">${t('anByModel')}</div>
        <div class="chart-card-sub">${t('anByModelSub')}</div>
        ${_modelKeys.length
          ? _modelKeys.filter(k=>modelRentals[k]>0).map(k=>`<div class="analytics-bar-row">
              <div class="analytics-bar-label">${esc(k)}</div>
              <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(modelRentals[k]/Math.max(...Object.values(modelRentals),1)*100))+'%','--an-bg':modelColorMap[k]})}"></div></div>
              <div class="analytics-bar-value">${modelRentals[k]}</div>
            </div>`).join('')
          : noDataStr}
      </div>
      <div class="chart-card">
        <div class="chart-card-title">${t('anRevByModel')}</div>
        <div class="chart-card-sub">${t('anRevByModelSub')}</div>
        ${Object.keys(modelRevenue).length
          ? Object.entries(modelRevenue).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="analytics-bar-row">
              <div class="analytics-bar-label">${esc(k)}</div>
              <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(v/Math.max(...Object.values(modelRevenue),1)*100))+'%','--an-bg':modelColorMap[k]||'#0c7a3d'})}"></div></div>
              <div class="analytics-bar-value">${_money(v)}</div>
            </div>`).join('')
          : noDataStr}
      </div>
      <div class="chart-card">
        <div class="chart-card-title">${t('anAvgPerPiece')}</div>
        <div class="chart-card-sub">${t('anAvgPerPieceSub')}</div>
        ${Object.keys(modelAvgPerPiece).length
          ? Object.entries(modelAvgPerPiece).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="analytics-bar-row">
              <div class="analytics-bar-label an-lbl-flex">
                ${esc(k)}
                ${(modelPieces[k]||1)>1?`<span class="an-chip">${_tnk('anPieces',modelPieces[k]).replace('{0}',modelPieces[k])}</span>`:''}
              </div>
              <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(v/Math.max(...Object.values(modelAvgPerPiece),1)*100))+'%','--an-bg':modelColorMap[k]||'#0c7a3d'})}"></div></div>
              <div class="analytics-bar-value">${v%1===0?v:v.toFixed(1)}x</div>
            </div>`).join('')
          : noDataStr}
      </div>
    </div>

    <div class="an-anchor" data-anview="fleet"></div>
    ${(()=>{
      const allBikes=getBikes().filter(b=>!_bkOut(b));
      if(!allBikes.length)return'';
      const cnt={};done.forEach(e=>getAssignedBikeIds(e).forEach(id=>{cnt[id]=(cnt[id]||0)+1;}));
      const rows=allBikes.map(b=>({b,n:cnt[b.id]||0})).sort((x,y)=>y.n-x.n||String(x.b.name||'').localeCompare(String(y.b.name||''))); // a bike saved without a name took the whole page down
      const maxN=Math.max(1,...rows.map(r=>r.n));
      const used=rows.filter(r=>r.n>0);const idle=rows.filter(r=>r.n===0);
      const barRows=(used.length?used:rows.slice(0,8)).map(r=>`<div class="analytics-bar-row">
          <div class="analytics-bar-label">${esc(r.b.name)}</div>
          <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(r.n/maxN*100))+'%','--an-bg':_thc('--green','#03ff89')})}"></div></div>
          <div class="analytics-bar-value">${_tn('n6qRidesN',r.n)}</div>
        </div>`).join('');
      return`<div class="analytics-section-title">${t('anBikeUtilTitle')}</div>
        <div class="chart-grid-2">
          <div class="chart-card">
            <div class="chart-card-title">${t('anBikeUtilTitle')}</div>
            <div class="chart-card-sub">${t('anBikeUtilSub')}</div>
            ${barRows||noDataStr}
          </div>
          <div class="chart-card">
            <div class="chart-card-title">${t('anIdleBikesTitle')}</div>
            <div class="chart-card-sub">${idle.length} / ${allBikes.length}</div>
            ${idle.length?idle.map(r=>`<div class="an-idle-row">
                <span class="an-idle-name">${esc(r.b.name)}</span>
                <span class="an-idle-note">${t('anNeverUsed')}</span>
              </div>`).join(''):`<div class="an-idle-none">✓</div>`}
          </div>
        </div>`;
    })()}

    <div class="an-anchor" data-anview="ridership"></div>
    ${ridesWithDur.length?`
    <div class="analytics-section-title">${t('anDurationSection')}</div>
    <div class="analytics-kpi-grid">
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value an-c-blue">${fmtDur(avgDurOverall)}</div>
        <div class="analytics-kpi-label">${t('anAvgDuration')}</div>
        <div class="analytics-kpi-sub">${ridesWithDur.length} ${t('anDurRidesTracked')}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value an-c-green">${fmtDur(maxDurEntry?_dm(maxDurEntry):0)}</div>
        <div class="analytics-kpi-label">${t('anLongestRide')}</div>
        <div class="analytics-kpi-sub">${maxDurEntry?esc(maxDurEntry.name):''}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value an-c-mutedl">${fmtDur(minDurEntry?_dm(minDurEntry):0)}</div>
        <div class="analytics-kpi-label">${t('anShortestRide')}</div>
        <div class="analytics-kpi-sub">${minDurEntry?esc(minDurEntry.name):''}</div>
      </div>
    </div>
    <div class="chart-grid-wide">
      <div class="chart-card">
        <div class="chart-card-title">${t('anDurByType')}</div>
        <div class="chart-card-sub">${t('anDurByTypeSub')}</div>
        ${Object.keys(avgDurByType).length?Object.entries(avgDurByType).sort((a,b)=>b[1]-a[1]).map(([ty,avg])=>`<div class="analytics-bar-row">
            <div class="analytics-bar-label">${_tl(ty)}</div>
            <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(avg/Math.max(...Object.values(avgDurByType),1)*100))+'%','--an-bg':typeColorHex[ty]||'#777'})}"></div></div>
            <div class="analytics-bar-value">${fmtDur(avg)}</div>
          </div>`).join(''):noDataStr}
      </div>
      <div class="chart-card">
        <div class="chart-card-title">${t('anDurByModel')}</div>
        <div class="chart-card-sub">${t('anDurByModelSub')}</div>
        ${Object.keys(avgDurByModel).length?Object.entries(avgDurByModel).sort((a,b)=>b[1]-a[1]).map(([mk,avg])=>`<div class="analytics-bar-row">
            <div class="analytics-bar-label">${esc(mk)}</div>
            <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(avg/Math.max(...Object.values(avgDurByModel),1)*100))+'%','--an-bg':modelColorMap[mk]||'#0c7a3d'})}"></div></div>
            <div class="analytics-bar-value">${fmtDur(avg)}</div>
          </div>`).join(''):noDataStr}
      </div>
    </div>
    <div class="chart-grid-wide">
      <div class="chart-card">
        <div class="chart-card-title">${t('anDurDistrib')}</div>
        <div class="chart-card-sub">${t('anDurDistribSub')}</div>
        ${Object.entries(durBuckets).map(([label,cnt])=>`<div class="analytics-bar-row">
            <div class="analytics-bar-label">${({'<15 min':'<15 '+t('unitMin'),'15-30 min':'15-30 '+t('unitMin'),'30-60 min':'30-60 '+t('unitMin'),'1h+':'1 '+t('unitHour')+'+'})[label]||label}</div>
            <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(ridesWithDur.length?Math.round(cnt/ridesWithDur.length*100):0)+'%','--an-bg':'var(--blue)'})}"></div></div>
            <div class="analytics-bar-value">${cnt} <span class="an-muted-10">(${ridesWithDur.length?Math.round(cnt/ridesWithDur.length*100):0}%)</span></div>
          </div>`).join('')}
      </div>
      <div class="chart-card">
        <div class="chart-card-title">${t('anDurBySession')}</div>
        <div class="chart-card-sub">${t('anDurBySessionSub')}</div>
        ${Object.keys(avgDurBySession).length?Object.values(avgDurBySession).map(({label,avg})=>`<div class="analytics-bar-row">
            <div class="analytics-bar-label an-fs11">${esc(label)}</div>
            <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(avg/avgDurSessMax*100))+'%','--an-bg':'var(--purple)'})}"></div></div>
            <div class="analytics-bar-value">${fmtDur(avg)}</div>
          </div>`).join(''):noDataStr}
      </div>
    </div>`:''}

    
    <div class="an-anchor" data-anview="highlights"></div>
    <div class="analytics-section-title">${t('anHighlights')}</div>
    <div class="analytics-highlight-row">
      <div class="analytics-highlight-card">
        <div class="hl-item">
          <div class="hl-label">${t('anMostPopType')}</div>
          <div class="hl-value">${topType!=='—'?`<span class="type-badge ${_tcls(topType)}">${_tl(topType)}</span>`:topType}
            ${topType!=='—'?`<span class="an-hl-note">${typeBreak[topType]} ${t('anRidesLabel')}</span>`:''}
          </div>
        </div>
        <div class="hl-item">
          <div class="hl-label">${t('anBusiestDayLabel')}</div>
          <div class="hl-value">${esc(dayLabel(topDay)||topDay)}
            ${topDay!=='—'?`<span class="an-hl-note">${dayBreak[topDay]} ${t('anRidesLabel')}</span>`:''}
          </div>
        </div>
        <div class="hl-item an-mb0">
          <div class="hl-label">${t('anBestSession')}</div>
          <div class="hl-value an-c-green">${bestSession.s?`${sarBoth(bestSession.r)} <span class="an-hl-date">${esc(shortDate(bestSession.s.session_date||bestSession.s.id))}</span>`:'—'}</div>
        </div>
      </div>
      ${_apprRangeIds.size?`<div class="analytics-highlight-card ev-saturday">
        <div class="hl-item">
          <div class="hl-label">${t('anApprovedUnique')}</div>
          <div class="hl-value">${apprUnique}
            <span class="an-hl-note">${esc(t('evSatName'))}</span>
          </div>
        </div>
        <div class="hl-item">
          <div class="hl-label">${t('anApprovedTotal')}</div>
          <div class="hl-value">${apprTotal}</div>
        </div>
        <div class="hl-item an-mb0">
          <div class="hl-label">${t('anApprovedAvg')}</div>
          <div class="hl-value">${apprAvg||'—'}</div>
        </div>
      </div>`:''}
      <div class="analytics-highlight-card">
        <div class="hl-item">
          <div class="hl-label">${t('anRevPerRide')}</div>
          <div class="hl-value an-c-green">${sessionsHeld>0?sarBoth(revPerRide,2):'—'}</div>
        </div>
        <div class="hl-item">
          <div class="hl-label">${t('anRevPAS')}</div>
          <div class="hl-value an-c-green">${sessionsHeld>0?sarBoth(revPAS,2):'—'}</div>
        </div>
        <div class="hl-item an-mb0">
          <div class="hl-label">${t('anRevPerCust')}</div>
          <div class="hl-value an-c-green">${sessionsHeld>0?sarBoth(revPerCustomer,2):'—'}</div>
        </div>
      </div>
    </div>

    
    <div class="an-anchor" data-anview="operations"></div>
    <div class="analytics-section-title" id="an-perf">${t('anSessPerformTable')}</div>
    <div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper">
      <table class="t-cards analytics-trend-table" data-nosort>
        <thead><tr>
          ${thSort('date',t('anColDate'))}
          ${thSort('day',t('anColDay2'))}
          ${thSort('riders',t('anColRiders'))}
          ${thSort('revenue',t('anColRevenue'))}
          ${thSort('pending',t('anColPending'))}
          ${thSort('noshow',t('anColNoShows'))}
          ${thSort('occupancy',t('anColOccupancy'))}
          ${thSort('toptype',t('anColTopType2'))}
        </tr></thead>
        <tbody>${trendRows.length?trendRows.join(''):`<tr><td colspan="8" class="empty-state">${t('anNoDataTrend')}</td></tr>`}</tbody>
      </table>
    </div>

    <div class="an-anchor" data-anview="revenue"></div>
    <div class="analytics-section-title">${t('anAddonsTitle')}</div>
    <div class="chart-card">
      <div class="chart-card-title">${t('anAddonsTitle')}</div>
      <div class="chart-card-sub">${t('anAddonsSub')}</div>
      ${anAddons.items.length?anAddons.items.map(a=>`<div class="analytics-bar-row">
          <div class="analytics-bar-label">${esc(a.name)}${a.brand?` <span class="an-muted-10">${esc(a.brand)}</span>`:''}</div>
          <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.round(a.units/anAddonMax*100))+'%','--an-bg':'var(--green)'})}"></div></div>
          <div class="analytics-bar-value">${a.units}${a.value>0?` <span class="an-muted-10">${_money(a.value)}</span>`:''}</div>
        </div>`).join(''):_emptyState(t('anNoAddons'))}
    </div>

    <div class="an-anchor" data-anview="customers"></div>
    ${_anSnCard(queue)}
    ${(()=>{
      // Why riders cancel: the reason saved on each cancelled booking (queue_entries.cancel_reason,
      // from 2026-09-22), picked by the rider or recorded by staff cancelling for them. A party
      // cancels together, so it counts once. An invitation revoked is the desk's decision, not a
      // rider's reason, and is left out.
      const cx=queue.filter(e=>e.status==='cancelled'&&e.cancelReason&&e.cancelReason!=='invite_revoked');
      const one=new Map();cx.forEach(e=>{const k=(e.customerId||e.id)+'|'+e.sessionId;if(!one.has(k)||(!one.get(k).cancelReason&&e.cancelReason))one.set(k,e);});
      const bookings=[...one.values()],given=bookings.filter(e=>e.cancelReason);
      const by={};given.forEach(e=>{by[e.cancelReason]=(by[e.cancelReason]||0)+1;});
      const rows=Object.entries(by).sort((a,b)=>b[1]-a[1]);
      const mx=rows.length?rows[0][1]:1;
      const words=given.filter(e=>e.cancelReason==='other'&&e.cancelNote).sort((a,b)=>String(b.sessionDate||'').localeCompare(String(a.sessionDate||''))).slice(0,6);
      return`<div class="chart-card cx-card">
        <div class="chart-card-title">${t('anCancelWhy')}</div>
        <div class="chart-card-sub">${esc(t('anCancelWhySub').replace('{0}',given.length).replace('{1}',given.filter(e=>e.cancelledBy==='staff').length))}</div>
        ${rows.length?rows.map(([code,n])=>`<div class="analytics-bar-row">
          <div class="analytics-bar-label an-minw150">${esc(_cancelReasonText({cancelReason:code}))}</div>
          <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.min(100,Math.round(n/mx*100)))+'%','--an-bg':'var(--orange)'})}"></div></div>
          <div class="analytics-bar-value"><bdi>${n}</bdi> · ${Math.round(n/given.length*100)}%</div>
        </div>`).join(''):_emptyState(t('anCancelWhyNone'))}
        ${words.length?`<div class="cx-words-title">${t('anCancelNotes')}</div>${words.map(e=>`<div class="cx-word">“${esc(e.cancelNote)}” <span>${esc(shortDate(e.sessionDate))}</span></div>`).join('')}`:''}
      </div>`;
    })()}
    <div class="analytics-section-title">${t('anRetentionTitle')}</div>
    <div class="analytics-highlight-row">
      <div class="analytics-highlight-card">
        <div class="hl-item">
          <div class="hl-label">${t('anRepeatRate')}</div>
          <div class="hl-value an-c-green">${retRepeatPct}%
            <span class="an-hl-note6">${retRepeatRiders}/${retTotalRiders} ${t('anRepeatRateSub')}</span>
          </div>
        </div>
        <div class="hl-item an-mb0">
          <div class="hl-label">${t('anLapsedTitle')}</div>
          <div class="hl-value ${retLapsed.length?'an-c-orange':'an-c-green'}">${retLapsed.length}
            <span class="an-hl-note6">${t('anLapsedSub')}</span>
          </div>
        </div>
      </div>
      <div class="analytics-highlight-card">
        <div class="hl-label an-mb8">${t('anCohortTitle')} <span class="an-muted-600">· ${t('anCohortSub')}</span></div>
        ${cohortRows.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="an-scroll-x-touch"><table class="t-cards analytics-trend-table an-w100-280">
          <thead><tr><th>${t('anCohortColMonth')}</th><th>${t('anCohortColNew')}</th><th>${t('anCohortColRode')}</th><th>${t('anCohortColRepeat')}</th></tr></thead>
          <tbody>${cohortRows.map(c=>`<tr><td>${c.month}</td><td>${c.signups}</td><td>${c.rode} (${c.signups?Math.round(c.rode/c.signups*100):0}%)</td><td>${c.repeat} (${c.signups?Math.round(c.repeat/c.signups*100):0}%)</td></tr>`).join('')}</tbody>
        </table></div>`:_emptyState(t('anNoData2'))}
      </div>
    </div>
    ${topCustomers.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper an-mt8">
      <div class="chart-card-title an-mb6">${t('anTopCustomers')} <span class="an-sub11">· ${t('anTopCustomersSub')}</span></div>
      <table class="t-cards analytics-trend-table">
        <thead><tr><th>${t('anLapsedColRider')}</th><th>${t('anLapsedColRides')}</th><th>${t('anSpentCol')}</th><th>${t('anLapsedColLast')}</th></tr></thead>
        <tbody>${topCustomers.map(r=>`<tr><td>${esc(r.name)}</td><td>${r.rides}</td><td>${_money(Math.round(r.spent))}</td><td>${esc(shortDate(r.last))}</td></tr>`).join('')}</tbody>
      </table>
    </div>`:''}
    ${retLapsed.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper an-mt8">
      <div class="chart-card-title an-mb6">${t('anLapsedTitle')} <span class="an-sub11">· ${t('anLapsedSub')}</span></div>
      <table class="t-cards analytics-trend-table">
        <thead><tr><th>${t('anLapsedColRider')}</th><th>${t('anLapsedColLast')}</th><th>${t('anLapsedColRides')}</th><th><span class="sr-only">${t('colActions')}</span></th></tr></thead>
        <tbody>${retLapsed.slice(0,12).map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(shortDate(r.last))}</td><td>${r.count}</td><td>${_waReengage(r.id)}</td></tr>`).join('')}</tbody>
      </table>
    </div>`:''}

    <div class="an-anchor" data-anview="operations"></div>
    <div class="analytics-section-title">${t('anDemandTitle')}</div>
    <div class="analytics-kpi-grid">
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value ${demandAvgFill>=80?'an-c-green':'an-c-text'}">${demandAvgFill}%</div>
        <div class="analytics-kpi-label">${t('anAvgFill')}</div>
        <div class="analytics-kpi-sub">${demandHeld.length} ${t('resultSessions')}</div>
      </div>
      <div class="analytics-kpi-card">
        <div class="analytics-kpi-value ${demandSoldOut>0?'an-c-orange':'an-c-mutedl'}">${demandSoldOut}</div>
        <div class="analytics-kpi-label">${t('anSoldOut')}</div>
        <div class="analytics-kpi-sub">${demandSoldOut>0?t('anAddCapacityHint'):t('anSoldOutNone')}</div>
      </div>
    </div>
    ${_anYUpHtml(upSess)}
    <div class="chart-card">
      <div class="chart-card-title">${t('anFillBySession')}</div>
      <div class="chart-card-sub">${t('anFillBySessionSub')}</div>
      ${demandRows.length?demandRows.slice(0,12).map(r=>`<div class="analytics-bar-row">
          <div class="analytics-bar-label an-minw120">${esc(dayLabel(r.s.day))} ${esc(shortDate(r.s.session_date||r.s.id))}</div>
          <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.min(100,r.fill))+'%','--an-bg':r.soldOut?'var(--orange)':'var(--green)'})}"></div></div>
          <div class="analytics-bar-value"><bdi>${r.booked}/${r.cap}</bdi> · ${r.fill}%</div>
        </div>`).join(''):noDataStr}
    </div>

    <div class="an-anchor" data-anview="operations"></div>
    <div class="analytics-section-title">${t('anPromoTitle')}</div>
    <div class="chart-card">
      <div class="chart-card-title">${t('anPromoTitle')}</div>
      <div class="chart-card-sub">${t('anPromoSub')}</div>
      ${promoRows.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper"><table class="t-cards analytics-trend-table an-w100-240">
        <thead><tr><th>${t('anPromoCol')}</th><th>${t('anPromoUses')}</th></tr></thead>
        <tbody>${promoRows.map(([code,n])=>`<tr><td class="an-b800"><button type="button" class="dmo-code" aria-haspopup="dialog" data-on-click="${_on('_dmoPcOpen',code)}"><bdi>${esc(code)}</bdi></button></td><td>${n}</td></tr>`).join('')}</tbody>
      </table></div>`:_emptyState(t('anNoPromo'))}
    </div>

    <div class="an-anchor" data-anview="revenue"></div>
    <div class="analytics-section-title">${t('coSales')}</div>
    <div class="analytics-kpi-grid">
      <div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-green">${_money(anSales.collected)}</div><div class="analytics-kpi-label">${t('cashValue')} ${deltaBadge('sales')}</div><div class="analytics-kpi-sub">${anSales.units} ${t('cashQtyCol').toLowerCase()}</div></div>
      <div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-orange">${_money(anSales.pending)}</div><div class="analytics-kpi-label">${t('printPending')}</div></div>
      ${anSales.team>0?`<div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-purple">${_money(anSales.team)}</div><div class="analytics-kpi-label">${t('payTeam')}</div></div>`:''}
    </div>
    <div class="analytics-section-title">${t('anPayTitle')}</div>
    <div class="analytics-kpi-grid">
      <div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-green">${_money(payMix.cash)}</div><div class="analytics-kpi-label">${t('anCashCollected')}</div></div>
      <div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-blue">${_money(payMix.card)}</div><div class="analytics-kpi-label">${t('anCardCollected')}</div><div class="analytics-kpi-sub">${payMixAll>0?Math.round(payMix.card/payMixAll*100):0}% ${t('anCardShare')}</div></div>
      ${payMix.online>0?`<div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-blue">${_money(payMix.online)}</div><div class="analytics-kpi-label">${t('payOnline')}</div></div>`:''}
      ${payMix.wallet>0?`<div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-blue">${_money(payMix.wallet)}</div><div class="analytics-kpi-label">${t('cwTitle')}</div></div>`:''}
      ${payMix.transfer>0?`<div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-blue">${_money(payMix.transfer)}</div><div class="analytics-kpi-label">${t('cwTransfer')}</div></div>`:''}
      ${payMix.unknown>0?`<div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-orange">${_money(payMix.unknown)}</div><div class="analytics-kpi-label an-c-orange">${t('mnyUnknown')}</div></div>`:''}
      ${anSales.discount>0?`<div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-orange">${_money(anSales.discount)}</div><div class="analytics-kpi-label">${t('anDiscountsGiven')}</div></div>`:''}
      ${anSales.refunded>0?`<div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-red">${_money(anSales.refunded)}</div><div class="analytics-kpi-label">${t('cashRefunds')}</div></div>`:''}
    </div>
    ${Object.keys(teamByMember).length?`<div class="chart-card">
      <div class="chart-card-title">${t('anTeamConsumption')}</div>
      <div class="chart-card-sub">${t('anTeamConsumptionSub')}</div>
      ${bars(teamByMember,()=>_thc('--purple','#a06af0'),v=>`${_money(v,_NOISO)}`)}
    </div>`:''}
    <div class="chart-card">
      <div class="chart-card-title">${t('anTopSellers')}</div>
      <div class="chart-card-sub">${t('anTopSellersSub')}</div>
      ${anTopItems.length?anTopItems.map(it=>{const mx=anTopItems[0].qty||1;return`<div class="analytics-bar-row">
        <div class="analytics-bar-label an-minw120">${esc(it.name)}</div>
        <div class="analytics-bar-track"><div class="analytics-bar-fill an-fill" data-cssv="${_cssv({'--an-w':(Math.min(100,Math.round(it.qty/mx*100)))+'%','--an-bg':'var(--green)'})}"></div></div>
        <div class="analytics-bar-value"><bdi>${it.qty}</bdi> · ${_money(Math.round(it.value*100)/100)}</div>
      </div>`;}).join(''):_emptyState(t('cashNoSalesSession'))}
    </div>
    <div class="an-anchor" data-anview="growth"></div>
    <!--an-lazy:growth-->`;
  _anMount(_anHtml,{growth:growthSection,ratings:()=>bikeHealthSection(queue)});
}

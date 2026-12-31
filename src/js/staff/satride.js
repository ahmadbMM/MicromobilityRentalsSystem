// ── The Saturday ride: a section of its own (2026-12-12) ────────────────────────────────────────────────────────────
// The owner: "do a full rework on the saturday social ride bookings page in the staff app, put it in a separate section
// instead of in the bookings page and do a full redesign ... make sure to perfect the phone screen design". /saturday-ride,
// on the rail under Bookings (the part staff-parts/satride.js; its own section id 'satride': admins, and an account whose
// Team list names it). The ride stays on Bookings as it was. One ride at a time, in four stages: Requests (choosing the
// riders), List (between publishing and the ride), Morning (check-in), After (results). Every write is one the desk
// already makes (approveEntry, rejectEntry, unapproveEntry, the check-in drawer's Confirm, _saveCommAdd, _noShowMany,
// closeOutSession, toggleSession, _bfpToggle): this section only draws and calls them. While it is open S.sfSession is its
// ride, so the desk's "open session" helpers (the ride marks, the reports, Approve all, Publish) act on that ride.
// No prices, no paid / owed, no add-ons, no Return bike, no waitlist figure or action, no week strip here.
const SR2_STAGES=['requests','list','morning','after'];
const SR2_STAGE_KEY={requests:'sr2Requests',list:'sr2List',morning:'sr2Morning',after:'sr2After'};
const SR2_STC={requests:'sr2-st-requests',list:'sr2-st-list',morning:'sr2-st-morning',after:'sr2-st-after'};
const SR2_ADULT=['Road','Road Carbon','Hybrid','Mountain'];
function _sr2S(){return S._sr2||(S._sr2=_sr3rFLoad({sid:'',q:'',mem:'',bike:'',grp:'',first:false,code:false,sr3rTy:'',sr3rSz:'',sr3rLast:false,sr3rMiss:false,cm:'all',nh:false,sel:'',open:'',sk:'',sd:1,ch:{},wk:null,gv:null}));}
function _sr2Day(s){return String((s&&(s.session_date||s.id))||'').slice(0,10);}
function _sr2Rides(){
  const td=todayStr(),L=allSessions().filter(s=>s&&s.status!=='deleted'&&_rideKind(s)==='saturday');
  return L.filter(s=>_sr2Day(s)>=td).sort((a,b)=>_sr2Day(a).localeCompare(_sr2Day(b))).concat(L.filter(s=>_sr2Day(s)<td).sort((a,b)=>_sr2Day(b).localeCompare(_sr2Day(a))));
}
function _sr2Rows(sid){return(_qBySession().get(sid)||[]).filter(e=>e.status!=='removed');}
// A place given: approved, and not cancelled (a waitlisted request holds none).
function _sr2Appr(e){return !!e&&e.approval==='approved'&&!['cancelled','removed','waitlist'].includes(e.status);}
function _sr2In(e){return !!e&&(e.status==='active'||e.status==='done')&&(!!e.checkedInAt||e.status==='active');}
// Finished: the day has passed, or today's ride was closed with nobody left to settle (Finish the ride).
function _sr2Fin(s){
  const d=_sr2Day(s),td=todayStr();if(d<td)return true;if(d>td)return false;
  return s.status==='closed'&&!_coCount(s.id)&&_sr2Rows(s.id).some(e=>_sr2In(e)||e.status==='noshow');
}
// The ride the section opens on: the next one not finished (today's until it is), else the latest.
function _sr2Default(rides){
  const td=todayStr();
  return rides.find(s=>_sr2Day(s)>=td&&!_sr2Fin(s))||rides.slice().sort((a,b)=>_sr2Day(b).localeCompare(_sr2Day(a))).find(s=>_sr2Day(s)<=td)||rides[0]||null;
}
// The stage a ride is in; a tab the staffer tapped (S._sr2Sub, in the address) stays until they leave or change the ride.
function _sr2Auto(s){const d=_sr2Day(s),td=todayStr();if(d<td||_sr2Fin(s))return'after';if(!_commPublished(s))return'requests';return d===td?'morning':'list';}
function _sr2Stage(s){return SR2_STAGES.includes(S._sr2Sub)?S._sr2Sub:_sr2Auto(s);}
function _sr2Sess(){const st=_sr2S();return st.sid?_sessGet(st.sid):null;}
function _sr2Ed(){return _editOk('satride');}
function _sr2Paint(){if(S.view==='staff'&&S.staffTab==='satride')renderStaffQueue();}
// ── The riders' records (staff_sat_records, 20261212010000): read once per ride and on Refresh; a database without the
// function shows no numbers and says nothing.
function _sr2RecLoad(sid,force){
  const c=S._sr2R&&S._sr2R.sid===sid?S._sr2R:null;
  if(!sb||S._sr2ROff||(c&&(c.busy||(!force&&Date.now()-c.at<6e5))))return;
  const cur=S._sr2R={sid,by:c?c.by:null,busy:true,at:Date.now()};
  Promise.resolve(sb.rpc('staff_sat_records',{p_session:sid})).then(({data,error})=>{
    if(S._sr2R!==cur)return;cur.busy=false;
    if(error){if(_rpcAbsent(error))S._sr2ROff=true;else cur.at=Date.now()-54e4;return;}
    cur.by=new Map((Array.isArray(data)?data:[]).map(r=>[String(r.c),{rides:Number(r.rides)||0,given5:Number(r.given5)||0,missed5:Number(r.missed5)||0,last:String(r.last||'').slice(0,10)}]));
    _sr2Paint();
  },()=>{if(S._sr2R===cur){cur.busy=false;cur.at=Date.now()-54e4;}});
}
function _sr2Rec(e){const c=S._sr2R;return c&&c.by&&e&&e.customerId&&c.sid===e.sessionId?c.by.get(String(e.customerId))||null:null;}
function _sr2First(e){const c=S._sr2R;if(c&&c.by&&e&&c.sid===e.sessionId){const r=_sr2Rec(e);return !!r&&r.rides===0;}return _n6cIsFirst(e);}
// A rider's own show rate: shown / given over their last five places; no record: 0.53, a member 0.72; kept in 0.2 .. 0.98.
function _sr2Rate(e){const r=_sr2Rec(e),v=r&&r.given5>0?(r.given5-r.missed5)/r.given5:_isSatMember(e)?0.72:0.53;return Math.min(0.98,Math.max(0.2,v));}
function _sr2Expected(rows){return Math.round(rows.filter(_sr2Appr).reduce((a,e)=>a+_sr2Rate(e),0));}
// Our bikes for the ride: the adult types' places on the session, else the fleet's adult bikes that can go out.
function _sr2Fleet(s){
  let n=0,any=false;SR2_ADULT.forEach(ty=>{const v=_n6rTypePlaces(s,ty);if(v!=null){any=true;n+=v;}});
  if(any)return n;
  return getBikes().filter(b=>b&&(SR2_ADULT.includes(b.type)||b.type==='Gravel')&&!['retired','missing','sold','maintenance'].includes(b.status)).length;
}
function _sr2Meter(s,rows){const ap=rows.filter(_sr2Appr),own=ap.filter(_isOwnBike).length,need=ap.length-own,have=_sr2Fleet(s);return{own,need,have,over:Math.max(0,need-have),n:ap.length};}
// The ride's two moments (the gathering and the start), as the rider's "I'm coming" reads them.
function _sr2Coming(e,tm){return !!e&&!!e.comingAt&&!!_stcAt(e,tm);}
function _sr2Req(e){return e.approval==='rejected'?'r':e.approval==='approved'?'a':'p';}
function _sr2Hit(e,q){
  const f=v=>String(v==null?'':v).toLowerCase();q=f(q).trim();if(!q)return true;
  const dg=q.replace(/\D/g,'');
  return f(e.name).includes(q)||('#'+f(e.queueNum)).includes(q)||f(e.queueNum)===q.replace(/^#/,'')||(dg.length>=3&&f(e.phone).replace(/\D/g,'').includes(dg));
}
function _sr2Lane(){try{const v=localStorage.getItem('cq_sr2_lane');return v==='yes'||v==='no'?v:'';}catch(_){return'';}}
function _sr2LaneSet(v){try{if(v)localStorage.setItem('cq_sr2_lane',v);else localStorage.removeItem('cq_sr2_lane');}catch(_){}_sr2Paint();}
// The stage's riders, filtered and in order.
function _sr2List(s,stage){
  const st=_sr2S(),tm=_stcTm(s),all=_sr2Rows(s.id);
  _sr3rFSave();if(stage==='requests')_sr3rDupScan(s,all);
  let L;
  if(stage==='requests')L=all.filter(e=>e.status!=='noshow'&&(e.status!=='cancelled'||e.approval==='rejected'));
  else if(stage==='list')L=all.filter(e=>_sr2Appr(e)||(e.status==='cancelled'&&e.approval==='approved'));
  else L=all.filter(_sr2Appr);
  const mem=stage==='morning'?_sr2Lane():st.mem;
  if(mem)L=L.filter(e=>_isSatMember(e)===(mem==='yes'));
  if(st.bike)L=L.filter(e=>_isOwnBike(e)===(st.bike==='own'));
  if(st.grp)L=L.filter(e=>e.rideGroup===st.grp);
  if(st.first)L=L.filter(_sr2First);
  if(st.code)L=L.filter(e=>!!e.rideCode);
  if(stage==='requests')L=_sr3rFilter(L,s);
  if(st.q)L=L.filter(e=>_sr2Hit(e,st.q));
  L=_sr3pMine(s,stage,L); // a ride lead's own group (sr3p)
  if(stage==='list'&&st.cm!=='all')L=L.filter(e=>st.cm==='cancelled'?e.status==='cancelled':st.cm==='coming'?e.status==='waiting'&&_sr2Coming(e,tm):e.status==='waiting'&&!_sr2Coming(e,tm));
  if(stage==='morning'&&st.nh)L=L.filter(e=>e.status==='waiting'&&!e.checkedInAt);
  const num=e=>Number(e.queueNum)||0,at=e=>String(e.registeredAt||'');
  const rank=stage==='requests'?e=>({p:0,a:1,r:2})[_sr2Req(e)]
    :stage==='list'?e=>e.status==='cancelled'?1:0
    :stage==='morning'?e=>e.status==='waiting'?(st.nh&&_sr2Coming(e,tm)?0:1):e.status==='noshow'?3:2
    :e=>_sr2In(e)?0:e.status==='noshow'?2:1;
  const keys={no:num,name:e=>String(e.name||'').toLowerCase(),bike:e=>_isOwnBike(e)?0:1,height:e=>Number(e.height)||0,group:e=>String(e.rideGroup||'~'),
    rides:e=>(_sr2Rec(e)||{rides:-1}).rides,missed:e=>(_sr2Rec(e)||{missed5:-1}).missed5,last:e=>(_sr2Rec(e)||{last:''}).last,
    coming:e=>_sr2Coming(e,tm)?0:1,state:rank,inat:e=>String(e.checkedInAt||'~')};
  const k=keys[st.sk];
  return L.slice().sort((a,b)=>{
    if(k){const x=k(a),y=k(b);if(x!==y)return(x<y?-1:1)*st.sd;}
    return rank(a)-rank(b)||(stage==='requests'?at(a).localeCompare(at(b)):num(a)-num(b))||at(a).localeCompare(at(b));
  });
}
// ── Drawing ──────────────────────────────────────────────────────────────────────────────────────────────────────────
function _sr2Num(v){return`<bdi dir="ltr" class="num">${esc(String(v))}</bdi>`;}
function _sr2Chev(back){return`<svg aria-hidden="true" class="sr2-chev${back?' sr2-chev-b':''}" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>`;}
function _sr2Facts(s,rows){
  const n=rows.filter(_sr2Appr).length,mu=_safeUrl(s.meet_url),mn=String((S.lang==='ar'&&s.meet_name_ar)||s.meet_name||'').trim(),bf=_bfName(s),cap=Number(s.spots)||0;
  return[`<span><span class="sr2-dow">${dayLabel(s.day)} </span>${esc(shortDate(_sr2Day(s)))}</span>`,`<span>${esc(sessionTime(s))}</span>`,
    `<span class="sr2-places">${cap?esc(_tnk('sr2Places',_sr2Num(cap),1)).replace('{0}',_sr2Num(n)).replace('{1}',_sr2Num(cap)):esc(_tnk('sr2PlacesN',_sr2Num(n))).replace('{0}',_sr2Num(n))}</span>`,
    mu?`<a class="sr2-meet" href="${esc(mu)}" target="_blank" rel="noopener">${_artIcon('pin',12)} ${esc(mn||t('meetPointLbl'))}</a>`:mn?`<span>${esc(mn)}</span>`:'',
    bf?`<span>${_artIcon('cup',12)} ${esc(t('infoBreakfastAt').replace('{0}',bf))}</span>`:'',_sr3wRouteFacts(s),_sr3wWxChip(s)].filter(Boolean).join('<span class="sr2-dot" aria-hidden="true">·</span>');
}
function _sr2Tools(s,stage,rows){
  const sid=s.id,ed=_sr2Ed(),b=(fn,arg,ic,lbl,cls)=>`<button type="button" class="btn-sm btn-muted rq-nw${cls?' '+cls:''}" data-on-click="${arg==null?_on(fn):_on(fn,arg)}">${ic?_artIcon(ic,13)+' ':''}${lbl}</button>`;
  const nPend=rows.filter(e=>_apprOf(e)==='pending'&&e.status==='waiting').length,pub=_commPublished(s);
  const pri=ed?`<button type="button" class="btn-sm btn-muted rq-nw sr2-scan" aria-label="${esc(t('scanBtn'))}" data-on-click="${_on('openScanModal')}">${_artIcon('camera',15)} <span class="sr2-sa-l">${esc(t('scanBtn'))}</span></button>`:'';
  const vis=_rmSessBtn(sid)+_n6tSessBtn(sid);
  return _shTools('sh:sr2',{title:t('sr2Title'),fold:1,visH:'shGrpSession',pri,vis,grp:[
    ['shGrpAdd',(ed&&isAdmin()&&_caSessList().some(x=>x.id===sid)?b('showCommAddModal',null,'person',esc(t('commAddRiderBtn')),'sr2-add'):'')
      +(ed&&stage==='requests'&&nPend?`<button type="button" class="btn-sm btn-muted rq-nw sr2-appr-all" data-on-click="${_on('bulkApprovePending')}">${_artIcon('check',13)} ${esc(t('bulkApproveBtn').replace('{0}',String(nPend)))}</button>`:'')
      +(ed&&stage==='requests'&&isAdmin()&&!pub?b('publishCommResults',null,'check',esc(t('publishBtn')),'sr2-pub-m'):'')],
    ['shGrpPeople',(ed?b('_annOpen',_sr2Day(s),'whatsapp',esc(t('annBtn')),'sr2-ann'):'')],
    ['shGrpSession',_sr3wTools(s)],
    ['shGrpReports',_sr2RepBtns(s,b)],
    ['shGrpYou',(ed&&isAdmin()&&!S._sr3mCOff?b('_sr3mCfgOpen',null,'pin',esc(t('sr3mSelfCfg')),'sr3m-cfg'):'')+b('_sr2Refresh',null,'cycle',esc(t('ridersRefresh')),'sr2-refresh')],
  ]});
}
// The reports, each for the accounts that may open it today (as the Reports section decides: the roster's and the codes'
// with Bookings, the three Saturday reports and the breakfast ratings with Analytics).
function _sr2RepBtns(s,b){
  const q=_deskTabOk('queue'),an=_deskTabOk('analytics');
  return(q?b('_sr2Roster',null,'print',esc(t('rp2Roster')),'sr2-rep-roster')+b('_satcRepOpen',s.id,'print',esc(t('satcRep')),'sr2-rep-code')+b('_scbOpen',s.id,'rows',esc(t('scbTitle')),'sr2-rep-acc'):'')
    +(an?b('_sr2Srr','checked_in','chart',esc(t('srrTitleCi')),'sr2-rep-ci')+b('_sr2Srr','mixed','chart',esc(t('srrTitleMx')),'sr2-rep-mx')+b('_sr2Srr','all','chart',esc(t('srrTitle')),'sr2-rep-all'):'')
    +((q||an)&&_hasBreakfast(s)?b('_sr2BfRep',null,'cup',esc(t('bfRepKind')),'sr2-rep-bf'):'')
    +(q&&_tszAsk(s)?b('_sr2TszRep',null,'print',esc(t('tszRepKind')),'sr2-rep-tsz'):'');
}
// Another part's own function (the roster and the breakfast report in sessreport, the three Saturday reports in reports,
// the session's status in sessions), asked for by a built name after its part is in: named outright, the build would
// carry it and everything it reaches in the desk core for every staff device.
async function _sr2Far(part,n,...a){try{await _loadStaffPart(part);}catch(_){}const f=globalThis[n];return typeof f==='function'?f(...a):undefined;}
function _sr2Roster(){const s=_sr2Sess();if(s){S.sfSession=s.id;_sr2Far('sessreport','print'+'CommunityRoster',s);}}
function _sr2Srr(mode){_sr2Far('reports','_srr'+'Open',mode);}
function _sr2TszRep(){const s=_sr2Sess();if(s){S.sfSession=s.id;_sr2Far('sessreport','print'+'ShirtReport');}}
function _sr2BfRep(){const s=_sr2Sess();if(s){S.sfSession=s.id;_sr2Far('sessreport','print'+'BreakfastReport');}}
function _sr2Refresh(){
  const s=_sr2Sess();if(!s)return;
  _sr2RecLoad(s.id,true);_sr3rLoad(s.id,true);_sr3pLoad(s.id,true);_sr3mHLoad(s.id,true);if(_tszAsk(s))_tszSOf(s.id,true);if(S._srm&&S._srm.sid===s.id)S._srm.at=0;
  Promise.resolve(loadDataLight()).catch(()=>{}).then(_sr2Paint);
}
function _sr2PickHtml(rides,s,stage,rows){
  const chrono=rides.slice().sort((a,b)=>_sr2Day(a).localeCompare(_sr2Day(b))),i=chrono.findIndex(x=>x.id===s.id),pv=chrono[i-1],nx=chrono[i+1],ed=_sr2Ed();
  const nav=(x,lbl,back)=>`<button type="button" class="btn-sm btn-muted sr2-nav" aria-label="${esc(t(lbl))}" title="${esc(t(lbl))}"${x?` data-on-click="${_on('_sr2SetRide',x.id)}"`:' disabled'}>${_sr2Chev(back)}</button>`;
  // the stage's own action, in sight on every screen
  // the riders with no answer, as _sr2Silent sends and the List figures count them (full review 2026-12-22: it counted the ones
  // who had said they are coming too, and opened an empty sheet); the sheet itself needs the Bookings edit right (openRemindSheet)
  const tm=_stcTm(s),pend=stage==='list'&&_editOk('queue')?rows.filter(e=>_sr2Appr(e)&&e.status==='waiting'&&!e.checkedInAt&&!_sr2Coming(e,tm)).length:0;
  const act=!ed?'':stage==='requests'&&isAdmin()&&!_commPublished(s)?`<button type="button" class="btn-sm btn-green sr2-stage-act sr2-pub" data-on-click="${_on('publishCommResults')}">${esc(t('publishBtn'))}</button>`
    :stage==='morning'&&_sr3kWho()?`<button type="button" class="btn-sm btn-green sr2-stage-act sr3k-walk" aria-haspopup="dialog" data-on-click="${_on('_sr3kWalkOpen',s.id)}">${_artIcon('walk',13)} ${esc(t('sr3kWalk'))}</button>`
    :stage==='list'&&pend?`<button type="button" class="btn-sm btn-green sr2-stage-act sr2-silent" aria-haspopup="dialog" aria-label="${esc(t('sr2Silent'))}" title="${esc(t('sr2Silent'))}" data-on-click="${_on('_sr2Silent')}">${_artIcon('whatsapp',13)} <span class="sr2-sa-l">${esc(t('sr2Silent'))}</span></button>`:'';
  return`<div class="sr2-pick">${nav(pv,'sr2Prev',true)}<select id="sr2-ride" class="filter-select sr2-ride" aria-label="${esc(t('sr2Ride'))}" data-on-change="${_on('_sr2SetRide',_P('value'))}">${rides.map(x=>`<option value="${esc(x.id)}"${x.id===s.id?' selected':''}>${esc(_sessLabel(x)+_sr3wDraftLbl(x))}</option>`).join('')}</select>${nav(nx,'sr2Next',false)}${act}${_sr3wOpenBtn(s)}</div>`;
}
function _sr2SetRide(id){const st=_sr2S();if(!id||st.sid===id||!_sessGet(id))return;st.sid=id;st.sel='';st.open='';st.q='';st.cm='all';st.nh=false;st.ch={};S._sr2Sub='';_sr2Paint();}
function _sr2Go(stage){if(!SR2_STAGES.includes(stage))return;const st=_sr2S();S._sr2Sub=stage;st.open='';st.sk='';st.sd=1;_sr2Paint();const b=document.querySelector('#tab-satride .sr2-tab[aria-selected="true"]');if(b)try{b.focus({preventScroll:true});}catch(_){}}
function _sr2TabsHtml(s,stage){
  const auto=_sr2Auto(s);
  return`<div class="sr2-tabs" role="tablist" aria-label="${esc(t('sr2Title'))}">${SR2_STAGES.map(k=>`<button type="button" role="tab" id="sr2-tab-${k}" class="sr2-tab${stage===k?' active':''}${auto===k?' sr2-now':''}" aria-selected="${stage===k}" aria-controls="sr2-panel" tabindex="${stage===k?0:-1}" data-on-click="${_on('_sr2Go',k)}" data-on-keydown="${_on('_sr2TabKey',_EV,k)}">${esc(t(SR2_STAGE_KEY[k]))}</button>`).join('')}</div>`;
}
function _sr2TabKey(ev,k){
  const d=ev.key==='ArrowRight'||ev.key==='ArrowDown'?1:ev.key==='ArrowLeft'||ev.key==='ArrowUp'?-1:0;if(!d)return;
  ev.preventDefault();const n=SR2_STAGES.length,i=SR2_STAGES.indexOf(k);_sr2Go(SR2_STAGES[(i+(_isRtl()&&/Left|Right/.test(ev.key)?-d:d)+n)%n]);
}
// The minutes to the start, counted down; after it, how long ago.
function _sr2Clock(s){
  const tm=_stcTm(s);if(!tm||!Number.isFinite(tm.st))return'';
  const m=Math.round((tm.st-Date.now())/6e4);
  if(m>=0)return m>180?t('sr2ToStartH').replace('{0}',String(Math.round(m/60))):t('sr2ToStart').replace('{0}',String(m));
  return -m>180?t('sr2StartedH').replace('{0}',String(Math.round(-m/60))):t('sr2Started').replace('{0}',String(-m));
}
function _sr2Tick(){
  if(S.view!=='staff'||S.staffTab!=='satride'){if(S._sr2Tm){clearInterval(S._sr2Tm);S._sr2Tm=0;}return;}
  const s=_sr2Sess();if(!s)return;const w=_sr2Clock(s);
  document.querySelectorAll('#tab-satride .sr2-clock').forEach(x=>{if(x.textContent!==w)x.textContent=w;});
  // the stage moves by itself at midnight and at the start (the no-show button appears then)
  const k=_sr2Auto(s)+'|'+(_sr2StartedNow(s)?1:0);if(S._sr2TickK&&S._sr2TickK!==k&&!_sr2Typing())_sr2Paint();S._sr2TickK=k;
}
function _sr2StartedNow(s){const tm=_stcTm(s);return !!tm&&Number.isFinite(tm.st)&&Date.now()>=tm.st;}
function _sr2Typing(){const a=document.activeElement;return !!a&&(a.id==='sr2-q'||a.id==='sr2-wk-q');}
// The figures: f = [[value, label, class, handler?]], drawn as a compact strip (a phone, sticky) and as tiles (the panel).
function _sr2Figs(s,stage,rows){
  const ap=rows.filter(_sr2Appr),tm=_stcTm(s),n=v=>String(v);
  if(stage==='requests'){
    const pend=rows.filter(e=>_sr2Req(e)==='p'&&e.status!=='cancelled').length,rej=rows.filter(e=>_sr2Req(e)==='r').length;
    return[[n(pend),t('sr2FPend'),'sr2-f-pend'],[n(ap.length),t('apprApprovedChip'),'sr2-f-ok'],[n(rej),t('sr2NotWeek'),'sr2-f-no']];
  }
  if(stage==='list'){
    const w=ap.filter(e=>e.status==='waiting'),c=w.filter(e=>_sr2Coming(e,tm)).length,x=rows.filter(e=>e.status==='cancelled'&&e.approval==='approved').length;
    return[[n(c),t('sr2Coming'),'sr2-f-ok'],[n(w.length-c),t('sr2NoAns'),'sr2-f-pend'],[n(x),t('statusCancelled'),'sr2-f-no']];
  }
  const ins=ap.filter(_sr2In),ns=ap.filter(e=>e.status==='noshow'),exp=ap.filter(e=>e.status==='waiting'&&!e.checkedInAt);
  const own=ins.filter(_isOwnBike).length,beg=ins.filter(e=>e.rideGroup==='beg').length,int=ins.filter(e=>e.rideGroup==='int').length;
  if(stage==='morning'){
    const bf=ins.length+ap.filter(e=>!_sr2In(e)&&e.bfPassAt).length;
    return[[n(ins.length),t('sr2In'),'sr2-f-ok'],[n(exp.length),t('sr2Expected'),'sr2-f-pend sr2-f-exp'],[`${ins.length-own} / ${own}`,t('sr2OursOwn'),'',null,t('sr2OursOwnS')],[`${beg} / ${int}`,t('sr2BegInt'),'',null,_rgShort('beg')+' / '+_rgShort('int')],
      ...(_hasBreakfast(s)?[[n(bf),t('sr2Bf'),'sr2-f-bf']]:[])];
  }
  // After (a1): the show rate against the previous Saturday ride, in points
  const rate=ap.length?Math.round(ins.length/ap.length*100):0,pv=_sr2PrevRate(s),d=pv==null||!ap.length?null:rate-pv;
  const mem=ins.filter(_isSatMember).length;
  return[[n(ins.length),t('sr2In'),'sr2-f-ok'],[n(ns.length+exp.length),t('statusNoshow'),'sr2-f-no'],[rate+'%',t('sr2ShowRate'),'',d==null?'':(d>0?'+':'')+d],
    [n(ins.filter(_sr2First).length),t('sr2FirstRode'),''],[`${mem} / ${ins.length-mem}`,t('sr2MemRode'),'']];
}
function _sr2PrevRate(s){
  const d=_sr2Day(s),p=_sr2Rides().filter(x=>_sr2Day(x)<d).sort((a,b)=>_sr2Day(b).localeCompare(_sr2Day(a)))[0];if(!p)return null;
  const ap=_sr2Rows(p.id).filter(_sr2Appr);return ap.length?Math.round(ap.filter(_sr2In).length/ap.length*100):null;
}
function _sr2FigsHtml(f,cls,s,stage){
  const st=_sr2S();
  return`<div class="sr2-figs ${cls}" role="group" aria-label="${esc(t(SR2_STAGE_KEY[stage]))}">${f.map(([v,l,c,dl,sh])=>{if(sh&&cls==='sr2-ph')l=sh;
    const tog=stage==='morning'&&/sr2-f-exp/.test(c); // Still expected is the Not here yet switch too
    const inner=`<b class="sr2-fv">${esc(v)}</b><span class="sr2-fl">${esc(tog&&cls==='sr2-ph'?t('sr2NotHere'):l)}</span>${dl?`<i class="sr2-fd${/^\+/.test(dl)?' up':/^-/.test(dl)?' down':''}" title="${esc(t('sr2Pts'))}">${esc(dl)}</i>`:''}`;
    return tog?`<button type="button" class="sr2-fig sr2-fig-b ${c}${st.nh?' on':''}" aria-pressed="${!!st.nh}" aria-label="${esc(t('sr2NotHere')+' · '+v)}" data-on-click="${_on('_sr2Nh')}">${inner}</button>`:`<span class="sr2-fig ${c}">${inner}</span>`;
  }).join('')}${stage==='morning'?`<span class="sr2-fig sr2-f-clock">${_artIcon('clock',12)}<span class="sr2-clock">${esc(_sr2Clock(s))}</span></span>`:''}</div>`;
}
function _sr2Nh(){const st=_sr2S();st.nh=!st.nh;_sr2Paint();}
// Requests: the bike meter (one bar: our bikes needed / bikes we have; past the fleet it warns, never blocks) and the
// expected turnout.
function _sr2MeterHtml(s,rows,cls){
  const m=_sr2Meter(s,rows),pct=m.have?Math.min(100,Math.round(m.need/m.have*100)):m.need?100:0,ex=_sr2Expected(rows);
  return`<div class="sr2-meter ${cls}${m.over?' over':''}"><div class="sr2-m-top"><span class="sr2-m-l">${_artIcon('bike',13)} ${esc(t('sr2Meter'))}</span><span class="sr2-m-n">${esc(t('sr2MeterTxt')).replace('{0}',_sr2Num(m.need)).replace('{1}',_sr2Num(m.have))}</span><span class="sr2-m-own">${esc(t('sr2OwnN')).replace('{0}',_sr2Num(m.own))}</span></div>
    <div class="sr2-m-track" role="img" aria-label="${esc(t('sr2MeterTxt').replace('{0}',m.need).replace('{1}',m.have))}"><i class="sr2-m-bar" data-cssv="${_cssv({'--w':pct+'%'})}"></i></div>
    ${m.over?`<div class="sr2-m-warn" role="status">${_artIcon('warn',12)} ${esc(t('sr2Over').replace('{0}',String(m.over)))}</div>`:''}
    <div class="sr2-exp" title="${esc(t('sr2ExpectTip'))}"><span>${esc(t('sr2Expect')).replace('{0}',_sr2Num(m.n)).replace('{1}',_sr2Num(ex))}</span>${_sr3rTgtHtml(s,rows,ex)}</div></div>`;
}
// ── A rider's row: one design, tuned per stage ──
function _sr2RecHtml(e){
  const r=_sr2Rec(e);if(!r)return'';
  return`<span class="sr2-rec">${r.rides?`<span class="sr2-rc">${esc(_tn('cntRides',r.rides))}</span>`:''}${r.given5?`<span class="sr2-rc${r.missed5?' sr2-rc-miss':''}">${esc(t('sr2Missed').replace('{0}',String(r.missed5)).replace('{1}',String(r.given5)))}</span>`:''}${r.last?`<span class="sr2-rc sr2-rc-last">${esc(t('sr2Last').replace('{0}',shortDate(r.last)))}</span>`:''}</span>`;
}
function _sr2Marks(e,stage,tm){
  const r=_sr2Rec(e),mk=(c,txt,tip)=>`<span class="sr2-mk ${c}"${tip?` title="${esc(tip)}"`:''}>${txt}</span>`;
  return(_sr2First(e)?mk('sr2-mk-first',esc(t('n6cFirstChip'))):'')
    +(r&&r.rides?mk('sr2-mk-n',_sr2Num(r.rides),_tn('cntRides',r.rides)):'')
    +(r&&r.missed5?mk('sr2-mk-miss',_sr2Num(r.missed5+'/'+r.given5),t('sr2Missed').replace('{0}',String(r.missed5)).replace('{1}',String(r.given5))):'')
    +(e.status==='waiting'&&_sr2Coming(e,tm)?`<span class="sr2-mk sr2-mk-coming" role="img" aria-label="${esc(t('stillMark'))}" title="${esc(t('stillMark'))}">${_artIcon('check',11)}</span>`:'')
    +(e.bfPassAt?`<span class="sr2-mk sr2-mk-bf" role="img" aria-label="${esc(t('bfPassLbl'))}" title="${esc(t('bfPassLbl'))}">${_artIcon('cup',11)}</span>`:'')
    +(stage!=='requests'&&e.status==='cancelled'?mk('sr2-mk-x',esc(t(e.cancelReason==='cant_come'?'stillNo':'statusCancelled'))):'')
    +(stage!=='list'&&e.status==='noshow'?mk('sr2-mk-x',esc(t('statusNoshow'))):'')
    +(stage==='requests'?_sr3rDupMk(e):'')+(stage==='morning'?_sr3mMark(e):'');
}
function _sr2BikeTxt(e){return _sr3pRowBike(e)||(_isOwnBike(e)?t('sr2Own'):e.typePreference&&e.typePreference!=='Any'?typeLabel(e.typePreference):t('sr2Ours'));}
function _sr2Size(e){const z=!_isOwnBike(e)&&e.height?_fitOf(e,e.typePreference&&e.typePreference!=='Any'?e.typePreference:'Road'):'';return z==='Kids'?'':z;}
// The Morning row's two choices: the bike (Own, or the adult types the check-in offers) and the group, as this device
// has them picked (st.ch), else the booking's own.
function _sr2Choice(e){
  const c=_sr2S().ch[e.id]||{},ty=c.ty||(_isOwnBike(e)?'Own':SR2_ADULT.includes(e.typePreference)?e.typePreference:''),rg=c.rg||(_rgOk(e.rideGroup)?e.rideGroup:'');
  return{ty,rg};
}
function _sr2Types(s){const l=bikeTypeOpts(_ownOffered(s),_noCarbonSessIds.has(s.id));return l.filter(ty=>ty==='Own').concat(l.filter(ty=>SR2_ADULT.includes(ty)));}
function _sr2ChoiceHtml(e,s){
  const c=_sr2Choice(e),who=_rowWho(e);
  const btn=(k,v,on,lbl,full)=>`<button type="button" class="sr2-opt${on?' active':''}" aria-pressed="${on}"${full?` aria-label="${esc(full)}" title="${esc(full)}"`:''} data-on-click="${_on('_sr2Pick',e.id,k,v)}">${esc(lbl)}</button>`;
  return[`<span class="sr2-seg" role="group" aria-label="${esc(t('bikeTypeLabel')+' · '+who)}">${_sr2Types(s).map(ty=>btn('ty',ty,c.ty===ty,ty==='Own'?t('sr2Own'):typeLabel(ty))).join('')}</span>`,
    `<span class="sr2-seg" role="group" aria-label="${esc(t('colGroup')+' · '+who)}">${RIDE_GROUPS.map(g=>_sr3mSugMark(btn('rg',g,c.rg===g,_rgShort(g),_rgName(g)),e,g,c.rg)).join('')}</span>`];
}
function _sr2Pick(id,k,v){const st=_sr2S(),c=st.ch[id]||(st.ch[id]={});c[k]=c[k]===v&&k==='ty'?'':v;_sr2RowRedraw(id);}
function _sr2StateHtml(e,stage,tm){
  if(stage==='requests'){const q=_sr2Req(e);return q==='a'?_pill('success',esc(t('apprApprovedChip'))):q==='r'?_pill('muted',esc(t('sr2NotWeek'))):_pill('warning',esc(t('sr2StWait')));}
  if(stage==='list')return e.status==='cancelled'?_pill('danger',esc(t(e.cancelReason==='cant_come'?'stillNo':'statusCancelled'))):_sr2Coming(e,tm)?_pill('success',esc(t('sr2Coming'))):_pill('muted',esc(t('sr2NoAns')));
  // Morning: the tick and the time are enough beside the row's tint (the words stay for a screen reader)
  if(_sr2In(e))return _pill('success',`${_artIcon('check',11)} <span${stage==='morning'&&e.checkedInAt?' class="sr-only"':''}>${esc(t('sr2In'))}</span>${e.checkedInAt?' '+_sr2Num(fmt12h(_ksaHm(e.checkedInAt))):''}`);
  if(e.status==='noshow')return _pill('danger',esc(t('statusNoshow')));
  return stage==='after'?_pill('muted',esc(t('sr2StOpen'))):_sr2Coming(e,tm)?_pill('info',esc(t('sr2Coming'))):'';
}
function _sr2ActBtn(e,fn,lbl,cls,ic){return`<button type="button" class="btn-sm ${cls} sr2-act" aria-label="${esc(_rsText(lbl)+' · '+_rowWho(e))}" data-on-click="${_on(fn,e.id)}">${ic?_artIcon(ic,13)+' ':''}${lbl}</button>`;}
// The booking's own ⋯ menu, as Bookings builds it (_entryMenu), less what this section leaves out: the waitlist moves
// and the till.
const SR2_MENU_OUT=/^(staffToWaitlist|commToWaitlist|staffFromWaitlist|showCashierModal)\(/;
function _sr2Menu(e){return _rowMenu(e.id,()=>_entryMenu(e,{noPark:true}).filter(x=>!SR2_MENU_OUT.test(String(x.run||''))&&!(S._piiMin&&/^_runEmShow\(/.test(String(x.run||'')))),null,_rowWho(e));} // a first-names-only account: no contact card (sr3m)
function _sr2Acts(e,stage){
  if(!_sr2Ed())return stage==='requests'||stage==='morning'?_sr2StateHtml(e,stage,_stcTm(_sessGet(e.sessionId))):'';
  let a='';
  if(stage==='requests'){
    const q=_sr2Req(e);
    if(q==='p'&&(e.status==='waiting'||e.status==='waitlist'))a=_sr2ActBtn(e,'approveEntry',esc(t('apprApproveBtn')),'btn-green sr2-ok','check')+_sr2ActBtn(e,'rejectEntry',esc(t('sr2NotWeek')),'btn-muted sr2-no sr2-wide');
    // approved: the word is the button that takes it back, as the Approved chip on Bookings
    else if(q==='a'&&['waiting','waitlist','active'].includes(e.status))a=`<button type="button" class="btn-sm btn-muted sr2-act sr2-back sr2-apok" title="${esc(t('sr2Back'))}" aria-label="${esc(t('apprApprovedChip')+' · '+t('sr2Back')+' · '+_rowWho(e))}" data-on-click="${_on('unapproveEntry',e.id)}">${_artIcon('check',12)} ${esc(t('apprApprovedChip'))}</button>`;
    else if(q==='r')a=_sr2StateHtml(e,stage)+_sr2ActBtn(e,e.status==='cancelled'?'_sr2Again':'approveEntry',esc(t(e.status==='cancelled'?'sr2Back':'apprApproveBtn')),'btn-muted sr2-back sr2-wide');
    else a=_sr2StateHtml(e,stage);
  }else if(stage==='list'){
    if(e.status==='cancelled')a=_sr2ActBtn(e,'_sr2GiveOpen',esc(t('sr2Give')),'btn-green sr2-give');
  }else if(stage==='morning'){
    a=e.status==='waiting'?_sr2ActBtn(e,'_sr2CheckIn',esc(t('checkInBtn')),'btn-green sr2-ci'):_sr3mSelf(e)&&_editOk('queue')?_sr3mGiveBtn(e):_sr2StateHtml(e,stage); // Give bike needs the Bookings edit right on the server (staff_sat_selfci_give)
  }
  return a+_sr2Menu(e);
}
function _sr2Again(id){const e=_qGet(id);if(e&&e.status==='cancelled'&&e.approval==='rejected')return _execRestoreCancelled(id);}
// The booking's number, as Bookings shows it (#12), staff-only (2026-12-13, the owner: "add the bookings' numbers in the
// saturday social ride page"); riders still see theirs only after Publish (_satNumOk).
function _sr3kNo(e){return e&&e.queueNum!=null&&e.queueNum!==''?`<bdi dir="ltr" class="sr3k-no num">#${esc(String(e.queueNum))}</bdi>`:'';}
// The phone's floating Walk-in on the Morning (Bookings' spot; the toolbar's button steps aside there, as walkin-head does).
function _sr3kFab(s,stage){return stage==='morning'&&_sr2Ed()&&_sr3kWho()?`<div class="fab-row sr3k-fab-row"><button type="button" class="fab-btn walkin-fab sr3k-fab" aria-haspopup="dialog" title="${esc(t('sr3kWalk'))}" aria-label="${esc(t('sr3kWalk'))}" data-on-click="${_on('_sr3kWalkOpen',s.id)}">${_artIcon('walk',24)}</button></div>`:'';}
function _sr2RowHtml(e,s,stage,tm){
  const st=_sr2S(),mem=_isSatMember(e),open=st.open===e.id,sel=stage==='requests'&&st.sel===e.id,sz=_sr2Size(e),ed=_sr2Ed();
  const h=e.height?`${_sr2Num(e.height)} ${esc(t('cmUnit'))}`:'',grp=_rgOk(e.rideGroup)?esc(_rgShort(e.rideGroup)):'';
  const sub=[esc(_sr2BikeTxt(e))+(sz?' '+esc(sz):''),h,grp].filter(Boolean).join('<span class="sr2-dot" aria-hidden="true">·</span>');
  const cell=(c,lbl,html)=>`<span class="sr2-c ${c}${html?'':' sr2-c-nil'}" data-l="${esc(lbl)}">${html||'<span class="sr2-nil">—</span>'}</span>`;
  const r=_sr2Rec(e),ci=stage==='morning'&&(e.status==='waiting'||_sr3mSelf(e))&&ed,ch=ci?_sr2ChoiceHtml(e,s):null,q=stage==='requests'?_sr2Req(e):'';
  // Morning, a rider still expected: the bike and the group are the check-in's two choices
  const cells=(ch?cell('sr2-c-bike sr2-c-ch',t('bikeTypeLabel'),ch[0]):cell('sr2-c-bike',t('bikeTypeLabel'),esc(_sr2BikeTxt(e))+(sz?` <b class="sr2-sz">${esc(sz)}</b>`:'')))+cell('sr2-c-h',t('heightLabel'),h)+(ch?cell('sr2-c-grp sr2-c-ch',t('colGroup'),ch[1]):cell('sr2-c-grp',t('colGroup'),_rgChip(e)))
    +(stage==='requests'?cell('sr2-c-num sr2-c-rides',t('sr2ColRides'),r?_sr2Num(r.rides):'')+cell('sr2-c-num sr2-c-miss',t('sr2ColMissed'),r&&r.given5?_sr2Num(r.missed5+' / '+r.given5):''):'')
    +(stage==='list'||stage==='after'?cell('sr2-c-st',t('colStatus'),_sr2StateHtml(e,stage,tm)):'');
  // the opened row's second line: the check-in's two choices (Morning), the record in words (Requests), the breakfast pass, call and WhatsApp
  const bfp=ed&&stage==='morning'&&!_sr2In(e)&&_bfpItem(e)?`<button type="button" class="sr2-opt sr2-bfp${e.bfPassAt?' active':''}" aria-pressed="${!!e.bfPassAt}" aria-label="${esc(t('bfPassLbl')+' · '+_rowWho(e))}" title="${esc(t('bfPassLbl'))}" data-on-click="${_on('_bfpToggle',e.id)}">${_artIcon('cup',13)} <span class="sr2-bfp-l">${esc(t('bfPassLbl'))}</span></button>`:'';
  const ph=e.phone||e.groupPhone||'',cc=ph?`<span class="sr2-cc">${_contactCell(ph,e)}</span>`:'';
  // a phone keeps one action on the row: the second answer is in the opened row
  const alt=!ed||stage!=='requests'?'':q==='p'&&(e.status==='waiting'||e.status==='waitlist')?_sr2ActBtn(e,'rejectEntry',esc(t('sr2NotWeek')),'btn-muted sr2-no sr2-ph')
    :q==='r'&&e.status==='cancelled'?_sr2ActBtn(e,'_sr2Again',esc(t('sr2Back')),'btn-muted sr2-back sr2-ph'):'';
  const x=`<div class="sr2-x">${alt}${stage==='requests'?_sr2RecHtml(e):''}${bfp}${_tszRowBtn(e)}${cc}${stage==='morning'||stage==='after'?_sr3mEmBtn(e):''}</div>`;
  return`<div class="sr2-row ${mem?'sr2-mem':'sr2-non'}${open?' open':''}${sel?' sel':''}${_sr2In(e)&&stage==='morning'?' sr2-done':''}${e.status==='cancelled'||e.status==='noshow'?' sr2-off':''}${st.nh&&stage==='morning'?' sr2-nh':''}${q==='p'&&e.status!=='cancelled'?' sr2-pend':''}${ch?' sr2-has-ch':''}${_sr3mSelf(e)?' sr3m-self':''}${_rowPendCls(e.id)}" role="listitem" data-id="${esc(e.id)}" data-on-click="${_on('_sr2RowTap',_EV,e.id)}">
    <span class="sr2-edge" role="img" aria-label="${esc(t(mem?'sr2Member':'sr2NonMember'))}" title="${esc(t(mem?'sr2Member':'sr2NonMember'))}"></span>
    <span class="sr3k-c-no">${_sr3kNo(e)}</span><div class="sr2-who"><div class="sr2-l1">${_sr3kNo(e)}<span class="sr2-nm" title="${esc(e.name||'')}">${esc(e.name||'—')}</span>${_sr2Marks(e,stage,tm)}</div><div class="sr2-l2"><span class="sr2-l2-a">${sub}</span>${_tszChip(e)}${stage==='requests'&&r&&r.last?`<span class="sr2-l2-b">${esc(t('sr2Last').replace('{0}',shortDate(r.last)))}</span>`:''}</div>${_sr3rNoteHtml(e,stage)}</div>
    ${cells}${x}<div class="sr2-acts">${_sr2Acts(e,stage)}</div>${_rowErrHtml(e.id)}</div>`;
}
function _sr2RowRedraw(id){
  const s=_sr2Sess(),e=_qGet(id),el=document.querySelector(`#sr2-list .sr2-row[data-id="${CSS.escape(String(id))}"]`);if(!s||!e||!el)return;
  const a=document.activeElement,k=a&&el.contains(a)?a.getAttribute('data-on-click'):'';
  el.outerHTML=_sr2RowHtml(e,s,_sr2Stage(s),_stcTm(s));
  if(k){const n=document.querySelector(`#sr2-list .sr2-row[data-id="${CSS.escape(String(id))}"]`),b=n&&[...n.querySelectorAll('[data-on-click]')].find(x=>x.getAttribute('data-on-click')===k);if(b)try{b.focus({preventScroll:true});}catch(_){}}
}
// A tap on the row (not on a control in it) opens its second line; on Requests it also selects the request for the panel.
function _sr2RowTap(ev,id){
  const tg=ev&&ev.target;if(tg&&tg.closest&&tg.closest('button,a,select,input,label,.pii-m,.rq-err'))return;
  const st=_sr2S(),was=st.open,s=_sr2Sess();
  st.open=was===id?'':id;
  if(s&&_sr2Stage(s)==='requests'){const ws=st.sel;st.sel=id;if(ws&&ws!==id&&ws!==was)_sr2RowRedraw(ws);_sr2DecPaint();}
  if(was&&was!==id)_sr2RowRedraw(was);
  _sr2RowRedraw(id);
}
const SR2_HBC={height:' sr2-hb-h'}; // the column a narrower table leaves out
const SR2_COLS={requests:[['no','sr3kNoH'],['name','colRider'],['bike','bikeTypeLabel'],['height','heightLabel'],['group','colGroup'],['rides','sr2ColRides'],['missed','sr2ColMissed']],
  list:[['no','sr3kNoH'],['name','colRider'],['bike','bikeTypeLabel'],['height','heightLabel'],['group','colGroup'],['coming','colStatus']],
  morning:[['no','sr3kNoH'],['name','colRider'],['bike','bikeTypeLabel'],['height','heightLabel'],['group','colGroup']],
  after:[['no','sr3kNoH'],['name','colRider'],['bike','bikeTypeLabel'],['height','heightLabel'],['group','colGroup'],['state','colStatus']]};
function _sr2HeadHtml(stage){
  const st=_sr2S();
  return`<div class="sr2-head" role="group" aria-label="${esc(t('qSortBy'))}"><span class="sr2-edge sr2-edge-h"></span>${SR2_COLS[stage].map(([k,l])=>`<button type="button" class="sr2-hb${SR2_HBC[k]||''}${st.sk===k?' on':''}" aria-pressed="${st.sk===k}" data-on-click="${_on('_sr2Sort',k)}">${esc(t(l))}${st.sk===k?`<span class="sr2-arr" aria-hidden="true">${st.sd>0?'↑':'↓'}</span>`:''}</button>`).join('')}<span class="sr2-hx"></span></div>`;
}
function _sr2Sort(k){const st=_sr2S();if(st.sk===k){if(st.sd>0)st.sd=-1;else{st.sk='';st.sd=1;}}else{st.sk=k;st.sd=1;}_sr2Paint();}
function _sr2ListHtml(s,stage,L){
  const tm=_stcTm(s),cap=_capN('sr2',120);
  if(!L.length)return _emptyState(esc(t(_sr2S().q||_fOn((S._fSpec&&S._fSpec.sr2&&S._fSpec.sr2.l)||[])?'sr2NoMatch':'sr2Empty')),{icon:'people'});
  return _sr2HeadHtml(stage)+`<div class="sr2-rows" role="list" aria-label="${esc(t(SR2_STAGE_KEY[stage]))}">${L.slice(0,cap).map(e=>_sr2RowHtml(e,s,stage,tm)).join('')}</div>`+(L.length>cap?`<button type="button" class="btn-sm btn-muted sr2-more" data-on-click="${_on('_sr2More')}">${esc(t('sr2More').replace('{0}',String(L.length-cap)))}</button>`:'');
}
function _sr2More(){_capMore('sr2',120);_sr2Paint();}
// ── The side panel (beside the list from 641px, under it on a phone) ──
function _sr2SideHtml(s,stage,rows,figs){
  const ed=_sr2Ed(),st=_sr2S(),card=(c,title,body,extra)=>`<section class="sr2-card ${c}"${title?` aria-label="${esc(title)}"`:''}>${title?`<h2 class="sr2-h">${esc(title)}${extra||''}</h2>`:''}${body}</section>`;
  let h=card('sr2-card-figs sr2-tb','',_sr2FigsHtml(figs,'sr2-tiles',s,stage))+_tszCardHtml(s,card);
  if(stage==='requests'){
    h+=card('sr2-card-meter sr2-tb','',_sr2MeterHtml(s,rows,''));
    h+=`<section class="sr2-card sr2-card-dec sr2-tb" id="sr2-dec" aria-label="${esc(t('sr2Decide'))}">${_sr2DecHtml(s)}</section>`+_sr3pCardHtml(s,stage,rows,card);
  }else if(stage==='list'){
    h+=_sr2LateHtml(s,rows,card)+_sr3pCardHtml(s,stage,rows,card)+_sr3pAsideHtml(s,card)+_sr2PrepHtml(s,rows,card)+_sr2BriefHtml(s,rows,card);
  }else if(stage==='morning'){
    const lane=_sr2Lane(),exp=rows.filter(e=>_sr2Appr(e)&&e.status==='waiting'&&!e.checkedInAt);
    h+=card('sr2-card-ctl sr2-tb','',`<div class="sr2-ctl">${_sr2LaneHtml(lane)}<button type="button" class="btn-sm ${st.nh?'btn-green':'btn-muted'} sr2-nh-b" aria-pressed="${!!st.nh}" data-on-click="${_on('_sr2Nh')}">${esc(t('sr2NotHere'))} ${_sr2Num(exp.length)}</button></div>`);
    h+=_sr3mArrHtml(s,rows,card);
    if(ed&&_sr2StartedNow(s)&&exp.length)h+=card('sr2-card-ns','',`<button type="button" class="btn-sm btn-muted sr2-ns-all" aria-haspopup="dialog" data-on-click="${_on('_sr2NoShowAll')}">${esc(t('sr2NoShowAll'))} <span class="rq-nw">(${_sr2Num(exp.length)})</span></button>`);
  }else{
    h+=_sr2FinishHtml(s,rows,card)+_sr3aIncHtml(s,rows,card)+_sr2RatingsHtml(s,rows,card)+_sr3aAfterHtml(s,rows,card);
    const rp=_sr2RepBtns(s,(fn,arg,ic,lbl,cls)=>`<button type="button" class="btn-sm btn-muted ${cls||''}" data-on-click="${arg==null?_on(fn):_on(fn,arg)}">${ic?_artIcon(ic,13)+' ':''}${lbl}</button>`);
    if(rp)h+=card('sr2-card-rep',t('sr2Reports'),`<div class="sr2-reps">${rp}</div>`);
  }
  return h+`<div class="sr2-codes">${_satcPanelHtml(s.id)}</div>`;
}
// ── The T-shirt size (20261218160000): on a ride that asks it (ask_shirt) the panel counts the sizes, lists by first name
// the riders with none, and staff set or change a rider's size (staff_set_shirt) from that list or the opened row.
function _tszRiders(s){
  const by=_tszSOf(s.id),seen=new Set(),L=[];if(!by)return null;
  _sr2Rows(s.id).forEach(e=>{const c=String(e.customerId||'');if(!c||seen.has(c)||['cancelled','removed'].includes(e.status)||!by.has(c))return;seen.add(c);L.push({e,v:by.get(c)});});
  return L;
}
function _tszCardHtml(s,card){
  if(!_tszAsk(s))return'';
  const L=_tszRiders(s);if(!L)return card('sr2-card-tsz',t('tszSizes'),`<div class="sr2-sub" role="status">${esc(t('loadingLabel'))}…</div>`);
  const n=v=>L.filter(x=>x.v===v).length,nil=L.filter(x=>!x.v),open=!!_sr2S().tszNil;
  const fn=e=>String(e.name||'').trim().split(/\s+/)[0]||('#'+(e.queueNum||''));
  const got=L.filter(x=>_tszGotE(x.e)).length;
  return card('sr2-card-tsz',t('tszSizes'),`<div class="tsz-counts" role="list">${TSZ.map(v=>`<span class="tsz-n" role="listitem"><b><bdi dir="ltr">${v}</bdi></b> ${_sr2Num(n(v))}</span>`).join('')}</div>
    <div class="tsz-got-n">${_artIcon('check',12)} ${esc(t('tszGotN')).replace('{0}',_sr2Num(got)).replace('{1}',_sr2Num(L.length))}</div>
    <button type="button" class="btn-sm ${nil.length?'btn-muted tsz-nilb':'btn-muted'}" aria-expanded="${open}"${nil.length?'':' disabled'} data-on-click="${_on('_tszNilTog')}">${esc(t('tszNoSize').replace('{0}',String(nil.length)))}</button>
    ${open&&nil.length?`<ul class="tsz-nil-list">${nil.map(x=>`<li><span>${_sr3kNo(x.e)} <bdi>${esc(fn(x.e))}</bdi></span>${_tszGotOk()?`<button type="button" class="btn-sm btn-secondary" aria-haspopup="dialog" aria-label="${esc(t('tszSet')+' · '+fn(x.e))}" data-on-click="${_on('_tszSetOpen',x.e.id)}">${esc(t('tszSet'))}</button>`:''}</li>`).join('')}</ul>`:''}`);
}
function _tszNilTog(){const st=_sr2S();st.tszNil=!st.tszNil;_sr2Paint();}
function _tszRowBtn(e){
  const v=_tszOfE(e);if(v===undefined||!_sr2Ed())return'';
  const g=_tszGotE(e),gb=['cancelled','removed'].includes(e.status)?'':`<button type="button" class="sr2-opt tsz-gotb${g?' active':''}" aria-pressed="${g}" aria-label="${esc(t('tszGotL')+' · '+_rowWho(e))}" title="${esc(t('tszGotL'))}" data-on-click="${_on('_tszGotTog',_EV,e.id)}">${_artIcon('check',13)} <span class="tsz-gotb-l">${esc(t('tszGotL'))}</span></button>`;
  return gb+_tszRowBtn0(e,v);
}
function _tszRowBtn0(e,v){
  return`<button type="button" class="sr2-opt tsz-rowb${v?'':' tsz-nil'}" aria-haspopup="dialog" aria-label="${esc(t('tszTitle')+' · '+_rowWho(e))}" data-on-click="${_on('_tszSetOpen',e.id)}">${esc(t('tszChip')).replace('{0}',`<bdi dir="ltr">${esc(v||'?')}</bdi>`)}</button>`;
}
function _sr2LaneHtml(lane){
  return`<span class="sr2-seg sr2-lane" role="group" aria-label="${esc(t('sr2Lane'))}">${[['','filterAll'],['yes','sr2LaneMem'],['no','sr2LaneNon']].map(([v,l])=>`<button type="button" class="sr2-opt${lane===v?' active':''}" aria-pressed="${lane===v}" data-on-click="${_on('_sr2LaneSet',v)}">${esc(t(l))}</button>`).join('')}</span>`;
}
// Requests, the panel's decision card: the selected request's record and the three answers.
function _sr2DecHtml(s){
  const st=_sr2S(),e=st.sel?_qGet(st.sel):null,ed=_sr2Ed(),kb=!_kbOff()?`<div class="sr2-legend">${esc(t('sr2Legend'))}</div>`:'';
  if(!e||e.sessionId!==s.id)return`<h2 class="sr2-h">${esc(t('sr2Decide'))}</h2><div class="sr2-dim">${esc(t('sr2DecNone'))}</div>${kb}`;
  const q=_sr2Req(e),pend=q==='p'&&(e.status==='waiting'||e.status==='waitlist');
  return`<h2 class="sr2-h">${esc(t('sr2Decide'))}</h2><div class="sr2-dec-who">${_sr3kNo(e)}<b>${esc(e.name||'—')}</b> ${_sr2StateHtml(e,'requests')}</div>
    <div class="sr2-dec-rec">${_sr2First(e)?`<span class="sr2-mk sr2-mk-first">${esc(t('n6cFirstChip'))}</span>`:''}${_sr2RecHtml(e)}</div>
    ${ed?`<div class="sr2-dec-acts">${pend?_sr2ActBtn(e,'approveEntry',esc(t('apprApproveBtn')),'btn-green sr2-ok','check')+_sr2ActBtn(e,'rejectEntry',esc(t('sr2NotWeek')),'btn-muted sr2-no')+`<button type="button" class="btn-sm btn-muted sr2-leave" data-on-click="${_on('_sr2Move',1)}">${esc(t('sr2Leave'))}</button>`
      :q==='a'&&['waiting','waitlist','active'].includes(e.status)?_sr2ActBtn(e,'unapproveEntry',esc(t('sr2Back')),'btn-muted sr2-back'):q==='r'&&e.status==='cancelled'?_sr2ActBtn(e,'_sr2Again',esc(t('sr2Back')),'btn-muted sr2-back'):''}</div>`:''}${kb}`;
}
function _sr2DecPaint(){const s=_sr2Sess(),h=document.getElementById('sr2-dec');if(s&&h)h.innerHTML=_sr2DecHtml(s);}
function _sr2Move(d){
  const st=_sr2S(),ids=[...document.querySelectorAll('#sr2-list .sr2-row')].map(r=>r.dataset.id);if(!ids.length)return;
  const i=ids.indexOf(st.sel),n=i<0?(d>0?0:ids.length-1):Math.max(0,Math.min(ids.length-1,i+d)),was=st.sel;
  st.sel=ids[n];if(was&&was!==st.sel)_sr2RowRedraw(was);_sr2RowRedraw(st.sel);_sr2DecPaint();
  const el=document.querySelector(`#sr2-list .sr2-row[data-id="${CSS.escape(String(st.sel))}"]`);if(el&&el.scrollIntoView)try{el.scrollIntoView({block:'nearest'});}catch(_){}
}
// A computer's keys on Requests: A approve, N not this week, J / K or the arrows move the selection. Off with the
// device's keyboard shortcuts, in a field, and under any dialog.
function _sr2Key(ev){
  if(S.view!=='staff'||S.staffTab!=='satride'||_kbOff()||ev.defaultPrevented||ev.metaKey||ev.ctrlKey||ev.altKey)return;
  const s=_sr2Sess();if(!s||_sr2Stage(s)!=='requests')return;
  const a=ev.target;if(a&&((a.tagName&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))||a.isContentEditable))return;
  if(document.querySelector('.modal-backdrop'))return;
  const c=ev.code||'',st=_sr2S();
  if(c==='KeyJ'||(c==='ArrowDown'&&st.sel)){ev.preventDefault();ev.stopPropagation();_sr2Move(1);return;}
  if(c==='KeyK'||(c==='ArrowUp'&&st.sel)){ev.preventDefault();ev.stopPropagation();_sr2Move(-1);return;}
  if(c==='KeyA'||c==='KeyN'){
    ev.preventDefault();ev.stopPropagation(); // never the desk's A or N from this page
    if(!_sr2Ed())return;
    if(!st.sel){_sr2Move(1);return;}
    const e=_qGet(st.sel);if(!e||_sr2Req(e)!=='p'||!['waiting','waitlist'].includes(e.status))return;
    const ids=[...document.querySelectorAll('#sr2-list .sr2-row')].map(r=>r.dataset.id),i=ids.indexOf(st.sel),nx=ids[i+1]||ids[i-1]||'';
    Promise.resolve(c==='KeyA'?approveEntry(e.id):rejectEntry(e.id)).then(()=>{const x=nx&&_qGet(nx);if(x&&_sr2Req(x)==='p'){st.sel=nx;_sr2Paint();}},()=>{});
  }
}
// ── List: late cancellations, the bike prep sheet, the briefing's names ──
function _sr2LateRows(s,rows){
  const tm=_stcTm(s),from=tm&&Number.isFinite(tm.go)?tm.go-2592e5:Date.parse(_sr2Day(s)+'T00:00:00+03:00')-2592e5; // no publish time is stored: the 72 hours before the ride
  return rows.filter(e=>e.status==='cancelled'&&e.approval==='approved'&&e.cancelledAt&&Date.parse(e.cancelledAt)>=from).sort((a,b)=>String(b.cancelledAt).localeCompare(String(a.cancelledAt)));
}
function _sr2LateHtml(s,rows,card){
  const L=_sr2LateRows(s,rows),ed=_sr2Ed();
  return card('sr2-card-late',t('sr2Late'),L.length?`<ul class="sr2-ul">${L.map(e=>`<li class="sr2-li"><span class="sr2-li-m"><b>${_sr3kNo(e)} ${esc(e.name||'—')}</b><span class="sr2-dim">${esc(fmtStamp(e.cancelledAt))}</span></span>${ed?_sr2ActBtn(e,'_sr2GiveOpen',esc(t('sr2Give')),'btn-green sr2-give'):''}</li>`).join('')}</ul>`:`<div class="sr2-dim">${esc(t('sr2LateNone'))}</div>`,L.length?` ${_sr2Num(L.length)}`:'');
}
// The bike prep sheet's numbers: own bike vs ours, our-bike riders by fitted size (the height chart's own helper) and by group.
function _sr2PrepData(rows){
  const ap=rows.filter(e=>_sr2Appr(e)&&e.status!=='noshow'),ours=ap.filter(e=>!_isOwnBike(e)),sz={},order=['XS','S','M','L','XL','Kids',''];
  ours.forEach(e=>{const z=e.height?_fitOf(e,e.typePreference&&e.typePreference!=='Any'?e.typePreference:'Road'):'';sz[z]=(sz[z]||0)+1;});
  const g=l=>({beg:l.filter(e=>e.rideGroup==='beg').length,int:l.filter(e=>e.rideGroup==='int').length,none:l.filter(e=>!_rgOk(e.rideGroup)).length});
  return{n:ap.length,own:ap.length-ours.length,ours:ours.length,sizes:order.filter(z=>sz[z]).map(z=>[z,sz[z]]),grp:g(ap),grpOurs:g(ours)};
}
function _sr2PrepTable(d){
  const r=(l,v,c)=>`<tr${c?` class="${c}"`:''}><th scope="row">${l}</th><td>${_sr2Num(v)}</td></tr>`;
  return`<table class="sr2-prep"><tbody>${r(esc(t('sr2Own')),d.own)}${r(esc(t('sr2Ours')),d.ours,'sr2-prep-b')}${d.sizes.map(([z,n])=>r(`<span class="sr2-prep-in">${esc(t('sr2PrepSize'))} ${esc(z==='Kids'?typeLabel('Kids'):z||t('sr2PrepNoH'))}</span>`,n)).join('')}
    ${r(esc(_rgName('beg')),d.grp.beg,'sr2-prep-b')}${r(esc(_rgName('int')),d.grp.int)}${d.grp.none?r(esc(t('sr2PrepNoG')),d.grp.none):''}</tbody></table>`;
}
function _sr2PrepHtml(s,rows,card){
  return card('sr2-card-prep',t('sr2Prep'),_sr2PrepTable(_sr2PrepData(rows)),`<button type="button" class="btn-sm btn-muted sr2-prep-print" data-on-click="${_on('_sr2PrepPrint')}">${_artIcon('print',13)} ${esc(t('repPrintNow'))}</button>`);
}
function _sr2PrepPrint(){
  const s=_sr2Sess();if(!s)return;
  const html=_reportShell({rid:'satprep',kind:t('sr2Prep'),title:esc(_evName(s)),subtitle:`${dayLabel(s.day)} &middot; ${shortDate(_sr2Day(s))}`,refNo:'MM-PRP-'+_sr2Day(s).slice(2).replace(/-/g,''),body:_sr3wRouteLine(s)+_sr2PrepTable(_sr2PrepData(_sr2Rows(s.id)))+_sr3pPrint(s)});
  logAction(_lgw(()=>t('logPrintedReport')));_openReport(html,900,700);
}
// The briefing's names: riders on their first Saturday, and riders reaching a badge step on this ride (the ride marks,
// staff_sat_marks; an account tagged "No call-out at the briefing" is never named).
function _sr2BriefHtml(s,rows,card){
  const ap=rows.filter(e=>_sr2Appr(e)&&e.status!=='noshow'),c=S._srm&&S._srm.sid===s.id?S._srm:null;
  const need=c&&c.by?[...new Set(ap.filter(e=>e.customerId&&!c.by.has(String(e.customerId))).map(e=>String(e.customerId)))].sort().join(','):'';
  _srmLoad(s.id,need);
  const seen=new Set(),first=[],mile=[];
  ap.forEach(e=>{
    if(!e.customerId||seen.has(e.customerId)||_srmNoCall(e.customerId))return;
    const m=_srmOf(e);
    if(m&&m.mile){seen.add(e.customerId);mile.push({e,n:m.nth});}
    else if(m?m.nth===1:_sr2First(e)){seen.add(e.customerId);first.push(e);}
  });
  mile.sort((a,b)=>b.n-a.n||String(a.e.name||'').localeCompare(String(b.e.name||'')));first.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
  const body=first.length||mile.length?`<ul class="sr2-ul">${mile.map(x=>`<li class="sr2-li"><b>${esc(x.e.name||'—')}</b><span class="sr2-mk sr2-mk-mile">${_artIcon('medal',11)} ${esc(t('srmMile').replace('{0}',String(x.n)))}</span></li>`).join('')}${first.map(e=>`<li class="sr2-li"><b>${esc(e.name||'—')}</b><span class="sr2-mk sr2-mk-first">${esc(t('n6cFirstChip'))}</span></li>`).join('')}</ul>`:`<div class="sr2-dim">${esc(t('sr2BriefNone'))}</div>`;
  return card('sr2-card-brief',t('sr2Brief'),_sr3wRouteLine(s)+body,first.length+mile.length?` ${_sr2Num(first.length+mile.length)}`:'');
}
// "Message the silent ones": the desk's prepared WhatsApp run (the reminders sheet), for the riders with no answer.
function _sr2Silent(){
  const s=_sr2Sess();if(!s)return;const tm=_stcTm(s);
  openRemindSheet(s.id,'',_sr2Rows(s.id).filter(e=>_sr2Appr(e)&&e.status==='waiting'&&!e.checkedInAt&&!_sr2Coming(e,tm)).map(e=>e.id));
}
// "Give the place": a short centred list of the requests still waiting and the Not this week ones, with their record;
// the one picked is approved (a Not this week request is put back first, as its own Back to waiting does).
function _sr2GiveOpen(id){const st=_sr2S();st.gv={from:id||''};_sr2GivePaint();}
function _sr2GiveClose(){_sr2S().gv=null;closeConfirm();}
function _sr2GiveList(s){
  return _sr2Rows(s.id).filter(e=>(_sr2Req(e)==='p'&&(e.status==='waiting'||e.status==='waitlist'))||(_sr2Req(e)==='r'&&e.status==='cancelled'))
    .sort((a,b)=>(_sr2Req(a)==='p'?0:1)-(_sr2Req(b)==='p'?0:1)||_sr2Rate(b)-_sr2Rate(a)||String(a.registeredAt||'').localeCompare(String(b.registeredAt||'')));
}
function _sr2GivePaint(){
  const st=_sr2S(),s=_sr2Sess(),m=document.getElementById('confirm-modal');if(!st.gv||!s||!m)return;
  const L=_sr2GiveList(s);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly',_EV,_EL,'_sr2GiveClose')}"><div class="modal-box sr2-pop" role="dialog" aria-modal="true" aria-labelledby="sr2-gv-t">
    <div class="modal-title" id="sr2-gv-t">${esc(t('sr2GiveTitle'))}</div>
    <div class="sr2-pop-list" role="list">${L.map(e=>`<button type="button" role="listitem" class="sr2-pop-row ${_isSatMember(e)?'sr2-mem':'sr2-non'}"${st.gv.busy?' disabled':''} data-on-click="${_on('_sr2GiveTo',e.id)}"><span class="sr2-edge" role="img" aria-label="${esc(t(_isSatMember(e)?'sr2Member':'sr2NonMember'))}"></span><span class="sr2-pop-m">${_sr3kNo(e)}<b>${esc(e.name||'—')}</b>${_sr2First(e)?`<span class="sr2-mk sr2-mk-first">${esc(t('n6cFirstChip'))}</span>`:''}${_sr2Req(e)==='r'?`<span class="sr2-mk sr2-mk-x">${esc(t('sr2NotWeek'))}</span>`:''}<span class="sr2-pop-s">${esc(_sr2BikeTxt(e))}</span>${_sr2RecHtml(e)}</span></button>`).join('')||`<div class="sr2-dim">${esc(t('sr2GiveNone'))}</div>`}</div>
    <div class="modal-footer"><button type="button" class="btn-secondary" data-on-click="${_on('_sr2GiveClose')}">${esc(t('closeBtn'))}</button></div></div></div>`;
}
async function _sr2GiveTo(id){
  const st=_sr2S();if(!st.gv||st.gv.busy)return;st.gv.busy=true;
  try{
    let e=_qGet(id);
    if(e&&e.status==='cancelled'&&e.approval==='rejected'){await _execRestoreCancelled(id);e=_qGet(id);}
    if(e&&['waiting','waitlist'].includes(e.status)&&e.approval!=='approved')await approveEntry(id);
  }finally{_sr2GiveClose();_sr2Paint();}
}
// ── Morning: the one-tap check-in, the walk-up, the no-shows ──
// Check in from the row: the check-in drawer's own Confirm (confirmCheckinModal -> staff_checkin, with its outbox, its
// logs and its Undo), run with the row's two choices and the drawer kept out of sight. A rider the drawer has to ask
// about (not approved, no waiver on record, no group picked) gets the drawer.
async function _sr2CheckIn(id){
  const e=_qGet(id),st=_sr2S();if(!e||!_sr2Ed())return;
  if(st.ciBusy)return;
  const s=_sessGet(e.sessionId),c=_sr2Choice(e);
  if(e.status!=='waiting'||_dkYUnappr(e)||_dkYNoWv(e)||!_rgOk(c.rg)||S._ciId){showCheckinModal(id);return;}
  st.ciBusy=id;document.body.classList.add('sr2-quiet');
  try{
    showCheckinModal(id);
    if(S._ciId!==id)return;
    S._ciType=c.ty&&bikeTypeOpts(_ownOffered(s),_noCarbonSessIds.has(e.sessionId)).includes(c.ty)?c.ty:(resolvedType(e)||'Any');S._ciRg=c.rg;
    if(_ciConfirmBlocked())return;
    await confirmCheckinModal();
    delete st.ch[id];
  }finally{
    st.ciBusy='';document.body.classList.remove('sr2-quiet');
    if(S._ciId===id)renderCheckinModal(); // refused, or the drawer has something to say: it shows
    _sr2Paint();
  }
}
function _sr2NoShowAll(){
  const s=_sr2Sess();if(!s||!_sr2Ed())return;
  const ids=_sr2Rows(s.id).filter(e=>_sr2Appr(e)&&e.status==='waiting'&&!e.checkedInAt).map(e=>e.id);if(!ids.length)return;
  confirmDialog({title:t('sr2NoShowAll'),body:esc(_tnk('sr2NoShowAsk',ids.length).replace('{0}',String(ids.length))),confirmLabel:esc(t('statusNoshow')),confirmClass:'btn-red',onConfirm:()=>_noShowMany(ids)});
}
// ── The Saturday ride's walk-in (2026-12-13, sr3k; the owner: "return the walk in button in the saturday social ride bookings
// page and tailor it to the saturday social ride add it in both saturday social ride page and bookings page") ──
// One dialog from both places (Bookings' Walk-in on a Saturday ride: _sr3kWalk; the section's Morning: Walk-in): an account
// found by name or phone, or a new person (a full name and a mobile, the general walk-in's own insert, _wiInsertRiders),
// "Do you own a bike?" as the registration asks it (Yes = Own; No = Any or the type picked here, with the height for the
// size), the group and "Check in now". The place is approved on the published list (the Add rider dialog's own insert,
// _commBook, with the type and height said here) so it has its booking number; the check-in is the row's (_sr2CheckIn).
// No price, payment, add-ons, party, km or waitlist. Someone already on the ride is said so, with their booking a tap away.
function _sr3kW(){return S._sr3k||null;}
// q: what a search in Bookings found nobody for (the owner's pick 6, 30 December 2026): the account it can only be is picked, a person
// with no account starts as a new one with it filled in.
function _sr3kWalkOpen(sid,q){
  const s=_sessGet(sid);if(!s||_rideKind(s)!=='saturday'||!_sr3kWho()||!(_editOk('queue')||_sr2Ed()))return;
  S._sr3k={sid,mode:'acct',q:'',cid:'',nm:'',ph:'',own:'',ty:'Any',h:'',rg:'',ci:true,busy:false,err:''};
  q=String(q||'').trim();
  if(q.length>1){
    const w=S._sr3k,cs=(S.customers||[]).filter(c=>_dkXAcctHit(c,q)),num=/^[\d\s+().\-]+$/.test(_asciiDigits(q));
    w.q=q;
    if(cs.length===1){w.cid=cs[0].id;w.h=cs[0].height?String(cs[0].height):'';}
    else if(!cs.length&&(num?q.replace(/\D/g,'').length>4:!/[\d@]/.test(q))){w.mode='new';w[num?'ph':'nm']=q;}
  }
  _sr3kPaint(true);
}
function _sr3kClose(){S._sr3k=null;closeConfirm();}
// a live booking of this person on the ride: the picked account's, or (a new person) the account the name and mobile link
// to, or a booking on the ride with the same mobile
function _sr3kLive(e){return !!e&&['waiting','active','waitlist','done'].includes(e.status);}
// soft: a booking with the same mobile under another name too (a family sharing one number): the notice names it, and only
// the same person (the account, or the same mobile and name) stops the add (full review 2026-12-22)
function _sr3kDup(w,soft){
  const L=_sr2Rows(w.sid).filter(_sr3kLive);
  if(w.mode==='acct')return w.cid?L.find(e=>e.customerId===w.cid)||null:null;
  const nk=v=>_nameClean(String(v||'')).replace(/\s+/g,' ').trim().toLowerCase(),nm=nk(w.nm);
  const dg=_asciiDigits(w.ph||'').replace(/\D/g,'').slice(-9),c=(w.nm.trim()||dg.length>=8)?_linkCustomer(_nameClean(w.nm),_asciiDigits(w.ph||'').trim(),null):null;
  // the account a mobile links to is the family's too (_linkCustomer: one account on the number takes any name): the name decides
  const hit=e=>(c&&e.customerId===c.id)||(dg.length>=8&&String(e.phone||'').replace(/\D/g,'').slice(-9)===dg);
  return L.find(e=>hit(e)&&(!nm||nk(e.name)===nm))||(soft&&L.find(hit))||null;
}
function _sr3kRows(){
  const w=_sr3kW(),s=w&&_sessGet(w.sid);if(!w||!s)return'';
  const q=String(w.q||'').trim();if(q.length<2)return`<div class="sr2-dim">${esc(t('sr2WalkPick'))}</div>`;
  const on=new Map(_sr2Rows(s.id).filter(_sr3kLive).map(e=>[e.customerId,e]));
  return(S.customers||[]).filter(c=>_dkXAcctHit(c,q)).slice(0,12).map(c=>{
    const mem=_ctRowsFor(c.id).some(ct=>ct.tag_id==='tag_saturday'&&_tagActive(ct)),bk=on.get(c.id);
    return`<button type="button" role="option" aria-selected="${w.cid===c.id}" class="sr2-pop-row ${mem?'sr2-mem':'sr2-non'}${w.cid===c.id?' on':''}"${_sgNo(s,c)?' disabled':''} data-on-click="${_on('_sr3kPick',c.id)}"><span class="sr2-edge" role="img" aria-label="${esc(t(mem?'sr2Member':'sr2NonMember'))}"></span><span class="sr2-pop-m"><b dir="auto">${esc(c.name||'—')}</b>${bk?`<span class="sr2-mk sr2-mk-n">${_sr3kNo(bk)} ${esc(t('sr2WalkOn'))}</span>`:''}${c.phone?`<span class="sr2-pop-s"><bdi dir="ltr">${_piiTxt('phone',fmtPhone(c.phone),c.id,'')}</bdi></span>`:''}</span></button>`;
  }).join('')||`<div class="sr2-dim">${esc(t('commAddNoMatch'))}</div>`;
}
function _sr3kOk(w){return !w.busy&&!_sr3kDup(w)&&(w.mode==='acct'?!!w.cid:!!(w.nm.trim()&&w.ph.trim()))&&(w.own==='yes'||w.own==='no')&&_rgOk(w.rg);}
function _sr3kDupHtml(w){
  const e=_sr3kDup(w,true);if(!e)return'';
  return`<div class="sr3k-dup" role="status"><span>${esc(t('sr3kBooked').replace('{0}',e.name||'')).replace('{1}',_sr3kNo(e)||'')}</span><button type="button" class="btn-sm btn-muted sr3k-open" data-on-click="${_on('_sr3kOpenRow',e.id)}">${esc(t('sr3kOpen'))}</button></div>`;
}
function _sr3kPaint(first){
  const w=_sr3kW(),s=w&&_sessGet(w.sid),m=document.getElementById('confirm-modal');if(!w||!s||!m)return;
  const btn=(k,v,lbl)=>`<button type="button" class="sr2-opt${w[k]===v?' active':''}" aria-pressed="${w[k]===v}" data-on-click="${_on('_sr3kSet',k,v)}">${esc(lbl)}</button>`;
  const tys=['Any'].concat(_sr2Types(s).filter(ty=>ty!=='Own')),own=_ownOffered(s);
  const who=w.mode==='acct'
    ?`<div class="form-group"><label for="sr2-wk-q">${esc(t('sr2WalkSearch'))}</label><input id="sr2-wk-q" type="search" autocomplete="off" value="${esc(w.q)}" data-on-input="${_on('_sr3kQ',_P('value'))}"></div>
    <div class="sr2-pop-list" id="sr3k-rows" role="listbox" aria-label="${esc(t('sr2WalkPick'))}">${_sr3kRows()}</div>`
    :`<div class="form-group"><label for="sr3k-nm">${esc(t('sr3kName'))} *</label><input id="sr3k-nm" type="text" maxlength="60" autocomplete="off" value="${esc(w.nm)}" data-on-input="${_on('_sr3kIn','nm',_P('value'))}"></div>
    <div class="sr3k-two"><div class="form-group"><label for="sr3k-ph">${esc(t('sr3kMobile'))} *</label><input id="sr3k-ph" type="tel" inputmode="tel" autocomplete="off" placeholder="05…" value="${esc(w.ph)}" data-on-input="${_on('_sr3kIn','ph',_P('value'))}"></div></div>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly',_EV,_EL,'_sr3kClose')}"><div class="modal-box sr2-pop sr3k-pop" role="dialog" aria-modal="true" aria-labelledby="sr3k-t">
    <div class="modal-title" id="sr3k-t">${esc(t('sr3kWalk'))}<span class="sr3k-ride">${esc(shortDate(_sr2Day(s)))}</span></div>
    <div class="sr3k-body">
    <span class="sr2-seg sr3k-mode" role="group" aria-label="${esc(t('sr3kWalk'))}">${btn('mode','acct',t('sr3kFind'))}${btn('mode','new',t('sr3kNew'))}</span>
    ${who}
    <div id="sr3k-dup">${_sr3kDupHtml(w)}</div>
    ${own?`<div class="sr2-pop-f"><span class="sr2-pop-l" id="sr3k-own">${esc(t('ownQ'))}</span><span class="sr2-seg" role="group" aria-labelledby="sr3k-own">${btn('own','yes',t('ownYes'))}${btn('own','no',t('ownNo'))}</span></div>`:''}
    ${w.own==='no'||!own?`<div class="sr2-pop-f"><span class="sr2-pop-l" id="sr3k-ty">${esc(t('bikeTypeLabel'))}</span><span class="sr2-seg" role="group" aria-labelledby="sr3k-ty">${tys.map(ty=>btn('ty',ty,typeLabel(ty))).join('')}</span></div>
    <div class="form-group sr3k-h"><label for="sr3k-h">${esc(t('heightLabel'))} (${esc(t('cmUnit'))})</label><input id="sr3k-h" type="text" data-num inputmode="numeric" min="80" max="230" value="${esc(w.h)}" data-on-input="${_on('_sr3kIn','h',_P('value'))}"></div>`:''}
    <div class="sr2-pop-f"><span class="sr2-pop-l" id="sr3k-rg">${esc(t('colGroup'))}</span><span class="sr2-seg" role="group" aria-labelledby="sr3k-rg">${RIDE_GROUPS.map(g=>btn('rg',g,_rgName(g))).join('')}</span></div>
    <label class="sr3k-ci"><input type="checkbox" id="sr3k-ci"${w.ci?' checked':''} data-on-change="${_on('_sr3kCi',_P('checked'))}"> ${esc(t('sr3kCiNow'))}</label>
    </div>
    <div id="sr3k-err" role="alert" class="sr2-pop-err">${esc(w.err||'')}</div>
    <div class="modal-footer"><button type="button" class="btn-secondary" data-on-click="${_on('_sr3kClose')}">${esc(t('closeBtn'))}</button><button type="button" id="sr3k-go" class="btn-primary"${_sr3kOk(w)?'':' disabled'}${w.busy?' aria-busy="true"':''} data-on-click="${_on('_sr3kGo')}">${esc(t(w.busy?'ciSending':w.ci?'sr2WalkGo':'sr3kAdd'))}</button></div></div></div>`;
  if(first)setTimeout(()=>{const i=document.getElementById(w.mode==='acct'?'sr2-wk-q':'sr3k-nm');if(i)try{i.focus();}catch(_){}},60);
}
// a typed field keeps its node: only the notice and the button follow it
function _sr3kSoft(){
  const w=_sr3kW();if(!w)return;
  const d=document.getElementById('sr3k-dup'),g=document.getElementById('sr3k-go');
  if(d)d.innerHTML=_sr3kDupHtml(w);if(g)g.disabled=!_sr3kOk(w);
}
function _sr3kQ(v){const w=_sr3kW();if(!w)return;w.q=v;_debRender('sr3k',()=>{const h=document.getElementById('sr3k-rows');if(h&&_sr3kW())h.innerHTML=_sr3kRows();});}
function _sr3kIn(k,v){const w=_sr3kW();if(!w||w.busy)return;w[k]=String(v==null?'':v);w.err='';const er=document.getElementById('sr3k-err');if(er)er.textContent='';_sr3kSoft();}
function _sr3kCi(v){const w=_sr3kW();if(!w||w.busy)return;w.ci=!!v;const g=document.getElementById('sr3k-go');if(g)g.textContent=t(w.ci?'sr2WalkGo':'sr3kAdd');}
function _sr3kPick(id){
  const w=_sr3kW();if(!w||w.busy)return;w.cid=w.cid===id?'':id;w.err='';
  const c=w.cid&&_custById(w.cid);w.h=c&&c.height?String(c.height):''; // the account's height, for the size
  _sr3kPaint();
}
function _sr3kSet(k,v){const w=_sr3kW();if(!w||w.busy)return;if(k==='mode'&&w.mode!==v){w.cid='';w.h='';}w[k]=v;w.err='';_sr3kPaint(k==='mode');} // the height was the picked account's: a new person starts without it (full review 2026-12-22)
// "Open their booking": the row in the section (its number in the search, the filters that would hide it off: the Requests
// ones kept on the device and a ride lead's My group too, full review 2026-12-22), else on Bookings.
function _sr3kOpenRow(id){
  const e=_qGet(id);_sr3kClose();if(!e)return;
  if(S.staffTab!=='satride'){_gsGo('booking',id);return;}
  const st=_sr2S(),s=_sessGet(e.sessionId);if(!s)return;
  if(st.sid!==s.id){st.sid=s.id;S._sr2Sub='';st.ch={};}
  Object.assign(st,{q:e.queueNum!=null?String(e.queueNum):String(e.name||''),open:e.id,mem:'',bike:'',grp:'',first:false,code:false,sr3rTy:'',sr3rSz:'',sr3rLast:false,sr3rMiss:false,cm:'all',nh:false});
  const inL=()=>_sr2List(s,_sr2Stage(s)).some(x=>x.id===e.id),pm=_sr3pS().mine;
  if(!inL()&&_sr3pMineOn(s.id)){const was=pm[s.id];pm[s.id]=false;if(!inL())pm[s.id]=was;} // in the lead's other group: All, on the same stage
  if(!inL())S._sr2Sub='requests';
  _sr2Paint();
  setTimeout(()=>{const r=document.querySelector(`#sr2-list .sr2-row[data-id="${CSS.escape(String(id))}"]`);if(r)try{r.scrollIntoView({block:'center'});}catch(_){}},60);
}
async function _sr3kGo(){
  const w=_sr3kW(),s=w&&_sessGet(w.sid);if(!w||!s||!_sr3kOk(w))return;
  const say=k=>{w.err=t(k);w.busy=false;if(_sr3kW()===w)_sr3kPaint();};
  let name='',phone='';
  if(w.mode==='new'){
    // the general walk-in's own name rule (letters and spaces, no dashes), a first and last name, and a mobile of 8 digits or more
    name=_titleCaseName(_nameClean(w.nm));phone=_asciiDigits(w.ph).trim();
    if(name.split(/\s+/).filter(Boolean).length<2)return say('errEnterName');
    if(phone.replace(/\D/g,'').length<8)return say('errValidPhone');
  }
  const own=w.own==='yes'&&_ownOffered(s),ty=own?'Own':(w.ty||'Any'),h=own&&w.mode==='new'?null:(parseInt(w.h)||null),rg=w.rg; // own bike hides the height box: a new person sends none
  if(h&&(h<80||h>230))return say('sr3kHeightErr');
  w.busy=true;w.err='';_sr3kPaint();
  let id='';
  document.body.classList.add('sr2-quiet');
  try{
    if(w.mode==='acct'){
      const c=_custById(w.cid);if(!c)return say('sr2WalkErr');
      if(_sgRefuse(s,[c])){w.busy=false;_sr3kPaint();return;}
      const r=await _commBook(s,[{...c,type_preference:own?c.type_preference:ty,height:h||c.height||null}],{own,rideGroup:rg});
      if(!r.entries.length){w.busy=false;await loadDataLight();_sr3kPaint();return;} // booked meanwhile: the notice says so
      if(_writeErr(r.res,'add rider'))return say('sr2WalkErr');
      id=r.entries[0].id;name=r.entries[0].name;
      await loadDataLight();
    }else{
      const L=await _wiInsertRiders(s.id,[{name,height:h,type:ty}],phone,null,null,rg,null);
      if(!L||!L.length)return say('sr2WalkErr');
      L.forEach(e=>{if(!getQueue().some(x=>x.id===e.id))S.queue=[...getQueue(),e];});
      id=L[0].id;
      if(!_dqHas(id))await _reloadRows([id]);
    }
  }catch(_){return say('sr2WalkErr');}
  finally{document.body.classList.remove('sr2-quiet');}
  const e=_qGet(id);
  logAction(_lgw(()=>`${t('sr3kWalk')}: ${e&&e.queueNum!=null?'#'+e.queueNum+' ':''}${name}`));
  const ci=w.ci;_sr3kClose();
  S._flashId=id;S._flashColor='green';setTimeout(()=>{S._flashId=null;},800);
  renderStaffQueue();
  if(!ci||!e)return;
  _sr2S().ch[id]={ty,rg};
  if(_sr2Ed())await _sr2CheckIn(id);else showCheckinModal(id);
  renderStaffQueue();
}
// ── After: Finish the ride, the ratings ──
// Finish the ride: the desk's own close-out (closeOutSession: everyone not checked in a no-show, every checked-in
// booking closed, with its confirm that says how many), then the session closed (toggleSession) once nobody is left.
function _sr2FinNeed(s){return _sr2Day(s)<=todayStr()&&(_coCount(s.id)>0||s.status!=='closed');}
function _sr2FinishHtml(s,rows,card){
  if(!_sr2Ed()||!_editOk('queue')||!_sr2FinNeed(s))return'';
  const ap=rows.filter(_sr2Appr),ns=ap.filter(e=>e.status==='waiting'&&!e.checkedInAt).length,inn=ap.filter(e=>e.status==='active'||(e.status==='waiting'&&e.checkedInAt)).length;
  return card('sr2-card-fin','',`<button type="button" class="btn-sm btn-green sr2-finish" aria-haspopup="dialog" data-on-click="${_on('_sr2Finish')}">${_artIcon('flag',13)} ${esc(t('sr2Finish'))}</button><div class="sr2-dim sr2-fin-n">${esc(t('sr2FinishN').replace('{0}',_tn('cntNoShows',ns)).replace('{1}',_tn('cntBkClosed',inn)))}</div>`);
}
function _sr2Finish(){
  const s=_sr2Sess();if(!s||!_sr2Ed()||!_editOk('queue'))return;
  if(_coCount(s.id)>0){S._sr2FinSid=s.id;S._sr2FinAt=Date.now();S._sr2FinGo=false;closeOutSession(s.id,true);return;} // armed only once the close-out is confirmed (_sr2FinGo)
  if(s.status!=='closed')confirmDialog({title:t('sr2Finish'),body:esc(t('sr2FinishClose')),confirmLabel:esc(t('sr2Finish')),confirmClass:'btn-primary',onConfirm:()=>_sr2CloseSess(s.id)});
}
async function _sr2CloseSess(sid){const s=_sessGet(sid);if(s&&s.status!=='closed')await _sr2Far('sessions','toggle'+'Session',sid,'closed');_sr2Paint();_sr3wNext(true);}
// After the close-out this section asked for has settled everyone, the session is closed too (once; within ten minutes).
function _sr2FinWatch(s){
  if(S._sr2FinSid!==s.id)return;
  if(Date.now()-(S._sr2FinAt||0)>6e5){S._sr2FinSid='';return;}
  // A close-out backed out of (its checklist or its confirm cancelled, changes still on this device) closes nothing: the
  // session was closed unasked once the riders were settled by hand within ten minutes (full review 2026-12-22).
  if(!S._sr2FinGo)return;
  if(_coCount(s.id)>0)return;
  S._sr2FinSid='';
  if(s.status!=='closed'&&_sr2Rows(s.id).some(e=>e.status==='done'||e.status==='noshow'))_sr2CloseSess(s.id);
}
// The ratings: the ride's and the breakfast's average, how many rated, and what the low scores said.
function _sr2RateData(rows){
  const sc=v=>{const n=Number(v);return n>=1&&n<=10?n:null;},rated=rows.filter(e=>e.ratingDetail&&e.ratingDetail.form==='social'&&e.ratingDetail.s);
  const list=rated.map(e=>e.ratingDetail.s),avg=k=>{const v=list.map(x=>sc(x[k])).filter(x=>x!=null);return v.length&&_rgAvgOk(list,k)?Math.round(v.reduce((a,b)=>a+b,0)/v.length*10)/10:null;};
  const low=[];
  rated.forEach(e=>{
    const d=e.ratingDetail,r=sc(d.s.ride),b=d.skip_bf?null:sc(d.s.breakfast),m=Math.min(r==null?11:r,b==null?11:b);if(m>RG_LOW)return;
    const said=[...Object.values(d.why&&typeof d.why==='object'?d.why:{}),d.note,e.feedback].map(x=>String(x||'').trim()).filter((x,i,a)=>x&&a.indexOf(x)===i);
    if(said.length)low.push({e,m,said});
  });
  low.sort((a,b)=>a.m-b.m);
  return{n:rated.length,ride:avg('ride'),bf:avg('breakfast'),nBf:rated.filter(e=>!e.ratingDetail.skip_bf&&sc(e.ratingDetail.s.breakfast)!=null).length,low};
}
function _sr2RatingsHtml(s,rows,card){
  const d=_sr2RateData(rows),bf=_bfName(s),tile=(v,l,n)=>`<span class="sr2-fig"><b class="sr2-fv">${v==null?'—':_sr2Num(v.toFixed(1))}</b><span class="sr2-fl">${esc(l)}</span><span class="sr2-dim">${esc(t('sr2Rated').replace('{0}',String(n)))}</span></span>`;
  const more=_deskTabOk('analytics')?`<button type="button" class="btn-sm btn-muted sr2-rate-all" data-on-click="${_on('_sr2RateAll')}">${esc(t('sr2RateAll'))}</button>`:'';
  return card('sr2-card-rate',t('sr2Ratings'),d.n?`<div class="sr2-figs sr2-tiles">${tile(d.ride,t('sr2RateRide'),d.n)}${_hasBreakfast(s)?tile(d.bf,bf?t('infoBreakfastAt').replace('{0}',bf):t('sr2Bf'),d.nBf):''}</div>
    ${d.low.length?`<ul class="sr2-ul sr2-low">${d.low.slice(0,8).map(x=>`<li class="sr2-li sr2-li-c"><span class="sr2-li-m"><b>${esc(x.e.name||'—')}</b> <span class="sr2-mk sr2-mk-x">${_sr2Num(x.m)}</span></span><span class="sr2-said">${x.said.map(esc).join(' · ')}</span>${_sr3aCareHtml(x.e)}</li>`).join('')}</ul>`:''}${more}`:`<div class="sr2-dim">${esc(t('sr2RateNone'))}</div>${more}`);
}
function _sr2RateAll(){S.anView='ratings';setStaffTab('analytics');}
// ── The page ──
function _sr2Q(v){const st=_sr2S();st.q=v;_debRender('sr2q',()=>_sr2ListPaint());}
function _sr2Cm(v){_sr2S().cm=v;_sr2Paint();}
function _sr2FSet(k,v){const st=_sr2S();st[k]=k==='first'||k==='code'||k==='sr3rLast'||k==='sr3rMiss'?!!v:v;_sr2Paint();}
function _sr2ToolbarHtml(s,stage,rows){
  const st=_sr2S(),tm=_stcTm(s);
  const sel=(k,lbl,opts)=>_fField(esc(t(lbl)),`<select class="filter-select" aria-label="${esc(t(lbl))}" data-on-change="${_on('_sr2FSet',k,_P('value'))}">${opts.map(([v,l])=>`<option value="${v}"${st[k]===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`);
  const chk=(k,lbl)=>`<label class="filter-field sr2-chk"><input type="checkbox"${st[k]?' checked':''} data-on-change="${_on('_sr2FSet',k,_P('checked'))}"> <span>${esc(t(lbl))}</span></label>`;
  const main=(stage==='morning'?'':sel('mem','colMember',[['',t('filterAll')],['yes',t('sr2LaneMem')],['no',t('sr2LaneNon')]]))
    +sel('bike','bikeTypeLabel',[['',t('filterAll')],['own',t('sr2Own')],['ours',t('sr2Ours')]])
    +sel('grp','colGroup',[['',t('filterAll')],['beg',_rgName('beg')],['int',_rgName('int')]])+chk('first','n6cFirstChip')+chk('code','sr2FCode')+_sr3rFHtml(stage,sel,chk);
  let pills='';
  if(stage==='list'){
    const ap=rows.filter(e=>_sr2Appr(e)&&e.status==='waiting'),c=ap.filter(e=>_sr2Coming(e,tm)).length,x=rows.filter(e=>e.status==='cancelled'&&e.approval==='approved').length;
    pills=`<div class="filter-pills sr2-cm" role="group" aria-label="${esc(t('sr2Coming'))}">${[['all','filterAll',''],['coming','sr2Coming',c],['none','sr2NoAns',ap.length-c],['cancelled','statusCancelled',x]].map(([v,l,n])=>`<button type="button" class="filter-pill${st.cm===v?' active':''}" aria-pressed="${st.cm===v}" data-on-click="${_on('_sr2Cm',v)}">${esc(t(l))}${n===''?'':_cnt(String(n))}</button>`).join('')}</div>`;
  }else if(stage==='morning')pills=`<span class="sr2-ph sr2-lane-ph">${_sr2LaneHtml(_sr2Lane())}</span>`+_sr3aBoardBtn();
  pills=_sr3pMineHtml(s,stage)+pills;
  return`<div class="filter-bar sr2-tools">${listToolbar({key:'sr2',q:{v:st.q,fn:_on('_sr2Q',_P('value')),ph:t('searchPlaceholder'),id:'sr2-q'},pills,f:[main,'',_fS(_sr2S,(stage==='morning'?'':'mem ')+'bike grp first code'+(stage==='requests'?' sr3rTy sr3rSz sr3rLast sr3rMiss':'')),_sr2Paint]})}</div>`;
}
function _sr2ListPaint(){
  const s=_sr2Sess(),h=document.getElementById('sr2-list');if(!s||!h)return;
  const stage=_sr2Stage(s);h.innerHTML=_sr2ListHtml(s,stage,_sr2List(s,stage));_cssvApply(h);
}
function renderSatRide(){
  const el=document.getElementById('tab-satride');if(!el)return;
  _sr3mRestore(); // no signal: the ride this device kept (sr3m)
  if(!S.dataLoaded){el.innerHTML=skeletonList(7);return;}
  if(!_deskTabOk('satride')){setStaffTab(_firstTab());return;}
  const st=_sr2S(),rides=_sr2Rides();
  if(!S._sr2Kb){S._sr2Kb=true;document.addEventListener('keydown',_sr2Key,true);} // ahead of the desk's own letters (A is Analytics, N the next check-in): on Requests they are this page's
  if(!S._sr2Tm)S._sr2Tm=setInterval(_sr2Tick,20000);
  if(!rides.length){_sr3wEnsure(rides,null);el.innerHTML=_secHead(esc(t('sr2Title')),'')+_emptyState(esc(t('sr2None')),{icon:'bike'});return;}
  let s=st.sid&&rides.find(x=>x.id===st.sid);
  if(!s){s=_sr2Default(rides);st.sid=s.id;st.sel='';st.open='';}
  S.sfSession=s.id; // the desk's "open session" is this ride while the section is open
  const stage=_sr2Stage(s),rows=_sr2Rows(s.id);
  _sr2RecLoad(s.id);_sr3rLoad(s.id);_sr3pLoad(s.id);_sr2FinWatch(s);if(_tszAsk(s))_tszSOf(s.id);_sr3mHLoad(s.id);_sr3mSave(s,rows);_sr3wEnsure(rides,s);
  if(stage==='requests'&&st.sel&&!rows.some(e=>e.id===st.sel))st.sel='';
  // a search box being typed in is never rebuilt: the list and the figures under it are
  if(_sr2Typing()&&document.getElementById('sr2-list')&&el.querySelector('.sr2')?.dataset.k===s.id+'|'+stage){_sr2ListPaint();return;}
  const figs=_sr2Figs(s,stage,rows),L=_sr2List(s,stage);
  const y=window.scrollY;
  el.innerHTML=`<div class="sr2 ${SR2_STC[stage]}${_sr2Ed()?'':' sr2-ro'}" data-k="${esc(s.id+'|'+stage)}">
    ${_secHead(esc(t('sr2Title')),`<span class="sr2-facts">${_sr2Facts(s,rows)}</span>`,`<div class="sf-head-actions rq-hacts sr2-hacts">${_sr2Tools(s,stage,rows)}</div>`,'sr2-sh')}
    ${_sr2PickHtml(rides,s,stage,rows)}${_sr3wBandHtml(s,stage)}${_sr3aRideHtml(s,stage,rows)}
    <div class="sr2-bar">${_sr2TabsHtml(s,stage)}${stage==='requests'?_sr2MeterHtml(s,rows,'sr2-ph'):''}${_sr2FigsHtml(figs,'sr2-ph',s,stage)}${stage==='morning'?_sr3mSendHtml(rows):''}${_sr2ToolbarHtml(s,stage,rows)}</div>
    <div class="sr2-cols" id="sr2-panel" role="tabpanel" aria-labelledby="sr2-tab-${stage}">
      <div class="sr2-main"><div id="sr2-list" class="sr2-list">${_sr2ListHtml(s,stage,L)}</div></div>
      <div class="sr2-side" role="group" aria-label="${esc(t('sr2Side'))}">${_sr2SideHtml(s,stage,rows,figs)}</div>
    </div>${_sr3kFab(s,stage)}</div>`;
  _cssvApply(el);
  if(Math.abs(window.scrollY-y)>2)try{window.scrollTo(0,y);}catch(_){}
  S._sr2TickK=_sr2Auto(s)+'|'+(_sr2StartedNow(s)?1:0);
  _sr3aSync(); // sr3a: the board and the ride's minutes
}
// ── The Saturday ride, round two (sr3a, the owner's picks of 2026-12-13): the morning board, the ride in progress, and
// After's season trend, riders to invite, low ratings to Care, the summary picture and the ride's incidents. The _sr2 code
// calls these through one-line hooks. Every write is one the app already makes elsewhere: the desk's incident sheet
// (_incOpen, by a built name), staff_care_open (Care), the team's shared invited mark (staff_options natnew_inv, as
// People > New nationalities writes it) and one shared staff_options row for "Everyone back" (sr3a_back: [{sid, at, by}]).
// The ride's leads per group, from the leads list a parallel build keeps; [] until it is wired (then the ride-lead mark).
function _sr3aLeads(s){const d=s&&_sr3pD(s.id);return d?d.leads.filter(x=>x.n).map(x=>({grp:x.g,name:x.n})):[];} // the ride leads per group (sr3p, sat_ride_leads); none set: the ride-lead mark below
function _sr3aLeadsOf(s,rows){const l=_sr3aLeads(s);return l&&l.length?l:rows.filter(e=>e.ledAt&&_sr2Appr(e)).map(e=>({grp:e.rideGroup||'',name:e.name||''}));}
// ── On the ride: today, from the start until the ride is finished ──
function _sr3aRideOn(s){return !!s&&_sr2Day(s)===todayStr()&&_sr2StartedNow(s)&&!_sr2Fin(s);}
function _sr3aBackOf(sid){const x=_optList('sr3a_back').find(r=>r&&String(r.sid)===String(sid));return x&&x.at?x:null;}
// no ride lasts twelve hours: one nobody finished says no minutes, not "1020 min riding"
function _sr3aMinTxt(st,end){const m=Math.max(0,Math.round(((end||Date.now())-st)/6e4));return m<720?t('sr3aRiding').replace('{0}',String(m)):'';}
function _sr3aRideHtml(s,stage,rows){
  if((stage!=='morning'&&stage!=='after')||!_sr3aRideOn(s))return'';
  const tm=_stcTm(s),bk=_sr3aBackOf(s.id),bkMs=bk?Date.parse(bk.at)||0:0,ins=rows.filter(e=>_sr2Appr(e)&&_sr2In(e)),ld=_sr3aLeadsOf(s,rows),ed=_sr2Ed();
  const grp=g=>{
    const L=ins.filter(e=>g?e.rideGroup===g:!_rgOk(e.rideGroup)),lds=ld.filter(x=>g?x.grp===g:!_rgOk(x.grp));if(!g&&!L.length&&!lds.length)return'';
    const lead=lds.length?`<span class="sr3a-grp-l">${_artIcon('flag',12)} ${esc(lds.map(x=>x.name).join(', '))}</span>`:`<span class="sr3a-grp-l sr2-dim">${esc(t('sr3aNoLead'))}</span>`;
    return`<details class="sr3a-grp"${L.length?'':' data-empty="1"'}><summary><b>${esc(g?_rgName(g):t('sr3aNoGrp'))}</b><span class="sr3a-grp-n">${_sr2Num(L.length)}</span>${lead}${L.length?_sr2Chev():''}</summary>${L.length?`<div class="sr3a-nm" aria-label="${esc(t('sr3aWho'))}">${L.map(e=>esc(e.name||'—')).join(', ')}</div>`:''}</details>`;
  };
  // a phone: one line (the title, the minutes, the two actions as icons); the groups open from the title
  const ph=_sr3aPhone(),open=!ph||!!S._sr3aRO,lbl=(k,ic,cls,fn)=>`<button type="button" class="btn-sm ${cls}" aria-label="${esc(t(k))}"${fn==='_sr3aIncPick'?' aria-haspopup="dialog"':''} data-on-click="${_on(fn)}">${_artIcon(ic,13)}<span class="sr3a-al"> ${esc(t(k))}</span></button>`;
  const acts=(ed&&_editOk('queue')?lbl('incdMenu','warn','btn-muted sr3a-inc-new','_sr3aIncPick'):'')
    +(bk?`<span class="sr3a-back-at" role="status">${_artIcon('check',13)} ${ph?`<span class="sr-only">${esc(t('sr3aBackAt').replace('{0}',fmt12h(_ksaHm(bk.at))))}</span><span aria-hidden="true">${esc(fmt12h(_ksaHm(bk.at)))}</span>`:esc(t('sr3aBackAt').replace('{0}',fmt12h(_ksaHm(bk.at))))}</span>`:ed?lbl('sr3aBack','flag','btn-green sr3a-back','_sr3aBack'):'');
  const head=`${_artIcon('bike',14)} ${esc(t('sr3aOnRide'))}`,min=`<b class="sr3a-min"${bk?'':` data-st="${tm.st}"`}>${esc(_sr3aMinTxt(tm.st,bkMs))}</b>`;
  return`<section class="sr3a-ride${ph?' sr3a-ride-ph':''}" aria-labelledby="sr3a-ride-h"><div class="sr3a-ride-top">${ph
      ?`<h2 class="sr2-h" id="sr3a-ride-h"><button type="button" class="sr3a-ride-tg" aria-expanded="${open}" aria-controls="sr3a-grps" data-on-click="${_on('_sr3aRideTg')}">${head} ${min}${_sr2Chev()}</button></h2>`
      :`<h2 class="sr2-h" id="sr3a-ride-h">${head}</h2><span class="sr3a-ride-t">${esc(t('sr3aStarted').replace('{0}',fmt12h(_ksaHm(new Date(tm.st).toISOString()))))}</span>${min}`}${acts?`<span class="sr3a-ride-acts">${acts}</span>`:''}</div>
    <div class="sr3a-grps" id="sr3a-grps"${open?'':' hidden'}>${RIDE_GROUPS.map(grp).join('')}${grp('')}</div></section>`;
}
function _sr3aPhone(){try{return matchMedia('(max-width:640px)').matches;}catch(_){return false;}}
function _sr3aRideTg(){S._sr3aRO=!S._sr3aRO;_sr2Paint();}
// Everyone back: the time, once, for the whole team (a shared staff_options row; the last 60 rides kept).
async function _sr3aBack(){
  const s=_sr2Sess();if(!s||!_sr2Ed()||S._sr3aBB)return;
  if(!await askConfirm({title:t('sr3aBackQ'),confirmLabel:t('sr3aBack'),confirmClass:'btn-primary'}))return;
  S._sr3aBB=true;const at=new Date().toISOString(),by=_opName()||'staff',sid=String(s.id);
  const ok=await _optMerge('sr3a_back',l=>[...l.filter(x=>x&&String(x.sid)!==sid).slice(-59),{sid,at,by}]);
  S._sr3aBB=false;if(ok)logAction(_lgw(()=>`${t('sr3aBack')}: ${_sessLabel(s)}`));
  _sr2Paint();
}
// Record incident from the ride: the rider first (the checked-in riders, in a centred list), then the desk's own sheet.
function _sr3aIncPick(){S._sr3aIP=1;_sr3aIncPaint();}
function _sr3aIncClose(){S._sr3aIP=0;closeConfirm();}
function _sr3aIncPaint(){
  const s=_sr2Sess(),m=document.getElementById('confirm-modal');if(!S._sr3aIP||!s||!m)return;
  const L=_sr2Rows(s.id).filter(e=>_sr2Appr(e)&&_sr2In(e)).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')));
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly',_EV,_EL,'_sr3aIncClose')}"><div class="modal-box sr2-pop" role="dialog" aria-modal="true" aria-labelledby="sr3a-ip-t">
    <div class="modal-title" id="sr3a-ip-t">${esc(t('incdMenu'))}</div><div class="sr2-pop-l">${esc(t('sr3aIncWho'))}</div>
    <div class="sr2-pop-list" role="list">${L.map(e=>`<button type="button" role="listitem" class="sr2-pop-row ${_isSatMember(e)?'sr2-mem':'sr2-non'}" data-on-click="${_on('_sr3aIncGo',e.id)}"><span class="sr2-edge" aria-hidden="true"></span><span class="sr2-pop-m"><b>${esc(e.name||'—')}</b><span class="sr2-pop-s">${esc(_rgName(e.rideGroup))}</span></span></button>`).join('')||`<div class="sr2-dim">${esc(t('sr2Empty'))}</div>`}</div>
    <div class="modal-footer"><button type="button" class="btn-secondary" data-on-click="${_on('_sr3aIncClose')}">${esc(t('closeBtn'))}</button></div></div></div>`;
}
function _sr3aIncGo(id){_sr3aIncClose();_sr3aIncView(id);}
function _sr3aIncView(bid){_sr2Far('desk','_inc'+'Open',String(bid));}
function _sr3aIncNew(sid){_sr2Far('desk','_inc'+'OpenS',String(sid));}
// ── The morning board: the figures in large type and Not here yet, for an iPad on a stand; repainted with the section ──
function _sr3aBoardBtn(){return`<button type="button" class="btn-sm btn-muted sr3a-board-b" aria-haspopup="dialog" data-on-click="${_on('_sr3aBoardOpen')}">${_artIcon('grid',15)} ${esc(t('sr3aBoard'))}</button>`;}
function _sr3aBoardOpen(){S._sr3aBd=1;_sr3aBoardPaint();_sr3aTickOn();const x=document.querySelector('#sr3a-board .sr3a-bd-x');if(x)try{x.focus();}catch(_){}}
function _sr3aBoardClose(){
  S._sr3aBd=0;const b=document.getElementById('sr3a-board');if(b)b.remove();document.body.classList.remove('sr3a-bd-on');
  const x=document.querySelector('#tab-satride .sr3a-board-b');if(x)try{x.focus({preventScroll:true});}catch(_){}
}
function _sr3aBoardKey(ev){if(S._sr3aBd&&ev.key==='Escape'&&!document.querySelector('#confirm-modal .modal-backdrop')){ev.preventDefault();_sr3aBoardClose();}}
function _sr3aBoardPaint(){
  if(!S._sr3aBd)return;
  const s=_sr2Sess();if(S.view!=='staff'||S.staffTab!=='satride'||!s){_sr3aBoardClose();return;}
  let b=document.getElementById('sr3a-board');
  if(!b){
    b=document.createElement('div');b.id='sr3a-board';b.className='sr3a-board';b.setAttribute('role','dialog');b.setAttribute('aria-modal','true');b.setAttribute('aria-labelledby','sr3a-bd-t');
    document.body.appendChild(b);document.body.classList.add('sr3a-bd-on');
    if(!S._sr3aBK){S._sr3aBK=1;document.addEventListener('keydown',_sr3aBoardKey);}
  }
  const rows=_sr2Rows(s.id),tm=_stcTm(s),ap=rows.filter(_sr2Appr),ins=ap.filter(_sr2In),own=ins.filter(_isOwnBike).length;
  const exp=ap.filter(e=>e.status==='waiting'&&!e.checkedInAt).sort((a,b)=>(_sr2Coming(b,tm)?1:0)-(_sr2Coming(a,tm)?1:0)||String(a.name||'').localeCompare(String(b.name||'')));
  const beg=ins.filter(e=>e.rideGroup==='beg').length,int=ins.filter(e=>e.rideGroup==='int').length;
  const m=tm&&Number.isFinite(tm.st)?Math.round((tm.st-Date.now())/6e4):null;
  const fig=(v,l,c)=>`<div class="sr3a-bf${c?' '+c:''}"><b class="num" dir="ltr">${esc(String(v))}</b><span>${esc(l)}</span></div>`;
  const clock=m==null?'':Math.abs(m)<=180?fig(Math.abs(m),t(m>=0?'sr3aToStart':'sr3aMinRiding'),'sr3a-bf-clock'):`<div class="sr3a-bf sr3a-bf-clock"><span>${esc(_sr2Clock(s))}</span></div>`;
  const had=document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#sr3a-board');
  b.innerHTML=`<div class="sr3a-bd-top"><h2 id="sr3a-bd-t">${esc(t('sr2Title'))} <span>${esc(shortDate(_sr2Day(s)))}</span></h2><button type="button" class="btn-secondary sr3a-bd-x" data-on-click="${_on('_sr3aBoardClose')}">${_artIcon('close',18)} ${esc(t('closeBtn'))}</button></div>
    <div class="sr3a-bd-figs">${fig(ins.length,t('sr2In'),'sr3a-bf-ok')}${fig(exp.length,t('sr2Expected'),'sr3a-bf-pend')}${fig(`${ins.length-own} / ${own}`,t('sr2OursOwn'))}${fig(`${beg} / ${int}`,t('sr2BegInt'))}${clock}</div>
    <div class="sr3a-bd-nh"><h3>${esc(t('sr2NotHere'))} <span class="num">${exp.length}</span></h3>${exp.length?`<ul>${exp.map(e=>`<li${_sr2Coming(e,tm)?' class="sr3a-coming"':''}>${_sr2Coming(e,tm)?`<span class="sr3a-tick" role="img" aria-label="${esc(t('stillMark'))}">${_artIcon('check',18)}</span>`:''}<span>${esc(e.name||'—')}</span></li>`).join('')}</ul>`:''}</div>`;
  if(had){const x=b.querySelector('.sr3a-bd-x');if(x)try{x.focus({preventScroll:true});}catch(_){}}
}
// The minutes on the ride panel and the board move on their own (every 20 s) while either is in sight.
function _sr3aTickOn(){if(!S._sr3aTk)S._sr3aTk=setInterval(_sr3aTick,2e4);}
function _sr3aTick(){
  const on=S.view==='staff'&&S.staffTab==='satride';
  if(!on||(!S._sr3aBd&&!document.querySelector('#tab-satride .sr3a-min[data-st]'))){clearInterval(S._sr3aTk);S._sr3aTk=0;if(!on&&S._sr3aBd)_sr3aBoardClose();return;}
  document.querySelectorAll('#tab-satride .sr3a-min[data-st]').forEach(x=>{const w=_sr3aMinTxt(Number(x.dataset.st));if(x.textContent!==w)x.textContent=w;});
  _sr3aBoardPaint();
}
// The section's paint hook: the board follows every repaint, the ticker runs while something ticks.
function _sr3aSync(){
  if(!S._sr3aMQ){S._sr3aMQ=1;try{matchMedia('(max-width:640px)').addEventListener('change',_sr2Paint);}catch(_){}} // the ride panel's phone line and its wide form
  _sr3aBoardPaint();if(S._sr3aBd||document.querySelector('#tab-satride .sr3a-min[data-st]'))_sr3aTickOn();}
// ── After ──
// Each account's first Saturday ride it was checked in on, and how many, as far back as this device's copy reaches (a year).
function _sr3aSeen(){
  const q=getQueue();if(S._sr3aFM&&S._sr3aFM.q===q)return S._sr3aFM;
  const sat=new Set(_sr2Rides().map(s=>s.id)),first=new Map(),n=new Map();
  q.forEach(e=>{
    if(!e||!e.customerId||!sat.has(e.sessionId)||!_sr2In(e))return;
    const d=String(e.sessionDate||e.sessionId||'').slice(0,10),c=String(e.customerId),o=first.get(c);
    if(!o||d<o)first.set(c,d);n.set(c,(n.get(c)||0)+1);
  });
  return(S._sr3aFM={q,first,n});
}
function _sr3aAfterHtml(s,rows,card){return _sr3aTrendHtml(s,card)+_sr3aInvHtml(s,rows,card)+_sr3aShareHtml(s,rows,card);}
// The last 12 Saturday rides up to this one: checked in, show rate, first-timers and members, a bar each (no names).
function _sr3aTrendData(s){
  const d=_sr2Day(s),td=todayStr(),seen=_sr3aSeen();
  return _sr2Rides().filter(x=>_sr2Day(x)<=d&&_sr2Day(x)<=td).sort((a,b)=>_sr2Day(a).localeCompare(_sr2Day(b))).map(x=>{
    const ap=_sr2Rows(x.id).filter(_sr2Appr),ins=ap.filter(_sr2In),xd=_sr2Day(x);
    return{d:xd,ap:ap.length,in:ins.length,rate:ap.length?Math.round(ins.length/ap.length*100):0,
      first:x.id===s.id?ins.filter(_sr2First).length:ins.filter(e=>e.customerId&&seen.first.get(String(e.customerId))===xd).length,mem:ins.filter(_isSatMember).length};
  }).filter(r=>r.ap>0).slice(-12);
}
function _sr3aTrendHtml(s,card){
  const D=_sr3aTrendData(s);if(D.length<2)return'';
  const bars=(k,lbl,pct)=>{
    const mx=pct?100:Math.max(1,...D.map(r=>r[k])),v=r=>pct?r[k]+'%':String(r[k]),last=D[D.length-1];
    return`<div class="sr3a-tr"><div class="sr3a-tr-h"><span>${esc(lbl)}</span><b class="num" dir="ltr">${esc(v(last))}</b></div>
      <div class="sr3a-bars" role="img" aria-label="${esc(lbl+': '+D.map(r=>shortDate(r.d)+' '+v(r)).join(', '))}">${D.map((r,i)=>`<i class="sr3a-bar${i===D.length-1?' cur':''}" title="${esc(shortDate(r.d)+': '+v(r))}" data-cssv="${_cssv({'--h':Math.max(2,Math.round(r[k]/mx*100))+'%'})}"></i>`).join('')}</div></div>`;
  };
  return card('sr3a-trend',t('sr3aTrend'),bars('in',t('sr2In'))+bars('rate',t('sr2ShowRate'),1)+bars('first',t('sr3aFirsts'))+bars('mem',t('sr3aMembers'))
    +`<div class="sr3a-ax"><span>${esc(shortDate(D[0].d))}</span><span>${esc(shortDate(D[D.length-1].d))}</span></div>`);
}
// First-timers to invite (non-members on their first ride) and regulars who are not members (three Saturday rides or more),
// each with the join-the-community WhatsApp message People > New nationalities sends, and its shared Invited mark.
function _sr3aInvRows(s,rows){
  const seen=_sr3aSeen(),ins=rows.filter(e=>_sr2Appr(e)&&_sr2In(e)&&e.customerId&&!_isSatMember(e));
  const rides=e=>{const r=_sr2Rec(e);return r?r.rides+1:seen.n.get(String(e.customerId))||1;},byName=(a,b)=>String(a.name||'').localeCompare(String(b.name||''));
  return{rides,first:ins.filter(_sr2First).sort(byName),reg:ins.filter(e=>!_sr2First(e)&&rides(e)>=3).sort((a,b)=>rides(b)-rides(a)||byName(a,b))};
}
// Last month's first-timers (a first Saturday ride in the 30 days before this one) who are members now.
function _sr3aConv(s){
  const d=_sr2Day(s),from=_ksaYmd(Date.parse(d+'T12:00:00+03:00')-30*864e5),ids=[];
  _sr3aSeen().first.forEach((x,c)=>{if(x>=from&&x<d)ids.push(c);});
  return{n:ids.length,mem:ids.filter(c=>_isSatMember({customerId:c})).length};
}
// The join-the-community message, word for word People > New nationalities' (NN_INV_MSG, _nnInvMsg in the peoplemore part):
// a copy here, as naming those would carry them into the desk core for every staff device. Change both together.
const SR3A_JOIN={
  en:"Hi {name},\nThis is MicroMobility. We would love to have you in our riding community: group rides, events and people to ride with. You can apply to join here:\n{link}",
  ar:"مرحبًا {name}،\nمعك مايكروموبيليتي. يسعدنا انضمامك إلى مجتمع الدراجات لدينا: جولات جماعية وفعاليات وأشخاص للركوب معهم. يمكنك التقديم للانضمام من هنا:\n{link}",
  fr:"Bonjour {name},\nIci MicroMobility. Nous serions ravis de vous accueillir dans notre communauté cycliste : sorties en groupe, événements et des personnes avec qui rouler. Vous pouvez demander à nous rejoindre ici :\n{link}",
  es:"Hola, {name}:\nTe escribimos de MicroMobility. Nos encantaría tenerte en nuestra comunidad ciclista: salidas en grupo, eventos y gente con quien rodar. Puedes solicitar unirte aquí:\n{link}",
  pt:"Olá, {name}!\nAqui é a MicroMobility. Adoraríamos ter você na nossa comunidade de ciclismo: passeios em grupo, eventos e pessoas para pedalar junto. Você pode pedir para participar aqui:\n{link}",
  ur:"السلام علیکم {name}،\nیہ مائیکروموبلٹی ہے۔ ہمیں خوشی ہوگی اگر آپ ہماری سائیکلنگ کمیونٹی میں شامل ہوں: گروپ رائیڈز، ایونٹس اور ساتھ سائیکل چلانے والے لوگ۔ شامل ہونے کے لیے یہاں درخواست دیں:\n{link}",
  hi:"नमस्ते {name},\nहम माइक्रोमोबिलिटी से बोल रहे हैं। हमें खुशी होगी अगर आप हमारी साइक्लिंग कम्युनिटी में शामिल हों: ग्रुप राइड, इवेंट और साथ साइकिल चलाने वाले लोग। शामिल होने के लिए यहाँ आवेदन करें:\n{link}",
  tl:"Hi {name},\nAng MicroMobility ito. Gusto ka naming makasama sa aming cycling community: group rides, mga event at mga taong makakasabay mong magbisikleta. Maaari kang mag-apply para sumali rito:\n{link}",
  ne:"नमस्ते {name},\nहामी माइक्रोमोबिलिटीबाट बोल्दैछौं। तपाईं हाम्रो साइकलिङ समुदायमा सामेल हुनुभए हामीलाई खुसी लाग्नेछ: समूह सवारी, कार्यक्रमहरू र सँगै साइकल चलाउने साथीहरू। सामेल हुन यहाँ आवेदन दिनुहोस्:\n{link}",
  bn:"নমস্কার {name},\nআমরা মাইক্রোমোবিলিটি থেকে বলছি। আমাদের সাইক্লিং কমিউনিটিতে আপনাকে পেলে আমরা খুশি হব: গ্রুপ রাইড, ইভেন্ট আর একসাথে সাইকেল চালানোর মানুষ। যোগ দিতে এখানে আবেদন করুন:\n{link}",
  ms:"Hai {name},\nIni MicroMobility. Kami ingin sekali anda menyertai komuniti berbasikal kami: tunggangan berkumpulan, acara dan rakan untuk berbasikal bersama. Anda boleh memohon untuk menyertai di sini:\n{link}",
};
function _sr3aJoinMsg(c){
  const n=String((c&&c.nationality)||'').trim(),code=(_NAT_CODE[n]||n).toUpperCase();let lg='en';
  for(const[l,list]of Object.entries(REM_NAT_LANG))if(list.includes(code)&&SR3A_JOIN[l]){lg=l;break;}
  return _bkFirst(SR3A_JOIN[lg].replace('{name}',String((c&&c.name)||'').trim().split(/\s+/)[0]||'').replace('{link}','https://micromobility.sa/community/registration?lang='+encodeURIComponent(lg)));
}
function _sr3aInvOf(cid){return _optList('natnew_inv').some(x=>x&&String(x.id)===String(cid));}
function _sr3aInvLi(e,n){
  const c=_custById(e.customerId)||{name:e.name,phone:e.phone},wa=_waNum(c)||e.phone,dg=wa?_waDigits(wa):'',iv=_sr3aInvOf(e.customerId);
  return`<li class="sr2-li"><span class="sr2-li-m"><b>${esc(e.name||'—')}</b><span class="sr2-dim">${esc(n>1?_tn('cntRides',n):t('n6cFirstChip'))}${iv?` · <span class="sr3a-inv">${esc(t('sr3aInvited'))}</span>`:''}</span></span>
    ${dg&&_sr2Ed()?`<a class="btn-sm ${iv?'btn-muted':'btn-green'} sr3a-wa" href="https://wa.me/${esc(dg)}?text=${esc(encodeURIComponent(_sr3aJoinMsg(c)))}" target="_blank" rel="noopener" aria-label="${esc(t('sr3aInvite')+' · '+(e.name||''))}" data-on-click="${_on('_sr3aInvited',String(e.customerId))}">${_artIcon('whatsapp',14)} ${esc(t(iv?'sr3aInviteAgain':'sr3aInvite'))}</a>`:''}</li>`;
}
function _sr3aInvHtml(s,rows,card){
  const R=_sr3aInvRows(s,rows),cv=_sr3aConv(s);let h='';
  if(R.first.length||cv.n)h+=card('sr3a-first',t('sr3aFirstT'),(cv.n?`<div class="sr3a-conv">${esc(t('sr3aConv')).replace('{0}',_sr2Num(cv.mem)).replace('{1}',_sr2Num(cv.n))}</div>`:'')
    +(R.first.length?`<ul class="sr2-ul">${R.first.map(e=>_sr3aInvLi(e,1)).join('')}</ul>`:''),R.first.length?` ${_sr2Num(R.first.length)}`:'');
  if(R.reg.length)h+=card('sr3a-reg',t('sr3aRegT'),`<ul class="sr2-ul">${R.reg.map(e=>_sr3aInvLi(e,R.rides(e))).join('')}</ul>`,` ${_sr2Num(R.reg.length)}`);
  return h;
}
async function _sr3aInvited(cid){
  const by=_opName()||'staff',at=new Date().toISOString(),c=_custById(cid);
  try{_piiLog(cid,'',['whatsapp'],'whatsapp');}catch(_){}
  const ok=await _optMerge('natnew_inv',l=>[...l.filter(x=>x&&String(x.id)!==String(cid)).slice(-4999),{id:String(cid),by,at}]);
  if(ok)logAction(_lgw(()=>`${t('sr3aInvited')}: ${(c&&c.name)||cid}`),{k:'natinv',id:String(cid)});
  _sr2Paint();
}
// A low score on After's ratings to Care in one tap (staff_care_open, 'manual', what the rider said as the note).
function _sr3aCareSent(id){return !!(S._sr3aCare&&S._sr3aCare.has(String(id)))||!!_crMkOf(id)||(S._crRows||[]).some(x=>x&&String(x.entry_id)===String(id));}
function _sr3aCareHtml(e){
  if(S._sr3aCareOff||!e||!e.customerId||!_editOk('care'))return'';
  return _sr3aCareSent(e.id)?`<span class="sr3a-sent">${_artIcon('check',12)} ${esc(t('sr3aCareSent'))}</span>`
    :`<button type="button" class="btn-sm btn-muted sr3a-care" aria-label="${esc(t('sr3aCare')+' · '+(e.name||''))}" data-on-click="${_on('_sr3aCare',String(e.id))}">${_artIcon('hand',13)} ${esc(t('sr3aCare'))}</button>`;
}
async function _sr3aCare(id){
  const e=_qGet(id),s=_sr2Sess();if(!e||!s||S._sr3aCB||!sb)return;
  const x=_sr2RateData(_sr2Rows(s.id)).low.find(y=>y.e.id===e.id),note=[t('sr2Title')+' '+_sr2Day(s),...(x?x.said:[])].join(' · ').slice(0,1900);
  S._sr3aCB=true;let r;
  try{r=await sb.rpc('staff_care_open',{p_customer:String(e.customerId),p_entry:String(e.id),p_source:'manual',p_note:note});}catch(err){r={error:err};}
  S._sr3aCB=false;
  if(r&&r.error&&_rpcAbsent(r.error)){S._sr3aCareOff=true;_sr2Paint();return;}
  if(_writeErr(r,'care open'))return;
  (S._sr3aCare||(S._sr3aCare=new Set())).add(String(e.id));
  logAction(_lgw(()=>`${t('sr3aCareSent')}: ${e.name||''}`));
  try{_crCount(true);}catch(_){}
  _sr2Paint();
}
// The ride's incidents (booking_incidents of this session), each opening the desk's incident sheet.
function _sr3aIncHtml(s,rows,card){
  _incNeed('session_id',s.id,12e4);if(_inc().miss)return'';
  const L=_incRows('session_id',s.id),add=_editOk('queue')&&_incV2()?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_sr3aIncNew',String(s.id))}">${_artIcon('warn',13)} ${esc(t('incdMenu'))}</button>`:'';if(!L.length&&!add)return'';
  return card('sr3a-incs',t('incdTitle'),`${L.length?`<ul class="sr2-ul">${L.map(r=>{const e=_qGet(r.booking_id);
    return`<li class="sr2-li"><button type="button" class="sr3a-inc-b" data-on-click="${r.booking_id==null?_on('_sr3aIncNew',String(s.id)):_on('_sr3aIncView',String(r.booking_id))}"><span class="sr2-li-m"><b>${esc(t(_own(BKI_K,r.kind)?BKI_K[r.kind]:'incdOther'))}</b><span class="sr2-dim">${esc(((e&&e.name)||r.rider_name||'—')+' · '+fmtStamp(r.happened_at))}</span>${r.note?`<span class="sr2-said">${esc(r.note)}</span>`:''}</span>${_sr2Chev()}</button></li>`;}).join('')}</ul>`:''}${add}`,` ${_sr2Num(L.length)}`);
}
// The day in a picture to share (a PNG drawn here, no names): the share sheet where the browser takes a file, else a download.
function _sr3aSum(s,rows){
  const ap=rows.filter(_sr2Appr),ins=ap.filter(_sr2In),mem=ins.filter(_isSatMember).length,kmOn=!!(parseSlots(s.bike_slots)||{})._km;
  return{n:ins.length,first:ins.filter(_sr2First).length,mem:ins.length?Math.round(mem/ins.length*100):0,rate:ap.length?Math.round(ins.length/ap.length*100):0,
    km:kmOn?ins.reduce((a,e)=>a+(_rgOk(e.rideGroup)?_rgKm(s,e.rideGroup):0),0):0};
}
function _sr3aShareHtml(s,rows){
  if(!rows.some(e=>_sr2Appr(e)&&_sr2In(e)))return'';
  return`<section class="sr2-card sr3a-sh"><button type="button" class="btn-sm btn-muted sr3a-share" data-on-click="${_on('_sr3aShare')}">${_artIcon('share',14)} ${esc(t('sr3aShare'))}</button></section>`;
}
function _sr3aDraw(s,d){
  const c=document.createElement('canvas');c.width=1080;c.height=1080;const x=c.getContext('2d');if(!x)return null;
  const rtl=_isRtl(),W=1080,P=88,F='600 {0}px system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Arabic","Noto Sans Devanagari",sans-serif',f=(px,w)=>F.replace('600',w||'600').replace('{0}',px);
  const g=x.createLinearGradient(0,0,W,W);g.addColorStop(0,'#05522a');g.addColorStop(1,'#0c7a3d');x.fillStyle=g;x.fillRect(0,0,W,W);
  x.direction=rtl?'rtl':'ltr';x.textAlign='start';x.textBaseline='alphabetic';const sx=rtl?W-P:P;
  x.fillStyle='#00e585';x.fillRect(rtl?W-P-96:P,P,96,10);
  x.fillStyle='#ffffff';x.font=f(76,'700');x.fillText(t('sr2Title'),sx,P+110);
  x.fillStyle='rgba(255,255,255,.78)';x.font=f(40,'500');x.fillText(dayLabel(s.day)+' '+shortDate(_sr2Day(s)),sx,P+170);
  const tiles=[[String(d.n),t('sr3aImgRiders')],[String(d.first),t('sr3aFirsts')],[d.mem+'%',t('sr3aImgMem')],[d.rate+'%',t('sr2ShowRate')]];
  if(d.km)tiles.push([String(d.km),t('sr3aImgKm')]);
  const cw=(W-P*2-40)/2,ch=d.km?190:230,top=P+240;
  tiles.forEach(([v,l],i)=>{
    const col=i%2,row=Math.floor(i/2),bx=rtl?W-P-cw-col*(cw+40):P+col*(cw+40),by=top+row*(ch+28),wide=d.km&&i===4,w=wide?W-P*2:cw,bx2=wide?P:bx;
    x.fillStyle='rgba(255,255,255,.1)';if(x.roundRect){x.beginPath();x.roundRect(bx2,by,w,ch,28);x.fill();}else x.fillRect(bx2,by,w,ch);
    const tx=rtl?bx2+w-36:bx2+36;
    x.fillStyle='#ffffff';x.font=f(ch>200?104:92,'700');x.direction='ltr';x.textAlign=rtl?'right':'left';x.fillText(v,tx,by+(ch>200?130:112));
    x.direction=rtl?'rtl':'ltr';x.textAlign='start';x.fillStyle='rgba(255,255,255,.82)';x.font=f(34,'500');x.fillText(l,tx,by+ch-36,w-72);
  });
  x.fillStyle='#00e585';x.font=f(40,'700');x.direction='ltr';x.textAlign=rtl?'left':'right';x.fillText('MicroMobility',rtl?P:W-P,W-P+10);
  return c;
}
function _sr3aShare(){
  const s=_sr2Sess();if(!s)return;
  const c=_sr3aDraw(s,_sr3aSum(s,_sr2Rows(s.id)));if(!c)return;
  const url=c.toDataURL('image/png'),name=`saturday-ride-${_sr2Day(s)}.png`;
  try{ // straight from the tap (no await before share): the picture as a file
    const bin=atob(url.split(',')[1]),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
    const f=typeof File==='function'?new File([u8],name,{type:'image/png'}):null;
    if(f&&navigator.share&&navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f]}).catch(()=>{});return;}
  }catch(_){}
  const a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';document.body.appendChild(a);a.click();setTimeout(()=>a.remove(),1000);
}
// ── The Saturday ride's Requests, round two (sr3, the owner's picks of 2026-12-13): the turnout target, the requests' own
// filters (kept on the device), the same person twice, and the last ride's desk note.
// The extras (staff_sat_req_extras, 20261213200000): the ride's turnout target, shared between staff devices, and each
// rider's latest desk note from an earlier Saturday ride. Read once per ride, on Refresh and after ten minutes; a database
// without the function shows neither and says nothing.
function _sr3rLoad(sid,force){
  const c=S._sr3r&&S._sr3r.sid===sid?S._sr3r:null;
  if(!sb||S._sr3rOff||(c&&(c.busy||(!force&&Date.now()-c.at<6e5))))return;
  const cur=S._sr3r={sid,t:c?c.t:null,by:c?c.by:null,busy:true,at:Date.now()};
  Promise.resolve(sb.rpc('staff_sat_req_extras',{p_session:sid})).then(({data,error})=>{
    if(S._sr3r!==cur)return;cur.busy=false;
    if(error){if(_rpcAbsent(error))S._sr3rOff=true;else cur.at=Date.now()-54e4;return;}
    const d=data&&typeof data==='object'?data:{},tg=Number(d.t);
    cur.t=d.t!=null&&Number.isFinite(tg)&&tg>0?Math.round(tg):null;
    cur.by=new Map((Array.isArray(d.n)?d.n:[]).filter(r=>r&&r.c&&r.n).map(r=>[String(r.c),{d:String(r.d||'').slice(0,10),n:String(r.n)}]));
    _sr2Paint();
  },()=>{if(S._sr3r===cur){cur.busy=false;cur.at=Date.now()-54e4;}});
}
function _sr3rX(sid){const c=S._sr3r;return c&&c.sid===sid&&c.by?c:null;}
// n1 The turnout target: how many approvals more reach it, each at the show rate the pending requests have on average
// (_sr2Rate; none pending: 0.6). Past it, how many over. It never blocks.
function _sr3rNeed(rows,d){
  const p=rows.filter(e=>_sr2Req(e)==='p'&&(e.status==='waiting'||e.status==='waitlist')),avg=p.length?p.reduce((a,e)=>a+_sr2Rate(e),0)/p.length:0.6;
  return Math.max(1,Math.ceil(d/Math.max(0.2,avg)));
}
function _sr3rTgtHtml(s,rows,ex){
  const c=_sr3rX(s.id);if(!c)return'';
  const ed=_sr2Ed(),tg=c.t;
  if(!tg)return ed?`<button type="button" class="sr3r-tgt sr3r-tgt-set" aria-haspopup="dialog" data-on-click="${_on('_sr3rTgtEdit')}">${_artIcon('flag',12)} ${esc(t('sr3rTgtSet'))}</button>`:'';
  const d=tg-ex,txt=d>0?esc(t('sr3rTgtNeed')).replace('{0}',_sr2Num(_sr3rNeed(rows,d))).replace('{1}',_sr2Num(tg))
    :d<0?esc(t('sr3rTgtOver')).replace('{0}',_sr2Num(-d)).replace('{1}',_sr2Num(tg)):esc(t('sr3rTgtOn')).replace('{0}',_sr2Num(tg));
  const cls=`sr3r-tgt${d<0?' over':d===0?' on':''}`,inner=`${_artIcon('flag',12)} <span class="sr3r-tgt-t">${txt}</span>`;
  return ed?`<button type="button" class="${cls}" aria-haspopup="dialog" title="${esc(t('sr3rTgtEdit'))}" data-on-click="${_on('_sr3rTgtEdit')}">${inner}</button>`:`<span class="${cls}">${inner}</span>`;
}
async function _sr3rTgtEdit(){
  const s=_sr2Sess(),c=s&&_sr3rX(s.id);if(!s||!c||!_sr2Ed()||!sb)return;
  const v=await promptDialog({title:t('sr3rTgtTitle'),body:t('sr3rTgtHint'),value:c.t||'',numeric:true});
  if(v==null)return;
  const raw=String(v).trim(),n=raw?Number(raw):0;
  if(!Number.isInteger(n)||n<0||n>2000){toast(t('sr3rTgtBad'),'error');return;}
  const res=await sb.rpc('staff_sat_target_set',{p_session:s.id,p_target:n||null});
  if(res&&res.error&&_rpcAbsent(res.error)){S._sr3rOff=true;_sr2Paint();return;}
  if(_writeErr(res,'turnout target'))return;
  if(S._sr3r&&S._sr3r.sid===s.id)S._sr3r.t=n||null;
  _sr2Paint();
}
// n2 The requests' own filters (behind the Filters button, with the section's own), and every filter of the section kept
// on this device (cq_sr3r_f) as the Morning lane is.
const SR3R_FK=['mem','bike','grp','first','code','sr3rTy','sr3rSz','sr3rLast','sr3rMiss'],SR3R_FB=['first','code','sr3rLast','sr3rMiss'],SR3R_SZ=['XS','S','M','L','XL'];
function _sr3rFLoad(o){
  try{const v=JSON.parse(localStorage.getItem('cq_sr3r_f')||'null');if(v&&typeof v==='object')SR3R_FK.forEach(k=>{if(_own(v,k))o[k]=SR3R_FB.includes(k)?!!v[k]:String(v[k]||'');});}catch(_){}
  return o;
}
function _sr3rFSave(){
  const st=S._sr2;if(!st)return;const o={};SR3R_FK.forEach(k=>{if(st[k])o[k]=st[k];});
  const j=JSON.stringify(o);if(S._sr3rFJ===j)return;S._sr3rFJ=j;
  try{if(j==='{}')localStorage.removeItem('cq_sr3r_f');else localStorage.setItem('cq_sr3r_f',j);}catch(_){}
}
function _sr3rFHtml(stage,sel,chk){
  if(stage!=='requests')return'';
  return sel('sr3rTy','sr3rFType',[['',t('filterAll')]].concat(SR2_ADULT.concat(['Any']).map(x=>[x,typeLabel(x)])))
    +sel('sr3rSz','sr3rFSize',[['',t('filterAll')]].concat(SR3R_SZ.map(z=>[z,z])))
    +chk('sr3rLast','sr3rFLast')+chk('sr3rMiss','sr3rFMiss');
}
function _sr3rPrev(s){const d=_sr2Day(s);return _sr2Rides().filter(x=>_sr2Day(x)<d).sort((a,b)=>_sr2Day(b).localeCompare(_sr2Day(a)))[0]||null;}
// Rode on the Saturday ride before this one: the record's last ride is its date, or this device holds the check-in.
function _sr3rRodePrev(e,p){
  if(!p||!e.customerId)return false;
  const r=_sr2Rec(e);if(r&&r.last===_sr2Day(p))return true;
  return _sr2Rows(p.id).some(x=>x.customerId===e.customerId&&_sr2In(x));
}
function _sr3rFilter(L,s){
  const st=_sr2S();
  if(st.sr3rMiss)L=L.filter(e=>{const r=_sr2Rec(e);return !!r&&r.missed5>=2;});
  if(st.sr3rLast){const p=_sr3rPrev(s);L=L.filter(e=>_sr3rRodePrev(e,p));}
  if(st.sr3rTy)L=L.filter(e=>(e.typePreference||'Any')===st.sr3rTy);
  if(st.sr3rSz)L=L.filter(e=>_sr2Size(e)===st.sr3rSz);
  return L;
}
// n3 The same person twice: requests on the ride that share a phone number (its last digits, without 00 / 966 / 0) or a
// full name (two words or more; case and spaces aside, Arabic and Latin as they are). Riders added together as one group
// are not marked.
function _sr3rPh(v){const d=String(v||'').replace(/\D/g,'').replace(/^00/,'').replace(/^966/,'').replace(/^0+/,'');return d.length>=8?d:'';}
function _sr3rNm(v){const n=String(v||'').toLowerCase().replace(/\s+/g,' ').trim();return n.includes(' ')?n:'';}
function _sr3rDupScan(s,all){
  const L=all.filter(e=>e.status!=='noshow'&&(e.status!=='cancelled'||e.approval==='rejected')),m=new Map(),by={};
  L.forEach(e=>{[['ph',_sr3rPh(e.phone)],['nm',_sr3rNm(e.name)]].forEach(([w,k])=>{if(k)(by[w+'|'+k]=by[w+'|'+k]||[]).push(e);});});
  Object.keys(by).forEach(k=>{
    const g=by[k],w=k.slice(0,2);if(g.length<2)return;
    g.forEach(a=>g.forEach(b=>{
      if(a===b||(a.groupId&&a.groupId===b.groupId))return;
      const o=m.get(a.id)||[];m.set(a.id,o);const x=o.find(y=>y.id===b.id);if(x){if(!x.why.includes(w))x.why.push(w);}else o.push({id:b.id,why:[w]});
    }));
  });
  S._sr3rD={sid:s.id,m};
}
function _sr3rDupOf(e){const c=S._sr3rD;return c&&e&&c.sid===e.sessionId?(c.m.get(e.id)||[]).filter(x=>_qGet(x.id)):[];}
function _sr3rDupMk(e){
  const o=_sr3rDupOf(e);if(!o.length)return'';
  const lbl=t('sr3rDup')+' · '+o.map(x=>_qGet(x.id).name||'—').join(', ');
  return`<button type="button" class="sr2-mk sr3r-dup" aria-haspopup="dialog" aria-label="${esc(lbl)}" title="${esc(lbl)}" data-on-click="${_on('_sr3rDupOpen',e.id)}">${_artIcon('people',11)} ${esc(t('sr3rDupShort'))}</button>`;
}
function _sr3rDupClose(){closeConfirm();}
function _sr3rDupOpen(id){
  const e=_qGet(id),o=_sr3rDupOf(e),m=document.getElementById('confirm-modal');if(!e||!o.length||!m)return;
  const card=x=>{
    const f=_qGet(x.id),r=_sr2Rec(f),sz=_sr2Size(f),ph=f.phone||'';
    const sub=[esc(_sr2BikeTxt(f))+(sz?' '+esc(sz):''),f.height?`${_sr2Num(f.height)} ${esc(t('cmUnit'))}`:'',_rgOk(f.rideGroup)?esc(_rgName(f.rideGroup)):''].filter(Boolean).join('<span class="sr2-dot" aria-hidden="true">·</span>');
    const inList=!!document.querySelector(`#sr2-list .sr2-row[data-id="${CSS.escape(String(f.id))}"]`);
    return`<div class="sr3r-dp ${_isSatMember(f)?'sr2-mem':'sr2-non'}" role="listitem"><span class="sr2-edge" role="img" aria-label="${esc(t(_isSatMember(f)?'sr2Member':'sr2NonMember'))}"></span><div class="sr3r-dp-m">
      <div class="sr3r-dp-h"><b>${esc(f.name||'—')}</b> ${_sr2Num('#'+(f.queueNum??''))} ${_sr2StateHtml(f,'requests')}</div>
      <div class="sr3r-dp-why">${x.why.map(w=>`<span class="sr2-mk sr3r-dup">${esc(t(w==='ph'?'sr3rDupPh':'sr3rDupNm'))}</span>`).join('')}${_sr2First(f)?`<span class="sr2-mk sr2-mk-first">${esc(t('n6cFirstChip'))}</span>`:''}</div>
      <div class="sr2-dim">${sub}</div>${ph?`<div class="sr2-dim"><bdi dir="ltr">${esc(ph)}</bdi></div>`:''}${f.registeredAt?`<div class="sr2-dim">${esc(fmtStamp(f.registeredAt))}</div>`:''}
      ${r?`<div class="sr2-dec-rec">${_sr2RecHtml(f)}</div>`:''}
      ${inList?`<button type="button" class="btn-sm btn-muted sr3r-dp-go" data-on-click="${_on('_sr3rDupGo',f.id)}">${esc(t('sr3rDupShow'))}</button>`:''}</div></div>`;
  };
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly',_EV,_EL,'_sr3rDupClose')}"><div class="modal-box sr2-pop sr3r-pop" role="dialog" aria-modal="true" aria-labelledby="sr3r-dp-t">
    <div class="modal-title" id="sr3r-dp-t">${esc(t('sr3rDupTitle'))} · ${esc(e.name||'—')}</div>
    <div class="sr3r-dp-list" role="list">${o.map(card).join('')}</div>
    <div class="modal-footer"><button type="button" class="btn-secondary" data-on-click="${_on('_sr3rDupClose')}">${esc(t('closeBtn'))}</button></div></div></div>`;
}
// "Show in the list": the other request selected and opened in the list, as a tap on its row does.
function _sr3rDupGo(id){
  closeConfirm();
  const st=_sr2S(),was=[st.sel,st.open].filter(x=>x&&x!==id);st.sel=id;st.open=id;
  was.forEach(_sr2RowRedraw);_sr2RowRedraw(id);_sr2DecPaint();
  const el=document.querySelector(`#sr2-list .sr2-row[data-id="${CSS.escape(String(id))}"]`);if(el&&el.scrollIntoView)try{el.scrollIntoView({block:'center'});}catch(_){}
}
// n4 The last ride's desk note: the latest note staff wrote on the rider's booking of an earlier Saturday ride, with that
// ride's date, on their request and their Morning row. Read only here.
function _sr3rNoteHtml(e,stage){
  if(stage!=='requests'&&stage!=='morning')return'';
  const c=_sr3rX(e.sessionId),x=c&&e.customerId?c.by.get(String(e.customerId)):null;if(!x)return'';
  const lbl=t('sr3rNoteFrom').replace('{0}',x.d?shortDate(x.d):'');
  return`<div class="sr3r-note" title="${esc(lbl+': '+x.n)}">${_artIcon('note',11)} <span class="sr3r-note-d">${esc(lbl)}</span> <bdi>${esc(x.n)}</bdi></div>`;
}
// ── The Saturday ride, round two (sr3p, the owner's picks 2026-12-13): ride leads per group, the group balance, and bikes
// set aside the evening before. Migration 20261213210000: sat_ride_leads read and written only through staff_sr3p_leads /
// staff_sr3p_set_leads (riders never see it), and staff_sr3p_set_aside, which holds a fleet bike on a waiting booking the
// way the desk's Reserve bike does (assigned_bike_id; staff_checkin claims it at check-in). A database without
// staff_sr3p_leads shows none of the three, and says nothing. The riders-per-lead number is Settings > Business
// (sat_riders_per_lead, default 15): it warns, never blocks.
function _sr3pS(){return S._sr3p||(S._sr3p={sid:'',busy:false,at:0,tk:0,d:null,off:false,mine:{},pk:null,ab:null});}
function _sr3pLoad(sid,force){
  const c=_sr3pS();if(!sb||c.off||!sid)return;
  if(c.sid===sid&&(c.busy||(!force&&Date.now()-c.at<3e5)))return c.busy?c.pr:undefined;
  if(c.sid!==sid){c.sid=sid;c.d=null;}
  c.busy=true;const tk=++c.tk;
  return c.pr=Promise.resolve(sb.rpc('staff_sr3p_leads',{p_session:sid})).then(({data,error})=>{
    if(c.tk!==tk)return;c.busy=false;c.at=Date.now();
    if(error){if(_rpcAbsent(error))c.off=true;else c.at-=27e4;return;}
    const d=data&&typeof data==='object'?data:{};
    c.d={me:String(d.me||''),leads:(Array.isArray(d.leads)?d.leads:[]).filter(x=>x&&_rgOk(x.g)).map(x=>({g:x.g,u:x.u?String(x.u):'',c:x.c?String(x.c):'',n:String(x.n||'')})),
      staff:(Array.isArray(d.staff)?d.staff:[]).filter(x=>x&&x.u).map(x=>({u:String(x.u),n:String(x.n||'')}))};
    _sr2Paint();
  },()=>{if(c.tk===tk){c.busy=false;c.at=Date.now()-27e4;}});
}
function _sr3pD(sid){const c=_sr3pS();return !c.off&&c.sid===sid&&c.d?c.d:null;}
function _sr3pLeads(sid,g){const d=_sr3pD(sid);return d?d.leads.filter(x=>x.g===g):[];}
function _sr3pN(){return _bizN('sat_riders_per_lead',15,1,100);}
// ── "My group / All": a staff account that leads a group on this ride opens List and Morning on it ──
function _sr3pMyGroups(sid){const d=_sr3pD(sid);return d&&d.me?RIDE_GROUPS.filter(g=>d.leads.some(x=>x.g===g&&x.u===d.me)):[];}
function _sr3pMineOn(sid){if(!_sr3pMyGroups(sid).length)return false;const v=_sr3pS().mine[sid];return v===undefined?true:!!v;}
function _sr3pMineSet(v){const s=_sr2Sess();if(!s)return;_sr3pS().mine[s.id]=!!v;_sr2Paint();}
function _sr3pMine(s,stage,L){
  if((stage!=='list'&&stage!=='morning')||!_sr3pMineOn(s.id))return L;
  const m=_sr3pMyGroups(s.id);return L.filter(e=>m.includes(_sr2Choice(e).rg||e.rideGroup));
}
function _sr3pMineHtml(s,stage){
  if(stage!=='list'&&stage!=='morning')return'';const m=_sr3pMyGroups(s.id);if(!m.length)return'';const on=_sr3pMineOn(s.id);
  const b=(v,l)=>`<button type="button" class="filter-pill${on===v?' active':''}" aria-pressed="${on===v}" data-on-click="${_on('_sr3pMineSet',v)}">${esc(l)}</button>`;
  return`<div class="filter-pills sr3p-mine" role="group" aria-label="${esc(t('sr3pMyGroup'))}">${b(true,t('sr3pMyGroup')+' · '+m.map(_rgShort).join(' / '))}${b(false,t('filterAll'))}</div>`;
}
// ── Ride leads and the group balance (a card on Requests and List) ──
function _sr3pBal(s,rows,g){
  const n=rows.filter(e=>_sr2Appr(e)&&e.status!=='noshow'&&e.rideGroup===g).length,l=_sr3pLeads(s.id,g).length,per=_sr3pN();
  return{n,l,over:n>0&&(l===0||n>l*per)};
}
function _sr3pLeadIc(x){return _artIcon(x.u?'shield':x.c?'person':'pencil',12);}
function _sr3pCardHtml(s,stage,rows,card){
  if(!_sr3pD(s.id)||(stage!=='requests'&&stage!=='list'))return'';
  const ed=_sr2Ed(),per=_sr3pN();
  const li=RIDE_GROUPS.map(g=>{
    const b=_sr3pBal(s,rows,g),L=_sr3pLeads(s.id,g);
    return`<li class="sr2-li sr3p-g${b.over?' sr3p-over':''}"><span class="sr2-li-m"><b>${esc(_rgName(g))}</b>
      <span class="sr3p-ld">${L.length?L.map(x=>`<span class="sr3p-chip">${_sr3pLeadIc(x)} <bdi>${esc(x.n)}</bdi></span>`).join(''):`<span class="sr2-dim">${esc(t('sr3pNoLead'))}</span>`}</span>
      <span class="sr3p-bal">${esc(_tnk('cntRiders',b.n)).replace('{0}',_sr2Num(b.n))} · ${esc(_tnk('cntLeads',b.l)).replace('{0}',_sr2Num(b.l))}${b.over?` <span class="sr3p-warn" role="status">${_artIcon('warn',12)} ${esc(_tnk(b.l?'sr3pOver':'sr3pNoLeadW',per).replace('{0}',String(per)))}</span>`:''}</span></span>
      ${ed?`<button type="button" class="btn-sm btn-muted sr3p-edit" aria-haspopup="dialog" aria-label="${esc(t('sr3pEdit')+' · '+_rgName(g))}" data-on-click="${_on('_sr3pPickOpen',g)}">${esc(t('sr3pEdit'))}</button>`:''}</li>`;
  }).join('');
  return card('sr3p-card-leads',t('sr3pLeads'),`<ul class="sr2-ul">${li}</ul>`);
}
// The pick: a staff account, any rider's account (the riders this ride marked as ride lead first), or a typed name.
// Every add and remove is saved at once (staff_sr3p_set_leads, the group's whole list).
function _sr3pPickOpen(g){if(!_sr2Ed()||!_rgOk(g))return;const s=_sr2Sess();if(!s||!_sr3pD(s.id))return;
  // The group's leads are read again before the first add or remove (full review 2026-12-22): every save sends the whole
  // list, and one built on a copy up to five minutes old dropped the lead another staff member had just added.
  const c=_sr3pS(),p=c.pk={g,tab:'staff',q:'',nm:'',busy:true,err:'',list:_sr3pLeads(s.id,g).map(x=>({...x}))};p.base=p.list.slice();_sr3pPickPaint(true);
  Promise.resolve(_sr3pLoad(s.id,true)).catch(()=>{}).then(()=>{if(c.pk!==p)return;p.busy=false;p.list=_sr3pLeads(s.id,g).map(x=>({...x}));p.base=p.list.slice();_sr3pPickPaint();});}
function _sr3pPickClose(){_sr3pS().pk=null;closeConfirm();}
function _sr3pPickRows(){
  const c=_sr3pS(),p=c.pk,s=_sr2Sess(),d=s&&_sr3pD(s.id);if(!p||!d)return'';
  const has=x=>p.list.some(y=>(x.u&&y.u===x.u)||(x.c&&y.c===x.c));
  const row=(x,sub,mark)=>`<button type="button" class="sr2-pop-row sr3p-pick"${p.busy||has(x)?' disabled':''} data-on-click="${_on('_sr3pAdd',x.u||'',x.c||'',x.n)}"><span class="sr2-pop-m"><b dir="auto">${esc(x.n||'—')}</b>${mark?`<span class="sr2-mk sr3p-mk-lead">${_artIcon('flag',11)} ${esc(t('leadChip'))}</span>`:''}${sub?`<span class="sr2-pop-s">${sub}</span>`:''}</span></button>`; // sub: ready markup (the phone, as the walk-in's list draws it)
  if(p.tab==='staff')return d.staff.map(x=>row({u:x.u,n:x.n},'',false)).join('')||`<div class="sr2-dim">${esc(t('commAddNoMatch'))}</div>`;
  if(p.tab==='rider'){
    const q=String(p.q||'').trim(),led=_sr2Rows(s.id).filter(e=>e.ledAt&&e.customerId&&e.status!=='cancelled');
    const ledIds=new Set(led.map(e=>String(e.customerId)));
    if(q.length<2)return led.map(e=>row({c:String(e.customerId),n:e.name||''},'',true)).join('')||`<div class="sr2-dim">${esc(t('sr2WalkPick'))}</div>`;
    return(S.customers||[]).filter(x=>_dkXAcctHit(x,q)).slice(0,12).map(x=>row({c:String(x.id),n:x.name||''},x.phone?`<bdi dir="ltr">${_piiTxt('phone',fmtPhone(x.phone),x.id,'')}</bdi>`:'',ledIds.has(String(x.id)))).join('')||`<div class="sr2-dim">${esc(t('commAddNoMatch'))}</div>`;
  }
  return'';
}
function _sr3pPickPaint(first){
  const c=_sr3pS(),p=c.pk,m=document.getElementById('confirm-modal');if(!p||!m)return;
  const tb=(k,l)=>`<button type="button" class="sr2-opt${p.tab===k?' active':''}" aria-pressed="${p.tab===k}" data-on-click="${_on('_sr3pTab',k)}">${esc(t(l))}</button>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly',_EV,_EL,'_sr3pPickClose')}"><div class="modal-box sr2-pop sr3p-pop" role="dialog" aria-modal="true" aria-labelledby="sr3p-pk-t">
    <div class="modal-title" id="sr3p-pk-t">${esc(t('sr3pLeads'))} · ${esc(_rgName(p.g))}</div>
    <ul class="sr3p-cur" aria-label="${esc(t('sr3pLeads'))}">${p.list.map((x,i)=>`<li class="sr3p-cur-li"><span class="sr3p-chip">${_sr3pLeadIc(x)} <bdi>${esc(x.n)}</bdi></span><button type="button" class="btn-sm btn-muted sr3p-rm"${p.busy?' disabled':''} aria-label="${esc(t('sr3pRemove')+' · '+x.n)}" data-on-click="${_on('_sr3pRm',i)}">${esc(t('sr3pRemove'))}</button></li>`).join('')||`<li class="sr2-dim">${esc(t('sr3pNoLead'))}</li>`}</ul>
    <div class="sr2-pop-f"><span class="sr2-seg" role="group" aria-label="${esc(t('sr3pAddBy'))}">${tb('staff','sr3pStaff')}${tb('rider','sr3pRider')}${tb('name','sr3pName')}</span></div>
    ${p.tab==='rider'?`<div class="form-group"><label for="sr3p-q">${esc(t('sr2WalkSearch'))}</label><input id="sr3p-q" type="search" autocomplete="off" value="${esc(p.q)}" data-on-input="${_on('_sr3pQ',_P('value'))}"></div>`:''}
    ${p.tab==='name'?`<div class="form-group sr3p-nm"><label for="sr3p-nm">${esc(t('sr3pName'))}</label><input id="sr3p-nm" type="text" maxlength="80" autocomplete="off" value="${esc(p.nm)}" data-on-input="${_on('_sr3pNm',_P('value'))}"><button type="button" class="btn-sm btn-green sr3p-add"${p.busy?' disabled':''} data-on-click="${_on('_sr3pAddName')}">${esc(t('sr3pAdd'))}</button></div>`
      :`<div class="sr2-pop-list" id="sr3p-rows" role="list">${_sr3pPickRows()}</div>`}
    <div role="alert" class="sr2-pop-err">${esc(p.err||'')}</div>
    <div class="modal-footer"><button type="button" class="btn-secondary" data-on-click="${_on('_sr3pPickClose')}">${esc(t('closeBtn'))}</button></div></div></div>`;
  if(first)setTimeout(()=>{const b=m.querySelector('.sr2-opt.active');if(b)try{b.focus();}catch(_){}},60);
}
function _sr3pTab(k){const p=_sr3pS().pk;if(!p)return;p.tab=k;p.err='';_sr3pPickPaint();const i=document.getElementById(k==='name'?'sr3p-nm':'sr3p-q');if(i)try{i.focus();}catch(_){}}
function _sr3pQ(v){const p=_sr3pS().pk;if(!p)return;p.q=v;_debRender('sr3pq',()=>{const h=document.getElementById('sr3p-rows');if(h&&_sr3pS().pk)h.innerHTML=_sr3pPickRows();});}
function _sr3pNm(v){const p=_sr3pS().pk;if(p)p.nm=v;}
function _sr3pAdd(u,cid,n){const p=_sr3pS().pk;if(!p||p.busy||p.list.length>=8)return;p.list.push({g:p.g,u:u||'',c:u?'':cid||'',n:String(n||'')});_sr3pSave();}
function _sr3pAddName(){const p=_sr3pS().pk;if(!p||p.busy)return;const n=String(p.nm||'').replace(/\s+/g,' ').trim().slice(0,80);if(!n)return;p.nm='';_sr3pAdd('','',n);}
function _sr3pRm(i){const p=_sr3pS().pk;if(!p||p.busy||!p.list[i])return;p.list.splice(i,1);_sr3pSave();}
async function _sr3pSave(){
  const c=_sr3pS(),p=c.pk,s=_sr2Sess();if(!p||!s)return;
  p.busy=true;p.err='';_sr3pPickPaint();
  const arg=p.list.map(x=>x.u?{u:x.u}:x.c?{c:x.c}:{n:x.n}),args={p_session:s.id,p_group:p.g,p_leads:arg};
  // The list this one was built on goes with it (p_expected, 20261225200100): the server refuses STALE when another desk
  // changed the group meanwhile, instead of dropping the lead it added (app45-3). A database without it saves as before.
  // p.base and not the page's copy: a repaint reads that again under the open pop-up, and it then matched the server
  // while the list sent was still the old one.
  const exp=p.base.map(x=>x.u?'u:'+x.u:x.c?'c:'+x.c:'n:'+x.n);
  let r;try{r=await sb.rpc('staff_sr3p_set_leads',c.noExp?args:{...args,p_expected:exp});}catch(e){r={error:e};}
  if(!c.noExp&&r&&r.error&&_rpcAbsent(r.error)){c.noExp=true;try{r=await sb.rpc('staff_sr3p_set_leads',args);}catch(e){r={error:e};}}
  if(r&&r.error&&/^STALE/.test(String(r.error.message||''))){
    await Promise.resolve(_sr3pLoad(s.id,true)).catch(()=>{});
    if(c.pk!==p)return;p.busy=false;p.err=t('crwChanged');p.list=_sr3pLeads(s.id,p.g).map(x=>({...x}));p.base=p.list.slice();_sr3pPickPaint();return;
  }
  if(c.pk!==p)return;p.busy=false;
  if(r&&r.error){p.err=_rpcMessage(r.error);p.list=_sr3pLeads(s.id,p.g).map(x=>({...x}));p.base=p.list.slice();_sr3pPickPaint();return;}
  p.base=p.list.slice();
  const d=_sr3pD(s.id);if(d)d.leads=d.leads.filter(x=>x.g!==p.g).concat(p.list.map(x=>({...x,g:p.g})));
  logAction(_lgw(()=>`${t('sr3pLeads')} · ${_rgName(p.g)}: ${p.list.map(x=>x.n).join(', ')||'—'}`));
  _sr3pPickPaint();_sr2Paint();
}
// ── Bikes set aside the evening before (List) ──
function _sr3pBikeLbl(b){return b?(b.bike_number!=null?t('sr3pBikeN').replace('{0}',String(b.bike_number)):String(b.name||'')):'';}
// The row's bike line once one is held for a rider still expected: "Bike 23".
function _sr3pRowBike(e){if(!e||e.status!=='waiting'||_isOwnBike(e))return'';const L=getAssignedBikes(e);return L.length===1?_sr3pBikeLbl(L[0]):'';}
function _sr3pTyTxt(e){return _isOwnBike(e)?t('sr2Own'):e.typePreference&&e.typePreference!=='Any'?typeLabel(e.typePreference):t('sr2Ours');}
function _sr3pWho(s){return _sr2Rows(s.id).filter(e=>_sr2Appr(e)&&e.status==='waiting'&&!_isOwnBike(e));}
function _sr3pKid(e){return resolvedType(e)==='Kids'||(Number(e.height)>0&&bikeFit(e.height,'Road')==='Kids');}
// A fleet bike suits the rider's type (Any: an adult bike), never across the Kids line; fit: the size the chart gives.
function _sr3pTyOk(e,b){
  if((b.type==='Kids')!==_sr3pKid(e))return false;if(b.type==='Kids')return true;
  const ty=resolvedType(e),base=PREMIUM_TIERS[ty]||ty;
  return base&&base!=='Any'&&base!=='Own'?_bkIs(b,base):SR2_ADULT.includes(b.type)||b.type==='Gravel';
}
function _sr3pFit(e,b){return !(Number(e.height)>0)||_bikeFits(e,b);}
// The bikes free that evening: available, not booked for service on the day, not on a ride under way, and not held for a
// booking of that day other than the ones given (whose own bike is being chosen again).
function _sr3pFree(s,except){
  const day=_sr2Day(s),ex=new Set(except||[]),held=new Set();
  getQueue().forEach(x=>{if(ex.has(x.id))return;if(x.status==='active'||((x.status==='waiting'||x.status==='waitlist')&&_bsvDayOf(x)===day))getAssignedBikeIds(x).forEach(b=>held.add(String(b)));});
  return getBikes().filter(b=>b&&b.status==='available'&&!held.has(String(b.id))&&!_bkSvcOn(b.id,day))
    .sort((a,b)=>(Number(a.bike_number)||1e9)-(Number(b.bike_number)||1e9)||String(a.name||'').localeCompare(String(b.name||'')));
}
// The plan: every rider still without a bike, the hardest to fit first, gets the lowest-numbered free bike of their type
// and size (a carbon frame first for Road Carbon, last for anyone else). Those left: no bike set aside.
function _sr3pPlan(s){
  const need=_sr3pWho(s).filter(e=>!getAssignedBikeIds(e).length),free=_sr3pFree(s),used=new Set(),pairs=[],none=[];
  const fits=e=>{const carb=resolvedType(e)==='Road Carbon';return free.filter(b=>_sr3pTyOk(e,b)&&_sr3pFit(e,b)).sort((a,b)=>((b.frame_type==='Carbon')-(a.frame_type==='Carbon'))*(carb?1:-1));};
  need.map(e=>({e,l:fits(e)})).sort((a,b)=>a.l.length-b.l.length||(Number(a.e.queueNum)||0)-(Number(b.e.queueNum)||0)).forEach(({e,l})=>{
    const b=l.find(x=>!used.has(x.id));if(b){used.add(b.id);pairs.push({b:e.id,k:b.id});}else none.push(e);
  });
  return{pairs,none};
}
async function _sr3pSend(s,pairs){
  let r;try{r=await sb.rpc('staff_sr3p_set_aside',{p_session:s.id,p_pairs:pairs});}catch(e){r={error:e};}
  if(r&&r.error){if(_rpcAbsent(r.error))_sr3pS().off=true;toast(_rpcMessage(r.error),'error');return null;}
  const set=new Set((r&&r.data&&Array.isArray(r.data.set)?r.data.set:[]).map(String));
  pairs.forEach(p=>{if(!set.has(String(p.b)))return;getQueue().forEach(x=>{if(p.k&&x.id!==p.b&&x.sessionId===s.id&&(x.status==='waiting'||x.status==='waitlist')&&String(x.assignedBikeId||'')===String(p.k))x.assignedBikeId=null;});
    const e=_qGet(p.b);if(e){e.assignedBikeId=p.k||null;e.reserved=false;e.reservedBikeNo=null;if(p.k)e.toReserve=false;}});
  if(set.size)logAction(_lgw(()=>`${t('sr3pAside')}: ${set.size}`));
  if(set.size)Promise.resolve(_reloadRows([...set])).catch(()=>{}).then(_sr2Paint);
  // A pair the server set nothing for (the booking no longer waiting, the bike gone) is said, and the copy read again
  // (full review 2026-12-22: the pop-up closed as if saved and the log said "0").
  // (a pair that asks for what the booking already has is no refusal: the server leaves it as it is)
  set.miss=pairs.filter(p=>{if(set.has(String(p.b)))return false;const e=_qGet(p.b);return !(e&&e.status==='waiting'&&!e.reserved&&String(e.assignedBikeId||'')===String(p.k||''));}).length;
  if(set.miss){toast(t('s13BikeChanged'),'warning');await Promise.resolve(loadDataLight()).catch(()=>{});}
  return set;
}
function _sr3pAside(){
  const s=_sr2Sess();if(!s||!_sr2Ed()||!_sr3pD(s.id))return;
  const P=_sr3pPlan(s);
  if(!P.pairs.length){toast(t(P.none.length?'sr3pNoFit':'sr3pAllSet'),P.none.length?'warning':'');return;}
  confirmDialog({title:t('sr3pAside'),body:esc(_tnk('sr3pAsk',P.pairs.length).replace('{0}',String(P.pairs.length)))+(P.none.length?`<div class="sr3p-warn">${_artIcon('warn',12)} ${esc(t('sr3pNoneN').replace('{0}',String(P.none.length)))}</div>`:''),
    confirmLabel:esc(t('sr3pAside')),confirmClass:'btn-primary',onConfirm:()=>_sr3pSend(s,P.pairs).then(_sr2Paint)});
}
// One rider's bike by hand: the free bikes that fit first, then the other free bikes of their type, and No bike.
function _sr3pBikeOpen(id){const e=_qGet(id);if(!e||!_sr2Ed()||e.status!=='waiting')return;_sr3pS().ab={id,busy:false,all:false};_sr3pBikePaint();}
function _sr3pBikeClose(){_sr3pS().ab=null;closeConfirm();}
function _sr3pBikeAll(){const a=_sr3pS().ab;if(a){a.all=!a.all;_sr3pBikePaint();}}
function _sr3pBikePaint(){
  const c=_sr3pS(),a=c.ab,s=_sr2Sess(),e=a&&_qGet(a.id),m=document.getElementById('confirm-modal');if(!a||!s||!e||!m)return;
  const cur=getAssignedBikes(e)[0]||null,ty=getBikes().length?_sr3pFree(s,[e.id]).filter(b=>_sr3pTyOk(e,b)):[];
  const fit=ty.filter(b=>_sr3pFit(e,b)),rest=a.all?ty.filter(b=>!_sr3pFit(e,b)):[];
  const btn=(b,odd)=>`<button type="button" role="listitem" class="sr2-pop-row${cur&&cur.id===b.id?' on':''}"${a.busy?' disabled':''} data-on-click="${_on('_sr3pBikeSet',b.id)}"><span class="sr2-pop-m"><b>${esc(_sr3pBikeLbl(b))}</b><span class="sr2-pop-s">${esc([typeLabel(b.type),b.size,b.bike_number!=null&&b.name?b.name:''].filter(Boolean).join(' · '))}</span>${odd?`<span class="sr2-mk sr2-mk-x">${esc(t('sr3pOtherSize'))}</span>`:''}</span></button>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly',_EV,_EL,'_sr3pBikeClose')}"><div class="modal-box sr2-pop sr3p-pop" role="dialog" aria-modal="true" aria-labelledby="sr3p-ab-t">
    <div class="modal-title" id="sr3p-ab-t">${esc(e.name||'—')}</div>
    <div class="sr2-dim">${esc(_sr3pTyTxt(e))}${_sr2Size(e)?' · '+esc(_sr2Size(e)):''}${e.height?` · ${esc(String(e.height))} ${esc(t('cmUnit'))}`:''}</div>
    <div class="sr2-pop-list" role="list">${fit.map(b=>btn(b,false)).join('')}${rest.map(b=>btn(b,true)).join('')}${!fit.length&&!rest.length?`<div class="sr2-dim">${esc(t('sr3pNoFit'))}</div>`:''}</div>
    <div class="sr3p-ab-f"><button type="button" class="btn-sm btn-muted" aria-pressed="${!!a.all}" data-on-click="${_on('_sr3pBikeAll')}">${esc(t(a.all?'sr3pFitOnly':'sr3pAllSizes'))}</button>${cur?`<button type="button" class="btn-sm btn-muted"${a.busy?' disabled':''} data-on-click="${_on('_sr3pBikeSet','')}">${esc(t('sr3pNoBike'))}</button>`:''}</div>
    <div class="modal-footer"><button type="button" class="btn-secondary" data-on-click="${_on('_sr3pBikeClose')}">${esc(t('closeBtn'))}</button></div></div></div>`;
}
async function _sr3pBikeSet(k){
  const c=_sr3pS(),a=c.ab,s=_sr2Sess();if(!a||a.busy||!s)return;a.busy=true;_sr3pBikePaint();
  let set=null;
  try{set=await _sr3pSend(s,[{b:a.id,k:k||null}]);}
  finally{if(c.ab===a){if(set&&!set.miss)_sr3pBikeClose();else{a.busy=false;if(_qGet(a.id)&&_qGet(a.id).status==='waiting')_sr3pBikePaint();else _sr3pBikeClose();}}_sr2Paint();} // nothing set: the pop-up stays, on the bikes free now
}
function _sr3pAsideHtml(s,card){
  if(!_sr3pD(s.id))return'';
  const W=_sr3pWho(s),ed=_sr2Ed(),got=[],none=[];
  W.forEach(e=>{const b=getAssignedBikes(e);if(b.length===1)got.push({e,b:b[0]});else if(!b.length)none.push(e);});
  got.sort((x,y)=>(Number(x.b.bike_number)||1e9)-(Number(y.b.bike_number)||1e9));
  const chg=e=>ed?_sr2ActBtn(e,'_sr3pBikeOpen',esc(t(getAssignedBikeIds(e).length?'sr3pChange':'sr3pPick')),'btn-muted sr3p-chg'):'';
  const li=got.map(({e,b})=>`<li class="sr2-li"><span class="sr2-li-m"><b>${esc(_sr3pBikeLbl(b))}</b><span class="sr2-dim">${esc([typeLabel(b.type),b.size].filter(Boolean).join(' '))} · <bdi>${esc(e.name||'—')}</bdi></span></span>${chg(e)}</li>`).join('');
  const nl=got.length&&none.length?`<div class="sr3p-warn sr3p-none-h" role="status">${_artIcon('warn',12)} ${esc(t('sr3pNoneN').replace('{0}',String(none.length)))}</div><ul class="sr2-ul">${none.map(e=>`<li class="sr2-li"><span class="sr2-li-m"><b><bdi>${esc(e.name||'—')}</bdi></b><span class="sr2-dim">${esc(_sr3pTyTxt(e))}${_sr2Size(e)?' '+esc(_sr2Size(e)):''}</span></span>${chg(e)}</li>`).join('')}</ul>`:'';
  const act=ed&&none.length?`<button type="button" class="btn-sm btn-green sr3p-go" aria-haspopup="dialog" data-on-click="${_on('_sr3pAside')}">${_artIcon('bike',13)} ${esc(t('sr3pAside'))}</button>`:'';
  return card('sr3p-card-aside',t('sr3pAsideT'),`${act}${got.length?`<ul class="sr2-ul">${li}</ul>`:''}${nl}`,` ${_sr2Num(got.length+' / '+W.length)}`);
}
// The bike prep sheet's print: the leads per group, and the bikes set aside in bike-number order.
function _sr3pPrint(s){
  if(!_sr3pD(s.id))return'';
  const L=RIDE_GROUPS.map(g=>`<tr><th scope="row">${esc(_rgName(g))}</th><td>${_sr3pLeads(s.id,g).map(x=>esc(x.n)).join(', ')||'—'}</td></tr>`).join('');
  const W=_sr3pWho(s),got=[],none=[];W.forEach(e=>{const b=getAssignedBikes(e);if(b.length===1)got.push({e,b:b[0]});else if(!b.length)none.push(e);});
  got.sort((x,y)=>(Number(x.b.bike_number)||1e9)-(Number(y.b.bike_number)||1e9));
  return`<h2>${esc(t('sr3pLeads'))}</h2><table><tbody>${L}</tbody></table>
    ${got.length?`<h2>${esc(t('sr3pAsideT'))}</h2><table><thead><tr><th>${esc(t('colBike'))}</th><th>${esc(t('bikeTypeLabel'))}</th><th>${esc(t('colRider'))}</th><th>${esc(t('heightLabel'))}</th><th>${esc(t('colGroup'))}</th></tr></thead><tbody>${got.map(({e,b})=>`<tr><td>${esc(_sr3pBikeLbl(b))}</td><td>${esc([typeLabel(b.type),b.size].filter(Boolean).join(' '))}</td><td>${esc(e.name||'—')}</td><td>${e.height?esc(String(e.height)):''}</td><td>${esc(_rgShort(e.rideGroup))}</td></tr>`).join('')}</tbody></table>`:''}
    ${got.length&&none.length?`<h2>${esc(t('sr3pNoneN').replace('{0}',String(none.length)))}</h2><table><tbody>${none.map(e=>`<tr><td>${esc(e.name||'—')}</td><td>${esc(_sr3pTyTxt(e))}${_sr2Size(e)?' '+esc(_sr2Size(e)):''}</td></tr>`).join('')}</tbody></table>`:''}`;
}
// ── The Saturday ride, round three: the Morning stage (sr3m, 2026-12-13; migration 20261213220000) ─────────────────────
// Self check-in for members (n11): one poster code, the same every week (sat_selfci); admins set the window and the
// meeting point under Self check-in in the tools, where the poster is printed. A rider who checked themselves in reads
// "Checked in by self – give bike" (checked_in_by 'self') until staff pick the bike and the group on the row and tap
// Give bike (staff_sat_selfci_give: the type and the group, no second check-in). The group suggestion (staff_sat_groups):
// the group of the rider's last Saturday ride (intermediate from SR3M_UP rides on), else the group they booked, else
// beginners; outlined on the row's group picker, never applied without the tap. Arrivals by five minutes from the
// gathering to the start (n12). The ride kept on this device (n13, cq_sr3m_copy) for a Morning with no signal; the row
// check-ins already wait in the desk outbox, and the bar says how many. The emergency card one tap from the opened row
// (n15, the booking menu's own _runEmShow); a first-names-only account (pii_min) is offered no contact card.
const SR3M_UP=5,SR3M_KEY='cq_sr3m_copy';
function _sr3mSelf(e){return !!e&&e.status==='active'&&e.checkedInBy==='self';}
function _sr3mHLoad(sid,force){
  // As its twins (_sr3rLoad, _sr3pLoad): read again every ten minutes, and 30 s after a failed read (full review 2026-12-22:
  // one failed read left the suggestions off until Refresh); the last answer stays while it is read again.
  const h=S._sr3mH&&S._sr3mH.sid===sid?S._sr3mH:null;
  if(!sb||S._sr3mHOff||(h&&(h.busy||(!force&&Date.now()-h.at<6e5))))return;
  const me=S._sr3mH={sid,by:h?h.by:null,busy:true,at:Date.now()};
  Promise.resolve(sb.rpc('staff_sat_groups',{p_session:sid})).then(r=>{
    if(S._sr3mH!==me)return;me.busy=false;
    if(r&&r.error){if(_rpcAbsent(r.error))S._sr3mHOff=true;else me.at=Date.now()-57e4;return;}
    me.by=new Map((Array.isArray(r&&r.data)?r.data:[]).map(x=>[String(x.c),{g:x.g,n:Number(x.n)||0}]));_sr2Paint();
  },()=>{if(S._sr3mH===me){me.busy=false;me.at=Date.now()-57e4;}});
}
function _sr3mSug(e){
  const h=S._sr3mH,x=h&&h.by&&e&&e.customerId?h.by.get(String(e.customerId)):null;
  if(x&&x.n>=SR3M_UP&&x.g!=='int')return'int';
  if(x&&_rgOk(x.g))return x.g;
  return _rgOk(e&&e.rideGroup)?e.rideGroup:'beg';
}
// The group picker's button for g, outlined when it is the suggestion and not the pick.
function _sr3mSugMark(html,e,g,cur){
  if(g!==_sr3mSug(e)||cur===g)return html;
  const w=esc(t('sr3mSug'));
  return html.replace('class="sr2-opt','class="sr2-opt sr3m-sug').replace(/aria-label="([^"]*)"/,(m,a)=>`aria-label="${a} · ${w}"`).replace(/title="([^"]*)"/,(m,a)=>`title="${a} · ${w}"`);
}
function _sr3mMark(e){return _sr3mSelf(e)?`<span class="sr2-mk sr3m-mk">${esc(t('sr3mSelfGive'))}</span>`:'';}
function _sr3mGiveBtn(e){return _sr2ActBtn(e,'_sr3mGive',esc(t('sr3mGive')),'btn-green sr2-ci sr3m-give','bike');}
async function _sr3mGive(id){
  const e=_qGet(id),st=_sr2S();if(!e||!_sr2Ed()||!_editOk('queue')||!_sr3mSelf(e)||st.sr3mBusy)return;
  const c=_sr2Choice(e);
  if(!c.ty||!_rgOk(c.rg)){ // the two picks first: the row opens on them (a phone shows them in the opened row)
    st.open=id;_sr2RowRedraw(id);const b=document.querySelector(`#sr2-list .sr2-row[data-id="${CSS.escape(String(id))}"] ${c.ty?'.sr2-c-grp':'.sr2-c-bike'} .sr2-opt`);if(b)try{b.focus();}catch(_){}return;}
  if(_offlineStop(()=>_sr3mGive(id)))return;
  st.sr3mBusy=id;
  let r;try{r=await sb.rpc('staff_sat_selfci_give',{p_booking_id:id,p_type:c.ty,p_group:c.rg});}catch(x){r={error:x};}
  st.sr3mBusy='';
  const d=r&&!r.error&&r.data;
  if(d&&d.ok){Object.assign(e,{typePreference:c.ty,rideGroup:c.rg,checkedInBy:d.by||e.checkedInBy});delete st.ch[id];}
  else if(d&&d.error==='not_self')await _reloadRows([id]);
  else _writeErr(r&&r.error?r:{error:{message:t('errConnection')}},'give bike');
  _sr2Paint();
}
// ── Arrivals by the minute (n12): check-ins per five minutes from the gathering to the start, and after it ──
function _sr3mArrHtml(s,rows,card){
  const tm=_stcTm(s);if(!tm||!Number.isFinite(tm.st)||tm.st<=tm.go)return'';
  const step=3e5,n=Math.min(36,Math.ceil((tm.st-tm.go)/step)),b=new Array(n+1).fill(0);
  rows.forEach(e=>{if(!_sr2Appr(e)||!_sr2In(e))return;const at=Date.parse(e.checkedInAt||'');if(!Number.isFinite(at))return;b[at<tm.go?0:at>=tm.st?n:Math.min(n-1,Math.floor((at-tm.go)/step))]++;});
  const mx=Math.max(1,...b),now=Date.now(),ev=Math.max(1,Math.ceil(n/6)),hm=ms=>fmt12h(_ksaHm(new Date(ms).toISOString()));
  const bars=b.map((v,i)=>{if(i===n&&!v)return'';const at=tm.go+i*step,lb=i===n?t('sr3mLate'):hm(at),cur=i<n?now>=at&&now<at+step:now>=tm.st;
    return`<span class="sr3m-b${cur?' sr3m-now':''}" title="${esc(lb+' · '+v)}"><b class="sr3m-bv">${v?_sr2Num(v):''}</b><span class="sr3m-bt"><i class="sr3m-bi" data-cssv="${_cssv({'--h':Math.round(v/mx*100)+'%'})}"></i></span><span class="sr3m-bl">${i===n||i%ev===0?esc(lb):''}</span></span>`;}).join('');
  const sum=b.map((v,i)=>i===n&&!v?'':(i===n?t('sr3mLate'):hm(tm.go+i*step))+' '+v).filter(Boolean).join(', ');
  return card('sr3m-card-arr',t('sr3mArr'),`<div class="sr3m-arr" role="img" aria-label="${esc(t('sr3mArr')+': '+sum)}">${bars}</div>`);
}
// ── No signal (n13): the ride kept on this device, and the changes waiting to send ──
function _sr3mSendHtml(rows){
  const q=typeof _DQ!=='undefined'&&Array.isArray(_DQ)?_DQ:[];if(!q.length)return'';
  const ids=new Set(rows.map(e=>e.id)),n=q.filter(o=>ids.has(o.bid)||(o.ids||[]).some(i=>ids.has(i))).length;
  return n?`<span class="sr3m-send" role="status">${_artIcon('clock',12)} ${esc(t('sr3mSend').replace('{0}',String(n)))}</span>`:'';
}
function _sr3mSave(s,rows){
  try{
    if(_sr2Day(s)<todayStr())return;
    const fp=s.id+'|'+rows.map(e=>e.id+e.status+(e.checkedInAt||'')+(e.rideGroup||'')+(e.typePreference||'')+(e.approval||'')).join(',');
    if(S._sr3mFp===fp)return;
    let L=[];try{L=JSON.parse(localStorage.getItem(SR3M_KEY)||'[]');}catch(_){}
    if(!Array.isArray(L))L=[];
    L=[{sid:s.id,at:Date.now(),ses:s,q:rows}].concat(L.filter(x=>x&&x.sid!==s.id&&x.ses&&_sr2Day(x.ses)>=todayStr())).slice(0,2);
    localStorage.setItem(SR3M_KEY,JSON.stringify(L));S._sr3mFp=fp;
  }catch(_){}
}
// With no network (or only the boot copy), the kept rides are laid in where this device holds nothing of them.
function _sr3mRestore(){
  if(S.dataLoaded&&!S._cacheOnly&&!_isOffline())return;
  let L;try{L=JSON.parse(localStorage.getItem(SR3M_KEY)||'[]');}catch(_){return;}
  if(!Array.isArray(L)||!L.length)return;
  if(!S.dataLoaded){S.queue=[];S.sessions=[];S.bikes=S.bikes||[];S.dataLoaded=true;S._cacheOnly=true;}
  for(const x of L){
    if(!x||!x.ses||!x.ses.id||!Array.isArray(x.q))continue;
    if(!_sessGet(x.ses.id))S.sessions=[...(S.sessions||[]),x.ses];
    const have=new Set(getQueue().map(e=>e.id)),add=x.q.filter(e=>e&&e.id&&!have.has(e.id));
    if(add.length)S.queue=[...getQueue(),...add];
  }
}
// ── The emergency card (n15) ──
function _sr3mEmBtn(e){
  if(S._piiMin||!e.customerId)return'';
  return`<button type="button" class="btn-sm btn-muted sr3m-em" aria-haspopup="dialog" aria-label="${esc(t('emTitle')+' · '+_rowWho(e))}" data-on-click="${_on('_sr3mEm',e.id)}">${_artIcon('phone',13)} ${esc(t('emTitle'))}</button>`;
}
function _sr3mEm(id){const e=_qGet(id);if(e&&e.customerId&&!S._piiMin)_runEmShow(e.customerId);}
// ── Self check-in's settings and poster (admins) ──
async function _sr3mCfgOpen(){
  if(!isAdmin())return;
  S._sr3mC={busy:true,err:'',v:null};_sr3mCfgPaint(true);
  let r;try{r=await sb.rpc('staff_sat_selfci_cfg');}catch(x){r={error:x};}
  const c=S._sr3mC;if(!c)return;c.busy=false;
  const d=r&&!r.error&&r.data;
  if(d&&d.code)c.v={code:String(d.code),f:d.f||'05:30',t:d.t||'06:45',lat:d.lat==null?'':String(d.lat),lng:d.lng==null?'':String(d.lng),r:String(d.r||500)};
  else if(r&&r.error&&_rpcAbsent(r.error)){S._sr3mCOff=true;_sr3mCfgClose();_sr2Paint();return;}
  else c.err=t('errConnection');
  _sr3mCfgPaint();
}
function _sr3mCfgClose(){S._sr3mC=null;closeConfirm();}
function _sr3mCfgPaint(first){
  const c=S._sr3mC,m=document.getElementById('confirm-modal');if(!c||!m)return;
  const ride=_sr2Sess(),own=_ciwOf(ride); // the ride on screen keeps its own times whatever is set here (2026-12-25)
  const v=c.v,f=(id,k,lbl,type,x)=>`<div class="form-group sr3m-f"><label for="sr3m-${id}">${esc(t(lbl))}</label><input id="sr3m-${id}" type="${type}" value="${esc(v?v[k]:'')}"${x||''} data-on-input="${_on('_sr3mCfgSet',k,_P('value'))}"></div>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly',_EV,_EL,'_sr3mCfgClose')}"><div class="modal-box sr2-pop sr3m-pop" role="dialog" aria-modal="true" aria-labelledby="sr3m-cfg-t">
    <div class="modal-title" id="sr3m-cfg-t">${esc(t('sr3mSelfCfg'))}</div>
    ${!v?`<div class="sr2-dim" role="status">${esc(c.err||t('loadingLabel')+'…')}</div>`:`<div class="sr3m-row">${f('f','f','sr3mFrom','time')}${f('t','t','sr3mTo','time')}</div>${own?`<div class="sr2-dim sr3m-own">${esc(t('ciwOwn').replace('{0}',shortDate(_sr2Day(ride))).replace('{1}',fmt12h(own[0])+' – '+fmt12h(own[1])))}</div>`:''}
    <div class="sr3m-row">${f('lat','lat','sr3mLat','text',' inputmode="decimal" autocomplete="off"')}${f('lng','lng','sr3mLng','text',' inputmode="decimal" autocomplete="off"')}</div>
    <button type="button" class="btn-sm btn-muted sr3m-here" data-on-click="${_on('_sr3mHere')}">${_artIcon('pin',13)} ${esc(t('sr3mHere'))}</button>
    ${f('r','r','sr3mRad','number',' inputmode="numeric" min="50" max="2000" step="10"')}
    <div role="alert" class="sr2-pop-err">${esc(c.err||'')}</div>`}
    <div class="modal-footer">${v?`<button type="button" class="btn-secondary sr3m-poster" data-on-click="${_on('_sr3mPoster')}">${_artIcon('print',13)} ${esc(t('sr3mPoster'))}</button>`:''}<button type="button" class="btn-secondary" data-on-click="${_on('_sr3mCfgClose')}">${esc(t('closeBtn'))}</button>${v?`<button type="button" class="btn-primary sr3m-save"${c.busy?' disabled aria-busy="true"':''} data-on-click="${_on('_sr3mCfgSave')}">${esc(t('saveBtn'))}</button>`:''}</div></div></div>`;
  if(first)setTimeout(()=>{const b=m.querySelector('.modal-footer button');if(b)try{b.focus();}catch(_){}},60);
}
function _sr3mCfgSet(k,val){const c=S._sr3mC;if(c&&c.v)c.v[k]=String(val||'').trim();}
function _sr3mHere(){
  const c=S._sr3mC;if(!c||!c.v||!navigator.geolocation)return;
  navigator.geolocation.getCurrentPosition(p=>{if(S._sr3mC!==c)return;c.v.lat=p.coords.latitude.toFixed(6);c.v.lng=p.coords.longitude.toFixed(6);c.err='';_sr3mCfgPaint();},
    ()=>{if(S._sr3mC!==c)return;c.err=t('sr3mNoHere');_sr3mCfgPaint();},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
}
async function _sr3mCfgSave(){
  const c=S._sr3mC;if(!c||!c.v||c.busy)return;
  const v=c.v,hm=/^([01]\d|2[0-3]):[0-5]\d$/,num=x=>x===''?null:Number(String(x).replace(',','.')),lat=num(v.lat),lng=num(v.lng),r=Number(v.r);
  const ok=hm.test(v.f)&&hm.test(v.t)&&v.f<v.t&&(lat==null)===(lng==null)&&(lat==null||(lat>=-90&&lat<=90&&lng>=-180&&lng<=180))&&Number.isInteger(r)&&r>=50&&r<=2000;
  if(!ok){c.err=t('sr3mErr');_sr3mCfgPaint();return;}
  c.busy=true;c.err='';_sr3mCfgPaint();
  let res;try{res=await sb.rpc('staff_sat_selfci_set',{p_from:v.f,p_to:v.t,p_lat:lat,p_lng:lng,p_radius:r});}catch(x){res={error:x};}
  if(S._sr3mC!==c)return;c.busy=false;
  if(res&&!res.error&&res.data&&res.data.ok){S._sr3mW=undefined;_sr3mCfgClose();return;} // the session forms read the new window (_ciwDef)
  c.err=res&&res.error?_errMessage(res.error):t('errConnection');_sr3mCfgPaint();
}
function _sr3mPosterUrl(code){return SITE_URL+'/ride/check-in?satci='+encodeURIComponent(code);}
async function _sr3mPoster(){
  const c=S._sr3mC;if(!c||!c.v)return;
  try{await _loadQrcode();}catch(_){}
  const ride=_sr2Sess(),own=_ciwOf(ride),w=own||[c.v.f,c.v.t]; // the open ride's own window with its date, else the setting's (2026-12-25)
  const html=_reportShell({rid:'satposter',kind:t('sr3mSelfCfg'),title:esc(t('sr3mPosterT')),subtitle:esc((own?shortDate(_sr2Day(ride))+' · ':'')+fmt12h(w[0])+' – '+fmt12h(w[1])),no:c.v.code,
    body:`<div class="rx-poster">${ticketQR(_sr3mPosterUrl(c.v.code),420)}</div>`});
  logAction(_lgw(()=>t('logPrintedReport')));_openReport(html,900,1000);
}
// ── The Saturday ride section, round two (sr3, the owner's picks of 2026-12-13; migration 20261213230000) ──────────────
// n7 the weather for the ride hours, n8 cancel or move the ride in one step, n9 the route, n24 next Saturday made by itself
// as a hidden draft. Names _sr3w*, keys sr3w*, classes .sr3w-*. A database without the functions hides each feature.
const SR3W_JED=[21.6246,39.1068]; // Jeddah Corniche, when the ride's meeting point has no coordinates
const SR3W_LIM={temp:38,wind:30,rain:40,dust:150};
function _sr3wSat(s){return !!s&&_rideKind(s)==='saturday';}
function _sr3wIsDraft(s){return !!(s&&s.draft&&s.status==='closed'&&!s.opens_at);}
// ── the settings (staff_sat_settings): warning limits and skip dates, read once per ten minutes ──
function _sr3wSetLoad(force){
  if(!sb||S._sr3wSetOff||S._sr3wSetBusy||(!force&&S._sr3wSetAt&&Date.now()-S._sr3wSetAt<6e5))return;
  S._sr3wSetBusy=true;
  Promise.resolve(sb.rpc('staff_sat_settings')).then(({data,error})=>{
    S._sr3wSetBusy=false;S._sr3wSetAt=Date.now();
    if(error){if(_rpcAbsent(error))S._sr3wSetOff=true;return;}
    if(data&&typeof data==='object'&&!Array.isArray(data)){S._sr3wSet=data;_sr2Paint();}
  },()=>{S._sr3wSetBusy=false;S._sr3wSetAt=Date.now();});
}
function _sr3wLim(){const w=(S._sr3wSet&&S._sr3wSet.wx)||{},o={};Object.keys(SR3W_LIM).forEach(k=>{const v=Number(w[k]);o[k]=Number.isFinite(v)&&v>0?v:SR3W_LIM[k];});return o;}
function _sr3wSkip(){const l=S._sr3wSet&&S._sr3wSet.skip;return Array.isArray(l)?l.filter(x=>/^\d{4}-\d\d-\d\d$/.test(x)):[];}
// ── n7 the weather (Open-Meteo, keyless): 05:30 to 09:00 on the ride day at the meeting point, kept an hour on the device ──
function _sr3wLL(s){
  const a=Number(s&&s.meet_lat),b=Number(s&&s.meet_lng);
  return s&&s.meet_lat!=null&&s.meet_lng!=null&&s.meet_lat!==''&&s.meet_lng!==''&&isFinite(a)&&isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180?[a,b]:SR3W_JED;
}
function _sr3wWxKey(s){const ll=_sr3wLL(s);return _sr2Day(s)+'|'+ll[0].toFixed(3)+','+ll[1].toFixed(3);}
function _sr3wWxIn(s){const d=_sr2Day(s),td=todayStr();return /^\d{4}-\d\d-\d\d$/.test(d)&&d>=td&&(Date.parse(d)-Date.parse(td))/864e5<=14;}
function _sr3wWx(s){
  if(!_sr3wWxIn(s))return null;
  const k=_sr3wWxKey(s),m=S._sr3wWx||(S._sr3wWx={});
  if(!m[k])try{const c=JSON.parse(localStorage.getItem('cq_sr3w_wx')||'{}')[k];if(c&&c.at)m[k]=c;}catch(_){}
  const c=m[k];return c&&Date.now()-c.at<6*36e5?c:null;
}
// The hours 05:00 to 09:00 (the hour from 05:00 holds 05:30): the hottest, the windiest, the wettest, the dustiest, the haziest.
function _sr3wHours(j,key){
  const h=j&&j.hourly,tm=h&&h.time;if(!Array.isArray(tm))return null;
  const out=[];tm.forEach((x,i)=>{const hr=Number(String(x).slice(11,13));if(hr>=5&&hr<=9){const v=Number((h[key]||[])[i]);if(h[key]&&h[key][i]!=null&&Number.isFinite(v))out.push(v);}});
  return out.length?out:null;
}
async function _sr3wWxLoad(s){
  if(!_sr3wWxIn(s)||typeof fetch==='undefined'||(typeof navigator!=='undefined'&&navigator.onLine===false))return;
  const k=_sr3wWxKey(s),m=S._sr3wWx||(S._sr3wWx={}),c=_sr3wWx(s),f=S._sr3wWxF||(S._sr3wWxF={});
  if((c&&Date.now()-c.at<36e5)||f[k]==='busy'||(f[k]&&Date.now()-f[k]<6e5))return;
  f[k]='busy';
  const ll=_sr3wLL(s),d=_sr2Day(s),q=`latitude=${ll[0]}&longitude=${ll[1]}&timezone=Asia%2FRiyadh&start_date=${d}&end_date=${d}`;
  const get=u=>fetch(u).then(r=>{if(!r.ok)throw new Error('wx '+r.status);return r.json();});
  const [fc,aq]=await Promise.allSettled([get('https://api.open-meteo.com/v1/forecast?'+q+'&hourly=temperature_2m,wind_speed_10m,precipitation_probability,visibility'),
    get('https://air-quality-api.open-meteo.com/v1/air-quality?'+q+'&hourly=dust')]);
  const j=fc.status==='fulfilled'?fc.value:null,tp=_sr3wHours(j,'temperature_2m'),wd=_sr3wHours(j,'wind_speed_10m');
  if(!tp||!wd){f[k]=Date.now();return;} // no forecast: nothing shows, nothing is said
  const rn=_sr3wHours(j,'precipitation_probability'),vs=_sr3wHours(j,'visibility'),ds=aq.status==='fulfilled'?_sr3wHours(aq.value,'dust'):null;
  const w={at:Date.now(),t:Math.round(Math.max(...tp)),w:Math.round(Math.max(...wd)),r:rn?Math.round(Math.max(...rn)):null,v:vs?Math.round(Math.min(...vs)/100)/10:null,d:ds?Math.round(Math.max(...ds)):null};
  m[k]=w;f[k]=0;
  try{const all=JSON.parse(localStorage.getItem('cq_sr3w_wx')||'{}');Object.keys(all).forEach(x=>{if(!all[x]||Date.now()-all[x].at>864e5)delete all[x];});all[k]=w;localStorage.setItem('cq_sr3w_wx',JSON.stringify(all));}catch(_){}
  _sr2Paint();
}
// What is past the admins' limits: heat, wind, rain, dust (dust also when the air is thick: under 2 km to see).
function _sr3wWarn(w){
  if(!w)return[];const L=_sr3wLim(),o=[];
  if(w.t>L.temp)o.push('sr3wWHot');if(w.w>L.wind)o.push('sr3wWWind');if(w.r!=null&&w.r>L.rain)o.push('sr3wWRain');
  if((w.d!=null&&w.d>L.dust)||(w.v!=null&&w.v<2))o.push('sr3wWDust');
  return o;
}
function _sr3wWarnTxt(o){return o.length?t('sr3wWarn').replace('{0}',o.map(k=>t(k)).join(', ')):'';}
function _sr3wWxChip(s){
  const w=_sr3wSat(s)&&_sr3wWx(s);if(!w)return'';
  const o=_sr3wWarn(w);
  return`<span class="sr3w-wx${o.length?' sr3w-warn':''}" title="${esc(t('sr3wWxTitle'))}">${_artIcon(o.length?'warn':'sun',12)} ${_sr2Num(w.t+'°')} · ${_sr2Num(t('sr3wKmh').replace('{0}',w.w))}${w.r!=null?' · '+_sr2Num(w.r+'%'):''}${o.length?` <b>${esc(_sr3wWarnTxt(o))}</b>`:''}</span>`;
}
// From 18:00 the evening before to the start, the forecast is the List stage's first thing (the owner calls a ride off the night before).
function _sr3wEve(s){
  const d=_sr2Day(s);if(!/^\d{4}-\d\d-\d\d$/.test(d))return false;
  const ev=Date.parse(d+'T18:00:00+03:00')-864e5,tm=_stcTm(s),end=tm&&Number.isFinite(tm.st)?tm.st:Date.parse(d+'T09:00:00+03:00');
  return Date.now()>=ev&&Date.now()<end;
}
function _sr3wBandHtml(s,stage){
  if(!_sr3wSat(s)||s.cancelled_at||!(stage==='list'||stage==='requests')||!_sr3wEve(s))return'';
  const w=_sr3wWx(s);if(!w)return'';
  const o=_sr3wWarn(w),fig=(v,l,bad)=>`<span class="sr3w-f${bad?' sr3w-bad':''}"><b>${_sr2Num(v)}</b><span>${esc(t(l))}</span></span>`,L=_sr3wLim();
  const act=_sr2Ed()&&isAdmin()&&_sr3wCxOk(s)?`<button type="button" class="btn-sm ${o.length?'btn-red':'btn-muted'} sr3w-band-cx" aria-haspopup="dialog" data-on-click="${_on('_sr3wCxOpen')}">${esc(t('sr3wCx'))}</button>`:'';
  return`<section class="sr3w-band${o.length?' sr3w-warn':''}" aria-label="${esc(t('sr3wWxTitle'))}"><h2 class="sr3w-band-h">${_artIcon(o.length?'warn':'sun',14)} ${esc(t('sr3wWxTitle'))}</h2>
    <div class="sr3w-figs">${fig(w.t+'°','sr3wTempL',w.t>L.temp)}${fig(t('sr3wKmh').replace('{0}',w.w),'sr3wWindL',w.w>L.wind)}${w.r!=null?fig(w.r+'%','sr3wRainL',w.r>L.rain):''}${w.d!=null?fig(w.d+' µg/m³','sr3wDustL',w.d>L.dust):''}${w.v!=null?fig(t('sr3wKm').replace('{0}',w.v),'sr3wVisL',w.v<2):''}</div>
    ${o.length?`<div class="sr3w-band-w" role="status">${esc(_sr3wWarnTxt(o))}</div>`:''}${act}</section>`;
}
// ── n9 the route: map link (https only), distance, a short note in English and Arabic ──
function _sr3wRt(s){
  if(!_sr3wSat(s))return null;
  const u=/^https:\/\//i.test(String(s.route_url||''))?_safeUrl(s.route_url):'',km=Number(s.route_km)>0?Number(s.route_km):0;
  const n=String((S.lang==='ar'&&s.route_note_ar)||s.route_note||s.route_note_ar||'').trim();
  return u||km||n?{u,km,n}:null;
}
function _sr3wRouteFacts(s){
  const r=_sr3wRt(s);if(!r)return'';
  const lbl=[t('sr3wRoute'),r.km?t('sr3wKm').replace('{0}',r.km):''].filter(Boolean).join(' · ');
  return(r.u?`<a class="sr3w-rt" href="${esc(r.u)}" target="_blank" rel="noopener">${_artIcon('flag',12)} ${esc(lbl)}</a>`:`<span class="sr3w-rt">${_artIcon('flag',12)} ${esc(lbl)}</span>`)
    +(r.n?`<span class="sr3w-rt-n" dir="auto">${esc(r.n)}</span>`:'');
}
// The briefing card's and the bike prep printout's line.
function _sr3wRouteLine(s){
  const r=_sr3wRt(s);if(!r)return'';
  return`<p class="sr3w-rt-line"><b>${esc(t('sr3wRoute'))}</b>${r.km?' · '+esc(t('sr3wKm').replace('{0}',r.km)):''}${r.n?` · <span dir="auto">${esc(r.n)}</span>`:''}${r.u?` · <a href="${esc(r.u)}" target="_blank" rel="noopener">${esc(r.u)}</a>`:''}</p>`;
}

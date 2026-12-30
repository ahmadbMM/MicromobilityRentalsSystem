// ── The Door role (staff round s10, D11; the owner, 2026-11-11: "do it all"; migration 20261111180500) ──
// A staff account whose only job is the entrance: helpers at runs, blood drives, the Corniche gate. It signs in straight
// to this one screen (goStaff -> _doorEnter, part staff-parts/door.js): the scanner (the camera, or a ticket's code, a
// booking number, a name or a mobile typed), the rider's card with Check in for a rider who has paid or comes free, and
// the session's arrived / still to come / expected with the list of who came. Several sessions today: a picker on top.
// No rail, menu, sections, row menu or Ctrl K; Back, Forward and a typed address stay here (_navUrl, the popstate
// listener, setStaffTab, goLanding). Sign out, asked first, is the only way out; another account signing in is the unlock.
// The card shows what the check-in drawer shows (the number, the name and its marks, the staff note, height and size,
// the bike type). Money, the waitlist, an approval, a waiver, a deposit, another day: "send them to the desk", and the
// database lets a Door account do no more (_door_queue_guard / _door_write_guard: DOOR_UNPAID, DOOR_ONLY_CHECKIN).
// Unlike the Volunteer role (blood donation only, is_staff() false, staff_volunteer_*), Door reads the day as the desk
// does and checks in through the desk's staff_checkin, the outbox included. Kept small: the staff half's budget.
function _door(){return S._door||(S._door={sid:null,q:'',hits:null,open:null,busy:new Set(),err:{},rg:{}});}
function _doorEnter(){
  const b=document.body.classList;b.add('door-mode');b.remove('vol-mode','auth-page');
  try{localStorage.setItem('cq_staff','1');}catch(_){}
  _rtEnsureMode(); // the live channel joins the staff tables: arrivals from the desk show here
  showView('staff');
  const m=document.getElementById('auth-modal');if(m){m.style.display='none';m.classList.remove('as-page');}
  // One address, and an entry of our own on top of it: Back pops to the one under it, the popstate listener comes back
  // here and puts ours on again, so the screen never moves (a typed address lands here through the boot's goStaff).
  try{const st={view:'staff',door:1};history.replaceState(st,'','/');history.pushState(st,'','/');}catch(_){}
  _doorPaint();_wakeSync();
  if(S._staffAuthed&&S._mustChangePwd)openStaffPwdModal(true);
}
// The day's sessions; what keeps a rider from Check in here, said on the card (nothing: Check in is theirs).
function _doorSessions(){const d=todayStr();return allSessions().filter(s=>s.status!=='deleted'&&String(s.session_date||s.id).slice(0,10)===d).sort(_sessOrder);}
function _doorWhy(e){
  const s=_sessGet(e.sessionId),st=e.status,desk=k=>({c:'warn',x:k+' · '+t('zgDesk')});
  if(st==='active')return{c:'ok',x:t('zgInAt').replace('{0}',e.checkedInAt?_tkHm(e.checkedInAt):'')+(e.checkedInBy?' · '+e.checkedInBy:'')};
  if(st==='done')return{c:'mute',x:t('zgDone')};
  if(st==='waitlist')return desk(t('zgWaitlist'));
  if(st!=='waiting')return{c:'err',x:t(st==='noshow'?'zgNoshow':'zgCancelled')+' · '+t('zgDesk')};
  if(String((s&&(s.session_date||s.id))||e.sessionDate||'').slice(0,10)!==todayStr())return desk(t('zgOtherDay').replace('{0}',_scanSessLabel(s,e.sessionDate,e.sessionDay)));
  if(_dkYUnappr(e))return desk(t('apprPendingChip'));
  if(_dkYNoWv(e))return desk(t('qYNoWv'));
  const owe=e.paid||_freeSessIds.has(e.sessionId)||_ownFree(e)?0:Math.round(((e.price??DEFAULT_PRICE)+addonsCost(entryAddons(e))-_walPaid(e))*100)/100;
  if(owe>0)return desk(t('zgOwes').replace('{0}',_fmtN(owe,{maximumFractionDigits:2})));
  if(_needsBike(s)&&!_hasRideGroups(s)&&_ciDepNeed(e,resolvedType(e)||'Any')>0)return desk(t('zgDeposit'));
  if(_needsBike(s)&&!_hasRideGroups(s)&&_outNeed(e))return desk(t('outPhotoNeed'));
  return null;
}
function _doorNeedsRg(e){const s=_sessGet(e.sessionId);return _hasRideGroups(s)&&!_rgFor(s,e.rideGroup);}
function _doorReady(e){const D=_door();return !_doorWhy(e)&&!D.busy.has(e.id)&&(!_doorNeedsRg(e)||_rgFor(_sessGet(e.sessionId),D.rg[e.id]));}
function _doorParty(e){return[e,..._partyOf(e).filter(m=>m.id!==e.id&&m.status!=='cancelled'&&m.status!=='removed')];}
function _doorPaint(){
  if(S.staffRole!=='door')return;
  document.body.classList.add('door-mode');
  _dqInit();_dqOverlay(); // the desk outbox: a check-in kept for the connection reads as made
  if(S._staffAuthed)_harMarks();
  const D=_door(),ss=_doorSessions(),T=k=>esc(t(k)),Q=getQueue(),num=e=>`<bdi dir="ltr" class="zg-num">#${esc(String(e.queueNum??''))}</bdi> <bdi>${esc(e.name||'')}</bdi>`;
  let h=document.getElementById('door-page');
  if(!h){h=document.createElement('main');h.id='door-page';h.setAttribute('aria-labelledby','zg-title');document.getElementById('view-staff').after(h);}
  if(!ss.some(s=>s.id===D.sid)){const c=_currentSessId();D.sid=ss.some(s=>s.id===c)?c:ss[0]?ss[0].id:null;}
  if(h.dataset.lang!==S.lang){h.dataset.lang=S.lang;const me=_opName();
    h.innerHTML=`<div class="zg-wrap"><header class="zg-top"><div><h1 id="zg-title" class="zg-title">${T('zgTitle')}</h1>${me?`<div class="zg-me"><bdi>${esc(me)}</bdi></div>`:''}</div>
      <div class="zg-tools"><button type="button" class="btn-sm btn-secondary zg-help" aria-haspopup="dialog" data-on-click="${_on('_hlpOpen')}">${_artIcon('hand',14)}${T('hlpBtn')}</button>
      <button type="button" class="btn-sm btn-secondary" aria-haspopup="dialog" data-on-click="${_on('_msfOpen')}">${_artIcon('calendar',14)}${T('msfTitle')}</button>
      <button type="button" class="btn-sm btn-secondary zg-out" data-on-click="${_on('_doorOut')}">${_artIcon('lock',14)}${T('zgOut')}</button></div></header>
      <div id="zg-sess"></div><div id="zg-figs"></div>
      <button type="button" id="zg-scan" class="btn-primary zg-scan" data-on-click="${_on('openScanModal')}">${_artIcon('camera',20)}${T('scanBtn')}</button>
      <form class="zg-find" role="search" data-on-submit="${_on('_doorFind',_EV)}"><input id="zg-q" type="text" enterkeyhint="search" autocomplete="off" spellcheck="false" maxlength="60" value="${esc(D.q)}" placeholder="${T('zgSearchPh')}" aria-label="${T('zgSearchPh')}" data-on-input="${_on('_doorFind')}"><button class="btn-secondary">${T('volFindBtn')}</button></form>
      <div id="zg-hits"></div><div id="zg-card"></div><div id="zg-arr"></div></div>`;}
  const put=(id,x)=>{document.getElementById(id).innerHTML=x;};
  put('zg-sess',!ss.length?_emptyState(T('zgNoSess'),{icon:'ticket'}):ss.length<2?`<p class="zg-none">${esc(_sessShortG(ss[0])+' · '+sessionTime(ss[0]))}</p>`
    :`<div class="zg-pick" role="group" aria-label="${T('colSession')}">${ss.map(s=>`<button type="button" class="toggle-btn${s.id===D.sid?' active':''}" aria-pressed="${s.id===D.sid}" data-on-click="${_on('_doorSess',s.id)}"><bdi>${esc(_sessShortG(s))}</bdi> · ${esc(sessionTime(s))}</button>`).join('')}</div>`);
  const rows=Q.filter(e=>e.sessionId===D.sid),inn=rows.filter(e=>e.status==='active'||e.status==='done').sort((a,b)=>String(b.checkedInAt||'').localeCompare(String(a.checkedInAt||''))),left=rows.filter(e=>e.status==='waiting').length;
  const fig=(n,k)=>`<div class="zg-fig"><b>${n}</b>${T(k)}</div>`;
  put('zg-figs',D.sid&&S.dataLoaded?`<div class="zg-figs" role="status">${fig(inn.length,'zgArrived')}${fig(left,'zgToCome')}${fig(inn.length+left,'statExpected')}</div>`:'');
  put('zg-hits',!D.hits?'':D.hits.length?`<ul class="zg-list">${D.hits.map(e=>`<li><button type="button" class="zg-row" data-on-click="${_on('_doorOpen',e.id)}"><span class="zg-rn">${num(e)}</span>${statusBadgeFor(e)}${_cxAtHtml(e)}</button></li>`).join('')}</ul>`:`<p class="zg-none" role="status">${T('zgNoMatch')}</p>`);
  // The card: the rider, then the rest of the party, each with Check in or what sends them to the desk.
  const e=D.open&&_qGet(D.open),list=e?_doorParty(e):[],ready=list.filter(_doorReady);
  put('zg-card',!e?'':`<section class="zg-card" aria-labelledby="zg-card-t"><div class="zg-top"><h2 id="zg-card-t" class="zg-h2">${list.length>1?esc(t('zgParty').replace('{0}',list.length)):T('gsKindBooking')}</h2>
    <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_doorOpen',null)}">${T('closeBtn')}</button></div>
    ${list.map((m,i)=>{const s=_sessGet(m.sessionId),w=_doorWhy(m),busy=D.busy.has(m.id),_nb=_needsBike(s),ty=_nb?resolvedType(m)||'Any':'',fit=_entryFitText(m),rg=!w&&_doorNeedsRg(m);
      return`<div class="zg-rider" data-id="${esc(m.id)}"><div class="zg-name">${num(m)}${_ptnChip(m)}${_cmChip(m)}${_snChip(m)}${_infChip(m)}${_foodChip(m)}${_fwkChip(m)}${_proChips(m)}${_imcChip(m)}${_blkChip(m)}</div>
        ${s&&m.sessionId!==D.sid?`<div class="zg-sess">${esc(_scanSessLabel(s,m.sessionDate,m.sessionDay))}</div>`:''}${i?'':_n6pNote(m)}
        ${_nb&&(m.height||ty)?`<div class="zg-spec">${m.height?`<b><bdi>${esc(m.height+' '+t('cmUnit')+(fit?' · '+fit:''))}</bdi></b>`:''}${ty?typeBadge(ty)+_orHtml(m):''}</div>`:''}
        ${rg?`<div class="zg-spec" role="group" aria-label="${T('rgLabel')}">${_rgList(s).map(g=>`<button type="button" class="toggle-btn${D.rg[m.id]===g?' active':''}" aria-pressed="${D.rg[m.id]===g}" data-on-click="${_on('_doorRg',m.id,g)}">${esc(_rgName(g))}</button>`).join('')}</div>`:''}
        ${D.err[m.id]?`<div class="zg-err" role="alert">${esc(D.err[m.id])}</div>`:''}
        ${w?`<div class="zg-why zg-${w.c}" role="status">${esc(w.x)}</div>`:`<button type="button" class="btn-primary zg-in"${busy||rg&&!_rgFor(s,D.rg[m.id])?' disabled':''} data-on-click="${_on('_doorIn',m.id)}">${T(busy?'ciSending':'zgCheckIn')}</button>`}</div>`;}).join('')}
    ${ready.length>1?`<button type="button" class="btn-primary zg-in" data-on-click="${_on('_doorIn',null)}">${esc(t('zgAll').replace('{0}',ready.length))}</button>`:''}</section>`);
  put('zg-arr',D.sid?`<section aria-labelledby="zg-arr-t"><h2 id="zg-arr-t" class="zg-h2">${T('zgArrivedT')}<span class="ah-n">${inn.length}</span></h2>
    ${inn.length?`<ul class="zg-list">${inn.slice(0,300).map(e=>`<li><button type="button" class="zg-row" data-on-click="${_on('_doorOpen',e.id)}"><span class="zg-num"><bdi>${esc(e.checkedInAt?_tkHm(e.checkedInAt):'')}</bdi></span><span class="zg-rn">${num(e)}${_snChip(e)}${_infChip(e)}${_foodChip(e)}${_fwkChip(e)}${_proChips(e)}${_imcChip(e)}${_blkChip(e)}</span>${e.checkedInBy?`<span class="zg-num"><bdi>${esc(e.checkedInBy)}</bdi></span>`:''}</button></li>`).join('')}</ul>`:_emptyState(T('zgNoneYet'),{icon:'people'})}</section>`:'');
  if(window.mmLoading&&S.dataLoaded)window.mmLoading.hide();
}
function _doorSess(id){_door().sid=id;_doorPaint();}
function _doorRg(id,g){_door().rg[id]=g;_doorPaint();}
// A rider's card (null closes it). Check-in never opens the next rider by itself: the next one is scanned or found.
function _doorOpen(id){
  const D=_door();
  if(!id&&D.cam){D.open=null;_doorPaint();_doorCamBack();return;} // the card scanned from the camera closed: the camera again
  if(!id||D.cam&&D.cam!==id){D.cam=false;_scanParkStop();} // another rider opened by hand: the scanned card's camera goes off
  D.open=id&&_qGet(id)?id:null;D.hits=null;_doorPaint();
  const c=document.querySelector('#zg-card .zg-in:not([disabled])')||document.querySelector('#zg-card .btn-sm')||document.getElementById('zg-scan');
  try{c.focus();c.scrollIntoView({block:'nearest'});}catch(_){}
}
// A ticket's code, from the camera, a scanner gun or typed: the booking it names, or that account's booking today (_scanTodayTwin).
// The booking a code names, as scanned: its live tail is checked against this one, and today's twin opens (as the desk does).
function _doorTicketRaw(v){
  const m=_tcdBase(v).match(/^MMC-(?:(\d+)-)?([0-9a-zA-Z][0-9a-zA-Z-]{3,7})$/i);if(!m)return null;
  const hits=getQueue().filter(e=>String(e.id).toLowerCase().startsWith(m[2].toLowerCase()));
  return hits.find(x=>m[1]==null||String(x.queueNum)===m[1])||(hits.length===1?hits[0]:null);
}
// The Door keeps its camera (scanning round 2026-12-22, S12): the card opens over a camera kept running (parked), and the
// camera comes back when the card is done - every rider on it checked in, or the card closed. Never the next rider.
function _doorScanned(txt){
  _scanExcept=null;_scanExceptRender();
  const raw=_doorTicketRaw(txt),e=raw&&(_scanTodayTwin(raw)||raw);
  if(!e){_scanBanner('err',t('scanNotFound'));return;}
  // an old screenshot of a live code (L07): Check, and Check in anyway opens the card
  if(_tcdStale(_tcdSplit(txt),raw,(msg)=>_scanBanner('warn',msg),()=>{closeScanModal(false);_doorOpen(e.id);}))return;
  try{navigator.vibrate(80);}catch(_){}
  const cam=_scanIsOpen();_scanOkFor(e.id);_door().cam=cam?e.id:false;
  closeScanModal(false,cam);_doorOpen(e.id);
}
function _doorCamBack(msg){
  const D=_door();if(!D.cam)return;
  D.cam=false;_scanBackAt=Date.now();
  if(msg)_scanFlash={at:Date.now(),msg};
  openScanModal();
}
// Typing searches today's bookings (a number, a mobile, a name); Find or Enter opens a code's booking or the one match.
function _doorFind(ev){
  if(ev&&ev.preventDefault)ev.preventDefault();
  const D=_door(),v=_asciiDigits(document.getElementById('zg-q').value.trim()),dg=v.replace(/[\s()+-]/g,''),low=x=>String(x||'').toLowerCase();D.q=v;
  const days=new Set(_doorSessions().map(s=>s.id)),pool=getQueue().filter(e=>days.has(e.sessionId)&&e.status!=='removed');
  let hits=null;
  let stale=false;
  if(/^MMM-[0-9a-f]{16}$/i.test(v)){_onScanPayload(v);return;} // a member's Wallet card
  if(/^MMC-/i.test(v)){
    const raw=_doorTicketRaw(v),e=raw&&(_scanTodayTwin(raw)||raw);hits=e?[e]:ev?[]:null;
    // a typed or gun-read live code is checked as the camera's: an old or foreign one is said, and the booking waits in the list for a tap
    const st=ev&&raw?_tcdCheck(_tcdSplit(v),raw):'';
    if(st==='old'||st==='bad'){stale=true;toast(t(st==='old'?'tcdOld':'tcdBad').replace('{0}',raw.queueNum??'').replace('{1}',raw.name||''),'warning');}
  }
  else if(/^\d{1,6}$/.test(dg))hits=pool.filter(e=>String(e.queueNum)===dg);
  else if(/^\d{7,15}$/.test(dg))hits=pool.filter(e=>String(e.phone||'').replace(/\D/g,'').endsWith(dg.slice(-9)));
  else if(v.length>1)hits=pool.filter(e=>_sxHit(e.name,v)); // as the desk's search: the words in any order, a letter wrong, Arabic or Latin spelling
  D.hits=hits&&hits.sort((a,b)=>(a.sessionId!==D.sid)-(b.sessionId!==D.sid)||(a.queueNum||0)-(b.queueNum||0)).slice(0,20);
  if(ev&&hits&&hits.length===1&&!stale){_doorOpen(hits[0].id);return;}
  _doorPaint();
}
// Check in: the desk's one-rider write (as Express makes it: no bike, or the one the booking holds; the outbox when the
// network is down), with the Saturday ride's group when it had none. Null: every rider of the card who is ready, in turn.
// A refusal is said on the rider's row.
async function _doorIn(id){
  const D=_door();
  if(!id){const e=_qGet(D.open);for(const m of e?_doorParty(e).filter(_doorReady):[])await _doorIn(m.id);return;}
  const e=_qGet(id);if(!e||!_doorReady(e))return;
  const rg=_doorNeedsRg(e)?D.rg[id]:null,args={p_booking_id:id,p_bike_id:null,p_op_id:_opId()},by=_opName()||null;if(rg)args.p_ride_group=rg;
  D.busy.add(id);delete D.err[id];_doorPaint();
  const loc=_dqCiLocal(e,null,rg?{ride_group:rg}:null);
  let q;try{q=await _dqTry(id,()=>_rpcOp('staff_checkin',args),{kind:'checkin',args,label:_dqLabel(e),sid:e.sessionId,wasWl:false,local:loc,bikes:_dqCiBikes(e,null,loc)});}catch(err){q={r:{error:err}};}
  D.busy.delete(id);
  const r=q.r||{},d=r.data,m=String(r.error&&r.error.message||'');
  if(q.queued)Object.assign(e,loc,{checkedInBy:by});
  else if(r.error||!d||d.ok!==true)D.err[id]=/DOOR_/.test(m)?t(/UNPAID/.test(m)?'zgUnpaid':'zgOnlyDesk')+' · '+t('zgDesk'):m?_rpcSay(r.error):t('errConnection');
  else{
    if(!d.noop){
      Object.assign(e,{status:'active',checkedInAt:new Date().toISOString(),checkedInBy:by},rg?{rideGroup:rg}:{},d.bikes&&d.bikes.length===1?{assignedBikeId:String(d.bikes[0])}:d.reservation_dropped?{assignedBikeId:null}:{});
      logAction(`Check in: #${e.queueNum} ${e.name}`,{k:'checkin',e:'booking',id,via:'door'});
    }
    _reloadRows([id]).then(_doorPaint,()=>{}); // the row as the server has it (another desk may have been first)
  }
  if(!D.err[id]){_scanOkMark(id);if(D.cam&&D.open&&!(_qGet(D.open)?_doorParty(_qGet(D.open)).filter(_doorReady):[]).some(x=>!D.busy.has(x.id))&&!D.busy.size){_doorPaint();_doorCamBack(t('scanCheckedIn').replace('{0}',e.queueNum??'').replace('{1}',e.name||''));return;}}
  _doorPaint();
  if(!D.err[id])document.getElementById('zg-scan').focus({preventScroll:true}); // the next rider is scanned, never opened by itself
}
async function _doorOut(){if(await askConfirm({title:t('zgOutQ'),body:esc(t('zgOutBody')),confirmLabel:t('zgOut'),confirmClass:'btn-red'}))lockStaff();}

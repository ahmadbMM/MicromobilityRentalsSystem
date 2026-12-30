function _lkTouch(){try{return matchMedia('(pointer: coarse)').matches;}catch(e){return false;}}
function _lkAssignOpen(id){
  const e=_qGet(id);if(!e)return;
  const day=_lkDayOf(e);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)){toast(t('lkErrNotOpen'),'error');return;} // its session is not loaded: there is no evening to rent for
  const k=_lkKind(_sessDisp(e.sessionId));
  S._lkAs={id,day,p:_lkAsRideP(e,k?_lkPeriodsOf(k):_LK_ALL),code:'',rid:'',busy:false,focus:!_lkTouch(),sig:'',ret:document.activeElement}; // a phone's keyboard would cover the doors
  _lkLoad(true,day);_lkAssignDraw(); // read afresh: a door another phone gave a moment ago shows taken
}
// The time to start with: the only one the night has, else the booking's own ride's (a 9 PM ride: 9-11 PM); none otherwise.
function _lkAsRideP(e,ps){
  if(ps.length===1)return ps[0];
  let st='';try{st=String(((parseSlots((_sessGet(e.sessionId)||{}).bike_slots)||{})._time)||'').split(/\s*[-–]\s*/)[0];}catch(_){}
  return st&&ps.find(q=>q!=='both'&&String(LK_TIMES[q]||'').startsWith(st))||'';
}
// The booking's locker: its own rental, else one rented that evening to the same account with no booking behind it, else the
// one this dialog has just made (a walk-up for a booking with no account); a live one before one handed back.
function _lkAsRental(e,day,rid){
  const mine=_lkRows(day).filter(r=>r.status!=='cancelled'&&(r.booking_id===e.id||(!r.booking_id&&!!e.customerId&&r.customer_id===e.customerId&&_lkAsOwner(e,r,day))||(!!rid&&r.id===rid)));
  return mine.find(_lkLive)||mine[mine.length-1]||null;
}
// One account often books several riders: its locker with no booking behind it goes with ONE of that evening's bookings - the
// one in the rental's name, else the first by number - not with each (full review 2026-12-22: it showed as every rider's
// locker, so the others could not be given one of their own, and a tag tapped in their check-in moved it). Of a rider's two
// rides that evening it is the one at the rental's own time, else one with a rider still to come or out: the first by number
// was a ride finished hours before, and the 9 PM check-in offered a second locker. Two rides can both have #1 (numbers are a
// session's own): the lower id then, the same one whichever booking is asked about.
function _lkAsOwner(e,r,day){
  const all=getQueue().filter(q=>q.id!==e.id&&q.customerId===e.customerId&&_lkDayOf(q)===day&&(_LK_BK_OPEN.includes(q.status)||q.status==='done'));
  if(!all.length)return true;
  all.push(e);
  const nm=x=>String(x||'').trim().toLowerCase(),same=all.filter(q=>nm(q.name)&&nm(q.name)===nm(r.name)),pool=same.length?same:all;
  const own=pool.filter(q=>_lkAsRideP(q,_LK_ALL)===r.period),at=own.length?own:pool;
  const on=new Set(at.filter(q=>_LK_BK_OPEN.includes(q.status)).map(q=>q.sessionId)),left=on.size?at.filter(q=>on.has(q.sessionId)):at;
  const no=q=>Number(q.queueNum)||0;
  return left.reduce((a,q)=>no(q)<no(a)||(no(q)===no(a)&&String(q.id)<String(a.id))?q:a).id===e.id;
}
function _lkAssignClose(){const P=S._lkAs;S._lkAs=null;_lkAssignDraw();if(P&&P.ret&&P.ret.focus&&document.body.contains(P.ret))try{P.ret.focus({preventScroll:true});}catch(_){}_lkAdBackGo();} // opened from a booking's Add-ons: back to it
function _on__lkAssignBg(event,el){if(event.target===el)_lkAssignClose();}
function _lkAsReload(){const P=S._lkAs;if(P)_lkLoad(true,P.day);}
// Lockers left for a time that evening: the units in service less the live rentals taking any of its slots (the server's _lk_left).
function _lkAsLeft(day,p){
  const n=(_lkState().lockers||[]).filter(l=>l.status==='available').length,rows=_lkRows(day).filter(_lkLive);
  return Math.min(...(_LK_SLOTS[p]||[]).map(s=>n-rows.filter(r=>(_LK_SLOTS[r.period]||[]).includes(s)).length));
}
// What the dialog shows and would do now: the rental, the time, the door picked (tapped, typed or a tag) and why it cannot be
// had, and the one action - assign, give (or move), give the key, hand back - with its words.
function _lkAsNow(){
  const P=S._lkAs,e=P&&_qGet(P.id);if(!e)return null;
  const L=_lkState(),day=P.day,ready=!L.gone&&!!L.days[day]&&!!L.lockers;
  const r=ready?_lkAsRental(e,day,P.rid):null,live=_lkLive(r),cur=live?_lkCodeOf(r):'';
  const k=_lkKind(_sessDisp(e.sessionId)),onBk=!!k&&_LK_BK_OPEN.includes(e.status),ps=k?_lkPeriodsOf(k):_LK_ALL;
  const p=live?r.period:(ps.includes(P.p)?P.p:''),raw=String(P.code||'').trim(),sel=raw?_lkNorm(raw):'';
  let err='';
  if(raw&&ready&&sel!==cur){
    const l=sel&&_lkByCode(sel),h=l?_lkHolders(l.id,day,p||null).filter(x=>!live||x.id!==r.id):[];
    err=!l?t('lkErrUnknown').replace('{0}',sel||raw):l.status!=='available'?t('lkErrOut').replace('{0}',sel):h.length?t('lkErrTaken').replace('{0}',h[0].name||'?'):'';
  }
  let act='',lbl='',can=false;
  if(ready&&live){
    if(sel&&sel!==cur){act='give';lbl=t(cur?'lkAsMoveN':'lkAsGiveN').replace('{0}',sel);can=!err;}
    else if(_lkKeyDue(r)){act='key';lbl=t('lkGiveKey');can=true;}
    else if(!cur){act='give';lbl=t('lkGive');}
    else if(!sel&&r.status==='in_use'){act='back';lbl=t('lkHandBack');can=true;}
  }else if(ready){act='assign';lbl=sel&&!err?t('lkAsAssignN').replace('{0}',sel):t('lkAssignGo');can=!!p&&!err&&_lkAsLeft(day,p)>0&&_editOk('lockers');}
  return{P,e,day,ready,r,live,cur,k,onBk,ps,p,sel,err,act,lbl,can};
}
function _lkAsSig(x){return[x.ready,x.r&&x.r.id,x.r&&x.r.status,x.cur,!!x.act,x.p].join('|');}
function _lkAsMsg(x){return x.err||(x.live&&!x.cur&&!x.sel?t('lkTapOrType'):!x.live&&!x.p?t('lkPickPeriod'):'');}
// The cabinet as it stands, left to right in every language (1 stays top left, as on the cabinet), a gap where a number is
// missing; a door taken for the time (or any time, while none is picked) or out of service is off and says why.
function _lkAsDoorsHtml(x){
  const{day,r,cur,sel,p}=x,own=x.live?r.id:'';
  const units=(_lkState().lockers||[]).filter(l=>l.status!=='retired');
  if(!units.length)return`<div class="lk-muted lk-as-none">${esc(t('lkNone'))}</div>`;
  const by={};units.forEach(l=>{if(/^[1-9]\d{0,3}$/.test(l.code))by[l.code]=l;});
  const hi=Object.keys(by).reduce((a,c)=>Math.max(a,+c),0);
  const door=l=>{
    const hold=_lkHolders(l.id,day,p||null).filter(h=>h.id!==own),out=l.status!=='available',me=!!cur&&l.code===cur,off=out||hold.length>0,on=!off&&!me&&l.code===sel;
    const say=out?t('lkOutSvc'):hold.length?t(hold.some(h=>h.status==='in_use')?'lkInUse':'lkReservedS'):me?t('lkAsCur'):'';
    return`<button type="button" class="lk-as-d${out?' out':hold.length?' tk':me?' cur':''}${on?' on':''}" aria-pressed="${on}"${off?' disabled':''} aria-label="${esc(t('lkSheetTitle').replace('{0}',l.code)+(say?' · '+say:''))}"${hold.length?` title="${esc(hold.map(h=>h.name||'').filter(Boolean).join(', '))}"`:''} data-on-click="${_on("_lkAsDoor",l.code)}"><b>${esc(l.code)}</b>${out?_artIcon('wrench',13):hold.length?_artIcon('lock',13):me?`<span>${esc(say)}</span>`:''}</button>`;
  };
  let h='';for(let n=1;n<=hi;n++)h+=by[n]?door(by[n]):'<span class="lk-as-d gap" aria-hidden="true"></span>';
  return h+units.filter(l=>by[l.code]!==l).map(door).join('');
}
function _lkAssignDraw(){
  const P=S._lkAs;let m=document.getElementById('lk-as');
  if(!P){if(m){m.style.display='none';m.innerHTML='';}return;}
  const x=_lkAsNow();if(!x){S._lkAs=null;_lkAssignDraw();return;}
  if(!m){m=document.createElement('div');m.id='lk-as';document.body.appendChild(m);}
  const{e,day,ready,r,live,cur,onBk,ps}=x,L=_lkState(),o=_lkOfferPrices();
  const sess=_sessDisp(e.sessionId),when=_dayWord(day)||(_dayShort(new Date(day+'T12:00:00Z').getUTCDay())+' '+shortDate(day));
  let body;
  if(L.gone)body=`<p class="lk-muted">${esc(t('lkNoDb'))}</p>`;
  else if(!ready)body=L.err?_loadErr(t('errConnection'),_on("_lkAsReload")):skeletonList(3);
  else{
    const code=r?_lkCodeOf(r):'',st=!r?'':r.status==='returned'?t('lkReturned'):_lkOverdue(r)?t('lkOverdue'):_lkKeyDue(r)?t('lkKeyNot'):cur?t('lkInUse'):t('lkWaiting');
    const tone=!r||!live?'':_lkOverdue(r)?' bad':_lkKeyDue(r)||!cur?' warn':' ok';
    const card=r?`<div class="lk-as-cur${live?'':' done'}"><b class="lk-as-n${live&&cur&&r.status==='in_use'?' on':''}" aria-hidden="true">${esc(code||'—')}</b>
      <div class="lk-as-ct"><div class="lk-as-ct1"><b>${esc(t('lkTitle'))}${code?' '+esc(code):''}</b> · <bdi>${esc(_lkPeriodTxt(r.period))}</bdi></div>
        <div class="lk-as-st"><span class="lk-as-dot${tone}">${esc(st)}</span> · ${esc(_lkPayTxt(r))}</div></div></div>`:'';
    const times=live?'':`<div class="lk-as-sec"><div class="lk-as-lr"><span class="lk-as-l" id="lk-as-pl">${esc(t(r?'lkAddOne':'lkPeriod'))}</span><span class="lk-as-note">${esc(t(onBk&&!e.paid?'lkOnBill':'lkAtTill'))}</span></div>
      <div class="lk-as-ps" role="group" aria-labelledby="lk-as-pl">${ps.map(q=>{const on=x.p===q,full=!on&&_lkAsLeft(day,q)<1;
        return`<button type="button" class="lk-as-p${on?' on':''}" aria-pressed="${on}"${full?' disabled':''} data-on-click="${_on("_lkAsP",q)}"><b><bdi>${esc(_lkPeriodTxt(q))}</bdi></b><span>${esc(full?t('lkFull'):_money(q==='both'?o.both:o.one,_NOISO))}</span></button>`;}).join('')}</div></div>`;
    const doors=`<div class="lk-as-sec"><div class="lk-as-lr"><label class="lk-as-l" for="lk-as-in">${esc(t(cur?'lkMoveTo':'lkNumber'))}</label>
        <input id="lk-as-in" class="lk-as-in" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="8" placeholder="${esc(t('lkAsTypePh'))}" value="${esc(P.code)}" aria-describedby="lk-as-msg" data-on-input="${_on("_lkAsCode",_P("value"))}" data-on-keydown="${_on("_lkAsKey",_EV)}"></div>
      <div class="lk-as-doors" dir="ltr" role="group" aria-label="${esc(t('lkNumber'))}">${_lkAsDoorsHtml(x)}</div>
      <div class="lk-as-msg${x.err?' err':''}" id="lk-as-msg" role="status">${esc(_lkAsMsg(x))}</div></div>`;
    const more=live?`<div class="lk-as-more">${cur&&r.status==='in_use'&&x.act!=='back'?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkAsBack")}">${esc(t('lkHandBack'))}</button>`:''}
      ${cur?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkAsUnassign")}">${esc(t('lkUnassign'))}</button>`:''}
      <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkAsEdit")}">${esc(t('lkEdit'))}</button>
      <button type="button" class="btn-sm btn-muted lk-as-x" data-on-click="${_on("_lkAsCancel")}">${esc(t('lkCancel'))}</button></div>`:'';
    body=card+times+doors+more; // a locker handed back: its card, then the time and doors for another
  }
  const go=x.act?`<button type="button" class="btn-primary" id="lk-as-go" data-on-click="${_on('_lkAsGo')}"${x.can&&!P.busy?'':' disabled'}${P.busy?' aria-busy="true"':''}>${esc(x.lbl)}</button>`:'';
  P.sig=_lkAsSig(x);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__lkAssignBg',_EV,_EL)}"><div class="confirm-box lk-box lk-as-box" role="dialog" aria-modal="true" aria-labelledby="lk-as-t lk-as-who">
    <div class="chrome-dh10"><div class="lk-as-hd"><div class="chrome-dt" id="lk-as-t">${esc(t('lkAssign'))}</div>
        <div class="lk-as-sub"><bdi id="lk-as-who">#${esc(String(e.queueNum??''))} ${esc(e.name||'')}</bdi> · ${esc(when)}${sess?' · '+esc(_sessShort(sess)):''}</div></div>
      <button type="button" data-on-click="${_on('_lkAssignClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody">${body}</div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_lkAssignClose')}">${t('closeBtn')}</button>${go}</div>
  </div></div>`;
  if(P.focus&&ready){const i=document.getElementById('lk-as-in');if(i){P.focus=false;try{i.focus({preventScroll:true});}catch(_){}}}
}
// While a number is typed: the doors, the line under them and the button follow it; the box itself is left alone (on a
// phone a redraw dropped and raised the keyboard). Anything more changed (the read brought a locker): drawn whole.
function _lkAsSync(){
  const m=document.getElementById('lk-as'),x=_lkAsNow();if(!m||!x)return;
  if(_lkAsSig(x)!==x.P.sig)return _lkAssignDraw();
  const d=m.querySelector('.lk-as-doors');if(d)d.innerHTML=_lkAsDoorsHtml(x);
  const g=document.getElementById('lk-as-msg');if(g){g.textContent=_lkAsMsg(x);g.classList.toggle('err',!!x.err);}
  const b=document.getElementById('lk-as-go');if(b){b.textContent=x.lbl;b.disabled=!x.can||!!x.P.busy;}
}
// A read landed: drawn again, except a number being typed, where only its doors and button follow.
function _lkAsRepaint(){if(!S._lkAs)return;const a=document.activeElement;if(a&&a.id==='lk-as-in')_lkAsSync();else _lkAssignDraw();}
// A locker's tag tapped while the dialog is open: its door is picked there, and given at once to a locker waiting for one.
async function _lkAsTag(c){
  const x=_lkAsNow();if(!x||x.P.busy)return;
  x.P.code=String(c||'');_lkAssignDraw();
  const y=_lkAsNow();if(y&&y.live&&y.can&&(y.act==='give'||y.act==='key'))await _lkAsGo();
}
function _lkAsP(p){const P=S._lkAs;if(!P||P.busy)return;P.p=p;_lkAssignDraw();}
function _lkAsCode(v){const P=S._lkAs;if(!P)return;P.code=String(v||'');_lkAsSync();}
// A door tapped: picked, or let go when tapped again (or when it is the locker the rider already has).
function _lkAsDoor(c){const x=_lkAsNow();if(!x||x.P.busy)return;x.P.code=c===x.sel||c===x.cur?'':String(c);_lkAssignDraw();}
// Enter in the box does the action only for a number typed there: an empty box never hands a locker back.
function _lkAsKey(ev){if(ev.key!=='Enter')return;ev.preventDefault();const x=_lkAsNow();if(x&&x.sel)_lkAsGo();}
async function _lkAsRun(P,fn){
  P.busy=true;_lkAssignDraw();
  let ok=false;try{ok=await fn();}catch(err){toast(_lkSay(err),'error');}
  if(S._lkAs!==P)return;
  P.busy=false;
  if(ok)_lkAssignClose();else _lkAssignDraw();
}
async function _lkAsGo(){
  const x=_lkAsNow();if(!x||x.P.busy)return;
  if(!x.can){const why=x.err||(x.act==='assign'&&!x.p?t('lkPickPeriod'):'');if(why)toast(why,'error');return;}
  const{P,e,r,day,p,sel}=x;
  if(x.act==='give'&&_lkKeyDue(r))return _lkAsRun(P,async()=>{await _lkMoveNum(r.id,sel,day);return false;}); // its number only: the dialog stays, with Give key
  if(x.act==='give')return _lkAsRun(P,()=>_lkGive(r.id,sel,day));
  if(x.act==='key')return _lkAsRun(P,()=>_lkGive(r.id,x.cur,day));
  if(x.act==='back')return _lkAsRun(P,()=>_lkHandBack(r.id,day));
  if(x.act!=='assign')return;
  return _lkAsRun(P,async()=>{
    const till=!x.onBk||!!e.paid;let d;
    if(x.onBk)d=await _lkAddTo(e,p,true); // the night offers lockers: on the booking
    else{
      d=await _lkCall('staff_locker_walkup',{p_customer:e.customerId||null,p_name:e.name||'',p_period:p,p_day:day},day);
      if(d){logAction(_lgw(()=>`${t('lkAssign')}: #${e.queueNum??''} ${e.name||''} · ${_lkPeriodTxt(p)}`),{k:'locker',e:'booking',id:e.id});_lkTill(e.customerId||null,e.name||'',[{p,code:d.code||'',lk:d.id||null}],false);}
    }
    if(!d)return false;
    if(d.id)P.rid=d.id;
    haptic();
    if(sel&&d.id){
      if(!await _lkGive(d.id,sel,day,true)){P.code='';return false;} // the door went meanwhile: the locker is held, and waits here for its number
      toast(t(till?'lkGivenTill':'lkGivenLine').replace('{0}',sel));return true;
    }
    toast(t(till?'lkAddedTill':'lkAdded'));return true;
  });
}
async function _lkAsBack(){const x=_lkAsNow();if(!x||!x.r||x.P.busy)return;return _lkAsRun(x.P,()=>_lkHandBack(x.r.id,x.day));}
// Unassign (b0bf5052): the number comes off, the reservation and its fee stay; the dialog then waits for another number.
function _lkAsUnassign(){const x=_lkAsNow();if(x&&x.r&&!x.P.busy){x.P.code='';_lkUnassignAsk(x.r.id,x.day);}}
function _lkAsEdit(){const x=_lkAsNow();if(!x||!x.r)return;const id=x.r.id,day=x.day;_lkAssignClose();_lkEdOpen(id,day);}
function _lkAsCancel(){const x=_lkAsNow();if(!x||!x.r)return;const P=x.P;_lkCancelAsk(x.r.id,x.day,()=>{if(S._lkAs===P)_lkAssignClose();});}

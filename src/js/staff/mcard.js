// ── A member card scanned (the user, 2027-01-01: "when scanned show all the bookings under the account owner and the choice to
// add a sales product or a locker") ── One page over the scanner, today first: who it is (a Community Member: nobody
// else has a card), what is unpaid, what is missing, today's booking with Check in, Add product and Add locker, what they hold, what is
// ahead, the past behind a button, and who scanned the card. Everything is staff_card_view's (20270101150000), which answers
// admins, the owner, managers and the front desk alone; the Door and a first-names desk get the booking of the day (_mcScan).
// A dialog opened from here sets the page aside and brings it back, read again (p_peek: not another scan). A sale is rung up in
// Sales with the customer filled in, and the page comes back after the receipt (_mcvReturn; S._mcvBack = {code, cid}).
// S._mcvP = {d, code, cam: the camera was open, past, log}
let _mcvT=0;
function _mcvOpen(d,code){
  S._mcvP={d,code,cam:_scanResume,past:false,log:false};S._mcvBack=null;_scanResume=false; // the camera comes back when this page closes
  _mcvDraw();_bdgStrips();
}
function _mcvShut(){clearInterval(_mcvT);const m=document.getElementById('mcv');if(m){m.style.display='none';m.innerHTML='';}}
function _mcvClose(){
  const P=S._mcvP;_mcvShut();S._mcvP=S._mcvBack=null;
  if(P&&P.cam&&S.view==='staff'&&!_scanIsOpen()){_scanBackAt=Date.now();openScanModal();}
}
function _on_mcvBg(event,el){if(event.target===el)_mcvClose();}
// Read again and drawn again, where it was.
async function _mcvReturn(){
  const B=S._mcvBack,P=S._mcvP;if(!B)return;
  let r;try{r=await sb.rpc('staff_card_view',{p_code:B.code,p_peek:true});}catch(e){r={error:e};}
  if(S._mcvBack!==B)return;
  const d=r&&!r.error&&r.data;
  if(d&&d.known&&!d.replaced&&!d.ended)S._mcvP={cam:!!(P&&P.cam),past:!!(P&&P.past),log:!!(P&&P.log),d,code:B.code};
  else if(!P){toast(t('cxErr'),'error');return;}
  S._mcvBack=null;_mcvDraw();_bdgStrips();
}
// Another dialog takes the page's place; once it and whatever it opened are closed, the page is back. One that went on to
// another section (a locker's fee goes to Sales) is brought back from there by its receipt or the button under the customer.
function _mcvAway(go){
  const P=S._mcvP;if(!P)return;
  const tab=S.staffTab,n0=(S._ctCart||[]).length;let seen=0,n=0;
  _mcvShut();S._mcvBack={code:P.code,cid:P.d.id};go();
  _mcvT=setInterval(()=>{
    if(S.view!=='staff'||!S._mcvBack||S.staffTab!==tab||(tab==='cashier'&&(S._ctCart||[]).length!==n0)){clearInterval(_mcvT);return;}
    if(_visibleModals().length||S._ciId){seen=1;return;}
    if(!seen&&++n<10)return; // a dialog whose part is still on its way
    clearInterval(_mcvT);_mcvReturn();
  },300);
}
function _mcvCheckIn(id){
  const P=S._mcvP;if(!P||!_qGet(id))return;
  _mcvShut();S._mcvP=null;_scanResume=P.cam;showCheckinModal(id); // as a ticket's scan: the camera is back after Confirm
}
function _mcvBooking(id){_mcvAway(()=>_bdxOpen(id));}
function _mcvSale(){
  const P=S._mcvP;if(!P)return;
  const d=P.d,cart=S._ctCart||[];
  if(cart.length&&S._ctCustId!==d.id){(S._ctHeld||(S._ctHeld=[])).push({custId:S._ctCustId||'',cust:S._ctCust||'',lines:cart});S._ctCart=[];} // another customer's sale waits, and comes back after this receipt
  S._ctCustId=d.id;S._ctCust=d.card.name||'';
  _mcvShut();S._mcvBack={code:P.code,cid:d.id};setStaffTab('cashier');
}
// On today's booking where there is one (the doors, to pick the number), else a rental of their own with the number typed.
function _mcvLocker(){
  const P=S._mcvP;if(!P)return;
  const b=_mcvDay(P.d).find(x=>!x.friend&&x.status!=='done'&&_qGet(x.id)),id=P.d.id;
  _mcvAway(b?()=>_lkAssignOpen(b.id):()=>{_lkRentOpen('',todayStr());_lkRentPick(id);});
}
function _mcvBook(sid){
  const P=S._mcvP,s=_sessGet(sid),f=_sr3kWiFn(s);if(!P||!f)return;
  const c=_custById(P.d.id);
  _mcvAway(()=>{
    if(S.staffTab==='queue')setSfSession(sid);else S.sfSession=sid;
    if(f==='_sr3kWalk')_sr3kWalk((c&&c.phone)||P.d.card.name);else{showWalkinModal();_wiPickCust(P.d.id);}
  });
}
function _mcvAcct(){const P=S._mcvP;if(P)_mcvAway(()=>openAccountHistory(P.d.id,false));}
function _mcvTog(k){const P=S._mcvP;if(!P)return;P[k]=!P[k];_mcvDraw();_bdgStrips();const b=document.getElementById('mcv-'+k);if(b)b.focus({preventScroll:true});}
const _MCV_ON=['waiting','waitlist','active','done'];
function _mcvDay(d){return d.bookings.filter(b=>b.date===d.today&&_MCV_ON.includes(b.status));}
// What a booking still owes: a ride already ridden, or today's; not a place on the waitlist, nor a friend's own.
function _mcvOwe(b,d){const e=!b.friend&&(b.status==='active'||b.status==='done'||(b.status==='waiting'&&b.date===d.today))&&_qGet(b.id);return e?_scnOwe(e):0;}
function _mcvRide(b){const s=_sessGet(b.sid);return s?_sessShortG(s):t('snJcc');}
function _mcvBike(id){const b=id&&(S.bikes||[]).find(x=>x.id===id);return b?b.name:'';}
function _mcvRow(b,d){
  const e=_qGet(b.id),s=_sessGet(b.sid),owe=_mcvOwe(b,d),on=b.date===d.today;
  const sub=[on?'':shortDate(b.date),s?sessionTime(s):'',b.num?'#'+b.num:'',b.type&&!['Any','None'].includes(b.type)?[typeLabel(b.type),b.size].filter(Boolean).join(' '):'',_mcvBike(b.bike),b.friend?`${t('palOne')}: ${b.name}`:''].filter(Boolean);
  const x=`<span class="mcv-r-t"><b>${esc(_mcvRide(b))}</b><span>${sub.map(v=>`<bdi>${esc(v)}</bdi>`).join(' · ')}</span>${b.note?`<span>${esc(t('deskNoteTitle'))}: <bdi>${esc(b.note)}</bdi></span>`:''}</span>
    <span class="mcv-r-s">${owe?`<span class="mcv-owe">${esc(t('ptUnpaid'))} ${_money(owe)}</span>`:''}${statusBadgeFor(e||{status:b.status})}</span>`;
  const go=on&&(b.status==='waiting'||b.status==='waitlist')&&e&&_editOk('queue');
  return`<li>${e?`<button type="button" class="mcv-r" data-on-click="${_on('_mcvBooking',b.id)}">${x}</button>`:`<div class="mcv-r">${x}</div>`}${go?`<button type="button" class="btn-primary mcv-go" data-on-click="${_on('_mcvCheckIn',b.id)}">${esc(t('checkInBtn'))}</button>`:''}</li>`;
}
function _mcvSec(title,body){return`<section class="mcv-s"><h3>${esc(title)}</h3>${body}</section>`;}
function _mcvList(l,d){return`<ul class="mcv-l">${l.map(b=>_mcvRow(b,d)).join('')}</ul>`;}
// Rides a walk-in can join today, when the member has no booking of their own.
function _mcvJoin(d){
  if(!_editOk('queue')||_mcvDay(d).some(b=>!b.friend))return'';
  const l=allSessions().filter(s=>String(s.session_date||s.id).slice(0,10)===d.today&&s.status!=='deleted'&&!s.cancelled_at&&_sr3kWiFn(s)&&(isAdmin()||!_isApprovalRide(s))).sort(_sessOrder);
  return l.map(s=>`<button type="button" class="btn-primary mcv-go" data-on-click="${_on('_mcvBook',s.id)}">${esc(t('mcvBook'))}${l.length>1||_sessFull(s)?`<span>${esc(_sessShortG(s))}${_sessFull(s)?` (${esc(t('statusFull'))})`:''}</span>`:''}</button>`).join('');
}
function _mcvDraw(){
  const P=S._mcvP;if(!P)return;
  let m=document.getElementById('mcv');if(!m){m=document.createElement('div');m.id='mcv';document.body.appendChild(m);}
  const d=P.d,c=d.card,u=d.usual||{},box=m.querySelector('.mcv-box'),top=box?box.scrollTop:0;
  const day=_mcvDay(d),next=d.bookings.filter(b=>b.date>d.today&&['waiting','waitlist'].includes(b.status)).reverse(),past=d.bookings.filter(b=>!day.includes(b)&&!next.includes(b));
  const ti=c.title?(S.lang==='ar'&&c.title.ar)||c.title.en||c.title.ar:'';
  const since=/^\d{4}-\d{2}$/.test(c.since||'')?`${t('mcdSince')} ${_fmtD(new Date(c.since+'-15T12:00:00+03:00'),{month:'short',year:'numeric',timeZone:KSA_TZ})}`:'';
  const owes=d.bookings.map(b=>[_mcvRide(b)+(b.date===d.today?'':' · '+shortDate(b.date)),_mcvOwe(b,d)]).filter(x=>x[1]).concat(d.sales.map(x=>[x.name,Number(x.sum)||0]).filter(x=>x[1]));
  const warn=[d.no_waiver&&t('qYNoWv'),d.no_contact&&t('runEmNone')].filter(Boolean);
  const held=d.lockers.map(l=>[l.code?`${t('lkTitle')} ${l.code}`:t('lkTitle'),[l.day===d.today?'':shortDate(l.day),_lkPeriodTxt(l.period),l.status==='in_use'?t('lkInUse'):''].filter(Boolean).join(' · ')])
    .concat(d.orders.map(o=>[`${t('mcvPickup')}: ${o.kind==='store'?'MM-':''}${o.no}`,t(o.kind==='store'?'tabStore':'mrcTitle')]));
  const facts=[[t('mcvUsual'),[u.type||u.pref?typeLabel(u.type||u.pref):'',u.size].filter(Boolean).join(' ')],[t('mcvLast'),_mcvBike(u.bike)],[t('heightLabel'),u.height?`${u.height} ${t('cmUnit')}`:''],[t('wpTitle'),d.points==null?'':String(+d.points)]].filter(x=>x[1]);
  const kv=l=>`<dl class="mcv-kv">${l.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd><bdi>${esc(v)}</bdi></dd></div>`).join('')}</dl>`;
  const sale=_deskTabOk('cashier')&&_editOk('cashier'),lock=_deskTabOk('lockers')&&_editOk('lockers'),join=_mcvJoin(d);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_mcvBg',_EV,_EL)}"><div class="modal-box mcv-box" role="dialog" aria-modal="true" aria-labelledby="mcv-h">
    <div class="mcv-head"><div><h2 class="modal-title" id="mcv-h"><bdi>${esc(c.name||'')}</bdi></h2>
      <div class="mcv-who"><span class="mcv-chip">${esc(t('mcdMember'))}</span><span>${[_mrTier(+c.rides||0).name,ti,since].filter(Boolean).map(esc).join(' · ')}</span></div></div>
      <button type="button" class="chrome-xt x-close" data-on-click="${_on('_mcvClose')}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
    ${owes.length?`<div class="mcv-due" role="status"><b><span>${esc(t('ptUnpaid'))}</span>${_money(owes.reduce((a,x)=>a+x[1],0))}</b>${owes.map(x=>`<span><bdi>${esc(x[0])}</bdi>${_money(x[1])}</span>`).join('')}</div>`:''}
    ${warn.length?`<ul class="mcv-warn">${warn.map(x=>`<li>${_artIcon('warn',16)}<span>${esc(x)}</span></li>`).join('')}</ul>`:''}
    ${d.notes.length?`<ul class="mcv-notes" aria-label="${esc(t('zvNotes'))}">${d.notes.map(n=>`<li><bdi dir="auto">${esc(n.body)}</bdi><span>${esc([n.by,fmtStamp(n.at)].filter(Boolean).join(' · '))}</span></li>`).join('')}</ul>`:''}
    ${_mcvSec(t('logToday'),(day.length?_mcvList(day,d):`<p class="mcv-none">${esc(t('mcvNone'))}</p>`)+join)}
    ${sale||lock?`<div class="mcv-acts">${sale?`<button type="button" class="btn-secondary" id="mcv-sale" data-on-click="${_on('_mcvSale')}">${esc(t('mcvProduct'))}</button>`:''}${lock?`<button type="button" class="btn-secondary" id="mcv-lock" data-on-click="${_on('_mcvLocker')}">${esc(t('mcvLocker'))}</button>`:''}</div>`:''}
    ${held.length?kv(held):''}
    ${next.length?_mcvSec(`${t('ahUpcoming')} (${next.length})`,_mcvList(next,d)):''}
    ${past.length?`<button type="button" class="btn-secondary mcv-more" id="mcv-past" aria-expanded="${P.past}" data-on-click="${_on('_mcvTog','past')}">${esc(t('mrSecPast'))} (${past.length})</button>${P.past?_mcvList(past,d):''}`:''}
    ${facts.length?kv(facts):''}
    ${_bdgSecHtml(d.id)}
    ${d.scans.length?`<button type="button" class="btn-secondary mcv-more" id="mcv-log" aria-expanded="${P.log}" data-on-click="${_on('_mcvTog','log')}">${esc(t('mcvLog'))} (${d.scans.length})</button>${P.log?kv(d.scans.map(x=>[fmtStamp(x.at),x.by||''])):''}`:''}
    <div class="modal-footer">${_deskTabOk('community')?`<button type="button" class="btn-secondary" data-on-click="${_on('_mcvAcct')}">${esc(t('ibgOpenAcct'))}</button>`:''}<button type="button" class="btn-primary" data-on-click="${_on('_mcvClose')}">${esc(t('closeBtn'))}</button></div>
  </div></div>`;
  const b=m.querySelector('.mcv-box');if(top)b.scrollTop=top;
}

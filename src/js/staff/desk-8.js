// ── Last feedback at check-in (the user, 2026-11-18, item 3 of the proposed Bookings features) ─────────────────────────────
// The check-in drawer (_ciPaint's and the Saturday one, through _s10W) shows the rider's last rating and incidents when there
// is something to act on before the ride: a comment, a reason given for a low score, a rating tag, a bike or headline score
// under 10, an incident. Nothing otherwise. The ratings are read off the bookings the device holds (the year, every column);
// the incidents off the account's one read (_incNeed 'customer_id', once a page). A rating is the account's (a party rates
// once, on its first rider), so it shows on the account's own rider: the night's row in the account's name, else its first
// row there. An incident names its rider (rider_name). Calm (the drawer's note look) unless a score is 3 or under or there
// is an incident. No account, nothing.
const LFB_LOW=3;
function _lfbN(v){return String(v||'').trim().toLowerCase();}
function _lfbDay(x){return String(x.sessionDate||x.sessionId||'').slice(0,10);}
function _lfbBox(e){
  const cid=e&&e.customerId?String(e.customerId):'';if(!cid)return'';
  _incNeed('customer_id',cid);
  const c=_custById(cid),k=_n6cRideKey(e),nm=_lfbN(e.name);
  const own=(_qBySession().get(e.sessionId)||[]).filter(x=>String(x.customerId)===cid&&x.status!=='cancelled'&&x.status!=='removed').sort((a,b)=>(a.queueNum||0)-(b.queueNum||0));
  const me=own.find(x=>c&&_lfbN(x.name)===_lfbN(c.name))||own[0];
  const r=me&&me.id===e.id?(_ahByCust().get(cid)||[]).filter(x=>x.sessionId!==e.sessionId&&_n6cRideKey(x)<k&&(x.ratingDetail||x.ratingBike||x.ratingExp||x.feedback||(x.ratingTags||[]).length)).sort((a,b)=>_n6cRideKey(b).localeCompare(_n6cRideKey(a)))[0]:null;
  // the incidents of that ride, and the account's latest on an earlier booking when it is more recent than that ride
  const inc=_incRows('customer_id',cid).filter(i=>String(i.session_id)!==String(e.sessionId)&&String(i.booking_id)!==String(e.id)&&(!i.rider_name||_lfbN(i.rider_name)===nm));
  const rd=r?_lfbDay(r):'',L=r?inc.filter(i=>String(i.session_id)===String(r.sessionId)):[],top=inc[0];
  if(top&&!L.includes(top)&&(!r||Date.parse(top.happened_at)>Date.parse(rd+'T23:59:59+03:00')))L.push(top);
  const d=r&&r.ratingDetail,why=d&&d.why?Object.keys(d.why).filter(q=>String(d.why[q]||'').trim()):[],tags=r&&Array.isArray(r.ratingTags)?r.ratingTags:[],note=r?String(r.feedback||'').trim():'';
  const _lnc=_ncEntry(e),sc=r?[[t('rateBikeLabel'),_lnc?null:r.ratingBike],[t(d&&d.form==='rental'&&d.s&&d.s.experience==null?'rgQ_service':'rateExpLabel'),r.ratingExp]].filter(x=>x[1]>=1):[];
  if(!(note||why.length||tags.length||sc.some(x=>x[1]<10)||L.length))return'';
  const bad=L.length||sc.some(x=>x[1]<=LFB_LOW),s=r&&_sessGet(r.sessionId),s0=_sessGet(e.sessionId);
  const h=r?shortDate(rd)+(s&&(!s0||_rideKind(s)!==_rideKind(s0))?' · '+_evName(s):''):'';
  return`<div class="lfb${bad?' lfb-bad':''}" role="note" aria-label="${esc(t(_lnc?'lfbTitleNc':'lfbTitle'))}"><div class="lfb-h">${_artIcon(bad?'warn':'star',12)} <b>${esc(t(_lnc?'lfbTitleNc':'lfbTitle'))}</b>${h?' · '+esc(h):''}</div>`
    +(sc.length?`<div class="lfb-sc">${sc.map(([l,v])=>`<span class="${v<=LFB_LOW?'lfb-lo':v<10?'lfb-mid':'lfb-top'}">${esc(l)} <b class="num">${v}/10</b></span>`).join('')}</div>`:'')
    +(tags.length?`<div class="lfb-tags">${tags.map(x=>`<span>${esc(RATE_TAGS.includes(x)?_rateTagLabel(x):String(x))}</span>`).join('')}</div>`:'')
    +why.map(q=>`<div class="lfb-why"><b>${esc(_rgLabel(q,''))}:</b> <bdi>${esc(d.why[q])}</bdi></div>`).join('')
    +(note?`<div class="lfb-note"><bdi>${esc(note)}</bdi></div>`:'')
    +(L.length?`<ul class="inc-list lfb-inc">${L.map(i=>_incLi(i)).join('')}</ul>`:'')+'</div>';
}
// ── The rider's note for the desk (item 9, the user, 2026-11-19: "Staff see it on the booking") ─────────────────────────────
// In the check-in drawer beside the last ride (_lfbBox): the booking's note, on whichever of its riders checks in. Read-only.
function _dntCi(e){
  const live=x=>x.status==='waiting'||x.status==='waitlist'||x.status==='active';
  const n=e&&live(e)&&(e.riderNote||(e.customerId&&(getQueue().find(x=>x.customerId===e.customerId&&x.sessionId===e.sessionId&&live(x)&&x.riderNote)||{}).riderNote));
  return n?`<div class="lfb dnt-ci" role="note" aria-label="${esc(t('dntRider'))}"><div class="lfb-h">${_artIcon('chat',12)} <b>${esc(t('dntRider'))}</b></div><div class="lfb-note"><bdi>${esc(n)}</bdi></div></div>`:'';
}
// The roster row's mark, tapped: the whole note in the centred pop-up (as a tag's tap, _tagInfo); the row does not open too.
function _dntOpen(id,ev){
  const e=_qGet(id),m=document.getElementById('confirm-modal');
  if(ev){ev.stopPropagation();ev.preventDefault();}
  if(!e||!e.riderNote||!m||m.style.display==='block')return;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_confirmDialog_1",_EV,_EL)}">
    <div class="confirm-box tag-info" role="dialog" aria-modal="true" aria-labelledby="dlgt-dnt">
      <div class="chrome-dh10"><div class="chrome-dt" id="dlgt-dnt">${esc(t('dntRider'))} · <bdi dir="ltr">#${esc(String(e.queueNum??''))}</bdi> ${esc(e.name||'')}</div>
        <button type="button" data-on-click="${_on("closeConfirm")}" aria-label="${t('closeBtn')}" class="chrome-xt x-close">&times;</button></div>
      <div class="chrome-dbody tag-info-d"><p><bdi>${esc(e.riderNote)}</bdi></p></div>
      <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_dntStOpen',e.id)}">${t('editBtn')}</button></div>
    </div></div>`;
  const x=m.querySelector('.x-close');if(x)try{x.focus({preventScroll:true});}catch(_){}
}
// ── Store order to hand over (N15, the user, 2026-11-18: "do all" of the Store and Experiences report; staging) ─────────────
// A rider who chose "At my next session" at the website's checkout (store_checkout_plus 'session') gets the order at the
// check-in: the drawer names it beside their booking (the order's handover_entry), with Handed over (the order delivered,
// staff_store_order_set). One read of staff_store_session_handovers a night, again after a minute; only where the database
// has the store (S._storeReady), and a database without the function is never asked again this page.
function _sxhBox(e){
  if(!S._storeReady||!e||S._sxhGone)return'';
  const H=S._sxh||(S._sxh={}),sid=String(e.sessionId||''),x=H[sid];
  if(!x||(!x.busy&&Date.now()-x.at>6e4))_sxhLoad(sid);
  const os=((x&&x.L)||[]).filter(o=>o.entry===e.id&&!o.gone);if(!os.length)return'';
  const w=_editOk('queue'),li=o=>(o.items||[]).map(i=>(Number(i.qty)>1?i.qty+' × ':'')+[i.name,i.variant].filter(Boolean).join(' · ')).join(', ');
  return`<div class="sxh" role="note" aria-label="${esc(t('sxhTitle'))}"><div class="sxh-h">${_artIcon('box',12)} <b>${esc(t('sxhTitle'))}</b></div>${os.map(o=>`<div class="sxh-o"><span><bdi dir="ltr">MM-${esc(String(o.no))}</bdi> · <bdi>${esc(li(o))}</bdi></span>${w?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_sxhDone',o.id,sid)}"${o.busy?' disabled aria-busy="true"':''}>${esc(t('sxhDone'))}</button>`:''}</div>`).join('')}</div>`;
}
async function _sxhLoad(sid){
  const H=S._sxh||(S._sxh={}),x=H[sid]=H[sid]||{at:0,L:null};x.busy=1;x.at=Date.now();
  let r;try{r=await sb.rpc('staff_store_session_handovers',{p_session:sid});}catch(err){r={error:err};}
  x.busy=0;
  if(r.error){if(_rpcAbsent(r.error))S._sxhGone=1;return;}
  x.L=Array.isArray(r.data)?r.data:[];
  const e=S._ciId&&_qGet(S._ciId);if(e&&String(e.sessionId)===sid)renderCheckinModal();
}
async function _sxhDone(id,sid){
  if(_roNow()){_roRefusal();return;}
  const x=(S._sxh||{})[sid],o=x&&(x.L||[]).find(y=>y.id===id);if(!o||o.busy)return;
  o.busy=1;renderCheckinModal();
  let r;try{r=await sb.rpc('staff_store_order_set',{p_order:id,p_status:'delivered',p_note:null,p_courier:null,p_tracking:null});}catch(err){r={error:err};}
  o.busy=0;
  if(r.error)toast(_rpcSay(r.error),'error');
  else{o.gone=1;haptic();toast(t('sxhDoneT').replace('{0}','MM-'+o.no));logAction(`${t('sxhTitle')}: MM-${o.no}`,{k:'store',e:'store_order',id});}
  renderCheckinModal();
}
// ── Book next week (the user, 2026-11-18, item 4) ─────────────────────────────────────────────────────────────────────────
// The next session of a booking's kind (_rideKind) after its night: the first one not deleted, called off or a draft, today
// or later; it must be open, within 14 days of the night and one the walk-in form takes (not _noWalkin; an approval ride for
// admins), else there is none. A one-off named event (BNW_ONE) has no next. Kept per session while S.sessions and the day hold.
// The ⋯ menu's tile (_bnwItem, through _s10W), the First-timers pop-up and the close-night checklist open the walk-in form
// (_bnwOpen: the form the account window's New booking opens, with every guard of a desk add) on that session, with the
// account linked and the riders of tonight's party (names, heights, the type each rode; one the next session does not
// offer falls back to Any, as the booking editor's move does). Nothing else is carried: no code, no on the house, no price.
const BNW_ONE=['event','snd96','runher','vlap','arena','defe5k','rm10k','blood','ktri','t100r','paint','alula','ktbus','tyouth'],BNW_LIVE=['waiting','waitlist','active'];
let _bnwM=null;
function _bnwD(s){return String(s.session_date||s.id).slice(0,10);}
function _bnwNextOf(sid){
  const A=S.sessions||[],td=todayStr(),M=_bnwM&&_bnwM.A===A&&_bnwM.n===A.length&&_bnwM.td===td?_bnwM:(_bnwM={A,n:A.length,td,m:new Map()});
  sid=String(sid);if(M.m.has(sid))return M.m.get(sid);
  const s=_sessGet(sid),k=s&&_rideKind(s);let n=null;
  if(s&&!BNW_ONE.includes(k)){
    const d=_bnwD(s),lim=new Date(Date.parse(d+'T12:00:00Z')+14*864e5).toISOString().slice(0,10);
    const x=A.filter(y=>_bnwD(y)>d&&_bnwD(y)>=td&&y.status!=='deleted'&&!y.draft&&!y.cancelled_at&&_rideKind(y)===k).sort(_sessOrder)[0];
    if(x&&x.status==='open'&&_bnwD(x)<=lim&&!_noWalkin(x)&&(isAdmin()||!_isApprovalRide(x)))n=x;
  }
  M.m.set(sid,n);return n;
}
function _bnwHas(cid,sid){return(_ahByCust().get(String(cid))||[]).some(x=>x.sessionId===sid&&BNW_LIVE.includes(x.status));}
// A booking's next ride: a booking with an account, waiting, on a bike or done, whose account holds no live booking on it yet.
function _bnwFor(e){
  if(!e||!e.customerId||!['waiting','active','done'].includes(e.status))return null;
  const n=_bnwNextOf(e.sessionId);return n&&!_bnwHas(e.customerId,n.id)?n:null;
}
function _bnwItem(e){
  const n=_editOk('queue')&&_bnwFor(e);
  return n?{label:`${_artIcon('ticket',12)} ${t('bnwMenu')} · ${shortDate(_bnwD(n))}`,run:`_bnwOpen('${e.id}')`,act:()=>_bnwOpen(e.id)}:null;
}
function _bnwOpen(id){
  const e=_qGet(id),n=_bnwFor(e);if(!n){toast(t('noSessionsAvail'),'warning');return;}
  const cid=String(e.customerId),c=_custById(cid)||{},ok=bikeTypeOpts(_ownOffered(n),_noCarbon(n)),bk=_needsBike(n);
  const ty=x=>{if(!bk)return'';const v=resolvedType(x);return ok.includes(v)?v:'Any';};
  // the party's riders tonight, less one whose own account already holds the next ride; the account's own rider first
  const p=_partyOf(e).filter(x=>['waiting','active','done'].includes(x.status)&&!(x.customerId&&String(x.customerId)!==cid&&_bnwHas(x.customerId,n.id)));
  let i=p.findIndex(x=>String(x.customerId)===cid&&_lfbN(x.name)===_lfbN(c.name));if(i<0)i=Math.max(0,p.indexOf(e));
  const r0=p[i]||e;
  closeWalkinModal();
  Object.assign(S,{_wiBnw:n.id,_wiType:ty(r0),_wiRiders:p.filter((_,j)=>j!==i).map(x=>({name:x.name||'',height:x.height?String(x.height):'',type:ty(x)}))});
  showWalkinModal();
  const f=(k,v)=>{const el=document.getElementById(k);if(el)el.value=v;return el;},ph=r0.phone||c.phone||'',h=String(r0.height||c.height||'');
  if(!f('wi-name',r0.name||c.name||''))return;
  f('wi-phone',ph);f('wi-height',h);
  S._wiCustId=cid;S._wiAuto={phone:ph,height:h}; // as an account picked in the form: another pick replaces them
  _wiStockHint();
  const el=document.getElementById('wi-phone');if(el)el.focus();
}
// The account's next live booking after this one's night, of any kind (none: null).
function _bnwLater(e){const d=_lfbDay(e);return(_ahByCust().get(String(e.customerId))||[]).filter(x=>BNW_LIVE.includes(x.status)&&_lfbDay(x)>d).sort((a,b)=>_lfbDay(a).localeCompare(_lfbDay(b)))[0]||null;}
// Tonight's first-timers (_n6cIsFirst) on these nights in these states, one per account (its rider in the account's name, else its first).
function _bnwFts(sids,st){
  const m=new Map();
  sids.forEach(sid=>(_qBySession().get(sid)||[]).filter(e=>st.includes(e.status)&&_n6cIsFirst(e)).sort((a,b)=>(a.queueNum||0)-(b.queueNum||0)).forEach(e=>{
    const k=String(e.customerId),c=_custById(k),p=m.get(k);if(!p||(c&&_lfbN(e.name)===_lfbN(c.name)&&_lfbN(p.name)!==_lfbN(c.name)))m.set(k,e);}));
  return[...m.values()];
}
// The First-timers pop-up's top: tonight's first riders, each Booked again (with the date) or Book next week.
function _bnwFtHtml(ft){
  if(!ft.length)return'';
  return`<h3 class="bnw-ft-h">${esc(t('bnwTonight'))} (${ft.length})</h3><ul class="bnw-ft">${ft.map(e=>{const a=_bnwLater(e),n=!a&&_editOk('queue')&&_bnwFor(e);
    return`<li class="bnw-ft-row"><div class="n6c-ft-who"><b><bdi>${esc(e.name||'')}</bdi></b><div class="am-meta"><bdi dir="ltr">#${esc(String(e.queueNum??''))}</bdi></div></div><div class="n6c-ft-acts">${a?`<span class="bnw-again">${_artIcon('boxOn',13)} ${esc(t('bnwAgain'))} · ${esc(shortDate(_lfbDay(a)))}</span>`:n?`<button type="button" class="btn-sm btn-secondary bnw-go" data-on-click="${_on(['closeConfirm'],['_bnwOpen',e.id])}">${_artIcon('ticket',13)} ${esc(t('bnwMenu'))} · ${esc(shortDate(_bnwD(n)))}</button>`:''}</div></li>`;}).join('')}</ul>`;
}
// The close-night list's item (_ckAuto 'Rebook'): the first-timers still without a later booking, each with Book next week, and
// one staff tick (session_checks item 'rebook') that passes the item as Leave owing does a rider.
function _bnwCkActs(x,w){
  return x.no.map(e=>{const n=w&&_bnwFor(e);return`<div class="ck-owe-r"><span><bdi>${esc(_ckWho(e))}</bdi></span>${n?`<button type="button" class="btn-sm btn-muted bnw-go" data-on-click="${_on(['_dkClose'],['_bnwOpen',e.id])}">${_artIcon('ticket',13)} ${esc(t('bnwMenu'))}</button>`:''}</div>`;}).join('')
    +(x.no.length?`<div class="ck-owe-r"><span></span><button type="button" class="btn-sm btn-muted ck-left" id="ck-rebook" aria-pressed="${!!x.tk}"${w?` data-on-click="${_on('_ckTick','rebook')}"`:' disabled'}>${_artIcon(x.tk?'boxOn':'boxOff',14)} ${esc(t('bnwCkTick'))}</button></div>`:'');
}

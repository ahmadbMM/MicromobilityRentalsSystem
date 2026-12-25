async function _nlOpen(sid){
  if(!_langLoaded('ar'))await loadLangPack('ar'); // the message's Arabic half
  const s=_sessDisp(sid);if(!s)return;
  const g=S._nlg={sid,lang:S.lang==='ar'?'ar':'en',txt:{}},off=!!s.cancelled_at||s.ride_status==='cancelled',was=S.lang;
  // the message says what stands now, in English and in Arabic: the ride, its date, then the time and the place or that it is off
  for(const l of['en','ar'])try{
    S.lang=l;const why=(OFF_WHY.find(o=>o[0]===s.off_reason&&o[0]!=='other')||[])[1],d=_fmtD(String(s.session_date||s.id).slice(0,10)+'T12:00:00Z',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'},l==='ar'?'ar-u-ca-gregory-nu-latn':'en-GB');
    g.txt[l]=t(off?'nlMsgOff':'nlMsg').replace('{0}',_evName(s)).replace('{1}',d)+(off?why?' '+t(why)+'.':'':' '+t('nlMsgNow').replace('{0}',sessionTime(s)).replace('{1}',_venueName(s)))+' '+location.origin+'/my-bookings';
  }finally{S.lang=was;}
  _nlPaint();
}
function _nlLang(l){const g=S._nlg;if(g){g.lang=l;_nlPaint();}}
function _nlText(v){const g=S._nlg;if(!g)return;g.txt[g.lang]=v;const q=encodeURIComponent(v);document.querySelectorAll('.nl-dlg a[data-wa]').forEach(a=>{a.href='https://wa.me/'+a.dataset.wa+'?text='+q;});}
function _nlPaint(){
  const g=S._nlg,m=document.getElementById('confirm-modal'),s=g&&_sessGet(g.sid);if(!s||!m)return;
  const txt=g.txt[g.lang],q=encodeURIComponent(txt),L=_nlWho(g.sid);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_tkActs_bd',_EV,_EL)}"><div class="confirm-box seg-dlg nsr-dlg nl-dlg" role="dialog" aria-modal="true" aria-labelledby="nl-title">
    <div class="bdg-head"><h2 class="bdg-title" id="nl-title">${esc(t('nlBtn').replace('{0}',L.length))} · <bdi>${esc(_evName(s)+' '+shortDate(s.session_date||s.id))}</bdi></h2><button type="button" class="bdg-x x-close" data-on-click="${_on('closeConfirm')}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
    <div class="seg-body"><div class="toggle-group" role="group" aria-label="${esc(t('sr3wWaMsg'))}">${[['en','English'],['ar','العربية']].map(([v,l])=>`<button type="button" class="toggle-btn${g.lang===v?' active':''}" aria-pressed="${g.lang===v}" lang="${v}" data-on-click="${_on('_nlLang',v)}">${l}</button>`).join('')}</div>
      <div class="form-group"><label for="nl-t">${esc(t('sr3wWaMsg'))}</label><textarea id="nl-t" rows="4" dir="auto" data-on-input="${_on('_nlText',_P('value'))}">${esc(txt)}</textarea></div>
      <ul class="nl-list">${L.map(e=>{const p=_waDigits(_waNum(e.customerId&&_custById(e.customerId))||e.phone);return`<li><b dir="auto">${esc(e.name||'')}</b>${p?`<a class="btn-sm btn-green" target="_blank" rel="noopener"${_piiAttrs('whatsapp',e.customerId,e.id)} data-wa="${esc(p)}" href="https://wa.me/${esc(p)}?text=${esc(q)}">${_artIcon('whatsapp',13)} WhatsApp</a>`:''}</li>`;}).join('')}</ul></div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${esc(t('closeBtn'))}</button></div>
  </div></div>`;
}
// The header's way in: in sight from the release time (due), in the Session tools before it.
function _nsrBtn(sid,due){
  const s=_sessGet(sid),n=s?_nsrRows(sid).length:0;
  if(!n||(Date.now()>=_nsrAt(s))!==!!due)return'';
  return`<button type="button" class="btn-sm btn-muted rq-nw nsr-open" aria-haspopup="dialog" data-on-click="${_on('_nsrOpen',sid)}">${_artIcon('clock',13)} ${esc(t('nsrBtn'))} (${n})</button>`;
}
// On the night staff give every place by hand, whatever the setting: the list is one tap away from bike collection until the ride is
// over, with how many of the waiting riders are here (the owner's pick 57, 2026-12-25).
function _wtNight(s){const tm=s&&_stcTm(s);return!!tm&&Date.now()>=Math.min(tm.go,tm.st)-6e5&&!_sessEnded(s);}
function _wtHeadBtn(sid){
  const s=_sessGet(sid),L=s&&(_wtNight(s)||s.wl_closed_at)?_wlLine(sid):[],n=L.filter(e=>e.hereAt).length;if(!L.length)return'';
  return`<button type="button" class="btn-sm btn-muted rq-nw wl-open" aria-haspopup="dialog" data-on-click="${_on("openWlOffers",sid)}">${_artIcon('promote',13)} ${esc(t('waitlistLabel'))} (${L.length})${n?' · '+esc(t('wtHereN').replace('{0}',n)):''}</button>`;
}
// The Release no-shows dialog (_nsrBtn opens it; the desk part).
function _nsrOpen(sid){
  if(!_sessGet(sid))return;
  if(!_editOk('queue')){toast(t('roMode'),'info');return;}
  const ae=document.activeElement;
  S._nsr={sid,tick:null,busy:false,done:-1,err:'',ret:ae&&ae!==document.body?ae:null};
  _nsrPaint();
}
// Said running late (the rider or staff), or a check-in state that counts as in: not ticked for them.
function _nsrComing(e){return _rlMin(e)?t('rlSaidOpt'):_srlOn(e)?_srlTxt(e):_n6cStIn(e)?_n6cStLabel(_n6cStOf(e)):'';}
function _nsrClose(){const g=S._nsr;S._nsr=null;closeConfirm();const r=g&&g.ret;if(r&&document.contains(r))try{r.focus({preventScroll:true});}catch(_){}}
function _on_nsr_bd(event,el){if(event.target===el&&!(S._nsr&&S._nsr.busy))_nsrClose();}
// A tick changes the count on Mark N no-show in place (a repaint would take the focus off the box).
function _nsrTick(id){const g=S._nsr;if(!g||g.busy)return;g.tick.has(id)?g.tick.delete(id):g.tick.add(id);g.err='';
  const m=document.getElementById('confirm-modal'),b=m&&m.querySelector('.nsr-go'),er=m&&m.querySelector('.nsr-dlg .set-err');
  if(b)b.textContent=t('nsrMark').replace('{0}',String(g.tick.size));if(er)er.textContent='';}
function _nsrAll(){const g=S._nsr;if(!g||g.busy)return;const r=_nsrRows(g.sid);g.tick=new Set(r.every(e=>g.tick.has(e.id))?[]:r.map(e=>e.id));g.err='';_nsrPaint();}
async function _nsrMinSet(v){
  const g=S._nsr,s=g&&_sessGet(g.sid);if(!s||!isAdmin())return;
  const n=Number(_asciiDigits(String(v||'').trim()));
  if(!Number.isInteger(n)||n<0||n>180){g.err=t('bizRangeErr').replace('{0}',0).replace('{1}',180);_nsrPaint();return;}
  const o=_biz('ns_release_min',null),k=_rideKind(s);
  if(await _bizSave({ns_release_min:{...(o&&typeof o==='object'?o:{}),[k]:n}},t('bizSavedLog').replace('{0}',t('nsrBtn')+' · '+_evKindName(k)))){g.tick=null;g.err='';}
  if(S._nsr===g)_nsrPaint();
}
async function _nsrGo(){
  const g=S._nsr;if(!g||g.busy)return;
  const ids=_nsrRows(g.sid).filter(e=>g.tick.has(e.id)).map(e=>e.id);
  if(!ids.length){g.err=t('nsrPick');_nsrPaint();return;} // never greyed: the tap says why
  g.busy=true;g.err='';_nsrPaint();
  let n=0;try{n=await _noShowMany(ids,true)||0;}finally{g.busy=false;}
  if(S._nsr!==g)return;
  if(n)g.done=n;else g.err=t('errChangedElsewhere');
  _nsrPaint();
}
function _nsrWalk(){const g=S._nsr,f=g&&_sr3kWiFn(_sessGet(g.sid));_nsrClose();if(f&&typeof globalThis[f]==='function')globalThis[f]();}
function _nsrWl(){const g=S._nsr;if(!g)return;const sid=g.sid;_nsrClose();openWlOffers(sid);}
function _nsrPaint(){
  const g=S._nsr,m=document.getElementById('confirm-modal');if(!g||!m)return;
  const s=_sessGet(g.sid);if(!s){_nsrClose();return;}
  const rows=_nsrRows(g.sid),at=_nsrAt(s),due=Date.now()>=at,dis=g.busy?' disabled':'';
  if(!g.tick)g.tick=new Set(due?rows.filter(e=>!_nsrComing(e)).map(e=>e.id):[]);
  for(const id of[...g.tick])if(!rows.some(e=>e.id===id))g.tick.delete(id);
  const hm=ms=>fmt12h(_fmtD(new Date(ms),{timeZone:KSA_TZ,hour:'2-digit',minute:'2-digit',hour12:false},'en-GB'));
  const k=_rideKind(s),min=_nsrMin(s),nT=g.tick.size;
  let body,acts;
  if(g.done>=0){
    const free=_wlFree(g.sid),wl=_wlLine(g.sid).length,wf=_sr3kWiFn(s);
    body=`<p class="nsr-done" role="status">${esc(t('nsrDone').replace('{0}',String(g.done)))}</p>`
      +(free?`<p class="nsr-free"><b>${esc((free===1?t('nsrFree1'):t('nsrFree')).replace('{0}',String(free)))}</b></p>`:'');
    acts=`${free&&wf?`<button type="button" class="btn-primary nsr-walk" data-on-click="${_on('_nsrWalk')}">${esc(t('addWalkin'))}</button>`:''}${free&&wl?`<button type="button" class="btn-secondary nsr-wl" data-on-click="${_on('_nsrWl')}">${esc(t('nsrWl').replace('{0}',String(wl)))}</button>`:''}<button type="button" class="btn-secondary" data-on-click="${_on('_nsrClose')}">${esc(t('closeBtn'))}</button>`;
  }else{
    const st=at-min*6e4;
    body=`<div class="am-meta"><bdi>${esc(t('nsrWhen').replace('{0}',hm(st)).replace('{1}',hm(at)))}</bdi></div>`
      +(isAdmin()?`<label class="nsr-min">${esc(t('nsrMinLbl').replace('{0}',_evKindName(k)))} <input type="text" data-num inputmode="numeric" min="0" max="180" step="1" value="${min}" data-on-change="${_on('_nsrMinSet',_P('value'))}"${dis}></label>`:'')
      +(due?'':`<div class="am-meta nsr-early">${esc(t('nsrEarly'))}</div>`)
      +(rows.length?`<div class="nsr-head"><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_nsrAll')}"${dis}>${esc(t('nsrAll'))}</button></div><ul class="nsr-list">${rows.map(e=>{const c=[e.comeTime?t('comeAt').replace('{0}',fmt12h(e.comeTime)):'',_nsrComing(e)].filter(Boolean).join(' · '),pd=e.paid&&!_freeSessIds.has(e.sessionId);
        return`<li><label><input type="checkbox"${g.tick.has(e.id)?' checked':''} data-on-change="${_on('_nsrTick',e.id)}"${dis}> <bdi>#${esc(String(e.queueNum??''))} ${esc(e.name||'')}</bdi>${pd?` <b class="nsr-paid">${esc(t('paidLabel'))}</b>`:''}${c?` <span class="nsr-late">${esc(c)}</span>`:''}</label></li>`;}).join('')}</ul>`
        :`<div class="am-meta">${esc(t('nsrNone'))}</div>`)
      +(_can('undo')?'':`<div class="uc-note">${esc(t('capNoUndo'))}</div>`);
    acts=`<button type="button" class="btn-secondary" data-on-click="${_on('_nsrClose')}"${dis}>${esc(t('closeBtn'))}</button>${rows.length?`<button type="button" class="btn-red nsr-go" data-on-click="${_on('_nsrGo')}"${g.busy?' aria-busy="true"':''}>${esc(t('nsrMark').replace('{0}',String(nT)))}</button>`:''}`;
  }
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_nsr_bd',_EV,_EL)}"><div class="confirm-box seg-dlg nsr-dlg" role="dialog" aria-modal="true" aria-labelledby="nsr-title">
    <div class="bdg-head"><h2 class="bdg-title" id="nsr-title">${esc(t('nsrTitle').replace('{0}',_evName(s)+' '+shortDate(s.session_date||s.id)))}</h2><button type="button" class="bdg-x x-close" data-on-click="${_on('_nsrClose')}" aria-label="${esc(t('closeBtn'))}"${dis}>&times;</button></div>
    <div class="seg-body">${body}<div class="set-err" role="alert">${esc(g.err||'')}</div></div>
    <div class="chrome-dact">${acts}</div>
  </div></div>`;
}
// Owing, live (the staff review, 2026-11-06, BK07): riders on a bike or back tonight who have not paid, and the SAR they owe,
// worked out from the rows in hand. Free rides owe nothing (_brOwes). Tap: the roster lists them; again: everyone.
function _n6bOwing(e,live){return(e.status==='active'||(e.status==='done'&&(!live||live(e))))&&_brOwes(e);}
// The figure counts every rider of the night who still has to pay (the sc round, C04, 2026-12-22): on a bike or back, as
// before, and the riders still expected on a ride dated today, who counted nowhere ("Owing 1" while three more owed at the
// desk). Its tip splits the two. The waitlist and a request not approved yet are not counted: they may not ride.
function _rscOwed(e,live){return _n6bOwing(e,live)||(e.status==='waiting'&&!_dkYUnappr(e)&&_brOwes(e)&&(()=>{const s=_sessGet(e.sessionId);return!!s&&String(s.session_date||s.id||'').slice(0,10)===todayStr();})());}
function _n6bOwingChip(base,live){
  const o=base.filter(e=>_rscOwed(e,live));if(!o.length&&S.sfStatus!=='owing')return'';
  const sar=Math.round(o.reduce((s,e)=>s+_brAmt(e),0)*100)/100,on=S.sfStatus==='owing',nOut=o.filter(e=>_n6bOwing(e,live)).length;
  const tip=t('rscOwingTip').replace('{0}',nOut).replace('{1}',o.length-nOut);
  return`<span class="q-lc-sep" aria-hidden="true">·</span><button type="button" class="q-lc-btn q-lc-owing${on?' active':''}" aria-pressed="${on}" title="${esc(tip)}" data-on-click="${_on("setSfStatus",on?'all':'owing')}"><b class="num">${o.length}</b> ${esc(t('n6bOwing'))} <span class="num">${_money(sar)}</span></button>`;
}
// New since you last looked (the user's item 7, 2026-11-18: "A figure such as 'New 5' for bookings, cancellations and type
// changes since this device last opened the night. Tapping it filters to them. This is for the second shift arriving.").
// Per device and night: cq_nwx {sid: iso} is when this device last looked (written when the night is left: another night,
// another section, the page hidden or closed; the newest NWX_KEEP nights), cq_nwx_ty {sid: {id: type}} what the night held
// then (the newest NWX_TY nights), so a type changed or a booking moved here since can be told; updated_at alone cannot (any
// check-in moves it). A visit keeps the PREVIOUS look (S._nwxFrom[sid]); a night never opened on this device has none and
// shows no figure. What this device wrote itself (S._nwxMine: id -> when; landed writes through _writeErr, its inserts,
// the desk outbox) after the look is left out. A booking moved from this night to another is not on this roster: not told.
// The core keeps the figure, the row's mark and the filter; the rest rides in the desk part, called by name (_nwxW).
function _nwxW(n,...a){const f=globalThis[n];if(typeof f==='function')return f(...a);if(!S._nwxWL){S._nwxWL=1;Promise.resolve(_nwxBoot()).then(()=>{if(S.view==='staff'&&S.staffTab==='queue')_qPaintSoon();},()=>{S._nwxWL=0;});}return null;}
function _nwxBoot(){return[_nwxVisit,_nwxLeave,_nwxMap,_nwxOwn,_nwxSeen].length;} // a desk part entry: these ride in that part
const NWX_KEEP=60,NWX_TY=12;
function _nwxLs(k){try{const o=JSON.parse(localStorage.getItem(k)||'{}');return o&&typeof o==='object'&&!Array.isArray(o)?o:{};}catch(_){return{};}}
function _nwxSave(sid){
  if(!sid)return null;
  if(!S.dataLoaded)return _nwxRead(sid); // the bookings are not in yet: no look to note (full review 2026-12-22, app48-4)
  const at=_nwxLs('cq_nwx'),ty=_nwxLs('cq_nwx_ty'),snap={},now=new Date();
  (_qBySession().get(sid)||[]).forEach(e=>{if(e.status!=='cancelled'&&e.status!=='removed')snap[e.id]=e.typePreference||'';});
  // a roster emptied under the page (a first-names-only switch, a read still on its way) is not a look at an empty night:
  // the look kept stands, or every booking read Changed on the next visit
  if(!Object.keys(snap).length&&ty[sid]&&typeof ty[sid]==='object'&&Object.keys(ty[sid]).length)return _nwxRead(sid);
  at[sid]=now.toISOString();ty[sid]=snap;
  const ks=Object.keys(at).sort((a,b)=>String(at[b]).localeCompare(String(at[a]))),keep=new Set(ks.slice(0,NWX_TY));
  ks.slice(NWX_KEEP).forEach(k=>{delete at[k];});Object.keys(ty).forEach(k=>{if(!keep.has(k))delete ty[k];});
  try{localStorage.setItem('cq_nwx',JSON.stringify(at));localStorage.setItem('cq_nwx_ty',JSON.stringify(ty));}catch(_){}
  return{at:now.getTime(),ty:snap};
}
function _nwxRead(sid){const ms=Date.parse(_nwxLs('cq_nwx')[sid]||'');return Number.isFinite(ms)?{at:ms,ty:_nwxLs('cq_nwx_ty')[sid]||null}:null;}
// From the roster's paint: the night on show begins a visit; the night left is marked as seen now.
function _nwxVisit(){
  if(!S._nwxL){S._nwxL=1;try{document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')_nwxSave(S._nwxCur);});window.addEventListener('pagehide',()=>{_nwxSave(S._nwxCur);});}catch(_){}}
  const sid=S.view==='staff'&&S.staffTab==='queue'&&!S._cacheOnly&&S.sfSession&&S.sfSession!=='all'?String(S.sfSession):null;
  if(sid===S._nwxCur)return;
  _nwxLeave();S._nwxCur=sid;
  if(sid)(S._nwxFrom||(S._nwxFrom={}))[sid]=_nwxRead(sid);
}
function _nwxLeave(){if(S._nwxCur){_nwxSave(S._nwxCur);S._nwxCur=null;}}
// Rows this device wrote (ids, or write answers whose rows carry an id), with the time.
function _nwxOwn(x){
  if(S.view!=='staff')return;
  const m=S._nwxMine||(S._nwxMine=new Map()),now=Date.now(),add=id=>{if(id!=null&&id!=='')m.set(String(id),now);};
  [].concat(x).forEach(r=>{if(r==null)return;if(typeof r!=='object'){add(r);return;}if(r.error)return;const d=r.data;if(Array.isArray(d))d.forEach(y=>{if(y&&typeof y==='object')add(y.id);});else if(d&&typeof d==='object')add(d.id);});
  if(m.size>5000)m.clear();
}
// The night's bookings since the visit's look: id -> 'n' new, 'x' cancelled, 'c' changed (another type, or on this night now
// and not then: moved here or brought back). null: this device has no look at the night. keep: the roster's own exclusions.
function _nwxMap(sid,keep){
  const f=S._nwxFrom&&S._nwxFrom[sid];if(!f)return null;
  const m=new Map(),own=S._nwxMine,ty=f.ty,had=id=>!!ty&&Object.prototype.hasOwnProperty.call(ty,id);
  for(const e of(_qBySession().get(sid)||[])){
    if(e.status==='removed'||!keep(e))continue;
    const o=own&&own.get(String(e.id));if(o&&o>=f.at)continue; // this device's own doing
    const reg=Date.parse(e.registeredAt||'');
    if(e.status==='cancelled'){
      // cancelled_at says when; a row read without it, by its last change, and only if it was live at the look (or came after)
      if(e.cancelledAt?Date.parse(e.cancelledAt)>f.at:(Date.parse(e.updatedAt||'')>f.at&&(!ty||had(e.id)||reg>f.at)))m.set(e.id,'x');
      continue;
    }
    if(reg>f.at){m.set(e.id,'n');continue;}
    if(ty&&(!had(e.id)||ty[e.id]!==(e.typePreference||'')))m.set(e.id,'c');
  }
  return m;
}
// The figure beside Owing (or in an approval ride's strip): "New 5", a filter on tap, everyone again on a second tap.
function _nwxChip(m,strip){
  const n=m?m.size:0,on=S.sfStatus==='nwx';if(!m||(!n&&!on))return'';
  const p=esc(t('nwxFig')).split('{0}');
  return`${strip?'':'<span class="q-lc-sep" aria-hidden="true">·</span>'}<button type="button" class="q-lc-btn q-lc-nwx${on?' active':''}" aria-pressed="${on}" data-on-click="${_on("setSfStatus",on?'all':'nwx')}">${p[0]}<b class="num">${n}</b>${p.slice(1).join('')}</button>`;
}
// The row's mark while the filter is on: New, Cancelled or Changed.
function _nwxTag(e){const k=S.sfStatus==='nwx'&&S._nwxM&&S._nwxM.get(e.id);return k?`<span class="nwx-tag nwx-${k}">${esc(t(k==='n'?'nwxNew':k==='x'?'nwxCx':'nwxCh'))}</span>`:'';}
// Seen: this moment is the night's last look, and the roster shows everyone again.
function _nwxSeen(){const sid=S._nwxCur;if(sid)(S._nwxFrom||(S._nwxFrom={}))[sid]=_nwxSave(sid);S.sfStatus='all';S.sfLimit=150;renderStaffQueue();}

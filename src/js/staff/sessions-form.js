// ── The new session form: what changes first, the rest folded ──
// Date, times, places and name stand open with Create beside the title; the other fields sit in named groups, each saying
// its values in one line until it is opened. A folded group stays in the page (hidden), so the save reads every field as
// before. What a device opened stays open on it (cq_ns_open).
let _nsfNoBikes=false,_nsfT=0,_nsfPvT=0,_nsfLang='',_nsfH=0;
function _nsTimeVal(a,b){return b?`${a} - ${b}`:String(a);} // a session with one start time keeps one time
function _nsfOpenL(){if(!S._nsfOpen){let l='';try{l=localStorage.getItem('cq_ns_open')||'';}catch(_){}S._nsfOpen=l.split(',').filter(Boolean);}return S._nsfOpen;}
function _nsfGrp(k,title,inner){
  const on=_nsfOpenL().includes(k);
  return`<section class="nsf-grp" id="nsf-${k}"><h3 class="nsf-h"><button type="button" class="nsf-tog" id="nsf-${k}-t" aria-expanded="${on}" aria-controls="nsf-${k}-b" data-on-click="${_on('_nsfTog',k)}"><span class="nsf-ttl">${esc(title)}</span><span class="nsf-sum" id="nsf-${k}-s"><bdi>${esc(_nsfSum(k))}</bdi></span>${_cuIc('go',16)}</button></h3><div class="nsf-body" id="nsf-${k}-b"${on?'':' hidden'}>${inner}</div></section>`;
}
function _nsfSet(k,on){
  const l=_nsfOpenL().filter(x=>x!==k);if(on)l.push(k);S._nsfOpen=l;try{localStorage.setItem('cq_ns_open',l.join(','));}catch(_){}
  const b=document.getElementById(`nsf-${k}-b`),h=document.getElementById(`nsf-${k}-t`);if(b)b.hidden=!on;if(h)h.setAttribute('aria-expanded',String(!!on));
}
function _nsfTog(k){_nsfSet(k,!_nsfOpenL().includes(k));}
function _nsfShow(k){_nsfSet(k,true);const h=document.getElementById(`nsf-${k}-t`);if(h){h.focus();h.scrollIntoView({behavior:_sb(),block:'nearest'});}}
// Create stopped at a field: the group holding it opens and the field takes the focus; no bikes yet opens Bikes.
function _nsfRefused(){
  const f=S.showAddSession&&document.getElementById('sess-add-form');if(!f)return;
  if(_nsfNoBikes){_nsfNoBikes=false;_nsfShow('bikes');return;}
  const el=f.querySelector('.nsf-body[hidden] [aria-invalid="true"]');if(!el)return;
  _nsfSet(el.closest('.nsf-body').id.slice(4,-2),true);el.focus();el.scrollIntoView({behavior:_sb(),block:'center'});
}
async function _nsfDraft(){const was=S.n6sPub;S.n6sPub='draft';try{await addSession();}finally{if(S.showAddSession)S.n6sPub=was;}}

// ── each group in one line ──
function _nsfBikes(){return S.newSessMode==='total'?parseInt(S.newSessTotal||10)||0:S.newSessMode==='counts'?Object.values(S.newSessTypeSizes||{}).reduce((n,z)=>n+BIKE_SIZES.reduce((a,x)=>a+(z&&z[x]||0),0),0):(S.newSessAssignedIds||[]).length;}
function _nsfCut(x){const s=String(x||'').replace(/\s+/g,' ').trim();return s.length>40?s.slice(0,39)+'…':s;}
function _nsfTitleAsked(){return !!document.getElementById('ns-title')||!['jcc','community','ktbus','testride'].includes(S.newSessEvent||'jcc');}
// The name staff gave, '' while it is the kind's own in any language (as the save tells them apart).
function _nsfTitle(){
  const n=_nsfTitleAsked()?String(S.newSessTitle||'').trim().slice(0,60):'',k=NS_EV_NAME[S.newSessEvent||'jcc'];
  return !n||n===t(k)||Object.values(LANG).some(p=>p&&p[k]===n)?'':n;
}
function _nsfSum(k){
  if(k==='water'||k==='wtre')return _wtrGrpSum(k); // the Water group of either form (water.js)
  const j=l=>l.filter(Boolean).join(' · ')||t('nsfNone'),e=S.newSessEvent||'jcc',tm=v=>v?fmt12h(v):'';
  if(k==='kind'){const tp=S._nsTplId&&_nsTpls().find(x=>x.id===S._nsTplId);return j([_evKindName(_nsKind()),tp&&tp.label]);}
  if(k==='rep')return _nsFillText()||t('repeatOnceOpt');
  if(k==='see'){
    const p=S.n6sPub||'draft',km=Object.values(S.newSessKm||{}).filter(v=>String(v??'').trim()!=='').map(v=>_runKmTxt(v)),r=S.newSessRoute&&_routes().find(x=>x.slug===S.newSessRoute),nm=_nsfTitle();
    return j([t(p==='open'?'n6sPubOpen':p==='at'?'n6sPubAt':'n6sPubDraft'),
      nm&&(String(S.newSessTitleAr||'').trim()||t('nsfNoAr')),
      SG_KINDS.includes(_nsKind())&&t(S.newSessGender==='male'?'sgMale':S.newSessGender==='female'?'sgFemale':'sgMixed'),
      _nsfPriced()&&_sar(_nsfPrice()),e==='event'&&t(S.newSessOpenAll===false?'sessWhoMembers':'sessWhoAll'),
      ...km,r&&r.name,_nsfCut(S.newSessDesc),
      _nsFeatOk()&&(S.newSessFeat!=null?S.newSessFeat:FEAT_KINDS.includes(_nsKind()))&&t('featTitle'),S.newSessFew&&t('fewSpots'),S.newSessMf&&_mfOkNew()&&t('mfStatus')]);
  }
  if(k==='bikes'){
    const m=S.newSessMode,by={};
    if(m==='counts')Object.entries(S.newSessTypeSizes||{}).forEach(([ty,z])=>{by[ty]=BIKE_SIZES.reduce((a,x)=>a+(z&&z[x]||0),0);});
    else if(m==='total')Object.entries(S.newSessTypeCaps||{}).forEach(([ty,v])=>{by[ty]=String(v??'').trim()===''?0:Number(v)||0;});
    else{const all=getBikes();(S.newSessAssignedIds||[]).forEach(id=>{const b=all.find(x=>x.id===id);if(b){const y=_bkSlotType(b);by[y]=(by[y]||0)+1;}});}
    return j([_nBikes(_nsfBikes()),...Object.entries(by).filter(([,n])=>n>0).map(([ty,n])=>`${typeLabel(ty)} ${n}`)]);
  }
  if(k==='place'){
    const p=S.newSessPlace&&(S.places||[]).find(x=>x.id===S.newSessPlace),sp=_nsSeats()&&_kindHasBf(e)&&(S.newSessBfSel==='__new'?S.newSessBfName:((S.breakfastSpots||[]).find(x=>x.id===S.newSessBfSel)||{}).name);
    return j([p?_plName(p):_nsSeats()&&S.newSessMapUrl?t('sessMapLabel'):'',!_nsTwoTimes()&&t('ticketCollectAt').replace('{0}',tm(S.newSessCollect||_collectAuto(S.newSessStartTime||'21:00',e==='petromin'))),sp]);
  }
  if(k==='wl'){
    const n=parseInt(S.newSessWlVal)||0,w=_nsTwoTimes()?'':S.newSessWlCollect!=null?S.newSessWlCollect:_wlCollectAuto(S.newSessStartTime||'21:00',_nsKind());
    return j([n>0?(S.newSessWlMode==='pct'?n+'%':String(n)):t('tcapNone'),w&&t('ticketCollectAt').replace('{0}',tm(w))]);
  }
  const ads=_nsSeats()?0:(S.inventory||[]).filter(x=>(S.newSessAddons||[]).includes(x.id)).length;
  return j([ads&&`${t('sessionAddonsLabel')} ${ads}`,S.newSessLockers&&(e==='jcc'||e==='petromin')&&t('lkSessOffer'),S.newSessBup&&_nsKind()!=='saturday'&&t('ssBupLbl'),_nsfCut(S.newSessHost),S._vsf&&S._vsf.form==='new'&&S._vsf.on&&t('zfSwitch')]);
}
function _nsfSync(){
  if(!S.showAddSession||!document.getElementById('sess-add-form'))return;
  ['kind','rep','see','bikes','place','wl','ext'].forEach(k=>{const el=document.querySelector(`#nsf-${k}-s bdi`);if(el){const x=_nsfSum(k);if(el.textContent!==x)el.textContent=x;}});
  const c=document.getElementById('nsf-cnt');if(c)c.textContent=_nBikes(_nsfBikes());
  _nsfPv();
}
function _nsfTouch(e){if(S.showAddSession&&e.target&&e.target.closest&&e.target.closest('#sess-add-form')){clearTimeout(_nsfT);_nsfT=setTimeout(_nsfSync,60);}}
function _nsfAfter(){
  if(!_nsfAfter.on){_nsfAfter.on=1;['input','change','click'].forEach(k=>document.addEventListener(k,_nsfTouch,true));}
  _nsfPv(true);
}

// ── The rider's card beside the form (behind Preview on a phone) ──
// The session as the form stands, drawn by the card the booking list draws, in English or Arabic, in a frame of its own:
// the rider's look is written for a page without view-staff (as the booking card's frame, _tcDoc). Nothing in it is saved.
function _nsfPriced(){return ['event','vlap','arena','paint'].includes(S.newSessEvent);}
function _nsfPrice(){const e=S.newSessEvent;return Math.max(0,Math.min(5000,parseFloat(_asciiDigits(String(S.newSessPrice||(e==='arena'?'140':e==='vlap'?'150':e==='paint'?'130':'0'))).replace(',','.'))||0));}
function _nsfRow(){
  const e=S.newSessEvent||'jcc',k=_nsKind(),v=id=>{const el=document.getElementById(id);return el?el.value:'';},st=v('ns-start'),en=v('ns-end'),time=_nsTimeVal(st||'09:00',en);
  const sl=_nsSlots(time,_nsTwoTimes()?'':_nsCollectVal(st||'09:00'),true)||{slots:{_time:time},total:0},slots=sl.slots;
  if(e==='ktbus'){if(S.newSessTba!==false)slots._tba=1;slots._veh=S.newSessVeh==='van'?'van':'bus';}
  const ds=S.newSessDate||todayStr(),price=_nsfPriced()?_nsfPrice():null,comm=_nsComm()&&e!=='snd96',loc={runher:'JYC',defe5k:'JCC',rm10k:'Jeddah Promenade',ktri:'KAUST Urban Beach',t100r:'Jeddah',arena:AR_LOC,vlap:'JCC'}[e];
  const s={id:'nsf-pv',session_date:ds,day:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date(ds+'T12:00:00').getDay()],status:'open',capacity:sl.total,bike_slots:JSON.stringify(slots),created_at:new Date().toISOString()};
  if(e!=='jcc')Object.assign(s,{event_kind:comm?'community':null,ride_kind:k,title:_nsfTitle()||null,title_ar:_nsfTitle()?String(S.newSessTitleAr||'').trim()||null:null,spots:e==='petromin'?null:sl.total,
    needs_approval:['community','swim','workshop','fri','farm'].includes(e),open_to_all:['workshop','snd96','testride','tyouth'].includes(e)||(e==='event'&&S.newSessOpenAll!==false),
    paid_ride:['petromin','snd96','wed','ktbus'].includes(e)||(price||0)>0,...(price!=null?{price}:{}),...(e==='ktbus'||e==='tyouth'?{price:0}:{}),...(loc?{location:loc}:{})});
  if(SG_KINDS.includes(k)&&_sgVal(S.newSessGender))s.gender_only=_sgVal(S.newSessGender);
  if(_nsSeats()){
    const m=_safeUrl(S.newSessMapUrl);if(m)s.meet_url=m;
    // told to any rider on the list: not a Saturday ride's stop (its riders alone, after the check-in), a members' one or a held one
    if(_kindHasBf(e)&&k!=='saturday'&&!S.newSessBfMem&&!S.newSessRevealMan){
      const sp=(S.breakfastSpots||[]).find(x=>x.id===S.newSessBfSel),n=sp?sp.name:S.newSessBfSel==='__new'?S.newSessBfName:'';if(n){s.breakfast_name=String(n).trim();if(sp&&sp.name_ar)s.breakfast_name_ar=sp.name_ar;}
      const r=_revealIso(S.newSessReveal);if(r)s.reveal_at=r;
    }
  }
  const pm=slots._pl&&_plMeet(slots._pl,s);if(pm)Object.assign(s,pm);
  return s;
}
// The booking list's row, as renderRegister draws one that can be booked.
function _nsfCard(s){
  const few=_sessFew(s),n=s.spots||s.capacity,own={ktbus:'_ktbSessCard',ktri:'_ktSessCard',yoga:'_ygSessCard',paint:'_tpSessCard',farm:'_fhSessCard',defe5k:'_defeSessCard'}[_rideKind(s)],dt=_infoDetailsBtn(s,1);
  if(own&&typeof window[own]==='function')return window[own](s,{sel:false,full:false,n,low:false,few,rej:false,held:'',dt,tab:false});
  const c=_evNamed(s),dw=S.newSessDate?_dayWord(s.session_date):'',coll=_needsBike(s)&&!_gathersTime(s)?fmt12h(sessionCollectTime(s)).replace(/ /g,'\u00a0'):'',sr=_sunriseTxt(s);
  const top=c?`<span class="sess-card-kicker">${_sessKick(s)}${_sgChip(s)}${_partnerHtml(s,'sess-partner')}</span>`:dw||_sgChip(s)?`<span class="sess-card-top">${dw?`<strong class="sess-card-dw">${esc(dw)}</strong>`:''}${_sgChip(s)}</span>`:'';
  const meta=[coll?t('ticketCollectAt').replace('{0}',coll):'',_sessFromPrice(s),sr?t('sunriseAt').replace('{0}',sr):''].filter(Boolean),mf=S.newSessMf&&_mfOkNew();
  const mark=few?`<span class="sess-card-spots spots-low">${esc(t('fewSpots'))}</span>`:mf?`<span class="sess-card-spots spots-mf mf-mark">${_cuIc('people',13)}<span>${esc(t('mfMark'))}</span></span>`:'';
  const line=_revealMs(s)>Date.now()&&s.breakfast_name?`<span class="sess-card-bf sess-card-reveal">${_cuIc('clock',13)}<bdi>${esc(_revealLine(s))}</bdi></span>`:_bfAt(s)?`<span class="sess-card-bf">${_cuIc('cup',13)}<bdi>${esc(_bfAt(s))}</bdi></span>`:'';
  return`<div class="sess-wrap has-about sess-wrap-ie"><button type="button" class="sess-card ${_evClass(s)}${c?' sess-card-comm':''}${dw?' sess-card-near':''}">${top}<span class="sess-card-head"><span class="sess-card-time">${_cardTime(s)}</span>${c?'':mark}</span><span class="sess-card-sub"><span class="sess-card-meta">${meta.map(x=>`<bdi>${_sarA(esc(x))}</bdi>`).join(' &middot; ')}</span>${c?mark:''}</span>${_moMark(s)}${line}${_lvlCardHtml(s,'sess-card-lvl')}${_kindArt(s,'sess-motif')}</button>${dt}</div>`;
}
function _nsfPvLang(){return _nsfLang||(S.lang==='ar'?'ar':'en');}
function _nsfPvHtml(l){
  const was=S.lang;S.lang=l; // the card's words in the language picked; put back in the same breath
  try{const s=_nsfRow(),h=_sessDays([s],_nsfCard,!_evNamed(s));return S.newSessDate?h:h.replace(/(<h3 class="sess-day-h[^>]*>)[\s\S]*?(<\/h3>)/,`$1${esc(t('dateLabel'))}$2`);}finally{S.lang=was;}
}
function _nsfBar(){const l=_nsfPvLang();return`<div class="toggle-group nsf-langs" role="group" aria-label="${esc(t('nsfAs'))}">${[['en','English'],['ar','العربية']].map(([c,n])=>`<button type="button" class="toggle-btn${l===c?' active':''}" lang="${c}" aria-pressed="${l===c}" data-nsf-l="${c}" data-on-click="${_on('_nsfPvPick',c)}">${n}</button>`).join('')}</div>`;}
function _nsfFrame(){return`<iframe class="nsf-frame" title="${esc(t('nsfAs'))}" tabindex="-1" data-cssv="${_cssv({'--nsf-h':(_nsfH||190)+'px'})}"></iframe>`;}
function _nsfAside(){return`<aside class="nsf-aside" aria-labelledby="nsf-as-h"><h3 class="nsf-as-h" id="nsf-as-h">${t('nsfAs')}</h3>${_nsfBar()}${_nsfFrame()}</aside>`;}
function _nsfPvPick(c){
  _nsfLang=c;document.querySelectorAll('[data-nsf-l]').forEach(b=>{const on=b.dataset.nsfL===c;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});_nsfPv(true);
}
function _nsfPvOpen(){
  if(!_n6rDlg('nsf-pv',esc(t('nsfAs')),_nsfBar()+_nsfFrame()))return;
  const h=document.getElementById('confirm-modal');_cssvApply(h);_nsfPv(true);const b=h.querySelector('.modal-footer button');if(b)b.focus();
}
function _nsfPv(now){clearTimeout(_nsfPvT);_nsfPvT=setTimeout(_nsfPaint,now?0:200);}
async function _nsfPaint(){
  const shown=()=>[...document.querySelectorAll('.nsf-frame')].filter(f=>f.offsetParent);
  if(!S.showAddSession||!shown().length)return;
  const l=_nsfPvLang();
  await Promise.all([_langLoaded(l)?null:loadLangPack(l),typeof _loadRiderParts==='function'?_loadRiderParts().catch(()=>{}):null]);
  if(!S.showAddSession||l!==_nsfPvLang())return;
  let h='';try{h=_nsfPvHtml(l);}catch(e){try{console.error(e);}catch(_){}return;}
  shown().forEach(f=>{
    const d=f.contentDocument,box=d&&d.querySelector('.nsf-pad');
    if(box){d.documentElement.lang=l;d.documentElement.dir=_isRtl(l)?'rtl':'ltr';box.innerHTML=h;_nsfFit(f);return;}
    f.onload=()=>_nsfFit(f);
    const css=[...document.querySelectorAll('link[rel="stylesheet"]')].filter(x=>!x.disabled&&!(x.sheet&&x.sheet.disabled)&&/\/(fonts\/fonts|styles|app)\.css(\?|$)/.test(x.href)).map(x=>`<link rel="stylesheet" href="${esc(x.href)}">`).join('');
    f.srcdoc=`<!DOCTYPE html><html lang="${l}" dir="${_isRtl(l)?'rtl':'ltr'}" data-theme="dark" class="notranslate tc-still"><head><meta charset="utf-8">${css}</head><body class="view-customer tc-body"><div id="view-customer" class="active"><div class="view-main"><div id="tab-register" class="tab-panel active"><div class="session-cards-grid nsf-pad">${h}</div></div></div></div></body></html>`;
  });
}
function _nsfFit(f){
  const d=f.contentDocument,b=d&&d.querySelector('.nsf-pad');if(!b)return;
  _cssvApply(b);b.querySelectorAll('button,a').forEach(x=>{x.tabIndex=-1;});
  const h=Math.ceil(b.getBoundingClientRect().bottom)+16;if(h>40){_nsfH=h;f.style.setProperty('--nsf-h',h+'px');}
}

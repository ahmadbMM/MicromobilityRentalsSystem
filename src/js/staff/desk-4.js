// ── Bookings > Collection (2026-11-21, migration 20261121120000; the desk part, staff-parts/desk.js) ─────────────────
// The bike collection areas' list on a staff phone: the riders _coWaits takes, in the area this device stands at
// (cq_co_area: road | hm | all), oldest check-in first, as the TVs show them. Handed takes a rider off both (the bike is
// in their hands); a Kids or Any rider can be sent to an area here too. The last riders handed come back with Undo.
// The TV screens window pairs a TV (the code it shows) and sets each one's area and session.
function _coAreaPref(){if(S.coArea)return S.coArea;let v='';try{v=localStorage.getItem('cq_co_area')||'';}catch(_){}return S.coArea=['road','hm','all'].includes(v)?v:'all';}
function _coSetArea(v){S.coArea=v;try{localStorage.setItem('cq_co_area',v);}catch(_){}renderStaffQueue();}
function _coAreaName(a){return a==='road'?t('coRoad'):a==='hm'?t('coHm'):t('coEither');}
function _coPos(e){const P=_partyOf(e).filter(x=>['waiting','waitlist','active','done'].includes(x.status));return P.length>1?t('coOf').replace('{0}',P.findIndex(x=>x.id===e.id)+1).replace('{1}',P.length):'';}
function _coOffTv(e){const at=Date.parse(e.checkedInAt);return isFinite(at)&&Date.now()-at>30*60000;}
function renderCollect(){
  const host=document.getElementById('co-host');if(!host)return;
  const A=_coAreaPref(),inA=(e,k)=>{const a=_coAreaOf(e);return k==='all'||!a||a===k;};
  const all=_coWaitRows().sort((a,b)=>String(a.checkedInAt).localeCompare(String(b.checkedInAt))||(a.queueNum||0)-(b.queueNum||0));
  const rows=all.filter(e=>inA(e,A)),ids=_coSids();
  const inS=(e,k)=>{const a=_coSwapArea(e);return k==='all'||!a||a===k;},swAll=_coSwapRows().sort((a,b)=>Date.parse(a.bikeProblem.at)-Date.parse(b.bikeProblem.at)),sw=swAll.filter(e=>inS(e,A));
  // what was handed last on a booking: another bike (its Undo opens the request again), else the first one
  const wasSw=e=>!!e.bikeProblem&&e.bikeProblem.done==='handed',doneAt=e=>Date.parse(wasSw(e)?e.bikeProblem.swap_done_at:e.handedAt)||0;
  const done=getQueue().filter(e=>ids.has(e.sessionId)&&e.status==='active'&&!_swapOn(e)&&(wasSw(e)?inS(e,A):e.handedAt&&inA(e,A))).sort((a,b)=>doneAt(b)-doneAt(a)).slice(0,8);
  const pill=(k,l)=>`<button type="button" class="filter-pill${A===k?' active':''}" aria-pressed="${A===k}" data-on-click="${_on('_coSetArea',k)}">${esc(l)}${_cnt(all.filter(e=>inA(e,k)).length+swAll.filter(e=>inS(e,k)).length)}</button>`;
  // One action a row, Handed, and ⋯ with the area moves (2026-11-30, the staff UI research E2): "one action per row".
  const mv=(e,a)=>({label:t(a==='road'?'coToRoad':'coToHm'),act:()=>_coMove(e.id,a)});
  // The rider's note, under the rider who wrote it; when that rider is no longer on the list, under the first of the booking who is.
  const nt=e=>{const h=_dntHolder(e);if(!h||!h.riderNote)return'';const on=[...sw,...rows].filter(x=>x.id===h.id||(h.customerId&&x.customerId===h.customerId&&x.sessionId===h.sessionId));
    return(on.find(x=>x.id===h.id)||on[0]||{}).id===e.id?`<span class="co-note">${_artIcon('chat',13)}<bdi>${esc(h.riderNote)}</bdi></span>`:'';};
  const card=e=>{const a=_coAreaOf(e),sz=_entryFitText(e),pos=_coPos(e),ty=e.typePreference||'Any',n=nt(e);
    return`<div class="co-row${n?' co-row-n':''}" data-id="${esc(e.id)}">
      <span class="ho-num">#${esc(e.queueNum??'')}</span>
      <span class="co-who"><b>${esc(e.name||'')}</b>${pos?` <small>${esc(pos)}</small>`:''}</span>${n}
      <span class="co-spec">${e.height?`<bdi>${esc(String(e.height))} ${t('cmUnit')}</bdi> · `:''}${esc(typeLabel(ty))}${sz&&sz!==typeLabel(ty)?` · <b>${esc(sz)}</b>`:''}</span>
      <span class="co-meta">${_coWait(e.checkedInAt)}${a?'':` · <span class="co-both">${esc(t('coEither'))}</span>`}${_coOffTv(e)?` · <span class="co-off">${esc(t('coOffTv'))}</span>`:''}</span>
      <span class="co-acts"><button type="button" class="btn-primary co-hand" title="${esc(t('coSub'))}" aria-label="${esc(t('coHanded')+' · #'+(e.queueNum??'')+' '+(e.name||''))}" data-on-click="${_on('_coHand',e.id,true)}">${esc(t('coHanded'))}</button>${ty==='Any'||ty==='Kids'||!a||e.collectArea||bikeFit(e.height,ty)==='Kids'?_rowMenu('co:'+e.id,[a!=='road'?mv(e,'road'):null,a!=='hm'?mv(e,'hm'):null],t('coTitle'),'#'+(e.queueNum??'')+' '+(e.name||'')):''}</span>${_coErrHtml(e.id)}
    </div>`;};
  const swCard=e=>{const p=e.bikeProblem,a=_coSwapArea(e),own=!!_coAreaOf({typePreference:p.type}),n=nt(e);
    return`<div class="co-row co-row-sw${n?' co-row-n':''}" data-id="${esc(e.id)}">
      <span class="ho-num">#${esc(e.queueNum??'')}</span>
      <span class="co-who"><span class="co-sw">${esc(t('zkSwap'))}</span> <b>${esc(e.name||'')}</b></span>${n}
      <span class="co-spec">${esc(typeLabel(p.type||'Any'))}${p.size&&p.size!==p.type?` · <b>${esc(sizeName(p.size))}</b>`:''} · <b>${esc(_swapFault(p.fault))}</b></span>
      <span class="co-meta">${esc(fmt12h(_ksaHm(p.at)))}${a?'':` · <span class="co-both">${esc(t('coEither'))}</span>`}</span>
      <span class="co-acts"><button type="button" class="btn-primary co-hand" title="${esc(t('coSub'))}" aria-label="${esc(t('zkSwap')+', '+t('coHanded')+' · #'+(e.queueNum??'')+' '+(e.name||''))}" data-on-click="${_on('_coSwapHand',e.id,true)}">${esc(t('coHanded'))}</button>${own?'':_rowMenu('co:'+e.id,[a!=='road'?mv(e,'road'):null,a!=='hm'?mv(e,'hm'):null],t('coTitle'),'#'+(e.queueNum??'')+' '+(e.name||''))}</span>${_coErrHtml(e.id)}
    </div>`;};
  host.innerHTML=`<div class="filter-row co-areas">${pill('road',t('coRoad'))}${pill('hm',t('coHm'))}${pill('all',t('coAll'))}<button type="button" class="btn-sm btn-secondary co-tvbtn" data-on-click="${_on('_tvOpen')}">${esc(t('tvTitle'))}</button></div>
    ${sw.length?`<h2 class="form-title">${esc(t('coSwapT'))} (${sw.length})</h2><div class="co-list co-swaps">${sw.map(swCard).join('')}</div>`:''}
    <h2 class="form-title">${esc(t('coWaitN').replace('{0}',rows.length))}</h2>
    ${rows.length?`<div class="co-list">${rows.map(card).join('')}</div>`:_emptyState(t('coEmpty'))}
    ${done.length?`<h2 class="form-title">${esc(t('coRecent'))}</h2><div class="co-list co-done">${done.map(e=>`<div class="co-row co-row-done"><span class="ho-num">#${esc(e.queueNum??'')}</span><span class="co-who">${wasSw(e)?`<span class="co-sw">${esc(t('zkSwap'))}</span> `:''}${esc(e.name||'')}</span><span class="co-meta">${esc(fmt12h(_ksaHm(wasSw(e)?e.bikeProblem.swap_done_at:e.handedAt)))}${!wasSw(e)&&e.handedBy?' · '+esc(e.handedBy):''}</span><span class="co-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${wasSw(e)?_on('_coSwapHand',e.id,false):_on('_coHand',e.id,false)}">${esc(t('coUndo'))}</button></span>${_coErrHtml(e.id)}</div>`).join('')}</div>`:''}`;
}
// A refused write is said on the rider's row for about 12 s (as the roster's _rowSay), never on a toast or a bar.
function _coErrs(){return S._coErr||(S._coErr=new Map());}
function _coErrSet(id,msg){const m=_coErrs();if(!msg){m.delete(String(id));return;}m.set(String(id),{msg,until:Date.now()+12000});_srSay(msg);setTimeout(()=>{const x=m.get(String(id));if(x&&x.until<=Date.now()){m.delete(String(id));if(S.queueView==='collect')renderCollect();}},12100);}
function _coErrHtml(id){const x=_coErrs().get(String(id));return x&&x.until>Date.now()?`<div class="rq-err co-err">${_artIcon('warn',11)} ${esc(x.msg)}</div>`:'';}
async function _coWrite(id,args,local){
  const e=_qGet(id);if(!e)return false;
  const prev={collectArea:e.collectArea,handedAt:e.handedAt,handedBy:e.handedBy};
  Object.assign(e,local);S.queue=getQueue().slice();renderStaffQueue(); // paint first, reconcile after
  let r;try{r=await sb.rpc('staff_collect_set',{p_id:id,...args});}catch(err){r={error:err};}
  if(r.error||!r.data||r.data.ok!==true){
    _coErrSet(id,r.error&&_rpcAbsent(r.error)?t('dbPending'):t('coNotSaved')); // said on the row, not on a bar (2026-11-30)
    Object.assign(e,prev);S.queue=getQueue().slice();renderStaffQueue();return false;
  }
  _coErrSet(id,'');
  Object.assign(e,{collectArea:r.data.collect_area||null,handedAt:r.data.handed_at||null,handedBy:r.data.handed_by||null});S.queue=getQueue().slice();
  _reloadRows([id]).catch(()=>{});
  return true;
}
async function _coHand(id,on){
  const e=_qGet(id);if(!e)return;
  const by=_opName()||null;
  if(await _coWrite(id,{p_handed:!!on,p_by:by},on?{handedAt:new Date().toISOString(),handedBy:by}:{handedAt:null,handedBy:null}))
    logAction(_lgw(()=>`${t(on?'coHanded':'coUndoLog')}: #${e.queueNum??''} ${e.name||''}`),{k:'collect',e:'booking',id});
}
// Another bike is in the rider's hands: the request leaves this list, the TV and the crew's screen; Undo opens it again.
async function _coSwapHand(id,on){
  const e=_qGet(id);if(!e||!e.bikeProblem)return;
  const prev={bikeProblem:e.bikeProblem,handedAt:e.handedAt,handedBy:e.handedBy},by=_opName()||null,now=new Date().toISOString(),bp={...e.bikeProblem};
  delete bp.swap_done_at;delete bp.done;
  Object.assign(e,{bikeProblem:on?{...bp,swap_done_at:now,done:'handed'}:bp},on&&!e.handedAt?{handedAt:now,handedBy:by}:{});
  S.queue=getQueue().slice();renderStaffQueue(); // paint first, reconcile after
  let r;try{r=await sb.rpc('staff_swap_handed',{p_id:id,p_done:!!on,p_by:by});}catch(err){r={error:err};}
  const x=_qGet(id)||e,bad=r.error||!r.data||r.data.ok!==true;
  if(bad){_coErrSet(id,r.error&&_rpcAbsent(r.error)?t('dbPending'):t('coNotSaved'));Object.assign(x,prev);}
  else{_coErrSet(id,'');Object.assign(x,{bikeProblem:r.data.bike_problem||null,handedAt:r.data.handed_at||null,handedBy:r.data.handed_by||null});}
  S.queue=getQueue().slice();renderStaffQueue();_reloadRows([id]).catch(()=>{});
  if(!bad)logAction(_lgw(()=>`${t(on?'coHanded':'coUndoLog')}: #${e.queueNum??''} ${e.name||''} · ${t('zkSwap')}`),{k:'collect',e:'booking',id});
  if(!bad&&on&&_ackFitAsks(e.bikeProblem))_ackFitOpen(id,e.bikeProblem.type);
}
async function _coMove(id,a){
  const e=_qGet(id);if(!e)return;
  if(await _coWrite(id,{p_area:a},{collectArea:a}))logAction(_lgw(()=>`${t('coSendTo')}: #${e.queueNum??''} ${e.name||''} · ${_coAreaName(a)}`),{k:'collect',e:'booking',id});
}
// ── The TV screens window ────────────────────────────────────────────────────────────────────────────────────────────
// staff_screens lists the paired TVs; Pair takes the code a TV shows (staff_screen_pair), Save and Unpair edit one
// (staff_screen_set, staff_screen_unpair). Fields are read from the page when a button is pressed, never on each key.
function _tvSessOpts(cur){
  const td=todayStr(),ss=allSessions().filter(s=>String(s.session_date||'')>=td&&!s.cancelled_at&&!s.draft&&s.status!=='deleted').slice(0,40);
  return`<option value=""${cur?'':' selected'}>${esc(t('tvAllToday'))}</option>`+ss.map(s=>`<option value="${esc(s.id)}"${s.id===cur?' selected':''}>${esc(_sessLabel(s))}</option>`).join('')
    +(cur&&!ss.some(s=>s.id===cur)?`<option value="${esc(cur)}" selected>${esc(_sessLabel(_sessGet(cur))||cur)}</option>`:'');
}
function _tvAreaOpts(cur){return['road','hm'].map(a=>`<option value="${a}"${a===cur?' selected':''}>${esc(_coAreaName(a))}</option>`).join('');}
function _tvSeen(x){const at=Date.parse(x.last_seen_at||'');if(!isFinite(at))return t('tvNever');return Date.now()-at<3*60000?t('tvOnline'):t('tvSeen').replace('{0}',`${shortDate(_ksaYmd(at))} ${fmt12h(_ksaHm(at))}`);}
async function _tvOpen(){S._tv={list:null,err:'',edit:null,busy:false,msg:null,mErr:''};S._dkFrom=document.activeElement;_tvPaint();_tvMsgLoad();await _tvLoad();}
async function _tvLoad(){
  const T=S._tv;if(!T)return;
  let r;try{r=await sb.rpc('staff_screens');}catch(err){r={error:err};}
  if(S._tv!==T)return;
  if(r.error){T.err=_rpcAbsent(r.error)?t('dbPending'):t('tvLoadErr');T.list=[];}else{T.err='';T.list=Array.isArray(r.data)?r.data:[];}
  _tvPaint();
}
// Message on the TVs (option 65, 2026-12-30): one line in English and Arabic across the top of every TV until an hour or until
// it is taken off (screen_message, staff_screen_message / staff_screen_message_set, 20261231170800). An hour already past today
// is tomorrow's: a night runs over midnight. Without the function (an older database) the part is not drawn.
async function _tvMsgLoad(){
  const T=S._tv;if(!T)return;
  let r;try{r=await sb.rpc('staff_screen_message');}catch(err){r={error:err};}
  if(S._tv!==T)return;
  if(r.error){T.msg=null;T.mErr=_rpcAbsent(r.error)?'':t('tvMsgErr');}else{T.msg=r.data&&typeof r.data==='object'?r.data:{};T.mErr='';}
  _tvPaint();
}
function _tvMsgUntil(v){
  if(!/^\d{2}:\d{2}$/.test(v))return null;
  let ms=Date.parse(todayStr()+'T'+v+':00+03:00');if(ms<=Date.now())ms+=864e5;
  return new Date(ms).toISOString();
}
function _tvMsgHtml(){
  const T=S._tv,m=T.msg;if(!m)return T.mErr?`<div class="inc-err" role="alert">${esc(T.mErr)}</div><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_tvMsgLoad')}">${t('retryBtn')}</button>`:'';
  const on=!!(m.en||m.ar)&&!(m.until&&Date.parse(m.until)<=Date.now()),d=_editOk('queue')&&!T.busy?'':' disabled',f=(id,l,v,x)=>`<div><label class="snt-lbl" for="${id}">${esc(t(l))}</label><input id="${id}" ${x} value="${esc(v)}"${d}></div>`;
  return`<section class="tv-msg-box" aria-labelledby="tv-msg-h"><h3 class="tv-h" id="tv-msg-h">${esc(t('tvMsgT'))}</h3>
    ${on?`<div class="tv-sub tv-msg-on" role="status"><span class="tv-on">${esc(m.until?t('tvMsgOnUntil').replace('{0}',`${shortDate(_ksaYmd(Date.parse(m.until)))} ${fmt12h(_ksaHm(m.until))}`):t('tvMsgOn'))}</span>${m.by?` · ${esc(m.by)}`:''}</div>`:''}
    <div class="tv-fields">${f('tv-m-en','tvMsgEn',on?m.en||'':'','type="text" maxlength="70" lang="en" dir="ltr" autocomplete="off"')}${f('tv-m-ar','tvMsgAr',on?m.ar||'':'','type="text" maxlength="70" lang="ar" dir="rtl" autocomplete="off"')}
      ${f('tv-m-until','tvMsgUntil',on&&m.until?_ksaHm(m.until):'','type="time"')}</div>
    <div class="inc-err" role="alert">${esc(T.mErr)}</div>
    <div class="tv-acts">${on?`<button type="button" class="btn-sm btn-secondary" id="tv-m-off" data-on-click="${_on('_tvMsgSave',1)}"${d}>${esc(t('tvMsgOff'))}</button>`:''}<button type="button" class="btn-sm btn-primary" id="tv-m-go" data-on-click="${_on('_tvMsgSave',0)}"${d}>${esc(t('tvMsgGo'))}</button></div></section>`;
}
async function _tvMsgSave(off){
  const T=S._tv;if(!T||T.busy||!T.msg)return;
  if(!_editOk('queue')){_roRefusal();return;}
  const en=off?'':_tvVal('tv-m-en'),ar=off?'':_tvVal('tv-m-ar'),tm=_tvVal('tv-m-until');
  if(!off&&!en&&!ar){T.mErr=t('tvMsgNeed');_tvPaint();return;}
  T.busy=true;T.mErr='';_tvPaint();
  let r;try{r=await sb.rpc('staff_screen_message_set',{p_en:en,p_ar:ar,p_until:off?null:_tvMsgUntil(tm),p_by:_opName()||null});}catch(err){r={error:err};}
  if(S._tv!==T)return;
  T.busy=false;
  if(r.error||!r.data||r.data.ok!==true){T.mErr=r.error&&_rpcAbsent(r.error)?t('dbPending'):t('coNotSaved');_tvPaint();return;}
  T.msg=r.data;T.mClear=true;logAction(_lgw(()=>off?t('tvMsgOff'):`${t('tvMsgT')}: ${en||ar}`),{k:'collect'});_tvPaint();
}
const _TV_MSG=['tv-m-en','tv-m-ar','tv-m-until'];
const _TV_FIELDS=['tv-code','tv-area','tv-sess','tv-label','tv-e-area','tv-e-sess','tv-e-label'];
function _tvPaint(){
  const T=S._tv;if(!T)return;
  // what is typed survives the redraw (a refused code is corrected, not typed again); a pairing that landed clears it
  const kept={};if(!T.clear)_TV_FIELDS.forEach(id=>{const el=document.getElementById(id);if(el)kept[id]=el.value;});T.clear=false;
  if(!T.mClear)_TV_MSG.forEach(id=>{const el=document.getElementById(id);if(el)kept[id]=el.value;});T.mClear=false;
  const sessName=id=>id?(_sessLabel(_sessGet(id))||id):t('tvAllToday');
  const item=x=>T.edit===x.id?`<li class="tv-item tv-editing">
      <div class="tv-fields"><div><label class="snt-lbl" for="tv-e-area">${esc(t('tvArea'))}</label><select id="tv-e-area">${_tvAreaOpts(x.area)}</select></div>
      <div><label class="snt-lbl" for="tv-e-sess">${esc(t('tvSession'))}</label><select id="tv-e-sess">${_tvSessOpts(x.session_id||'')}</select></div>
      <div><label class="snt-lbl" for="tv-e-label">${esc(t('tvLabel'))}</label><input id="tv-e-label" type="text" maxlength="60" value="${esc(x.label||'')}"></div></div>
      <div class="tv-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_tvEdit','')}">${t('cancelBtn')}</button><button type="button" class="btn-sm btn-primary" data-on-click="${_on('_tvSave',x.id)}"${T.busy?' disabled':''}>${esc(t('tvSave'))}</button></div></li>`
    :`<li class="tv-item"><div class="tv-name"><b>${esc(x.label||_coAreaName(x.area))}</b>${x.label?` · ${esc(_coAreaName(x.area))}`:''}</div>
      <div class="tv-sub">${esc(sessName(x.session_id))} · <span class="${_tvSeen(x)===t('tvOnline')?'tv-on':'tv-offl'}">${esc(_tvSeen(x))}</span></div>
      <div class="tv-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_tvEdit',x.id)}">${esc(t('tvEdit'))}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_tvUnpair',x.id)}">${esc(t('tvUnpair'))}</button></div></li>`;
  _dkSheet(t('tvTitle'),`<p class="tv-intro">${esc(t('tvSub'))}</p>${_tvMsgHtml()}
    ${T.list==null?skeletonList(2):T.list.length?`<ul class="tv-list">${T.list.map(item).join('')}</ul>`:`<p class="tv-intro">${esc(t('tvNone'))}</p>`}
    <h3 class="tv-h">${esc(t('tvPair'))}</h3>
    <div class="tv-fields"><div><label class="snt-lbl" for="tv-code">${esc(t('tvCode'))}</label><input id="tv-code" type="text" inputmode="numeric" autocomplete="off" maxlength="7" placeholder="123 456"></div>
      <div><label class="snt-lbl" for="tv-area">${esc(t('tvArea'))}</label><select id="tv-area">${_tvAreaOpts(_coAreaPref()==='road'?'road':'hm')}</select></div>
      <div><label class="snt-lbl" for="tv-sess">${esc(t('tvSession'))}</label><select id="tv-sess">${_tvSessOpts('')}</select></div>
      <div><label class="snt-lbl" for="tv-label">${esc(t('tvLabel'))}</label><input id="tv-label" type="text" maxlength="60"></div></div>
    <div id="tv-err" class="inc-err" role="alert">${esc(T.err)}</div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_dkClose')}">${t('closeBtn')}</button><button type="button" class="btn-primary" id="tv-pair-go" data-on-click="${_on('_tvPair')}"${T.busy?' disabled':''}>${esc(t('tvPair'))}</button>`);
  Object.keys(kept).forEach(id=>{const el=document.getElementById(id);if(el&&[...(el.options||[{value:kept[id]}])].some(o=>o.value===kept[id]))el.value=kept[id];});
}
function _tvVal(id){const el=document.getElementById(id);return el?String(el.value||'').trim():'';}
function _tvEdit(id){if(S._tv){S._tv.edit=id||null;S._tv.err='';['tv-e-area','tv-e-sess','tv-e-label'].forEach(f=>{const el=document.getElementById(f);if(el)el.removeAttribute('id');});_tvPaint();}}
async function _tvPair(){
  const T=S._tv;if(!T||T.busy)return;
  const code=_tvVal('tv-code').replace(/\D/g,'');
  if(code.length!==6){T.err=t('tvCodeErr');_tvPaint();return;}
  const args={p_code:code,p_area:_tvVal('tv-area')||'hm',p_session_id:_tvVal('tv-sess'),p_label:_tvVal('tv-label'),p_by:_opName()||null};
  T.busy=true;_tvPaint();
  let r;try{r=await sb.rpc('staff_screen_pair',args);}catch(err){r={error:err};}
  T.busy=false;
  if(r.error||!r.data||r.data.ok!==true){T.err=r.error?(_rpcAbsent(r.error)?t('dbPending'):t('coNotSaved')):t('tvNoCode');_tvPaint();return;}
  T.err='';T.clear=true;toast(t('tvPaired'));logAction(_lgw(()=>`${t('tvPaired')}: ${_coAreaName(args.p_area)}${args.p_label?' · '+args.p_label:''}`),{k:'collect'});
  await _tvLoad();
}
async function _tvSave(id){
  const T=S._tv;if(!T||T.busy)return;
  const args={p_id:id,p_area:_tvVal('tv-e-area')||'hm',p_session_id:_tvVal('tv-e-sess'),p_label:_tvVal('tv-e-label')};
  T.busy=true;_tvPaint();
  let r;try{r=await sb.rpc('staff_screen_set',args);}catch(err){r={error:err};}
  T.busy=false;
  if(r.error||!r.data||r.data.ok!==true){T.err=r.error&&_rpcAbsent(r.error)?t('dbPending'):t('coNotSaved');_tvPaint();return;}
  T.edit=null;T.err='';toast(t('tvSaved'));await _tvLoad();
}
async function _tvUnpair(id){
  const T=S._tv;if(!T)return;const x=(T.list||[]).find(y=>y.id===id);if(!x)return;
  const ok=await askConfirm({title:t('tvUnpairQ').replace('{0}',()=>x.label||_coAreaName(x.area)),body:esc(t('tvUnpairBody')),confirmLabel:t('tvUnpair'),confirmClass:'btn-red'});
  if(!ok||S._tv!==T)return;
  let r;try{r=await sb.rpc('staff_screen_unpair',{p_id:id});}catch(err){r={error:err};}
  if(r.error||!r.data||r.data.ok!==true){T.err=r.error&&_rpcAbsent(r.error)?t('dbPending'):t('coNotSaved');_tvPaint();return;}
  logAction(_lgw(()=>`${t('tvUnpair')}: ${x.label||_coAreaName(x.area)}`),{k:'collect'});
  await _tvLoad();
}
// ── The desk part (2026-10-09, round 2; staff-parts/desk.js): the desk note, My shift, joining a party ──
// A desk note on a booking (D13): a line staff leave for each other ("left ID", "pays on return"), on the
// row, in the check-in and on the scan banner. queue_entries.desk_note (20261009200000), 200 characters.
async function _deskNoteEdit(id){
  const e=_qGet(id);if(!e)return;
  if(_qCols&&!_qCols.includes('desk_note')){toast(t('dbPending'),'error');return;} // the column is not on the database yet
  const v=await promptDialog({title:`${t('deskNoteTitle')} · #${e.queueNum??''} ${e.name||''}`,body:t('deskNoteHint'),value:e.deskNote||'',placeholder:t('deskNotePh')});
  if(v===null||v===undefined)return;
  const nv=String(v).replace(/\s+/g,' ').trim().slice(0,200)||null,prev=e.deskNote||null;
  if(nv===prev)return;
  const _dr=await sb.from('queue_entries').update({desk_note:nv}).eq('id',id).select('id');
  if(_writeErr(_dr,'desk note'))return;
  // no row back: nothing was written (the booking is gone, or the database turned it away), so nothing is logged or shown as saved, as the visitor switch below
  if(!Array.isArray(_dr.data)||!_dr.data.length){_writeErr({error:{code:'42501',message:'refused'}},'desk note');_reloadRows([id]).catch(()=>{});return;}
  e.deskNote=nv;S.queue=getQueue().slice();
  logAction(_lgw(()=>`${t('deskNoteTitle')}: #${e.queueNum??''} ${e.name||''}${nv?' · '+nv:''}`),{k:'note',e:'booking',id});
  toast(t('catSaved'));
  renderStaffQueue();if(S._ciId===id)renderCheckinModal();
  _reloadRows([id]).catch(()=>{});
}

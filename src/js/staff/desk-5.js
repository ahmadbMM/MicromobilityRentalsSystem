function _incLi(r,pre,post){const s=_sessGet(r.session_id);return`<li class="inc-li"><div class="sc-meta">${pre||''}<b>${esc(t(_own(BKI_K,r.kind)?BKI_K[r.kind]:'incdOther'))}</b>${_own(INC_SEV,r.severity)?` · ${esc(t(INC_SEV[r.severity]))}`:''} · ${esc(fmtStamp(r.happened_at))}${s?' · '+esc(_evName(s)+' '+shortDate(String(s.session_date||s.id).slice(0,10))):''} · ${esc(t('incdBy').replace('{0}',r.author_name||'—'))}${post||''}</div>${r.note?`<div class="inc-note">${esc(r.note)}</div>`:''}</li>`;}
function _incMenu(e,g){const n=_incRows('booking_id',e.id).length;return{label:`${_artIcon('warn',12)} ${t('incdMenu')}${n?` (${n})`:''}`,run:`_incOpen('${e.id}')`,act:()=>_incOpen(e.id),g};}
// The account window's Stats part: the incidents on this account's bookings.
function _incAhSec(a){
  const k=a&&a.custId;if(!k)return'';_incNeed('customer_id',k,12e4);
  const l=_incRows('customer_id',k);
  return l.length?`<div class="ah-sec">${t('incdTitle')} <span class="ah-n">${l.length}</span></div><ul class="inc-list">${l.map(r=>_incLi(r)).join('')}</ul>`:'';
}
// The desk part's half: the notes' pop-up, Record incident and History > Incidents.
function _s10Miss(e){return /PGRST205|42P01/.test(String((e&&e.code)||''));}
async function _sntLoad(ids,force){
  const o=_snt();ids=ids.map(String).filter(i=>i&&(force||!o.ask.has(i)));if(!ids.length||o.miss)return[_sntBell,_sntDash,_incAhSec,_lfbBox,_bnwItem,_sxhBox,_dntCi,_lrOpen,_crCiBox,_ackOwed,_ackOwedAh,_ackHChip,_ackHWhy,_ackHCommit,_ackKeyLine,_ackKeyPaint,_ackKeyAsk,_ackWiPaint,_ackWiRead,_ackWiAfter,_ackRetHtml,_ackRetScan,_ackRetBike,_ackFitSync,_ackFitItem,_ackFitSwap].length; // these ride in this part (_s10W); 2026-11-18: the check-in drawer's Last ride and Store order to hand over, the ⋯ menu's Book next week
  ids.forEach(i=>o.ask.add(i));
  let r;try{r=await sb.from('session_notes').select().in('session_id',ids).order('created_at').limit(1000);}catch(e){r={error:e};}
  if(!r||r.error){if(_s10Miss(r&&r.error)){o.miss=true;_sntPaint('');}else ids.forEach(i=>o.ask.delete(i));return;} // a failed read is asked again by the next paint, as _ckLoad and _crwLoad do (full review 2026-12-22, app57-3)
  ids.forEach(i=>{o.m.set(i,[]);o.got.add(i);});
  (r.data||[]).forEach(x=>{const l=o.m.get(String(x.session_id));if(l)l.push(x);});
  _sntPaint(ids.length===1?ids[0]:'');
}
// The open notes of the last seven days. A database before done_at refuses the filter (42703): nothing is carried over, no Done button.
async function _sntOpRead(){
  const o=_snt();let r;
  try{r=await sb.from('session_notes').select().is('done_at',null).gte('created_at',new Date(Date.now()-7*864e5).toISOString()).order('created_at').limit(200);}catch(e){r={error:e};}
  if(!r||r.error){if(!_s10Miss(r&&r.error)&&String((r&&r.error&&r.error.code)||'')!=='42703')setTimeout(()=>{o.opAsk=0;},60000);return;}
  o.op=new Map((r.data||[]).filter(x=>x&&'done_at' in x&&!x.done_at).map(x=>[String(x.id),x]));
  if(o.op.size)_sntPaint('');
}
async function _sntDone(id,on){
  if(S._sntBusy)return;S._sntBusy=true;let r;
  try{r=await sb.from('session_notes').update({done_at:on?new Date().toISOString():null}).eq('id',id).select();}catch(e){r={error:e};}
  S._sntBusy=false;
  if(_writeErr(r,'handover note done'))return;
  const row=r&&Array.isArray(r.data)&&r.data[0];
  if(!row){_writeErr({error:{code:'42501',message:'refused'}},'handover note done');return;}
  logAction(_lgw(()=>`${t('sntTitle')}: ${t(on?'sntDone':'smReopenBtn')} · ${String(row.body||'').slice(0,60)}`));
  _sntRt({op:'UPDATE',row});
}
// The night's notes, newest first, in a centred pop-up; quiet: only the list again (a note landed, the read came back).
function _sntOpen(sid,quiet){
  sid=String(sid||'');if(!sid)return;
  const L=document.getElementById('snt-list');
  if(quiet){if(L&&S._sntSid===sid)L.innerHTML=_sntItems(sid);return;}
  if(_snt().miss){toast(t('dbPending'),'error');return;}
  S._sntSid=sid;S._sntEd=null;
  const s=_sessGet(sid),w=_editOk('queue');
  _dkSheet(t('sntTitle')+(s?' · '+_evName(s)+' '+shortDate(String(s.session_date||s.id).slice(0,10)):''),
    `<ul class="snt-list" id="snt-list" aria-live="polite">${_sntItems(sid)}</ul>${w?`<div class="snt-new"><label for="snt-new" class="snt-lbl">${esc(t('sntNewLbl'))}</label><textarea id="snt-new" rows="3" maxlength="500" placeholder="${esc(t(_noCycle(s)?'sntPhNc':'sntPh'))}"></textarea></div>`:''}`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_dkClose')}">${t('closeBtn')}</button>${w?`<button type="button" class="btn-primary" id="snt-save" data-on-click="${_on('_sntSave')}">${t('sntAdd')}</button>`:''}`);
  _sntLoad([sid],true);
}
function _sntItems(sid){
  const l=_sntOf(sid),me=_scMe(),adm=isAdmin(),w=_editOk('queue'),over=_sntOver(sid);
  const dn=r=>w&&'done_at' in r?`<button type="button" class="btn-sm btn-muted snt-done" data-on-click="${_on('_sntDone',String(r.id),!r.done_at)}">${r.done_at?t('smReopenBtn'):_artIcon('check',12)+' '+t('sntDone')}</button>`:'';
  // the notes earlier nights left open, above this night's own
  const ov=over.length?`<li class="snt-h">${esc(t('sntOpenH'))}</li>${over.slice().reverse().map(r=>{const s=_sessGet(r.session_id);return`<li class="snt-item snt-over"><div class="sc-meta"><b>${esc(r.author_name||t('scStaff'))}</b> · ${esc(fmtStamp(r.created_at))}${s?' · '+esc(_evName(s)):''}<span class="snt-acts">${dn(r)}</span></div><div class="snt-body">${esc(r.body)}</div></li>`;}).join('')}${l.length?`<li class="snt-h">${esc(t('sntTitle'))}</li>`:''}`:'';
  if(!l.length)return ov||`<li class="snt-none">${esc(_snt().got.has(sid)?t('sntNone'):t('loadingLabel'))}</li>`;
  return ov+l.slice().reverse().map(r=>`<li class="snt-item${r.done_at?' snt-is-done':''}"><div class="sc-meta"><b>${esc(r.author_name||t('scStaff'))}</b> · ${esc(fmtStamp(r.created_at))}${r.edited_at?' · '+esc(t('sntEdited')):''}${r.done_at?` · ${_artIcon('check',12)} ${esc([r.done_by,fmtStamp(r.done_at)].filter(Boolean).join(' · '))}`:''}${dn(r)||adm||(me&&r.author_id===me)?`<span class="snt-acts">${dn(r)}${adm||(me&&r.author_id===me)?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_sntEdit',String(r.id))}">${t('editBtn')}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_sntDel',String(r.id))}">${t('scDeleteBtn')}</button>`:''}</span>`:''}</div><div class="snt-body">${esc(r.body)}</div></li>`).join('');
}
function _sntEdit(id){
  const r=_sntOf(S._sntSid).find(x=>String(x.id)===String(id)),el=document.getElementById('snt-new'),b=document.getElementById('snt-save');if(!r||!el)return;
  S._sntEd=String(id);el.value=r.body||'';if(b)b.textContent=t('saveBtn');el.focus();
}
async function _sntSave(){
  const sid=S._sntSid,el=document.getElementById('snt-new');if(!sid||!el||S._sntBusy)return;
  const body=String(el.value||'').trim().slice(0,500);if(!body){el.focus();return;}
  const ed=S._sntEd;S._sntBusy=true;let r;
  try{r=await(ed?sb.from('session_notes').update({body}).eq('id',ed).select():sb.from('session_notes').insert({session_id:sid,body}).select());}catch(e){r={error:e};}
  S._sntBusy=false;
  if(r&&r.error&&_s10Miss(r.error)){_snt().miss=true;toast(t('dbPending'),'error');return;}
  if(_writeErr(r,'handover note'))return;
  const row=r&&Array.isArray(r.data)&&r.data[0];
  if(!row){_writeErr({error:{code:'42501',message:'not your note'}},'handover note');return;} // an edit RLS turned away answers no row
  el.value='';S._sntEd=null;const b=document.getElementById('snt-save');if(b)b.textContent=t('sntAdd');
  logAction(_lgw(()=>`${t('sntTitle')}: ${body.slice(0,80)}`));
  _sntRt({op:ed?'UPDATE':'INSERT',row});
}
// Asks, then deletes one row; a refusal is said (one RLS turns away answers no row). True when it went.
async function _s10Del(tb,id,q,body){
  if(!await askConfirm({title:t(q),body:esc(body),confirmLabel:t('scDeleteBtn'),confirmClass:'btn-red'}))return false;
  let res;try{res=await sb.from(tb).delete().eq('id',id).select('id');}catch(e){res={error:e};}
  if(_writeErr(res,tb+' delete'))return false;
  if(!(res&&res.data||[]).length){_writeErr({error:{code:'42501',message:'refused'}},tb+' delete');return false;}
  return true;
}
async function _sntDel(id){
  const r=_sntOf(S._sntSid).find(x=>String(x.id)===String(id));
  if(!r||!await _s10Del('session_notes',r.id,'sntDelQ',String(r.body||'').slice(0,200)))return;
  logAction(_lgw(()=>`${t('sntTitle')}: ${t('scDeleteBtn')} · ${String(r.body||'').slice(0,60)}`));
  _sntRt({op:'DELETE',old:r});
}
async function _incLoad(col,v){
  const o=_inc();let r;
  try{r=await sb.from('booking_incidents').select().eq(col,v).order('happened_at',{ascending:false}).limit(200);}catch(e){r={error:e};}
  if(!r||r.error){if(_s10Miss(r&&r.error))o.miss=true;else o.at.delete(col+'='+v);return;} // a read that failed is asked again at the next paint, not stamped as read for the page's life
  let ch=false;
  for(const[k,x]of o.all)if(String(x[col])===String(v)){o.all.delete(k);ch=true;}
  (r.data||[]).forEach(x=>{o.all.set(String(x.id),x);ch=true;});
  if(ch)_incPaint();
}
// What shows incidents follows a change: the roster (its ⋯ menus), the account window, the open pop-up.
function _incPaint(){
  if(S.view==='staff'&&(S.staffTab==='queue'||S.staffTab==='satride'))renderStaffQueue(); // and the Saturday ride's After (sr3a)
  if(S._ah){S._ah.sig=null;_ahRender();}
  const il=document.getElementById('inc-list');if(il&&(S._incBid||S._incSid))il.innerHTML=_incItems(S._incBid);
}
function _incItems(bid){const l=bid?_incRows('booking_id',bid):_incRows('session_id',S._incSid).filter(r=>r.booking_id==null);return l.map(r=>_incLi(r,bid||!r.rider_name?'':`<b>${esc(r.rider_name)}</b> · `,_incqMine(r)?` <button type="button" class="btn-sm btn-muted incq-ed" data-on-click="${_on('_incqEdit',String(r.id))}">${esc(t('incqMore'))}</button>`:'')).join('');}
// Record incident: what happened (named buttons), how serious, when (now unless changed), a note and a photo; the database
// stamps who recorded it. On a rider's booking, or on the session itself (_incOpenS): a near miss, a hazard on the route,
// somebody who is no rider.
async function _incOpen(bid){
  const e=_qGet(bid);if(!e)return;
  if(_inc().miss){toast(t('dbPending'),'error');return;}
  S._incBid=String(bid);S._incSid='';
  const w=_editOk('queue');
  if(w&&await _incqOk()){if(S._incBid!==String(bid))return;_incqOpen(S._incBid,e.sessionId,e.name||'#'+e.queueNum);}else _incSheet(e.name||'#'+e.queueNum,w); // the four buttons and the map (31 December 2026)
  _incNeed('booking_id',S._incBid,1);
}
async function _incOpenS(sid){
  const s=_sessGet(sid);if(!s||!_editOk('queue')||!_incV2())return;
  S._incBid=null;S._incSid=String(sid);
  const nm=_evName(s)+' '+shortDate(String(s.session_date||s.id).slice(0,10));
  if(await _incqOk()){if(S._incSid!==String(sid))return;_incqOpen('',S._incSid,nm);}else _incSheet(nm,true);
  _incNeed('session_id',S._incSid,1);
}
function _incSheet(name,w){
  S._incKind='';S._incSev='';S._incPh='';S._incPhN=(S._incPhN||0)+1;S._incPhB=false;
  const v2=_incV2(),ks=Object.keys(BKI_K).filter(k=>v2||!['near_miss','hazard'].includes(k)),now=new Date(Date.now()+108e5).toISOString().slice(0,16);
  const pick=(id,l,o,ks,fn,on)=>`<div class="snt-lbl" id="${id}">${esc(t(l))}</div>
      <div class="inc-kinds" role="group" aria-labelledby="${id}">${ks.map(k=>`<button type="button" class="inc-k" data-g="${fn}" data-k="${k}" aria-pressed="false" data-on-click="${on(k)}">${esc(t(o[k]))}</button>`).join('')}</div>`;
  _dkSheet(t('incdMenu')+' · '+name,
    `<ul class="inc-list" id="inc-list">${_incItems(S._incBid)}</ul>${w?`<div class="inc-form">
      ${pick('inc-k-l','incdKind',BKI_K,ks,'k',k=>_on('_incKind',k))}
      ${v2?pick('inc-s-l','sfsSev',INC_SEV,Object.keys(INC_SEV),'s',k=>_on('_incSevSet',k)):''}
      ${S._incBid?'':`<label class="snt-lbl" for="inc-who">${esc(t('incdWho'))}</label><input id="inc-who" type="text" maxlength="120" autocomplete="off">`}
      <label class="snt-lbl" for="inc-at">${esc(t('incdAt'))}</label><input id="inc-at" type="datetime-local" value="${now}" max="${now}">
      <label class="snt-lbl" for="inc-note">${esc(t('incdNote'))}</label><textarea id="inc-note" rows="3" maxlength="1000"></textarea>
      ${v2?`<div class="snt-lbl" id="inc-ph-l">${esc(t('retPhotoLabel'))}</div><div class="flx-rt-prow" id="inc-ph">${_incPhHtml()}</div>`:''}
      <div class="sc-meta">${esc(t('incdBy').replace('{0}',S._meName||_opName()||'—'))}</div>
      <div id="inc-err" class="inc-err" role="alert"></div></div>`:''}`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_dkClose')}">${t('closeBtn')}</button>${w?`<button type="button" class="btn-primary" id="inc-save" data-on-click="${_on('_incSave')}">${_artIcon('warn',14)} ${t('incdMenu')}</button>`:''}`);
}
function _incPress(g,k){document.querySelectorAll(`#desk-sheet .inc-k[data-g="${g}"]`).forEach(b=>b.setAttribute('aria-pressed',String(b.getAttribute('data-k')===k)));const er=document.getElementById('inc-err');if(er)er.textContent='';}
function _incKind(k){S._incKind=k;_incPress('k',k);}
function _incSevSet(k){S._incSev=S._incSev===k?'':k;_incPress('s',S._incSev);}
function _incPhHtml(){const u=S._incPh,b=S._incPhB;return`${u?`<img ${_sphA(u,'src')} alt="${esc(t('incdPhoto'))}" class="flx-rt-thumb">`:''}<label class="btn-secondary btn-sm flx-rt-pbtn">${t(b?'retPhotoBusy':u?'retPhotoAgain':'retPhotoAdd')}<input type="file" accept="image/*" capture="environment" class="flx-file-in" aria-labelledby="inc-ph-l" data-on-change="${_on('_incPhPick',_EL)}"${b?' disabled':''}></label>`;}
// A picture belongs to the sheet it was picked on: one still going when that sheet closed is left out of the next.
function _incPhPick(el){
  if(!(el.files&&el.files[0]))return;
  const n=S._incPhN,draw=()=>{const h=document.getElementById('inc-ph');if(h)h.innerHTML=_incPhHtml();};
  const done=u=>{if(S._incPhN!==n)return;S._incPhB=false;if(/^https:\/\//.test(u||''))S._incPh=u;else{const er=document.getElementById('inc-err');if(er)er.textContent=t('retPhotoFail');}draw();};
  S._incPhB=true;pickImage(el,done,1280,false,()=>done(''),_sphOut);draw();
}
async function _incSave(){
  const bid=S._incBid,sid=S._incSid,k=S._incKind,er=document.getElementById('inc-err');if(!(bid||sid)||S._incBusy||S._incPhB)return;
  if(!_own(BKI_K,k)){if(er)er.textContent=t('incdPickKind');return;}
  const at=String((document.getElementById('inc-at')||{}).value||''),ms=at?Date.parse(at+':00+03:00'):Date.now();
  if(!isFinite(ms)||ms>Date.now()+6e5){if(er)er.textContent=t('incdFuture');return;}
  const val=id=>String((document.getElementById(id)||{}).value||'').trim(),note=val('inc-note').slice(0,1000),who=bid?'':val('inc-who').slice(0,120);
  S._incBusy=true;let r;
  // A first-names-only account may write an incident but reads none back (pii_min_block, bug hunt 2026-12-09 dbgrants-1).
  const row0={...(bid?{booking_id:bid}:{session_id:sid,rider_name:who||null}),kind:k,note:note||null,happened_at:new Date(ms).toISOString(),...(S._incSev?{severity:S._incSev}:{}),...(S._incPh?{photo:S._incPh}:{})};
  if(S._piiMin){try{r=await sb.from('booking_incidents').insert(row0);}catch(e){r={error:e};}}
  else{try{r=await sb.from('booking_incidents').insert(row0).select();}catch(e){r={error:e};}}
  S._incBusy=false;
  if(r&&r.error&&_s10Miss(r.error)){_inc().miss=true;toast(t('dbPending'),'error');return;}
  if(_writeErr(r,'incident'))return;
  const row=r&&Array.isArray(r.data)&&r.data[0];if(row)_inc().all.set(String(row.id),row);
  const s=bid?null:_sessGet(sid);
  logAction(_lgw(()=>`${t('incdMenu')}: ${bid?(_qGet(bid)||{}).name||'':[who,s&&_evName(s)].filter(Boolean).join(' · ')} · ${t(BKI_K[k])}`));
  _dkClose();S._incBid=S._incSid=null;S._incOpenAt=0;
  _incPaint();
}
// History > Incidents (admins): New, then Followed up, then Closed, newest first; search, Filters and Export as on the other
// lists. Follow up writes what was done and closes one. (RLS lets an admin delete one; the page offers no button.)
function _incH(){return S._incH||(S._incH={f:'all',q:'',kind:'',sev:'',rows:null,n:40});}
async function _incHist(){
  const h=document.getElementById('inc-host');if(!h)return;
  if(!_incH().rows)h.innerHTML=skeletonList();
  let r;try{r=await _pagedAll(()=>sb.from('booking_incidents').select('*').order('id'));}catch(e){r={error:e};}
  if(!h.isConnected)return;
  if(!r||r.error){h.innerHTML=_s10Miss(r&&r.error)?_emptyState(t('dbPending')):_loadErr(t('errConnection'),_on('_incHist'));return;}
  const o={new:0,followed:1},st=x=>o[x.status]??2;
  _incH().rows=(r.data||[]).sort((a,b)=>st(a)-st(b)||String(b.happened_at).localeCompare(String(a.happened_at)));
  _incH().rows.forEach(x=>_inc().all.set(String(x.id),x));
  if(_incH().rows.some(x=>'status' in x))S._incV=true;
  _incHDraw();
}
function _incHSet(k,v){const H=_incH();H[k]=String(v||'');H.n=40;_incHDraw();}
function _incHQ(v){const H=_incH();H.q=String(v||'');H.n=40;const l=document.getElementById('inc-hl');if(l)l.innerHTML=_incHList();}
function _incHMore(){_incH().n+=40;const l=document.getElementById('inc-hl');if(l)l.innerHTML=_incHList();}
function _incHShown(){
  const H=_incH(),ws=H.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return(H.rows||[]).filter(x=>(H.f==='all'||x.status===H.f)&&(!H.kind||x.kind===H.kind)&&(!H.sev||x.severity===H.sev)&&(!ws.length||_sxHit([x.rider_name,x.note,x.author_name,x.action_taken,_incHSess(x)].filter(Boolean).join(' ').toLowerCase(),ws)));
}
function _incHSess(x){const s=_sessGet(x.session_id);return s?_evName(s)+' '+shortDate(String(s.session_date||s.id).slice(0,10)):'';}
function _incHList(){
  const H=_incH(),L=_incHShown();if(!L.length)return _emptyState(t((H.rows||[]).length?'sfsNoMatch':'incdNone'));
  return _incqWhere(L)+`<ul class="inc-list inc-hist">${L.slice(0,H.n).map(x=>{
    const v2='status' in x,st=_own(INC_ST,x.status)?x.status:'closed',li=_incLi(x,`${v2?`<span class="inc-st inc-st-${st}">${esc(t(INC_ST[st]))}</span>`:''}<b>${esc(x.rider_name||'—')}</b> · `);
    return v2?li.replace(/<\/li>$/,()=>`${x.photo&&/^https:\/\//.test(x.photo)?`<a ${_sphA(x.photo,'href')} target="_blank" rel="noopener" class="flx-inc-ph"><img loading="lazy" decoding="async" ${_sphA(x.photo,'src')} alt="${esc(t('incdPhoto'))}"></a>`:''}${x.action_taken?`<div class="inc-act"><b>${esc(t('incdAction'))}</b> · ${esc(x.reviewed_name||'—')}<div class="inc-note">${esc(x.action_taken)}</div></div>`:''}<div class="inc-acts"><button type="button" class="btn-sm ${st==='closed'?'btn-muted':'btn-secondary'}" data-on-click="${_on('_incRev',String(x.id))}">${esc(t(st==='closed'?'editBtn':'mkReview'))}</button></div></li>`):li;}).join('')}</ul>
    ${_nOfM(Math.min(H.n,L.length),L.length,_on('_incHMore'),40,'inc-more')}`;
}
function _incHDraw(){
  const h=document.getElementById('inc-host');if(!h)return;const H=_incH(),R=H.rows||[],v2=_incV2();
  const opt=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`,sel=(k,l,o)=>_fField(esc(t(l)),`<select aria-label="${esc(t(l))}" data-on-change="${_on('_incHSet',k,_P('value'))}">${opt('',t('filterAll'),!H[k])}${Object.keys(o).map(x=>opt(x,t(o[x]),H[k]===x)).join('')}</select>`);
  const pill=(k,l)=>`<button type="button" class="filter-pill${H.f===k?' active':''}" aria-pressed="${H.f===k}" data-on-click="${_on('_incHSet','f',k)}">${esc(t(l))}${_cnt(k==='all'?R.length:R.filter(x=>x.status===k).length)}</button>`;
  h.innerHTML=`<div class="filter-bar">${listToolbar({key:'inch',q:{v:H.q,fn:_on('_incHQ',_P('value')),ph:t('searchWord')},pills:pill('all','filterAll')+(v2?Object.keys(INC_ST).map(k=>pill(k,INC_ST[k])).join(''):''),
    f:[sel('kind','incdKind',BKI_K)+(v2?sel('sev','sfsSev',INC_SEV):''),'',_fS(_incH,'kind sev'),_incHDraw],csv:R.length?_on('_incHCsv'):''})}</div><div id="inc-hl">${_incHList()}</div>`;
}
function _incHCsv(){
  const L=_incHShown();if(!L.length)return;
  _downloadCsv('incidents.csv',[[t('colDate'),t('colStatus'),t('incdKind'),t('sfsSev'),t('auWho'),t('sfsSession'),t('incdNote'),t('incdBy').replace('{0}','').trim(),t('incdAction'),t('tillClosedBy'),t('sfsFClo')],
    ...L.map(x=>[fmtStamp(x.happened_at),x.status?t(INC_ST[x.status]||'sfsFClo'):'',t(_own(BKI_K,x.kind)?BKI_K[x.kind]:'incdOther'),_own(INC_SEV,x.severity)?t(INC_SEV[x.severity]):'',x.rider_name,_incHSess(x),x.note,x.author_name,x.action_taken,x.reviewed_name,x.closed_at?fmtStamp(x.closed_at):''])],t('incdTitle'));
}
// Follow up one incident: what was done, then Save (followed up) or Close incident.
function _incRev(id){
  const x=(_incH().rows||[]).find(r=>String(r.id)===String(id));if(!x||!isAdmin())return;
  const cl=x.status==='closed';
  _dkSheet(t(_own(BKI_K,x.kind)?BKI_K[x.kind]:'incdOther')+(x.rider_name?' · '+x.rider_name:''),`<ul class="inc-list">${_incLi(x)}</ul>${x.spot_x!=null?_incMap({x:x.spot_x,y:x.spot_y}):''}<div class="inc-form"><label class="snt-lbl" for="inc-act">${esc(t('incdAction'))}</label><textarea id="inc-act" rows="4" maxlength="1000">${esc(x.action_taken||'')}</textarea><div id="inc-err" class="inc-err" role="alert"></div></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_dkClose')}">${t('closeBtn')}</button><button type="button" class="btn-secondary" data-on-click="${_on('_incRevGo',String(x.id),'followed')}">${t(cl?'mkReopen':'saveBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on('_incRevGo',String(x.id),'closed')}">${t(cl?'saveBtn':'incdClose')}</button>`);
}
async function _incRevGo(id,st){
  const el=document.getElementById('inc-act'),er=document.getElementById('inc-err');if(!el||S._incBusy)return;
  const act=String(el.value||'').trim().slice(0,1000);
  if(!act){if(er)er.textContent=t('incdActErr');el.focus();return;}
  S._incBusy=true;let r;try{r=await sb.rpc('staff_incident_review',{p_id:Number(id),p_status:st,p_action:act});}catch(e){r={error:e};}
  S._incBusy=false;
  if(_writeErr(r,'incident review'))return;
  const row=r.data&&r.data.row,H=_incH();
  if(row){H.rows=(H.rows||[]).map(x=>String(x.id)===String(id)?row:x);_inc().all.set(String(id),row);}
  logAction(_lgw(()=>`${t('incdTitle')}: ${t(INC_ST[st])} · ${row?t(_own(BKI_K,row.kind)?BKI_K[row.kind]:'incdOther'):''} · ${act.slice(0,80)}`));
  _dkClose();S._incOpenAt=0;_incHDraw();try{_ntSync();}catch(_){}
}
// A small centred sheet of the desk part's own (My shift, Join a party).
function _dkSheet(title,body,foot){
  let m=document.getElementById('desk-sheet');
  if(!m){m=document.createElement('div');m.id='desk-sheet';document.body.appendChild(m);}
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__dkBg",_EV,_EL)}">
    <div class="confirm-box dk-sheet" role="dialog" aria-modal="true" aria-labelledby="dk-sheet-t">
      <div class="chrome-dh10"><h2 class="chrome-dt" id="dk-sheet-t">${esc(title)}</h2>
        <button data-on-click="${_on("_dkClose")}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="chrome-dbody dk-sheet-body">${body}</div>
      <div class="chrome-dact">${foot||`<button class="btn-secondary" data-on-click="${_on("_dkClose")}">${t('closeBtn')}</button>`}</div>
    </div></div>`;
  if(S._ckRet)S._ckRet.on=1; // opened from a line of a night's list: closing it goes back there (_ckAway)
  if(!m.contains(document.activeElement))try{m.querySelector('.x-close').focus();}catch(_){} // the keyboard and a screen reader start inside the sheet, not on the roster behind it
}
function _on__dkBg(event,el){if(event.target===el)_dkClose();}
function _dkClose(){const m=document.getElementById('desk-sheet');if(m){m.style.display='none';m.innerHTML='';}const f=S._dkFrom;S._dkFrom=null;try{if(f&&f.isConnected)f.focus();}catch(_){}
  const r=S._ckRet;S._ckRet=null;if(r&&r.on&&Date.now()-r.at<9e5&&_sessGet(r.sid))_ckOpen(r.L,r.sid,r.gate);}
// ── Move selected riders to another session (staff Bookings round, 2026-11-18, item 2) ──
// The bulk row's Move {0}: the ticked riders still in line (_bmvOk) and, with the switch, the rest of their party on that
// night go to one session picked in the shared session picker. Each goes as Edit Booking's session change moves one booking
// (_bkRideCols, _bkMoveCols, _bkMoveWrite), three at a time (_saveLane): the single move is a page write, and the numbers
// come from this desk's copy, counted up so two riders of one move never share one. The target's places are asked about as
// Add anyway asks a walk-in. Paint first: the rows leave the roster at once; a refused one comes back, still ticked, and is
// named in the dialog with why. One Log line per rider (kind 'move') and one topbar Undo for them all.
function _bmvOpen(){
  if(_offlineStop(_bmvOpen))return;
  const ids=S.sfSelected.filter(id=>_bmvOk(_qGet(id)));if(!ids.length)return;
  S._bmv={ids,party:true,to:'',err:''};S._dkFrom=document.activeElement;_bmvPaint();
}
// The riders the move takes: the ticked ones still in line, then their party's other riders on that night who can move.
function _bmvSet(){
  const b=S._bmv,base=b.ids.map(id=>_qGet(id)).filter(_bmvOk),seen=new Set(base.map(e=>e.id)),mates=[];
  base.forEach(e=>_partyOf(e).forEach(x=>{if(!seen.has(x.id)&&_bmvOk(x)){seen.add(x.id);mates.push(x);}}));
  return{mates,all:b.party?base.concat(mates):base};
}
// A session they may go to: open (or full: asked about), not over, not called off, not a draft, not an approval ride or a
// Blood Donation (their own forms), and not the one they are on.
function _bmvTo(s,from){return!!s&&!from.has(s.id)&&_sessLive(s)&&!_sessEnded(s)&&!s.cancelled_at&&!s.draft&&!_isApprovalRide(s)&&!_isBlood(s);}
function _bmvGoLbl(all){const n=all.length,nc=_noCycle(_sessGet((all[0]||{}).sessionId));return n===1?t(nc?'bmvGoP1':'bmvGoR1'):_tnk(nc?'bmvGoP':'bmvGoR',n).replace('{0}',n);}
// The target's places left, then each moving rider's type where the session counts it (_tylN), on one line.
function _bmvFigs(all){
  const b=S._bmv,s=b&&b.to&&_sessGet(b.to);if(!s)return'';
  const L=spotsLeft(s.id),tys=_tylOk(s)?[...new Set(all.map(e=>e.typePreference))].map(ty=>[ty,_tylN(s,ty,L)]).filter(x=>x[1]!=null):[];
  return`<span class="tyl-row"${tys.length?` role="group" aria-label="${esc(t('tylAria'))}"`:''}><span class="tyl${L?'':' tyl-0'}">${esc(t('bmvLeft')).replace('{0}',`<b class="num">${L}</b>`)}</span>${tys.map(([ty,n])=>`<span class="tyl${n==='x'?' tyl-x':n?'':' tyl-0'}">${esc(typeLabel(ty))} ${n==='x'?esc(t('tylClosed')):esc(t('tylLeft')).replace('{0}',`<b class="num">${n}</b>`)}</span>`).join('')}</span>`;
}
function _bmvPaint(){
  const b=S._bmv;if(!b)return;
  const{mates,all}=_bmvSet(),from=new Set(all.map(e=>e.sessionId));
  if(b.to&&!_bmvTo(_sessGet(b.to),from))b.to='';
  const opts=allSessions().filter(s=>_bmvTo(s,from)).map(s=>`<option value="${esc(s.id)}"${s.id===b.to?' selected':''}>${esc(_sessLabel(s))}</option>`).join('');
  _dkSheet(t('bmvTitle'),`<div><label class="snt-lbl" for="bmv-sess-spk">${esc(t('bmvTo'))}</label>${_spk(`<select id="bmv-sess" aria-label="${esc(t('bmvTo'))}" data-on-change="${_on('_bmvPick',_P('value'))}"><option value=""${b.to?'':' selected'} disabled>${esc(t('bmvPick'))}</option>${opts}</select>`)}</div>
    <div id="bmv-figs">${_bmvFigs(all)}</div>
    ${mates.length?`<label class="bmv-party"><input type="checkbox" class="web-toggle" id="bmv-party" role="switch"${b.party?' checked':''} data-on-change="${_on('_bmvParty',_EL)}">${esc(t('bmvParty'))} (+${mates.length})</label>`:''}
    <div id="bmv-err" class="inc-err" role="alert">${esc(b.err)}</div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_dkClose')}">${t('closeBtn')}</button><button type="button" class="btn-primary" id="bmv-go" data-on-click="${_on('_bmvGo')}">${esc(_bmvGoLbl(all))}</button>`);
}
function _bmvPick(v){const b=S._bmv;if(!b)return;b.to=String(v||'');b.err='';const f=document.getElementById('bmv-figs'),er=document.getElementById('bmv-err');if(f)f.innerHTML=_bmvFigs(_bmvSet().all);if(er)er.textContent='';}
function _bmvParty(el){const b=S._bmv;if(!b)return;b.party=!!el.checked;const all=_bmvSet().all,g=document.getElementById('bmv-go'),f=document.getElementById('bmv-figs');if(g)g.textContent=_bmvGoLbl(all);if(f)f.innerHTML=_bmvFigs(all);}
async function _bmvGo(){
  const b=S._bmv,er=document.getElementById('bmv-err');if(!b||!er||b.busy)return;
  const s=b.to&&_sessDisp(b.to);if(!s){er.textContent=t('bmvPick');return;} // never greyed out in advance: tapped short, it says what is missing
  if(_offlineStop(_bmvGo))return; // the desk outbox cannot carry a move: its number is this desk's guess at the time
  const es=_bmvSet().all.filter(e=>e.sessionId!==b.to);if(!es.length){S._bmv=null;_dkClose();return;}
  b.busy=true;const g=document.getElementById('bmv-go');if(g)g.setAttribute('aria-busy','true');
  try{await _bmvRun(b,s,es);}finally{b.busy=false;const g2=document.getElementById('bmv-go');if(g2)g2.removeAttribute('aria-busy');}
}
const BMV_F={session_id:'sessionId',session_day:'sessionDay',session_date:'sessionDate',queue_num:'queueNum',status:'status',type_preference:'typePreference',size:'size',price:'price',ride_group:'rideGroup',run_km:'runKm',assigned_bike_id:'assignedBikeId',reserved:'reserved',reserved_bike_no:'reservedBikeNo'};
async function _bmvRun(b,s,es){
  const to=s.id,lbl=_sessLabel(s),fail=[],go=[];
  let top=0,rl=null;
  const nx=()=>(top=Math.max(top+1,nextQNum(to)));
  const renum=async()=>{rl=rl||loadDataLight().finally(()=>{rl=null;});await rl;return nx();}; // one fresh read for the lanes
  for(const e of es){
    const rc=_bkRideCols(e,to,e.rideGroup,e.runKm);
    if(rc.err){fail.push([e,t(rc.err==='rg'?'errPickGroup':rc.err==='km'?'errRunKm':'runAgeTitle')]);continue;}
    const mc=await _bkMoveCols(e,to,e.typePreference||'Any',e.height||null,nx());
    if(mc.err){fail.push([e,mc.err]);continue;}
    go.push({e,p:Object.assign({},rc.p,mc.p)});
  }
  if(go.length){ // the session's places, else a type's own, asked as Add anyway asks (_capAsk); the server lets a staff move pass
    const ty=x=>x.p.type_preference||x.e.typePreference,cap=Math.max(0,(s.capacity||12)-_n6rOutN(s));
    const tk=(_qBySession().get(to)||[]).filter(e=>_holdsSpot(e,s)).length,need=go.filter(x=>_holdsSpot({typePreference:ty(x),status:'waiting'},s)).length;
    const f=tk+need>cap?null:_capOver(go.map(x=>({status:'waiting',session_id:to,type_preference:ty(x)})));
    const q=tk+need>cap?t('bmvFullQ').replace('{0}',lbl).replace('{1}',tk+need).replace('{2}',cap):f?t('bmvTypeQ').replace('{0}',typeLabel(f.ty)).replace('{1}',lbl).replace('{2}',f.n).replace('{3}',f.of):'';
    if(q&&!await askConfirm({title:q,confirmLabel:t('bmvAnyway'),confirmClass:'btn-primary',cancelLabel:t('bmvPickOther')}))return; // Pick another session: the dialog stays
  }
  // a rider another desk moved on while this one asked is left out, as one who could not move
  const live=go.filter(x=>{const c=_qGet(x.e.id);if(!c||c.status!==x.e.status||c.sessionId!==x.e.sessionId){fail.push([x.e,t('errChangedElsewhere')]);return false;}x.e=c;return true;}); // named with the ones that could not move (full review 2026-12-22, app57-6)
  live.forEach(x=>{x.prev={...x.e};x.back={};Object.keys(x.p).forEach(k=>{const f=BMV_F[k];if(f){x.back[k]=x.e[f]??null;x.e[f]=x.p[k];}});});
  const ids=new Set(live.map(x=>x.e.id));
  S.sfSelected=S.sfSelected.filter(id=>!ids.has(id));S.queue=getQueue().slice();renderStaffQueue(); // paint first
  const res=await _saveLane(live,async x=>{try{return await _bkMoveWrite(x.prev,x.p,x.prev.status,renum);}catch(err){return{error:err};}});
  const done=[];
  live.forEach((x,i)=>{
    const r=res[i];
    if(_landed(r)){const d0=r.data[0]||{};x.paid='paid' in d0?!!d0.paid:!!x.prev.paid;done.push(x);return;}
    Object.keys(x.p).forEach(k=>{const f=BMV_F[k];if(f)x.e[f]=x.prev[f];}); // back on its night, still ticked
    if(r&&r.error){const k=_errKind(r.error);if(k==='net'){S._netDown=true;_updateConnUI();}else _writeLog(r.error,'bulk move',k);}
    fail.push([x.prev,r&&r.error?_errMessage(r.error):t('errChangedElsewhere')]);
  });
  if(fail.length)S.sfSelected=[...new Set([...S.sfSelected,...fail.map(([e])=>e.id)])];
  S.queue=getQueue().slice();renderStaffQueue();
  if(done.length){
    _logEach(done.map(x=>x.prev),e=>`${t('bmvLog')}: #${e.queueNum} ${e.name} → ${lbl}`,'move');
    const ds=done.map(x=>({id:x.prev.id,back:x.back,st:x.p.status||x.prev.status,paid:x.paid,wl:x.prev.status==='waitlist',ad:entryAddons(x.prev)}));
    pushUndo(_lgw(()=>`${t('bmvUndo')} · ${ds.length}`),()=>_bmvUndo(ds,to));
  }
  if(fail.length){b.ids=fail.map(([e])=>e.id);b.err=t('bmvNotMoved').replace('{0}',fail.length)+' '+fail.map(([e,m])=>`#${e.queueNum??''} ${e.name||''}: ${m}`).join(' · ');_bmvPaint();}
  else{S._bmv=null;_dkClose();}
  await loadDataLight(); // the nights they left move too: the next waitlisted rider up, the session's fill
  _qPaintSoon();
  const fg=document.getElementById('bmv-figs');if(S._bmv&&fg)fg.innerHTML=_bmvFigs(_bmvSet().all);
}
// The topbar Undo: each rider back on the night they left with what the move changed, guarded on the row as the move left
// it (a rider checked in, paid or moved again since stays, and that is said); a waitlisted one gives back what it reserved.
async function _bmvUndo(ds,to){
  // The number a rider left may have gone to a booking added there since (23505): taken again, as the move does
  // (_bkMoveWrite): one fresh read for the lanes, then the next free number on that night (bug hunt 2026-11-18, app37-7).
  const top={};let rl=null;
  const renum=async sid=>{rl=rl||loadDataLight().finally(()=>{rl=null;});await rl;return(top[sid]=Math.max((top[sid]||0)+1,nextQNum(sid)));};
  const dup=x=>!!(x&&x.error&&(String(x.error.code||x.error.message).includes('23505')||/duplicate|unique/i.test(x.error.message||'')));
  const r=await _saveLane(ds,async d=>{
    const go=()=>sb.from('queue_entries').update(d.back).eq('id',d.id).eq('status',d.st).eq('session_id',to).eq('paid',d.paid).select('id');
    let x=await go();
    if(dup(x)&&'queue_num' in d.back&&d.back.session_id){d.back.queue_num=await renum(d.back.session_id);x=await go();}
    return x;
  });
  const back=ds.filter((d,i)=>_landed(r[i]));
  for(const d of back)if(d.wl)await _addonStockQ(d.ad,1);
  if(!_writeErr(r,'undo move')&&back.length<ds.length)toast(t('errChangedElsewhere'),'warning');
  await loadDataLight();renderStaffQueue();
  if(!back.length)return false;
}
// ── Lost and found (the user, 2026-11-18, item 10 of the staff Bookings round: "Lost and found for any item. The Lockers
// section already keeps a left-behind list (kept until, WhatsApp, donated). This opens it to anything found at a night,
// linked to a booking when known."; migration 20261118221000, found_items) ──
// One centred desk sheet (_lnfOpen, a desk part entry): from Bookings' Session tools the night's found items, then every
// item still kept (any night, and the locker items still kept, which open Lockers' own record), with Add; from a
// booking's menu (Record found item) and from Lockers > Items it opens on the form. Reads are narrow: the night's items
// and the kept ones in one read when the sheet opens; another desk's change comes on staff-ref (_lnfRt, by a built name).
// The photo (a data: URL) is read only when an item is edited. S._lnf: all = id -> row (no photo), miss = no table yet.
const LNF_COLS='id,session_id,booking_id,customer_id,name,what,place,note,state,keep_until,created_at,created_by,updated_at,updated_by';
const LNF_KEEP_DAYS=14; // as the locker items (locker_items, _lk_items_fill)
const LNF_ST={kept:'lnfStKept',collected:'lnfStColl',disposed:'lnfStDisp'};
function _lnf(){return S._lnf||(S._lnf={all:new Map(),lk:[],busy:false,miss:false});}
function _lnfStTxt(k){return t(LNF_ST[k]||'lnfStKept');}
function _lnfDay(sid){const s=_sessGet(sid);return String((s&&(s.session_date||s.id))||sid||'').slice(0,10);}
function _lnfPlus(day,n){const d=new Date(String(day).slice(0,10)+'T00:00:00Z');if(isNaN(+d))return'';d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function _lnfSessTxt(sid){const s=_sessGet(sid);return s?_evName(s)+' '+shortDate(_lnfDay(sid)):String(sid||'');}
// Whose it is, as the sheet says it: the name the database copied, else the booking's or the account's as this desk holds them.
function _lnfOwner(r){const e=r.booking_id&&_qGet(r.booking_id),c=r.customer_id&&_custById(r.customer_id);return[(r.name||(e&&e.name)||(c&&c.name)||'').trim(),e?_bkNo(e):''].filter(Boolean).join(' · ');}
function _lnfPhone(r){const e=r.booking_id&&_qGet(r.booking_id),cid=r.customer_id||(e&&e.customerId)||'',c=cid&&_custById(cid);return _waDigits(_waNum(c)||(e&&e.phone)||'');}
// The message to the owner, each half in its own language whatever the staff screen reads (as the locker messages).
function _lnfMsg(r){
  const s=_sessGet(r.session_id),f=(v,ar)=>{try{return _fmtD(new Date(String(v).slice(0,10)+'T12:00:00+03:00'),{weekday:'short',day:'numeric',month:'short',timeZone:KSA_TZ},ar?'ar-u-ca-gregory-nu-latn':'en-GB-u-ca-gregory');}catch(_){return String(v||'');}};
  // the night's name as _evName gives it in that half's language, whatever the staff screen reads (bug hunt 2026-11-18, app37-8)
  const nm=ar=>{if(!s)return'';const w=S.lang;S.lang=ar?'ar':'en';try{return _evName(s);}finally{S.lang=w;}},day=_lnfDay(r.session_id),until=r.keep_until||_lnfPlus(day,LNF_KEEP_DAYS),what=String(r.what||'').trim();
  return`MicroMobility: we found something of yours at ${nm(0)} on ${f(day,0)}: ${what}. We keep it until ${f(until,0)}. Reply here to arrange collection.\n`
    +`MicroMobility: وجدنا غرضاً يخصّك في ${nm(1)} بتاريخ ${f(day,1)}: ${what}. نحتفظ به حتى ${f(until,1)}. يُرجى الرد هنا لترتيب استلامه.`;
}
function _lnfOpen(sid,bid,fid){
  sid=String(sid||'');const o=_lnf();
  if(o.miss){toast(t('dbPending'),'error');return;}
  const r=fid&&o.all.get(String(fid));if(r)sid=String(r.session_id);
  if(!sid)return;
  if(!S._dkFrom)S._dkFrom=document.activeElement;
  S._lnfV={sid,view:'list',solo:!!(bid||fid),f:null,busy:false};
  if(!(LANG.ar&&LANG.ar.evJccName))loadLangPack('ar').then(ok=>{const V=S._lnfV;if(ok&&V&&V.view==='list')_lnfDraw();},()=>{}); // the message's Arabic half (_lnfMsg)
  if(bid||fid)_lnfForm(fid||'',bid||'');else _lnfDraw(1);
  _lnfLoad(sid,fid);
}
async function _lnfLoad(sid,fid){
  const o=_lnf();o.busy=true;
  const q=sb.from('found_items').select(LNF_COLS).or(`session_id.eq."${String(sid).replace(/"/g,'')}",state.eq.kept`).order('created_at',{ascending:false}).limit(400);
  const lq=sb.from('locker_items').select('rental_id,note,state,keep_until,locker_rentals(day,name,customer_id,locker_id,lockers(code))').eq('state','kept').order('keep_until').limit(200);
  let r,l;try{[r,l]=await Promise.all([q,lq]);}catch(e){r={error:e};}
  o.busy=false;
  if(!r||r.error){if(_s10Miss(r&&r.error)){o.miss=true;if(document.getElementById('lnf-body')){_lnfClose();toast(t('dbPending'),'error');}}else if(S._lnfV){S._lnfV.err=true;if(S._lnfV.f&&!S._lnfV.f.loaded){S._lnfV.view='list';S._lnfV.f=null;}_lnfDraw();}return;}
  for(const[k,x]of o.all)if(x.state==='kept'||String(x.session_id)===String(sid))o.all.delete(k);
  (r.data||[]).filter(x=>x.state==='kept'||String(x.session_id)===String(sid)).forEach(x=>o.all.set(String(x.id),x));
  o.lk=(l&&!l.error&&Array.isArray(l.data))?l.data.filter(x=>x.state==='kept'):[];
  const V=S._lnfV;if(!V||V.sid!==String(sid))return;V.err=false;
  let filled=false;
  if(fid&&V.f&&V.f.id===String(fid)&&!V.f.loaded){if(!o.all.has(V.f.id)){if(document.getElementById('lnf-body'))_lnfClose();toast(t('lnfGone'),'warning');return;}_lnfFill(V.f);filled=true;}
  if(!filled&&V.view==='form'&&V.f&&document.getElementById('lnf-what'))return; // the form staff are typing in shows nothing of this read: it is not built again under them (full review 2026-12-22, app57-2)
  _lnfDraw();
}
// Another desk's change on staff-ref (the table's broadcast), or this desk's own answer.
function _lnfRt(p){
  const r=p&&p.row,x=r||(p&&p.old),o=_lnf();if(!x||x.id==null)return;const id=String(x.id);
  if(p.op==='DELETE')o.all.delete(id);else if(r)o.all.set(id,{...(o.all.get(id)||{}),...r});
  const V=S._lnfV;if(V&&V.view==='list')_lnfDraw();
  // Lockers > Items lists the found items too (its own read, S._lkI.found): the change is laid on it
  const I=S._lkI;if(I&&Array.isArray(I.found)){const was=I.found.find(y=>String(y.id)===id),l=I.found.filter(y=>String(y.id)!==id);if(p.op!=='DELETE'&&r)l.unshift({...(was||{}),...r});I.found=l;if(S.view==='staff'&&S.staffTab==='lockers'&&S.lkView==='items')renderLockers();}
}
function _lnfLi(r,V,w){
  const kept=r.state==='kept',late=kept&&String(r.keep_until||'')<todayStr(),ph=kept?_lnfPhone(r):'',own=_lnfOwner(r);
  const meta=[r.place,own,String(r.session_id)!==V.sid?_lnfSessTxt(r.session_id):'',kept&&r.keep_until?t('lnfUntilTxt').replace('{0}',shortDate(String(r.keep_until))):''].filter(Boolean);
  const wa=ph?`<a class="btn-sm btn-secondary lnf-wa" data-wa-t="lnfTitle"${r.booking_id?` data-wa-b="${esc(r.booking_id)}"`:''}${r.customer_id?` data-wa-c="${esc(r.customer_id)}"`:''} href="${esc(`https://wa.me/${ph}?text=${encodeURIComponent(_lnfMsg(r))}`)}" target="_blank" rel="noopener">${_artIcon('whatsapp',13)} ${esc(t('lnfWa'))}</a>`:'';
  return`<li class="inc-li lnf-row${late?' lnf-late':''}" data-lnf="${esc(String(r.id))}"><div class="lnf-top"><b class="lnf-what">${esc(r.what||'')}</b><span class="lnf-st lnf-st-${esc(r.state||'kept')}">${esc(_lnfStTxt(r.state))}</span></div>
    ${meta.length?`<div class="sc-meta">${meta.map(x=>`<span>${esc(x)}</span>`).join('')}</div>`:''}${r.note?`<div class="inc-note">${esc(r.note)}</div>`:''}
    <div class="lnf-acts">${kept&&w?`<button type="button" class="btn-sm btn-muted lnf-coll" data-on-click="${_on('_lnfSt',String(r.id),'collected')}">${esc(t('lnfMkColl'))}</button><button type="button" class="btn-sm btn-muted lnf-disp" data-on-click="${_on('_lnfSt',String(r.id),'disposed')}">${esc(t('lnfMkDisp'))}</button>`:''}${wa}${w?`<button type="button" class="btn-sm btn-muted lnf-edit" data-on-click="${_on('_lnfForm',String(r.id),'')}">${esc(t('editBtn'))}</button>`:''}</div></li>`;
}
// A locker's item still kept: read here, edited in Lockers (its own record, _lkItemOpen) by accounts that have Lockers.
function _lnfLkLi(x){
  const r=x.locker_rentals||{},code=(r.lockers&&r.lockers.code)||'',lk=_deskTabOk('lockers');
  const meta=[r.name,r.day?shortDate(String(r.day)):'',x.keep_until?t('lnfUntilTxt').replace('{0}',shortDate(String(x.keep_until))):''].filter(Boolean);
  return`<li class="inc-li lnf-row lnf-lk${String(x.keep_until||'')<todayStr()?' lnf-late':''}"><div class="lnf-top"><b class="lnf-what">${esc(t('lnfLocker').replace('{0}',code||'—'))}</b><span class="lnf-st lnf-st-kept">${esc(_lnfStTxt('kept'))}</span></div>
    <div class="sc-meta">${meta.map(y=>`<span>${esc(y)}</span>`).join('')}</div>${x.note?`<div class="inc-note">${esc(x.note)}</div>`:''}
    ${lk?`<div class="lnf-acts"><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_lnfLkGo',x.rental_id,String(r.day||''))}">${esc(t('lnfOpenBtn'))}</button></div>`:''}</li>`;
}
function _lnfLkGo(rid,day){S._lnfV=null;_dkClose();_lkItemOpen(rid,day);}
function _lnfListHtml(){
  const V=S._lnfV,o=_lnf(),w=_editOk('queue'),ord={kept:0,collected:1,disposed:2};
  if(V.err)return _loadErr(t('errConnection'),_on('_lnfLoad',V.sid));
  const all=[...o.all.values()],mine=all.filter(r=>String(r.session_id)===V.sid).sort((a,b)=>(ord[a.state]-ord[b.state])||String(b.created_at).localeCompare(String(a.created_at)));
  const rest=all.filter(r=>String(r.session_id)!==V.sid&&r.state==='kept').sort((a,b)=>String(a.keep_until).localeCompare(String(b.keep_until)));
  const none=`<li class="snt-none">${esc(o.busy?t('loadingLabel'):t('lnfNone'))}</li>`;
  return`<h3 class="lnf-h">${esc(t('lnfThis'))} <span class="ah-n">${mine.length}</span></h3><ul class="inc-list lnf-list" id="lnf-this">${mine.length?mine.map(r=>_lnfLi(r,V,w)).join(''):none}</ul>
    ${rest.length||o.lk.length?`<h3 class="lnf-h">${esc(t('lnfKept'))} <span class="ah-n">${rest.length+o.lk.length}</span></h3><ul class="inc-list lnf-list" id="lnf-kept">${rest.map(r=>_lnfLi(r,V,w)).join('')}${o.lk.map(_lnfLkLi).join('')}</ul>`:''}`;
}
// open: a tap that shows the sheet; without it only a sheet still on screen is drawn again (an answer that came back late)
function _lnfDraw(open){
  const V=S._lnfV;if(!V||(!open&&!document.getElementById('lnf-body')))return;
  const w=_editOk('queue'),f=V.view==='form'&&V.f,sid=(f&&f.sid)||V.sid,s=_sessGet(sid);
  const title=t(f&&!f.id?'lnfAdd':'lnfTitle')+(s?' · '+_evName(s)+' '+shortDate(_lnfDay(sid)):'');
  const keep=document.getElementById('lnf-body');
  if(keep&&!f&&document.getElementById('lnf-add')){keep.innerHTML=_lnfListHtml();return;} // the list again: the sheet and its focus stay
  const ae=document.activeElement,fi=f&&keep&&ae&&keep.contains(ae)&&ae.id?ae.id:'';let ss=null,se=null;if(fi)try{ss=ae.selectionStart;se=ae.selectionEnd;}catch(_){} // the form built again: the field staff are in keeps the focus and the caret
  _dkSheet(title,`<div id="lnf-body" class="lnf-body">${f?_lnfFormHtml(f):_lnfListHtml()}</div>`,
    f?`<button type="button" class="btn-secondary" data-on-click="${_on('_lnfBack')}">${t('closeBtn')}</button><button type="button" class="btn-primary" id="lnf-save" data-on-click="${_on('_lnfSave')}"${V.busy?' disabled aria-busy="true"':''}>${esc(t(f.id?'saveBtn':'lnfAdd'))}</button>`
     :`<button type="button" class="btn-secondary" data-on-click="${_on('_lnfClose')}">${t('closeBtn')}</button>${w?`<button type="button" class="btn-primary" id="lnf-add" data-on-click="${_on('_lnfForm','','')}">${_artIcon('box',14)} ${esc(t('lnfAdd'))}</button>`:''}`);
  if(fi){const n=document.getElementById(fi);if(n)try{n.focus();if(ss!=null)n.setSelectionRange(ss,se);}catch(_){}}
}
function _lnfClose(){S._lnfV=null;_dkClose();}
function _lnfBack(){const V=S._lnfV;if(!V)return;if(V.solo){_lnfClose();return;}V.view='list';V.f=null;_lnfDraw(1);}
// The form: a new item (bid: a booking of this night it belongs to) or an item's edit (id).
function _lnfForm(id,bid){
  const V=S._lnfV;if(!V||!_editOk('queue'))return;
  const r=id&&_lnf().all.get(String(id)),sid=r&&r.session_id!=null?String(r.session_id):V.sid; // sid: the item's own night, a kept one from another night too (bug hunt 2026-11-18, app37-1)
  const f={id:id?String(id):'',sid,what:'',place:'',note:'',state:'kept',until:_lnfPlus(_lnfDay(sid),LNF_KEEP_DAYS),bid:'',cid:'',q:'',photo:null,newPhoto:null,loaded:!id,err:''};
  if(r)_lnfFill(f,r);
  if(bid&&_qGet(bid)){const e=_qGet(bid);f.bid=String(bid);f.cid=e.customerId||'';}
  V.view='form';V.f=f;_lnfDraw(1);
  if(id)_lnfPhotoRead(f);
  setTimeout(()=>{const i=document.getElementById('lnf-what');if(i)i.focus();},60);
}
function _lnfFill(f,r){r=r||_lnf().all.get(f.id);if(!r)return;Object.assign(f,{sid:r.session_id!=null?String(r.session_id):f.sid,what:r.what||'',place:r.place||'',note:r.note||'',state:r.state||'kept',until:String(r.keep_until||f.until||''),bid:r.booking_id||'',cid:r.customer_id||'',loaded:true});}
async function _lnfPhotoRead(f){
  let r;try{r=await sb.from('found_items').select('id,photo').eq('id',f.id).limit(1);}catch(e){r={error:e};}
  const V=S._lnfV;if(!V||V.f!==f||!r||r.error||!Array.isArray(r.data))return;
  const x=r.data.find(y=>String(y.id)===f.id);if(x&&x.photo){f.photo=x.photo;const n=document.getElementById('lnf-ph');if(n&&!f.newPhoto)n.innerHTML=`<img class="lk-it-img" src="${esc(x.photo)}" alt="${esc(t('lnfPhoto'))}">`;else if(!n)_lnfDraw();} // the picture alone: the form and its focus stay
}
function _lnfWhoHtml(f){
  if(f.bid||f.cid){const e=f.bid&&_qGet(f.bid),c=!e&&f.cid&&_custById(f.cid);const nm=e?[e.name,_bkNo(e)].filter(Boolean).join(' · '):c?(c.name||c.email||''):'';
    return`<div class="snt-lbl">${esc(t('lnfWho'))}</div><div class="lnf-who-p"><b>${esc(nm||'—')}</b> <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_lnfWho','','')}">${esc(t('lnfChange'))}</button></div>`;}
  return`<label class="snt-lbl" for="lnf-who">${esc(t('lnfWho'))}</label><input id="lnf-who" type="text" autocomplete="off" maxlength="80" value="${esc(f.q)}" placeholder="${esc(t('lnfWhoPh'))}" data-on-input="${_on('_lnfWhoQ',_P('value'))}"><div id="lnf-sug">${_lnfSugHtml(f)}</div>`;
}
// Belongs to: a booking of the item's night by its number or name (the roster's own search rule), else an account (every
// account picker's rule, _dkXAcctHit).
function _lnfSugHtml(f){
  const q=String(f.q||'').trim(),V=S._lnfV;if(!q||!V)return'';
  const bk=(_qBySession().get(f.sid||V.sid)||[]).filter(e=>e.status!=='cancelled'&&e.status!=='removed'&&_searchHit(e,q)).slice(0,6); // the item's night: the database takes no booking of another
  const ac=q.length<2?[]:_sxTop((S.customers||[]).filter(c=>c&&!c.merged_into&&!bk.some(e=>e.customerId===c.id)&&_dkXAcctHit(c,q)),q,5);
  if(!bk.length&&!ac.length)return'';
  return`<div class="sl-sug">${bk.map(e=>`<button type="button" class="sl-sug-b lnf-sug-b" data-on-click="${_on('_lnfWho','b',e.id)}"><div class="sl-sug-nm">${esc(_bkNo(e)+' '+(e.name||''))}</div></button>`).join('')}${ac.map(c=>`<button type="button" class="sl-sug-b lnf-sug-c" data-on-click="${_on('_lnfWho','c',c.id)}"><div class="sl-sug-nm">${esc(c.name||'')}</div><div class="sl-f11m">${esc([c.phone,c.email].filter(Boolean).join(' · '))}</div></button>`).join('')}</div>`;
}
function _lnfWhoQ(v){const f=S._lnfV&&S._lnfV.f;if(!f)return;f.q=String(v||'');const b=document.getElementById('lnf-sug');if(b)b.innerHTML=_lnfSugHtml(f);}
function _lnfWho(k,id){
  const f=S._lnfV&&S._lnfV.f;if(!f)return;
  const e=k==='b'&&_qGet(id);f.bid=e?String(id):'';f.cid=e?(e.customerId||''):k==='c'?String(id||''):'';if(!k)f.q='';
  _lnfDraw();setTimeout(()=>{const i=document.getElementById(k?'lnf-until':'lnf-who');if(i)i.focus();},60);
}
function _lnfIn(k,v){const f=S._lnfV&&S._lnfV.f;if(f)f[k]=String(v??'');}
function _lnfStSet(k){const f=S._lnfV&&S._lnfV.f;if(!f)return;f.state=k;_lnfDraw();}
function _lnfFormHtml(f){
  if(!f.loaded)return skeletonList();
  const img=f.newPhoto||f.photo,st=k=>`<button type="button" class="toggle-btn${f.state===k?' active':''}" aria-pressed="${f.state===k}" data-on-click="${_on('_lnfStSet',k)}">${esc(_lnfStTxt(k))}</button>`;
  return`<div class="inc-form lnf-form">
    <label class="snt-lbl" for="lnf-what">${esc(t('lnfWhat'))}</label><input id="lnf-what" type="text" maxlength="200" autocomplete="off" value="${esc(f.what)}" data-on-input="${_on('_lnfIn','what',_P('value'))}">
    <label class="snt-lbl" for="lnf-place">${esc(t('lnfPlace'))}</label><input id="lnf-place" type="text" maxlength="120" autocomplete="off" value="${esc(f.place)}" data-on-input="${_on('_lnfIn','place',_P('value'))}">
    <label class="snt-lbl" for="lnf-note">${esc(t('lnfNote'))}</label><textarea id="lnf-note" rows="2" maxlength="500" data-on-input="${_on('_lnfIn','note',_P('value'))}">${esc(f.note)}</textarea>
    <div class="snt-lbl">${esc(t('lnfPhoto'))}</div><div><span id="lnf-ph">${img?`<img class="lk-it-img" src="${esc(img)}" alt="${esc(t('lnfPhoto'))}">`:''}</span><label class="btn-sm btn-secondary lk-it-pick">${esc(t(img?'lnfPhotoNew':'lnfPhotoAdd'))}<input id="lnf-file" type="file" accept="image/*" capture="environment" class="sr-only" data-on-change="${_on('_lnfPhoto',_EL)}"></label></div>
    ${_lnfWhoHtml(f)}
    <label class="snt-lbl" for="lnf-until">${esc(t('lnfUntil'))}</label><input id="lnf-until" type="date" value="${esc(f.until)}" data-on-change="${_on('_lnfIn','until',_P('value'))}">
    ${f.id?`<div class="snt-lbl" id="lnf-st-l">${esc(t('colStatus'))}</div><div class="ci-opts lnf-sts" role="group" aria-labelledby="lnf-st-l">${st('kept')}${st('collected')}${st('disposed')}</div>`:''}
    <div id="lnf-err" class="inc-err" role="alert">${esc(f.err||'')}</div></div>`;
}
async function _lnfPhoto(el){
  const f=S._lnfV&&S._lnfV.f,file=el&&el.files&&el.files[0];if(!f||!file)return;
  const u=await _photoSmall(file);
  if(!u){toast(t('errSomethingWrong'),'error');return;}
  if(S._lnfV&&S._lnfV.f===f){f.newPhoto=u;_lnfDraw();}
}
async function _lnfSave(){
  const V=S._lnfV,f=V&&V.f;if(!f||V.busy||!f.loaded)return;
  if(!_editOk('queue')){_roRefusal();return;}
  const what=f.what.trim();
  if(!what){f.err=t('lnfNeedWhat');_lnfDraw();const i=document.getElementById('lnf-what');if(i)i.focus();return;}
  const until=/^\d{4}-\d{2}-\d{2}$/.test(f.until)?f.until:null;
  const row={what:what.slice(0,200),place:f.place.trim().slice(0,120),note:f.note.trim().slice(0,500),keep_until:until,booking_id:f.bid||null,customer_id:f.bid?null:(f.cid||null)};
  if(f.newPhoto)row.photo=f.newPhoto;
  if(f.id)row.state=f.state;else row.session_id=V.sid;
  // Change with nobody picked: the name the database copied from the old owner goes too (bug hunt 2026-11-18, app37-4); an
  // item whose booking has since gone keeps the name it copied, its only record of whose it is
  if(f.id&&!f.bid&&!f.cid){const r0=_lnf().all.get(f.id);if(r0&&(r0.booking_id||r0.customer_id))row.name=null;}
  f.err='';V.busy=true;_lnfDraw();
  let r;try{r=await(f.id?sb.from('found_items').update(row).eq('id',f.id).select(LNF_COLS):sb.from('found_items').insert(row).select(LNF_COLS));}catch(e){r={error:e};}
  V.busy=false;
  if(r&&r.error&&_s10Miss(r.error)){_lnf().miss=true;_lnfClose();toast(t('dbPending'),'error');return;}
  if(_writeErr(r,'found item')){if(S._lnfV===V)_lnfDraw();return;}
  const got=r&&Array.isArray(r.data)&&r.data[0];
  if(f.id&&!got){_writeErr({error:{code:'42501',message:'refused'}},'found item');if(S._lnfV===V)_lnfDraw();return;} // an update RLS turned away answers no row
  const x={...row,...(got||{}),id:(got&&got.id)||f.id||`tmp${Date.now()}`};delete x.photo;
  _lnfRt({op:f.id?'UPDATE':'INSERT',row:x});
  logAction(_lgw(()=>`${t('lnfTitle')}: ${what}${f.id?' · '+_lnfStTxt(f.state):''}${_lnfOwner(x)?' · '+_lnfOwner(x):''}`),{k:'found',e:'found_item',id:x.id});
  if(S._lnfV!==V)return;
  if(V.solo){_lnfClose();return;}
  V.view='list';V.f=null;_lnfDraw();
  if(!got||!got.id)_lnfLoad(V.sid); // an answer without the row: read the night again
}
// Mark collected / disposed of: painted at once, written guarded on the state it left, put back and said when refused.
async function _lnfSt(id,k){
  const o=_lnf(),r=o.all.get(String(id));if(!r||r.state!=='kept'||!LNF_ST[k])return;
  if(!_editOk('queue')){_roRefusal();return;}
  r.state=k;_lnfDraw();
  let res;try{res=await sb.from('found_items').update({state:k}).eq('id',r.id).eq('state','kept').select('id,state,updated_at,updated_by');}catch(e){res={error:e};}
  if(_writeErr(res,'found item')){r.state='kept';_lnfDraw();return;}
  if(!(res&&res.data||[]).length){r.state='kept';_lnfDraw();toast(t('lnfGone'),'warning');if(S._lnfV)_lnfLoad(S._lnfV.sid);return;}
  Object.assign(r,res.data[0],{state:k});_lnfDraw();
  logAction(_lgw(()=>`${t('lnfTitle')}: ${r.what} · ${_lnfStTxt(k)}${_lnfOwner(r)?' · '+_lnfOwner(r):''}`),{k:'found',e:'found_item',id:r.id});
}
// ── Night checklists (staff round s10, second batch, owner decision D10, migration 20261111180400) ──
// Two lists a night: the opening list ("Open the night": Bookings' More / Desk tools, and the Dashboard's prompt while today's
// open night has not finished it) and the close-night list, shown when staff press Close out, before the close-out runs
// (closeOutSession opens it; its Close out / Close out anyway come back through _ckGo, once). The close list starts with what
// the app checks by itself (_ckAuto: no one on a bike, everyone who owes paid or knowingly left owing, every locker key back,
// no unsent changes on this phone, the drawer counted), then the items staff tick. Admins edit the staff-ticked items of both
// lists and the switch "The checklist must be complete before Close out" (off unless set) in Settings > Business
// (staff_options 'night_checklists', admin-only in _staff_opt_ok). A tick is a session_checks row (session, list, item key;
// 'owe:<booking>' for a rider left owing) the database stamps; another desk's tick arrives on staff-ref (event
// session_checks, _ckRt by a built name in setupRefRealtime). Reads are narrow: the night when its list opens, today's
// nights for the Dashboard, once a page. No poll. Before the table is in, a tick stays on this device and the pop-up says so.
// The built-in items about bikes and helmets stay off a night without bikes (no cycling words there), renamed or not.
const CK_KEY='night_checklists';
const CK_DEF={open:[['prep','ckPrep'],['helmets_out','ckHelmetsOut'],['float','ckFloat'],['scanner','ckScanner'],['lockers','ckLockers'],['crew','crwCk']], // crew: Tonight's crew set (2026-11-18)
  close:[['helmets','ckHelmetsBack'],['stored','ckStored'],['incident','ckIncident'],['note','ckNote']]};
const CK_BIKE=['prep','helmets_out','helmets','stored'];
function _ckOpt(){const o=(S.staffOptions||{})[CK_KEY];return o&&typeof o==='object'&&!Array.isArray(o)?o:{};}
function _ckMust(){return _ckOpt().must===true;}
// A list's staff-ticked items: the saved ones when well formed, else the built-in ones. A built-in item keeps its language
// key (lk) until an admin renames it, so each desk reads it in its own language.
function _ckItems(L){
  const v=_ckOpt()[L],d=CK_DEF[L];
  return Array.isArray(v)&&v.every(x=>x&&/^[a-z0-9_]{1,40}$/.test(x.k||'')&&((typeof x.l==='string'&&x.l)||d.some(y=>y[1]===x.lk)))?v.slice(0,15):d.map(([k,lk])=>({k,lk}));
}
function _ckLbl(x){return x.l||t(x.lk);}

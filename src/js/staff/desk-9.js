// ── Check-in and return, the round of 2026-12-30 (the desk part: every name here is called through _s10W) ──
// Money still owed from an earlier night (option 28): one line for each unpaid ride of the account before this night, with
// Paid now beside it (the booking's own pay menu). The check-in goes on whatever is owed. The account window has the same lines.
function _ackDay(e){return String((e&&(e.sessionDate||e.sessionId))||'').slice(0,10);}
function _ackOwedRows(cid,before){
  return cid?(_ahByCust().get(String(cid))||[]).filter(x=>(x.status==='done'||x.status==='active')&&_brOwes(x)&&!_ownFree(x)&&!_payOnl(x)&&_ackDay(x)<before).sort((a,b)=>_ackDay(b).localeCompare(_ackDay(a))||(a.queueNum||0)-(b.queueNum||0)):[];
}
function _ackOwedHtml(rows,name){
  if(!rows.length)return'';
  const ed=_editOk('queue'),nm=s=>String(s||'').trim().toLowerCase();
  return`<div class="ack-owed" role="note">${rows.map(x=>`<div class="ack-owe"><span>${_artIcon('warn',13)} <b>${esc(t('ackOwes')).replace('{0}',()=>_money(_brAmt(x))).replace('{1}',()=>`<bdi>${esc(_coXDay(_ackDay(x)))}</bdi>`)}</b>${nm(x.name)!==nm(name)?` · <bdi>${esc(x.name||'')}</bdi>`:''}</span>${ed?`<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('ackPaidNow')+' · '+_coXDay(_ackDay(x))+' · '+(x.name||''))}" data-on-click="${_on('showPayMenu',x.id,_EV)}">${esc(t('ackPaidNow'))}</button>`:''}</div>`).join('')}</div>`;
}
function _ackOwed(e){return e?_ackOwedHtml(_ackOwedRows(e.customerId,_ackDay(e)),e.name):'';}
function _ackOwedAh(a){return a&&a.custId?_ackOwedHtml(_ackOwedRows(a.custId,todayStr()),a.name):'';}
// The height put right inside the check-in (option 4): a tap on it opens a small field, the size beside it follows each digit,
// and it is written once the check-in (or its save) has landed: on the booking and, for the account's own rider, on the account.
// Held in S._ciH like the collection area's pick, so a Close keeps it with the rider's draft.
function _ackHNum(H){H=H||S._ciH;const s=String((H&&H.txt)||'').trim(),n=/^\d{2,3}$/.test(s)?Number(s):NaN;return n>=80&&n<=230?n:NaN;}
function _ackHSize(e){const n=_ackHNum();return Number.isNaN(n)?'':_entryFitText({...e,height:n});}
function _ackHChip(e){
  const H=S._ciH&&S._ciH.id===e.id?S._ciH:null;
  if(H&&H.open)return`<span class="ack-hed"><label for="ack-h">${esc(t('heightLabel'))}</label><input id="ack-h" type="text" inputmode="numeric" maxlength="3" autocomplete="off" value="${esc(H.txt)}" aria-describedby="ack-hz" data-on-input="${_on('_ackHType',_P('value'))}" data-on-keydown="${_on('_ackHKey',_EV)}"><span class="ack-hu">${esc(t('cmUnit'))}</span><b id="ack-hz" aria-live="polite">${esc(_ackHSize(e))}</b><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_ackHOk')}">${esc(t('doneBtn'))}</button></span>`;
  const h=H&&!Number.isNaN(_ackHNum())?_ackHNum():Number(e.height)||0,z=h?_entryFitText(_ciEff(e)):'';
  return`<button type="button" id="ack-hb" class="ci-height bkm-height ack-hb${h?'':' ack-hb0'}" aria-label="${esc(t('ackHEdit')+(h?' · '+h+' '+t('cmUnit'):''))}" data-on-click="${_on('_ackHOpen')}"><bdi>${h?`${h} ${esc(t('cmUnit'))}${z?' · '+esc(z):''}`:esc(t('heightLabel'))}</bdi>${_artIcon('pencil',13)}</button>`;
}
function _ackHOpen(){
  const e=_qGet(S._ciId);if(!e)return;
  const H=S._ciH&&S._ciH.id===e.id?S._ciH:null;
  S._ciH={id:e.id,txt:H?H.txt:Number(e.height)>0?String(e.height):'',open:true};S._ciErr=null;renderCheckinModal();
  const i=document.getElementById('ack-h');if(i){i.focus();try{i.select();}catch(_){}}
}
function _ackHType(v){
  const H=S._ciH;if(!H)return;
  H.txt=_asciiDigits(v).replace(/\D/g,'').slice(0,3);
  const i=document.getElementById('ack-h');if(i&&i.value!==H.txt)i.value=H.txt;
  const z=document.getElementById('ack-hz'),e=_qGet(H.id);if(z&&e)z.textContent=_ackHSize(e);
}
function _ackHKey(ev){if(ev.key==='Enter'){ev.preventDefault();_ackHOk();}}
function _ackHFocus(){const b=document.getElementById('ack-hb');if(b)b.focus();}
// '' when the height can be saved, else why not.
function _ackHWhy(e){const H=S._ciH;return H&&e&&H.id===e.id&&H.txt.trim()!==''&&Number.isNaN(_ackHNum())?t('sr3kHeightErr'):'';}
function _ackHOk(){
  const H=S._ciH,e=H&&_qGet(H.id);if(!e)return;
  const w=_ackHWhy(e);
  if(w){S._ciErr=w;renderCheckinModal();const i=document.getElementById('ack-h');if(i)i.focus();return;}
  S._ciErr=null;
  if(!H.txt.trim()||Number(H.txt)===Number(e.height))S._ciH=null;else H.open=false;
  renderCheckinModal();_ackHFocus();
}
// Written after the check-in or the save landed, through the desk outbox (kind 'height'), as _ciAreaCommit.
async function _ackHCommit(e){
  const d=e&&S._ciDrafts&&S._ciDrafts[e.id],H=e&&S._ciH&&S._ciH.id===e.id?S._ciH:d&&d.h?{txt:d.h}:null; // another rider opened meanwhile: from this one's draft
  if(!H)return;
  const h=_ackHNum(H);if(H===S._ciH)S._ciH=null;
  if(Number.isNaN(h)||h===Number(e.height))return;
  const prev={height:e.height??null,size:e.size??null},size=heightToSize(h,resolvedType(e)),a={p_booking:e.id,p_height:h,p_size:size};
  Object.assign(e,{height:h,size});
  const c=e.customerId?_custById(e.customerId):null,own=!!c&&_lfbN(c.name)===_lfbN(e.name);
  const q=await _dqTry(e.id,()=>_ackHWrite(a),{kind:'height',lk:'ackHEdit',args:a,label:_dqLabel(e),sid:e.sessionId,local:{height:h,size},prev});
  if(q.queued)return;
  const r=q.r||{};
  if(r.error||!r.data||r.data.ok!==true){Object.assign(e,prev);toast(`${_dqLabel(e)} · ${t('heightLabel')}: ${r.error?_errMessage(r.error):t('errSomethingWrong')}`,'error');return;}
  if(own)c.height=h;
  logAction(`${t('ackHEdit')}: #${e.queueNum??''} ${e.name||''} · ${prev.height||'—'} → ${h}`,{k:'height',e:'booking',id:e.id});
}

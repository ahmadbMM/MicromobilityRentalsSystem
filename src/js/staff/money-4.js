// ═══ Money owed, handed back and matched (2026-12-30, migration 20261231170400) ═══════════════════════════════════════
// The refunds left to hand back after a called-off session, the reference of a transfer, a receipt used twice, companies'
// bills, the accountant's file of a month and a promo code's riders. S._dmo holds what the tables answered: rf (refunds to
// hand back), bl (companies' bills), no_* a table or function this database does not have; S._payRefs the references by
// 'booking:<id>' / 'merch:<id>', which the pay pill reads (_payRef, core). Names _dmo*, words am*, classes .dmo-*.
const DMO_DAY=864e5;
async function _dmoLoad(force){
  const D=S._dmo||(S._dmo={});if(!sb||!S._staffAuthed)return;
  if(D.busy)return D.busy;
  D.at=Date.now();
  let moved=false,refs=false;
  const read=async(k,mk,put)=>{
    if(D['no_'+k])return;
    let r;try{r=await mk();}catch(e){r={error:e};}
    if(!r||r.error){if(r&&_absent(r.error))D['no_'+k]=true;return;}
    const L=Array.isArray(r.data)?r.data:[],sig=put?'':JSON.stringify(L);if(!put&&D['s_'+k]===sig)return;
    D['s_'+k]=sig;if(put)put(L);else{D[k]=L;moved=true;}
  };
  const jobs=[];
  // every refund still to hand back, and those of the last months with who gave them
  if(_deskTabOk('queue'))jobs.push(read('rf',()=>_pagedCap(()=>sb.from('session_refunds').select('id,session_id,booking_id,amount,card,method,created_at,given_at,given_by_name').or('given_at.is.null,created_at.gte.'+new Date(Date.now()-120*DMO_DAY).toISOString()),'id',true,5)));
  // the references: the whole list once, then only those written since
  if(!S._piiMin&&(_deskTabOk('queue')||_deskTabOk('cashier')||_deskTabOk('merch')))jobs.push(read('refs',()=>_pagedCap(()=>{const q=sb.from('pay_refs').select('id,ref,at');return D.refAt?q.gte('at',D.refAt):q;},'id',false,20),L=>{
    const m=S._payRefs||(S._payRefs=new Map());
    L.forEach(x=>{if(!x||!x.id)return;const o=m.get(x.id);if(!o||o.ref!==x.ref){m.set(x.id,x);refs=true;}if(!D.refAt||x.at>D.refAt)D.refAt=x.at;});}));
  if(isAdmin()&&(force||!D.blAt||Date.now()-D.blAt>18e5)){D.blAt=Date.now();jobs.push(read('bl',()=>sb.rpc('staff_company_bills')));}
  D.busy=Promise.all(jobs);
  try{await D.busy;}finally{D.busy=null;}
  if(refs&&S.view==='staff'){if(S.staffTab==='queue')renderStaffQueue();else if(S.staffTab==='history')renderHistory();}
  if(moved)_dmoPaint();
}
function _dmoPaint(){
  if(S.view!=='staff')return;
  if(S.staffTab==='dashboard')renderDashboard();else if(S.staffTab==='sessions')renderSessions();
  else if(S.staffTab==='reports'){const f=globalThis['_rp2'+'Paint'];if(typeof f==='function')f();}
  document.querySelectorAll('[data-dmo-rf]').forEach(h=>{h.innerHTML=_dmoRfHtml(h.getAttribute('data-dmo-rf'));_cssvApply(h);});
}

// ── The refunds left after a called-off session ──
// Kept until each rider is ticked Given back, by whom and when; the database gives the tick to one person only.
function _dmoRfRows(sid){return((S._dmo&&S._dmo.rf)||[]).filter(x=>sid?x.session_id===sid:!x.given_at).sort((a,b)=>String(b.session_id).localeCompare(String(a.session_id))||a.id-b.id);}
async function _dmoRfOpen(sid){
  sid=sid||'';
  _mnyOpen(_mnyFrame('dmo-rf-t',`${esc(t('dnaRefund'))}${sid?' · '+esc(_dmoSess(sid)):''}`,`<div data-dmo-rf="${esc(sid)}">${_dmoRfHtml(sid)}</div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_mnyClose')}">${esc(t('closeBtn'))}</button>`),'.mny-x');
  await _dmoLoad(true); // what another desk ticked meanwhile
}
function _dmoSess(sid){const s=_sessDisp(sid);return s?_sessLabel(s):shortDate(String(sid).slice(0,10));}
function _dmoRfHtml(sid){
  const L=_dmoRfRows(sid);if(!L.length)return _emptyState(t('amRfNone'));
  const all=sid?L:((S._dmo&&S._dmo.rf)||[]).filter(x=>L.some(y=>y.session_id===x.session_id)),n=all.filter(x=>x.given_at).length;
  const left=Math.round(L.filter(x=>!x.given_at).reduce((a,x)=>a+Number(x.amount),0)*100)/100,can=_can('refund')&&_editOk('queue');
  const how=globalThis['_cn'+'How'];let last='';
  return`<div class="dmo-sum"><b>${_money(left)}</b><span>${esc(t('amRfN').replace('{0}',n).replace('{1}',all.length))}</span></div><ul class="dmo-list">${L.map(x=>{
    const e=_qGet(x.booking_id),head=!sid&&x.session_id!==last?`<li class="dmo-h">${esc(_dmoSess(last=x.session_id))}</li>`:'';
    const busy=S._dmo.on===x.id;
    return`${head}<li class="dmo-row" data-dmo-id="${x.id}"><span class="dmo-who"><b>${e?`<bdi dir="ltr">#${esc(String(e.queueNum??''))}</bdi> <bdi>${esc(e.name||'')}</bdi>`:`<bdi>${esc(x.booking_id)}</bdi>`}</b>${e&&e.phone?`<span class="dmo-ph"><bdi>${_pii('phone',fmtPhone(e.phone),e.customerId,e.id)}</bdi></span>`:''}</span>
      <span class="dmo-amt"><b>${_money(x.amount)}</b> <span>${esc(typeof how==='function'?how(x.method,x.card,x.amount):x.method==='card'?t('cashCard'):x.method==='cash'?t('cashCash'):x.method==='bank'?t('cwTransfer'):'')}</span></span>
      ${x.given_at?`<span class="dmo-done">${_artIcon('check',13)} ${esc(t('amRfDone'))} · <bdi>${esc(x.given_by_name||'')}</bdi> · <bdi>${esc(fmtStamp(x.given_at))}</bdi></span>${can?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_dmoRfTick',x.id,false)}"${busy?' disabled':''}>${esc(t('undoBtn'))}</button>`:''}`
        :can?`<button type="button" class="btn-sm btn-green" data-on-click="${_on('_dmoRfTick',x.id,true)}"${busy?' disabled':''}>${esc(t('amRfDone'))}</button>`:''}</li>`;}).join('')}</ul>`;
}
async function _dmoRfTick(id,on){
  const D=S._dmo,x=D&&(D.rf||[]).find(y=>y.id===id);if(!x||D.on)return;
  D.on=id;_dmoPaint();
  let r;try{r=await sb.rpc('staff_refund_given',{p_id:id,p_on:!!on,p_by:_opName()||null});}catch(e){r={error:e};}
  D.on=null;
  if(_writeErr(r,'refund given')){_dmoPaint();return;}
  const d=r.data||{};
  // somebody else gave it back first: who and when, and nothing is written over
  if(d.ok===false&&d.error==='given')toast(t('amRfElse').replace('{0}',()=>d.given_by_name||'').replace('{1}',()=>fmtStamp(d.given_at)),'warning');
  else if(d.ok!==true){toast(t('errSomethingWrong'),'error');_dmoPaint();return;}
  else{const e=_qGet(x.booking_id);logAction(`${on?t('amRfDone'):t('undoBtn')+': '+t('amRfDone')} · ${e?`#${e.queueNum??''} ${e.name||''}`:x.booking_id} · ${_money(x.amount,_NOISO)}`,{e:'booking',id:x.booking_id});}
  D.rf=D.rf.map(y=>y.id===id?{...y,given_at:d.given_at||null,given_by_name:d.given_by_name||null}:y);D.s_rf='';
  _dmoPaint();
}
// The list a cancelled session ends on (_cnResult): the same riders, to tick there and then.
async function _dmoRfInto(sid){
  await _dmoLoad(true);
  const h=document.querySelector('#mny-modal .cn-res-hand');if(!h||h.dataset.sid!==sid||!_dmoRfRows(sid).length)return;
  const d=document.createElement('div');d.setAttribute('data-dmo-rf',sid);d.innerHTML=_dmoRfHtml(sid);h.replaceWith(d);
}

// ── The reference of a transfer: the last digits, or the sender's name ──
// One optional box after Transfer is chosen on the pay pill or for several riders; the check-in and return sheets carry the box
// under the choice itself (_payHowChips). One transfer for a party is written on each of its bookings at once.
function _dmoRefAsk(kind,ids){
  ids=[].concat(ids||[]).map(String);if(!ids.length||!_payRefOn(kind))return;
  const cur=ids.length===1?_payRefOf(kind,ids[0]):'';
  S._dmoAsk={kind,ids};
  _mnyOpen(_mnyFrame('dmo-ref-t',esc(t('amRefT')),`<label class="mny-lbl" for="dmo-ref">${esc(t('amRefL'))}</label>
    <input id="dmo-ref" class="mny-in" type="text" maxlength="60" autocomplete="off" value="${esc(cur)}" data-on-keydown="${_on('_on_dmoRef',_EV)}">`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_mnyClose')}">${esc(t(cur?'closeBtn':'annSkip'))}</button><button type="button" class="btn-primary" data-on-click="${_on('_dmoRefSave')}">${esc(t('saveBtn'))}</button>`),'#dmo-ref');
}
function _on_dmoRef(event){if(event.key==='Enter'&&!event.isComposing){event.preventDefault();_dmoRefSave();}}
async function _dmoRefSave(){
  const A=S._dmoAsk,el=document.getElementById('dmo-ref');if(!A||!el)return;
  const v=el.value.trim(),cur=A.ids.length===1?_payRefOf(A.kind,A.ids[0]):'';
  if(v===cur){_mnyClose();return;}
  const b=document.querySelector('#mny-modal .mny-foot .btn-primary');if(b)b.disabled=true;
  const ok=await _dmoRefPut(A.kind,A.ids,v);
  if(ok){if(S._dmoAsk===A&&document.getElementById('dmo-ref'))_mnyClose();}else if(b)b.disabled=false; // refused: the box stays with what was typed
}
async function _dmoRefPut(kind,ids,ref){
  let r;try{r=await sb.rpc('staff_pay_ref',{p_kind:kind,p_ids:ids,p_ref:ref,p_by:_opName()||null});}catch(e){r={error:e};}
  if(r&&r.error&&_rpcAbsent(r.error)){(S._dmo||(S._dmo={})).no_refs=true;toast(t('dbPending'),'error');return false;}
  if(_writeErr(r,'transfer reference'))return false;
  if(!r.data||r.data.ok!==true){toast(t('errSomethingWrong'),'error');return false;}
  const m=S._payRefs||(S._payRefs=new Map());ids.forEach(id=>m.set(kind+':'+id,{id:kind+':'+id,ref:r.data.ref||''}));
  if(S.staffTab==='queue')renderStaffQueue();else if(S.staffTab==='history')renderHistory();
  const tw=document.querySelector('[data-dmo-tw]');if(tw)_dmoTwins(tw.getAttribute('data-dmo-tw'),tw.getAttribute('data-id')); // the receipt open under the box: matched again
  return true;
}

// ── A receipt used twice ──
// Under an open receipt: its reference, and every other booking or merch order with the same picture (the same file, as the
// site keeps it) or the same reference, with the two pictures side by side.
async function _dmoTwins(kind,id){
  const h=document.querySelector(`[data-dmo-tw="${kind}"][data-id="${CSS.escape(String(id))}"]`);if(!h||S._piiMin)return;
  const ref=_payRefOf(kind,id),on=_payRefOn(kind);
  const head=on||ref?`<div class="dmo-tw-ref"><span>${esc(t('amRefT'))}${ref?`: <b><bdi>${esc(ref)}</bdi></b>`:''}</span>${on?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_dmoRefAsk',kind,String(id))}">${esc(t(ref?'editBtn':'accAddShort'))}</button>`:''}</div>`:'';
  h.innerHTML=head;
  if(S._dmo&&S._dmo.no_twins)return;
  let r;try{r=await sb.rpc('staff_receipt_twins',{p_kind:kind,p_id:String(id)});}catch(e){r={error:e};}
  if(!h.isConnected)return;
  if(!r||r.error){if(r&&_rpcAbsent(r.error))(S._dmo||(S._dmo={})).no_twins=true;return;}
  const L=(r.data&&Array.isArray(r.data.rows)?r.data.rows:[]);if(!L.length)return;
  h.innerHTML=`${head}<div class="dmo-tw" role="alert"><b class="dmo-tw-h">${_artIcon('warn',15)} ${esc(t('amTwT'))}</b><div class="dmo-tw-l">${L.map((x,i)=>`<button type="button" class="dmo-tw-b" aria-pressed="false" data-i="${i}" data-on-click="${_on('_dmoTwinShow',x.kind,String(x.id),!!x.has_pic,i)}"><b>${_dmoTwinName(x)}</b><span>${esc([x.pic&&t('amTwPic'),x.ref&&t('amTwRef'),x.kind==='merch'?t('mrcTitle'):_dmoSess(x.session_id),t(x.paid?'paidLabel':'pendingLabel')].filter(Boolean).join(' · '))}</span></button>`).join('')}</div>
    <div class="dmo-pair" hidden></div></div>`;
  const f=L.findIndex(x=>x.has_pic);if(f>=0)_dmoTwinShow(L[f].kind,String(L[f].id),true,f);
}
function _dmoTwinName(x){return`<bdi dir="ltr">${x.kind==='merch'?'':'#'}${esc(x.no||'')}</bdi> <bdi>${esc(x.name||'')}</bdi>`;}
async function _dmoTwinShow(kind,id,pic,i){
  const h=document.querySelector('[data-dmo-tw]');if(!h)return;
  h.querySelectorAll('.dmo-tw-b').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.i)===i)));
  const p=h.querySelector('.dmo-pair'),mine=h.parentElement.querySelector('.vt-rc-img'),tok=S._dmoTw=(S._dmoTw||0)+1;if(!p)return;
  if(!pic){p.hidden=true;if(mine)mine.hidden=false;return;}
  let u='';try{
    const r=kind==='merch'?await sb.rpc('staff_merch_proof',{p_id:Number(id)}):await sb.from('vl_receipts').select('img').eq('entry_id',id).maybeSingle();
    if(r&&!r.error&&r.data)u=String(r.data.proof||r.data.img||'');}catch(_){}
  if(tok!==S._dmoTw||!p.isConnected)return;
  if(!/^data:image\/(jpeg|png|webp);base64,/.test(u)){p.hidden=true;if(mine)mine.hidden=false;return;}
  const fig=(src,cap)=>`<figure><figcaption>${cap}</figcaption><img src="${esc(src)}" alt=""></figure>`,nm=h.querySelector(`.dmo-tw-b[data-i="${i}"] b`);
  p.innerHTML=(mine?fig(mine.getAttribute('src'),esc(t('amTwThis'))):'')+fig(u,nm?nm.innerHTML:'');
  p.hidden=false;if(mine)mine.hidden=true; // shown in the pair
}

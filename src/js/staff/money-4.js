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
    const L=Array.isArray(r.data)?r.data:[],sig=JSON.stringify(L);if(!put&&D['s_'+k]===sig)return;
    D['s_'+k]=sig;if(put)put(L);else D[k]=L;moved=true;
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

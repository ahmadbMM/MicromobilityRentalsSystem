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
  else{const e=_qGet(x.booking_id);logAction(_lgw(()=>`${on?t('amRfDone'):t('undoBtn')+': '+t('amRfDone')} · ${e?`#${e.queueNum??''} ${e.name||''}`:x.booking_id} · ${_money(x.amount,_NOISO)}`),{e:'booking',id:x.booking_id});}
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

// ── The accountant's file of a month ──
// One workbook: a line per session with how its bookings were paid, then the shop's sales, the refunds, the deposits kept, the
// tills' differences, the transfers with their references, the part-timers' pay and the companies' bills. Every figure is one the
// site already shows: _mnySum and _revenueOf (Analytics, the close-out), _salesTotals, _salesCC and _mnyPurch (Sales),
// _exLoad (History > Exceptions), till_sessions (History > Till), _ptSum (Team > payroll) and staff_company_bills (Reports).
// VAT is the part of each amount at Settings' rate, prices holding it already, as Analytics' "excl. VAT" reads them.
async function _dmoFar(part,n,...a){try{await _loadStaffPart(part);}catch(_){}const f=globalThis[n];return typeof f==='function'?f(...a):undefined;}
function _dmoMonths(){
  const out=[],cut=_ksaYmd(Date.now()-QUEUE_WINDOW_DAYS*DMO_DAY);let[y,m]=todayStr().split('-').map(Number);
  for(let i=0;i<12;i++){const ym=`${y}-${String(m).padStart(2,'0')}`;if(ym+'-01'<cut)break;out.push(ym);m--;if(!m){m=12;y--;}}
  return out;
}
function _dmoMonthName(ym){return _fmtD(new Date(ym+'-01T12:00:00Z'),{month:'long',year:'numeric',timeZone:'UTC'});}
function _dmoAcOpen(){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const L=_dmoMonths(),cur=S._dmoAcM&&L.includes(S._dmoAcM)?S._dmoAcM:L[1]||L[0]; // the month just closed
  S._dmoAcM=cur;
  _mnyOpen(_mnyFrame('dmo-ac-t',esc(t('amAcT')),`<label class="mny-lbl" for="dmo-ac-m">${esc(t('anMoMonth'))}</label>
    <select id="dmo-ac-m" class="mny-in" data-on-change="${_on('_dmoAcSet',_P('value'))}">${L.map(x=>`<option value="${x}"${x===cur?' selected':''}>${esc(_dmoMonthName(x))}</option>`).join('')}</select>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('_mnyClose')}">${esc(t('closeBtn'))}</button><button type="button" class="btn-primary" id="dmo-ac-go" data-on-click="${_on('_dmoAcGo')}">${_artIcon('download',14)} Excel</button>`),'#dmo-ac-m');
}
function _dmoAcSet(v){S._dmoAcM=v;}
async function _dmoAcGo(){
  const b=document.getElementById('dmo-ac-go');if(!b||b.disabled)return;
  if(!_ntLoaded().year){toast(t('loadingLabel'),'info');return;}
  b.disabled=true;b.setAttribute('aria-busy','true');
  try{
    const ym=S._dmoAcM,d=await _dmoAcData(ym),sh=_dmoAcSheets(d);
    await _dmoFar('vlap','_vrb'+'Xlsx',sh,`accountant-${ym}.xlsx`);
    logAction(_lgw(()=>_tnk('logCsvExport',d.sess.length,1).replace('{0}',()=>`${t('amAcT')} ${ym}`).replace('{1}',String(d.sess.length))));
    _piiExport(t('amAcT'),d.tr.length,['name'],'export');
    if(d.miss.length)toast(t('amAcMiss').replace('{0}',()=>d.miss.join(', ')),'warning');
  }catch(e){console.error('accountant file',e);toast(t('errSomethingWrong'),'error');}
  finally{const g=document.getElementById('dmo-ac-go');if(g){g.disabled=false;g.removeAttribute('aria-busy');}}
}
async function _dmoAcData(ym){
  const r2=v=>Math.round(v*100)/100,rate=_vatRate(),vat=v=>r2(v-v/(1+rate)),from=ym+'-01',to=_isoAddDays(_isoAddDays(from,31).slice(0,7)+'-01',-1),miss=[];
  await _dmoLoad(true);
  const day=s=>String(s.session_date||s.id).slice(0,10),by=_qBySession();
  const SS=allSessions().filter(s=>s.status!=='deleted'&&day(s)>=from&&day(s)<=to).sort((a,b)=>(day(a)+_sessStart(a)).localeCompare(day(b)+_sessStart(b)));
  const paid=s=>(by.get(s.id)||[]).filter(e=>e.paid&&e.status!=='cancelled'&&e.status!=='removed'&&!_paidToOrg(e)); // the rows _revenueOf counts
  const sess=SS.map(s=>{const L=paid(s),m=_mnySum(L),tot=_revenueOf(L);return{d:day(s),n:_evName(s),k:L.filter(e=>_bookingRevenue(e)>0).length,m,tot,vat:vat(tot)};}).filter(x=>x.tot>0);
  // the shop: what was sold on each session, then on each day with none
  const shopOf=(d,n,rows,lines)=>{const c=_salesCC(rows),p=_mnyPurch(lines),tot=r2(_salesTotals(lines).collected);return{d,n,card:r2(c.card+p.card),cash:r2(c.cash+p.cash),wallet:c.wallet,tot,vat:vat(tot)};};
  const shop=SS.map(s=>shopOf(day(s),_evName(s),_salesOfSess(s.id),_cashSessionLines(s.id)));
  for(let x=from;x<=to;x=_isoAddDays(x,1))shop.push(shopOf(x,t('tillShopCtx'),_shopSales(x),_shopLines(x)));
  const tr=SS.flatMap(s=>paid(s).filter(e=>_mnySplit(e).transfer>0).map(e=>({d:day(s),n:_evName(s),q:e.queueNum,who:e.name||'',amt:_mnySplit(e).transfer,ref:_payRef(e)})));
  // History > Exceptions' own reading of the month, on a range of its own; the one on that screen is put back at once
  const keep=S._exS,E=S._exS={from,to,op:'',items:null,busy:false,err:null,key:''},p=_exLoad();S._exS=keep;
  try{await p;}catch(_){E.err='x';}
  if(E.err||E.partial||!E.items)miss.push(t('cashRefunds'));
  const it=E.items||[],what=i=>[].concat(i.what||[]).join(', ');
  const rf=it.filter(i=>i.type==='refund').map(i=>({d:_ksaDay(i.at),n:what(i),who:i.cust,amt:i.amt,how:'',by:i.op||'',st:''}));
  ((S._dmo&&S._dmo.rf)||[]).filter(x=>{const k=_ksaDay(x.created_at);return k>=from&&k<=to;}).forEach(x=>{const e=_qGet(x.booking_id),h=globalThis['_cn'+'How'];
    rf.push({d:_ksaDay(x.created_at),n:_dmoSess(x.session_id),who:e?e.name||'':'',amt:Number(x.amount),how:typeof h==='function'?h(x.method,x.card,x.amount):x.method||'',by:x.given_by_name||'',st:t(x.given_at?'amRfDone':'pendingLabel')});});
  const inMonth=q=>q.gte('created_at',_ksaStartIso(from)).lt('created_at',_ksaEndIso(to)),get=async(mk,name)=>{let r;try{r=await _pagedCap(mk,'id',false,10);}catch(e){r={error:e};}if(r.error){if(!_absent(r.error))miss.push(name);return[];}return r.data||[];};
  (await get(()=>inMonth(sb.from('payment_refunds').select('id,amount,dest,booking_id,by_name,created_at,status')).in('status',['done','pending']),t('payOnline'))).forEach(x=>{const e=x.booking_id&&_qGet(x.booking_id);
    rf.push({d:_ksaDay(x.created_at),n:t('payOnline'),who:e?e.name||'':'',amt:Number(x.amount)||0,how:x.dest==='wallet'?t('cwTitle'):t('cashCard'),by:x.by_name||'',st:x.status==='done'?t('amRfDone'):t('pendingLabel')});});
  rf.sort((a,b)=>a.d.localeCompare(b.d));
  const dep=it.filter(i=>i.type==='dep_kept').map(i=>({d:_ksaDay(i.at),n:what(i),who:i.cust,amt:i.amt,why:i.reason||'',by:i.op||''})).sort((a,b)=>a.d.localeCompare(b.d));
  const till=(await get(()=>sb.from('till_sessions').select('*').gte('day',from).lte('day',to),t('amAcTill'))).filter(x=>x.closed_at&&x.counted_cash!=null).sort((a,b)=>String(a.day).localeCompare(String(b.day)))
    .map(x=>({d:x.day,n:_tillCtxName(x),exp:Number(x.expected_cash)||0,cnt:Number(x.counted_cash)||0,v:r2((Number(x.counted_cash)||0)-(Number(x.expected_cash)||0)),by:x.closed_by_name||_personName(x.closed_by)||''}));
  // Team's own total of each part-timer's entries in the month
  let pay=[];const P=_pt();
  if(!P.shifts||P.loadErr)try{await _ptLoad();}catch(_){}
  if(!P.shifts||P.loadErr||P.missing)miss.push(t('amAcPay'));
  else for(const q of P.people||[]){const s=await _dmoFar('team','_pt'+'Sum',P.shifts.filter(x=>x.part_timer_id===q.user_id&&String(x.work_date||'').slice(0,7)===ym));if(s&&s.n)pay.push({n:q.name,h:s.h,m:s.m,paid:s.paid,owe:s.owe});}
  pay.sort((a,b)=>String(a.n).localeCompare(String(b.n)));
  if(S._dmo.no_bl||!S._dmo.bl)miss.push(t('amBlT'));
  const bills=((S._dmo&&S._dmo.bl)||[]).filter(x=>String(x.month).slice(0,7)===ym);
  return{ym,rate,vat,sess,shop:shop.filter(x=>x.tot),rf,dep,till,tr,pay,bills,miss};
}
function _dmoAcSheets(d){
  const r2=v=>Math.round(v*100)/100,sum=(L,f)=>r2(L.reduce((a,x)=>a+(Number(f(x))||0),0)),V=t('amAcVat').replace('{0}',String(r2(d.rate*100)));
  const D=v=>v?String(v).slice(0,10):'',T=t('anTotal');
  // [name, [heading, width, value, summed?]...]: a bold total under the columns that add up
  const mk=(name,L,cols)=>{const rows=L.map(x=>cols.map(c=>{const v=c[2](x);return v==null?'':v;})),n=rows.length;
    if(n&&cols.some(c=>c[3]))rows.push(cols.map((c,i)=>c[3]?sum(L,c[2]):i===0?T:''));
    return{name,head:cols.map(c=>c[0]),widths:cols.map(c=>c[1]),rows,st:rows.map((_,i)=>i>=n?5:0),filter:false};};
  const dt=[t('colDate'),12,x=>x.d],nm=l=>[l,30,x=>x.n],amt=[t('ptColAmount')+' (SAR)',14,x=>x.amt,1],who=[t('colRider'),24,x=>x.who];
  return[
    mk(t('tabSessions'),d.sess,[dt,nm(t('colSession')),[t('anRiders'),10,x=>x.k,1],[t('cashCard'),12,x=>x.m.card,1],[t('cashCash'),12,x=>x.m.cash,1],[t('cwTransfer'),12,x=>x.m.transfer,1],[t('cwTitle'),12,x=>x.m.wallet,1],[t('payOnline'),12,x=>x.m.online,1],[t('mnyUnknown'),16,x=>x.m.unknown,1],[T,12,x=>x.tot,1],[V,18,x=>x.vat,1]]),
    mk(t('amAcShop'),d.shop,[dt,nm(t('colSession')),[t('cashCard'),12,x=>x.card,1],[t('cashCash'),12,x=>x.cash,1],[t('cwTitle'),12,x=>x.wallet,1],[T,12,x=>x.tot,1],[V,18,x=>x.vat,1]]),
    mk(t('cashRefunds'),d.rf,[dt,nm(t('rxItem')),who,amt,[t('payMethod'),18,x=>x.how],[t('logsColBy'),18,x=>x.by],[t('colStatus'),14,x=>x.st]]),
    mk(t('exDepKept'),d.dep,[dt,nm(t('rxItem')),who,amt,[t('payReason'),24,x=>x.why],[t('logsColBy'),18,x=>x.by]]),
    mk(t('amAcTill'),d.till,[dt,nm(t('tillCtx')),[t('drawerExpected'),14,x=>x.exp,1],[t('drawerCounted'),14,x=>x.cnt,1],[t('tillVariance'),14,x=>x.v,1],[t('tillClosedBy'),20,x=>x.by]]),
    mk(t('amAcTr'),d.tr,[dt,nm(t('colSession')),['#',8,x=>x.q],who,amt,[t('amRefT'),26,x=>x.ref]]),
    mk(t('amAcPay'),d.pay,[[t('ptWho'),26,x=>x.n],[t('ptTotHours'),12,x=>x.h,1],[t('ptColAmount')+' (SAR)',14,x=>x.m,1],[t('ptPaid'),12,x=>x.paid,1],[t('ptUnpaid'),12,x=>x.owe,1]]),
    mk(t('amBlT'),d.bills,[[t('ridersCompany'),30,x=>x.company],[t('anRidesLabel'),10,x=>Number(x.rides)||0,1],[T,12,x=>Number(x.total)||0,1],[V,18,x=>d.vat(Number(x.total)||0),1],[t('amBlSent'),12,x=>D(x.sent_at&&_ksaDay(x.sent_at))],[t('amBlPaid'),12,x=>D(x.paid_at&&_ksaDay(x.paid_at))]]),
  ];
}

// ── A promo code's riders ──
// Everybody who booked with it (a cancelled booking gave its use back, as the code's own count reads it): a first-timer when
// this device holds no ride of theirs before, what they paid on those bookings, and whether they came again without a code.
function _dmoPcData(code){
  const lc=String(code||'').toLowerCase(),who=e=>e.customerId?'c:'+e.customerId:e.phone?'p:'+_waDigits(e.phone):'e:'+e.id,at=e=>String(e.sessionDate||e.sessionId||'').slice(0,10);
  const P=new Map(),came=new Map();
  getQueue().forEach(e=>{
    const k=who(e);
    if(e.promoCode&&String(e.promoCode).toLowerCase()===lc&&e.status!=='cancelled'&&e.status!=='removed'){const p=P.get(k)||P.set(k,{k,L:[]}).get(k);p.L.push(e);}
    if(e.status==='done'||e.status==='active'){const L=came.get(k)||came.set(k,[]).get(k);L.push(e);}
  });
  return[...P.values()].map(p=>{
    p.L.sort((a,b)=>at(a).localeCompare(at(b)));const f=p.L[0],d=at(f),R=came.get(p.k)||[];
    return{e:f,n:p.L.length,at:d,first:!R.some(e=>at(e)<d),paid:_revenueOf(p.L),back:R.some(e=>at(e)>d&&!e.promoCode)};
  }).sort((a,b)=>b.at.localeCompare(a.at)||String(a.e.name).localeCompare(String(b.e.name)));
}
function _dmoPcOpen(code){
  const L=_dmoPcData(code),n=f=>L.filter(f).length,fig=(v,l)=>`<div><b>${v}</b><span>${esc(l)}</span></div>`;
  _mnyOpen(_mnyFrame('dmo-pc-t',t('amPcT').split('{0}').map(esc).join(`<bdi>${esc(code)}</bdi>`),L.length?`<div class="dmo-figs">${fig(n(x=>x.first),t('n6cFtBtn'))}${fig(n(x=>!x.first),t('amPcReg'))}${fig(_money(Math.round(L.reduce((a,x)=>a+x.paid,0)*100)/100),t('paidLabel'))}${fig(n(x=>x.back),t('amPcBack'))}</div>
    <ul class="dmo-list">${L.slice(0,300).map(x=>`<li class="dmo-row"><span class="dmo-who"><b><bdi>${esc(x.e.name||'')}</bdi></b><span class="dmo-ph">${esc(shortDate(x.at))}${x.n>1?` · ×${x.n}`:''}${x.first?` · ${esc(t('n6cFirstChip'))}`:''}</span>${x.back?`<span class="dmo-back">${_artIcon('check',12)} ${esc(t('amPcBack'))}</span>`:''}</span><span class="dmo-amt"><b>${_money(x.paid)}</b></span></li>`).join('')}</ul>`:_emptyState(t('anNoPromo')),
    `<button type="button" class="btn-secondary" data-on-click="${_on('_mnyClose')}">${esc(t('closeBtn'))}</button>`),'.mny-x');
}

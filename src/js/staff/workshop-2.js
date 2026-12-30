// ── The workshop's money, parts and mechanic (2026-10-09, M13) ────────────────────────────────
// Take payment puts the job's final price into the till as a sale on the cashier path (_salesApply,
// the offline outbox): category 'workshop', receipt 'ws.<job>.<random>', on tonight's ride when there
// is one (else a sale with no ride, which Analytics' workshop card still counts by its day). Parts
// come from the stock (a workshop_part movement each) and can add their price to the job. A mechanic
// (an operator's name) is set per job. The columns are migration 20261009170000's; before it the
// payment still reaches the till and is found again by its receipt.
// The payment, and what is still due on it (2026-11-10): a price raised after the payment (a part added with its
// price, the Ready or Edit price) used to read Paid with Take payment gone, and the difference was never collected.
// The due is counted only where the payment's own till lines are on this device: one taken online, or older than the
// till's window, has none here, and counting without it would ask for the whole price again.
function _wsPaidOf(j){
  const pre='ws.'+j.id+'.',lines=(S.cashSales||[]).filter(r=>r.category==='workshop'&&String(r.receipt_id||'').startsWith(pre)&&r.pay!=='refunded'&&!r.voided_at);
  let p=null;
  if(j.paid_receipt){
    // Its lines refunded in the till: no longer paid, and Take payment comes back. A void takes the lines off the
    // list instead, and the job's receipt with them (_wsUnpay).
    const own=(S.cashSales||[]).filter(r=>r.receipt_id===j.paid_receipt&&r.category!=='__cardmeta__');
    if(!own.length||own.some(r=>r.pay!=='refunded'&&!r.voided_at))p={rid:j.paid_receipt,at:j.paid_at,seen:own.length>0&&String(j.paid_receipt).startsWith(pre)};
  }
  if(!p&&lines.length)p={rid:lines[0].receipt_id,at:lines[0].created_at,seen:true};
  if(!p)return null;
  const got=lines.reduce((s,r)=>s+(Number(r.qty)||0)*(Number(r.price)||0),0),price=Number(j.price_final)||0; // staff's price alone: the estimate came with the visitor's request
  p.due=p.seen&&price-got>0.004?Math.round((price-got)*100)/100:0;
  return p;
}
// A workshop payment voided or refunded in the till (2026-11-10): the job that names that receipt is not paid any
// more. It stayed Paid with Take payment gone for good. Only that job changes; nothing when no job names the receipt.
async function _wsUnpay(key){
  if(!sb||!/^ws\./.test(String(key||''))||(S._ws&&S._ws.noX))return;
  let res;try{res=await sb.from('workshop_jobs').update({paid_at:null,paid_receipt:null,updated_by:_opName()||null}).eq('paid_receipt',key);}catch(e){res={error:e};}
  if(res&&res.error&&String(res.error.code)==='42703')return; // a database before the payment columns keeps no receipt on the job
  if(_writeErr(res,'workshop payment',()=>_wsUnpay(key)))return;
  const W=S._ws;if(!W||!W.jobs)return;
  W.jobs.forEach(j=>{if(j.paid_receipt===key){j.paid_at=null;j.paid_receipt=null;}});
  if(S.view==='staff'&&S.staffTab==='workshop')renderWorkshop();
}
// Tonight's ride for the till, when there is one (the cashier's own choice first).
function _wsTillSession(){
  const today=todayStr(),ss=allSessions().filter(s=>s.status!=='deleted'&&String(s.session_date||s.id).slice(0,10)===today);
  const cur=ss.find(s=>s.id===S._ctSession)||ss.find(s=>s.status==='open')||ss[0];return cur?cur.id:null;
}
function _wsPayOpen(id){
  const j=_wsFind(id),p=j&&_wsPaidOf(j);if(!j||(p&&!(p.due>0)))return;
  // What is still due, else the price staff set. No price yet: empty. The estimate is what the visitor's page sent, any
  // figure (workshop_request keeps it as it comes), and one tap took it as the price paid (sql07-2).
  const v=p?p.due:j.price_final!=null?j.price_final:'';
  const sid=_wsTillSession(),s=sid&&_sessDisp(sid);
  _wsDlg(t('wsPayTitle').replace('{0}',_wsRef(j)),`<bdi>${esc(j.name)}</bdi> · ${esc(j.service_label||j.service)}<br>${esc(s?t('wsPayTill').replace('{0}',shortDate(s.session_date||s.id)):t('wsPayNoRide'))}`,
    `${v===''?_wsUsedLine(j):''}<div class="form-row ws-dlg-row">
      <div class="form-group"><label for="ws-pa">${t(p?'payAmount':'wsLblPrice')}</label><input type="text" data-num id="ws-pa" inputmode="decimal" min="0" max="100000" step="0.01" value="${esc(v)}"></div>
      <div class="form-group"><label for="ws-pm">${t('wsPayHow')}</label><select id="ws-pm"><option value="cash">${t('cashCash')}</option><option value="card">${t('cashCard')}</option></select></div>
    </div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on("_wsPaySave",j.id)}">${t('wsPayBtn')}</button>`);
}
// First payments on their way to the job, kept on this device until the till has their lines (full review 2026-12-25,
// app-13#3): the job saved and its answer lost, it read Paid once the list was read again, with Take payment gone and the
// money in no till, and a reload or a sign-out forgot it. Every read of the jobs asks here (_wsLoad, _wsPoll). A job that
// shows the receipt has its lines booked, once, under the ids they were given; one paid on another receipt since drops
// them (was: the refunded receipt it held before); one still unpaid keeps them, as that save may yet land.
function _wsPays(){try{const l=JSON.parse(localStorage.getItem('cq_ws_pay')||'[]');return Array.isArray(l)?l:[];}catch(_){return[];}}
function _wsPaysSave(l){return _lsSetCritical('cq_ws_pay',JSON.stringify(l));}
// saved: the receipt whose save has just been answered.
function _wsPaysBook(saved){
  _wsPays().forEach(p=>{
    const j=_wsFind(p.id),on=saved===p.rid?p.rid:j&&j.paid_receipt;
    if(!on||on===p.was)return;
    // the right to take it was asked when it was taken
    const ok=on!==p.rid||(S.cashSales||[]).some(r=>r.receipt_id===p.rid)||_roFree(()=>_salesApply(p.rows,[]));
    _wsPaysSave(_wsPays().filter(x=>x.rid!==p.rid));
    if(on!==p.rid)return;
    if(_errBarRetry&&_errBarRetry.rid===p.rid)closeErrorBar();
    if(!ok){_wsUnpay(p.rid);return;} // said already (the device could not store it): the job is given back
    const msg=_lgw(()=>t('wsPaidToast').replace('{0}',_wsRef(p)).replace('{1}',_money(p.rows[0].price,_NOISO)));
    logAction(msg);toast(msg);
    if(S.view==='staff'&&S.staffTab==='workshop')renderWorkshop();
  });
}
async function _wsPaySave(id){
  const j=_wsFind(id),p0=j&&_wsPaidOf(j);if(!j||(p0&&!(p0.due>0)))return;
  const amt=_wsPriceIn(_wsVal('ws-pa'));if(amt===undefined||!amt)return _wsDlgErr('wsPayErr');
  const card=_wsVal('ws-pm')==='card',rid='ws.'+j.id+'.'+uid().slice(0,8),at=new Date().toISOString(),sess=_wsTillSession();
  const row={id:uid(),receipt_id:rid,session_id:sess,customer_name:j.name||null,item_id:null,name:`${t('tabWorkshop')} ${_wsRef(j)} · ${j.service_label||j.service}`.slice(0,120),category:'workshop',qty:1,price:amt,pay:'paid',team_name:null,created_at:at};
  const acct=_wsAcct(j);if(acct&&S.hasCsCust!==false)row.customer_id=acct.id;
  const rows=[row];if(card)rows.push({id:uid(),receipt_id:rid,session_id:sess,customer_name:j.name||null,item_id:null,name:t('cashCard'),category:'__cardmeta__',qty:0,price:amt,pay:'paid',team_name:null,created_at:at});
  // A first payment asks the database first (bug hunt 2026-12-09): a device whose till and job copy had not caught up
  // took the whole price again and wrote its receipt over the other device's.
  if(!p0&&!_ws().noX){
    let q;try{q=await sb.from('workshop_jobs').select('paid_at,paid_receipt').eq('id',j.id);}catch(e){q={error:e};}
    if(_writeErr(q,'workshop payment'))return;
    const x=(q.data||[])[0];
    if(x&&x.paid_receipt&&x.paid_receipt!==j.paid_receipt){j.paid_at=x.paid_at;j.paid_receipt=x.paid_receipt;closeConfirm();toast(t('lnfGone'),'warning');_wsLoad();renderWorkshop();return;}
  }
  // A payment of what was still due is a receipt of its own: the job keeps its first payment and its price (the amount
  // paid becomes the price only on the first payment), and the till's lines say what was paid in all.
  const patch=p0?{}:{...(_ws().noX?{}:{paid_at:at,paid_receipt:rid}),...(j.price_final==null||Number(j.price_final)!==amt?{price_final:amt}:{})};
  const msg=_lgw(()=>t('wsPaidToast').replace('{0}',_wsRef(j)).replace('{1}',_money(amt,_NOISO)));
  const done=()=>{logAction(msg);toast(msg);renderWorkshop();};
  // A first payment names its receipt on the job before the till takes the money (full review 2026-12-22, app63-5): the
  // till's lines went first, and when another desk's payment landed between the check above and the job's save, the
  // database refused the job (PAID_ALREADY) with this desk's receipt already in the till, paid twice and never taken
  // back. Refused now, nothing reaches the till. A till that cannot store the lines after it gives the job back.
  if(patch.paid_receipt){
    if(_roNow()){_roRefusal();return;}
    if(!_wsPaysSave([..._wsPays(),{id:j.id,rid,was:j.paid_receipt||'',rows}]))return; // said already (the device could not store it): nothing was taken
    closeConfirm();
    const first=async()=>{
      if(!_wsPays().some(x=>x.rid===rid)){renderWorkshop();return;} // booked meanwhile, or paid on another receipt
      const jj=_wsFind(id),pj=jj&&_wsPaidOf(jj);if(!jj||(pj&&pj.rid!==rid)){renderWorkshop();return;}
      _wsPaysBook(await _wsSave(jj,patch,null,null,first)===true?rid:''); // not saved: a read that came in while it was out may show it all the same
    };
    first.rid=rid; // the error bar's Retry, closed by _wsPaysBook once the money is in the till
    await first();return;
  }
  if(!_salesApply(rows,[]))return; // said already (read-only, or the device could not store it)
  closeConfirm();
  if(!Object.keys(patch).length)return done();
  // The job is said paid only once its patch is saved (bug hunt 2026-11-11, app39-2): a failed save showed its error and
  // "paid" together, and the job kept its old price, owing the difference with Take payment offered again. The error's
  // Retry sends the same patch, unless the job has been paid on another receipt since.
  const send=async()=>{
    const jj=_wsFind(id);if(!jj||(jj.paid_receipt&&jj.paid_receipt!==rid)){renderWorkshop();return;}
    if(await _wsSave(jj,patch,null,null,send)===true)done();
  };
  await send();
}
function _wsMechOpen(id){
  const j=_wsFind(id);if(!j)return;
  S._wsDlgBase={k:'mech',id:j.id,mechanic:j.mechanic||''}; // a name left as it was is not written back (_wsMechSave)
  _wsDlg(t('wsMechTitle').replace('{0}',_wsRef(j)),'',`<div class="form-group"><label for="ws-me">${t('svcMechanic')}</label><input id="ws-me" type="text" maxlength="120" list="ws-me-list" value="${esc(j.mechanic||'')}"><datalist id="ws-me-list"></datalist></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on("_wsMechSave",j.id)}">${t('saveBtn')}</button>`);
  _opList().then(o=>{const dl=document.getElementById('ws-me-list');if(dl)dl.innerHTML=(o&&o.list||[]).map(x=>x&&(x.name||x.display_name)).filter(Boolean).map(n=>`<option value="${esc(n)}"></option>`).join('');}).catch(()=>{});
}
async function _wsMechSave(id){
  const j=_wsFind(id);if(!j)return;const v=_nameClean(_wsVal('ws-me')).slice(0,120); // names are letters and spaces
  const b=S._wsDlgBase;closeConfirm();if((b&&b.k==='mech'&&String(b.id)===String(j.id)?b.mechanic:(j.mechanic||''))===v)return;
  await _wsSave(j,{mechanic:v||null},_lgw(()=>t('wsMechSaved').replace('{0}',_wsRef(j)).replace('{1}',v||'—')));
}
function _wsPartOpen(id){
  const j=_wsFind(id);if(!j)return;
  _wsDlg(t('wsPartTitle').replace('{0}',_wsRef(j)),esc(t('wsPartSub')),`
    <div class="form-group"><label for="ws-pf">${t('svcFindPart')}</label><input id="ws-pf" type="text" inputmode="search" autocomplete="off" maxlength="60" data-on-input="${_on('_wsPartFind',_P('value'))}"></div>
    <div class="form-row ws-dlg-row">
      <div class="form-group"><label for="ws-pi">${t('svcPart')}</label><select id="ws-pi">${_wsPartOpts('','')}</select></div>
      <div class="form-group"><label for="ws-pq">${t('svcQty')}</label><input id="ws-pq" type="text" data-num min="1" max="999" step="1" inputmode="numeric" value="1"></div>
    </div>
    ${j.price_final!=null?`<label class="flx-chk"><input type="checkbox" id="ws-padd" checked> ${t('wsPartAddPrice')}</label>`:''}`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on("_wsPartSave",j.id)}">${t('wsAddPartBtn')}</button>`);
}
// The parts found, the workshop's own first; the one already chosen stays chosen while it is among them, and the only one found is.
function _wsPartOpts(q,sel){
  const L=_wsParts(q);if(q&&L.length===1)sel=L[0].id;
  return`<option value="">${esc(t('svcPickPart'))}</option>`+L.map(i=>`<option value="${esc(i.id)}"${i.id===sel?' selected':''}>${esc(_wsPartL(i))}</option>`).join('');
}
function _wsPartFind(q){const s=document.getElementById('ws-pi');if(s)s.innerHTML=_wsPartOpts(q.trim(),s.value);}
async function _wsPartSave(id){
  const j=_wsFind(id);if(!j||S._wsPartBusy)return;
  const it=(S.inventory||[]).find(x=>x.id===_wsVal('ws-pi')),q=Math.round(_flxNum(_wsVal('ws-pq')));
  if(!it)return _wsDlgErr('svcErrPart');if(!(q>=1&&q<=999))return _wsDlgErr('svcErrQty');
  const addPrice=!!(document.getElementById('ws-padd')||{}).checked;
  S._wsPartBusy=true;
  try{
    closeConfirm();
    const mv=await _invMove(it.id,-q,'workshop_part',{ref:'ws:'+j.id,note:_wsRef(j)});if(!mv)return;
    const pr=Number(it.price)||0,line={id:it.id,name:it.name,qty:q,price:pr}; // no unit cost: every workshop reader gets parts_used, cost is for can_see_costs only (bug hunt 2026-11-18)
    // Worked out from the job as this device holds it, and written only onto that version (2026-11-10): the list is read
    // every 30 s, and a part another device added meanwhile was overwritten, its line and its price gone while its stock
    // stayed taken. Changed since: the job is read again and the line goes on what is there now (three tries).
    const msg=_lgw(()=>t('wsPartAdded').replace('{0}',`${it.name} ×${q}`).replace('{1}',_wsRef(j)));
    let ok=false;
    for(let k=0;k<3;k++){
      if(k&&!await _wsFresh(j))break;
      const used=[...(Array.isArray(j.parts_used)?j.parts_used:[]),line]; // every line kept (app63-4): only the last 30 were, and a 31st dropped the oldest part from the job while its stock and price stayed taken
      // On top of the price staff set. None yet: none is written, neither on top of the estimate (the visitor's own figure,
      // sql07-2) nor from 0 (Ready then offered the parts alone as the price); staff type the whole price at Ready.
      const patch={parts_used:used,...(addPrice&&pr>0&&j.price_final!=null?{price_final:Math.round(((Number(j.price_final)||0)+pr*q)*100)/100}:{})};
      ok=await _wsSave(j,patch,msg,j.updated_at||null);
      if(ok!=='stale')break;
    }
    if(ok==='stale'){toast(t('wsSaveErr'),'error');_wsLoad();}
    // The job did not take the part: the stock goes back, or the part was gone from stock and from the job, and a retry took it twice (bug hunt 2026-10-28)
    if(ok!==true)await _invMove(it.id,q,'workshop_part',{ref:'ws:'+j.id,note:_wsRef(j)});
  }finally{S._wsPartBusy=false;}
}
// The job as the server holds it now, laid over this device's copy; false when it could not be read (or is gone).
async function _wsFresh(j){
  let r;try{r=await sb.from('workshop_jobs').select(_wsCols()).eq('id',j.id).maybeSingle();}catch(e){r={error:e};}
  if(!r||r.error||!r.data)return false;
  Object.assign(j,r.data);return true;
}
// Workshop report: open jobs by stage, the average turnaround (request to collected, from the jobs'
// history), how long jobs have waited for parts, and the takings of the last 30 days.
async function _wsReport(){
  const W=_ws(),jobs=W.jobs||[];
  // The jobs waiting now are read with their whole history: their wait counts from the start of their latest run of
  // 'awaiting parts' events (2026-11-10). The database logs an event with the job's stage on every price or time change
  // too, so the latest one alone restarted the count at a part added with its price, or a reschedule, mid-wait.
  const waitIds=jobs.filter(j=>j.status==='awaiting_parts').map(j=>j.id);
  let ev=null,wev=null;
  try{
    // Page by page (bug hunt 2026-11-11, app39-3): one request stops at PostgREST's 1000 rows, and the newest jobs' events
    // were the ones cut, so their turnaround ran to their last edit.
    const[a,b]=await Promise.all([_pagedAll(()=>sb.from('workshop_job_events').select('id,job_id,at,status').eq('status','completed').order('at',{ascending:true}).order('id')),
      waitIds.length?_pagedAll(()=>sb.from('workshop_job_events').select('id,job_id,at,status').in('job_id',waitIds).order('at',{ascending:true}).order('id')):Promise.resolve({data:[]})]);
    if(!a.error)ev=a.data||[];if(!b.error)wev=b.data||[];
  }catch(_){}
  const done=new Map(),parts=new Map(),last=new Map();(ev||[]).forEach(e=>{if(!done.has(e.job_id))done.set(e.job_id,e.at);});
  (wev||[]).forEach(e=>{if(e.status==='awaiting_parts'&&last.get(e.job_id)!=='awaiting_parts')parts.set(e.job_id,e.at);last.set(e.job_id,e.status);});
  const ta=jobs.filter(j=>j.status==='completed').map(j=>{const end=Date.parse(done.get(j.id)||j.updated_at),st=Date.parse(j.created_at);return isNaN(end)||isNaN(st)||end<st?null:(end-st)/864e5;}).filter(x=>x!=null);
  const avg=ta.length?Math.round(ta.reduce((a,b)=>a+b,0)/ta.length*10)/10:null;
  const open=Object.keys(WS_STAGE_KEY).filter(s=>s!=='completed'&&s!=='cancelled').map(s=>[s,jobs.filter(j=>j.status===s).length]);
  const waiting=jobs.filter(j=>j.status==='awaiting_parts').map(j=>({j,d:Math.floor((Date.now()-Date.parse(parts.get(j.id)||j.updated_at))/864e5)})).sort((a,b)=>b.d-a.d);
  const from=_ksaDaysAgo(29),rev={total:0,count:0}; // the till's workshop lines of the last 30 days (as _anWorkshopRevenue)
  (S.cashSales||[]).forEach(r=>{if(r.category==='workshop'&&r.pay!=='refunded'&&!r.voided_at&&!r.refunded_at&&_ksaDayOf(r.created_at)>=from){rev.total+=(Number(r.qty)||0)*(Number(r.price)||0);rev.count++;}});
  rev.total=Math.round(rev.total*100)/100;
  _wsDlg(t('wsRepTitle'),'',`
    <div class="flx-sum"><span>${t('wsRepTurn')}: <b>${avg==null?'—':esc(_tn('cntDays',avg))}</b></span><span>${t('wsRepRev30')}: <b>${_money(rev.total)}</b> (${rev.count})</span></div>
    <div class="flt-phhist">${t('wsRepOpen')}</div>
    <div class="flx-list">${open.map(([s,n])=>`<div class="flx-kv"><span>${esc(_wsStage(s))}</span><b>${n}</b></div>`).join('')}</div>
    <div class="flt-phhist">${t('wsRepParts')}</div>
    <div class="flx-list">${waiting.length?waiting.map(x=>`<div class="flx-kv"><span><bdi dir="ltr">${esc(_wsRef(x.j))}</bdi> <bdi>${esc(x.j.name)}</bdi></span><b>${esc(_tn('cntDays',Math.max(0,x.d)))}</b></div>`).join(''):`<div class="flx-none">${t('wsRepNoParts')}</div>`}</div>
    ${_wsmHtml(done)}`,
    `<span class="ws-flex1"></span><button type="button" class="btn-primary" data-on-click="${_on("closeConfirm")}">${t('closeBtn')}</button>`);
}
async function _wsHist(id){
  const W=_ws(),j=_wsFind(id);if(!j)return;
  if(W.hist[j.id]){delete W.hist[j.id];renderWorkshop(true);return;}
  W.hist[j.id]=true;renderWorkshop(true);
  if(W.events[j.id]&&W.events[j.id]!=='err')return;
  await _wsHistLoad(j.id);
}

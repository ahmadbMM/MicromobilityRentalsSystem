// ── Fleet condition, incidents and the maintenance log (2026-10-09, M10-M12; staff part "fleet") ──
// A bike returned "Needs a check" (or any bike, with the business setting biz.return_check_all on)
// waits in status 'check': every desk path hands out 'available' bikes only and staff_checkin refuses
// any other status, so it cannot go out until staff clear it - Checked, OK (available) or Send to
// maintenance - here, in the bike's profile or under Bikes > Needs attention. The profile also lists
// the bike's incidents (bike_assignments returned needs_check / damaged, or with notes: rider, date,
// who returned it, the photo) and its maintenance log (bike_service_log, migration 20261009170000):
// what was done, parts taken from the stock (one movement each, reason maintenance_part), labour,
// downtime and the mechanic, with the bike's total. Before the migration the log says it is waiting
// for the database update and the photo is simply not kept.
const SVC_COLS='id,bike_id,at,kind,work,parts,parts_cost,labour_cost,down_from,down_to,mechanic,by_name';
const SVC_KINDS=['service','repair','inspection'];
const INC_COLS='booking_id,returned_at,return_condition,return_notes';
// A table or a column the database does not have yet (before 20261009170000).
function _flxAbsent(e){const c=String(e&&e.code||''),m=String(e&&e.message||'').toLowerCase();return c==='PGRST205'||c==='PGRST204'||c==='42P01'||c==='42703'||/does not exist|schema cache|could not find/.test(m);}
function _flxNum(v){const n=Number(_asciiDigits(String(v==null?'':v)).replace(/,/g,''));return isFinite(n)?n:NaN;}
// After staff_return: the photo and the operator on the closed assignment, and the bike held for its
// check when the database answered without doing it (before the migration).
async function _fleetAfterReturn(id,bikeIds,cond,photo,ans,x){
  if(cond==='damaged'&&!(x&&x.oos))await _retTicket(id,bikeIds,x&&x.notes,photo); // to Workshop's Bike reports (bkx 25)
  if(cond!=='ok'){
    const patch={return_by_name:_opName()||null,...(photo?{return_photo:photo}:{})};
    let w;try{w=await sb.from('bike_assignments').update(patch).eq('booking_id',id).in('bike_id',bikeIds).not('returned_at','is',null).is('return_by_name',null);}catch(e){w={error:e};}
    if(w&&w.error&&!_flxAbsent(w.error))_writeErr(w,'return photo');
  }
  const hold=cond==='needs_check'||(cond==='ok'&&!!_biz('return_check_all',false));
  if(ans&&ans.held===true){getBikes().forEach(b=>{if(bikeIds.includes(b.id))b.status='check';});return;} // the server's word; the reload that follows reads it back
  if(!hold||(ans&&ans.held===false))return;
  let r;try{r=await sb.from('bikes').update({status:'check'}).in('id',bikeIds).eq('status','available').select('id');}catch(e){r={error:e};}
  if(_writeErr(r,'bike check'))return;
  const got=new Set((r.data||[]).map(x=>x.id));getBikes().forEach(b=>{if(got.has(b.id))b.status='check';});
}
// Checked, OK -> available; Send to maintenance -> maintenance (dated today). Only from 'check':
// a bike someone else has cleared meanwhile is left as it is.
async function _bkCheckClear(id,to){
  const b=getBikes().find(x=>x.id===id);if(!b||!_bpFleetCan())return;
  const patch=to==='maintenance'?{status:'maintenance',retired_date:_todayISO()}:{status:'available'};
  let r;try{r=await sb.from('bikes').update(patch).eq('id',id).eq('status','check').select('id');}catch(e){r={error:e};}
  if(_writeErr(r,'bike check'))return;
  if(!(r.data||[]).length){toast(t('chkGone'),'warning');await loadData();}
  else{Object.assign(b,patch);const msg=_lgw(()=>t(to==='maintenance'?'chkToMaint':'chkCleared').replace('{0}',b.name));logAction(msg);toast(msg);}
  renderBikes();
  const pm=document.getElementById('bike-profile-modal');if(pm&&pm.style.display==='flex'&&pm.querySelector(`#bp-fleet[data-bike="${CSS.escape(id)}"]`))openBikeProfile(id);
}
function _bpFleetCan(){return isAdmin()||_editOk('inventory')||_editOk('workshop');}
function _flxWho(e){return e?`#${esc(e.queueNum)} <bdi>${esc(e.name||'')}</bdi>`:'';}
// Who had the bike last (option 8, 2026-12-30): a bike found broken, or not found at all, leads to its last rider.
async function _bpLastRider(id){
  let r;try{r=await sb.from('bike_assignments').select('booking_id,assigned_at,returned_at').eq('bike_id',id).order('assigned_at',{ascending:false}).limit(1);}catch(_){return'';}
  const a=!r.error&&Array.isArray(r.data)&&r.data[0];if(!a)return'';
  let e=_qGet(a.booking_id);
  if(!e){let q;try{q=await sb.from('queue_entries').select('*').eq('id',a.booking_id).limit(1);}catch(_){q=null;}const x=q&&!q.error&&Array.isArray(q.data)&&q.data[0];if(x)e={queueNum:x.queue_num,name:x.name};}
  return e?`<div class="flx-sum" id="bp-last"><span>${t('bkLastRider')}: <b>${_flxWho(e)}</b></span><span>${esc(fmtStamp(a.assigned_at))}${a.returned_at?' – '+esc(fmtStamp(a.returned_at)):''}</span></div>`:'';
}
// The profile's lower half: the check, the incidents, the maintenance log.
async function _bpFleetFill(id){
  const host=document.getElementById('bp-fleet');if(!host||host.dataset.bike!==id)return;
  const b=getBikes().find(x=>x.id===id);if(!b)return;
  const canEdit=_bpFleetCan(); // the Inventory or Workshop edit right, whichever tab the profile opened from (bug hunt 2026-12-09)
  let inc=null,incPh=true,log=null,logMissing=false;
  const incQ=cols=>sb.from('bike_assignments').select(cols).eq('bike_id',id).or('return_condition.in.(needs_check,damaged),return_notes.not.is.null').order('returned_at',{ascending:false}).limit(50);
  const[ir,lr,cr,lastR]=await Promise.all([incQ(INC_COLS+',return_photo,return_by_name'+(S._outV===false?'':',out_photo')).then(x=>x,e=>({error:e})).then(r=>{if(!(r.error&&S._outV!==false&&_flxAbsent(r.error)))return r;S._outV=false;return incQ(INC_COLS+',return_photo,return_by_name').then(x=>x,e=>({error:e}));}),
    sb.from('bike_service_log').select(SVC_COLS).eq('bike_id',id).order('at',{ascending:false}).limit(100).then(x=>x,e=>({error:e})),
    isAdmin()&&!S._bkCostNo?sb.from('bike_costs').select('price,bought_on').eq('bike_id',id).limit(1).then(x=>x,()=>null):null,_bpLastRider(id)]);
  if(ir.error&&_flxAbsent(ir.error)){incPh=false;const r2=await incQ(INC_COLS).then(x=>x,e=>({error:e}));if(!r2.error)inc=r2.data||[];}else if(!ir.error)inc=ir.data||[];
  if(lr.error)logMissing=_flxAbsent(lr.error);else log=lr.data||[];
  if(document.getElementById('bp-fleet')!==host)return; // closed or redrawn meanwhile
  S._bpLog={id,log:log||[]};
  const last=(inc||[]).find(x=>x.return_condition!=='ok');
  const checkHtml=b.status==='check'?`<div class="flx-check" role="status">
      <div class="flx-check-h">${_artIcon('warn',13)} ${t('chkBanner')}</div>
      ${last&&last.return_notes?`<div class="flx-check-n">${esc(last.return_notes)}</div>`:''}
      ${canEdit?`<div class="flx-acts"><button type="button" class="btn-sm btn-green" data-on-click="${_on("_bkCheckClear",id,"available")}">${t('chkOkBtn')}</button>
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_bkCheckClear",id,"maintenance")}">${t('chkMaintBtn')}</button></div>`:''}
    </div>`:'';
  const qById=new Map(getQueue().map(e=>[e.id,e]));
  const condLbl=c=>c==='damaged'?t('retCondDamaged'):c==='needs_check'?t('retCondCheck'):t('retCondOk');
  const incHtml=inc===null?`<div class="empty-state">${t('dbPending')}</div>`:inc.length?inc.map(x=>{const e=qById.get(x.booking_id);return`<div class="flx-inc">
      <div class="flx-inc-top"><span class="flx-cond ${esc(x.return_condition||'ok')}">${esc(condLbl(x.return_condition))}</span>
        <span class="flx-inc-when">${esc(fmtStamp(x.returned_at))}</span></div>
      <div class="flx-inc-who">${e?_flxWho(e):''}${x.return_by_name?` · ${esc(t('incBy').replace('{0}',x.return_by_name))}`:''}</div>
      ${x.return_notes?`<div class="flx-inc-n">${esc(x.return_notes)}</div>`:''}
      ${/^https:\/\//.test(x.out_photo||'')?_outA(x.out_photo):''}${incPh&&x.return_photo&&/^https:\/\//.test(x.return_photo)?`<a ${_sphA(x.return_photo,'href')} target="_blank" rel="noopener" class="flx-inc-ph"><img loading="lazy" decoding="async" ${_sphA(x.return_photo,'src')} alt="${esc(t('retPhotoAlt'))}"></a>`:''}
    </div>`;}).join(''):`<div class="flx-none">${t('incNone')}</div>`;
  const tot=(log||[]).reduce((a,x)=>{a.cost+=(Number(x.parts_cost)||0)+(Number(x.labour_cost)||0);a.down+=_svcDownH(x);return a;},{cost:0,down:0});
  const kindLbl=k=>t({service:'svcKService',repair:'svcKRepair',inspection:'svcKInspect'}[k]||'svcKService');
  const logHtml=logMissing?`<div class="empty-state">${t('dbPending')}</div>`:log===null?`<div class="empty-state">${t('wsLoadErr')}</div>`:log.length?log.map(x=>{
      const parts=(Array.isArray(x.parts)?x.parts:[]).map(p=>`${esc(p.name||'')} ×${esc(p.qty)}`).join(', ');
      const cost=(Number(x.parts_cost)||0)+(Number(x.labour_cost)||0),dh=_svcDownH(x);
      return`<div class="flx-log">
        <div class="flx-inc-top"><span class="flx-kind">${esc(kindLbl(x.kind))}</span><span class="flx-inc-when">${esc(fmtStamp(x.at))}</span><span class="flx-cost">${_money(cost)}</span></div>
        ${x.work?`<div class="flx-inc-n">${esc(x.work)}</div>`:''}
        ${parts?`<div class="flx-inc-who">${esc(t('svcParts'))}: ${parts}</div>`:''}
        <div class="flx-inc-who">${[x.mechanic?esc(t('svcMechanic'))+': <bdi>'+esc(x.mechanic)+'</bdi>':'',dh?esc(t('svcDownN').replace('{0}',_svcHours(dh))):''].filter(Boolean).join(' · ')}</div>
      </div>`;}).join(''):`<div class="flx-none">${t('svcNone')}</div>`;
  const cst=cr&&!cr.error&&cr.data&&cr.data[0],sell=cst&&b.status!=='retired'&&_bkSell(cst.price,(log||[]).reduce((n,x)=>n+(x.kind==='repair'?(Number(x.parts_cost)||0)+(Number(x.labour_cost)||0):0),0));
  host.innerHTML=`${checkHtml}${lastR}
    ${cst&&(cst.price!=null||cst.bought_on)?`<div class="flx-sum" id="bp-cost">${cst.price!=null?`<span>${t('bikePaid')}: <b>${_money(Number(cst.price))}</b></span>`:''}${cst.bought_on?`<span>${t('bikeBought')}: <b>${esc(shortDate(cst.bought_on))}</b></span>`:''}${sell?`<span class="bk-attn-flag red">${esc(t('sellFlag'))}</span>`:''}</div>`:''}
    <div class="flt-phhist">${t('incTitle')}</div><div class="flx-list">${incHtml}</div>
    <div class="flx-head"><div class="flt-phhist">${t('svcTitle')}</div>${canEdit&&!logMissing&&log!==null?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_svcOpen",id)}">+ ${t('svcAdd')}</button>`:''}</div>
    ${log&&log.length?`<div class="flx-sum"><span>${t('svcTotal')}: <b>${_money(Math.round(tot.cost*100)/100)}</b></span><span>${t('svcDowntime')}: <b>${esc(_svcHours(tot.down))}</b></span></div>`:''}
    <div class="flx-list">${logHtml}</div>`;
}
function _svcDownH(x){const a=Date.parse(x&&x.down_from||''),z=Date.parse(x&&x.down_to||'');return isNaN(a)||isNaN(z)||z<a?0:(z-a)/36e5;}
function _svcHours(h){return h>=48?_tn('cntDays',Math.round(h/24*10)/10):t('svcHoursN').replace('{0}',Math.round(h*10)/10);}
// The add-an-entry dialog. Parts are picked from the stock (any item) with a quantity; their cost is the
// item's cost now. A service stamps the bike serviced; "Back in service" frees a bike in maintenance or
// on check.
// The bike's open reports are listed in it, ticked, and closed by the same save (2026-12-31): from a report's Fixed (rep, that
// report) as from the bike's own page. With one ticked it is a repair, off the road from the first report until now. A
// complaint about the size is listed unticked: a repair does not answer it.
function _svcOpen(id,rep){
  const b=getBikes().find(x=>x.id===id);if(!b||!_bpFleetCan())return;
  const now=_wsLocal(new Date().toISOString())||{date:todayStr(),time:''};
  S._svc={bike:id,kind:'service',work:'',parts:[],labour:'',mech:_opName()||'',from:'',to:'',back:b.status==='maintenance'||b.status==='check',at:now.date+'T'+now.time,busy:false,reps:[],rep:rep==null?null:String(rep),q:''};
  _svcRepsIn((_ws().br||[]).filter(r=>r.status==='open'&&r.bike_id===id));
  _svcRender();_svcRepsRead(id);
  _opList().then(o=>{S._svcOps=(o&&o.list||[]).map(x=>x&&(x.name||x.display_name)).filter(Boolean);const dl=document.getElementById('svc-mech-list');if(dl)dl.innerHTML=S._svcOps.map(n=>`<option value="${esc(n)}"></option>`).join('');}).catch(()=>{});
}
// Reports put into the dialog. The kind and the hours off the road follow them only while the mechanic has typed neither.
function _svcRepsIn(L){
  const v=S._svc,add=L.filter(r=>!v.reps.some(x=>String(x.id)===String(r.id)));if(!add.length)return false;
  const fresh=!v.reps.length;
  v.reps.push(...add.map(r=>({id:r.id,at:r.created_at,fault:r.fault,note:r.note||'',on:v.rep!=null&&String(r.id)===v.rep||r.fault!=='small'&&r.fault!=='big'})));
  v.reps.sort((a,b)=>(Date.parse(a.at)||0)-(Date.parse(b.at)||0));
  const on=v.reps.filter(r=>r.on);if(!on.length)return true;
  if(fresh&&v.kind==='service')v.kind='repair';
  if(!v.from&&!v.to||v.auto&&v.from===v.auto){const w=_wsLocal(on[0].at),x=w&&w.date+'T'+w.time;if(x&&x<=v.at){v.from=v.auto=x;v.to=v.to||v.at;}}
  return true;
}
// Read again from the server: another desk's report, or a bike opened from Inventory, where the Workshop's list is not read.
async function _svcRepsRead(id){
  if(!sb||_ws().brOff)return;const v=S._svc;
  let r;try{r=await sb.from('bike_reports').select('id,created_at,fault,note').eq('bike_id',id).eq('status','open').order('created_at').limit(20);}catch(e){r={error:e};}
  if(r.error||S._svc!==v||v.busy||!document.getElementById('svc-work'))return;
  _svcRead();if(!_svcRepsIn(r.data||[]))return;
  const h=document.getElementById('svc-reps');if(h)h.innerHTML=_svcRepsHtml();
  ['kind','from','to'].forEach(k=>{const e=document.getElementById('svc-'+k);if(e&&e!==document.activeElement)e.value=v[k];});
}
function _svcRepsHtml(){
  const v=S._svc;if(!v.reps.length)return'';
  return`<fieldset class="svc-reps"><legend class="flx-lbl">${t('svcCloseReps')}</legend>${v.reps.map((r,i)=>`<label class="flx-chk"><input type="checkbox" id="svc-r-${i}"${r.on?' checked':''}><span><b>${esc(t(BR_FAULT_KEY[r.fault]||'brFOther'))}</b> · ${esc(fmtStamp(r.at))}${r.note?`<br><bdi>${esc(r.note.replace(/^Rating: /,''))}</bdi>`:''}</span></label>`).join('')}</fieldset>`;
}
// The common work, a tap each (2026-12-31): the owner's list in Settings > Business > Bikes, else these five. A tap writes the
// word into What was done, a second tap takes it out again.
function _svcQuickDef(){return['brFTyre','brFBrakes','brFGears','brFChain','svcWash'].map(k=>t(k));}
function _svcQuick(){const l=_biz('work_quick');return Array.isArray(l)&&l.length?l.map(String).slice(0,12):_svcQuickDef();}
function _svcWords(s){return String(s||'').split(/\s*[,،]\s*/).map(x=>x.trim()).filter(Boolean);}
function _svcQuickHtml(){
  const has=_svcWords(S._svc.work).map(x=>x.toLowerCase());
  return _svcQuick().map(w=>`<button type="button" class="flx-chip" aria-pressed="${has.includes(w.toLowerCase())}" data-on-click="${_on('_svcTap',w)}">${esc(w)}</button>`).join('');
}
function _svcTap(w){
  const e=document.getElementById('svc-work');if(!e||!S._svc)return;
  const L=_svcWords(e.value),lw=w.toLowerCase(),i=L.findIndex(x=>x.toLowerCase()===lw);
  if(i>=0)L.splice(i,1);else L.push(w);
  e.value=L.join(', ').slice(0,1000);_svcTyped();
}
function _svcTyped(){
  const v=S._svc,e=document.getElementById('svc-work');if(!v||!e)return;v.work=e.value;
  const has=_svcWords(v.work).map(x=>x.toLowerCase());
  document.querySelectorAll('#svc-quick .flx-chip').forEach(b=>b.setAttribute('aria-pressed',has.includes(b.textContent.toLowerCase())));
}
// The stock as the workshop looks for it: its own parts first, then the helmets, the snacks and drinks last; by name in each.
function _wsParts(q){
  const rk=i=>_isSuppCat(i.category)?2:EQUIP_CATS.includes(i.category)?1:0,s=String(q||'').trim().toLowerCase();
  return(S.inventory||[]).filter(i=>!s||_sxHit([i.name,i.brand,i.category],s)).map(i=>[rk(i),i]).sort((a,b)=>a[0]-b[0]||String(a[1].name||'').localeCompare(String(b[1].name||''))).map(x=>x[1]);
}
function _wsPartL(i){return`${i.name||''}${i.brand?' · '+i.brand:''} (${Number(i.qty)||0})`;}
function _svcTapsHtml(){
  const v=S._svc,L=_wsParts(v.q).filter(i=>v.q||!_isSuppCat(i.category)).slice(0,8);
  return L.map(i=>`<button type="button" class="flx-chip" data-part="${esc(i.id)}" data-on-click="${_on('_svcPartAdd',i.id)}"><bdi>${esc(_wsPartL(i))}</bdi></button>`).join('')||(v.q?`<div class="flx-none">${t('wsNoMatch')}</div>`:'');
}
function _svcPartsHtml(){
  const v=S._svc;
  return v.parts.map((p,i)=>{const it=(S.inventory||[]).find(x=>x.id===p.id);return`<div class="flx-prow" data-part="${esc(p.id)}"><bdi class="svc-pn">${esc(it?_wsPartL(it):p.id)}</bdi>
      <input id="svc-pq-${i}" type="text" data-num min="1" max="999" step="1" inputmode="numeric" value="${esc(p.qty)}" aria-label="${esc(t('svcQty')+' · '+(it?it.name:''))}">
      <button type="button" class="btn-sm btn-muted" aria-label="${esc(t('removeBtn')+' · '+(it?it.name:''))}" data-on-click="${_on("_svcPartDel",i)}">${_artIcon('close',11)}</button></div>`;}).join('')+
    ((S.inventory||[]).length?`<input id="svc-pf" type="text" inputmode="search" autocomplete="off" maxlength="60" placeholder="${esc(t('svcFindPart'))}" aria-label="${esc(t('svcFindPart'))}" value="${esc(v.q)}" data-on-input="${_on('_svcFind',_P('value'))}"><div class="svc-taps" id="svc-pl">${_svcTapsHtml()}</div>`:'');
}
function _svcFind(q){if(!S._svc)return;S._svc.q=q;const l=document.getElementById('svc-pl');if(l)l.innerHTML=_svcTapsHtml();}
function _svcPartsDraw(){const h=document.getElementById('svc-parts');if(h)h.innerHTML=_svcPartsHtml();}
function _svcRead(){
  const v=S._svc;if(!v)return;const g=id=>{const e=document.getElementById(id);return e?e.value:null;};
  ['kind','work','labour','mech','from','to','at'].forEach(k=>{const x=g('svc-'+k);if(x!=null)v[k]=x;});
  v.parts.forEach((p,i)=>{const q=g('svc-pq-'+i);if(q!=null)p.qty=q;});
  v.reps.forEach((r,i)=>{const e=document.getElementById('svc-r-'+i);if(e)r.on=e.checked;});
  const bk=document.getElementById('svc-back');if(bk)v.back=bk.checked;
}
function _svcRender(){
  const v=S._svc;if(!v)return;const b=getBikes().find(x=>x.id===v.bike);if(!b)return;
  _wsDlg(t('svcAddTitle').replace('{0}',b.name),'',`
    <div id="svc-reps">${_svcRepsHtml()}</div>
    <div class="form-row ws-dlg-row">
      <div class="form-group"><label for="svc-kind">${t('svcKind')}</label><select id="svc-kind">${SVC_KINDS.map(k=>`<option value="${k}"${v.kind===k?' selected':''}>${esc(t({service:'svcKService',repair:'svcKRepair',inspection:'svcKInspect'}[k]))}</option>`).join('')}</select></div>
      <div class="form-group"><label for="svc-at">${t('svcWhen')}</label><input id="svc-at" type="datetime-local" value="${esc(v.at)}"></div>
    </div>
    <div class="form-group"><label for="svc-work">${t('svcWork')}</label><div class="svc-taps" id="svc-quick" role="group" aria-label="${esc(t('svcCommon'))}">${_svcQuickHtml()}</div>
      <textarea id="svc-work" rows="2" maxlength="1000" data-on-input="${_on('_svcTyped')}">${esc(v.work)}</textarea></div>
    <div class="form-group"><span class="flx-lbl" id="svc-parts-lbl">${t('svcParts')}</span><div role="group" aria-labelledby="svc-parts-lbl" id="svc-parts">${_svcPartsHtml()}</div>
      <div class="label-hint">${t('svcPartsHint')}</div></div>
    <div class="form-row ws-dlg-row">
      <div class="form-group"><label for="svc-labour">${t('svcLabour')}</label><input id="svc-labour" type="text" data-num min="0" max="100000" step="0.5" inputmode="decimal" value="${esc(v.labour)}"></div>
      <div class="form-group"><label for="svc-mech">${t('svcMechanic')}</label><input id="svc-mech" type="text" maxlength="120" list="svc-mech-list" value="${esc(v.mech)}"><datalist id="svc-mech-list">${(S._svcOps||[]).map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist></div>
    </div>
    <div class="form-row ws-dlg-row">
      <div class="form-group"><label for="svc-from">${t('svcDownFrom')}</label><input id="svc-from" type="datetime-local" value="${esc(v.from)}"></div>
      <div class="form-group"><label for="svc-to">${t('svcDownTo')}</label><input id="svc-to" type="datetime-local" value="${esc(v.to)}"></div>
    </div>
    ${b.status==='maintenance'||b.status==='check'?`<label class="flx-chk"><input type="checkbox" id="svc-back"${v.back?' checked':''}> ${t('svcBackIn')}</label>`:''}`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on("_svcSave")}"${v.busy?' disabled':''}>${t('saveBtn')}</button>`);
}
// A tap on a part takes one; another tap one more.
function _svcPartAdd(id){
  const v=S._svc;if(!v||v.busy)return;_svcRead();
  const p=v.parts.find(x=>x.id===id);
  if(p)p.qty=String(Math.min(999,(Math.round(_flxNum(p.qty))||0)+1));else v.parts.push({id,qty:'1'});
  v.q='';_svcPartsDraw();
}
function _svcPartDel(i){const v=S._svc;if(!v||v.busy)return;_svcRead();v.parts.splice(i,1);_svcPartsDraw();}
// The reports the repair answers, closed on the ones still open: one another desk has closed meanwhile is as it should be.
async function _svcRepsClose(b,L,back){
  const ids=L.map(r=>r.id),by=_opName()||null,W=_ws();
  if(_writeErr(await sb.from('bike_reports').update({status:'resolved',resolved_by:by}).in('id',ids).eq('status','open').select('id').then(x=>x,e=>({error:e})),'bike report',()=>_svcRepsClose(b,L,back)))return;
  (W.br||[]).forEach(r=>{if(ids.includes(r.id)&&r.status==='open'){r.status='resolved';r.resolved_by=by;r.resolved_at=new Date().toISOString();}});
  logAction(_lgw(()=>t('wsMovedToast').replace('{0}',t('brTitle')+' · '+b.name).replace('{1}',t('brResolved'))));
  // The check asked for by a low rating goes with it, once the bike is back.
  if(back&&(L.some(r=>/^Rating: /.test(r.note))||(W.cxk||[]).some(x=>String(x.id)===b.id))){
    const c=await sb.rpc('staff_bike_check_clear',{p_bike:b.id}).then(x=>x,e=>({error:e}));
    if(!(c.error&&_rpcAbsent(c.error))&&!_writeErr(c,'bike check'))W.cxk=(W.cxk||[]).filter(x=>String(x.id)!==b.id);
  }
  _brCount();_wsTabLabelSync();if(S.staffTab==='workshop')renderWorkshop();
}
function _svcIso(v){return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v||'')?v+':00+03:00':null;} // Riyadh keeps no summer time
async function _svcSave(){
  _svcRead();const v=S._svc;if(!v||v.busy||!_bpFleetCan())return;const b=getBikes().find(x=>x.id===v.bike);if(!b)return;
  const labour=v.labour===''?0:_flxNum(v.labour);
  if(!(labour>=0&&labour<=100000))return _wsDlgErr('svcErrCost');
  const from=_svcIso(v.from),to=_svcIso(v.to);
  if((v.from&&!from)||(v.to&&!to)||(from&&to&&Date.parse(to)<Date.parse(from)))return _wsDlgErr('svcErrDown');
  const parts=[];
  for(const p of v.parts){if(!p.id)continue;const q=Math.round(_flxNum(p.qty));if(!(q>=1&&q<=999))return _wsDlgErr('svcErrQty');
    const it=(S.inventory||[]).find(x=>x.id===p.id);if(!it)continue;const c=Number(it.cost);parts.push({id:it.id,name:it.name,qty:q,cost:isFinite(c)&&it.cost!=null?Math.round(c*100)/100:null});}
  if(!String(v.work||'').trim()&&!parts.length)return _wsDlgErr('svcErrWork');
  const at=_svcIso(v.at)||new Date().toISOString();
  if(Date.parse(at)>Date.now()+6e5)return _wsDlgErr('svcErrWhen'); // work still to come is not logged: a mistyped year kept the bike off the due flags
  const row={bike_id:b.id,at,kind:SVC_KINDS.includes(v.kind)?v.kind:'service',work:String(v.work||'').trim().slice(0,1000),parts,
    parts_cost:Math.round(parts.reduce((s,p)=>s+(p.cost||0)*p.qty,0)*100)/100,labour_cost:Math.round(labour*100)/100,
    down_from:from,down_to:to,mechanic:_nameClean(v.mech).slice(0,120)||null,by_name:_opName()||null};
  v.busy=true;_svcRender();
  let r;try{r=await sb.from('bike_service_log').insert(row).select('id');}catch(e){r={error:e};}
  if(r&&r.error&&_flxAbsent(r.error)){v.busy=false;closeConfirm();toast(t('dbPending'),'warning');return;}
  if(_writeErr(r,'service log')){v.busy=false;_svcRender();return;}
  const logId=r.data&&r.data[0]&&r.data[0].id;
  closeConfirm();S._svc=null;
  for(const p of parts)await _invMove(p.id,-p.qty,'maintenance_part',{ref:'svc:'+(logId||''),note:b.name});
  // The bike as this device holds it after those awaits (the bug hunt, 2026-11-10). The service stamp only moves forward
  // and never past now, guarded on the database's own stamp too: an older service logged after a newer one set it back,
  // and the bike read as due a day after its service. Back in service through the status-guarded write: sent on the id
  // alone, it put a bike handed out on another desk meanwhile back in the pool under its rider.
  const cur=getBikes().find(x=>x.id===b.id)||b;
  if(row.kind==='service'){
    const ms=Math.min(Date.parse(at),Date.now()),was=Date.parse(cur.last_serviced_at||'');
    if(isFinite(ms)&&(isNaN(was)||ms>was)){
      const iso=new Date(ms).toISOString();
      let u;try{u=await sb.from('bikes').update({last_serviced_at:iso}).eq('id',b.id).or(`last_serviced_at.is.null,last_serviced_at.lt.${iso}`).select('id');}catch(e){u={error:e};}
      if(!_writeErr(u,'bike after service')&&_landed(u))cur.last_serviced_at=iso;
    }
  }
  if(v.back&&(cur.status==='maintenance'||cur.status==='check')){const sp={status:'available',retired_date:null};if(await _bkStatusWrite(b.id,sp,cur.status,'bike after service'))Object.assign(cur,sp);}
  const reps=v.reps.filter(r=>r.on);if(reps.length)await _svcRepsClose(b,reps,!['maintenance','check','missing','retired'].includes(cur.status));
  const msg=_lgw(()=>t('svcSaved').replace('{0}',b.name));logAction(_lgw(()=>`${_lgwV(msg)} · ${row.work||parts.map(p=>p.name).join(', ')}`));toast(msg);
  renderBikes();if(v.rep==null)openBikeProfile(b.id);else if(S.staffTab==='workshop')renderWorkshop();
}
// Fleet report, a row a bike over the last 12 months: its rides and what they took, the maintenance log's cost and downtime, repairs
// per 100 rides and the cost of a ride. Admins also see what the bike cost; a bike whose repairs (all of the log) passed the share of
// its price set in Settings is named first, as one to sell Pre-loved.
async function _fleetReport(){
  // Paged: one request stops at PostgREST's 1000 rows whatever .limit says, and the oldest entries fell out of the totals (bug hunt 2026-10-28)
  const cut=Date.now()-365*864e5;
  let r,c=null;try{[r,c]=await Promise.all([_pagedAll(()=>sb.from('bike_service_log').select('id,bike_id,at,kind,parts_cost,labour_cost,down_from,down_to').order('at',{ascending:false}).order('id')),
    isAdmin()&&!S._bkCostNo?_pagedAll(()=>sb.from('bike_costs').select('bike_id,price').order('bike_id')).catch(()=>null):null]);}catch(e){r={error:e};}
  if(r.error){toast(_flxAbsent(r.error)?t('dbPending'):t('wsLoadErr'),'warning');return;}
  const per=new Map(),at=id=>{let p=per.get(id);if(!p)per.set(id,p={n:0,rep:0,parts:0,labour:0,down:0,rides:0,took:0,life:0,price:null});return p;};
  (r.data||[]).forEach(x=>{const p=at(x.bike_id),k=(Number(x.parts_cost)||0)+(Number(x.labour_cost)||0);if(x.kind==='repair')p.life+=k;
    if(Date.parse(x.at)<cut)return;p.n++;if(x.kind==='repair')p.rep++;p.parts+=Number(x.parts_cost)||0;p.labour+=Number(x.labour_cost)||0;p.down+=_svcDownH(x);});
  const yr=_ntLoaded().queue&&_qWholeAt>0; // the year's bookings are on this device
  if(yr)getQueue().forEach(e=>{if(e.status!=='done'||_rodeAt(e)<cut)return;getAssignedBikeIds(e).forEach(id=>{const p=at(id);p.rides++;if(e.paid&&!_paidToOrg(e))p.took+=_bkShare(e,id);});});
  const costs=!!(c&&!c.error);if(costs)(c.data||[]).forEach(x=>{if(x.price!=null)at(x.bike_id).price=Number(x.price);});
  const r2=v=>Math.round(v*100)/100,r1=v=>Math.round(v*10)/10,by=new Map(getBikes().map(b=>[b.id,b]));
  const rows=[...per].map(([id,p])=>({b:by.get(id),...p,cost:p.parts+p.labour})).filter(x=>x.b||x.n)
    .map(x=>({...x,sell:!!x.b&&x.b.status!=='retired'&&_bkSell(x.price,x.life),per100:x.rides?r1(x.rep/x.rides*100):null,cpr:x.rides?r2(x.cost/x.rides):null}))
    .sort((a,b)=>(b.sell-a.sell)||(b.cost-a.cost)||(b.rides-a.rides));
  const tot=rows.reduce((a,x)=>({cost:a.cost+x.cost,down:a.down+x.down,n:a.n+x.n,took:a.took+x.took,rides:a.rides+x.rides}),{cost:0,down:0,n:0,took:0,rides:0});
  S._fleetRep=rows;S._fleetRepC=costs;
  const dash=v=>v==null?'—':v,th=k=>`<th>${t(k)}</th>`;
  _wsDlg(t('fleetRepTitle'),esc(t('fleetRepSub')),rows.length?`<div class="flx-sum">${yr?`<span>${t('bpRides')}: <b>${tot.rides}</b></span><span>${t('fleetTook')}: <b>${_money(r2(tot.took))}</b></span>`:''}<span>${t('svcTotal')}: <b>${_money(r2(tot.cost))}</b></span><span>${t('svcDowntime')}: <b>${esc(_svcHours(tot.down))}</b></span><span>${t('fleetRepEntries')}: <b>${tot.n}</b></span></div>
    <div class="table-wrapper flx-rep"><table class="t-cards queue-table"><thead><tr>${['fleetRepBike','bpRides','fleetTook','fleetRepEntries','repPer100','svcParts','svcLabour','svcTotal','costPerRide','svcDowntime'].map(th).join('')}${costs?th('bikePaid'):''}</tr></thead>
    <tbody>${rows.map(x=>`<tr><td>${x.b?`<button type="button" class="flt-namebtn" data-on-click="${_on("_fleetRepOpen",x.b.id)}">${esc(x.b.name)}</button>`:'—'}${x.sell?` <span class="bk-attn-flag red">${esc(t('sellFlag'))}</span>`:''}</td><td>${yr?x.rides:'—'}</td><td>${yr?_money(r2(x.took)):'—'}</td><td>${x.n}</td><td>${dash(x.per100)}</td><td>${_money(r2(x.parts))}</td><td>${_money(r2(x.labour))}</td><td><b>${_money(r2(x.cost))}</b></td><td>${x.cpr==null?'—':_money(x.cpr)}</td><td>${esc(_svcHours(x.down))}</td>${costs?`<td>${x.price==null?'—':_money(x.price)}</td>`:''}</tr>`).join('')}</tbody></table></div>`:`<div class="flx-none">${t('svcNone')}</div>`,
    `${rows.length?`<button type="button" class="btn-secondary" data-on-click="${_on("_fleetRepCsv")}">${_artIcon('download',12)} ${t('anExportCsv')}</button>`:''}<span class="ws-flex1"></span><button type="button" class="btn-primary" data-on-click="${_on("closeConfirm")}">${t('closeBtn')}</button>`);
}
function _fleetRepOpen(id){closeConfirm();openBikeProfile(id);}
function _fleetRepCsv(){
  const rows=S._fleetRep||[],C=S._fleetRepC,r2=v=>Math.round(v*100)/100,na=v=>v==null?'':v;
  _downloadCsv(`fleet-maintenance_${_todayISO()}.csv`,[['bike','rides','takings_sar','entries','repairs_per_100_rides','parts_sar','labour_sar','total_sar','cost_per_ride_sar','downtime_hours',...(C?['purchase_price_sar','sell']:[])],
    ...rows.map(x=>[x.b?x.b.name:'',x.rides,r2(x.took),x.n,na(x.per100),r2(x.parts),r2(x.labour),r2(x.cost),na(x.cpr),Math.round(x.down*10)/10,...(C?[na(x.price),x.sell?'yes':'']:[])])],'fleet maintenance');
}

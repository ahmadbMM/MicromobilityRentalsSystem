async function saveBikeEdit(){if(_bkSaving)return;_bkSaving=true;try{await _saveBikeEditNow();}finally{_bkSaving=false;}}
async function _saveBikeEditNow(){
  const size=document.getElementById('bk-size').value||'M';
  const brandRaw=document.getElementById('bk-brand')?.value.trim();
  const brand=(brandRaw&&brandRaw!=='__add__')?brandRaw:null;
  const modelRaw=document.getElementById('bk-model')?.value.trim();
  const model=(modelRaw&&modelRaw!=='__add__')?modelRaw:null;
  const groupsetRaw=document.getElementById('bk-groupset')?.value.trim();
  const groupset=(groupsetRaw&&groupsetRaw!=='__add__')?groupsetRaw:null;
  const speedsRaw=document.getElementById('bk-speeds')?.value.trim();
  const speeds=speedsRaw?parseInt(speedsRaw)||null:null;
  if(!S.addBikeType){toast(t('errBikeTypeReq'),'error');return;}
  if(!S._bkFrame){toast(t('errBikeFrameReq'),'error');return;}
  const bikeNum=parseInt(document.getElementById('bk-number')?.value||S._bkNumber||'');
  if(!_bkNumOk(bikeNum))return;
  if(getBikes().some(b=>b.id!==S.editBikeId&&Number(b.bike_number)===bikeNum)){toast(t('errBikeNumberDup'),'error');return;}
  if(!_bkYearOk()||_bkCostBad())return;
  const _typedNm=S._bkNameMode==='person'?(document.getElementById('bk-name')?.value||'').trim():'';
  // a name left as it was is not asked again whether another bike holds it (older free-text names may be shared)
  const _nmWas=String((bikeById(S.editBikeId)||{}).name||'').trim().toLowerCase();
  if(S._bkNameMode==='person'&&!(_typedNm&&_typedNm.toLowerCase()===_nmWas)&&!_bkPersonNameOk(_typedNm,S.editBikeId,'bk-name'))return;
  const name=_typedNm||genBikeName(S.addBikeType,S._bkFrame,bikeNum,size);
  const wheel=_bkAddTyped('bk-wheel',S._bkWheelAdd,S._bkWheel),brake=_bkAddTyped('bk-brake',S._bkBrakeAdd,S._bkBrake);
  _autoSaveBkOpts(brand,model,groupset,S._bkWheelAdd?wheel:'',S._bkBrakeAdd?brake:'');
  // A bike deleted on another device while its form was open here: Save said nothing and the form stayed (bug hunt 2026-11-11).
  const b=getBikes();const existing=b.find(x=>x.id===S.editBikeId);if(!existing){toast(t('nfcUnknownBike').replace('{0}',String(bikeNum)),'error');_resetBikeForm();renderBikes();return;}
  // The number is not just a label: it is what the sticker on the frame says, and the NFC
  // tag opens micromobility.sa/bikes/<number> (the old /b/<number> redirects there). Handing the number to another bike silently
  // repoints a sticker that is already stuck on this one, so it is the single edit here
  // that is worth stopping for.
  if(existing.bike_number!=null&&Number(existing.bike_number)!==bikeNum){
    const ok=await askConfirm({title:t('bkNumChangeTitle'),body:t('bkNumChangeBody').replace('{0}',String(existing.bike_number)).replace('{1}',String(bikeNum)),confirmLabel:t('bkNumChangeYes'),confirmClass:'btn-red'});
    if(!ok)return;
  }
  const editColorNames=S.addBikeColorNames.slice(0,S.addBikeColors.length).map(n=>n||'');
  const rentalPrice=_bkRentalVal();
  const startDate=(document.getElementById('bk-start')?.value||S._bkStartDate||existing.in_service_date||null); // an edit never stamps today on a bike with no date (bug hunt 2026-12-09)
  // The status is not the form's to write, and neither is its undo's: the edit sent back the
  // status this device last saw and the undo restored the one from edit time, so undoing an
  // edit after the bike was retired (or handed out) put it back in the pool as available.
  // Retire, maintenance, check-in and return own the status.
  const prev={name:existing.name,size:existing.size,type:existing.type,counts_as:existing.counts_as||null,colors:[...(existing.colors||[])],color_names:[...(existing.color_names||[])],brand:existing.brand||null,model:existing.model||null,groupset:existing.groupset||null,speeds:existing.speeds||null,rental_price:existing.rental_price??null,frame_type:existing.frame_type||null,bike_number:existing.bike_number??null,in_service_date:existing.in_service_date||null,wheel_size:existing.wheel_size||null,brake_type:existing.brake_type||null,weight_kg:existing.weight_kg??null};
  const prevPhoto=existing.photo||null;
  const bid=S.editBikeId;
  const priv=_bkPrivPatch(false);Object.assign(prev,priv.prev);
  const res=await sb.from('bikes').update({...priv.patch,name,size,type:S.addBikeType,counts_as:_bkCountsVal(),colors:[...S.addBikeColors],color_names:editColorNames,brand,model,groupset,speeds,rental_price:rentalPrice,frame_type:S._bkFrame,bike_number:bikeNum,in_service_date:startDate,wheel_size:wheel||null,brake_type:brake||null,weight_kg:_bkWeightVal()}).eq('id',bid);
  if(res.error&&_errKind(res.error)==='dup'){toast(_bkTagTaken(res.error)?t('bkTagTaken'):t('errBikeNumberDup'),'error');return;} // the form stays as it is
  if(_writeErr(res,'save bike'))return;
  await _wr(sb.from('bikes').update({photo:S._bkPhoto||null}).eq('id',bid),'save bike photo');
  await _bkCostSave(bid,S._bkCost);
  await loadData();
  _resetBikeForm();
  toast(t('toastBikeUpdated'));
  pushUndo(_lgw(()=>`${t('undoEditBike')} ${name}`),async()=>{
    const r=await sb.from('bikes').update(prev).eq('id',bid);
    if(_writeErr(r,'undo edit bike'))return false;
    await _wr(sb.from('bikes').update({photo:prevPhoto}).eq('id',bid),'undo edit bike');
    await loadData();renderBikes();
  });
  renderBikes();
}
// A status change lands only on the bike as this device last saw it (2026-10-14): handed out, retired or
// sent to the workshop on another desk meanwhile, it was overwritten - a bike out with a rider marked
// retired, missing or back in the pool under them, and an undo putting back a status from before. True
// when written; a refusal is said by _writeErr, a lost race reloads the fleet and says so.
async function _bkStatusWrite(id,patch,from,ctx){
  let r;try{r=await sb.from('bikes').update(patch).eq('id',id).eq('status',from).select('id');}catch(e){r={error:e};}
  if(_writeErr(r,ctx))return false;
  if(!_landed(r)){await loadData();renderBikes();toast(t('s13BikeChanged'),'warning');return false;}
  return true;
}
async function toggleRetire(id){
  const bike=getBikes().find(x=>x.id===id);if(!bike)return;
  if(bike.status==='in-use'){toast(t('errBikeInUse'),'error');return;}
  const prevStatus=bike.status;
  const prevRetired=bike.retired_date||null;
  const isRetired=prevStatus==='retired'||prevStatus==='maintenance'||prevStatus==='missing';
  const newStatus=isRetired?'available':'retired';
  const newRetired=isRetired?null:_todayISO();
  if(!await _bkStatusWrite(id,{status:newStatus,retired_date:newRetired},prevStatus,'retire bike'))return;
  await loadData();
  toast(`${bike.name} ${isRetired?t('restoreBtn').toLowerCase():t('retiredLabel').toLowerCase()}`);
  pushUndo(_lgw(()=>`${isRetired?t('undoRestoreBike'):t('undoRetire')} ${bike.name}`),async()=>{
    if(!await _bkStatusWrite(id,{status:prevStatus,retired_date:prevRetired},newStatus,'undo'))return false;
    await loadData();renderBikes();
  });
  renderBikes();
}
async function releaseBike(id){
  const bike=getBikes().find(x=>x.id===id);if(!bike)return;
  if(!await _bkStatusWrite(id,{status:'available'},'in-use','release bike'))return; // refused, or no longer in use: no "released" toast
  await loadData();
  toast(`${bike.name} ${t('releaseBikeToast')}`);
  pushUndo(_lgw(()=>`${t('undoRelease')} ${bike.name}`),async()=>{
    if(!await _bkStatusWrite(id,{status:'in-use'},'available','undo release'))return false; // not over a bike handed out, retired or sent to the workshop since
    await loadData();renderBikes();
  });
  renderBikes();
}
// Reported missing (available <-> missing): out of the pool until it is found. retired_date holds
// the day it went missing, as it holds the day a bike went in for maintenance.
async function setMissing(id){
  const bike=getBikes().find(x=>x.id===id);if(!bike)return;
  if(bike.status==='in-use'){toast(t('errBikeInUse'),'error');return;}
  const prevStatus=bike.status,prevRetired=bike.retired_date||null;
  const toMissing=bike.status!=='missing';
  if(!await _bkStatusWrite(id,{status:toMissing?'missing':'available',retired_date:toMissing?_todayISO():null},prevStatus,'mark missing'))return;
  await loadData();
  toast(`${bike.name}: ${toMissing?t('missingLabel'):t('foundBtn')}`);
  pushUndo(_lgw(()=>`${toMissing?t('missingBtn'):t('foundBtn')} ${bike.name}`),async()=>{
    if(!await _bkStatusWrite(id,{status:prevStatus,retired_date:prevRetired},toMissing?'missing':'available','undo'))return false;
    await loadData();renderBikes();
  });
  renderBikes();
}
// Toggle a bike in/out of maintenance (available <-> maintenance). Reuses retired_date to stamp when it went out of service.
// ── Book a bike out for service ahead of time (2026-11-30, the staff UI research item 28; migration 20261201155000) ──
// A bike's ⋯ menu in Inventory > Bikes has Book service: from, to (Riyadh days, both included) and a reason. Over those
// days the bike is out of service: the database counts it in sessions.svc_out (places, a type's places, the waitlist;
// _n6rOut reads it), the check-in's and the session form's bike pickers do not offer it on a night inside the window
// (_bkSvcOn), and its fleet row says "In for service from … to …" until the window ends. Cancel keeps the row
// (cancelled_at). Staff read; Inventory or Workshop editors write. Without the table (a database before the migration)
// nothing of it shows. S._bsv: rows = live bookings ending today or later, at = when read, miss = no table.
function _bsv(){return S._bsv||(S._bsv={rows:[],at:0,miss:false,busy:false});}
function _bsvNeed(){const o=_bsv();if(o.miss||o.busy||(o.at&&Date.now()-o.at<600000)||!S.staffRole)return;_bsvLoad();}
async function _bsvLoad(){
  const o=_bsv();o.busy=true;
  let r;try{r=await sb.from('bike_service_bookings').select('id,bike_id,from_date,to_date,reason,created_by_name,created_at').is('cancelled_at',null).gte('to_date',todayStr()).order('from_date').limit(1000);}catch(e){r={error:e};}
  o.busy=false;
  // A read that failed is not a read (full review 2026-12-22): it used to count as one for ten minutes, with no rows, so
  // a bike booked out for service was offered at check-in. The rows it had stay, it is asked again in 30 seconds, and
  // until one read has landed Book service is not offered (_bsvOk).
  if(!r||r.error){if(_s10Miss(r&&r.error)||/PGRST20[45]|404/.test(String(r&&r.error&&(r.error.code||r.error.status)||''))){o.miss=true;o.at=Date.now();}else{o.err=true;o.at=Date.now()-570000;}return;}
  o.at=Date.now();o.err=false;o.ok=true;
  o.rows=(r.data||[]).filter(x=>x&&x.bike_id&&x.from_date&&x.to_date);
  if(S.view==='staff'&&document.getElementById('bk-results'))renderBikes(true);
}
function _bsvOk(){const o=_bsv();return !o.miss&&!!o.at&&!(o.err&&!o.ok);}
// The booking that holds bike id on day ymd (YYYY-MM-DD), else null.
function _bkSvcOn(id,ymd){_bsvNeed();const d=String(ymd||todayStr()).slice(0,10);return _bsv().rows.find(x=>String(x.bike_id)===String(id)&&x.from_date<=d&&x.to_date>=d)||null;}
// The bike's next or current booking (ending today or later), for its fleet row.
function _bkSvcNext(id){return _bsv().rows.filter(x=>String(x.bike_id)===String(id)&&x.to_date>=todayStr()).sort((a,b)=>a.from_date.localeCompare(b.from_date))[0]||null;}
function _bkSvcLine(b){const x=_bkSvcNext(b.id);return x?`<div class="flt-svc">${_artIcon('wrench',11)} ${esc(t('bsvLine').replace('{0}',shortDate(x.from_date)).replace('{1}',shortDate(x.to_date)))}${x.reason?` · <bdi>${esc(x.reason)}</bdi>`:''}</div>`:'';}
// The day a booking's bike would go out on: its night's.
function _bsvDayOf(e){const s=e&&_sessGet(e.sessionId);return String((s&&(s.session_date||s.id))||(e&&e.sessionDate)||todayStr()).slice(0,10);}
function _bsvCan(){return _bsvOk()&&(isAdmin()||_editOk('inventory')||_editOk('workshop'));}
function _bsvOpen(id){
  const b=bikeById(id);if(!b||!_bsvCan())return;
  S._bsvId=id;const d=todayStr();
  _n6rDlg('bsv',esc(t('bsvTitle'))+' · <bdi>'+esc(b.name)+'</bdi>',
    `<div class="ss-cust-sub">${esc(t('bsvSub'))}</div>
    <div class="n6r-grid bsv-grid"><label class="filter-field" for="bsv-from"><span class="filter-field-lbl">${esc(t('bsvFrom'))}</span><input id="bsv-from" type="date" min="${d}" value="${d}"></label>
    <label class="filter-field" for="bsv-to"><span class="filter-field-lbl">${esc(t('bsvTo'))}</span><input id="bsv-to" type="date" min="${d}" value="${d}"></label></div>
    <label class="filter-field bsv-why" for="bsv-why"><span class="filter-field-lbl">${esc(t('bsvReason'))}</span><input id="bsv-why" type="text" maxlength="200" autocomplete="off" placeholder="${esc(t('bsvReasonPh'))}"></label>
    <div id="bsv-err" class="n6r-warn" role="alert"></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('closeBtn')}</button><button type="button" id="bsv-save" class="btn-primary" data-on-click="${_on('_bsvSave')}">${t('bsvSave')}</button>`);
}
async function _bsvSave(){
  const id=S._bsvId,b=bikeById(id),err=m=>{const el=document.getElementById('bsv-err');if(el)el.textContent=m;};if(!b)return;
  const v=k=>String((document.getElementById(k)||{}).value||'').trim(),from=_asciiDigits(v('bsv-from')),to=_asciiDigits(v('bsv-to')),why=v('bsv-why').slice(0,200);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)){err(t('bsvErrDates'));return;}
  if(to<from){err(t('bsvErrOrder'));return;}
  if(from<todayStr()){err(t('bsvErrPast'));return;}
  if((Date.parse(to)-Date.parse(from))/864e5>366){err(t('bsvErrLong'));return;}
  const btn=document.getElementById('bsv-save');if(btn){if(btn.disabled)return;btn.disabled=true;}
  // Checked against the bookings as they stand now, not this device's copy of up to ten minutes ago (full review
  // 2026-12-22): another desk's booking of the same bike made since was not seen, and both were saved.
  await _bsvLoad();
  if(_bsv().rows.some(x=>String(x.bike_id)===String(id)&&x.from_date<=to&&x.to_date>=from)){if(btn)btn.disabled=false;err(t('bsvErrOverlap'));return;}
  let r;try{r=await sb.from('bike_service_bookings').insert({bike_id:String(id),from_date:from,to_date:to,reason:why}).select();}catch(e){r={error:e};}
  // said in the dialog, never on a bar; 23P01 is the database refusing an overlap (once it has that rule)
  S._wrRow=m=>{if(btn)btn.disabled=false;err(r&&r.error&&_s10Miss(r.error)?t('dbPending'):r&&r.error&&String(r.error.code||'')==='23P01'?t('bsvErrOverlap'):m);};
  if(_writeErr(r,'book bike service'))return;
  closeConfirm();
  logAction(_lgw(()=>t('bsvLog').replace('{0}',b.name).replace('{1}',shortDate(from)).replace('{2}',shortDate(to))+(why?' · '+why:'')),{k:'bike',e:'bike',id:String(id)});
  await _bsvLoad();_bsvAfter();
}
async function _bsvCancel(id){
  const x=_bkSvcNext(id),b=bikeById(id);if(!x||!b)return;
  if(!await askConfirm({title:t('bsvCancelQ'),body:esc(t('bsvLine').replace('{0}',shortDate(x.from_date)).replace('{1}',shortDate(x.to_date))),confirmLabel:t('bsvCancel'),confirmClass:'btn-red'}))return;
  let r;try{r=await sb.from('bike_service_bookings').update({cancelled_at:new Date().toISOString()}).eq('id',x.id).select('id');}catch(e){r={error:e};}
  if(_writeErr(r,'cancel bike service'))return;
  logAction(_lgw(()=>t('bsvCancelLog').replace('{0}',b.name).replace('{1}',shortDate(x.from_date))),{k:'bike',e:'bike',id:String(id)});
  await _bsvLoad();_bsvAfter();
}
// The nights' counts are the database's (svc_out): read the sessions of the coming days again, then repaint.
function _bsvAfter(){try{_sessReload(allSessions().filter(s=>_ssDay(s)>=todayStr()).map(s=>s.id)).then(()=>{if(document.getElementById('bk-results'))renderBikes(true);},()=>{});}catch(_){}if(document.getElementById('bk-results'))renderBikes(true);}
async function setMaintenance(id){
  const bike=getBikes().find(x=>x.id===id);if(!bike)return;
  if(bike.status==='in-use'){toast(t('errBikeInUse'),'error');return;}
  const prevStatus=bike.status,prevRetired=bike.retired_date||null;
  const toMaint=bike.status!=='maintenance';
  const newStatus=toMaint?'maintenance':'available';
  if(!await _bkStatusWrite(id,{status:newStatus,retired_date:toMaint?_todayISO():null},prevStatus,'maintenance'))return;
  await loadData();
  toast(`${bike.name} ${toMaint?t('maintLabel').toLowerCase():t('availLabel').toLowerCase()}`);
  pushUndo(_lgw(()=>`${t('maintBtn')} ${bike.name}`),async()=>{
    if(!await _bkStatusWrite(id,{status:prevStatus,retired_date:prevRetired},newStatus,'undo'))return false;
    await loadData();renderBikes();
  });
  renderBikes();
}

// ── Bulk fleet actions ──
function _bkToggleSel(id){
  const set=new Set(S.bkSelected||[]);
  if(set.has(id))set.delete(id);else set.add(id);
  S.bkSelected=[...set];renderBikes();
}
function _bkSelectMany(ids,checked){
  const set=new Set(S.bkSelected||[]);
  (ids||[]).forEach(id=>{if(checked)set.add(id);else set.delete(id);});
  S.bkSelected=[...set];renderBikes();
}
function bkClearSel(){S.bkSelected=[];renderBikes();}
function _bkSelectedBikes(){return (S.bkSelected||[]).map(id=>getBikes().find(b=>b.id===id)).filter(Boolean);}

// A bulk write, one PATCH per bike, answered per bike. The refusals used to be dropped on the
// floor: the toast said every bike changed and the undo "restored" bikes that never moved.
// Returns the bikes that did change; the error bar says once that some did not, and those
// stay selected so the desk can try them again.
async function _bkBulkWrite(bikes,patch,ctx){
  // A status change only over the status each bike had when picked (2026-10-14), as _bkStatusWrite: one
  // handed out on another desk since was retired or sent to the workshop under its rider.
  const res=await Promise.all(bikes.map(b=>patch.status?sb.from('bikes').update(patch).eq('id',b.id).eq('status',b.status).select('id'):sb.from('bikes').update(patch).eq('id',b.id)));
  const ok=bikes.filter((b,i)=>!(res[i]&&res[i].error)&&(!patch.status||_landed(res[i])));
  if(patch.status&&ok.length<bikes.length&&!res.some(r=>r&&r.error))toast(t('s13BikeChanged'),'warning');
  _writeErr(res,ctx);
  S.bkSelected=bikes.filter(b=>!ok.includes(b)).map(b=>b.id);
  return ok;
}
// Its undo: each bike back to what it was, and a refusal reported rather than struck through. A status undo
// writes only over the status the bulk action left (`from`), as _bkStatusWrite: one put back in service and
// handed out since was set 'available' under its rider (bug hunt 2026-10-28).
function _bkBulkUndo(label,prev,from){
  pushUndo(label,async()=>{
    const res=await Promise.all(prev.map(p=>{const{id,...was}=p;return from&&was.status!==undefined?sb.from('bikes').update(was).eq('id',id).eq('status',from).select('id'):sb.from('bikes').update(was).eq('id',id);}));
    const bad=_writeErr(res,'undo bulk');
    if(!bad&&from&&res.some(r=>!_landed(r)))toast(t('s13BikeChanged'),'warning');
    await loadData();renderBikes();
    if(bad)return false;
  });
}
async function bkBulkRetire(){
  const picked=_bkSelectedBikes();
  const eligible=picked.filter(b=>b.status==='available'||b.status==='check'); // what the row's Retire takes: a bike already out keeps its status and its date
  if(!eligible.length){toast(t('bkBulkNoneEligible'),'error');return;}
  confirmDialog({title:t('bkBulkRetire'),body:esc(t('bkBulkRetireConfirm').replace('{0}',eligible.length)),confirmLabel:t('bkBulkRetire'),confirmClass:'btn-muted',onConfirm:async()=>{
    const ok=await _bkBulkWrite(eligible,{status:'retired',retired_date:_todayISO()},'bulk retire');
    await loadData();
    if(ok.length){
      toast(t('bkBulkUpdated').replace('{0}',ok.length));
      _bkBulkUndo(_lgw(()=>`${t('undoRetire')} (${ok.length})`),ok.map(b=>({id:b.id,status:b.status,retired_date:b.retired_date||null})),'retired');
    }
    renderBikes();
  }});
}
async function bkBulkMaintenance(){
  const picked=_bkSelectedBikes();
  const eligible=picked.filter(b=>b.status==='available'||b.status==='check'); // as the row's Maintenance and Send to maintenance: a retired or missing bike stays as it is, with its date
  if(!eligible.length){toast(t('bkBulkNoneEligible'),'error');return;}
  confirmDialog({title:t('bkBulkMaint'),body:esc(t('bkBulkMaintConfirm').replace('{0}',eligible.length)),confirmLabel:t('bkBulkMaint'),confirmClass:'btn-muted',onConfirm:async()=>{
    const ok=await _bkBulkWrite(eligible,{status:'maintenance',retired_date:_todayISO()},'bulk maintenance');
    await loadData();
    if(ok.length){
      toast(t('bkBulkUpdated').replace('{0}',ok.length));
      _bkBulkUndo(_lgw(()=>`${t('maintBtn')} (${ok.length})`),ok.map(b=>({id:b.id,status:b.status,retired_date:b.retired_date||null})),'maintenance');
    }
    renderBikes();
  }});
}
async function bkBulkPrice(){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const raw=(document.getElementById('bk-bulk-price')?.value||'').trim();
  const price=parseFloat(raw);
  if(!(price>=0)){toast(t('bkBulkPickPrice'),'error');return;}
  const picked=_bkSelectedBikes();if(!picked.length)return;
  const ok=await _bkBulkWrite(picked,{rental_price:price},'bulk price');
  await loadData();
  if(ok.length){
    toast(t('bkBulkUpdated').replace('{0}',ok.length));
    _bkBulkUndo(_lgw(()=>`${t('bkBulkSetPrice')} (${ok.length})`),ok.map(b=>({id:b.id,rental_price:b.rental_price??null})));
  }
  renderBikes();
}
function bkBulkExport(){
  const picked=_bkSelectedBikes();if(!picked.length)return;
  const cols=['bike_number','name','type','size','brand','model','groupset','speeds','rental_price','status','in_service_date','retired_date'];
  _downloadCsv(`fleet_${_todayISO()}.csv`,[cols,...picked.map(b=>cols.map(c=>b[c]))],'fleet');
  toast(t('bkExportedToast').replace('{0}',picked.length));
}

// The account the request belongs to: the one the website linked, else the only account on
// file with the same mobile.
function _wsAcct(j){
  const X=_acctIx();
  if(j.customer_id){const c=X.id.get(j.customer_id);if(c)return c;}
  const k=_phoneKey(j.phone);if(!k)return null;
  const hits=X.ph.get(k)||[];
  return hits.length===1?hits[0]:null;
}
function _wsHit(j,q){
  {const P=_sqOf(q);if(P)return P.r({ph:[j.phone],cid:j.customer_id,st:j.status})&&_wsHit(j,P.q);} // phone:, status:, tag: through the account (s10b)
  const s=String(q||'').trim().toLowerCase();if(!s)return true;
  const m=s.match(/^w?-?0*(\d{1,9})$/);
  if(m&&String(j.id)===m[1])return true;
  if(_sxHit([j.name,j.bike,j.service_label],s))return true;
  return _phoneHit(j.phone,q);
}
function _wsSorted(list,f){
  const cmp=(k,dir,empty)=>(a,b)=>{const x=a[k]||empty,y=b[k]||empty;return x===y?b.id-a.id:(x<y?-dir:dir);};
  if(f==='new')return list.sort(cmp('created_at',1,''));                        // the longest waiting first
  if(f==='booked'||f==='shop')return list.sort(cmp('scheduled_for',1,'9999'));  // the next appointment first
  if(f==='ready')return list.sort(cmp('updated_at',1,''));                       // ready the longest first
  return list.sort(cmp('updated_at',-1,''));                                     // done and all: latest first
}
// Riyadh's wall clock for a stored time, as the date and time inputs want it.
// UTC+3 arithmetic, never Intl (the owner's date rule): an engine refusing the time zone opened the fields blank, and
// saving unchanged then erased the appointment (bug hunt 2026-10-28).
function _wsLocal(iso){
  const ms=+new Date(iso);if(!isFinite(ms))return null;
  const s=new Date(ms+108e5).toISOString();return{date:s.slice(0,10),time:s.slice(11,16)};
}
function _wsAsked(j){
  return[j.preferred_date?esc(shortDate(j.preferred_date)):'',j.preferred_time?`<bdi dir="ltr">${esc(j.preferred_time)}</bdi>`:''].filter(Boolean).join(' · ')||esc(t('wsAnyDay'));
}
// The parts taken from stock, each with what it sells for, times how many. On a job with only the visitor's estimate a part
// writes no price (_wsPartSave), so whoever types the price reads them on the card and above the box (full review 2026-12-25).
function _wsUsedLine(j){
  const u=(Array.isArray(j.parts_used)?j.parts_used:[]).map(p=>{
    const v=(Number(p&&p.price)||0)*(Number(p&&p.qty)||1);
    return`<bdi>${esc(p&&p.name||'')} ×${esc(p&&p.qty)}</bdi>`+(v>0?` (${_bdiRuns(_wsSar(v))})`:'');
  }).join(' · ');
  return u?`<div class="ws-line"><span>${t('wsPartsUsed')}</span>${u}</div>`:'';
}
function _wsRow(j){
  const W=_ws(),id=j.id,col=WS_STAGE_COL[j.status]||'var(--muted)';
  const kv=(k,v)=>v?`<div class="ca-kv"><span>${k}</span><b>${v}</b></div>`:'';
  const line=(k,v,cls)=>v?`<div class="ws-line${cls?' '+cls:''}"><span>${k}</span>${v}</div>`:'';
  const lane={dropoff:t('wsLaneDropoff'),wait:t('wsLaneWait'),pickup:t('wsLanePickup')}[j.lane]||esc(j.lane||'');
  const parts=(Array.isArray(j.parts)?j.parts:[]).map(p=>esc(p&&p.label||'')+(Number(p&&p.price)?` (${_bdiRuns(_wsSar(p.price))})`:'')).join(' · ');
  const acct=_wsAcct(j);
  const when=[esc(t('wsSentOn').replace('{0}',fmtStamp(j.created_at)))];
  if(j.status!=='new'&&j.updated_by&&j.updated_by!=='website')when.push(esc(t('flgBy').replace('{0}',j.updated_by)));
  const B=(cls,key,fn,primary)=>`<button type="button" class="${primary?'btn-primary':'btn-secondary'} btn-sm ${cls}" data-on-click="${_on(...fn)}">${t(key)}</button>`;
  const flow={ // the next step, then what else the stage allows (behind the ⋯)
    new:[B('ws-confirm','wsConfirmBtn',['_wsSchedule',id],1),B('ws-cancel sh-danger','wsCancelBtn',['_wsCancel',id])],
    confirmed:[B('ws-in','wsBikeInBtn',['_wsMove',id,'in_workshop'],1),B('ws-resched','wsRescheduleBtn',['_wsSchedule',id])+B('ws-cancel sh-danger','wsCancelBtn',['_wsCancel',id])],
    in_workshop:[B('ws-ready','wsReadyBtn',['_wsReady',id],1),B('ws-parts','wsPartsBtn',['_wsMove',id,'awaiting_parts'])],
    awaiting_parts:[B('ws-partsin','wsPartsInBtn',['_wsMove',id,'in_workshop'],1),B('ws-ready','wsReadyBtn',['_wsReady',id])],
    ready:[B('ws-collected','wsCollectedBtn',['_wsMove',id,'completed'],1),''],
    completed:['',B('ws-reopen','wsReopenBtn',['_wsReopen',id])],
    cancelled:['',B('ws-reopen','wsReopenBtn',['_wsReopen',id])],
  }[j.status]||['',''];
  const open=!!W.hist[j.id];
  const paid=_wsPaidOf(j);
  const can=_editOk('workshop'),more=can&&j.status!=='cancelled'?((!paid||paid.due>0)&&Number(j.price_final??j.price_quoted)>0?B('ws-pay','wsPayBtn',['_wsPayOpen',id],j.status==='ready'||j.status==='completed'):'')+(W.noX?'':B('ws-mech','wsMechBtn',['_wsMechOpen',id])+B('ws-partadd','wsAddPartBtn',['_wsPartOpen',id])):'';
  return`<div class="ca-row ws-row" data-ws-id="${esc(j.id)}" data-status="${esc(j.status)}">
    <div class="ca-head">
      ${_lsBox('ws',j.id,_wsRef(j))}<div class="ws-grow"><div class="ca-name"><bdi dir="ltr" class="ws-ref">${esc(_wsRef(j))}</bdi> ${esc(j.name)}</div><div class="ca-when">${when.join(' · ')}</div></div>
      <span class="ca-status ${WS_ST_CLS[col][0]}"><span class="ca-dot ${WS_ST_CLS[col][1]}"></span>${esc(_wsStage(j.status))}</span>
    </div>
    <div class="ca-grid">
      ${kv(t('wsLblService'),esc(j.service_label||j.service))}
      ${kv(t('wsLblHow'),lane)}
      ${kv(t('wsLblAsked'),_wsAsked(j))}
      ${j.scheduled_for?kv(t('wsLblBooked'),esc(fmtStamp(j.scheduled_for))):''}
      ${kv(t('wsLblPhone'),_piiLink('phone',j.phone,j.customer_id,'ws:'+j.id,'tel:'+j.phone,'call'))}
      ${kv(t('wsLblBike'),esc(j.bike||''))}
      ${kv(t('wsLblEstimate'),_bdiRuns(_wsSar(j.price_quoted)))}
      ${kv(t('wsLblPrice'),_bdiRuns(_wsSar(j.price_final)))}
      ${paid?kv(t('wsPaidLbl'),esc(paid.at?fmtStamp(paid.at):t('wsPaidLbl'))+(paid.due>0?` · <span class="ws-c-orange">${_bdiRuns(_wsSar(paid.due))} ${esc(t('dueWord'))}</span>`:'')):''}
      ${j.mechanic?kv(t('svcMechanic'),`<bdi>${esc(j.mechanic)}</bdi>`):''}
      ${acct?kv(t('wsLblAccount'),`<button type="button" class="ca-link" data-on-click="${_on("showEditCustomerModal",acct.id)}">${esc(acct.name||acct.email||acct.id)}</button>`):''}
    </div>
    ${line(t('wsLblParts'),parts)}
    ${_wsUsedLine(j)}
    ${j.lane==='pickup'?line(t('wsLblAddress'),esc(j.pickup_address||'')):''}
    ${line(t('wsLblNotes'),esc(j.notes||''))}
    ${line(t('wsLblStaffNotes'),esc(j.staff_notes||''),'ws-staff-note')}
    ${_jobActs('ws:'+id,{title:_wsRef(j)+' '+j.name,go:can?flow[0]:'',tel:_jobTel(j.phone,j.customer_id,'ws:'+id),
      wa:`<button type="button" class="ca-ic ca-chat ws-msg" title="WhatsApp" aria-label="${esc(t('wsMsgBtn'))}" data-on-click="${_on('_wsMsgOpen',id)}">${_artIcon('whatsapp',16)}</button>`,
      rest:more+(can?flow[1]+B('ws-edit','wsEditBtn',['_wsEdit',id]):'')+`<button type="button" class="btn-secondary btn-sm ws-hist-btn" data-on-click="${_on("_wsHist",id)}">${t(open?'wsHideHistoryBtn':'wsHistoryBtn')}</button>`})}
    ${open?_wsHistHtml(j):''}
  </div>`;
}
function _wsShown(){
  const W=_ws(),f=W.filter;
  let rows=W.jobs.filter(j=>f==='all'||(WS_GROUPS[f]||[]).includes(j.status));
  if((W.q||'').trim())rows=rows.filter(j=>_wsHit(j,W.q));
  return _wsSorted(rows,f);
}
function _wsListHtml(){const W=_ws();if(W.filter==='reports')return _brListHtml();if(W.filter==='check')return _cxkListHtml();return _wsShown().map(_wsRow).join('')||_emptyState(t(W.q&&W.q.trim()?'wsNoMatch':'wsEmpty'));}
// ── Bike reports (new features build F15, 2026-11-13) ────────────────────────────────────────────
// A rider's report of a fault on the bike of their booking (bike_report, migration 20261114081500), shown in this list
// behind one more pill: bike, rider, booking, fault, note, time, open or resolved. Open ones lead. Staff who may change
// the Workshop mark one resolved or open it again; the database dates it. The rider is the booking's (or the account's),
// as this device already holds them: the report keeps no name. The rail's badge counts the open ones with the new
// requests. Before the migration the table is not there: no pill, and it is not asked again until the page is opened anew.
// _brLoad is an entry point of the staff half (STAFF_ENTRY): _wsLoad and _wsPoll, which every rider's page carries, call it.
const BR_COLS='id,created_at,bike_id,booking_id,customer_id,session_id,fault,note,status,resolved_at,resolved_by,updated_at';
function _brCols(){const W=_ws();return BR_COLS+(W.brNoTy?'':',bike_type,bike_size')+(W.brNoCl?'':',claimed_by,claimed_at');} // the bike's type and size, kept when it has no number (20261227160000), and who is on it (20261231171000)
const BR_FAULT_KEY={brakes:'brFBrakes',gears:'brFGears',tyre:'brFTyre',chain:'brFChain',saddle:'brFSaddle',lights:'brFLights',small:'brFSmall',big:'brFBig',other:'brFOther'};
// The open ones, kept with their words for the rail's badge (_wsTabLabel is in every rider's page: it only reads them).
function _brCount(){const W=_ws(),n=(W.br||[]).filter(r=>r.status==='open').length;W.brN=n;W.brT=n?t('brOpenN').replace('{0}',n):'';return n;}
// Every open report, and the resolved ones of the last 90 days.
async function _brLoad(){
  const W=_ws();if(W.brBusy||W.brOff||!sb)return;W.brBusy=true;
  const sig=()=>W.br?W.br.map(r=>r.id+'@'+r.updated_at).join():null,was=sig();
  let r;try{r=await _pagedAll(()=>sb.from('bike_reports').select(_brCols()+(W.brNoPh?'':',photo')).or('status.eq.open,created_at.gte.'+new Date(Date.now()-7776e6).toISOString()).order('created_at',{ascending:false}).order('id'));}catch(e){r={error:e};}
  if(r.error&&String(r.error.code)==='42703'&&!W.brNoCl){W.brNoCl=true;W.brBusy=false;return _brLoad();} // nobody's name on a report yet (before 20261231171000)
  if(r.error&&String(r.error.code)==='42703'&&!W.brNoTy){W.brNoTy=true;W.brBusy=false;return _brLoad();} // no type and size yet (before 20261227160000)
  if(r.error&&String(r.error.code)==='42703'&&!W.brNoPh){W.brNoPh=true;W.brBusy=false;return _brLoad();} // no photo column yet (before 20261208237000)
  W.brBusy=false;
  if(r.error){if(/^(PGRST205|42P01)$/.test(String(r.error.code||'')))W.brOff=true;return;}
  W.br=r.data||[];_brCount();
  if(was===sig())return;
  _wsTabLabelSync();
  if(S.view!=='staff'||S.staffTab!=='workshop'||!W.jobs)return;
  const a=document.activeElement;
  renderWorkshop(!!(a&&a.id==='ws-search-input'));
}
// How each reported bike went out: the picture taken at its hand-out, where there is one (bike_assignments.out_photo).
async function _brOutLoad(){
  const W=_ws(),O=W.brOut||(W.brOut={}),ids=[...new Set((W.br||[]).filter(r=>r.booking_id&&!(r.booking_id in O)).map(r=>r.booking_id))].slice(0,100);
  if(!ids.length||S._outV===false)return;
  let r;try{r=await sb.from('bike_assignments').select('booking_id,bike_id,out_photo').in('booking_id',ids).not('out_photo','is',null);}catch(e){r={error:e};}
  if(r.error){if(_flxAbsent(r.error))S._outV=false;return;}
  ids.forEach(id=>{O[id]={};});(r.data||[]).forEach(x=>{if(/^https:\/\//.test(x.out_photo||''))O[x.booking_id][x.bike_id]=x.out_photo;});
  if((r.data||[]).length&&S.view==='staff'&&S.staffTab==='workshop'&&W.jobs){const a=document.activeElement;renderWorkshop(!!(a&&a.id==='ws-search-input'));}
}
function _brOut(r){const o=_ws().brOut,u=o&&r.booking_id&&o[r.booking_id]&&o[r.booking_id][r.bike_id];return u?_outA(u):'';}
function _brFault(r){return t(BR_FAULT_KEY[r.fault]||'brFOther');}
function _brBike(r){const b=bikeById(r.bike_id);return b?b.name:String(r.bike_id||'')||_brTy(r);}
function _brTy(r){return r.bike_type?[typeLabel(r.bike_type),r.bike_size?sizeName(r.bike_size):''].filter(Boolean).join(' '):'';}
// The same fault on the same type and size, two times or more in the reports read here (the open ones and the last 90 days).
function _brSumHtml(){
  const m=new Map();((_ws().br)||[]).forEach(r=>{const y=_brTy(r);if(!y||r.fault==='other')return;const k=_brFault(r)+' · '+y;m.set(k,(m.get(k)||0)+1);});
  const L=[...m].filter(x=>x[1]>1).sort((a,b)=>b[1]-a[1]).slice(0,8);
  return L.length?`<div class="wsr-sum"><h2 class="form-title">${esc(t('brSumT'))}</h2><ul>${L.map(([k,n])=>`<li><span>${esc(k)}</span> <b>${n}</b></li>`).join('')}</ul></div>`:'';
}
// The rider: the booking's, else the account's.
function _brWho(r){const e=r.booking_id?_qGet(r.booking_id):null;if(e)return e.name||'';const c=r.customer_id?(S.customers||[]).find(x=>x.id===r.customer_id):null;return c?c.name||'':'';}
function _brPill(){const W=_ws(),on=W.filter==='reports';return W.br?`<button type="button" class="filter-pill${on?' active':''}" aria-pressed="${on}" data-ws-filter="reports" data-on-click="${_on("_wsSetFilter",'reports')}">${t('brTitle')}${_cnt(_brCount())}</button>`:'';}
// The order (2026-12-31): the open ones whose type and size the next ride is short of, then the other open ones, the oldest
// first in both; the resolved ones follow, the latest first.
function _brShown(){
  const W=_ws(),s=String(W.q||'').trim().toLowerCase(),N=W.brNx=_brNext(),rk=r=>r.status!=='open'?2:_brNeeded(r,N)?0:1,ms=r=>Date.parse(r.created_at)||0;
  return(W.br||[]).filter(r=>!s||_sxHit([_brBike(r),_brWho(r),_brFault(r),r.note,r.status==='open'?r.claimed_by:''],s)).map(r=>[rk(r),ms(r),r])
    .sort((a,b)=>a[0]-b[0]||(a[0]===2?b[1]-a[1]||b[2].id-a[2].id:a[1]-b[1]||a[2].id-b[2].id)).map(x=>x[2]);
}
// The next ride with riders on it, and the types and sizes it is short of: the bike prep sheet's own count (_n6cPrepData).
function _brNext(){
  const L=(S.sessions||[]).filter(s=>_sessLive(s)&&_needsBike(s)&&!_sessEnded(s)).sort(_sessOrder).slice(0,6);
  for(const s of L){const D={..._n6cPrepData(s.id),fleet:(S.bikes||[]).length>0};if(!D.n)continue; // every bike off the road is short too
    const short=new Set(Object.keys(D.need).filter(k=>{const i=k.lastIndexOf('|');return _n6cShort(D,k.slice(0,i),k.slice(i+1));}));
    return{s,short};}
  return null;
}
// A complaint about the size is not a repair: mending it brings no bike back. A carbon Road bike also stands for Road Carbon,
// a gravel bike for Gravel, as on the prep sheet.
function _brNeeded(r,N){
  if(!N||!N.short.size||r.status!=='open'||r.fault==='small'||r.fault==='big')return false;
  const b=bikeById(r.bike_id);if(b&&b.status==='retired')return false;
  const ty=b?_bkSlotType(b):r.bike_type,z=ty==='Kids'?'Kids':b?b.size:r.bike_size;if(!ty||!z)return false;
  return N.short.has(ty+'|'+z)||(!!b&&(b.type==='Gravel'&&N.short.has('Gravel|'+z)||ty===PREMIUM_TIERS['Road Carbon']&&/carbon/i.test(b.frame_type||'')&&N.short.has('Road Carbon|'+z)));
}
function _brNeedL(N){const d=String(N.s.session_date||N.s.id).slice(0,10);return d===todayStr()&&_soStart(N.s)>='16:00'?t('brNeedTonight'):t('brNeedOn').replace('{0}',_dayWord(d)||shortDate(d));}
function _brListHtml(){const W=_ws();_brOutLoad();return(W.q&&W.q.trim()?'':_brSumHtml())+(_brShown().map(_brRow).join('')||_emptyState(t(W.q&&W.q.trim()?'wsNoMatch':'brEmpty')));}
function _brRow(r){
  const open=r.status==='open',e=r.booking_id?_qGet(r.booking_id):null,s=_sessGet(e?e.sessionId:r.session_id),who=_brWho(r),cid=(e&&e.customerId)||r.customer_id;
  const kv=(k,v)=>v?`<div class="ca-kv"><span>${k}</span><b>${v}</b></div>`:'';
  const day=e?e.sessionDate:s?(s.session_date||s.id):'',N=_ws().brNx,mine=open&&!!r.claimed_by&&r.claimed_by===_opName();
  const when=[esc(t('wsSentOn').replace('{0}',fmtStamp(r.created_at)))];
  if(!open&&r.resolved_at)when.push(esc(t('brResolvedOn').replace('{0}',fmtStamp(r.resolved_at)))+(r.resolved_by?' '+esc(t('flgBy').replace('{0}',r.resolved_by)):''));
  return`<div class="ca-row ws-row wsr-row" data-br-id="${esc(r.id)}" data-status="${esc(r.status)}">
    <div class="ca-head">
      <div class="ws-grow"><div class="ca-name"><bdi>${esc(_brBike(r))}</bdi> · ${esc(_brFault(r))}</div><div class="ca-when">${when.join(' · ')}</div></div>
      ${open&&_brNeeded(r,N)?`<span class="brn-need">${esc(_brNeedL(N))}</span>`:''}
      <span class="ca-status ${open?'ws-c-orange':'ws-c-muted'}"><span class="ca-dot ${open?'ws-bg-orange':'ws-bg-muted'}"></span>${t(open?'brOpen':'brResolved')}</span>
    </div>
    <div class="ca-grid">
      ${kv(t('colRider'),who?(cid&&(S.customers||[]).some(x=>x.id===cid)?`<button type="button" class="ca-link" data-on-click="${_on("showEditCustomerModal",cid)}">${esc(who)}</button>`:`<bdi>${esc(who)}</bdi>`):'')}
      ${kv(t('brLblBooking'),[e&&e.queueNum?`<bdi dir="ltr">#${esc(e.queueNum)}</bdi>`:'',day?esc(shortDate(String(day).slice(0,10))):''].filter(Boolean).join(' · '))}
    </div>
    ${r.note?`<div class="ws-line"><span>${t('brLblNote')}</span>${esc(r.note)}</div>`:''}
    ${open&&r.claimed_by?`<div class="ws-line brn-on"><b>${esc(t('brOnIt')).replace('{0}',()=>`<bdi>${esc(r.claimed_by)}</bdi>`).replace('{1}',()=>esc(fmtStamp(r.claimed_at)))}</b></div>`:''}
    ${_brOut(r)}${/^https:\/\//.test(r.photo||'')?`<a class="wsr-ph" ${_sphA(r.photo,'href')} target="_blank" rel="noopener noreferrer"><img ${_sphA(r.photo,'src')} alt="${esc(t('retPhotoAlt'))}" class="flx-rt-thumb" loading="lazy"></a>`:''}
    ${_editOk('workshop')?`<div class="ca-actions"><button type="button" class="${open?'btn-primary':'btn-secondary'} btn-sm br-set" data-on-click="${open?_on("_brFix",r.id):_on("_brSet",r.id,'open')}">${t(!open?'wsReopenBtn':_brMends(r)?'brFixedBtn':'brResolveBtn')}</button>${open&&!_ws().brNoCl&&_opName()?`<button type="button" class="btn-secondary btn-sm brn-claim" data-on-click="${_on("_brClaim",r.id,!mine)}">${t(mine?'brLetGo':'brClaimBtn')}</button>`:''}</div>`:''}
  </div>`;
}
// Fixed (2026-12-31): a fault on a bike of the fleet opens the bike's repair log, which writes the repair, puts the bike back
// and closes the report in one save (_svcOpen). A complaint about the size, and a report whose bike is not known, is closed here.
function _brMends(r){return r.fault!=='small'&&r.fault!=='big'&&getBikes().some(b=>b.id===r.bike_id);}
function _brFix(id){const r=(_ws().br||[]).find(x=>String(x.id)===String(id));if(!r)return;return _brMends(r)?_svcOpen(r.bike_id,r.id):_brSet(id,'resolved');}
// "I'm on it": the operator's name on the report, the time put on it by the database, for everyone to see. It lands only on
// the report as this device last saw it: with another name on it meanwhile, that name is shown and nothing is written over.
// It never touches the bike.
async function _brClaim(id,on){
  const W=_ws(),r=(W.br||[]).find(x=>String(x.id)===String(id)),me=_opName();if(!r||r.status!=='open'||W.brSaving||!me)return;
  const was=r.claimed_by||null;if(on===(was===me))return;
  if(on&&was&&!await askConfirm({title:t('brTakeOver').replace('{0}',was),body:esc(_brBike(r)+' · '+_brFault(r)),confirmLabel:t('brClaimBtn'),confirmClass:'btn-primary'}))return;
  if(W.brSaving)return;W.brSaving=true;
  let res;try{let q=sb.from('bike_reports').update({claimed_by:on?me:null}).eq('id',r.id).eq('status','open');q=was?q.eq('claimed_by',was):q.is('claimed_by',null);res=await q.select(_brCols());}catch(e){res={error:e};}
  W.brSaving=false;
  if(_writeErr(res,'bike report',()=>_brClaim(id,on)))return;
  const row=Array.isArray(res.data)?res.data[0]:null;
  if(!row){
    let f;try{f=await sb.from('bike_reports').select(_brCols()).eq('id',r.id).limit(1);}catch(e){f={error:e};}
    const now=f&&!f.error&&f.data&&f.data[0];if(now)Object.assign(r,now);else _brLoad();
    toast(now&&now.status==='open'&&now.claimed_by?t('brOnIt').replace('{0}',now.claimed_by).replace('{1}',fmtStamp(now.claimed_at)):t('wsSaveErr'),'warning');
  }else{Object.assign(r,row);logAction(_lgw(()=>(on?t('brOnIt').replace('{0}',me).replace('{1}',_brBike(r)):t('brLetGo')+' · '+_brBike(r))+' · '+_brFault(r)));}
  _brCount();_wsTabLabelSync();renderWorkshop();
}
// Resolved, or open again: signed with the operator's name, dated by the database, read back.
async function _brSet(id,st){
  const W=_ws(),r=(W.br||[]).find(x=>String(x.id)===String(id));if(!r||r.status===st||W.brSaving)return;
  W.brSaving=true;
  let res;try{res=await sb.from('bike_reports').update({status:st,resolved_by:st==='resolved'?(_opName()||null):null}).eq('id',r.id).select(_brCols());}catch(e){res={error:e};}
  W.brSaving=false;
  if(_writeErr(res,'bike report'))return;
  const row=Array.isArray(res.data)?res.data[0]:null;
  if(!row){toast(t('wsSaveErr'),'error');_brLoad();return;}
  Object.assign(r,row);_brCount();
  logAction(_lgw(()=>t('wsMovedToast').replace('{0}',t('brTitle')+' · '+_brBike(r)).replace('{1}',t(st==='resolved'?'brResolved':'brOpen'))));
  _wsTabLabelSync();renderWorkshop();
}
// Several at once (staff round s10, item 30): Close N jobs (each to Completed, on the version read here: one another device
// changed meanwhile is left as it is) and Assign N jobs (one mechanic for them all). Each job keeps its own log line.
async function _wsBulkClose(ids){
  const js=ids.map(_wsFind).filter(j=>j&&j.status!=='completed'&&j.status!=='cancelled'),l=_tnk('wsBulkClose',js.length).replace('{0}',js.length);
  if(!js.length||!await askConfirm({title:l,body:esc(js.map(_wsRef).join(', ')),confirmLabel:l,confirmClass:'btn-primary'}))return;
  _wsBulkRun(js,()=>({status:'completed'}),j=>_lgw(()=>t('wsMovedToast').replace('{0}',_wsRef(j)).replace('{1}',_wsStage('completed'))));
}
function _wsBulkMech(ids){
  const l=_tnk('wsBulkAssign',ids.length).replace('{0}',ids.length);
  _wsDlg(l,'',`<div class="form-group"><label for="ws-me">${t('svcMechanic')}</label><input id="ws-me" type="text" maxlength="120" list="ws-me-list"><datalist id="ws-me-list">${(S.teamMembers||[]).map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on("_wsBulkMechSave",ids)}">${esc(l)}</button>`);
}
function _wsBulkMechSave(ids){
  const v=_nameClean(_wsVal('ws-me')).slice(0,120)||null;closeConfirm();
  _wsBulkRun(ids.map(_wsFind).filter(j=>j&&(j.mechanic||null)!==v),()=>({mechanic:v}),j=>_lgw(()=>t('wsMechSaved').replace('{0}',_wsRef(j)).replace('{1}',v||'—')));
}
async function _wsBulkRun(js,patch,msg){
  let bad=0;for(const j of js)if(await _wsSave(j,patch(j),msg(j),j.updated_at)!==true)bad++;
  if(bad){toast(t('caBulkFailed').replace('{0}',bad),'error');_wsLoad();}
  const s=_lsSel('ws');if(s)s.clear();renderWorkshop();
}
function _wsCsv(){
  const L=_wsShown();if(!L.length){toast(t('wsEmpty'),'warning');return;}
  _downloadCsv('workshop_jobs.csv',[['#',t('colStatus'),t('nameLabel'),t('wsLblPhone'),t('wsLblService'),t('wsLblHow'),t('wsLblBooked'),t('wsLblBike'),t('wsLblEstimate'),t('wsLblPrice'),t('svcMechanic'),t('colDate'),t('wsLblNotes')],
    ...L.map(j=>[_wsRef(j),_wsStage(j.status),j.name,j.phone,j.service_label||j.service,j.lane,j.scheduled_for?fmtStamp(j.scheduled_for):'',j.bike,j.price_quoted,j.price_final,j.mechanic,fmtStamp(j.created_at),j.notes])],t('wsTitle'));
}
function _wsSetFilter(k){_ws().filter=k;renderWorkshop();}
function _wsSearch(v){_ws().q=v||'';_debRender('ws',()=>renderWorkshop(true));}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderWorkshop_1(event,el){_ws().err=false;_wsLoad();renderWorkshop()}
function renderWorkshop(listOnly){
  const el=document.getElementById('tab-workshop');if(!el)return;
  const W=_ws();_stLoad('workshop');
  if(listOnly&&W.jobs){const l=document.getElementById('ws-list');if(l){l.innerHTML=_wsListHtml();return;}}
  // the section's own title above its card, as every section opens (2026-10-27; it was the card's heading)
  const head=`<h1 class="page-title">${t('wsTitle')}</h1>`;
  if(!W.jobs){
    let body;
    if(W.missing)body=_emptyState(t('wsNotSetUp'),{cls:'ws-not-set-up'});
    else if(W.err&&!W.busy)body=_loadErr(t('wsLoadErr'),_on("_on_renderWorkshop_1",_EV,_EL),{btnCls:'ws-retry'});
    else{if(!W.busy)_wsLoad();body=skeletonList();}
    el.innerHTML=`${head}<div class="form-section ws-mt0">${body}</div>`;
    return;
  }
  // A minute old: asked whether anything changed (the head-count probe the 30-second poll uses), never read whole on a
  // repaint (staff round s10, item 39); a change the probe finds reads the list again.
  if(!W.busy&&Date.now()-Math.max(W.at||0,W.pAt||0)>60000){W.pAt=Date.now();_wsPoll(false);}
  if(W.filter!=='all'&&!WS_GROUPS[W.filter]&&!(W.filter==='reports'&&W.br)&&W.filter!=='check')W.filter='new';
  const rep=W.filter==='reports'||W.filter==='check'; // the bike reports (F15): their own rows, no Select and no Export
  const n=k=>k==='all'?W.jobs.length:W.jobs.filter(j=>WS_GROUPS[k].includes(j.status)).length;
  const pill=(k,label)=>`<button type="button" class="filter-pill${W.filter===k?' active':''}" aria-pressed="${(W.filter===k)?'true':'false'}" data-ws-filter="${k}" data-on-click="${_on("_wsSetFilter",k)}">${label}${_cnt(n(k))}</button>`;
  el.innerHTML=`${head}<div class="form-section ws-mt0">
    <div class="filter-bar">${listToolbar({key:'ws',q:{v:W.q,fn:_on("_wsSearch",_P("value")),ph:t('wsSearch'),id:'ws-search-input'},
      pills:pill('new',t('wsFNew'))+pill('booked',t('wsFBooked'))+pill('shop',t('wsFShop'))+pill('ready',t('wsFReady'))+pill('done',t('wsFDone'))+pill('all',t('filterAll'))+_brPill()+_cxkPill(),
      views:'workshop',csv:rep?null:_on("_wsCsv"),extra:`<button type="button" class="btn-secondary btn-sm ws-rep-btn" data-on-click="${_on("_wsReport")}">${t('wsRepBtn')}</button>`,
      sel:_editOk('workshop')&&!rep?{ids:_wsShown().map(j=>j.id),acts:(n,ids)=>`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("_wsBulkClose",ids)}">${esc(_tnk('wsBulkClose',n).replace('{0}',n))}</button>${W.noX?'':`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_wsBulkMech",ids)}">${esc(_tnk('wsBulkAssign',n).replace('{0}',n))}</button>`}`}:null})}</div>
    <div class="ca-list" id="ws-list">${_wsListHtml()}</div>
  </div>`;
}
// Every change goes through here: signed with the operator's name (the database signs a change
// that names nobody with the account's email), read back, and repainted.
// at: the job's updated_at the patch was worked out from. Given, the write lands only on that version, and 'stale'
// comes back when another device changed the job since (the caller reads it again and works it out anew).
async function _wsSave(j,patch,okMsg,at,retry){
  // A save sent while another is in flight waits for it: it returned at once, after its dialog had closed,
  // and the edit was lost without a word (bug hunt 2026-10-28). _wp is a real promise, so awaiting it never sends again.
  const W=_ws();while(W.working){try{await W._wp;}catch(_){}}
  W.working=true;
  let res;
  let _wpDone;W._wp=new Promise(r=>{_wpDone=r;}); // what a save sent meanwhile waits on (bug hunt 2026-10-28)
  try{let q=sb.from('workshop_jobs').update({...patch,updated_by:_opName()||null}).eq('id',j.id);if(at)q=q.eq('updated_at',at);res=await q.select(_wsCols());}catch(e){res={error:e};}
  W.working=false;_wpDone();
  // another device's receipt already on the job (the database refuses to write over it, bug hunt 2026-12-09 app58-2)
  if(res&&res.error&&/PAID_ALREADY/.test(String(res.error.message||''))){toast(t('lnfGone'),'warning');_wsLoad();return false;}
  if(_writeErr(res,'workshop save',retry)){_wsLoad();return false;}
  const row=Array.isArray(res.data)?res.data[0]:null;
  if(!row&&at)return'stale';
  if(!row){
    toast(t('wsSaveErr'),'error');
    try{_logError('workshop save: no row','workshop',true);}catch(_){}
    _wsLoad();return false;
  }
  Object.assign(j,row);
  delete W.events[j.id]; // the history grew: read again when opened
  // An open History panel reads it again now (bug hunt 2026-11-11, app39-1): it stayed grey loading bars for good.
  if(W.hist[j.id])_wsHistLoad(j.id);
  if(okMsg){logAction(okMsg);toast(okMsg,'success');}
  _wsTabLabelSync();renderWorkshop();
  return true;
}
// A stage worked out from this device's copy lands only on that version (bug hunt 2026-12-09): a copy up to 30 s old
// brought back a job another device had cancelled or completed. Changed since: said, read again, no message opened.
function _wsStaleSaid(ok){if(ok!=='stale')return ok;toast(t('wsSaveErr'),'error');_wsLoad();return false;}
async function _wsMove(id,status){
  const j=_wsFind(id);if(!j||j.status===status)return;
  _wsStaleSaid(await _wsSave(j,{status},_lgw(()=>t('wsMovedToast').replace('{0}',_wsRef(j)).replace('{1}',_wsStage(status))),j.updated_at||null));
}
async function _wsReopen(id){
  const j=_wsFind(id);if(!j)return;
  const to=j.scheduled_for?'confirmed':'new';
  _wsStaleSaid(await _wsSave(j,{status:to},_lgw(()=>t('wsMovedToast').replace('{0}',_wsRef(j)).replace('{1}',_wsStage(to))),j.updated_at||null));
}
async function _wsCancel(id){
  const j=_wsFind(id);if(!j)return;
  const ok=await askConfirm({title:t('wsCancelTitle').replace('{0}',_wsRef(j)),body:esc(t('wsCancelBody')),confirmLabel:t('wsCancelBtn'),confirmClass:'btn-red'});
  if(!ok)return;
  if(_wsStaleSaid(await _wsSave(j,{status:'cancelled'},_lgw(()=>t('wsMovedToast').replace('{0}',_wsRef(j)).replace('{1}',_wsStage('cancelled'))),j.updated_at||null))===true)_wsMsgOpen(j.id);
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__wsDlg_1(event,el){if(event.target===el)closeConfirm()}
function _wsDlg(title,sub,fields,actions){
  const host=document.getElementById('confirm-modal');if(!host)return;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on__wsDlg_1",_EV,_EL)}">
    <div class="modal-box ws-dlg" role="dialog" aria-modal="true" aria-labelledby="ws-dlg-title">
      <div class="ca-msg-head"><div class="modal-title ws-m0" id="ws-dlg-title">${esc(title)}</div><button type="button" class="ca-x x-close" data-on-click="${_on("closeConfirm")}" aria-label="${t('closeBtn')}">&times;</button></div>
      ${sub?`<div class="ca-msg-sub">${sub}</div>`:''}
      ${fields}
      <div id="ws-dlg-err" class="ws-err" role="alert"></div>
      <div class="ws-dlg-actions">${actions}</div>
    </div></div>`;
  setTimeout(()=>{if(host.contains(document.activeElement))return; // a person already in a field keeps it
    const i=host.querySelector('.ws-dlg input,.ws-dlg select,.ws-dlg textarea');if(i)i.focus();},30);
}
function _wsDlgErr(key){const e=document.getElementById('ws-dlg-err');if(e)e.textContent=t(key);}
function _wsVal(id){const e=document.getElementById(id);return e?String(e.value||'').trim():'';}
function _wsWhenFields(d,tm){
  return`<div class="form-row ws-dlg-row">
    <div class="form-group"><label for="ws-d">${t('wsDate')}</label><input type="date" id="ws-d" value="${esc(d)}"></div>
    <div class="form-group"><label for="ws-t">${t('wsTime')}</label><input type="time" id="ws-t" value="${esc(tm)}"></div>
  </div>`;
}
// A price typed in a dialog: empty is none, otherwise 0 to 100,000. undefined when it is not valid.
function _wsPriceIn(raw){
  if(raw==='')return null;
  const n=Number(_asciiDigits(raw).replace(/,/g,''));
  return isFinite(n)&&n>=0&&n<=100000?Math.round(n*100)/100:undefined;
}
function _wsSchedule(id){
  const j=_wsFind(id);if(!j)return;
  const cur=j.scheduled_for?_wsLocal(j.scheduled_for):null;
  const isNew=j.status==='new';
  _wsDlg(t(isNew?'wsSchedTitle':'wsReschedTitle').replace('{0}',_wsRef(j)),
    `${esc(j.name)} · ${esc(j.service_label||j.service)}<br>${esc(t('wsLblAsked'))}: ${_wsAsked(j)}`,
    _wsWhenFields(cur?cur.date:(j.preferred_date||todayStr()),cur?cur.time:(j.preferred_time||'')),
    `<button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on("_wsScheduleSave",j.id)}">${t(isNew?'wsSchedSave':'wsReschedSave')}</button>`);
}
async function _wsScheduleSave(id){
  const j=_wsFind(id);if(!j)return;
  const d=_wsVal('ws-d'),tm=_wsVal('ws-t');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!/^\d{2}:\d{2}$/.test(tm))return _wsDlgErr('wsSchedErr');
  const iso=`${d}T${tm}:00+03:00`; // Riyadh keeps no summer time
  closeConfirm();
  const patch=j.status==='new'?{scheduled_for:iso,status:'confirmed'}:{scheduled_for:iso};
  if(_wsStaleSaid(await _wsSave(j,patch,_lgw(()=>t('wsBookedToast').replace('{0}',_wsRef(j)).replace('{1}',fmtStamp(iso))),j.updated_at||null))===true)_wsMsgOpen(j.id);
}
function _wsReady(id){
  const j=_wsFind(id);if(!j)return;
  // No price set yet: the estimate, for staff to keep or change (the user, 2026-12-25). It came with the visitor's request, so it is
  // the job's price only once saved here: the base stays the job's own, and an estimate left as shown is saved as a typed one.
  // Not where parts from stock with a price were added: the estimate knows nothing of them, and they would go out for nothing.
  const own=j.price_final!=null?j.price_final:'',extra=(Array.isArray(j.parts_used)?j.parts_used:[]).some(p=>Number(p&&p.price)>0),v=own!==''?own:!extra&&Number(j.price_quoted)>0?j.price_quoted:'';
  S._wsDlgBase={k:'ready',id:j.id,price:String(own)}; // the price shown, to tell a typed one from the job's own
  _wsDlg(t('wsReadyTitle').replace('{0}',_wsRef(j)),esc(t('wsReadyBody')),
    `${_wsUsedLine(j)}<div class="form-group"><label for="ws-p">${t('wsLblPrice')}</label><input type="text" data-num id="ws-p" inputmode="decimal" min="0" max="100000" step="0.01" value="${esc(v)}"></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on("_wsReadySave",j.id)}">${t('wsReadySave')}</button>`);
}
async function _wsReadySave(id){
  const j=_wsFind(id);if(!j)return;
  const price=_wsPriceIn(_wsVal('ws-p'));
  if(price===undefined)return _wsDlgErr('wsPriceErr');
  // A price left as shown is the job's own price when it is saved (bug hunt 2026-11-18, app42-1): the one shown when the
  // dialog opened was written back, and a part another device added meanwhile lost its price. Written onto the version
  // it was worked out from; changed since, the job is read again (three tries), as a part is added (_wsPartSave).
  const b=S._wsDlgBase,typed=!(b&&b.k==='ready'&&String(b.id)===String(j.id))||_wsPriceIn(b.price)!==price;
  closeConfirm();
  const msg=_lgw(()=>t('wsMovedToast').replace('{0}',_wsRef(j)).replace('{1}',_wsStage('ready')));
  let ok=false;
  for(let k=0;k<3;k++){
    if(k&&!await _wsFresh(j))break;
    const own=j.price_final!=null?j.price_final:'';
    ok=await _wsSave(j,{status:'ready',price_final:typed?price:own===''?null:Number(own)},msg,j.updated_at||null);
    if(ok!=='stale')break;
  }
  if(ok==='stale'){toast(t('wsSaveErr'),'error');_wsLoad();}
  if(ok===true)_wsMsgOpen(j.id);
}

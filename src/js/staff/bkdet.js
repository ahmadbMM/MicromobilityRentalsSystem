// ── Booking details (the user, 2026-12-30: "add the ability to edit all type of details of a booking in all types of
// sessions ... apply this to all fields in all sessions") ── One pop-up on every booking's menu, whatever its state
// (Edit booking opens only while the booking is open; this one also takes a completed, no-show or cancelled one): the
// contact on the booking, and every answer its kind of session keeps that had no staff editor - registered for the race
// (the Defe run, the Riyadh Marathon Build Up Race, the KAUST Triathlon, the T100 race, the AlUla trip), the AlUla
// distance, the KAUST transport's bike and gate access, a partner's shirt answer, a Petromin guest's company, the time a
// circuit rider said they come, the group's name and contact - next to the ones Edit booking has (the Saturday and Friday
// group, Run for Her's distance). Under them, the way to every other editor this booking has (the race and team, the
// villa, the T-shirt, the notes, the price, the emergency contact). Only what staff changed is written, straight to the
// booking's row (staff's own update; none of these columns is guarded against staff), the bus + van pair and a group's
// rows together, and the log says each change.
function _bdxSel(k,lbl,opts){return{k,lbl,opts};}
function _bdxPtnVal(e){const a=e.partnerAsk;return !a||typeof a.shirt_got!=='boolean'?'':a.shirt_got?'has':Q_SHIRTS.includes(String(a.shirt||''))?'need:'+a.shirt:'need';}
// The fields this booking has: [key, ...] in the order drawn. Each reads its value from the booking (get), says the
// columns a new value writes (put), and names itself in the log.
function _bdxFields(e,s){
  const F=[],kind=_rideKind(s),na=['',t('vtColNone')],dash=['','—'];
  const txt=(k,lbl,col,cur,o)=>F.push({k,lbl,cur:cur||'',put:v=>({[col]:v||null}),...o});
  if(_bdxContact(e)){
    F.push({k:'name',lbl:t('nameLabel'),cur:e.name||'',req:true,max:60,clean:v=>_titleCaseName(_nameClean(v)),put:v=>({name:v})});
    F.push({k:'phone',lbl:t('authPhone'),cur:e.phone||'',type:'tel',max:20,clean:v=>_asciiDigits(v).replace(/[^\d+]/g,''),put:v=>({phone:v})});
    F.push({k:'email',lbl:t('emailAddr'),cur:e.email||'',type:'email',max:120,clean:v=>String(v).trim().toLowerCase(),bad:v=>!!v&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),put:v=>({email:v})});
  }
  if(_hasRideGroups(s))F.push({..._bdxSel('rg',t('rgLabel'),[...(e.rideGroup?[]:[dash]),..._rgList(s).map(g=>[g,_rgName(g)])]),cur:e.rideGroup||'',put:v=>({ride_group:v||null})});
  if(kind==='runher')F.push({..._bdxSel('km',t('runKmLabel'),[...(e.runKm?[]:[dash]),...RUN_KMS.map(k=>[String(k),_runKmTxt(k)])]),cur:e.runKm?String(e.runKm):'',put:v=>({run_km:v?Number(v):null})});
  if(_isDefe(s)||_isBu(s)||_isKtri(s)||_isAl(s)||e.raceReg)F.push({..._bdxSel('reg',t('defeRegCol'),[na,['yes',t('defeRegColYes')],['no',t('defeRegColNo')]]),cur:e.raceReg||'',put:v=>({race_reg:v||null,race_reg_at:v?new Date().toISOString():null})});
  if(_isAl(s))F.push({..._bdxSel('al',t('runKmLabel'),[na,...AL_RACES.map(r=>[r[0],_alRaceName(r[0])])]),cur:_alRaceOk(e.alRace)?e.alRace:'',put:v=>({al_race:v||null})});
  if(_isKtbus(s)){
    F.push({..._bdxSel('ktb',t('ktbBikeQ'),[dash,['own',t('ktbBikeOwnS')],['rented',t('ktbBikeRentedS')]]),cur:e.ktBike||'',pair:true,put:v=>({kt_bike:v||null})});
    F.push({..._bdxSel('ktg',t('ktbGateQ'),[na,['y',t('ktbGateYes')],['n',t('ktbGateNo')]]),cur:e.ktGate===true?'y':e.ktGate===false?'n':'',pair:true,put:v=>({kt_gate:v==='y'?true:v==='n'?false:null})});
  }
  if(e.partner)F.push({..._bdxSel('ptn',t('ptnShirtF'),[['',t('ptnShirtNotAsked')],['has',t('ptnShirtHasOpt')],['need',t('ptnShirtNeedOpt')],...Q_SHIRTS.map(z=>['need:'+z,t('ptnShirtNeedSz').replace('{0}',z)])]),cur:_bdxPtnVal(e),
    put:v=>{const o={...(e.partnerAsk||{})};delete o.shirt_got;delete o.shirt;if(v==='has')o.shirt_got=true;else if(v){o.shirt_got=false;if(v.indexOf('need:')===0)o.shirt=v.slice(5);}return{partner_ask:Object.keys(o).length?o:null};}});
  if(e.via!=='company'&&(e.inviteNo||e.via==='invite'||e.inviteCo))txt('co',t('ridersCompany'),'invite_company',e.inviteCo,{max:80,clean:v=>String(v).replace(/\s+/g,' ').trim()});
  if(kind==='jcc'||e.comeTime){const T=[...new Set([..._comeTimes(s,1),...(e.comeTime?[e.comeTime]:[])])].sort();
    if(T.length)F.push({..._bdxSel('come',t('bdxCome'),[dash,...T.map(x=>[x,x])]),cur:e.comeTime||'',put:v=>({come_time:v||null})});}
  if(e.groupId||e.groupName||e.groupContact||e.groupPhone){
    const g={party:true,max:60,clean:v=>String(v).replace(/\s+/g,' ').trim()};
    txt('gn',t('groupNameLabel'),'group_name',e.groupName,g);txt('gc',t('contactNameLabel'),'group_contact',e.groupContact,g);
    txt('gp',t('bdxGrpPhone'),'group_phone',e.groupPhone,{...g,type:'tel',max:20,clean:v=>_asciiDigits(v).replace(/[^\d+]/g,'')});
  }
  return F;
}
// The contact is not drawn for an account that reads masked rows (first names only) or while this booking's personal
// details are hidden on this device: a masked value saved back would replace the real one.
function _bdxContact(e){return !S._piiMin&&_piiShown(e.customerId,e.id);}
// Every other editor the booking has, as [label, run]: opened in place of this pop-up.
function _bdxMore(e,s){
  const id=e.id,open=['waiting','waitlist','active'].includes(e.status),gone=['cancelled','noshow','removed'].includes(e.status),M=[],cid=e.customerId||null;
  const add=(lbl,fn)=>M.push([lbl,fn]);
  if(open)add(t('editBookingTitle'),_isBlood(s)?'_bldEditOpen':'showBookingEditModal');
  if(_isRace(s)){add(t('vlRaceDetails'),'_vlAthleteEdit');
    if(_vlKamin(s))add(t('vkStTitle'),'_vkRegOpen');
    if(!gone&&e.status!=='done'&&['pair','noteam','wait'].includes(_vlStateOf(e)))add(t('vlPairTitle'),'_vlPairOpen');}
  if(_isKtri(s))add(t('ktStEdit'),'_ktStEdit');else if(_isKtbus(s))add(t('ktbStEdit'),'_ktbStEdit');else if(_isAl(s))add(t('alVillaK'),'_alStEdit');
  if(_tszAsk(s)&&cid&&_tszGotOk())add(t('tszEdit'),'_tszSetOpen');
  add(t('deskNoteTitle'),'_deskNoteEdit');
  if(_dntLive(_dntHolder(e)))add(t('dntRider'),'_dntStOpen');
  if(!gone)add(t('editPriceBtn'),'showEditPriceModal');
  if(cid){add(t('emTitle'),'_bdxEm');add(t('custBtn'),'_bdxAcct');}
  return M;
}
function _bdxEm(id){const e=_qGet(id);if(e&&e.customerId)_runEmShow(e.customerId);}
function _bdxAcct(id){const e=_qGet(id);if(e&&e.customerId)showEditCustomerModal(e.customerId);}
function _bdxOpen(id){
  const e=_qGet(id)||getQueue().find(x=>x.id===id);if(!e)return;
  const s=_sessGet(e.sessionId)||_sessDisp(e.sessionId),v={};_bdxFields(e,s).forEach(f=>{v[f.k]=f.cur;});
  S._bdx={id,v,busy:false,err:''};_bdxPaint();
}
function _bdxBack(){S._bdx=null;_vlClose();}
function _bdxSet(k,val){const b=S._bdx;if(!b||b.busy)return;b.v[k]=val;}
function _bdxGo(fn){const b=S._bdx;if(!b||b.busy)return;const id=b.id;_bdxBack();const f=window[fn];if(typeof f==='function')f(id);}
function _bdxPaint(){
  const b=S._bdx;if(!b)return;
  const e=_qGet(b.id)||getQueue().find(x=>x.id===b.id);if(!e){_bdxBack();return;}
  const s=_sessGet(e.sessionId)||_sessDisp(e.sessionId),F=_bdxFields(e,s),can=_editOk('queue'),dis=can&&!b.busy?'':' disabled';
  const fld=f=>{const val=b.v[f.k]??f.cur,idn='bdx-'+f.k;
    return`<div class="form-group bdx-f"><label for="${idn}">${esc(f.lbl)}${f.req?' *':''}</label>${f.opts
      ?`<select id="${idn}" class="filter-select"${dis} data-on-change="${_on("_bdxSet",f.k,_P("value"))}">${(f.opts.some(o=>o[0]===val)?f.opts:[...f.opts,[val,val]]).map(([x,l])=>`<option value="${esc(x)}"${val===x?' selected':''}>${esc(l)}</option>`).join('')}</select>`
      :`<input type="${f.type||'text'}" id="${idn}" class="vl-ae-in"${f.type==='tel'||f.type==='email'?' dir="ltr"':' dir="auto"'} maxlength="${f.max||120}" value="${esc(val)}"${dis} data-on-input="${_on("_bdxSet",f.k,_P("value"))}">`}</div>`;};
  const M=_bdxMore(e,s),h=_vlHost();h.style.display='block';
  h.innerHTML=`<div class="modal-backdrop vl-st-bd" data-on-click="${_on("_on_bdx_bd",_EV,_EL)}"><div class="confirm-box vl-ae-box bdx-box" role="dialog" aria-modal="true" aria-labelledby="bdx-title">
    <div class="cmy-rej-head"><div class="cmy-minw0"><div id="bdx-title" class="chrome-dt">${t('bdxBtn')}</div><div class="vl-st-sub"><bdi>#${e.queueNum||''} ${esc(e.name||'')}</bdi> · ${esc(_evName(s)||'')} · ${esc(shortDate(e.sessionDate||(s&&s.session_date)||e.sessionId))} · ${statusBadgeFor(e)}</div></div>
      <button data-on-click="${_on("_bdxBack")}" aria-label="${t('closeBtn')}" class="chrome-x x-close">&times;</button></div>
    ${F.length?`<div class="bdx-grid">${F.map(fld).join('')}</div>`:''}
    ${b.err?`<div class="pg-net bdx-err" role="alert">${esc(b.err)}</div>`:''}
    ${M.length?`<div class="vl-pr-sec" id="bdx-more-l">${t('bdxMore')}</div><div class="bdx-more" role="group" aria-labelledby="bdx-more-l">${M.map(([l,fn])=>`<button type="button" class="btn-sm btn-secondary"${b.busy?' disabled':''} data-on-click="${_on("_bdxGo",fn)}">${esc(l)}</button>`).join('')}</div>`:''}
    <div class="cmy-rej-act"><button class="btn-secondary" data-on-click="${_on("_bdxBack")}">${t('closeBtn')}</button>
      ${can&&F.length?`<button class="btn-primary cmy-mw110"${b.busy?' disabled':''} data-on-click="${_on("_bdxSave")}">${b.busy?t('pgSaving'):t('saveBtn')}</button>`:''}</div>
  </div></div>`;
}
function _on_bdx_bd(event,el){if(event.target===el&&!(S._bdx&&S._bdx.busy))_bdxBack();}
function _bdxSave(){return _busyRun('bdx',_bdxSaveGo);}
async function _bdxSaveGo(){
  const b=S._bdx;if(!b||b.busy||!_editOk('queue'))return;
  const e=_qGet(b.id)||getQueue().find(x=>x.id===b.id);if(!e){_bdxBack();return;}
  const s=_sessGet(e.sessionId)||_sessDisp(e.sessionId),own={},pair={},party={},said=[];
  for(const f of _bdxFields(e,s)){
    if(!(f.k in b.v))continue;
    const raw=String(b.v[f.k]??'');if(raw===f.cur)continue; // untouched: a name saved before today's rules is not rewritten by them
    const v=f.clean?f.clean(raw):raw;
    if(v===f.cur)continue;
    const el=document.getElementById('bdx-'+f.k);
    if((f.req&&!v)||(f.bad&&f.bad(v))){if(el){_fieldErr(el,t(f.req&&!v?'errFieldRequired':'errEmailBad'));el.focus();}return;}
    const p=f.put(v);Object.assign(own,p);if(f.pair)Object.assign(pair,p);if(f.party)Object.assign(party,p);
    const lab=x=>f.opts?((f.opts.find(o=>o[0]===x)||[])[1]||x||'—'):(x||'—');
    said.push(`${f.lbl}: ${lab(f.cur)} → ${lab(v)}`);
  }
  if(!said.length){_bdxBack();return;}
  b.busy=true;b.err='';_bdxPaint();
  const ids=[e.id];
  let bad=await _wr(sb.from('queue_entries').update(own).eq('id',e.id),'booking details');
  // the other row of a bus + van booking holds the same bike and gate answers; a group's rows the same name and contact
  if(!bad&&Object.keys(pair).length&&e.ktPair){ids.push(e.ktPair);bad=await _wr(sb.from('queue_entries').update(pair).eq('id',e.ktPair),'booking details pair');}
  if(!bad&&Object.keys(party).length&&e.groupId){
    const mates=getQueue().filter(x=>x.groupId===e.groupId&&x.sessionId===e.sessionId&&x.id!==e.id).map(x=>x.id);
    if(mates.length){ids.push(...mates);bad=await _wr(sb.from('queue_entries').update(party).in('id',mates),'booking details group');}
  }
  try{await _reloadRows(ids);}catch(_){}
  if(S._bdx!==b)return;
  b.busy=false;
  if(bad){_bdxPaint();return;}
  logAction(_lgw(()=>`${t('bdxBtn')}: #${e.queueNum??''} ${e.name||''} · ${said.join(' · ')}`),{k:'edit',e:'booking',id:e.id});
  toast(t('vlEdSaved'),'success');renderStaffQueue();_bdxBack();
}

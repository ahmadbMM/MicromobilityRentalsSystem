function _promoLimitsText(c){
  const bits=[];
  if(c.expires_at)bits.push(t('promoUntil').replace('{0}',shortDate(c.expires_at)));
  if(c.max_uses!=null&&c.max_uses!=='')bits.push(`${Number(c.uses)||0}/${c.max_uses}`);
  if(c.customer_id){
    const cu=(S.customers||[]).find(x=>String(x.id)===String(c.customer_id));
    bits.push(cu?esc(_pcCustLabel(cu)):t('promoOneCustomer'));
  }
  _n6rPcScopeText(c).forEach(b=>bits.push(esc(b))); // one session or one kind (2026-11-06, SS18)
  return bits.join(' · ');
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderPromoManager_1(event,el){S._pcCode=el.value}
function _on_renderPromoManager_2(event,el){S._pcKind=el.value}
function _on_renderPromoManager_3(event,el){S._pcValue=el.value}
function _on_renderPromoManager_4(event,el){S._pcType=el.value}
function _on_renderPromoManager_5(event,el){S._pcExpires=el.value}
function _on_renderPromoManager_6(event,el){S._pcMax=el.value}
function _on_renderPromoManager_7(event,el){S._pcCust=el.value}
function renderPromoManager(){
  if(!isAdmin())return'';
  const codes=[...(S.promoCodes||[])].sort((a,b)=>String(a.code).localeCompare(String(b.code)));
  const rows=codes.length?codes.map(c=>{
    const spent=_promoSpent(c);
    return`<tr${c.active&&!spent?'':' class="pc-off"'}${S._pcEditId===c.id?' aria-current="true"':''}>
    <td data-label="${t('promoCodeLabel')}" class="pc-code-td"><button type="button" class="dmo-code" aria-haspopup="dialog" data-on-click="${_on('_dmoPcOpen',c.code)}"><bdi>${esc(c.code)}</bdi></button></td>
    <td data-label="${t('promoValueLabel')}">${c.kind==='flat'?_money(c.value):`${c.value}%`}${c.applies_to?` · ${typeLabel(c.applies_to)}`:''}</td>
    <td data-label="${t('promoLimitsLabel')}" class="pc-lim">${_promoLimitsText(c)||'—'}</td>
    <td data-label="${esc(t('n6rPcUsage'))}" class="pc-lim">${_n6rPcUseCell(c)}</td>
    <td data-label="${t('promoActiveLabel')}"><button class="btn-sm ${c.active&&!spent?'btn-green':'btn-muted'}" data-on-click="${_on("togglePromoActive",c.id)}">${spent?t(_promoExpired(c)?'promoExpiredLabel':'promoUsedUpLabel'):c.active?t('promoActiveLabel'):t('promoInactiveLabel')}</button></td>
    <td class="cell-actions"><div class="actions-cell"><button class="btn-sm" data-on-click="${_on("editPromo",c.id)}">${t('editBtn')}</button><button class="btn-sm btn-red" data-on-click="${_on("delPromo",c.id)}">${t('deleteBtn')}</button></div></td>
  </tr>`;}).join(''):`<tr><td colspan="6" class="pc-none">${t('promoNoCodes')}</td></tr>`;
  return`<div class="pc-wrap">
    <h2 class="page-title pc-title">${t('promoMgrTitle')}</h2>
    <div class="inline-form pc-form">
      <div class="form-row">
        <div class="form-group"><label for="pc-code">${t('promoCodeLabel')}</label><input type="text" id="pc-code" value="${esc(S._pcCode)}" data-on-input="${_on("_on_renderPromoManager_1",_EV,_EL)}" placeholder="SUMMER10" class="pc-upper"${S._pcEditId?' readonly':''}></div>
        <div class="form-group"><label for="pc-kind">${t('promoKindLabel')}</label><select id="pc-kind" data-on-change="${_on("_on_renderPromoManager_2",_EV,_EL)}"><option value="percent"${S._pcKind==='percent'?' selected':''}>${t('promoPercentOpt')}</option><option value="flat"${S._pcKind==='flat'?' selected':''}>${t('promoFlatOpt')}</option></select></div>
        <div class="form-group"><label for="pc-value">${t('promoValueLabel')}</label><input id="pc-value" type="text" data-num inputmode="decimal" min="0" step="0.5" value="${esc(S._pcValue)}" data-on-input="${_on("_on_renderPromoManager_3",_EV,_EL)}"></div>
        <div class="form-group"><label for="pc-type">${t('promoAppliesLabel')}</label><select id="pc-type" data-on-change="${_on("_on_renderPromoManager_4",_EV,_EL)}">
          <option value=""${!S._pcType?' selected':''}>${t('promoAllTypes')}</option>
          ${CUST_TYPES.filter(ty=>ty!=='Any').map(ty=>`<option value="${ty}"${S._pcType===ty?' selected':''}>${typeLabel(ty)}</option>`).join('')}
        </select></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label for="pc-expires">${t('promoExpiresLabel')}</label>
          <input id="pc-expires" type="date" value="${esc(S._pcExpires||'')}" data-on-input="${_on("_on_renderPromoManager_5",_EV,_EL)}"></div>
        <div class="form-group"><label for="pc-max">${t('promoMaxUsesLabel')}</label>
          <input id="pc-max" type="text" data-num inputmode="numeric" min="1" step="1" value="${esc(S._pcMax||'')}" data-on-input="${_on("_on_renderPromoManager_6",_EV,_EL)}" placeholder="${t('promoUnlimited')}"></div>
        <div class="form-group pc-cust-fld"><label for="pc-cust">${t('promoCustomerLabel')}</label>
          <input id="pc-cust" type="text" list="pc-cust-list" data-on-focus="${_on("_dlFill","pc-cust-list")}" value="${esc(S._pcCust||'')}" data-on-input="${_on("_on_renderPromoManager_7",_EV,_EL)}" placeholder="${t('promoAnyone')}">
          <datalist id="pc-cust-list"></datalist></div>
      </div>
      ${_n6rPcFields()}
      ${S._pcEditId?`<div class="actions-cell"><button class="btn-primary" data-on-click="${_on("addPromo")}">${t('saveChangesBtn')}</button><button class="btn-sm" data-on-click="${_on("cancelPromoEdit")}">${t('cancelBtn')}</button></div>`
        :`<button class="btn-primary" data-on-click="${_on("addPromo")}">${t('promoAddBtn')}</button>`}
    </div>
    <div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper"><table class="sess-admin-table"><caption class="sr-only">${t('promoMgrTitle')}</caption><thead><tr>
      <th>${t('promoCodeLabel')}</th><th>${t('promoValueLabel')}</th><th>${t('promoLimitsLabel')}</th><th>${t('n6rPcUsage')}</th><th>${t('promoActiveLabel')}</th><th><span class="sr-only">${t('colActions')}</span></th>
    </tr></thead><tbody>${rows}</tbody></table></div>
  </div>`;
}
// Promo-code changes reflect IMMEDIATELY on live bookings that used the code: unpaid
// waiting/waitlist/active JCC rows carrying this promo_code are repriced from the code's
// CURRENT state — deactivated/deleted or no-longer-matching type → back to the full type
// price; active and matching → the discounted price. Paid rows are never touched (money
// already taken), and the promo_code stays on the row so re-activating a code restores
// its discount. Unrestricted FLAT codes are only ever restored to full price, never
// re-applied per-row (their original discount was spread across the whole booking, which
// can't be reconstructed row-by-row).
// was: the code as it stood before this change (edit, on/off, delete). A row whose price is neither its full fare nor
// what the code gave it, before or now, was priced by hand (staff_set_price, a manager's approval) and is left alone
// (full review 2026-12-22, app37-2). An unrestricted flat code spread its discount over the booking, so its rows
// cannot be told apart and are treated as before, as is a code made again (no was).
async function _syncPromoBookings(code,was){
  const lc=String(code||'').toLowerCase();if(!lc)return 0;
  // Every row below already carries the code, and its use was counted when it was applied: the
  // server re-prices such a row from the code without checking again an expiry or a use limit
  // it has passed since (_enforce_booking_price, 20260925140000), and so does this (2026-10-05).
  // Only a code switched off or deleted, or one for another rider or another type, takes the
  // discount away; it used to go from every rider holding a code once its last use was taken.
  const match=(S.promoCodes||[]).find(c=>c.active&&String(c.code).toLowerCase()===lc)||null;
  const live=getQueue().filter(e=>e.promoCode&&String(e.promoCode).toLowerCase()===lc
    &&['waiting','waitlist','active'].includes(e.status)&&!e.paid&&!_freeSessIds.has(e.sessionId));
  const calls=[],_old=[]; // _old: [row, price before] to put back if the writes are refused
  // The full fare is the one this booking pays, not the type's list price: a Petromin employee's
  // row is 50 on the types that moved, and restoring it to the website fare overcharged them.
  // priceForEntryType reads the Riders list, so load it when a Petromin row is in the batch.
  if(!S.ridersLoaded&&live.some(e=>{const _s=_sessGet(e.sessionId);return _s&&_s.ride_kind==='petromin';})){try{await loadRiders();}catch(_){}}
  live.forEach(e=>{
    const ty=e.typePreference||'Any';
    // An event's row is a seat ('None'): its full fare is the event's price, not a bike's
    // (priceForEntryType has no fare for 'None' and fell back to the default bike price).
    const _seat=_evSeatPrice(_sessGet(e.sessionId));
    const base=_seat!=null?_seat:priceForEntryType(e,ty);
    let price=base;
    const _mine=!match||!match.customer_id||String(match.customer_id)===String(e.customerId||'');
    // A code for one session or one kind (2026-11-06, SS18) gives nothing on another: the server clears it there.
    const _here=!match||((!match.session_id||match.session_id===e.sessionId)&&(!match.ride_kind||_rideKind(_sessGet(e.sessionId))===match.ride_kind));
    if(match&&_mine&&_here&&(!match.applies_to||match.applies_to===ty)){
      if(!match.applies_to&&match.kind==='flat')return; // ambiguous per-row: leave as booked
      const d=match.kind==='flat'?Math.min(Number(match.value),base):base*(Number(match.value)/100);
      price=Math.max(0,Math.round((base-d)*100)/100);
    }
    const _cur=e.price??DEFAULT_PRICE,_near=(a,b)=>Math.abs(Number(a)-Number(b))<0.005;
    if(was&&!(was.active&&!was.applies_to&&was.kind==='flat')){
      const known=[base,price];
      if(was&&was.active&&(!was.customer_id||String(was.customer_id)===String(e.customerId||''))&&(!was.session_id||was.session_id===e.sessionId)
        &&(!was.ride_kind||_rideKind(_sessGet(e.sessionId))===was.ride_kind)&&(!was.applies_to||was.applies_to===ty)){
        const d0=was.kind==='flat'?Math.min(Number(was.value),base):base*(Number(was.value)/100);
        known.push(Math.max(0,Math.round((base-d0)*100)/100));
      }
      if(!known.some(k=>_near(k,_cur)))return; // set by hand: not this code's price to change
    }
    if(_cur!==price){
      _old.push([e,e.price]);
      e.price=price;
      calls.push(sb.from('queue_entries').update({price}).eq('id',e.id));
    }
  });
  if(calls.length){
    // Three at a time (2026-11-06, SS18): the free plan's web layer has ten connections for every device, and a code on
    // forty bookings sent forty at once. A refused batch stops the rest.
    let refused=false;
    for(let i=0;i<calls.length&&!refused;i+=3){const part=await Promise.all(calls.slice(i,i+3));refused=_writeErr(part,'promo sync');}
    if(refused){_old.forEach(([e,p])=>{e.price=p;});await loadDataLight();return 0;}
    toast(t('promoSyncedToast').replace('{0}',calls.length));
    renderStaffQueue();
  }
  return calls.length;
}
// One add at a time (2026-10-07): a second tap while the first insert was on the wire passed the
// same-text check (the list reloads after it) and was refused by the unique index as an error.
function addPromo(){return _busyRun('promoAdd',_addPromo);}
/** The account the "One customer only" field names: '' = anyone, null = refused (toast shown). */
function _pcCustId(){
  if(!(S._pcCust||'').trim())return'';
  const nm=String(S._pcCust).trim().toLowerCase(),cs=S.customers||[];
  // The label from the list first; a bare name only when exactly one account carries it.
  let hits=cs.filter(x=>_pcCustLabel(x).toLowerCase()===nm);
  if(!hits.length)hits=cs.filter(x=>String(x.name||'').trim().toLowerCase()===nm);
  if(!hits.length){toast(t('promoNoSuchCustomer'),'error');return null;}
  if(hits.length>1){toast(t('promoCustAmbiguous'),'error');return null;}
  return hits[0].id;
}
// Editing a code (2026-10-11): the add form fills with the code and saves over it. The text
// itself stays: live bookings carry the code by its text, so a renamed code would quietly take
// their discount away. A new text is a new code.
function editPromo(id){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const c=(S.promoCodes||[]).find(x=>x.id===id);if(!c)return;
  const cu=c.customer_id?(S.customers||[]).find(x=>String(x.id)===String(c.customer_id)):null;
  // A code bound to an account this device does not hold (a deleted rider, the list still loading) says so in the box, as the
  // table does, and stays bound unless the box is changed (bug hunt 2026-11-10): the box was left empty, and Save wrote anyone.
  const _cl=cu?_pcCustLabel(cu):c.customer_id?t('promoOneCustomer'):'';
  Object.assign(S,{_pcEditId:id,_pcCode:c.code,_pcKind:c.kind||'percent',_pcValue:String(c.value??''),_pcType:c.applies_to||'',
    _pcExpires:c.expires_at?String(c.expires_at).slice(0,10):'',_pcMax:c.max_uses!=null?String(c.max_uses):'',_pcCust:_cl,_pcCustWas:_cl,_pcSess:c.session_id||'',_pcRk:c.ride_kind||''});
  renderSessions();
  document.getElementById('pc-value')?.focus();
}
function _pcClear(){S._pcEditId=null;S._pcCode='';S._pcKind='percent';S._pcValue='';S._pcType='';S._pcExpires='';S._pcMax='';S._pcCust='';S._pcCustWas='';S._pcSess='';S._pcRk='';}
function cancelPromoEdit(){_pcClear();renderSessions();}
async function _savePromoEdit(){
  const c=(S.promoCodes||[]).find(x=>x.id===S._pcEditId);
  if(!c){cancelPromoEdit();return;}
  const value=parseFloat(document.getElementById('pc-value')?.value||S._pcValue||'')||0;
  if(value<=0||((S._pcKind||'percent')==='percent'&&value>100)){toast(t('promoInvalidMsg'),'error');return;} // more than 100% off is no discount anyone meant
  // The box as editPromo filled it keeps the account the code is bound to (also two accounts with one name and phone).
  const cust=(c.customer_id&&String(S._pcCust||'').trim()===String(S._pcCustWas||'').trim())?c.customer_id:_pcCustId();if(cust===null)return;
  const n=parseInt(S._pcMax,10);
  // Every field is written, so clearing one (no end date, no limit, anyone) takes the limit off.
  // The use count is the server's and is left alone.
  const upd={kind:S._pcKind||'percent',value,applies_to:S._pcType||null,expires_at:S._pcExpires||null,
    max_uses:n>0?n:null,customer_id:cust||null};
  if('session_id' in c){upd.session_id=S._pcSess||null;upd.ride_kind=S._pcRk||null;} // only where the database has the columns (20261107111000)
  else if(S._pcSess||S._pcRk){toast(t('n6rPcLater'),'info');}
  if(await _wr(sb.from('promo_codes').update(upd).eq('id',c.id),'edit promo code'))return;
  _pcClear();
  await _promoReload();toast(t('promoSavedToast'));renderSessions();
  await _syncPromoBookings(c.code,c); // unpaid live bookings on this code take the new discount
}
async function _addPromo(){
  if(S._pcEditId)return _savePromoEdit();
  const code=(document.getElementById('pc-code')?.value||S._pcCode||'').trim().toUpperCase();
  const value=parseFloat(document.getElementById('pc-value')?.value||S._pcValue||'')||0;
  if(!code||value<=0||((S._pcKind||'percent')==='percent'&&value>100)){toast(t('promoInvalidMsg'),'error');return;}
  // A code is its text: a second row with the same text (in any case) left the booking form and
  // the re-pricing above each picking one of the two (2026-10-05).
  if((S.promoCodes||[]).some(c=>String(c.code||'').toLowerCase()===code.toLowerCase())){toast(t('promoCodeExists'),'error');return;}
  const row={id:uid(),code,kind:S._pcKind||'percent',value,active:true,created_at:new Date().toISOString()};
  if(S._pcType)row.applies_to=S._pcType;
  // Limits (all optional — omitted means the code behaves exactly as codes always have).
  const _lim={};
  if(S._pcExpires)_lim.expires_at=S._pcExpires;
  {const n=parseInt(S._pcMax,10);if(n>0)_lim.max_uses=n;}
  {const cid=_pcCustId();if(cid===null)return;if(cid)_lim.customer_id=cid;}
  Object.assign(row,_lim);
  const _sc={};if(S._pcSess)_sc.session_id=S._pcSess;if(S._pcRk)_sc.ride_kind=S._pcRk; // one session or one kind (2026-11-06, SS18)
  Object.assign(row,_sc);
  let res=await sb.from('promo_codes').insert(row);
  if(res.error&&Object.keys(_sc).length&&/session_id|ride_kind/i.test(res.error.message||'')){
    Object.keys(_sc).forEach(k=>{delete row[k];});
    res=await sb.from('promo_codes').insert(row);
    if(!res.error)toast(t('n6rPcLater'),'warning');
  }
  // Tolerant column: a DB that predates the applies_to migration rejects the key — retry
  // without it so the code still saves (unrestricted), and tell the operator why.
  if(res.error&&row.applies_to&&/applies_to/i.test(res.error.message||'')){
    delete row.applies_to;
    res=await sb.from('promo_codes').insert(row);
    if(!res.error)toast(t('promoTypeMissing'),'warning'); // in the staff member's language, as the limits' notice below (2026-10-05)
  }
  // Same tolerance for the limit columns: on a DB that has not run 20260816120000_promo_limits
  // the code still saves, unlimited, and the operator is told which migration is missing.
  if(res.error&&Object.keys(_lim).length&&/expires_at|max_uses|customer_id|uses/i.test(res.error.message||'')){
    Object.keys(_lim).forEach(k=>{delete row[k];});
    res=await sb.from('promo_codes').insert(row);
    if(!res.error)toast(t('promoLimitsMissing'),'warning');
  }
  if(_writeErr(res,'save promo code'))return;
  _pcClear();
  await _promoReload();toast(t('promoSavedToast'));renderSessions();
  await _syncPromoBookings(code); // a (re)created code immediately reprices live bookings that carry it
}
async function togglePromoActive(id){
  const c=(S.promoCodes||[]).find(x=>x.id===id);if(!c)return;
  if(await _wr(sb.from('promo_codes').update({active:!c.active}).eq('id',id),'promo code on/off'))return;
  await _promoReload();renderSessions();
  await _syncPromoBookings(c.code,c); // activation state reflects immediately on live bookings
}
function delPromo(id){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const c=(S.promoCodes||[]).find(x=>x.id===id);if(!c)return;
  confirmDialog({title:t('deleteBtn'),body:esc(c.code),confirmLabel:t('deleteBtn'),confirmClass:'btn-red',onConfirm:async()=>{
    if(await _wr(sb.from('promo_codes').delete().eq('id',id),'delete promo code'))return;
    if(S._pcEditId===id)_pcClear();
    await _promoReload();renderSessions();
    await _syncPromoBookings(c.code,c); // deleted code: live bookings return to full price
  }});
}

// A session row exactly as the database holds it (allSessions() adds a display field).
function _sessRowSnap(id){const r=_sessGet(id);if(!r)return null;const o={...r};delete o.display;return o;}
// The columns a session edit writes, and so the ones its Undo puts back. Anything else on the
// row (a publish, the queue counter, the fill rule's mark) belongs to whatever changed it since.
// The date's own words are one of them since the editor got its Description box (2026-10-07: Undo left
// the new text on the ride). hide_queue is not: a publish clears it.
// Who can book (gender_only, 2026-10-27) too; a row read before 20261027150000 has no such key, so its Undo names none.
// Lockers offered as well (bug hunt 2026-11-10): the edit writes it, and Undo said done while it stayed as edited.
// The Arabic name, and a called-off night's mark that opening it clears (bug hunt 2026-11-18): Undo left both as edited.
const SESS_EDIT_COLS=['public_at','day','session_date','capacity','status','bike_slots','addons','title','title_ar','cancelled_at','spots','price','meet_url','breakfast_name','breakfast_url','event_kind','needs_approval','ride_kind','paid_ride','open_to_all','required_tag_id','reveal_at','description','gender_only','member_cap','lockers','meet_name','meet_name_ar','meet_lat','meet_lng','ride_status','off_reason','route_slug'];
// The meeting point's name and coordinate and the ride's status too (20261114000100): the editor writes them.
// The members limit too (bug hunt 2026-10-28): the edit writes it, and Undo left a mistyped limit in place.
// The rides the editor sizes by places, not by bikes: the approval rides, and a ticketed event
// (seats, no fleet). An event opened as a bike session read "add bikes" on every save.
// Victory Lap as well (bug hunt 2026-10-28): it is seated like an event, and opened as a bike session it
// showed the fleet picker and every Save was refused with "add bikes". The Arena Heros race the same (2026-10-28).
// Hatha Yoga too (bug hunt 2026-11-18): the seats form makes it with no approval and no bikes, so it opened as a bike
// session with none and every Save was refused with "add bikes".
function _editSeats(s){return _isApprovalRide(s)||!!s&&_kindIs(_rideKind(s),'editSeats');}
function _sessEditCols(row){const o={};SESS_EDIT_COLS.forEach(k=>{if(row&&k in row)o[k]=row[k];});return o;}
// A ride's stock name, in any language this page has loaded. Such a title is not a name staff
// gave the ride: it is the label of whoever saved it, and stored it made a Saturday ride read
// in Arabic to everyone once an Arabic-speaking staffer touched it. Stored as null instead,
// _evName() says it in each viewer's own language.
function _stockEvName(v){
  const x=String(v||'').trim().toLowerCase();if(!x)return false;
  return Object.values(LANG).some(L=>L&&['evSatName','evPetroName','evSwimName','evWorkshopName','evSnd96Name','evEventName','evRunHerName','evYogaName','evJccName','evVlapName','evArenaName','evDefeName','evBloodName','evPaintName','evWedName','evFriName','evTyName','landCommTitle'].some(k=>L[k]&&String(L[k]).trim().toLowerCase()===x));
}
// One save at a time, as addSession (2026-10-05): a second tap on Save while a date move was on the
// wire ran the whole move again, and its 23505 retry put a copy of the ride on '<date>-2'.
function saveSessionEdit(){return _busyRun('sessEdit',_saveSessionEdit);}
// A new date in the editor is asked about before anything is written (the user, 2026-11-15: "whenever i clone a session to a
// new date it changes the same original session to the new date and doesn't create a new one"). Save moved the ride and its
// bookings unasked: on 14 November a Saturday ride and a pool session, bookings and all, were moved a week on that way when a
// copy was meant, and put back by Undo. Move, as before; Clone, the new-session form as Clone fills it
// from this ride, with what was typed here and the new date, the ride itself left as it is; or Cancel, the editor still open.
let _esMvRes=null;
function _esMoveDone(v){const r=_esMvRes;_esMvRes=null;closeConfirm();if(r)r(v);}
function _on__esMove_bg(event,el){if(event.target===el)_esMoveDone(null)}
function _esMoveAsk(sess,newDate){
  return new Promise(res=>{
    if(_esMvRes){const p=_esMvRes;_esMvRes=null;try{p(null);}catch(_){}}
    const m=document.getElementById('confirm-modal');if(!m){res('move');return;}
    _esMvRes=res;
    const n=(_qBySession().get(sess.id)||[]).filter(e=>e.status!=='cancelled'&&e.status!=='removed').length;
    m.style.display='block';
    m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__esMove_bg',_EV,_EL)}"><div class="confirm-box" role="dialog" aria-modal="true" aria-labelledby="es-mv-t">
      <div class="${n?'chrome-dh10':'chrome-dh18'}"><div class="chrome-dt" id="es-mv-t">${esc(t('n6rMoveAsk').replace('{0}',_evName(sess)).replace('{1}',shortDate(_ssDay(sess))).replace('{2}',shortDate(newDate)))}</div></div>
      ${n?`<div class="chrome-dbody">${esc(_tnk('n6rMoveRiders',n).replace('{0}',String(n)))}</div>`:''}
      <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_esMoveDone',null)}">${t('cancelBtn')}</button><button type="button" id="es-mv-copy" class="btn-secondary" data-on-click="${_on('_esMoveDone','copy')}">${t('cloneSessBtn')}</button><button type="button" id="es-mv-move" class="btn-primary" data-on-click="${_on('_esMoveDone','move')}">${t('n6rMoveGo')}</button></div>
    </div></div>`;
    // Closed or drawn over by another dialog without an answer: answered Cancel, as askConfirm does, so Save session is not left held
    const ob=new MutationObserver(()=>{if(document.getElementById('es-mv-t'))return;ob.disconnect();if(_esMvRes===res){_esMvRes=null;res(null);}});
    ob.observe(m,{childList:true});
  });
}
// The editor's fields that the new-session form has under the same name (newSess<X> for editSess<X>), carried into the copy.
// Not carried, as Clone does not: the date (the new one is set), Petromin's invitation (each night has its own), the status
// (a new session is made as the form's When riders can book says) and the volunteer block.
const ES_COPY_KEYS=['Title','TitleAr','Desc','Price','OpenAll','Spots','StartTime','EndTime','Collect','WlCollect','Mode','Total','TypeSizes','TypeCaps','AssignedIds','Addons','Lockers','MapUrl','BfSel','BfName','BfUrl','BfRate','CiwF','CiwT','Route','Gender','Km','Lvl','One','More','Place'];
function _esCopyToNew(sess,newDate,prevDate){
  const pe=document.getElementById('es-price');if(pe)S.editSessPrice=pe.value; // read off the page by the editor's save, so here too
  const wl=_readWlCap('es'),keep={};
  ES_COPY_KEYS.forEach(k=>{const v=S['editSess'+k];if(v!==undefined)keep[k]=v&&typeof v==='object'?JSON.parse(JSON.stringify(v)):v;});
  ['Feat','BfMem'].forEach(k=>{if(typeof S['editSess'+k]==='boolean')keep[k]=S['editSess'+k];}); // a switch left alone follows the ride, as on Clone
  // The announce time as the editor holds it: typed in this edit, written as typed; untouched, the ride's own moved to the new date.
  const rv=!_hasBreakfast(sess)?'':S.editSessReveal===_revealLocal(sess.reveal_at)?_revealLocal(_revealMove(sess.reveal_at,prevDate,newDate)):(S.editSessReveal||'');
  S.editSessFollow=false;S._vsf=null;S._sessDraft=null; // what was typed goes into the copy: nothing to ask about
  cloneSession(sess.id);
  if(!S.showAddSession)return;
  Object.keys(keep).forEach(k=>{S['newSess'+k]=keep[k];});
  S.newSessWlMode=wl?wl.m:'count';S.newSessWlVal=wl?String(wl.v):'';
  S.newSessReveal=rv;S.newSessRevealMan=_hasBreakfast(sess)&&!!S.editSessRevealMan;S.newSessDate=newDate;
  renderSessions();
}
// Fewer places than riders booked (the staff review, 2026-10-28, S02-core2-06): a session edit, or a template pushed to its future
// rides, that cuts the places below the riders holding them asks first and names the rides. The database reacts only to a raise
// (sessions_capacity_promote): a cut left the ride over-booked without a word. Places are counted as spotsLeft counts them.
function _dkYTaken(s){const ap=_isApprovalRide(s);return(_qBySession().get(s.id)||[]).filter(e=>(!ap||e.status!=='waitlist')&&_holdsSpot(e,s)).length;}
async function _dkYCapOk(list){
  const over=list.filter(([s,n])=>n<_placesCap(s)&&n<_dkYTaken(s));
  return !over.length||askConfirm({title:t('qYCapTitle'),confirmLabel:t('qYCapGo'),confirmClass:'btn-red',
    body:over.map(([s,n])=>esc(t('qYCapLine').replace('{0}',`${_evName(s)} · ${shortDate(s.session_date||s.id)}`).replace('{1}',String(_dkYTaken(s))).replace('{2}',String(n)))).join('<br>')});
}
// The rows that name a ride by its id with no foreign key behind them - the application an Invite to
// ride booked (community_applications.invited_session) and a badge given on the night
// (customer_badges.session_id) - follow a date move and its Undo (2026-10-05). Left on the old id, the
// invited rider's card lost its ride and its Invited / Completed / Didn't show list, and the badge its
// night. Each is said when refused and never blocks the move, as the receipts; a database that
// predates the column or the table (20260930140000 / 20260929000000) has nothing to move.
async function _sessMoveRefs(from,to,ctx){
  const gone=(r,re)=>{const e=r&&r.error;if(!e)return false;const c=String(e.code||''),m=String(e.message||'');return['PGRST204','PGRST205','42P01','42703'].includes(c)||(re.test(m)&&/does not exist|schema cache/i.test(m));};
  let ca;try{ca=await sb.from('community_applications').update({invited_session:to}).eq('invited_session',from);}catch(e){ca={error:e};}
  if(!gone(ca,/invited_session|community_applications/)&&!_writeErr(ca,ctx))(S._caApps||[]).forEach(a=>{if(a.invited_session===from)a.invited_session=to;});
  let cb;try{cb=await sb.from('customer_badges').update({session_id:to}).eq('session_id',from);}catch(e){cb={error:e};}
  if(!gone(cb,/customer_badges/)&&!_writeErr(cb,ctx))(S.custBadges||[]).forEach(x=>{if(x.session_id===from)x.session_id=to;});
  // A code for this one ride (promo_codes.session_id, SS18) follows it the same way (bug hunt 2026-11-10): left on the old id
  // it was refused on the moved ride, and its next edit put the bookings carrying it back to full fare. Admin rows (RLS).
  let pc;try{pc=await sb.from('promo_codes').update({session_id:to}).eq('session_id',from);}catch(e){pc={error:e};}
  if(!gone(pc,/promo_codes|session_id/)&&!_writeErr(pc,ctx))(S.promoCodes||[]).forEach(c=>{if(c.session_id===from)c.session_id=to;});
  // The rows with a real foreign key to the ride move too, and gate the old row's delete (bug hunt 2026-10-28):
  // a partner's places (session_partners, ON DELETE CASCADE; its codes follow by ON UPDATE CASCADE) were wiped
  // by it and the app cannot make them again, and a part-timer's shift and a till (ON DELETE SET NULL) lost
  // their night. False when one was refused: the caller then keeps the old row, as for rider_registrations.
  // Rows this account's RLS hides (a shift is admin-only, a till the cashier's) are not seen, so not moved.
  let ok=true,sp,ps,ts;
  try{sp=await sb.from('session_partners').update({session_id:to}).eq('session_id',from);}catch(e){sp={error:e};}
  if(!gone(sp,/session_partners/)&&_writeErr(sp,ctx))ok=false;
  try{ps=await sb.from('part_timer_shifts').update({session_id:to}).eq('session_id',from);}catch(e){ps={error:e};}
  if(!gone(ps,/part_timer_shifts/)&&_writeErr(ps,ctx))ok=false;
  try{ts=await sb.from('till_sessions').update({session_id:to}).eq('session_id',from);}catch(e){ts={error:e};}
  if(!gone(ts,/till_sessions/)&&_writeErr(ts,ctx))ok=false;
  // A volunteer's free ride for working this event (promo_codes.volunteer_session_id, ON DELETE SET NULL, 20261109120000)
  // as well: the old row's delete emptied it, the event's VL- rides left the volunteer views and a second one could be made.
  let pv;try{pv=await sb.from('promo_codes').update({volunteer_session_id:to}).eq('volunteer_session_id',from);}catch(e){pv={error:e};}
  if(!gone(pv,/promo_codes|volunteer_session_id/)&&_writeErr(pv,ctx))ok=false;
  else if(!pv.error)(S.promoCodes||[]).forEach(c=>{if(c.volunteer_session_id===from)c.volunteer_session_id=to;});
  return ok;
}
// One write to a ride. A database without a newer column names it (42703, PGRST204): each field then goes by itself, so that
// column costs the ride nothing else, as the separate writes did. A real refusal stands.
function _sessWrite(id,patch){return sb.from('sessions').update(patch).eq('id',id);}
// A move the server made, on what this device holds until the next read. The bookings come back with the reload.
function _sessMoveLocal(from,to){
  (S.cashSales||[]).forEach(r=>{if(r.session_id===from)r.session_id=to;});
  (S.riders||[]).forEach(r=>{if(r.session_id===from)r.session_id=to;});
  (S._caApps||[]).forEach(a=>{if(a.invited_session===from)a.invited_session=to;});
  (S.custBadges||[]).forEach(x=>{if(x.session_id===from)x.session_id=to;});
  (S.promoCodes||[]).forEach(c=>{if(c.session_id===from)c.session_id=to;if(c.volunteer_session_id===from)c.volunteer_session_id=to;}); // its one-ride and volunteer codes (staff_move_session)
}
async function _sessPatch(id,patch){
  const miss=e=>/42703|PGRST204/.test(String((e&&e.code)||'')+' '+String((e&&e.message)||''));
  const r=await _sessWrite(id,patch);
  if(!r||!r.error||!miss(r.error))return r;
  let bad=null;
  for(const k of Object.keys(patch)){
    const x=await _sessWrite(id,{[k]:patch[k]});
    if(x&&x.error&&!miss(x.error)&&!bad)bad=x;
  }
  return bad||{error:null};
}
// A form saved over another desk's change (enh-staff-1): the row is read again right before the write and set against the row
// the form opened on; a column of the form's that is not what it was then is said, and nothing is written until staff choose.
// Only the columns the form writes count, so a sign-in or a booking on the row asks nothing. A read that fails, or finds no row, leaves it to the write.
function _staleN(v){
  if(v==null||v==='')return'';
  if(typeof v==='string'){
    if(/^\s*[\[{]/.test(v)){try{return _staleN(JSON.parse(v));}catch(_){}}
    if(/^\d{4}-\d\d-\d\d[T ]\d\d:/.test(v)){const d=Date.parse(v);if(!isNaN(d))return String(d);}
    return v.trim();
  }
  if(Array.isArray(v))return v.length?'['+v.map(_staleN).join('|')+']':'';
  if(typeof v==='object'){const k=Object.keys(v).sort();return k.length?'{'+k.map(x=>x+':'+_staleN(v[x])).join('|')+'}':'';}
  return String(v);
}
async function _staleAsk(tbl,id,was,cols,sel){
  if(!was)return false;
  let r;try{r=await sb.from(tbl).select(sel).eq('id',id).limit(1);}catch(e){r={error:e};}
  const now=r&&!r.error&&(Array.isArray(r.data)?r.data:[r.data]).find(x=>x&&String(x.id)===String(id));
  if(!now||!cols.some(k=>k in was&&k in now&&_staleN(was[k])!==_staleN(now[k])))return false;
  return await askConfirm({title:t('edStaleT'),confirmLabel:t('edStaleGo'),confirmClass:'btn-primary',cancelLabel:t('accKeepEditing')})?'new':'stay';
}
async function _saveSessionEdit(){
  if(S._vsf&&S._vsf.form==='edit'&&!await _vsfCheck(S._vsf))return; // the volunteer block, before the session is changed
  const oldId=S.editSessionId;
  const sess=_sessDisp(oldId);if(!sess)return;
  // The whole row as it was, for the date move and for Undo. Both used to re-insert or restore a
  // handful of columns, and a ride brought back that way lost its kind, gate, name, spots and
  // add-ons: a private free Saturday ride came back as a public paid circuit night.
  const _snap=_sessRowSnap(oldId)||{...sess};delete _snap.display;
  const newDate=S.editSessDate||(sess.session_date||oldId);
  // The id only changes when the DATE does. A session that is the second of its day carries
  // a number in its id, and rebuilding the id from the date alone would drop that number: an
  // ordinary save would read as a date change, copy the session onto the first one's id and
  // delete the original. A ride that moves keeps its kind's mark (see _sessIdSuffix), or the
  // move lands on the circuit night's id.
  const _prevDate=String(sess.session_date||oldId).slice(0,10);
  let newId=newDate===_prevDate?oldId:newDate+_sessIdSuffix(_rideKind(sess),sess);
  // A cleared time is refused, as the add form does (bug hunt 2026-10-28): it was saved as 21:00 / 23:00 unsaid.
  for(const el of [document.getElementById('es-start'),_esOneTime(sess)?null:document.getElementById('es-end')])if(el&&!el.value){_fieldErr(el,t('errFieldRequired'));el.focus();return;}
  if(_rideKind(sess)==='saturday'){if(typeof S.editSessCiwF!=='string')_ciwOpen(sess);if(_ciwBad('es'))return;} // the self check-in window (2026-12-25)
  // A coordinate that cannot be read is refused before anything is written (R11); an empty box clears both.
  const _mtOn=_esMeetShow(sess)&&!S.editSessPlace,_mt=_mtOn?_meetCoordParse(S.editSessMeetCoord):null;
  if(_mt===false){const me=document.getElementById('es-mcoord');if(me){_fieldErr(me,t('esMeetCoordBad'));me.focus();}else toast(t('esMeetCoordBad'),'error');return;}
  const esStart=S.editSessStartTime||document.getElementById('es-start')?.value||'21:00';
  const esEnd=S.editSessEndTime||document.getElementById('es-end')?.value||(_esOneTime(sess)?'':'23:00');
  const timeVal=esStart+(esEnd?' - '+esEnd:'');
  const esCollect=S.editSessCollect||''; // only a time staff typed or the ride had (_collectAuto, 2026-10-05)
  if(esCollect&&!_twoTimesSess(sess)&&_collectLate(esCollect,esStart)){const ce=document.getElementById('es-collect');if(ce){_fieldErr(ce,t('errCollectLate'));ce.focus();}else toast(t('errCollectLate'),'error');return;}
  const esWlCollect=_twoTimesSess(sess)?undefined:_wlCollectSlot(S.editSessWlCollect,esStart,_rideKind(sess));
  if(esWlCollect&&_wlCollectEarly(esWlCollect,esCollect||_collectAuto(esStart))){const we=document.getElementById('es-wlcollect');if(we){_fieldErr(we,t('errWlCollectEarly'));we.focus();}else toast(t('errWlCollectEarly'),'error');return;}
  // When riders are told where the Saturday ride meets (_revealFieldHtml): any time staff pick, even after the
  // ride gathers (the owner, 2026-10-06: "make me able to choose anytime i want"). A date move takes the ride's own
  // time with it (the owner, 2026-10-07, _revealMove): the box still holding that time (it follows the Date as typed,
  // _esRevealFollow; set by a script it does not) is moved here; a time typed in this edit is written as typed, and a
  // ride with none keeps none. Undo puts the old one back (SESS_EDIT_COLS).
  const _rvIso=_hasBreakfast(sess)?(S.editSessReveal===_revealLocal(sess.reveal_at)?_revealMove(sess.reveal_at,_prevDate,newDate):_revealIso(S.editSessReveal)):null;
  const isNamedEdit=_evNamed(sess);
  let slots,total;
  if(_editSeats(sess)){
    // Spot cap only: an approval ride (or an event's seats) allocates places instead of putting out a fleet.
    total=Math.max(1,Math.min(_isBlood(sess)?100000:500,parseInt(document.getElementById('es-spots')?.value||S.editSessSpots||sess.spots||sess.capacity||'20')||20));
    slots={_time:timeVal,...(_esGrp(sess)?_rgKmSlot('editSessKm',_rgList(sess)):{})};
  }else if(S.editSessMode==='total'){
    // Plain bike count: capacity without a type/size breakdown.
    total=Math.max(1,Math.min(500,parseInt(document.getElementById('es-total')?.value||S.editSessTotal||'10')||10));
    slots={_time:timeVal,_total:total,...(_needsBike(sess)?_tcapSlot(S.editSessTypeCaps):{})}; // each type's own places, where given (2026-11-11)
  }else if(S.editSessMode==='counts'){
    const ts=S.editSessTypeSizes||{};
    const sizes=BIKE_SIZES;
    total=['Road','Hybrid','Mountain','Kids'].reduce((sum,ty)=>sum+sizes.reduce((s,sz)=>s+(ts[ty]?.[sz]||0),0),0);
    if(total===0){toast(t('errAddBikeToSession'),'error');return;}
    slots={_time:timeVal};
    ['Road','Hybrid','Mountain','Kids'].forEach(ty=>{if(!ts[ty])ts[ty]=_emptySizes();
      const rowTot=sizes.reduce((s,sz)=>s+(ts[ty]?.[sz]||0),0);
      if(rowTot>0)slots[ty]=ts[ty];
    });
  }else{
    const assignedIds=S.editSessAssignedIds;
    if(assignedIds.length===0){toast(t('errAddBikeToSession'),'error');return;}
    const allBk=getBikes();
    const typeCounts={};
    assignedIds.forEach(id=>{const b=allBk.find(x=>x.id===id);if(b){const k=_bkSlotType(b);typeCounts[k]=(typeCounts[k]||0)+1;}});
    slots={_bikes:assignedIds,...typeCounts,_time:timeVal};
    total=assignedIds.length;
  }
  {const _wl=_readWlCap('es');if(_wl)slots._wl=_wl;} // blank/0 clears the cap
  {const ig=_igClean(S.editSessIg!=null?S.editSessIg:_sessIg(sess));if(IG_HANDLE.test(ig))slots._ig=ig;} // the venue's Instagram, kept or changed; emptied, gone (2026-11-13)
  if(_featOk(sess))Object.assign(slots,_featSlot(typeof S.editSessFeat==='boolean'?S.editSessFeat:_featured(sess),_rideKind(sess))); // Featured (2026-11-13); a form that never set it keeps what the date had
  _fewSlot(slots,typeof S.editSessFew==='boolean'?S.editSessFew:!!(parseSlots(sess.bike_slots)||{})._few);
  if(_isKtbus(sess)&&(typeof S.editSessTba==='boolean'?S.editSessTba:_ktbTba(sess)))slots._tba=1;if(_isKtbus(sess))slots._veh=_ktbVeh(sess); // the vehicle stays the session's (2026-12-02) // the KAUST transport's time, To be announced until staff untick it (2026-12-02) // Few spots left (_sessFew, 2026-11-15)
  _fwaSlot(slots,typeof S.editSessFewAt==='string'?S.editSessFewAt:_fewAtOf(parseSlots(sess.bike_slots))); // and its number (2026-11-18): the editor rebuilds bike_slots, so it is carried
  _hostSlot(slots,typeof S.editSessHost==='string'?S.editSessHost:_sessHost(sess)); // the date's host, kept, changed or emptied (2026-12-01)
  const _mfOn=_mfOk(_esMfSess(sess))&&(typeof S.editSessMf==='boolean'?S.editSessMf:!!_mfH(sess)),_mfHrs=MF_HOURS.includes(S.editSessMfH)?S.editSessMfH:(_mfH(sess)||6);
  if(_mfOn)slots._mfh=_mfHrs; // Members book first: its hours, kept through the rebuild (2026-11-18)
  _bupSlot(slots,_rideKind(sess)!=='saturday'&&(typeof S.editSessBup==='boolean'?S.editSessBup:_sessBup(sess))); // the Build-up plan (_bupSessSwitch, 2026-11-18)
  if(_rideKind(sess)==='saturday')_bfrSlot(slots,typeof S.editSessBfRate==='string'?S.editSessBfRate:_bfrHm(sess)); // when the restaurant is asked about (2026-12-15)
  if(_rideKind(sess)==='saturday')_ciwSlot(slots,'es',_ciwOf(sess)); // the ride's own self check-in window (2026-12-25)
  if(_hasBreakfast(sess))_bfMemSlot(slots,typeof S.editSessBfMem==='boolean'?S.editSessBfMem:_bfMem(sess)); // who sees the breakfast spot (_bfMemFieldHtml, 2026-11-13)
  if((_needsBike(sess)||_isFri(sess))&&!_esGrp(sess))Object.assign(slots,_rgKmSlot('editSessKm',['all']));
  if(_isFri(sess)&&!_esGrp(sess))slots._one=1; // one ride on this date, no 60/80 to pick (2026-12-21)
  _plSlot(slots,typeof S.editSessPlace==='string'?S.editSessPlace:_plId(sess));{const g=S.editSessGender==null?_sessGender(sess):_sgVal(S.editSessGender),v=g?PT_KEYS.filter(k=>(S.editSessPt||[]).includes(k)):[];if(v.length)slots._pt=v;} // the place, and what is confirmed for a women's or men's date (2026-12-27)
  if(_rideKind(sess)==='saturday'&&(typeof S.editSessNrt==='boolean'?S.editSessNrt:_newRt(sess))&&(typeof S.editSessRoute==='string'?S.editSessRoute:sess.route_slug))slots._nrt=1; // New route (card 52)
  _moreSlot(slots,'editSessMore'); // the climb, ride time and notes (2026-12-21); the editor rebuilds bike_slots, so they are carried // the Friday Ride keeps its 60 km with no bike step (2026-12-10)
  if(_rideKind(sess)==='petromin')Object.assign(slots,_pmInvSlot('editSessInv'));
  _lvlSlot(slots,'editSessLvl',_esGrp(sess)?_rgList(sess):['all']); // who it suits, per group (2026-12-21); the editor rebuilds bike_slots, so it is carried
  if(esCollect&&!_twoTimesSess(sess))slots._collect=esCollect; // a gathering ride has no bike collection time
  if(esWlCollect!==undefined)slots._wlCollect=esWlCollect; // the waitlist's own (_wlCollectTime)
  if(newDate!==_prevDate){ // a new date: move the ride, or clone it onto that date (_esMoveAsk)
    const _mv=await _esMoveAsk(sess,newDate);
    if(_mv==='copy'){_esCopyToNew(sess,newDate,_prevDate);return;}
    if(_mv!=='move')return;
  }
  if(!await _dkYCapOk([[sess,total]]))return; // fewer places than riders booked: asked first (S02-core2-06)
  if(newDate!==_prevDate&&!await _n6sClashGate([{...sess,session_date:newDate,bike_slots:JSON.stringify(slots)}],oldId))return; // a move onto a clash is asked first (SS06)
  if(newDate===_prevDate){ // the same date with another time or more bikes: the clash this edit makes
    const o=parseSlots(sess.bike_slots)||{},add=(slots._bikes||[]).filter(b=>!(o._bikes||[]).includes(b));
    if((String(o._time||'')!==String(slots._time||'')||add.length)&&!await _n6sClashGate([{...sess,bike_slots:JSON.stringify({...slots,_bikes:add})}],oldId,sess))return;
  }
  {const st=await _staleAsk('sessions',oldId,S._esWas,SESS_EDIT_COLS,'*');
  if(st){await _sessReload([oldId]);if(st==='new'&&S.editSessionId===oldId){S._sessDraft=null;startEditSession(oldId);}return;}}
  const _esFb=S.editSessStatus==='fbk',newStatus=_esFb?'closed':(S.editSessStatus||sess.status);
  {const _ao=(parseSlots(sess.bike_slots)||{})._out;if(_ao&&_isAl(sess)&&newDate===_prevDate)slots._out=_ao;} // the AlUla trip's check-out: carried while the date stays (a moved date is two nights again), as the rain warning below
  {const _rn=(parseSlots(sess.bike_slots)||{})._rain;if(_rn)slots._rain=_rn;} // a rain warning set on the date (_rnwOpen): the editor rebuilds bike_slots, so it is carried
  if(_esFb)slots._fbk=1; // Full, no waitlist: closed, and riders still see it (_sessFb); any other status leaves the mark off
  const dayNames=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const newDay=dayNames[new Date(newDate+'T00:00:00').getDay()];

  
  const prevDate=sess.session_date||sess.id;const prevDay=sess.day;

  try{
    // The move in one transaction on the server, every table naming the ride (the staff review, 2026-10-28, S02-core2-01; 20261104160000).
    // A database before it takes the writes below.
    let _onServer=false;
    if(newId!==oldId){
      const _sm=await sb.rpc('staff_move_session',{p_from:oldId,p_to_id:newId,p_date:newDate,p_exact:false});
      if(_sm&&_sm.error&&!_rpcAbsent(_sm.error)){_writeErr(_sm,'move session');return;}
      if(_sm&&!_sm.error&&_sm.data&&_sm.data.ok===true){_onServer=true;newId=_sm.data.id||newId;_sessMoveLocal(oldId,newId);_wtrMoved(oldId,newId);}
    }
    if(newId!==oldId&&!_onServer){
      // The date it is moving to may already hold a session; it takes the next number after
      // it rather than being refused. Each step gates the next: a silently-failed insert used
      // to be followed by moving every booking onto a session id that does not exist and then
      // deleting the real one — the whole day's bookings orphaned, with a success toast.
      let _ins=null,_taken=0;
      for(;;){
        _ins=await sb.from('sessions').insert({..._snap,
          id:newId,day:newDay,session_date:newDate,capacity:total,
          status:newStatus,created_at:sess.created_at||new Date().toISOString(),
          bike_slots:JSON.stringify(slots)
        });
        if(!_ins||!_ins.error||_ins.error.code!=='23505'||_taken>=24)break;
        _taken++;newId=`${newDate}${_sessIdSuffix(_rideKind(sess),sess)}-${_taken+1}`;
      }
      if(_writeErr(_ins,'move session'))return;

      const _mv=await sb.from('queue_entries').update({
        session_id:newId,session_date:newDate,session_day:newDay
      }).eq('session_id',oldId);
      if(_mv&&_mv.error){
        // Roll the new row back rather than leave two sessions for one day.
        try{await sb.from('sessions').delete().eq('id',newId);}catch(_){} // fire-and-forget: rollback; the refusal below is what is said
        _writeErr(_mv,'move bookings');
        return;
      }
      // Cashier receipts follow too — leaving them on the deleted old id orphaned that
      // day's sales from the ledger, close-out and analytics (deleteSession already guards
      // against exactly this). Reported but never blocking: a refusal does not undo the date move.
      if(!await _wr(sb.from('cashier_sales').update({session_id:newId}).eq('session_id',oldId),'move receipts'))(S.cashSales||[]).forEach(r=>{if(r.session_id===oldId)r.session_id=newId;});
      const _refsOk=await _sessMoveRefs(oldId,newId,'move session'); // the invitations and badges on this ride follow it (2026-10-05), and its partner places, shifts and tills (2026-10-28)
      // Registrations from a ride's own form (the Petromin Riders list) follow as well. They are
      // the one table with a real foreign key to the session, ON DELETE SET NULL, so deleting
      // the old row below wiped their session and the Riders list lost that night's riders.
      // Unlike the receipts this one gates the delete: if they did not move, the old row stays.
      const _rr=await sb.from('rider_registrations').update({session_id:newId}).eq('session_id',oldId);
      if(_rr&&_rr.error){_writeErr(_rr,'move registrations');}
      else{
        (S.riders||[]).forEach(r=>{if(r.session_id===oldId)r.session_id=newId;});
        // The bookings and receipts are already on the new id, so a failure here leaves a
        // stale empty session rather than losing anything — report it, don't abort. A partner
        // place, shift or till left behind keeps the old row too: deleting it would take them.
        if(_refsOk)_writeErr(await sb.from('sessions').delete().eq('id',oldId),'remove old session');
      }
    }
    // One Save, one write (the staff review, 2026-10-28, S02-core2-13). It was up to eight in a row on one row: a fifth that failed
    // left the ride half saved (new places, the old breakfast spot) with an error bar for each, and sent every other desk a row
    // event for each. Offered add-ons go always, so removals stick. What is said about a change is said once it has landed.
    const _patch={day:newDay,session_date:newDate,capacity:total,status:newStatus,bike_slots:JSON.stringify(slots),addons:JSON.stringify(S.editSessAddons||[])},_after=[];
    if(newStatus!=='closed'&&sess.cancelled_at)_patch.cancelled_at=null; // a night called off (Cancel night) and opened again here
    // Full, no waitlist on a draft or a night waiting on its timer is shown as full at once (bug hunt 2026-11-18), as Full publishes
    // it (_session_published clears both for open and full only): kept, riders never saw it full, the form came back Closed, and
    // the timer later opened the night to bookings and its waitlist. Undo puts both back.
    const _esPub=_esFb&&(_n6sDraft(sess)||_n6sTimed(sess));
    if(_esPub){if('draft' in sess)_patch.draft=false;if('opens_at' in sess)_patch.opens_at=null;}
    // Members book first (_mfPlan), sent only when it changed and the database has the column (20261118210800).
    if('public_at' in sess){const _mfIso=_mfPlan({..._esMfSess(sess),session_date:newDate},_mfOn,_mfHrs,newStatus),_mfWas=sess.public_at?Date.parse(sess.public_at):null;
      if((_mfIso?Date.parse(_mfIso):null)!==_mfWas)_patch.public_at=_mfIso;}
    if(!!S.editSessLockers!==(sess.lockers===true))_patch.lockers=!!S.editSessLockers; // Lockers offered (2026-11-09), sent only when it changed
    // The meeting point's name and coordinate (R11) and the ride's status (R10), each sent only when it changed: a database before
    // 20261114000100 refuses the unknown column and _sessPatch writes the rest field by field.
    if(_mtOn){
      const nm=String(S.editSessMeetName||'').trim().slice(0,80)||null,na=String(S.editSessMeetNameAr||'').trim().slice(0,80)||null;
      if(nm!==(String(sess.meet_name||'').trim()||null))_patch.meet_name=nm;
      if(na!==(String(sess.meet_name_ar||'').trim()||null))_patch.meet_name_ar=na;
      const la=_mt?_mt.lat:null,lo=_mt?_mt.lng:null;
      if(la!==(sess.meet_lat==null?null:Number(sess.meet_lat))||lo!==(sess.meet_lng==null?null:Number(sess.meet_lng))){_patch.meet_lat=la;_patch.meet_lng=lo;}
    }
    {const _rs=S.editSessRideStatus||null;if(_esRsShow(sess)&&_rs!==(sess.ride_status||null)){_patch.ride_status=_rs;
      _after.push(()=>logAction(_lgw(()=>`${t('esRs')}: ${_evName(sess)} ${shortDate(newDate)} · ${t((ES_RS.find(x=>x[0]===(_rs||''))||ES_RS[0])[1])}`)));}
    if('off_reason' in sess&&_rs==='cancelled'&&(S.editSessOff||null)!==(sess.off_reason||null))_patch.off_reason=S.editSessOff||null;}
    // The date's own words (an event's description; a line in any other date's Details), as the box says them
    {const _d=String(document.getElementById('es-desc')?.value??S.editSessDesc??'').trim().slice(0,2000)||null;
    if(_d!==((sess.description||'').trim()||null))_patch.description=_d;}
    // The route it follows (F11, 2026-11-13), sent only when the pick changed; Undo puts the old one back (SESS_EDIT_COLS).
    {const _rtN=typeof S.editSessRoute==='string'?(S.editSessRoute||null):(sess.route_slug||null);if(_rtN!==(sess.route_slug||null))_patch.route_slug=_rtN;}
    // Who can book (the owner, 2026-10-27), sent only when the pick changed (Mixed writes null). Null: the picker was never opened.
    {const _sgW=_sessGender(sess),_sgN=typeof S.editSessGender==='string'?(_sgVal(S.editSessGender)||null):_sgW;
    if(_sgN!==_sgW){_patch.gender_only=_sgN;_after.push(()=>{
      logAction(_lgw(()=>`${t('sgLabel')}: ${_evName(sess)} · ${_sgTxt({...sess,gender_only:_sgN})||t('sgMixed')}`));
      // Those booked already keep their places (the server judges a booking as it is made or moved, not after): staff
      // are told how many are of the other gender, to move or cancel by hand.
      const _sgO=_sgN?(_qBySession().get(newId)||[]).filter(e=>['waiting','waitlist','active'].includes(e.status)&&_sgNo({gender_only:_sgN},e.customerId&&(S.customers||[]).find(c=>c.id===e.customerId))).length:0;
      if(_sgO)toast(t('sgOthersBooked').replace('{0}',String(_sgO)),'warning');
    });}}
  if(isNamedEdit){
    // Named-ride extras (spot cap, meeting point, breakfast).
    // On a DATE change the row is re-inserted fresh (above) WITHOUT the gate fields, so re-assert the full
    // community identity here — otherwise the ride silently reverts to a paid JCC session (numbers + price
    // shown to customers, approval gate lost). required_tag_id stays null (visible to all).
    // Read the kind that is ACTUALLY on the row. Re-asserting a two-kind world here used to
    // rewrite ride_kind to 'saturday', so editing anything about a pool session silently
    // turned it into a Saturday ride — bikes, breakfast and all.
    const _kindEdit=_rideKind(sess);
    const _sndEdit=_kindEdit==='snd96';
    // An event's price and who may book are the editor's too (the staff review, 2026-10-28, S02-core2-09): once anyone had booked it
    // could not be deleted and made again, so a wrong price needed the developer. paid_ride follows the price, as the form that made it.
    // Victory Lap's and the Arena race's price per athlete as well (SS03): a wrong price meant deleting the session,
    // refused once anyone had booked. Their paid_ride stays as made; only the price moves.
    const _wcEd=_kindEdit==='wed'||_kindEdit==='fri',_evEd=_kindEdit==='event',_tpEd=_kindEdit==='paint',_alEd=_kindEdit==='alula',_prEd=_kindIs(_kindEdit,'ownPrice'),_evPr=_prEd?Math.max(0,Math.min(5000,parseFloat(_asciiDigits(String(document.getElementById('es-price')?.value??S.editSessPrice??sess.price??'0')).replace(',','.'))||0)):0;
    const _evAll=_evEd&&(typeof S.editSessOpenAll==='boolean'?S.editSessOpenAll:!!sess.open_to_all);
    const _paidEdit=_kindEdit==='petromin'||_sndEdit||((_wcEd||_kindEdit==='ktbus')&&!!sess.paid_ride)||(_evEd||_alEd?_evPr>0:((_isRace(sess)||_tpEd)&&!!sess.paid_ride)),_swimEdit=_kindEdit==='swim',_wsEdit=_kindEdit==='workshop';
    // A name staff actually typed is kept as typed. Otherwise the title is null and _evName()
    // names the ride in each viewer's language; the stock name used to be written here in the
    // language of whoever pressed Save, and every customer then read it in that language.
    const _tEl=document.getElementById('es-title');
    const _typed=String(_tEl?_tEl.value:(S.editSessTitle||sess.title||'')).trim().slice(0,60);
    const _nameEdit=(_typed&&!_stockEvName(_typed))?_typed:null;
    // ride_kind and paid_ride are re-asserted with the rest: a date move re-inserts the row
    // bare, and without them a paid ride would come back complimentary.
    // An event keeps the shape addSession gives it, paid or free: first come, first seated (no
    // approval), its seats as spots, the queue hidden. It used to take the paid/free split, so a
    // free event came back needing approval and a paid one lost its seat count.
    const _evEdit=_kindEdit==='event'||_kindEdit==='blood'||_isRace(sess),_runEdit=_kindEdit==='runher'||_kindEdit==='defe5k'||_kindEdit==='rm10k',_ygEdit=_kindEdit==='yoga'||_kindEdit==='ktri'||_kindEdit==='t100r'||_kindEdit==='ktbus'||_kindEdit==='tyouth'||_tpEd||(_wcEd&&_kindEdit!=='fri'); // the Friday Ride is approved place by place, as the Saturday ride (the user, 2026-12-20) // the Wednesday Community Ride too: first come first served, its places, the queue hidden (2026-11-25) // yoga: first come, first served, as made (2026-11-12) // Victory Lap keeps an event's shape: its seats, its price
    // the Friday Ride: everyone sees it, its tag's holders book it (2026-12-10: the database's FRI_TAG), so no required_tag_id
    // the Triathlon Youth Session keeps its tag and stays open to every holder (2026-12-14): a null here would show it to everyone
    const _ce={event_kind:_sndEdit?null:'community',required_tag_id:_kindEdit==='tyouth'?TAG_TRI_NT:null,...(_kindEdit==='fri'?{open_to_all:false}:_kindEdit==='tyouth'?{open_to_all:true}:{}),title:_nameEdit,...(_titleArOk()?{title_ar:_titleArVal(true)}:{}),
      needs_approval:_alEd?true:!(_paidEdit||_evEdit||_runEdit||_ygEdit),hide_queue:(_evEdit||_runEdit||_ygEdit)?true:_paidEdit&&!_alEd?false:(sess.hide_queue!==false), // the AlUla trip: paid AND approved place by place (2026-12-28)
      spots:(_paidEdit&&!_evEdit&&!_ygEdit&&!_alEd)?null:total,...(_alEd?{open_to_all:false,location:sess.location||'AlUla'}:{}),...(_runEdit?{open_to_all:false,location:sess.location||(_kindEdit==='defe5k'?'JCC':_kindEdit==='rm10k'?'Jeddah Promenade':'JYC')}:{}),...(_kindEdit==='vlap'?{open_to_all:false,location:sess.location||'JCC'}:{}),...(_kindEdit==='arena'?{open_to_all:false,location:sess.location||AR_LOC}:{})};
    // open_to_all rides with the kind: it is what lets a non-member into the workshop, and a
    // date move would otherwise re-insert the row gated.
    Object.assign(_patch,{ride_kind:_kindEdit,paid_ride:_paidEdit,...((_wsEdit||_sndEdit)?{open_to_all:true}:_evEd?{open_to_all:_evAll,price:_evPr}:_prEd?{price:_evPr}:{})});
    if(_prEd&&_evPr!==Number(sess.price||0))_after.push(()=>{
      logAction(_lgw(()=>`${t('sessPriceLabel')}: ${_evName(sess)} ${_evPr}`));
      // The price trigger prices a booking as it is made: the ones already on it stay as they were.
      const n=(_qBySession().get(newId)||[]).filter(e=>!e.paid&&['waiting','waitlist'].includes(e.status)).length;
      if(n)toast(t('sessPriceBookedNote').replace('{0}',String(n)),'warning');
    });
    if(_evEd&&_evAll!==!!sess.open_to_all)_after.push(()=>logAction(_lgw(()=>`${t('sessWhoLabel')}: ${_evName(sess)} · ${t(_evAll?'sessWhoAll':'sessWhoMembers')}`)));
    if(_paidEdit||_swimEdit||_wsEdit){ // Run for Her keeps its breakfast stop since 2026-10-14
      _ce.breakfast_name=null;_ce.breakfast_url=null; // neither ride has a breakfast stop
      // The pool session still meets somewhere, so it keeps the meeting point and must save
      // it here — a date move re-inserts the row bare and would otherwise lose it.
      // Only Petromin and National Day have no Map box; a paid event has one and lost its link on every save (bug hunt 2026-10-28).
      _ce.meet_url=(_kindEdit==='petromin'||_sndEdit)?null:(_safeUrl(S.editSessMapUrl)||null);
    }else{
      const _mu=_safeUrl(S.editSessMapUrl);_ce.meet_url=_mu||null;
      await _bfSaveNew('editSessBfSel','editSessBfName','editSessBfUrl',sess.breakfast_name);
      const _bn=(S.editSessBfName||'').trim().slice(0,80),_bu=_safeUrl(S.editSessBfUrl); // sent only when changed here (bug hunt 2026-11-18, sql04-1): a date move's new row already has the new day's confirmed venue
      if((_bn||null)!==(sess.breakfast_name||null)||(_bu||null)!==(sess.breakfast_url||null)){_ce.breakfast_name=_bn||null;_ce.breakfast_url=_bu||null;}
    }
    Object.assign(_patch,_ce);
    // Sent only when the time changed (a kind without a breakfast has none).
    const _rvWas=_revealMs(sess),_rvNow=(_rvIso&&_kindHasBf(_kindEdit))?Date.parse(_rvIso):0;
    const _rvManWas=_revealManual(sess),_rvManNow=_kindHasBf(_kindEdit)&&!!S.editSessRevealMan; // hidden until staff show it (2026-12-24)
    if(_rvManNow){if(!_rvManWas)_patch.reveal_at='infinity';}
    else if(_rvManWas||_rvWas!==_rvNow)_patch.reveal_at=_rvNow?new Date(_rvNow).toISOString():null;
    // The members limit (sessions.member_cap, 20261017120000), sent only when it changed.
    {const _mcEl=document.getElementById('es-mcap');if(_mcEl){const v=String(_mcEl.value||'').trim(),n=v===''?null:Math.max(0,Math.min(10000,parseInt(v,10)||0)),was=sess.member_cap==null?null:Number(sess.member_cap);
      if(n!==was){_patch.member_cap=n;_after.push(()=>logAction(_lgw(()=>`${t('mcapLabel')}: ${_evName(sess)} ${n==null?'—':n}`)));}}}
  }
    {const _pl=_plPatch(sess,slots._pl||'');if(slots._pl)delete _patch.meet_url;Object.assign(_patch,_pl);} // the place's name and pin, over the typed ones
    if(_writeErr(await _sessPatch(newId,_patch),'save session')){
      if(newId!==oldId){S.editSessionId=newId;await loadData();S._esWas=_sessRowSnap(newId);renderSessions();renderStaffQueue();} // the date moved all the same: the form follows the ride
      return;
    }
    await(newId!==oldId?loadData():_sessReload([oldId]));
    const displayDate=shortDate(newDate);
    toast(t('toastSessionUpdated').replace('{0}',displayDate));
    _after.forEach(f=>f());
    const _follow=!!S.editSessFollow&&newId===oldId;S.editSessFollow=false;
    pushUndo(_lgw(()=>`${t('undoEditSession')} ${displayDate}`),async()=>{
      const currentId=newId!==oldId?newId:oldId;
      // What the edit wrote goes back from the snapshot, every column of it; the rest of the row
      // is taken as it is NOW, so a list published or a place taken since the edit stands.
      const _back=_sessEditCols(_snap);if(_esPub){if('draft' in _snap)_back.draft=_snap.draft;if('opens_at' in _snap)_back.opens_at=_snap.opens_at;}
      if(newId!==oldId&&_onServer){
        // Back on its own id, or refused if that date has been re-used since. Then what the edit wrote, as for any edit.
        const _um=await sb.rpc('staff_move_session',{p_from:currentId,p_to_id:oldId,p_date:String(prevDate).slice(0,10),p_exact:true});
        if(_writeErr(_um,'undo date move')){await loadData();renderSessions();return false;}
        _sessMoveLocal(currentId,oldId);
        if(_writeErr(await _sessWrite(oldId,_back),'undo date move')){await loadData();renderSessions();return false;}
      }else if(newId!==oldId){
        // The forward path was fixed for exactly this sequence and the suite guards it: if the
        // old date has been re-used since, the insert fails with a duplicate key. Unchecked,
        // the two writes behind it then moved every booking onto the OTHER session that now
        // owns that id and deleted the live one.
        const _now=_sessRowSnap(currentId)||_snap;
        const _ins=await sb.from('sessions').insert({..._now,..._back,
          id:oldId,created_at:_snap.created_at||sess.created_at||new Date().toISOString()});
        if(_writeErr(_ins,'undo date move')){await loadData();renderSessions();return false;}
        const _mv=await sb.from('queue_entries').update({
          session_id:oldId,session_date:prevDate,session_day:prevDay
        }).eq('session_id',currentId);
        if(_writeErr(_mv,'undo date move')){try{await sb.from('sessions').delete().eq('id',oldId);}catch(_){} // fire-and-forget: takes the copy back off; the error bar has said the undo failed (the builder has then() only - .catch on it threw, and the undo died here)
        await loadData();renderSessions();return false;}
        if(!await _wr(sb.from('cashier_sales').update({session_id:oldId}).eq('session_id',currentId),'undo date move'))(S.cashSales||[]).forEach(r=>{if(r.session_id===currentId)r.session_id=oldId;});
        const _refsOk=await _sessMoveRefs(currentId,oldId,'undo date move'); // ...and the invitations, badges, partner places, shifts and tills with them
        const _rr=await sb.from('rider_registrations').update({session_id:oldId}).eq('session_id',currentId);
        if(_writeErr(_rr,'undo date move')){await loadData();renderSessions();return false;} // the moved row stays: deleting it would null them
        (S.riders||[]).forEach(r=>{if(r.session_id===currentId)r.session_id=oldId;});
        if(!_refsOk){await loadData();renderSessions();return false;} // the same for a partner place, shift or till left on it (bug hunt 2026-10-28)
        if(_writeErr(await sb.from('sessions').delete().eq('id',currentId),'undo date move')){await loadData();renderSessions();return false;}
      } else {
        if(_writeErr(await sb.from('sessions').update(_back).eq('id',oldId),'undo session edit'))return false;
      }
      await(newId!==oldId?loadData():_sessReload([oldId]));renderSessions();renderStaffQueue();
    });
    if(_follow)await _n6sFollowApply(sess,slots,total,_patch); // this and the following nights of its series (SS09); its own Undo
    if(S._vsf&&S._vsf.form==='edit')await _vsfSave(newId,'edit'); // the switch lives in its own table, under the id the session ended on
    S._vsf=null;
    S.editSessionId=null;S.editSessNrt=null;S.editSessGender=null;S.editSessTitle='';S.editSessTitleAr='';S.editSessSpots='';S.editSessKm={};S.editSessLvl={};S.editSessOne=null;S.editSessMore={};S.editSessInv='';S.editSessTypeSizes={Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()};
    renderSessions();renderStaffQueue();
  }catch(e){toast(t('errServerError'),'error');console.error(e);}
}

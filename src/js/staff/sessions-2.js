function startEditSession(id){
  const sess=_sessDisp(id);if(!sess)return;
  if(_sessDraftOn()&&_draftAsk('sessions',()=>startEditSession(id)))return; // the form typed in and not saved closes for this one: asked first
  S.editSessionId=id;S.editSessFollow=false;S._sessDraft=null;S._esWas=_sessRowSnap(id);
  S.editSessDate=sess.session_date||sess.id;
  S.editSessStatus=_sessFb(sess)?'fbk':sess.status||'closed'; // Full, no waitlist is a status of its own on the form
  // Only a collection time staff typed is the form's (2026-10-05): one worked out from the start when
  // the form opened was saved with it, and stayed put when the start moved - bikes "from 8:15" on a
  // ride that now left at 7. Untouched, the box shows the default for the start (_collectAuto).
  S.editSessCollect=(parseSlots(sess.bike_slots)||{})._collect||'';
  // The waitlist's own time, the same way: null until staff type in the box (or the ride has one stored), so
  // an untouched box follows the start (_wlCollectAuto); '' is a box staff emptied (_wlCollectTime).
  {const _sl=parseSlots(sess.bike_slots)||{};S.editSessWlCollect=Object.prototype.hasOwnProperty.call(_sl,'_wlCollect')?_timeText(_sl._wlCollect):null;}
  S.editSessAddonsOpen=false; // the add-ons stay folded until staff open them (the owner, 2026-11-10)
  S.editSessMapUrl=sess.meet_url||'';S.editSessBfName=sess.breakfast_name||'';S.editSessBfUrl=sess.breakfast_url||'';
  S.editSessReveal=_revealLocal(sess.reveal_at);S.editSessRevealMan=_revealManual(sess); // when riders are told where it meets (_revealFieldHtml); or only when staff show it
  S.editSessBfRate=_bfrHm(sess); // when the restaurant is asked about (_bfrFieldHtml)
  _ciwOpen(sess); // the ride's own self check-in window (_ciwFieldHtml)
  S.editSessBfMem=_bfMem(sess); // who sees the breakfast spot (_bfMemFieldHtml)
  // The meeting point by name and coordinate, and the ride's status for riders (20261114000100; _esMeetHtml, _esRsHtml)
  S.editSessMeetName=sess.meet_name||'';S.editSessMeetNameAr=sess.meet_name_ar||'';S.editSessMeetCoord=_meetCoordTxt(sess);S.editSessRideStatus=sess.ride_status||'';S.editSessOff=sess.off_reason||'';
  S.editSessNrt=_newRt(sess);S.editSessRoute=sess.route_slug||''; // the route it follows (_nsRouteHtml, F11)
  S.editSessTitle=sess.title||'';S.editSessTitleAr=sess.title_ar||'';S.editSessDesc=sess.description||'';
  // Every field the form shows is set from THIS session. Spots used to keep whatever was last
  // typed into the box for any ride, and a later save wrote that number onto another one.
  S.editSessSpots=sess.spots!=null?String(sess.spots):'';S.editSessKm=_rgKmOf(sess);S.editSessLvl=_lvlStateOf(sess);S.editSessOne=_friOne(sess);S.editSessMore=_moreStateOf(sess);S.editSessPlace=_plId(sess);S.editSessPt=((parseSlots(sess.bike_slots)||{})._pt||[]).slice();S.editSessInv=_pmInvImg(sess);
  S.editSessMcap=sess.member_cap!=null?String(sess.member_cap):''; // the members limit (20261017120000)
  S.editSessGender=_sessGender(sess)||''; // who can book (2026-10-27): '' mixed, 'male', 'female'
  S.editSessPrice=sess.price!=null?String(sess.price):'';S.editSessOpenAll=!!sess.open_to_all; // an event's price and audience
  S.editSessTotal=sess.capacity||10;
  S.editSessBfSel=((S.breakfastSpots||[]).find(x=>x.name===sess.breakfast_name)||{}).id||(sess.breakfast_name?'__new':'');
  S.showAddSession=false;
  
  const slots=parseSlots(sess.bike_slots);
  const existingTime=(slots&&slots._time)||'21:00 - 23:00';
  S.editSessStartTime=existingTime.split(/\s*-\s*/)[0]||'21:00';
  S.editSessEndTime=existingTime.split(/\s*-\s*/)[1]||''; // one time stays one: Victory Lap 2nd Edition, stored "16:00", was saved with a first heat at 23:00 nobody typed (2026-12-30)
  const _wl=waitlistRule(sess);
  S.editSessWlMode=_wl?_wl.m:'count';
  S.editSessWlVal=_wl?_wl.v:'';
  const fmt=slotsFormat(slots);
  S.editSessTypeCaps=fmt==='total'?_tcapOf(slots):{}; // the places per bike type beside a plain count (2026-11-11)
  if(fmt==='ids'&&slots._bikes){
    S.editSessMode='fleet';
    // A retired bike never comes back and the picker never shows it, so it could not be
    // un-ticked: it stayed in the fleet and in the capacity customers book against.
    S.editSessAssignedIds=_liveFleetIds(slots._bikes,false);
    S.editSessTypeSizes={Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()};
  } else if(fmt==='total'){
    S.editSessMode='total';
    S.editSessTotal=slots._total||10;
    S.editSessAssignedIds=[];
    S.editSessTypeSizes={Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()};
  // A session saved from the Bike Counts grid stores each type as a per-size object, which
  // slotsFormat calls 'legacy' - and the label and the check-in picker both read that shape
  // correctly under that name. Only this form missed it: it fell through to From Fleet with
  // every box at zero, so re-saving wiped the counts. The branch below already reads objects.
  } else if(fmt==='counts'||(fmt==='legacy'&&['Road','Hybrid','Mountain','Kids'].some(ty=>slots[ty]&&typeof slots[ty]==='object'))){
    S.editSessMode='counts';
    S.editSessAssignedIds=[];
    const ts={Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()};
    ['Road','Hybrid','Mountain','Kids'].forEach(ty=>{if(!ts[ty])ts[ty]=_emptySizes();
      if(slots[ty]&&typeof slots[ty]==='object'){
        BIKE_SIZES.forEach(sz=>{ts[ty][sz]=slots[ty][sz]||0;});
      } else if(typeof slots[ty]==='number'){
        
        ts[ty].M=slots[ty]||0;
      }
    });
    S.editSessTypeSizes=ts;
  } else {
    S.editSessMode='fleet';
    S.editSessAssignedIds=[];
    S.editSessTypeSizes={Road:_emptySizes(),Hybrid:_emptySizes(),Mountain:_emptySizes(),Kids:_emptySizes()};
  }
  S.editSessAddons=(()=>{try{return sess.addons?(Array.isArray(sess.addons)?sess.addons:JSON.parse(sess.addons)):[];}catch(_){return[];}})();
  S.editSessLockers=sess.lockers===true;
  S.editSessFeat=_featured(sess); // the Featured switch opens on what riders see (2026-11-13)
  S.editSessTba=_ktbTba(sess);S._ktbSd=null;S._ktbSdDel=null; // and the bus's documents read afresh (2026-12-02) // the KAUST transport's switch opens on what the date has (2026-12-02)
  S.editSessFew=!!(parseSlots(sess.bike_slots)||{})._few; // and Few spots left on what the date has (_sessFew, 2026-11-15)
  {const n=_fewAtOf(parseSlots(sess.bike_slots));S.editSessFewAt=n?String(n):'';} // and the number it says itself at (2026-11-18)
  S.editSessMf=!!_mfH(sess)||!!_mfAt(sess);S.editSessMfH=_mfH(sess)||6; // and Members book first (_mfAt, 2026-11-18)
  S.editSessBup=_sessBup(sess); // and the Build-up plan likewise (_bupSessSwitch, 2026-11-18)
  S.editSessIg=_sessIg(sess); // the venue's Instagram (2026-11-13)
  S.editSessHost=_sessHost(sess); // and the date's host (2026-12-01)
  renderSessions();
  setTimeout(()=>document.getElementById('sess-edit-form')?.scrollIntoView({behavior:_sb(),block:'start'}),80);
}
function toggleAssignBike(bikeId){
  const idx=S.editSessAssignedIds.indexOf(bikeId);
  if(idx>=0) S.editSessAssignedIds.splice(idx,1);
  else S.editSessAssignedIds.push(bikeId);
  renderSessions();
  setTimeout(()=>document.getElementById('sess-edit-form')?.scrollIntoView({behavior:_sb(),block:'nearest'}),40);
}
function toggleNewSessBike(bikeId){
  const idx=S.newSessAssignedIds.indexOf(bikeId);
  if(idx>=0) S.newSessAssignedIds.splice(idx,1);
  else S.newSessAssignedIds.push(bikeId);
  renderSessions();
  setTimeout(()=>document.getElementById('sess-add-form')?.scrollIntoView({behavior:_sb(),block:'nearest'}),40);
}
// A session's saved bike ids, less the ones the fleet no longer puts out: retired always, and
// (for a new session) any in maintenance, which the new-session picker hides as well. An id this
// device does not know is kept - the bike list may simply not have loaded.
function _liveFleetIds(ids,dropMaint){
  const bk=new Map(getBikes().map(b=>[b.id,b]));
  return (ids||[]).filter(id=>{const b=bk.get(id);return !b||(b.status!=='retired'&&b.status!=='missing'&&!(dropMaint&&b.status==='maintenance'));});
}
// Bikes already tied to an active/waiting rider can't be added to a new session
function _nsBusyIds(){return new Set(getQueue().filter(e=>e.status==='active'||e.status==='waiting').flatMap(e=>getAssignedBikeIds(e)));}
function _nsSelectable(filterFn){
  const busy=_nsBusyIds();
  return getBikes().filter(b=>!_bkOut(b)&&filterFn(b)&&(!busy.has(b.id)||S.newSessAssignedIds.includes(b.id))).map(b=>b.id);
}
function selectAllNewSessType(ty){
  const ids=_nsSelectable(b=>_bkSlotType(b)===ty);
  const allSel=ids.length&&ids.every(id=>S.newSessAssignedIds.includes(id));
  if(allSel)S.newSessAssignedIds=S.newSessAssignedIds.filter(id=>!ids.includes(id));
  else ids.forEach(id=>{if(!S.newSessAssignedIds.includes(id))S.newSessAssignedIds.push(id);});
  renderSessions();setTimeout(()=>document.getElementById('sess-add-form')?.scrollIntoView({behavior:_sb(),block:'nearest'}),40);
}
function selectAllNewSessAll(){
  const ids=_nsSelectable(()=>true);
  const allSel=ids.length&&ids.every(id=>S.newSessAssignedIds.includes(id));
  if(allSel)S.newSessAssignedIds=[];
  else S.newSessAssignedIds=[...new Set([...S.newSessAssignedIds,...ids])];
  renderSessions();setTimeout(()=>document.getElementById('sess-add-form')?.scrollIntoView({behavior:_sb(),block:'nearest'}),40);
}
// Render session-offered add-on toggles grouped into category sub-sections
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__sessAddonGroups_1(event,el,a0,a1){window[a0](a1);}
function _sessAddonGroups(items,selIds,toggleFn){
  const cats=[...new Set(items.map(it=>it.category||'Other'))].sort((a,b)=>_invCatLabel(a).localeCompare(_invCatLabel(b)));
  const card=it=>{const sel=(selIds||[]).includes(it.id);const _pl=_priceLabel(it.price);const sub=`${it.brand?esc(it.brand):''}${(it.brand&&_pl)?' · ':''}${_pl}`;
    return`<button type="button" data-on-click="${_on("_on__sessAddonGroups_1",_EV,_EL,toggleFn,it.id)}" title="${esc(it.name)}" class="ss-ad ${sel?'ss-ad-on':'ss-ad-off'}">${it.photo?`<img loading="lazy" decoding="async" src="${esc(it.photo)}" alt="" class="ss-ad-img">`:`<div class="ss-ad-ic">${_itemIcon(it)||esc((it.name||'?').charAt(0))}</div>`}<div class="ss-minw0"><div class="ss-ad-nm ${sel?'ss-c-green':'ss-c-text'}">${esc(it.name)}</div>${sub?`<div class="ss-ad-sub">${sub}</div>`:''}</div></button>`;};
  const _saWhich=toggleFn.indexOf('Edit')>=0?'edit':'new';
  const _saAll=items.length>0&&items.every(it=>(selIds||[]).includes(it.id));
  const _saBtn=items.length>1?`<button type="button" class="btn-sm btn-muted ss-ad-all" data-on-click="${_on("_sessAddonSelectAll",_saWhich)}">${_saAll?t('nsClear'):t('nsSelectAll')}</button>`:'';
  return _saBtn+cats.map(cat=>`<div class="ss-mb10"><div class="ss-ad-cat">${esc(_invCatLabel(cat))}</div><div class="ss-ad-list">${items.filter(it=>(it.category||'Other')===cat).map(card).join('')}</div></div>`).join('');
}
// The add-ons of the new and edit session forms, folded under one button that says how many are offered, until
// staff open it (the owner, 2026-11-10: "hide add on on sessions addition or modification of a session and clickable
// makes it open and show the add ons so it doesn't take space"). Open or shut, it stays so while the form is open.
function _sessAddonsFoldHtml(items,selIds,toggleFn,which){
  const p=which==='edit'?'es':'ns',open=!!S[which==='edit'?'editSessAddonsOpen':'nsAddonsOpen'];
  const sel=selIds||[],n=(S.inventory||[]).filter(it=>sel.includes(it.id)).length;
  return`<div class="form-group ss-mt18">
    <button type="button" id="${p}-ad-tog" class="ss-ad-tog" aria-expanded="${open}" aria-controls="${p}-ad-body" data-on-click="${_on('_sessAddonsFold',which)}"><span>${t('sessionAddonsLabel')}</span>${n?`<span class="ss-ad-n">${n}</span>`:''}${_cuIc('go',16)}</button>
    <div id="${p}-ad-body"${open?'':' hidden'}><div class="label-hint ss-mt6">${t('sessionAddonsHint')}</div><div class="ss-mt6">${_sessAddonGroups(items,sel,toggleFn)}</div></div>
  </div>`;
}
function _sessAddonsFold(which){
  const k=which==='edit'?'editSessAddonsOpen':'nsAddonsOpen',p=which==='edit'?'es':'ns';S[k]=!S[k];
  const b=document.getElementById(p+'-ad-body'),btn=document.getElementById(p+'-ad-tog');
  if(b)b.hidden=!S[k];if(btn)btn.setAttribute('aria-expanded',String(S[k]));
}
// Select-all / clear-all toggle for the session add-on offer list (shared by the new + edit session forms)
function _sessAddonSelectAll(which){
  const ids=(S.inventory||[]).filter(it=>(Number(it.qty)||0)>0).map(it=>it.id);
  const key=which==='edit'?'editSessAddons':'newSessAddons';
  const cur=S[key]||[];
  const allSel=ids.length>0&&ids.every(id=>cur.includes(id));
  // Only the in-stock items on screen move. A sold-out item the session already offers is not
  // listed (the form shows stock only) yet stays offered on purpose; replacing the whole list
  // dropped it without anyone seeing it go.
  S[key]=allSel?cur.filter(id=>!ids.includes(id)):[...new Set([...cur,...ids])]; // all selected: clear them; otherwise select all
  renderSessions();
  setTimeout(()=>document.getElementById(which==='edit'?'sess-edit-form':'sess-add-form')?.scrollIntoView({behavior:_sb(),block:'nearest'}),40);
}
function _toggleNewSessAddon(id){
  S.newSessAddons=S.newSessAddons||[];
  const i=S.newSessAddons.indexOf(id);
  if(i>=0)S.newSessAddons.splice(i,1);else S.newSessAddons.push(id);
  renderSessions();setTimeout(()=>document.getElementById('sess-add-form')?.scrollIntoView({behavior:_sb(),block:'nearest'}),40);
}
function _toggleEditSessAddon(id){
  S.editSessAddons=S.editSessAddons||[];
  const i=S.editSessAddons.indexOf(id);
  if(i>=0)S.editSessAddons.splice(i,1);else S.editSessAddons.push(id);
  renderSessions();setTimeout(()=>document.getElementById('sess-edit-form')?.scrollIntoView({behavior:_sb(),block:'nearest'}),40);
}

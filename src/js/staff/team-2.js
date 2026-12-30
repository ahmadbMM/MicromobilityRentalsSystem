function _ptDay(s){return String(s.session_date||s.id).slice(0,10);}
function _ptSessLabel(s){return _sessLabel(s);}
function _ptRideShort(x){const s=x.session_id?_sessGet(x.session_id):null;return s?[_sessStart(s),_evName(s)].filter(Boolean).join(' · '):'';}
function _ptSessions(){return allSessions().filter(s=>s.status!=='deleted');}
function _ptPerson(id){return(_pt().people||[]).find(p=>p.user_id===id)||null;}
function _ptName(id){const p=_ptPerson(id);return p?p.name:'—';}
function _ptKind(id){return id==null?null:(_pt().kinds||[]).find(k=>k.id===id)||null;}
function _ptKindName(id){const k=_ptKind(id);return k?k.name:'—';}
function _ptPayout(id){return id==null?null:(_pt().payouts||[]).find(p=>p.id===id)||null;}
function _ptAmt(x){return x.amount!=null?Number(x.amount):Math.round((Number(x.hours)||0)*(Number(x.rate)||0)*100)/100;}
function _ptH(n){return t('ptHoursN').replace('{0}',String(Math.round((Number(n)||0)*100)/100));}
// The rate a new entry for this person starts from: their own when they have one, else the kind's (20261230150000).
function _ptOwn(p){return p&&p.own_rate!=null&&!_jvVol(p)?Number(p.own_rate):null;}
function _ptRateOf(p,k){const o=_ptOwn(p);return o!=null?o:k?Number(k.rate):0;}
function _ptNum(v){const s=_asciiDigits(String(v==null?'':v)).replace('٫','.').trim();return s===''?NaN:Number(s);}
function _ptMethod(m){return m==='transfer'?t('ptTransfer'):m==='other'?t('acrOther'):t('cashCash');}
// The entries the totals add: one part-timer or all, unpaid / paid / both, over the date range or the rides picked.
function _ptChosen(){
  const P=_pt();let L=P.shifts||[];
  if(P.who!=='all')L=L.filter(x=>x.part_timer_id===P.who);
  if(P.status==='unpaid')L=L.filter(x=>x.payout_id==null);else if(P.status==='paid')L=L.filter(x=>x.payout_id!=null);
  if(P.mode==='rides')return L.filter(x=>x.session_id&&P.sel.has(x.session_id));
  let f=P.from||'0000-01-01',to=P.to||'9999-12-31';if(f>to)[f,to]=[to,f];
  return L.filter(x=>x.work_date>=f&&x.work_date<=to);
}
function _ptSum(L){const rides=new Set();let h=0,m=0,owe=0,paid=0;L.forEach(x=>{const a=_ptAmt(x);h+=Number(x.hours)||0;m+=a;if(x.payout_id==null)owe+=a;else paid+=a;if(x.session_id)rides.add(x.session_id);});const r=v=>Math.round(v*100)/100;return{h:r(h),m:r(m),owe:r(owe),paid:r(paid),rides:rides.size,n:L.length};}
// hours logged per ride, for the person filter in force (shown on the picker)
function _ptRideHours(){const P=_pt(),o={};(P.shifts||[]).forEach(x=>{if(x.session_id&&(P.who==='all'||x.part_timer_id===P.who))o[x.session_id]=(o[x.session_id]||0)+(Number(x.hours)||0);});return o;}

// ── The people: staff accounts marked as part-timers ──
function _ptPeopleHtml(){
  const P=_pt(),ppl=P.people||[],taken=new Set(ppl.map(p=>p.user_id));
  const rows=ppl.map(p=>{
    if(P.editPerson===p.user_id)return`<div class="tm-op pt-person" data-pt="${esc(p.user_id)}">
      <input id="pt-ed-name" type="text" maxlength="80" value="${esc(_ptDr('ed-name',p.name))}" aria-label="${esc(t('nameLabel'))}" data-on-input="${_on('_ptSetDr','ed-name',_P('value'))}">
      ${_jvCatSel('pt-ed-cat',_ptDr('ed-cat',p.category||'part_timer'),'ed-cat')}${_jvPlaceSel('pt-ed-place',_ptDr('ed-place',p.place_id==null?'':String(p.place_id)),'ed-place')}${_pckKindSel('pt-ed-kind',_ptDr('ed-kind',p.kind_id==null?'':String(p.kind_id)),'ed-kind')}${S._pckDb?`<input id="pt-ed-rate" type="text" data-num inputmode="decimal" min="0" max="10000" step="0.5" value="${esc(_ptDr('ed-rate',p.own_rate==null?'':String(Number(p.own_rate))))}" placeholder="${esc(t('ptOwnRate'))}" aria-label="${esc(t('ptOwnRate'))}" data-on-input="${_on('_ptSetDr','ed-rate',_P('value'))}">`:''}
      ${_jvLink(p.user_id)?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_jvAdminUnlink',p.user_id)}">${t('jvUnlinkFor')}</button>`:S._jvDb!==false&&isAdmin()&&(P.accts||[]).some(x=>x.user_id===p.user_id)?`<button type="button" class="btn-sm btn-muted" id="jv-alink" data-on-click="${_on('_jvAdminLinkOpen',p.user_id)}">${t('jvLinkFor')}</button>`:''}
      <span class="tm-op-acts"><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptEditPerson',null)}">${t('cancelBtn')}</button><button type="button" class="btn-sm btn-green" data-on-click="${_on('_ptSavePerson',p.user_id)}">${t('saveBtn')}</button></span></div>`;
    const a=(P.accts||[]).find(x=>x.user_id===p.user_id);
    return`<div class="tm-op pt-person${p.active?'':' pt-off'}" data-pt="${esc(p.user_id)}">
      <strong>${esc(p.name)}</strong><span class="tm-pin on jv-lbl">${esc(_jvLabel(p))}</span>${S._pckDb&&!_jvVol(p)?(_ptKind(p.kind_id)?`<span class="tm-pin pck-kind">${esc(_ptKindName(p.kind_id))}</span>`:`<span class="tm-pin pck-warn pck-nokind">${esc(t('pckUsualNone'))}</span>`):''}${_ptOwn(p)!=null?`<span class="tm-pin on pt-own">${_money(_ptOwn(p))} ${esc(t('ptPerHour'))}</span>`:''}
      ${a&&a.email?`<span class="pt-mail">${esc(a.email)}</span>`:`<span class="tm-pin">${t('ptNoAccount')}</span>`}
      ${(()=>{const l=_jvLink(p.user_id);return l?`<span class="pt-mail jv-rider">${esc(t('jvRiderOf').replace('{0}',l.rider_name||''))} · ${esc(_ptH(l.total_hours))}</span>`:_jvVol(p)?`<span class="tm-pin jv-norider">${t('jvNoRider')}</span>`:'';})()}
      ${p.active?'':`<span class="tm-pin">${t('promoInactiveLabel')}</span>`}
      <span class="tm-op-acts">
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptEditPerson',p.user_id)}">${t('editBtn')}</button>
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptToggleActive',p.user_id)}">${p.active?t('ptDeactivate'):t('ptActivate')}</button>
      </span></div>`;}).join('');
  const free=(P.accts||[]).filter(a=>!taken.has(a.user_id));
  const add=free.length?`<div class="tm-add pt-add">
      <select id="pt-add-acct" class="filter-select" aria-label="${esc(t('ptPickAcct'))}" data-on-change="${_on('_ptSetAdd','addAcct',_P('value'))}"><option value="">${esc(t('ptPickAcct'))}</option>${free.map(a=>`<option value="${esc(a.user_id)}"${P.addAcct===a.user_id?' selected':''}>${esc(_ptAcctName(a))}${a.display_name&&a.email?' · '+esc(a.email):''}</option>`).join('')}</select>
      ${_jvCatSel('pt-add-cat',P.addCat||'part_timer','addCat')}${_jvPlaceSel('pt-add-place',P.addPlace||'','addPlace')}${_pckKindSel('pt-add-kind',P.addKind||'','addKind')}
      <button type="button" class="btn-sm btn-green" title="${esc(t('ptPeopleSub'))}" data-on-click="${_on('_ptAddPerson')}">${t('ptAdd')}</button>
    </div>`:`<div class="ca-sub pt-allin">${t('ptAllAdded')}</div>`;
  return`<div class="form-section tm-sec pt-people"><h2 class="form-title">${t('ptPeople')}</h2>
    <div class="tm-ops">${rows||_emptyState(t('ptNone'))}</div>${add}</div>`;
}
function _ptAcctName(a){return String((a&&a.display_name)||'').trim()||String((a&&a.email)||'').split('@')[0]||'—';}
function _ptSetAdd(k,v){_pt()[k]=String(v==null?'':v);}
// What is typed in the name and kind boxes, kept across a redraw (the page redraws on any load or save).
function _ptDr(k,dflt){const d=_pt().dr;return Object.prototype.hasOwnProperty.call(d,k)?d[k]:dflt;}
function _ptSetDr(k,v){_pt().dr[k]=String(v==null?'':v);}
function _ptEditPerson(id){const P=_pt();P.editPerson=id;delete P.dr['ed-name'];delete P.dr['ed-cat'];delete P.dr['ed-place'];delete P.dr['ed-kind'];delete P.dr['ed-rate'];renderTeam();}
async function _ptAddPerson(){
  const P=_pt(),a=(P.accts||[]).find(x=>x.user_id===P.addAcct);
  if(!a){const s=document.getElementById('pt-add-acct');if(s){_fieldErr(s,t('errFieldRequired'));s.focus();}return;}
  let name=_ptAcctName(a).slice(0,80);if(name.length<2)name=(name+'..').slice(0,2);
  if(P._wBusy)return;P._wBusy=true; // a second tap while the first add is out (the button stays until the redraw)
  const pl=_jvPlaceIn(P.addPlace),cat=P.addCat==='volunteer'?'volunteer':'part_timer';
  if(pl===false){const s=document.getElementById('pt-add-place');if(s){_fieldErr(s,t('jvPickPlace'));s.focus();}P._wBusy=false;return;}
  let r;try{r=await sb.from('part_timers').insert(_jvCols({user_id:a.user_id,name,active:true,category:cat,place_id:pl,...(S._pckDb?{kind_id:_pckKindIn(P.addKind,cat)}:{})})).select(_jvSel()).single();}finally{P._wBusy=false;}
  if(_writeErr(r,'part-timer add'))return;
  P.people=[...(P.people||[]),r.data].sort((x,y)=>String(x.name).localeCompare(String(y.name)));P.addAcct='';P.addKind='';
  const msg=_lgw(()=>t('ptAdded').replace('{0}',r.data.name));logAction(msg);toast(`${msg}`);renderTeam();
}
async function _ptSavePerson(id){
  const P=_pt(),p=_ptPerson(id);if(!p)return;
  const ni=document.getElementById('pt-ed-name'),name=String((ni&&ni.value)||'').trim().slice(0,80);
  if(name.length<2){if(ni){_fieldErr(ni,t('errFieldRequired'));ni.focus();}return;}
  const pl=_jvPlaceIn(_ptDr('ed-place',p.place_id==null?'':String(p.place_id))),cat=_ptDr('ed-cat',p.category||'part_timer')==='volunteer'?'volunteer':'part_timer';
  if(pl===false){const s=document.getElementById('pt-ed-place');if(s){_fieldErr(s,t('jvPickPlace'));s.focus();}return;}
  // their own rate per hour: empty = the kind's rate; a volunteer has none
  const ri=document.getElementById('pt-ed-rate'),rv=String(_ptDr('ed-rate',p.own_rate==null?'':String(Number(p.own_rate)))).trim(),rn=_ptNum(rv),was=p.own_rate==null?null:Number(p.own_rate);
  if(S._pckDb&&cat!=='volunteer'&&rv!==''&&!(rn>=0&&rn<=10000)){if(ri){_fieldErr(ri,t('ptErrRate'));ri.focus();}return;}
  const own=cat==='volunteer'||rv===''?null:Math.round(rn*100)/100;
  const r=await sb.from('part_timers').update(S._jvDb===false?{name}:{name,category:cat,place_id:pl,...(S._pckDb?{kind_id:_pckKindIn(_ptDr('ed-kind',p.kind_id==null?'':String(p.kind_id)),cat),own_rate:own}:{})}).eq('user_id',id).select(_jvSel()).single();
  if(_writeErr(r,'part-timer save'))return;
  Object.assign(p,r.data);P.editPerson=null;if(P.f.who===p.user_id)_ptRateSync();
  const msg=_lgw(()=>t('ptSaved').replace('{0}',p.name)),now=_ptOwn(p);logAction(_lgw(()=>S._pckDb&&now!==was?`${_lgwV(msg)} · ${t('ptOwnRate')}: ${now==null?'—':_money(now,_NOISO)}`:_lgwV(msg)));toast(`${msg}`);renderTeam();
}
async function _ptToggleActive(id){
  const p=_ptPerson(id);if(!p)return;
  const r=await sb.from('part_timers').update({active:!p.active}).eq('user_id',id).select(_jvSel()).single();
  if(_writeErr(r,'part-timer active'))return;
  Object.assign(p,r.data);logAction(_lgw(()=>`${p.active?t('ptActivate'):t('ptDeactivate')}: ${p.name}`));renderTeam();
}

// The category and place pickers of the add and edit rows (their choice kept in P[k] / P.dr[k] across redraws).
function _jvCatSel(id,cur,k){if(S._jvDb===false)return'';const set=k.startsWith('ed-')?'_ptSetDr':'_ptSetAdd';return`<select id="${id}" class="filter-select jv-cat" aria-label="${esc(t('jvCat'))}" data-on-change="${_on(set,k,_P('value'))}">${[['part_timer','ptOne'],['volunteer','jvCatVol']].map(([v,l])=>`<option value="${v}"${cur===v?' selected':''}>${esc(t(l))}</option>`).join('')}</select>`;}
function _jvPlaceSel(id,cur,k){const set=k.startsWith('ed-')?'_ptSetDr':'_ptSetAdd',pls=(_pt().places||[]).filter(x=>x.active||String(x.id)===cur);if(!pls.length)return'';const v=cur||String(pls[0].id);return`<select id="${id}" class="filter-select jv-place" aria-label="${esc(t('jvPlace'))}" data-on-change="${_on(set,k,_P('value'))}">${pls.map(x=>`<option value="${x.id}"${String(x.id)===v?' selected':''}>${esc(x.name)}</option>`).join('')}</select>`;}
// the place id to save: the picked one, else the first active place, null when there is no list; false for a place gone
function _jvPlaceIn(v){const pls=_pt().places||[];if(!pls.length)return null;if(v===''||v==null){const f=pls.find(x=>x.active);return f?f.id:null;}const x=pls.find(q=>String(q.id)===String(v));return x?x.id:false;}
async function _jvAdminUnlink(uid){
  const p=_ptPerson(uid);if(!p)return;
  if(!await askConfirm({title:t('jvUnlinkFor'),body:esc(p.name),confirmLabel:t('jvUnlink'),confirmClass:'btn-red'}))return;
  const r=await sb.rpc('staff_unlink_rider',{p_user:uid});if(_writeErr(r,'rider unlink'))return;
  _pt().links.delete(uid);if(S._tpy){S._tpy.vh={};S._tpy.ask.clear();}logAction(_lgw(()=>`${t('jvUnlinkFor')}: ${p.name}`));toast(t('jvUnlinked'));renderTeam();
}
// An admin links the account to a rider account picked from the riders list (the user, 2026-12-13: "allow admins to link
// too"); staff_admin_link_rider (20261213260000) checks admin, follows a merged account and refuses one linked elsewhere.
function _jvAdminLinkOpen(uid){
  const p=_ptPerson(uid);if(!p)return;S._jvAl=uid;
  const m=document.getElementById('confirm-modal');if(!m)return;m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_jvAlBack',_EV,_EL)}"><div class="confirm-box vm-dlg" role="dialog" aria-modal="true" aria-labelledby="jv-al-t">
    <div class="cmy-rej-head"><div class="cmy-minw0"><div id="jv-al-t" class="chrome-dt">${esc(t('jvLinkTitle').replace('{0}',p.name||''))}</div></div><button type="button" data-on-click="${_on('closeConfirm')}" aria-label="${esc(t('closeBtn'))}" class="chrome-x x-close">&times;</button></div>
    <div class="vm-dlg-b"><input id="jv-al-q" class="vm-in" type="text" autocomplete="off" aria-label="${esc(t('jvLinkFind'))}" placeholder="${esc(t('jvLinkFind'))}" data-on-input="${_on('_jvAdminLinkQ',_P('value'))}"><div id="jv-al-res" class="vm-res"></div></div></div></div>`;
  setTimeout(()=>document.getElementById('jv-al-q')?.focus(),40);
}
function _jvAlBack(event,el){if(event.target===el)closeConfirm();}
// the riders found by name, email or mobile (the Volunteers section's search, kept here so neither part pulls the other into the core)
function _jvFind(q){
  q=String(q||'').trim().toLowerCase();if(q.length<2)return[];
  const d=_asciiDigits(q).replace(/\D/g,'');
  return _sxTop((S.customers||[]).filter(c=>!c.merged_into&&(_sxHit([c.name,c.email],q)||(d.length>=4&&_phoneHit(c.phone,q)))),q,20);
}
function _jvAdminLinkQ(q){
  const h=document.getElementById('jv-al-res');if(!h)return;
  h.innerHTML=_jvFind(q).map(c=>`<div class="vm-res-row"><span class="vm-who"><b>${esc(c.name||'')}</b><span class="am-meta"> <bdi>${esc(c.phone||c.email||'')}</bdi></span></span><button type="button" class="btn-sm btn-primary" data-on-click="${_on('_jvAdminLink',c.id)}">${esc(t('jvLinkPick'))}</button></div>`).join('')||(String(q||'').trim().length>=2?`<div class="am-meta">${esc(t('jvLinkNone'))}</div>`:'');
}
async function _jvAdminLink(cid){
  const uid=S._jvAl,p=_ptPerson(uid);if(!p||S._jvAlBusy)return;S._jvAlBusy=true;
  let r;try{r=await sb.rpc('staff_admin_link_rider',{p_user:uid,p_customer:cid});}catch(e){r={error:e};}finally{S._jvAlBusy=false;}
  if(_writeErr(r,'rider link'))return;
  const d=r.data||{};
  if(!d.ok){toast(t(d.error==='RIDER_TAKEN'?'jvTaken':'errConnection'),'error');return;}
  closeConfirm();
  const ln=await sb.rpc('staff_crew_links').then(x=>x,e=>({error:e}));
  const P=_pt();if(ln&&!ln.error)P.links=new Map((ln.data||[]).map(x=>[x.user_id,x]));else P.links.set(uid,{user_id:uid,customer_id:d.id,rider_name:d.name,total_hours:0});
  if(S._tpy){S._tpy.vh={};S._tpy.ask.clear();} // Payroll's month reads the linked rider's hours
  const m=_lgw(()=>t('jvLinkedFor').replace('{0}',p.name||'').replace('{1}',d.name||''));logAction(m);toast(m);renderTeam();
}

// ── Places: where part-timers and volunteers work ──
function _jvPlacesHtml(){
  if(S._jvDb===false)return'';
  const P=_pt(),ps=P.places||[];
  const rows=ps.map(x=>{
    if(P.editPlace===x.id)return`<div class="tm-op pt-kind jv-place-row" data-place="${x.id}">
      <input id="pt-ep-name" type="text" maxlength="60" value="${esc(_ptDr('ep-name',x.name))}" aria-label="${esc(t('jvPlace'))}" data-on-input="${_on('_ptSetDr','ep-name',_P('value'))}">
      ${_pckPlRowHtml(x)}
      <span class="tm-op-acts"><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_jvEditPlace',null)}">${t('cancelBtn')}</button><button type="button" class="btn-sm btn-green" data-on-click="${_on('_jvSavePlace',x.id)}">${t('saveBtn')}</button></span></div>`;
    return`<div class="tm-op pt-kind jv-place-row${x.active?'':' pt-off'}" data-place="${x.id}">
      <strong>${esc(x.name)}</strong>${S._pckDb?(x.lat!=null?`<span class="tm-pin on pck-loc">${esc(t('pckPlaceSet').replace('{0}',String(x.radius_m||300)))}</span>`:`<span class="tm-pin pck-warn pck-loc">${esc(t('pckPlaceNone'))}</span>`):''}${x.active?'':`<span class="tm-pin">${t('promoInactiveLabel')}</span>`}
      <span class="tm-op-acts">
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_jvEditPlace',x.id)}">${t('editBtn')}</button>
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_jvTogglePlace',x.id)}">${x.active?t('ptDeactivate'):t('ptActivate')}</button>
      </span></div>`;}).join('');
  return`<div class="form-section tm-sec jv-places"><h2 class="form-title">${t('jvPlaces')}</h2>
    <div class="tm-ops">${rows||_emptyState(t('jvPlaceNone'))}</div>
    <div class="tm-add pt-add">
      <input id="pt-np-name" type="text" maxlength="60" value="${esc(_ptDr('np-name',''))}" placeholder="${esc(t('jvPlacePh'))}" aria-label="${esc(t('jvPlace'))}" data-on-input="${_on('_ptSetDr','np-name',_P('value'))}">
      <button type="button" class="btn-sm btn-green" title="${esc(t('jvPlacesSub'))}" data-on-click="${_on('_jvAddPlace')}">${t('jvPlaceAdd')}</button>
    </div></div>`;
}
function _jvEditPlace(id){const P=_pt();P.editPlace=id;delete P.dr['ep-name'];delete P.dr['ep-ll'];delete P.dr['ep-r'];renderTeam();}
function _jvPlaceName(nid,selfId){
  const ni=document.getElementById(nid),name=String((ni&&ni.value)||'').trim().replace(/\s+/g,' ').slice(0,60);
  if(name.length<2){if(ni){_fieldErr(ni,t('errFieldRequired'));ni.focus();}return null;}
  if((_pt().places||[]).some(x=>x.id!==selfId&&String(x.name).trim().toLowerCase()===name.toLowerCase())){if(ni){_fieldErr(ni,t('jvPlaceDup').replace('{0}',name));ni.focus();}return null;}
  return name;
}
async function _jvAddPlace(){
  const P=_pt(),name=_jvPlaceName('pt-np-name',null);if(!name)return;
  if(P._wBusy)return;P._wBusy=true;
  let r;try{r=await sb.from('part_timer_places').insert({name,active:true}).select(_pckPlSel()).single();}finally{P._wBusy=false;}
  if(_writeErr(r,'place add'))return;
  P.places=[...(P.places||[]),r.data].sort((a,b)=>String(a.name).localeCompare(String(b.name)));delete P.dr['np-name'];
  const msg=_lgw(()=>t('jvPlaceAdded').replace('{0}',r.data.name));logAction(msg);toast(msg);renderTeam();
}
async function _jvSavePlace(id){
  const P=_pt(),x=_jvPlace(id);if(!x)return;
  const name=_jvPlaceName('pt-ep-name',id);if(!name)return;
  const pt=_pckPlIn(x);if(!pt)return; // the point and the radius (20261224230000)
  const r=await sb.from('part_timer_places').update({name,...pt}).eq('id',id).select(_pckPlSel()).single();
  if(_writeErr(r,'place save'))return;
  Object.assign(x,r.data);P.editPlace=null;
  const msg=_lgw(()=>t('jvPlaceSaved').replace('{0}',x.name));logAction(msg);toast(msg);renderTeam();
}
async function _jvTogglePlace(id){
  const x=_jvPlace(id);if(!x)return;
  const r=await sb.from('part_timer_places').update({active:!x.active}).eq('id',id).select(_pckPlSel()).single();
  if(_writeErr(r,'place active'))return;
  Object.assign(x,r.data);logAction(_lgw(()=>`${x.active?t('ptActivate'):t('ptDeactivate')}: ${x.name}`));renderTeam();
}

// ── Kinds of work, each with its rate per hour ──
function _ptKindsHtml(){
  const P=_pt(),ks=P.kinds||[];
  const rows=ks.map(k=>{
    if(P.editKind===k.id)return`<div class="tm-op pt-kind" data-kind="${k.id}">
      <input id="pt-ek-name" type="text" maxlength="60" value="${esc(_ptDr('ek-name',k.name))}" aria-label="${esc(t('ptKind'))}" data-on-input="${_on('_ptSetDr','ek-name',_P('value'))}">
      <input id="pt-ek-rate" type="text" data-num inputmode="decimal" min="0" max="10000" step="0.5" value="${esc(_ptDr('ek-rate',String(Number(k.rate))))}" aria-label="${esc(t('ptRate'))}" data-on-input="${_on('_ptSetDr','ek-rate',_P('value'))}">
      <span class="tm-op-acts"><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptEditKind',null)}">${t('cancelBtn')}</button><button type="button" class="btn-sm btn-green" data-on-click="${_on('_ptSaveKind',k.id)}">${t('saveBtn')}</button></span></div>`;
    return`<div class="tm-op pt-kind${k.active?'':' pt-off'}" data-kind="${k.id}">
      <strong>${esc(k.name)}</strong><span class="tm-pin on">${_money(k.rate)} ${esc(t('ptPerHour'))}</span>
      ${k.active?'':`<span class="tm-pin">${t('promoInactiveLabel')}</span>`}
      <span class="tm-op-acts">
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptEditKind',k.id)}">${t('editBtn')}</button>
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptToggleKind',k.id)}">${k.active?t('ptDeactivate'):t('ptActivate')}</button>
      </span></div>`;}).join('');
  return`<div class="form-section tm-sec pt-kinds"><h2 class="form-title">${t('ptKinds')}</h2>
    <div class="tm-ops">${rows||_emptyState(t('ptKindNone'))}</div>
    <div class="tm-add pt-add">
      <input id="pt-nk-name" type="text" maxlength="60" value="${esc(_ptDr('nk-name',''))}" placeholder="${esc(t('ptKindPh'))}" aria-label="${esc(t('ptKind'))}" data-on-input="${_on('_ptSetDr','nk-name',_P('value'))}">
      <input id="pt-nk-rate" type="text" data-num inputmode="decimal" min="0" max="10000" step="0.5" value="${esc(_ptDr('nk-rate',''))}" placeholder="${esc(t('ptRate'))}" aria-label="${esc(t('ptRate'))}" data-on-input="${_on('_ptSetDr','nk-rate',_P('value'))}">
      <button type="button" class="btn-sm btn-green" data-on-click="${_on('_ptAddKind')}">${t('ptKindAdd')}</button>
    </div></div>`;
}
function _ptEditKind(id){const P=_pt();P.editKind=id;delete P.dr['ek-name'];delete P.dr['ek-rate'];renderTeam();}
// name and rate of the add row or the edit row, checked; null when a field was refused
function _ptKindFields(nid,rid,selfId){
  const ni=document.getElementById(nid),ri=document.getElementById(rid);
  const name=String((ni&&ni.value)||'').trim().replace(/\s+/g,' ').slice(0,60),rate=_ptNum(ri&&ri.value);
  if(name.length<2){if(ni){_fieldErr(ni,t('errFieldRequired'));ni.focus();}return null;}
  if((_pt().kinds||[]).some(k=>k.id!==selfId&&String(k.name).trim().toLowerCase()===name.toLowerCase())){if(ni){_fieldErr(ni,t('ptKindDup').replace('{0}',name));ni.focus();}return null;}
  if(!(rate>=0&&rate<=10000)){if(ri){_fieldErr(ri,t('ptErrRate'));ri.focus();}return null;}
  return{name,rate:Math.round(rate*100)/100};
}
async function _ptAddKind(){
  const P=_pt(),v=_ptKindFields('pt-nk-name','pt-nk-rate',null);if(!v)return;
  if(P._wBusy)return;P._wBusy=true; // a double tap added the kind twice: the name check reads the list the first insert had not joined yet
  let r;try{r=await sb.from('part_timer_kinds').insert({...v,active:true}).select('id,name,rate,active').single();}finally{P._wBusy=false;}
  if(_writeErr(r,'part-timer kind add'))return;
  P.kinds=[...(P.kinds||[]),r.data].sort((a,b)=>String(a.name).localeCompare(String(b.name)));delete P.dr['nk-name'];delete P.dr['nk-rate'];
  const msg=_lgw(()=>t('ptKindAdded').replace('{0}',r.data.name));logAction(_lgw(()=>`${_lgwV(msg)} · ${_money(r.data.rate,_NOISO)}`));toast(`${msg}`);renderTeam();
}
async function _ptSaveKind(id){
  const P=_pt(),k=_ptKind(id);if(!k)return;
  const v=_ptKindFields('pt-ek-name','pt-ek-rate',id);if(!v)return;
  const r=await sb.from('part_timer_kinds').update(v).eq('id',id).select('id,name,rate,active').single();
  if(_writeErr(r,'part-timer kind save'))return;
  Object.assign(k,r.data);P.editKind=null;if(P.f.kind===String(k.id))_ptRateSync();
  const msg=_lgw(()=>t('ptKindSaved').replace('{0}',k.name));logAction(_lgw(()=>`${_lgwV(msg)} · ${_money(k.rate,_NOISO)}`));toast(`${msg}`);renderTeam();
}
async function _ptToggleKind(id){
  const k=_ptKind(id);if(!k)return;
  const r=await sb.from('part_timer_kinds').update({active:!k.active}).eq('id',id).select('id,name,rate,active').single();
  if(_writeErr(r,'part-timer kind active'))return;
  Object.assign(k,r.data);logAction(_lgw(()=>`${k.active?t('ptActivate'):t('ptDeactivate')}: ${k.name}`));renderTeam();
}

// ── Log hours ──
function _ptLogHtml(){
  const P=_pt(),f=P.f,today=todayStr();
  if(!f.sid&&!P.editId&&f.dateAuto!==false)f.date=today;
  // volunteers too (the user, 2026-12-17: "why can't i give hours to volunteers?"): theirs go to their rider account
  const ppl=(P.editId?_jvPaid():(P.people||[])).filter(p=>p.active||p.user_id===f.who),ks=(P.kinds||[]).filter(k=>k.active||String(k.id)===f.kind);
  const lo=_ksaDaysAgo(120),hi=_ksaDayOf(Date.now()+30*86400000);
  const ss=_ptSessions().filter(s=>{const d=_ptDay(s);return d>=lo&&d<=hi||s.id===f.sid;}).sort((a,b)=>(_ptDay(b)+_sessStart(b)).localeCompare(_ptDay(a)+_sessStart(a)));
  const vp=_ptPerson(f.who),vol=_jvVol(vp)&&!P.editId,ln=vol?_jvLink(vp.user_id):null;
  const volBox=vol?`<div class="form-group pt-vol-to" id="pt-vol-to"><label>${esc(t('jvToVolHours'))}</label>${ln?`<div class="pt-mail jv-rider">${esc(t('jvRiderOf').replace('{0}',ln.rider_name||''))} · ${esc(_ptH(ln.total_hours))}</div>`:`<div class="pt-vol-nolink"><span class="tm-pin jv-norider">${esc(t('jvNoRider'))}</span>${isAdmin()?`<button type="button" class="btn-sm btn-muted" id="pt-vol-link" data-on-click="${_on('_jvAdminLinkOpen',vp.user_id)}">${esc(t('jvLinkFor'))}</button>`:''}</div>`}</div>`:'';
  return`<div class="form-section tm-sec pt-log" id="pt-log"><h2 class="form-title">${P.editId?t('ptEditEntry'):t('ptLog')}</h2>
    ${ks.length||vol?'':`<div class="tm-note">${t('ptKindNone')}</div>`}
    <div class="form-row">
      <div class="form-group"><label for="pt-who">${t('ptWho')}</label><select id="pt-who" class="filter-select" data-on-change="${_on('_ptPickWho',_P('value'))}"><option value="">${esc(t('ptPickWho'))}</option>${ppl.map(p=>`<option value="${esc(p.user_id)}"${f.who===p.user_id?' selected':''}>${esc(p.name)}${_jvVol(p)?' · '+esc(_jvLabel(p)):''}</option>`).join('')}</select></div>
      ${vol?volBox:`<div class="form-group"><label for="pt-kind">${t('ptKind')}</label><select id="pt-kind" class="filter-select" data-on-change="${_on('_ptPickKind',_P('value'))}"><option value="">${esc(t('ptPickKind'))}</option>${ks.map(k=>`<option value="${k.id}"${String(k.id)===f.kind?' selected':''}>${esc(k.name)} · ${esc(_money(k.rate,_NOISO))}</option>`).join('')}</select></div>`}
    </div>
    <div class="form-row">
      <div class="form-group"><label for="pt-sid-spk">${t('ptRide')}</label>${_spk(`<select id="pt-sid" class="filter-select" aria-label="${esc(t('ptRide'))}" data-on-change="${_on('_ptPickRide',_P('value'))}"><option value="">${esc(t('ptNoRide'))}</option>${ss.map(s=>`<option value="${esc(s.id)}"${f.sid===s.id?' selected':''}>${esc(_ptSessLabel(s))}</option>`).join('')}</select>`)}</div>
      <div class="form-group"><label for="pt-date">${t('colDate')}</label><input id="pt-date" type="date" value="${esc(f.date||today)}"${f.sid?' disabled':''} data-on-change="${_on('_ptF','date',_P('value'))}"></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label for="pt-hours">${t('ptHours')}</label><input id="pt-hours" type="text" data-num inputmode="decimal" min="0.25" max="24" step="0.25" value="${esc(f.hours)}" data-on-input="${_on('_ptF','hours',_P('value'))}"></div>
      ${vol?'':`<div class="form-group"><label for="pt-rate">${t('ptRate')}</label><input id="pt-rate" type="text" data-num inputmode="decimal" min="0" max="10000" step="0.5" value="${esc(f.rate)}" data-on-input="${_on('_ptF','rate',_P('value'))}"></div>`}
    </div>
    <div class="form-group pt-note-g"><label for="pt-note">${t('ptNote')}</label><input id="pt-note" type="text" maxlength="300" value="${esc(f.note)}" data-on-input="${_on('_ptF','note',_P('value'))}"></div>
    <div class="pt-log-foot"><span class="pt-amt" id="pt-amt" aria-live="polite">${vol?'':_ptAmtText(f)}</span>
      ${P.editId?`<button type="button" class="btn-secondary" data-on-click="${_on('_ptCancelEdit')}">${t('cancelBtn')}</button>`:''}
      <button type="button" class="btn-primary" data-on-click="${_on('_ptSaveShift')}">${P.editId?t('saveBtn'):t('ptSaveHours')}</button></div>
  </div>`;
}
function _ptAmtText(f){const h=_ptNum(f.hours),r=_ptNum(f.rate),a=h*r;return isFinite(a)&&a>=0?esc(t('ptAmountIs').replace('{0}',String(h)).replace('{1}',_money(r,_NOISO)).replace('{2}',_money(a,_NOISO))):'';}
// A field of the form, kept as typed so a redraw (a ride picked below) does not lose it.
function _ptF(k,v){
  const P=_pt();P.f[k]=String(v==null?'':v);
  if(k==='date')P.f.dateAuto=false;
  if((k==='hours'||k==='rate')&&!_jvVol(_ptPerson(P.f.who))){const el=document.getElementById('pt-amt');if(el)el.textContent=new DOMParser().parseFromString(_ptAmtText(P.f)||'<p></p>','text/html').body.textContent;}
}
function _ptRateSync(){const P=_pt(),k=_ptKind(Number(P.f.kind));if(k&&!P.editId)P.f.rate=String(_ptRateOf(_ptPerson(P.f.who),k));} // the person or the kind in the form got another rate
function _ptPickWho(v){const P=_pt(),k=_ptKind(Number(P.f.kind));P.f.who=v||'';if(k&&!P.editId)P.f.rate=String(_ptRateOf(_ptPerson(P.f.who),k));renderTeam();} // the rate follows the person: their own, else the kind's
function _ptPickKind(v){const P=_pt(),k=_ptKind(Number(v));P.f.kind=k?String(k.id):'';if(k)P.f.rate=String(_ptRateOf(_ptPerson(P.f.who),k));renderTeam();} // the person's own rate or the kind's, changeable for this entry
function _ptPickRide(v){const P=_pt(),s=v?_sessGet(v):null;P.f.sid=s?s.id:'';if(s)P.f.date=_ptDay(s);renderTeam();}
function _ptCancelEdit(){const P=_pt();P.editId=null;P.f={...P.f,sid:'',hours:'',note:'',date:todayStr(),dateAuto:true};renderTeam();}
function _ptEditShift(id){
  const P=_pt(),x=(P.shifts||[]).find(s=>s.id===id);if(!x||x.payout_id!=null)return;
  P.editId=id;P.f={who:x.part_timer_id,kind:x.kind_id!=null?String(x.kind_id):'',sid:x.session_id||'',date:x.work_date,hours:String(Number(x.hours)),rate:String(Number(x.rate)),note:x.note||''};
  renderTeam();setTimeout(()=>document.getElementById('pt-log')?.scrollIntoView({behavior:_sb(),block:'start'}),50);
}
async function _ptSaveShift(force){
  const P=_pt(),f=P.f,p=_ptPerson(f.who),k=_ptKind(Number(f.kind));
  if(!p){const s=document.getElementById('pt-who');if(s){_fieldErr(s,t('ptErrWho'));s.focus();}return;}
  if(_jvVol(p)&&!P.editId)return _ptSaveVol(p);
  if(!k){const s=document.getElementById('pt-kind');if(s){_fieldErr(s,t('ptErrKind'));s.focus();}return;}
  const hours=_ptNum(f.hours),rate=_ptNum(f.rate);
  if(!(hours>0&&hours<=24)){const i=document.getElementById('pt-hours');if(i){_fieldErr(i,t('ptErrHours'));i.focus();}return;}
  if(!(rate>=0&&rate<=10000)){const i=document.getElementById('pt-rate');if(i){_fieldErr(i,t('ptErrRate'));i.focus();}return;}
  const s=f.sid?_sessGet(f.sid):null,date=s?_ptDay(s):String(f.date||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){const i=document.getElementById('pt-date');if(i){_fieldErr(i,t('errFieldRequired'));i.focus();}return;}
  // the same person on the same ride twice is most often a double tap: ask first
  if(s&&!force&&!P.editId){
    const had=(P.shifts||[]).filter(x=>x.part_timer_id===p.user_id&&x.session_id===s.id).reduce((n,x)=>n+(Number(x.hours)||0),0);
    if(had>0){confirmDialog({title:t('ptLog'),body:esc(t('ptDupShift').replace('{0}',p.name).replace('{1}',String(had))),confirmLabel:t('ptLogAgain'),confirmClass:'btn-primary',onConfirm:()=>_ptSaveShift(true)});return;}
  }
  const row={part_timer_id:p.user_id,kind_id:k.id,work_date:date,session_id:s?s.id:null,hours:Math.round(hours*100)/100,rate:Math.round(rate*100)/100,note:String(f.note||'').trim().slice(0,300)};
  // One save at a time: a double tap on Save hours logged the hours twice (the same-ride question only
  // reads entries already back, and an entry without a ride is not asked about at all).
  if(P._wBusy)return;P._wBusy=true;
  let r;try{r=P.editId?await sb.from('part_timer_shifts').update(row).eq('id',P.editId).select(_PT_SHIFT_COLS).single()
    :await sb.from('part_timer_shifts').insert(row).select(_PT_SHIFT_COLS).single();}finally{P._wBusy=false;}
  if(_writeErr(r,'part-timer hours'))return;
  const was=P.editId;
  P.shifts=[r.data,...(P.shifts||[]).filter(x=>x.id!==r.data.id)].sort((a,b)=>String(b.work_date).localeCompare(String(a.work_date)));
  P.editId=null;P.f={...f,sid:'',hours:'',note:''};
  const msg=_lgw(()=>(was?t('ptUpdated'):t('ptLogged')).replace('{0}',String(row.hours)).replace('{1}',p.name));
  logAction(_lgw(()=>`${_lgwV(msg)} · ${k.name} · ${date}${s?' · '+_ptSessLabel(s):''} · ${_money(_ptAmt(r.data),_NOISO)}`));toast(`${msg}`);renderTeam();
}
// A volunteer's hours (2026-12-17): to the rider account their staff account links, as the Volunteers section adds hours
// (staff_volunteer_hours_add), with no session so no free ride, certificate or event badge (volunteer nights are hours only).
// A row staff_crew_volunteer_hours refused because the night's hours for them were logged minutes ago.
function _ptTwice(x){return/ALREADY_LOGGED/.test(String((x&&x.error)||''));}
// again (true): the night has hours for them already and the admin said log these as well.
async function _ptSaveVol(p,again){
  const P=_pt(),f=P.f,ln=_jvLink(p.user_id);
  if(!ln||!ln.customer_id){const b=document.getElementById('pt-vol-link')||document.getElementById('pt-who');if(b){_fieldErr(b,t('jvNoRider'));b.focus();}return;}
  const hours=_ptNum(f.hours);
  if(!(hours>0&&hours<=24)){const i=document.getElementById('pt-hours');if(i){_fieldErr(i,t('ptErrHours'));i.focus();}return;}
  const s=f.sid?_sessGet(f.sid):null,date=s?_ptDay(s):String(f.date||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)){const i=document.getElementById('pt-date');if(i){_fieldErr(i,t('errFieldRequired'));i.focus();}return;}
  const note=[_jvLabel(p),s?_ptSessLabel(s):'',String(f.note||'').trim()].filter(Boolean).join(' · ').slice(0,300);
  if(P._wBusy)return;P._wBusy=true;
  // A ride picked: the hours are that night's (staff_crew_volunteer_hours, crew_session_id), as the close-out writes them,
  // so the rota's mark and the close-out's "already logged" question see them (full review 2026-12-22, app50-2).
  const h2=Math.round(hours*100)/100,typed=String(f.note||'').trim().slice(0,200);
  let r;try{r=s?await sb.rpc('staff_crew_volunteer_hours',{p_session:s.id,p_rows:[{user_id:p.user_id,hours:h2,...(typed?{note:typed}:{})}],...(again===true?{p_again:true}:{})})
    :await sb.rpc('staff_volunteer_hours_add',{p_customer:ln.customer_id,p_hours:h2,p_on:date,p_session:null,p_note:note});}catch(e){r={error:e};}finally{P._wBusy=false;}
  if(_writeErr(r,'volunteer hours'))return;
  if(s&&r.data&&Array.isArray(r.data.failed)&&r.data.failed.length){
    if(again!==true&&r.data.failed.some(_ptTwice)){confirmDialog({title:t('ptLog'),body:esc(t('ptcDup').replace('{0}',p.name)),confirmLabel:esc(t('ptLogAgain')),confirmClass:'btn-primary',onConfirm:()=>_ptSaveVol(p,true)});return;}
    toast(t('jvVolFailed').replace('{0}',p.name),'error');return;}
  const tot=r.data&&r.data.total!=null?Number(r.data.total):null;if(tot!=null)ln.total_hours=tot;else if(s)ln.total_hours=Math.round(((Number(ln.total_hours)||0)+h2)*100)/100;
  if(s&&S._rta){S._rta.vhAsk.delete(String(s.id));delete S._rta.vh[String(s.id)];} // the rota reads the night again
  if(S._tpy){S._tpy.vh={};S._tpy.ask.clear();} // and Payroll its month
  P.f={...f,sid:'',hours:'',note:''};
  const msg=_lgw(()=>t('ptLogged').replace('{0}',String(h2)).replace('{1}',p.name));
  logAction(_lgw(()=>`${_lgwV(msg)} · ${t('jvToVolHours')} · ${ln.rider_name||''} · ${date}${s?' · '+_ptSessLabel(s)+(typed?' · '+typed:''):''}`));toast(msg);renderTeam();
}
function _ptDelShift(id){
  const P=_pt(),x=(P.shifts||[]).find(s=>s.id===id);if(!x||x.payout_id!=null)return;
  confirmDialog({title:t('ptDelAsk'),body:esc(`${_ptName(x.part_timer_id)} · ${shortDate(x.work_date)} · ${_ptH(x.hours)} · ${_money(_ptAmt(x),_NOISO)}`),confirmLabel:t('deleteBtn'),confirmClass:'btn-red',onConfirm:async()=>{
    const r=await sb.from('part_timer_shifts').delete().eq('id',id);
    if(_writeErr(r,'part-timer hours delete'))return;
    P.shifts=(P.shifts||[]).filter(s=>s.id!==id);if(P.editId===id)_ptCancelEdit();
    logAction(_lgw(()=>`${t('ptDeleted')}: ${_ptName(x.part_timer_id)} · ${x.work_date} · ${_ptH(x.hours)} · ${_money(_ptAmt(x),_NOISO)}`));toast(`${t('ptDeleted')}`);renderTeam();
  }});
}

// ── The part-timers' hours at a close-out (the owner, 2026-11-08: "when closing out a jcc or petromin session ask for
// part timers to add them their hours, to choose from them and their task and the number of hours and allow to add
// multiple part timers"). Over the night's summary, after Close out on a JCC or Petromin session, and from the summary's
// own button: one line per part-timer (the same person twice for two kinds of work), each a kind of work and its hours,
// saved as entries on the session and its day at the kind's rate, as Team > Part-timers logs them. Admins only, as the
// tables are; nothing is asked when there is no active part-timer or kind of work. Skip leaves the hours for Team.
function _ptcFor(s){return !!s&&isAdmin()&&['jcc','petromin'].includes(_rideKind(s));}
// crew (2026-11-18): the user ids on tonight's crew, handed in by the close-out (the desk part) and the summary's button;
// the active part-timers among them not logged on this night yet come first, each with the night's hours, all editable.
async function _ptcOpen(sid,crew){
  const s=_sessGet(sid);if(!_ptcFor(s)||!sb)return;
  _draftReg('ptc','',_ptcDirty,_ptcClose); // the hours typed over any section (s10, item 40)
  const[a,k,h,pl,ln,ck]=await Promise.all([_jvPeopleRead(),
    sb.from('part_timer_kinds').select('id,name,rate,active').order('name'),
    sb.from('part_timer_shifts').select(_PT_SHIFT_COLS).eq('session_id',sid),
    sb.from('part_timer_places').select('id,name,active').then(x=>x,e=>({error:e})),
    sb.rpc('staff_crew_links',{p_session:sid}).then(x=>x,e=>({error:e})),
    sb.from('part_timer_clock').select('part_timer_id,in_at').is('out_at',null).is('voided_at',null).gte('in_at',new Date(Date.now()-432e5).toISOString()).then(x=>x,e=>({error:e}))]);
  const err=[a,k,h].map(x=>x&&x.error).find(Boolean);
  if(err){if(!_ptMissing(err)){console.error('part-timers at close-out',err);toast(t('errConnection'),'error');}return;}
  const kinds=(k.data||[]).filter(x=>x.active),links=new Map(ln&&!ln.error?(ln.data||[]).map(x=>[x.user_id,x]):[]);
  // the 2026-12-13 list: every active part-timer (when there is a kind of work to pay them by) and every active volunteer
  const people=(a.data||[]).filter(p=>p.active&&(_jvVol(p)||kinds.length));
  if(!people.length)return;
  const places=new Map(((pl&&!pl.error&&pl.data)||[]).map(x=>[x.id,x.name]));
  const had=(h.data||[]).filter(x=>x.session_id===sid),hrs=_ptcNightH(s),crewSet=new Set(Array.isArray(crew)?crew.map(String):[]);
  const ckIn=new Map(ck&&!ck.error?(ck.data||[]).map(x=>[x.part_timer_id,x.in_at]):[]); // checked in now (20261224230000)
  const volHad=p=>Number((links.get(p.user_id)||{}).night_hours)||0,logged=p=>_jvVol(p)?volHad(p)>0:had.some(x=>x.part_timer_id===p.user_id);
  // part-timers first, then volunteers; tonight's crew not logged yet ticked
  const ord=[...people.filter(p=>!_jvVol(p)),...people.filter(_jvVol)];
  S._ptc={sid,kinds,links,places,ckIn,people:ord,names:new Map((a.data||[]).map(p=>[p.user_id,p.name])),had,
    rota:_crw().got.has(String(sid))?new Set(_crwOf(sid).map(x=>String(x.staff_user_id))):null, // tonight's crew as read (T14): marks only, nothing automatic
    rows:ord.map(p=>({who:p.user_id,vol:_jvVol(p),on:crewSet.has(p.user_id)&&!logged(p)&&!ckIn.has(p.user_id)&&(!_jvVol(p)||links.has(p.user_id)),kind:kinds.length===1?String(kinds[0].id):'',hours:hrs})),dup:false,busy:false};
  _ptcDraw();
}
// The night's hours from its times ("20:00 - 23:00" is 3; past midnight counts on), to the quarter hour; '' when unknown.
function _ptcNightH(s){const m=String((parseSlots(s.bike_slots)||{})._time||'').match(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/);if(!m)return'';let h=(m[3]*60+ +m[4]-m[1]*60-m[2])/60;if(h<=0)h+=24;return String(Math.round(h*4)/4);}
function _ptcKind(C,id){return C.kinds.find(k=>String(k.id)===String(id))||null;}
function _ptcPerson(C,uid){return C.people.find(p=>p.user_id===uid)||null;}
function _ptcLabel(C,p){const pl=C.places.get(p.place_id),v=_jvVol(p);return pl?t(v?'jvLblVol':'jvLblPt').replace('{0}',pl):t(v?'jvCatVol':'ptOne');}
function _ptcTotalText(){
  const C=S._ptc;let h=0,m=0,vh=0;
  (C?C.rows:[]).forEach(r=>{if(!r.on)return;const n=_ptNum(r.hours);if(!(n>0))return;if(r.vol){vh+=n;return;}const k=_ptcKind(C,r.kind);if(k){h+=n;m+=n*_ptRateOf(_ptcPerson(C,r.who),k);}});
  return[h>0?`${t('ptTotal')}: ${_ptH(h)} · ${_money(m,_NOISO)}`:'',vh>0?`${t('jvVolTotal')}: ${_ptH(vh)}`:''].filter(Boolean).join(' · ');
}
function _ptcDraw(){
  const C=S._ptc;if(!C)return;
  let m=document.getElementById('ptc-modal');
  if(!m){m=document.createElement('div');m.id='ptc-modal';document.body.appendChild(m);}
  const s=_sessGet(C.sid)||{};
  // One line a person: a tick for who worked, the kind of work (part-timers) and the hours, each field in its own cell so
  // its error message stays under it. A volunteer without a rider account cannot be ticked: their hours would have no home.
  const row=(r,i)=>{const p=_ptcPerson(C,r.who)||{},noRider=r.vol&&!C.links.has(r.who);return`<div class="ptc-row jv-row${r.on?' jv-on':''}${noRider?' jv-dis':''}" data-who="${esc(r.who)}">
      <label class="ptc-f ptc-who jv-tick"><input type="checkbox" id="ptc-on-${i}"${r.on?' checked':''}${noRider?' disabled':''} data-on-change="${_on('_ptcSet',i,'on',_P('checked'))}"><span><bdi>${esc(p.name||'')}</bdi><small class="jv-sub">${esc(_ptcLabel(C,p))}${noRider?' · '+esc(t('jvNoRider')):''}${C.ckIn&&C.ckIn.has(r.who)?' · '+esc(t('pckSince').replace('{0}',_ksaHm(C.ckIn.get(r.who)))):''}</small><span class="rta-mkw">${_rtaPtcMk(C,r)}</span></span></label>
      <div class="ptc-f">${r.vol?`<span class="jv-volh">${esc(t('jvToVolHours'))}</span>`:`<select id="ptc-kind-${i}" class="filter-select" aria-label="${esc(t('ptKind'))}" data-on-change="${_on('_ptcSet',i,'kind',_P('value'))}"><option value="">${esc(t('ptPickKind'))}</option>${C.kinds.map(k=>`<option value="${k.id}"${String(k.id)===r.kind?' selected':''}>${esc(k.name)}</option>`).join('')}</select>`}</div>
      <div class="ptc-f"><input id="ptc-h-${i}" type="text" data-num inputmode="decimal" min="0.25" max="24" step="0.25" placeholder="${esc(t('ptcHrs'))}" aria-label="${esc(t('ptHours'))}" value="${esc(r.hours)}"${noRider?' disabled':''} data-on-input="${_on('_ptcSet',i,'hours',_P('value'))}"></div>
    </div>`;};
  const volHad=[...C.links.values()].filter(l=>Number(l.night_hours)>0&&C.people.some(p=>p.user_id===l.user_id));
  const hadHtml=C.had.length||volHad.length?`<div class="ptc-had"><div class="ptc-had-h">${esc(t('ptcHad'))}</div><ul>${C.had.map(x=>`<li><bdi>${esc(C.names.get(x.part_timer_id)||'—')}</bdi> · ${esc((_ptcKind(C,x.kind_id)||{}).name||'')} <b class="num">${esc(_ptH(x.hours))}</b></li>`).join('')}${volHad.map(l=>`<li><bdi>${esc(C.names.get(l.user_id)||'—')}</bdi> · ${esc(t('jvCatVol'))} <b class="num">${esc(_ptH(l.night_hours))}</b></li>`).join('')}</ul></div>`:'';
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_ptcBg',_EV,_EL)}">
    <div class="confirm-box ptc-box" role="dialog" aria-modal="true" aria-labelledby="ptc-title">
      <div class="chrome-dh10"><div class="chrome-dt" id="ptc-title">${esc(t('ptcTitle'))}</div>
        <button type="button" data-on-click="${_on('_ptcClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="ptc-body">
        <div class="ptc-sub"><b>${esc(_ptSessLabel(s))}</b><br>${esc(t('ptcSub'))}</div>
        ${hadHtml}
        <div class="ptc-rows">${C.rows.map(row).join('')}</div>
        <div class="ptc-total" id="ptc-total" aria-live="polite">${esc(_ptcTotalText())}</div>
        ${C.dup?`<div class="ptc-dup" role="alert">${esc(t('ptcDup').replace('{0}',C.dup))}</div>`:''}
      </div>
      <div class="chrome-dact">
        <button type="button" class="btn-secondary" data-on-click="${_on('_ptcClose')}">${esc(t('ptcSkip'))}</button>
        <button type="button" class="btn-primary chrome-mw100" data-on-click="${_on('_ptcSave')}">${esc(t(C.dup?'ptLogAgain':'ptSaveHours'))}</button>
      </div>
    </div></div>`;
}
// A choice is kept as made, without a redraw (a field keeps its own value), so typing goes on undisturbed; typing hours
// or picking a kind ticks the line.
function _ptcSet(i,k,v){
  const C=S._ptc,r=C&&C.rows[i];if(!r)return;
  if(k==='on')r.on=v===true||v==='true';else{r[k]=String(v==null?'':v);if(String(v||'')!==''&&!(r.vol&&!C.links.has(r.who))){r.on=true;const cb=document.getElementById('ptc-on-'+i);if(cb)cb.checked=true;}}
  const line=document.querySelector(`#ptc-modal .ptc-row[data-who="${CSS.escape(r.who)}"]`);if(line){line.classList.toggle('jv-on',!!r.on);const mk=line.querySelector('.rta-mkw');if(mk)mk.innerHTML=_rtaPtcMk(C,r);}
  if(C.dup){C.dup=false;_ptcDraw();return;}
  const el=document.getElementById('ptc-total');if(el)el.textContent=_ptcTotalText();
}
function _ptcDirty(){return !!S._ptc&&S._ptc.rows.some(r=>r.on);}
function _ptcClose(){S._ptc=null;const m=document.getElementById('ptc-modal');if(m){m.style.display='none';m.innerHTML='';}}
// The backdrop closes it only while nothing is ticked: a tap beside the box lost the night's hours.
function _on_ptcBg(event,el){if(event.target===el&&!_ptcDirty())_ptcClose();}
async function _ptcSave(){
  const C=S._ptc;if(!C||C.busy)return;
  const s=_sessGet(C.sid);if(!s)return;
  const lines=C.rows.map((r,i)=>({r,i})).filter(({r})=>r.on);
  if(!lines.length){const el=document.getElementById('ptc-on-0');_fieldErr(el,t('jvPickOne'));el?.focus();return;}
  for(const{r,i}of lines){
    const bad=(id,msg)=>{const el=document.getElementById(id);_fieldErr(el,msg);el?.focus();return true;};
    if(!r.vol&&!_ptcKind(C,r.kind)&&bad('ptc-kind-'+i,t('ptErrKind')))return;
    const n=_ptNum(r.hours);if(!(n>0&&n<=24)&&bad('ptc-h-'+i,t('ptErrHours')))return;
  }
  // Someone already logged on this session is most often the same hours twice (the summary's button opens this again): asked once.
  const volDup=u=>Number((C.links.get(u)||{}).night_hours)>0||(C.twice||[]).includes(u); // C.twice: the server's word on it, logged since this opened
  if(!C.dup){
    const twice=lines.map(({r})=>r).filter(r=>r.vol?volDup(r.who):C.had.some(x=>x.part_timer_id===r.who)).map(r=>C.names.get(r.who)||'');
    if(twice.length){C.dup=[...new Set(twice)].join(', ');_ptcDraw();return;}
  }
  const day=_ptDay(s),pts=lines.filter(({r})=>!r.vol).map(({r})=>{const k=_ptcKind(C,r.kind);return{part_timer_id:r.who,kind_id:k.id,work_date:day,session_id:s.id,hours:Math.round(_ptNum(r.hours)*100)/100,rate:Math.round(_ptRateOf(_ptcPerson(C,r.who),k)*100)/100,note:''};});
  const vols=lines.filter(({r})=>r.vol).map(({r})=>({user_id:r.who,hours:Math.round(_ptNum(r.hours)*100)/100}));
  C.busy=true;
  let r=null,v=null;
  try{
    if(pts.length)r=await sb.from('part_timer_shifts').insert(pts).select(_PT_SHIFT_COLS);
    if(!(r&&r.error)&&vols.length)v=await sb.rpc('staff_crew_volunteer_hours',{p_session:s.id,p_rows:vols,...(vols.every(x=>volDup(x.user_id))?{p_again:true}:{})}); // p_again is for the whole call: only when each of them was asked about just above
  }finally{C.busy=false;}
  if(r&&_writeErr(r,'part-timer hours at close-out'))return;
  // Team > Part-timers, when it has been read, shows them without a reload.
  const P=S._pt;if(r&&P&&Array.isArray(P.shifts)&&Array.isArray(r.data))P.shifts=[...r.data,...P.shifts].sort((a,b)=>String(b.work_date).localeCompare(String(a.work_date)));
  const ptL=pts.map(x=>`${C.names.get(x.part_timer_id)||''} ${(_ptcKind(C,x.kind_id)||{}).name||''} ${_ptH(x.hours)}`);
  if(v&&v.error){
    // The part-timers' entries are in although the volunteers' are not (full review 2026-12-22, app50-1): they come off
    // the lines and join "already logged", so a second Save sends the volunteers only and never the same entries twice.
    if(r&&Array.isArray(r.data)){C.had.push(...r.data);C.rows.forEach(x=>{if(!x.vol)x.on=false;});
      logAction(_lgw(()=>`${t('ptcTitle')} · ${_ptSessLabel(s)} · ${ptL.join(', ')} · ${_money(pts.reduce((n,x)=>n+x.hours*x.rate,0),_NOISO)}`));}
    _writeErr(v,'volunteer hours at close-out');
    if(S._ptc===C){C.dup=false;_ptcDraw();}
    if(r&&S.staffTab==='team')renderTeam();
    return;
  }
  if(vols.length){if(S._rta){S._rta.vhAsk.delete(String(s.id));delete S._rta.vh[String(s.id)];}if(S._tpy){S._tpy.vh={};S._tpy.ask.clear();}} // the rota's mark and Payroll's month read again
  if(P&&vols.length)_ptLoad(); // the rider accounts' hours on the Team page
  const bad=new Set(v&&v.data&&Array.isArray(v.data.failed)?v.data.failed.map(x=>String(x.user_id)):[]);
  const okV=vols.filter(x=>!bad.has(String(x.user_id))),saved=[...pts.map(x=>x.part_timer_id),...okV.map(x=>x.user_id)];
  if(saved.length){const f=globalThis['_ck'+'Step'];if(typeof f==='function')f(s.id,'hours');} // the night's closing step, with who added them
  if(saved.length)logAction(_lgw(()=>`${t('ptcTitle')} · ${_ptSessLabel(s)} · ${[...ptL,...okV.map(x=>`${C.names.get(x.user_id)||''} ${t('jvCatVol')} ${_ptH(x.hours)}`)].join(', ')}${pts.length?' · '+_money(pts.reduce((n,x)=>n+x.hours*x.rate,0),_NOISO):''}`));
  // A volunteer whose hours another device logged since this opened, refused for that: asked here, as one known beforehand is;
  // the lines that were saved come off, so a second Save sends those volunteers only.
  const twice=v&&v.data&&Array.isArray(v.data.failed)?v.data.failed.filter(_ptTwice).map(x=>String(x.user_id)):[];
  const ask=twice.length>0&&S._ptc===C; // closed while it saved: there is nowhere to ask, so they are named below instead
  if(ask){
    if(r&&Array.isArray(r.data))C.had.push(...r.data);
    okV.forEach(x=>{const l=C.links.get(x.user_id);if(l)l.night_hours=(Number(l.night_hours)||0)+x.hours;});
    C.twice=twice;C.rows.forEach(x=>{x.on=twice.includes(String(x.who));});C.dup=twice.map(u=>C.names.get(u)||'').join(', ');_ptcDraw();
  }else _ptcClose();
  const lost=[...bad].filter(u=>!(ask&&twice.includes(u))).map(u=>C.names.get(u)||'');
  if(lost.length)toast(t('jvVolFailed').replace('{0}',lost.join(', ')),'error');
  if(saved.length)toast(t('ptcSaved').replace('{0}',[...new Set(saved.map(u=>C.names.get(u)||''))].join(', ')));
  if(S.staffTab==='team')renderTeam();
}

// ── What we owe: the chooser (a date range, or rides picked), the sums and paying ──
function _ptMode(m){_pt().mode=m==='rides'?'rides':'range';renderTeam();}
function _ptStatus(v){_pt().status=['unpaid','paid','all'].includes(v)?v:'unpaid';renderTeam();}
function _ptWho(v){_pt().who=v||'all';renderTeam();}
function _ptRange(k,v){const P=_pt();if(/^\d{4}-\d{2}-\d{2}$/.test(String(v||'')))P[k]=v;renderTeam();} // the pair stays as typed; _ptChosen reads it in order
function _ptRangeMonth(off){const P=_pt();[P.from,P.to]=_ptMonth(off);renderTeam();}
function _ptPickView(v){_pt().pick=v==='list'?'list':'cal';renderTeam();}
function _ptMove(n){const P=_pt(),[y,m]=P.ym.split('-').map(Number),d=new Date(Date.UTC(y,m-1+n,1));P.ym=d.toISOString().slice(0,7);renderTeam();}
function _ptMoveToday(){_pt().ym=todayStr().slice(0,7);renderTeam();}
function _ptPick(id){const P=_pt();if(P.sel.has(id))P.sel.delete(id);else P.sel.add(id);renderTeam();}
function _ptPickMonth(){const P=_pt();_ptSessions().forEach(s=>{if(_ptDay(s).startsWith(P.ym))P.sel.add(s.id);});renderTeam();}
function _ptPickClear(){_pt().sel.clear();renderTeam();}
function _ptCalHtml(month,hrs){
  const P=_pt(),today=todayStr(),[y,m]=P.ym.split('-').map(Number);
  const days=new Date(y,m,0).getDate(),lead=new Date(y,m-1,1).getDay(),byDay={};
  month.forEach(s=>{(byDay[_ptDay(s)]=byDay[_ptDay(s)]||[]).push(s);});
  let cells=DAY_NAMES.map((_,i)=>`<div class="cal-dow">${esc(_dayShort(i))}</div>`).join('');
  for(let i=0;i<lead;i++)cells+='<div class="cal-cell cal-pad" aria-hidden="true"></div>';
  for(let d=1;d<=days;d++){
    const iso=`${P.ym}-${String(d).padStart(2,'0')}`,ss=byDay[iso]||[];
    cells+=`<div class="cal-cell${iso===today?' today':''}${iso<today?' past':''}" data-day="${iso}"><div class="cal-dnum">${d}</div>
      ${ss.map(s=>{const on=P.sel.has(s.id),h=hrs[s.id];return`<button type="button" class="cal-sess pt-pick ev-${_evOf(s)} st-${esc(s.status||'')}${on?' on':''}${h?'':' pt-none'}" aria-pressed="${on}" data-sid="${esc(s.id)}" title="${esc(_ptSessLabel(s))}" data-on-click="${_on('_ptPick',s.id)}"><span class="cal-time">${esc(_sessStart(s))}</span><span class="cal-name">${esc(_sessShortG(s))}</span>${h?`<em>${esc(_ptH(h))}</em>`:''}</button>`;}).join('')}
    </div>`;
  }
  return`<div class="cal-grid">${cells}</div>`;
}
function _ptListHtml(month,hrs){
  const P=_pt();
  return month.length?`<div class="pt-rides">${month.map(s=>{const on=P.sel.has(s.id),h=hrs[s.id];return`<label class="pt-ride${on?' on':''}${h?'':' pt-none'}"><input type="checkbox" data-sid="${esc(s.id)}"${on?' checked':''} data-on-change="${_on('_ptPick',s.id)}"><span>${esc(_ptSessLabel(s))}</span><em>${h?esc(_ptH(h)):esc(t('ptNoHours'))}</em></label>`;}).join('')}</div>`
    :_emptyState(t('ptNoRidesMonth'));
}
function _ptTotalsHtml(){
  const P=_pt(),L=_ptChosen(),tot=_ptSum(L),ppl=_jvPaid();
  let title=P.ym;try{const[y,m]=P.ym.split('-').map(Number);title=_fmtD(new Date(y,m-1,15),{month:'long',year:'numeric'});}catch(_){}
  const pill=(fn,v,cur,label)=>`<button type="button" class="filter-pill${cur===v?' active':''}" aria-pressed="${cur===v}" data-on-click="${_on(fn,v)}">${label}</button>`;
  const head=`<div class="filter-row pt-modes">
      ${pill('_ptMode','range',P.mode,t('ptByRange'))}${pill('_ptMode','rides',P.mode,t('ptByRides'))}
      <span class="pt-sep" aria-hidden="true"></span>
      ${pill('_ptStatus','unpaid',P.status,t('ptUnpaid'))}${pill('_ptStatus','paid',P.status,t('ptPaid'))}${pill('_ptStatus','all',P.status,t('amFilterAll'))}
      <select class="filter-select pt-who-f" aria-label="${esc(t('ptWho'))}" data-on-change="${_on('_ptWho',_P('value'))}"><option value="all">${esc(t('ptAll'))}</option>${ppl.map(p=>`<option value="${esc(p.user_id)}"${P.who===p.user_id?' selected':''}>${esc(p.name)}</option>`).join('')}</select>
    </div>`;
  let chooser;
  if(P.mode==='range')chooser=`<div class="pt-range">
      <label>${t('anFromDate')} <input id="pt-from" type="date" value="${esc(P.from)}" data-on-change="${_on('_ptRange','from',_P('value'))}"></label>
      <label>${t('anToDate')} <input id="pt-to" type="date" value="${esc(P.to)}" data-on-change="${_on('_ptRange','to',_P('value'))}"></label>
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptRangeMonth',0)}">${t('lbWindowMonth')}</button>
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptRangeMonth',-1)}">${t('ptLastMonth')}</button>
    </div>`;
  else{
    const month=_ptSessions().filter(s=>_ptDay(s).startsWith(P.ym)).sort((a,b)=>(_ptDay(a)+_sessStart(a)).localeCompare(_ptDay(b)+_sessStart(b))),hrs=_ptRideHours();
    chooser=`<div class="sess-cal pt-cal">
      <div class="cal-head">
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptMove',-1)}" aria-label="${esc(t('calPrev'))}"><span aria-hidden="true">‹</span></button>
        <strong>${esc(title)}</strong>
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptMove',1)}" aria-label="${esc(t('calNext'))}"><span aria-hidden="true">›</span></button>
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptMoveToday')}">${t('calToday')}</button>
        <span class="view-toggle pt-vt">
          <button type="button" class="view-toggle-btn${P.pick==='cal'?' active':''}" aria-pressed="${P.pick==='cal'}" data-on-click="${_on('_ptPickView','cal')}">${t('calViewCal')}</button>
          <button type="button" class="view-toggle-btn${P.pick==='list'?' active':''}" aria-pressed="${P.pick==='list'}" data-on-click="${_on('_ptPickView','list')}">${t('calViewList')}</button>
        </span>
      </div>
      <div class="pt-picked"><span>${P.sel.size?esc(t('ptPicked').replace('{0}',P.sel.size)):esc(t('ptPickHint'))}</span>
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptPickMonth')}">${t('ptPickMonth')}</button>
        ${P.sel.size?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptPickClear')}">${t('clearWord')}</button>`:''}</div>
      ${P.pick==='cal'?_ptCalHtml(month,hrs):_ptListHtml(month,hrs)}
    </div>`;
  }
  const tiles=`<div class="pt-tiles" id="pt-tiles">
    <div class="pt-tile"><span>${t('ptTotHours')}</span><strong data-k="hours">${esc(_ptH(tot.h))}</strong></div>
    <div class="pt-tile"><span>${t('ptTotRides')}</span><strong data-k="rides">${tot.rides}</strong></div>
    <div class="pt-tile pt-owed"><span>${t('ptTotOwed')}</span><strong data-k="owed">${_money(tot.owe)}</strong></div>
    <div class="pt-tile"><span>${t('ptPaid')}</span><strong data-k="paid">${_money(tot.paid)}</strong></div>
  </div>`;
  const by={},byK={};L.forEach(x=>{(by[x.part_timer_id]=by[x.part_timer_id]||[]).push(x);const kk=x.kind_id==null?'':String(x.kind_id);(byK[kk]=byK[kk]||[]).push(x);});
  const perIds=Object.keys(by).sort((a,b)=>_ptName(a).localeCompare(_ptName(b)));
  const per=perIds.length?`<div class="pt-h">${t('ptPerPerson')}</div><div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrap"><table class="t-cards queue-table pt-table pt-per"><thead><tr><th>${t('ptWho')}</th><th>${t('ptTotRides')}</th><th>${t('ptTotHours')}</th><th>${t('ptPaid')}</th><th>${t('ptTotOwed')}</th><th><span class="sr-only">${t('ptStatement')}</span></th></tr></thead><tbody>${perIds.map(id=>{const s=_ptSum(by[id]);return`<tr data-pt="${esc(id)}"><td>${esc(_ptName(id))}</td><td>${s.rides}</td><td>${esc(_ptH(s.h))}</td><td>${_money(s.paid)}</td><td><strong>${_money(s.owe)}</strong></td><td class="pt-acts"><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptStatementOf',id)}">${t('ptStatement')}</button></td></tr>`;}).join('')}</tbody></table></div>`:'';
  const kIds=Object.keys(byK).sort((a,b)=>_ptKindName(a===''?null:Number(a)).localeCompare(_ptKindName(b===''?null:Number(b))));
  const perK=kIds.length?`<div class="pt-h">${t('ptPerKind')}</div><div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrap"><table class="queue-table pt-table pt-perk"><thead><tr><th>${t('ptKind')}</th><th>${t('ptTotHours')}</th><th>${t('ptColAmount')}</th></tr></thead><tbody>${kIds.map(id=>{const s=_ptSum(byK[id]);return`<tr data-kind="${esc(id)}"><td>${esc(_ptKindName(id===''?null:Number(id)))}</td><td>${esc(_ptH(s.h))}</td><td><strong>${_money(s.m)}</strong></td></tr>`;}).join('')}</tbody></table></div>`:'';
  _crwNeed([...new Set(L.slice(0,80).map(x=>x.session_id).filter(Boolean))]); // the nights' crews, for "Not on the rota"
  const rows=L.slice().sort((a,b)=>String(b.work_date).localeCompare(String(a.work_date))).map(x=>{const ride=_ptRideShort(x),po=_ptPayout(x.payout_id);return`<tr data-shift="${x.id}"${po?' class="pt-paid-row"':''}>
    <td>${esc(shortDate(x.work_date))}</td><td>${ride?esc(ride):`<span class="pt-dim">${t('ptNoRideShort')}</span>`}${_rtaOffMk(x.session_id,x.part_timer_id)}</td><td>${esc(_ptName(x.part_timer_id))}</td><td>${esc(_ptKindName(x.kind_id))}${_pckAdmMk(x)}</td>
    <td>${esc(_ptH(x.hours))}</td><td>${_money(x.rate)}</td><td><strong>${_money(_ptAmt(x))}</strong></td>
    <td class="pt-acts">${po?`<span class="tm-pin on pt-paidmark">${esc(t('ptPaidOn').replace('{0}',shortDate(po.paid_on)))}</span>`:x.payout_id!=null?`<span class="tm-pin on pt-paidmark">${t('ptPaid')}</span>`
      :`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptEditShift',x.id)}">${t('editBtn')}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptDelShift',x.id)}">${t('deleteBtn')}</button>`}</td></tr>`;}).join('');
  const list=L.length?`<div class="pt-h">${t('ptEntries')} <span class="pt-dim">(${L.length})</span></div><div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrap"><table class="t-cards queue-table pt-table pt-entries"><thead><tr><th>${t('colDate')}</th><th>${t('ptRide')}</th><th>${t('ptWho')}</th><th>${t('ptKind')}</th><th>${t('ptTotHours')}</th><th>${t('ptColRate')}</th><th>${t('ptColAmount')}</th><th>${t('colStatus')}</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="pt-foot">${tot.owe>0||L.some(x=>x.payout_id==null)?`<button type="button" class="btn-primary pt-paybtn" data-on-click="${_on('_ptPayAsk')}">${esc(t('ptMarkPaid').replace('{0}',_money(tot.owe,_NOISO)))}</button>`:''}<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptCsv')}">${t('anExportCsv')}</button></div>`
    :_emptyState(t(P.mode==='rides'&&!P.sel.size?'ptPickHint':'ptNoEntries'));
  return`<div class="form-section tm-sec pt-owe"><h2 class="form-title">${t('ptOwe')}</h2>${head}${chooser}${tiles}${per}${perK}${list}</div>`;
}
// Mark as paid: the unpaid entries of the choice, one payment per part-timer (staff_pt_pay).
function _ptPayF(k,v){const pay=_pt().pay;pay[k]=String(v==null?'':v);if(k==='day')pay.dayAuto=false;}
function _ptPayAsk(){
  const P=_pt(),U=_ptChosen().filter(x=>x.payout_id==null);if(!U.length)return;
  const s=_ptSum(U),n=new Set(U.map(x=>x.part_timer_id)).size,pay=P.pay;
  if(pay.dayAuto!==false)pay.day=todayStr();
  const body=`<div class="pt-paydlg"><p>${esc(t('ptPayBody').replace('{0}',_ptH(s.h)).replace('{1}',_money(s.owe,_NOISO)).replace('{2}',String(U.length)).replace('{3}',String(n)))}</p>
    <label for="pt-pay-day">${t('ptPayDay')}</label><input id="pt-pay-day" type="date" value="${esc(pay.day||todayStr())}" data-on-change="${_on('_ptPayF','day',_P('value'))}">
    <label for="pt-pay-how">${t('ptPayHow')}</label><select id="pt-pay-how" class="filter-select" data-on-change="${_on('_ptPayF','method',_P('value'))}">${['cash','transfer','other'].map(m=>`<option value="${m}"${pay.method===m?' selected':''}>${esc(_ptMethod(m))}</option>`).join('')}</select>
    <label for="pt-pay-note">${t('ptNote')}</label><input id="pt-pay-note" type="text" maxlength="300" value="${esc(pay.note)}" data-on-input="${_on('_ptPayF','note',_P('value'))}"></div>`;
  confirmDialog({title:t('ptPayTitle'),body,confirmLabel:t('ptPayTitle'),confirmClass:'btn-primary',onConfirm:()=>_ptPay(U.map(x=>x.id))});
}
async function _ptPay(ids){
  const P=_pt(),pay=P.pay,day=/^\d{4}-\d{2}-\d{2}$/.test(pay.day)?pay.day:todayStr();
  const r=await sb.rpc('staff_pt_pay',{p_shift_ids:ids,p_paid_on:day,p_method:pay.method||'cash',p_note:String(pay.note||'').trim().slice(0,300)});
  if(_writeErr(r,'part-timer pay'))return;
  const got=Array.isArray(r.data)?r.data:[];
  got.forEach(po=>logAction(_lgw(()=>`${t('ptPayDone').replace('{0}',_ptName(po.part_timer_id))} · ${_ptH(po.hours)} · ${_money(po.amount,_NOISO)} · ${_ptMethod(po.method)} · ${po.paid_on}`)));
  toast(`${t('ptPayDone').replace('{0}',got.map(po=>_ptName(po.part_timer_id)).join(', '))}`);
  // the entries carry their payment here at once, then the server's copy is read (bug hunt 2026-11-18): emptied first, a read
  // that failed showed them still owed
  const by=new Map(got.map(po=>[po.part_timer_id,po.id])),want=new Set(ids.map(String));
  P.shifts=(P.shifts||[]).map(x=>x.payout_id==null&&want.has(String(x.id))&&by.has(x.part_timer_id)?{...x,payout_id:by.get(x.part_timer_id)}:x);
  P.payouts=[...got,...(P.payouts||[]).filter(po=>!got.some(g=>g.id===po.id))];
  pay.note='';pay.day=todayStr();pay.dayAuto=true;if(S.staffTab==='team')renderTeam();_ptLoad(true); // the next one is dated today again
}
// ── Payments: one row per payment, with its slip and an undo ──
function _ptPaymentsHtml(){
  const P=_pt(),L=(P.payouts||[]).filter(po=>P.who==='all'||po.part_timer_id===P.who).slice(0,40);
  return`<div class="form-section tm-sec pt-payments"><h2 class="form-title">${t('ptPayments')}</h2>
    ${L.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrap"><table class="t-cards queue-table pt-table pt-pays"><thead><tr><th>${t('ptPayDay')}</th><th>${t('ptWho')}</th><th>${t('ptTotHours')}</th><th>${t('ptColAmount')}</th><th>${t('ptPayHow')}</th><th><span class="sr-only">${t('ptSlip')}</span></th></tr></thead><tbody>
      ${L.map(po=>`<tr data-payout="${po.id}"><td>${esc(shortDate(po.paid_on))}</td><td>${esc(_ptName(po.part_timer_id))}${po.note?`<div class="pt-dim">${esc(po.note)}</div>`:''}</td><td>${esc(_ptH(po.hours))}</td><td><strong>${_money(po.amount)}</strong></td><td>${esc(_ptMethod(po.method))}</td>
        <td class="pt-acts"><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptSlipOf',po.id)}">${t('ptSlip')}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ptUnpay',po.id)}">${t('ptUndoPay')}</button></td></tr>`).join('')}
    </tbody></table></div>`:_emptyState(t('ptPaymentsNone'))}</div>`;
}
function _ptUnpay(id){
  const P=_pt(),po=_ptPayout(id);if(!po)return;
  confirmDialog({title:t('ptUndoPay'),body:esc(`${t('ptUndoAsk')} ${_ptName(po.part_timer_id)} · ${shortDate(po.paid_on)} · ${_money(po.amount,_NOISO)}`),confirmLabel:t('ptUndoPay'),confirmClass:'btn-red',onConfirm:async()=>{
    const r=await sb.rpc('staff_pt_unpay',{p_payout_id:id});
    if(_writeErr(r,'part-timer unpay'))return;
    logAction(_lgw(()=>`${t('ptUndone')}: ${_ptName(po.part_timer_id)} · ${po.paid_on} · ${_money(po.amount,_NOISO)}`));toast(`${t('ptUndone')}`);
    P.shifts=(P.shifts||[]).map(x=>x.payout_id===id?{...x,payout_id:null}:x);P.payouts=(P.payouts||[]).filter(x=>x.id!==id); // as the payment's
    if(S.staffTab==='team')renderTeam();_ptLoad(true);
  }});
}
// ── Pay slip (a payment) and statement (one person's entries in the choice), printed like every report ──
function _ptSlipDoc(pid,L,po){
  const s=_ptSum(L),acct=(_pt().accts||[]).find(a=>a.user_id===pid);
  const rows=L.slice().sort((a,b)=>String(a.work_date).localeCompare(String(b.work_date))).map(x=>`<tr><td>${esc(shortDate(x.work_date))}</td><td>${esc(_ptRideShort(x)||'—')}</td><td>${esc(_ptKindName(x.kind_id))}</td><td>${esc(_ptH(x.hours))}</td><td>${_rpAmt(x.rate)}</td><td>${_rpAmt(_ptAmt(x))}</td></tr>`).join('');
  const days=L.map(x=>x.work_date).sort(),span=days.length?(days[0]===days[days.length-1]?shortDate(days[0]):`${shortDate(days[0])} – ${shortDate(days[days.length-1])}`):'';
  // A statement's headline is what is still owed (bug hunt 2026-11-10): with the All or Paid pill its entries hold paid
  // ones too, and their sum under "We owe" overstated the debt; what was paid has its own tile.
  const tiles=`<div class="totals"><div class="total-item dark"><span class="total-num">${_rpSar(po?po.amount:s.owe)}</span><span class="total-lbl">${po?t('ptPaid'):t('ptTotOwed')}</span></div>
    ${!po&&s.paid>0?`<div class="total-item"><span class="total-num">${_rpSar(s.paid)}</span><span class="total-lbl">${t('ptPaid')}</span></div>`:''}
    <div class="total-item"><span class="total-num">${esc(_ptH(s.h))}</span><span class="total-lbl">${t('ptTotHours')}</span></div>
    <div class="total-item"><span class="total-num">${s.rides}</span><span class="total-lbl">${t('ptTotRides')}</span></div></div>`;
  const table=`<table><thead><tr><th>${t('colDate')}</th><th>${t('ptRide')}</th><th>${t('ptKind')}</th><th>${t('ptTotHours')}</th><th>${t('ptColRate')}</th><th>${t('ptColAmount')}</th></tr></thead><tbody>${rows||'<tr><td colspan="6">—</td></tr>'}</tbody></table>`;
  const paid=po?esc(t('ptSlipPaid').replace('{0}',shortDate(po.paid_on)).replace('{1}',_ptMethod(po.method)))+(po.note?' · '+esc(po.note):''):(s.paid>0?esc(`${t('ptPaid')}: ${_money(s.paid,_NOISO)} · ${t('ptTotOwed')}: ${_money(s.owe,_NOISO)}`):'');
  return _reportShell({rid:'pay',kind:po?t('ptSlip'):t('ptStatement'),title:esc(_ptName(pid))+(acct&&acct.email?` &middot; ${esc(acct.email)}`:''),subtitle:esc(span),
    refNo:po?'MM-PAY-'+String(po.id).padStart(5,'0'):'MM-PTS-'+todayStr().slice(2).replace(/-/g,''),
    body:tiles+table,note:`${paid?paid+'<br>':''}${t('ptReceived')}: ______________________`,maxWidth:'820px'});
}
function _ptSlipOf(id){
  const P=_pt(),po=_ptPayout(id);if(!po)return;
  const L=(P.shifts||[]).filter(x=>x.payout_id===id);
  if(!_openReport(_ptSlipDoc(po.part_timer_id,L,po),900,760))toast(t('repPopupBlocked'),'info');
  else logAction(_lgw(()=>`${t('ptSlip')}: ${_ptName(po.part_timer_id)} · ${po.paid_on}`));
}
function _ptStatementOf(pid){
  const L=_ptChosen().filter(x=>x.part_timer_id===pid);if(!L.length)return;
  if(!_openReport(_ptSlipDoc(pid,L,null),900,760))toast(t('repPopupBlocked'),'info');
  else logAction(_lgw(()=>`${t('ptStatement')}: ${_ptName(pid)}`));
}
function _ptCsv(){
  const P=_pt(),L=_ptChosen().slice().sort((a,b)=>String(a.work_date).localeCompare(String(b.work_date))),tot=_ptSum(L);
  const rows=[[t('colDate'),t('ptRide'),t('ptWho'),t('ptKind'),t('ptTotHours'),t('ptColRate'),t('ptColAmount'),t('colStatus'),t('ptNote')]];
  L.forEach(x=>{const s=x.session_id?_sessGet(x.session_id):null,po=_ptPayout(x.payout_id);rows.push([x.work_date,s?_ptSessLabel(s):'',_ptName(x.part_timer_id),_ptKindName(x.kind_id),Number(x.hours),Number(x.rate),_ptAmt(x),po?t('ptPaidOn').replace('{0}',po.paid_on):x.payout_id!=null?t('ptPaid'):t('ptUnpaid'),x.note||'']);});
  rows.push([t('ptTotal'),t('ptTotRides')+': '+tot.rides,'','',tot.h,'',tot.m,`${t('ptTotOwed')}: ${tot.owe}`,'']);
  const span=P.mode==='rides'?'rides':(P.from+'_'+P.to);
  _downloadCsv(`part-timers-${span}.csv`,rows,'part-timers',L.length);
}
// ── Check-ins (the user, 2026-12-24): the people on this page check themselves in and out by location ──
// part_timer_clock (20261224230000) holds one row a stretch; admins read it here. Checked in now, a check-out nobody
// made (left open over 12 hours: the admin enters the time the person left, and nothing is counted until then; their
// answer), and the latest stretches. A stretch's hours are already in the pay log (a part-timer, at their usual kind
// of work) or the volunteering hours (a volunteer) when it closes; one whose hours found no home says so, and a
// volunteer's are added here once a rider account is linked. A place takes check-ins once it has a point: its Edit
// row takes "lat, lng" or a maps link carrying them, or this device's own position, and the radius in metres.
const _PCK_COLS='id,part_timer_id,category,place_name,in_at,count_from,out_at,out_by,hours,session_id,shift_id,vh_id,left_open';
function _pckPlSel(){return'id,name,active'+(S._pckDb?_PCK_PL:'');}
function _pckClockRead(){return sb.from('part_timer_clock').select(_PCK_COLS).is('voided_at',null).or('out_at.is.null,in_at.gte.'+new Date(Date.now()-60*864e5).toISOString()).order('in_at',{ascending:false}).limit(400).then(x=>x,e=>({error:e}));}
function _pckAdmOne(id){return(_pt().clock||[]).find(x=>x.id===id)||null;}
function _pckAdmStale(x){return!!x.left_open||Date.now()-Date.parse(x.in_at)>432e5;} // 12 hours, as the server
function _pckAdmAt(at){return`${shortDate(_ksaYmd(at))} · ${_ksaHm(at)}`;}
function _pckAdmDur(min){const h=Math.floor(min/60),m=min%60;return[h?_ptH(h):'',m||!h?t('durM').replace('{0}',String(m)):''].filter(Boolean).join(' ');}
// the entries a check-in made, by their pay log id
function _pckAdmMk(x){const c=(_pt().clock||[]).find(q=>q.shift_id===x.id);return c?`<span class="tm-pin pck-mk">${esc(t('pckMark'))}</span>${x.kind_id==null?`<span class="tm-pin pck-warn pck-nokind">${esc(t('pckUsualNone'))}</span>`:''}`:'';}
function _pckKindSel(id,cur,k){
  if(!S._pckDb)return'';
  const set=k.startsWith('ed-')?'_ptSetDr':'_ptSetAdd',ks=(_pt().kinds||[]).filter(x=>x.active||String(x.id)===cur);if(!ks.length)return'';
  return`<select id="${id}" class="filter-select pck-kind-sel" aria-label="${esc(t('pckUsual'))}" data-on-change="${_on(set,k,_P('value'))}"><option value="">${esc(t('pckUsualNone'))}</option>${ks.map(x=>`<option value="${x.id}"${String(x.id)===cur?' selected':''}>${esc(t('pckUsualIs').replace('{0}',x.name))}</option>`).join('')}</select>`;
}
// the kind id to save from a picker's value: null for none, a volunteer, or a kind gone
function _pckKindIn(v,cat){const k=(_pt().kinds||[]).find(x=>String(x.id)===String(v||''));return cat==='volunteer'||!k?null:k.id;}
// "21.5433, 39.1728", or a maps link that carries the point (@lat,lng  q=lat,lng  !3dlat!4dlng): [lat, lng], '' for an
// empty box (no point), null for text that names none
function _pckLl(v){
  const s=_asciiDigits(String(v||'')).trim();if(!s)return'';
  const n='(-?\\d+(?:\\.\\d+)?)',m=s.match(new RegExp('!3d'+n+'!4d'+n))||s.match(new RegExp('(?:@|[?&](?:q|ll|query|destination|center)=)'+n+'(?:,|%2C)\\s*'+n,'i'))||s.match(new RegExp('^'+n+'\\s*[,،\\s]\\s*'+n+'$'));
  if(!m)return null;
  const a=Number(m[1]),b=Number(m[2]);
  return a>=-90&&a<=90&&b>=-180&&b<=180?[Math.round(a*1e6)/1e6,Math.round(b*1e6)/1e6]:null;
}
function _pckPlLl(x){return x&&x.lat!=null&&x.lng!=null?`${x.lat}, ${x.lng}`:'';}
// The place's point from where this device is (an admin standing at the place).
function _pckPlHere(){
  const el=document.getElementById('pt-ep-ll'),bad=()=>{if(el){_fieldErr(el,t('pckErrLoc'));el.focus();}};
  if(!navigator.geolocation){bad();return;}
  try{navigator.geolocation.getCurrentPosition(p=>{
    if(!p||!p.coords){bad();return;}
    const v=`${Math.round(p.coords.latitude*1e6)/1e6}, ${Math.round(p.coords.longitude*1e6)/1e6}`;_ptSetDr('ep-ll',v);
    const box=document.getElementById('pt-ep-ll');if(box){box.value=v;box.focus();}
  },bad,{enableHighAccuracy:true,timeout:20000,maximumAge:0});}catch(_){bad();}
}
function _pckPlRowHtml(x){
  if(!S._pckDb)return'';
  return`<input id="pt-ep-ll" type="text" dir="ltr" maxlength="300" autocomplete="off" value="${esc(_ptDr('ep-ll',_pckPlLl(x)))}" placeholder="21.5433, 39.1728" aria-label="${esc(t('pckPlaceLl'))}" title="${esc(t('pckPlaceLl'))}" data-on-input="${_on('_ptSetDr','ep-ll',_P('value'))}">
      <button type="button" class="btn-sm btn-muted" id="pt-ep-here" data-on-click="${_on('_pckPlHere')}">${esc(t('pckPlaceHere'))}</button>
      <label class="pck-r"><span>${esc(t('pckPlaceR'))}</span><input id="pt-ep-r" type="text" data-num inputmode="numeric" min="50" max="2000" step="10" value="${esc(_ptDr('ep-r',String(x.radius_m||300)))}" data-on-input="${_on('_ptSetDr','ep-r',_P('value'))}"></label>`;
}
// what Save writes for the point and the radius, or null after saying which box is wrong
function _pckPlIn(x){
  if(!S._pckDb)return{};
  const le=document.getElementById('pt-ep-ll'),re=document.getElementById('pt-ep-r');
  const ll=_pckLl(_ptDr('ep-ll',_pckPlLl(x))),r=Math.round(_ptNum(_ptDr('ep-r',String(x.radius_m||300))));
  if(ll===null){if(le){_fieldErr(le,t('pckPlaceBad'));le.focus();}return null;}
  if(!(r>=50&&r<=2000)){if(re){_fieldErr(re,t('pckPlaceRBad'));re.focus();}return null;}
  return{lat:ll?ll[0]:null,lng:ll?ll[1]:null,radius_m:r};
}
function _pckAdmHtml(){
  const P=_pt();if(S._pckDb!==true)return'';
  const L=P.clock||[],open=L.filter(x=>!x.out_at),on=open.filter(x=>!_pckAdmStale(x)),left=open.filter(_pckAdmStale),done=L.filter(x=>x.out_at).slice(0,12);
  const who=x=>`<strong><bdi>${esc(_ptName(x.part_timer_id))}</bdi></strong><span class="tm-pin on jv-lbl">${esc(_jvLabel(_ptPerson(x.part_timer_id))||x.place_name||'')}</span>`;
  const row=(x,st)=>`<div class="tm-op pck-row${st?' pck-left':''}" data-ck="${x.id}">${who(x)}<span class="pt-mail">${esc(t('pckSince').replace('{0}',st?_pckAdmAt(x.in_at):_ksaHm(x.in_at)))}</span>
      <span class="tm-op-acts"><button type="button" class="btn-sm btn-green" data-on-click="${_on('_pckAdmCloseOpen',x.id)}">${esc(t(st?'pckAdmLeftBtn':'pckBtnOut'))}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_pckAdmVoid',x.id)}">${esc(t('pckAdmVoid'))}</button></span></div>`;
  const tr=x=>{const h=Number(x.hours)||0,pend=h>0&&(x.category==='volunteer'?x.vh_id==null:x.shift_id==null);
    return`<tr data-ck="${x.id}"><td>${esc(shortDate(_ksaYmd(x.in_at)))}</td><td><bdi>${esc(_ptName(x.part_timer_id))}</bdi></td><td><bdi dir="ltr">${_ksaHm(x.in_at)}–${_ksaHm(x.out_at)}</bdi></td><td>${esc(_ptH(h))}</td>
      <td class="pt-acts">${x.out_by==='admin'?`<span class="tm-pin">${esc(t('pckAdmBy'))}</span>`:''}${pend?`<span class="tm-pin pck-warn pck-pend">${esc(t('pckAdmPend'))}</span>${x.category==='volunteer'?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_pckAdmSettle',x.id)}">${esc(t('pckAdmSettle'))}</button>`:''}`:''}</td></tr>`;};
  const noPoint=(P.places||[]).some(x=>x.active)&&!(P.places||[]).some(x=>x.active&&x.lat!=null);
  return`<div class="form-section tm-sec pck-adm" id="pck-adm"><h2 class="form-title">${esc(t('pckAdmTitle'))}</h2>
    ${noPoint?`<div class="tm-note" id="pck-nopoint">${esc(t('pckAdmNoPoint'))}</div>`:''}
    ${on.length?`<div class="pt-h">${esc(t('pckAdmNow'))} <span class="pt-dim">(${on.length})</span></div><div class="tm-ops" id="pck-now">${on.map(x=>row(x,false)).join('')}</div>`:''}
    ${left.length?`<div class="pt-h">${esc(t('pckOpenRow'))} <span class="pt-dim">(${left.length})</span></div><div class="tm-ops" id="pck-left">${left.map(x=>row(x,true)).join('')}</div>`:''}
    ${done.length?`<div class="pt-h">${esc(t('pckAdmLatest'))}</div><div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrap"><table class="t-cards queue-table pt-table pck-table"><thead><tr><th>${t('colDate')}</th><th>${t('ptWho')}</th><th>${esc(t('pckAdmTimes'))}</th><th title="${esc(t('pckAdmSub'))}">${t('ptTotHours')}</th><th>${t('colStatus')}</th></tr></thead><tbody>${done.map(tr).join('')}</tbody></table></div>`:''}
    ${open.length||done.length?'':_emptyState(t('pckAdmNone'))}</div>`;
}
// The time a person left, typed by an admin (a stretch still open): Riyadh time, not before the check-in, not ahead of
// now, within 24 hours of the check-in (the server's own limits); the hours it will count are shown as it is typed.
function _pckAdmLocal(at){return new Date(+new Date(at)+108e5).toISOString().slice(0,16);}
function _pckAdmOut(){const C=S._pckC;return C&&C.v?Date.parse(C.v+':00+03:00'):NaN;}
function _pckAdmCloseText(x){
  const C=S._pckC;if(!C||!C.v)return'';
  const o=_pckAdmOut(),i=Date.parse(x.in_at);
  if(isNaN(o)||o<i||o>Date.now()+6e4||o-i>864e5)return t('pckAdmBadTime');
  const min=Math.floor((o-Date.parse(x.count_from||x.in_at))/6e4);
  return t('pckCounts').replace('{0}',_pckAdmDur(Math.floor((o-i)/6e4))).replace('{1}',_ptH(min>0?Math.ceil(min/60):0));
}
function _pckAdmCloseOpen(id){
  const x=_pckAdmOne(id);if(!x||x.out_at)return;
  S._pckC={id,v:_pckAdmStale(x)?'':_pckAdmLocal(Date.now()),busy:false};
  const m=document.getElementById('confirm-modal');if(!m)return;m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_jvAlBack',_EV,_EL)}"><div class="confirm-box vm-dlg pck-cdlg" role="dialog" aria-modal="true" aria-labelledby="pck-c-t">
    <div class="cmy-rej-head"><div class="cmy-minw0"><div id="pck-c-t" class="chrome-dt">${esc(t('pckAdmLeft').replace('{0}',_ptName(x.part_timer_id)))}</div></div><button type="button" data-on-click="${_on('closeConfirm')}" aria-label="${esc(t('closeBtn'))}" class="chrome-x x-close">&times;</button></div>
    <div class="vm-dlg-b"><div class="pt-mail">${esc(t('pckSince').replace('{0}',_pckAdmAt(x.in_at)))}</div>
      <input id="pck-c-at" class="vm-in" type="datetime-local" value="${esc(S._pckC.v)}" min="${_pckAdmLocal(x.in_at)}" max="${_pckAdmLocal(Date.now())}" aria-label="${esc(t('pckAdmLeftBtn'))}" data-on-input="${_on('_pckAdmCloseSet',_P('value'))}">
      <div id="pck-c-h" class="pck-c-h" aria-live="polite">${esc(_pckAdmCloseText(x))}</div>
      <button type="button" class="btn-primary" id="pck-c-go" data-on-click="${_on('_pckAdmClose')}">${esc(t('saveBtn'))}</button></div></div></div>`;
  setTimeout(()=>document.getElementById('pck-c-at')?.focus(),40);
}
function _pckAdmCloseSet(v){const C=S._pckC;if(!C)return;C.v=String(v||'');const x=_pckAdmOne(C.id),el=document.getElementById('pck-c-h');if(el&&x)el.textContent=_pckAdmCloseText(x);}
async function _pckAdmClose(){
  const C=S._pckC,x=C&&_pckAdmOne(C.id),el=document.getElementById('pck-c-at');if(!x||C.busy)return;
  const o=_pckAdmOut(),i=Date.parse(x.in_at);
  if(isNaN(o)||o<i||o>Date.now()+6e4||o-i>864e5){if(el){_fieldErr(el,t('pckAdmBadTime'));el.focus();}return;}
  C.busy=true;
  let r;try{r=await sb.rpc('staff_clock_close',{p_id:x.id,p_out:new Date(o).toISOString()});}catch(e){r={error:e};}finally{C.busy=false;}
  if(_writeErr(r,'check-out by an admin'))return;
  const d=(r&&r.data)||{};
  closeConfirm();S._pckC=null;
  if(d.ok){const msg=_lgw(()=>t('pckAdmClosed').replace('{0}',_ptName(x.part_timer_id)).replace('{1}',_ptH(d.h)));logAction(_lgw(()=>`${_lgwV(msg)} · ${_pckAdmAt(x.in_at)}–${_ksaHm(d.out)}`));toast(msg);}
  _ptLoad();
}
async function _pckAdmVoid(id){
  const x=_pckAdmOne(id);if(!x||x.out_at)return;
  if(!await askConfirm({title:t('pckAdmVoid'),body:`<bdi>${esc(_ptName(x.part_timer_id))}</bdi> · ${esc(t('pckSince').replace('{0}',_pckAdmAt(x.in_at)))}`,confirmLabel:t('pckAdmVoid'),confirmClass:'btn-red'}))return;
  let r;try{r=await sb.rpc('staff_clock_void',{p_id:id});}catch(e){r={error:e};}
  if(_writeErr(r,'check-in cancel'))return;
  const msg=_lgw(()=>`${t('pckAdmVoid')}: ${_ptName(x.part_timer_id)} · ${_pckAdmAt(x.in_at)}`);logAction(msg);toast(msg);
  _ptLoad();
}
async function _pckAdmSettle(id){
  const x=_pckAdmOne(id);if(!x)return;
  let r;try{r=await sb.rpc('staff_clock_settle',{p_id:id});}catch(e){r={error:e};}
  if(_writeErr(r,'check-in hours'))return;
  const d=(r&&r.data)||{};
  if(!d.ok){toast(t(d.error==='not_linked'?'jvNoRider':'errConnection'),'error');if(d.error!=='not_linked')_ptLoad();return;}
  const msg=_lgw(()=>`${t('pckAdmSettle')}: ${_ptName(x.part_timer_id)} · ${_ptH(d.h)}`);logAction(msg);toast(msg);
  _ptLoad();
}
function _ptHtml(){
  const P=_pt();
  if(P.people===null){if(P.loadErr&&!P.busy)return _loadErr(esc(t('errConnection')),_on("_ptLoad"));if(!P.busy)_ptLoad();return skeletonList();}
  if(P.missing)return`<div class="tm-note">${t('dbPending')}</div>`;
  return _pckAdmHtml()+_ptLogHtml()+_ptTotalsHtml()+_tpyHtml()+_ptPaymentsHtml()+_ptPeopleHtml()+_jvPlacesHtml()+_ptKindsHtml();
}
function setTeamView(v){S.teamView=['parttimers','idbadges','rota','sportsdays'].includes(v)?v:'access';if(v==='rota'){_rta().fresh=1;_rta().tmAsked=0;}renderTeam();}
// ── Team > Rota (Team round B, 2026-12-18; the user: "how can we enhance the team in the staff page in all aspects") ──
// The rota is session_crew planned ahead: a week at a time, every session of it with its crew by role (the desk's roles
// and words), written exactly as the desk's crew pop-up writes (insert, a role update guarded on the role it had, delete;
// 23505 is someone added already). The store is the core's _crw; _crwLoad reads it and another desk's change comes on
// staff-ref (_crwRt -> _crwPaint, which repaints this view). Tonight's crew sits on top: who signed in today and whose
// hours are logged for the night. The rota PLANS: hours are still logged by an admin (Log hours, the close-out).
function _rta(){return S._rta||(S._rta={wk:0,pick:{},vh:{},vhAsk:new Set(),busy:0,fresh:1});}
function _rtaDay(iso,n){const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function _rtaWeek(off){const td=todayStr(),a=_rtaDay(td,-new Date(td+'T12:00:00Z').getUTCDay()+7*(off||0));return[a,_rtaDay(a,6)];} // Sunday to Saturday
function _rtaSess(a,b){return(S.sessions||[]).filter(s=>s&&!s.cancelled_at&&s.status!=='deleted'&&/^\d{4}-\d{2}-\d{2}$/.test(String(s.session_date||''))&&s.session_date>=a&&s.session_date<=b).sort((x,y)=>(x.session_date+_sessStart(x)).localeCompare(y.session_date+_sessStart(y)));}
function _rtaRoles(s){return CRW_ROLES.filter(r=>r!=='bikes'||!s||_needsBike(s));}
function _rtaN(n){return n==null?'':` <span class="rta-n num">${n}</span>`;}
// The view pills with their counts (T19): only from data already read, never a load of its own.
function _rtaPills(){
  const v=['rota','parttimers','idbadges'].includes(S.teamView)||S.teamView==='sportsdays'&&_sdySee()?S.teamView:'access',T=_tm(),P=S._pt,B=S._ibg,o=_crw();
  const nx=_rtaSess(todayStr(),_rtaDay(todayStr(),6)),rn=nx.every(s=>o.got.has(String(s.id)))?nx.reduce((n,s)=>n+_crwOf(s.id).length,0):null;
  const n={access:T.accts&&!T.acctErr?T.accts.length:null,rota:rn,parttimers:P&&P.people?P.people.filter(p=>p.active).length:null,idbadges:B&&B.rows?B.rows.filter(r=>r.reprint_at&&!r.revoked_at).length:null};
  const pill=(k,l)=>`<button type="button" class="filter-pill${v===k?' active':''}" aria-pressed="${v===k}" data-view="${k}" data-on-click="${_on('setTeamView',k)}">${t(l)}${_rtaN(n[k])}</button>`;
  return`<div class="filter-row tm-views">${pill('access','tmAccess')}${pill('rota','rtaTab')}${pill('parttimers','ptTab')}${pill('idbadges','ibgTab')}${_sdySee()?pill('sportsdays','sdyTab'):''}</div>`;
}
// Who a crew is picked from (staff_crew_people, the desk's list, kept in the same S._crwPpl).
async function _rtaPeople(){
  const R=_rta();if(S._crwPpl||R.pplBusy)return;R.pplBusy=1;
  let r;try{r=await sb.rpc('staff_crew_people');}catch(e){r={error:e};}
  R.pplBusy=0;
  if(!r||r.error){R.pplErr=1;}else{R.pplErr=0;S._crwPpl=(r.data||[]).map(x=>({u:String(x.user_id),n:String(x.name||'—'),pt:!!x.part_timer}));}
  if(S.staffTab==='team'&&S.teamView==='rota')renderTeam();
}
// a volunteer's hours for a night (staff_crew_links with the session), read once a view
async function _rtaVh(sid){
  const R=_rta();if(R.vhAsk.has(sid))return;R.vhAsk.add(sid);
  let r;try{r=await sb.rpc('staff_crew_links',{p_session:sid});}catch(e){r={error:e};}
  if(!r||r.error)return; // not read: no mark (unknown), asked again when the Rota next opens; a redraw here would ask at once, for ever
  R.vh[sid]=new Map((r.data||[]).map(x=>[String(x.user_id),Number(x.night_hours)||0]));
  if(S.staffTab==='team'&&S.teamView==='rota')renderTeam();
}
function _rtaHtml(){
  const R=_rta(),o=_crw();
  if(!S.dataLoaded){if(!R.wait){R.wait=1;Promise.resolve(_loadInFlight||loadData()).catch(()=>{}).then(()=>{R.wait=0;if(S.staffTab==='team'&&S.teamView==='rota')renderTeam();});}return skeletonList();}
  if(o.miss)return`<div class="tm-note">${t('dbPending')}</div>`;
  const[a,b]=_rtaWeek(R.wk),wk=_rtaSess(a,b),td=todayStr(),now=_rtaSess(td,td),ids=[...new Set([...wk,...now].map(s=>String(s.id)))];
  if(R.fresh){R.fresh=0;ids.forEach(i=>{o.ask.delete(i);R.vhAsk.delete(i);});_atw().at={};}
  _crwNeed(ids);_atwNeed(a,b);_rtaPeople();
  const P=_pt();if(P.people===null&&!P.busy&&!P.loadErr)_ptLoad();
  const T=_tm();if(!T.busy&&!R.tmAsked&&(!T.more||Date.now()-(R.tmAt||0)>60000)){R.tmAsked=1;R.tmAt=Date.now();_tmLoad();}
  const w=_editOk('queue');
  const nav=`<div class="rta-nav"><span class="rta-wkg"><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('rtaPrev'))}" data-on-click="${_on('_rtaWk',-1)}"><span aria-hidden="true">‹</span></button>
    <strong class="rta-wk">${esc(shortDate(a))} – ${esc(shortDate(b))}</strong>
    <button type="button" class="btn-sm btn-muted" aria-label="${esc(t('rtaNext'))}" data-on-click="${_on('_rtaWk',1)}"><span aria-hidden="true">›</span></button></span>
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_rtaWk',0)}"${R.wk?'':' disabled'}>${t('rtaThisWeek')}</button>
    ${isAdmin()?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_atnSet')}">${t('atnTitle')}</button>`:''}${w&&_crwMayAdd()?`<button type="button" class="btn-sm btn-secondary rta-copy" data-on-click="${_on('_rtaCopy')}">${t('rtaCopy')}</button>`:''}</div>`;
  const list=wk.length?wk.map(s=>_rtaCard(s,w)).join(''):_emptyState(t('rtaNone'));
  return _rtaTonight(now)+`<div class="form-section tm-sec rta-week">${nav}<div class="rta-list">${list}</div>${_rtaHours(wk)}</div>`;
}
function _rtaWhen(s){return[shortDate(s.session_date),String((parseSlots(s.bike_slots)||{})._time||'')].filter(Boolean).join(' · ');}
function _rtaCard(s,w){
  const R=_rta(),o=_crw(),sid=String(s.id),l=_crwOf(sid),roles=_rtaRoles(s),pk=R.pick[sid]||{},got=o.got.has(sid);
  const grp=CRW_ROLES.map(rl=>{const xs=l.filter(x=>x.role===rl).sort((x,y)=>String(x.name||'').localeCompare(String(y.name||'')));if(!xs.length)return'';
    const rs=roles.includes(rl)?roles:roles.concat(rl);
    return`<div class="rta-role"><span class="rta-rl">${esc(t(CRW_K[rl]))}</span>${xs.map(x=>{const id=String(x.id),nm=String(x.name||'—');return`<span class="rta-chip" data-crew="${esc(id)}"><bdi>${esc(nm)}</bdi>${w?`<select class="filter-select rta-rs" aria-label="${esc(t('crwRoleOf').replace('{0}',nm))}" data-on-change="${_on('_rtaRole',sid,id,_P('value'))}">${rs.map(r=>`<option value="${r}"${r===x.role?' selected':''}>${esc(t(CRW_K[r]))}</option>`).join('')}</select><button type="button" class="rta-x" aria-label="${esc(t('removeBtn')+' · '+nm)}" data-on-click="${_on('_rtaDel',sid,id)}">${_artIcon('close',12)}</button>`:''}</span>${_atwOff(sid,x.staff_user_id)?`<span class="rta-mk off">${esc(t('atwAway'))}</span>`:''}`;}).join('')}</div>`;}).join('');
  const on=new Set(l.map(x=>String(x.staff_user_id))),ppl=(S._crwPpl||[]).filter(x=>!on.has(x.u));
  const add=w&&_crwMayAdd()?`<div class="rta-add"><select id="rta-who-${esc(sid)}" class="filter-select" aria-label="${esc(t('crwWho'))}" data-on-change="${_on('_rtaPick',sid,'who',_P('value'))}"><option value="">${esc(t(S._crwPpl?'crwPickWho':R.pplErr?'errConnection':'loadingLabel'))}</option>${ppl.map(x=>`<option value="${esc(x.u)}"${x.u===pk.who?' selected':''}>${esc(x.n+(x.pt?' · '+t('crwPt'):'')+(_atwOff(sid,x.u)?' · '+t('atwAway'):'')+(l=>l.length?' · '+_crwClashTxt(l):'')(_crwClash(sid,x.u)))}</option>`).join('')}</select>
    <select id="rta-role-${esc(sid)}" class="filter-select" aria-label="${esc(t('crwRole'))}" data-on-change="${_on('_rtaPick',sid,'role',_P('value'))}"><option value="">${esc(t('crwRole'))}</option>${roles.map(r=>`<option value="${r}"${r===pk.role?' selected':''}>${esc(t(CRW_K[r]))}</option>`).join('')}</select>
    <button type="button" class="btn-sm btn-green" data-on-click="${_on('_rtaAdd',sid)}">${t('crwAdd')}</button><span class="inc-err rta-err" role="alert">${esc(pk.err||'')}</span></div>`:'';
  return`<div class="rta-s" data-sid="${esc(sid)}"><div class="rta-sh"><strong>${esc(_evName(s))}</strong> <span class="rta-when" dir="ltr">${esc(_rtaWhen(s))}</span></div>${_atnHtml(s,w&&_crwMayAdd())}
    ${_prpLine(sid)}${grp||`<p class="snt-none">${esc(got?t('crwNone'):t('loadingLabel'))}</p>`}${add}</div>`;
}
// The night against the numbers set for its kind of ride: a mark a role, then Full, or a button that opens the picker on the role that is short.
function _atnHtml(s,w){
  const l=_atnRows(s);if(!l)return'';
  const short=l.reduce((a,x)=>a+Math.max(0,x.n-x.on),0),sid=String(s.id);
  return`<div class="atn">${l.map(x=>`<span class="rta-mk ${x.on>=x.n?'ok':x.on?'off':'atn-0'}">${esc(t('atnOf').replace('{0}',t(CRW_K[x.r])).replace('{1}',x.on).replace('{2}',x.n))}</span>`).join('')}${!short?`<span class="atn-full">${_artIcon('check',14)} ${esc(t('atnFull'))}</span>`:w?`<button type="button" class="btn-sm btn-secondary atn-add" data-on-click="${_on('_atnAdd',sid)}">${esc(t('atnAdd').replace('{0}',short))}</button>`:`<span class="atn-full atn-less">${esc(t('atnShort').replace('{0}',short))}</span>`}</div>`;
}
function _atnAdd(sid){
  const x=(_atnRows(_sessGet(sid))||[]).find(y=>y.on<y.n);if(!x)return;
  _rtaPick(sid,'role',x.r);renderTeam();const f=document.getElementById('rta-who-'+sid);if(f)try{f.focus();}catch(_){}
}
// Settings > Business, at its People needed card
function _atnSet(){
  S.setView='business';setStaffTab('settings');let n=0;
  const go=()=>{const c=document.querySelector('[data-biz-card="crewneed"]');if(c){c.scrollIntoView({block:'start'});const f=c.querySelector('summary');if(f)f.focus({preventScroll:true});}else if(S.staffTab==='settings'&&n++<40)setTimeout(go,100);};go();
}
// Planned hours a person this week (the night's times, as the close-out counts them), each with Send: their week written out
// in WhatsApp, in the language picked (2026-12-30). Nothing goes by itself: the message opens and a person sends it.
function _rtaHours(wk){
  const R=_rta(),by=new Map(),ml=R.ml||(S.lang==='ar'?'ar':'en');
  wk.forEach(s=>{const h=Number(_ptcNightH(s))||0;_crwOf(s.id).forEach(x=>{const u=String(x.staff_user_id),e=by.get(u)||{u,n:String(x.name||'—'),c:0,h:0,l:[]};e.c++;e.h+=h;e.l.push([s,x.role]);by.set(u,e);});});
  if(!by.size)return'';
  const ready=_langLoaded(ml);if(!ready&&R.mlAsk!==ml){R.mlAsk=ml;Promise.resolve(loadLangPack(ml)).then(()=>{R.mlAsk='';if(_langLoaded(ml)&&S.staffTab==='team'&&S.teamView==='rota')renderTeam();},()=>{R.mlAsk='';});}
  if((isAdmin()||S.staffRole==='owner')&&_ibg().rows===null&&!R.numAsk){R.numAsk=1;Promise.resolve(_ibgLoad()).then(()=>{if(S.staffTab==='team'&&S.teamView==='rota')renderTeam();});}
  return`<div class="rta-sum"><div class="rta-sumh"><h3 class="axh-h">${esc(t('rtaPlanned'))}</h3>
    <span class="rta-ml" role="group" aria-label="${esc(t('atkLang'))}">${[['en','tplEnglish'],['ar','tplArabic']].map(([l,k])=>`<button type="button" class="toggle-btn${ml===l?' active':''}" aria-pressed="${ml===l}" data-on-click="${_on('_atkLang',l)}">${esc(t(k))}</button>`).join('')}</span>
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_rtaPrint')}">${_artIcon('print',14)} ${esc(t('repPrintBtn'))}</button></div>
    <ul>${[...by.values()].sort((x,y)=>y.h-x.h||x.n.localeCompare(y.n)).map(e=>{const p=_atkNum(e.u);return`<li><span class="rta-who"><bdi>${esc(e.n)}</bdi> <span class="pt-dim">${esc(t('rtaShiftsN').replace('{0}',e.c))} · ${esc(_ptH(e.h))}${p?'':' · '+esc(t('atkNoNum'))}</span></span>${ready?`<a class="btn-sm btn-secondary atk-send" href="${esc('https://wa.me/'+p+'?text='+encodeURIComponent(_atkText(e,ml)))}" target="_blank" rel="noopener noreferrer" aria-label="${esc(t('atkSendTo').replace('{0}',e.n))}">${esc(t('atkSend'))}</a>`:''}</li>`;}).join('')}</ul>${_atpHtml([...by.values()])}</div>`;
}
// What the planned hours of the part-timers cost, at each person's own rate or their kind's (2026-12-30). Rates are the admins' (the
// people list is read by them alone), so nobody else has the line. Volunteers are not paid; somebody without a rate is named.
function _atpHtml(l){
  if(!isAdmin()||!Array.isArray(_pt().people))return'';
  const ppl=new Map(_pt().people.filter(p=>p.active&&!_jvVol(p)).map(p=>[String(p.user_id),p])),x=l.filter(e=>ppl.has(e.u)).map(e=>({...e,r:Number(_ptRateOf(ppl.get(e.u),_ptKind(ppl.get(e.u).kind_id)))||0}));if(!x.length)return'';
  const no=x.filter(e=>!e.r);
  return`<div class="atp"><span>${esc(t('atpCost'))} <small class="pt-dim">${esc(_ptH(x.reduce((a,e)=>a+(e.r?e.h:0),0)))}</small></span><strong>${_money(Math.round(x.reduce((a,e)=>a+e.h*e.r,0)*100)/100)}</strong>${no.length?`<small class="pt-dim">${esc(t('atpOut').replace('{0}',()=>_commaJoin(no.map(e=>e.n))))}</small>`:''}</div>`;
}
// The number a person's week goes to: the one on their profile, else on their ID badge; none, and WhatsApp asks who it is for.
function _atkNum(uid){const p=((_tm().prof||{})[uid]||{}).phone||(_tmxBadge(uid)||{}).phone||'';const d=p?_waDigits(p):'';return/^\d{8,15}$/.test(d)?d:'';}
function _atkLang(l){_rta().ml=l==='ar'?'ar':'en';renderTeam();}
// The words of another language for as long as fn runs (its pack is here: _langLoaded)
function _atLg(l,fn){const was=S.lang;S.lang=l;try{return fn();}finally{S.lang=was;}}
function _atkText(e,l){
  return _atLg(l,()=>{const[a,b]=_rtaWeek(_rta().wk),nm=e.n==='—'?'':e.n.split(/\s+/)[0];
    return[t('atkHi').replace('{0}',()=>nm).replace('{1}',()=>_coXDay(a)+' – '+_coXDay(b)),...e.l.map(([s,r])=>[_coXDay(s.session_date),_evName(s)+' · '+sessionTime(s),t('atkPlace').replace('{0}',()=>_venueName(s)),_safeUrl(s.meet_url)||'',t('atkRole').replace('{0}',()=>t(CRW_K[r]||'crwRoleDesk'))].filter(Boolean).join('\n'))].join('\n\n').replace(/[\u2066-\u2069]/g,'');});
}
// The whole week on one sheet: a night a line, a role a column.
function _rtaPrint(){
  const[a,b]=_rtaWeek(_rta().wk),wk=_rtaSess(a,b),span=esc(shortDate(a))+' – '+esc(shortDate(b)),on=CRW_ROLES.filter(r=>wk.some(s=>_crwOf(s.id).some(x=>x.role===r)||(_atnNeed(s)||[]).some(x=>x[0]===r)));
  const cell=(s,r)=>{const l=_crwOf(s.id).filter(x=>x.role===r).map(x=>`<bdi>${esc(String(x.name||'—'))}</bdi>`),n=((_atnNeed(s)||[]).find(x=>x[0]===r)||[])[1]||0;return l.join('<br>')+(n>l.length?`${l.length?'<br>':''}<i>${esc(t('atnShort').replace('{0}',n-l.length))}</i>`:'');};
  const body=`<table><thead><tr><th>${t('rp2Night')}</th><th>${t('colSession')}</th><th>${t('infoWhere')}</th>${on.map(r=>`<th>${esc(t(CRW_K[r]))}</th>`).join('')}</tr></thead><tbody>${wk.map(s=>`<tr><td class="rp-day"><b>${esc(_coXDay(s.session_date))}</b><br>${esc(sessionTime(s))}</td><td>${esc(_evName(s))}</td><td>${esc(_venueName(s))}</td>${on.map(r=>`<td>${cell(s,r)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  _openReport(_reportShell({rid:'rota',kind:esc(t('rtaTab')),title:span,docTitle:esc(t('rtaTab'))+' '+span,maxWidth:'1180px',body}));
}
// Tonight's crew (T13): today's sessions (KSA), each person signed in today or not, and their hours for the night logged or not.
function _rtaTonight(now){
  const R=_rta(),T=_tm(),P=_pt(),td=todayStr(),more=T.more||null;
  const rows=now.map(s=>{const sid=String(s.id),l=_crwOf(sid).slice().sort((x,y)=>CRW_ROLES.indexOf(x.role)-CRW_ROLES.indexOf(y.role));
    const ppl=new Map((P.people||[]).map(p=>[String(p.user_id),p]));if(l.some(x=>ppl.has(String(x.staff_user_id))&&_jvVol(ppl.get(String(x.staff_user_id)))))_rtaVh(sid);
    const li=l.map(x=>{const u=String(x.staff_user_id),m=more&&more[u],inT=m?_ksaDayOf(m.last_sign_in_at)===td:null,p=ppl.get(u);
      const hrs=!p?null:_jvVol(p)?(R.vh[sid]?(R.vh[sid].get(u)||0)>0:null):(P.shifts||[]).some(y=>String(y.session_id)===sid&&String(y.part_timer_id)===u);
      const miss=inT===false||hrs===false;
      return`<li class="rta-p${miss?' rta-miss':''}" data-u="${esc(u)}"><bdi>${esc(String(x.name||'—'))}</bdi> <small class="pt-dim">${esc(t(CRW_K[x.role]||'crwRoleDesk'))}</small>
        ${inT==null?'':`<span class="rta-mk${inT?' ok':' off'}">${_artIcon(inT?'check':'warn',12)} ${esc(t(inT?'rtaIn':'rtaNotIn'))}</span>`}
        ${hrs==null?'':`<span class="rta-mk${hrs?' ok':' off'}">${_artIcon(hrs?'check':'clock',12)} ${esc(t(hrs?'rtaHrsYes':'rtaHrsNo'))}</span>`}</li>`;}).join('');
    return`<div class="rta-tn-s"><div class="rta-sh"><strong>${esc(_evName(s))}</strong> <span class="rta-when" dir="ltr">${esc(_rtaWhen(s))}</span></div>${_prpLine(sid)}${li?`<ul class="rta-tn-l">${li}</ul>`:`<p class="snt-none">${esc(_crw().got.has(sid)?t('crwNone'):t('loadingLabel'))}</p>`}</div>`;}).join('');
  return`<div class="form-section tm-sec rta-tonight"><h2 class="form-title">${_artIcon('people',16)} ${t('rtaTonight')}</h2>${rows||_emptyState(t('rtaNoneToday'))}</div>`;
}
function _rtaWk(n){const R=_rta();R.wk=n?R.wk+n:0;R.fresh=1;renderTeam();}
function _rtaPick(sid,k,v){const R=_rta(),p=R.pick[sid]||(R.pick[sid]={});p[k]=String(v||'');p.err='';}
// the store as _crwRt keeps it (a night read here), for a write of this page's own
function _rtaPut(op,x){const o=_crw(),sid=String(x&&x.session_id||'');if(!sid||!o.got.has(sid))return;const l=_crwOf(sid).filter(y=>String(y.id)!==String(x.id));if(op!=='DELETE')l.push(x);o.m.set(sid,l);}
function _rtaErr(sid,k,id){const R=_rta();(R.pick[sid]||(R.pick[sid]={})).err=t(k);renderTeam();const f=document.getElementById(id);if(f)try{f.focus();}catch(_){}}
async function _rtaAdd(sid){
  const R=_rta(),o=_crw(),s=_sessGet(sid),pk=R.pick[sid]||(R.pick[sid]={});if(!s||R.busy||!_editOk('queue')||!_crwMayAdd())return;
  if(!pk.who)return _rtaErr(sid,'crwErrWho','rta-who-'+sid);
  if(!_rtaRoles(s).includes(pk.role))return _rtaErr(sid,'crwErrRole','rta-role-'+sid);
  const who=(S._crwPpl||[]).find(x=>x.u===pk.who),nm=who?who.n:'',role=pk.role;
  R.busy=1;const ok=await _crwClashOk(sid,pk.who,nm);R.busy=0;if(!ok)return;
  R.busy=1;let r;
  try{r=await sb.from('session_crew').insert({session_id:sid,staff_user_id:pk.who,role}).select();}catch(e){r={error:e};}
  R.busy=0;
  if(r&&r.error&&_s10Miss(r.error)){o.miss=true;toast(t('dbPending'),'error');renderTeam();return;}
  if(r&&r.error&&r.error.code==='23505'){R.pick[sid]={who:'',role,err:t('crwAlready').replace('{0}',nm)};await _crwLoad([sid],true);renderTeam();return;} // another desk added them first
  if(_writeErr(r,'crew add'))return;
  const row=r&&Array.isArray(r.data)&&r.data[0];
  logAction(_lgw(()=>`${t('crwTitle')}: ${(row&&row.name)||nm} · ${t(CRW_K[role])} · ${_ptSessLabel(s)}`));
  R.pick[sid]={who:'',role:'',err:''};
  if(row)_rtaPut('INSERT',row);else await _crwLoad([sid],true);
  renderTeam();
}
// a new role is an update guarded on the role it had: nothing matched is another desk's change (or a refusal; the read says which)
async function _rtaRole(sid,id,v){
  const R=_rta(),x=_crwOf(sid).find(y=>String(y.id)===String(id));if(!x||!_editOk('queue')||R.busy)return;
  if(!_own(CRW_K,v)||v===x.role){renderTeam();return;}
  const from=x.role;R.busy=1;let r;
  try{r=await sb.from('session_crew').update({role:v}).eq('id',x.id).eq('role',from).select();}catch(e){r={error:e};}
  R.busy=0;
  if(_writeErr(r,'crew role')){renderTeam();return;}
  const row=r&&Array.isArray(r.data)&&r.data[0];
  if(!row){await _crwLoad([sid],true);const y=_crwOf(sid).find(z=>String(z.id)===String(id));if(y&&y.role===from)_writeErr({error:{code:'42501',message:'refused'}},'crew role');else toast(t('crwChanged'),'warning');renderTeam();return;}
  logAction(_lgw(()=>`${t('crwTitle')}: ${x.name||''} · ${t(CRW_K[from])} → ${t(CRW_K[v])}`));
  _rtaPut('UPDATE',row);renderTeam();
}
async function _rtaDel(sid,id){
  const R=_rta(),x=_crwOf(sid).find(y=>String(y.id)===String(id));if(!x||!_editOk('queue')||R.busy)return;
  R.busy=1;let r;
  try{r=await sb.from('session_crew').delete().eq('id',x.id).select('id');}catch(e){r={error:e};}
  R.busy=0;
  if(_writeErr(r,'crew remove'))return;
  if(!(r&&r.data||[]).length){await _crwLoad([sid],true);if(_crwOf(sid).some(z=>String(z.id)===String(id)))_writeErr({error:{code:'42501',message:'refused'}},'crew remove');renderTeam();return;}
  logAction(_lgw(()=>`${t('crwTitle')}: ${t('removeBtn')} · ${x.name||''}`));
  _rtaPut('DELETE',x);renderTeam();
}
// Copy last week: last week's crew onto this week's sessions on the same weekday and start time; anyone already on a night is skipped.
async function _rtaCopy(){
  const R=_rta();if(R.busy||!_editOk('queue')||!_crwMayAdd())return;
  const[a,b]=_rtaWeek(R.wk),[pa,pb]=_rtaWeek(R.wk-1),cur=_rtaSess(a,b),prev=_rtaSess(pa,pb);
  await _crwLoad([...cur,...prev].map(s=>String(s.id)),true);
  // the kind of ride is in the match, and sessions still alike are paired one to one in their order (full
  // review 2026-12-22, app50-5): two rides at the same hour each took both crews, one person planned at two places. A ride with
  // no partner last week takes nobody
  const key=s=>new Date(s.session_date+'T12:00:00Z').getUTCDay()+'|'+_sessStart(s)+'|'+_rideKind(s),rows=[];
  cur.forEach(s=>{const has=new Set(_crwOf(s.id).map(x=>String(x.staff_user_id))),roles=_rtaRoles(s);
    const pv=prev.filter(p=>key(p)===key(s)),at=cur.filter(c=>key(c)===key(s)).indexOf(s);
    pv.slice(at,at+1).forEach(p=>_crwOf(p.id).forEach(x=>{const u=String(x.staff_user_id);if(has.has(u))return;has.add(u);rows.push({session_id:s.id,staff_user_id:u,role:roles.includes(x.role)?x.role:roles[0]});}));});
  if(!rows.length){toast(t('rtaCopyNone'));renderTeam();return;}
  const twice=[...new Set(rows.flatMap(x=>{const l=_crwClash(x.session_id,x.staff_user_id,rows);if(!l.length)return[];
    const nm=(prev.flatMap(p=>_crwOf(p.id)).find(c=>String(c.staff_user_id)===x.staff_user_id)||{}).name||'—';
    return[`${nm}: ${_crwClashTxt([_sessGet(x.session_id),...l].sort((p,q)=>_sessStart(p).localeCompare(_sessStart(q))))}`];}))];
  await _atwRead(a,b);
  const nmOf=u=>(prev.flatMap(p=>_crwOf(p.id)).find(c=>String(c.staff_user_id)===u)||{}).name||'—',gone=[...new Set(rows.filter(x=>_atwOff(x.session_id,x.staff_user_id)).map(x=>`${nmOf(x.staff_user_id)}: ${_coXDay(_atwDay(x.session_id))}`))];
  if(!await askConfirm({title:t('rtaCopy'),body:esc(t('rtaCopyAsk').replace('{0}',rows.length))+(twice.length?`<div class="rta-twice"><b>${esc(t('rtaClashH'))}</b><ul>${twice.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'')+(gone.length?`<div class="rta-twice"><b>${esc(t('atwCopyH'))}</b><ul>${gone.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''),confirmLabel:t('rtaCopy'),confirmClass:'btn-primary'}))return;
  R.busy=1;let n=0,bad=0;
  try{for(const x of rows){let r;try{r=await sb.from('session_crew').insert(x).select();}catch(e){r={error:e};}
    if(r&&r.error&&r.error.code==='23505')continue; // added already (another desk)
    if(_writeErr(r,'crew copy')){bad++;break;}
    n++;const row=Array.isArray(r.data)&&r.data[0];if(row)_rtaPut('INSERT',row);}}
  finally{R.busy=0;}
  logAction(_lgw(()=>`${t('rtaCopy')} · ${a} – ${b} · ${n}`));
  toast(t('rtaCopied').replace('{0}',n),bad?'warning':'success');
  await _crwLoad(cur.map(s=>String(s.id)),true);renderTeam();
}
// The rota against the hours (T14): marks only, nothing is ticked or logged by them.
function _rtaPtcMk(C,r){if(!C||!C.rota)return'';const on=C.rota.has(String(r.who));return r.on&&!on?`<span class="rta-mk off">${esc(t('rtaOffRota'))}</span>`:!r.on&&on?`<span class="rta-mk">${esc(t('rtaOnRota'))}</span>`:'';}
function _rtaOffMk(sid,uid){if(!sid||!_crw().got.has(String(sid)))return'';return _crwOf(sid).some(x=>String(x.staff_user_id)===String(uid))?'':` <span class="rta-mk off">${esc(t('rtaOffRota'))}</span>`;}

// ── Part-timers > Payroll (T15): a month per place and person: hours, amount, paid, unpaid; volunteers hours only ──
function _tpy(){return S._tpy||(S._tpy={ym:todayStr().slice(0,7),vh:{},ask:new Set()});}
function _tpyMove(n){const Y=_tpy(),[y,m]=Y.ym.split('-').map(Number);Y.ym=n?new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7):todayStr().slice(0,7);renderTeam();}
// the volunteers' hours of the month, from their linked rider accounts (volunteer_hours)
async function _tpyVol(ym){
  const Y=_tpy(),cids=[...new Set((_pt().people||[]).filter(_jvVol).map(p=>(_jvLink(p.user_id)||{}).customer_id).filter(Boolean))];
  if(Y.ask.has(ym)||Date.now()-(Y.failAt||0)<30000)return;
  if(!cids.length){if(_pt().people)Y.vh[ym]=new Map();return;} // nobody linked (yet): not kept as asked, a link or the people's read asks again
  Y.ask.add(ym);
  const[y,m]=ym.split('-').map(Number),to=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
  let r;try{r=await sb.from('volunteer_hours').select('customer_id,hours,worked_on').in('customer_id',cids).gte('worked_on',ym+'-01').lte('worked_on',to).is('voided_at',null).limit(5000);}catch(e){r={error:e};}
  if(!r||r.error){Y.ask.delete(ym);delete Y.vh[ym];Y.failAt=Date.now();return;} // asked again with the next draw, half a minute on
  const mp=new Map();(r.data||[]).forEach(x=>mp.set(String(x.customer_id),(mp.get(String(x.customer_id))||0)+(Number(x.hours)||0)));Y.vh[ym]=mp;
  if(S.staffTab==='team'&&S.teamView==='parttimers')renderTeam();
}
// [{place, rows:[{p, h, m, paid, owe, vol}], tot}] for the month
function _tpyRows(){
  const Y=_tpy(),P=_pt(),L=(P.shifts||[]).filter(x=>String(x.work_date||'').slice(0,7)===Y.ym),vh=Y.vh[Y.ym];
  const by=new Map(),r2=v=>Math.round(v*100)/100;
  (P.people||[]).forEach(p=>{
    // the entries a person has count whatever their category is now (full review 2026-12-22, app50-7): a part-timer made
    // a volunteer kept entries What we owe counted and this table dropped; a volunteer's hours are a line of their own
    const es=[],s=_ptSum(L.filter(x=>x.part_timer_id===p.user_id));if(s.n)es.push({p,vol:false,h:s.h,m:s.m,paid:s.paid,owe:s.owe});
    if(_jvVol(p)){const c=(_jvLink(p.user_id)||{}).customer_id,h=vh&&c?vh.get(String(c))||0:0;if(h)es.push({p,vol:true,h:r2(h),m:0,paid:0,owe:0});}
    if(!es.length)return;
    const pl=_jvPlace(p.place_id),k=pl?pl.name:t('tpyNoPlace');(by.get(k)||by.set(k,[]).get(k)).push(...es);});
  const sum=rs=>rs.reduce((o,e)=>({h:r2(o.h+e.h),m:r2(o.m+e.m),paid:r2(o.paid+e.paid),owe:r2(o.owe+e.owe)}),{h:0,m:0,paid:0,owe:0});
  return[...by].sort((a,b)=>a[0].localeCompare(b[0])).map(([place,rs])=>({place,rows:rs.sort((a,b)=>a.vol-b.vol||String(a.p.name).localeCompare(String(b.p.name))),tot:sum(rs)}));
}
function _tpyHtml(){
  const Y=_tpy();if(Y.vh[Y.ym]===undefined)_tpyVol(Y.ym);
  let title=Y.ym;try{const[y,m]=Y.ym.split('-').map(Number);title=_fmtD(new Date(y,m-1,15),{month:'long',year:'numeric'});}catch(_){}
  const G=_tpyRows(),all=G.flatMap(g=>g.rows),tot=G.reduce((o,g)=>({h:o.h+g.tot.h,m:o.m+g.tot.m,paid:o.paid+g.tot.paid,owe:o.owe+g.tot.owe}),{h:0,m:0,paid:0,owe:0});
  const num=(e,k)=>e.vol?'<span class="pt-dim">—</span>':_money(e[k]);
  const body=G.map(g=>`<tr class="tpy-place"><th scope="rowgroup">${esc(g.place)}</th><td>${esc(_ptH(g.tot.h))}</td><td>${_money(g.tot.m)}</td><td>${_money(g.tot.paid)}</td><td><strong>${_money(g.tot.owe)}</strong></td></tr>`
    +g.rows.map(e=>`<tr data-pt="${esc(e.p.user_id)}"><td class="tpy-who"><bdi>${esc(e.p.name)}</bdi>${e.vol?` <small class="pt-dim">${esc(t('jvCatVol'))}</small>`:''}</td><td>${esc(_ptH(e.h))}</td><td>${num(e,'m')}</td><td>${num(e,'paid')}</td><td>${num(e,'owe')}</td></tr>`).join('')).join('');
  const tbl=all.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrap"><table class="queue-table pt-table tpy-table"><thead><tr><th>${t('ptWho')}</th><th>${t('ptTotHours')}</th><th>${t('ptColAmount')}</th><th>${t('ptPaid')}</th><th>${t('ptUnpaid')}</th></tr></thead><tbody>${body}</tbody>
    <tfoot><tr class="tpy-tot"><th scope="row">${t('ptTotal')}</th><td>${esc(_ptH(Math.round(tot.h*100)/100))}</td><td>${_money(tot.m)}</td><td>${_money(tot.paid)}</td><td><strong>${_money(tot.owe)}</strong></td></tr></tfoot></table></div>
    <div class="pt-foot"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_tpyCsv')}">${ICON_EXPORT} ${t('exportBtn')}</button></div>`:_emptyState(t('ptNoEntries'));
  return`<div class="form-section tm-sec tpy"><h2 class="form-title">${t('tpyTitle')}</h2>
    <div class="cal-head tpy-nav"><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_tpyMove',-1)}" aria-label="${esc(t('calPrev'))}"><span aria-hidden="true">‹</span></button><strong class="tpy-m">${esc(title)}</strong><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_tpyMove',1)}" aria-label="${esc(t('calNext'))}"><span aria-hidden="true">›</span></button>${Y.ym===todayStr().slice(0,7)?'':`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_tpyMove',0)}">${t('lbWindowMonth')}</button>`}</div>
    ${tbl}</div>`;
}
function _tpyCsv(){
  const Y=_tpy(),G=_tpyRows(),rows=[[t('jvPlace'),t('ptWho'),t('jvCat'),t('ptTotHours'),t('ptColAmount'),t('ptPaid'),t('ptUnpaid')]];
  G.forEach(g=>{g.rows.forEach(e=>rows.push([g.place,e.p.name,e.vol?t('jvCatVol'):t('ptOne'),e.h,e.vol?'':e.m,e.vol?'':e.paid,e.vol?'':e.owe]));rows.push([g.place,t('ptTotal'),'',g.tot.h,g.tot.m,g.tot.paid,g.tot.owe]);});
  _downloadCsv(`payroll-${Y.ym}.csv`,rows,'payroll',G.reduce((n,g)=>n+g.rows.length,0));
}
// An account that is a part-timer says so on its card (Part-timers is where it is set).
function _ptTag(uid){const p=S._pt&&S._pt.people&&S._pt.people.find(x=>x.user_id===uid);return p?`<span class="tm-pin on pt-tag">${esc(_jvLabel(p))}</span>`:'';}
function _tmDraft(uid){
  const T=_tm(),a=(T.accts||[]).find(x=>x.user_id===uid);if(!a||a.is_me)return null;
  if(T.edit[uid])return T.edit[uid];
  const c=_tmMoreOff()?null:_tmCapsOf(uid); // no caps read: none taken (a cap tapped later takes them then), never the defaults
  return(T.edit[uid]={role:a.role,view:_modIds(a.modules_view),edit:_modIds(a.modules_edit),caps:c,caps0:c&&{...c}});
}
// A list that holds every section the role has is stored as null, "everything it allows".
// The Saturday ride (2026-12-12) is no role's by itself: a null list ("every section") does not hold it, so a list that
// names it is always written out.
// An admin has every section, this one too.
function _tmSees(view,k,role){return Array.isArray(view)?view.includes(k):(k!=='satride'||role==='admin');}
function _tmNorm(d){
  const secs=_roleTabs(d.role),adm=d.role==='admin';
  if(Array.isArray(d.view)){d.view=d.view.filter(k=>secs.includes(k));if(adm?secs.every(k=>d.view.includes(k)):(!d.view.includes('satride')&&secs.every(k=>k==='satride'||d.view.includes(k))))d.view=null;}
  if(Array.isArray(d.edit)){d.edit=d.edit.filter(k=>secs.includes(k)&&_tmSees(d.view,k,d.role));if(secs.every(k=>d.edit.includes(k)||(k==='satride'&&!_tmSees(d.view,k,d.role))))d.edit=null;}
}
function _tmToggle(uid,kind,k){
  const d=_tmDraft(uid);if(!d)return;
  const secs=_roleTabs(d.role);
  const list=Array.isArray(d[kind])?[...d[kind]]:(kind==='edit'&&Array.isArray(d.view)?[...d.view]:secs.filter(x=>x!=='satride'||d.role==='admin'));
  const i=list.indexOf(k);if(i>=0)list.splice(i,1);else{list.push(k);_MOD_OPT.forEach(c=>{if(_MOD_PARENT[c]===k&&secs.includes(c)&&!list.includes(c))list.push(c);});}
  d[kind]=_tmFollow(list,secs);if(kind==='view'&&Array.isArray(d.edit))d.edit=_tmFollow([...d.edit],secs);_tmNorm(d);renderTeam();
}
// ── Team: access hours per account (20261213250000) ──
function _axhRowHtml(a,d){
  const T=_tm();if(!T.hours||!isAdmin()||(d&&d.role==='admin')||a.role==='admin')return'';
  const h=T.hours[a.user_id]||null;
  return`<div class="tm-row axh-row"><span class="tm-lbl">${t('axhRowLbl')}</span><span class="axh-sum" dir="ltr">${esc(_axhSummary(h))}</span>
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_axhEdOpen',a.user_id)}">${t('axhSetBtn')}</button></div>`;
}
function _axhEd(){return S._axhEd;}
function _axhEdOpen(uid){
  const T=_tm(),a=(T.accts||[]).find(x=>x.user_id===uid);if(!a)return;
  const h=JSON.parse(JSON.stringify((T.hours||{})[uid]||{}));
  S._axhEd={uid,name:_tmName(a)||a.email||'',role:a.role,view:_modIds(a.modules_view),h:{all:h.all||{},sec:h.sec||{},act:h.act||{},...(_axhRotaOn(h)?{rota:{b:+h.rota.b||0,a:+h.rota.a||0}}:{})},bulk:{f:'18:00',t:'23:00'}};
  _axhEdDraw();
}
// a week: one row a day, a tick and a start and an end (one range a day; a second range kept as it was)
function _axhWeekHtml(g,key,w){
  return`<div class="axh-week" data-g="${g}" data-k="${esc(key)}">${[0,1,2,3,4,5,6].map(d=>{const r=(Array.isArray(w[d])&&w[d][0])||null,on=!!r,id=`axh-${g}-${key||'all'}-${d}`;
    return`<div class="axh-day${on?' on':''}"><label class="axh-dn"><input type="checkbox" id="${id}-on"${on?' checked':''} data-on-change="${_on('_axhSetDay',g,key,d,'on',_P('checked'))}"><span>${esc(_axhDay(d))}</span></label>
      <input type="time" id="${id}-f" aria-label="${esc(_axhDay(d)+' '+t('axhFrom'))}" value="${esc(r?r[0]:'')}"${on?'':' disabled'} data-on-change="${_on('_axhSetDay',g,key,d,'f',_P('value'))}">
      <span aria-hidden="true">–</span>
      <input type="time" id="${id}-t" aria-label="${esc(_axhDay(d)+' '+t('axhTo'))}" value="${esc(r?r[1]:'')}"${on?'':' disabled'} data-on-change="${_on('_axhSetDay',g,key,d,'t',_P('value'))}"></div>`;}).join('')}
    <div class="axh-bulk"><span>${esc(t('axhBulk'))}</span><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_axhApply',g,key)}">${esc(t('axhApply'))}</button></div></div>`;
}
function _axhW(g,key){const E=_axhEd();if(!E)return null;if(g==='all')return E.h.all;return E.h[g][key]||null;}
function _axhSetDay(g,key,d,f,v){
  const E=_axhEd();if(!E)return;
  const w=_axhW(g,key);if(!w)return;
  const r=(Array.isArray(w[d])&&w[d][0])?[...w[d][0]]:[E.bulk.f,E.bulk.t];
  if(f==='on'){if(v===true||v==='true')w[d]=[r,...((Array.isArray(w[d])?w[d]:[]).slice(1))];else delete w[d];_axhEdDraw();return;}
  r[f==='f'?0:1]=String(v||'');w[d]=[r,...((Array.isArray(w[d])?w[d]:[]).slice(1))];
}
// the first ticked day's times go to every ticked day
function _axhApply(g,key){
  const w=_axhW(g,key);if(!w)return;const ds=Object.keys(w).filter(d=>Array.isArray(w[d])&&w[d].length);if(!ds.length)return;
  const r=w[ds[0]][0];ds.forEach(d=>{w[d]=[[r[0],r[1]],...w[d].slice(1)];});_axhEdDraw();
}
function _axhOwn(g,key,on){const E=_axhEd();if(!E)return;if(on===true||on==='true'||on==='own')E.h[g][key]=E.h[g][key]||{};else delete E.h[g][key];_axhEdDraw();}
function _axhClearAll(){const E=_axhEd();if(!E)return;E.h={all:{},sec:{},act:{}};_axhEdDraw();}
function _axhEdClose(){S._axhEd=null;const m=document.getElementById('axh-modal');if(m){m.style.display='none';m.innerHTML='';}}
function _axhEdDraw(){
  const E=_axhEd();if(!E)return;
  let m=document.getElementById('axh-modal');if(!m){m=document.createElement('div');m.id='axh-modal';document.body.appendChild(m);}
  const secs=_roleTabs(E.role).filter(k=>k!=='satride'&&(!Array.isArray(E.view)||E.view.includes(k)));
  const own=(g,key,label,offL)=>{const on=Object.prototype.hasOwnProperty.call(E.h[g],key);return`<div class="axh-own${on?' on':''}" data-own="${g}:${esc(key)}">
      <div class="axh-own-h"><b>${esc(label)}</b><select class="filter-select" aria-label="${esc(label)}" data-on-change="${_on('_axhOwn',g,key,_P('value'))}"><option value="same"${on?'':' selected'}>${esc(t(offL))}</option><option value="own"${on?' selected':''}>${esc(t('axhOwn'))}</option></select></div>
      ${on?_axhWeekHtml(g,key,E.h[g][key]):''}</div>`;};
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop"><div class="confirm-box axh-ed" role="dialog" aria-modal="true" aria-labelledby="axh-ed-h">
    <div class="chrome-dh10"><div class="chrome-dt" id="axh-ed-h">${esc(t('axhTitle'))} · <bdi>${esc(E.name)}</bdi></div>
      <button type="button" data-on-click="${_on('_axhEdClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody axh-body">
      <p class="ca-sub">${esc(t('axhSub'))}</p>
      ${_axhRotaEdHtml(E)}
      <h3 class="axh-h">${esc(t('axhWhole'))}</h3>${_axhWeekHtml('all','',E.h.all)}
      <h3 class="axh-h">${esc(t('axhSecs'))}</h3>${secs.map(k=>own('sec',k,_sectionName(k),'axhSame')).join('')}
      <h3 class="axh-h">${esc(t('axhActs'))}</h3>${AXH_ACTS.map(([k,l])=>own('act',k,t(l),'axhNoOwn')).join('')}
      <div id="axh-err" class="set-err" role="alert"></div>
    </div>
    <div class="chrome-dact">
      <button type="button" class="btn-secondary" data-on-click="${_on('_axhClearAll')}">${esc(t('axhAlways'))}</button>
      <button type="button" class="btn-primary chrome-mw100" data-on-click="${_on('_axhSave')}">${esc(t('saveBtn'))}</button>
    </div></div></div>`;
}
// what is saved: ticked days with a start and an end that differ; an empty account week and no own hours = null (always open)
// Follow the rota (T12): a switch, then the minutes before a shift starts and after it ends (default 60 / 60).
const AXH_ROTA_M=[0,15,30,60,90,120];
function _axhRotaEdHtml(E){
  const r=E.h.rota,sel=(k,lbl)=>{const v=r[k]|0,o=AXH_ROTA_M.includes(v)?AXH_ROTA_M:[...AXH_ROTA_M,v].sort((x,y)=>x-y);return`<label class="axh-rota-m">${esc(t(lbl))} <select id="axh-rota-${k}" class="filter-select" data-on-change="${_on('_axhRotaSet',k,_P('value'))}">${o.map(m=>`<option value="${m}"${m===v?' selected':''}>${esc(_axhMinT(m))}</option>`).join('')}</select></label>`;};
  return`<div class="axh-rota${r?' on':''}"><label class="axh-dn"><input type="checkbox" id="axh-rota-on"${r?' checked':''} data-on-change="${_on('_axhRotaSet','on',_P('checked'))}"><span>${esc(t('axhRotaFollow'))}</span></label>${r?sel('b','axhRotaBefore')+sel('a','axhRotaAfter'):''}</div>`;
}
function _axhRotaSet(k,v){const E=_axhEd();if(!E)return;if(k==='on'){if(v===true||v==='true')E.h.rota=E.h.rota||{b:60,a:60};else delete E.h.rota;_axhEdDraw();return;}if(E.h.rota)E.h.rota[k]=Math.max(0,Math.min(240,parseInt(v,10)||0));}
function _axhOut(){
  const E=_axhEd(),bad=[];
  const clean=(w,label)=>{const o={};for(let d=0;d<7;d++){const a=(Array.isArray(w&&w[d])?w[d]:[]).filter(r=>Array.isArray(r));if(!a.length)continue;
    for(const r of a){if(_axhMin(r[0])==null||_axhMin(r[1])==null||r[0]===r[1]){bad.push(label+' · '+_axhDay(d));}}o[d]=a.map(r=>[r[0],r[1]]);}return o;};
  const out={},all=clean(E.h.all,t('axhWhole'));if(Object.keys(all).length)out.all=all;
  if(E.h.rota)out.rota={b:Math.max(0,Math.min(240,E.h.rota.b|0)),a:Math.max(0,Math.min(240,E.h.rota.a|0))};
  ['sec','act'].forEach(g=>{const o={};Object.keys(E.h[g]).forEach(k=>{const c=clean(E.h[g][k],g==='sec'?_sectionName(k):_axhActName(k));if(Object.keys(c).length)o[k]=c;});if(Object.keys(o).length)out[g]=o;});
  return{out:Object.keys(out).length?out:null,bad};
}
async function _axhSave(){
  const E=_axhEd();if(!E||E.busy)return;
  const{out,bad}=_axhOut(),err=document.getElementById('axh-err');
  if(bad.length){if(err)err.textContent=t('axhErrTime').replace('{0}',bad.join(', '));return;}
  E.busy=true;let r;try{r=await sb.rpc('staff_set_access_hours',{p_user:E.uid,p_hours:out});}finally{E.busy=false;}
  if(_writeErr(r,'access hours'))return;
  const T=_tm();if(T.hours){if(out)T.hours[E.uid]=out;else delete T.hours[E.uid];}
  const msg=_lgw(()=>t('axhSaved').replace('{0}',E.name));logAction(_lgw(()=>`${_lgwV(msg)} · ${_axhSummary(out)}`));toast(msg);_axhEdClose();renderTeam();
}

// Custom bikes (2026-12-01) is opened and changed by whoever opens and changes Sales, as the database reads it
// (_staff_mod('cashier')): it has no chip on the Team page, and a list holds it exactly when it holds Sales. So taking
// Sales off an account never leaves a section behind that staff_set_access does not know and would refuse.
// Since 2026-12-13 (the user: "let me switch those off separately") Custom bikes and Forgot password have chips of their own:
// switching Sales or Bookings on brings them on (_tmToggle), switching it off takes them off, and each can then be taken off alone.
function _tmFollow(list,secs){
  _MOD_OPT.forEach(k=>{const i=list.indexOf(k);if(i>=0&&!list.includes(_MOD_PARENT[k]))list.splice(i,1);});
  return list;
}
function _tmRole(uid,v){const d=_tmDraft(uid);if(!d)return;const was=d.role;d.role=_roleNorm(v,'frontdesk');if(d.role==='owner')d.edit=[];else if(was==='owner')d.edit=null;_tmNorm(d);renderTeam();} // leaving Owner: its empty change list goes, the new role changes everything it opens, as _tmPreset (bug hunt 2026-11-18) // an owner reads everything and changes nothing, until the admin ticks a section
// The lists a Save writes (staff round s10, item 42): an admin's stay null (every section), a volunteer's are the database's
// own; every other role's are written out, never null, so the database never reads "everything" into an account. A draft's
// null ("every section its role allows") is the role's sections, and a null edit list is the sections it opens.
function _tmLists(d){
  if(d.role==='admin'||d.role==='volunteer')return{view:d.view,edit:d.edit};
  if(d.role==='door'||d.role==='bikecrew')return{view:null,edit:null}; // a Bike crew account's too (20261224150000) // a Door account's lists are the database's own: Bookings to read, nothing to change (20261111180500)
  const view=Array.isArray(d.view)?d.view:_roleTabs(d.role).filter(k=>k!=='satride');
  return{view:[...view],edit:Array.isArray(d.edit)?[...d.edit]:d.role==='owner'?[]:[...view]}; // the Owner only looks (the database refuses its changes whatever the list)
}
// What a Save on an account card changes, for its confirm: the role, the sections it opens and changes, the rights.
function _scYAccBody(a,d){
  const secs=k=>Array.isArray(k)?k:_roleTabs(d.role).filter(x=>x!=='satride'||d.role==='admin'),names=l=>l.length?l.map(_sectionName).join(', '):'—';
  const lines=[];
  if(d.role!==a.role)lines.push(`${t('tmRoleFor').replace('{0}',a.email||'')}: ${_roleLabel(_roleNorm(a.role,'frontdesk'))} → ${_roleLabel(d.role)}`);
  if(d.role==='admin'&&a.role!=='admin')lines.push(t('scYAccAdmin'));
  else if(d.role==='door')lines.push(t('tmDoorNote'));
  else if(d.role==='bikecrew')lines.push(t('tmBikeCrewNote'));
  else{lines.push(`${t('acctView')}: ${names(secs(d.view))}`);lines.push(`${t('acctEdit')}: ${names(d.edit===null&&Array.isArray(d.view)?d.view:secs(d.edit))}`);}
  const pc=_tmCapsOut(a.user_id,d);if(pc)lines.push(`${t('tmCaps')}: ${TM_CAPS.filter(c=>pc[_tmCapKey(c[0])]).map(c=>t(c[1])).join(', ')||'—'}`);
  return lines.map(l=>`<div>${esc(l)}</div>`).join('');
}
async function _tmSave(uid){
  const T=_tm(),d=T.edit[uid],a=(T.accts||[]).find(x=>x.user_id===uid);if(!d||!a)return;
  if(Array.isArray(d.view)&&!d.view.length){toast(t('acctOneSection'),'error');return;}
  // A role, sections or rights change asks a confirm that says what changes, then the operator's PIN (the staff review,
  // 2026-10-28, S12-team-settings-08): it took two taps, on a device whose lock waits 12 hours. The database still checks
  // is_admin() alone; staff_set_access has no approval argument yet.
  const what=t('scYAccWhat').replace('{0}',a.email||'');
  if(!await askConfirm({title:what,body:_scYAccBody(a,d),confirmLabel:t('saveBtn'),confirmClass:d.role==='admin'&&a.role!=='admin'?'btn-red':'btn-primary'}))return;
  if(!await _pinApprove(what))return;
  const lv=_tmLists(d);
  const r=await _rauRpc(()=>sb.rpc('staff_set_access',{p_user:uid,p_role:d.role,p_view:_modSend(lv.view,_roleTabs(d.role)),p_edit:_modSend(lv.edit,_roleTabs(d.role))}));if(r===null)return; // the sections _modIds derives stay off the wire
  if(_writeErr(r,'staff access'))return;
  const pc=_tmCapsOut(uid,d);
  if(pc){ // what the account may do besides its sections (2026-10-09)
    if(!pc.can_see_pii_unmasked)delete pc.can_see_pii_unmasked; // off is the default; a database before 20261009220000 refuses the name
    const rc=await sb.rpc('staff_set_caps',{p_user:uid,p_caps:pc});
    if(_writeErr(rc,'staff caps')){ // the role and sections are saved: logged and read again; the draft stays for the rights
      logAction(_lgw(()=>`${t('acctSaved').replace('{0}',a.email||'')} · ${d.role}${lv.view?' · '+lv.view.join(','):''}${lv.edit?' / '+lv.edit.join(','):''}`));_tmLoad();return;}
    logAction(_lgw(()=>t('tmCapsLog').replace('{0}',a.email||'').replace('{1}',TM_CAPS.filter(c=>pc[_tmCapKey(c[0])]).map(c=>t(c[1])).join(', ')||'-')));
  }
  delete T.edit[uid];
  const msg=_lgw(()=>t('acctSaved').replace('{0}',a.email||''));
  logAction(_lgw(()=>`${_lgwV(msg)} · ${d.role}${lv.view?' · '+lv.view.join(','):''}${lv.edit?' / '+lv.edit.join(','):''}`));toast(`${msg}`);
  _tmLoad();
}
async function _tmAdd(){
  const i=document.getElementById('tm-add-name');const v=String((i&&i.value)||'').trim().slice(0,40);
  if(!v){if(i){_fieldErr(i,t('errFieldRequired'));i.focus();}return;}
  if(!/^[\p{L} ]{2,40}$/u.test(v)){if(i){_fieldErr(i,t('errNameChars'));i.focus();}return;} // names: letters and spaces only, as Team's Invite
  if(i)i.value='';
  if(!(S.teamMembers||[]).includes(v)){S.teamMembers=[...(S.teamMembers||[]),v].sort();await _teamRosterSave([v],[]);}
  _tmLoad();
}
function _tmRemove(name){
  confirmDialog({title:t('removeBtn'),body:esc(name),confirmLabel:t('removeBtn'),confirmClass:'btn-red',onConfirm:()=>{
    S.teamMembers=(S.teamMembers||[]).filter(n=>n!==name);_teamRosterSave([],[name]);
    const T=_tm();T.ops=(T.ops||[]).filter(o=>o.name!==name);renderTeam();
    logAction(_lgw(()=>`${t('removeBtn')}: ${name}`));
  }});
}
async function _tmSetPin(name){
  const v=await promptDialog({title:t('opsPinPrompt').replace('{0}',name),numeric:true,autocomplete:'one-time-code'});
  if(v==null)return;
  const pin=_asciiDigits(String(v)).trim();
  if(!/^\d{4}$/.test(pin)){toast(t('opsPinBad'),'error');return;}
  const r=await sb.rpc('staff_set_operator_pin',{p_name:name,p_pin:pin});
  if(_writeErr(r,'operator pin'))return;
  const msg=_lgw(()=>t('opsPinSaved').replace('{0}',name));logAction(msg);toast(`${msg}`);_tmLoad();
}
async function _tmClearPin(name){
  const r=await sb.rpc('staff_set_operator_pin',{p_name:name,p_pin:null});
  if(_writeErr(r,'operator pin'))return;
  const msg=_lgw(()=>t('opsPinCleared').replace('{0}',name));logAction(msg);toast(`${msg}`);_tmLoad();
}
// ── Team > Open Sports Days (the user, 2026-12-30; migration 20261230100000) ──
// Which of a few named people attended each Open Sports Day and which did not, when they came and left, and the figures of
// the period ("visualization system to check who attended or not and stats for it"). staff_sday_book answers
// see:false to an account that is not on the list, and then neither the pill nor the page is drawn; only its one editor
// gets Edit (the database refuses anyone else). Who is listed is set by SQL alone (sports_day_people).
function _sdy(){return S._sdy||(S._sdy={mo:todayStr().slice(0,7),n:1,d:null,got:'',busy:false,err:false,uid:''});}
// Asked once an account, as Team opens; the answer draws the pill.
function _sdySee(){
  const A=_sdy(),u=String(S._pckUid||'');
  if(A.uid!==u){A.uid=u;A.d=null;A.got='';A.err=false;}
  if(!A.d&&!A.busy&&(!A.err||Date.now()-(A.errAt||0)>15000))_sdyLoad(); // a read that failed is asked again by a later drawing
  return!!(A.d&&A.d.see);
}
function _sdyKey(){const A=_sdy();return A.mo+'|'+A.n;}
async function _sdyLoad(){
  const A=_sdy();if(A.busy||!sb)return;A.busy=true;A.err=false;
  const k=_sdyKey(),u=A.uid,p=A.mo.split('-').map(Number),iso=d=>d.toISOString().slice(0,10); // n months, ending with the one chosen
  let r;try{r=await sb.rpc('staff_sday_book',{p_from:iso(new Date(Date.UTC(p[0],p[1]-A.n,1))),p_to:iso(new Date(Date.UTC(p[0],p[1],0)))});}catch(e){r={error:e};}
  A.busy=false;
  if(A.uid!==u||_sdyKey()!==k){_sdyLoad();return;} // another account or period was asked for meanwhile
  if(r&&r.error){A.err=true;A.errAt=Date.now();if(!_rpcAbsent(r.error))console.error('sports days load',r.error);}
  else{A.d=(r&&r.data)||{};A.got=k;}
  if(S.view==='staff'&&S.staffTab==='team'&&A.d&&A.d.see)renderTeam();
}
function _sdySet(k,v){
  const A=_sdy();
  if(k==='mo'){if(!/^\d{4}-\d{2}$/.test(String(v||''))||v>todayStr().slice(0,7))return;A.mo=v;}
  else A.n=[1,3,12].includes(Number(v))?Number(v):1;
  _sdyLoad();renderTeam();const e=document.getElementById('sdy-'+k);if(e)e.focus();
}
function _sdyRow(day,id){return((_sdy().d||{}).rows||[]).find(x=>x.day===day&&x.id===id)||null;}
function _sdyMin(v){if(!v)return null;const p=v.split(':').map(Number),m=p[0]*60+p[1];return m<360?m+1440:m;} // before 06:00 is after midnight
function _sdyIn(x){const m=_sdyMin(x.in),o=_sdyMin(x.out);return m!==null&&o!==null&&m>o?m-1440:m;} // but an arrival at 05:30 with a departure at 08:00 is that morning's
// One person's figures: only days with an entry count, and an average only the days that carry its times.
function _sdyStat(id){
  const L=((_sdy().d||{}).rows||[]).filter(x=>x.id===id),Y=L.filter(x=>x.yes),avg=a=>{a=a.filter(x=>x!==null);return a.length?Math.round(a.reduce((n,x)=>n+x,0)/a.length):null;};
  return{n:L.length,yes:Y.length,pct:L.length?Math.round(Y.length*100/L.length):null,in:avg(Y.map(_sdyIn)),out:avg(Y.map(x=>_sdyMin(x.out))),stay:avg(Y.map(x=>x.in&&x.out?_sdyMin(x.out)-_sdyIn(x):null))};
}
function _sdyHtml(){
  const A=_sdy(),d=A.d,hm=m=>m===null?'–':`<bdi dir="ltr">${String(Math.floor(m/60)%24).padStart(2,'0')}:${String(m%60).padStart(2,'0')}</bdi>`;
  const bar=`<div class="filter-row sdy-bar"><input id="sdy-mo" type="month" class="filter-select" value="${esc(A.mo)}" max="${todayStr().slice(0,7)}" aria-label="${esc(t('sdyMonth'))}" data-on-change="${_on('_sdySet','mo',_P('value'))}">
    <select id="sdy-n" class="filter-select" aria-label="${esc(t('sdyPeriod'))}" data-on-change="${_on('_sdySet','n',_P('value'))}">${[[1,'sdyP1'],[3,'sdyP3'],[12,'sdyP12']].map(([n,l])=>`<option value="${n}"${A.n===n?' selected':''}>${esc(t(l))}</option>`).join('')}</select></div>`;
  if(A.err&&!A.busy)return bar+_loadErr(esc(t('errConnection')),_on('_sdyLoad'));
  if(A.got!==_sdyKey())return bar+skeletonList();
  if(!d.days.length)return bar+_emptyState(t('sdyNone'));
  const card=p=>{const x=_sdyStat(p.id),f=(l,v)=>`<div><dt>${esc(t(l))}</dt><dd>${v}</dd></div>`;
    return`<div class="form-section tm-sec sdy-card" data-p="${esc(p.id)}"><h2 class="sdy-nm"><bdi>${esc(p.name)}</bdi></h2>
      <div class="sdy-big"><strong>${x.pct===null?'–':x.pct+'%'}</strong><span>${esc(t('sdyOf').replace('{0}',x.yes).replace('{1}',x.n))}</span></div>
      <div class="sdy-meter" aria-hidden="true"><i data-cssv="${_cssv({'--sdy-w':(x.pct||0)+'%'})}"></i></div>
      <dl>${f('sdyAvgIn',hm(x.in))}${f('sdyAvgOut',hm(x.out))}${f('sdyAvgStay',hm(x.stay))}</dl></div>`;};
  const cell=(day,p)=>{const x=_sdyRow(day,p.id),k=!x?'wait':x.yes?'yes':'no',l=t(!x?'sdyWait':x.yes?'sdyYes':'sdyNo');
    return`<td data-label="${esc(p.name)}"><span class="sdy-c sdy-${k}"><b><span aria-hidden="true">${k==='yes'?'✓':k==='no'?'✕':'–'}</span> ${esc(l)}</b>${x&&(x.in||x.out)?`<bdi dir="ltr">${esc(x.in||'…')}–${esc(x.out||'…')}</bdi>`:''}</span></td>`;};
  return bar+`<div class="sdy-cards" id="sdy-stats">${d.people.map(card).join('')}</div>
    <div class="form-section tm-sec" id="sdy-book"><div tabindex="0" role="group" aria-label="${esc(t('sdyTab'))}" class="table-wrap"><table class="t-cards queue-table pt-table sdy-table"><thead><tr><th>${t('colDate')}</th>${d.people.map(p=>`<th><bdi>${esc(p.name)}</bdi></th>`).join('')}${d.edit?'<th></th>':''}</tr></thead><tbody>${d.days.map(day=>`<tr data-day="${esc(day)}"><td><strong>${esc(shortDate(day))}</strong></td>${d.people.map(p=>cell(day,p)).join('')}${d.edit?`<td class="pt-acts"><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('editBtn'))} · ${esc(shortDate(day))}" data-on-click="${_on('_sdyEdit',day)}">${esc(t('editBtn'))}</button></td>`:''}</tr>`).join('')}</tbody></table></div></div>`;
}
// One day at a time: each person attended, did not, or is not entered yet; the two times, both optional, for one who did.
function _sdyEdit(day){
  const d=_sdy().d,m=document.getElementById('confirm-modal');if(!d||!d.edit||!m)return;
  S._sdyE={day,busy:false};m.style.display='block';
  const f=(p,k,l,v)=>`<label class="sdy-f"><span>${esc(t(l))}</span><input class="vm-in" type="time" data-sdy="${k}" data-id="${esc(p.id)}" value="${esc(v||'')}"></label>`;
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_jvAlBack',_EV,_EL)}"><div class="confirm-box vm-dlg pck-cdlg sdy-dlg" role="dialog" aria-modal="true" aria-labelledby="sdy-t">
    <div class="cmy-rej-head"><div class="cmy-minw0"><div id="sdy-t" class="chrome-dt">${esc(t('sdyTab'))} · ${esc(shortDate(day))}</div></div><button type="button" data-on-click="${_on('closeConfirm')}" aria-label="${esc(t('closeBtn'))}" class="chrome-x x-close">&times;</button></div>
    <div class="vm-dlg-b">${d.people.map(p=>{const x=_sdyRow(day,p.id),st=!x?'':x.yes?'yes':'no';return`<div class="sdy-p" role="group" aria-label="${esc(p.name)}"><label class="sdy-f sdy-who"><span><bdi>${esc(p.name)}</bdi></span><select class="filter-select" data-sdy="st" data-id="${esc(p.id)}" data-on-change="${_on('_sdyPick',_EL)}">${[['','sdyWait'],['yes','sdyYes'],['no','sdyNo']].map(([v,l])=>`<option value="${v}"${v===st?' selected':''}>${esc(t(l))}</option>`).join('')}</select></label><div class="sdy-times"${st==='yes'?'':' hidden'}>${f(p,'in','sdyCame',x&&x.in)}${f(p,'out','sdyLeft',x&&x.out)}</div></div>`;}).join('')}
      <div id="sdy-err" role="alert"></div><button type="button" class="btn-primary" id="sdy-go" data-on-click="${_on('_sdySave')}">${esc(t('saveBtn'))}</button></div></div></div>`;
}
function _sdyPick(el){const b=el.closest('.sdy-p').querySelector('.sdy-times');b.hidden=el.value!=='yes';}
async function _sdySave(){
  const E=S._sdyE,d=_sdy().d;if(!E||E.busy||!d)return;
  const el=(k,id)=>document.querySelector(`#confirm-modal [data-sdy="${k}"][data-id="${CSS.escape(id)}"]`),val=(k,id)=>{const e=el(k,id);return e?e.value:'';};
  const rows=d.people.map(p=>{const st=val('st',p.id),y=st==='yes';return{id:p.id,st,in:y?val('in',p.id):'',out:y?val('out',p.id):''};}),err=document.getElementById('sdy-err');
  const bad=rows.find(x=>x.in&&x.out&&x.out<x.in&&x.out>='06:00');
  if(bad){if(err)err.textContent=t('sdyBadTime');const e=el('out',bad.id);if(e)e.focus();return;}
  E.busy=true;if(err)err.textContent='';
  let r;try{r=await sb.rpc('staff_sday_save',{p_day:E.day,p_rows:rows});}catch(e){r={error:e};}
  E.busy=false;
  if(_writeErr(r,'sports day attendance'))return;
  S._sdyE=null;closeConfirm();_sdyLoad();
}

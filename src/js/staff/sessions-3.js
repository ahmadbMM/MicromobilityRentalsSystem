function _nsFillText(){
  const l=_nsFillDates(S.newSessDate,S.newSessRepeat,S.newSessDays,S.n6sEvery,S.n6sUntil);
  return l.length>1?_tnk('fillPreview',l.length).replace('{0}',l.length).replace('{1}',shortDate(l[0])).replace('{2}',shortDate(l[l.length-1])):'';
}
function _nsFillSync(){_ssIftar();const el=document.getElementById('ns-fill');if(el)el.textContent=_nsFillText();}
function _nsToggleDay(i){const d=new Set(S.newSessDays||[]);if(d.has(i))d.delete(i);else d.add(i);S.newSessDays=[...d].sort((a,b)=>a-b);renderSessions();}
// A template is the whole form but its date and repeat, saved by name and shared by every
// device (staff_options session_templates). Tapping one fills the form.
const NS_TPL_KEYS=['newSessOne','newSessMore','newSessPlace','newSessEvent','newSessRoute','newSessTitle','newSessTitleAr','newSessSpots','newSessStartTime','newSessEndTime','newSessT1','newSessCollect','newSessWlCollect','newSessMode','newSessTotal','newSessTypeSizes','newSessAssignedIds','newSessAddons','newSessWlMode','newSessWlVal','newSessMapUrl','newSessBfSel','newSessBfName','newSessBfUrl','newSessDays','newSessDesc','newSessPrice','newSessOpenAll','newSessKm','newSessLvl','newSessGender','newSessLockers','newSessTypeCaps','newSessBfMem','newSessBfRate','newSessCiwF','newSessCiwT','newSessFewAt'];
// What a template that predates a key (or never had it) leaves behind: these are cleared, not kept
// from whatever form was open before, so a 50 SAR members-only event does not become free and open,
// and a pool session from an older template is mixed, not men or women only as the last form was (2026-10-27).
const NS_TPL_BLANK={newSessT1:false,newSessTitleAr:'',newSessFewAt:'',newSessCiwF:'',newSessCiwT:'',newSessTypeCaps:{},newSessWlCollect:null,newSessRoute:'',newSessNrt:false,newSessDesc:'',newSessPrice:'',newSessOpenAll:true,newSessKm:{},newSessLvl:{},newSessOne:false,newSessMore:{},newSessPlace:'',newSessGender:''};
const NS_EV_NAME={blood:'evBloodName',jcc:'evJccName',community:'evSatName',petromin:'evPetroName',swim:'evSwimName',workshop:'evWorkshopName',snd96:'evSnd96Name',event:'evEventName',runher:'evRunHerName',vlap:'evVlapName',arena:'evArenaName',defe5k:'evDefeName',rm10k:'evBuName',yoga:'evYogaName',farm:'evFarmName',ktri:'evKtriName',t100r:'evT1Name',paint:'evPaintName',alula:'evAlName',wed:'evWedName',fri:'evFriName',tyouth:'evTyName'};
function _nsTpls(){return _optList('session_templates').filter(x=>x&&x.id&&x.label&&x.form&&typeof x.form==='object');}
async function _nsTplSave(){
  const guess=`${t(NS_EV_NAME[S.newSessEvent||'jcc']||'evJccName')} ${S.newSessStartTime||''}`.trim();
  const label=String(await promptDialog({title:t('tplPrompt'),value:guess})||'').trim().slice(0,40);
  if(!label)return;
  const form={};NS_TPL_KEYS.forEach(k=>{if(S[k]!==undefined)form[k]=JSON.parse(JSON.stringify(S[k]));});
  const before=_nsTpls();
  // the same name replaces the old template and KEEPS its id, so the rides made from it still point
  // at it; twelve at most, newest first
  const prev=before.find(x=>x.label===label),id=prev?prev.id:'tpl'+Date.now().toString(36);
  const next=[{id,label,form},...before.filter(x=>x.label!==label)].slice(0,12);
  if(!await _optWrite('session_templates',next)){S.staffOptions.session_templates=before;renderSessions();return;}
  S._nsTplId=id; // the rides made next carry it
  const msg=_lgw(()=>t('nsTplSaved').replace('{0}',label));
  logAction(msg);toast(`${msg}`);renderSessions();
  // The future rides made from it follow the edit, if the staffer says so.
  const fut=prev?_nsTplFuture(id):[];
  if(fut.length&&await askConfirm({title:t('tplPushAsk').replace('{0}',fut.length).replace('{1}',label),confirmLabel:t('tplPushBtn'),confirmClass:'btn-primary'}))await _nsTplPush({id,label,form},fut);
}
// The rides still to come that were made from a template (sessions.template_id, 2026-09-28).
function _nsTplFuture(id){const today=todayStr();return allSessions().filter(x=>x&&x.template_id===id&&x.status!=='deleted'&&String(x.session_date||x.id).slice(0,10)>=today);}
// A template saved again brings its future rides into line: times, composition, waitlist cap,
// add-ons and seats follow the template; each ride's date, kind, gate, name and status stay its own.
// The form is built from the template's saved values (never from a form open on screen), and one
// Undo puts every row back as it was.
async function _nsTplPush(tp,list){
  const keep={};NS_TPL_KEYS.forEach(k=>{keep[k]=S[k];});
  const had=S.showAddSession;S.showAddSession=false; // the builder must read the template, not the open form
  let patch=null,tplSlots=null;
  try{
    NS_TPL_KEYS.forEach(k=>{if(k in tp.form)S[k]=JSON.parse(JSON.stringify(tp.form[k]));});
    if(!('newSessFewAt' in tp.form))S.newSessFewAt=''; // a template from before the box stamps no number of the open form's on its nights (2026-11-18)
    if(!('newSessCiwF' in tp.form)){S.newSessCiwF='';S.newSessCiwT='';} // nor the open form's self check-in window (2026-12-25)
    S.newSessAssignedIds=_liveFleetIds(Array.isArray(S.newSessAssignedIds)?S.newSessAssignedIds:[],true);
    const host=document.getElementById('tab-sessions');if(host)host.innerHTML='';
    const timeVal=_nsTimeVal(S.newSessStartTime||'09:00',S.newSessEndTime||(tp.form.newSessT1?'':'11:00'));
    const sl=_nsSlots(timeVal,_nsTwoTimes()?'':_nsCollectVal(S.newSessStartTime||'09:00')); // the collection time is a bike ride's, not a gathering one's (2026-10-05: this was the wrong way round, so no pushed ride got it)
    if(sl){tplSlots=sl.slots;patch={capacity:sl.total,addons:(S.newSessAddons||[]).length?JSON.stringify(S.newSessAddons):null,...(_nsSeats()?{spots:sl.total}:{})};}
  }finally{NS_TPL_KEYS.forEach(k=>{S[k]=keep[k];});S.showAddSession=had;}
  if(!patch){renderSessions();return;}
  if(!await _dkYCapOk(list.map(x=>[x,_isApprovalRide(x)?(patch.spots??patch.capacity):patch.capacity]))){renderSessions();return;} // a ride left with fewer places than riders booked: asked first (S02-core2-06)
  const prev=list.map(x=>({id:x.id,back:{capacity:x.capacity,bike_slots:x.bike_slots,addons:x.addons,spots:x.spots}}));
  let n=0;
  // Each night keeps its own invitation (_inv) and ride distance (_km): the template has neither, and a whole
  // bike_slots from the open form wiped or stamped them on every future night (bug hunt 2026-10-28).
  for(const x of list){
    const old=parseSlots(x.bike_slots)||{},slots={...tplSlots};delete slots._inv;delete slots._feat;delete slots._fbk;delete slots._rain;delete slots._bfm;delete slots._few;delete slots._mfh;delete slots._bup;delete slots._host;delete slots._pl;delete slots._pt;delete slots._nrt;if(old._nrt)slots._nrt=old._nrt;if(old._pl)slots._pl=old._pl;if(old._pt)slots._pt=old._pt; // and each night is featured, or not, as it was (2026-11-13), closed as full, or not (_sessFb), and shows its breakfast spot to whom it did (_bfOff)
    if(old._inv)slots._inv=old._inv;if(old._nrt)delete slots._km;if(old._km&&!('_km' in slots))slots._km=old._km;if(old._feat!=null)slots._feat=old._feat;if(old._fbk)slots._fbk=old._fbk;if(old._bfm)slots._bfm=old._bfm;if(old._few)slots._few=old._few;if(old._fewAt&&!('_fewAt' in slots))slots._fewAt=old._fewAt;if(old._ciw&&!slots._ciw&&!(tp.form.newSessCiwF||tp.form.newSessCiwT)&&!_ciwMoved(old._time,slots._time))slots._ciw=old._ciw;if(old._mfh)slots._mfh=old._mfh;if(old._bup)slots._bup=old._bup;if(old._ig)slots._ig=old._ig;if(old._host)slots._host=old._host;if(old._more&&!('newSessMore' in tp.form))slots._more=old._more;if(old._lvl&&!('newSessLvl' in tp.form))slots._lvl=old._lvl;_brKeep(slots,old);if(old._tba)slots._tba=old._tba;if(old._veh)slots._veh=old._veh;if(old._rain)slots._rain=old._rain; // and its own host (2026-12-01), and a KAUST transport date its vehicle and its To be announced mark (the form adds both after _nsSlots)
    if(!await _wr(sb.from('sessions').update({...patch,bike_slots:JSON.stringify(slots)}).eq('id',x.id).neq('status','deleted'),'update rides'))n++;
  }
  await _sessReload(list.map(x=>x.id));renderSessions();
  if(!n)return;
  const msg=_lgw(()=>t('tplPushed').replace('{0}',n));
  toast(msg);
  pushUndo(_lgw(()=>`${_lgwV(msg)} · ${tp.label}`),async()=>{
    let ok=true;for(const p of prev){if(await _wr(sb.from('sessions').update(p.back).eq('id',p.id),'undo'))ok=false;}
    await _sessReload(prev.map(p=>p.id));renderSessions();if(!ok)return false;
  });
}
// S._nsTplId (the template the rides made next carry, sessions.template_id) is set here and by
// _nsTplSave only; every way of opening the form, Cancel and a clone clear it (2026-10-05). It
// outlived them, so a ride made from an unrelated form was stamped with the last template used, and
// that template's next push rewrote the ride.
function _nsTplApply(id){
  const tp=_nsTpls().find(x=>x.id===id);if(!tp)return;
  S._nsTplId=id;
  NS_TPL_KEYS.forEach(k=>{if(k in tp.form)S[k]=JSON.parse(JSON.stringify(tp.form[k]));else if(k in NS_TPL_BLANK)S[k]=JSON.parse(JSON.stringify(NS_TPL_BLANK[k]));});
  // Only bikes the picker can show, as a clone does, and no breakfast spot that has since gone.
  S.newSessAssignedIds=_liveFleetIds(Array.isArray(S.newSessAssignedIds)?S.newSessAssignedIds:[],true);
  if(S.newSessBfSel&&S.newSessBfSel!=='__new'&&!(S.breakfastSpots||[]).some(x=>x.id===S.newSessBfSel))S.newSessBfSel='';
  if(!Array.isArray(S.newSessDays))S.newSessDays=[];
  S.newSessPt=[]; // what is confirmed for a date is never a template's
  renderSessions();
}
async function _nsTplDel(id){
  const before=_nsTpls(),tp=before.find(x=>x.id===id);if(!tp)return;
  if(!await _optWrite('session_templates',before.filter(x=>x.id!==id))){S.staffOptions.session_templates=before;renderSessions();return;}
  renderSessions();
  pushUndo(_lgw(()=>`${t('tplDeleted')}: ${tp.label}`),async()=>{
    const cur=_nsTpls();
    if(!await _optWrite('session_templates',[tp,...cur.filter(x=>x.id!==tp.id)].slice(0,12)))return false;
    renderSessions();
  });
}
function _nsTplHtml(){
  const l=_nsTpls();
  return `<div class="ns-tpl">
    <div class="ns-tpl-head"><span class="ns-tpl-title">${t('nsTplTitle')}</span>
      <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_nsTplSave")}">${t('tplSaveBtn')}</button></div>
    ${l.length?`<div class="ns-tpl-list">${l.map(x=>`<span class="ns-tpl-chip"><button type="button" class="ns-tpl-use" data-on-click="${_on("_nsTplApply",x.id)}">${esc(x.label)}</button><button type="button" class="ns-tpl-del" aria-label="${esc(t('tplRemoveAria').replace('{0}',x.label))}" data-on-click="${_on("_nsTplDel",x.id)}">&times;</button></span>`).join('')}</div>`
      :`<div class="ns-tpl-none">${t('tplNone')}</div>`}
  </div>`;
}
function _nsDaysHtml(){
  const on=new Set(S.newSessDays||[]);
  return `<div class="form-group ns-days ss-mb16">
    <label>${t('tplDays')}</label>
    <div class="ns-days-row">${DAY_NAMES.map((_,i)=>`<button type="button" class="toggle-btn ns-day${on.has(i)?' active':''}" aria-pressed="${on.has(i)}" data-on-click="${_on("_nsToggleDay",i)}">${esc(_dayShort(i))}</button>`).join('')}</div>
    <div id="ns-fill" class="ns-fill">${_nsFillText()}</div>
  </div>`;
}
// ── Men only, women only or mixed on the staff screens (the owner, 2026-10-27) ──
// "Who can book" on the session forms: Mixed, Men only or Women only. The new-session form asks it of the pool
// session (SG_KINDS); the editor asks it of the pool session and of any session that already has one. v is ''
// (mixed), 'male' or 'female'; edit picks the editor's handler.
function _sgPickHtml(v,edit){
  const id=edit?'es-sg-lbl':'ns-sg-lbl';
  return`<div class="form-group ss-mb16 sg-pick">
    <label id="${id}">${t('sgLabel')}</label>
    <div class="toggle-group" role="group" aria-labelledby="${id}">${[['','sgMixed'],['male','sgMale'],['female','sgFemale']].map(([g,k])=>{const on=(v||'')===g;
      return`<button type="button" class="toggle-btn${on?' active':''}" aria-pressed="${on}" data-on-click="${_on(edit?'_esSg':'_nsSg',g)}">${t(k)}</button>`;}).join('')}</div>
    <div class="ss-hint">${t('sgHint')}</div>
  </div>`;
}
function _sgVal(g){return g==='male'||g==='female'?g:'';}
function _nsSg(g){S.newSessGender=_sgVal(g);S.newSessPt=(S.newSessPt||[]).filter(k=>k!=='coach');renderSessions();}
function _esSg(g){S.editSessGender=_sgVal(g);S.editSessPt=(S.editSessPt||[]).filter(k=>k!=='coach');renderSessions();} // a woman coach promised is not a man coach
// What is confirmed for a women's or men's pool date (bike_slots._pt, 2026-12-27). Not carried to a clone or another week.
function _ptField(key,g){
  if(!_sgVal(g))return'';
  const v=S[key]||[];
  return`<div class="form-group ss-mb16 pt-pick"><label id="${key}-lbl">${t('ptFld')}</label>
    <div class="ns-days-row" role="group" aria-labelledby="${key}-lbl">${PT_KEYS.map(k=>`<button type="button" class="toggle-btn${v.includes(k)?' active':''}" aria-pressed="${v.includes(k)}" data-pt="${k}" data-on-click="${_on('_ptSet',key,k,_EL)}">${t(k==='coach'?(g==='female'?'ptWoman':'ptMan'):k==='nophoto'?'ptNoPhoto':'ptClosed')}</button>`).join('')}</div></div>`;
}
function _ptSet(key,k,el){
  const v=S[key]||[],on=!v.includes(k);S[key]=on?[...v,k]:v.filter(x=>x!==k);
  if(el){el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));}
}

// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderTeam_1(event,el){if(event.key==='Enter')_tmAdd()}
function renderTeam(){
  const el=document.getElementById('tab-team');if(!el)return;
  _draftReg('team','team',()=>Object.keys(_tm().edit).length>0||!!(_tmx().prof&&_tmx().prof.dirty),()=>{_tm().edit={};_tmx().prof=null;}); // an account's access changed and not saved (s10, item 40), or the person window's profile
  if(S.view==='staff'&&S.staffTab==='team')_pushNav(); // the address follows the view (/team, /team/part-timers)
  const pv=S.teamView==='parttimers',iv=S.teamView==='idbadges',rv=S.teamView==='rota',dv=S.teamView==='sportsdays'&&_sdySee(); // dv: the Open Sports Days (2026-12-30); iv: the ID badges (2026-12-01); rv: the rota (2026-12-18)
  const pills=_rtaPills(); // Access · Rota · Part-timers · ID badges, each with its count once its data is in (T19)
  const T=_tm(),head=`<h1 class="page-title">${t('tabTeam')}</h1>${pills}`;
  if(rv){el.innerHTML=head+_rtaHtml();return;}
  if(dv){el.innerHTML=head+_sdyHtml();return;}
  if(pv){el.innerHTML=head+_ptHtml();return;}
  if(iv){
    const fi=document.activeElement&&document.activeElement.id==='ibg-q';
    el.innerHTML=head+_ibgHtml();
    if(fi){const i=document.getElementById('ibg-q');if(i){i.focus();const v=i.value;i.value='';i.value=v;}} // a search in use keeps its place
    return;
  }
  if(T.ops===null){if(!T.busy)_tmLoad();el.innerHTML=head+skeletonList();return;}
  const ops=_tmxOpsHtml(); // Operators, each with its account or Invite (Team round A, 2026-12-18)
  const acct=a=>{
    const d=T.edit[a.user_id]||{role:a.role,view:_modIds(a.modules_view),edit:_modIds(a.modules_edit)};
    const secs=_roleTabs(d.role); // Custom bikes has its own chip since 2026-12-13 (it comes on with Sales, and can be switched off)
    const inV=k=>_tmSees(d.view,k,d.role),inE=k=>_tmEdits(d,k);
    const dis=a.is_me?' disabled':'';
    const chip=(kind,k,on)=>`<button type="button" class="toggle-btn tm-chip${on?' active':''}" aria-pressed="${on}" data-sec="${kind}:${k}"${dis||(kind==='edit'&&d.role==='owner'?' disabled':'')} data-on-click="${_on("_tmToggle",a.user_id,kind,k)}">${esc(_sectionName(k))}</button>`;
    const open=_tmx().open===a.user_id||!!T.edit[a.user_id]; // folded to a row (Team round A); a card with unsaved changes stays open
    if(!open)return`<div class="tm-acct" data-acct="${esc(a.user_id)}">${_tmxRowHead(a,false)}</div>`;
    return`<div class="tm-acct is-open" data-acct="${esc(a.user_id)}">${_tmxRowHead(a,true)}<div class="tmx-body" id="tmx-b-${esc(a.user_id)}">
      <div class="tm-row tmx-role-row"><span class="tm-lbl">${t('tmInviteRole')}</span>
        <select class="filter-select tm-role" title="${esc(t('acctSub'))}" aria-label="${esc(t('tmRoleFor').replace('{0}',a.email||a.user_id))}"${dis} data-on-change="${_on("_tmRole",a.user_id,_P("value"))}">${STAFF_ROLES.map(r=>`<option value="${r}"${d.role===r?' selected':''}>${_roleLabel(r,!!(T.pm&&T.pm.has(String(a.user_id))))}</option>`).join('')}</select></div>
      ${_tmMoreHtml(a,d,dis)}
      ${d.role==='door'||d.role==='bikecrew'?`<div class="tm-row tm-door"><span class="tm-lbl">${t('acctView')}</span><span>${esc(t(d.role==='door'?'tmDoorNote':'tmBikeCrewNote'))}</span></div>`:`<div class="tm-row"><span class="tm-lbl">${t('acctView')}</span><div class="tm-chips">${secs.map(k=>chip('view',k,inV(k))).join('')}</div></div>
      <div class="tm-row"><span class="tm-lbl">${t('acctEdit')}</span><div class="tm-chips">${secs.filter(inV).map(k=>chip('edit',k,inE(k))).join('')}</div></div>
      ${_tmCapsHtml(a,d,dis)}
      ${_axhRowHtml(a,d)}
      ${_n6uCanHtml(a,d)}`}
      ${a.is_me?'':`<div class="tm-save">${_tmAcctActs(a)}<button type="button" class="btn-sm btn-green" data-on-click="${_on("_tmSave",a.user_id)}"${T.edit[a.user_id]?'':' disabled'}>${t('saveBtn')}</button></div>`}
    </div></div>`;
  };
  const accts=`<div class="form-section tm-sec"><h2 class="form-title">${t('acctTitle')}</h2>
    ${T.acctMissing?`<div class="tm-note">${t('dbPending')}</div>`:`${T.moreErr||T.acctErr||T.hxErr?`<div class="tm-note" role="alert">${t('errConnection')} <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_tmLoad')}">${t('retryBtn')}</button></div>`:''}${_tmBar()}${(L=>!L.length?_emptyState(t('catNoMatch')):_tmx().grid?_tmxGridHtml(L):`<div class="tmx-list">${L.map(acct).join('')}</div>`)(_tmShown())}`}</div>`;
  const fq=document.activeElement&&document.activeElement.id==='tm-q';
  el.innerHTML=head+ops+_tmInviteHtml()+accts+_tmPwdToolHtml();
  if(fq){const i=document.getElementById('tm-q');if(i){i.focus();const v=i.value;i.value='';i.value=v;}} // a search in use keeps its place
  if(_tmx().win)_tmxPaint(); // the person window follows what changed
}
// Find an account (staff round s10, item 37): a search over the name (staff.display_name, the owner's "name asked once")
// and the email, and Filters by role and by a section the account can open. The card is headed by the name, the email under it.
function _tmName(a){return((_tm().more||{})[a.user_id]||{}).display_name||'';}
function _tmShown(){
  const T=_tm(),P=_sqOf(T.q),q=String(P?P.q:T.q||'').trim().toLowerCase(); // email: and status: (the role) operators (s10b)
  return _tmxSort((T.accts||[]).filter(a=>(!P||P.r({em:[a.email],st:a.role}))&&(!q||_sxHit([_tmName(a),a.email],q))&&(!T.fr||a.role===T.fr)
    &&(!T.fs||(_roleTabs(a.role).includes(T.fs)&&(!Array.isArray(_modIds(a.modules_view))||_modIds(a.modules_view).includes(T.fs))))&&_tmxPass(a)));
}
function _tmF(k,v){_tm()[k]=String(v||'');if(k==='q')_debRender('tm',renderTeam);else renderTeam();}
function _tmBar(){
  const X=_tmx(),xs=(k,lbl,opts)=>_fField(esc(lbl),`<select class="filter-select" data-fx="${k}" aria-label="${esc(lbl)}" data-on-change="${_on('_tmxF',k,_P('value'))}"><option value="">${esc(t('filterAll'))}</option>${opts.map(([v,l])=>`<option value="${v}"${X[k]===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`);
  const T=_tm(),sel=(k,lbl,opts)=>_fField(esc(lbl),`<select class="filter-select" aria-label="${esc(lbl)}" data-on-change="${_on('_tmF',k,_P('value'))}"><option value="">${esc(t('filterAll'))}</option>${opts.map(([v,l])=>`<option value="${esc(v)}"${T[k]===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`);
  return`<div class="filter-bar">${listToolbar({key:'tm',q:{v:T.q,fn:_on('_tmF','q',_P('value')),ph:t('tmFindPh')},
    f:[sel('fr',t('tmInviteRole'),STAFF_ROLES.map(r=>[r,_roleLabel(r)]))+sel('fs',t('acctView'),_staffSections().map(k=>[k,_sectionName(k)]))
      +xs('st',t('tmxStatus'),[['active',t('tmxActive')],['disabled',t('tmDisabled')],['inactive',t('tmxInactive30')],['never',t('tmxNeverIn')]])
      +xs('pt',t('ptTab'),[['pt',t('ptOne')],['vol',t('jvCatVol')],['no',t('tmxNoWork')]])+xs('hx',t('axhRowLbl'),[['own',t('tmxOwnHours')],['none',t('axhAlways')]])
      +xs('cu',t('tmxAccess'),[['custom',t('tmxCustom')],['preset',t('tmxPreset')]]),'',[..._fS(T,'fr fs'),..._fS(_tmx,'st pt hx cu')],renderTeam],
    extra:`<select class="filter-select tmx-sort" aria-label="${esc(t('tmxSort'))}" data-on-change="${_on('_tmxF','sort',_P('value'))}">${[['name','setName'],['last','tmLastSignIn'],['role','tmInviteRole']].map(([v,l])=>`<option value="${v}"${X.sort===v?' selected':''}>${esc(t('tmxSort')+': '+t(l))}</option>`).join('')}</select>
      <button type="button" class="btn-sm ${X.grid?'btn-green':'btn-muted'} tmx-grid-btn" aria-pressed="${X.grid}" data-on-click="${_on('_tmxGrid')}">${_artIcon('grid',13)} ${t('tmxGrid')}</button>`})}</div>`;
}
// ── Team round A (2026-12-18): the Access list folded to rows, a person window, leave the team ──
// S._tmx: the new filters (st status, pt part-timer, hx own hours, cu custom access), the sort, the one open row, the Grid
// view, the Operators fold, the person window (win: a user id) with its profile draft and activity pages, Leave's ticks.
function _tmx(){return S._tmx||(S._tmx={st:'',pt:'',hx:'',cu:'',sort:'name',open:null,grid:false,ops:null,win:null,prof:null,act:null,leave:null});}
// Name first: the account's name, else the first part of its email.
function _tmxWho(a){return _tmName(a)||String((a&&a.email)||'').split('@')[0]||String((a&&a.user_id)||'');}
function _tmxAcct(uid){return(_tm().accts||[]).find(x=>x.user_id===uid)||null;}
function _tmxPt(uid){return(S._pt&&S._pt.people&&S._pt.people.find(x=>x.user_id===uid))||null;}
// 'never' (no sign-in yet), 'old' (none for 30 days or more), '' (in use, disabled, or nothing read)
function _tmxIdle(a){
  if(_tmMoreOff())return'';const m=_tmMore(a.user_id);if(m.disabled_at)return'';
  if(!m.last_sign_in_at)return'never';const ms=Date.parse(m.last_sign_in_at);return ms&&Date.now()-ms>=30*864e5?'old':'';
}
function _tmxOwnHours(a){const T=_tm();if(!T.hours||a.role==='admin')return false;const h=T.hours[a.user_id];return!!h&&typeof h==='object'&&Object.keys(h).length>0;}
// How an account differs from its role's preset: sections opened or not, changed or open only, and the caps it was given
// (only caps a Save wrote: an account never given any keeps the defaults). [] = as the preset.
function _tmxDiff(a){
  const r=a.role;if(r==='admin'||r==='volunteer'||r==='door'||r==='bikecrew')return[];
  const view=_modIds(a.modules_view),edit=_modIds(a.modules_edit),own=r==='owner',out=[];
  const sees=k=>_tmSees(view,k,r),dSees=k=>_tmSees(null,k,r),chg=k=>Array.isArray(edit)?edit.includes(k):!own;
  _roleTabs(r).forEach(k=>{const n=_sectionName(k);
    if(sees(k)!==dSees(k))out.push((sees(k)?'+':'−')+n);
    else if(sees(k)&&chg(k)!==!own)out.push(t(chg(k)?'tmxDiffChg':'tmxDiffOpen').replace('{0}',n));});
  const raw=_tmMoreOff()?null:_tmMore(a.user_id).caps,p=Object.values(TM_PRESETS).find(x=>x.role===r);
  if(raw&&typeof raw==='object')TM_CAPS.forEach(([k,l])=>{const ck=_tmCapKey(k),v=raw[ck];if(typeof v!=='boolean')return;
    const want=p&&typeof p.caps[ck]==='boolean'?p.caps[ck]:!!CAP_DEF[k];if(v!==want)out.push((v?'+':'−')+t(l));});
  return out;
}
function _tmxFlags(a){
  const m=_tmMoreOff()?{}:_tmMore(a.user_id),idle=_tmxIdle(a),df=_tmxDiff(a),f=[];
  if(a.is_me)f.push(`<span class="tm-me">${t('acctYou')}</span>`);
  if(m.disabled_at)f.push(`<span class="tm-pin tm-off tmx-f-off">${t((_acsOf(a.user_id)||{}).why==='idle'?'tmIdleOff':'tmDisabled')}</span>`);
  if(idle)f.push(`<span class="tm-pin tmx-f-idle" title="${esc(t(idle==='never'?'tmxNeverIn':'tmxInactive30'))}">${t('tmxInactive')}</span>`);
  f.push(_ptTag(a.user_id));
  if(_tmxOwnHours(a))f.push(`<span class="tm-pin tmx-f-hrs">${t('tmxOwnHours')}</span>`);
  if(df.length){const d=df.join(', ');f.push(`<span class="tm-pin tmx-f-cu" title="${esc(d)}">${t('tmxCustom')}<span class="sr-only">: ${esc(d)}</span></span>`);}
  return f.join('');
}
// The folded row: name, email under it, role, last sign-in, flags; tapping it unfolds the card, Open the person window.
function _tmxRowHead(a,open){
  const T=_tm(),m=_tmMoreOff()?null:_tmMore(a.user_id),who=_tmxWho(a),id='tmx-b-'+a.user_id;
  return`<div class="tm-acct-head tmx-head">
    <button type="button" class="tmx-fold" aria-expanded="${open}"${open?` aria-controls="${esc(id)}"`:''} data-on-click="${_on('_tmxFold',a.user_id)}">
      <span class="tmx-who"><strong>${esc(who)}</strong>${a.email?`<span class="tm-mail"><bdi dir="ltr">${esc(a.email)}</bdi></span>`:''}</span>
      <span class="tmx-role">${esc(_roleLabel(a.role,!!(T.pm&&T.pm.has(String(a.user_id)))))}</span>
      ${m?`<span class="tmx-last"><span class="tmx-k">${t('tmLastSignIn')}</span> ${esc(m.last_sign_in_at?fmtStamp(m.last_sign_in_at):t('tmNever'))}</span>`:''}
      ${_artIcon('chev',14)}</button>
    <span class="tmx-flags">${_tmxFlags(a)}</span>
    <button type="button" class="btn-sm btn-secondary tmx-open" aria-label="${esc(t('tmxOpenFor').replace('{0}',who))}" data-on-click="${_on('_tmxWin',a.user_id)}">${t('tmxOpen')}</button>
  </div>`;
}
// One card open at a time; a card with unsaved changes stays open (renderTeam opens every card holding a draft).
function _tmxFold(uid){
  const X=_tmx();X.open=X.open===uid?null:uid;renderTeam();
  const b=document.querySelector(`#tab-team .tm-acct[data-acct="${CSS.escape(uid)}"] .tmx-fold`);if(b)b.focus();
}
function _tmxPass(a){
  const X=_tmx(),off=_tmMoreOff(),m=off?{}:_tmMore(a.user_id),idle=_tmxIdle(a),p=_tmxPt(a.user_id);
  if(X.st&&!off&&!(X.st==='disabled'?!!m.disabled_at:X.st==='active'?!m.disabled_at&&!idle:X.st==='never'?idle==='never':!!idle))return false;
  if(X.pt&&!(X.pt==='no'?!p:!!p&&(X.pt==='vol')===_jvVol(p)))return false;
  if(X.hx&&(X.hx==='own')!==_tmxOwnHours(a))return false;
  if(X.cu&&(X.cu==='custom')!==(_tmxDiff(a).length>0))return false;
  return true;
}
function _tmxSort(l){
  const s=_tmx().sort,nm=(a,b)=>_tmxWho(a).localeCompare(_tmxWho(b),undefined,{sensitivity:'base'});
  if(s==='last'){const at=a=>Date.parse(_tmMore(a.user_id).last_sign_in_at||'')||0;return l.sort((a,b)=>at(b)-at(a)||nm(a,b));}
  if(s==='role'){const ri=a=>{const i=STAFF_ROLES.indexOf(a.role);return i<0?99:i;};return l.sort((a,b)=>ri(a)-ri(b)||nm(a,b));}
  return l.sort(nm);
}
function _tmxF(k,v){_tmx()[k]=String(v||'');renderTeam();}
function _tmxGrid(){const X=_tmx();X.grid=!X.grid;renderTeam();const b=document.querySelector('#tab-team .tmx-grid-btn');if(b)b.focus();}
// Whether a role and its change list change a section: the Owner role never does, ticked or not (the database's _staff_mod
// refuses it), and an invited Owner has no list at all (full review 2026-12-22, app49-1).
function _tmEdits(d,k){return d.role!=='owner'&&(!Array.isArray(d.edit)||d.edit.includes(k));}
// What an account does with a section: 'c' change, 'o' open only, 'n' none (the Owner role only looks).
function _tmxCan(a,k){
  const r=a.role;if(r==='admin')return'c';if(!_roleTabs(r).includes(k))return'n';
  const view=_modIds(a.modules_view),edit=_modIds(a.modules_edit);if(!_tmSees(view,k,r))return'n';
  return _tmEdits({role:r,edit},k)?'c':'o';
}
// People x sections, read only; the name column stays put while a phone scrolls the sections.
function _tmxGridHtml(list){
  const secs=_staffSections(),ic={c:_artIcon('pencil',13),o:_cuIc('eye',13),n:'<span class="tmx-none" aria-hidden="true">–</span>'},lb={c:t('tmxCanChange'),o:t('tmxCanOpen'),n:t('tmxCanNone')};
  const cell=(a,k)=>{const v=_tmxCan(a,k);return`<td class="tmx-c tmx-c-${v}" title="${esc(_sectionName(k)+': '+lb[v])}" data-on-click="${_on('_tmxWin',a.user_id)}">${ic[v]}<span class="sr-only">${esc(lb[v])}</span></td>`;};
  return`<div class="tmx-legend" aria-hidden="true"><span>${ic.c} ${esc(lb.c)}</span><span>${ic.o} ${esc(lb.o)}</span></div>
    <div class="tmx-gwrap" role="region" aria-label="${esc(t('tmxGrid'))}" tabindex="0"><table class="tmx-grid"><thead><tr><th scope="col" class="tmx-gn">${t('setName')}</th>${secs.map(k=>`<th scope="col"><span>${esc(_sectionName(k))}</span></th>`).join('')}</tr></thead>
    <tbody>${list.map(a=>`<tr data-grid="${esc(a.user_id)}"><th scope="row" class="tmx-gn"><button type="button" class="tmx-gp" data-on-click="${_on('_tmxWin',a.user_id)}">${esc(_tmxWho(a))}</button><span class="tmx-gr">${esc(_roleLabel(a.role))}</span></th>${secs.map(k=>cell(a,k)).join('')}</tr>`).join('')}</tbody></table></div>`;
}
// ── Operators: whether each name has a sign-in account (by its name), Invite for one that has none ──
function _tmxOpsHtml(){
  const T=_tm(),X=_tmx(),ops=T.ops||[],off=_tmMoreOff(),inv=!T.acctMissing&&!T.moreMissing&&isAdmin();
  const by=new Map((T.accts||[]).map(a=>[_tmName(a).trim().toLowerCase(),a]).filter(([k])=>k));
  const mt=o=>by.get(String(o.name||'').trim().toLowerCase())||null;
  const open=X.ops==null?!(ops.length&&!off&&ops.every(mt)):X.ops;
  const row=o=>{const a=off?null:mt(o);
    return`<div class="tm-op" data-op="${esc(o.name)}">
        <strong>${esc(o.name)}</strong>
        ${o.has_pin==null?'':`<span class="tm-pin${o.has_pin?' on':''}">${o.has_pin?t('opsPinSet'):t('opsPinNone')}</span>`}
        ${off?'':a?`<span class="tmx-opacct">${esc(t('tmxAcctIs').replace('{0}',_tmxWho(a)))}</span>`:`<span class="tm-pin tmx-noacct">${t('tmxNoAcct')}</span>${inv?`<button type="button" class="btn-sm btn-secondary tmx-opinv" data-on-click="${_on('_tmxInviteOp',o.name)}">${t('tmInviteBtn')}</button>`:''}`}
        <span class="tm-op-acts">
          ${T.opsMissing?'':`<button type="button" class="btn-sm btn-green" title="${esc(t('opsSub'))}" data-on-click="${_on("_tmSetPin",o.name)}">${t('opsSetPin')}</button>${o.has_pin?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on("_tmClearPin",o.name)}">${t('opsClearPin')}</button>`:''}`}
          <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_tmRemove",o.name)}" aria-label="${esc(t('removeRiderAria').replace('{0}',o.name||''))}">${t('removeBtn')}</button>
        </span></div>`;};
  return`<div class="form-section tm-sec tm-mt0 tmx-ops${open?'':' is-folded'}">
    <h2 class="form-title"><button type="button" class="tmx-ops-fold" aria-expanded="${open}" aria-controls="tmx-ops-b" data-on-click="${_on('_tmxOps',!open)}">${t('opsTitle')}${_artIcon('chev',14)}</button></h2>
    <div id="tmx-ops-b"${open?'':' hidden'}>
    ${T.opsMissing?`<div class="tm-note">${t('dbPending')}</div>`:''}
    <div class="tm-ops">${ops.map(row).join('')||_emptyState(t('teamEmpty'))}</div>
    <div class="tm-add"><input id="tm-add-name" type="text" maxlength="40" placeholder="${esc(t('opsAddPh'))}" aria-label="${esc(t('opsAdd'))}" data-on-keydown="${_on("_on_renderTeam_1",_EV,_EL)}"><button type="button" class="btn-sm btn-green" data-on-click="${_on("_tmAdd")}">${t('opsAdd')}</button></div>
  </div></div>`;
}
function _tmxOps(v){_tmx().ops=v===true||v==='true';renderTeam();const b=document.querySelector('#tab-team .tmx-ops-fold');if(b)b.focus();}
function _tmxInviteOp(name){
  const T=_tm();T.inv={email:'',role:'frontdesk',...(T.inv||{}),name:String(name||'').slice(0,40)};renderTeam();
  const e=document.getElementById('tm-inv-email');if(e){try{e.scrollIntoView({block:'center'});}catch(_){}e.focus();}
}
// ── The person window: one place for an account (profile, access, work, badge, activity, actions) ──
function _tmxWin(uid){
  const a=_tmxAcct(uid);if(!a)return;const X=_tmx();
  X.win=uid;X.prof=null;X.act={uid,rows:null,end:false,busy:false,err:false};
  if(!S._tmxEscOn){S._tmxEscOn=true;document.addEventListener('keydown',e=>{if(_tmx().win)_tmxEsc(e);});}
  _tmxPaint();_tmxActLoad();
  if(_ibg().rows===null)_ibgLoad().then(_tmxPaint,()=>{});
  if(!S._pt||S._pt.people===null)_ptLoad();
  setTimeout(()=>{const b=document.getElementById('tmx-x');if(b)b.focus();},30);
}
// A profile changed and not saved is asked about first (full review 2026-12-22, app49-10): Escape, a tap outside and the X
// dropped it without a word. force (true): the question was answered, or the account is gone. then: what follows once it is left.
function _tmxClose(force,then){const X=_tmx(),uid=X.win;
  if(force!==true&&X.win&&X.prof&&X.prof.dirty){confirmDialog({title:t('lvTitle'),body:esc(t('lvBody')),confirmLabel:t('leaveNoSaveBtn'),confirmClass:'btn-red',cancelLabel:t('accKeepEditing'),onConfirm:()=>{_tmxClose(true);if(typeof then==='function')then();}});return;}
  X.win=null;X.prof=null;X.act=null;const m=document.getElementById('tmx-modal');if(m){m.style.display='none';m.innerHTML='';}
  const b=uid&&document.querySelector(`#tab-team .tm-acct[data-acct="${CSS.escape(uid)}"] .tmx-open`);if(b)b.focus();}
function _tmxBg(event,el){if(event.target===el)_tmxClose();}
function _tmxEsc(event){if(event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('#confirm-modal .modal-backdrop')){event.preventDefault();_tmxClose();}}
function _tmxToPt(){const go=()=>setTeamView('parttimers');_tmxClose(false,go);if(!_tmx().win)go();}
function _tmxBadge(uid){return(_ibg().rows||[]).find(r=>r.kind==='staff'&&r.holder===uid)||null;}
const TMX_LANGS=['ar','en','ur','hi','bn','tl','ne','ms','fr','es','pt','id','tr','other'];
const TMX_SHIRTS=['XS','S','M','L','XL','XXL','XXXL'];
function _tmxLangName(c){if(c==='other')return t('tmxLangOther');try{return new Intl.DisplayNames([_locale()],{type:'language'}).of(c)||c;}catch(_){return c;}}
function _tmxP(uid){
  const X=_tmx();
  if(!X.prof||X.prof.uid!==uid){const p=((_tm().prof||{})[uid])||{};X.prof={uid,langs:Array.isArray(p.languages)?[...p.languages]:[],skills:String(p.skills||''),shirt:String(p.shirt||''),phone:p.phone?'+'+p.phone:'',dirty:false};}
  return X.prof;
}
function _tmxLang(c){const P=_tmx().prof;if(!P)return;const i=P.langs.indexOf(c);if(i>=0)P.langs.splice(i,1);else if(P.langs.length<12)P.langs.push(c);P.dirty=true;_tmxPaint();}
function _tmxPSet(k,v){const P=_tmx().prof;if(!P)return;P[k]=String(v==null?'':v);P.dirty=true;const b=document.getElementById('tmx-p-save');if(b)b.disabled=false;}
async function _tmxPSave(){
  const X=_tmx(),P=X.prof,a=P&&_tmxAcct(P.uid);if(!a||!isAdmin()||X.pBusy)return;
  const out={},sk=P.skills.replace(/\s+/g,' ').trim().slice(0,300);
  if(P.langs.length)out.languages=P.langs.slice(0,12);if(sk)out.skills=sk;if(TMX_SHIRTS.includes(P.shirt))out.shirt=P.shirt;
  if(P.phone.trim()){const d=_waDigits(_asciiDigits(P.phone));if(!/^\d{8,15}$/.test(d)){const f=document.getElementById('tmx-phone');if(f){_fieldErr(f,t('kioskPhoneErr'));f.focus();}return;}out.phone=d;}
  X.pBusy=true;let r;
  try{
    if(!await _pinApprove(t('tmxProfSave')))return;
    try{r=await sb.rpc('staff_team_set_profile',{p_user:a.user_id,p_profile:Object.keys(out).length?out:null});}catch(e){r={error:e};}
  }finally{X.pBusy=false;}
  if(r&&r.error){toast(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error),'error');return;}
  const T=_tm();T.prof=T.prof||{};if(Object.keys(out).length)T.prof[a.user_id]=out;else delete T.prof[a.user_id];
  P.dirty=false;logAction(_lgw(()=>t('tmxProfLog').replace('{0}',_tmxWho(a))));toast(t('setSaved'),'success');_tmxPaint();
}
function _tmxDl(k,v,ltr){return`<div><dt>${esc(k)}</dt><dd${ltr?' dir="ltr"':''}>${esc(v)}</dd></div>`;}
function _tmxProfHtml(a){
  const T=_tm();if(T.profMissing)return'';
  const P=_tmxP(a.user_id);
  if(!isAdmin()){
    const l=[P.langs.length?_tmxDl(t('tmxLangs'),P.langs.map(_tmxLangName).join(', ')):'',P.skills?_tmxDl(t('tmxSkills'),P.skills):'',P.shirt?_tmxDl(t('tmxShirt'),P.shirt):'',P.phone?_tmxDl(t('vlShPhone'),fmtPhone(P.phone),true):''].join('');
    return l?`<dl class="tmx-dl">${l}</dl>`:'';
  }
  return`<div class="tmx-f"><span class="tm-lbl" id="tmx-l-lang">${t('tmxLangs')}</span><div class="tm-chips" role="group" aria-labelledby="tmx-l-lang">${TMX_LANGS.map(c=>{const on=P.langs.includes(c);return`<button type="button" class="toggle-btn tm-chip${on?' active':''}" aria-pressed="${on}" id="tmx-lg-${c}" data-on-click="${_on('_tmxLang',c)}">${esc(_tmxLangName(c))}</button>`;}).join('')}</div></div>
    <div class="tmx-f2"><label class="tmx-f"><span class="tm-lbl">${t('tmxSkills')}</span><textarea id="tmx-skills" rows="2" maxlength="300" data-on-input="${_on('_tmxPSet','skills',_P('value'))}">${esc(P.skills)}</textarea></label>
    <label class="tmx-f tmx-f-shirt"><span class="tm-lbl">${t('tmxShirt')}</span><select id="tmx-shirt" class="filter-select" data-on-change="${_on('_tmxPSet','shirt',_P('value'))}"><option value="">-</option>${TMX_SHIRTS.map(s=>`<option value="${s}"${P.shirt===s?' selected':''}>${s}</option>`).join('')}</select></label></div>
    <label class="tmx-f"><span class="tm-lbl">${t('vlShPhone')}</span><input id="tmx-phone" type="tel" inputmode="tel" autocomplete="off" dir="ltr" maxlength="24" value="${esc(P.phone)}" data-on-input="${_on('_tmxPSet','phone',_P('value'))}"></label>
    <div class="tm-save"><button type="button" class="btn-sm btn-green" id="tmx-p-save" data-on-click="${_on('_tmxPSave')}"${P.dirty?'':' disabled'}>${t('saveBtn')}</button></div>`;
}
async function _tmxActLoad(more){
  const X=_tmx(),A=X.act;if(!A||A.busy||!sb)return;A.busy=true;
  // More goes on from the last row shown (its time, then its id), as the Log's pages do: counted from the top, every line
  // the person logged since the first page pushed rows already on screen into the next one (full review 2026-12-22, app49-8)
  const last=more&&A.rows&&A.rows.length?A.rows[A.rows.length-1]:null;
  let r;try{let q=sb.from('staff_actions').select('id,at,action,view').eq('user_id',A.uid);if(last)q=q.or(`at.lt."${last.at}",and(at.eq."${last.at}",id.lt.${Number(last.id)})`);r=await q.order('at',{ascending:false}).order('id',{ascending:false}).limit(50);}catch(e){r={error:e};}
  A.busy=false;if(X.act!==A)return;
  if(!r||r.error){A.err=true;A.rows=A.rows||[];}
  else{const got=Array.isArray(r.data)?r.data:[],had=new Set(more?(A.rows||[]).map(x=>x.id):[]);A.err=false;A.rows=(more?A.rows||[]:[]).concat(got.filter(x=>!had.has(x.id)));A.end=got.length<50;}
  _tmxPaint();
}
function _tmxActHtml(){
  const A=_tmx().act;if(!A)return'';
  if(A.rows===null)return`<div class="tmx-muted">${t('loadingLabel')}</div>`;
  const err=A.err?`<div class="tm-note" role="alert">${t('errConnection')} <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_tmxActLoad',false)}">${t('retryBtn')}</button></div>`:'';
  if(!A.rows.length)return err||_emptyState(t('tmxNoActivity'),{icon:'clock'});
  return`<ol class="tmx-act">${A.rows.map(r=>`<li><time datetime="${esc(r.at||'')}">${esc(fmtStamp(r.at))}</time><span>${esc(_lgwSay(_lgwRead(r.view),r.action||''))}</span></li>`).join('')}</ol>${err}
    ${A.end?'':`<button type="button" class="btn-sm btn-secondary tmx-more" data-on-click="${_on('_tmxActLoad',true)}">${t('tmxMore')}</button>`}`;
}
function _tmxSecHtml(id,title,body){return`<section class="tmx-sec" aria-labelledby="tmx-h-${id}"><h3 id="tmx-h-${id}">${esc(title)}</h3>${body}</section>`;}
function _tmxPaint(){
  const X=_tmx(),uid=X.win;if(!uid)return;const a=_tmxAcct(uid);if(!a){_tmxClose(true);return;}
  let m=document.getElementById('tmx-modal');if(!m){m=document.createElement('div');m.id='tmx-modal';document.body.appendChild(m);}
  const ob=m.querySelector('.tmx-win'),top=ob?ob.scrollTop:0,ae=document.activeElement,fid=ae&&m.contains(ae)?ae.id:'';
  const T=_tm(),adm=isAdmin(),off=_tmMoreOff(),mo=off?{}:_tmMore(uid),who=_tmxWho(a),b=_tmxBadge(uid),B=_ibg(),p=_tmxPt(uid),df=_tmxDiff(a),ac=_acsOf(uid);
  const btn=(h,l,c,id)=>`<button type="button" class="btn-sm ${c||'btn-secondary'}"${id?` id="${id}"`:''} data-on-click="${h}">${l}</button>`;
  const d={role:a.role,view:_modIds(a.modules_view),edit:a.role==='owner'&&!Array.isArray(_modIds(a.modules_edit))?[]:_modIds(a.modules_edit)};
  const prof=`<dl class="tmx-dl">${_tmxDl(t('setName'),who)}${_tmxDl(t('setEmailLbl'),a.email||'',true)}${b&&b.name_ar?_tmxDl(t('tmxNameAr'),b.name_ar):''}</dl>
    ${adm&&!a.is_me&&!off?`<div class="tmx-acts">${btn(_on('_tmInfoOpen',uid),t('tmInfoEdit'),'btn-muted')}</div>`:''}${_tmxProfHtml(a)}`;
  const hrs=T.hours&&a.role!=='admin'?_axhCall('Summary',T.hours[uid]||null):null;
  // First names only (2026-12-31, staff_set_pii_min): admins turn it on or off here; an admin and the Owner see everything and
  // a Bike crew account always sees first names, so theirs has no switch.
  const pmOn=!!(T.pm&&T.pm.has(String(uid))),pmSw=adm&&!a.is_me&&!S._dvGone&&!['admin','owner','bikecrew','volunteer'].includes(a.role)
    ?`<label class="set-tog tmx-pm"><input type="checkbox" id="tmx-pm"${pmOn?' checked':''} data-on-change="${_on('_tmxPm',uid,_P('checked'))}"><span>${t('pmSw')}</span></label>`:'';
  const acc=`<dl class="tmx-dl">${_tmxDl(t('tmInviteRole'),_roleLabel(a.role,!!(T.pm&&T.pm.has(String(uid)))))}${off?'':_tmxDl(t('tmLastSignIn'),mo.last_sign_in_at?fmtStamp(mo.last_sign_in_at):t('tmNever'))}${ac?_tmxDl(t('acsTitle'),t(ac.mfa?'acsOn':'acsOff')):''}${hrs!=null?_tmxDl(t('axhRowLbl'),hrs,true):''}${df.length?_tmxDl(t('tmxCustom'),df.join(', ')):''}</dl>
    ${a.role==='door'||a.role==='bikecrew'?`<p class="tmx-muted">${esc(t(a.role==='door'?'tmDoorNote':'tmBikeCrewNote'))}</p>`:_n6uCanHtml(a,d)}${pmSw}`;
  const ln=p?_jvLink(uid):null;
  const work=`<dl class="tmx-dl">${_tmxDl(t('tmxStatus'),p?_jvLabel(p)+(p.active===false?' · '+t('tmxEnded'):''):t('tmxNoWork'))}${p?_tmxDl(t('tmxRider'),ln?(ln.rider_name||t('jvLinked')):t('jvNoRider')):''}</dl>
    <div class="tmx-acts">${btn(_on('_tmxToPt'),esc(t('ptTab')),'btn-muted','tmx-to-pt')}</div>`;
  const badge=B.missing?'':B.rows===null?`<div class="tmx-muted">${t('loadingLabel')}</div>`:!b?`<p class="tmx-muted">${t('tmxNoBadge')}</p>`
    :`<dl class="tmx-dl">${_tmxDl(t('ibgCard'),t(b.revoked_at?'ibgOff':b.reprint_at?'ibgReprint':'ibgOn'))}${_tmxDl(t('tmxScans'),String(b.scans||0))}${b.last_scan_at?_tmxDl(t('tmxLastScan'),_ibgDay(b.last_scan_at)):''}</dl>
      ${adm?`<div class="tmx-acts">${btn(_on('_ibgReplace',b.code),esc(t('ibgReplace')),'btn-muted')}${btn(_on('_ibgRevoke',b.code,!b.revoked_at),esc(t(b.revoked_at?'ibgRestore':'ibgCancel')),b.revoked_at?'btn-green':'btn-muted')}</div>`:''}`;
  const acts=adm&&!a.is_me&&!off?`<div class="tmx-acts tmx-end">${btn(_on('_tmResetPwd',uid),t('tmResetPwd'),'btn-muted')}${ac&&ac.mfa?btn(_on('_acsReset',uid),t('acsReset'),'btn-muted','tmx-mfa'):''}${btn(_on('_tmSetDisabled',uid,!mo.disabled_at),t(mo.disabled_at?'tmEnable':'tmDisable'),mo.disabled_at?'btn-green':'btn-muted','tmx-dis')}${btn(_on('_tmxLeave',uid),t('tmxLeave'),'btn-red','tmx-leave')}</div>`:'';
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_tmxBg',_EV,_EL)}"><div class="modal-box tmx-win" role="dialog" aria-modal="true" aria-labelledby="tmx-h" data-win="${esc(uid)}">
    <div class="tmx-wh"><div class="tmx-wt"><div class="modal-title" id="tmx-h">${esc(who)}</div><div class="tmx-flags">${_tmxFlags(a)}</div></div>
      <button type="button" id="tmx-x" class="chrome-xt x-close" aria-label="${esc(t('closeBtn'))}" data-on-click="${_on('_tmxClose')}">&times;</button></div>
    ${_tmxSecHtml('p',t('setProfile'),prof)}${_tmxSecHtml('a',t('tmxAccess'),acc)}${adm&&!S._dvGone?_tmxSecHtml('d',t('dvDevs'),'<div id="tmx-dv" class="dv-box"></div>'):''}${_tmxSecHtml('w',t('tmxWork'),work)}${B.missing?'':_tmxSecHtml('b',t('ibgCard'),badge)}${_tmxSecHtml('l',t('tmxActivity'),_tmxActHtml())}${acts}
  </div></div>`;
  const nb=m.querySelector('.tmx-win');if(nb)nb.scrollTop=top;if(fid){const f=document.getElementById(fid);if(f)f.focus();}
  if(adm&&!S._dvGone)_dvPerson(uid);
}
async function _tmxPm(uid,on){
  on=on===true||on==='true';const a=_tmxAcct(uid),T=_tm();if(!a||!isAdmin())return;
  if(!await askConfirm({title:t('pmSw'),body:esc(t(on?'pmOnQ':'pmOffQ').replace('{0}',_tmxWho(a))),confirmLabel:t('saveBtn'),confirmClass:'btn-primary'})||!await _pinApprove(t('pmSw'))){_tmxPaint();return;}
  let r;try{r=await sb.rpc('staff_set_pii_min',{p_user:uid,p_on:on});}catch(e){r={error:e};}
  if(r&&r.error)toast(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error),'error');
  else{(T.pm=T.pm||new Set())[on?'add':'delete'](String(uid));logAction(_lgw(()=>t('pmSw')+': '+_tmxWho(a)+' · '+t(on?'acsOn':'acsOff')));if(S._dvL)delete S._dvL[uid];}
  _tmxPaint();
}
// ── Leave the team: one confirmed run of the steps that apply; never deletes the account ──
function _tmxFuture(){const d=todayStr();return allSessions().filter(s=>s&&s.status!=='deleted'&&String(s.session_date||'').slice(0,10)>=d).map(s=>s.id);}
// The person's operator entry, by the account's name (as the Operators list pairs them): its PIN is what approves at the
// desk, on any signed-in device, so it goes with the person (full review 2026-12-22, app49-2).
function _tmxOp(uid){const a=_tmxAcct(uid),n=a&&!_tmMoreOff()?_tmName(a).trim().toLowerCase():'';return n?(_tm().ops||[]).find(o=>String(o.name||'').trim().toLowerCase()===n)||null:null;}
function _tmxSteps(uid){
  const T=_tm(),m=_tmMoreOff()?null:_tmMore(uid),p=_tmxPt(uid),b=_tmxBadge(uid),h=T.hours&&T.hours[uid];
  return[['off','tmxStepOff',!!m&&!m.disabled_at],['op','tmxStepOp',!!_tmxOp(uid)],['hours','tmxStepHours',!!h&&typeof h==='object'&&Object.keys(h).length>0],
    ['pt','tmxStepPt',!!p&&p.active!==false],['badge','tmxStepBadge',!!b&&!b.revoked_at],['crew','tmxStepCrew',_tmxFuture().length>0]];
}
function _tmxLeaveTick(k,v){const X=_tmx();if(X.leave)X.leave[k]=v===true||v==='true';}
async function _tmxLeave(uid){
  const a=_tmxAcct(uid);if(!a||a.is_me||!isAdmin())return;
  if(_ibg().rows===null)await _ibgLoad();
  const st=_tmxSteps(uid),X=_tmx(),who=_tmxWho(a);
  if(!st.some(s=>s[2])){toast(t('tmxLeaveNone'),'info');return;}
  X.leave=Object.fromEntries(st.map(([k,,on])=>[k,on]));
  const body=`<p>${esc(t('tmxLeaveBody').replace('{0}',who))}</p><div class="tmx-steps">${st.map(([k,l,on])=>`<label class="tmx-step${on?'':' is-na'}"><input type="checkbox" data-step="${k}"${on?' checked':' disabled'} data-on-change="${_on('_tmxLeaveTick',k,_P('checked'))}"><span>${esc(t(l))}${on?'':` <small>${esc(t('tmxNothing'))}</small>`}</span></label>`).join('')}</div>`;
  if(!await askConfirm({title:t('tmxLeaveTitle').replace('{0}',who),body,confirmLabel:t('tmxLeave'),confirmClass:'btn-red'}))return;
  const pick=st.filter(([k,,on])=>on&&X.leave&&X.leave[k]);X.leave=null;if(!pick.length)return;
  if(!await _pinApprove(t('tmxLeave')))return;
  const res=[];
  for(const[k,l]of pick){
    let ok=false,note='';
    try{const r=await _tmxStep(k,uid);ok=!(r&&r.error);if(r&&r.error)note=_rpcAbsent(r.error)?t('dbPending'):String(r.error.message||'');
      else if(k==='pt'){const p=_tmxPt(uid);if(p)Object.assign(p,(r&&r.data)||{active:false});}
      else if(k==='crew')note=t('tmxCrewN').replace('{0}',String(((r&&r.data)||[]).length));}catch(e){note=String((e&&e.message)||e);}
    res.push({l,ok,note});
  }
  logAction(_lgw(()=>t('tmxLeaveLog').replace('{0}',who).replace('{1}',res.map(x=>`${t(x.l)}: ${t(x.ok?'tmxOk':'tmxFailed')}`).join(', '))));
  confirmDialog({title:t('tmxLeaveDone').replace('{0}',who),body:`<ul class="tmx-res">${res.map(x=>`<li class="${x.ok?'is-ok':'is-bad'}">${_artIcon(x.ok?'check':'warn',14)}<span>${esc(t(x.l))}: ${esc(t(x.ok?'tmxOk':'tmxFailed'))}${x.note?` <small>${esc(x.note)}</small>`:''}</span></li>`).join('')}</ul>`,confirmLabel:t('closeBtn'),confirmClass:'btn-primary',onConfirm:()=>{}});
  _tmLoad();_tmxPaint();
}
function _tmxOpDel(name){return sb.from('team_members').delete().eq('name',name).select('name');}
async function _tmxStep(k,uid){
  if(k==='off')return sb.rpc('staff_set_disabled',{p_user:uid,p_disabled:true});
  if(k==='op'){
    const o=_tmxOp(uid);if(!o)return null;
    // the PIN first (an entry the delete leaves behind then approves nothing), the entry, then the approvers list
    if(o.has_pin!==false){const r=await sb.rpc('staff_set_operator_pin',{p_name:o.name,p_pin:null});if(r&&r.error&&!_rpcAbsent(r.error))return r;}
    const d=await _tmxOpDel(o.name);if(d&&d.error)return d; // said in the run's own list of steps, as every step's refusal
    S.teamMembers=(S.teamMembers||[]).filter(n=>n!==o.name);try{localStorage.setItem('cq_team',JSON.stringify(S.teamMembers));}catch(_){}
    const ap=_biz('approvers',[]);
    if(Array.isArray(ap)&&ap.includes(o.name)&&!await _bizSave({approvers:ap.filter(n=>n!==o.name)},'',true))return{error:{message:t('errConnection')}};
    return d;
  }
  if(k==='hours'){const r=await sb.rpc('staff_set_access_hours',{p_user:uid,p_hours:null});if(!r.error){const T=_tm();if(T.hours)delete T.hours[uid];}return r;}
  if(k==='pt')return sb.from('part_timers').update({active:false}).eq('user_id',uid).select(_jvSel()).single();
  if(k==='badge'){const b=_tmxBadge(uid);if(!b)return null;const r=await sb.rpc('staff_id_badge_set',{p_code:b.code,p_title:b.title||'',p_revoked:true});if(!r.error)b.revoked_at=(r.data&&r.data.revoked_at)||new Date().toISOString();return r;}
  if(k==='crew')return sb.from('session_crew').delete().eq('staff_user_id',uid).in('session_id',_tmxFuture()).select('session_id');
  return null;
}
// What an account can do, in words, under its toggles (2026-11-06, ST12): the sections it opens, the ones it can change,
// and what it may not do, from the role, the two lists and the caps as they stand (an unsaved draft included). Settings is
// every account's own page and is left out. Read only: who may open what is still the toggles above.
function _n6uCanHtml(a,d){
  const secs=_roleTabs(d.role),inV=k=>_tmSees(d.view,k,d.role),inE=k=>_tmEdits(d,k);
  const sees=secs.filter(inV),ch=sees.filter(inE),all=_staffSections().length,adm=d.role==='admin';
  const names=l=>!l.length?t('tmCanNone'):l.length>=all?t('tmCanEvery'):l.map(_sectionName).join(', ');
  let lim='';
  if(!_tmMoreOff()){const c=d.caps||_tmCapsOf(a.user_id),off=TM_CAPS.filter(([k])=>!(adm&&k!=='pii')&&!c[_tmCapKey(k)]).map(([,l])=>t(l));lim=off.length?off.join(', '):t('tmCanNoLimit');}
  const line=(k,v)=>`<div class="tm-can-l"><span class="tm-can-k">${t(k)}</span> <span>${esc(v)}</span></div>`;
  return`<div class="tm-can" data-can="${esc(a.user_id)}">${line('tmCanSees',names(sees))}${line('tmCanChanges',names(ch))}${lim?line('tmCanLimits',lim):''}</div>`;
}
// ── Team: accounts (2026-10-09, migration 20261009162000) ──
// Invite: a new sign-in made with a temporary password the admin passes on (staff_invite; the
// account must choose its own at the first sign-in, must_change_pwd, as the staff onboarding always
// did). Disable / enable (staff.disabled_at: is_staff() and is_admin() stop answering for it, and
// Supabase Auth refuses its sign-in; nobody disables themselves or the last admin), a new temporary
// password, the last sign-in, presets that fill the role and the section toggles, and the caps.
const TM_CAPS=[['export','capExport'],['costs','capCosts'],['refund','capRefund'],['undo','capUndo'],['pii','capPii']]; // pii: personal data without the mask (20261009220000)
const TM_PRESETS={
  desk:{role:'frontdesk',caps:{can_export:false,can_see_costs:false,can_refund:true,can_undo:false}},
  leader:{role:'leader',caps:{can_export:false,can_see_costs:false,can_refund:false,can_undo:false}},
  mechanic:{role:'mechanic',caps:{can_export:false,can_see_costs:true,can_refund:false,can_undo:false}},
  cashier:{role:'cashier',caps:{can_export:false,can_see_costs:false,can_refund:true,can_undo:false}},
  manager:{role:'manager',caps:{can_export:true,can_see_costs:true,can_refund:true,can_undo:true}},
  owner:{role:'owner',edit:[],caps:{can_export:true,can_see_costs:true,can_refund:false,can_undo:false}},
};
const TM_PRESET_KEY={desk:'presetDesk',leader:'presetLeader',mechanic:'presetMechanic',cashier:'presetCashier',manager:'presetManager',owner:'presetOwner'};
function _tmMore(uid){const T=_tm();return(T.more&&T.more[uid])||{};}
// No caps, last sign-in or disabled state to show: a database before them, or a read that failed (bug hunt 2026-11-10).
function _tmMoreOff(){const T=_tm();return!!(T.moreMissing||T.moreErr||!T.more);}
// The caps a Save writes: the ones this draft changed (against caps0, the account's caps when the draft first took them)
// laid over the account's caps as last read, never a whole set copied when the draft was opened, which wrote back what
// another admin changed meanwhile, or the defaults of a read that failed (bug hunt 2026-11-10). null: no cap changed.
function _tmCapsOut(uid,d){
  if(!d||!d.caps||!d.caps0)return null;
  const ch=TM_CAPS.map(([k])=>_tmCapKey(k)).filter(ck=>!!d.caps[ck]!==!!d.caps0[ck]);if(!ch.length)return null;
  const pc={...(_tmMoreOff()?d.caps0:_tmCapsOf(uid))};ch.forEach(ck=>{pc[ck]=!!d.caps[ck];});return pc;
}
function _tmCapsOf(uid){const c=_tmMore(uid).caps;const o={};TM_CAPS.forEach(([k])=>{const ck=_tmCapKey(k),v=c&&typeof c==='object'?c[ck]:undefined;o[ck]=typeof v==='boolean'?v:!!CAP_DEF[k];});return o;}
function _tmCapKey(k){return CAP_KEY[k]||'can_'+k;}
function _tmMoreHtml(a,d,dis){
  if(_tmMoreOff())return'';
  const m=_tmMore(a.user_id),last=m.last_sign_in_at?fmtStamp(m.last_sign_in_at):t('tmNever');
  return`<div class="tm-row tm-meta"><span class="tm-lbl">${t('tmLastSignIn')}</span><span>${esc(last)}</span>${m.disabled_at?`<span class="tm-pin tm-off">${t('tmDisabled')}</span>`:''}
    ${a.is_me?'':`<select class="filter-select tm-preset" aria-label="${esc(t('tmPreset'))}"${dis} data-on-change="${_on('_tmPreset',a.user_id,_P('value'))}"><option value="">${esc(t('tmPreset'))}</option>${Object.keys(TM_PRESETS).map(k=>`<option value="${k}">${esc(t(TM_PRESET_KEY[k]))}</option>`).join('')}</select>`}</div>`;
}
function _tmCapsHtml(a,d,dis){
  if(_tmMoreOff())return'';
  const c=(d&&d.caps)||_tmCapsOf(a.user_id),adm=(d?d.role:a.role)==='admin';
  return`<div class="tm-row"><span class="tm-lbl">${t('tmCaps')}</span><div class="tm-chips">${TM_CAPS.map(([k,l])=>{const fix=adm&&k!=='pii',on=fix||!!c[_tmCapKey(k)]; // admins hold every cap but this one: they see personal data masked too
    return`<button type="button" class="toggle-btn tm-chip${on?' active':''}" aria-pressed="${on}" data-cap="${k}"${dis||fix?' disabled':''} data-on-click="${_on('_tmCapToggle',a.user_id,k)}">${esc(t(l))}</button>`;}).join('')}</div></div>`;
}
function _tmCapToggle(uid,k){const d=_tmDraft(uid);if(!d||_tmMoreOff())return;if(!d.caps0)d.caps0=_tmCapsOf(uid);d.caps={...(d.caps||d.caps0)};const ck=_tmCapKey(k);d.caps[ck]=!d.caps[ck];renderTeam();}
function _tmPreset(uid,k){
  const p=TM_PRESETS[k],d=_tmDraft(uid);if(!p||!d||_tmMoreOff())return;
  if(!d.caps0)d.caps0=_tmCapsOf(uid);
  d.role=p.role;d.view=null;d.edit=p.edit?[...p.edit]:null;d.caps={...(d.caps||d.caps0),...p.caps};_tmNorm(d);renderTeam(); // a cap the preset does not name (personal data unmasked) keeps its value: it was lost on Save (bug hunt 2026-11-11)
}
function _tmAcctActs(a){
  if(_tmMoreOff())return'';
  const m=_tmMore(a.user_id);
  return`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_tmInfoOpen',a.user_id)}">${t('tmInfoEdit')}</button>
    <button type="button" class="btn-sm btn-muted" data-on-click="${_on('_tmResetPwd',a.user_id)}">${t('tmResetPwd')}</button>
    <button type="button" class="btn-sm ${m.disabled_at?'btn-green':'btn-red'}" data-on-click="${_on('_tmSetDisabled',a.user_id,!m.disabled_at)}">${t(m.disabled_at?'tmEnable':'tmDisable')}</button>`;
}
function _tmInviteHtml(){
  const T=_tm();if(T.acctMissing||T.moreMissing||!isAdmin())return'';
  const I=T.inv||(T.inv={email:'',name:'',role:'frontdesk'});
  return`<div class="form-section tm-sec tm-invite"><h2 class="form-title" id="tm-inv-h">${t('tmInvite')}</h2>
    <div class="tm-add">
      <input id="tm-inv-email" type="email" dir="ltr" maxlength="120" autocomplete="off" value="${esc(I.email)}" placeholder="${esc(t('setEmailLbl'))}" aria-label="${esc(t('setEmailLbl'))}" data-on-input="${_on('_tmInvSet','email',_P('value'))}">
      <input id="tm-inv-name" type="text" maxlength="40" autocomplete="off" value="${esc(I.name)}" placeholder="${esc(t('setName'))}" aria-label="${esc(t('setName'))}" data-on-input="${_on('_tmInvSet','name',_P('value'))}">
      <select id="tm-inv-role" class="filter-select" aria-label="${esc(t('tmInviteRole'))}" data-on-change="${_on('_tmInvSet','role',_P('value'))}">${STAFF_ROLES.map(r=>`<option value="${r}"${I.role===r?' selected':''}>${_roleLabel(r)}</option>`).join('')}</select>
      <button type="button" class="btn-sm btn-green" id="tm-inv-go" title="${esc(t('tmInviteSub'))}" data-on-click="${_on('_tmInvite')}">${t('tmInviteBtn')}</button>
    </div></div>`;
}
function _tmInvSet(k,v){const T=_tm();T.inv=T.inv||{email:'',name:'',role:'frontdesk'};T.inv[k]=String(v==null?'':v);}
async function _tmInvite(){
  const T=_tm(),I=T.inv||{},email=String(I.email||'').trim().toLowerCase(),name=String(I.name||'').replace(/\s+/g,' ').trim();
  const ei=document.getElementById('tm-inv-email'),ni=document.getElementById('tm-inv-name');
  if(!/^[^\s@<>"'()]+@[^\s@<>"'()]+\.[^\s@<>"'()]+$/.test(email)){if(ei){_fieldErr(ei,t('errEmailBad'));ei.focus();}return;}
  if(!/^[\p{L} ]{2,40}$/u.test(name)){if(ni){_fieldErr(ni,t('errNameChars'));ni.focus();}return;} // names: letters and spaces only
  if(T.invBusy)return; // a second tap while the first was asking made a second invite (refused as taken, after a second PIN)
  T.invBusy=true;const go=document.getElementById('tm-inv-go');if(go)go.disabled=true;
  let r;const pwd=_genTempPwd(),role=_roleNorm(I.role,'frontdesk');
  try{
    if(!await _pinApprove(t('tmInvite')))return;
    r=await _rauRpc(()=>sb.rpc('staff_invite',{p_email:email,p_name:name,p_role:role,p_password:pwd}));if(r===null)return;
  }finally{T.invBusy=false;const g2=document.getElementById('tm-inv-go');if(g2)g2.disabled=false;}
  if(r&&r.error){toast(_rpcAbsent(r.error)?t('dbPending'):/NO_VOLUNTEER_SESSION/.test(String(r.error.message||''))?t('volNoWindow'):_rpcSay(r.error),'error');return;}
  T.inv={email:'',name:'',role:'frontdesk'};
  logAction(_lgw(()=>t('tmInvitedLog').replace('{0}',email).replace('{1}',_roleLabel(role))));
  // staff_invite writes Auth's own tables (AGENTS.md): read back that the account can sign in before its
  // password is handed over, and say plainly what is missing when it cannot
  const chk=await _tmInviteCheck(r&&r.data&&r.data.user_id,email);
  if(chk.ok===false){_tmInviteBroken(email,chk.missing);_tmLoad();return;}
  _tmPwdShow(email,pwd,{name,role});_tmLoad();
  if(chk.ok===null)toast(t('tmInvUnchecked'),'warning');
}
// After staff_invite (2026-10-09, migration 20261009208000): staff_invite_check reads back the staff row, the
// Auth user, its email identity, the confirmed email and the password. Before that function exists, Team's
// list (staff_team_list) says whether the staff row and the Auth user are there. {ok:true|false|null (could
// not tell), missing:[keys]}.
async function _tmInviteCheck(uid,email){
  if(!uid)return{ok:null,missing:[]};
  let r;try{r=await sb.rpc('staff_invite_check',{p_user:uid});}catch(e){r={error:e};}
  if(r&&!r.error&&r.data&&typeof r.data==='object'){
    const d=r.data,missing=['staff','auth','identity','confirmed','password'].filter(k=>d[k]===false);
    return{ok:d.ok===true&&!missing.length?true:missing.length?false:null,missing};
  }
  if(!(r&&r.error&&_rpcAbsent(r.error)))return{ok:null,missing:[]};
  let l;try{l=await sb.rpc('staff_team_list');}catch(e){l={error:e};}
  if(!l||l.error||!Array.isArray(l.data))return{ok:null,missing:[]};
  const row=l.data.find(x=>x&&x.user_id===uid);
  if(!row)return{ok:false,missing:['staff']};
  if(String(row.email||'').toLowerCase()!==String(email||'').toLowerCase())return{ok:false,missing:['auth']};
  return{ok:true,missing:[]};
}
function _tmInviteBroken(email,missing){
  const lbl={staff:'tmInvMissStaff',auth:'tmInvMissAuth',identity:'tmInvMissIdentity',confirmed:'tmInvMissConfirmed',password:'tmInvMissPassword'};
  logAction(_lgw(()=>t('tmInvBrokenLog').replace('{0}',email)));
  confirmDialog({title:t('tmInvBrokenTitle'),body:`<p>${esc(t('tmInvBrokenBody').replace('{0}',email))}</p><ul class="tm-inv-miss">${(missing||[]).map(k=>`<li>${esc(t(lbl[k]||'errSomethingWrong'))}</li>`).join('')}</ul><p class="am-meta">${esc(t('tmInvBrokenNext'))}</p>`,confirmLabel:t('closeBtn'),confirmClass:'btn-primary',onConfirm:()=>{}});
}
async function _tmResetPwd(uid){
  const a=(_tm().accts||[]).find(x=>x.user_id===uid);if(!a||a.is_me)return;
  confirmDialog({title:t('tmResetPwd'),body:esc(t('tmResetBody').replace('{0}',a.email||'')),confirmLabel:t('tmResetPwd'),confirmClass:'btn-muted',onConfirm:async()=>{
    if(!await _pinApprove(t('tmResetPwd')))return;
    const pwd=_genTempPwd();
    let r;try{r=await sb.rpc('staff_reset_password',{p_user:uid,p_password:pwd});}catch(e){r={error:e};}
    if(r&&r.error){toast(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error),'error');return;}
    logAction(_lgw(()=>t('tmResetLog').replace('{0}',a.email||'')));
    _tmPwdShow(a.email||'',pwd);
  }});
}
async function _tmSetDisabled(uid,on){
  const a=(_tm().accts||[]).find(x=>x.user_id===uid);if(!a||a.is_me)return;
  confirmDialog({title:t(on?'tmDisable':'tmEnable'),body:esc(t(on?'tmDisableBody':'tmEnableBody').replace('{0}',a.email||'')),confirmLabel:t(on?'tmDisable':'tmEnable'),confirmClass:on?'btn-red':'btn-green',onConfirm:async()=>{
    if(!await _pinApprove(t(on?'tmDisable':'tmEnable')))return;
    let r;try{r=await sb.rpc('staff_set_disabled',{p_user:uid,p_disabled:!!on});}catch(e){r={error:e};}
    if(r&&r.error){toast(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error),'error');return;}
    logAction(_lgw(()=>t(on?'tmDisabledLog':'tmEnabledLog').replace('{0}',a.email||'')));toast(t('setSaved'),'success');_tmLoad();_acsRead(true);
  }});
}
// The bell's suspended sign-in (2026-12-26): Team, with that person's window open; Enable is there.
async function _acsGo(uid){
  S.teamView='';setStaffTab('team');if(!uid)return;
  for(let i=0;i<60&&(_tm().busy||_tm().ops===null);i++)await new Promise(r=>setTimeout(r,150));
  if(S.staffTab==='team'&&_tmxAcct(uid))_tmxWin(uid);
}
// A lost phone (2026-12-26): another admin takes the second step off the account, which is signed out everywhere.
async function _acsReset(uid){
  const a=_tmxAcct(uid);if(!a||a.is_me)return;
  if(!await askConfirm({title:t('acsReset'),body:esc(t('acsResetBody').replace('{0}',_tmxWho(a))),confirmLabel:t('acsReset'),confirmClass:'btn-red'}))return;
  if(!await _pinApprove(t('acsReset')))return;
  let r;try{r=await sb.rpc('staff_mfa_reset',{p_user:uid});}catch(e){r={error:e};}
  if(r&&r.error){toast(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error),'error');return;}
  await _acsRead(true);_tmxPaint();
}
// Edit details (the user, 2026-12-08: "allow admin to edit team info in the website like names"): an admin changes
// another account's name and sign-in email in a centred dialog (migration 20261208235000, staff_team_set_info). The
// server moves the email in auth.users, the email identity and the phone sign-in map, renames the team-list entry,
// and writes the staff_actions line itself. The account's own name stays in Settings > My account.
function _on__tmInfo_1(event,el){if(event.target===el)closeConfirm()}
function _on__tmInfo_2(event,el){if(event.key==='Enter'){event.preventDefault();_tmInfoSave(el.dataset.uid);}}
function _tmInfoOpen(uid){
  const a=(_tm().accts||[]).find(x=>x.user_id===uid);if(!a||a.is_me||_tmMoreOff())return;
  const host=document.getElementById('confirm-modal');if(!host)return;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__tmInfo_1',_EV,_EL)}"><div class="modal-box tm-info-box" role="dialog" aria-modal="true" aria-labelledby="tm-info-h">
    <div class="modal-title" id="tm-info-h">${t('tmInfoEdit')}</div><div class="ca-sub">${t('tmInfoSub')}</div>
    <div class="form-group"><label for="tm-info-name">${t('setName')}</label><input id="tm-info-name" type="text" maxlength="40" autocomplete="off" value="${esc(_tmName(a))}" data-uid="${esc(uid)}" data-on-keydown="${_on('_on__tmInfo_2',_EV,_EL)}"></div>
    <div class="form-group"><label for="tm-info-email">${t('setEmailLbl')}</label><input id="tm-info-email" type="email" dir="ltr" maxlength="120" autocomplete="off" value="${esc(a.email||'')}" data-uid="${esc(uid)}" data-on-keydown="${_on('_on__tmInfo_2',_EV,_EL)}"></div>
    <div class="modal-footer"><button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('cancelBtn')}</button><button type="button" class="btn-primary" id="tm-info-go" data-on-click="${_on('_tmInfoSave',uid)}">${t('saveBtn')}</button></div>
  </div></div>`;
  setTimeout(()=>_focFirst('tm-info-name'),30);
}
async function _tmInfoSave(uid){
  const T=_tm(),a=(T.accts||[]).find(x=>x.user_id===uid);if(!a||a.is_me)return;
  const ni=document.getElementById('tm-info-name'),ei=document.getElementById('tm-info-email');if(!ni||!ei)return;
  const name=String(ni.value||'').replace(/\s+/g,' ').trim(),email=String(ei.value||'').trim().toLowerCase();
  if(!/^[\p{L} ]{2,40}$/u.test(name)){_fieldErr(ni,t('errNameChars'));ni.focus();return;} // as Add a sign-in: letters and spaces only
  if(!/^[^\s@<>"'()]+@[^\s@<>"'()]+\.[^\s@<>"'()]+$/.test(email)){_fieldErr(ei,t('errEmailBad'));ei.focus();return;}
  const nn=name!==_tmName(a)?name:null,ne=email!==String(a.email||'').toLowerCase()?email:null;
  if(nn===null&&ne===null){closeConfirm();return;}
  if(T.infoBusy)return;T.infoBusy=true;const go=document.getElementById('tm-info-go');if(go)go.disabled=true;
  let r;
  try{
    if(!await _pinApprove(t('tmInfoEdit')))return;
    try{r=await sb.rpc('staff_team_set_info',{p_user:uid,p_name:nn,p_email:ne});}catch(e){r={error:e};}
  }finally{T.infoBusy=false;const g2=document.getElementById('tm-info-go');if(g2)g2.disabled=false;}
  if(r&&r.error){
    const m=String(r.error.message||'');
    toast(_rpcAbsent(r.error)?t('dbPending'):/NAME_TAKEN/.test(m)?t('tmInfoNameTaken').replace('{0}',()=>name):/BAD_NAME/.test(m)?t('errNameChars'):_rpcSay(r.error),'error');
    return;
  }
  closeConfirm();toast(t('tmInfoSaved'),'success');_tmLoad();
}
// The temporary password, once, in a centred dialog with Copy: it is not kept anywhere on this page.
function _on__tmPwd_1(event,el){if(event.target===el)closeConfirm()}
// wel (a new sign-in only, 2026-12-30): {name, role}, and a welcome message to copy or open in WhatsApp stands under the password.
function _tmPwdShow(email,pwd,wel){
  const host=document.getElementById('confirm-modal');if(!host)return;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__tmPwd_1',_EV,_EL)}"><div class="modal-box tm-pwd-box" role="dialog" aria-modal="true" aria-labelledby="tm-pwd-h">
    <div class="modal-title" id="tm-pwd-h">${t('tmTempPwd')}</div><div class="ca-sub">${esc(t('tmTempPwdSub').replace('{0}',email))}</div>
    <div class="tm-pwd" dir="ltr" id="tm-pwd-val">${esc(pwd)}</div>
    ${wel?`<button type="button" class="btn-secondary tm-pwd-cp" data-on-click="${_on('_tmPwdCopy',pwd)}">${t('tmCopy')}</button><div id="tm-wel" class="tm-wel"></div>`:''}
    <div class="modal-footer">${wel?'':`<button type="button" class="btn-secondary" data-on-click="${_on('_tmPwdCopy',pwd)}">${t('tmCopy')}</button>`}<button type="button" class="btn-primary" data-on-click="${_on('closeConfirm')}">${t('closeBtn')}</button></div>
  </div></div>`;
  if(wel){_tm().wel={...wel,email,l:S.lang==='ar'?'ar':'en'};_welDraw();}
}
// The welcome message: the address, the sign-in email, the Home Screen, the sections the role opens. Never the password.
function _welText(w){
  return _atLg(w.l,()=>{const secs=_roleTabs(w.role).filter(k=>k!=='settings'&&k!=='satride').map(_sectionName);
    return[t('welHi').replace('{0}',()=>w.name.split(' ')[0]),t('welAddr').replace('{0}',()=>_isStaffHost()?location.origin:STAFF_ORIGIN)+'\n'+t('welMail').replace('{0}',()=>w.email),t('welPwd'),t('welHome'),secs.length?t('welSecs').replace('{0}',()=>_commaJoin(secs)):''].filter(Boolean).join('\n\n').replace(/[\u2066-\u2069]/g,'');});
}
function _welDraw(){
  const w=_tm().wel,el=document.getElementById('tm-wel');if(!w||!el)return;
  if(!_langLoaded(w.l)){el.innerHTML=_ldg();const l=w.l;Promise.resolve(loadLangPack(l)).then(()=>{if(_langLoaded(l))_welDraw();else if(l!=='en'){w.l='en';_welDraw();}},()=>{});return;}
  const x=_welText(w);
  el.innerHTML=`<div class="tm-wel-h"><h3 id="tm-wel-t">${t('welTitle')}</h3><span class="rta-ml" role="group" aria-label="${esc(t('atkLang'))}">${[['en','tplEnglish'],['ar','tplArabic']].map(([l,k])=>`<button type="button" class="toggle-btn${w.l===l?' active':''}" id="tm-wel-${l}" aria-pressed="${w.l===l}" data-on-click="${_on('_welLang',l)}">${esc(t(k))}</button>`).join('')}</span></div>
    <div class="tm-wel-m" id="tm-wel-m" tabindex="0" role="group" aria-labelledby="tm-wel-t" lang="${w.l}" dir="${w.l==='ar'?'rtl':'ltr'}">${esc(x)}</div>
    <div class="tm-wel-a"><button type="button" class="btn-secondary" data-on-click="${_on('_welCopy')}">${t('welCopy')}</button><a class="btn-secondary" href="${esc('https://wa.me/?text='+encodeURIComponent(x))}" target="_blank" rel="noopener noreferrer">WhatsApp</a></div>`;
}
function _welLang(l){const w=_tm().wel;if(!w)return;w.l=l==='ar'?'ar':'en';_welDraw();const f=document.getElementById('tm-wel-'+w.l);if(f)f.focus();}
async function _welCopy(){
  const w=_tm().wel;if(!w)return;
  try{await navigator.clipboard.writeText(_welText(w));toast(t('tmCopied'),'success');}
  catch(_){const v=document.getElementById('tm-wel-m');if(v)try{const rg=document.createRange();rg.selectNodeContents(v);const sel=getSelection();sel.removeAllRanges();sel.addRange(rg);}catch(_){}}
}
// writeText answers a promise: a refusal (no clipboard, page not focused) used to say Copied and leave an
// unhandled rejection. Refused, the password is selected on the dialog to copy by hand.
async function _tmPwdCopy(p){
  try{await navigator.clipboard.writeText(String(p));toast(t('tmCopied'),'success');}
  catch(_){const v=document.getElementById('tm-pwd-val');if(v)try{const rg=document.createRange();rg.selectNodeContents(v);const sel=getSelection();sel.removeAllRanges();sel.addRange(rg);}catch(_){}}
}
// ── Team > ID badges (the user, 2026-12-01: "i want the rear side of it to include a qr code that shows all the info
// of the person to staff or admins only"; migrations 20261201150000 and 20261201180000) ──
// The QR on the back of a card holds only <staff address>/?id=<code>: no name and no detail is in the code. A scan in
// the desk's scanner (_onScanPayload), or a phone's camera opening that address (_readIdParam, _ibgResume), asks
// staff_id_badge_lookup, which answers a signed-in staff account and nobody else.
// Two kinds of card. A TEAM card belongs to one person: a staff account (issued by the database when the account is
// made) or a team member with no login, typed in here by an admin. A VOLUNTEER card is a numbered card with no name
// (the user: "i will assign different volunteers to the same badge on different events so make it based on the number
// of the badge not the name of the volunteer"): it is assigned to a volunteer for a day and returned, here or from
// the card a scan opens. The printed card carries no job title (the user: "no job title in the badge"); the job
// title typed here is what the page and a scan show. Every detail is edited from the row's Edit (_ibgEdit).
function _ibg(){return S._ibg||(S._ibg={rows:null,busy:false,missing:false,err:false,q:'',fk:'',fc:''});}
function _ibgUrl(code){return(_isStaffHost()?location.origin:STAFF_ORIGIN)+'/?id='+code;}
function _ibgNo(n){return String(n==null?'':n).padStart(4,'0');}
function _ibgDay(v){const ms=Date.parse(v);if(!ms)return'';try{return _fmtD(new Date(ms),{timeZone:KSA_TZ,day:'numeric',month:'short',year:'numeric'});}catch(e){return'';}}
function _ibgVol(r){return!!r&&r.kind==='volunteer';}
function _ibgRow(code){return(_ibg().rows||[]).find(x=>x.code===code)||null;}
// What a row is called: the person, or the numbered card.
function _ibgName(r){return _ibgVol(r)?t('ibgVolBadge')+' '+_ibgNo(r.badge_no):(r.name||r.email||'');}
// Who may hand a volunteer card out and take it back: admins, and whoever may change Volunteers (the database checks the same).
function _ibgCanGive(){return isAdmin()||(S.staffRole!=='owner'&&_deskTabOk('volunteers')&&_editOk('volunteers'));} // the Owner role only looks
function _ibgSay(e){const m=String((e&&e.message)||'');toast(_rpcAbsent(e)?t('dbPending'):/STAFF_ONLY/.test(m)?t('ibgStaffOnly'):/VOL_NOT_ACTIVE/.test(m)?t('ibgVolOff'):/BADGE_CANCELLED/.test(m)?t('ibgWhyCancelled'):/NAME_REQUIRED/.test(m)?t('ibgNameNeeded'):/BAD_NAME/.test(m)?t('errNameChars'):/NAME_TAKEN/.test(m)?t('tmInfoNameTaken').replace('{0}',()=>String((document.getElementById('ibg-e-name')||{}).value||'').trim()):_rpcSay(e),'error');}
async function _ibgLoad(){
  const B=_ibg();if(B.busy||!sb)return;B.busy=true;
  let r;try{r=await sb.rpc('staff_id_badge_list');}catch(e){r={error:e};}
  B.busy=false;
  // a read that failed is not an empty list: what was read before stays, with Retry
  if(r&&r.error){if(_rpcAbsent(r.error)){B.missing=true;B.err=false;B.rows=[];}else{B.err=true;B.rows=B.rows||[];}}
  else{B.missing=false;B.err=false;B.rows=Array.isArray(r&&r.data)?r.data:[];}
  if(S.view==='staff'&&S.staffTab==='team'&&S.teamView==='idbadges')renderTeam();
}
function _ibgShown(){
  const B=_ibg(),q=String(B.q||'').trim().toLowerCase();
  return(B.rows||[]).filter(r=>(!B.fk||r.kind===B.fk)&&(!B.fc||(B.fc==='reprint'?!!r.reprint_at&&!r.revoked_at:(B.fc==='off')===!!r.revoked_at))
    &&(!q||_sxHit([_ibgName(r),r.name,r.name_ar,r.email,r.phone,r.title],q)));
}
function _ibgCsv(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const L=_ibgShown();if(!L.length)return;
  _downloadCsv('id_badges.csv',[['#',t('ibgGroup'),t('nameLabel'),t('ibgNameAr'),t('ibgJob'),t('smLblEmail'),t('wsLblPhone'),t('colStatus'),t('ibgReprint')],
    ...L.map(r=>[_ibgVol(r)?_ibgNo(r.badge_no):'',t(_ibgVol(r)?'tabVolunteers':'tabTeam'),r.name,r.name_ar,r.title,r.email,r.phone,t(r.revoked_at?'ibgOff':r.off?'ibgAcctOff':'ibgOn'),r.reprint_at&&!r.revoked_at?t('repYes'):''])],t('ibgTab'));
}
function _ibgF(k,v){_ibg()[k]=String(v||'');if(k==='q')_debRender('ibg',renderTeam);else renderTeam();}
function _ibgHtml(){
  const B=_ibg();
  if(B.rows===null){if(!B.busy)_ibgLoad();return skeletonList();}
  if(B.missing)return`<div class="form-section tm-sec"><div class="tm-note">${t('dbPending')}</div></div>`;
  const adm=isAdmin(),give=_ibgCanGive(),rows=_ibgShown(),btn=(h,l,id,c)=>`<button type="button" class="btn-sm ${c||'btn-secondary'}" id="${id}" data-on-click="${h}">${l}</button>`;
  const sel=(k,lbl,opts)=>_fField(esc(lbl),`<select class="filter-select" aria-label="${esc(lbl)}" data-on-change="${_on('_ibgF',k,_P('value'))}"><option value="">${esc(t('filterAll'))}</option>${opts.map(([v,l])=>`<option value="${v}"${B[k]===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`);
  const bar=`<div class="filter-bar">${listToolbar({key:'ibg',q:{v:B.q,fn:_on('_ibgF','q',_P('value')),ph:t('ibgFind')},
    f:[sel('fk',t('ibgGroup'),[['staff',t('tabTeam')],['volunteer',t('tabVolunteers')]])+sel('fc',t('ibgCard'),[['on',t('ibgOn')],['off',t('ibgOff')],['reprint',t('ibgReprint')]]),'',_fS(_ibg,'fk fc'),renderTeam],csv:rows.length?_on('_ibgCsv'):'',
    extra:(rows.length?btn(_on('_ibgQrAll'),_artIcon('download',13)+' '+esc(t('ibgAllQr')),'ibg-all')+btn(_on('_ibgCopyList'),_artIcon('copy',13)+' '+esc(t('ibgCopyList')),'ibg-list'):'')
      +(adm?btn(_on('_ibgEdit',''),esc(t('ibgAddPerson')),'ibg-add-person','btn-green')+btn(_on('_ibgAddOpen'),esc(t('ibgAddVol')),'ibg-add-vol','btn-green'):'')})}</div>`;
  const row=r=>{
    const vol=_ibgVol(r),nm=_ibgName(r),no=_ibgNo(r.badge_no);
    const st0=r.revoked_at?`<span class="ibg-st is-off">${esc(t('ibgOff'))}</span>`:r.off?`<span class="ibg-st is-warn">${esc(t('ibgAcctOff'))}</span>`:`<span class="ibg-st is-on">${esc(t('ibgOn'))}</span>`;
    // a card whose printed details changed since it was printed (the name, the Arabic name, the colour)
    const st=`<span class="ibg-sts">${st0}${r.reprint_at&&!r.revoked_at?`<span class="ibg-st is-warn ibg-rp">${esc(t('ibgReprint'))}</span>`:''}</span>`;
    const who=vol?`<strong>${esc(t('ibgVolBadge'))}</strong><span class="ibg-role">${r.holder?`<bdi>${esc(r.name||'')}</bdi> · ${esc(_ibgDay(r.day))}`:esc(t('ibgFree'))}</span>`
      :`<strong><bdi>${esc(nm)}</bdi></strong><span class="ibg-role">${r.no_account?esc(t('ibgNoLogin')):`<bdi dir="ltr">${esc(r.email||'')}</bdi>`}</span>`;
    // the middle column: a team member's job title, or handing a volunteer card out and taking it back
    const mid=vol?(give&&!r.revoked_at?`<span class="ibg-give">${r.holder?`<button type="button" class="btn-sm btn-secondary ibg-back" aria-label="${esc(t('ibgBackFor').replace('{0}',no))}" data-on-click="${_on('_ibgBack',r.code,no)}">${esc(t('ibgBack'))}</button>`:''}<button type="button" class="btn-sm ${r.holder?'btn-muted':'btn-green'} ibg-assign" aria-label="${esc(t('ibgGiveTitle').replace('{0}',no))}" data-on-click="${_on('_ibgGive',r.code,no)}">${esc(t(r.holder?'ibgChange':'ibgGive'))}</button></span>`:'<span class="ibg-give"></span>')
      :`<span class="ibg-title-ro">${esc(r.title||'')}</span>`;
    const menu=adm?_rowMenu('ibg:'+r.code,[{label:esc(t('ibgCopyLink')),tip:t('ibgSub'),act:()=>_ibgCopy(r.code)},vol?{label:esc(t('ibgColour')),act:()=>_ibgEdit(r.code)}:r.no_account?{label:esc(t('ibgLink')),act:()=>_ibgLink(r.code)}:{label:esc(t('ibgUnlink')),act:()=>_ibgUnlink(r.code)},r.reprint_at?{label:esc(t('ibgPrinted')),act:()=>_ibgPrinted(r.code)}:null,{label:esc(t('ibgReplace')),act:()=>_ibgReplace(r.code)},{label:esc(t(r.revoked_at?'ibgRestore':'ibgCancel')),act:()=>_ibgRevoke(r.code,!r.revoked_at)},{label:esc(t('ibgDelete')),act:()=>_ibgDelete(r.code)}],nm,nm):'';
    return`<div class="ibg-row${r.revoked_at?' is-off':''}${vol?' is-vol':''}" data-ibg="${esc(r.code)}">
      <span class="ibg-no" dir="ltr">${vol?esc(no):''}</span>
      <span class="ibg-who">${who}</span>
      ${mid}
      ${st}
      <span class="ibg-scans">${esc(t('ibgScans').replace('{0}',r.scans||0))}${r.last_scan_at?`<span>${esc(t('ibgLastScan').replace('{0}',_ibgDay(r.last_scan_at)))}</span>`:''}</span>
      <span class="ibg-acts">${adm&&!vol?`<button type="button" class="btn-sm btn-secondary ibg-edit" aria-label="${esc(t('ibgEditFor').replace('{0}',nm))}" data-on-click="${_on('_ibgEdit',r.code)}">${esc(t('ibgEdit'))}</button>`:''}<button type="button" class="btn-sm btn-green ibg-view" aria-label="${esc(t('ibgViewFor').replace('{0}',nm))}" data-on-click="${_on('_ibgOpen',r.code,true)}">${esc(t('ibgView'))}</button><button type="button" class="btn-sm btn-muted ibg-qr" aria-label="${esc(t('ibgQrFor').replace('{0}',nm))}" data-on-click="${_on('_ibgQr',r.code)}">${_artIcon('download',13)} ${esc(t('ibgQr'))}</button>${menu}</span>
    </div>`;
  };
  return`<div class="form-section tm-sec tm-mt0 ibg-sec">${B.err?`<div class="tm-note" role="alert">${t('errConnection')} <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_ibgLoad')}">${t('retryBtn')}</button></div>`:''}${bar}
    <div class="ibg-list">${rows.map(row).join('')||_emptyState(t((B.rows||[]).length?'catNoMatch':'ibgEmpty'),{icon:'contact'})}</div></div>`;
}
// The code as a picture: black on white, no logo over it (a small print keeps every module), a quiet zone of four.
function _ibgSvg(code,px){return QR.svg(_ibgUrl(code),{size:px,margin:4,logo:false,dark:'#000000',light:'#ffffff',label:t('ibgQr')});}
function _ibgFile(r){
  if(_ibgVol(r))return'volunteer-'+_ibgNo(r.badge_no);
  const s=String(r.name||'').normalize('NFKD').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'').toLowerCase().slice(0,40);
  return'id-'+_ibgNo(r.badge_no)+(s?'-'+s:'');
}
function _ibgDl(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.rel='noopener';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},4000);}
async function _ibgQr(code){
  const r=_ibgRow(code);if(!r)return;
  await _loadQrcode();if(!window.qrcode){toast(t('errSomethingWrong'),'error');return;}
  _ibgDl(new Blob([_ibgSvg(code,1024)],{type:'image/svg+xml'}),_ibgFile(r)+'.svg');
}
// What the card's designer needs, one line a card: the group, the person's name (a team card) or the card's number
// (a volunteer card: it carries no name), the Arabic name, the card's colour, then the link the QR holds. A dash
// stands for a detail not filled in.
function _ibgColourName(c){return c==='dark'?t('ibgDark'):c==='green'?t('ibgGreen'):'';}
function _ibgLine(r){const v=_ibgVol(r);return[v?t('ibgVol'):t('ibgEmp'),v?t('ibgNo').replace('{0}',_ibgNo(r.badge_no)):_ibgName(r),(!v&&r.name_ar)||'-',_ibgColourName(r.colour)||'-',_ibgUrl(r.code)];}
async function _ibgCopyList(){
  const rows=_ibgShown().filter(r=>!r.revoked_at);if(!rows.length)return;
  const txt=rows.map(r=>_ibgLine(r).join(' | ')).join('\n');
  try{await navigator.clipboard.writeText(txt);toast(t('ibgListCopied'),'success');}catch(_){toast(t('errSomethingWrong'),'error');}
}
async function _ibgCopy(code){const u=_ibgUrl(code);try{await navigator.clipboard.writeText(u);toast(t('ibgLinkCopied'),'success');}catch(_){toast(u,'info');}}
// Every card on the list in one .zip: a picture a card, and the list as a .csv. Stored, not compressed.
async function _ibgQrAll(){
  const rows=_ibgShown().filter(r=>!r.revoked_at);if(!rows.length)return;
  await _loadQrcode();if(!window.qrcode){toast(t('errSomethingWrong'),'error');return;}
  const cell=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
  const files=rows.map(r=>[_ibgFile(r)+'.svg',_ibgSvg(r.code,1024)]);
  files.push(['id-badges.csv',String.fromCharCode(0xFEFF)+[['Group','Name','Arabic name','Volunteer number','Card colour','QR link','QR file'],...rows.map(r=>{const v=_ibgVol(r);return[v?'Volunteer':'Staff',v?'':_ibgName(r),v?'':(r.name_ar||''),v?_ibgNo(r.badge_no):'',r.colour==='dark'?'Dark':r.colour==='green'?'Green':'',_ibgUrl(r.code),_ibgFile(r)+'.svg'];})].map(l=>l.map(cell).join(',')).join('\r\n')]);
  const enc=new TextEncoder(),tb=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;tb[n]=c>>>0;}
  const le=f=>{const u=new Uint8Array(f.reduce((a,x)=>a+x[1],0)),v=new DataView(u.buffer);let o=0;for(const[x,z]of f){if(z===4)v.setUint32(o,x,true);else v.setUint16(o,x,true);o+=z;}return u;};
  const out=[],cd=[];let off=0,cds=0;
  for(const[nmf,txt]of files){
    const b=enc.encode(txt),n=enc.encode(nmf);let c=-1;for(const x of b)c=tb[(c^x)&255]^(c>>>8);c=(c^-1)>>>0;
    const lh=le([[0x04034b50,4],[20,2],[0,2],[0,2],[0,2],[33,2],[c,4],[b.length,4],[b.length,4],[n.length,2],[0,2]]);
    const ch=le([[0x02014b50,4],[20,2],[20,2],[0,2],[0,2],[0,2],[33,2],[c,4],[b.length,4],[b.length,4],[n.length,2],[0,2],[0,2],[0,2],[0,2],[0,4],[off,4]]);
    out.push(lh,n,b);cd.push(ch,n);off+=lh.length+n.length+b.length;cds+=ch.length+n.length;
  }
  _ibgDl(new Blob([...out,...cd,le([[0x06054b50,4],[0,2],[0,2],[files.length,2],[files.length,2],[cds,4],[off,4],[0,2]])],{type:'application/zip'}),'id-badge-qr-codes.zip');
}
function _ibgRevoke(code,on){
  const r=_ibgRow(code);if(!r||!isAdmin())return;const nm=_ibgName(r);
  const go=async()=>{
    let x;try{x=await sb.rpc('staff_id_badge_set',{p_code:code,p_title:r.title||'',p_revoked:!!on});}catch(e){x={error:e};}
    if(x&&x.error){_ibgSay(x.error);return;}
    r.revoked_at=on?((x&&x.data&&x.data.revoked_at)||new Date().toISOString()):null;
    logAction(_lgw(()=>t(on?'ibgLogCancel':'ibgLogRestore').replace('{0}',nm)));toast(t('setSaved'),'success');renderTeam();
  };
  if(!on){go();return;}
  confirmDialog({title:t('ibgCancel'),body:esc(t('ibgCancelBody').replace('{0}',nm)),confirmLabel:t('ibgCancel'),confirmClass:'btn-red',onConfirm:go});
}
function _ibgReplace(code){
  const r=_ibgRow(code);if(!r||!isAdmin())return;const nm=_ibgName(r);
  confirmDialog({title:t('ibgReplace'),body:esc(t('ibgReplaceBody').replace('{0}',nm)),confirmLabel:t('ibgReplace'),confirmClass:'btn-red',onConfirm:async()=>{
    let x;try{x=await sb.rpc('staff_id_badge_replace',{p_code:code});}catch(e){x={error:e};}
    if(x&&x.error){_ibgSay(x.error);return;}
    const nc=x&&x.data&&x.data.code;if(!nc){_ibgLoad();return;}
    r.code=nc;r.scans=0;r.last_scan_at=null;r.revoked_at=null;
    logAction(_lgw(()=>t('ibgLogReplace').replace('{0}',nm)));toast(t('ibgReplaced'),'success');renderTeam();
  }});
}
// ── The small forms, in the centred dialog: a team member with no login, more volunteer cards, a card to a volunteer ──
function _on__ibgCard_1(event,el){if(event.target===el)closeConfirm()}
function _ibgBox(x){
  const host=document.getElementById('confirm-modal');if(!host)return false;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__ibgCard_1',_EV,_EL)}"><div class="modal-box ibg-box" role="dialog" aria-modal="true" aria-labelledby="ibg-h">${x}</div></div>`;
  return true;
}
function _ibgFoot(x){return`<div class="modal-footer">${x||''}<button type="button" class="btn-primary" id="ibg-close" data-on-click="${_on('closeConfirm')}">${t('closeBtn')}</button></div>`;}
function _ibgForm(title,fields,save){return _ibgBox(`<div class="modal-title" id="ibg-h">${esc(title)}</div><div class="ibg-form">${fields}</div><div class="modal-footer"><button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('cancelBtn')}</button>${save}</div>`);}
// Every detail of a card, whenever an admin wants (the user, 2026-12-01: "allow me to edit all id badges info whenever
// i want to"): the name (for an account's card it is the account's own name, so Team and the log follow), the Arabic
// name, the job title, a contact mobile, the card's colour and a photo. With no code it makes a card: for a staff
// account that has none, or for a team member with no login. A volunteer card (numbered, no name) has its colour only.
async function _ibgEdit(code){
  if(!isAdmin()||!sb)return;
  const r=code?_ibgRow(code):null;if(code&&!r)return;
  let spare=[];
  if(!r){let x;try{x=await sb.rpc('staff_id_badge_spare');}catch(e){x={error:e};}if(x&&!x.error&&Array.isArray(x.data))spare=x.data;} // none, or a database before the function: a person typed by hand
  const vol=_ibgVol(r),E=S._ibgE={code:code||'',photo:(r&&r.photo)||'',photoSet:false,spare};
  const acct=!!(r&&!r.no_account&&!vol);
  const f=(id,lbl,v,x)=>`<label class="ibg-f"><span>${esc(lbl)}</span><input id="${id}" type="text" autocomplete="off" value="${esc(v||'')}"${x||''}></label>`;
  const col=`<label class="ibg-f"><span>${esc(t('ibgColour'))}</span><select id="ibg-e-colour" class="filter-select">${[['',t('ibgNotSet')],['dark',t('ibgDark')],['green',t('ibgGreen')]].map(([v,l])=>`<option value="${v}"${((r&&r.colour)||'')===v?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
  const login=!r&&spare.length?`<label class="ibg-f"><span>${esc(t('ibgLogin'))}</span><select id="ibg-e-user" class="filter-select" data-on-change="${_on('_ibgLoginPick',_P('value'))}"><option value="">${esc(t('ibgLoginNone'))}</option>${spare.map(a=>`<option value="${esc(a.user_id)}">${esc(a.name||a.email||'')}</option>`).join('')}</select></label>`:'';
  const name=`<label class="ibg-f" id="ibg-e-name-f"><span>${esc(t('setName'))}</span><input id="ibg-e-name" type="text" autocomplete="off" maxlength="${acct?40:80}" value="${esc((r&&r.name)||'')}">${acct?`<small>${esc(t('ibgNameAll'))}</small>`:''}</label>`
    +(r&&r.no_account?`<div class="ibg-f"><button type="button" class="btn-sm btn-secondary" id="ibg-e-link" data-on-click="${_on('_ibgLink',r.code)}">${esc(t('ibgLink'))}</button></div>`:''); // a card typed by hand can take a staff login later
  const body=vol?col:login+name+f('ibg-e-name-ar',t('ibgNameAr'),r&&r.name_ar,' maxlength="80" dir="rtl" lang="ar"')+f('ibg-e-title',t('ibgJob'),r&&r.title,' maxlength="60"')
    +f('ibg-e-phone',t('ibgMobile'),r&&r.own_phone,` maxlength="20" dir="ltr" inputmode="tel"${r&&r.phone&&!r.own_phone?` placeholder="${esc(r.phone)}"`:''}`)+col
    +`<div class="ibg-f"><span>${esc(t('ibgPhoto'))}</span><div class="ibg-ph"><span id="ibg-e-ph"></span><label class="btn-sm btn-secondary ibg-file"><span id="ibg-e-ph-lbl">${esc(t('ibgPhotoAdd'))}</span><input type="file" accept="image/*" id="ibg-e-photo" class="ibg-file-in" data-on-change="${_on('_ibgPhotoPick',_EL)}"></label><button type="button" class="btn-sm btn-muted" id="ibg-e-ph-rm" data-on-click="${_on('_ibgPhotoRemove')}">${esc(t('ibgPhotoRemove'))}</button></div></div>`;
  _ibgForm(r?(vol?_ibgName(r):t('ibgEditTitle')):t('ibgAddPerson'),body,`<button type="button" class="btn-primary" id="ibg-e-save" data-on-click="${_on('_ibgEditSave')}">${t('saveBtn')}</button>`);
  _ibgPhotoPaint();
}
function _ibgPhotoPaint(){
  const E=S._ibgE||{},p=document.getElementById('ibg-e-ph'),l=document.getElementById('ibg-e-ph-lbl'),rm=document.getElementById('ibg-e-ph-rm');
  const ok=/^(https:\/\/|data:image\/)/.test(String(E.photo||''));
  if(p)p.innerHTML=ok?`<img class="ibg-av" src="${esc(E.photo)}" alt="" decoding="async">`:'';
  if(l)l.textContent=t(ok?'ibgPhotoChange':'ibgPhotoAdd');
  if(rm)rm.hidden=!ok;
}
function _ibgPhotoPick(el){pickImage(el,url=>{const E=S._ibgE;if(!E)return;E.photo=url;E.photoSet=true;_ibgPhotoPaint();},256,true);}
function _ibgPhotoRemove(){const E=S._ibgE;if(!E)return;E.photo='';E.photoSet=true;_ibgPhotoPaint();}
// A staff login picked for a new card: the card goes by the account's name, so the name box steps aside.
function _ibgLoginPick(v){const f=document.getElementById('ibg-e-name-f');if(f)f.hidden=!!v;}
async function _ibgEditSave(){
  const E=S._ibgE;if(!E||!isAdmin())return;
  const r=E.code?_ibgRow(E.code):null,g=id=>{const e=document.getElementById(id);return e?String(e.value||'').trim():'';};
  const patch={colour:g('ibg-e-colour')};let nm=r?_ibgName(r):'';
  if(!_ibgVol(r)){
    const user=g('ibg-e-user');
    if(user){patch.user_id=user;nm=((E.spare||[]).find(a=>a.user_id===user)||{}).name||'';}
    else{const name=g('ibg-e-name').replace(/\s+/g,' ');if(!name){toast(t('ibgNameNeeded'),'error');const e=document.getElementById('ibg-e-name');if(e)e.focus();return;}
      // An account's card renames the account: the same name rules as Edit details (_tmInfoSave; bug hunt 2026-12-09),
      // letters and spaces only and nobody else's name.
      if(r&&!r.no_account&&name!==(r.name||'')){const ni=document.getElementById('ibg-e-name');
        if(!/^[\p{L} ]{2,40}$/u.test(name)){if(ni){_fieldErr(ni,t('errNameChars'));ni.focus();}return;}
        const lc=name.toLowerCase();if((_tm().accts||[]).some(a=>a.user_id!==r.user_id&&String(_tmName(a)||a.name||'').trim().toLowerCase()===lc)||(_tm().ops||[]).some(o=>o&&String(o.name||'').trim().toLowerCase()===lc&&String(o.name||'').trim().toLowerCase()!==String(r.name||'').trim().toLowerCase())){if(ni){_fieldErr(ni,t('tmInfoNameTaken').replace('{0}',()=>name));ni.focus();}return;}}
      patch.name=name;nm=name;}
    patch.name_ar=g('ibg-e-name-ar');patch.title=g('ibg-e-title');patch.phone=g('ibg-e-phone');
    if(E.photoSet)patch.photo=E.photo||'';
  }
  // One save at a time (bug hunt 2026-12-09): a quick second tap on Add a person made a second card.
  if(E.busy)return;E.busy=true;const sv=document.getElementById('ibg-e-save');if(sv){sv.disabled=true;sv.setAttribute('aria-busy','true');}
  let x;try{x=await sb.rpc('staff_id_badge_edit',{p_code:E.code||null,p_patch:patch});}catch(e){x={error:e};}
  finally{E.busy=false;const s2=document.getElementById('ibg-e-save');if(s2){s2.disabled=false;s2.removeAttribute('aria-busy');}}
  if(x&&x.error){_ibgSay(x.error);return;}
  S._ibgE=null;closeConfirm();logAction(_lgw(()=>t('ibgLogEdit').replace('{0}',nm)));toast(t('setSaved'),'success');_ibgLoad();
}
// A card made for a team member with no login is tied to a staff account later, and untied again (the user,
// 2026-12-01: "add a way to link an unlinked id badge to a staff or partimer account"; migration 20261201234000). A
// part-timer is a staff account, so one list serves both. The card keeps its code: a printed card goes on working.
// An account gets a card by itself when it is made, so the one picked may already hold one: that card is removed,
// and the dialog says so before the tap. Where the account has a name of its own that differs from the card's, the
// admin picks which stands: the card's (it becomes the account's name everywhere) or the account's (the card is then
// marked Needs reprint).
async function _ibgLink(code){
  const r=_ibgRow(code);if(!r||!isAdmin()||!r.no_account||!sb)return;
  let x;try{x=await sb.rpc('staff_id_badge_accounts');}catch(e){x={error:e};}
  if(x&&x.error){_ibgSay(x.error);return;}
  const accts=Array.isArray(x&&x.data)?x.data:[];
  S._ibgL={code,accts,card:r.name||''};
  const tag=a=>[a.part_timer?t('ibgPartTimer'):'',a.has_card?t('ibgHasCard'):'',a.off?t('tmDisabled'):''].filter(Boolean).join(', ');
  const opt=a=>{const tg=tag(a);return`<option value="${esc(a.user_id)}">${esc((a.name||a.email||'')+(a.name&&a.email?' · '+a.email:'')+(tg?' ('+tg+')':''))}</option>`;};
  _ibgForm(t('ibgLinkTitle').replace('{0}',r.name||''),
    `<label class="ibg-f"><span>${esc(t('ibgLogin'))}</span><select id="ibg-l-user" class="filter-select" data-on-change="${_on('_ibgLinkPaint')}"><option value="">${esc(t('ibgLinkPick'))}</option>${accts.map(opt).join('')}</select></label>
     <label class="ibg-f" id="ibg-l-keep-f" hidden><span>${esc(t('ibgLinkKeep'))}</span><select id="ibg-l-keep" class="filter-select"></select></label>
     <div class="ibg-flag is-warn" id="ibg-l-has" role="status" hidden>${_artIcon('warn',16)}<span>${esc(t('ibgLinkHas'))}</span></div>`,
    `<button type="button" class="btn-primary" id="ibg-l-save" data-on-click="${_on('_ibgLinkSave')}">${esc(t('ibgLink'))}</button>`);
}
function _ibgLinkPaint(){
  const L=S._ibgL||{},u=document.getElementById('ibg-l-user'),a=(L.accts||[]).find(q=>q.user_id===(u&&u.value));
  const kf=document.getElementById('ibg-l-keep-f'),k=document.getElementById('ibg-l-keep'),h=document.getElementById('ibg-l-has');
  const two=!!(a&&a.name&&a.name!==L.card); // the account has a name of its own, and it is not the card's
  if(k)k.innerHTML=two?`<option value="card">${esc(t('ibgLinkKeepCard').replace('{0}',L.card))}</option><option value="account">${esc(t('ibgLinkKeepAcct').replace('{0}',a.name))}</option>`:'';
  if(kf)kf.hidden=!two;
  if(h)h.hidden=!(a&&a.has_card);
}
async function _ibgLinkSave(){
  const L=S._ibgL;if(!L||!isAdmin())return;
  const u=document.getElementById('ibg-l-user'),k=document.getElementById('ibg-l-keep'),uid=u?String(u.value||''):'';
  if(!uid){toast(t('ibgLinkPick'),'error');if(u)u.focus();return;}
  const a=(L.accts||[]).find(q=>q.user_id===uid)||{},keep=k&&k.value==='account'?'account':'card';
  let x;try{x=await sb.rpc('staff_id_badge_link',{p_code:L.code,p_user:uid,p_keep:keep});}catch(e){x={error:e};}
  if(x&&x.error){_ibgSay(x.error);return;}
  const nm=keep==='account'&&a.name?a.name:L.card;
  S._ibgL=null;closeConfirm();logAction(_lgw(()=>t('ibgLogLink').replace('{0}',nm)));toast(t('ibgLinked').replace('{0}',nm),'success');_ibgLoad();
}
function _ibgUnlink(code){
  const r=_ibgRow(code);if(!r||!isAdmin()||r.no_account||_ibgVol(r))return;const nm=_ibgName(r);
  confirmDialog({title:t('ibgUnlink'),body:esc(t('ibgUnlinkBody').replace('{0}',nm)),confirmLabel:t('ibgUnlink'),confirmClass:'btn-red',onConfirm:async()=>{
    let x;try{x=await sb.rpc('staff_id_badge_link',{p_code:code,p_user:null,p_keep:null});}catch(e){x={error:e};}
    if(x&&x.error){_ibgSay(x.error);return;}
    logAction(_lgw(()=>t('ibgLogUnlink').replace('{0}',nm)));toast(t('ibgUnlinked'),'success');_ibgLoad();
  }});
}
// Once the new card is printed, an admin clears the mark.
async function _ibgPrinted(code){
  const r=_ibgRow(code);if(!r||!isAdmin())return;
  let x;try{x=await sb.rpc('staff_id_badge_edit',{p_code:code,p_patch:{reprint:false}});}catch(e){x={error:e};}
  if(x&&x.error){_ibgSay(x.error);return;}
  r.reprint_at=null;toast(t('setSaved'),'success');renderTeam();
}
// A card goes for good (the user: "remove the cancelled ones"): the row, its holds, and what its QR opened.
function _ibgDelete(code){
  const r=_ibgRow(code);if(!r||!isAdmin())return;const nm=_ibgName(r);
  confirmDialog({title:t('ibgDelete'),body:esc(t('ibgDeleteBody').replace('{0}',nm)),confirmLabel:t('ibgDelete'),confirmClass:'btn-red',onConfirm:async()=>{
    let x;try{x=await sb.rpc('staff_id_badge_delete',{p_code:code});}catch(e){x={error:e};}
    if(x&&x.error){_ibgSay(x.error);return;}
    const B=_ibg();B.rows=(B.rows||[]).filter(q=>q.code!==code);
    logAction(_lgw(()=>t('ibgLogDelete').replace('{0}',nm)));toast(t('ibgDeleted'),'success');renderTeam();
  }});
}
function _ibgAddOpen(){
  if(!isAdmin())return;
  _ibgForm(t('ibgAddVol'),`<label class="ibg-f"><span>${esc(t('ibgHowMany'))}</span><input id="ibg-n" type="text" data-num min="1" max="50" step="1" value="5" inputmode="numeric"></label>`,
    `<button type="button" class="btn-primary" id="ibg-n-save" data-on-click="${_on('_ibgAddSave')}">${t('ibgAddVol')}</button>`);
}
let _ibgAddBusy=false;
async function _ibgAddSave(){
  const e=document.getElementById('ibg-n'),n=Math.min(50,Math.max(0,Math.floor(Number(e&&e.value)||0)));if(!n){if(e)e.focus();return;}
  // One batch at a time (bug hunt 2026-12-09): a quick second tap added the cards twice.
  const sv=document.getElementById('ibg-n-save');if(_ibgAddBusy||(sv&&sv.disabled))return;_ibgAddBusy=true;if(sv){sv.disabled=true;sv.setAttribute('aria-busy','true');}
  let x;try{x=await sb.rpc('staff_id_badge_add',{p_count:n});}catch(err){x={error:err};}
  finally{_ibgAddBusy=false;const s2=document.getElementById('ibg-n-save');if(s2){s2.disabled=false;s2.removeAttribute('aria-busy');}}
  if(x&&x.error){_ibgSay(x.error);return;}
  closeConfirm();toast(t('ibgAdded').replace('{0}',(x&&x.data&&x.data.added)||n),'success');_ibgLoad();
}
// A volunteer card goes to a volunteer for a day (today, or a day ahead): the active volunteers are read at the tap.
async function _ibgGive(code,no){
  if(!_ibgCanGive()||!sb)return;
  let r;try{r=await sb.rpc('staff_id_badge_pick');}catch(e){r={error:e};}
  if(r&&r.error){_ibgSay(r.error);return;}
  const ppl=Array.isArray(r&&r.data)?r.data:[];_ibg().people=ppl;
  if(!ppl.length){toast(t('ibgNoPeople'),'error');return;}
  const today=todayStr();
  _ibgForm(t('ibgGiveTitle').replace('{0}',no),
    `<label class="ibg-f"><span>${esc(t('ibgVol'))}</span><select id="ibg-g-who" class="filter-select"><option value="">${esc(t('ibgPickOne'))}</option>${ppl.map(p=>`<option value="${esc(p.id)}">${esc(p.name||'')}</option>`).join('')}</select></label>
     <label class="ibg-f"><span>${esc(t('ibgForDay'))}</span><input id="ibg-g-day" type="date" min="${esc(today)}" value="${esc(today)}"></label>`,
    `<button type="button" class="btn-primary" id="ibg-g-save" data-on-click="${_on('_ibgGiveSave',code,no)}">${t('ibgGive')}</button>`);
}
async function _ibgGiveSave(code,no){
  const w=document.getElementById('ibg-g-who'),d=document.getElementById('ibg-g-day'),cid=w?String(w.value||''):'';
  if(!cid){toast(t('ibgPickOne'),'error');if(w)w.focus();return;}
  const day=d&&/^\d{4}-\d{2}-\d{2}$/.test(String(d.value||''))?d.value:todayStr();
  let x;try{x=await sb.rpc('staff_id_badge_assign',{p_code:code,p_customer:cid,p_day:day});}catch(e){x={error:e};}
  if(x&&x.error){_ibgSay(x.error);return;}
  const p=(_ibg().people||[]).find(q=>q.id===cid),nm=(p&&p.name)||'';
  closeConfirm();logAction(_lgw(()=>t('ibgLogGive').replace('{0}',no).replace('{1}',nm)));toast(t('ibgGiven').replace('{0}',no).replace('{1}',nm),'success');
  if(_ibg().rows)_ibgLoad();
}
async function _ibgBack(code,no){
  if(!_ibgCanGive()||!sb)return;
  let x;try{x=await sb.rpc('staff_id_badge_return',{p_code:code});}catch(e){x={error:e};}
  if(x&&x.error){_ibgSay(x.error);return;}
  const m=document.querySelector('#confirm-modal .ibg-box');if(m)closeConfirm();
  logAction(_lgw(()=>t('ibgLogBack').replace('{0}',no)));toast(t('ibgBackDone'),'success');
  if(_ibg().rows)_ibgLoad();
}
// ── The card a scan opens: who this is, whether the badge still stands, and everything the account holds ──
// peek (the list's View, full review 2026-12-22, app50-8): the card without counting a scan, once the database takes
// p_peek; one before it knows only the counting call, and then the scan is counted and logged as it was.
async function _ibgOpen(code,peek){
  peek=peek===true;code=String(code||'').toLowerCase();
  if(S.view!=='staff'||!/^[a-hjkmnp-z2-9]{12}$/.test(code))return;
  // At boot the address arrives the instant the panel opens, before the client and the first load are up (as a bike's tag does).
  if(!S.dataLoaded||!sb){try{await(_loadInFlight||loadData());}catch(e){}}
  if(S.view!=='staff'||!sb)return;
  let r;try{r=await sb.rpc('staff_id_badge_lookup',peek&&S._ibgPeek!==false?{p_code:code,p_peek:true}:{p_code:code});}catch(e){r={error:e};}
  if(peek&&S._ibgPeek!==false&&r&&r.error&&_rpcAbsent(r.error)){S._ibgPeek=false;try{r=await sb.rpc('staff_id_badge_lookup',{p_code:code});}catch(e){r={error:e};}}
  if(peek&&S._ibgPeek===false)peek=false; // it was counted by the database
  if(r&&r.error){_ibgSay(r.error);return;}
  const d=(r&&r.data)||{};
  _ibgCard(d);
  if(!d.found||peek)return;
  try{if(navigator.vibrate)navigator.vibrate(60);}catch(_){}
  logAction(_lgw(()=>t('ibgLogScan').replace('{0}',(d.who&&d.who.name)||_ibgName(d))));
  const row=_ibgRow(d.code);if(row){row.scans=(row.scans||0)+1;row.last_scan_at=new Date().toISOString();if(S.staffTab==='team'&&S.teamView==='idbadges')renderTeam();}
}
function _ibgAcct(cid){closeConfirm();openAccountHistory(cid);}
function _ibgCard(d){
  if(!d||!d.found){_ibgBox(`<div class="modal-title" id="ibg-h">${esc(t('ibgCardTitle'))}</div><div class="ibg-flag is-off" role="alert">${_artIcon('warn',16)}<span><strong>${esc(t('ibgInvalid'))}</strong>${esc(t('ibgNotFound'))}</span></div>${_ibgFoot()}`);return;}
  const w=d.who||{},vol=d.kind==='volunteer',no=_ibgNo(d.badge_no),give=vol&&_ibgCanGive()&&!d.revoked_at;
  const gbtn=(lbl,cls)=>`<button type="button" class="${cls}" id="ibg-give" data-on-click="${_on('_ibgGive',d.code,no)}">${esc(lbl)}</button>`;
  const chips=`<div class="ibg-chips"><span class="ibg-chip is-kind">${esc(vol?t('ibgVol'):t('ibgEmp'))}</span>${!vol&&d.title?`<span class="ibg-chip">${esc(d.title)}</span>`:''}${vol?`<span class="ibg-chip" dir="ltr">${esc(t('ibgNo').replace('{0}',no))}</span>`:''}</div>`;
  const bad=why=>`<div class="ibg-flag is-off" role="alert">${_artIcon('warn',16)}<span><strong>${esc(t('ibgInvalid'))}</strong>${esc(why)}</span></div>`;
  // A volunteer card nobody carries: say so, name who had it last, and offer to hand it out.
  if(vol&&!d.assigned){
    const last=d.last&&d.last.name?`<div class="ibg-last">${esc(t('ibgLast').replace('{0}',d.last.name).replace('{1}',_ibgDay(d.last.day)))}</div>`:'';
    _ibgBox(`<div class="ibg-head"><span class="ibg-av" aria-hidden="true">${esc(String(d.badge_no==null?'':d.badge_no))}</span><div class="ibg-id"><div class="modal-title" id="ibg-h">${esc(t('ibgVolBadge'))}</div>${chips}</div></div>
      ${d.revoked_at?bad(t('ibgWhyCancelled')):`<div class="ibg-flag is-warn" role="status">${_artIcon('info',16)}<span><strong>${esc(t('ibgFree'))}</strong>${esc(t('ibgFreeWhy'))}</span></div>`}${last}${_ibgFoot(give?gbtn(t('ibgGive'),'btn-secondary'):'')}`);
    return;
  }
  const nm=w.name||w.email||'';
  const ini=String(nm||'?').trim().split(/\s+/).map(x=>x[0]||'').join('').slice(0,2).toUpperCase();
  const av=/^(https:\/\/|data:image\/)/.test(String(w.photo||''))?`<img class="ibg-av" src="${esc(w.photo)}" alt="" decoding="async">`:`<span class="ibg-av" aria-hidden="true">${esc(ini)}</span>`;
  const flag=d.valid?`<div class="ibg-flag is-on" role="status">${_artIcon('shield',16)}<span><strong>${esc(t('ibgValid'))}</strong></span></div>`:bad(d.revoked_at?t('ibgWhyCancelled'):vol&&d.not_yet&&w.status==='active'?`${t('ibgHeldFor')}: ${_ibgDay(w.day)}`:vol?t('ibgVolOff'):t('ibgAcctOff')); // a card for a later day says its day
  const kv=(l,v)=>v===''||v==null?'':`<div class="ibg-kv"><dt>${esc(l)}</dt><dd>${v}</dd></div>`;
  const digits=p=>String(p||'').replace(/[^\d+]/g,'');
  const tel=p=>p?`<a href="tel:${esc(digits(p))}"><bdi dir="ltr">${esc(fmtPhone(String(p)))}</bdi></a>`:'';
  const wa=p=>p?`<a href="https://wa.me/${esc(digits(p).replace(/^\+/,''))}" target="_blank" rel="noopener noreferrer"><bdi dir="ltr">${esc(fmtPhone(String(p)))}</bdi></a>`:'';
  const mail=m=>m?`<a href="mailto:${esc(m)}"><bdi dir="ltr">${esc(m)}</bdi></a>`:'';
  let rows='';
  if(vol){
    const days=Array.isArray(w.days)?w.days.map(n=>{try{return _fmtD(new Date(Date.UTC(2026,0,4+Number(n))),{weekday:'short',timeZone:'UTC'});}catch(_){return String(n);}}).join(', '):'';
    const em=[w.emergency_name,w.emergency_relation&&(EM_RELS.includes(w.emergency_relation)?t('emRel_'+w.emergency_relation):w.emergency_relation)].filter(Boolean).map(esc).join(' · ');
    rows=kv(t('ibgHeldFor'),esc(_ibgDay(w.day)))+kv(t('ibgMobile'),tel(w.phone))+kv(t('ibgWa'),wa(w.whatsapp||w.phone))+kv(t('ibgEmail'),mail(w.email))+kv(t('ibgSince'),esc(_ibgDay(w.since)))
      +kv(t('ibgHours'),esc(String(Math.round(Number(w.hours||0)*10)/10)))+kv(t('ibgEvents'),esc(String(w.events||0)))+kv(t('ibgLastShift'),esc(_ibgDay(w.last_shift)))
      +kv(t('ibgSkills'),esc(w.skills||''))+kv(t('ibgShirt'),esc(w.shirt||''))+kv(t('ibgDays'),esc(days))
      +kv(t('genderLabel'),w.gender==='male'?esc(t('genderMale')):w.gender==='female'?esc(t('genderFemale')):'')+kv(t('nationalityLabel'),esc(w.nationality||''))+kv(t('ibgCity'),esc(w.city||''))
      +kv(t('btTitle'),w.blood_type&&w.blood_type!=='unknown'?`<bdi dir="ltr">${esc(w.blood_type)}</bdi>`:'')
      +kv(t('emTitle'),em||w.emergency_phone?em+(em&&w.emergency_phone?' · ':'')+tel(w.emergency_phone):'');
  }else if(w.no_account){
    rows=kv(t('ibgMobile'),tel(w.phone))+kv(t('ibgWa'),wa(w.phone))+kv(t('ibgSince'),esc(_ibgDay(w.since)));
  }else{
    const secs=_roleTabs(w.role),mv=_modIds(w.modules_view),sees=secs.filter(k=>_tmSees(mv,k,w.role));
    const secTxt=w.role==='door'?t('tmDoorNote'):w.role==='bikecrew'?t('tmBikeCrewNote'):!sees.length?t('tmCanNone'):sees.length>=_staffSections().length?t('tmCanEvery'):sees.map(_sectionName).join(', ');
    rows=kv(t('tmInviteRole'),esc(_roleLabel(w.role))+(w.part_timer?` · ${esc(t('ibgPartTimer'))}`:''))+kv(t('ibgEmail'),mail(w.email))+kv(t('ibgMobile'),tel(w.phone))+kv(t('ibgWa'),wa(w.phone))
      +kv(t('ibgSince'),esc(_ibgDay(w.since)))+kv(t('tmLastSignIn'),esc(_ibgDay(w.last_sign_in)||t('tmNever')))+kv(t('ibgSections'),esc(secTxt));
  }
  const acts=(give?`<button type="button" class="btn-secondary" id="ibg-back" data-on-click="${_on('_ibgBack',d.code,no)}">${esc(t('ibgBack'))}</button>`+gbtn(t('ibgChange'),'btn-secondary'):'')
    +(vol&&w.customer_id&&_deskTabOk('community')?`<button type="button" class="btn-secondary" id="ibg-acct" data-on-click="${_on('_ibgAcct',w.customer_id)}">${esc(t('ibgOpenAcct'))}</button>`:'');
  _ibgBox(`<div class="ibg-head">${av}<div class="ibg-id"><div class="modal-title" id="ibg-h"><bdi>${esc(nm)}</bdi></div>
      ${w.name_ar&&w.name_ar!==nm?`<div class="ibg-ar" dir="rtl" lang="ar">${esc(w.name_ar)}</div>`:''}${chips}</div></div>
    ${flag}<dl class="ibg-dl">${rows}</dl>${_ibgFoot(acts)}`);
}

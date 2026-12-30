// ── Settings (the owner, 2026-10-02): every staff account's own page. Name and picture, the sign-in
// email and password, and which notifications the bell gives. The name, picture and notification
// choices are the account's (staff.display_name, photo, nt_off through staff_my_settings), so they
// follow the person to every device; the email changes through staff_set_own_email, which checks the
// current password on the server; the password through Supabase Auth once the current one checks out.
function _set(){return S._set||(S._set={email:null});}
// The message under a Settings card, tied to its field (aria-invalid + aria-describedby, 2026-10-09):
// the name, the email, or the new password; a wrong current password marks that field instead.
function _setErr(id,m){
  const el=document.getElementById(id);if(!el)return;el.textContent=m||'';
  const box=el.closest('section')||el.parentNode;
  box.querySelectorAll('[aria-invalid="true"]').forEach(f=>{f.removeAttribute('aria-invalid');if(f.getAttribute('aria-describedby')===id)f.removeAttribute('aria-describedby');});
  if(!m)return;
  const cur=m===t('errCurPwd'),fid={'set-name-err':'set-name','set-email-err':cur?'set-email-pwd':'set-email','set-pwd-err':cur?'set-pwd-cur':'set-pwd-new'}[id];
  const f=fid&&document.getElementById(fid);if(f){f.setAttribute('aria-invalid','true');f.setAttribute('aria-describedby',id);}
}
function _setRpcMsg(e,name){
  const m=String((e&&(e.message||e.code))||'');
  if(/NAME_TAKEN/.test(m))return t('bh28TeamNameTaken').replace('{0}',()=>String(name||'')); // another team-list entry has the name (and its PIN): the account keeps its own (bug hunt 2026-11-10)
  if(/BAD_PASSWORD/.test(m))return t('errCurPwd');
  if(/EMAIL_TAKEN/.test(m))return t('errEmailExists');
  if(/BAD_EMAIL/.test(m))return t('errEmailBad');
  if(/BAD_PHOTO/.test(m))return t('setPhotoErr');
  if(/BAD_NAME/.test(m))return t('setNameErr');
  return t('errConnection');
}
function _setInitials(n){return String(n||'').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'·';}
// ── Settings: your own rider account (staff_link_rider proves it with the rider sign-in) ──
function _jvMy(){return S._jvMy||(S._jvMy={st:'new',acct:null});}
function _jvMyLoad(){
  const M=_jvMy();if(M.st==='busy'||!sb)return;M.st='busy';
  sb.rpc('staff_my_rider').then(r=>{M.at=Date.now();M.st=r&&r.error?(_rpcAbsent(r.error)?'none':'err'):'ok';const d=r&&!r.error?r.data:null;M.acct=d&&typeof d==='object'&&!Array.isArray(d)&&d.id?d:null;_jvMyPaint();},()=>{M.st='err';_jvMyPaint();});
}
function _jvMyPaint(){const b=document.getElementById('jv-my-box');if(b)b.innerHTML=_jvMyHtml();}
// A read that failed is asked again by its button and whenever Settings is drawn again; a linked account's hours are
// read again after five minutes (full review 2026-12-22, app49-3: the card stayed on Connection error until a reload).
function _jvMyAgain(){const M=_jvMy();if(M.st==='err'){M.st='new';_jvMyPaint();}}
function _jvMyStale(){const M=_jvMy();if(M.st==='err'||(M.st==='ok'&&M.acct&&Date.now()-(M.at||0)>300000))M.st='new';}
function _jvMyHtml(){
  const M=_jvMy();
  if(M.st==='new'){setTimeout(_jvMyLoad,0);return _ldg();}
  if(M.st==='busy')return _ldg();
  if(M.st==='none')return`<div class="tm-note">${t('dbPending')}</div>`;
  if(M.st==='err')return _loadErr(esc(t('errConnection')),_on('_jvMyAgain'));
  if(M.acct)return`<div class="set-k">${t('jvLinked')}</div><div class="set-v"><bdi>${esc(M.acct.name||'')}</bdi></div>
    <div class="set-hint">${esc(t('jvMyHours').replace('{0}',String(Math.round((Number(M.acct.hours)||0)*100)/100)))}</div>
    <button type="button" class="btn-secondary" id="jv-unlink" data-on-click="${_on('_jvMyUnlink')}">${t('jvUnlink')}</button>`;
  return`<div class="set-hint">${t('jvNotLinked')}</div>
    <div class="form-group"><label for="jv-id">${t('jvLoginId')}</label><input id="jv-id" type="text" autocomplete="username" dir="ltr" maxlength="120"></div>
    <div class="form-group"><label for="jv-pwd">${t('jvLoginPwd')}</label><input id="jv-pwd" type="password" ${PW_AT} autocomplete="current-password"></div>
    <div id="jv-err" class="set-err" role="alert"></div>
    <button type="button" class="btn-primary" id="jv-link" data-on-click="${_on('_jvMyLink')}">${t('jvLinkBtn')}</button>`;
}
async function _jvMyLink(){
  const M=_jvMy(),i=document.getElementById('jv-id'),w=document.getElementById('jv-pwd'),e=document.getElementById('jv-err');
  const id=String((i&&i.value)||'').trim(),pwd=String((w&&w.value)||'');
  const say=m=>{if(e)e.textContent=m;};
  if(!id){_fieldErr(i,t('errFieldRequired'));i?.focus();return;}
  if(!pwd){_fieldErr(w,t('errFieldRequired'));w?.focus();return;}
  if(M.linking)return;M.linking=true;say('');
  let r;try{r=await sb.rpc('staff_link_rider',{p_identifier:id,p_pwd:pwd});}finally{M.linking=false;}
  if(r&&r.error){say(/LOCKED/.test(r.error.message||'')?t('jvLocked'):t('errConnection'));return;}
  const d=r&&r.data||{};
  if(!d.ok){say(t(d.error==='RIDER_TAKEN'?'jvTaken':'jvBadLogin'));if(w)w.value='';w?.focus();return;}
  logAction(t('jvLinkedLog').replace('{0}',d.name||''));toast(t('jvLinkedLog').replace('{0}',d.name||''));
  M.st='new';_jvMyPaint();
}
async function _jvMyUnlink(){
  if(!await askConfirm({title:t('jvUnlink'),body:esc((_jvMy().acct||{}).name||''),confirmLabel:t('jvUnlink'),confirmClass:'btn-red'}))return;
  const r=await sb.rpc('staff_unlink_rider');if(_writeErr(r,'rider unlink'))return;
  logAction(t('jvUnlinked'));toast(t('jvUnlinked'));const M=_jvMy();M.st='ok';M.acct=null;_jvMyPaint();
}

// Settings > My access (Team round A, 2026-12-18): what this account may open and change, its limits, its access hours
// and its next shift on the rota. The hours come through _axhCall so this page does not carry the access-hours code.
function _tmxNextShift(){
  const now=Date.now(),n=(Array.isArray(S._myRota)?S._myRota:[]).filter(x=>x&&Date.parse(x.ends_at||x.starts_at)>now).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at))[0];
  if(!n||!Date.parse(n.starts_at))return'';
  let end='';try{end=n.ends_at?_dtf(_locale(),{timeZone:KSA_TZ,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(n.ends_at)):'';}catch(_){}
  return fmtStamp(n.starts_at)+(end?'–'+end:'')+(n.role?' · '+n.role:'');
}
function _tmxMyHtml(){
  const r=S.staffRole||'frontdesk',row=(k,v,ltr)=>`<div><dt>${esc(t(k))}</dt><dd${ltr?' dir="ltr"':''}>${esc(v)}</dd></div>`;
  let body;
  if(r==='admin')body=`<p class="tmx-my-adm">${esc(t('tmxMyAdmin'))}</p>`;
  else{
    const V=S._myView,E=S._myEdit,sees=_roleTabs(r).filter(k=>Array.isArray(V)?V.includes(k):k!=='satride'),ch=r==='owner'?[]:sees.filter(k=>!Array.isArray(E)||E.includes(k));
    const nm=l=>l.length?l.map(_sectionName).join(', '):t('tmCanNone'),c=S._myCaps;
    const off=[['export','capExport'],['costs','capCosts'],['refund','capRefund'],['undo','capUndo'],['pii','capPii']].filter(([k])=>{const v=c&&typeof c==='object'?c[CAP_KEY[k]]:undefined;return!(typeof v==='boolean'?v:!!CAP_DEF[k]);}).map(([,l])=>t(l));
    const hrs=_axhCall('Summary',S._myHours||null),nx=_tmxNextShift();
    body=`<dl class="tmx-dl">${row('tmInviteRole',_roleLabel(r,!!S._piiMin))}${row('tmCanSees',nm(sees))}${row('tmCanChanges',nm(ch))}${row('tmCanLimits',off.length?off.join(', '):t('tmCanNoLimit'))}${hrs!=null?row('axhRowLbl',hrs,true):''}${nx?row('tmxNextShift',nx):''}</dl>`;
  }
  return`<section class="form-section set-card tmx-my" aria-labelledby="set-h-my"><h2 class="form-title" id="set-h-my">${t('tmxMyTitle')}</h2>${body}${_deskTabOk('queue')?`<button type="button" class="btn-secondary" aria-haspopup="dialog" data-on-click="${_on('_prcOpen')}">${esc(t('prcTitle'))}</button>`:''}</section>`;
}
// ── The work check-in's pop-up (2026-12-24; the bar's button and the state are the core's _pckBtn / _pckBoot) ──
// Check in and Check out each read the device's position once and hand it to the server, which measures the distance to
// the place's point and answers with a word (far, with the metres) or the stretch. The minutes shown run on the
// server's clock and count as it counts: whole minutes, every started hour a full one. Undo is for a mistaken tap, in
// the first minutes only (the server's limit, undo_s). Hours only, never money: pay is the admins' page.
function _pckW(){return S._pckW||(S._pckW={on:false,busy:'',err:'',msg:''});}
function _pckOpen(){
  const W=_pckW();W.on=true;W.err='';W.msg='';W.hint=false;
  let m=document.getElementById('pck-modal');if(!m){m=document.createElement('div');m.id='pck-modal';document.body.appendChild(m);}
  m.style.display='block';_pckPaint();_pckBoot(null,true);
  if(!W.iv)W.iv=setInterval(_pckTick,20000);
}
// the minutes run on without a redraw (the focused button stays where it is); Undo goes when its minutes are over
function _pckCount(o,now){
  const min=Math.max(0,Math.floor((now-Date.parse(o.from))/60000)),all=Math.max(0,Math.floor((now-Date.parse(o.in))/60000));
  return Date.parse(o.from)>now?t('pckFrom').replace('{0}',_ksaHm(o.from)):t('pckCounts').replace('{0}',_pckDur(all)).replace('{1}',_pckH(min>0?Math.ceil(min/60):0));
}
function _pckTick(){
  const W=S._pckW,M=S._pck,o=M&&M.open;if(!W||!W.on||W.busy||!o)return;
  const now=Date.now()+(M._off||0),c=document.getElementById('pck-count'),u=document.getElementById('pck-undo');
  if(c)c.textContent=_pckCount(o,now);
  if(u&&now-Date.parse(o.in)>=(Number(M.undo_s)||600)*1000)u.remove();
}
function _pckClose(){
  const W=_pckW();W.on=false;if(W.iv){clearInterval(W.iv);W.iv=0;}
  const m=document.getElementById('pck-modal');if(m){m.style.display='none';m.innerHTML='';}
}
function _pckBg(event,el){if(event.target===el&&!_pckW().busy)_pckClose();}
function _pckH(n){return t('ptHoursN').replace('{0}',String(Math.round((Number(n)||0)*100)/100));}
function _pckDur(min){const h=Math.floor(min/60),m=min%60;return[h?_pckH(h):'',m||!h?t('durM').replace('{0}',String(m)):''].filter(Boolean).join(' ');}
function _pckFar(d){const n=Number(d.d)||0,pl=d.place||((S._pck||{}).place||{}).name||'';return t('pckErrFar').replace('{0}',n>=1000?t('runKm').replace('{0}',String(Math.round(n/100)/10)):t('vlMeters').replace('{0}',String(Math.round(n)))).replace('{1}',pl).replace('{2}',String(d.r||''));}
function _pckErr(d){
  const e=d&&d.error,pl=(d&&d.place)||((S._pck||{}).place||{}).name||'';
  return e==='far'?_pckFar(d):e==='location'?t('pckErrLoc'):e==='no_point'?t('pckErrNoPoint').replace('{0}',pl):e==='no_place'||e==='not_listed'?t('pckErrNoPlace'):e==='stale'?t('pckErrStale'):e==='late'?t('pckErrLate'):t('errConnection');
}
// the device's position, asked once: {c: coords} or {err: 'denied' | 'loc'}
function _pckPos(){
  return new Promise(res=>{
    if(!navigator.geolocation){res({err:'loc'});return;}
    try{navigator.geolocation.getCurrentPosition(p=>res(p&&p.coords?{c:p.coords}:{err:'loc'}),e=>res({err:e&&e.code===1?'denied':'loc'}),{enableHighAccuracy:true,timeout:20000,maximumAge:15000});}catch(_){res({err:'loc'});}
  });
}
async function _pckGo(out){
  const W=_pckW();if(W.busy)return;
  W.busy=out?'out':'in';W.err='';W.msg='';W.hint=false;_pckPaint();
  const p=await _pckPos();
  if(p.err){W.busy='';W.err=t(p.err==='denied'?'pckErrDenied':'pckErrLoc');W.hint=!!out;_pckPaint();return;}
  let r;try{r=await sb.rpc(out?'staff_clock_out':'staff_clock_in',{p_lat:p.c.latitude,p_lng:p.c.longitude,p_acc:Number.isFinite(p.c.accuracy)?p.c.accuracy:null});}catch(e){r={error:e};}
  W.busy='';
  if(_writeErr(r,'work check-in')){_pckPaint();return;}
  const d=(r&&r.data)||{};
  // a check-out refused for the place or the position: someone who has left is told who can close it; nothing open says nothing
  if(!d.ok){W.err=d.error==='none'?'':_pckErr(d);W.hint=!!out&&(d.error==='far'||d.error==='location');await _pckBoot(null,true);_pckPaint();return;}
  if(out){
    W.msg=Number(d.h)>0?t(d.pending?'pckOutPend':'pckOutDone').replace('{0}',_pckH(d.h)):t('pckOutZero');
    logAction(`${t('pckBtnOut')} · ${_ksaHm(d.in)}–${_ksaHm(d.out)} · ${_pckH(d.h)}`);
  }else if(!d.noop)logAction(`${t('pckBtnIn')} · ${d.place||''} · ${_ksaHm(d.in)}`);
  toast(out?W.msg:t('pckSince').replace('{0}',_ksaHm(d.in)));
  await _pckBoot(null,true);_pckPaint();
}
async function _pckUndo(){
  const W=_pckW();if(W.busy)return;W.busy='undo';W.err='';W.msg='';W.hint=false;_pckPaint();
  let r;try{r=await sb.rpc('staff_clock_undo');}catch(e){r={error:e};}
  W.busy='';
  if(_writeErr(r,'work check-in undo')){_pckPaint();return;}
  const d=(r&&r.data)||{};
  if(!d.ok&&d.error!=='none')W.err=_pckErr(d);else logAction(t('pckUndo'));
  await _pckBoot(null,true);_pckPaint();
}
// To Settings > My rider account, where a part-timer links the account the points are redeemed on.
function _pckLink(){_pckClose();setStaffTab('settings');setSettingsView('account');const s=document.querySelector('#tab-settings .jv-my');if(s)s.scrollIntoView({block:'start'});}
function _pckPaint(){
  const W=_pckW(),m=document.getElementById('pck-modal');if(!W.on||!m)return;
  const M=S._pck||{},pl=M.place,o=M.open,now=Date.now()+(M._off||0),rows=Array.isArray(M.rows)?M.rows:[];
  const go=(out,l)=>`<button type="button" class="btn-primary pck-go" id="pck-go"${W.busy?' disabled':''} data-on-click="${_on('_pckGo',out)}">${esc(W.busy===(out?'out':'in')?t('pckLocating'):l)}</button>`;
  let main;
  if(!S._pck)main=_ldg();
  else if(o){
    main=`<div class="pck-state on"><strong>${esc(t('pckSince').replace('{0}',_ksaHm(o.in)))}</strong><span><bdi>${esc(o.place||'')}</bdi></span></div>
      <p class="pck-count" id="pck-count">${esc(_pckCount(o,now))}</p>
      ${go(true,t('pckBtnOut'))}
      ${now-Date.parse(o.in)<(Number(M.undo_s)||600)*1000?`<button type="button" class="btn-secondary pck-undo" id="pck-undo"${W.busy?' disabled':''} data-on-click="${_on('_pckUndo')}">${esc(t('pckUndo'))}</button>`:''}`;
  }else if(!pl||!pl.on)main=`<p class="pck-note" id="pck-note">${esc(pl?t('pckErrNoPoint').replace('{0}',pl.name||''):t('pckErrNoPlace'))}</p>`;
  else main=`<div class="pck-state"><strong><bdi>${esc(pl.name||'')}</bdi></strong></div>${go(false,t('pckBtnIn'))}`;
  const ym=_ksaYmd(now).slice(0,7),month=rows.filter(x=>x.out&&_ksaYmd(x.in).slice(0,7)===ym).reduce((n,x)=>n+(Number(x.h)||0),0);
  const list=rows.length?`<div class="pck-h">${esc(t('pckMonth').replace('{0}',_pckH(month)))}</div><ul class="pck-rows">${rows.slice(0,12).map(x=>`<li><span>${esc(shortDate(_ksaYmd(x.in)))} · <bdi dir="ltr">${_ksaHm(x.in)}${x.out?'–'+_ksaHm(x.out):''}</bdi></span>${x.out?`<b>${esc(_pckH(x.h))}</b>`:`<em>${esc(t('pckOpenRow'))}</em>`}</li>`).join('')}</ul>`:'';
  // the work points (2026-12-30): how far the next discount is; with no rider account linked there is nowhere to redeem
  const wp=M.wp,wpH=wp&&Array.isArray(wp.levels)?`<div class="pck-wp"><div class="pck-h">${esc(t('wpTitle'))}</div>${_wpBar(wp.points,wp.levels)}${wp.linked||S._piiMin||document.getElementById('axh-lock')?'':`<button type="button" class="btn-secondary" id="pck-link" data-on-click="${_on('_pckLink')}">${esc(t('jvLinkBtn'))}</button>`}</div>`:'';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_pckBg',_EV,_EL)}"><div class="confirm-box pck-box" role="dialog" aria-modal="true" aria-labelledby="pck-title">
    <div class="chrome-dh10"><div class="chrome-dt" id="pck-title">${esc(t('pckTitle'))}</div>
      <button type="button" data-on-click="${_on('_pckClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="pck-body">${main}
      <div class="pck-err" id="pck-err" role="alert">${esc(W.err||'')}</div>
      ${W.hint&&W.err?`<div class="pck-hint" id="pck-hint">${esc(t('pckLeftHint'))}</div>`:''}
      ${W.msg?`<div class="pck-msg" id="pck-msg" role="status">${esc(W.msg)}</div>`:''}
      ${wpH}${list}</div></div></div>`;
}
function renderSettings(){
  const el=document.getElementById('tab-settings');if(!el)return;
  _jvMyStale();_acsRead();
  if(S.view==='staff'&&S.staffTab==='settings')_pushNav(); // the address follows the page (/settings, /settings/business, /settings/pricing)
  const sv=(_simpleOn()&&S.setView!=='down')||(S.setView==='places'&&!_plCan())||(S.setView==='personal'&&!_pdrCan())||(S.setView==='shown'&&!_shwCan())||(S.setView==='companies'&&!_cpyCan())||(['errors','renewals'].includes(S.setView)&&!isAdmin())?'account':(S.setView||'account'); // the simple phone view: the account page, and what to do when the site is down
  if(sv==='personal'){el.innerHTML=`<h1 class="page-title">${t('tabSettings')}</h1><div class="page-sub">${t('pdrSub')}</div>${_setTabs(sv)}<div id="pdr-box"></div>`;_pdrFill();return;}
  if(sv!=='account'){el.innerHTML=`<h1 class="page-title">${t('tabSettings')}</h1>${sv==='companies'?'':`<div class="page-sub">${t(sv==='shown'?'shwSub':sv==='links'?'lnkSub':sv==='places'?'plPageSub':sv==='pricing'?'prPageSub':sv==='down'?'dwnSub':sv==='errors'?'erpSub':sv==='renewals'?'rnwSub':'bizPageSub')}</div>`}${_setTabs(sv)}${sv==='shown'?_shwHtml():sv==='links'?_lnkHtml():sv==='companies'?_cpySetHtml():sv==='places'?_plSetHtml():sv==='pricing'?_prHtml():sv==='down'?_downHtml():sv==='errors'?_opsW('_erp'+'Html')||skeletonList():sv==='renewals'?_opsW('_rwl'+'Html')||skeletonList():_bizHtml()}`;return;}
  const st=_set(),adm=isAdmin(),off=_ntOff();
  if(st.email===null){st.email='';try{sb.auth.getSession().then(({data})=>{st.email=(data&&data.session&&data.session.user&&data.session.user.email)||'';const v=document.getElementById('set-email-now');if(v)v.textContent=st.email;},()=>{});}catch(_){}}
  const name=S._meName||_opName()||'',ph=S._mePhoto;
  const kinds=[...NT_KINDS,...NT_KINDS_OFF].filter(([k,,sec])=>_deskTabOk(sec)&&(!['incopen','acsidle','acsrev','seeing','renew','slowpage'].includes(k)||isAdmin())),inG=NT_GROUPS.map(g=>g[1]).join(' ').split(' ');
  el.innerHTML=`<h1 class="page-title">${t('tabSettings')}</h1><div class="page-sub">${t('setSub')}</div>${_setTabs('account')}
    <div class="set-grid">
      <section class="form-section set-card" aria-labelledby="set-h-prof"><h2 class="form-title" id="set-h-prof">${t('setProfile')}</h2>
        <div class="set-photo-row">
          <span class="set-avatar" aria-hidden="true">${ph?`<img src="${esc(ph)}" alt="">`:esc(_setInitials(name))}</span>
          <div class="set-photo-btns">
            <label class="btn-sm btn-secondary set-file">${t(ph?'setPhotoChange':'setPhotoAdd')}<input type="file" accept="image/*" id="set-photo-in" class="set-file-in" data-on-change="${_on('_setPhotoPick',_EL)}"></label>
            ${ph?`<button type="button" class="btn-sm btn-muted" id="set-photo-rm" data-on-click="${_on('_setPhotoRemove')}">${t('setPhotoRemove')}</button>`:''}
          </div>
        </div>
        <div class="form-group"><label for="set-name">${t('setName')}</label><input id="set-name" type="text" maxlength="40" autocomplete="name" value="${esc(name)}"></div>
        <div id="set-name-err" class="set-err" role="alert"></div>
        <button type="button" class="btn-primary" id="set-name-save" data-on-click="${_on('_setNameSave')}">${t('setNameSave')}</button>
      </section>
      <section class="form-section set-card" aria-labelledby="set-h-sign"><h2 class="form-title" id="set-h-sign">${t('setSignIn')}</h2>
        <div class="set-k">${t('setEmailLbl')}</div><div class="set-v" id="set-email-now" dir="ltr">${esc(st.email||'')}</div>
        <div class="form-group"><label for="set-email">${t('setNewEmail')}</label><input id="set-email" type="email" autocomplete="email" dir="ltr"></div>
        <div class="form-group"><label for="set-email-pwd">${t('setCurPwd')}</label><input id="set-email-pwd" type="password" ${PW_AT} autocomplete="current-password"></div>
        <div id="set-email-err" class="set-err" role="alert"></div>
        <button type="button" class="btn-secondary" id="set-email-save" data-on-click="${_on('_setEmailSave')}">${t('setEmailBtn')}</button>
        <hr class="set-hr">
        <div class="form-group"><label for="set-pwd-cur">${t('setCurPwd')}</label><input id="set-pwd-cur" type="password" ${PW_AT} autocomplete="current-password"></div>
        <div class="form-group"><label for="set-pwd-new">${t('setNewPwd')}</label><input id="set-pwd-new" type="password" ${PW_AT} autocomplete="new-password"></div>
        <div class="form-group"><label for="set-pwd-new2">${t('setNewPwd2')}</label><input id="set-pwd-new2" type="password" ${PW_AT} autocomplete="new-password"></div>
        <div class="set-hint">${t('errPasswordOld')}</div>
        <div id="set-pwd-err" class="set-err" role="alert"></div>
        <button type="button" class="btn-secondary" id="set-pwd-save" data-on-click="${_on('_setPwdSave')}">${t('setPwdBtn')}</button>
      </section>
      ${_mfaOffer()?`<section class="form-section set-card" aria-labelledby="set-h-mfa"><h2 class="form-title" id="set-h-mfa">${t('acsTitle')}</h2><div class="ca-sub">${t('acsSub')}</div><div id="set-mfa"></div></section>`:''}
      ${S._dvGone?'':`<section class="form-section set-card" aria-labelledby="set-h-dv"><h2 class="form-title" id="set-h-dv">${t('dvTitle')}</h2><div id="set-dv" class="dv-box"></div></section>`}
${S._piiMin?'':`      <section class="form-section set-card jv-my" aria-labelledby="set-h-jv"><h2 class="form-title" id="set-h-jv">${t('jvMyTitle')}</h2>
        <div class="ca-sub">${t('jvMySub')}</div><div id="jv-my-box">${_jvMyHtml()}</div>
      </section>`}
      ${_tmxMyHtml()}
      ${_atwSetHtml()}
      <section class="form-section set-card" aria-labelledby="set-h-nt"><h2 class="form-title" id="set-h-nt">${t('setNotif')}</h2>
        <div class="ca-sub">${t('setNotifSub')}</div>
        ${NT_GROUPS.map(([g,secs])=>{const ks=kinds.filter(x=>secs?secs.split(' ').includes(x[2]):!inG.includes(x[2]));return ks.length?`<div class="set-togs set-ntg" role="group" aria-label="${esc(t(g))}"><div class="set-ntg-h" aria-hidden="true">${esc(t(g))}</div>${ks.map(([k,l])=>`<label class="set-tog"><input type="checkbox" data-nt-kind="${k}"${off.includes(k)?'':' checked'} data-on-change="${_on('_setNtToggle',k,_P('checked'))}"><span>${t(l)}</span></label>`).join('')}</div>`:'';}).join('')}
      </section>
      <section class="form-section set-card" aria-labelledby="set-h-dev"><h2 class="form-title" id="set-h-dev">${t('setDevice')}</h2>
        <div class="ca-sub">${t('setDeviceSub')}</div>
        <div class="set-togs">
          <label class="set-tog"><input type="checkbox" id="set-simple"${_simplePref()?' checked':''} data-on-change="${_on('_setSimple',_P('checked'))}"><span>${t('setPhoneSimple')}<small class="set-hint">${t('setPhoneHint')}</small></span></label>
          <label class="set-tog"><input type="checkbox" id="set-wake"${_wakePref()?' checked':''} data-on-change="${_on('_setDevPref','cq_wake',_P('checked'))}"><span>${t('setWake')}</span></label>
          <label class="set-tog"><input type="checkbox" id="set-sound"${_scanMute?'':' checked'} data-on-change="${_on('toggleScanMute')}"><span>${t('scanSoundBtn')}</span></label>
        </div>
        <div class="form-group"><label for="set-lane">${t('scnLane')}</label><select id="set-lane" data-on-change="${_on('_scnLaneSet',_P('value'))}"><option value="">${t('scnHHelp')}</option><option value="x"${_scnLaneX()?' selected':''}>${t('scnLaneX')}</option></select><small class="set-hint">${t('scnLaneHint')}</small></div>
        <div class="form-group set-desk-no"><label for="set-desk-no">${t('qclDeskNo')}</label><select id="set-desk-no" data-on-change="${_on('_qclDeskSet',_P('value'))}">${[1,2,3,4,5,6,7,8,9].map(n=>`<option value="${n}"${n===_qclDesk()?' selected':''}>${n}</option>`).join('')}</select></div>
        <button type="button" class="btn-sm btn-secondary set-scm" id="set-scm" data-on-click="${_on('_scmChkOpen')}">${_artIcon('camera',14)} ${esc(t('scmChkBtn'))}</button>
        ${navigator.storage&&navigator.storage.estimate?`<div class="set-k">${t('setStore')}</div><div class="set-v" id="set-store">${S._devStore||'-'}</div>`:''}
        ${_kioskSetHtml()}
        ${_setLookHtml()}
      </section>
      ${_setMine()}
      ${_simpleOn()?'':_tplSection()}
    </div>`;
  if(_mfaOffer())_mfaCard();
  if(!S._dvGone)_dvCard();
  _setStoreRead();
}
// What the browser answered to _keepStore, and how full it is: a desk device that may lose queued sales can be told apart.
async function _setStoreRead(){
  try{
    const st=navigator.storage;if(!st||!st.estimate)return;
    const [kept,e]=await Promise.all([st.persisted?st.persisted():false,st.estimate()]);
    const mb=n=>{n=Number(n)||0;return n<1048576e2?(n/1048576).toFixed(1)+' MB':n<1073741824?Math.round(n/1048576)+' MB':(n/1073741824).toFixed(1)+' GB';};
    S._devStore=esc(t(kept?'setStoreKept':'setStoreNot').replace('{0}',`\u2066${mb(e.usage)} / ${mb(e.quota)}\u2069`));
    const el=document.getElementById('set-store');if(el)el.innerHTML=S._devStore;
  }catch(_){}
}
// The second step is offered to the accounts that hold the most (admins, managers, the owner), never to the desk's shared ones.
// ── Settings > Companies (2026-12-30): what Petromin has, for any company ────────────────────────────────────────────────
// A company's name, logo, price per employee, nights, its own link (/#co=) and its month's bill. Admins write it, the Owner reads
// it, nobody else sees a price. Petromin, Petrolube and Dukan keep their own registration (Riders) and are not listed here.
function _cpyCan(){return !_simpleOn()&&(isAdmin()||S.staffRole==='owner');}
async function _cpyLoad(){
  S._cpySt='wait';let r;try{r=await sb.rpc('staff_companies');}catch(e){r={error:e};}
  S._cpySt=r.error?_rpcAbsent(r.error)?'no':'err':'ok';if(!r.error)S._cpyL=r.data||[];
  if(S.staffTab==='settings'&&S.setView==='companies'&&!S._cpyEd)renderSettings();
}
const _cpyNights=()=>_plComing().filter(s=>_rideKind(s)==='jcc'&&!s.draft&&['open','full'].includes(s.status));
const _cpyNight=s=>[dayLabel(s.day),shortDate(s.session_date||s.id),sessionTime(s)].join(' · ');
function _cpySetHtml(){
  if(!S._cpySt)_cpyLoad();
  if(S._cpySt==='no'||S._cpySt==='err')return`<div class="set-hint" role="status">${t(S._cpySt==='no'?'dbPending':'errConnection')}</div>`;
  if(S._cpySt!=='ok'&&!S._cpyL)return skeletonList();
  return`<div class="pl-set">${isAdmin()?`<button type="button" class="btn-primary" id="cpy-add" data-on-click="${_on('_cpyEdit','')}">${t('cpyAdd')}</button>`:''}
    <div class="pl-list">${(S._cpyL||[]).map(c=>`<div class="pl-row cpy-row" data-cpy="${esc(c.id)}">
      <span class="pl-row-ph">${_safeUrl(c.logo)?`<img src="${esc(_safeUrl(c.logo))}" alt="" loading="lazy" decoding="async">`:_cuIc('briefcase',20)}</span>
      <span class="pl-row-t"><strong><bdi>${esc(c.name)}</bdi></strong><small>${[_money(c.price),t(c.all_nights?'cpyAll':'cpyPick')+(c.all_nights?'':': '+c.nights.length),c.open?'':t('cpyShut')].filter(Boolean).join(' · ')}</small></span>
      <span class="cpy-acts">${isAdmin()?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_cpyEdit',c.id)}">${t('editBtn')}</button>`:''}<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_cpyCopy','co',c.key)}">${t('refCopy')}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_cpyBill',c.id)}">${t('cpyBill')}</button></span></div>`).join('')||_emptyState(t('cpyNone'))}</div></div>`;
}
function _cpyEdit(id){
  if(!isAdmin())return;const c=(S._cpyL||[]).find(x=>x.id===id)||{open:true,nights:[]};
  S._cpyEd={id,name:c.name||'',name_ar:c.name_ar||'',logo:c.logo||'',price:c.price==null?'':String(c.price),all:!!c.all_nights,nights:(c.nights||[]).slice(),open:c.open,busy:false,up:false,err:null};
  _cpyEdRender();const f=document.getElementById('cpy-name');if(f&&!id)f.focus();
}
function _cpyEdClose(){if(S._cpyEd&&S._cpyEd.busy)return;S._cpyEd=null;closeConfirm();if(S.setView==='companies')renderSettings();}
function _cpyEdSet(k,v){if(S._cpyEd)S._cpyEd[k]=v;}
function _cpyEdAll(on){if(S._cpyEd){S._cpyEd.all=on;_cpyEdRender();const f=document.getElementById(on?'cpy-all':'cpy-pick');if(f)f.focus();}}
function _cpyEdNight(sid,on){const E=S._cpyEd;if(E)E.nights=on?[...new Set([...E.nights,sid])]:E.nights.filter(x=>x!==sid);}
function _cpyEdRender(){
  const E=S._cpyEd,host=document.getElementById('confirm-modal');if(!E||!host)return;
  const top=(host.querySelector('.pl-ed')||{}).scrollTop||0,dis=E.busy||E.up?' disabled':'';
  const er=k=>E.err&&E.err[0]===k?`<div class="field-err" id="cpy-${k}-err" role="alert">${esc(t(E.err[1]))}</div>`:'',bad=k=>E.err&&E.err[0]===k?` aria-invalid="true" aria-describedby="cpy-${k}-err"`:'';
  const fld=(k,l,x)=>`<div class="form-group"><label for="cpy-${k}">${t(l)}</label><input type="text" id="cpy-${k}" maxlength="80" autocomplete="off" value="${esc(E[k])}"${x||''}${bad(k)} data-on-input="${_on('_cpyEdSet',k,_P('value'))}">${er(k)}</div>`;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop"><div class="modal-box ca-msg-box pl-ed" role="dialog" aria-modal="true" aria-labelledby="cpy-ed-t">
      <div class="ca-msg-head"><div class="modal-title cmy-m0" id="cpy-ed-t">${E.id?esc(E.name):t('cpyAdd')}</div><button type="button" class="ca-x x-close" data-on-click="${_on('_cpyEdClose')}" aria-label="${t('closeBtn')}">&times;</button></div>
      <div class="pl-two">${fld('name','ridersCompany')}${fld('name_ar','cpyNameAr',' dir="rtl" lang="ar"')}</div>
      <div class="pl-two">${fld('price','cpyPrice',' data-num inputmode="decimal" dir="ltr"')}
        <div class="form-group"><div class="pl-lbl" id="cpy-lg">${t('cpyLogo')}</div><div class="pl-ph-fld cpy-lgf">${_safeUrl(E.logo)?`<img src="${esc(_safeUrl(E.logo))}" alt="${esc(t('cpyLogo'))}">`:''}<button type="button" class="btn-sm btn-secondary" aria-describedby="cpy-lg"${dis} data-on-click="${_on('_cpyLogo')}">${t(E.up?'webEdUploading':E.logo?'pmInvReplace':'plPhotoAdd')}</button>${E.logo&&!E.up?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_cpyLogoOff')}">${t('pmInvRemove')}</button>`:''}</div>${er('logo')}</div></div>
      <fieldset class="pl-kinds"><legend class="pl-lbl">${t('cpyNights')}</legend>${[['cpy-all',true,'cpyAll'],['cpy-pick',false,'cpyPick']].map(([i,v,l])=>`<label for="${i}"><input type="radio" name="cpy-n" id="${i}"${E.all===v?' checked':''} data-on-change="${_on('_cpyEdAll',v)}"> <span>${t(l)}</span></label>`).join('')}</fieldset>
      ${E.all?'':`<fieldset class="pl-kinds cpy-nights"><legend class="sr-only">${t('cpyPick')}</legend>${_cpyNights().map(s=>`<label><input type="checkbox"${E.nights.includes(s.id)?' checked':''} data-on-change="${_on('_cpyEdNight',s.id,_P('checked'))}"> <span>${esc(_cpyNight(s))}</span></label>`).join('')||`<span>${t('noSessionsYet')}</span>`}</fieldset>`}
      <label class="ss-tog" for="cpy-open"><input type="checkbox" id="cpy-open"${E.open?' checked':''} data-on-change="${_on('_cpyEdSet','open',_P('checked'))}"><span>${t('cpyWorks')}</span></label>
      <div class="ca-actions"><button type="button" class="btn-primary" id="cpy-save"${dis} data-on-click="${_on('_cpyEdSave')}">${t('saveBtn')}</button><button type="button" class="btn-secondary"${E.busy?' disabled':''} data-on-click="${_on('_cpyEdClose')}">${t('cancelBtn')}</button></div></div></div>`;
  const b=host.querySelector('.pl-ed');if(b)b.scrollTop=top;
}
function _cpyLogoOff(){if(S._cpyEd){S._cpyEd.logo='';_cpyEdRender();}}
function _cpyLogo(){
  const i=document.createElement('input');i.type='file';i.accept='image/jpeg,image/png,image/webp';
  i.onchange=async()=>{
    const f=i.files&&i.files[0],E=S._cpyEd;if(!f||!E||E.up)return;E.up=true;E.err=null;_cpyEdRender();
    let b=null;try{b=await _plShrink(f);}catch(e){E.err=['logo','webEdUploadType'];}
    if(b)try{const path='p/company-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'.jpg',{error}=await sb.storage.from('photos').upload(path,b,{contentType:'image/jpeg',upsert:false,cacheControl:'31536000'});if(error)throw error;
      E.logo=sb.storage.from('photos').getPublicUrl(path).data.publicUrl;}catch(e){E.err=['logo','webEdUploadErr'];}
    E.up=false;if(S._cpyEd===E)_cpyEdRender();
  };i.click();
}
async function _cpyEdSave(){
  const E=S._cpyEd;if(!E||E.busy||E.up)return;
  const nm=String(E.name).replace(/\s+/g,' ').trim(),pr=_asciiDigits(E.price).replace(/,/g,'').trim();
  E.err=nm.length<2?['name','errFieldRequired']:!/^\d{1,4}(\.\d{1,2})?$/.test(pr)||Number(pr)>5000?['price','cpyErrPrice']:null;
  const show=()=>{E.busy=false;if(S._cpyEd!==E)return;_cpyEdRender();const f=E.err&&document.getElementById('cpy-'+E.err[0]);if(f)f.focus();};
  if(E.err)return show();
  E.busy=true;_cpyEdRender();
  let r;try{r=await sb.rpc('staff_company_save',{p:{id:E.id||null,name:nm,name_ar:E.name_ar,logo:E.logo||null,price:pr,all_nights:E.all,nights:E.nights,open:E.open}});}catch(e){r={error:e};}
  if(_writeErr(r,'company')){show();return;}
  if(!r.data||!r.data.ok){const k=(r.data||{}).error;if(k==='price')E.err=['price','cpyErrPrice'];else if(k==='taken'||k==='name')E.err=['name',k==='taken'?'cpyTaken':'errFieldRequired'];else toast(t('errWriteValue'),'error');show();return;}
  logAction(`${t('cpyTab')}: ${nm}`);S._cpyEd=null;closeConfirm();_cpyLoad();
}
async function _cpyCopy(h,key){const u=CA_SITE+'/#'+h+'='+key;try{await navigator.clipboard.writeText(u);toast(t('ssLinkCopied'),'success');}catch(_){toast(u,'info');}}
// The month's bill, as the Petromin one prints (Reports): the rides its employees took, at the price each was booked at.
function _cpyBill(id){
  const c=(S._cpyL||[]).find(x=>x.id===id);if(!c)return;
  const m=todayStr().slice(0,7);
  _wsDlg(t('cpyBill'),`<bdi>${esc(c.name)}</bdi>`,`<div class="form-group"><label for="cpy-month">${t('cpyMonth')}</label><input type="month" id="cpy-month" min="2026-12" max="${m}" value="${m}"></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('cancelBtn')}</button><button type="button" class="btn-primary" id="cpy-bill-go" data-on-click="${_on('_cpyBillGo',id)}">${t('openBtn')}</button>`);
}
async function _cpyBillGo(id){
  const c=(S._cpyL||[]).find(x=>x.id===id),m=_wsVal('cpy-month'),b=document.getElementById('cpy-bill-go');if(!c||!b||b.disabled)return;
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(m)){_wsDlgErr('errFieldRequired');return;}
  b.disabled=true;let r;try{[r]=await Promise.all([sb.rpc('staff_company_bill',{p_id:id,p_month:m}),_loadStaffPart('reports')]);}catch(e){r={error:e};}
  if(!document.body.contains(b))return;b.disabled=false;
  const f=globalThis['_rpi'+'BillBody'];
  if(!r||r.error||typeof f!=='function'){_wsDlgErr(r&&r.error&&_rpcAbsent(r.error)?'dbPending':'errConnection');return;}
  if(!((r.data||{}).companies||[]).length){_wsDlgErr('cpyNoBill');return;}
  const mon=_fmtD(new Date(m+'-15T12:00:00Z'),{month:'long',year:'numeric',timeZone:'UTC'});
  closeConfirm();if(!_openReport(_reportShell({rid:'monthbill',kind:t('cpyBill'),title:esc(c.name)+' · '+esc(mon),body:f({data:r.data}),maxWidth:'900px'}),940,800))toast(t('repPopupBlocked'),'info');
}
function _mfaOffer(){return S._mfaNeed!==undefined&&['admin','manager','owner'].includes(S.staffRole);}
// ── Settings > Business and > Pricing (2026-10-09) ──────────────────────────────────────────────
// Every staffer reads them; admins change them. Each card saves its own fields through
// staff_set_biz (_bizSave), which merges them into staff_options 'biz', logs the change and keeps
// the public copy. A field left empty goes back to the built-in value (shown as its placeholder).
function _pdrCan(){return isAdmin()||S.staffRole==='owner';} // Personal data (2026-12-31): admins, and the Owner to read
function _setTabs(v){
  const b=(k,l)=>`<button type="button" class="filter-pill${v===k?' active':''}" aria-pressed="${v===k}" data-set-view="${k}" data-on-click="${_on('setSettingsView',k)}">${t(l)}</button>`;
  return`<div class="filter-row set-views">${b('account','setTabAccount')}${b('business','setTabBusiness')}${b('pricing','setTabPricing')}${_plCan()?b('places','setTabPlaces'):''}${_pdrCan()?b('personal','pdrTab'):''}${_shwCan()?b('shown','setTabShown'):''}${b('links','setTabLinks')}${_cpyCan()?b('companies','cpyTab'):''}${isAdmin()?b('renewals','setTabRenewals')+b('errors','setTabErrors'):''}${b('down','setTabDown')}</div>`;
}
// ── Settings > Places (cards 28 and 60, 2026-12-27): admins and who edits sessions ──────────────────────────────────────
// One row per place: its name in both languages, the pin, where to park, a photo from the side a first-timer arrives, a note and
// what is there. Riders see only what is filled in. A place is given to coming sessions by kind here, or one by one on their form.
const PL_TICKS=['toilets','prayer','water','changing','showers','lockers','parking','seats','stepfree','firstaid'];
function _plCan(){return S.staffRole!=='volunteer'&&_deskTabOk('sessions')&&_editOk('sessions');}
function _plComing(){const d=todayStr();return allSessions().filter(s=>s.status!=='deleted'&&!s.cancelled_at&&!_isBlood(s)&&String(s.session_date||s.id).slice(0,10)>=d);}
function _plSetHtml(){
  _plStaffLoad();
  if(S._plSt==='no'||S._plSt==='err')return`<div class="set-hint" role="status">${t(S._plSt==='no'?'dbPending':'errConnection')}</div>`;
  if(S._plSt!=='ok')return skeletonList();
  const c=_plComing(),n=id=>c.filter(s=>_plId(s)===id).length;
  return`<div class="pl-set"><button type="button" class="btn-primary" id="pl-add" data-on-click="${_on('_plEdit','')}">${t('plAdd')}</button>
    <div class="pl-list">${(S.places||[]).map(p=>`<button type="button" class="pl-row" data-pl="${esc(p.id)}" data-on-click="${_on('_plEdit',p.id)}">
      <span class="pl-row-ph">${p.photo?`<img src="${esc(p.photo)}" alt="" loading="lazy" decoding="async">`:_cuIc('pin',20)}</span>
      <span class="pl-row-t"><strong>${esc(_plName(p))}</strong><small>${esc([t('plSessN').replace('{0}',n(p.id)),p.photo?'':t('plNoPhoto'),p.park_url||p.park_lat!=null?'':t('plNoPark'),(p.ticks||[]).length?p.ticks.map(k=>t('plT_'+k)).join(', '):t('plNoTicks')].filter(Boolean).join(' · '))}</small></span></button>`).join('')}</div></div>`;
}
function _plPinTxt(a,b,u){return a!=null&&b!=null?a+', '+b:u||'';}
// A pin as typed: {lat,lng,url}, null when empty, false when it is neither coordinates nor a map link. A link that shows its
// coordinates gives both; untouched coordinates keep the link stored beside them.
function _plPinRead(v,was){
  const x=String(v||'').trim();if(!x)return null;
  const c=_meetCoordParse(x),u=/^https:\/\//i.test(x)?_safeUrl(x):'';
  if(!c)return u&&u===x?{lat:null,lng:null,url:u}:false;
  const same=was&&was.lat===c.lat&&was.lng===c.lng&&was.url;
  return{lat:c.lat,lng:c.lng,url:u&&u===x?u:same?was.url:`https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`};
}
function _plPinOut(v){
  const c=_plPinRead(v);if(c===null)return'';
  if(!c)return esc(t('plPinBad'));
  return c.lat!=null?_esMeetOut(v):`<a href="${esc(c.url)}" target="_blank" rel="noopener">${t('esMeetMap')}</a>`;
}
function _plEdit(id){
  if(!_plCan())return;
  const p=(S.places||[]).find(x=>x.id===id)||{};
  S._plEd={id,was:p,name:p.name||'',name_ar:p.name_ar||'',pin:_plPinTxt(p.lat,p.lng,p.url),park:_plPinTxt(p.park_lat,p.park_lng,p.park_url),note:p.note||'',note_ar:p.note_ar||'',photo:p.photo||'',ticks:(p.ticks||[]).slice(),kinds:{},up:false,busy:false,err:null};
  _plEdRender();const f=document.getElementById('pl-name');if(f&&!id)f.focus();
}
function _plEdClose(){if(S._plEd&&S._plEd.busy)return;S._plEd=null;closeConfirm();}
function _plEdSet(k,v){if(S._plEd){S._plEd[k]=v;if(k==='pin'||k==='park'){const o=document.getElementById('pl-'+k+'-out');if(o)o.innerHTML=_plPinOut(v);}}}
function _plEdTick(k,el){const E=S._plEd;if(!E)return;const on=!E.ticks.includes(k);E.ticks=on?[...E.ticks,k]:E.ticks.filter(x=>x!==k);if(el){el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));}}
function _plEdKind(k,on){if(S._plEd)S._plEd.kinds[k]=!!on;}
function _plKinds(id){
  const m=new Map();_plComing().forEach(s=>{const k=_rideKind(s);if(!m.has(k))m.set(k,{k,nm:_evName({...s,title:null,title_ar:null}),all:[],n:0});const g=m.get(k);g.all.push(s);if(id&&_plId(s)===id)g.n++;});
  return[...m.values()].sort((a,b)=>b.all.length-a.all.length);
}
function _plEdRender(){
  const E=S._plEd,host=document.getElementById('confirm-modal');if(!E||!host)return;
  const top=(host.querySelector('.pl-ed')||{}).scrollTop||0,er=k=>E.err&&E.err[0]===k?`<div class="field-err" id="pl-${k}-err" role="alert">${esc(t(E.err[1]))}</div>`:'',bad=k=>E.err&&E.err[0]===k?` aria-invalid="true" aria-describedby="pl-${k}-err"`:'';
  const fld=(k,l,max,x,hint)=>`<div class="form-group"><label for="pl-${k}">${t(l)}${hint?` <span class="label-hint">${t(hint)}</span>`:''}</label><input type="text" id="pl-${k}" maxlength="${max}" value="${esc(E[k])}"${x||''}${bad(k)} data-on-input="${_on('_plEdSet',k,_P('value'))}">${er(k)}`;
  const txt=(k,l,x)=>`<div class="form-group"><label for="pl-${k}">${t(l)}</label><textarea id="pl-${k}" maxlength="200" rows="2"${x||''} data-on-input="${_on('_plEdSet',k,_P('value'))}">${esc(E[k])}</textarea></div>`;
  const pin=(k,l)=>fld(k,l,2000,' dir="ltr" autocomplete="off" spellcheck="false"','plPinHint')+`<div class="set-hint" id="pl-${k}-out" aria-live="polite">${E.err&&E.err[0]===k?'':_plPinOut(E[k])}</div></div>`;
  const ks=_plKinds(E.id),ar=' dir="rtl" lang="ar"',dis=E.up||E.busy?' disabled':'';
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop">
    <div class="modal-box ca-msg-box pl-ed" role="dialog" aria-modal="true" aria-labelledby="pl-ed-t">
      <div class="ca-msg-head"><div class="modal-title cmy-m0" id="pl-ed-t">${esc(E.id?_plName(E.was):t('plAdd'))}</div>
        <button type="button" class="ca-x x-close" data-on-click="${_on("_plEdClose")}" aria-label="${t('closeBtn')}">&times;</button></div>
      <div class="pl-two">${fld('name','plNameEn',80)}</div>${fld('name_ar','plNameAr',80,ar)}</div></div>
      <div class="pl-two">${pin('pin','plPin')}${pin('park','plParkPin')}</div>
      <div class="pl-two">${txt('note','plNoteEn')}${txt('note_ar','plNoteAr',ar)}</div>
      <div class="form-group"><div class="pl-lbl" id="pl-ph-lbl">${t('colPhoto')} <span class="label-hint">${t('plPhotoHint')}</span></div>
        <div class="pl-ph-fld">${E.photo?`<img src="${esc(E.photo)}" alt="${esc(t('colPhoto'))}" width="120" height="80">`:''}
        <button type="button" class="btn-sm btn-secondary" id="pl-ph-btn" aria-describedby="pl-ph-lbl"${dis} data-on-click="${_on('_plPhPick')}">${esc(t(E.up?'webEdUploading':E.photo?'pmInvReplace':'plPhotoAdd'))}</button>
        ${E.photo&&!E.up?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_plPhOff')}">${esc(t('pmInvRemove'))}</button>`:''}</div>${er('photo')}</div>
      <div class="form-group"><div class="pl-lbl" id="pl-tk-lbl">${t('plTicks')}</div>
        <div class="ns-days-row" role="group" aria-labelledby="pl-tk-lbl">${PL_TICKS.map(k=>`<button type="button" class="toggle-btn${E.ticks.includes(k)?' active':''}" aria-pressed="${E.ticks.includes(k)}" data-pl-tick="${k}" data-on-click="${_on('_plEdTick',k,_EL)}">${t('plT_'+k)}</button>`).join('')}</div></div>
      ${ks.length?`<fieldset class="pl-kinds"><legend class="pl-lbl">${t('plSess')}</legend>${ks.map(g=>{const on=g.k in E.kinds?E.kinds[g.k]:g.n===g.all.length;return`<label><input type="checkbox" data-pl-kind="${esc(g.k)}"${on?' checked':''} data-on-change="${_on('_plEdKind',g.k,_P('checked'))}"> <span>${esc(g.nm)}</span> <small>${esc(t('plKindN').replace('{0}',g.n).replace('{1}',g.all.length))}</small></label>`;}).join('')}</fieldset>`:''}
      <div class="ca-actions">
        <button type="button" class="btn-primary" id="pl-save"${dis} data-on-click="${_on('_plEdSave')}">${t('saveBtn')}</button>
        <button type="button" class="btn-secondary"${E.busy?' disabled':''} data-on-click="${_on('_plEdClose')}">${t('cancelBtn')}</button>
        ${E.id?`<button type="button" class="btn-red pl-del"${dis} data-on-click="${_on('_plEdDel')}">${t('pmInvRemove')}</button>`:''}
      </div>
    </div></div>`;
  const b=host.querySelector('.pl-ed');if(b)b.scrollTop=top;
}
function _plPhPick(){
  const i=document.createElement('input');i.type='file';i.accept='image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif';
  i.onchange=()=>{const f=i.files&&i.files[0];if(f)_plPhUp(f);};i.click();
}
function _plPhOff(){if(S._plEd){S._plEd.photo='';_plEdRender();}}
// A JPEG of at most ~120 KB: riders' phones keep it for the venue.
async function _plShrink(file){
  const im=await createImageBitmap(file);
  for(const[max,q]of[[1200,.8],[1200,.65],[1000,.6],[800,.6],[640,.55],[480,.5]]){
    const k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));
    const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);
    const b=await new Promise(r=>c.toBlob(r,'image/jpeg',q));if(b&&b.size<=122880)return b;
  }
  throw new Error('big');
}
async function _plPhUp(file){
  const E=S._plEd;if(!E||E.up)return;
  E.up=true;E.err=null;_plEdRender();
  let b=null;try{b=await _plShrink(file);}catch(e){E.err=['photo','webEdUploadType'];}
  if(b)try{
    const path='p/place-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'.jpg';
    const{error}=await sb.storage.from('photos').upload(path,b,{contentType:'image/jpeg',upsert:false,cacheControl:'31536000'});if(error)throw error;
    E.photo=sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
  }catch(e){E.err=['photo','webEdUploadErr'];}
  E.up=false;if(S._plEd===E)_plEdRender();
}
async function _plEdSave(){
  const E=S._plEd;if(!E||E.busy||E.up)return;
  const w=E.was,pin=_plPinRead(E.pin,w),park=_plPinRead(E.park,{lat:w.park_lat,lng:w.park_lng,url:w.park_url}),tr=(v,n)=>String(v||'').replace(/\s+/g,' ').trim().slice(0,n)||null;
  E.err=!tr(E.name,80)?['name','errFieldRequired']:!tr(E.name_ar,80)?['name_ar','errFieldRequired']:!pin?['pin',pin===null?'errFieldRequired':'plPinBad']:park===false?['park','plPinBad']:null;
  if(E.err){_plEdRender();const f=document.getElementById('pl-'+E.err[0]);if(f)f.focus();return;}
  const row={name:tr(E.name,80),name_ar:tr(E.name_ar,80),lat:pin.lat,lng:pin.lng,url:pin.url,park_lat:park?park.lat:null,park_lng:park?park.lng:null,park_url:park?park.url:null,photo:E.photo||null,note:tr(E.note,200),note_ar:tr(E.note_ar,200),ticks:PL_TICKS.filter(k=>E.ticks.includes(k))};
  E.busy=true;_plEdRender();
  const stop=()=>{E.busy=false;if(S._plEd===E)_plEdRender();},id=E.id||(E.nid=E.nid||'p-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6));
  let r;try{r=await(E.id?sb.from('places').update(row).eq('id',id).select('*'):sb.from('places').upsert({id,...row}).select('*'));}catch(e){r={error:e};} // a second try after a lost answer writes the same row
  if(_writeErr(r,'place')){stop();return;}
  if(!Array.isArray(r.data)||!r.data.length){toast(t('errWritePerm'),'error');stop();return;}
  S.places=[...(S.places||[]).filter(x=>x.id!==id),r.data[0]].sort((a,b)=>String(a.name).localeCompare(String(b.name)));
  E.id=id;E.was=r.data[0];
  // the kinds ticked or unticked here: those sessions' place, and the meeting point that goes with it
  const ids=new Set(_plComing().filter(s=>_plId(s)===id).map(s=>s.id));let bad=false,kept=0;
  for(const g of _plKinds(id)){
    if(bad||!(g.k in E.kinds))continue;const on=E.kinds[g.k];
    for(const s of g.all){
      if((_plId(s)===id)===on)continue;
      if(on&&!_plMay(s,E.was,w)){kept++;continue;}
      if(await _wr(sb.from('sessions').update({bike_slots:JSON.stringify(_plSlot({...(parseSlots(s.bike_slots)||{})},on?id:'')),..._plPatch(s,on?id:'')}).eq('id',s.id).neq('status','deleted'),'place of a session')){bad=true;break;}
      ids.add(s.id);
    }
  }
  if(ids.size)await _sessReload([...ids]);
  logAction(`${t('setTabPlaces')}: ${row.name}`);
  if(bad){stop();return;}
  if(kept)toast(t('plKept').replace('{0}',kept),'info');
  S._plEd=null;closeConfirm();if(S.staffTab==='settings')renderSettings();
}
async function _plEdDel(){
  const E=S._plEd;if(!E||!E.id||E.busy)return;
  const n=_plComing().filter(s=>_plId(s)===E.id).length;
  if(await askConfirm({title:t('plDelAsk').replace('{0}',_plName(E.was)),body:n?t('plSessN').replace('{0}',n):'',confirmLabel:t('pmInvRemove'),confirmClass:'btn-red'})!==true){S._plEd=E;_plEdRender();return;}
  let r;try{r=await sb.from('places').delete().eq('id',E.id).select('id');}catch(e){r={error:e};}
  if(_writeErr(r,'place')||!(r.data||[]).length){if(!r.error)toast(t('errWritePerm'),'error');_plEdRender();return;}
  S.places=(S.places||[]).filter(x=>x.id!==E.id);S._plEd=null;logAction(`${t('setTabPlaces')}: ${E.was.name} · ${t('pmInvRemove')}`);renderSettings();
}
// An answer that comes after Settings is on screen draws it again, with what was typed meanwhile (2026-12-25: a line typed in the first second was gone).
function _setAgain(){
  const tab=document.getElementById('tab-settings');if(S.staffTab!=='settings'||!tab)return;
  const typed=[...tab.querySelectorAll('input[id],textarea[id]')].filter(x=>x.type!=='file'&&(x.value!==x.defaultValue||x.checked!==x.defaultChecked)).map(x=>[x.id,x.value,x.checked]),a=document.activeElement,at=a&&tab.contains(a)?a.id:'';
  renderSettings();
  typed.forEach(([id,v,c])=>{const x=document.getElementById(id);if(x){x.value=v;x.checked=c;}});
  const f=at&&document.getElementById(at);if(f)f.focus({preventScroll:true});
}
function setSettingsView(v){if(v==='places'&&S._plSt==='ok')S._plSt='';S.setView=['business','pricing','places','personal','shown','links','companies','renewals','errors','down'].includes(v)?v:'account';if(v==='companies'&&!S._cpyEd)S._cpySt='';renderSettings();}
function _bizDefOf(k){
  if(!Object.prototype.hasOwnProperty.call(_BIZ_DEF,k)){try{_bizApplyStaff();}catch(_){}}
  return _BIZ_DEF[k];
}
// [card id, title key, hint key, fields]; a field is [key, label key, kind, extra]
const BIZ_CARDS=[
  ['details','bizCardDetails','bizCardDetailsSub',[['seller_name','bizSellerName','text'],['seller_addr','bizSellerAddr','text'],['vat_no','bizVatNo','vat'],['cr_no','bizCrNo','text'],['vat_pct','bizVatPct','num',[0,50]],['addr','bizAddr','pair'],['hours','bizHours','pair'],['hours_ram','bizHoursRam','pair']]],
  ['limits','bizCardLimits','bizCardLimitsSub',[['sat_riders_per_lead','sr3pBizPerLead','int',[1,100]],['group_ride_max','bizGroupMax','int',[1,20]],['event_seat_max','bizEventMax','int',[1,50]],['jcc_account_cap','bizJccCap','int',[1,50]]]],
  ['times','bizCardTimes','bizCardTimesSub',[['collect_before_min','bizCollect','int',[0,240]],['overdue_ride_min','bizOverdue','int',[15,1440]],['idle_lock_min','bizIdle','int',[5,1440]],['pin_hold_s','bizPinHold','int',[30,270]],['rg_low','bizRgLow','int',[1,9]]]],
  ['fit','bizCardFit','bizCardFitSub',[['kids_max_cm','bizKidsMax','int',[80,200]],['size_chart','bizSizeChart','sizes']]],
  ['lists','bizCardLists','bizCardListsSub',[['locations','bizLocations','list'],['rider_companies','bizCompanies','list'],['equip_cats','bizEquipCats','list'],['supp_cats','bizSuppCats','list'],['protein_subtypes','bizProtein','list']]],
  ['reasons','bizCardReasons','bizCardReasonsSub',[['cancel_off','bizCancel','cancel'],['cancel_custom','bizCancelOwn','cancelOwn'],['vendor_rs','bizVendorRs','vrs'],['bd_milestones','bizBdMiles','nums']]],
  ['stock','bizCardStock','bizCardStockSub',[['reorder_mult','bizReorderMult','num',[0.5,10]],['reorder_min','bizReorderMin','int',[0,1000]]]],
  ['kpi','bizCardKpi','bizCardKpiSub',[['kpi_targets','','kpi']]],
  ['approvals','bizCardApprovals','bizCardApprovalsSub',[['pin_all','bizPinAll','bool'],['mgr_over','bizMgrOver','num',[0,100000]],['mgr_for','bizMgrFor','mgrFor'],['till_tol','tillTolBiz','num',[0,100000]],['approvers','bizApprovers','approvers']]],
  ['costs','ncsCosts','ncsCardSub',[['cost_kinds','ncsKindsL','list']]], // the kinds of cost a night has besides its crew (2026-12-31): the owner's words, none until written; _ncsKinds
  ['deposits','bizCardDeposits','bizCardDepositsSub',[['deposits','','deps']]], // 2026-10-09: premium bikes leave a deposit at check-in
  // Who a freed waitlist place goes to (2026-10-09, R7): _wlMode, waitlist_offers (20261009225000)
  ['waitlist','bizCardWaitlist','bizCardWaitlistSub',[['wl_offer_mode','bizWlMode','wlmode'],['wl_claim_min','bizWlClaim','int',[5,720]],
    ['wl_cutoff_min','bizWlCutoff','int',[0,1440]],['quiet_from_h','bizQuietFrom','int',[0,23]],['quiet_to_h','bizQuietTo','int',[0,23]]]],
  // "Are you still coming?" and "When will you come?" (2026-12-25): _askMin, _comeTimes, booking_come_time (20261227145000)
  ['coming','bizCardComing','bizCardComingSub',[['ask_min','bizAskMin','askmin'],['come_last','bizComeLast','time'],['come_keep_min','bizComeKeep','int',[0,120]]]],
  // The usual list of what riders bring, per kind of session (2026-12-27): _brKeys; empty until staff tick it
  ['bring','mrBringK','bizCardBringSub',[['bring_usual','','bring']]],
  ['crewneed','atnTitle','atnSub',[['crew_need','','crewneed']]], // people a night needs by role and kind of ride (2026-12-30): empty until an admin fills it; _atnNeed
  ['arrive','harStaff','harBizSub',[['help_kinds','harBizL','helpkinds']]], // what riders can ask for in Account > Riding (card 64): all four until one is switched off; _help_kinds_on in the database
  ['give','gvT','gvBizSub',[['give_kinds','','givekinds']]], // the kinds of session whose place a rider may give to another account (2026-12-25): none until an admin ticks one; _give_ok in the database
  ['gonogo','n6rBizCard','n6rBizCardSub',[['gonogo_on','n6rBizOn','bool']]], // minimum riders and a decision time per session: off until an admin ticks it (2026-11-06, OT02)
  ['caldays','splDaysCard','splDaysCardSub',[['cal_days','','caldays']]], // holidays and school breaks, marked on the sessions calendar and under the charts: empty until filled (2026-12-30)
  ['rainwarn','splRainCard','splRainCardSub',[['rain_pct','splRainL','int',[1,100]],['wind_kmh','splWindL','int',[5,150]]]], // the forecast past which Sessions and the bell offer the rain warning: nothing while both are empty (2026-12-30)
  ['privacy','bizCardPrivacy','bizCardPrivacySub',[['pii_mask','bizPiiMask','bool'],['saved_riders','bizSavedRiders','bool']]], // personal data masked on staff screens: off unless ticked (the owner, 2026-10-10)
  ['cistates','n6cStCard','n6cStCardSub',[['checkin_states','','cistates']]], // check-in states staff put on a booking (OT08, 2026-11-07)
  // No-show strikes and wallet fees (2026-11-06, OT03 / OT09): both off until an admin switches them on.
  ['strikes','n6qCardStrikes','n6qCardStrikesSub',[['ns_strikes_on','n6qStrikesOnL','bool'],['ns_strikes_n','n6qStrikesNL','int',[1,20]],['ns_strikes_days','n6qStrikesDaysL','int',[7,365]]]],
  ['fees','n6qCardFees','n6qCardFeesSub',[['late_fee_on','n6qFeeOnL','bool'],['late_fee_hours','n6qFeeHoursL','int',[1,72]],['late_fee_cancel','n6qFeeCancelL','int',[0,1000]],['late_fee_noshow','n6qFeeNoshowL','int',[0,1000]]]],
  // The bikes (2026-12-26): the collection wait's colours (_coTone), a repeat problem (_bkAttnRows), the picture asked at hand-out
  // (_outNeed), when a bike costs more than it is worth (_fleetReport) and the room between two sessions (_n6sClashOf).
  ['bikes','auT_bikes','bizCardTimesSub',[['co_warn_min','coWarnBiz','int',[1,240]],['co_late_min','coLateBiz','int',[1,240]],['rep_n','repNBiz','int',[2,20]],['bike_gap_min','gapBiz','int',[0,240]],['sell_pct','sellPctBiz','int',[10,500]],['hand_photo_types','outTypesBiz','types'],['work_quick','svcCommon','list']]],
  // Referrals (the owner, 2026-11-08; read by the database, 20261108160000): on unless an admin turns them off, how long a
  // free ride lasts and how many one account can earn in a year.
  // Lockers (the owner, 2026-11-09; read by the database, _lk_price): one period, both periods.
  ['lockers','lkBizCard','lkBizCardSub',[['lk_price_one','lkBizOne','int',[1,1000]],['lk_price_both','lkBizBoth','int',[1,1000]]]],
  // Work points (2026-12-29; read by the database, _wpt_conf): an hour volunteered or worked part time is a point.
  ['workpts','wpTitle','wpBizSub',[['work_on','wpBizOn','boolOn'],['work_half_h','wpBizH1','int',[1,500]],['work_half_pct','wpBizP1','int',[1,100]],
    ['work_full_h','wpBizH2','int',[1,500]],['work_full_pct','wpBizP2','int',[1,100]],['work_days','wpBizDays','int',[1,365]],['work_from','wpBizFrom','date']]],
  ['referral','refBizCard','refBizCardSub',[['ref_on','refBizOn','boolOn']]],
  ['dashroles','tabDashboard','dashRolesSub',[['dash_roles','','roles']]], // who has the Dashboard besides admins, managers and the Owner (2026-12-31): nobody until ticked; _dashGiven
  // Staff sign-ins (2026-12-26): one nobody uses is suspended after so many days (empty: never), and the admins' second step.
  ['signins','acsCard','acsCardSub',[['suspend_days','bizSuspend','int',[14,730]],['mfa_rule','','mfarule'],['reauth_on','bizReauth','bool'],['see_max_h','bizSeeMax','int',[5,5000]],['exp_from','bizExpFrom','time0'],['exp_to','bizExpTo','time0']]],
];
const GV_KINDS=['jcc','snd96','workshop','event','yoga','swim','paint','wed']; // _give_ok's own list: nothing with a tag, an approval or a race entry
const DEP_TYPES=['Road Carbon','Road','Hybrid','Mountain','Kids'];
// Money has three targets (the staff review, 2026-10-28, S08-analytics-01): ride fares (revenue: Analytics' Collected
// and Growth's Set target), till sales (till: Analytics' till tile) and money in, the two together (sales: the Dashboard).
const BIZ_KPI=[['rides','kpiRides',[1,100000],1],['occupancy','kpiOccupancyPct',[1,100],1],['rating','kpiRatingOf10',[1,10],0.1],['revenue','kpiFaresSar',[1,10000000],1],['till','kpiTillSar',[1,10000000],1],['sales','kpiSalesSar',[1,10000000],1]];
// The drawer's rule is the database's (till_close, 20261226100000): its field shows once the till's own table answers, as do the
// two that need that migration's columns.
const _BIZ_W26=['till_tol','hand_photo_types','sell_pct'],_BIZ_W26D={work_half_h:5,work_half_pct:50,work_full_h:10,work_full_pct:100,work_days:30,co_warn_min:5,co_late_min:10,rep_n:3,bike_gap_min:0,sell_pct:50};
function _bizTillOk(){
  if(S._bizTill===undefined&&sb){S._bizTill=null;Promise.resolve(sb.from('till_moves').select('id').limit(1)).then(r=>{S._bizTill=!!r&&!r.error;if(S._bizTill)_setAgain();},()=>{});}
  return S._bizTill===true;
}
function _atnRoles(kk){return CRW_ROLES.filter(r=>r!=='bikes'||_kindHas(kk,'bike'));}
function _bizFieldHtml(card,[k,l,kind,ex],ro){
  if(_BIZ_W26.includes(k)&&!_bizTillOk())return'';
  const id=`biz-${k}`,dis=ro?' disabled':'',cur=_biz(k,undefined),def=_bizDefOf(k);
  const ph=v=>v==null?'':` placeholder="${esc(String(v))}"`;
  const lab=l?`<label for="${id}">${t(l)}</label>`:'';
  if(kind==='text')return`<div class="form-group">${lab}<input id="${id}" type="text" maxlength="160" value="${esc(cur||'')}"${dis}></div>`;
  if(kind==='vat')return`<div class="form-group">${lab}<input id="${id}" type="text" inputmode="numeric" maxlength="15" dir="ltr" value="${esc(cur||'')}"${ph('312555068900003')}${dis}></div>`;
  if(kind==='date')return`<div class="form-group">${lab}<input id="${id}" type="date" value="${esc(/^\d{4}-\d\d-\d\d$/.test(cur||'')?cur:'2026-12-29')}"${dis}></div>`; // Work points' first day, the rule's own when unset
  if(kind==='time')return`<div class="form-group">${lab}<input id="${id}" type="time" step="900" value="${esc(_hhmmToMin(cur)!=null?cur:'21:45')}"${dis}></div>`;
  if(kind==='time0')return`<div class="form-group">${lab}<input id="${id}" type="time" step="900" value="${esc(_hhmmToMin(cur)!=null?cur:'')}"${dis}></div>`; // empty until set
  if(kind==='askmin'){const v=cur&&typeof cur==='object'?cur:{};return`<fieldset class="biz-checks"><legend>${t(l)}</legend><div class="biz-kpi">${Object.keys(SS_KIND_KEY).map(kk=>`<div class="form-group"><label for="${id}-${kk}">${esc(_ssKindName(kk))}</label><input id="${id}-${kk}" type="text" data-num inputmode="numeric" min="${ASK_MIN_LO}" max="${ASK_MIN_HI}" step="1" value="${v[kk]!=null?esc(String(v[kk])):''}"${ph(kk==='saturday'||kk==='fri'?1080:180)}${dis}></div>`).join('')}</div></fieldset>`;}
  if(kind==='int'||kind==='num'){const d=k==='vat_pct'?15:k==='reorder_mult'?2:k==='reorder_min'?4:k==='mgr_over'||k==='till_tol'?'':k==='pin_hold_s'?(def!=null?def:270):k==='wl_cutoff_min'?180:k==='quiet_from_h'?22:k==='quiet_to_h'?7:k==='come_keep_min'?15:_BIZ_W26D[k]??def;
    return`<div class="form-group">${lab}<input id="${id}" type="text" data-num inputmode="${kind==='int'?'numeric':'decimal'}" min="${ex[0]}" max="${ex[1]}" step="${kind==='int'?1:0.1}" value="${cur==null?'':esc(String(cur))}"${ph(d)}${dis}></div>`;}
  if(kind==='pair'){const v=cur&&typeof cur==='object'?cur:{};return`<fieldset class="biz-pair"><legend>${t(l)}</legend>
    <input id="${id}-en" type="text" maxlength="160" dir="ltr" aria-label="${esc(t(l)+' · '+t('tplEnglish'))}" value="${esc(v.en||'')}" placeholder="${esc(LANG.en[k==='addr'?'footAddr':'footHours']||'')}"${dis}>
    <input id="${id}-ar" type="text" maxlength="160" dir="rtl" aria-label="${esc(t(l)+' · '+t('tplArabic'))}" value="${esc(v.ar||'')}"${dis}></fieldset>`;}
  if(kind==='list'){const v=Array.isArray(cur)?cur:def||[];return`<div class="form-group">${lab}<textarea id="${id}" rows="2" maxlength="2000"${k==='work_quick'?ph(_svcQuickDef().join(', ')):''}${dis}>${esc(v.join(', '))}</textarea></div>`;}
  if(kind==='nums'){const v=Array.isArray(cur)?cur:def||[];return`<div class="form-group">${lab}<input id="${id}" type="text" inputmode="numeric" dir="ltr" maxlength="60" value="${esc(v.join(', '))}"${dis}></div>`;}
  if(kind==='bring')return Object.keys(SS_KIND_KEY).map(kk=>{const on=_brUsual(kk);return`<details class="lvl-fld biz-br"><summary><b>${esc(_ssKindName(kk))}</b><span data-biz-br-n>${esc(_commaJoin(on.map(x=>t('brT_'+x))))}</span></summary>
      <div class="biz-br-l" role="group" aria-label="${esc(_ssKindName(kk))}">${_brOf(kk).map(x=>`<label class="set-tog"><input type="checkbox" data-biz-br="${kk}:${x}"${on.includes(x)?' checked':''}${dis}><span>${esc(t('brT_'+x))}</span></label>`).join('')}</div></details>`;}).join('');
  if(kind==='crewneed'){const v=cur&&typeof cur==='object'?cur:{};return Object.keys(SS_KIND_KEY).map(kk=>{const o=v[kk]&&typeof v[kk]==='object'?v[kk]:{},rs=_atnRoles(kk);return`<details class="lvl-fld biz-br"><summary><b>${esc(_ssKindName(kk))}</b><span>${esc(_commaJoin(rs.filter(r=>o[r]>0).map(r=>t(CRW_K[r])+' '+o[r])))}</span></summary>
      <div class="biz-kpi">${rs.map(r=>`<div class="form-group"><label for="${id}-${kk}-${r}">${esc(t(CRW_K[r]))}</label><input id="${id}-${kk}-${r}" type="text" data-num inputmode="numeric" min="0" max="30" step="1" value="${o[r]>0?esc(String(o[r])):''}"${dis}></div>`).join('')}</div></details>`;}).join('');}
  if(kind==='mfarule'){const on=!!S._acs.rule;return`<div class="acs-rule"><span>${t('acsRuleL')}: <b>${t(on?'acsOn':'acsOff')}</b></span>${ro?'':`<button type="button" class="btn-sm btn-secondary" id="acs-rule" data-on-click="${_on('_acsRule',!on)}">${t(on?'acsRuleStop':'acsRuleGo')}</button>`}</div>`;}
  if(kind==='cistates')return _n6cStField(id,cur,dis);
  if(kind==='caldays')return _splDaysField(id,cur,dis);
  if(kind==='types'){const on=Array.isArray(cur)?cur:[];return`<fieldset class="biz-checks" id="${id}"><legend>${t(l)}</legend>${DEP_TYPES.map(ty=>`<label class="set-tog"><input type="checkbox" data-biz-ty="${esc(ty)}"${on.includes(ty)?' checked':''}${dis}><span>${esc(typeLabel(ty))}</span></label>`).join('')}</fieldset>`;}
  if(kind==='bool')return`<label class="set-tog"><input type="checkbox" id="${id}"${cur===true?' checked':''}${dis}><span>${t(l)}</span></label>`;
  if(kind==='boolOn')return`<label class="set-tog"><input type="checkbox" id="${id}"${cur===false?'':' checked'}${dis}><span>${t(l)}</span></label>`;
  if(kind==='sizes'){const v=cur&&typeof cur==='object'?cur:def||{};const row=r=>(r||[]).map(([cm,z])=>cm==null?z:`${cm} ${z}`).join(', ');
    return`<fieldset class="biz-pair"><legend>${t(l)}</legend><div class="set-hint">${t('bizSizeHint')}</div>
      <label for="${id}-road">${typeLabel('Road')}</label><input id="${id}-road" type="text" dir="ltr" maxlength="80" value="${esc(row(v.Road))}"${dis}>
      <label for="${id}-hybrid">${typeLabel('Hybrid')} / ${typeLabel('Mountain')}</label><input id="${id}-hybrid" type="text" dir="ltr" maxlength="80" value="${esc(row(v.Hybrid))}"${dis}></fieldset>`;}
  if(kind==='cancel'){const off=new Set(Array.isArray(cur)?cur:[]),all=[...(_BIZ_DEF.cancel_all||CANCEL_REASONS),...(_BIZ_DEF.cancel_extra||STAFF_CANCEL_EXTRA)].filter(r=>r[0]!=='other');
    return`<fieldset class="biz-checks"><legend>${t(l)}</legend>${all.map(r=>`<label class="set-tog"><input type="checkbox" data-biz-cancel="${esc(r[0])}"${off.has(r[0])?'':' checked'}${dis}><span>${esc(t(r[1]))}</span></label>`).join('')}</fieldset>`;}
  if(kind==='cancelOwn'){const v=Array.isArray(cur)?cur:[];return`<div class="form-group">${lab}<textarea id="${id}" rows="2" maxlength="1200"${dis}>${esc(v.map(x=>x&&x.label).filter(Boolean).join(', '))}</textarea><div class="set-hint">${t('bizCancelOwnHint')}</div></div>`;}
  if(kind==='vrs'){const on=new Set(Array.isArray(cur)?cur:def||[]);return`<fieldset class="biz-checks"><legend>${t(l)}</legend>${(def||[]).map(r=>`<label class="set-tog"><input type="checkbox" data-biz-vrs="${esc(r)}"${on.has(r)?' checked':''}${dis}><span>${esc(t(VENDOR_RS_KEY[r]||r))}</span></label>`).join('')}</fieldset>`;}
  if(kind==='deps'){const v=cur&&typeof cur==='object'&&!Array.isArray(cur)?cur:{};return`<div class="biz-kpi">${DEP_TYPES.map((ty,i)=>`<div class="form-group"><label for="${id}-${i}">${esc(typeLabel(ty))} (SAR)</label><input id="${id}-${i}" type="text" data-num inputmode="numeric" min="0" max="100000" step="1" value="${v[ty]>0?esc(String(v[ty])):''}" placeholder="0"${dis}></div>`).join('')}</div>`;}
  if(kind==='kpi'){const v=cur&&typeof cur==='object'?cur:{};return`<div class="biz-kpi">${BIZ_KPI.map(([kk,ll,r,st])=>`<div class="form-group"><label for="${id}-${kk}">${t(ll)}</label><input id="${id}-${kk}" type="text" data-num inputmode="decimal" min="${r[0]}" max="${r[1]}" step="${st}" value="${v[kk]!=null?esc(String(v[kk])):''}"${dis}></div>`).join('')}</div>`;}
  // The timed offer needs the database's offers (waitlist_offers): until a read shows them, only Automatic and Staff choose.
  if(kind==='wlmode'){if(S._wlDbOk===undefined&&sb){S._wlDbOk=null;sb.from('waitlist_offers').select('id').limit(1).then(r=>{S._wlDbOk=!r.error;if(r.error)S._wlNoDb=true;_setAgain();},()=>{S._wlDbOk=false;});}
    const v=cur==='staff'||cur==='claim'?cur:'auto',opts=[['auto','bizWlModeAuto'],['staff','bizWlModeStaff'],...(S._wlDbOk||v==='claim'?[['claim','bizWlModeClaim']]:[])];
    return`<div class="form-group">${lab}<select id="${id}" class="filter-select"${dis}>${opts.map(([x,ll])=>`<option value="${x}"${v===x?' selected':''}>${esc(t(ll))}</option>`).join('')}</select>${S._wlDbOk?'':`<div class="set-hint">${t('bizWlClaimLater')}</div>`}</div>`;}
  if(kind==='givekinds')return`<fieldset class="biz-checks"><legend class="sr-only">${t('gvT')}</legend>${GV_KINDS.map(k2=>`<label class="set-tog"><input type="checkbox" data-biz-give="${k2}"${Array.isArray(cur)&&cur.includes(k2)?' checked':''}${dis}><span>${esc(_ssKindName(k2))}</span></label>`).join('')}</fieldset>`;
  if(kind==='roles')return`<fieldset class="biz-checks"><legend class="sr-only">${t('tabDashboard')}</legend>${DASH_GIVE.map(r=>`<label class="set-tog"><input type="checkbox" data-biz-role="${r}"${Array.isArray(cur)&&cur.includes(r)?' checked':''}${dis}><span>${esc(_roleLabel(r))}</span></label>`).join('')}</fieldset>`;
  if(kind==='helpkinds'){const on=Array.isArray(cur)?cur:null;return`<fieldset class="biz-checks"><legend>${t(l)}</legend>${['bike','walk','hear','with'].map(k2=>`<label class="set-tog"><input type="checkbox" data-biz-help="${k2}"${!on||on.includes(k2)?' checked':''}${dis}><span>${esc(t('harS_'+k2))}</span></label>`).join('')}</fieldset>`;}
  if(kind==='mgrFor'){const v=cur&&typeof cur==='object'?cur:{};return`<fieldset class="biz-checks"><legend>${t(l)}</legend>${[['refund','cashRefund'],['house','onTheHouseLabel'],['price','pinWhatPrice']].map(([kk,ll])=>`<label class="set-tog"><input type="checkbox" data-biz-mgr="${kk}"${v[kk]?' checked':''}${dis}><span>${esc(t(ll))}</span></label>`).join('')}</fieldset>`;}
  if(kind==='approvers'){const v=new Set(Array.isArray(cur)?cur:[]),ops=(S._opPins||[]).map(o=>o.name),names=[...new Set([...ops,...v])].sort();
    if(!Array.isArray(S._opPins)&&!S._bizOpsAsked){S._bizOpsAsked=true;_opList().then(x=>{if(x.list){S._opPins=x.list;S._opPinsAt=Date.now();_setAgain();}});}
    return`<fieldset class="biz-checks"><legend>${t(l)}</legend>${names.map(n=>{const o=(S._opPins||[]).find(x=>x.name===n);return`<label class="set-tog"><input type="checkbox" data-biz-apv="${esc(n)}"${v.has(n)?' checked':''}${dis}><span><bdi>${esc(n)}</bdi>${o&&!o.has_pin?` <small class="set-hint">${t('opsPinNone')}</small>`:''}</span></label>`;}).join('')||`<div class="set-hint">${t('teamEmpty')}</div>`}</fieldset>`;}
  return'';
}
// Every card in a row; the page puts them in groups, with a search (_bizHtml, settings-5.js).
function _bizCardsHtml(){
  const ro=!isAdmin();
  const cards=BIZ_CARDS.filter(c=>c[0]!=='signins'||S._acs).map(([id,tl,sub,fs])=>`<section class="form-section set-card${id==='reasons'||id==='lists'||id==='bring'||id==='crewneed'||id==='caldays'?' set-wide':''}" aria-labelledby="biz-h-${id}" data-biz-card="${id}">
    <h2 class="form-title" id="biz-h-${id}">${t(tl)}</h2><div class="ca-sub">${t(sub)}</div>
    ${fs.map(f=>_bizFieldHtml(id,f,ro)).join('')}
    <div id="biz-err-${id}" class="set-err" role="alert"></div>
    ${ro?'':`<button type="button" class="btn-primary" id="biz-save-${id}" data-on-click="${_on('_bizCardSave',id)}">${t('saveBtn')}</button>`}
  </section>`).join('');
  return`${ro?`<div class="tm-note">${t('bizReadOnly')}</div>`:''}${S._bizNoRpc?`<div class="tm-note">${t('dbPending')}</div>`:''}<div class="set-grid">${cards}${_retHtml(ro)}${_s10W('_ck'+'SetHtml',ro)}${_evsHtml(ro)}</div>`;
}
// One card's fields read back: {patch} or {err:[field id, message]}.
function _bizRead(id){
  const card=BIZ_CARDS.find(c=>c[0]===id);if(!card)return{patch:{}};
  const val=x=>String((document.getElementById(x)||{}).value||'').trim();
  const patch={};
  for(const[k,,kind,ex]of card[3]){
    const fid=`biz-${k}`;
    if(_BIZ_W26.includes(k)&&!document.getElementById(fid))continue; // not shown, not touched
    if(kind==='text'){patch[k]=val(fid).slice(0,160)||null;}
    else if(kind==='vat'){const v=_asciiDigits(val(fid));if(v&&!/^\d{15}$/.test(v))return{err:[fid,t('bizVatErr')]};patch[k]=v||null;}
    else if(kind==='date'){const v=_asciiDigits(val(fid));patch[k]=/^\d{4}-\d\d-\d\d$/.test(v)?v:null;}
    else if(kind==='time0'){const v=_asciiDigits(val(fid)).slice(0,5);patch[k]=/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:null;}
    else if(kind==='time'){const v=_asciiDigits(val(fid)).slice(0,5);patch[k]=/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:null;}
    else if(kind==='askmin'){const o={};for(const kk of Object.keys(SS_KIND_KEY)){const raw=_asciiDigits(val(`${fid}-${kk}`));if(!raw)continue;const n=Number(raw);
      if(!Number.isInteger(n)||n<ASK_MIN_LO||n>ASK_MIN_HI)return{err:[`${fid}-${kk}`,t('bizRangeErr').replace('{0}',ASK_MIN_LO).replace('{1}',ASK_MIN_HI)]};o[kk]=n;}patch[k]=Object.keys(o).length?o:null;}
    else if(kind==='int'||kind==='num'){const raw=_asciiDigits(val(fid));if(!raw){patch[k]=null;continue;}const n=Number(raw);
      if(!isFinite(n)||n<ex[0]||n>ex[1]||(kind==='int'&&!Number.isInteger(n)))return{err:[fid,t('bizRangeErr').replace('{0}',ex[0]).replace('{1}',ex[1])]};patch[k]=n;}
    else if(kind==='pair'){const en=val(fid+'-en').slice(0,160),ar=val(fid+'-ar').slice(0,160);patch[k]=en||ar?{en,ar}:null;}
    else if(kind==='list'){const l=[...new Set(val(fid).split(/[,\n،]+/).map(x=>x.trim().slice(0,60)).filter(Boolean))];
      if(!l.length){patch[k]=null;continue;}
      const must={rider_companies:'Petromin',equip_cats:'Helmet',supp_cats:'ProteinSnacks'}[k];
      if(must&&!l.includes(must))return{err:[fid,t('bizMustKeep').replace('{0}',must)]};patch[k]=l.slice(0,60);}
    else if(kind==='nums'){const raw=_asciiDigits(val(fid));if(!raw){patch[k]=null;continue;}const l=raw.split(/[,\s،]+/).filter(Boolean).map(Number);
      if(!l.every(n=>Number.isInteger(n)&&n>=1&&n<=120)||l.length>10)return{err:[fid,t('bizRangeErr').replace('{0}',1).replace('{1}',120)]};patch[k]=[...new Set(l)].sort((a,b)=>a-b);}
    else if(kind==='bring'){const o={};document.querySelectorAll('[data-biz-br]').forEach(x=>{if(!x.checked)return;const[a,b]=x.getAttribute('data-biz-br').split(':');(o[a]=o[a]||[]).push(b);});patch[k]=Object.keys(o).length?o:null;}
    else if(kind==='crewneed'){const o={};for(const kk of Object.keys(SS_KIND_KEY))for(const r of _atnRoles(kk)){const at=`${fid}-${kk}-${r}`,raw=_asciiDigits(val(at));if(!raw)continue;const n=Number(raw);
      if(!Number.isInteger(n)||n<0||n>30){const d=(document.getElementById(at)||{closest(){}}).closest('details');if(d)d.open=true;return{err:[at,t('bizRangeErr').replace('{0}',0).replace('{1}',30)]};}if(n)(o[kk]=o[kk]||{})[r]=n;}patch[k]=Object.keys(o).length?o:null;}
    else if(kind==='types'){const l=[...document.querySelectorAll('[data-biz-ty]')].filter(x=>x.checked).map(x=>x.getAttribute('data-biz-ty'));patch[k]=l.length?l:null;}
    else if(kind==='cistates'){patch[k]=_n6cStRead(fid);}
    else if(kind==='caldays'){const r=_splDaysRead(fid);if(r.bad)return{err:r.bad};patch[k]=r.v;}
    else if(kind==='bool'){patch[k]=!!(document.getElementById(fid)||{}).checked;}
    else if(kind==='boolOn'){patch[k]=(document.getElementById(fid)||{}).checked?null:false;}
    else if(kind==='sizes'){
      const one=(x,ty)=>{const parts=val(x).split(/[,،]+/).map(p=>p.trim()).filter(Boolean);if(!parts.length)return null;
        const rows=parts.map((p,i)=>{const m=/^(?:(\d{2,3})\s+)?(XS|S|M|L|XL)$/i.exec(_asciiDigits(p));if(!m)return'bad';const cm=m[1]?Number(m[1]):null;if(cm!=null&&(cm<80||cm>230))return'bad';return(i===parts.length-1)===(cm==null)?[cm,m[2].toUpperCase()]:'bad';});
        // 80-230 cm and at most 8 rows, as _bizSizeChart's okRows takes them: outside that it was saved and quietly ignored (bug hunt 2026-10-28)
        if(rows.length>8||rows.includes('bad')||rows.some((r,i)=>i>0&&r[0]!=null&&r[0]<=rows[i-1][0]))return{bad:ty};return rows;};
      const r=one(fid+'-road','road'),h=one(fid+'-hybrid','hybrid');
      if((r&&r.bad)||(h&&h.bad))return{err:[fid+'-'+((r&&r.bad)||h.bad),t('bizSizeErr')]};
      patch[k]=r||h?{Road:r||_bizDefOf('size_chart').Road,Hybrid:h||_bizDefOf('size_chart').Hybrid}:null;}
    else if(kind==='cancel'){patch[k]=[...document.querySelectorAll('[data-biz-cancel]')].filter(x=>!x.checked).map(x=>x.getAttribute('data-biz-cancel'));}
    else if(kind==='cancelOwn'){const l=[...new Set(val(fid).split(/[,\n،]+/).map(x=>x.trim().slice(0,60)).filter(Boolean))].slice(0,20);
      // Codes made unique (bug hunt 2026-10-28): 'Weather' and 'weather.' both became c_weather and recorded one reason.
      const used=new Set();patch[k]=l.map(label=>({code:_cxOwnCode(label,used),label}));}
    else if(kind==='vrs'){patch[k]=[...document.querySelectorAll('[data-biz-vrs]')].filter(x=>x.checked).map(x=>x.getAttribute('data-biz-vrs'));}
    else if(kind==='kpi'){const o={};for(const[kk,,r]of BIZ_KPI){const raw=_asciiDigits(val(`${fid}-${kk}`));if(!raw)continue;const n=Number(raw);if(!isFinite(n)||n<r[0]||n>r[1])return{err:[`${fid}-${kk}`,t('bizRangeErr').replace('{0}',r[0]).replace('{1}',r[1])]};o[kk]=n;}patch[k]=Object.keys(o).length?o:null;}
    else if(kind==='deps'){const o={};for(let i=0;i<DEP_TYPES.length;i++){const raw=_asciiDigits(val(`${fid}-${i}`));if(!raw)continue;const n=Number(raw);if(!Number.isInteger(n)||n<0||n>100000)return{err:[`${fid}-${i}`,t('bizRangeErr').replace('{0}',0).replace('{1}',100000)]};if(n>0)o[DEP_TYPES[i]]=n;}patch[k]=Object.keys(o).length?o:null;}
    else if(kind==='wlmode'){const v=val(fid);patch[k]=v==='staff'||v==='claim'?v:'auto';}
    else if(kind==='givekinds'){const on=[...document.querySelectorAll('[data-biz-give]:checked')].map(x=>x.getAttribute('data-biz-give'));patch[k]=on.length?on:null;}
    else if(kind==='roles'){const on=[...document.querySelectorAll('[data-biz-role]:checked')].map(x=>x.getAttribute('data-biz-role'));patch[k]=on.length?on:null;}
    else if(kind==='helpkinds'){const all=[...document.querySelectorAll('[data-biz-help]')],on=all.filter(x=>x.checked);patch[k]=on.length===all.length?null:on.map(x=>x.getAttribute('data-biz-help'));}
    else if(kind==='mgrFor'){const o={};document.querySelectorAll('[data-biz-mgr]').forEach(x=>{if(x.checked)o[x.getAttribute('data-biz-mgr')]=true;});patch[k]=o;}
    else if(kind==='approvers'){patch[k]=[...document.querySelectorAll('[data-biz-apv]')].filter(x=>x.checked).map(x=>x.getAttribute('data-biz-apv'));}
  }
  return{patch};
}
async function _bizCardSave(id){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const er=document.getElementById('biz-err-'+id);if(er)er.textContent='';
  const r=_bizRead(id);
  if(r.err){const f=document.getElementById(r.err[0]);if(er)er.textContent=r.err[1];if(f){try{_fieldErr(f,r.err[1]);}catch(_){}f.focus();}return;}
  if(id==='signins'&&!r.patch.exp_from!==!r.patch.exp_to){if(er)er.textContent=t('bizExpBoth');return;}
  if(id==='approvals'&&r.patch.mgr_over>0&&!(r.patch.approvers||[]).length){if(er)er.textContent=t('bizApvNeeded');return;}
  const b=document.getElementById('biz-save-'+id);if(b)b.disabled=true;
  const card=BIZ_CARDS.find(c=>c[0]===id);
  const out=await _bizSave(r.patch,t('bizSavedLog').replace('{0}',t(card[1])));
  if(b)b.disabled=false;
  if(!out)return;
  toast(t('setSaved'),'success');renderSettings();
}
// Data retention (M19): how long each log is kept, and whether accounts nobody has used for years are
// anonymised (off unless set). staff_purge_old (pg_cron 'mm-retention', 00:30 UTC daily) reads them;
// Purge now runs it at once after showing what it would remove (staff_purge_preview). Admins only.
const RET_KEYS=[['staff_actions','retStaffActions','m',24],['customer_activity','retCustActivity','m',24],['audit_log','retAuditLog','m',24],['site_content_history','retSiteHistory','m',24],['error_log','retErrorLog','d',90]];
function _retHtml(ro){
  const R=_biz('retention',null)||{},dis=ro?' disabled':'';
  const P=S._retPrev;
  return`<section class="form-section set-card set-wide" aria-labelledby="biz-h-ret" data-biz-card="retention"><h2 class="form-title" id="biz-h-ret">${t('rtnKeepTitle')}</h2><div class="ca-sub">${t('retSub')}</div>
    <div class="biz-kpi">${RET_KEYS.map(([k,l,u,d])=>`<div class="form-group"><label for="ret-${k}">${t(l)} (${t(u==='m'?'retMonths':'retDays')})</label><input id="ret-${k}" type="text" data-num inputmode="numeric" min="${u==='m'?1:7}" max="${u==='m'?120:3650}" step="1" value="${R[k]!=null?esc(String(R[k])):''}" placeholder="${d}"${dis}></div>`).join('')}
    <div class="form-group"><label for="ret-anon">${t('retAnon')}</label><input id="ret-anon" type="text" data-num inputmode="numeric" min="0" max="20" step="1" value="${R.anon_years?esc(String(R.anon_years)):''}" placeholder="0"${dis}><div class="set-hint">${t('retAnonHint')}</div></div></div>
    ${S._acs?`<label class="set-tog"><input type="checkbox" id="ret-del"${R.del_auto===true?' checked':''}${dis}><span>${t('retDelAuto')}</span></label>`:''}
    <div id="biz-err-retention" class="set-err" role="alert"></div>
    ${P?`<div class="ret-prev" role="status">${t('retPreview')}: ${[...RET_KEYS.map(([k,l])=>`${t(l)} <b>${Number(P[k])||0}</b>`),`${t('retAnonShort')} <b>${Number(P.anon)||0}</b>`].join(' · ')}</div>`:''}
    ${ro?'':`<div class="tm-op-acts"><button type="button" class="btn-primary" id="ret-save" data-on-click="${_on('_retSave')}">${t('saveBtn')}</button>
      <button type="button" class="btn-secondary" id="ret-preview" data-on-click="${_on('_retPreview')}">${t('retPreviewBtn')}</button>
      <button type="button" class="btn-red" id="ret-purge" data-on-click="${_on('_retPurge')}">${t('retPurgeBtn')}</button></div>`}
  </section>`;
}
async function _retSave(){
  if(!isAdmin())return;
  const er=document.getElementById('biz-err-retention');if(er)er.textContent='';
  const o={};
  for(const[k,,u]of RET_KEYS){const raw=_asciiDigits(String((document.getElementById('ret-'+k)||{}).value||'').trim());if(!raw)continue;const n=Number(raw),lo=u==='m'?1:7,hi=u==='m'?120:3650;
    if(!Number.isInteger(n)||n<lo||n>hi){if(er)er.textContent=t('bizRangeErr').replace('{0}',lo).replace('{1}',hi);return;}o[k]=n;}
  const a=_asciiDigits(String((document.getElementById('ret-anon')||{}).value||'').trim());
  if(a){const n=Number(a);if(!Number.isInteger(n)||n<0||n>20){if(er)er.textContent=t('bizRangeErr').replace('{0}',0).replace('{1}',20);return;}if(n)o.anon_years=n;}
  {const d=document.getElementById('ret-del');if(d?d.checked:(_biz('retention',null)||{}).del_auto===true)o.del_auto=true;} // off unless ticked; not shown, not touched
  if(await _bizSave({retention:Object.keys(o).length?o:null},t('bizSavedLog').replace('{0}',t('rtnKeepTitle')))){S._retPrev=null;toast(t('setSaved'),'success');renderSettings();}
}
async function _retPreview(){
  let r;try{r=await sb.rpc('staff_purge_preview');}catch(e){r={error:e};}
  if(r&&r.error){toast(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error),'error');return null;}
  S._retPrev=r&&r.data&&typeof r.data==='object'&&!Array.isArray(r.data)?r.data:{};renderSettings();return S._retPrev;
}
async function _retPurge(){
  if(!isAdmin())return;
  const P=await _retPreview();if(!P)return;
  const n=RET_KEYS.reduce((a,[k])=>a+(Number(P[k])||0),0)+(Number(P.anon)||0);
  if(!n){toast(t('retNothing'),'info');return;}
  confirmDialog({title:t('retPurgeBtn'),body:esc(t('retPurgeBody').replace('{0}',n)),confirmLabel:t('retPurgeBtn'),confirmClass:'btn-red',onConfirm:async()=>{
    if(!await _pinApprove(t('retPurgeBtn')))return;
    let r;try{r=await sb.rpc('staff_purge_old');}catch(e){r={error:e};}
    if(r&&r.error){toast(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error),'error');return;}
    const d=r&&r.data||{},m=RET_KEYS.reduce((a,[k])=>a+(Number(d[k])||0),0)+(Number(d.anon)||0);
    logAction(t('retPurgedLog').replace('{0}',m));toast(t('retPurgedLog').replace('{0}',m),'success');S._retPrev=null;renderSettings();
  }});
}
// Settings > Pricing: each type's fare, its highest fare (what a booking that may become that type is
// quoted at most) and the Petromin employee fare (form-registered employees only, the owner's rule),
// written by staff_set_ride_price (admins, with the PIN; logged and audited); the default fare is the
// one a booking with no price of its own counts at. Riders read the same table.
const PR_EMP_TYPES=['Mountain','Hybrid','Kids','Any','Road'];
function _prHtml(){
  const ro=!isAdmin(),dis=ro?' disabled':'';
  if(!S._prAsked){S._prAsked=true;const was=_PRICE_ROWS;Promise.resolve(sb.from('ride_prices').select('*')).then(r=>{if(r&&!r.error&&Array.isArray(r.data)&&_PRICE_ROWS===was){_pricesApply(r.data); // a fare saved meanwhile is newer than this read
if(S.staffTab==='settings'&&S.setView==='pricing')renderSettings();}},()=>{});}
  const rows=Object.keys(RIDE_PRICES).filter(ty=>ty!=='Own');if(!rows.includes('Gravel'))rows.push('Gravel'); // every type a booking can carry can be priced
  const pr=ty=>(_PRICE_ROWS||[]).find(r=>r&&r.type===ty)||{};
  const num=(id,v,lbl,ph)=>`<input id="${id}" type="text" data-num inputmode="decimal" min="0" max="5000" step="0.5" value="${v==null?'':esc(String(v))}" aria-label="${esc(lbl)}"${ph!=null?` placeholder="${esc(String(ph))}"`:''}${dis}>`;
  const body=rows.map(ty=>{const r=pr(ty),slug=ty.replace(/\s+/g,'-').toLowerCase(),emp=PR_EMP_TYPES.includes(ty);
    return`<tr data-pr="${esc(ty)}"><th scope="row">${esc(typeLabel(ty))}</th>
      <td>${num(`pr-${slug}-p`,RIDE_PRICES[ty],t('prFare')+' '+typeLabel(ty))}</td>
      <td>${num(`pr-${slug}-m`,r.max_price!=null?r.max_price:null,t('prMax')+' '+typeLabel(ty),RIDE_PRICES_MAX[ty])}</td>
      <td>${emp?num(`pr-${slug}-e`,EMPLOYEE_PRICES[ty]!=null?EMPLOYEE_PRICES[ty]:null,t('prEmp')+' '+typeLabel(ty),RIDE_PRICES[ty]):'<span class="hist-c-muted">—</span>'}</td>
      <td>${ro?'':`<button type="button" class="btn-sm btn-green" data-on-click="${_on('_prSave',ty)}">${t('saveBtn')}</button>`}</td></tr>`;}).join('');
  return`${ro?`<div class="tm-note">${t('bizReadOnly')}</div>`:''}<section class="form-section set-card set-wide" aria-labelledby="pr-h"><h2 class="form-title" id="pr-h">${t('prTitle')}</h2><div class="ca-sub">${t('prSub')}</div>
    <div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper"><table class="queue-table pr-table"><thead><tr><th>${t('bikeTypeLabel')}</th><th>${t('prFare')}</th><th>${t('prMax')}</th><th>${t('prEmp')}</th><th></th></tr></thead><tbody>${body}</tbody></table></div>
    <div class="set-hint">${t('prEmpRule')}</div>
    <div id="pr-err" class="set-err" role="alert"></div></section>
    <section class="form-section set-card" aria-labelledby="pr-h2"><h2 class="form-title" id="pr-h2">${t('prDefault')}</h2><div class="ca-sub">${t('prDefaultSub')}</div>
      <div class="form-group"><label for="pr-default">${t('prFare')}</label>${num('pr-default',_biz('default_price',null),t('prDefault'),_bizDefOf('default_price')??DEFAULT_PRICE)}</div>
      ${ro?'':`<button type="button" class="btn-primary" data-on-click="${_on('_prDefaultSave')}">${t('saveBtn')}</button>`}</section>`;
}
async function _prSave(ty){
  if(!isAdmin())return;
  const slug=ty.replace(/\s+/g,'-').toLowerCase(),er=document.getElementById('pr-err');if(er)er.textContent='';
  const rd=s=>{const raw=_asciiDigits(String((document.getElementById(`pr-${slug}-${s}`)||{}).value||'').trim());return raw===''?null:Number(raw);};
  const p=rd('p'),m=rd('m'),e=PR_EMP_TYPES.includes(ty)?rd('e'):null;
  const bad=v=>v!=null&&!(isFinite(v)&&v>=0&&v<=5000);
  if(p==null||bad(p)||bad(m)||bad(e)){if(er)er.textContent=t('errValidPrice');return;}
  if(m!=null&&m<p){if(er)er.textContent=t('prMaxErr');return;}
  if(!await _pinApprove(t('prTitle')))return;
  let r;try{r=await sb.rpc('staff_set_ride_price',{p_type:ty,p_price:p,p_max:m,p_employee:e,..._pinArgs()});}catch(x){r={error:x};}
  if(r&&r.error){toast(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error),'error');return;}
  const row={type:ty,price:p,max_price:m,employee_price:e};
  _pricesApply([...(_PRICE_ROWS||[]).filter(x=>x&&x.type!==ty),row]);
  try{localStorage.setItem('cq_biz_pub',JSON.stringify({b:_bizPubOf(_BIZ),p:_PRICE_ROWS}));}catch(_){}
  S._dbLogAt=0; // the database writes the Log's line, with what the fare was before
  toast(t('setSaved'),'success');renderSettings();
}
async function _prDefaultSave(){
  if(!isAdmin())return;
  const raw=_asciiDigits(String((document.getElementById('pr-default')||{}).value||'').trim()),n=raw===''?null:Number(raw);
  if(n!=null&&!(isFinite(n)&&n>=1&&n<=5000)){const er=document.getElementById('pr-err');if(er)er.textContent=t('errValidPrice');toast(t('errValidPrice'),'error');return;}
  if(!await _pinApprove(t('prTitle')))return;
  if(await _bizSave({default_price:n},t('bizSavedLog').replace('{0}',t('prDefault')))){toast(t('setSaved'),'success');renderSettings();}
}
// This device (2026-10-04): the desk's own switches, kept in this browser. Booth mode is a
// high-contrast look for the booth in sunlight (html[data-staff-theme="booth"], staff screens only;
// the head script sets it before the first paint).
// This desk (L01): Express lane or Help desk, which sets the scanner's mode.
function _scnLaneSet(v){try{if(v==='x')localStorage.setItem('cq_scan_lane','x');else localStorage.removeItem('cq_scan_lane');}catch(_){}_scnModeSet(v==='x'?'x':'in');}
function _setDevPref(k,on){
  try{localStorage.setItem(k,on?'1':'0');}catch(_){}
  if(k==='cq_wake')_wakeSync();
}
// Personal (2026-10-09): the account's own choices, which follow it to every device (staff.prefs), then how
// this device draws the staff screens (text size, density). Kept apart from This device's switches above.
function _setMine(){
  const secs=_staffSections().filter(_deskTabOk),st=_pref('start',''),tb=_tbMine()||_n6uTbDef(),full=tb.length>=4;
  let fs='100',dn='auto';try{fs=localStorage.getItem('cq_text_size')||'100';dn=localStorage.getItem('cq_staff_density')||'auto';}catch(_){}
  const seg=(id,cur,opts,fn)=>`<div class="set-seg" role="group" aria-labelledby="${id}">${opts.map(([v,l])=>`<button type="button" class="toggle-btn${cur===v?' active':''}" aria-pressed="${cur===v}" data-set-${fn}="${v}" data-on-click="${_on('_setUi',fn,v)}">${l}</button>`).join('')}</div>`;
  return`<section class="form-section set-card" aria-labelledby="set-h-pers"><h2 class="form-title" id="set-h-pers">${t('setPersonal')}</h2>
      <div class="ca-sub">${t('setPersonalSub')}</div>
      <div class="form-group"><label for="set-start">${t('setStartOn')}</label><select id="set-start" class="filter-select" data-on-change="${_on('_setStart',_P('value'))}"><option value="">${t('setStartUsual')}</option>${secs.map(k=>`<option value="${k}"${st===k?' selected':''}>${esc(_sectionName(k))}</option>`).join('')}</select></div>
      <div class="form-group"><label for="set-lang">${t('setLanguage')}</label><select id="set-lang" class="filter-select" data-on-change="${_on('_setLangPick',_P('value'))}">${LANGS_ST.map(l=>`<option value="${l.code}" lang="${l.code}"${S.lang===l.code?' selected':''}>${esc(l.label)}</option>`).join('')}</select></div>
      <fieldset class="set-tb"><legend class="set-k">${t('setTabBar')}</legend><div class="set-hint">${t('setTabBarHint')}</div>
        <div class="set-togs">${secs.map(k=>{const on=tb.includes(k);return`<label class="set-tog"><input type="checkbox" data-set-tb="${k}"${on?' checked':''}${!on&&full?' disabled':''} data-on-change="${_on('_setTabBar',k,_P('checked'))}"><span>${esc(_sectionName(k))}</span></label>`;}).join('')}</div>
        ${_tbMine()?`<button type="button" class="btn-sm btn-muted" id="set-tb-reset" data-on-click="${_on('_setTabBarReset')}">${t('setTabBarReset')}</button>`:''}</fieldset>
      <div class="set-k">${t('setFilters')}</div><div class="set-hint">${t('setFiltersHint')}</div>
      <button type="button" class="btn-sm btn-secondary" id="set-st-reset" data-on-click="${_on('_setFiltersReset')}">${t('setFiltersReset')}</button>
    </section>
    <section class="form-section set-card" aria-labelledby="set-h-disp"><h2 class="form-title" id="set-h-disp">${t('setDisplay')}</h2>
      <div class="ca-sub">${t('setDeviceSub')}</div>
      <div class="set-k" id="set-fs-l">${t('setTextSize')}</div>${seg('set-fs-l',fs,[['100','100%'],['115','115%'],['130','130%']],'fs')}
      <div class="set-k" id="set-dn-l">${t('setDensity')}</div>${seg('set-dn-l',dn,[['auto',t('setDnAuto')],['compact',t('setCompact')],['comfortable',t('setComfortable')]],'dn')}
      <div class="set-hint">${t('setDensityHint')}</div>
    </section>`;
}
// The topbar's switch (setLang); this page then draws itself again in the new language, once its pack is in.
function _setLangPick(v){
  setLang(v);renderSettings();
  Promise.resolve(_langLoaded(v)||loadLangPack(v)).then(()=>{if(S.lang===v&&S.staffTab==='settings'){renderSettings();const e=document.getElementById('set-lang');if(e)e.focus();}},()=>{});
}
function _setStart(v){_prefSet('start',v&&_staffSections().includes(v)?v:null);toast(t('setSaved'),'success');}
function _setTabBar(k,on){
  const cur=(_tbMine()||_n6uTbDef()).filter(x=>x!==k);
  if(on)cur.push(k);
  _prefSet('tabbar',cur.length?cur.slice(0,4):null);_tbRender();renderSettings();
}
function _setTabBarReset(){_prefSet('tabbar',null);_tbRender();renderSettings();}
function _setFiltersReset(){_stReset();toast(t('setFiltersDone'),'success');}
function _setUi(fn,v){
  try{if(fn==='fs')localStorage.setItem('cq_text_size',v);else if(v==='auto'){localStorage.removeItem('cq_staff_density');localStorage.removeItem('cq_density');}else{localStorage.setItem('cq_staff_density',v);localStorage.setItem('cq_density',v);S.queueDensity=v;}}catch(_){}
  _uiApply();renderSettings();
  const b=document.querySelector(`[data-set-${fn}="${v}"]`);if(b)b.focus();
}
// Theme and keyboard shortcuts (2026-10-09), their own block on This device. The theme is
// cq_staff_theme: light (the default), dark, booth (the high-contrast look for the booth in sun,
// cq_booth before) or system (follows the device's dark setting, live). The head script applies it
// before the first paint; html[data-staff-theme] only ever repaints the staff screens.
// cq_kb_off='1' turns every single-key shortcut off (WCAG 2.1.4); Ctrl/Cmd+K stays.
function _staffTheme(){
  let v='';try{v=localStorage.getItem('cq_staff_theme')||(localStorage.getItem('cq_booth')==='1'?'booth':'');}catch(_){}
  return['light','dark','booth','system'].includes(v)?v:'light';
}
// The head script follows the device's setting live while "system" is chosen.
function _setStaffTheme(v){
  if(!['light','dark','booth','system'].includes(v))return;
  try{localStorage.setItem('cq_staff_theme',v);localStorage.removeItem('cq_booth');}catch(_){}
  if(v==='system')v=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
  if(v==='light')document.documentElement.removeAttribute('data-staff-theme');else document.documentElement.setAttribute('data-staff-theme',v);
}
function _setKbOn(on){try{if(on)localStorage.removeItem('cq_kb_off');else localStorage.setItem('cq_kb_off','1');}catch(_){}}
function _setLookHtml(){
  const cur=_staffTheme(),kb=!_kbOff();
  return`<div class="set-look">
          <div class="form-group"><label for="set-theme">${t('setTheme')}</label>
            <select id="set-theme" aria-describedby="set-theme-hint" data-on-change="${_on('_setStaffTheme',_P('value'))}">${[['light','setThemeLight'],['dark','setThemeDark'],['booth','setBooth'],['system','setThemeSystem']].map(([v,k])=>`<option value="${v}"${cur===v?' selected':''}>${esc(t(k))}</option>`).join('')}</select>
            <small class="set-hint" id="set-theme-hint">${t('setThemeHint')}</small></div>
          <label class="set-tog"><input type="checkbox" id="set-kb"${kb?' checked':''} data-on-change="${_on('_setKbOn',_P('checked'))}"><span>${t('setKb')}<small class="set-hint">${t('setKbHint')}</small></span></label>
        </div>`;
}
// Message templates on Settings (admins): every message, English and Arabic, each starting from the
// text it is now (the admins' own, else the built-in one with its fill-ins showing).
function _tplSection(){
  if(!isAdmin())return'';
  if(S._tpl===undefined&&!_tplP){_tplLoad().then(()=>{if(S.staffTab==='settings'&&S._tpl!==undefined)renderSettings();});}
  return`<section class="form-section set-card set-wide" aria-labelledby="set-h-tpl"><h2 class="form-title" id="set-h-tpl">${t('tplTitle')}</h2>
    <div class="ca-sub">${t('tplSub')}</div>
    ${TPL.map(([g,list])=>`<div class="tpl-grp"><div class="set-k">${t(g)}</div>${list.filter(r=>_tplListed(r[0])).map(([id,lbl])=>{const own=_tplOwnAny(id);
      return`<button type="button" class="tpl-row" data-tpl="${id}" data-on-click="${_on('_tplOpen',id)}"><span>${t(lbl)}</span>${own?`<span class="tpl-own">${t('tplCustom')}</span>`:''}<span class="tpl-edit">${t('tplEdit')}</span></button>`;}).join('')}</div>`).join('')}
  </section>`;
}

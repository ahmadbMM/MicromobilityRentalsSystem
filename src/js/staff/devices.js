// ── Where an account is signed in (2026-12-31, migration 20261231171300; staff-parts/access.js) ──
// Settings > My account lists the person's own devices, a person's window in Team that person's (admins), and a rider's window
// the rider's (admins only; the rider sees none of it). A staff device is signed out one by one: each has a sign-in of its own.
// A rider's devices share one, so there the one button is Sign out everywhere.
const DV_PHONE='<path opacity=".35" d="M8 2h8a2.2 2.2 0 0 1 2.2 2.2v15.6A2.2 2.2 0 0 1 16 22H8a2.2 2.2 0 0 1-2.2-2.2V4.2A2.2 2.2 0 0 1 8 2Z"/><path d="M8 5h8v11.4H8zM10.6 18.2h2.8v1.7h-2.8z"/>';
const DV_PC='<path opacity=".35" d="M5.6 4h12.8A1.6 1.6 0 0 1 20 5.6v9.8H4V5.6A1.6 1.6 0 0 1 5.6 4Z"/><path d="M6.4 6.4h11.2V13H6.4zM1.8 16.8h20.4v.9a1.9 1.9 0 0 1-1.9 1.9H3.7a1.9 1.9 0 0 1-1.9-1.9v-.9Z"/>';
function _dvIc(os){return`<svg class="dv-ic" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="currentColor">${/^(windows|mac|linux)$/.test(os)?DV_PC:DV_PHONE}</svg>`;}
function _dvRowHtml(r,btn){
  const n=_commaJoin([_dvOs(r.os),DV_BR[r.br]].filter(Boolean)),nm=/^i(Phone|Pad)/.test(n)?n:n.charAt(0).toUpperCase()+n.slice(1);
  return`<li class="dv-row">${_dvIc(r.os)}<span class="dv-main"><b><bdi>${esc(nm)}</bdi>${r.nw&&!r.me?` <span class="dv-new">${esc(t('wsFNew'))}</span>`:''}</b><small>${esc(r.me?t('dvNow'):t(r.nw?'dvFirst':'dvLast').replace('{0}',_dvAtTxt(r.nw?r.first:r.last)))}</small></span>${btn||''}</li>`;
}
function _dvBtn(h,l,c,id,say){return`<button type="button" class="btn-sm ${c}"${id?` id="${id}"`:''}${say?` aria-label="${esc(say)}"`:''} data-on-click="${h}">${esc(l)}</button>`;}
// One person's list, in Settings (uid '': their own) or in their Team window.
async function _dvFill(id,uid){
  const h=document.getElementById(id);if(!h)return;
  const C=S._dvL||(S._dvL={}),k=uid||'me',had=C[k];
  if(had)_dvDraw(h,uid,had.rows);else h.innerHTML=_ldg();
  if(had&&Date.now()-had.at<5000)return;
  let r;try{if(!uid)await _dvBeat(!S._dvN);r=await sb.rpc('staff_devices',{p_user:uid||null});}catch(e){r={error:e};}
  const at=document.getElementById(id);if(!at||(uid&&at.closest('.tmx-win')&&at.closest('.tmx-win').getAttribute('data-win')!==uid))return;
  if(r&&r.error&&_rpcAbsent(r.error)){const sec=at.closest('section');if(sec)sec.remove();return;}
  const d=r&&!r.error&&r.data;
  if(!d||!Array.isArray(d.rows)){if(!had)at.innerHTML=_loadErr(t('errConnection'),_on(uid?'_dvPerson':'_dvCard',uid||null));return;}
  C[k]={rows:d.rows,at:Date.now()};_dvDraw(at,uid,d.rows);
}
function _dvDraw(h,uid,rows){
  const oth=rows.filter(r=>!r.me).length,ae=document.activeElement,fid=ae&&h.contains(ae)?ae.id:'';
  h.innerHTML=(rows.length?`<ul class="dv-list">${rows.map((r,i)=>{const nm=_dvOs(r.os);return _dvRowHtml(r,r.me?'':r.nw?_dvBtn(_on('_dvNotMe',r.sid,uid,r.os,r.br),t(uid?'dvNotThem':'dvNotMe'),'btn-red','dv-b'+i,t(uid?'dvNotThem':'dvNotMe')+': '+nm)
    :_dvBtn(_on('_dvEnd',r.sid,uid,r.os,r.br),t('zgOut'),'btn-muted','dv-b'+i,t('zgOut')+': '+nm));}).join('')}</ul>`:`<p class="dv-none">${t('dvNone')}</p>`)
    +(oth>1||(uid&&oth&&rows.length===oth)?`<button type="button" class="btn-secondary dv-all" id="dv-all" data-on-click="${_on('_dvEndAll',uid)}">${t(rows.length>oth?'dvAll':'dvAllO')}</button>`:'');
  if(fid){const f=document.getElementById(fid);if(f)f.focus({preventScroll:true});}
}
function _dvCard(){return _dvFill('set-dv','');}
function _dvPerson(uid){return _dvFill('tmx-dv',uid);}
function _dvAgain(uid){if(S._dvL)delete S._dvL[uid||'me'];return uid?_dvPerson(uid):_dvCard();}
async function _dvEnd(sid,uid,os,br){
  if(!await askConfirm({title:t('zgOut'),body:esc(t('dvEndQ').replace('{0}',_commaJoin([_dvOs(os),DV_BR[br]].filter(Boolean)))),confirmLabel:t('zgOut'),confirmClass:'btn-red'}))return;
  await _dvEndRpc({p_session:sid,p_user:uid||null,p_not_me:false});_dvAgain(uid);
}
async function _dvEndAll(uid){
  const a=uid&&_tmxAcct(uid),me=!uid||!!(a&&a.is_me);
  if(!await askConfirm({title:t(me?'dvAll':'dvAllO'),body:esc(me?t('dvAllQ'):t('dvAllOQ').replace('{0}',a?_tmxWho(a):'')),confirmLabel:t('zgOut'),confirmClass:'btn-red'}))return;
  if(!me&&!await _pinApprove(t('dvAllO')))return;
  await _dvEndRpc({p_session:null,p_user:uid||null,p_not_me:false});_dvAgain(uid);
}
// A rider's window, admins only.
async function _dvRider(cid,repaint){
  let A=S._dvR;if(!A||A.cid!==cid||!repaint)A=S._dvR={cid,d:null};
  _dvRiderPaint();if(A.d||A.busy||!sb||!isAdmin())return;
  A.busy=true;let r;try{r=await sb.rpc('staff_customer_devices',{p_customer:cid});}catch(e){r={error:e};}
  A.busy=false;A.no=!!(r&&r.error&&_rpcAbsent(r.error));A.err=!!(r&&r.error);A.d=(r&&!r.error&&r.data)||{rows:[]};
  if(S._dvR===A)_dvRiderPaint();
}
function _dvRiderPaint(){
  const A=S._dvR,h=document.getElementById('ah-dv');if(!A||!h)return;
  const L=(A.d&&A.d.rows)||[];
  h.innerHTML=!A.d?_ldg():A.no?`<div class="ah-empty">${t('dbPending')}</div>`:A.err?_loadErr(t('errConnection'),_on('_dvRider',A.cid))
    :(L.length?`<ul class="dv-list">${L.map(r=>_dvRowHtml(r)).join('')}</ul>`:`<div class="ah-empty">${t(A.d.any?'dvNoneYet':'dvNone')}</div>`)
      +(A.d.any?`<button type="button" class="btn-sm btn-secondary dv-all" id="ah-dv-out" data-on-click="${_on('_dvRiderOut',A.cid)}">${t('dvAllO')}</button>`:'');
}
async function _dvRiderOut(cid){
  const c=_custById(cid);
  if(!await askConfirm({title:t('dvAllO'),body:esc(t('dvAllOQ').replace('{0}',(c&&c.name)||'—')),confirmLabel:t('zgOut'),confirmClass:'btn-red'}))return;
  if(!await _pinApprove(t('dvAllO')))return;
  let r;try{r=await sb.rpc('staff_customer_sign_out',{p_customer:cid});}catch(e){r={error:e};}
  if(r&&r.error){toast(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error),'error');return;}
  _dvRider(cid);
}

// ── The password asked once more (_reauth, _rauRpc and _rauAsk in the core; _rauAsk is answered through S._rauD once the server took it) ──
function _on__rau_1(event,el){if(event.key==='Enter')_rauGo()}
function _rauOpen(){
  let m=document.getElementById('rau-modal');if(!m){m=document.createElement('div');m.id='rau-modal';document.body.appendChild(m);}
  m.style.cssText='position:fixed;inset:0;z-index:9600;display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto;background:rgba(0,0,0,.6)';
  m.innerHTML=`<div class="pin-box" role="dialog" aria-modal="true" aria-labelledby="rau-ttl">
    <div class="pin-title" id="rau-ttl">${t('rauTitle')}</div>
    <input id="rau-pwd" class="pin-in10" type="password" ${PW_AT} autocomplete="current-password" aria-labelledby="rau-ttl" aria-describedby="rau-err" data-on-keydown="${_on('_on__rau_1',_EV,_EL)}">
    <div id="rau-err" class="pin-err" role="alert"></div>
    <button type="button" class="btn-primary pin-w100" id="rau-go" data-on-click="${_on('_rauGo')}">${t('confirmBtn')}</button>
    <button type="button" class="pin-cancel" data-on-click="${_on('_rauEnd',false)}">${t('cancelBtn')}</button></div>`;
  setTimeout(()=>{const i=document.getElementById('rau-pwd');if(i)i.focus();},50);
}
async function _rauGo(){
  const D=S._rauD,i=document.getElementById('rau-pwd'),b=document.getElementById('rau-go');if(!D||!i||b.disabled)return;
  const say=k=>{const e=document.getElementById('rau-err');if(e)e.textContent=t(k);i.focus();};
  if(!i.value){say('rauBad');return;}
  b.disabled=true;let r;try{r=await sb.rpc('staff_reauth',{p_password:i.value});}catch(e){r={error:e};}
  b.disabled=false;if(S._rauD!==D)return;
  const d=r&&!r.error&&r.data;
  if(d&&d.ok===true){_rauEnd(true);return;}
  if(d&&d.error==='password')i.value='';
  say(!d?'errConnection':d.error==='locked'?'rauLocked':'rauBad');
}
function _rauEnd(ok){
  const D=S._rauD,m=document.getElementById('rau-modal');if(m)m.remove();if(!D)return;S._rauD=null;
  try{if(D.back&&document.contains(D.back))D.back.focus({preventScroll:true});}catch(_){}
  D.res(ok===true);
}

// ── Settings > Personal data (2026-12-31): the record of what is kept about riders ──
// Where each thing is, which roles the database lets open it, how long it stays (Settings > Business > How long logs are kept) and
// what the last clean-up removed (staff_data_register). One table, printed as one page. When a place, a right or a period
// changes in the code or the database, its line here changes with it.
function _pdrRoles(k){
  const L=k==='staff'?STAFF_ROLES.filter(r=>r!=='volunteer'&&r!=='bikecrew'):STAFF_ROLES.filter(r=>_roleTabs(r).includes(k)); // staff: is_staff() on customers, less the first-names-only accounts
  return _commaJoin(L.map(r=>_roleLabel(r)));
}
function _pdrRows(d){
  const R=_biz('retention',null)||{},yrs=Number(R.anon_years)||0,p=(d&&d.purge)||{};
  const acc=[yrs?t('pdrKYears').replace('{0}',yrs):t('pdrKNo'),R.del_auto===true?t('pdrKAsk'):''].filter(Boolean).join(' '),gone=d&&d.purge?t('pdrGAnon').replace('{0}',Number(p.anon)||0):'—',all=_pdrRoles('staff');
  return[['pdrNames','pdrWBoth',all,acc,gone],['pdrPhones','pdrWBoth',all,acc,gone],['pdrBorn','pdrWAcc',all,acc,gone],['accPgEmergency','pdrWAcc',all,acc,gone],['btTitle','pdrWAcc',all,acc,gone],
    ['pdrPhotos','pdrWLink',all,acc,gone],['pdrDesk','pdrWPriv',all,t('pdrKNo'),'—'],['pdrProof','pdrWOrder',_pdrRoles('merch'),t('pdrKProof'),'—'],
    ['pdrBadge','pdrWReq',_pdrRoles('badgereq'),t('pdrKAnswer'),'—'],['dvDevs','pdrWAcc',_roleLabel('admin'),acc,gone]].map(([a,b,...r])=>[t(a),t(b),...r]);
}
function _pdrTable(d,cls){ // the printed page's first column is an ordinary cell: a sheet's th is its heading row's look
  const H=['pdrWhat','pdrWhere','pdrWho','pdrKept','pdrGone'].map(k=>t(k));
  return`<table class="${cls}"><thead><tr>${H.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${_pdrRows(d).map(r=>`<tr>${cls==='pdr-rep'?`<td><b>${esc(r[0])}</b></td>`:`<th scope="row">${esc(r[0])}</th>`}${r.slice(1).map((c,i)=>`<td data-l="${esc(H[i+1])}"><span>${esc(c)}</span></td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function _pdrLast(d){
  if(!d||!d.purge_at)return t('pdrNever');
  const p=d.purge||{},n=RET_KEYS.filter(([k])=>Number(p[k])>0).map(([k,l])=>t(l)+': '+Number(p[k]));
  return t('pdrLast').replace('{0}',fmtStamp(d.purge_at))+(n.length?' · '+n.join(' · '):'');
}
async function _pdrFill(){
  const h=document.getElementById('pdr-box');if(!h)return;
  if(S._pdr)_pdrDraw(h);else h.innerHTML=_ldg();
  let r;try{r=await sb.rpc('staff_data_register');}catch(e){r={error:e};}
  const at=document.getElementById('pdr-box');if(!at)return;
  if(r&&r.error){if(!S._pdr)at.innerHTML=_rpcAbsent(r.error)?`<div class="tm-note">${t('dbPending')}</div>`:_loadErr(t('errConnection'),_on('_pdrFill'));return;}
  S._pdr=(r&&r.data)||{};_pdrDraw(at);
}
function _pdrDraw(h){
  const d=S._pdr,n=Number(d.open_photos)||0,m=S._pdrMv;
  h.innerHTML=`<section class="form-section set-card set-wide pdr" aria-labelledby="pdr-h"><h2 class="form-title" id="pdr-h">${t('pdrTab')}</h2>
    <div class="pdr-line"><span id="pdr-last">${esc(_pdrLast(d))}</span></div>
    ${_pdrTable(d,'pdr-tbl')}
    ${n&&isAdmin()?`<div class="pdr-line"><span id="pdr-mv" role="status">${esc(m?t('pdrMoved').replace('{0}',m.n).replace('{1}',m.of):t('pdrOpenN').replace('{0}',n))}</span><button type="button" class="btn-sm btn-secondary" id="pdr-move" data-on-click="${_on('_pdrMove')}"${m?' disabled':''}>${t('pdrMove')}</button></div>`:''}
    <div class="pdr-acts"><button type="button" class="btn-primary" id="pdr-print" data-on-click="${_on('_pdrPrint')}">${t('eonPrint')}</button>${isAdmin()?`<button type="button" class="btn-secondary" data-on-click="${_on('_pdrPeriods')}">${t('pdrPeriods')}</button>`:''}</div></section>`;
}
function _pdrPeriods(){setSettingsView('business');setTimeout(()=>{const h=document.getElementById('biz-h-ret');if(h)h.scrollIntoView({block:'start'});},60);}
function _pdrPrint(){
  const html=_reportShell({rid:'pdr',kind:esc(t('pdrTab')),title:esc(t('pdrTab')),subtitle:esc(t('pdrSub')),maxWidth:'1100px',body:_pdrTable(S._pdr,'pdr-rep')+`<p>${esc(_pdrLast(S._pdr))}</p>`});
  if(!_openReport(html,1200,800))toast(t('repPopupBlocked'),'info');
}
// The older desk pictures, one after another: read by its link, kept in the private store under a new name, then every row that
// names it names the copy (staff_photo_private), and the old file goes with the photos' own clean-up. Stopped half way, the rest stay as they were.
async function _pdrMove(){
  if(!isAdmin()||S._pdrMv||!await askConfirm({title:t('pdrMove'),body:esc(t('pdrMoveQ')),confirmLabel:t('pdrMove'),confirmClass:'btn-primary'}))return;
  if(!await _pinApprove(t('pdrMove')))return;
  let r;try{r=await sb.rpc('staff_photos_open');}catch(e){r={error:e};}
  const L=r&&!r.error&&r.data&&r.data.urls;if(!Array.isArray(L)){toast(_rpcSay(r&&r.error),'error');return;}
  const M=S._pdrMv={n:0,of:L.length},say=()=>{const e=document.getElementById('pdr-mv');if(e)e.textContent=t('pdrMoved').replace('{0}',M.n).replace('{1}',M.of);const b=document.getElementById('pdr-move');if(b)b.disabled=true;};
  say();let bad=0;
  for(const u of L){
    try{
      const q=await fetch(u,{cache:'no-store'});if(!q.ok)throw new Error('read '+q.status);
      const b=await q.blob(),ty=/^image\/(jpeg|png|webp)$/.test(b.type)?b.type:'image/jpeg',path='p/'+uid().replace(/[^A-Za-z0-9_-]/g,'')+'.'+{'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[ty];
      const up=await sb.storage.from('staffphotos').upload(path,b,{contentType:ty,upsert:false,cacheControl:'300'});if(up.error)throw up.error;
      const w=await sb.rpc('staff_photo_private',{p_old:u,p_new:SUPABASE_URL+SPH+path});if(w.error)throw w.error;
      M.n++;bad=0;
    }catch(e){_logError('desk picture move: '+String((e&&e.message)||e),'settings',true);if(++bad>=3)break;} // three in a row: the signal or the store, not one picture
    say();
  }
  logAction(_lgw(()=>t('pdrMove')+': '+t('pdrMoved').replace('{0}',M.n).replace('{1}',M.of)));
  S._pdrMv=null;if(M.n<M.of)toast(t('pdrMoved').replace('{0}',M.n).replace('{1}',M.of),'warning');_pdrFill();
}

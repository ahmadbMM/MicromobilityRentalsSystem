// ── Check this phone (sc L02) and the desk report (sc M04): the measure part, fetched the first time either opens ────
// Check this phone, before the doors open (Settings > This device, and the opening checklist's scanner line): the camera
// starts, a reader is there (BarcodeDetector for QR, or jsQR loaded), sound is on (Play a tone), the phone is online and
// nothing waits in the desk outbox; then a test ticket (MMT-<this phone>) is read through the real scanner, from another
// phone's screen or a printed one (_scmSeen answers it). A centred sheet on the desk sheet's host.
function _scmSheet(title){
  let m=document.getElementById('desk-sheet');
  if(!m){m=document.createElement('div');m.id='desk-sheet';document.body.appendChild(m);}
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_scmBg',_EV,_EL)}"><div class="confirm-box dk-sheet" role="dialog" aria-modal="true" aria-labelledby="scm-t">
    <div class="chrome-dh10"><h2 class="chrome-dt" id="scm-t">${esc(title)}</h2><button type="button" data-on-click="${_on('_scmClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody dk-sheet-body" id="scm-body"></div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_scmClose')}">${t('closeBtn')}</button></div></div></div>`;
  try{m.querySelector('.x-close').focus();}catch(_){}
}
function _scmBg(event,el){if(event.target===el)_scmClose();}
function _scmClose(){
  document.removeEventListener('scm-test',_scmChkPaint);S._scmC=null;
  const m=document.getElementById('desk-sheet');if(m){m.style.display='none';m.innerHTML='';}
  const f=S._scmFrom;S._scmFrom=null;try{if(f&&f.isConnected)f.focus();}catch(_){}
}
function _scmChkOpen(){
  S._scmFrom=document.activeElement;S._scmC={cam:null,rd:null};
  _scmSheet(t('scmChkBtn'));document.addEventListener('scm-test',_scmChkPaint);
  _scmChkPaint();_scmChkRun(S._scmC);
}
async function _scmChkRun(C){
  try{if('BarcodeDetector' in window){const f=await window.BarcodeDetector.getSupportedFormats();if(f.includes('qr_code'))C.rd='ok';}}catch(_){}
  if(C.rd!=='ok')try{await _loadJsQR();C.rd=window.jsQR?'ok':'no';}catch(_){C.rd='no';}
  if(S._scmC===C)_scmChkPaint();
  if(_scanStream)C.cam='ok';
  else try{const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});st.getTracks().forEach(x=>x.stop());C.cam='ok';}
  catch(e){C.cam=e&&(e.name==='NotAllowedError'||e.name==='SecurityError')?'deny':'no';}
  if(S._scmC===C)_scmChkPaint();
}
function _scmChkPaint(){
  const b=document.getElementById('scm-body'),C=S._scmC;if(!b||!C)return;
  const li=(ok,l,why,act)=>`<li class="scm-li ${ok==null?'scm-w':ok?'scm-ok':'scm-no'}">${_artIcon(ok==null?'clock':ok?'check':'warn',18)}<span class="scm-l"><b>${esc(l)}</b><small>${esc(why)}</small></span>${act||''}</li>`;
  const btn=(fn,l,cls)=>`<button type="button" class="btn-sm ${cls||'btn-secondary'}" data-on-click="${_on(fn)}">${esc(l)}</button>`;
  const net=!_isOffline(),q=_DQ.length,snd=!_scanMute,test=!!S._scmTest&&Date.now()-S._scmTest<36e5;
  const st=(v,bad)=>v==null?t('scmWait'):v==='ok'?t('scmOk'):bad(v);
  b.innerHTML=`<p class="ca-sub">${esc(t('scmChkSub'))}</p><ul class="scm-list">
    ${li(C.cam==null?null:C.cam==='ok',t('scmCam'),st(C.cam,v=>t(v==='deny'?'scanCamDenied':'scanCamError')))}
    ${li(C.rd==null?null:C.rd==='ok',t('scmRead'),st(C.rd,()=>t('scmReadNo')))}
    ${li(snd,t('scmSnd'),snd?t('scmOk'):t('scmSndOff'),btn('_scmTone',t('scmTone')))}
    ${li(net,t('scmNet'),net?t('scmOk'):t('scmOff'))}
    ${li(!q,t('scmOut'),q?t('dqChip').replace('{0}',q):t('scmOk'),q?btn('_dqOpen',t('scmSee')):'')}
    ${li(test||null,t('scmTest'),test?t('scmTestOk'):t('scmTestNot'),btn('_scmTestGo',t('scmTestGo'),'btn-primary'))}
  </ul><div class="scm-qr">${ticketQR('MMT-'+String(_deviceId()).replace(/[^a-z0-9]/gi,'').slice(0,12),132)}<small>${esc(t('scmTestHint'))}</small></div>`;
}
function _scmTone(){if(_scanMute)toggleScanMute();_scanTone('ok');_scmChkPaint();}
function _scmTestGo(){_scmClose();openScanModal();}
// The desk report of a ride (Reports > Rides): check-ins by the way they were made with their median seconds, the Express
// share, the failed scans by reason, the busiest ten minutes and what was still owed. staff_desk_report gives the ways and
// the failed scans from every device; a database without it gives this phone's own lines (said under the figures).
const _SCM_V={cam:'scmVcam',gun:'scmVgun',search:'scmVsearch',row:'scmVrow',bulk:'scmVbulk',express:'scmVexpress',door:'scmVdoor',walkin:'scmVwalkin'};
const _SCM_R={not_found:'scmRnf',other_day:'scmRday',refused:'scmRref',cancelled:'scmRcx',noshow:'scmRns',done:'scmRdone',already_in:'scmRin',camera_error:'scmRcam',reader_error:'scmRrd',not_ours:'scmRno',other:'scmRoth'};
function _scmMed(l){return l.length?_tmbMed(l):null;}
function _scmMine(ids){
  const by={};
  for(const x of S.fullLog||[]){const m=x&&x.m;if(!m||m.kind!=='checkin'||!ids.has(String(m.entity_id)))continue;const w=by[m.via||'?']||(by[m.via||'?']={n:0,s:[]});w.n++;if(m.secs>0)w.s.push(m.secs);}
  const f={};for(const x of _scmGet())if(ids.sid===x.session_id)f[x.reason]=(f[x.reason]||0)+1;
  return{ways:Object.entries(by).map(([v,w])=>({v,n:w.n,med:_scmMed(w.s)})),fails:Object.entries(f).map(([r,n])=>({r,n}))};
}
async function _scmRepOpen(sid){
  const s=_sessGet(sid);if(!s)return;
  let r;try{r=await sb.rpc('staff_desk_report',{p_session:String(s.id)});}catch(e){r={error:e};}
  const miss=!!(r&&r.error&&_rpcAbsent(r.error));
  if(r&&r.error&&!miss){toast(_errMessage(r.error),'error');return;}
  const rows=_qBySession().get(s.id)||[],ids=new Set(rows.map(e=>String(e.id)));ids.sid=String(s.id);
  const d=miss?_scmMine(ids):(r&&r.data)||{},ways=(d.ways||[]).slice().sort((a,b)=>b.n-a.n),fails=(d.fails||[]).slice().sort((a,b)=>b.n-a.n);
  const inn=rows.filter(e=>(e.status==='active'||e.status==='done')&&e.checkedInAt),tot=ways.reduce((n,w)=>n+(Number(w.n)||0),0);
  const ex=ways.find(w=>w.v==='express'),share=tot?Math.round((ex?ex.n:0)*100/tot)+'%':'—';
  // the busiest ten minutes: the most check-ins inside any ten minutes, from the first of them
  const ts=inn.map(e=>Date.parse(e.checkedInAt)).filter(Number.isFinite).sort((a,b)=>a-b);let best=0,at=null;
  for(let i=0,j=0;j<ts.length;j++){while(ts[j]-ts[i]>=6e5)i++;if(j-i+1>best){best=j-i+1;at=ts[i];}}
  const hm=x=>_fmtD(new Date(x),{hour:'2-digit',minute:'2-digit',timeZone:KSA_TZ});
  const free=_freeSessIds.has(s.id),owed=inn.map(e=>free||e.paid?0:Math.max(0,_bookingAmount(e)-_walPaid(e))).filter(x=>x>0);
  const tile=(n,l,dark)=>`<div class="total-item${dark?' dark':''}"><span class="total-num">${n}</span><span class="total-lbl">${esc(l)}</span></div>`;
  const tb=(h,list)=>`<table><thead><tr>${h.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${list.length?list.join(''):`<tr><td colspan="${h.length}">${esc(t('scmNone'))}</td></tr>`}</tbody></table>`;
  const body=`<div class="totals">${tile(inn.length,t('scmIn'),1)}${tile(share,t('scmExp'))}${tile(best?`${best} <small>${hm(at)}</small>`:'—',t('scmBusy'))}${tile(`${owed.length}${owed.length?' &middot; '+_rpAmt(owed.reduce((a,b)=>a+b,0)):''}`,t('scmOwed'))}</div>
    <section><h2>${esc(t('scmWay'))}</h2>${tb([t('scmWay'),t('scmN'),t('scmMed')],ways.map(w=>`<tr><td>${esc(_SCM_V[w.v]?t(_SCM_V[w.v]):'—')}</td><td>${Number(w.n)||0}</td><td>${w.med==null?'—':Number(w.med)}</td></tr>`))}</section>
    <section><h2>${esc(t('scmFails'))}</h2>${tb([t('scmWhy'),t('scmN')],fails.map(f=>`<tr><td>${esc(_SCM_R[f.r]?t(_SCM_R[f.r]):String(f.r||''))}</td><td>${Number(f.n)||0}</td></tr>`))}</section>`;
  _openReport(_reportShell({rid:'deskrep',kind:t('scmRep'),title:esc(_evName(s)),subtitle:esc(_sessLabel(s)),opts:{sid:String(s.id)},note:miss?esc(t('scmLocal')):'',body}),1100,760);
}

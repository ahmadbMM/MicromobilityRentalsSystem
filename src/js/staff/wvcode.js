// ── The waiver on the rider's own phone, from a code (31 December 2026; migration 20261231170200) ──
// Show a code, beside "Agree on this device" in the check-in: staff_waiver_code makes one code for one booking (works once, 15
// minutes) and the pop-up draws it as a QR to the waiver's own page (/#wv=), where the rider reads the same text in their phone's
// language and agrees. The desk closes the pop-up and goes on: the bookings with a code out are looked at every few seconds (at
// once when the row arrives on the live channel), and the warning leaves the check-in and the roster by itself. A blood donation
// has a text for donors and one for visitors, so it stays on the desk's device.
function _wvcOpen(id){
  const e=_qGet(id);if(!_dkYNoWv(e))return;
  S._wvc={id,st:'load'};_wvcDraw();return _wvcAsk();
}
async function _wvcAsk(){
  const C=S._wvc;if(!C||C.busy)return;
  C.busy=true;C.st='load';_wvcDraw();
  let r;try{[r]=await Promise.all([sb.rpc('staff_waiver_code',{p_entry_id:C.id}),_loadQrcode()]);}catch(e){r={error:e||{message:'failed'}};}
  C.busy=false;if(S._wvc!==C)return;
  const d=r&&r.data||{};
  if(r&&r.error&&_rpcAbsent(r.error)){S._wvcGone=true;C.st='err';C.msg=t('dbPending');}
  else if(!r||r.error){C.st='err';C.msg=r&&r.error?_errMessage(r.error):t('errSomethingWrong');}
  else if(d.done)return _wvcGot([C.id]);
  else if(d.ok&&d.code&&window.qrcode){C.st='ask';C.code=String(d.code);C.until=Date.parse(d.until)||Date.now()+9e5;(S._wvcW=S._wvcW||new Map()).set(C.id,C.until+2e4);_wvcTick();}
  else{C.st='err';C.msg=t(d.ok?'errNoInternet':d.error==='busy'?'wvcBusy':'wvcNot');}
  _wvcDraw();
}
function _wvcX(){S._wvc=null;closeConfirm();}
function _wvcBg(event,el){if(event.target===el)_wvcX();}
function _wvcDraw(){
  const C=S._wvc,m=document.getElementById('confirm-modal'),e=C&&_qGet(C.id);if(!C||!m)return;
  if(C.drawn&&!m.querySelector('.wvc-box')){S._wvc=null;return;} // closed with Back or Escape, or another pop-up took its place
  C.drawn=true;
  const first=String(e&&e.name||'').trim().split(/\s+/)[0]||'',st=C.st;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_wvcBg',_EV,_EL)}"><div class="confirm-box wvc-box" role="dialog" aria-modal="true" aria-labelledby="wvc-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="wvc-t">${esc(t('wvcTitle'))} · <bdi>${esc(first)}</bdi></div><button type="button" data-on-click="${_on('_wvcX')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    ${st==='ask'?`<div class="wvc-qr"${_qrTap(CA_SITE+'/#wv='+C.code,t('wvcTitle'),true)}>${QR.svg(CA_SITE+'/#wv='+C.code,{size:240,margin:4,pad:6,dark:'#000000',light:'#ffffff',label:t('wvcTitle')})}</div><p class="wvc-do">${esc(t('wvcScan'))}</p>`:''}
    <p class="wvc-st wvc-${st}" role="status">${st==='done'?_tk(16)+' ':''}${esc(st==='load'?t('loadingLabel'):st==='ask'?t('wvcUntil').replace('{0}',_isoR(_tkHm(new Date(C.until).toISOString()))):st==='done'?t('wvcDone'):st==='over'?t('wvcOver'):C.msg||t('errSomethingWrong'))}</p>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_wvcX')}">${esc(t('closeBtn'))}</button>${st==='over'||(st==='err'&&!S._wvcGone)?`<button type="button" class="btn-primary" id="wvc-new" data-on-click="${_on('_wvcAsk')}">${esc(t(st==='over'?'wvcNew':'retryBtn'))}</button>`:''}</div>
  </div></div>`;
}
// The bookings whose code is out, until each is agreed or its time is over, with the pop-up open or closed.
function _wvcTick(){if(S._wvcT||!S._wvcW||!S._wvcW.size)return;S._wvcT=setTimeout(()=>{S._wvcT=0;_wvcLook();},6000);}
async function _wvcLook(){
  const W=S._wvcW,now=Date.now(),here=i=>{const e=_qGet(i);return!!(e&&e.waiverVersion);};
  let got=[...W.keys()].filter(here);
  const ask=[...W.keys()].filter(i=>!here(i));
  if(ask.length&&document.visibilityState==='visible'&&S._staffAuthed){
    let r;try{r=await sb.from('queue_entries').select('id,waiver_version').in('id',ask);}catch(e){r=null;}
    if(r&&!r.error)(r.data||[]).forEach(x=>{if(x&&x.waiver_version&&W.has(x.id)){const e=_qGet(x.id);if(e)e.waiverVersion=x.waiver_version;got.push(x.id);}});
  }
  if(got.length)_wvcGot(got);
  W.forEach((till,i)=>{if(till<now){W.delete(i);const C=S._wvc;if(C&&C.id===i&&C.st==='ask'){C.st='over';_wvcDraw();}}});
  _wvcTick();
}
// Agreed: the line in the check-in turns into the tick where it stands (nothing being typed is redrawn), the roster's mark goes.
function _wvcOkLine(i){return S._wvcOk&&S._wvcOk.has(i)?`<div class="ci-wvok" role="status">${_tk(12)} <span>${esc(t('wvcDone'))}</span></div>`:'';} // and it stays there when the check-in is drawn again
function _wvcGot(ids){
  ids.forEach(i=>{if(S._wvcW)S._wvcW.delete(i);
    (S._wvcOk=S._wvcOk||new Set()).add(i);
    document.querySelectorAll('#checkin-modal .ci-nowv').forEach(x=>{if(x.getAttribute('data-wvn')===i)x.outerHTML=_wvcOkLine(i);});});
  const C=S._wvc;if(C&&ids.includes(C.id)){C.st='done';_wvcDraw();}
  renderStaffQueue();_reloadRows(ids).catch(()=>{});
}

function _fpwPhone(p){const d=String(p||'').replace(/\D/g,'');return /^9665\d{8}$/.test(d)?'0'+d.slice(3):String(p||'');} // as riders know it (05...)
function _fpwRows(q){
  const ws=String(q||'').trim().split(/\s+/).filter(Boolean);if(!ws.length)return[];
  const f=_dkXF(ws[0]);
  return(S.customers||[]).filter(c=>c&&!c.merged_into&&!c.archived_at&&ws.every(w=>_dkXAcctHit(c,w)))
    .sort((a,b)=>(_dkXF(b.name).startsWith(f)?1:0)-(_dkXF(a.name).startsWith(f)?1:0)||_cmpS(a.name||'',b.name||''));
}
function _fpwListHtml(){
  const q=S._fpwQ||'';if(!q.trim())return'';
  const all=_fpwRows(q),rows=all.slice(0,FPW_MAX);
  if(!rows.length)return (S.customers||[]).length?_emptyState(esc(t('pwfNone')),{icon:'key'}):skeletonList(); // no accounts on the device yet: they are on their way
  return rows.map(c=>{
    const ph=_waNum(c)||c.phone||'',em=c.email&&!_isRelay(c.email)?c.email:'';
    return`<div class="fpw-row" data-cust="${esc(c.id)}"><div class="fpw-who"><div class="fpw-name">${esc(c.name||'—')}</div><div class="fpw-meta">${ph?`<span dir="ltr">${esc(_fpwPhone(ph))}</span>`:''}${em?`<span dir="ltr">${esc(em)}</span>`:''}</div></div><button type="button" class="btn-primary fpw-go"${S._fpwBusy?' disabled':''} data-on-click="${_on('_fpwAsk',c.id)}">${esc(t('pwfNew'))}</button></div>`;
  }).join('')+(all.length>rows.length?`<div class="fpw-more">${esc(t('pwfMore').replace('{0}',all.length-rows.length))}</div>`:'');
}
function _fpwPaint(){const h=document.getElementById('fpw-list');if(h&&S.staffTab==='forgotpw')h.innerHTML=_fpwListHtml();}
function _fpwQIn(v){S._fpwQ=String(v||'');_debRender('fpw',_fpwPaint,120);}
function renderForgotPw(){
  const el=document.getElementById('tab-forgotpw');if(!el)return;
  if(!_fpwOk()){el.innerHTML=_secHead(esc(t('pwfTitle')))+_emptyState(esc(t('scYRoleNo')),{icon:'key'});return;}
  el.innerHTML=`${_secHead(esc(t('pwfTitle')))}
    <div class="fpw-box"><input type="search" id="fpw-q" class="fpw-q" value="${esc(S._fpwQ||'')}" placeholder="${esc(t('pwfSearchPh'))}" aria-label="${esc(t('pwfSearchPh'))}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="search" data-on-input="${_on('_fpwQIn',_P('value'))}"></div>
    <div id="fpw-list" class="fpw-list" aria-live="polite">${_fpwListHtml()}</div>`;
  const i=document.getElementById('fpw-q');if(i){try{i.focus();i.select();}catch(_){}} // the section opens ready to type
}
// New password (2026-12-27, the owner's card 6): a one-use sign-in link to send on WhatsApp, the same as a QR code for a rider who
// is at the desk, or a temporary password as before. A way in of this part (scripts/split-staff.mjs): the account editor opens it too.
function _fpwAsk(id){
  if(!_fpwOk()||S._fpwBusy)return;
  const c=(S.customers||[]).find(x=>String(x.id)===String(id));if(!c)return;
  const ph=_waNum(c)||c.phone||'',b=(cls,fn,k,...a)=>`<button type="button" class="${cls}" data-on-click="${_on(fn,c.id,...a)}">${esc(t(k))}</button>`;
  _fpwDlg(t('pwfAskT').replace('{0}',c.name||''),`<div class="chrome-dbody">${esc(ph?t('slAskB').replace('{0}','\u2066'+_fpwPhone(ph)+'\u2069'):t('slAskNo'))}</div>
    <div class="fpw-acts">${ph?b('btn-primary','_fpwLink','slLink','link'):''}${b(ph?'btn-secondary':'btn-primary','_fpwLink','slQr','qr')}${b('btn-secondary','_fpwPwdAsk','slPwd')}</div>`);
}
function _fpwDlg(title,body){
  const m=document.getElementById('confirm-modal');if(!m)return;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_confirmDialog_1',_EV,_EL)}"><div class="confirm-box fpw-dlg" role="dialog" aria-modal="true" aria-labelledby="fpw-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="fpw-t">${esc(title)}</div><button type="button" data-on-click="${_on('closeConfirm')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    ${body}</div></div>`;
  const f=m.querySelector('.fpw-dlg .btn-primary')||m.querySelector('.x-close');if(f)try{f.focus({preventScroll:true});}catch(_){}
}
async function _fpwLink(id,kind){
  if(!_fpwOk()||S._fpwBusy)return;
  const c=(S.customers||[]).find(x=>String(x.id)===String(id));if(!c)return;
  S._fpwBusy=true;closeConfirm();_fpwPaint();
  let r;
  try{
    if(kind==='qr')await _loadQrcode();
    if(kind==='qr'&&!window.qrcode)r={error:{message:'network error'},net:true}; // no code is made that could not be shown
    else r=await sb.rpc('staff_signin_link',{p_customer:c.id,p_kind:kind,p_said:S.staffTab==='forgotpw'?String(S._fpwQ||'').trim().slice(0,120):null}); // what the rider typed, when staff searched by it
  }catch(e){r={error:e};}
  S._fpwBusy=false;_fpwPaint();
  const d=r&&!r.error&&r.data;
  if(!d||d.ok!==true||!/^[0-9a-f]{48}$/.test(d.code||'')){toast(r&&r.error?(_rpcAbsent(r.error)?t('dbPending'):r.net?t('errConnection'):_scYSay(r.error)):t(d&&d.error==='gone'?'errAccountNotFound':d&&d.error==='denied'?'scYRoleNo':'errConnection'),'error');return;}
  const url=CA_SITE+'/reset#'+d.code; // the server writes the log's line; the code is in no log
  if(kind==='qr'){_fpwQr(c,url,d.ends_at);return;}
  const open=globalThis['_tp'+'MsgOpen'];if(typeof open==='function')open(c.name||'','',_waNum(c)||c.phone||'','',url,d.lang);
}
// The code on the desk's screen, for the rider's own camera; ten minutes later it is taken off.
function _fpwQr(c,url,ends){
  const at=new Date(Date.parse(ends)+3*3600e3).toISOString().slice(11,16); // Saudi time
  _fpwDlg(t('slQrT').replace('{0}',c.name||''),`<div class="fpw-qr"${_qrTap(url,t('slQrT').replace('{0}',c.name||''),true)}>${QR.svg(url,{size:260,margin:4,pad:6,label:t('slQrT').replace('{0}',c.name||'')})}</div><div class="fpw-qrs">${esc(t('slQrDo').replace('{0}','\u2068'+fmt12h(at)+'\u2069'))}</div>`);
  const q=document.querySelector('#confirm-modal .fpw-qr');
  setTimeout(()=>{if(q&&q.isConnected)q.parentNode.innerHTML=q.parentNode.firstElementChild.outerHTML+`<div class="chrome-dbody" role="status">${esc(t('slQrOut'))}</div><div class="fpw-acts"><button type="button" class="btn-primary" data-on-click="${_on('_fpwLink',c.id,'qr')}">${esc(t('slQrNew'))}</button></div>`;},6e5);
}
function _fpwPwdAsk(id){
  if(!_fpwOk()||S._fpwBusy)return;
  const c=(S.customers||[]).find(x=>String(x.id)===String(id));if(!c)return;
  const ph=_waNum(c)||c.phone||'';
  confirmDialog({title:t('pwfAskT').replace('{0}',c.name||''),body:esc(ph?t('pwfAskB').replace('{0}',_fpwPhone(ph)):t('pwfAskNoPh')),confirmLabel:esc(t('pwfNew')),confirmClass:'btn-primary',onConfirm:()=>{_fpwDo(c.id);}});
}
async function _fpwDo(id){
  if(!_fpwOk()||S._fpwBusy)return;
  const c=(S.customers||[]).find(x=>String(x.id)===String(id));if(!c)return;
  S._fpwBusy=true;_fpwPaint();
  const pwd=_genTempPwd();let r; // made here, never typed: nobody chooses or already knows it
  try{r=await sb.rpc('staff_set_customer_temp_password',{p_customer_id:c.id,p_new_pwd:pwd});}catch(e){r={error:e};}
  S._fpwBusy=false;_fpwPaint();
  if(!r||r.error||r.data!==true){toast(r&&r.error?_scYSay(r.error):t(r&&r.data===false?'errAccountNotFound':'errConnection'),'error');return;}
  logAction(_lgw(()=>t('logStaffResetPwd')+(c.name||'')),{k:'pwd',e:'customer',id:c.id}); // never the password itself; the server writes its own line too
  const open=globalThis['_tp'+'MsgOpen'];if(typeof open==='function')open(c.name||'',c.email||'',_waNum(c)||c.phone||'',pwd); // the message, to the WhatsApp number the account holds
}

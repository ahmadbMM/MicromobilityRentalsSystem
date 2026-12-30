// ── What is new (2026-12-30): the list a bell line opens ──
// The changes of one update (STAFF_NEWS, in the core) in the sections this account opens: what changed, then where it is.
function _nwsOpen(id){
  const r=STAFF_NEWS.find(x=>x.id===id),l=_nwsMine(r);if(!l.length)return;
  let m=document.getElementById('nws-modal');if(!m){m=document.createElement('div');m.id='nws-modal';document.body.appendChild(m);}
  S._nwsFrom=document.getElementById('nt-btn');m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_nwsBg',_EV,_EL)}"><div class="confirm-box nws-box" role="dialog" aria-modal="true" aria-labelledby="nws-h"><div class="chrome-dh10"><h2 class="chrome-dt" id="nws-h">${esc(t('nwsTitle'))}</h2><span class="pt-dim">${esc(shortDate(r.at.slice(0,10)))}</span></div>
    <ul class="ats-body ats-l nws-l">${l.map(([,k,at])=>`<li class="ats-li"><strong>${esc(t(k))}</strong><span class="pt-dim">${esc(at.map(x=>t(x)).join(_isRtl()?' ‹ ':' › '))}</span></li>`).join('')}</ul>
    <div class="chrome-dact"><button type="button" class="btn-primary" id="nws-x" data-on-click="${_on('_nwsClose')}">${esc(t('closeBtn'))}</button></div></div></div>`;
  document.getElementById('nws-x').focus();
}
function _nwsClose(){const m=document.getElementById('nws-modal');if(m){m.style.display='none';m.innerHTML='';}const f=S._nwsFrom;S._nwsFrom=null;if(f&&f.isConnected)try{f.focus();}catch(_){}}
function _nwsBg(event,el){if(event.target===el)_nwsClose();}

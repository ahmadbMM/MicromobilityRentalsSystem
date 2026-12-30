// ── The practice desk (2026-12-30) ──
// The desk's work on invented riders and bikes: check in, a walk-in, another bike, a payment, a return. It is a copy that lives in
// this page's memory alone and goes when it closes. Nothing here reads or writes a booking, the database, this device's storage or
// the action log, and nothing may: tests/practice-desk.spec.ts holds this file to the drawing and wording helpers it uses today.
function _prc(){return S._prc||(S._prc=_prcNew());}
function _prcNew(){
  const nm=t('prcNames').split(/\s*[,،]\s*/),ride=(n,name,cm,type,pay,st,bike)=>({n,name,cm,type,pay,st,bike:bike||''});
  return{rows:[ride(1,nm[0],168,'Hybrid','pending','waiting'),ride(2,nm[1],181,'Road','paid','waiting'),ride(3,nm[2],162,'Mountain','pending','active','P05'),ride(4,nm[3],175,'Hybrid','paid','active','P02')],
    bikes:[['P01','Hybrid','S'],['P02','Hybrid','M'],['P03','Hybrid','L'],['P04','Road','L'],['P05','Mountain','S'],['P06','Mountain','M'],['P07','Hybrid','M'],['P08','Road','M'],['P09','Road','S'],['P10','Mountain','L']],
    did:{},menu:0,dlg:null};
}
const PRC_DO=[['in','checkInBtn'],['walk','addWalkinBtn'],['bike','changeBikeBtn'],['pay','n6bRecordPay'],['back','returnBikeBtn']];
const PRC_TYPES=['Hybrid','Road','Mountain'],PRC_PAY=[['pending','pendingLabel'],['paid','paidLabel'],['house','onTheHouseLabel']];
function _prcRow(n){return _prc().rows.find(r=>r.n===n)||null;}
function _prcFree(){const out=new Set(_prc().rows.filter(r=>r.st==='active').map(r=>r.bike));return _prc().bikes.filter(b=>!out.has(b[0]));}
// the bike the desk would suggest: the rider's type and size, else the type
function _prcSug(r){const z=heightToSize(r.cm,r.type),f=_prcFree().filter(b=>b[1]===r.type);return f.find(b=>b[2]===z)||f[0]||_prcFree()[0]||null;}
function _prcCost(r){return _money(r.pay==='house'?0:RIDE_PRICES[r.type]||DEFAULT_PRICE);}
function _prcOpen(){
  S._prc=_prcNew();S._prcFrom=document.activeElement;
  let m=document.getElementById('prc-modal');if(!m){m=document.createElement('div');m.id='prc-modal';document.body.appendChild(m);}
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_prcBg',_EV,_EL)}"><div class="confirm-box prc-box" role="dialog" aria-modal="true" aria-labelledby="prc-h">
    <div class="prc-top"><div><h2 class="chrome-dt" id="prc-h">${esc(t('prcTitle'))}</h2><p class="prc-note">${esc(t('prcNote'))}</p></div>
      <span class="prc-tools"><button type="button" class="btn-sm btn-muted" id="prc-again" data-on-click="${_on('_prcAgain')}">${esc(t('prcAgain'))}</button><button type="button" class="btn-sm btn-secondary" id="prc-x" data-on-click="${_on('_prcClose')}">${esc(t('closeBtn'))}</button></span></div>
    <div id="prc-body" class="prc-body"></div></div></div><div id="prc-dlg"></div>`;
  _prcDraw();document.getElementById('prc-x').focus();
}
function _prcClose(){S._prc=null;const m=document.getElementById('prc-modal');if(m){m.style.display='none';m.innerHTML='';}const f=S._prcFrom;S._prcFrom=null;if(f&&f.isConnected)try{f.focus();}catch(_){}}
function _prcBg(event,el){if(event.target===el)_prcClose();}
function _prcAgain(){S._prc=_prcNew();_prcDraw('prc-again');}
function _prcDraw(id){
  const P=_prc(),b=document.getElementById('prc-body');if(!b)return;
  const pay=r=>`<span class="prc-pay ${r.pay}">${r.pay==='paid'?_artIcon('check',12)+' ':''}${esc(t(PRC_PAY.find(x=>x[0]===r.pay)[1]))}</span>`;
  const st=r=>`<span class="prc-st ${r.st}">${esc(t({waiting:'statusWaiting',active:'statusActive',done:'statusDone'}[r.st]))}</span>`;
  const row=r=>`<li class="prc-r ${r.st}" data-n="${r.n}"><div class="prc-who"><strong><span class="num">#${r.n}</span> <bdi>${esc(r.name)}</bdi></strong><span>${esc(typeLabel(r.type))} · <bdi dir="ltr">${r.cm} cm · ${esc(heightToSize(r.cm,r.type))}</bdi>${r.bike&&r.st==='active'?` · <bdi dir="ltr">${esc(r.bike)}</bdi>`:''}</span></div>
      <div class="prc-mid"><span class="prc-amt">${_prcCost(r)}</span>${pay(r)}${st(r)}</div>
      <div class="prc-act">${r.st==='done'?'':`<button type="button" class="btn-primary" id="prc-go-${r.n}" data-on-click="${_on('_prcGo',r.n)}">${esc(t(r.st==='waiting'?'checkInBtn':'returnBikeBtn'))}</button>`}<button type="button" class="btn-secondary prc-more" id="prc-m-${r.n}" aria-expanded="${P.menu===r.n}" aria-label="${esc(t('moreActionsLbl')+' · #'+r.n)}" data-on-click="${_on('_prcMenu',r.n)}"><span aria-hidden="true">⋯</span></button></div>
      ${P.menu===r.n?`<div class="prc-menu">${r.st==='active'?`<button type="button" class="btn-secondary" id="prc-ch-${r.n}" data-on-click="${_on('_prcDlg','bike',r.n)}">${esc(t('changeBikeBtn'))}</button>`:''}<button type="button" class="btn-secondary" id="prc-py-${r.n}" data-on-click="${_on('_prcDlg','pay',r.n)}">${esc(t('n6bRecordPay'))}</button></div>`:''}</li>`;
  b.innerHTML=`<section class="prc-try" aria-labelledby="prc-try-h"><h3 id="prc-try-h">${esc(t('prcTry'))}</h3><ol>${PRC_DO.map(([k,l])=>`<li class="${P.did[k]?'on':''}" data-do="${k}">${_artIcon('check',14)}<span>${esc(t(l))}</span>${P.did[k]?`<span class="sr-only">${esc(t('statusDone'))}</span>`:''}</li>`).join('')}</ol></section>
    <button type="button" class="btn-primary prc-walk" id="prc-walk" data-on-click="${_on('_prcDlg','walk',0)}">${esc(t('addWalkinBtn'))}</button>
    <ul class="prc-l">${P.rows.map(row).join('')}</ul>`;
  const f=id&&document.getElementById(id);if(f)try{f.focus();}catch(_){}
}
function _prcMenu(n){const P=_prc();P.menu=P.menu===n?0:n;_prcDraw('prc-m-'+n);}
function _prcGo(n){
  const P=_prc(),r=_prcRow(n);if(!r)return;
  if(r.st==='waiting'){_prcDlg('in',n);return;}
  if(r.st!=='active')return;
  r.st='done';P.did.back=1;P.menu=0;_prcDraw('prc-m-'+n);
}
// The four small windows: check in, another bike, a payment, a walk-in.
function _prcDlg(k,n){
  const P=_prc(),r=_prcRow(n);if(k!=='walk'&&!r)return;
  P.dlg={k,n,pay:k==='pay'?'cash':r?r.pay:'pending',type:r?r.type:'',bike:'',name:'',cm:'',err:null};_prcDlgDraw();
  const f=document.querySelector('#prc-dlg input,#prc-dlg .toggle-btn');if(f)f.focus();
}
function _prcDlgDraw(id){
  const P=_prc(),D=P.dlg,h=document.getElementById('prc-dlg');if(!h)return;if(!D){h.innerHTML='';return;}
  const r=_prcRow(D.n),z=r?_prcSug(r):null,er=k=>D.err&&D.err[0]===k?`<div class="field-err" id="prc-${k}-err" role="alert">${esc(t(D.err[1]))}</div>`:'',bad=k=>D.err&&D.err[0]===k?` aria-invalid="true" aria-describedby="prc-${k}-err"`:'';
  const pick=(k,l,xs)=>`<div class="prc-f" role="group" aria-labelledby="prc-l-${k}"><span class="prc-lb" id="prc-l-${k}">${esc(t(l))}</span><div class="prc-ks">${xs.map(([v,x])=>`<button type="button" class="toggle-btn${D[k]===v?' active':''}" id="prc-${k}-${v}" aria-pressed="${D[k]===v}" data-on-click="${_on('_prcSet',k,v)}">${esc(x)}</button>`).join('')}</div>${er(k)}</div>`;
  const inp=(k,l,x)=>`<div class="prc-f"><label class="prc-lb" for="prc-${k}">${esc(t(l))}</label><input id="prc-${k}" type="text" autocomplete="off" value="${esc(D[k])}"${x||''}${bad(k)} data-on-input="${_on('_prcSet',k,_P('value'))}">${er(k)}</div>`;
  const bike=()=>inp('bike','bikeNumberLabel',` maxlength="8" dir="ltr" placeholder="${esc(t('ciBikePh'))}"`)+(z?`<div class="prc-sug"><span>${esc(t('bkSuggLabel'))}</span> <button type="button" class="toggle-btn" id="prc-sug" data-on-click="${_on('_prcSet','sug',z[0])}"><bdi dir="ltr"><b>${esc(z[0])}</b> ${esc(typeLabel(z[1]))} · ${esc(z[2])}</bdi></button></div>`:'');
  const pays=PRC_PAY.map(([v,l])=>[v,t(l)]),who=r?` · #${r.n} ${r.name}`:'';
  const fit=()=>`<p class="prc-sum"><bdi dir="ltr">${r.cm} cm · ${esc(heightToSize(r.cm,r.type))}</bdi> · ${esc(typeLabel(r.type))}</p>`;
  const V={in:['checkInBtn',()=>fit()+bike()+pick('pay','colPayment',pays)],bike:['changeBikeBtn',()=>fit()+bike()],pay:['n6bRecordPay',()=>`<p class="prc-sum">${_prcCost(r)}</p>`+pick('pay','colPayment',[['cash',t('cashCash')],['card',t('cashCard')],['house',t('onTheHouseLabel')]])],
    walk:['addWalkinBtn',()=>inp('name','ridersWalkinName',' maxlength="60"')+inp('cm','repHeightCol',' data-h3 inputmode="numeric" maxlength="3"')+pick('type','bikeTypeLabel',PRC_TYPES.map(x=>[x,typeLabel(x)]))+pick('pay','colPayment',pays)]}[D.k];
  h.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_prcDlgBg',_EV,_EL)}"><form class="confirm-box prc-d" role="dialog" aria-modal="true" aria-labelledby="prc-dh" data-on-submit="${_on('_prcSave',_EV)}"><h2 class="chrome-dt" id="prc-dh">${esc(t(V[0]))}<bdi>${esc(who)}</bdi></h2>${V[1]()}
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_prcDlgClose')}">${esc(t('closeBtn'))}</button><button type="submit" class="btn-primary" id="prc-save">${esc(t(V[0]))}</button></div></form></div>`;
  const f=id&&document.getElementById(id);if(f)try{f.focus();}catch(_){}
}
function _prcDlgClose(){const D=_prc().dlg;_prc().dlg=null;_prcDlgDraw();const f=document.getElementById(D&&D.n?'prc-m-'+D.n:'prc-walk');if(f)f.focus();}
function _prcDlgBg(event,el){if(event.target===el)_prcDlgClose();}
function _prcSet(k,v){
  const D=_prc().dlg;if(!D)return;
  if(k==='sug'){D.bike=v;D.err=null;_prcDlgDraw('prc-save');return;}
  D[k]=v;if(k==='pay'||k==='type'){D.err=null;_prcDlgDraw(`prc-${k}-${v}`);}
}
function _prcSave(event){
  event.preventDefault();
  const P=_prc(),D=P.dlg,r=D&&_prcRow(D.n);if(!D)return;
  const no=(k,m,id)=>{D.err=[k,m];_prcDlgDraw(id||'prc-'+k);};
  if(D.k==='in'||D.k==='bike'){
    const c=_asciiDigits(D.bike).trim().toUpperCase().replace(/^#/,''),b=_prcFree().find(x=>x[0]===c||x[0]==='P'+c.padStart(2,'0'));if(!b)return no('bike','prcNoBike');
    r.bike=b[0];r.type=b[1];if(D.k==='in'){r.st='active';r.pay=D.pay;}P.did[D.k]=1;
  }else if(D.k==='pay'){r.pay=D.pay==='house'?'house':'paid';P.did.pay=1;}
  else{
    const nm=D.name.replace(/\s+/g,' ').trim(),cm=Number(_asciiDigits(D.cm));
    if(!/^[\p{L}\p{M} .]{2,60}$/u.test(nm))return no('name','errNameChars');
    if(!(cm>=100&&cm<=250))return no('cm','ridersWalkinErrHeight');
    if(!D.type)return no('type','ridersWalkinErrType','prc-type-'+PRC_TYPES[0]);
    P.rows.push({n:P.rows.length+1,name:nm,cm,type:D.type,pay:D.pay,st:'waiting',bike:''});P.did.walk=1;D.n=P.rows.length;
  }
  const n=D.n;P.dlg=null;P.menu=0;_prcDlgDraw();_prcDraw('prc-m-'+n);
}

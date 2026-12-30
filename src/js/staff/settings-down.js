// ── Settings > If the site is down (2026-12-31): one page every staff account can open with no connection ──
// It travels with the Settings part, which every staff device keeps, and reads only what the device already holds: whom to
// call (staff_options 'biz'.down_call, the admins' to fill; a copy stays on the device, _downKeep), how the line keeps moving
// on paper, tonight's bookings as last read here, and how the night is entered afterwards.
const DOWN_MAX=8;
function _downCalls(){
  let v=_biz('down_call',null);
  if(!Array.isArray(v))try{v=JSON.parse(localStorage.getItem('cq_down_call')||'[]');}catch(_){v=[];}
  return(Array.isArray(v)?v:[]).filter(x=>x&&typeof x==='object'&&(x.n||x.p)).slice(0,DOWN_MAX).map(x=>({n:String(x.n||'').slice(0,60),r:String(x.r||'').slice(0,60),p:String(x.p||'').slice(0,24)}));
}
const DOWN_PAPER=['dwnP1','dwnP2','dwnP3','dwnP4','dwnP5'],DOWN_AFTER=['dwnA1','dwnA2','dwnA3','dwnA4','dwnA5'];
function _downSess(){
  const d=todayStr(),fd=!isAdmin(); // Front Desk's list leaves out the Saturday side, as its day sheet does
  return allSessions().filter(x=>x.status!=='deleted'&&!x.cancelled_at&&!x.draft&&String(x.session_date||x.id).slice(0,10)===d&&!(fd&&_isApprovalRide(x))).sort((a,b)=>_sessStart(a).localeCompare(_sessStart(b)));
}
function _downRows(s){return(_qBySession().get(s.id)||[]).filter(e=>['waiting','waitlist','active'].includes(e.status)).sort((a,b)=>(a.status==='waitlist')-(b.status==='waitlist')||a.queueNum-b.queueNum);}
function _downPaid(e){const p=e.price??DEFAULT_PRICE;return!p?t('freeLabel'):e.paid?t('paidLabel'):_money(_brAmt(e));}
function _downOl(ks){return`<ol class="ops-steps">${ks.map(k=>`<li>${esc(t(k))}</li>`).join('')}</ol>`;}
function _downTbl(s,paper){
  const bike=_needsBike(s),rows=_downRows(s),cols=['#',t('colRider')].concat(bike?[t('bikeTypeLabel')]:[],[t('colStatus'),t('filterPay')],paper&&bike?[t('colBike'),t('dwnOut'),t('dwnBack')]:[]);
  return`<table class="${paper?'':'queue-table t-cards'}"><thead><tr>${cols.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(e=>`<tr><td data-label="#">${esc(String(e.queueNum??''))}</td><td data-label="${esc(cols[1])}"><strong>${esc(e.name||'—')}</strong></td>${bike?`<td data-label="${esc(cols[2])}">${esc(typeLabel(resolvedType(e)))}</td>`:''}<td data-label="${esc(t('colStatus'))}">${esc(t(_stKey(e)))}</td><td data-label="${esc(t('filterPay'))}">${_downPaid(e)}</td>${paper&&bike?'<td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td>':''}</tr>`).join('')||`<tr><td colspan="${cols.length}">—</td></tr>`}</tbody></table>`;
}
function _downHtml(){
  const c=_downCalls(),adm=isAdmin(),ss=_downSess(),card=(id,k,h,x)=>`<section class="form-section set-card${x||''}" data-down="${id}" aria-labelledby="dwn-${id}"><h2 class="form-title" id="dwn-${id}">${esc(t(k))}</h2>${h}</section>`;
  return`<div class="dwn-acts"><button type="button" class="btn-primary" id="dwn-print" title="${esc(t('dwnSub'))}" data-on-click="${_on('_downPrint')}">${ICON_PRINT} ${esc(t('eonPrint'))}</button></div><div class="set-grid">
    ${card('call','dwnCall',(c.length?`<ul class="ops-list dwn-calls">${c.map(x=>`<li><span><strong>${esc(x.n||x.p)}</strong>${x.r?`<small>${esc(x.r)}</small>`:''}</span>${x.p?`<a class="btn-sm btn-secondary" href="tel:${esc(x.p.replace(/[^\d+]/g,''))}"><bdi dir="ltr">${esc(x.p)}</bdi></a>`:''}</li>`).join('')}</ul>`:_emptyState(t('dwnCallNone')))+(adm?`<button type="button" class="btn-secondary" id="dwn-edit" data-on-click="${_on('_downEdit')}">${esc(t('tplEdit'))}</button>`:''))}
    ${card('paper','dwnPaper',_downOl(DOWN_PAPER))}
    ${card('list','dwnList',`${ss.length?`<div class="set-k">${esc(S._cacheOnly||_isOffline()?t('savedCopyLabel'):t('liveLabel'))}</div>`:''}${ss.map(s=>`<h3 class="dwn-h">${esc(_sessLabel(s))}</h3><div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrap">${_downTbl(s)}</div>`).join('')||_emptyState(t('daySheetNone'))}`,' set-wide')}
    ${card('after','dwnAfter',_downOl(DOWN_AFTER))}</div>`;
}
// For the desk drawer: whom to call, the steps, tonight's list with room to write, and empty lines for walk-ins.
function _downPrint(){
  const c=_downCalls(),h=(k,b)=>`<section><h2>${esc(t(k))}</h2>${b}</section>`,wc=['colRider','repColPhone','colBike','dwnOut','dwnBack','filterPay'];
  const body=h('dwnCall',`<table><tbody>${(c.length?c:[{},{},{}]).map(x=>`<tr><td class="rp-name">${esc(x.n||'')||'&nbsp;'}</td><td>${esc(x.r||'')}</td><td><bdi dir="ltr">${esc(x.p||'')}</bdi></td></tr>`).join('')}</tbody></table>`)
    +h('dwnPaper',_downOl(DOWN_PAPER))+_downSess().map(s=>`<section><h2>${esc(_sessLabel(s))}</h2>${_downTbl(s,1)}</section>`).join('')
    +h('dwnWalk',`<table><thead><tr>${wc.map(k=>`<th>${esc(t(k))}</th>`).join('')}</tr></thead><tbody>${'<tr>'.concat('<td>&nbsp;</td>'.repeat(wc.length),'</tr>').repeat(12)}</tbody></table>`)+h('dwnAfter',_downOl(DOWN_AFTER));
  _openReport(_reportShell({rid:'day',kind:t('setTabDown'),title:t('setTabDown'),body}),1100,760);
}
function _downEdit(){
  if(!isAdmin())return;
  const l=_downCalls();while(l.length<3)l.push({n:'',r:'',p:''});
  S._dwn={l,busy:false,err:null};_downEdRender();
}
function _downClose(){if(S._dwn&&S._dwn.busy)return;S._dwn=null;closeConfirm();}
function _downSet(i,k,v){const E=S._dwn;if(E&&E.l[i])E.l[i][k]=v;}
function _downMore(){const E=S._dwn;if(!E||E.l.length>=DOWN_MAX)return;E.l.push({n:'',r:'',p:''});_downEdRender();const f=document.getElementById('dwn-n-'+(E.l.length-1));if(f)f.focus();}
function _downEdRender(){
  const E=S._dwn,host=document.getElementById('confirm-modal');if(!E||!host)return;
  const f=(i,k,l,type,max,x)=>`<div class="form-group"><label for="dwn-${k}-${i}">${esc(t(l))}</label><input type="${type}" id="dwn-${k}-${i}" maxlength="${max}" value="${esc(E.l[i][k])}"${x||''}${E.err===i&&k==='p'?` aria-invalid="true" aria-describedby="dwn-err-${i}"`:''} data-on-input="${_on('_downSet',i,k,_P('value'))}">${E.err===i&&k==='p'?`<div class="field-err" id="dwn-err-${i}" role="alert">${esc(t('dwnPhoneBad'))}</div>`:''}</div>`,dis=E.busy?' disabled':'';
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop"><div class="modal-box ca-msg-box pl-ed" role="dialog" aria-modal="true" aria-labelledby="dwn-t">
    <div class="ca-msg-head"><div class="modal-title cmy-m0" id="dwn-t">${esc(t('dwnCall'))}</div><button type="button" class="ca-x x-close" data-on-click="${_on('_downClose')}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
    ${E.l.map((x,i)=>`<div class="dwn-row">${f(i,'n','rbName','text',60)}${f(i,'r','dwnFor','text',60)}${f(i,'p','repColPhone','tel',24,' dir="ltr"')}</div>`).join('')}
    ${E.l.length<DOWN_MAX?`<button type="button" class="btn-sm btn-secondary" id="dwn-more"${dis} data-on-click="${_on('_downMore')}">${esc(t('dwnMore'))}</button>`:''}
    <div class="ca-actions"><button type="button" class="btn-primary" id="dwn-save"${dis} data-on-click="${_on('_downSave')}">${esc(t('saveBtn'))}</button><button type="button" class="btn-secondary"${dis} data-on-click="${_on('_downClose')}">${esc(t('cancelBtn'))}</button></div></div></div>`;
}
async function _downSave(){
  const E=S._dwn;if(!E||E.busy)return;
  const l=E.l.map(x=>({n:x.n.replace(/\s+/g,' ').trim(),r:x.r.replace(/\s+/g,' ').trim(),p:_asciiDigits(x.p).replace(/\s+/g,' ').trim()}));
  const bad=l.findIndex(x=>(x.n||x.r||x.p)&&!/^\+?[\d ()-]{3,24}$/.test(x.p));E.err=bad<0?null:bad;
  if(bad>=0){_downEdRender();const f=document.getElementById('dwn-p-'+bad);if(f)f.focus();return;}
  E.busy=true;_downEdRender();
  const v=l.filter(x=>x.p),b=await _bizSave({down_call:v.length?v:null},t('dwnCall'));
  E.busy=false;if(!b){if(S._dwn===E)_downEdRender();return;}
  _downKeep();S._dwn=null;closeConfirm();if(S.staffTab==='settings')renderSettings();
}

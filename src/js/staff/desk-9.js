// ── Check-in and return, the round of 2026-12-30 (the desk part: every name here is called through _s10W) ──
// Money still owed from an earlier night (option 28): one line for each unpaid ride of the account before this night, with
// Paid now beside it (the booking's own pay menu). The check-in goes on whatever is owed. The account window has the same lines.
function _ackDay(e){return String((e&&(e.sessionDate||e.sessionId))||'').slice(0,10);}
function _ackOwedRows(cid,before){
  return cid?(_ahByCust().get(String(cid))||[]).filter(x=>(x.status==='done'||x.status==='active')&&_brOwes(x)&&!_ownFree(x)&&!_payOnl(x)&&_ackDay(x)<before).sort((a,b)=>_ackDay(b).localeCompare(_ackDay(a))||(a.queueNum||0)-(b.queueNum||0)):[];
}
function _ackOwedHtml(rows,name){
  if(!rows.length)return'';
  const ed=_editOk('queue'),nm=s=>String(s||'').trim().toLowerCase();
  return`<div class="ack-owed" role="note">${rows.map(x=>`<div class="ack-owe"><span>${_artIcon('warn',13)} <b>${esc(t('ackOwes')).replace('{0}',()=>_money(_brAmt(x))).replace('{1}',()=>`<bdi>${esc(_coXDay(_ackDay(x)))}</bdi>`)}</b>${nm(x.name)!==nm(name)?` · <bdi>${esc(x.name||'')}</bdi>`:''}</span>${ed?`<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('ackPaidNow')+' · '+_coXDay(_ackDay(x))+' · '+(x.name||''))}" data-on-click="${_on('showPayMenu',x.id,_EV)}">${esc(t('ackPaidNow'))}</button>`:''}</div>`).join('')}</div>`;
}
function _ackOwed(e){return e?_ackOwedHtml(_ackOwedRows(e.customerId,_ackDay(e)),e.name):'';}
function _ackOwedAh(a){return a&&a.custId?_ackOwedHtml(_ackOwedRows(a.custId,todayStr()),a.name):'';}

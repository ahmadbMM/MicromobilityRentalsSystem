// Every session's riders in one file is a bulk export of their details: admins only, with the
// operator's PIN (2026-10-04 audit). One session's list stays as it was.
async function exportHistoryCSV(){
  const hist=_histRows().filtered; // what the list shows: every filter, the search and the sort
  const sess=S.histSess!=='all'?_sessDisp(S.histSess):null;
  const filename=sess
    ?`rides_${dayLabel(sess.day)}_${sess.session_date||sess.id}.csv`
    :'rides_all_sessions.csv';
  const headers=[t('colQueueNum'),t('nameLabel'),t('repColPhone'),t('repColEmail'),t('colSession'),t('colDate'),t('timeLabel'),t('colBike'),t('repColType'),t('repPriceSar'),t('codeCol'),t('paidLabel'),t('histPaidAt'),t('colStatus'),t('histStatusAt')];
  // When it was paid, and when it reached its status, from the server's own stamps (2026-10-09, P13): the
  // export used to say only yes or no.
  const _at=v=>v?fmtStamp(v):'';
  const rows=hist.map(e=>{
    const assignedBikes=getAssignedBikes(e);
    const bikeNamesCsv=assignedBikes.map(b=>b.name).join('; ');
    const entSess=_sessDisp(e.sessionId);
    return[
      e.queueNum,
      e.name,
      e.phone||'',
      _bookEmail(e),
      dayLabel(e.sessionDay),
      shortDate(e.sessionDate),
      sessionTime(entSess),
      bikeNamesCsv,
      resolvedType(e),
      _freeSessIds.has(e.sessionId)||_ownFree(e)?0:e.price??DEFAULT_PRICE, // a free ride has no fare, as its receipt says (full review 2026-12-22, app65-2)
      _codeTxt(e), // the code it used and its kind (2026-11-08)
      e.paid?t('repYes'):t('repNo'),
      e.paid?_at(e.paidAt):'',
      reportStatusLabel(e.status),
      _at(e.status==='noshow'?e.noshowAt:e.status==='cancelled'?e.cancelledAt:e.status==='done'?e.checkedOutAt:e.status==='active'?e.checkedInAt:e.status==='waiting'?e.promotedAt:null)
    ];
  });
  if(!rows.length){toast(t('noHistory'),'warning');return;}
  if(!sess){
    if(!_can('export')){toast(t('capNoExport'),'error');return;}
    if(!await _pinApprove(t('histTabRides')))return;
  }
  _downloadCsv(filename,[headers,...rows],sess?'rides '+(sess.session_date||sess.id):'rides all sessions');
}

// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_showReceipt_1(event,el){if(event.target===el)closeReceipt()}
function _on_showReceipt_2(event,el){setTimeout(closeReceipt,300)}
// The money on the emailed receipt (2026-10-05): it gave the rental price alone and "Pending" on a
// free ride. Now the rental, each add-on, the booking's total (_bookingAmount), how it stands (Free on
// a ride with nothing to pay), then what was bought at the desk on the booking, each as it was paid.
function _receiptMoney(e){
  const L=(k,v)=>`${String(k).padEnd(14)}:  ${v}`,amt=n=>_money(Math.round((Number(n)||0)*100)/100,_NOISO);
  if(_freeSessIds.has(e.sessionId)||_ownFree(e))return[L(t('colPrice'),t('freeLabel')),L(t('colPayment'),t('freeLabel'))];
  const adds=addonLineItems(entryAddons(e)),house=e.paid&&(e.price??DEFAULT_PRICE)===0&&!e.promoCode&&!_isOwnBike(e)&&_bookingAmount(e)===0; // bug hunt 2026-12-09, app60-3
  const out=[L(t('colPrice'),amt(e.price??DEFAULT_PRICE))];
  if(adds.length){out.push(`${t('addonsLabel')}:`);adds.forEach(a=>out.push(L('  '+a.name+(a.qty>1?' ×'+a.qty:''),amt(a.lineTotal))));}
  out.push(L(t('repTotal'),amt(_bookingAmount(e))),L(t('colPayment'),house?t('onTheHouseLabel'):_payOnl(e)?t('payOnline')+' ✓':e.paid?t('paidLabel')+' ✓':t('pendingLabel')));
  const pur=entryPurchases(e);
  if(pur.length){
    const PAY={paid:'paidLabel',pending:'pendingLabel',team:'payTeam'};
    out.push('',`${t('custPurchTitle')}:`);
    pur.forEach(p=>out.push(L('  '+p.name+(Number(p.qty)>1?' ×'+p.qty:''),p.pay==='house'?t('onTheHouseLabel'):`${amt(_lineCharge(p))} · ${t(PAY[p.pay]||'pendingLabel')}`)));
  }
  return out;
}
// Send on WhatsApp (2026-12-30): a rider who asks for their receipt gets it in their own chat. The number is the WhatsApp
// number the account gave of its own, else the booking's phone (the one the row shows and its WhatsApp icon opens), else the
// account's mobile. None on a ride nothing was paid for (free, on the house, still owed, a paid drink on it or not) and none
// on a place paid to the race's organiser (_paidToOrg): MicroMobility never took that money. The text is the pop-up's receipt without the frame and the column padding a chat's letters would break
// (_rcpHistText), in Arabic on an Arabic desk and in English on any other (_waRiderMsg's rule). The app sends nothing and
// makes no link to a receipt: staff's own WhatsApp opens with the text, and the tap is recorded on the booking.
function _rcpHistNum(e){
  if(!e||!e.paid||_paidToOrg(e)||_freeSessIds.has(e.sessionId)||_ownFree(e)||!(_bookingAmount(e)>0||entryPurchases(e).some(p=>p.pay==='paid')))return'';
  const c=e.customerId?_custById(e.customerId):null;return _waDigits((c&&c.whatsapp_same===false&&c.whatsapp)||e.phone||(c&&c.phone)||'');
}
function _rcpHistText(lines){
  return String(lines||'').split('\n').filter(l=>!/^[╔╚]/.test(l))
    .map(l=>/^║/.test(l)?l.replace(/^║\s*|\s*║$/g,''):/^─+$/.test(l)?'':l.replace(/^(\s*\S.*?)\s*:\s{2}/,'$1: '))
    .join('\n').replace(/\n{3,}/g,'\n\n').replace(/!$/gm,'.').trim(); // no exclamation mark in what a rider reads
}
function _rcpHistWa(id){
  const e=_qGet(id),ph=_rcpHistNum(e);if(!ph)return;
  const was=S.lang;let txt='';
  try{S.lang=was==='ar'?'ar':'en';txt=_rcpHistText(_rcpHistLines(e));}finally{S.lang=was;}
  try{window.open('https://wa.me/'+ph+'?text='+encodeURIComponent(txt),'_blank','noopener');}catch(_){}
  _piiLog(e.customerId,e.id,['phone'],'whatsapp'); // the number was used: recorded like a wa.me tap
  _waLog('https://wa.me/'+ph,{t:'sendReceipt',b:e.id}); // the shared log's WhatsApp line, and the booking's "messaged" mark
  closeReceipt();
}
function _rcpHistLines(e){
  const bike=getAssignedBikes(e)[0]||null,_nc=_ncEntry(e);
  // The closing lines name the place the session was held (full review 2026-12-22, app02-2): its own location when it has
  // one, the circuit for a bike ride without one, and no place for a bike-free session that names none. Every receipt
  // ended "see you at the Corniche Circuit" over an English address line, a yoga class held elsewhere included.
  const _loc=_sessLoc(_sessDisp(e.sessionId)),_away=_nc||!!_loc;
  return[
    '╔══════════════════════════════════════╗',
    _nc?'║            MICROMOBILITY             ║':'║        MICROMOBILITY RENTALS         ║',
    `║      ${t(_nc?'receiptTitleSess':'receiptTitle').padEnd(32)}║`,
    '╚══════════════════════════════════════╝',
    '',`${t('receiptDear')} ${e.name},`,'',
    t(_away?'receiptThankYouSess':'receiptThankYou'),'', // a ride held away from the circuit is not thanked for the circuit
    '──────────────────────────────────────',
    `${t('queueNumLabel').padEnd(14)}:  #${e.queueNum}`,
    `${t('colSession').padEnd(14)}:  ${dayLabel(e.sessionDay)}, ${shortDate(e.sessionDate)}`,
    `${t('timeLabel').padEnd(14)}:  ${sessionTime(_sessDisp(e.sessionId))}`,
    ...(_nc?[]:[`${t('colBike').padEnd(14)}:  ${bike?bike.name:'—'}`,
    `${t('bikeTypeLabel').padEnd(14)}:  ${typeLabel(resolvedType(e))}`]), // a bike-free session has no bike lines (2026-10-18)
    ..._receiptMoney(e),
    '──────────────────────────────────────','',
    t(_away?'receiptSeeYouSess':'receiptSeeYou'),'',
    t('bh28ReceiptSignOff'),...(_loc?[_loc]:_away?[]:[t('receiptPlace')]), // in the language of the staff member who sends it (bug hunt 2026-10-28)
  ].join('\n');
}
function showReceipt(id){
  const e=_qGet(id);if(!e)return;
  const lines=_rcpHistLines(e),_nc=_ncEntry(e);
  const subject=encodeURIComponent(`MicroMobility: ${t(_nc?'receiptTitleSess':'receiptTitle')} #${e.queueNum} (${shortDate(e.sessionDate)})`);
  const body=encodeURIComponent(lines);
  const em=_bookEmail(e),mailtoLink=`mailto:${encodeURIComponent(em)}?subject=${subject}&body=${body}`;
  const wa=_rcpHistNum(e);
  const modal=document.getElementById('receipt-modal');
  modal.style.display='flex';
  modal.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_showReceipt_1",_EV,_EL)}">
    <div class="modal-box hist-rc-box" role="dialog" aria-modal="true" aria-labelledby="dlgt-sendReceipt">
      <div class="modal-title" id="dlgt-sendReceipt">${t('sendReceipt')}</div>
      ${em?`<div class="modal-sub">${t('authEmail')}: ${esc(em)}</div>`:''}
      <div class="receipt-box">${esc(lines)}</div>
      <div class="modal-footer">
        <button class="btn-secondary" data-on-click="${_on("closeReceipt")}">${t('cancelBtn')}</button>
        ${em?`<a href="${mailtoLink}" class="${wa?'btn-secondary':'btn-primary'} hist-rc-mail"
           data-on-click="${_on("_on_showReceipt_2",_EV,_EL)}">${t('openEmailApp')}</a>`:''}
        ${wa?`<button type="button" class="btn-primary hist-rc-wa" data-on-click="${_on("_rcpHistWa",id)}">${_artIcon('whatsapp',15)} ${t('rcpWaSend')}</button>`:''}
      </div>
    </div>
  </div>`;
}
function closeReceipt(){document.getElementById('receipt-modal').style.display='none';}

// Saturday Social Ride roster: every live rider with the details staff need on the ground —
// name, phone, height, bike type, approval status — ordered by reservation time.
// The roster's riders (the sheet's and the file's): every one on the night, returned and no-show included, so a
// closed-out ride still prints its whole list (it printed only the riders not yet returned: a closed ride came out
// with one line), after the builder's filters, by when they reserved.
function _rosterRiders(sess){
  return _repFilter(getQueue()
    .filter(e=>e.sessionId===sess.id&&['waiting','waitlist','active','done','noshow'].includes(e.status))
    .sort((a,b)=>new Date(a.registeredAt||0)-new Date(b.registeredAt||0)));
}
// A returned or no-show rider reads as such; the others by their approval.
function _rosterStatus(e){
  if(e.status==='done'||e.status==='noshow')return reportStatusLabel(e.status);
  return e.status==='waitlist'?t('waitlistLabel'):(e.approval==='approved'?t('apprApprovedChip'):t('apprPendingChip'));
}
function printCommunityRoster(sess){
  const cm=t('cmUnit');
  const riders=_rosterRiders(sess);
  const _showMem=!!_repOpts().cols.member; // membership is the Saturday-specific column
  const _ptn=!!_repPtnSync(sess.id).cols.ptn; // the partner a rider booked through (Defe, 2026-10-17)
  const _ig=!!_repOpts().cols.ig;
  const _bike=_needsBike(sess); // a pool session has no frame to size and no type to hand over
  const statusOf=_rosterStatus;
  const nApproved=riders.filter(e=>e.approval==='approved'&&e.status!=='waitlist').length;
  const nPending=riders.filter(e=>_apprOf(e)==='pending'&&e.status!=='waitlist').length;
  const nWaitlist=riders.filter(e=>e.status==='waitlist').length;
  const rows=riders.map((e,i)=>{
    // entryPhone() is a closure inside renderStaffQueue, not reachable here — resolve the phone inline:
    // the booking's snapshot phone, falling back to the linked customer record.
    const phone=e.phone||(e.customerId?((getCustomers().find(x=>x.id===e.customerId)||{}).phone||''):'')||'';
    return`<tr>
      <td class="rp-seq">${_rideKind(sess)==='saturday'&&e.queueNum!=null?'#'+esc(String(e.queueNum)):i+1}</td>
      <td class="rp-name">${esc(e.name||'—')}${_ptnChip(e)}${_snChip(e,1)}${_infChip(e)}${_foodChip(e)}${_fwkChip(e)}${_proChips(e,1)}${_imcChip(e)}</td>
      ${_showMem?`<td>${t(_isSatMember(e)?'memberYes':'memberNo')}</td>`:''}
      ${_ptn?`<td>${e.partner?esc([_ptnLabel(e.partner),_ptnCodeName(e),_ptnShirt(e)].filter(Boolean).join(' · ')):'—'}</td>`:''}
      <td>${phone?`<a href="tel:${esc(phone)}">${_ltrH(esc(phone))}</a>`:'—'}</td>
      ${_bike?`<td>${e.height?esc(String(e.height))+' '+cm:'—'}</td>`:''}
      ${_bike?`<td>${esc(typeLabel(resolvedType(e)))}</td>`:''}
      <td>${esc(statusOf(e))}</td>
      ${_ig?`<td>${esc(_igCellTxt(e.customerId))||'—'}</td>`:''}
    </tr>`;
  }).join('')||`<tr><td colspan="${(_showMem?7:6)-(_bike?0:2)+(_ig?1:0)+(_ptn?1:0)}" class="rp-empty">—</td></tr>`;
  const body=`
    <div class="totals">
      <div class="total-item"><span class="total-num">${riders.length}</span><span class="total-lbl">${t('statNumRiders')}</span></div>
      <div class="total-item"><span class="total-num rp-green">${nApproved}</span><span class="total-lbl">${t('apprApprovedChip')}</span></div>
      <div class="total-item"><span class="total-num rp-amber">${nPending}</span><span class="total-lbl">${t('apprPendingChip')}</span></div>
      <div class="total-item"><span class="total-num">${nWaitlist}</span><span class="total-lbl">${t('waitlistLabel')}</span></div>
      ${_snTile(riders)}${_infTile(riders)}${_foodTile(riders)}${_fwkTile(riders)}${_proTiles(riders)}
    </div>
    ${_igTileHtml(_igTotal(riders.map(e=>e.customerId)),_repOpts().sections)}
    <table>
      <thead><tr><th>#</th><th>${t('nameLabel')}</th>${_showMem?`<th>${t('colMember')}</th>`:''}${_ptn?`<th>${t('colPartner')}</th>`:''}<th>${t('repColPhone')}</th>${_bike?`<th>${t('heightLabel')}</th><th>${t('repColType')}</th>`:''}<th>${t('colStatus')}</th>${_ig?`<th>${t('igTitle')}</th>`:''}</tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  const html=_reportShell({rid:'roster',
    kind:t('printReportTitle'),
    title:esc(_evName(sess)+_sgDot(sess)), // what staff called it, else the ride's own name - never the umbrella one now that unnamed rides store no title; and who can book it (2026-10-27)
    subtitle:`${dayLabel(sess.day)} &middot; ${shortDate(sess.session_date||sess.id)}${_bfAt(sess)?` &middot; ${esc(_bfAt(sess))}`:''}`,
    refNo:'MM-RPT-'+String(sess.session_date||sess.id).slice(2,10).replace(/-/g,''),
    body});
  logAction(_lgw(()=>t('logPrintedReport')));_piiExport('roster '+(sess.session_date||sess.id),riders.length,['phone'],'print');
  _openReport(html,1100,760);
}
// km: one distance of Run for Her (3 | 5 | 'none'), from the builder's per-distance lines: that
// distance's runners alone, counted from 1, the distance in the title.
function printSessionReport(km){
  const sessId=S.sfSession;if(sessId==='all')return;
  const sess=_sessDisp(sessId);if(!sess)return;
  // Saturday Social Ride: a roster report (name / phone / height / bike type / approval), not the
  // JCC financial report. Includes every live rider (waiting/waitlist/active), ordered by when they
  // reserved — the order the staff list uses. Free ride, so no price/payment/add-on sections.
  if(_isApprovalRide(sess)){printCommunityRoster(sess);return;}
  const _run=_isRun(sess);
  const _km=_run?_repKmArg(km):null;
  // With the emergency contact column on, the runners' contacts are read before the sheet is drawn.
  // A preview waits for them under its own muting and catches the sheet then; only a tap draws it later on its own (bug hunt
  // 2026-11-18: the preview's later sheet opened the viewer and was recorded as a print nobody made).
  const _emw=_repEmWait(sess);if(_emw){if(S._rxPrev){const c=_rxCtx();return _emw.then(ok=>ok?_rxIn(c,()=>printSessionReport(km)):undefined);}_emw.then(ok=>{if(ok)printSessionReport(km);});return;}
  // Template B rows: one line per rider (the design's #/Rider/Bike/Payment/Status), every
  // live outcome on the sheet — Expected and No-show included — only cancelled/removed and
  // still-waitlisted rows stay off. Ordered by queue number.
  const entries=_repKmRows(_repRows(sessId),_km);
  // Collected = every paid row except cancelled/removed (same basis as the close-out and
  // analytics): a rider who paid then no-showed left their money in the drawer.
  const paidRows=(_qBySession().get(sessId)||[]).filter(e=>e.paid&&e.status!=='cancelled'&&e.status!=='removed'&&!_paidToOrg(e));
  // Collected is the riders' whole take, rental and add-ons, as the close-out and Analytics count it, split by
  // _mnySplit into card, cash recorded as cash, and Method not recorded (the staff review, 2026-10-28,
  // S04-core4-06): it was the rental alone, with cash "collected minus card", so add-ons were missing and every
  // paid row with no method printed as cash. Re-prints of older nights move accordingly.
  const paidSAR=_revenueOf(paidRows),ms=_mnySum(paidRows),cardSAR=ms.card,cashSAR=ms.cash,onlSAR=ms.online;
  const nCheckedIn=entries.filter(e=>e.status==='active'||e.status==='done').length;

  const groups=[];
  const usedIds=new Set();
  for(const e of entries){
    if(usedIds.has(e.id))continue;
    if(e.customerId){
      const group=entries.filter(x=>x.customerId===e.customerId&&!usedIds.has(x.id));
      group.forEach(x=>usedIds.add(x.id));
      groups.push(group);
    }else{
      usedIds.add(e.id);
      groups.push([e]);
    }
  }
  const addonSales=addonSalesFromGroups(groups);
  const sessPurch=_salesTotals(_cashSessionLines(sessId));
  const _stCls={done:'rp-st-done',active:'rp-st-active',waiting:'rp-st-waiting',noshow:'rp-st-noshow'}; // each status's ink (report.css)
  const _payCell=e=>{
    const price=e.price??DEFAULT_PRICE;
    if(!price)return t('freeLabel');
    if(!e.paid)return`${_rpAmt(price)}<span class="rp-pm rp-amber">${t('pendingLabel')}</span>`;
    const m=e.pay_method==='card'?t('cashCard')
      :e.pay_method==='split'?`${t('splitWord')} (${e.card_amount||0} ${t('cashCard')})`
      :e.pay_method==='transfer'?t('vtColPaid')
      :e.pay_method==='bank'?t('cwTransfer')
      :e.pay_method==='wallet'?t('cwTitle')
      :e.pay_method==='online'?t('payOnline')
      :e.pay_method==='cash'?t('cashCash'):`<span class="rp-amber">${t('mnyUnknown')}</span>`; // no method is not cash
    return`${_rpAmt(price)}<span class="rp-pm">${m}${_payRef(e)?` · <bdi>${esc(_payRef(e))}</bdi>`:''}</span>`;
  };
  // Columns follow the report builder's picks (falls back to # + name if none are on).
  const _ro=_repOpts();
  let _codeOn=false; // a Code column: the codes leave the name cell for it
  const _cell={
    seq:    (e,i)=>`<td class="rp-seq">${i+1}</td>`,
    qnum:   e=>`<td class="rp-b7">#${e.queueNum}</td>`, // "#" sets it apart from the row counter beside it
    name:   e=>`<td class="rp-name">${esc(e.name)}${_ptnChip(e,_codeOn)}${_snChip(e,1)}${_infChip(e)}${_foodChip(e)}${_fwkChip(e)}${_proChips(e,1)}${_imcChip(e)}</td>`,
    km:     e=>`<td>${_runKmOk(e.runKm)?esc(_runKmTxt(e.runKm)):'—'}</td>`,
    member: e=>`<td>${t(_isSatMember(e)?'memberYes':'memberNo')}</td>`,
    ptn:    e=>`<td>${e.partner?esc(_ptnLabel(e.partner)):'—'}</td>`,
    code:   e=>`<td class="rp-code">${_bkCodes(e).map(x=>_codeTag(x,1)).join('')||'—'}</td>`,
    phone:  e=>`<td><bdi>${esc(fmtPhone(e.phone))||'—'}</bdi></td>`,
    em:     e=>{const c=_repEmText(e);return`<td>${c?`${esc(c.name)}${c.rel?`<span class="rp-pm">${esc(c.rel)}</span>`:''}<br><bdi dir="ltr">${esc(c.phone)}</bdi>`:'—'}</td>`;},
    share:  e=>`<td>${e.shareAt?t('repYes'):e.shareAt===null?`<span class="rp-amber">${t('rshNotYet')}</span>`:'—'}</td>`,
    brole:  e=>`<td>${esc(_bldWho(e))}</td>`,
    bclub:  e=>`<td>${esc(e.bloodClub||(e.bloodClub===''?t('bldClubNoneVal'):t('bldClubWait')))}</td>`,
    bld:    e=>`<td>${e.donatedAt?t('repYes'):t('repNo')}</td>`,
    kt:     e=>`<td>${_ktRaceOk(e.triRace)?esc(_ktRaceName(e.triRace)):`<span class="rp-amber">${t('rshNotYet')}</span>`}${e.triTeam?` &middot; <bdi dir="ltr">${esc(e.triTeam)}</bdi>${e.triLegs?' '+esc(_ktLegsTxt(e.triLegs)):''}`:''}${_t1BikeRep(e)?`<div>${esc(_t1BikeRep(e))}</div>`:''}</td>`, // and a relay racer's team and legs, and the bike
    rr:     e=>`<td>${e.raceReg==='yes'?t('repYes'):e.raceReg==='no'?`<span class="rp-amber">${t('repNo')}</span>`:`<span class="rp-amber">${t('rshNotYet')}</span>`}</td>`,
    height: e=>`<td>${e.height?esc(e.height)+' '+t('cmUnit'):'—'}</td>`,
    bike:   e=>{const bikes=getAssignedBikes(e).map(b=>b.name).join(', ');
                const fit=_entryFitText(e);return`<td>${esc(typeLabel(resolvedType(e))+_orTxt(e))}${fit?' '+esc(fit):''}${bikes?' &middot; '+esc(bikes):''}</td>`;},
    payment:e=>`<td>${_payCell(e)}</td>`,
    status: e=>`<td class="${_stCls[e.status]||'rp-st'}">${(_run||_noCycle(sess))&&e.status==='active'?t('anFunnelCheckedIn'):reportStatusLabel(e.status)}</td>`, // a runner is not "On Bike"
    ig:     e=>`<td>${esc(_igCellTxt(e.customerId))||'—'}</td>`,
  };
  // the columns this session's sheet carries (_repColFits: membership on the run, not on a ride night); a
  // sheet of one distance needs no distance column
  const _sel=_REP_COLS.filter(c=>_ro.cols[c.k]&&_repColFits(sess,c.k)&&!(c.k==='km'&&_km!=null)&&(c.k!=='code'||entries.some(e=>e.promoCode||e.rideCode)));
  const _cols=_sel.length?_sel:_REP_COLS.filter(c=>c.k==='qnum'||c.k==='name');
  _codeOn=_cols.some(c=>c.k==='code');
  const _head=_cols.map(c=>`<th>${t(c.key)}</th>`).join('');
  const rows=entries.map((e,i)=>`<tr>${_cols.map(c=>_cell[c.k](e,i)).join('')}</tr>`).join('')
    ||`<tr><td colspan="${_cols.length}" class="rp-empty">—</td></tr>`;
  const vatIncl=Math.round(paidSAR*_vatRate()/(1+_vatRate())*100)/100; // Settings > Business (vat_pct)
  // A free run takes no money: its tiles count the runners (and, on the full report, each distance).
  const _tile=(n,lbl)=>`<div class="total-item"><span class="total-num">${n}</span><span class="total-lbl">${lbl}</span></div>`;
  const _runTiles=()=>_tile(entries.length,t('repRunners'))+_tile(nCheckedIn,t('anFunnelCheckedIn'))+_tile(entries.filter(e=>e.status==='done').length,t('statusDone'))
    +(_km==null?_repKmList(sessId).map(k=>_tile(_repKmRows(entries,_repKmArg(k)).length,esc(_repKmName(k)))).join(''):'')+_snTile(entries)+_infTile(entries)+_foodTile(entries)+_fwkTile(entries)+_proTiles(entries);
  const body=`
    ${_ro.sections.summary&&(_run||_isBlood(sess))?`<div class="totals">${_isBlood(sess)?_tile(entries.filter(e=>!_bldVis(e)).length,t('bldStatDonors'))+_tile(entries.filter(_bldVis).length,t('bldStatVisitors'))+_tile(nCheckedIn,t('anFunnelCheckedIn'))+_tile(entries.filter(e=>e.donatedAt).length,t('bldColDonated')):_runTiles()}</div>`:''}
    ${_ro.sections.summary&&!_run&&!_isBlood(sess)?`<div class="totals">
      <div class="total-item"><span class="total-num">${entries.length}</span><span class="total-lbl">${t('printTotalRiders')}</span></div>
      <div class="total-item"><span class="total-num">${nCheckedIn}</span><span class="total-lbl">${t('anFunnelCheckedIn')}</span></div>
      <div class="total-item dark"><span class="total-num">${_rpSar(paidSAR)}</span><span class="total-lbl">${t('printCollected')}</span></div>
      <div class="total-item"><span class="total-num">${_rpSar(cardSAR)}</span><span class="total-lbl">${t('cashCard')}</span></div>
      <div class="total-item"><span class="total-num">${_rpSar(cashSAR)}</span><span class="total-lbl">${t('cashCash')}</span></div>
      ${onlSAR>0?`<div class="total-item"><span class="total-num">${_rpSar(onlSAR)}</span><span class="total-lbl">${t('payOnline')}</span></div>`:''}
      ${ms.transfer>0?`<div class="total-item"><span class="total-num">${_rpSar(ms.transfer)}</span><span class="total-lbl">${t('cwTransfer')}</span></div>`:''}
      ${ms.wallet>0?`<div class="total-item"><span class="total-num">${_rpSar(ms.wallet)}</span><span class="total-lbl">${t('cwTitle')}</span></div>`:''}
      ${ms.unknown>0?`<div class="total-item"><span class="total-num rp-amber">${_rpSar(ms.unknown)}</span><span class="total-lbl rp-amber">${t('mnyUnknown')}</span></div>`:''}
      ${_snTile(entries)}${_infTile(entries)}${_foodTile(entries)}${_fwkTile(entries)}${_proTiles(entries)}
    </div>`:''}
    ${_igTileHtml(_igTotal(entries.map(e=>e.customerId)),_ro.sections)}
    <table>
      <thead><tr>${_head}</tr></thead>
      <tbody>${rows}</tbody>
    </table>
    ${(_ro.sections.addons&&addonSales.totalUnits>0)?`
    <h2>${t('repAddonsSold')}</h2>
    <table>
      <thead><tr><th>${t('repAddon')}</th><th>${t('repBrand')}</th><th class="rp-te">${t('repBookings')}</th><th class="rp-te">${t('repValueSar')}</th></tr></thead>
      <tbody>${addonSales.items.map(a=>`<tr><td class="rp-name">${esc(a.name)}</td><td>${esc(a.brand||'—')}</td><td class="rp-te">${a.units}</td><td class="rp-te">${_rpAmt(a.value)}</td></tr>`).join('')}
        <tr class="rp-b8"><td>${t('repTotal')}</td><td></td><td class="rp-te">${addonSales.totalUnits}</td><td class="rp-te">${_rpAmt(addonSales.totalValue)}</td></tr>
      </tbody>
    </table>`:''}
    ${(_ro.sections.sales&&_km==null&&sessPurch.units>0)?`
    <h2>${t('cashSalesTitle')}</h2>
    <table>
      <thead><tr><th>${t('invCategory')}</th><th class="rp-te">${t('cashQtyCol')}</th><th class="rp-te">${t('repValueSar')}</th></tr></thead>
      <tbody>${sessPurch.cats.map(c=>`<tr><td class="rp-name">${esc(_invCatLabel(c.cat))}</td><td class="rp-te">${c.qty}</td><td class="rp-te">${_rpAmt(c.value)}</td></tr>`).join('')}
        ${sessPurch.discount>0?`<tr><td>${t('cashDiscount')}</td><td></td><td class="rp-te">${_rpAmt(-sessPurch.discount)}</td></tr>`:''}
        <tr class="rp-b8"><td>${t('repTotal')}</td><td class="rp-te">${sessPurch.units}</td><td class="rp-te">${_rpAmt(sessPurch.value)}</td></tr>
      </tbody>
    </table>
    <div class="rp-salesline">${t('printCollected')}: <strong>${_rpSar(sessPurch.collected)}</strong>${sessPurch.pending>0?` &nbsp;·&nbsp; ${t('printPending')}: <strong class="rp-amber">${_rpSar(sessPurch.pending)}</strong>`:''}${sessPurch.team>0?` &nbsp;·&nbsp; ${t('payTeam')}: <strong>${_rpSar(sessPurch.team)}</strong>`:''}${sessPurch.free>0?` &nbsp;·&nbsp; ${t('onTheHouseLabel')}: <strong>${_rpSar(sessPurch.free)}</strong>`:''}</div>`:''}`;
  const _sTime=(()=>{try{return sessionTime(sess);}catch(_){return'';}})();
  const html=_reportShell({rid:km?'run':'session',
    kind:t('printReportTitle'),
    title:`${dayLabel(sess.day)} &middot; ${shortDate(sess.session_date||sess.sessionDate||sess.id)}${_sTime?` &middot; ${_sTime}`:''} &middot; ${esc(_evName(sess)+_sgDot(sess))}${_km!=null?` &middot; ${esc(_repKmName(_km))}`:''}`, // the ride's name in the reader's language: a Petromin, workshop or swim sheet no longer says Corniche Circuit in English
    subtitle:_bfAt(sess)?esc(_bfAt(sess)):'',
    refNo:'MM-RPT-'+String(sess.session_date||sess.id).slice(2,10).replace(/-/g,'')+(_km==null?'':_km==='none'?'-0K':`-${_km}K`),
    // The Collected tile already gives the total; the foot keeps only what it adds, the VAT inside it.
    // A free run has neither.
    note:(_run||_isBlood(sess))?'':`${t('repVatIncl')} <strong>${_rpSar(vatIncl)}</strong>`,
    body});
  logAction(_lgw(()=>t('logPrintedReport')));{const o=_repOpts().cols;_piiExport('report '+(sess.session_date||sess.id),entries.length,[o.phone&&'phone',o.em&&'emergency'],'print');}
  if(_openReport(html,1100,760)===null)toast(t('repPopupBlocked'),'info'); // opened after the contacts' read, past the tap: the next tap opens at once
}

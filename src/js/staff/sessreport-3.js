// km: one distance of Run for Her (3 | 5 | 'none'), from the builder's per-distance lines.
function exportSessionExcel(km){
  if(!_can('export')){toast(t('capNoExport'),'error');return;} // a file of riders' contacts: export's gate, as every other (bug hunt 2026-12-09, app50-3)
  const sessId=S.sfSession;if(sessId==='all')return;
  const sess=_sessDisp(sessId);if(!sess)return;
  // Saturday Social Ride: roster-style export (same riders/columns as the printed roster,
  // height included) — the JCC columns below (price/payment/add-ons) don't apply to the free ride.
  if(_isApprovalRide(sess)){
    const riders=_rosterRiders(sess);
    if(!riders.length){toast(t('toastNoExport'),'warning');return;}
    const statusOf=_rosterStatus;
    const _showMem=!!_repOpts().cols.member;
    const _ptn=!!_repPtnSync(sessId).cols.ptn; // the partner a rider booked through (Defe, 2026-10-17)
    const _bike=_needsBike(sess); // no frame to size, no type to hand over
    const _ig=!!_repOpts().cols.ig;
    // the code each came with: a Saturday ride code by its name (20261108120000), any other in words with its kind (2026-11-08)
    const _rc=riders.some(e=>e.rideCode||e.promoCode),_rcSat=!riders.some(e=>e.promoCode);
    const headers=['#',t('nameLabel'),...(_showMem?[t('colMember')]:[]),...(_ptn?[t('colPartner')]:[]),...(_rc?[t(_rcSat?'satcF':'codeCol')]:[]),t('repColPhone'),...(_bike?[t('heightLabel')+' ('+t('cmUnit')+')',t('repColType')]:[]),t('colStatus'),...(_ig?[t('igTitle')]:[])];
    const rosterRows=riders.map((e,i)=>{
      const phone=e.phone||(e.customerId?((getCustomers().find(x=>x.id===e.customerId)||{}).phone||''):'')||'';
      const n=_ig?_igNum(e.customerId):null;
      return[_rideKind(sess)==='saturday'&&e.queueNum!=null?'#'+e.queueNum:i+1,e.name||'',...(_showMem?[t(_isSatMember(e)?'memberYes':'memberNo')]:[]),...(_ptn?[e.partner?[_ptnLabel(e.partner),_ptnCodeName(e),_ptnShirt(e)].filter(Boolean).join(' · '):'']:[]),...(_rc?[_rcSat?(e.rideCode?_satcLabel(e.rideCode):''):_codeTxt(e)]:[]),phone,...(_bike?[e.height||'',typeLabel(resolvedType(e))]:[]),statusOf(e),...(_ig?[n==null?'':n]:[])];
    });
    const igRows=_igCsvRows(_igTotal(riders.map(e=>e.customerId)),_repOpts().sections);
    _downloadCsv(`roster_${dayLabel(sess.day)}_${sess.session_date||sess.id}.csv`,[headers,...rosterRows,...igRows],'roster '+(sess.session_date||sess.id));
    return;
  }
  // The sheet follows the export dialog as the PDF does: the same riders (every live outcome,
  // Expected and No-show included, after the dialog's filters), the ticked columns, and the
  // add-on and cashier blocks only when their sections are on. It used to ignore the dialog
  // entirely: "Payment: Pending" still exported everyone, and a paid no-show was on the
  // printed sheet but missing from the file.
  const _ro=_repOpts();
  const _run=_isRun(sess);
  const _km=_run?_repKmArg(km):null;
  const entries=_repKmRows(_repRows(sessId),_km);
  if(!entries.length){toast(t('toastNoExport'),'warning');return;}
  const _emw=_repEmWait(sess);if(_emw){_emw.then(ok=>{if(ok)exportSessionExcel(km);});return;} // the runners' contacts first, then the file
  // One row per booking, as the PDF prints them (full review 2026-12-22, app55-2): an account's bookings used to fold
  // into one row under the first rider's name, contacts and the "top" status, so a parent's two children and their
  // no-shows were missing from the file.
  const groups=entries.map(e=>[e]);
  const statusPriority={active:0,waiting:1,done:2,noshow:3,cancelled:4};
  const addonSales=addonSalesFromGroups(groups);
  // Each builder column and the sheet columns it stands for: phone brings the email beside it,
  // bike brings the type, payment brings the price and the add-ons - as the sheet always had.
  const _xc={
    seq:    {h:[t('repColSeq')],v:x=>[x.seq]},
    qnum:   {h:[t('colBookingNum')],v:x=>[x.qNums]}, // the builder's and the PDF's word for it ("#" sat beside "No.")
    name:   {h:[t('nameLabel')],v:x=>[x.lead.name]},
    km:     {h:[t('runKmLabel')],v:x=>[x.kms]},
    member: {h:[t('colMember')],v:x=>[t(_isSatMember(x.lead)?'memberYes':'memberNo')]},
    ptn:    {h:[t('colPartner')],v:x=>[x.lead.partner?_ptnLabel(x.lead.partner):'']},
    code:   {h:[t('codeCol')],v:x=>[_codeTxt(x.group)]},
    phone:  {h:[t('repColPhone'),t('repColEmail')],v:x=>[x.lead.phone||'',x.lead.email||'']},
    em:     {h:[t('emTitle')],v:x=>{const c=_repEmText(x.lead);return[c?[c.name,c.rel,c.phone].filter(Boolean).join(' · '):''];}},
    share:  {h:[t('rshCol')],v:x=>[x.lead.shareAt?t('repYes'):x.lead.shareAt===null?t('rshNotYet'):'']},
    brole:  {h:[t('bldColRole')],v:x=>[_bldWho(x.lead)]},
    bclub:  {h:[t('bldClubCol')],v:x=>[x.lead.bloodClub||(x.lead.bloodClub===''?t('bldClubNoneVal'):t('bldClubWait'))]},
    bld:    {h:[t('bldColDonated')],v:x=>[x.lead.donatedAt?t('repYes'):t('repNo')]},
    kt:     {h:[t('ktRaceCol'),t('ktTeamK'),t('bikeTypeLabel')],v:x=>[_ktRaceName(x.lead.triRace)||t('rshNotYet'),x.lead.triTeam?x.lead.triTeam+(x.lead.triLegs?' · '+_ktLegsTxt(x.lead.triLegs):''):'',_t1BikeRep(x.lead)]},
    rr:     {h:[t('defeRegCol')],v:x=>[x.lead.raceReg==='yes'?t('repYes'):x.lead.raceReg==='no'?t('repNo'):t('rshNotYet')]},
    height: {h:[t('heightLabel')+' ('+t('cmUnit')+')'],v:x=>[x.heights]},
    bike:   {h:[t('repColType'),t('colBike')],v:x=>[x.types,x.bikes]},
    payment:{h:[t('repPriceSar'),t('addonsLabel'),t('colPayment')],v:x=>[x.totalPrice,x.addonNames,x.payLabel]},
    status: {h:[t('colStatus')],v:x=>[(_run||_noCycle(sess))&&x.topStatus==='active'?t('anFunnelCheckedIn'):reportStatusLabel(x.topStatus)]}, // a runner is not "On Bike"
    ig:     {h:[t('igTitle')],v:x=>{const n=_igNum(x.lead.customerId);return[n==null?'':n];}},
  };
  // the columns this session's sheet carries (_repColFits), as on the PDF; a sheet of one distance needs no distance column
  const _pick=_REP_COLS.filter(c=>_xc[c.k]&&_ro.cols[c.k]&&_repColFits(sess,c.k)&&!(c.k==='km'&&_km!=null)&&(c.k!=='code'||entries.some(e=>e.promoCode||e.rideCode)));
  const _cols=(_pick.length?_pick:_REP_COLS.filter(c=>c.k==='qnum'||c.k==='name')).map(c=>_xc[c.k]);
  const headers=_cols.flatMap(c=>c.h);
  const rows=groups.map((group,_i)=>{
    const lead=group[0];
    const qNums=group.map(x=>`#${x.queueNum}`).join(', ');
    const bikes=[...new Set(group.flatMap(x=>getAssignedBikes(x).map(b=>b.name)))].join('; ')||'—';
    const totalPrice=group.reduce((s,x)=>s+(x.price??DEFAULT_PRICE),0);
    const allPaid=group.every(x=>x.paid);const somePaid=group.some(x=>x.paid);
    const payLabel=!totalPrice?t('freeLabel'):allPaid?t('paidLabel'):somePaid?t('repPayPartial'):t('pendingLabel'); // free, as the PDF says it: a free runner read "Pending"
    const topStatus=group.slice().sort((a,b)=>(statusPriority[a.status]??5)-(statusPriority[b.status]??5))[0].status;
    const types=[...new Set(group.map(x=>resolvedType(x)).filter(Boolean))].join(', ')||'—';
    const _grpAd={};group.forEach(x=>entryAddons(x).forEach(a=>{_grpAd[a.id]=(_grpAd[a.id]||0)+a.qty;})); // aggregate every rider's add-ons
    const addonNames=Object.entries(_grpAd).map(([id,qty])=>{const it=(S.inventory||[]).find(x=>x.id===id);return (it?it.name:id)+(qty>1?` ×${qty}`:'');}).join('; ')||'—';
    const heights=[...new Set(group.map(x=>x.height).filter(Boolean))].join(', ');
    const kms=[...new Set(group.map(x=>_runKmOk(x.runKm)?_runKmTxt(x.runKm):''))].filter(Boolean).join(', ');
    const x={seq:_i+1,qNums,lead,group,types,bikes,totalPrice,addonNames,payLabel,topStatus,heights,kms};
    return _cols.flatMap(c=>c.v(x));
  });
  // Append an add-on sales summary block below the bookings
  const summary=(_ro.sections.addons&&addonSales.totalUnits>0)?[[],[t('repAddon'),t('repBrand'),t('repBookings'),t('repValueSar')],
    ...addonSales.items.map(a=>[a.name,a.brand||'',a.units,a.value]),
    [t('repTotal'),'',addonSales.totalUnits,addonSales.totalValue]]:[];
  // Cashier sales for the session, grouped by inventory category: the whole session's, so a sheet of
  // one distance leaves them to the full report rather than counting them on every distance
  const sessPurch=_salesTotals(_cashSessionLines(sessId));
  const cashRows=(_ro.sections.sales&&_km==null&&sessPurch.units>0)?[[],[t('cashSalesTitle')],[t('invCategory'),t('cashQtyCol'),t('repValueSar')],
    ...sessPurch.cats.map(c=>[_invCatLabel(c.cat),c.qty,c.value]),
    ...(sessPurch.discount>0?[[t('cashDiscount'),'',-sessPurch.discount]]:[]),
    [t('repTotal'),sessPurch.units,sessPurch.value],
    [t('printCollected'),'',sessPurch.collected],[t('printPending'),'',sessPurch.pending],...(sessPurch.team>0?[[t('payTeam'),'',sessPurch.team]]:[]),...(sessPurch.free>0?[[t('onTheHouseLabel'),'',sessPurch.free]]:[])]:[];
  const _kmTag=_km==null?'':_km==='none'?'_no-distance':`_${_km}km`;
  const igRows=_igCsvRows(_igTotal(entries.map(e=>e.customerId)),_ro.sections);
  _downloadCsv(`report_${dayLabel(sess.day)}_${sess.session_date||sess.id}${_kmTag}.csv`,[headers,...rows,...summary,...cashRows,...igRows],'report '+(sess.session_date||sess.id)+_kmTag.replace('_',' '),rows.length);
}

// ── Report builder ─────────────────────────────────────────────────────────
// Every printed report is customizable: pick the columns and sections it carries,
// and filter the rows (e.g. only Hybrid riders). Choices persist per device.
const _REP_COLS=[
  // A plain 1..N down the page, which the booking number is not: queue numbers have gaps
  // (cancellations, a rider moved from another night) and rarely start at 1, so counting
  // rows off a printed sheet meant counting by hand.
  {k:'seq',     key:'repColSeq'},
  {k:'qnum',    key:'colBookingNum'},
  {k:'name',    key:'nameLabel'},
  {k:'km',      key:'runKmLabel'}, // Run for Her's 3 km / 5 km, offered on a run alone (_repColFits)
  {k:'member',  key:'colMember'},
  {k:'ptn',     key:'colPartner'}, // a partner's booking (Defe, 2026-10-17): the partner's name, off until ticked
  {k:'code',    key:'codeCol'}, // the code each booking used, its kind and the code (2026-11-08); only on a sheet that has one
  {k:'phone',   key:'phoneNum'},
  {k:'em',      key:'emTitle'}, // Run for Her's emergency contacts, off until ticked: read from the server when on (_repEmLoad)
  {k:'share',   key:'rshCol'}, // and whether each runner agreed that their details go to Sela and JYC (data_share_at, 2026-10-06)
  {k:'brole',   key:'bldColRole'}, // the Blood Donation event: donor or visitor (blood_role, 2026-11-05)
  {k:'bclub',   key:'bldClubCol'}, // and their club or community (blood_club, 2026-11-05)
  {k:'bld',     key:'bldColDonated'}, // the Blood Donation event: confirmed donors (donated_at, 2026-11-03)
  {k:'rr',      key:'defeRegCol'},
  {k:'kt',      key:'ktRaceCol'}, // the KAUST Triathlon: which race each member is doing (tri_race, 2026-11-22) // the Defe run: whether each runner registered for the race (race_reg, 2026-10-18)
  {k:'height',  key:'colHeight'},
  {k:'bike',    key:'colBike'},
  {k:'payment', key:'colPayment'},
  {k:'status',  key:'colStatus'},
  {k:'ig',      key:'igTitle'}, // each rider's Instagram followers (the owner, 2026-10-09)
];
const _REP_SECTIONS=[
  {k:'summary', key:'repOptSummary'},
  {k:'addons',  key:'repAddonsSold'},
  {k:'sales',   key:'cashSalesTitle'},
  {k:'ig',      key:'igSectTotal'}, // the followers of every account on the sheet, added up
  {k:'igAvg',   key:'igSectAvg'},   // and their average, beside the community's (2026-10-09)
];
function _repDefaults(){
  return {cols:{seq:1,qnum:1,name:1,km:1,member:1,ptn:0,code:1,phone:0,em:0,share:1,brole:1,bclub:1,bld:1,rr:1,kt:1,height:0,bike:1,payment:1,status:1,ig:0},
          sections:{summary:1,addons:1,sales:1,ig:0,igAvg:0},
          fType:'all',fStatus:'all',fPay:'all',fMember:'all'};
}
function _repOpts(){
  if(!S._repOpts){
    let saved=null;
    try{saved=JSON.parse(localStorage.getItem('cq_rep_opts')||'null');}catch(e){}
    const d=_repDefaults();
    S._repOpts=saved?{...d,...saved,cols:{...d.cols,...(saved.cols||{})},sections:{...d.sections,...(saved.sections||{})}}:d;
  }
  return S._repOpts;
}
function _repSave(){try{localStorage.setItem('cq_rep_opts',JSON.stringify(_repOpts()));}catch(e){}}
// The Partner column is on by itself for a ride that has partner bookings, off for one that has none (the
// owner, 2026-10-17); a tick or untick staff make holds for that ride alone (ptnPick = its id, ptnVal = the
// pick itself, since opening another ride writes that ride's default into the one shared cols.ptn).
function _repPtnSync(sid){
  const o=_repOpts();
  if(o.ptnPick===sid&&o.ptnVal!=null)o.cols.ptn=o.ptnVal?1:0;
  else if(o.ptnPick!==sid)o.cols.ptn=sid&&sid!=='all'&&(_qBySession().get(sid)||[]).some(e=>e.partner&&!['cancelled','removed'].includes(e.status))?1:0;
  return o;
}
// A tap on a builder row repaints that row alone: rebuilding the dialog sent it back to the
// top, replayed its entrance and dropped focus, which read as the whole thing refreshing.
function _repPaintRow(kind,k,on,rebuild){
  const b=document.querySelector(`#print-opts-modal [data-rep="${kind}:${k}"]`);
  if(!b){rebuild();return;}
  const svg=b.querySelector('svg');if(svg)svg.outerHTML=on?_artIcon('boxOn',15):_artIcon('boxOff',15);
  b.setAttribute('aria-pressed',on?'true':'false');
  const sel=b.parentElement&&b.parentElement.querySelector('select');if(sel)sel.disabled=!on; // a chart's type picker follows its switch
  // The nationality depth lives outside that row, so it has to be told as well.
  if(kind==='chartsOn'&&k==='nationality'){const d=document.getElementById('acr-nat-top');if(d)d.disabled=!on;}
  // So do the account report's two nationality sections' "counted among" pickers.
  if(kind==='sections'&&(k==='natMissing'||k==='natFew')){const d=document.getElementById(`acr-${k}-in`);if(d)d.disabled=!on;}
  _rbAgain();
}
function _repToggle(kind,k){const o=_repOpts();o[kind][k]=o[kind][k]?0:1;if(kind==='cols'&&k==='ptn'){o.ptnPick=S.sfSession;o.ptnVal=o.cols.ptn;}_repSave();_repPaintRow(kind,k,o[kind][k],showPrintReportOptions);
  if(kind==='cols'&&k==='em'&&o.cols.em)_repEmLoad(S.sfSession);} // ticked: the contacts are read now, so Print opens at once
function _repSetFilter(k,v){_repOpts()[k]=v;_repSave();_repKmPaint();_repIgPaint();_rbAgain();} // the select already shows the pick; only the per-distance counts follow it
function _repReset(){S._repOpts=_repDefaults();_repSave();showPrintReportOptions();}
// Rows the report should carry, after the builder's filters. The bike type is no filter where nobody
// rides one: a type saved on a ride night would otherwise empty a run's report.
function _repFilter(list){
  const o=_repOpts();
  return list.filter(e=>{
    if(o.fType!=='all'&&_needsBike(_rowSess(e))&&resolvedType(e)!==o.fType)return false;
    if(o.fStatus!=='all'&&e.status!==o.fStatus)return false;
    const _bl=_isBlood(_rowSess(e)); // no payment on this event; its own two filters. A blood type not read yet holds nobody back.
    if(!_bl&&o.fPay==='paid'&&!e.paid)return false;
    if(!_bl&&o.fPay==='pending'&&e.paid)return false;
    if(_bl&&o.fRole&&o.fRole!=='all'&&_bldVis(e)!==(o.fRole==='visitor'))return false;
    if(_bl&&o.fDon&&o.fDon!=='all'&&!!e.donatedAt!==(o.fDon==='yes'))return false;
    if(_bl&&o.fBt&&o.fBt!=='all'){if(_bldVis(e))return false;const b=S._bldBt&&S._bldBt.get(e.customerId);if(b!==undefined&&(o.fBt==='unset'?!!b:!_btIs(b,o.fBt)))return false;}
    if(o.fMember==='member'&&!_isSatMember(e))return false;
    if(o.fMember==='nonmember'&&_isSatMember(e))return false;
    return true;
  });
}
// The session report's rows (the PDF's and the Excel's): every live outcome, Expected and No-show
// included, after the builder's filters, in queue-number order.
function _repRows(sessId){
  return _repFilter(getQueue()
    .filter(e=>e.sessionId===sessId&&['waiting','active','done','noshow'].includes(e.status))
    .sort((a,b)=>a.queueNum-b.queueNum));
}
// Which builder columns a session's report carries: the distance and the emergency contact on Run for
// Her alone, membership where a sheet prints it (the Saturday roster and the run's report; it was offered,
// ticked and ignored on every other sheet), and no height or bike where nobody rides one (a runner's
// line read "Bike: None").
function _repColFits(sess,k){
  if(k==='km'||k==='em')return _isRun(sess);
  if(k==='share')return _rideKind(sess)==='runher';
  if(k==='rr')return _isRaceRegSess(sess);
  if(k==='kt')return _isKtri(sess); // the KAUST Triathlon: which race (2026-11-22) // the Defe run: registered for the race (2026-10-18)
  if(k==='bld'||k==='brole'||k==='bclub')return _isBlood(sess);
  if(k==='payment')return !_isBlood(sess); // the Blood Donation event never mentions a price (2026-11-03)
  if(k==='member')return !sess||_isApprovalRide(sess)||_isRun(sess);
  if(k==='ptn')return !sess||_isApprovalRide(sess);
  if(k==='height'||k==='bike')return !sess||_needsBike(sess);
  return true;
}

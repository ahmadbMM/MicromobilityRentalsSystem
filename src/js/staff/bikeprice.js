// ── Bike types and prices (the user, 2026-12-03: "add an option to extract a report builder out of all sessions applicable to
// contain all bike types and sizes and prices") ─────────────────────────────────────────────────────────────────────────────
// Every session a bike is ridden on (_needsBike: no swim, run, yoga...), each bike type it offers riders (bikeTypeOpts as the
// booking page: no Any, Road Carbon only where carbon goes, own bike where offered), the price a rider pays for it there (a
// free ride 0, an event's seat price, else the type's fare), the sizes the type comes in with the heights each suits (the
// owner's SIZE_CHART), the session's places, bookings and places left per type (and per size where the session counts sizes),
// and whether staff closed the type. A row is a type on a session, a size on a session, or a session (its types in one cell).
// Sections: the price list (standard and employee fares, sizes and heights), the fleet by type and size, the sessions. PDF,
// Excel and CSV. Prices are plain numbers under a "(SAR)" heading: they are public on the booking page, so a staffer who is no
// admin prints them too (_rxNoMoney takes only SAR amounts). Choices stay on this device (cq_bikeprice_rep_opts). Names _bpr*.
// Opened from Reports (Rides and bookings) and from the Sessions section's head.
const BPR_COLS=[['seq','repColSeq',6,'tzs'],['date','dateLabel',12,'tzs'],['day','bprCDay',11,'tzs'],['time','bprCTime',16,'tzs'],['sess','bprCSess',26,'tzs'],
  ['venue','bprCVenue',18,'tzs'],['status','colStatus',12,'tzs'],['type','bprCType',14,'tz'],['price','bprCPrice',10,'tz'],['sizes','bprCSizes',18,'t'],
  ['heights','bprCHeights',40,'t'],['size','bprCSize',7,'z'],['height','bprCHeight',14,'z'],['places','bprCPlaces',8,'tzs'],['booked','bprCBooked',8,'tzs'],
  ['left','bprCLeft',8,'tzs'],['fleet','bprCFleet',9,'tz'],['closed','bprCClosed',9,'tz'],['types','bprCTypes',48,'s'],['note','bprCNote',16,'tz']];
const BPR_SECS=['prices','fleet','list'],BPR_SECKEYS={prices:'bprSecPrices',fleet:'bprSecFleet',list:'bprSecList'};
const BPR_LAYS=[['t','bprLayT'],['z','bprLayZ'],['s','bprLayS']],BPR_WHEN=[['up','bprWUp'],['past','bprWPast'],['all','filterAll']];
const BPR_GROUPS=[['none','vrbGNone'],['sess','bprCSess'],['type','bprCType'],['kind','bprGKind']];
function _bprDefaults(){return{lay:'t',cols:['seq','date','time','sess','type','price','sizes','heights','size','height','types','places','booked','left','closed'],secs:[...BPR_SECS],when:'up',
  from:'',to:'',kinds:[],types:[],live:1,closed:1,own:0,group:'sess'};}
function _bprOpts(){
  if(!S._bprO){let sv=null;try{sv=JSON.parse(localStorage.getItem('cq_bikeprice_rep_opts')||'null');}catch(_){}
    const d=_bprDefaults(),o=sv&&typeof sv==='object'?{...d,...sv}:d,A=(v,ok)=>Array.isArray(v)?v.filter(ok):null;
    o.cols=A(o.cols,k=>BPR_COLS.some(c=>c[0]===k))||d.cols;o.secs=A(o.secs,k=>BPR_SECS.includes(k))||d.secs;
    o.kinds=A(o.kinds,k=>typeof k==='string')||[];o.types=A(o.types,k=>CUST_TYPES.includes(k))||[];
    if(!BPR_LAYS.some(x=>x[0]===o.lay))o.lay='t';if(!BPR_WHEN.some(x=>x[0]===o.when))o.when='up';if(!BPR_GROUPS.some(x=>x[0]===o.group))o.group='sess';
    S._bprO=o;}
  return S._bprO;
}
function _bprSave(){try{localStorage.setItem('cq_bikeprice_rep_opts',JSON.stringify(_bprOpts()));}catch(_){}}
function _bprLbl(k){const c=BPR_COLS.find(x=>x[0]===k);return t(c?c[1]:k);}
// The sizes a type comes in, smallest first, each with the heights it suits: [[size, '145-159 cm'], ...]. None for an own bike.
function _bprSizes(ty){
  if(ty==='Own'||ty==='None')return[];const cm=t('cmUnit');
  if(ty==='Kids')return[['Kids',`≤ ${KIDS_MAX_CM} ${cm}`]];
  const base=PREMIUM_TIERS[ty]||ty,ch=_own(SIZE_CHART,base)?SIZE_CHART[base]:SIZE_CHART.Road;let lo=KIDS_MAX_CM+1;
  return ch.map(([max,z])=>{const r=max===Infinity?`${lo}+ ${cm}`:`${lo}-${max} ${cm}`;lo=max+1;return[z,r];});
}
// The bike types riders can book on a session, as its booking page offers them.
function _bprTypes(s,o){return bikeTypeOpts(_ownOffered(s),_noCarbon(s)).filter(ty=>ty!=='Any'&&(o.own||ty!=='Own')&&(o.closed||!_typeClosed(s,ty))&&(!o.types.length||o.types.includes(ty)));}
// [price, note] a rider pays for a type on this session.
function _bprPrice(s,ty){
  if(ty==='Own')return[0,t('bprOwnNote')];
  if(_isFreeRide(s))return[0,t('bprFree')];
  const seat=_evSeatPrice(s);if(seat!=null)return[seat,t('bprSeat')];
  return[priceForType(ty),''];
}
// The places a session keeps for one size of a type, when it counts sizes (the size grid, or the bikes picked); else null.
function _bprSizePlaces(s,ty,z){
  const sl=parseSlots(s.bike_slots)||{},base=PREMIUM_TIERS[ty]||ty;
  // A carbon bike is a Road bike with a carbon frame, not a type of its own (full review 2026-12-22, app73-3).
  if(Array.isArray(sl._bikes))return sl._bikes.map(id=>bikeById(id)).filter(b=>b&&(ty!==base?_bkSlotType(b)===base&&b.frame_type==='Carbon':_bkSlotType(b)===ty)&&(z==='Kids'||b.size===z)).length;
  const v=sl[ty]||(ty!==base?null:sl[base]);return v&&typeof v==='object'?Number(v[z])||0:null;
}
// The fleet's bikes of a type and size: [in the fleet (not retired or missing), available now].
function _bprFleet(ty,z){
  const base=PREMIUM_TIERS[ty]||ty,L=(S.bikes||[]).filter(b=>b&&(ty!==base?_bkIs(b,base)&&b.frame_type==='Carbon':_bkIs(b,ty))&&(!z||z==='Kids'&&ty==='Kids'||b.size===z)&&b.status!=='retired'&&b.status!=='missing');
  return[L.length,L.filter(b=>b.status==='available').length];
}
function _bprStatus(s){return t(s.status==='open'?'statusOpen':s.status==='full'?'statusFull':'statusClosed');}
function _bprKindName(k){return t(SESS_SHORT_KEY[k]||'snJcc');}
// The sessions the choices keep, in the Sessions section's order.
function _bprSess(o){
  const td=todayStr();
  return(S.sessions||[]).filter(s=>{
    if(!s||s.status==='deleted'||s.cancelled_at||!_needsBike(s))return false;
    const d=String(s.session_date||s.id).slice(0,10);
    if(o.when==='up'&&d<td||o.when==='past'&&d>=td)return false;
    if(o.from&&d<o.from||o.to&&d>o.to)return false;
    if(o.live&&!_sessLive(s))return false;
    return!o.kinds.length||o.kinds.includes(_rideKind(s));
  }).sort(_sessOrder);
}
function _bprBuild(o){
  const SS=_bprSess(o),rows=[];
  SS.forEach(s=>{
    const tys=_bprTypes(s,o),base={s,d:String(s.session_date||s.id).slice(0,10),kind:_rideKind(s)};
    if(o.lay==='s'){if(tys.length)rows.push({...base,tys});return;}
    tys.forEach(ty=>{
      const[price,note]=_bprPrice(s,ty),pl=ty==='Own'?null:_n6rTypePlaces(s,ty),bk=_n6rHeld(s,ty),cl=_typeClosed(s,ty);
      const r={...base,ty,price,note,places:pl,booked:bk,closed:cl};
      if(o.lay==='z'){const Z=_bprSizes(ty);if(!Z.length)rows.push({...r,z:'',band:''});
        Z.forEach(([z,band])=>rows.push({...r,z,band,places:_bprSizePlaces(s,ty,z),booked:'',sizeRow:1}));}
      else rows.push(r);
    });
  });
  const gk=r=>o.group==='sess'?[0,_sessLabel(r.s)]:o.group==='type'?[CUST_TYPES.indexOf(r.ty),r.ty?typeLabel(r.ty):'']:o.group==='kind'?[0,_bprKindName(r.kind)]:[0,''];
  const groups=[],m=new Map();
  rows.forEach(r=>{const[ord,lbl]=gk(r),k=ord+'|'+lbl;if(!m.has(k)){const g={ord,lbl,rows:[]};m.set(k,g);groups.push(g);}m.get(k).rows.push(r);});
  if(o.group==='type')groups.sort((a,b)=>a.ord-b.ord);
  let n=0;groups.forEach(g=>g.rows.forEach(r=>{r.seq=++n;}));
  let cols=o.cols.filter(k=>BPR_COLS.find(c=>c[0]===k)[3].includes(o.lay));if(!cols.length)cols=['sess'];
  return{SS,groups,rows:groups.flatMap(g=>g.rows),cols};
}
function _bprCell(k,r){
  const s=r.s,sl=v=>v==null?'':v;
  switch(k){
    case'seq':return r.seq;case'date':return shortDate(r.d);case'day':return dayLabel(DAY_NAMES[new Date(r.d+'T12:00:00Z').getUTCDay()]);
    case'time':return sessionTime(s);case'sess':return _sessShortG(s);case'venue':return _venueName(s);case'status':return _bprStatus(s);
    case'type':return r.ty?typeLabel(r.ty):'';case'price':return r.ty?(+r.price).toFixed(2):'';
    case'sizes':return _bprSizes(r.ty).map(x=>sizeName(x[0])).join(', ');
    case'heights':return _bprSizes(r.ty).map(([z,b])=>`${sizeName(z)} ${b}`).join(' · ');
    case'size':return r.z?sizeName(r.z):'';case'height':return r.band||'';
    case'places':if(r.tys)return sl(s.capacity);return sl(r.places);
    case'booked':if(r.tys)return _n6rHeld(s);return sl(r.booked);
    case'left':{if(r.tys)return s.capacity!=null?Math.max(0,s.capacity-_n6rHeld(s)):'';if(r.sizeRow||r.places==null)return'';return Math.max(0,r.places-r.booked);}
    case'fleet':{if(!r.ty||r.ty==='Own')return'';return _bprFleet(r.ty,r.z||'')[1];}
    case'closed':return r.closed?t('bprClosed'):'';case'note':return r.note||'';
    case'types':return r.tys.map(ty=>{const[p,nt]=_bprPrice(s,ty),z=_bprSizes(ty).map(x=>sizeName(x[0])).join('/');return`${typeLabel(ty)} ${(+p).toFixed(2)}${z?` (${z})`:''}${_typeClosed(s,ty)?' · '+t('bprClosed'):''}${nt&&ty!=='Own'?' · '+nt:''}`;}).join('; ');
  }
  return'';
}
// The price list: a row a bike type (as riders book them): its standard price, an employee's, its sizes and heights.
function _bprPriceRows(o){
  return CUST_TYPES.filter(ty=>ty!=='Any'&&(o.own||ty!=='Own')&&(!o.types.length||o.types.includes(ty))).map(ty=>{
    const e=EMPLOYEE_PRICES[ty];
    return[typeLabel(ty),(+priceForType(ty)).toFixed(2),e!=null?(+e).toFixed(2):'',_bprSizes(ty).map(([z,b])=>`${sizeName(z)} ${b}`).join(' · ')];});
}
function _bprPriceHead(){return[t('bprCType'),t('bprCPrice'),t('bprCEmp'),t('bprCHeights')];}
// The fleet: a row a type, a column a size, each cell "available / in the fleet".
function _bprFleetRows(o){
  const tys=['Road','Hybrid','Mountain','Kids'].filter(ty=>!o.types.length||o.types.includes(ty)||ty==='Road'&&o.types.includes('Road Carbon'));
  const c=(ty,z)=>{const[a,v]=_bprFleet(ty,z);return a?`${v} / ${a}`:'';};
  return tys.map(ty=>[typeLabel(ty),...BIKE_SIZES.map(z=>c(ty,z)),c(ty,'')||'0']);
}
function _bprFleetHead(){return[t('bprCType'),...BIKE_SIZES,t('bprFleetTot')];}
function _bprSub(o,b){
  const w=o.from||o.to?[o.from&&shortDate(o.from),o.to&&shortDate(o.to)].filter(Boolean).join(' – '):t((BPR_WHEN.find(x=>x[0]===o.when)||[])[1]||'filterAll');
  return[w,o.kinds.map(_bprKindName).join(', '),_tn('cntSess',b.SS.length)].filter(Boolean).join(' · ');
}
function _bprHtml(b,o){
  const on=k=>o.secs.includes(k),out=[],cell=v=>`<bdi>${esc(String(v))||'—'}</bdi>`;
  const tbl=(head,rows)=>`<table><thead><tr>${head.map(h=>`<th>${esc(String(h))}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>`<td${i===0?' class="rp-name"':''}>${cell(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  if(on('prices'))out.push(`<h2>${esc(t('bprSecPrices'))}</h2>${tbl(_bprPriceHead(),_bprPriceRows(o))}`);
  if(on('fleet'))out.push(`<h2>${esc(t('bprSecFleet'))}</h2><div class="rp-salesline">${esc(t('bprFleetKey'))}</div>${tbl(_bprFleetHead(),_bprFleetRows(o))}`);
  if(on('list')){
    const head=`<thead><tr>${b.cols.map(k=>`<th>${esc(_bprLbl(k))}</th>`).join('')}</tr></thead>`,cls=k=>k==='seq'?' class="rp-seq"':k==='sess'?' class="rp-name"':'';
    if(!b.rows.length)out.push(`<h2>${esc(t('bprSecList'))}</h2><div class="rp-none">${esc(t('bprNone'))}</div>`);
    b.groups.forEach(g=>{out.push(`<h2>${esc(g.lbl||t('bprSecList'))} · ${g.rows.length}</h2><table>${head}<tbody>${g.rows.map(r=>`<tr>${b.cols.map(k=>`<td${cls(k)}>${cell(_bprCell(k,r))}</td>`).join('')}</tr>`).join('')}</tbody></table>`);});
  }
  return out.join('\n')||`<div class="rp-none">${esc(t('bprNone'))}</div>`;
}
function _bprPrint(){
  const o=_bprOpts(),b=_bprBuild(o),what=t('bprTitle');
  const html=_reportShell({rid:'bikeprice',kind:esc(what),title:esc(what),subtitle:esc(_bprSub(o,b)),maxWidth:b.cols.length>9?'1500px':'1180px',body:_bprHtml(b,o)});
  logAction(_lgw(()=>t('logPrintedReport')));
  if(_openReport(html,1300,760,null)===null)toast(t('repPopupBlocked'),'info');
}
function _bprListRows(b,o){
  const g=o.group!=='none';
  return[[...(g?[t('vrbGroup')]:[]),...b.cols.map(_bprLbl)],...b.groups.flatMap(G=>G.rows.map(r=>[...(g?[G.lbl]:[]),...b.cols.map(k=>_bprCell(k,r))]))];
}
function _bprFile(ext){return`bike-types-prices_${todayStr()}.${ext}`;}
function _bprXlsx(){
  const o=_bprOpts(),b=_bprBuild(o),on=k=>o.secs.includes(k),sh=[];
  const add=(name,rows,w)=>sh.push({name,head:rows[0],widths:w||rows[0].map((_,i)=>i?14:24),rows:rows.slice(1),st:rows.slice(1).map(()=>0),filter:1});
  if(on('list')){const L=_bprListRows(b,o),g=o.group!=='none';add(t('bprSecList'),L,[...(g?[28]:[]),...b.cols.map(k=>BPR_COLS.find(c=>c[0]===k)[2])]);}
  if(on('prices'))add(t('bprSecPrices'),[_bprPriceHead(),..._bprPriceRows(o)],[16,12,14,60]);
  if(on('fleet'))add(t('bprSecFleet'),[_bprFleetHead(),..._bprFleetRows(o)]);
  if(!sh.length){toast(t('vrbNoRows'),'warning');return;}
  _vrbXlsx(sh,_bprFile('xlsx'));try{logAction(_lgw(()=>_tnk('logCsvExport',b.rows.length,1).replace('{0}',t('bprTitle')).replace('{1}',String(b.rows.length))));}catch(_){}
}
function _bprCsv(){
  const o=_bprOpts(),b=_bprBuild(o);if(!b.rows.length){toast(t('vrbNoRows'),'warning');return;}
  _downloadCsv(_bprFile('csv'),_bprListRows(b,o),t('bprTitle'),b.rows.length);
}
// The dialog: from the Reports card or the Sessions section's head.
function _bprOpen(){S._bprOn=1;_bprPaint();}
function _bprClose(){S._bprOn=0;_closePrintOpts();}
function _bprBd(ev,el){if(ev.target===el)_bprClose();}
function _bprSet(k,v){const o=_bprOpts();if(['live','closed','own'].includes(k))o[k]=o[k]?0:1;else o[k]=String(v==null?'':v);
  // Dates and Upcoming / Past are one choice: both were applied while the heading printed the dates alone (app73-2).
  if((k==='from'||k==='to')&&o[k])o.when='all';else if(k==='when'&&o.when!=='all')o.from=o.to='';
  _bprSave();_bprPaint();}
function _bprTog(kind,k){const A=_bprOpts()[kind],i=A.indexOf(k);if(i<0)A.push(k);else A.splice(i,1);_bprSave();_bprPaint();}
function _bprReset(){S._bprO=_bprDefaults();_bprSave();_bprPaint();}
function _bprPaint(){
  if(!S._bprOn)return;
  const m=document.getElementById('print-opts-modal'),o=_bprOpts(),b=_bprBuild(o);
  const box=(on,h,l,x)=>`<button type="button" class="rpt-row-b"${x||''} aria-pressed="${!!on}" data-on-click="${h}">${_artIcon(on?'boxOn':'boxOff',15)}<span>${esc(l)}</span></button>`;
  const tog=(kind,k,l)=>box(o[kind].includes(k),_on('_bprTog',kind,k),l,` data-bpr="${kind}:${esc(k)}"`);
  const btn=(on,h,l,x)=>`<button type="button" class="btn-sm ${on?'btn-primary':'btn-secondary'}" aria-pressed="${!!on}"${x||''} data-on-click="${h}">${esc(l)}</button>`;
  const fld=(l,h)=>`<label class="rpt-fld">${esc(l)}${h}</label>`;
  const inp=(k,l)=>fld(l,`<input type="date" class="filter-select rpt-w100" aria-label="${esc(l)}" value="${esc(String(o[k]||''))}" data-on-change="${_on('_bprSet',k,_P('value'))}">`);
  const kinds=[...new Set((S.sessions||[]).filter(s=>s&&s.status!=='deleted'&&_needsBike(s)).map(_rideKind))];
  const keep=m.querySelector('.modal-box'),sc=keep?keep.scrollTop:0;
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_bprBd',_EV,_EL)}">
    <div class="modal-box rpt-w640 bpr-box" role="dialog" aria-modal="true" aria-labelledby="dlgt-bpr">
      <div class="modal-title" id="dlgt-bpr">${esc(t('bprTitle'))}</div>
      <div class="rpt-lbl4">${esc(t('bprLay'))}</div>
      <div class="rr-presets">${BPR_LAYS.map(([v,l])=>btn(o.lay===v,_on('_bprSet','lay',v),t(l),` data-bpr-lay="${v}"`)).join('')}</div>
      <div class="rpt-lbl4">${esc(t('bprWhen'))}</div>
      <div class="rr-presets">${BPR_WHEN.map(([v,l])=>btn(o.when===v,_on('_bprSet','when',v),t(l),` data-bpr-when="${v}"`)).join('')}</div>
      <div class="rpt-gridf8">${inp('from',t('zvFrom'))}${inp('to',t('zvTo'))}</div>
      ${box(o.live,_on('_bprSet','live'),t('bprLive'),' data-bpr="live"')}
      ${kinds.length>1?`<div class="rpt-lbl4">${esc(t('bprKinds'))}</div><div class="rpt-gridf2">${kinds.map(k=>tog('kinds',k,_bprKindName(k))).join('')}</div>`:''}
      <div class="rpt-lbl4">${esc(t('bprTypes'))}</div>
      <div class="rpt-gridf2">${CUST_TYPES.filter(ty=>ty!=='Any'&&ty!=='Own').map(ty=>tog('types',ty,typeLabel(ty))).join('')}</div>
      ${box(o.closed,_on('_bprSet','closed'),t('bprClosedT'),' data-bpr="closed"')}
      ${box(o.own,_on('_bprSet','own'),t('bprOwn'),' data-bpr="own"')}
      <div class="rpt-lbl4">${t('repOptSections')}</div>
      <div class="rpt-gridf2">${BPR_SECS.map(k=>tog('secs',k,t(BPR_SECKEYS[k]))).join('')}</div>
      <div class="rpt-lbl4">${esc(t('bprCols'))}</div>
      <div class="rpt-gridf2">${BPR_COLS.filter(c=>c[3].includes(o.lay)).map(c=>tog('cols',c[0],t(c[1]))).join('')}</div>
      <div class="rpt-gridf8">${fld(t('vrbGroup'),`<select class="filter-select rpt-w100" aria-label="${esc(t('vrbGroup'))}" data-on-change="${_on('_bprSet','group',_P('value'))}">${BPR_GROUPS.map(([v,l])=>`<option value="${v}"${o.group===v?' selected':''}>${esc(t(l))}</option>`).join('')}</select>`)}</div>
      <div id="bpr-count" class="rpt-count" role="status">${esc(_tn('cntSess',b.SS.length))} · ${t('vrbCountLbl')}: <span class="rpt-c-text">${b.rows.length}</span></div>
      <div class="rpt-acts">
        <button class="btn-primary rpt-w100 bpr-pdf" data-on-click="${_on('_bprPrint')}">${ICON_PRINT} ${t('expPdf')}</button>
        <div class="rpt-pair"><button class="btn-secondary rpt-flex1 bpr-xlsx" data-on-click="${_on('_bprXlsx')}">${ICON_EXPORT} Excel</button><button class="btn-secondary rpt-flex1 bpr-csv" data-on-click="${_on('_bprCsv')}">${ICON_EXPORT} CSV</button></div>
        <div class="rpt-pair"><button class="btn-secondary rpt-flex1" data-on-click="${_on('_bprReset')}">${t('repOptReset')}</button><button class="btn-secondary rpt-flex1" data-on-click="${_on('_bprClose')}">${t('closeBtn')}</button></div>
      </div>
    </div>
  </div>`;
  const nb=m.querySelector('.modal-box');if(nb&&sc)nb.scrollTop=sc;
}

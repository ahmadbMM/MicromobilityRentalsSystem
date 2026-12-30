function _anShareDigest(){
  const txt=(S&&S._anDigestText)||'';
  if(!txt){toast(t('anCsvEmpty'),'info');return;}
  try{window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank');}catch(e){}
}
// The ride fares target a month (Growth's card, Analytics' Collected): the team's (kpi_targets.revenue), else this
// device's own (S.anRevTarget, Set target before the database had the settings).
function _anTeamTgt(){const k=_biz('kpi_targets',null);return k&&typeof k==='object'?Number(k.revenue)||0:0;}
function _anYFaresTgt(){return _anTeamTgt()||Number(S.anRevTarget)||0;}
// Only an admin changes the team's target; anyone else sets this device's only while the team has none (with one,
// theirs was kept and never read, and nothing said so).
function _anCanSetTgt(){return isAdmin()||!_anTeamTgt();}
async function _anSetTarget(){
  if(!_anCanSetTgt()){toast(t('adminOnlyMsg'),'error');return;}
  const cur=_anYFaresTgt();
  const v=await promptDialog({title:t('anTargetPrompt'),value:cur||'',numeric:true});
  if(v===null)return;
  const n=Math.max(0,Math.round(Number(_asciiDigits(v))||0));
  // shared with the team (Settings > Business, KPI targets: the ride fares, revenue - it wrote sales, the money in, until
  // the staff review, 2026-10-28, S08-analytics-01) once the database has the settings; this device only before that
  if(isAdmin()&&_BIZ_FULL&&!S._bizNoRpc){const k=_biz('kpi_targets',null);if(!await _bizSave({kpi_targets:{...(k&&typeof k==='object'?k:{}),revenue:n}},t('kpiSavedLog'),true)&&!S._bizNoRpc)return;}
  S.anRevTarget=n;try{localStorage.setItem('cq_an_rev_target',String(n));}catch(e){}
  renderAnalytics();
}
// A week is Sunday to Saturday on the KSA calendar: [its Sunday, its Saturday], n weeks before this one.
function _anWk(n){const td=todayStr(),sun=_isoAddDays(td,-new Date(td+'T12:00:00Z').getUTCDay()-7*(n||0));return[sun,_isoAddDays(sun,6)];}
// The sessions the analytics range covers. Deleted sessions are out (Cashier and the live board
// already filter them) and range boundaries compare KSA date STRINGS - Date-object math put the
// viewer's browser timezone in charge of which month/year a session belongs to. The dashboard and
// the Height & Bike report both read this, so "This Month" means the same nights in both (the
// report used to take every session from the 1st onward, next month's included, and deleted ones).
// The product picked beside the session (S.anKind, the staff review, 2026-10-28, S08-analytics-05) narrows it too, so
// every card, chart, the CSV, the Ratings view and the Height & Bike report read one product; anyKind: every product
// (the By product table).
function _anRangeSessions(all,anyKind){
  let ss=(all||allSessions()).filter(s=>s.status!=='deleted').sort((a,b)=>new Date(a.session_date||a.id)-new Date(b.session_date||b.id));
  const R=S.analyticsRange,ds=s=>String(s.session_date||s.id||'');
  if(R==='week'||R==='lastweek'){const w=_anWk(R==='week'?0:1);ss=ss.filter(s=>{const d=ds(s).slice(0,10);return d>=w[0]&&d<=w[1];});}
  else if(R==='month'){const mo=todayStr().slice(0,7);ss=ss.filter(s=>ds(s).slice(0,7)===mo);}
  else if(R==='year'){const yr=todayStr().slice(0,4);ss=ss.filter(s=>ds(s).slice(0,4)===yr);}
  else if(R==='daterange'){if(S.analyticsDateFrom)ss=ss.filter(s=>ds(s).slice(0,10)>=S.analyticsDateFrom);if(S.analyticsDateTo)ss=ss.filter(s=>ds(s).slice(0,10)<=S.analyticsDateTo);} // a session dated by its id alone stays in, as in the month and the year
  if(!anyKind&&_anYKindOn())ss=ss.filter(s=>_anYKind(s)===S.anKind);
  return ss;
}
// Products (S08-analytics-05): a session's line of business. Every kind that is not one of the five named lines is
// an event or a race (Victory Lap, the Arena race, the runs, the National Day ride, a ticketed event), so a new kind
// lands there by itself.
const _anYKinds=[['jcc','anKindJcc'],['sat','anKindSat'],['pm','anKindPm'],['swim','anKindSwim'],['ws','anKindWs'],['ev','anKindEv']];
function _anYKind(s){const k=_rideKind(s);return k==='jcc'?'jcc':k==='saturday'?'sat':k==='petromin'?'pm':k==='swim'?'swim':k==='workshop'?'ws':'ev';}
function _anYKindOn(){return _anYKinds.some(k=>k[0]===S.anKind);} // a product picked (anything else reads as all)
function _anYKindSet(v){S.anKind=_anYKinds.some(k=>k[0]===v)?v:'all';renderAnalytics();}
// Organiser money is never ours (S08-analytics-02): a place paid by bank transfer to the race's organiser
// (_paidToOrg), and an unpaid place on a race (_isRace: Victory Lap, the Arena race), whose athlete holds or buys
// the organiser's ticket and owes nobody at the desk. Pending, the averages per ride, session and customer, revenue
// by weekday, by bike type and by model, and the month's forecast leave both out.
function _anYOurs(e){return !!e&&(e.paid?!_paidToOrg(e):!_isRace(_sessGet(e.sessionId)));}
// Billed to a company (S08-analytics-02): an unpaid ride whose registration on a company's form (rider_registrations
// matched to the booking) names Petromin or Petrolube (_riderCo). The company pays it on its monthly invoice (the
// Petromin page's billing report), so nobody owes it at the desk: its own figure, out of Pending and the collection
// rate, still in the averages (it is our fare). Read off the registrations the device holds (_anYRiders).
let _anYCo=null;
function _anYCoMap(){
  const r=S.riders||[];if(_anYCo&&_anYCo.r===r)return _anYCo.m;
  const m=new Map();r.forEach(x=>{if(x&&x.matched_entry_id&&_riderCo(x))m.set(x.matched_entry_id,1);});
  _anYCo={r,m};return m;
}
function _anYBilled(e){return !!e&&!e.paid&&_anYCoMap().has(e.id);}
// The registrations, read once a minute at most while a range holds a Petromin ride's rides, then Analytics again.
function _anYRiders(){
  if(S.ridersLoaded||Date.now()-(S._anYRidersAt||0)<60000)return;
  S._anYRidersAt=Date.now();
  Promise.resolve(loadRiders()).then(()=>{if(S.ridersLoaded&&S.view==='staff'&&S.staffTab==='analytics')renderAnalytics();},()=>{});
}
// Workshop takings (2026-10-09, M13): the till's 'workshop' sale lines (Take payment on a job), by the
// KSA day they were rung up, refunds and voids left out. range {from,to} as YYYY-MM-DD, either open.
// Self-contained so the Analytics rework can move the card (_anWorkshopCard) wherever it likes.
function _anWorkshopRevenue(range){
  const from=range&&range.from||'',to=range&&range.to||'';let total=0,count=0;const byDay={};
  (S.cashSales||[]).forEach(r=>{if(r.category!=='workshop'||r.pay==='refunded'||r.voided_at||r.refunded_at)return;const d=_ksaDayOf(r.created_at);
    if(!d||(from&&d<from)||(to&&d>to))return;const v=(Number(r.qty)||0)*(Number(r.price)||0);total+=v;count++;byDay[d]=(byDay[d]||0)+v;});
  return{total:Math.round(total*100)/100,count,byDay};
}
function _anWorkshopCard(){
  const R=S.analyticsRange,today=todayStr();
  const range=R==='week'||R==='lastweek'?(w=>({from:w[0],to:w[1]}))(_anWk(R==='week'?0:1)):R==='month'?{from:today.slice(0,7)+'-01',to:today}:R==='year'?{from:today.slice(0,4)+'-01-01',to:today}:R==='daterange'?{from:S.analyticsDateFrom||'',to:S.analyticsDateTo||''}:{};
  const w=_anWorkshopRevenue(range);if(!w.count)return'';
  return`<div class="chart-card an-ws-card"><div class="chart-card-title">${t('anWsTitle')}</div><div class="chart-card-sub">${t('anWsSub')}</div>
    <div class="analytics-kpi-grid an-mt6"><div class="analytics-kpi-card"><div class="analytics-kpi-value an-c-green">${_money(w.total)}</div><div class="analytics-kpi-label">${t('anWsTotal')}</div></div>
    <div class="analytics-kpi-card"><div class="analytics-kpi-value">${w.count}</div><div class="analytics-kpi-label">${t('anWsJobs')}</div></div>
    <div class="analytics-kpi-card"><div class="analytics-kpi-value">${_money(Math.round(w.total/w.count*100)/100)}</div><div class="analytics-kpi-label">${t('anWsAvg')}</div></div></div></div>`;
}
// A single-session focus only means something while that session is in the range. Picking an
// August night and then switching to "This Month" left every card at zero, with the dropdown
// showing "All sessions" (no option matched) - and choosing it again fired no change - so the
// focus drops back to all sessions as soon as it falls out of range.
function _anSessionInRange(rangeSess){
  if(S.anSession&&S.anSession!=='all'&&!rangeSess.some(s=>s.id===S.anSession))S.anSession='all';
}
// ── Height & bike-type report: per session, the riders' heights + count of each bike type rented.
// Respects the current analytics range and the chosen session filter.
function _anHeightBikeData(){
  let sess=_anRangeSessions();
  _anSessionInRange(sess);
  if(S.anSession&&S.anSession!=='all')sess=sess.filter(s=>s.id===S.anSession);
  return sess.map(s=>{
    const riders=(_qBySession().get(s.id)||[]).filter(e=>_isRide(e)); // only riders who rode, counted as every other figure counts a ride (a paid booking before the cutover)
    const _rtype=r=>{const bk=getAssignedBikes(r);const _tp=(r.typePreference&&r.typePreference!=='Any')?r.typePreference:'—';return bk.length?bk[0].type:_tp;};
    const people=riders.filter(r=>r.height!=null&&String(r.height).trim()!=='').map(r=>({name:r.name||'—',height:r.height,type:_rtype(r)})).sort((a,b)=>(Number(a.height)||0)-(Number(b.height)||0));
    // Count EVERY rider who rode, by the bike they were assigned — or, if not yet assigned, their booked
    // type — whether or not a height was given (a rider with no height still took a bike out).
    const typeCounts={};HB_TYPES.forEach(k=>{typeCounts[k]=0;});let other=0;
    riders.forEach(r=>{const ty=_rtype(r);if(_own(typeCounts,ty))typeCounts[ty]++;else other++;});
    const _hs=people.map(x=>Number(x.height)).filter(h=>h>=100&&h<=250);
    const hSummary={count:_hs.length,avg:_hs.length?Math.round(_hs.reduce((a,b)=>a+b,0)/_hs.length):0,min:_hs.length?Math.min(..._hs):0,max:_hs.length?Math.max(..._hs):0};
    const hRanges=[['<160',0],['160-169',0],['170-179',0],['180+',0]];
    _hs.forEach(h=>{if(h<160)hRanges[0][1]++;else if(h<170)hRanges[1][1]++;else if(h<180)hRanges[2][1]++;else hRanges[3][1]++;});
    return{sess:s,people,typeCounts,other,rented:riders.length,hSummary,hRanges};
  });
}
// Every type a rider can be on, as the forms list them (2026-10-05: Kids, Road Carbon, Gravel and a bike
// owner's own were counted under an untranslated "Other"). The report lists Road, Hybrid and Mountain
// always, another type when someone rode one, and what is left (no type yet, or one this build does not
// know) under a translated Other. [label, count].
const HB_TYPES=['Road','Hybrid','Mountain','Kids','Road Carbon','Gravel','Own'];
function _anHbTypeRows(d){
  return HB_TYPES.filter((k,i)=>i<3||d.typeCounts[k]).map(k=>[typeLabel(k),d.typeCounts[k]]).concat(d.other?[[t('catOther'),d.other]]:[]);
}
function _anHeightRangeLabel(){const m={all:t('anAllTime'),week:t('wkThis'),lastweek:t('anLastWeek'),month:t('anThisMonth'),year:t('anThisYear')||'This Year',daterange:t('anDateRange')||'Date Range'}[S.analyticsRange]||'';let s=_anYKindOn()?' · '+t(_anYKinds.find(k=>k[0]===S.anKind)[1]):'';if(S.anSession&&S.anSession!=='all'){const ss=_sessDisp(S.anSession);if(ss)s=' · '+dayLabel(ss.day)+' '+shortDate(ss.session_date||ss.id);}return m+s;} // the product picked names the report (S08-analytics-05)
function printHeightBikeReport(){
  const data=_anHeightBikeData();
  if(!data.length){toast(t('anCsvEmpty'),'info');return;}
  const blocks=data.map(d=>{
    const title=`${esc(dayLabel(d.sess.day))} · ${esc(shortDate(d.sess.session_date||d.sess.id))}${d.sess.location?' · '+esc(d.sess.location):''}`;
    const hRows=d.people.length?d.people.map(p=>`<tr><td class="rp-name">${esc(p.name)}</td><td>${esc(String(p.height))}</td><td>${esc(typeLabel(p.type)||p.type)}</td></tr>`).join(''):`<tr><td colspan="3" class="rp-c888">${t('repNoHeight')}</td></tr>`;
    const tRows=_anHbTypeRows(d).map(([l,n])=>`<tr><td>${esc(l)}</td><td class="rp-num">${n}</td></tr>`).join('');
    return`<section class="rp-hsec"><h2 class="rp-h2top">${title}</h2><div class="rp-hrow"><div class="rp-hmain"><h3 class="rp-h3">${t('repRiderHeights')} (${d.people.length})</h3>${d.hSummary.count?`<div class="rp-hsum">${t('repHeightSummary')}: <b>${t('anHeightAvg')} ${d.hSummary.avg} cm</b> &nbsp;\u00b7&nbsp; ${t('repMin')} ${d.hSummary.min} &nbsp;\u00b7&nbsp; ${t('repMax')} ${d.hSummary.max}</div><h4 class="rp-h4">${t('repHeightRanges')}</h4><table class="rp-hrange"><tbody>${d.hRanges.map(([l,n])=>`<tr><td>${l} cm</td><td class="rp-num">${n}</td></tr>`).join('')}</tbody></table>`:''}<h4 class="rp-h4">${t('repHeightIndividual')}</h4><table><thead><tr><th>${t('nameLabel')}</th><th>${t('repHeightCol')}</th><th>${t('colBike')}</th></tr></thead><tbody>${hRows}</tbody></table></div><div class="rp-hside"><h3 class="rp-h3">${t('repBikesRented')} (${d.rented})</h3><table><tbody>${tRows}</tbody></table></div></div></section>`;
  }).join('');
  const html=_reportShell({rid:'height',kind:t('anHeightReport'),title:t('anHeightReport'),subtitle:esc(_anHeightRangeLabel()),body:blocks,maxWidth:'900px'});
  if(!_openReport(html,940,840))toast(t('repPopupBlocked'),'info'); // a blocked pop-up used to do nothing at all
}
function exportHeightBikeCsv(){
  const data=_anHeightBikeData();if(!data.length){toast(t('anCsvEmpty'),'info');return;}
  const rows=[];
  data.forEach(d=>{
    rows.push([dayLabel(d.sess.day)+' '+shortDate(d.sess.session_date||d.sess.id)+(d.sess.location?' - '+d.sess.location:'')]);
    if(d.hSummary.count){rows.push([t('repHeightSummary'),t('anHeightAvg'),d.hSummary.avg,t('repMin'),d.hSummary.min,t('repMax'),d.hSummary.max]);rows.push([t('repHeightRanges')]);d.hRanges.forEach(([l,n])=>rows.push([l+' cm',n]));}
    rows.push([t('repHeightIndividual'),t('repHeightCol'),t('colBike')]);
    if(d.people.length)d.people.forEach(p=>rows.push([p.name,p.height,typeLabel(p.type)||p.type]));else rows.push([t('repNoHeight')]);
    rows.push([t('repBikesRented')]);
    _anHbTypeRows(d).forEach(([l,n])=>rows.push([l,n]));
    rows.push([]);
  });
  _downloadCsv('heights_bike_types.csv',rows,t('anHeightReport'),data.reduce((n,d)=>n+d.people.length,0));
}
function _anExportCSV(){
  const rows=(S&&S._anCsvRows)||[];
  if(!rows.length){toast(t('anCsvEmpty'),'info');return;}
  const head=Object.keys(rows[0]);
  try{_downloadCsv('micromobility-analytics-'+todayStr()+'.csv',[head,...rows.map(r=>head.map(k=>r[k]))],'analytics');}catch(e){toast(t('errConnection'),'error');}
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderAnalytics_1(event,el){S.analyticsDateFrom=el.value;renderAnalytics()}
function _on_renderAnalytics_2(event,el){S.analyticsDateTo=el.value;renderAnalytics()}
function _on_renderAnalytics_3(event,el){S.anSession=el.value;renderAnalytics()}
// Analytics is built once per state of what it reads (2026-10-04, performance). On "All time" a
// paint cost a third of a second at phone speed and every realtime event, range tap and tab return
// paid it again. _anModelKey() names that state: the lists by identity (they are replaced, never
// edited in place, whenever data arrives), a cheap sum over the fields a desk action changes in
// place (status, paid, price, bike, rating, purchases), and every setting the page reads. The same
// key with the page still standing is a no-op. And only the sub-view on show is put in the page:
// the others are kept as markup (_anCache.parts) and drawn when their button is tapped, Growth and
// Ratings not even computed until then.
let _anCache=null;

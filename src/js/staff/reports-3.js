// ── The Saturday Social Ride report (2026-11-18, migration 20261119130500) ─────────────────────────────────────────────
// The user: "the number of people who showed up for saturday social rides since the website started, if someone attended
// 5 times he's considered as 5 not 1, and what date was the first saturday social ride, and ... the number of unique
// saturday social ride attendees, and more info and stats", then "i want to be able to extract it from staff website".
// One server call (staff_saturday_ride_report) counts every Saturday ride since the first: a staff device holds a rolling
// year of bookings (QUEUE_WINDOW_DAYS), too little for "since the start". Only counts come back, no names. Its card is in
// Reports > Rides and bookings for the accounts that open Analytics; the viewer prints it or saves a PDF, Excel or CSV.
// Since 20261119141500 (the user: "include all bookings of all time even non checked in bookings") a counted booking is
// one given a place on a ride already held, checked in, marked no-show or left waiting; a rider is one account (else the
// phone, then the name); the show-up rate counts only rides where staff marked a no-show.
// Three versions, each its own report (the user: "include the 3 versions as separate reports", 20261119150000): 'checked_in'
// counts bookings staff checked in; 'mixed' every booking given a place before check-ins began (summary.checkin_from), then
// checked in only; 'all' every booking given a place, checked in or not.
const SRR_V={checked_in:{rid:'satci',title:'srrTitleCi',att:'srrAttCi',note:'srrNoteCi'},mixed:{rid:'satmx',title:'srrTitleMx',att:'srrAttCi',note:'srrNoteMx'},all:{rid:'satride',title:'srrTitle',att:'srrAtt',note:'srrNote'}};
async function _srrOpen(mode){
  const V=SRR_V[mode]||SRR_V.all;mode=SRR_V[mode]?mode:'all';
  if(S._srrBusy||!sb)return;S._srrBusy=true; // a second tap while the first read runs opens nothing twice
  let r;try{r=await sb.rpc('staff_saturday_ride_report',{p_mode:mode});}catch(e){r={error:e};}
  S._srrBusy=false;
  if(!r||r.error||!r.data||!r.data.summary){toast(t(r&&r.error&&_rpcAbsent(r.error)?'dbPending':'errConnection'),'error');return;}
  const d=r.data,sm=d.summary,first=sm.first_ride;
  // the months counted by hand before the booking system (20261119830000): say which numbers they reach
  const hand=sm.hand_to?' '+t('srrNoteHand').split('{0}').join(shortDate(sm.hand_from||'')).split('{1}').join(shortDate(sm.hand_to)).split('{2}').join(shortDate(sm.system_from||'')):'';
  const html=_reportShell({rid:V.rid,kind:t(V.title),title:t(V.title),subtitle:first?`<bdi>${esc(shortDate(first))}</bdi> – <bdi>${esc(shortDate(todayStr()))}</bdi>`:'',body:_srrBody(d,mode),note:esc(t(V.note).split('{0}').join(shortDate(sm.checkin_from||''))+hand),maxWidth:'940px'});
  if(!_openReport(html,940,840))toast(t('repPopupBlocked'),'info');
}
function _srrBody(d,mode){
  const V=SRR_V[mode]||SRR_V.all,ci=mode==='checked_in';
  const s=d.summary||{},rides=Array.isArray(d.rides)?d.rides:[],mix=Array.isArray(d.mix)?d.mix:[],freq=Array.isArray(d.frequency)?d.frequency:[];
  const N=v=>v==null||v===''?'—':String(v),P=v=>v==null?'—':String(v)+'%',day=v=>v?shortDate(v):'—',cell=v=>`<bdi>${esc(N(v))}</bdi>`;
  const tbl=(head,rows,total)=>`<table><thead><tr>${head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>`<td${i===0?' class="rp-name"':''}>${cell(v)}</td>`).join('')}</tr>`).join('')}${total?`<tr class="rp-b8">${total.map((v,i)=>`<td${i===0?' class="rp-name"':''}>${cell(v)}</td>`).join('')}</tr>`:''}</tbody></table>`;
  const tile=(v,l,dark)=>`<div class="total-item${dark?' dark':''}"><span class="total-num"><bdi>${esc(N(v))}</bdi></span><span class="total-lbl">${esc(l)}</span></div>`;
  // Since 20261119830000 the total adds the months counted by hand before the booking system (all_time), and since
  // 20261119840000 the rides held are all of them too (rides_all_time: a ride every Saturday of those months but Ramadan's
  // and the Summer Splash Run's); unique riders stay the booking system's own, from its first ride (system_from), and say so.
  const sys=s.hand_to&&s.system_from?day(s.system_from):'',tot=s.all_time!=null?s.all_time:s.attendances;
  const out=[`<div class="totals">${tile(tot,t(V.att),1)}${tile(s.unique_riders,sys?t('srrUniqSince').replace('{0}',sys):t('srrUniq'))}${tile(day(s.first_ride),t('srrFirst'))}${s.rides_all_time!=null?tile(s.rides_all_time,t('srrHeld')):tile(s.rides_held,sys?t('srrHeldSince').replace('{0}',sys):t('srrHeld'))}</div>`];
  const chg=s.prev_count==null?null:Number(s.last_count)-Number(s.prev_count);
  const more=[[t('srrAvg'),N(s.avg_all_time!=null?s.avg_all_time:s.avg_per_ride)],
    ...(s.checked_in==null||ci?[]:[[t('srrHIn'),N(s.checked_in)],[t('srrNs'),N(s.no_shows)],[t('srrNci'),N(s.not_checked_in)]]),
    ...(s.last_date?[[t('srrLast').replace('{0}',day(s.last_date)),N(s.last_count)]]:[]),
    ...(chg==null?[]:[[t('srrChg').replace('{0}',day(s.prev_date)),(chg>0?'+':chg<0?'−':'')+Math.abs(chg)]]),
    ...(s.last_date?[[t('srrNew'),N(s.last_new)]]:[]),
    ...(s.best_date?[[t('srrBest').replace('{0}',day(s.best_date)),N(s.best_count)]]:[]),
    [t('srrRep'),`${N(s.repeat_riders)} (${P(s.repeat_pct)})`],[t('srrFive'),`${N(s.five_plus)} (${P(s.five_plus_pct)})`],
    [t('srrBack'),P(s.came_back_pct)],[t('srrMost'),N(s.most_rides)],[t('srrPer'),N(s.rides_per_rider)],
    ...(Number(s.noshow_rides)>0?[[_tnk('srrShow',s.noshow_rides).replace('{0}',s.noshow_rides),P(s.show_rate)]]:[]),
    ...(s.checked_in==null||ci?[[t('srrNs'),N(s.no_shows)]]:[]),[t('srrCx'),N(s.cancellations)]];
  out.push(`<h2>${esc(t('srrMore'))}</h2>${tbl([t('rxItem'),t('ckValue')],more)}`);
  // Riders month by month: the months counted by hand, then the booking system's. Since 2026-11-20 each month and each
  // calendar quarter says its growth on the one before (the user: "add the number of riders per month and per quarter and
  // Month-to-Month Growth Percentage & Quarter-To-Quarter Percentage"): (this - before) / before, one decimal; '—' when the
  // period before has no row or no riders. The month and quarter still running say "so far": their later rides are to come.
  const months=Array.isArray(d.months)?d.months:[];
  if(months.length){
    const ym=v=>{const p=String(v).slice(0,7).split('-');return Number(p[0])*12+Number(p[1])-1;},now=ym(todayStr()),nowQ=Math.floor(now/3);
    const grow=(v,b)=>{if(!b||!(Number(b.riders)>0))return '';const g=Math.round((Number(v)-Number(b.riders))/Number(b.riders)*1000)/10;return (g>0?'+':g<0?'−':'')+Math.abs(g)+'%';};
    const soFar=(l,k,cur)=>k===cur?t('srrSoFar').replace('{0}',l):l,allRides=s.rides_all_time!=null?s.rides_all_time:'';
    const byM=new Map(months.map(m=>[ym(m.month),m])),qs=new Map();
    months.forEach(m=>{const k=Math.floor(ym(m.month)/3),q=qs.get(k)||{riders:0,rides:0};q.riders+=Number(m.riders)||0;q.rides+=Number(m.rides)||0;qs.set(k,q);});
    const rc=t(ci?'srrHIn':'srrHBk');
    out.push(`<h2>${esc(t('srrMonths'))}</h2>${tbl([t('srrHMonth'),rc,t('srrHMoM'),t('srrHRides'),t('srrHFrom')],
      months.map(m=>{const k=ym(m.month);return [soFar(_rpiMonth(m.month),k,now),m.riders,grow(m.riders,byM.get(k-1)),m.rides,t(m.by_hand?'srrByHand':'srrBySys')];}),
      [t('repTotal'),tot,'',allRides,''])}`);
    out.push(`<h2>${esc(t('srrQuarters'))}</h2>${tbl([t('srrHQuarter'),rc,t('srrHQoQ'),t('srrHRides')],
      [...qs].map(([k,q])=>[soFar(t('srrQ').replace('{0}',k%4+1).replace('{1}',Math.floor(k/4)),k,nowQ),q.riders,grow(q.riders,qs.get(k-1)),q.rides]),
      [t('repTotal'),tot,'',allRides])}`);
  }
  const held=rides.filter(r=>r.state!=='upcoming'),sum=k=>held.reduce((a,r)=>a+(Number(r[k])||0),0),grp=r=>!s.groups_from||r.date<s.groups_from;
  const cols=ci?[['srrHIn','attended'],['statusNoshow','no_shows']]:[['srrHBk','attended'],['srrHIn','checked_in'],['statusNoshow','no_shows'],['srrNci','not_checked_in']];
  const rest=['first_timers','returning','cancelled'];
  if(held.length)out.push(`<h2>${esc(t('srrEvery'))} · ${held.length}</h2>${tbl([t('colDate'),...cols.map(c=>t(c[0])),t('srrHFirst'),t('srrHBack'),t('statusCancelled'),_rgName('beg'),_rgName('int'),typeLabel('Own'),t('srrHSoFar')],
    held.map(r=>[day(r.date),...cols.map(c=>r[c[1]]),...rest.map(k=>r[k]),grp(r)?'':r.beginner,grp(r)?'':r.intermediate,r.own_bike,r.riders_to_date]),
    [t('repTotal'),...cols.map(c=>sum(c[1])),...rest.map(sum),sum('beginner'),sum('intermediate'),sum('own_bike'),s.unique_riders])}`);
  const uq=Number(s.unique_riders)||0;
  if(freq.length)out.push(`<h2>${esc(t('srrFreq'))}</h2>${tbl([t('srrHRides'),t('anRiders'),'%',t(V.att)],
    freq.map(f=>[f.hi==null?f.lo+'+':f.lo===f.hi?String(f.lo):f.lo+'–'+f.hi,f.riders,uq?Math.round(f.riders/uq*1000)/10+'%':'—',f.attendances]),[t('repTotal'),uq,uq?'100%':'—',s.attendances])}`);
  const none=t('srrNotGiven'),lbl={
    group:l=>l?_rgName(l)||l:none,bike:l=>typeLabel(l),gender:l=>l==='male'?t('genderMale'):l==='female'?t('genderFemale'):none,
    age:l=>l?l.replace('-','–'):none,nationality:l=>l==='*'?t('catOther'):l?nationalityLabel(l):none};
  const cnt=ci?'srrHIn':'srrHBk';
  [['group',t('srrGroup').replace('{0}',day(s.groups_from)),cnt],['bike',t('srrBike'),cnt],['gender',t('srrGender'),'anRiders'],['age',t('srrAge'),'anRiders'],['nationality',t('srrNat'),'anRiders']].forEach(([k,h,c])=>{
    const rows=mix.filter(m=>m.dimension===k);if(!rows.length)return;
    out.push(`<h2>${esc(h)}</h2>${tbl([t('rxItem'),t(c),'%'],rows.map(m=>[lbl[k](String(m.label||'')),m.value,P(m.pct)]))}`);
  });
  const up=rides.filter(r=>r.state==='upcoming');
  if(up.length)out.push(`<h2>${esc(t('srrUp'))}</h2>${tbl([t('colDate'),t('srrHReq'),t('srrHPlaces')],up.map(r=>[day(r.date),r.requests,r.capacity]))}`);
  return out.join('\n');
}

function _rpi(){return S._rep||(S._rep={rows:null,err:false,missing:false,busy:false,at:0,open:null});}
// The newest 60, and 60 older ones with each press on Load older: a report is written after every ride day, so a month's
// report or a company's bill from two months back was kept in the database and could not be opened (2026-12-30).
const RPI_PAGE=60;
function _rpiRead(to){ // to: from that moment back, itself with it, so two written in the same moment are not split
  let q=sb.from('report_snapshots').select('id,kind,period_from,period_to,data,created_at');if(to)q=q.lte('created_at',to);
  return q.order('created_at',{ascending:false}).limit(RPI_PAGE+(to?1:0));
}
async function _rpiOlder(){
  const R=_rpi();if(!sb||R.busy||!R.rows||!R.rows.length)return;
  R.busy=true;R.older=true;_rp2Paint();
  let r;try{r=await _rpiRead(R.rows[R.rows.length-1].created_at);}catch(e){r={error:e};}
  R.busy=false;R.older=false;
  if(r.error)toast(t('errConnection'),'error');
  else{const got=r.data||[],have=new Set(R.rows.map(x=>String(x.id)));R.rows=R.rows.concat(got.filter(x=>!have.has(String(x.id))));R.more=got.length>RPI_PAGE;}
  if(R.again){R.again=false;return _rpiLoad(true);}
  if(S.view==='staff'&&S.staffTab==='reports')_rp2Paint();
}
async function _rpiLoad(force){
  // A forced read (Write now) while one is in flight runs again after it: that read reached the server before
  // the new close-out and would have kept the list without it for two minutes (bug hunt 2026-10-28).
  const R=_rpi();if(!sb)return;if(R.busy){if(force)R.again=true;return;}
  // A failed read (offline, no table yet) is kept for thirty seconds too: the paint below calls this
  // again, and with nothing kept a failure asked again at once, round and round while the view was open.
  if(!force&&(R.rows||R.err||R.missing)&&Date.now()-R.at<(R.rows?120000:30000))return;
  R.busy=true;
  try{
    const r=await _rpiRead('');
    if(r.error){const c=String(r.error.code||'');R.missing=c==='PGRST205'||c==='42P01';R.err=!R.missing;}
    else{
      const got=r.data||[],ids=new Set(got.map(x=>String(x.id))),low=got.length?String(got[got.length-1].created_at):'';
      const older=got.length<RPI_PAGE?[]:(R.rows||[]).filter(x=>!ids.has(String(x.id))&&String(x.created_at)<=low); // the older ones already opened stay
      if(!older.length)R.more=got.length>=RPI_PAGE;
      R.rows=got.concat(older);R.err=false;R.missing=false;
    }
  }catch(_){R.err=true;}
  R.at=Date.now();R.busy=false;
  if(R.again){R.again=false;return _rpiLoad(true);}
  if(S.view==='staff'&&S.staffTab==='reports')_rp2Paint();
}
// One kind, one month: asked of the server, so a report behind the newest 60 is found too. A week that crosses into the
// next month is in both. R.f: {kind, mon (YYYY-MM), rows, err, more}; none while both read All.
const RPI_KINDS=[['daily_closeout','a6RpDaily'],['weekly_kpi','a6RpWeekly'],['monthly_kpi','a6RpMonthly'],['month_bill','a6RpBill']],RPI_FROM='2026-10'; // the first ones were written in October 2026
function _rpiMonths(){const o=[],n=todayStr().slice(0,7);let m=n;while(m>=RPI_FROM&&o.length<120){o.push(m);const [y,k]=m.split('-').map(Number);m=k===1?(y-1)+'-12':y+'-'+String(k-1).padStart(2,'0');}return o;}
function _rpiSet(k,v){
  const R=_rpi(),f={kind:R.f?R.f.kind:'',mon:R.f?R.f.mon:'',rows:null,err:false,more:false,off:0};f[k]=String(v||'');
  R.f=f.kind||f.mon?f:null;R.open=null;_rp2Paint();if(R.f)_rpiPick();
}
async function _rpiPick(more){
  const f=_rpi().f;if(!f||!sb||f.busy)return;f.busy=true;f.err=false;
  let q=sb.from('report_snapshots').select('id,kind,period_from,period_to,data,created_at');
  if(f.kind)q=q.eq('kind',f.kind);
  if(f.mon){const [y,m]=f.mon.split('-').map(Number);q=q.gte('period_to',f.mon+'-01').lte('period_from',new Date(Date.UTC(y,m,0)).toISOString().slice(0,10));}
  const at=more?f.off:0;let r;try{r=await q.order('period_from',{ascending:false}).order('id',{ascending:false}).range(at,at+RPI_PAGE-1);}catch(e){r={error:e};}
  f.busy=false;if(_rpi().f!==f)return; // another choice was made meanwhile
  if(r.error)f.err=true;
  else{const got=r.data||[],have=new Set((more&&f.rows||[]).map(x=>String(x.id)));f.rows=(more&&f.rows||[]).concat(got.filter(x=>!have.has(String(x.id))));f.off=at+got.length;f.more=got.length===RPI_PAGE;}
  if(S.view==='staff'&&S.staffTab==='reports')_rp2Paint();
}
function _rpiMonth(iso){try{return _fmtD(new Date(String(iso).slice(0,10)+'T12:00:00Z'),{month:'long',year:'numeric',timeZone:'UTC'});}catch(_){return String(iso).slice(0,7);}}
function _rpiTitle(x){
  return x.kind==='weekly_kpi'?t('repWeeklyTitle').replace('{0}',shortDate(x.period_from)).replace('{1}',shortDate(x.period_to))
    :x.kind==='monthly_kpi'?t('repMonthlyTitle').replace('{0}',_rpiMonth(x.period_from))
    :x.kind==='month_bill'?t('repMonthBillTitle').replace('{0}',_rpiMonth(x.period_from))
    :t('repDailyTitle').replace('{0}',shortDate(x.period_from));
}
function _rpiKind(x){return t(x.kind==='weekly_kpi'?'repWeeklyKind':x.kind==='monthly_kpi'?'repMonthlyKind':x.kind==='month_bill'?'repMonthBillKind':'repDailyKind');}
function _rpiN(o,k){return Number(o&&o[k])||0;}
// Fares paid with no method recorded: since 20261028140000 the server's cash is cash recorded as cash, so
// they are the fares less card less cash (an older snapshot, whose cash was the rest, reads 0). The staff
// review, 2026-10-28, S08-analytics-03.
function _mnyUnk(o,f,c,h){return Math.max(0,Math.round((_rpiN(o,f)-_rpiN(o,c)-_rpiN(o,h))*100)/100);}
// The report's lines, [label, value, warn] - the one source for the screen, the paper and the WhatsApp text.
// A session's time reads the same on all three: its start, on the 12-hour clock (the paper and WhatsApp printed the
// stored "18:00 - 20:00"; full review 2026-12-22, app74-7).
function _rpiTime(r){return r&&r.time?fmt12h(String(r.time).split(' - ')[0]):'';}
function _rpiLines(x){
  const d=x.data||{},T=d.totals||{},n=k=>_rpiN(T,k),m=v=>_money(v,_NOISO),unk=_mnyUnk(T,'rev_rides','rev_card','rev_cash');
  if(x.kind==='month_bill'){ // one line per company: its rides and what to bill; then the rides that carry none
    const cos=Array.isArray(d.companies)?d.companies:[];
    return[...cos.map(c=>[String(c.name||''),`${_rpiN(c,'rides')} · ${m(_rpiN(c,'total'))}`]),...(_rpiN(d,'no_company')?[[t('rp2NoCo'),String(_rpiN(d,'no_company')),1]]:[])];
  }
  const out=[[t('anTotalRides'),String(n('rides'))],[t('anRiders'),String(n('riders'))],[t('anCollected'),m(n('rev_rides')+n('rev_sales'))],
    [t('repCash'),m(n('rev_cash')+n('sales_cash'))],[t('repCard'),m(n('rev_card')+n('sales_card'))],...(unk>0?[[t(_cwOk()?'cwMnyUnknown':'mnyUnknown'),m(unk),1]]:[]),[t('pendingLabel'),m(n('pending'))],
    [t('statusNoshow'),String(n('noshows'))],[t('anCancellations'),String(n('cancellations'))]];
  if(x.kind==='weekly_kpi'||x.kind==='monthly_kpi'){
    out.push([t('anAvgOccupancy'),_rpiN(d,'occupancy')+'%']);
    const pv=d.prev||{},ly=d.last_year||{},pc=(a,b)=>b?(a>=b?'+':'')+Math.round((a-b)/b*100)+'%':'—';
    out.push([t(x.kind==='monthly_kpi'?'repVsPrevMonth':'repVsPrevWeek'),`${t('anTotalRides')} ${pc(n('rides'),_rpiN(pv,'rides'))} · ${t('anCollected')} ${pc(n('rev_rides')+n('rev_sales'),_rpiN(pv,'rev_rides')+_rpiN(pv,'rev_sales'))}`]);
    out.push([t('anVsLy'),`${t('anTotalRides')} ${pc(n('rides'),_rpiN(ly,'rides'))} · ${t('anCollected')} ${pc(n('rev_rides')+n('rev_sales'),_rpiN(ly,'rev_rides')+_rpiN(ly,'rev_sales'))}`]);
  }else if(d.till){
    const tl=d.till;out.push([t('repTillHouse'),m(_rpiN(tl,'house'))],[t('repTillRefunded'),m(_rpiN(tl,'refunded'))],[t('repTillVoided'),String(_rpiN(tl,'voided'))]);
  }
  return out;
}
function _rpiSessLines(x){return(x.kind==='daily_closeout'&&Array.isArray((x.data||{}).sessions))?x.data.sessions:[];}
// The weekly report's days (by_day). Since 20261009207000 each carries its money: fares and till sales, card
// and cash. Older snapshots have the rides alone (_rpiDayMoney false), and show those.
function _rpiDays(x){return((x.kind==='weekly_kpi'||x.kind==='monthly_kpi')&&Array.isArray((x.data||{}).by_day))?x.data.by_day:[];}
function _rpiDayMoney(days){return days.some(d=>d&&d.fares!==undefined);}
function _rpiDayTot(d){return _rpiN(d,'fares')+_rpiN(d,'sales');}
function _rpiDayName(iso){try{return _fmtD(new Date(iso+'T12:00:00Z'),{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'});}catch(_){return iso;}}
// The days name the fares with no method as the totals line does: with the wallet on, wallet money is in them too.
function _rpiText(x){
  const L=[`MicroMobility - ${_rpiTitle(x)}`,..._rpiLines(x).map(([l,v])=>`• ${l}: ${v}`)];
  _rpiSessLines(x).forEach(r=>L.push(`- ${r.title||''}${r.time?' '+_rpiTime(r):''}: ${_rpiN(r,'rides')}/${_rpiN(r,'capacity')} · ${t('statusNoshow')} ${_rpiN(r,'noshows')}`));
  const dd=_rpiDays(x),dm=_rpiDayMoney(dd);
  dd.forEach(d=>{const u=_mnyUnk(d,'fares','fares_card','fares_cash');L.push(`- ${_rpiDayName(d.date)}: ${t('anTotalRides')} ${_rpiN(d,'rides')}${dm?` · ${_money(_rpiDayTot(d),_NOISO)} (${t('repCard')} ${_money(_rpiN(d,'fares_card')+_rpiN(d,'sales_card'),_NOISO)}, ${t('repCash')} ${_money(_rpiN(d,'fares_cash')+_rpiN(d,'sales_cash'),_NOISO)}${u>0?`, ${t(_cwOk()?'cwMnyUnknown':'mnyUnknown')} ${_money(u,_NOISO)}`:''})`:''}`);});
  return L.join('\n');
}
function _rpiDaysHtml(x){
  const dd=_rpiDays(x);if(!dd.length)return'';
  const dm=_rpiDayMoney(dd),m=v=>`<bdi>${esc(_money(v,_NOISO))}</bdi>`,u=d=>_mnyUnk(d,'fares','fares_card','fares_cash'),du=dm&&dd.some(d=>u(d)>0); // a column for fares with no method, when a day has some
  const head=`<th>${t('repDay')}</th><th>${t('anTotalRides')}</th>`+(dm?`<th>${t('repFares')}</th><th>${t('anMoTill')}</th><th>${t('repCard')}</th><th>${t('repCash')}</th>${du?`<th class="rpi-warn">${t(_cwOk()?'cwMnyUnknown':'mnyUnknown')}</th>`:''}<th>${t('repDayTotal')}</th>`:'');
  const row=d=>`<tr><td><bdi>${esc(_rpiDayName(d.date))}</bdi></td><td>${_rpiN(d,'rides')}</td>`+(dm?`<td>${m(_rpiN(d,'fares'))}</td><td>${m(_rpiN(d,'sales'))}</td><td>${m(_rpiN(d,'fares_card')+_rpiN(d,'sales_card'))}</td><td>${m(_rpiN(d,'fares_cash')+_rpiN(d,'sales_cash'))}</td>${du?`<td class="rpi-warn">${m(u(d))}</td>`:''}<td><b>${m(_rpiDayTot(d))}</b></td>`:'')+`</tr>`;
  return`<div class="rpi-days-h">${t('repByDay')}</div><table class="t-cards analytics-trend-table an-w100 rpi-days" data-nosort><thead><tr>${head}</tr></thead><tbody>${dd.map(row).join('')}</tbody></table>`;
}
// ── A company's bill, sent and paid (2026-12-30, 20261231170400) ──
// Each company's line of a month's bill says when it was sent and paid, by whom, and how many days it has waited: from the day
// it was sent, else from the day the bill was made. Not paid after BILL_LATE_DAYS it is late, here and on the Dashboard.
// Inside a month's report an unpaid bill has no buttons: they are in the Company bills card above it. A paid one has left that
// card, so its marks and Undo are here.
function _rpiBillHtml(L,month){
  return`<ul class="dmo-bills">${L.map(b=>{
    const k=b.month+'|'+b.company,busy=S._dmo.blOn===k,n=_billDays(b);
    const mark=(w,l)=>{const at=b[w+'_at'],by=b[w+'_by_name'];return at?`<span class="dmo-bl-m"><b>${_artIcon('check',12)} ${esc(t(l))}</b> <bdi>${esc(fmtStamp(at))}</bdi> · <bdi>${esc(by||'')}</bdi> <button type="button" class="btn-sm btn-muted" aria-label="${esc(t('undoBtn')+': '+t(l)+' · '+b.company)}" data-on-click="${_on('_rpiBillMark',b.month,b.company,w,false)}"${busy?' disabled':''}>${esc(t('undoBtn'))}</button></span>`
      :`<button type="button" class="btn-sm ${w==='paid'?'btn-green':'btn-secondary'}" aria-label="${esc(t(l)+' · '+b.company)}" data-on-click="${_on('_rpiBillMark',b.month,b.company,w,true)}"${busy?' disabled':''}>${esc(t(l))}</button>`;};
    return`<li><span class="dmo-bl-n"><b>${esc(b.company)}</b><span>${month?esc(_rpiMonth(b.month))+' · ':''}${Number(b.rides)||0} ${esc(t('anRidesLabel'))}${b.paid_at?'':` · <span class="${_billLate(b)?'dmo-late':''}">${esc(_tn('n6qWaited',n))}</span>`}</span></span><b class="dmo-bl-a">${_money(Number(b.total)||0)}</b>${month||b.paid_at?`<span class="dmo-bl-x">${mark('sent','amBlSent')}${mark('paid','amBlPaid')}</span>`:''}</li>`;}).join('')}</ul>`;
}
async function _rpiBillMark(month,company,what,on){
  const D=S._dmo;if(!D||D.blOn)return;D.blOn=month+'|'+company;_rp2Paint();
  let r;try{r=await sb.rpc('staff_company_bill_set',{p_month:month,p_company:company,p_what:what,p_on:!!on,p_by:_opName()||null});}catch(e){r={error:e};}
  D.blOn='';
  if(!_writeErr(r,'company bill')){
    if(!r.data||r.data.ok!==true)toast(t('errSomethingWrong'),'error');
    else{const b=r.data.bill||{};D.s_bl='';D.bl=(D.bl||[]).map(x=>x.month===month&&x.company===company?{...x,sent_at:b.sent_at,sent_by_name:b.sent_by_name,paid_at:b.paid_at,paid_by_name:b.paid_by_name}:x);
      logAction(_lgw(()=>`${on?'':t('undoBtn')+': '}${t(what==='sent'?'amBlSent':'amBlPaid')} · ${company} · ${_rpiMonth(month)}`));}
  }
  _rp2Paint();
}
// The bills still to be paid, every month's, the longest waiting first.
function _rpiBillsOpen(){
  const L=((S._dmo&&S._dmo.bl)||[]).filter(_billOwed).sort((a,b)=>_billDays(b)-_billDays(a));
  return L.length?`<div class="chart-card dmo-bl-open"><h3 class="mny-h3">${esc(t('amBlT'))}</h3>${_rpiBillHtml(L,1)}</div>`:'';
}
function _rpiDetailHtml(x){
  const bills=x.kind==='month_bill'?((S._dmo&&S._dmo.bl)||[]).filter(b=>String(b.month).slice(0,10)===String(x.period_from).slice(0,10)):[];
  const lines=_rpiLines(x).filter(([l])=>!bills.some(b=>b.company===l.trim())).map(([l,v,w])=>`<div class="rpi-line${w?' rpi-warn':''}"><span>${esc(l)}</span><b><bdi>${esc(v)}</bdi></b></div>`).join('');
  const ss=_rpiSessLines(x);
  const tbl=ss.length?`<table class="t-cards analytics-trend-table an-w100" data-nosort><thead><tr><th>${t('colSession')}</th><th>${t('anTotalRides')}</th><th>${t('statusNoshow')}</th><th>${t('statusCancelled')}</th><th>${t('repFares')}</th><th>${t('anMoTill')}</th></tr></thead><tbody>${ss.map(r=>`<tr><td>${esc(r.title||'')}${r.time?` <span class="an-c-muted"><bdi>${esc(_rpiTime(r))}</bdi></span>`:''}</td><td>${_rpiN(r,'rides')} / ${_rpiN(r,'capacity')}</td><td>${_rpiN(r,'noshows')}</td><td>${_rpiN(r,'cancelled')}</td><td>${_money(_rpiN(r,'fares'))}</td><td>${_money(_rpiN(r,'sales'))}</td></tr>`).join('')}</tbody></table>`:'';
  return`${bills.length?_rpiBillHtml(bills):''}${lines?`<div class="rpi-lines">${lines}</div>`:''}${tbl}${_rpiDaysHtml(x)}`;
}
// The printed automatic report (2026-11-13): the figures first (the collected money is look C's headline), how it compares
// (S7: the week or month before and the same time a year ago; a day against the same day last week), the other lines,
// each session or day with a column chart of the rides (S9). The month-end bill: one block per company.
function _rxBarsSvg(labels,vals){
  const n=vals.length;if(n<2)return'';
  const W=700,H=150,G=34,top=10,bot=20,ih=H-top-bot,pw=W-G,nice=_ckNice(Math.max(1,...vals),4),slot=pw/n,bw=Math.min(22,slot*.7),idx=_ckXIdx(n,8);
  let s=`<svg class="rx-chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(t('anTotalRides'))}">`;
  nice.ticks.forEach(v=>{const y=(top+ih-v/nice.top*ih).toFixed(1);s+=`<line x1="${G}" x2="${W}" y1="${y}" y2="${y}" stroke="${v?'#e6e8e3':'#9aa39c'}" stroke-width="1"/><text x="${G-6}" y="${(+y+3).toFixed(1)}" text-anchor="end" font-size="9" fill="#5a635c">${v}</text>`;});
  vals.forEach((v,i)=>{const h=Math.max(1,v/nice.top*ih),x=G+i*slot+(slot-bw)/2,y=top+ih-h;s+=`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="#0c7a3d"/>`;});
  idx.forEach(i=>{s+=`<text x="${(G+i*slot+slot/2).toFixed(1)}" y="${H-5}" text-anchor="middle" font-size="9" fill="#5a635c">${esc(labels[i])}</text>`;});
  return s+'</svg>';
}
function _rpiCompare(x){
  const d=x.data||{},T=d.totals||{};
  let pv=null,pvL='';const ly=d.last_year&&Object.keys(d.last_year).length?d.last_year:null;
  if(x.kind==='weekly_kpi'||x.kind==='monthly_kpi'){pv=d.prev&&Object.keys(d.prev).length?d.prev:null;pvL=t(x.kind==='monthly_kpi'?'repVsPrevMonth':'repVsPrevWeek');}
  else if(x.kind==='daily_closeout'){const w=_isoAddDays(String(x.period_from).slice(0,10),-7),o=(_rpi().rows||[]).find(r=>r.kind==='daily_closeout'&&String(r.period_from).slice(0,10)===w);if(o&&o.data&&o.data.totals){pv=o.data.totals;pvL=t('rp2VsWeekDay');}}
  if(!pv&&!ly)return'';
  const v=(o,k)=>k==='coll'?_rpiN(o,'rev_rides')+_rpiN(o,'rev_sales'):_rpiN(o,k),f=(k,a)=>k==='coll'?_rpSar(a):String(a);
  const pc=(a,b)=>b?(a>=b?'+':'')+Math.round((a-b)/b*100)+'%':'—';
  const rows=[['rides','anTotalRides'],['riders','anRiders'],['coll','anCollected'],['noshows','statusNoshow']];
  return`<h2>${t('rp2Compare')}</h2><table><thead><tr><th></th><th class="ck-num">${t('rp2This')}</th>${pv?`<th class="ck-num">${esc(pvL)}</th><th class="ck-num">${t('rp2Change')}</th>`:''}${ly?`<th class="ck-num">${esc(t('anVsLy'))}</th><th class="ck-num">${t('rp2Change')}</th>`:''}</tr></thead><tbody>${
    rows.map(([k,l])=>{const a=v(T,k);return`<tr><td>${t(l)}</td><td class="ck-num">${f(k,a)}</td>${pv?`<td class="ck-num">${f(k,v(pv,k))}</td><td class="ck-num">${pc(a,v(pv,k))}</td>`:''}${ly?`<td class="ck-num">${f(k,v(ly,k))}</td><td class="ck-num">${pc(a,v(ly,k))}</td>`:''}</tr>`;}).join('')}</tbody></table>`;
}
function _rpiBillBody(x){
  const d=x.data||{},cos=Array.isArray(d.companies)?d.companies:[];
  const tile=(v,l,dk)=>`<div class="total-item${dk?' dark':''}"><span class="total-num">${v}</span><span class="total-lbl">${esc(l)}</span></div>`;
  let h=`<div class="totals">${tile(_rpSar(cos.reduce((a,c)=>a+_rpiN(c,'total'),0)),t('rp2ToBill'),1)}${tile(cos.reduce((a,c)=>a+_rpiN(c,'rides'),0),t('anTotalRides'))}${_rpiN(d,'no_company')?tile(_rpiN(d,'no_company'),t('rp2NoCo')):''}</div>`;
  cos.forEach(c=>{
    h+=`<h2>${esc(c.name)}</h2><table><thead><tr><th>${t('colBike')}</th><th class="ck-num">${t('rp2Fare')}</th><th class="ck-num">${t('anTotalRides')}</th><th class="ck-num">${t('repTotal')}</th></tr></thead><tbody>${(c.by_fare||[]).map(f=>`<tr><td>${esc(typeLabel(f.type)||f.type||'')}</td><td class="ck-num">${_rpSar(f.fare)}</td><td class="ck-num">${_rpiN(f,'n')}</td><td class="ck-num">${_rpSar(_rpiN(f,'fare')*_rpiN(f,'n'))}</td></tr>`).join('')}</tbody><tfoot><tr><td>${t('repTotal')}</td><td></td><td class="ck-num">${_rpiN(c,'rides')}</td><td class="ck-num">${_rpSar(_rpiN(c,'total'))}</td></tr></tfoot></table>`;
    h+=`<table><thead><tr><th>${t('repColSeq')}</th><th>${t('rp2Night')}</th><th>${t('rp2Badge')}</th><th>${t('nameLabel')}</th><th>${t('colBike')}</th><th class="ck-num">${t('rp2Fare')}</th></tr></thead><tbody>${(c.rows||[]).map((r,i)=>`<tr><td class="rp-seq">${i+1}</td><td>${esc(shortDate(String(r.session_id||'').slice(0,10)))}</td><td>${esc(r.badge||'')}</td><td class="rp-name">${esc(r.name||'')}</td><td>${esc(typeLabel(r.type)||r.type||'')}</td><td class="ck-num">${_rpSar(r.fare)}</td></tr>`).join('')}</tbody></table>`;
  });
  return h;
}
function _rpiReportBody(x){
  if(x.kind==='month_bill')return _rpiBillBody(x);
  const d=x.data||{},T=d.totals||{},n=k=>_rpiN(T,k);
  const tile=(v,l,dk)=>`<div class="total-item${dk?' dark':''}"><span class="total-num">${v}</span><span class="total-lbl">${esc(l)}</span></div>`;
  let h=`<div class="totals">${tile(_rpSar(n('rev_rides')+n('rev_sales')),t('anCollected'),1)}${tile(n('rides'),t('anTotalRides'))}${tile(n('riders'),t('anRiders'))}${x.kind!=='daily_closeout'?tile(_rpiN(d,'occupancy')+'%',t('anAvgOccupancy')):''}${tile(n('noshows'),t('statusNoshow'))}</div>`;
  h+=_rpiCompare(x);
  const skip=[t('repVsPrevWeek'),t('repVsPrevMonth'),t('anVsLy')];
  h+=`<h2>${t('rxSummary')}</h2><table><thead><tr><th>${t('rxItem')}</th><th class="ck-num">${t('ckValue')}</th></tr></thead><tbody>${_rpiLines(x).filter(([l])=>!skip.includes(l)).map(([l,v])=>`<tr><td>${esc(l)}</td><td class="ck-num">${esc(v)}</td></tr>`).join('')}</tbody></table>`;
  const ss=_rpiSessLines(x);
  if(ss.length)h+=`<h2>${t('colSession')}</h2><table><thead><tr><th>${t('colSession')}</th><th class="ck-num">${t('anTotalRides')}</th><th class="ck-num">${t('statusNoshow')}</th><th class="ck-num">${t('statusCancelled')}</th><th class="ck-num">${t('repFares')}</th><th class="ck-num">${t('anMoTill')}</th></tr></thead><tbody>${ss.map(r=>`<tr><td>${esc(r.title||'')}${r.time?` <bdi>${esc(_rpiTime(r))}</bdi>`:''}</td><td class="ck-num">${_rpiN(r,'rides')} / ${_rpiN(r,'capacity')}</td><td class="ck-num">${_rpiN(r,'noshows')}</td><td class="ck-num">${_rpiN(r,'cancelled')}</td><td class="ck-num">${_rpSar(_rpiN(r,'fares'))}</td><td class="ck-num">${_rpSar(_rpiN(r,'sales'))}</td></tr>`).join('')}</tbody></table>`;
  const dd=_rpiDays(x);
  if(dd.length)h+=`<h2>${t('repByDay')}</h2>${_rxBarsSvg(dd.map(v=>_rpiDayName(v.date)),dd.map(v=>_rpiN(v,'rides')))}${_rpiDaysHtml(x).replace(/<div class="rpi-days-h">[^<]*<\/div>/,'')}`;
  return h;
}
function _rpiById(id){const R=_rpi();return[...(R.rows||[]),...((R.f&&R.f.rows)||[])].find(x=>String(x.id)===String(id))||null;}
function _rpiToggle(id){const R=_rpi();R.open=String(R.open)===String(id)?null:id;_rp2Paint();}
function _rpiPrint(id){
  const x=_rpiById(id);if(!x)return;
  const html=_reportShell({rid:x.kind==='weekly_kpi'?'weekly':x.kind==='monthly_kpi'?'monthly':x.kind==='month_bill'?'monthbill':'daily',kind:_rpiKind(x),title:_rpiTitle(x),body:_rpiReportBody(x),maxWidth:'900px'});
  if(!_openReport(html,940,800))toast(t('repPopupBlocked'),'info');
}
function _rpiShare(id){const x=_rpiById(id);if(!x)return;try{window.open('https://wa.me/?text='+encodeURIComponent(_rpiText(x)),'_blank','noopener');}catch(_){}}
async function _rpiMakeNow(){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const R=_rpi();if(R.making)return;R.making=true;_rp2Paint();
  let r;try{r=await sb.rpc('report_snapshot_make',{p_kind:'daily_closeout',p_day:_isoAddDays(todayStr(),1)});}catch(e){r={error:e};}
  R.making=false;
  if(r&&r.error){if(_rpcAbsent(r.error))toast(t('dbPending'),'info');else toast(_rpcSay(r.error),'error');_rp2Paint();return;}
  toast(r&&r.data!=null?t('repMadeNow'):t('repNoRideToday'),r&&r.data!=null?'success':'info');
  await _rpiLoad(true);_rpiSnapPoll(true);
  if(S.staffTab==='reports')_rp2Paint(); // a read already in flight returns without painting: the Write now button came back disabled
}
function _rpiInboxHtml(){
  const R=_rpi();_rpiLoad(false);
  const head=`<div class="analytics-section-title rpi-head"><span>${t('rp2Auto')}</span>${isAdmin()&&!R.missing?`<button type="button" class="btn-secondary an-btn-sm" title="${esc(t('repSub'))}" data-on-click="${_on("_rpiMakeNow")}"${R.making?' disabled':''}>${t('repMakeNow')}</button>`:''}</div>`;
  if(R.missing)return head+`<div class="empty-state">${t('dbPending')}</div>`;
  const f=R.f,kd=f?f.kind:'',pill=(k,l)=>`<button type="button" class="filter-pill${kd===k?' active':''}" aria-pressed="${kd===k}" data-on-click="${_on('_rpiSet','kind',k)}">${esc(t(l))}</button>`;
  const bar=`<div class="filter-row rpi-find" role="group" aria-label="${esc(t('rp2Auto'))}">${pill('','filterAll')}${RPI_KINDS.map(([k,l])=>pill(k,l)).join('')}<select class="filter-select" id="rpi-mon" aria-label="${esc(t('anMoMonth'))}" data-on-change="${_on('_rpiSet','mon',_P('value'))}"><option value="">${esc(t('a6RpAnyMon'))}</option>${_rpiMonths().map(m=>`<option value="${m}"${f&&f.mon===m?' selected':''}>${esc(_rpiMonth(m+'-01'))}</option>`).join('')}</select></div>`;
  if(f&&f.err)return head+bar+_loadErr(t('errConnection'),_on('_rpiPick'));
  const L=f?f.rows:R.rows;
  if(!L)return head+(f?bar:'')+`<div class="empty-state">${t(R.err&&!f?'errConnection':'loadingLabel')}</div>`;
  if(!L.length)return head+(f?bar+_emptyState(esc(t('a6RpNone'))):`<div class="empty-state">${t('repNone')}</div>`);
  return head+_rpiBillsOpen()+bar+`<div class="rpi-list">${L.map(x=>{const on=String(R.open)===String(x.id);return`<div class="chart-card rpi-item">
    <div class="rpi-row"><button type="button" class="rpi-open" aria-expanded="${on}" data-on-click="${_on("_rpiToggle",x.id)}"><span class="rpi-kind">${esc(_rpiKind(x))}</span><span class="rpi-title">${esc(_rpiTitle(x))}</span><span class="an-c-muted">${esc(fmtStamp(x.created_at))}</span></button>
    <span class="rpi-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_rpiPrint",x.id)}">${_artIcon('print',12)} ${t('repPrintBtn')}</button><button type="button" class="btn-sm btn-green" data-on-click="${_on("_rpiShare",x.id)}">${_artIcon('share',12)} WhatsApp</button></span></div>
    ${on?_rpiDetailHtml(x):''}</div>`;}).join('')}</div>${(f?f.more:R.more)?`<div class="hist-more"><button type="button" class="btn-secondary" data-on-click="${f?_on('_rpiPick',1):_on("_rpiOlder")}"${R.older?' disabled':''}>${t('cactMore')}</button></div>`:''}`;
}

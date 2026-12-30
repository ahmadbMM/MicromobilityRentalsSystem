// ── The opening of Analytics, what changed, and the lists behind the figures (31 December 2026) ──
// One reading of a set of sessions, by the rules every other view uses: a ride is _isRide, money in is _moneyIn (fares and
// the till, as the Dashboard counts it), places and no-shows are over the sessions held (_anYOcc, _anYHeld), the rating is
// the Ratings view's average. The rows are kept beside each figure, so the list a figure opens is what it counted.
function _anSessIn(from,to,kind){
  return allSessions().filter(s=>{if(s.status==='deleted'||(kind&&kind!=='all'&&_anYKind(s)!==kind))return false;const d=String(s.session_date||s.id||'').slice(0,10);return(!from||d>=from)&&(!to||d<=to);});
}
function _anFigOf(ss){
  const qbs=_qBySession(),q=[];ss.forEach(s=>{const a=qbs.get(s.id);if(a)for(const e of a)q.push(e);});
  const held=new Set(ss.filter(_anYHeld).map(s=>s.id)),dn=q.filter(_isRide),dh=dn.filter(e=>held.has(e.sessionId)),no=q.filter(e=>held.has(e.sessionId)&&e.status==='noshow');
  const att=dh.length+no.length,first=_anFirstRows(dn),rated=_anRated(q),oc=_anYOcc(ss,sid=>qbs.get(sid)||[]);
  return{ss,q,held,dn,dh,no,att,first,rated,oc,v:{rides:dn.length,money:_moneyIn(ss.map(s=>s.id)),occ:oc.cap?oc.pct:null,nsr:att?Math.round(no.length/att*100):null,first:first.length,
    rating:rated.length?Math.round(rated.reduce((a,e)=>a+Number(e.ratingExp),0)/rated.length*10)/10:null}};
}
function _anRated(q){return q.filter(e=>e.status==='done'&&Number(e.ratingExp)>0);}
// A rider's first ride: the day the server has for the account (all time), or an earlier one held here.
let _anFdK='',_anFdM=null;
function _anFirstRows(dn){
  const all=S.queue||[],k=[S._n6pCsV||0,_anObjId(S.queue),_anRowsSum(all)].join();
  const day=e=>String(e.sessionDate||e.sessionId||'').slice(0,10);
  if(_anFdK!==k||!_anFdM){const m=new Map();all.forEach(e=>{if(!e.customerId||!_isRide(e))return;const c=String(e.customerId),d=day(e),p=m.get(c);if(!p||d<p)m.set(c,d);});_anFdK=k;_anFdM=m;}
  const seen=new Set();
  return dn.filter(e=>{if(!e.customerId)return false;const c=String(e.customerId),d=day(e);if(seen.has(c)||_anFdM.get(c)!==d)return false;const s=_n6pCsOf(c);if(s&&s.f&&String(s.f).slice(0,10)<d)return false;seen.add(c);return true;});
}
// The range picked and the same stretch before it: [from, to, from before, to before]. The last two are missing when this
// device's bookings do not reach that far (_qWindowCut); null for All, for dates half filled in and for one session alone.
function _anWins(){
  if(S.anSession&&S.anSession!=='all')return null;
  const td=todayStr(),R=S.analyticsRange,[y,m,d]=td.split('-').map(Number),ymd=(a,b,c)=>`${a}-${String(b).padStart(2,'0')}-${String(c).padStart(2,'0')}`,dim=(a,b)=>new Date(Date.UTC(a,b,0)).getUTCDate();
  let w=null;
  if(R==='week'||R==='lastweek'){const k=_anWk(R==='week'?0:1),to=R==='week'?td:k[1];w=[k[0],to,_isoAddDays(k[0],-7),_isoAddDays(to,-7)];}
  else if(R==='month'){const py=m===1?y-1:y,pm=m===1?12:m-1;w=[ymd(y,m,1),td,ymd(py,pm,1),ymd(py,pm,Math.min(d,dim(py,pm)))];}
  else if(R==='year')w=[ymd(y,1,1),td,ymd(y-1,1,1),ymd(y-1,m,Math.min(d,dim(y-1,m)))];
  else if(R==='daterange'&&S.analyticsDateFrom&&S.analyticsDateTo){
    const f=S.analyticsDateFrom,to=S.analyticsDateTo,len=Math.max(1,Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(f+'T00:00:00Z'))/864e5)+1),pTo=_isoAddDays(f,-1),pF=_isoAddDays(pTo,-(len-1));
    if(pTo&&pF)w=[f,to,pF,pTo];}
  return w&&w[2]<_qWindowCut()?w.slice(0,2):w;
}
const AN6=[['rides','anLapsedColRides'],['money','kpiSales'],['occ','a6Places'],['nsr','a6NoShow'],['first','n6pFirstRide'],['rating','vndFbLblRating']];
function _an6Lbl(k){return t((AN6.find(x=>x[0]===k)||[])[1]);}
function _an6Fmt(k,v,iso){return v==null?'—':k==='money'?_money(Math.round(v),iso?undefined:_NOISO):k==='occ'||k==='nsr'?v+'%':String(v);}
// The change since the period before, in the figure's own unit; fewer no-shows is the better way. tail: a sentence round it.
function _an6Dlt(k,cur,was,tail){
  if(cur==null||was==null)return'';
  const d=Math.round((cur-was)*10)/10;if(!d)return`<em class="an6-d">${esc(t('a6Same'))}</em>`;
  const a=Math.abs(d),n=k==='occ'||k==='nsr'?_tn('a6Pts',a):k==='money'?Math.round(a).toLocaleString('en-US'):String(a),x=(d>0?'+':'\u2212')+n;
  return`<em class="an6-d ${(k==='nsr'?d<0:d>0)?'up':'dn'}">${tail?esc(t(tail)).replace('{0}',()=>'<bdi>'+esc(x)+'</bdi>'):'<bdi>'+esc(x)+'</bdi>'}</em>`;
}
function _an6Html(sessions){
  const W=_anWins(),kind=_anYKindOn()?S.anKind:'all',f=_anFigOf(sessions),cur=W&&W[2]?_anFigOf(_anSessIn(W[0],W[1],kind)):null,was=cur?_anFigOf(_anSessIn(W[2],W[3],kind)):null;
  const wk=S.analyticsRange==='week'||S.analyticsRange==='lastweek';
  const go=(l,fn)=>`<button type="button" class="dash-row" data-on-click="${fn}"><span class="dash-row-main">${esc(t(l))}</span><span class="dash-go" aria-hidden="true">›</span></button>`;
  const F=was?_anFind(W,kind):[];
  return`<div class="an6-figs">${AN6.map(([k,l],i)=>`<button type="button" class="dash-kpi dash-k2 an6-fig" data-fig="${k}" data-on-click="${_on('_anLs',k,'range')}"><span>${esc(t(l))}</span><strong>${_an6Fmt(k,f.v[k],true)}</strong>${was?_an6Dlt(k,cur.v[k],was.v[k],i?'':wk?'a6OnWeek':'a6OnPrev'):''}</button>`).join('')}</div>
    ${_an6Chart(W,kind)}
    ${F.length?`<div class="chart-card an6-find"><div class="chart-card-title">${esc(t('a6FindT'))}</div>${F.map(x=>`<button type="button" class="dash-row" data-on-click="${_on('_anLs',x.m,W[0],W[1],x.k)}"><span class="dash-row-main">${esc(_anFindTxt(x))}</span><span class="dash-go" aria-hidden="true">›</span></button>`).join('')}</div>`:''}
    <div class="chart-card an6-qs">${go('a6QHow',_on('setAnView','week'))}${go('a6QEmpty',_on('_anGo','operations','an-perf','occupancy',1))}${go('a6QBack',_on('_anGo','growth','an-back'))}${go('a6QMoney',_on('_anGo','operations','an-perf','pending',-1))}
      <button type="button" class="dash-row an-views-btn" aria-expanded="false" aria-controls="an-subnav" data-on-click="${_on('_anNavTog')}"><span class="dash-row-main">${esc(t('a6Views'))}</span><span class="dash-go" aria-hidden="true">›</span></button><div id="an-ov-views"></div></div>`;
}
// Rides a week, eight weeks up to the one the range ends in; the last in green.
function _an6Chart(W,kind){
  const td=todayStr(),end=W&&W[1]<td?W[1]:td,sun=_isoAddDays(end,-new Date(end+'T12:00:00Z').getUTCDay()),qbs=_qBySession(),n={};
  _anSessIn(_isoAddDays(sun,-49),_isoAddDays(sun,6),kind).forEach(s=>{const i=Math.floor((Date.parse(String(s.session_date||s.id).slice(0,10))-Date.parse(sun))/6048e5);n[i]=(n[i]||0)+(qbs.get(s.id)||[]).filter(_isRide).length;});
  const d=[-7,-6,-5,-4,-3,-2,-1,0].map(i=>({label:shortDate(_isoAddDays(sun,i*7)).replace(/[,،].*$/,''),v:n[i]||0,st:i?'was':''}));
  return`<div class="chart-card an6-chart"><div class="chart-card-title">${esc(t('a6Chart'))}</div>${_vbars(d,{name:t('a6Chart')})}</div>`;
}
// What changed: each kind of ride, each figure, this period against the one before. A line is worth reading only when enough
// rides stand behind both sides and the change passes its mark; the marks also order them, the largest first.
function _anFind(W,kind){
  const out=[];
  _anYKinds.filter(([k])=>kind==='all'||k===kind).forEach(([k])=>{
    const a=_anFigOf(_anSessIn(W[0],W[1],k)),b=_anFigOf(_anSessIn(W[2],W[3],k)),A=a.v,B=b.v;if(!a.ss.length&&!b.ss.length)return;
    const add=(m,ok,by)=>{if(ok&&by>=1)out.push({k,m,from:B[m],to:A[m],by});},rel=m=>Math.abs(A[m]-B[m])/Math.max(1,A[m],B[m]);
    add('nsr',a.att>=10&&b.att>=10,Math.abs(A.nsr-B.nsr)/5);
    add('occ',a.oc.n&&b.oc.n&&Math.max(a.oc.used,b.oc.used)>=10,Math.abs(A.occ-B.occ)/10);
    add('rides',Math.max(A.rides,B.rides)>=10,rel('rides')/.2);
    add('money',Math.max(A.money,B.money)>=500,rel('money')/.2);
    add('first',Math.max(A.first,B.first)>=5,rel('first')/.25);
    add('rating',a.rated.length>=5&&b.rated.length>=5,Math.abs(A.rating-B.rating)/.5);
  });
  return out.sort((x,y)=>y.by-x.by).slice(0,5);
}
function _anFindTxt(x){return t('a6Find').replace('{0}',()=>t(_anYKinds.find(k=>k[0]===x.k)[1])).replace('{1}',()=>_an6Lbl(x.m)).replace('{2}',()=>_an6Fmt(x.m,x.from)).replace('{3}',()=>_an6Fmt(x.m,x.to));}
// ── The list a figure opens: the nights behind a total, the riders behind the rest, in one centred pop-up ──
// a, b, c: 'range' for the range, session and product picked above, else the dates from and to and the kind of ride.
function _anLs(m,a,b,c){
  const ss=a==='range'?_anRangeSessions().filter(s=>!S.anSession||S.anSession==='all'||s.id===S.anSession):_anSessIn(a,b,c),f=_anFigOf(ss);
  const sum=_an6Fmt(m,f.v[m]),kd=a==='range'?(_anYKindOn()?S.anKind:''):c&&c!=='all'?c:'',ttl=[_an6Lbl(m),kd&&t(_anYKinds.find(k=>k[0]===kd)[1])].filter(Boolean).join(' · ')+': '+sum;
  const byS=val=>f.ss.map(s=>[s,val(s)]).filter(x=>x[1]!=null),qs=s=>_qBySession().get(s.id)||[];
  const rows=m==='rides'?_anLsS(byS(s=>qs(s).filter(_isRide).length||null))
    :m==='money'?_anLsS(byS(s=>_moneyIn([s.id])||null).map(([s,v])=>[s,_money(v,_NOISO)]))
    :m==='occ'?_anLsS(byS(s=>_anYOcc([s]).n?_anYOccOne(s):null).sort((x,y)=>x[1]-y[1]).map(([s])=>[s,_anYUsed(s)+' / '+_placesCap(s)+' · '+_anYOccOne(s)+'%']))
    :m==='nsr'?_anLsP(f.no):m==='first'?_anLsP(f.first):_anLsP(f.rated.slice().sort((x,y)=>x.ratingExp-y.ratingExp),e=>e.ratingExp+' / 10');
  _anLsShow(ttl,rows);
}
// A row: [the words, the smaller line under them, the figure at the end, what it opens].
function _anLsS(l){const q=_deskTabOk('queue');return l.map(([s,v])=>[_sessLabel(s),'',v,q?['_anLsGo','_n6tToRide',s.id]:null]);}
function _anLsP(l,v){return l.map(e=>[e.name||'—',_sessLabel(_sessGet(e.sessionId)),v?v(e):'',e.customerId&&_custById(e.customerId)?['_anLsGo','openAccountHistory',e.customerId]:null]);}
const AN_LS={_n6tToRide:id=>{S.queueView='bookings';_n6tToRide(id);},openAccountHistory:id=>openAccountHistory(id),_coXGo:id=>_coXGo(id)};
function _anLsGo(fn,id){closeConfirm();AN_LS[fn](id);}
let _anLsR=null;
function _anLsShow(title,rows){_anLsR={title,rows,n:100};_anLsDraw();}
function _anLsMore(){if(!_anLsR)return;const at=_anLsR.n;_anLsR.n+=200;_anLsDraw();const r=document.querySelectorAll('#confirm-modal .an-ls-row')[at];if(r)r.focus();}
function _anLsDraw(){
  const {title,rows,n}=_anLsR;
  _cuDlg({id:'an-ls-t',title,cls:'an-ls',body:`<div class="an-ls-list">${rows.length?rows.slice(0,n).map(([a,b,v,go])=>{const h=`<span class="dash-row-main"><bdi>${esc(a)}</bdi>${b?`<small>${esc(b)}</small>`:''}</span>${v!==''&&v!=null?`<em><bdi>${esc(String(v))}</bdi></em>`:''}`;
    return go?`<button type="button" class="dash-row an-ls-row" data-on-click="${_on(...go)}">${h}<span class="dash-go" aria-hidden="true">›</span></button>`:`<div class="dash-row an-ls-row an-ls-off" tabindex="-1">${h}</div>`;}).join(''):_emptyState(esc(t('anNoData2')))}</div>${rows.length>n?`<button type="button" class="btn-secondary an-ls-more" data-on-click="${_on('_anLsMore')}">${esc(t('mkMore'))}</button>`:''}`});
}
// ── The views: one button holds the whole list, under the questions on the opening and at the top of every other view ──
function _anGo(v,at,sort,dir){
  if(sort){S.analyticsTrendSort=sort;S.analyticsTrendDir=dir;}
  setAnView(v);const el=document.getElementById(at);if(el)el.scrollIntoView({block:'start',behavior:_sb()});
}
function _anNavTog(){S._anNav=!S._anNav;_anNavSync();}
function _anNavSync(){
  const cont=document.getElementById('tab-analytics'),nav=cont&&cont.querySelector('.an-subnav');if(!nav)return;
  const v=S.anView,host=document.getElementById(v==='overview'?'an-ov-views':'an-hd-views');if(host&&nav.parentElement!==host)host.appendChild(nav);
  nav.style.display=S._anNav?'':'none';
  cont.querySelectorAll('.an-views-btn').forEach(b=>b.setAttribute('aria-expanded',S._anNav?'true':'false'));
  const row=cont.querySelector('.an-views-row');if(row)row.style.display=v==='overview'?'none':'';
}
// ── Last week on one page (/analytics/last-week): the figures by kind of ride beside the week before, and what is still
// open from it. The dates picked above do not touch it: it has its own week, moved by its two buttons. ──
function _anWkMove(d){S._anWkN=Math.max(1,(S._anWkN||1)+d);_anWkPaint();_cssvApply(document.getElementById('an-wk-host'));}
function _anWkPaint(){
  const host=document.getElementById('an-wk-host');if(!host)return;
  const n=S._anWkN||1,[from,to]=_anWk(n),pf=_isoAddDays(from,-7),pt=_isoAddDays(to,-7),cut=_qWindowCut(),was=pf>=cut;
  const all=_anFigOf(_anSessIn(from,to)),rows=_anYKinds.map(([k,l])=>[k,t(l),_anFigOf(_anSessIn(from,to,k)),was?_anFigOf(_anSessIn(pf,pt,k)):null]).filter(r=>r[2].ss.length||(r[3]&&r[3].ss.length));
  if(rows.length>1)rows.push(['all',t('ridersRepTotal'),all,was?_anFigOf(_anSessIn(pf,pt)):null]);
  const cell=(m,k,f,p)=>{const v=f.v[m],h=`<span>${_an6Fmt(m,v,true)}</span>${p?_an6Dlt(m,v,p.v[m]):''}`;return`<td data-fig="${m}">${v?`<button type="button" class="an-wk-b" data-on-click="${_on('_anLs',m,from,to,k)}">${h}</button>`:`<span class="an-wk-b">${h}</span>`}</td>`;};
  const O=_anWkOpenRows(all);
  host.innerHTML=`<div class="an-wk-h"><h2 class="analytics-section-title">${n===1?esc(t('anLastWeek'))+' · ':''}<bdi>${esc(shortDate(from))}</bdi> – <bdi>${esc(shortDate(to))}</bdi></h2><span class="an-wk-nav"><button type="button" class="btn-sm btn-muted" id="an-wk-prev" data-on-click="${_on('_anWkMove',1)}"${pf<cut?' disabled':''}>${esc(t('wkPrev'))}</button>${n>1?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_anWkMove',-1)}">${esc(t('wkNext'))}</button>`:''}</span></div>
    <div class="chart-card">${rows.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="an-scroll-x"><table class="t-cards analytics-trend-table an-w100 an-wk" data-nosort><thead><tr><th>${esc(t('anKindLabel'))}</th>${AN6.map(([,l])=>`<th>${esc(t(l))}</th>`).join('')}</tr></thead><tbody>${rows.map(([k,l,f,p])=>`<tr data-kind="${k}"><td>${esc(l)}</td>${AN6.map(([m])=>cell(m,k,f,p)).join('')}</tr>`).join('')}</tbody></table></div>`:_emptyState(esc(t('anNoData2')))}</div>
    <div class="analytics-section-title">${esc(t('a6Open'))}</div>
    ${O.length?`<div class="an-wk-open">${O.map(([k,l,v])=>`<button type="button" class="dash-row" data-open="${k}" data-on-click="${_on('_anWkOpen',k,from,to)}"><span class="dash-row-main">${esc(t(l))}</span>${v?`<em><bdi>${esc(v)}</bdi></em>`:''}<span class="dash-go" aria-hidden="true">›</span></button>`).join('')}</div>`:_emptyState(esc(t('a6OpenNone')),{icon:'check'})}`;
}
// What the week left open, by the site's own rules: owed at the desk as Pending counts it (no organiser's place, no company's
// invoice), riders still in a night's list (_coCount), applications waiting for an answer, ratings under 5.
function _anWkOwe(f){return f.dn.filter(e=>!e.paid&&_anYOurs(e)&&!_anYBilled(e)&&_bookingDue(e)>0);}
function _anWkNights(f){return _deskTabOk('queue')?f.ss.filter(s=>(isAdmin()||!_apprSessIds.has(s.id))&&_coCount(s.id)>0):[];}
function _anWkLow(f){return f.rated.filter(e=>Number(e.ratingExp)<5);}
function _anWkOpenRows(f){
  const owe=_anWkOwe(f),co=_anWkNights(f),low=_anWkLow(f),ca=_deskTabOk('community')?(Array.isArray(S._caApps)?_caPending().length:S._caWaitN):0,out=[];
  if(!S.ridersLoaded&&owe.some(e=>_rideKind(_sessGet(e.sessionId))==='petromin'))_anYRiders();
  if(owe.length)out.push(['owe','a6Owe',owe.length+' · '+_money(_dueOf(owe),_NOISO)]);
  if(co.length)out.push(['co','a6Nights',String(co.length)]);
  if(ca==null||ca>0)out.push(['apps','a6Apps',ca==null?'':String(ca)]);
  if(low.length)out.push(['low','a6Low',String(low.length)]);
  return out;
}
function _anWkOpen(k,from,to){
  if(k==='apps'){_on_goCommunity('applications');return;}
  const f=_anFigOf(_anSessIn(from,to));
  if(k==='owe')_anLsShow(t('a6Owe'),_anLsP(_anWkOwe(f),e=>_money(_bookingDue(e),_NOISO)));
  else if(k==='low')_anLsShow(t('a6Low'),_anLsP(_anWkLow(f).sort((a,b)=>a.ratingExp-b.ratingExp),e=>e.ratingExp+' / 10'));
  else if(k==='co')_anLsShow(t('a6Nights'),_anWkNights(f).map(s=>[_sessLabel(s),'',_coCount(s.id),['_anLsGo',_editOk('queue')?'_coXGo':'_n6tToRide',s.id]]));
}

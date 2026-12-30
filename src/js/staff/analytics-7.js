// ── What each night cost, and what it left (Analytics > What each night left; 2026-12-31) ───────
// Admins only, here and in the database (staff_night_costs, staff_night_cost_set, 20261231170600). The kinds of cost are the
// owner's own list (Settings > Business, cost_kinds: empty until filled); crew pay is worked out from the part-timers' logged
// hours. The money taken is _moneyIn's, so it agrees with the Dashboard, the session report and the rest of Analytics.
// What was left is shown only when it is known: a night with no cost written, or a person with no rate, has none, and says why.
function _ncs(){return S._ncs||(S._ncs={p:'week',o:0,g:'nights',open:'',d:{}});}
function _ncsKinds(){const l=_biz('cost_kinds',null);return Array.isArray(l)?l.filter(x=>typeof x==='string'&&x.trim()):[];}
function _ncsDay(s){return String(s.session_date||s.id).slice(0,10);}
function _ncsAdd(d,n){return new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);}
// The dates of the week (from Sunday), month or year on show, and what the page calls them.
function _ncsSpan(p,o){
  const td=todayStr(),[y,m]=td.split('-').map(Number),z=n=>String(n).padStart(2,'0');
  if(p==='year')return[`${y+o}-01-01`,`${y+o}-12-31`,String(y+o)];
  if(p==='month'){const i=y*12+m-1+o,yy=Math.floor(i/12),mm=i%12+1;return[`${yy}-${z(mm)}-01`,`${yy}-${z(mm)}-${z(new Date(Date.UTC(yy,mm,0)).getUTCDate())}`,_ncsMon(`${yy}-${z(mm)}`)];}
  const a=_ncsAdd(td,-new Date(td+'T00:00:00Z').getUTCDay()+o*7),b=_ncsAdd(a,6);return[a,b,shortDate(a)+' – '+shortDate(b)];
}
function _ncsMon(ym){try{return _fmtD(new Date(ym+'-15T12:00:00Z'),{month:'long',year:'numeric',timeZone:'UTC'});}catch(_){return ym;}}
// One read per stretch of dates, kept five minutes; done(): what to draw again when it lands.
function _ncsGet(a,b,done){
  const D=_ncs().d,k=a+'~'+b,x=D[k]||(D[k]={at:0});
  if(x.busy||Date.now()-x.at<(x.err?15000:300000))return x;
  x.busy=true;
  (async()=>{let r;try{r=await sb.rpc('staff_night_costs',{p_from:a,p_to:b});}catch(e){r={error:e};}
    x.busy=false;x.at=Date.now();x.err=r&&!r.error&&r.data&&r.data.ok?null:r&&r.error&&_rpcAbsent(r.error)?'absent':'err';if(!x.err)x.v=r.data;done();})();
  return x;
}
function _ncsErr(x){return x.err==='absent'?`<div class="tm-note">${esc(t('dbPending'))}</div>`:_loadErr(esc(t('errConnection')),_on('_ncsAgain'));}
function _ncsAgain(){_ncs().d={};_ncsPaint();_ncsMount();}
// A night's figures. cost: what is known to have been spent (null: nothing is); left: null when it cannot be said; why: the reason.
function _ncsOf(s,v){
  const id=s.id,costs=v.costs.filter(c=>c.s===id),crew=v.crew.find(c=>c.s===id)||null,held=_ncsDay(s)>=_qWindowCut();
  const money=held?_moneyIn([id]):null,riders=held?(_qBySession().get(id)||[]).filter(_isRide).length:null;
  const paid=!!crew&&(Number(crew.pay)>0||!crew.norate.length); // hours at no rate alone are not a cost of 0
  const cost=costs.length||paid?Math.round((costs.reduce((a,c)=>a+Number(c.a),0)+(crew?Number(crew.pay)||0:0))*100)/100:null;
  const why=!(_ncsKinds().length?costs.length:cost!=null)?'none':crew&&crew.norate.length?'rate':money==null?'old':'';
  return{s,id,costs,crew,money,riders,cost,why,left:why?null:Math.round((money-cost)*100)/100};
}
function _ncsWhy(n){return n.why==='none'?t('ncsNone')+(n.crew&&n.crew.norate.length?' · '+t('ncsNoRate').replace('{0}',()=>n.crew.norate.join(', ')):''):n.why==='rate'?t('ncsNoRate').replace('{0}',()=>n.crew.norate.join(', ')):n.why==='old'?t('n6sMoneyOldShort'):'';}
function _ncsAmt(v){return v==null?'—':`<bdi class="num">${v<0?'– ':''}${Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:2})}</bdi>`;}
function _ncsChips(n){
  const c=(l,v)=>`<span class="ncs-chip">${esc(l)} <b>${_ncsAmt(v)}</b></span>`;
  return n.costs.map(x=>c(x.k,Number(x.a))).join('')+(n.crew?`<span class="ncs-chip">${esc(t('ncsCrew'))} <b>${_ncsAmt(Number(n.crew.pay)>0||!n.crew.norate.length?Number(n.crew.pay)||0:null)}</b> ${esc(t('ncsFrom').replace('{0}',String(Number(n.crew.h)||0)))}</span>`:'');
}
function _ncsNights(a,b,v){
  const td=todayStr(),has=new Set([...v.costs,...v.crew].map(x=>x.s));
  return allSessions().filter(s=>{const d=_ncsDay(s);return s.status!=='deleted'&&!s.draft&&d>=a&&d<=b&&(d<=td||has.has(s.id))&&(!s.cancelled_at||has.has(s.id));})
    .sort((x,y)=>_ncsDay(y).localeCompare(_ncsDay(x))||_sessStart(y).localeCompare(_sessStart(x))).map(s=>_ncsOf(s,v));
}
// Several nights as one line: all the money, all the costs, and what was left of the nights whose costs are written.
function _ncsSum(l){
  const add=k=>Math.round(l.reduce((a,n)=>a+(Number(n[k])||0),0)*100)/100,ok=l.filter(n=>n.left!=null);
  return{n:l.length,ok:ok.length,riders:add('riders'),money:add('money'),cost:l.some(n=>n.cost!=null)?add('cost'):null,left:ok.length?add('left'):null};
}
function _ncsPaint(){
  const h=document.getElementById('an-nights-host');if(!h||S.anView!=='nights'||!isAdmin())return;
  const N=_ncs(),[a,b,name]=_ncsSpan(N.p,N.o),x=_ncsGet(a,b,_ncsPaint),pill=(k,v,l)=>`<button type="button" class="filter-pill${N[k]===v?' active':''}" aria-pressed="${N[k]===v}" data-on-click="${_on('_ncsPick',k,v)}">${esc(t(l))}</button>`;
  const last=_ncsAdd(a,-1)<_qWindowCut(),step=(d,ic,off)=>`<button type="button" class="btn-secondary ncs-step" aria-label="${esc(t(ic))}"${off?' disabled':''} data-on-click="${_on('_ncsStep',d)}">${d<0?'‹':'›'}</button>`;
  let body='';
  if(!x.v)body=x.err?_ncsErr(x):skeletonList();
  else if(!_ntLoaded().year)body=skeletonList(); // the bookings of the whole window first: a part of them is not a night's money
  else{
    const l=_ncsNights(a,b,x.v),T=_ncsSum(l),lo=x.v.loose||{};
    const fig=(k,v,sub,red)=>`<div class="ncs-fig"><span>${esc(t(k))}</span><strong${red?' class="ncs-neg"':''}>${_ncsAmt(v)}</strong>${sub?`<em>${esc(sub)}</em>`:''}</div>`;
    const cells=(n,nm,sub)=>`<span class="ncs-nm">${nm}${sub?`<small>${esc(sub)}</small>`:''}</span>${[['anRiders',n.riders==null?'—':`<bdi class="num">${n.riders}</bdi>`],['ssCMoney',_ncsAmt(n.money)],['ncsCosts',_ncsAmt(n.cost)],['ncsLeft',_ncsAmt(n.left),n.left<0]].map(([k,v,neg])=>`<span class="ncs-c${neg?' ncs-neg':''}"><i>${esc(t(k))}</i>${v}</span>`).join('')}`;
    const of=n=>n.ok===n.n?'':t('ncsOf').replace('{0}',n.ok).replace('{1}',n.n);
    let rows='';
    if(N.g==='nights')rows=l.map(n=>{const on=N.open===n.id;return`<div class="ncs-row${on?' on':''}"><button type="button" class="ncs-r" aria-expanded="${on}" data-on-click="${_on('_ncsTog',n.id)}">${cells(n,esc(_evName(n.s)),_coXDay(_ncsDay(n.s))+(_ncsWhy(n)?' · '+_ncsWhy(n):''))}</button>${on?`<div class="ncs-more">${_ncsChips(n)}<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_ncsOpen',n.id)}">${esc(t('ncsWrite'))}</button></div>`:''}</div>`;}).join('');
    else{
      const by=new Map();l.forEach(n=>{const k=N.g==='months'?_ncsDay(n.s).slice(0,7):_rideKind(n.s);(by.get(k)||by.set(k,[]).get(k)).push(n);});
      rows=[...by.entries()].map(([k,ns])=>[k,ns,_ncsSum(ns)]).sort((p,q)=>N.g==='months'?q[0].localeCompare(p[0]):(q[2].money-p[2].money)).map(([k,ns,n])=>`<div class="ncs-row"><div class="ncs-r">${cells(n,esc(N.g==='months'?_ncsMon(k):_own(SS_KIND_KEY,k)?_ssKindName(k):_evName(ns[0].s)),t('ncsNightsN').replace('{0}',n.n)+(of(n)?' · '+of(n):''))}</div></div>`).join('');
    }
    body=`<div class="ncs-figs">${fig('ssCMoney',T.money)}${fig('ncsCosts',T.cost)}${fig('ncsLeft',T.left,of(T),T.left<0)}</div>
      ${_ncsKinds().length?'':`<div class="tm-note ncs-ask">${esc(t('ncsNoKinds'))} <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_ncsName')}">${esc(t('ncsNameThem'))}</button></div>`}
      ${Number(lo.h)>0?`<div class="tm-note">${esc(t('ncsLoose').replace('{0}',String(Number(lo.h))).replace('{1}',_money(lo.pay,_NOISO)))}</div>`:''}
      ${l.length?`<div class="ncs-list"><div class="ncs-hd" aria-hidden="true"><span>${esc(t(N.g==='months'?'srrHMonth':N.g==='kinds'?'ncsKindH':'pfsStep1'))}</span>${['anRiders','ssCMoney','ncsCosts','ncsLeft'].map(k=>`<span>${esc(t(k))}</span>`).join('')}</div>${rows}</div>`:_emptyState(esc(t('ncsEmpty')))}`;
  }
  h.innerHTML=`<div class="analytics-section-title">${esc(t('ncsTitle'))}</div>
    <div class="ncs-bar"><div class="filter-row" role="group" aria-label="${esc(t('ncsPeriod'))}">${pill('p','week','acRxWeek')}${pill('p','month','acRxMonth')}${pill('p','year','acRxRamYear')}</div>
      <div class="ncs-when">${step(-1,'ciPrev',last)}<strong>${esc(name)}</strong>${step(1,'ciNext',N.o>=0)}</div>
      <div class="filter-row" role="group" aria-label="${esc(t('ncsTitle'))}">${pill('g','nights','ncsNights')}${pill('g','kinds','ncsKindsV')}${pill('g','months','ncsMonths')}</div></div>${body}`;
  _cssvApply(h);
}
function _ncsPick(k,v){const N=_ncs();N[k]=v;if(k==='p')N.o=0;N.open='';_ncsPaint();const b=[...document.querySelectorAll('#an-nights-host .filter-pill.active')][k==='p'?0:1];if(b)b.focus();}
function _ncsStep(d){const N=_ncs();N.o=Math.min(0,N.o+d);N.open='';_ncsPaint();const b=document.querySelectorAll('#an-nights-host .ncs-step');const x=d<0?b[0]:b[1];if(x&&!x.disabled)x.focus();}
function _ncsTog(id){const N=_ncs();N.open=N.open===id?'':id;_ncsPaint();const b=document.querySelector('#an-nights-host .ncs-row.on .ncs-r')||[...document.querySelectorAll('#an-nights-host .ncs-r')].find(x=>String(x.getAttribute('data-on-click')).includes(JSON.stringify(id).slice(1,-1)));if(b)b.focus({preventScroll:true});}
function _ncsName(){_n6tCmd('biz','costs','cost_kinds');}
// Sessions: the night's own Costs box (a host [data-ncs=<session id>], drawn for admins alone).
function _ncsMount(){
  if(!isAdmin())return;
  document.querySelectorAll('[data-ncs]').forEach(h=>{
    const s=_sessGet(h.getAttribute('data-ncs'));if(!s)return;
    const d=_ncsDay(s),x=_ncsGet(d,d,_ncsMount);if(x.err==='absent'){h.innerHTML='';return;}
    if(!x.v){h.innerHTML=x.err?_ncsErr(x):'';return;}
    const n=_ncsOf(s,x.v),past=d<=todayStr();
    h.innerHTML=`<div class="ncs-box" role="group" aria-label="${esc(t('ncsCosts'))}"><div class="ncs-box-h"><b>${esc(t('ncsCosts'))}</b>${n.cost!=null?`<strong>${_ncsAmt(n.cost)}</strong>`:''}${past&&n.left!=null?`<span class="ncs-box-l">${esc(t('ncsLeft'))} <strong${n.left<0?' class="ncs-neg"':''}>${_ncsAmt(n.left)}</strong></span>`:''}<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_ncsOpen',n.id)}">${esc(t('ncsWrite'))}</button></div>
      ${_ncsChips(n)?`<div class="ncs-more">${_ncsChips(n)}</div>`:''}${_ncsWhy(n)&&(past||n.why!=='none')?`<div class="set-hint">${esc(_ncsWhy(n))}</div>`:''}</div>`;
  });
}
// Writing a night's costs: one box a kind, crew pay beside them as it is worked out.
function _ncsOpen(id){
  const s=_sessGet(id);if(!s||!isAdmin())return;
  const d=_ncsDay(s),v=Object.entries(_ncs().d).filter(([k,x])=>{const[a,b]=k.split('~');return x.v&&d>=a&&d<=b;}).sort((a,b)=>b[1].at-a[1].at).map(x=>x[1].v)[0]||{costs:[],crew:[]},n=_ncsOf(s,v);
  const kinds=[...new Set([..._ncsKinds(),...n.costs.map(c=>c.k)])],was=kinds.map(k=>{const c=n.costs.find(x=>x.k===k);return c?Number(c.a):null;});
  S._ncsE={id,kinds,was,busy:false};
  _wsDlg(t('ncsCosts'),`${esc(_evName(s))} · ${esc(_coXDay(d))}`,
    (kinds.length?kinds.map((k,i)=>`<div class="form-group"><label for="ncs-in-${i}">${esc(k)} (SAR)</label><input id="ncs-in-${i}" type="text" data-num inputmode="decimal" min="0" max="1000000" step="0.01" maxlength="10" value="${was[i]==null?'':esc(String(was[i]))}"></div>`).join('')
      :`<p class="set-hint">${esc(t('ncsNoKinds'))}</p>`)
      +(n.crew?`<div class="ncs-more">${_ncsChips({costs:[],crew:n.crew})}</div>${n.crew.norate.length?`<div class="set-hint">${esc(t('ncsNoRate').replace('{0}',()=>n.crew.norate.join(', ')))}</div>`:''}`:''),
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${esc(t('cancelBtn'))}</button>${kinds.length?`<button type="button" class="btn-primary" id="ncs-save" data-on-click="${_on('_ncsSave')}">${esc(t('saveBtn'))}</button>`:`<button type="button" class="btn-primary" data-on-click="${_on('_ncsNameGo')}">${esc(t('ncsNameThem'))}</button>`}`);
}
function _ncsNameGo(){closeConfirm();_ncsName();}
async function _ncsSave(){
  const E=S._ncsE;if(!E||E.busy)return;_wsDlgErr('');
  const er=document.getElementById('ws-dlg-err'),out=[];if(er)er.textContent='';
  for(let i=0;i<E.kinds.length;i++){
    const raw=_asciiDigits(_wsVal('ncs-in-'+i)).replace(/,/g,''),n=raw===''?null:Number(raw);
    if(n!=null&&!(isFinite(n)&&n>=0&&n<=1000000)){if(er)er.textContent=E.kinds[i]+': '+t('bizRangeErr').replace('{0}',0).replace('{1}','1,000,000');const f=document.getElementById('ncs-in-'+i);if(f)f.focus();return;}
    if(n!==E.was[i])out.push([i,n]);
  }
  if(!out.length){closeConfirm();return;}
  const b=document.getElementById('ncs-save');E.busy=true;if(b)b.disabled=true;
  for(const[i,n]of out){
    let r;try{r=await sb.rpc('staff_night_cost_set',{p_session:E.id,p_kind:E.kinds[i],p_amount:n});}catch(e){r={error:e};}
    if(r&&r.error||!(r&&r.data&&r.data.ok)){E.busy=false;if(b)b.disabled=false;_ncs().d={};const m=r&&r.error?(_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error)):t('errSomethingWrong');if(S._ncsE===E&&er&&document.contains(er))er.textContent=m;else toast(m,'error');return;}
    E.was[i]=n; // written: a second try sends only what is left
  }
  _ncs().d={};if(S._ncsE===E){S._ncsE=null;closeConfirm();}
  toast(t('setSaved'),'success');_ncsPaint();_ncsMount();
}

// The rider leaderboard and the community statistics: Community's first two tabs, as Claude
// Design has them (#15). They sat in Analytics from 2026-09-22 to 2026-09-25. Every control
// on them repaints Community.
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
// Typing repaints the board's rows alone, as Accounts' search does (full review 2026-12-22, app69-6): the whole tab was
// built again on each pause, every booking counted up to three times for figures a search term does not change.
let _lbRowsFn=null;
function _lbRowsPaint(){const el=document.getElementById('lb-rows');if(el&&_lbRowsFn&&el.isConnected)el.innerHTML=_lbRowsFn();else renderCommunity();}
function _on__commBoard_1(event,el){S.lbSearch=el.value;_debRender('lb',_lbRowsPaint)}
function _on__commBoard_2(event,el){S._lbSearchFocused=true}
function _on__commBoard_3(event,el){S._lbSearchFocused=false}
function _commBoard(){
  const scope=S.lbScope,win=S.lbWindow,metric=S.lbMetric;
  const agg=_lbAgg(win,scope);
  const allAgg=win==='all'?agg:_lbAgg('all',scope);
  const mv=m=>metric==='duration'?m.duration:metric==='spent'?m.spent:m.count;
  const list=Object.values(agg).filter(m=>m.count>0).sort((a,b)=>mv(b)-mv(a)||b.count-a.count);
  let prevRank={};
  if(win!=='all'){
    // Day 1 before stepping back a month: from the 29th-31st, setMonth(-1) overflowed back into
    // THIS month (31 Oct -> "31 Sep" -> 1 Oct), and every arrow read "no change".
    const ref=_lbToday();if(win==='week')ref.setDate(ref.getDate()-7);else{ref.setDate(1);ref.setMonth(ref.getMonth()-1);}
    Object.values(_lbAgg(win,scope,ref)).sort((a,b)=>mv(b)-mv(a)||b.count-a.count).forEach((m,i)=>{prevRank[m.key]=i;}); // same order as the board itself, or ties read as moves
  }
  const medals=[]; // ranks render as plain numbers (1,2,3) with the top-3 highlighted in green
  const fmtVal=m=>metric==='duration'?fmtDur(m.duration):metric==='spent'?_money(m.spent,_NOISO):String(m.count);
  const valUnit=metric==='count'?(scope==='owner'?t('lbRidersBooked').toLowerCase():t('commRides')):'';
  function rowInner(m,i){
    const initials=(m.name||'?').split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase();
    const streak=_lbStreak((allAgg[m.key]||m).days); // the rider's real run, whatever window the board shows
    const tier=_riderTier(allAgg[m.key]?allAgg[m.key].count:m.count);
    let move='';
    if(win!=='all'){const pr=prevRank[m.key];
      if(pr===undefined)move=`<span class="cmy-lb-new">▲${t('lbNewLabel')}</span>`;
      else if(pr>i)move=`<span class="cmy-lb-up">▲${pr-i}</span>`;
      else if(pr<i)move=`<span class="cmy-lb-down">▼${i-pr}</span>`;
      else move=`<span class="cmy-lb-same">–</span>`;}
    return`<span class="${i<3?'cmy-lb-rank-top':'cmy-lb-rank'}">${medals[i]||(i+1)}</span>
      <span class="cmy-lb-av">${esc(initials)}</span>
      <div class="cmy-f1m0">
        <div class="cmy-lb-name">${esc(m.name)}</div>
        <div class="cmy-lb-tier">${tier}${streak>=2?` ·  ${t('lbStreakTip').replace('{0}',streak)}`:''}</div>
      </div>
      ${move?`<span class="cmy-lb-mv">${move}</span>`:''}
      <div class="cmy-lb-valw"><span class="cmy-lb-val">${fmtVal(m)}</span>${valUnit?`<div class="cmy-lb-unit">${valUnit}</div>`:''}</div>`;
  }
  const podium=list.slice(0,3).map((m,i)=>`<div class="${i===0?'cmy-lb-pod1':'cmy-lb-pod'}">${rowInner(m,i)}</div>`).join('');
  const rest=list.slice(3).map((m,i)=>`<div class="cmy-lb-row">${rowInner(m,i+3)}</div>`).join('');
  // Search filter (keeps each rider's real rank); falls back to podium+rest when there is no query
  const _lbRows=()=>{const _q=(S.lbSearch||'').trim().toLowerCase();
    return _q
    ?(()=>{const shown=list.map((m,i)=>({m,i})).filter(o=>_sxHit(o.m.name,_q));return shown.length?shown.map(o=>`<div class="cmy-lb-row">${rowInner(o.m,o.i)}</div>`).join(''):_emptyState(t('commNoMatch'));})()
    :(list.length?(podium+rest):_emptyState(t('commNoLeaders')));};
  _lbRowsFn=_lbRows;
  const _q=(S.lbSearch||'').trim().toLowerCase(),lb=_lbRows();
  const searchBox=(list.length>=6||_q)?`<div class="cmy-mb12"><input aria-label="${esc(t('commSearchPh'))}" id="lb-search" type="text" value="${esc(S.lbSearch||'')}" placeholder="${esc(t('commSearchPh'))}" data-on-input="${_on("_on__commBoard_1",_EV,_EL)}" data-on-focus="${_on("_on__commBoard_2",_EV,_EL)}" data-on-blur="${_on("_on__commBoard_3",_EV,_EL)}" class="cmy-lb-search"></div>`:'';
  // Stash top-10 (first names only, no PII) for the Share button
  S._lbShareTxt=list.length?`${t('commLeaderboard')} · ${({week:t('lbWindowWeek'),month:t('lbWindowMonth'),all:t('lbWindowAll')}[win]||'')}\n`+list.slice(0,10).map((m,i)=>`${i+1}. ${(m.name||'?').split(/\s+/)[0]} - ${fmtVal(m)}`).join('\n'):'';
  const pill=(stateKey,val,label)=>`<button type="button" class="filter-pill${S[stateKey]===val?' active':''}" aria-pressed="${(S[stateKey]===val)?'true':'false'}" data-on-click="${_on("setLb",stateKey,val)}">${label}</button>`;
  const metricPills=scope==='owner'
    ?[['count',t('lbRidersBooked')],['duration',t('lbMinutes')],['spent',t('lbSpent')]]
    :[['duration',t('lbMinutes')],['count',t('commRides')],['spent',t('lbSpent')]];
  // Branch filter: only when completed+paid rides span more than one branch
  const branchRow=''; // locations removed
  // Summary KPIs reflecting the current window/branch filter
  const kRiders=list.length;
  const kRides=list.reduce((s,m)=>s+(m.count||0),0);
  const kMin=list.reduce((s,m)=>s+(m.duration||0),0);
  const kAvg=kRiders?Math.round(kRides/kRiders*10)/10:0;
  const commKpis=`<div class="analytics-kpi-grid cmy-mb14">
    <div class="analytics-kpi-card"><div class="analytics-kpi-value cmy-c-green">${kRiders}</div><div class="analytics-kpi-label">${t('commStatRiders')}</div></div>
    <div class="analytics-kpi-card"><div class="analytics-kpi-value cmy-c-green">${kRides}</div><div class="analytics-kpi-label">${t('commStatRides')}</div></div>
    <div class="analytics-kpi-card"><div class="analytics-kpi-value cmy-c-blue">${fmtDur(kMin)}</div><div class="analytics-kpi-label">${t('commStatMinutes')}</div></div>
    <div class="analytics-kpi-card"><div class="analytics-kpi-value cmy-c-green">${kAvg||'—'}</div><div class="analytics-kpi-label">${t('commStatAvg')}</div></div>
  </div>`;
  // Upcoming rides: future-dated sessions, soonest first, with live spots-left
  const _today=_todayISO();
  const upcoming=(S.sessions||[]).filter(s=>s.status!=='deleted'&&String(s.session_date||s.id||'')>=_today)
    .sort((a,b)=>String(a.session_date||a.id).localeCompare(String(b.session_date||b.id))).slice(0,6);
  const upcomingHtml=upcoming.length?upcoming.map(s=>{
    const sl=spotsLeft(s.id);
    return`<div class="cmy-lb-row">
      <span class="${sl>0?'cmy-up-dot':'cmy-up-dot0'}"></span>
      <div class="cmy-f1m0">
        <div class="cmy-up-day">${esc(dayLabel(s.day)||'')}</div>
        <div class="cmy-up-date">${esc(shortDate(s.session_date||s.id)||'')}${_own(SESS_STATUS_KEY,s.status)?` · ${t(SESS_STATUS_KEY[s.status])}`:''}</div>
      </div>
      <div class="${sl>0?'cmy-up-left':'cmy-up-left0'}">${spotsLeftLabel(sl)}</div>
    </div>`;
  }).join(''):_emptyState(t('commNoEvents'));
  // Rider spotlight: #1 rider with all-time tier and progress toward the next tier
  const _tierProg=c=>{const ths=[[3,'tierRegular'],[10,'tierPro'],[25,'tierElite'],[50,'tierLegend']];let prev=0;for(const[th,k]of ths){if(c<th)return{th,prev,k,away:th-c};prev=th;}return null;};
  let spotlightHtml='';
  if(list.length&&!_q){
    const top=list[0];
    const topAll=allAgg[top.key]?allAgg[top.key].count:top.count;
    const tp=_tierProg(topAll);
    const tInit=(top.name||'?').split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase();
    const prog=tp?Math.max(5,Math.min(100,Math.round((topAll-tp.prev)/(tp.th-tp.prev)*100))):100;
    spotlightHtml=`<div class="form-section cmy-sp-card">
      <h2 class="form-title">${t('commSpotlight')}</h2>
      <div class="cmy-sp-row${tp?' cmy-mb12':''}">
        <span class="cmy-sp-av">${esc(tInit)}</span>
        <div class="cmy-f1m0">
          <div class="cmy-sp-name">${esc(top.name)}</div>
          <div class="cmy-sp-sub">${_riderTier(topAll)} · ${topAll} ${t('commRides')}</div>
        </div>
        <div class="cmy-valw"><span class="cmy-sp-val">${fmtVal(top)}</span></div>
      </div>
      ${tp?`<div class="cmy-sp-next">${t('commToNext').replace('{0}',tp.away).replace('{1}',t(tp.k))}</div>
        <div class="cmy-sp-track"><div class="cmy-sp-fill" data-cssv="${_cssv({'--cmy-w':prog+'%'})}"></div></div>`
      :`<div class="cmy-sp-max">${t('commMaxTier')}</div>`}
    </div>`;
  }
  // Milestone watch: riders within 2 rides of their next milestone (all-time counts)
  const _MILE=[3,10,25,50,100];
  const _nextMile=n=>_MILE.find(x=>x>n)||null;
  const _watch=Object.values(allAgg).map(m=>{const nm=_nextMile(m.count);return nm&&(nm-m.count)<=2?{m,next:nm,away:nm-m.count}:null;}).filter(Boolean).sort((a,b)=>a.away-b.away||b.m.count-a.m.count).slice(0,5);
  const milestoneHtml=_watch.length?`<div class="form-section cmy-mt0">
    <h2 class="form-title">${t('commMilestones')}</h2>
    <div class="cmy-ms-sub">${t('commMilestonesSub')}</div>
    ${_watch.map(o=>{const mi=(o.m.name||'?').split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase();return`<div class="cmy-ms-row">
      <span class="cmy-ms-av">${esc(mi)}</span>
      <div class="cmy-ms-name">${esc(o.m.name)}</div>
      <div class="cmy-valw"><span class="cmy-ms-away">${t('commMileAway').replace('{0}',o.away)}</span><div class="cmy-lb-unit">${o.next} ${t('commRides')}</div></div>
    </div>`;}).join('')}
  </div>`:'';
  const leaderboardView=`
    ${spotlightHtml}
    <div class="form-section cmy-mt0">
      <h2 class="form-title cmy-lb-title"><span>${t('commLeaderboard')}</span>${list.length?`<button data-on-click="${_on("shareLeaderboard")}" class="cmy-lb-share">${t('commShareBtn')}</button>`:''}</h2>
      <div class="filter-row cmy-mb6">${pill('lbScope','owner',t('lbScopeOwner'))}${pill('lbScope','rider',t('lbScopeRider'))}</div>
      <div class="cmy-lb-scope">${scope==='owner'?t('lbScopeOwnerSub'):t('lbScopeRiderSub')}</div>
      <div class="filter-row cmy-mb6">${pill('lbWindow','week',t('lbWindowWeek'))}${pill('lbWindow','month',t('lbWindowMonth'))}${pill('lbWindow','all',t('lbWindowAll'))}</div>
      <div class="filter-row cmy-lb-rankrow"><span class="cmy-lb-rankby">${t('lbRankByLabel')}</span>${metricPills.map(([v,l])=>pill('lbMetric',v,l)).join('')}</div>
      ${searchBox}
      <div id="lb-rows">${lb}</div>
    </div>`;
  const statsView=`
    ${commKpis}
    <div class="cmy-st-grid">
      <div class="cmy-st-col"><div class="form-section cmy-mt0"><h2 class="form-title">${t('commEvents')}</h2>${upcomingHtml}</div></div>
      <div class="cmy-st-col">${milestoneHtml||`<div class="form-section cmy-mt0"><h2 class="form-title">${t('commMilestones')}</h2><div class="empty-state">${t('commNoLeaders')}</div></div>`}</div>
    </div>`;
  return{leaderboardView,statsView};
}

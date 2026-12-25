function _renderPeople(){
  _stLoad('accounts');
  _n6pCsEnsure(); // the whole riding record, at most every ten minutes (PP02)
  const el=document.getElementById('tab-community');if(!el)return;
  const subs=['overview','summary','accounts','applications','learning',...(_deskTabOk('volunteers')?['volapps']:[]),'flagged','tags','badges','titles','activities','birthdays','mentors','wallets','referrals','activity','followups','atrisk','companies','nationalities','tidy','sugtags',...(isAdmin()?['duplicates']:[])];
  let sub=S.communityTab;if(sub==='summary')sub='overview'; // one page since the people round (item 11)
  if(!subs.includes(sub))sub='overview';
  S.communityTab=sub;
  const simple=_simpleOn();if(simple)sub='overview'; // the simple phone view: People is its find box alone (the full view keeps its own view)
  _pushNav(); // the address follows the view (its tabs)
  if(sub==='duplicates'&&!S._mgRows&&!S._mgBusy&&!S._mgErr)_mgLoad(); // the recent merges, once
  if(sub==='titles'||sub==='activities')_ttLoad();
  if(sub==='activities')_acLoad();
  if(sub==='accounts'||sub==='wallets')_cwLoad(sub==='wallets'&&Date.now()-_cwAt>3e4).catch(()=>{}); // who has money (2026-11-02); Wallets reads afresh when last read over 30 s ago, not on every repaint and keystroke (2026-11-10)
  if(sub==='referrals')_refRpLoad(); // the referrals report (2026-11-08), at most every two minutes
  if(sub==='accounts'||sub==='badges'||sub==='overview')_bdgLoad();
  if(sub==='accounts'||sub==='overview')_n6qCtLoad(); // who was messaged when (PP14) // the badges and who holds them, at most every five minutes
  if(sub==='accounts'||sub==='applications'||sub==='learning')_igLoad(); // the Instagram follower counts, likewise (the cards' chips too, 2026-10-09)
  // what waits on staff, for the overview's figures and the pills' counts: the requests and both lists of applications
  if(sub!=='flagged'&&!S._flags&&!S._flagsBusy&&!S._flagsErr)_loadFlags();
  if(!S._caApps&&!S._caBusy&&!S._caErr&&sub!=='applications')_caLoad();
  if(!S._laApps&&!S._laBusy&&!S._laErr&&sub!=='learning')_laLoad();
  // Applications opens on the list it was last on (community or learning to ride).
  const navBtn=(k,label)=>{const on=sub===k||(k==='applications'&&(sub==='learning'||sub==='volapps')),to=k==='applications'&&(S._appsKind==='learning'||S._appsKind==='volapps')?S._appsKind:k;return`<button type="button" class="filter-pill${on?' active':''}" aria-pressed="${on?'true':'false'}" data-on-click="${_on("setCommTab",to)}">${label}</button>`;};
  const n=_cnt; // Applications carries no count (the owner, 2026-11-06)
  const bdN=_bdRows(BD_TAG).rows.filter(r=>r.days===0).length,flN=Array.isArray(S._flags)?S._flags.filter(r=>r.status==='pending').length:0;
  // Five groups, not 13-14 pills in a row (staff round s10, item 35): the group's own views in a second row, each view at
  // its own path as before. A group opens on its first view. Referrals is part of Activity; the members' page
  // (acTab, once "Activities") no longer sits beside Activity. Overview is the first group: its second row is Overview and
  // Summary (/people/summary, the figures, s10 item 16), so Summary is in the nav once.
  const lbl={overview:t('commTabOverview'),accounts:t('pplAllAccts'),flagged:t('commTabFlagged')+n(flN),wallets:t('cwTabWallets'),applications:t('commTabApplications'),
    mentors:t('mtsTitle'),birthdays:t('commTabBirthdays')+(bdN?` <span class="bd-tab-n">${_artIcon('cake',14)}${bdN}</span>`:''),badges:t('mrBadgesTitle'),titles:t('ttTab'),activities:t('acTab'),companies:t('cochsTab'),
    activity:t('pplActLog'),referrals:t('commTabReferrals')+n((S._refHeld||[]).length),followups:t('afuTab')+n(_fupDue()),atrisk:t('arTab'),tags:t('pplAllTags'),sugtags:t('sgtTab'),tidy:t('ansTab'),duplicates:t('commTabDuplicates')+(isAdmin()?n(_dupGroups().length):''),nationalities:t('nnTab')+n(_nnFreshN())};
  const hide={wallets:!_cwOk(),referrals:!!S._refAhOff,duplicates:!isAdmin()},cur=sub==='learning'||sub==='volapps'?'applications':sub;
  const G=PPL_GROUPS.map(([g,k,vs])=>[g,k,vs.filter(v=>!hide[v])]).filter(g=>g[2].length),grp=G.find(g=>g[2].includes(cur));
  const nav=_pplGrpRow(grp&&grp[0]); // + the Community desk (2026-11-30); New nationalities is in Membership since then, its count on its own tab
  const subNav=grp&&grp[2].length>1?`<div class="filter-row cmy-nav ppl-sub" id="ppl-sub">${grp[2].map(v=>navBtn(v,lbl[v])).join('')}</div>`:'';
  const _ae=document.activeElement,_appF=_ae&&(_ae.id==='ca-q'||_ae.id==='la-q'||_ae.id==='mg-qa'||_ae.id==='mg-qb'||_ae.id==='tg-q'||_ae.id==='tt-q'||_ae.id==='natnew-q'||_ae.id==='cw-q'||_ae.id==='dc-q'||_ae.id==='sgt-q'||_ae.id==='ppl-q')?_ae.id:''; // a search in use
  // Applications and the rarely opened views are staff parts of their own (item 47): _pplPartHtml stands in until theirs has come
  const body=simple?'':sub==='overview'?_pplOverview():sub==='activity'?'<div id="cact-host"></div>':sub==='flagged'?_pplScopeBar()+_commFlagged():sub==='tags'?_pplPartHtml(_commTags()):sub==='titles'?_pplPartHtml(_commTitles()):sub==='activities'?_pplPartHtml(_commActivities())
    :sub==='applications'?_appsKinds(sub)+_pplPartHtml(_commApplications()):sub==='learning'?_appsKinds(sub)+_pplPartHtml(_learnApplications()):sub==='volapps'?_appsKinds(sub)+_pplPartHtml(_vaAppsView()):sub==='birthdays'?_pplPartHtml(_commBirthdays()):sub==='mentors'?_pplPartHtml(_commMentors()):sub==='duplicates'?_pplPartHtml(_commDuplicates()):sub==='wallets'?_commWallets():sub==='referrals'?_pplPartHtml(_refRpHtml()):sub==='followups'?_fupList():sub==='atrisk'?_arList():sub==='badges'?_pplPartHtml(_commBadges()):sub==='companies'?_pplPartHtml(_commCompanies()):sub==='nationalities'?_pplPartHtml(_pplNat()):sub==='tidy'?_pplPartHtml(_commTidy()):sub==='sugtags'?_pplPartHtml(_commSugTags()):_commAccounts();
  const view=simple||sub==='overview'?body:_pplView(sub,body);
  el.innerHTML=`
    <h1 class="page-title">${t('tabPeople')}</h1>
    ${sub==='accounts'?'':`<div class="ppl-find"><div class="search-wrap">${_artIcon('search',13)}<input id="ppl-q" type="search" class="search-input" autocomplete="off" aria-label="${esc(t('pplFind'))}" aria-controls="ppl-res" placeholder="${esc(t('pplFind'))}" value="${esc(S._pplQ||'')}" data-on-input="${_on("_pplFind",_P("value"))}" data-on-keydown="${_on("_n6qFindKey",_EV)}"></div><div id="ppl-res" class="ppl-res">${_pplFindRes()}</div></div>`}
    ${simple?'':`${nav}${subNav}
    ${sub==='overview'?_natNewBox():''}
    <div class="cmy-mt14">${view}</div>`}`;
  _pplTabLabelSync();
  if(S._n6pOpenAcct){const want=S._n6pOpenAcct,c=_custLiveRows(S.customers).find(x=>String(x.id).toLowerCase()===want);
    if(c){S._n6pOpenAcct=null;openAccountHistory(c.id);}else if(S.dataLoaded&&(S.customers||[]).length){S._n6pOpenAcct=null;toast(t('n6pNoAcct'),'info');}}
  if(sub==='overview'||sub==='nationalities')_figFit(el);
  _pplNavScroll(el); // phone: the group and the view picked are scrolled into their rows (item 12) // New nationalities' four figures too (ui30)
  if(sub==='activity'){const w=_pplPartHtml(renderCustActivity()),h=w&&document.getElementById('cact-host');if(h)h.innerHTML=w;} // it paints its own host; until its part has come, the loading line there
  // Re-focus whichever search box was active so typing is not interrupted by the re-render
  if(S._amFocused){const _si=document.getElementById('am-search');if(_si){_si.focus();const _v=_si.value;_si.value='';_si.value=_v;}}
  if(S._bdFocused){const _si=document.getElementById('bd-search');if(_si){_si.focus();const _v=_si.value;_si.value='';_si.value=_v;}}
  if(_appF){const _si=document.getElementById(_appF);if(_si){_si.focus();const _v=_si.value;_si.value='';_si.value=_v;}}
}
// People's rarely opened views are staff parts of their own (staff round s10, item 47: peopleapps and peoplemore,
// STAFF_PARTS in scripts/split-staff.mjs), fetched the first time one is opened. Until then a view's renderer is a
// stand-in that answers a promise, not its markup: a loading line takes its place and People paints again once the
// part is here - for the latest ask only, so the repaints while it comes give one paint. A part that did not come
// says so, with Try again (the stand-in asks for it afresh).
let _pplPartQ=null;
function _pplPartHtml(h){
  if(!h||typeof h.then!=='function')return h; // the part is here: the view's own markup
  const q=_pplPartQ=h.then(()=>{if(_pplPartQ!==q)return;_pplPartQ=null;if(_pplOpen())_renderPeople();},()=>{
    if(_pplPartQ!==q)return;_pplPartQ=null;
    const w=document.getElementById('ppl-part-wait');
    if(w)w.innerHTML=`<div class="mny-empty" role="alert">${esc(t('pplPartErr'))}</div><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("renderCommunity")}">${esc(t('retryBtn'))}</button>`;
  });
  return`<div id="ppl-part-wait">${skeletonList()}</div>`;
}
// ── One view shell for every People view (people round, 2026-12-17, item 19): a card, its title, a count chip where the
// list has a size, the view's buttons at the end of the head. The view's own markup goes in the body; a first card's own
// title inside it gives way to the shell's (styles: .ppl-vb). ──
const PPL_VT={accounts:'commTabAccounts',flagged:'commTabFlagged',wallets:'cwTabWallets',tidy:'ansTab',duplicates:'commTabDuplicates',applications:'caTitle',learning:'laTitle',volapps:'aprVolApps',
  mentors:'mtsTitle',badges:'mrBadgesTitle',titles:'ttTab',activities:'acTab',companies:'cochsTab',nationalities:'nnTab',birthdays:'commTabBirthdays',activity:'pplActLog',
  referrals:'commTabReferrals',followups:'afuTab',atrisk:'arTab',tags:'amTagsTitle',sugtags:'sgtTab'};
function _pplViewN(sub){
  try{
    if(sub==='accounts')return S._amShownCount||0;
    if(sub==='flagged')return Array.isArray(S._flags)?S._flags.filter(r=>r.status==='pending').length:null;
    if(sub==='tags')return _tagsShown().length;
    if(sub==='badges')return(S.badges||[]).filter(b=>!b.retired).length;
    if(sub==='duplicates')return isAdmin()?_dupGroups().length:null;
    if(sub==='nationalities')return _natNewRows().length;
    if(sub==='atrisk')return _arRows().length;
  }catch(_){}
  return null;
}
function _pplView(sub,body){
  const k=PPL_VT[sub];if(!k)return body;
  const title=t(sub==='accounts'&&_amScope()==='members'?'commTabMembers':k),n=_pplViewN(sub);
  const chip=n==null?'':`<span class="ppl-vn"${sub==='accounts'?' id="am-cust-count"':''}>${esc(String(n))}</span>`;
  const acts=sub==='accounts'?`<div class="cmy-am-acts ppl-va">${_amHeadActs()}</div>`:'';
  return`<section class="form-section cmy-mt0 ppl-view" data-ppl-view="${sub}"><div class="ppl-vh"><h2 class="form-title">${esc(title)}${chip}</h2>${acts}</div><div class="ppl-vb">${body}</div></section>`;
}
// The overviews' figures and short lists, in the Dashboard's tiles (dash-kpi / dash-row).
function _pplKpi(v,l,go){return`<button type="button" class="dash-kpi${v===0||v==='0'?' ppl-zero':''}"${go?` data-on-click="${_on(...go)}"`:' disabled'}><strong>${v==null?'…':esc(String(v))}</strong><span>${esc(l)}</span></button>`;}
// pre: main and small are markup already escaped (masked personal data) (bug hunt 2026-10-28)
function _pplRow(main,small,em,go,pre){const h=pre?(x=>x):esc;return`<button type="button" class="dash-row" data-on-click="${_on(...go)}"><span class="dash-row-main"><strong>${h(main)}</strong>${small?`<small>${h(small)}</small>`:''}</span>${em?`<em>${esc(em)}</em>`:''}</button>`;}
function _pplMauGo(mem){_n6pAmGo('amActive','mau',{amMember:mem});} // a Summary tile: Accounts (or Members), active in 30 days
// Active in the last 30 days: opened the booking app or the website, signed in, made a booking or had one (not cancelled)
// in those days, or rode (the whole record's last ride, staff_customer_stats).
function _pplMauHit(c,st){
  const since=_ksaDaysAgo(30),r=_lsOf(c.id);
  return !!(r&&((r.seen&&_ksaDayOf(r.seen)>=since)||(r.signin&&_ksaDayOf(r.signin)>=since)))||!!(st&&(st.active30||(st.lastRide&&st.lastRide>=since)));
}
function _pplDay(iso){const d=String(iso||'').slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(d)?shortDate(d):'';}
// sum: the Summary view (staff round s10): the figures and the stages, folded out of the overview, which opens on the find
// box and the lists of people that need staff.
// People's one overview (people round, 2026-12-17, item 11: Overview and Summary are one page): one row of five key
// figures and the stages under it (a zero dimmed), then the one to-do list (Needs you today) and the short lists.
function _pplOverview(){
  const cs=_custLiveRows(S.customers),at=c=>Date.parse(c.created_at||'')||0;
  const memCt=(S.customerTags||[]).filter(ct=>ct.tag_id===TAG_COMMUNITY&&_tagActive(ct));
  const bd=_bdRows(BD_TAG).rows;
  const fl=Array.isArray(S._flags)?S._flags.filter(r=>r.status==='pending'):null;
  // Monthly active (the user, 2026-11-23: "Monthly active users counter (For Members & For all accounts)"): opened the
  // booking app or the website in the last 30 days (customer_seen, _lsEnsure) - the Accounts filter Last opened: 30 days,
  // which a tile opens. "…" until the answer comes (it paints the Summary again), "—" on a database without it.
  // Since 2026-12-17 (people round, item 7: it read 0 while accounts had ridden that week) active also means signed in,
  // booked or rode in those 30 days (_pplMauHit): an opening alone missed every rider the desk books and every one the
  // stamp never reached. "…" until the openings come (or are known missing).
  _lsEnsure();
  const mst=_amStats(),mau=(S._lsMap||S._lsGone)?cs.filter(c=>_pplMauHit(c,mst[c.id]||_ACC_EMPTY)):null,mauNa=null;
  const kpis=[
    _pplKpi(cs.length,t('custKpiTotal'),['_pplGo','community','accounts']),
    _pplKpi(new Set(memCt.map(ct=>String(ct.customer_id))).size,t('custKpiMembers'),['_pplGo','community','members']),
    _pplKpi(mau?mau.length:mauNa,t('custKpiMau'),['_pplMauGo','']),
    _pplKpi(mau?mau.filter(c=>_hasTagNow(c.id,TAG_COMMUNITY)).length:mauNa,t('custKpiMauMem'),['_pplMauGo','yes']),
    _pplKpi(cs.filter(c=>{const d=_ksaDayOf(c.created_at);return !!d&&d>=_ksaDaysAgo(30);}).length,t('custKpiNew30'),['_n6pAmGo','amJoined','30']), // Saudi days, as the Accounts filter it opens counts (app71-7)
  ].join('');
  const newest=cs.slice().sort((a,b)=>at(b)-at(a)).slice(0,8).map(c=>_pplRow(c.name?esc(c.name):(_piiTxt('email',c.email,c.id)||'—'),c.email?_piiTxt('email',c.email,c.id):_piiTxt('phone',c.phone,c.id),_pplDay(c.created_at),['openAccountHistory',c.id],true)).join('')||_emptyState(t('amNoCustomers'),{icon:'people'});
  const byId=new Map(cs.map(c=>[String(c.id),c]));
  const flagRows=fl?(fl.slice(0,8).map(r=>{const c=byId.get(String(r.customer_id))||{};return _pplRow(c.name||'—',(Array.isArray(r.fields)?r.fields.length:0)?t('custFlagFields').replace('{0}',String(r.fields.length)):'',_pplDay(r.flagged_at),['_pplGo','community','flagged','pending']);}).join('')||_emptyState(t('flgEmpty'),{icon:'flag'})):S._flagsErr?_emptyState(t('flgLoadErr')):skeletonList();
  // Recently active (item 21, in the place of the Applications card that Needs you today repeated): the last to ride,
  // from the whole riding record (_amStOf), each with its stage.
  const recent=cs.map(c=>[c,_amStOf(c).lastRide||'']).filter(x=>x[1]).sort((a,b)=>b[1].localeCompare(a[1])).slice(0,8)
    .map(([c,l])=>_pplRow(c.name||'—',_n6pStageLbl(_n6pStage(c)),shortDate(String(l).slice(0,10)),['openAccountHistory',c.id])).join('')||_emptyState(t('pplNoRecent'),{icon:'bike'});
  const bds=bd.slice(0,6).map(r=>_pplRow(r.c.name||'—',_bdWhen(r.days),'',['_pplGo','community','birthdays'])).join('')||_emptyState(t('commNoBdays'),{icon:'cake'});
  return`<div class="dash-kpis ppl-kpis">${kpis}</div>
    <div class="dash-grid ppl-needs-grid">${_n6qNeedsHtml()}</div>
    <h2 class="form-title n6p-st-h">${t('n6pStages')}</h2><div class="dash-kpis n6p-st-kpis">${_n6pStageTiles(cs)}</div>
    <div class="n6p-st-views"><button type="button" class="btn-secondary" data-on-click="${_on('_n6pStageGo','lapsed',true)}">${t('n6pLapsedNews')}</button><button type="button" class="btn-secondary" data-on-click="${_on('_n6pStageGo','lapsing',true)}">${t('n6pLapsingNews')}</button></div>
    <div class="dash-grid">
      <div class="form-section dash-card"><h2 class="form-title">${t('pplRecent')}</h2>${recent}</div>
      <div class="form-section dash-card"><h2 class="form-title">${t('custKpiFlags')}</h2>${flagRows}</div>
      <div class="form-section dash-card"><h2 class="form-title">${t('custNewest')}</h2>${newest}</div>
      <div class="form-section dash-card"><h2 class="form-title">${t('commBdSoon')}</h2>${bds}</div>
      <div class="form-section dash-card"><h2 class="form-title">${t('dashQuick')}</h2><div class="dash-actions">
        <button type="button" class="btn-primary" data-on-click="${_on("showNewAcctModal")}">+ ${t('naBtn')}</button>
        <button type="button" class="btn-secondary" data-on-click="${_on("_commNewTag")}">+ ${t('amNewTag')}</button>
        <button type="button" class="btn-secondary" data-on-click="${_on("_pplGo","community","badges")}">${t('commGiveBadge')}</button>
        <button type="button" class="btn-secondary" data-on-click="${_on("_pplGo","community","members")}">${t('commTabMembers')}</button>
      </div></div>
    </div>`;
}

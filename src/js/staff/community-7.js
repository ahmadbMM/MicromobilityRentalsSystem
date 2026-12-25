function _bqLoad(){
  if(S._bq)return;
  S._bq={filter:_bqFilter,sort:_bqSort,main:_bqMain,spec:()=>[..._fS(S,'sfRole=all sfClub=all sfBt=all sfDon=all sfRw=all'),..._bqKeys().map(k=>({key:k,kind:'select',isOn:()=>!!(S.sfAm||{})[k],clear:()=>{delete S.sfAm[k];}}))],panel:_bqPanel,sorts:()=>_bqSorts().map(x=>[x[0],x[1]]),n:()=>_bqKeys().length+['sfBt','sfDon','sfRw','sfClub'].filter(k=>(S[k]||'all')!=='all').length};
  setTimeout(()=>{try{renderStaffQueue();}catch(_){}},0);
}
function _bqKeys(){const a=S.sfAm||{};return Object.keys(a).filter(k=>a[k]);}
function _bqBt(e){return S._bldBt?S._bldBt.get(e.customerId):undefined;}
// A donor's free ride code. Marked donated a moment ago, its row is not in S.promoCodes yet: it is theirs and unused.
function _bqRw(e){
  if(!e.donatedAt&&!(_bldVis(e)&&(e.status==='active'||e.status==='done')))return'none';
  const p=(S.promoCodes||[]).find(x=>x.blood_entry_id===e.id);
  return p&&Number(p.uses)>0?'used':'open';
}
// The reads Accounts makes when it opens, made here only once a pick needs them, and one repaint when they answer.
function _bqData(){
  const w=_bqKeys().join()+','+String(S.sfSort||''),ls=/amSignIn|amSeen|amSignedIn|bq:a(seen|signin|login)/.test(w),ig=/amIg|bq:aig/.test(w);
  if(ls){_siEnsure();_lsEnsure();}
  if(ig)_igLoad();
  if(/amVolH|bq:avolH/.test(w))_amVolLoad(); // volunteering hours: their answer draws this list again (_amVolLoad)
  const miss=()=>(ls&&!S._lsMap&&!S._lsGone)||(ig&&!S.igRows);
  if(miss()&&!S._bqW&&S._bqWd!==w){
    let n=0;S._bqWd=w;
    S._bqW=setInterval(()=>{if(miss()&&++n<30)return;clearInterval(S._bqW);S._bqW=0;try{renderStaffQueue();}catch(_){}},1000);
  }
}
function _bqFilter(rows){
  _bqData();
  let r=rows;
  if((S.sfBt||'all')!=='all')r=r.filter(e=>{if(_bldVis(e))return false;const b=_bqBt(e);return b===undefined||(S.sfBt==='unset'?!b:_btIs(b,S.sfBt));});
  if((S.sfDon||'all')!=='all')r=r.filter(e=>S.sfDon==='yes'?!!e.donatedAt:S.sfDon==='no'?!e.donatedAt:!e.donatedAt&&(e.status==='active'||e.status==='done'));
  if((S.sfRw||'all')!=='all')r=r.filter(e=>_bqRw(e)===S.sfRw);
  if((S.sfClub||'all')!=='all')r=r.filter(e=>{const v=e.bloodClub;return S.sfClub==='none'?v==='':S.sfClub==='wait'?v==null:'c:'+String(v||'').trim().toLowerCase()===S.sfClub;});
  const on=_bqKeys();
  if(!on.length)return r;
  const a=S.sfAm,tests=_bqAmDefs().filter(d=>on.includes(d[0])).map(d=>[d[3],a[d[0]]]);
  return r.filter(e=>{const c=e.customerId&&_custById(e.customerId);if(!c)return false;const st=_amStOf(c);return tests.every(([f,v])=>f(c,v,st));});
}
function _bqAmDefs(){return _amDefs(true).filter(d=>!BQ_AM_OFF.has(d[0]));}
function _bqSorts(){
  const cu=e=>e.customerId&&_custById(e.customerId);
  return[
    ['bq:role',t('bldColRole'),e=>_bldVis(e)?1:0,1],
    ['bq:club',t('bldClubCol'),e=>String(e.bloodClub||'').trim().toLowerCase()||null,1],
    ['bq:bt',t('btTitle'),e=>{if(_bldVis(e))return null;const b=_bqBt(e),i=BLOOD_TYPES.indexOf(b);return i>=0?i:b==='unknown'?8:null;},1],
    ['bq:don',t('bldColDonated'),e=>e.donatedAt||null,-1],
    ['bq:in',t('anFunnelCheckedIn'),e=>e.checkedInAt||null,-1],
    ['bq:rw',t('bqRw'),e=>({open:0,used:1})[_bqRw(e)]??null,1],
    ['bq:ph',t('repColPhone'),e=>String(e.phone||(cu(e)||{}).phone||'')||null,1], // the booking's own, else the account's (entryPhone() lives inside renderStaffQueue: this sort threw since 2026-11-05)
    ['bq:em',t('repColEmail'),e=>{const c=cu(e);return c&&_amTv(c.email)||null;},1],
    ..._amSorts().filter(d=>!BQ_SORT_OFF.has(d[0])).map(d=>['bq:a'+d[0],d[1],e=>{const c=cu(e);return c?d[2](c):null;},d[3]]),
  ];
}
// No value goes last whichever way round; equals keep the order the list came in.
function _bqSort(rows,dir){
  if(!/^bq:/.test(String(S.sfSort||'')))return rows;
  const d=_bqSorts().find(x=>x[0]===S.sfSort);if(!d)return rows;
  const key=new Map(rows.map(e=>[e,d[2](e)])),sign=dir*d[3];
  return rows.slice().sort((x,y)=>{
    const a=key.get(x),b=key.get(y),an=a==null||a==='',bn=b==null||b==='';
    if(an||bn)return an&&bn?0:an?1:-1;
    return(typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b)))*sign;
  });
}
function _bqAm(k,v){S.sfAm={...(S.sfAm||{}),[k]:v};S.sfLimit=150;renderStaffQueue();}
function _bqMain(){
  const all=[['all',t('filterAll')]];
  const clubs=[...new Map(getQueue().filter(e=>e.sessionId===S.sfSession&&e.bloodClub).map(e=>{const n=String(e.bloodClub).trim();return['c:'+n.toLowerCase(),n];})).entries()].sort((a,b)=>a[1].localeCompare(b[1]));
  return _fField(t('bldColRole'),_qSel('sfRole',t('bldColRole'),[...all,['donor',t('bldRoleDonor')],['visitor',t('bldColVisitor')]]))
    +_fField(t('bldClubCol'),_qSel('sfClub',t('bldClubCol'),[...all,['none',t('bldClubNoneVal')],['wait',t('bldClubWait')],...clubs]))
    +_fField(t('btTitle'),_qSel('sfBt',t('btTitle'),[...all,..._btFilterOpts(),['unknown',t('bldBtNotKnown')],['unset',t('acrGenderUnset')]]))
    +_fField(t('bldColDonated'),_qSel('sfDon',t('bldColDonated'),[...all,['yes',t('acrYes')],['wait',t('bqDonWait')],['no',t('acrNo')]]));
}
function _bqPanel(){
  if(!(S._fOpen||{}).q)return'<!---->'; // closed: the long list is not drawn, the Advanced button still shows
  if(!_bdgOk())Promise.resolve(_bdgLoad()).then(()=>{if(_bdgOk())renderStaffQueue();},()=>{});
  const a=S.sfAm||{},all=[['all',t('filterAll')]];
  return _fField(t('bqRw'),_qSel('sfRw',t('bqRw'),[...all,['open',t('bqRwOpen')],['used',t('bqRwUsed')],['none',t('bqRwNone')]]))
    +_bqAmDefs().map(([k,lbl,opts])=>{const on=_selOnce(a[k]||'');return _fField(esc(lbl),`<select class="filter-select" aria-label="${esc(lbl)}" data-on-change="${_on('_bqAm',k,_P('value'))}"><option value="">${esc(t('filterAll'))}</option>${opts.map(([v,l])=>`<option value="${esc(v)}"${on(v)?' selected':''}>${esc(l)}</option>`).join('')}</select>`);}).join('');
}
function _amOnN(){return AM_FKEYS.filter(k=>S[k]).length;} // Member is one of Accounts' filters since the people round (item 13): no switch above the list
function _amReset(){AM_FKEYS.forEach(k=>{S[k]='';});S.amShow=AM_PAGE;renderCommunity();} // Member too (people round, item 13: it is a filter now)
// The sorts: [value, label, the value sorted on (null = none, goes last), 1 ascending | -1 descending,
// how the row shows that value while it is the sort (none: the row shows nothing more)].
function _amSorts(){
  const n=v=>String(v),d=v=>shortDate(v),cnt=v=>String(v);
  return[
    ['',t('acrSortJoined'),c=>c.created_at||null,-1],
    ['old',t('apSortOld'),c=>c.created_at||null,1], // every row shows its Joined day (.am-joined), so no sort line
    ['volH',t('amSortVol'),c=>_amVolOf(c.id)||null,-1,[t('amfVolHours'),v=>String(v)]],
    ['az',t('apSortAZ'),c=>_amTv(c.name)||null,1],
    ['stage',t('n6pSortStage'),c=>N6P_STAGES.findIndex(x=>x[0]===_n6pStage(c)),1,[t('n6pStage'),v=>_n6pStageLbl((N6P_STAGES[v]||[])[0])]],
    ['za',t('apSortZA'),c=>_amTv(c.name)||null,-1],
    ['spentHi',t('spMost'),c=>_n6pSpentOf(c.id),-1],
    ['spentLo',t('spLeast'),c=>_n6pSpentOf(c.id),1],
    ['rides',t('acrSortRides'),c=>_amStOf(c).rides,-1,[t('acrColRides'),cnt]],
    ['ridesLo',t('amfSortRidesLo'),c=>_amStOf(c).rides,1,[t('acrColRides'),cnt]],
    ['bookings',t('amfSortBookings'),c=>_amStOf(c).bookings,-1,[t('acrColBookings'),cnt]],
    ['comm',t('amfSortComm'),c=>_amStOf(c).commRides,-1,[t('acrColCommRides'),cnt]],
    ['last',t('acrSortLast'),c=>_amStOf(c).lastRide||null,-1,[t('acrColLastRide'),d]],
    ['lastOld',t('amfSortLastOld'),c=>_amStOf(c).lastRide||null,1,[t('acrColLastRide'),d]],
    ['up',t('amfSortUp'),c=>_amStOf(c).upcoming||null,-1,[t('acrColPending'),cnt]],
    ['noshow',t('amfSortNoShow'),c=>_amStOf(c).noshows||null,-1,[t('statusNoshow'),cnt]],
    ['cancel',t('amfSortCancel'),c=>_amStOf(c).cancelled||null,-1,[t('statusCancelled'),cnt]],
    ['young',t('apSortYoung'),_accAge,1,[t('acrColAge'),n]],
    ['eld',t('apSortEld'),_accAge,-1,[t('acrColAge'),n]],
    ['bday',t('amfSortBday'),c=>{const b=_amBday(c);return b?b.days:null;},1,[t('bdColBirthday'),v=>v===0?t('bdKpiToday'):shortDate(_ksaDayOf(Date.now()+v*864e5))]],
    ['tall',t('apSortTall'),c=>Number(c.height)||null,-1,[t('heightLabel'),v=>v+' '+t('cmUnit')]],
    ['short',t('apSortShort'),c=>Number(c.height)||null,1,[t('heightLabel'),v=>v+' '+t('cmUnit')]],
    ['igHi',t('amfSortIgHi'),c=>_igNum(c.id),-1,[t('igTitle'),v=>_igFmt(v)]],
    ['igLo',t('amfSortIgLo'),c=>_igNum(c.id),1,[t('igTitle'),v=>_igFmt(v)]],
    ['igAvg',t('amfSortIgAvg'),c=>{const n=_igNum(c.id),a=_igAvg();return n!=null&&a&&a.avg>0?Math.round(n/a.avg*100):null;},-1,[t('amfIgVsAvg'),v=>v+'%']],
    ['igHandle',t('amfSortIgHandle'),c=>_igHandle(c).toLowerCase()||null,1,[t('socInstagram'),v=>'@'+v]],
    ['igNew',t('amfSortIgNew'),c=>{const r=_igRow(c);return r&&r.followers!=null&&r.counted_at||null;},-1,[t('amfIgCounted'),v=>shortDate(_ksaDayOf(v))]],
    ['igOld',t('amfSortIgOld'),c=>{const r=_igRow(c);return r&&r.followers!=null&&r.counted_at||null;},1,[t('amfIgCounted'),v=>shortDate(_ksaDayOf(v))]],
    ['minutes',t('amfSortMinutes'),c=>_amStOf(c).minutes||null,-1,[t('commStatMinutes'),cnt]],
    ...(_bdgOk()?[['badges',t('amfSortBadges'),c=>_amBadgeN(c)||null,-1,[t('mrBadgesTitle'),cnt]]]:[]),
    ...[['seen','amfSortSeen',-1],['seenOld','amfSortSeenOld',1],['signin','amfSortSignin',-1],['signinOld','amfSortSigninOld',1]].map(([v,lbl,dir])=>{
      const k=/^seen/.test(v)?'seen':'signin';return [v,t(lbl),c=>{const r=_lsOf(c.id);return r&&r[k]||null;},dir,[t(k==='seen'?'amfSeen':'amfSignedIn'),fmtStamp]];}),
    // Last login, the later of the two (the owner, 2026-10-23: "add a way to use it as a sort too").
    ['login',t('amfSortLogin'),c=>_lsLast(c.id),-1,[t('acrColLastLogin'),fmtStamp]],
    ['loginOld',t('amfSortLoginOld'),c=>_lsLast(c.id),1,[t('acrColLastLogin'),fmtStamp]],
    ['nat',t('amfSortNat'),c=>_amTv(c.nationality)?nationalityLabel(_amTv(c.nationality)):null,1,[t('nationalityLabel'),n]],
    ['city',t('amfSortCity'),c=>_amTv(c.city)||null,1,[t('cityLabel'),n]],
    ['country',t('amfSortCountry'),c=>_amTv(c.country)?nationalityLabel(_amTv(c.country)):null,1,[t('countryLabel'),n]],
  ];
}
function _amSortDef(){return _amSorts().find(x=>x[0]===(S.amSort||''))||null;}
function _amSortList(list){
  const d=_amSortDef();if(!d||!d[0])return list; // newest first is the order the list already holds
  return _amSortBy(list,d);
}
// One of _amSorts on any list of accounts (the account report's too): no value goes last, ties newest first.
function _amSortBy(list,d){
  const key=new Map(list.map(c=>[c,d[2](c)])),dir=d[3];
  const tie=(x,y)=>_cmpS(y.created_at||'',x.created_at||'');
  return list.slice().sort((x,y)=>{
    const a=key.get(x),b=key.get(y),an=a==null||a==='',bn=b==null||b==='';
    if(an||bn)return an&&bn?tie(x,y):an?1:-1;
    return(typeof a==='number'&&typeof b==='number'?a-b:String(a).localeCompare(String(b)))*dir||tie(x,y);
  });
}
// The sorted-on value as a line on the row, so the order can be read (money has its own line, _spLine).
function _amSortLine(c){
  const d=_amSortDef();if(!d||!d[4])return'';
  const v=d[2](c);if(v==null||v==='')return'';
  return`<div class="am-meta am-sortline">${esc(d[4][0])}: ${esc(d[4][1](v))}</div>`;
}
// A filter that takes several picks: a fold-out list of ticks, the picks kept as one comma-joined value.
// The panel repaints on every tick, so the fold stays open while staff are ticking (S._amMultiOpen).
function _amMulti(k,lbl,opts){
  const on=new Set(String(S[k]||'').split(',').filter(Boolean)),picked=opts.filter(o=>on.has(o[0])).map(o=>o[1]);
  // A div, not _fField's label: a label would tick its first box whenever the fold is opened.
  return`<div class="filter-field filter-field-wide"><span class="filter-field-lbl">${esc(lbl)}</span><details class="filter-multi"${S._amMultiOpen===k?' open':''}><summary class="filter-select" aria-label="${esc(lbl)}">${esc(picked.length?picked.join(', '):t('filterAll'))}</summary><div class="filter-multi-list">`
    +opts.map(([v,l])=>`<label class="filter-multi-opt"><input type="checkbox" value="${esc(v)}"${on.has(v)?' checked':''} data-on-change="${_on("_amMultiTick",k,v,_P("checked"))}"><span>${esc(l)}</span></label>`).join('')
    +'</div></details></div>';
}
function _amMultiTick(k,v,on){
  const s=new Set(String(S[k]||'').split(',').filter(Boolean));if(on)s.add(v);else s.delete(v);
  S._amMultiOpen=k;_amFilter(k,[...s].join(','));
}
function _amPanel(){
  const sel=(lbl,opts,val,h,all,cls)=>{const on=_selOnce(val);return _fField(esc(lbl),`<select class="filter-select${cls?' '+cls:''}" aria-label="${esc(lbl)}" data-on-change="${h}">${all?`<option value="">${esc(all)}</option>`:''}${opts.map(([v,l])=>`<option value="${esc(v)}"${on(v)?' selected':''}>${esc(l)}</option>`).join('')}</select>`);};
  const main=d=>AM_MAIN.includes(d[0])||d[0]==='amMember'; // Member: the first of the main filters (people round, item 13)
  const defs=_amDefs().slice().sort((a,b)=>(b[0]==='amMember')-(a[0]==='amMember')),one=l=>l.map(([k,lbl,opts,,multi])=>multi?_amMulti(k,lbl,opts):sel(lbl,opts,S[k]||'',_on("_amFilter",k,_P("value")),t('filterAll'),k==='amSpent'?'sp-filter':'')).join('');
  return[ // listToolbar's f
    sel(t('sortBy'),_amSorts(),S.amSort||'',_on("_amFilter","amSort",_P("value")),'','am-sort')
    +one(defs.filter(main))
    +(_amOnN()?`<button type="button" class="btn-sm btn-secondary am-reset" data-on-click="${_on("_amReset")}">${t('resetFiltersBtn')}</button>`:''),
    one(defs.filter(d=>!main(d))),defs.flatMap(d=>_fS(S,d[0],!main(d)))];
}

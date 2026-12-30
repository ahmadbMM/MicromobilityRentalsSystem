// One figure: title, the chart, and the table that carries its exact values (with a
// swatch per row for a donut, so identity never rides on colour alone).
// of: what a share is of, when it is not the items added up (the athletes, for customers in each sport).
function _accFigure(k,items,type,of){
  if(k==='growth'){ // a running total: its table is month / new / members, not a share of the whole
    const tb=`<table class="rp-figtable"><thead><tr><th>${t('acrGrowthMonth')}</th><th>${t('acrGrowthNew')}</th><th>${t('acrGrowthTotal')}</th></tr></thead><tbody>${items.map(x=>`<tr><td>${esc(x.label)}</td><td>${x.added?'+'+x.added:'0'}</td><td>${x.value}</td></tr>`).join('')}</tbody></table>`;
    const g=_accSvg(type,items);
    return `<section class="rp-fig"><h2>${esc(_accBdTitle(k))}</h2><div class="rp-figrow">${g?`<div class="rp-figsvg">${g}</div>`:''}<div class="rp-figtbl">${tb}</div></div></section>`;
  }
  const total=of||items.reduce((s,x)=>s+x.value,0)||1;
  const _sw=type==='donut'||type==='pie';
  // a swatch's colour is the slice's, set through the CSSOM (data-cssv) when the window opens
  const table=`<table class="rp-figtable"><thead><tr><th>${esc(_accBdTitle(k))}</th><th>#</th><th>${t('acrShare')}</th></tr></thead><tbody>${items.map((x,i)=>`<tr><td>${_sw?`<span class="rp-sw" data-cssv="${_cssv({'--rp-sw':_accHue(i)})}"></span>`:''}${esc(x.label)}</td><td>${x.value}</td><td>${Math.round(x.value/total*100)}%</td></tr>`).join('')}</tbody></table>`;
  const svg=_accSvg(type,items);
  return `<section class="rp-fig"><h2>${esc(_accBdTitle(k))}</h2><div class="rp-figrow">${svg?`<div class="rp-figsvg">${svg}</div>`:''}<div class="rp-figtbl">${table}</div></div></section>`;
}
function _accBdOn(o){return _ACC_BREAKDOWNS.filter(k=>o.chartsOn[k]&&(!_ACC_SP_BD.includes(k)||_acrSpOk()));}
function _accBdOf(k,rows){return k==='sports'?_acrSpAthletes(rows):k==='tags'?rows.length:0;} // tags: an account is counted once per tag it holds, so its share is of the listed accounts, as a sport's is of the athletes (full review 2026-12-22, app54-5)
function _accSelCols(){const o=_accOpts(),all=_accColsAll();const sel=all.filter(c=>o.cols[c.k]);return sel.length?sel:all.filter(c=>c.k==='name');}
// Every filter the builder offers, in the order the dialog shows them: the option it sets, its
// label and its choices as [value,label]. One list feeds the dialog, the printed filter line
// (which prints the label that was picked - it used to print the stored value: 'rode',
// '14no', 'house', a tag's id) and the check below that drops a saved pick nobody can see.
const _ACC_TYPES=['Road','Hybrid','Mountain','Kids','Road Carbon','Any','Own'];
function _accFilterDefs(){
  const distinct=k=>[...new Set(getCustomers().map(c=>String(c[k]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const all=['all',t('filterAll')],days=n=>[String(n),_tn('cntLastDays',n)];
  return [
    ['fTag',t('acrFilterTag'),[all,['any',t('acrTagAny')],['none',t('acrTagNone')],..._tagsShown().sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(tg=>[tg.id,_tgName(tg)])]],
    ['fGender',t('genderLabel'),[all,['male',t('genderMale')],['female',t('genderFemale')],['unset',t('acrGenderUnset')]]],
    ['fAge',t('acrFilterAge'),[all,['u18',t('acrAgeU18')],['18-29',t('acrAge1829')],['30-44',t('acrAge3044')],['45',t('acrAge45')]]],
    ['fCountry',t('countryLabel'),[all,..._saTwice(distinct('country')).map(x=>[x,nationalityLabel(x)])]],
    ['fNationality',t('nationalityLabel'),[all,['unset',t('acrGenderUnset')],..._saTwice(distinct('nationality')).map(x=>[x,nationalityLabel(x)])]],
    ['fNatFew',t('acrFilterNatFew'),[all,['accounts',t('acrAmongAcc')],['community',t('acrAmongComm')]]],
    ['fCity',t('cityLabel'),[all,...distinct('city').map(x=>[x,x])]],
    ['fType',t('bikeTypeLabel'),[all,..._ACC_TYPES.map(x=>[x,typeLabel(x)])]],
    ['fJoined',t('acrFilterJoined'),[all,days(7),days(30),days(90),days(365),['old',t('amfJoinedOld')]]],
    ['fRides',t('acrFilterRides'),[all,['rode',t('acrRodeAny')],['never',t('acrRodeNever')],['nobook',t('amfNeverBooked')],['1',t('amfRide1')],['2-4',t('amfRides24')],['5-9',t('amfRides59')],['5plus',t('acrRode5')],['10',t('amfRides10')]]],
    ['fSpent',t('spLbl'),[all,..._spOpts()]],
    ['fActive',t('acrFilterActive'),[all,days(90),days(365),['inactive',t('acrInactive')],['14',t('acrActive14Yes')],['14no',t('acrActive14No')],['30',t('acrActive30Yes')],['30no',t('acrActive30No')]]],
    ['fUpcoming',t('acrFilterUpcoming'),[all,['yes',t('acrHasUpcoming')],['no',t('acrNoUpcoming')]]],
    ['fPay',t('defaultPayLabel'),[all,['normal',t('acrPayNormal')],['house',t('acrPayHouse')]]],
    // 'yes' is the list a promotional broadcast may go to - nobody else may get one.
    ['fRideNews',t('rideNewsTitle'),[all,['yes',t('acrYes')],['no',t('acrNo')]]],
    ['fSportAns',t('spAnCompete'),[all,['yes',t('waYes')],['no',t('waNo')],['unset',t('spAnNotAnswered')]]],
    ['fSport',t('spTitle'),[all,..._acrSpAll()]],
    ['fSportN',t('acrColSportN'),[all,['1','1'],['2','2'],['3','3+']]],
    ..._accXDefs().map(([k,lbl,opts])=>['x_'+k,lbl,[all,...opts]]),
  ];
}
function _accSortOpts(){return [['name',t('acrSortName')],['joined',t('acrSortJoined')],['rides',t('acrSortRides')],['last',t('acrSortLast')],['spent',t('spMost')],['spentLo',t('spLeast')],['sportN',t('acrSortSports')],..._amSorts().filter(x=>!ACC_XSORT_SKIP.includes(x[0])).map(x=>['x_'+x[0],x[1]])];}
// Picks are saved per device. A saved pick that is no longer on offer - a tag since deleted,
// the only account from a city since edited - still filtered, while its select fell back to
// showing "All": the list read 0 with nothing on screen to say why, and picking "All" again
// fired no change. Such a pick goes back to "All" (the sort to its default). Not before the
// tags and accounts have loaded, or a pick that is merely not here YET would be thrown away.
function _accDropStale(o,defs){
  if(typeof _refsLoaded!=='undefined'&&!_refsLoaded)return;
  let drop=false;
  // a sport is on offer once the answers are read (_acrSpRead), not before
  defs.forEach(([k,,opts])=>{if(k==='fSport'&&!_acrSpOk())return;if(!opts.some(op=>op[0]===o[k])){o[k]='all';drop=true;}});
  if(!_accSortOpts().some(op=>op[0]===o.sort)){o.sort='name';drop=true;}
  if(drop)_accSave();
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_showAccountReportOptions_1(event,el){if(event.target===el)_closePrintOpts()}
function _on_showAccountReportOptions_2(event,el){_closePrintOpts();printAccountReport()}
function _on_showAccountReportOptions_3(event,el){_closePrintOpts();exportAccountsCsv()}
const ACC_MAIN=['fTag','fGender','fAge','fNationality'];
function showAccountReportOptions(){
  _lsEnsure();
  _acrSpLoad();
  const m=document.getElementById('print-opts-modal');
  const o=_accOpts();
  // Opening from a tag pill carries that pill into the builder, so the report matches the list.
  const _def=!!S._accDefEdit;
  if(!_def&&S.amTagFilter&&S._accSeedTag!==S.amTagFilter){o.fTag=S.amTagFilter;S._accSeedTag=S.amTagFilter;}
  const defs=_accFilterDefs(),fl=l=>l.map(([k,lbl,opts])=>fld(lbl,sel(k,o[k],opts,['_accSet',k,_P('value')],lbl))).join('');
  _accDropStale(o,defs);
  const chk=(on)=>on?_artIcon('boxOn',15):_artIcon('boxOff',15);
  const row=(kind,k,label)=>`<button type="button" data-rep="${kind}:${k}" aria-pressed="${o[kind][k]?'true':'false'}" data-on-click="${_on("_accToggle",kind,k)}" class="rpt-row-b">${chk(o[kind][k])}<span>${esc(label)}</span></button>`;
  const sel=(id,val,opts,onchg,lbl)=>{const on=_selOnce(val);return `<select class="filter-select rpt-w100" aria-label="${esc(lbl||id)}" data-on-change="${_on(...onchg)}">${opts.map(op=>`<option value="${esc(op[0])}"${on(op[0])?' selected':''}>${esc(op[1])}</option>`).join('')}</select>`;};
  const fld=(lbl,html)=>`<label class="rpt-fld">${esc(lbl)}${html}</label>`;
  const rows=_accRows();
  const _keep=m.querySelector('.modal-box');const _scroll=_keep?_keep.scrollTop:0; // a tap must not send the list back to the top
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_showAccountReportOptions_1",_EV,_EL)}">
    <div class="modal-box rpt-w640" role="dialog" aria-modal="true" aria-labelledby="dlgt-acrTitle">
      <div class="modal-title" id="dlgt-acrTitle">${t(_def?'acrEditDefTitle':'acrTitle')}</div>
      ${_rbBar('acc',{get:()=>_accOpts(),set:o=>{const m=_accMerge(o);if(S._accDefEdit){m.fTag=TAG_COMMUNITY;S._accDefEdit=m;}else{S._accOpts=m;_accSave();}showAccountReportOptions();},print:()=>{_openReport(_accReportHtml(),1200,800);},reopen:()=>showAccountReportOptions()})}
      <div class="rpt-sub">${t(_def?'acrEditDefSub':'acrSub')}</div>

      <div class="rpt-lbl4">${t('repOptCols')}</div>
      <div class="rpt-gridf2">
        ${_accColsAll().map(c=>row('cols',c.k,t(c.key))).join('')}
      </div>

      <div class="rpt-lbl4">${t('repOptSections')}</div>
      <div class="rpt-gridf2">
        ${_accSectsAll(o).map(c=>row('sections',c.k,t(c.key))).join('')}
      </div>
      ${[['natMissing','natMissingIn','acrNatMissingIn'],['natFew','natFewIn','acrNatFewIn']].map(([sk,k,lbl])=>`<div class="rpt-nat">
        <label for="acr-${sk}-in">${esc(t(lbl))}</label>
        <select id="acr-${sk}-in" class="filter-select rpt-auto" data-on-change="${_on("_accSetNatIn",k,_P("value"))}"${o.sections[sk]?'':' disabled'}>${_ACC_NAT_IN.map(([v,key])=>`<option value="${v}"${o[k]===v?' selected':''}>${esc(t(key))}</option>`).join('')}</select>
      </div>`).join('')}

      <div class="rpt-lbl2">${t('acrSectCharts')}</div>
      <div class="rpt-hint">${t('acrSectChartsHint')}</div>
      <div class="rpt-gridc">
        ${_ACC_BREAKDOWNS.map(k=>`<div class="rpt-crow">
          <button type="button" data-rep="chartsOn:${k}" aria-pressed="${o.chartsOn[k]?'true':'false'}" data-on-click="${_on("_accToggle","chartsOn",k)}" class="rpt-row-c">${chk(o.chartsOn[k])}<span class="rpt-ell">${esc(_accBdTitle(k))}</span></button>
          <select class="filter-select rpt-csel" aria-label="${esc(_accBdTitle(k))}" data-on-change="${_on("_accSetChart",k,_P("value"))}"${o.chartsOn[k]?'':' disabled'}>${_ACC_CHART_TYPES.map(([v,key])=>`<option value="${v}"${o.charts[k]===v?' selected':''}>${t(key)}</option>`).join('')}</select>
        </div>`).join('')}
      </div>
      <div class="rpt-nat">
        <label for="acr-nat-top">${esc(t('acrNatDepth'))}</label>
        <select id="acr-nat-top" class="filter-select rpt-auto" data-on-change="${_on("_accSetNatTop",_P("value"))}"${o.chartsOn.nationality?'':' disabled'}>${_ACC_NAT_TOPS.map(n=>`<option value="${n}"${Number(o.natTop)===n?' selected':''}>${esc(n?t('acrNatTop').replace('{0}',n):t('filterAll'))}</option>`).join('')}</select>
      </div>

      <div class="rpt-lbl6">${t('repOptFilters')}</div>
      <div class="rpt-gridf8">
        ${fl(defs.filter(d=>ACC_MAIN.includes(d[0])))}
        ${fld(t('acrSortLabel'),sel('sort',o.sort,_accSortOpts(),['_accSet','sort',_P('value')],t('acrSortLabel')))}
      </div>
      ${_fAdv('acr',fl(defs.filter(d=>!ACC_MAIN.includes(d[0]))),'rpt-gridf8',defs.filter(d=>!ACC_MAIN.includes(d[0])).flatMap(d=>_fS(o,d[0])))}
      <div id="acr-count" class="rpt-count">${t('acrOnList')}: <span class="rpt-c-text">${rows.length}</span> / ${getCustomers().length}${_acrSpBad(o)?` <span role="alert">· ${esc(t('spAnErr'))}</span>`:''}</div>
      <div id="acr-ig" class="rpt-count" role="status">${_igLineHtml(_igTotal(rows.map(r=>r.c.id)))}</div>

      ${_def?`<div class="rpt-acts">
        <button class="btn-primary rpt-w100" data-on-click="${_on("_accSaveDefault")}">${t('acrSaveDefBtn')}</button>
        <div class="rpt-pair">
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_accReset")}">${t('repOptReset')}</button>
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_closePrintOpts")}">${t('cancelBtn')}</button>
        </div>
      </div>`:`<div class="rpt-acts">
        <button class="btn-primary rpt-w100" data-on-click="${_on("_on_showAccountReportOptions_2",_EV,_EL)}">${ICON_PRINT} ${t('expPdf')}</button>
        <button class="btn-secondary rpt-w100" data-on-click="${_on("_on_showAccountReportOptions_3",_EV,_EL)}">${ICON_EXPORT} ${t('expExcel')}</button>
        <button class="btn-secondary rpt-w100" id="acr-seg" data-on-click="${_on("_segFromReport")}"${rows.length?'':' disabled'}>${esc(t('segActBtn').replace('{0}',String(rows.length)))}</button>
        <div class="rpt-pair">
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_accReset")}">${t('repOptReset')}</button>
          <button class="btn-secondary rpt-flex1" data-on-click="${_on("_closePrintOpts")}">${t('cancelBtn')}</button>
        </div>
        ${isAdmin()?`<button class="btn-secondary rpt-w100" data-on-click="${_on("_accSaveDefault")}">${t('acrSaveDefault')}</button>
        <button class="btn-secondary rpt-w100" data-on-click="${_on("_accEditDefault")}">${t('acrEditDefault')}</button>
        <div class="rpt-hint">${t('acrDefaultHint')}</div>`:''}
      </div>`}
    </div>
  </div>`;
  if(_scroll){const _b=m.querySelector('.modal-box');if(_b)_b.scrollTop=_scroll;}
  _igForReport(()=>_accIgPaint());
  _n6pCsEnsure(); // every account's whole riding record (staff_customer_stats), at most every ten minutes
}
// The two nationality sections as parts, for the sheet and the file alike: each section a title, the
// note on what was counted, and its lists - names for what we don't have, and who they are for the 1 or 2s.
// A nationality we have customers from but no member yet lists those accounts under it, by name, with
// their phone (the owner, 2026-10-11: "put the options as nationalities under them as a list there are
// the accounts that have this nationality").
function _accNatParts(o){
  if(!o.sections.natMissing&&!o.sections.natFew)return [];
  const tally=_accNatTallyNow(); // afresh, as printed (the People paints keep the kept one)
  const among=k=>_ACC_NAT_IN.some(([x])=>x===o[k])?o[k]:'both';
  const note=_tnk('acrNatNote',tally.total).replace('{0}',tally.total)+(tally.blank?' '+t('acrNatBlank').replace('{0}',tally.blank):'');
  const out=[];
  if(o.sections.natMissing){
    const m=_accNatMissing(tally),mi=among('natMissingIn'),names=list=>list.map(nat=>({nat}));
    const byName=(a,b)=>String(a.name||'').localeCompare(String(b.name||''));
    const withAccts=list=>list.map(nat=>{const p=(tally.acc.get(nat)||[]).slice().sort(byName);return p.length?{nat,n:p.length,people:p}:{nat};});
    out.push({title:t('acrSectNatMissing'),note,lists:mi==='accounts'?[{title:t('acrNatNoAcc'),items:names(m.noAcc)}]
      :mi==='community'?[{title:t('acrNatNoComm'),note:t('acrNatAccNoCommNote'),items:withAccts(m.noComm)}]
      :[{title:t('acrNatNoOne'),items:names(m.noAcc)},{title:t('acrNatAccNoComm'),note:t('acrNatAccNoCommNote'),items:withAccts(m.accNoComm)}]});
  }
  if(o.sections.natFew){
    const fi=among('natFewIn');
    out.push({title:t('acrSectNatFew'),note,tables:[
      ...(fi!=='community'?[{title:t('acrNatFewAcc'),rows:_accNatFew(tally.acc)}]:[]),
      ...(fi!=='accounts'?[{title:t('acrNatFewComm'),rows:_accNatFew(tally.comm)}]:[])]});
  }
  return out;
}
// One heading in bold with its count, and the accounts under it by name with their phone: a nationality's
// and a sport's.
function _rpPplLi(label,people){return`<li class="rp-natgrp"><b>${esc(label)}</b> <span class="rp-c888">${people.length}</span><ul class="rp-natppl">${people.map(c=>`<li>${esc(c.name||'—')}${c.phone?` <span class="rp-c888">${esc(c.phone)}</span>`:''}</li>`).join('')}</ul></li>`;}
function _accNatHtml(o){
  const h3=(title,n)=>`<h3 class="rp-nath">${esc(title)}<span class="rp-h2n">${n}</span></h3>`;
  return _accNatParts(o).map(sec=>`<h2>${esc(sec.title)}</h2><div class="rp-natnote">${esc(sec.note)}</div>
    ${(sec.lists||[]).map(l=>`${h3(l.title,l.items.length)}${l.note?`<div class="rp-natnote">${esc(l.note)}</div>`:''}
      ${l.items.length?`<ul class="rp-natlist${l.items.some(x=>x.people)?' rp-natppl-list':''}">${l.items.map(x=>x.people?_rpPplLi(nationalityLabel(x.nat),x.people):`<li>${esc(nationalityLabel(x.nat))}${x.n!=null?` <span class="rp-c888">${x.n}</span>`:''}</li>`).join('')}</ul>`:'<div class="rp-none">—</div>'}`).join('')}
    ${(sec.tables||[]).map(tb=>`${h3(tb.title,tb.rows.length)}
      <table><thead><tr><th>${t('nationalityLabel')}</th><th>#</th><th>${t('acrNatWho')}</th></tr></thead><tbody>${tb.rows.map(r=>`<tr><td class="rp-name">${esc(nationalityLabel(r.nat))}</td><td>${r.people.length}</td><td>${esc(r.people.map(c=>c.name||'—').join(', '))}</td></tr>`).join('')
        ||'<tr><td colspan="3" class="rp-empty">—</td></tr>'}</tbody></table>`).join('')}`).join('');
}
function _accNatCsv(o){
  return _accNatParts(o).flatMap(sec=>[[],[sec.title],[sec.note],
    ...(sec.lists||[]).flatMap(l=>[[],[l.title,l.items.length],...(l.note?[[l.note]]:[]),...l.items.flatMap(x=>[x.n!=null?[nationalityLabel(x.nat),x.n]:[nationalityLabel(x.nat)],...(x.people||[]).map(c=>['',c.name||'',c.phone||''])])]),
    ...(sec.tables||[]).flatMap(tb=>[[],[tb.title,tb.rows.length],[t('nationalityLabel'),'#',t('acrNatWho')],...tb.rows.map(r=>[nationalityLabel(r.nat),r.people.length,r.people.map(c=>c.name||'').join(', ')])])]);
}
// The printed document, as a string, so the same HTML can be tested without a popup.
function _accReportHtml(title){
  title=title||t('acrTitle');
  const o=_accOpts();
  const rows=_accRows();
  const cols=_accSelCols();
  const tm=_tagsById();
  const yearAgo=_ksaDaysAgo(365); // a KSA day, like the session dates in lastRide
  const nRides=rows.reduce((s,r)=>s+r.st.rides,0);
  const nActive=rows.filter(r=>r.st.lastRide&&r.st.lastRide>=yearAgo).length;
  const nActive14=rows.filter(r=>r.st.active14).length;
  const nActive30=rows.filter(r=>r.st.active30).length;
  const head=cols.map(c=>`<th>${esc(t(c.key))}</th>`).join(''); // a tag staff made brings its own name as the heading
  const _socCol=k=>SOCIAL_NETS.some(n=>n[0]===k);
  const body=rows.map(r=>`<tr>${cols.map(c=>`<td${c.k==='name'?' class="rp-name"':''}>${_socCol(c.k)&&r.cells[c.k]?`<a href="${_socUrl(c.k,r.cells[c.k])}" target="_blank" rel="noopener noreferrer">${esc(r.cells[c.k])}</a>`:(esc(r.cells[c.k])||'—')}</td>`).join('')}</tr>`).join('')
    ||`<tr><td colspan="${cols.length}" class="rp-empty">—</td></tr>`;
  // Tag breakdown: holders overall, and how many of them are on this list.
  const onList=new Set(rows.map(r=>r.c.id));
  const _lv=new Map(); // tag id -> [holders, holders on this list], in one pass over the tags given
  (S.customerTags||[]).forEach(ct=>{if(!_tagActive(ct))return;const a=_lv.get(ct.tag_id)||[0,0];a[0]++;if(onList.has(ct.customer_id))a[1]++;_lv.set(ct.tag_id,a);});
  const tagRows=_tagsShown().filter(tg=>_tgShow(tg,'rep')).sort((a,b)=>String(a.name).localeCompare(String(b.name))).map(tg=>{
    const a=_lv.get(tg.id)||[0,0];
    return `<tr><td class="rp-name">${esc(_tgName(tg))}</td><td>${a[0]}</td><td>${a[1]}</td></tr>`;
  }).join('');
  void tm;
  // Each active filter as "Label: the choice's label" - the same words the dialog shows.
  const filterLine=_accFilterDefs().filter(([k])=>o[k]!=='all').map(([k,lbl,opts])=>{const op=opts.find(x=>x[0]===o[k]);return op?lbl+': '+op[1]:'';}).filter(Boolean).join(' · ');
  // How many different nationalities the list holds - the spread, not the shape of it.
  // Blanks are not a nationality and are not counted.
  const nNats=_accNatCount(rows);
  // Each tile's share of the whole (the owner, 2026-10-23) is gone from every tile but "Rode this year" (the
  // user, 2026-11-12: "remove the percentages from accounts tile rides completed tiles active last 14 days and
  // 30 days nationalities insta followers avg insta followers compete in a sport answered and not answered
  // yet"). That one share stays: on a community report (the Community tag picked, as the Print default always
  // is) against every community member, on any other against every customer.
  const comm=o.fTag===TAG_COMMUNITY;
  const base=comm?getCustomers().filter(c=>_hasTagNow(c.id,TAG_COMMUNITY)):getCustomers();
  const bst=_accStatsM(),bs=c=>bst[c.id]||_ACC_EMPTY;
  const pctTxt=(n,of)=>{const p=n/of*100;return(p>0&&p<1?'<1':String(Math.round(p)))+'%';};
  const pct=(n,of)=>of?_tnk(comm?'acrPctComm':'acrPctAll',of,1).replace('{0}',pctTxt(n,of)).replace('{1}',String(of)):'';
  // The list's completed rides as a share of every ride the whole customer database completed, whatever the
  // list is (the user, 2026-11-12: "add a new tile called percentage of rides completed out of the whole
  // customer database"): a community report's 41% means community members rode 41% of all rides.
  const allRides=getCustomers().reduce((s,c)=>s+bs(c).rides,0);
  const tiles=[];
  if(o.sections.summary)tiles.push([rows.length,t('acrStatAccounts'),' dark',''],[nRides,t('acrStatRides'),'',''],
    [allRides?pctTxt(nRides,allRides):'—',t('acrStatRidesShare'),'',''],
    [nActive,t('acrStatActive'),'',pct(nActive,base.length)],[nActive14,t('acrStatActive14'),'',''],[nActive30,t('acrStatActive30'),'','']);
  if(o.sections.natCount)tiles.push([nNats,t('acrStatNats'),o.sections.summary?'':' dark','']);
  if(o.sections.ig||o.sections.igAvg)_igTiles(_igTotal(rows.map(r=>r.c.id)),o.sections).forEach(([n,l])=>tiles.push([n,l,tiles.length?'':' dark','']));
  if(o.sections.sports&&_acrSpOk()){const a=_acrSpSum(rows.map(r=>r.c));
    tiles.push([a.sports,t('spAnInUse'),tiles.length?'':' dark',''],[a.yes,t('spAnCompete'),'',''],
      [a.answered,t('spAnAnswered'),'',''],[a.not,t('spAnNotYet'),'','']);}
  const html=`
    ${tiles.length?`<div class="totals">${tiles.map(([n,lbl,cls,pc])=>`<div class="total-item${cls}"><span class="total-num">${esc(n)}</span><span class="total-lbl">${esc(lbl)}</span>${pc?`<span class="total-pct">${esc(pc)}</span>`:''}</div>`).join('')}</div>`:''}
    ${filterLine?`<div class="rp-filter">${esc(filterLine)}</div>`:''}
    ${o.sections.sneeds&&(S.tags||[]).some(x=>x.id===TAG_SN)?_accSnHtml(rows):''}
    ${o.sections.infl&&_infOn()?_accSnHtml(rows,_infCid,'infLabel'):''}
    ${o.sections.fblog&&_foodOn()?_accSnHtml(rows,_foodCid,'foodLabel'):''}
    ${o.sections.fwork&&_fwkOn()?_accSnHtml(rows,_fwkCid,'fwkLabel'):''}
    ${(_proSync(),PRO_TAGS).map(p=>(o.sections[p.rk]??p.cx)&&_proOn(p)&&_proShow(p,'rep')?_accSnHtml(rows,cid=>_proCid(p,cid),p.key)+(p.cos?_proCoRepHtml(p,rows):''):'').join('')}
    ${_accBdOn(o).map(k=>{const items=_accBreakdown(k,rows,o);return items.length?_accFigure(k,items,o.charts[k],_accBdOf(k,rows)):'';}).join('')}
    ${o.sections.sportWho&&_acrSpOk()?_acrSpWhoHtml(rows):''}
    ${o.sections.sportList&&_acrSpOk()?_acrSpListHtml(rows):''}
    ${_accNatHtml(o)}
    <h2>${t('amCustomersTitle')} · ${rows.length}</h2>
    <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
    ${(o.sections.tags&&tagRows)?`<h2>${t('acrSectTags')}</h2>
    <table><thead><tr><th>${t('acrFilterTag')}</th><th>${t('acrHolders')}</th><th>${t('acrOnList')}</th></tr></thead><tbody>${tagRows}</tbody></table>`:''}`;
  return _reportShell({rid:'acc',kind:title,title,docTitle:title,body:html,maxWidth:'1100px'});
}
// Every account's details on paper: the same gate as the file below (2026-10-05) - admins only, with
// the operator's PIN - since the printed report carries the same names, phones and emails.
async function printAccountReport(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  if(!S._n6pCs)await _n6pCsEnsure(true); // the lifetime figures, before anything is counted
  if(!_acrCsReady(_accOpts()))return;
  if(!await _acrSpReady(_accOpts()))return;
  const n=_accRows().length; // every account read once here, not once more for the log line
  if(!n){toast(t('toastNoExport'),'warning');return;}
  if(!await _pinApprove(t('acrTitle'))||!await _reauth())return;
  // the keypad's tap may no longer count as the one that opens a window: say so, the PIN holds for the next tap
  if(!_openReport(_accReportHtml(),1200,800)){toast(t('repPopupBlocked'),'info');return;}
  logAction(_lgw(()=>t('logPrintedReport')));_piiExport(t('acrTitle'),n,_piiCols(_accSelCols().map(c=>t(c.key))),'print');
}
// Every account's details in one file: admins only, with the operator's PIN (2026-10-04 audit).
async function exportAccountsCsv(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;} // admins, and the accounts Team lets export (2026-10-09)
  if(!S._n6pCs)await _n6pCsEnsure(true); // the lifetime figures, before anything is counted
  if(!_acrCsReady(_accOpts()))return;
  if(!await _acrSpReady(_accOpts()))return;
  const rows=_accRows();
  if(!rows.length){toast(t('toastNoExport'),'warning');return;}
  if(!await _pinApprove(t('acrTitle'))||!await _reauth())return;
  const cols=_accSelCols();
  const o=_accOpts();
  // the chosen summaries follow the accounts as blocks: title row, then label / count / share
  const blocks=_accBdOn(o).flatMap(k=>{const items=_accBreakdown(k,rows,o);if(!items.length)return[];
    if(k==='growth')return[[],[_accBdTitle(k)],[t('acrGrowthMonth'),t('acrGrowthNew'),t('acrGrowthTotal')],...items.map(x=>[x.label,x.added,x.value])];
    const total=_accBdOf(k,rows)||items.reduce((s,x)=>s+x.value,0)||1;
    return[[],[_accBdTitle(k),'#',t('acrShare')],...items.map(x=>[x.label,x.value,Math.round(x.value/total*100)+'%'])];});
  if(o.sections.natCount)blocks.push([],[t('acrStatNats'),_accNatCount(rows)]);
  blocks.push(..._igCsvRows(_igTotal(rows.map(r=>r.c.id)),o.sections));
  blocks.push(..._accNatCsv(o));
  if(o.sections.sneeds&&(S.tags||[]).some(x=>x.id===TAG_SN))blocks.push(..._accSnCsv(rows));
  if(o.sections.infl&&_infOn())blocks.push(..._accSnCsv(rows,_infCid,'infLabel'));
  if(o.sections.fblog&&_foodOn())blocks.push(..._accSnCsv(rows,_foodCid,'foodLabel'));
  if(o.sections.fwork&&_fwkOn())blocks.push(..._accSnCsv(rows,_fwkCid,'fwkLabel'));
  _proSync();PRO_TAGS.forEach(p=>{if((o.sections[p.rk]??p.cx)&&_proOn(p)&&_proShow(p,'rep'))blocks.push(..._accSnCsv(rows,cid=>_proCid(p,cid),p.key),...(p.cos?_proCoRepCsv(p,rows):[]));});
  if(_acrSpOk())blocks.push(..._acrSpCsv(o,rows));
  _downloadCsv(`accounts_${todayStr()}.csv`,[cols.map(c=>t(c.key)),...rows.map(r=>cols.map(c=>r.cells[c.k])),...blocks],t('acrTitle'),rows.length);
}

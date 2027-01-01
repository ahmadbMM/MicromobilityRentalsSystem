function _bdAgo(days){return days===1?t('bdYesterday'):_tn('cntDaysAgo',days);}
// The earliest ride each member has booked from today on, one pass over the queue.
function _bdNextRides(today){
  const m=new Map();
  getQueue().forEach(e=>{
    if(!e.customerId||!['waiting','waitlist','active'].includes(e.status))return;
    const d=String(e.sessionDate||'');if(!d||d<today)return;
    const k=String(e.customerId),cur=m.get(k);if(!cur||d<cur)m.set(k,d);
  });
  return m;
}
function _bdWishHtml(c,y){
  const w=_bdWished(c.id,y),ok=!!_waDigits(_waNum(c)); // the number the link opens (_bdWaUrl): a member with a WhatsApp number of their own and no mobile was offered no button
  const wa=ok
    ?`<a class="bd-wa" href="${esc(_bdWaUrl(c))}" target="_blank" rel="noopener" data-wa-t="bd_wish" data-wa-c="${esc(c.id)}" data-on-click="${_on("_bdWaClick",c.id,y)}" title="${esc(t('bdWishWa'))}" aria-label="${esc(t('bdWishWa'))}: ${esc(c.name||'')}">${_artIcon('whatsapp',14)}</a>`
    :`<span class="bd-wa off" role="img" title="${esc(t('bdNoPhone'))}" aria-label="${esc(t('bdNoPhone'))}">${_artIcon('whatsapp',14)}</span>`;
  const tip=w?t('bdWishedBy').replace('{0}',w.by||'—')+(w.at?' · '+_fmtD(new Date(w.at),{timeZone:KSA_TZ,day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}):''):t('bdMarkWished');
  return`<span class="bd-wish-cell">${wa}<button type="button" class="bd-wish${w?' on':''}" aria-pressed="${w?'true':'false'}" title="${esc(tip)}" aria-label="${esc(w?t('bdWished'):t('bdMarkWished'))}: ${esc(c.name||'')}" data-on-click="${_on("_bdMark",c.id,y,!w)}"><span class="bd-wish-ic" aria-hidden="true">${_tk()}</span><span class="bd-wish-lbl">${esc(w?t('bdWished'):t('bdMarkWished'))}</span></button></span>`;
}
function _bdAvatar(c){const i=String(c.name||'?').trim().split(/\s+/).map(w=>w[0]||'').join('').slice(0,2).toUpperCase();return`<span class="bd-av" aria-hidden="true">${esc(i)}</span>`;}
function _bdFiltered(){
  const B=_bdRows(),q=String(S._bdQ||'').trim().toLowerCase(),rng=S._bdRange||'all',mon=+S._bdMonth||0;
  const rows=B.rows.filter(r=>{
    if(rng!=='all'&&r.days>+rng)return false;
    if(mon&&r.bm!==mon)return false;
    if(q&&!_dkXAcctM(q)(r.c))return false; // People's one account matcher (item 1)
    if(S._bdSpent&&!_spIn(S._bdSpent,_spentOf(r.c.id)))return false;
    if(!_bdCkHit(r.c.id))return false;
    return true;
  });
  // Money spent (2026-10-07): most or least first instead of the soonest birthday.
  if(S._bdSort==='spentHi'||S._bdSort==='spentLo'){const m=_spentMap(),d=S._bdSort==='spentHi'?-1:1;rows.sort((a,b)=>((m.get(a.c.id)||0)-(m.get(b.c.id)||0))*d||a.days-b.days);}
  return rows;
}
function _bdSet(k,v){S[k]=v;S._bdShow=0;renderCommunity();}
// A page at a time, like Accounts: every account ('all') is thousands of rows, and the tab is drawn
// again on each background repaint. The Community (under 300) fits on the first page.
const BD_PAGE=300;
function _bdMore(){S._bdShow=Math.max(BD_PAGE,+S._bdShow||0)+BD_PAGE;_bdPaintList();}
function _bdListHtml(){
  const B=_bdRows(),all=_bdFiltered();
  if(!B.rows.length)return _emptyState(t(B.tag===BD_TAG?'bdNone':'bdNoneAll'));
  if(!all.length)return _emptyState(t('bdEmpty'));
  const rows=all.slice(0,Math.max(BD_PAGE,+S._bdShow||0)),rest=all.length-rows.length;
  const more=rest>0?`<div class="cmy-more"><button type="button" class="btn-secondary" data-on-click="${_on("_bdMore")}">${t('amShowMore').replace('{0}',Math.min(rest,BD_PAGE))}</button><div class="am-meta cmy-mt6">${esc(t('amShowingOf').replace('{0}',rows.length).replace('{1}',all.length))}</div></div>`:'';
  const rides=_bdNextRides(B.today);
  return`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper"><table class="bd-table">
    <thead><tr><th>${t('bdColMember')}</th><th class="bd-hide-sm">${t('bdColBirthday')}</th><th>${t('bdColWhen')}</th><th class="bd-hide-sm">${t('bdColAge')}</th><th class="bd-hide-sm">${t('bdColRide')}</th><th>${t('ckTitle')}</th><th>${t('bdColWish')}</th></tr></thead>
    <tbody>${rows.map(r=>{
      const c=r.c,ride=rides.get(String(c.id)),near=ride&&Math.abs(_bdDiff(ride,r.date))<=3;
      const cls=r.days===0?' today':r.days<=7?' soon':'';
      const date=esc(_bdDate(r.date,{weekday:'short',day:'numeric',month:'short'})),turns=esc(t('bdTurns').replace('{0}',r.turns)),ms=_bdMilestone(r.turns);
      return`<tr class="bd-row${cls}">
        <td data-sort="${esc(c.name||'')}"><div class="bd-who">${_pbBox('bd',c.id,c.name)}${_bdAvatar(c)}<div class="bd-who-txt"><div class="bd-name">${esc(c.name||'')}</div>${c.phone?`<div class="bd-sub" dir="ltr">${_pii('phone',fmtPhone(c.phone),c.id)}</div>`:''}<div class="bd-sub bd-sm-only">${date} · ${turns}${ms?' ★':''}${near?' '+_artIcon('cake',12):''}</div>${S._bdSpent||/^spent/.test(S._bdSort||'')?_spLine(c.id):''}</div></div></td>
        <td class="bd-hide-sm" data-sort="${String(r.bm).padStart(2,'0')+String(r.bd).padStart(2,'0')}">${date}</td>
        <td data-sort="${r.days}"><span class="bd-chip${cls}">${r.days===0?_artIcon('cake',12)+' ':''}${esc(_bdWhen(r.days))}</span></td>
        <td class="bd-hide-sm" data-sort="${r.turns}">${turns}${ms?` <span class="bd-ms" title="${esc(t('bdMilestone'))}">★ ${esc(t('bdMilestone'))}</span>`:''}</td>
        <td class="bd-hide-sm" data-sort="${ride||'9999'}">${ride?`${esc(shortDate(ride))}${near?` <span class="bd-ride" title="${esc(t('bdRidesBday'))}">${_artIcon('cake',12)} ${esc(t('bdRidesBdayShort'))}</span>`:''}`:`<span class="bd-sub">${t('bdNoRide')}</span>`}</td>
        <td data-nosort><span class="bd-ck-cell">${_bdCkCell(c)}${_bdCkDelBtn(c)}</span></td>
        <td data-nosort>${_bdWishHtml(c,(r.ago>=1&&r.ago<=7)?r.lastY:r.y)}</td>
      </tr>`;}).join('')}</tbody>
  </table></div>${more}`;
}
function _bdPaintList(){const el=document.getElementById('bd-list');if(el)el.innerHTML=_bdListHtml();_pbS('bd').ids=_bdFiltered().map(r=>String(r.c.id));_pbPaint('bd');} // the bar's All follows the search
function _bdCsv(){
  const m=new Map(_bdRows().rows.map(r=>[String(r.c.id),r]));
  _pbCsvGo('bd','birthdays',t('commTabBirthdays'),[t('nameLabel'),t('repColPhone'),t('bdColBirthday'),t('bdColWhen'),t('bdColAge')],id=>{const r=m.get(id);if(!r)return null;
    return[r.c.name||'',r.c.phone||'',r.date,_bdWhen(r.days),r.turns];});
}
function _bdSetRange(v){S._bdRange=v;S._bdShow=0;renderCommunity();}
function _bdSetMonth(m){S._bdMonth=(+S._bdMonth===+m)?0:+m;S._bdShow=0;renderCommunity();}
function _bdSetLang(v){S._bdLang=v;renderCommunity();}
function _bdSetTag(v){S._bdTag=v;S._bdMonth=0;S._bdShow=0;renderCommunity();}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on__commBirthdays_1(event,el){S._bdQ=el.value;S._bdShow=0;_debRender('bd',_bdPaintList)}
function _on__commBirthdays_2(event,el){S._bdFocused=true}
function _on__commBirthdays_3(event,el){S._bdFocused=false}
function _commBirthdays(){
  _bdCkLoad();if((S.customers||[]).length)_rpRun('bday',()=>_bdWkOpen());
  const B=_bdRows(),rows=B.rows,today=B.today,comm=B.tag===BD_TAG;
  const todays=rows.filter(r=>r.days===0);
  const recent=rows.filter(r=>r.ago>=1&&r.ago<=7).sort((a,b)=>a.ago-b.ago);
  const n7=rows.filter(r=>r.days<=7).length,n30=rows.filter(r=>r.days<=30).length;
  const ages=rows.map(r=>r.days===0?r.turns:r.turns-1);
  const avg=ages.length?Math.round(ages.reduce((a,b)=>a+b,0)/ages.length):0;
  const kpi=(v,l,sub)=>`<div class="analytics-kpi-card"><div class="analytics-kpi-value">${v}</div><div class="analytics-kpi-label">${l}</div>${sub?`<div class="analytics-kpi-sub">${sub}</div>`:''}</div>`;
  // Today: a card of its own, with a little confetti (none for reduced motion).
  const conf=Array.from({length:14},(_,i)=>`<i data-cssv="${_cssv({'--x':`${(i*7.3)%100}%`,'--d':`${(i%5)*0.6}s`,'--c':['var(--green)','#f5b301','#ff6b8b','#4aa8ff'][i%4]})}"></i>`).join('');
  const hero=todays.length?`<div class="bd-hero" role="region" aria-label="${esc(t('bdTodayTitle'))}">
    <div class="bd-confetti" aria-hidden="true">${conf}</div>
    <div class="bd-hero-title">${_artIcon('cake',16)} ${t('bdTodayTitle')}</div>
    <div class="bd-hero-list">${todays.map(r=>`<div class="bd-hero-item">${_bdAvatar(r.c)}<div class="bd-who-txt"><div class="bd-name">${esc(r.c.name||'')}</div><div class="bd-sub">${esc(t('bdTurns').replace('{0}',r.turns))}${_bdMilestone(r.turns)?` · ★ ${esc(t('bdMilestone'))}`:''}</div></div>${_bdWishHtml(r.c,r.y)}</div>`).join('')}</div>
  </div>`:'';
  const late=recent.length?`<div class="chart-card bd-late">
    <div class="chart-card-title">${t('bdRecent')}</div>
    <div class="chart-card-sub">${t('bdRecentSub')}</div>
    <div class="bd-hero-list">${recent.map(r=>`<div class="bd-hero-item">${_bdAvatar(r.c)}<div class="bd-who-txt"><div class="bd-name">${esc(r.c.name||'')}</div><div class="bd-sub">${esc(_bdAgo(r.ago))} · ${esc(t('bdTurned').replace('{0}',r.lastY-(r.y-r.turns)))}</div></div>${_bdWishHtml(r.c,r.lastY)}</div>`).join('')}</div>
  </div>`:'';
  // Birthdays by month: tap a month to see only it.
  const per=Array(13).fill(0);rows.forEach(r=>per[r.bm]++);
  const max=Math.max(1,...per.slice(1)),curM=+today.slice(5,7),selM=+S._bdMonth||0;
  const months=`<div class="chart-card">
    <div class="chart-card-title">${t('bdByMonth')}</div>
    <div class="chart-card-sub">${t('bdByMonthSub')}</div>
    <div class="bd-months" role="group" aria-label="${esc(t('bdByMonth'))}">${per.slice(1).map((n,i)=>{const m=i+1;const lbl=_bdDate(`2000-${String(m).padStart(2,'0')}-15`,{month:'short'});
      return`<button type="button" class="bd-mon${m===curM?' now':''}${m===selM?' sel':''}" aria-pressed="${m===selM}" data-on-click="${_on("_bdSetMonth",m)}" title="${esc(lbl)}: ${n}"><span class="bd-mon-n">${n||''}</span><span class="bd-mon-track"><span class="bd-mon-bar cmy-bd-bar" data-cssv="${_cssv({'--cmy-h':Math.round(n/max*100)+'%'})}"></span></span><span class="bd-mon-l">${esc(lbl)}</span></button>`;}).join('')}</div>
  </div>`;
  const rng=S._bdRange||'all';
  const pill=(k,l)=>`<button type="button" class="filter-pill${rng===k?' active':''}" aria-pressed="${(rng===k)?'true':'false'}" data-on-click="${_on("_bdSetRange",k)}">${l}</button>`;
  // The Tag filter: every tag by name, then anyone holding a tag, then every account.
  const tagOpts=_tagsShown().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''))).map(x=>[x.id,x.name||x.id]).concat([['any',t('acrTagAny')],['all',t('filterAll')]]);
  // The list in use is always one of the options. Without the Community tag in S.tags (the tags
  // not loaded, or the tag removed) none was selected, and the browser showed the first tag.
  if(!tagOpts.some(([v])=>v===B.tag))tagOpts.unshift([B.tag,t('commTitle')]);
  const tagSel=`<select class="filter-select" aria-label="${esc(t('acrFilterTag'))}" data-on-change="${_on("_bdSetTag",_P("value"))}">${tagOpts.map(([v,l])=>`<option value="${esc(v)}"${B.tag===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`;
  const langs=['auto',...Object.keys(BD_MSG)];
  const langSel=`<label class="filter-field bd-lang"><span class="filter-field-lbl">${t('bdMsgLang')}</span><select class="filter-select" data-on-change="${_on("_bdSetLang",_P("value"))}">${langs.map(l=>`<option value="${l}"${(S._bdLang||'auto')===l?' selected':''}>${l==='auto'?esc(t('bdMsgAuto')):esc(_langOf(l).label||l)}</option>`).join('')}</select></label>`;
  return`<div class="form-section cmy-mt0">
    <div class="bd-head"><div><h2 class="form-title">${t('commTabBirthdays')}</h2></div>
      <div class="bd-head-btns">${_bdRows(BD_TAG).rows.length?`<button type="button" class="btn-sm btn-secondary" id="bd-wk-btn" data-on-click="${_on("_bdWkOpen")}">${_artIcon('print',13)} ${t('bdWkBtn')}</button>`:''}${rows.length?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_bdIcs")}">${_artIcon('download',13)} ${t('bdCalendar')}</button>`:''}</div></div>
    ${B.missing?`<div class="bd-missing">${t(comm?'bdMissing':'bdMissingAll').replace('{0}',B.missing)}</div>`:''}
    ${hero}
    <div class="analytics-kpi-grid bd-kpis">${kpi(todays.length,t('bdKpiToday'))}${kpi(n7,t('bdKpiWeek'))}${kpi(n30,t('bdKpiMonth'))}${kpi(avg||'—',t('bdKpiAvgAge'))}${kpi(B.missing,t('bdKpiMissing'))}</div>
    ${late}
    ${rows.length?months:''}
    ${listToolbar({key:'bd',cls:'bd-tools',q:{v:S._bdQ,fn:_on("_on__commBirthdays_1",_EV,_EL),ph:t('searchWord'),id:'bd-search',
      at:`type="search" data-on-focus="${_on("_on__commBirthdays_2",_EV,_EL)}" data-on-blur="${_on("_on__commBirthdays_3",_EV,_EL)}"`},
      pills:`${pill('all',t('bdRangeAll'))}${pill('7',t('bdRange7'))}${pill('30',t('bdRange30'))}${pill('90',t('bdRange90'))}
      ${selM?`<button type="button" class="filter-pill active" aria-pressed="true" data-on-click="${_on("_bdSetMonth",selM)}">${esc(_bdDate(`2000-${String(selM).padStart(2,'0')}-15`,{month:'long'}))} ×</button>`:''}`,
      f:[_fField(t('acrFilterTag'),tagSel)+_fField(t('sortBy'),`<select class="filter-select bd-sort" aria-label="${esc(t('sortBy'))}" data-on-change="${_on("_bdSet","_bdSort",_P("value"))}">${[['',t('bdSortSoon')],['spentHi',t('spMost')],['spentLo',t('spLeast')]].map(([v,l])=>`<option value="${v}"${(S._bdSort||'')===v?' selected':''}>${l}</option>`).join('')}</select>`)+_fField(t('spLbl'),_spSel(S._bdSpent||'',_on("_bdSet","_bdSpent",_P("value"))))+_fField(t('ckTitle'),`<select class="filter-select" aria-label="${esc(t('ckTitle'))}" data-on-change="${_on("_bdSet","_bdCkF",_P("value"))}">${[['',t('filterAll')],['pic',t('bdCkPic')],['name',t('bdCkName')],['none',t('bdCkNone')]].map(([v,l])=>`<option value="${v}"${(S._bdCkF||'')===v?' selected':''}>${esc(l)}</option>`).join('')}</select>`),'',[..._fS(S,'_bdSpent'),..._fS(S,'_bdCkF'),{key:'_bdTag',kind:'select',isOn:()=>_bdTag()!==BD_TAG,clear:()=>{S._bdTag='';S._bdMonth=0;}}]],
      extra:langSel+_pbBar('bd',_bdFiltered().map(r=>r.c.id),'_bdCsv')})}
    <div id="bd-list">${_bdListHtml()}</div>
  </div>`;
}
// Every member's birthday as a yearly all-day event with a 9 am reminder, for any calendar app.
// Day and month only: the file carries no year and no age.
// A file of names and birthdays: the export right, the manager's approval and the personal-data log, as the CSV beside it
// (_pbCsvGo; full review 2026-12-22, app39-2).
async function _bdIcs(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const B=_bdRows();if(!B.rows.length)return;
  if(!await _pinApprove(t('bdCalendar')))return;
  const esc2=s=>String(s).replace(/[\\,;]/g,x=>'\\'+x).replace(/\n/g,'\\n');
  const stamp=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MicroMobility//Community birthdays//EN','CALSCALE:GREGORIAN','X-WR-CALNAME:'+esc2(t('commTabBirthdays'))];
  B.rows.forEach(r=>{
    const d=r.date.replace(/-/g,''),end=_isoAddDays(r.date,1).replace(/-/g,'');
    lines.push('BEGIN:VEVENT','UID:bd-'+String(r.c.id).replace(/[^A-Za-z0-9_-]/g,'')+'@micromobility','DTSTAMP:'+stamp,
      'DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+end,
      r.bm===2&&r.bd===29?'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1':'RRULE:FREQ=YEARLY',
      'SUMMARY:'+esc2(t('bdCalSummary').replace('{0}',r.c.name||'')),'TRANSP:TRANSPARENT',
      'BEGIN:VALARM','TRIGGER:PT9H','ACTION:DISPLAY','DESCRIPTION:'+esc2(t('bdCalSummary').replace('{0}',r.c.name||'')),'END:VALARM','END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='community-birthdays.ics';
  document.body.appendChild(a);a.click();document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  _piiExport(t('commTabBirthdays')+' (.ics)',B.rows.length,['birth_date'],'export');
  toast(_tnk('bdCalendarDone',B.rows.length).replace('{0}',B.rows.length),'success');
}
// ── A week of birthdays on paper (the user, 2026-11-11: "add a print button in birthdays section that makes me choose a
// saturday then it prints all the names that have their birthdays from the sunday before that saturday until the
// saturday"). Their picks: always the Community's members (BD_TAG), whatever the Tag filter shows; a pop-up listing
// Saturdays, the coming one first picked; one table, Sunday to Saturday, then by name. The sheet holds the day, the name
// and the mobile number only (the user, the same day: "in birthday report only include day name mobile number only";
// birth date, age, email, Instagram and LinkedIn came off it). Since 2026-12-30 ticks choose the contacts (the user:
// "add an option to include their phone numbers and email both phone number and whatsapp number if they were different"):
// the numbers, the email and the Instagram account ("add their insta accounts too", the same day), all three ticked to start
// with since 2026-12-31, and on the cake sheet's PDF too (_bdCkList). A leap-day birthday falls on 28 February in a year without a
// 29th, as on the tab (_bdOn).
function _bdWkDow(iso){return new Date(Date.parse(iso+'T00:00:00Z')).getUTCDay();}
// The coming Saturday, today when today is one (KSA days).
function _bdWkSat(today){today=today||todayStr();return _isoAddDays(today,(6-_bdWkDow(today)+7)%7);}
function _bdWkRows(sat){
  const sun=_isoAddDays(sat,-6),days=Array.from({length:7},(_,i)=>_isoAddDays(sun,i)),rows=[];
  _bdRows(BD_TAG).rows.forEach(r=>{
    const born=r.y-r.turns,d=days.find(x=>_bdOn(+x.slice(0,4),r.bm,r.bd)===x); // the week can cross New Year
    if(d&&+d.slice(0,4)-born>=1)rows.push({c:r.c,date:d,age:+d.slice(0,4)-born});
  });
  rows.sort((a,b)=>a.date.localeCompare(b.date)||String(a.c.name||'').localeCompare(String(b.c.name||'')));
  return{sun,sat,rows};
}
function _bdWkRange(sun,sat){const f={weekday:'short',day:'numeric',month:'short'};return _bdDate(sun,f)+' – '+_bdDate(sat,f)+' '+_bdDate(sat,{year:'numeric'});}
function _bdWkInfo(sat){return _bdWkInfoOf(_bdWkRows(sat),'_bdCkGet');}
// Shared with the one rider account that prints the week itself (Account > Print a week of birthdays, _bwkOpen in app.src.html):
// W is the week and its rows, get the function its file buttons call.
function _bdWkInfoOf(W,get){const n=W.rows.length;return`<div>${esc(_bdWkRange(W.sun,W.sat))} · ${esc(n?(n===1?t('bdWkOne'):_tnk('bdWkN',n).replace('{0}',n)):t('bdWkNone'))}</div>${_bdCkWkList(W,get)}`;}
// Eight weeks back to twelve ahead; `pick` is called with the Saturday chosen. `bare` leaves out the contacts to include: the
// rider account's sheet has none to choose (_bwkOpen).
function _bdWkFields(cur,pick,bare){
  const now=_bdWkSat(),sats=Array.from({length:21},(_,i)=>_isoAddDays(now,(i-8)*7));
  return`<div class="form-group"><label for="bd-wk-sat">${t('bdWkSat')}</label><select id="bd-wk-sat" data-on-change="${_on(pick,_P("value"))}">${sats.map(s=>`<option value="${s}"${s===cur?' selected':''}>${esc(_bdDate(s,{weekday:'long',day:'numeric',month:'long',year:'numeric'}))}</option>`).join('')}</select></div>${bare?'':`
    <div class="form-group" role="group" aria-labelledby="bd-wk-inc"><label id="bd-wk-inc">${t('bdWkInc')}</label>${[['ph','bdWkPh'],['em','smLblEmail'],['ig','socInstagram']].map(([k,l])=>`<label class="natnew-chk"><input type="checkbox" id="bd-wk-${k}"${_bdWkInc()[k]?' checked':''} data-on-change="${_on("_bdWkIncSet",k,_P("checked"))}"> <span>${t(l)}</span></label>`).join('')}</div>`}`;
}
function _bdWkOpen(){
  const cur=_bdWkSat();
  S._bdWk=cur;_bdCkLoad();
  _wsDlg(t('bdWkTitle'),esc(t('bdWkSub')),
    `${_bdWkFields(cur,'_bdWkPick')}
    <div id="bd-wk-info" class="bd-wk-info" aria-live="polite"></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${t('cancelBtn')}</button><button type="button" class="btn-primary" id="bd-wk-go" data-on-click="${_on("_bdWkPrint")}">${_artIcon('print',13)} ${t('repPrintNow')}</button>`);
  _bdWkPick(cur);
}
function _bdWkPick(v){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))||_bdWkDow(v)!==6)return;
  S._bdWk=v;
  const i=document.getElementById('bd-wk-info');if(i)i.innerHTML=_bdWkInfo(v);
  const b=document.getElementById('bd-wk-go');if(b)b.disabled=!_bdWkRows(v).rows.length;
}
// What the sheet carries besides the day, the name and the cake; kept while the page is open.
function _bdWkInc(){return S._bdWkInc||(S._bdWkInc={ph:true,em:true,ig:true});}
function _bdWkIncSet(k,on){_bdWkInc()[k]=!!on;}
// The WhatsApp number only when it is another number than the mobile, however each was typed.
function _bdWkWa(c){const k=x=>_phoneKey(x)||_waDigits(x||''),w=_waNum(c);return w&&k(w)!==k(c.phone)?w:'';}
// Everyone with a number has a link that opens their WhatsApp chat, on the sheet and in its PDF (the user, 2026-12-30); its number is
// written only when it is another one, and the bare link is no part of the Excel and CSV cell (data-lk).
function _bdWkPhones(c){
  const n=x=>`<bdi dir="ltr">${esc(fmtPhone(x))}</bdi>`,w=_bdWkWa(c),dg=_waDigits(_waNum(c)),lk=dg.length>=8?`class="rx-lk" href="https://wa.me/${dg}" target="_blank" rel="noopener noreferrer"`:'';
  const wa=w?`${esc(t('ibgWa'))} ${n(w)}`:lk?esc(t('ibgWa')):'';
  return[c.phone?n(c.phone):'',wa&&lk?`<a ${lk}${w?'':' data-lk'}>${wa}</a>`:wa].filter(Boolean).join('<br>')||'—';
}
function _bdWkEm(c){const e=String(c.email||'').trim();return e?`<a class="rx-lk" href="mailto:${esc(encodeURIComponent(e).replace(/%40/g,'@'))}"><bdi dir="ltr">${esc(e)}</bdi></a>`:'—';}
function _bdWkIg(c){const h=_igClean((c.socials||{}).instagram);return h?`<a class="rx-lk" href="${esc(_socUrl('instagram',h))}" target="_blank" rel="noopener noreferrer"><bdi dir="ltr">@${esc(h)}</bdi></a>`:'—';}
// The sheet itself: the day, the name, the ticked contacts and what goes on the cake. A week with its own `inc` (the rider
// account's, _bwkPick) carries those contacts whatever is ticked on this device.
function _bdWkBody(W){
  const inc=W.inc||_bdWkInc();
  return`<div class="totals"><div class="total-item"><span class="total-num">${W.rows.length}</span><span class="total-lbl">${esc(t('commTabBirthdays'))}</span></div></div>
    <table><thead><tr><th>${t('colDay')}</th><th>${t('nameLabel')}</th>${inc.ph?`<th>${t('vlShPhone')}</th>`:''}${inc.em?`<th>${t('smLblEmail')}</th>`:''}${inc.ig?`<th>${t('socInstagram')}</th>`:''}<th>${t('ckTitle')}</th></tr></thead>
    <tbody>${W.rows.map(r=>{const ck=_bdCkOf(r.c.id);return`<tr><td>${esc(_bdDate(r.date,{weekday:'short',day:'numeric',month:'short'}))}</td><td class="rp-name">${esc(r.c.name||'')}</td>${inc.ph?`<td>${_bdWkPhones(r.c)}</td>`:''}${inc.em?`<td>${_bdWkEm(r.c)}</td>`:''}${inc.ig?`<td>${_bdWkIg(r.c)}</td>`:''}<td>${!ck?`<span class="bd-ck-none">${esc(t('bdCkNone'))}</span>`:ck.cake_choice==='pic'?`<img class="bd-ck-img" src="${esc(ck.cake_pic)}" alt="${esc(t('ckPicAlt'))}">`:`<span class="bd-ck-name">${esc(r.c.name||'')}</span>`}</td></tr>`;}).join('')}</tbody></table>`;
}
function _bdWkPrint(){
  const W=_bdWkRows(S._bdWk||_bdWkSat());
  if(!W.rows.length){toast(t('bdWkNone'),'info');return;}
  if(_bdCkWait())return;
  const range=_bdWkRange(W.sun,W.sat),inc=_bdWkInc(),body=_bdWkBody(W);
  const win=_openReport(_reportShell({rid:'bday',kind:esc(t('bdWkKind')),title:esc(range),docTitle:t('bdWkKind')+' '+W.sun+' – '+W.sat,body,maxWidth:'720px'}));
  if(!win){toast(t('repPopupBlocked'),'warning');return;}
  closeConfirm();
  _piiExport(t('bdWkKind')+' '+W.sun+' – '+W.sat,W.rows.length,[inc.ph&&'phone',inc.ph&&W.rows.some(r=>_bdWkWa(r.c))&&'whatsapp',inc.em&&'email'].filter(Boolean),'print');
}
// ── The birthday cake on the staff side (the user, 2026-12-18; migration 20261218190000) ────────────────────────────
// What each Community member asked to go on the Saturday birthday cake: their picture (customers.cake_pic) or just their
// name (cake_choice 'name'). Read for the answered accounts only (a few hundred rows), apart from the riders' copy every
// desk keeps, when Birthdays opens and at most every five minutes after. S._bdCk = {at, busy, err, m: Map(id -> row)}.
function _bdCkLoad(force){
  const K=S._bdCk;if(K&&(K.busy||(!force&&Date.now()-K.at<3e5)))return;
  const cur={at:Date.now(),busy:true,err:false,m:(K&&K.m)||new Map()};S._bdCk=cur;
  _pagedAll(()=>sb.from('customers').select('id,cake_choice,cake_pic,cake_at').not('cake_choice','is',null).order('id')).then(r=>{
    cur.busy=false;cur.at=Date.now();
    if(r.error){_bdCkFail(cur);return;}
    const m=new Map();(r.data||[]).forEach(x=>{if(x&&x.id!=null)m.set(String(x.id),x);});cur.m=m;
    if(_pplOpen())_bdPaintList();
    const i=document.getElementById('bd-wk-info');if(i&&S._bdWk)i.innerHTML=_bdWkInfo(S._bdWk);
  },()=>_bdCkFail(cur));
}
// A read that failed says so and is tried again on the next open after a quarter of a minute (full review 2026-12-22,
// app39-3): with nothing read yet every member showed as not answered, and the week's cake files drew names for pictures.
function _bdCkFail(cur){
  cur.busy=false;cur.err=true;cur.at=Date.now()-3e5+15e3;
  if(_pplOpen()&&document.getElementById('bd-list'))_bdPaintList();
  const i=document.getElementById('bd-wk-info');if(i&&S._bdWk)i.innerHTML=_bdWkInfo(S._bdWk);
}
function _bdCkBad(){const K=S._bdCk;return !K||(!K.m.size&&(K.busy||K.err));} // nothing read yet: still loading, or the read failed
function _bdCkRetry(){_bdCkLoad(true);if(document.getElementById('bd-list'))_bdPaintList();}
function _bdCkWait(){if(!_bdCkBad())return false;const K=S._bdCk;toast(t(K&&K.busy?'loadingLabel':'errConnection'),K&&K.busy?'info':'error');if(!K||!K.busy)_bdCkLoad(true);return true;}
function _bdCkOf(id){const K=S._bdCk,r=K&&K.m.get(String(id));return r&&(r.cake_choice==='pic'&&_bdCkOurs(r.cake_pic)||r.cake_choice==='name')?r:null;}
// Only a picture in this project's own storage is loaded: an address elsewhere is the member's to change at any time, and
// tells its owner who opened it (dbgrants-6). The database refuses new ones (20261222210900).
function _bdCkOurs(u){try{return new URL(String(u||'')).origin===new URL(SUPABASE_URL).origin;}catch(e){return false;}}
// The list's Cake cell: the picture (opens full size), "Name", or not answered yet.
function _bdCkCell(c){
  const r=_bdCkOf(c.id);
  if(!r&&S._bdCk&&S._bdCk.err&&!S._bdCk.busy&&!S._bdCk.m.size)return`<button type="button" class="btn-sm btn-muted bd-ck-retry" data-on-click="${_on('_bdCkRetry')}">${esc(t('retryBtn'))}</button>`;
  if(!r)return`<span class="bd-sub bd-ck-no">${esc(t(S._bdCk&&!S._bdCk.busy?'bdCkNone':'loadingLabel'))}</span>`;
  if(r.cake_choice==='name')return`<span class="bd-ck-chip">${_artIcon('cake',12)} ${esc(t('bdCkName'))}</span>`;
  return`<a class="bd-ck-th" href="${esc(r.cake_pic)}" target="_blank" rel="noopener" title="${esc(t('bdCkOpen'))}" aria-label="${esc(t('bdCkOpen'))}: ${esc(c.name||'')}"><img src="${esc(r.cake_pic)}" alt="" loading="lazy" decoding="async" crossorigin="anonymous" width="40" height="40"></a>`;
}
// Delete a member's cake answer and have them asked again (the user, 2026-12-31: "allow me to delete someone's birthday cake
// and ask for a new one"; staff_cake_reset, 20261231210000). In the list and in Print a week; for a Community member with
// an answer only, as nobody else is asked. The database deletes the answer staff were looking at (cake_at), never a newer one.
function _bdCkDelBtn(c){
  const r=S._bdCk&&S._bdCk.m.get(String(c.id));if(!r||!r.cake_choice||!_tagIn(c.id,BD_TAG))return'';
  return`<button type="button" class="btn-sm btn-secondary bd-ck-del" title="${esc(t('bdCkDel'))}" aria-label="${esc(t('bdCkDel'))}: ${esc(c.name||'')}" data-on-click="${_on("_bdCkDel",c.id)}">${_artIcon('trash',14)}</button>`;
}
async function _bdCkDel(id){
  const r=S._bdCk&&S._bdCk.m.get(String(id)),c=(S.customers||[]).find(x=>String(x.id)===String(id));if(!r||!c)return;
  const nm=()=>c.name||'';
  if(document.getElementById('bd-wk-info'))_confirmKeep(); // asked from Print a week, which comes back after either answer
  if(!await askConfirm({title:t('bdCkDelT').replace('{0}',nm),body:esc(t('bdCkDelB')),confirmLabel:t('bdCkDel'),confirmClass:'btn-red'}))return;
  await new Promise(f=>setTimeout(f,0)); // Print a week is back on the page (closeConfirm), to be drawn again below
  let res;try{res=await sb.rpc('staff_cake_reset',{p_customer_id:c.id,p_at:r.cake_at||null});}catch(e){res={error:e||{message:'failed'}};}
  if(_writeErr(res,'birthday cake reset'))return;
  if(res.data==='changed'){toast(t('bdCkDelCh').replace('{0}',nm),'info');_bdCkLoad(true);return;}
  const K=S._bdCk,m=new Map(K.m);m.delete(String(id));S._bdCk={at:K.at,busy:false,err:false,m}; // a copy of its own: a read still under way does not bring the answer back
  logAction(_lgw(()=>`${t('ckTitle')} · ${t('bdCkDel')}: ${c.name||c.id}`));
  toast(t('bdCkDelOk').replace('{0}',nm),'success');
  if(document.getElementById('bd-list'))_bdPaintList();
  const i=document.getElementById('bd-wk-info');if(i&&S._bdWk)i.innerHTML=_bdWkInfo(S._bdWk);
}
function _bdCkHit(id){const f=S._bdCkF||'';if(!f)return true;const r=_bdCkOf(id);return f==='none'?!r:!!r&&r.cake_choice===f;}
// ── The week's cake files: every picture and name of the week in one sheet, and each one alone, as PDF and JPEG.
// A picture is the member's own, as uploaded; a name is drawn on a white card in the page's own font (so Arabic is
// joined as on screen). The sheet lays them out in a grid on a landscape A4 at 300 dpi. jsPDF (vendor/) is fetched the
// first time a PDF is asked for and holds the JPEGs as they are: no fonts are needed.
const BD_CK_W=3508,BD_CK_H=2480;
let _bdCkPdfP=null;
function _bdCkPdf(){
  if(window.jspdf)return Promise.resolve(window.jspdf);
  if(!_bdCkPdfP){_bdCkPdfP=new Promise((res,rej)=>{const sc=document.createElement('script');sc.src='/vendor/jspdf-2.5.2.umd.min.js';sc.addEventListener('load',()=>res(window.jspdf));sc.addEventListener('error',rej);document.head.appendChild(sc);});_bdCkPdfP.catch(()=>{_bdCkPdfP=null;});}
  return _bdCkPdfP;
}
async function _bdCkBitmap(url){
  const r=await fetch(url,{mode:'cors',cache:'no-store'});if(!r.ok)throw new Error('pic '+r.status);
  const b=await r.blob();
  if(typeof createImageBitmap==='function')return createImageBitmap(b);
  return new Promise((res,rej)=>{const u=URL.createObjectURL(b),i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=u;});
}
function _bdCkFont(){try{return getComputedStyle(document.body).fontFamily||'sans-serif';}catch(_){return'sans-serif';}}
// The name, as large as fits the box, over at most three lines.
function _bdCkDrawName(x,name,bx,by,bw,bh){
  const words=String(name||'').trim().split(/\s+/).filter(Boolean),fam=_bdCkFont();
  x.fillStyle='#141815';x.textAlign='center';x.textBaseline='middle';
  for(let size=Math.floor(bh/1.6);size>=12;size=Math.floor(size*.92)){
    x.font=`700 ${size}px ${fam}`;
    const lines=[];let cur='';
    for(const w of words){const n=cur?cur+' '+w:w;if(!cur||x.measureText(n).width<=bw)cur=n;else{lines.push(cur);cur=w;}}
    if(cur)lines.push(cur);
    const lh=size*1.25;
    if(lines.length<=3&&lines.every(l=>x.measureText(l).width<=bw)&&lines.length*lh<=bh){
      lines.forEach((l,i)=>x.fillText(l,bx+bw/2,by+bh/2+(i-(lines.length-1)/2)*lh));return;
    }
  }
}
function _bdCkFit(bmp,bx,by,bw,bh){const iw=bmp.width,ih=bmp.height,k=Math.min(bw/iw,bh/ih),w=iw*k,h=ih*k;return[bx+(bw-w)/2,by+(bh-h)/2,w,h];}
// One member's card: their picture as it is, or their name on white (1800 x 1200).
async function _bdCkOne(r){
  const ck=_bdCkOf(r.c.id);
  if(ck&&ck.cake_choice==='pic'){
    const bmp=await _bdCkBitmap(ck.cake_pic);
    const c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(bmp,0,0);
    return c;
  }
  const c=document.createElement('canvas');c.width=1800;c.height=1200;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  _bdCkDrawName(x,r.c.name,120,120,1560,960);
  return c;
}
// Everyone of the week on one landscape A4: a grid as near square as the count allows, each card fitted in its cell.
async function _bdCkSheet(rows){
  const n=rows.length,cols=Math.ceil(Math.sqrt(n*BD_CK_W/BD_CK_H)),lines=Math.ceil(n/cols),M=90,G=50;
  const c=document.createElement('canvas');c.width=BD_CK_W;c.height=BD_CK_H;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  const cw=(BD_CK_W-2*M-(cols-1)*G)/cols,ch=(BD_CK_H-2*M-(lines-1)*G)/lines;
  for(let i=0;i<n;i++){
    const one=await _bdCkOne(rows[i]),col=i%cols,row=Math.floor(i/cols);
    // the last line is centred when it is short
    const inRow=row===lines-1?n-row*cols:cols,off=(cols-inRow)*(cw+G)/2;
    const[dx,dy,dw,dh]=_bdCkFit(one,M+off+col*(cw+G),M+row*(ch+G),cw,ch);
    x.drawImage(one,dx,dy,dw,dh);
  }
  return c;
}
function _bdCkBlob(c){return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('blob')),'image/jpeg',.92));}
// The ticked contacts of the week, on pages of their own after the cake page, which is what the baker prints (the user,
// 2026-12-31: "no instagram or email or phone number are printed with the PDF"). Drawn in the page's font like the names, so
// every language is shaped right; each page's links ({x,y,w,h,u} in its pixels) are laid over it in the PDF.
function _bdCkLines(html){
  const d=document.createElement('div');d.innerHTML=html;d.querySelectorAll('bdi').forEach(b=>{b.textContent='\u2066'+b.textContent+'\u2069';}); // a number or address keeps its order in Arabic
  const out=[{s:'',u:''}];
  d.childNodes.forEach(n=>{if(n.nodeName==='BR'){out.push({s:'',u:''});return;}const o=out[out.length-1];o.s+=n.textContent;if(n.nodeName==='A')o.u=n.href;});
  return out;
}
function _bdCkList(W){
  const inc=W.inc||_bdWkInc(),cols=[inc.ph&&['vlShPhone',_bdWkPhones,1.2],inc.em&&['smLblEmail',_bdWkEm,1.5],inc.ig&&['socInstagram',_bdWkIg,1.2]].filter(Boolean);
  if(!cols.length)return[];
  const M=150,LH=62,PAD=26,fam=_bdCkFont(),rtl=document.documentElement.dir==='rtl',txt=v=>[{s:String(v||''),u:''}];
  const all=[['colDay',r=>txt(_bdDate(r.date,{weekday:'short',day:'numeric',month:'short'})),.8],['nameLabel',r=>txt(r.c.name),1.3],...cols.map(([k,f,w])=>[k,r=>_bdCkLines(f(r.c)),w])];
  const unit=(BD_CK_W-2*M)/all.reduce((a,c)=>a+c[2],0),pages=[];let P,x,y;
  // one line in its column, set smaller when it is too long for it; gives back where it was drawn
  const put=(s,j,yy,bold,color)=>{
    const w=all[j][2]*unit-40,lx=M+all.slice(0,j).reduce((a,c)=>a+c[2],0)*unit;let size=42;
    do{x.font=`${bold?700:400} ${size}px ${fam}`;size-=2;}while(size>=16&&x.measureText(s).width>w);
    const tw=Math.min(w,x.measureText(s).width),px=rtl?BD_CK_W-lx-tw:lx;
    x.fillStyle=color;x.fillText(s,rtl?BD_CK_W-lx:lx,yy,w);return{x:px,w:tw};
  };
  const page=()=>{
    const c=document.createElement('canvas');c.width=BD_CK_W;c.height=BD_CK_H;x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
    x.direction=rtl?'rtl':'ltr';x.textAlign=rtl?'right':'left';x.textBaseline='middle';P={c,links:[]};pages.push(P);
    x.fillStyle='#141815';x.font=`700 60px ${fam}`;x.fillText(t('bdWkKind')+' · '+_bdWkRange(W.sun,W.sat),rtl?BD_CK_W-M:M,M+30);
    y=M+150;all.forEach((h,j)=>put(t(h[0]),j,y,true,'#5a635c'));y+=50;x.fillStyle='#141815';x.fillRect(M,y,BD_CK_W-2*M,4);
  };
  page();
  W.rows.forEach(r=>{
    const cells=all.map(c=>c[1](r)),h=Math.max(...cells.map(l=>l.length))*LH+2*PAD;
    if(y+h>BD_CK_H-M)page();
    cells.forEach((ls,j)=>ls.forEach((l,i)=>{
      const cy=y+PAD+LH*(i+.5),at=put(l.s,j,cy,j===1,l.u?'#0c7a3d':'#141815');
      if(l.u){x.fillRect(at.x,cy+26,at.w,2);P.links.push({x:at.x,y:cy-LH/2,w:at.w,h:LH,u:l.u});}
    }));
    y+=h;x.fillStyle='#d9dcd5';x.fillRect(M,y,BD_CK_W-2*M,2);
  });
  return pages;
}
async function _bdCkPdfOf(c,list){
  const J=await _bdCkPdf(),land=c.width>=c.height;
  const P=new J.jsPDF({orientation:land?'landscape':'portrait',unit:'pt',format:'a4',compress:true});
  const W=P.internal.pageSize.getWidth(),H=P.internal.pageSize.getHeight(),[dx,dy,dw,dh]=_bdCkFit(c,24,24,W-48,H-48);
  P.addImage(c.toDataURL('image/jpeg',.92),'JPEG',dx,dy,dw,dh);
  (list||[]).forEach(g=>{
    P.addPage('a4','landscape');const pw=P.internal.pageSize.getWidth(),k=pw/g.c.width;
    P.addImage(g.c.toDataURL('image/jpeg',.92),'JPEG',0,0,pw,g.c.height*k);
    g.links.forEach(l=>P.link(l.x*k,l.y*k,l.w*k,l.h*k,{url:l.u}));
  });
  return P.output('blob');
}
function _bdCkSave(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.rel='noopener';document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(u);},4000);}
function _bdCkFile(sat,who,ext){const w=String(who||'').normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,40)||'member';return`birthday-cake-${sat}-${w}.${ext}`;}
// what: 'all' or a customer id; kind: 'pdf' or 'jpg'. Answers {n, fields} once the file is saved, null when none was made.
async function _bdCkGet(what,kind){
  if(_bdCkWait())return;
  const W=_bdWkRows(S._bdWk||_bdWkSat()),r=await _bdCkMake(W,what,kind);
  if(r)_piiExport(t('bdWkKind')+' '+W.sun+' – '+W.sat+' ('+t('ckTitle')+')',r.n,r.fields,'export'); // the files say whose birthday falls that week
}
async function _bdCkMake(W,what,kind){
  const rows=what==='all'?W.rows:W.rows.filter(r=>String(r.c.id)===String(what));
  if(!rows.length){toast(t('bdWkNone'),'info');return null;}
  if(S._bdCkBusy)return null;S._bdCkBusy=true;toast(t('bdCkMaking'),'info');
  try{
    const c=what==='all'?await _bdCkSheet(rows):await _bdCkOne(rows[0]);
    const list=what==='all'&&kind==='pdf'?_bdCkList(W):[],inc=W.inc||_bdWkInc();
    const blob=kind==='pdf'?await _bdCkPdfOf(c,list):await _bdCkBlob(c);
    _bdCkSave(blob,_bdCkFile(W.sat,what==='all'?t('bdCkAllFile'):rows[0].c.name,kind));
    return{n:rows.length,fields:['birth_date',...(list.length?[inc.ph&&'phone',inc.ph&&rows.some(r=>_bdWkWa(r.c))&&'whatsapp',inc.em&&'email'].filter(Boolean):[])]};
  }catch(e){toast(t('bdCkErr'),'error');try{_logError('birthday cake file: '+((e&&e.message)||e),'community',true);}catch(_){}return null;}
  finally{S._bdCkBusy=false;}
}
// The week's people in the Print a week pop-up, each with what goes on the cake and its two files.
function _bdCkWkList(W,get){
  if(!W.rows.length)return'';
  const btn=(id,k)=>`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on(get,id,k)}">${k==='pdf'?'PDF':'JPEG'}</button>`;
  return`<ul class="bd-ck-wk">${W.rows.map(r=>{const ck=_bdCkOf(r.c.id);
    const what=!ck?`<span class="bd-ck-th bd-ck-th0" aria-hidden="true">${_artIcon('cake',16)}</span>`:ck.cake_choice==='pic'?`<img class="bd-ck-th" src="${esc(ck.cake_pic)}" alt="" loading="lazy" decoding="async" crossorigin="anonymous" width="40" height="40">`:`<span class="bd-ck-th bd-ck-th0" aria-hidden="true">${_artIcon('cake',16)}</span>`;
    return`<li class="bd-ck-li">${what}<div class="bd-who-txt"><div class="bd-name">${esc(r.c.name||'')}</div><div class="bd-sub">${esc(_bdDate(r.date,{weekday:'short',day:'numeric',month:'short'}))} · ${esc(t(!ck?'bdCkNoneName':ck.cake_choice==='pic'?'bdCkPic':'bdCkName'))}</div></div><span class="bd-ck-btns">${btn(r.c.id,'pdf')}${btn(r.c.id,'jpg')}${get==='_bdCkGet'?_bdCkDelBtn(r.c):''}</span></li>`;}).join('')}</ul>
    <div class="bd-ck-all"><span class="bd-sub">${esc(t('bdCkAll'))}</span>${btn('all','pdf')}${btn('all','jpg')}</div>`;
}
// ── Print a week of birthdays (Account; the user, 2026-12-31: one customer account prints it as the admins do) ──────────
// Staff's own sheet, cake files and choices (_bdWk*, _bdCk* in peoplemore.js) over a week the database reads for this account
// (customer_birthday_week, which records each read). It lives here, with what it shares, so no other rider's page carries it: the
// page fetches the staff half when it opens (STAFF_ENTRY). A row holds no account id: its place in the week stands for one.
// The sheet and its PDF carry the day, the full name, the Instagram account and the cake, and no mobile number, WhatsApp or email
// (the user, 2027-01-01: "remove email and phone number and whatsapp, only keep full name and insta account"): the database sends
// none of the three (20270101130000), and there is nothing to tick.
async function _bwkOpen(){
  const c=S.loggedIn||getSession();if(!c||!c.session_token||!sb)return;
  await _bwkLoad(c);
  const m=S._bwk,h=document.getElementById('bwk-host');if(_accPage()!=='bdweek'||!h)return;
  if(!m||m.id!==c.id||!m.on){S.accPage=null;_accShow();return;}
  if(document.getElementById('bd-wk-go'))return;
  h.innerHTML=`${_bdWkFields(m.sat||(m.sat=_bdWkSat()),'_bwkPick',true)}
    <button type="button" class="btn-primary acc-save" id="bd-wk-go" disabled data-on-click="${_on('_bwkPrint')}">${_artIcon('print',16)} ${t('repPrintNow')}</button>
    <div id="bd-wk-info" class="bd-wk-info" aria-live="polite"></div>`;
  if(m.W)_bwkPaint();else _bwkPick(m.sat);
}
async function _bwkPick(v){
  const c=S.loggedIn||getSession(),m=S._bwk;if(!c||!m||m.id!==c.id||!/^\d{4}-\d{2}-\d{2}$/.test(String(v||'')))return;
  const n=m.n=(m.n||0)+1;m.sat=v;m.W=null;_bwkPaint();
  let r;try{r=await sb.rpc('customer_birthday_week',{p_id:c.id,p_token:c.session_token,p_sat:v});}catch(e){r={error:e};}
  if(S._bwk!==m||m.n!==n)return; // another Saturday, or another account, meanwhile
  const d=r&&!r.error&&r.data;m.err=!(d&&d.ok===true&&Array.isArray(d.rows));
  if(!m.err){
    const ck=new Map();
    m.W={sun:_isoAddDays(v,-6),sat:v,inc:{ph:false,em:false,ig:true},rows:d.rows.map((x,i)=>{const id=String(i);if(x.cake)ck.set(id,{id,cake_choice:x.cake,cake_pic:x.pic});
      return{date:x.date,c:{id,name:x.name,socials:{instagram:x.instagram}}};})};
    S._bdCk={at:0,busy:false,err:false,m:ck}; // at 0: a staff screen on this device reads its own
  }
  _bwkPaint();
}
function _bwkPaint(){
  const m=S._bwk,i=document.getElementById('bd-wk-info'),b=document.getElementById('bd-wk-go');if(!m||!i||!b)return;
  b.disabled=!(m.W&&m.W.rows.length);
  i.innerHTML=m.W?_bdWkInfoOf(m.W,'_bwkGet'):m.err?`<p role="alert">${t('mbErr')}</p><button type="button" class="btn-secondary" data-on-click="${_on('_bwkPick',m.sat)}">${t('retryBtn')}</button>`:`<p role="status">${t('loadingLabel')}…</p>`;
  if(!m.W)m.err=false;
}
function _bwkGet(what,kind){const m=S._bwk;return m&&m.W?_bdCkMake(m.W,what,kind):null;}
function _bwkPrint(){
  const m=S._bwk,W=m&&m.W;if(!W||!W.rows.length)return;
  // Drawn in a frame out of sight and printed from it, as the staff viewer prints its own: no window for a browser to block. It is in
  // the page's host, so it goes when the account page is drawn again or signed out.
  const h=document.getElementById('bwk-host');if(!h)return;h.querySelectorAll('.bwk-fr').forEach(f=>f.remove());
  const fr=document.createElement('iframe');fr.className='bwk-fr';fr.tabIndex=-1;fr.setAttribute('aria-hidden','true');fr.title=t('bdWkKind');
  fr.addEventListener('load',()=>{const w=fr.contentWindow;if(!w)return;try{w.document.body.style.setProperty('--rp-mw','720px');w.focus();}catch(_){}_printWhenReady(w,400);},{once:true});
  const kind=esc(t('bdWkKind')),range=esc(_bdWkRange(W.sun,W.sat)),o=location.origin;
  fr.srcdoc=`<!DOCTYPE html><html lang="${S.lang}" dir="${_isRtl()?'rtl':'ltr'}" class="rx lk-a"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${kind} ${W.sun} – ${W.sat}</title>
  <link href="${o}/fonts/fonts.css" rel="stylesheet"><link href="${o}/report.css?v=${REPORT_CSS_V}" rel="stylesheet"></head><body>
  <header class="rx-hd"><img class="rx-logo" src="${o}/logo-dark.png?v=2" alt="MicroMobility"><span class="rx-k">${kind}</span></header>
  <div class="rx-title"><h1>${range}</h1></div><main class="rx-main">${_bdWkBody(W)}</main>
  <footer class="rx-foot"><span>MicroMobility &middot; ${kind}</span></footer></body></html>`;
  h.appendChild(fr);
}

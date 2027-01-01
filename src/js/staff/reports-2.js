// ── Analytics > Reports (2026-10-09, M15) ───────────────────────────────────────────────────────────
// The database writes a close-out after every ride day (01:00 KSA) and a KPI summary every Saturday morning
// (report_snapshots, migration 20261009181000; there is no e-mail). This is their inbox: open one, print it,
// or send it on WhatsApp. Read when the view opens and kept for two minutes; without the table it says the
// database update is pending. Admins can write today's close-out now (report_snapshot_make).
// ── The Reports section (S5, 2026-11-13, the reports rework) ─────────────────────────────────────────────────────────
// Every report in one place (Q11: they stay in their own sections too). Every staff account has it (F3), and it lists
// the reports of the sections that account can open; a report that is all money only for admins (F1). Search,
// favourites kept with the account (staff prefs state.repfav, any device), the reports printed lately, the automatic
// ones (the nightly close-out, the Saturday KPI week, and from December the month and each company's month-end bill,
// S8, all with how they compare, S7), and the history: every report's number, who made it and when, and Reprint (F4: a
// money report's exact page as printed; any other made again with today's data in its own section).
// A report opens from its own section's code: a card that needs a session picks it here, then the report's own dialog
// opens there (a part's printing code is only reached through its entry, so nothing of it moves into the core).
function _rp2(){return S._rp2||(S._rp2={q:'',area:'all',log:null,logErr:false,logAt:0,busy:false,open:''});}
const RP2_AREAS=[['rides','rp2Rides'],['money','rp2Money'],['people','rp2People'],['events','rp2Events']];
// [id, area, its name now, its section, the session it needs ('' none; any / sat / run / race / ptn), open(sid), 1 when open
// draws the report at once (no builder or section to make it in first: its PDF button saves it straight away, _rp2Run)]
function _rp2Cat(){
  const sess=(sid,then)=>{if(!_deskTabOk('queue')){toast(t('adminOnlyMsg'),'error');return;}S.sfSession=sid;if(S.staffTab!=='queue')setStaffTab('queue',{sid});return then();}; // {sid}: opening Bookings goes back to the current session, and the report printed that one, not the one picked // an account without Bookings: setStaffTab bounces it, and the report must not open after
  return[
    ['session','rides',()=>t('printReportTitle'),'queue','any',sid=>sess(sid,()=>showPrintReportOptions())],
    ['roster','rides',()=>t('rp2Roster'),'queue','sat',sid=>sess(sid,()=>showPrintReportOptions())],
    ['run','rides',()=>t('rp2Run'),'queue','run',sid=>sess(sid,()=>showPrintReportOptions())],
    ['sela','rides',()=>t('selaRepBtn'),'queue','run',sid=>sess(sid,()=>printSelaReport()),1],
    ['ridecode','rides',()=>t('satcRep'),'queue','sat',sid=>sess(sid,()=>_satcRepOpen(sid,'')),1], // a Saturday ride's riders under each ride code (2026-12-08)
    ['codeacc','rides',()=>t('scbTitle'),'queue','',()=>_scbOpen('','')], // the accounts that booked with each Saturday ride code, a builder over every Saturday ride (2026-12-09)
    ['day','rides',()=>t('daySheetTitle'),'queue','',()=>printDaySheet(),1],
    ['deskrep','rides',()=>t('scmRep'),'queue','any',sid=>_scmRepOpen(sid),1], // how the desk did on a ride: ways in, seconds, failed scans (sc M04)
    ['satci','rides',()=>t('srrTitleCi'),'analytics','',()=>_srrOpen('checked_in'),1],
    ['satmx','rides',()=>t('srrTitleMx'),'analytics','',()=>_srrOpen('mixed'),1],
    ['satride','rides',()=>t('srrTitle'),'analytics','',()=>_srrOpen('all'),1],
    ['lead','rides',()=>t('n6rLeadSheet'),'sessions','any',sid=>_rpAsk('lead',sid,()=>setStaffTab('sessions')),1],
    ['close','money',()=>t('closeoutTitle'),'cashier','any',sid=>{const was=S._ctSession;S._ctSession=sid;try{return printCloseout();}finally{S._ctSession=was;}},1],
    ['bill','money',()=>t('ridersReport'),'queue','',()=>{S.queueView='petromin';setStaffTab('queue');setTimeout(()=>{try{openRidersReport();}catch(_){}},60);}],
    ['z','money',()=>t('tillZ'),'history','',()=>_rpAsk('z','',()=>{S.histView='till';setStaffTab('history');}),1],
    ['exc','money',()=>t('exTitle'),'history','',()=>_rpAsk('exc','',()=>{S.histView='exceptions';setStaffTab('history');}),1],
    ['acct','money',()=>t('amAcT'),'reports','',()=>_dmoAcOpen(),0,1], // a month in one workbook for the accountant (2026-12-30); 1: Excel, so no PDF button
    ['pay','money',()=>t('rp2Pay'),'team','',()=>{S.teamView='parttimers';setStaffTab('team');}],
    ['acc','people',()=>t('acrTitle'),'community','',()=>showAccountReportOptions()],
    ['rate','people',()=>t('rrKind'),'analytics','',()=>{_rpAsk('rate','',()=>{S.anView='ratings';setStaffTab('analytics');});}],
    ['bf','people',()=>t('bfRepKind'),'analytics','',()=>{_rpAsk('bf','',()=>{S.anView='ratings';setStaffTab('analytics');});}],
    ['height','people',()=>t('anHeightReport'),'analytics','',()=>_rpAsk('height','',()=>{S.anView='ridership';setStaffTab('analytics');}),1], // the view with the riders' heights: it opened on whichever view was used last (2026-12-30)
    ['bday','people',()=>t('bdWkKind'),'community','',()=>{_rpAsk('bday','',()=>_pplGo('community','birthdays'));}],
    ['vol','people',()=>t('zbTitle'),'volunteers','',()=>{_rpAsk('vol','',()=>setStaffTab('volunteers'));}],
    ['vl','events',()=>t('vrbTitle'),'queue','race',sid=>sess(sid,()=>_vrbOpen(sid))],
    ['vlrc','events',()=>t('vrbRcTitle'),'queue','race',sid=>sess(sid,()=>printVlReceipts(sid)),1],
    ['ptn','events',()=>t('rp2Ptn'),'queue','ptn',sid=>sess(sid,()=>_prbOpen(sid))],
    ['merch','money',()=>t('mrbTitle'),'merch','',()=>_mrbOpen()],
    ['merchrel','money',()=>t('mrlRepT'),'merch','',()=>_mrlGo()], // Merch > Releases: who took what, each release's PDF, Excel and CSV (2026-12-30)
    ['bikeprice','rides',()=>t('bprTitle'),'queue','',()=>_bprOpen()], // every session's bike types, sizes and prices (2026-12-03)
    ['water','rides',()=>t('wtrReport'),'queue','',()=>_wtrReport()], // each session's water: taken, left over, used, by brand (2027-01-01)
  ];
}
// A report drawn by its own section's code: the section opens, and its code draws the report once it has what it needs
// (_rpRun, in the core). The promise ends when it is drawn, or after 20 seconds without it.
function _rpAsk(k,sid,go){return new Promise(ok=>{S._rpGo={k,sid,at:Date.now(),ok};setTimeout(ok,20000);go();});}
// The two that can only lead elsewhere, last and saying where: a part-timer's slip is made per person in Team, a release's
// lists stand on the release in Merch.
const RP2_AWAY={pay:1,merchrel:1};
// The session a card opens on: the last one held for the close-out, the next one for the lead's sheet.
function _rp2Def(id){
  if(id!=='close'&&id!=='lead')return'';
  const td=todayStr(),d=s=>String(s.session_date||s.id).slice(0,10),l=_rp2Sessions('any').filter(s=>!s.cancelled_at&&(id==='close'?d(s)<=td:d(s)>=td)).sort((a,b)=>id==='close'?d(b).localeCompare(d(a)):d(a).localeCompare(d(b)));
  return l.length?String(l[0].id):'';
}
function _rp2Ok(c){return (!REPORT_MONEY[c[0]]||isAdmin())&&_deskTabOk(c[3]);}
// 'sat' (the Saturday roster) lists Saturday Social Rides alone (the user, 2026-11-20: "in saturday roster report let the
// session selector only include saturday social rides"): it listed every community session, swims, Petromin nights,
// Run for Her and yoga among them.
function _rp2Sessions(kind){
  const qb=kind==='ptn'?_qBySession():null;
  const l=(S.sessions||[]).filter(s=>s&&s.status!=='deleted'&&(kind==='any'||kind==='sat'&&_rideKind(s)==='saturday'||kind==='run'&&_isRun(s)||kind==='race'&&_isRace(s)||kind==='ptn'&&(qb.get(s.id)||[]).some(e=>e.partner)))
    .sort(_sessOrder);
  // Today's and the coming ones come first, then the past: keep some of both, so a long run of coming sessions never
  // pushes yesterday's ride off the list (bug hunt 2026-12-09, app68-1).
  const td=_sessOrderToday(),fu=l.filter(x=>String(x.session_date||x.id).slice(0,10)>=td).length,keep=Math.min(fu,40);
  return l.slice(0,keep).concat(l.slice(fu,fu+80-keep));
}
function _rp2Fav(id){const f=new Set(_pref('state.repfav',[])||[]);if(f.has(id))f.delete(id);else f.add(id);_prefSet('state.repfav',[...f].slice(0,40));renderReports();}
function _rp2Set(k,v){const R=_rp2();R[k]=v;renderReports();}
let _rp2T=0;function _rp2Search(v){const R=_rp2();R.q=String(v||'');clearTimeout(_rp2T);_rp2T=setTimeout(()=>{_rp2Paint(true);},140);}
function _rp2Run(id,pdf,btn){
  const c=_rp2Cat().find(x=>x[0]===id);if(!c)return;
  if(!_rp2Ok(c)){toast(t('adminOnlyMsg'),'error');return;}
  let sid='';
  // The tapped card's own list: a favourite is drawn twice on All (Favourites, then its area), and the first card's
  // list answered for both (full review 2026-12-22, app73-1).
  if(c[4]){const card=btn&&btn.closest?btn.closest('.rp2-card'):null,sel=(card&&card.querySelector('.rp2-pick select'))||document.getElementById('rp2-s-'+id);sid=sel?sel.value||'':(_rp2().pick||{})[id]||'';if(!sid){toast(t('rp2Pick'),'info');return;}}
  S._rxAuto=null; // Open shows its report, whatever an earlier PDF button was waiting for
  if(!pdf){c[5](sid);return;}
  // PDF (the user, 2026-11-20: "in reports page add a download pdf button besides each open button", then "call it pdf
  // without download"): the card's Open, with the report it draws saved as a PDF instead of shown: _rxView draws it on a
  // hidden sheet and runs the viewer's own PDF (the report's number, a history line "PDF"), then the sheet goes. A report
  // drawn at once (c[6]) is saved at once, the button busy meanwhile; one made in a builder or in its own section first is
  // saved when it is made there, within five minutes, while that section stays open (setStaffTab) and until Open is used
  // again.
  const A=S._rxAuto={until:Date.now()+300000,tab:''};
  if(c[6]&&btn){btn.disabled=true;btn.setAttribute('aria-busy','true');}
  let p;try{p=c[5](sid);}catch(e){S._rxAuto=null;_rp2PdfIdle();throw e;}
  if(S._rxAuto===A)A.tab=S.staffTab; // the section its report is made in (a builder's dialog sits over the tab it opened on)
  if(c[6]){Promise.resolve(p).catch(()=>{}).then(()=>{if(S._rxAuto===A)S._rxAuto=null;if(!(S._rxv&&S._rxv.auto))_rp2PdfIdle();});return;} // no report came (no ride today, a failed read): none is saved later by surprise
  if(S._rxAuto===A)toast(t('rp2PdfNext'),'info');
}
function _rp2PdfIdle(){document.querySelectorAll('#tab-reports .rp2-pdf[aria-busy]').forEach(b=>{b.disabled=false;b.removeAttribute('aria-busy');});}
// the history: the latest 150 lines this account may read (a money line is an admin's)
async function _rp2LogLoad(force){
  const R=_rp2();if(!sb||R.busy)return;
  if(!force&&(R.log||R.logErr)&&Date.now()-R.logAt<60000)return;
  R.busy=true;
  let r;try{r=await sb.from('report_log').select('id,no,report,title,money,via,rows,by_user,by_name,at,opts').order('at',{ascending:false}).limit(150);}catch(e){r={error:e};}
  R.busy=false;R.logAt=Date.now();
  if(r.error){R.logErr=true;R.missing=_rpcAbsent(r.error)||/PGRST205|42P01/.test(String(r.error.code||''));}else{R.log=r.data||[];R.logErr=false;R.missing=false;}
  if(S.view==='staff'&&S.staffTab==='reports')_rp2Paint();
}
function _rp2LogRetry(){_rp2LogLoad(true);_rp2Paint();} // busy at once, so the history shows Loading until the read answers
async function _rp2Reprint(id){
  const R=_rp2(),x=(R.log||[]).find(l=>String(l.id)===String(id));if(!x)return;
  const c=_rp2Cat().find(k=>k[0]===x.report);
  if(c&&!_rp2Ok(c)){toast(t('adminOnlyMsg'),'error');return;} // a colleague's line from a section this account cannot open, as Open refuses it
  if(x.money){
    if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
    let r;try{r=await sb.from('report_copies').select('html').eq('log_id',x.id).maybeSingle();}catch(e){r={error:e};}
    if(r&&!r.error&&r.data&&r.data.html){_rxView(r.data.html,{no:x.no});return;}
    toast(t('rp2NoCopy'),'info');return; // never remade with today's figures under the old number
  }
  if(!c){toast(t('rp2NoCopy'),'info');return;}
  const sid=x.opts&&x.opts.sid;
  if(c[4]&&sid&&_sessGet(sid)){c[5](sid);return;}
  if(c[4]){R.area=c[1];R.q='';renderReports();setTimeout(()=>{const el=document.querySelector(`[data-rp2="${c[0]}"]`);if(el)el.scrollIntoView({block:'center'});},50);return;}
  c[5]('');
}
function _rp2Me(){try{return localStorage.getItem('cq_role_uid')||'';}catch(_){return'';}}
// The session picked in a card, kept: the body is drawn again when the history or the automatic ones come in.
function _rp2Pick(id,v){
  const R=_rp2();v=String(v||'');(R.pick||(R.pick={}))[id]=v;
  document.querySelectorAll('#rp2-body .rp2-card .rp2-pick select').forEach(s=>{if(s.closest('.rp2-card').getAttribute('data-rp2')===id&&s.value!==v){s.value=v;_spkSync(s);}}); // the same report's other card (Favourites and its area)
}
function _rp2Name(id){const c=_rp2Cat().find(k=>k[0]===id);return c?c[2]():id;}
function _rp2Card(c,fav,top){
  const on=fav.has(c[0]),list=c[4]?_rp2Sessions(c[4]):null,pk=(_rp2().pick||{})[c[0]]??_rp2Def(c[0]),off=list&&!list.length?' disabled':'';
  const pick=list?(list.length?_spk(`<select id="rp2-s${top?'f':''}-${c[0]}" class="filter-select" aria-label="${esc(t('rp2Pick'))}" data-on-change="${_on('_rp2Pick',c[0],_P('value'))}"><option value="">${esc(t('rp2Pick'))}</option>${list.map(s=>`<option value="${esc(s.id)}"${pk&&String(s.id)===pk?' selected':''}>${esc(_sessLabel(s))}</option>`).join('')}</select>`):`<span class="rp2-none">${esc(t('rp2NoSess'))}</span>`):'';
  return`<div class="rp2-card" data-rp2="${c[0]}">
    <div class="rp2-ch"><b class="rp2-nm">${esc(c[2]())}</b>${REPORT_MONEY[c[0]]?`<span class="rp2-tag">${esc(t('rp2AdminTag'))}</span>`:''}<button type="button" class="rp2-fav" aria-pressed="${on}" aria-label="${esc(t(on?'rp2FavOff':'rp2FavOn'))}" data-on-click="${_on('_rp2Fav',c[0])}">${_artIcon('star',15)}</button></div>
    <span class="rp2-where">${esc(t(SECTION_KEY[c[3]]||'tabReports'))}</span>
    ${pick?`<div class="rp2-pick">${pick}</div>`:''}
    ${RP2_AWAY[c[0]]?`<div class="rp2-acts"><button type="button" class="btn-sm btn-secondary rp2-go" data-on-click="${_on('_rp2Run',c[0],0,_EL)}">${esc(t('a6RpGo').replace('{0}',()=>t(SECTION_KEY[c[3]])))} <span aria-hidden="true" class="dash-go">›</span></button></div></div>`:`<div class="rp2-acts"><button type="button" class="btn-sm btn-secondary rp2-go"${off} aria-label="${esc(t('rp2OpenA').replace('{0}',()=>c[2]()))}" data-on-click="${_on('_rp2Run',c[0],0,_EL)}">${esc(t('rp2Open'))}</button>${c[7]?'':`<button type="button" class="btn-sm btn-secondary rp2-pdf"${off} aria-label="${esc(t('rp2PdfA').replace('{0}',()=>c[2]()))}" data-on-click="${_on('_rp2Run',c[0],1,_EL)}">${_artIcon('download',12)} PDF</button>`}</div></div>`}`;
}
function _rp2HistHtml(n){
  const R=_rp2();
  if(R.missing)return _emptyState(t('dbPending'));
  if(!R.log)return R.logErr&&!R.busy?_loadErr(t('errConnection'),_on('_rp2LogRetry')):skeletonList();
  const rows=R.log.slice(0,n||150);if(!rows.length)return _emptyState(t('rp2HistNone'),{icon:'clock'});
  const via={print:t('repPrintNow'),pdf:'PDF',share:t('rxShare'),xlsx:'Excel',csv:'CSV'},cat=_rp2Cat(),may=x=>{const c=cat.find(k=>k[0]===x.report);return!c||_rp2Ok(c);};
  return`<div class="table-wrapper rp2-tw"><table class="t-cards rp2-hist"><thead><tr><th>${t('rxNo')}</th><th>${t('rp2HReport')}</th><th>${t('rp2HTitle')}</th><th>${t('repPreparedBy')}</th><th>${t('rp2HWhen')}</th><th>${t('rp2HVia')}</th><th></th></tr></thead><tbody>${
    rows.map(x=>`<tr><td class="rp2-no"><bdi>${esc(x.no)}</bdi></td><td>${esc(_rp2Name(x.report))}</td><td class="rp2-ttl">${esc(x.title||'')}</td><td>${esc(x.by_name||'—')}</td><td><bdi>${esc(_rxWhen(new Date(x.at)))}</bdi></td><td>${esc(via[x.via]||x.via||'')}</td>
      <td>${may(x)?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_rp2Reprint',x.id)}" title="${esc(t(x.money?'rp2Copy':'rp2Today'))}">${esc(t('rp2Reprint'))}</button>`:''}</td></tr>`).join('')}</tbody></table></div>`;
}
function renderReports(){
  const el=document.getElementById('tab-reports');if(!el)return;
  const R=_rp2();if(S._rp2Want){R.area=S._rp2Want;R.q='';S._rp2Want='';}_rp2LogLoad(false);if(isAdmin())_rpiLoad(false); // the bell's close-out opens the automatic ones
  el.innerHTML=`${_secHead(t('tabReports'),'','','rp2-head')}
    <div class="rp2-bar"><label class="rp2-q search-wrap"><span class="sr-only">${t('rp2Search')}</span>${_artIcon('search',13)}<input type="search" id="rp2-q" class="search-input" placeholder="${esc(t('rp2Search'))}" value="${esc(R.q)}" data-on-input="${_on('_rp2Search',_P('value'))}"></label>
      <div class="filter-row rp2-areas sec-tabs" role="group" aria-label="${esc(t('rp2Areas'))}">${[['all','filterAll'],...RP2_AREAS,...(isAdmin()?[['auto','rp2Auto']]:[]),['hist','rp2Hist']].map(([k,l])=>`<button type="button" class="filter-pill${R.area===k?' active':''}" aria-pressed="${R.area===k}" data-on-click="${_on('_rp2Set','area',k)}">${t(l)}</button>`).join('')}</div></div>
    <div id="rp2-body"></div>`;
  _rp2Paint();
}
function _rp2Paint(keepFocus){
  const h=document.getElementById('rp2-body');if(!h)return;
  const R=_rp2(),q=R.q.trim().toLocaleLowerCase(),fav=new Set(_pref('state.repfav',[])||[]);
  const cat=_rp2Cat().filter(_rp2Ok).filter(c=>!q||_sxHit([c[2](),t(SECTION_KEY[c[3]]||'')],q));
  const grid=(list,top)=>`<div class="rp2-grid">${list.map(c=>_rp2Card(c,fav,top)).join('')}</div>`;
  let out='';
  if(R.area==='hist')out=`<h2 class="rp2-h">${t('rp2Hist')}</h2>${_rp2HistHtml()}`;
  else if(R.area==='auto')out=_rpiInboxHtml();
  else{
    if(R.area==='all'&&!q){
      const f=cat.filter(c=>fav.has(c[0]));if(f.length)out+=`<h2 class="rp2-h">${t('rp2Fav')}</h2>${grid(f,1)}`;
      const me=_rp2Me(),mine=(R.log||[]).filter(x=>me&&x.by_user===me).slice(0,5);
      if(mine.length)out+=`<h2 class="rp2-h">${t('rp2Recent')}</h2><ul class="rp2-recent">${mine.map(x=>`<li><button type="button" class="rp2-rc" data-on-click="${_on('_rp2Reprint',x.id)}"><b>${esc(_rp2Name(x.report))}</b><span>${esc(x.title||'')}</span><bdi>${esc(x.no)}</bdi></button></li>`).join('')}</ul>`;
    }
    RP2_AREAS.filter(([k])=>R.area==='all'||R.area===k).forEach(([k,l])=>{const list=cat.filter(c=>c[1]===k&&!RP2_AWAY[c[0]]);if(list.length)out+=`<h2 class="rp2-h">${t(l)}</h2>${grid(list)}`;});
    {const list=cat.filter(c=>RP2_AWAY[c[0]]&&(R.area==='all'||R.area===c[1]));if(list.length)out+=`<h2 class="rp2-h" id="rp2-away">${t('a6RpAway')}</h2>${grid(list)}`;}
    if(!out)out=_emptyState(t('rp2None'),{icon:'search'});
    if(R.area==='all'&&!q&&isAdmin())out+=`<div class="rp2-auto">${_rpiInboxHtml()}</div>`;
  }
  h.innerHTML=out;_cssvApply(h);
  if(keepFocus){const i=document.getElementById('rp2-q');if(i&&document.activeElement!==i){i.focus();try{i.setSelectionRange(i.value.length,i.value.length);}catch(_){}}}
}

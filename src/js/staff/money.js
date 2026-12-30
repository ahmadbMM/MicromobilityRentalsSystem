// ── Logs: shared audit trail ──
// Reads the staff_actions table (all devices) and merges the local device log as a fallback,
// deduping this device's mirrored writes by minute+text. The table may not exist yet: local-only then.
// Paged on the server (2026-10-09, M2): a page of LOG_PAGE lines in the chosen date range, newest
// first, and Load more asks for the page before the last line held (by time, then id). It used to read
// the newest 400 and stop. With the columns of 20261009150000 each line also carries the account that
// sent it (user_id, named through staff_people) and what it was about (kind, entity, entity_id, amount).
const LOG_PAGE=200;
let _dbLogBusy=false;
function _logRange(){
  const d=S._logDay||'all',T=todayStr(),Y=fmtDate(new Date(Date.now()-864e5));
  if(d==='today')return{from:T,to:T};if(d==='yesterday')return{from:Y,to:Y};
  if(d==='7')return{from:fmtDate(new Date(Date.now()-6*864e5)),to:T};
  if(d==='30')return{from:fmtDate(new Date(Date.now()-29*864e5)),to:T};
  if(d==='custom')return{from:S._logFrom||'',to:S._logTo||''};
  return{from:'',to:''};
}
const _ksaStartIso=d=>new Date(d+'T00:00:00+03:00').toISOString();
// A from / to pair read off two date boxes: a cleared or unreadable box takes its report's own default (2026-10-27: a
// cleared box made toISOString throw "Invalid time value", and the report said Loading for good).
function _rangeFix(o,backDays){
  const ok=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))&&!isNaN(Date.parse(v+'T00:00:00+03:00'));
  if(!ok(o.from))o.from=fmtDate(new Date(Date.now()-backDays*864e5));
  if(!ok(o.to))o.to=todayStr();
  return o;
}
// The pair as a report reads it: From after To the other way round, not an empty report (full review 2026-12-22, design-staff-7).
// The boxes keep what was typed: swapped there on the first box changed, From = 10 Dec over 1 - 30 Nov and then To = 20 Dec
// gave 30 Nov - 20 Dec (full review 2026-12-25).
function _rngOrd(o){return o.from&&o.to&&o.to<o.from?{from:o.to,to:o.from}:{from:o.from,to:o.to};}
const _ksaEndIso=d=>new Date(new Date(d+'T00:00:00+03:00').getTime()+864e5).toISOString();
function _dbLogRow(r){return{id:r.id,cid:r.client_id||null,at:r.at,ts:new Date(r.at).getTime()||0,label:r.action||'',by:r.who||'Staff',uid:r.user_id||null,p:_lgwRead(r.view),m:(r.entity||r.kind)?{kind:r.kind||null,entity:r.entity||null,entity_id:r.entity_id||null,amount:r.amount==null?null:Number(r.amount)}:null};}
async function _loadDbLogs(older){
  if(_dbLogBusy||!sb)return;
  const rg=_logRange(),rk=rg.from+'~'+rg.to;
  if(!older&&S._dbLog&&S._dbLogKey===rk&&Date.now()-(S._dbLogAt||0)<60000)return; // 60s cache so re-renders don't hammer the DB
  // After a failed read, wait before asking again: the redraw below calls back here, and with
  // nothing cached a failure looped read-redraw-read for as long as the device was offline.
  if(!older&&Date.now()-(S._dbLogFailAt||0)<30000&&S._dbLogKey===rk)return;
  _dbLogBusy=true;let got=false;
  try{
    const run=cols=>{
      let q=sb.from('staff_actions').select(cols).order('at',{ascending:false});
      if(cols.indexOf('id')===0)q=q.order('id',{ascending:false});
      if(rg.from)q=q.gte('at',_ksaStartIso(rg.from));
      if(rg.to)q=q.lt('at',_ksaEndIso(rg.to));
      const last=older&&(S._dbLog||[])[S._dbLog.length-1];
      if(last&&last.at)q=last.id!=null?q.or(`at.lt."${last.at}",and(at.eq."${last.at}",id.lt.${Number(last.id)})`):q.lt('at',last.at);
      return q.limit(LOG_PAGE);
    };
    const C='id,at,action,who,view,user_id,kind,entity,entity_id,amount';
    let res=S._saCols===false?null:await run(C+(S._saCid===false?'':',client_id'));
    if(res&&res.error&&S._saCid!==false&&/client_id/.test(res.error.message||'')){S._saCid=false;res=await run(C);} // before 20261111180100
    if(!res||(res.error&&/42703|PGRST204|column/i.test(String(res.error.code||'')+' '+String(res.error.message||'')))){if(res)S._saCols=false;res=await run('id,at,action,who,user_id');}
    const{data,error}=res;
    if(!error&&Array.isArray(data)){
      const rows=data.map(_dbLogRow);
      let kept=false;
      if(older){const ids=new Set((S._dbLog||[]).map(r=>r.id));S._dbLog=(S._dbLog||[]).concat(rows.filter(r=>!ids.has(r.id)));}
      else{
        // The pages Load more brought stay below the new first page, as _cactLoad keeps them (bug hunt 2026-11-10): the
        // read a minute on used to drop them. Only where the new page reaches into them, so no gap is left between.
        const was=S._dbLogKey===rk?(S._dbLog||[]):[],ids=new Set(rows.map(r=>r.id)),edge=rows[rows.length-1];
        const tail=edge&&was.some(r=>ids.has(r.id))?was.filter(r=>!ids.has(r.id)&&_cactBefore(r,edge)):[];
        kept=tail.length>0;S._dbLog=rows.concat(tail);S._dbLogAt=Date.now();S._dbLogKey=rk;
      }
      if(!kept)S._dbLogEnd=data.length<LOG_PAGE; // a tail kept: the end is still where Load more found it
      got=true;
      if(rows.some(r=>r.uid)&&!S._people)_staffPeopleLoad().then(()=>{if(S.view==='staff'&&S.staffTab==='history'&&S.histView==='log')renderLogs();});
    }
  }catch(_){}
  _dbLogBusy=false;
  if(!got){S._dbLogFailAt=Date.now();S._dbLogKey=rk;
    // Load more disabled its button for the read: drawn again, it can be tapped once more (the first-page
    // read just failed is not asked again for 30 s, so this redraw does not loop)
    if(older&&S.view==='staff'&&S.staffTab==='history'&&S.histView==='log'){renderLogs();toast(t('errConnection'),'error');}
    return;}
  if(S.view==='staff'&&S.staffTab==='history'&&S.histView==='log')renderLogs();
}
// Staff accounts by id (staff_people, 20261009150000): the verified name beside a log line, an audit row
// and the Team report. A database before the function leaves the map empty and the lines name the device's operator.
async function _staffPeopleLoad(){
  if(S._people&&Date.now()-(S._peopleAt||0)<600000)return S._people;
  if(S._peopleP)return S._peopleP;
  S._peopleP=(async()=>{
    try{const r=await sb.rpc('staff_people');if(!r.error&&Array.isArray(r.data)){S._people=Object.fromEntries(r.data.map(p=>[p.user_id,p]));S._peopleAt=Date.now();}else if(r.error)S._peopleAt=Date.now(),S._people=S._people||{};}catch(_){}
    S._peopleP=null;return S._people||{};
  })();
  return S._peopleP;
}
function _personName(uid,email){const p=uid&&S._people&&S._people[uid];return p?(p.name||p.email||''):(email||'');}
// Opens what a log line was about (its entity and id); a line about several opens the first.
function _logOpen(entity,id){
  const first=String(id||'').split(',')[0];if(!first)return;
  if(entity==='booking'){if(getQueue().some(e=>e.id===first))showBookingEditModal(first);else openAuditPanel('queue_entries',[first],'#');return;}
  if(entity==='customer'){openAccountHistory(first);return;}
  if(entity==='bike'){if(getBikes().some(b=>b.id===first))openBikeProfile(first);else openAuditPanel('bikes',[first],'');return;}
  if(entity==='receipt'){const ids=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===first).map(r=>r.id);openAuditPanel('cashier_sales',ids.length?ids:[first],t('cashReceiptWord'));return;}
  if(entity==='session'){openAuditPanel('sessions',[first],shortDate(first));return;}
  if(entity==='till'){S.histView='till';renderHistory();}
}
// Category of a log line, matched bilingually (labels are stored in whichever UI language was active when written)
function _logCatOf(lbl,m){
  const s=(lbl||'').toLowerCase();
  if((m&&m.kind==='whatsapp')||/^whatsapp: /.test(s))return'wa'; // a WhatsApp opened to a rider (s10b, extras): its own pill
  if(/login|logged|logout|unlock|password|account|switched|\u062f\u062e\u0648\u0644|\u062e\u0631\u0648\u062c|\u0643\u0644\u0645\u0629|\u062d\u0633\u0627\u0628|\u0641\u062a\u062d|\u062a\u062d\u0648\u064a\u0644/.test(s))return'auth';
  if(/bike|fleet|retire|maintenance|\u062f\u0631\u0627\u062c\u0629|\u0623\u0633\u0637\u0648\u0644|\u0635\u064a\u0627\u0646\u0629/.test(s))return'bike';
  if(/inventory|stock|item|reorder|\u0645\u062e\u0632\u0648\u0646|\u0639\u0646\u0635\u0631/.test(s))return'inv';
  if(/paid|payment|refund|price|receipt|sale|discount|\u062f\u0641\u0639|\u0645\u062f\u0641\u0648\u0639|\u0627\u0633\u062a\u0631\u062f\u0627\u062f|\u0633\u0639\u0631|\u0641\u0627\u062a\u0648\u0631\u0629|\u0628\u064a\u0639|\u062e\u0635\u0645/.test(s))return'pay';
  if(/book|cancel|no-?show|check|queue|promot|waitlist|renumber|session|rider|\u062d\u062c\u0632|\u0625\u0644\u063a\u0627\u0621|\u062d\u0636\u0648\u0631|\u062a\u0633\u062c\u064a\u0644|\u0637\u0627\u0628\u0648\u0631|\u062a\u0631\u0642\u064a\u0629|\u0627\u0646\u062a\u0638\u0627\u0631|\u062c\u0644\u0633\u0629|\u0631\u0627\u0643\u0628|\u0631\u0642\u0645/.test(s))return'book';
  return'other';
}
const _LOG_CATS=[['pay','logCatPay'],['book','logCatBook'],['bike','logCatBike'],['inv','logCatInv'],['auth','logCatAuth'],['wa','logCatWa'],['other','logCatOther']];
// Finds the still-reversible action (from this session's S.actionLog) that a displayed
// log row corresponds to, matched by exact label + closest timestamp. Returns null for
// text-only/past entries whose reversal function no longer exists (can't be undone).
function _undoableFor(item){
  if(!item)return null;
  // By its client id (staff round s10). A line with an id no action here has is another desk's (or one with no undo): it
  // never borrows this device's reversal by its words (bug hunt 2026-11-18).
  if(item.cid){const a=(S.actionLog||[]).find(a=>a&&a.cid===item.cid);return a&&!a.undone&&typeof a.fn==='function'?a:null;}
  // Within a minute of the line, as its mirror is matched (renderLogs' _mirrored): the same words from another desk or
  // day showed Undo too, and it reversed this device's action, not the line tapped (bug hunt 2026-11-11).
  const cands=(S.actionLog||[]).filter(a=>a&&!a.undone&&typeof a.fn==='function'&&a.label===item.label&&Math.abs((a.timestamp||0)-(item.ts||0))<60000);
  if(!cands.length)return null;
  return cands.reduce((best,a)=>Math.abs((a.timestamp||0)-(item.ts||0))<Math.abs((best.timestamp||0)-(item.ts||0))?a:best);
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderLogs_1(event,el,a0){S._logCat=a0;renderLogs()}
function _on_renderLogs_2(event,el){S._logSearch=el.value;_debRender('log',renderLogs)}
function _on_renderLogs_3(event,el){S._logDay=el.value;if(el.value==='custom'&&!S._logFrom){S._logFrom=fmtDate(new Date(Date.now()-6*864e5));S._logTo=todayStr();}renderLogs()}
function _on_renderLogs_5(event,el,a0){S[a0]=el.value;renderLogs()}
function _on_renderLogs_6(event,el){el.disabled=true;_loadDbLogs(true)}
function _on_renderLogs_4(event,el){S._logOp=el.value;renderLogs()}
function renderLogs(){
  _stLoad('logs');
  const el=document.getElementById('hist-log-host')||document.getElementById('tab-logs');if(!el)return;
  try{_loadDbLogs();}catch(_){}
  const fmtT=ts=>`<bdi>${fmt12h(_fmtD(new Date(ts),{timeZone:KSA_TZ,hour12:false,hour:'2-digit',minute:'2-digit'},'en-GB'))}</bdi>`; // 12-hour on screen like every other time (2026-10-09); the CSV keeps 24-hour
  // This device's own lines are mirrored into staff_actions: a local line is dropped when the shared table holds its
  // client id (staff round s10, item 38; it was matched by its words within a minute, which dropped or doubled a line
  // when two desks logged the same action in that minute). A line from before the ids still goes against ONE shared
  // line without an id, same words within a minute, one for one; shared lines without an id are all shown.
  const _ids=new Set(),_pool=new Map();
  (S._dbLog||[]).forEach(r=>{if(r.cid){_ids.add(r.cid);return;}const k=r.label||'';if(!_pool.has(k))_pool.set(k,[]);_pool.get(k).push(r.ts||0);});
  const _mirrored=i=>{
    if(i.cid)return _ids.has(i.cid);
    const a=_pool.get(String(i.label||'').slice(0,300));if(!a)return false; // the shared table keeps the first 300 characters
    let bi=-1,bd=60000;a.forEach((ts,j)=>{const d=Math.abs(ts-(i.ts||0));if(d<bd){bd=d;bi=j;}});
    if(bi<0)return false;a.splice(bi,1);return true;
  };
  const all=[...(S._dbLog||[]),...(S.fullLog||[]).filter(i=>!_mirrored(i)).map(i=>({ts:i.ts,cid:i.cid||null,label:i.label,p:i.p||null,by:i.by||'',m:i.m?{kind:i.m.kind,entity:i.m.entity,entity_id:i.m.entity_id,amount:i.m.amount}:null}))]
    .sort((a,b)=>(b.ts||0)-(a.ts||0)).map(i=>{const f=/^(Business settings:|Fare )/.test(i.label||'')&&globalThis['_stg'+'Line'];if(typeof f==='function')return{...i,raw:i.label,label:f(i.label)};const w=_lgwSay(i.p,i.label);return w===i.label?i:{...i,raw:i.label,label:w};}); // each line in the reader's language from its parts; a setting or a fare, in the reader's words (settings-5.js)
  // Lines undone from the Log on any device: the undo's own line is 'u:<the line's key>' (D1).
  const _undone=new Set([...all.map(i=>i.cid).filter(c=>c&&c.startsWith('u:')).map(c=>c.slice(2)),...Object.keys(S._luDone||{})]);
  const opBar=`<div class="lg-op">
      <span class="lg-op-lbl">${t('logsOperator')}</span>
      <strong class="op-cur">${esc(_opName())||'—'}</strong><button type="button" class="btn-sm btn-muted" data-on-click="${_on("setStaffTab","settings")}">${t('opChange')}</button>
      ${isAdmin()?`<button class="btn-sm btn-muted lg-fs12" data-on-click="${_on("fixDuplicateQNums")}">${t('fixDupBtn')}</button>`:''}
    </div>`;
  const ops=[...new Set(all.map(i=>i.by).filter(Boolean))].sort();
  const q=(S._logSearch||'').trim().toLowerCase();
  let list=all;
  if(S._logCat&&S._logCat!=='all')list=list.filter(i=>_logCatOf(i.raw||i.label,i.m)===S._logCat);
  if(S._logOp&&S._logOp!=='all')list=list.filter(i=>i.by===S._logOp);
  {const rg=_logRange();if(rg.from||rg.to){
    const _dayOf=ts=>_ksaYmd(ts);
    list=list.filter(i=>{const d=_dayOf(i.ts||0);return(!rg.from||d>=rg.from)&&(!rg.to||d<=rg.to);});
  }}
  if(q)list=list.filter(i=>_sxHit([i.label,i.raw,i.by,_personName(i.uid)],q));
  S._logExport=list; // stash for CSV export (respects current filters)
  const catPill=(v,l)=>`<button type="button" class="filter-pill${(S._logCat||'all')===v?' active':''}" aria-pressed="${((S._logCat||'all')===v)?'true':'false'}" data-on-click="${_on("_on_renderLogs_1",_EV,_EL,v)}">${l}</button>`;
  const filterBar=`
    <div class="filter-row lg-mb8">${catPill('all',t('filterAll'))}${_LOG_CATS.map(([v,k])=>catPill(v,t(k))).join('')}</div>
    ${listToolbar({key:'log',cls:'lg-bar',q:{v:S._logSearch,fn:_on('_on_renderLogs_2',_EV,_EL),ph:t('logsSearchPh'),id:'log-search'},views:'logs',csv:_on('exportLogsCSV'),f:[_fField(t('colDate'),`<select class="filter-select" aria-label="${esc(t('colDate'))}" data-on-change="${_on("_on_renderLogs_3",_EV,_EL)}">${[['all',t('filterAll')],['today',t('logToday')],['yesterday',t('logYesterday')],['7',t('histRange7')],['30',t('histRange30')],['custom',t('logRangeCustom')]].map(([v,l])=>`<option value="${v}"${(S._logDay||'all')===v?' selected':''}>${l}</option>`).join('')}</select>`)
      +(S._logDay==='custom'?_fField(t('logFrom'),`<input type="date" class="filter-select" aria-label="${esc(t('logFrom'))}" value="${esc(S._logFrom||'')}" max="${todayStr()}" data-on-change="${_on("_on_renderLogs_5",_EV,_EL,"_logFrom")}">`)+_fField(t('logTo'),`<input type="date" class="filter-select" aria-label="${esc(t('logTo'))}" value="${esc(S._logTo||'')}" max="${todayStr()}" data-on-change="${_on("_on_renderLogs_5",_EV,_EL,"_logTo")}">`):'')
      +(ops.length>1?_fField(t('logsOperator'),`<select class="filter-select" aria-label="${esc(t('logsOperator'))}" data-on-change="${_on("_on_renderLogs_4",_EV,_EL)}"><option value="all"${(S._logOp||'all')==='all'?' selected':''}>${t('filterAll')}</option>${ops.map(o=>`<option value="${esc(o)}"${S._logOp===o?' selected':''}>${esc(o)}</option>`).join('')}</select>`):''),'',[{key:'_logDay',kind:'select',isOn:()=>(S._logDay||'all')!=='all',clear:()=>{S._logDay='all';}},..._fS(S,'_logOp=all')]]})}
    `;
  const dayKey=ts=>_ksaYmd(ts);
  const todayK=todayStr(),yestK=fmtDate(new Date(Date.now()-864e5));
  const catCls={pay:'lg-c-green',book:'lg-c-muted',bike:'lg-c-muted',inv:'lg-c-muted',auth:'lg-c-red',other:'lg-c-muted'}; // the chip's ink (styles.css)
  const catChip=c=>{const k=_LOG_CATS.find(x=>x[0]===c);return`<span class="lg-chip ${catCls[c]||'lg-c-muted'}">${t(k?k[1]:'logCatOther')}</span>`;};
  let out='',curDay=null;
  // Each Load more draws its page too (bug hunt 2026-12-09): the fixed 500 left every line past it undrawn while the count rose.
  list.slice(0,500+Math.max(0,(S._dbLog||[]).length-LOG_PAGE)).forEach(i=>{
    const dk=dayKey(i.ts||0);
    if(dk!==curDay){curDay=dk;out+=`<div class="lg-day">${dk===todayK?t('logToday'):dk===yestK?t('logYesterday'):esc(shortDate(dk))}</div>`;}
    const _u=_undoableFor(i),_k=i.cid||(i.id!=null?'id:'+i.id:''),_ci=!_u&&_k&&i.m&&i.m.kind==='checkin'&&i.m.entity==='booking'&&i.m.entity_id;
    const _acct=_personName(i.uid),_opn=i.by==='Staff'?t('byStaff'):i.by==='Guest'?t('byGuest'):(i.by||''),_mm=i.m;
    const _lbl=_mm&&_mm.entity&&_mm.entity_id?`<button type="button" class="lg-label lg-open" data-on-click="${_on("_logOpen",_mm.entity,_mm.entity_id)}">${_bdiRuns(i.label)}</button>`:`<span class="lg-label">${_bdiRuns(i.label)}</span>`;
    out+=`<div class="lg-row">
      <span class="lg-time">${fmtT(i.ts||0)}</span>
      ${catChip(_logCatOf(i.raw||i.label,i.m))}
      ${_lbl}
      ${_mm&&_mm.amount!=null?`<bdi class="lg-amt">${_money(_mm.amount,_NOISO)}</bdi>`:''}
      <span class="lg-who"><bdi>${esc(_opn)}</bdi>${_acct&&_acct!==_opn?`<span class="lg-acct" title="${esc(t('logAccount'))}"> · <bdi>${esc(_acct)}</bdi></span>`:''}</span>
      ${_u&&_can('undo')?`<button class="btn-sm btn-muted lg-undo" data-on-click="${_on("confirmLogUndo",_u.id)}">${_artIcon('undo',12)} ${t('undoBtn')}</button>`
        :_ci&&_undone.has(_k)?`<span class="lg-chip lg-c-muted lg-undone">${t('luUndone')}</span>`
        :_ci&&_can('undo')?`<button class="btn-sm btn-muted lg-undo" data-on-click="${_on("_logUndoCi",_k,i.m.entity_id,i.raw||i.label)}">${_artIcon('undo',12)} ${t('undoBtn')}</button>`:''}
    </div>`;
  });
  const hadFocus=document.activeElement&&document.activeElement.id==='log-search';
  el.innerHTML=`<div class="lg-wrap">
    <div class="lg-head">
      <h3 class="lg-h3">${t('logsTitle')}</h3>
      <span class="lg-count">${list.length}</span>
    </div>
    ${opBar}
    ${all.length?filterBar:''}
    ${list.length?out:`<div class="lg-empty">${t('logsEmpty')}</div>`}
    ${S._dbLog&&S._dbLog.length&&!S._dbLogEnd?`<div class="lg-more"><button type="button" class="btn-secondary" data-on-click="${_on("_on_renderLogs_6",_EV,_EL)}">${t('cactMore')}</button></div>`:''}
  </div>`;
  if(hadFocus){const inp=document.getElementById('log-search');if(inp){inp.focus();const v=inp.value;inp.value='';inp.value=v;}}
}
// The whole chosen date range goes in the file (bug hunt 2026-11-10): it held only the pages read so far, and said
// nothing of it. The rest is read first, Load more's way, up to EXPORT_MAX_LINES; past that the file has the newest
// lines and a toast says so. A read that fails stops the export rather than leave a short file.
const EXPORT_MAX_LINES=5000;
async function exportLogsCSV(){
  if(S._logCsvBusy)return;S._logCsvBusy=true;
  const n0=(S._dbLog||[]).length;
  try{
    for(let i=0;i<400&&S._dbLog&&S._dbLog.length&&!S._dbLogEnd&&S._dbLog.length<EXPORT_MAX_LINES;i++){
      if(_dbLogBusy){await new Promise(r=>setTimeout(r,250));continue;} // a first-page read is out: after it
      const n=S._dbLog.length,f=S._dbLogFailAt;await _loadDbLogs(true);
      if(S._dbLogFailAt!==f){if(!(S.staffTab==='history'&&S.histView==='log'))toast(t('errConnection'),'error');return;} // on the Log the read said so
      if(S._dbLog.length===n)break;
    }
  }finally{S._logCsvBusy=false;}
  if(S.view==='staff'&&S.staffTab==='history'&&S.histView==='log')renderLogs(); // S._logExport from every line now held
  const list=S._logExport||[];if(!list.length){toast(t('logsEmpty'),'warning');return;}
  const fmt=ts=>_fmtD(new Date(ts),{timeZone:KSA_TZ,hour12:false},'en-GB');
  const rows=[[t('logsColTime'),t('logsColBy'),t('logAccount'),t('logsColAction'),t('logColRecord'),t('logColRecordId'),t('logColAmount')],...list.map(i=>[fmt(i.ts||0),i.by||'',_personName(i.uid),i.label||'',(i.m&&i.m.entity)||'',(i.m&&i.m.entity_id)||'',i.m&&i.m.amount!=null?i.m.amount:''])];
  _downloadCsv('action_log.csv',rows,t('logsTitle'));
  if(S._dbLog&&S._dbLog.length&&!S._dbLogEnd)toast(_tnk('csvNewestOnly',S._dbLog.length).replace('{0}',String(S._dbLog.length)),'warning');
  // The pages read for the file are let go (full review 2026-12-22, app51-6): kept, the Log drew some 5,000 lines again
  // on every search pause and every action logged. Load more reads on from the last line still held.
  if(n0&&S._dbLog&&S._dbLog.length>n0){S._dbLog=S._dbLog.slice(0,n0);S._dbLogEnd=false;if(S.view==='staff'&&S.staffTab==='history'&&S.histView==='log')renderLogs();}
}

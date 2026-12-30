// ── Behind the site (2026-12-31): the admins' card on the Dashboard, Settings > Errors, Settings > Renewals and their bell
// lines. A staff part of its own (ops). What each nightly job did is what that job itself reported to the database
// (ops_report, scripts/ops-report.mjs): a job that has said nothing reads "Not reported yet", never green. S._ops holds it.
const OPS_GH='https://github.com/WebDevMicromobility/MicromobilityRentalsSystem/actions';
// The six pages timed at night (scripts/page-times.mjs) by the name they are kept under.
const OPS_PAGES={app:'experiences.micromobility.sa','app-book':'experiences.micromobility.sa/reserve',web:'micromobility.sa','web-experiences':'micromobility.sa/experiences','web-store':'micromobility.sa/store','web-workshop':'micromobility.sa/workshop'};
function _opsO(){return S._ops||(S._ops={});}
// The part's way in: fetches the part, reads what the asked-for screen needs, draws it again.
async function _opsLoad(){
  _opsO().fns=[_opsDash,_opsBell,_erpHtml,_rwlHtml]; // named here so that they ride in this part (scripts/split-staff.mjs)
  if(!isAdmin())return;
  if(S.view==='staff'&&S.staffTab==='dashboard')renderDashboard();
  else if(S.view==='staff'&&S.staffTab==='settings'&&['errors','renewals'].includes(S.setView))renderSettings();
  _opsBellRead();
}
// One admin read, kept for `ms`; a second ask while it is on the wire waits for the same answer. st: '' 'ok' 'no' (the
// database has no such function yet) 'err'.
function _opsGet(k,rpc,ms,done){
  const o=_opsO(),x=o[k]||(o[k]={st:'',at:0,d:null,busy:false});
  if(x.busy||!sb||!isAdmin()||(x.at&&Date.now()-x.at<ms))return x;
  x.busy=true;x.at=Date.now();
  Promise.resolve(sb.rpc(rpc)).catch(e=>({error:e})).then(r=>{
    x.busy=false;
    if(!r||r.error||!r.data||r.data.ok!==true){if(x.st!=='ok')x.st=r&&r.error&&_rpcAbsent(r.error)?'no':'err';else x.old=true;}
    else{x.st='ok';x.d=r.data;x.old=false;}
    done(x);
  });
  return x;
}
function _opsDraw(tab,view){if(S.view!=='staff'||S.staffTab!==tab||(view&&S.setView!==view)||_opsO().ed)return;if(tab==='dashboard')renderDashboard();else renderSettings();}
function _opsRow(tone,title,sub,act){return`<div class="dash-row ops-row"><span class="nt-dot-inline${tone?' '+tone:''}" aria-hidden="true"></span><span class="dash-row-main"><strong>${esc(title)}</strong><small>${esc(sub)}</small></span>${act?`<button type="button" class="btn-sm btn-secondary" data-ops-do="${act}" data-on-click="${_on('_opsHelp',act)}">${esc(t('bhsDo'))}</button>`:''}</div>`;}
// The build the site serves now, from its service worker (never the copy this device keeps).
function _opsLive(){
  const o=_opsO();if(o.liveAt&&Date.now()-o.liveAt<3e5)return;
  o.liveAt=Date.now();
  fetch('/service-worker.js',{cache:'no-store'}).then(r=>r.ok?r.text():'').then(x=>{const m=/const CACHE = 'mmcq-([a-f0-9]{10})'/.exec(x);if(m&&m[1]!==o.live){o.live=m[1];_opsDraw('dashboard');}},()=>{});
}
// Each line: [tone, title, words, what to do]. tone '' green, 'warn', 'red', 'off' (nothing known).
function _opsLines(d){
  const R=d.reports||{},now=Date.parse(d.now)||Date.now(),h=x=>(now-Date.parse(x.at))/36e5,w=x=>_svcHm(x.at),f=(k,...a)=>a.reduce((s,v,i)=>s.replace('{'+i+'}',()=>String(v)),t(k)),out=[];
  const none=ti=>out.push(['off',t(ti),t('bhsNr'),'key']);
  const late=(ti,x,go)=>out.push(['warn',t(ti),f('bhsLate',w(x)),go]);
  const b=R.backup,n=R.nightly,u=R.uptime,v=R.deploy,p=R.pages;
  if(!b)none('bhsBk');else if(b.data&&b.data.off)out.push(['red',t('bhsBk'),t('bhsBkNone'),'backup']);
  else if(!b.ok)out.push(['red',t('bhsBk'),f(b.data&&b.data.opened===false?'bhsBkShut':'bhsBkFail',w(b)),'backupred']);
  else if(h(b)>30)late('bhsBk',b,'backupred');else out.push(['',t('bhsBk'),b.data&&b.data.opened?f('bhsBkOpen',Number(b.data.rows||0).toLocaleString('en-US'),w(b)):f('bhsBkDone',w(b)),'']);
  if(!n)none('bhsNt');else if(h(n)>30)late('bhsNt',n,'nightly');
  else{const g=n.data||{},has=g.passed!=null;out.push([n.ok?'':'red',t('bhsNt'),n.ok?(has?f('bhsNtOk',g.passed.toLocaleString('en-US'),w(n)):w(n)):has?f('bhsNtBad',g.failed||0,g.passed.toLocaleString('en-US'),w(n)):f('bhsFail',w(n)),n.ok?'':'nightly']);}
  if(!u)none('bhsUp');else if(!u.ok)out.push(['red',t('bhsUp'),f('bhsUpBad',((u.data&&u.data.down)||[]).map(k=>t('bhsD_'+k)).join(_isRtl()?'، ':', ')||'—',w(u)),'uptime']);
  else if(h(u)>3)late('bhsUp',u,'uptimelate');else out.push(['',t('bhsUp'),f('bhsUpOk',w(u)),'']);
  const q=R.doors; // what answers to the public key alone (scripts/public-doors.mjs): n unset = that night could not tell
  if(!q)none('bhsDr');else if(h(q)>30)late('bhsDr',q,'doorsred');
  else{const c=q.data&&q.data.n;out.push(q.ok?['',t('bhsDr'),f('bhsDrOk',w(q)),'']:c?['red',t('bhsDr'),f('bhsDrBad',c,w(q)),'doors']:['warn',t('bhsDr'),f('bhsFail',w(q)),'doorsred']);}
  const j=d.jobs;
  if(!j||!j.n)out.push(['off',t('bhsJobs'),t('bhsUnk'),'']);
  else{const bad=(j.bad||[]).length;out.push([bad?'red':j.unknown?'off':'',t('bhsJobs'),f('bhsJobsOk',j.ran,j.n),bad?'jobs':'']);}
  if(!v)none('bhsVer');
  else{const same=_opsO().live,mk=v.data&&v.data.build;out.push(!v.ok?['red',t('bhsVer'),f('bhsFail',w(v)),'version']:!same||!mk?['off',t('bhsVer'),t('bhsUnk'),'']:same!==mk?['warn',t('bhsVer'),f('bhsVerOld',w(v)),'version']:['',t('bhsVer'),w(v),'']);}
  const pg=(d.pages||[]).filter(x=>_own(OPS_PAGES,x.page)),slow=pg.filter(x=>x.slow);
  if(!p)none('bhsPg');else if(!p.ok&&!slow.length)out.push(['warn',t('bhsPg'),f('bhsFail',w(p)),'pagesred']);else if(h(p)>30)late('bhsPg',p,'pagesred');
  else out.push([slow.length?'warn':pg.some(x=>x.n>=3)?'':'off',t('bhsPg'),slow.length?f('bhsPgSlow',slow.length):pg.some(x=>x.n>=3)?f('bhsPgOk',w(p)):f('bhsPgFirst',w(p)),slow.length?'pages':'']);
  return out;
}
function _opsDash(){
  if(!isAdmin())return'';
  const x=_opsGet('state','staff_ops_state',3e5,()=>_opsDraw('dashboard'));_opsLive();
  let body;
  if(x.st==='ok'){
    const d=x.d,e=d.errors||{day:0,usual:0},hot=e.day>=10&&e.day>2*e.usual,L=_opsLines(d);
    body=(x.old?`<div class="ops-old" role="status">${esc(t('bhsLate').replace('{0}',()=>_svcHm(d.now)))}</div>`:'')+L.map(r=>_opsRow(...r)).join('')
      +`<button type="button" class="dash-row" data-on-click="${_on('_opsGo','errors')}"><span class="nt-dot-inline${hot?' warn':''}" aria-hidden="true"></span><span class="dash-row-main"><strong>${esc(t('bhsErr'))}</strong><small>${esc(t('bhsErrN').replace('{0}',e.day).replace('{1}',e.usual))}</small></span><span class="dash-go" aria-hidden="true">›</span></button>`;
  }else body=x.st===''?skeletonList():`<div class="set-hint" role="status">${esc(t(x.st==='no'?'dbPending':'errConnection'))}</div>`;
  return`<div class="form-section dash-card" data-dash="ops"><h2 class="form-title">${esc(t('bhsTitle'))}</h2>${body}</div>`;
}
function _opsGo(v){S.setView=v;setStaffTab('settings');}
// ── What to do ──
function _opsBox(title,inner,acts,cls){
  const host=document.getElementById('confirm-modal');if(!host)return null;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop"><div class="modal-box ca-msg-box pl-ed${cls||''}" role="dialog" aria-modal="true" aria-labelledby="ops-t">
    <div class="ca-msg-head"><div class="modal-title cmy-m0" id="ops-t">${esc(title)}</div><button type="button" class="ca-x x-close" data-on-click="${_on('_opsClose')}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
    ${inner}<div class="ca-actions">${acts||''}</div></div></div>`;
  return host;
}
function _opsClose(){const o=_opsO();if(o.ed&&o.ed.busy)return;o.ed=null;o.key='';closeConfirm();}
const OPS_HELP={doors:['bhsDr',['bhsDrS1','bhsDrS2'],'-'],doorsred:['bhsDr',['bhsRunS1','bhsRunS2'],'public-doors.yml'],backup:['bhsBk',['bhsBkS1','bhsBkS2'],'backup.yml'],backupred:['bhsBk',['bhsRunS1','bhsRunS2'],'backup.yml'],nightly:['bhsNt',['bhsRunS1','bhsRunS2'],'nightly.yml'],
  uptime:['bhsUp',['bhsUpS1','bhsUpS2'],''],uptimelate:['bhsUp',['bhsRunS1','bhsRunS2'],'uptime.yml'],jobs:['bhsJobs',['bhsJobS1'],'-'],version:['bhsVer',['bhsVerS1','bhsVerS2'],'ci.yml'],pages:['bhsPg',['bhsPgS1'],'-'],pagesred:['bhsPg',['bhsRunS1','bhsRunS2'],'page-times.yml'],key:['bhsKeyT',['bhsKeyS1','bhsKeyS2','bhsKeyS3'],'']};
function _opsHelp(k){
  const d=(_opsO().state||{}).d||{},H=_own(OPS_HELP,k)?OPS_HELP[k]:null;if(!H)return;
  const[ti,steps,file]=H,has=k==='key'&&d.key;
  let more='';
  if(k==='jobs')more=`<ul class="ops-list">${((d.jobs&&d.jobs.bad)||[]).map(j=>`<li><bdi>${esc(j.name)}</bdi> <small>${esc(t(j.st==='failed'?'bhsJfail':'bhsJlate')+(j.at?' · '+_svcHm(j.at):''))}</small></li>`).join('')}</ul>`;
  if(k==='pages')more=`<ul class="ops-list">${(d.pages||[]).filter(x=>x.slow).map(x=>`<li><bdi dir="ltr">${esc(OPS_PAGES[x.page]||x.page)}</bdi> <small>${esc(_opsSlowTxt(x))}</small></li>`).join('')}</ul>`;
  if(k==='doors')more=`<ul class="ops-list">${((((d.reports||{}).doors||{}).data||{}).open||[]).map(x=>`<li><bdi dir="ltr">${esc(x)}</bdi></li>`).join('')}</ul>`;
  const acts=(k==='key'?`<button type="button" class="btn-primary" id="ops-key-new" data-on-click="${_on('_opsKeyNew',!!has)}">${esc(t(has?'bhsKeyAgain':'bhsKeyNew'))}</button>`:'')
    +(file!=='-'&&k!=='uptime'&&k!=='key'?`<a class="btn-primary" href="${esc(OPS_GH+(file?'/workflows/'+file:''))}" target="_blank" rel="noopener noreferrer">${esc(t('bhsGh'))}</a>`:'')
    +(k==='uptime'?`<button type="button" class="btn-primary" data-on-click="${_on('_opsToDown')}">${esc(t('setTabDown'))}</button>`:'')
    +`<button type="button" class="btn-secondary" data-on-click="${_on('_opsClose')}">${esc(t('closeBtn'))}</button>`;
  _opsBox(t(ti),more+`<ol class="ops-steps">${steps.map(s=>`<li>${esc(t(s))}</li>`).join('')}</ol><div id="ops-key-box" aria-live="polite"></div>`,acts);
}
function _opsToDown(){_opsClose();_opsGo('down');}
// The key the nightly jobs report with: made in the database, shown once, kept there only as its fingerprint.
async function _opsKeyNew(again){
  if(again&&await askConfirm({title:t('bhsKeyAgain'),body:esc(t('bhsKeyAgainQ')),confirmLabel:t('bhsKeyAgain'),confirmClass:'btn-red'})!==true){_opsHelp('key');return;}
  if(again)_opsHelp('key');
  const btn=document.getElementById('ops-key-new');if(btn)btn.disabled=true;
  let r;try{r=await sb.rpc('staff_ops_key_new');}catch(e){r={error:e};}
  const box=document.getElementById('ops-key-box');
  if(!r||r.error||!r.data||!r.data.key){if(btn)btn.disabled=false;if(box)box.innerHTML=`<div class="field-err" role="alert">${esc(t(r&&r.error&&_rpcAbsent(r.error)?'dbPending':'errConnection'))}</div>`;return;}
  _opsO().key=String(r.data.key);const st=_opsO().state;if(st&&st.d)st.d.key=true;
  if(btn)btn.remove();
  if(box)box.innerHTML=`<div class="form-group"><label for="ops-key">OPS_REPORT_KEY</label><input type="text" id="ops-key" dir="ltr" readonly value="${esc(_opsO().key)}"></div><button type="button" class="btn-primary" id="ops-key-copy" data-on-click="${_on('_opsKeyCopy',_EL)}">${esc(t('n6rCopy'))}</button>`;
}
async function _opsKeyCopy(el){
  const i=document.getElementById('ops-key');
  try{await navigator.clipboard.writeText(_opsO().key||'');if(el)el.textContent=t('n6rCopied');}catch(_){if(i){i.focus();i.select();}}
}
// ── The bell: what runs out (60, 30, 7 days before, and the day it has) and a page that opens slower than last week ──
function _opsBellRead(){
  const was=JSON.stringify((_opsO().bell||{}).d||0);
  _opsGet('bell','staff_ops_bell',6e5,x=>{if(x.d&&JSON.stringify(x.d)!==was){_ntkOut=null;try{_ntSync();}catch(_){}}});
}
function _opsDays(on){return Math.round((Date.parse(on+'T00:00:00Z')-Date.parse(_ksaYmd(Date.now())+'T00:00:00Z'))/864e5);}
function _opsStage(n){return n<0?'past':n<=7?7:n<=30?30:60;}
function _opsLeft(n){return n<0?t('rnwOver').replace('{0}',-n):n?t('rnwLeft').replace('{0}',n):t('rnwToday');}
function _opsSlowTxt(x){const s=n=>(n/1000).toFixed(1);return t('bhsPgFrom').replace('{0}',s(x.ms)).replace('{1}',s(x.was));}
function _opsBell(add){
  if(!isAdmin())return;
  _opsBellRead();const x=_opsO().bell||{},d=x.d||{};
  // the id carries the stage, so 30 days before is news again after 60
  add('renew',(d.renew||[]).map(r=>({r,n:_opsDays(r.on)})).filter(q=>q.n<=60).map(({r,n})=>({id:r.id+'|'+r.on+'|'+_opsStage(n),txt:r.what+': '+_opsLeft(n),at:new Date(Date.parse(r.on+'T00:00:00Z')-(n<0?0:_opsStage(n))*864e5).toISOString()})),'ntRenew',(d.renew||[]).some(r=>_opsDays(r.on)<=7)?'red':'warn',['_opsGo','renewals'],!!x.d);
  add('slowpage',(d.slow||[]).filter(p=>_own(OPS_PAGES,p.page)).map(p=>({id:p.page+'|'+p.day,txt:OPS_PAGES[p.page]+': '+_opsSlowTxt(p),at:p.day+'T03:00:00Z'})),'ntSlowPg','warn',['setStaffTab','dashboard'],!!x.d);
}
// ── Settings > Errors ──
// What happened, in the staff's words, from the message's own shape; the message itself stands under it.
const ERP_KIND=[['erpL_rpc',/^rpc absent|could not find the function|function .* does not exist/i],['erpL_part',/loading chunk|dynamically imported|staff part|script did not load|part .*(did not|failed)/i],['erpL_full',/quota|storage.*full|QuotaExceeded/i],
  ['erpL_sign',/sign.?in|signin|login|auth|jwt|password|refresh token/i],['erpL_pic',/photo|image|picture|upload/i],['erpL_net',/failed to fetch|load failed|networkerror|timed? ?out|aborted|connection|gateway|unavailable/i],['erpL_save',/fail(ed)?|not saved|violates|duplicate key|constraint|permission denied|row-level/i]];
function _erpLabel(r){return r.slow?'erpL_slow':(ERP_KIND.find(([,re])=>re.test(r.msg||''))||['erpL_page'])[0];}
function _erpScr(s){
  const[v,b]=String(s||'').split('/');
  if(v==='staff')return b?_sectionName(b):t('erpStaff');
  if(v==='landing')return t('erpHome');
  return _own(ERP_TABS,b)?t(ERP_TABS[b]):s;
}
const ERP_TABS={register:'erpBook',myrides:'tabMyRides',account:'tabAccount'};
const ERP_DEV={iphone:'iPhone',android:'Android'};
function _erpWhere(r){return[...new Set((r.scr||[]).map(_erpScr))].concat((r.dev||[]).map(d=>_own(ERP_DEV,d)?ERP_DEV[d]:t('erpComputer'))).join(_isRtl()?'، ':', ')||'—';}
function _erpHtml(){
  const o=_opsO(),x=_opsGet('err','staff_error_groups',6e4,()=>_opsDraw('settings','errors'));
  if(x.st!=='ok')return x.st===''?skeletonList():`<div class="set-hint" role="status">${esc(t(x.st==='no'?'dbPending':'errConnection'))}</div>`;
  const all=x.d.rows||[],done=!!o.erpDone,rows=all.filter(r=>!!r.solved===done),n=d=>all.filter(r=>!!r.solved===d).length,mine=_buildTag();
  const pill=(d,k)=>`<button type="button" class="filter-pill${done===d?' active':''}" aria-pressed="${done===d}" data-on-click="${_on('_erpTab',d)}">${esc(t(k).replace('{0}',n(d)))}</button>`;
  const head=['erpCWhat','erpCWhere','erpCPpl','erpCFirst','erpCLast','erpCVer'].map(k=>`<th scope="col">${esc(t(k))}</th>`).join('')+'<th></th>',td=(k,h)=>`<td data-label="${esc(t(k))}">${h}</td>`;
  return`<div class="filter-row">${pill(false,'erpOpen')}${pill(true,'erpDone')}</div>${x.old?`<div class="set-hint" role="status">${esc(t('errConnection'))}</div>`:''}
    ${rows.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrap"><table class="queue-table t-cards erp-table"><thead><tr>${head}</tr></thead><tbody>${rows.map(r=>`<tr data-err="${esc(r.key)}">
      <td data-label="${esc(t('erpCWhat'))}"><div><strong>${esc(t(_erpLabel(r)))}</strong>${r.back&&!done?` <span class="erp-back">${esc(t('erpBack'))}</span>`:''}<small class="erp-msg" dir="ltr">${esc(r.msg||'')}</small><small>${esc(t('erpTimes').replace('{0}',r.n))}</small></div></td>
      ${td('erpCWhere',esc(_erpWhere(r)))}${td('erpCPpl',r.people)}${td('erpCFirst',esc(_svcHm(r.first)))}${td('erpCLast',esc(_svcHm(r.last)))}${td('erpCVer',r.build?`${esc(t(r.build===mine?'erpVerNow':'erpVerOld'))}`:'—')}
      <td><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_erpSolve',r.key,!done)}">${esc(t(done?'erpAgain':'erpSolve'))}</button></td></tr>`).join('')}</tbody></table></div>`:_emptyState(t(done?'erpNoneDone':'erpNone'))}`;
}
function _erpTab(d){_opsO().erpDone=!!d;renderSettings();}
async function _erpSolve(key,on){
  const x=_opsO().err;if(!x||!x.d)return;
  const r=(x.d.rows||[]).find(q=>q.key===key);if(!r||r._b)return;r._b=1;
  let a;try{a=await sb.rpc('staff_error_solve',{p_key:key,p_on:!!on});}catch(e){a={error:e};}
  r._b=0;
  if(!a||a.error||!a.data||a.data.ok!==true){_writeErr(a&&a.error?a:{error:{message:t('errConnection')}},'error solved');return;}
  r.solved=!!on;r.back=false;if(S.setView==='errors')renderSettings();
}
// ── Settings > Renewals: what, which day, who looks after it, a photo of the paper (admins only, never at a public address) ──
function _rwlHtml(){
  const x=_opsGet('rnw','staff_renewals',6e4,()=>_opsDraw('settings','renewals'));
  if(x.st!=='ok')return x.st===''?skeletonList():`<div class="set-hint" role="status">${esc(t(x.st==='no'?'dbPending':'errConnection'))}</div>`;
  const rows=x.d.rows||[];
  return`<div class="pl-set"><button type="button" class="btn-primary" id="rnw-add" title="${esc(t('rnwSub'))}" data-on-click="${_on('_rwlEdit','')}">${esc(t('rnwAdd'))}</button>
    ${rows.length?`<div class="pl-list">${rows.map(r=>{const n=_opsDays(r.on),c=n<=7?' red':n<=60?' warn':'';return`<button type="button" class="pl-row" data-rnw="${esc(r.id)}" data-on-click="${_on('_rwlEdit',r.id)}">
      <span class="nt-dot-inline${c}" aria-hidden="true"></span><span class="pl-row-t"><strong>${esc(r.what)}</strong><small>${esc([_fmtD(new Date(r.on+'T12:00:00Z'),{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}),_opsLeft(n),r.who,r.paper?t('rnwPaper'):''].filter(Boolean).join(' · '))}</small></span></button>`;}).join('')}</div>`:_emptyState(t('rnwNone'))}</div>`;
}
function _rwlEdit(id){
  const r=(((_opsO().rnw||{}).d||{}).rows||[]).find(q=>q.id===id);if(id&&!r)return;
  _opsO().ed={id:id||'',nid:id||'r-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),was:r||null,what:r?r.what:'',on:r?r.on:'',who:(r&&r.who)||'',paper:null,has:!!(r&&r.paper),img:'',busy:false,err:null};
  _rwlRender();const f=document.getElementById('rnw-what');if(f&&!id)f.focus();
  if(r&&r.paper)_rwlPaper();
}
async function _rwlPaper(){
  const E=_opsO().ed;let r;try{r=await sb.rpc('staff_renewal_paper',{p_id:E.id});}catch(e){r={error:e};}
  if(_opsO().ed!==E)return;
  if(!r||r.error)E.err=['paper','errConnection'];else E.img=String(r.data||'');
  if(E.paper===null)_rwlRender();
}
function _rwlSet(k,v){const E=_opsO().ed;if(E)E[k]=v;}
function _rwlRender(){
  const E=_opsO().ed;if(!E)return;
  const er=k=>E.err&&E.err[0]===k?`<div class="field-err" id="rnw-${k}-err" role="alert">${esc(t(E.err[1]))}</div>`:'',bad=k=>E.err&&E.err[0]===k?` aria-invalid="true" aria-describedby="rnw-${k}-err"`:'',dis=E.busy?' disabled':'';
  const fld=(k,l,type,x)=>`<div class="form-group"><label for="rnw-${k}">${esc(t(l))}</label><input type="${type}" id="rnw-${k}" value="${esc(E[k])}"${x||''}${bad(k)} data-on-input="${_on('_rwlSet',k,_P('value'))}">${er(k)}</div>`;
  const pic=E.paper===null?E.img:E.paper,safe=/^data:image\/(jpeg|png|webp);base64,/.test(pic||'')?pic:'',has=E.paper===null?E.has:!!E.paper;
  _opsBox(E.was?E.was.what:t('rnwAdd'),`${fld('what','rnwWhat','text',' maxlength="80"')}<div class="pl-two">${fld('on','rnwOn','date',' min="2000-01-01" max="2100-12-31"')}${fld('who','rnwWho','text',' maxlength="60"')}</div>
    <div class="form-group"><div class="pl-lbl" id="rnw-ph-lbl">${esc(t('rnwPaper'))}</div><div class="pl-ph-fld">${safe?`<button type="button" class="rnw-see" data-on-click="${_on('_rwlSee')}" aria-label="${esc(t('rnwSee'))}"><img src="${esc(safe)}" alt="${esc(t('rnwPaper'))}"></button>`:''}
      <button type="button" class="btn-sm btn-secondary" id="rnw-ph" aria-describedby="rnw-ph-lbl"${dis} data-on-click="${_on('_rwlPick')}">${esc(t(has?'pmInvReplace':'plPhotoAdd'))}</button>${has?`<button type="button" class="btn-sm btn-secondary"${dis} data-on-click="${_on('_rwlPhOff')}">${esc(t('pmInvRemove'))}</button>`:''}</div>${er('paper')}</div>`,
    `<button type="button" class="btn-primary" id="rnw-save"${dis} data-on-click="${_on('_rwlSave')}">${esc(t('saveBtn'))}</button><button type="button" class="btn-secondary"${dis} data-on-click="${_on('_opsClose')}">${esc(t('cancelBtn'))}</button>${E.id?`<button type="button" class="btn-red pl-del"${dis} data-on-click="${_on('_rwlDel')}">${esc(t('pmInvRemove'))}</button>`:''}`);
}
function _rwlSee(){const i=document.querySelector('.rnw-see');if(i)i.classList.toggle('is-big');}
function _rwlPick(){
  const i=document.createElement('input');i.type='file';i.accept='image/*';
  i.onchange=async()=>{const f=i.files&&i.files[0],E=_opsO().ed;if(!f||!E)return;try{E.paper=await _ktbImg(f);E.err=null;}catch(_){E.err=['paper','webEdUploadType'];}if(_opsO().ed===E)_rwlRender();};i.click();
}
function _rwlPhOff(){const E=_opsO().ed;if(E){E.paper='';_rwlRender();}}
function _rwlAgain(){const o=_opsO();['rnw','bell'].forEach(k=>{if(o[k])o[k].at=0;});_opsBellRead();if(S.setView==='renewals')renderSettings();}
async function _rwlSave(){
  const E=_opsO().ed;if(!E||E.busy)return;
  const what=String(E.what).replace(/\s+/g,' ').trim(),who=String(E.who).replace(/\s+/g,' ').trim();
  E.err=!what?['what','errFieldRequired']:!/^\d{4}-\d{2}-\d{2}$/.test(E.on)?['on','errFieldRequired']:null;
  if(E.err){_rwlRender();const f=document.getElementById('rnw-'+E.err[0]);if(f)f.focus();return;}
  E.busy=true;_rwlRender();
  let r;try{r=await sb.rpc('staff_renewal_save',{p_id:E.nid,p_what:what,p_on:E.on,p_who:who,p_paper:E.paper});}catch(e){r={error:e};}
  E.busy=false;
  if(!r||r.error||!r.data||r.data.ok!==true){
    const k=r&&r.data&&r.data.error;
    if(r&&r.error){if(_rpcAbsent(r.error))E.err=['what','dbPending'];else _writeErr(r,'renewal');}else E.err=[['what','on','who','paper'].includes(k)?k:'what',k==='paper'?'webEdUploadType':'errFieldRequired'];
    if(_opsO().ed===E)_rwlRender();return;
  }
  logAction(_lgw(()=>t('setTabRenewals')+': '+what));
  _opsO().ed=null;closeConfirm();_rwlAgain();
}
async function _rwlDel(){
  const E=_opsO().ed;if(!E||!E.id||E.busy)return;
  if(await askConfirm({title:t('rnwDelQ').replace('{0}',()=>E.was.what),body:'',confirmLabel:t('pmInvRemove'),confirmClass:'btn-red'})!==true){_opsO().ed=E;_rwlRender();return;}
  let r;try{r=await sb.rpc('staff_renewal_del',{p_id:E.id});}catch(e){r={error:e};}
  if(_writeErr(r,'renewal')){_opsO().ed=E;_rwlRender();return;}
  logAction(_lgw(()=>t('setTabRenewals')+': '+E.was.what+' · '+t('pmInvRemove')));_opsO().ed=null;_rwlAgain();
}

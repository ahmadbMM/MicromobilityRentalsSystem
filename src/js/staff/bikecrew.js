// ── The Bike crew role (the user, 2026-12-22; picks 2026-12-24, package B; migration 20261224150000) ──
// A staff account for the people who hand bikes out, take them back and keep the fleet ready. It signs in straight to
// this one screen (goStaff -> _bcwEnter, part staff-parts/bikecrew.js): Hand-over (riders checked in and waiting for a
// bike, Give bike; riders on a bike, Swap and Take back), Prep (each type and size booked against the bikes ready, and
// the bikes staff have held) and Fleet (every bike, Maintenance / Missing / Found and Report). Riders by first name,
// booking number, type, height and the size it fits, waiver and staff note; never a phone, an amount or another section.
// The database holds it (BIKE_CREW_ONLY): the account reaches nothing but its bikecrew_* functions, which act only on bike
// sessions from yesterday to 7 days ahead, so this screen reads bikecrew_board / bikecrew_fleet, never the desk's data
// (loadData stops for the role). Undo is a button in the header for this account's own last action (5 minutes).
// Locked as the Door screen is: no rail, menu, sections or shortcuts; Sign out, asked first, is the only way out.
const BCW_FAULTS=[['brakes','brFBrakes'],['gears','brFGears'],['tyre','brFTyre'],['chain','brFChain'],['saddle','brFSaddle'],['lights','brFLights'],['other','brFOther']];
function _bcw(){return S._bcw||(S._bcw={tab:'hand',sid:null,sess:[],rows:[],bikes:[],today:'',busy:false,err:'',q:'',ff:'all',dlg:null,last:null,lastAt:0,t:0,loaded:false,rows0:[],bikes0:[],mem:{},seq:0});}
function _bcwEnter(){
  const b=document.body.classList;b.add('bikecrew-mode');b.remove('vol-mode','door-mode','auth-page');
  try{localStorage.setItem('cq_staff','1');}catch(_){}
  showView('staff');
  const m=document.getElementById('auth-modal');if(m){m.style.display='none';m.classList.remove('as-page');}
  try{const st={view:'staff',bcw:1};history.replaceState(st,'','/');history.pushState(st,'','/');}catch(_){}
  _dqInit(); // what this phone tapped without signal
  if(!_bcw().loaded)_bcwKept();
  _bcwPaint();_wakeSync();_bcwLoad();
  const B=_bcw();clearInterval(B.t);B.t=setInterval(()=>{if(document.visibilityState==='visible'&&!B.dlg)_bcwLoad();},20000);
  let code='';try{code=sessionStorage.getItem('cq_pending_bike')||'';if(code)sessionStorage.removeItem('cq_pending_bike');}catch(_){}
  if(code)setTimeout(()=>_bcwScanned(code),0); // a bike tag tapped before the sign-in
  if(S._staffAuthed&&S._mustChangePwd)openStaffPwdModal(true);
}
function _bcwShow(){document.body.classList.add('bikecrew-mode');_bcwPaint();}
// The board and the fleet, in one go; the session kept, else today's first.
async function _bcwLoad(){
  const B=_bcw();if(!sb)return;
  const n=++B.seq,sid=B.sid; // the newest read wins: an older one still on its way would show the board before the tap
  try{
    const[f,g]=await Promise.all([sb.rpc('bikecrew_board',{p_session:B.sid}),sb.rpc('bikecrew_fleet')]);
    if(f.error||g.error)throw(f.error||g.error);
    if(n!==B.seq)return;
    if(S._netDown){S._netDown=false;_updateConnUI();}
    const d=f.data||{};B.today=d.today||'';B.sess=Array.isArray(d.sessions)?d.sessions:[];B.bikes0=Array.isArray(g.data)?g.data:[];
    if(!B.sess.some(s=>s.id===B.sid)){const s=B.sess.find(x=>x.session_date===B.today)||B.sess[0];B.sid=s?s.id:null;if(B.sid){const r=await sb.rpc('bikecrew_board',{p_session:B.sid});d.rows=r.data&&r.data.rows;}}
    if(n!==B.seq)return;
    B.rows0=Array.isArray(d.rows)?d.rows:[];B.err='';B.loaded=true;if(B.sid)B.mem[B.sid]=B.rows0;
    _bcwLay();
    _bcwSave();
    if(_DQ.length)_dqFlush();
  }catch(e){
    if(n!==B.seq)return;
    const net=_errKind(e)==='net';if(net&&!S._netDown){S._netDown=true;_updateConnUI();}
    B.err=net&&B.mem[B.sid]?'':t('zkLoadErr');B.loaded=true; // without signal the board stays as it was read, and _bcwLine says so
    if(net){_bcwPaint();if(window.mmLoading)window.mmLoading.hide();return;}
try{_logError('bikecrew load: '+((e&&e.message)||e),'bikecrew',true);}catch(_){}}
  _bcwPaint();
  if(window.mmLoading)window.mmLoading.hide();
  // A bike taken back without signal reads as the database will have it: to be checked first, where Settings ask that of every one
  if(B.chk===undefined){B.chk=false;let r;try{r=await sb.rpc('bikecrew_conf',{});}catch(e){r={error:e};}if(r&&!r.error&&r.data)B.chk=!!r.data.check_all;_bcwSave();}
  // Record incident shows once the database has it: called with nothing it writes nothing and answers {ok:false} (20261226100000)
  if(B.inc===undefined){B.inc=false;let r;try{r=await sb.rpc('bikecrew_incident',{});}catch(e){r={error:e};}B.inc=!!(r&&!r.error);if(B.inc)_bcwPaint();}
  // The picture at hand-out, and the wait's limits, from Settings (the crew's screen reads no settings itself); none before the migration
  if(B.out===undefined){B.out=false;let r;try{r=await sb.rpc('bikecrew_hand_photo',{});}catch(e){r={error:e};}if(r&&!r.error&&r.data&&Array.isArray(r.data.types)){B.out=r.data;_bcwPaint();}}
}
function _bcwSess(id){const B=_bcw();B.sid=id;B.rows0=B.mem[id]||[];_bcwLay();_bcwSave();if(B.mem[id])_bcwPaint();_bcwLoad();}
function _bcwSave(){const B=_bcw();try{sessionStorage.setItem('cq_bcw',JSON.stringify({today:B.today,sess:B.sess,sid:B.sid,mem:B.mem,bikes:B.bikes0,out:B.out,chk:B.chk}));}catch(_){}}
// The page opened again without signal: the board as this tab last read it (gone with the sign-out, _staffWipe).
function _bcwKept(){
  try{const k=JSON.parse(sessionStorage.getItem('cq_bcw')||'null'),B=_bcw();if(!k||k.today!==todayStr()||!Array.isArray(k.sess))return;
    Object.assign(B,{today:k.today,sess:k.sess,sid:k.sid,mem:k.mem||{},bikes0:k.bikes||[],rows0:(k.mem||{})[k.sid]||[],loaded:true});if(k.out)B.out=k.out;if(k.chk!=null)B.chk=k.chk;_bcwLay();}catch(_){}
}
// ── Without signal (2026-12-31) ──
// Every tap of the crew goes through the desk outbox (_dqTry, kind 'crew'): sent at once, or kept on this phone and sent when
// the connection is back, in the order they were tapped for a rider and for a bike. The board and the fleet are kept as the
// server gave them (rows0, bikes0) and the taps still waiting are laid over a copy, so a bike given here is not offered again
// and one taken back can go to the next rider. A tap the server refuses because another phone was first is not laid: it reads
// Needs attention, with what the server holds.
function _bcwLay(paint){
  const B=_bcw(),ops=_DQ.filter(o=>o.kind==='crew'&&o.st!=='attention');
  B.rows=B.rows0.map(r=>({...r}));B.bikes=B.bikes0.map(b=>({...b}));
  ops.forEach(o=>_bcwLayOne(o,B.rows,B.bikes));
  if(paint&&!B.dlg)_bcwPaint();
}
function _bcwLayOne(o,rows,bikes){
  const B=_bcw(),bk=id=>bikes.find(b=>b.id===id),back=ids=>ids.forEach(id=>{const b=bk(id);if(b&&b.status==='in-use'){b.status=B.chk?'check':'available';b.holder=null;}});
  const a=o.args||{},r=a.p_booking&&rows.find(x=>x.id===a.p_booking),b=a.p_bike&&bk(a.p_bike),had=Array.isArray(o.was)?o.was:[];
  if(o.fn==='give'){back(had);if(r){r.bikes=[a.p_bike];r.problem=null;}if(b){b.status='in-use';b.holder=o.who||null;}}
  else if(o.fn==='return'){back(had);if(a.p_condition!=='ok')had.forEach(id=>{const x=bk(id);if(x)x.status=a.p_condition==='damaged'?'maintenance':'check';});if(r){r._back=had;r.bikes=[];r.status='done';}}
  else if(o.fn==='swap_done'){if(r)r.problem=null;}
  else if(o.fn==='status'){if(b)b.status=a.p_to;}
  else if(o.fn==='report'){if(b)b.reports=(Number(b.reports)||0)+1;}
}
// Said while there is no signal, kept in sight as the list scrolls (_updateConnBanner calls it by a built name as that changes).
function _bcwLine(){
  const B=_bcw(),e=document.getElementById('zk-err');if(!e)return;
  const x=(_isOffline()?`<p class="zk-off">${esc(t('zkOffline'))}${_isUnreachable()?' '+_syncBtnHtml():''}</p>`:'')+(B.err?`<p class="zk-msg zk-bad">${esc(B.err)}</p>`:'');if(e._was!==x){e._was=x;e.innerHTML=x;} // an alert is not said again for nothing
}
// One has landed (or was discarded: no o): it is part of the board now, which is read again once for them all.
function _bcwSynced(o){
  const B=_bcw();if(o){_bcwLayOne(o,B.rows0,B.bikes0);B.seq++;} // a read sent before it landed is not shown
  clearTimeout(B.st);B.st=setTimeout(_bcwLoad,150);
}
const BCW_SYNC={bikecrew_give:'give',bikecrew_return:'return',bikecrew_swap_done:'swap_done',bikecrew_status:'status',bikecrew_report:'report',bikecrew_incident:'incident'};
// One tap as the outbox keeps it: what it moves (the rider, the bikes), what this phone showed, and its words for the list.
function _bcwOp(fn,a){
  const B=_bcw(),r=a.p_booking?B.rows.find(x=>x.id===a.p_booking):null,b=a.p_bike?_bcwBike(a.p_bike):null,id=_opId(),bk=x=>'bike:'+x,had=r?(r.bikes||[]).slice():[];
  return{kind:'crew',fn,op:id,args:a,sid:B.sid,bid:r?r.id:a.p_bike?bk(a.p_bike):'inc:'+id,
    locks:r?[...new Set([...had,a.p_bike].filter(Boolean))].map(bk):[],
    was:fn==='give'||fn==='return'?had:fn==='swap_done'?(r&&r.problem&&r.problem.at)||null:fn==='status'?(b&&b.status)||null:null,
    who:r?{booking:r.id,num:r.queue_num,name:r.name,session:B.sid}:null,pic:fn==='give'&&B.dlg&&B.dlg.photo||null,
    lk:fn==='status'?{available:'foundBtn',missing:'missingBtn'}[a.p_to]||'maintBtn':{give:had.length?'zkSwap':'zkGive',return:'zkReturn',swap_done:'coHanded',report:'zkReport',incident:'incdMenu'}[fn],
    label:[r?`#${r.queue_num??''} ${r.name||''}`:'',b?_bcwBikeLbl(b):fn==='return'?had.map(x=>_bcwBikeLbl(_bcwBike(x))).join(', '):''].filter(Boolean).join(' · ')};
}
function _bcwTab(k){_bcw().tab=k;_bcwPaint();}
// What a booking rides, and the size its height fits (the owner's chart, staff-only)
function _bcwType(r){const ty=r.type_preference||'Any';return ty;}
function _bcwFit(r){const ty=_bcwType(r);return r.height?(heightToSize(r.height,ty==='Any'?'Hybrid':ty)||t('typeKids')):(r.size||'');}
function _bcwBike(id){return _bcw().bikes.find(b=>b.id===id)||null;}
function _bcwBikeLbl(b){return b?(b.bike_number!=null?'#'+b.bike_number+' ':'')+(b.name||''):'';}
function _bcwFits(b,r){const ty=_bcwType(r);if(ty!=='Any'&&b.type!==ty&&b.counts_as!==ty)return false;const z=_bcwFit(r);return !z||!b.size||b.size===z;}
function _bcwNum(r){return`<bdi dir="ltr" class="zk-num">#${esc(String(r.queue_num??''))}</bdi> <bdi>${esc(r.name||'')}</bdi>`;}
function _bcwSessLbl(s){return s?_sessShort(s)+' · '+shortDate(s.session_date)+' · '+sessionTime(s):'';}
function _bcwPaint(){
  if(S.staffRole!=='bikecrew')return;
  document.body.classList.add('bikecrew-mode');
  const B=_bcw(),T=k=>esc(t(k));
  let h=document.getElementById('bcw-page');
  if(!h){h=document.createElement('main');h.id='bcw-page';h.setAttribute('aria-labelledby','zk-title');document.getElementById('view-staff').after(h);}
  if(h.dataset.lang!==S.lang){h.dataset.lang=S.lang;const me=_opName();
    h.innerHTML=`<div class="zk-wrap"><header class="zk-top"><div><h1 id="zk-title" class="zk-title">${T('zkTitle')}</h1>${me?`<div class="zk-me"><bdi>${esc(me)}</bdi></div>`:''}</div>
      <div class="zk-tools"><span id="zk-undo"></span><span id="zk-inc"></span><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_bcwOut')}">${_artIcon('lock',14)}${T('zgOut')}</button></div></header>
      <div id="zk-err" role="alert"></div><div id="zk-sess"></div>
      <div class="zk-tabs" role="tablist" aria-label="${T('zkTitle')}">${[['hand','zkTabHand'],['prep','zkTabPrep'],['fleet','zkTabFleet']].map(([k,l])=>`<button type="button" role="tab" id="zk-t-${k}" class="toggle-btn" data-on-click="${_on('_bcwTab',k)}">${T(l)}</button>`).join('')}</div>
      <button type="button" id="zk-scan" class="btn-primary zk-scan" data-on-click="${_on('openScanModal')}">${_artIcon('camera',20)}${T('zkScanBike')}</button>
      <div id="zk-body"></div></div>`;}
  const put=(id,x)=>{const el=document.getElementById(id);if(el)el.innerHTML=x;};
  ['hand','prep','fleet'].forEach(k=>{const b=document.getElementById('zk-t-'+k);if(b){b.classList.toggle('active',B.tab===k);b.setAttribute('aria-selected',B.tab===k);}});
  const fresh=B.last&&Date.now()-B.lastAt<5*60*1000;
  put('zk-undo',_dqChipHtml()+_pckBtn(1)+(fresh?`<button type="button" class="btn-sm btn-secondary zk-undo" data-on-click="${_on('_bcwUndo')}">${esc(t('zkUndo').replace('{0}',B.last))}</button>`:'')); // a part-timer's work check-in first: the topbar holding it is hidden here
  put('zk-inc',B.inc&&B.sid?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_bcwIncOpen')}">${_artIcon('warn',14)}${T('incdMenu')}</button>`:'');
  _bcwLine();
  put('zk-sess',!B.loaded?'':!B.sess.length?(B.tab==='fleet'?'':_emptyState(T('zkNoSess'),{icon:'ticket'})):B.sess.length<2?`<p class="zk-none">${esc(_bcwSessLbl(B.sess[0]))}</p>`
    :`<div class="zk-pick" role="group" aria-label="${T('colSession')}">${B.sess.map(s=>`<button type="button" class="toggle-btn${s.id===B.sid?' active':''}" aria-pressed="${s.id===B.sid}" data-on-click="${_on('_bcwSess',s.id)}"><bdi>${esc(_bcwSessLbl(s))}</bdi></button>`).join('')}</div>`);
  put('zk-body',!B.loaded?'':B.tab==='prep'?_bcwPrepHtml():B.tab==='fleet'?_bcwFleetHtml():_bcwHandHtml());
  _bcwDlgPaint();
}
// ── Hand-over ──
function _bcwHandHtml(){
  const B=_bcw(),T=k=>esc(t(k));if(!B.sid)return'';
  const bikeOf=r=>(r._back||r.bikes||[]).map(id=>_bcwBikeLbl(_bcwBike(id))).filter(Boolean).join(', ');
  const nb=r=>!['Own','None'].includes(r.type_preference||'');
  const ask=B.rows.filter(r=>r.status==='active'&&r.problem).sort((a,b)=>Date.parse(a.problem.at)-Date.parse(b.problem.at)); // asked for another bike (20261227160000)
  const wait=B.rows.filter(r=>r.status==='active'&&!r.problem&&nb(r)&&!(r.bikes||[]).length),on=B.rows.filter(r=>r.status==='active'&&(r.bikes||[]).length||r._back),notIn=B.rows.filter(r=>r.status==='waiting'&&nb(r)).length;
  const spec=r=>`<div class="zk-spec">${typeBadge(_bcwType(r))}${r.height?` <b><bdi>${esc(r.height+' '+t('cmUnit'))}</bdi></b> · ${esc(t('zkFits').replace('{0}',_bcwFit(r)))}`:''}</div>
    ${r.waiver?'':`<div class="zk-msg zk-warn">${T('zkNoWaiver')}</div>`}${r.desk_note?`<div class="zk-note">${esc(r.desk_note)}</div>`:''}
    ${r.reserved_bike_no?`<div class="zk-held">${esc(t('zkHeld').replace('{0}',r.reserved_bike_no))}</div>`:''}`;
  return`${ask.length?`<section aria-labelledby="zk-a-t"><h2 id="zk-a-t" class="zk-h2">${T('coSwapT')}<span class="ah-n">${ask.length}</span></h2>
    <ul class="zk-list">${ask.map(r=>`<li class="zk-row zk-ask"><div class="zk-rn">${_bcwNum(r)}${_dqMark(r)}</div><div class="zk-spec">${typeBadge(r.problem.type||'Any')}${r.problem.size&&r.problem.size!==r.problem.type?` <b>${esc(sizeName(r.problem.size))}</b>`:''} <b>${esc(_swapFault(r.problem.fault))}</b> · ${esc(_tkHm(r.problem.at))}</div>
      <button type="button" class="btn-primary zk-act"${B.busy?' disabled':''} aria-label="${esc(t('coHanded')+' · #'+(r.queue_num??'')+' '+(r.name||''))}" data-on-click="${_on('_bcwHanded',r.id)}">${T('coHanded')}</button></li>`).join('')}</ul></section>`:''}<section aria-labelledby="zk-w-t"><h2 id="zk-w-t" class="zk-h2">${T('zkWaitT')}<span class="ah-n">${wait.length}</span></h2>
    ${wait.length?`<ul class="zk-list">${wait.map(r=>`<li class="zk-row"><div class="zk-rn">${_bcwNum(r)}${r.checked_in_at?' '+_coWait(r.checked_in_at,(B.out||{}).warn,(B.out||{}).late):''}${_dqMark(r)}</div>${spec(r)}
      <button type="button" class="btn-primary zk-act"${r.waiver?'':' disabled'} data-on-click="${_on('_bcwGiveOpen',r.id)}">${T('zkGive')}</button></li>`).join('')}</ul>`:`<p class="zk-none">${T('zkNone')}</p>`}
    ${notIn?`<p class="zk-none">${esc(t('zkNotIn').replace('{0}',notIn))}</p>`:''}</section>
    <section aria-labelledby="zk-o-t"><h2 id="zk-o-t" class="zk-h2">${T('zkOnT')}<span class="ah-n">${on.length}</span></h2>
    ${on.length?`<ul class="zk-list">${on.map(r=>`<li class="zk-row"><div class="zk-rn">${_bcwNum(r)}${_dqMark(r)}</div><div class="zk-spec"><b><bdi>${esc(bikeOf(r))}</bdi></b>${r.checked_in_at?' · '+esc(_tkHm(r.checked_in_at)):''}</div>
      ${r._back?`<div class="zk-none">${T('zkBackL')}</div>`:`<div class="zk-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_bcwGiveOpen',r.id)}">${T('zkSwap')}</button>
      <button type="button" class="btn-sm btn-primary" data-on-click="${_on('_bcwRetOpen',r.id)}">${T('zkReturn')}</button></div>`}</li>`).join('')}</ul>`:`<p class="zk-none">${T('zkNoneOn')}</p>`}</section>`;
}
// ── Prep: each type and size booked (not yet on a bike) against the bikes ready, and the held bikes ──
function _bcwPrepHtml(){
  const B=_bcw(),T=k=>esc(t(k)),s=B.sess.find(x=>x.id===B.sid);if(!s)return'';
  const need={},key=(ty,z)=>ty+'|'+z;
  B.rows.filter(r=>(r.status==='waiting'||r.status==='active')&&!(r.bikes||[]).length&&!['Own','None'].includes(r.type_preference||'')).forEach(r=>{const ty=_bcwType(r),k=key(ty,_bcwFit(r));need[k]=(need[k]||0)+1;});
  const ready=b=>b.status==='available';
  const rows=Object.keys(need).sort().map(k=>{const[ty,z]=k.split('|');const n=need[k],rd=B.bikes.filter(b=>ready(b)&&_bcwFits(b,{type_preference:ty,size:z})).length;return{ty,z,n,rd,short:Math.max(0,n-rd)};});
  const held=B.rows.filter(r=>r.status==='waiting'&&(r.reserved_bike_no||r.assigned_bike_id||r.to_reserve));
  return`<section aria-labelledby="zk-p-t"><h2 id="zk-p-t" class="zk-h2">${esc(t('zkPrepT').replace('{0}',_bcwSessLbl(s)))}</h2>
    ${rows.length?`<div class="scroll"><table class="zk-tbl"><thead><tr><th scope="col">${T('zkType')}</th><th scope="col">${T('sizeWord')}</th><th scope="col">${T('zkNeed')}</th><th scope="col">${T('zkReady')}</th><th scope="col">${T('zkShort')}</th></tr></thead>
      <tbody>${rows.map(x=>`<tr${x.short?' class="zk-short"':''}><td>${typeBadge(x.ty)}</td><td>${esc(x.z||'—')}</td><td>${x.n}</td><td>${x.rd}</td><td>${x.short?`<b>${x.short}</b>`:'0'}</td></tr>`).join('')}</tbody></table></div>`:`<p class="zk-none">${T('zkNone')}</p>`}</section>
    <section aria-labelledby="zk-h-t"><h2 id="zk-h-t" class="zk-h2">${T('zkHoldsT')}<span class="ah-n">${held.length}</span></h2>
    ${held.length?`<ul class="zk-list">${held.map(r=>{const b=r.assigned_bike_id&&!String(r.assigned_bike_id).startsWith('[')?_bcwBike(r.assigned_bike_id):null;return`<li class="zk-row"><div class="zk-rn">${_bcwNum(r)}</div><div class="zk-spec">${typeBadge(_bcwType(r))} <b><bdi>${esc(b?_bcwBikeLbl(b):r.reserved_bike_no?'#'+r.reserved_bike_no:t('zkToHold'))}</bdi></b></div></li>`;}).join('')}</ul>`:`<p class="zk-none">${T('zkNoHolds')}</p>`}</section>`;
}
// ── Fleet ──
const BCW_ST={available:'zkAvail','in-use':'zkOut',maintenance:'maintLabel',missing:'missingLabel',check:'zkCheck'};
function _bcwFleetHtml(){
  const B=_bcw(),T=k=>esc(t(k)),q=B.q.toLowerCase();
  const list=B.bikes.filter(b=>(B.ff==='all'||b.status===B.ff)&&(!q||[b.bike_number,b.name,b.tag_uid,b.type].some(v=>String(v??'').toLowerCase().includes(q))));
  const chip=(k,l)=>`<button type="button" class="toggle-btn${B.ff===k?' active':''}" aria-pressed="${B.ff===k}" data-on-click="${_on('_bcwFf',k)}">${T(l)} <span class="ah-n">${k==='all'?B.bikes.length:B.bikes.filter(b=>b.status===k).length}</span></button>`;
  return`<section aria-label="${T('zkTabFleet')}"><input id="zk-q" type="search" class="zk-q" autocomplete="off" maxlength="40" value="${esc(B.q)}" placeholder="${T('zkFleetSearch')}" aria-label="${T('zkFleetSearch')}" data-on-input="${_on('_bcwFind',_EL)}">
    <div class="zk-pick" role="group" aria-label="${T('zkStatusL')}">${chip('all','zkAll')}${chip('available','zkAvail')}${chip('in-use','zkOut')}${chip('maintenance','maintLabel')}${chip('missing','missingLabel')}</div>
    <ul class="zk-list">${list.slice(0,300).map(b=>`<li class="zk-row" data-bike="${esc(b.id)}"><div class="zk-rn"><b><bdi>${esc(_bcwBikeLbl(b))}</bdi></b>${_dqMark({id:'bike:'+b.id})}</div>
      <div class="zk-spec">${typeBadge(b.type||'Any')} ${esc(b.size||'')} · <span class="zk-st zk-st-${esc(b.status)}">${T(BCW_ST[b.status]||'zkAvail')}</span>${b.holder?' · '+esc(t('zkWith').replace('{0}',b.holder.num??'').replace('{1}',b.holder.name||'')):''}${b.reports?' · '+esc(t('zkReportsN').replace('{0}',b.reports)):''}</div>
      <div class="zk-acts">${b.status==='available'?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_bcwStatus',b.id,'maintenance')}">${T('maintBtn')}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_bcwStatus',b.id,'missing')}">${T('missingBtn')}</button>`:''}
        ${b.status==='missing'?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_bcwStatus',b.id,'available')}">${T('foundBtn')}</button>`:''}
        <button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_bcwRepOpen',b.id)}">${T('zkReport')}</button></div></li>`).join('')}</ul>
    ${list.length?'':`<p class="zk-none">${T('zkBikeNotFound')}</p>`}<p class="zk-none">${T('zkMaintNote')}</p></section>`;
}
function _bcwFf(k){_bcw().ff=k;_bcwPaint();}
function _bcwFind(el){const B=_bcw();B.q=String(el.value||'').slice(0,40);const p=el.selectionStart;_bcwPaint();const i=document.getElementById('zk-q');if(i){i.focus();try{i.setSelectionRange(p,p);}catch(_){}}}
// ── The pop-ups (centred): give / swap, return, report ──
function _bcwGiveOpen(id){const B=_bcw();B.dlg={k:'give',id,typed:'',msg:'',photo:'',up:false};_bcwPaint();setTimeout(()=>{const i=document.getElementById('zk-bno');if(i)i.focus();},0);}
function _bcwRetOpen(id){_bcw().dlg={k:'ret',id,cond:'ok',note:'',photo:'',up:false,msg:''};_bcwPaint();}
function _bcwRepOpen(bike){_bcw().dlg={k:'rep',bike,fault:'',note:'',photo:'',up:false,msg:''};_bcwPaint();}
// An incident on the session picked: a near miss, a hazard, a fall. It names nobody unless the crew type who.
function _bcwIncOpen(){_bcw().dlg={k:'inc',kind:'',sev:'',who:'',note:'',msg:''};_bcwPaint();}
function _bcwIncSet(k,v){const D=_bcw().dlg;if(!D)return;const w=document.getElementById('zk-who');if(w)D.who=w.value;D[k]=D[k]===v&&k==='sev'?'':v;_bcwPaint();}
async function _bcwInc(){
  const B=_bcw(),D=B.dlg;if(!D||!D.kind)return;
  const nt=document.getElementById('zk-note'),w=document.getElementById('zk-who');if(nt)D.note=nt.value;if(w)D.who=w.value;
  await _bcwCall('bikecrew_incident',{p_session:B.sid,p_kind:D.kind,p_severity:D.sev||null,p_who:D.who.trim()||null,p_note:D.note.trim()||null});
}
function _bcwClose(){_bcw().dlg=null;_bcwPaint();const b=document.getElementById('zk-scan');if(b)try{b.focus();}catch(_){}}
function _bcwBg(ev,el){if(ev.target===el)_bcwClose();}
function _bcwDlgPaint(){
  const B=_bcw(),D=B.dlg,T=k=>esc(t(k)),m=document.getElementById('return-modal'); // the desk's centred pop-up host (the crew never opens the desk's return)
  if(!m)return;
  if(!D){if(m.dataset.bcw){delete m.dataset.bcw;m.style.display='none';m.innerHTML='';}return;}
  m.dataset.bcw='1';
  const keep=document.activeElement&&m.contains(document.activeElement)?document.activeElement.id:'';
  const nt=document.getElementById('zk-note');if(nt)D.note=nt.value;
  const r=D.id?B.rows.find(x=>x.id===D.id):null,busy=B.busy;
  const btns=(ok,lbl,dis)=>`<div class="modal-footer"><button type="button" class="btn-secondary" data-on-click="${_on('_bcwClose')}">${T('closeBtn')}</button><button type="button" id="zk-ok" class="btn-primary"${busy||dis?' disabled':''} data-on-click="${_on(ok)}">${esc(lbl)}</button></div>`;
  const photo=l=>`<div class="form-group"><span id="zk-ph-l">${T(l||'retPhotoLabel')}</span><div class="flx-rt-prow">${D.photo?`<img src="${esc(D.photo)}" alt="${T('retPhotoAlt')}" class="flx-rt-thumb">`:''}
    <label class="btn-secondary btn-sm flx-rt-pbtn">${T(D.up?'retPhotoBusy':D.photo?'retPhotoAgain':'retPhotoAdd')}<input type="file" accept="image/*" capture="environment" class="flx-file-in" aria-labelledby="zk-ph-l" data-on-change="${_on('_bcwPhoto',_EL)}"${D.up?' disabled':''}></label></div></div>`;
  const msg=D.msg?`<p class="zk-msg zk-bad" role="alert">${esc(D.msg)}</p>`:'';
  let body='';
  if(D.k==='give'&&r){
    const swap=(r.bikes||[]).length>0,fit=B.bikes.filter(b=>b.status==='available'&&_bcwFits(b,r)).slice(0,8);
    body=`<div class="modal-title" id="zk-d-t">${esc(t(swap?'zkSwapT':'zkGiveT').replace('{0}','#'+(r.queue_num??'')+' '+(r.name||'')))}</div>
      <div class="modal-sub">${typeBadge(_bcwType(r))}${r.height?' · '+esc(r.height+' '+t('cmUnit')+' · '+t('zkFits').replace('{0}',_bcwFit(r))):''}</div>
      <div class="form-group"><label for="zk-bno">${T('zkBikeNo')}</label><input id="zk-bno" type="text" inputmode="numeric" autocomplete="off" maxlength="40" value="${esc(D.typed)}" data-on-input="${_on('_bcwTyped',_EL)}" data-on-keydown="${_on('_bcwTypedKey',_EV)}"></div>
      <div class="form-group"><span class="zk-lbl">${T('zkSuggest')}</span>${fit.length?`<div class="zk-pick">${fit.map(b=>`<button type="button" class="toggle-btn" data-on-click="${_on('_bcwGive',b.id)}"><bdi>${esc(_bcwBikeLbl(b))}</bdi></button>`).join('')}</div>`:`<p class="zk-none">${T('zkNoFit')}</p>`}</div>
      ${B.out?photo(D.need||_outTy(B.out.types,_bcwResolve(D.typed))?'outPhoto':''):''}<p class="zk-msg">${T('zkHelmet')}</p>${msg}${btns('_bcwGiveTyped',t(swap?'zkSwap':'zkGive'),!D.typed||D.up)}`;
  }else if(D.k==='ret'&&r){
    const c=(v,l)=>`<button type="button" class="toggle-btn dk-f1${D.cond===v?' active':''}" aria-pressed="${D.cond===v}" data-on-click="${_on('_bcwCond',v)}">${T(l)}</button>`;
    body=`<div class="modal-title" id="zk-d-t">${T('retTitle')} · <bdi dir="ltr">#${esc(String(r.queue_num??''))}</bdi> <bdi>${esc(r.name||'')}</bdi></div>
      <div class="modal-sub"><bdi>${esc((r.bikes||[]).map(id=>_bcwBikeLbl(_bcwBike(id))).join(', '))}</bdi></div>
      ${r.owes?`<p class="zk-msg zk-warn">${T('zkOwes')}</p>`:''}
      <div class="form-group"><span id="zk-c-l">${T('retCondLabel')}</span><div role="group" aria-labelledby="zk-c-l" class="dk-rt-grp">${c('ok','retCondOk')}${c('needs_check','retCondCheck')}${c('damaged','retCondDamaged')}</div></div>
      ${D.cond==='damaged'?photo():''}
      <div class="form-group"><label for="zk-note">${T('retNotesLabel')}</label><textarea id="zk-note" rows="2" maxlength="240" placeholder="${T('retNotesPh')}">${esc(D.note)}</textarea></div>${msg}${btns('_bcwReturn',t('retConfirmBtn'),D.up)}`;
  }else if(D.k==='rep'){
    const b=_bcwBike(D.bike);
    body=`<div class="modal-title" id="zk-d-t">${esc(t('zkReportT').replace('{0}',_bcwBikeLbl(b)))}</div>
      <div class="form-group"><span id="zk-f-l">${T('zkFault')}</span><div role="group" aria-labelledby="zk-f-l" class="zk-pick">${BCW_FAULTS.map(([v,l])=>`<button type="button" class="toggle-btn${D.fault===v?' active':''}" aria-pressed="${D.fault===v}" data-on-click="${_on('_bcwFault',v)}">${T(l)}</button>`).join('')}</div></div>
      <div class="form-group"><label for="zk-note">${T('retNotesLabel')}</label><textarea id="zk-note" rows="2" maxlength="300">${esc(D.note)}</textarea></div>${photo()}${msg}${btns('_bcwReport',t('zkReport'),!D.fault||D.up)}`;
  }else if(D.k==='inc'){
    const g=(k,o,l,id)=>`<div class="form-group"><span id="${id}">${T(l)}</span><div role="group" aria-labelledby="${id}" class="zk-pick">${Object.keys(o).map(v=>`<button type="button" class="toggle-btn${D[k]===v?' active':''}" aria-pressed="${D[k]===v}" data-on-click="${_on('_bcwIncSet',k,v)}">${T(o[v])}</button>`).join('')}</div></div>`;
    body=`<div class="modal-title" id="zk-d-t">${T('incdMenu')}</div>${g('kind',BKI_K,'incdKind','zk-ik')}${g('sev',INC_SEV,'sfsSev','zk-is')}
      <div class="form-group"><label for="zk-who">${T('incdWho')}</label><input id="zk-who" type="text" maxlength="120" autocomplete="off" value="${esc(D.who)}"></div>
      <div class="form-group"><label for="zk-note">${T('incdNote')}</label><textarea id="zk-note" rows="2" maxlength="1000">${esc(D.note)}</textarea></div>${msg}${btns('_bcwInc',t('incdMenu'),!D.kind)}`;
  }else{B.dlg=null;delete m.dataset.bcw;m.style.display='none';m.innerHTML='';return;}
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_bcwBg',_EV,_EL)}"><div id="bcw-modal" class="modal-box dk-mw420" role="dialog" aria-modal="true" aria-labelledby="zk-d-t">${body}</div></div>`;
  m.style.display='flex';
  const f=keep&&document.getElementById(keep);if(f)try{f.focus();}catch(_){}
}
function _bcwTyped(el){const D=_bcw().dlg;if(!D)return;D.typed=String(el.value||'').trim();const ok=document.getElementById('zk-ok');if(ok)ok.disabled=!D.typed||_bcw().busy;}
function _bcwTypedKey(ev){if(ev&&ev.key==='Enter'){ev.preventDefault();_bcwGiveTyped();}}
function _bcwCond(v){const D=_bcw().dlg;if(D){D.cond=v;_bcwPaint();}}
function _bcwFault(v){const D=_bcw().dlg;if(D){D.fault=v;_bcwPaint();}}
// A bike from what was typed or scanned: its number, a tag's UID or its id (the fleet this screen holds).
function _bcwResolve(code){
  let c=String(code||'').trim();try{const u=new URL(c);c=u.searchParams.get('bike')||c;}catch(_){}
  c=_asciiDigits(c).replace(/^#/,'');const up=c.toUpperCase().replace(/[^0-9A-Z]/g,''),B=_bcw();
  return B.bikes.find(b=>/^\d{1,4}$/.test(c)&&String(b.bike_number)===String(Number(c)))||B.bikes.find(b=>b.id===c)||(up?B.bikes.find(b=>String(b.tag_uid||'').toUpperCase().replace(/[^0-9A-Z]/g,'')===up):null)||null;
}
function _bcwGiveTyped(){const D=_bcw().dlg;if(!D||!D.typed)return;const b=_bcwResolve(D.typed);if(!b){D.msg=t('zkBikeNotFound');_bcwPaint();return;}_bcwGive(b.id);}
// The database's refusals, said in the crew's words
function _bcwErr(e){
  const m=String((e&&(e.message||e.details))||e||'');
  const now=(m.split(/BIKE_CREW_(?:CHANGED|BACK|NOW): /)[1]||'').trim(),st=k=>t(BCW_ST[k]||'zkAvail');
  if(/BIKE_CREW_CHANGED/.test(m))return t('zkChanged').replace('{0}',()=>now&&now!=='-'?now:t('zkNoBike'));
  if(/BIKE_CREW_BACK/.test(m))return t('zkBackFirst').replace('{0}',()=>t({damaged:'retCondDamaged',needs_check:'retCondCheck'}[now]||'retCondOk'));
  if(/BIKE_CREW_NOW/.test(m))return t('zkBikeBusy').replace('{0}',()=>st(now));
  if(/BIKE_UNAVAILABLE/.test(m))return t('zkBikeBusy').replace('{0}',(m.split(' is ')[1]||'').trim());
  if(/BIKE_CREW_MOVED/.test(m))return t('zkMoved');if(/BIKE_CREW_NO_UNDO/.test(m))return t('zkNoUndo');
  if(/BIKE_CREW_SESSION/.test(m))return t('zkSessErr');if(/BIKE_CREW_NO_WAIVER/.test(m))return t('zkNoWaiver');
  if(/BAD_BOOKING_STATE/.test(m))return t('zkNotIn2');if(/BIKE_NOT_FOUND/.test(m))return t('zkBikeNotFound');
  if(/BIKE_CREW_NOTE/.test(m))return t('zkNoteNeeded');
  return t('zkFailed');
}
async function _bcwCall(fn,args,done){
  const B=_bcw();if(B.busy)return false;B.busy=true;_bcwDlgPaint();
  let r,q=null;
  if(BCW_SYNC[fn]){const op=_bcwOp(BCW_SYNC[fn],args);q=await _dqTry(op.bid,()=>_crwSync(op),op);r=q.queued?{data:{queued:true}}:q.r;}
  else{try{r=await sb.rpc(fn,args);}catch(e){r={error:e};}}
  B.busy=false;
  if(r.error){
    if(B.dlg){B.dlg.msg=_bcwErr(r.error);_bcwDlgPaint();}else{toast(_bcwErr(r.error),'error');}
    if(/BIKE_CREW_(CHANGED|BACK|NOW)|BIKE_UNAVAILABLE/.test(String(r.error.message||'')))_bcwLoad(); // another phone was first: what the server holds, under the words
    return false;
  }
  if(q&&q.queued){B.last=null;B.dlg=null;_bcwLay();_bcwPaint();toast(t('dqSavedToast'));return r.data;} // the last action is still on this phone: it is taken back in the list (Discard)
  if(done){B.last=done;B.lastAt=Date.now();}
  B.dlg=null;await _bcwLoad();return r.data||true;
}
async function _bcwGive(bike){
  const B=_bcw(),D=B.dlg,r=D&&B.rows.find(x=>x.id===D.id),b=_bcwBike(bike);if(!r)return;
  const lbl=_bcwBikeLbl(b),swap=(r.bikes||[]).length>0,pic=D.photo;
  if(D.up)return;
  if(B.out&&!pic&&!_isOffline()&&_outTy(B.out.types,b)){D.typed=String(b.bike_number??b.id);D.need=true;D.msg=t('outPhotoNeed');_bcwDlgPaint();return;} // this type goes out with a picture (Settings)
  const got=await _bcwCall('bikecrew_give',{p_booking:r.id,p_bike:bike},(swap?t('zkSwap'):t('zkGive'))+' #'+(r.queue_num??'')+' '+lbl);
  if(got){toast(t('zkGiven').replace('{0}',lbl).replace('{1}',r.queue_num??'').replace('{2}',r.name||''));try{navigator.vibrate(60);}catch(_){}
    if(pic&&!got.queued){let w; // kept on this phone, the picture goes after it (_dqAfter)
      try{w=await sb.rpc('bikecrew_hand_photo',{p_booking:r.id,p_photo:pic});}catch(e){w={error:e};}if(w&&w.error)toast(t('zkFailed'),'error');}}
}
// Another bike handed to a rider who asked for one: the row goes here, on the desk's Collection list and on the TV; Undo is in the header.
async function _bcwHanded(id){const r=_bcw().rows.find(x=>x.id===id);if(r)await _bcwCall('bikecrew_swap_done',{p_booking:id},t('coHanded')+' #'+(r.queue_num??''));}
async function _bcwReturn(){
  const B=_bcw(),D=B.dlg,r=D&&B.rows.find(x=>x.id===D.id);if(!r)return;
  const nt=document.getElementById('zk-note');if(nt)D.note=nt.value;
  if(await _bcwCall('bikecrew_return',{p_booking:r.id,p_condition:D.cond,p_note:D.note||null,p_photo:D.cond==='damaged'&&D.photo||null},t('zkReturn')+' #'+(r.queue_num??'')))toast(t('zkReturned').replace('{0}',r.queue_num??'').replace('{1}',r.name||''));
}
async function _bcwReport(){
  const B=_bcw(),D=B.dlg;if(!D||!D.fault)return;
  const nt=document.getElementById('zk-note');if(nt)D.note=nt.value;
  if(D.fault==='other'&&!String(D.note||'').trim()){D.msg=t('zkNoteNeeded');_bcwDlgPaint();return;}
  if(await _bcwCall('bikecrew_report',{p_bike:D.bike,p_fault:D.fault,p_note:D.note||null,p_photo:D.photo||null},t('zkReport')+' '+_bcwBikeLbl(_bcwBike(D.bike))))toast(t('zkReported'));
}
async function _bcwStatus(bike,to){
  const b=_bcwBike(bike),lbl=_bcwBikeLbl(b),st=t(to==='available'?'foundBtn':to==='missing'?'missingLabel':'maintLabel');
  if(await _bcwCall('bikecrew_status',{p_bike:bike,p_to:to},lbl+': '+st))toast(t('zkStatusSet').replace('{0}',lbl).replace('{1}',st));
}
async function _bcwUndo(){
  const B=_bcw();if(B.busy)return;B.busy=true;
  let r;try{r=await sb.rpc('bikecrew_undo');}catch(e){r={error:e};}
  B.busy=false;B.last=null;
  if(r.error)toast(_bcwErr(r.error),'error');else toast(t('zkUndone'));
  await _bcwLoad();
}
// The damage photo: the photos bucket, as the desk's return picture (only its address is kept)
async function _bcwPhoto(el){
  const D=_bcw().dlg,f=el&&el.files&&el.files[0];if(!D||!f)return;
  D.up=true;_bcwDlgPaint();
  try{const{blob,type,ext,bmp}=await _webShrink(f);try{bmp&&bmp.close();}catch(_){}
    if(!blob||blob.size>5*1024*1024)throw new Error('big');
    const path='p/crew-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;
    const{error}=await sb.storage.from('photos').upload(path,blob,{contentType:type,upsert:false,cacheControl:'31536000'});
    if(error)throw error;
    D.photo=sb.storage.from('photos').getPublicUrl(path).data.publicUrl;
  }catch(e){D.msg=t('webEdUploadErr');}
  D.up=false;_bcwDlgPaint();
}
// A scan: a bike's sticker or tag (its number, a tag, the ?bike= address) or a rider's ticket.
function _bcwScanned(txt){
  const B=_bcw(),v=String(txt||'').trim();
  const tk=_tcdBase(v).match(/^MMC-(?:(\d+)-)?([0-9a-zA-Z][0-9a-zA-Z-]{3,7})$/i);
  if(tk){const r=B.rows.find(x=>String(x.id).toLowerCase().startsWith(tk[2].toLowerCase())&&(tk[1]==null||String(x.queue_num)===tk[1]));
    if(!r){_scanBanner('err',t('scanNotFound'));return;}
    closeScanModal(false);B.tab='hand';if(r.status==='active')((r.bikes||[]).length?_bcwRetOpen:_bcwGiveOpen)(r.id);else{toast(t('zkNotIn2'),'warning');_bcwPaint();}return;}
  const b=_bcwResolve(v);
  if(!b){_scanBanner('err',t('zkBikeNotFound'));return;}
  try{navigator.vibrate(80);}catch(_){}
  closeScanModal(false);
  if(B.dlg&&B.dlg.k==='give'){_bcwGive(b.id);return;} // the give pop-up open: the scanned bike is the one given
  if(b.holder&&b.status==='in-use'){const r=B.rows.find(x=>x.id===b.holder.booking);if(r){B.tab='hand';_bcwRetOpen(r.id);return;}}
  B.tab='fleet';B.q=String(b.bike_number??b.name??'');B.ff='all';_bcwPaint();
}
async function _bcwOut(){if(await askConfirm({title:t('zkOutQ'),body:esc(t('zkOutBody')),confirmLabel:t('zgOut'),confirmClass:'btn-red'})){clearInterval(_bcw().t);lockStaff();}}

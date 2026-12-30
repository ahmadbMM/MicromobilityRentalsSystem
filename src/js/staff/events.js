// ── The events part (options 58, 59, 60 and 64, 2026-12-30, 20261231170800) ──
// Loaded at the first opening: a race's or a trip's window (_evxOpen) and the switch that stops new bookings (_bstOpen).
// One centred host, #evx: drawn whole at each change, what is typed kept by the state each part holds.
function _evxHost(){let h=document.getElementById('evx');if(!h){h=document.createElement('div');h.id='evx';h.setAttribute('data-host','');document.body.prepend(h);}return h;} // first in the page: a booking opened from it stands over it
function _evxSheet(cls,title,sub,body,foot,close){
  const h=_evxHost(),was=document.activeElement&&h.contains(document.activeElement)?document.activeElement.id:'',sc=h.querySelector('.chrome-dbody'),top=sc?sc.scrollTop:0,fresh=!h.firstChild;
  h.style.display='block';
  h.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_evxBg',_EV,_EL,close)}"><div class="confirm-box ${cls}" role="dialog" aria-modal="true" aria-labelledby="evx-t">
    <div class="chrome-dh10"><div class="evx-head"><h2 class="chrome-dt" id="evx-t">${esc(title)}</h2>${sub?`<div class="evx-sub">${sub}</div>`:''}</div><button type="button" data-on-click="${_on(close)}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody">${body}</div>${foot?`<div class="chrome-dact">${foot}</div>`:''}</div></div>`;
  if(fresh)h.querySelector('.modal-backdrop').classList.add('evx-in');
  const b=h.querySelector('.chrome-dbody');if(b)b.scrollTop=top;
  const f=was&&document.getElementById(was);if(f&&f!==document.activeElement)try{f.focus({preventScroll:true});}catch(_){}
}
function _on_evxBg(event,el,close){if(event.target===el)globalThis[close]();}
function _evxHide(){const h=_evxHost();h.innerHTML='';h.style.display='none';const f=S._evxFrom;S._evxFrom=null;try{if(f&&f.isConnected)f.focus();}catch(_){}}
// ── No new bookings until … (64) ──
// Admins only, as the database holds it (staff_book_stop). It always has an end, within seven days, and a line for riders in at
// least one language (the other language's page shows that one). The server writes the Log's line itself.
function _bstOpen(){
  if(!isAdmin()||_offlineStop(_bstOpen))return;
  const b=_bstStaff(),ms=b?Date.parse(b.until):0;
  S._evxFrom=document.activeElement;
  S._bst={day:b?_ksaYmd(ms):todayStr(),time:b?_ksaHm(b.until):'',en:b?b.en||'':'',ar:b?b.ar||'':'',on:!!b,busy:false,err:''};_bstPaint();
}
function _bstClose(){if(S._bst&&S._bst.busy)return;S._bst=null;_evxHide();}
function _bstSet(k,v){const B=S._bst;if(B&&!B.busy)B[k]=v;}
function _bstPaint(){
  const B=S._bst;if(!B)return;
  const dis=B.busy?' disabled':'',f=(k,l,x,v)=>`<div class="form-group"><label for="bst-${k}">${esc(t(l))}</label><input id="bst-${k}" ${x} value="${esc(v)}"${dis} data-on-input="${_on('_bstSet',k,_P('value'))}"></div>`,max=_ksaYmd(Date.now()+7*864e5);
  _evxSheet('bst-box',t('bstTitle'),'',`<div class="bst-when">${f('day','bstDay',`type="date" min="${todayStr()}" max="${max}"`,B.day)}${f('time','bstTime','type="time"',B.time)}</div>
    ${f('en','bstEn','type="text" lang="en" dir="ltr" maxlength="160" autocomplete="off"',B.en)}${f('ar','bstAr','type="text" lang="ar" dir="rtl" maxlength="160" autocomplete="off"',B.ar)}
    <p class="evx-note">${esc(t('bstKeep'))}</p><div class="inc-err" role="alert">${esc(B.err)}</div>`,
    `<button type="button" class="btn-secondary"${dis} data-on-click="${_on('_bstClose')}">${esc(t('cancelBtn'))}</button><button type="button" class="${B.on?'btn-primary':'btn-red'}" id="bst-go"${dis} data-on-click="${_on('_bstGo')}">${esc(B.busy?t('pgSaving'):t(B.on?'saveBtn':'bstBtn'))}</button>`,'_bstClose');
}
async function _bstGo(){
  const B=S._bst;if(!B||B.busy)return;
  const at=/^\d{4}-\d{2}-\d{2}$/.test(B.day)&&/^\d{2}:\d{2}/.test(B.time)?Date.parse(`${B.day}T${B.time.slice(0,5)}:00+03:00`):NaN;
  if(!(at>Date.now())||at>Date.now()+7*864e5){B.err=t('bstBadT');_bstPaint();return;}
  if(!B.en.trim()&&!B.ar.trim()){B.err=t('bstBadW');_bstPaint();return;}
  B.busy=true;B.err='';_bstPaint();
  const e=await _bstSend({p_until:new Date(at).toISOString(),p_en:B.en.trim(),p_ar:B.ar.trim()});
  B.busy=false;if(S._bst!==B)return;
  if(e){B.err=e;_bstPaint();return;}
  _bstClose();
}
// The words of the refusal, or '' once the database holds it.
async function _bstSend(a){
  let r;try{r=await sb.rpc('staff_book_stop',a);}catch(e){r={error:e};}
  if(r.error||!r.data||r.data.ok!==true)return r.error&&_rpcAbsent(r.error)?t('dbPending'):r.error?/BAD_UNTIL/.test(r.error.message||'')?t('bstBadT'):/NEED_WORDS/.test(r.error.message||'')?t('bstBadW'):_rpcSay(r.error):t('errSomethingWrong');
  const v=r.data.stop||null,b={...(_BIZ||{})};if(v)b.book_stop=v;else delete b.book_stop;
  if(_BIZ_FULL)S.staffOptions={...(S.staffOptions||{}),biz:b};
  _BIZ=b;const B=_evxB();if(B.d)B.d.stop=v;
  if(S.staffTab==='dashboard')renderDashboard();
  return'';
}
async function _bstOff(){
  if(!isAdmin()||S._bstOffB||_offlineStop(_bstOff))return;
  S._bstOffB=true;const e=await _bstSend({p_until:null,p_en:null,p_ar:null});S._bstOffB=false;
  if(e)toast(e,'error');
}
// ── One window per race or trip (58, 59, 60) ──
// Tabs: At a glance, Plan, and Villas on the AlUla trip. S._evx: {sid, tab, list, plan (staff_event_plan's answer, by session),
// err, busy, ed (the task being edited), add (the new task's fields), v (the Villas tab's own)}. The figures are read from the
// bookings this device holds, and drawn again when those change (_evxWatch) unless somebody is typing.
function _evxOpen(sid,tab){
  const s=_sessGet(sid);if(!_evxKind(s)||!_deskTabOk('queue'))return;
  S._evxFrom=document.activeElement;
  const X=S._evx={sid:String(sid),tab:tab||'glance',list:'',plan:{},err:'',busy:false,ed:null,add:{title:'',due:'',who:''},v:{sel:{},ed:null,err:''},vol:null,shirt:null,q:S.queue};
  _evxPaint();_evxPlanLoad(X.sid);if(X.tab==='villas')_evxTripLoad();_evxExtra();
  clearInterval(S._evxT);S._evxT=setInterval(_evxWatch,1500);
}
function _evxClose(){const X=S._evx;if(X&&X.busy)return;S._evx=null;clearInterval(S._evxT);_evxHide();_evxAsk(true);}
function _evxTyping(){const a=document.activeElement;return !!(a&&/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)&&_evxHost().contains(a));}
function _evxWatch(){const X=S._evx;if(!X){clearInterval(S._evxT);return;}if(X.q!==S.queue&&!X.busy&&!_evxTyping()){X.q=S.queue;_evxPaint();}}
function _evxTab(k){const X=S._evx;if(!X||X.busy||X.tab===k&&!X.list)return;X.tab=k;X.list='';X.err='';X.ed=null;_evxPaint();const b=_evxHost().querySelector('.chrome-dbody');if(b)b.scrollTop=0;if(k==='villas')_evxTripLoad();}
function _evxTripLoad(){const X=S._evx;_evxTrip(_sessGet(X.sid)).forEach(s=>{const id=String(s.id);if(id!==X.sid&&!X.plan[id])_evxPlanLoad(id);});}
async function _evxPlanLoad(sid){
  const X=S._evx;if(!X)return;
  let r;try{r=await sb.rpc('staff_event_plan',{p_session:sid});}catch(e){r={error:e};}
  if(S._evx!==X)return;
  if(r.error||!r.data||r.data.ok!==true){X.plan[sid]={err:r.error&&_rpcAbsent(r.error)?t('dbPending'):t('errSomethingWrong')};}
  else X.plan[sid]=r.data;
  _evxPaint();
}
function _evxPaint(){
  const X=S._evx;if(!X)return;
  const s=_sessGet(X.sid);if(!s){_evxClose();return;}
  const left=_evxOpenTasks(X),tabs=[['glance','evxTabGlance',''],['plan','evxTabPlan',left?` · ${left}`:'']].concat(_isAl(s)?[['villas','evxTabVillas','']]:[]);
  const body=X.list?_evxListHtml(X,s):X.tab==='plan'?_evxPlanHtml(X,s):X.tab==='villas'&&_isAl(s)?_evxVillasHtml(X,s):_evxGlanceHtml(X,s);
  _evxSheet('evx-box'+(X.tab==='villas'?' evx-wide':''),_evName(s),esc(_sessLabel(s)),
    `<div class="toggle-group evx-tabs" role="group" aria-label="${esc(_evName(s))}">${tabs.map(([k,l,n])=>`<button type="button" class="toggle-btn${X.tab===k?' active':''}" aria-pressed="${X.tab===k?'true':'false'}" id="evx-tab-${k}" data-on-click="${_on('_evxTab',k)}">${esc(t(l))}${n}</button>`).join('')}</div>${body}`,'','_evxClose');
}
// ── At a glance (59) ──
function _evxRows(sid){return(_qBySession().get(sid)||[]).filter(e=>['waiting','active','done'].includes(e.status)&&_apprOf(e)!=='rejected');}
async function _evxExtra(){
  const X=S._evx,s=X&&_sessGet(X.sid);if(!s)return;
  const jobs=[];
  if(_deskTabOk('volunteers'))jobs.push(Promise.resolve(sb.from('volunteer_shifts').select('customer_id,status').eq('session_id',X.sid)).then(r=>{if(!r.error)X.vol=(r.data||[]).filter(v=>['interested','accepted','done'].includes(v.status));}));
  if(_tszAsk(s))jobs.push(Promise.resolve(sb.rpc('staff_shirt_sizes',{p_session:X.sid})).then(r=>{if(!r.error&&Array.isArray(r.data))X.shirt=new Map(r.data.map(x=>[String(x.c),TSZ.includes(x.s)?x.s:'']));}));
  await Promise.all(jobs.map(p=>p.catch(()=>{})));
  if(S._evx===X&&jobs.length&&!_evxTyping())_evxPaint();
}
// The shirt a booking asks for: [size or ''] where the event asks one, null where this booking takes none.
function _evxShirtOf(X,s,rows){
  if(_tszAsk(s))return X.shirt?e=>e.customerId&&X.shirt.has(String(e.customerId))?X.shirt.get(String(e.customerId)):null:null;
  if(rows.some(e=>(_vlOf(e)||{}).shirt))return e=>_vlOf(e)?_vlOf(e).shirt||'':null;
  if(rows.some(e=>e.partnerAsk&&typeof e.partnerAsk.shirt_got==='boolean'))return e=>e.partnerAsk&&e.partnerAsk.shirt_got===false?e.partnerAsk.shirt||'':null;
  return null;
}
// What a booking still lacks for this event, in words: the account's own details, then what the event asks.
function _evxMissing(e,s,shirt){
  const L=[],c=e.customerId?_custById(e.customerId):null;
  if(c){if(!e.phone&&!c.phone)L.push(t('phoneNum'));if(!c.gender)L.push(t('genderLabel'));if(!c.birth_date)L.push(t('birthDateLabel'));if(!c.nationality)L.push(t('nationalityLabel'));}
  if(_isRace(s)){const k=_vlStateOf(e);if(k==='none')L.push(t('evxmRace'));else if(k!=='solo'&&k!=='team')L.push(t('colPartner'));}
  else if(_isKtri(s)?!e.triRace:_isAl(s)?!_alRaceOk(e.alRace):_rideKind(s)==='runher'&&!e.runKm)L.push(t('evxmRace'));
  if(shirt&&shirt(e)==='')L.push(t('tszTitle'));
  if(_evxBikes(s)&&!_isOwnBike(e)&&resolvedType(e)!=='None'&&!(Number(e.height)>0)&&!e.size)L.push(t('heightLabel'));
  return L;
}
function _evxBikes(s){return _needsBike(s)||_isKtri(s);}
function _evxGlance(X,s){
  const rows=_evxRows(X.sid),all=_qBySession().get(X.sid)||[],appr=_isApprovalRide(s),shirt=_evxShirtOf(X,s,rows),L=new Map(),T=[];
  const add=(k,l,list,o)=>{L.set(k,{t:l,list,...o});return list.length;};
  const hold=all.filter(e=>(!appr||e.status!=='waitlist')&&_holdsSpot(e,s)&&_apprOf(e)!=='rejected');
  add('all',t('evxPlaces'),hold);T.push(['all',`\u2066${_placesTaken(s)} / ${_placesCap(s)}\u2069`,'']);
  const paid=rows.filter(e=>e.paid),owe=rows.filter(e=>_brOwes(e));
  if(paid.length||owe.length){add('paid',t('evxPaid'),paid);T.push(['paid',paid.length,isAdmin()?_money(_revenueOf(paid)):'']);add('owe',t('evxUnpaid'),owe);T.push(['owe',owe.length,'',owe.length?'warn':'']);}
  if(appr){const p=rows.filter(e=>_apprOf(e)==='pending');add('pend',t('evxPend'),p);T.push(['pend',p.length,'',p.length?'warn':'']);}
  const wl=all.filter(e=>e.status==='waitlist');if(wl.length){add('wl',t('waitlistLabel'),wl);T.push(['wl',wl.length,'']);}
  // an account that sees first names only does not hold what the others miss
  if(!S._piiMin){const m=rows.map(e=>[e,_evxMissing(e,s,shirt)]).filter(x=>x[1].length);add('miss',t('evxMiss'),m.map(x=>x[0]),{sub:new Map(m.map(x=>[x[0].id,x[1].join(' · ')]))});T.push(['miss',m.length,'',m.length?'warn':'']);}
  if(X.vol){const ok=X.vol.filter(v=>v.status!=='interested');L.set('vol',{t:t('evxVol'),vol:X.vol});T.push(['vol',ok.length,X.vol.length>ok.length?esc(t('evxVolAsk').replace('{0}',X.vol.length-ok.length)):'']);}
  const sh=[];if(shirt){const by=new Map();rows.forEach(e=>{const z=shirt(e);if(z===null)return;if(!by.has(z))by.set(z,[]);by.get(z).push(e);});
    [...by.keys()].sort((a,b)=>(TSZ.indexOf(a.replace('XXL','2XL'))+1||99)-(TSZ.indexOf(b.replace('XXL','2XL'))+1||99)).forEach(z=>{add('s:'+z,`${t('tszTitle')} · ${z||t('tszNone')}`,by.get(z));sh.push([z,by.get(z).length]);});}
  const bk=[];if(_evxBikes(s)){const D=_n6cPrepData(X.sid),rd=rows.filter(e=>e.status!=='done'&&!_isOwnBike(e)&&resolvedType(e)!=='None');
    const at=e=>{let ty=resolvedType(e)||'Any',z=Number(e.height)>0?bikeFit(e.height,ty):(e.size||'');if(z==='Kids'||ty==='Kids'){ty='Kids';z='Kids';}return ty+'|'+z;};
    D.types.forEach(ty=>{const cells=N6C_PREP_SIZES.filter(z=>D.need[ty+'|'+z]).map(z=>{const k=ty+'|'+z,n=D.need[k],h=D.have[k]||0,cmp=D.fleet&&ty!=='Any';
        return[k,z==='Kids'?'':z,n,cmp?h:null,cmp&&h<n+(ty===PREMIUM_TIERS['Road Carbon']?(D.need['Road Carbon|'+z]||0):0)];});
      if(D.noH[ty])cells.push([ty+'|',t('n6cPrepNoH'),D.noH[ty],null,false]);
      cells.forEach(([k,z])=>add('b:'+k,`${typeLabel(ty)}${z?' · '+z:''}`,rd.filter(e=>at(e)===k)));
      if(cells.length)bk.push([ty,cells]);});}
  return{T,L,sh,bk};
}
function _evxGlanceHtml(X,s){
  const G=_evxGlance(X,s),go=k=>`data-on-click="${_on('_evxList',k)}"`;
  const chips=(L)=>`<div class="evx-chips">${L.join('')}</div>`;
  return`<div class="evx-tiles">${G.T.map(([k,n,sub,c])=>`<button type="button" class="evx-tile${c?' evx-'+c:''}" data-evx-k="${esc(k)}" ${go(k)}><strong>${n}</strong><span>${esc(G.L.get(k).t)}</span>${sub?`<small>${sub}</small>`:''}</button>`).join('')}</div>
    ${G.sh.length?`<h3 class="evx-h">${esc(t('evxShirts'))}</h3>${chips(G.sh.map(([z,n])=>`<button type="button" class="evx-chip${z?'':' evx-warn'}" ${go('s:'+z)}><b>${z?`<bdi dir="ltr">${esc(z)}</bdi>`:esc(t('tszNone'))}</b><span>${n}</span></button>`))}`:''}
    ${G.bk.length?`<h3 class="evx-h">${esc(t('evxBikesH'))}</h3>${G.bk.map(([ty,cells])=>`<div class="evx-bk"><span class="evx-bk-t">${esc(typeLabel(ty))}</span>${chips(cells.map(([k,z,n,h,short])=>`<button type="button" class="evx-chip${short?' evx-short':''}" ${go('b:'+k)} aria-label="${esc(`${typeLabel(ty)} ${z}: ${h==null?n:t('evxNeedHave').replace('{0}',n).replace('{1}',h)}`)}">${z?`<b>${esc(z)}</b>`:''}<span><bdi dir="ltr">${n}${h==null?'':` / ${h}`}</bdi></span></button>`))}</div>`).join('')}`:''}`;
}
function _evxList(k){const X=S._evx;if(!X)return;X.list=k;_evxPaint();const b=_evxHost().querySelector('.chrome-dbody');if(b)b.scrollTop=0;const f=document.getElementById('evx-back');if(f)f.focus();}
function _evxListHtml(X,s){
  const G=_evxGlance(X,s),g=G.L.get(X.list),n=g?(g.vol||g.list).length:0;
  const head=`<div class="evx-lh"><button type="button" class="btn-sm btn-secondary" id="evx-back" data-on-click="${_on('_evxList','')}">${esc(t('evxBack'))}</button><h3 class="evx-h">${esc(g?g.t:'')} · ${n}</h3></div>`;
  if(!n)return head+_emptyState(esc(t('evxNobodyHere')),{icon:'people'});
  if(g.vol)return head+`<ul class="evx-list">${g.vol.map(v=>{const c=_custById(v.customer_id);return`<li class="evx-row"><span class="evx-tx"><b dir="auto">${esc((c&&c.name)||'—')}</b></span><span class="evx-tag ${v.status==='interested'?'evx-warn':'evx-ok'}">${esc(t(v.status==='interested'?'evxVolWait':'evxVolOk'))}</span></li>`;}).join('')}</ul>`;
  const pay=e=>e.paid?`<span class="evx-tag evx-ok">${esc(t('evxPaid'))}</span>`:_brOwes(e)?`<span class="evx-tag evx-warn">${esc(t('evxUnpaid'))}</span>`:'';
  return head+`<ul class="evx-list">${g.list.slice().sort((a,b)=>(a.queueNum||0)-(b.queueNum||0)).map(e=>`<li><button type="button" class="evx-row" data-on-click="${_on('_bdxOpen',e.id)}"><span class="evx-tx"><b dir="auto">${esc(e.name||'—')}</b><small><bdi>#${esc(String(e.queueNum||''))}</bdi>${g.sub&&g.sub.get(e.id)?' · '+esc(g.sub.get(e.id)):''}</small></span>${pay(e)}</button></li>`).join('')}</ul>`;
}
// ── Plan (58) ──
// A task: what, by when, who. The list for the kind of event (Settings > Business, event_plans) starts an empty plan in one
// tap, each date counted back from the event's. Ticked, changed and taken off through staff_event_task_set.
function _evxTasks(X){const p=X.plan[X.sid];return p&&Array.isArray(p.tasks)?p.tasks:null;}
function _evxOpenTasks(X){const L=_evxTasks(X);return L?L.filter(x=>!x.done_at).length:(_evxLeft(X.sid)||{}).n||0;}
function _evxUsual(s){const o=(S.staffOptions||{}).event_plans,L=o&&o[_evxKind(s)];return Array.isArray(L)?L.filter(x=>x&&x.t):[];}
function _evxFields(id,v,ppl,fn){
  const f=k=>`data-on-input="${_on(fn,k,_P('value'))}"`;
  return`<div class="form-group evx-f-t"><label for="${id}-title">${esc(t('evxTask'))}</label><input id="${id}-title" type="text" dir="auto" maxlength="200" autocomplete="off" value="${esc(v.title)}" ${f('title')}></div>
    <div class="form-group"><label for="${id}-due">${esc(t('evxDue'))}</label><input id="${id}-due" type="date" value="${esc(v.due||'')}" ${f('due')}></div>
    <div class="form-group"><label for="${id}-who">${esc(t('evxWho'))}</label><select id="${id}-who" class="filter-select" data-on-change="${_on(fn,'who',_P('value'))}"><option value="">${esc(t('evxNobody'))}</option>${ppl.map(p=>`<option value="${esc(p.id)}"${p.id===v.who?' selected':''}>${esc(p.name)}</option>`).join('')}</select></div>`;
}
function _evxPlanHtml(X,s){
  const P=X.plan[X.sid];if(!P)return skeletonList(3);
  if(P.err)return _loadErr(esc(P.err),_on('_evxPlanLoad',X.sid));
  const can=_editOk('queue'),me=_scMe(),today=todayStr(),L=P.tasks.slice().sort((a,b)=>Number(!!a.done_at)-Number(!!b.done_at)||String(a.due||'9999').localeCompare(String(b.due||'9999'))||a.id-b.id),dis=X.busy?' disabled':'';
  const open=L.filter(x=>!x.done_at),late=open.filter(x=>x.due&&x.due<today).length,us=_evxUsual(s);
  const row=x=>{
    if(can&&X.ed&&String(X.ed.id)===String(x.id))return`<li class="evx-task evx-ed">${_evxFields('evx-e',X.ed,_evxPeople(P,x),'_evxEdSet')}<div class="evx-ed-act"><button type="button" class="btn-sm btn-red"${dis} data-on-click="${_on('_evxDrop',x.id)}">${esc(t('removeBtn'))}</button><button type="button" class="btn-sm btn-secondary"${dis} data-on-click="${_on('_evxEdit','')}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-sm btn-primary"${dis} data-on-click="${_on('_evxEdSave')}">${esc(t('saveBtn'))}</button></div></li>`;
    const lt=!x.done_at&&x.due&&x.due<today,tick=can||x.who===me,sub=[`<bdi>${esc(x.who_name||t('evxNobody'))}</bdi>`,x.done_at?esc(t('evxDoneBy').replace('{0}',x.done_by?'\u2068'+x.done_by+'\u2069':'')):x.due?lt?`<span class="evx-late">${esc(t('evxLate'))} · ${esc(shortDate(x.due))}</span>`:esc(shortDate(x.due)):''].filter(Boolean).join(' · ');
    const tx=`<b dir="auto">${esc(x.title)}</b><small>${sub}</small>`;
    return`<li class="evx-task${x.done_at?' evx-done':''}"><button type="button" class="evx-tick" id="evx-k-${x.id}" role="checkbox" aria-checked="${x.done_at?'true':'false'}" aria-label="${esc(x.title)}"${tick?dis:' disabled'} data-on-click="${_on('_evxDone',x.id)}">${x.done_at?_tk(14):''}</button>${can?`<button type="button" class="evx-tx" data-on-click="${_on('_evxEdit',x.id)}">${tx}</button>`:`<div class="evx-tx">${tx}</div>`}</li>`;
  };
  return`${L.length?`<p class="evx-sum" role="status">${open.length?`${esc(t('evxLeft').replace('{0}',open.length))}${late?` · <span class="evx-late">${esc(t('evxLateN').replace('{0}',late))}</span>`:''}`:esc(t('evxAllDone'))}</p><ul class="evx-list">${L.map(row).join('')}</ul>`:_emptyState(esc(t('evxPlanNone')),{icon:'boxOn',act:can&&us.length?`<button type="button" class="btn-primary" id="evx-start"${dis} data-on-click="${_on('_evxStart')}">${esc(t('evxStart'))} (${us.length})</button>`:''})}
    <div class="inc-err" role="alert">${esc(X.err)}</div>
    ${can?`<h3 class="evx-h">${esc(t('evxAdd'))}</h3><div class="evx-form">${_evxFields('evx-a',X.add,P.people||[],'_evxAddSet')}<button type="button" class="btn-primary" id="evx-add"${dis} data-on-click="${_on('_evxAddGo')}">${esc(t('evxAdd'))}</button></div>`:''}`;
}
// Whoever holds a task stays in its list, a disabled account included.
function _evxPeople(P,x){const L=P.people||[];return x.who&&!L.some(p=>p.id===x.who)?[...L,{id:x.who,name:x.who_name||'—'}]:L;}
function _evxAddSet(k,v){const X=S._evx;if(X)X.add[k]=v;}
function _evxEdSet(k,v){const X=S._evx;if(X&&X.ed)X.ed[k]=v;}
function _evxEdit(id){const X=S._evx;if(!X||X.busy)return;const x=(_evxTasks(X)||[]).find(y=>String(y.id)===String(id));X.err='';X.ed=x?{id:x.id,title:x.title,due:x.due||'',who:x.who||''}:null;_evxPaint();if(x){const i=document.getElementById('evx-e-title');if(i)i.focus();}}
// One write of the window: its buttons off while it runs, its refusal said in the window. Answers the function's data, or null.
async function _evxSend(fn,args){
  const X=S._evx;if(!X||X.busy)return null;
  if(!sb||_isOffline()){X.err=t('errConnection');_evxPaint();return null;}
  X.busy=true;X.err='';_evxPaint();
  let r;try{r=await _roFree(()=>sb.rpc(fn,args));}catch(e){r={error:e};}
  X.busy=false;if(S._evx!==X)return null;
  if(r.error||r.data==null){X.err=r.error?_rpcAbsent(r.error)?t('dbPending'):_rpcSay(r.error):t('errSomethingWrong');_evxPaint();return null;}
  return r.data;
}
async function _evxAddGo(){
  const X=S._evx;if(!X||!_editOk('queue'))return;
  const a={title:X.add.title.trim(),due:X.add.due||null,who:X.add.who||null};
  if(!a.title){X.err=t('evxErrT');_evxPaint();const i=document.getElementById('evx-a-title');if(i)i.focus();return;}
  const sid=X.sid,d=await _evxSend('staff_event_task_add',{p_session:sid,p_rows:[a]});if(!d)return;
  if(d.ok!==true){X.err=t('errSomethingWrong');_evxPaint();return;}
  X.plan[sid].tasks.push(...d.tasks);X.add={title:'',due:X.add.due,who:X.add.who};logAction(_lgw(()=>`${t('evxAdd')}: ${a.title}`),{k:'event',e:'sessions',id:sid});_evxPaint();
  const i=document.getElementById('evx-a-title');if(i)i.focus();
}
async function _evxStart(){
  const X=S._evx,s=X&&_sessGet(X.sid);if(!s||!_editOk('queue'))return;
  const day=_ssDay(s),rows=_evxUsual(s).slice(0,60).map(x=>({title:x.t,due:x.d===''||x.d==null?null:_ksaYmd(Date.parse(day+'T09:00:00Z')-Number(x.d)*864e5),who:null}));if(!rows.length)return;
  const sid=X.sid,d=await _evxSend('staff_event_task_add',{p_session:sid,p_rows:rows});if(!d)return;
  if(d.ok!==true){X.err=t(d.error==='started'?'evxStarted':'errSomethingWrong');await _evxPlanLoad(sid);return;}
  X.plan[sid].tasks=d.tasks;logAction(_lgw(()=>t('evxStart')),{k:'event',e:'sessions',id:sid});_evxPaint();
}
async function _evxPatch(id,p,log){
  const X=S._evx;if(!X)return false;const sid=X.sid,d=await _evxSend('staff_event_task_set',{p_id:Number(id),p_patch:p});if(!d)return false;
  if(d.ok!==true){X.err=t('evxGone');X.ed=null;await _evxPlanLoad(sid);return false;}
  const T=X.plan[sid];T.tasks=p.removed?T.tasks.filter(x=>String(x.id)!==String(id)):T.tasks.map(x=>String(x.id)===String(id)?d.task:x);
  X.ed=null;logAction(_lgw(()=>`${_lgwV(log)}: ${d.task?d.task.title:''}`),{k:'event',e:'sessions',id:sid});_evxPaint();return true;
}
function _evxDone(id){const X=S._evx,x=X&&(_evxTasks(X)||[]).find(y=>String(y.id)===String(id));if(x)_evxPatch(id,{done:!x.done_at},_lgw(()=>t(x.done_at?'evxUndoneLog':'evxDoneLog')));}
function _evxEdSave(){
  const X=S._evx,E=X&&X.ed;if(!E)return;
  if(!E.title.trim()){X.err=t('evxErrT');_evxPaint();return;}
  _evxPatch(E.id,{title:E.title.trim(),due:E.due||'',who:E.who||''},_lgw(()=>t('evxEdLog')));
}
async function _evxDrop(id){
  const X=S._evx,x=X&&(_evxTasks(X)||[]).find(y=>String(y.id)===String(id));if(!x||X.busy)return;
  if(!await askConfirm({title:t('evxDropT'),body:esc(x.title),confirmLabel:t('removeBtn'),confirmClass:'btn-red'})||S._evx!==X)return;
  _evxPatch(id,{removed:true},_lgw(()=>t('evxDropLog')));
}
// ── Villas (60): the AlUla trip's dates side by side ──
// The men's villas and the women's are two dates of one trip (gender_only): every AlUla date within ten days of this one is
// drawn here. A villa and its beds are staff's to add (event_villas, staff_villas_set); who sleeps where is the booking's own
// villa (staff_set_al_villa), so the member's ticket and the roster read the same. Tapping a member who waits places them in
// the villa picked; the first with a free bed is picked by itself.
function _evxTrip(s){const at=Date.parse(_ssDay(s)+'T09:00:00Z');return allSessions().filter(x=>_isAl(x)&&x.status!=='deleted'&&!x.cancelled_at&&Math.abs(Date.parse(_ssDay(x)+'T09:00:00Z')-at)<=10*864e5).sort((a,b)=>_ssDay(a).localeCompare(_ssDay(b))||String(_sessGender(b)||'').localeCompare(String(_sessGender(a)||'')));}
function _evxVillasOf(X,sid){
  const P=X.plan[sid],rows=_evxRows(sid).filter(e=>e.status!=='done'||e.villa).sort((a,b)=>(a.queueNum||0)-(b.queueNum||0)),V=((P&&P.villas)||[]).map(v=>({n:v.n,b:Number(v.b)||0,in:[]}));
  const by=new Map(V.map(v=>[v.n,v])),wait=[];
  rows.forEach(e=>{const n=String(e.villa||'').trim();if(!n){wait.push(e);return;}let v=by.get(n);if(!v){v={n,b:null,in:[]};by.set(n,v);V.push(v);}v.in.push(e);});
  const sel=X.v.sel[sid],free=v=>v.b==null||v.in.length<v.b,cur=V.find(v=>v.n===sel&&free(v))||V.find(v=>v.b!=null&&free(v))||null;
  return{P,V,wait,cur};
}
function _evxVillasHtml(X,s){
  const can=_editOk('queue'),dis=X.busy?' disabled':'',S2=_evxTrip(s);
  const who=e=>`<b dir="auto">${esc(e.name||'—')}</b><small>${esc(_alRaceOk(e.alRace)?_alRaceName(e.alRace):'—')} · <span class="${e.paid?'evx-okt':'evx-late'}">${esc(t(e.paid?'evxTransOk':e.vlReceiptAt?'vtColSent':'evxTransNo'))}</span>${_apprOf(e)==='pending'?` · ${esc(t('evxPend'))}`:''}</small>`;
  const part=x=>{
    const sid=String(x.id),D=_evxVillasOf(X,sid),beds=D.V.reduce((a,v)=>a+(v.b||0),0),inn=D.V.reduce((a,v)=>a+v.in.length,0),lbl=_alVillaWord(x);
    const head=`<div class="evx-vh"><h3 class="evx-h">${esc(lbl)} · ${esc(shortDate(_ssDay(x)))}</h3>${beds?`<span class="evx-sub">${esc(t('evxBedsOf').replace('{0}',inn).replace('{1}',beds))}</span>`:''}${can&&D.P&&!D.P.err&&!(X.v.ed&&X.v.ed.sid===sid)?`<button type="button" class="btn-sm btn-secondary"${dis} data-on-click="${_on('_evxVEdit',sid)}">${esc(t('evxVEdit'))}</button>`:''}</div>`;
    if(!D.P)return`<section class="evx-date">${head}${skeletonList(2)}</section>`;
    if(D.P.err)return`<section class="evx-date">${head}${_loadErr(esc(D.P.err),_on('_evxPlanLoad',sid))}</section>`;
    if(X.v.ed&&X.v.ed.sid===sid)return`<section class="evx-date">${head}${_evxVEdHtml(X,D)}</section>`;
    const card=v=>{const over=v.b!=null&&v.in.length>v.b,full=v.b!=null&&v.in.length>=v.b,on=D.cur===v,st=v.b==null?String(v.in.length):over?t('evxOver').replace('{0}',v.in.length-v.b):full?t('evxFull'):t('evxFree').replace('{0}',v.b-v.in.length);
      const hd=`<span class="evx-v-n" dir="auto">${esc(v.n)}</span><span class="evx-v-b${over?' evx-late':full?' evx-okt':''}">${v.b==null?'':`<bdi dir="ltr">${v.in.length} / ${v.b}</bdi> · `}${esc(st)}</span>`;
      return`<div class="evx-villa${on&&can&&D.wait.length?' evx-on':''}${over?' evx-overv':''}">${can&&D.wait.length&&!full?`<button type="button" class="evx-v-h" aria-pressed="${on?'true':'false'}"${dis} data-on-click="${_on('_evxVSel',sid,v.n)}">${hd}</button>`:`<div class="evx-v-h">${hd}</div>`}
        ${v.in.length?`<ul>${v.in.map(e=>`<li><span class="evx-tx">${who(e)}</span>${can?`<button type="button" class="evx-x" aria-label="${esc(t('evxTakeOut').replace('{0}',e.name||''))}"${dis} data-on-click="${_on('_evxPut',e.id,'')}">&times;</button>`:''}</li>`).join('')}</ul>`:''}</div>`;};
    return`<section class="evx-date">${head}<div class="evx-vg">
      <div class="evx-side"><h4 class="evx-h4">${esc(t('evxNoVilla'))} · ${D.wait.length}</h4>${D.wait.length?`<ul>${D.wait.map(e=>`<li><button type="button" class="evx-w" ${can&&D.cur?`aria-label="${esc((e.name||'')+' · '+t('evxPlaceIn').replace('{0}',D.cur.n))}"`:''}${can&&D.cur?dis:' disabled'} data-on-click="${_on('_evxPut',e.id,D.cur?D.cur.n:'')}"><span class="evx-tx">${who(e)}</span>${can&&D.cur?`<span class="evx-to" dir="auto">${esc(D.cur.n)}</span>`:''}</button></li>`).join('')}</ul>`:''}</div>
      <div class="evx-villas">${D.V.length?D.V.map(card).join(''):_emptyState(esc(t('evxVNone')),{icon:'boxOn'})}</div></div></section>`;
  };
  const any=S2.some(x=>_evxRows(String(x.id)).some(e=>e.villa));
  return`<div class="inc-err" role="alert">${esc(X.err)}</div>${S2.map(part).join('')}
    ${any?`<div class="evx-out"><button type="button" class="btn-secondary" data-on-click="${_on('_evxVPrint')}">${_artIcon('print',15)} ${esc(t('evxVPrint'))}</button><a class="btn-secondary" id="evx-send" href="${esc('https://wa.me/?text='+encodeURIComponent(_evxVText(X,S2)))}" target="_blank" rel="noopener noreferrer">${esc(t('caWaBtn'))}</a></div>`:''}`;
}
function _evxVSel(sid,n){const X=S._evx;if(!X||X.busy)return;X.v.sel[sid]=n;_evxPaint();}
async function _evxPut(id,villa){
  const X=S._evx,e=X&&_qGet(id);if(!e||X.busy||!_editOk('queue'))return;
  const was=e.villa||'',d=await _evxSend('staff_set_al_villa',{p_entry:e.id,p_villa:villa});if(d===null)return;
  if(d!==true){X.err=t('errSomethingWrong');_evxPaint();return;}
  if(villa)X.v.sel[String(e.sessionId)]=villa;
  _qPut({..._qGet(id)||e,villa:villa||null});X.q=S.queue;
  logAction(_lgw(()=>`${t('alVillaK')}: ${e.name||''} · ${villa||'—'}${was&&was!==villa?` (${was})`:''}`));
  _evxPaint();try{renderStaffQueue();}catch(_){}
}
// The villas' names and beds. A villa somebody sleeps in is renamed (they move with the name) but not taken off.
function _evxVEdit(sid){const X=S._evx;if(!X||X.busy)return;const D=sid?_evxVillasOf(X,sid):null;X.err='';X.v.ed=D?{sid,was:D.P.villas||[],rows:D.V.map(v=>({n:v.n,b:v.b==null?'':String(v.b),was:v.n,in:v.in.length})),err:''}:null;if(D&&!X.v.ed.rows.length)X.v.ed.rows.push({n:'',b:'',was:'',in:0});_evxPaint();if(D){const i=document.getElementById('evx-vn-0');if(i)i.focus();}}
function _evxVEdHtml(X){
  const E=X.v.ed,dis=X.busy?' disabled':'';
  return`<div class="evx-ved"><div class="evx-ved-h" aria-hidden="true"><span>${esc(t('evxVName'))}</span><span>${esc(t('evxVBeds'))}</span></div>${E.rows.map((r,i)=>`<div class="evx-ved-r"><input id="evx-vn-${i}" type="text" dir="auto" maxlength="60" autocomplete="off" aria-label="${esc(t('evxVName')+' '+(i+1))}" value="${esc(r.n)}"${dis} data-on-input="${_on('_evxVSet',i,'n',_P('value'))}"><input id="evx-vb-${i}" type="number" inputmode="numeric" min="1" max="99" aria-label="${esc(t('evxVBeds')+' '+(i+1))}" value="${esc(r.b)}"${dis} data-on-input="${_on('_evxVSet',i,'b',_P('value'))}"><button type="button" class="evx-x" aria-label="${esc(t('removeBtn')+' '+(r.n||i+1))}"${r.in||X.busy?' disabled':''} data-on-click="${_on('_evxVRow',i)}">&times;</button></div>`).join('')}
    <div class="inc-err" role="alert">${esc(E.err)}</div><div class="evx-ed-act"><button type="button" class="btn-sm btn-secondary" id="evx-vadd"${dis} data-on-click="${_on('_evxVRow',-1)}">${esc(t('evxVAdd'))}</button><button type="button" class="btn-sm btn-secondary"${dis} data-on-click="${_on('_evxVEdit','')}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-sm btn-primary"${dis} data-on-click="${_on('_evxVSave')}">${esc(t('saveBtn'))}</button></div></div>`;
}
function _evxVSet(i,k,v){const E=S._evx&&S._evx.v.ed;if(E&&E.rows[i])E.rows[i][k]=v;}
function _evxVRow(i){const E=S._evx&&S._evx.v.ed;if(!E||S._evx.busy)return;if(i<0){if(E.rows.length>59)return;E.rows.push({n:'',b:'',was:'',in:0});}else if(E.rows[i]&&!E.rows[i].in)E.rows.splice(i,1);_evxPaint();const f=document.getElementById(i<0?`evx-vn-${E.rows.length-1}`:'evx-vadd');if(f)f.focus();}
async function _evxVSave(){
  const X=S._evx,E=X&&X.v.ed;if(!E||X.busy)return;
  const L=E.rows.map(r=>({n:String(r.n).replace(/\s+/g,' ').trim(),b:Number(r.b),was:r.was,raw:r})).filter(r=>r.n||r.raw.b||r.was);
  E.err=L.some(r=>!r.n||!Number.isInteger(r.b)||r.b<1||r.b>99)?t('evxVErr'):new Set(L.map(r=>r.n.toLowerCase())).size<L.length?t('evxVDup'):'';
  if(E.err){_evxPaint();return;}
  const d=await _evxSend('staff_villas_set',{p_session:E.sid,p_villas:L.map(r=>({n:r.n,b:r.b,was:r.was})),p_was:E.was});if(!d)return;
  if(d.ok!==true){X.v.ed=null;X.err=t(d.error==='changed'?'evxVChanged':'errSomethingWrong');await _evxPlanLoad(E.sid);return;}
  X.plan[E.sid].villas=d.villas;
  const ren=new Map(L.filter(r=>r.was&&r.was!==r.n).map(r=>[r.was,r.n]));
  if(ren.size){S.queue=(S.queue||[]).map(e=>String(e.sessionId)===E.sid&&ren.has(e.villa)?{...e,villa:ren.get(e.villa)}:e);X.q=S.queue;try{renderStaffQueue();}catch(_){}}
  X.v.ed=null;logAction(_lgw(()=>`${t('evxVEdit')}: ${d.villas.map(v=>`${v.n} (${v.b})`).join(', ')}`),{k:'event',e:'sessions',id:E.sid});_evxPaint();
}
// The list for the villas: names and distances only, no money and no phone.
function _evxVText(X,S2){
  return S2.map(x=>{const D=_evxVillasOf(X,String(x.id)),V=D.V.filter(v=>v.in.length);if(!V.length)return'';
    return`${_alVillaWord(x)} · ${_alTimeTxt(x)}\n\n${V.map(v=>`${v.n} (${v.in.length}${v.b?'/'+v.b:''})\n${v.in.map(e=>`- ${e.name||'—'}${_alRaceOk(e.alRace)?' · '+_alRaceName(e.alRace):''}`).join('\n')}`).join('\n\n')}`;}).filter(Boolean).join('\n\n\n');
}
function _evxVPrint(){
  const X=S._evx,s=X&&_sessGet(X.sid);if(!s)return;
  const body=_evxTrip(s).map(x=>{const D=_evxVillasOf(X,String(x.id)),V=D.V.filter(v=>v.in.length);if(!V.length)return'';
    return`<h2>${esc(_alVillaWord(x))} &middot; ${esc(_alTimeTxt(x))}</h2>${V.map(v=>`<table><thead><tr><th class="rp-seq">#</th><th width="55%"><bdi>${esc(v.n)}</bdi> &middot; <bdi dir="ltr">${v.in.length}${v.b?' / '+v.b:''}</bdi></th><th width="38%">${esc(t('evxmRace'))}</th></tr></thead><tbody>${v.in.map((e,i)=>`<tr><td class="rp-seq">${i+1}</td><td><bdi>${esc(e.name||'—')}</bdi></td><td>${esc(_alRaceOk(e.alRace)?_alRaceName(e.alRace):'—')}</td></tr>`).join('')}</tbody></table>`).join('')}${D.wait.length?`<p>${esc(t('evxNoVilla'))}: ${D.wait.map(e=>esc(e.name||'—')).join(S.lang==='ar'||S.lang==='ur'?'، ':', ')}</p>`:''}`;}).join('');
  _openReport(_reportShell({rid:'villas',kind:esc(t('evxTabVillas')),title:esc(_evName(s)),subtitle:'',maxWidth:'900px',body}));
}

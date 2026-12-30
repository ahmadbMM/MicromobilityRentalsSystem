// ── Closing the night, step by step (the owner's picks 20 and 22, 2026-12-30) ──
// One page (the close-night list, _ckOpen 'close') from the last rider to the summary: riders back, money owed, lockers, the
// staff's own ticks, Close out, then the drawer, the part-timers' hours and the summary. Every open line has its button and
// the page is there again afterwards: a dialog of another part opens over it, one of this sheet's own comes back to it
// (_ckAway). A step says who did it and when; "on:<step>" says who is on it, and another phone can take it over. The marks
// are session_checks rows like the ticks (list 'close'): 'step:<k>' done, 'on:<k>' being done. Close out stays a tap and a
// question of its own: nothing here closes a booking by itself, and closing the session is another button altogether.
function _ckBtn(fn,a,l,ic,cls){return`<button type="button" class="btn-sm ${cls||'btn-secondary'}" data-on-click="${_on(...[fn].concat(a==null?[]:a))}">${_artIcon(ic,13)} ${esc(l)}</button>`;}
// Leaves the page for a line's own sheet, and remembers it for when that one closes (_dkClose).
function _ckAway(){const P=S._ckP;_dkClose();S._ckRet=P?{L:P.L,sid:P.sid,gate:P.gate,at:Date.now()}:null;}
function _ckBackTxt(rows,on){
  const back=rows.filter(e=>e.status==='done'&&e.checkedInAt),n=back.length+on.length;
  if(!n)return t('ckNoneOut');
  const z=back.filter(e=>e.checkedOutAt).sort((a,b)=>String(b.checkedOutAt).localeCompare(String(a.checkedOutAt)))[0];
  return[t('ckBackOf').replace('{0}',back.length).replace('{1}',n),!on.length&&z&&z.checkedOutBy,!on.length&&z&&_ksaHm(z.checkedOutAt)].filter(Boolean).join(' · ');
}
function _ckWa(phone,e){
  if(!phone)return'';
  const l=(href,ic,lbl,via)=>`<a class="btn-sm btn-muted ck-ic" href="${esc(href)}"${via==='whatsapp'?' target="_blank" rel="noopener"':''} aria-label="${esc(lbl+(e&&e.name?' · '+e.name:''))}"${_piiAttrs(via,e&&(e.customerId||e.customer_id),e&&e.queueNum!=null?e.id:'')}>${_artIcon(ic,14)}</a>`;
  return l('tel:'+phone,'phone',t('callLabel'),'call')+l('https://wa.me/'+_waDigits(phone),'whatsapp','WhatsApp','whatsapp');
}
// The steps after the riders: Close out, the drawer, the hours, the summary (post: they never hold Close out back).
function _ckPost(sid){
  const s=_sessGet(sid)||{},rows=_qBySession().get(sid)||[],day=String(s.session_date||sid).slice(0,10),out=[];
  const by=k=>{const r=_ckRow(sid,'close','step:'+k);return r?[r.done_by_name,fmtStamp(r.done_at)].filter(Boolean).join(' · '):'';};
  const a=(k,ok,why,x)=>out.push({k,ok:!!ok,l:k==='CloseOut'?t('closeOutBtn'):k==='Summary'?t('eonTitle'):t('ckAuto'+k),why,post:1,...x});
  const n=_coCount(sid),set=rows.some(e=>e.status==='done'||e.status==='noshow');
  a('CloseOut',!n&&set,n?t('ckCoOpen').replace('{0}',n):set?by('closeout')||t('ckCoDone'):t('ckNotYet'));
  // 2: the day has no till; with no cash taken either there is nothing to count (bug hunt 2026-11-18, app37-2)
  const D=(S._ckDrw||{})[day],nc=D===2&&_ckNoCash(day),z=D===1&&(S._ckDrwBy||{})[day];
  a('Drawer',D===1||nc,D==null?t('loadingLabel'):D===1?[t('ckDrawerDone'),z&&z.closed_by_name,z&&fmtStamp(z.closed_at)].filter(Boolean).join(' · '):t(nc?'ckNoCash':'ckDrawerNot'),{wait:D==null});
  if(['jcc','petromin'].includes(_rideKind(s)))a('Hours',_ckRow(sid,'close','step:hours'),by('hours')||t('ckNotYet'));
  a('Summary',_ckRow(sid,'close','step:summary'),by('summary')||t('ckNotYet'));
  return out;
}
// What an open step offers. A finished Drawer, Hours or Summary can still be opened again.
function _ckStepActs(x,P,w){
  const sid=P.sid,k=x.k,sec=x.ok?'btn-muted':'btn-secondary';
  if(k==='Bikes'){
    if(!x.on.length)return'';
    const see=`<button type="button" class="btn-sm btn-secondary" id="ck-see" aria-expanded="${!!P.see}" data-on-click="${_on('_ckSee')}">${_artIcon('people',13)} ${esc(t(P.see?'attnHide':'ckSee'))}</button>`;
    return see+(P.see?x.on.map(e=>`<div class="ck-owe-r"><span><bdi>${esc(_ckWho(e))}</bdi> <small class="ck-why num">${esc(getAssignedBikes(e).map(b=>'#'+_ciBikeNum(b)).join(', '))}</small></span><span class="ck-row-b">${w?`<button type="button" class="btn-sm btn-green" id="ck-r-${esc(e.id)}" data-on-click="${_on('doReturn',e.id)}">${esc(t('ridersReturn'))}</button>`:''}${_ckWa(e.phone,e)}</span></div>`).join(''):'');
  }
  if(k==='Lockers')return x.lk.map(r=>{const b=r.booking_id&&_qGet(r.booking_id),c=r.customer_id&&_custById(r.customer_id),ph=(b&&b.phone)||(c&&c.phone)||'';
    return`<div class="ck-owe-r"><span>${esc(t('ckKeyWith').replace('{0}',_lkCodeOf(r)).replace('{1}',r.name||''))}</span><span class="ck-row-b">${w?`<button type="button" class="btn-sm btn-green" id="ck-k-${esc(r.id)}" data-on-click="${_on('_ckKey',r.id,x.day)}">${esc(t('ckKeyBack'))}</button>`:''}${_ckWa(ph,b||{name:r.name,customer_id:r.customer_id})}</span></div>`;}).join('');
  if(k==='Outbox'){const bad=_n6bCoPending(sid).some(o=>o.st==='attention');return(w?_ckBtn('_ckSend',null,t('n6bSendNow'),'promote'):'')+(bad?_ckBtn('_dqOpen',null,t('n6bCoSee'),'warn'):'');}
  if(k==='Drawer')return!x.wait&&_deskTabOk('cashier')?_ckBtn('recordDrawerCount',[sid],t(x.ok?'tillTitle':'eonCount'),'wallet',sec):'';
  if(k==='Hours')return(_ptcFor(_sessGet(sid))?_ckBtn('_ckHours',[sid],t('zvAddHours'),'clock',sec):'')
    +(w?`<button type="button" class="btn-sm btn-muted ck-left" id="ck-nohours" aria-pressed="${x.ok}" data-on-click="${_on('_ckTick','step:hours')}">${_artIcon(x.ok?'boxOn':'boxOff',14)} ${esc(t(x.ok?'ckDoneSr':'ckNoHours'))}</button>`:'');
  if(k==='Summary')return _eonMay()?_ckBtn('_ckSum',[sid],t('eonTitle'),'note',sec):'';
  return'';
}
function _ckSee(){const P=S._ckP;if(!P)return;P.see=!P.see;_ckDraw();}
async function _ckKey(id,day){if(!_editOk('queue')||S._ckBusy)return;S._ckBusy=1;try{await _lkHandBack(id,day);}finally{S._ckBusy=0;}_ckDraw();}
async function _ckSend(){if(!_dqCanSend()){toast(t('syncOfflineToast'),'warning');return;}await _dqFlush();_ckDraw();}
// Tonight's crew pre-fills the part-timers' hours (2026-11-18).
async function _ckHours(sid){if(!_crw().got.has(String(sid)))await _crwLoad([sid],true);_ptcOpen(sid,_crwOf(sid).map(x=>x.staff_user_id));}
async function _ckSum(sid){await _eonOpen(sid,(S._eonXs||{})[sid]);if(_editOk('queue')&&!_coCount(sid))_ckStep(sid,'summary');}
// Who is on an open step, and the tap that says so (or takes it over). Before the table is in there is nobody to tell.
function _ckOnHtml(x,sid,w){
  if(_ck().miss)return'';
  const r=_ckRow(sid,'close','on:'+x.k),me=r&&_ckMe(r);
  return`<div class="ck-on">${r?`<span>${esc(t('ckOn').replace('{0}',r.done_by_name||''))}</span>`:''}${w&&!me?`<button type="button" class="btn-sm btn-muted" id="ck-on-${x.k}" data-on-click="${_on('_ckOnMe',x.k)}">${_artIcon('hand',13)} ${esc(t(r?'ckTake':'ckMine'))}</button>`:''}</div>`;
}
function _ckMe(r){return!!r.done_by&&r.done_by===_rtJoinUid;}
async function _ckOnMe(k){
  const P=S._ckP;if(!P||!_editOk('queue')||S._ckBusy)return;
  const sid=P.sid,r0=_ckRow(sid,'close','on:'+k);
  if(r0){if(_ckMe(r0))return;await _ckStepOff(sid,k,'on:');if(_ckRow(sid,'close','on:'+k))return;}
  await _ckTick('on:'+k);
}
// A step done by the app's own hand (the close-out landed, the summary opened, the hours saved): once, and never an error
// for staff to read, the step itself being done either way.
async function _ckStep(sid,k){
  const o=_ck(),key='step:'+k;if(o.miss||!sb||!_editOk('queue')||_ckRow(sid,'close',key))return;
  let r;try{r=await sb.from('session_checks').insert({session_id:sid,list:'close',item_key:key}).select();}catch(e){r={error:e};} // fire-and-forget: the mark of a step already done; without it the step still reads done
  if(r&&!r.error&&(r.data||[])[0]){_ckPut(r.data[0]);_ckPaint();}
}
async function _ckStepOff(sid,k,pre){
  const key=(pre||'step:')+k,c=_ckRow(sid,'close',key);if(!c||!sb)return;
  let r;try{r=await sb.from('session_checks').delete().eq('id',c.id).select('id');}catch(e){r={error:e};}
  if(r&&r.error){if(pre)_writeErr(r,'night step');return;}
  _ckOf(sid).delete('close:'+key);_ckPaint();
}

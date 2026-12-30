function _ckOf(sid){const m=_ck().m;sid=String(sid);if(!m.has(sid))m.set(sid,new Map());return m.get(sid);}
function _ckRow(sid,L,k){return _ckOf(sid).get(L+':'+k);}
function _ckPut(x){if(x&&x.session_id)_ckOf(x.session_id).set(x.list+':'+x.item_key,x);}
async function _ckLoad(ids,force){
  const o=_ck();ids=ids.map(String).filter(i=>i&&(force||!o.ask.has(i)));if(!ids.length||o.miss)return[_ckDash,_ckRt,_ckSetHtml].length; // these ride in this part (_s10W, setupRefRealtime)
  ids.forEach(i=>o.ask.add(i));
  let r;try{r=await sb.from('session_checks').select().in('session_id',ids).limit(2000);}catch(e){r={error:e};}
  if(!r||r.error){if(_s10Miss(r&&r.error)){o.miss=true;_ckPaint();}else ids.forEach(i=>o.ask.delete(i));return;} // a failed read is asked again by the next paint (bug hunt 2026-12-09, app53-2)
  ids.forEach(i=>{o.m.set(i,new Map());o.got.add(i);});
  (r.data||[]).forEach(_ckPut);
  _ckPaint();
}
// A tick added or taken off, here or on another desk: the store, then what shows it.
function _ckRt(p){
  const x=p&&(p.row||p.old);if(!x||!x.session_id)return;
  if(p.op==='DELETE'){const m=_ckOf(x.session_id),k=x.list+':'+x.item_key,c=m.get(k);if(c&&String(c.id)===String(x.id))m.delete(k);}else _ckPut(p.row);
  _ckPaint();
}
function _ckPaint(){_ckDraw();_prpDraw();if(S.view==='staff'&&S.staffTab==='dashboard')renderDashboard();}
function _ckWho(e){return`#${e.queueNum??''} ${e.name||''}`;}
// What the app checks by itself before Close out, each with its reason (k names its words: ckAuto<k>).
function _ckAuto(sid){
  const s=_sessGet(sid)||{},rows=_qBySession().get(sid)||[],day=String(s.session_date||sid).slice(0,10),out=[],a=(k,ok,why,x)=>out.push({k,ok:!!ok,l:t('ckAuto'+k),why,...x});
  if(_needsBike(s)){const on=rows.filter(e=>e.status==='active');a('Bikes',!on.length,_ckBackTxt(rows,on),{on});}
  // owed as the close-out reads it (_brOwes): on a bike, done, or checked in and not back
  const owe=rows.filter(e=>(e.status==='active'||e.status==='done'||(e.status==='waiting'&&e.checkedInAt))&&_brOwes(e)),still=owe.filter(e=>!_ckRow(sid,'close','owe:'+e.id));
  a('Owed',!still.length,!owe.length?t('ckAllPaid'):still.length?t('ckOweN').replace('{0}',still.length).replace('{1}',_money(Math.round(still.reduce((n,e)=>n+_brAmt(e),0)*100)/100,_NOISO)):t('ckAllLeft'),{owe});
  const L=_lkState(),lo=s.lockers&&!L.gone,c=lo&&L.days[day]&&_lkSweepCounts(day); // the lockers' end of the night (_lkCoHtml's)
  if(lo&&!c&&S._ckLk!==day){S._ckLk=day;Promise.resolve(_lkLoad(false,day)).catch(()=>{}).then(_ckPaint);}
  a('Lockers',!lo||(c&&!c.out.length),!lo?t('ckNoLockers'):!c?t('loadingLabel'):c.out.length?t('lkStillOut').replace('{0}',_commaJoin(c.out)):t('ckKeysBack'),{wait:lo&&!c,lk:c?_lkRows(day).filter(r=>r.status==='in_use'):[],day});
  const p=_n6bCoPending(sid).length; // Close out itself waits for these (BK04); a line only while there are some
  if(p)a('Outbox',0,_tnk('n6bCoUnsent',p).replace('{0}',p));
  // First-timers asked about next week (2026-11-18): tonight's first riders each hold a later booking, or staff ticked it
  const fs=_bnwFts([sid],['active','done']);
  if(fs.length&&_bnwNextOf(sid)){const no=fs.filter(e=>!_bnwLater(e)),tk=_ckRow(sid,'close','rebook');a('Rebook',!no.length||tk,no.length?t('bnwCkN').replace('{0}',no.length)+(tk?' · '+(tk.done_by_name||''):''):t('bnwCkAll'),{no,tk});}
  return out;
}
// The drawer counted: every till of the night's day was closed, or counted at least once (till_sessions, till_counts); 2 when
// the day has none. Every till, not any (bug hunt 2026-11-18, app37-3): one closed in the morning passed a second one opened
// in the evening and never counted.
async function _ckDrawer(day){
  let v=null;
  try{const a=await sb.from('till_sessions').select('id,closed_at,closed_by_name').eq('day',day).not('session_id','is',null).limit(10);if(!a||a.error)throw 0;
    const l=a.data||[],open=l.filter(x=>!x.closed_at);
    if(!l.length)v=2;
    else if(!open.length){v=1;const z=l.slice().sort((p,q)=>String(q.closed_at).localeCompare(String(p.closed_at)))[0];(S._ckDrwBy||(S._ckDrwBy={}))[day]=z;}
    else{const c=await sb.from('till_counts').select('till_id').in('till_id',open.map(x=>x.id)).limit(1000);if(!c||c.error)throw 0;
      const k=new Set((c.data||[]).map(x=>String(x.till_id)));v=open.every(x=>k.has(String(x.id)))?1:0;}}catch(_){v=null;}
  // A read that failed is not "not counted" (full review 2026-12-22, app57-5): the line stays on Loading and the read is
  // tried again while the close list of that day is open.
  if(v==null){setTimeout(()=>{const P=S._ckP,s=P&&P.L==='close'&&_sessGet(P.sid);if(s&&document.getElementById('ck-body')&&String(s.session_date||P.sid).slice(0,10)===day&&(S._ckDrw||{})[day]==null)_ckDrawer(day);},4000);return;}
  (S._ckDrw||(S._ckDrw={}))[day]=v;_ckPaint();
}
// No cash on the day for a drawer to hold, by the parts the till expects (_tillTake, in another part): the riders' cash
// and payments with no method, the desk's cash sales, cash deposits and cash wallet moves.
function _ckNoCash(day){
  const ids=new Set(allSessions().filter(s=>String(s.session_date||s.id).slice(0,10)===day).map(s=>s.id));
  const m=_mnySum(getQueue().filter(e=>ids.has(e.sessionId)&&e.paid&&e.status!=='cancelled'&&e.status!=='removed'&&!_paidToOrg(e)));
  let n=m.cash+m.unknown+_mnyPurch(_cashLinesOf(ids)).cash;ids.forEach(id=>{n+=Number(_cashCardCash(id).cash)||0;});
  n+=(S._deps||[]).filter(d=>d.method==='cash'&&(ids.has(d.session_id)||String(d.day||'')===day)).length;
  n+=(S._cwMoves||[]).filter(x=>x.method==='cash'&&ids.has(x.session_id)&&_ksaDay(x.created_at)===day).length;
  return!(n>0);
}
// A list as it stands: the automatic items (the close list), then the staff-ticked ones (m). The handover note ticks itself
// once the night has a note (au).
function _ckState(L,sid){
  const s=_sessGet(sid),nb=s&&!_needsBike(s),man=_ckItems(L).filter(x=>!(nb&&CK_BIKE.includes(x.k))).map(x=>{const r=_ckRow(sid,L,x.k),au=!r&&(L==='close'&&x.k==='note'&&_sntOf(sid).length>0||x.k==='crew'&&_crwOf(sid).length>0);return{k:x.k,l:_ckLbl(x),ok:!!r||au,r,au,m:1};}); // crew: ticks itself once the night has a crew (2026-11-18)
  return L==='close'?_ckAuto(sid).concat(man,_ckPost(sid)):man;
}
// gate: opened by Close out (its buttons go on to the close-out); otherwise a list to look at and tick.
function _ckOpen(L,sid,gate){
  const s=_sessGet(sid);if(!s)return;
  sid=String(sid);L=L==='open'?L:'close';const day=String(s.session_date||sid).slice(0,10);
  S._dkFrom=document.activeElement;S._ckRet=null;
  // sync: the bookings were drawn again (a return, a payment, a rider from another desk); drawer: a money dialog over this one closed
  S._ckP={L,sid,gate:!!gate,sync:_ckDraw,drawer:()=>{if(document.getElementById('ck-body')&&L==='close')_ckDrawer(day);}};
  if(L==='close'){if(S._ckDrw)delete S._ckDrw[day];S._ckLk=null;_ckDrawer(day);_sntNeed([sid]);_incNeed('session_id',sid);}
  _crwNeed([sid]); // the crew item ticks itself (2026-11-18)
  _dkSheet(t(L==='open'?'ckOpenTitle':'ckCloseTitle')+' · '+_evName(s)+' '+shortDate(day),'<div id="ck-body" class="ck-body"></div>','<span id="ck-foot"></span>');
  document.getElementById('desk-sheet').firstElementChild.classList.add('ck-under'); // a return, the check-in or the form a line opens stands over it
  _ckDraw();_ckLoad([sid],true);
}
// Drawn again in place (a tick here or on another desk, a read that landed); the focus stays on the control it was on.
function _ckDraw(){
  const P=S._ckP,b=document.getElementById('ck-body'),f=document.getElementById('ck-foot');if(!P||!b)return;
  const st=_ckState(P.L,P.sid),op=st.filter(x=>!x.ok),pre=op.filter(x=>!x.post),w=_editOk('queue'),fid=(document.activeElement||{}).id,must=_ckMust(),go=P.L==='close'&&w&&_coCount(P.sid)>0;
  const sec=(h,l)=>l.length?`<h3 class="ck-h">${esc(t(h))}</h3><ul class="ck-list">${l.map(x=>_ckLi(x,P,w)).join('')}</ul>`:'';
  b.innerHTML=`<div class="ck-prog${op.length?'':' ck-all'}" role="status">${esc(op.length?t('ckProgress').replace('{0}',st.length-op.length).replace('{1}',st.length):t('ckAllDone'))}</div>`
    +(_ck().miss?`<div class="ck-note">${esc(t('dbPending'))}</div>`:'')+sec('ckAutoH',st.filter(x=>!x.m&&!x.post))+sec('ckStaffH',st.filter(x=>x.m))+sec('ckDoneH',st.filter(x=>x.post))
    +(go&&pre.length?`<div class="ck-open" role="note"><b>${esc(t('ckNotDone').replace('{0}',pre.map(x=>x.l).join(', ')))}</b>${must?esc(t('ckMust')):''}</div>`:'');
  if(f)f.innerHTML=go?`<button type="button" class="btn-secondary" id="ck-back" data-on-click="${_on('_dkClose')}">${esc(t('ckGoBack'))}</button>${pre.length&&must?'':`<button type="button" class="${pre.length?'btn-red':'btn-primary'} ck-go" id="ck-go" data-on-click="${_on('_ckGo',P.sid)}">${esc(t(pre.length?'ckAnyway':'closeOutBtn'))}</button>`}`
    :`<button type="button" class="btn-secondary" id="ck-close" data-on-click="${_on('_dkClose')}">${t('closeBtn')}</button>`;
  const n=fid&&document.getElementById(fid);if(n)try{n.focus();}catch(_){}
}
// One item: a mark and its reason (automatic) or a tick (staff), who ticked it and when, and where it is done.
function _ckLi(x,P,w){
  const k=x.k,r=x.r,sid=P.sid,s=_sessGet(sid),cash=_deskTabOk('cashier'),go=(fn,a,l,ic)=>`<button type="button" class="btn-sm btn-muted" data-on-click="${_on(['_ckAway'],a==null?[fn]:[fn,a])}">${_artIcon(ic,13)} ${esc(l)}</button>`;
  let why=x.why||(r?[r.done_by_name,fmtStamp(r.done_at)].filter(Boolean).join(' · '):x.au?(k==='crew'?t('crwCkN').replace('{0}',_crwOf(sid).length):t('ckNoteAuto')):''),act='';
  if(k==='incident'&&P.L==='close'){const n=_incRows('session_id',sid).length;if(n)why=[why,t('ckIncN').replace('{0}',n)].filter(Boolean).join(' · ');if(w&&_incV2())act=go('_incOpenS',sid,t('incdMenu'),'warn');if(isAdmin())act+=go('_ckIncGo',null,t('incdTitle'),'warn');}
  else if(k==='note'&&P.L==='close')act=go('_sntOpen',sid,t('sntBtn'),'note');
  else if(k==='crew')act=go('_crwOpen',sid,t('crwTitle'),'people'); // Tonight's crew (2026-11-18)
  else if(k==='prep'&&s&&_needsBike(s))act=go('_n6cPrepOpen',sid,t('n6cPrepBtn'),'bike');
  else if(k==='float'&&cash)act=_ckBtn('recordDrawerCount',sid,t('tillTitle'),'wallet');
  else if(x.post||k==='Bikes'||k==='Lockers'||k==='Outbox')act=_ckStepActs(x,P,w);
  else if(k==='scanner')act=go('_scmChkOpen',null,t('scmChkBtn'),'camera'); // the phone's own check (sc L02)
  else if(k==='lockers'&&s&&s.lockers&&_deskTabOk('lockers'))act=go('setStaffTab','lockers',t('tabLockers'),'key');
  else if(k==='Rebook')act=_bnwCkActs(x,w);
  else if(k==='Owed')act=x.owe.map(e=>{const o=_ckRow(sid,'close','owe:'+e.id);
    return`<div class="ck-owe-r"><span><bdi>${esc(_ckWho(e))}</bdi> <b class="num">${_money(_brAmt(e))}</b>${o?` <small class="ck-why">${esc(o.done_by_name||'')}</small>`:''}</span>${w?`<span class="ck-row-b"><button type="button" class="btn-sm btn-secondary" id="ck-p-${esc(e.id)}" aria-haspopup="dialog" data-on-click="${_on('showPayMenu',e.id,_EV)}">${_artIcon('wallet',13)} ${esc(t('scnTakePay'))}</button>${_ckWa(e.phone,e)}</span>`:''}<button type="button" class="btn-sm btn-muted ck-left" id="ck-o-${esc(e.id)}" aria-pressed="${!!o}"${w?` data-on-click="${_on('_ckTick','owe:'+e.id)}"`:' disabled'}>${_artIcon(o?'boxOn':'boxOff',14)} ${esc(t('ckLeaveOwing'))}</button></div>`;}).join('');
  const mk=x.m?`<button type="button" class="ck-tick" role="checkbox" aria-checked="${x.ok}" id="ck-t-${k}"${w&&!x.au?` data-on-click="${_on('_ckTick',k)}"`:' disabled'}>${_artIcon(x.ok?'boxOn':'boxOff',22)}<span class="ck-l">${esc(x.l)}</span></button>`
    :`<span class="ck-mk ck-${x.wait?'wait':x.ok?'ok':'no'}">${_artIcon(x.wait?'clock':x.ok?'boxOn':'warn',18)}<span class="sr-only">${esc(t(x.ok?'ckDoneSr':'ckOpenSr'))}</span></span><span class="ck-l">${esc(x.l)}</span>`;
  const on=P.L==='close'&&!x.m&&!x.ok&&!x.wait?_ckOnHtml(x,sid,w):'',who=on&&_ckRow(sid,'close','on:'+k);
  if(who)why=[why,t('ckOn').replace('{0}',who.done_by_name||'')].filter(Boolean).join(' · ');
  return`<li class="ck-li${x.ok?' ck-done':''}${on?' ck-can':''}">${mk}${on}${why?`<div class="ck-why">${esc(why)}</div>`:''}${act?`<div class="ck-acts">${act}</div>`:''}</li>`;
}
function _ckIncGo(){S.histView='incidents';setStaffTab('history');}
// On to the close-out (closeOutSession reads S._ckPass once), with what was left open for its log line. With the switch on,
// an open item keeps Close out refused (no button; the pop-up says which).
function _ckGo(sid){
  const op=_ckState('close',sid).filter(x=>!x.ok&&!x.post);if(op.length&&_ckMust())return;
  S._ckPass={sid:String(sid),open:op.map(x=>x.l)};S._ckP=null;_dkClose();closeOutSession(sid);
}
async function _ckTick(k){
  const P=S._ckP;if(!P||!_editOk('queue')||S._ckBusy)return;
  const sid=P.sid,L=k.startsWith('owe:')?'close':P.L,key=L+':'+k,c=_ckOf(sid).get(key),o=_ck();
  S._ckBusy=1;let r;
  try{r=o.miss?{}:c?await sb.from('session_checks').delete().eq('id',c.id).select('id'):await sb.from('session_checks').insert({session_id:sid,list:L,item_key:k}).select();}catch(e){r={error:e};}
  S._ckBusy=0;
  if(r.error&&_s10Miss(r.error)){o.miss=true;r={};} // no table yet: this device keeps it
  if(r.error&&r.error.code==='23505')return _ckLoad([sid],true); // another desk ticked it first
  if(_writeErr(r,'night checklist'))return;
  if(c){
    if(r.data&&!r.data.length){await _ckLoad([sid],true);if(_ckRow(sid,L,k))_writeErr({error:{code:'42501',message:'refused'}},'night checklist');return;} // none deleted: gone already, or refused (the read says which)
    _ckOf(sid).delete(key);
  }else _ckPut({id:'tmp'+Date.now(),session_id:sid,list:L,item_key:k,done_by_name:S._meName||_opName(),done_at:new Date().toISOString(),...(r.data||[])[0]});
  _ckPaint();
}
// The Dashboard's prompt: today's open nights whose opening list is not finished (none: no card).
function _ckDash(ids){
  if(!_deskTabOk('queue'))return'';
  const o=_ck(),td=todayStr(),l=[...ids].map(_sessGet).filter(s=>s&&s.status==='open'&&!_sessEnded(s)&&String(s.session_date||s.id).slice(0,10)===td);
  _ckLoad(l.map(s=>s.id));_crwNeed(l.map(s=>s.id));
  const h=l.filter(s=>o.miss||o.got.has(String(s.id))).map(s=>{const st=_ckState('open',s.id),n=st.filter(x=>x.ok).length;
    return n<st.length?`<button type="button" class="dash-row" data-on-click="${_on('_ckOpen','open',String(s.id))}">${_artIcon('boxOff',16)}<span class="dash-row-main"><strong>${esc(_evName(s))}</strong><small>${esc(_sessAt(s)+' · '+t('ckProgress').replace('{0}',n).replace('{1}',st.length))}</small></span></button>`:'';}).join('');
  return h&&`<div class="form-section dash-card" data-dash="ck"><h2 class="form-title">${esc(t('ckOpenNight'))}</h2>${h}</div>`;
}
// Settings > Business: the staff-ticked items of both lists (add, rename, remove, reorder) and the switch; admins save.
// A full Settings paint starts from what is saved; the card's own buttons (_ckSetDo) redraw the card alone from S._ckEd.
function _ckSetHtml(ro){S._ckEd={must:_ckMust(),open:_ckItems('open').map(x=>({...x})),close:_ckItems('close').map(x=>({...x}))};return _ckSetCard(ro);}
function _ckSetCard(ro){
  const E=S._ckEd,d=ro?' disabled':'';
  const li=(L,x,i,a)=>`<li class="ck-set-row"><input type="text" id="ck-in-${L}-${i}" maxlength="80" value="${esc(_ckLbl(x))}" aria-label="${esc(t('ckItemN').replace('{0}',i+1))}"${d}>${ro?'':[[-1,'ckUp',!i],[1,'ckDown',i===a.length-1]].map(([op,lk,no])=>`<button type="button" class="btn-sm btn-muted ck-mv${op>0?' ck-dn':''}" id="ck-b-${L}-${i}-${op}" aria-label="${esc(t(lk)+' · '+(i+1))}"${no?' disabled':''} data-on-click="${_on('_ckSetDo',L,i,op)}">${_artIcon('promote',14)}</button>`).join('')
    +`<button type="button" class="btn-sm btn-muted" id="ck-b-${L}-${i}-0" data-on-click="${_on('_ckSetDo',L,i,0)}">${esc(t('removeBtn'))}</button>`}</li>`;
  return`<section class="form-section set-card set-wide" id="ck-set" aria-labelledby="ck-set-h"><h2 class="form-title" id="ck-set-h">${esc(t('ckSetTitle'))}</h2>
    <label class="set-tog"><input type="checkbox" id="ck-must"${E.must?' checked':''}${d}><span>${esc(t('ckMust'))}</span></label>
    <div class="ck-set-grid">${['open','close'].map(L=>`<fieldset class="biz-pair"><legend>${esc(t(L==='open'?'ckOpenTitle':'ckCloseTitle'))}</legend><ol class="ck-set-ol">${E[L].map((x,i,a)=>li(L,x,i,a)).join('')}</ol>${ro?'':`<button type="button" class="btn-sm btn-muted" id="ck-b-${L}-add"${E[L].length>14?' disabled':''} data-on-click="${_on('_ckSetDo',L,-1,'add')}">${esc(t('ckAddItem'))}</button>`}</fieldset>`).join('')}</div>
    ${ro?'':`<div class="ck-set-foot"><button type="button" class="btn-primary" id="ck-set-save" title="${esc(t('ckSetSub'))}" data-on-click="${_on('_ckSetSave')}">${t('saveBtn')}</button><span id="ck-set-ok" class="set-hint" role="status"></span></div>`}</section>`;
}
// What is typed is read back first (a built-in name left as it is keeps its language key).
function _ckSetSync(){
  const E=S._ckEd;
  ['open','close'].forEach(L=>E[L].forEach((x,i)=>{const v=String((document.getElementById(`ck-in-${L}-${i}`)||{}).value??_ckLbl(x)).trim().slice(0,80);if(v!==_ckLbl(x)){x.l=v;delete x.lk;}}));
  const m=document.getElementById('ck-must');if(m)E.must=m.checked;
}
// op: 'add', -1 / 1 (move up / down), 0 (remove); the focus goes where the change left it.
function _ckSetDo(L,i,op){
  const a=S._ckEd&&S._ckEd[L];if(!a)return;_ckSetSync();
  let f=`ck-b-${L}-add`,g=f;
  if(op==='add'){if(a.length>14)return;a.push({k:Date.now().toString(36)+Math.random().toString(36).slice(2,6),l:''});f=`ck-in-${L}-${a.length-1}`;}
  else if(op){const j=i+op;if(!a[j])return;[a[i],a[j]]=[a[j],a[i]];f=`ck-b-${L}-${j}-${op}`;g=`ck-in-${L}-${j}`;}
  else{a.splice(i,1);if(a.length)f=`ck-b-${L}-${Math.min(i,a.length-1)}-0`;}
  const c=document.getElementById('ck-set');if(c)c.outerHTML=_ckSetCard(!isAdmin());
  const n=[f,g].map(x=>document.getElementById(x)).find(x=>x&&!x.disabled);if(n)n.focus();
}
async function _ckSetSave(){
  if(!isAdmin())return;
  _ckSetSync();const E=S._ckEd,c=L=>E[L].filter(x=>x.lk||x.l).slice(0,15).map(x=>x.lk?{k:x.k,lk:x.lk}:{k:x.k,l:x.l}),items={v:1,must:!!E.must,open:c('open'),close:c('close')};
  let r;try{r=await sb.from('staff_options').upsert({key:CK_KEY,items,updated_at:new Date().toISOString()}).select('key');}catch(e){r={error:e};}
  if(_writeErr(r,'night checklists'))return;
  (S.staffOptions||(S.staffOptions={}))[CK_KEY]=items;
  logAction(_lgw(()=>t('ckSavedLog')),{k:'settings',e:'staff_options',id:CK_KEY});
  const s=document.getElementById('ck-set');if(s)s.outerHTML=_ckSetHtml(false);
  const ok=document.getElementById('ck-set-ok');if(ok)ok.textContent=t('setSaved'); // said in the card, no toast
}
// ── Tonight's crew (2026-11-18, migration 20261118230000) ──
// The user's pick from the proposed Bookings features: "Who is working tonight and in what role: desk, bikes, leader,
// sweeper or door. It's set in the opening checklist, shows next to Notes, and fills in the part-timers' hours at
// close-out." A session_crew row per person and night (one role each; a new role is an update); the database stamps the
// name and who added them. The pop-up (the centred desk sheet): the crew by role, each with its role to change and Remove
// (queue editors), then Add: a person (staff_crew_people: staff who can open Bookings and active part-timers, each once)
// and a role. No toast, no bar; a refused write is said. Another desk's change arrives on staff-ref (_crwRt). The opening
// list's built-in item `crew` ticks itself once the night has a crew (_ckState); the close-out hands the crew's user ids
// to the part-timers' hours (_ptcOpen), which lists the part-timers among them first.
const CRW_ROLES=['desk','bikes','leader','sweeper','door'];
const CRW_K={desk:'crwRoleDesk',bikes:'crwRoleBikes',leader:'crwRoleLeader',sweeper:'crwRoleSweeper',door:'crwRoleDoor'};
function _crwRoles(sid){const s=_sessGet(sid);return CRW_ROLES.filter(r=>r!=='bikes'||!s||_needsBike(s));} // no Bikes on a night without bikes
async function _crwLoad(ids,force){
  const o=_crw();ids=ids.map(String).filter(i=>i&&(force||!o.ask.has(i)));if(!ids.length||o.miss)return[_crwRt].length; // _crwRt rides in this part (setupRefRealtime names it)
  ids.forEach(i=>o.ask.add(i));
  let r;try{r=await sb.from('session_crew').select().in('session_id',ids).limit(500);}catch(e){r={error:e};}
  if(!r||r.error){if(_s10Miss(r&&r.error)){o.miss=true;_crwPaint('');}else ids.forEach(i=>o.ask.delete(i));return;} // asked again later (app53-2)
  ids.forEach(i=>{o.m.set(i,[]);o.got.add(i);});
  (r.data||[]).forEach(x=>{const l=o.m.get(String(x.session_id));if(l)l.push(x);});
  _crwPaint(ids.length===1?ids[0]:'');
}
// A crew row added, changed or removed, here or on another desk: the store, then what shows it.
function _crwRt(p){
  const r=p&&p.row,x=r||(p&&p.old),sid=x?String(x.session_id||''):'',o=_crw();
  if(sid&&o.got.has(sid)){const l=_crwOf(sid).filter(y=>String(y.id)!==String(x.id));if(p.op!=='DELETE'&&r)l.push(r);o.m.set(sid,l);}
  _crwPaint(sid);
}
function _crwPaint(sid){
  document.querySelectorAll('.crw-chip').forEach(b=>{b.outerHTML=_crwChip(b.getAttribute('data-sid'));});
  if((!sid||S._crwSid===sid)&&document.getElementById('crw-body'))_crwDraw();
  if(S._ckP&&document.getElementById('ck-body'))_ckDraw(); // the opening list's Crew set
  if(S.view==='staff'&&S.staffTab==='dashboard')renderDashboard();
  if(S.view==='staff'&&S.staffTab==='team'&&/^(rota|parttimers)$/.test(S.teamView||'')&&!document.querySelector('#tab-team input:focus,#tab-team select:focus'))renderTeam(); // Team > Rota and the log's marks (2026-12-18)
}
function _crwOpen(sid){
  sid=String(sid||'');const s=_sessGet(sid);if(!s)return;
  if(_crw().miss){toast(t('dbPending'),'error');return;}
  S._dkFrom=document.activeElement;S._crwSid=sid;S._crwPick={who:'',role:'',err:''};
  _dkSheet(t('crwTitle')+' · '+_evName(s)+' '+shortDate(String(s.session_date||sid).slice(0,10)),'<div id="crw-body" class="crw-body"></div>','<span id="crw-foot"></span>');
  _crwDraw();_crwLoad([sid],true);if(_editOk('queue')){_crwPeople();const d=_atwDay(sid);if(/^\d{4}-\d{2}-\d{2}$/.test(d))_atwNeed(d,d);}
}
// Who a crew is picked from, read once a page (again after a failed read).
async function _crwPeople(){
  if(S._crwPpl)return;
  let r;try{r=await sb.rpc('staff_crew_people');}catch(e){r={error:e};}
  if(!r||r.error){if(String((r&&r.error&&r.error.code)||'')==='PGRST202'||_s10Miss(r&&r.error))_crw().miss=true;S._crwPplErr=1;_crwDraw();return;}
  S._crwPplErr=0;S._crwPpl=(r.data||[]).map(x=>({u:String(x.user_id),n:String(x.name||'—'),pt:!!x.part_timer}));_crwDraw();
}
// Drawn again in place (a change here or on another desk, a read that landed); the focus stays on the control it was on.
function _crwDraw(){
  const sid=S._crwSid,b=document.getElementById('crw-body'),f=document.getElementById('crw-foot');if(!sid||!b)return;
  const o=_crw(),l=_crwOf(sid),w=_editOk('queue')&&!o.miss,P=S._crwPick||(S._crwPick={who:'',role:'',err:''}),roles=_crwRoles(sid),fid=(document.activeElement||{}).id;
  const pt=new Set((S._crwPpl||[]).filter(x=>x.pt).map(x=>x.u));
  const grp=CRW_ROLES.map(rl=>{const xs=l.filter(x=>x.role===rl).sort((a,c)=>String(a.name||'').localeCompare(String(c.name||'')));
    return xs.length?`<h3 class="ck-h">${esc(t(CRW_K[rl]))} <span class="ah-n">${xs.length}</span></h3><ul class="crw-list">${xs.map(x=>_crwLi(x,w,roles,pt)).join('')}</ul>`:'';}).join('');
  b.innerHTML=(o.miss?`<div class="ck-note">${esc(t('dbPending'))}</div>`:'')+(grp||`<p class="snt-none">${esc(o.got.has(sid)||o.miss?t('crwNone'):t('loadingLabel'))}</p>`)+(w&&_crwMayAdd()?_crwAddHtml(l,roles,P):'');
  if(f)f.innerHTML=`<button type="button" class="btn-secondary" id="crw-close" data-on-click="${_on('_dkClose')}">${t('closeBtn')}</button>${w&&_crwMayAdd()?`<button type="button" class="btn-primary" id="crw-add" data-on-click="${_on('_crwAdd')}">${_artIcon('people',14)} ${esc(t('crwAdd'))}</button>`:''}`;
  const n=fid&&document.getElementById(fid);if(n)try{n.focus();}catch(_){}
}
function _crwLi(x,w,roles,pt){
  const id=String(x.id),nm=String(x.name||'—'),rs=roles.includes(x.role)?roles:roles.concat(x.role);
  return`<li class="crw-li"><span class="crw-n"><bdi>${esc(nm)}</bdi>${pt.has(String(x.staff_user_id))?` <small class="crw-pt">${esc(t('crwPt'))}</small>`:''}</span>${w?`<select id="crw-r-${esc(id)}" class="filter-select" aria-label="${esc(t('crwRoleOf').replace('{0}',nm))}" data-on-change="${_on('_crwRole',id,_P('value'))}">${rs.map(r=>`<option value="${r}"${r===x.role?' selected':''}>${esc(t(CRW_K[r]))}</option>`).join('')}</select><button type="button" class="btn-sm btn-muted" id="crw-x-${esc(id)}" aria-label="${esc(t('removeBtn')+' · '+nm)}" data-on-click="${_on('_crwDel',id)}">${esc(t('removeBtn'))}</button>`:''}</li>`;
}
function _crwAddHtml(l,roles,P){
  const on=new Set(l.map(x=>String(x.staff_user_id))),ppl=(S._crwPpl||[]).filter(x=>!on.has(x.u));
  if(P.who&&on.has(P.who))P.who='';
  return`<div class="crw-new"><h3 class="ck-h">${esc(t('crwAdd'))}</h3>
    <label class="snt-lbl" for="crw-who">${esc(t('crwWho'))}</label><select id="crw-who" class="filter-select" data-on-change="${_on('_crwSet','who',_P('value'))}"><option value="">${esc(t(S._crwPpl?'crwPickWho':S._crwPplErr?'errConnection':'loadingLabel'))}</option>${ppl.map(x=>`<option value="${esc(x.u)}"${x.u===P.who?' selected':''}>${esc(x.n+(x.pt?' · '+t('crwPt'):'')+(_atwOff(S._crwSid,x.u)?' · '+t('atwAway'):'')+(l=>l.length?' · '+_crwClashTxt(l):'')(_crwClash(S._crwSid,x.u)))}</option>`).join('')}</select>
    <div class="snt-lbl" id="crw-role-l">${esc(t('crwRole'))}</div><div class="inc-kinds" role="group" aria-labelledby="crw-role-l">${roles.map(r=>`<button type="button" class="inc-k" id="crw-k-${r}" aria-pressed="${P.role===r}" data-on-click="${_on('_crwSet','role',r)}">${esc(t(CRW_K[r]))}</button>`).join('')}</div>
    <div id="crw-err" class="inc-err" role="alert">${esc(P.err||'')}</div></div>`;
}
function _crwSet(k,v){const P=S._crwPick;if(!P)return;P[k]=String(v||'');P.err='';if(k==='role')_crwDraw();else{const e=document.getElementById('crw-err');if(e)e.textContent='';}}
// Add to crew: a person and a role, or the dialog says which is missing.
async function _crwAdd(){
  const sid=S._crwSid,P=S._crwPick,o=_crw();if(!sid||!P||S._crwBusy||!_editOk('queue')||!_crwMayAdd())return;
  const roles=_crwRoles(sid),miss=(k,id)=>{P.err=t(k);_crwDraw();const f=document.getElementById(id);if(f)try{f.focus();}catch(_){}};
  if(!P.who)return miss('crwErrWho','crw-who');
  if(!roles.includes(P.role))return miss('crwErrRole','crw-k-'+roles[0]);
  const who=(S._crwPpl||[]).find(x=>x.u===P.who),nm=who?who.n:'',role=P.role,uid=P.who;
  S._crwBusy=1;const ok=await _crwClashOk(sid,uid,nm);S._crwBusy=0;if(!ok||S._crwSid!==sid)return;
  S._crwBusy=1;let r;
  try{r=await sb.from('session_crew').insert({session_id:sid,staff_user_id:uid,role}).select();}catch(e){r={error:e};}
  S._crwBusy=0;
  if(r&&r.error&&_s10Miss(r.error)){o.miss=true;_crwDraw();toast(t('dbPending'),'error');return;}
  if(r&&r.error&&r.error.code==='23505'){S._crwPick={who:'',role,err:t('crwAlready').replace('{0}',nm)};await _crwLoad([sid],true);_crwDraw();return;} // another desk added them first
  if(_writeErr(r,'crew add'))return;
  const row=r&&Array.isArray(r.data)&&r.data[0];
  logAction(_lgw(()=>`${t('crwTitle')}: ${(row&&row.name)||nm} · ${t(CRW_K[role])}`));
  S._crwPick={who:'',role:'',err:''};
  if(row)_crwRt({op:'INSERT',row});else _crwLoad([sid],true);
  const f=document.getElementById('crw-who');if(f)try{f.focus();}catch(_){}
}
// A new role is an update guarded on the role it had: nothing matched is another desk's change (or a refusal; the read says which).
async function _crwRole(id,v){
  const sid=S._crwSid,x=_crwOf(sid).find(y=>String(y.id)===String(id));if(!x||!_editOk('queue'))return;
  if(S._crwBusy||!_own(CRW_K,v)||v===x.role){_crwDraw();return;} // another crew write still on its way: the select goes back to the saved role (full review 2026-12-22, app57-8)
  const from=x.role;S._crwBusy=1;let r;
  try{r=await sb.from('session_crew').update({role:v}).eq('id',x.id).eq('role',from).select();}catch(e){r={error:e};}
  S._crwBusy=0;
  if(_writeErr(r,'crew role')){_crwDraw();return;}
  const row=r&&Array.isArray(r.data)&&r.data[0];
  if(!row){await _crwLoad([sid],true);const y=_crwOf(sid).find(z=>String(z.id)===String(id));if(y&&y.role===from)_writeErr({error:{code:'42501',message:'refused'}},'crew role');else toast(t('crwChanged'),'warning');return;}
  logAction(_lgw(()=>`${t('crwTitle')}: ${x.name||''} · ${t(CRW_K[from])} → ${t(CRW_K[v])}`));
  _crwRt({op:'UPDATE',row});
}
async function _crwDel(id){
  const sid=S._crwSid,x=_crwOf(sid).find(y=>String(y.id)===String(id));if(!x||!_editOk('queue')||S._crwBusy)return;
  S._crwBusy=1;let r;
  try{r=await sb.from('session_crew').delete().eq('id',x.id).select('id');}catch(e){r={error:e};}
  S._crwBusy=0;
  if(_writeErr(r,'crew remove'))return;
  if(!(r&&r.data||[]).length){await _crwLoad([sid],true);if(_crwOf(sid).some(z=>String(z.id)===String(id)))_writeErr({error:{code:'42501',message:'refused'}},'crew remove');return;} // none deleted: gone already, or refused
  logAction(_lgw(()=>`${t('crwTitle')}: ${t('removeBtn')} · ${x.name||''}`));
  _crwRt({op:'DELETE',old:x});
  const f=document.getElementById('crw-who')||document.getElementById('crw-close');if(f)try{f.focus();}catch(_){}
}
// ── Call for help (2026-11-18, no table) ──
// The user's pick: "A desk button that sends 'Help needed at bikes' to the other staff devices through the bell. It would
// use the live channel the desk already has, so no new table." The private topic staff-desk carries every staff device's
// presence (BK08, 20261107100000); its policies let staff track presence but not broadcast, so a call rides in the
// caller's tracked state (S._hlpMe = {help:{id, at, where, note, name}}, merged in by _n6bPresSet) and an answer in the
// responder's ({coming: <call id>}). A call ends when the caller ends it, after HLP_MS, or when the caller's device leaves
// the channel (its presence goes with it). Every other staff device (any section, the Door screen too) gets a centred
// pop-up with On my way and Close, one short buzz (haptic) and a bell line (kind help) that stays for the day; the
// caller's pop-up lists who is on the way. No toast, no bar: the pop-up is the feedback.
const HLP_MS=600000; // ten minutes (a literal: a computed top-level value would run with the customer half)
const HLP_AT=['desk','bikes','lockers','door','other'];
const HLP_K={desk:'hlpAtDesk',bikes:'hlpAtBikes',lockers:'hlpAtLockers',door:'hlpAtDoor',other:'hlpAtOther',kiosk:'kioskBadge'}; // kiosk: a walk-in's own call from the tablet (_koHelpGo), never picked here
function _hlpSay(c){return c.where==='kiosk'?t('kioskHelpAt'):t('hlpNeeds').replace('{0}',c.name).replace('{1}',_hlpWhere(c.where));}
function _hlpWhere(w){return t(_own(HLP_K,w)?HLP_K[w]:'hlpAtOther');}
function _hlpLive(c){const a=Date.parse(c&&c.at);return!!(c&&c.id)&&isFinite(a)&&Date.now()-a<HLP_MS;}
function _hlpHm(at){try{return _dtf(_locale(),{timeZone:KSA_TZ,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(at));}catch(_){return'';}}
// The caller's pop-up: where (named buttons) and a short note, then Call for help; while the call is open, who is on the
// way and End call.
function _hlpOpen(){
  S._dkFrom=document.activeElement;
  const c=S._hlpMe&&S._hlpMe.help;if(c&&!_hlpLive(c))_hlpEnd(1);
  if(!S._hlpF)S._hlpF={w:'',note:'',err:''};
  _dkSheet(t('hlpBtn'),'<div id="hlp-body" class="hlp-body"></div>','<span id="hlp-foot"></span>');
  _hlpDraw();
}
function _hlpDraw(){
  const b=document.getElementById('hlp-body'),f=document.getElementById('hlp-foot');if(!b)return;
  const c=S._hlpMe&&S._hlpMe.help,F=S._hlpF||(S._hlpF={w:'',note:'',err:''}),fid=(document.activeElement||{}).id,x=`<button type="button" class="btn-secondary" id="hlp-close" data-on-click="${_on('_dkClose')}">${t('closeBtn')}</button>`;
  if(c){
    const l=(S._hlpComing&&S._hlpComing.get(String(c.id)))||[];
    b.innerHTML=`<p class="hlp-on" role="status"><b>${esc(t('hlpCalling').replace('{0}',_hlpWhere(c.where)))}</b> · ${esc(_hlpHm(c.at))}${c.note?`<br>${esc(c.note)}`:''}</p><h3 class="ck-h">${esc(t('hlpComing'))}</h3><ul class="hlp-list" id="hlp-coming" aria-live="polite">${l.length?l.map(n=>`<li><bdi>${esc(n)}</bdi></li>`).join(''):`<li class="snt-none">${esc(t('hlpNoOne'))}</li>`}</ul>`;
    if(f)f.innerHTML=x+`<button type="button" class="btn-primary" id="hlp-end" data-on-click="${_on('_hlpEnd')}">${esc(t('hlpEnd'))}</button>`;
  }else{
    b.innerHTML=`<div class="snt-lbl" id="hlp-w-l">${esc(t('hlpWhereQ'))}</div><div class="inc-kinds" role="group" aria-labelledby="hlp-w-l">${HLP_AT.map(w=>`<button type="button" class="inc-k" id="hlp-w-${w}" aria-pressed="${F.w===w}" data-on-click="${_on('_hlpPick',w)}">${esc(_hlpWhere(w))}</button>`).join('')}</div>
      <label class="snt-lbl" for="hlp-note">${esc(t('hlpNote'))}</label><input id="hlp-note" type="text" maxlength="60" autocomplete="off" value="${esc(F.note||'')}">
      <div id="hlp-err" class="inc-err" role="alert">${esc(F.err||'')}</div>`;
    if(f)f.innerHTML=x+`<button type="button" class="btn-primary" id="hlp-send" data-on-click="${_on('_hlpSend')}">${_artIcon('hand',14)} ${esc(t('hlpBtn'))}</button>`;
  }
  const n=fid&&document.getElementById(fid);if(n)try{n.focus();}catch(_){}
}
function _hlpKeep(){const F=S._hlpF,n=document.getElementById('hlp-note');if(F&&n)F.note=n.value;return F;}
function _hlpPick(w){const F=_hlpKeep();if(!F)return;F.w=w;F.err='';_hlpDraw();}
function _hlpSend(){
  const F=_hlpKeep()||{},ch=_n6bPresCh;
  if(!_own(HLP_K,F.w)){F.err=t('hlpErrWhere');_hlpDraw();const b=document.getElementById('hlp-w-desk');if(b)b.focus();return;}
  if(!ch||ch.state!=='joined'){F.err=t('hlpOffline');_hlpDraw();return;} // the call could not reach anyone
  const c={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),at:new Date().toISOString(),where:F.w,note:String(F.note||'').trim().slice(0,60),name:_n6bPresName(),d:_hlpDev()};
  S._hlpMe={...(S._hlpMe||{}),help:c};S._hlpF={w:'',note:'',err:''};
  clearTimeout(S._hlpT);S._hlpT=setTimeout(()=>_hlpEnd(1),HLP_MS);
  _n6bPresSet();
  logAction(_lgw(()=>t('hlpLogCall').replace('{0}',_hlpWhere(c.where))));
  _hlpDraw();
}
// End call (quiet: it ended by itself after ten minutes; an open pop-up goes back to the form).
function _hlpEnd(quiet){
  clearTimeout(S._hlpT);
  const x={...(S._hlpMe||{})};delete x.help;S._hlpMe=Object.keys(x).length?x:null;
  _n6bPresSet();
  if(document.getElementById('hlp-body')){if(quiet)_hlpDraw();else _dkClose();}
}
// The other devices' calls and answers, from a presence sync (core's _hlpSync); also after a call's ten minutes.
function _hlpSeen(st,me){
  st=st||{};S._hlpSt=st;S._hlpKey=me;
  if(!S._hlpB){S._hlpB=1;_ntkOut=null;try{_ntSync();}catch(_){}} // the bell takes today's earlier calls as known first, so this one is news
  const calls=new Map(),com=new Map(),nm=p=>String((p&&p.n)||'').trim().slice(0,40)||t('n6bSomeone');let next=Infinity;
  Object.keys(st).forEach(k=>{if(k===me)return;(st[k]||[]).forEach(p=>{if(!p)return;
    const c=p.help;
    if(c&&_hlpLive(c)&&c.d!==_hlpDev()&&!calls.has(String(c.id))){calls.set(String(c.id),{id:String(c.id),at:c.at,where:_own(HLP_K,c.where)?c.where:'other',note:String(c.note||'').slice(0,60),name:String(c.name||'').trim().slice(0,40)||nm(p)});next=Math.min(next,Date.parse(c.at)+HLP_MS);}
    if(p.coming){const l=com.get(String(p.coming))||[];if(!l.includes(nm(p)))l.push(nm(p));com.set(String(p.coming),l);}
  });});
  S._hlpCalls=calls;S._hlpComing=com;
  clearTimeout(S._hlpXT);if(next<Infinity)S._hlpXT=setTimeout(()=>_hlpSeen(S._hlpSt,S._hlpKey),Math.max(1e3,next-Date.now()+500));
  const L=_hlpLog();let add=0;calls.forEach(c=>{if(!L.some(x=>x.id===c.id)){L.push(c);add=1;}});
  if(add)try{localStorage.setItem('cq_hlp_log',JSON.stringify(L.slice(-30)));}catch(_){}
  const cm=S._hlpMe&&S._hlpMe.coming;if(cm&&!calls.has(String(cm))){const x={...S._hlpMe};delete x.coming;S._hlpMe=Object.keys(x).length?x:null;_n6bPresSet();} // the call I went to ended
  if(S._hlpMe&&S._hlpMe.help&&document.getElementById('hlp-body'))_hlpDraw(); // the caller: who is on the way
  if(S._koHelp){const f=globalThis['_koHelp'+'Came'];if(typeof f==='function')f();} // the kiosk's own call
  _hlpPop();
  _ntkOut=null;try{_ntSync();}catch(_){}
  return[_hlpBell].length; // rides in this part (_ntKindsNow names it)
}
// This device, the same in each of its tabs (bug hunt 2026-11-18, app38-5: the presence key is new on each page load, so a
// second tab took the caller's own call for another desk's); without storage, this page alone.
function _hlpDev(){if(!S._hlpDev){let v='';try{v=localStorage.getItem('cq_hlp_dev')||'';if(!v){v=Math.random().toString(36).slice(2,10);localStorage.setItem('cq_hlp_dev',v);}}catch(_){v='';}S._hlpDev=v||Math.random().toString(36).slice(2,10);}return S._hlpDev;}
// Today's calls heard on this device (the bell's lines), kept for the day.
function _hlpLog(){
  if(!S._hlpL){let v=null;try{v=JSON.parse(localStorage.getItem('cq_hlp_log')||'null');}catch(_){}S._hlpL=Array.isArray(v)?v.filter(c=>c&&c.id&&c.at):[];}
  const d=todayStr();S._hlpL=S._hlpL.filter(c=>_ksaYmd(Date.parse(c.at))===d);return S._hlpL;
}
// The pop-up on the other devices: the newest open call this device has not closed or answered (want: the one a bell line
// asks for); a call that ends takes its pop-up with it.
function _hlpPop(want){
  if(_kioskOn())return; // a tablet in a rider's hands shows no colleague's call
  const calls=S._hlpCalls||new Map(),done=S._hlpDone||(S._hlpDone=new Set());
  let m=document.getElementById('hlp-pop');const cur=m&&m.getAttribute('data-id');
  if(!want&&cur&&calls.has(cur)&&!done.has(cur))return;
  const c=(want&&calls.get(String(want)))||[...calls.values()].filter(x=>!done.has(x.id)).sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0];
  if(!c){if(m){m.style.display='none';m.innerHTML='';m.removeAttribute('data-id');}return;}
  if(!m){m=document.createElement('div');m.id='hlp-pop';document.body.appendChild(m);}
  m.setAttribute('data-id',c.id);m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop"><div class="confirm-box hlp-box" role="alertdialog" aria-modal="true" aria-labelledby="hlp-pop-t" aria-describedby="hlp-pop-d" tabindex="-1">
    <h2 class="hlp-t" id="hlp-pop-t">${_artIcon('hand',20)} <span>${esc(_hlpSay(c))}</span></h2>
    <p class="hlp-d" id="hlp-pop-d">${c.note?`<b>${esc(c.note)}</b> · `:''}${esc(_hlpHm(c.at))}</p>
    <div class="chrome-dact"><button type="button" class="btn-secondary" id="hlp-pop-x" data-on-click="${_on('_hlpClose',c.id)}">${t('closeBtn')}</button><button type="button" class="btn-primary" id="hlp-pop-go" data-on-click="${_on('_hlpOmw',c.id)}">${esc(t('hlpOmw'))}</button></div>
  </div></div>`;
  const z=S._hlpBuzz||(S._hlpBuzz=new Set());if(!z.has(c.id)){z.add(c.id);haptic(200);} // once a call, on Android, not under reduced motion
  try{m.querySelector('.hlp-box').focus({preventScroll:true});}catch(_){}
}
function _hlpClose(id){(S._hlpDone||(S._hlpDone=new Set())).add(String(id));const m=document.getElementById('hlp-pop');if(m)m.removeAttribute('data-id');_hlpPop();}
function _hlpOmw(id){
  const c=(S._hlpCalls||new Map()).get(String(id));
  if(c){S._hlpMe={...(S._hlpMe||{}),coming:c.id};_n6bPresSet();logAction(_lgw(()=>`${t('hlpOmw')}: ${c.name}`));}
  _hlpClose(id);
}
// A bell line: the call again while it is open.
function _hlpGo(id){if(id)(S._hlpDone||(S._hlpDone=new Set())).delete(String(id));_hlpPop(id||'');}
// The bell: one line per call heard today (Settings > Notifications, Calls for help).
function _hlpBell(add){
  add('help',_hlpLog().map(c=>({id:c.id,txt:_hlpSay(c)+' · '+_hlpHm(c.at)+(c.note?' · '+c.note:''),at:c.at,go:['_hlpGo',c.id]})),'hlpNtN','red',['_hlpGo',''],!!S._hlpB);
}
// My shift (D13): what this operator did today (staff_actions, every device), and what is still open on the
// nights on show - riders who owe, bikes out over the overdue time - for a handover.
async function _myShiftOpen(){
  S._dkFrom=document.activeElement;
  const op=_opName(),since=new Date(todayStr()+'T00:00:00+03:00').toISOString(); // staff_actions.at is text in UTC 'Z': compare a UTC bound, or 00:00-02:59 KSA drops out
  const today=todayStr(),onShow=e=>S.sfSession==='all'?String(e.sessionDate||e.sessionId||'').slice(0,10)===today:e.sessionId===S.sfSession;
  const q=getQueue().filter(onShow);
  const owes=q.filter(e=>(e.status==='active'||e.status==='done'||(e.status==='waiting'&&e.checkedInAt))&&!e.paid&&!_freeSessIds.has(e.sessionId)&&_brAmt(e)>0); // the close list's Owed rule (_ckAuto): checked in and not back owes too (full review 2026-12-22, app57-7)
  const late=q.filter(e=>e.status==='active'&&!_ncEntry(e)&&(_activeMinutes(e)||0)>=OVERDUE_RIDE_MIN);
  const who=e=>`<bdi>#${esc(String(e.queueNum??''))} ${esc(e.name||'')}</bdi>`;
  const list=(k,items)=>`<div class="eon-sec"><div class="eon-h">${esc(t(k))} · ${items.length}</div>${items.length?`<ul class="eon-list">${items.join('')}</ul>`:''}</div>`;
  const open=list('eonOwing',owes.map(e=>`<li>${who(e)} <b class="num">${_money(_brAmt(e))}</b></li>`))
    +list('shiftLate',late.map(e=>`<li>${who(e)} · ${_rideMinLabel(_activeMinutes(e))}</li>`));
  // n: every action of the day (the list shows the newest 200): the count stopped at 200 on a busy night (bug hunt 2026-11-18)
  const draw=(acts,n)=>_dkSheet(`${t('shiftTitle')}${op?' · '+op:''}`,`${open}<div class="eon-sec"><div class="eon-h">${esc(t('shiftMine'))}${Array.isArray(acts)?' · '+(n!=null&&n>acts.length?n:acts.length):''}</div>${
    acts===null?`<div class="dk-sheet-muted">${esc(t('ciBikeLooking'))}</div>`:!Array.isArray(acts)?`<div class="dk-sheet-muted">${esc(acts)}</div>`
    :acts.length?`<ul class="eon-list dk-shift-acts">${acts.map(a=>`<li><span class="num">${esc(_riderClock(a.at))}</span> ${esc(_lgwSay(_lgwRead(a.view),a.action||''))}</li>`).join('')}</ul>`:`<div class="dk-sheet-muted">${esc(t('shiftNone'))}</div>`}</div>`);
  draw(null);
  let r;try{r=await sb.from('staff_actions').select('at,action,who,view',{count:'exact'}).eq('who',op||'-').gte('at',since).order('at',{ascending:false}).limit(200);}catch(e){r={error:e};}
  if(!document.getElementById('dk-sheet-t'))return; // closed meanwhile
  draw(r&&!r.error?(r.data||[]):_errMessage(r&&r.error),r&&!r.error&&typeof r.count==='number'?r.count:null);
}
// Joining or leaving a party from the roster (D14): the party is group_id (_partyKey), so a family that
// arrived separately rides, pays and is checked in as one. Leaving gives the rider a group of their own,
// which also takes them out of a party made by one account booking several riders.
function _partyJoin(id){
  const e=_qGet(id);if(!e)return;
  S._dkFrom=document.activeElement;
  const mine=_partyKey(e),seen=new Set();
  const cand=(_qBySession().get(e.sessionId)||[]).filter(x=>x.id!==e.id&&['waiting','waitlist','active'].includes(x.status)&&(!mine||_partyKey(x)!==mine))
    .sort((a,b)=>(a.queueNum||0)-(b.queueNum||0)).filter(x=>{const k=_partyKey(x)||x.id;if(seen.has(k))return false;seen.add(k);return true;});
  _dkSheet(`${t('partyJoinBtn')} · #${e.queueNum??''} ${e.name||''}`,cand.length?`<div class="dk-sheet-muted">${esc(t('partyJoinHint'))}</div><div class="dk-pj-list">${cand.map(x=>{const n=_partyOf(x).length;
    return`<button type="button" class="dk-pj" data-on-click="${_on("_partyJoinTo",e.id,x.id)}"><bdi>#${esc(String(x.queueNum??''))} ${esc(x.name||'')}</bdi>${_ptnChip(x)}${n>1?` <span class="dk-sheet-muted">${esc(_tn('cntRiders',n))}</span>`:''}</button>`;}).join('')}</div>`
    :_emptyState(esc(t('partyJoinNone'))));
}
// Two bookings on one number, from the roster's sign (the owner's pick 12, 30 December 2026): both side by side, and Same party (joined as
// Join a party joins), Same person twice (each then has its Cancel, which asks as the row's own does) or Leave as it is.
function _dupOpen(id,two){
  const e=_qGet(id),rows=_dupRows(e);if(!e||!_editOk('queue'))return;
  if(rows.length<2){_dkClose();renderStaffQueue();return;}
  if(!two)S._dkFrom=document.activeElement;
  const s=_sessGet(e.sessionId),line=x=>[_needsBike(s)?typeLabel(resolvedType(x)||x.typePreference)+(x.size?' '+x.size:''):'',x.height&&_needsBike(s)?x.height+' '+t('cmUnit'):'',x.paid?t('paidLabel'):_isFreeRide(s)?'':t('pendingLabel')].filter(Boolean).map(esc).join(' · ');
  _dkSheet(t('dupTitle'),`<div class="dk-dup"><div class="dk-sheet-muted"><bdi dir="ltr">${_pii('phone',fmtPhone(e.phone),e.customerId,e.id)}</bdi></div>${two?`<div class="dk-dup-q">${esc(t('dupWhich'))}</div>`:''}
    ${rows.map(x=>`<div class="dk-dup-c"><div class="dk-dup-t"><b><bdi>#${esc(String(x.queueNum??''))} ${esc(x.name||'')}</bdi></b> ${statusBadgeFor(x)}<span>${line(x)}</span><span>${esc(t('reservedAtLabel'))} ${esc(shortDate(_ksaDayOf(x.registeredAt)))} · <bdi>${esc(_riderClock(x.registeredAt))}</bdi></span></div>${two?x.status==='active'?`<span class="dk-sheet-muted">${esc(t(_needsBike(s)?'dupOnBike':'dupIn'))}</span>`:`<button type="button" class="btn-sm btn-red" aria-label="${esc(t('dupCancel')+' #'+(x.queueNum??''))}" data-on-click="${_on('_dupCancel',x.id)}">${t('dupCancel')}</button>`:''}</div>`).join('')}</div>`,
    two?`<button type="button" class="btn-secondary" data-on-click="${_on('_dupOpen',id)}">${t('coBack')}</button>`
      :`<div class="dk-dup-a"><button type="button" class="btn-primary" data-on-click="${_on('_dupPartyGo',id)}">${t('dupParty')}</button><button type="button" class="btn-secondary" data-on-click="${_on('_dupOpen',id,1)}">${t('dupTwice')}</button><button type="button" class="btn-secondary" data-on-click="${_on('_dupLeave',id)}">${t('dupLeave')}</button></div>`);
}
function _dupCancel(id){_dkClose();staffCancelEntry(id);}
function _dupLeave(id){
  const ids=_dupRows(_qGet(id)).map(x=>x.id);
  try{localStorage.setItem('cq_dup_ok',JSON.stringify([..._dupKeep().filter(x=>!ids.includes(x)),...ids].slice(-300)));}catch(_){}
  _dkClose();renderStaffQueue();
}
// Every booking on the number joins the first one's party, in one write and one undo.
function _dupPartyGo(id){return _busyRun('dupPartyGo',async()=>{
  const rows=_dupRows(_qGet(id)),x=rows[0];if(rows.length<2){_dkClose();return;}
  const gid=x.groupId||uid(),ids=[...new Set(rows.flatMap(r=>_partyOf(r).map(m=>m.id)).concat(rows.map(r=>r.id)))].filter(i=>(_qGet(i)||{}).groupId!==gid);
  _dkClose();
  const prev=await _partySetGroup(ids,gid,'join party');if(!prev)return;
  const nm=r=>'#'+(r.queueNum??'')+' '+(r.name||''),label=_lgw(()=>t('partyJoined').replace('{0}',rows.slice(1).map(nm).join(', ')).replace('{1}',nm(x)));
  logAction(label,{k:'party',e:'booking',id:x.id});toast(label);
  (S._partyOpen=S._partyOpen||new Set()).add(_partyKey(_qGet(x.id)));
  renderStaffQueue();pushUndo(label,_partyUndo(prev,'undo join party'));
  _reloadRows(ids).catch(()=>{});
});}
async function _partySetGroup(ids,gid,ctx){
  const prev=new Map(ids.map(i=>[i,(_qGet(i)||{}).groupId||null]));
  const r=await sb.from('queue_entries').update({group_id:gid}).in('id',ids).select('id');
  if(_writeErr(r,ctx))return null;
  // Every row must have taken it (bug hunt 2026-12-09, app53-3): one removed or changed on another desk matched nothing, and the
  // party was said joined with nothing on the server. The rows as they stand, and said.
  const got=new Set(((r&&r.data)||[]).map(x=>x&&x.id));
  if(ids.some(i=>!got.has(i))){await _reloadRows(ids).catch(()=>{});renderStaffQueue();toast(t('errChangedElsewhere'),'warning');return null;}
  getQueue().forEach(q=>{if(ids.includes(q.id))q.groupId=gid;});S.queue=getQueue().slice();
  return prev;
}
function _partyUndo(prev,ctx){return async()=>{
  for(const [i,g] of prev){if(await _wr(sb.from('queue_entries').update({group_id:g}).eq('id',i),ctx))return false;}
  await _reloadRows([...prev.keys()]);renderStaffQueue();
};}
async function _partyJoinTo(id,tid){
  const e=_qGet(id),x=_qGet(tid);if(!e||!x)return;
  const gid=x.groupId||uid(),ids=[...new Set([...(x.groupId?[]:_partyOf(x).map(m=>m.id)),e.id])];
  _dkClose();
  const prev=await _partySetGroup(ids,gid,'join party');if(!prev)return;
  const label=_lgw(()=>t('partyJoined').replace('{0}','#'+(e.queueNum??'')+' '+(e.name||'')).replace('{1}','#'+(x.queueNum??'')+' '+(x.name||'')));
  logAction(label,{k:'party',e:'booking',id:e.id});toast(label);
  (S._partyOpen=S._partyOpen||new Set()).add(_partyKey(x));
  renderStaffQueue();pushUndo(label,_partyUndo(prev,'undo join party'));
  _reloadRows(ids).catch(()=>{});
}
async function _partyLeave(id){
  const e=_qGet(id);if(!e)return;
  const prev=await _partySetGroup([e.id],uid(),'leave party');if(!prev)return;
  const label=_lgw(()=>t('partyLeft').replace('{0}','#'+(e.queueNum??'')+' '+(e.name||'')));
  logAction(label,{k:'party',e:'booking',id:e.id});toast(label);
  renderStaffQueue();pushUndo(label,_partyUndo(prev,'undo leave party'));
  _reloadRows([e.id]).catch(()=>{});
}

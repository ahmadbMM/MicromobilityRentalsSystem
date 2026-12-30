// When a session ends on the KSA clock, read as _sessEnded reads it: a window that cannot be read is 09:00 - 11:00, an
// end that cannot be read is the start (a Victory Lap's: its day's end, _endOr).
function _coXEnd(s){
  const raw=String((parseSlots(s&&s.bike_slots)||{})._time||'').trim()||'09:00 - 11:00',p=raw.split('-');
  const hm=x=>/^\d{1,2}:\d{2}$/.test(x)?(x.length<5?'0'+x:x):'',st=hm(String(p[0]||'').trim())||'09:00';
  return hm(String(p[1]||'').trim())||_endOr(s,st);
}
// Has this booking's session begun? A day before today has; a day after has not; today, from its start (as _notHere).
function _coXStarted(e){
  const s=_sessGet(e.sessionId),d=String((s&&(s.session_date||s.id))||e.sessionDate||'').slice(0,10),td=todayStr();
  if(!d||d<td)return true;if(d>td)return false;
  const at=_ksaAt(d,_sessStart(s||{})||'09:00');return !Number.isFinite(at)||Date.now()>=at;
}
// The paid riders a close-out would mark No-show, each asked (the staff review, 2026-10-28: S03-core3-02,
// S13-open-items-01). A rider who paid but was never checked in counts as not here, and the close-out made every
// one of them a No-show unseen: 11 paid no-shows in the 30 days to 23 Oct, each a refund dispute and a wrong
// no-show mark. Each is named with They rode / No-show, No-show by default (what it did before, now in sight):
// payment alone is never presence, staff decide. The count line above follows the choices.
function _coXBtn(e,v,k,on){return`<button type="button" class="toggle-btn co-mk co-x-${v}${on?' active':''}" aria-pressed="${on}" data-on-click="${_on("_coXSet",e.id,v==='rode',_EL)}">${esc(t(k))}</button>`;}
function _coXSet(id,v,el){
  const r=S._coXRode||(S._coXRode={});r[id]=!!v;
  const g=el&&el.closest('.co-x-row');
  if(g)g.querySelectorAll('.co-mk').forEach(b=>{const on=b.classList.contains('co-x-rode')===!!v;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  const s=document.getElementById('co-x-sum');if(s)s.textContent=_coXSum();
}
function _coXSum(){
  const c=S._coXC||{done:0,ns:0},r=S._coXRode||{},n=Object.keys(r).filter(k=>r[k]).length;
  return t(c.nc?'closeOutBodyNc':'closeOutBody').replace('{0}',String(c.done+n)).replace('{1}',String(c.ns-n));
}
// Close asks about Close out (the staff review, 2026-10-28: S02-core2-03, S13-open-items-03, S14-best-practice-05).
// Close only ever changes the status (the owner, 2026-10-09), and 4 of 13 nights from 10 to 23 Oct were closed with
// riders still open (21 Oct, Petromin: 35 on a bike, billed as nothing). A night of today or before that still has
// riders waiting or on a bike gets one centred question once the status is written: Close out now opens the Close out
// dialog, which says what it will do; Just close, the x and the backdrop leave every booking as it is.
function _coXAsk(id,n){
  const m=document.getElementById('confirm-modal');if(!m||(m.style.display!=='none'&&m.innerHTML))return;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_confirmDialog_1",_EV,_EL)}">
    <div class="confirm-box" id="co-x-ask" role="dialog" aria-modal="true" aria-labelledby="co-x-ask-t">
      <div class="chrome-dh10"><div class="chrome-dt" id="co-x-ask-t">${esc(t(_noCycle(_sessGet(id))?'coXAskTitleNc':'coXAskTitle'))}</div>
        <button type="button" data-on-click="${_on("closeConfirm")}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="chrome-dbody">${esc(_tnk(_noCycle(_sessGet(id))?'coXAskBodyNc':'coXAskBody',n).replace('{0}',String(n)))}</div>
      <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${esc(t('coXJustClose'))}</button>
        <button type="button" class="btn-primary chrome-mw100" data-on-click="${_on(['closeConfirm'],['closeOutSession',id])}">${esc(t('coXOutNow'))}</button></div>
    </div></div>`;
}
// The bikes still out at a close-out, one line per bike with its rider (2026-10-09, B1). Each is
// ticked back (OK), Damaged or Missing by a tap; only those riders whose every bike is marked are
// returned, and a bike nobody marked stays out with its rider. It used to return every bike as OK:
// a missing bike went back on the rack and was offered at the next check-in, damage went unrecorded.
function _coBikesHtml(){
  const marks=S._coMarks||{};
  return(S._coOut||[]).map(({e,b})=>{
    const m=marks[b.id]||'',num=_ciBikeNum(b)||String(b.id);
    const btn=(v,k)=>`<button type="button" class="toggle-btn co-mk co-mk-${v}${m===v?' active':''}" aria-pressed="${m===v}" data-on-click="${_on("_coMark",b.id,v)}">${esc(t(k))}</button>`;
    return`<div class="co-bike" role="group" aria-label="${esc('#'+num+' · #'+(e.queueNum??'')+' '+(e.name||''))}"><span class="co-bike-l"><b class="num">#${esc(num)}</b> <bdi>#${esc(String(e.queueNum??''))} ${esc(e.name||'')}</bdi></span>
      <span class="co-bike-b">${btn('ok','coBack')}${btn('damaged','coDamaged')}${btn('missing','coMissing')}</span></div>`;}).join('');
}
function _coMark(id,v){const m=S._coMarks||(S._coMarks={});m[id]=m[id]===v?'':v;const el=document.getElementById('co-bikes');if(el)el.innerHTML=_coBikesHtml();}
function _coMarkAll(){S._coMarks={};(S._coOut||[]).forEach(({b})=>{S._coMarks[b.id]='ok';});const el=document.getElementById('co-bikes');if(el)el.innerHTML=_coBikesHtml();}
// Changes this device has not sent yet for the session's riders (BK04): a close-out over them settled riders the server
// still had elsewhere (a check-in kept offline read as on a bike here and as waiting there, and was then made a no-show).
function _n6bCoPending(sid){return _DQ.filter(o=>o.sid===sid||((_qGet(o.bid)||{}).sessionId===sid));}
function _n6bCoBlock(sid,pend,fin,ck){
  const bad=pend.filter(o=>o.st==='attention').length;
  confirmDialog({
    title:t('closeOutTitle'),
    body:`<div class="co-x-body"><b>${esc(_tnk('n6bCoUnsent',pend.length).replace('{0}',String(pend.length)))}</b>${bad?` <span>${esc(t('n6bCoAttn').replace('{0}',String(bad)))}</span>`:''}</div>`,
    confirmLabel:t(bad===pend.length?'n6bCoSee':'n6bSendNow'),confirmClass:'btn-primary',
    onConfirm:async()=>{
      if(bad<pend.length){if(!_dqCanSend()){toast(t('syncOfflineToast'),'warning');return;}await _dqFlush();}
      if(_n6bCoPending(sid).length)_dqOpen();else{S._ckPass=ck||null;closeOutSession(sid,fin);}
    }
  });
}
async function closeOutSession(sid,fin){ // fin: from the Saturday ride's Finish the ride
  if(!_editOk('queue'))return; // view-only Bookings never close a night out (bug hunt 2026-12-09), as the bell's _coXBell
  const ck=S._ckPass&&S._ckPass.sid===String(sid)?S._ckPass:null;S._ckPass=null; // the checklist's own way back here, once
  // A Close out of its own is not the Finish that was cancelled earlier: it settles the riders and leaves the session open
  // (full review 2026-12-25). Finish comes back here from the checklist (ck), or after the changes kept here were sent (fin).
  if(fin!==true&&!ck&&S._sr2FinSid===sid)S._sr2FinSid='';
  const rows=_coRows(sid); // the same day check and the same riders as the button's count
  // The page that closes the night comes first (its line for changes not sent yet has Send now); on the way through from it,
  // nothing is settled over changes still on this device (BK04).
  {const _p=_n6bCoPending(sid);if(_p.length&&(ck||!rows.length)){_n6bCoBlock(sid,_p,fin,ck);return;}}
  // Riders on a bike are RETURNED (staff_return: bike back, check-out stamp, assignment closed),
  // exactly as the Return button does; checked in without a bike they are simply done.
  const toReturn=rows.filter(e=>e.status==='active');
  const toDone=rows.filter(e=>e.status==='waiting'&&e.checkedInAt);
  const toNoshow=rows.filter(e=>e.status==='waiting'&&!e.checkedInAt);
  if(!toReturn.length&&!toDone.length&&!toNoshow.length)return;
  // The close-night checklist first (D10, 2026-11-11): its Close out / Close out anyway comes back here once (_ckGo).
  if(!ck){_ckOpen('close',sid,1);return;}
  const sess=_sessGet(sid)||{};
  // Every bike the confirm waits on is listed (bug hunt 2026-11-11): a bike this device has no row for was left off, so it
  // could never be marked and its rider stayed out at every close-out. It shows by its id until the copy catches up.
  S._coOut=toReturn.flatMap(e=>getAssignedBikeIds(e).map(id=>({e,b:bikeById(id)||{id}})));S._coMarks={};
  // What is still owed goes in the question: a close-out marks riders Completed, it does not collect.
  // Owed as the bulk return reads it (_brOwes, 2026-10-07): a free ride's riders, and a rider with
  // nothing to pay, owe nothing - the Saturday ride's close-out said "12 of them still owe SAR 0".
  const owed=[...toReturn,...toDone].filter(_brOwes);
  const owedSar=Math.round(owed.reduce((sum,e)=>sum+_brAmt(e),0)*100)/100;
  // The paid never-arrived are named, each They rode / No-show (_coXSet); the unpaid stay in the count line, and a free
  // ride's riders have nothing paid to name. They came on a session without bikes (no cycling words there).
  const paidNs=toNoshow.filter(e=>e.paid&&!_freeSessIds.has(e.sessionId)),nc=_noCycle(sess);
  S._coXRode={};S._coXC={done:toReturn.length+toDone.length,ns:toNoshow.length,nc};
  // Before the session's end the dialog says so, in the warning colour, and its button reads Close out early: one
  // confirm early in the evening made every rider still on the way a No-show (the staff review, 2026-10-28: S03-core3-02).
  const early=!_sessEnded(sess);
  // Who can undo it, as it is: the undo lives in this tab only (S.undoStack, the Log's list), for an account that may
  // undo (_can('undo'): admins, managers, an account Team allows); the topbar's Undo takes back the last action only.
  // Desk, leader, mechanic, cashier and owner accounts cannot: "undone from the bar at the top" promised a bar there is
  // not (the owner: no bar after an action) and an undo most accounts do not have.
  const undoTxt=t(!_can('undo')?'coXUndoNo':_deskTabOk('history')?'coXUndoLog':'coXUndoTop');
  confirmDialog({
    title:t('closeOutTitle'),confirmClass:'btn-red',
    body:`<div class="co-x-body"><span id="co-x-sum">${esc(_coXSum())}</span>`
      +(owed.length?` <strong>${t('closeOutOwed').replace('{0}',String(owed.length)).replace('{1}',_money(owedSar,_NOISO))}</strong>`:'')
      +(early?`<div class="co-x-early" role="note">${esc(t('coXEndsAt').replace('{0}',fmt12h(_coXEnd(sess)))+(toNoshow.length?' '+t(nc?'coXMayArriveNc':'coXMayArrive').replace('{0}',String(toNoshow.length)):''))}</div>`:'')
      +(paidNs.length?`<div class="co-out co-x-paid"><div class="co-out-h"><b>${esc(t('coXPaidTitle').replace('{0}',String(paidNs.length)))}</b></div>
        <div class="co-out-help">${esc(t('coXPaidHelp'))}</div>${paidNs.map(e=>`<div class="co-x-row" role="group" aria-label="${esc('#'+(e.queueNum??'')+' '+(e.name||''))}"><span class="co-bike-l"><bdi>#${esc(String(e.queueNum??''))} ${esc(e.name||'')}</bdi></span><span class="co-bike-b">${_coXBtn(e,'rode',nc?'coXCame':'coXRode',false)}${_coXBtn(e,'ns','noShowBtn',true)}</span></div>`).join('')}</div>`:'')
      +_n6cCoHtml(toNoshow)
      +(S._coOut.length?`<div class="co-out"><div class="co-out-h"><b>${esc(t('coBikesTitle').replace('{0}',String(S._coOut.length)))}</b><button type="button" class="btn-sm btn-muted" data-on-click="${_on("_coMarkAll")}">${esc(t('coAllBack'))}</button></div>
        <div class="co-out-help">${esc(t('coBikesHelp'))}</div><div id="co-bikes">${_coBikesHtml()}</div></div>`:'')
      +_lkCoHtml(sid) // the evening's lockers never collected and still out (2026-11-09)
      +`<div class="uc-note co-x-undo">${esc(undoTxt)}</div></div>`,
    confirmLabel:t(early?'coXEarlyBtn':'closeOutBtn'),
    onConfirm:async()=>{
      if(S._sr2FinSid===sid){S._sr2FinGo=true;S._sr2FinAt=Date.now();} // the Saturday ride's Finish the ride: confirmed, so its session closes once everyone is settled
      const marks=S._coMarks||{},rode=S._coXRode||{};S._coOut=null;S._coMarks=null;S._coXRode=null;
      // They rode: completed with the checked-in riders, in the same guarded write (status done while still waiting; no
      // bike to free). The rest of the never-arrived are the No-shows, as before.
      const toRode=paidNs.filter(e=>rode[e.id]),toFin=toDone.concat(toRode),toNs=toNoshow.filter(e=>!rode[e.id]);
      // A rider is returned when each of their bikes is marked; the condition is the worst of them
      // (damaged sends the bikes to maintenance, staff_return's own rule), a missing one is a check.
      const back=[],kept=[],missing=[],damaged=[];
      for(const e of toReturn){
        const bs=getAssignedBikeIds(e),ms=bs.map(id=>marks[id]||'');
        if(bs.length&&ms.some(m=>!m)){kept.push(e);continue;}
        bs.forEach((id,i)=>{if(ms[i]==='missing')missing.push(id);else if(ms[i]==='damaged')damaged.push(id);});
        back.push({e,cond:ms.includes('damaged')?'damaged':ms.includes('missing')?'needs_check':'ok',notes:ms.includes('missing')?t('coMissing'):null});
      }
      const was=new Map(rows.map(e=>[e.id,{status:e.status,bikes:getAssignedBikeIds(e),entry:e}]));
      let doneIds=[],nsIds=[];
      // The whole close-out in ONE transaction (staff_close_out, round s10): the returns, the bikes marked Missing, the
      // done and the no-shows, one answer per rider. A database without it: the writes as before, the returns two or
      // three at a time. Either way every rider it could not settle is said, by name, not only the first.
      const ops=new Map(back.map(x=>[x.e.id,_opId()]));let co=null,nsErr=false;const fails=[];
      // nothing to send (every rider still out on unmarked bikes): no call, whose empty answer read as a database without the
      // function and turned the desk's bulk writes off for the rest of the tab (bug hunt 2026-11-18)
      if(!S._bwOff&&!_isOffline()&&(back.length||toFin.length||toNs.length)){
        let r;try{r=await _rpcOp('staff_close_out',{p_session_id:sid,p_returns:back.map(x=>({id:x.e.id,cond:x.cond,notes:x.notes,op:ops.get(x.e.id),mins:_retMins(x.e),missing:getAssignedBikeIds(x.e).filter(b=>missing.includes(b))})),p_done:toFin.map(e=>e.id),p_noshow:toNs.map(e=>e.id)});}catch(e){r={error:e};}
        if(r&&(r.error?_rpcAbsent(r.error):!(Array.isArray(r.data)&&r.data.length)))S._bwOff=true; // absent, or not one row per rider: as before
        else if(r&&r.error){_writeErr(r,'close out');await loadDataLight();renderStaffQueue();return;} // nothing settled, or the answer lost: the night as the server has it
        else co=new Map(r.data.map(y=>[y.k+':'+y.id,y]));
      }
      const rets=await _saveLane(back,x=>_returnWrite(x.e.id,false,x.cond,x.notes,null,co?{pre:_bwAns(co.get('return:'+x.e.id)),op:ops.get(x.e.id)}:null).then(w=>({id:x.e.id,w})));
      const retOk=rets.filter(x=>x.w.ok),retBad=rets.filter(x=>!x.w.ok&&(x.w.rpcError||x.w.writes));
      retBad.forEach(x=>fails.push([was.get(x.id).entry,x.w.rpcError?_rpcSay(x.w.rpcError):t('errSomethingWrong')]));
      doneIds=retOk.map(x=>x.id);
      // A bike marked Missing is out of the pool until it is found, as Missing on the bike's row does
      // (setMissing's write; its undo is this close-out's). Its needs_check return has just put it on
      // 'check' (held for a check, 20261009170000), so that status is taken over too.
      const okBikes=new Set(retOk.flatMap(x=>x.w.bikeIds||[]).map(String));
      const lost=missing.filter(id=>okBikes.has(String(id)));
      if(!co)for(const id of lost)await _wr(sb.from('bikes').update({status:'missing',retired_date:_todayISO()}).eq('id',id).in('status',['available','maintenance','check']),'mark missing');
      const coSet=(k,list)=>{const ok=[];list.forEach(e=>{const y=co.get(k+':'+e.id);if(y&&y.ok)ok.push(e.id);else fails.push([e,y&&!y.lost?_rpcSay(y):t('errChangedElsewhere')]);});return ok;};
      if(co){doneIds=doneIds.concat(coSet('done',toFin));nsIds=coSet('noshow',toNs);}
      else{
      if(toFin.length){
        const r=await sb.from('queue_entries').update({status:'done'})
          .in('id',toFin.map(e=>e.id)).eq('status','waiting').select('id');
        if(!_writeErr(r,'close out'))doneIds=doneIds.concat(_landedIds(r,toFin.map(e=>e.id)));
      }
      if(toNs.length){
        const r=await sb.from('queue_entries').update({status:'noshow'})
          .in('id',toNs.map(e=>e.id)).eq('status','waiting').select('id');
        nsErr=_writeErr(r,'close out'); // the done half has landed by now: it still gets its bikes back and its undo
        if(!nsErr)nsIds=_landedIds(r,toNs.map(e=>e.id));
      }
      }
      if(fails.length){nsErr=true;errorBar(t('coNotSettled').replace('{0}',String(fails.length))+' '+fails.map(([e,m])=>`#${e.queueNum??''} ${e.name||''}: ${m}`).join(' · '));}
      // A no-show hands its reserved add-ons back, exactly as a single No-show does.
      await _addonStockRows(nsIds.map(id=>was.get(id).entry),1);
      // The log names who was completed on staff's word alone (paid, never checked in), for whoever reads the night back.
      const rodeIn=toRode.filter(e=>doneIds.includes(e.id));
      logAction(_lgw(()=>`${t('closeOutTitle')} · ${shortDate(sess.session_date||sid)} · ${doneIds.length}/${nsIds.length}${kept.length?' · '+t('coStillOut').replace('{0}',String(kept.length)):''}${rodeIn.length?` · ${t(nc?'coXCame':'coXRode')}: ${rodeIn.map(e=>`#${e.queueNum} ${e.name||''}`).join(', ')}`:''}`));
      logAction(_lgw(()=>ck.open.length?t('ckLogOpen').replace('{0}',ck.open.length).replace('{1}',ck.open.join(', ')):t('ckLogDone')),{k:'checklist',e:'session',id:sid}); // what the checklist left open, for whoever reads the night back
      await loadDataLight();renderStaffQueue();
      if(!nsErr)toast(t('closeOutDoneToast').replace('{0}',String(doneIds.length)).replace('{1}',String(nsIds.length))+(kept.length?' · '+t('coStillOut').replace('{0}',String(kept.length)):'')); // a rider kept on a bike is said, not only logged
      // Back to the page that closes the night (the owner, 2026-12-30): the drawer, the part-timers' hours and the summary are
      // its last steps, one after the other, where three dialogs used to open over each other.
      (S._eonXs||(S._eonXs={}))[sid]={damaged:damaged.filter(id=>okBikes.has(String(id))),missing:lost};
      if((doneIds.length||nsIds.length)&&!_coCount(sid))await _ckStep(sid,'closeout');
      _ckOpen('close',sid);
      if(!doneIds.length&&!nsIds.length)return;
      pushUndo(_lgw(()=>`${t('closeOutTitle')} ${shortDate(sess.session_date||sid)}`),async()=>{
        // Only the rows this close-out changed, each guarded on what it made them. A returned rider
        // is un-returned as a single Return's undo does (the bike only if still free, claimed
        // atomically), the checked-in and the no-shows go back to waiting, and the no-shows
        // re-reserve the add-ons they returned. A bike it marked missing is found again first.
        const res=[];
        for(const id of lost)res.push(await sb.from('bikes').update({status:'available',retired_date:null}).eq('id',id).eq('status','missing'));
        const wai=doneIds.filter(id=>was.get(id).status==='waiting');
        if(wai.length)res.push(await sb.from('queue_entries').update({status:'waiting'}).in('id',wai).eq('status','done').select('id'));
        let nsBack=[];
        if(nsIds.length){const u=await sb.from('queue_entries').update({status:'waiting'}).in('id',nsIds).eq('status','noshow').select('id');res.push(u);nsBack=_landedIds(u,nsIds);}
        let retFail=false;
        for(const x of retOk)if(!(await _unreturnWrite(x.id,x.w.bikeIds,false,undefined,x.w.bs)))retFail=true;
        await _addonStockRows(nsBack.map(id=>was.get(id).entry),-1);
        await loadDataLight();renderStaffQueue();
        _ckStepOff(sid,'closeout');
        if(_writeErr(res,'undo close out')||retFail)return false;
      });
    }});
}

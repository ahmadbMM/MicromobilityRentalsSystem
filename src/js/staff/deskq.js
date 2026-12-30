function _dqDb(){
  if(_dqDbP)return _dqDbP;
  _dqDbP=new Promise(res=>{
    try{
      if(typeof indexedDB==='undefined')return res(null);
      const rq=indexedDB.open('mm-desk',1);
      rq.onupgradeneeded=()=>{try{const db=rq.result;if(!db.objectStoreNames.contains('ops'))db.createObjectStore('ops');}catch(_){}};
      rq.onsuccess=()=>{const db=rq.result;try{db.onversionchange=()=>db.close();}catch(_){}res(db);};rq.onerror=()=>res(null);rq.onblocked=()=>res(null);
      setTimeout(()=>res(null),3000);
    }catch(_){res(null);}
  });
  return _dqDbP;
}
// The changes kept in localStorage are never hidden behind an older IndexedDB list (bug hunt 2026-11-11): a page whose
// IndexedDB refused a write keeps the whole list there (cq_desk_outbox_whole), which stands until IndexedDB takes a
// write again; one that had no IndexedDB (none, or its 3 s open ran out) is added to IndexedDB's list by op id.
async function _dqRead(){
  const db=await _dqDb();
  let ls=null,whole=false;
  try{const l=JSON.parse(localStorage.getItem('cq_desk_outbox')||'null');if(Array.isArray(l))ls=l;whole=localStorage.getItem('cq_desk_outbox_whole')==='1';}catch(_){}
  if(db&&!(ls&&whole)){
    const v=await new Promise(res=>{try{const rq=db.transaction(['ops'],'readonly').objectStore('ops').get('list');rq.onsuccess=()=>res(rq.result);rq.onerror=()=>res(undefined);}catch(_){res(undefined);}});
    if(Array.isArray(v)){
      if(!ls||!ls.length)return v;
      const have=new Set(v.map(o=>o&&o.oid));
      return[...v,...ls.filter(o=>o&&!have.has(o.oid))].sort((a,b)=>(Number(a&&a.at)||0)-(Number(b&&b.at)||0));
    }
  }
  return ls||[];
}
async function _dqWrite(list){
  const db=await _dqDb();
  if(db){
    const ok=await new Promise(res=>{try{const tx=db.transaction(['ops'],'readwrite');tx.objectStore('ops').put(list,'list');tx.oncomplete=()=>res(true);tx.onerror=tx.onabort=()=>res(false);}catch(_){res(false);}});
    if(ok){try{localStorage.removeItem('cq_desk_outbox');localStorage.removeItem('cq_desk_outbox_whole');}catch(_){}return true;}
  }
  if(!list.length&&!db){try{localStorage.removeItem('cq_desk_outbox');}catch(_){}return true;}
  const ok=_lsSetCritical('cq_desk_outbox',JSON.stringify(list));
  if(ok&&db)try{localStorage.setItem('cq_desk_outbox_whole','1');}catch(_){} // IndexedDB's own list is now the older one
  return ok;
}
function _dqLock(name,fn){try{if(navigator.locks&&navigator.locks.request)return navigator.locks.request(name,()=>fn());}catch(_){}return fn();}
// The list read, changed by fn and written back, one tab at a time. false when it could not be stored.
function _dqEdit(fn,quiet){
  return Promise.resolve(_dqLock('mm-desk-store',async()=>{
    const l=await _dqRead();fn(l);
    const ok=await _dqWrite(l);
    if(ok){_DQ=l;try{if(_dqBc)_dqBc.postMessage('changed');}catch(_){}}
    return ok;
  })).then(ok=>{if(!quiet)_dqChanged();return ok;});
}
function _dqChanged(){
  _dqOverlay();
  try{_updateConnUI();}catch(_){}
  try{if(S.view==='staff'&&S.staffTab==='queue')renderStaffQueue();}catch(_){}
  try{const f=globalThis['render'+'Volunteers'];if(S.view==='staff'&&S.staffTab==='volunteers'&&typeof f==='function')f(true);}catch(_){}
  try{const f=globalThis['_bcw'+'Lay'];if(S.staffRole==='bikecrew'&&typeof f==='function')f(true);}catch(_){}
  try{_lkRepaint();}catch(_){}
  try{const m=document.getElementById('dq-modal');if(m&&m.innerHTML)_dqRender();}catch(_){}
}
async function _dqEnqueue(op){
  const o={oid:_opId(),at:Date.now(),tries:0,next:0,st:'queued',...op};
  // What the change replaces on this device, put back if it is discarded while there is no reading the row again.
  const e=_qGet(o.bid);
  if(e&&o.local&&!o.prev)o.prev=Object.fromEntries(Object.keys(o.local).map(k=>[k,e[k]===undefined?null:e[k]])); // the pay pill hands its own (its row is already painted)
  if(o.bikes)o.bikesPrev=Object.fromEntries(Object.keys(o.bikes).map(id=>{const b=bikeById(id);return[id,b?b.status:null];}));
  if(o.wids&&!o.wprev)o.wprev=Object.fromEntries(o.wids.map(i=>{const x=_qGet(i);return[i,x&&x.waiverVersion!==undefined?x.waiverVersion:null];})); // a party's waiver: every rider's, not only the first
  // A volunteer's later times replace the hours an earlier check-out still waiting here was to give: an undo gives none,
  // a corrected clock-out brings its own (_n6wTimesQueue; full review 2026-12-25).
  const ok=await _dqEdit(l=>{if(o.kind==='vtimes')l.forEach(x=>{if(x.kind==='vtimes'&&x.bid===o.bid)delete x.award;});l.push(o);},true);
  if(ok){_dqOverlay();_dqArm();_bsync(1);try{_updateConnUI();}catch(_){}}
  return ok;
}
async function _dqBoot(){
  if(_dqBooted)return;
  _dqBooted=true;
  // (The browser is asked to keep the device's storage - the copy, the fleet, this outbox - once per staff page, S._persistAsked.)
  try{_dqBc=new BroadcastChannel('mm-desk');_dqBc.onmessage=()=>{_dqRead().then(l=>{_DQ=l;_dqChanged();_dqArm();});};}catch(_){}
  S._dqKeep=keep=>_dqEdit(l=>{for(let i=l.length-1;i>=0;i--)if(!keep(l[i]))l.splice(i,1);},true); // a sign-out that loses this account's changes and leaves another's (_staffOutboxSettle)
  _DQ=await _dqRead();S._dqRead=true;
  if(S._revWho){_unsentMark([],[],_DQ.map(o=>o.oid),S._revWho);S._revWho=null;}
  if(_DQ.length){_dqChanged();_dqFlush();}
}
function _dqCanSend(){
  if(!sb||(typeof navigator!=='undefined'&&navigator.onLine===false))return false;
  return !(SECURE_AUTH&&!S._staffAuthed); // a staff session first: sent before it, every change was refused
}
function _dqFlush(){
  if(_dqP)return _dqP;
  if(!_dqCanSend())return Promise.resolve();
  _dqP=Promise.resolve(_dqLock('mm-outbox',_dqRun)).catch(e=>{console.warn('desk outbox:',e);}).finally(()=>{_dqP=null;_dqArm();});
  return _dqP;
}
// The next try: when the soonest waiting change is due (backoff), while the page is shown. Only the first change of
// each booking counts, as _dqRun sends them: one behind a change that needs attention waits for staff, one behind a
// change backing off waits for it (it re-armed every second, redrawing the roster and the open list each time).
function _dqArm(){
  clearTimeout(_dqTm);_dqTm=null;
  // blocked as _dqRun blocks: a walk-in holds back every rider of its party (o.ids), not only its first (full review 2026-12-22, app58-4)
  const held=new Set(),_uh=_unsentHeld(),w=[];_DQ.forEach(o=>{const wt=_dqKeys(o).some(k=>held.has(k));if(!wt&&o.st!=='attention'&&!(_uh&&_uh.dq.indexOf(String(o.oid))>=0))w.push(o);_dqKeys(o).forEach(i=>held.add(i));});
  if(!w.length)return; // a held change (_unsentHeld) arms nothing
  const due=Math.max(1000,Math.min(...w.map(o=>o.next||0))-Date.now());
  _dqTm=setTimeout(()=>{if(!document.hidden)_dqFlush();},Math.min(due,300000));
}
// What a change moves: its booking, or a walk-in's riders; a bike or a locker too (locks). One of them waiting, the next waits.
function _dqKeys(o){return[o.bid,...(o.ids||o.locks||[])];}
const _DQ_OWN=['vtimes','crew','locker']; // not a booking's row: nothing of the roster to read again
async function _dqRun(){
  const was=_DQ.length,list=await _dqRead();_DQ=list;
  const done=[],touched=new Set(),blocked=new Set();let attn=0;
  const blk=o=>_dqKeys(o).forEach(i=>blocked.add(i)); // a walk-in's riders wait behind it (round s10)
  const held=_unsentHeld(); // another account's changes, kept by an idle lock: they wait for it, or for this account's say (_unsentAsk)
  for(const op of list){
    if(!_dqCanSend())break;
    if(_dqKeys(op).some(k=>blocked.has(k))){blk(op);continue;} // and what it moves waits behind it too
    if(held&&held.dq.indexOf(String(op.oid))>=0){blk(op);continue;}
    if(op.st==='attention'||(op.next&&op.next>Date.now())){blk(op);continue;}
    let res;try{res=await _dqSend(op);}catch(e){res={net:true};}
    if(res.net){
      // Refused for want of a right while the sign-in is good, five times over: it will not pass by waiting, so it needs
      // attention in the server's words and the other riders' changes go on (full review 2026-12-22, app58-8).
      let stuck=false;
      if(res.perm){let live=false;try{const g=await sb.auth.getSession(),ss=g&&g.data&&g.data.session;live=!!(ss&&(!ss.expires_at||ss.expires_at*1000>Date.now()));}catch(_){}
        stuck=live&&(op.perm||0)+1>=5;
        if(live)await _dqEdit(l=>{const o=l.find(x=>x.oid===op.oid);if(o){o.perm=(o.perm||0)+1;if(stuck){o.st='attention';o.why=String(res.perm||t('errSomethingWrong')).slice(0,200);}}},true);}
      if(stuck){attn++;blk(op);continue;}
      await _dqEdit(l=>{const o=l.find(x=>x.oid===op.oid);if(o){o.tries=(o.tries||0)+1;o.next=Date.now()+Math.min(300000,5000*2**Math.min(o.tries,6));}},true);
      break; // the network again: the rest waits for the next try
    }
    if(!_DQ_OWN.includes(op.kind))(op.ids||[op.bid]).forEach(i=>touched.add(i)); // a volunteer's shift is not a booking (ST14)
    if(res.ok){
      await _dqEdit(l=>{const i=l.findIndex(x=>x.oid===op.oid);if(i>=0)l.splice(i,1);},true);
      done.push(op);
      // Its follow-ups (waitlist promotion, stock, reservations, the fleet's check, the deposit) are part of the
      // queued work too: on a tab this account may only view the guard refused them for good (bug hunt 2026-10-28).
      _roAllowN=(_roAllowN||0)+1;try{await _dqAfter(op,res);}catch(_){}finally{_roAllowN--;}
    }else{
      attn++;blk(op);
      await _dqEdit(l=>{const o=l.find(x=>x.oid===op.oid);if(o){o.st='attention';o.why=String(res.why||t('errSomethingWrong')).slice(0,200);}},true);
    }
  }
  if(touched.size)await Promise.resolve(_reloadRows([...touched])).catch(()=>{});
  if(touched.size||done.length||attn||list.length!==was)_dqChanged(); // nothing sent: the roster and the open list stay as they are
  if(done.length)toast(t('dqSyncedToast').replace('{0}',done.length));
  if(attn)toast(t('dqAttnToast').replace('{0}',attn),'warning');
}
// A corrected height on the booking and, for the account's own rider, on the account (staff_rider_height, 20261231170000).
// Before that function is in the database: the two rows written as the booking editor writes them.
async function _ackHWrite(a){
  const r=await sb.rpc('staff_rider_height',a);
  if(!r||!r.error||!_rpcAbsent(r.error))return r;
  const w=await sb.from('queue_entries').update({height:a.p_height,size:a.p_size||null}).eq('id',a.p_booking).select('id'); // fire-and-forget: the caller reads the answer
  if(w&&w.error)return{error:w.error};
  const e=_qGet(a.p_booking),c=e&&e.customerId?_custById(e.customerId):null,n=s=>String(s||'').trim().toLowerCase();
  if(c&&n(c.name)===n(e.name)){const u=await sb.from('customers').update({height:a.p_height}).eq('id',c.id);if(u&&u.error)return{error:u.error};}
  return{data:{ok:_landed(w)}};
}
// One change sent: {ok,data}, {net} (no answer: tried again later) or {why} (refused: needs attention).
async function _dqSend(op){
  const a=op.args||{};
  // A 42501 that names a rule (MANAGER_REQUIRED, DOOR_ONLY_CHECKIN, PIN_REQUIRED...) is refused for good: it needs attention,
  // in the server's words (bug hunt 2026-11-18). It was sent again every few minutes for ever. Row-level security, a lapsed
  // sign-in and the who-are-you codes a signed-out request also gets are still waited out.
  const rule=r=>{const e=r&&r.error;if(String((e&&e.code)||'')!=='42501')return null;const c=(/^[A-Z][A-Z_]{3,}/.exec(String((e&&e.message)||''))||[])[0];return c&&!/^(STAFF_ONLY|NOT_STAFF|NOT_AUTHORIZED|FORBIDDEN)$/.test(c)?c:null;};
  const fail=r=>{const k=_errKind(r.error),c=k==='perm'?rule(r):null;return c?{why:ERR_RULE_42501[c]?t(ERR_RULE_42501[c]):_rpcMessage(r.error)}:k==='perm'?{net:true,perm:_rpcMessage(r.error)}:k==='net'?{net:true}:{why:_rpcMessage(r.error)};}; // a lapsed session is waited out like the network
  if(op.kind==='checkin'||op.kind==='return'){
    // A check-in or a return is saved at the time it was made on this desk, not when it is sent (BK01; the server clamps it).
    const _a=op.at?{...a,p_at:new Date(op.at).toISOString()}:a;
    let r;try{r=await _rpcOp(op.kind==='checkin'?'staff_checkin':'staff_return',_a,true);}catch(e){r={error:e};}
    if(r&&r.error)return fail(r);
    const d=r&&r.data;if(!d||d.ok!==true)return{why:t('errSomethingWrong')};
    if(op.kind==='return'&&op.rest&&Object.keys(op.rest).length){
      let w;try{w=await _roFree(()=>sb.from('queue_entries').update(op.rest).eq('id',op.bid));}catch(e){w={error:e};} // fire-and-forget: the desk outbox reads the answer and keeps the change until it lands
      if(w&&w.error)return fail(w); // sent again with the same op id: the return is answered from its receipt
    }
    return{ok:true,data:d};
  }
  if(op.kind==='pay'){
    // Guarded on what it replaced (the staff review, 2026-10-28, S12-team-settings-02): on the house, a new price or a split recorded
    // on another desk meanwhile is not written over. A Retry of one that needs attention sends it as it is (op.force).
    const p=op.guard&&!op.force&&op.prev;
    let w;try{w=await _roFree(()=>{let u=sb.from('queue_entries').update(a).eq('id',op.bid);if(p){u=u.eq('paid',!!p.paid);u=p.price==null?u.is('price',null):u.eq('price',p.price);u=p.pay_method?u.eq('pay_method',p.pay_method):u.is('pay_method',null);}return u.select('id');});}catch(e){w={error:e};} // fire-and-forget: as above
    if(w&&w.error)return fail(w);
    if(_landed(w))return{ok:true};
    if(!p)return{why:t('errChangedElsewhere')};
    // Nothing changed: the payment landed before (its answer lost), or another desk changed the row; say what it holds now.
    let c;try{c=await sb.from('queue_entries').select('paid,price,pay_method').eq('id',op.bid).limit(1);}catch(e){c={error:e};}
    if(c&&c.error)return fail(c);
    const x=c&&c.data&&c.data[0],n=v=>v==null?null:Number(v);if(!x)return{why:t('errChangedElsewhere')};
    if(!!x.paid===!!a.paid&&n(x.price)===n(a.price)&&(x.pay_method||null)===(a.pay_method||null))return{ok:true,data:{noop:true}};
    return{why:t('qYPayElsewhere').replace('{0}',x.paid&&n(x.price)===0?t('onTheHouseLabel'):`${t(x.paid?'paidLabel':'pendingLabel')} ${_money(n(x.price)||0)}`)};
  }
  if(op.kind==='noshow'||op.kind==='move'){ // move (round s10): To waitlist, Move to main list, Customer showed, guarded on the status it left
    const pa=op.kind==='move'?a:{status:'noshow'};
    let w;try{w=await _roFree(()=>sb.from('queue_entries').update(pa).eq('id',op.bid).eq('status',op.was||'waiting').select('id'));}catch(e){w={error:e};} // fire-and-forget: as above
    if(w&&w.error)return fail(w);
    if(_landed(w))return{ok:true};
    // Nothing changed: a change that landed before (its answer lost), or a rider another desk moved.
    let c;try{c=await sb.from('queue_entries').select('status').eq('id',op.bid).limit(1);}catch(e){c={error:e};}
    if(c&&c.error)return fail(c);
    const st=c&&c.data&&c.data[0]&&c.data[0].status;
    return st===pa.status?{ok:true,data:{noop:true}}:{why:t('errChangedElsewhere')};
  }
  if(op.kind==='walkin'){ // a walk-in's insert (round s10): its ids were made on the desk, so a second send finds them there
    let w;try{w=await _roFree(()=>{const q=sb.from('queue_entries').insert(op.rows);return op.cap?q.setHeader('x-mm-type-cap','ok'):q;});}catch(e){w={error:e};} // fire-and-forget: as above; cap: staff said Add anyway to a full type (2026-11-11)
    if(w&&w.error&&_errKind(w.error)==='dup'){let c;try{c=await sb.from('queue_entries').select('id').in('id',op.ids);}catch(e){c={error:e};}if(c&&c.error)return fail(c);if((c.data||[]).length===op.ids.length)return{ok:true,data:{noop:true}};}
    if(w&&w.error)return fail(w);
    return{ok:true};
  }
  if(op.kind==='later'){ // Save, check in later (F10): guarded on the rider still waiting, as the direct write
    let w;try{w=await _roFree(()=>sb.from('queue_entries').update(a).eq('id',op.bid).in('status',['waiting','waitlist']).select('id'));}catch(e){w={error:e};} // fire-and-forget: the answer is read below (_dqTry / the desk outbox)
    if(w&&w.error)return fail(w);
    return _landed(w)?{ok:true}:{why:t('errChangedElsewhere')};
  }
  if(op.kind==='area'||op.kind==='waiver'){ // the collection area, the waiver agreed at the desk (F10)
    let r;try{r=await _roFree(()=>sb.rpc(op.kind==='area'?'staff_collect_set':'staff_record_waiver',a));}catch(e){r={error:e};}
    if(r&&r.error)return fail(r);
    return r&&r.data&&r.data.ok===true?{ok:true,data:r.data}:{why:t(op.kind==='area'?'coNotSaved':'errSomethingWrong')};
  }
  if(op.kind==='height'){ // a height put right in the check-in (2026-12-30)
    let r;try{r=await _roFree(()=>_ackHWrite(a));}catch(e){r={error:e};}
    if(r&&r.error)return fail(r);
    return r&&r.data&&r.data.ok===true?{ok:true,data:r.data}:{why:t('errSomethingWrong')};
  }
  if(op.kind==='house'){ // On the house after its check-in landed (F10): the PIN / manager door stands; Retry asks for it here
    const opt={kind:'house',amount:Number(op.amt)||0},call=x=>sb.rpc('staff_set_house',{p_booking_id:op.bid,p_on:true,...x});
    let r;
    if(op.force){r=await _gatedRpc(t('onTheHouseLabel'),call,opt);if(r===null)return{why:t('pinRequiredMsg')};}
    else{const pa=_pinArgs(opt);try{r=await _roFree(()=>call({p_op:pa.p_approval?pa.p_op:(op.op||pa.p_op),p_approval:pa.p_approval}));}catch(e){r={error:e};}}
    if(r&&r.error&&_rpcAbsent(r.error)){ // a database before staff_set_house: the plain write once the PIN was asked (Retry)
      if(!op.force)return{why:t('pinRequiredMsg')};
      let w;try{w=await _roFree(()=>sb.from('queue_entries').update({paid:true,price:0,pay_method:null,card_amount:null}).eq('id',op.bid));}catch(e){w={error:e};} // fire-and-forget: the answer is read below (_dqTry / the desk outbox)
      if(w&&w.error)return fail(w);
      return{ok:true};
    }
    if(r&&r.error)return fail(r);
    return{ok:true,data:(r&&r.data)||{}};
  }
  if(op.kind==='vtimes'){ // a volunteer's check-in or check-out (ST14, 2026-11-06)
    let r;try{r=await _roFree(()=>sb.rpc('staff_volunteer_shift_times',a));}catch(e){r={error:e};}
    if(r&&r.error)return fail(r);
    // The hours a check-out was to give at once ("give the hours at check-out"), now that it has landed; a person already given them is passed over by the database.
    // Read from the list as it is now: an undo made while the times were on the wire has taken them off (_dqEnqueue).
    const aw=(_DQ.find(o=>o.oid===op.oid)||op).award;
    if(aw>0){let w;try{w=await _roFree(()=>sb.rpc('staff_volunteer_award',{p_session:a.p_session,p_rows:[{customer_id:a.p_customer,hours:aw}]}));}catch(e){w={error:e};}if(w&&w.error)return fail(w);}
    return{ok:true};
  }
  if(op.kind==='crew'||op.kind==='locker'){ // the Bike crew's taps, a locker's key (2026-12-31)
    const r=await(op.kind==='crew'?_crwSync(op):_lkSync(op));
    if(r&&r.error){const f=fail(r);if(f.why)f.why=op.kind==='crew'?_dqCrwSay(r.error):_lkSay(r.error);return f;}
    return{ok:true,data:(r&&r.data)||{}};
  }
  return{why:t('errSomethingWrong')};
}
// The crew's own words for a refusal, on their screen (the desk may hold the list of a phone they shared).
function _dqCrwSay(e){const f=globalThis['_bcw'+'Err'];return typeof f==='function'?f(e):_rpcMessage(e);}
// A volunteer's shift, the crew's screen, the lockers: each read again once its change has landed or been discarded.
function _dqOwnDone(op,landed){
  if(op.kind==='vtimes')_n6wVolSynced();
  else if(op.kind==='crew'){const f=globalThis['_bcw'+'Synced'];if(typeof f==='function'&&S.staffRole==='bikecrew')f(landed?op:null);}
  else if(op.kind==='locker'){const D=_lkState().days;if(landed&&D[op.day])D[op.day]=D[op.day].map(r=>_lkLay(r,op));_lkRepaint();_lkLoad(true,op.day);}
}
// What the action does around the write once it has landed: the stock, the other
// reservations of the bike, the fleet's check after a return, the waitlist, and the log line.
async function _dqAfter(op,res){
  const d=res.data||{},e=_qGet(op.bid)||{id:op.bid,name:'',sessionId:op.sid};
  if(op.kind==='checkin'){
    if(d.noop===true&&!d.replayed)return; // already in by another way: that check-in did the rest
    if(d.reservation_dropped===true)toast(`${e.name||''}: ${t('errBikeUnavailable')}`,'warning');
    await _ciLeaveWl(e,!!op.wasWl);
    const got=Array.isArray(d.bikes)?d.bikes.map(String):[];
    if(got.length)await _dropOtherReservations(got,op.bid);
    if(op.dep)await _depTake(e,got[0]||(op.args&&op.args.p_bike_id)||null,op.dep); // the deposit taken at a queued check-in reaches the ledger (bug hunt 2026-10-28)
    logAction(_lgwCi(op.label||''),{k:'checkin',e:'booking',id:op.bid});
  }else if(op.kind==='return'){
    if(d.noop===true&&!d.replayed)return;
    if((op.bikeIds||[]).length)try{await _fleetAfterReturn(op.bid,op.bikeIds,op.cond||'ok',op.photo||null,d,{notes:op.args&&op.args.p_notes,oos:op.oos});}catch(_){}
    else if(op.cond&&op.cond!=='ok')await _retTicket(op.bid,[],op.args&&op.args.p_notes,op.photo,op.cond); // a bike with no number: its report, as at the desk
    if(op.dep)await _depSettle(op.dep.id,op.dep.kept,op.dep.why); // the deposit settled on the Return sheet (bug hunt 2026-11-11)
    try{localStorage.removeItem('cq_ct_'+op.bid);}catch(_){}
    logAction(_lgw(()=>`${t('retTitle')}: ${op.label||''}${op.cond&&op.cond!=='ok'?' · '+op.cond:''}`));
  }else if(op.kind==='noshow'){
    if(d.noop)return;
    const pr=op.was==='waiting'&&op.held?await _autoPromoteOldestWaitlist(op.sid,op.bid):false;
    if(op.was==='waiting')await _restockAddonsOnExit(e);
    if(pr&&pr.phone)_promoNudge(pr);else if(_wlOffTxt(op.bid))toast(t('toastNoShow')+_wlOffTxt(op.bid),'info');
    logAction(_lgw(()=>`${t('noShowBtn')}: ${op.label||''}`),{k:'noshow',e:'booking',id:op.bid});
  }else if(op.kind==='move'){ // what the move does once it has landed, as the desk does after a direct one
    if(d.noop)return;
    if(op.args.status==='waiting')await _consumeAddonsOnEnter(e);
    else if(op.was==='waiting'){await _restockAddonsOnExit(e);if(op.args.status==='waitlist'&&op.wl)await _wlTakeAns(op.bid,op.wl);} // the bike choices given offline go on the booking (bug hunt 2026-12-09)
    logAction(_lgw(()=>`${t(op.lk||'colStatus')}: ${op.label||''}`));
  }else if(op.kind==='walkin'){ // the riders a full type's Add to waitlist sent waitlisted: on the Waitlist's bike pages now (2026-12-24)
    if(op.wl&&op.wl.length)await _capWlPark(op.wl,op.ents); // a send that found its rows there already (noop) parks them too: nothing had, the first answer was lost
  }else if(op.kind==='pay'){
    logAction(_lgw(()=>`${t('colPayment')}: ${op.label||''}`),{k:'pay',e:'booking',id:op.bid,amt:op.args&&op.args.paid?op.args.price:null});
  }else if(op.kind==='later'){ // F10
    if(op.args&&op.args.assigned_bike_id)await _dropOtherReservations([op.args.assigned_bike_id],op.bid);
    if(op.args&&(op.args.paid!==undefined||op.args.price!==undefined))logAction(_lgw(()=>`${t('colPayment')}: ${op.label||''}`),{k:'pay',e:'booking',id:op.bid,amt:op.args.price!==undefined?op.args.price:null});
  }else if(op.kind==='waiver'){
    logAction(_lgw(()=>`${t('qYWvDone')}: ${op.label||''}`),{k:'waiver',e:'booking',id:(op.wids||[op.bid]).join(',')});
  }else if(op.kind==='house'){
    if(d.noop)return;
    const x=_qGet(op.bid);if(x)Object.assign(x,{paid:true,price:0,pay_method:null});
    logAction(_lgw(()=>`${t('colPayment')}: ${op.label||''} · ${t('onTheHouseLabel')}`),{k:'pay',e:'booking',id:op.bid,amt:0});
  }else if(op.kind==='vtimes'){
    _dqOwnDone(op);
  }else if(op.kind==='crew'){ // the database writes its own line; the picture taken as the bike went out follows it
    if(op.pic){let w;try{w=await _roFree(()=>sb.rpc('bikecrew_hand_photo',{p_booking:op.bid,p_photo:op.pic}));}catch(e){w={error:e};}if(w&&w.error)toast(t('zkFailed'),'warning');}
    _dqOwnDone(op,!d.noop);
  }else if(op.kind==='locker'){
    if(d.booking_id&&'addons' in d)_lkRowsApply([{id:d.booking_id,addons:d.addons}]);
    if(!d.noop||d.replayed)logAction(_lgw(()=>`${t(op.lk)}: ${op.label||''}`),{k:'locker',e:'locker_rental',id:op.args.p_rental});
    _dqOwnDone(op,!d.noop);
  }
}
// The Volunteers section reads its rows again once a queued shift has landed or been discarded (by a built name: the desk's outbox does not carry that section).
function _n6wVolSynced(){try{const f=globalThis['_vm'+'Load'];if(typeof f==='function'&&S.view==='staff'&&S.staffTab==='volunteers')f(true);}catch(_){}}
// The list behind the roster's "N unsynced" chip: each change, its state, Retry and Discard.
function _dqOpen(){
  const a=document.activeElement;S._dqFrom=a&&a.id?a.id:'dq-chip';
  let m=document.getElementById('dq-modal');
  if(!m){m=document.createElement('div');m.id='dq-modal';document.body.appendChild(m);}
  _dqRender();
  try{m.querySelector('.chrome-xt').focus();}catch(_){} // focus into the list (it goes back to the chip on close)
}
const _DQ_KIND={checkin:'checkInBtn',return:'retTitle',pay:'colPayment',noshow:'noShowBtn',vtimes:'zwDqVol',walkin:'addWalkinBtn',later:'ciOutLater',waiver:'qYWvDone',area:'coSendTo',house:'onTheHouseLabel'}; // a move names itself (op.lk)
function _dqRender(){
  const m=document.getElementById('dq-modal');if(!m)return;
  const at=ms=>{try{return _fmtD(new Date(ms),{hour:'2-digit',minute:'2-digit',timeZone:KSA_TZ});}catch(_){return'';}};
  const rows=_DQ.map(o=>`<li class="dq-row${o.st==='attention'?' dq-bad':''}">
      <div class="dq-what"><b>${esc(t(o.lk||_DQ_KIND[o.kind]||'checkInBtn'))}</b> · <bdi>${esc(o.label||'')}</bdi> <span class="dq-at num">${esc(at(o.at))}</span></div>
      <div class="dq-state">${o.st==='attention'?esc(t('dqAttn'))+(o.why?': '+esc(o.why):''):esc(t('dqWaiting'))}</div>
      <div class="dq-acts">${o.st==='attention'&&o.kind==='checkin'&&(_qGet(o.bid)||{}).status==='noshow'?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on('_n6bDqBack',o.oid)}">${esc(t('n6bDqBack'))}</button>`:''}<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_dqRetry',o.oid)}">${esc(t('dqRetry'))}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_dqDiscard',o.oid)}">${esc(t('dqDiscard'))}</button></div>
    </li>`).join('');
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__dqBg',_EV,_EL)}">
    <div class="confirm-box dq-box" role="dialog" aria-modal="true" aria-labelledby="dq-title">
      <div class="chrome-dh10"><div class="chrome-dt" id="dq-title">${esc(t('dqTitle'))}</div>
        <button type="button" data-on-click="${_on('_dqClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
      <div class="chrome-dbody"><p class="dq-intro">${esc(t('dqIntro'))}</p>${rows?`<ul class="dq-list">${rows}</ul>`:`<p class="dq-intro">${esc(t('dqNone'))}</p>`}</div>
      <div class="chrome-dact">
        <button type="button" class="btn-secondary" data-on-click="${_on('_dqClose')}">${esc(t('closeBtn'))}</button>
        ${_DQ.length?`<button type="button" class="btn-primary" data-on-click="${_on('_dqRetry','')}">${esc(t('dqRetryAll'))}</button>`:''}
      </div>
    </div></div>`;
}
function _on__dqBg(event,el){if(event.target===el)_dqClose();}
function _dqClose(){
  const m=document.getElementById('dq-modal');if(m){m.style.display='none';m.innerHTML='';}
  const f=document.getElementById(S._dqFrom||'dq-chip')||document.getElementById('dq-chip');if(f)try{f.focus();}catch(_){}
}
// Retry one change (oid) or all (''): a change that needs attention is sent again as it was.
// A check-in refused because the rider was closed out as a no-show meanwhile (BK04): bring them back, then send it again.
async function _n6bDqBack(oid){
  const o=_DQ.find(x=>x.oid===oid);if(!o)return;
  await doUndoNoShow(o.bid,true);
  const e=_qGet(o.bid);if(e&&_ciExpected(e))await _dqRetry(oid);
}
async function _dqRetry(oid){
  if(typeof navigator!=='undefined'&&navigator.onLine===false){toast(t('syncOfflineToast'),'warning');return;}
  await _unsentAsk(); // changes another account left here: asked before they go under this one
  await _dqEdit(l=>{l.forEach(o=>{if(!oid||o.oid===oid){if(o.st==='attention')o.force=true;o.st='queued';o.why=null;o.next=0;}});}); // as it is: a payment's guard stands aside (S12-team-settings-02)
  await _dqFlush();
}
// Discard: asked first, since the change never reached the server; the row is read again.
async function _dqDiscard(oid){
  const o=_DQ.find(x=>x.oid===oid);if(!o)return;
  const what=()=>`${t(o.lk||_DQ_KIND[o.kind]||'checkInBtn')} · ${o.label||''}`;
  if(!await askConfirm({title:t('dqDiscardQ').replace('{0}',what),confirmLabel:t('dqDiscard'),confirmClass:'btn-red'}))return;
  // Under the replay's lock, and only while it is still waiting: sent while the question was open, it reached the
  // server, so this device does not put the row back as if it had not; it reads the row again and says so.
  let sent=false;const hs=[];
  // a check-in discarded takes the On the house queued after it along (F10): it would give the house to a rider still waiting
  await _dqLock('mm-outbox',()=>_dqEdit(l=>{const i=l.findIndex(x=>x.oid===oid);if(i>=0){l.splice(i,1);if(o.kind==='checkin')for(let j=l.length-1;j>=0;j--)if(l[j].kind==='house'&&l[j].bid===o.bid)hs.push(l.splice(j,1)[0]);}else sent=true;},true));
  if(sent){
    toast(t('dqDiscardLate').replace('{0}',what),'warning');_dqChanged();
    if(_DQ_OWN.includes(o.kind)){_dqOwnDone(o);return;}
    await Promise.resolve(_reloadRows(o.wids||[o.bid])).catch(()=>{});return;
  }
  const e=_qGet(o.bid);if(e){hs.forEach(h=>{if(h.prev)Object.assign(e,h.prev);});if(o.prev)Object.assign(e,o.prev);}
  if(o.wids&&o.wprev)o.wids.forEach(i=>{const x=_qGet(i);if(x&&i in o.wprev)x.waiverVersion=o.wprev[i];}); // the party's other riders read not agreed again
  if(o.ids)S.queue=getQueue().filter(x=>!o.ids.includes(x.id)); // a walk-in never sent: its riders off the roster
  if(o.bikesPrev)for(const id in o.bikesPrev){const b=bikeById(id);if(b&&o.bikesPrev[id])b.status=o.bikesPrev[id];}
  _dqChanged();
  if(_DQ_OWN.includes(o.kind)){if(!_isOffline())_dqOwnDone(o);return;}
  if(!_isOffline())await Promise.resolve(_reloadRows(o.wids||[o.bid])).catch(()=>{});
}

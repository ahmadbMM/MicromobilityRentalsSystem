// Publish the Saturday results: approved riders start seeing their approval and their
// queue number (exactly what the staff panel shows). Confirmed first — it is visible to
// every rider at once and there is no un-ring-the-bell.
// End the night the way it actually went: whoever was checked in rode (done), whoever was
// expected and never arrived did not (no-show). Waitlist rows are left alone — never getting
// a spot is neither of those things. Both writes are guarded on the CURRENT status, so a row
// another till already dealt with is not rewritten, and the whole thing is undoable.
// Calling off a night. Two halves: telling everyone (the part that saves the worst night),
// and the bookkeeping. Telling: a prefilled message and one wa.me link per rider -- WhatsApp
// has no bulk send, so the honest offer is one tap per rider plus copy-all-numbers for
// whatever channel staff prefer. Bookkeeping: every live booking cancelled (stamped staff,
// guarded on current status) and the session closed, undoable from the bar. To MOVE the
// night instead, edit the session's date -- bookings already follow it.
function _cnLiveRows(sid){return (_qBySession().get(sid)||[]).filter(e=>['waiting','waitlist','active'].includes(e.status));}
// Cancel session (the user, 2026-11-10: "allow staff to cancel a session even if it had bookings in it, return all money
// to customers and return all codes used and free rides used to them"). staff_cancel_session (20261111010000) does it on
// the server: the session closed and stamped cancelled, every live booking cancelled, the money the desk took given back,
// each code's use given back (a one-person code that has ended, or ends within 14 days, gets 14 more days), the bikes
// riders were out on freed. The money goes back the way it was paid unless the rider picks the wallet (the Terms of
// 2026-11-04, the user's pick): one switch per paid booking, Back how paid by default; the wallet is an admin's, as every
// refund into a wallet, and never a race's. What the desk owes by hand is listed afterwards (_cnResult).
// A night already past is Close out's, not this (a refund-everyone button beside it at the end of the night is a mis-tap
// away); a session called off already is done.
function _cnCanCancel(s){return !!s&&s.status!=='deleted'&&!s.cancelled_at&&String(s.session_date||s.id).slice(0,10)>=todayStr();}
// What the desk took for one booking, as the server counts it: the price and add-ons less the wallet's part (that part goes
// back by itself). A booking cancelled before has had its wallet part back already; the server reads it off the ledger,
// and so does this (_cnHeldLoad, bug hunt 2026-11-11): the list, its sum and the keypad's amount counted the whole price.
function _cnDesk(e){return Math.max(0,Math.round((_bookingAmount(e)-(e.status==='cancelled'?(Number((S._cnHeld||{})[e.id+'|'+(e.cancelledAt||'')])||0):(Number(e.walletPaid)||0)))*100)/100);}
// The wallet's part of each booking cancelled before but still marked paid: what its account's ledger took for it, less
// what came back, before that cancel (staff_cancel_session's `held`). Read once per booking and cancel; true when new.
async function _cnHeldLoad(sid){
  const held=S._cnHeld||(S._cnHeld={}),k=e=>e.id+'|'+(e.cancelledAt||'');
  const want=(_qBySession().get(sid)||[]).filter(e=>e.status==='cancelled'&&e.paid&&e.customerId&&!['wallet','online','transfer'].includes(e.pay_method||'')&&!(k(e) in held));
  if(!want.length)return false;
  // The server's own sum per booking first (staff_cancel_held): staff_wallet below holds an account's newest 200 moves only,
  // so a wallet part paid before them read as nothing and the whole price as the desk's (bug hunt 2026-11-18).
  if(!S._cnHeldNoDb){
    let r;try{r=await sb.rpc('staff_cancel_held',{p_ids:want.map(e=>e.id)});}catch(e){r={error:e};}
    if(r&&!r.error&&r.data&&typeof r.data==='object'&&!Array.isArray(r.data)){want.forEach(e=>{held[k(e)]=Math.max(0,Number(r.data[e.id])||0);});return true;}
    if(r&&r.error&&_rpcAbsent(r.error))S._cnHeldNoDb=true;
  }
  const byCust=new Map();want.forEach(e=>{const a=byCust.get(e.customerId)||[];a.push(e);byCust.set(e.customerId,a);});
  let got=false;
  await Promise.all([...byCust].map(async([cid,es])=>{
    const r=await sb.rpc('staff_wallet',{p_customer:cid});if(r.error||!r.data)return; // unknown stays the whole price, as before
    const ls=Array.isArray(r.data.rows)?r.data.rows:[];
    es.forEach(e=>{const cut=Date.parse(e.cancelledAt||'')||Infinity;
      held[k(e)]=Math.max(0,-ls.filter(l=>l&&l.booking_id===e.id&&(l.kind==='spend'||l.kind==='return')&&(Date.parse(l.created_at)||0)<cut).reduce((a,l)=>a+(Number(l.amount)||0),0));got=true;});
  }));
  return got;
}
// The bookings whose money goes back with the session: live ones and those cancelled before but still marked paid. Not a
// booking paid online (Payments > Refunds owes it), nor one paid to a race's organiser, nor what the wallet paid.
function _cnOwed(sid){
  return(_qBySession().get(sid)||[]).filter(e=>e.paid&&(['waiting','waitlist','active','cancelled'].includes(e.status))&&!['wallet','online','transfer'].includes(e.pay_method||''))
    .map(e=>({e,amt:_cnDesk(e)})).filter(x=>x.amt>0);
}
function _cnWalOk(e,sess){return isAdmin()&&!S._cwOff&&!!e.customerId&&!_isRace(sess);}
// How one refund is given back by hand: the card machine, the drawer, or both for a split.
function _cnHow(m,card,amt){
  const c=Number(card),a=Number(amt)||0;
  if(m==='split'||(Number.isFinite(c)&&c>0&&c<a))return`${t('cashCard')} ${_money(c,{isolate:false})} + ${t('cashCash')} ${_money(Math.max(0,a-c),{isolate:false})}`;
  return m==='card'?t('cashCard'):m==='cash'?t('cashCash'):m==='bank'?t('cwTransfer'):t('cnHowNone');
}
function _cnPick(id,wal,el){
  const set=S._cnWal||(S._cnWal=new Set());if(wal)set.add(id);else set.delete(id);
  const g=el&&el.closest('.dk-cn-seg');
  if(g)g.querySelectorAll('.toggle-btn').forEach((b,i)=>{const on=(i===1)===!!wal;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on));});
  const s=document.getElementById('cn-sum');if(s)s.textContent=_cnSum(S._cnSid);
}
function _cnSum(sid){
  const owed=_cnOwed(sid),w=S._cnWal||new Set();
  const wal=owed.filter(x=>w.has(x.e.id)).reduce((a,x)=>a+x.amt,0),hand=owed.reduce((a,x)=>a+x.amt,0)-wal;
  return t('cnSum').replace('{0}',_money(hand,{isolate:false})).replace('{1}',_money(wal,{isolate:false}));
}
function _cnMoneyHtml(sid,sess){
  const owed=_cnOwed(sid),live=_cnLiveRows(sid);
  const back=live.filter(e=>_walPaid(e)>0),onl=live.filter(e=>e.paid&&e.pay_method==='online'),org=live.filter(e=>_paidToOrg(e));
  if(!owed.length&&!back.length&&!onl.length&&!org.length)return'';
  const w=S._cnWal||(S._cnWal=new Set());
  const who=e=>`<b><bdi>${esc(e.name)}</bdi></b>${e.queueNum?` <span class="dk-c-muted">#${e.queueNum}</span>`:''}`;
  const info=(e,txt)=>`<div class="dk-cn-row dk-cn-irow"><span class="dk-cn-who">${who(e)}</span><span class="dk-c-muted dk-cn-inf">${esc(txt)}</span></div>`;
  const rows=owed.map(({e,amt})=>{
    const on=w.has(e.id)&&_cnWalOk(e,sess);if(!on)w.delete(e.id);
    const seg=_cnWalOk(e,sess)?`<span class="dk-cn-seg" role="group" aria-label="${esc(e.name)}">
        <button type="button" class="toggle-btn${on?'':' active'}" aria-pressed="${!on}" data-on-click="${_on("_cnPick",e.id,0,_EL)}">${esc(t('cnHowPaid'))}</button>
        <button type="button" class="toggle-btn${on?' active':''}" aria-pressed="${on}" data-on-click="${_on("_cnPick",e.id,1,_EL)}">${esc(t('cwTitle'))}</button></span>`:'';
    return`<div class="dk-cn-row dk-cn-mrow"><span class="dk-cn-who">${who(e)} <span class="dk-c-muted"><bdi>${esc(_money(amt,{isolate:false}))}</bdi> · ${esc(_cnHow(e.pay_method,e.card_amount,amt))}${e.status==='cancelled'?' · '+esc(t('cnEarlier')):''}</span></span>${seg}</div>`;
  }).join('');
  return`<div class="dk-cn-mh">${esc(t('cnMoneyH'))}</div>
    <div class="dk-cn-list">${rows}${back.map(e=>info(e,t('cnWalBack').replace('{0}',_money(_walPaid(e),{isolate:false})))).join('')}${onl.map(e=>info(e,t('cnOnline'))).join('')}${org.map(e=>info(e,t('cnOrg'))).join('')}</div>
    ${owed.length?`<div id="cn-sum" class="dk-cn-sum" role="status">${esc(_cnSum(sid))}</div>`:''}`;
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_showCancelNight_1(event,el){event.stopPropagation()}
function _on_showCancelNight_2(event,el){S._cnMsg=el.value;_cnSyncLinks()}
function _on_showCancelNight_3(event,el){S._cnWhy=el.value}
function _cnOffSet(k){S._cnOff=S._cnOff===k?'':k;_offPaint('cn-off',S._cnOff);}
// The reason goes with the cancel (p_off); a database without that argument cancels as before.
async function _cnRpc(q,off){
  let r=off?await sb.rpc('staff_cancel_session',{...q,p_off:off}):null;
  if(!r||(r.error&&_rpcAbsent(r.error)))r=await sb.rpc('staff_cancel_session',q);
  return r;
}
function showCancelNight(sid){
  const sess=_sessDisp(sid);if(!sess)return;
  const rows=_cnLiveRows(sid);if(!rows.length&&!_cnOwed(sid).length)return;
  if(S._cnSid!==sid){S._cnWal=new Set();S._cnWhy='';S._cnOff='';} // every rider's money starts going back the way it was paid
  S._cnSid=sid;
  const nCodes=rows.filter(e=>e.promoCode).length;
  const when=`${dayLabel(sess.day)||''} ${shortDate(sess.session_date||sid)}`.trim();
  if(S._cnMsg===undefined||S._cnMsgFor!==sid){S._cnMsg=_bkFirst(_tplUse('cn_cancel',S.lang,{when})??t('cnMsgDefault').replace('{0}',when));S._cnMsgFor=sid;}
  let m=document.getElementById('cancel-night-modal');
  // A backdrop like every other dialog's: the focus trap and Escape (_MODAL_SEL) find it; it was a bare div they never saw.
  if(!m){m=document.createElement('div');m.id='cancel-night-modal';m.className='modal-backdrop';document.body.appendChild(m);}
  m.style.display='flex';
  m.style.cssText='position:fixed;inset:0;z-index:9500;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.6)';
  const seen=new Set();
  const list=rows.filter(e=>{const k=e.phone||e.id;if(seen.has(k))return false;seen.add(k);return true;});
  m.innerHTML=`<div class="modal-box dk-cn-box" role="dialog" aria-modal="true" aria-labelledby="dlgt-cnTitle" data-on-click="${_on("_on_showCancelNight_1",_EV,_EL)}">
    <div class="modal-title dk-c-red" id="dlgt-cnTitle">${t('cnTitle')} · ${esc(when)}</div>
    <div class="modal-sub dk-mb12">${t('cnSub').replace('{0}',String(rows.length))}</div>
    <div id="cn-money">${_cnMoneyHtml(sid,sess)}</div>
    ${nCodes?`<div class="dk-cn-sum">${esc(t('cnCodes').replace('{0}',String(nCodes)))}</div>`:''}
    ${S._newsNoDb?'':_offRow('cn-off',S._cnOff,'_cnOffSet')}
    <div class="form-group dk-mb10"><label for="cn-why">${t('staffCancelWhy')}</label>
      <input id="cn-why" type="text" class="dk-w100" maxlength="300" value="${esc(S._cnWhy||'')}" data-on-input="${_on("_on_showCancelNight_3",_EV,_EL)}"></div>
    <div class="form-group dk-mb10"><label for="cn-msg">${t('cnMsgLabel')}</label>
      <textarea id="cn-msg" rows="3" class="dk-w100" data-on-input="${_on("_on_showCancelNight_2",_EV,_EL)}">${esc(S._cnMsg)}</textarea></div>
    <div class="dk-cn-acts">
      <button class="btn-sm btn-muted dk-f1" data-on-click="${_on("_cnCopyNumbers")}">${t('cnCopyNumbers')}</button>
    </div>
    <textarea id="cn-nums" class="dk-w100 dk-mb10" rows="4" readonly hidden aria-label="${esc(t('cnCopyNumbers'))}"></textarea>
    <div id="cn-ven"></div>
    <div class="dk-cn-list">
      ${list.map(e=>`<div class="dk-cn-row">
        <span class="dk-cn-who"><b>${esc(e.name)}</b> <span class="dk-c-muted"><bdi>${_pii('phone',fmtPhone(e.phone),e.customerId,e.id)||'—'}</bdi></span></span>
        ${e.phone?`<a class="btn-sm btn-green dk-cn-wa" target="_blank" rel="noopener"${_piiAttrs('whatsapp',e.customerId,e.id)} data-wa-t="cn_cancel" data-wa="${esc(_waDigits(e.phone))}"
          href="https://wa.me/${esc(_waDigits(e.phone))}?text=${esc(encodeURIComponent(S._cnMsg))}">WhatsApp</a>`:''}
      </div>`).join('')}
    </div>
    <div class="modal-footer">
      <button class="btn-secondary" data-on-click="${_on("closeCancelNight")}">${t('closeBtn')}</button>
      <button class="btn-red" data-on-click="${_on("execCancelNight")}">${rows.length?t('cnConfirmBtn').replace('{0}',String(rows.length)):t('cnBtn')}</button>
    </div>
  </div>`;
  m.onclick=e2=>{if(e2.target===m)closeCancelNight();};
  _cnVenLoad(sid,sess);
  // An earlier cancel's wallet part arrives off the ledger: the money lines are drawn again with it.
  _cnHeldLoad(sid).then(n=>{const b=document.getElementById('cn-money');if(n&&b&&S._cnSid===sid)b.innerHTML=_cnMoneyHtml(sid,sess);}).catch(()=>{});
}
// The breakfast spot that was to host this Saturday ride hears of it from here too (the hunt, 2026-12-30: nothing on this pop-up
// named it, and its own page went on saying Confirmed). An account that may not read Vendors gets no rows, and nothing shows.
async function _cnVenLoad(sid,sess){
  if(!sb||_rideKind(sess)!=='saturday')return;
  const day=String(sess.session_date||sid).slice(0,10);
  let r;try{r=await sb.from('vendor_bookings').select('id,vendor_venues(name,name_ar,contact_phone)').eq('day',day).in('status',['confirmed','pending']);}catch(_){return;}
  const box=document.getElementById('cn-ven'),L=(r&&!r.error&&Array.isArray(r.data)?r.data:[]).map(b=>b&&b.vendor_venues).filter(Boolean);
  if(!box||S._cnSid!==sid||!L.length)return;
  const on=l=>_fmtD(new Date(day+'T12:00:00+03:00'),{weekday:'long',day:'numeric',month:'long',timeZone:KSA_TZ},l);
  const txt=`MicroMobility: our ride on ${on('en-GB')} is called off, so no riders will come for breakfast that day. We are sorry.\n`
    +`MicroMobility: أُلغيت جولتنا يوم ${on('ar-SA-u-ca-gregory-nu-latn')}، لذا لن يأتي أحد للإفطار في ذلك اليوم. نعتذر منكم.`;
  box.innerHTML=`<div class="dk-cn-mh">${esc(t('sessBfNameLabel'))}</div><div class="dk-cn-list">${L.map(v=>{const ph=_waDigits(v.contact_phone||'');return`<div class="dk-cn-row">
    <span class="dk-cn-who"><b>${esc((S.lang==='ar'&&v.name_ar)||v.name||'')}</b>${ph?` <span class="dk-c-muted"><bdi>${esc(fmtPhone(v.contact_phone))}</bdi></span>`:''}</span>
    ${ph?`<a class="btn-sm btn-green dk-cn-wa" target="_blank" rel="noopener" data-wa-t="vndTell" href="https://wa.me/${esc(ph)}?text=${esc(encodeURIComponent(txt))}">WhatsApp</a>`:''}</div>`;}).join('')}</div>`;
}
// The links carry the message as it stands NOW: they used to be written once when the modal
// opened, so a staffer who added the new date to the text still sent every rider the default.
function _cnSyncLinks(){const q=encodeURIComponent(S._cnMsg||'');document.querySelectorAll('#cancel-night-modal a[data-wa]').forEach(a=>{a.href='https://wa.me/'+a.getAttribute('data-wa')+'?text='+q;});}
function closeCancelNight(){
  if(S._cnBusy&&S._opg&&(S._opg.approve||S._opg.after))_opGateDone(); // backed out while its keypad waits: refused, so a PIN typed after cannot still cancel the night (bug hunt 2026-11-18)
  const m=document.getElementById('cancel-night-modal');if(m){m.style.display='none';m.innerHTML='';}
}
async function _cnCopyNumbers(){
  const nums=[...new Set(_cnLiveRows(S._cnSid).map(e=>e.phone).filter(Boolean))].join('\n');
  try{await navigator.clipboard.writeText(nums);toast(t('cnCopiedToast'));}
  catch(_){
    // No clipboard (an older browser, a page not focused): every number goes in a box on the
    // sheet, selected, to copy by hand. A toast held only the first 120 characters of the list.
    const box=document.getElementById('cn-nums');
    if(box){box.value=nums;box.hidden=false;box.focus();try{box.select();}catch(_){}}
    toast(t('cnCopyByHand'),'warning');
  }
}
// The ids a guarded bulk write really changed (asked with .select('id')). A row another till
// had already dealt with comes back missing, and must not be restocked, freed or "undone".
function _landedIds(r,asked){const want=new Set(asked);return((r&&r.data)||[]).map(x=>x&&x.id).filter(id=>want.has(id));}
// One stock movement per item for a whole set of bookings: the staff path writes each item
// under a compare-and-swap, and firing the same item once per rider only makes them race.
async function _addonStockRows(entries,sign){
  const agg={};(entries||[]).forEach(e=>entryAddons(e).forEach(a=>{agg[a.id]=(agg[a.id]||0)+a.qty;}));
  const arr=Object.keys(agg).map(id=>({id,qty:agg[id]}));
  if(arr.length)await _addonStockQ(arr,sign);
}
async function execCancelNight(){
  if(S._cnBusy)return; // a second tap while the first is writing closed the session twice and logged it twice
  S._cnBusy=true;try{await _execCancelNight();}finally{S._cnBusy=false;}
}
async function _execCancelNight(){
  await _cnHeldLoad(S._cnSid).catch(()=>{}); // the keypad's amount is the server's: an earlier cancel's wallet part is not the desk's
  const sid=S._cnSid;const rows=_cnLiveRows(sid),owed=_cnOwed(sid);if(!rows.length&&!owed.length){closeCancelNight();return;}
  const sess=_sessDisp(sid)||{};
  const prev={status:sess.status||'open',ca:sess.cancelled_at||null,cr:sess.cancel_reason??null,oa:sess.opens_at??null};
  const was=new Map(rows.map(e=>[e.id,{status:e.status,assigned:e.assignedBikeId??null,bikes:getAssignedBikeIds(e),entry:e}]));
  const why=String(S._cnWhy||'').trim().slice(0,300);
  const wal=owed.filter(x=>S._cnWal&&S._cnWal.has(x.e.id)&&_cnWalOk(x.e,sess)).map(x=>x.e.id);
  const total=Math.round(owed.reduce((a,x)=>a+x.amt,0)*100)/100;
  const r=await _gatedRpc(t('cnTitle'),a=>_cnRpc({p_id:sid,p_reason:why||null,p_wallet:wal,...a},S._cnOff),total>0?{kind:'refund',amount:total}:undefined);
  if(r===null)return; // the keypad was closed: nothing happened
  if(r.error&&_rpcAbsent(r.error)){if(rows.length)await _execCancelNightOld(sid,rows,was,prev);return;} // a database before 20261111010000
  if(_writeErr(r,'cancel session',()=>execCancelNight()))return;
  const d=r.data||{},byId=new Map((_qBySession().get(sid)||[]).map(e=>[e.id,e]));
  const landed=(Array.isArray(d.rows)?d.rows:[]).map(x=>x&&x.id).filter(id=>was.has(id));
  const freed=new Set((Array.isArray(d.bikes)?d.bikes:[]).map(String)); // the server freed them; this device's copy follows
  if(freed.size)S.bikes=(S.bikes||[]).map(x=>freed.has(String(x.id))?{...x,status:'available'}:x);
  await _addonStockRows(landed.filter(id=>was.get(id).status!=='waitlist').map(id=>was.get(id).entry),1);
  logAction(_lgw(()=>`${t('cnTitle')} · ${sid} · ${Number(d.cancelled)||0}${why?' · '+why:''}`));
  const lbl=x=>{const e=byId.get(x.id);return`${e&&e.queueNum?'#'+e.queueNum+' ':''}${(e&&e.name)||x.name||''}`;};
  (Array.isArray(d.wallet)?d.wallet:[]).forEach(x=>logAction(_lgw(()=>`${t('cwRefundTo')}: ${lbl(x)}`),{k:'refund',e:'booking',id:x.id,amt:Number(x.amount)||0}));
  (Array.isArray(d.by_hand)?d.by_hand:[]).forEach(x=>logAction(_lgw(()=>`${t('cwKRefund')}: ${lbl(x)} · ${_cnHow(x.method,x.card,x.amount)}`),{k:'refund',e:'booking',id:x.id,amt:Number(x.amount)||0}));
  closeCancelNight();S._cnWal=new Set();S._cnWhy='';S._cnOff='';
  await _sessReload([sid]);await loadDataLight();renderStaffQueue();renderSessions();
  if(Number(d.to_wallet)>0||Number(d.wallet_back)>0)_cwLoad(true).catch(()=>{});
  // Money given back is the rider's now: no Undo once any moved (a wallet credit may be spent, a card refund made).
  const moved=Number(d.total)>0||Number(d.wallet_back)>0||Number(d.online)>0;
  if(moved||Number(d.codes)>0)_cnResult(d,sid,byId);else toast(t('cnDoneToast').replace('{0}',String(Number(d.cancelled)||0)));
  // The 14 more days a code was given come off again with the Undo only when the server says what they were, and only an
  // admin may write a code (bug hunt 2026-11-11: the Undo kept them). Otherwise there is no Undo, as once money moved.
  const ext=Array.isArray(d.extended)?d.extended:[];
  if(!landed.length||moved||(ext.length&&!(isAdmin()&&ext.every(x=>x&&x.code&&('was' in x)))))return;
  pushUndo(_lgw(()=>`${t('cnTitle')} ${shortDate(sid)}`),()=>_cnUndo(sid,landed,was,prev,ext));
}
// What is left to do by hand once the session is cancelled: the card and cash refunds, each with its rider's number, and
// a line for each thing the server did by itself (wallets, online refunds owed, the organiser's money, codes given back).
function _cnResult(d,sid,byId){
  const s=_sessDisp(sid)||{},when=`${dayLabel(s.day)||''} ${shortDate(s.session_date||sid)}`.trim();
  const hand=Array.isArray(d.by_hand)?d.by_hand:[],ext=Array.isArray(d.extended)?d.extended:[];
  const m=v=>_money(Number(v)||0,{isolate:false});
  const lines=[t('cnDoneToast').replace('{0}',String(Number(d.cancelled)||0))];
  if(Number(d.to_wallet)>0)lines.push(t('cnSumWallet').replace('{0}',m(d.to_wallet)).replace('{1}',String((d.wallet||[]).length)));
  if(Number(d.wallet_back)>0)lines.push(t('cnWalBack').replace('{0}',m(d.wallet_back)));
  if(Number(d.online)>0)lines.push(t('cnSumOnline').replace('{0}',String(d.online)));
  if(Number(d.organiser)>0)lines.push(t('cnSumOrg').replace('{0}',String(d.organiser)));
  if(Number(d.codes)>0)lines.push(t('cnSumCodes').replace('{0}',String(d.codes)));
  if(ext.length)lines.push(t('cnSumExt').replace('{0}',String(ext.length)).replace('{1}',shortDate(String(ext[0].expires_at||''))));
  const phone=x=>x.phone||((byId&&byId.get(x.id))||{}).phone||'';
  S._cnHand=hand.map(x=>[x.name||'',fmtPhone(phone(x))||'',m(x.amount),_cnHow(x.method,x.card,x.amount)].filter(Boolean).join(' · ')).join('\n');
  _mnyOpen(_mnyFrame('cn-res-t',`${esc(t('cnTitle'))} · ${esc(when)}`,
    `<ul class="cn-res-lines">${lines.map(l=>`<li>${esc(l)}</li>`).join('')}</ul>
     ${hand.length?`<div class="mny-lbl">${esc(t('cnHandT'))} · <bdi>${esc(m(hand.reduce((a,x)=>a+(Number(x.amount)||0),0)))}</bdi></div>
     <div class="cn-res-sub">${esc(t('cnHandSub'))}</div>
     <ul class="cn-res-hand" data-sid="${esc(sid)}">${hand.map(x=>`<li><span class="cn-res-who"><b>${esc(x.name||'')}</b> <span class="cn-res-mut"><bdi>${_pii('phone',fmtPhone(phone(x)),((byId&&byId.get(x.id))||{}).customerId,x.id)||'—'}</bdi></span></span>
       <span class="cn-res-amt"><bdi>${esc(m(x.amount))}</bdi> <span class="cn-res-mut">${esc(_cnHow(x.method,x.card,x.amount))}</span></span></li>`).join('')}</ul>
     <textarea id="cn-res-txt" class="mny-in" rows="4" readonly hidden aria-label="${esc(t('cnCopyList'))}"></textarea>`:''}`,
    `${hand.length?`<button type="button" class="btn-secondary" data-on-click="${_on("_cnCopyHand")}">${esc(t('cnCopyList'))}</button>`:''}<button type="button" class="btn-primary" data-on-click="${_on("_mnyClose")}">${esc(t('closeBtn'))}</button>`),'.mny-foot .btn-primary');
  if(hand.length)_dmoRfInto(sid); // kept until each is given back: to tick here, and on the session and the Dashboard after
}
async function _cnCopyHand(){
  try{await navigator.clipboard.writeText(S._cnHand||'');toast(t('cnListCopied'));}
  catch(_){ // no clipboard: the list in a box, selected, to copy by hand (as the numbers above)
    const box=document.getElementById('cn-res-txt');
    if(box){box.value=S._cnHand||'';box.hidden=false;box.focus();try{box.select();}catch(_){}}
    toast(t('cnCopyByHand'),'warning');
  }
}
// A database before staff_cancel_session (20261111010000): the bookings cancelled and the session closed from here, as
// Cancel the night did. No money moves on this path; Undo puts it all back.
async function _execCancelNightOld(sid,rows,was,prev){
  const r=await sb.from('queue_entries').update({status:'cancelled',cancelled_by:'staff',assigned_bike_id:null})
    .in('id',rows.map(e=>e.id)).in('status',['waiting','waitlist','active']).select('id');
  if(_writeErr(r,'cancel night'))return;
  const landed=_landedIds(r,rows.map(e=>e.id));
  // Only a rider who was out on a bike frees one. A waiting row's reserved bike was never taken
  // off the rack, and setting it 'available' could free it from under whoever holds it now.
  const bikes=landed.filter(id=>was.get(id).status==='active').flatMap(id=>was.get(id).bikes);
  if(bikes.length)await _releaseBikes(bikes,'cancel night');
  // The night is called off, not only closed (sessions.cancelled_at, bug hunt 2026-11-10): its volunteers are told and stop being
  // offered it, its waitlist offers and claims stop, the Saturday codes and badge weeks leave it out. Its bookings, report,
  // close-out and refunds read nothing of it. A night opened again by hand (toggleSession, _ssBulkDo, the editor) loses it.
  // A timed opening is dropped too, or mm-sessions-tick opens the night again when its time comes.
  await _wr(sb.from('sessions').update({status:'closed',cancelled_at:prev.ca||new Date().toISOString(),opens_at:null}).eq('id',sid),'close session');
  // A cancelled booking hands its add-ons back, exactly as a single cancel does (a waitlist row never held any).
  await _addonStockRows(landed.filter(id=>was.get(id).status!=='waitlist').map(id=>was.get(id).entry),1);
  logAction(_lgw(()=>`${t('cnTitle')} · ${sid} · ${landed.length}`));
  closeCancelNight();
  await loadDataLight();renderStaffQueue();
  toast(t('cnDoneToast').replace('{0}',String(landed.length)));
  if(!landed.length)return;
  pushUndo(_lgw(()=>`${t('cnTitle')} ${shortDate(sid)}`),()=>_cnUndo(sid,landed,was,prev));
}
// Each row goes back to exactly what it was: its status, the bike it was riding (re-claimed atomically — it may be out
// under someone else by now) or the one held for it, and the add-ons it had reserved. The session gets its own status,
// reason and timed opening back, not simply 'open'. Offered only while no money moved (_execCancelNight).
async function _cnUndo(sid,landed,was,prev,ext){
  const plain={},withBike=[],clear={cancelled_by:null,cancel_reason:null,cancel_note:null};
  landed.forEach(id=>{const p=was.get(id);if(p.bikes.length)withBike.push(id);else(plain[p.status]=plain[p.status]||[]).push(id);});
  const res=[],back=[];let short=false;
  for(const st of Object.keys(plain)){const u=await sb.from('queue_entries').update({status:st,...clear}).in('id',plain[st]).eq('status','cancelled').select('id');res.push(u);back.push(..._landedIds(u,plain[st]));}
  // A bike held for a waiting row may have been reserved for or given to another rider since the cancel (bug hunt 2026-12-09):
  // read fresh, and only the bikes still on the rack and held for nobody else go back to it.
  if(withBike.some(id=>was.get(id).status!=='active'))await loadDataLight();
  await Promise.all(withBike.map(async id=>{
    const p=was.get(id);let av=p.assigned,claimed=[];
    if(p.status==='active'){claimed=await _reclaimBikes(p.bikes);if(claimed.length<p.bikes.length)short=true;av=claimed.length===0?null:claimed.length===1?claimed[0]:JSON.stringify(claimed);}
    else{const keep=p.bikes.filter(b=>{const k=bikeById(b);return k&&k.status==='available'&&!_rsvHolder(b,id);});if(keep.length<p.bikes.length){short=true;av=keep.length===0?null:keep.length===1?keep[0]:JSON.stringify(keep);}}
    const u=await sb.from('queue_entries').update({status:p.status,...clear,assigned_bike_id:av}).eq('id',id).eq('status','cancelled').select('id');
    res.push(u);
    if(!(u&&u.error)&&u.data&&u.data.length)back.push(id);
    else if(claimed.length)await _releaseBikes(claimed,'cancel night');
  }));
  await _addonStockRows(back.filter(id=>was.get(id).status!=='waitlist').map(id=>was.get(id).entry),-1);
  if(back.length)await _wr(sb.from('sessions').update({status:prev.status,cancelled_at:prev.ca,cancel_reason:prev.cr,opens_at:prev.oa}).eq('id',sid).eq('status','closed'),'undo cancel night');
  // Each code's own end date back, unless it was changed again since (guarded on the date the cancel gave it).
  if(back.length)for(const x of ext||[])res.push(await sb.from('promo_codes').update({expires_at:x.was}).eq('code',x.code).eq('expires_at',x.expires_at).select('id'));
  if(short)toast(t('errBikeUnavailable'),'warning');
  await loadDataLight();renderStaffQueue();
  if(_writeErr(res,'undo cancel night'))return false;
}

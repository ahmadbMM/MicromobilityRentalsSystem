// One at a time per booking (full review 2026-12-22, resilience-4): a second tap was refused as "wallet short" right
// after the first one paid.
async function _cwDeskPay(id){return _busyRun('cw'+id,async()=>{
  const e=_qGet(id);if(!e)return;
  if(_roNow()){_roRefusal();return;}
  if(_isOffline()){toast(t('cwErrOffline'),'error');return;}
  // One pay per booking at a time: a second tap sent a second call, refused as WALLET_SHORT after the first one's "Paid"
  // (full review 2026-12-22, app70-5).
  const busy=S._cwPayBusy||(S._cwPayBusy={});if(busy[id])return;busy[id]=true;
  let r;try{r=await sb.rpc('staff_wallet_pay_booking',{p_booking_ids:[id],p_op:_opName()||null});}catch(x){r={error:x};}finally{delete busy[id];}
  if(r.error){if(r.error.message&&!r.error.said)r.error.said=_rpcSay(r.error);toast(_cwSay(r.error),'error');return;}
  // "Paid" only when the wallet covered it all: a part leaves the rest to pay, and the row itself shows what is still due.
  const _row=((r.data&&r.data.rows)||[]).find(x=>x&&String(x.id)===String(id));
  haptic();if(!_row||_row.paid)toast(t('paidLabel'));
  const _took=Number(r.data&&r.data.amount)||0;
  logAction(_lgw(()=>`${t('cwFromWallet')}: #${e.queueNum} ${e.name} · ${_money(_took,{isolate:false})}`),{k:'pay',e:'booking',id,amt:_took});
  await _reloadRows([id]);renderStaffQueue();_cwLoad(true).catch(()=>{});
  pushUndo(_lgw(()=>`${t('undoPayment')} #${e.queueNum} ${e.name}`),async()=>{
    const u=await sb.rpc('staff_wallet_undo_pay',{p_booking_id:id}); // back into the wallet, a part as well as a whole
    if(_writeErr(u,'undo payment'))return false;
    await _reloadRows([id]);renderStaffQueue();_cwLoad(true).catch(()=>{});
  },{k:'pay',e:'booking',id,amt:_took});
});}
async function _cwDeskRefund(id){return _busyRun('cw'+id,async()=>{
  const e=_qGet(id);if(!e)return;
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;} // the owner, 2026-11-03; the server holds the same line
  if(_isOffline()){toast(t('cwErrOffline'),'error');return;}
  const amt=e.paid?_bookingAmount(e):_walPaid(e);
  const why=await _askMoneyReason('refund',`${esc(t('cwRefundBody').replace('{0}',e.name||''))} ${_money(amt)}`,true,true);
  if(!why)return;
  const r=await _gatedRpc(t('cwRefundTo'),a=>sb.rpc('staff_wallet_refund_booking',{p_booking_id:id,p_reason:why.v,...a}),{kind:'refund',amount:amt});
  if(r===null)return;
  if(r.error){toast(_cwSay(r.error),'error');return;}
  haptic();toast(t('cwRefundTo'));
  logAction(_lgw(()=>`${t('cwRefundTo')}: #${e.queueNum} ${e.name} · ${why.txt}`),{k:'refund',e:'booking',id,amt});
  await _reloadRows([id]);renderStaffQueue();renderHistory();_cwLoad(true).catch(()=>{});
});}
// One account's wallet: the balance, add or take out, and every movement.
function _cwOpen(cid){S._cw={cid,mode:'add',how:'',amt:'',note:'',err:'',busy:false,data:null,opId:_opId()};_cwDraw();_cwRead();}
async function _cwRead(){
  const d=S._cw;if(!d)return;
  let r;try{r=await sb.rpc('staff_wallet',{p_customer:d.cid});}catch(e){r={error:e};}
  // Drawn only while this wallet is the dialog on screen (2026-11-10): closed, or another money dialog in its place,
  // it came back over it (over a refund's reason, which closing it then cancelled).
  const on=_cwShown(d);
  if(r.error){if(on){d.err=t('errConnection');_cwDraw();}return;}
  d.data=r.data||{balance:0,rows:[]};
  if(S._cwB){if(Number(d.data.balance)>0)S._cwB.set(String(d.data.customer_id||d.cid),Number(d.data.balance));else S._cwB.delete(String(d.data.customer_id||d.cid));}
  if(on)_cwDraw();
}
function _cwShown(d){return !!d&&S._cw===d&&!!document.getElementById('mny-cw-t');}
function _cwDraw(){
  const d=S._cw;if(!d)return;
  const c=_custById(d.cid)||_arcCust(d.cid)||{},can=isAdmin()&&_editOk(S.staffTab),out=d.mode==='out',D=d.data; // adding and taking out are an admin's (the owner, 2026-11-03)
  const hows=[['card','cashCard'],['cash','cashCash'],['transfer','cwTransfer'],['none',out?'cwNoGiven':'cwNoTaken']];
  const pick=(k,l)=>`<button type="button" class="mny-chip${d.how===k?' on':''}" aria-pressed="${d.how===k?'true':'false'}" data-on-click="${_on("_cwHow",k)}">${t(l)}</button>`;
  const seg=(k,l)=>`<button type="button" class="toggle-btn${d.mode===k?' active':''}" aria-pressed="${d.mode===k?'true':'false'}" data-on-click="${_on("_cwMode",k)}">${t(l)}</button>`;
  const line=x=>{const a=Number(x.amount)||0,by=x.by_name?` · ${esc(x.by_name)}`:'',when=_auWhen(x.created_at);
    return`<li class="cw-line"><div class="cw-line-m"><span>${esc(t(CW_KIND[x.kind]||'cwKAdjust'))}</span><span class="am-meta">${esc(when)}${by}</span>${x.note?`<span class="am-meta">${esc(_moneyReasonText(x.note))}</span>`:''}</div><div class="cw-line-n"><strong class="${a>0?'cw-in':'cw-out'}"><bdi>${a>0?'+':'−'}${esc(_money(Math.abs(a),{isolate:false}))}</bdi></strong><span class="am-meta">${_money(x.balance_after)}</span></div></li>`;};
  _mnyOpen(_mnyFrame('mny-cw-t',`${esc(t('cwTitle'))} · ${esc(c.name||'')}`,
    `<div class="cw-num">${D?_money(D.balance):esc(t(d.err?'errConnection':'loadingLabel'))}</div>
     ${can&&D?`<div class="cw-seg" role="group" aria-label="${esc(t('cwTitle'))}">${seg('add','cwAdd')}${seg('out','cwOut')}</div>
     <label class="mny-lbl" for="cw-amt">${t('cwAmount')}</label><input id="cw-amt" class="mny-in" type="text" data-num inputmode="decimal" min="0" step="0.5" dir="ltr" value="${esc(d.amt)}" data-on-input="${_on("_cwType",'amt',_P("value"))}">
     <div class="mny-lbl">${t('cwHow')}</div><div class="mny-chips" role="group" aria-label="${esc(t('cwHow'))}">${hows.map(h=>pick(h[0],h[1])).join('')}</div>
     <label class="mny-lbl" for="cw-note">${t(d.how==='none'?'cwNoteReq':'cwNote')}</label><textarea id="cw-note" class="mny-in" rows="2" maxlength="280" data-on-input="${_on("_cwType",'note',_P("value"))}">${esc(d.note)}</textarea>
     ${d.err?`<div class="mny-over cw-err" role="alert">${esc(d.err)}</div>`:''}`:''}
     ${D?(D.rows&&D.rows.length?`<ul class="cw-lines">${D.rows.map(line).join('')}</ul>`:`<div class="mny-empty">${t('cwEmpty')}</div>`):''}`,
    `<button type="button" class="btn-secondary" data-on-click="${_on("_mnyClose")}">${t('closeBtn')}</button>${can&&D?`<button type="button" class="${out?'btn-red':'btn-primary'} mny-go"${d.busy?' disabled':''} data-on-click="${_on("_cwGo")}">${t(out?'cwOut':'cwAdd')}</button>`:''}`));
}
function _cwMode(k){const d=S._cw;if(!d||!isAdmin())return;d.mode=k;d.err='';_cwDraw();}
function _cwHow(k){const d=S._cw;if(!d)return;d.how=k;d.err='';_cwDraw();}
function _cwType(k,v){const d=S._cw;if(d)d[k]=String(v==null?'':v);}
async function _cwGo(){
  const d=S._cw;if(!d||d.busy)return;
  const amt=Math.round(Number(d.amt)*100)/100,note=d.note.trim();
  // an admin's alone (the owner, 2026-11-03); staff_wallet_change holds the same line
  d.err=!isAdmin()?t('adminOnlyMsg'):!(amt>0)||amt>10000?t('cwErrAmount'):!d.how?t('cwErrHow'):d.how==='none'&&!note?t('cwErrNote'):_isOffline()?t('cwErrOffline'):'';
  if(d.err){_cwDraw();return;}
  if(_roNow()){_roRefusal();return;}
  // The ride whose drawer took the money: the till's (_tillCtx: the one picked at the cash desk, else the current one)
  // while it is today's and not cancelled, open or closed to bookings; else today's first; at none, or with the shop's
  // till picked, the shop's (2026-11-10: the first open session of the day took it, and a night already closed to
  // bookings sent its cash to the shop's till).
  const okS=s=>!!s&&String(s.session_date||s.id).slice(0,10)===todayStr()&&s.status!=='cancelled'&&s.status!=='deleted';
  const sign=d.mode==='out'?-1:1,today=S._ctSession===SHOP_CTX?null:[S._ctSession,_currentSessId()].map(x=>x&&x!=='all'?_sessGet(x):null).find(okS)||allSessions().find(okS)||null;
  d.busy=true;_cwDraw();
  let what=_lgw(()=>t(sign>0?'cwAdd':'cwOut'));
  // What first went out under this op id (kept only while its reply is unknown: a refusal the server sent rolled it
  // back): a retry the server answers from its receipt (replayed) moved the wallet by THAT, whatever is typed now
  // (full review 2026-12-22, app71-9).
  const r=await _gatedRpc(what,a=>{if(!(d.sent&&d.sent.op===d.opId))d.sent={op:d.opId,amt,sign,note,what};return _rpcOp('staff_wallet_change',{p_customer:d.cid,p_amount:sign*amt,p_method:d.how,p_note:note,p_session:today?today.id:null,...a,p_op_id:d.opId},true);},{kind:'refund',amount:amt});
  d.busy=false;
  const first=d.sent&&d.sent.op===d.opId?d.sent:null;
  if(r&&r.error&&!_isNetErr(r.error))d.sent=null;
  // The dialog is drawn again only while it is still up (_cwShown); what the write did is logged and said either way.
  if(r===null){if(_cwShown(d))_cwDraw();return;}
  if(r.error){d.err=_cwSay(r.error);if(_cwShown(d))_cwDraw();else toast(d.err,'error');return;}
  const c=_custById(d.cid)||_arcCust(d.cid)||{};
  // A replayed answer: the first request is what was saved, so that is what is logged and said; a changed retry is told so.
  const rep=!!(first&&r.data&&r.data.replayed),was=rep?first:{amt,sign,note,what},diff=rep&&(first.amt!==amt||first.sign!==sign||first.note!==note);
  what=was.what;
  logAction(_lgw(()=>`${_lgwV(what)}: ${c.name||d.cid} · ${_money(was.amt,{isolate:false})}${was.note?' · '+was.note:''}`),{k:'wallet',e:'customer',id:d.cid,amt:was.sign*was.amt});
  haptic();if(!diff)toast(what);
  Object.assign(d,{amt:'',how:'',note:'',err:diff?t('cwReplayed').replace('{0}',`${what} · ${_money(was.amt,{isolate:false})}`):'',opId:_opId(),sent:null});
  if(diff&&!_cwShown(d))toast(d.err,'error');
  if(_cwShown(d))await _cwRead();
  _cwLoad(true).catch(()=>{});
}

// Commit the whole cart as one receipt (shared receipt_id), decrement stock, then print it
// A discount is computed on the WHOLE cart, but it has to be booked against the buckets
// it actually reduces. Charging all of it to the paid-now lines drove the receipt's paid
// total negative (cart 100 = 40 paid + 60 pending, 50% off => paid recorded as -10), which
// understated the drawer and fed a negative base to the card split. Take it out of the paid
// lines first, then let the remainder reduce the pending side.
// The lines the customer is actually charged for. A discount sized from the WHOLE cart
// pushed the share belonging to team and on-the-house lines onto the customer's: half off a
// cart of one 40 customer line and one 60 team line took 50 off the 40, so nothing was
// collected and 10 fell into pending, while the customer handed over 20.
function _ctChargeableTotal(cart){
  return Math.round((cart||[]).filter(l=>l.pay==='paid'||l.pay==='pending')
    .reduce((s,l)=>s+(Number(l.qty)||0)*(Number(l.price)||0),0)*100)/100;
}
function _ctDiscountSplit(cart,discSAR){
  const paidSub=Math.round((cart||[]).filter(l=>l.pay==='paid')
    .reduce((s,l)=>s+(Number(l.qty)||0)*(Number(l.price)||0),0)*100)/100;
  const onPaid=Math.round(Math.min(Math.max(0,discSAR),Math.max(0,paidSub))*100)/100;
  const onPending=Math.round(Math.max(0,discSAR-onPaid)*100)/100;
  return {paidSub,onPaid,onPending};
}
function _ctDiscountSAR(cartTotal){const v=parseFloat(S._ctDisc);if(isNaN(v)||v<=0)return 0;const d=S._ctDiscPct?cartTotal*(v/100):v;return Math.min(Math.max(0,cartTotal),Math.round(d*100)/100);}
// The cart's figures exactly as _ctRecord will book them: the discount is sized from the lines the
// customer is charged for and comes off the paid lines first. The full render used to size it from
// the whole cart and take all of it off the paid side, so after any tap that redrew the tab
// (the %/SAR toggle, adding an item) the card figure the cashier keyed into the terminal was not
// the one the receipt recorded (100 paid + 100 team at 10% off: screen 80, receipt 90).
// How the money is taken (the owner, 2026-12-30: "Neither is picked at the start: the sale waits for one tap"): card, cash, or split,
// where the card part is typed. '' until one is tapped, and Record asks for it (_ctHowBad).
function _ctHowNow(){return S._ctHow||(S._ctCard?'split':'');}
function _ctHowSet(h){
  S._ctHowErr=false;
  if(h==='split'&&_ctHowNow()==='split'){S._ctHow='';S._ctCard='';}else{S._ctHow=h;if(h!=='split')S._ctCard='';}
  renderCashier();
  const f=S._ctHow==='split'&&document.querySelector('#tab-cashier .sl-card7 input');if(f)f.focus();
}
function _ctHowIn(){const h=_ctHowNow();return h==='card'?['100',true]:h==='split'?[S._ctCard,S._ctCardPct]:['',false];}
function _ctHowBad(cart){
  const x=_ctCartTotals(cart);if(!(x.paidAfter-x.wallet>0))return false;
  const h=_ctHowNow();
  if(!h){S._ctHowErr=true;renderCashier();const b=document.getElementById('ct-how-card');if(b)b.focus();return true;}
  if(h==='split'&&!(x.card>0)){const f=document.querySelector('#tab-cashier .sl-card7 input');if(f){_fieldErr(f,t('cashAmtRequired'));f.focus();}return true;}
  return false;
}
function _ctCartTotals(cart){
  cart=cart||[];
  const tot=Math.round(cart.reduce((s,l)=>s+_lineCharge(l),0)*100)/100; // a line on the house is in the cart at its price and takes nothing
  const paidNum=cart.filter(l=>l.pay==='paid').reduce((s,l)=>s+(Number(l.qty)||0)*(Number(l.price)||0),0);
  const disc=_ctDiscountSAR(_ctChargeableTotal(cart)),after=Math.round((tot-disc)*100)/100;
  const paidAfter=Math.max(0,Math.round((paidNum-_ctDiscountSplit(cart,disc).onPaid)*100)/100),wallet=_ctWalletTake(paidAfter),card=_ctCardSAR(paidAfter-wallet,..._ctHowIn()),cash=Math.max(0,Math.round((paidAfter-wallet-card)*100)/100);
  return{tot,paidNum,disc,after,paidAfter,wallet,card,cash};
}
// Live preview of discounted total + card/cash split without a full re-render (avoids swallowing the next click)
// The Wallet switch at the till (the owner, 2026-11-03): on the account linked to the sale, off until turned on, taking
// what the balance can; the rest goes on as card or cash. It belongs to that account: linking another turns it off.
function _ctWalletOn(){return !!S._ctWallet&&S._ctWallet===S._ctCustId&&_cwOk();}
function _ctWalletTake(paid){return _ctWalletOn()?Math.min(Math.max(0,paid),_cwBal(S._ctCustId)):0;}
function _ctWalletSet(on){S._ctWallet=on?S._ctCustId:'';renderCashier();}
function _ctSplitHtml(wallet,card,cash){if(!_ctHowNow())card=cash=0;return (wallet>0?`<span>${t('cwTitle')} ${_money(wallet)}</span>`:'')+(card>0?`<span>${t('cashCard')} ${_money(card)}</span>`:'')+(cash>0&&(card>0||wallet>0)?`<span>${t('cashCash')} ${_money(cash)}</span>`:'');}
function _ctPreview(){
  const{after,wallet,card,cash}=_ctCartTotals(S._ctCart);
  const g=document.getElementById('ct-grand');if(g)g.textContent=_money(after,_NOISO);
  const sp=document.getElementById('ct-split');if(sp)sp.innerHTML=_ctSplitHtml(wallet,card,cash);
}
// card / pct: the card box and its % switch as they were at the tap (_ctRecord); the live ones otherwise.
function _ctCardSAR(paidTotal,card,pct){const v=parseFloat(card===undefined?S._ctCard:card);if(isNaN(v)||v<=0)return 0;const c=(pct===undefined?S._ctCardPct:pct)?paidTotal*(v/100):v;return Math.min(Math.max(0,paidTotal),Math.round(c*100)/100);}
// A locker's fee in the cart that another desk took meanwhile, as it gave the key (that desk cannot see this cart): its line
// leaves the cart and staff are told, before anything is recorded, so the customer does not pay twice. A fee whose receipts
// were all voided or refunded since is not taken (the rental keeps their lines); one not found is that desk's, not sent yet. No
// answer in four seconds, or no connection: the sale goes on as it is.
async function _ctLkTaken(cart){
  const ls=cart.filter(l=>l&&l.lk&&!l.lkx);if(_isOffline())return false;
  S._ctBusy=true;S._ctPaying=cart;
  const late=new Promise(z=>setTimeout(z,4000)),ask=async p=>{try{const r=await Promise.race([p,late]);return r&&!r.error&&Array.isArray(r.data)?r.data:[];}catch(_){return[];}};
  const lk=(await ask(sb.from('locker_rentals').select('id,till_lines').in('id',ls.map(l=>l.lk)))).filter(x=>Array.isArray(x.till_lines)&&x.till_lines.length);
  const gone=!lk.length?[]:(await ask(sb.from('cashier_sales').select('id,pay,voided_at,refunded_at').in('id',lk.flatMap(x=>x.till_lines)))).filter(s=>s.voided_at||s.refunded_at||s.pay==='refunded').map(s=>s.id);
  S._ctBusy=false;S._ctPaying=null;
  const rung=lk.filter(x=>x.till_lines.some(id=>!gone.includes(id))).map(x=>x.id),two=ls.filter(l=>rung.includes(l.lk));
  if(!two.length)return false;
  S._ctCart=(S._ctCart||[]).filter(l=>!two.includes(l));
  if(!S._ctCart.length){S._ctDisc='';S._ctCard=S._ctHow='';S._ctCust='';S._ctCustId='';S._ctWallet='';_ctHeldNext();} // that was the whole sale: the next customer's, as after a receipt
  toast(t('lkTillTwice').replace('{0}',_commaJoin(two.map(l=>l.name))),'warning');renderCashier();
  return true;
}
async function _ctRecord(){
  if(S._ctBusy)return; // a second tap while the stock write is out recorded the receipt twice
  const _ctx=S._ctSession;if(!_ctx){toast(t('errSelectSession'),'error');return;}
  if(!(S._ctCart||[]).length){toast(t('cashCartEmpty'),'error');return;}
  // The lines this receipt records, as they are at the tap (bug hunt 2026-11-10, app39-7): the cart stays live while the wallet's
  // call is out, so an item tapped meanwhile is the next receipt's, and a line of this one cannot be taken out (_ctCartRemove).
  const cart=S._ctCart,cust=(S._ctCust||'').trim()||null;
  if(_ctHowBad(cart))return;
  const[cardIn,cardPct]=_ctHowIn(); // the card box as it is at the tap (bug hunt 2026-11-11, app42-2)
  const custId=S._ctCustId,disc=_ctDiscountSAR(_ctChargeableTotal(cart)),wallet=_ctWalletOn();
  if(cart.some(l=>l&&l.lk&&!l.lkx)&&await _ctLkTaken(cart))return;
  const b=await _ctBook(cart,{sess:_ctx,cust,custId,disc,wallet,card:n=>_ctCardSAR(n,cardIn,cardPct),busy:on=>{S._ctBusy=on;S._ctPaying=on?cart:null;}});
  if(!b){renderCashier();return;}
  // The receipt is booked: its cart leaves the screen now, before the stock write, so a second tap
  // or a redraw meanwhile cannot record it again, and items added meanwhile start the next one.
  // The next receipt is the next customer's. The name and the linked account used to stay in the
  // box, so the following walk-up's purchase went onto the previous rider's account unless
  // someone remembered to clear it. Payment and team choice stay, as they do between items.
  // Only the lines recorded leave the cart: one added while the wallet's call was out used to be wiped, neither on this
  // receipt nor the next, its stock never taken (app39-7).
  S._ctCart=(S._ctCart||[]).filter(l=>!cart.includes(l));S._ctDisc='';S._ctCard=S._ctHow='';S._ctCust='';S._ctCustId='';S._ctWallet='';
  _ctHeldNext(); // a locker fee held for another rider is the next sale
  S._ctBusy=true;renderCashier();
  try{await _ctBooked(b);} // the stock, the log, the locker lines named
  finally{S._ctBusy=false;}
  toast(t('cashReceiptRecorded'));
  renderCashier();
  if(S._mcvBack&&custId&&S._mcvBack.cid===custId)_mcvReturn(); // back to the member card the sale was opened from (2027-01-01)
}
// The session the till sells for: the one picked, else tonight's ride as Bookings opens on (the first open session in date order
// was often last week's), else the shop when there is no ride at all (2026-10-09).
function _ctCtxNow(){
  const ss=allSessions().filter(s=>s.status!=='deleted').sort(_sessOrder),c=S._ctSession;
  if(c===SHOP_CTX||(c&&ss.some(s=>s.id===c)))return c;
  if(!ss.length)return SHOP_CTX;
  const cur=_currentSessId();return(cur!=='all'&&ss.some(s=>s.id===cur))?cur:(ss.find(s=>!_sessPastDay(s)&&s.status==='open')||ss[0]).id;
}
// A receipt booked, as the till's Record books it and the Hand the keys sheet books a locker paid at the desk (staff round s10,
// item 10): the rows, a discount line, the wallet's part first (on the server's word), the card part as its metadata line,
// the account and the seller on the lines, stored through the outbox. o: {sess (undefined: the till's, _ctCtxNow), cust,
// custId, disc, wallet, card (the paid total after the wallet => its card part), busy (on/off while the wallet's call is out)}.
// null: refused, and said; nothing stored.
async function _ctBook(cart,o){
  if(_roNow()){_roRefusal();return null;} // a view-only Sales records nothing (the outbox would send it)
  const _ctx=o.sess===undefined?_ctCtxNow():o.sess,sessId=_ctx===SHOP_CTX?null:(_ctx||null); // a shop sale belongs to no ride
  let rid=uid(),at=new Date().toISOString();const cust=o.cust||null;
  const rows=cart.map(l=>({id:uid(),receipt_id:rid,session_id:sessId,customer_name:l.pay==='team'?null:cust,item_id:l.item_id||null,name:l.name,category:l.cat,qty:l.qty,price:l.price,pay:l.pay,team_name:l.team||null,created_at:at})); // MM Team lines belong to the team member, not a customer
  // Per-receipt discount as a negative 'paid' line (no schema change needed)
  const discSAR=o.disc||0;
  if(discSAR>0){
    const _ds=_ctDiscountSplit(cart,discSAR);
    const _dRow=(amt,pay)=>({id:uid(),receipt_id:rid,session_id:sessId,customer_name:cust,item_id:null,name:t('cashDiscount'),category:'__discount__',qty:1,price:-amt,pay,team_name:null,created_at:at});
    if(_ds.onPaid>0)rows.push(_dRow(_ds.onPaid,'paid'));
    if(_ds.onPending>0)rows.push(_dRow(_ds.onPending,'pending'));
    // A cart with nothing chargeable on it cannot carry a discount at all, so discSAR is
    // already 0 and there is no third case left to catch.
  }
  // Card/cash split as a qty-0 metadata line (never affects sales totals)
  const paidTotal=rows.filter(r=>r.pay==='paid').reduce((s,r)=>s+r.qty*r.price,0);
  // The wallet's part first, and only on the server's word: if it refuses, nothing is recorded yet and the sale stays on screen.
  let walTake=0,walRow=null;
  // A wallet call whose answer was lost may have taken the money (bug hunt 2026-11-11, app42-1): each tap made a new receipt id,
  // so the server's check for a retry never matched and the rider paid twice. The same sale tapped again goes with the same
  // receipt id and time, answered with what was taken; any other sale (another account or amount, or no wallet part) first
  // gives that receipt's part back (staff_wallet_unpay_sale; nothing to give back is fine).
  const walOn=!!o.wallet&&paidTotal>0,walAmt=Math.round(paidTotal*100)/100,payKey=walOn?[o.custId,sessId||'',walAmt].join('|'):'';
  if(walOn&&_isOffline()){toast(t('cwErrOffline'),'error');return null;}
  if(S._ctPayRid&&S._ctPayRid.key!==payKey&&!_isOffline()){
    if(o.busy)o.busy(true);
    let ur;try{ur=await _roFree(()=>sb.rpc('staff_wallet_unpay_sale',{p_receipt_id:S._ctPayRid.rid}));}catch(e){ur={error:e};}
    if(o.busy)o.busy(false);
    if(ur&&ur.error){if(walOn){toast(_cwSay(ur.error),'error');return null;}} // kept, and tried again at the next sale
    else{S._ctPayRid=null;_cwLoad(true).catch(()=>{});}
  }
  if(walOn){
    let first=false;
    if(S._ctPayRid&&S._ctPayRid.key===payKey){rid=S._ctPayRid.rid;at=S._ctPayRid.at;rows.forEach(r=>{r.receipt_id=rid;r.created_at=at;});}
    else{S._ctPayRid={rid,at,key:payKey};first=true;}
    if(o.busy)o.busy(true);
    let wr;try{wr=await _roFree(()=>sb.rpc('staff_wallet_pay_sale',{p_receipt_id:rid,p_customer:o.custId,p_session:sessId,p_amount:walAmt,p_name:cust,p_at:at,p_op:_opName()||null}));}catch(e){wr={error:e};}
    if(o.busy)o.busy(false);
    if(wr.error){
      // The first try refused by the server took nothing; any other failure may have taken it, and the receipt id is kept.
      if(first&&['perm','rule','dup','ref'].includes(_errKind(wr.error))&&S._ctPayRid&&S._ctPayRid.rid===rid)S._ctPayRid=null;
      if(!wr.error.said)wr.error.said=_rpcSay(wr.error);toast(_cwSay(wr.error),'error');_cwLoad(true).catch(()=>{});return null;
    }
    walTake=Number(wr.data&&wr.data.taken)||0;walRow=wr.data&&wr.data.row||null;
  }
  const cardSAR=o.card?o.card(paidTotal-walTake):0;
  if(cardSAR>0)rows.push({id:uid(),receipt_id:rid,session_id:sessId,customer_name:cust,item_id:null,name:t('cashCard'),category:'__cardmeta__',qty:0,price:cardSAR,pay:'paid',team_name:null,created_at:at});
  // Link the receipt to the chosen account (column optional; boot detect clears the flag if missing).
  // Not an MM Team line, which is the team member's, nor the card/cash line, which is no purchase: both
  // showed in the rider's purchases (2026-10-05).
  if(o.custId&&S.hasCsCust!==false)rows.forEach(r=>{if(r.pay!=='team'&&r.category!=='__cardmeta__')r.customer_id=o.custId;});
  // Who rang it up (2026-10-09): the operator on the device; the table stamps the signed-in account (sold_by).
  const _seller=(_opName()||'').slice(0,60);
  if(_seller&&S.hasCsSeller!==false)rows.forEach(r=>{r.sold_by_name=_seller;});
  // Queued for offline-safe sync. A row the device could not store reaches neither the server
  // nor a later flush, so it must not be reported as taken: the receipt stays on screen to be
  // re-entered once there is room.
  if(!_salesApply(rows,[])){
    if(walRow){try{await sb.rpc('staff_wallet_unpay_sale',{p_receipt_id:rid});}catch(_){}_cwLoad(true).catch(()=>{});} // nothing stored: the wallet's part goes back
    return null; // _lsSetCritical has already said why
  }
  if(walRow){S.cashSales=[...(S.cashSales||[]).filter(r=>r.id!==walRow.id),walRow];_cwLoad(true).catch(()=>{});}
  if(walOn)S._ctPayRid=null; // the receipt is booked: its wallet part is no longer waiting
  // The locker lines name their rentals (2026-11-10): told to the database once the receipt is booked, so a refund or a change
  // of the locker finds what was paid for it (staff_locker_paid). Every line, however it is marked: one rung up as Pending, On
  // the house or MM Team is rung up too, and left out it was asked for again as its key was given. Only a paid one counts as money.
  return{rid,rows,cust,n:cart.length,lk:cart.map((l,i)=>l&&l.lk&&rows[i]?{r:l.lk,l:rows[i].id,p:rows[i].pay,...(l.lkx?{x:1}:{})}:null).filter(Boolean)};
}
// After a receipt is booked: the stock of its items, its line in the log, its locker lines named to their rentals.
async function _ctBooked(b){
  await _addonStockBatch(b.rows,-1); // decrement stock for stocked items (summed per item — no concurrent-write race)
  logAction(_lgw(()=>`${t('cashierTitle')}: ${t('cashReceiptWord')} ×${b.n}${b.cust?` (${b.cust})`:''}`),{k:'sale',e:'receipt',id:b.rid,amt:_rcTotal(b.rows)});
  if(b.lk.length)_lkLinkSend(b.lk);
}
// Every change to a recorded receipt goes into the shared action log, like the sale itself: a
// receipt that can be voided, refunded or re-priced without a trace is money nobody can ask about.
// The customer is any line's: an MM Team line carries none, and a receipt's first line can be one (2026-10-07).
function _rcLog(what,rows,extra,kind,key){const cust=((rows||[]).find(r=>r&&r.customer_name)||{}).customer_name||'';const k=key||((rows||[])[0]&&(rows[0].receipt_id||rows[0].id))||null;logAction(_lgw(()=>`${t('cashierTitle')}: ${what} · ${t('cashReceiptWord')} ${_money(_rcTotal(rows),_NOISO)}${extra||''}${cust?` (${cust})`:''}`),{k:kind||'receipt',e:'receipt',id:k,amt:_rcTotal(rows)});}
// Voiding takes the receipt out of the takings (a refund keeps it), so it asks first - and why
// (2026-10-09): a reason is required, picked from the common ones or typed (_askMoneyReason).
async function _ctVoidReceipt(key){
  const rows=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key);if(!rows.length)return;
  const cust=(rows.find(r=>r.customer_name)||{}).customer_name||t('cashWalkup');
  const why=await _askMoneyReason('void',`${esc(cust)} · ${_money(_rcTotal(rows))}`);
  if(!why)return;
  const cur=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key);if(!cur.length)return;
  const v=await _salesVoid(key,cur,t('cashVoid'),why.v);
  if(!v){renderCashier();return;} // not stored: nothing voided, nothing restocked
  if(cur.some(r=>r.pay==='wallet'))_cwLoad(true).catch(()=>{}); // its wallet part came back
  _rcLog(t('cashVoid'),cur,` · ${why.txt}`,'void',key); // the void is stored: logged now, whatever the restock below does
  await _wsUnpay(key); // a workshop job paid with it is not paid any more
  await _addonStockBatch(v.restock,1); // what the server voided, refunded lines left out (_rcRestockOf)
  toast(t('cashVoidedToast'));renderCashier();
}
// Refund: keep the receipt in the ledger as an audit record (pay='refunded'), restock items
async function _ctRefundReceipt(key){
  const rows=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key&&r.pay!=='refunded'&&r.category!=='__cardmeta__');if(!rows.length)return;
  const why=await _askMoneyReason('refund',t('cashRefundConfirm'),isAdmin()&&_cwOk()&&(S.cashSales||[]).some(r=>(r.receipt_id||r.id)===key&&r.customer_id));
  if(!why)return;
  const all=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key);
  const v=why.toWallet?await _salesRefundWallet(key,all,why.v):await _salesRefund(key,all,t('cashRefund'),why.v);
  if(!v){renderCashier();return;} // not stored: not refunded, not restocked
  if(all.some(r=>r.pay==='wallet'))_cwLoad(true).catch(()=>{}); // its wallet part came back
  _rcLog(t('cashRefund'),all,` · ${why.txt}`,'refund',key); // the refund is stored: logged now, whatever the restock below does
  await _wsUnpay(key); // a workshop job paid with it is not paid any more
  await _addonStockBatch(v.restock,1); // what the server refunded (_rcRestockOf), summed per item
  toast(t('cashRefundedToast'));renderCashier();
}
function _ctReprint(key){const rows=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key);if(rows.length)_ctPrintReceipt(rows,(rows.find(r=>r.customer_name)||{}).customer_name,rows[0].created_at);} // the customer from any line (see _rcLog)
// How money taken after a receipt was rung up came in (bug hunt 2026-11-10, app39-3): Card or Cash, as the Cashier pop-up asks
// for a sale on a booking. The receipt's card line was sized when it was rung up, so money paid later read as drawer cash
// whichever way it came, and the drawer came up short at the close. Resolves 'card' | 'cash', or null when closed.
function _askPaidHow(amount){
  return new Promise(res=>{
    if(S._mnyRes){const r=S._mnyRes;S._mnyRes=null;r(null);}
    _mnyOpen(_mnyFrame('mny-ph-t',esc(t('cashMarkPaid')),`<div class="mny-sub">${_money(amount)}</div>`,
      `<button type="button" class="btn-secondary" data-on-click="${_on("_mnyClose")}">${t('cancelBtn')}</button>
       <button type="button" class="btn-primary mny-go" data-on-click="${_on("_paidHowGo","cash")}">${t('cashCash')}</button>
       <button type="button" class="btn-primary mny-go" data-on-click="${_on("_paidHowGo","card")}">${t('cashCard')}</button>`),'.mny-go');
    S._mnyRes=res;
  });
}
function _paidHowGo(k){const res=S._mnyRes;S._mnyRes=null;_mnyClose();if(res)res(k==='card'?'card':'cash');}
// Money a receipt took later by card onto its card line (app39-3): the line it has (qty 0, never a sale), raised, or a new one.
// Never a second: _salesCC reads one card line a receipt. ups / upds: the new rows and the changes _salesApply sends.
function _rcCardAdd(key,amt,ups,upds){
  amt=Math.round((Number(amt)||0)*100)/100;if(!(amt>0))return;
  const all=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key&&r.pay!=='refunded');
  const cm=all.find(r=>r.category==='__cardmeta__'&&r.pay!=='wallet');
  if(cm){upds.push({id:cm.id,cols:{price:Math.round(((Number(cm.price)||0)+amt)*100)/100}});return;}
  const b=all.find(r=>r.category!=='__cardmeta__');if(!b)return;
  const row={id:uid(),receipt_id:key,session_id:b.session_id??null,customer_name:(all.find(r=>r.customer_name)||{}).customer_name||null,item_id:null,name:t('cashCard'),category:'__cardmeta__',qty:0,price:amt,pay:'paid',team_name:null,created_at:b.created_at};
  if(b.sold_by_name&&S.hasCsSeller!==false)row.sold_by_name=b.sold_by_name;
  ups.push(row);
}
// Quick action: customer paid -> flip a receipt's pending lines to paid, asking how (card raises its card line)
async function _ctMarkReceiptPaid(key){
  const pend=()=>(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key&&r.pay==='pending');
  const amtOf=l=>Math.round(l.reduce((s,r)=>s+(Number(r.qty)||0)*(Number(r.price)||0),0)*100)/100;
  let rows=pend();
  if(!rows.length)return;
  let how='cash';
  if(amtOf(rows)>0){how=await _askPaidHow(amtOf(rows));if(!how)return;rows=pend();if(!rows.length)return;} // the receipt as it stands after the question
  const ups=[],upds=rows.map(r=>({id:r.id,cols:{pay:'paid'}}));
  if(how==='card')_rcCardAdd(key,amtOf(rows),ups,upds);
  // The one column that changes, as an update on a row still standing (2026-10-05): the whole row it
  // used to send carried voided_at / refunded_at as this device last saw them, undoing a void or
  // refund another desk made meanwhile.
  if(!_salesApply(ups,[],upds)){renderCashier();return;}
  _rcLog(t('cashMarkPaid'),rows,amtOf(rows)>0?` · ${t(how==='card'?'cashCard':'cashCash')}`:'','pay',key);
  toast(t('cashSavedToast'));renderCashier();
}
// Edit a recorded receipt: change each line's payment / amount / team member
function showReceiptEdit(key){
  if((S.cashSales||[]).some(r=>(r.receipt_id||r.id)===key&&r.category==='__cardmeta__'&&r.pay==='wallet')){toast(t('cwErrEdit'),'info');return;}
  const rows=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key&&r.category!=='__cardmeta__'&&r.category!=='__discount__');if(!rows.length)return;
  S._reKey=key;
  S._reEdit=rows.map(r=>({id:r.id,item_id:r.item_id,name:r.name,qty:r.qty,price:r.price,pay:r.pay,team_name:r.team_name||''}));
  renderReceiptEdit();
}

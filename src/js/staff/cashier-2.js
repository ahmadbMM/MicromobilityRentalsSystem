function _reSetSilent(i,k,v){const l=(S._reEdit||[])[i];if(l)l[k]=v;}
// On the house keeps the line's price (2026-10-05, _cashSet). A line rung up on the house before
// that holds 0: leaving On the house gives it the item's price back, as the sale forms do, rather
// than a Paid line for nothing.
function _reSet(i,k,v){
  const l=(S._reEdit||[])[i];if(!l)return;
  const was=l[k];l[k]=v;
  if(k==='pay'&&was==='house'&&v!=='house'&&!(parseFloat(l.price)>0)){const it=(S.inventory||[]).find(x=>x.id===l.item_id);if(it&&it.price!=null)l.price=it.price;}
  renderReceiptEdit();
}
// The team member is picked from the roster, with "+ Custom name", as every sale form does (full review 2026-12-22, app66-6).
async function _reTeamCustom(i){const n=_teamRosterAdd(await promptDialog({title:t('teamCustomPrompt')}));if(!n)return;_reSet(i,'team_name',n);}
async function saveReceiptEdit(){
  const lines=S._reEdit||[],key=S._reKey,upd=[];
  // the receipt's customer, off a line that is not an MM Team one (app39-6, below)
  const rcOf=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key&&r.pay!=='team'),rcName=(rcOf.find(r=>r.customer_name)||{}).customer_name||null,rcId=(rcOf.find(r=>r.customer_id)||{}).customer_id||null;
  for(const l of lines){
    let price=parseFloat(l.price);
    if(isNaN(price)||price<0){toast(t('cashAmtRequired'),'error');return;} // an emptied box is a slip, not "free": it used to save as 0
    price=Math.round(price*100)/100;
    // the roster's own spelling of the name (full review 2026-12-22, app66-6): 'ahmad ' beside 'Ahmad' split one member's totals
    const _tn=(l.team_name||'').trim(),_tl=_tn.toLowerCase(),team=l.pay==='team'?((teamNames().find(n=>n.trim().toLowerCase()===_tl)||_tn)||null):null;
    const row=(S.cashSales||[]).find(r=>r.id===l.id);if(!row)continue;
    // A line made a team line names who took it, as every sale form asks (bug hunt 2026-10-28). An old
    // nameless team line left as it was does not hold up the rest of the receipt.
    if(l.pay==='team'&&!team&&!(row.pay==='team'&&!row.team_name)){toast(t('teamChoose'),'error');return;}
    // Only the columns that changed, as an update (2026-10-05, see _ctMarkReceiptPaid).
    const cols={};
    if(l.pay!==row.pay)cols.pay=l.pay;
    if(price!==Number(row.price))cols.price=price;
    if(team!==(row.team_name||null))cols.team_name=team;
    // An MM Team line is the team member's, never the rider's (bug hunt 2026-11-10, app39-6): made one, it leaves the receipt's
    // customer, as the till records it (_ctRecord), where it showed in the rider's purchases; made a sale again, it takes them back.
    if(cols.pay==='team'){if(row.customer_name)cols.customer_name=null;if(row.customer_id&&S.hasCsCust!==false)cols.customer_id=null;}
    else if(cols.pay&&row.pay==='team'){if(rcName&&!row.customer_name)cols.customer_name=rcName;if(rcId&&!row.customer_id&&S.hasCsCust!==false)cols.customer_id=rcId;}
    if(Object.keys(cols).length)upd.push({id:row.id,cols,row});
  }
  // Money not taken: a line made On the house, or charged less, asks the operator's PIN, as a void
  // does (2026-10-05) - over the manager limit (Settings > Business) an approver's, as the same give-away rung up at the till
  // (kind 'house', _ctCartAdd) or a booking's price cut (kind 'price') asks. It asked only the operator's own, so a line rung up
  // Paid and then edited to On the house or a price of 1 got past the manager (bug hunt 2026-11-10, app39-2).
  if(upd.some(u=>(u.cols.pay==='house'&&u.row.pay!=='house')||(u.cols.price!==undefined&&u.cols.price<Number(u.row.price)))){
    const chg=p=>p==='paid'||p==='pending';let houseAmt=0,cutAmt=0;
    upd.forEach(u=>{
      if(!chg(u.row.pay))return; // a line that charged nothing gives nothing more away
      const q=Number(u.row.qty)||0,was=Number(u.row.price)||0,np=u.cols.pay!==undefined?u.cols.pay:u.row.pay,pr=u.cols.price!==undefined?u.cols.price:was;
      if(np==='house')houseAmt+=q*was;else if(chg(np)&&pr<was)cutAmt+=q*(was-pr);
    });
    const asks=[{kind:'house',note:true,amount:Math.round(houseAmt*100)/100},{kind:'price',amount:Math.round(cutAmt*100)/100}].filter(o=>o.amount>0);
    if(!await _pinApprove(t('receiptEditTitle'),asks.find(_mgrNeeded)||asks[0]))return;
  }
  const before=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key&&r.pay!=='refunded');
  const after=before.map(r=>{const u=upd.find(x=>x.id===r.id);return u?{...r,...u.cols}:r;});
  // The receipt's discount was sized from what was chargeable when it was rung up, and it is not
  // on the form. Left alone, making a line free or a team member's drove the receipt negative (a
  // 50 gel with 10 off, made on-the-house, read -10 and took 10 off Collected). Keep the amount,
  // cap it at what is still chargeable, and book it against paid then pending the way the sale did.
  // Each amount goes on a discount row the receipt already has (its own payment first, then any
  // other), a new row only when it has too few, and a row left over is set to nothing. Never a
  // delete: deleting a sale row is for admins only, and a refused delete left both discounts on the
  // server while this device hid one (2026-10-05).
  const discRows=after.filter(r=>r.category==='__discount__'),ins=[];
  if(discRows.length){
    const goods=after.filter(r=>r.category!=='__discount__'&&r.category!=='__cardmeta__').map(r=>({qty:r.qty,price:r.price,pay:r.pay}));
    const had=Math.round(discRows.reduce((s,r)=>s-(Number(r.qty)||1)*(Number(r.price)||0),0)*100)/100;
    const cap=Math.min(Math.max(0,had),_ctChargeableTotal(goods));
    const ds=_ctDiscountSplit(goods,cap);
    const want={paid:ds.onPaid,pending:ds.onPending},pool=discRows.slice(),got={};
    const put=(r,cols)=>{const ch={};Object.keys(cols).forEach(k=>{if(String(r[k])!==String(cols[k]))ch[k]=cols[k];});if(Object.keys(ch).length)upd.push({id:r.id,cols:ch,row:r});};
    const mk=(qty,price,pay)=>{const s=discRows[0];ins.push({id:uid(),receipt_id:s.receipt_id||key,session_id:s.session_id,customer_name:s.customer_name||null,item_id:null,name:s.name||t('cashDiscount'),category:'__discount__',qty,price,pay,team_name:null,created_at:s.created_at,...(s.customer_id?{customer_id:s.customer_id}:{})});};
    ['paid','pending'].forEach(p=>{if(want[p]>0){const i=pool.findIndex(r=>r.pay===p);if(i>=0)got[p]=pool.splice(i,1)[0];}});
    ['paid','pending'].forEach(p=>{if(want[p]>0&&!got[p]&&pool.length)got[p]=pool.shift();});
    ['paid','pending'].forEach(p=>{
      if(!(want[p]>0))return;
      if(got[p]){put(got[p],{qty:1,price:-want[p],pay:p});return;}
      mk(1,-want[p],p);
    });
    // What the cap leaves over stays on a spare row at quantity 0 (bug hunt 2026-11-10, app39-5): every total multiplies by
    // the quantity, so it takes nothing off now, while `had` reads it back, so an edit that makes the lines chargeable again
    // gives the discount back. Zeroed, a mistaken edit and its correction lost it for good (100 with 10 off read 100).
    const spare=Math.round((Math.max(0,had)-cap)*100)/100;
    pool.forEach((r,i)=>put(r,spare>0&&i===0?{qty:0,price:-spare}:{qty:0,price:0}));
    if(spare>0&&!pool.length)mk(0,-spare,discRows[0].pay||'paid');
  }
  // Money taken now (a pending line made paid, say): how it came in, as Mark paid asks (app39-3), or a card payment read as
  // drawer cash. The paid total after the edit against before it; a card answer raises the receipt's card line.
  const paidOf=list=>list.reduce((s,r)=>s+(r.category!=='__cardmeta__'&&r.pay==='paid'?(Number(r.qty)||0)*(Number(r.price)||0):0),0);
  const gain=Math.round((paidOf(before.map(r=>upd.reduce((x,u)=>u.id===r.id?{...x,...u.cols}:x,r)).concat(ins))-paidOf(before))*100)/100;
  if(gain>0){const how=await _askPaidHow(gain);if(!how)return;if(how==='card')_rcCardAdd(key,gain,ins,upd);}
  if(!_salesApply(ins,[],upd.map(u=>({id:u.id,cols:u.cols})))){renderReceiptEdit();return;} // not stored: the form stays open with the changes
  const now=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key&&r.pay!=='refunded');
  if(before.some(b=>{const n=now.find(x=>x.id===b.id);return !n||n.pay!==b.pay||Number(n.price)!==Number(b.price)||(n.team_name||'')!==(b.team_name||'');})||now.length!==before.length)_rcLog(t('receiptEditTitle'),now,` (${_rcTotal(before)} → ${_rcTotal(now)})`,'edit',key);
  closeReceiptEdit();toast(t('cashSavedToast'));renderCashier();
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderReceiptEdit_1(event,el){if(event.target===el)closeReceiptEdit()}
function renderReceiptEdit(){
  const m=document.getElementById('receipt-edit-modal');if(!m)return;
  const lines=S._reEdit||[];
  const payOpts=[['paid',t('paidLabel')],['pending',t('pendingLabel')],['house',t('onTheHouseLabel')],['team',t('payTeam')]];
  m.style.display='flex';
  m.innerHTML=`<div class="modal-backdrop sl-z250" data-on-click="${_on("_on_renderReceiptEdit_1",_EV,_EL)}">
    <div class="modal-box sl-w460" role="dialog" aria-modal="true" aria-labelledby="dlgt-receiptEditTitle">
      <div class="sl-reh">
        <div class="modal-title sl-mb0" id="dlgt-receiptEditTitle">${t('receiptEditTitle')}</div>
        <button data-on-click="${_on("closeReceiptEdit")}" aria-label="${t('cancelBtn')}" class="sl-close0 x-close">&times;</button>
      </div>
      <div class="sl-relist">
        ${lines.map((l,i)=>`<div class="sl-rebox">
          <div class="sl-rehd">${_itemThumb(l.item_id,24)}<span class="sl-renm">${esc(l.name)}${Number(l.qty)>1?` ×${esc(l.qty)}`:''}</span></div>
          <div class="sl-rerow">
            <div class="sl-f1"><label class="sl-lbl">${t('cashAmtLabel')}</label><input aria-label="${esc(t('cashAmtLabel'))}" type="text" data-num inputmode="decimal" min="0" step="0.5" value="${esc(l.price)}" data-on-input="${_on("_reSetSilent",i,"price",_P("value"))}" ${l.pay==='house'?'disabled':''} class="sl-rin"></div>
            <div class="sl-f1"><label class="sl-lbl">${t('cashPayLabel')}</label><select aria-label="${esc(t('cashPayLabel'))}" data-on-change="${_on("_reSet",i,"pay",_P("value"))}" class="sl-rin">${payOpts.map(([v,lab])=>`<option value="${v}"${l.pay===v?' selected':''}>${lab}</option>`).join('')}</select></div>
          </div>
          ${l.pay==='team'?`<div class="sl-team">
            <select aria-label="${esc(t('payTeam'))}" data-on-change="${_on("_reSetSilent",i,"team_name",_P("value"))}" class="sl-rin sl-f1">${(l.team_name&&!teamNames().includes(l.team_name))?`<option value="${esc(l.team_name)}" selected>${esc(l.team_name)}</option>`:''}<option value=""${!l.team_name?' selected':''}>${t('teamChoose')}</option>${teamNames().map(n=>`<option value="${esc(n)}"${l.team_name===n?' selected':''}>${esc(n)}</option>`).join('')}</select>
            <button type="button" class="btn-secondary sl-nw0" data-on-click="${_on("_reTeamCustom",i)}">+ ${t('teamCustom')}</button>
          </div>`:''}
        </div>`).join('')}
      </div>
      <div class="modal-footer sl-refoot"><button class="btn-secondary" data-on-click="${_on("closeReceiptEdit")}">${t('cancelBtn')}</button><button class="btn-primary" data-on-click="${_on("saveReceiptEdit")}">${t('saveBtn')}</button></div>
    </div>
  </div>`;
}
// What a customer's copy of a receipt lists: not the card/cash line, nor a discount row the receipt
// no longer carries (an edit sets a spare one to nothing: saveReceiptEdit). A line on the house says
// so in place of an amount, and takes nothing from the total (2026-10-05).
function _rcShown(r){return !!r&&r.category!=='__cardmeta__'&&!(r.category==='__discount__'&&!(Number(r.qty)||0));}
// An MM Team line on the same receipt charged the customer nothing either: it said its price and put it in the customer's
// total, VAT and ZATCA QR (bug hunt 2026-12-09, app62-1).
function _rcCharge(r){return r&&r.pay==='team'?0:_lineCharge(r);}
function _rcLineAmt(r){return r.pay==='house'?t('onTheHouseLabel'):r.pay==='team'?t('payTeam'):_money(Math.round(_lineCharge(r)*100)/100,_NOISO);}
// A receipt's lines as text: what Share hands to the phone's share sheet and what Send on WhatsApp writes to its customer
// (word: its heading there, since the Arabic of cashReceiptWord says invoice).
function _rcpText(rows,word){
  const total=Math.round(rows.reduce((s,r)=>s+_rcCharge(r),0)*100)/100;
  const body=rows.map(r=>`${r.name}${Number(r.qty)>1?' x'+r.qty:''}: ${_rcLineAmt(r)}`).join('\n');
  return`MicroMobility ${word||t('cashReceiptWord')}\n${body}\n${t('repTotal')}: ${_money(total,_NOISO)}`;
}
async function _ctShareReceipt(key){
  const rows=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key&&_rcShown(r));if(!rows.length)return;
  const txt=_rcpText(rows);
  try{if(navigator.share){await navigator.share({title:'MicroMobility',text:txt});return;}}catch(e){return;}
  try{window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank');}catch(e){}
}
// Send on WhatsApp (2026-12-30): a customer who asks for their receipt gets its lines in their own chat, one tap from the
// receipt's ⋯. Share opens the phone's share sheet (or a chat staff must pick); this opens the chat of the account the
// receipt was rung up for, on the number its WhatsApp is on (_waNum). A receipt with no account, with no number, with
// nothing paid on it (all on the house), or with a line still pending or refunded has no such tile: Share is still there.
// Only the lines a customer's copy lists count (_rcShown): an edit can leave a spare discount row at nothing, still pending.
// Nothing is sent by the app, and no link to a receipt is made: the same lines as Share, in Arabic on an Arabic desk and in English on any other (as every one-tap WhatsApp to a rider,
// _waRiderMsg). The tap is recorded like every WhatsApp to a rider (_piiLog, _waLog: "WhatsApp: Receipt · name").
function _rcpAcct(lines){return((lines||[]).find(r=>r&&r.customer_id&&r.pay!=='team')||{}).customer_id||'';} // an MM Team line is the team member's
function _rcpWaNum(lines){
  const d=(lines||[]).filter(_rcShown);if(!d.some(r=>r.pay==='paid')||d.some(r=>r.pay==='pending'||r.pay==='refunded'))return'';
  const id=_rcpAcct(d),c=id?_custById(id):null;return c?_waDigits(_waNum(c)):'';
}
function _rcpWaSend(key){
  const rows=(S.cashSales||[]).filter(r=>(r.receipt_id||r.id)===key&&_rcShown(r)),ph=_rcpWaNum(rows);
  if(!rows.length||!ph)return;
  const cid=_rcpAcct(rows),was=S.lang;let txt='';
  try{S.lang=was==='ar'?'ar':'en';txt=_rcpText(rows,t('sendReceipt'));}finally{S.lang=was;}
  try{window.open('https://wa.me/'+ph+'?text='+encodeURIComponent(txt),'_blank','noopener');}catch(_){}
  _piiLog(cid,null,['phone'],'whatsapp'); // the number was used: recorded like a wa.me tap
  _waLog('https://wa.me/'+ph,{t:'sendReceipt',c:cid}); // and the shared log's WhatsApp line
}
// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
// The printed receipt as a simplified tax invoice (2026-10-09, M23): the seller's name, VAT number and
// address (Business settings 'biz': seller_name, vat_no, seller_addr, vat_pct; until they are set, the
// footer's number and address and 15%), the receipt's sequential number (receipt_numbers, given by the
// database when the receipt's first line was stored), who served, the VAT inside the total, and a
// ZATCA phase-1 QR code (TLV: seller, VAT number, time, total with VAT, VAT; base64).
// ACCOUNTANT: the layout, the wording and the QR content follow ZATCA's published phase-1 rules for a
// simplified invoice, but they must be confirmed with the company's accountant before these slips are
// relied on as tax invoices (phase 2 - e-invoicing through FATOORA - is not covered here).
function _zatcaTlv(vals){
  const enc=new TextEncoder(),bytes=[];
  vals.forEach((v,i)=>{const b=enc.encode(String(v==null?'':v)).slice(0,255);bytes.push(i+1,b.length,...b);});
  let bin='';bytes.forEach(x=>{bin+=String.fromCharCode(x);});
  return btoa(bin);
}
function _ctPrintReceipt(rows,cust,at){
  if(!rows||!rows.length)return;
  const all=rows;
  rows=rows.filter(_rcShown); // drop payment-split metadata (and a spare discount row) from the printed receipt
  if(!rows.length)return;
  const w=window.open('','_blank','width=380,height=760');if(!w){toast(t('repPopupBlocked'),'info');return;} // on the tap: the number and the QR are read after
  _rcWrite(w,rows,all,cust,at);
}
async function _rcWrite(w,rows,all,cust,at){
  const ar=_isRtl();
  const logoUrl=new URL('/logo.png?v=2',location.origin).href;
  const r2=n=>Math.round(n*100)/100;
  const total=r2(rows.reduce((s,r)=>s+_rcCharge(r),0));
  const sess=_sessDisp(rows[0].session_id);
  const key=rows[0].receipt_id||rows[0].id;
  const seller=String(_biz('seller_name','MicroMobility Co.')),vatNo=String(_biz('vat_no','312555068900003')),addr=String(_biz('seller_addr',t('footAddr')));
  const rate=Math.round(_vatRate()*10000)/100;
  const vat=r2(total*rate/(100+rate)),net=r2(total-vat);
  const soldBy=(all.find(r=>r&&r.sold_by_name)||{}).sold_by_name||'';
  let no=null;
  try{const r=await sb.from('receipt_numbers').select('no').eq('receipt_id',key).maybeSingle();if(r&&!r.error&&r.data&&r.data.no!=null)no=r.data.no;}catch(_){}
  let qr='';
  try{
    await _loadQrcode();
    const iso=new Date(at||Date.now()).toISOString().replace(/\.\d{3}Z$/,'Z');
    const cv=document.createElement('canvas');
    if(QR.paint(cv,_zatcaTlv([seller,vatNo,iso,total.toFixed(2),vat.toFixed(2)]),{size:150,margin:2}))qr=cv.toDataURL('image/png'); // a canvas, not an svg: Samsung's dark mode leaves it alone
  }catch(_){}
  if(w.closed)return;
  const body=rows.map(r=>`<tr><td>${esc(r.name)}</td><td class="rp-tc">${esc(r.qty)}</td><td class="rp-te">${esc(_rcLineAmt(r))}</td></tr>`).join('');
  const html=`<!DOCTYPE html><html lang="${S.lang}" dir="${ar?'rtl':'ltr'}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${t('cashReceiptWord')}</title><link href="/fonts/fonts.css" rel="stylesheet"><link href="${location.origin}/receipt.css?v=${RECEIPT_CSS_V}" rel="stylesheet"></head><body>
    <div class="mm-banner"><img src="${logoUrl}" alt="MicroMobility"><strong>${esc(seller)}</strong><span class="doc">${t('rcSimplified')}</span></div>
    <div class="mm-rule"></div>
    <div class="sub">${esc(addr)}<br>${t('rcVatNo')} <bdi>${esc(vatNo)}</bdi></div>
    <div class="rc-meta"><span>${t('rcNo')}</span><bdi>${no!=null?esc(String(no).padStart(6,'0')):'—'}</bdi></div>
    <div class="sub">${_fmtD(new Date(at||Date.now()),{timeZone:KSA_TZ})}${cust?`<br>${esc(cust)}`:''}${sess?`<br>${esc(dayLabel(sess.day))} ${esc(shortDate(sess.session_date||sess.id))}`:''}${soldBy?`<br>${t('rcSeller')}: <bdi>${esc(soldBy)}</bdi>`:''}</div>
    <table role="presentation"><tbody>${body}</tbody></table>
    <div class="rc-vat"><span>${t('rcSubtotal')}</span><bdi>${_money(net,_NOISO)}</bdi></div>
    <div class="rc-vat"><span>${t('rcVat').replace('{0}',rate)}</span><bdi>${_money(vat,_NOISO)}</bdi></div>
    <div class="tot"><span>${t('rcTotalIncl')}</span><span>${_money(total,_NOISO)}</span></div>
    ${qr?`<div class="rc-qr"><img src="${qr}" width="150" height="150" alt="${esc(t('rcQrAlt'))}"></div>`:''}
    <br><button class="rcpt-print rp-rbtn">${t('repPrintNow')}</button>
  </body></html>`;
  w.document.write(html);w.document.close();w.focus();try{w.document.querySelectorAll('.rcpt-print').forEach(b=>b.addEventListener('click',()=>w.print()));}catch(e){} // the receipt is its own document under the page's policy: its button is wired from here
  _printWhenReady(w,300); // once receipt.css, the fonts and the logo are in (no sooner than it always waited)
}
// Themed SVG clip-art for the Sales tiles (replaces product photos): detailed two-tone green illustrations on the dark card, chosen by product category so the type is easy to recognize.
function _salesArt(cat,h){
  h=h||62;const c=(cat||'').toLowerCase();const s=Math.round(h*.66);let a;
  if(/drink|beverage|water|juice|soda/.test(c)) // sports drink bottle with cap + label
    a=`<rect x="10.3" y="2.2" width="3.4" height="2.4" rx=".6" fill="rgba(var(--green-rgb),.4)" stroke="none"/><path d="M12 4.6c-2 0-3 1.4-3 3.4V20a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V8c0-2-1-3.4-3-3.4z" fill="rgba(var(--green-rgb),.13)"/><rect x="9" y="11.4" width="6" height="5" rx=".5" fill="rgba(var(--green-rgb),.26)" stroke="none"/><path d="M10.4 13.2h3.2M10.4 15h2.4" stroke-width="1"/>`;
  else if(/electrolyte|hydrat|salt|sachet|powder/.test(c)) // powder sachet with serrated top seal
    a=`<path d="M6.6 6l1-1 1 1 1-1 1 1 1-1 1 1 1-1 1 1 1-1 1 1v12.5a1.2 1.2 0 0 1-1.2 1.2H7.8a1.2 1.2 0 0 1-1.2-1.2V6z" fill="rgba(var(--green-rgb),.13)"/><path d="M6.6 9.6h10.8" stroke-width="1"/><path d="M9.2 13h5.6M9.6 15.4h4.8" stroke-width="1"/>`;
  else if(/gel/.test(c)) // energy gel pouch with tear notch
    a=`<path d="M9 4.4c2-1 4-1 6 0l-.4 2.4.4 12.6a1.6 1.6 0 0 1-1.6 1.6h-2.8A1.6 1.6 0 0 1 9 19.4l.4-12.6z" fill="rgba(var(--green-rgb),.13)"/><path d="M10.9 2.9l1.1 1.8 1.1-1.8" fill="rgba(var(--green-rgb),.3)"/><path d="M9.6 8.8h4.8" stroke-width="1"/><path d="M10.2 12h3.6" stroke-width="1"/>`;
  else if(/cookie|biscuit/.test(c)) // cookie with chocolate chips
    a=`<circle cx="12" cy="12" r="8.4" fill="rgba(var(--green-rgb),.13)"/><circle cx="9.3" cy="9.7" r="1.2" fill="rgba(var(--green-rgb),.55)" stroke="none"/><circle cx="14.4" cy="9.1" r="1" fill="rgba(var(--green-rgb),.55)" stroke="none"/><circle cx="12.3" cy="13.9" r="1.2" fill="rgba(var(--green-rgb),.55)" stroke="none"/><circle cx="15.5" cy="13.6" r=".85" fill="rgba(var(--green-rgb),.55)" stroke="none"/><circle cx="9.5" cy="14.6" r=".85" fill="rgba(var(--green-rgb),.55)" stroke="none"/>`;
  else if(/gumm|candy|jelly|sweet/.test(c)) // gummy bear
    a=`<circle cx="12" cy="7.8" r="3.1" fill="rgba(var(--green-rgb),.15)"/><circle cx="9.6" cy="5.9" r="1.1" fill="rgba(var(--green-rgb),.15)"/><circle cx="14.4" cy="5.9" r="1.1" fill="rgba(var(--green-rgb),.15)"/><path d="M8.6 12.4c0-1.1 1.5-1.6 3.4-1.6s3.4.5 3.4 1.6v4.8c0 1.5-1 2.4-2 2.4-.6 0-1.1-.3-1.4-.8-.3.5-.8.8-1.4.8-1 0-2-.9-2-2.4z" fill="rgba(var(--green-rgb),.15)"/><circle cx="8.7" cy="13" r="1.1" fill="rgba(var(--green-rgb),.15)"/><circle cx="15.3" cy="13" r="1.1" fill="rgba(var(--green-rgb),.15)"/><circle cx="11" cy="7.8" r=".55" fill="var(--green)" stroke="none"/><circle cx="13" cy="7.8" r=".55" fill="var(--green)" stroke="none"/>`;
  else if(/muffin|cupcake|cake/.test(c)) // muffin: fluted paper case + domed top
    a=`<path d="M7 12.4c-1 0-1.7-.9-1.4-1.9A6.6 6.6 0 0 1 12 6a6.6 6.6 0 0 1 6.4 4.5c.3 1-.4 1.9-1.4 1.9z" fill="rgba(var(--green-rgb),.13)"/><path d="M6.7 12.4h10.6l-1.1 6.3a1.2 1.2 0 0 1-1.2 1H9a1.2 1.2 0 0 1-1.2-1z" fill="rgba(var(--green-rgb),.13)"/><path d="M9.6 12.6l-.5 6.8M12 12.6v6.8M14.4 12.6l.5 6.8" stroke-width="1"/>`;
  else if(/bar|protein|snack|energy/.test(c)) // protein bar in a crimped wrapper
    a=`<path d="M3.4 9.6l1.6-1.1 1.6 1.1h10.8l1.6-1.1 1.6 1.1v4.8l-1.6 1.1-1.6-1.1H6.6l-1.6 1.1-1.6-1.1z" fill="rgba(var(--green-rgb),.13)"/><path d="M8.4 9.9v4.2M12 9.9v4.2M15.6 9.9v4.2" stroke-width="1"/>`;
  else if(/supplement|vitamin|capsule|pill|amino/.test(c)) // supplement bottle with a + mark
    a=`<rect x="9.2" y="2.4" width="5.6" height="2.6" rx=".7" fill="rgba(var(--green-rgb),.38)" stroke="none"/><rect x="7.6" y="5" width="8.8" height="16" rx="2" fill="rgba(var(--green-rgb),.13)"/><rect x="9.3" y="10.4" width="5.4" height="6.6" rx=".6" fill="rgba(var(--green-rgb),.24)" stroke="none"/><path d="M12 11.8v3.8M10.1 13.7h3.8" stroke-width="1.2"/>`;
  else if(/helmet|خوذ/.test(c)) // aero bike helmet: domed shell with vents, brim + front visor
    a=`<path d="M3.6 13.4a8.4 8.4 0 0 1 16.8 0z" fill="rgba(var(--green-rgb),.13)"/><path d="M8.1 13c-.1-1.9.4-3.7 1.4-5.3M11.8 13.1c-.2-2 .1-3.9.8-5.6M15.4 13c.4-1.8 0-3.6-.9-5.2" stroke-width="1.3"/><path d="M2.8 13.4h18.4a1.8 1.8 0 0 1-1.8 1.8H14l-1.9 2.6a1 1 0 0 1-1.6-.1L9 15.2H4.6a1.8 1.8 0 0 1-1.8-1.8z" fill="rgba(var(--green-rgb),.24)"/>`;
  else if(/equipment|bicycle|cycling/.test(c)) // bicycle: the Equipment (cycling gear) department
    a=`<circle cx="6" cy="16.5" r="3.4" fill="rgba(var(--green-rgb),.1)"/><circle cx="18" cy="16.5" r="3.4" fill="rgba(var(--green-rgb),.1)"/><path d="M6 16.5h5.4l-2.2-8.2M9.2 8.3l6.4.3M11.4 16.5l4.2-7.9M15.6 8.6L18 16.5"/><path d="M8.1 8.1h2.2M15 8.6l1.9-1.3" stroke-width="1.3"/><circle cx="11.4" cy="16.5" r=".8" fill="var(--green)" stroke="none"/>`;
  else if(/nutrition/.test(c)) // shaker bottle: the Supplements & Beverages department
    a=`<rect x="8.1" y="4.6" width="7.8" height="3.2" rx="1" fill="rgba(var(--green-rgb),.34)" stroke="none"/><path d="M8.1 7.8h7.8v10.4a2.4 2.4 0 0 1-2.4 2.4h-3a2.4 2.4 0 0 1-2.4-2.4z" fill="rgba(var(--green-rgb),.12)"/><rect x="8.1" y="4.6" width="7.8" height="3.2" rx="1"/><path d="M9.5 11.5h5M9.5 13.9h5M9.5 16.3h5" stroke-width="1"/>`;
  else // generic 3D package
    a=`<path d="M12 2.7l8.4 4.2-8.4 4.2-8.4-4.2z" fill="rgba(var(--green-rgb),.3)"/><path d="M3.6 6.9v10.4l8.4 4.2V11.1z" fill="rgba(var(--green-rgb),.14)"/><path d="M20.4 6.9v10.4l-8.4 4.2V11.1z" fill="rgba(var(--green-rgb),.07)"/>`;
  return`<div class="sl-art"${h!==62?` data-cssv="${_cssv({'--sl-art-h':h+'px'})}"`:''}><svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="var(--green)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${a}</svg></div>`;
}

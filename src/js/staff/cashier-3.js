// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderCashier_1(event,el){_ctSet('_ctPickCat',el.dataset.cat)}
function _on_renderCashier_2(event,el){_ctSet('_ctPickCat',el.dataset.cat)}
function _on_renderCashier_3(event,el){if(event.key==='Enter'||event.key===' '){event.preventDefault();_outboxRetryOrClear();}}
function _on_renderCashier_4(event,el){S._ctCust=el.value;S._ctCustId='';_ctCustSuggest()}
function _on_renderCashier_5(event,el){setTimeout(_ctCustSugClose,200)}
function _on_renderCashier_6(event,el){if(event.key==='Escape'&&_ctCustSugClose())event.stopPropagation()}
function _on_renderCashier_7(event,el){S._ctCustId='';S._ctCust='';renderCashier()}
function _on_renderCashier_8(event,el){S._ctName=el.value}
function _on_renderCashier_9(event,el){S._ctQty=el.value}
function _on_renderCashier_10(event,el){S._ctAmt=el.value}
function _on_renderCashier_11(event,el){S._ctTeam=el.value}
function _on_renderCashier_12(event,el){S._ctDisc=el.value;_ctPreview()}
function _on_renderCashier_13(event,el){S._ctDiscPct=!S._ctDiscPct;renderCashier()}
function _on_renderCashier_14(event,el){S._ctCard=el.value;_ctPreview()}
function _on_renderCashier_15(event,el){S._ctCardPct=!S._ctCardPct;renderCashier()}
// Find an item by typing (the owner, 2026-12-30): the box above the picker leaves the matching items, those that start with what
// was typed first; Enter adds the first of them. Only the picker is drawn again, so the box keeps its caret and a phone its keyboard.
let _ctFindDraw=null;
function _ctFindIn(event,el){S._ctQ=el.value;if(_ctFindDraw)_ctFindDraw();}
function _ctFindHits(items){
  const q=_dkXF(S._ctQ).trim();if(!q)return[];
  const at=it=>{const n=_dkXF(it.name);return n.startsWith(q)?0:n.split(/\s+/).some(w=>w.startsWith(q))?1:n.includes(q)?2:_dkXF(_invCatLabel(it.category||'Other')).startsWith(q)?3:9;};
  return items.map(it=>[at(it),it]).filter(x=>x[0]<9).sort((a,b)=>a[0]-b[0]).map(x=>x[1]); // a stable sort: the best sellers stay first
}
function _ctFindKey(event,el){
  if(event.key==='Escape'&&S._ctQ){event.stopPropagation();S._ctQ=el.value='';if(_ctFindDraw)_ctFindDraw();return;}
  if(event.key!=='Enter'||event.isComposing)return;
  event.preventDefault();
  const cnt=_itemSalesCount(),hit=_ctFindHits((S.inventory||[]).slice().sort((a,b)=>((cnt[b.id]||0)-(cnt[a.id]||0))||(a.name||'').localeCompare(b.name||'')))[0];
  if(!hit)return;
  S._ctQ='';_ctTile(hit.id);
}
function renderCashier(){
  const el=document.getElementById('tab-cashier');if(!el)return;
  if(!S.dataLoaded){el.innerHTML=skeletonList(5);return;}
  const sessions=allSessions().filter(s=>s.status!=='deleted').sort(_sessOrder);
  // No ride at all is no longer a dead end (2026-10-09): the shop context sells without a session.
  // Tonight's ride, as Bookings opens on. The first open session in date order was often last
  // week's (nothing closes a night) or next week's (tonight full), and every sale, the close-out
  // and the drawer count went there.
  S._ctSession=_ctCtxNow();
  const sessId=S._ctSession,shop=sessId===SHOP_CTX;
  const lines=shop?_shopLines():_cashSessionLines(sessId);
  const tot=_salesTotals(lines);
  const cc=shop?_salesCC(_shopSales()):_cashCardCash(sessId);
  {const pu=_mnyPurch(lines);cc.card=Math.round((cc.card+pu.card)*100)/100;cc.cash=Math.round((cc.cash+pu.cash)*100)/100;} // booking-rung purchases, invisible to the receipt split: by the method the pop-up recorded, cash without one (S05-core5-08)
  const _salesCnt=_itemSalesCount();
  const invItems=(S.inventory||[]).slice().sort((a,b)=>((_salesCnt[b.id]||0)-(_salesCnt[a.id]||0))||(a.name||'').localeCompare(b.name||''));
  const lowItems=(S.inventory||[]).filter(it=>{const q=Number(it.qty)||0,lo=Number(it.low_threshold)||0;return q<=0||(lo>0&&q<=lo);});
  const isCustom=S._ctItem==='__custom__';
  const ar=_isRtl();
  const cart=S._ctCart||[];
  const{paidNum:cartPaidNum,paidAfter:cartPaidAfter,after:cartAfterDisc,wallet:cartWalSAR,card:cartCardSAR,cash:cartCashSAR}=_ctCartTotals(cart); // the same figures _ctPreview shows and _ctRecord books
  const cartHow=_ctHowNow(),cartHowOn=cartPaidAfter-cartWalSAR>0; // Card or Cash is asked while money is taken at the desk
  // Category-first item picker for Sales: pick a category, then see the items inside it
  const _ctItemBtn=it=>{const sel=S._ctItem===it.id;const q=Number(it.qty)||0,lo=Number(it.low_threshold)||0;const lowB=(q<=0||(lo>0&&q<=lo));return`<button type="button" data-on-click="${_on("_ctTile",it.id)}" title="${esc(it.name)}" class="sl-tile${sel?' sl-tile-on':''}">${lowB?`<span title="${q<=0?t('invOutStock'):t('invLowStock')}" class="sl-stock ${ar?'sl-stock-l':'sl-stock-r'} ${q<=0?'sl-stock-out':'sl-stock-low'}">${q}</span>`:''}${it.photo?`<img loading="lazy" decoding="async" src="${esc(it.photo)}" alt="" class="sl-tile-img">`:`<div class="sl-tile-ph">${esc(_invCatLabel(it.category))}</div>`}<div class="sl-tile-b"><div class="sl-tile-nm">${esc(it.name)}</div><div class="sl-tile-pr">${_priceLabel(it.price)||'—'}</div></div></button>`;};
  const _ctCustomBtn=`<button type="button" data-on-click="${_on("_ctSet","_ctItem","__custom__")}" class="sl-cust${isCustom?' sl-cust-on':''}"><span class="sl-plus">+</span><span class="sl-cust-lb">${t('cashCustomOpt')}</span></button>`;
  const _ctGrid=inner=>`<div class="sl-grid">${inner}</div>`;
  const _ctCats=[...new Set(invItems.map(it=>it.category||'Other'))].sort((a,b)=>_invCatLabel(a).localeCompare(_invCatLabel(b)));
  let _ctItemPicker;
  const _qWas=document.activeElement&&document.activeElement.id==='ct-find'?document.activeElement.selectionStart:-1;
  // A tappable card in the picker: a leaf category, a sub-category, or a parent group. artCat drives the _salesArt icon.
  const _ctCatCard=(dataKey,artCat,label,n)=>`<button type="button" data-cat="${esc(dataKey)}" data-on-click="${_on("_on_renderCashier_1",_EV,_EL)}" class="sl-card">${_salesArt(artCat)}<div class="sl-tile-b"><div class="sl-tile-nm">${esc(label)}</div><div class="sl-tile-n">${_tn('stoItemsN',n)}</div></div></button>`;
  // Back button: a clip-art back-arrow (with shaft) + "Back", pinned to the start (left in EN,
  // right in AR — the arrow flips). Shown at every drill-in level of the item picker. The
  // destination stays as a tooltip so context isn't lost.
  const _ctBack=(target,label)=>`<div class="sl-mb8"><button type="button" data-on-click="${_on("_ctSet","_ctPickCat",target)}" title="${esc(label)}" aria-label="${t('regBackBtn')}" class="sl-back"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" class="sl-back-ic${ar?' sl-flip':''}"><path d="M19 12H5M11 18l-6-6 6-6" stroke="currentColor" stroke-width="1.76" stroke-linecap="round" stroke-linejoin="round"/></svg>${t('regBackBtn')}</button></div>`;
  // Sectioned flat layout (the "All items" style): category headers with the items inline,
  // same top-seller ordering everywhere - no per-category buttons to drill through.
  const _flatGrid=inner=>`<div class="sl-flat">${inner}</div>`;
  const _ctSections=cats=>cats.map(cat=>{
    const its=invItems.filter(it=>(it.category||'Other')===cat);
    if(!its.length)return'';
    return`<div class="sl-mb12"><div class="sl-sec-h">${esc(_invCatLabel(cat))}</div>${_flatGrid(its.map(_ctItemBtn).join(''))}</div>`;
  }).join('');
  if(S._ctPickCat==='__all__'){
    _ctItemPicker=`${_ctBack('',t('cashAllItems'))}<div class="sl-scroll">${_ctSections(_ctCats)}${_flatGrid(_ctCustomBtn)}</div>`;
  }else if(S._ctPickCat==='__sec__supp'||S._ctPickCat==='__sec__equip'){
    // A department (Supplements & Beverages / Equipment): its items laid out exactly like
    // All items (protein snacks included) - sections, not category cards.
    const isSup=S._ctPickCat==='__sec__supp';
    _ctItemPicker=`${_ctBack('',isSup?t('invSecSupplements'):t('invSecEquipment'))}<div class="sl-scroll">${_ctSections(_ctCats.filter(c=>_isSuppCat(c)===isSup))}${_flatGrid(_ctCustomBtn)}</div>`;
  }else if(S._ctPickCat.slice(0,7)==='__grp__'){
    // A parent group (e.g. Protein Snacks): show its sub-category cards; drilling one shows its items.
    const g=S._ctPickCat.slice(7);
    const _cards=_ctCats.filter(c=>_catGroup(c)===g).map(c=>_ctCatCard(c,c,_invCatLabel(c),invItems.filter(it=>(it.category||'Other')===c).length)).join('');
    _ctItemPicker=`${_ctBack(_isSuppCat(g)?'__sec__supp':'__sec__equip',_invCatLabel(g))}${_ctGrid(_cards)}`;
  }else if(S._ctPickCat){
    // A leaf / sub category: show its items. Back returns to the parent group, else its department.
    const parent=_catParent(S._ctPickCat);
    const back=parent?'__grp__'+parent:(_isSuppCat(S._ctPickCat)?'__sec__supp':'__sec__equip');
    const _catItems=invItems.filter(it=>(it.category||'Other')===S._ctPickCat);
    _ctItemPicker=`${_ctBack(back,_invCatLabel(S._ctPickCat))}${_ctGrid(_catItems.map(_ctItemBtn).join('')+_ctCustomBtn)}`;
  }else{
    // Top level: All items, then the two departments as tappable cards (drill in like Protein Snacks).
    const suppN=invItems.filter(it=>_isSuppCat(it.category||'Other')).length,equipN=invItems.length-suppN;
    const _allCard=invItems.length?`<button type="button" data-cat="__all__" data-on-click="${_on("_on_renderCashier_2",_EV,_EL)}" class="sl-card"><div class="sl-all-art">★</div><div class="sl-tile-b"><div class="sl-all-nm">${t('cashAllItems')}</div><div class="sl-tile-n">${_tn('stoItemsN',invItems.length)}</div></div></button>`:'';
    const _suppCard=suppN?_ctCatCard('__sec__supp','nutrition',t('invSecSupplements'),suppN):'';
    const _equipCard=equipN?_ctCatCard('__sec__equip','equipment',t('invSecEquipment'),equipN):'';
    _ctItemPicker=_ctGrid(_allCard+_suppCard+_equipCard+_ctCustomBtn);
  }
  const _ctFound=()=>{const h=_ctFindHits(invItems);return h.length?`<div class="sl-scroll">${_flatGrid(h.map(_ctItemBtn).join(''))}</div>`:_emptyState(t('tcFindNone'),{cls:'sl-p24'});};
  _ctFindDraw=()=>{const p=document.getElementById('ct-pick');if(p)p.innerHTML=String(S._ctQ||'').trim()?_ctFound():_ctItemPicker;};
  const payBtn=(val,label)=>`<button data-on-click="${_on("_ctSet","_ctPay",val)}" class="sl-pay${S._ctPay===val?' sl-pay-on':''}">${label}</button>`;
  const sessOpts=`<option value="${SHOP_CTX}"${shop?' selected':''}>${t('tillShopCtx')}</option>`+sessions.map(s=>`<option value="${esc(s.id)}"${sessId===s.id?' selected':''}>${esc(_sessLabel(s))}${s.status&&s.status!=='open'?` (${_own(SESS_STATUS_KEY,s.status)?t(SESS_STATUS_KEY[s.status]):esc(s.status)})`:''}</option>`).join('');
  // Ledger: cashier-tab sales grouped into receipts (printable/voidable) + rental add-ons shown individually
  const csRows=shop?_shopSales():(S.cashSales||[]).filter(r=>r.session_id===sessId);
  const byR={};const rOrder=[];
  csRows.forEach(r=>{const k=r.receipt_id||r.id;if(!byR[k]){byR[k]={key:k,cust:r.customer_name,at:r.created_at,lines:[]};rOrder.push(k);}else if(!byR[k].cust&&r.customer_name)byR[k].cust=r.customer_name;byR[k].lines.push(r);}); // the customer from any line: an MM Team line has none (see _rcLog)
  const receipts=rOrder.map(k=>byR[k]).sort((a,b)=>new Date(b.at||0)-new Date(a.at||0));
  const rentalLines=[];(shop?[]:(_qBySession().get(sessId)||[])).slice().forEach(e=>entryPurchases(e).forEach((p,i)=>rentalLines.push({...p,who:e.name,entryId:e.id,pidx:i})));
  const receiptCards=receipts.map(rc=>{
    const refunded=rc.lines.some(l=>l.pay==='refunded');
    const disp=rc.lines.filter(_rcShown);
    const cardMeta=rc.lines.find(l=>l.category==='__cardmeta__'&&l.pay!=='wallet'),walMeta=rc.lines.find(l=>l.category==='__cardmeta__'&&l.pay==='wallet');
    const cardAmt=cardMeta?Math.max(0,Number(cardMeta.price)||0):0,walAmt=walMeta?Math.max(0,Number(walMeta.price)||0):0;
    const rt=Math.round(disp.reduce((s,l)=>s+_lineCharge(l),0)*100)/100; // a line on the house shows its price, and takes nothing
    const paidNet=Math.round(disp.filter(l=>l.pay==='paid').reduce((s,l)=>s+(Number(l.qty)||0)*(Number(l.price)||0),0)*100)/100;
    const cardShown=Math.min(cardAmt,Math.max(0,paidNet-walAmt)),cashShown=Math.max(0,Math.round((paidNet-walAmt-cardShown)*100)/100);
    return`<div class="sl-rc${refunded?' sl-o60':''}">
      <div class="sl-rc-head">
        <div class="sl-f11m">${esc(rc.cust||t('cashWalkup'))}${rc.at?` · ${_fmtD(new Date(rc.at),{hour:'2-digit',minute:'2-digit',timeZone:KSA_TZ})}`:''}${refunded?` · <span class="sl-refd">${t('cashRefunded')}</span>`:''}</div>
        <div class="sl-rc-acts">${(()=>{
          // Print and ⋯ instead of six equal buttons (staff round s10): Edit, Share and Changes as tiles, Refund and Void at the
          // sheet's foot (_shTools); Mark paid stays in sight while a line is pending.
          const k=rc.key,mb=(fn,lbl,cls)=>`<button class="btn-sm btn-muted${cls?' '+cls:''}" data-on-click="${_on(fn,k)}">${lbl}</button>`;
          return _shTools('rc:'+k,{title:t('cashReceiptWord'),
            pri:!refunded&&disp.some(l=>l.pay==='pending')?`<button class="btn-sm btn-green" data-on-click="${_on("_ctMarkReceiptPaid",k)}">${t('cashMarkPaid')}</button>`:'',
            vis:refunded?'':mb('_ctReprint',t('repPrintNow')),
            grp:[['cashReceiptWord',(refunded?'':mb('showReceiptEdit',t('cashEditBtn'))+mb('_ctShareReceipt',t('cashShare'))+(_rcpWaNum(rc.lines)?mb('_rcpWaSend',t('rcpWaSend')):'')+mb('_ctRefundReceipt',t('cashRefund'),'sh-danger'))
              +mb('_ctVoidReceipt',t('cashVoid'),'sh-danger')+_auditBtn('cashier_sales',rc.lines.map(l=>l.id),t('cashReceiptWord'))]]});
        })()}
        </div>
      </div>
      ${disp.map(l=>`<div class="sl-rc-line">${_itemThumb(l.item_id,22)}<span class="sl-f1m0">${esc(l.name)}${Number(l.qty)>1?` <span class="sl-muted">×${esc(l.qty)}</span>`:''}${l.category==='__discount__'?'':` <span class="sl-muted">· ${_cashPayBadge(l.pay,l.team_name)}</span>`}</span><bdi class="sl-amt">${_money(Math.round((Number(l.qty)||0)*(Number(l.price)||0)*100)/100,_NOISO)}</bdi></div>`).join('')}
      <div class="sl-rc-tot"><span>${t('repTotal')}</span>${_money(rt)}</div>
      ${((cardAmt>0||walAmt>0)&&!refunded)?`<div class="sl-split">${walAmt>0?`<span>${t('cwTitle')} ${_money(walAmt)}</span>`:''}${cardAmt>0?`<span>${t('cashCard')} ${_money(cardShown)}</span>`:''}${cashShown>0||cardAmt>0?`<span>${t('cashCash')} ${_money(cashShown)}</span>`:''}</div>`:''}
    </div>`;}).join('');
  const rentalRows=rentalLines.map(p=>`<div class="sl-rent">
      ${_itemThumb(p.id,28)}<div class="sl-rent-b"><div class="sl-nm13">${esc(p.name)}${Number(p.qty)>1?` <span class="sl-muted">×${esc(p.qty)}</span>`:''}</div>
      <div class="sl-f11m">${esc(_invCatLabel(p.cat))} · ${_cashPayBadge(p.pay,p.team,p.method)} · ${esc(p.who)} <span class="sl-o65">(${t('cashRentalTag')})</span></div></div>
      <bdi class="sl-amt8">${_money(Math.round((Number(p.qty)||0)*(Number(p.price)||0)*100)/100,_NOISO)}</bdi>
      <div class="sl-acts6"><button class="btn-sm btn-muted" data-on-click="${_on("showCashierModal",p.entryId)}">${t('cashEditBtn')}</button><button class="btn-sm btn-muted" data-on-click="${_on("_rentalSaleDelete",p.entryId,Number(p.pidx))}">${t('cashVoid')}</button></div>
    </div>`).join('');
  const ledger=(receipts.length||rentalLines.length)?`${receiptCards}${rentalRows}`:_emptyState(t('cashNoSalesSession'),{cls:'sl-p24'});
  const catRows=tot.cats.map(c=>`<div class="sl-cat"><span class="sl-muted">${esc(_invCatLabel(c.cat))} <span class="sl-o60">×${c.qty}</span></span><span class="sl-b700">${_money(c.value)}</span></div>`).join('');
  el.innerHTML=`<div class="sl-wrap">
    <div class="sl-head">
      <div><h1 class="page-title">${t('cashierTitle')}</h1>
        ${_outboxCount()?`<div role="button" tabindex="0" data-on-click="${_on("_outboxRetryOrClear")}" data-on-keydown="${_on("_on_renderCashier_3",_EV,_EL)}" title="${t('cashPendingSync').replace('{0}',_outboxCount())}" class="sl-sync">↻ ${t('cashPendingSync').replace('{0}',_outboxCount())}</div>`:''}</div>
      <div class="sl-head-r">
        <label class="filter-sess"><span class="filter-field-lbl">${t('colSession')}</span>${_spk(`<select id="ct-sess-sel" aria-label="${esc(t('colSession'))}" data-on-change="${_on("_ctSet","_ctSession",_P("value"))}" class="filter-select sl-sess">${sessOpts}</select>`)}</label>
        ${shop||!(isAdmin()||_editOk('cashier'))?'':`<button class="btn-secondary sl-nowrap" data-on-click="${_on("printCloseout")}">${t('closeoutBtn')}</button>`}
        <button class="btn-secondary sl-nowrap" data-on-click="${_on("recordDrawerCount")}">${t('tillBtn')}</button>
      </div>
    </div>
    ${lowItems.length?`<div class="sl-low">${_tn('invLowAlert',lowItems.length)}</div>`:''}
    <div class="cashier-grid sl-cgrid">
      <div class="card sl-p16">
        <div class="sl-new-h">${t('cashNewSale')}</div>
        <div class="sl-col10">
          <div><label class="sl-lbl">${t('cashCustomerLabel')}</label>
            <div class="sl-rel">
              <input aria-label="${esc(t('cashCustomerLabel'))}" type="text" value="${esc(S._ctCust)}" data-on-input="${_on("_on_renderCashier_4",_EV,_EL)}" data-on-focus="${_on("_ctCustSuggest",true)}" data-on-blur="${_on("_on_renderCashier_5",_EV,_EL)}" data-on-keydown="${_on("_on_renderCashier_6",_EV,_EL)}" placeholder="${t('cashCustomerPh')}" class="sl-in" autocomplete="off">
              <div id="ct-cust-sug" class="sl-sug-host"></div>
            </div>
            ${S._ctCustId?`<div class="sl-linked">✓ ${t('cashAcctLinked')}<button data-on-click="${_on("_on_renderCashier_7",_EV,_EL)}" aria-label="${esc(t('cashUnlinkAria').replace('{0}',S._ctCust||''))}" class="sl-unlink"><span aria-hidden="true">×</span></button></div>${S._mcvBack&&S._mcvBack.cid===S._ctCustId?`<button type="button" class="btn-secondary mcv-bk" data-on-click="${_on('_mcvReturn')}">${esc(t('mcvBack'))}</button>`:''}`:''}</div>
          <div><label class="sl-lbl">${t('invItemName')}</label>
            <input id="ct-find" type="search" class="sl-in sl-find" value="${esc(S._ctQ||'')}" placeholder="${esc(t('tcFindPh'))}" aria-label="${esc(t('tcFindPh'))}" autocomplete="off" enterkeyhint="done" data-on-input="${_on('_ctFindIn',_EV,_EL)}" data-on-keydown="${_on('_ctFindKey',_EV,_EL)}">
            <div id="ct-pick">${String(S._ctQ||'').trim()?_ctFound():_ctItemPicker}</div>
          </div>
          ${isCustom?`<div><label class="sl-lbl">${t('cashNameLabel')}</label><input aria-label="${esc(t('cashNameLabel'))}" type="text" value="${esc(S._ctName)}" data-on-input="${_on("_on_renderCashier_8",_EV,_EL)}" class="sl-in"></div>
          <div><label class="sl-lbl">${t('invCategory')}</label><select aria-label="${esc(t('invCategory'))}" data-on-change="${_on("_ctSet","_ctCat",_P("value"))}" class="sl-in">${INV_CATS.map(c=>`<option value="${esc(c)}"${S._ctCat===c?' selected':''}>${esc(_invCatLabel(c))}</option>`).join('')}</select></div>`:''}
          <div class="sl-row9">
            <div class="sl-f1"><label class="sl-lbl">${t('cashQtyLabel')}</label>
              <div class="sl-qty">
                <button type="button" data-on-click="${_on("_ctQtyStep",-1)}" aria-label="${esc(t('qtyLess'))}" class="sl-step">−</button>
                <input aria-label="${esc(t('cashQtyLabel'))}" type="text" data-num inputmode="numeric" min="1" value="${esc(S._ctQty)}" data-on-input="${_on("_on_renderCashier_9",_EV,_EL)}" class="sl-in sl-tac">
                <button type="button" data-on-click="${_on("_ctQtyStep",1)}" aria-label="${esc(t('qtyMore'))}" class="sl-step sl-step-up">+</button>
              </div></div>
            <div class="sl-f2"><label class="sl-lbl">${t('cashAmtLabel')}</label><input aria-label="${esc(t('cashAmtLabel'))}" type="text" data-num inputmode="decimal" min="0" step="0.5" value="${esc(S._ctAmt)}" data-on-input="${_on("_on_renderCashier_10",_EV,_EL)}" placeholder="0" class="sl-in"></div>
          </div>
          <div><label class="sl-lbl">${t('cashPayLabel')}</label>
            <div class="sl-pays">${payBtn('paid',t('paidLabel'))}${payBtn('pending',t('pendingLabel'))}${payBtn('house',t('onTheHouseLabel'))}${payBtn('team',t('payTeam'))}</div>
            ${S._ctPay==='team'?`<div class="sl-team">
              <select aria-label="${esc(t('cashPayLabel'))}" data-on-change="${_on("_on_renderCashier_11",_EV,_EL)}" class="sl-in sl-f1">${(S._ctTeam&&!teamNames().includes(S._ctTeam))?`<option value="${esc(S._ctTeam)}" selected>${esc(S._ctTeam)}</option>`:''}<option value=""${!S._ctTeam?' selected':''}>${t('teamChoose')}</option>${teamNames().map(n=>`<option value="${esc(n)}"${S._ctTeam===n?' selected':''}>${esc(n)}</option>`).join('')}</select>
              <button type="button" class="btn-secondary sl-nw0" data-on-click="${_on("_ctTeamCustom")}">+ ${t('teamCustom')}</button>
              <button type="button" class="btn-secondary sl-pencil" data-on-click="${_on("showTeamManager")}" aria-label="${t('teamManage')}" title="${t('teamManage')}">${ICON_PENCIL}</button>
            </div>`:''}
          </div>
          <button class="btn-secondary sl-full2" data-on-click="${_on("_ctCartAdd")}">+ ${t('cashAddItemBtn')}</button>
          ${cart.length?`<div class="sl-cart">
            <div class="sl-lbl sl-mb5">${t('cashCartTitle')}</div>
            ${cart.map((l,i)=>`<div class="sl-cl">
              ${_itemThumb(l.item_id,24)}<div class="sl-f1m0"><span class="sl-b700">${esc(l.name)}</span>${l.qty>1?` <span class="sl-muted">×${esc(l.qty)}</span>`:''} <span class="sl-muted">· ${_cashPayBadge(l.pay,l.team)}</span></div>
              <bdi class="sl-amt">${_money(Math.round(l.qty*l.price*100)/100,_NOISO)}</bdi>
              <button data-on-click="${_on("_ctCartRemove",i)}" aria-label="${t('cashVoid')}" class="sl-x16">&times;</button>
            </div>`).join('')}
            <div class="sl-disc">
              <label class="sl-lbl sl-f1">${t('cashDiscount')}</label>
              <input aria-label="${esc(t('cashDiscount'))}" type="text" data-num inputmode="decimal" min="0" step="0.5" value="${esc(S._ctDisc)}" data-on-input="${_on("_on_renderCashier_12",_EV,_EL)}" placeholder="0" class="sl-in sl-w88">
              <button type="button" data-on-click="${_on("_on_renderCashier_13",_EV,_EL)}" class="sl-tgl">${S._ctDiscPct?'%':'SAR'}</button>
            </div>
            ${cartPaidNum>0&&S._ctCustId&&_cwOk()&&_cwBal(S._ctCustId)>0?`<label class="web-switch sl-wal"><input type="checkbox" class="web-toggle" role="switch"${_ctWalletOn()?' checked':''} data-on-change="${_on("_ctWalletSet",_P("checked"))}"><span>${t('cwTitle')} · ${_money(_cwBal(S._ctCustId))}</span></label>`:''}
            ${cartHowOn&&cartHow==='split'?`<div class="sl-card7">
              <label class="sl-lbl sl-f1">${t('cashSplitLabel')}</label>
              <input aria-label="${esc(t('cashSplitLabel'))}" type="text" data-num inputmode="decimal" min="0" step="0.5" value="${esc(S._ctCard)}" data-on-input="${_on("_on_renderCashier_14",_EV,_EL)}" placeholder="0" class="sl-in sl-w88">
              <button type="button" data-on-click="${_on("_on_renderCashier_15",_EV,_EL)}" class="sl-tgl">${S._ctCardPct?'%':'SAR'}</button>
            </div>`:''}
            <div class="mm-cart-foot">
            ${cartHowOn?`<div class="sl-hows" role="group" aria-label="${esc(t('tcHowPick'))}">${['card','cash'].map(h=>`<button type="button" id="ct-how-${h}" class="sl-pay sl-how${cartHow===h?' sl-pay-on':''}" aria-pressed="${cartHow===h}" data-on-click="${_on('_ctHowSet',h)}">${t(h==='card'?'cashCard':'cashCash')}</button>`).join('')}</div>${S._ctHowErr&&!cartHow?`<div class="sl-howerr" role="alert">${esc(t('tcHowPick'))}</div>`:''}`:''}
            <div class="sl-grand"><span>${t('repTotal')}</span><bdi id="ct-grand" class="sl-green">${_money(cartAfterDisc,_NOISO)}</bdi></div>
            <div id="ct-split" class="sl-split">${_ctSplitHtml(cartWalSAR,cartCardSAR,cartCashSAR)}</div>
            ${cartHowOn?`<button type="button" id="ct-how-split" class="btn-sm btn-muted sl-howsplit" aria-pressed="${cartHow==='split'}" data-on-click="${_on('_ctHowSet','split')}">${esc(t('tcHowSplit'))}</button>`:''}
            <button class="btn-primary sl-full10" data-on-click="${_on("_ctRecord")}">${t('cashRecordReceiptBtn')}</button>
            </div>
          </div>`:''}
        </div>
      </div>
      <div class="card sl-p16">
        <div class="sl-kpis">
          <div><div class="sl-kpi">${_money(tot.value)}</div><div class="sl-lbl">${t('cashValue')}</div></div>
          <div><div class="sl-kpi sl-green">${_money(tot.collected)}</div><div class="sl-lbl">${t('printCollected')}</div></div>
          <div><div class="sl-kpi sl-orange">${_money(tot.pending)}</div><div class="sl-lbl">${t('printPending')}</div></div>
        </div>
        ${(cc.card>0||cc.cash>0)?`<div class="sl-cc"><span>${t('cashCard')}: <bdi class="sl-blue">${_money(cc.card,_NOISO)}</bdi></span><span>${t('cashCash')}: <bdi class="sl-green">${_money(cc.cash,_NOISO)}</bdi></span></div>`:''}
        ${tot.team>0?`<div class="sl-tteam">${t('payTeam')}: ${_money(tot.team)}</div>`:''}
        ${tot.free>0?`<div class="sl-thouse">${t('onTheHouseLabel')}: ${_money(tot.free)}</div>`:''}
        ${tot.discount>0?`<div class="sl-tdisc">${t('cashDiscount')}: ${_money(tot.discount)}</div>`:''}
        ${tot.refunded>0?`<div class="sl-tref">${t('cashRefunds')}: ${_money(tot.refunded)}</div>`:''}
        ${catRows?`<div class="sl-cats">${catRows}</div>`:''}
        <div class="sl-led-h">${t('cashLedgerTitle')} <span class="sl-m600">(${lines.filter(l=>l.cat!=='__discount__'&&l.cat!=='__cardmeta__').length})</span></div>
        ${ledger}
      </div>
    </div>
  </div>`;
  // On a laptop the cursor is in the item box from the start and comes back to it after each tap; never over a pop-up (one that is closed stays in the page, hidden) or a field in use.
  const f=document.getElementById('ct-find'),a=document.activeElement;
  const came=S._ctFoc&&!(a&&a.matches('input,textarea,select'));S._ctFoc=0;
  if(f&&(_qWas>=0||((!a||a===document.body||came)&&f.offsetParent&&matchMedia('(min-width:1024px) and (pointer:fine)').matches&&![...document.querySelectorAll('.modal-backdrop')].some(x=>x.getClientRects().length)))){f.focus({preventScroll:true});if(_qWas>=0)try{f.setSelectionRange(_qWas,_qWas);}catch(_){}}
}

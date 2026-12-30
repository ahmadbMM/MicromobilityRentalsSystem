// Handlers of the markup below (moved out of the inline attributes for the CSP, 2026-09-27).
function _on_renderHistory_1(event,el){S.histView='rides';renderHistory()}
function _on_renderHistory_2(event,el){S.histView='log';renderHistory()}
function _on_renderHistory_3(event,el,a0){if(event.key==='Enter'||event.key===' '){event.preventDefault();openCustomerProfile(a0);}}
function _on_renderHistory_4(event,el){event.stopPropagation()}
function _on_renderHistory_5(event,el){el.style.color='var(--green)'}
function _on_renderHistory_6(event,el){el.style.color='var(--muted)'}
function _on_renderHistory_7(event,el){S.showHistLog=!S.showHistLog;renderHistory()}
function _on_renderHistory_8(event,el){S.histLimit=(S.histLimit||60)+100;renderHistory()}
function _on_renderHistory_9(k){S.histView=k;renderHistory()}
// History's money views, as this account may open them: the audit search is the admins'; the
// exceptions and the tills belong to whoever may open Sales.
function _histMoneyViews(){const out=[];if(isAdmin())out.push(['audit',t('auTitle')]);if(isAdmin()||_viewOk('cashier')){out.push(['exceptions',t('exTitle')]);out.push(['till',t('tillTitle')]);}if(isAdmin()||S.staffRole==='owner')out.push(['access',t('piiTitle')]);return out;}
function renderHistory(_resultsOnly){
  // History off screen is not rebuilt (2026-10-01): 42 paths call this after a write - every payment
  // toggle, every return - and on a busy night the hidden rebuild cost 22 ms a time on a booth tablet.
  // Opening the tab draws it fresh (setStaffTab -> _renderStaffTab).
  if(S.view!=='staff'||S.staffTab!=='history')return;
  _stLoad('history');
  _pushNav(); // the address follows the view (Rides / Log)
  if(!_resultsOnly&&document.activeElement&&document.activeElement.id==='hist-search-input'&&document.getElementById('hist-results'))_resultsOnly=true;
  const _hvPills=`<div class="filter-row hist-mb12 hist-tabs">
    <button type="button" class="filter-pill${(S.histView||'rides')==='rides'?' active':''}" aria-pressed="${((S.histView||'rides')==='rides')?'true':'false'}" data-on-click="${_on("_on_renderHistory_1",_EV,_EL)}">${t('histTabRides')}</button>
    <button type="button" class="filter-pill${S.histView==='log'?' active':''}" aria-pressed="${(S.histView==='log')?'true':'false'}" data-on-click="${_on("_on_renderHistory_2",_EV,_EL)}">${t('logsTitle')}</button>
    ${_histMoneyViews().map(([k,l])=>`<button type="button" class="filter-pill${S.histView===k?' active':''}" aria-pressed="${S.histView===k?'true':'false'}" data-on-click="${_on("_on_renderHistory_9",k)}">${l}</button>`).join('')}
    ${isAdmin()?`<button type="button" class="filter-pill${S.histView==='incidents'?' active':''}" aria-pressed="${S.histView==='incidents'?'true':'false'}" data-on-click="${_on("_on_renderHistory_9",'incidents')}">${t('incdTitle')}</button>`:''}
  </div>`;
  // Incidents recorded on bookings (round s10, item 49): admins, the latest 200 (the desk part's _incHist)
  if(S.histView==='incidents'&&isAdmin()){const h=document.getElementById('tab-history');if(h){h.innerHTML=`${_secHead(t('historyTitle'),t('histSub2'),'','hist-mb8')}${_hvPills}<div id="inc-host"></div>`;_incHist();}return;}
  if(_histMoneyViews().some(([k])=>k===S.histView)){ // the audit trail, the exceptions report and the tills (2026-10-09)
    const _hm=document.getElementById('tab-history');
    if(_hm){_hm.innerHTML=`${_secHead(t('historyTitle'),t('histSub2'),'','hist-mb8')}${_hvPills}<div id="mny-host"></div>`;renderMoneyView(S.histView);}
    return;
  }
  if(['audit','exceptions','till','access','incidents'].includes(S.histView))S.histView='rides'; // a view this account may not open
  if(S.histView==='log'){ // the Action Log lives inside the History tab (Customer activity moved to Customers, 2026-10-07)
    const _hl=document.getElementById('tab-history');
    if(_hl){_hl.innerHTML=`${_secHead(t('historyTitle'),t('histSub2'),'','hist-mb8')}${_hvPills}<div id="hist-log-host"></div>`;renderLogs();}
    return;
  }
  const sessions=allSessions();
  const {hist,sessionFiltered,filtered}=_histRows();
  {const _hb=(S.histSelected||[]).length?new Map(hist.map(x=>[x.id,x])):null; // one index, not a find per selected row
  S.histSelected=(S.histSelected||[]).filter(id=>{const e=_hb.get(id);return e&&_histOwes(e);});} // drop rows that got paid/removed since selection
  const _hSel=new Set(S.histSelected),_hTime=new Map(); // per paint: the ticks as a set, each session's time worked out once
  const _hTimeOf=sid=>{let v=_hTime.get(sid);if(v===undefined){v=sessionTime(_sessGet(sid));_hTime.set(sid,v);}return v;};
  const nDone=sessionFiltered.filter(e=>e.status==='done').length,nPaid=sessionFiltered.filter(e=>e.status==='done'&&e.paid).length,
        nPend=sessionFiltered.filter(_histOwes).length,nNoShow=sessionFiltered.filter(e=>e.status==='noshow').length;
  const _hr2=n=>Math.round(n*100)/100;
  // Collected is the money taken, a paid no-show's included (_revenueOf, as everywhere else); Pending
  // what is still owed (_histOwes). Done rows alone left the no-shows' money out, and Pending counted
  // the free rides' riders at a default fare (2026-10-05).
  const sarCollected=_revenueOf(sessionFiltered);
  const sarPending=_dueOf(sessionFiltered.filter(_histOwes));
  function thHistSort(col,label,cls=''){
    const active=S.histSort===col;
    const arrow=active?(S.histSortDir===1?'↑':'↓'):'';
    return`<th class="an-sort-th an-sort-txt${active?' an-sort-active':''}${cls?' '+cls:''}"${active?` aria-sort="${S.histSortDir===1?'ascending':'descending'}"`:''}><button type="button" class="q-sort-btn" data-on-click="${_on("setHistSort",col)}">${label}${active?' <span aria-hidden="true">'+arrow+'</span>':''}</button></th>`;
  }
  // Two orders in one header cell, for the columns folded together to fit a laptop (2026-10-27): each word
  // its own sort button, the cell says which one the list follows.
  function thHistSort2(a,b,cls=''){
    const on=[a,b].find(([c])=>S.histSort===c);
    const btn=([c,l])=>{const act=S.histSort===c,arr=act?(S.histSortDir===1?'↑':'↓'):'';return`<button type="button" class="q-sort-btn" data-on-click="${_on("setHistSort",c)}">${l}${act?' <span aria-hidden="true">'+arr+'</span>':''}</button>`;};
    return`<th class="an-sort-th an-sort-txt${on?' an-sort-active':''}${cls?' '+cls:''}"${on?` aria-sort="${S.histSortDir===1?'ascending':'descending'}"`:''}>${btn(a)}<span class="th-sep"> · </span>${btn(b)}</th>`;
  }
  const hStatusOpts=['all','done','noshow','cancelled','removed'].map(s=>{
    const l={all:t('filterAll'),done:t('filterDone'),noshow:t('filterNoshow'),cancelled:t('statusCancelled'),removed:t('removedLabel')||'Removed'}[s];
    return`<option value="${s}"${S.histStatus===s?' selected':''}>${l}</option>`;}).join('');
  const hPayOpts=['all','paid','pending'].map(s=>{
    const l={all:t('filterAll'),paid:t('filterPaid'),pending:t('pendingLabel')}[s];
    return`<option value="${s}"${S.histPay===s?' selected':''}>${l}</option>`;}).join('');
  // Every type a booking carries (resolvedType): Kids, Road Carbon and Own riders could not be picked out (2026-10-07).
  const hTypeOpts=['all',...CUST_TYPES.filter(ty=>ty!=='Any'),'Any'].map(ty=>
    `<option value="${ty}"${S.histType===ty?' selected':''}>${ty==='all'?t('filterAll'):typeLabel(ty)}</option>`).join('');
  const hSortOpts=[['date',t('sortNewest')],['name',t('sortName')],['type',t('sortType')],['amount',t('colPayment')],['status',t('colStatus')],['dur',t('colDuration')]].map(([v,l])=>
    `<option value="${v}"${S.histSort===v?' selected':''}>${l}</option>`).join('');
  const sessOpts=`<option value="all"${S.histSess==='all'?' selected':''}>${t('allSessions')}</option>`+
    sessions.filter(s=>s.status!=='deleted').sort(_sessOrder).map(s=>`<option value="${esc(s.id)}"${S.histSess===s.id?' selected':''}>${esc(_sessLabel(s))}</option>`).join('');
  const hRangeOpts=[['all',t('filterAll')],['today',t('histRangeToday')],['7d',t('histRange7')],['30d',t('histRange30')],['custom',t('histRangeCustom')]].map(([v,l])=>`<option value="${v}"${S.histRange===v?' selected':''}>${l}</option>`).join('');
  const _histShown=filtered.slice(0,S.histLimit||60);
  const _hc=_listCols(_histShown);
  const rows=_histShown.map(e=>{
    const bike=getAssignedBikes(e)[0]||null;
    const grad=bike&&bike.colors?bikeGradient(bike.colors):null;
    const em=_bookEmail(e),hasEmail=!!em;
    const wiTag=_kioskTag(e)||(e.walkIn?`<span class="walk-in-badge">${t('addWalkin').replace(/^\+ /,'')}</span>`:'');
    const regDate=e.registeredAt?_ksaYmd(e.registeredAt):'';
    return`<tr>
      <td>
        <span class="queue-num-cell">#${e.queueNum}</span>
        ${regDate?`<div class="hist-sub3">${regDate}</div>`:''}
      </td>
      <td>
        <div class="rider-name hist-name" role="button" tabindex="0" data-on-click="${_on("openCustomerProfile",e.id)}" data-on-keydown="${_on("_on_renderHistory_3",_EV,_EL,e.id)}" title="${t('custProfileTitle')}">${esc(e.name)}${_ptnChip(e)}${wiTag}${noShowFlag(e)}${lateFlag(e)}</div>
        <div class="rider-sub hist-mt3 hist-phone"><bdi>${_pii('phone',fmtPhone(e.phone),e.customerId,e.id)||'—'}</bdi>${e.phone?_contactCell(e.phone,e):''}</div>
        <div class="rider-sub">${hasEmail?esc(em):`<span class="hist-noemail">${t('noEmailLabel')}</span>`}</div>
      </td>
      ${_hc.bike?`<td>${typeBadge(resolvedType(e))}<div class="hist-ht">${e.height?e.height+' '+t('cmUnit'):'<span class="hist-c-muted">—</span>'}</div></td>`:''}
      <td class="hide-mobile">
        <div class="hist-day">${dayLabel(e.sessionDay)||''}</div>
        <div class="hist-sdate">${shortDate(e.sessionDate)}</div>
        <div class="hist-stime"><bdi>${_hTimeOf(e.sessionId)}</bdi></div>
      </td>
      ${_hc.bike?`<td class="hist-bike">${bike?esc(bike.name):`<span class="hist-c-muted">—</span>`}${bike&&bike.colors&&bike.colors.length?`<div class="hist-row4 hist-dots">${bike.colors.map((c,ci)=>`<span class="hist-dot"${_swA(bike,ci)} data-cssv="${_cssv({'--hist-bg':c})}"></span>`).join('')}</div>`:''}</td>`:''}
      ${_hc.money?(_freeSessIds.has(e.sessionId)||_ownFree(e)?`<td class="hist-price hist-c-mutedl">${t('freeLabel')}</td>`:`<td class="hist-price ${e.paid?'hist-c-green':'hist-c-mutedl'}">${_money(e.price??DEFAULT_PRICE)}${_owedEarlier(e)?`<div class="hist-sub3 dmo-ago">${esc(_n6qAgo(String(e.sessionDate).slice(0,10)+'T12:00:00+03:00'))}</div>`:''}</td>`):''}
      ${_hc.money?`<td data-on-click="${_on("_on_renderHistory_4",_EV,_EL)}">
        <div class="hist-row4">
          ${_histOwes(e)?`<button class="btn-sm hist-sel ${_hSel.has(e.id)?'hist-sel-on':'hist-sel-off'}" title="${t('selectRowTip')}" data-on-click="${_on("toggleHistSelect",e.id)}">${_hSel.has(e.id)?_artIcon('boxOn',13):_artIcon('boxOff',13)}</button>`:''}
          ${(_freeSessIds.has(e.sessionId)||_ownFree(e))?`<span class="hist-c-muted">—</span>`:`<button class="pay-toggle ${_payPillCls(e)}" data-on-click="${_on("showPayMenu",e.id,_EV)}">${_payPillTxt(e)}</button>`}
          <button data-on-click="${_on("showEditPriceModal",e.id)}" title="${t('editPriceBtn')}" aria-label="${t('editPriceBtn')}" class="hist-pen" data-on-mouseover="${_on("_on_renderHistory_5",_EV,_EL)}" data-on-mouseout="${_on("_on_renderHistory_6",_EV,_EL)}">${ICON_PENCIL}</button>
        </div>
      </td>`:''}
      <td>${statusBadgeFor(e)}</td>
      <td class="hist-dur">${fmtDur(e.rideDuration)}
        ${e.checkedInAt?`<div class="hist-sub3">${t('histInLabel')}: ${fmtStamp(e.checkedInAt)}</div>`:''}
        ${e.checkedOutAt?`<div class="hist-sub">${t('histOutLabel')}: ${fmtStamp(e.checkedOutAt)}</div>`:''}
        ${_cxAtTxt(e)?`<div class="hist-sub">${esc(_cxAtTxt(e))}</div>`:''}
      </td>
      <td class="hist-act"><div class="actions-cell">
        ${e.status==='removed'
          ?`<button class="btn-sm btn-green" data-on-click="${_on("doRestoreEntry",e.id)}">${t('restoreEntryBtn')||'Restore'}</button>`
          :`<div class="hist-acts">
              ${e.status==='done'&&(hasEmail||_rcpHistNum(e))?`<button class="btn-sm btn-green" data-on-click="${_on("showReceipt",e.id)}">${t('sendReceipt')}</button>`:''}
              <button class="btn-sm btn-muted" data-on-click="${_on("confirmHistRemove",e.id)}" aria-label="${esc(t('removeRiderAria').replace('{0}',e.name||('#'+e.queueNum)))}">${t('removeBtn')}</button>
            </div>`}
      </div></td>
    </tr>`;
  }).join('');
  const emptyRow=filtered.length===0?`<tr><td colspan="${10-(_hc.bike?0:2)-(_hc.money?0:2)}"><div class="hist-p8">${emptyIllustration(ILLUS_HISTORY,t('noHistory'))}</div></td></tr>`:'';
  // The bulk button and the "X of Y" line are kept apart so the redraw that spares the focused search box
  // brings them up to date as well (bug hunt 2026-10-28).
  const _hBulk=(S.histSelected||[]).length?`<button id="hist-bulk-paid" class="btn-sm btn-green hist-nowrap" data-on-click="${_on("bulkHistMarkPaid")}">${t('histMarkSelPaid').replace('{0}',S.histSelected.length)}</button>`:'';
  const _hRc=filtered.length!==hist.length?t('resultOfRecords').replace('{0}',filtered.length).replace('{1}',hist.length):'';
  if(!_resultsOnly)document.getElementById('tab-history').innerHTML=`
    <div class="section-header hist-mb8">
      <div>
        <h1 class="page-title">${t('historyTitle')}</h1>
        <div class="page-sub hist-mb0">${t('historySub')} <span>· ${t('histWindowNote')}</span></div>
      </div>
      <div class="hist-action-btns hist-btns">
        ${_hBulk}
        <button class="btn-secondary hist-nowrap" data-on-click="${_on("_on_renderHistory_7",_EV,_EL)}">${t('histLogBtn')}${S.histLog.length>0?` (${S.histLog.length})`:''}</button>
      </div>
    </div>
    ${_hvPills}
    ${S.showHistLog?`<div class="hist-lg">
      <div class="hist-lg-title">${t('logsActivity')}</div>
      ${S.histLog.length===0
        ?`<div class="hist-lg-none">${t('logsEmpty')}</div>`
        :S.histLog.map(l=>`<div class="hist-lg-row">
            <span class="hist-lg-time">${l.time}</span>
            <span class="hist-lg-act ${l.action===t('histRemoved')?'hist-c-red':'hist-c-green'}${l.undone?' hist-lg-off':''}">${l.action}</span>
            <span class="hist-lg-name">#${l.queueNum} ${esc(l.name)}</span>
            <span class="hist-lg-sess">${l.session}</span>
            ${l.undoFn&&!l.undone&&_can('undo')
              ?`<button data-on-click="${_on("undoHistLog",l.id)}" class="hist-lg-undo">${_artIcon('undo',12)} ${t('undoBtn')||'Undo'}</button>`
              :l.undone?`<span class="hist-lg-undone">${t('undoneTag')}</span>`:''}
          </div>`).join('')}
    </div>`:''}
    <div class="stats-row" id="hist-stats">
      <div class="stat-card"><div class="stat-num">${nDone}</div><div class="stat-label">${t('completedLabel')}</div></div>
      <div class="stat-card"><div class="stat-num hist-c-green">${nPaid}</div><div class="stat-label">${t('filterPaid')}</div></div>
      <div class="stat-card"><div class="stat-num hist-c-mutedl">${nPend}</div><div class="stat-label">${t('pendingLabel')}</div></div>
      <div class="stat-card"><div class="stat-num hist-c-red">${nNoShow}</div><div class="stat-label">${t('filterNoshow')}</div></div>
      <div class="stat-card"><div class="stat-num hist-sar-green">${_money(sarCollected)}</div><div class="stat-label">${t('printCollected')}</div></div>
      <div class="stat-card"><div class="stat-num hist-sar-orange">${_money(sarPending)}</div><div class="stat-label">${t('printPending')}</div></div>
    </div>
    <div class="filter-bar">
      ${listToolbar({key:'hist',q:{v:S.histSearch,fn:_on("setHistSearch",_P("value")),ph:t('searchPlaceholder'),id:'hist-search-input'},
        pre:`<label class="filter-sess"><span class="filter-field-lbl">${t('colSession')}</span>
          ${_spk(`<select id="hist-sess-sel" class="filter-select" data-on-change="${_on("setHistSess",_P("value"))}" aria-label="${esc(t('colSession'))}">${sessOpts}</select>`)}</label>`,
        views:'history',csv:_on("exportHistoryCSV"),csvAny:S.histSess!=='all',f:[_fField(t('filterStatus'),`<select class="filter-select" data-on-change="${_on("setHistStatus",_P("value"))}" aria-label="${esc(t('filterStatus'))}">${hStatusOpts}</select>`)
        +_fField(t('filterPay'),`<select class="filter-select" data-on-change="${_on("setHistPay",_P("value"))}" aria-label="${esc(t('filterPay'))}">${hPayOpts}</select>`)
        +_fField(t('histRangeLabel'),`<select class="filter-select" data-on-change="${_on("setHistRange",_P("value"))}" aria-label="${esc(t('histRangeLabel'))}">${hRangeOpts}</select>`)
        +(S.histRange==='custom'?_fField(t('histFrom'),`<input type="date" id="hist-from" class="filter-select" value="${esc(S.histFrom||'')}" aria-label="${esc(t('histFrom'))}" data-on-change="${_on('setHistDates','histFrom',_P('value'))}">`)
          +_fField(t('histTo'),`<input type="date" id="hist-to" class="filter-select" value="${esc(S.histTo||'')}" aria-label="${esc(t('histTo'))}" data-on-change="${_on('setHistDates','histTo',_P('value'))}">`):''),
        _fField(t('filterType'),`<select class="filter-select" data-on-change="${_on("setHistType",_P("value"))}" aria-label="${esc(t('filterType'))}">${hTypeOpts}</select>`)
        +_fField(t('filterSize'),`<select class="filter-select" data-on-change="${_on("setHistSize",_P("value"))}" aria-label="${esc(t('filterSize'))}">${['all',...BIKE_SIZES,'Kids'].map(z=>`<option value="${z}"${S.histSize===z?' selected':''}>${z==='all'?t('allSizes'):esc(sizeLabel(z))}</option>`).join('')}</select>`),[..._fS(S,'histStatus=all histPay=all histRange=all'),..._fS(S,'histType=all histSize=all',1)]]})}
      <div class="result-count" id="hist-rcount">${_hRc}</div>
    </div>
    <div id="hist-results"></div>`;
  else{ // results only (the search box has focus): the figures, the count and the bulk button still follow the rows, as the stale ones did not (bug hunt 2026-10-28)
    const _hs=document.getElementById('hist-stats');
    if(_hs){const _sn=_hs.querySelectorAll('.stat-num');[nDone,nPaid,nPend,nNoShow,_money(sarCollected),_money(sarPending)].forEach((v,i)=>{if(_sn[i])_sn[i].innerHTML=v;});}
    const _rc=document.getElementById('hist-rcount');if(_rc)_rc.innerHTML=_hRc;
    const _bb=document.getElementById('hist-bulk-paid'),_hbs=document.querySelector('#tab-history .hist-btns');
    if(_bb)_bb.remove();
    if(_hBulk&&_hbs)_hbs.insertAdjacentHTML('afterbegin',_hBulk);
  }
  // Results host: typing must not destroy the focused search input (that closes the
  // phone keyboard and focus() cannot reopen it without a gesture).
  const _histResults=`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="table-wrapper"><table class="queue-table t-cards"><caption class="sr-only">${t('historyTitle')}</caption>
      <thead><tr>
        ${thHistSort('num','#')}
        ${thHistSort2(['name',t('colRider')],['phone',t('colContact')])}
        ${_hc.bike?thHistSort2(['type',t('bikeTypeLabel')],['height',t('colHeight')]):''}
        ${thHistSort('session',t('colSession'),'hide-mobile')}
        ${_hc.bike?thHistSort2(['bike',t('colBike')],['color',t('colorWord')]):''}
        ${_hc.money?thHistSort('price',t('colPrice')||'Price'):''}
        ${_hc.money?thHistSort('amount',t('colPayment')):''}
        ${thHistSort('status',t('colStatus'))}
        ${thHistSort('dur',t('colDuration'))}
        <th class="hist-act">${t('colManageRecord')}</th>
      </tr></thead>
      <tbody>${rows}${emptyRow}</tbody>
    </table></div>
    ${filtered.length>_histShown.length?`<div class="hist-more"><button class="btn-secondary" data-on-click="${_on("_on_renderHistory_8",_EV,_EL)}">${t('sessShowMore').replace('{0}',filtered.length-_histShown.length)}</button></div>`:''}`;
  const _histHost=document.getElementById('hist-results');
  if(_histHost){_histHost.innerHTML=_histResults;_cssvApply(_histHost);} // the bikes' colour dots (data-cssv)
  if(!_resultsOnly)_figFit(document.getElementById('tab-history'));
}

function setHistStatus(v){S.histStatus=v;S.histLimit=60;renderHistory();}
function setHistRange(v){S.histRange=v;S.histLimit=60;renderHistory();}
function setHistDates(k,v){if(k!=='histFrom'&&k!=='histTo')return;S[k]=/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))?String(v):'';S.histLimit=60;renderHistory();}
function toggleHistSelect(id){S.histSelected=S.histSelected||[];const i=S.histSelected.indexOf(id);if(i>=0)S.histSelected.splice(i,1);else S.histSelected.push(id);renderHistory();}
async function bulkHistMarkPaid(){
  // Only rides that still owe something (_histOwes). A free ride has nothing to collect - its row offers
  // no selection any more, and one picked before that is dropped here. Nor does a rider on their own
  // bike with nothing bought, whose row reads "—" where the payment goes (2026-10-07).
  // A second tap while the first batch is out sent it again and logged the money twice.
  if(S._histPaying)return;
  const rows=(S.histSelected||[]).map(id=>_qGet(id)).filter(e=>e&&_histOwes(e));
  if(!rows.length){S.histSelected=[];renderHistory();return;}
  S._histPaying=true;
  try{
  // Rentals are card-only (the owner), so the batch is recorded as card. Any split is cleared, and an
  // incidental price of 0 (no promo) goes back to the bike's price - otherwise the row turned into
  // "on the house" by accident. A promo's deliberate 0 stays 0.
  const method='card';
  // Guarded on still unpaid, as the queue's and the party's bulk Paid are (bug hunt 2026-11-10): a row another device
  // settled meanwhile (cash, a split) was rewritten as card and its money logged a second time. It comes back with
  // no row and is left as that device saved it.
  const res=await Promise.all(rows.map(e=>{const p={paid:true,pay_method:method,card_amount:null};if(e.price===0&&!e.promoCode)p.price=_entryFallbackPrice(e);return sb.from('queue_entries').update(p).eq('id',e.id).eq('paid',false).select('id');}));
  const done=rows.filter((e,i)=>{const r=res[i];return r&&!r.error&&r.data&&r.data.length;});
  // The rows that did flip paid are logged even when another write was refused part-way (then said after): a retry
  // found them paid and their money was never logged (bug hunt 2026-11-10). The money logged is what was written:
  // a price-0 row reset to its fare was logged as 0 (bug hunt 2026-10-28).
  if(done.length){const ids=done.map(e=>e.id);logAction(`${t('logBulkPaid').replace('{0}',ids.length)} · ${t(method==='cash'?'cashCash':'cashCard')}`,{k:'pay',e:'booking',id:ids.join(','),amt:_dueOf(done.map(e=>(e.price===0&&!e.promoCode)?{...e,price:_entryFallbackPrice(e)}:e))});} // what the desk took: the wallet's part is not the card's (full review 2026-12-22, app65-1)
  if(_writeErr(res,'bulk mark paid')){await loadDataLight();renderHistory();return;}
  S.histSelected=[];
  await loadDataLight();renderHistory();
  }finally{S._histPaying=false;}
}
function setHistPay(v){S.histPay=v;S.histLimit=60;renderHistory();}
function setHistSess(v){S.histSess=v;S.histLimit=60;renderHistory();}
function setHistSort(col){
  if(S.histSort===col) S.histSortDir=-S.histSortDir;
  else{S.histSort=col;S.histSortDir=col==='date'?-1:1;}
  renderHistory();
}
function setHistType(v){S.histType=v;S.histLimit=60;renderHistory();}
function setHistSize(v){S.histSize=v;S.histLimit=60;renderHistory();}
let _histSearchT;
function setHistSearch(v){S.histSearch=v;S.histLimit=60;const _k=document.activeElement&&document.activeElement.id==='hist-search-input';clearTimeout(_histSearchT);_histSearchT=setTimeout(()=>{renderHistory(_k);if(_k)return;const i=document.querySelector('#tab-history .search-input');if(i){i.focus();try{i.setSelectionRange(i.value.length,i.value.length);}catch(e){}}},220);} // debounced: type freely, filter on pause, keep focus

// ── Stock lost (2026-12-30) ───────────────────────────────────────────────────────────────────
// Pieces taken off as damaged, expired or used by the team in the last twelve months, by month and reason, then by item
// with the costliest first. From the stock's own movements. A movement keeps no cost of its own, so the figure is at the
// cost each item has now and says so; an item with no cost is counted and its cost is said to be unknown, never 0. For who
// may see the stock's value (_invValueOk).
const INV_LOSS=['damaged','expired','team_use'];
async function _invLossOpen(){
  if(!_invValueOk()||S._invLossBusy)return;
  S._invLossBusy=true;
  const L=_monList();let r;
  try{r=await _pagedAll(()=>sb.from('inventory_moves').select('id,item_id,at,delta,reason').in('reason',INV_LOSS).gte('at',L[L.length-1]+'-01T00:00:00+03:00').order('at',{ascending:true}).order('id'));}catch(e){r={error:e};}
  S._invLossBusy=false;
  if(r.error){toast(_flxAbsent(r.error)?t('dbPending'):t('wsLoadErr'),'warning');return;}
  S._invLoss={m:'',rows:r.data||[]};
  _wsDlg(t('invLossT'),'',`<div id="inv-loss">${_invLossBody()}</div>`,`<span class="ws-flex1"></span><button type="button" class="btn-primary" data-on-click="${_on('closeConfirm')}">${t('closeBtn')}</button>`);
}
function _invLossSet(m){const X=S._invLoss,el=document.getElementById('inv-loss');if(!X||!el)return;X.m=m;el.innerHTML=_invLossBody();const s=document.getElementById('inv-loss-m');if(s)s.focus();}
// Lines put back (+) come off what was lost: an item lost and returned in the same period under the same reason is not a loss.
function _invLossSum(rows,key){
  const net=new Map(),out=new Map();
  rows.forEach(x=>{const k=key(x)+'|'+x.item_id;const n=net.get(k)||{g:key(x),id:x.item_id,q:0};n.q-=x.delta;net.set(k,n);});
  net.forEach(({g,id,q})=>{if(q<=0)return;const it=(S.inventory||[]).find(i=>i.id===id),o=out.get(g)||{g,q:0,sar:0,unk:0,it};
    o.q+=q;if(it&&it.cost!=null)o.sar+=q*Number(it.cost);else o.unk+=q;out.set(g,o);});
  return[...out.values()];
}
function _invLossBody(){
  const X=S._invLoss,M=_monList(),mOf=x=>_ksaDayOf(x.at).slice(0,7),rows=X.m?X.rows.filter(x=>mOf(x)===X.m):X.rows,cost=_can('costs');
  const money=o=>!(o.unk>=o.q)?`<b>${_money(Math.round(o.sar*100)/100)}</b>${o.unk?`<div class="flx-dim">${esc(t('costUnknownN').replace('{0}',o.unk))}</div>`:''}`:`<span class="flx-dim">${esc(t('costUnknown'))}</span>`;
  const tbl=(h,c,L,name)=>`<div class="flt-phhist">${esc(h)}</div><div class="table-wrapper flx-rep"><table class="t-cards queue-table"><thead><tr><th>${esc(c)}</th><th>${esc(t('invLossPcs'))}</th>${cost?`<th>${esc(t('invLossCost'))}</th>`:''}</tr></thead><tbody>${L.map(o=>`<tr><td>${name(o)}</td><td>${o.q}</td>${cost?`<td>${money(o)}</td>`:''}</tr>`).join('')}</tbody></table></div>`;
  // The same netting for all three tables: an item within a month and a reason.
  const base=new Map();rows.forEach(x=>{const k=mOf(x)+'|'+x.reason+'|'+x.item_id,b=base.get(k)||{...x,delta:0,m:mOf(x)};b.delta+=x.delta;base.set(k,b);});
  const net=[...base.values()].filter(b=>b.delta<0),sumBy=f=>_invLossSum(net,f),all=sumBy(()=>'')[0];
  const reas=INV_LOSS.map(k=>sumBy(x=>x.reason).find(o=>o.g===k)).filter(Boolean),mon=sumBy(x=>x.m).sort((a,b)=>a.g<b.g?1:-1);
  const items=sumBy(x=>x.item_id).sort((a,b)=>cost?(a.unk>0)-(b.unk>0)||b.sar-a.sar||b.q-a.q:b.q-a.q);
  return`<div class="wsm-head"><label for="inv-loss-m">${esc(t('wsmMonth'))}</label><select id="inv-loss-m" class="filter-select" data-on-change="${_on('_invLossSet',_P('value'))}"><option value="">${esc(t('invLossAll'))}</option>${M.map(k=>`<option value="${k}"${k===X.m?' selected':''}>${esc(_monName(k))}</option>`).join('')}</select></div>
    ${!all?`<div class="flx-none">${esc(t('invLossNone'))}</div>`:`<div class="flx-sum"><span>${esc(t('invLossPcs'))}: <b>${all.q}</b></span>${cost?`<span>${esc(t('invLossTot'))}: ${money(all)}</span>`:''}</div>
    ${cost&&all.sar?`<div class="ca-msg-sub">${esc(t('costToday'))}</div>`:''}
    ${tbl(t('mvReason'),t('mvReason'),reas,o=>esc(t('mv_'+o.g)))}
    ${X.m?'':tbl(t('invLossMon'),t('wsmMonth'),mon,o=>`<button type="button" class="flt-namebtn" data-on-click="${_on('_invLossSet',o.g)}">${esc(_monName(o.g))}</button>`)}
    ${tbl(cost?t('invLossTop'):t('invItemName'),t('invItemName'),items,o=>`<bdi>${esc(o.it?o.it.name:'—')}</bdi>`)}`}`;
}
// ── Ordered, and on its way (2026-12-30, migration 20261231171100) ────────────────────────────
// The reorder list still opens in WhatsApp; nothing is sent by the app. Afterwards staff say whether they sent it: List sent
// keeps the amounts as one order, and those items read Ordered on (day) and are left out of the next list. Receive delivery
// starts from the order; what did not come stays on it until it comes or is taken off. Before the migration: as it was.
function _ino(){return S._ino||(S._ino={ok:false,busy:false,at:0,gone:false,L:[]});}
async function _inoLoad(force){
  const O=_ino();if(!sb||O.gone||S._piiMin||(O.busy&&!force)||(!force&&Date.now()-O.at<60000))return;O.busy=true;
  const was=JSON.stringify([O.ok,O.L]);let r;
  try{r=await sb.rpc('staff_stock_orders');}catch(e){r={error:e};}
  if(!r.error&&Array.isArray(r.data)){O.ok=true;O.L=r.data;}else if(r.error&&_rpcAbsent(r.error))O.gone=true;
  O.busy=false;O.at=Date.now();
  const ae=document.activeElement,tab=document.getElementById('tab-inventory');
  if((force||JSON.stringify([O.ok,O.L])!==was)&&S.view==='staff'&&S.staffTab==='inventory'&&!(tab&&ae&&tab.contains(ae)&&/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)))renderInventory();
}
function _inoLeft(l){return Math.max(0,(Number(l.qty)||0)-(Number(l.got)||0));}
function _inoOf(id){return _ino().ok?_ino().L.filter(l=>l.item===id&&_inoLeft(l)>0):[];}
function _inoDay(at){return _fmtD(new Date(at),{timeZone:KSA_TZ,day:'numeric',month:'short'});}
function _inoTxt(id){const L=_inoOf(id);if(!L.length)return'';return t('inoOn').replace('{0}',_inoDay(L[0].at))+' · '+L.reduce((n,l)=>n+_inoLeft(l),0);}
function _inoTag(id){const x=_inoTxt(id);return x?`<div class="ino-tag">${_artIcon('box',12)} <span>${esc(x)}</span></div>`:'';}
function _inoAsk(ro){ // after the list was opened in WhatsApp: ro = [{i,need}]
  if(!_ino().ok||!_editOk('inventory'))return;
  const sups=[...new Set([..._invX().map.values()].map(v=>v.supplier).filter(Boolean))].sort(),one=[...new Set(ro.map(({i})=>_invXOf(i).supplier||''))];
  S._inoNew={b:_opId(),ids:ro.map(x=>x.i.id)};
  _wsDlg(t('inoSentT'),esc(t('inoSentSub')),`<div class="ino-lines">${ro.map(({i,need},n)=>`<div class="ino-line"><label for="ino-n-${n}">${esc(i.name)}${i.brand?` <span class="flx-dim">${esc(i.brand)}</span>`:''}</label><input id="ino-n-${n}" type="text" data-num inputmode="numeric" min="0" max="100000" step="1" value="${need}"></div>`).join('')}</div>
    <div class="form-group"><label for="ino-sup">${t('invSupplier')}</label><input id="ino-sup" type="text" maxlength="120" list="ino-sup-l" value="${esc(one.length===1?one[0]:'')}"><datalist id="ino-sup-l">${sups.map(s=>`<option value="${esc(s)}"></option>`).join('')}</datalist></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${esc(t('inoNotSent'))}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on('_inoSent')}">${esc(t('inoSentBtn'))}</button>`);
}
async function _inoSent(){
  const N=S._inoNew;if(!N||S._inoBusy)return;
  const lines=[];let bad=false;
  N.ids.forEach((id,n)=>{const v=_wsVal('ino-n-'+n);if(v==='')return;const q=_flxNum(v);if(!(q>=0&&q<=100000)||q!==Math.round(q))bad=true;else if(q)lines.push({item:id,qty:q});});
  if(bad)return _wsDlgErr('rcvErrQty');
  if(!lines.length)return _wsDlgErr('inoNeed');
  S._inoBusy=true;let r;
  // One batch id for one press of Share: a second tap after a lost answer does not order twice.
  try{r=await sb.rpc('staff_stock_order_add',{p_batch:N.b,p_lines:lines,p_supplier:_wsVal('ino-sup')||null});}catch(e){r={error:e};}
  S._inoBusy=false;
  if(r.error){_writeErr(r,'stock order');return;}
  if(!r.data||!r.data.ok)return _wsDlgErr('rcvErrQty');
  closeConfirm();const msg=_lgw(()=>t('inoSaved').replace('{0}',lines.length));logAction(msg);toast(msg,'success');
  _inoLoad(true);
}
function _inoCard(list){
  const O=_ino();if(!O.ok)return'';
  const have=new Map((list||[]).map(i=>[i.id,i])),B=new Map();
  O.L.forEach(l=>{if(have.has(l.item)&&_inoLeft(l)>0){if(!B.has(l.batch))B.set(l.batch,[]);B.get(l.batch).push(l);}});
  if(!B.size)return'';
  const ed=_editOk('inventory');
  return`<div class="card iv-ro ino-card"><div class="iv-ro-head"><div class="iv-ro-title">${esc(t('inoTitle'))}</div></div>
    ${[...B].map(([b,L])=>`<div class="ino-batch"><div class="ino-bhead"><b>${esc(t('inoOn').replace('{0}',_inoDay(L[0].at)))}</b>${L[0].supplier?` <span class="flx-dim"><bdi>${esc(L[0].supplier)}</bdi></span>`:''}${ed?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on('_inoRecvOpen',b)}">${esc(t('inoRecv'))}</button>`:''}</div>
      ${L.map(l=>`<div class="iv-ro-row"><div class="iv-ro-main"><div class="iv-ro-name">${esc(have.get(l.item).name)}</div><div class="iv-ro-sub">${Number(l.got)>0?esc(t('inoCame').replace('{0}',l.got).replace('{1}',l.qty))+' · ':''}${esc(t('inoLeft').replace('{0}',_inoLeft(l)))}</div></div>
        ${!ed?'':O.ask===b+'|'+l.item?`<span class="ino-sure" role="group" aria-label="${esc(t('inoNoSure'))}"><span>${esc(t('inoNoSure'))}</span><button type="button" class="btn-sm btn-red" data-on-click="${_on('_inoNo',b,l.item,1)}">${esc(t('inoNo'))}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_inoNo','','')}">${esc(t('cancelBtn'))}</button></span>`
          :`<button type="button" class="btn-sm btn-muted" aria-label="${esc(t('inoNo')+' · '+have.get(l.item).name)}" data-on-click="${_on('_inoNo',b,l.item)}">${esc(t('inoNo'))}</button>`}</div>`).join('')}</div>`).join('')}</div>`;
}
async function _inoNo(b,item,sure){
  const O=_ino();
  if(!sure){O.ask=b?b+'|'+item:'';renderInventory();return;}
  if(S._inoBusy)return;S._inoBusy=true;let r;
  try{r=await sb.rpc('staff_stock_order_close',{p_batch:b,p_item:item});}catch(e){r={error:e};}
  S._inoBusy=false;O.ask='';
  if(r.error){_writeErr(r,'stock order');renderInventory();return;}
  const it=(S.inventory||[]).find(i=>i.id===item),msg=_lgw(()=>t('inoGone').replace('{0}',it?it.name:'—'));logAction(msg);toast(msg,'success');
  O.L=O.L.filter(l=>!(l.batch===b&&l.item===item));renderInventory();_inoLoad(true);
}
function _inoRecvOpen(b){
  const L=_ino().L.filter(l=>l.batch===b&&_inoLeft(l)>0);if(!L.length)return;
  const cost=_can('costs'),nm=l=>{const i=(S.inventory||[]).find(x=>x.id===l.item);return i?i.name:'—';};
  S._inoRcv={b,L:L.map(l=>({item:l.item,seen:Number(l.got)||0}))};
  _wsDlg(t('inoRecv'),esc(t('inoOn').replace('{0}',_inoDay(L[0].at))),`<div class="ino-lines">${L.map((l,n)=>`<fieldset class="ino-rcv"><legend>${esc(nm(l))} <span class="flx-dim">${esc(t('inoLeft').replace('{0}',_inoLeft(l)))}</span></legend>
      <div class="ino-rcv-g"><div class="form-group"><label for="ino-q-${n}">${t('rcvQty')}</label><input id="ino-q-${n}" type="text" data-num inputmode="numeric" min="0" max="100000" step="1" value="${_inoLeft(l)}"></div>
      ${cost?`<div class="form-group"><label for="ino-c-${n}">${t('rcvCost')}</label><input id="ino-c-${n}" type="text" data-num inputmode="decimal" min="0" max="100000" step="0.01"></div>`:''}
      <div class="form-group"><label for="ino-e-${n}">${t('rcvExpiry')}</label><input id="ino-e-${n}" type="date"></div></div></fieldset>`).join('')}</div>
    <div class="form-group"><label for="ino-rs">${t('invSupplier')}</label><input id="ino-rs" type="text" maxlength="120" value="${esc(L[0].supplier||'')}"></div>`,
    `<button type="button" class="btn-secondary" data-on-click="${_on('closeConfirm')}">${t('cancelBtn')}</button><button type="button" class="btn-primary ws-dlg-save" data-on-click="${_on('_inoRecvSave')}">${t('rcvSave')}</button>`);
}
async function _inoRecvSave(){
  const X=S._inoRcv;if(!X||S._inoBusy)return;
  const lines=[];let err='';
  X.L.forEach((l,n)=>{
    const v=_wsVal('ino-q-'+n),q=v===''?0:_flxNum(v),c=_wsVal('ino-c-'+n),cn=c?_flxNum(c):null,e=_wsVal('ino-e-'+n);
    if(!(q>=0&&q<=100000)||q!==Math.round(q))err=err||'rcvErrQty';
    else if(cn!==null&&!(cn>=0&&cn<=100000))err=err||'svcErrCost';
    else if(e&&!/^\d{4}-\d{2}-\d{2}$/.test(e))err=err||'rcvErrDate';
    else if(q)lines.push({item:l.item,qty:q,seen:l.seen,cost:cn,expires:e||null});
  });
  if(err)return _wsDlgErr(err);if(!lines.length)return _wsDlgErr('inoNeed');
  S._inoBusy=true;let r;
  try{r=await sb.rpc('staff_stock_order_receive',{p_batch:X.b,p_lines:lines,p_supplier:_wsVal('ino-rs')||null});}catch(e){r={error:e};}
  S._inoBusy=false;
  if(r.error){_writeErr(r,'receive stock');return;}
  if(!r.data||!r.data.ok){closeConfirm();toast(t('inoChanged'),'warning');_inoLoad(true);return;}
  closeConfirm();const n=lines.reduce((s,l)=>s+l.qty,0),msg=_lgw(()=>t('inoGot').replace('{0}',n));logAction(msg);toast(msg,'success');
  await _inoFresh(lines.map(l=>l.item));_invXLoad(true);_inoLoad(true);
}
// The counts and costs as the server holds them after a delivery (the cost is an average it works out).
async function _inoFresh(ids){
  try{const r=await sb.from('inventory').select('id,qty').in('id',ids);(r.data||[]).forEach(x=>{const it=(S.inventory||[]).find(i=>i.id===x.id);if(it)it.qty=Number(x.qty);});
    if(_can('costs')){const c=await sb.rpc('staff_inventory_costs');(c.data||[]).forEach(x=>{const it=(S.inventory||[]).find(i=>i.id===x.id);if(it)it.cost=x.cost;});}}catch(_){}
  renderInventory();
}

// ── The workshop's month (2026-12-30) ─────────────────────────────────────────────────────────
// In the workshop report: a month's finished jobs by service and by mechanic, the money taken for them, what their parts
// cost, and the bikes given back with money still owed. A job counts in the month it was given back (its Completed event;
// without one, its last change). The money is the till's own workshop lines by their day, put to a job by the receipt that
// names it (_wsPaidOf), so a month here adds up as the 30-day figure above it does. Parts are the stock movements of the
// month at the cost each item has now, for accounts that may see costs; an item with no cost is counted, never as 0.
function _monList(){ // this month and the eleven before it, newest first ('YYYY-MM')
  const[y,m]=todayStr().split('-').map(Number);
  return Array.from({length:12},(_,i)=>{const n=y*12+m-1-i;return`${Math.floor(n/12)}-${String(n%12+1).padStart(2,'0')}`;});
}
function _monName(k){return _fmtD(new Date(k+'-15T12:00:00Z'),{timeZone:'UTC',month:'long',year:'numeric'});}
function _wsmHtml(done){
  const m=_monList()[0];S._wsm={m,done,moves:null,at:0};
  if(_can('costs')&&!S._piiMin)_wsmMoves();
  return`<div id="wsm" class="wsm">${_wsmBody()}</div>`;
}
function _wsmPaint(){const el=document.getElementById('wsm');if(!el)return;const f=document.activeElement&&document.activeElement.id==='wsm-m';el.innerHTML=_wsmBody();if(f){const s=document.getElementById('wsm-m');if(s)s.focus();}}
function _wsmSet(v){const X=S._wsm;if(!X)return;X.m=v;_wsmPaint();}
async function _wsmMoves(){
  const X=S._wsm,L=_monList();
  let r;try{r=await _pagedAll(()=>sb.from('inventory_moves').select('id,item_id,at,delta').eq('reason','workshop_part').gte('at',L[L.length-1]+'-01T00:00:00+03:00').order('at',{ascending:true}).order('id'));}catch(e){r={error:e};}
  if(S._wsm!==X||r.error)return; // unread: the figure is left out, not shown as nothing
  X.moves=r.data||[];_wsmPaint();
}
function _wsmData(){
  const X=S._wsm,m=X.m,inM=at=>!!at&&_ksaDayOf(at).slice(0,7)===m;
  const jobs=(_ws().jobs||[]).filter(j=>j.status==='completed'&&inM(X.done.get(j.id)||j.updated_at));
  const svc=new Map(),mech=new Map(),add=(M,k,l,f,v)=>{const x=M.get(k)||{l,n:0,sar:0};x[f]+=v;M.set(k,x);};
  const sv=j=>String(j.service||j.service_label||''),me=j=>String(j.mechanic||'').trim();
  jobs.forEach(j=>{add(svc,sv(j),j.service_label||j.service||'—','n',1);add(mech,me(j).toLowerCase(),me(j)||t('wsmNoMech'),'n',1);});
  const byId=new Map(),byR=new Map();(_ws().jobs||[]).forEach(j=>{byId.set(String(j.id),j);if(j.paid_receipt)byR.set(String(j.paid_receipt),j);});
  let taken=0;
  (S.cashSales||[]).forEach(r=>{
    if(r.category!=='workshop'||r.pay==='refunded'||r.voided_at||r.refunded_at||!inM(r.created_at))return;
    const v=(Number(r.qty)||0)*(Number(r.price)||0),k=/^ws\.(\d+)\./.exec(String(r.receipt_id||'')),j=byR.get(String(r.receipt_id||''))||(k&&byId.get(k[1]));
    taken+=v;
    add(svc,j?sv(j):' ',j?j.service_label||j.service||'—':t('wsmOther'),'sar',v);add(mech,j?me(j).toLowerCase():' ',j?me(j)||t('wsmNoMech'):t('wsmOther'),'sar',v);
  });
  let cost=0,unk=0;
  if(X.moves){const net=new Map();X.moves.forEach(x=>{if(inM(x.at))net.set(x.item_id,(net.get(x.item_id)||0)-x.delta);});
    net.forEach((q,id)=>{if(!q)return;const it=(S.inventory||[]).find(i=>i.id===id);if(it&&it.cost!=null)cost+=q*Number(it.cost);else unk+=Math.max(0,q);});}
  // A price of 0 is a free job. No price at all is said, never taken for paid.
  const owe=jobs.map(j=>{const p=_wsPaidOf(j),pr=j.price_final==null?null:Number(j.price_final)||0;return{j,due:p?p.due:pr,no:!p&&pr===null};}).filter(x=>x.no||x.due>0);
  const by=M=>[...M.values()].sort((a,b)=>b.n-a.n||b.sar-a.sar);
  return{n:jobs.length,svc:by(svc),mech:by(mech),taken:Math.round(taken*100)/100,cost:Math.round(cost*100)/100,unk,owe};
}
function _wsmBody(){
  const X=S._wsm,D=_wsmData();
  const tbl=(h,c,L)=>`<div class="flt-phhist">${esc(h)}</div><div class="table-wrapper flx-rep wsm-t"><table class="t-cards queue-table"><thead><tr><th>${esc(c)}</th><th>${esc(t('wsmJobs'))}</th><th>${esc(t('wsmTaken'))}</th></tr></thead><tbody>${L.map(x=>`<tr><td><bdi>${esc(x.l)}</bdi></td><td>${x.n}</td><td><b>${_money(Math.round(x.sar*100)/100)}</b></td></tr>`).join('')}</tbody></table></div>`;
  return`<div class="wsm-head"><label for="wsm-m">${esc(t('wsmMonth'))}</label><select id="wsm-m" class="filter-select" data-on-change="${_on('_wsmSet',_P('value'))}">${_monList().map(k=>`<option value="${k}"${k===X.m?' selected':''}>${esc(_monName(k))}</option>`).join('')}</select></div>
    <div class="wsm-sum"><span>${esc(t('wsmDone'))}: <b>${D.n}</b></span><span>${esc(t('wsmTaken'))}: <b>${_money(D.taken)}</b></span>${X.moves?`<span>${esc(t('wsmParts'))}: <b>${_money(D.cost)}</b></span>${D.unk?`<span>${esc(t('costUnknownN').replace('{0}',D.unk))}</span>`:''}`:''}</div>
    ${X.moves&&D.cost?`<div class="ca-msg-sub">${esc(t('costToday'))}</div>`:''}
    ${D.n||D.svc.length?tbl(t('wsmBySvc'),t('wsLblService'),D.svc)+tbl(t('wsmByMech'),t('svcMechanic'),D.mech):`<div class="flx-none">${esc(t('wsmNone'))}</div>`}
    ${D.n?`<div class="flt-phhist">${esc(t('wsmNoPay'))}</div>
    <div class="flx-list">${D.owe.length?D.owe.map(({j,due,no})=>`<button type="button" class="flx-kv wsm-owe" data-on-click="${_on('_wsmOpen',j.id)}"><span><bdi dir="ltr">${esc(_wsRef(j))}</bdi> <bdi>${esc(j.name)}</bdi></span><b>${no?esc(t('wsmNoPrice')):_money(due)}</b></button>`).join(''):`<div class="flx-none">${esc(t('wsmPaidAll'))}</div>`}</div>`:''}`;
}
function _wsmOpen(id){const j=_wsFind(id);if(!j)return;closeConfirm();const W=_ws();W.filter='all';W.q=_wsRef(j);renderWorkshop();}

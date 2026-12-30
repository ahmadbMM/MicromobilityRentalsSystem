// ── What an account took from the merch releases, in its window (2026-12-30, migration 20261231171100): the lines with their
// mark, and what is still owed on top, said as the rides owed from earlier nights are. staff_merch_person answers accounts
// with Merch, Bookings or People. Paid now is there with Merch's edit right. Separate from the till's Purchases below it.
function _mraO(){return S._mra||(S._mra={by:{},gone:false});}
async function _mraLoad(cid,force){
  const O=_mraO(),x=O.by[cid];
  if(!sb||O.gone||S._piiMin||!(_deskTabOk('merch')||_deskTabOk('queue')||_deskTabOk('community'))||(x&&(x.busy||(!force&&Date.now()-x.at<6e4))))return;
  O.by[cid]={rows:x&&x.rows||[],at:Date.now(),busy:true};
  let r;try{r=await sb.rpc('staff_merch_person',{p_customer:cid});}catch(e){r={error:e};}
  const y=O.by[cid];y.busy=false;
  if(r&&r.error&&_rpcAbsent(r.error))O.gone=true;
  if(r&&!r.error&&Array.isArray(r.data)){y.rows=r.data;y.at=Date.now();_mraPaint(cid);}
}
function _mraPaint(cid){const h=document.getElementById('mra-sec');if(h&&h.dataset.cust===String(cid))h.innerHTML=_mraRows(cid);}
function _mraAhSec(cid){cid=String(cid);_mraLoad(cid);return`<div id="mra-sec" data-cust="${esc(cid)}">${_mraRows(cid)}</div>`;}
function _mraRows(cid){
  const O=_mraO(),L=(O.by[cid]&&O.by[cid].rows)||[];if(!L.length)return'';
  const amt=k=>Math.round((+k.qty||0)*(+k.price||0)*100)/100,due=L.filter(k=>k.pay==='due'&&amt(k)>0),ed=_editOk('merch')&&_deskTabOk('merch');
  const st=k=>!(amt(k)>0)?'':k.pay==='due'?_pill('warning',esc(t('mrlDue'))):k.pay?_pill('success',esc(t('paidLabel'))):_pill('muted',esc(t('mrlNoMark')));
  return`<div class="ah-sec">${esc(t('mraTitle'))} <span class="ah-n">${L.length}</span></div>
    ${due.map(k=>`<div class="mra-owe"><span>${_artIcon('warn',13)} <b>${esc(t('mraOwes')).replace('{0}',()=>_money(amt(k))).replace('{1}',()=>`<bdi>${esc(k.release)}</bdi>`)}</b></span>${!ed?'':O.ask===k.id
      ?`<span class="mra-how" role="group" aria-label="${esc(t('mrlPay'))}">${[['card','cashCard'],['cash','cashCash'],['transfer','mrlTransfer']].map(([v,l])=>`<button type="button" class="btn-sm btn-secondary"${O.wr?' disabled':''} data-on-click="${_on('_mraPay',cid,k.id,v)}">${esc(t(l))}</button>`).join('')}</span>`
      :`<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('mrlPaidNow')+' · '+k.item)}" data-on-click="${_on('_mraAsk',cid,k.id)}">${esc(t('mrlPaidNow'))}</button>`}</div>`).join('')}
    <div class="ah-purch">${L.map(k=>`<div class="ah-purch-row"><div class="ah-purch-name"><bdi>${esc(k.item)}</bdi>${+k.qty>1?` <span class="ah-muted">×${esc(k.qty)}</span>`:''} ${st(k)}<div class="ah-muted"><bdi>${esc(k.release)}</bdi></div></div>
      <span class="ah-muted">${esc(shortDate(String(k.taken_at)))}</span><bdi class="ah-price">${_money(amt(k),_NOISO)}</bdi></div>`).join('')}</div>`;
}
function _mraAsk(cid,id){_mraO().ask=id;_mraPaint(cid);const b=document.querySelector('#mra-sec .mra-how button');if(b)b.focus();}
async function _mraPay(cid,id,how){
  const O=_mraO();if(O.wr)return;
  if(!_editOk('merch')){_roRefusal();return;}
  O.wr=true;_mraPaint(cid);
  let r;try{r=await sb.rpc('staff_merch_release_pay',{p_id:id,p_pay:how});}catch(e){r={error:e};}
  O.wr=false;
  if(r&&r.error){_writeErr(r,'merch release payment');_mraPaint(cid);return;}
  O.ask=null;
  const k=((O.by[cid]||{}).rows||[]).find(x=>x.id===id),ok=!!(r.data&&r.data.ok);
  if(ok&&k){k.pay=how;const msg=_lgw(()=>t('mrlPaySaved').replace('{0}',(_custById(cid)||{}).name||'—').replace('{1}',t({card:'mrlPaidCard',cash:'mrlPaidCash',transfer:'mrlPaidTransfer'}[how])).replace('{2}',k.release));logAction(msg,{k:'merch',e:'merch_release_takes',id:String(id)});toast(msg,'success');S._mrlAt=0;}
  else toast(t('mrlErrGone'),'error');
  _mraPaint(cid);_mraLoad(cid,true);
}

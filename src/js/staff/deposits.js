// ── Deposits: the writes and the settle dialog (staff part "deposits", 2026-10-09) ─────────────────
async function _depTake(e,bikeId,v,say){ // say(msg): a refusal is handed to the caller (the check-in drawer, F12) instead of the bar
  if(!e||!v||!v.amt||!v.m)return false;
  const sess=_sessGet(e.sessionId)||{};
  const row={booking_id:e.id,bike_id:bikeId||null,session_id:e.sessionId||null,day:String(sess.session_date||e.sessionDate||todayStr()).slice(0,10),
    customer_name:String(e.name||'').slice(0,120)||null,amount:v.amt,method:v.m,ref:String(v.ref||'').trim().slice(0,120),taken_by_name:(_opName()||'').slice(0,60)||null};
  let r;try{r=await sb.from('deposits').insert(row).select(DEP_COLS);}catch(x){r={error:x};}
  if(r&&r.error&&_depGone(r.error)){S._depOff=true;toast(t('depNoDb'),'warning');return false;}
  // Refused as a second held deposit (deposits_one_held): an earlier try whose answer was lost did land. The ledger's row is read and stands.
  if(r&&r.error&&String(r.error.code)==='23505'){
    let h;try{h=await sb.from('deposits').select(DEP_COLS).eq('booking_id',e.id).is('returned_at',null).limit(1);}catch(x){h={error:x};}
    if(h&&!h.error&&(h.data||[])[0])r={data:h.data,error:null};
  }
  if(say&&r&&r.error)S._wrRow=say;
  if(_writeErr(r,'deposit',()=>_depTake(e,bikeId,v)))return false;
  const d=(r.data||[])[0]||{...row,id:'dep-'+uid(),taken_at:new Date().toISOString(),returned_at:null,kept_amount:0,kept_reason:''};
  S._deps=[d,...(S._deps||[]).filter(x=>x.id!==d.id)];
  logAction(_lgw(()=>`${t('depTakenLog').replace('{0}',_money(v.amt,_NOISO)).replace('{1}',_depMethodName(v.m))}: #${e.queueNum??''} ${e.name||''}`),{k:'deposit',e:'booking',id:e.id,amt:v.amt});
  return true;
}
async function _depSettle(id,kept,why){
  const d=(S._deps||[]).find(x=>x.id===id);
  const patch={returned_at:new Date().toISOString(),returned_by_name:(_opName()||'').slice(0,60)||null,kept_amount:kept>0?kept:0,kept_reason:kept>0?String(why||'').slice(0,300):''};
  let r;try{r=await sb.from('deposits').update(patch).eq('id',id).is('returned_at',null).select(DEP_COLS);}catch(x){r={error:x};}
  if(_writeErr(r,'deposit return',()=>_depSettle(id,kept,why)))return false;
  // No row came back: another device settled it first. What it recorded stands (read again), and
  // this device logs nothing: its own patch was put on the row here and logged as its settle.
  // 'taken' (full review 2026-12-22): the caller does not say its own outcome, and when the other device recorded another one
  // (returned in full where this one kept a part, or the reverse) what stands is said.
  if(Array.isArray(r.data)&&!r.data.length){
    await _depLoad(true);
    const n=(S._deps||[]).find(x=>x.id===id),nk=n&&n.returned_at?Number(n.kept_amount)||0:null;
    if(nk!=null&&Math.abs(nk-(kept>0?kept:0))>0.004)toast(`${t('depWord')}${n.customer_name?' · '+n.customer_name:''}: ${t('qYPayElsewhere').replace('{0}',nk>0?t('depStateKept').replace('{0}',_money(nk,_NOISO)):t('depStateBack'))}`,'error');
    return'taken';
  }
  if(d)Object.assign(d,(r.data||[])[0]||patch);
  S._deps=(S._deps||[]).slice();
  const who=d?` · ${d.customer_name||''}`:'';
  logAction(_lgw(()=>kept>0?`${t('depKeptLog').replace('{0}',_money(kept,_NOISO))}${who} · ${String(why||'').slice(0,80)}`:`${t('depReturnedLog')}${who}`),{k:'deposit',e:'booking',id:d?d.booking_id:id,amt:kept>0?kept:0});
  return true;
}
// Undo return: the deposit that return settled is held again (full review 2026-12-22, app53-2). The undo left it recorded
// as returned (or part kept), so the real return later asked nothing about it. The database lets only an admin change a
// settled deposit (_deposit_stamp): a row that comes back still settled is said in words.
async function _depReopen(id){
  let r;try{r=await sb.from('deposits').update({returned_at:null,returned_by_name:null,kept_amount:0,kept_reason:''}).eq('id',id).not('returned_at','is',null).select(DEP_COLS);}catch(x){r={error:x};}
  if(_writeErr(r,'deposit reopen',()=>_depReopen(id)))return false;
  const n=(r.data||[])[0];if(!n)return true; // not settled (the settle never landed, or another device reopened it)
  const d=(S._deps||[]).find(x=>x.id===id);
  if(d)Object.assign(d,n);S._deps=(S._deps||[]).slice();
  if(n.returned_at){toast(t('depReopenNo'),'warning');return false;}
  logAction(_lgw(()=>`${t('depReopenedLog')}${n.customer_name?' · '+n.customer_name:''}`),{k:'deposit',e:'booking',id:n.booking_id,amt:Number(n.amount)||0});
  return true;
}
// A held deposit settled outside the return (a bulk return, the night's summary): Return, or keep part.
function _depSettleOpen(id,after){
  const d=(S._deps||[]).find(x=>x.id===id&&!x.returned_at);if(!d)return;
  S._depS={id,keep:false,amt:'',why:'',busy:false,after:after||null,ret:document.activeElement};
  _depSettleDraw();
}
function _depSettleDraw(){
  const P=S._depS;let m=document.getElementById('dep-modal');
  if(!P){if(m){m.style.display='none';m.innerHTML='';}return;}
  const d=(S._deps||[]).find(x=>x.id===P.id);if(!d){S._depS=null;return _depSettleDraw();}
  if(!m){m=document.createElement('div');m.id='dep-modal';document.body.appendChild(m);}
  const a=document.getElementById('dep-amt'),w=document.getElementById('dep-why');if(a)P.amt=a.value;if(w)P.why=w.value;
  const b=(v,l)=>`<button type="button" class="toggle-btn dk-f1${P.keep===v?' active':''}" aria-pressed="${P.keep===v}" data-on-click="${_on('_depSettleKeep',v)}">${t(l)}</button>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__depBg',_EV,_EL)}"><div class="confirm-box dep-box" role="dialog" aria-modal="true" aria-labelledby="dep-title">
    <div class="chrome-dh10"><div class="chrome-dt" id="dep-title">${esc(t('depSettleTitle'))} · <bdi>${esc(d.customer_name||'')}</bdi></div>
      <button data-on-click="${_on('_depSettleClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody">
      <div class="dep-line">${esc(t('depHeldLine').replace('{0}',_money(d.amount,_NOISO)).replace('{1}',_depMethodName(d.method)))}${d.ref?` · <bdi>${esc(d.ref)}</bdi>`:''}</div>
      <div role="group" aria-label="${esc(t('depSettleTitle'))}" class="dk-rt-grp">${b(false,'depReturn')}${b(true,'depKeepPart')}</div>
      ${P.keep?`<div class="ret-dep-keep"><input id="dep-amt" type="text" data-num inputmode="decimal" min="1" max="${esc(String(d.amount))}" aria-label="${esc(t('depKeepAmt'))}" placeholder="${esc(t('depKeepAmt'))}" value="${esc(P.amt||'')}">
        <input id="dep-why" type="text" maxlength="300" aria-label="${esc(t('depKeepWhy'))}" placeholder="${esc(t('depKeepWhy'))}" value="${esc(P.why||'')}"></div>`:''}
    </div>
    <div class="chrome-dact"><button class="btn-secondary" data-on-click="${_on('_depSettleClose')}">${t('closeBtn')}</button>
      <button class="btn-primary" id="dep-go" data-on-click="${_on('_depSettleGo')}"${P.busy?' disabled':''}>${t(P.keep?'depKeepPart':'depReturn')}</button></div>
  </div></div>`;
}
function _on__depBg(event,el){if(event.target===el)_depSettleClose();}
function _depSettleKeep(v){const P=S._depS;if(!P)return;P.keep=!!v;_depSettleDraw();}
function _depSettleClose(){const P=S._depS;S._depS=null;_depSettleDraw();if(P&&P.ret&&P.ret.focus)try{P.ret.focus();}catch(_){}}
async function _depSettleGo(){
  const P=S._depS;if(!P||P.busy)return;
  const d=(S._deps||[]).find(x=>x.id===P.id);if(!d)return _depSettleClose();
  const a=document.getElementById('dep-amt'),w=document.getElementById('dep-why');if(a)P.amt=a.value;if(w)P.why=w.value;
  let kept=0,why='';
  if(P.keep){
    kept=Math.round((parseFloat(_asciiDigits(String(P.amt||'')))||0)*100)/100;why=String(P.why||'').trim();
    if(!(kept>0&&kept<=Number(d.amount))){if(a){_fieldErr(a,t('depKeepAmtErr').replace('{0}',_money(d.amount,_NOISO)));a.focus();}return;}
    if(!why){if(w){_fieldErr(w,t('depKeepWhyErr'));w.focus();}return;}
  }
  P.busy=true;_depSettleDraw();
  const ok=await _depSettle(d.id,kept,why);
  if(S._depS!==P)return;
  P.busy=false;
  if(!ok){_depSettleDraw();return;}
  if(ok!=='taken')toast(t(kept>0?'depKeptToast':'depReturnedToast'));
  const after=P.after;_depSettleClose();
  if(after&&typeof window[after]==='function')try{window[after]();}catch(_){}
}

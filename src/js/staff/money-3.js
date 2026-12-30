// A ride's till is its night's; the shop's is the newest still open, whatever its day (the staff review,
// 2026-10-28, js23-3): one opened before midnight was looked for under the new day, so it could never be
// counted or closed and a second one opened beside it.
// A ride's till is its DAY's, whichever ride of the day opened it (bug hunt 2026-11-10, app40-4): it counts the day's other
// rides in (_tillTake), so a second ride the same day looked for its own, found none, and opened a second till that expected
// the whole day's cash again.
async function _tillOpenRow(c){
  let q=sb.from('till_sessions').select('*').is('closed_at',null);
  q=c.sid?q.eq('day',c.day).not('session_id','is',null):q.is('session_id',null);
  return q.order('opened_at',{ascending:false}).limit(1);
}
// The tills of the same day (the rides', or the shop's) closed before this one opened (bug hunt 2026-11-11, app43-1): _tillTake
// counts the whole day, so a till opened after another was closed expected that one's cash again and was recorded short by it.
// What each counted (its expected cash less its float, and its card expected) left the drawer with it.
// to: when the last of them closed (none: -Infinity), where this till's own sales start (_tillZ). One closed after this till did is not before it.
async function _tillPriorRead(c,row){
  if(!row||!row.opened_at)return{cash:0,card:0,n:0,to:-Infinity};
  let q=sb.from('till_sessions').select('id,float,expected_cash,card_expected,closed_at').eq('day',row.day||c.day).not('closed_at','is',null).lt('opened_at',row.opened_at);
  q=c.sid?q.not('session_id','is',null):q.is('session_id',null);
  let r;try{r=await q;}catch(e){r={error:e};}
  if(!r||r.error)return{error:(r&&r.error)||{message:'failed'}};
  const L=(r.data||[]).filter(x=>x.id!==row.id&&x.expected_cash!=null),r2=n=>Math.round(n*100)/100;
  let mv;try{mv=await _tillMvRead(L.map(x=>x.id));}catch(e){return{error:e};} // cash moved in or out of those drawers is no takings
  return{cash:r2(L.reduce((n,x)=>n+(Number(x.expected_cash)||0)-(Number(x.float)||0),0)-_tillMvNet(mv)),card:r2(L.reduce((n,x)=>n+(Number(x.card_expected)||0),0)),n:L.length,
    to:Math.max(-Infinity,...L.map(x=>Date.parse(x.closed_at)).filter(n=>Number.isFinite(n)&&!(row.closed_at&&n>Date.parse(row.closed_at))))};
}
// The shop's till as the database works it out (full review 2026-12-22, app67-7): one left open past midnight takes the
// sales after midnight too, until it closes, and the next one leaves them out. The page shows the database's own figure and
// asks the count and the close for the same one (night / p_night), so what is shown is what is stored. A database before
// 20261225200000, or a read that failed: the day's takings as before, on both sides (T.srv null).
async function _tillSrvRead(T){
  let srv=null;
  if(T.c.shop&&T.row&&T.row.id&&!S._tillSrvOff){
    let r;try{r=await sb.rpc('_till_expected',{p_id:T.row.id,p_night:true});}catch(e){r={error:e};}
    if(r&&r.error&&_rpcAbsent(r.error))S._tillSrvOff=true;
    const x=r&&!r.error?(Array.isArray(r.data)?r.data[0]:r.data):null;
    if(x&&x.cash!=null&&isFinite(x.cash))srv={cash:Number(x.cash),card:Number(x.card)||0};
  }
  T.srv=srv;
}
// Cash taken out of an open drawer or added to it (till_moves, 20261226100000): to the safe, a pay-out, more float. The
// database counts them in _till_expected; the page adds the same sum to what it shows. null: a database before the table,
// and then nothing of it shows (no buttons, no count by notes, no rule for a difference).
async function _tillMvRead(ids){
  if(S._tillMvOff)return null;
  if(!ids.length)return[];
  let r;try{r=await sb.from('till_moves').select('id,till_id,kind,amount,reason,by_name,approved_by,at').in('till_id',ids).order('at').limit(1000);}catch(e){r={error:e};}
  if(!r||r.error){if(r&&_absent(r.error)){S._tillMvOff=true;return null;}throw(r&&r.error)||{message:'failed'};}
  return r.data||[];
}
function _tillMvNet(l){return Math.round((l||[]).reduce((n,m)=>n+(m.kind==='float_add'?1:-1)*(Number(m.amount)||0),0)*100)/100;}
function _tillMvName(k){return t(k==='drop'?'tillMvDrop':k==='payout'?'tillMvPay':'tillCashIn');}
// Whoever counts the drawer does not see what it should hold until it is closed (enhancement staff-ops-1): anybody who may
// change Sales but an admin. An account that only looks (the Owner role) counts nothing and sees the figures as before.
function _tillBlind(){return !isAdmin()&&_editOk('cashier');}
// What the last count left in the drawer of the same kind (the rides', or the shop's), with when and who (the owner, 2026-12-30):
// Opening cash starts from it. A till never closed gives its newest count, with the cash moved after it. null: never counted,
// or it could not be read: the box is empty and staff type the amount.
async function _tillLeft(c){
  try{
    let q=sb.from('till_sessions').select('id,day,closed_at,closed_by_name,counted_cash');
    q=c.sid?q.not('session_id','is',null):q.is('session_id',null);
    const r=await q.order('opened_at',{ascending:false}).limit(5);if(!r||r.error)return null;
    const l=r.data||[],out=l.filter(x=>x.closed_at&&x.counted_cash!=null).map(x=>({at:x.closed_at,by:x.closed_by_name,cash:Number(x.counted_cash)}));
    const open=l.filter(x=>!x.closed_at).map(x=>x.id);
    if(open.length){
      const k=await sb.from('till_counts').select('till_id,at,counted_by_name,counted_cash').in('till_id',open).order('at',{ascending:false}).limit(20),n=k&&!k.error&&(k.data||[])[0];
      if(n){const mv=(await _tillMvRead([n.till_id]))||[];out.push({at:n.at,by:n.counted_by_name,cash:Math.max(0,Number(n.counted_cash)+_tillMvNet(mv.filter(m=>Date.parse(m.at)>Date.parse(n.at))))});}
    }
    return out.filter(x=>isFinite(x.cash)).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0]||null;
  }catch(_){return null;}
}
function _tillLeftIn(event,el){
  const T=S._till,d=document.getElementById('mny-till-ld');if(!T||!T.left||!d)return;
  const n=parseFloat(_asciiDigits(String(el.value)));
  d.innerHTML=Number.isFinite(n)&&Math.round((n-T.left.cash)*100)?' · '+_tillVar(n-T.left.cash):'';
}
// This till's takings: the day's, less what the tills closed before it already counted (T.prior, _tillPriorRead).
function _tillNet(T){
  const take=_tillTake(T.c),p=T.prior;
  if(T.srv&&T.row)return{...take,cash:Math.round((T.srv.cash-(Number(T.row.float)||0)-_tillMvNet(T.mv))*100)/100,card:T.srv.card,dep:0,unk:0}; // the shop's, net of the earlier ones already
  if(p&&p.n){take.cash=Math.round((take.cash-p.cash)*100)/100;take.card=Math.round((take.card-p.card)*100)/100;}
  return take;
}
async function recordDrawerCount(sid){
  if(sid&&typeof sid!=='string')sid=null; // called from a handler with an event
  const c=_tillCtx(sid);
  // Its own state, checked after every wait (bug hunt 2026-11-10, app40-8): the dialog closed while it loads stays closed
  // (_mnyClose drops S._till), and two calls for two rides never put one ride's till in the other's dialog. Nor is it drawn
  // over a question waiting in the same host (S._mnyRes).
  const T={c,row:null,counts:[],mv:null,busy:true,err:null,mode:'',last:null,f:{},den:null,over:false};S._till=T;
  const gone=()=>S._till!==T||!!S._mnyRes;
  _tillDraw();
  if(_depOn())await _depLoad(true).catch(()=>{}); // cash deposits held are in the drawer
  if(gone())return;
  let r;try{r=await _tillOpenRow(c);}catch(e){r={error:e};}
  if(gone())return;
  if(r.error&&_absent(r.error)){S._till=null;_mnyClose();return _drawerCountLegacy(c);}
  T.busy=false;
  if(r.error){T.err=_errMessage(r.error);_tillDraw();return;}
  T.row=(r.data||[])[0]||null;
  if(T.row&&c.shop&&T.row.day&&T.row.day!==c.day)T.c={...c,day:T.row.day,label:`${t('tillShopCtx')} · ${shortDate(T.row.day)}`}; // an older shop till counts its own day's takings
  else if(T.row&&!c.shop&&T.row.session_id&&T.row.session_id!==c.sid)T.c={...c,sid:T.row.session_id}; // the day's till another ride opened
  if(T.row){try{const k=await sb.from('till_counts').select('id,at,counted_by_name,counted_cash,expected_cash,note').eq('till_id',T.row.id).order('at');if(!k.error)T.counts=k.data||[];}catch(_){}}
  if(gone())return;
  if(!await _tillMvLoad(T)||gone())return;
  if(T.row){const p=await _tillPriorRead(T.c,T.row);if(gone())return;if(p.error){T.err=_errMessage(p.error);_tillDraw();return;}T.prior=p;} // never a count against the whole day's takings
  else T.left=await _tillLeft(T.c);
  if(gone())return;
  await _cwLoad(true);
  await _tillSrvRead(T);
  if(gone())return; // closed, or another till opened, while the counts were read
  _tillDraw();
}
// The open till's moves; false: they could not be read (said), and a count without them would come out wrong.
async function _tillMvLoad(T){
  try{T.mv=await _tillMvRead(T.row?[T.row.id]:[]);return true;}
  catch(e){if(S._till===T){T.busy=false;T.err=_errMessage(e);_tillDraw();}return false;}
}
// Before the till tables: what the drawer held, into the action log (2026-09).
async function _drawerCountLegacy(c){
  if(c.shop&&!_shopSales(c.day).length&&!allSessions().length){toast(t('errSelectSession'),'error');return;}
  const _tk=_tillTake(c),exp=Math.round((_tk.cash+(_tk.dep||0))*100)/100;
  const raw=await promptDialog({title:t('drawerCountTitle'),body:t('drawerCountBody').replace('{0}',String(exp)),value:'',numeric:true});
  if(raw===null)return;
  const _cv=parseFloat(_asciiDigits(raw));
  if(String(raw).trim()===''||!Number.isFinite(_cv)){toast(t('errFieldRequired'),'error');return;} // a blank box is not "counted 0"
  const counted=Math.round(_cv*100)/100,diff=Math.round((counted-exp)*100)/100;
  logAction(`${t('drawerCountTitle')} · ${c.shop?t('tillShopCtx'):shortDate(c.day)} · ${t('drawerExpected')} ${exp} · ${t('drawerCounted')} ${counted} · ${diff>=0?'+':''}${diff}`,{k:'till_count',e:c.shop?'till':'session',id:c.sid||c.day,amt:diff});
  toast(diff===0?t('drawerExactToast'):t('drawerDiffToast').replace('{0}',(diff>0?'+':'')+diff),diff===0?undefined:'warning');
  if(S.staffTab==='cashier')renderCashier();
}
function _tillVar(n){const v=Math.round((Number(n)||0)*100)/100;return`<span class="${v>0?'mny-over':v<0?'mny-short':'mny-exact'}">${v===0?t('tillExact'):(v>0?t('tillOver'):t('tillShort'))} ${_money(Math.abs(v))}</span>`;}
function _tillDraw(){
  const T=S._till;if(!T)return;
  const c=T.c,can=_editOk('cashier'),row=T.row,take=_tillNet(T);
  const fmtT=at=>at?_fmtD(new Date(at),{timeZone:KSA_TZ,hour:'2-digit',minute:'2-digit'}):'';
  let body='',foot=`<button type="button" class="btn-secondary" data-on-click="${_on("_mnyClose")}">${t('closeBtn')}</button>`;
  if(T.busy)body=_ldg();
  else if(T.err)body=`<div class="mny-empty">${esc(T.err)}</div>`;
  else if(T.last){ // just closed
    const L=T.last;
    body=`<div class="mny-sub">${t('tillDone')}</div>
      <dl class="mny-dl"><dt>${t('drawerExpected')}</dt><dd>${_money(L.expected_cash)}</dd><dt>${t('drawerCounted')}</dt><dd>${_money(L.counted_cash)}</dd><dt>${t('tillVariance')}</dt><dd>${_tillVar(L.counted_cash-L.expected_cash)}</dd>
      ${L.card_terminal_total!=null?`<dt>${t('tillCardTerm')}</dt><dd>${_money(L.card_terminal_total)} · ${t('tillCardExp')} ${_money(L.card_expected)}</dd>`:''}</dl>`;
    foot=`<button type="button" class="btn-secondary" data-on-click="${_on("_mnyClose")}">${t('closeBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on("_tillZ",L.id)}">${_artIcon('print',12)} ${t('tillZ')}</button>`;
  }else if(!row){
    body=`<div class="mny-sub">${t('tillNoneOpen').replace('{0}',esc(c.label))}</div>
      ${can?`<label class="mny-lbl" for="mny-till-float">${t('tillFloat')}</label><input id="mny-till-float" class="mny-in" type="text" data-num inputmode="decimal" min="0" step="0.5" value="${T.left?T.left.cash:''}"${T.left?` aria-describedby="mny-till-left" data-on-input="${_on('_tillLeftIn',_EV,_EL)}"`:''}>${T.left?`<div class="mny-note" id="mny-till-left">${esc(t('tillLeft').replace('{0}',[fmtStamp(T.left.at),T.left.by].filter(Boolean).join(' · ')).replace('{1}',_money(T.left.cash,{isolate:false})))}<span id="mny-till-ld" role="status"></span></div>`:''}`:`<div class="mny-note">${t('roMode')}</div>`}`;
    if(can)foot+=`<button type="button" class="btn-primary" data-on-click="${_on("_tillOpenGo")}">${t('tillOpen')}</button>`;
  }else if(T.mode){ // cash out of the drawer, or into it
    const out=T.mode!=='float_add';
    body=`${out?`<div class="filter-row" role="group" aria-label="${esc(t('tillCashOut'))}">${['drop','payout'].map(k=>`<button type="button" class="filter-pill${T.mode===k?' active':''}" aria-pressed="${T.mode===k}" data-on-click="${_on('_tillMode',k)}">${_tillMvName(k)}</button>`).join('')}</div>`:''}
      <label class="mny-lbl" for="mny-till-mva">${t('cwAmount')}</label><input id="mny-till-mva" class="mny-in" type="text" data-num inputmode="decimal" min="0" step="0.5" value="${esc(T.f.mva||'')}">
      <label class="mny-lbl" for="mny-till-mvr">${t(T.mode==='payout'?'bsvReason':'tillNotes')}</label><input id="mny-till-mvr" class="mny-in" type="text" maxlength="300" value="${esc(T.f.mvr||'')}">`;
    foot=`<button type="button" class="btn-secondary" data-on-click="${_on('_tillMode','')}">${t('sfsPBack')}</button><button type="button" class="btn-primary" data-on-click="${_on('_tillMvGo')}">${t(out?'tillCashOut':'tillCashIn')}</button>`;
  }else{
    const blind=_tillBlind(),exp=Math.round(((Number(row.float)||0)+take.cash+(take.dep||0)+_tillMvNet(T.mv))*100)/100;
    body=`<div class="mny-sub">${t('tillOpenedBy').replace('{0}',`<bdi>${esc(row.opened_by_name||_personName(row.opened_by)||'—')}</bdi>`).replace('{1}',esc(fmtT(row.opened_at)))}</div>
      ${blind?'':`<dl class="mny-dl"><dt>${t('tillFloat')}</dt><dd>${_money(row.float)}</dd><dt>${t('tillCashSales')}</dt><dd>${_money(take.cash)}</dd>${T.prior&&T.prior.n?`<dt>${t('tillEarlier')}</dt><dd>${_money(T.prior.cash)}</dd>`:''}${take.walCash||take.walCard?`<dt>${t('cwTillIncl')}</dt><dd>${_money((take.walCash||0)+(take.walCard||0))}</dd>`:''}${take.unk?`<dt class="mny-over">${t('mnyUnknown')}</dt><dd class="mny-over">${_money(take.unk)}</dd>`:''}${take.dep?`<dt>${t('depTillHeld')}</dt><dd>${_money(take.dep)}</dd>`:''}<dt>${t('drawerExpected')}</dt><dd><strong>${_money(exp)}</strong></dd><dt>${t('tillCardExp')}</dt><dd>${_money(take.card)}</dd></dl>`}
      ${T.mv&&T.mv.length?`<div class="mny-lbl">${t('tillMvTitle')}</div><ul class="mny-counts">${T.mv.map(m=>`<li>${esc(fmtT(m.at))} · ${_tillMvName(m.kind)} · ${_money(m.amount)} · <bdi>${esc(m.by_name||'')}</bdi>${m.reason?` · ${esc(m.reason)}`:''}</li>`).join('')}</ul>`:''}
      ${T.counts.length?`<div class="mny-lbl">${t('tillCounts')}</div><ul class="mny-counts">${T.counts.map(k=>`<li>${esc(fmtT(k.at))} · <bdi>${esc(k.counted_by_name||'')}</bdi> · ${_money(k.counted_cash)}${blind?'':` · ${_tillVar((Number(k.counted_cash)||0)-(Number(k.expected_cash)||0))}`}${k.note?` · ${esc(k.note)}`:''}</li>`).join('')}</ul>`:''}
      ${can?`${T.mv?`<div class="filter-row mny-till-mv"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_tillMode','drop')}">${t('tillCashOut')}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_tillMode','float_add')}">${t('tillCashIn')}</button></div>`:''}
      ${T.over?`<div class="mny-over mny-till-over" role="alert">${t('tillRecount')}</div>`:''}
      <div class="mny-grid2">
        <label class="mny-fld"><span>${t('drawerCounted')}</span><input id="mny-till-cash" class="mny-in" type="text" data-num inputmode="decimal" min="0" step="0.5" value="${esc(T.f.cash||'')}"${T.den?' readonly':''}></label>
        <label class="mny-fld"><span>${t('tillCardTerm')}</span><input id="mny-till-card" class="mny-in" type="text" data-num inputmode="decimal" min="0" step="0.5" value="${esc(T.f.card||'')}"></label>
      </div>
      ${T.mv?`<button type="button" class="btn-sm btn-secondary" aria-expanded="${!!T.den}"${T.den?' aria-controls="mny-till-den"':''} data-on-click="${_on('_tillDenTog')}">${t('tillByNotes')}</button>${T.den?_tillDenHtml(T.den):''}`:''}
      <label class="mny-lbl" for="mny-till-notes">${t('tillNotes')}</label><input id="mny-till-notes" class="mny-in" type="text" maxlength="300" value="${esc(T.f.notes||'')}">`:`<div class="mny-note">${t('roMode')}</div>`}`;
    if(can)foot+=`<button type="button" class="btn-secondary" data-on-click="${_on("_tillCountGo")}">${t('drawerCountBtn')}</button><button type="button" class="btn-primary" data-on-click="${_on("_tillCloseGo")}">${t('tillClose')}</button>`;
  }
  _mnyOpen(_mnyFrame('mny-till-t',`${t('tillTitle')} · <bdi>${esc(c.label)}</bdi>`,body,foot),T.busy?'.mny-x':'input,.btn-primary');
}
function _tillNum(id,req){const el=document.getElementById(id);const raw=el?String(el.value).trim():'';if(raw===''){if(req&&el){_fieldErr(el,t('errFieldRequired'));el.focus();}return req?null:undefined;}const v=parseFloat(_asciiDigits(raw));if(!Number.isFinite(v)||v<0){if(el){_fieldErr(el,t('errFieldRequired'));el.focus();}return null;}return Math.round(v*100)/100;}
// What is typed in the open till, kept over a redraw (the count by notes, the cash moves, a refusal).
function _tillKeep(T){
  const v=id=>{const el=document.getElementById(id);return el?String(el.value):null;};
  [['cash','mny-till-cash'],['card','mny-till-card'],['notes','mny-till-notes'],['mva','mny-till-mva'],['mvr','mny-till-mvr']].forEach(([k,id])=>{const x=v(id);if(x!=null)T.f[k]=x;});
}
function _tillMode(m){const T=S._till;if(!T||!T.row||T.busy)return;_tillKeep(T);if(!m||!T.mode)T.f.mva=T.f.mvr='';T.mode=m;_tillDraw();}
// Cash out of the drawer or into it, through the database (till_move_add): it names who and when, and a pay-out over the
// difference Settings allows needs a manager's PIN. The id is this form's, so a second send after a lost answer is one move.
async function _tillMvGo(){
  const T=S._till;if(!T||!T.row||!T.mode||T.busy)return;
  const amt=_tillNum('mny-till-mva',true);if(amt==null)return;
  if(!(amt>0)){const el=document.getElementById('mny-till-mva');_fieldErr(el,t('errFieldRequired'));el.focus();return;}
  const re=document.getElementById('mny-till-mvr'),why=String((re||{}).value||'').trim().slice(0,300);
  if(T.mode==='payout'&&!why){_fieldErr(re,t('errFieldRequired'));re.focus();return;}
  _tillKeep(T);T.busy=true;
  const kind=T.mode,sig=[kind,amt,why].join('|');if(!T.mvId||T.mvSig!==sig){T.mvId=_opId();T.mvSig=sig;}
  const opt={kind:'till',amount:amt,force:true};
  const send=a=>sb.rpc('till_move_add',{p_till:T.row.id,p_kind:kind,p_amount:amt,p_reason:why||null,p_by_name:(_opName()||'').slice(0,60)||null,p_id:T.mvId,...a});
  let r;try{r=await send({});}catch(e){r={error:e};}
  if(r&&r.error&&/MANAGER_REQUIRED/.test(String(r.error.message||''))){
    if(!await _pinApprove(_tillMvName(kind),opt)){T.busy=false;return;}
    try{r=await send(_pinArgs(opt));}catch(e){r={error:e};}
    _pinOk={name:'',at:0,token:null}; // spent on this one
  }
  T.busy=false;
  if(r&&r.error&&!_rpcAbsent(r.error)&&/MANAGER_REQUIRED/.test(String(r.error.message||''))){toast(_rpcSay(r.error),'error');return;}
  if(_writeErr(r,'till move'))return;
  if(S._till!==T)return;
  if(!(r.data&&r.data.ok)){toast(t('tillGone'),'warning');return recordDrawerCount(T.c.sid||SHOP_CTX);}
  if(r.data.row&&!T.mv.some(m=>m.id===r.data.row.id))T.mv.push(r.data.row);
  T.mvId=null;T.mode='';T.f.mva=T.f.mvr='';
  logAction(`${_tillMvName(kind)} · ${T.c.label} · ${_money(amt,_NOISO)}${why?' · '+why:''}`,{k:'till_move',e:'till',id:T.row.id,amt:kind==='float_add'?amt:-amt});
  await _tillSrvRead(T);if(S._till!==T)return;
  _tillDraw();
}
// The count by notes and coins (staff-ops-3): how many of each, and the coins' total; their sum is the counted cash.
const TILL_NOTES=[500,200,100,50,20,10,5,1];
function _tillDenHtml(d){
  return`<div class="mny-den" id="mny-till-den">${[...TILL_NOTES,'c'].map(n=>`<label class="mny-fld"><span>${n==='c'?t('tillCoins'):`<bdi dir="ltr">${n}</bdi>`}</span><input class="mny-in" type="text" inputmode="${n==='c'?'decimal':'numeric'}" dir="ltr" maxlength="7" data-den="${n}" value="${d[n]!=null?esc(String(d[n])):''}" data-on-input="${_on('_tillDenIn')}"></label>`).join('')}</div>`;
}
function _tillDenIn(){
  const T=S._till;if(!T||!T.den)return;
  const d={};let sum=0;
  document.querySelectorAll('#mny-till-den [data-den]').forEach(el=>{
    const k=el.getAttribute('data-den'),n=parseFloat(_asciiDigits(String(el.value)));if(!Number.isFinite(n)||n<=0)return;
    const q=k==='c'?Math.round(n*100)/100:Math.floor(n);if(!q)return;d[k]=q;sum+=k==='c'?q:q*Number(k);
  });
  T.den=d;const c=document.getElementById('mny-till-cash');if(c)c.value=T.f.cash=Object.keys(d).length?String(Math.round(sum*100)/100):'';
}
function _tillDenTog(){const T=S._till;if(!T||T.busy)return;_tillKeep(T);if(T.den)T.den=null;else{T.den={};T.f.cash='';}_tillDraw();const f=document.querySelector(T.den?'#mny-till-den input':'#mny-till-cash');if(f)f.focus();}
function _tillDenTxt(d){if(!d||typeof d!=='object')return'';const l=TILL_NOTES.filter(n=>Number(d[n])>0).map(n=>`${n} × ${Number(d[n])}`);if(Number(d.c)>0)l.push(`${t('tillCoins')} ${Number(d.c)}`);return l.join(' · ');}
function _tillDenArg(T){return T.mv&&T.den&&Object.keys(T.den).length?T.den:null;}
async function _tillOpenGo(){
  const T=S._till;if(!T||T.row||T.busy)return;
  const fl=_tillNum('mny-till-float',true);if(fl==null)return;
  T.busy=true;
  // One till a ride day (app40-4, _tillOpenRow): one another ride of the day opened since this dialog was drawn is this one.
  // The database's one-open-till rule is per ride, so it would have taken a second.
  let ex=null;try{ex=await _tillOpenRow(T.c);}catch(_){}
  if(S._till!==T)return;
  if(ex&&!ex.error&&(ex.data||[]).length){T.busy=false;toast(t('tillAlreadyOpen'),'warning');return recordDrawerCount(T.c.sid||SHOP_CTX);}
  const r=await sb.from('till_sessions').insert({id:_opId(),day:T.c.day,session_id:T.c.sid,float:fl,opened_by_name:(_opName()||'').slice(0,60)||null}).select('*');
  T.busy=false;
  if(r.error&&_errKind(r.error)==='dup'){toast(t('tillAlreadyOpen'),'warning');return recordDrawerCount(T.c.sid||SHOP_CTX);}
  if(_writeErr(r,'open till')){_tillDraw();return;}
  T.row=(r.data||[])[0]||{float:fl,opened_at:new Date().toISOString(),opened_by_name:_opName()};
  logAction(`${t('tillOpened')} · ${T.c.label} · ${t('tillFloat')} ${_money(fl,_NOISO)}${T.left?` · ${t('tillLeft').replace('{0}',[fmtStamp(T.left.at),T.left.by].filter(Boolean).join(' · ')).replace('{1}',_money(T.left.cash,_NOISO))}`:''}`,{k:'till_open',e:'till',id:T.row.id,amt:fl});
  toast(t('tillOpened'));
  // A till opened after another of the day was closed: that one's takings are not in this drawer (app43-1)
  const p=await _tillPriorRead(T.c,T.row);if(S._till!==T)return;
  if(p.error)T.err=_errMessage(p.error);else T.prior=p;
  if(!await _tillMvLoad(T)||S._till!==T)return;
  await _tillSrvRead(T);if(S._till!==T)return;
  _tillDraw();
}
async function _tillCountGo(){
  const T=S._till;if(!T||!T.row||T.busy)return;
  const cash=_tillNum('mny-till-cash',true);if(cash==null)return;
  const note=(document.getElementById('mny-till-notes')||{}).value||'',den=_tillDenArg(T);
  _tillKeep(T);T.busy=true;
  try{await _cwLoad(true);}catch(_){} // another desk's wallet money is in this drawer too, as at the close (bug hunt 2026-11-18, app47-3)
  await _tillSrvRead(T);
  if(S._till!==T||!T.row){T.busy=false;return;}
  const _tk=_tillNet(T),exp=Math.round(((Number(T.row.float)||0)+_tk.cash+(_tk.dep||0)+_tillMvNet(T.mv))*100)/100;
  const r=await sb.from('till_counts').insert({till_id:T.row.id,counted_cash:cash,expected_cash:exp,counted_by_name:(_opName()||'').slice(0,60)||null,note:String(note).slice(0,300),...(T.srv?{night:true}:{}),...(den?{denoms:den}:{})}).select('id,at,counted_by_name,counted_cash,expected_cash,note');
  T.busy=false;
  if(_writeErr(r,'till count')){_tillDraw();return;}
  T.counts.push((r.data||[])[0]||{at:new Date().toISOString(),counted_by_name:_opName(),counted_cash:cash,expected_cash:exp,note});
  // what the count is checked against is the database's (bug hunt 2026-11-18, sql14-2): it works it out for anyone but an admin
  const k0=(r.data||[])[0],ex=k0&&k0.expected_cash!=null&&isFinite(k0.expected_cash)?Number(k0.expected_cash):exp;
  const diff=Math.round((cash-ex)*100)/100;
  logAction(`${t('drawerCountTitle')} · ${T.c.label} · ${t('drawerExpected')} ${ex} · ${t('drawerCounted')} ${cash} · ${diff>=0?'+':''}${diff}`,{k:'till_count',e:'till',id:T.row.id,amt:diff});
  T.f.cash=T.f.notes='';if(T.den)T.den={};
  if(!_tillBlind())toast(diff===0?t('drawerExactToast'):t('drawerDiffToast').replace('{0}',(diff>0?'+':'')+diff),diff===0?undefined:'warning');
  _tillDraw();
}
async function _tillCloseGo(){
  const T=S._till;if(!T||!T.row||T.busy)return;
  // What was typed, read at the tap; then busy before the first wait (bug hunt 2026-11-10, app40-9): a second tap while the
  // wallets were read sent a second close, which found the till closed, said it was gone and threw away this close's summary.
  const cash=_tillNum('mny-till-cash',true);if(cash==null)return;
  const card=_tillNum('mny-till-card',false);if(card===null)return;
  const notes=String((document.getElementById('mny-till-notes')||{}).value||'').slice(0,500),den=_tillDenArg(T);
  if(T.over&&!notes.trim()){const el=document.getElementById('mny-till-notes');_fieldErr(el,t('tillWhyDiff'));el.focus();return;} // counted again after a difference over the limit: why
  _tillKeep(T);T.busy=true;
  try{await _cwLoad(true);}catch(_){} // another desk's wallet money is in this drawer too
  await _tillSrvRead(T);
  if(S._till!==T||!T.row){T.busy=false;return;}
  const take=_tillNet(T),exp=Math.round(((Number(T.row.float)||0)+take.cash+(take.dep||0)+_tillMvNet(T.mv))*100)/100;
  const patch={closed_at:new Date().toISOString(),closed_by_name:(_opName()||'').slice(0,60)||null,expected_cash:exp,counted_cash:cash,card_expected:take.card,card_terminal_total:card===undefined?null:card,notes};
  // Closed by the database, which works out the expected cash and card itself (bug hunt 2026-11-18, sql14-2: till_close): the
  // cashier being checked no longer sends the figure they are checked against. Where it is missing, the update as before.
  const send=a=>sb.rpc('till_close',{p_id:T.row.id,p_counted:cash,p_card:patch.card_terminal_total,p_notes:notes,p_by_name:patch.closed_by_name,...(T.srv?{p_night:true}:{}),...(den?{p_denoms:den}:{}),...a});
  let r;try{r=await send({});}catch(e){r={error:e};}
  // More than Settings allows between the count and the drawer (staff-ops-1): the first time, count once more; after that, why
  // (in the notes) and a manager's PIN. The database keeps each refused count.
  if(r&&!r.error&&r.data&&r.data.reason==='OVER'){
    const first=!T.over;T.over=true;
    if(S._till!==T){T.busy=false;return;}
    if(first){T.busy=false;T.f.cash='';if(T.den)T.den={};_tillDraw();const el=document.getElementById('mny-till-cash');if(el)el.focus();return;}
    const opt={kind:'till',amount:0,force:true};
    if(!await _pinApprove(t('tillClose'),opt)){T.busy=false;return;}
    try{r=await send(_pinArgs(opt));}catch(e){r={error:e};}
    _pinOk={name:'',at:0,token:null};
    if(r&&!r.error&&r.data&&r.data.reason==='OVER'){T.busy=false;toast(t('mgrNeededMsg'),'error');return;}
  }
  if(r.error&&_rpcAbsent(r.error))r=await sb.from('till_sessions').update(patch).eq('id',T.row.id).is('closed_at',null).select('*');
  else if(!r.error)r={data:r.data&&r.data.ok&&r.data.row?[r.data.row]:[],error:null}; // {ok:false, reason:'CLOSED'}: closed already
  T.busy=false;
  if(_writeErr(r,'close till')){_tillDraw();return;}
  if(!(r.data||[]).length){if(T.last){_tillDraw();return;}toast(t('tillGone'),'warning');return recordDrawerCount(T.c.sid||SHOP_CTX);}
  T.last={...T.row,...r.data[0]};T.row=null;
  // History > Till's copy of this till, closed now (app40-2): it read open, and the Z-report printed from it
  {const H=S._tillH;if(H&&Array.isArray(H.rows)){const i=H.rows.findIndex(x=>x.id===T.last.id);if(i>=0)H.rows[i]=T.last;}}
  const ex=T.last.expected_cash!=null&&isFinite(T.last.expected_cash)?Number(T.last.expected_cash):exp; // the database's figure
  const diff=Math.round((cash-ex)*100)/100;
  logAction(`${t('tillClose')} · ${T.c.label} · ${t('drawerExpected')} ${ex} · ${t('drawerCounted')} ${cash} · ${diff>=0?'+':''}${diff}`,{k:'till_close',e:'till',id:T.last.id,amt:diff});
  toast(diff===0?t('drawerExactToast'):t('drawerDiffToast').replace('{0}',(diff>0?'+':'')+diff),diff===0?undefined:'warning');
  _tillDraw();
  if(S.staffTab==='history'&&S.histView==='till')_tillHistLoad();
}
// History > Till: every till of the range, the over/short per person and per night, a Z-report each.
function _tillH(){return S._tillH||(S._tillH={from:fmtDate(new Date(Date.now()-29*864e5)),to:todayStr(),rows:null,busy:false,err:null,key:''});}
async function _tillHistLoad(){
  const H=_rangeFix(_tillH(),29),R=_rngOrd(H),key=H.from+'~'+H.to;H.key=key;H.busy=true;_tillHistDraw(true); // a cleared date box takes the default, not day=gte. (app40-10)
  // Pages of 1000 (bug hunt 2026-11-18, app47-4): one read stopped at 500 tills without a word, and the over/short per
  // person and per night came out short. Cut, the page says so.
  let r;try{r=await _pagedCap(()=>sb.from('till_sessions').select('*').gte('day',R.from).lte('day',R.to),'id',false,10);}catch(e){r={error:e};}
  await _staffPeopleLoad();
  if(H.key!==key)return;
  H.busy=false;
  if(r.error){H.err=_absent(r.error)?t('auNoDb'):_errMessage(r.error);H.rows=[];H.cut=false;}
  else{H.err=null;H.cut=!!r.cut;H.rows=(r.data||[]).sort((a,b)=>String(b.day).localeCompare(String(a.day))||String(b.opened_at||'').localeCompare(String(a.opened_at||'')));}
  _tillHistDraw(true);
}
function _tillCtxName(row){if(!row.session_id)return t('tillShopCtx');const s=_sessDisp(row.session_id);return s?`${dayLabel(s.day)} ${shortDate(s.session_date||s.id)}`:shortDate(row.day);}
function _tillHistDraw(noLoad){
  const h=document.getElementById('mny-host');if(!h)return;
  const H=_tillH();
  if(!noLoad&&(H.rows==null||H.key!==H.from+'~'+H.to)&&!H.busy){_tillHistLoad();return;}
  const rows=H.rows||[],closed=rows.filter(r=>r.closed_at&&r.counted_cash!=null);
  if(H.rows&&!H.busy&&!H.err)_rpRun('z',()=>{const r=closed[0]||rows[0];if(r)return _tillZ(r.id);toast(t('anCsvEmpty'),'info');}); // Reports' card: the last till closed
  const v=r=>Math.round(((Number(r.counted_cash)||0)-(Number(r.expected_cash)||0))*100)/100;
  const byStaff={},byNight={};
  closed.forEach(r=>{const who=r.closed_by_name||_personName(r.closed_by)||'—';const a=byStaff[who]||(byStaff[who]={n:0,v:0});a.n++;a.v+=v(r);const b=byNight[r.day]||(byNight[r.day]={n:0,v:0});b.n++;b.v+=v(r);});
  h.innerHTML=`<div class="mny-wrap">
    <div class="mny-h"><h3 class="mny-h3">${t('tillTitle')}</h3><span class="mny-note">${t('tillSub')}</span></div>
    <div class="mny-filters">${_rngFields('_tillH','_tillHistLoad')}
      ${_editOk('cashier')?`<button type="button" class="btn-primary" data-on-click="${_on("recordDrawerCount")}">${t('tillTitle')}</button>`:''}</div>
    ${H.busy?_ldg(rows.length):''}
    ${H.err?_loadErr(esc(H.err),_on('_tillHistLoad')):''}${H.cut&&!H.busy?`<div class="mny-note">${t('bh28ReadCut')}</div>`:''}
    ${rows.length?`<div class="mny-tw"><table class="t-cards mny-t"><thead><tr><th>${t('colDate')}</th><th>${t('tillCtx')}</th><th>${t('tillOpenedByCol')}</th><th>${t('tillFloat')}</th><th>${t('drawerExpected')}</th><th>${t('drawerCounted')}</th><th>${t('tillVariance')}</th><th>${t('tillCardTerm')}</th><th>${t('tillClosedBy')}</th><th></th></tr></thead><tbody>
      ${rows.map(r=>`<tr><td>${esc(shortDate(r.day))}</td><td>${esc(_tillCtxName(r))}</td><td><bdi>${esc(r.opened_by_name||_personName(r.opened_by)||'—')}</bdi></td><td>${_money(r.float)}</td>
        <td>${r.expected_cash!=null?_money(r.expected_cash):'—'}</td><td>${r.counted_cash!=null?_money(r.counted_cash):'—'}${r.denoms?`<div class="mny-mut"><bdi>${esc(_tillDenTxt(r.denoms))}</bdi></div>`:''}</td><td>${r.closed_at&&r.counted_cash!=null?_tillVar(v(r)):`<span class="mny-mut">${t('tillStatusOpen')}</span>`}</td>
        <td>${r.card_terminal_total!=null?`${_money(r.card_terminal_total)}<div class="mny-mut">${t('tillCardExp')} ${_money(r.card_expected)}</div>`:'—'}</td><td><bdi>${esc(r.closed_by_name||_personName(r.closed_by)||'')}</bdi></td>
        <td>${isAdmin()||(_editOk('cashier')&&r.closed_at)?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_tillZ",r.id)}">${t('tillZ')}</button>`:''}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="mny-grid2">
      <div><h4 class="mny-h4">${t('tillByStaff')}</h4><table class="mny-t"><tbody>${Object.entries(byStaff).map(([w,a])=>`<tr><td><bdi>${esc(w)}</bdi></td><td>${a.n}</td><td>${_tillVar(a.v)}</td></tr>`).join('')||'<tr><td>—</td></tr>'}</tbody></table></div>
      <div><h4 class="mny-h4">${t('tillByNight')}</h4><table class="mny-t"><tbody>${Object.entries(byNight).map(([d,a])=>`<tr><td>${esc(shortDate(d))}</td><td>${a.n}</td><td>${_tillVar(a.v)}</td></tr>`).join('')||'<tr><td>—</td></tr>'}</tbody></table></div>
    </div>`:(!H.busy&&!H.err?`<div class="mny-empty">${t('tillEmpty')}</div>`:'')}
  </div>`;
}
// The Z-report: one till's day on paper - float, takings by payment, the counts and the close.
async function _tillZ(id){
  const w=null; // the Z-report opens in the viewer inside the site (2026-11-13): no window to open on the tap
  // The till as it is now (bug hunt 2026-11-10, app40-2): the one this device just closed, else the database's row; History >
  // Till's copy only when that cannot be read. That copy, loaded while the till was open, printed a closed till as open.
  let row=S._till&&S._till.last&&S._till.last.id===id?S._till.last:null;
  let counts=[],mv=[];
  try{
    if(!row){const r=await sb.from('till_sessions').select('*').eq('id',id).maybeSingle();if(!r.error&&r.data)row=r.data;}
    const k=await sb.from('till_counts').select('at,counted_by_name,counted_cash,expected_cash,note').eq('till_id',id).order('at');if(!k.error)counts=k.data||[];
    mv=await _tillMvRead([id])||[];
  }catch(_){}
  if(!row)row=((_tillH().rows)||[]).find(r=>r.id===id)||null;
  if(!row){if(w)w.close();toast(t('errSomethingWrong'),'error');return;}
  // A ride deleted since keeps its own day: _tillCtx fell back to today's shop takings for it.
  const c=!row.session_id?{shop:true,sid:null,day:row.day,label:t('tillShopCtx')}:_sessDisp(row.session_id)?_tillCtx(row.session_id):{shop:false,sid:row.session_id,day:row.day,label:shortDate(row.day)};
  // the day's deposits, read for that day (S._deps holds only the last three days)
  let deps=null;if(!c.shop&&(_depOn()||(S._deps||[]).length)){try{const r=await sb.from('deposits').select(DEP_COLS).eq('day',c.day).order('taken_at');if(!r.error)deps=r.data||[];}catch(_){}}
  // A closed till's deposits as they stood at its close (bug hunt 2026-11-10, app40-5): one taken after it is not in, one held
  // then is held on its paper, though returned since. Read as they are now, a deposit held at the close and given back the next
  // day came off the deposits and onto Cash taken, which is worked back from the stored expected cash below.
  if(deps&&row.closed_at){const cl=Date.parse(row.closed_at);if(Number.isFinite(cl))deps=deps.filter(d=>!d.taken_at||!(Date.parse(d.taken_at)>cl)).map(d=>d.returned_at&&Date.parse(d.returned_at)>cl?{...d,returned_at:null}:d);}
  const take=_tillTake(c);
  if(deps)take.dep=_tillDep(c,new Set(allSessions().filter(s=>(s.session_date||s.id)===c.day).map(s=>s.id)),deps);
  // A closed till prints what was stored at its close (the staff review, 2026-10-28, js23-5): the cash taken is
  // worked back from its expected cash, the card from its card expected, so a booking repriced since or a night
  // this device has not loaded cannot change the paper. Only an open till is worked out afresh.
  if(row.closed_at&&row.expected_cash!=null){take.cash=Math.round(((Number(row.expected_cash)||0)-(Number(row.float)||0)-(take.dep||0)-_tillMvNet(mv))*100)/100;if(row.card_expected!=null)take.card=Number(row.card_expected)||0;}
  const _zp=await _tillPriorRead(c,row);
  if(!(row.closed_at&&row.expected_cash!=null)){const p=_zp;if(!p.error&&p.n){take.cash=Math.round((take.cash-p.cash)*100)/100;take.card=Math.round((take.card-p.card)*100)/100;}} // an open till: the tills of its day closed before it are not in its drawer (app43-1)
  const _zT={c,row,mv,srv:null};if(!row.closed_at)await _tillSrvRead(_zT);if(_zT.srv)Object.assign(take,_tillNet(_zT)); // an open shop till: the database's figure, as the till's own page shows it (app67-7)
  // The lines below are this till's, as its tiles are (full review 2026-12-22, app67-9): a cashier sale made before the day's
  // earlier till closed, or after this one did, is on another till's paper. From that close, not from this till's opening (full
  // review 2026-12-25, app-14#2): a sale rung up between the two is in this till's cash. Add-ons on bookings carry no time.
  const _zAt=new Map((S.cashSales||[]).map(r=>[r.id,r.created_at])),_zHi=row.closed_at?Date.parse(row.closed_at):Infinity;
  let _zLo=_zp.error?-Infinity:_zp.to;
  // A shop till that took the sales after midnight lists them too (app67-7), and the next day's leaves them out: it starts where
  // that one closed, or where it opened itself when that one was still open (_till_expected's v_from).
  if(c.shop&&'night' in row)try{
    const r=await sb.from('till_sessions').select('closed_at').is('session_id',null).eq('night',true).lt('day',c.day).gt('closed_at',c.day+'T00:00:00+03:00').order('closed_at',{ascending:false}).limit(1);
    const n=!r.error&&r.data&&r.data[0]?Math.min(Date.parse(r.data[0].closed_at),Date.parse(row.opened_at)||Infinity):NaN;if(n>_zLo)_zLo=n;
  }catch(_){}
  const _zEnd=c.shop?(row.night&&row.closed_at?_ksaDay(row.closed_at):_zT.srv?todayStr():''):'',_zDays=[c.day];
  while(_zDays[_zDays.length-1]<_zEnd&&_zDays.length<31)_zDays.push(_ksaYmd(Date.parse(_zDays[_zDays.length-1]+'T12:00:00+03:00')+864e5));
  const lines=(c.shop?_zDays.flatMap(d=>_shopLines(d)):_cashLinesOf(allSessions().filter(s=>(s.session_date||s.id)===c.day).map(s=>s.id))).filter(l=>{if(l.src!=='sale')return true;const at=Date.parse(_zAt.get(l.id)||'');return !Number.isFinite(at)||(at>_zLo&&!(at>_zHi));});
  const tot=_salesTotals(lines);
  const tile=(n,l,dark)=>`<div class="total-item${dark?' dark':''}"><span class="total-num">${n}</span><span class="total-lbl">${l}</span></div>`;
  const vr=row.counted_cash!=null?Math.round(((Number(row.counted_cash)||0)-(Number(row.expected_cash)||0))*100)/100:null;
  const body=`<div class="totals">${tile(_rpSar(row.float),t('tillFloat'))}${tile(_rpSar(take.cash),t('tillCashSales'))}${tile(_rpSar(take.card),t('tillCardSales'))}${take.dep?tile(_rpSar(take.dep),t('depTillHeld')):''}${mv.length?tile(_rpSar(_tillMvNet(mv)),t('tillMvTitle')):''}${tile(_rpSar(row.expected_cash!=null?row.expected_cash:(Number(row.float)||0)+take.cash+(take.dep||0)+_tillMvNet(mv)),t('drawerExpected'),true)}${tile(row.counted_cash!=null?_rpSar(row.counted_cash):'—',t('drawerCounted'))}${tile(vr==null?'—':(vr>0?'+':'')+_rpSar(vr),t('tillVariance'))}</div>
    <table><tbody>
      <tr><td>${t('tillOpenedByCol')}</td><td><bdi>${esc(row.opened_by_name||_personName(row.opened_by)||'—')}</bdi> · ${esc(_auWhen(row.opened_at))}</td></tr>
      <tr><td>${t('tillClosedBy')}</td><td>${row.closed_at?`<bdi>${esc(row.closed_by_name||_personName(row.closed_by)||'—')}</bdi> · ${esc(_auWhen(row.closed_at))}`:t('tillStatusOpen')}</td></tr>
      <tr><td>${t('tillCardTerm')}</td><td>${row.card_terminal_total!=null?_rpSar(row.card_terminal_total):'—'} · ${t('tillCardExp')} ${_rpSar(row.card_expected!=null?row.card_expected:take.card)}</td></tr>
      <tr><td>${t('cashDiscount')}</td><td>${_rpSar(tot.discount)}</td></tr>
      <tr><td>${t('onTheHouseLabel')}</td><td>${_rpSar(tot.free)}</td></tr>
      <tr><td>${t('payTeam')}</td><td>${_rpSar(tot.team)}</td></tr>
      <tr><td>${t('cashRefunds')}</td><td>${_rpSar(tot.refunded)}</td></tr>
      ${row.denoms?`<tr><td>${t('tillByNotes')}</td><td><bdi>${esc(_tillDenTxt(row.denoms))}</bdi></td></tr>`:''}
      ${row.over_by?`<tr><td>${t('tillOverBy')}</td><td><bdi>${esc(row.over_by)}</bdi></td></tr>`:''}
      ${row.notes?`<tr><td>${t('tillNotes')}</td><td>${esc(row.notes)}</td></tr>`:''}
    </tbody></table>
    ${mv.length?`<h2>${t('tillMvTitle')}</h2><table><thead><tr><th>${t('logsColTime')}</th><th>${t('logsColBy')}</th><th>${t('ssKind')}</th><th>${t('logColAmount')}</th><th>${t('bsvReason')}</th></tr></thead><tbody>${mv.map(m=>`<tr><td>${esc(_auWhen(m.at))}</td><td><bdi>${esc(m.by_name||'')}</bdi></td><td>${_tillMvName(m.kind)}</td><td>${_rpAmt(m.kind==='float_add'?m.amount:-m.amount)}</td><td>${esc(m.reason||'')}${m.approved_by?`${m.reason?' · ':''}${t('tillOverBy')}: <bdi>${esc(m.approved_by)}</bdi>`:''}</td></tr>`).join('')}</tbody></table>`:''}
    ${counts.length?`<h2>${t('tillCounts')}</h2><table><thead><tr><th>${t('logsColTime')}</th><th>${t('logsColBy')}</th><th>${t('drawerCounted')}</th><th>${t('drawerExpected')}</th><th>${t('tillNotes')}</th></tr></thead><tbody>${counts.map(k=>`<tr><td>${esc(_auWhen(k.at))}</td><td><bdi>${esc(k.counted_by_name||'')}</bdi></td><td>${_rpAmt(k.counted_cash)}</td><td>${_rpAmt(k.expected_cash)}</td><td>${esc(k.note||'')}</td></tr>`).join('')}</tbody></table>`:''}
    ${deps&&deps.length?`<h2>${t('depZTitle')}</h2><table><thead><tr><th>${t('depColWho')}</th><th>${t('logColAmount')}</th><th>${t('depColHow')}</th><th>${t('depColState')}</th></tr></thead><tbody>${deps.map(d=>`<tr><td><bdi>${esc(d.customer_name||'')}</bdi></td><td>${_rpAmt(d.amount)}</td><td>${esc(_depMethodName(d.method))}${d.ref?' · '+esc(d.ref):''}</td><td>${d.returned_at?(Number(d.kept_amount)>0?esc(t('depStateKept').replace('{0}',_money(d.kept_amount,_NOISO)))+(d.kept_reason?' · '+esc(d.kept_reason):''):esc(t('depStateBack'))):esc(t('depStateHeld'))}</td></tr>`).join('')}</tbody></table>`:''}
    ${tot.cats.length?`<h2>${t('coSales')}</h2><table><tbody>${tot.cats.map(x=>`<tr><td>${esc(_invCatLabel(x.cat))} ×${x.qty}</td><td>${_rpAmt(x.value)}</td></tr>`).join('')}</tbody></table>`:''}`;
  const win=_openReport(_reportShell({rid:'z',kind:t('tillZ'),title:c.label,subtitle:shortDate(row.day),body,refNo:'MM-Z-'+String(row.day).replace(/-/g,'').slice(2)+'-'+String(row.id||'').replace(/[^a-z0-9]/gi,'').slice(-4).toUpperCase()}),1000,760,w);
  if(win)logAction(`${t('tillZ')} · ${c.label}`,{k:'till_z',e:'till',id});else toast(t('repPopupBlocked'),'info');
}

// ── M5: the Team report (Analytics > Team, admins) ────────────────────────────────────────────────
function _tmS(){return S._tmS||(S._tmS={from:fmtDate(new Date(Date.now()-29*864e5)),to:todayStr(),acts:null,hours:null,busy:false,err:null,key:'',noCols:false});}
async function _tmLoadData(){
  const M=_rangeFix(_tmS(),29);
  const key=M.from+'~'+M.to;M.key=key;M.busy=true;renderTeamReport(true);
  const R=_rngOrd(M),from=_ksaStartIso(R.from),to=_ksaEndIso(R.to);
  // keyed by id, not offset pages with no order (they could repeat or skip rows), and a failed page says the counts may be short (bug hunt 2026-10-28)
  let acts=[],noCols=false,cut=false;
  try{
    const r=await _pagedCap(()=>sb.from('staff_actions').select('id,user_id,who,kind,amount').gte('at',from).lt('at',to).in('kind',['checkin','return','noshow','void','refund','pay','house','price','sale']),'id',false,20);
    if(r.error){if(_absent(r.error))noCols=true;else cut=true;}else{acts=r.data;cut=r.cut;}
  }catch(_){cut=true;}
  let hours=null;
  // paged too: one .limit(5000) request came back with 1000 shifts at most (bug hunt 2026-10-28)
  try{const r=await _pagedCap(()=>sb.from('part_timer_shifts').select('id,part_timer_id,hours').gte('work_date',R.from).lte('work_date',R.to),'id',false,20);if(!r.error){hours=r.data;if(r.cut)cut=true;}}catch(_){}
  await _staffPeopleLoad();
  if(M.key!==key)return;
  M.busy=false;M.acts=acts;M.hours=hours;M.noCols=noCols;M.cut=cut;
  renderTeamReport(true);
}
function _tmRows(){
  const M=_tmS(),R=_rngOrd(M),ppl=S._people||{},rows={};
  const byName={};Object.values(ppl).forEach(p=>{if(p.name)byName[p.name.toLowerCase()]=p.user_id;});
  const keyOf=(uid,name)=>uid&&ppl[uid]?uid:(name&&byName[String(name).toLowerCase()])||(uid||('n:'+(name||'—')));
  const get=k=>rows[k]||(rows[k]={k,name:ppl[k]?(ppl[k].name||ppl[k].email):String(k).replace(/^n:/,''),receipts:new Set(),sales:0,checkin:0,return:0,noshow:0,void:0,refund:0,hours:0});
  (S.cashSales||[]).forEach(r=>{
    if(r.category==='__cardmeta__'||r.pay==='refunded')return;
    const d=_ksaDay(r.created_at);if(d<R.from||d>R.to)return;
    if(!r.sold_by&&!r.sold_by_name)return;
    const x=get(keyOf(r.sold_by,r.sold_by_name));x.receipts.add(r.receipt_id||r.id);x.sales+=r.pay==='paid'?_lineCharge(r):0; // money taken only: MM Team and pending lines are not sales (app67-4)
  });
  (M.acts||[]).forEach(a=>{const x=get(keyOf(a.user_id,a.who));if(a.kind in x&&typeof x[a.kind]==='number')x[a.kind]++;});
  (M.hours||[]).forEach(h=>{const x=get(keyOf(h.part_timer_id,null));x.hours+=Number(h.hours)||0;});
  return Object.values(rows).map(x=>({...x,receipts:x.receipts.size,sales:Math.round(x.sales*100)/100,hours:Math.round(x.hours*100)/100})).sort((a,b)=>b.sales-a.sales||b.checkin-a.checkin);
}
function renderTeamReport(noLoad){
  const h=document.getElementById('an-team-host');if(!h)return;
  if(!isAdmin()){h.innerHTML='';return;}
  const M=_tmS();
  if(noLoad!==true&&(M.acts==null||M.key!==M.from+'~'+M.to)&&!M.busy){_tmLoadData();return;}
  const rows=_tmRows(),hasH=Array.isArray(M.hours);
  h.innerHTML=`<div class="mny-wrap mny-team">
    <div class="mny-h"><h3 class="mny-h3">${t('tmTitle')}</h3><span class="mny-note">${t('tmNote')}</span></div>
    <div class="mny-filters">${_rngFields('_tmS','_tmLoadData')}<button type="button" class="btn-secondary" data-on-click="${_on("_tmCsv")}">${_artIcon('download',12)} ${t('logsExportBtn')}</button></div>
    ${M.busy?_ldg(rows.length):''}
    ${M.noCols?`<div class="mny-note">${t('auNoDb')}</div>`:''}${M.cut?`<div class="mny-note">${t('bh28ReadCut')}</div>`:''}
    ${rows.length?`<div class="mny-tw"><table class="t-cards mny-t"><thead><tr><th>${t('tmPerson')}</th><th>${t('tmReceipts')}</th><th>${t('tmSales')}</th><th>${t('tmCheckins')}</th><th>${t('tmReturns')}</th><th>${t('tmNoShows')}</th><th>${t('tmVoids')}</th><th>${t('tmRefunds')}</th>${hasH?`<th>${t('tmHours')}</th>`:''}</tr></thead><tbody>
      ${rows.map(r=>`<tr><td><bdi>${esc(r.name)}</bdi></td><td>${r.receipts||''}</td><td>${r.sales?_money(r.sales):''}</td><td>${r.checkin||''}</td><td>${r.return||''}</td><td>${r.noshow||''}</td><td>${r.void||''}</td><td>${r.refund||''}</td>${hasH?`<td>${r.hours||''}</td>`:''}</tr>`).join('')}
    </tbody></table></div>`:(!M.busy?`<div class="mny-empty">${t('logsEmpty')}</div>`:'')}
    ${_tmbHtml()}
  </div>`;
}
function _tmCsv(){
  const rows=_tmRows();if(!rows.length){toast(t('logsEmpty'),'warning');return;}
  const R=_rngOrd(_tmS());_downloadCsv(`team_${R.from}_${R.to}.csv`,[[t('tmPerson'),t('tmReceipts'),t('tmSales'),t('tmCheckins'),t('tmReturns'),t('tmNoShows'),t('tmVoids'),t('tmRefunds'),t('tmHours')],...rows.map(r=>[r.name,r.receipts,r.sales,r.checkin,r.return,r.noshow,r.void,r.refund,r.hours])],t('tmTitle'));
}

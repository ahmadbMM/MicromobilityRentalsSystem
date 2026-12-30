// ── The Lockers section (/lockers; the owner, 2026-11-09: "a dedicated section for it on the staff website") ──
// Tonight's board (a tile per unit), the evening's reservations, the units (with each tag's link and QR) and
// the history. Any evening can be looked at; tonight is where it opens.
const LK_VIEWS=['board','reservations','units','items','report','history'];
function renderLockers(){
  const el=document.getElementById('tab-lockers');if(!el)return;
  _dqInit(); // the desk outbox: a key given without signal reads as given
  const L=_lkState(),day=S.lkDay||todayStr(),v=LK_VIEWS.includes(S.lkView)?S.lkView:'board';
  if(v==='history')_lkHistLoad();else _lkLoad(false,v==='items'||v==='report'?todayStr():day);
  if(v==='items')_lkItemsLoad();else if(v==='report')_lkRpLoad();
  const a=document.activeElement,fid=a&&a.id&&el.contains(a)&&/^lk-(hq|give-in)$/.test(a.id)?a.id:'',pos=fid?[a.selectionStart,a.selectionEnd]:null;
  const tab=(k,l)=>`<button type="button" class="filter-pill${v===k?' active':''}" aria-pressed="${v===k}" data-on-click="${_on("_lkView",k)}">${t(l)}</button>`;
  let body;
  if(L.gone)body=_emptyState(t('lkNoDb'));
  else if(v==='history')body=_lkHistHtml();
  else if(v==='items')body=_lkItemsHtml();
  else if(v==='report')body=_lkRpHtml();
  else if(!L.lockers||!L.days[day])body=L.err?_loadErr(t('errConnection'),_on("_lkReload")):skeletonList();
  else body=v==='units'?_lkUnitsHtml():v==='reservations'?_lkResHtml(day):_lkBoardHtml(day);
  const dayPick=v==='units'||v==='history'||v==='items'||v==='report'?'':`<label class="filter-field lk-day"><span class="filter-field-lbl">${t('lkDay')}</span><input type="date" id="lk-day" value="${esc(day)}" data-on-change="${_on("_lkSetDay",_P("value"))}"></label>`;
  el.innerHTML=`${_secHead(t('tabLockers'))}
    <div class="filter-bar"><div class="filter-row sec-tabs">${tab('board','lkViewBoard')}${tab('reservations','lkViewRes')}${tab('units','lkViewUnits')}${tab('items','lkItems')}${tab('report','lkViewReport')}${tab('history','lkViewHist')}</div>${(x=>x?`<div class="filter-row lk-tools">${x}</div>`:'')(`${dayPick}${v==='units'||v==='items'||v==='report'||L.gone||!_editOk('lockers')?'':`<button type="button" class="btn-primary btn-sm lk-rent-btn" data-on-click="${_on("_lkRentOpen",'',day)}">${t('lkRent')}</button>`}${_dqChipHtml()}`)}</div>
    <div class="form-section ws-mt0">${body}</div>`;
  const f=fid&&document.getElementById(fid);if(f){try{f.focus({preventScroll:true});if(pos!=null)f.setSelectionRange(pos[0],pos[1]);}catch(_){}}
}
// ── A locker reservation, edited by staff (the user, 2026-11-10: "allow staff to edit a locker reservation and reschedule
// it or refund it and other options"; the owner's answers: anything may change at any time, after the key too; a change
// that costs more or less is settled the way it was paid; refunds go to the wallet, admins only; On the house, Change
// the person and a WhatsApp message). The work is the database's: staff_locker_edit, staff_locker_refund and
// staff_locker_house (migration 20261110200000), each under the evening's lock.
function _lkEdRental(){const P=S._lkEd;return P?_lkRows(P.day0).find(r=>r.id===P.id)||null:null;}
function _lkEdOpen(id,day){
  const r=_lkRows(day).find(x=>x.id===id);if(!r)return;
  const c=r.customer_id&&(S.customers||[]).find(x=>x.id===r.customer_id);
  if(S._lkSheet)_lkSheetClose();
  S._lkEd={id,day0:day,day,p:r.period,code:_lkCodeOf(r)||'',name:r.name||'',custId:r.customer_id||'',custName:c?(c.name||''):'',acctName:c?(c.name||''):(r.name||''),q:'',busy:false,ret:document.activeElement};
  _lkEdDraw();
}
// Not while a change is on its way: its answer (a fee for the till, the history line) was dropped (bug hunt 2026-11-11).
function _lkEdClose(){const P=S._lkEd;if(P&&P.busy)return;S._lkEd=null;_lkEdDraw();if(P&&P.ret&&P.ret.focus&&document.body.contains(P.ret))try{P.ret.focus();}catch(_){}_lkAdBackGo();} // opened from a booking's Add-ons: back to it
function _on__lkEdBg(event,el){if(event.target===el)_lkEdClose();}
// The evenings a locker can go to: every day from today on whose ride offers lockers, and the one it is on.
function _lkEdDays(cur,per){
  const today=todayStr(),m=new Map();
  allSessions().filter(s=>s.status!=='deleted').sort(_sessOrder).forEach(s=>{const k=_lkKind(s),d=_ssDay(s);if(k&&d>=today&&!m.has(d))m.set(d,{d,k,s});});
  if(cur&&!m.has(cur)){const s=allSessions().find(x=>_ssDay(x)===cur&&_lkKind(x))||allSessions().find(x=>_ssDay(x)===cur);m.set(cur,{d:cur,k:(s&&_lkKind(s))||(per==='pm'?'pm':'jcc'),s});} // no kind from its session: the rental's own period says it, as staff_locker_edit reads it (bug hunt 2026-11-18, app19-3)
  return[...m.values()].sort((a,b)=>a.d.localeCompare(b.d)).slice(0,45);
}
function _lkEdDayTxt(x){const dw=new Date(x.d+'T12:00:00Z').getUTCDay(),td=todayStr();return[x.d===td?t('calToday'):_dayShort(dw)+' '+shortDate(x.d),x.s?_sessShort(x.s):''].filter(Boolean).join(' · ');}
// A door free for the evening and time picked, this reservation aside.
function _lkEdFree(l,P){return l.status==='available'&&!_lkHolders(l.id,P.day,P.p).some(x=>x.id!==P.id);}
// The rider's phone for WhatsApp: the account's, else the booking's.
function _lkEdPhone(r){
  const e=r.booking_id&&_qGet(r.booking_id),cid=r.customer_id||(e&&e.customerId)||'';
  const c=cid&&(S.customers||[]).find(x=>x.id===cid);
  return _waDigits(_waNum(c)||(e&&e.phone)||''); // the WhatsApp number they gave, and a local 05 number with its country code (bug hunt 2026-11-11)
}
// Each half of the message in its own language whatever the staff screen reads, the date always written (bug hunt 2026-11-11:
// both halves carried the staff's language, and a locker for tonight said only "Today").
function _lkMsgWhen(r,ar){
  let day='';try{day=_fmtD(new Date(String(r.day||'')+'T12:00:00+03:00'),{weekday:'short',day:'numeric',month:'short',timeZone:KSA_TZ},ar?'ar-u-ca-gregory-nu-latn':'en-GB-u-ca-gregory');}catch(_){day=String(r.day||'');}
  const time=String(LK_TIMES[r.period]||'').replace(/(\d{1,2}):(\d{2})/g,(_,h,m)=>{const hr=parseInt(h,10);return`${hr%12||12}${m==='00'?'':':'+m} ${hr>=12?(ar?'م':'PM'):(ar?'ص':'AM')}`;});
  return{day,time};
}
// The key still out asks for the key; one handed back or cancelled opens the chat with nothing written (the hunt, 2026-12-30:
// a rider with a late key was told their locker is booked and to come and collect it).
function _lkEdMsg(r){
  if(!_lkLive(r))return'';
  const code=_lkCodeOf(r),en=_lkMsgWhen(r,false),ar=_lkMsgWhen(r,true);
  if(r.status==='in_use'){
    const till=x=>x.time.split(' - ').pop();
    return _lkOverdue(r)?`MicroMobility: your time with locker${code?' '+code:''} is over. Please bring the key back to the desk.\n`
        +`MicroMobility: انتهى وقت خزانتك${code?' '+code:''}. يُرجى إعادة المفتاح إلى الكشك.`
      :`MicroMobility: your locker${code?' '+code:''} is yours until ${till(en)}. Please bring the key back to the desk by then.\n`
        +`MicroMobility: خزانتك${code?' '+code:''} لك حتى ${till(ar)}. يُرجى إعادة المفتاح إلى الكشك قبل ذلك.`;
  }
  return`MicroMobility: your locker${code?' '+code:''} is booked for ${en.day}, ${en.time}. Show your QR or say your name at the desk for the key.\n`
    +`MicroMobility: خزانتك${code?' '+code:''} محجوزة ليوم ${ar.day}، ${ar.time}. يُرجى إظهار رمز QR أو ذكر الاسم عند الكشك لاستلام المفتاح.`;
}
function _lkEdCustSug(){
  const P=S._lkEd;if(!P)return'';
  const q=P.q.trim().toLowerCase();if(q.length<2)return'';
  const hits=_sxTop((S.customers||[]).filter(c=>_dkXAcctHit(c,q)),q,6);
  return hits.length?`<div class="sl-sug">${hits.map(c=>`<button type="button" class="sl-sug-b" data-on-click="${_on("_lkEdPick",c.id)}"><div class="sl-sug-nm">${esc(c.name||'')}</div><div class="sl-f11m">${esc([c.phone,c.email].filter(Boolean).join(' · '))}</div></button>`).join('')}</div>`:`<div class="lk-muted">${esc(t('commAddNoMatch'))}</div>`;
}
function _lkEdDraw(){
  const P=S._lkEd;let m=document.getElementById('lk-ed');
  if(!P){if(m){m.style.display='none';m.innerHTML='';}return;}
  if(!m){m=document.createElement('div');m.id='lk-ed';document.body.appendChild(m);}
  const r=_lkEdRental();
  if(!r){m.style.display='none';m.innerHTML='';S._lkEd=null;_lkAdBackGo();return;}
  if(!_lkState().days[P.day])_lkLoad(false,P.day);
  const days=_lkEdDays(P.day0,r.period),ev=days.find(x=>x.d===P.day)||{k:r.period==='pm'?'pm':'jcc'},ps=_lkPeriodsOf(ev.k),o=_lkOfferPrices();
  if(!ps.includes(P.p))P.p=ps[0]||P.p;
  const live=_lkLive(r),units=(_lkState().lockers||[]).filter(l=>l.status!=='retired');
  const fee=p=>r.house?0:(p==='both'?o.both:o.one);
  const pb=p=>`<button type="button" class="toggle-btn${P.p===p?' active':''}" aria-pressed="${P.p===p}" data-on-click="${_on("_lkEdP",p)}"><bdi>${esc(_lkPeriodTxt(p))}</bdi> · ${esc(_money(fee(p),_NOISO))}</button>`;
  const cur=_lkNorm(P.code);
  const door=l=>{const on=cur===l.code,free=_lkEdFree(l,P);return`<button type="button" class="lk-ed-door${on?' on':''}${l.status==='out'?' out':''}" aria-pressed="${on}" aria-label="${esc(t('lkTitle')+' '+l.code+(free||on?'':' · '+t('statusFull')))}"${!free&&!on?' disabled':''} data-on-click="${_on("_lkEdCode",on?'':l.code)}">${esc(l.code)}</button>`;};
  const booked=!!r.booking_id,wa=_lkEdPhone(r),waTxt=wa?_lkEdMsg(r):'',admin=isAdmin();
  const cust=booked?`<div class="lk-muted">${esc(t('lkErrOnBooking'))}</div>`
    :P.custId?`<div class="lk-rent-picked"><b>${esc(P.custName||P.name)}</b> <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_lkEdPick",'')}">${t('lkChange')}</button></div>`
    :`<input id="lk-ed-q" type="text" autocomplete="off" value="${esc(P.q)}" placeholder="${esc(t('lkWhoPh'))}" aria-label="${esc(t('lkPerson'))}" data-on-input="${_on("_lkEdQ",_P("value"))}"><div id="lk-ed-sug">${_lkEdCustSug()}</div>`;
  const st=r.status==='cancelled'?_lkCxTxt(r):r.status==='returned'?t('lkReturned'):_lkOverdue(r)?t('lkOverdue'):_lkKeyDue(r)?t('lkKeyNot'):_lkCodeOf(r)?t('lkInUse'):t('lkWaiting');
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__lkEdBg',_EV,_EL)}"><div class="confirm-box lk-box lk-ed-box" role="dialog" aria-modal="true" aria-labelledby="lk-ed-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="lk-ed-t">${esc(t('lkEdTitle'))}</div>
      <button type="button" data-on-click="${_on('_lkEdClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody">
      <div class="lk-ed-sum">${_lkWho(r)}<div class="lk-muted">${esc(st)} · <bdi>${esc(_money(r.price,_NOISO))}</bdi> · ${esc(_lkPayTxt(r))}</div></div>
      ${live?`<div class="form-group"><label for="lk-ed-day">${t('lkEvening')}</label>
        <select id="lk-ed-day"${booked?' disabled':''} data-on-change="${_on("_lkEdDay",_P("value"))}">${days.map(x=>`<option value="${esc(x.d)}"${x.d===P.day?' selected':''}>${esc(_lkEdDayTxt(x))}</option>`).join('')}</select></div>
      <div class="form-group"><div class="lk-ci-lbl" id="lk-ed-pl">${t('lkPeriod')}</div><div class="ci-opts lk-rent-ps" role="group" aria-labelledby="lk-ed-pl">${ps.map(pb).join('')}</div></div>
      <div class="form-group"><div class="lk-ci-lbl" id="lk-ed-ll">${t('lkNumber')}</div>
        <div class="lk-ed-doors" role="group" aria-labelledby="lk-ed-ll" dir="ltr">${units.length?units.map(door).join(''):skeletonList(1)}</div>
        <div class="lk-muted lk-ed-none">${cur?'':esc(t('lkNoLocker'))}</div></div>
      <div class="form-group"><label for="lk-ed-name">${t('nameLabel')}</label><input id="lk-ed-name" type="text" maxlength="120" value="${esc(P.name)}" data-on-input="${_on("_lkEdName",_P("value"))}"></div>
      <div class="form-group"><div class="lk-ci-lbl">${t('lkPerson')}</div>${cust}</div>`:''}
      <div class="lk-ed-more">
        ${r.status!=='cancelled'?(r.house?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkEdHouse",false)}">${t('lkHouseOff')}</button>`
          :`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkEdHouse",true)}">${t('lkHouseOn')}</button>`):''}
        ${admin&&r.status!=='cancelled'?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkEdRefund",true)}">${t('lkRefundKeep')}</button>
          <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkEdRefund",false)}">${t('lkRefundCancel')}</button>`:''}
        ${wa?`<a class="btn-sm btn-secondary lk-ed-wa"${waTxt?' data-wa-t="lkTitle"':''} href="https://wa.me/${esc(wa)}${waTxt?'?text='+esc(encodeURIComponent(waTxt)):''}" target="_blank" rel="noopener noreferrer">${t('lkWa')}</a>`:''}
        ${live?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on("_lkEdCancel")}">${t('lkCancel')}</button>`:''}
      </div>
    </div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_lkEdClose')}">${t('closeBtn')}</button>
      ${live?`<button type="button" class="btn-primary" id="lk-ed-go" data-on-click="${_on('_lkEdSave')}"${P.busy?' disabled aria-busy="true"':''}>${t('saveChangesBtn')}</button>`:''}</div>
  </div></div>`;
}
// An evening not read yet is drawn again once it is (bug hunt 2026-11-11: until then every door showed free, and a taken one
// could be picked; _lkRepaint, in the core, does not draw this dialog).
async function _lkEdDay(v){
  const P=S._lkEd;if(!P)return;P.day=String(v||P.day);const day=P.day,load=!_lkState().days[day];
  _lkEdDraw();
  if(load){await _lkLoad(false,day);if(S._lkEd===P&&P.day===day)_lkEdDraw();}
}
function _lkEdP(p){const P=S._lkEd;if(!P)return;P.p=p;_lkEdDraw();}
function _lkEdCode(c){const P=S._lkEd;if(!P)return;P.code=String(c||'');_lkEdDraw();}
function _lkEdName(v){const P=S._lkEd;if(P)P.name=String(v||'');}
function _lkEdQ(v){const P=S._lkEd;if(!P)return;P.q=String(v||'');const b=document.getElementById('lk-ed-sug');if(b)b.innerHTML=_lkEdCustSug();}
function _lkEdPick(id){
  const P=S._lkEd;if(!P)return;
  const c=id&&(S.customers||[]).find(x=>x.id===id);
  P.custId=c?c.id:'';P.custName=c?(c.name||''):'';if(!c)P.q='';
  if(c&&(!P.name.trim()||P.name===P.acctName)){P.name=c.name||'';P.acctName=P.name;} // a new account brings its name, unless one was typed
  _lkEdDraw();setTimeout(()=>{const i=document.getElementById(c?'lk-ed-go':'lk-ed-q');if(i)i.focus();},60);
}
// What a call answered: the booking's bill, both evenings read again.
async function _lkEdAfter(d,P){
  if(d.booking_id&&'addons' in d)_lkRowsApply([{id:d.booking_id,addons:d.addons}]);
  await Promise.all([_lkLoad(true,P.day0),P.day!==P.day0?_lkLoad(true,P.day):null]);
}
// A refusal that asks for the PIN or a manager is asked once through the gate, as a refund (money goes back).
async function _lkEdRpc(fn,args,gate){
  if(_roNow()){_roRefusal();return null;}
  let r;try{r=await sb.rpc(fn,{...args,..._pinArgs()});}catch(e){r={error:e};}
  if(r&&r.error&&/PIN_REQUIRED|MANAGER_REQUIRED/.test(String(r.error.message||'')))r=await _gatedRpc(gate.what,a=>sb.rpc(fn,{...args,...a}),gate.opt);
  return r;
}
async function _lkEdSave(){
  const P=S._lkEd;if(!P||P.busy)return;
  const r=_lkEdRental();if(!r)return;
  const code=_lkNorm(P.code),was=_lkCodeOf(r)||'',name=(P.name||'').trim();
  const args={p_rental:P.id,p_day:P.day!==r.day&&!r.booking_id?P.day:null,p_period:P.p!==r.period?P.p:null,p_code:code!==was?code:null,
    p_name:name&&name!==(r.name||'')?name:null,p_customer:P.custId?(P.custId!==(r.customer_id||'')?P.custId:null):(r.customer_id&&!r.booking_id?'-':null)}; // '-': the account taken off (Change, and none picked) is asked of the server, not dropped (full review 2026-12-22)
  if(Object.keys(args).every(k=>k==='p_rental'||args[k]==null)){_lkEdClose();return;}
  const o=_lkOfferPrices(),fee=r.house?0:(P.p==='both'?o.both:o.one);
  P.busy=true;_lkEdDraw();
  const gate={what:t('lkRefundTitle'),opt:{kind:'refund',amount:Math.max(0,(Number(r.price)||0)-fee)}};
  let res,noOff=false;
  try{
    res=await _lkEdRpc('staff_locker_edit',args,gate);
    // A database that cannot take an account off yet refuses the whole call: the other changes are saved without it, and
    // the account is what waits (full review 2026-12-25, app-07#2).
    if(res&&res.error&&args.p_customer==='-'&&/^NOT_FOUND: no such account/.test(String(res.error.message||''))){
      noOff=true;
      if(Object.keys(args).some(k=>k!=='p_rental'&&k!=='p_customer'&&args[k]!=null)){args.p_customer=null;res=await _lkEdRpc('staff_locker_edit',args,gate);}
    }
  }finally{P.busy=false;}
  const open=()=>S._lkEd===P; // what the answer says is done whatever the dialog shows now: a fee owed reaches the till (bug hunt 2026-11-11)
  if(!res){if(open())_lkEdDraw();return;}
  if(res.error){toast(noOff&&args.p_customer==='-'?t('dbPending'):_lkSay(res.error),'error');_lkLoad(true,P.day0);if(open())_lkEdDraw();return;} // a database that cannot take an account off yet says so
  const d=res.data&&typeof res.data==='object'?res.data:{};
  await _lkEdAfter(d,P);
  haptic();
  const who=P.custId||(args.p_customer==='-'?null:r.customer_id)||null,nm=name||r.name||'';
  if(Number(d.due)>0){_lkTill(who,nm,[{p:d.period||P.p,code:d.code||'',lk:P.id,price:Number(d.due),extra:true}],false);toast(t('lkDueTill').replace('{0}',_money(Number(d.due),_NOISO)),'info');} // seen, not only heard: there is money to take
  else if(Number(d.back)>0){toast(t('lkBackWal').replace('{0}',_money(Number(d.back),_NOISO)),'info');if(typeof _cwLoad==='function')_cwLoad(true).catch(()=>{});}
  else if(!noOff)toast(t('lkEdSaved'));
  if(noOff)toast(t('dbPending'),'warning'); // the rest is saved, the account is still on it
  logAction(_lgw(()=>`${t('lkEdTitle')}: ${nm}${d.code?' · '+d.code:''} · ${_lkPeriodTxt(d.period||P.p)}${d.day&&d.day!==P.day0?' · '+shortDate(d.day):''}`),{k:'locker',e:'locker_rental',id:P.id});
  if(open())_lkEdClose();
}
async function _lkEdRefund(keep){
  const P=S._lkEd;if(!P||P.busy)return;const r=_lkEdRental();if(!r)return;
  if(!isAdmin()){toast(t('errAdminOnly'),'error');return;}
  const why=await _askMoneyReason('refund',`${esc(r.name||'')} · ${esc(t('lkTitle'))}${_lkCodeOf(r)?' '+esc(_lkCodeOf(r)):''} · ${esc(t(keep?'lkRefundKeep':'lkRefundCancel'))}`);
  if(!why||S._lkEd!==P||P.busy)return;
  if(_roNow()){_roRefusal();return;}
  P.busy=true;_lkEdDraw(); // the dialog stays open until the answer: closed meanwhile, the refund had no history line
  let res;try{res=await _gatedRpc(t('lkRefundTitle'),a=>sb.rpc('staff_locker_refund',{p_rental:P.id,p_keep:!!keep,p_reason:why.v,...a}),{kind:'refund',amount:Number(r.price)||0});}finally{P.busy=false;}
  if(!res){if(S._lkEd===P)_lkEdDraw();return;}
  if(res.error){toast(_lkSay(res.error),'error');_lkLoad(true,P.day0);if(S._lkEd===P)_lkEdDraw();return;}
  const d=res.data&&typeof res.data==='object'?res.data:{};
  await _lkEdAfter(d,P);
  haptic();toast(t('lkRefunded').replace('{0}',_money(Number(d.amount)||0,_NOISO)),'info');
  if(typeof _cwLoad==='function')_cwLoad(true).catch(()=>{});
  logAction(_lgw(()=>`${t('lkRefundTitle')}: ${r.name||''} · ${_money(Number(d.amount)||0,_NOISO)}${keep?' · '+t('lkHouseOn'):''}`),{k:'locker',e:'locker_rental',id:P.id});
  if(S._lkEd!==P)return;
  if(keep)_lkEdDraw();else _lkEdClose();
}
async function _lkEdHouse(on){
  const P=S._lkEd;if(!P||P.busy)return;const r=_lkEdRental();if(!r)return;
  P.busy=true;_lkEdDraw();
  let res;try{res=await _lkEdRpc('staff_locker_house',{p_rental:P.id,p_on:!!on},{what:t('onTheHouseLabel'),opt:{kind:'house',amount:Number(r.price)||0}});}finally{P.busy=false;}
  if(!res){if(S._lkEd===P)_lkEdDraw();return;}
  if(res.error){
    // paid already: an admin refunds it and keeps it free; anyone else is told so
    if(/^LOCKER_PAID/.test(String(res.error.message||''))&&isAdmin()){if(S._lkEd===P)await _lkEdRefund(true);return;}
    toast(_lkSay(res.error),'error');_lkLoad(true,P.day0);if(S._lkEd===P)_lkEdDraw();return;
  }
  const d=res.data&&typeof res.data==='object'?res.data:{};
  await _lkEdAfter(d,P);
  haptic();toast(t(on?'lkHouseOn':'lkHouseOffToast'));
  logAction(_lgw(()=>`${t('lkTitle')} ${_lkCodeOf(r)}: ${r.name||''} · ${t(on?'lkHouseOn':'lkHouseOff')}`),{k:'locker',e:'locker_rental',id:P.id});
  if(S._lkEd===P)_lkEdDraw();
}
function _lkEdCancel(){const P=S._lkEd;if(!P||P.busy)return;const id=P.id,day=P.day0;_lkEdClose();_lkCancelAsk(id,day);}
function _lkReload(){const day=S.lkDay||todayStr();_lkLoad(true,day);}
function _lkView(v){S.lkView=LK_VIEWS.includes(v)?v:'board';_pushNav();renderLockers();}
function _lkSetDay(v){S.lkDay=/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))?v:todayStr();renderLockers();}
function _lkWho(r){const e=r.booking_id&&_qGet(r.booking_id);return`<b>${esc(r.name||'')}</b>${e?` <span class="lk-muted">#${esc(String(e.queueNum??''))}${e.status==='waitlist'?' · '+esc(t('lkWaitlistMark')):''}</span>`:r.booking_id?'':` <span class="lk-muted">${esc(t('lkWalkup'))}</span>`}`;}
function _lkBoardHtml(day){
  const units=(_lkState().lockers||[]).filter(l=>l.status!=='retired');
  if(!units.length)return _emptyState(t('lkNone'),{icon:'key'});
  const rows=_lkRows(day),live=rows.filter(r=>_lkLive(r)&&r.locker_id),waiting=rows.filter(r=>r.status==='reserved');
  const over=live.filter(_lkOverdue).length,free=units.filter(l=>l.status==='available'&&!live.some(r=>r.locker_id===l.id)).length,inUse=live.filter(r=>r.status==='in_use').length;
  const stat=(n,k,cls)=>`<div class="lk-stat${cls?' '+cls:''}"><b>${n}</b><span>${esc(t(k))}</span></div>`;
  const tile=l=>{
    const hs=live.filter(r=>r.locker_id===l.id),od=hs.some(_lkOverdue),out=l.status!=='available';
    const cls=out?'lk-t-out':od?'lk-t-over':hs.some(r=>r.status==='in_use')?'lk-t-use':hs.length?'lk-t-res':'lk-t-free';
    const sub=out?esc(t('lkOutSvc')):hs.length?hs.map(r=>`<bdi>${esc(r.name||'')}</bdi> · <bdi>${esc(_lkPeriodTxt(r.period))}</bdi>${_lkKeyDue(r)?' · <bdi>'+esc(t('lkKeyNot'))+'</bdi>':''}${_lkMark(r)}`).join(' / '):rows.filter(r=>r.locker_id===l.id).map(_lkMark).find(Boolean)||esc(t('lkFree')); // each part isolated: an English name made the line LTR and reordered the Arabic time
    return`<button type="button" class="lk-tile ${cls}" dir="auto" data-on-click="${_on("_lkSheetOpen",l.code,day)}"><span class="lk-t-code">${esc(l.code)}</span><span class="lk-t-sub" dir="${_isRtl()?'rtl':'ltr'}">${sub}</span>${od?`<span class="lk-t-flag">${esc(t('lkOverdue'))}</span>`:''}</button>`;};
  const sweep=day<=todayStr()&&!_lkSweepCounts(day).ahead&&(rows.some(r=>r.status==='reserved'&&!r.booking_id)||inUse)?`<div class="lk-sweep"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkSweepAsk",day)}">${t('lkSweep')}</button></div>`:'';
  return`<div class="lk-stats">${stat(free,'lkFree')}${stat(waiting.length,'lkReservedS',waiting.length?'lk-st-warn':'')}${stat(inUse,'lkInUse')}${stat(over,'lkOverdue',over?'lk-st-bad':'')}</div>
    ${sweep}${_lkKeysHtml(day)}${_lkArrivalsHtml(day)}
    <div class="lk-grid" dir="ltr">${units.map(tile).join('')}</div>`; // as the cabinet stands, in Arabic and Urdu too
}
function _lkResIn(r,k){return k==='open'?_lkLive(r):k==='waiting'?r.status==='reserved':k==='in_use'?(r.status==='in_use'):r.status===k;}
function _lkResSet(k){S._lkResF=k;renderLockers();}
function _lkResHtml(day){
  const W=S._lkResF||'open',rows=_lkRows(day);
  const pill=(k,l)=>`<button type="button" class="filter-pill${W===k?' active':''}" aria-pressed="${W===k}" data-on-click="${_on("_lkResSet",k)}">${t(l)}${_cnt(rows.filter(r=>_lkResIn(r,k)).length)}</button>`;
  const list=rows.filter(r=>_lkResIn(r,W)).sort((a,b)=>(a.locker_id?1:0)-(b.locker_id?1:0)||String(a.created_at).localeCompare(String(b.created_at)));
  return`<div class="filter-row lk-res-f">${pill('open','lkOpenF')}${pill('waiting','lkReservedS')}${pill('in_use','lkInUse')}${pill('returned','lkReturned')}${pill('cancelled','lkCancelled')}</div>
    ${list.length?`<div class="lk-res">${list.map(r=>_lkResRow(r,day)).join('')}</div>`:_emptyState(t('askNoneHere'),{icon:'key',act:_editOk('lockers')?`<button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_lkRentOpen",'',day)}">${t('lkRent')}</button>`:''})}`;
}
function _lkResRow(r,day){
  const code=_lkCodeOf(r),od=_lkOverdue(r),giving=S._lkGiveRow===r.id;
  const st=r.status==='cancelled'?_lkCxTxt(r):r.status==='returned'?t('lkReturned'):od?t('lkOverdue'):_lkKeyDue(r)?t('lkKeyNot'):code?t('lkInUse'):t('lkWaiting');
  const acts=giving?`<input id="lk-give-in" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="${esc(t('lkNumPh'))}" placeholder="${esc(t('lkNumPh'))}" value="${esc(S._lkGiveTxt||'')}" data-on-input="${_on("_lkGiveIn",_P("value"))}" data-on-keydown="${_on("_lkGiveKey",_EV,_EL)}">
      <button type="button" class="btn-sm btn-primary" data-on-click="${_on("_lkGiveGo")}">${t(code?'lkMove':'lkGive')}</button>
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_lkResGive",'')}">${t('cancelBtn')}</button>`
    :_lkLive(r)?`${_lkKeyDue(r)?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("_lkGive",r.id,code,day)}">${t('lkGiveKey')}</button>`:code?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("_lkHandBack",r.id,day)}">${t('lkHandBack')}</button>`:''}
      <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkResGive",r.id)}">${t(code?'lkMove':'lkGive')}</button>
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_lkEdOpen",r.id,day)}">${t('lkEdit')}</button>
      <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_lkCancelAsk",r.id,day)}">${t('lkCancel')}</button>`
    :r.status==='returned'&&r.locker_id?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on("_lkUndoBack",r.id,day)}">${t('undoBtn')}</button><button type="button" class="btn-sm btn-muted" data-on-click="${_on("_lkEdOpen",r.id,day)}">${t('lkEdit')}</button>`:r.status==='returned'?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on("_lkEdOpen",r.id,day)}">${t('lkEdit')}</button>`:'';
  return`<div class="lk-res-row${od?' lk-over':''}">
    <div class="lk-res-code">${code?esc(code):'—'}</div>
    <div class="lk-res-who">${_lkWho(r)}<div class="lk-muted"><bdi>${esc(_lkPeriodTxt(r.period))}</bdi> · ${esc(_money(r.price,_NOISO))} · ${esc(_lkPayTxt(r))}</div>${_lkMark(r)}</div>${_lkLive(r)?_lkCc(r,day):''}
    <div class="lk-res-st">${esc(st)}</div>
    <div class="lk-res-acts">${acts}${!giving&&(r.status==='in_use'||r.status==='returned')?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on("_lkItemOpen",r.id,day)}">${t('lkItems')}</button>`:''}</div>
  </div>`;
}
// Tonight's arrivals (the owner, 2026-11-09): the lockers reserved and waiting for their key, the earliest time first.
function _lkStartOf(p){return String(LK_TIMES[p]||'').slice(0,5);}
// The keys still out, on the board (the owner's pick 23): who has each one, the late ones first, with call and WhatsApp.
function _lkKeysHtml(day){
  const out=_lkRows(day).filter(r=>r.status==='in_use'&&r.locker_id).sort((a,b)=>_lkOverdue(b)-_lkOverdue(a)||String(_lkCodeOf(a)).localeCompare(String(_lkCodeOf(b)),'en',{numeric:true}));
  return out.length?`<div class="lk-keys"><div class="lk-units-h"><span>${esc(t('lkKeysOut'))} (${out.length})</span></div><div class="lk-res">${out.map(r=>_lkResRow(r,day)).join('')}</div></div>`:'';
}
function _lkArrivalsHtml(day){
  const due=_lkRows(day).filter(r=>r.status==='reserved').sort((a,b)=>_lkStartOf(a.period).localeCompare(_lkStartOf(b.period))||String(a.created_at).localeCompare(String(b.created_at)));
  if(!due.length)return'';
  return`<div class="lk-arr"><div class="lk-units-h"><span>${esc(t('lkArrivals'))} (${due.length})</span></div><div class="lk-res">${due.map(r=>_lkResRow(r,day)).join('')}</div></div>`;
}
// ── Items left behind (the owner, 2026-11-09): a note, a photo, kept 14 days after the evening, then collected or disposed of ──
// locker_items, staff only; the photo (a data: URL) is read only when one is opened, never with the list.
const LK_KEEP_DAYS=14;
function _lkItemsState(){return S._lkI||(S._lkI={rows:null,at:0,busy:false,err:false});}
async function _lkItemsLoad(force){
  const I=_lkItemsState();if(I.busy||(!force&&I.at&&Date.now()-I.at<30000))return;
  I.busy=true;
  // and the found items (Lost and found, found_items 20261118221000), one list: without the table, the locker items alone
  // every item still kept (paged: an old one is the one most overdue), and the newest 300 collected or disposed (bug hunt 2026-12-09)
  const LIc='rental_id,note,state,keep_until,created_at,created_by,updated_at,updated_by,locker_rentals(day,period,name,customer_id,locker_id,booking_id)',FIc='id,session_id,booking_id,customer_id,name,what,place,note,state,keep_until,created_at';
  const two=(tb,c,k)=>Promise.all([_pagedAll(()=>sb.from(tb).select(c).eq('state','kept').order('created_at',{ascending:false}).order(k)),sb.from(tb).select(c).neq('state','kept').order('created_at',{ascending:false}).limit(300)]).then(([a,b])=>a.error||b.error?{error:a.error||b.error}:{data:[...(a.data||[]),...(b.data||[]).filter(x=>x.state!=='kept')],error:null}); // the second read holds no kept item
  let r,fi;try{[r,fi]=await Promise.all([two('locker_items',LIc,'rental_id'),two('found_items',FIc,'id')]);}catch(e){r={error:e};}
  I.busy=false;I.at=Date.now();
  if(r.error)I.err=true;else{I.err=false;I.rows=r.data||[];}
  if(fi&&!fi.error&&Array.isArray(fi.data))I.found=fi.data;else if(!I.found)I.found=[];
  if(S.view==='staff'&&S.staffTab==='lockers'&&S.lkView==='items')renderLockers();
}
function _lkItStTxt(k){return t(k==='collected'?'lkItCollected':k==='disposed'?'lkItDisposed':'lkItKept');}
function _lkItemsHtml(){
  const I=_lkItemsState();
  if(!I.rows)return I.err?_loadErr(t('errConnection'),_on("_lkItemsLoad",true)):skeletonList();
  const fi=I.found||[];
  if(!I.rows.length&&!fi.length)return _emptyState(t('lkItNone'));
  const td=todayStr(),ord={kept:0,collected:1,disposed:2};
  // One list, one sort: a locker's item ("Locker 4") and a thing found at a night (the session's label), Lost and found's own
  // record opened from it (_lnfOpen, the desk part's sheet).
  return`<div class="lk-res">${[...I.rows,...fi.map(x=>({...x,_fi:1}))].sort((a,b)=>(ord[a.state]-ord[b.state])||String(a.keep_until).localeCompare(String(b.keep_until))).map(x=>{
    if(x._fi){const s=_sessGet(x.session_id),day=String((s&&(s.session_date||s.id))||x.session_id||'').slice(0,10),late=x.state==='kept'&&String(x.keep_until||'')<td;
      return`<div class="lk-res-row lk-fi-row${late?' lk-over':''}" data-fi="${esc(String(x.id))}">
      <div class="lk-res-code">${_artIcon('box',16)}</div>
      <div class="lk-res-who"><b>${esc(x.what||'')}</b>${x.name?` · ${esc(x.name)}`:''}${x.note?`<div class="lk-muted">${esc(x.note)}</div>`:''}<div class="lk-muted">${esc([s?_evName(s):'',shortDate(day),x.place].filter(Boolean).join(' · '))} · ${esc(t('lkItUntil').replace('{0}',shortDate(String(x.keep_until||''))))}</div></div>
      <div class="lk-res-st">${esc(_lkItStTxt(x.state))}</div>
      <div class="lk-res-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lnfOpen",String(x.session_id),'',String(x.id))}">${t('lkItOpen')}</button></div>
    </div>`;}
    const r=x.locker_rentals||{},l=r.locker_id&&_lkById(r.locker_id),late=x.state==='kept'&&String(x.keep_until||'')<td;
    return`<div class="lk-res-row${late?' lk-over':''}">
      <div class="lk-res-code">${l?esc(l.code):'—'}</div>
      <div class="lk-res-who"><b>${esc(r.name||'')}</b>${x.note?`<div class="lk-muted">${esc(x.note)}</div>`:''}<div class="lk-muted">${l?esc(t('lkSheetTitle').replace('{0}',l.code))+' · ':''}${esc(shortDate(String(r.day||'')))} · ${esc(t('lkItUntil').replace('{0}',shortDate(String(x.keep_until||''))))}</div></div>
      <div class="lk-res-st">${esc(_lkItStTxt(x.state))}</div>
      <div class="lk-res-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkItemOpen",x.rental_id,String(r.day||''))}">${t('lkItOpen')}</button></div>
    </div>`;}).join('')}</div>`;
}
function _lkAddDays(day,n){const d=new Date(String(day).slice(0,10)+'T00:00:00Z');if(isNaN(+d))return'';d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
// The message to the rider, in English and Arabic (staff send it themselves on WhatsApp; no email or SMS).
function _lkItemMsg(code,day,until){
  // each half's dates in its own language, as the reservation's message writes them (_lkMsgWhen)
  const f=(d,ar)=>{d=String(d||'');if(!/^\d{4}-\d\d-\d\d$/.test(d))return d;try{return _fmtD(new Date(d+'T12:00:00+03:00'),{weekday:'short',day:'numeric',month:'short',timeZone:KSA_TZ},ar?'ar-u-ca-gregory-nu-latn':'en-GB-u-ca-gregory');}catch(_){return d;}};
  return`MicroMobility: you left something in locker ${code} on ${f(day)}. We keep it until ${f(until)}. Reply here to arrange collection.\n`
    +`MicroMobility: تركت أغراضاً في الخزانة ${code} بتاريخ ${f(day,true)}. نحتفظ بها حتى ${f(until,true)}. يُرجى الرد هنا لترتيب استلامها.`;
}
function _lkItemOpen(rid,day){
  S._lkIt={rid,day:String(day||''),note:'',state:'kept',photo:null,newPhoto:null,until:'',busy:false,loaded:false,err:false,ret:document.activeElement};
  _lkItemDraw();_lkItemFetch(rid);
}
async function _lkItemFetch(rid){
  const P0=S._lkIt;if(P0&&P0.rid===rid&&P0.err){P0.err=false;_lkItemDraw();} // Retry: the wheel while it reads again
  let r;try{r=await sb.from('locker_items').select('rental_id,note,state,keep_until,photo').eq('rental_id',rid).limit(1);}catch(e){r={error:e};}
  const P=S._lkIt;if(!P||P.rid!==rid)return;
  // A read that failed is not "nothing kept": shown empty and saved, it wrote over the note and set a collected item back to kept
  if(!r||r.error||!Array.isArray(r.data)){P.err=true;_lkItemDraw();return;}
  const x=r.data.find(y=>y.rental_id===rid);
  if(x){P.had=true;P.note=x.note||'';P.state=x.state||'kept';P.until=x.keep_until||'';P.photo=x.photo||null;}
  P.loaded=true;_lkItemDraw();
}
function _lkItemRental(){
  const P=S._lkIt;if(!P)return null;
  return(P.day&&_lkRows(P.day).find(x=>x.id===P.rid))||((_lkItemsState().rows||[]).find(x=>x.rental_id===P.rid)||{}).locker_rentals||null;
}
function _lkItemClose(){const P=S._lkIt;if(P&&P.busy)return;S._lkIt=null;_lkItemDraw();if(P&&P.ret&&P.ret.focus)try{P.ret.focus();}catch(_){}}
function _on__lkItemBg(event,el){if(event.target===el)_lkItemClose();}
function _lkItemDraw(){
  const P=S._lkIt;let m=document.getElementById('lk-item');
  if(!P){if(m){m.style.display='none';m.innerHTML='';}return;}
  if(!m){m=document.createElement('div');m.id='lk-item';document.body.appendChild(m);}
  const r=_lkItemRental()||{},l=r.locker_id&&_lkById(r.locker_id),code=l?l.code:'',day=P.day||String(r.day||'');
  const phone=_lkEdPhone(r); // the account's WhatsApp number, else the booking's phone, as the reservation's own dialog
  const until=P.until||(day?_lkAddDays(day,LK_KEEP_DAYS):''),img=P.newPhoto||P.photo;
  const wa=phone&&code?`https://wa.me/${phone}?text=${encodeURIComponent(_lkItemMsg(code,day,until))}`:'';
  const st=k=>`<button type="button" class="toggle-btn${P.state===k?' active':''}" aria-pressed="${P.state===k}" data-on-click="${_on("_lkItemSt",k)}">${esc(_lkItStTxt(k))}</button>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__lkItemBg',_EV,_EL)}"><div class="confirm-box lk-box" role="dialog" aria-modal="true" aria-labelledby="lk-it-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="lk-it-t">${esc(t('lkItems'))}${code?' · '+esc(t('lkSheetTitle').replace('{0}',code)):''}</div>
      <button type="button" data-on-click="${_on('_lkItemClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody lk-sh-body">${!P.loaded?(P.err?_loadErr(t('errConnection'),_on("_lkItemFetch",P.rid)):skeletonList()):`
      <div class="lk-muted"><b>${esc(r.name||'')}</b>${day?' · '+esc(shortDate(day)):''}${until?' · '+esc(t('lkItUntil').replace('{0}',shortDate(until))):''}</div>
      <div class="form-group"><label for="lk-it-note">${t('lkItNote')}</label><textarea id="lk-it-note" maxlength="500" rows="3" data-on-input="${_on("_lkItemNote",_P("value"))}">${esc(P.note)}</textarea></div>
      <div class="form-group"><div class="lk-ci-lbl">${t('lkItPhoto')}</div>${img?`<img class="lk-it-img" src="${esc(img)}" alt="${esc(t('lkItPhoto'))}">`:''}
        <label class="btn-sm btn-secondary lk-it-pick">${t(img?'lkItPhotoNew':'lkItPhotoAdd')}<input id="lk-it-file" type="file" accept="image/*" capture="environment" class="sr-only" data-on-change="${_on("_lkItemPhoto",_EL)}"></label></div>
      <div class="form-group"><div class="lk-ci-lbl" id="lk-it-sl">${t('colStatus')}</div><div class="ci-opts lk-rent-ps" role="group" aria-labelledby="lk-it-sl">${st('kept')}${st('collected')}${st('disposed')}</div></div>
      ${wa?`<a class="btn-sm btn-secondary lk-it-wa" data-wa-t="lkItems" href="${esc(wa)}" target="_blank" rel="noopener">${t('lkItWa')}</a>`:''}`}</div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_lkItemClose')}">${t('cancelBtn')}</button>
      <button type="button" class="btn-primary" id="lk-it-go" data-on-click="${_on('_lkItemSave')}"${P.busy||!P.loaded?' disabled aria-busy="true"':''}>${t('saveBtn')}</button></div>
  </div></div>`;
}
function _lkItemNote(v){const P=S._lkIt;if(P)P.note=String(v||'').slice(0,500);}
function _lkItemSt(k){const P=S._lkIt;if(!P)return;P.state=k;_lkItemDraw();}
// The picture made small enough to keep beside the record (1280 px at most, a JPEG under about a megabyte): a locker's
// item left behind and a found item (Lost and found, 2026-11-18) share it; '' when it cannot be made.
async function _photoSmall(f){
  try{
    const bmp=await createImageBitmap(f),sc=Math.min(1,1280/Math.max(bmp.width,bmp.height));
    const c=document.createElement('canvas');c.width=Math.max(1,Math.round(bmp.width*sc));c.height=Math.max(1,Math.round(bmp.height*sc));
    c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
    let q=.72,u=c.toDataURL('image/jpeg',q);while(u.length>1400000&&q>.3){q-=.15;u=c.toDataURL('image/jpeg',q);}
    return u.length>1400000||!/^data:image\/jpeg;base64,/.test(u)?'':u;
  }catch(e){return'';}
}
async function _lkItemPhoto(el){
  const P=S._lkIt,f=el&&el.files&&el.files[0];if(!P||!f)return;
  const u=await _photoSmall(f);
  if(!u){toast(t('errSomethingWrong'),'error');return;}
  if(S._lkIt===P){P.newPhoto=u;_lkItemDraw();}
}
async function _lkItemSave(){
  const P=S._lkIt;if(!P||P.busy||!P.loaded)return;
  if(!P.had&&!String(P.note||'').trim()&&!P.newPhoto){_lkItemClose();return;} // nothing noted and nothing on file: no empty item is made (it could never be removed)
  if(_roNow()){_roRefusal();return;}
  P.busy=true;_lkItemDraw();
  const row={rental_id:P.rid,note:String(P.note||'').trim(),state:P.state};if(P.newPhoto)row.photo=P.newPhoto;
  const r=_lkItemRental()||{},l=r.locker_id&&_lkById(r.locker_id); // this item's own rental, read before the write
  const refused=await _wr(sb.from('locker_items').upsert(row,{onConflict:'rental_id'}),'locker items');
  P.busy=false;
  // Its own dialog only (bug hunt 2026-11-18): the answer cleared and closed whichever item's dialog was open by then, and with
  // none open it left out the history line and the list
  const open=S._lkIt===P;
  if(refused){if(open)_lkItemDraw();return;}
  logAction(_lgw(()=>`${t('lkItems')}${l?' '+l.code:''}: ${_lkItStTxt(row.state)}${row.note?' · '+row.note:''}`),{k:'locker',e:'locker_rental',id:P.rid});
  if(open){toast(t('lkItSaved'),'success');_lkItemClose();}
  _lkItemsLoad(true);
}
// ── The report (the owner, 2026-11-09): per evening, the rentals, the lockers used and how full, the money, the not collected ──
function _lkRpState(){return S._lkRp||(S._lkRp={days:30,rows:null,at:0,busy:false,err:false,for:0});}
async function _lkRpLoad(force){
  const R=_lkRpState();if(R.busy||(!force&&R.at&&R.for===R.days&&Date.now()-R.at<(R.rows?60000:8000)))return; // a failed read is tried again after a pause (or by Retry), never on every paint: its own repaint asked again at once, endlessly
  R.busy=true;const n=R.days;
  // page by page (bug hunt 2026-11-18): one request stops at 1,000 rows, and the totals and the sheet came out short with no sign
  const from=_ksaYmd(Date.now()-(n-1)*864e5),to=todayStr();
  let r;try{r=await _pagedAll(()=>sb.from('locker_rentals').select('id,day,period,locker_id,price,status,receipt_id,cancel_reason,returned_by').gte('day',from).lte('day',to).order('id'),'id');}catch(e){r={error:e};}
  R.busy=false;R.at=Date.now();R.for=n;
  if(r.error)R.err=true;else{R.err=false;R.rows=r.data||[];}
  if(S.view==='staff'&&S.staffTab==='lockers'&&S.lkView==='report')renderLockers();
}
function _lkRpDays(n){const R=_lkRpState();R.days=n;R.rows=null;renderLockers();_lkRpLoad(true);}
function _lkRpCalc(){
  const R=_lkRpState(),units=Math.max(1,(_lkState().lockers||[]).filter(l=>l.status!=='retired').length),by={};
  (R.rows||[]).forEach(r=>{
    const d=String(r.day),o=by[d]||(by[d]={day:d,rentals:0,used:new Set(),rev:0,ns:0});
    if((r.status==='cancelled'&&/^(not collected|booking noshow)$/.test(r.cancel_reason||''))||(r.status==='returned'&&r.returned_by==='no-show'))o.ns++;
    if(r.status==='cancelled'){if(_lkKept(r))o.rev+=Number(r.price)||0;return;} // cancelled with no refund: its money was kept
    o.rentals++;
    if(r.locker_id&&(r.status==='in_use'||r.status==='returned'))o.used.add(r.locker_id);
    if(r.status==='in_use'||r.status==='returned'||r.receipt_id)o.rev+=Number(r.price)||0;
  });
  const days=Object.values(by).sort((a,b)=>b.day.localeCompare(a.day)).map(o=>({day:o.day,rentals:o.rentals,used:o.used.size,occ:Math.round(o.used.size/units*100),rev:Math.round(o.rev*100)/100,ns:o.ns}));
  const tot={rentals:0,used:0,rev:0,ns:0};days.forEach(d=>{tot.rentals+=d.rentals;tot.used+=d.used;tot.rev+=d.rev;tot.ns+=d.ns;});
  tot.occ=days.length?Math.round(days.reduce((s,d)=>s+d.occ,0)/days.length):0;tot.rev=Math.round(tot.rev*100)/100;
  return{days,tot};
}
function _lkRpHtml(){
  const R=_lkRpState();
  const pill=n=>`<button type="button" class="filter-pill${R.days===n?' active':''}" aria-pressed="${R.days===n}" data-on-click="${_on("_lkRpDays",n)}">${esc(_tn('cntDays',n))}</button>`;
  const head=`<div class="filter-row lk-res-f">${pill(7)}${pill(30)}${pill(90)}<button type="button" class="btn-sm btn-secondary lk-rp-csv" data-on-click="${_on("_lkRpCsv")}"${R.rows&&R.rows.length?'':' disabled'}>${ICON_EXPORT} ${t('anExportCsv')}</button></div>`;
  if(!R.rows)return head+(R.err?_loadErr(t('errConnection'),_on("_lkRpLoad",true)):skeletonList());
  const {days,tot}=_lkRpCalc();
  if(!days.length)return head+_emptyState(t('lkRpEmpty'));
  const tr=(c,d,b)=>`<tr${b?' class="lk-rp-tot"':''}><th scope="row">${esc(c)}</th><td>${d.rentals}</td><td>${d.used}</td><td>${d.occ}%</td><td><bdi>${esc(_money(d.rev,_NOISO))}</bdi></td><td>${d.ns}</td></tr>`;
  return head+`<div class="lk-rp-wrap"><table class="t-cards lk-rp"><thead><tr><th scope="col">${t('lkRpEvening')}</th><th scope="col">${t('lkRpRentals')}</th><th scope="col">${t('lkRpUsed')}</th><th scope="col">${t('lkRpOcc')}</th><th scope="col">${t('lkRpRevenue')}</th><th scope="col">${t('lkRpNoShow')}</th></tr></thead>
    <tbody>${tr(t('lkRpTotal'),tot,true)}${days.map(d=>tr(shortDate(d.day),d)).join('')}</tbody></table></div>`;
}
function _lkRpCsv(){
  const {days,tot}=_lkRpCalc();
  _downloadCsv(`lockers-${_lkRpState().days}-days.csv`,[[t('lkRpEvening'),t('lkRpRentals'),t('lkRpUsed'),t('lkRpOcc'),t('lkRpRevenue'),t('lkRpNoShow')],
    ...days.map(d=>[d.day,d.rentals,d.used,d.occ+'%',d.rev,d.ns]),[t('lkRpTotal'),tot.rentals,tot.used,tot.occ+'%',tot.rev,tot.ns]],t('lkViewReport'),days.length);
}
// ── The maintenance log (the owner, 2026-11-09): why a locker is out of service, and its history (locker_events) ──
const LK_OUT_WHY=['lkOutBroken','lkOutKey','lkOutDoor','lkOutClean'];
function _lkOutAsk(id){const l=_lkById(id);if(!l)return;S._lkOut={id,why:'',other:'',ret:document.activeElement};_lkOutDraw();setTimeout(()=>{const b=document.querySelector('#lk-out .toggle-btn');if(b)b.focus();},60);}
function _lkOutClose(){const P=S._lkOut;S._lkOut=null;_lkOutDraw();if(P&&P.ret&&P.ret.focus)try{P.ret.focus();}catch(_){}}
function _on__lkOutBg(event,el){if(event.target===el)_lkOutClose();}
function _lkOutDraw(){
  const P=S._lkOut;let m=document.getElementById('lk-out');
  if(!P){if(m){m.style.display='none';m.innerHTML='';}return;}
  if(!m){m=document.createElement('div');m.id='lk-out';document.body.appendChild(m);}
  const l=_lkById(P.id);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__lkOutBg',_EV,_EL)}"><div class="confirm-box lk-box" role="dialog" aria-modal="true" aria-labelledby="lk-out-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="lk-out-t">${esc(t('lkOutQ').replace('{0}',l?l.code:''))}</div>
      <button type="button" data-on-click="${_on('_lkOutClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody"><div class="ci-opts lk-rent-ps" role="group" aria-labelledby="lk-out-t">${LK_OUT_WHY.map(k=>`<button type="button" class="toggle-btn${P.why===k?' active':''}" aria-pressed="${P.why===k}" data-on-click="${_on("_lkOutWhy",k)}">${esc(t(k))}</button>`).join('')}</div>
      <div class="form-group cu-mt16"><label for="lk-out-other">${t('lkOutOther')}</label><input id="lk-out-other" type="text" maxlength="200" value="${esc(P.other)}" data-on-input="${_on("_lkOutOther",_P("value"))}"></div></div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_lkOutClose')}">${t('cancelBtn')}</button>
      <button type="button" class="btn-primary" data-on-click="${_on('_lkOutGo')}">${t('lkTakeOut')}</button></div>
  </div></div>`;
}
function _lkOutWhy(k){const P=S._lkOut;if(!P)return;P.why=P.why===k?'':k;_lkOutDraw();}
function _lkOutOther(v){const P=S._lkOut;if(P)P.other=String(v||'');}
async function _lkOutGo(){return _busyRun('lkOut',async()=>{ // a second tap while the write is on the wire does nothing (it wrote, logged and re-homed twice)
  const P=S._lkOut;if(!P)return;
  // a listed reason is kept as its key and worded where it is read, in the reader's language; one typed stays as typed
  const why=(P.other.trim()||P.why||'').slice(0,300);
  if(!why){toast(t('lkOutPick'),'error');return;}
  if(_roNow()){_roRefusal();return;}
  const l=_lkById(P.id);
  if(await _wr(sb.from('lockers').update({status:'out',note:why}).eq('id',P.id),'locker status'))return;
  logAction(_lgw(()=>`${l?l.code:''}: ${t('lkOutSvc')} · ${_lkWhyTxt(why)}`),{k:'locker',e:'locker',id:P.id});
  _lkOutClose();if(S._lkUE)delete S._lkUE[P.id];if(S._lkUH===P.id)_lkUnitHistFetch(P.id);
  await _lkRehome(P.id,l);
  await _lkLoad(true,S.lkDay||todayStr());
});}
// A unit out of service or retired: the reservations held on it from tonight on, key not given yet, go to another door free for
// their evening and time, else wait for a number (bug hunt 2026-11-11: since every reservation made away from the desk holds a
// door, they stayed on the broken one - their tickets naming it, Give key refused). A key already out stays with its rider.
async function _lkRehome(id,l){
  let r;try{r=await sb.from('locker_rentals').select('id,day,period,locker_id,status').gte('day',todayStr()).in('status',['reserved','in_use']);}catch(e){r={error:e};}
  if(!r||r.error)return;
  const all=r.data||[],units=(_lkState().lockers||[]).filter(u=>u.status==='available'&&u.id!==id);
  const go=async(rid,c)=>{try{return await sb.rpc('staff_locker_edit',{p_rental:rid,p_day:null,p_period:null,p_code:c,p_name:null,p_customer:null,..._pinArgs()});}catch(e){return{error:e};}};
  let n=0,left=0,why=null;
  for(const x of all.filter(y=>y.locker_id===id&&y.status==='reserved')){
    let to=units.find(u=>!all.some(y=>y.id!==x.id&&y.locker_id===u.id&&y.day===x.day&&_lkOverlap(y.period,x.period)));
    let a=await go(x.id,to?to.code:'');
    if(a.error&&to){a=await go(x.id,'');to=null;} // that door went meanwhile: no number, staff give one
    if(a.error){left++;why=a.error;continue;} // still on this door: said below with the server's words (bug hunt 2026-11-18: skipped in silence)
    x.locker_id=to?to.id:null;n++;
  }
  if(n){toast(t('lkRehomed').replace('{0}',String(n)),'info');logAction(_lgw(()=>`${l?l.code:''}: ${t('lkRehomed').replace('{0}',String(n))}`),{k:'locker',e:'locker',id});}
  if(left){toast(`${t('lkRehomeLeft').replace('{0}',String(left))} · ${_lkSay(why)}`,'error');logAction(_lgw(()=>`${l?l.code:''}: ${t('lkRehomeLeft').replace('{0}',String(left))}`),{k:'locker',e:'locker',id});}
}
async function _lkUnitHist(id){
  S._lkUH=S._lkUH===id?null:id;renderLockers();if(!S._lkUH)return;
  await _lkUnitHistFetch(id);
}
// A unit's events, read when its History opens and again when its status changes with History open (left
// unread, the open panel showed the loading wheel until it was closed and opened again)
async function _lkUnitHistFetch(id){
  let r;try{r=await sb.from('locker_events').select('at,by_name,kind,reason').eq('locker_id',id).order('at',{ascending:false}).limit(50);}catch(e){r={error:e};}
  S._lkUE=S._lkUE||{};S._lkUE[id]=r&&!r.error?(r.data||[]):[];renderLockers();
}
function _lkUnitHistHtml(id){
  const ev=S._lkUE&&S._lkUE[id];if(!ev)return skeletonList();
  if(!ev.length)return`<div class="lk-muted">${esc(t('askNoneHere'))}</div>`;
  const lab={added:'lkEvAdded',out:'lkOutSvc',back:'lkBackInSvc',retired:'lkRetired',note:'lkEvNote'};
  return`<ul class="lk-ev">${ev.map(e=>`<li><b>${esc(t(lab[e.kind]||'lkEvNote'))}</b>${e.reason?' · '+esc(_lkWhyTxt(e.reason)):''}<span class="lk-muted"> · ${esc(e.by_name||'')} · ${esc(shortDate(_ksaYmd(+new Date(e.at))))}</span></li>`).join('')}</ul>`;
}
function _lkResGive(id){S._lkGiveRow=id||null;S._lkGiveTxt='';renderLockers();if(id)setTimeout(()=>{const i=document.getElementById('lk-give-in');if(i)i.focus();},40);}
// The number being typed is kept: a repaint (realtime, the evening read again) rebuilt the box empty, and the digits
// typed after it made another locker's number (the 2 of a 12)
function _lkGiveIn(v){S._lkGiveTxt=String(v??'');}
function _lkGiveKey(ev,el){if(ev.key==='Enter'){ev.preventDefault();_lkGiveGo(el.value);}else if(ev.key==='Escape'){ev.preventDefault();_lkResGive('');}}
async function _lkGiveGo(v){
  const id=S._lkGiveRow;if(!id)return;
  if(v==null){const i=document.getElementById('lk-give-in');v=i?i.value:'';}
  if(!String(v||'').trim())return;
  if(await _lkGive(id,v,S.lkDay||todayStr())){S._lkGiveRow=null;S._lkGiveTxt='';renderLockers();}
}
async function _lkUndoBack(id,day){
  if(!await _lkCall('staff_locker_cancel',{p_rental:id,p_reason:'',p_undo:true},day))return;
  toast(t('lkUndone'));
}
function _lkUrl(code){return SITE_URL+'/lockers/'+encodeURIComponent(code);}
function _lkUnitsHtml(){
  const units=_lkState().lockers||[],F=S._lkAdd||{from:'',to:''};
  const add=`<div class="lk-add" role="group" aria-labelledby="lk-add-l"><div class="lk-ci-lbl" id="lk-add-l">${t('lkAddUnits')}</div>
    <label class="filter-field"><span class="filter-field-lbl">${t('lkFrom')}</span><input id="lk-add-from" type="text" data-num min="1" max="9999" inputmode="numeric" value="${esc(F.from)}" class="lk-in-s"></label>
    <label class="filter-field"><span class="filter-field-lbl">${t('lkTo')}</span><input id="lk-add-to" type="text" data-num min="1" max="9999" inputmode="numeric" value="${esc(F.to)}" class="lk-in-s"></label>
    <button type="button" class="btn-primary btn-sm" data-on-click="${_on("_lkAddUnits")}">${t('lkAddGo')}</button></div>`;
  const row=l=>`<div class="lk-res-row${l.status==='retired'?' lk-ret':''}">
    <div class="lk-res-code">${esc(l.code)}</div>
    <div class="lk-res-who">${esc(t(l.status==='available'?'lkInSvc':l.status==='out'?'lkOutSvc':'lkRetired'))}${l.status==='out'&&l.note?` · <bdi>${esc(_lkWhyTxt(l.note))}</bdi>`:''}<div class="lk-muted lk-url"><bdi>${esc(_lkUrl(l.code))}</bdi></div></div>
    <div class="lk-res-acts">
      <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkCopy",l.code)}">${t('lkCopyLink')}</button>
      <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkQr",l.code)}">${t('lkQr')}</button>
      ${l.status==='available'?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on("_lkUnitSet",l.id,'out')}">${t('lkTakeOut')}</button>`:l.status==='out'?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkUnitSet",l.id,'available')}">${t('lkBackInSvc')}</button>`:''}
      ${l.status!=='retired'?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on("_lkUnitSet",l.id,'retired')}">${t('lkRetire')}</button>`:''}
      <button type="button" class="btn-sm btn-muted" aria-expanded="${S._lkUH===l.id}" data-on-click="${_on("_lkUnitHist",l.id)}">${t('lkUnitHist')}</button>
    </div>${S._lkUH===l.id?`<div class="lk-ev-wrap">${_lkUnitHistHtml(l.id)}</div>`:''}</div>`;
  const live=units.filter(l=>l.status!=='retired'),ret=units.filter(l=>l.status==='retired');
  return`${add}
    ${live.length?`<div class="lk-units-h"><span>${esc(_tn('lkUnitsCount',String(live.length)))}</span><span class="lk-sh-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkPageQr")}">${t('lkPageQr')}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_lkQrAll")}">${t('lkAllQr')}</button></span></div><div class="lk-res">${live.map(row).join('')}</div>`:_emptyState(t('lkNone'))}
    ${ret.length?`<details class="lk-ret-d"><summary>${t('lkRetired')} (${ret.length})</summary><div class="lk-res">${ret.map(row).join('')}</div></details>`:''}`;
}
async function _lkAddUnits(){
  if(_roNow()){_roRefusal();return;}
  const val=id=>String((document.getElementById(id)||{}).value||'');
  const pre='',a=parseInt(val('lk-add-from'),10),b=parseInt(val('lk-add-to')||val('lk-add-from'),10); // plain numbers (the owner, 2026-11-09)
  S._lkAdd={from:isFinite(a)?String(a):'',to:isFinite(b)?String(b):''};
  if(!(a>=1)||!(b>=a)||b>9999||b-a>199){toast(t('lkAddBad'),'error');renderLockers();return;}
  const have=new Set((_lkState().lockers||[]).filter(l=>l.status!=='retired').map(l=>l.code)),rows=[];
  for(let i=a;i<=b;i++){const c=pre+i;if(!have.has(c))rows.push({code:c});}
  if(!rows.length){toast(t('lkAddNone'));renderLockers();return;}
  if(await _wr(sb.from('lockers').insert(rows),'add lockers'))return;
  toast(_tn('lkUnitsAdded',String(rows.length)));
  logAction(_lgw(()=>`${t('lkAddUnits')}: ${rows[0].code}${rows.length>1?'–'+rows[rows.length-1].code:''}`),{k:'locker',e:'locker',id:rows[0].code});
  S._lkAdd={from:'',to:''};
  await _lkLoad(true,S.lkDay||todayStr());
}
function _lkUnitSet(id,st){
  const l=_lkById(id);if(!l)return;
  if(st==='out'){_lkOutAsk(id);return;} // the reason first (the maintenance log, 2026-11-09)
  const go=()=>_busyRun('lkUnit:'+id,async()=>{ // one write, one log line and one re-homing pass per locker at a time
    if(_roNow()){_roRefusal();return;}
    if(await _wr(sb.from('lockers').update(st==='available'?{status:st,note:''}:{status:st}).eq('id',id),'locker status'))return;
    if(S._lkUE)delete S._lkUE[id];if(S._lkUH===id)_lkUnitHistFetch(id);
    logAction(_lgw(()=>`${l.code}: ${t(st==='available'?'lkInSvc':st==='out'?'lkOutSvc':'lkRetired')}`),{k:'locker',e:'locker',id});
    if(st!=='available')await _lkRehome(id,l);
    await _lkLoad(true,S.lkDay||todayStr());
  });
  if(st==='retired')confirmDialog({title:t('lkRetireQ').replace('{0}',l.code),body:'',confirmLabel:t('lkRetire'),confirmClass:'btn-red',onConfirm:go});else go();
}
async function _lkCopy(code){const u=_lkUrl(code);try{await navigator.clipboard.writeText(u);toast(t('lkLinkCopied'),'success');}catch(e){toast(u,'info');}}
// A label to print: the code its tag holds, as a QR, with the number under it.
function _lkLabelSvg(code,W,url,txt){txt=txt||code;return`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W+Math.round(W*0.16)}" viewBox="0 0 ${W} ${W+Math.round(W*0.16)}"><rect width="100%" height="100%" fill="#fff"/>${QR.svg(url||_lkUrl(code),{size:W,margin:4,logo:false,pad:Math.round(W/20),label:txt})}<text x="${W/2}" y="${W+Math.round(W*0.11)}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="${Math.round(W*(txt.length>6?0.055:0.11))}" fill="#0b2018">${esc(txt)}</text></svg>`;}
// The poster for the cabinet (the owner, 2026-11-09): micromobility.sa/lockers, where anyone signs up and picks a locker.
async function _lkPageQr(){
  await _loadQrcode();if(!window.qrcode){toast(t('errSomethingWrong'),'error');return;}
  const u=SITE_URL+'/lockers';_lkDl(_lkLabelSvg('',768,u,u.replace(/^https?:\/\//,'')),'lockers-page-qr.svg');
}
function _lkDl(svg,name){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},4000);}
async function _lkQr(code){
  await _loadQrcode();if(!window.qrcode){toast(t('errSomethingWrong'),'error');return;}
  _lkDl(_lkLabelSvg(code,512),`locker-${code}.svg`);
}
// Every unit's label on one sheet, four to a row.
async function _lkQrAll(){
  await _loadQrcode();if(!window.qrcode){toast(t('errSomethingWrong'),'error');return;}
  const units=(_lkState().lockers||[]).filter(l=>l.status!=='retired');if(!units.length)return;
  const W=256,H=W+Math.round(W*0.16),G=24,cols=4,n=Math.ceil(units.length/cols);
  const cells=units.map((l,i)=>`<g transform="translate(${(i%cols)*(W+G)},${Math.floor(i/cols)*(H+G)})">${_lkLabelSvg(l.code,W)}</g>`).join('');
  const w=cols*(W+G)-G,h=n*(H+G)-G;
  _lkDl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#fff"/>${cells}</svg>`,'locker-labels.svg');
}
// The history: the last sixty days of rentals, newest first.
async function _lkHistLoad(force){
  const H=S._lkH||(S._lkH={rows:null,at:0,busy:false,err:false});
  if(H.busy||(!force&&H.at&&Date.now()-H.at<30000))return;
  H.busy=true;
  // with the on-the-house and refund columns, as the evening read (bug hunt 2026-11-18: a free or refunded locker read "At the till")
  const L=_lkState(),q=c=>_pagedAll(()=>sb.from('locker_rentals').select(c).gte('day',_ksaYmd(Date.now()-60*864e5)).order('day',{ascending:false}).order('created_at',{ascending:false}).order('id')); // paged past 1,000 (bug hunt 2026-12-09)
  let r;try{r=await q(LK_COLS+(L.noX?'':LK_COLS_X));
    if(r&&r.error&&!L.noX&&(String(r.error.code)==='42703'||/house|refunded|till_lines/.test(String(r.error.message||'')))){L.noX=true;r=await q(LK_COLS);}}catch(e){r={error:e};}
  H.busy=false;H.at=Date.now();
  if(r.error){H.err=true;if(_lkGone(r.error))_lkState().gone=true;}else{H.err=false;H.rows=r.data||[];}
  if(!_lkState().lockers)await _lkLoad(false);
  if(S.view==='staff'&&S.staffTab==='lockers'&&S.lkView==='history')renderLockers();
}
function _lkHistQ(v){S._lkHq=String(v||'');_debRender('lkhq',()=>{const b=document.getElementById('lk-hist');if(b)b.innerHTML=_lkHistList();});}
function _lkHistSet(k,v){S['_lkH'+k]=v;renderLockers();}
function _lkHistMore(){_capMore('lkh',300);const b=document.getElementById('lk-hist');if(b)b.innerHTML=_lkHistList();else renderLockers();}
function _lkHistShown(){
  const H=S._lkH,q=(S._lkHq||'').trim().toLowerCase(),st=S._lkHst||'',pd=S._lkHpd||'';
  return((H&&H.rows)||[]).filter(r=>(!st||r.status===st)&&(!pd||r.period===pd)&&(!q||_sxHit(r.name,q)||_lkCodeOf(r).toLowerCase().includes(q)));
}
// Who moved it last, in words: the database writes 'rider' for one made or called off in the booking app, 'page' for one from the
// lockers page and 'staff' for a login without a name; the rest is a staff member's own name.
function _lkHistBy(r){const w=r.returned_by||r.cancelled_by||r.assigned_by||r.created_by||'';return w==='rider'||w==='page'?t('colRider'):w==='staff'?t('scStaff'):w;}
function _lkHistSt(r){return r.status==='cancelled'?_lkCxTxt(r):t(r.status==='returned'?'lkReturned':r.status==='in_use'?'lkInUse':'lkReservedS');}
// The rentals shown, a line each with what its row says (design-staff-10).
function _lkHistCsv(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const L=_lkHistShown();if(!L.length){toast(t('catNoMatch'),'warning');return;}
  _downloadCsv('locker_history.csv',[[t('colDate'),t('lkPeriod'),t('lkTitle'),t('nameLabel'),t('colBookingNum'),t('colPrice'),t('colPayment'),t('colStatus'),t('logsColBy')],
    ...L.map(r=>{const e=r.booking_id&&_qGet(r.booking_id);return[r.day,_lkPeriodTxt(r.period),_lkCodeOf(r),r.name,e?e.queueNum:r.booking_id?'':t('lkWalkup'),Number(r.price)||0,_lkPayTxt(r),_lkHistSt(r),_lkHistBy(r)];})],t('tabLockers'));
}
function _lkHistList(){
  const list=_lkHistShown();
  if(!list.length)return _emptyState(t(S._lkHst||S._lkHpd||(S._lkHq||'').trim()?'catNoMatch':'lkHistEmpty')); // hidden by the search or a filter is not "none in 60 days"
  return`<div class="lk-res">${list.slice(0,_capN('lkh',300)).map(r=>`<div class="lk-res-row">
    <div class="lk-res-code">${esc(_lkCodeOf(r)||'—')}</div>
    <div class="lk-res-who">${_lkWho(r)}<div class="lk-muted">${esc(shortDate(String(r.day)))} · <bdi>${esc(_lkPeriodTxt(r.period))}</bdi> · ${esc(_money(r.price,_NOISO))} · ${esc(_lkPayTxt(r))}</div></div>
    <div class="lk-res-st">${esc(_lkHistSt(r))}<div class="lk-muted">${esc(_lkHistBy(r))}</div></div>
  </div>`).join('')}</div>${_nOfM(Math.min(list.length,_capN('lkh',300)),list.length,_on('_lkHistMore'),300)}`;
}
function _lkHistHtml(){
  const H=S._lkH;
  if(!H||!H.rows)return H&&H.err?_loadErr(t('errConnection'),_on("_lkHistLoad",true)):skeletonList();
  const opt=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`;
  const st=S._lkHst||'',pd=S._lkHpd||'';
  const main=_fField(t('colStatus'),`<select aria-label="${esc(t('colStatus'))}" data-on-change="${_on("_lkHistSet","st",_P("value"))}">${opt('',t('filterAll'),!st)}${[['in_use','lkInUse'],['returned','lkReturned'],['reserved','lkReservedS'],['cancelled','lkCancelled']].map(([v,k])=>opt(v,t(k),st===v)).join('')}</select>`)
    +_fField(t('lkPeriod'),`<select aria-label="${esc(t('lkPeriod'))}" data-on-change="${_on("_lkHistSet","pd",_P("value"))}">${opt('',t('filterAll'),!pd)}${['early','late','both','pm'].map(p=>opt(p,_lkPeriodTxt(p),pd===p)).join('')}</select>`);
  return`<div class="filter-bar">${listToolbar({key:'lkh',q:{v:S._lkHq,fn:_on('_lkHistQ',_P('value')),ph:t('lkSearch'),id:'lk-hq'},f:[main,'',_fS(S,'_lkHpd _lkHst')],views:'lockers',csv:H.rows.length?_on('_lkHistCsv'):''})}</div>
    <div id="lk-hist">${_lkHistList()}</div>`;
}

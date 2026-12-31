// ── Check-in and return, the round of 2026-12-30 (the desk part: every name here is called through _s10W) ──
// The size that fit (option 16): kept for the rider's next bookings, Bike prep and the bike crew's list. Asked in a small
// centred window when a bike was changed for its size: Handed on a Too small / Too big request, a change to a bike of
// another size, or Size that fit in the rider's menu. One tap keeps it; a tap on the size already kept forgets it.
const ACK_SIZES=['XS','S','M','L','XL'];
async function _ackFitSync(force){
  const F=S._ackFits||(S._ackFits={at:0,n:0,busy:false,no:false}),n=getQueue().length,age=Date.now()-F.at;
  if(F.no||F.busy||!sb||S.view!=='staff'||_isOffline()||!(force===true||!F.at||age>18e4||n!==F.n&&age>15e3))return;
  F.busy=true;F.at=Date.now();F.n=n;
  let r;try{r=await sb.rpc('staff_rider_fits');}catch(err){r={error:err};}
  F.busy=false;
  if(r.error){if(_rpcAbsent(r.error))F.no=true;return;} // before the migration: the chart alone
  const m=r.data&&typeof r.data==='object'&&!Array.isArray(r.data)?r.data:{};
  if(JSON.stringify(m)===JSON.stringify(_RIDER_FITS))return;
  _RIDER_FITS=m;_qPaintSoon();
}
// Only a rider with an account can be known next time, and a child's bike has no size.
function _ackFitCan(e){return!!e&&!!e.customerId&&e.status==='active'&&_editOk('queue')&&!(S._ackFits&&S._ackFits.no)&&_needsBike(_rowSess(e))&&!_isOwnBike(e)&&!['None','Kids'].includes(resolvedType(e))&&!(Number(e.height)>0&&Number(e.height)<=KIDS_MAX_CM);}
function _ackFitAsks(p){return!!p&&(p.fault==='small'||p.fault==='big');}
function _ackFitItem(e){return _ackFitCan(e)?{label:t('ackFitT'),run:`_ackFitOpen('${e.id}')`,act:()=>_ackFitOpen(e.id)}:null;}
// The bike was changed: to another size than the rider had, and not the one already expected.
function _ackFitSwap(id,oldId,newId){
  const e=_qGet(id),a=bikeById(oldId),b=bikeById(newId);
  if(!a||!b||!b.size||b.type==='Kids'||a.size===b.size||!_ackFitCan(e)||_fitOf(e,b.type)===b.size)return;
  _ackFitOpen(id,b.type,b.size);
}
function _ackFitOpen(id,ty,sug){
  const e=_qGet(id);if(!_ackFitCan(e))return;
  const rt=resolvedType(e);ty=ty&&ty!=='Any'?ty:rt;
  S._ackFit={id,any:ty==='Any',ty:ty==='Any'?'':ty,sug:sug||'',busy:'',msg:''};S._dkFrom=document.activeElement;_ackFitPaint();
}
function _ackFitPaint(){
  const F=S._ackFit,e=F&&_qGet(F.id);if(!e)return;
  const cur=F.ty?_fitKept(e,F.ty):'',ch=(v,l,on,fn,x)=>`<button type="button" class="toggle-btn${on?' active':''}${x||''}" aria-pressed="${!!on}"${F.busy||fn==='_ackFitPick'&&!F.ty?' disabled':''} data-on-click="${_on(fn,v)}">${esc(l)}</button>`;
  _dkSheet(t('ackFitT'),`<p class="ack-fit-who"><b><bdi dir="ltr">#${esc(String(e.queueNum??''))}</bdi> <bdi>${esc(e.name||'')}</bdi></b>${F.ty?' · '+esc(typeLabel(F.ty)):''}${e.height?` · <bdi>${esc(e.height+' '+t('cmUnit'))}</bdi>`:''}</p>
    ${F.any?`<div class="ack-fit" role="group" aria-label="${esc(t('bikeTypeLabel'))}">${['Road','Hybrid','Mountain'].map(v=>ch(v,typeLabel(v),F.ty===v,'_ackFitType')).join('')}</div>`:''}
    <div class="ack-fit" id="ack-fit" role="group" aria-label="${esc(t('ackFitT'))}">${ACK_SIZES.map(z=>ch(z,z,z===(F.sug||cur),'_ackFitPick')).join('')}</div>
    <p id="ack-fit-msg" class="ack-fit-msg" role="alert">${esc(F.msg)}</p>`);
  const f=document.querySelector('#ack-fit .active')||document.querySelector('#ack-fit button:not([disabled])');if(f)f.focus();
}
function _ackFitType(v){const F=S._ackFit;if(F&&!F.busy){F.ty=v;F.msg='';_ackFitPaint();}}
async function _ackFitPick(z){
  const F=S._ackFit,e=F&&_qGet(F.id);if(!e||F.busy||!F.ty)return;
  const v=_fitKept(e,F.ty)===z&&z!==F.sug?'':z;
  F.busy=z;F.msg='';_ackFitPaint();
  let r;try{r=await sb.rpc('staff_rider_fit',{p_booking:e.id,p_size:v,p_type:F.ty});}catch(err){r={error:err};}
  F.busy='';
  const ok=!r.error&&r.data&&r.data.ok===true;
  if(ok){
    const m={...(_own(_RIDER_FITS,e.id)?_RIDER_FITS[e.id]:{})},k=_fitBase(F.ty);if(v)m[k]={z:v,h:e.height||null};else delete m[k];
    _RIDER_FITS={..._RIDER_FITS,[e.id]:m};
    logAction(_lgw(()=>`${t('ackFitT')}: #${e.queueNum??''} ${e.name||''} · ${typeLabel(F.ty)} ${v||'—'}`),{k:'fit',e:'booking',id:e.id});
    _qPaintSoon();_ackFitSync(true);
  }else F.msg=r.error?(_rpcAbsent(r.error)?t('dbPending'):_errMessage(r.error)):t('errSomethingWrong');
  if(S._ackFit!==F||!document.getElementById('ack-fit'))return; // closed meanwhile
  if(ok){S._ackFit=null;_dkClose();}else _ackFitPaint();
}
// Money still owed from an earlier night (option 28): one line for each unpaid ride of the account before this night, with
// Paid now beside it (the booking's own pay menu). The check-in goes on whatever is owed. The account window has the same lines.
function _ackDay(e){return String((e&&(e.sessionDate||e.sessionId))||'').slice(0,10);}
function _ackOwedRows(cid,before){
  return cid?(_ahByCust().get(String(cid))||[]).filter(x=>(x.status==='done'||x.status==='active')&&_brOwes(x)&&!_ownFree(x)&&!_payOnl(x)&&_ackDay(x)<before).sort((a,b)=>_ackDay(b).localeCompare(_ackDay(a))||(a.queueNum||0)-(b.queueNum||0)):[];
}
function _ackOwedHtml(rows,name){
  if(!rows.length)return'';
  const ed=_editOk('queue'),nm=s=>String(s||'').trim().toLowerCase();
  return`<div class="ack-owed" role="note">${rows.map(x=>`<div class="ack-owe"><span>${_artIcon('warn',13)} <b>${esc(t('ackOwes')).replace('{0}',()=>_money(_brAmt(x))).replace('{1}',()=>`<bdi>${esc(_coXDay(_ackDay(x)))}</bdi>`)}</b>${nm(x.name)!==nm(name)?` · <bdi>${esc(x.name||'')}</bdi>`:''}</span>${ed?`<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('ackPaidNow')+' · '+_coXDay(_ackDay(x))+' · '+(x.name||''))}" data-on-click="${_on('showPayMenu',x.id,_EV)}">${esc(t('ackPaidNow'))}</button>`:''}</div>`).join('')}</div>`;
}
function _ackOwed(e){return e?_ackOwedHtml(_ackOwedRows(e.customerId,_ackDay(e)),e.name):'';}
function _ackOwedAh(a){return a&&a.custId?_ackOwedHtml(_ackOwedRows(a.custId,todayStr()),a.name):'';}
// The height put right inside the check-in (option 4): a tap on it opens a small field, the size beside it follows each digit,
// and it is written once the check-in (or its save) has landed: on the booking and, for the account's own rider, on the account.
// Held in S._ciH like the collection area's pick, so a Close keeps it with the rider's draft.
function _ackHNum(H){H=H||S._ciH;const s=String((H&&H.txt)||'').trim(),n=/^\d{2,3}$/.test(s)?Number(s):NaN;return n>=80&&n<=230?n:NaN;}
function _ackHSize(e){const n=_ackHNum();return Number.isNaN(n)?'':_entryFitText({...e,height:n});}
function _ackHChip(e){
  const H=S._ciH&&S._ciH.id===e.id?S._ciH:null;
  if(H&&H.open)return`<span class="ack-hed"><label for="ack-h">${esc(t('heightLabel'))}</label><input id="ack-h" type="text" inputmode="numeric" maxlength="3" autocomplete="off" value="${esc(H.txt)}" aria-describedby="ack-hz" data-on-input="${_on('_ackHType',_P('value'))}" data-on-keydown="${_on('_ackHKey',_EV)}"><span class="ack-hu">${esc(t('cmUnit'))}</span><b id="ack-hz" aria-live="polite">${esc(_ackHSize(e))}</b><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_ackHOk')}">${esc(t('doneBtn'))}</button></span>`;
  const h=H&&!Number.isNaN(_ackHNum())?_ackHNum():Number(e.height)||0,z=h?_entryFitText(_ciEff(e)):'';
  return`<button type="button" id="ack-hb" class="ci-height bkm-height ack-hb${h?'':' ack-hb0'}" aria-label="${esc(t('ackHEdit')+(h?' · '+h+' '+t('cmUnit'):''))}" data-on-click="${_on('_ackHOpen')}"><bdi>${h?`${h} ${esc(t('cmUnit'))}${z?' · '+esc(z):''}`:esc(t('heightLabel'))}</bdi>${_artIcon('pencil',13)}</button>`;
}
function _ackHOpen(){
  const e=_qGet(S._ciId);if(!e)return;
  const H=S._ciH&&S._ciH.id===e.id?S._ciH:null;
  S._ciH={id:e.id,txt:H?H.txt:Number(e.height)>0?String(e.height):'',open:true};S._ciErr=null;renderCheckinModal();
  const i=document.getElementById('ack-h');if(i){i.focus();try{i.select();}catch(_){}}
}
function _ackHType(v){
  const H=S._ciH;if(!H)return;
  H.txt=_asciiDigits(v).replace(/\D/g,'').slice(0,3);
  const i=document.getElementById('ack-h');if(i&&i.value!==H.txt)i.value=H.txt;
  const z=document.getElementById('ack-hz'),e=_qGet(H.id);if(z&&e)z.textContent=_ackHSize(e);
}
function _ackHKey(ev){if(ev.key==='Enter'){ev.preventDefault();_ackHOk();}}
function _ackHFocus(){const b=document.getElementById('ack-hb');if(b)b.focus();}
// '' when the height can be saved, else why not.
function _ackHWhy(e){const H=S._ciH;return H&&e&&H.id===e.id&&H.txt.trim()!==''&&Number.isNaN(_ackHNum())?t('sr3kHeightErr'):'';}
function _ackHOk(){
  const H=S._ciH,e=H&&_qGet(H.id);if(!e)return;
  const w=_ackHWhy(e);
  if(w){S._ciErr=w;renderCheckinModal();const i=document.getElementById('ack-h');if(i)i.focus();return;}
  S._ciErr=null;
  if(!H.txt.trim()||Number(H.txt)===Number(e.height))S._ciH=null;else H.open=false;
  renderCheckinModal();_ackHFocus();
}
// Written after the check-in or the save landed, through the desk outbox (kind 'height'), as _ciAreaCommit.
async function _ackHCommit(e){
  const d=e&&S._ciDrafts&&S._ciDrafts[e.id],H=e&&S._ciH&&S._ciH.id===e.id?S._ciH:d&&d.h?{txt:d.h}:null; // another rider opened meanwhile: from this one's draft
  if(!H)return;
  const h=_ackHNum(H);if(H===S._ciH)S._ciH=null;
  if(Number.isNaN(h)||h===Number(e.height))return;
  const prev={height:e.height??null,size:e.size??null},size=heightToSize(h,resolvedType(e)),a={p_booking:e.id,p_height:h,p_size:size};
  Object.assign(e,{height:h,size});
  const c=e.customerId?_custById(e.customerId):null,own=!!c&&_lfbN(c.name)===_lfbN(e.name);
  const q=await _dqTry(e.id,()=>_ackHWrite(a),{kind:'height',lk:'ackHEdit',args:a,label:_dqLabel(e),sid:e.sessionId,local:{height:h,size},prev});
  if(q.queued)return;
  const r=q.r||{};
  if(r.error||!r.data||r.data.ok!==true){Object.assign(e,prev);toast(`${_dqLabel(e)} · ${t('heightLabel')}: ${r.error?_errMessage(r.error):t('errSomethingWrong')}`,'error');return;}
  if(own)c.height=h;
  logAction(_lgw(()=>`${t('ackHEdit')}: #${e.queueNum??''} ${e.name||''} · ${prev.height||'—'} → ${h}`),{k:'height',e:'booking',id:e.id});
}
// A locker key still out when the bike comes back (option 24): "Locker 12: key still out" with Key back beside it, on the
// return sheet and the payment question; a return that asks nothing says it in a small window of its own (_ackKeyAsk).
// The line is an empty holder until the evening's lockers are read; _lkRepaint fills it, and empties it once the key is back.
function _ackKeyOut(e){
  if(!e||_lkState().gone)return null;
  const r=_lkAsRental(e,_lkDayOf(e));return r&&r.status==='in_use'?r:null;
}
function _ackKeyIn(e){
  const r=_ackKeyOut(e);if(!r)return'';
  const code=_lkCodeOf(r);
  return`<span>${_artIcon('warn',13)} <b>${esc(t('ackKeyOut')).replace('{0}',()=>`<bdi>${esc(code)}</bdi>`)}</b></span>${_editOk('lockers')||_editOk('queue')?`<button type="button" class="btn-sm btn-secondary" aria-label="${esc(t('ackKeyBack')+' · '+code)}" data-on-click="${_on('_ackKeyBack',e.id,r.id)}">${esc(t('ackKeyBack'))}</button>`:''}`;
}
function _ackKeyLine(e){
  if(!e||_lkState().gone)return'';
  setTimeout(()=>_lkLoad(false,_lkDayOf(e)),0);
  if(_ackKeyOut(e))S._ackKeySeen=e.id;
  return`<div class="ack-owe ack-key" data-ack-key="${esc(e.id)}" role="note">${_ackKeyIn(e)}</div>`;
}
function _ackKeyPaint(){
  document.querySelectorAll('[data-ack-key]').forEach(el=>{
    const e=_qGet(el.dataset.ackKey),h=e?_ackKeyIn(e):'';
    if(h&&e)S._ackKeySeen=e.id;
    if(el.innerHTML!==h&&!(h&&el.querySelector('button[disabled]')))el.innerHTML=h;
  });
  const P=S._ackKeys;if(P&&!P.some(id=>_ackKeyOut(_qGet(id)))){S._ackKeys=null;if(document.getElementById('ack-keys'))_dkClose();}
}
async function _ackKeyBack(bid,rid){
  const e=_qGet(bid);if(!e||S._ackKeyBusy)return;
  S._ackKeyBusy=rid;
  try{await _lkHandBack(rid,_lkDayOf(e));}finally{S._ackKeyBusy=null;}
  _ackKeyPaint();
}
// After a return: the keys its riders still hold, unless the sheet already said so.
async function _ackKeyAsk(ids){
  const seen=S._ackKeySeen;S._ackKeySeen=null;
  const es=ids.map(_qGet).filter(e=>e&&e.id!==seen);if(!es.length||_lkState().gone||_isOffline())return;
  for(const d of new Set(es.map(_lkDayOf)))await _lkLoad(false,d);
  const out=es.filter(_ackKeyOut);if(!out.length||S.view!=='staff')return;
  S._ackKeys=out.map(e=>e.id);S._dkFrom=document.activeElement;
  _dkSheet(t('ackKeyT'),`<div id="ack-keys" class="ack-owed">${out.map(e=>`<div class="ack-kr"><b><bdi dir="ltr">#${esc(String(e.queueNum??''))}</bdi> <bdi>${esc(e.name||'')}</bdi></b>${_ackKeyLine(e)}</div>`).join('')}</div>`);
  S._ackKeySeen=null;
}
// What a walk-in pays, on its form (option 3): To collect, for every rider on it, by the prices the booking itself takes
// (_wiInsertRiders), and the amount can be changed there (the owner: "and allow to edit the amount"). A changed amount goes
// through the price editor's own door once the riders are in (staff_set_price: the PIN, an approver over the limit), shared
// over the group by what each one pays. Paid asks cash, card or transfer, as the check-in does.
function _ackWiRows(){
  const sess=_sessDisp(document.getElementById('wi-sess')?.value);if(!sess||_isFreeRide(sess)||S._wiBnw)return null;
  _wiSync();
  const ok=_wiTypes(sess),bk=_wiBikeOn(sess),kt=_isKtri(sess),off=kt&&!bk?((_wiKt()||{}).race==='visitor'?'Own':'None'):'';
  const name=(document.getElementById('wi-name')?.value||'').trim(),phone=_asciiDigits(document.getElementById('wi-phone')?.value||'').trim();
  const c=_custById(S._wiCustId)||((name||phone)?_linkCustomer(name,phone,null):null),n=s=>String(s||'').trim().toLowerCase();
  const cost=(ty,own)=>!ty?null:own&&_custHouseFor(own,ty,sess)?0:Number(_evSeatPrice(sess)??priceForType(ty))||0;
  const ty0=bk?_dkXWiType(name,phone,ok):off||S._wiType||'Any';
  return[cost(ty0,c&&(_isBbg(c)||n(c.name)===n(name))?c:null),...(S._wiRiders||[]).map(r=>cost(bk?_xType(r,ok):off||(ok.includes(r.type)?r.type:'Any'),c&&_isBbg(c)?c:null))];
}
function _ackR2(n){return Math.round(n*100)/100;}
function _ackWiPaint(){
  const box=document.getElementById('wi-amt');if(!box)return;
  const rows=_ackWiRows(),base=rows?_ackR2(rows.reduce((s,x)=>s+(x||0),0)):0,set=!!rows&&rows.some(x=>x!=null);
  if(S._wiAmt&&S._wiAmt.base!==base)S._wiAmt=null; // another type or rider: the price by the rules again
  const v=S._wiAmt?S._wiAmt.v:set?String(base):'',house=S._wiPay==='house';
  let i=document.getElementById('wi-amt-in');
  if(!i){box.innerHTML=`<label for="wi-amt-in">${esc(t('ackCollect'))}</label><span class="ack-amt" dir="ltr"><span>SAR</span><input id="wi-amt-in" type="text" inputmode="decimal" autocomplete="off" data-on-input="${_on('_ackWiType',_P('value'))}" data-on-blur="${_on('_ackWiPaint')}"></span>`;i=document.getElementById('wi-amt-in');}
  box.classList.toggle('ack-off',house);i.disabled=house||!set;
  const want=house?'0':v;if(i.value!==want&&!(document.activeElement===i&&S._wiAmt))i.value=want;
  const how=document.getElementById('wi-how');if(how)how.innerHTML=S._wiPay==='card'?_payHowChips(S._wiHow||null,'_ackWiHow'):'';
}
function _ackWiType(v){
  const rows=_ackWiRows();if(!rows)return;
  const base=_ackR2(rows.reduce((s,x)=>s+(x||0),0)),s=_asciiDigits(v).replace(/[٫,]/g,'.').trim(),i=document.getElementById('wi-amt-in');
  if(i)_fieldOk(i);
  S._wiAmt=s===''||Number(s)===base?null:{v:s,base};
}
function _ackWiHow(m){S._wiHow=S._wiHow===m?null:m;S._wiPayPk=true;_ackWiPaint();const b=document.querySelector(`#wi-how [data-how="${m}"]`);if(b)b.focus();}
// What the form says, read before the riders are added: false when the amount cannot be one (said on it) or the approval was
// not given; null on a ride that takes no payment here.
async function _ackWiRead(){
  if(!document.getElementById('wi-amt'))return null;
  const rows=_ackWiRows();if(!rows)return null;
  const base=_ackR2(rows.reduce((s,x)=>s+(x||0),0)),A=S._wiAmt&&S._wiAmt.base===base&&S._wiPay!=='house'?S._wiAmt:null;
  const o={pay:S._wiPay,how:S._wiPay==='card'?S._wiHow||null:null,picked:!!S._wiPayPk,amt:null};
  if(A){
    const n=/^\d+(\.\d{1,2})?$/.test(A.v)?Number(A.v):NaN,i=document.getElementById('wi-amt-in');
    if(!(n>0)||n>5000*rows.length){_fieldErr(i,t('errValidPrice'));if(i)i.focus();return false;}
    if(_offlineStop())return false;
    const cut=Math.max(0,...rows.map((p,k)=>_ackR2((p||0)-_ackWiSplit(rows,n)[k])));
    if(!await _pinApprove(t('pinWhatPrice'),{kind:'price',amount:cut}))return false;
    o.amt=n;
  }
  return o;
}
// A total shared over the riders by what each one pays; the last one takes the halalas left over.
function _ackWiSplit(ps,total){
  const base=ps.reduce((s,x)=>s+(x||0),0);
  if(!(base>0))return ps.map((x,i)=>i?0:total);
  let left=total;const last=ps.reduce((l,x,i)=>x>0?i:l,0);
  return ps.map((x,i)=>{if(!(x>0))return 0;const v=i===last?_ackR2(left):_ackR2(total*x/base);left-=v;return v;});
}
// The riders are in: the changed amount, then the payment the form was told, for a party and for a walk-in only added. One
// rider checked in from the form takes theirs with the check-in (_wiCiOne); a payment nobody tapped is left to the check-in.
async function _ackWiAfter(o,es,thenCi,one){
  if(!o||!es.length)return;
  if(o.amt!=null){
    await _reloadRows(es.map(e=>e.id));
    const rows=es.map(e=>_qGet(e.id)||e),was=rows.map(e=>e.paid?0:Number(e.price)||0),to=_ackWiSplit(was,o.amt);
    for(let i=0;i<rows.length;i++){
      const e=rows[i];if(to[i]===was[i])continue;
      const r=await _priceWrite(e.id,to[i],t('pinWhatPrice'),{kind:'price',amount:Math.max(0,_ackR2(was[i]-to[i]))});
      if(r===null||_writeErr(r,'walk-in price'))break;
      const x=_qGet(e.id)||e;x.price=to[i];es[i].price=to[i];
      logAction(_lgw(()=>`${t('editPriceBtn')}: #${e.queueNum} ${e.name} · ${_money(was[i],_NOISO)} → ${_money(to[i],_NOISO)}`),{k:'price',e:'booking',id:e.id,amt:to[i]});
    }
  }
  if(one||!o.picked)return;
  const live=es.map(e=>_qGet(e.id)||e).filter(e=>!e.paid);
  if(o.pay!=='card'){
    if(thenCi)live.forEach(e=>{(S._ciDrafts=S._ciDrafts||{})[e.id]={type:resolvedType(e)||'Any',paid:o.pay,how:null,picked:true};});
    else if(o.pay==='house')for(const e of live)if(await _houseSet(e.id,Number(e.price)||0)==='ok')Object.assign(e,{paid:true,price:0,pay_method:null});else break;
    return;
  }
  await _saveLane(live,async e=>{
    const a={paid:true,price:e.price??DEFAULT_PRICE,pay_method:o.how||'card',card_amount:null};
    const q=await _dqTry(e.id,()=>sb.from('queue_entries').update(a).eq('id',e.id),{kind:'pay',args:a,label:_dqLabel(e),sid:e.sessionId,local:{...a}}); // fire-and-forget: the answer is read below
    if(!q.queued&&_writeErr(q.r,'payment'))return;
    Object.assign(e,a);const x=_qGet(e.id);if(x)Object.assign(x,a);
    if(!q.queued)logAction(_lgw(()=>`${t('colPayment')}: ${_dqLabel(e)}`),{k:'pay',e:'booking',id:e.id,amt:a.price});
  });
}
// ── Scan to return (option 2): the scanner's fifth mode ──
// Each ticket (or the sticker of a bike somebody is riding) returns that rider at once and the camera stays for the next.
// Only money owed or a deposit held stops it: that rider waits on the list with the button that opens the usual return
// question, and the camera comes back after it. The list is this device's, newest first; the newest one back keeps a button
// to write down a problem with the bike.
function _ackRetSpec(e){const b=getAssignedBikes(e)[0];return b?[b.name||typeLabel(b.type),b.size].filter(Boolean).join(' '):[typeLabel(resolvedType(e)),_entryFitText(e)].filter(Boolean).join(' ');}
function _ackRetPaint(){const el=document.getElementById('scan-details');if(el&&_scanRetOn())el.innerHTML=_ackRetHtml();}
function _ackRetHtml(){
  let newest=true;
  return(S._ackRets||[]).map(r=>{
    const e=_qGet(r.id);if(!e||(e.status!=='active'&&e.status!=='done')||(e.status==='active'&&!r.wait))return''; // undone since
    const nm=`<bdi dir="ltr">#${esc(String(e.queueNum??''))}</bdi> <bdi>${esc(e.name||'')}</bdi>`;
    if(e.status==='active'){
      const owe=_brOwes(e)?_brAmt(e):0,d=_depHeld(e.id);
      return`<div class="ack-rt ack-rt-w" data-id="${esc(e.id)}"><div class="ack-rt-t"><b>${nm}</b><span>${[owe?esc(t('scnHOwes').replace('{0}',owe)):'',d?esc(t('depHeldShort').replace('{0}',_money(d.amount,_NOISO))):''].filter(Boolean).join(' · ')}</span></div><button type="button" class="btn-sm btn-green" data-on-click="${_on('_ackRetPay',e.id)}">${esc(t(owe?'scnTakePay':'retTitle'))}</button>${_ackKeyLine(e)}</div>`;
    }
    const top=newest;newest=false;
    const at=`<bdi class="num">${esc(fmt12h(_ksaHm(r.at)))}</bdi>`;
    return top?`<div class="ack-rt ack-rt-ok" data-id="${esc(e.id)}"><div class="ack-rt-t"><b>${_artIcon('check',15)} ${esc(t('ackRetDone')).replace('{0}',()=>nm)}</b><span>${at}</span></div>${r.nb?'':`<div class="ack-rt-s">${esc([r.spec,r.mins?_n6cDur(r.mins):''].filter(Boolean).join(', '))}</div>`}${r.nb?'':r.bad?`<div class="ack-rt-s">${_artIcon('check',12)} ${esc(t('brpSent'))}</div>`:`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_ackRetBad',e.id)}">${esc(t('brpBtn'))}</button>`}${_ackKeyLine(e)}</div>`
      :`<div class="ack-rt" data-id="${esc(e.id)}"><div class="ack-rt-t"><b>${nm}</b><span>${at}</span></div>${_ackKeyLine(e)}</div>`;
  }).join('');
}
function _ackRetPut(r){S._ackRets=[r,...(S._ackRets||[]).filter(x=>x.id!==r.id&&Date.now()-x.at<72e5)].slice(0,8);_ackRetPaint();}
async function _ackRetScan(e,say){
  const id=e.id,tag=`#${e.queueNum??''} ${e.name||''}`,busy=S._ackHush||(S._ackHush=new Set());
  if(busy.has(id))return;
  if(e.status==='done'){_scnHd=t('scnHDone');say(t(_ncRide(e)?'scanDoneNc':'scanDone').replace('{0}',e.queueNum).replace('{1}',e.name||''),'var(--muted-l)');return;}
  if(e.status!=='active'){say(`${tag} · ${t(e.status==='waiting'?'statusWaiting':e.status==='waitlist'?'waitlistLabel':e.status==='cancelled'?'scanCancelled':'scanNoshow')}`,e.status==='waiting'||e.status==='waitlist'?'#ffb347':'var(--red)');return;}
  busy.add(id);
  try{
    const rec={id,at:Date.now(),spec:_ackRetSpec(e),mins:_retMins(e),ids:getAssignedBikeIds(e),nb:_ncEntry(e)};
    if(_depOn())await _depLoad(true).catch(()=>{});
    const owe=_brOwes(e)?_brAmt(e):0,d=_depHeld(id);
    if(owe||d){
      if(owe)_scnHd=t('scnHOwes').replace('{0}',owe);
      say([tag,owe&&t('scanOwes').replace('{0}',owe),d&&t('depHeldShort').replace('{0}',_money(d.amount,_NOISO))].filter(Boolean).join(' · ')+_noteTail(e),'#ffb347');
      _ackRetPut({...rec,wait:true});return;
    }
    try{if(navigator.vibrate)navigator.vibrate(80);}catch(_){}
    await _finishReturn(id,false,'ok',null);
    const x=_qGet(id);
    if(!x||x.status!=='done'){say(`${tag} · ${t('errSomethingWrong')}`,'var(--red)');return;}
    say(t('ackRetDone').replace('{0}',tag)+_noteTail(x),'var(--green)');
    _ackRetPut(rec);
  }finally{busy.delete(id);}
}
// A bike's sticker in this mode: the rider who has it. False when nobody does, and the scan goes on as in every mode.
function _ackRetBike(no,say){
  const b=getBikes().find(x=>String(x.bike_number??'')===String(Number(no)||no)),e=b&&getQueue().find(q=>q.status==='active'&&getAssignedBikeIds(q).includes(b.id));
  if(!e)return false;
  _ackRetScan(e,say).catch(()=>say(t('scanExErr'),'err'));return true;
}
function _ackRetPay(id){const e=_qGet(id);if(e&&e.status==='active')_scanAway(()=>doReturn(id));}
// What is wrong with the bike just back: a Workshop bike report, and a numbered bike waits for its check.
async function _ackRetBad(id){
  const r=(S._ackRets||[]).find(x=>x.id===id),e=_qGet(id);if(!r||!e)return;
  const v=await promptDialog({title:`${t('brpBtn')} · #${e.queueNum??''} ${e.name||''}`,placeholder:t('retNotesPh')});
  const note=String(v||'').replace(/\s+/g,' ').trim();if(!note)return;
  const ty=/^(None|Own|Any)?$/.test(e.typePreference||'')?'':e.typePreference,of=r.ids.length?r.ids.map(b=>({bike_id:b})):[{...(ty?{bike_type:ty}:{}),...(ty&&e.size?{bike_size:e.size}:{})}];
  let w;try{w=await sb.from('bike_reports').insert(of.map(b=>({...b,booking_id:id,customer_id:e.customerId||null,session_id:e.sessionId||null,fault:'other',note:('Return: '+note).slice(0,300)})));}catch(err){w={error:err};}
  if(_writeErr(w,'bike report',()=>_ackRetBad(id)))return;
  r.bad=true;_ackRetPaint();
  logAction(_lgw(()=>`${t('brpBtn')}: #${e.queueNum??''} ${e.name||''} · ${note}`),{k:'report',e:'booking',id});
  if(r.ids.length)await _fleetAfterReturn(id,r.ids,'needs_check',null,null,{}).catch(()=>{});
}

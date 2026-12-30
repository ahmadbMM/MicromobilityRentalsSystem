function _vendorLong(ds){try{return _fmtD(new Date(ds+'T12:00:00+03:00'),{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:KSA_TZ});}catch(e){return ds;}}
function _vendorVen(id){return(_vendor().venues||[]).find(v=>String(v.id)===String(id))||null;}
function _vendorVName(v){return v?(S.lang==='ar'&&v.name_ar?v.name_ar:v.name):'';}
function _vendorTier(id){return(_vendor().tiers||[]).find(x=>x.id===id)||null;}
function _vendorTierName(id){const x=_vendorTier(id);return x?(S.lang==='ar'&&x.name_ar?x.name_ar:x.name_en):String(id||'');}
function _vendorDate(ds){return(_vendor().dates||[]).find(d=>d.day===ds)||null;}
function _vendorOnDay(ds){return(_vendor().bk||[]).filter(b=>b.day===ds);}
function _vendorRsLabel(r){return VENDOR_RS_KEY[r]&&r!=='other'?t(VENDOR_RS_KEY[r]):r==='closed'?t('vndStClosed'):r;}
function _vendorChip(st,key){const c=WS_ST_CLS[VENDOR_ST_COL[st]||'var(--muted)'];return`<span class="ca-status ${c[0]}"><span class="ca-dot ${c[1]}"></span>${esc(t(key))}</span>`;}
// Competing requests: the higher tier first, then whoever asked first.
function _vendorBkSort(a,b){const pa=(_vendorTier((_vendorVen(a.venue_id)||{}).tier_id)||{}).priority||0,pb=(_vendorTier((_vendorVen(b.venue_id)||{}).tier_id)||{}).priority||0;return pb-pa||(String(a.created_at)<String(b.created_at)?-1:String(a.created_at)>String(b.created_at)?1:0);}
// Every Saturday ride of that day is called off, so no riders come (the hunt, 2026-12-30: the calendar, the venue's card and the
// venue's own page went on saying Confirmed). The booking's row stays as it is: a ride put back puts it back.
function _vendorOff(ds){const s=_vendorSats(ds);return s.length>0&&s.every(x=>x.cancelled_at);}
function _vendorBkCard(b){
  const v=_vendorVen(b.venue_id),off=(b.status==='confirmed'||b.status==='pending')&&_vendorOff(b.day);
  const B=(cls,key,act,primary)=>`<button type="button" class="${primary?'btn-primary':'btn-secondary'} btn-sm ${cls}" data-on-click="${_on('_vendorDecide',b.id,act)}">${t(key)}</button>`;
  const tell=off||b.status==='confirmed'||b.status==='declined'||(b.status==='cancelled'&&b.cancelled_by==='mm')?`<button type="button" class="btn-secondary btn-sm vendor-tell" data-on-click="${_on('_vendorTellBk',b.id)}">${t('vndTell')}</button>`:'';
  const M=(_vendor().more||{}).moves||{},mv=M[b.id],to=b.status==='confirmed'&&(_vendor().bk||[]).find(x=>x.status==='pending'&&M[x.id]&&String(M[x.id].from)===String(b.id));
  const mvl=mv?t('vndMoveFor').replace('{0}',_vendorLong(mv.day)):to?t('vndMoveTo').replace('{0}',_vendorLong(to.day)):'';
  const acts=(b.status==='pending'?(off?'':B('vendor-confirm','vndConfirm','confirm',1))+B('vendor-decline','vndDecline','decline'):b.status==='confirmed'?B('vendor-cancel','vndCancelBk','cancel'):'')+tell;
  const why=b.status==='declined'&&b.staff_note==='another_venue'?t('vndAutoDeclined')
    :b.status==='cancelled'?[t(b.cancelled_by==='venue'?'vndByVenue':'vndByMm'),b.cancel_reason?_vendorRsLabel(b.cancel_reason):'',b.late_cancel?t('vndLate'):''].filter(Boolean).join(' · ')
    :b.staff_note||'';
  return`<div class="vendor-bk" data-vendor-bk="${esc(b.id)}" data-status="${esc(b.status)}">
    <div class="ca-head"><div class="ws-grow"><div class="ca-name">${esc(_vendorVName(v)||('#'+b.venue_id))}</div><div class="ca-when">${esc([v?_vendorTierName(v.tier_id):'',t(VENDOR_MODE_KEY[b.kind]||'vndModeSingle'),t('vndAsked').replace('{0}',fmtStamp(b.created_at))].filter(Boolean).join(' · '))}</div></div>${b.late_cancel&&b.status==='cancelled'?`<span class="vendor-late">${esc(t('vndLate'))}</span>`:''}${off?_vendorChip('cancelled','newsOff'):_vendorChip(b.status,VENDOR_BK_KEY[b.status]||'vndBkPending')}</div>
    ${mvl?`<div class="ca-when vendor-mv">${esc(mvl)}</div>`:''}${_vendorOver(b,v)}${b.note?`<div class="vendor-note" dir="auto">${esc(b.note)}</div>`:''}
    ${why?`<div class="ca-when">${esc(why)}</div>`:''}${_vendorCntHtml(b)}
    ${acts?`<div class="ca-actions">${acts}</div>`:''}
  </div>`;
}
// ── The count of riders both sides agree to (2026-12-30, staff_vendor_more): the riders who started stand until the venue
// says another number; staff take that number or answer with one, which the venue then reads. No money is said here.
function _vendorCnt(b){return b.status==='confirmed'?((_vendor().more||{}).counts||{})[b.id]||null:null;}
function _vendorCntHtml(b){
  const c=_vendorCnt(b);if(!c)return'';
  const n=c.agreed??c.counted,said=c.open&&c.venue_n!=null,B=(cls,label,...a)=>`<button type="button" class="btn-secondary btn-sm ${cls}" data-on-click="${_on('_vendorCntGo',b.id,...a)}">${esc(label)}</button>`;
  return`<div class="vendor-cnt"><div class="vendor-fb-turn"><span class="vendor-lbl">${t('vndFbTurnout')}</span> ${n==null?`<b class="ca-none">${t('vndFbNoCount')}</b>`:`<b>${esc(String(n))}</b>`} <span class="amb-dim">${esc(t(c.open?'vndCntOpen':'vndCntAgreed'))}</span></div>
    ${said?`<div class="vendor-warn">${esc(t('vndCntSays').replace('{0}',c.venue_n))}</div>${c.reason?`<div class="vendor-note" dir="auto">${esc(c.reason)}</div>`:''}`:''}
    ${c.open?`<div class="ca-actions">${said?B('vendor-cnt-ok',t('vndCntAccept').replace('{0}',c.venue_n),c.venue_n):''}${B('vendor-cnt-other',t('vndCntOther'))}</div>`:''}</div>`;
}
async function _vendorCntGo(id,n){
  const W=_vendor(),b=(W.bk||[]).find(x=>String(x.id)===String(id));if(!b||S._vendorW)return;
  if(n==null){
    const r=await promptDialog({title:t('vndFbTurnout'),body:_vendorVName(_vendorVen(b.venue_id))+' · '+_vendorLong(b.day),numeric:true,value:'',confirmLabel:t('saveBtn')});
    if(r===null){_vendorReopen();return;}
    const v=_asciiDigits(r).trim();if(!/^\d{1,4}$/.test(v)||Number(v)>1000){toast(t('vndCntBad'),'error');_vendorReopen();return;}
    n=Number(v);
  }
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_count_answer',{p_booking:b.id,p_n:n,p_by:_opName()||''});}catch(e){res={error:e};}
  S._vendorW=false;
  if(_writeErr(res,'vendor count')){_vendorReopen();return;}
  if(res.data)W.more.counts[b.id]=res.data;
  logAction(_lgw(()=>t('vndFbTurnout')+' '+n+' · '+_vendorVName(_vendorVen(b.venue_id))+' · '+_vendorLong(b.day)));
  renderVendors();_vendorReopen();_vendorLoad();
}
// ── How riders arrive (2026-12-30): the photo, where the bikes go and the ticks a venue sends; riders read them on the
// breakfast pass once staff approve. What staff looked at is what they approve (sent_at): a later change asks again.
function _vendorArr(v){return((_vendor().more||{}).arrivals||{})[v.id]||null;}
async function _vendorArrLoad(id){
  let r;try{r=await sb.rpc('staff_vendor_arrival',{p_venue:id});}catch(e){r={error:e};}
  const V=S._vendorVen;if(!V||String(V.id)!==String(id))return;
  V.arr=r&&!r.error&&r.data?r.data:{bad:1};if(!S._vendorTell&&document.querySelector('.vendor-arr')){_vendorVenRender();if(V.toArr){V.toArr=false;_vendorArrShow();}}
}
// Its place in the venue's dialog, with focus there: a new dialog otherwise takes focus to its first control, and the scroll with it (_syncModalFocus).
function _vendorArrShow(){const e=document.querySelector('.vendor-arr'),b=e&&e.querySelector('button');if(!e)return;if(b)b.focus({preventScroll:true});e.scrollIntoView({block:'center'});}
function _vendorArrHtml(v){
  if(!_vendorArr(v))return'';
  const V=S._vendorVen,a=V.arr;if(!a&&!V.arrBusy){V.arrBusy=1;_vendorArrLoad(v.id);}
  const pend=a&&a.state==='pending',d=a&&(pend?a.draft:a.live||a.draft),ph=d&&/^data:image\/(jpeg|png|webp);base64,/.test(d.photo||'')?d.photo:'';
  const body=!a?skeletonList():a.bad?_loadErr(t('vndLoadErr'),_on('_vendorArrAgain'),{btnCls:'vendor-arr-retry'}):!d?`<div class="ca-none">${t('vndNone')}</div>`
    :`${ph?`<img class="vendor-arr-ph" src="${esc(ph)}" alt="">`:''}${[['ltr',d.bikes_en],['rtl',d.bikes_ar]].map(([k,x])=>x?`<div class="vendor-note" dir="${k}">${esc(x)}</div>`:'').join('')}${(d.ticks||[]).length?`<div class="ca-when">${esc(d.ticks.map(k=>t('plT_'+k)).join(' · '))}</div>`:''}
      ${!pend&&a.note?`<div class="ca-when" dir="auto">${esc(a.note)}</div>`:''}${pend?`<div class="ca-actions"><button type="button" class="btn-primary btn-sm vendor-arr-ok" data-on-click="${_on('_vendorArrGo',v.id,true)}">${t('vndArrOk')}</button><button type="button" class="btn-secondary btn-sm vendor-arr-no" data-on-click="${_on('_vendorArrGo',v.id,false)}">${t('vndDecline')}</button></div>`:''}`;
  const st=a&&a.state;
  return`<div class="vendor-sec-h">${t('vndArr')}</div><div class="vendor-arr" data-state="${esc(st||'')}">${st?_vendorChip(st==='approved'?'confirmed':st,st==='approved'?'vndArrLive':st==='pending'?'vndBkPending':'vndBkDeclined'):''}${body}</div>`;
}
function _vendorArrAgain(){const V=S._vendorVen;if(V){V.arr=null;V.arrBusy=0;_vendorVenRender();}}
async function _vendorArrGo(id,ok){
  const V=S._vendorVen,a=V&&V.arr;if(!a||S._vendorW)return;let note='';
  if(!ok){_vendorVenGrab();const r=await promptDialog({title:t('vndArr'),body:t('vndNoteHint'),value:'',confirmLabel:t('vndDecline')});if(r===null){_vendorReopen();return;}note=String(r).trim().slice(0,300);}
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_arrival_decide',{p_venue:id,p_ok:ok,p_sent_at:a.sent_at,p_note:note,p_by:_opName()||''});}catch(e){res={error:e};}
  S._vendorW=false;
  if(res&&res.error&&/NOT_PENDING/.test(String(res.error.message||''))){toast(t('vndArrChanged'),'error');_vendorReopen();_vendorArrAgain();_vendorLoad();return;}
  if(_writeErr(res,'vendor arrival')){_vendorReopen();_vendorArrShow();return;}
  a.state=ok?'approved':'declined';a.note=note;if(ok)a.live=a.draft;const m=_vendorArr({id});if(m){m.state=a.state;if(ok)m.shown=true;}
  logAction(_lgw(()=>t('vndArr')+': '+t(ok?'vndArrLive':'vndBkDeclined')+' · '+_vendorVName(_vendorVen(id))));
  renderVendors();_vendorReopen();_vendorArrShow();
}
// ── Feedback (2026-10-03, migration 20261003180000) ── a venue rates the breakfast it hosted, from its
// portal, for 14 days after a confirmed date; staff only read it. One row per booking (booking_id).
const VENDOR_STAR='M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6.1L12 16.8l-5.4 3 1.2-6.1-4.5-4.2 6.1-.7z';
function _vendorFbNewest(a){return(Array.isArray(a)?a:[]).reduce((m,f)=>f&&f.updated_at&&f.updated_at>m?f.updated_at:m,'');}
function _vendorFbOf(id){return(_vendor().fb||[]).find(f=>String(f.booking_id)===String(id))||null;}
// Five drawn stars, filled up to the rating; the words are for a screen reader.
function _vendorStars(n,quiet){
  n=Math.max(0,Math.min(5,Math.round(Number(n)||0)));let s='';
  for(let i=1;i<=5;i++)s+=`<svg class="vendor-star${i<=n?' on':''}" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="${VENDOR_STAR}"/></svg>`;
  return`<span class="vendor-stars" data-rating="${n}"${quiet?' aria-hidden="true"':''}>${s}${quiet?'':`<span class="vendor-sr">${esc(t('vndFbOf').replace('{0}',n))}</span>`}</span>`;
}
// Riders booked on that date's Saturday ride (waiting, out on the ride or done, not rejected), when
// the page holds that ride's rows; null otherwise, and the card shows the venue's count alone. A rider
// checked in and still riding (active) counts too: on the day itself they were left out (2026-10-05).
function _vendorBooked(ds){
  if(!S.dataLoaded||ds<_qWindowCut())return null;
  const ss=_vendorSats(ds);
  if(!ss.length)return null;
  const m=_qBySession();let n=0;
  ss.forEach(s=>(m.get(s.id)||[]).forEach(e=>{if((e.status==='waiting'||e.status==='active'||e.status==='done')&&e.approval!=='rejected')n++;}));
  return n;
}
function _vendorFbBlock(f,share){
  const v=_vendorVen(f.venue_id),b=share&&(_vendor().bk||[]).find(x=>String(x.id)===String(f.booking_id)),bk=_vendorBooked(f.day),edited=f.updated_at&&f.created_at&&String(f.updated_at).slice(0,16)!==String(f.created_at).slice(0,16);
  const ci=(_vendor().chk||{})[f.day],txt=(cls,key,val)=>String(val||'').trim()?`<div class="${cls}"><div class="vendor-lbl">${t(key)}</div><div class="vendor-note" dir="auto">${esc(val)}</div></div>`:'';
  const turn=(f.turnout==null?`<b class="ca-none">${t('vndFbNoCount')}</b>`:`<b>${esc(String(f.turnout))}</b>`)+(bk!=null?` <span class="amb-dim vendor-fb-booked">${esc(t('vndFbBooked').replace('{0}',bk))}</span>`:'')+(ci?` <span class="amb-dim vendor-fb-in">${esc(t('vndFbIn').replace('{0}',Number(ci.in)||0))}</span>`:'');
  const qs=[['arrived_ok','vndFbArr'],['size_ok','vndFbSize'],['host_again','vndFbHost']].filter(([k])=>f[k]!=null).map(([k,l])=>`<div class="vendor-fb-q"><span class="vendor-lbl">${esc(t(l))}</span> <b>${esc(t(f[k]?'repYes':'repNo'))}</b></div>`).join('');
  // our one reply, read by the venue on its portal: written, changed or emptied by an admin or a manager
  const ed=share&&'staff_reply' in f&&(S.staffRole==='admin'||S.staffRole==='manager')&&_editOk('vendors')&&!_roNow(),D=_vendor().rep||{},rid='vendor-re-'+esc(f.booking_id);
  const reply=ed?`<div class="form-group vendor-re"><label for="${rid}">${esc(t('sfsReplied'))}</label><textarea id="${rid}" rows="2" maxlength="1000" dir="auto" data-on-input="${_on('_vendorReIn',f.booking_id,_P('value'))}">${esc(D[f.booking_id]??f.staff_reply??'')}</textarea><button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_vendorReGo',f.booking_id)}">${esc(t('saveBtn'))}</button></div>`:txt('vendor-fb-re','sfsReplied',f.staff_reply);
  return`<div class="ca-row vendor-fb" data-vendor-fb="${esc(f.booking_id)}" data-rating="${esc(f.rating)}">
    <div class="ca-head"><div class="ws-grow"><div class="ca-name">${esc(_vendorVName(v)||('#'+f.venue_id))}</div><div class="ca-when">${esc(_vendorLong(f.day))}</div></div>${_vendorStars(f.rating)}</div>
    <div class="vendor-fb-turn"><span class="vendor-lbl">${t('vndFbTurnout')}</span> ${turn}</div>
    ${txt('vendor-fb-well','vndFbWell',f.went_well)}${txt('vendor-fb-better','vndFbBetter',f.improve)}${qs}${reply}
    <div class="ca-when vendor-fb-at">${esc([t('vndFbSent').replace('{0}',fmtStamp(f.created_at)),edited?t('vndFbEdited').replace('{0}',fmtStamp(f.updated_at)):''].filter(Boolean).join(' · '))}</div>
    ${b&&b.status==='confirmed'&&b.day<=todayStr()?`<div class="ca-actions"><button type="button" class="btn-secondary btn-sm vendor-fb-share" data-on-click="${_on('_vendorDayOpen',f.day)}">${t(_vendorSr(b.id)?'vndRgSharedBtn':'vndRgShareBtn')}</button></div>`:''}
  </div>`;
}
function _vendorReIn(id,v){const W=_vendor();(W.rep=W.rep||{})[id]=v;}
async function _vendorReGo(id){
  const W=_vendor(),f=_vendorFbOf(id);if(!f||S._vendorW)return;
  const x=String((W.rep||{})[id]??f.staff_reply??'').trim();if(x===(f.staff_reply||''))return;
  S._vendorW=true;
  let r;try{r=await sb.rpc('staff_vendor_feedback_reply',{p_booking:Number(id),p_reply:x});}catch(e){r={error:e};}
  S._vendorW=false;if(_writeErr(r,'vendor feedback reply'))return;
  f.staff_reply=x;delete W.rep[id];
  const m=_lgw(()=>t('sfsReplied')+': '+(_vendorVName(_vendorVen(f.venue_id))||'#'+f.venue_id)+', '+f.day);logAction(m,{k:'vendors',e:'vendor_feedback',id:String(id)});toast(m,'success');renderVendors();
}
// ── Riders' breakfast ratings (2026-10-03, migration 20261003200000) ── the owner's ask: the breakfast
// part of the riders' post-ride rating goes to the vendor that hosted it, and only by staff choice.
// The block shows what the vendor would get: how many rated the breakfast, each question's average
// and the reasons staff tick, never a rider's name. staff_vendor_share_ratings counts and averages the
// same rows itself (that date's Saturday social ride, riders who finished, breakfast not skipped) and
// takes only the ticked reasons; vendor_shared_ratings holds what was shared.
const VENDOR_BF=['breakfast','bf_restaurant','bf_atmosphere','bf_food','bf_service'];
function _vendorSats(ds){return(S.sessions||[]).filter(s=>s.session_date===ds&&s.event_kind==='community'&&(s.ride_kind||'saturday')==='saturday'&&s.status!=='deleted');}
// That date's breakfast answers as the page holds them; null when the page does not hold that ride's rows.
function _vendorRg(ds){
  if(!S.dataLoaded||ds<_qWindowCut())return null;
  const m=_qBySession(),out=[];
  _vendorSats(ds).forEach(s=>(m.get(s.id)||[]).forEach(e=>{const d=e.ratingDetail;if(e.status==='done'&&d&&d.form==='social'&&!d.skip_bf&&d.s&&d.s.breakfast!=null)out.push(e);}));
  return out;
}
function _vendorSr(id){return(_vendor().sr||[]).find(r=>String(r.booking_id)===String(id))||null;}
// The written reasons for breakfast questions, in question order; each is ticked unless staff unticked it
// (or, once shared, unless it was left out of what was shared).
function _vendorRgWhy(b,rows){
  const W=_vendor(),x=W.rgx[b.id]||{},sr=_vendorSr(b.id),out=[];
  rows.forEach(e=>{const d=e.ratingDetail;VENDOR_BF.forEach(k=>{const w=String(d.why&&d.why[k]||'').trim();if(!w)return;const key=e.id+'|'+k;
    out.push({e:String(e.id),k,v:d.s[k],text:w,key,on:key in x?x[key]:!sr||(sr.comments||[]).some(c=>c.k===k&&c.text===w)});});});
  return out.sort((a,c)=>VENDOR_BF.indexOf(a.k)-VENDOR_BF.indexOf(c.k)||a.text.localeCompare(c.text));
}
function _vendorRgTick(id,key,on){const W=_vendor();(W.rgx[id]=W.rgx[id]||{})[key]=!!on;}
// av: each question's average; lw: for a part with none (asked only after a low breakfast, _rgAvgOk), how many were low.
function _vendorRgAvgs(av,lw){lw=lw||{};return`<div class="vendor-rg-avgs">${VENDOR_BF.filter(k=>av[k]!=null||lw[k]>0).map(k=>`<div class="vendor-rg-avg${k==='breakfast'?'':' sub'}" data-k="${k}"><span>${esc(_rgLabel(k))}</span><b>${esc(av[k]!=null?Number(av[k]).toFixed(1)+t('anOutOf10'):t('anLowN').replace('{0}',lw[k]))}</b></div>`).join('')}</div>`;}
// What staff_vendor_share_ratings will send (20261119170000): each average every rider answered, and the low count of any
// part that only riders with a low breakfast were asked.
function _vendorRgCalc(rows){
  const av={},lw={},ss=rows.map(e=>e.ratingDetail.s);
  VENDOR_BF.forEach(k=>{const n=ss.map(s=>s[k]).filter(x=>/^\d+$/.test(String(x))).map(Number);if(!n.length)return;
    if(_rgAvgOk(ss,k))av[k]=n.reduce((a,x)=>a+x,0)/n.length;else lw[k]=n.filter(x=>x<=RG_LOW).length;});
  return{av,lw};
}
function _vendorRgBlock(b,dated){
  const W=_vendor(),today=todayStr();
  if(b.status!=='confirmed'||b.day>today)return'';
  const v=_vendorVen(b.venue_id),nm=_vendorVName(v)||('#'+b.venue_id),rows=_vendorRg(b.day),sr=W.srMissing?null:_vendorSr(b.id);
  const btn=(cls,key,fn,primary)=>`<button type="button" class="${primary?'btn-primary':'btn-secondary'} btn-sm ${cls}" data-on-click="${_on(fn,b.id)}">${esc(t(key).replace('{0}',nm))}</button>`;
  let body;
  if(rows==null)body=`<div class="ca-none vendor-rg-none">${t('vndRgNotHere')}</div>`;
  else if(!rows.length)body=`<div class="ca-none vendor-rg-none">${t('vndRgNone')}</div>`;
  else{
    const {av,lw}=_vendorRgCalc(rows);
    const why=_vendorRgWhy(b,rows);
    body=`<div class="vendor-rg-n">${esc(t('vndRgCount').replace('{0}',rows.length))}</div>${_vendorRgAvgs(av,lw)}
      ${why.length?`<div class="vendor-lbl">${t('vndRgWhy')}</div><div class="vendor-rg-whys">${why.map(c=>`<label class="vendor-chk vendor-rg-why" data-k="${c.k}"><input type="checkbox" data-vendor-rg-e="${esc(c.e)}"${c.on?' checked':''} data-on-change="${_on('_vendorRgTick',b.id,c.key,_P('checked'))}"><span><b>${esc(_rgLabel(c.k))} · ${esc(c.v+t('anOutOf10'))}</b><span class="vendor-note" dir="auto">${esc(c.text)}</span></span></label>`).join('')}</div>`:''}
      ${W.srMissing||sr?'':`<div class="ca-msg-sub vendor-rg-explain">${t('vndRgExplain')}</div><div class="ca-actions">${btn('vendor-rg-share','vndRgShare','_vendorRgShare',1)}</div>`}`;
  }
  const shared=sr?`<div class="vendor-rg-shared"><div class="vendor-rg-at">${esc(t('vndRgShared').replace('{0}',fmtStamp(sr.shared_at)).replace('{1}',sr.shared_by||'-'))}</div>
      <div class="vendor-lbl">${esc(t('vndRgSees').replace('{0}',nm))}</div>
      <div class="vendor-rg-n">${esc(t('vndRgCount').replace('{0}',Number(sr.riders)||0))}</div>${_vendorRgAvgs(sr.averages||{},sr.lows)}
      ${(sr.comments||[]).map(c=>`<div class="vendor-rg-said" data-k="${esc(c.k)}"><b>${esc(_rgLabel(c.k))}</b><span class="vendor-note" dir="auto">${esc(c.text)}</span></div>`).join('')}
      <div class="ca-actions">${rows&&rows.length?btn('vendor-rg-again','vndRgAgain','_vendorRgShare',1):''}${btn('vendor-rg-stop','vndRgStop','_vendorRgStop')}</div></div>`:'';
  return`<div class="vendor-rg" data-vendor-rg="${esc(b.id)}">${dated?`<div class="vendor-rg-day">${esc(_vendorLong(b.day))}</div>`:''}${body}${shared}</div>`;
}
async function _vendorRgShare(id){
  const W=_vendor(),b=(W.bk||[]).find(x=>String(x.id)===String(id));if(!b||S._vendorW)return;
  const rows=_vendorRg(b.day)||[],v=_vendorVen(b.venue_id),nm=_vendorVName(v)||('#'+b.venue_id);
  const p=_vendorRgWhy(b,rows).filter(c=>c.on).map(c=>({e:c.e,k:c.k}));
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_share_ratings',{p_booking:b.id,p_comments:p,p_by:_opName()||''});}catch(e){res={error:e};}
  S._vendorW=false;
  if(res&&res.error&&/NOT_CONFIRMED|NOT_FOUND/.test(String(res.error.message||''))){toast(t('vndErrNotLive'),'error');_vendorReopen();_vendorLoad();return;}
  if(_writeErr(res,'vendor share ratings'))return;
  const r=res.data&&typeof res.data==='object'&&!Array.isArray(res.data)&&res.data.booking_id!=null?res.data:{booking_id:b.id,venue_id:b.venue_id,day:b.day,riders:rows.length,averages:{},comments:[],shared_by:_opName()||'',shared_at:new Date().toISOString()};
  W.sr=(W.sr||[]).filter(x=>String(x.booking_id)!==String(b.id)).concat(r);delete W.rgx[b.id];
  const msg=_lgw(()=>t('vndRgSharedToast').replace('{0}',nm).replace('{1}',_vendorLong(b.day)));logAction(msg);toast(msg,'success');
  _vendorReopen();renderVendors();
}
async function _vendorRgStop(id){
  const W=_vendor(),b=(W.bk||[]).find(x=>String(x.id)===String(id));if(!b||S._vendorW)return;
  const nm=_vendorVName(_vendorVen(b.venue_id))||('#'+b.venue_id),day=_vendorLong(b.day);
  // The question takes the dialog's place: what was typed in the venue form is kept and the dialog comes back where
  // it was scrolled to, as _vendorUserAsk does (bug hunt 2026-11-10: the unsaved edits were lost).
  const was=document.querySelector('#confirm-modal .modal-backdrop');_vendorVenGrab();
  const ok=await askConfirm({title:t('vndRgStopQ').replace('{0}',nm),body:esc(t('vndRgStopBody').replace('{0}',nm).replace('{1}',day)),confirmLabel:t('vndRgStop'),confirmClass:'btn-red'});
  _vendorReopen();const nu=document.querySelector('#confirm-modal .modal-backdrop');if(was&&nu&&nu!==was)_popStill(was,nu);
  if(!ok)return;
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_unshare_ratings',{p_booking:b.id});}catch(e){res={error:e};}
  S._vendorW=false;
  if(_writeErr(res,'vendor unshare ratings')){_vendorReopen();return;}
  W.sr=(W.sr||[]).filter(x=>String(x.booking_id)!==String(b.id));delete W.rgx[b.id];
  const msg=_lgw(()=>t('vndRgStoppedToast').replace('{0}',nm).replace('{1}',day));logAction(msg);toast(msg,'success');
  _vendorReopen();renderVendors();
}
// ── The calendar ──
function _vendorMonth(n){const W=_vendor(),[y,m]=(W.month||todayStr().slice(0,7)).split('-').map(Number),d=new Date(Date.UTC(y,m-1+n,1));W.month=d.toISOString().slice(0,7);renderVendors();}
function _vendorCalHtml(){
  const W=_vendor(),today=todayStr(),loc=_locale();
  if(!W.month)W.month=today.slice(0,7);
  const[y,m]=W.month.split('-').map(Number),first=new Date(Date.UTC(y,m-1,1)),days=new Date(Date.UTC(y,m,0)).getUTCDate();
  const title=_fmtD(first,{month:'long',year:'numeric',timeZone:'UTC'},loc);
  const wd=[0,1,2,3,4,5,6].map(i=>_fmtD(new Date(Date.UTC(2023,0,1+i)),{weekday:'short',timeZone:'UTC'},loc));
  const dm={},bm={};W.dates.forEach(d=>{dm[d.day]=d;});W.bk.forEach(b=>{(bm[b.day]=bm[b.day]||[]).push(b);});
  let cells='';for(let i=0;i<first.getUTCDay();i++)cells+='<span class="vendor-day vendor-blank" aria-hidden="true"></span>';
  for(let d=1;d<=days;d++){
    const ds=W.month+'-'+String(d).padStart(2,'0'),r=dm[ds],bs=bm[ds]||[],sat=new Date(Date.UTC(y,m-1,d)).getUTCDay()===6;
    const conf=bs.filter(b=>b.status==='confirmed'),pend=bs.filter(b=>b.status==='pending').length;
    // say: what the cell shows, for the button's name. The name was the date alone, which hid the
    // status the cell draws from a screen reader (2026-10-05).
    let st='off',lines='',say=[];
    if((conf.length||pend)&&_vendorOff(ds)){st='closed';const vn=(conf.length?conf:bs.filter(b=>b.status==='pending')).map(b=>_vendorVName(_vendorVen(b.venue_id))).join(', ');lines=`<span class="vendor-ds">${esc(t('newsOff'))}</span><span class="vendor-dv">${esc(vn)}</span>`;say=[t('newsOff'),vn];}
    else if(conf.length){st='confirmed';const vn=conf.map(b=>_vendorVName(_vendorVen(b.venue_id))).join(', ');lines=`<span class="vendor-ds">${esc(t('vndStConfirmed'))}</span><span class="vendor-dv">${esc(vn)}</span>`;say=[t('vndStConfirmed'),vn];}
    else if(r&&r.state==='closed'){st='closed';lines=`<span class="vendor-ds">${esc(t('vndStClosed'))}</span>${r.reason?`<span class="vendor-dv">${esc(_vendorRsLabel(r.reason))}</span>`:''}`;say=[t('vndStClosed'),r.reason?_vendorRsLabel(r.reason):''];}
    else if(r){st='open';lines=`<span class="vendor-ds">${esc(t('vndStOpen'))}</span>${pend?`<span class="vendor-dp">${esc(t('vndNPending').replace('{0}',pend))}</span>`:''}`;say=[t('vndStOpen'),pend?t('vndNPending').replace('{0}',pend):''];}
    const cls=`vendor-day st-${st}${ds<today?' past':''}${ds===today?' today':''}`;
    cells+=r||sat?`<button type="button" class="${cls}" data-vendor-day="${ds}" aria-label="${esc([_vendorLong(ds),...say].filter(Boolean).join(', '))}" data-on-click="${_on('_vendorDayOpen',ds)}"><span class="vendor-dn">${d}</span>${lines}</button>`:`<span class="${cls}"><span class="vendor-dn">${d}</span></span>`;
  }
  return`<div class="vendor-cal-bar">
      <button type="button" class="btn-secondary btn-sm vendor-prev" aria-label="${esc(t('vndPrevMonth'))}" title="${esc(t('vndPrevMonth'))}" data-on-click="${_on('_vendorMonth',-1)}">${VENDOR_CHEV}</button>
      <div class="vendor-month">${esc(title)}</div>
      <button type="button" class="btn-secondary btn-sm vendor-next" aria-label="${esc(t('vndNextMonth'))}" title="${esc(t('vndNextMonth'))}" data-on-click="${_on('_vendorMonth',1)}">${VENDOR_CHEV}</button>
      <span class="ws-flex1"></span>
      <button type="button" class="btn-secondary btn-sm vendor-open-sats" data-on-click="${_on('_vendorOpenSats')}">${t('vndOpenSats')}</button>
    </div>
    <div class="vendor-cal">${wd.map(w=>`<span class="vendor-wd">${esc(w)}</span>`).join('')}${cells}</div>`;
}
// A centred dialog in the confirm host, like the Workshop's (_wsDlg), with a stable title so a
// redraw keeps its place and focus; `after` follows the action row (a venue's logins and bookings).
function _vendorDlgClose(){if(S._vendorTell){S._vendorTell=null;if(S._vendorDay||S._vendorVen){_vendorReopen();return;}}S._vendorDay=null;S._vendorVen=null;closeConfirm();}
function _vendorDlg(title,sub,fields,actions,err,cls,after){
  const host=document.getElementById('confirm-modal');if(!host)return;
  host.style.display='block';
  host.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on_backdropOnly',_EV,_EL,'_vendorDlgClose')}">
    <div class="modal-box ws-dlg vendor-dlg ${cls||''}" role="dialog" aria-modal="true" aria-labelledby="vendor-dlg-title">
      <div class="ca-msg-head"><div class="modal-title ws-m0" id="vendor-dlg-title">${esc(title)}</div><button type="button" class="ca-x x-close" data-on-click="${_on('_vendorDlgClose')}" aria-label="${t('closeBtn')}">&times;</button></div>
      ${sub?`<div class="ca-msg-sub">${sub}</div>`:''}
      ${fields}
      <div id="vendor-dlg-err" class="ws-err" role="alert">${esc(err||'')}</div>
      <div class="ws-dlg-actions">${actions}</div>
      ${after||''}
    </div></div>`;
}
// The ride's stop once a confirmed venue is cancelled or its date closed, as the server's _vendor_sync_day leaves it
// (full review 2026-12-22, app63-12): the next venue confirmed that day (decided first), else no stop where the page still
// held the venue that went. The page painted a confirmation only, so the day's pop-up kept naming the cancelled venue.
function _vendorStopSync(day,gone){
  const W=_vendor(),d=_vendorDate(day),at=x=>x.decided_at?Date.parse(x.decided_at):Infinity;
  const nx=(W.bk||[]).filter(x=>x.day===day&&x.status==='confirmed').sort((a,b)=>(at(a)-at(b))||(a.id>b.id?1:-1))[0],v=nx&&_vendorVen(nx.venue_id);
  if(v){_vendorSats(day).forEach(s=>{s.breakfast_name=v.name;s.breakfast_url=v.map_url||null;s.breakfast_name_ar=v.name_ar||null;s.breakfast_offer_en=v.offer_en||null;s.breakfast_offer_ar=v.offer_ar||null;});if(d&&'synced_name' in d)d.synced_name=v.name;return;}
  const old=d&&d.synced_name?[d.synced_name]:(gone||[]).filter(Boolean);
  _vendorSats(day).forEach(s=>{if(s.breakfast_name&&old.includes(s.breakfast_name)){s.breakfast_name=null;s.breakfast_url=null;s.breakfast_name_ar=null;s.breakfast_offer_en=null;s.breakfast_offer_ar=null;}});
  if(d&&'synced_name' in d)d.synced_name=null;
}
function _vendorReopen(){if(S._vendorTell)_vendorTellRender();else if(S._vendorDay)_vendorDayRender();else if(S._vendorVen)_vendorVenRender();}
// The Saturday ride's breakfast stop on that day, as the page holds it.
function _vendorRide(ds){
  const ss=_vendorSats(ds);
  if(!ss.length)return`<b class="ca-none">${t('vndRideNone')}</b>`;
  return ss.map(s=>s.breakfast_name?`<b>${esc(s.breakfast_name)}</b>${/^https:\/\//i.test(s.breakfast_url||'')?` <a class="ca-link" href="${esc(s.breakfast_url)}" target="_blank" rel="noopener noreferrer">${t('vndMap')}</a>`:''}`:`<b class="ca-none">${t('vndRideNoStop')}</b>`).join('<br>');
}
function _vendorDayOpen(ds){
  const r=_vendorDate(ds),rs=r&&r.reason?(VENDOR_RS.includes(r.reason)?r.reason:'other'):'';
  S._vendorVen=null;S._vendorDay={day:ds,state:r?r.state:'open',rs,other:rs==='other'?r.reason:'',cap:r?r.capacity:1,err:''};_vendorDayRender();
}
function _vendorDaySet(k,v){const D=S._vendorDay;if(!D)return;D[k]=v;if(k==='state'||k==='rs')_vendorDayRender();}
function _vendorDayRender(){
  const D=S._vendorDay;if(!D)return;
  const r=_vendorDate(D.day),bs=_vendorOnDay(D.day).sort(_vendorBkSort),fbs=bs.filter(b=>b.status==='confirmed').map(b=>_vendorFbOf(b.id)).filter(Boolean),rgs=bs.filter(b=>b.status==='confirmed'&&b.day<=todayStr());
  const pill=(on,key,k,v)=>`<button type="button" class="filter-pill${on?' active':''}" aria-pressed="${(on)?'true':'false'}" data-vendor-set="${k}-${v}" data-on-click="${_on('_vendorDaySet',k,v)}">${t(key)}</button>`;
  const reason=D.state!=='closed'?'':`<div class="form-group"><div class="vendor-lbl">${t('vndLblReason')}</div><div class="filter-row vendor-rs">${[...VENDOR_RS,'other'].map(k=>pill(D.rs===k,VENDOR_RS_KEY[k],'rs',k)).join('')}</div>${D.rs==='other'?`<input type="text" id="vendor-d-other" class="vendor-mt6" maxlength="120" value="${esc(D.other||'')}" aria-label="${esc(t('vndLblReason'))}" data-on-input="${_on('_vendorDaySet','other',_P('value'))}">`:''}</div>`;
  const fields=`<div class="form-group"><div class="vendor-lbl">${t('vndLblState')}</div><div class="filter-row">${pill(D.state==='open','vndStOpen','state','open')}${pill(D.state==='closed','vndStClosed','state','closed')}</div></div>
    ${reason}
    <div class="form-group"><label for="vendor-d-cap">${t('vndLblCap')}</label><input type="text" inputmode="numeric" id="vendor-d-cap" maxlength="2" value="${esc(D.cap)}" data-on-input="${_on('_vendorDaySet','cap',_P('value'))}"></div>`;
  const shut=r&&r.state==='closed'&&bs.some(b=>b.status==='cancelled'&&b.cancelled_by==='mm');
  const actions=`${r?`<button type="button" class="btn-secondary vendor-remove" data-on-click="${_on('_vendorDayRemove')}">${t('vndRemoveDate')}</button>`:''}${shut?`<button type="button" class="btn-secondary vendor-tell-day" data-on-click="${_on('_vendorTellDay',D.day)}">${t('vndTellVenues')}</button>`:''}<span class="ws-flex1"></span><button type="button" class="btn-secondary" data-on-click="${_on('_vendorDlgClose')}">${t('cancelBtn')}</button><button type="button" class="btn-primary vendor-day-save" data-on-click="${_on('_vendorDaySave')}">${t('vndSaveDate')}</button>`;
  const after=`<div class="vendor-ride"><span>${t('vndRideStop')}</span>${_vendorRide(D.day)}</div>
    <div class="vendor-sec-h">${t('vndReqsOn')}</div>
    <div class="vendor-bks">${bs.map(_vendorBkCard).join('')||`<div class="ca-none">${t('vndNoReqDay')}</div>`}</div>${fbs.length?`<div class="vendor-sec-h">${t('vndFbHead')}</div><div class="vendor-bks">${fbs.map(f=>_vendorFbBlock(f)).join('')}</div>`:''}${rgs.length?`<div class="vendor-sec-h">${t('vndRgHead')}</div>${rgs.map(b=>_vendorRgBlock(b,rgs.length>1)).join('')}`:''}`;
  _vendorDlg(_vendorLong(D.day),r?'':esc(t('vndNotListed')),fields,actions,D.err,'vendor-day-dlg',after);
}
async function _vendorDaySave(){
  const D=S._vendorDay;if(!D||S._vendorW)return;
  const cap=Number(_asciiDigits(D.cap).trim()); // an Arabic keyboard types ٣ (2026-10-07)
  if(!Number.isInteger(cap)||cap<1||cap>10){D.err=t('vndErrCap');_vendorDayRender();return;}
  const reason=D.state==='closed'?(D.rs==='other'?String(D.other||'').trim():D.rs||''):'';
  const r=_vendorDate(D.day),live=_vendorOnDay(D.day).filter(b=>b.status==='pending'||b.status==='confirmed').length;
  if(D.state==='closed'&&live&&(!r||r.state!=='closed')){
    const ok=await askConfirm({title:t('vndCloseQ').replace('{0}',_vendorLong(D.day)),body:esc(t('vndCloseBody').replace('{0}',live)),confirmLabel:t('vndCloseBtn'),confirmClass:'btn-red'});
    if(!ok){_vendorDayRender();return;}
  }
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_date_set',{p_day:D.day,p_state:D.state,p_reason:reason,p_capacity:cap,p_by:_opName()||''});}catch(e){res={error:e};}
  S._vendorW=false;
  if(_writeErr(res,'vendor date')){_vendorDayRender();return;}
  const W=_vendor(),row={day:D.day,state:D.state,reason,capacity:cap};
  if(r)Object.assign(r,row);else W.dates.push(row);
  if(D.state==='closed'){
    const gone=W.bk.filter(b=>b.day===D.day&&b.status==='confirmed').map(b=>(_vendorVen(b.venue_id)||{}).name);
    W.bk.forEach(b=>{if(b.day===D.day&&(b.status==='pending'||b.status==='confirmed')){b.status='cancelled';b.cancelled_by='mm';b.cancel_reason=reason||'closed';}});
    if(gone.length)_vendorStopSync(D.day,gone);
  }
  const msg=_lgw(()=>t('vndDateSaved').replace('{0}',_vendorLong(D.day)));
  _vendorDlgClose();logAction(msg);toast(msg,'success');_vendorTabLabelSync();renderVendors();_vendorLoad();
}
async function _vendorDayRemove(){
  const D=S._vendorDay;if(!D||S._vendorW)return;
  if(_vendorOnDay(D.day).length){D.err=t('vndErrHasBk');_vendorDayRender();return;}
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_date_set',{p_day:D.day,p_state:'remove',p_reason:'',p_capacity:null,p_by:_opName()||''});}catch(e){res={error:e};}
  S._vendorW=false;
  if(res&&res.error&&/HAS_BOOKINGS/.test(String(res.error.message||''))){D.err=t('vndErrHasBk');_vendorDayRender();return;}
  if(_writeErr(res,'vendor date remove'))return;
  const W=_vendor();W.dates=W.dates.filter(d=>d.day!==D.day);
  const msg=_lgw(()=>t('vndDateRemoved').replace('{0}',_vendorLong(D.day)));
  _vendorDlgClose();logAction(msg);toast(msg,'success');renderVendors();
}
function _vendorOpenSats(){
  S._vendorDay=null;S._vendorVen=null;const a=todayStr();
  _vendorDlg(t('vndOpenTitle'),esc(t('vndOpenSub')),
    `<div class="vendor-form"><div class="form-group"><label for="vendor-os-from">${t('vndLblFrom')}</label><input type="date" id="vendor-os-from" value="${a}"></div><div class="form-group"><label for="vendor-os-to">${t('vndLblTo')}</label><input type="date" id="vendor-os-to" value="${_vendorAdd(a,182)}"></div></div>`,
    `<span class="ws-flex1"></span><button type="button" class="btn-secondary" data-on-click="${_on('_vendorDlgClose')}">${t('cancelBtn')}</button><button type="button" class="btn-primary vendor-os-go" data-on-click="${_on('_vendorOpenSatsGo')}">${t('vndOpenBtn')}</button>`,'','vendor-os-dlg');
}
async function _vendorOpenSatsGo(){
  if(S._vendorW)return;
  const f=_wsVal('vendor-os-from'),to=_wsVal('vendor-os-to'),re=/^\d{4}-\d{2}-\d{2}$/;
  if(!re.test(f)||!re.test(to)||to<f||(Date.parse(to)-Date.parse(f))/864e5>400){const e=document.getElementById('vendor-dlg-err');if(e)e.textContent=t('vndErrRange');return;}
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_dates_open',{p_from:f,p_to:to,p_weekday:6});}catch(e){res={error:e};}
  S._vendorW=false;
  if(_writeErr(res,'vendor dates open'))return;
  const msg=_lgw(()=>_tnk('vndOpenedToast',Number(res.data)||0).replace('{0}',Number(res.data)||0));
  _vendorDlgClose();logAction(msg);toast(msg,'success');_vendorLoad();
}
// Confirm (declines the date's other requests once it is full), decline, cancel a confirmed date.
async function _vendorDecide(id,act){
  const W=_vendor(),b=(W.bk||[]).find(x=>String(x.id)===String(id));if(!b||S._vendorW)return;
  const v=_vendorVen(b.venue_id),nm=_vendorVName(v)||('#'+b.venue_id),day=_vendorLong(b.day),mv=((W.more||{}).moves||{})[b.id];
  let note='';
  if(act==='confirm'){
    const others=_vendorOnDay(b.day).filter(x=>x.status==='pending'&&x.id!==b.id).length;
    const ok=await askConfirm({title:t('vndConfirmQ').replace('{0}',nm).replace('{1}',day),body:esc(t('vndConfirmBody').replace('{0}',nm))+(mv?'<br><br>'+esc(t('vndMoveBody').replace('{0}',nm).replace('{1}',_vendorLong(mv.day))):'')+(others?'<br><br>'+esc(_tnk('vndConfirmOthers',others).replace('{0}',others)):''),confirmLabel:t('vndConfirm'),confirmClass:'btn-primary'});
    if(!ok){_vendorReopen();return;}
  }else{
    const r=await promptDialog({title:t(act==='decline'?'vndDeclineQ':'vndCancelQ').replace('{0}',nm).replace('{1}',day),body:t('vndNoteHint'),value:'',confirmLabel:t(act==='decline'?'vndDecline':'vndCancelBk')});
    if(r===null){_vendorReopen();return;}
    note=String(r).trim().slice(0,300);
  }
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_decide',{p_booking:b.id,p_action:act,p_note:note,p_by:_opName()||''});}catch(e){res={error:e};}
  S._vendorW=false;
  if(res&&res.error){
    const m=String(res.error.message||''),k=/DATE_FULL/.test(m)?'vndErrFull':/NOT_PENDING/.test(m)?'vndErrNotPending':/NOT_LIVE/.test(m)?'vndErrNotLive':'';
    if(k)toast(t(k),'error');else _writeErr(res,'vendor decide');
    _vendorReopen();if(k)_vendorLoad();return;
  }
  // Paint first, the reload after.
  if(act==='confirm'){
    b.status='confirmed';const d=_vendorDate(b.day),cap=d?d.capacity:1;
    if(W.bk.filter(x=>x.day===b.day&&x.status==='confirmed').length>=cap)W.bk.forEach(x=>{if(x.day===b.day&&x.status==='pending'){x.status='declined';x.staff_note='another_venue';}});
    // The ride's stop is the venue confirmed first, as the server's _vendor_sync_day picks it (decided_at, nulls last):
    // a second venue on a date that takes two leaves the sessions as they are (bug hunt 2026-11-10).
    const first=!W.bk.some(x=>x.day===b.day&&x.status==='confirmed'&&String(x.id)!==String(b.id)&&x.decided_at);
    if(v&&first)_vendorSats(b.day).forEach(s=>{s.breakfast_name=v.name;s.breakfast_url=v.map_url||null;s.breakfast_name_ar=v.name_ar||null;s.breakfast_offer_en=v.offer_en||null;s.breakfast_offer_ar=v.offer_ar||null;});
    // the date it moved from is given back with this confirm (_vendor_moved)
    const o=mv&&W.bk.find(x=>String(x.id)===String(mv.from));
    if(o&&o.status==='confirmed'){Object.assign(o,{status:'cancelled',cancelled_by:'venue',cancel_reason:'moved',late_cancel:false});_vendorStopSync(o.day,[v&&v.name]);}
  }else if(act==='decline'){b.status='declined';b.staff_note=note;}
  else{const was=b.status;b.status='cancelled';b.cancelled_by='mm';b.cancel_reason=note;if(was==='confirmed')_vendorStopSync(b.day,[v&&v.name]);}
  b.decided_by=_opName()||'';b.decided_at=new Date().toISOString();
  const msg=_lgw(()=>t(act==='confirm'?'vndConfirmedToast':act==='decline'?'vndDeclinedToast':'vndCancelledToast').replace('{0}',nm).replace('{1}',day));
  logAction(msg);toast(msg,'success');
  _vendorTabLabelSync();renderVendors();_vendorReopen();_vendorLoad();
}
// ── Requests ──
function _vendorCntAsk(b){const c=_vendorCnt(b);return!!c&&c.open&&c.venue_n!=null;} // the venue said another number: staff's turn
function _vendorReqRows(f){
  const W=_vendor(),q=String(W.rq||'').trim().toLowerCase();
  let rows=W.bk.filter(b=>f==='all'||(f==='late'?b.status==='cancelled'&&b.late_cancel:f==='count'?_vendorCntAsk(b):b.status===f));
  if(q)rows=rows.filter(b=>{const v=_vendorVen(b.venue_id);return v&&_sxHit([v.name,v.name_ar],q);});
  return rows;
}
function _vendorBkCsv(){ // the vendor bookings shown (staff round s10, item 30)
  const L=_vendorReqRows(_vendor().rf).sort((a,b)=>String(b.day).localeCompare(String(a.day)));if(!L.length){toast(t('vndNoReq'),'warning');return;}
  _downloadCsv('vendor_bookings.csv',[[t('colDate'),t('vndFbLblVen'),t('colStatus'),t('vndLblKind'),t('vndLblReason'),t('wsLblNotes'),t('wsLblStaffNotes'),t('logsColBy')],
    ...L.map(b=>[b.day,_vendorVName(_vendorVen(b.venue_id)),t(VENDOR_BK_KEY[b.status]||'vndBkPending')+(b.late_cancel?' · '+t('vndLateF'):''),b.kind,b.cancel_reason,b.note,b.staff_note,b.decided_by||b.requested_by])],t('vndTitle'));
}
function _vendorReqListHtml(){
  const W=_vendor(),by={};
  _vendorReqRows(W.rf).forEach(b=>{(by[b.day]=by[b.day]||[]).push(b);});
  const days=Object.keys(by).sort();if(W.rf!=='pending')days.reverse(); // waiting: the soonest first; the rest: the latest first
  if(!days.length)return _emptyState(t(String(W.rq||'').trim()?'vndNoMatch':'vndNoReq'));
  return days.map(ds=>{
    const bs=by[ds].sort(_vendorBkSort),r=_vendorDate(ds),np=bs.filter(b=>b.status==='pending').length;
    return`<div class="vendor-grp" data-vendor-grp="${ds}"><div class="vendor-grp-h"><button type="button" class="ca-link" data-on-click="${_on('_vendorDayOpen',ds)}">${esc(_vendorLong(ds))}</button>${r&&r.state==='closed'?_vendorChip('closed','vndStClosed'):''}${np>1?`<span class="vendor-cmp-n">${esc(_tnk('vndNCompeting',np).replace('{0}',np))}</span>`:''}</div>
      <div class="vendor-cmp">${bs.map(_vendorBkCard).join('')}</div></div>`;
  }).join('');
}
// ── Venues ──
function _vendorVenRows(){
  const W=_vendor(),q=String(W.vq||'').trim().toLowerCase();
  let rows=W.venues.filter(v=>W.vf==='all'||v.status===W.vf);
  if(q)rows=rows.filter(v=>_sxHit([v.name,v.name_ar,v.area,v.contact_name,v.contact_email],q)||_phoneHit(v.contact_phone,W.vq));
  return rows.sort((a,b)=>String(a.name).localeCompare(String(b.name)));
}
function _vendorVenRow(v){
  const W=_vendor(),today=todayStr(),bs=W.bk.filter(b=>String(b.venue_id)===String(v.id));
  const next=bs.filter(b=>b.status==='confirmed'&&b.day>=today).sort((a,b)=>a.day<b.day?-1:1)[0];
  const pend=bs.filter(b=>b.status==='pending'&&b.day>=today).length;
  const kv=(k,val)=>val?`<div class="ca-kv"><span>${k}</span><b>${val}</b></div>`:'';
  return`<div class="ca-row vendor-ven" data-vendor-ven="${esc(v.id)}" data-status="${esc(v.status)}">
    <div class="ca-head"><div class="ws-grow"><div class="ca-name">${esc(v.name)}${v.name_ar?` <span class="amb-dim" dir="rtl">${esc(v.name_ar)}</span>`:''}</div><div class="ca-when">${esc([t(VENDOR_K_KEY[v.kind]||'vndKOther'),v.area,_vendorTierName(v.tier_id)].filter(Boolean).join(' · '))}</div></div>${_vendorChip(v.status,VENDOR_VS_KEY[v.status]||'vndVsActive')}</div>
    <div class="ca-grid">${kv(t('vndLblContact'),esc(v.contact_name||''))}${v.contact_phone?kv(t('wsLblPhone'),`<a class="ca-link" href="tel:${esc(v.contact_phone)}"><bdi dir="ltr">${esc(v.contact_phone)}</bdi></a>`):''}${v.seats?kv(t('vndLblSeats'),esc(String(v.seats))):''}${next?kv(t('vndNextDate'),esc(_vendorLong(next.day))):''}${pend?kv(t('vndBkPending'),esc(String(pend))):''}${kv(t('vndLogins'),esc(String(W.users.filter(u=>String(u.venue_id)===String(v.id)&&u.active).length)))}${kv(t('paySetCr'),v.cr_number?`<bdi dir="ltr">${esc(v.cr_number)}</bdi>`:'')}</div>
    ${_vendorLic(v)}${next?_vendorOver(next,v):''}
    <div class="ca-actions"><button type="button" class="btn-secondary btn-sm vendor-ven-open" data-on-click="${_on('_vendorVenOpen',v.id)}">${t('vndOpenVenue')}</button>${(_vendorArr(v)||{}).state==='pending'?`<button type="button" class="btn-secondary btn-sm vendor-arr-wait" data-on-click="${_on('_vendorVenOpen',v.id,1)}">${esc(t('vndArrWait'))}</button>`:''}</div>
  </div>`;
}
// The venues shown, with what each card says (design-staff-10).
function _vendorVenCsv(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const L=_vendorVenRows();if(!L.length){toast(t('vndNoVen'),'warning');return;}
  _downloadCsv('vendor_venues.csv',[[t('nameLabel'),t('ibgNameAr'),t('vndLblKind'),t('vndLblArea'),t('vndLblTier'),t('colStatus'),t('vndLblContact'),t('wsLblPhone'),t('vndLblSeats'),t('paySetCr')],
    ...L.map(v=>[v.name,v.name_ar,t(VENDOR_K_KEY[v.kind]||'vndKOther'),v.area,_vendorTierName(v.tier_id),t(VENDOR_VS_KEY[v.status]||'vndVsActive'),v.contact_name,v.contact_phone,v.seats,v.cr_number])],t('vndTitle'));
}
function _vendorVenListHtml(){return _vendorVenRows().map(_vendorVenRow).join('')||_emptyState(t(String(_vendor().vq||'').trim()?'vndNoMatch':'vndNoVen'));}
function _vendorVenOpen(id,arr){ // arr: at how riders arrive
  closeConfirm();const v=id==null?null:_vendorVen(id);
  S._vendorDay=null;S._vendorVen={id:v?v.id:null,f:null,pw:null,lang:'en',err:'',add:{login:'',name:'',role:'manager'},toArr:arr===1};_vendorVenRender();
}
function _vendorVenGrab(){const V=S._vendorVen;if(!V||!document.getElementById('vendor-v-name'))return;V.f={};VENDOR_VF.forEach(k=>{const e=document.getElementById('vendor-v-'+k);if(e)V.f[k]=String(e.value||'');});}
function _vendorAddSet(k,v){const V=S._vendorVen;if(V)V.add[k]=v;}
function _vendorVenRender(){
  const V=S._vendorVen;if(!V)return;
  _vendorVenGrab(); // a redraw keeps what was typed and not saved yet
  const W=_vendor(),v=V.id!=null?_vendorVen(V.id):null,f=V.f||{};
  const val=k=>f[k]!=null?f[k]:v&&v[k]!=null?String(v[k]):k==='kind'?'cafe':k==='tier_id'?'single':k==='status'?'active':'';
  if(v&&!V.orig&&!V.f){V.orig={};VENDOR_VF.forEach(k=>{V.orig[k]=val(k);});} // what the dialog opened with (_vendorVenSave)
  const inp=(k,key,attrs)=>`<div class="form-group"><label for="vendor-v-${k}">${t(key)}</label><input type="text" id="vendor-v-${k}" value="${esc(val(k))}" autocomplete="off" ${attrs||''}></div>`;
  const ta=(k,key,dir)=>`<div class="form-group"><label for="vendor-v-${k}">${t(key)}</label><textarea id="vendor-v-${k}" rows="2" maxlength="1000"${dir?` dir="${dir}"`:''}>${esc(val(k))}</textarea></div>`;
  const sel=(k,key,opts)=>`<div class="form-group"><label for="vendor-v-${k}">${t(key)}</label><select id="vendor-v-${k}">${opts.map(([o,l])=>`<option value="${esc(o)}"${val(k)===o?' selected':''}>${esc(l)}</option>`).join('')}</select></div>`;
  const form=`<div class="vendor-form">
    ${inp('name','vndLblName','maxlength="80"')}${inp('name_ar','vndLblNameAr','maxlength="80" dir="rtl"')}
    ${sel('kind','vndLblKind',Object.keys(VENDOR_K_KEY).map(k=>[k,t(VENDOR_K_KEY[k])]))}${inp('area','vndLblArea','maxlength="80"')}
    ${inp('map_url','vndLblMap','inputmode="url" dir="ltr" maxlength="500" placeholder="https://"')}${inp('seats','vndLblSeats','inputmode="numeric" maxlength="4"')}
    ${inp('contact_name','vndLblContact','maxlength="80"')}${inp('contact_phone','vndLblPhone','inputmode="tel" dir="ltr" maxlength="40"')}
    ${inp('contact_email','vndLblEmail','inputmode="email" dir="ltr" maxlength="200"')}
    ${sel('tier_id','vndLblTier',(W.tiers||[]).map(x=>[x.id,_vendorTierName(x.id)+(x.active?'':' ('+t('vndInactive')+')')]))}
    ${sel('status','vndLblStatus',Object.keys(VENDOR_VS_KEY).map(k=>[k,t(VENDOR_VS_KEY[k])]))}
    ${_vendor26()?inp('cr_number','paySetCr','inputmode="numeric" dir="ltr" maxlength="10"')+inp('licence_expires','vndLicence').replace('type="text"','type="date"'):''}
  </div>${ta('offer_en','vndLblOfferEn','ltr')}${ta('offer_ar','vndLblOfferAr','rtl')}${ta('staff_notes','wsLblStaffNotes')}`;
  const actions=`<span class="ws-flex1"></span><button type="button" class="btn-secondary" data-on-click="${_on('_vendorDlgClose')}">${t('closeBtn')}</button><button type="button" class="btn-primary vendor-ven-save" data-on-click="${_on('_vendorVenSave')}">${t('saveBtn')}</button>`;
  _vendorDlg(v?v.name:t('vndVenueNew'),'',form,actions,V.err,'vendor-ven-dlg',v?_vendorVenInside(v):'');
}
// A login still on its temporary password says until when it lasts (Riyadh time), or, once past, that it
// has run out and needs Reset password: the portal refuses it then (TEMP_EXPIRED). A row from before the
// deadline existed has none, and says only that the password is temporary. Shown for active logins only:
// an inactive one cannot sign in either way.
function _vendorTempHtml(u){
  if(!u||!u.must_change_pwd)return'';
  const at=Date.parse(u.temp_expires_at||'');
  if(isNaN(at))return`<div class="vendor-u-temp">${t('vndTempPwd')}</div>`;
  if(at<Date.now())return`<div class="vendor-u-temp vendor-u-exp">${t('vndTempExpired')}</div>`;
  return`<div class="vendor-u-temp">${esc(t('vndTempExpires')).replace('{0}',()=>`<bdi>${esc(fmtStamp(u.temp_expires_at))}</bdi>`)}</div>`;
}
// Inside a saved venue: its logins (with the one-time temporary password), bookings and patterns.
function _vendorVenInside(v){
  const W=_vendor(),V=S._vendorVen,today=todayStr(),same=x=>String(x.venue_id)===String(v.id);
  const us=W.users.filter(same);
  const ub=(cls,key,fn,...a)=>`<button type="button" class="btn-secondary btn-sm ${cls}" data-on-click="${_on(fn,...a)}">${t(key)}</button>`;
  const urow=u=>`<tr data-vendor-user="${esc(u.id)}"><td><bdi dir="ltr">${esc(u.login)}</bdi></td><td>${esc(u.name||'')}</td><td>${t(u.role==='owner'?'vndRoleOwner':u.role==='viewer'?'vndRoleViewer':'vndRoleManager')}</td><td>${u.active?t('vndActive')+_vendorTempHtml(u):`<span class="amb-dim">${t('vndInactive')}</span>`}</td><td>${u.last_login_at?esc(fmtStamp(u.last_login_at)):`<span class="amb-dim">${t('vndNever')}</span>`}</td><td class="vendor-u-act">${ub('vendor-u-reset','vndResetPwd','_vendorUserReset',u.id)}${u.active?ub('vendor-u-off','vndDeactivate','_vendorUserActive',u.id,false):ub('vendor-u-on','vndActivate','_vendorUserActive',u.id,true)}</td></tr>`;
  const table=us.length?`<div tabindex="0" role="group" aria-label="${esc(t('tblScrollLabel'))}" class="vendor-tbl"><table class="t-cards vendor-users"><thead><tr><th>${t('vndLblLogin')}</th><th>${t('vndLblPerson')}</th><th>${t('vndLblRole')}</th><th>${t('vndLblStatus')}</th><th>${t('vndLastIn')}</th><th><span class="sr-only">${t('colActions')}</span></th></tr></thead><tbody>${us.map(urow).join('')}</tbody></table></div>`:`<div class="ca-none">${t('vndNoLogins')}</div>`;
  const A=V.add;
  const add=`<div class="vendor-add-user">
    <input type="text" id="vendor-u-login" dir="ltr" maxlength="120" autocomplete="off" value="${esc(A.login)}" placeholder="${esc(t('vndLoginHint'))}" aria-label="${esc(t('vndLblLogin'))}" data-on-input="${_on('_vendorAddSet','login',_P('value'))}">
    <input type="text" id="vendor-u-name" maxlength="80" autocomplete="off" value="${esc(A.name)}" placeholder="${esc(t('vndLblPerson'))}" aria-label="${esc(t('vndLblPerson'))}" data-on-input="${_on('_vendorAddSet','name',_P('value'))}">
    <select id="vendor-u-role" aria-label="${esc(t('vndLblRole'))}" data-on-change="${_on('_vendorAddSet','role',_P('value'))}"><option value="manager"${A.role!=='owner'&&A.role!=='viewer'?' selected':''}>${t('vndRoleManager')}</option><option value="owner"${A.role==='owner'?' selected':''}>${t('vndRoleOwner')}</option><option value="viewer"${A.role==='viewer'?' selected':''}>${t('vndRoleViewer')}</option></select>
    <button type="button" class="btn-primary btn-sm vendor-u-add" data-on-click="${_on('_vendorUserAdd')}">${t('vndAddLogin')}</button></div>`;
  const bs=W.bk.filter(same),up=bs.filter(b=>b.day>=today&&(b.status==='pending'||b.status==='confirmed')).sort((a,b)=>a.day<b.day?-1:1);
  const rc=bs.filter(b=>!up.includes(b)).sort((a,b)=>String(b.updated_at||b.created_at)>String(a.updated_at||a.created_at)?1:-1).slice(0,8);
  const line=b=>{const f=b.status==='confirmed'&&b.day<=today?_vendorFbOf(b.id):null;return`<li class="vendor-bline" data-vendor-vbk="${esc(b.id)}"><span>${esc(_vendorLong(b.day))}</span>${_vendorChip(b.status,VENDOR_BK_KEY[b.status]||'vndBkPending')}<span class="amb-dim">${esc(t(VENDOR_MODE_KEY[b.kind]||'vndModeSingle'))}</span>${f?_vendorStars(f.rating):''}</li>`;};
  const rgs=bs.filter(b=>b.status==='confirmed'&&b.day<=today).sort((a,b)=>a.day<b.day?1:-1).slice(0,8);
  const list=(key,rows)=>`<div class="vendor-lbl">${t(key)}</div>${rows.length?`<ul class="vendor-blines">${rows.map(line).join('')}</ul>`:`<div class="ca-none">${t('vndNone')}</div>`}`;
  const ser=W.series.filter(s=>same(s)&&s.status==='active'&&s.until>=today);
  const sl=s=>`<li>${esc([t(VENDOR_ORD_KEY[s.ordinal]||'vndOrd1'),Number(s.interval_months)>1?_tnk('vndEveryN',s.interval_months).replace('{0}',s.interval_months):t('vndEvery1'),shortDate(s.starts_on)+' - '+shortDate(s.until)].join(', '))}</li>`;
  return`<div class="ca-actions vendor-tell-row"><button type="button" class="btn-secondary btn-sm vendor-tell-ven" data-on-click="${_on('_vendorTellVen',v.id)}">${t('vndTell')}</button></div>${_vendorArrHtml(v)}
    <div class="vendor-sec-h">${t('vndLogins')}</div>${V.pw?_vendorPwHtml(v):''}${table}${add}
    <div class="vendor-sec-h">${t('vndBookings')}</div>${list('vndUpcoming',up)}${list('vndRecent',rc)}${rgs.length?`<div class="vendor-sec-h">${t('vndRgHead')}</div>${rgs.map(b=>_vendorRgBlock(b,1)).join('')}`:''}
    <div class="vendor-sec-h">${t('vndPatterns')}</div>${ser.length?`<ul class="vendor-blines">${ser.map(sl).join('')}</ul>`:`<div class="ca-none">${t('vndNone')}</div>`}`;
}
function _vendorPwMsg(v,lang){
  const m=VENDOR_MSG[lang]||VENDOR_MSG.en,P=S._vendorVen.pw;
  const nm=String(P.name||v.contact_name||'').trim().split(/\s+/)[0]||_vendorVName(v);
  const L=[m.hi.replace('{name}',nm),'',m.ready,'',m.login.replace('{login}',P.login),m.pwd.replace('{pwd}',P.pwd),'',m.change];
  if(VENDOR_PORTAL_URL)L.push(m.link.replace('{url}',VENDOR_PORTAL_URL));
  L.push('',m.team);return L.join('\n');
}
function _vendorPwHtml(v){
  const V=S._vendorVen,P=V.pw,txt=_vendorPwMsg(v,V.lang),dg=_waDigits(v.contact_phone||'');
  const lbl=c=>esc((LANGS.find(l=>l.code===c)||{}).label||c);
  return`<div class="vendor-pw">
    <div class="ca-pwd-box"><span>${esc(t('vndTempFor').replace('{0}',P.login))}</span><b class="ca-pwd vendor-pw-val" dir="ltr">${esc(P.pwd)}</b></div>
    <div class="ca-msg-sub">${t('vndTempOnce')}</div>
    <label class="ca-msg-lang">${t('caMsgLang')}<select id="vendor-pw-lang" data-on-change="${_on('_vendorPwLang',_P('value'))}"><option value="en"${V.lang!=='ar'?' selected':''}>${lbl('en')}</option><option value="ar"${V.lang==='ar'?' selected':''}>${lbl('ar')}</option></select></label>
    <textarea id="vendor-pw-text" class="vendor-pw-msg" readonly dir="${V.lang==='ar'?'rtl':'ltr'}" aria-label="${esc(t('vndTempFor').replace('{0}',P.login))}">${esc(txt)}</textarea>
    <div class="ca-actions"><button type="button" class="btn-primary btn-sm vendor-pw-copy" data-on-click="${_on('_vendorPwCopy')}">${t('caCopyBtn')}</button>${dg?`<a class="btn-secondary btn-sm vendor-pw-wa" href="${esc('https://wa.me/'+dg+'?text='+encodeURIComponent(txt))}" target="_blank" rel="noopener noreferrer">${t('caWaBtn')}</a>`:`<span class="ca-none">${t('vndNoPhone')}</span>`}</div>
  </div>`;
}
function _vendorPwLang(l){const V=S._vendorVen;if(!V)return;V.lang=l==='ar'?'ar':'en';_vendorVenRender();}
async function _vendorPwCopy(){
  const V=S._vendorVen,v=V&&_vendorVen(V.id);if(!v||!V.pw)return;
  const txt=_vendorPwMsg(v,V.lang);
  try{await navigator.clipboard.writeText(txt);toast(t('caCopied'),'success');}
  catch(e){const el=document.getElementById('vendor-pw-text');if(el){el.focus();el.select();try{document.execCommand('copy');toast(t('caCopied'),'success');}catch(_){}}}
}
// ── Tell the venue ── a prefilled message after Confirm / Decline / Cancel / closing a date, and from
// the venue dialog (its confirmed dates), sent on WhatsApp to the venue's contact mobile or copied.
// The dialog sits over the one it came from; closing it goes back there (_vendorDlgClose).
function _vendorTellDate(ds,lang){try{return _fmtD(new Date(ds+'T12:00:00+03:00'),{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:KSA_TZ},lang==='ar'?'ar-SA-u-ca-gregory-nu-latn':'en-GB');}catch(e){return ds;}}
function _vendorTellMsg(it,lang){
  const m=VENDOR_TELL[lang]||VENDOR_TELL.en,v=_vendorVen(it.venue_id)||{},W=_vendor(),today=todayStr();
  const nm=String(v.contact_name||'').trim().split(/\s+/)[0]||(lang==='ar'&&v.name_ar?v.name_ar:v.name)||'';
  const L=[m.hi.replace('{name}',nm),''],day=_vendorTellDate(it.day||today,lang);
  if(it.kind==='upcoming'){
    const ds=W.bk.filter(b=>String(b.venue_id)===String(it.venue_id)&&b.status==='confirmed'&&b.day>=today&&!_vendorOff(b.day)).map(b=>b.day).sort();
    if(ds.length){L.push(m.upcoming);ds.forEach(d=>L.push('- '+_vendorTellDate(d,lang)));}else L.push(m.none);
  }else if(it.kind==='close'){
    const rs=String(it.note||'').trim(),why=rs&&rs!=='closed'?m.because+(m.rs[rs]||rs):'';
    L.push(m.close.replace('{day}',day).replace('{why}',why));
  }else{
    L.push(m[it.kind].replace('{day}',day));
    const n=String(it.note||'').trim();if(n&&n!=='another_venue')L.push('',m.note.replace('{note}',n));
  }
  if(VENDOR_PORTAL_URL)L.push('',m.portal.replace('{url}',VENDOR_PORTAL_URL));
  L.push('',m.team);return L.join('\n');
}
function _vendorTellOpen(items){if(S._vendorVen)_vendorVenGrab();S._vendorTell={items,lang:S.lang==='ar'?'ar':'en'};_vendorTellRender();}
function _vendorTellBk(id){
  const b=(_vendor().bk||[]).find(x=>String(x.id)===String(id));if(!b)return;
  if((b.status==='confirmed'||b.status==='pending')&&_vendorOff(b.day)){_vendorTellOpen([{venue_id:b.venue_id,day:b.day,kind:'off',note:''}]);return;}
  let kind=b.status==='confirmed'?'confirm':b.status==='declined'?'decline':'cancel';
  // A booking cancelled by closing its date carries the date's reason as its own: a code ('ramadan'),
  // 'closed', or the reason typed (staff_vendor_date_set). It says the date closed, with the reason in
  // words, as the day's Tell the venues does; it used to go out as "cancelled ... Note: ramadan" (2026-10-05).
  const cr=String(b.cancel_reason||''),r=_vendorDate(b.day);
  if(kind==='cancel'&&(cr==='closed'||VENDOR_RS.includes(cr)||(!!r&&r.state==='closed'&&cr===String(r.reason||''))))kind='close';
  _vendorTellOpen([{venue_id:b.venue_id,day:b.day,kind,note:kind==='confirm'||kind==='decline'?b.staff_note:cr}]);
}
function _vendorTellDay(ds){
  const r=_vendorDate(ds),seen={},items=[];
  _vendorOnDay(ds).filter(b=>b.status==='cancelled'&&b.cancelled_by==='mm').forEach(b=>{if(seen[b.venue_id])return;seen[b.venue_id]=1;items.push({venue_id:b.venue_id,day:ds,kind:'close',note:(r&&r.reason)||b.cancel_reason||''});});
  if(items.length)_vendorTellOpen(items);
}
function _vendorTellVen(id){_vendorTellOpen([{venue_id:id,day:todayStr(),kind:'upcoming',note:''}]);}
function _vendorTellLang(l){const T=S._vendorTell;if(!T)return;T.lang=l==='ar'?'ar':'en';_vendorTellRender();}
function _vendorTellRender(){
  const T=S._vendorTell;if(!T)return;
  const lbl=c=>esc((LANGS.find(l=>l.code===c)||{}).label||c);
  const one=(it,i)=>{const v=_vendorVen(it.venue_id)||{},txt=_vendorTellMsg(it,T.lang),dg=_waDigits(v.contact_phone||'');
    return`<div class="vendor-pw vendor-tell-item" data-vendor-tell="${esc(it.venue_id)}"><div class="vendor-lbl">${esc(_vendorVName(v)||('#'+it.venue_id))}</div>
      <textarea id="vendor-tell-${i}" class="vendor-pw-msg" readonly dir="${T.lang==='ar'?'rtl':'ltr'}" aria-label="${esc(t('vndTellTitle').replace('{0}',_vendorVName(v)))}">${esc(txt)}</textarea>
      <div class="ca-actions"><button type="button" class="btn-primary btn-sm vendor-tell-copy" data-on-click="${_on('_vendorTellCopy',i)}">${t('caCopyBtn')}</button>${dg?`<a class="btn-secondary btn-sm vendor-tell-wa" href="${esc('https://wa.me/'+dg+'?text='+encodeURIComponent(txt))}" target="_blank" rel="noopener noreferrer">${t('caWaBtn')}</a>`:`<span class="ca-none">${t('vndNoPhone')}</span>`}</div></div>`;};
  const v0=_vendorVen(T.items[0]&&T.items[0].venue_id);
  _vendorDlg(T.items.length>1?t('vndTellVenues'):t('vndTellTitle').replace('{0}',_vendorVName(v0)||''),esc(t('vndTellSub')),
    `<label class="ca-msg-lang">${t('caMsgLang')}<select id="vendor-tell-lang" data-on-change="${_on('_vendorTellLang',_P('value'))}"><option value="en"${T.lang!=='ar'?' selected':''}>${lbl('en')}</option><option value="ar"${T.lang==='ar'?' selected':''}>${lbl('ar')}</option></select></label>${T.items.map(one).join('')}`,
    `<span class="ws-flex1"></span><button type="button" class="btn-secondary vendor-tell-back" data-on-click="${_on('_vendorDlgClose')}">${t(S._vendorDay||S._vendorVen?'regBackBtn':'closeBtn')}</button>`,'','vendor-tell-dlg');
}
async function _vendorTellCopy(i){
  const T=S._vendorTell,it=T&&T.items[i];if(!it)return;
  const txt=_vendorTellMsg(it,T.lang);
  try{await navigator.clipboard.writeText(txt);toast(t('caCopied'),'success');}
  catch(e){const el=document.getElementById('vendor-tell-'+i);if(el){el.focus();el.select();try{document.execCommand('copy');toast(t('caCopied'),'success');}catch(_){}}}
}
async function _vendorVenSave(){
  const V=S._vendorVen;if(!V||S._vendorW)return;
  _vendorVenGrab();const f=V.f||{},p={};
  const norm=src=>{const o={};VENDOR_VF.forEach(k=>{o[k]=String(src[k]||'').trim();});['seats','cr_number'].forEach(k=>{o[k]=_asciiDigits(o[k]);});return o;}; // ٤٠ from an Arabic keyboard is 40 (2026-10-07)
  const a=norm(f);
  const err=a.name.length<2||a.name.length>80?'vndErrName':a.map_url&&!/^https:\/\//i.test(a.map_url)?'vndErrMap':a.seats&&!(/^\d+$/.test(a.seats)&&+a.seats>=1&&+a.seats<=2000)?'vndErrSeats':a.cr_number&&!/^\d{10}$/.test(a.cr_number)?'vndErrCr':'';
  if(err){V.err=t(err);_vendorVenRender();return;}
  // Only what staff changed in the dialog (bug hunt 2026-11-18, app43-3): every field went from the copy it opened with,
  // and an offer, map link, contact or seats the venue had changed on its portal meanwhile was put back, and synced onto
  // its Saturday breakfast stops. The server keeps a field that is not sent.
  const o=V.id!=null&&V.orig?norm(V.orig):null;
  VENDOR_VF.forEach(k=>{if(!o||o[k]!==a[k])p[k]=a[k];});
  if(!_vendor26()){delete p.licence_expires;delete p.cr_number;}
  if(V.id!=null)p.id=V.id;
  p.by=_opName()||'';
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_venue_save',{p});}catch(e){res={error:e};}
  S._vendorW=false;
  if(_writeErr(res,'vendor venue save'))return;
  const id=typeof res.data==='number'||typeof res.data==='string'?res.data:V.id,W=_vendor(),row={...p,id};delete row.by;
  if('seats' in p)row.seats=p.seats?Number(p.seats):null;
  const v=id!=null&&_vendorVen(id);if(v)Object.assign(v,row);else if(id!=null)W.venues.push({...row,created_by:p.by,created_at:new Date().toISOString()});
  V.id=id;V.f=null;V.orig={...a};V.err=''; // what is saved now is what the next Save is measured against
  const msg=_lgw(()=>t('vndVenueSaved').replace('{0}',a.name));logAction(msg);toast(msg,'success');
  renderVendors();_vendorVenRender();
}
async function _vendorUserAdd(){
  const V=S._vendorVen;if(!V||V.id==null||S._vendorW)return;
  const A=V.add,login=_asciiDigits(A.login).trim(),name=String(A.name||'').trim(),role=A.role==='owner'||A.role==='viewer'?A.role:'manager';
  if(!login||(!login.includes('@')&&login.replace(/\D/g,'').length<7)){V.err=t('vndErrLogin');_vendorVenRender();return;}
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_user_add',{p_venue:V.id,p_login:login,p_name:name,p_role:role});}catch(e){res={error:e};}
  S._vendorW=false;
  const m=String(res&&res.error&&res.error.message||'');
  if(/LOGIN_TAKEN|BAD_LOGIN/.test(m)){V.err=t(/TAKEN/.test(m)?'vndErrTaken':'vndErrLogin');_vendorVenRender();return;}
  if(_writeErr(res,'vendor login add'))return;
  const d=res.data||{};
  if(!d.password){_writeErr({error:{message:'no password returned'}},'vendor login add');return;}
  _vendor().users.push({id:d.id,venue_id:V.id,login:d.login||login,name,role,must_change_pwd:true,temp_expires_at:new Date(Date.now()+VENDOR_TEMP_MS).toISOString(),active:true,last_login_at:null,created_at:new Date().toISOString()});
  V.pw={login:d.login||login,pwd:d.password,name};V.add={login:'',name:'',role:'manager'};V.err='';
  const msg=_lgw(()=>t('vndLoginAdded').replace('{0}',V.pw.login));logAction(msg);toast(msg,'success');
  _vendorVenRender();renderVendors();
}
// Reset password and Deactivate sign the login out of the vendor portal everywhere (both delete its vendor_sessions),
// so they ask first, naming the login; Activate asks nothing (the owner, 2026-10-07: "yes" to "should they ask first?").
// The question takes the venue dialog's place: what was typed there is kept, and the dialog is put back where it was,
// scroll included (_popStill), before anything is sent, so the rest goes on as it did with no question. The login is
// read again after the answer: a reload while the question was open brings new rows. Null: not confirmed.
async function _vendorUserAsk(uid,q,body,btn){
  const u=_vendor().users.find(x=>String(x.id)===String(uid)),was=document.querySelector('#confirm-modal .modal-backdrop');if(!u)return null;
  _vendorVenGrab();
  const ok=await askConfirm({title:t(q).replace('{0}',()=>u.login),body:esc(t(body)),confirmLabel:t(btn),confirmClass:'btn-red'});
  _vendorVenRender();const nu=document.querySelector('#confirm-modal .modal-backdrop');if(was&&nu&&nu!==was)_popStill(was,nu);
  return ok&&_vendor().users.find(x=>String(x.id)===String(uid))||null;
}
async function _vendorUserReset(uid){
  const V=S._vendorVen;if(!V||S._vendorW)return;
  const u=await _vendorUserAsk(uid,'vndResetQ','vndResetBody','vndResetPwd');if(!u)return;
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_user_reset',{p_user:u.id});}catch(e){res={error:e};}
  S._vendorW=false;
  if(_writeErr(res,'vendor login reset'))return;
  if(typeof res.data!=='string'||!res.data){_writeErr({error:{message:'no password returned'}},'vendor login reset');return;}
  u.must_change_pwd=true;u.temp_expires_at=new Date(Date.now()+VENDOR_TEMP_MS).toISOString();V.pw={login:u.login,pwd:res.data,name:u.name||''};V.err='';
  const msg=_lgw(()=>t('vndPwdReset').replace('{0}',u.login));logAction(msg);toast(msg,'success');
  _vendorVenRender();
}
async function _vendorUserActive(uid,on){
  const V=S._vendorVen;if(!V||S._vendorW)return;
  const u=on?_vendor().users.find(x=>String(x.id)===String(uid)):await _vendorUserAsk(uid,'vndDeactivateQ','vndDeactivateBody','vndDeactivate');if(!u)return;
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_user_active',{p_user:u.id,p_active:!!on});}catch(e){res={error:e};}
  S._vendorW=false;
  if(_writeErr(res,'vendor login active'))return;
  u.active=!!on;
  const msg=_lgw(()=>t(on?'vndLoginOn':'vndLoginOff').replace('{0}',u.login));logAction(msg);toast(msg,'success');
  _vendorVenRender();renderVendors();
}
// ── Tiers (admin) ── each card edits a draft (W.td[id]), so adding or moving a benefit keeps what was typed.
function _vendorTd(id){
  const W=_vendor();
  if(!W.td[id]){const x=_vendorTier(id);if(!x)return null;W.td[id]={...x,modes:[...(x.modes||[])],max_per_month:x.max_per_month==null?'':String(x.max_per_month),benefits:(Array.isArray(x.benefits)?x.benefits:[]).map(b=>({en:String(b&&b.en||''),ar:String(b&&b.ar||'')})),_err:''};}
  return W.td[id];
}
// A draft someone has typed into. The others are dropped on every reload (_vendorLoad), so a card left
// untouched shows what the database holds now, not what it held when the tab was first drawn: saving
// a stale draft sent every field and wrote over another admin's change.
function _vendorTdEdit(id){const d=_vendorTd(id);if(d)d._dirty=true;return d;}
function _vendorTdSet(id,k,v){const d=_vendorTdEdit(id);if(d)d[k]=v;}
function _vendorTdMode(id,m,on){const d=_vendorTdEdit(id);if(!d)return;d.modes=d.modes.filter(x=>x!==m);if(on)d.modes.push(m);}
function _vendorTdBen(id,i,l,v){const d=_vendorTdEdit(id);if(d&&d.benefits[i])d.benefits[i][l]=v;}
function _vendorTdBenAdd(id){const d=_vendorTdEdit(id);if(!d)return;d.benefits.push({en:'',ar:''});renderVendors();const e=document.querySelector(`[data-vendor-tier="${id}"] [data-vendor-ben="${d.benefits.length-1}"] input`);if(e)e.focus();}
function _vendorTdBenDel(id,i){const d=_vendorTdEdit(id);if(!d)return;d.benefits.splice(i,1);renderVendors();}
function _vendorTdBenMove(id,i,n){const d=_vendorTdEdit(id),j=i+n;if(!d||j<0||j>=d.benefits.length)return;const b=d.benefits;[b[i],b[j]]=[b[j],b[i]];renderVendors();}
function _vendorTierCard(d){
  const id=d.id,W=_vendor();
  const fid=k=>`vendor-t-${id}-${k}`;
  const num=(k,key,ph)=>`<div class="form-group"><label for="${fid(k)}">${t(key)}</label><input type="text" inputmode="numeric" maxlength="4" id="${fid(k)}" value="${esc(d[k]==null?'':String(d[k]))}"${ph?` placeholder="${esc(ph)}"`:''} data-on-input="${_on('_vendorTdSet',id,k,_P('value'))}"></div>`;
  const txt=(k,key,dir)=>`<div class="form-group"><label for="${fid(k)}">${t(key)}</label><input type="text" maxlength="40" id="${fid(k)}" value="${esc(d[k]||'')}"${dir?` dir="${dir}"`:''} data-on-input="${_on('_vendorTdSet',id,k,_P('value'))}"></div>`;
  const modes=Object.keys(VENDOR_MODE_KEY).map(m=>`<label class="vendor-chk"><input type="checkbox" data-vendor-mode="${m}"${d.modes.includes(m)?' checked':''} data-on-change="${_on('_vendorTdMode',id,m,_P('checked'))}">${t(VENDOR_MODE_KEY[m])}</label>`).join('');
  const bb=(cls,key,fn,a,b,dis,glyph)=>`<button type="button" class="btn-secondary btn-sm vendor-ben-btn ${cls}" aria-label="${esc(t(key))}" title="${esc(t(key))}"${dis?' disabled':''} data-on-click="${_on(fn,id,a,b)}">${glyph}</button>`;
  const ben=d.benefits.map((b,i)=>`<div class="vendor-ben" data-vendor-ben="${i}">
      <input type="text" maxlength="200" dir="ltr" value="${esc(b.en)}" placeholder="${esc(t('vndBenEn'))}" aria-label="${esc(t('vndBenEn'))}" data-vendor-ben-l="en" data-on-input="${_on('_vendorTdBen',id,i,'en',_P('value'))}">
      <input type="text" maxlength="200" dir="rtl" value="${esc(b.ar)}" placeholder="${esc(t('vndBenAr'))}" aria-label="${esc(t('vndBenAr'))}" data-vendor-ben-l="ar" data-on-input="${_on('_vendorTdBen',id,i,'ar',_P('value'))}">
      <span class="vendor-ben-btns">${bb('vendor-up','vndBenUp','_vendorTdBenMove',i,-1,!i,VENDOR_CHEV)}${bb('vendor-down','vndBenDown','_vendorTdBenMove',i,1,i===d.benefits.length-1,VENDOR_CHEV)}<button type="button" class="btn-secondary btn-sm vendor-ben-btn vendor-ben-del" aria-label="${esc(t('vndBenRemove'))}" title="${esc(t('vndBenRemove'))}" data-on-click="${_on('_vendorTdBenDel',id,i)}">&times;</button></span>
    </div>`).join('');
  return`<div class="ca-row vendor-tier" data-vendor-tier="${esc(id)}">
    <div class="ca-head"><div class="ws-grow"><div class="ca-name">${esc(d.name_en)}${d.name_ar?` <span class="amb-dim" dir="rtl">${esc(d.name_ar)}</span>`:''}</div><div class="ca-when">${esc(_tn('vndTierUsed',W.venues.filter(v=>v.tier_id===id).length))}</div></div><label class="vendor-chk"><input type="checkbox" data-vendor-active${d.active?' checked':''} data-on-change="${_on('_vendorTdSet',id,'active',_P('checked'))}">${t('vndActive')}</label></div>
    <div class="vendor-form">${txt('name_en','vndLblName','ltr')}${txt('name_ar','vndLblNameAr','rtl')}${num('max_per_month','vndLblMax',t('vndNoLimit'))}${num('horizon_days','vndLblHorizon')}${num('min_lead_days','vndLblLead')}${num('cancel_cutoff_days','vndLblCutoff')}${num('priority','vndLblPriority').replace('<input ',`<input title="${esc(t('vndTiersSub'))}" `)}${num('sort','vndLblSort')}</div>
    <div class="vendor-lbl">${t('vndLblModes')}</div><div class="vendor-modes">${modes}</div>
    <div class="vendor-lbl">${t('vndBenefits')}</div><div class="ca-msg-sub">${t('vndBenefitsHint')}</div>
    <div class="vendor-bens">${ben||`<div class="ca-none">${t('vndNoBen')}</div>`}</div>
    <div class="ca-actions"><button type="button" class="btn-secondary btn-sm vendor-ben-add" data-on-click="${_on('_vendorTdBenAdd',id)}">${t('vndBenAdd')}</button><span class="ws-flex1"></span><span class="ws-err" id="${fid('err')}" role="alert">${esc(d._err||'')}</span><button type="button" class="btn-primary btn-sm vendor-tier-save" data-on-click="${_on('_vendorTierSave',id)}">${t('vndSaveTier')}</button></div>
  </div>`;
}
async function _vendorTierSave(id){
  const d=_vendorTd(id);if(!d||S._vendorW)return;
  ['max_per_month','horizon_days','min_lead_days','cancel_cutoff_days','priority','sort'].forEach(k=>{if(d[k]!=null)d[k]=_asciiDigits(d[k]);}); // Arabic-keyboard digits (2026-10-07)
  const n=(v,lo,hi)=>/^\d+$/.test(String(v).trim())&&+v>=lo&&+v<=hi,int=v=>/^-?\d+$/.test(String(v).trim());
  const mx=String(d.max_per_month==null?'':d.max_per_month).trim();
  const err=!String(d.name_en||'').trim()?'vndErrTierName':!d.modes.length?'vndErrModes'
    :(mx&&!n(mx,1,31))||!n(d.horizon_days,7,730)||!n(d.min_lead_days,0,90)||!n(d.cancel_cutoff_days,0,90)||!int(d.priority)||!int(d.sort)?'vndErrNum':'';
  d._err=err?t(err):'';
  const e=document.getElementById(`vendor-t-${id}-err`);if(e)e.textContent=d._err;
  if(err)return;
  const p={id,name_en:String(d.name_en).trim(),name_ar:String(d.name_ar||'').trim(),modes:Object.keys(VENDOR_MODE_KEY).filter(m=>d.modes.includes(m)),
    max_per_month:mx===''?'':+mx,horizon_days:+d.horizon_days,min_lead_days:+d.min_lead_days,cancel_cutoff_days:+d.cancel_cutoff_days,priority:+d.priority,
    benefits:d.benefits.map(b=>({en:String(b.en||'').trim(),ar:String(b.ar||'').trim()})).filter(b=>b.en||b.ar),active:!!d.active,sort:+d.sort};
  S._vendorW=true;
  let res;try{res=await sb.rpc('staff_vendor_tier_save',{p});}catch(x){res={error:x};}
  S._vendorW=false;
  if(res&&res.error&&/ADMIN_ONLY/.test(String(res.error.message||''))){toast(t('adminOnlyMsg'),'error');return;}
  if(_writeErr(res,'vendor tier save'))return;
  const x=_vendorTier(id);if(x)Object.assign(x,p,{max_per_month:mx===''?null:+mx});delete _vendor().td[id];
  const msg=_lgw(()=>t('vndTierSaved').replace('{0}',p.name_en));logAction(msg);toast(msg,'success');
  renderVendors();
}
// ── Feedback list ── newest breakfast first; the average and count are over what the filters show.
function _vendorFbBand(r,k){r=Number(r);return k==='low'?r<=2:k==='mid'?r===3:k==='high'?r>=4:true;}
function _vendorFbRows(){
  const W=_vendor(),q=String(W.fbq||'').trim().toLowerCase();
  let rows=(W.fb||[]).filter(f=>(W.fbv==='all'||String(f.venue_id)===String(W.fbv))&&_vendorFbBand(f.rating,W.fbr));
  if(q)rows=rows.filter(f=>{const v=_vendorVen(f.venue_id)||{};return _sxHit([v.name,v.name_ar,f.went_well,f.improve],q);});
  return rows.sort((a,b)=>a.day<b.day?1:a.day>b.day?-1:String(b.updated_at||'').localeCompare(String(a.updated_at||'')));
}
// Confirmed breakfasts with no feedback yet that the venue can still send it for (the day itself
// to 14 days after, as vendor_feedback_save allows); older ones will not come, so they are not waited on.
function _vendorFbWaiting(){const W=_vendor(),d=todayStr(),from=_vendorAdd(d,-14);return(W.bk||[]).filter(b=>b.status==='confirmed'&&b.day<=d&&b.day>=from&&!_vendorFbOf(b.id)&&!_vendorOff(b.day)).length;}
function _vendorFbListHtml(){
  const W=_vendor(),rows=_vendorFbRows(),wait=_vendorFbWaiting();
  const hint=wait?`<div class="vendor-fb-wait">${esc(t('vndFbWaiting').replace('{0}',wait))}</div>`:'';
  if(!rows.length)return hint+_emptyState(t((W.fb||[]).length?'vndFbNoMatch':'vndFbNone'));
  const avg=(rows.reduce((a,f)=>a+Number(f.rating||0),0)/rows.length).toFixed(1);
  return`<div class="vendor-fb-sum"><b class="vendor-fb-avg">${esc(t('vndFbAvg').replace('{0}',avg))}</b>${_vendorStars(avg,1)}<span class="amb-dim vendor-fb-n">${esc(t('vndFbCount').replace('{0}',rows.length))}</span></div>${hint}
    <div class="ca-list vendor-fbs">${rows.map(f=>_vendorFbBlock(f,1)).join('')}</div>`;
}
function _vendorFbBody(srch,pill){
  const W=_vendor();
  if(W.fbMissing)return _emptyState(t('vndFbMissing'),{cls:'vendor-fb-missing'});
  if(W.fbErr)return _loadErr(t('vndFbLoadErr'),_on('_on_renderVendors_1',_EV,_EL),{btnCls:'vendor-retry'});
  const vids=[...new Set(W.fb.map(f=>String(f.venue_id)))].map(id=>[id,_vendorVName(_vendorVen(id))||('#'+id)]).sort((a,b)=>a[1].localeCompare(b[1]));
  if(W.fbv!=='all'&&!vids.some(x=>x[0]===String(W.fbv)))W.fbv='all';
  const cnt=k=>W.fb.filter(f=>(W.fbv==='all'||String(f.venue_id)===String(W.fbv))&&_vendorFbBand(f.rating,k)).length;
  const sel=`<select aria-label="${esc(t('vndFbLblVen'))}" id="vendor-fb-ven" data-on-change="${_on('_vendorFilter','fbv',_P('value'))}"><option value="all">${esc(t('vndFbAllVen'))}</option>${vids.map(([id,n])=>`<option value="${esc(id)}"${String(W.fbv)===id?' selected':''}>${esc(n)}</option>`).join('')}</select>`;
  return`<div class="filter-bar"><div class="filter-row">${srch('vendorf','fbq',t('vndFbSearch'))}${_fField(esc(t('vndFbLblVen')),sel)}</div>
      <div class="filter-row vendor-fb-rf" role="group" aria-label="${esc(t('vndFbLblRating'))}"><span class="vendor-fb-rl">${t('vndFbLblRating')}</span>${[['all',t('filterAll')],['low','1-2'],['mid','3'],['high','4-5']].map(([k,l])=>pill('fbr',k,l,cnt(k))).join('')}</div></div>
    <div id="vendor-list">${_vendorFbListHtml()}</div>`;
}
// ── The page ──
function _vendorView(k){S.vendorView=k;renderVendors();_pushNav();}
function _vendorFilter(w,k){_vendor()[w]=k;renderVendors();}
function _vendorSearch(w,v){_vendor()[w]=v||'';_debRender('vendor',()=>renderVendors('list'));}
function _on_renderVendors_1(event,el){_vendor().err=false;_vendorLoad();renderVendors();}
function renderVendors(arg){
  if(arg==='reload'){_vendorLoad();return;}
  const el=document.getElementById('tab-vendors');if(!el)return;
  const W=_vendor(),view=_vendorV();
  if(arg==='list'&&W.bk){const l=document.getElementById('vendor-list');if(l){l.innerHTML=view==='venues'?_vendorVenListHtml():view==='feedback'?_vendorFbListHtml():_vendorReqListHtml();return;}}
  const head=`<h1 class="page-title">${t('vndTitle')}</h1>`; // the section's title above its card (2026-10-27)
  if(!W.bk){
    let body;
    if(W.missing)body=_emptyState(t('vndNotSetUp'),{cls:'vendor-not-set-up'});
    else if(W.err&&!W.busy)body=_loadErr(t('vndLoadErr'),_on('_on_renderVendors_1',_EV,_EL),{btnCls:'vendor-retry'});
    else{if(!W.busy)_vendorLoad();body=skeletonList();}
    el.innerHTML=`${head}<div class="form-section ws-mt0">${body}</div>`;
    return;
  }
  if(!W.busy&&Date.now()-(W.at||0)>60000)_vendorLoad();
  const nav=(k,key,n)=>`<button type="button" class="filter-pill${view===k?' active':''}" aria-pressed="${(view===k)?'true':'false'}" data-vendor-view="${k}" data-on-click="${_on('_vendorView',k)}">${t(key)}${n?` <span class="vendor-n">${n}</span>`:''}</button>`;
  const pill=(w,k,label,n)=>`<button type="button" class="filter-pill${W[w]===k?' active':''}" aria-pressed="${(W[w]===k)?'true':'false'}" data-vendor-f="${k}" data-on-click="${_on('_vendorFilter',w,k)}">${label}${_cnt(n)}</button>`;
  const srch=(key,w,ph)=>`<div class="${_srchCls(key,W[w])}" data-srch="${key}">${_artIcon('search',13)}<input id="${key}-q" class="search-input" aria-label="${esc(ph)}" placeholder="${esc(ph)}" value="${esc(W[w])}" data-on-input="${_on('_vendorSearch',w,_P('value'))}">${_srchBtn()}</div>`;
  let body;
  if(view==='requests'){
    const cnt=k=>(k==='all'?W.bk:k==='late'?W.bk.filter(b=>b.status==='cancelled'&&b.late_cancel):k==='count'?W.bk.filter(_vendorCntAsk):W.bk.filter(b=>b.status===k)).length;
    body=`<div class="filter-bar">${listToolbar({key:'vendorr',q:{v:W.rq,fn:_on('_vendorSearch','rq',_P('value')),ph:t('vndSearchVenue')},csv:_on('_vendorBkCsv'),pills:['pending','confirmed','declined','cancelled'].map(k=>pill('rf',k,t(VENDOR_BK_KEY[k]),cnt(k))).join('')+(W.rf==='count'||cnt('count')?pill('rf','count',t('vndCntF'),cnt('count')):'')+pill('rf','late',t('vndLateF'),cnt('late'))+pill('rf','all',t('filterAll'),cnt('all'))})}</div><div id="vendor-list">${_vendorReqListHtml()}</div>`;
  }else if(view==='venues'){
    const cnt=k=>(k==='all'?W.venues:W.venues.filter(v=>v.status===k)).length;
    body=`<div class="filter-bar">${listToolbar({key:'vendorv',q:{v:W.vq,fn:_on('_vendorSearch','vq',_P('value')),ph:t('vndSearchVenue')},csv:W.venues.length?_on('_vendorVenCsv'):'',pills:Object.keys(VENDOR_VS_KEY).map(k=>pill('vf',k,t(VENDOR_VS_KEY[k]),cnt(k))).join('')+pill('vf','all',t('filterAll'),cnt('all')),extra:`<span class="ws-flex1"></span><button type="button" class="btn-primary btn-sm vendor-add-ven" data-on-click="${_on('_vendorVenOpen',null)}">${t('vndAddVenue')}</button>`})}</div><div class="ca-list" id="vendor-list">${_vendorVenListHtml()}</div>`;
  }else if(view==='tiers'){
    body=!isAdmin()?_emptyState(t('adminOnlyMsg')):`${(W.tiers||[]).map(x=>_vendorTierCard(_vendorTd(x.id))).join('')||_emptyState(t('vndNone'))}`;
  }else if(view==='feedback')body=_vendorFbBody(srch,pill);
  else body=_vendorCalHtml();
  el.innerHTML=`${head}
    <div class="filter-row cmy-nav">${nav('calendar','vndVCal')}${nav('requests','vndVReq',_vendorBadgeN())}${nav('venues','vndVVen')}${nav('tiers','vndVTier')}${nav('feedback','vndVFb')}</div>
    <div class="form-section ws-mt0"><div class="vendor-body">${body}</div></div>`;
}

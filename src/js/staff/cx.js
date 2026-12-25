// Cases since a day (staff_care_cases), the week's Monday a case opened on, and the causes it counts under: the rider's
// and staff's one cause, each once (as staff_cx_numbers counts them).
function _cxCaseWk(c){return _cxMon(_ksaYmd(c.created_at));}
function _cxCaseCz(c){return[...new Set([...(Array.isArray(c.causes)?c.causes:[]),...(c.cause?[c.cause]:[])])];}
function _cxWkLabel(d){return shortDate(d)+' – '+shortDate(_cxAdd(d,6));}

// ── S06 Silent first-timers (the Care section's First-timers tab; its tab switch calls _sftRender(host)) ────────────────
// Accounts whose first finished ride was 3 to 10 days ago, with no rating on any ride and nothing booked since, who have
// not opened the app or the website since that ride (customer_seen, read through staff_last_seen as People reads it). A
// database without staff_last_seen leaves the rating and the booking to decide. Each row: a WhatsApp in the rider's
// language (care_ask, logged), and Save answer: a staff note on the account, and with Complaint ticked a care case
// (staff_care_open, source first_timer). An account with a note written since its ride reads Answered.
function _sftRows(){
  const now=Date.now(),L=S._lsMap,out=[];
  _ahByCust().forEach((list,cid)=>{
    const rides=list.filter(e=>e.status==='done'&&!_ncRide(e)).sort((a,b)=>_n6cRideKey(a).localeCompare(_n6cRideKey(b))),r=rides[0];if(!r)return; // bike rides only, as _n6cFtRows: the message asks about a first ride
    const k=_n6cRideKey(r),d=k.slice(0,10),days=Math.floor((now-Date.parse(d+'T12:00:00+03:00'))/864e5);if(days<3||days>10)return;
    if(list.some(e=>e.ratedAt||Number(e.ratingExp)>0)||list.some(e=>e.sessionId!==r.sessionId&&!['cancelled','removed'].includes(e.status)&&_n6cRideKey(e)>k))return;
    const sn=L&&L[cid]&&L[cid].seen;if(sn&&Date.parse(sn)>_rodeAt(r))return;
    out.push({cid,c:_custById(cid),e:r,days,ans:_scOf('customer',cid).some(x=>Date.parse(x.created_at)>_rodeAt(r))});
  });
  return out.sort((a,b)=>(a.ans-b.ans)||(a.days-b.days));
}
// The last-seen map: the one People holds while it is under ten minutes old, else People's own read (only what moved since)
// when its part is here, else one read of ours (pages of 1,000), kept as People keeps its own so it is not read again (sql03-7).
async function _sftSeen(){
  if(S._lsGone||S._sftSeenBusy||(S._lsMap&&S._lsAt&&Date.now()-S._lsAt<600000))return;
  // People's read repaints only People: the list here is painted again when its answer lands (bug hunt 2026-12-09, app71-4).
  const f=globalThis['_ls'+'Ensure'];if(typeof f==='function'){const was=S._lsMap;f();const w=()=>{if(S._lsBusy){setTimeout(w,1000);return;}if(!was||S._lsMap!==was)_sftPaint();};setTimeout(w,1000);return;}
  S._sftSeenBusy=true;S._sftSeenFail=false;const m={};let gone=false,fail=false,hi='';
  for(let i=0;i<500000;i+=1000){let r;try{r=await sb.rpc('staff_last_seen').range(i,i+999);}catch(e){r={error:e};}
    // Only a missing function is gone for the page (as _lsEnsure reads it); a failed read is tried again next time (app71-3).
    if(r.error){if(/PGRST202|Could not find/.test(String(r.error.code||'')+String(r.error.message||'')))gone=true;else fail=true;break;}(r.data||[]).forEach(x=>{if(x&&x.id){m[x.id]={seen:x.seen_at||null,via:x.via||'',signin:x.signin_at||null};[x.seen_at,x.signin_at].forEach(v=>{if(v&&(!hi||Date.parse(v)>Date.parse(hi)))hi=v;});}});if((r.data||[]).length<1000)break;}
  S._sftSeenBusy=false;if(gone)S._lsGone=true;else if(fail)S._sftSeenFail=true;else{S._lsMap=m;S._lsHi=hi;S._lsAt=Date.now();}_sftPaint();
}
function _sftLang(cid){const o=S._sftL&&S._sftL[cid];return o||_remLangOf({id:'',customerId:cid});}
function _sftLangSet(cid,v){(S._sftL=S._sftL||{})[cid]=v;_sftPaint();}
// The message as the admins wrote it in that language (Settings > Messages), else as built in.
function _sftAskDef(lang){return CX_ASK_MSG[lang]||CX_ASK_MSG.en;}
function _sftText(x,lang){const v={first_name:String((x.c&&x.c.name)||x.e.name||'').trim().split(/\s+/)[0]||''};return _bkFirst(_tplUse('care_ask',lang,v)??_tplFill(_sftAskDef(lang),v));}
const CX_ASK_MSG={
  en:'Hi {first_name}, this is MicroMobility. How was your first ride with us? Is there anything we should fix? Just reply here, we read every message.',
  ar:'مرحباً {first_name}، معك مايكروموبيليتي. كيف كانت جولتك الأولى معنا؟ هل هناك ما يجب أن نصلحه؟ يسعدنا ردّك هنا، ونقرأ كل رسالة.',
  fr:'Bonjour {first_name}, ici MicroMobility. Comment s’est passée votre première sortie avec nous ? Y a-t-il quelque chose à améliorer ? Répondez simplement ici, nous lisons chaque message.',
  es:'Hola {first_name}, somos MicroMobility. ¿Qué tal tu primer recorrido con nosotros? ¿Hay algo que debamos mejorar? Responde aquí, leemos cada mensaje.',
  pt:'Olá {first_name}, aqui é a MicroMobility. Como foi o seu primeiro passeio conosco? Há algo que devamos melhorar? Basta responder aqui, lemos todas as mensagens.',
  ur:'ہیلو {first_name}، یہ مائیکروموبیلٹی ہے۔ ہمارے ساتھ آپ کی پہلی رائیڈ کیسی رہی؟ کیا کچھ ایسا ہے جو ہمیں ٹھیک کرنا چاہیے؟ بس یہیں جواب دیں، ہم ہر پیغام پڑھتے ہیں۔',
  hi:'नमस्ते {first_name}, यह माइक्रोमोबिलिटी है। हमारे साथ आपकी पहली राइड कैसी रही? क्या कुछ ऐसा है जो हमें ठीक करना चाहिए? बस यहीं जवाब दें, हम हर संदेश पढ़ते हैं।',
  tl:'Hi {first_name}, ito ang MicroMobility. Kumusta ang una mong ride kasama namin? May dapat ba kaming ayusin? Mag-reply lang dito, binabasa namin ang bawat mensahe.',
  ne:'नमस्ते {first_name}, यो माइक्रोमोबिलिटी हो। हामीसँगको तपाईंको पहिलो राइड कस्तो रह्यो? हामीले सुधार्नुपर्ने केही छ? यहीँ जवाफ दिनुहोस्, हामी हरेक सन्देश पढ्छौँ।',
  bn:'নমস্কার {first_name}, আমরা মাইক্রোমোবিলিটি থেকে বলছি। আমাদের সঙ্গে আপনার প্রথম রাইড কেমন ছিল? এমন কিছু কি আছে যা আমাদের ঠিক করা উচিত? এখানেই উত্তর দিন, আমরা প্রতিটি বার্তা পড়ি।',
  ms:'Hai {first_name}, ini MicroMobility. Bagaimana kayuhan pertama anda bersama kami? Adakah apa-apa yang patut kami perbaiki? Balas sahaja di sini, kami membaca setiap mesej.',
};
function _sftRender(host){
  if(host)S._sftHost=host;
  S._sftT0=Date.now();_sftSeen();_scEnsure();_tplLoad().then(()=>{if(S._sftHost)_sftPaint();},()=>{});
  _sftPaint();
}
function _sftPaint(){
  const h=S._sftHost;if(!h||!h.isConnected)return;
  if(!S._lsMap&&!S._lsGone&&!S._sftSeenFail&&Date.now()-(S._sftT0||0)<8000){h.innerHTML=skeletonList();clearTimeout(S._sftTm);S._sftTm=setTimeout(_sftPaint,800);return;} // the last-seen read, for up to 8 s
  const rows=_sftRows(),ed=_editOk('care');
  const lopts=l=>LANGS_ST.map(x=>`<option value="${esc(x.code)}"${x.code===l?' selected':''}>${esc(x.label||x.code)}</option>`).join('');
  const li=x=>{const ph=(x.c&&_waNum(x.c))||x.e.phone||'',wa=_waDigits(ph),s=_sessGet(x.e.sessionId),nm=(x.c&&x.c.name)||x.e.name||'',l=_sftLang(x.cid);
    return`<li class="n6c-ft-row sft-row" data-cid="${esc(x.cid)}"><div class="n6c-ft-who"><b><bdi>${esc(nm)}</bdi></b>${x.ans?` <span class="sft-ans">${esc(t('sftAnswered'))}</span>`:''}
      <div class="am-meta">${esc((s?_evName(s)+' · ':'')+shortDate(_n6cRideKey(x.e).slice(0,10))+' · '+t('n6cFtDays').replace('{0}',String(x.days)))}</div>
      ${ph?`<div class="am-meta"><bdi dir="ltr">${_pii('phone',fmtPhone(ph),x.cid,x.e.id)}</bdi></div>`:''}</div>
      <div class="n6c-ft-acts"><select class="filter-select sft-lang" aria-label="${esc(t('remLangLbl').replace('{0}',nm))}" data-on-change="${_on('_sftLangSet',x.cid,_P('value'))}">${lopts(l)}</select>
      ${wa?`<a class="btn-sm btn-green" data-wa-t="care_ask" data-wa-c="${esc(x.cid)}" href="https://wa.me/${esc(wa)}?text=${encodeURIComponent(_sftText(x,l))}" target="_blank" rel="noopener">${_artIcon('whatsapp',13)} WhatsApp</a>`:''}
      ${ed?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_sftAnsOpen',x.cid,x.e.id)}">${esc(t('sftSave'))}</button>`:''}</div></li>`;};
  h.innerHTML=`<div class="sft"><h2 class="form-title">${esc(t('sftTitle'))} <span class="num">${rows.length}</span></h2>${rows.length?`<ul class="n6c-ft-list">${rows.map(li).join('')}</ul>`:_emptyState(esc(t('sftNone')))}</div>`;
}
function _sftAnsOpen(cid,bid){
  const m=document.getElementById('confirm-modal'),c=_custById(cid);if(!m)return;
  S._sftNoteDone=null;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_confirmDialog_1",_EV,_EL)}"><div class="confirm-box sft-dlg" role="dialog" aria-modal="true" aria-labelledby="sft-a-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="sft-a-t">${esc(t('sftSave'))} · <bdi>${esc((c&&c.name)||'')}</bdi></div>
      <button type="button" data-on-click="${_on("closeConfirm")}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close">&times;</button></div>
    <div class="chrome-dbody"><label class="rpt-fld" for="sft-a">${esc(t('sftAnswer'))}</label><textarea id="sft-a" class="rpt-w100" rows="4" maxlength="2000"></textarea>
      <label class="sft-cmp"><input type="checkbox" id="sft-c"> ${esc(t('sftComplaint'))}</label></div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on("closeConfirm")}">${esc(t('cancelBtn'))}</button><button type="button" class="btn-primary" id="sft-go" data-on-click="${_on('_sftAnsSave',cid,bid)}">${esc(t('saveBtn'))}</button></div>
  </div></div>`;
  setTimeout(()=>{const a=document.getElementById('sft-a');if(a)a.focus();},30);
}
async function _sftAnsSave(cid,bid){
  const a=document.getElementById('sft-a'),body=String(a?a.value:'').trim().slice(0,2000),cmp=!!(document.getElementById('sft-c')||{}).checked;
  if(!body||S._sftBusy){if(a)a.focus();return;}
  S._sftBusy=true;const go=document.getElementById('sft-go');if(go)go.disabled=true;
  // The note is written once: a retry after the care case failed to open tries the case only (review 2026-12-22).
  const nk=cid+'|'+body;let bad=false;
  if(S._sftNoteDone!==nk){const res=await _scWrite('customer',cid,body,null);bad=_writeErr(res,'first-timer answer');if(!bad){_scTake('customer',cid,body,res);S._sftNoteDone=nk;}}
  if(!bad&&cmp){let r;try{r=await sb.rpc('staff_care_open',{p_customer:String(cid),p_entry:String(bid||''),p_source:'first_timer',p_note:body});}catch(e){r={error:e};}bad=_writeErr(r,'care open');}
  S._sftBusy=false;
  if(bad){if(go)go.disabled=false;return;}
  closeConfirm();
  toast(t(cmp?'sftSavedCase':'sftSaved'),'success');_sftPaint();
}

// ── S07 The night report card (Sessions' detail and the close-out's summary: a host [data-nrc=<session id>] each, filled
// by _nrcMount) ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// From the bookings this device holds: the share of 9 and 10 (the headline score), the low scores (the lower of service
// and bike, as a care case opens, at care_low or under) and the causes riders ticked, no-shows, the median minutes from
// check-in to the bike handed over, and the bike types that ran out (closed on the night, or every bike of a type out at
// once). A night whose low share or no-show share is over twice the median of the kind's last eight nights (two or more of
// them, three nights to compare at least) is far from normal: red, and a bell line for admins for three days.
function _nrcOf(s){
  const r=_qBySession().get(s.id)||[],lo=_cxLow(),held=r.filter(e=>['done','active','noshow'].includes(e.status));
  const rt=held.filter(e=>Number(e.ratingExp)>0),low=rt.filter(e=>{const v=_rgLowest(e);return v>0&&v<=lo;}),ns=held.filter(e=>e.status==='noshow').length,cz={};
  low.forEach(e=>{const d=e.ratingDetail;(d&&Array.isArray(d.causes)?d.causes:[]).forEach(k=>{cz[k]=(cz[k]||0)+1;});});
  const mins=held.filter(e=>e.handedAt&&e.checkedInAt).map(e=>(Date.parse(e.handedAt)-Date.parse(e.checkedInAt))/6e4).filter(x=>x>=0&&x<600);
  const out=new Set(_typesClosed(s)),fl={},ev=[];
  (S.bikes||[]).forEach(b=>{if(b&&b.type&&!_bkOut(b)){const k=_bkSlotType(b);fl[k]=(fl[k]||0)+1;}});
  // A rider counts under the fleet type their bike holds a place of: the assigned bike's (a Gravel one under its counts_as), else
  // the booked type, Road Carbon as the Road bike it is ridden on (review 2026-12-22).
  held.forEach(e=>{const ab=getAssignedBikes(e)[0],rt0=resolvedType(e),ty=ab&&ab.type&&ab.type!=='Any'?_bkSlotType(ab):(PREMIUM_TIERS[rt0]||rt0),a=Date.parse(e.checkedInAt||'');if(!fl[ty]||_isOwnBike(e)||!isFinite(a))return;ev.push([a,1,ty],[Date.parse(e.checkedOutAt||'')||a+864e5,-1,ty]);});
  const on={};ev.sort((x,y)=>x[0]-y[0]||x[1]-y[1]).forEach(([,d,ty])=>{on[ty]=(on[ty]||0)+d;if(on[ty]>=fl[ty])out.add(ty);});
  const c=_cxMed(mins);
  return{n:held.length,rated:rt.length,top:rt.length?Math.round(rt.filter(e=>Number(e.ratingExp)>=9).length/rt.length*100):null,low:low.length,lowSh:rt.length?low.length/rt.length:0,ns,nsSh:held.length?ns/held.length:0,cz,coll:c==null?null:Math.round(c),out:[...out]};
}
function _cxMed(a){a=a.slice().sort((x,y)=>x-y);const m=a.length>>1;return a.length?(a.length%2?a[m]:(a[m-1]+a[m])/2):null;}
function _nrcDay(s){return String(s.session_date||s.id).slice(0,10);}
function _nrcFar(s,me){
  const k=_rideKind(s),d=_nrcDay(s);
  const prev=allSessions().filter(x=>x&&x.id!==s.id&&x.status!=='deleted'&&_rideKind(x)===k&&_nrcDay(x)<d).sort((a,b)=>_nrcDay(b).localeCompare(_nrcDay(a))).slice(0,12).map(_nrcOf).filter(x=>x.n).slice(0,8);
  if(prev.length<3)return{low:false,ns:false};
  // A floor under twice the median (review 2026-12-22): most nights have no low score, and a median of 0 flagged any night with two.
  return{low:me.low>=2&&me.lowSh>Math.max(2*_cxMed(prev.map(x=>x.lowSh)),0.10),ns:me.ns>=2&&me.nsSh>Math.max(2*_cxMed(prev.map(x=>x.nsSh)),0.15)};
}
function _nrcShown(s){const r=_qBySession().get(s.id)||[];return _nrcDay(s)<=todayStr()&&r.some(e=>e.status==='done'||e.status==='noshow');}
function _nrcCard(s){
  if(!s||!_nrcShown(s))return'';
  const m=_nrcOf(s),f=_nrcFar(s,m),bad=f.low||f.ns,cz=Object.keys(m.cz).sort((a,b)=>m.cz[b]-m.cz[a]);
  const tile=(v,k,red)=>`<div class="nrc-t${red?' nrc-red':''}"><b class="num">${esc(String(v))}</b><span>${esc(k)}</span></div>`;
  return`<div class="nrc${bad?' nrc-bad':''}" role="group" aria-label="${esc(t('nrcTitle'))}"><div class="nrc-h">${_artIcon(bad?'warn':'star',12)} <b>${esc(t('nrcTitle'))}</b>${bad?` · <span class="nrc-flag">${esc(t('nrcOff'))}</span>`:''}</div>
    <div class="nrc-g">${tile(m.top==null?'—':m.top+'%',t('nrcTop')+' · '+t('nrcRated').replace('{0}',String(m.rated)))}${tile(m.low,t('nrcLow').replace('{0}',String(_cxLow())),f.low)}${tile(m.ns,t('ssCNoshow'),f.ns)}${m.coll==null?'':tile(t('nrcMin').replace('{0}',String(m.coll)),t('nrcColl'))}</div>
    ${cz.length?`<div class="nrc-l"><b>${esc(t('nrcCauses'))}:</b> ${cz.map(k=>esc(_cxCauseL(k))+' <span class="num">'+m.cz[k]+'</span>').join(' · ')}</div>`:''}
    ${m.out.length?`<div class="nrc-l"><b>${esc(t('nrcOut'))}:</b> ${m.out.map(x=>esc(typeLabel(x))).join(' · ')}</div>`:''}</div>`;
}
function _nrcMount(){document.querySelectorAll('[data-nrc]').forEach(h=>{h.innerHTML=_nrcCard(_sessGet(h.getAttribute('data-nrc')));});}
function _nrcBell(add,L){
  if(!isAdmin()||!_deskTabOk('sessions'))return;
  const td=todayStr(),from=_cxAdd(td,-3);
  add('nrc',allSessions().filter(s=>s&&s.status!=='deleted'&&_nrcDay(s)>=from&&_nrcShown(s)).filter(s=>{const f=_nrcFar(s,_nrcOf(s));return f.low||f.ns;})
    .map(s=>({id:'nrc:'+s.id,txt:t('ntiNrc').replace('{0}',_evName(s)+' '+shortDate(_nrcDay(s))),at:_nrcDay(s)+'T23:59:59+03:00',go:['_n6rBellGo',s.id]})),'ntNrc','red',['setStaffTab','sessions'],L.queue);
}

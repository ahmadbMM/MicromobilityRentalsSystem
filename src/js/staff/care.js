// ── Care: low ratings become cases (the user, 2026-12-03: the customer experience study's S01-S12; migration 20261203160000) ──
// /care, in Today after Safety feedback (the part staff-parts/care.js; the database's own section 'care', with admin,
// manager and owner). A rating whose lowest score is at or under Settings' care_low (6) opens a case on the server, as do the
// website's feedback form (micromobility.sa/feedback, its QR on the QR tab), a first-timer's answer and staff by hand.
// The list: New / Contacted / Resolved / All, overdue first (24 hours, Q03) and red; Filters behind the button. A case opens
// in the centred pop-up: what they wrote, the ride and its scores, the rider's earlier cases, Call (1 to 4, or a manager's
// call when the previous rated ride was low too) and WhatsApp (5 and 6), both always there, the recovery message
// (care_sorry, 11 languages, logged as a WhatsApp and marking the case Contacted), the cause (S10), the owner, a note, what
// was promised (shown at check-in), the reply the rider reads in Updates (A04) and Make it right: Hold a bike, Half price,
// Free (managers and admins, Q05), each on a second tap, each logged for the owner (Q06). Tabs: Cases, First-timers and
// Weekly review (drawn by _sftRender and _cxReviewRender, the Care lists build), Feedback QR, Settings (admins).
const CR_CAUSES=['bike_fault','size','not_booked','seat','waiting','staff','other'];
const CR_CAUSE={bike_fault:'crCBike',size:'crCSize',not_booked:'crCBooked',seat:'crCSeat',waiting:'crCWait',staff:'crCStaff',other:'crCOther'};
const CR_ST={new:'crStNew',contacted:'crStContacted',resolved:'crStResolved'};
const CR_SRC={rating:'crSrcRating',feedback:'crSrcFeedback',first_timer:'crSrcFt',manual:'crSrcManual'};
const CR_FEEDBACK_URL='https://micromobility.sa/feedback';
// The recovery message's built-in words (care_sorry), one set a language; admins may write their own on Settings > Messages.
const CR_MSG={
  en:{hi:'Hi {first_name},',thanks:'Thank you for telling us how your ride went. You wrote: “{quote}”',sorry:'We are sorry it was not what it should have been.',sign:'{staff}, MicroMobility',hold:'We will keep a {0} ready for you on your next ride.',half:'Your next ride is half price with the code {0}.',free:'Your next ride is on us with the code {0}.',bike:'bike'},
  ar:{hi:'مرحباً {first_name}،',thanks:'شكراً لإخبارنا كيف كانت جولتك. من كلماتك: «{quote}»',sorry:'نعتذر لأنها لم تكن كما ينبغي.',sign:'{staff}، مايكروموبيليتي',hold:'سنجهّز لك {0} في جولتك القادمة.',half:'جولتك القادمة بنصف السعر مع الرمز {0}.',free:'جولتك القادمة على حسابنا مع الرمز {0}.',bike:'دراجة'},
  fr:{hi:'Bonjour {first_name},',thanks:'Merci de nous avoir dit comment s’est passée votre sortie. Vous avez écrit : « {quote} »',sorry:'Nous sommes désolés qu’elle n’ait pas été à la hauteur.',sign:'{staff}, MicroMobility',hold:'Nous vous garderons un {0} pour votre prochaine sortie.',half:'Votre prochaine sortie est à moitié prix avec le code {0}.',free:'Votre prochaine sortie est offerte avec le code {0}.',bike:'vélo'},
  es:{hi:'Hola, {first_name}:',thanks:'Gracias por contarnos cómo fue tu salida. Escribiste: «{quote}»',sorry:'Sentimos que no fuera como debía.',sign:'{staff}, MicroMobility',hold:'Te tendremos lista una {0} en tu próxima salida.',half:'Tu próxima salida es a mitad de precio con el código {0}.',free:'Tu próxima salida corre de nuestra cuenta con el código {0}.',bike:'bicicleta'},
  pt:{hi:'Olá, {first_name}!',thanks:'Obrigado por nos contar como foi o seu passeio. Você escreveu: “{quote}”',sorry:'Sentimos muito que não tenha sido como deveria.',sign:'{staff}, MicroMobility',hold:'Vamos deixar uma {0} pronta para você no próximo passeio.',half:'Seu próximo passeio sai pela metade do preço com o código {0}.',free:'Seu próximo passeio é por nossa conta com o código {0}.',bike:'bicicleta'},
  ur:{hi:'ہیلو {first_name}،',thanks:'ہمیں اپنی سواری کے بارے میں بتانے کا شکریہ۔ آپ نے لکھا: “{quote}”',sorry:'ہمیں افسوس ہے کہ یہ ویسی نہیں رہی جیسی ہونی چاہیے تھی۔',sign:'{staff}، MicroMobility',hold:'آپ کی اگلی سواری کے لیے ہم ایک {0} تیار رکھیں گے۔',half:'کوڈ {0} کے ساتھ آپ کی اگلی سواری آدھی قیمت پر ہے۔',free:'کوڈ {0} کے ساتھ آپ کی اگلی سواری ہماری طرف سے مفت ہے۔',bike:'بائیک'},
  hi:{hi:'नमस्ते {first_name},',thanks:'हमें अपनी राइड के बारे में बताने के लिए धन्यवाद। आपने लिखा: “{quote}”',sorry:'हमें खेद है कि यह वैसी नहीं रही जैसी होनी चाहिए थी।',sign:'{staff}, MicroMobility',hold:'आपकी अगली राइड के लिए हम एक {0} तैयार रखेंगे।',half:'कोड {0} के साथ आपकी अगली राइड आधी कीमत पर है।',free:'कोड {0} के साथ आपकी अगली राइड हमारी ओर से मुफ़्त है।',bike:'बाइक'},
  tl:{hi:'Hi {first_name},',thanks:'Salamat sa pagsabi sa amin kung kumusta ang ride mo. Isinulat mo: “{quote}”',sorry:'Paumanhin at hindi ito naging gaya ng nararapat.',sign:'{staff}, MicroMobility',hold:'Magtatabi kami ng {0} para sa iyo sa susunod mong ride.',half:'Kalahating presyo ang susunod mong ride gamit ang code na {0}.',free:'Libre namin ang susunod mong ride gamit ang code na {0}.',bike:'bike'},
  ne:{hi:'नमस्ते {first_name},',thanks:'तपाईंको राइड कस्तो रह्यो भनेर बताउनुभएकोमा धन्यवाद। तपाईंले लेख्नुभयो: “{quote}”',sorry:'यो जस्तो हुनुपर्थ्यो त्यस्तो नभएकोमा हामी माफी चाहन्छौं।',sign:'{staff}, MicroMobility',hold:'तपाईंको अर्को राइडका लागि हामी एउटा {0} तयार राख्नेछौं।',half:'कोड {0} सँग तपाईंको अर्को राइड आधा मूल्यमा छ।',free:'कोड {0} सँग तपाईंको अर्को राइड हाम्रो तर्फबाट निःशुल्क छ।',bike:'बाइक'},
  bn:{hi:'হ্যালো {first_name},',thanks:'আপনার রাইড কেমন ছিল জানানোর জন্য ধন্যবাদ। আপনি লিখেছেন: “{quote}”',sorry:'আমরা দুঃখিত যে এটি যেমন হওয়া উচিত ছিল তেমন হয়নি।',sign:'{staff}, MicroMobility',hold:'আপনার পরের রাইডের জন্য আমরা একটি {0} তৈরি রাখব।',half:'কোড {0} দিয়ে আপনার পরের রাইড অর্ধেক দামে।',free:'কোড {0} দিয়ে আপনার পরের রাইড আমাদের পক্ষ থেকে বিনামূল্যে।',bike:'বাইক'},
  ms:{hi:'Hai {first_name},',thanks:'Terima kasih kerana memberitahu kami tentang tunggangan anda. Anda menulis: “{quote}”',sorry:'Kami mohon maaf kerana ia tidak seperti yang sepatutnya.',sign:'{staff}, MicroMobility',hold:'Kami akan menyediakan {0} untuk anda pada tunggangan seterusnya.',half:'Tunggangan anda seterusnya separuh harga dengan kod {0}.',free:'Tunggangan anda seterusnya percuma daripada kami dengan kod {0}.',bike:'basikal'},
};
function _crDefault(id,lang){
  const m=CR_MSG[lang]||CR_MSG.en;
  return id==='care_sorry'?[m.hi,'',m.thanks,'',m.sorry,'{done}','',m.sign].join('\n'):'';
}
function _crV(){return S._crV||(S._crV={f:'new',q:'',cause:'',source:'',owner:'',kind:'',esc:'',unclear:'',from:'',to:'',n:40});}
async function _crLoad(force){
  if(!sb||S._crBusy||(!force&&S._crAt&&Date.now()-S._crAt<6e4))return;
  S._crBusy=true;S._crAt=Date.now();
  let r;try{r=await sb.rpc('staff_care_cases',{p_status:null,p_since:null});}catch(e){r={error:e};}
  S._crBusy=false;
  const was=S._crSig;
  if(r&&!r.error&&Array.isArray(r.data)){S._cr=r.data;S._crErr=false;S._crGone=false;_crRowsSet(r.data);}
  else if(r&&r.error&&_rpcAbsent(r.error))S._crGone=true;
  else S._crErr=true;
  S._crSig=JSON.stringify([S._cr||null,!!S._crErr,!!S._crGone]);
  _crRailSync();
  if(force||S._crSig!==was){_crPaint();_crPopPaint();}
}
function _crPaint(){if(S.view==='staff'&&S.staffTab==='care')renderCare();}
function _crGet(id){return(S._cr||S._crRows||[]).find(x=>String(x.id)===String(id))||null;}
// Into both lists, each kept as it is but for the row: the section's (S._cr, read when Care was opened) never replaces the
// one the rail and the bell count (S._crRows, read by every poll), which is the newer (full review 2026-12-25, app-06#2).
function _crPut(row){if(!row||row.id==null)return;const is=x=>String(x.id)===String(row.id),put=L=>L.some(is)?L.map(x=>is(x)?row:x):[row,...L];S._cr=put(S._cr||[]);_crRowsSet(put(S._crRows||S._cr));_crCount(true,true);} // the row is here and counted: only the roster's marks are read again (full review 2026-12-22)
function _crName(x){return x.rider_name||x.contact_name||'—';}
function _crCausesOf(x){const c=(x.causes||[]).slice();if(x.cause&&!c.includes(x.cause))c.push(x.cause);return c;}
function _crDay(x){return x.created_at?_ksaYmd(Date.parse(x.created_at)):'';}
function _crKindName(k){return k?_evKindName(k):'';}
function _crRide(x){return[x.session_date?shortDate(String(x.session_date).slice(0,10)):'',_crKindName(x.ride_kind),[x.bike_type,x.bike_size].filter(v=>v&&v!=='Any').join(' ')].filter(Boolean).join(' · ');}
function _crHours(ms){const h=Math.round(Math.abs(ms)/36e5);return h<1?'<1':String(h);}
function _crDue(x){
  if(x.status!=='new')return esc(t(CR_ST[x.status]||'crStNew'));
  const d=Date.parse(x.due_at)-Date.now();
  return d<0?`<span class="cr-due-late">${esc(t('crOverdue').replace('{0}',_crHours(d)))}</span>`:esc(t('crDueIn').replace('{0}',_crHours(d)));
}
function _crSet(k,v){const W=_crV();W[k]=String(v||'');W.n=40;renderCare();}
function _crQ(v){const W=_crV();W.q=String(v||'');W.n=40;const h=document.getElementById('cr-list');if(h)h.innerHTML=_crListHtml();else renderCare();}
function _crMore(){_crV().n+=40;renderCare();}
// Arrow keys, Home and End in a tab list (accessibility-6): the next tab opens, and the keyboard stays on it through the redraw.
function _tabKey(ev,el){
  const L=[...el.closest('[role="tablist"]').querySelectorAll('[role="tab"]')],i=L.indexOf(el),k=ev.key;
  const d=k==='ArrowRight'?1:k==='ArrowLeft'?-1:0,n=k==='Home'?0:k==='End'?L.length-1:d?(i+(_isRtl()?-d:d)+L.length)%L.length:-1;
  if(n<0||ev.ctrlKey||ev.metaKey||ev.altKey)return;
  ev.preventDefault();if(n!==i)L[n].click();
}
function _tabFocus(id){const b=document.getElementById(id);if(b)try{b.focus({preventScroll:true});}catch(_){}}
function _tabAttrs(id,panel,on){return`id="${id}" aria-selected="${!!on}" aria-controls="${panel}" tabindex="${on?0:-1}" data-on-keydown="${_on('_tabKey',_EV,_EL)}"`;}
function _crTabGo(k){S._crTab=k;renderCare();_tabFocus('cr-tab-'+k);}
function _crShown(){
  const W=_crV(),ws=W.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return(S._cr||[]).filter(x=>(W.f==='all'||x.status===W.f)&&(!W.cause||_crCausesOf(x).includes(W.cause))&&(!W.source||x.source===W.source)
    &&(!W.owner||(W.owner==='none'?!x.owner_id:String(x.owner_id)===W.owner))&&(!W.kind||x.ride_kind===W.kind)
    &&(!W.esc||x.escalated)&&(!W.unclear||x.unclear)&&(!W.from||_crDay(x)>=W.from)&&(!W.to||_crDay(x)<=W.to)
    &&(!ws.length||(h=>_sxHit(h,ws))([_crName(x),x.phone,x.rider_text,x.note,x.promise,x.reply].filter(Boolean).join(' ').toLowerCase())))
    .sort((a,b)=>(_crLateOf(b)-_crLateOf(a))||String(b.created_at).localeCompare(String(a.created_at)));
}
function _crRow(x){
  const late=_crLateOf(x),c=_crCausesOf(x),lo=x.score!=null&&x.score<=4;
  const tags=(x.escalated?_pill('danger',esc(t('crMgrCall')),'cr-tag'):'')+(x.unclear?_pill('muted',esc(t('crUnclear')),'cr-tag'):'')
    +(x.source&&x.source!=='rating'?_pill('info',esc(t(CR_SRC[x.source]||x.source)),'cr-tag'):'')+(x.remedy?_pill('success',esc(t(CR_REMEDY[x.remedy])),'cr-tag'):'');
  return`<button type="button" class="cr-row cr-st-${esc(x.status)}${late?' cr-late':''}" data-crid="${esc(String(x.id))}" data-on-click="${_on('_crOpen',x.id)}">
    <span class="cr-sc${lo?' cr-lo':''}" aria-label="${esc(t('crScoreOf').replace('{0}',x.score??'-'))}"><b class="num">${esc(String(x.score??'-'))}</b><small>/10</small></span>
    <span class="cr-main"><span class="cr-nm"><bdi>${esc(_crName(x))}</bdi></span>${tags}
      <span class="am-meta cr-ride">${esc(_crRide(x)||fmtStamp(x.created_at))}</span>
      ${c.length?`<span class="cr-causes">${c.map(k=>`<span>${esc(t(CR_CAUSE[k]||k))}</span>`).join('')}</span>`:''}</span>
    <span class="cr-side"><span class="cr-own">${esc(x.owner_name||t('crNoOwner'))}</span><span class="cr-due">${_crDue(x)}</span></span></button>`;
}
// The cases shown, as the search and the filters leave them (design-staff-10); the lists below the same.
function _crCsv(){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const L=_crShown();if(!L.length)return;
  _downloadCsv('care_cases.csv',[[t('colDate'),t('colStatus'),t('nameLabel'),t('wsLblPhone'),t('crSrcRating'),t('crCause'),t('crKind'),t('crSource'),t('crOwner'),t('crMgrCall'),t('wsLblNotes'),t('crNote'),t('crPromise'),t('crReply')],
    ...L.map(x=>[fmtStamp(x.created_at),t(CR_ST[x.status]||'crStNew'),_crName(x),x.phone,x.score==null?'':x.score+'/10',_crCausesOf(x).map(k=>t(CR_CAUSE[k]||k)).join('; '),_crRide(x),t(CR_SRC[x.source]||'crSrcRating'),x.owner_name||'',x.escalated?t('repYes'):'',x.rider_text,x.note,x.promise,x.reply])],t('crTitle'));
}
function _crListHtml(){
  const W=_crV(),L=_crShown(),filt=!!(W.q.trim()||W.cause||W.source||W.owner||W.kind||W.esc||W.unclear||W.from||W.to);
  if(!L.length)return _emptyState(esc(t(filt?'crNoMatch':W.f==='new'?'crNoneNew':'crNone')),{icon:'heart'});
  return`<div class="cr-list-in">${L.slice(0,W.n).map(_crRow).join('')}</div>
    ${_nOfM(Math.min(W.n,L.length),L.length,_on('_crMore'),40,'cr-more')}`;
}
function _crCasesHtml(){
  const D=S._cr,W=_crV();
  if(S._crGone)return _emptyState(esc(t('crNoDb')));
  if(!D)return S._crErr?_loadErr(t('errConnection'),_on('_crLoad',true)):skeletonList();
  const n=k=>k==='all'?D.length:D.filter(x=>x.status===k).length;
  const pill=(k,l)=>`<button type="button" class="filter-pill${W.f===k?' active':''}" aria-pressed="${W.f===k}" data-on-click="${_on('_crSet','f',k)}">${esc(l)}${_cnt(n(k))}</button>`;
  const opt=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`;
  const sel=(k,label,opts)=>_fField(esc(label),`<select aria-label="${esc(label)}" data-on-change="${_on('_crSet',k,_P('value'))}">${opts}</select>`);
  const day=(k,label)=>_fField(esc(label),`<input type="date" aria-label="${esc(label)}" value="${esc(W[k])}" data-on-change="${_on('_crSet',k,_P('value'))}">`);
  const owners=[...new Map(D.filter(x=>x.owner_id).map(x=>[String(x.owner_id),x.owner_name||'—'])).entries()];
  const kinds=[...new Set(D.map(x=>x.ride_kind).filter(Boolean))];
  const main=sel('cause',t('crCause'),opt('',t('filterAll'),!W.cause)+CR_CAUSES.map(k=>opt(k,t(CR_CAUSE[k]),W.cause===k)).join(''))
    +sel('owner',t('crOwner'),opt('',t('filterAll'),!W.owner)+opt('none',t('crNoOwner'),W.owner==='none')+owners.map(([id,nm])=>opt(id,nm,W.owner===id)).join(''))
    +sel('kind',t('crKind'),opt('',t('filterAll'),!W.kind)+kinds.map(k=>opt(k,_crKindName(k),W.kind===k)).join(''));
  const adv=sel('source',t('crSource'),opt('',t('filterAll'),!W.source)+Object.keys(CR_SRC).map(k=>opt(k,t(CR_SRC[k]),W.source===k)).join(''))
    +sel('esc',t('crMgrCall'),opt('',t('filterAll'),!W.esc)+opt('1',t('crOnly'),!!W.esc))
    +sel('unclear',t('crUnclear'),opt('',t('filterAll'),!W.unclear)+opt('1',t('crOnly'),!!W.unclear))
    +day('from',t('sfsFrom'))+day('to',t('sfsTo'));
  return`<div class="filter-bar">${listToolbar({key:'cr',q:{v:W.q,fn:_on('_crQ',_P('value')),ph:t('crSearch')},
      pills:pill('new',t('crStNew'))+pill('contacted',t('crStContacted'))+pill('resolved',t('crStResolved'))+pill('all',t('filterAll')),
      f:[main,adv,[..._fS(_crV,'cause owner kind'),..._fS(_crV,'source esc unclear from to',true)],renderCare],csv:_crShown().length?_on('_crCsv'):''})}</div>
    <div id="cr-list">${_crListHtml()}</div>`;
}
// ── the case, in the centred pop-up ──
function _crLang(x){const l=S._crLangPick&&S._crLangPick[x.id]||x.lang_pref;return CR_MSG[l]?l:(S.lang==='ar'?'ar':'en');}
function _crLangSet(id,v){(S._crLangPick=S._crLangPick||{})[id]=v;_crPopPaint();}
function _crDone(x,lang){
  const m=CR_MSG[lang]||CR_MSG.en;
  if(x.remedy==='hold')return m.hold.replace('{0}',[x.bike_type,x.bike_size].filter(v=>v&&v!=='Any').join(' ')||m.bike);
  if((x.remedy==='half'||x.remedy==='free')&&x.remedy_code)return m[x.remedy].replace('{0}',x.remedy_code);
  return x.promise||'';
}
function _crSorryText(x){
  const lang=_crLang(x),q=String(x.rider_text||'').replace(/\s+/g,' ').trim(),quote=q.length>140?q.slice(0,139).trim()+'…':q;
  const me=String(_opName()||x.owner_name||'').trim().split(/\s+/)[0]||'MicroMobility';
  const vars={first_name:String(_crName(x)).trim().split(/\s+/)[0]||'',quote,done:_crDone(x,lang),staff:me};
  const o=_tplUse('care_sorry',lang,vars);
  return o!=null?o:_tplFill(_crDefault('care_sorry',lang),vars);
}
function _crOpen(id){S._crPop=id;S._crArm=null;_crOwnersLoad();_crPopPaint(true);}
function _crClose(){S._crPop=null;closeConfirm();}
function _crPopPaint(first){
  const id=S._crPop,x=id!=null&&_crGet(id),m=document.getElementById('confirm-modal');if(!x||!m)return;
  if(!first&&m.style.display!=='block')return;
  const ro=!_editOk('care'),mgr=S.staffRole==='admin'||S.staffRole==='manager',sid=esc(String(x.id));
  const ph=_waDigits(x.whatsapp||x.phone||''),call=x.escalated||(x.score!=null&&x.score<=4);
  const d=x.rating_detail&&x.rating_detail.s&&typeof x.rating_detail.s==='object'?x.rating_detail.s:null;
  const scores=d?Object.keys(d).filter(k=>d[k]>=1).map(k=>`<span class="${d[k]<=_crLow()?'cr-lo':''}">${esc(_rgLabel(k,''))} <b class="num">${d[k]}/10</b></span>`).join(''):'';
  const hist=(S._cr||[]).filter(y=>y.id!==x.id&&((x.customer_id&&y.customer_id===x.customer_id)||(!x.customer_id&&x.phone&&y.phone===x.phone)));
  const fld=(lbl,inner)=>`<div class="form-group">${lbl}${inner}</div>`;
  const owners=S._crOwners||[];
  const arm=k=>S._crArm===x.id+'|'+k;
  const rb=(k,cls)=>`<button type="button" class="btn-sm ${arm(k)?'btn-red':cls}" data-on-click="${_on('_crRemedy',x.id,k)}"${x.remedy===k?' aria-pressed="true"':''}>${esc(t(arm(k)?'crSure':CR_REMEDY[k]))}</button>`;
  const msg=ph?_crSorryText(x):'',wa=ph?'https://wa.me/'+ph+'?text='+encodeURIComponent(msg):'';
  const st=(k,cls)=>x.status===k?'':`<button type="button" class="btn-sm ${cls}"${k==='contacted'?` title="${esc(t('crSub'))}"`:''} data-on-click="${_on('_crStatus',x.id,k)}">${esc(t({new:'crBackNew',contacted:'crMarkContacted',resolved:'crResolve'}[k]))}</button>`;
  // what staff typed and have not saved stays through a repaint (a remedy's arm, the language, Mark contacted, the owners):
  // a field whose value differs from the one it was drawn with is put back (bug hunt 2026-12-09)
  const CRF=['cause','owner','note','promise','reply'],keep={};
  if(!first)CRF.forEach(k=>{const el=document.getElementById('cr-'+k+'-'+String(x.id));if(!el)return;const dv=el.tagName==='SELECT'?((Array.from(el.options).find(o=>o.defaultSelected)||el.options[0]||{}).value||''):el.defaultValue;if(el.value!==dv)keep[k]=el.value;});
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on("_on_confirmDialog_1",_EV,_EL)}">
    <div class="confirm-box cr-pop" role="dialog" aria-modal="true" aria-labelledby="dlgt-cr">
      <div class="chrome-dh10"><div class="chrome-dt" id="dlgt-cr"><bdi>${esc(_crName(x))}</bdi> · <span class="num">${esc(String(x.score??'-'))}/10</span></div>
        <button type="button" data-on-click="${_on('_crClose')}" aria-label="${t('closeBtn')}" class="chrome-xt x-close">&times;</button></div>
      <div class="chrome-dbody cr-body">
        <div class="cr-meta">${_pill(x.status==='new'?(_crLateOf(x)?'bad':'warn'):x.status==='resolved'?'good':'info',esc(t(CR_ST[x.status]||'crStNew')))}
          ${x.escalated?_pill('danger',esc(t('crMgrCall'))):''}${x.unclear?_pill('muted',esc(t('crUnclear'))):''}
          <span class="am-meta">${esc(t(CR_SRC[x.source]||'crSrcRating'))} · ${esc(fmtStamp(x.created_at))} · ${_crDue(x)}</span></div>
        ${x.rider_text?`<div class="cr-said"><div class="sfs-k">${esc(t('crWrote'))}</div><p dir="auto">${esc(x.rider_text)}</p></div>`:''}
        ${_crCausesOf(x).length?`<div class="cr-causes">${_crCausesOf(x).map(k=>`<span>${esc(t(CR_CAUSE[k]||k))}</span>`).join('')}</div>`:''}
        <div class="cr-ride2"><span>${esc(t('crRide'))}: ${esc(_crRide(x)||'—')}${x.bike_id?` · <bdi dir="ltr">${esc(String(x.bike_id))}</bdi>`:''}</span>${scores?`<div class="cr-scores">${scores}</div>`:''}
          ${x.customer_id?`<button type="button" class="ca-link" data-on-click="${_on('openAccountHistory',x.customer_id)}">${esc(t('crAccount'))}</button>`:''}</div>
        ${hist.length?`<div class="cr-hist"><div class="sfs-k">${esc(t('crEarlier'))}</div><ul>${hist.slice(0,6).map(y=>`<li><button type="button" class="ca-link" data-on-click="${_on('_crOpen',y.id)}">${esc(_crDay(y))} · ${esc(String(y.score??'-'))}/10 · ${esc(t(CR_ST[y.status]||'crStNew'))}</button></li>`).join('')}</ul></div>`:''}
        <div class="cr-contact" data-wa-c="${esc(String(x.customer_id||''))}" data-wa-t="care_sorry">
          ${ph?`<a class="btn-sm ${call?'btn-primary':'btn-secondary'}" href="tel:+${esc(ph)}">${_artIcon('phone',13)} ${esc(t(x.escalated?'crMgrCall':'crCall'))}</a>
            <a class="btn-sm ${call?'btn-secondary':'btn-primary'}" href="${esc(wa)}" target="_blank" rel="noopener" data-on-click="${_on('_crSent',x.id)}">${_artIcon('whatsapp',13)} ${esc(t('crSorryBtn'))}</a>
            <label class="cr-lang"><span class="sr-only">${esc(t('crLang'))}</span><select aria-label="${esc(t('crLang'))}" data-on-change="${_on('_crLangSet',x.id,_P('value'))}">${LANGS.filter(l=>CR_MSG[l.code]).map(l=>`<option value="${esc(l.code)}"${_crLang(x)===l.code?' selected':''}>${esc(l.label)}</option>`).join('')}</select></label>`
            :`<span class="am-meta">${esc(t('crNoPhone'))}</span>`}
        </div>
        ${ph?`<details class="cr-msg"><summary class="am-meta">${esc(t('crSeeMsg'))}</summary><p dir="auto">${esc(msg)}</p></details>`:''}
        ${ro?`${x.note?`<div class="cr-said"><div class="sfs-k">${esc(t('crNote'))}</div><p dir="auto">${esc(x.note)}</p></div>`:''}`:`
        <div class="cr-acts">${st('contacted','btn-primary')}${st('resolved','btn-secondary')}${st('new','btn-secondary')}</div>
        <div class="cr-grid">
          ${fld(`<label for="cr-cause-${sid}">${esc(t('crCause'))}</label>`,`<select id="cr-cause-${sid}" aria-label="${esc(t('crCause'))}"><option value="">${esc(t('crPick'))}</option>${CR_CAUSES.map(k=>`<option value="${k}"${x.cause===k?' selected':''}>${esc(t(CR_CAUSE[k]))}</option>`).join('')}</select>`)}
          ${fld(`<label for="cr-owner-${sid}">${esc(t('crOwner'))}</label>`,`<select id="cr-owner-${sid}" aria-label="${esc(t('crOwner'))}"><option value="">${esc(t('crNoOwner'))}</option>${(x.owner_id&&!owners.some(o=>String(o.user_id)===String(x.owner_id))?[{user_id:x.owner_id,name:x.owner_name}]:[]).concat(owners).map(o=>`<option value="${esc(String(o.user_id))}"${String(o.user_id)===String(x.owner_id||'')?' selected':''}>${esc(o.name||'—')}</option>`).join('')}</select>`)}
        </div>
        ${fld(`<label for="cr-note-${sid}">${esc(t('crNote'))}</label>`,`<textarea id="cr-note-${sid}" aria-label="${esc(t('crNote'))}" rows="2" maxlength="2000" dir="auto">${esc(x.note||'')}</textarea>`)}
        ${fld(`<label for="cr-promise-${sid}">${esc(t('crPromise'))}</label>`,`<input id="cr-promise-${sid}" aria-label="${esc(t('crPromise'))}" maxlength="200" dir="auto" value="${esc(x.promise||'')}">`)}
        ${fld(`<label for="cr-reply-${sid}">${esc(t('crReply'))}</label>`,`<textarea id="cr-reply-${sid}" aria-label="${esc(t('crReply'))}" rows="2" maxlength="1000" dir="auto" aria-describedby="cr-rh-${sid}">${esc(x.reply||'')}</textarea><div class="am-meta" id="cr-rh-${sid}">${esc(t('crReplyHint'))}</div>`)}
        <div class="cr-acts"><button type="button" class="btn-primary btn-sm" data-on-click="${_on('_crSave',x.id)}">${esc(t('saveBtn'))}</button></div>
        <div class="cr-fix"><div class="sfs-k">${esc(t('crFix'))}</div>
          ${x.remedy?`<div class="am-meta">${esc(t(CR_REMEDY[x.remedy]))}${x.remedy_code?` · <bdi dir="ltr" class="num">${esc(x.remedy_code)}</bdi>${x.remedy_used?' · '+esc(t('crUsed')):''}`:''} · ${esc(x.remedy_by_name||'')}</div>`:''}
          <div class="cr-acts">${rb('hold','btn-secondary')}${rb('half','btn-secondary')}${mgr?rb('free','btn-secondary'):''}</div></div>`}
        ${x.promise_kept_at?`<div class="am-meta">${esc(t('crKept').replace('{0}',x.promise_kept_by_name||'—'))}</div>`:''}
        ${x.looked_after_at?`<div class="am-meta">${esc(t('crLookedBy').replace('{0}',x.looked_after_by_name||'—'))}</div>`:''}
      </div>
    </div></div>`;
  Object.keys(keep).forEach(k=>{const el=document.getElementById('cr-'+k+'-'+String(x.id));if(el)el.value=keep[k];});
  if(first){const b=m.querySelector('.x-close');if(b)try{b.focus({preventScroll:true});}catch(_){}}
}
async function _crOwnersLoad(){
  if(S._crOwners||S._crOwnB||!sb)return;S._crOwnB=true;
  let r;try{r=await sb.rpc('staff_owner_choices');}catch(e){r={error:e};}
  S._crOwnB=false;if(r&&!r.error&&Array.isArray(r.data)){S._crOwners=r.data;_crPopPaint();const s=document.getElementById('cr-s-owner');if(s){const v=s.value;s.innerHTML=_crOwnOpts();if([...s.options].some(o=>o.value===v))s.value=v;}} // Settings drawn before the list came: its choices now, the saved owner picked (full review 2026-12-22)
}
function _crOwnOpts(){
  const owners=S._crOwners||[],cur=String(_biz('care_owner','')||''),L=cur&&!owners.some(o=>String(o.user_id)===cur)?[{user_id:cur,name:_biz('care_owner_name','')},...owners]:owners;
  return`<option value="">${esc(t('crNoOwner'))}</option>${L.map(o=>`<option value="${esc(String(o.user_id))}"${String(o.user_id)===cur?' selected':''}>${esc(o.name||'—')}</option>`).join('')}`;
}
async function _crWrite(id,patch,ctx){
  if(S._crWr)return null;S._crWr=true;
  let r;try{r=await sb.rpc('staff_care_set',{p_id:Number(id),p_patch:patch});}catch(e){r={error:e};}
  S._crWr=false;
  if(r&&r.error){_writeErr(r,ctx);return null;}
  if(r&&r.data)_crPut(r.data);
  return r.data;
}
async function _crStatus(id,st){
  const x=_crGet(id);if(!x||!CR_ST[st]||x.status===st)return;
  if(!(await _crWrite(id,{status:st},'care '+st)))return;
  const msg=_lgw(()=>t('crDone_'+st).replace('{0}',_crName(x)));logAction(msg,{k:'care',e:'care_cases',id:String(id)});toast(msg,'success');
  _crPaint();_crPopPaint();
}
async function _crSave(id){
  const x=_crGet(id);if(!x)return;
  const v=k=>{const el=document.getElementById('cr-'+k+'-'+id);return el?String(el.value||'').trim():null;},p={};
  const cmp={note:'note',promise:'promise',reply:'reply',cause:'cause',owner:'owner_id'};
  Object.keys(cmp).forEach(k=>{const nv=v(k);if(nv!=null&&nv!==String(x[cmp[k]]||''))p[cmp[k]]=nv;});
  if(!Object.keys(p).length){toast(t('sfsNoChange'),'info');return;}
  if(!(await _crWrite(id,p,'care save')))return;
  const msg=_lgw(()=>t(p.reply?'crReplied':'crSaved').replace('{0}',_crName(x)));logAction(msg,{k:'care',e:'care_cases',id:String(id)});toast(msg,'success');
  _crPaint();_crPopPaint();
}
// The recovery message was opened in WhatsApp (the link itself is logged as a WhatsApp, care_sorry): the case is Contacted.
function _crSent(id){const x=_crGet(id);if(x&&x.status==='new'&&_editOk('care'))_crWrite(id,{contacted:true},'care contacted').then(r=>{if(r){_crPaint();_crPopPaint();}});}
// Make it right, on a second tap: hold, half price, free (managers). The server logs it for the owner and writes the code.
async function _crRemedy(id,k){
  const x=_crGet(id);if(!x||!CR_REMEDY[k])return;
  const key=x.id+'|'+k;
  if(S._crArm!==key){S._crArm=key;_crPopPaint();clearTimeout(S._crArmT);S._crArmT=setTimeout(()=>{if(S._crArm===key){S._crArm=null;_crPopPaint();}},4000);return;}
  S._crArm=null;
  let r;try{r=await sb.rpc('staff_care_remedy',{p_id:Number(id),p_kind:k});}catch(e){r={error:e};}
  if(r&&r.error){_writeErr(r,'care remedy');_crPopPaint();return;}
  const d=r&&r.data||{};
  if(!d.ok){toast(t({manager:'crErrMgr',account:'crErrAcct',used:'crErrUsed'}[d.error]||'errConnection'),'error');_crPopPaint();return;}
  const msg=_lgw(()=>t('crRemDone').replace('{0}',t(CR_REMEDY[k])).replace('{1}',_crName(x))+(d.code?' · '+d.code:''));
  logAction(msg,{k:'care',e:'care_cases',id:String(id)});toast(msg,'success');
  await _crLoad(true);
}
// ── Feedback QR (W03) and Settings (admins) ──
function _crQrHtml(){
  return`<div class="form-section cr-qr"><h2 class="form-title">${esc(t('crQrTitle'))}</h2>
    <div class="cr-qr-box">${ticketQR(CR_FEEDBACK_URL,220)}</div>
    <div class="am-meta"><bdi dir="ltr">${esc(CR_FEEDBACK_URL)}</bdi></div>
    <div class="cr-acts"><button type="button" class="btn-primary btn-sm" data-on-click="${_on('_crQrPrint')}">${_artIcon('print',13)} ${esc(t('crQrPrint'))}</button></div></div>`;
}
function _crQrPrint(){
  const w=window.open('','_blank');if(!w){toast(t('errConnection'),'error');return;}
  _loadQrcode().then(()=>{
    let svg='';try{svg=QR.svg(CR_FEEDBACK_URL,{size:420,margin:4,logo:false,pad:6});}catch(_){}
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(t('crQrTitle'))}</title><style>body{font-family:system-ui,sans-serif;text-align:center;padding:40px;color:#111}h1{font-size:28px;margin:0 0 6px}p{font-size:18px;margin:0 0 24px}svg{width:420px;height:420px}</style></head><body><h1>${esc(t('crQrHead'))}</h1><p>${esc(t('crQrSub'))}</p>${svg}<p dir="ltr">${esc(CR_FEEDBACK_URL.replace('https://',''))}</p></body></html>`);
    w.document.close();setTimeout(()=>{try{w.print();}catch(_){}},300);
  });
}
function _crSetHtml(){
  if(!isAdmin())return _emptyState(esc(t('crAdminOnly')));
  const low=_crLow(),url=String(_biz('google_review_url','')),pub=_biz('score_public',true)!==false;
  return`<div class="form-section cr-set"><h2 class="form-title">${esc(t('crSetTitle'))}</h2>
    <div class="form-group"><label for="cr-s-owner">${esc(t('crSetOwner'))}</label><select id="cr-s-owner">${_crOwnOpts()}</select></div>
    <div class="form-group"><label for="cr-s-low">${esc(t('crSetLow'))}</label><input id="cr-s-low" type="text" data-num min="1" max="9" step="1" inputmode="numeric" value="${low}"></div>
    <div class="form-group"><label for="cr-s-url">${esc(t('crSetReview'))}</label><input id="cr-s-url" type="url" dir="ltr" maxlength="300" placeholder="https://g.page/r/..." value="${esc(url)}"></div>
    <label class="cr-check"><input id="cr-s-pub" type="checkbox"${pub?' checked':''}> ${esc(t('crSetPublic'))}</label>
    <div class="cr-acts"><button type="button" class="btn-primary btn-sm" data-on-click="${_on('_crSetSave')}">${esc(t('saveBtn'))}</button></div></div>`;
}
async function _crSetSave(){
  if(!isAdmin())return;
  const g=id=>document.getElementById(id),low=parseInt(g('cr-s-low').value,10),url=String(g('cr-s-url').value||'').trim(),own=String(g('cr-s-owner').value||'');
  if(!(low>=1&&low<=9)){toast(t('crErrLow'),'error');return;}
  if(url&&!/^https:\/\/[^\s]+$/.test(url)){toast(t('crErrUrl'),'error');return;}
  const o=(S._crOwners||[]).find(x=>String(x.user_id)===own);
  const patch={care_low:low,google_review_url:url,score_public:!!g('cr-s-pub').checked};
  if(own!==String(_biz('care_owner','')||'')){patch.care_owner=own||null;patch.care_owner_name=o?o.name:null;} // the owner only when another was picked (the saved one is always among the choices, _crOwnOpts): a Save before the list came cleared the default owner (full review 2026-12-22)
  const b=await _bizSave(patch,t('crSetSaved'));
  if(b){toast(t('crSetSaved'),'success');S._crMkV=(S._crMkV|0)+1;renderCare();}
}
function renderCare(){
  const el=document.getElementById('tab-care');if(!el)return;
  _crLoad();
  const tab=S._crTab||'cases',a=document.activeElement,fid=a&&a.id==='cr-q'?a.id:'',pos=fid?[a.selectionStart,a.selectionEnd]:null;
  const tabs=[['cases','crTabCases'],['ft','crTabFt'],['review','crTabReview'],['qr','crTabQr']].concat(isAdmin()?[['set','crTabSet']]:[]);
  const nav=`<div class="filter-pills cr-tabs" role="tablist" aria-label="${esc(t('crTitle'))}">${tabs.map(([k,l])=>`<button type="button" role="tab" ${_tabAttrs('cr-tab-'+k,'cr-panel',tab===k)} class="filter-pill${tab===k?' active':''}" data-on-click="${_on('_crTabGo',k)}">${esc(t(l))}</button>`).join('')}</div>`;
  let body;
  if(tab==='qr')body=_crQrHtml();
  else if(tab==='set'){_crOwnersLoad();body=_crSetHtml();}
  else if(tab==='ft'||tab==='review')body=`<div id="cr-host" class="cr-host">${skeletonList()}</div>`;
  else body=_crCasesHtml();
  el.innerHTML=`${_secHead(esc(t('crTitle')))}${_secFoldRow('care')}${nav}<div class="form-section ws-mt0" id="cr-panel" role="tabpanel" aria-labelledby="cr-tab-${esc(tab)}">${body}</div>`;
  // the Care lists build's two tabs draw into the host (named by text: they live in that build's code)
  if(tab==='ft'||tab==='review'){const f=globalThis[tab==='ft'?'_sft'+'Render':'_cxReview'+'Render'],h=document.getElementById('cr-host');if(h){if(typeof f==='function')f(h);else h.innerHTML=_emptyState(esc(t('crSoon')));}}
  const f=fid&&document.getElementById(fid);if(f){try{f.focus({preventScroll:true});if(pos!=null)f.setSelectionRange(pos[0],pos[1]);}catch(_){}}
}

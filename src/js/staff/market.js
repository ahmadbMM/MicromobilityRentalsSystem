// ── MK-S2: the Marketplace section's second half (the user, 2026-11-20; migration 20261121300000) ────────────────────
// Five of the Marketplace section's views. The section itself (its place on the rail, renderMarket, the view pills and
// the part staff-parts/market.js) is MK-S1's, which calls these ten names and nothing else of this half:
//   Shops         _mkShopsLoad  _mkShopsHtml   the applications waiting first; open one to read every field, approve it or
//                                              reject it with a reason; a shop's details edited, Suspend, Restore
//   Our listings  _mkOursLoad   _mkOursHtml    MicroMobility's own items (seller_kind company): the editor with its photos
//                                              (the catalogue's uploader, into market/ of the site bucket), Publish, Mark
//                                              reserved, Mark sold, Back to live, Renew, Remove
//   Commission    _mkComLoad    _mkComHtml     the sold listings and the commission asked, Received with a note, and a
//                                              period's totals
//   Settings      _mkSetLoad    _mkSetHtml     admins: the switch marketplace.on behind a question, the commission and how
//                                              to pay it, the listing days, the limits, the blocked words, the auto-hold
//                                              count and the rules version (asked first), written as the Website section
//                                              writes site_content (_webRestore), so site_content_history keeps every change
//   Categories    _mkCatsLoad   _mkCatsHtml    the sports and their product types: names, order, shown or hidden, the rule
//                                              (any condition, new only, with a declaration), serial needed, fewest photos
// A Load settles once its rows are in S._mks and never paints; an Html draws what is there, the loading and the failed
// read included. After a write or a read of its own lands, this half asks the frame to draw again (_mkPaint) and, where a
// waiting number moved, to count again (_mkCount), each through a typeof guard, so the views also run without the frame.
// Reads and writes: the staff_market_* functions, the market_categories table under its policy, and site_content. A
// refusal is said by its code (the part before the colon). Words: mks*. Styles: mks-* under #tab-market and #mks-pop.
const MKS_CITIES=[['jeddah','Jeddah','جدة'],['riyadh','Riyadh','الرياض'],['makkah','Makkah','مكة المكرمة'],['madinah','Madinah','المدينة المنورة'],['dammam','Dammam','الدمام'],['khobar','Al Khobar','الخبر'],['dhahran','Dhahran','الظهران'],['taif','Taif','الطائف'],['tabuk','Tabuk','تبوك'],['buraydah','Buraydah','بريدة'],['unaizah','Unaizah','عنيزة'],['hail','Hail','حائل'],['abha','Abha','أبها'],['khamis-mushait','Khamis Mushait','خميس مشيط'],['jazan','Jazan','جازان'],['najran','Najran','نجران'],['al-bahah','Al Bahah','الباحة'],['bisha','Bisha','بيشة'],['yanbu','Yanbu','ينبع'],['rabigh','Rabigh','رابغ'],['thuwal','Thuwal','ثول'],['kaec','King Abdullah Economic City','مدينة الملك عبدالله الاقتصادية'],['jubail','Jubail','الجبيل'],['al-ahsa','Al Ahsa','الأحساء'],['qatif','Qatif','القطيف'],['hafar-al-batin','Hafar Al Batin','حفر الباطن'],['al-kharj','Al Kharj','الخرج'],['arar','Arar','عرعر'],['sakaka','Sakaka','سكاكا'],['alula','AlUla','العلا'],['other']]; // "Another city" is said in the language on screen (mkCityOther, _mksCity)
// A status's word and its pill's tone: a listing's, a shop's, and a commission's two states.
const MKS_ST={draft:['mksStDraft',''],live:['mksStLive','mks-p-ok'],held:['mksStHeld','mks-p-warn'],reserved:['mksStReserved','mks-p-warn'],sold:['mksStSold',''],expired:['mksStExpired',''],hidden:['mksStHidden','mks-p-bad'],
  pending:['mksShPending','mks-p-warn'],approved:['mksShApproved','mks-p-ok'],rejected:['mksShRejected','mks-p-bad'],suspended:['mksShSuspended','mks-p-bad'],due:['mksCoDue','mks-p-warn'],got:['mksCoGot','mks-p-ok'],
  requested:['mksCkReq','mks-p-warn'],booked:['mksCkBooked','mks-p-ok'],done:['mksCkDone','mks-p-ok'],cancelled:['mksCkCancelled','']};
// The database's field names in the desk's words (a refusal names its field after the colon).
const MKS_F={category:'mksFCat',title:'mksFTitle',description:'mksFDesc',condition:'mksFCond',faults:'mksFFaults',price:'mksFPrice',negotiable:'mksFNeg',city:'mksCity',facts:'mksFFacts',serial:'mksFSerial',declarations:'mksFDecl',photos:'mksFPhotos',
  name_en:'mksNameEn',name_ar:'mksNameAr',cr_no:'mksShCr',cr_activity:'mksShActivity',vat_no:'mksShVat',address:'mksShAddress',map_url:'mksShMap',phone:'mksShPhone',whatsapp:'mksShWa',sells:'mksShSells',about_en:'mksShAboutEn',about_ar:'mksShAboutAr',returns_en:'mksShRetEn',returns_ar:'mksShRetAr',logo:'mksShLogo',note:'mksReason',
  sort:'mksCaSort',tier:'mksCaTier',min_photos:'mksCaMinPh',needs_serial:'mksCaSerial',visible:'mksCaVisible'};
const MKS_ERR={MKT_STATE:'mksErrState',MKT_GONE:'mksErrGone',MKT_SERIAL:'mksErrSerial',MKT_DECLARE:'mksErrDeclare',MKT_NEW_ONLY:'mksErrNewOnly',MKT_STOLEN:'mkErrStolen',FORBIDDEN:'mksErrForbidden',BAD_INPUT:'mksErrBad'};
const MKS_COND=[['new','mksCNew'],['excellent','mksCExcellent'],['good','mksCGood'],['fair','mksCFair'],['parts','mksCParts']];
// The seven details a product type may ask for: its label and the longest text it takes.
const MKS_FACT={brand:['mksFBrand',40],model:['mksFModel',60],year:['mksFYear',4],frame_size:['mksFFrame',12],wheel_size:['mksFWheel',0],size:['mksFSize',20],for_whom:['mksFWhom',0]};
const MKS_WHEELS=['12','14','16','20','24','26','27.5','29','650b','700c','other'];
const MKS_WHOM=[['men','mksWMen'],['women','mksWWomen'],['unisex','mksWUnisex'],['kids','mksWKids']];
const MKS_DECL=[['complete','mksDComplete'],['unmodified','mksDUnmod'],['speed_25','mksDSpeed'],['charger','mksDCharger']];
const MKS_TIER=[['open','mksTOpen'],['new_only','mksTNew'],['declare','mksTDeclare']];
const MKS_TERMS=/^[A-Za-z0-9._-]{1,20}$/; // marketplace.terms_version as the database reads it
const MKS_PER=[['all','mksCoPAll'],['month','mksCoPMonth'],['last','mksCoPLast'],['year','mksCoPYear']];
// A shop's fields as its owner writes them (and the page address, which staff may change): the longest text, the
// direction a number or an address is written in, and 1 for a longer text.
const MKS_SHF=[['name_en',60],['name_ar',60,'rtl'],['slug',40,'ltr'],['cr_no',10,'ltr'],['cr_activity',120],['vat_no',15,'ltr'],['city'],['address',200],['map_url',300,'ltr'],['phone',16,'ltr'],['whatsapp',16,'ltr'],['sells',300,'',1],['about_en',600,'',1],['about_ar',600,'rtl',1],['returns_en',600,'',1],['returns_ar',600,'rtl',1]];
const MKS_SHRX={name_en:/^[^]{2,60}$/,name_ar:/^([^]{2,60})?$/,slug:/^(?=.{3,40}$)[a-z0-9]+(-[a-z0-9]+)*$/,cr_no:/^[0-9]{10}$/,cr_activity:/^[^]{2,120}$/,vat_no:/^(3[0-9]{13}3)?$/,city:/./,
  map_url:/^(https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|www\.google\.com\/maps|maps\.google\.com)[/?]\S*)?$/,phone:/^(966[0-9]{9})?$/,whatsapp:/^(9665[0-9]{8})?$/};
const MKS_SHDONE={approve:'mksShDoneApprove',reject:'mksShDoneReject',suspend:'mksShDoneSuspend',restore:'mksShDoneRestore',edit:'mksSavedX'};
const MKS_OUDONE={publish:'mksOuDonePublish',reserved:'mksOuDoneReserved',sold:'mksOuDoneSold',live:'mksOuDoneLive',renew:'mksOuDoneRenew',deleted:'mksOuDoneRemoved'};
// The limits of marketplace.limits: where each sits in the object, its range, what the database reads when it is
// missing, its label and the group it is said under.
const MKS_LIM=[['new_days',0,365,14,'mksSeNewDays'],
  ['new.live',0,1000,2,'mksLive','mksSeNew'],['new.price_max',1,500000,3000,'mksSePriceMax','mksSeNew'],['new.threads_day',0,1000,5,'mksSeThreads','mksSeNew'],['new.wa_day',0,1000,0,'mksSeWa','mksSeNew'],
  ['established.live',0,1000,10,'mksLive','mksSeEst'],['established.threads_day',0,1000,20,'mksSeThreads','mksSeEst'],['established.wa_day',0,1000,10,'mksSeWa','mksSeEst'],
  ['shop.live_first',0,10000,20,'mksSeLiveFirst','mksSeShops'],['shop.first_days',0,365,14,'mksSeFirstDays','mksSeShops'],['shop.live',0,10000,200,'mksSeLiveAfter','mksSeShops'],
  ['messages_day',1,10000,200,'mksSeMsgs']];
function _mks(){return S._mks||(S._mks={sh:{L:null,at:0,f:'all',q:'',n:40},ou:{L:null,at:0,f:'all',q:'',n:40},co:{L:null,at:0,f:'due',per:'all',n:40},ca:{L:null,at:0,open:{}},ck:{L:null,at:0,f:'open',n:40},set:null,pop:null});}
function _mksPaint(){if(typeof _mkPaint==='function')_mkPaint();}
function _mksCount(){if(typeof _mkCount==='function')_mkCount(true);}
function _mksCan(){return _editOk('market')&&!_roNow();}
// A word with its fill-ins, each written as it is (a name may carry a $).
function _mksT(k,...a){return t(k).replace(/\{(\d)\}/g,(m,i)=>a[i]==null?'':String(a[i]));}
function _mksAbsent(e){const c=String((e&&e.code)||'');return c==='PGRST205'||c==='42P01'||_rpcAbsent(e);}
async function _mksRpc(fn,args){try{return await sb.rpc(fn,args);}catch(e){return{error:e};}}
// A refusal in words, by its code (the word after the colon names the field). cat: the listing's category, for the
// photos it needs; slug: the label of the address or key that was refused.
function _mksSay(e,cat,slug){
  const m=String((e&&e.message)||''),i=m.indexOf(':'),c=(i<0?m:m.slice(0,i)).trim(),d=i<0?'':m.slice(i+1).trim();
  if(c==='MKT_DUP')return t(d==='slug'?'mksErrDupSlug':'mksErrDupCr');
  if(c==='MKT_PHOTOS'){const k=_mksCat(cat);return _mksT('mksErrPhotos',(k&&k.min_photos)||1);}
  if(c==='MKT_INPUT'||c==='MKT_LINK'||c==='MKT_PHONE'){const l=d==='slug'?slug||'mksShSlug':MKS_F[d];return l?_mksT('mksErrInput',t(l)):t('mksErrBad');}
  if(MKS_ERR[c])return t(MKS_ERR[c]);
  if(/^MKT_[A-Z_]+$/.test(c))return t('mksErrBad');
  if(_mksAbsent(e))return t('mksNoDb');
  return(e&&e.said)||_rpcSay(e);
}
// A refused write, said: in the pop-up P when there is one, else in a toast (the read-only notice has said its own).
function _mksRefused(r,P,cat,slug){
  const e=r&&r.error;if(!e)return false;
  const w=e.code==='READONLY'?'':_mksSay(e,cat,slug);
  if(P)P.err=w;else if(w)toast(w,'error');
  return true;
}
// One view's read. V is its state (L, at, err, gone, busy); ask answers {data, error}; pick takes the rows out of the
// answer (null when it is not their shape). It settles when V holds the answer and never paints; a read under way is the
// one awaited, and a forced one asks again after it (a write landed since).
function _mksRead(V,force,ask,pick){
  if(!sb)return Promise.resolve();
  if(V.busy)return force?V.busy.then(()=>_mksRead(V,true,ask,pick)):V.busy;
  if(!force&&V.L&&Date.now()-V.at<3e4)return Promise.resolve();
  if(!V.L)V.err=V.gone=false;
  return V.busy=(async()=>{
    let r;try{r=await ask();}catch(e){r={error:e};}
    const d=r&&!r.error?pick(r.data):null;
    if(d){V.L=d;V.err=V.gone=false;V.at=Date.now();}
    else{V.gone=!!(r&&r.error&&_mksAbsent(r.error));V.err=!V.gone;}
    V.busy=null;
  })();
}
// Every row of a paged staff list (200 a page, ten pages at most), as one answer: the first page's with all the items.
async function _mksAll(fn,p){
  let out=null;
  for(let i=0;i<10;i++){
    const r=await sb.rpc(fn,{p:{...p,limit:200,offset:i*200}});
    if(r.error)return r;
    const d=r.data;if(!d||!Array.isArray(d.items))return{data:null};
    out=out?{...out,items:out.items.concat(d.items)}:d;
    if(!d.items.length||out.items.length>=(Number(d.total)||0))break;
  }
  return{data:out};
}
// What a view shows while it has no rows: not on this database, a read that failed, or the read under way.
function _mksWait(V,k){
  if(V.gone)return _emptyState(esc(t('mksNoDb')));
  if(!V.L)return V.err?_loadErr(esc(t('errConnection')),_on('_mksAgain',k)):skeletonList();
  return'';
}
function _mksAgain(k){const f={shops:_mkShopsLoad,ours:_mkOursLoad,commission:_mkComLoad,checks:_mkChecksLoad,settings:_mkSetLoad,cats:_mkCatsLoad}[k];if(!f)return;const p=f(true);_mksPaint();Promise.resolve(p).then(_mksPaint);}
function _mksCity(k){if(k==='other')return t('mkCityOther');const c=MKS_CITIES.find(x=>x[0]===k);return c?c[S.lang==='ar'?2:1]:k||'';}
function _mksCityOpts(){return[['',t('mksPick')],...MKS_CITIES.map(c=>[c[0],_mksCity(c[0])])];}
function _mksDay(at){const d=at?_ksaDayOf(at):'';return d?shortDate(d):'';}
function _mksPill(k){const s=MKS_ST[k];return s?`<span class="mks-pill${s[1]?' '+s[1]:''}">${esc(t(s[0]))}</span>`:'';}
// Every word of the search somewhere in the row's texts.
function _mksHas(q,parts){const ws=String(q||'').trim().toLowerCase().split(/\s+/).filter(Boolean);if(!ws.length)return true;return _sxHit(parts,ws);}
function _mksPills(k,opts,count){const V=_mks()[k];return opts.map(([f,l])=>`<button type="button" class="filter-pill${V.f===f?' active':''}" aria-pressed="${V.f===f}" data-on-click="${_on('_mksF',k,f)}">${esc(t(l))}${_cnt(count(f))}</button>`).join('');}
function _mksF(k,f){const V=_mks()[k];V.f=f;V.n=40;_mksPaint();}
function _mksQ(k,v){const V=_mks()[k];V.q=String(v||'');V.n=40;const h=document.getElementById(k==='sh'?'mks-sh-list':'mks-ou-list');if(h)h.innerHTML=k==='sh'?_mksShList():_mksOuList();else _mksPaint();}
function _mksMore(k,len){const V=_mks()[k];return len>V.n?`<button type="button" class="btn-secondary btn-sm mks-more" data-on-click="${_on('_mksMoreGo',k)}">${esc(_mksT('amShowMore',Math.min(40,len-V.n)))}</button>`:'';}
function _mksMoreGo(k){_mks()[k].n+=40;_mksPaint();}
// A photo's address on the website: a /media/... path (our own listings') at its 640 copy, or a market bucket name (a
// shop's logo) at its small copy.
function _mksImg(u){u=String(u||'');return /^\/media\//.test(u)?PAY_WEB+u+'?w=640':/^[ls][0-9]+\/[0-9a-f]{32}\.(jpg|webp)$/.test(u)?PAY_WEB+'/mkt/'+u+'?w=480':'';}
function _mksJs(v){return JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(y=>[y,x[y]])):x);}
function _mksSlug(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');}
// A phone number as the database keeps it: digits, the country code first.
function _mksDigits(v){const d=String(v||'').replace(/[^0-9]/g,'');return /^05[0-9]{8}$/.test(d)?'966'+d.slice(1):/^00966/.test(d)?d.slice(2):d;}

// ── The one centred pop-up (#mks-pop): a shop, a listing of ours, a category ──
function _mksPopOpen(P,focus){
  _mks().pop={busy:false,err:'',ret:document.activeElement,...P};
  let m=document.getElementById('mks-pop');
  if(!m){m=document.createElement('div');m.id='mks-pop';}
  document.body.appendChild(m);
  _mksPopDraw();
  // its first field a moment later, unless the staffer is already in one of its fields (a caret pulled away mid-word
  // sends the next keys to the wrong box, as the catalogue learned)
  if(focus)setTimeout(()=>{const a=document.activeElement;if(!_mks().pop||(a&&m.contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)))return;const i=document.getElementById(focus);if(i)try{i.focus();}catch(_){}},60);
}
// What was typed and not saved is asked about first (the desk's own Leave without saving question).
function _mksPopClose(sure){
  const M=_mks(),P=M.pop;if(!P||P.busy||P.up)return;
  if(sure!==true&&P.snap!=null&&P.snap!==_mksSnap(P)){
    confirmDialog({title:t('lvTitle'),body:esc(t('lvBody')),confirmLabel:t('leaveNoSaveBtn'),confirmClass:'btn-red',cancelLabel:t('accKeepEditing'),onConfirm:()=>_mksPopClose(true)});
    return;
  }
  M.pop=null;_mksPopDraw();
  if(P.added&&P.added.length)_mksPhotoGone(P.added); // photos uploaded for an edit that was not saved
  if(P.ret&&P.ret.focus&&document.contains(P.ret))try{P.ret.focus();}catch(_){}
}
function _on__mksPopBg(event,el){if(event.target===el)_mksPopClose();}
function _mksSnap(P){return JSON.stringify([P.f,P.photos||0,P.rows||0]);} // the check's list too: its lines and ticks are asked about like any field
function _mksPopErr(msg,focus){
  const P=_mks().pop;if(!P)return;
  P.err=msg;_mksPopDraw();
  const b=document.querySelector('#mks-pop .chrome-dbody');if(b)b.scrollTop=0;
  const i=focus&&document.getElementById(focus);if(i)try{i.focus();}catch(_){}
}
function _mksPopDraw(){
  const M=_mks(),m=document.getElementById('mks-pop');if(!m)return;
  const P=M.pop,x=P?(P.k==='shop'?_mksShBody:P.k==='cat'?_mksCaBody:P.k==='check'?_mksCkBody:_mksOuBody)(P):null;
  if(!x){M.pop=null;m.style.display='none';m.innerHTML='';return;}
  m.style.display='block';
  _dlgKeepDraw(m,'.chrome-dbody',P,`<div class="modal-backdrop" data-on-click="${_on('_on__mksPopBg',_EV,_EL)}"><div class="confirm-box mks-box" role="dialog" aria-modal="true" aria-labelledby="mks-pop-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="mks-pop-t" dir="auto">${esc(x.t)}</div>
      <button type="button" data-on-click="${_on('_mksPopClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close"${P.busy||P.up?' disabled':''}>&times;</button></div>
    <div class="chrome-dbody">${P.err?`<div class="mks-err" role="alert">${esc(P.err)}</div>`:''}${x.body}</div>
    <div class="chrome-dact">${x.acts}</div>
  </div></div>`);
}
// A dialog drawn again while it is open (a row added, a read that landed) keeps where its body was scrolled to and the field
// being typed in, with its caret (full review 2026-12-22: the product editor, the order sheet and the Marketplace pop-up went
// back to the top and dropped the field on every redraw). who: the dialog's own state; another one opened starts at the top.
function _dlgKeepDraw(m,bodySel,who,html){
  const same=m._kw===who;m._kw=who;
  const b=same?m.querySelector(bodySel):null,top=b?b.scrollTop:0,a=document.activeElement,on=same&&!!a&&m.contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  const F='input,textarea,select',was=on?[...m.querySelectorAll(F)]:[],ix=was.indexOf(a),id=on?a.id:'';let pos=null;
  try{pos=on&&typeof a.selectionStart==='number'?[a.selectionStart,a.selectionEnd]:null;}catch(_){}
  m.innerHTML=html;
  const nb=top?m.querySelector(bodySel):null;if(nb)nb.scrollTop=top;
  if(!on)return;
  const now=id?null:[...m.querySelectorAll(F)],k=id?document.getElementById(id):(now.length===was.length?now[ix]:null);
  if(k&&m.contains(k)&&document.activeElement!==k){try{k.focus({preventScroll:true});if(pos!=null&&k.setSelectionRange)k.setSelectionRange(pos[0],pos[1]);}catch(_){}}
}
// A field of the pop-up, P.f[k], under its label. o: max (the longest text), dir, area (a longer text of so many
// rows), num ([least, most]) or opts ([[value, word]]).
function _mksFld(k,l,o){
  o=o||{};const P=_mks().pop,v=P.f[k]??'',id='mks-f-'+k,h=_on('_mksPopF',k,_P('value')),dir=o.dir?` dir="${o.dir}"`:o.num||o.opts?'':' dir="auto"';
  const c=o.opts?`<select id="${id}" data-on-change="${h}">${o.opts.map(([a,b])=>`<option value="${esc(a)}"${String(v)===String(a)?' selected':''}>${esc(b)}</option>`).join('')}</select>`
    :o.area?`<textarea id="${id}" rows="${o.area}" maxlength="${o.max}"${dir} data-on-input="${h}">${esc(v)}</textarea>`
    :o.num?`<input id="${id}" type="text" data-num inputmode="numeric" min="${o.num[0]}" max="${o.num[1]}" step="1" dir="ltr" value="${esc(v)}" data-on-input="${h}">`
    :`<input id="${id}" type="text" maxlength="${o.max}"${dir} autocomplete="off" value="${esc(v)}" data-on-input="${h}">`;
  return`<div class="form-group"><label for="${id}">${esc(t(l))}</label>${c}</div>`;
}
function _mksChk(k,l){const P=_mks().pop;return`<label class="mks-chk"><input type="checkbox" id="mks-f-${k}"${P.f[k]?' checked':''} data-on-change="${_on('_mksPopF',k,_P('checked'))}"> <span>${esc(t(l))}</span></label>`;}
function _mksPopF(k,v){
  const P=_mks().pop;if(!P||!P.f)return;
  P.f[k]=typeof v==='boolean'?v:String(v??'');
  if(k==='slug')P.slugSet=true;
  // a new category's key follows its English name until the key itself is typed
  if(k==='name_en'&&P.k==='cat'&&P.isNew&&!P.slugSet){P.f.slug=((P.parent?P.parent+'-':'')+_mksSlug(P.f.name_en)).slice(0,60).replace(/-+$/,'');const s=document.getElementById('mks-f-slug');if(s)s.value=P.f.slug;}
  if(k==='category'){_mksPopDraw();const c=document.getElementById('mks-f-category');if(c)try{c.focus();}catch(_){}} // what the form asks for follows the category; the picker keeps the focus the redraw took
}

// ── Shops ──
function _mkShopsLoad(force){return _mksRead(_mks().sh,force,()=>sb.rpc('staff_market_shops',{p_status:null}),d=>d&&Array.isArray(d.items)?d.items:null);}
function _mksShGet(id){return(_mks().sh.L||[]).find(x=>String(x.id)===String(id))||null;}
function _mksShName(x){return(S.lang==='ar'&&x.name_ar)||x.name_en||'';}
// The applications waiting first, the longest wait on top; then the others by name.
function _mksShShown(){
  const V=_mks().sh;
  return(V.L||[]).filter(x=>(V.f==='all'||x.status===V.f)&&_mksHas(V.q,[x.name_en,x.name_ar,x.slug,x.cr_no,x.vat_no,x.owner_name,x.owner_phone,x.phone,_mksCity(x.city)]))
    .sort((a,b)=>(a.status!=='pending')-(b.status!=='pending')||(a.status==='pending'?String(a.created_at||'').localeCompare(String(b.created_at||'')):String(a.name_en||'').localeCompare(String(b.name_en||''))));
}
function _mksShList(){
  const V=_mks().sh,L=_mksShShown();
  if(!L.length)return`<div class="mks-meta mks-none">${esc(t(V.q.trim()?'mksNoMatch':V.f==='pending'?'mksShNoneWait':'mksShNone'))}</div>`;
  return`<div class="mks-list">${L.slice(0,V.n).map(x=>`<div class="mks-row" data-mks="${esc(String(x.id))}">
      <div class="mks-main"><span class="mks-name"><bdi>${esc(x.name_en||'')}</bdi>${x.name_ar?`<bdi>${esc(x.name_ar)}</bdi>`:''}${_mksPill(x.status)}</span>
        <span class="mks-meta">${[esc(_mksCity(x.city)),esc(t('mksShCrN')).replace('{0}',()=>`<bdi dir="ltr">${esc(x.cr_no||'')}</bdi>`),x.owner_name?`<bdi>${esc(x.owner_name)}</bdi>`:'',x.owner_phone?`<bdi dir="ltr">${esc(x.owner_phone)}</bdi>`:''].filter(Boolean).join(' · ')}</span></div>
      <div class="mks-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_mksShOpen',x.id)}">${esc(t('mksOpen'))}</button></div>
    </div>`).join('')}</div>${_mksMore('sh',L.length)}`;
}
function _mkShopsHtml(){
  const V=_mks().sh,w=_mksWait(V,'shops');if(w)return w;
  const n=f=>V.L.filter(x=>f==='all'||x.status===f).length;
  return`<div class="filter-bar">${listToolbar({key:'mkssh',q:{v:V.q,fn:_on('_mksQ','sh',_P('value')),ph:t('mksShSearch')},
      pills:_mksPills('sh',[['all','filterAll'],['pending','mksShPending'],['approved','mksShApproved'],['suspended','mksShSuspended'],['rejected','mksShRejected']],n),csv:V.L.length?_on('_mksCsv','sh'):''})}</div>
    <div id="mks-sh-list">${_mksShList()}</div>`;
}
function _mksShOpen(id){if(_mksShGet(id))_mksPopOpen({k:'shop',id,mode:'view',f:{note:''}});}
// View, Edit, or the reason asked before Reject and Suspend.
function _mksShMode(m){
  const P=_mks().pop,x=P&&P.k==='shop'&&_mksShGet(P.id);if(!x||P.busy)return;
  P.mode=m;P.err='';P.snap=null;P.f={note:''};
  if(m==='edit'){MKS_SHF.forEach(([k])=>{P.f[k]=x[k]==null?'':String(x[k]);});P.f.noLogo=false;P.snap=_mksSnap(P);}
  _mksPopDraw();
  const i=document.getElementById(m==='edit'?'mks-f-name_en':'mks-f-note');if(i)try{i.focus();}catch(_){}
}
// One line of a record: its label and its value (an empty one reads as a dash). o: 'ltr' for a number or an address,
// 'html' for markup already escaped.
function _mksKv(l,v,o){
  const e=v==null||v==='';
  return`<div class="mks-kv"><dt>${esc(t(l))}</dt><dd${e||o?'':' dir="auto"'}>${e?'—':o==='html'?v:o==='ltr'?`<bdi dir="ltr">${esc(v)}</bdi>`:esc(v)}</dd></div>`;
}
function _mksShBody(P){
  const x=_mksShGet(P.id);if(!x)return null;
  const nm=_mksShName(x),dis=P.busy?' disabled':'',busy=P.busy?' disabled aria-busy="true"':'';
  const btn=(cls,h,l,b)=>`<button type="button" class="${cls}" data-on-click="${h}"${b||dis}>${esc(t(l))}</button>`;
  if(P.mode==='reject'||P.mode==='suspend')return{t:nm,body:_mksFld('note','mksReason',{max:300,area:3}),
    acts:btn('btn-secondary',_on('_mksShMode','view'),'cancelBtn')+btn('btn-red',_on('_mksShNote'),P.mode==='reject'?'mksShReject':'mksShSuspend',busy)};
  if(P.mode==='edit')return{t:nm,
    body:`<div class="mks-grid">${MKS_SHF.filter(f=>!f[3]).map(([k,max,dir])=>k==='city'?_mksFld(k,'mksCity',{opts:_mksCityOpts()}):_mksFld(k,k==='slug'?'mksShSlug':MKS_F[k],{max,dir})).join('')}</div>
      ${MKS_SHF.filter(f=>f[3]).map(([k,max,dir])=>_mksFld(k,MKS_F[k],{max,dir,area:3})).join('')}${x.logo?_mksChk('noLogo','mksShNoLogo'):''}`,
    acts:btn('btn-secondary',_on('_mksShMode','view'),'cancelBtn')+btn('btn-primary',_on('_mksShSave'),'saveBtn',busy)};
  const page='/marketplace/shop/'+x.slug,ph=v=>v?'+'+v:'',can=_mksCan();
  const body=`<dl class="mks-dl">
      <div class="mks-kv"><dt>${esc(t('mksStatus'))}</dt><dd>${_mksPill(x.status)}</dd></div>
      ${_mksKv('mksShLogo',x.logo&&_mksImg(x.logo)?`<img class="mks-logo" src="${esc(_mksImg(x.logo))}" alt="${esc(t('mksShLogo'))}">`:'','html')}
      ${_mksKv('mksNameEn',x.name_en)}${_mksKv('mksNameAr',x.name_ar)}
      ${_mksKv('mksShSlug',x.status==='approved'?`<a href="${esc(PAY_WEB+page)}" target="_blank" rel="noopener noreferrer"><bdi dir="ltr">${esc(page)}</bdi></a>`:`<bdi dir="ltr">${esc(x.slug||'')}</bdi>`,'html')}
      ${_mksKv('mksShCr',x.cr_no,'ltr')}${_mksKv('mksShActivity',x.cr_activity)}${_mksKv('mksShVat',x.vat_no,'ltr')}
      ${_mksKv('mksCity',_mksCity(x.city))}${_mksKv('mksShAddress',x.address)}
      ${_mksKv('mksShMap',/^https:\/\//.test(String(x.map_url||''))?`<a href="${esc(x.map_url)}" target="_blank" rel="noopener noreferrer"><bdi dir="ltr">${esc(x.map_url)}</bdi></a>`:'','html')}
      ${_mksKv('mksShPhone',ph(x.phone),'ltr')}${_mksKv('mksShWa',ph(x.whatsapp),'ltr')}
      ${_mksKv('mksShSells',x.sells)}${_mksKv('mksShAboutEn',x.about_en)}${_mksKv('mksShAboutAr',x.about_ar)}${_mksKv('mksShRetEn',x.returns_en)}${_mksKv('mksShRetAr',x.returns_ar)}
      ${_mksKv('mksShOwner',`<button type="button" class="mks-who" data-on-click="${_on('_mksShWho',x.owner_id)}">${esc(x.owner_name||'—')}</button>${x.owner_phone?` · <bdi dir="ltr">${esc(x.owner_phone)}</bdi>`:''}`,'html')}
      ${_mksKv('mksLive',String(Number(x.live)||0),'ltr')}
      ${_mksKv('mksShApplied',fmtStamp(x.created_at))}
      ${_mksKv('mksShAgreed',[x.agreement_version,fmtStamp(x.agreement_at)].filter(Boolean).join(' · '))}
      ${_mksKv('mksShApprovedAt',fmtStamp(x.approved_at))}
      ${_mksKv('mksShDecision',[x.decided_by,fmtStamp(x.decided_at)].filter(Boolean).join(' · '))}
      ${_mksKv('mksReason',x.decision_note)}
    </dl>`;
  let acts='';
  if(can){
    acts+=btn('btn-secondary',_on('_mksShMode','edit'),'editBtn');
    if(x.status==='pending')acts+=btn('btn-secondary',_on('_mksShMode','reject'),'mksShReject');
    if(x.status==='approved')acts+=btn('btn-secondary',_on('_mksShMode','suspend'),'mksShSuspend');
    if(x.status==='suspended')acts+=btn('btn-primary',_on('_mksShGo','restore'),'mksShRestore',busy);
    if(x.status==='pending'||x.status==='rejected')acts+=btn('btn-primary',_on('_mksShAsk'),'mksShApprove',busy);
  }
  return{t:nm,body,acts};
}
function _mksShWho(id){_mksPopClose(true);openAccountHistory(id);}
function _mksShAsk(){
  const P=_mks().pop,x=P&&P.k==='shop'&&_mksShGet(P.id);if(!x||P.busy)return;
  confirmDialog({title:_mksT('mksShApproveQ',_mksShName(x)),body:esc(t('mksShApproveBody')),confirmLabel:t('mksShApprove'),confirmClass:'btn-primary',onConfirm:()=>_mksShGo('approve')});
}
// Reject or Suspend, with the reason its owner reads (3 to 300 characters).
function _mksShNote(){
  const P=_mks().pop;if(!P||P.k!=='shop'||P.busy)return;
  const n=String(P.f.note||'').trim();
  if(n.length<3||n.length>300){_mksPopErr(_mksT('mksErrInput',t('mksReason')),'mks-f-note');return;}
  _mksShGo(P.mode==='reject'?'reject':'suspend',{note:n});
}
// Only what changed is sent, each value checked as the database checks it; a number is sent as the database keeps it.
function _mksShSave(){
  const P=_mks().pop,x=P&&P.k==='shop'&&_mksShGet(P.id);if(!x||P.busy||P.mode!=='edit')return;
  const p={};
  for(const[k]of MKS_SHF){
    let v=String(P.f[k]??'').trim();if(k==='phone'||k==='whatsapp')v=_mksDigits(v);
    if(v===String(x[k]??''))continue;
    if(MKS_SHRX[k]&&!MKS_SHRX[k].test(v)){_mksPopErr(_mksT('mksErrInput',t(k==='slug'?'mksShSlug':MKS_F[k])),'mks-f-'+k);return;}
    p[k]=v===''?null:v;
  }
  if(P.f.noLogo&&x.logo)p.logo=null;
  if(!Object.keys(p).length){_mksShMode('view');return;}
  _mksShGo('edit',p);
}
// One step on a shop (staff_market_shop_set), drawn from the shop it answers with.
async function _mksShGo(act,p){
  const M=_mks(),P=M.pop,x=P&&P.k==='shop'&&_mksShGet(P.id);if(!x||P.busy)return;
  if(_roNow()){_roRefusal();return;}
  P.busy=true;P.err='';_mksPopDraw();
  const r=await _mksRpc('staff_market_shop_set',{p_shop:Number(x.id),p_action:act,p:p||{}});
  P.busy=false;
  if(_mksRefused(r,P)){
    if(M.pop===P)_mksPopDraw();
    if(/^MKT_(STATE|GONE)/.test(String(r.error.message||'')))_mkShopsLoad(true).then(()=>{if(M.pop===P)_mksPopDraw();_mksPaint();}); // another desk moved it first
    return;
  }
  const s=r.data&&r.data.shop;
  if(s&&s.id!=null)M.sh.L=(M.sh.L||[]).map(y=>String(y.id)===String(s.id)?s:y);
  const msg=_lgw(()=>_mksT(MKS_SHDONE[act],_mksShName(s||x)));
  logAction(msg,{k:'market',e:'market_shops',id:String(x.id)});
  toast(msg,'success');
  if(M.pop===P){P.mode='view';P.snap=null;P.f={note:''};_mksPopDraw();}
  _mksCount();_mksPaint();
  if(!s||s.id==null)_mkShopsLoad(true).then(()=>{if(M.pop===P)_mksPopDraw();_mksPaint();});
}

// ── Categories (the table itself, under its policy; written by staff_market_category_save) ──
function _mkCatsLoad(force){return _mksRead(_mks().ca,force,()=>sb.from('market_categories').select('*').order('sort'),d=>Array.isArray(d)?d:null);}
function _mksCat(slug){return slug?(_mks().ca.L||[]).find(c=>c.slug===slug)||null:null;}
function _mksCatName(c){return c?(S.lang==='ar'&&c.name_ar)||c.name_en||c.slug:'';}
// The sports (parent null) or a sport's product types, in their order.
function _mksKids(parent){return(_mks().ca.L||[]).filter(c=>(c.parent||null)===(parent||null)).sort((a,b)=>(Number(a.sort)||0)-(Number(b.sort)||0)||String(a.name_en||'').localeCompare(String(b.name_en||'')));}
function _mksCaPut(c){
  const V=_mks().ca;
  if(!c||!c.slug||!V.L){_mkCatsLoad(true).then(_mksPaint);return;}
  V.L=V.L.some(y=>y.slug===c.slug)?V.L.map(y=>y.slug===c.slug?c:y):V.L.concat(c);
}
function _mksCaTog(slug){const o=_mks().ca.open;o[slug]=!o[slug];_mksPaint();}
function _mksCaRow(c,kid){
  const V=_mks().ca,can=_mksCan(),open=!kid&&!!V.open[c.slug],kids=kid?[]:_mksKids(c.slug),tier=MKS_TIER.find(x=>x[0]===c.tier);
  const b=(cls,h,l)=>`<button type="button" class="btn-sm ${cls}" data-on-click="${h}">${esc(t(l))}</button>`;
  const meta=[`<bdi dir="ltr">${esc(c.slug)}</bdi>`,esc(t('mksCaSort'))+': '+(Number(c.sort)||0),
    kid?'':esc(t('mksCaTypes'))+': '+kids.length,kid&&tier&&c.tier!=='open'?esc(t(tier[1])):'',kid&&c.needs_serial?esc(t('mksCaSerial')):'',kid?esc(t('mksCaMinPh'))+': '+(Number(c.min_photos)||1):''];
  return`<div class="mks-row${kid?' mks-kid':''}" data-mks="${esc(c.slug)}">
      ${kid?'':`<button type="button" class="mks-tog" aria-expanded="${open}" aria-label="${esc(t('mksCaTypes')+': '+(c.name_en||''))}" data-on-click="${_on('_mksCaTog',c.slug)}">${_cuIc(open?'minus':'plus',16)}</button>`}
      <div class="mks-main"><span class="mks-name"><bdi>${esc(c.name_en||'')}</bdi><bdi>${esc(c.name_ar||'')}</bdi>${c.visible?'':_mksPill('hidden')}</span>
        <span class="mks-meta">${meta.filter(Boolean).join(' · ')}</span></div>
      ${can?`<div class="mks-acts">${b('btn-secondary',_on('_mksCaOpen',c.slug,''),'editBtn')}${_rowMenu('mksca:'+c.slug,[{label:esc(t(c.visible?'mksCaHide':'mksCaShow')),act:()=>_mksCaVis(c.slug,!c.visible)},kid?null:{label:esc(t('mksCaAddType')),act:()=>_mksCaOpen('',c.slug)}],c.name_en||c.slug,c.name_en||c.slug)}</div>`:''}
    </div>${open?kids.map(k=>_mksCaRow(k,1)).join(''):''}`;
}
function _mkCatsHtml(){
  const V=_mks().ca,w=_mksWait(V,'cats');if(w)return w;
  const sports=_mksKids(null);
  return sports.length?`<div class="mks-list">${sports.map(s=>_mksCaRow(s,0)).join('')}</div>`:_emptyState(esc(t('mksCaNone')),_mksCan()?{act:`<button type="button" class="btn-sm btn-primary" data-on-click="${_on('_mksCaOpen','','')}">${esc(t('mksCaAddSport'))}</button>`}:{});
}
// A category's editor: slug names the one edited; with none it is a new one, a product type of `parent` or a sport.
function _mksCaOpen(slug,parent){
  if(!_mksCan())return;
  const c=_mksCat(slug);if(slug&&!c)return;
  const par=c?c.parent||null:parent||null;
  const f={slug:c?c.slug:'',name_en:c?c.name_en||'':'',name_ar:c?c.name_ar||'':'',sort:String(c?Number(c.sort)||0:_mksKids(par).reduce((m,y)=>Math.max(m,Number(y.sort)||0),0)+10),visible:c?!!c.visible:true,
    tier:(c&&c.tier)||'open',needs_serial:!!(c&&c.needs_serial),min_photos:String((c&&c.min_photos)||1)};
  Object.keys(MKS_FACT).forEach(k=>{f['x_'+k]=!!(c&&Array.isArray(c.facts)&&c.facts.includes(k));});
  _mksPopOpen({k:'cat',slug:c?c.slug:'',isNew:!c,parent:par,name:c?_mksCatName(c):'',f},'mks-f-name_en');
  const P=_mks().pop;P.snap=_mksSnap(P);
}
function _mksCaBody(P){
  const kid=!!P.parent,dis=P.busy?' disabled':'';
  return{t:P.isNew?(kid?_mksT('mksCaNewType',_mksCatName(_mksCat(P.parent))):t('mksCaNewSport')):P.name,
    body:`<div class="mks-grid">${_mksFld('name_en','mksNameEn',{max:60})}${_mksFld('name_ar','mksNameAr',{max:60,dir:'rtl'})}</div>
      <div class="mks-grid">${P.isNew?_mksFld('slug','mksCaSlug',{max:60,dir:'ltr'}):''}${_mksFld('sort','mksCaSort',{num:[-100000,100000]})}</div>
      ${_mksChk('visible','mksCaVisible')}
      ${kid?`<div class="mks-grid">${_mksFld('tier','mksCaTier',{opts:MKS_TIER.map(([a,l])=>[a,t(l)])})}${_mksFld('min_photos','mksCaMinPh',{num:[1,10]})}</div>
        ${_mksChk('needs_serial','mksCaSerial')}
        <div class="mks-h" id="mks-facts-h">${esc(t('mksCaFacts'))}</div><div class="mks-chks" role="group" aria-labelledby="mks-facts-h">${Object.keys(MKS_FACT).map(k=>_mksChk('x_'+k,MKS_FACT[k][0])).join('')}</div>`:''}`,
    acts:`<button type="button" class="btn-secondary" data-on-click="${_on('_mksPopClose')}"${dis}>${esc(t('cancelBtn'))}</button><button type="button" class="btn-primary" data-on-click="${_on('_mksCaSave')}"${P.busy?' disabled aria-busy="true"':''}>${esc(t('saveBtn'))}</button>`};
}
async function _mksCaSave(){
  const M=_mks(),P=M.pop;if(!P||P.k!=='cat'||P.busy)return;
  if(_roNow()){_roRefusal();return;}
  const f=P.f,s=k=>String(f[k]??'').trim(),bad=(k,l)=>_mksPopErr(_mksT('mksErrInput',t(l)),'mks-f-'+k);
  const slug=P.isNew?s('slug'):P.slug,sort=Number(s('sort')),mp=Number(s('min_photos'));
  if(!s('name_en')||s('name_en').length>60)return bad('name_en','mksNameEn');
  if(!s('name_ar')||s('name_ar').length>60)return bad('name_ar','mksNameAr');
  if(!/^(?=.{2,60}$)[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)||(P.isNew&&_mksCat(slug)))return bad('slug','mksCaSlug');
  if(s('sort')===''||!Number.isInteger(sort)||Math.abs(sort)>100000)return bad('sort','mksCaSort');
  const p={slug,name_en:s('name_en'),name_ar:s('name_ar'),sort,visible:!!f.visible};
  if(P.isNew)p.parent=P.parent||null;
  if(P.parent){
    if(!Number.isInteger(mp)||mp<1||mp>10)return bad('min_photos','mksCaMinPh');
    Object.assign(p,{tier:f.tier,needs_serial:!!f.needs_serial,min_photos:mp,facts:Object.keys(MKS_FACT).filter(k=>f['x_'+k])});
  }
  P.busy=true;P.err='';_mksPopDraw();
  const r=await _mksRpc('staff_market_category_save',{p});
  P.busy=false;
  if(_mksRefused(r,P,'','mksCaSlug')){if(M.pop===P)_mksPopDraw();return;}
  _mksCaPut(r.data&&r.data.category);
  if(P.isNew&&P.parent)M.ca.open[P.parent]=true; // the new product type is shown where it was added
  const msg=_lgw(()=>_mksT('mksSavedX',p.name_en));
  logAction(msg,{k:'market',e:'market_categories',id:slug});
  toast(msg,'success');
  if(M.pop===P)_mksPopClose(true);
  _mksPaint();
}
// Shown or hidden at once, with an Undo: nothing is ever deleted.
async function _mksCaVis(slug,on){
  const V=_mks().ca,c=_mksCat(slug);if(!c||V.wr)return;
  if(_roNow()){_roRefusal();return;}
  V.wr=true;
  const r=await _mksRpc('staff_market_category_save',{p:{slug,visible:!!on}});
  V.wr=false;
  if(_mksRefused(r)){_mksPaint();return;}
  _mksCaPut(r.data&&r.data.category);
  const msg=_lgw(()=>_mksT(on?'mksCaDoneShow':'mksCaDoneHide',c.name_en));
  pushUndo(msg,async()=>{const u=await _mksRpc('staff_market_category_save',{p:{slug,visible:!on}});if(u.error){_writeErr(u,'market category undo');return false;}_mksCaPut(u.data&&u.data.category);_mksPaint();},{k:'market',e:'market_categories',id:slug});
  toast(msg,'success');
  _mksPaint();
}

// ── Our listings (MicroMobility's own: staff_market_listings kind company, staff_market_company_save and _state) ──
function _mkOursLoad(force){
  return Promise.all([_mksRead(_mks().ou,force,()=>_mksAll('staff_market_listings',{kind:'company',status:'all'}),d=>d&&Array.isArray(d.items)?d.items.filter(x=>x.status!=='deleted'):null),_mkCatsLoad()]).then(()=>{});
}
function _mksOuName(x){return x.title||t('mksOuUntitled');}
function _mksOuShown(){const V=_mks().ou;return(V.L||[]).filter(x=>(V.f==='all'||x.status===V.f)&&_mksHas(V.q,[x.title,'#'+x.id,_mksCatName(_mksCat(x.category)),_mksCity(x.city)]));}
// What a listing of ours can do next, by its status (the database's own moves).
// What a listing of ours can do next, by its status (the database's own moves): the next step as the row's one button, the
// rest in its menu (ui30, item 14: four buttons a row).
function _mksOuActs(x){
  const st=x.status,left=Date.parse(x.expires_at||'')-Date.now(),L=[];
  const a=(act,l,o)=>L.push({l,run:()=>_mksOuAct(x.id,act),h:['_mksOuAct',x.id,act],...(o||{})});
  if(st==='draft')a('publish','mksOuPublish');
  if(st==='draft'||st==='live'||st==='reserved'||st==='expired')L.push({l:'editBtn',run:()=>_mksOuOpen(x.id),h:['_mksOuOpen',x.id]});
  if(st==='expired')a('renew','mksOuRenew');
  if(st==='live')a('reserved','mksOuReserve');
  if(st==='reserved'||(st==='sold'&&!(left<=0)))a('live','mksOuLive');
  if(st==='live'||st==='reserved')a('sold','mksOuSold');
  if((st==='live'||st==='reserved')&&left<6048e5)a('renew','mksOuRenew');
  a('deleted','removeBtn',{danger:true});
  const first=L[0],nm=_mksOuName(x);
  return`<button type="button" class="btn-sm ${st==='draft'?'btn-primary':'btn-secondary'}" data-on-click="${_on(...first.h)}">${esc(t(first.l))}</button>`
    +_rowMenu('mksou:'+x.id,L.slice(1).map(i=>({label:esc(t(i.l)),danger:!!i.danger,act:i.run})),nm,nm);
}
function _mksOuList(){
  const V=_mks().ou,L=_mksOuShown(),can=_mksCan();
  if(!L.length)return`<div class="mks-meta mks-none">${esc(t(V.q.trim()||V.f!=='all'?'mksNoMatch':'mksOuNone'))}</div>`;
  return`<div class="mks-list">${L.slice(0,V.n).map(x=>`<div class="mks-row" data-mks="${esc(String(x.id))}">
      <span class="mks-thumb">${_mksImg(x.photo)?`<img src="${esc(_mksImg(x.photo))}" alt="" loading="lazy">`:_artIcon('camera',18)}</span>
      <div class="mks-main"><span class="mks-name"><bdi>${esc(_mksOuName(x))}</bdi>${_mksPill(x.status)}</span>
        <span class="mks-meta">${[`<bdi dir="ltr">#${esc(String(x.id))}</bdi>`,esc(_mksCatName(_mksCat(x.category))),esc(_mksCity(x.city)),x.price!=null?_money(x.price):'',x.expires_at&&(x.status==='live'||x.status==='reserved')?esc(_mksT('mksOuUntil',_mksDay(x.expires_at))):''].filter(Boolean).join(' · ')}</span></div>
      ${can?`<div class="mks-acts">${_mksOuActs(x)}</div>`:''}
    </div>`).join('')}</div>${_mksMore('ou',L.length)}`;
}
function _mkOursHtml(){
  const V=_mks().ou,w=_mksWait(V,'ours')||_mksWait(_mks().ca,'ours');if(w)return w; // the categories too: without them the editor has nothing to pick from
  const n=f=>V.L.filter(x=>f==='all'||x.status===f).length;
  return`<div class="filter-bar">${listToolbar({key:'mksou',q:{v:V.q,fn:_on('_mksQ','ou',_P('value')),ph:t('mksOuSearch')},
      pills:_mksPills('ou',[['all','filterAll'],['draft','mksStDraft'],['live','mksStLive'],['reserved','mksStReserved'],['sold','mksStSold'],['expired','mksStExpired']],n),csv:V.L.length?_on('_mksCsv','ou'):''})}
</div>
    <div id="mks-ou-list">${_mksOuList()}</div>`;
}
// The editor: a new listing with no id, or one of ours read whole first (staff_market_listing_get).
function _mksOuOpen(id){
  if(!_mksCan())return;
  const f={category:'',title:'',description:'',condition:'',faults:'',price:'',negotiable:false,city:id==null?'jeddah':'',serial:''};
  Object.keys(MKS_FACT).forEach(k=>{f['f_'+k]='';});MKS_DECL.forEach(([k])=>{f['d_'+k]=false;});
  _mksPopOpen({k:'ours',id:id==null?null:Number(id),st:'draft',f,photos:[],added:[],removed:[],up:0,loading:id!=null},id==null?'mks-f-category':'');
  const P=_mks().pop;
  if(id==null){P.snap=_mksSnap(P);return;}
  _mksRpc('staff_market_listing_get',{p_listing:Number(id)}).then(r=>{
    if(_mks().pop!==P)return;
    const x=r&&!r.error&&r.data;
    if(!x||x.seller_kind!=='company'){_mks().pop=null;_mksPopDraw();toast(r&&r.error?_mksSay(r.error):t('mksErrGone'),'error');_mkOursLoad(true).then(_mksPaint);return;}
    const fa=x.facts&&typeof x.facts==='object'?x.facts:{},de=x.declarations&&typeof x.declarations==='object'?x.declarations:{};
    Object.assign(f,{category:x.category||'',title:x.title||'',description:x.description||'',condition:x.condition||'',faults:x.faults||'',price:x.price==null?'':String(x.price),negotiable:!!x.negotiable,city:x.city||'',serial:x.serial||''});
    Object.keys(MKS_FACT).forEach(k=>{f['f_'+k]=fa[k]==null?'':String(fa[k]);});MKS_DECL.forEach(([k])=>{f['d_'+k]=de[k]===true;});
    P.photos=(Array.isArray(x.photos)?x.photos:[]).filter(u=>typeof u==='string');
    P.loading=false;P.st=x.status;P.snap=_mksSnap(P);_mksPopDraw();
  });
}
function _mksOuBody(P){
  const f=P.f,ttl=P.id==null?t('mksOuNew'):_mksT('mksOuEditT','#'+P.id);
  if(P.loading)return{t:ttl,body:skeletonList(),acts:''};
  const c=_mksCat(f.category),ask=c&&Array.isArray(c.facts)?c.facts.filter(k=>MKS_FACT[k]):[],pick=['',t('mksPick')],dis=P.busy||P.up?' disabled':'';
  const cats=_mksKids(null).map(s=>{const ks=_mksKids(s.slug).filter(k=>(k.visible&&s.visible)||k.slug===f.category);
    return ks.length?`<optgroup label="${esc(_mksCatName(s))}">${ks.map(k=>`<option value="${esc(k.slug)}"${k.slug===f.category?' selected':''}>${esc(_mksCatName(k))}</option>`).join('')}</optgroup>`:'';}).join('');
  const fact=k=>k==='wheel_size'?_mksFld('f_'+k,'mksFWheel',{opts:[pick,...MKS_WHEELS.map(w=>[w,w==='other'?t('mksOther'):w])]})
    :k==='for_whom'?_mksFld('f_'+k,'mksFWhom',{opts:[pick,...MKS_WHOM.map(([a,l])=>[a,t(l)])]})
    :k==='year'?_mksFld('f_'+k,'mksFYear',{num:[1980,new Date().getFullYear()+1]})
    :_mksFld('f_'+k,MKS_FACT[k][0],{max:MKS_FACT[k][1]});
  const photos=P.photos.map((u,i)=>`<div class="mks-ph1"><img src="${esc(_mksImg(u))}" alt="${esc(_mksT('mksPhN',i+1))}" loading="lazy">
      <div class="mks-ph-acts">${i?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on('_mksOuPh',i,'first')}"${dis}>${esc(t('mksPhFirst'))}</button>`:`<span class="mks-meta">${esc(t('mksPhCover'))}</span>`}
        <button type="button" class="btn-sm btn-muted" aria-label="${esc(_mksT('mksPhRemoveN',i+1))}" data-on-click="${_on('_mksOuPh',i,'del')}"${dis}>${esc(t('removeBtn'))}</button></div></div>`).join('');
  return{t:ttl,
    body:`<div class="form-group"><label for="mks-f-category">${esc(t('mksFCat'))}</label><select id="mks-f-category" data-on-change="${_on('_mksPopF','category',_P('value'))}"><option value="">${esc(t('mksPick'))}</option>${cats}</select></div>
      ${_mksFld('title','mksFTitle',{max:80})}${_mksFld('description','mksFDesc',{max:2000,area:5})}
      <div class="mks-grid">${_mksFld('condition','mksFCond',{opts:[pick,...MKS_COND.map(([a,l])=>[a,t(l)])]})}${_mksFld('price','mksFPrice',{num:[1,500000]})}</div>
      ${_mksChk('negotiable','mksFNeg')}
      <div class="mks-grid">${_mksFld('city','mksCity',{opts:_mksCityOpts()})}${(c&&c.needs_serial)||f.serial?_mksFld('serial','mksFSerial',{max:40,dir:'ltr'}):''}</div>
      ${_mksFld('faults','mksFFaults',{max:500,area:2})}
      ${ask.length?`<div class="mks-h">${esc(t('mksFFacts'))}</div><div class="mks-grid">${ask.map(fact).join('')}</div>`:''}
      ${c&&c.tier==='declare'?`<div class="mks-h" id="mks-decl-h">${esc(t('mksFDecl'))}</div><div class="mks-chks" role="group" aria-labelledby="mks-decl-h">${MKS_DECL.map(([k,l])=>_mksChk('d_'+k,l)).join('')}</div>`:''}
      <div class="mks-h">${esc(t('mksFPhotos'))}</div>
      ${photos?`<div class="mks-ph">${photos}</div>`:''}
      <button type="button" class="btn-secondary btn-sm mks-ph-add" data-on-click="${_on('_mksOuUpload')}"${P.up||P.busy?' disabled aria-busy="true"':''}>${esc(t(P.up?'mksPhAdding':'mksPhAdd'))}</button>`,
    acts:`${P.id!=null?`<button type="button" class="btn-muted mks-del" data-on-click="${_on('_mksOuAct',P.id,'deleted')}"${dis}>${esc(t('removeBtn'))}</button>`:''}
      <button type="button" class="btn-secondary" data-on-click="${_on('_mksPopClose')}"${dis}>${esc(t('cancelBtn'))}</button>
      <button type="button" class="${P.st==='draft'?'btn-secondary':'btn-primary'}" data-on-click="${_on('_mksOuSave',false)}"${dis}>${esc(t('saveBtn'))}</button>
      ${P.st==='draft'?`<button type="button" class="btn-primary" data-on-click="${_on('_mksOuSave',true)}"${dis}>${esc(t('mksOuPublish'))}</button>`:''}`};
}
// The form as staff_market_company_save takes it, or the label of the field that does not fit.
function _mksOuVals(P){
  const f=P.f,s=k=>String(f[k]??'').trim(),c=_mksCat(f.category),ask=c&&Array.isArray(c.facts)?c.facts.filter(k=>MKS_FACT[k]):[];
  let price=null;
  if(s('price')!==''){price=Number(s('price'));if(!Number.isInteger(price)||price<1||price>500000)return{err:'mksFPrice',at:'price'};}
  const facts={};
  for(const k of ask){
    const v=s('f_'+k);if(v==='')continue;
    if(k==='year'){const y=Number(v);if(!Number.isInteger(y)||y<1980||y>new Date().getFullYear()+1)return{err:'mksFYear',at:'f_year'};facts.year=y;}
    else facts[k]=v;
  }
  const serial=s('serial').toUpperCase().replace(/\s+/g,'');
  if(serial&&!/^[A-Z0-9-]{4,40}$/.test(serial))return{err:'mksFSerial',at:'serial'};
  const declarations={};
  if(c&&c.tier==='declare')MKS_DECL.forEach(([k])=>{if(f['d_'+k])declarations[k]=true;});
  return{p:{category:f.category||null,title:s('title')||null,description:s('description')||null,condition:f.condition||null,faults:s('faults')||null,price,negotiable:!!f.negotiable,city:f.city||null,facts,serial:serial||null,declarations,photos:P.photos.slice()}};
}
// Save, and for a draft Publish straight after: a publish the database refuses leaves the draft saved and says what is missing.
async function _mksOuSave(publish){
  const M=_mks(),P=M.pop;if(!P||P.k!=='ours'||P.busy||P.up||P.loading)return;
  if(_roNow()){_roRefusal();return;}
  const v=_mksOuVals(P);if(v.err){_mksPopErr(_mksT('mksErrInput',t(v.err)),'mks-f-'+v.at);return;}
  P.busy=true;P.err='';_mksPopDraw();
  let r=await _mksRpc('staff_market_company_save',{p_listing:P.id,p:v.p});
  if(_mksRefused(r,P,v.p.category)){P.busy=false;if(M.pop===P)_mksPopDraw();return;}
  let x=r.data&&r.data.listing,did='';
  // saved: the photos it let go leave the bucket, the ones it took are the listing's now
  const gone=P.removed;P.added=[];P.removed=[];
  if(x&&x.id!=null){P.id=Number(x.id);P.st=x.status||P.st;}
  P.snap=_mksSnap(P);
  if(gone.length)_mksPhotoGone(gone);
  const nm=_lgw(()=>v.p.title||t('mksOuUntitled')),meta={k:'market',e:'market_listings',id:String(P.id)};
  if(publish&&P.id!=null){
    r=await _mksRpc('staff_market_company_state',{p_listing:P.id,p_action:'publish',p_price:null});
    if(_mksRefused(r,P,v.p.category)){P.busy=false;logAction(_lgw(()=>_mksT('mksSavedX',_lgwV(nm))),meta);if(M.pop===P)_mksPopDraw();_mkOursLoad(true).then(_mksPaint);return;} // saved all the same, and logged so
    x=(r.data&&r.data.listing)||x;did='publish';
  }
  P.busy=false;
  const msg=_lgw(()=>_mksT(did?MKS_OUDONE[did]:'mksSavedX',nm));
  logAction(msg,meta);
  toast(msg,'success');
  if(M.pop===P)_mksPopClose(true);
  await _mkOursLoad(true);_mksPaint();
}
// The file picker opens in the tap itself; each photo goes through the catalogue's uploader into market/ of the site
// bucket and the listing keeps the /media/market/... path it answers. The bucket takes market/ photos from staff with
// the Marketplace right (change), as the listing functions do (20261121300100's "market media staff" policies).
function _mksOuUpload(){
  const P=_mks().pop;if(!P||P.k!=='ours'||P.up||P.busy)return;
  if(P.photos.length>=10){toast(t('mksPhMax'),'error');return;}
  const inp=document.createElement('input');inp.type='file';inp.accept='image/jpeg,image/png,image/webp';inp.multiple=true;
  inp.onchange=async()=>{
    if(_mks().pop!==P||P.up)return;
    const fs=[...(inp.files||[])].slice(0,10-P.photos.length);if(!fs.length)return;
    P.up=fs.length;_mksPopDraw();
    for(const file of fs){
      try{const u=await _catUploadImage(file,'market');if(_mks().pop===P){P.photos.push(u);P.added.push(u);}else _mksPhotoGone([u]);}
      catch(e){if(String((e&&(e.statusCode||e.status))||'')==='403'||/row-level security|unauthorized/i.test(String((e&&e.message)||'')))toast(t('adminOnlyMsg'),'error');else _catUploadToast(e);}
    }
    P.up=0;if(_mks().pop===P)_mksPopDraw();
  };
  inp.click();
}
// A photo made the cover (first), or taken off the listing.
function _mksOuPh(i,act){
  const P=_mks().pop;if(!P||P.k!=='ours'||P.busy||P.up||!P.photos[i])return;
  const u=P.photos.splice(i,1)[0];
  if(act==='first')P.photos.unshift(u);
  else if(P.added.includes(u)){P.added=P.added.filter(y=>y!==u);_mksPhotoGone([u]);}
  else P.removed.push(u); // a saved photo leaves the bucket once the listing is saved without it
  _mksPopDraw();
}
// Photos our listings no longer show leave the site bucket, their copies with them. Best effort, as the catalogue's:
// a file left behind costs a little storage, a failed removal must never undo a saved edit.
async function _mksPhotoGone(urls){
  const paths=[];
  (urls||[]).forEach(u=>{const m=/^\/media\/(market\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*)$/.exec(String(u||''));if(!m||m[1].includes('..'))return;paths.push(m[1]);const b=m[1].replace(/\.(jpe?g|png|webp)$/i,'');if(b!==m[1])paths.push(b+'.w640.webp',b+'.w1280.webp');});
  if(!paths.length)return;
  try{await sb.storage.from('site').remove(paths);}catch(_){}
}
// Publish, Mark reserved, Back to live, Mark sold (the price it went for), Renew, Remove (asked first).
async function _mksOuAct(id,act){
  const M=_mks(),P=M.pop,x=(M.ou.L||[]).find(y=>String(y.id)===String(id))||(P&&P.k==='ours'&&String(P.id)===String(id)?{id:P.id,title:P.f.title,status:P.st,category:P.f.category,price:null}:null);
  if(!x||M.ou.wr)return;
  if(_roNow()){_roRefusal();return;}
  if(act==='deleted'){
    confirmDialog({title:_mksT('mksOuRemoveQ',_mksOuName(x)),body:esc(t('mksOuRemoveBody')),confirmLabel:t('removeBtn'),confirmClass:'btn-red',onConfirm:()=>_mksOuDo(x,act,null)});
    return;
  }
  let price=null;
  if(act==='sold'){
    const v=await promptDialog({title:t('mksOuSoldT'),value:x.price==null?'':String(x.price),numeric:true,confirmLabel:t('mksOuSold')});
    if(v===null)return;
    price=Number(String(v).trim());
    if(String(v).trim()===''||!Number.isInteger(price)||price<1||price>500000){toast(_mksT('mksErrInput',t('mksFPrice')),'error');return;}
  }
  _mksOuDo(x,act,price);
}
async function _mksOuDo(x,act,price){
  const M=_mks(),V=M.ou;if(V.wr)return;
  V.wr=true;
  const r=await _mksRpc('staff_market_company_state',{p_listing:Number(x.id),p_action:act,p_price:price});
  V.wr=false;
  if(_mksRefused(r,null,x.category)){_mkOursLoad(true).then(_mksPaint);return;}
  if(act==='deleted'){
    const P=M.pop,ph=r.data&&r.data.listing&&r.data.listing.photos;
    if(P&&P.k==='ours'&&String(P.id)===String(x.id)){P.busy=false;_mksPopClose(true);}
    if(x.status==='draft'&&Array.isArray(ph))_mksPhotoGone(ph); // never on sale: its photos go at once
  }
  const msg=_lgw(()=>_mksT(MKS_OUDONE[act]||'mksSavedX',_mksOuName(x)));
  logAction(msg,{k:'market',e:'market_listings',id:String(x.id)});
  toast(msg,'success');
  await _mkOursLoad(true);_mksPaint();
}

// ── Commission (staff_market_commission; Received is staff_market_commission_set) ──
function _mkComLoad(force){return _mksRead(_mks().co,force,()=>_mksAll('staff_market_commission',{state:'all'}),d=>d&&Array.isArray(d.items)?d:null);}
// Sold in the period, by the day in Riyadh: this month, last month, this year, or any time.
function _mksCoIn(x,per){
  if(!per||per==='all')return true;
  const d=_ksaDayOf(x.sold_at),now=_ksaDayOf(Date.now());
  if(per==='year')return d.slice(0,4)===now.slice(0,4);
  if(per==='month')return d.slice(0,7)===now.slice(0,7);
  const y=Number(now.slice(0,4)),m=Number(now.slice(5,7));
  return d.slice(0,7)===(m===1?(y-1)+'-12':y+'-'+String(m-1).padStart(2,'0'));
}
function _mksCoPer(v){const V=_mks().co;V.per=String(v||'all');V.n=40;_mksPaint();}
function _mksCoRow(x){
  const who=x.seller_kind==='shop'?`<bdi>${esc(x.shop_name||'')}</bdi>`:x.customer_id?`<button type="button" class="mks-who" data-on-click="${_on('openAccountHistory',x.customer_id)}">${esc(x.customer_name||'—')}</button>`:'';
  return`<div class="mks-row" data-mks="${esc(String(x.listing_id))}">
      <div class="mks-main"><span class="mks-name"><bdi>${esc(x.title||'')}</bdi><bdi dir="ltr" class="mks-meta">#${esc(String(x.listing_id))}</bdi>${_mksPill(x.received?'got':'due')}</span>
        <span class="mks-meta">${[esc(t(x.seller_kind==='shop'?'mksKShop':'mksKPrivate')),who,x.customer_phone?`<bdi dir="ltr">${esc(x.customer_phone)}</bdi>`:''].filter(Boolean).join(' · ')}</span>
        <span class="mks-meta">${esc(_mksT('mksCoSold',_mksDay(x.sold_at)))} · ${_money(x.sold_price)} · <bdi dir="ltr">${esc(String(Number(x.commission_pct)||0))}%</bdi></span>
        ${x.received?`<span class="mks-meta">${esc(_mksT('mksCoGotBy',fmtStamp(x.received_at),x.received_by||'—'))}${x.note?` · <bdi>${esc(x.note)}</bdi>`:''}</span>`:''}</div>
      <div class="mks-amt">${_money(x.commission_due)}</div>
      ${_mksCan()?`<div class="mks-acts"><button type="button" class="btn-sm ${x.received?'btn-secondary':'btn-primary'}" data-on-click="${_on('_mksCoSet',x.listing_id,!x.received)}">${esc(t(x.received?'mksCoUnmark':'mksCoMark'))}</button></div>`:''}
    </div>`;
}
function _mksCoShown(){const V=_mks().co;return((V.L&&V.L.items)||[]).filter(x=>_mksCoIn(x,V.per||'all')&&(V.f==='all'||(V.f==='got')===!!x.received));}
// Export for the four Marketplace lists built here: the rows as the list shows them.
function _mksCsv(k){
  if(!_can('export')){toast(t('capNoExport'),'error');return;}
  const st=s=>MKS_ST[s]?t(MKS_ST[s][0]):s||'',d=v=>v?String(v).slice(0,10):'',L=k==='sh'?_mksShShown():k==='ou'?_mksOuShown():k==='co'?_mksCoShown():_mksCkShown();
  if(!L.length){toast(t('mksNoMatch'),'warning');return;}
  const T={
    sh:['market_shops.csv','shops',[t('nameLabel'),t('ibgNameAr'),t('colStatus'),t('mksCity'),'CR','VAT',t('crOwner'),t('wsLblPhone'),t('colDate')],x=>[x.name_en,x.name_ar,st(x.status),_mksCity(x.city),x.cr_no,x.vat_no,x.owner_name,x.owner_phone||x.phone,fmtStamp(x.created_at)]],
    ou:['market_ours.csv','ours',['#',t('nameLabel'),t('colStatus'),t('catColCategory'),t('mksCity'),t('colPrice')],x=>[x.id,_mksOuName(x),st(x.status),_mksCatName(_mksCat(x.category)),_mksCity(x.city),x.price]],
    co:['market_commission.csv','commission',['#',t('nameLabel'),t('colStatus'),t('crOwner'),t('wsLblPhone'),t('colDate'),t('colPrice'),'%',t('mksCoTAsked'),t('wsLblNotes')],x=>[x.listing_id,x.title,st(x.received?'got':'due'),x.seller_kind==='shop'?x.shop_name:x.customer_name,x.customer_phone,d(_ksaDayOf(x.sold_at)),x.sold_price,Number(x.commission_pct)||0,x.commission_due,x.note]],
    ck:['market_checks.csv','checks',['#',t('nameLabel'),t('colStatus'),t('crOwner'),t('wsLblPhone'),t('mksCity'),t('colDate'),t('mksCkBooked'),t('colPrice'),t('wsLblNotes'),t('wsLblStaffNotes')],x=>[x.listing_id,x.listing_title,st(x.status),x.customer_name,x.customer_phone,x.listing_city?_mksCity(x.listing_city):'',d(x.preferred_date),d(x.booked_for),x.price,x.note,x.staff_note]],
  }[k];
  _downloadCsv(T[0],[T[2],...L.map(T[3])],t(MK_VL[T[1]]));
}
function _mkComHtml(){
  const V=_mks().co,w=_mksWait(V,'commission');if(w)return w;
  const per=V.per||'all',R=V.L.items.filter(x=>_mksCoIn(x,per)),sum=L=>L.reduce((a,x)=>a+(Number(x.commission_due)||0),0);
  // every sale is on the page unless there are more than the ten pages read: then All time says the database's own sums
  const part=per==='all'&&V.L.items.length<(Number(V.L.total)||0);
  const got=part?Number(V.L.received_sum)||0:sum(R.filter(x=>x.received)),due=part?Number(V.L.due_sum)||0:sum(R.filter(x=>!x.received));
  const is=(x,f)=>f==='all'||(f==='got')===!!x.received,L=_mksCoShown();
  const sel=_fField(esc(t('mksCoPeriod')),`<select aria-label="${esc(t('mksCoPeriod'))}" data-on-change="${_on('_mksCoPer',_P('value'))}">${MKS_PER.map(([k,l])=>`<option value="${k}"${per===k?' selected':''}>${esc(t(l))}</option>`).join('')}</select>`);
  const tot=(l,n)=>`<div><span class="mks-meta">${esc(t(l))}</span><b>${_money(n)}</b></div>`;
  return`<div class="filter-bar">${listToolbar({key:'mksco',pills:_mksPills('co',[['due','mksCoDue'],['got','mksCoGot'],['all','filterAll']],f=>R.filter(x=>is(x,f)).length),f:[sel,'',_fS(()=>_mks().co,'per'),_mksPaint],csv:L.length?_on('_mksCsv','co'):''})}</div>
    <div class="mks-sum">${tot('mksCoTAsked',got+due)}${tot('mksCoGot',got)}${tot('mksCoTDue',due)}</div>
    ${L.length?`<div class="mks-list">${L.slice(0,V.n).map(_mksCoRow).join('')}</div>${_mksMore('co',L.length)}`:`<div class="mks-meta mks-none">${esc(t('mksCoNone'))}</div>`}`;
}
// Received, ticked by hand with a note (nothing is enforced), or back to due; with an Undo.
async function _mksCoSet(id,on){
  const V=_mks().co,x=V.L&&V.L.items.find(y=>String(y.listing_id)===String(id));if(!x||V.wr)return;
  if(_roNow()){_roRefusal();return;}
  on=!!on;let note=null;
  if(on){
    const v=await promptDialog({title:t('mksCoNoteT'),body:(x.title||'#'+x.listing_id)+' · '+_money(x.commission_due,{isolate:false}),value:'',confirmLabel:t('mksCoMark')});
    if(v===null)return;
    note=String(v).trim().slice(0,300)||null;
  }
  if(V.wr)return;V.wr=true;
  const r=await _mksRpc('staff_market_commission_set',{p_listing:Number(x.listing_id),p_received:on,p_note:note});
  V.wr=false;
  if(_mksRefused(r)){_mkComLoad(true).then(_mksPaint);return;}
  const put=row=>{if(row&&row.listing_id!=null&&V.L)V.L={...V.L,items:V.L.items.map(y=>String(y.listing_id)===String(row.listing_id)?row:y)};else _mkComLoad(true).then(_mksPaint);};
  put(r.data&&r.data.row);
  const msg=_lgw(()=>_mksT(on?'mksCoDoneGot':'mksCoDoneUn',x.title||'#'+x.listing_id));
  pushUndo(msg,async()=>{const u=await _mksRpc('staff_market_commission_set',{p_listing:Number(x.listing_id),p_received:!on,p_note:on?null:x.note||null});if(u.error){_writeErr(u,'market commission undo');return false;}put(u.data&&u.data.row);_mksCount();_mksPaint();},{k:'market',e:'market_listings',id:String(x.listing_id)});
  toast(msg,'success');
  _mksCount();_mksPaint();
}

// ── Settings (admins): site_content marketplace.*, read with the Website section's rows and written its way ──
async function _mkSetLoad(force){
  const Wb=_web();
  if(force&&!Wb.busy){Wb.loaded=false;Wb.err=null;}
  if(!Wb.loaded&&!Wb.busy)try{await _webLoad();}catch(e){Wb.err=Wb.err||e;Wb.loaded=true;} // the Website section's part did not arrive: a failed read, with its Retry
  for(let i=0;Wb.busy&&i<150;i++)await new Promise(r=>setTimeout(r,100)); // a read the Website section began: its rows are the ones awaited
}
// The saved values as the form writes them, each read as the database reads it (a missing or misshapen one is its default).
function _mksSetVals(){
  const R=_web().rows||{},v=k=>R['marketplace.'+k]?R['marketplace.'+k].value:undefined,ob=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
  const num=(x,lo,hi,d,frac)=>String(typeof x==='number'&&x>=lo&&x<=hi&&(frac||Number.isInteger(x))?x:d);
  const how=ob(v('commission_how')),lim=ob(v('limits')),w=v('blocked_words'),tv=v('terms_version');
  const D={pct:num(v('commission_pct'),0,20,1,1),howEn:typeof how.en==='string'?how.en:'',howAr:typeof how.ar==='string'?how.ar:'',days:num(v('listing_days'),7,180,60),hold:num(v('auto_hold_reports'),2,20,3),terms:typeof tv==='string'&&MKS_TERMS.test(tv)?tv:'2026-11-21',
    words:(Array.isArray(w)?w:[]).filter(x=>typeof x==='string').join('\n'),
    // round 2 (20261201235000): our own listings shown (company_on), and the workshop check's price (blank: off)
    company:String(v('company_on')===true),check:typeof v('check_price')==='number'&&Number.isInteger(v('check_price'))&&v('check_price')>=1&&v('check_price')<=100000?String(v('check_price')):''};
  D.l=MKS_LIM.map(([path,lo,hi,d])=>{const ks=path.split('.');return num(ks[1]?ob(lim[ks[0]])[ks[1]]:lim[path],lo,hi,d);}); // the limits, in MKS_LIM's order
  return D;
}
// The form's values: the saved ones until something is typed, then the draft (kept while another view is looked at).
function _mksSetD(){const M=_mks();return M.set||_mksSetVals();}
function _mksSetIn(k,v){const M=_mks(),D=M.set=M.set||_mksSetVals();if(typeof k==='number')D.l[k]=String(v??'');else D[k]=String(v??'');} // a number: that limit of MKS_LIM
function _mksSetDrop(){_mks().set=null;_mksPaint();}
function _mksSetDirty(){const D=_mks().set;return !!D&&JSON.stringify(D)!==JSON.stringify(_mksSetVals());}
function _mkSetHtml(){
  const M=_mks(),Wb=_web(),some=Object.keys(Wb.rows||{}).length;
  if(Wb.missing)return _emptyState(esc(t('mksNoDb')));
  if(Wb.err&&!some)return _loadErr(esc(t('errConnection')),_on('_mksAgain','settings'));
  if(!Wb.loaded||(Wb.busy&&!some))return skeletonList();
  if(!M.reg){M.reg=1;_draftReg('mks-set','market',_mksSetDirty,()=>{_mks().set=null;});} // leaving the section with a draft asks first
  const adm=isAdmin()&&_mksCan(),D=_mksSetD(),dis=adm?'':' disabled',on=(Wb.rows['marketplace.on']||{}).value===true;
  const num=(k,l,lo,hi,step)=>`<div class="form-group"><label for="mks-s-${k}">${esc(t(l))}</label><input id="mks-s-${k}" type="text" data-num inputmode="${step?'decimal':'numeric'}" min="${lo}" max="${hi}" step="${step||1}" dir="ltr" value="${esc(typeof k==='number'?D.l[k]:D[k])}"${dis} data-on-input="${_on('_mksSetIn',k,_P('value'))}"></div>`;
  const area=(k,l,max,rows,dir)=>`<div class="form-group"><label for="mks-s-${k}">${esc(t(l))}</label><textarea id="mks-s-${k}" rows="${rows}"${max?` maxlength="${max}"`:''} dir="${dir}"${dis} data-on-input="${_on('_mksSetIn',k,_P('value'))}">${esc(D[k])}</textarea></div>`;
  const txt=(k,l,max)=>`<div class="form-group"><label for="mks-s-${k}">${esc(t(l))}</label><input id="mks-s-${k}" type="text" maxlength="${max}" dir="ltr" autocomplete="off" spellcheck="false" value="${esc(D[k])}"${dis} data-on-input="${_on('_mksSetIn',k,_P('value'))}"></div>`;
  const lim=(a,b)=>MKS_LIM.slice(a,b).map(([,lo,hi,,l],i)=>num(a+i,l,lo,hi)).join('');
  const grp=(id,l,a,b)=>`<h3 id="${id}">${esc(t(l))}</h3><div class="mks-grid" role="group" aria-labelledby="${id}">${lim(a,b)}</div>`;
  return`<div class="mks-set">
    <section class="mks-sec"><label class="mks-sw" for="mks-on"><input type="checkbox" class="web-toggle" role="switch" id="mks-on"${on?' checked':''} ${adm?`data-on-change="${_on('_mksSetOn',_P('checked'))}"`:'disabled'}><b>${esc(t('mksSeOn'))}</b></label></section>
    <section class="mks-sec" aria-labelledby="mks-h1"><h2 id="mks-h1">${esc(t('mksSeCom'))}</h2>
      <div class="mks-grid">${num('pct','mksSePct',0,20,'0.01')}</div>
      <div class="mks-grid">${area('howEn','mksSeHowEn',600,4,'ltr')}${area('howAr','mksSeHowAr',600,4,'rtl')}</div></section>
    <section class="mks-sec" aria-labelledby="mks-h2"><h2 id="mks-h2">${esc(t('mksSeList'))}</h2>
      <div class="mks-grid">${num('days','mksSeDays',7,180)}${num('hold','mksSeHold',2,20)}</div>
      <div class="mks-grid">${txt('terms','mksSeTerms',20)}</div>
      <label class="mks-chk" for="mks-s-company"><input type="checkbox" id="mks-s-company"${D.company==='true'?' checked':''}${dis} data-on-change="${_on('_mksSetIn','company',_P('checked'))}"> <span>${esc(t('mksSeCompany'))}</span></label>
      <div class="mks-grid">${num('check','mksSeCheck',1,100000)}</div></section>
    <section class="mks-sec" aria-labelledby="mks-h3"><h2 id="mks-h3">${esc(t('mksSeLimits'))}</h2>
      <div class="mks-grid">${lim(0,1)}${lim(11,12)}</div>
      ${grp('mks-g1','mksSeNew',1,5)}${grp('mks-g2','mksSeEst',5,8)}${grp('mks-g3','mksSeShops',8,11)}</section>
    <section class="mks-sec">${area('words','mksSeWords',0,8,'auto')}</section>
    ${adm?`<div class="mks-set-acts"><button type="button" class="btn-secondary" data-on-click="${_on('_mksSetDrop')}">${esc(t('mksSeDiscard'))}</button><button type="button" class="btn-primary" id="mks-s-save" data-on-click="${_on('_mksSetSave')}"${M.setBusy?' disabled aria-busy="true"':''}>${esc(t('saveBtn'))}</button></div>`:''}
  </div>`;
}
// The switch (admins): a question naming what it turns on or off, then marketplace.on, logged with an Undo.
function _mksSetOn(on){
  on=!!on;_mksPaint(); // the switch shows what is saved until the question is answered
  if(!isAdmin()||!_mksCan())return;
  confirmDialog({title:t(on?'mksSeOnQ':'mksSeOffQ'),body:esc(t(on?'mksSeOnBody':'mksSeOffBody')),confirmLabel:t(on?'mksSeOnBtn':'mksSeOffBtn'),confirmClass:on?'btn-primary':'btn-red',onConfirm:async()=>{
    const prev=(_web().rows['marketplace.on']||{}).value;
    if(prev===on){_mksPaint();return;}
    if(!(await _webRestore([{key:'marketplace.on',value:on}]))){_mksPaint();return;} // refused: nothing to undo
    const msg=_lgw(()=>t(on?'mksSeOnLog':'mksSeOffLog'));
    pushUndo(msg,async()=>{const r=await _webRestore([{key:'marketplace.on',value:prev===undefined?null:prev}]);_mksCount();_mksPaint();return r;},{k:'settings',e:'site_content',id:'marketplace.on'});
    toast(msg,'success');
    _mksCount();_mksPaint();
  }});
}
// A whole number in its range, or an Error that names the field.
function _mksInt(x,lo,hi,lbl){
  const s=String(x??'').trim(),n=Number(s);
  if(s===''||!Number.isInteger(n)||n<lo||n>hi)throw new Error(_mksT('mksSeRange',lbl,lo,hi));
  return n;
}
// Only the keys whose fields changed are written (a key never saved keeps the database's default), through the Website
// section's own path: site_content_history keeps each change, and the Undo puts the old values back. A new rules
// version makes every seller accept the rules again (market_listing_publish, MKT_TERMS), so that one is asked first.
async function _mksSetSave(sure){
  const M=_mks();if(M.setBusy)return;
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const D=_mksSetD(),V0=_mksSetVals(),moved=(...ks)=>ks.some(k=>D[k]!==V0[k]),next={};
  try{
    if(moved('pct')){const s=String(D.pct).trim(),n=Number(s);if(s===''||!(n>=0&&n<=20))throw new Error(_mksT('mksSeRange',t('mksSePct'),0,20));next['marketplace.commission_pct']=Math.round(n*100)/100;}
    if(moved('howEn','howAr')){
      const en=D.howEn.trim(),ar=D.howAr.trim();
      if(en.length>600)throw new Error(_mksT('mksSeLong',t('mksSeHowEn'),600));
      if(ar.length>600)throw new Error(_mksT('mksSeLong',t('mksSeHowAr'),600));
      next['marketplace.commission_how']={en,ar};
    }
    if(moved('days'))next['marketplace.listing_days']=_mksInt(D.days,7,180,t('mksSeDays'));
    if(moved('hold'))next['marketplace.auto_hold_reports']=_mksInt(D.hold,2,20,t('mksSeHold'));
    if(moved('terms')){const s=String(D.terms).trim();if(!MKS_TERMS.test(s))throw new Error(_mksT('mksErrInput',t('mksSeTerms')));next['marketplace.terms_version']=s;}
    if(moved('company'))next['marketplace.company_on']=D.company==='true';
    if(moved('check'))next['marketplace.check_price']=String(D.check).trim()===''?null:_mksInt(D.check,1,100000,t('mksSeCheck'));
    if(D.l.some((x,i)=>x!==V0.l[i])){
      const o={};
      MKS_LIM.forEach(([path,lo,hi,,l,g],i)=>{const n=_mksInt(D.l[i],lo,hi,(g?t(g)+' · ':'')+t(l)),ks=path.split('.');if(ks[1])(o[ks[0]]=o[ks[0]]||{})[ks[1]]=n;else o[path]=n;});
      next['marketplace.limits']=o;
    }
    if(moved('words')){
      const ws=[...new Set(D.words.split(/[\n,،]+/).map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean))];
      if(ws.length>300||ws.some(x=>x.length>40))throw new Error(t('mksSeWordsMax'));
      next['marketplace.blocked_words']=ws;
    }
  }catch(e){toast(String((e&&e.message)||e),'error');return;}
  const R=_web().rows,cur=k=>R[k]&&R[k].value!==undefined?R[k].value:null;
  const ch=Object.keys(next).filter(k=>_mksJs(next[k])!==_mksJs(cur(k)));
  if(!ch.length){M.set=null;toast(t('mksNothing'),'info');_mksPaint();return;}
  if(sure!==true&&ch.includes('marketplace.terms_version')){
    confirmDialog({title:t('mksSeTermsQ'),body:esc(t('mksSeTermsBody')),confirmLabel:t('saveBtn'),confirmClass:'btn-primary',onConfirm:()=>_mksSetSave(true)});
    return;
  }
  const prev=ch.map(k=>({key:k,value:cur(k)}));
  M.setBusy=true;_mksPaint();
  const ok=await _webRestore(ch.map(k=>({key:k,value:next[k]})));
  M.setBusy=false;
  if(!ok){_mksPaint();return;}
  M.set=null;
  pushUndo(_lgw(()=>_mksT('mksSeSavedLog',ch.map(k=>k.replace('marketplace.','')).join(', '))),async()=>{const r=await _webRestore(prev);_mks().set=null;_mksCount();_mksPaint();return r;},{k:'settings',e:'site_content',id:'marketplace'});
  toast(t('mksSaved'),'success');
  if(ch.includes('marketplace.company_on'))_mksCount(); // Our listings follows the switch (staff_market_counts says company_on)
  _mksPaint();
}

// ── MK-R2: Workshop checks (round 2, 2026-12-01; migration 20261201235000) ──
// A private seller asks, from My listings on the website, for a paid check of a listing at our workshop (the price is
// marketplace.check_price, paid there; nothing about the sale changes). Here staff see the requests (staff_market_checks),
// book one for a day, cancel it, or mark it done with its checklist (staff_market_check_set): done puts "Checked by our
// team" on the listing with the date, and the website shows the checklist on the listing's page.
const MKS_CKF=[['open','mksCkOpen'],['requested','mksCkReq'],['booked','mksCkBooked'],['done','mksCkDone'],['cancelled','mksCkCancelled'],['all','filterAll']];
const MKS_CK_ITEMS=['mksCkI1','mksCkI2','mksCkI3','mksCkI4','mksCkI5','mksCkI6','mksCkI7','mksCkI8'];
const MKS_CKDONE={booked:'mksCkDoneBooked',done:'mksCkDoneDone',cancelled:'mksCkDoneCancel'};
// The 500 newest, and - once there are more than that - every request still open however old beside them (full review
// 2026-12-22: an open request older than the 500 newest left the Open list and its number, and was never booked; as _stoLoad).
function _mkChecksLoad(force){return _mksRead(_mks().ck,force,async()=>{
  const r=await sb.rpc('staff_market_checks',{p_status:null}),d=r&&!r.error?r.data:null;
  if(!d||!Array.isArray(d.items)||d.items.length>=(Number(d.total)||0))return r;
  let ro;try{ro=await sb.rpc('staff_market_checks',{p_status:'open'});}catch(e){ro={error:e};}
  const have=new Set(d.items.map(x=>String(x.id))),old=ro&&!ro.error&&ro.data&&Array.isArray(ro.data.items)?ro.data.items.filter(x=>x&&!have.has(String(x.id))):[];
  return{data:{...d,items:d.items.concat(old)}};
},d=>d&&Array.isArray(d.items)?d:null);}
function _mksCkIn(x,f){return f==='all'||(f==='open'?x.status==='requested'||x.status==='booked':x.status===f);}
// What waits first: the requests by the day the seller asked for, then the booked ones by their day; the rest newest first.
function _mksCkShown(){
  const V=_mks().ck,L=(V.L&&V.L.items)||[],w=x=>x.status==='requested'?0:x.status==='booked'?1:2,d=x=>String((x.status==='booked'?x.booked_for:x.preferred_date)||'');
  return L.filter(x=>_mksCkIn(x,V.f)).sort((a,b)=>w(a)-w(b)||(w(a)<2?d(a).localeCompare(d(b)):String(b.created_at||'').localeCompare(String(a.created_at||'')))||(Number(b.id)-Number(a.id)));
}
function _mksCkRow(x){
  const img=_mksImg(x.listing_photo)||(x.listing_photo&&typeof _mkImg==='function'?_mkImg(x.listing_photo,1):'');
  const who=x.customer_id?`<button type="button" class="mks-who" data-on-click="${_on('openAccountHistory',x.customer_id)}">${esc(x.customer_name||'—')}</button>`:esc('—');
  const list=Array.isArray(x.checklist)?x.checklist:[],open=x.status==='requested'||x.status==='booked',can=_mksCan()&&open;
  return`<div class="mks-row mks-ck" data-mks="${esc(String(x.id))}">
      <span class="mks-thumb">${img?`<img src="${esc(img)}" alt="" loading="lazy">`:_artIcon('camera',16)}</span>
      <div class="mks-main"><span class="mks-name"><bdi>${esc(x.listing_title||'')}</bdi><bdi dir="ltr" class="mks-meta">#${esc(String(x.listing_id))}</bdi>${_mksPill(x.status)}</span>
        <span class="mks-meta">${[who,x.customer_phone?`<bdi dir="ltr">${esc(x.customer_phone)}</bdi>`:'',x.listing_city?esc(_mksCity(x.listing_city)):''].filter(Boolean).join(' · ')}</span>
        <span class="mks-meta">${esc(_mksT('mksCkWant',x.preferred_date?shortDate(String(x.preferred_date).slice(0,10)):'—'))}${x.booked_for?' · '+esc(_mksT('mksCkFor',shortDate(String(x.booked_for).slice(0,10)))):''}${x.done_at?' · '+esc(_mksT('mksCkDoneBy',fmtStamp(x.done_at),x.done_by||'—')):''}</span>
        ${x.note?`<span class="mks-meta"><bdi>${esc(x.note)}</bdi></span>`:''}${x.staff_note?`<span class="mks-meta"><bdi>${esc(x.staff_note)}</bdi></span>`:''}
        ${list.length?`<ul class="mks-ckl">${list.map(c=>`<li class="${c&&c.ok?'mks-ok':'mks-no'}">${_cuIc(c&&c.ok?'tick':'close',14)}<bdi>${esc(String((c&&c.item)||''))}</bdi></li>`).join('')}</ul>`:''}</div>
      <div class="mks-amt">${_money(x.price)}</div>
      ${can?`<div class="mks-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_mksCkOpen',x.id,'booked')}">${esc(t(x.status==='booked'?'mksCkMove':'mksCkBook'))}</button><button type="button" class="btn-sm btn-primary" data-on-click="${_on('_mksCkOpen',x.id,'done')}">${esc(t('mksCkDoneBtn'))}</button><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_mksCkOpen',x.id,'cancelled')}">${esc(t('cancelBtn'))}</button></div>`:''}
    </div>`;
}
function _mkChecksHtml(){
  const V=_mks().ck,w=_mksWait(V,'checks');if(w)return w;
  const L=_mksCkShown(),all=V.L.items;
  return`<div class="filter-bar">${listToolbar({key:'mksck',pills:_mksPills('ck',MKS_CKF,f=>all.filter(x=>_mksCkIn(x,f)).length),csv:L.length?_on('_mksCsv','ck'):''})}</div>
    ${L.length?`<div class="mks-list">${L.slice(0,V.n).map(_mksCkRow).join('')}</div>${_mksMore('ck',L.length)}`:`<div class="mks-meta mks-none">${esc(t('mksCkNone'))}</div>`}${all.length<(Number(V.L.total)||0)?`<div class="mks-meta">${esc(t('lsNofM').replace('{0}',all.length).replace('{1}',Number(V.L.total)))}</div>`:''}`;
}
// One pop-up for the three steps: Book (a day), Done (the checklist: each line an item and whether it passed), Cancel.
function _mksCkOpen(id,act){
  const V=_mks().ck,x=V.L&&V.L.items.find(y=>String(y.id)===String(id));if(!x)return;
  if(!_mksCan()){toast(t('mksErrForbidden'),'error');return;}
  const today=_ksaDayOf(new Date().toISOString())||new Date().toISOString().slice(0,10);
  const f={booked_for:String(x.booked_for||x.preferred_date||today).slice(0,10),note:''};
  const rows=act==='done'?MKS_CK_ITEMS.map(k=>({item:t(k),ok:true})):[];
  _mksPopOpen({k:'check',id:x.id,act,x,f,rows},act==='booked'?'mks-f-booked_for':act==='done'?'mks-ck-i0':'mks-f-note');
  _mks().pop.snap=_mksSnap(_mks().pop);
}
function _mksCkBody(P){
  const dis=P.busy?' disabled':'',x=P.x;
  const rows=P.act!=='done'?'':`<div class="mks-h" id="mks-ck-h">${esc(t('mksCkList'))}</div>
    <div class="mks-ckrows" role="group" aria-labelledby="mks-ck-h">${P.rows.map((r,i)=>`<div class="mks-ckrow"><input type="checkbox" aria-label="${esc(_mksT('mksCkOk',i+1))}"${r.ok?' checked':''}${dis} data-on-change="${_on('_mksCkRowIn',i,'ok',_P('checked'))}"><input type="text" id="mks-ck-i${i}" maxlength="80" dir="auto" aria-label="${esc(_mksT('mksCkItem',i+1))}" value="${esc(r.item)}"${dis} data-on-input="${_on('_mksCkRowIn',i,'item',_P('value'))}"><button type="button" class="btn-sm btn-muted" aria-label="${esc(_mksT('mksCkDel',i+1))}"${dis} data-on-click="${_on('_mksCkRowDel',i)}">&times;</button></div>`).join('')}</div>
    ${P.rows.length<30?`<button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_mksCkRowAdd')}"${dis}>${esc(t('mksCkAdd'))}</button>`:''}`;
  return{t:_mksT('mksCkTitle',x.listing_title||'#'+x.listing_id),
    body:`<div class="mks-meta">${esc([x.customer_name,_money(x.price,{isolate:false}),_mksT('mksCkWant',x.preferred_date?shortDate(String(x.preferred_date).slice(0,10)):'—')].filter(Boolean).join(' · '))}</div>
      ${P.act==='booked'?`<div class="mks-grid"><div class="form-group"><label for="mks-f-booked_for">${esc(t('mksCkDay'))}</label><input id="mks-f-booked_for" type="date" dir="ltr" value="${esc(P.f.booked_for)}"${dis} data-on-change="${_on('_mksPopF','booked_for',_P('value'))}"></div></div>`:''}
      ${rows}
      ${_mksFld('note','mksCkNote',{max:300,area:2})}`,
    acts:`<button type="button" class="btn-secondary" data-on-click="${_on('_mksPopClose')}"${dis}>${esc(t(P.act==='cancelled'?'mksCkKeep':'cancelBtn'))}</button><button type="button" class="${P.act==='cancelled'?'btn-red':'btn-primary'}" id="mks-ck-go" data-on-click="${_on('_mksCkSave')}"${P.busy?' disabled aria-busy="true"':''}>${esc(t(P.act==='booked'?'mksCkBook':P.act==='done'?'mksCkDoneBtn':'mksCkCancelBtn'))}</button>`};
}
function _mksCkRowIn(i,k,v){const P=_mks().pop;if(!P||!P.rows||!P.rows[i])return;P.rows[i][k]=k==='ok'?!!v:String(v??'');}
function _mksCkRowDel(i){const P=_mks().pop;if(!P||!P.rows)return;P.rows.splice(i,1);_mksPopDraw();}
function _mksCkRowAdd(){const P=_mks().pop;if(!P||!P.rows||P.rows.length>=30)return;P.rows.push({item:'',ok:true});_mksPopDraw();const i=document.getElementById('mks-ck-i'+(P.rows.length-1));if(i)try{i.focus();}catch(_){}}
async function _mksCkSave(){
  const M=_mks(),P=M.pop;if(!P||P.k!=='check'||P.busy)return;
  if(_roNow()){_roRefusal();return;}
  const p={},note=String(P.f.note||'').trim();
  if(note.length>300)return _mksPopErr(_mksT('mksErrInput',t('mksCkNote')),'mks-f-note');
  if(note)p.note=note;
  if(P.act==='booked'){const d=String(P.f.booked_for||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return _mksPopErr(_mksT('mksErrInput',t('mksCkDay')),'mks-f-booked_for');p.booked_for=d;}
  if(P.act==='done'){
    const L=P.rows.map(r=>({item:String(r.item||'').trim(),ok:!!r.ok})).filter(r=>r.item);
    if(!L.length||L.some(r=>r.item.length>80))return _mksPopErr(t('mksCkNeedList'),'mks-ck-i0');
    p.checklist=L;
  }
  P.busy=true;P.err='';_mksPopDraw();
  const r=await _mksRpc('staff_market_check_set',{p_request:Number(P.id),p_action:P.act,p});
  if(M.pop!==P)return;
  P.busy=false;
  if(_mksRefused(r,P)){_mksPopDraw();if(/MKT_STATE|MKT_GONE/.test(String((r.error&&r.error.message)||'')))_mkChecksLoad(true).then(_mksPaint);return;}
  const row=r.data&&r.data.request,V=M.ck;
  if(row&&row.id!=null&&V.L)V.L={...V.L,items:V.L.items.map(y=>String(y.id)===String(row.id)?row:y)};else _mkChecksLoad(true).then(_mksPaint);
  const msg=_lgw(()=>_mksT(MKS_CKDONE[P.act],P.x.listing_title||'#'+P.x.listing_id));
  logAction(msg,{k:'market',e:'market_check_requests',id:String(P.id)});
  toast(msg,'success');
  M.pop=null;_mksPopDraw();_mksCount();_mksPaint();
}

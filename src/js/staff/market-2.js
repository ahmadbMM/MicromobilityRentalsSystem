// ── The registry ──
const MK_VIEWS=['needs','listings','held','reports','sellers','stolen','shops','ours','commission','checks','settings','cats'];
// Two named groups (ui30, item 12): the moderation work first, the business's own pages second; the group's views in a second row.
const MK_GROUPS=[['mod','mkGMod',['needs','listings','held','reports','sellers','stolen']],['biz','mkGBiz',['shops','ours','commission','checks','cats','settings']]];
const MK_VL={needs:'mkVNeeds',listings:'mkVListings',held:'mkVHeld',reports:'mkVReports',sellers:'mkVSellers',stolen:'mkVStolen',shops:'mkVShops',ours:'mkVOurs',commission:'mkVCom',checks:'mkVChecks',settings:'mkVSet',cats:'mkVCats'};
const MK_VN={held:'held',reports:'reports',shops:'shops_pending',commission:'commission_due',checks:'checks'}; // a view's waiting number: a key of S._mkCounts
const MK_ST={draft:'mkStDraft',live:'mkStLive',held:'mkStHeld',reserved:'mkStReserved',sold:'mkStSold',expired:'mkStExpired',hidden:'mkStHidden',deleted:'mkStDeleted'};
const MK_KIND={private:'mkKPrivate',shop:'mkKShop',company:'mkKCompany'};
const MK_HOLD={words:'mkHWords',serial:'mkHSerial',stolen:'mkHStolen',reports:'mkHReports',staff:'mkHStaff'};
const MK_COND={new:'mkCNew',excellent:'mkCExcellent',good:'mkCGood',fair:'mkCFair',parts:'mkCParts'};
const MK_FACT={brand:'mkFBrand',model:'mkFModel',year:'mkFYear',frame_size:'mkFFrame',wheel_size:'mkFWheel',size:'mkFSize',for_whom:'mkFFor'};
const MK_WHOM={men:'mkWMen',women:'mkWWomen',unisex:'mkWUnisex',kids:'mkWKids'};
const MK_DECL={complete:'mkDComplete',unmodified:'mkDUnmod',speed_25:'mkDSpeed',charger:'mkDCharger'};
const MK_RSN={prohibited:'mkRProhibited',counterfeit:'mkRCounterfeit',stolen:'mkRStolen',misleading:'mkRMisleading',scam:'mkRScam',abuse:'mkRAbuse',spam:'mkRSpam',other:'mkROther'};
const MK_RST={open:'mkRsOpen',actioned:'mkRsActioned',dismissed:'mkRsDismissed'};
// A listing's history (market_events), in the desk's words: every action the database writes against a listing (its own,
// a report's, and its conversations': read by staff, WhatsApp shared, a block and its end). An action it may add later
// and that is not named here shows as the database wrote it.
const MK_EV={publish:'mkPublished',hold:'mkStHeld',release:'mkEvRelease',hide:'mkStHidden',restore:'mkEvRestore',check:'mkChecked',uncheck:'mkEvUncheck',edit:'mkEvEdit',company_save:'mkEvEdit',
  reserve:'mkStReserved',unreserve:'mkEvUnreserve',sold:'mkStSold',unsold:'mkEvUnsold',renew:'mkEvRenew',expire:'mkStExpired',delete:'mkStDeleted',report:'mkHReports',report_set:'mkEvReportSet',commission:'mkVCom',
  thread_read:'mkEvThreadRead',wa_share:'mkWaShared',block:'mkBlocked',unblock:'mkEvUnblock',serial_ok:'mkSnYes',serial_no:'mkSnNo',serial_undo:'mkSnUndo',shop_logo:'mkEvLogo'};
// Why a listing is hidden: what staff pick [key, its name on this screen], and the sentence its seller reads, in English
// and Arabic (the website shows hidden_reason as written, and a seller reads one of the two). "Other" is the note alone.
const MK_WHY=[['item','mkWhyItem','This item may not be sold on the Marketplace.','لا يُسمح ببيع هذا المنتج في السوق.'],
  ['fake','mkWhyFake','Counterfeit or copied items are not allowed.','لا يُسمح بالمنتجات المقلدة أو المنسوخة.'],
  ['owner','mkWhyOwner','We could not confirm that this item is yours.','لم نتمكن من التأكد من ملكيتك لهذا المنتج.'],
  ['wrong','mkWhyWrong','The listing does not describe the item as it is.','الإعلان لا يصف المنتج كما هو.'],
  ['rules','mkWhyRules','This listing breaks the Marketplace rules.','هذا الإعلان يخالف قواعد السوق.'],
  ['dup','mkWhyDup','This item is already listed.','هذا المنتج معروض في إعلان آخر.'],
  ['contact','mkWhyContact','Listings may not contain links or phone numbers.','لا يُسمح بالروابط أو أرقام الهواتف في الإعلان.'],
  ['other','mkWhyOther','','']];
const MK_RSN_WHY={prohibited:'item',counterfeit:'fake',stolen:'owner',misleading:'wrong',scam:'rules',abuse:'rules',spam:'rules'}; // a report's reason, as the reason to hide for
const MK_HIDEABLE=['live','reserved','held','sold','expired'];
// The refusals of the staff functions (the contract's section 6), by the code before the colon.
const MK_ERR={MKT_STATE:'mkErrState',MKT_GONE:'mkErrGone',BAD_INPUT:'mkErrInput',FORBIDDEN:'mkErrRight',MKT_STOLEN:'mkErrStolen'};
const MK_DONE={hide:'mkDoneHide',restore:'mkDoneRestore',release:'mkDoneRelease',check:'mkDoneCheck',uncheck:'mkDoneUncheck'};
const MK_RDONE={dismissed:'mkDoneDismiss',actioned:'mkDoneAction',open:'mkDoneReopen'};
const MK_SDONE={note:'mkDoneNote',strike:'mkDoneStrike',unstrike:'mkDoneUnstrike',suspend:'mkDoneSuspend',restore:'mkDoneUnsuspend',met:'mkDoneMet',unmet:'mkDoneUnmet'};
// The Kingdom's cities a listing carries (the contract's section 1): the key, then its English and Arabic names. Arabic
// and Urdu screens read the Arabic name, the others the English one (as the website does). "Another city" is not a
// name: it is said in the language on screen (mkCityOther).
const MK_CITY={jeddah:['Jeddah','جدة'],riyadh:['Riyadh','الرياض'],makkah:['Makkah','مكة المكرمة'],madinah:['Madinah','المدينة المنورة'],dammam:['Dammam','الدمام'],khobar:['Al Khobar','الخبر'],
  dhahran:['Dhahran','الظهران'],taif:['Taif','الطائف'],tabuk:['Tabuk','تبوك'],buraydah:['Buraydah','بريدة'],unaizah:['Unaizah','عنيزة'],hail:['Hail','حائل'],abha:['Abha','أبها'],
  'khamis-mushait':['Khamis Mushait','خميس مشيط'],jazan:['Jazan','جازان'],najran:['Najran','نجران'],'al-bahah':['Al Bahah','الباحة'],bisha:['Bisha','بيشة'],yanbu:['Yanbu','ينبع'],
  rabigh:['Rabigh','رابغ'],thuwal:['Thuwal','ثول'],kaec:['King Abdullah Economic City','مدينة الملك عبدالله الاقتصادية'],jubail:['Jubail','الجبيل'],'al-ahsa':['Al Ahsa','الأحساء'],
  qatif:['Qatif','القطيف'],'hafar-al-batin':['Hafar Al Batin','حفر الباطن'],'al-kharj':['Al Kharj','الخرج'],arar:['Arar','عرعر'],sakaka:['Sakaka','سكاكا'],alula:['AlUla','العلا'],other:[]};
// S._mk: the view (the address may have set it before the part came), each list with its own read, and the one pop-up.
function _mkM(){
  const M=S._mk=S._mk||{};
  if(!M.ok){
    M.ok=1;M.view=MK_VIEWS.includes(M.view)?M.view:'listings';
    Object.assign(M,{q:'',f:{status:'',kind:'',sport:'',city:''},L:{rows:null,total:0,err:false,busy:false,at:0,seq:0},H:{rows:null,err:false,busy:false,at:0},
      R:{rows:null,f:'open',err:false,busy:false,at:0,seq:0},P:{rows:null,total:0,f:'',q:'',err:false,busy:false,at:0,seq:0},cats:null,catAt:0,catBusy:false,pop:null,wr:false,s2:{}});
  }
  return M;
}
// May this account change the Marketplace: People's edit right (the database asks _staff_mod('market', true) again).
function _mkCan(){return _editOk('market')&&!_roNow();}
function _mkArName(){return S.lang==='ar';} // a text kept in Arabic and English only is read in English by an Urdu reader (the owner, 2026-12-25)
function _mkCity(k){if(k==='other')return t('mkCityOther');const c=_own(MK_CITY,k)?MK_CITY[k]:null;return c?c[_mkArName()?1:0]:String(k||'');}
function _mkCatRow(slug){const C=_mkM().cats;return C&&_own(C,slug)?C[slug]:null;}
function _mkCat(slug){const c=_mkCatRow(slug);return c?String((_mkArName()?c.name_ar:c.name_en)||c.name_en||slug):String(slug||'');}
function _mkSportOf(slug){const c=_mkCatRow(slug);return c?String(c.parent||c.slug):String(slug||'').split('-')[0];}
function _mkWhen(at){return at?fmtStamp(at):'';}
function _mkDay(v){const d=String(v||'').slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(d)?shortDate(d):'';}
function _mkName(x){return'#'+(x&&x.id!=null?x.id:'')+(x&&x.title?' '+String(x.title).slice(0,60):'');}
// A photo's address: a seller's is a name in the market bucket (public read; its small copy is <name>.w480.<ext>),
// MicroMobility's own is a /media/market/... path the website serves (its small copy is ?w=640: /media knows 640 and 1280).
function _mkImg(n,small){
  n=String(n||'');if(!n)return'';
  if(n.charAt(0)==='/')return PAY_WEB+n+(small?'?w=640':'');
  return SUPABASE_URL+'/storage/v1/object/public/market/'+(small?n.replace(/\.(jpg|webp)$/,'.w480.$1'):n);
}
// A small copy that is not there: the full one once, then no picture.
function _on_mkImg(event,el){const f=el.getAttribute('data-full');if(f){el.removeAttribute('data-full');el.src=f;}else el.classList.add('mk-img-off');}
function _mkThumb(n,cls){return n?`<img class="${cls}" src="${esc(_mkImg(n,1))}" data-full="${esc(_mkImg(n))}" alt="" loading="lazy" decoding="async" data-on-error="${_on('_on_mkImg',_EV,_EL)}">`:`<span class="${cls} mk-th-no">${_artIcon('camera',16)}</span>`;}
function _mkPill(st){return`${_pill(_stTone('mk-p-'+esc(st)),esc(t(MK_ST[st]||'mkStDraft')),'mk-pill mk-p-'+esc(st))}`;}
function _mkTags(x){
  const n=Number(x.reports_open)||0;
  return _mkPill(x.status)+(x.status==='held'&&x.hold_reason?`<span class="mk-chip mk-c-warn">${esc(t(MK_HOLD[x.hold_reason]||'mkStHeld'))}</span>`:'')
    +(n?`<span class="mk-chip mk-c-warn">${esc(t('mkRepN').replace('{0}',n))}</span>`:'')+(x.checked_at?`<span class="mk-chip mk-c-ok">${esc(t('mkChecked'))}</span>`:'');
}
function _mkKv(l,v){return v==null||v===''?'':`<div class="mk-kv"><span>${esc(l)}</span><b>${v}</b></div>`;}
function _mkBtn(cls,label,...h){return`<button type="button" class="btn-sm ${cls}" data-on-click="${_on(...h)}"${_mkM().wr?' disabled':''}>${esc(label)}</button>`;}
// A refusal in the desk's words; a state that moved under the page is read again.
function _mkFail(r,ctx){
  const e=r&&r.error,c=String((e&&e.message)||'').split(':')[0].trim();
  if(e&&e.code==='READONLY')return; // the read-only notice has said why
  if(_own(MK_ERR,c)){toast(t(MK_ERR[c]),'error');if(c==='MKT_STATE'||c==='MKT_GONE'){_mkAfter();_mkSheetLoad();}}
  else _writeErr(r,ctx);
}
async function _mkUndo(fn,args){let u;try{u=await sb.rpc(fn,args);}catch(e){u={error:e};}if(u&&u.error){_writeErr(u,'market undo');return false;}_mkAfter();_mkSheetLoad();}
// After a write: the rail's number, the list on screen read again, the pop-up and the section drawn again.
function _mkAfter(){
  const M=_mkM();M.L.at=M.H.at=M.R.at=M.P.at=0;
  if(M.N)M.N.at=0;M.s2.shops=0; // Needs action keeps its own copies of the open reports and the shops waiting: read again when it is next opened
  _mkCount(true);
  const f=MK_LOAD[M.view];if(f)f(true);
  _mkPopDraw();_mkPaint();
}
// The categories' names (the table itself, under its policy): the sport filter and a row's product type.
async function _mkNamesLoad(){
  const M=_mkM();if(!sb||M.catBusy||(M.catAt&&Date.now()-M.catAt<(M.cats?6e5:6e4)))return;
  M.catBusy=true;M.catAt=Date.now();
  let r;try{r=await sb.from('market_categories').select('slug,parent,name_en,name_ar,sort').order('sort');}catch(e){r={error:e};}
  M.catBusy=false;
  if(r&&!r.error&&Array.isArray(r.data)){const o={};r.data.forEach(c=>{if(c&&c.slug)o[c.slug]=c;});M.cats=o;_mkPaint();}
}
// ── Listings ──
// staff_market_listings takes status, kind, q, limit and offset (20261121300100 reads nothing else). The sport and the
// city are applied here to the rows that came, 200 a read while either is set.
async function _mkListLoad(force,more){
  const M=_mkM(),L=M.L,F=M.f;
  if(!sb||(more&&(L.busy||!L.rows))||(!force&&!more&&L.at&&Date.now()-L.at<6e4))return;
  const seq=++L.seq,q=M.q.trim().slice(0,80),p={status:F.status||'all',limit:F.sport||F.city?200:100,offset:more?L.rows.length:0};
  if(F.kind)p.kind=F.kind;if(q)p.q=q;
  const key=JSON.stringify([p.status,p.kind,p.q,F.sport||'',F.city||'']); // what is asked for: the rows on screen answer L.key
  L.busy=true;L.at=Date.now();
  let r;try{r=await sb.rpc('staff_market_listings',{p});}catch(e){r={error:e};}
  if(seq!==L.seq)return; // a newer read is on its way
  L.busy=false;
  const d=r&&!r.error?r.data:null;
  if(d&&Array.isArray(d.items)){
    const add=more?d.items.filter(x=>!L.rows.some(y=>Number(y.id)===Number(x.id))):d.items;
    L.rows=more?L.rows.concat(add):add;L.err=false;L.key=key;
    L.total=more&&!add.length?L.rows.length:Math.max(Number(d.total)||0,L.rows.length);
  }else if(more)toast(t('errConnection'),'error'); // Show more that brought nothing says so; the rows read so far stay
  else{L.err=true;if(L.key!==key)L.rows=null;} // a search or a filter that could not be read shows the error with its retry, not the rows of the question before
  _mkListPaint();
}
function _mkListPaint(){const h=document.getElementById('mk-list');if(h&&_mkM().view==='listings'&&S.view==='staff'&&S.staffTab==='market')h.innerHTML=_mkListHtml();else if(_mkM().view==='listings')_mkPaint();}
function _mkLShown(R){
  const M=_mkM(),F=M.f;
  return(R||M.L.rows||[]).filter(x=>(!F.sport||_mkSportOf(x.category)===F.sport)&&(!F.city||x.city===F.city)&&(!F.kind||x.seller_kind===F.kind)&&(!F.status||x.status===F.status));
}
function _mkQ(v){const M=_mkM();M.q=String(v||'');clearTimeout(M.qT);M.qT=setTimeout(()=>_mkListLoad(true),300);}
function _mkF(k,v){const M=_mkM();if(!_own(M.f,k))return;M.f[k]=String(v||'');M.L.rows=null;_mkListLoad(true);renderMarket();}
function _mkFDone(){const M=_mkM();M.L.rows=null;_mkListLoad(true);renderMarket();}
function _mkMore(){_mkListLoad(false,true);_mkListPaint();}
function _mkRowHtml(x,acts){
  const id=Number(x.id),co=x.seller_kind==='company',who=co?t('mkKCompany'):(x.seller_kind==='shop'&&x.shop_name)||x.customer_name||'—';
  const sub=[co?'':esc(t(MK_KIND[x.seller_kind]||'mkKPrivate')),x.customer_phone?`<bdi dir="ltr">${esc(x.customer_phone)}</bdi>`:''].filter(Boolean).join(' · ');
  return`<div class="mk-row mk-st-${esc(x.status)}" data-lid="${id}">
    <button type="button" class="mk-row-open" data-on-click="${_on('_mkOpen',id)}">${_mkThumb(x.photo,'mk-th')}
      <span class="mk-r-main"><b dir="auto">${esc(x.title||t('mkNoTitle'))}</b><span class="mk-muted"><bdi dir="ltr">#${id}</bdi>${x.category?' · '+esc(_mkCat(x.category)):''}${x.city?' · '+esc(_mkCity(x.city)):''}</span></span>
      <span class="mk-r-who"><b><bdi>${esc(who)}</bdi></b><span class="mk-muted">${sub}</span></span>
      <span class="mk-r-amt">${x.price!=null?_money(x.price):''}</span>
      <span class="mk-r-tags">${_mkTags(x)}</span>
    </button>${acts?`<span class="mk-r-acts">${acts}</span>`:''}
  </div>`;
}
function _mkListHtml(){
  const M=_mkM(),L=M.L,F=M.f;
  if(!L.rows)return L.err?_loadErr(esc(t('errConnection')),_on('_mkListLoad',true)):skeletonList();
  const rows=_mkLShown(),more=L.rows.length<L.total;
  if(!rows.length&&!more)return _emptyState(esc(t(M.q.trim()||F.status||F.kind||F.sport||F.city?'mkNoMatch':'mkNoList')));
  return`<div class="am-meta mk-count">${esc(t('mkNList').replace('{0}',rows.length!==L.rows.length?rows.length:L.total))}</div><div class="mk-list">${rows.map(x=>_mkRowHtml(x)).join('')}</div>`
    +(more?`<div class="mk-more"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_mkMore')}"${L.busy?' disabled':''}>${esc(t('mkMore'))}</button></div>`:'');
}
function _mkListingsHtml(){
  const M=_mkM(),F=M.f;
  const opt=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`;
  const sel=(k,label,opts)=>_fField(esc(label),`<select aria-label="${esc(label)}" data-on-change="${_on('_mkF',k,_P('value'))}">${opts}</select>`);
  const sports=Object.values(M.cats||{}).filter(c=>!c.parent).sort((a,b)=>(Number(a.sort)||0)-(Number(b.sort)||0));
  const main=sel('status',t('colStatus'),opt('',t('filterAll'),!F.status)+Object.keys(MK_ST).map(k=>opt(k,t(MK_ST[k]),F.status===k)).join(''))
    +sel('kind',t('mkFKind'),opt('',t('filterAll'),!F.kind)+Object.keys(MK_KIND).map(k=>opt(k,t(MK_KIND[k]),F.kind===k)).join(''))
    +sel('sport',t('mkFSport'),opt('',t('filterAll'),!F.sport)+sports.map(c=>opt(c.slug,_mkCat(c.slug),F.sport===c.slug)).join(''))
    +sel('city',t('mkFCity'),opt('',t('filterAll'),!F.city)+Object.keys(MK_CITY).map(k=>opt(k,_mkCity(k),F.city===k)).join(''));
  return`<div class="filter-bar">${listToolbar({key:'mkl',q:{v:M.q,fn:_on('_mkQ',_P('value')),ph:t('mkSearch')},f:[main,'',_fS(()=>_mkM().f,'status kind sport city'),_mkFDone],views:'market',csv:M.L.rows&&M.L.rows.length?_on('_mkListCsv'):''})}</div><div id="mk-list">${_mkListHtml()}</div>`;
}
// A file holds every row the count above the list names: the pages not on screen yet are read to the end first, 200 a
// read, with the same status, kind and search (full review 2026-12-22, app31-3 and app32-8: the file held the first 100).
// Null when a read failed (said) or another file is being read.
async function _mkCsvRows(fn,p,rows,total,idk,args){ // args: the call's own arguments at an offset, for a function that takes no p
  const M=_mkM();if(M.csvBusy||!sb)return null;
  const all=rows.slice(),have=new Set(all.map(x=>String(x[idk])));let off=all.length;
  M.csvBusy=true;
  try{
    while(all.length<total){
      let r;try{r=await sb.rpc(fn,args?args(off):{p:{...p,limit:200,offset:off}});}catch(e){r={error:e};}
      if(args&&r&&r.error&&_rpcAbsent(r.error))break; // a database whose function takes no offset yet: the rows it gave
      const it=r&&!r.error&&r.data&&Array.isArray(r.data.items)?r.data.items:null;
      if(!it){toast(t('errConnection'),'error');return null;}
      if(!it.length)break;
      off+=it.length;it.forEach(x=>{const k=String(x[idk]);if(!have.has(k)){have.add(k);all.push(x);}});
    }
  }finally{M.csvBusy=false;}
  return all;
}
async function _mkListCsv(){
  const L0=_mkM().L;let rows=L0.rows||[];
  if(rows.length&&rows.length<L0.total){
    let k=null;try{k=JSON.parse(L0.key);}catch(_){}
    if(Array.isArray(k)){const p={status:k[0]||'all'};if(k[1])p.kind=k[1];if(k[2])p.q=k[2];rows=await _mkCsvRows('staff_market_listings',p,rows,L0.total,'id');if(!rows)return;}
  }
  const L=_mkLShown(rows);if(!L.length){toast(t('mkNoList'),'warning');return;}
  _downloadCsv('marketplace_listings.csv',[['#',t('mkFTitleCol'),t('colStatus'),t('mkFKind'),t('nameLabel'),t('phoneNum'),t('mkFSport'),t('mkFCity'),t('stoTotal'),t('mkRepCol')],
    ...L.map(x=>[Number(x.id),x.title||'',t(MK_ST[x.status]||'mkStDraft'),t(MK_KIND[x.seller_kind]||'mkKPrivate'),x.seller_kind==='shop'&&x.shop_name?x.shop_name:x.customer_name||'',x.customer_phone||'',x.category?_mkCat(x.category):'',x.city?_mkCity(x.city):'',x.price!=null?Number(x.price):'',Number(x.reports_open)||0])],t('mkTitle'));
}
// ── Held: by the blocked words, a serial number already on sale, reports, or a suspended seller ──
// 200 a read (the most the function gives): Show more reads the next 200, as Listings does, and a read again brings as
// many as were on screen (full review 2026-12-22, app31-5: the list stopped at 200 while its number counted them all).
async function _mkHeldLoad(force,more){
  const M=_mkM(),H=M.H;
  if(!sb||(more?(H.busy||!H.rows):(!force&&(H.busy||(H.at&&Date.now()-H.at<6e4)))))return;
  const seq=H.seq=(H.seq||0)+1; // a read forced by a write goes even while an older one is out, and that older answer is dropped
  H.busy=true;if(!more)H.at=Date.now();
  const want=more?H.rows.length+200:Math.max(200,(H.rows||[]).length),rows=more?H.rows.slice():[],have=new Set(rows.map(x=>Number(x.id)));
  let off=rows.length,total=0,ok=true,end=false;
  for(;;){
    let r;try{r=await sb.rpc('staff_market_listings',{p:{status:'held',limit:200,offset:off}});}catch(e){r={error:e};}
    if(seq!==H.seq)return;
    const d=r&&!r.error?r.data:null;
    if(!d||!Array.isArray(d.items)){ok=false;break;}
    total=Number(d.total)||0;off+=d.items.length;
    d.items.forEach(x=>{if(!have.has(Number(x.id))){have.add(Number(x.id));rows.push(x);}});
    if(!d.items.length||off>=total){end=true;break;}
    if(rows.length>=want)break;
  }
  H.busy=false;
  const was=H.sig;
  if(ok){H.rows=rows;H.err=false;H.total=end?rows.length:Math.max(total,rows.length);}
  else if(more)toast(t('errConnection'),'error'); // Show more that brought nothing says so; the rows read so far stay
  else H.err=true;
  H.sig=JSON.stringify([H.rows,H.err,H.total]);
  if((M.view==='held'||M.view==='needs')&&(force||more||H.sig!==was))_mkPaint();
}
function _mkHeldMore(){_mkHeldLoad(false,true);_mkPaint();}
function _mkHeldHtml(){
  const M=_mkM(),H=M.H,ed=_mkCan();
  if(!H.rows)return H.err?_loadErr(esc(t('errConnection')),_on('_mkHeldLoad',true)):skeletonList();
  if(!H.rows.length)return _emptyState(esc(t('mkNoHeld')));
  return`<div class="mk-list">${H.rows.map(_mkHeldRow).join('')}</div>`
    +(H.rows.length<(H.total||0)?`<div class="mk-more"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_mkHeldMore')}"${H.busy?' disabled':''}>${esc(t('mkMore'))}</button></div>`:'');
}
// One action a row (ui30, item 14): Release, and Hide in the row's menu.
function _mkHeldRow(x){
  const id=Number(x.id);
  return _mkRowHtml(x,_mkCan()?_mkBtn('btn-primary',t('mkRelease'),'_mkAct',id,'release')+_rowMenu('mkh:'+id,[{label:esc(t('mkHide')),danger:true,act:()=>_mkOpen(id,'hide')}],_mkName(x),_mkName(x)):'');
}
// ── One action on a listing (staff_market_listing_set): hide with its reason, restore, release, check, uncheck ──
function _mkRowOf(id){const M=_mkM();return(M.L.rows||[]).concat(M.H.rows||[]).find(x=>Number(x.id)===Number(id))||null;}
function _mkPut(d){
  const M=_mkM(),P=M.pop;
  [M.L.rows,M.H.rows].forEach(l=>(l||[]).forEach(x=>{if(Number(x.id)===Number(d.id)){x.status=d.status;x.hold_reason=d.hold_reason;x.checked_at=d.checked_at;x.updated_at=d.updated_at;}}));
  if(P&&P.t==='listing'&&P.id===Number(d.id))P.d=d;
}
// link: {rid} from a Hide chosen on a report, filled once the report is marked: that Hide's Undo opens the report again too.
async function _mkAct(id,act,note,link){
  const M=_mkM();if(M.wr||!_own(MK_DONE,act))return false;
  if(!_mkCan()){_roRefusal();return false;}
  const pd=M.pop&&M.pop.t==='listing'&&M.pop.id===Number(id)&&M.pop.d,was=_mkRowOf(id)||pd||{id},st0=(pd||was).status; // st0: the state it leaves, as last read (the pop-up's read is the newer one)
  M.wr=true;_mkPopDraw();_mkPaint();
  let r;try{r=await sb.rpc('staff_market_listing_set',{p_listing:Number(id),p_action:act,p_note:note||null});}catch(e){r={error:e};}
  M.wr=false;
  if(r&&r.error){_mkFail(r,'market listing '+act);_mkPopDraw();_mkPaint();return false;}
  const d=r.data&&r.data.listing,P=M.pop;
  if(d&&typeof d==='object')_mkPut(d);
  if(act==='hide'&&P&&P.t==='listing'&&P.id===Number(id)){P.mode='';P.bad='';}
  // Undo takes a hide back with Restore only where Restore puts the listing where it was (on sale, sold, expired). One
  // that was held or reserved would come back on sale, which nobody decided: that hide is logged with no Undo, and
  // Restore stays a button of its own. The state before is the database's own word when its event says it.
  const hev=act==='hide'&&d&&Array.isArray(d.events)?d.events.find(e=>e&&e.action==='hide'):null,from=(hev&&hev.detail&&hev.detail.status)||st0;
  const msg=_lgw(()=>t(MK_DONE[act]).replace('{0}',_mkName(d||was))),meta={k:'market',e:'market_listings',id:String(id)},back=act==='hide'?(['live','sold','expired'].includes(from)?'restore':''):{check:'uncheck',uncheck:'check'}[act];
  if(back&&link&&typeof link==='object')link.undo=true;
  if(back)pushUndo(msg,async()=>{
    if((await _mkUndo('staff_market_listing_set',{p_listing:Number(id),p_action:back,p_note:null}))===false)return false;
    if(link&&typeof link==='object'&&link.rid!=null)return _mkUndo('staff_market_report_set',{p_report:Number(link.rid),p_action:'open',p_note:null});
  },meta);else logAction(msg,meta);
  toast(msg,'success');
  _mkAfter();
  return true;
}
// ── The pop-up (one host, centred): a listing, a reported conversation, or a reason asked for ──
function _mkPopDraw(){
  const M=_mkM(),P=M.pop;let m=document.getElementById('mk-modal');
  if(!P){if(m){m.style.display='none';m.innerHTML='';m._mkP=null;}return;}
  if(!m){m=document.createElement('div');m.id='mk-modal';document.body.appendChild(m);}
  const o=P.t==='listing'?_mkSheetHtml(P):P.t==='thread'?_mkThreadHtml(P):P.t==='asseller'?_mkAsSellerHtml(P):_mkAskHtml(P);
  // The same pop-up drawn again (its read landed, a write, a photo picked) makes no second entrance and keeps its place.
  const same=m._mkP===P,b0=same?m.querySelector('.mk-pop-b'):null,y=b0?b0.scrollTop:0;m._mkP=P;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop${same?' mk-still':''}" data-on-click="${_on('_on_mkBg',_EV,_EL)}"><div class="confirm-box mk-box${P.t==='ask'?' mk-box-s':''}" role="dialog" aria-modal="true" aria-labelledby="mk-pop-t">
    <div class="mk-pop-h"><div class="mk-pop-t" id="mk-pop-t" dir="auto">${o.title}</div><button type="button" class="mk-x x-close" data-on-click="${_on('_mkPopClose')}" aria-label="${esc(t('closeBtn'))}">&times;</button></div>
    <div class="mk-pop-b">${o.body}</div>${o.acts?`<div class="mk-pop-a">${o.acts}</div>`:''}
  </div></div>`;
  if(y){const b=m.querySelector('.mk-pop-b');if(b)b.scrollTop=y;}
}
function _mkPopClose(){const M=_mkM();if(M.wr)return;M.pop=null;_mkPopDraw();}
function _on_mkBg(event,el){if(event.target===el)_mkPopClose();}
function _mkIn(k,v){const P=_mkM().pop;if(P&&(k==='why'||k==='note'||k==='val'))P[k]=String(v??'');}
// An account's own window, opened from a pop-up of this section: the pop-up goes first.
function _mkAcct(cid){const M=_mkM();M.pop=null;_mkPopDraw();openAccountHistory(String(cid));}
// o: {rid, why} when Hide came from a report (the report is then marked actioned, and its reason picks the reason offered).
function _mkOpen(id,mode,o){
  const M=_mkM();if(M.wr)return;
  M.pop={t:'listing',id:Number(id),d:null,err:'',mode:mode==='hide'&&_mkCan()?'hide':'',why:(o&&o.why)||'',note:'',rid:o&&o.rid!=null?Number(o.rid):null,ph:0,bad:''};
  _mkPopDraw();_mkSheetLoad();
}
async function _mkSheetLoad(){
  const P=_mkM().pop;if(!P||P.t!=='listing'||!sb)return;
  let r;try{r=await sb.rpc('staff_market_listing_get',{p_listing:P.id});}catch(e){r={error:e};}
  if(_mkM().pop!==P)return;
  if(r&&!r.error&&r.data&&typeof r.data==='object'&&!Array.isArray(r.data)){P.d=r.data;P.err='';if(P.mode==='hide'&&!MK_HIDEABLE.includes(P.d.status))P.mode='';}
  else if(!P.d)P.err=r&&!r.error?'gone':'net';
  _mkPopDraw();
}
function _mkMode(k){
  const P=_mkM().pop;if(!P||P.t!=='listing')return;
  if(k&&!_mkCan()){_roRefusal();return;}
  P.mode=k==='hide'?'hide':'';P.bad='';_mkPopDraw();
  if(P.mode)setTimeout(()=>{const s=document.getElementById('mk-why');if(s)try{s.focus();}catch(_){}},60);
}
function _mkPh(i){const P=_mkM().pop;if(!P||P.t!=='listing')return;P.ph=Number(i)||0;_mkPopDraw();const b=document.querySelector('#mk-modal .mk-gal-b.on');if(b)try{b.focus({preventScroll:true});}catch(_){}} // the photo picked keeps the focus through the redraw (the keyboard stays where it was)
// A seller as staff see them (StaffSeller): in a listing's pop-up.
function _mkSellerKv(s){
  const sus=s.status==='suspended',met=s.met_by_team?[esc(_mkDay(s.met_at)),s.met_by?`<bdi>${esc(s.met_by)}</bdi>`:''].filter(Boolean).join(' · ')||esc(t('mkMet')):'';
  return _mkKv(t('colStatus'),`${_pill(_stTone('mk-p-'+(sus?'hidden':'live')),(esc(t(sus?'mkSuspended':'mkSellerOk'))),'mk-pill mk-p-'+(sus?'hidden':'live'))}${s.established?'':` <span class="mk-chip">${esc(t('mkNewAcct'))}</span>`}`)
    +_mkKv(t('mkWhy'),sus&&s.suspended_reason?`<span dir="auto">${esc(s.suspended_reason)}</span>`:'')
    +_mkKv(t('mkStrikes'),`<bdi dir="ltr">${Number(s.strikes)||0}</bdi>`)+_mkKv(t('mkMet'),met)
    +_mkKv(t('mkStLive'),`<bdi dir="ltr">${Number(s.live)||0}</bdi>`)+_mkKv(t('mkStSold'),`<bdi dir="ltr">${Number(s.sold)||0}</bdi>`)
    +_mkKv(t('mkAcctSince'),esc(_mkDay(s.account_created_at)))+_mkKv(t('mkTerms'),esc(_mkWhen(s.terms_at)))
    +_mkKv(t('mkStaffNote'),s.staff_note?`<span dir="auto">${esc(s.staff_note)}</span>`:'');
}
function _mkSheetHtml(P){
  const d=P.d,ed=_mkCan(),off=_mkM().wr?' disabled':'';
  if(!d)return{title:`${esc(t('mkListing'))} <bdi dir="ltr">#${P.id}</bdi>`,body:P.err==='gone'?_emptyState(esc(t('mkErrGone'))):P.err?_loadErr(esc(t('errConnection')),_on('_mkSheetLoad')):skeletonList(),acts:''};
  const id=Number(d.id),st=d.status,co=d.seller_kind==='company',s=d.seller,h=d.shop,kv=_mkKv;
  const ltr=v=>`<bdi dir="ltr">${esc(v)}</bdi>`,usr=v=>`<bdi>${esc(v)}</bdi>`,txt=v=>`<span dir="auto">${esc(v)}</span>`;
  const ph=Array.isArray(d.photos)?d.photos:[],cur=Math.max(0,Math.min(P.ph|0,ph.length-1)),pn=i=>esc(t('mkPhotoN').replace('{0}',i+1).replace('{1}',ph.length));
  const gal=ph.length?`<div class="mk-gal"><a class="mk-gal-main" href="${esc(_mkImg(ph[cur]))}" target="_blank" rel="noopener noreferrer"><img src="${esc(_mkImg(ph[cur]))}" alt="${pn(cur)}"></a>${ph.length>1?`<div class="mk-gal-th">${ph.map((n,i)=>`<button type="button" class="mk-gal-b${i===cur?' on':''}" aria-label="${pn(i)}" aria-pressed="${i===cur}" data-on-click="${_on('_mkPh',i)}">${_mkThumb(n,'mk-gal-i')}</button>`).join('')}</div>`:''}</div>`
    :`<div class="mk-muted">${esc(t('mkNoPhotos'))}</div>`;
  const F=d.facts&&typeof d.facts==='object'?d.facts:{},D=d.declarations&&typeof d.declarations==='object'?d.declarations:{};
  const facts=Object.keys(MK_FACT).filter(k=>F[k]!=null&&F[k]!=='').map(k=>kv(t(MK_FACT[k]),k==='for_whom'&&_own(MK_WHOM,F[k])?esc(t(MK_WHOM[F[k]])):usr(F[k]))).join('');
  const decl=Object.keys(MK_DECL).filter(k=>D[k]===true).map(k=>t(MK_DECL[k])).join(' · ');
  const cat=(_mkArName()?d.category_name_ar:d.category_name_en)||d.category_name_en||_mkCat(d.category);
  const details=kv(t('mkPrice'),d.price!=null?_money(d.price)+(d.negotiable?' · '+esc(t('mkNegotiable')):''):'')
    +kv(t('mkCond'),d.condition?esc(_own(MK_COND,d.condition)?t(MK_COND[d.condition]):d.condition):'')+kv(t('mkCat'),esc(cat))+kv(t('mkFCity'),d.city?esc(_mkCity(d.city)):'')+facts
    +kv(t('mkSerial'),d.serial?`<bdi dir="ltr" class="mk-code">${esc(d.serial)}</bdi>`:'')+kv(t('mkDecl'),esc(decl))
    +kv(t('mkShownAs'),co?'':usr(d.display_as||t('mkKPrivate')))+kv(t('mkThreads'),co?'':ltr(Number(d.threads)||0))
    +kv(t('mkPublished'),esc(_mkWhen(d.published_at)))+kv(t('mkExpires'),esc(_mkWhen(d.expires_at)))
    +kv(t('mkStSold'),d.sold_at?esc(_mkWhen(d.sold_at))+(d.sold_price!=null?' · '+_money(d.sold_price):''):'')
    +kv(t('mkChecked'),d.checked_at?esc(_mkWhen(d.checked_at))+(d.checked_by?' · '+usr(d.checked_by):''):'')
    +kv(t('mkStHidden'),st==='hidden'&&d.hidden_at?esc(_mkWhen(d.hidden_at))+(d.hidden_by?' · '+usr(d.hidden_by):''):'')
    +kv(t('mkWhy'),st==='hidden'&&d.hidden_reason?txt(d.hidden_reason):'')+kv(t('mkUpdated'),esc(_mkWhen(d.updated_at)));
  const seller=co?`<div class="mk-muted">${esc(t('mkOwnListing'))}</div>`
    :kv(t('mkAcct'),d.customer_id?`<button type="button" class="mk-who" dir="auto" data-on-click="${_on('_mkAcct',d.customer_id)}">${esc(d.customer_name||'—')}</button>`:'')
      +kv(t('mkPhone'),d.customer_phone?ltr(d.customer_phone):'')
      +(h?kv(t('mkKShop'),usr(h.name_en||'')+(h.name_ar?' · '+usr(h.name_ar):''))+kv(t('mkCr'),h.cr_no?ltr(h.cr_no):'')+kv(t('mkVat'),h.vat_no?ltr(h.vat_no):''):'')
      +(s?_mkSellerKv(s):'')
      +(d.customer_id?`<div class="mk-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_mkSelGo',d.customer_id)}">${esc(t('mkToSeller'))}</button></div>`:'');
  const reps=(Array.isArray(d.reports)?d.reports:[]).map(r=>`<li><b>${esc(t(MK_RSN[r.reason]||'mkROther'))}</b> · ${esc(t(MK_RST[r.status]||'mkRsOpen'))} <span class="mk-muted">${esc(_mkWhen(r.created_at))}${r.reporter_name?` · <bdi>${esc(r.reporter_name)}</bdi>`:''}</span>${r.note?`<div dir="auto">${esc(r.note)}</div>`:''}</li>`).join('');
  const evs=(Array.isArray(d.events)?d.events:[]).map(e=>{
    const dt=e.detail&&typeof e.detail==='object'?e.detail:{},str=k=>typeof dt[k]==='string'?dt[k]:'';
    // Under the action: why it was held (and the blocked word found), what a report said and how it was decided, each in
    // the desk's words (the database keeps them as codes); otherwise the reason or the note as staff wrote it.
    const n=e.action==='hold'&&_own(MK_HOLD,dt.reason)?t(MK_HOLD[dt.reason])+(str('word')?': '+str('word'):'')
      :e.action==='report'&&_own(MK_RSN,dt.reason)?t(MK_RSN[dt.reason])
      :e.action==='report_set'&&_own(MK_RST,dt.status)?[t(MK_RST[dt.status]),str('note')].filter(Boolean).join(' · ')
      :str('reason')||str('note');
    const by=e.actor_kind==='staff'?String(e.actor||''):t(e.actor_kind==='system'?'mkBySystem':'mkByCustomer');
    return`<li><span class="mk-muted">${esc(_mkWhen(e.at))}</span> <b>${esc(_own(MK_EV,e.action)?t(MK_EV[e.action]):String(e.action||''))}</b>${by?` <span class="mk-muted">· <bdi>${esc(by)}</bdi></span>`:''}${n?`<div dir="auto">${esc(n)}</div>`:''}</li>`;}).join('');
  const sec=(title,inner,cls)=>inner?`<div class="mk-sec${cls?' '+cls:''}"><div class="mk-h">${esc(title)}</div>${inner}</div>`:'';
  let form='',acts='';
  if(P.mode==='hide'&&ed){
    const opt=(v,l)=>`<option value="${esc(v)}"${P.why===v?' selected':''}>${esc(l)}</option>`;
    form=`<div class="mk-form" role="group" aria-labelledby="mk-hide-h"><div class="mk-h" id="mk-hide-h">${esc(t('mkHideH'))}</div>
      <div class="form-group"><label for="mk-why">${esc(t('mkWhy'))}</label><select id="mk-why"${off} data-on-change="${_on('_mkIn','why',_P('value'))}">${opt('',t('mkWhyPick'))}${MK_WHY.map(w=>opt(w[0],t(w[1]))).join('')}</select></div>
      <div class="form-group"><label for="mk-note">${esc(t('mkNote'))}</label><textarea id="mk-note" rows="2" maxlength="160" dir="auto"${off} data-on-input="${_on('_mkIn','note',_P('value'))}">${esc(P.note)}</textarea></div>
      ${P.bad?`<div class="mk-bad" role="alert">${esc(t(P.bad))}</div>`:''}
      <div class="mk-acts"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_mkMode','')}"${off}>${esc(t('cancelBtn'))}</button><button type="button" class="btn-sm btn-red" data-on-click="${_on('_mkHideGo')}"${off}>${esc(t('mkHideGo'))}</button></div></div>`;
  }else if(ed){
    if(st==='held')acts+=_mkBtn('btn-primary',t('mkRelease'),'_mkAct',id,'release');
    if(st==='hidden')acts+=_mkBtn('btn-primary',t('mkRestore'),'_mkAct',id,'restore');
    if(d.checked_at)acts+=_mkBtn('btn-secondary',t('mkUncheck'),'_mkAct',id,'uncheck');
    else if(st==='live'||st==='reserved'||st==='held')acts+=_mkBtn('btn-secondary',t('mkCheck'),'_mkAct',id,'check');
    if(MK_HIDEABLE.includes(st))acts+=_mkBtn('btn-red',t('mkHide'),'_mkMode','hide');
  }
  const body=form+gal+`<div class="mk-tags">${_mkTags({status:st,hold_reason:d.hold_reason,checked_at:d.checked_at,reports_open:(Array.isArray(d.reports)?d.reports:[]).filter(r=>r.status==='open').length})}</div>
    <div class="mk-sec mk-kvs">${details}</div>${sec(t('mkSnPhoto'),_mkSnPair(d,ed))}${sec(t('mkTDesc'),d.description?`<p class="mk-text" dir="auto">${esc(d.description)}</p>`:'')}${sec(t('mkTFaults'),d.faults?`<p class="mk-text" dir="auto">${esc(d.faults)}</p>`:'')}
    ${sec(t('mkTSeller'),seller,'mk-kvs')}${sec(t('mkVReports'),reps?`<ul class="mk-tl">${reps}</ul>`:'')}${sec(t('mkTHistory'),evs?`<ul class="mk-tl">${evs}</ul>`:'')}`;
  return{title:`${esc(d.title||t('mkNoTitle'))} <bdi dir="ltr" class="mk-muted">#${id}</bdi>`,body,acts};
}
// ── Stolen numbers (store-payments-11; staff_market_serials, _serial_set and _serial_match of 20261226021000) ──
// The list of frame and serial numbers known to be stolen, and the listings whose number nobody has compared with its photo
// yet. Offered once the database has answered with the list; a database before it never shows the view.
async function _mkSnLoad(force){
  const M=_mkM(),N=M.sn=M.sn||{q:'',no:'',note:'',n:200,at:0,seq:0};
  if(!sb||N.gone||!force&&Date.now()-N.at<6e4)return;
  const seq=++N.seq;N.at=Date.now();
  let r;try{r=await sb.rpc('staff_market_serials',{p_q:N.q.trim()||null,p_limit:N.n,p_offset:0});}catch(e){r={error:e};}
  if(seq!==N.seq)return;
  const d=r&&!r.error?r.data:null;
  if(d&&Array.isArray(d.items)){N.d={items:d.items,total:Number(d.total)||0,waiting:Array.isArray(d.waiting)?d.waiting:[]};N.err=false;}
  else if(r&&r.error&&_mkAbsent(r.error))N.gone=true;
  else N.err=true;
  _mkPaint();
}
function _mkSnIn(k,v){
  const N=_mkM().sn;if(!N)return;N[k]=String(v||'');N.bad=false;
  if(k==='q'){clearTimeout(N.t);N.t=setTimeout(()=>_mkSnLoad(true),300);}
}
function _mkSnMore(){const N=_mkM().sn;N.n=500;_mkSnLoad(true);}
function _mkSnHtml(){
  const N=_mkM().sn,ed=_mkCan();
  if(!N||!N.d)return N&&N.err?_loadErr(esc(t('errConnection')),_on('_mkSnLoad',true)):skeletonList();
  const inp=(k,l,max,x)=>`<div class="form-group"><label for="mk-sn-${k}">${esc(t(l))}</label><input id="mk-sn-${k}" type="text" maxlength="${max}" autocomplete="off"${x||''} value="${esc(N[k])}" data-on-input="${_on('_mkSnIn',k,_P('value'))}"></div>`;
  const row=(main,sub,acts)=>`<div class="mk-sn"><div class="mk-sn-m">${main}<div class="mk-meta">${sub}</div></div>${acts?`<div class="mk-acts">${acts}</div>`:''}</div>`;
  const no=x=>`<b class="mk-code"><bdi dir="ltr">${esc(x)}</bdi></b>`,L=N.d.items;
  const wait=N.d.waiting.map(w=>row(`${no(w.serial)} <span dir="auto">${esc(w.title||t('mkNoTitle'))}</span>`,`<span>${_mkPill(w.status)}</span>`,_mkBtn('btn-secondary',t('mkReview'),'_mkOpen',Number(w.id)))).join('');
  return(ed?`<div class="mk-sn-add">${inp('no','mkSerial',40,' dir="ltr" spellcheck="false"'+(N.bad?' aria-invalid="true"':''))}${inp('note','mkNote',300,' dir="auto"')}${_mkBtn('btn-primary',t('lkAddGo'),'_mkSnAdd')}</div>${N.bad?`<div class="mk-bad" role="alert">${esc(t('mkSnBad'))}</div>`:''}`:'')
    +(wait?`<div class="mk-h">${esc(t('mkSnWait'))}</div>${wait}`:'')
    +`<div class="mk-h">${esc(t('mkVStolen'))}</div>${inp('q','mkSnFind',60)}`
    +(L.length?L.map(f=>row(`${no(f.serial)} ${f.cleared_at?`<span class="mk-chip">${esc(t('mkSnOff'))}</span>`:''}${f.source==='report'?`<span class="mk-chip mk-c-warn">${esc(t('mkHReports'))}</span>`:''}`,
      `<span>${esc(_mkWhen(f.cleared_at||f.added_at))} · <bdi>${esc(f.cleared_by||f.added_by||'')}</bdi></span>${f.note?`<span dir="auto">${esc(f.note)}</span>`:''}${f.cleared_note?`<span dir="auto">${esc(f.cleared_note)}</span>`:''}${(f.listings||[]).map(l=>`<button type="button" class="mk-who" dir="auto" data-on-click="${_on('_mkOpen',Number(l.id))}">${esc(_mkName(l))} · ${esc(t(MK_ST[l.status]||'mkStDraft'))}</button>`).join('')}`,
      ed&&!f.cleared_at?_mkBtn('btn-secondary',t('mkSnTake'),'_mkSnTake',Number(f.id)):'')).join(''):_emptyState(esc(t(N.q.trim()?'mkNoMatch':'mkSnNone'))))
    +(L.length<N.d.total&&N.n<500?`<div class="mk-more">${_mkBtn('btn-secondary',t('mkMore'),'_mkSnMore')}</div>`:'');
}
async function _mkSnSet(a,ctx){
  const M=_mkM();if(M.wr)return null;if(!_mkCan()){_roRefusal();return null;}
  M.wr=true;_mkPopDraw();_mkPaint();
  let r;try{r=await sb.rpc(ctx,a);}catch(e){r={error:e};}
  M.wr=false;
  if(r&&r.error){_mkFail(r,'market serial');_mkPopDraw();_mkPaint();return null;}
  return(r&&r.data)||{};
}
async function _mkSnAdd(){
  const N=_mkM().sn,no=N.no.replace(/\s+/g,'').toUpperCase();
  if(!/^[A-Z0-9-]{4,40}$/.test(no)||no.replace(/-/g,'').length<4){N.bad=true;_mkPaint();const i=document.getElementById('mk-sn-no');if(i)i.focus();return;}
  const d=await _mkSnSet({p_action:'add',p_serial:no,p_id:null,p_note:N.note.trim()||null},'staff_market_serial_set');if(!d)return;
  N.no=N.note='';_mkSnDone(_lgw(()=>t('mkSnAdded')+': '+no+(Number(d.held)?' · '+t('mkVHeld')+': '+d.held:'')),d.added&&d.item?{p_action:'clear',p_serial:null,p_id:Number(d.item.id),p_note:null}:null);
}
async function _mkSnTake(id){
  const f=_mkM().sn.d.items.find(x=>Number(x.id)===id);if(!f)return;
  if(await _mkSnSet({p_action:'clear',p_serial:null,p_id:id,p_note:null},'staff_market_serial_set'))_mkSnDone(_lgw(()=>t('mkSnOff')+': '+f.serial),{p_action:'add',p_serial:f.serial,p_id:null,p_note:f.note||null});
}
function _mkSnDone(msg,back){
  const m={k:'market',e:'market_serial_flags',id:msg};
  if(back)pushUndo(msg,()=>_mkUndo('staff_market_serial_set',back),m);else logAction(msg,m);
  toast(msg,'success');_mkAfter();if(_mkM().view!=='stolen')_mkSnLoad(true);
}
// The number beside its photo on a listing: staff say whether they match, and may take that back.
function _mkSnPair(d,ed){
  if(!d.serial||!d.serial_photo)return'';
  const u=esc(_mkImg(d.serial_photo)),b=(c,l,v)=>_mkBtn(c,t(l),'_mkSnMatch',v),by=d.serial_ok_by;
  return`<div class="mk-sn-pair"><a href="${u}" target="_blank" rel="noopener noreferrer"><img src="${u}" alt="${esc(t('mkSnPhoto'))}" loading="lazy"></a><div class="mk-sn-m"><b class="mk-code"><bdi dir="ltr">${esc(d.serial)}</bdi></b>
    ${by?`<span class="mk-chip ${d.serial_ok_at?'mk-c-ok':'mk-c-warn'}">${esc(t(d.serial_ok_at?'mkSnYes':'mkSnNo'))}</span> <span class="mk-muted"><bdi>${esc(by)}</bdi></span>`:''}
    ${ed&&!['draft','deleted'].includes(d.status)?`<div class="mk-acts">${by?b('btn-secondary','capUndo',null):b('btn-primary','mkSnYes',true)+b('btn-red','mkSnNo',false)}</div>`:''}</div></div>`;
}
async function _mkSnMatch(v){
  const P=_mkM().pop,d=P&&P.t==='listing'&&P.d;if(!d)return;
  const r=await _mkSnSet({p_listing:Number(d.id),p_match:v,p_serial:d.serial,p_photo:d.serial_photo,p_note:null},'staff_market_serial_match');if(!r)return;
  if(r.listing)_mkPut(r.listing);
  const msg=_lgw(()=>t(v==null?'mkSnUndo':v?'mkSnYes':'mkSnNo')+': '+d.serial+' · '+_mkName(d));logAction(msg,{k:'market',e:'market_listings',id:String(d.id)});toast(msg,'success');
  _mkAfter();if(_mkM().view!=='stolen')_mkSnLoad(true);
}
// Hide: the reason picked, as the sentence its seller reads in English and Arabic, then the note staff typed.
async function _mkHideGo(){
  const M=_mkM(),P=M.pop;if(!P||P.t!=='listing'||!P.d||M.wr)return;
  const w=MK_WHY.find(x=>x[0]===P.why),note=String(P.note||'').replace(/\s+/g,' ').trim();
  if(!w){P.bad='mkEWhy';_mkPopDraw();return;}
  if(w[0]==='other'&&note.length<3){P.bad='mkENote';_mkPopDraw();return;}
  const text=[w[2],w[3],note].filter(Boolean).join(' ').slice(0,300),rid=P.rid;
  P.bad='';
  const link={rid:null,undo:false};
  if(!(await _mkAct(P.id,'hide',text,link)))return;
  // one decision, one Undo: where the Hide has an Undo it opens the report again too; where it has none the report keeps its own
  if(rid!=null){P.rid=null;if(await _mkRep(rid,'actioned','hide: '+text,true,!!link.undo)&&link.undo)link.rid=rid;}
}
// ── Reports: the open ones first ──
// The 500 newest, then 200 a time by Show more; a read again brings as many as were on screen, as Held does (full review
// 2026-12-25, app31-5: the list and its file stopped at 500). noPg: a database whose function takes no offset yet.
async function _mkRepLoad(force,more){
  const M=_mkM(),R=M.R;
  if(!sb||(more?(R.busy||!R.rows):(!force&&(R.busy||(R.at&&Date.now()-R.at<6e4)))))return;
  const seq=++R.seq,f=R.f,a={p_status:f==='all'?null:f};
  R.busy=true;if(!more)R.at=Date.now();
  const want=more?R.rows.length+200:(R.rows||[]).length,rows=more?R.rows.slice():[],have=new Set(rows.map(x=>Number(x.id)));
  let off=rows.length,total=0,ok=true;
  for(;;){
    let r;try{r=await sb.rpc('staff_market_reports',off?{...a,p_limit:200,p_offset:off}:a);}catch(e){r={error:e};}
    if(seq!==R.seq)return;
    const d=r&&!r.error?r.data:null;
    if(!d||!Array.isArray(d.items)){
      if(off&&r&&r.error&&_rpcAbsent(r.error)){R.noPg=true;if(more)toast(t('dbPending'),'info');}else ok=false;
      break;
    }
    total=Number(d.total)||0;off+=d.items.length;
    d.items.forEach(x=>{if(!have.has(Number(x.id))){have.add(Number(x.id));rows.push(x);}});
    if(!d.items.length||off>=total)total=rows.length;
    if(rows.length>=total||rows.length>=want||R.noPg)break;
  }
  R.busy=false;
  const was=R.sig;
  if(ok){R.rows=rows;R.err=false;R.total=Math.max(total,rows.length);}
  else if(more)toast(t('errConnection'),'error'); // Show more that brought nothing says so; the rows read so far stay
  else R.err=true;
  R.sig=JSON.stringify([R.rows,R.err,R.total]);
  if(M.view==='reports'&&(force||more||R.sig!==was))_mkPaint();
}
function _mkRepMore(){_mkRepLoad(false,true);_mkPaint();}
async function _mkRepCsv(){
  const R=_mkM().R,f=R.f;let rows=R.rows||[];
  if(rows.length&&rows.length<(R.total||0)&&!R.noPg){rows=await _mkCsvRows('staff_market_reports',null,rows,R.total,'id',off=>({p_status:f==='all'?null:f,p_limit:200,p_offset:off}));if(!rows)return;}
  const L=rows.filter(x=>f==='all'||x.status===f);if(!L.length){toast(t('mkNoRep'),'warning');return;}
  _downloadCsv('marketplace_reports.csv',[['#',t('colDate'),t('colStatus'),t('mkRepCol'),t('mkListing'),t('mkRepBy'),t('mkRepAbout'),t('mkCsvNote')],
    ...L.map(x=>[Number(x.id),fmtStamp(x.created_at),t(MK_RST[x.status]||'mkRsOpen'),t(MK_RSN[x.reason]||'mkROther'),x.listing_id!=null?_mkName({id:x.listing_id,title:x.listing_title}):'',x.reporter_name||'',x.reported_name||'',x.note||''])],t('mkTitle'));
}
function _mkRepF(k){const R=_mkM().R;R.f=_own(MK_RST,k)?k:'all';R.rows=null;_mkRepLoad(true);renderMarket();}
function _mkRepOf(id){return(_mkM().R.rows||[]).find(x=>Number(x.id)===Number(id))||null;}
function _mkRepName(x){return x&&x.listing_id!=null?_mkName({id:x.listing_id,title:x.listing_title}):'#'+(x&&x.id!=null?x.id:'');}
function _mkRepRow(x){
  const ed=_mkCan(),id=Number(x.id),open=x.status==='open',thr=x.target==='thread',lid=x.listing_id!=null?Number(x.listing_id):null,tid=thr&&x.thread_id!=null?Number(x.thread_id):null;
  // Review (the conversation reported, else the listing) and every other decision in the row's menu (ui30, item 14: six buttons)
  const rv=tid!=null?['_mkThread',tid]:lid!=null?['_mkOpen',lid]:null;
  const items=[tid!=null&&lid!=null?{label:esc(t('mkOpenListing')),act:()=>_mkOpen(lid)}:null];
  if(ed&&open){
    items.push({label:esc(t('mkDismiss')),act:()=>_mkRep(id,'dismissed')});
    if(lid!=null&&MK_HIDEABLE.includes(x.listing_status))items.push({label:esc(t('mkHideGo')),act:()=>_mkOpen(lid,'hide',{rid:id,why:MK_RSN_WHY[x.reason]||''})});
    if(x.reported_id)items.push({label:esc(t('mkStrike')),act:()=>_mkAsk('strike',String(x.reported_id),id)},{label:esc(t('mkSuspend')),danger:true,act:()=>_mkAsk('suspend',String(x.reported_id),id)});
  }else if(ed)items.push({label:esc(t('mkReopen')),act:()=>_mkRep(id,'open')});
  const nm=_mkRepName(x),acts=(rv?_mkBtn(open?'btn-primary':'btn-secondary',t('mkReview'),...rv):'')+_rowMenu('mkr:'+id,items,nm,nm);
  const who=(cid,n,p)=>cid?`<button type="button" class="mk-who" dir="auto" data-on-click="${_on('_mkAcct',String(cid))}">${esc(n||'—')}</button>${p?` · <bdi dir="ltr">${esc(p)}</bdi>`:''}`:esc(n||'—');
  return`<div class="mk-rep mk-rs-${esc(x.status)}" data-rid="${id}">
    <div class="mk-rep-h">${_pill(_stTone('mk-p-r-'+esc(x.status)),esc(t(MK_RST[x.status]||'mkRsOpen')),'mk-pill mk-p-r-'+esc(x.status))}<span class="mk-chip">${esc(t(thr?'mkRTThread':'mkListing'))}</span><b>${esc(t(MK_RSN[x.reason]||'mkROther'))}</b><span class="mk-muted">${esc(_mkWhen(x.created_at))}</span></div>
    ${x.listing_id!=null?`<div class="mk-rep-l"><b dir="auto">${esc(x.listing_title||t('mkNoTitle'))}</b> <bdi dir="ltr" class="mk-muted">#${Number(x.listing_id)}</bdi>${x.listing_status?' '+_mkPill(x.listing_status):''}</div>`:''}
    ${x.note?`<p class="mk-text" dir="auto">${esc(x.note)}</p>`:''}
    <div class="mk-meta"><span>${esc(t('mkRepBy'))}: ${who(x.reporter_id,x.reporter_name,x.reporter_phone)}</span><span>${esc(t('mkRepAbout'))}: ${who(x.reported_id,x.reported_name,'')}</span>
      ${x.decided_at?`<span>${esc(t('mkDecided').replace('{0}',x.decided_by||'—').replace('{1}',_mkWhen(x.decided_at)))}${x.decision_note?` · <span dir="auto">${esc(x.decision_note)}</span>`:''}</span>`:''}</div>
    ${acts?`<div class="mk-acts">${acts}</div>`:''}
  </div>`;
}
function _mkReportsHtml(){
  const R=_mkM().R,C=S._mkCounts||{};
  const pill=(k,l,n)=>`<button type="button" class="filter-pill${R.f===k?' active':''}" aria-pressed="${R.f===k}" data-on-click="${_on('_mkRepF',k)}">${esc(l)}${_cnt(n)}</button>`;
  const head=`<div class="filter-bar">${listToolbar({key:'mkr',pills:`<span class="mk-pills">${pill('open',t('mkRsOpen'),Number(C.reports)||0)}${pill('actioned',t('mkRsActioned'))}${pill('dismissed',t('mkRsDismissed'))}${pill('all',t('filterAll'))}</span>`,views:'mkreports',csv:R.rows&&R.rows.length?_on('_mkRepCsv'):''})}</div>`;
  if(!R.rows)return head+(R.err?_loadErr(esc(t('errConnection')),_on('_mkRepLoad',true)):skeletonList());
  const L=R.rows.filter(x=>R.f==='all'||x.status===R.f).sort((a,b)=>(a.status==='open'?0:1)-(b.status==='open'?0:1)); // they come newest first; the open ones lead
  const more=R.rows.length<(R.total||0)&&!R.noPg;
  return head+(L.length?`<div class="mk-reps">${L.map(_mkRepRow).join('')}</div>`:more?'':_emptyState(esc(t(R.f==='open'?'mkNoRepOpen':'mkNoRep'))))
    +(more?`<div class="mk-more"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_mkRepMore')}"${R.busy?' disabled':''}>${esc(t('mkMore'))}</button></div>`:'');
}
// One decision on a report (staff_market_report_set): it changes the report only. quiet: the action that settled it has said so.
async function _mkRep(id,act,note,quiet,noUndo){
  const M=_mkM();if(M.wr||!_own(MK_RDONE,act))return false;
  if(!_mkCan()){_roRefusal();return false;}
  const x=_mkRepOf(id);
  M.wr=true;_mkPaint();
  let r;try{r=await sb.rpc('staff_market_report_set',{p_report:Number(id),p_action:act,p_note:note?String(note).slice(0,300):null});}catch(e){r={error:e};}
  M.wr=false;
  if(r&&r.error){_mkFail(r,'market report '+act);_mkPaint();return false;}
  const d=r.data&&r.data.report,msg=_lgw(()=>t(MK_RDONE[act]).replace('{0}',_mkRepName(d||x||{id}))),meta={k:'market',e:'market_reports',id:String(id)};
  if(d&&typeof d==='object'){ // the answer, at once: in the list (a second tap finds the report decided) and in a listing's pop-up that names it
    const put=l=>Array.isArray(l)?l.map(y=>Number(y.id)===Number(id)?d:y):l,P=M.pop;
    M.R.rows=put(M.R.rows);if(M.N)M.N.rows=put(M.N.rows);if(P&&P.t==='listing'&&P.d)P.d.reports=put(P.d.reports);
  }
  if(act!=='open'&&!noUndo)pushUndo(msg,()=>_mkUndo('staff_market_report_set',{p_report:Number(id),p_action:'open',p_note:null}),meta);else logAction(msg,meta); // noUndo: the Hide that settled it takes both back in one Undo
  if(!quiet)toast(msg,'success');
  _mkAfter();
  return true;
}
// A reported conversation: read only when staff open it, and only once it is reported (the database writes each read down).
function _mkThread(tid){const M=_mkM();if(M.wr)return;M.pop={t:'thread',id:Number(tid),d:null,err:''};_mkPopDraw();_mkThreadLoad();}
async function _mkThreadLoad(){
  const P=_mkM().pop;if(!P||P.t!=='thread'||!sb)return;
  P.err='';P.d=null;_mkPopDraw();
  let r;try{r=await sb.rpc('staff_market_thread',{p_thread:P.id});}catch(e){r={error:e};}
  if(_mkM().pop!==P)return;
  const e=r&&r.error,m=String((e&&e.message)||'');
  if(!e&&r&&r.data&&typeof r.data==='object'&&!Array.isArray(r.data)){P.d=r.data;logAction(_lgw(()=>t('mkLogThread').replace('{0}',_mkName({id:P.d.listing_id,title:P.d.listing_title}))),{k:'market',e:'market_threads',id:String(P.id)});}
  else P.err=e&&(String(e.code)==='42501'||/^FORBIDDEN/.test(m))?'mkErrThread':(e&&/^MKT_GONE/.test(m))||!e?'mkErrGone':'net';
  _mkPopDraw();
}
function _mkThreadHtml(P){
  const d=P.d,title=esc(t('mkThreadT'));
  if(!d)return{title,body:P.err==='net'?_loadErr(esc(t('errConnection')),_on('_mkThreadLoad')):P.err?_emptyState(esc(t(P.err))):skeletonList(),acts:''};
  const who=(l,p,wa)=>`<div class="mk-kv"><span>${esc(l)}</span><b>${p&&p.id?`<button type="button" class="mk-who" dir="auto" data-on-click="${_on('_mkAcct',String(p.id))}">${esc(p.name||'—')}</button>`:'—'}${p&&p.phone?` · <bdi dir="ltr">${esc(p.phone)}</bdi>`:''}${p&&p.shown_as?` · ${esc(t('mkShownAs'))}: <bdi>${esc(p.shown_as)}</bdi>`:''}${wa?` · ${esc(t('mkWaShared'))}: ${esc(_mkWhen(wa))}`:''}</b></div>`;
  const msgs=(Array.isArray(d.messages)?d.messages:[]).map(m=>`<li class="mk-msg mk-msg-${m.side==='seller'?'seller':'buyer'}"><span class="mk-msg-h"><b>${esc(t(m.side==='seller'?'mkTSeller':'mkBuyer'))}</b> <span class="mk-muted">${esc(_mkWhen(m.at))}</span></span><p class="mk-text" dir="auto">${esc(m.body||'')}</p></li>`).join('');
  const body=`<div class="mk-sec mk-kvs"><div class="mk-kv"><span>${esc(t('mkListing'))}</span><b><span dir="auto">${esc(d.listing_title||t('mkNoTitle'))}</span> <bdi dir="ltr" class="mk-muted">#${Number(d.listing_id)}</bdi></b></div>${who(t('mkBuyer'),d.buyer,d.buyer_wa_at)}${who(t('mkTSeller'),d.seller,d.seller_wa_at)}${d.blocked?`<div class="mk-tags"><span class="mk-chip mk-c-warn">${esc(t('mkBlocked'))}</span></div>`:''}</div>
    ${d.more?`<div class="mk-muted mk-msgs-more">${esc(t('mkMsgsMore'))}</div>`:''}${msgs?`<ol class="mk-msgs">${msgs}</ol>`:`<div class="mk-muted">${esc(t('mkNoMsgs'))}</div>`}`; // more: the database returned the newest messages only
  return{title,body,acts:d.listing_id!=null?_mkBtn('btn-secondary',t('mkOpenListing'),'_mkOpen',Number(d.listing_id)):''};
}
// ── Sellers: the accounts that list (and, searched for, any account: so one can be marked "met by our team") ──
async function _mkSelLoad(force,more){
  const M=_mkM(),P=M.P;
  if(!sb||(more&&(P.busy||!P.rows))||(!force&&!more&&P.at&&Date.now()-P.at<6e4))return;
  const seq=++P.seq,q=P.q.trim().slice(0,80),p={status:P.f||'all',limit:100,offset:more?P.rows.length:0};
  if(q)p.q=q;
  const key=JSON.stringify([p.status,p.q]); // as in Listings: the rows on screen answer P.key
  P.busy=true;P.at=Date.now();
  let r;try{r=await sb.rpc('staff_market_sellers',{p});}catch(e){r={error:e};}
  if(seq!==P.seq)return;
  P.busy=false;
  const d=r&&!r.error?r.data:null;
  if(d&&Array.isArray(d.items)){
    const add=more?d.items.filter(x=>!P.rows.some(y=>String(y.customer_id)===String(x.customer_id))):d.items;
    P.rows=more?P.rows.concat(add):add;P.err=false;P.key=key;
    P.total=more&&!add.length?P.rows.length:Math.max(Number(d.total)||0,P.rows.length);
  }else if(more)toast(t('errConnection'),'error');
  else{P.err=true;if(P.key!==key)P.rows=null;}
  _mkSelPaint();
}
function _mkSelPaint(){const h=document.getElementById('mk-sel-list');if(h&&_mkM().view==='sellers'&&S.view==='staff'&&S.staffTab==='market')h.innerHTML=_mkSelListHtml();else if(_mkM().view==='sellers')_mkPaint();}
function _mkSelQ(v){const P=_mkM().P;P.q=String(v||'');clearTimeout(P.qT);P.qT=setTimeout(()=>_mkSelLoad(true),300);}
function _mkSelF(k){const P=_mkM().P;P.f=k==='ok'||k==='suspended'?k:'';P.rows=null;_mkSelLoad(true);renderMarket();}
function _mkSelMore(){_mkSelLoad(false,true);_mkSelPaint();}
function _mkSelOf(cid){const M=_mkM(),d=M.pop&&M.pop.t==='listing'&&M.pop.d;return(M.P.rows||[]).find(x=>String(x.customer_id)===String(cid))||(d&&d.seller&&String(d.seller.customer_id)===String(cid)?d.seller:null);}
// A listing's seller, opened in Sellers: the view, searched for that account.
function _mkSelGo(cid){const M=_mkM();if(M.wr)return;M.pop=null;_mkPopDraw();M.view='sellers';M.P.q=String(cid);M.P.f='';M.P.rows=null;_pushNav();_mkSelLoad(true);renderMarket();}
function _mkSelRow(s){
  const ed=_mkCan(),cid=String(s.customer_id),sus=s.status==='suspended',met0=s._met!=null?s._met:s.met_by_team,nm=String(s.name||cid);
  // Strikes, on sale, sold and open reports as small figures; the dates moved to View as seller (ui30, item 14)
  const fig=(n,l,warn)=>`<span class="mk-chip${warn&&n?' mk-c-warn':''}">${esc(l)} <b>${n}</b></span>`;
  const menu=_rowMenu('mks:'+cid,[ed?{label:esc(t(met0?'mkUnmetQ':'mkMet')),act:()=>_mkMet(cid,!met0)}:null,ed?{label:esc(t('mkStaffNote')),act:()=>_mkAsk('note',cid)}:null,
    ed?{label:esc(t('mkStrike')),act:()=>_mkAsk('strike',cid)}:null,ed&&Number(s.strikes)>0?{label:esc(t('mkUnstrike')),act:()=>_mkSeller(cid,'unstrike')}:null,
    ed?(sus?{label:esc(t('mkUnsuspend')),act:()=>_mkSeller(cid,'restore')}:{label:esc(t('mkSuspend')),danger:true,act:()=>_mkAsk('suspend',cid)}):null],nm,nm);
  return`<div class="mk-sel${sus?' mk-sel-off':''}" data-cid="${esc(cid)}">
    <div class="mk-sel-h"><button type="button" class="mk-who" dir="auto" data-on-click="${_on('_mkAcct',cid)}">${esc(s.name||'—')}</button>${s.phone?`<bdi dir="ltr" class="mk-muted">${esc(s.phone)}</bdi>`:''}${_pill(_stTone('mk-p-'+(sus?'hidden':'live')),(esc(t(sus?'mkSuspended':'mkSellerOk'))),'mk-pill mk-p-'+(sus?'hidden':'live'))}${s.established?'':`<span class="mk-chip">${esc(t('mkNewAcct'))}</span>`}${s.shop_name?`<span class="mk-chip">${esc(t('mkKShop'))}: <bdi>${esc(s.shop_name)}</bdi></span>`:''}${met0?`<span class="mk-chip mk-c-ok">${esc(t('mkMet'))}</span>`:''}</div>
    <div class="mk-tags mk-sel-figs">${fig(Number(s.strikes)||0,t('mkStrikes'),1)}${fig(Number(s.live)||0,t('mkStLive'))}${fig(Number(s.sold)||0,t('mkStSold'))}${fig(Number(s.reports_open)||0,t('mkRepCol'),1)}</div>
    ${(sus&&s.suspended_reason)||s.staff_note?`<div class="mk-meta">${sus&&s.suspended_reason?`<span>${esc(t('mkWhy'))}: <span dir="auto">${esc(s.suspended_reason)}</span>${s.suspended_at?' · '+esc(_mkWhen(s.suspended_at)):''}</span>`:''}${s.staff_note?`<span class="mk-sel-note">${esc(t('mkStaffNote'))}: <span dir="auto">${esc(s.staff_note)}</span></span>`:''}</div>`:''}
    <div class="mk-acts">${_mkBtn('btn-secondary',t('mkAsSeller'),'_mkAsSeller',cid)}${menu}</div>
  </div>`;
}
// ── View as seller (ui30, best practice 30): what this seller sees of their listings, read only, inside staff. Nothing is
// signed in as them and the website is not touched: staff_market_listings (q = the account's id) read by this account,
// shown as the seller's own page groups them; the look is written to History's log like a reported conversation read.
const MK_AS_ORDER=['live','reserved','held','draft','sold','expired','hidden'];
function _mkAsSeller(cid){
  const M=_mkM();if(M.wr)return;
  const s=_mkSelOf(cid);
  M.pop={t:'asseller',cid:String(cid),s,d:null,err:''};_mkPopDraw();_mkAsSellerLoad();
}
async function _mkAsSellerLoad(){
  const P=_mkM().pop;if(!P||P.t!=='asseller'||!sb)return;
  P.err='';P.d=null;_mkPopDraw();
  let r;try{r=await sb.rpc('staff_market_listings',{p:{status:'all',q:P.cid,limit:200,offset:0}});}catch(e){r={error:e};}
  if(_mkM().pop!==P)return;
  const d=r&&!r.error?r.data:null;
  if(d&&Array.isArray(d.items)){
    P.d=d.items.filter(x=>String(x.customer_id)===P.cid&&x.status!=='deleted');
    logAction(_lgw(()=>t('mkLogAsSeller').replace('{0}',String((P.s&&P.s.name)||P.cid))),{k:'market',e:'market_sellers',id:P.cid});
  }else P.err='net';
  _mkPopDraw();
}
function _mkAsSellerHtml(P){
  const s=P.s||{},title=esc(t('mkAsSellerT').replace('{0}',String(s.name||P.cid)));
  const note=`<div class="mk-as-note" role="note">${esc(t('mkAsSellerNote'))}</div>`;
  if(!P.d)return{title,body:note+(P.err?_loadErr(esc(t('errConnection')),_on('_mkAsSellerLoad')):skeletonList()),acts:''};
  const facts=`<div class="mk-sec mk-kvs">${_mkKv(t('mkStrikes'),String(Number(s.strikes)||0))}${_mkDay(s.account_created_at)?_mkKv(t('mkAcctSince'),esc(_mkDay(s.account_created_at))):''}${s.terms_at?_mkKv(t('mkTerms'),esc(_mkWhen(s.terms_at))):''}${s.status==='suspended'?_mkKv(t('colStatus'),esc(t('mkSuspended'))):''}</div>`;
  const by=st=>P.d.filter(x=>x.status===st);
  const groups=MK_AS_ORDER.map(st=>{const L=by(st);return L.length?`<div class="mk-as-g"><div class="mk-h">${esc(t(MK_ST[st]))} <span class="mk-muted">${L.length}</span></div>
    <div class="mk-as-list">${L.map(x=>`<div class="mk-as-row">${_mkThumb(x.photo,'mk-th')}<span class="mk-r-main"><b dir="auto">${esc(x.title||t('mkNoTitle'))}</b><span class="mk-muted"><bdi dir="ltr">#${Number(x.id)}</bdi>${x.category?' · '+esc(_mkCat(x.category)):''}${x.expires_at&&(st==='live'||st==='reserved')?' · '+esc(t('mksOuUntil').replace('{0}',_mkDay(x.expires_at))):''}</span></span><span class="mk-r-amt">${x.price!=null?_money(x.price):''}</span>${x.status==='held'&&x.hold_reason?`<span class="mk-chip mk-c-warn">${esc(t(MK_HOLD[x.hold_reason]||'mkStHeld'))}</span>`:''}</div>`).join('')}</div></div>`:'';}).join('');
  return{title,body:note+facts+(groups||_emptyState(esc(t('mkNoList')))),acts:`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_mkPopClose')}">${esc(t('closeBtn'))}</button>`};
}
function _mkSelListHtml(){
  const P=_mkM().P;
  if(!P.rows)return P.err?_loadErr(esc(t('errConnection')),_on('_mkSelLoad',true)):skeletonList();
  if(!P.rows.length)return _emptyState(esc(t(P.q.trim()||P.f?'mkNoMatch':'mkNoSel')));
  return`<div class="am-meta mk-count">${esc(P.rows.length<P.total?t('lsNofM').replace('{0}',P.rows.length).replace('{1}',P.total):t('mkNSel').replace('{0}',P.total))}</div><div class="mk-sels">${P.rows.map(_mkSelRow).join('')}</div>`
    +(P.rows.length<P.total?`<div class="mk-more"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_mkSelMore')}"${P.busy?' disabled':''}>${esc(t('mkMore'))}</button></div>`:'');
}
function _mkSellersHtml(){
  const P=_mkM().P;
  const pill=(k,l)=>`<button type="button" class="filter-pill${P.f===k?' active':''}" aria-pressed="${P.f===k}" data-on-click="${_on('_mkSelF',k)}">${esc(l)}</button>`;
  return`<div class="filter-bar">${listToolbar({key:'mkp',q:{v:P.q,fn:_on('_mkSelQ',_P('value')),ph:t('mkSelSearch')},pills:pill('',t('filterAll'))+pill('ok',t('mkSellerOk'))+pill('suspended',t('mkSuspended')),csv:P.rows&&P.rows.length?_on('_mkSelCsv'):''})}</div><div id="mk-sel-list">${_mkSelListHtml()}</div>`;
}
async function _mkSelCsv(){
  const P=_mkM().P;let L=P.rows||[];if(!L.length){toast(t('mkNoSel'),'warning');return;}
  if(L.length<P.total){ // every seller the count names, not only the pages on screen (_mkCsvRows)
    let k=null;try{k=JSON.parse(P.key);}catch(_){}
    if(Array.isArray(k)){const p={status:k[0]||'all'};if(k[1])p.q=k[1];L=await _mkCsvRows('staff_market_sellers',p,L,P.total,'customer_id');if(!L)return;}
  }
  _downloadCsv('marketplace_sellers.csv',[[t('nameLabel'),t('phoneNum'),t('colStatus'),t('mkStrikes'),t('mkStLive'),t('mkStSold'),t('mkRepCol'),t('mkMet'),t('mkAcctSince'),t('mkStaffNote')],
    ...L.map(s=>[s.name||'',s.phone||'',t(s.status==='suspended'?'mkSuspended':'mkSellerOk'),Number(s.strikes)||0,Number(s.live)||0,Number(s.sold)||0,Number(s.reports_open)||0,s.met_by_team?(_mkDay(s.met_at)||t('mkMet')):'',_mkDay(s.account_created_at),s.staff_note||''])],t('mkTitle'));
}
// The tick keeps what was just chosen while the write is on its way (_met), and goes back when it is refused.
function _mkMet(cid,on){const s=_mkSelOf(cid);if(s)s._met=!!on;_mkSeller(cid,on?'met':'unmet').then(ok=>{if(s)delete s._met;if(!ok)_mkPaint();});}
// A reason (a strike, a suspension) or the staff note, asked for in the pop-up. rid: the report it settles.
function _mkAsk(kind,cid,rid){
  const M=_mkM();if(M.wr)return;
  if(!_mkCan()){_roRefusal();return;}
  const s=_mkSelOf(cid),r=rid!=null?_mkRepOf(rid):null;
  M.pop={t:'ask',kind:kind==='note'||kind==='suspend'?kind:'strike',cid:String(cid),rid:rid!=null?Number(rid):null,name:String((s&&s.name)||(r&&r.reported_name)||cid),val:kind==='note'?String((s&&s.staff_note)||''):'',bad:''};
  _mkPopDraw();
}
function _mkAskHtml(P){
  const note=P.kind==='note',off=_mkM().wr?' disabled':'';
  return{title:esc(t(note?'mkAskNote':P.kind==='suspend'?'mkAskSuspend':'mkAskStrike').replace('{0}',P.name)),
    body:`<div class="form-group"><label for="mk-ask-v">${esc(t(note?'mkStaffNote':'mkWhy'))}</label><textarea id="mk-ask-v" rows="3" maxlength="${note?1000:300}" dir="auto"${off} data-on-input="${_on('_mkIn','val',_P('value'))}">${esc(P.val)}</textarea></div>${P.bad?`<div class="mk-bad" role="alert">${esc(t(P.bad))}</div>`:''}`,
    acts:`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_mkPopClose')}"${off}>${esc(t('cancelBtn'))}</button><button type="button" class="btn-sm ${P.kind==='suspend'?'btn-red':'btn-primary'}" data-on-click="${_on('_mkAskGo')}"${off}>${esc(t(note?'saveBtn':P.kind==='suspend'?'mkSuspend':'mkStrike'))}</button>`};
}
async function _mkAskGo(){
  const M=_mkM(),P=M.pop;if(!P||P.t!=='ask'||M.wr)return;
  const v=String(P.val||'').trim(),note=P.kind==='note';
  if(!note&&v.length<3){P.bad='mkENote';_mkPopDraw();return;}
  P.bad='';
  if(!(await _mkSeller(P.cid,P.kind,note?(v||null):v.slice(0,300))))return;
  if(P.rid!=null)await _mkRep(P.rid,'actioned',P.kind+': '+v,true);
}
// One action on a seller (staff_market_seller_set): the note, a strike or one taken back, suspend and restore, met by our team.
async function _mkSeller(cid,act,note){
  const M=_mkM();if(M.wr||!_own(MK_SDONE,act))return false;
  if(!_mkCan()){_roRefusal();return false;}
  const was=_mkSelOf(cid);
  M.wr=true;_mkPopDraw();_mkPaint();
  let r;try{r=await sb.rpc('staff_market_seller_set',{p_customer:String(cid),p_action:act,p_note:note==null||note===''?null:String(note)});}catch(e){r={error:e};}
  M.wr=false;
  if(r&&r.error){_mkFail(r,'market seller '+act);_mkPopDraw();_mkPaint();return false;}
  const s=r.data&&r.data.seller,P=M.pop;
  if(s&&typeof s==='object'){
    M.P.rows=(M.P.rows||[]).map(x=>String(x.customer_id)===String(cid)?s:x);
    if(P&&P.t==='listing'&&P.d&&P.d.seller&&String(P.d.seller.customer_id)===String(cid))P.d.seller=s;
  }
  if(P&&P.t==='ask')M.pop=null; // the reason was for this
  const msg=_lgw(()=>t(MK_SDONE[act]).replace('{0}',String((s&&s.name)||(was&&was.name)||cid))),meta={k:'market',e:'market_sellers',id:String(cid)};
  const back=act==='note'?(was?'note':''):{strike:'unstrike',suspend:'restore',met:'unmet',unmet:'met'}[act];
  if(back)pushUndo(msg,()=>_mkUndo('staff_market_seller_set',{p_customer:String(cid),p_action:back,p_note:back==='note'?(was.staff_note||null):null}),meta);else logAction(msg,meta);
  toast(msg,'success');
  _mkAfter();
  return true;
}
// ── The panel: its head, the views, the body ──
// ── Needs action (ui30, best practice 30): what waits for the team in one place - the held listings, the open reports and
// the shops waiting for approval - each with its one action and menu, and a link to its full view.
async function _mkNeedsLoad(force){
  const M=_mkM(),N=M.N||(M.N={rows:null,err:false,busy:false,at:0,seq:0});
  _mkHeldLoad(force);if(_mkS2('shops'))_mkS2Load('shops',force);
  if(!sb||(!force&&(N.busy||(N.at&&Date.now()-N.at<6e4))))return;
  const seq=++N.seq;N.busy=true;N.at=Date.now();
  let r;try{r=await sb.rpc('staff_market_reports',{p_status:'open'});}catch(e){r={error:e};}
  if(seq!==N.seq)return;
  N.busy=false;
  const d=r&&!r.error?r.data:null;
  if(d&&Array.isArray(d.items)){N.rows=d.items;N.total=Number(d.total)||0;N.err=false;}else N.err=true;
  if(M.view==='needs')_mkPaint();
}
function _mkNeedsHtml(){
  const M=_mkM(),H=M.H,N=M.N||{},sh=_mkS2('shops')&&typeof _mks==='function'?_mks().sh:null;
  const sec=(k,l,n,body)=>`<section class="mk-need" aria-labelledby="mk-need-${k}"><div class="mk-need-h"><h2 id="mk-need-${k}">${esc(t(l))} <span class="tab-badge">${n}</span></h2><button type="button" class="btn-sm btn-muted" data-on-click="${_on('_mkView',k)}">${esc(t('mkSeeAll'))}</button></div>${body}</section>`;
  const held=H.rows?H.rows:null,reps=N.rows?N.rows.filter(x=>x.status==='open'):null,shops=sh&&sh.L?sh.L.filter(x=>x.status==='pending'):null;
  if(!held&&!reps)return(H.err&&N.err)?_loadErr(esc(t('errConnection')),_on('_mkNeedsLoad',true)):skeletonList();
  // put the open reports where Reports' own decisions look for them
  if(reps&&M.R.f==='open'&&!M.R.rows){M.R.rows=N.rows;M.R.total=N.total;}
  // a part that could not be read is never an all-clear: what did come is drawn, with Try again under it (full review 2026-12-22, app32-1)
  const bad=(H.err&&!held)||(N.err&&!reps)||!!(sh&&sh.err&&!shops);
  const out=(held&&held.length?sec('held','mkVHeld',Math.max(held.length,H.total||0),`<div class="mk-list">${held.map(_mkHeldRow).join('')}</div>`):'')
    +(reps&&reps.length?sec('reports','mkVReports',N.total>N.rows.length?N.total:reps.length,`<div class="mk-reps">${reps.map(_mkRepRow).join('')}</div>`):'')
    +(shops&&shops.length?sec('shops','mksShPending',shops.length,`<div class="mks-list">${shops.map(x=>`<div class="mks-row"><div class="mks-main"><span class="mks-name"><bdi>${esc(x.name_en||'')}</bdi>${x.name_ar?`<bdi>${esc(x.name_ar)}</bdi>`:''}</span><span class="mks-meta">${esc(_mkWhen(x.created_at))}</span></div><div class="mks-acts"><button type="button" class="btn-sm btn-primary" data-on-click="${_on('_mksShOpen',x.id)}">${esc(t('mkReview'))}</button></div></div>`).join('')}</div>`):'');
  if(bad)return out+_loadErr(esc(t('errConnection')),_on('_mkNeedsLoad',true));
  return out||(held&&reps&&(!sh||shops||sh.gone)?_emptyState(esc(t('mkNeedsNone')),{icon:'check'}):skeletonList()); // sh.gone: a database without the shops has none waiting
}
const MK_BODY={needs:_mkNeedsHtml,listings:_mkListingsHtml,held:_mkHeldHtml,reports:_mkReportsHtml,sellers:_mkSellersHtml,stolen:_mkSnHtml};
const MK_LOAD={needs:_mkNeedsLoad,listings:_mkListLoad,held:_mkHeldLoad,reports:_mkRepLoad,sellers:_mkSelLoad,stolen:_mkSnLoad};
// a view's own buttons beside the title (ui30, item 14: New listing and Add a sport moved here from inside the card)
const MK_HEAD={ours:()=>_mkS2('ours')&&_mksCan()&&!_mksWait(_mks().ou,'ours')&&!_mksWait(_mks().ca,'ours')?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on('_mksOuOpen',null)}">${esc(t('mksOuNew'))}</button>`:'',
  cats:()=>_mkS2('cats')&&_mksCan()&&!_mksWait(_mks().ca,'cats')?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on('_mksCaOpen','','')}">${esc(t('mksCaAddSport'))}</button>`:''};
// S2's views, by the seam's names only: [the body's markup, its load], or null while the two are not there.
function _mkS2(v){
  return v==='shops'?(typeof _mkShopsHtml==='function'&&typeof _mkShopsLoad==='function'?[_mkShopsHtml,_mkShopsLoad]:null)
    :v==='ours'?(typeof _mkOursHtml==='function'&&typeof _mkOursLoad==='function'?[_mkOursHtml,_mkOursLoad]:null)
    :v==='commission'?(typeof _mkComHtml==='function'&&typeof _mkComLoad==='function'?[_mkComHtml,_mkComLoad]:null)
    :v==='checks'?(typeof _mkChecksHtml==='function'&&typeof _mkChecksLoad==='function'?[_mkChecksHtml,_mkChecksLoad]:null)
    :v==='settings'?(typeof _mkSetHtml==='function'&&typeof _mkSetLoad==='function'?[_mkSetHtml,_mkSetLoad]:null)
    :v==='cats'?(typeof _mkCatsHtml==='function'&&typeof _mkCatsLoad==='function'?[_mkCatsHtml,_mkCatsLoad]:null):null;
}
// Our listings only while the website shows them (marketplace.company_on, round 2: ex-rental bikes are sold in the Store):
// hidden until the count says, and hidden while it says false; a database before round 2 does not say, and shows them.
function _mkViewOk(k){if(k==='ours'&&(!S._mkCounts||S._mkCounts.company_on===false))return false;if(k==='stolen'){const N=_mkM().sn;return!!(N&&N.d)||_mkM().view===k&&!(N&&N.gone);}return _own(MK_BODY,k)||!!_mkS2(k);}
// A view of S2's, opened: its load is asked (again after a minute, or at once when forced), and the section is drawn
// once it settles. The load itself never paints.
function _mkS2Load(v,force){
  const f=_mkS2(v),at=_mkM().s2;if(!f||(!force&&at[v]&&Date.now()-at[v]<6e4))return;
  at[v]=Date.now();
  let p;try{p=f[1](!!force);}catch(_){p=null;}
  Promise.resolve(p).then(_mkPaint,_mkPaint);
}
function _mkView(k){const M=_mkM();M.view=_mkViewOk(k)?k:'listings';_pushNav();renderMarket();}
// The public page is linked only while the website shows it (marketplace.on, as staff_market_counts says): before that
// its address may not be on the live website yet.
function _mkHead(v){return(_own(MK_HEAD,v)?MK_HEAD[v]():'')+(S._mkCounts&&S._mkCounts.on?`<a class="btn-sm btn-secondary mk-open" href="${esc(PAY_WEB+'/marketplace')}" target="_blank" rel="noopener noreferrer">${esc(t('mkOpenPage'))}</a>`:'');}
function renderMarket(){
  const el=document.getElementById('tab-market');if(!el)return;
  const M=_mkM();
  if(S._mkMode!=='full'){el.innerHTML=`${_secHead(esc(t('mkTitle')))}<div class="form-section ws-mt0">${_emptyState(esc(t('mkNoDb')))}</div>`;return;}
  if(!_mkViewOk(M.view))M.view='listings';
  const v=M.view,C=S._mkCounts||{};
  _mkCount();_mkNamesLoad();if(v!=='stolen'&&!M.sn)_mkSnLoad();
  if(_own(MK_LOAD,v))MK_LOAD[v]();else _mkS2Load(v);
  const a=document.activeElement,fid=a&&a.id&&el.contains(a)?a.id:'',pos=fid&&typeof a.selectionStart==='number'?[a.selectionStart,a.selectionEnd]:null; // a search in use
  const vn=k=>k==='needs'?(Number(C.held)||0)+(Number(C.reports)||0)+(_mkS2('shops')?Number(C.shops_pending)||0:0):k==='stolen'?M.sn&&M.sn.d?M.sn.d.waiting.length:0:Number(C[MK_VN[k]])||0;
  const tab=k=>{const n=vn(k);return`<button type="button" class="filter-pill${v===k?' active':''}" aria-pressed="${v===k}" data-mkv="${k}" data-on-click="${_on('_mkView',k)}">${esc(t(MK_VL[k]))}${n?` <span class="tab-badge">${n}</span>`:''}</button>`;};
  const G=MK_GROUPS.map(([g,l,vs])=>[g,l,vs.filter(_mkViewOk)]).filter(x=>x[2].length),grp=G.find(x=>x[2].includes(v))||G[0];
  const gtab=([g,l,vs])=>{const on=grp&&grp[0]===g,c=vs.includes('needs')?vn('needs'):vs.reduce((a,k)=>a+vn(k),0);return`<button type="button" class="filter-pill${on?' active':''}" aria-pressed="${!!on}" data-mk-grp="${g}" data-on-click="${_on('_mkView',vs[0])}">${esc(t(l))}${c?` <span class="tab-badge">${c}</span>`:''}</button>`;};
  let body;try{body=_own(MK_BODY,v)?MK_BODY[v]():_mkS2(v)[0]();}catch(e){console.error('marketplace view failed',e);body=_loadErr(esc(t('errSomethingWrong')),_on('_mkView',v));}
  el.innerHTML=`${_secHead(esc(t('mkTitle')),'',`<div class="mk-head-acts">${_mkHead(v)}</div>`,'mk-head')}
    <div class="filter-bar mk-views"><div class="filter-row sec-tabs cmy-nav mk-grp">${_srchPhone()?G.map(x=>x[2].map(tab).join('')).join(''):G.map(gtab).join('')}</div>${grp&&grp[2].length>1&&!_srchPhone()?`<div class="filter-row sec-tabs cmy-nav mk-sub">${grp[2].map(tab).join('')}</div>`:''}</div>
    <div class="form-section ws-mt0 mk-body mk-v-${v}">${body==null?'':body}</div>`;
  const f=fid&&document.getElementById(fid);if(f){try{f.focus({preventScroll:true});if(pos!=null&&f.setSelectionRange)f.setSelectionRange(pos[0],pos[1]);}catch(_){}}
}

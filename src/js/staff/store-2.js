function _stoSlug(s){
  let v=String(s||'').normalize('NFD').replace(_STO_MARKS,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  if(v&&!/^[a-z]/.test(v))v='p-'+v;
  return v.slice(0,60).replace(/-+$/,'');
}
// The store build's columns (CONTRACTS.md 2.1), kept in the editor as strings and lists the fields write into.
const STO_KS_IC={weight:'stoIcWeight',gears:'stoIcGears',brakes:'stoIcBrakes',wheel:'stoIcWheel',frame:'stoIcFrame',fork:'stoIcFork',tyre:'stoIcTyre',battery:'stoIcBattery',motor:'stoIcMotor',range:'stoIcRange',material:'stoIcMaterial',other:'stoIcOther'};
const STO_BOX_IC={bike:'stoIcBike',pedals:'stoIcPedals',tools:'stoIcTools',manual:'stoIcManual',charger:'stoIcCharger',battery:'stoIcBattery',lights:'stoIcLights',bell:'stoIcBell',reflectors:'stoIcReflectors',bag:'stoIcBag',bottle:'stoIcBottle',other:'stoIcOther'};
const STO_LMAX={keys:6,box:12,faq:8,sizes:12,goes:8,cmp:3,bun:3};
const _STO_GRIP='<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg>';
function _stoStr(o,k){const v=o&&typeof o==='object'?o[k]:null;return typeof v==='string'?v:'';}
function _stoPeSnap(P){return JSON.stringify([P.f,P.specs,P.images,P.vars.map(v=>[v.sku,v.size,v.color_en,v.color_ar,v.color_hex,v.price,v.active]),P.meta,P.keys,P.box,P.fit,P.faq,P.sizes,P.goes,P.cmp,P.bun,P.delVars,_spsSnap(P)]);}
function _stoPeOpen(id){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const O=_sto(),p=id?(O.prods||[]).find(x=>x.id===id):null;
  if(id&&!p)return;
  const sp=p&&Array.isArray(p.specs)?p.specs:[],arr=x=>Array.isArray(x)?x:[],g=_stoStr;
  const meta=p&&p.image_meta&&typeof p.image_meta==='object'&&!Array.isArray(p.image_meta)?p.image_meta:{},fit=(p&&p.fit)||{},bun=(p&&p.bundle)||{};
  const cm=x=>x&&typeof x==='object'?[x.min==null?'':String(x.min),x.max==null?'':String(x.max)]:['',''];
  S._stoPe={id:p?p.id:_opId(),isNew:!p,name0:p?p.name_en:'',slugTouched:!!p,busy:false,up:0,added:[],removed:[],delVars:[],err:'',ret:document.activeElement,open:{},drag:null,
    f:{slug:p?p.slug:'',category:p?p.category:_stoCatDef(),brand:(p&&p.brand)||'',name_en:p?p.name_en:'',name_ar:(p&&p.name_ar)||'',tagline_en:(p&&p.tagline_en)||'',tagline_ar:(p&&p.tagline_ar)||'',
      description_en:(p&&p.description_en)||'',description_ar:(p&&p.description_ar)||'',price:p?String(p.price):'',compare_at:p&&p.compare_at!=null?String(p.compare_at):'',ship_ksa:p?!!p.ship_ksa:true,published:p?!!p.published:false,sort:p?String(p.sort||0):'0',
      kind:p&&p.kind==='gift_card'?'gift_card':'item',condition:p&&p.condition==='certified'?'certified':'new',warranty:p&&p.warranty_months!=null?String(p.warranty_months):'',
      catalog_model:(p&&p.catalog_model)||'',sale_from:(p&&p.sale_from)||'',sale_to:(p&&p.sale_to)||'',fleet:p&&p.fleet_bike_id?String(p.fleet_bike_id):''},
    specs:sp.map(s=>({ek:(s&&s.en&&s.en[0])||'',ev:(s&&s.en&&s.en[1])||'',ak:(s&&s.ar&&s.ar[0])||'',av:(s&&s.ar&&s.ar[1])||''})),
    images:((p&&p.images)||[]).slice(),
    meta:Object.fromEntries(Object.entries(meta).filter(([,m])=>m&&typeof m==='object').map(([u,m])=>[u,{alt_en:g(m,'alt_en'),alt_ar:g(m,'alt_ar'),colour:g(m,'colour')}])),
    keys:arr(p&&p.key_specs).map(x=>({icon:STO_KS_IC[g(x,'icon')]?g(x,'icon'):'other',en:g(x,'en'),ar:g(x,'ar')})),
    box:arr(p&&p.box).map(x=>({icon:STO_BOX_IC[g(x,'icon')]?g(x,'icon'):'other',en:g(x,'en'),ar:g(x,'ar')})),
    fit:{fe:g(fit.fit,'en'),fa:g(fit.fit,'ar'),se:g(fit.size,'en'),sa:g(fit.size,'ar'),be:g(fit.best,'en'),ba:g(fit.best,'ar')},
    faq:arr(p&&p.faq).map(x=>({qe:g(x&&x.q,'en'),qa:g(x&&x.q,'ar'),ae:g(x&&x.a,'en'),aa:g(x&&x.a,'ar')})),
    sizes:arr(p&&p.sizes).map(x=>{const[h0,h1]=cm(x&&x.height),[c0,c1]=cm(x&&x.chest),[w0,w1]=cm(x&&x.waist);return{size:g(x,'size'),h0,h1,c0,c1,w0,w1};}),
    goes:arr(p&&p.goes_with).slice(),cmp:arr(p&&p.compare_with).slice(),bun:{items:arr(bun.items).slice(),price:bun.price!=null?String(bun.price):''},
    vars:(p?_stoVarsOf(p.id):[]).map(v=>({id:v.id,isNew:false,sku:v.sku||'',size:v.size||'',color_en:v.color_en||'',color_ar:v.color_ar||'',color_hex:v.color_hex||'',price:v.price!=null?String(v.price):'',stock:Number(v.stock)||0,active:!!v.active,delta:''}))};
  _spsPeInit(S._stoPe,p); // SPM-S2: the new fields, the staff-only ones, a new product's category template
  S._stoPe.snap=_stoPeSnap(S._stoPe);
  // the staff-only rows and the categories are read again as it opens (another admin may have changed them; the editor
  // takes what arrives into the fields not changed yet, and the save checks the category against them)
  _stoPeDraw();_stoCatsLoad();_stoKeysLoad();_spsLoad(true);_stoCategoriesLoad(true);
  if(!p)_stoFocusLater('sto-pe','sto-pe-name_en');
}
// The /bikes models a bike in the store can name (F12: "See it in the store" on that model's page)
async function _stoCatsLoad(){
  const O=_sto();if(!sb||O.cats||O.catBusy)return;
  O.catBusy=true;let r;try{r=await sb.from('catalog_models').select('id,brand,name').order('brand').order('name');}catch(e){r={error:e};}
  O.catBusy=false;O.cats=r.error?[]:(r.data||[]);
  if(S._stoPe)_stoPeDraw();
}
function _stoPeClose(sure){
  const P=S._stoPe;if(P&&P.busy)return; // not while saving: the photos it removes are the ones the save is writing into the product
  // What was typed and not saved is asked about first, as the Marketplace pop-up does (_mksPopClose; full review 2026-12-22:
  // a tap on the backdrop dropped the whole product and removed its uploaded photos with no question).
  if(P&&sure!==true&&((P.snap!=null&&P.snap!==_stoPeSnap(P))||(P.added&&P.added.length))){
    confirmDialog({title:t('lvTitle'),body:esc(t('lvBody')),confirmLabel:t('leaveNoSaveBtn'),confirmClass:'btn-red',cancelLabel:t('accKeepEditing'),onConfirm:()=>_stoPeClose(true)});
    return;
  }
  S._stoPe=null;_stoPeDraw();
  if(P&&P.added.length)_catStorageRemove(P.added); // photos uploaded for an edit that was not saved
  if(P&&P.ret&&P.ret.focus)try{P.ret.focus();}catch(_){}
}
function _on__stoPeBg(event,el){if(event.target===el)_stoPeClose();}
function _stoPeSec(k){const P=S._stoPe;if(!P)return;P.open[k]=!P.open[k];_stoPeDraw();}
function _stoPeDraw(){
  const P=S._stoPe;let m=document.getElementById('sto-pe');
  if(!P){if(m){m.style.display='none';m.innerHTML='';}return;}
  if(!m){m=document.createElement('div');m.id='sto-pe';document.body.appendChild(m);}
  const f=P.f,O=_sto(),pv=v=>`value="${esc(v)}"`;
  const inp=(k,l,max,o)=>{o=o||{};return`<div class="form-group${o.cls?' '+o.cls:''}"><label for="sto-pe-${k}">${esc(t(l))}</label><input id="sto-pe-${k}" type="${o.type||'text'}"${o.type==='number'?` inputmode="decimal" min="0" step="${o.step||'0.01'}"`:` maxlength="${max}"`}${o.dir?` dir="${o.dir}"`:''}${o.ph?` placeholder="${esc(o.ph)}"`:''} autocomplete="off" value="${esc(f[k])}"${o.hint?` aria-describedby="sto-pe-${k}-h"`:''} data-on-input="${_on("_stoPeIn",k,_P("value"))}">${o.hint?`<span class="sto-fhint" id="sto-pe-${k}-h">${esc(t(o.hint))}</span>`:''}</div>`;};
  const area=(k,l,max,dir)=>`<div class="form-group"><label for="sto-pe-${k}">${esc(t(l))}</label><textarea id="sto-pe-${k}" rows="4" maxlength="${max}"${dir?` dir="${dir}"`:''} data-on-input="${_on("_stoPeIn",k,_P("value"))}">${esc(f[k])}</textarea></div>`;
  const chk=(k,l)=>`<label class="sto-chk" for="sto-pe-${k}"><input type="checkbox" id="sto-pe-${k}"${f[k]?' checked':''} data-on-change="${_on("_stoPeIn",k,_P("checked"))}"> <span>${esc(t(l))}</span></label>`;
  const sel=(k,l,opts)=>`<div class="form-group"><label for="sto-pe-${k}">${esc(t(l))}</label><select id="sto-pe-${k}" data-on-change="${_on("_stoPeIn",k,_P("value"))}">${opts.map(([v,w])=>`<option value="${esc(v)}"${f[k]===v?' selected':''}>${esc(w)}</option>`).join('')}</select></div>`;
  const del=(fn,a,b,l)=>`<button type="button" class="btn-sm btn-muted" aria-label="${esc(l)}" data-on-click="${_on(fn,a,b)}">&times;</button>`;
  // a field of one of the store build's lists (key specs, the box, the FAQ, the sizes): _stoPeL(list, row, key, value)
  const li=(list,i,k,lbl,max,o)=>{o=o||{};const v=P[list][i][k];return o.area?`<textarea rows="2" maxlength="${max}"${o.dir?` dir="${o.dir}"`:''}${o.ph?` placeholder="${esc(o.ph)}"`:''} aria-label="${esc(lbl)}" data-on-input="${_on("_stoPeL",list,i,k,_P("value"))}">${esc(v)}</textarea>`
    :`<input type="${o.num?'number':'text'}"${o.num?' inputmode="numeric" min="50" max="230" step="1"':` maxlength="${max}"`}${o.dir?` dir="${o.dir}"`:''}${o.ph?` placeholder="${esc(o.ph)}"`:''} aria-label="${esc(lbl)}" ${pv(v)} data-on-input="${_on("_stoPeL",list,i,k,_P("value"))}">`;};
  const add=(list,l)=>P[list].length>=STO_LMAX[list]?'':`<button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_stoPeLAdd",list)}">${esc(t(l))}</button>`;
  const sec=(k,l,n,body)=>`<div class="sto-pe-sec"><button type="button" class="sto-pe-sh" aria-expanded="${!!P.open[k]}" data-on-click="${_on("_stoPeSec",k)}"><span>${esc(t(l))}</span>${n?`<span class="tab-badge">${n}</span>`:''}${_cuIc(P.open[k]?'minus':'plus',16)}</button>${P.open[k]?`<div class="sto-pe-sb">${body()}</div>`:''}</div>`;
  const cats=_stoCatOpts(f.category); // the database's categories (spm-s1), the six built-ins while they are read
  const specs=P.specs.map((s,i)=>`<div class="sto-spec">
      <input type="text" maxlength="40" aria-label="${esc(t('stoSpecKeyEn').replace('{0}',i+1))}" placeholder="${esc(t('stoSpecKeyPh'))}" value="${esc(s.ek)}" data-on-input="${_on("_stoPeSpec",i,'ek',_P("value"))}">
      <input type="text" maxlength="80" aria-label="${esc(t('stoSpecValEn').replace('{0}',i+1))}" placeholder="${esc(t('stoSpecValPh'))}" value="${esc(s.ev)}" data-on-input="${_on("_stoPeSpec",i,'ev',_P("value"))}">
      <input type="text" maxlength="40" dir="rtl" aria-label="${esc(t('stoSpecKeyAr').replace('{0}',i+1))}" value="${esc(s.ak)}" data-on-input="${_on("_stoPeSpec",i,'ak',_P("value"))}">
      <input type="text" maxlength="80" dir="rtl" aria-label="${esc(t('stoSpecValAr').replace('{0}',i+1))}" value="${esc(s.av)}" data-on-input="${_on("_stoPeSpec",i,'av',_P("value"))}">
      <button type="button" class="btn-sm btn-muted" aria-label="${esc(t('stoSpecDel').replace('{0}',i+1))}" data-on-click="${_on("_stoPeSpecDel",i)}">&times;</button></div>`).join('');
  // F104, X10, F18: the photos in their order (drag one onto another's place, or the arrows), each with its description in
  // both languages (the website's alt text) and the colour it shows (the gallery follows the colour picked)
  const cols=[...new Set(P.vars.map(v=>String(v.color_en||'').trim()).filter(Boolean))],last=P.images.length-1;
  const imgs=P.images.map((u,i)=>{const mt=P.meta[u]||{};return`<div class="sto-img${P.drag===i?' sto-img-drag':''}" data-on-dragover="${_on('_stoPeDragO',_EV)}" data-on-drop="${_on('_stoPeDrop',_EV,i)}">
      <div class="sto-img-pic" draggable="true" data-on-dragstart="${_on('_stoPeDragS',_EV,i)}" data-on-dragend="${_on('_stoPeDragE')}"><img src="${esc(_payImgSrc(u,640))}" alt="${esc(mt.alt_en||t('stoImageN').replace('{0}',i+1))}" loading="lazy" draggable="false"><span class="sto-grip">${_STO_GRIP}</span></div>
      <div class="sto-img-acts"><button type="button" class="btn-sm btn-muted sto-flip" aria-label="${esc(t('stoImgEarlier').replace('{0}',i+1))}"${i?'':' disabled'} data-on-click="${_on("_stoPeImgMove",i,i-1)}">${_cuIc('back',14)}</button><button type="button" class="btn-sm btn-muted sto-flip" aria-label="${esc(t('stoImgLater').replace('{0}',i+1))}"${i<last?'':' disabled'} data-on-click="${_on("_stoPeImgMove",i,i+1)}">${_cuIc('go',14)}</button>
        ${i?`<button type="button" class="btn-sm btn-muted" data-on-click="${_on("_stoPeImgMove",i,0)}">${esc(t('stoImgFirst'))}</button>`:`<span class="sto-muted">${esc(t('stoImgCover'))}</span>`}
        <button type="button" class="btn-sm btn-muted" aria-label="${esc(t('stoImgRemoveN').replace('{0}',i+1))}" data-on-click="${_on("_stoPeImgDel",i)}">${esc(t('stoImgRemove'))}</button></div>
      <input type="text" maxlength="120" aria-label="${esc(t('stoImgAltEn').replace('{0}',i+1))}" placeholder="${esc(t('stoImgAltPh'))}" value="${esc(mt.alt_en||'')}" data-on-input="${_on("_stoPeMeta",u,'alt_en',_P("value"))}">
      <input type="text" maxlength="120" dir="rtl" aria-label="${esc(t('stoImgAltAr').replace('{0}',i+1))}" placeholder="${esc(t('stoImgAltPhAr'))}" value="${esc(mt.alt_ar||'')}" data-on-input="${_on("_stoPeMeta",u,'alt_ar',_P("value"))}">
      ${cols.length?`<select aria-label="${esc(t('stoImgColour').replace('{0}',i+1))}" data-on-change="${_on("_stoPeMeta",u,'colour',_P("value"))}"><option value="">${esc(t('stoImgAnyColour'))}</option>${cols.map(c=>`<option value="${esc(c)}"${mt.colour===c?' selected':''}>${esc(c)}</option>`).join('')}</select>`:''}</div>`;}).join('');
  const vrow=(v,i)=>`<div class="sto-var${v.active?'':' sto-var-off'}">
      <input type="text" maxlength="40" spellcheck="false" aria-label="${esc(t('stoVarSku').replace('{0}',i+1))}" placeholder="SKU" value="${esc(v.sku)}" data-on-input="${_on("_stoPeVar",i,'sku',_P("value"))}">
      <input type="text" maxlength="20" aria-label="${esc(t('stoVarSize').replace('{0}',i+1))}" placeholder="${esc(t('stoSizePh'))}" value="${esc(v.size)}" data-on-input="${_on("_stoPeVar",i,'size',_P("value"))}">
      <input type="text" maxlength="30" aria-label="${esc(t('stoVarColEn').replace('{0}',i+1))}" placeholder="${esc(t('stoColourPh'))}" value="${esc(v.color_en)}" data-on-input="${_on("_stoPeVar",i,'color_en',_P("value"))}">
      <input type="text" maxlength="30" dir="rtl" aria-label="${esc(t('stoVarColAr').replace('{0}',i+1))}" value="${esc(v.color_ar)}" data-on-input="${_on("_stoPeVar",i,'color_ar',_P("value"))}">
      <span class="sto-hex"><span class="sto-sw" data-cssv="${_cssv({'--sw':/^#[0-9a-fA-F]{6}$/.test(v.color_hex)?v.color_hex:'transparent'})}"></span><input type="text" maxlength="7" spellcheck="false" dir="ltr" aria-label="${esc(t('stoVarHex').replace('{0}',i+1))}" placeholder="#000000" value="${esc(v.color_hex)}" data-on-input="${_on("_stoPeVar",i,'color_hex',_P("value"))}"></span>
      <input type="text" data-num inputmode="decimal" min="0" step="0.01" aria-label="${esc(t('stoVarPrice').replace('{0}',i+1))}" placeholder="${esc(t('stoPriceSame'))}" value="${esc(v.price)}" data-on-input="${_on("_stoPeVar",i,'price',_P("value"))}">
      <span class="sto-stock">${v.isNew?`<input type="text" data-num inputmode="numeric" min="0" step="1" aria-label="${esc(t('stoVarStock').replace('{0}',i+1))}" value="${esc(v.stock)}" data-on-input="${_on("_stoPeVar",i,'stock',_P("value"))}">`
        :`<b>${esc(t('stoStockN').replace('{0}',v.stock))}</b><input type="text" data-num inputmode="numeric" step="1" aria-label="${esc(t('stoVarDelta').replace('{0}',i+1))}" placeholder="+/-" value="${esc(v.delta)}" data-on-input="${_on("_stoPeVar",i,'delta',_P("value"))}"><button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_stoPeStock",i)}"${v.busy?' disabled aria-busy="true"':''}>${esc(t('stoStockApply'))}</button>${_spsVarStk(v)}`}</span>
      <label class="sto-chk"><input type="checkbox"${v.active?' checked':''} aria-label="${esc(t('stoVarActive').replace('{0}',i+1))}" data-on-change="${_on("_stoPeVar",i,'active',_P("checked"))}"> <span>${esc(t('stoActive'))}</span></label>
      <button type="button" class="btn-sm btn-muted" aria-label="${esc(t('stoVarDel').replace('{0}',i+1))}" data-on-click="${_on("_stoPeVarDel",i)}">&times;</button>${_spsVarX(v,i)}</div>`;
  // F24 key specs and F37 the box: a drawn icon (the website draws each name) and a short line in both languages
  const icRows=(list,M,lk)=>P[list].map((x,i)=>`<div class="sto-kr"><select aria-label="${esc(t(lk).replace('{0}',i+1))}" data-on-change="${_on("_stoPeL",list,i,'icon',_P("value"))}">${Object.keys(M).map(n=>`<option value="${n}"${x.icon===n?' selected':''}>${esc(t(M[n]))}</option>`).join('')}</select>
      ${li(list,i,'en',t('stoRowEn').replace('{0}',i+1),list==='keys'?30:60,{ph:list==='keys'?'10.4 kg':t('stoBoxPh')})}${li(list,i,'ar',t('stoRowAr').replace('{0}',i+1),list==='keys'?30:60,{dir:'rtl'})}${del('_stoPeLDel',list,i,t('stoRowDel').replace('{0}',i+1))}</div>`).join('');
  const icHead=`<div class="sto-kr sto-kh" aria-hidden="true"><span>${esc(t('stoColIcon'))}</span><span>${esc(t('stoColEn'))}</span><span>${esc(t('stoColAr'))}</span><span></span></div>`;
  const fitRow=(a,b,l)=>`<div class="sto-kr sto-kr3"><span class="sto-kl">${esc(t(l))}</span><input type="text" maxlength="60" aria-label="${esc(t(l)+' · EN')}" ${pv(P.fit[a])} data-on-input="${_on("_stoPeFit",a,_P("value"))}"><input type="text" maxlength="60" dir="rtl" aria-label="${esc(t(l)+' · AR')}" ${pv(P.fit[b])} data-on-input="${_on("_stoPeFit",b,_P("value"))}"></div>`;
  const faq=P.faq.map((x,i)=>`<div class="sto-faq"><div class="sto-grid2">${li('faq',i,'qe',t('stoFaqQEn').replace('{0}',i+1),140,{ph:t('stoFaqQPh')+' · '+t('stoColEn')})}${li('faq',i,'qa',t('stoFaqQAr').replace('{0}',i+1),140,{dir:'rtl',ph:t('stoFaqQPh')+' · '+t('stoColAr')})}${li('faq',i,'ae',t('stoFaqAEn').replace('{0}',i+1),600,{area:1,ph:t('stoFaqAPh')+' · '+t('stoColEn')})}${li('faq',i,'aa',t('stoFaqAAr').replace('{0}',i+1),600,{area:1,dir:'rtl',ph:t('stoFaqAPh')+' · '+t('stoColAr')})}</div>${del('_stoPeLDel','faq',i,t('stoRowDel').replace('{0}',i+1))}</div>`).join('');
  // F20-F22: each size's rider height (and chest and waist for the apparel), in cm; a row names a variant's size
  const cmIn=(i,k,lk)=>li('sizes',i,k,t(lk).replace('{0}',P.sizes[i].size||i+1),3,{num:1});
  const sizes=P.sizes.map((x,i)=>`<div class="sto-sz">${li('sizes',i,'size',t('stoSzSize').replace('{0}',i+1),20,{ph:t('stoSizePh')})}
      <span class="sto-cm" data-l="${esc(t('stoSzHeightH'))}">${cmIn(i,'h0','stoSzHMin')}<span aria-hidden="true">–</span>${cmIn(i,'h1','stoSzHMax')}</span>
      <span class="sto-cm" data-l="${esc(t('stoSzChestH'))}">${cmIn(i,'c0','stoSzCMin')}<span aria-hidden="true">–</span>${cmIn(i,'c1','stoSzCMax')}</span>
      <span class="sto-cm" data-l="${esc(t('stoSzWaistH'))}">${cmIn(i,'w0','stoSzWMin')}<span aria-hidden="true">–</span>${cmIn(i,'w1','stoSzWMax')}</span>${del('_stoPeLDel','sizes',i,t('stoRowDel').replace('{0}',i+1))}</div>`).join('');
  // F109: Goes with (add-ons, the cart's row), Compare with (2-3 siblings), Bundle with and its one price (needs the licence)
  const others=(O.prods||[]).filter(p=>p.id!==P.id).sort((x,y)=>_stoProdName(x).localeCompare(_stoProdName(y)));
  const rel=(list,l,lk)=>{const ids=list==='bun'?P.bun.items:P[list];return`<div class="sto-rel"><div class="sto-kl" id="sto-rl-${list}">${esc(t(l))}</div>
      <div class="sto-chips" role="group" aria-labelledby="sto-rl-${list}">${ids.map((id,i)=>{const p=_stoProdById(id),nm=p?_stoProdName(p):id;return`<span class="sto-chip">${esc(nm)}${del('_stoPeRelDel',list,i,t('stoRelDel').replace('{0}',nm))}</span>`;}).join('')}</div>
      ${ids.length<STO_LMAX[list]?`<select aria-label="${esc(t(lk))}" data-on-change="${_on("_stoPeRelAdd",list,_P("value"))}"><option value="">${esc(t(lk))}</option>${others.filter(p=>!ids.includes(p.id)&&(list!=='bun'||p.kind!=='gift_card')).map(p=>`<option value="${esc(p.id)}">${esc(_stoProdName(p))}</option>`).join('')}</select>`:''}</div>`;};
  const cm=O.cats||[],cmOpts=[['',t('stoCatNone')],...cm.map(c=>[c.id,[c.brand,c.name].filter(Boolean).join(' ')])];
  if(f.catalog_model&&!cm.some(c=>c.id===f.catalog_model))cmOpts.push([f.catalog_model,f.catalog_model]);
  const fitN=[P.fit.fe,P.fit.se,P.fit.be].filter(x=>String(x).trim()).length,relN=P.goes.length+P.cmp.length+P.bun.items.length;
  m.style.display='block';
  _dlgKeepDraw(m,'.sto-pe-body',P,`<div class="modal-backdrop" data-on-click="${_on('_on__stoPeBg',_EV,_EL)}"><div class="confirm-box sto-pe-box" role="dialog" aria-modal="true" aria-labelledby="sto-pe-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="sto-pe-t">${esc(P.name0?t('stoEditProduct').replace('{0}',P.name0):t('stoNewProduct'))}</div>
      <button type="button" data-on-click="${_on('_stoPeClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close"${P.busy?' disabled':''}>&times;</button></div>
    <div class="chrome-dbody sto-pe-body">
      ${P.err?`<div class="sto-err" role="alert">${esc(P.err)}</div>`:''}
      <div class="sto-grid2">${inp('name_en','stoNameEn',80,{dir:'ltr'})}${inp('name_ar','stoNameAr',80,{dir:'rtl'})}</div>
      <div class="sto-grid3">${inp('slug','stoSlug',61,{dir:'ltr'})}
        <div class="form-group"><label for="sto-pe-category">${esc(t('stoCategory'))}</label><select id="sto-pe-category" data-on-change="${_on("_stoPeIn","category",_P("value"))}">${cats}</select></div>
        ${inp('brand','stoBrand',40)}</div>${_spsPeTpl(P)}
      <div class="sto-grid3">${sel('kind','stoKind',[['item',t('stoKindItem')],['gift_card',t('stoCatGift')]])}${sel('condition','stoCond',[['new',t('stoCondNew')],['certified',t('stoCondCert')]])}${inp('warranty','stoWarranty',3,{type:'number',step:'1',ph:f.condition==='certified'?'12':'24'})}</div>
      ${_spsCatRoot(f.category)==='bikes'||f.catalog_model?sel('catalog_model','stoCatModel',cmOpts):''}
      ${f.condition==='certified'&&_stoFleetCol()?sel('fleet','stoFleetBike',_stoFleetOpts(f)):''}
      <div class="sto-grid2">${inp('tagline_en','stoTaglineEn',140,{dir:'ltr'})}${inp('tagline_ar','stoTaglineAr',140,{dir:'rtl'})}</div>
      <div class="sto-grid2">${area('description_en','stoDescEn',4000,'ltr')}${area('description_ar','stoDescAr',4000,'rtl')}</div>
      <div class="sto-h">${esc(t('stoImages'))}</div>
      <div class="sto-imgs">${imgs||`<div class="sto-muted">${esc(t('stoImagesNone'))}</div>`}</div>
      <button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_stoPeUpload")}"${P.up?' disabled aria-busy="true"':''}>${esc(P.up?t('stoUploading'):t('stoUpload'))}</button>
      <div class="sto-grid4">${inp('price','stoPriceSar',10,{type:'number',hint:'stoVatHint'})}${inp('compare_at','stoCompareAt',10,{type:'number'})}${inp('sale_from','stoSaleFrom',10,{type:'date',dir:'ltr'})}${inp('sale_to','stoSaleTo',10,{type:'date',dir:'ltr'})}</div>
      <div class="sto-grid3">${inp('sort','stoSort',6,{type:'number',step:'1'})}</div>
      <div class="sto-chks">${chk('ship_ksa','stoShipKsa')}${chk('published','stoPublishedQ')}</div>${_spsPeVis(P)}
      <div class="sto-h">${esc(t('stoSpecs'))}</div>
      <div class="sto-specs">${specs||`<div class="sto-muted">${esc(t('stoSpecsNone'))}</div>`}</div>
      <button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_stoPeSpecAdd")}">${esc(t('stoSpecAdd'))}</button>
      ${sec('keys','stoKeySpecs',P.keys.length,()=>`<div class="sto-krs">${P.keys.length?icHead:''}${icRows('keys',STO_KS_IC,'stoKsIcon')}</div>${add('keys','stoRowAdd')}`)}
      ${sec('box','stoBox',P.box.length,()=>`<div class="sto-krs">${P.box.length?icHead:''}${icRows('box',STO_BOX_IC,'stoBoxIcon')}</div>${add('box','stoRowAdd')}`)}
      ${sec('fit','stoFit',fitN,()=>`<div class="sto-krs"><div class="sto-kr sto-kr3 sto-kh" aria-hidden="true"><span></span><span>${esc(t('stoColEn'))}</span><span>${esc(t('stoColAr'))}</span></div>${fitRow('fe','fa','stoFitFit')}${fitRow('se','sa','stoFitSize')}${fitRow('be','ba','stoFitBest')}</div>`)}
      ${sec('faq','stoFaq',P.faq.length,()=>`<div class="sto-krs">${faq}</div>${add('faq','stoFaqAdd')}`)}
      ${sec('sizes','stoSizes',P.sizes.length,()=>`<div class="sto-krs">${P.sizes.length?`<div class="sto-sz sto-kh" aria-hidden="true"><span>${esc(t('stoSizePh'))}</span><span>${esc(t('stoSzHeightH'))}</span><span>${esc(t('stoSzChestH'))}</span><span>${esc(t('stoSzWaistH'))}</span><span></span></div>`:''}${sizes}</div><div class="sto-bulk-row">${add('sizes','stoRowAdd')}
        <button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_stoPeSzVars")}">${esc(t('stoSzFromVars'))}</button>
        ${[['Road','typeRoad'],['Hybrid','typeHybrid']].map(([k,l])=>`<button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_stoPeSzChart",k)}">${esc(t('stoSzChart').replace('{0}',t(l)))}</button>`).join('')}</div>`)}
      ${sec('rel','stoRelations',relN,()=>`${rel('goes','stoGoesWith','stoRelAdd')}${rel('cmp','stoCompareWith','stoRelAdd')}${rel('bun','stoBundleWith','stoRelAdd')}
        <div class="sto-grid3"><div class="form-group"><label for="sto-pe-bunp">${esc(t('stoBundlePrice'))}</label><input id="sto-pe-bunp" type="text" data-num inputmode="decimal" min="0" step="0.01" ${pv(P.bun.price)} data-on-input="${_on("_stoPeBunP",_P("value"))}"></div></div>`)}
      ${_spsPeSecs(P)}
      <div class="sto-h">${esc(t('stoVariants'))}</div>
      <div class="sto-vars">${P.vars.map(vrow).join('')||`<div class="sto-muted">${esc(t('stoVarsNone'))}</div>`}</div>
      <button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_stoPeVarAdd")}">${esc(t('stoVarAdd'))}</button>
    </div>
    <div class="chrome-dact">${P.isNew?'':`<button type="button" class="btn-red sto-pe-del" data-on-click="${_on("_stoPeDelete")}">${esc(t('stoDeleteProduct'))}</button><button type="button" class="btn-secondary" data-on-click="${_on("_stoPeDup")}"${P.busy||P.up?' disabled':''}>${esc(t('stoDuplicate'))}</button>`}
      <button type="button" class="btn-secondary" data-on-click="${_on('_stoPeClose')}"${P.busy?' disabled':''}>${esc(t('cancelBtn'))}</button>
      <button type="button" class="btn-primary" data-on-click="${_on('_stoPeSave')}"${P.busy||P.up?' disabled aria-busy="true"':''}>${esc(t('saveBtn'))}</button></div>
  </div></div>`); // drawn again (a variant added, a read landing): the place and the field stay (_dlgKeepDraw)
}
function _stoPeIn(k,v){
  const P=S._stoPe;if(!P)return;
  P.f[k]=typeof v==='boolean'?v:String(v??'');
  if(k==='slug')P.slugTouched=true;
  if(k==='name_en'&&!P.slugTouched){P.f.slug=_stoSlug(P.f.name_en);const s=document.getElementById('sto-pe-slug');if(s)s.value=P.f.slug;}
  if(k==='kind'&&v==='gift_card')P.f.category='gift'; // a gift card lives in the gift category (the database refuses it elsewhere, STORE_KIND)
  if((k==='category'||k==='kind')&&P.isNew)_spsTplApply(P,'auto'); // SPM-S2: the category's template
  if(k==='category'||k==='kind'||k==='condition')_stoPeDraw(); // what the editor offers follows (the /bikes model, the warranty's minimum)
}
function _stoPeSpec(i,k,v){const P=S._stoPe;if(P&&P.specs[i])P.specs[i][k]=String(v??'');}
function _stoPeSpecAdd(){const P=S._stoPe;if(!P)return;if(P.specs.length>=30)return;P.specs.push({ek:'',ev:'',ak:'',av:''});_stoPeDraw();}
function _stoPeSpecDel(i){const P=S._stoPe;if(!P)return;P.specs.splice(i,1);_stoPeDraw();}
const STO_LNEW={keys:()=>({icon:'weight',en:'',ar:''}),box:()=>({icon:'bike',en:'',ar:''}),faq:()=>({qe:'',qa:'',ae:'',aa:''}),sizes:()=>({size:'',h0:'',h1:'',c0:'',c1:'',w0:'',w1:''})};
function _stoPeL(list,i,k,v){const P=S._stoPe,x=P&&P[list]&&P[list][i];if(x)x[k]=String(v??'');}
function _stoPeLAdd(list){const P=S._stoPe;if(!P||!STO_LNEW[list]||P[list].length>=STO_LMAX[list])return;P[list].push(STO_LNEW[list]());_stoPeDraw();}
function _stoPeLDel(list,i){const P=S._stoPe;if(!P||!P[list])return;P[list].splice(i,1);_stoPeDraw();}
function _stoPeFit(k,v){const P=S._stoPe;if(P)P.fit[k]=String(v??'');}
function _stoPeMeta(u,k,v){const P=S._stoPe;if(!P)return;P.meta[u]=Object.assign({alt_en:'',alt_ar:'',colour:''},P.meta[u],{[k]:String(v??'')});}
function _stoPeRelAdd(list,id){
  const P=S._stoPe;if(!P||!id||id===P.id)return;
  const ids=list==='bun'?P.bun.items:P[list];
  if(ids&&!ids.includes(id)&&ids.length<STO_LMAX[list])ids.push(id);
  _stoPeDraw();
}
function _stoPeRelDel(list,i){const P=S._stoPe;if(!P)return;(list==='bun'?P.bun.items:P[list]).splice(i,1);_stoPeDraw();}
function _stoPeBunP(v){const P=S._stoPe;if(P)P.bun.price=String(v??'');}
// A row for each size the variants name (kept rows stay as they are)
function _stoPeSzVars(){
  const P=S._stoPe;if(!P)return;
  const have=new Set(P.sizes.map(x=>x.size.trim().toLowerCase()));
  [...new Set(P.vars.map(v=>String(v.size||'').trim()).filter(Boolean))].forEach(sz=>{if(!have.has(sz.toLowerCase())&&P.sizes.length<STO_LMAX.sizes){P.sizes.push({...STO_LNEW.sizes(),size:sz});have.add(sz.toLowerCase());}});
  P.open.sizes=true;_stoPeDraw();
}
// The rider heights of the owner's size chart (Settings > Business, the one the desk sizes riders with): each size's
// range from the one below it, the last one open-ended; only the sizes the variants sell, when they name any.
function _stoPeSzChart(k){
  const P=S._stoPe,ch=SIZE_CHART[k];if(!P||!ch)return;
  const sold=[...new Set(P.vars.map(v=>String(v.size||'').trim()).filter(Boolean))];
  let lo=null;
  ch.forEach(([max,sz])=>{
    const name=sold.length?sold.find(x=>x.toLowerCase()===String(sz).toLowerCase()):sz;
    const h0=lo==null?'':String(lo),h1=max===Infinity?'':String(max);lo=max===Infinity?lo:max+1;
    if(!name)return;
    const row=P.sizes.find(x=>x.size.trim().toLowerCase()===String(name).toLowerCase());
    if(row){row.h0=h0;row.h1=h1;}else if(P.sizes.length<STO_LMAX.sizes)P.sizes.push({...STO_LNEW.sizes(),size:name,h0,h1});
  });
  P.open.sizes=true;_stoPeDraw();
}
function _stoPeVar(i,k,v){
  const P=S._stoPe,x=P&&P.vars[i];if(!x)return;
  x[k]=typeof v==='boolean'?v:String(v??'');
  if(k==='active')_stoPeDraw();
}
function _stoPeVarAdd(){const P=S._stoPe;if(!P)return;P.vars.push({id:_opId(),isNew:true,sku:'',size:'',color_en:'',color_ar:'',color_hex:'',price:'',stock:'0',active:true,delta:''});_stoPeDraw();}
function _stoPeVarDel(i){
  const P=S._stoPe,x=P&&P.vars[i];if(!x)return;
  P.vars.splice(i,1);if(!x.isNew)P.delVars.push(x.id); // deleted with the save
  _stoPeDraw();
}
// Stock counted or received: a change by so many, at once (staff_store_stock), never below what orders hold.
async function _stoPeStock(i){
  const P=S._stoPe,x=P&&P.vars[i];if(!x||x.isNew||x.busy)return; // one at a time: a second tap sent the same movement again (bug hunt 2026-11-11)
  if(_roNow()){_roRefusal();return;}
  const d=Number(String(x.delta).trim());
  if(!Number.isInteger(d)||!d||Math.abs(d)>10000){toast(t('stoStockBad'),'error');return;}
  x.busy=true;if(S._stoPe===P)_stoPeDraw();
  let r;try{r=await sb.rpc('staff_store_stock',{p_variant:x.id,p_delta:d});}catch(e){r={error:e};}finally{x.busy=false;}
  if(r.error){toast(_stoSay(r.error),'error');if(S._stoPe===P)_stoPeDraw();return;}
  const n=r.data&&r.data.stock!=null?Number(r.data.stock):x.stock+d;
  x.stock=n;x.delta='';
  const O=_sto();if(O.vars)O.vars=O.vars.map(v=>v.id===x.id?{...v,stock:n}:v);
  toast(t('stoStockSet').replace('{0}',n));
  logAction(_lgw(()=>`${t('stoStockApply')} ${x.sku||x.size||''}: ${d>0?'+':''}${d} = ${n}`),{k:'store',e:'store_variant',id:x.id});
  if(S._stoPe===P)_stoPeDraw();
}
// The file picker, opened in the tap itself (a picker opened after a part had to load would be refused without the tap).
function _stoPick(cb){
  const inp=document.createElement('input');inp.type='file';inp.accept='image/jpeg,image/png,image/webp,image/avif';inp.multiple=true;
  inp.onchange=()=>{const fs=[...(inp.files||[])];if(fs.length)cb(fs);};
  inp.click();
}
const STO_IMG_MAX=24; // the store build raised it from 12 (colour photos, F18)
function _stoPeUpload(){
  const P=S._stoPe;if(!P||P.up)return;
  if(P.images.length>=STO_IMG_MAX){toast(t('stoImgMax').replace('{0}',STO_IMG_MAX),'error');return;}
  _stoPick(async fs=>{
    if(S._stoPe!==P)return;
    const take=fs.slice(0,STO_IMG_MAX-P.images.length);
    P.up=take.length;_stoPeDraw();
    for(const file of take){
      try{const u=await _catUploadImage(file,'store/'+P.id,STO_IMG_W);if(S._stoPe===P){P.images.push(u);P.added.push(u);}else _catStorageRemove([u]);}
      catch(e){_catUploadToast(e);}
    }
    P.up=0;if(S._stoPe===P)_stoPeDraw();
  });
}
function _stoPeImgMove(a,b){const P=S._stoPe;if(!P||a===b||!P.images[a]||b<0||b>=P.images.length)return;const u=P.images.splice(a,1)[0];P.images.splice(b,0,u);_stoPeDraw();}
function _stoPeDragS(e,i){const P=S._stoPe;if(!P)return;P.drag=i;try{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(i));}catch(_){}}
function _stoPeDragO(e){const P=S._stoPe;if(P&&P.drag!=null){e.preventDefault();try{e.dataTransfer.dropEffect='move';}catch(_){}}}
function _stoPeDrop(e,i){const P=S._stoPe;if(!P||P.drag==null)return;e.preventDefault();const a=P.drag;P.drag=null;if(a===i)_stoPeDraw();else _stoPeImgMove(a,i);}
function _stoPeDragE(){const P=S._stoPe;if(P&&P.drag!=null){P.drag=null;_stoPeDraw();}}
// A photo another product shows too (a duplicate shares its original's photos) stays in the bucket.
function _stoImgOwn(urls,pid){const used=new Set((_sto().prods||[]).filter(p=>p.id!==pid).flatMap(p=>p.images||[]));return(urls||[]).filter(u=>!used.has(u));}
// The photos a product lets go that may leave the bucket: none another product shows, and none a sold order line still
// shows (store build X08 copies the photo onto the line; deleting the product or its photo left those orders, the receipt
// and the order sheet with a broken picture, bug hunt 2026-11-18, app17-1). A read that fails keeps them all.
async function _stoImgFree(urls,pid){
  const L=_stoImgOwn(urls,pid);if(!L.length)return[];
  if(S._storeMode==='catalog')return L; // no orders on a catalogue-only database (spm-s1)
  let r;try{r=await sb.from('store_order_items').select('image').in('image',L);}catch(e){r={error:e};}
  if(!r||r.error||!Array.isArray(r.data))return[];
  const sold=new Set(r.data.map(x=>x&&x.image));return L.filter(u=>!sold.has(u));
}
function _stoPeImgDel(i){
  const P=S._stoPe;if(!P||!P.images[i])return;
  const u=P.images.splice(i,1)[0];
  if(P.added.includes(u)){P.added=P.added.filter(x=>x!==u);_catStorageRemove([u]);}else P.removed.push(u); // a saved photo goes from the bucket once the product is saved
  _stoPeDraw();
}
function _stoPeErr(k,x){const P=S._stoPe;if(!P)return;P.err=t(k).replace('{0}',x==null?'':x);_stoPeDraw();const b=document.querySelector('#sto-pe .sto-pe-body');if(b)b.scrollTop=0;}
// An object's JSON with its keys sorted: jsonb hands an object's keys back in its own order, so an unchanged value
// compares as unchanged.
function _stoJs(v){return JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(y=>[y,x[y]])):x);}
// The store build's columns as the website reads them (CONTRACTS.md 2.1), or the field's error key.
function _stoPeCols(P){
  const s=x=>String(x||'').trim(),bi=(en,ar)=>({en:s(en),ar:s(ar)||null}),big=(v,n)=>new TextEncoder().encode(JSON.stringify(v)).length>n;
  const f=P.f,sold=P.vars.map(v=>s(v.size).toLowerCase()).filter(Boolean),cols=P.vars.map(v=>s(v.color_en)).filter(Boolean);
  const ic=(list,M)=>{const out=[];for(const x of P[list]){if(!s(x.en)&&!s(x.ar))continue;if(!s(x.en))return{err:'stoErrRowEn'};out.push({icon:M[x.icon]?x.icon:'other',...bi(x.en,x.ar)});}return{v:out};};
  const ks=ic('keys',STO_KS_IC);if(ks.err)return ks;if(big(ks.v,3800))return{err:'stoErrLong',x:t('stoKeySpecs')};
  const bx=ic('box',STO_BOX_IC);if(bx.err)return bx;if(big(bx.v,3800))return{err:'stoErrLong',x:t('stoBox')};
  const F=P.fit,fit={};
  for(const[k,a,b]of[['fit','fe','fa'],['size','se','sa'],['best','be','ba']]){if(!s(F[a])&&!s(F[b]))continue;if(!s(F[a]))return{err:'stoErrRowEn'};fit[k]=bi(F[a],F[b]);}
  const faq=[];
  for(const x of P.faq){if(![x.qe,x.qa,x.ae,x.aa].some(y=>s(y)))continue;if(!s(x.qe)||!s(x.ae))return{err:'stoErrFaq'};faq.push({q:bi(x.qe,x.qa),a:bi(x.ae,x.aa)});}
  if(big(faq,11800))return{err:'stoErrLong',x:t('stoFaq')};
  const sizes=[],cm=(a,b)=>{const ia=s(a),ib=s(b);if(!ia&&!ib)return null;const lo=ia===''?null:Number(ia),hi=ib===''?null:Number(ib);
    if([lo,hi].some(n=>n!=null&&!(Number.isInteger(n)&&n>=50&&n<=230))||(lo!=null&&hi!=null&&lo>hi))throw 0;return{min:lo,max:hi};};
  for(const x of P.sizes){
    const z=s(x.size);if(!z&&![x.h0,x.h1,x.c0,x.c1,x.w0,x.w1].some(y=>s(y)))continue;
    if(!z||!sold.includes(z.toLowerCase()))return{err:'stoErrSize',x:z};
    try{sizes.push({size:P.vars.map(v=>s(v.size)).find(y=>y.toLowerCase()===z.toLowerCase())||z,height:cm(x.h0,x.h1),chest:cm(x.c0,x.c1),waist:cm(x.w0,x.w1)});}catch(_){return{err:'stoErrCm',x:z};}
  }
  const meta={};
  for(const u of P.images){const m=P.meta[u];if(!m)continue;const ae=s(m.alt_en),aa=s(m.alt_ar),c=cols.includes(s(m.colour))?s(m.colour):'';if(ae||aa||c)meta[u]={alt_en:ae||null,alt_ar:aa||null,colour:c||null};}
  if(big(meta,11800))return{err:'stoErrLong',x:t('stoImages')};
  const w=s(f.warranty),wm=w===''?null:Number(w);
  if(wm!=null&&!(Number.isInteger(wm)&&wm>=(f.condition==='certified'?12:24)&&wm<=120))return{err:'stoErrWarranty',x:f.condition==='certified'?12:24};
  if(f.kind==='gift_card'&&f.category!=='gift')return{err:'stoErrKind'};
  const bp=s(P.bun.price),items=P.bun.items.filter(id=>id!==P.id);
  if((bp||items.length)&&!(items.length&&Number(bp)>0&&Number(bp)<=100000))return{err:'stoErrBundle'};
  const sf=s(f.sale_from),st=s(f.sale_to);
  if(sf&&st&&st<sf)return{err:'stoErrSaleDates'};
  return{v:{kind:f.kind==='gift_card'?'gift_card':'item',condition:f.condition==='certified'?'certified':'new',warranty_months:wm,key_specs:ks.v,box:bx.v,fit:Object.keys(fit).length?fit:null,faq,sizes,
    image_meta:meta,goes_with:P.goes.filter(id=>id!==P.id).slice(0,8),compare_with:P.cmp.filter(id=>id!==P.id).slice(0,3),bundle:items.length?{items,price:Math.round(Number(bp)*100)/100}:null,
    catalog_model:_spsCatRoot(f.category)==='bikes'||f.catalog_model?(s(f.catalog_model)||null):null,sale_from:sf||null,sale_to:st||null, // a sub-category of bikes too (SPM-S2)
    ...(_stoFleetCol()?{fleet_bike_id:f.condition==='certified'&&s(f.fleet)||null}:{})}};
}
// A refusal of the store build's guard (the licence, a gift card's category, a bundle), said in the editor.
function _stoPeRefused(r){const m=String((r&&r.error&&r.error.message)||''),k=['STORE_LICENCE','STORE_KIND','STORE_BUNDLE'].find(c=>m.indexOf(c)===0);if(!k)return false;_stoPeErr(STO_ERR[k]);return true;}
// The store's own addresses (/store/cart, /store/saved, /store/category/...): a product named so would be hidden by the page.
// /store/gift-card is the gift card's own page, so only a gift card takes that slug.
const STO_SLUG_RES=['cart','checkout','order','track','saved','category','collection','preview']; // collection and preview: the staging store's own pages (20261119400200, SPM)
async function _stoPeSave(){
  const P=S._stoPe;if(!P||P.busy||P.up)return;
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const f=P.f,s=x=>String(x||'').trim(),O=_sto();
  const slug=s(f.slug).toLowerCase(),name=s(f.name_en),price=Number(f.price),cmp=s(f.compare_at)===''?null:Number(f.compare_at),sort=Math.trunc(Number(f.sort)||0);
  if(!name)return _stoPeErr('stoErrName');
  if(!/^[a-z][a-z0-9-]{1,60}$/.test(slug))return _stoPeErr('stoErrSlug');
  if(STO_SLUG_RES.includes(slug)||(slug==='gift-card'&&f.kind!=='gift_card'))return _stoPeErr('stoErrSlugRes'); // the store's own pages (the database refuses them too)
  if((O.prods||[]).some(p=>p.slug===slug&&p.id!==P.id))return _stoPeErr('stoErrSlugTaken');
  if(!(price>0&&price<=100000))return _stoPeErr('stoErrPrice');
  if(cmp!=null&&!(cmp>price&&cmp<=100000))return _stoPeErr('stoErrCompare');
  const specs=[];
  for(const x of P.specs){
    const ek=s(x.ek),ev=s(x.ev),ak=s(x.ak),av=s(x.av);
    if((!ek&&!ev&&!ak&&!av)||(x.tpl&&!ev&&!av))continue; // a template's name left without a value is not a specification (SPM-S2)
    if(!ek||!ev)return _stoPeErr('stoErrSpec');
    specs.push({en:[ek,ev],ar:[ak||ek,av||ev]});
  }
  const skus=new Set();
  for(const v of P.vars){
    const sku=s(v.sku),hex=s(v.color_hex),pr=s(v.price);
    if(sku&&!/^[A-Za-z0-9._-]{1,40}$/.test(sku))return _stoPeErr('stoErrSku');
    if(sku&&skus.has(sku.toLowerCase()))return _stoPeErr('stoErrSkuTwice');
    if(sku)skus.add(sku.toLowerCase());
    if(hex&&!/^#[0-9a-fA-F]{6}$/.test(hex))return _stoPeErr('stoErrHex');
    if(pr&&!(Number(pr)>0&&Number(pr)<=100000))return _stoPeErr('stoErrPrice');
    if(v.isNew&&!(Number.isInteger(Number(s(v.stock)||0))&&Number(s(v.stock)||0)>=0))return _stoPeErr('stoStockBad');
  }
  // a gift card's face value is the price each variant sells at: SAR 10 to 5,000, as checkout refuses any other (STORE_ITEM)
  if(f.kind==='gift_card'&&(P.vars.length?P.vars.map(v=>s(v.price)?Number(v.price):price):[price]).some(n=>!(n>=10&&n<=5000)))return _stoPeErr('stoErrGcAmt');
  const C=_stoPeCols(P);if(C.err)return _stoPeErr(C.err,C.x);
  const X2=_spsPeCols(P);if(X2.err)return _stoPeErr(X2.err,X2.x); // SPM-S2: the new columns
  const x=C.v,cmpR=cmp==null?null:Math.round(cmp*100)/100;
  if(cmpR==null){x.sale_from=null;x.sale_to=null;} // the dates of a sale are the was price's
  // A was price, a sale's dates and a bundle need the Ministry of Commerce's discount licence number (Payments >
  // Settings): one newly set or changed is refused here, as the database refuses it (STORE_LICENCE).
  const p0=_stoProdById(P.id);
  const set=(v,was)=>v!=null&&v!==was; // set or changed; one cleared is always allowed, as the database's guard allows it
  const saleMoved=set(cmpR,p0&&p0.compare_at!=null?Number(p0.compare_at):null)||set(x.sale_from,(p0&&p0.sale_from)||null)||set(x.sale_to,(p0&&p0.sale_to)||null);
  if(O.keys&&!_stoLic()&&(saleMoved||(x.bundle&&(!p0||_stoJs(p0.bundle)!==_stoJs(x.bundle)))))return _stoPeErr('stoErrLicence');
  // The category is one the database has: one the list read does not hold (or a list not read yet) is read again once; one
  // still unknown is said, never swapped for another (the product would sit in a category the admin did not choose)
  const Q=_spc();
  if(!_stoCatOk(f.category)||(Q.cats==null&&!Q.cGone)){
    P.busy=true;P.err='';_stoPeDraw();
    await _stoCategoriesLoad(true);
    P.busy=false;if(S._stoPe!==P)return;
    if(!_stoCatOk(f.category))return _stoPeErr('spcCatMovePick');
  }
  P.busy=true;P.err='';_stoPeDraw();
  const row={id:P.id,slug,category:f.category,brand:s(f.brand)||null,name_en:name,name_ar:s(f.name_ar)||null,
    tagline_en:s(f.tagline_en)||null,tagline_ar:s(f.tagline_ar)||null,description_en:s(f.description_en)||null,description_ar:s(f.description_ar)||null,
    specs,images:P.images.slice(0,STO_IMG_MAX),price:Math.round(price*100)/100,compare_at:cmpR,ship_ksa:!!f.ship_ksa,published:!!f.published,sort,...x,...X2.v};
  let r;
  if(P.isNew)r=await sb.from('store_products').insert(row);
  else r=await sb.from('store_products').update(row).eq('id',P.id);
  if(_stoPeRefused(r)||_writeErr(r,'store product')){P.busy=false;if(S._stoPe===P)_stoPeDraw();return;}
  P.isNew=false; // the product exists now: a variant refused below is saved again as an update
  if(P.removed.length)_stoImgFree(P.removed,P.id).then(_catStorageRemove); // its photos are the saved ones now: what was taken off goes from the bucket,
  P.added=[];P.removed=[]; // and what was added stays even if the editor is closed after a variant was refused
  const vr=(v,i)=>({product_id:P.id,sku:s(v.sku)||null,size:s(v.size)||null,color_en:s(v.color_en)||null,color_ar:s(v.color_ar)||null,color_hex:s(v.color_hex)||null,price:s(v.price)?Math.round(Number(v.price)*100)/100:null,active:!!v.active,sort:i,..._spsVarCols(v)});
  const fresh=P.vars.map((v,i)=>[v,i]).filter(([v])=>v.isNew),kept=P.vars.map((v,i)=>[v,i]).filter(([v])=>!v.isNew);
  let bad=false;
  if(P.delVars.length){const d=await sb.from('store_variants').delete().in('id',P.delVars);if(_writeErr(d,'store variants'))bad=true;else P.delVars=[];}
  if(!bad&&fresh.length){const n=await sb.from('store_variants').insert(fresh.map(([v,i])=>({id:v.id,...vr(v,i),stock:Math.max(0,Math.trunc(Number(s(v.stock))||0))})));if(_writeErr(n,'store variants'))bad=true;else fresh.forEach(([v])=>{v.isNew=false;v.stock=Math.max(0,Math.trunc(Number(s(v.stock))||0));});}
  if(!bad&&kept.length){const u=await sb.from('store_variants').upsert(kept.map(([v,i])=>({id:v.id,...vr(v,i)})),{onConflict:'id'});if(_writeErr(u,'store variants'))bad=true;}
  if(!bad&&await _spsPeSaveMore(P))bad=true; // SPM-S2: its private row, variant costs and collections
  P.busy=false;
  if(bad){if(S._stoPe===P)_stoPeDraw();await _stoProdLoad(true);return;}
  logAction(_lgw(()=>`${t('stoProducts')}: ${name}`),{k:'store',e:'store_product',id:P.id});
  toast(t('stoProductSaved'));
  S._stoPe=null;_stoPeDraw();
  await _stoProdLoad(true);
}
// F106: a copy of the saved product as a new one (a draft, its variants with no stock and no SKU, its photos shared), to
// change and save. Unsaved changes are saved or discarded first. A was price and a bundle come along only while the
// licence is set.
function _stoPeDup(){
  const P=S._stoPe;if(!P||P.isNew||P.busy||P.up)return;
  if(_stoPeSnap(P)!==P.snap){toast(t('stoDupSaveFirst'),'error');return;}
  const O=_sto(),lic=!O.keys||!!_stoLic(),{ret,...rest}=P,N=JSON.parse(JSON.stringify(rest));
  const base=String(N.f.slug||'').slice(0,50).replace(/-+$/,''); // room for -copy-NN inside the address's 60 characters
  let slug=_stoSlug(base+'-copy'),k=2;while((O.prods||[]).some(p=>p.slug===slug)&&k<50)slug=_stoSlug(base+'-copy-'+k++);
  Object.assign(N,{id:_opId(),isNew:true,name0:'',slugTouched:true,busy:false,up:0,added:[],removed:[],delVars:[],err:'',ret,drag:null,snap:''});
  Object.assign(N.f,{name_en:(N.f.name_en+' '+t('stoCopyWord')).slice(0,80),slug,published:false});
  if(!lic){N.f.compare_at='';N.f.sale_from='';N.f.sale_to='';N.bun={items:[],price:''};}
  N.vars=N.vars.map(v=>({...v,id:_opId(),isNew:true,sku:'',stock:'0',delta:'',busy:false}));
  _spsPeDupFix(N); // SPM-S2: no preview, times or barcodes; its staff-only parts written with it
  S._stoPe=N;_stoPeDraw();
  _stoFocusLater('sto-pe','sto-pe-name_en');
}
function _stoPeDelete(){
  const P=S._stoPe;if(!P||P.isNew)return;
  if(_roNow()){_roRefusal();return;}
  confirmDialog({title:t('stoDeleteQ').replace('{0}',P.f.name_en||''),body:esc(t('stoDeleteBody')),confirmLabel:t('stoDeleteProduct'),confirmClass:'btn-red',cancelLabel:t('stoKeepProduct'),onConfirm:async()=>{
    const r=await sb.from('store_products').delete().eq('id',P.id);
    if(_writeErr(r,'store product delete'))return;
    _stoImgFree(P.images.concat(P.removed,P.added),P.id).then(_catStorageRemove);
    logAction(_lgw(()=>`${t('stoDeleteProduct')}: ${P.f.name_en||''}`),{k:'store',e:'store_product',id:P.id});
    toast(t('stoProductDeleted'));
    if(S._stoPe===P){S._stoPe=null;_stoPeDraw();}
    await _stoProdLoad(true);
  }});
}

// ── Refunds: one dialog for every way in (an order, a payment, a booking, a refund owed) ──
// The amount (up to what is left), to the card or into the account's wallet, and why. The card's refund goes through the
// website's server (only it holds Moyasar's secret key); the PIN and, over Settings' limit, a manager's approval are the
// wallet refund's own (_gatedRpc), checked again by the database (staff_pay_refund_begin). A decline closes a refund owed.
function _payRfOpen(o){
  o=o||{};
  S._payRf={payment:o.payment||null,refund:o.refund||null,max:Number(o.max)||0,amt:o.amount!=null?String(Math.round(Number(o.amount)*100)/100):'',
    dest:o.dest==='wallet'&&o.wallet?'wallet':'card',wallet:!!o.wallet,title:String(o.title||''),booking:o.booking||null,order:o.order||null,
    why:'',busy:false,err:'',decline:!!o.decline,ret:document.activeElement};
  _payRfDraw();
  _stoFocusLater('pay-rf',S._payRf.decline?'pay-rf-why':'pay-rf-amt');
}
function _payRfClose(){const P=S._payRf;if(P&&P.busy)return;S._payRf=null;_payRfDraw();if(P&&P.ret&&P.ret.focus)try{P.ret.focus();}catch(_){}} // a refund on its way keeps its dialog: closed, it went through unseen and a second one followed
function _on__payRfBg(event,el){if(event.target===el)_payRfClose();}
function _payRfGoTxt(P){return P.decline?t('payDeclineBtn'):t('payRefundGo').replace('{0}',_money(Number(P.amt)||0,_NOISO));}
function _payRfDraw(){
  const P=S._payRf;let m=document.getElementById('pay-rf');
  if(!P){if(m){m.style.display='none';m.innerHTML='';}return;}
  if(!m){m=document.createElement('div');m.id='pay-rf';document.body.appendChild(m);}
  const dest=(k,l,off)=>`<button type="button" class="toggle-btn${P.dest===k?' active':''}" aria-pressed="${P.dest===k}"${off?' disabled':''} data-on-click="${_on("_payRfDest",k)}">${esc(t(l))}</button>`;
  const body=P.decline?`<p class="sto-muted">${esc(t('payDeclineBody'))}</p>`:`
    <div class="form-group"><label for="pay-rf-amt">${esc(t('payAmount'))}${P.max?` · ${esc(t('payUpTo').replace('{0}',_money(P.max,_NOISO)))}`:''}</label>
      <input id="pay-rf-amt" type="text" data-num inputmode="decimal" min="0" step="0.01"${P.max?` max="${P.max}"`:''} value="${esc(P.amt)}" data-on-input="${_on("_payRfIn","amt",_P("value"))}"></div>
    <div class="form-group"><div class="lk-ci-lbl" id="pay-rf-dl">${esc(t('payRefundTo'))}</div>
      <div class="ci-opts" role="group" aria-labelledby="pay-rf-dl">${dest('card','payToCard')}${dest('wallet','payToWallet',!P.wallet)}</div>
      ${P.wallet?'':`<div class="sto-muted">${esc(t('payNoWallet'))}</div>`}</div>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__payRfBg',_EV,_EL)}"><div class="confirm-box pay-rf-box" role="dialog" aria-modal="true" aria-labelledby="pay-rf-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="pay-rf-t">${esc(t(P.decline?'payDeclineTitle':'payRefundTitle').replace('{0}',P.title))}</div>
      <button type="button" data-on-click="${_on('_payRfClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close"${P.busy?' disabled':''}>&times;</button></div>
    <div class="chrome-dbody">${body}
      <div class="form-group"><label for="pay-rf-why">${esc(t('payReason'))}</label><textarea id="pay-rf-why" rows="2" maxlength="200" data-on-input="${_on("_payRfIn","why",_P("value"))}">${esc(P.why)}</textarea></div>
      ${P.err?`<div class="sto-err" role="alert">${esc(P.err)}</div>`:''}</div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_payRfClose')}"${P.busy?' disabled':''}>${esc(t('cancelBtn'))}</button>
      <button type="button" class="${P.decline?'btn-red':'btn-primary'}" id="pay-rf-go" data-on-click="${_on(P.decline?'_payDecGo':'_payRfGo')}"${P.busy?' disabled aria-busy="true"':''}>${esc(_payRfGoTxt(P))}</button></div>
  </div></div>`;
}
function _payRfIn(k,v){
  const P=S._payRf;if(!P)return;
  P[k]=String(v??'');
  if(k==='amt'){const b=document.getElementById('pay-rf-go');if(b)b.textContent=_payRfGoTxt(P);}
}
function _payRfDest(k){const P=S._payRf;if(!P||(k==='wallet'&&!P.wallet))return;P.dest=k==='wallet'?'wallet':'card';_payRfDraw();}
function _payRfSay(e){
  const m=String((e&&e.message)||''),k=Object.keys(PAY_RF_ERR).find(c=>m.indexOf(c)===0);
  if(k)return t(PAY_RF_ERR[k]);
  if(/^(ADMIN_ONLY|CAP_REFUND|PIN_REQUIRED|MANAGER_REQUIRED|STAFF_ONLY|NOT_FOUND)/.test(m))return(e&&e.said)||_rpcSay(e);
  return t('payErrGateway').replace('{0}',m.replace(/^[A-Z_]+:\s*/,'').slice(0,120)||'?');
}
// POST <website>/api/pay/refund with the staff session's token. Answers {data} or {error:{message:CODE}}, as an RPC does.
async function _payRefundCall(body){
  const w=await _stoWebPost('/api/pay/refund',body);if(w.error)return w;
  const d=w.d;
  if(d&&d.ok===true)return{data:d};
  // The website answers 'gateway' both for a refusal and for a refund it left pending, whose outcome Moyasar did not say
  // (web17-4): the refund's row tells them apart. One left pending was sent and is waiting for the gateway, not failed.
  if(d&&d.error==='gateway'&&d.id){
    let s=null;try{const q=await sb.from('payment_refunds').select('status').eq('id',d.id).maybeSingle();s=q&&!q.error&&q.data?q.data.status:null;}catch(_){}
    // done: the provider had given it back already (its own dashboard), and its total has closed our row (20261226020000)
    if(s==='pending'||s==='done')return{data:{...d,ok:true,status:s,error:undefined}};
  }
  return{error:{message:String((d&&d.error)||('HTTP '+w.status)).slice(0,200)}};
}
async function _payRfGo(){
  const P=S._payRf;if(!P||P.busy||P.decline)return;
  if(_roNow()){_roRefusal();return;}
  const say=k=>{P.err=t(k);_payRfDraw();};
  if(!isAdmin())return say('adminOnlyMsg');
  const amt=Math.round((Number(P.amt)||0)*100)/100;
  if(!(amt>0)||(P.max&&amt>P.max+0.001))return say('payErrAmount');
  const why=P.why.trim();
  if(!why){say('payWhyNeed');const i=document.getElementById('pay-rf-why');if(i)i.focus();return;}
  if(_isOffline())return say('errNoInternet');
  P.busy=true;P.err='';_payRfDraw();
  const body={amount:amt,dest:P.dest,reason:why.slice(0,200)};
  if(P.refund)body.refund=P.refund;else body.payment=P.payment;
  let r;try{r=await _gatedRpc(t('payRefundBtn'),a=>_payRefundCall({...body,op:a.p_op,approval:a.p_approval}),{kind:'refund',amount:amt});}catch(e){r={error:e};} // busy always ends: it holds the dialog open
  const here=S._payRf===P; // the dialog is gone: the outcome is still said, logged and read again, only not drawn
  P.busy=false;
  if(r===null){if(here)_payRfDraw();return;}
  if(r.error){if(here){P.err=_payRfSay(r.error);_payRfDraw();}else toast(_payRfSay(r.error),'error');_payAfter(P);return;}
  const d=r.data||{},toWal=d.dest==='wallet'||P.dest==='wallet';
  haptic();toast(t(toWal?'payRefundedWal':d.status==='done'?'payRefundedCard':'payRefundSent').replace('{0}',_money(d.amount||amt,_NOISO)));
  logAction(_lgw(()=>`${t('payRefundBtn')} ${P.title}: ${_money(amt,_NOISO)} · ${t(toWal?'payToWallet':'payToCard')} · ${why}`),{k:'refund',e:P.order?'store_order':P.booking?'booking':'payment',id:P.order||P.booking||P.payment||P.refund,amt});
  if(here){S._payRf=null;_payRfDraw();}
  if(P.order)_stoPush(P.order,'refund'); // N04
  _payAfter(P);
}
async function _payDecGo(){
  const P=S._payRf;if(!P||P.busy||!P.decline)return;
  if(_roNow()){_roRefusal();return;}
  const why=P.why.trim();
  if(!why){P.err=t('payWhyNeed');_payRfDraw();return;}
  P.busy=true;P.err='';_payRfDraw();
  let r;try{r=await sb.rpc('staff_pay_refund_decline',{p_refund:P.refund,p_reason:why.slice(0,200)});}catch(e){r={error:e};}
  const here=S._payRf===P; // as _payRfGo: said and logged even with the dialog gone
  P.busy=false;
  if(r.error){if(here){P.err=_payRfSay(r.error);_payRfDraw();}else toast(_payRfSay(r.error),'error');return;}
  toast(t('payDeclined'));
  logAction(_lgw(()=>`${t('payDecline')} ${P.title}: ${why}`),{k:'refund',e:'payment_refund',id:P.refund});
  if(here){S._payRf=null;_payRfDraw();}
  _payAfter(P);
}
// After a refund or a decline (or a refusal, which may still have written a failed refund): what shows it is read again.
function _payAfter(P){
  _stoCounts(true);
  const O=S._sto;if(O&&(O.orders||O.pend)){O.at=0;O.pat=0;_stoLoad(true);if(O.pend)_stoPendLoad(true);}
  if(S._pay){_payLoad(true);_payOwedLoad(true);}
  if(P&&P.booking)Promise.resolve(_reloadRows([P.booking])).then(()=>{try{renderStaffQueue();}catch(_){}},()=>{});
}

// ── Payments: every online payment, the refunds owed, the settings ──
function _payDayBack(n){return _ksaDay(Date.now()-n*864e5);}
function _pay(){return S._pay||(S._pay={rows:null,err:false,gone:false,at:0,busy:false,from:_payDayBack(30),to:todayStr(),toAuto:true,kind:'',st:'',q:'',owed:null,opays:{},oprf:{},oorders:{},oerr:false,oat:0,obusy:false,set:null});}
async function _payLoad(force){
  const W=_pay();if(!sb||W.busy||(!force&&W.at&&Date.now()-W.at<3e4))return;
  if(W.toAuto)W.to=todayStr(); // "To" as it opened is today, whichever day that now is: a page left open past midnight lists the new day's payments
  W.busy=true;W.at=Date.now();
  const key=W.from+'|'+W.to+'|'+W.kind;
  // beside the list (the newest 500), the figures over every payment in the range, by status (staff_payment_figures): the
  // Paid, Taken and Refunded numbers were the newest 500's alone (bug hunt 2026-11-18, app17-3); a database without it: the list's
  // From after To is read the right way round and the boxes stay as typed: the other one is often still to be set
  const back=W.from&&W.to&&W.to<W.from,args={p_from:(back?W.to:W.from)||null,p_to:(back?W.from:W.to)||null,p_kind:W.kind||null};
  // Page by page, 500 at a time (bug hunt 2026-11-18, sql11-4: staff_payments p_offset / p_limit): the list stopped at the newest
  // 500 of the range, so older payments could not be found or refunded from it. A database without the paging: one read, as before.
  const pages=async()=>{
    if(!W.pgGone){const all=[],seen=new Set();
      for(let off=0;off<20000;off+=500){
        let p;try{p=await sb.rpc('staff_payments',{...args,p_offset:off,p_limit:500});}catch(e){p={error:e};}
        if(p.error){if(off===0&&_rpcAbsent(p.error)){W.pgGone=true;break;}return p;}
        const d=Array.isArray(p.data)?p.data:[];d.forEach(x=>{const k=x&&x.id;if(k==null||!seen.has(k)){if(k!=null)seen.add(k);all.push(x);}});
        if(d.length<500||key!==W.from+'|'+W.to+'|'+W.kind)return{data:all,error:null};
      }
      if(!W.pgGone)return{data:all,error:null};}
    return sb.rpc('staff_payments',args);
  };
  let r,f;try{[r,f]=await Promise.all([pages(),W.figsGone?null:sb.rpc('staff_payment_figures',args).then(x=>x,e=>({error:e}))]);}catch(e){r={error:e};}
  W.busy=false;
  if(key!==W.from+'|'+W.to+'|'+W.kind){_payLoad(true);return;} // the filter moved while it was on the way
  if(f&&f.error&&_rpcAbsent(f.error))W.figsGone=true;
  const fd=f&&!f.error&&f.data&&typeof f.data==='object'&&!Array.isArray(f.data)&&f.data.ok===true&&f.data.by&&typeof f.data.by==='object'?f.data.by:null;
  W.figs=fd?{key,by:fd}:null;
  if(r.error){W.err=true;W.gone=_stoMissing(r.error);}else{W.err=false;W.gone=false;W.rows=Array.isArray(r.data)?r.data:[];}
  _payRepaint();
}
// The refunds owed (due or failed) and those on their way to a card (pending), with their payments and orders.
async function _payOwedLoad(force){
  const W=_pay();if(!sb||W.obusy||(!force&&W.oat&&Date.now()-W.oat<3e4))return;
  W.obusy=true;W.oat=Date.now();
  // every refund owed, page after page (bug hunt 2026-12-09: the 300 newest left older ones out of the list and the badge)
  let r;try{r=await _pagedAll(()=>sb.from('payment_refunds').select('id,payment_id,provider_id,amount,dest,status,reason,booking_id,order_id,by_name,error,created_at,done_at').in('status',['due','failed','pending']).order('created_at',{ascending:false}).order('id'));}catch(e){r={error:e};}
  if(r&&!r.error){
    const rows=r.data||[],pids=[...new Set(rows.map(x=>x.payment_id).filter(Boolean))],oids=[...new Set(rows.map(x=>x.order_id).filter(Boolean))];
    let a=null,b=null,f=null;
    // with what each payment already gave back (a card refund on its way, a wallet refund done), so a refund owed opens at what
    // the payment can still return, as _stoRefund and _payRefundOf do (bug hunt 2026-11-11: the full figure, refused PAY_TOO_MUCH)
    // by ids in parts of 150, so a long list stays within the request's length
    const byIds=async(ids,mk)=>{const out=[];for(let i=0;i<ids.length;i+=150){const x=await mk(ids.slice(i,i+150));if(x.error)return x;out.push(...(x.data||[]));}return{data:out};};
    try{[a,b,f]=await Promise.all([byIds(pids,L=>sb.from('payments').select('id,kind,ref,refs,customer_id,amount,refunded,status,method,brand,last4,description,paid_at,provider_id').in('id',L)),
      byIds(oids,L=>sb.from('store_orders').select('id,no,name,customer_id').in('id',L)),
      byIds(pids,L=>sb.from('payment_refunds').select('payment_id,amount,dest,status').in('payment_id',L).in('status',['pending','done']))]);}catch(e){a={error:e};}
    if(a&&!a.error)W.opays=Object.fromEntries((a.data||[]).map(p=>[p.id,p]));
    if(f&&!f.error){const m={};(f.data||[]).forEach(x=>{(m[x.payment_id]=m[x.payment_id]||[]).push(x);});W.oprf=m;}
    if(b&&!b.error)W.oorders=Object.fromEntries((b.data||[]).map(o=>[o.id,o]));
  }
  W.obusy=false;
  if(!r||r.error)W.oerr=true;
  else{W.oerr=false;W.owed=r.data||[];S._payOwedN=W.owed.filter(x=>x.status==='due'||x.status==='failed').length;_stoTabLabelSync();}
  _payRepaint();
}
function _payRepaint(){if(S.view==='staff'&&S.staffTab==='payments')renderPayments();}
function renderPayments(){
  const el=document.getElementById('tab-payments');if(!el)return;
  _draftReg('payset','payments',()=>{const W=_pay();return !!W.set&&JSON.stringify(W.set)!==JSON.stringify(_paySetVals());},()=>{_pay().set=null;}); // its settings, typed and not saved (s10, item 40)
  _draftReg('xpset','payments',()=>{const W=_pay();return !!W.xset&&_stoJs(W.xset)!==_stoJs(_xpSetVals());},()=>{_pay().xset=null;}); // and Experiences' (2026-11-18)
  const adm=isAdmin(),v=S.payView==='refunds'?'refunds':S.payView==='xp'?'xp':S.payView==='settings'&&adm?'settings':'all';
  if(v==='all')_payLoad();else if(v==='refunds')_payOwedLoad();else{if(v==='xp')_xpLoad();_paySetLoad();}
  const a=document.activeElement,fid=a&&a.id&&el.contains(a)?a.id:'',sel=fid&&typeof a.selectionStart==='number'?[a.selectionStart,a.selectionEnd]:null;
  const tab=(k,l)=>`<button type="button" class="filter-pill${v===k?' active':''}" aria-pressed="${v===k}" data-on-click="${_on("_payView",k)}">${esc(t(l))}${k==='refunds'&&S._payOwedN?` <span class="tab-badge">${S._payOwedN}</span>`:''}</button>`;
  el.innerHTML=`${_secHead(esc(t('tabPayments')))}
    <div class="filter-bar pay-views"><div class="filter-row sec-tabs">${tab('all','payAll')}${tab('refunds','payOwed')}${tab('xp','payKXp')}${adm?tab('settings','paySettings'):''}</div></div>
    <div class="form-section ws-mt0">${v==='refunds'?_payOwedHtml():v==='xp'?_xpHtml():v==='settings'?_paySetHtml():_payAllHtml()}</div>`;
  _figFit(el);
  const k=fid&&document.getElementById(fid);
  if(k){try{k.focus({preventScroll:true});if(sel!=null&&k.setSelectionRange)k.setSelectionRange(sel[0],sel[1]);}catch(_){}}
}
function _payView(k){S.payView=PAY_VIEWS.includes(k)?k:'all';_pushNav();renderPayments();}
function _paySet(k,v){const W=_pay();W[k]=String(v||'');W.n=0;if(k==='to')W.toAuto=false;if(k==='from'||k==='to'||k==='kind'){W.rows=null;W.at=0;}renderPayments();}
function _payQ(v){const W=_pay();W.q=String(v||'');W.n=0;const h=document.getElementById('pay-list');if(h)h.innerHTML=_payListHtml();}
function _payMore(){const W=_pay();W.n=(W.n||STO_PAGE)+STO_PAGE;const h=document.getElementById('pay-list');if(h)h.innerHTML=_payListHtml();}
function _payCsv(){
  const L=_payShown();if(!L.length){toast(t('payNone'),'warning');return;}
  _downloadCsv('payments.csv',[[t('colDate'),t('payKind'),t('nameLabel'),t('payCsvWhat'),t('payReceiptNo'),t('payMethod'),t('colStatus'),t('stoTotal'),t('payRefundedCol')],
    ...L.map(p=>[fmtStamp(p.paid_at||p.created_at),t(PAY_KIND[p.kind]||'payKOrder'),p.customer||'',p.description||'',p.receipt_no!=null?String(p.receipt_no):'',_payCardTxt(p)||'',_payStTxt(p.status),Number(p.amount)||0,Number(p.refunded)||0])],t('tabPayments'));
}
// A payer's name opens their account window (ui30); a guest's stays text.
function _payWho(cid,name){return cid?`<button type="button" class="sto-who" dir="auto" data-on-click="${_on('_payAcct',String(cid))}">${esc(name||t('payGuest'))}</button>`:`<span dir="auto">${esc(name||t('payGuest'))}</span>`;}
function _payAcct(cid){openAccountHistory(String(cid));}
function _payAllHtml(){
  const W=_pay();
  if(W.gone)return _emptyState(esc(t('stoNoDb')));
  const opt=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`;
  const main=_fField(esc(t('payFrom')),`<input type="date" id="pay-from" aria-label="${esc(t('payFrom'))}" value="${esc(W.from)}" data-on-change="${_on("_paySet","from",_P("value"))}">`)
    +_fField(esc(t('payTo')),`<input type="date" id="pay-to" aria-label="${esc(t('payTo'))}" value="${esc(W.to)}" data-on-change="${_on("_paySet","to",_P("value"))}">`)
    +_fField(esc(t('payKind')),`<select id="pay-kind" aria-label="${esc(t('payKind'))}" data-on-change="${_on("_paySet","kind",_P("value"))}">${PAY_KINDS.map(([k,l])=>opt(k,t(l),W.kind===k)).join('')}</select>`)
    +_fField(esc(t('colStatus')),`<select id="pay-st" aria-label="${esc(t('colStatus'))}" data-on-change="${_on("_paySet","st",_P("value"))}">${opt('',t('filterAll'),!W.st)}${Object.keys(PAY_ST).filter(k=>k!=='initiated').map(k=>opt(k,_payStTxt(k),W.st===k)).join('')}</select>`);
  // one toolbar: search, Filters, saved views and Export (ui30, item 17)
  const filt=`<div class="filter-bar">${listToolbar({key:'pay',q:{v:W.q,fn:_on("_payQ",_P("value")),ph:t('paySearch'),id:'pay-q'},
    f:[main,'',[{key:'from',kind:'text',isOn:()=>W.from!==_payDayBack(30)||!W.toAuto,clear:()=>{W.from=_payDayBack(30);W.to=todayStr();W.toAuto=true;W.rows=null;W.at=0;}},{key:'kind',kind:'select',isOn:()=>!!W.kind,clear:()=>{W.kind='';W.rows=null;W.at=0;}},..._fS(W,'st')]],
    views:'payments',csv:W.rows&&W.rows.length?_on('_payCsv'):''})}</div>`;
  if(!W.rows)return filt+(W.err?_loadErr(esc(t('errConnection')),_on("_payLoad",true)):skeletonList());
  return filt+`<div id="pay-list">${_payListHtml()}</div>`;
}
function _payShown(){
  const W=_pay(),ws=W.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return(W.rows||[]).filter(p=>(!W.st||p.status===W.st)&&(!ws.length||(h=>_sxHit(h,ws))([p.description,p.customer,p.receipt_no,p.last4,p.brand,p.ref,p.provider_id].filter(x=>x!=null&&x!=='').join(' ').toLowerCase())));
}
function _payListHtml(){
  const L=_payShown(),r2=n=>Math.round(n*100)/100,W=_pay(),TOOK=['paid','partly_refunded','refunded'];
  const took=L.filter(p=>TOOK.includes(p.status));
  let back=r2(L.flatMap(p=>(p.refunds||[]).filter(r=>r.status==='done'&&(r.dest==='card'||r.dest==='wallet'))).reduce((n,r)=>n+(Number(r.amount)||0),0));
  let tookN=took.length,taken=r2(took.reduce((n,p)=>n+(Number(p.amount)||0),0));
  // the list holds the newest 500 only: when the range has more and no search is typed, the figures are the server's over all of them
  const F=W.figs&&W.figs.key===W.from+'|'+W.to+'|'+W.kind?W.figs.by:null,fn=x=>Number(x&&x.n)||0;
  if(F&&!W.q.trim()&&Object.values(F).reduce((n,x)=>n+fn(x),0)>(W.rows||[]).length){
    const sts=Object.keys(F).filter(k=>!W.st||k===W.st),tk=sts.filter(k=>TOOK.includes(k));
    tookN=tk.reduce((n,k)=>n+fn(F[k]),0);taken=r2(tk.reduce((n,k)=>n+(Number(F[k]&&F[k].amount)||0),0));back=r2(sts.reduce((n,k)=>n+(Number(F[k]&&F[k].back)||0),0));
  }
  const figs=`<div class="stats-row pay-figs">
    <div class="stat-card"><div class="stat-num">${tookN}</div><div class="stat-label">${esc(t('payFigPaid'))}</div></div>
    <div class="stat-card"><div class="stat-num">${_money(taken)}</div><div class="stat-label">${esc(t('payFigTaken'))}</div></div>
    <div class="stat-card"><div class="stat-num">${_money(back)}</div><div class="stat-label">${esc(t('payFigRefunded'))}</div></div></div>`;
  if(!L.length)return figs+_emptyState(esc(t('payNone')));
  const N=W.n||STO_PAGE;
  return figs+`<div class="pay-list">${L.slice(0,N).map(_payRowHtml).join('')}</div>`
    +`<div class="am-meta sto-count">${esc(t('lsNofM').replace('{0}',Math.min(N,L.length)).replace('{1}',L.length))}${L.length>N?` · <button type="button" class="btn-sm btn-secondary sto-more" data-on-click="${_on('_payMore')}">${esc(t('amShowMore').replace('{0}',Math.min(STO_PAGE,L.length-N)))}</button>`:''}</div>`;
}
function _payRowHtml(p){
  const can=isAdmin()&&(p.status==='paid'||p.status==='partly_refunded')&&_payRoom(p,p.refunds)>0;
  const rf=(p.refunds||[]).filter(r=>r.status!=='declined');
  return`<div class="pay-row pay-st-${esc(p.status)}">
    <div class="pay-r-when">${esc(_stoWhen(p.paid_at||p.created_at))}<span class="sto-muted">${esc(t(PAY_KIND[p.kind]||'payKOrder'))}</span></div>
    <div class="pay-r-what"><b>${esc(p.description||'')}</b><span class="sto-muted">${_payWho(p.customer_id,p.customer)}${p.receipt_no!=null?` · ${esc(t('payReceiptNo'))} ${esc(String(p.receipt_no))}`:''}</span></div>
    <div class="pay-r-how">${esc(_payCardTxt(p)||'—')}</div>
    <div class="pay-r-amt">${_money(p.amount)}${Number(p.refunded)>0?`<span class="sto-muted">${esc(t('payRefundedN').replace('{0}',_money(p.refunded,_NOISO)))}</span>`:''}</div>
    <div class="pay-r-st">${_pill(_stTone('pay-p-'+esc(p.status)),esc(_payStTxt(p.status)),'sto-pill pay-p-'+esc(p.status))}${rf.length?`<span class="sto-muted">${esc(rf.map(r=>`${_money(r.amount,_NOISO)} ${t(PAY_RF_ST[r.status]||'payRfDue')}`).join(' · '))}</span>`:''}</div>
    <div class="pay-r-acts">${_payLinkHtml(p)}${can?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_payRefundOf",p.id)}">${esc(t('payRefundQ'))}</button>`:''}</div>
  </div>`;
}
function _payLinkHtml(p){
  const b=(fn,arg,l)=>`<button type="button" class="btn-sm btn-muted" data-on-click="${_on(fn,arg)}">${esc(t(l))}</button>`;
  if(p.kind==='order'&&p.ref)return b('_payGoOrder',p.ref,'payOpenOrder');
  if(p.kind==='booking'&&(p.refs||[]).length)return b('_payGoBooking',p.refs[0],'payOpenBooking');
  if(p.kind==='locker')return b('_payGoLockers','','payOpenLockers');
  if(p.kind==='topup'&&p.customer_id)return b('_payGoWallet',p.customer_id,'payOpenWallet');
  return'';
}
function _payRefundOf(pid){
  const p=(_pay().rows||[]).find(x=>x.id===pid);if(!p)return;
  const due=(p.refunds||[]).find(r=>r.status==='due'||r.status==='failed'),room=_payRoom(p,p.refunds),owe=due?_payOwed(due,p,p.refunds):room;
  _payRfOpen({payment:p.id,refund:due?due.id:null,amount:owe,max:owe,wallet:!!p.customer_id&&p.kind!=='topup',title:p.description||'',
    order:p.kind==='order'?p.ref:null,booking:p.kind==='booking'&&(p.refs||[]).length===1?p.refs[0]:null});
}
function _payGoOrder(id){S.stoView='orders';setStaffTab('store');if(_stoOrder(id)){_stoOpen(id);return;}S._stoOpenAfter=id;_stoLoad(true);} // opened once the list holds it
function _payGoBooking(id){const e=_qGet(id);if(!e){toast(t('payNotHere'),'info');return;}setStaffTab('queue',{sid:e.sessionId});openModal(id);}
function _payGoLockers(){setStaffTab('lockers');}
function _payGoWallet(cid){_cwOpen(cid);}
function _payOwedRow(id){return(_pay().owed||[]).find(r=>r.id===id)||null;}
function _payOwedCid(r){const W=_pay(),p=r&&W.opays[r.payment_id],o=r&&r.order_id&&W.oorders[r.order_id];return(p&&p.customer_id)||(o&&o.customer_id)||'';}
// What a refund owed is for: the order, the booking, the locker (a locker paid online and cancelled before its key was given,
// reason 'locker <rental>'), else its payment's description.
function _payRfWhat(r){
  if(!r)return'';
  const W=_pay(),o=r.order_id&&W.oorders[r.order_id],p=W.opays[r.payment_id];
  if(o)return _stoNo(o)+(o.name?' · '+o.name:'');
  if(r.booking_id){const e=_qGet(r.booking_id);return e?`#${e.queueNum??''} ${e.name||''}`:(p&&p.description)||t('payKBooking');}
  if(/^locker /.test(String(r.reason||'')))return t('payKLocker')+(p&&p.description?' · '+p.description:'');
  return(p&&p.description)||'';
}
function _payOwedHtml(){
  const W=_pay();
  if(!W.owed)return W.oerr?_loadErr(esc(t('errConnection')),_on("_payOwedLoad",true)):skeletonList();
  if(!W.owed.length)return _emptyState(esc(t('payOwedNone')));
  const adm=isAdmin(),ed=_editOk('payments');
  return`<div class="pay-list">${W.owed.map(r=>{
    const p=W.opays[r.payment_id]||null,cid=_payOwedCid(r),c=cid&&_custById(cid),why=/^locker /.test(String(r.reason||''))?'':r.reason;
    // Decline is an admin's too: staff_pay_refund_decline answers ADMIN_ONLY to anyone else (bug hunt 2026-11-18, app17-5)
    const acts=r.status==='pending'||!ed||!adm?'':`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("_payOwedDo",r.id,'card')}">${esc(t(r.status==='failed'?'payRetryCard':'payToCard'))}</button>
        <button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_payOwedDo",r.id,'wallet')}"${cid&&!_payTopOwn(r,p)?'':' disabled'}>${esc(t('payToWallet'))}</button>
        <button type="button" class="btn-sm btn-muted" data-on-click="${_on("_payDecOpen",r.id)}">${esc(t('payDecline'))}</button>`;
    return`<div class="pay-row pay-rf-${esc(r.status)}">
      <div class="pay-r-when">${esc(_stoWhen(r.created_at))}<span class="sto-muted">${esc(t(PAY_RF_ST[r.status]||'payRfDue'))}</span></div>
      <div class="pay-r-what"><b>${esc(_payRfWhat(r))}</b><span class="sto-muted">${esc([c&&c.name,why,_stoByTxt(r.by_name)].filter(Boolean).join(' · '))}</span>${r.status==='failed'&&r.error?`<span class="sto-err">${esc(r.error)}</span>`:''}${r.status==='pending'?`<span class="sto-muted">${esc(t('payPendingNote'))}</span>`:''}</div>
      <div class="pay-r-how">${esc(p?_payCardTxt(p)||'—':'—')}</div>
      <div class="pay-r-amt">${_money(r.amount)}</div>
      <div class="pay-r-acts">${acts}</div>
    </div>`;}).join('')}</div>`;
}
// A wallet top-up's own money goes back to the card only (staff_pay_refund_begin answers PAY_DEST for the wallet, bug hunt
// 2026-11-10): a refund owed on that same Moyasar payment. One owed on another payment (paid twice) may go to the wallet.
function _payTopOwn(r,p){return !!p&&p.kind==='topup'&&((r&&r.provider_id)||p.provider_id)===p.provider_id;}
function _payOwedDo(id,dest){
  const r=_payOwedRow(id);if(!r)return;
  const W=_pay(),cid=_payOwedCid(r),p=W.opays[r.payment_id],owe=_payOwed(r,p,(W.oprf||{})[r.payment_id]||[]);
  _payRfOpen({refund:id,amount:owe,max:owe,dest,wallet:!!cid&&!_payTopOwn(r,p),title:_payRfWhat(r),order:r.order_id||null,booking:r.booking_id||null});
}
function _payDecOpen(id){if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}const r=_payOwedRow(id);if(!r)return;_payRfOpen({refund:id,amount:Number(r.amount),title:_payRfWhat(r),decline:true});}

// ── Payments > Settings (admins): the site_content keys the website and the database read (pay.* and the legal line
// site.legal.*; the store.* keys are Store > Settings' since 2026-11-19, _spcSetHtml), written as the Website editor
// writes them (_webRestore: upsert, or a delete for a key left empty;
// site_content_history keeps each change and the Website editor can put one back), with an Undo.
// The legal identity's defaults are the website's own (content/pages/site.ts, the company's certificates).
const PAY_LEGAL_DEF={en:'MicroMobility Company Ltd.',ar:'شركة التنقل الدقيق المحدودة',cr:'1009107240',vat:'312555068900003'};
const PAY_HM=/^([01]\d|2[0-3]):[0-5]\d$/;
function _paySetLoad(){const Wb=_web();if(!Wb.loaded&&!Wb.busy)Promise.resolve(_webLoad()).then(()=>{_pay().set=null;_payRepaint();},()=>{});}
function _paySetVals(){
  const R=_web().rows,v=k=>R[k]?R[k].value:undefined,num=(k,d)=>{const x=v(k);return typeof x==='number'?String(x):String(d);};
  const ob=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{},str=x=>typeof x==='string'?x:'';
  const mono=k=>{const o=ob(v('site.legal.'+k));return typeof o.en==='string'?o.en:null;},ln=ob(v('site.legal.legalName')),vat=mono('vat'),biz=String(ob(v('biz.public')).vat_no||'').trim();
  return{en:v('pay.enabled')===true,bk:['required','optional','off'].includes(v('pay.bookings'))?v('pay.bookings'):'required',hold:num('pay.holdMinutes',15),rdays:num('pay.refundDays',1),
    top:v('pay.topup')===true,tmin:num('pay.topupMin',20),tmax:num('pay.topupMax',1000),
    lgEn:typeof ln.en==='string'?ln.en:PAY_LEGAL_DEF.en,lgAr:typeof ln.ar==='string'?ln.ar:PAY_LEGAL_DEF.ar,cr:mono('cr')??PAY_LEGAL_DEF.cr,ecr:mono('ecr')??'',
    vat:vat&&/^\d{15}$/.test(vat)?vat:/^\d{15}$/.test(biz)?biz:PAY_LEGAL_DEF.vat,sbc:str(ob(v('site.legal.sbc')).href)};
}
// The 2026-11-18 build's store keys (the website's B2-B4), as the website reads a key that is absent: Store > Settings' (_spcSetVals) since 2026-11-19
function _paySetVals2(v,ob,str){
  const int=(x,d)=>String(Number.isInteger(x)?x:d),wins=x=>(Array.isArray(x)?x:[]).map(y=>({id:str(ob(y).id),from:str(ob(y).from),to:str(ob(y).to)}));
  const ck=ob(v('store.checkup')),sh=ob(v('store.sessionHandover')),ho=ob(v('store.handover')),rm=ob(v('store.ramadan')),sc=ob(v('store.slotChange')),oc=ob(v('store.orderBy')),by=ob(oc.by);
  return{ckOn:ck.on!==false&&ck.weeks!==0,ckW:int(ck.weeks>0?ck.weeks:null,12),coOn:v('store.company.on')===true,pinOn:v('store.pin.on')===true,lrnOn:v('store.learning.on')===true,
    shOn:sh.on===true,shDays:int(sh.days,21),hoOn:ho.on===true,hoMin:int(ho.minutes,20),hoCap:int(ho.cap,1),hoAhead:int(ho.ahead,6),
    hoSkip:(Array.isArray(ho.skip)?ho.skip:[5]).filter(d=>Number.isInteger(d)&&d>=0&&d<=6).sort(),hoHrs:wins(Array.isArray(ho.hours)?ho.hours:[{from:'16:00',to:'21:00'}]),
    rmOn:rm.on===true,rmFrom:str(rm.from),rmTo:str(rm.to),rmTimes:wins(rm.times),rmHrs:wins(rm.hours),qDays:int(v('store.quoteDays'),7),gcw:v('store.giftCardWallet.on')===true,
    scOn:sc.on!==false,scH:int(sc.hours,24),scMax:int(sc.max,2),push:v('store.push.on')===true,
    obEn:str(oc.en),obAr:str(oc.ar),obDay:str(oc.day),obPu:str(by.pickup),obJ:str(by.jeddah),obK:str(by.ksa)};
}
// A settings draft, with what it was made from beside it (k+'0'): one nobody has typed in follows the rows as they are read
// again, and a save writes only what was changed here (full review 2026-12-22: a draft made on the first paint was compared
// with the rows read since, so saving one field put every other field back to its old value over another admin's change).
function _setDraft(W,k,vals){
  if(W[k]&&W[k+'0']&&_stoJs(W[k])===_stoJs(W[k+'0'])&&_stoJs(vals())!==_stoJs(W[k+'0']))W[k]=null; // untouched, and the rows have moved since
  if(!W[k]){W[k]=vals();W[k+'0']=JSON.parse(JSON.stringify(W[k]));}
  return W[k];
}
function _paySetD(){return _setDraft(_pay(),'set',_paySetVals);}
function _paySetHtml(){
  const Wb=_web();
  if(!Wb.loaded||Wb.busy&&!Object.keys(Wb.rows||{}).length)return Wb.err?_loadErr(esc(t('errConnection')),_on("_paySetReload")):skeletonList();
  if(Wb.missing)return _emptyState(esc(t('stoNoDb')));
  if(Wb.err&&!Object.keys(Wb.rows||{}).length)return _loadErr(esc(t('errConnection')),_on("_paySetReload"));
  const D=_paySetD(),ro=!_editOk('payments'),dis=ro?' disabled':'';
  const chk=(id,k,l)=>`<label class="sto-chk" for="${id}"><input type="checkbox" id="${id}"${D[k]?' checked':''}${dis} data-on-change="${_on("_paySetIn",k,_P("checked"))}"> <span>${esc(t(l))}</span></label>`;
  const num=(id,k,l,min,max,unit)=>`<div class="form-group pay-set-n"><label for="${id}">${esc(t(l))}${unit?` <span class="sto-muted">(${esc(t(unit))})</span>`:''}</label><input id="${id}" type="text" data-num inputmode="numeric" min="${min}" max="${max}" step="1" value="${esc(D[k])}"${dis} data-on-input="${_on("_paySetIn",k,_P("value"))}"></div>`;
  const txt=(id,k,l,max,ph,dir)=>`<div class="form-group pay-set-n"><label for="${id}">${esc(t(l))}</label><input id="${id}" type="text" maxlength="${max}" autocomplete="off"${dir?` dir="${dir}"`:''} value="${esc(D[k])}"${ph?` placeholder="${esc(ph)}"`:''}${dis} data-on-input="${_on("_paySetIn",k,_P("value"))}"></div>`;
  const bk=[['required','paySetBkReq'],['optional','paySetBkOpt'],['off','paySetBkOff']].map(([k,l])=>`<option value="${k}"${D.bk===k?' selected':''}>${esc(t(l))}</option>`).join('');
  _paySetHistLoad();
  const hist=_pay().hist||(Wb.hist||[]).filter(h=>/^(pay|site\.legal)\./.test(String(h.key||''))).slice(0,12);
  return`<div class="pay-set">
    <section class="pay-set-sec" aria-labelledby="ps-h1"><h2 id="ps-h1">${esc(t('paySetPay'))}</h2>
      ${chk('ps-en','en','paySetEnabled')}
      <div class="form-group pay-set-n"><label for="ps-bk">${esc(t('paySetBk'))}</label><select id="ps-bk"${dis} data-on-change="${_on("_paySetIn","bk",_P("value"))}">${bk}</select></div>
      <div class="pay-set-row">${num('ps-hold','hold','paySetHold',5,60,'paySetMins')}${num('ps-rdays','rdays','paySetRefundDays',0,30,'paySetDays')}</div>
    </section>
    <section class="pay-set-sec" aria-labelledby="ps-h2"><h2 id="ps-h2">${esc(t('paySetTopup'))}</h2>
      ${chk('ps-top','top','paySetTopupOn')}
      <div class="pay-set-warn" role="note">${esc(t('paySetTopupWarn'))}</div>
      <div class="pay-set-row">${num('ps-tmin','tmin','paySetTopupMin',1,5000,'')}${num('ps-tmax','tmax','paySetTopupMax',1,10000,'')}</div>
    </section>
    <section class="pay-set-sec" aria-labelledby="ps-h5"><h2 id="ps-h5">${esc(t('paySetLegal'))}</h2>
      <div class="pay-set-row">${txt('ps-lgen','lgEn','paySetLegalEn',120,'','ltr')}${txt('ps-lgar','lgAr','paySetLegalAr',120,'','rtl')}</div>
      <div class="pay-set-row">${txt('ps-cr','cr','paySetCr',40,'','ltr')}${txt('ps-ecr','ecr','paySetEcr',40,'','ltr')}</div>
      <div class="pay-set-row">${txt('ps-vat','vat','paySetVat',15,'','ltr')}${txt('ps-sbc','sbc','paySetSbc',300,'https://','ltr')}</div>
    </section>
    ${ro?'':`<div class="pay-set-acts"><button type="button" class="btn-secondary" data-on-click="${_on("_paySetDiscard")}">${esc(t('paySetDiscard'))}</button><button type="button" class="btn-primary" id="ps-save" data-on-click="${_on("_paySetSave")}">${esc(t('saveBtn'))}</button></div>`}
    ${hist.length?`<section class="pay-set-sec" aria-labelledby="ps-h4"><h2 id="ps-h4">${esc(t('paySetHist'))}</h2><ul class="sto-tl">${hist.map(h=>`<li><span class="sto-muted">${esc(_stoWhen(h.changed_at))}</span> <b><bdi dir="ltr">${esc(h.key)}</bdi></b> <bdi dir="ltr">${esc(JSON.stringify(h.new_value===undefined?null:h.new_value).slice(0,140))}</bdi></li>`).join('')}</ul></section>`:''}
  </div>`;
}
// The History is read for these keys themselves (full review 2026-12-22: it was cut from the newest 40 changes of the whole
// site, so forty website edits later it was empty). Until it lands, what the Website editor's read holds.
async function _paySetHistLoad(force){
  const W=_pay();if(!sb||W.hBusy||(!force&&W.hAt&&Date.now()-W.hAt<6e4))return;
  W.hBusy=true;W.hAt=Date.now();
  const q=p=>sb.from('site_content_history').select('id,key,old_value,new_value,changed_at,changed_by').like('key',p).order('id',{ascending:false}).limit(12);
  let a,b;try{[a,b]=await Promise.all([q('pay.%'),q('site.legal.%')]);}catch(e){a={error:e};}
  W.hBusy=false;
  if(!a||a.error||!b||b.error)return; // the list the page has stays
  const first=!W.hist,was=_stoJs((W.hist||[]).map(h=>h.id));
  W.hist=(a.data||[]).concat(b.data||[]).sort((x,y)=>Number(y.id)-Number(x.id)).slice(0,12);
  if(first||_stoJs(W.hist.map(h=>h.id))!==was)_payRepaint();
}
function _paySetIn(k,v){const D=_paySetD();D[k]=typeof v==='boolean'?v:String(v??'');}
function _paySetDiscard(){_pay().set=null;renderPayments();}
function _paySetReload(){const Wb=_web();Wb.loaded=false;Wb.err=null;_paySetLoad();renderPayments();}
// A whole number in its range, or an Error that names the field.
function _paySetInt(x,lo,hi,lbl){
  const s=String(x??'').trim(),n=Number(s);
  if(s===''||!Number.isInteger(n)||n<lo||n>hi)throw new Error(t('paySetRange').replace('{0}',t(lbl)).replace('{1}',lo).replace('{2}',hi));
  return n;
}
// Jeddah's slots (F78) and its districts (F79), as the database checks them at checkout. A time keeps its id (an order
// names its slot's time by it); a new one takes t1, t2...
function _paySetWin(L,ids){
  const out=[],seen=new Set();
  L.forEach((x,i)=>{
    const fr=String(x.from||'').trim(),to=String(x.to||'').trim();if(!fr&&!to)return;
    if(!PAY_HM.test(fr)||!PAY_HM.test(to)||to===fr)throw new Error(t('paySetSlBad').replace('{0}',i+1));
    const w={from:fr,to};
    if(ids){let id=/^[a-z0-9]{1,12}$/.test(x.id)&&!seen.has(x.id)?x.id:'';if(!id){let n=1;while(seen.has('t'+n)||L.some(y=>y.id==='t'+n&&y!==x))n++;id='t'+n;}seen.add(id);w.id=id;}
    out.push(w);
  });
  return out;
}
function _paySetSlots(D){
  const times=_paySetWin(D.slTimes,1);
  const skip=[...new Set(D.slSkip)].sort();
  if(D.slOn&&(!times.length||skip.length>=7))throw new Error(t('paySetSlNone'));
  return{on:!!D.slOn,ahead:_paySetInt(D.slAhead,1,14,'paySetSlAhead'),lead:_paySetInt(D.slLead,0,7,'paySetSlLead'),skip,times:times.slice(0,4)};
}
function _paySetDists(D){
  const list=[];
  for(const x of D.dsList){const en=String(x.en||'').trim().slice(0,60),ar=String(x.ar||'').trim().slice(0,60);if(!en&&!ar)continue;if(!en)throw new Error(t('paySetDistNeedEn'));list.push({en,ar:ar||null});}
  if(D.dsOn&&!list.length)throw new Error(t('paySetDistNone'));
  return{on:!!D.dsOn,list:list.slice(0,150)};
}
async function _paySetSave(){
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const D=_paySetD(),V0=_pay().set0||_paySetVals(),moved=(...ks)=>ks.some(k=>_stoJs(D[k])!==_stoJs(V0[k]));let next; // V0: what the draft was made from
  try{
    const tmin=_paySetInt(D.tmin,1,5000,'paySetTopupMin'),tmax=_paySetInt(D.tmax,1,10000,'paySetTopupMax');
    if(tmin>tmax)throw new Error(t('paySetTopupOrder'));
    next={'pay.enabled':!!D.en,'pay.bookings':['required','optional','off'].includes(D.bk)?D.bk:'required','pay.holdMinutes':_paySetInt(D.hold,5,60,'paySetHold'),
      'pay.refundDays':_paySetInt(D.rdays,0,30,'paySetRefundDays'),'pay.topup':!!D.top,'pay.topupMin':tmin,'pay.topupMax':tmax};
    Object.entries({'pay.enabled':'en','pay.bookings':'bk','pay.holdMinutes':'hold','pay.refundDays':'rdays','pay.topup':'top','pay.topupMin':'tmin','pay.topupMax':'tmax'}).forEach(([k,f])=>{if(!moved(f))delete next[k];}); // a field left as it was is not written
    // L01: the legal line (the footer, the invoice); a CR left empty hides it, an e-store CR, a VAT number or an SBC link
    // left empty go back to what the site falls back on
    const s=k=>String(D[k]||'').trim();
    if(moved('lgEn','lgAr')&&s('lgAr')&&!s('lgEn'))throw new Error(t('paySetLegalNeedEn')); // never drop an Arabic name typed alone
    if(moved('lgEn','lgAr'))next['site.legal.legalName']=s('lgEn')?{en:s('lgEn').slice(0,120),ar:(s('lgAr')||s('lgEn')).slice(0,120)}:null;
    if(moved('cr'))next['site.legal.cr']={en:s('cr'),ar:s('cr')};
    if(moved('ecr'))next['site.legal.ecr']=s('ecr')?{en:s('ecr'),ar:s('ecr')}:null;
    if(moved('vat')){if(s('vat')&&!/^\d{15}$/.test(s('vat')))throw new Error(t('paySetVatBad'));next['site.legal.vat']=s('vat')?{en:s('vat'),ar:s('vat')}:null;}
    if(moved('sbc')){if(s('sbc')&&!/^https:\/\/\S+$/i.test(s('sbc')))throw new Error(t('paySetSbcBad'));next['site.legal.sbc']=s('sbc')?{href:s('sbc')}:null;}
  }catch(e){toast(String((e&&e.message)||e),'error');return;}
  const R=_web().rows,cur=k=>R[k]&&R[k].value!==undefined?R[k].value:null;
  const ch=Object.keys(next).filter(k=>_stoJs(next[k])!==_stoJs(cur(k)));
  if(!ch.length){toast(t('paySetNothing'),'info');return;}
  const prev=ch.map(k=>({key:k,value:cur(k)}));
  const b=document.getElementById('ps-save');if(b)b.disabled=true;
  const ok=await _webRestore(ch.map(k=>({key:k,value:next[k]})));
  if(!ok){if(b)b.disabled=false;return;}
  _pay().set=null;_pay().hAt=0; // the History is read again with the change in it
  pushUndo(_lgw(()=>t('paySetSavedLog').replace('{0}',ch.join(', '))),async()=>{const r=await _webRestore(prev);_pay().set=null;_pay().hAt=0;_payRepaint();return r;});
  logAction(_lgw(()=>`${t('paySettings')}: ${ch.join(', ')}`),{k:'settings',e:'site_content',id:'pay'});
  toast(t('paySetSaved'));
  _payRepaint();
}

// ── Payments > Experiences (the user, 2026-11-18: "do all" of the Store and Experiences report; staging) ──────────────────
// What the website's Experiences pages sell and switch, for staff: the lesson packs (EF21: staff_xp_packs, admins make and change
// one with staff_xp_pack_save), the gifts and packs riders bought (EF20, EF21: staff_xp_purchases, with each code, its uses and
// whether it still works; a full refund of the payment voids it on the server), and the xp.* settings the website and the
// database read (gifts, the guardian tick, the early bird with the discount licence, the bike credit, the kit links, and the
// list's switches: private group requests, calendars, the weather, the ratings' minimum, test rides), saved as Payments >
// Settings saves them (_webRestore: site_content_history keeps each change; an Undo). A database without the functions: said.
const XP_KINDS=['jcc','saturday','swim','workshop','snd96','event','yoga'];
async function _xpLoad(force){
  const X=_pay().xp||(_pay().xp={});if(!sb||X.busy||(!force&&X.at&&Date.now()-X.at<3e4))return;
  X.busy=1;X.at=Date.now();
  let a,b;try{[a,b]=await Promise.all([sb.rpc('staff_xp_packs'),sb.rpc('staff_xp_purchases',{p_limit:1000})]);}catch(e){a={error:e};}
  X.busy=0;const er=a.error||(b&&b.error);
  if(er){X.gone=_stoMissing(er);X.err=!X.gone;}else{X.err=X.gone=false;X.packs=Array.isArray(a.data)?a.data:[];X.sold=Array.isArray(b.data)?b.data:[];}
  _payRepaint();
}
// A pack's name in the language on screen: Arabic reads its Arabic one, every other language its English one, each falling back
// to the other, then to the kind's name (ui30, 2026-11-30: nine languages read an empty name when only Arabic was typed).
function _xpTitle(p){return(S.lang==='ar'?p.title_ar||p.title_en:p.title_en||p.title_ar)||_evKindName(p.kind)||'';}
function _xpHtml(){
  const X=_pay().xp||{},adm=isAdmin()&&_editOk('payments');
  if(X.gone)return _emptyState(esc(t('stoNoDb')));
  if(!X.packs)return X.err?_loadErr(esc(t('errConnection')),_on("_xpLoad",true)):skeletonList();
  const ty=x=>x?typeLabel(x):'',pill=(c,l)=>`${_pill(_stTone(c),esc(l),'sto-pill '+c)}`;
  const pk=X.packs.map(p=>`<div class="pay-row xp-row">
    <div class="pay-r-what"><b dir="auto">${esc(_xpTitle(p))}</b><span class="sto-muted">${esc([_evKindName(p.kind),_tn('cntSess',p.lessons),ty(p.bike_type),_tnk('payXpMonths',p.months).replace('{0}',p.months)].filter(Boolean).join(' · '))}</span></div>
    <div class="pay-r-amt">${_money(p.price)}<span class="sto-muted">${esc(t('payXpSold').replace('{0}',p.sold||0))}</span></div>
    <div class="pay-r-st">${p.active?pill('pay-p-paid',t('stoActive')):pill('pay-p-expired',t('payXpOff'))}</div>
    <div class="pay-r-acts">${adm?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_xpPkOpen',p.id)}">${esc(t('editBtn'))}</button>`:''}</div></div>`).join('');
  const sold=X.sold.map(x=>`<div class="pay-row xp-row">
    <div class="pay-r-when">${esc(_stoWhen(x.paid_at||x.created_at))}<span class="sto-muted">${esc(t(x.what==='gift'?'payXpGift':'payXpPack'))}</span></div>
    <div class="pay-r-what"><b>${_payWho(x.customer_id,x.customer)}</b><span class="sto-muted">${esc([_evKindName(x.kind),ty(x.bike_type),x.what==='gift'&&x.for_name?t('payXpFor').replace('{0}',x.for_name):''].filter(Boolean).join(' · '))}</span></div>
    <div class="pay-r-how"><bdi dir="ltr">${esc(x.code||'—')}</bdi>${x.max_uses!=null?`<span class="sto-muted">${esc(t('payXpUses').replace('{0}',x.uses||0).replace('{1}',x.max_uses))}</span>`:''}</div>
    <div class="pay-r-amt">${_money(x.amount)}</div>
    <div class="pay-r-st">${x.status==='void'?pill('pay-p-expired',t('stoGcVoid')):x.active===false?pill('pay-p-expired',t('payXpCodeOff')):pill('pay-p-paid',t('payStPaid'))}</div></div>`).join('');
  return`<section class="pay-set-sec" aria-labelledby="xp-h1"><h2 id="xp-h1">${esc(t('payXpPacks'))}</h2>
      ${adm?`<button type="button" class="btn-secondary btn-sm pay-set-add" data-on-click="${_on('_xpPkOpen','')}">${esc(t('payXpNew'))}</button>`:''}
      ${pk?`<div class="pay-list">${pk}</div>`:_emptyState(esc(t('payXpNoPacks')))}</section>
    <section class="pay-set-sec" aria-labelledby="xp-h2"><h2 id="xp-h2">${esc(t('payXpBought'))}</h2>${sold?`<div class="pay-list">${sold}</div>`:_emptyState(esc(t('payXpNoneSold')))}</section>
    ${isAdmin()?_xpSetHtml():''}`;
}
// A pack: new ('') or one of the list's, in a centred pop-up (admins).
function _xpPkOpen(id){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const p=id?((_pay().xp||{}).packs||[]).find(x=>x.id===id):null;if(id&&!p)return;
  S._xpPk={id:p?p.id:null,kind:p?p.kind:'jcc',en:p?p.title_en:'',ar:p&&p.title_ar||'',n:String(p?p.lessons:4),price:p?String(p.price):'',ty:p&&p.bike_type||'',mo:String(p?p.months:6),on:p?!!p.active:true,busy:false,err:'',ret:document.activeElement};
  _xpPkDraw();_stoFocusLater('xp-pk','xp-pk-en');
}
function _xpPkClose(){const P=S._xpPk;if(P&&P.busy)return;S._xpPk=null;_xpPkDraw();if(P&&P.ret&&P.ret.focus)try{P.ret.focus();}catch(_){}}
function _on__xpPkBg(event,el){if(event.target===el)_xpPkClose();}
function _xpPkIn(k,v){const P=S._xpPk;if(P)P[k]=typeof v==='boolean'?v:String(v??'');}
function _xpPkDraw(){
  const P=S._xpPk;let m=document.getElementById('xp-pk');
  if(!P){if(m){m.style.display='none';m.innerHTML='';}return;}
  if(!m){m=document.createElement('div');m.id='xp-pk';document.body.appendChild(m);}
  const f=(id,k,l,a)=>`<div class="form-group"><label for="${id}">${esc(t(l))}</label><input id="${id}" ${a} value="${esc(P[k])}" data-on-input="${_on('_xpPkIn',k,_P('value'))}"></div>`;
  const sel=(id,k,l,o)=>`<div class="form-group"><label for="${id}">${esc(t(l))}</label><select id="${id}" data-on-change="${_on('_xpPkIn',k,_P('value'))}">${o.map(([v,x])=>`<option value="${esc(v)}"${P[k]===v?' selected':''}>${esc(x)}</option>`).join('')}</select></div>`;
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__xpPkBg',_EV,_EL)}"><div class="confirm-box pay-rf-box" role="dialog" aria-modal="true" aria-labelledby="xp-pk-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="xp-pk-t">${esc(P.id?t('editBtn'):t('payXpNew'))}</div><button type="button" data-on-click="${_on('_xpPkClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close"${P.busy?' disabled':''}>&times;</button></div>
    <div class="chrome-dbody">${sel('xp-pk-k','kind','payXpKind',XP_KINDS.map(k=>[k,_evKindName(k)]))}
      ${f('xp-pk-en','en','payXpTitleEn','type="text" maxlength="80" autocomplete="off"')}${f('xp-pk-ar','ar','payXpTitleAr','type="text" maxlength="80" autocomplete="off" dir="rtl"')}
      <div class="pay-set-row">${f('xp-pk-n','n','payXpLessons','type="text" data-num inputmode="numeric" min="2" max="20" step="1"')}${f('xp-pk-p','price','stoPrice','type="text" data-num inputmode="decimal" min="1" max="20000" step="0.01"')}</div>
      <div class="pay-set-row">${sel('xp-pk-ty','ty','bikeTypeLabel',[['',t('payXpNoType')],...bikeTypeOpts(false,false).filter(x=>x!=='Any').map(x=>[x,typeLabel(x)])])}${f('xp-pk-mo','mo','payXpValid','type="text" data-num inputmode="numeric" min="1" max="24" step="1"')}</div>
      <label class="sto-chk" for="xp-pk-on"><input type="checkbox" id="xp-pk-on"${P.on?' checked':''} data-on-change="${_on('_xpPkIn','on',_P('checked'))}"> <span>${esc(t('stoActive'))}</span></label>
      ${P.err?`<div class="sto-err" role="alert">${esc(P.err)}</div>`:''}</div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_xpPkClose')}"${P.busy?' disabled':''}>${esc(t('cancelBtn'))}</button><button type="button" class="btn-primary" id="xp-pk-go" data-on-click="${_on('_xpPkSave')}"${P.busy?' disabled aria-busy="true"':''}>${esc(t('saveBtn'))}</button></div>
  </div></div>`;
}
async function _xpPkSave(){
  const P=S._xpPk;if(!P||P.busy)return;
  if(_roNow()){_roRefusal();return;}
  let o;try{
    const en=P.en.trim().slice(0,80),pr=Math.round(Number(_asciiDigits(P.price).replace(',','.'))*100)/100;
    if(!en)throw new Error(t('payXpNeedEn'));
    if(!(pr>=1&&pr<=20000))throw new Error(t('payXpPriceBad'));
    o={id:P.id,kind:XP_KINDS.includes(P.kind)?P.kind:'jcc',title_en:en,title_ar:P.ar.trim().slice(0,80)||null,lessons:_paySetInt(_asciiDigits(P.n),2,20,'payXpLessons'),
      price:pr,bike_type:P.ty&&P.ty!=='Any'?P.ty:null,months:_paySetInt(_asciiDigits(P.mo),1,24,'payXpValid'),active:!!P.on};
  }catch(e){P.err=String((e&&e.message)||e);_xpPkDraw();return;}
  P.err='';P.busy=true;_xpPkDraw();
  let r;try{r=await sb.rpc('staff_xp_pack_save',{p_pack:o});}catch(e){r={error:e};}
  P.busy=false;
  if(r.error){P.err=_rpcSay(r.error);_xpPkDraw();return;}
  const X=_pay().xp||{},row=r.data&&r.data.id?r.data:{...o},i=(X.packs||[]).findIndex(x=>x.id===row.id);
  if(X.packs){if(i>=0)X.packs[i]={...X.packs[i],...row};else X.packs.unshift({sold:0,...row});}
  logAction(_lgw(()=>`${t('payXpPacks')}: ${o.title_en}`),{k:'settings',e:'xp_packs',id:String(row.id||'')});
  toast(t('payXpSaved'));S._xpPk=null;_xpPkDraw();_payRepaint();
}
// The xp.* keys, as the website and the database read them (B5's xp.general.*, B6's xp.gifts, xp.guardianTick, xp.earlyBird,
// xp.bikeCredit, xp.kit). A key left as it was is not written.
function _xpSetVals(){
  const R=_web().rows,v=k=>R[k]?R[k].value:undefined,ob=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{},n=(x,d)=>String(typeof x==='number'?x:d);
  const eb=ob(v('xp.earlyBird')),bc=ob(v('xp.bikeCredit')),kit=ob(v('xp.kit')),sl=x=>(Array.isArray(x)?x:[]).filter(y=>typeof y==='string').join(', ');
  return{gift:ob(v('xp.gifts')).on===true,guard:ob(v('xp.guardianTick')).on===true,eb:eb.on===true,ebPct:n(eb.pct,10),ebDays:n(eb.days,14),
    ebKinds:Array.isArray(eb.kinds)?eb.kinds.filter(k=>XP_KINDS.includes(k)):['jcc'],bc:bc.on===true,bcDays:n(bc.days,30),bcMax:n(bc.max,300),kitN:sl(kit.night),kitS:sl(kit.saturday),
    priv:v('xp.general.privateOn')!==false,cal:v('xp.general.calendars')!==false,wx:n(v('xp.general.weatherDays'),5),rate:n(v('xp.general.ratingMin'),20),test:v('xp.general.testRides')===true};
}
function _xpSetD(){return _setDraft(_pay(),'xset',_xpSetVals);}
function _xpSetIn(k,v){_xpSetD()[k]=typeof v==='boolean'?v:String(v??'');}
function _xpSetKind(k,on){const D=_xpSetD();D.ebKinds=XP_KINDS.filter(x=>x===k?on:D.ebKinds.includes(x));}
function _xpSetHtml(){
  const Wb=_web();
  if(!Wb.loaded||Wb.busy&&!Object.keys(Wb.rows||{}).length)return Wb.err?_loadErr(esc(t('errConnection')),_on("_paySetReload")):skeletonList();
  const D=_xpSetD(),dis=_editOk('payments')?'':' disabled';
  const chk=(id,k,l)=>`<label class="sto-chk" for="${id}"><input type="checkbox" id="${id}"${D[k]?' checked':''}${dis} data-on-change="${_on("_xpSetIn",k,_P("checked"))}"> <span>${esc(t(l))}</span></label>`;
  const num=(id,k,l,min,max)=>`<div class="form-group pay-set-n"><label for="${id}">${esc(t(l))}</label><input id="${id}" type="text" data-num inputmode="numeric" min="${min}" max="${max}" step="1" value="${esc(D[k])}"${dis} data-on-input="${_on("_xpSetIn",k,_P("value"))}"></div>`;
  const txt=(id,k,l)=>`<div class="form-group pay-set-n"><label for="${id}">${esc(t(l))}</label><input id="${id}" type="text" maxlength="250" autocomplete="off" dir="ltr" value="${esc(D[k])}"${dis} data-on-input="${_on("_xpSetIn",k,_P("value"))}"></div>`;
  return`<section class="pay-set-sec" aria-labelledby="xp-h3"><h2 id="xp-h3">${esc(t('paySettings'))}</h2>
    ${chk('xs-gift','gift','payXpGifts')}${chk('xs-guard','guard','payXpGuard')}
    <h3>${esc(t('payXpEb'))}</h3>${chk('xs-eb','eb','payXpEbOn')}
    <div class="pay-set-row">${num('xs-ebp','ebPct','payXpEbPct',1,50)}${num('xs-ebd','ebDays','payXpEbDays',1,120)}</div>
    <div class="lk-ci-lbl" id="xs-ebk-l">${esc(t('payKind'))}</div>
    <div class="pay-set-days" role="group" aria-labelledby="xs-ebk-l">${XP_KINDS.map(k=>`<label class="sto-chk" for="xs-ebk-${k}"><input type="checkbox" id="xs-ebk-${k}"${D.ebKinds.includes(k)?' checked':''}${dis} data-on-change="${_on("_xpSetKind",k,_P("checked"))}"> <span>${esc(_evKindName(k))}</span></label>`).join('')}</div>
    <h3>${esc(t('payXpBc'))}</h3>${chk('xs-bc','bc','payXpBcOn')}
    <div class="pay-set-row">${num('xs-bcd','bcDays','payXpBcDays',1,365)}${num('xs-bcm','bcMax','payXpBcMax',0,5000)}</div>
    <h3>${esc(t('payXpKit'))}</h3><div class="pay-set-row">${txt('xs-kitn','kitN','payXpKitN')}${txt('xs-kits','kitS','payXpKitS')}</div>
    <h3>${esc(t('payXpSite'))}</h3>${chk('xs-priv','priv','payXpPriv')}${chk('xs-cal','cal','payXpCal')}${chk('xs-test','test','payXpTest')}
    <div class="pay-set-row">${num('xs-wx','wx','payXpWx',0,7)}${num('xs-rate','rate','payXpRate',5,1000)}</div>
    ${dis?'':`<div class="pay-set-acts"><button type="button" class="btn-secondary" data-on-click="${_on("_xpSetDiscard")}">${esc(t('paySetDiscard'))}</button><button type="button" class="btn-primary" id="xs-save" data-on-click="${_on("_xpSetSave")}">${esc(t('saveBtn'))}</button></div>`}
  </section>`;
}
function _xpSetDiscard(){_pay().xset=null;renderPayments();}
async function _xpSetSave(){
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const D=_xpSetD(),V0=_pay().xset0||_xpSetVals(),mv=(...ks)=>ks.some(k=>_stoJs(D[k])!==_stoJs(V0[k])),R=_web().rows,next={},I=(x,lo,hi,l)=>_paySetInt(_asciiDigits(x),lo,hi,l);
  try{
    if(mv('gift'))next['xp.gifts']={on:!!D.gift};
    if(mv('guard'))next['xp.guardianTick']={on:!!D.guard};
    if(mv('eb','ebPct','ebDays','ebKinds')){
      const lic=R['store.discountLicence']&&R['store.discountLicence'].value;
      if(D.eb&&!(typeof lic==='string'&&lic.trim()))throw new Error(t('payXpEbLic')); // an early-bird price is a discount: only under the licence (store.discountLicence)
      if(D.eb&&!D.ebKinds.length)throw new Error(t('payXpEbNoKind'));
      next['xp.earlyBird']={on:!!D.eb,pct:I(D.ebPct,1,50,'payXpEbPct'),days:I(D.ebDays,1,120,'payXpEbDays'),kinds:D.ebKinds};
    }
    if(mv('bc','bcDays','bcMax'))next['xp.bikeCredit']={on:!!D.bc,days:I(D.bcDays,1,365,'payXpBcDays'),max:I(D.bcMax,0,5000,'payXpBcMax')};
    if(mv('kitN','kitS')){const sl=x=>{const a=String(x||'').toLowerCase().split(/[\s,،]+/).filter(Boolean);if(a.length>3||a.some(y=>!/^[a-z0-9][a-z0-9-]{0,79}$/.test(y)))throw new Error(t('payXpKitBad'));return a;};next['xp.kit']={night:sl(D.kitN),saturday:sl(D.kitS)};}
    if(mv('priv'))next['xp.general.privateOn']=!!D.priv;
    if(mv('cal'))next['xp.general.calendars']=!!D.cal;
    if(mv('test'))next['xp.general.testRides']=!!D.test;
    if(mv('wx'))next['xp.general.weatherDays']=I(D.wx,0,7,'payXpWx');
    if(mv('rate'))next['xp.general.ratingMin']=I(D.rate,5,1000,'payXpRate');
  }catch(e){toast(String((e&&e.message)||e),'error');return;}
  const cur=k=>R[k]&&R[k].value!==undefined?R[k].value:null,ch=Object.keys(next).filter(k=>_stoJs(next[k])!==_stoJs(cur(k)));
  if(!ch.length){toast(t('paySetNothing'),'info');return;}
  const prev=ch.map(k=>({key:k,value:cur(k)})),b=document.getElementById('xs-save');if(b)b.disabled=true;
  if(!(await _webRestore(ch.map(k=>({key:k,value:next[k]}))))){if(b)b.disabled=false;return;}
  _pay().xset=null;
  pushUndo(_lgw(()=>t('paySetSavedLog').replace('{0}',ch.join(', '))),async()=>{const r=await _webRestore(prev);_pay().xset=null;_payRepaint();return r;});
  logAction(_lgw(()=>`${t('payKXp')}: ${ch.join(', ')}`),{k:'settings',e:'site_content',id:'xp'});
  toast(t('paySetSaved'));_payRepaint();
}

// ── The store build (2026-11-15, rentals migration 20261115235500, staging only; CONTRACTS.md) ───────────────────────
// The owner's picks from the store research: the staff side of every new piece. Returns customers start on the order
// page (approve, with the refund it feeds into Payments > Refunds, or refuse), back-in-stock requests answered on
// WhatsApp by hand (no email, no SMS: owner rule), reviews from verified buyers shown or hidden, promo codes and the
// bundle (only while the discount licence number is set), gift cards issued and voided, out for delivery, the SMSA label
// (while store.smsa.on), the gift slip without prices, and the settings the website reads. The section's own reads:
// the few store.* keys it acts on (the licence, the low-stock line, SMSA, the slots' times).
const STO_KEYS=['store.discountLicence','store.lowStock','store.smsa.on','store.slots','store.push.on','store.quoteDays'];
async function _stoKeysLoad(force){
  const O=_sto();if(!sb||O.kBusy||(!force&&O.kAt&&Date.now()-O.kAt<6e4))return;
  O.kBusy=true;O.kAt=Date.now();
  let r;try{r=await sb.from('site_content').select('key,value').in('key',STO_KEYS);}catch(e){r={error:e};}
  O.kBusy=false;
  if(r.error)return; // not known: the database decides (STORE_LICENCE), and nothing waits on SMSA
  O.keys=Object.fromEntries((r.data||[]).filter(x=>STO_KEYS.includes(x.key)).map(x=>[x.key,x.value]));
  _stoRepaint();
}
function _stoKey(k){const K=_sto().keys;return K?K[k]:undefined;}
function _stoLic(){const v=_stoKey('store.discountLicence');return typeof v==='string'&&v.trim()?v.trim():'';}
function _stoLowAt(){const v=_stoKey('store.lowStock');return Number.isInteger(v)&&v>=1&&v<=50?v:3;}
// A day and a time of the Jeddah slots (F78): "Tue 17 Nov · 09:00–13:00". The hours the order kept when it was booked
// (store_checkout since 20261119000800, bug hunt 2026-11-18 stg11-2), else the time by its id in store.slots today.
function _stoSlotTxt(sl){
  const hm=/^\d\d:\d\d$/,Z=_stoKey('store.slots'),tm=hm.test(sl.from)&&hm.test(sl.to)?sl:Z&&Array.isArray(Z.times)?Z.times.find(x=>x&&x.id===sl.time):null;
  return _stoDayTxt(sl.day)+' · '+(tm?tm.from+'–'+tm.to:String(sl.time||''));
}

// ── The lists: one shape for each (rows, a status filter, a search) ──
const STO_LDEF={quotes:'open',returns:'open',requests:'open',reviews:'pending',codes:'all',cards:'active'};
const STO_LF={quotes:[['open','stoQtOpen'],['used','stoQtUsed'],['expired','stoQtExpired'],['void','stoQtVoid'],['all','filterAll']],returns:[['open','stoRtOpenF'],['approved','stoRtApproved'],['refused','stoRtRefused'],['all','filterAll']],
  requests:[['open','stoRqOpen'],['done','stoRqDone'],['dropped','stoRqDropped'],['all','filterAll']],
  reviews:[['pending','stoRvPending'],['shown','stoRvShown'],['hidden','stoRvHidden'],['all','filterAll']],
  codes:[['all','filterAll'],['on','stoCodeOn'],['off','stoCodeOff']],cards:[['active','stoGcActive'],['expired','stoGcExpired'],['void','stoGcVoid'],['all','filterAll']]};
const STO_ST2={returns:{open:'stoRtOpenF',approved:'stoRtApproved',refused:'stoRtRefused'},requests:{open:'stoRqOpen',done:'stoRqDone',dropped:'stoRqDropped'},reviews:{pending:'stoRvPending',shown:'stoRvShown',hidden:'stoRvHidden'}};
// Every row whatever the status, newest first: the pills count the open ones from it.
// The functions answer 500 at a time: a full answer asks for the next (full review 2026-12-25, app27-4); a database whose
// functions take no offset (before 20261225200300) stays at the 500 newest.
async function _stoRpcAll(fn,a){
  let out=null;const have=new Set();
  for(let off=0;;off+=500){
    const r=await sb.rpc(fn,off?{...a,p_offset:off}:a);
    if(r.error)return off&&_rpcAbsent(r.error)?{data:out}:r;
    const L=Array.isArray(r.data)?r.data:[];out=(out||[]).concat(L.filter(x=>x&&!have.has(x.id)&&have.add(x.id)));
    if(L.length<500)return{data:out};
  }
}
const STO_LQ={quotes:()=>_stoRpcAll('staff_store_quotes',{p_limit:500}),returns:()=>_stoRpcAll('staff_store_returns',{p_status:null}),requests:()=>_stoRpcAll('staff_store_stock_requests',{p_status:null}),
  // the three read from their tables are read whole, a page at a time (full review 2026-12-22: they stopped at the newest 500,
  // so an older gift card's code found nothing and could not be voided or extended)
  reviews:()=>_pagedAll(()=>sb.from('store_reviews').select('*').order('created_at',{ascending:false}).order('id')),
  codes:()=>_pagedAll(()=>sb.from('store_promo_codes').select('*').order('created_at',{ascending:false}).order('code')),
  cards:()=>_pagedAll(()=>sb.from('store_gift_cards').select('*').order('created_at',{ascending:false}).order('id'))};
function _stoL(k){const O=_sto();return O.L[k]||(O.L[k]={rows:null,err:false,gone:false,busy:false,at:0,f:STO_LDEF[k]||'all',q:''});}
async function _stoLLoad(k,force){
  const L=_stoL(k);if(!sb||!STO_LQ[k]||L.busy||(!force&&L.at&&Date.now()-L.at<3e4))return;
  L.busy=true;L.at=Date.now();
  let r;try{r=await STO_LQ[k]();}catch(e){r={error:e};}
  L.busy=false;
  if(r.error){L.err=true;L.gone=_stoMissing(r.error);}else{L.err=false;L.gone=false;L.rows=Array.isArray(r.data)?r.data:[];}
  if(S.view==='staff'&&S.staffTab==='store')renderStore();
}
function _stoLPut(k,row,key){const L=_stoL(k);key=key||'id';if(row&&L.rows)L.rows=L.rows.some(x=>x[key]===row[key])?L.rows.map(x=>x[key]===row[key]?{...x,...row}:x):[row,...L.rows];}
function _stoLSet(k,f,v){
  const L=_stoL(k);L[f]=String(v||'');
  const h=f==='q'&&document.getElementById('sto-lb-'+k);if(h){h.innerHTML=STO_LB[k]();return;} // typing redraws the rows only
  renderStore();
}
function _stoLRows(k,hay){
  const L=_stoL(k),ws=L.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return(L.rows||[]).filter(r=>(L.f==='all'||(k==='codes'?(L.f==='on')===!!r.active:k==='cards'?_stoGcSt(r)===L.f:k==='quotes'?r.state===L.f:r.status===L.f))&&(!ws.length||(h=>_sxHit(h,ws))(hay(r).toLowerCase())));
}
function _stoLFrame(k,ph){
  const L=_stoL(k);
  if(L.gone)return _emptyState(esc(t('stoNoDb')));
  const head=`<div class="filter-bar"><div class="filter-row sto-pills">${STO_LF[k].map(([v,l])=>`<button type="button" class="filter-pill${L.f===v?' active':''}" aria-pressed="${L.f===v}" data-on-click="${_on("_stoLSet",k,'f',v)}">${esc(t(l))}</button>`).join('')}</div>
    <div class="filter-row"><div class="search-wrap sto-search">${_artIcon('search',13)}<input id="sto-lq-${k}" class="search-input" type="search" autocomplete="off" aria-label="${esc(t(ph))}" placeholder="${esc(t(ph))}" value="${esc(L.q)}" data-on-input="${_on("_stoLSet",k,'q',_P("value"))}"></div></div></div>`;
  if(!L.rows)return head+(L.err?_loadErr(esc(t('errConnection')),_on("_stoLLoad",k,true)):skeletonList());
  return head+`<div id="sto-lb-${k}">${STO_LB[k]()}</div>`;
}
const STO_LB={quotes:()=>_stoQtRows(),returns:()=>_stoRetRows(),requests:()=>_stoReqRows(),reviews:()=>_stoRevRows(),codes:()=>_stoCodeRows(),cards:()=>_stoGcRows()};
function _stoBtn(fn,a,b,l,cls,lbl){return`<button type="button" class="btn-sm ${cls||'btn-secondary'}"${lbl?` aria-label="${esc(lbl)}"`:''} data-on-click="${_on(fn,a,b)}">${esc(t(l))}</button>`;}
function _stoCan(){return _editOk('store')&&!_roNow();}
// An empty list offers its section's first step where there is one (ui30: "No quotes" -> New quote)
function _stoEmptyAct(fn,l,adm){return _stoCan()&&(!adm||isAdmin())?{act:`<button type="button" class="btn-sm btn-primary" data-on-click="${_on(fn,'')}">${esc(t(l))}</button>`}:{};}

// ── F93: return requests (a customer starts one on the order page: the items, a reason) ──
const STO_RSN={wrong_size:'stoRsnSize',changed_mind:'stoRsnMind',damaged:'stoRsnDamaged',not_as_described:'stoRsnNotDesc',other:'stoRsnOther'};
function _stoRetHtml(){return _stoLFrame('returns','stoSearch');}
function _stoRtItems(r){return(r.items||[]).map(i=>`${Number(i.qty)||0} × ${i.name||''}`).join(', ');}
function _stoRetRows(){
  const L=_stoLRows('returns',r=>['MM-'+r.order_no,r.order_no,r.name,r.phone].join(' '));
  if(!L.length)return _emptyState(esc(t('stoRtNone')));
  return`<div class="sto-list">${L.map(r=>`<button type="button" class="sto-row sto-st-${r.status==='open'?'paid':esc(r.status)}" data-on-click="${_on("_stoRtOpen",r.id)}">
    <span class="sto-r-no"><b><bdi dir="ltr">MM-${esc(String(r.order_no??''))}</bdi></b><span class="sto-muted">${esc(_stoWhen(r.created_at))}</span></span>
    <span class="sto-r-who"><b>${esc(r.name||'')}</b><span class="sto-muted"><bdi dir="ltr">${esc(r.phone?fmtPhone('+'+r.phone):'')}</bdi></span></span>
    <span class="sto-r-what">${esc(t(r.kind==='exchange'?'stoRtExchange':'stoRtReturn'))}<span class="sto-muted">${esc(t(STO_RSN[r.reason]||'stoRsnOther'))} · ${esc(_stoRtItems(r))}</span></span>
    <span class="sto-r-amt">${r.amount!=null?_money(r.amount):''}</span>
    ${_pill(_stTone('sto-p-rt-'+esc(r.status)),esc(t(STO_ST2.returns[r.status]||'stoRtOpenF')),'sto-pill sto-p-rt-'+esc(r.status))}</button>`).join('')}</div>`;
}
// The order's own copy of a request (its returns name the lines by id), in the list's shape.
function _stoRtOfOrder(o,r){
  const by=new Map((o.items||[]).map(i=>[i.id,i]));
  return{...r,order_id:o.id,order_no:o.no,name:o.name,phone:o.phone,items:(r.items||[]).map(x=>{const i=by.get(x.item_id)||{};return{item_id:x.item_id,qty:x.qty,name:i.name||'',variant:i.variant||'',unit_price:i.unit_price};})};
}
// What approving a return refunds unless staff write otherwise: the lines at their price less their share of the order's
// discount (a bundle or a code took it off the goods, gift cards aside), never more than the order cost. The lines at full
// price refunded more than was paid for them whenever the order had a discount and other lines left room for it.
function _stoRtAmt(items,o){
  const val=l=>(l||[]).reduce((n,i)=>n+(Number(i.qty)||0)*(Number(i.unit_price)||0),0);
  let v=val(items);
  if(o){const goods=val((o.items||[]).filter(i=>!i.gift_card)),d=Number(o.discount)||0;if(goods>0&&d>0)v=v*Math.max(0,goods-d)/goods;if(Number(o.total)>=0)v=Math.min(v,Number(o.total));}
  return String(Math.round(v*100)/100);
}
// An order's money for a return's refund when the orders list does not hold it (older than the 500 newest, or the list not
// read yet): its total, discount and lines, read from the tables staff read.
async function _stoOrderMoney(oid){
  let a,b;try{[a,b]=await Promise.all([sb.from('store_orders').select('total,discount').eq('id',oid).maybeSingle(),sb.from('store_order_items').select('qty,unit_price,gift_card').eq('order_id',oid)]);}catch(e){return null;}
  if(!a||a.error||!b||b.error||!Array.isArray(b.data))return null;
  return a.data?{total:a.data.total,discount:a.data.discount,items:b.data}:false; // false: no such order to read, the lines alone
}
async function _stoRtOpen(id){
  const r=(_stoL('returns').rows||[]).find(x=>x.id===id);if(!r)return;
  if(r.status!=='open'){_payGoOrder(r.order_id);return;} // decided: its order tells the rest
  // the refund it offers is the lines less their share of the order's discount: an order not in the list is read first, as the
  // lines at full price refunded more than was paid (bug hunt 2026-11-18, app17-2)
  let o=r.kind==='exchange'?null:_stoOrder(r.order_id);
  if(r.kind!=='exchange'&&!o){
    if(S._stoRtBusy)return;S._stoRtBusy=true;
    try{o=await _stoOrderMoney(r.order_id);}finally{S._stoRtBusy=false;}
    if(o===null){toast(t('errConnection'),'error');return;}
  }
  _stoDlgOpen({k:'ret',r,amt:r.kind==='exchange'?'0':_stoRtAmt(r.items,o||null),note:''},'sto-rt-amt');
  if(!(r.photos||[]).length)_stoAfLoad(r.order_id); // the photos sent with it (N08): they come in a second call, so a row read before it carries []
}
function _stoRtOpenO(oid,rid){
  const o=_stoOrder(oid),r=o&&(o.returns||[]).find(x=>x.id===rid);if(!r)return;
  const n=_stoRtOfOrder(o,r);
  _stoDlgOpen({k:'ret',r:n,amt:n.kind==='exchange'?'0':_stoRtAmt(n.items,o),note:''},'sto-rt-amt');
}
function _stoRtBody(D){
  const r=D.r,ex=r.kind==='exchange';
  const items=(r.items||[]).map(i=>`<div class="sto-it"><div class="sto-it-n"><b>${esc(i.name||'')}</b>${i.variant?`<span class="sto-muted">${esc(i.variant)}</span>`:''}</div><div class="sto-it-q"><bdi dir="ltr">${Number(i.qty)||0} × ${_money(i.unit_price,_NOISO)}</bdi></div></div>`).join('');
  return{t:t('stoRtTitle').replace('{0}','MM-'+r.order_no),body:`<div class="sto-sh-top"><b>${esc(t(ex?'stoRtExchange':'stoRtReturn'))}</b> <span class="sto-muted">${esc(t(STO_RSN[r.reason]||'stoRsnOther'))} · ${esc(_stoWhen(r.created_at))}</span></div>
      <div>${esc(r.name||'')} · <bdi dir="ltr">${esc(r.phone?fmtPhone('+'+r.phone):'')}</bdi></div>${items}${_stoRtPics(r.order_id,r)}
      ${r.note?`<div class="sto-sec"><div class="sto-h">${esc(t('stoCustNote'))}</div><div dir="auto">${esc(r.note)}</div></div>`:''}
      ${ex?'':`<div class="form-group"><label for="sto-rt-amt">${esc(t('stoRtAmount'))}</label><input id="sto-rt-amt" type="text" data-num inputmode="decimal" min="0" step="0.01" value="${esc(D.amt)}" data-on-input="${_on("_stoDlgIn","amt",_P("value"))}"></div>`}
      <div class="form-group"><label for="sto-rt-note">${esc(t('stoStaffNote'))}</label><textarea id="sto-rt-note" rows="2" maxlength="300" data-on-input="${_on("_stoDlgIn","note",_P("value"))}">${esc(D.note)}</textarea></div>`,
    acts:`<button type="button" class="btn-red" data-on-click="${_on("_stoRtGo",false)}"${D.busy?' disabled':''}>${esc(t('stoRtRefuse'))}</button><button type="button" class="btn-primary" data-on-click="${_on("_stoRtGo",true)}"${D.busy?' disabled aria-busy="true"':''}>${esc(t(ex?'stoRtApproveEx':'stoRtApprove'))}</button>`};
}
// Approve: a return refunds what staff write (up to what is left): the card's part becomes a refund owed on the
// order's payment, sent from Payments > Refunds as every refund; the wallet's and the gift card's parts go back at once.
// Refuse says why. Both take the PIN and the refund right (staff_store_return_decide), and answer the whole order.
async function _stoRtGo(ok){
  const D=S._stoDlg;if(!D||D.k!=='ret'||D.busy)return;
  if(_roNow()){_roRefusal();return;}
  const r=D.r,ex=r.kind==='exchange',amt=ex||!ok?0:Math.round((Number(D.amt)||0)*100)/100,note=D.note.trim();
  if(ok&&!ex&&!(String(D.amt).trim()!==''&&amt>=0))return _stoDlgErr('payErrAmount');
  if(!ok&&!note)return _stoDlgErr('stoRtWhyNeed','sto-rt-note');
  D.busy=true;D.err='';_stoDlgDraw();
  const res=await _gatedRpc(t(ok?'stoRtApprove':'stoRtRefuse'),a=>sb.rpc('staff_store_return_decide',{p_id:r.id,p_approve:ok,p_amount:ok?amt:null,p_note:note||null,...a}),amt>0?{kind:'refund',amount:amt}:undefined);
  D.busy=false;
  if(res===null){_stoDlgDraw();return;}
  if(res.error){D.err=_stoSay(res.error);_stoDlgDraw();return;}
  haptic();toast(t(ok?'stoRtApprovedT':'stoRtRefusedT').replace('{0}','MM-'+r.order_no));
  logAction(_lgw(()=>`${t(ok?'stoRtApprove':'stoRtRefuse')} MM-${r.order_no}${amt>0?' · '+_money(amt,_NOISO):''}${note?': '+note:''}`),{k:'store',e:'store_order',id:r.order_id,amt:amt||undefined});
  if(res.data&&res.data.id)_stoPut(res.data);
  _stoLPut('returns',{id:r.id,status:ok?'approved':'refused',amount:ok&&!ex?amt:null,decided_at:new Date().toISOString()});
  _stoDlgClose();renderStore();_stoCounts(true);if(S._pay)S._pay.oat=0;
}

// ── F34: back-in-stock requests (name and phone from the product page), answered on WhatsApp by hand ──
// The message in the customer's language, with the product's page.
const STO_WA={en:'Hello {0}, good news: {1} is back in stock at MicroMobility. {2}',ar:'مرحباً {0}، {1} متوفر الآن من جديد في مايكروموبيليتي. {2}'};
function _stoReqWa(r){
  const msg=(r.lang==='ar'?STO_WA.ar:STO_WA.en).replace('{0}',String(r.name||'').trim().split(/\s+/)[0]||'').replace('{1}',[r.product_name,r.label].filter(Boolean).join(' · '))
    .replace('{2}',PAY_WEB+'/store/'+encodeURIComponent(r.slug||'')+(r.lang?'?lang='+encodeURIComponent(r.lang):''));
  return'https://wa.me/'+String(r.phone||'').replace(/\D/g,'')+'?text='+encodeURIComponent(msg);
}
function _stoReqHtml(){return _stoLFrame('requests','stoRqSearch');}
function _stoReqRows(){
  const L=_stoLRows('requests',r=>[r.product_name,r.label,r.name,r.phone].join(' '));
  if(!L.length)return _emptyState(esc(t('stoRqNone')));
  const ed=_stoCan();
  return`<div class="sto-list">${L.map(r=>`<div class="sto-row sto-row-s">
    <span class="sto-r-who"><b>${esc(r.product_name||'')}</b><span class="sto-muted">${esc(r.label||'')}</span></span>
    <span class="sto-r-who"><b>${esc(r.name||'')}</b><span class="sto-muted"><bdi dir="ltr">${esc(r.phone?fmtPhone('+'+r.phone):'')}</bdi> · ${esc(_stoWhen(r.created_at))}</span></span>
    ${_pill(_stTone('sto-p-rq-'+esc(r.status)),esc(t(STO_ST2.requests[r.status]||'stoRqOpen')),'sto-pill sto-p-rq-'+esc(r.status))}
    <span class="sto-r-acts"><a class="btn-sm btn-secondary sto-wa" href="${esc(_stoReqWa(r))}" target="_blank" rel="noopener noreferrer">${_artIcon('whatsapp',14)} WhatsApp</a>
      ${ed?(r.status==='open'?_stoBtn('_stoReqSet',r.id,'done','stoRqMarkDone','btn-primary')+_stoBtn('_stoReqSet',r.id,'dropped','stoRqDrop','btn-muted'):_stoBtn('_stoReqSet',r.id,'open','stoRqReopen','btn-muted')):''}</span></div>`).join('')}</div>`;
}
async function _stoReqSet(id,st){
  const L=_stoL('requests');if(L.busyId)return;
  if(_roNow()){_roRefusal();return;}
  L.busyId=id;
  let r;try{r=await sb.rpc('staff_store_stock_request_set',{p_id:id,p_status:st});}catch(e){r={error:e};}
  L.busyId=null;
  if(r.error){toast(_stoSay(r.error),'error');return;}
  const row=(L.rows||[]).find(x=>x.id===id);
  _stoLPut('requests',r.data&&r.data.id?r.data:{id,status:st});
  logAction(_lgw(()=>`${t('stoRequests')}: ${row?row.product_name+' · '+row.name:''} · ${t(STO_ST2.requests[st]||'stoRqOpen')}`),{k:'store',e:'store_stock_request',id});
  renderStore();
}

// ── F42 / F94: reviews from verified buyers (the order page asks after Delivered); admins show or hide them ──
function _stoMonth(ym){try{return _fmtD(new Date(String(ym)+'-15T12:00:00Z'),{month:'short',year:'numeric',timeZone:'UTC'});}catch(_){return String(ym||'');}}
function _stoStars(n){n=Math.max(0,Math.min(5,Math.round(Number(n)||0)));return`<span class="sto-stars" role="img" aria-label="${esc(t('stoRvStars').replace('{0}',n))}">${[1,2,3,4,5].map(i=>i<=n?_artIcon('star',14):_cuIc('star',14)).join('')}</span>`;}
function _stoRevHtml(){return _stoLFrame('reviews','stoRvSearch');}
function _stoRevRows(){
  const L=_stoLRows('reviews',r=>[_stoProdName(_stoProdById(r.product_id)),r.body].join(' '));
  if(!L.length)return _emptyState(esc(t('stoRvNone')));
  const ed=_stoCan()&&isAdmin();
  return`<div class="sto-list">${L.map(r=>`<div class="sto-row sto-row-s sto-rv">
    <span class="sto-r-who"><b>${esc(_stoProdName(_stoProdById(r.product_id))||'—')}</b>${_stoStars(r.rating)}<span class="sto-muted">${esc(t('stoRvBought').replace('{0}',_stoMonth(r.bought_month)))}${r.lang?' · '+esc(String(r.lang).toUpperCase()):''}</span></span>
    <span class="sto-rv-body" dir="auto">${esc(r.body||'')}</span>
    ${_pill(_stTone('sto-p-rv-'+esc(r.status)),esc(t(STO_ST2.reviews[r.status]||'stoRvPending')),'sto-pill sto-p-rv-'+esc(r.status))}
    <span class="sto-r-acts">${ed?(r.status!=='shown'?_stoBtn('_stoRevSet',r.id,'shown','stoRvShow','btn-primary'):'')+(r.status!=='hidden'?_stoBtn('_stoRevSet',r.id,'hidden','stoRvHide','btn-muted'):''):''}</span></div>`).join('')}</div>`;
}
async function _stoRevSet(id,st){
  if(_roNow()){_roRefusal();return;}
  let r;try{r=await sb.rpc('staff_store_review_set',{p_id:id,p_status:st});}catch(e){r={error:e};}
  if(r.error){toast(_stoSay(r.error),'error');return;}
  _stoLPut('reviews',r.data&&r.data.id?r.data:{id,status:st});
  logAction(_lgw(()=>`${t('stoReviews')}: ${t(STO_ST2.reviews[st]||'stoRvPending')}`),{k:'store',e:'store_review',id});
  renderStore();
}

// ── F67: promo codes (admins write store_promo_codes under RLS; only while the discount licence number is set) ──
function _stoCodeOff(r){return r.kind==='amount'?t('stoCodeAmtOff').replace('{0}',_money(r.value,_NOISO)):t('stoCodePctOff').replace('{0}',Number(r.value));}
function _stoCodeHtml(){return _stoLFrame('codes','stoCodeSearch');}
function _stoCodeRows(){
  const L=_stoLRows('codes',r=>[r.code,r.note].join(' '));
  if(!L.length)return _emptyState(esc(t(_sto().keys&&!_stoLic()?'stoCodeNoLic':'stoCodeNone')),_sto().keys&&!_stoLic()?{}:_stoEmptyAct('_stoCodeOpen','stoCodeNew'));
  return`<div class="sto-list">${L.map(r=>`<button type="button" class="sto-row" data-on-click="${_on("_stoCodeOpen",r.code)}">
    <span class="sto-r-no"><b><bdi dir="ltr">${esc(r.code)}</bdi></b><span class="sto-muted">${esc(r.note||'')}</span></span>
    <span class="sto-r-what">${esc(_stoCodeOff(r))}<span class="sto-muted">${Number(r.min_subtotal)>0?esc(t('stoCodeMinN').replace('{0}',_money(r.min_subtotal,_NOISO))):''}</span></span>
    <span class="sto-r-who">${esc([r.starts_on,r.ends_on].some(Boolean)?[r.starts_on,r.ends_on].map(d=>d?shortDate(d):'…').join(' – '):'')}<span class="sto-muted">${esc(t('stoCodeUses').replace('{0}',Number(r.uses)||0)+(r.max_uses?' / '+r.max_uses:''))}</span></span>
    ${_pill(_stTone((r.active?'sto-p-pub':'sto-p-draft')),(esc(t(r.active?'stoCodeOn':'stoCodeOff'))),'sto-pill '+(r.active?'sto-p-pub':'sto-p-draft'))}</button>`).join('')}</div>`;
}
function _stoCodeOpen(code){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const c=code?(_stoL('codes').rows||[]).find(x=>x.code===code):null;if(code&&!c)return;
  _stoDlgOpen({k:'code',isNew:!c,code0:c?c.code:'',code:c?c.code:'',kind:c&&c.kind==='amount'?'amount':'percent',value:c?String(c.value):'',min:c&&Number(c.min_subtotal)>0?String(c.min_subtotal):'',
    from:(c&&c.starts_on)||'',to:(c&&c.ends_on)||'',max:c&&c.max_uses!=null?String(c.max_uses):'',active:c?!!c.active:true,note:(c&&c.note)||''},c?'sto-cd-value':'sto-cd-code');
}
function _stoCodeBody(D){
  const f=(k,l,o)=>{o=o||{};return`<div class="form-group"><label for="sto-cd-${k}">${esc(t(l))}</label><input id="sto-cd-${k}" type="${o.type||'text'}"${o.type==='number'?` inputmode="decimal" min="0" step="${o.step||'0.01'}"`:` maxlength="${o.max||24}"`}${o.dir?` dir="${o.dir}"`:''}${o.off?' disabled':''} autocomplete="off" value="${esc(D[k])}" data-on-input="${_on("_stoDlgIn",k,_P("value"))}"></div>`;};
  return{t:D.isNew?t('stoCodeNew'):t('stoCodeEdit').replace('{0}',D.code0),body:`<div class="sto-grid2">${f('code','stoCodeCode',{dir:'ltr',off:!D.isNew})}
      <div class="form-group"><label for="sto-cd-kind">${esc(t('stoCodeKind'))}</label><select id="sto-cd-kind" data-on-change="${_on("_stoDlgIn","kind",_P("value"))}"><option value="percent"${D.kind==='percent'?' selected':''}>${esc(t('stoCodeKPct'))}</option><option value="amount"${D.kind==='amount'?' selected':''}>${esc(t('stoCodeKAmt'))}</option></select></div></div>
      <div class="sto-grid2">${f('value','stoCodeValue',{type:'number'})}${f('min','stoCodeMin',{type:'number'})}</div>
      <div class="sto-grid2">${f('from','stoCodeFrom',{type:'date',dir:'ltr',max:10})}${f('to','stoCodeTo',{type:'date',dir:'ltr',max:10})}</div>
      <div class="sto-grid2">${f('max','stoCodeMax',{type:'number',step:'1'})}${f('note','stoCodeNote',{max:120})}</div>
      <label class="sto-chk" for="sto-cd-active"><input type="checkbox" id="sto-cd-active"${D.active?' checked':''} data-on-change="${_on("_stoDlgIn","active",_P("checked"))}"> <span>${esc(t('stoCodeActive'))}</span></label>`,
    acts:`${D.isNew?'':`<button type="button" class="btn-muted sto-pe-del" data-on-click="${_on("_stoCodeDel")}"${D.busy?' disabled':''}>${esc(t('stoCodeDel'))}</button>`}<button type="button" class="btn-primary" data-on-click="${_on("_stoCodeSave")}"${D.busy?' disabled aria-busy="true"':''}>${esc(t('saveBtn'))}</button>`};
}
async function _stoCodeSave(){
  const D=S._stoDlg;if(!D||D.k!=='code'||D.busy)return;
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin())return _stoDlgErr('adminOnlyMsg');
  const s=x=>String(x??'').trim(),code=D.isNew?s(D.code).toUpperCase():D.code0,kind=D.kind==='amount'?'amount':'percent',val=Number(s(D.value)),min=s(D.min)===''?0:Number(s(D.min)),max=s(D.max)===''?null:Number(s(D.max));
  if(!/^[A-Z0-9-]{3,24}$/.test(code))return _stoDlgErr('stoErrCode','sto-cd-code');
  if(D.isNew&&(_stoL('codes').rows||[]).some(x=>x.code===code))return _stoDlgErr('stoErrCodeTaken','sto-cd-code');
  if(!(val>0&&val<=100000)||(kind==='percent'&&val>90))return _stoDlgErr('stoErrCodeVal','sto-cd-value');
  if(!(min>=0&&min<=100000))return _stoDlgErr('payErrAmount','sto-cd-min');
  if(max!=null&&!(Number.isInteger(max)&&max>=1&&max<=1000000))return _stoDlgErr('stoErrCodeMax','sto-cd-max');
  if(D.from&&D.to&&D.to<D.from)return _stoDlgErr('stoErrSaleDates');
  if(_sto().keys&&!_stoLic()&&(D.isNew||D.active))return _stoDlgErr('stoErrLicence'); // the database refuses it too (STORE_LICENCE)
  const row={kind,value:Math.round(val*100)/100,min_subtotal:Math.round(min*100)/100,starts_on:D.from||null,ends_on:D.to||null,max_uses:max,active:!!D.active,note:s(D.note).slice(0,120)||null};
  D.busy=true;D.err='';_stoDlgDraw();
  const r=D.isNew?await sb.from('store_promo_codes').insert({code,...row,created_by:_opName()||null}):await sb.from('store_promo_codes').update({...row,updated_at:new Date().toISOString()}).eq('code',code);
  D.busy=false;
  if(_stoDlgRefused(r)||_writeErr(r,'store promo code')){_stoDlgDraw();return;}
  logAction(_lgw(()=>`${t('stoCodes')}: ${code} · ${_stoCodeOff(row)}${row.active?'':' · '+t('stoCodeOff')}`),{k:'store',e:'store_promo_code',id:code});
  toast(t('stoCodeSaved').replace('{0}',code));
  _stoLPut('codes',D.isNew?{code,...row,uses:0,created_at:new Date().toISOString()}:{code,...row},'code');
  _stoDlgClose();renderStore();
}
function _stoCodeDel(){
  const D=S._stoDlg;if(!D||D.k!=='code'||D.isNew||D.busy)return;
  if(_roNow()){_roRefusal();return;}
  const code=D.code0;
  confirmDialog({title:t('stoCodeDelQ').replace('{0}',code),body:esc(t('stoCodeDelBody')),confirmLabel:t('stoCodeDel'),confirmClass:'btn-red',cancelLabel:t('stoBack'),onConfirm:async()=>{
    const r=await sb.from('store_promo_codes').delete().eq('code',code);
    if(_writeErr(r,'store promo code delete'))return;
    logAction(_lgw(()=>`${t('stoCodeDel')}: ${code}`),{k:'store',e:'store_promo_code',id:code});
    const L=_stoL('codes');if(L.rows)L.rows=L.rows.filter(x=>x.code!==code);
    if(S._stoDlg===D)_stoDlgClose();renderStore();
  }});
}

// ── F57: gift cards (bought on the website, or issued here by hand; a code pays at checkout until its balance is spent) ──
function _stoGcHtml(){return _stoLFrame('cards','stoGcSearch');}
// A card is spent until the end of its last day (expires_at is the instant after it; a year after it was issued, the
// owner's rule, or the day staff extended it to): that Riyadh day, and void / expired / active as the checkout reads it.
function _stoGcLast(c){const ms=Date.parse((c&&c.expires_at)||'');return isNaN(ms)?'':_ksaYmd(ms-1);}
function _stoGcSt(c){if(!c||c.status==='void')return'void';const ms=Date.parse(c.expires_at||'');return!isNaN(ms)&&ms<=Date.now()?'expired':'active';}
function _stoGcUntil(c){const d=_stoGcLast(c);return d?t('stoGcUntil').replace('{0}',shortDate(d)):'';}
const STO_GC_ST={active:['sto-p-pub','stoGcActive'],expired:['sto-p-exp','stoGcExpired'],void:['sto-p-draft','stoGcVoid']};
function _stoGcRows(){
  const L=_stoLRows('cards',r=>[r.code,String(r.code||'').replace(/-/g,''),r.note,r.issued_by].join(' '));
  if(!L.length)return _emptyState(esc(t('stoGcNone')),_stoEmptyAct('_stoGcIssueOpen','stoGcIssue'));
  const ed=_stoCan();
  return`<div class="sto-list">${L.map(r=>{const o=r.order_id&&_stoOrder(r.order_id),st=_stoGcSt(r),[pc,pl]=STO_GC_ST[st];return`<div class="sto-row sto-row-s">
    <span class="sto-r-no"><b><bdi dir="ltr" class="sto-code">${esc(r.code)}</bdi></b><span class="sto-muted">${esc(_stoWhen(r.created_at))}</span>${st!=='void'&&_stoGcLast(r)?`<span class="sto-muted">${esc(_stoGcUntil(r))}</span>`:''}</span>
    <span class="sto-r-what">${esc(o?t('stoOrderNo').replace('{0}',_stoNo(o)):r.order_id?t('stoGcBought'):t('stoGcIssuedBy').replace('{0}',r.issued_by||''))}<span class="sto-muted">${esc(r.status==='void'?r.void_reason||'':r.note||'')}</span></span>
    <span class="sto-r-amt">${_money(r.balance)}<span class="sto-muted">${esc(t('stoGcOf').replace('{0}',_money(r.amount,_NOISO)))}</span></span>
    ${_pill(_stTone(pc),esc(t(pl)),'sto-pill '+pc)}
    <span class="sto-r-acts">${_stoBtn('_stoGcCopy',r.code,'','stoGcCopy','btn-muted',t('stoGcCopyN').replace('{0}',r.code))}${st==='active'?_stoBtn('_stoGcPrint',r.id,'','stoGcPrint','btn-muted'):''}${r.status==='active'&&ed?_stoBtn('_stoGcExtOpen',r.id,'','stoGcExtQ','btn-muted',t('stoGcExtT').replace('{0}',r.code))+_stoBtn('_stoGcVoidOpen',r.id,'','stoGcVoidQ','btn-muted'):''}</span></div>`;}).join('')}</div>`;
}
async function _stoGcCopy(code){try{await navigator.clipboard.writeText(String(code||''));toast(t('stoGcCopied'));}catch(_){toast(String(code||''),'info');}}
function _stoGcIssueOpen(){_stoDlgOpen({k:'gci',amt:'',note:'',done:null},'sto-gc-amt');}
function _stoGcVoidOpen(id){const c=(_stoL('cards').rows||[]).find(x=>x.id===id);if(!c||c.status!=='active')return;_stoDlgOpen({k:'gcv',c,why:''},'sto-gc-why');}
// A 'YYYY-MM-DD' day moved by years and days (the calendar's own, no time zone in it).
function _stoDayAdd(d,y,dd){const x=new Date(d+'T00:00:00Z');x.setUTCFullYear(x.getUTCFullYear()+(y||0));x.setUTCDate(x.getUTCDate()+(dd||0));return x.toISOString().slice(0,10);}
// Extend (the lead's answer, 2026-11-15: staff may extend a card's year): a new last day from tomorrow up to five years on,
// a year past its current one (or past today, for a card already expired) unless staff pick another.
function _stoGcExtOpen(id){
  const c=(_stoL('cards').rows||[]).find(x=>x.id===id);if(!c||c.status!=='active')return;
  const today=todayStr(),last=_stoGcLast(c),from=last&&last>today?last:today,max=_stoDayAdd(today,5);
  let u=_stoDayAdd(from,1);if(u>max)u=max;
  _stoDlgOpen({k:'gcx',c,until:u},'sto-gc-until');
}
function _stoGcBody(D){
  if(D.k==='gcx'){const today=todayStr();return{t:t('stoGcExtT').replace('{0}',D.c.code),body:`<div>${_money(D.c.balance)} · ${esc(_stoGcUntil(D.c))}</div>
      <div class="form-group"><label for="sto-gc-until">${esc(t('stoGcExtDate'))}</label><input id="sto-gc-until" type="date" dir="ltr" min="${_stoDayAdd(today,0,1)}" max="${_stoDayAdd(today,5)}" value="${esc(D.until)}" data-on-input="${_on("_stoDlgIn","until",_P("value"))}"></div>`,
    acts:`<button type="button" class="btn-primary" data-on-click="${_on("_stoGcExtGo")}"${D.busy?' disabled aria-busy="true"':''}>${esc(t('stoGcExtBtn'))}</button>`};}
  if(D.k==='gcv')return{t:t('stoGcVoidT').replace('{0}',D.c.code),body:`<div>${_money(D.c.balance)} · ${esc(t('stoGcOf').replace('{0}',_money(D.c.amount,_NOISO)))}</div>
      <div class="form-group"><label for="sto-gc-why">${esc(t('stoGcVoidWhy'))}</label><textarea id="sto-gc-why" rows="2" maxlength="120" data-on-input="${_on("_stoDlgIn","why",_P("value"))}">${esc(D.why)}</textarea></div>`,
    acts:`<button type="button" class="btn-red" data-on-click="${_on("_stoGcVoidGo")}"${D.busy?' disabled aria-busy="true"':''}>${esc(t('stoGcVoidBtn'))}</button>`};
  if(D.done)return{t:t('stoGcIssued'),body:`<div class="sto-gc-done"><span class="sto-muted">${esc(t('stoGcCode'))}</span><b><bdi dir="ltr" class="sto-code">${esc(D.done.code)}</bdi></b><span>${_money(D.done.amount)}</span>${_stoGcLast(D.done)?`<span class="sto-muted">${esc(_stoGcUntil(D.done))}</span>`:''}</div>`,
    acts:`${_stoBtn('_stoGcCopy',D.done.code,'','stoGcCopy','btn-secondary')}${_stoBtn('_stoGcPrint',D.done.id,'','stoGcPrint','btn-secondary')}`};
  return{t:t('stoGcIssue'),body:`<div class="form-group"><label for="sto-gc-amt">${esc(t('stoGcAmount'))}</label><input id="sto-gc-amt" type="text" data-num inputmode="decimal" min="10" max="5000" step="1" value="${esc(D.amt)}" data-on-input="${_on("_stoDlgIn","amt",_P("value"))}"></div>
      <div class="form-group"><label for="sto-gc-note">${esc(t('stoCodeNote'))}</label><input id="sto-gc-note" type="text" maxlength="120" autocomplete="off" value="${esc(D.note)}" data-on-input="${_on("_stoDlgIn","note",_P("value"))}"></div>`,
    acts:`<button type="button" class="btn-primary" data-on-click="${_on("_stoGcIssueGo")}"${D.busy?' disabled aria-busy="true"':''}>${esc(t('stoGcIssueBtn'))}</button>`};
}
async function _stoGcIssueGo(){
  const D=S._stoDlg;if(!D||D.k!=='gci'||D.busy||D.done)return;
  if(_roNow()){_roRefusal();return;}
  const a=Math.round((Number(D.amt)||0)*100)/100;
  if(!(a>=10&&a<=5000))return _stoDlgErr('stoErrGcAmt','sto-gc-amt');
  D.busy=true;D.err='';_stoDlgDraw();
  const r=await _gatedRpc(t('stoGcIssue'),x=>sb.rpc('staff_store_gift_card_issue',{p_amount:a,p_note:D.note.trim()||null,...x}),{kind:'refund',amount:a});
  D.busy=false;
  if(r===null){_stoDlgDraw();return;}
  if(r.error){D.err=_stoSay(r.error);_stoDlgDraw();return;}
  const c=r.data||{};
  D.done={id:c.id,code:c.code,amount:Number(c.amount)||a,expires_at:c.expires_at||null};
  haptic();logAction(_lgw(()=>`${t('stoGcIssue')}: ${_money(a,_NOISO)}${D.note.trim()?' · '+D.note.trim():''}`),{k:'store',e:'store_gift_card',id:c.id,amt:a});
  if(c.id)_stoLPut('cards',{status:'active',balance:a,amount:a,note:D.note.trim()||null,issued_by:_opName()||null,created_at:new Date().toISOString(),...c});
  _stoDlgDraw();renderStore();
}
async function _stoGcVoidGo(){
  const D=S._stoDlg;if(!D||D.k!=='gcv'||D.busy)return;
  if(_roNow()){_roRefusal();return;}
  const why=D.why.trim();if(!why)return _stoDlgErr('payWhyNeed','sto-gc-why');
  D.busy=true;D.err='';_stoDlgDraw();
  const r=await _gatedRpc(t('stoGcVoidBtn'),x=>sb.rpc('staff_store_gift_card_void',{p_id:D.c.id,p_reason:why.slice(0,120),...x}));
  D.busy=false;
  if(r===null){_stoDlgDraw();return;}
  if(r.error){D.err=_stoSay(r.error);_stoDlgDraw();return;}
  logAction(_lgw(()=>`${t('stoGcVoidBtn')} ${D.c.code}: ${why}`),{k:'store',e:'store_gift_card',id:D.c.id});
  toast(t('stoGcVoided').replace('{0}',D.c.code));
  _stoLPut('cards',{void_reason:why.slice(0,120),...(r.data&&r.data.id?r.data:{}),id:D.c.id,status:'void',balance:0}); // the reason as the database kept it (120 characters)
  _stoDlgClose();renderStore();
}
async function _stoGcExtGo(){
  const D=S._stoDlg;if(!D||D.k!=='gcx'||D.busy)return;
  if(_roNow()){_roRefusal();return;}
  const d=String(D.until||'').trim(),today=todayStr();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d<=today||d>_stoDayAdd(today,5))return _stoDlgErr('stoErrGcDate','sto-gc-until');
  D.busy=true;D.err='';_stoDlgDraw();
  const r=await _gatedRpc(t('stoGcExtBtn'),x=>sb.rpc('staff_store_gift_card_extend',{p_id:D.c.id,p_until:d,...x}));
  D.busy=false;
  if(r===null){_stoDlgDraw();return;}
  if(r.error){D.err=_stoSay(r.error);_stoDlgDraw();return;}
  const c=r.data&&r.data.id?r.data:{id:D.c.id,expires_at:new Date(Date.parse(_stoDayAdd(d,0,1)+'T00:00:00+03:00')).toISOString()};
  logAction(_lgw(()=>`${t('stoGcExtBtn')} ${D.c.code}: ${d}`),{k:'store',e:'store_gift_card',id:D.c.id});
  toast(t('stoGcExtended').replace('{0}',D.c.code).replace('{1}',shortDate(d)));
  _stoLPut('cards',{...c,id:D.c.id});
  _stoDlgClose();renderStore();
}

// ── One centred dialog for the store build's small forms (#sto-dlg): a return's decision, a promo code, a gift card ──
function _stoDlgOpen(o,focus){
  S._stoDlg={busy:false,err:'',ret:document.activeElement,...o};
  let m=document.getElementById('sto-dlg');
  if(!m){m=document.createElement('div');m.id='sto-dlg';}
  document.body.appendChild(m); // last in the page: above the order's sheet it may open from
  _stoDlgDraw();if(focus)_stoFocusLater('sto-dlg',focus);
}
function _stoDlgClose(){const D=S._stoDlg;if(D&&D.busy)return;S._stoDlg=null;_stoDlgDraw();if(D&&D.ret&&D.ret.focus&&document.contains(D.ret))try{D.ret.focus();}catch(_){}}
function _on__stoDlgBg(event,el){if(event.target===el)_stoDlgClose();}
function _stoDlgIn(k,v){const D=S._stoDlg;if(D)D[k]=typeof v==='boolean'?v:String(v??'');}
function _stoDlgErr(k,focus){const D=S._stoDlg;if(!D)return;D.err=t(k);_stoDlgDraw();if(focus){const i=document.getElementById(focus);if(i)try{i.focus();}catch(_){}}}
function _stoDlgRefused(r){const m=String((r&&r.error&&r.error.message)||''),k=Object.keys(STO_ERR).find(c=>m.indexOf(c)===0);if(!k)return false;_stoDlgErr(STO_ERR[k]);return true;}
function _stoDlgDraw(){
  const D=S._stoDlg,m=document.getElementById('sto-dlg');if(!m)return;
  if(!D){m.style.display='none';m.innerHTML='';return;}
  const x=({ret:_stoRtBody,code:_stoCodeBody,claim:_stoClBody,quote:_stoQtBody,qe:_stoQeBody}[D.k]||_stoGcBody)(D);
  const fa=document.activeElement,fid=fa&&fa.id&&m.contains(fa)&&/^(INPUT|TEXTAREA|SELECT)$/.test(fa.tagName)?fa.id:'';let fs=null,fe=null;
  if(fid)try{fs=fa.selectionStart;fe=fa.selectionEnd;}catch(_){}
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__stoDlgBg',_EV,_EL)}"><div class="confirm-box sto-dlg-box" role="dialog" aria-modal="true" aria-labelledby="sto-dlg-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="sto-dlg-t">${esc(x.t)}</div>
      <button type="button" data-on-click="${_on('_stoDlgClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close"${D.busy?' disabled':''}>&times;</button></div>
    <div class="chrome-dbody">${x.body}${D.err?`<div class="sto-err" role="alert">${esc(D.err)}</div>`:''}</div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_stoDlgClose')}"${D.busy?' disabled':''}>${esc(t(D.done?'doneBtn':'cancelBtn'))}</button>${x.acts}</div>
  </div></div>`;
  if(fid){const i=document.getElementById(fid);if(i&&!i.disabled)try{i.focus();if(typeof fs==='number')i.setSelectionRange(fs,fe);}catch(_){}} // the field in use, after a redraw under it
}

// ── An order's sheet, the store build's parts: the gift order and its slip (F58), the gift cards it bought (F57), its
// return requests (F93) ──
function _stoSheetMore(o,ed){
  let h='';
  if(o.gift)h+=`<div class="sto-sec"><div class="sto-h">${esc(t('stoGiftOrder'))}</div>${o.gift_note?`<div dir="auto">${esc(o.gift_note)}</div>`:''}
    <button type="button" class="btn-secondary btn-sm sto-note-save" data-on-click="${_on("_stoSlip")}">${_artIcon('print',13)} ${esc(t('stoSlipBtn'))}</button></div>`;
  const gc=Array.isArray(o.gift_cards)?o.gift_cards:[];
  if(gc.length)h+=`<div class="sto-sec"><div class="sto-h">${esc(t('stoCards'))}</div>${gc.map(c=>{const st=_stoGcSt(c);return`<div class="sto-kv"><span><bdi dir="ltr" class="sto-code">${esc(c.code)}</bdi>${st!=='void'&&_stoGcLast(c)?` · ${esc(_stoGcUntil(c))}`:''}</span><b>${_money(c.balance)} · ${esc(t(STO_GC_ST[st][1]))}</b></div>`;}).join('')}</div>`;
  const rt=Array.isArray(o.returns)?o.returns:[];
  if(rt.length)h+=`<div class="sto-sec"><div class="sto-h">${esc(t('stoReturns'))}</div>${rt.map(r=>{const n=_stoRtOfOrder(o,r);return`<div class="sto-rt">
      <div><b>${esc(t(r.kind==='exchange'?'stoRtExchange':'stoRtReturn'))}</b> ${_pill(_stTone('sto-p-rt-'+esc(r.status)),esc(t(STO_ST2.returns[r.status]||'stoRtOpenF')),'sto-pill sto-p-rt-'+esc(r.status))} <span class="sto-muted">${esc(_stoWhen(r.created_at))}</span></div>
      <div class="sto-muted">${esc(t(STO_RSN[r.reason]||'stoRsnOther'))} · ${esc(_stoRtItems(n))}</div>${r.note?`<div dir="auto">${esc(r.note)}</div>`:''}${_stoRtPics(o.id,r)}
      ${r.amount!=null?_stoKv(t('stoRtRefund'),_money(r.amount)):''}${r.status==='open'&&ed?`<button type="button" class="btn-sm btn-primary sto-note-save" data-on-click="${_on("_stoRtOpenO",o.id,r.id)}">${esc(t('stoRtDecideQ'))}</button>`:''}</div>`;}).join('')}</div>`;
  return h+_stoSxHtml(o,ed);
}
// A small window to print, on the receipt's sheet (receipt.css): the gift slip lists the items without a price.
function _stoPrintWin(title,inner){
  const w=window.open('','_blank','width=380,height=760');if(!w){toast(t('repPopupBlocked'),'info');return;}
  w.document.write(`<!DOCTYPE html><html lang="${S.lang}" dir="${_isRtl()?'rtl':'ltr'}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><link href="/fonts/fonts.css" rel="stylesheet"><link href="${location.origin}/receipt.css?v=${RECEIPT_CSS_V}" rel="stylesheet"></head><body>
    <div class="mm-banner"><img src="${new URL('/logo.png?v=2',location.origin).href}" alt="MicroMobility"><strong>MicroMobility</strong><span class="doc">${esc(title)}</span></div><div class="mm-rule"></div>${inner}</body></html>`);
  w.document.close();w.focus();_printWhenReady(w,300);
}
function _stoSlip(){
  const P=S._stoSheet,o=P&&_stoOrder(P.id);if(!o)return;
  const rows=(o.items||[]).filter(i=>!i.gift_card).map(i=>`<tr><td>${esc(i.name||'')}${i.variant?`<br>${esc(i.variant)}`:''}</td><td class="rp-tc">${Number(i.qty)||0}</td></tr>`).join('');
  _stoPrintWin(t('stoSlipT'),`<div class="rc-meta"><span>${esc(t('stoOrderNo').replace('{0}',''))}</span><bdi>${esc(_stoNo(o))}</bdi></div>${o.gift_note?`<div class="sub">${esc(o.gift_note)}</div>`:''}<table role="presentation"><tbody>${rows}</tbody></table>`);
  logAction(_lgw(()=>`${t('stoSlipBtn')} ${_stoNo(o)}`),{k:'store',e:'store_order',id:o.id});
}
function _stoGcPrint(id){
  const c=(_stoL('cards').rows||[]).find(x=>x.id===id)||(S._stoDlg&&S._stoDlg.done&&S._stoDlg.done.id===id?S._stoDlg.done:null);if(!c)return;
  _stoPrintWin(t('stoCatGift'),`<div class="tot"><span>${esc(t('stoGcAmount'))}</span><span>${_money(c.balance??c.amount,_NOISO)}</span></div><div class="rc-meta"><span>${esc(t('stoGcCode'))}</span><bdi dir="ltr">${esc(c.code)}</bdi></div>${_stoGcLast(c)?`<div class="rc-meta"><span>${esc(_stoGcUntil(c))}</span></div>`:''}<div class="sub">${esc(t('stoGcUse'))}</div>`);
}
// F108: SMSA's label for a delivery order, made by the website's server (it alone holds SMSA's key; staff JWT, as the
// refund): the PDF comes back and is saved, and the order is marked shipped with SMSA and the waybill number there.
async function _stoWebPost(path,body){
  let tok='';try{const r=await sb.auth.getSession();tok=(r&&r.data&&r.data.session&&r.data.session.access_token)||'';}catch(_){}
  if(!tok)return{error:{message:'SIGNED_OUT'}};
  let res;try{res=await fetch(PAY_WEB+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+tok},body:JSON.stringify(body)});}catch(_){return{error:{message:'NETWORK'}};}
  let d=null;try{d=await res.json();}catch(_){}
  return{d,status:res.status};
}
function _stoPdf(b64,name){
  try{const bin=atob(String(b64||'')),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
    const url=URL.createObjectURL(new Blob([u8],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),6e4);return true;}catch(_){return false;}
}
async function _stoSmsa(){
  const P=S._stoSheet;if(!P||P.busy)return;
  const o=_stoOrder(P.id);if(!o)return;
  if(_roNow()){_roRefusal();return;}
  if(_isOffline()){P.err=t('errNoInternet');_stoSheetDraw();_stoSheetTop();return;} // tapped again: the same words, in view again
  P.busy=true;P.err='';_stoSheetDraw();
  const r=await _stoWebPost('/api/store/smsa-label',{order:o.id}),d=r.d||{};
  P.busy=false;
  if(r.error||d.ok!==true){
    const m=String((r.error&&r.error.message)||d.error||'HTTP '+r.status);
    // the route's own refusals: the order moved on (only a paid or preparing Kingdom order takes a label) or is gone; read again
    if(m==='state'||m==='not_found'){P.err=t(m==='state'?'stoErrStatus':'stoErrGone');if(S._stoSheet===P)_stoSheetDraw();_stoLoad(true);return;}
    P.err=m==='smsa_off'?t('stoSmsaOff'):m==='SIGNED_OUT'||m==='signin'?t('paySignedOut'):m==='NETWORK'?t('errNoInternet'):t('stoSmsaErr').replace('{0}',m.slice(0,120));if(S._stoSheet===P)_stoSheetDraw();return;}
  if(d.label)_stoPdf(d.label,'SMSA-'+String(d.awb||_stoNo(o)).replace(/[^A-Za-z0-9-]/g,'')+'.pdf');
  logAction(_lgw(()=>`${t('stoSmsaBtn')} ${_stoNo(o)}: ${d.awb||''}`),{k:'store',e:'store_order',id:o.id});
  // the waybill exists at SMSA but the route could not mark the order shipped (saved false): the ship form opens with
  // SMSA and the waybill filled in, for staff to save
  if(d.saved===false){P.mode='ship';P.courier='SMSA';P.track=String(d.awb||'');P.err=t('stoSmsaUnsaved').replace('{0}',String(d.awb||''));if(S._stoSheet===P)_stoSheetDraw();return;}
  haptic();toast(t('stoSmsaDone').replace('{0}',String(d.awb||'')));
  _stoPut({...o,status:'shipped',courier:'SMSA',tracking_no:d.awb||o.tracking_no});
  _stoLoad(true);
}

// ── The store's staff screens of the 2026-11-18 build (the user: "do all", the store and Experiences report; the website's
// B1-B4, staging only) ──────────────────────────────────────────────────────────────────────────────────────────
// Quotes (N23): staff build a cart for a customer, save it, and send its link (/store/q/<token>) on WhatsApp by hand; the
// list says each one's state (open, used, expired, withdrawn) and the order it became. The order's sheet: the company that
// buys and its VAT number (N34), Open in Maps for a pinned Jeddah delivery (N07), the handover slot (N13) and its changes
// (N30), the session it is handed over at (N15), still learning (N17), the quote it came from, "I'm here" (N14: live in the
// Orders list on pickup day, with the car's colour, and counted on the rail), the build's photos and check sheet (N29),
// warranty claims (N31, a queue of their own) and a return's photos (N08). Ready, Out for delivery and a refund are pushed
// to a customer who asked for it on the order's page (N04, while store.push.on). Every function here may be missing from
// the database: the part then shows nothing of it (an absent function answers PGRST202).
const STO_BCK=[['brakes','stoBkBrakes'],['gears','stoBkGears'],['torque','stoBkTorque'],['tyres','stoBkTyres']];
const STO_CL={open:'stoClOpen',in_progress:'stoClInProg',resolved:'stoClResolved',refused:'stoClRefused'};
const STO_QS={open:'stoQtOpen',used:'stoQtUsed',expired:'stoQtExpired',void:'stoQtVoid'};
const STO_BUILD_IMG={max:1600,w:[640]}; // a build photo: 1600 px and one phone copy (the order page shows 640), for the egress
const STO_IMG_W={w:[1600,1280,640,320]}; // a product photo: the website asks 320 for thumbnails and 1600 for wide screens (B2, P09)
const STO_QT_WA={en:'Hello{0}, here is your MicroMobility quote {1}: {2}',ar:'مرحباً{0}، هذا عرض السعر {1} من مايكروموبيليتي: {2}'};
// What a customer's notification says (B4's words), in Arabic when the name is written in Arabic letters
const STO_PUSH={ready:['Ready for pickup','Order MM-{0} is ready at the showroom','جاهز للاستلام','طلبك MM-{0} جاهز في المعرض'],
  out:['Out for delivery','Order MM-{0} is on its way today','خرج للتوصيل','طلبك MM-{0} في الطريق إليك اليوم'],
  refund:['Refund sent','Your refund for order MM-{0} is on its way','تم إرسال المبلغ المسترد','المبلغ المسترد لطلبك MM-{0} في الطريق إليك']};

// ── "I'm here" and the warranty claims: one read (staff_store_after_queue), every 20 s on the Store and every minute elsewhere
function _stoA(){const O=_sto();return O.A||(O.A={arr:null,cl:null,at:0,busy:false,gone:false,err:false,ids:null,key:''});}
async function _stoAqLoad(force){
  const A=_stoA();if(!sb||A.busy||A.gone||S._storeReady!==true||!_deskTabOk('store')||(!force&&A.at&&Date.now()-A.at<15e3))return; // the queue asks the Store's view right (bug hunt 2026-12-09 app25-1)
  A.busy=true;A.at=Date.now();
  let r;try{r=await sb.rpc('staff_store_after_queue');}catch(e){r={error:e};}
  A.busy=false;
  if(r.error){A.gone=_stoMissing(r.error);A.err=!A.gone;if(A.gone)S._stoArrN=0;_stoTabLabelSync();_stoAqPaint();return;}
  const d=r.data&&typeof r.data==='object'&&!Array.isArray(r.data)?r.data:{},arr=Array.isArray(d.arrivals)?d.arrivals:[];
  const fresh=A.ids?arr.filter(a=>!a.seen_at&&!A.ids.has(a.order_id)):[],key=JSON.stringify(d);
  A.ids=new Set(arr.map(a=>a.order_id));A.arr=arr;A.cl=Array.isArray(d.claims)?d.claims:[];A.err=false;
  S._stoArrN=arr.filter(a=>!a.seen_at).length;_stoTabLabelSync();
  fresh.forEach(a=>{haptic();toast(t('stoArrT').replace('{0}','MM-'+a.no).replace('{1}',a.car||a.name||''),'info');});
  if(key!==A.key){A.key=key;_stoAqPaint();}
}
function _stoAqPaint(){if(S.view==='staff'&&S.staffTab==='store'&&!document.querySelector(':is(#tab-store,#sto-modal,#sto-pe) :is(input,textarea,select):focus'))renderStore();}
// The bell's one line for products low or sold out (2026-12-30): counted every five minutes by the rule of the Store's own Low
// stock list (_stoLow), which a tap opens. A closed store says nothing: its counts are nobody's work yet.
async function _slbTick(){
  if(!sb||S._slbB||S._storeReady!==true||!isAdmin()||!_deskTabOk('store')||Date.now()-(S._slbAt||0)<3e5)return;
  S._slbB=1;S._slbAt=Date.now();let n;
  try{
    const k=await sb.from('site_content').select('key,value').in('key',['store.open','store.lowStock']);if(k.error)return;
    const v=Object.fromEntries((k.data||[]).map(x=>[x.key,x.value]));
    if(v['store.open']===true){
      const[p,q]=await Promise.all([_pagedAll(()=>sb.from('store_products').select('id,low_stock_at').eq('published',true).neq('kind','gift_card').order('id')),
        _pagedAll(()=>sb.from('store_variants').select('id,product_id,stock').eq('active',true).order('id'))]);
      if(p.error||q.error)return;
      const l=v['store.lowStock'],d=Number.isInteger(l)&&l>=1&&l<=50?l:3,at=new Map((p.data||[]).map(x=>[x.id,Number.isInteger(x.low_stock_at)&&x.low_stock_at>=0?x.low_stock_at:d]));
      n=new Set((q.data||[]).filter(x=>at.has(x.product_id)&&(Number(x.stock)||0)<=at.get(x.product_id)).map(x=>x.product_id)).size;
    }
  }catch(_){return;}finally{S._slbB=0;}
  if(S._stoLowN!==n){S._stoLowN=n;try{_ntSync();}catch(_){}}
}
// Called by the core's rail counts (by name) and by the Store: the timer starts with the first call
function _stoAqTick(){
  if(!S._stoAqT)S._stoAqT=setInterval(_stoAqTick,2e4);
  if(document.hidden||S.view!=='staff')return;
  _slbTick();
  const ago=Date.now()-_stoA().at;if(ago>=(S.staffTab==='store'?15e3:6e4))_stoAqLoad(true); // a repaint of the Store asks no more often
}
function _stoArrHtml(){
  const L=_stoA().arr||[];if(!L.length)return'';
  return`<div class="sto-arr" role="region" aria-labelledby="sto-arr-h"><div class="sto-h" id="sto-arr-h">${esc(t('stoArrH'))}</div>${L.map(a=>`<div class="sto-arr-r${a.seen_at?' sto-arr-seen':''}">
    <button type="button" class="sto-arr-o" data-on-click="${_on('_payGoOrder',a.order_id)}"><b><bdi dir="ltr">MM-${esc(String(a.no))}</bdi></b> ${esc(a.name||'')}</button>
    <span>${a.car?`<b dir="auto">${esc(a.car)}</b> · `:''}${esc(_ksaHm(a.at))}${a.handover&&a.handover.at?` <span class="sto-muted">· ${esc(t('stoHandover'))} ${esc(a.handover.at)}</span>`:''}</span>
    ${a.seen_at?`<span class="sto-muted">${esc(t('stoArrSeenBy').replace('{0}',a.seen_by||'').replace('{1}',_ksaHm(a.seen_at)))}</span>`:_stoCan()?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on('_stoSeen',a.order_id)}">${esc(t('stoArrSeen'))}</button>`:''}</div>`).join('')}</div>`;
}
// A staffer saw the customer and brings the bike out: the order page says so
async function _stoSeen(id){
  if(_roNow()){_roRefusal();return;}
  const A=_stoA();if(A.sBusy)return;A.sBusy=true;
  let r;try{r=await sb.rpc('staff_store_after_seen',{p_order:id});}catch(e){r={error:e};}
  A.sBusy=false;
  if(r.error){toast(_stoSay(r.error),'error');_stoAqLoad(true);return;}
  _stoAfPut(id,r.data);
  const a=(A.arr||[]).find(x=>x.order_id===id),ar=(r.data&&r.data.arrival)||{};
  if(a){a.seen_at=a.seen_at||ar.seen_at||new Date().toISOString();a.seen_by=a.seen_by||ar.seen_by||'';}
  S._stoArrN=(A.arr||[]).filter(x=>!x.seen_at).length;_stoTabLabelSync();
  haptic();logAction(_lgw(()=>`${t('stoArrSeen')} MM-${a?a.no:''}`),{k:'store',e:'store_order',id});
  _stoRepaint();
}

// ── An order's after-the-sale part (staff_store_after_order), read when its sheet opens ──
function _stoAf(id){const O=_sto();return(O.af||(O.af={}))[id];}
function _stoAfPut(id,d){const O=_sto();(O.af||(O.af={}))[id]=d&&typeof d==='object'&&!Array.isArray(d)?d:{none:1};}
async function _stoAfLoad(id){
  const O=_sto(),B=O.afBusy||(O.afBusy={});if(!sb||O.afGone||B[id])return;
  B[id]=1;_stoProdLoad(); // the products say which lines are bikes (the build's check sheet)
  let r,c;try{[r,c]=await Promise.all([sb.rpc('staff_store_after_order',{p_order:id}),O.bkcGone?null:sb.from('xp_bike_credits').select('*').eq('order_id',id).limit(1)]);}catch(e){r={error:e};}
  delete B[id];
  if(r.error){if(_stoMissing(r.error))O.afGone=true;}else _stoAfPut(id,r.data);
  // EF22: the ride fees this order put back in the buyer's wallet (xp_bike_credits, the Experiences build's), when there are
  if(c&&c.error){if(_stoMissing(c.error))O.bkcGone=true;}else if(c&&Array.isArray(c.data))(O.bkc||(O.bkc={}))[id]=c.data[0]||null;
  if(S._stoSheet&&S._stoSheet.id===id)_stoSheetDraw();
  // a return opened from the Returns list has no sheet under it: its pop-up is drawn again, as its photos only come with this read
  const D=S._stoDlg;if(D&&D.k==='ret'&&D.r&&D.r.order_id===id&&!D.busy)_stoDlgDraw();
}
// The customers' photos (store-claims, a private bucket): an address that works for an hour, asked once
async function _stoSigs(paths){
  const O=_sto(),M=O.sig||(O.sig={}),now=Date.now(),need=[...new Set(paths)].filter(p=>p&&!(M[p]&&now-M[p].at<3e6));if(!need.length||!sb)return;
  need.forEach(p=>{M[p]={u:'',at:now};});
  let r;try{r=await sb.storage.from('store-claims').createSignedUrls(need,3600);}catch(e){r={error:e};}
  (r&&!r.error&&Array.isArray(r.data)?r.data:[]).forEach(x=>{if(x&&x.path&&x.signedUrl)M[x.path]={u:x.signedUrl,at:now};});
  need.forEach(p=>{if(M[p]&&!M[p].u)M[p].at=now-3e6+3e4;}); // a path that did not come back is asked again after 30 s, not 50 min
  // each waiting picture is filled where it stands: a redraw of the pop-up took the focus out of the field being typed in
  document.querySelectorAll('.sto-pic-w[data-sp]').forEach(w=>{const u=M[w.getAttribute('data-sp')]&&M[w.getAttribute('data-sp')].u;if(!u)return;
    const a=document.createElement('a'),im=document.createElement('img');a.href=u;a.target='_blank';a.rel='noopener noreferrer';im.src=u;im.alt=w.getAttribute('aria-label')||'';im.loading='lazy';a.appendChild(im);w.replaceWith(a);});
}
function _stoPics(paths){
  const L=(Array.isArray(paths)?paths:[]).filter(p=>typeof p==='string'&&p);if(!L.length)return'';
  _stoSigs(L);const M=_sto().sig||{};
  return`<div class="sto-pics">${L.map((p,i)=>{const u=M[p]&&M[p].u,al=esc(t('stoPhotoN').replace('{0}',i+1));return u?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><img src="${esc(u)}" alt="${al}" loading="lazy"></a>`:`<span class="sto-pic-w" role="img" aria-label="${al}" data-sp="${esc(p)}">${_artIcon('camera',16)}</span>`;}).join('')}</div>`;
}
function _stoRtPics(oid,r){const ph=r&&Array.isArray(r.photos)&&r.photos.length?r.photos:((_stoAf(oid)||{}).return_photos||[]).filter(x=>x&&x.id===(r&&r.id)).flatMap(x=>x.photos||[]);return _stoPics(ph);}
function _stoDayTxt(day){let d=String(day||'');try{d=_fmtD(new Date(d+'T12:00:00+03:00'),{weekday:'short',day:'numeric',month:'short',timeZone:KSA_TZ});}catch(_){}return d;}
function _stoHoTxt(h){return _stoDayTxt(h.day)+' · '+(h.at||'')+(h.to?'–'+h.to:'');}
function _stoAnySlot(x){return!x||!x.day?'—':x.at?_stoHoTxt(x):_stoSlotTxt(x);}
function _stoHasBike(o){const P=_sto().prods;return !P||(o.items||[]).some(i=>{const p=_stoProdById(i.product_id);return !!p&&_spsCatRoot(p.category)==='bikes';});} // a sub-category of bikes too (SPM-S2)
// Beside the status: still learning to ride (N17), the quote it came from (N23)
function _stoTopPills(o){return(o.learning?` ${_pill(_stTone('sto-p-learn'),esc(t('stoLearning')),'sto-pill sto-p-learn')}`:'')+(o.quote_no?` ${_pill('neutral',esc(t('stoFromQuote').replace('{0}','Q-'+o.quote_no)),'sto-pill')}`:'');}
// The way's part of the sheet: the handover slot and its changes, "I'm here", the session, the pin
function _stoWayMore(o,ed){
  const af=_stoAf(o.id)||{},h=o.handover,ss=o.session,pin=o.pin,ar=af.arrival;let s='';
  if(h&&h.day)s+=_stoKv(t('stoHandover'),esc(_stoHoTxt(h)));
  const ch=Array.isArray(af.slot_changes)?af.slot_changes:[];
  if(ch.length)s+=`<ul class="sto-tl">${ch.map(c=>`<li><span class="sto-muted">${esc(_stoWhen(c.at))}</span> ${esc(t('stoSlotMoved').replace('{0}',_stoAnySlot(c.old)).replace('{1}',_stoAnySlot(c.new)))}</li>`).join('')}</ul>`;
  if(ar&&ar.at)s+=_stoKv(t('stoArrH'),`${ar.car?`<span dir="auto">${esc(ar.car)}</span> · `:''}${esc(_stoWhen(ar.at))}`)+(ar.seen_at?`<div class="sto-muted">${esc(t('stoArrSeenBy').replace('{0}',ar.seen_by||'').replace('{1}',_ksaHm(ar.seen_at)))}</div>`:ed&&o.status==='ready'?`<button type="button" class="btn-primary btn-sm sto-note-save" data-on-click="${_on('_stoSeen',o.id)}">${esc(t('stoArrSeen'))}</button>`:'');
  if(ss&&ss.date)s+=_stoKv(t('stoAtSession'),esc(shortDate(ss.date)))+(ss.entry?`<button type="button" class="btn-secondary btn-sm sto-note-save" data-on-click="${_on('_payGoBooking',ss.entry)}">${esc(t('stoOpenBooking'))}</button>`:'');
  if(pin&&pin.lat!=null&&pin.lng!=null)s+=`<a class="btn-secondary btn-sm sto-link" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(pin.lat+','+pin.lng)}" target="_blank" rel="noopener noreferrer">${_artIcon('pin',14)} ${esc(t('stoOpenMaps'))}</a>`;
  return s;
}
// The company that buys (N34), the build (N29), the warranty claims (N31)
function _stoSxHtml(o,ed){
  const c=o.company,af0=_stoAf(o.id),af=af0||{},O=_sto();let h='';
  if(c&&typeof c==='object'&&c.name){const A=c.address||{};h+=`<div class="sto-sec"><div class="sto-h">${esc(t('stoCompany'))} ${_pill('neutral',esc(t('stoTaxInv')),'sto-pill')}</div><b dir="auto">${esc(c.name)}</b>
    ${_stoKv(t('stoVatNo'),`<bdi dir="ltr">${esc(c.vat||'')}</bdi>`)}${c.cr?_stoKv(t('stoCrNo'),`<bdi dir="ltr">${esc(c.cr)}</bdi>`):''}
    <div class="sto-addr">${[[A.building,A.street].filter(Boolean).join(' '),A.district,[A.city,A.postal].filter(Boolean).join(' ')].filter(Boolean).map(x=>`<div>${esc(x)}</div>`).join('')}</div></div>`;}
  const b=af.build,canB=ed&&!!af0&&!af.none&&!O.afGone&&o.fulfil!=='digital'&&['paid','preparing','ready','shipped','out','delivered'].includes(o.status)&&_stoHasBike(o);
  if(b||canB)h+=`<div class="sto-sec"><div class="sto-h">${esc(t('stoBuildH'))}</div>${b?`${(b.photos||[]).length?`<div class="sto-pics">${b.photos.map((u,i)=>`<a href="${esc(_payImgSrc(u))}" target="_blank" rel="noopener noreferrer"><img src="${esc(_payImgSrc(u,640))}" alt="${esc(t('stoPhotoN').replace('{0}',i+1))}" loading="lazy"></a>`).join('')}</div>`:''}
    <div class="sto-cks">${STO_BCK.map(([k,l])=>{const on=!!(b.checks&&b.checks[k]);return`<span class="sto-ck${on?' sto-ck-on':''}">${_cuIc(on?'tick':'close',14)} ${esc(t(l))}</span>`;}).join('')}</div>
    ${b.note?`<div dir="auto">${esc(b.note)}</div>`:''}<div class="sto-muted">${esc(_stoWhen(b.at))}${b.by?' · '+esc(b.by):''}</div>`:''}
    ${canB?`<button type="button" class="btn-secondary btn-sm sto-note-save" data-on-click="${_on('_stoMode','build')}">${esc(t(b?'stoBuildEdit':'stoBuildQ'))}</button>`:''}</div>`;
  const k=(O.bkc||{})[o.id];
  if(k&&Number(k.amount)>0)h+=`<div class="sto-sec">${_stoKv(t('stoBkCredit'),_money(k.amount))}${Number(k.reversed)>0?_stoKv(t('stoBkCreditBack'),`<bdi dir="ltr">−${_money(k.reversed,_NOISO)}</bdi>`):''}</div>`;
  const cl=Array.isArray(af.claims)?af.claims:[];
  if(cl.length)h+=`<div class="sto-sec"><div class="sto-h">${esc(t('stoClaims'))}</div>${cl.map(x=>`<div class="sto-rt"><div><b>${esc(x.item||'')}</b> ${_stoClPill(x.state)} <span class="sto-muted">${esc(_stoWhen(x.created_at))}</span></div>
    <div dir="auto" class="sto-pre">${esc(x.body||'')}</div>${_stoPics(x.photos)}${x.reply?_stoKv(t('stoClReply'),`<span dir="auto">${esc(x.reply)}</span>`):''}${x.staff_note?`<div class="sto-muted" dir="auto">${esc(x.staff_note)}</div>`:''}
    ${x.decided_by?`<div class="sto-muted">${esc(x.decided_by)} · ${esc(_stoWhen(x.decided_at))}</div>`:''}${ed&&(x.state==='open'||x.state==='in_progress')?`<button type="button" class="btn-sm btn-primary sto-note-save" data-on-click="${_on('_stoClOpen',x.id,o.id)}">${esc(t('stoClDecideQ'))}</button>`:''}</div>`).join('')}</div>`;
  return h;
}
// The build's form in the sheet: 1-3 photos shrunk on this device, the four checks and a note; then Ready for pickup
function _stoBuildForm(P){
  const B=P.b,full=B.ph.length>=3,touch=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;
  return`<div class="sto-form" role="group" aria-labelledby="sto-bd-h"><div class="sto-h" id="sto-bd-h">${esc(t('stoBuildH'))}</div>
    ${B.ph.length?`<div class="sto-pics">${B.ph.map((u,i)=>`<span class="sto-pic"><img src="${esc(_payImgSrc(u,640))}" alt="${esc(t('stoPhotoN').replace('{0}',i+1))}"><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('stoPhotoDel').replace('{0}',i+1))}" data-on-click="${_on('_stoBPhDel',i)}">&times;</button></span>`).join('')}</div>`:''}
    ${full?'':`<div class="sto-bulk-row">${touch?`<button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_stoBPhAdd',true)}"${B.up?' disabled':''}>${_artIcon('camera',14)} ${esc(t('stoPhotoTake'))}</button>`:''}<button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_stoBPhAdd',false)}"${B.up?' disabled aria-busy="true"':''}>${esc(t(B.up?'stoUploading':'stoPhotoAdd'))}</button></div>`}
    <div class="sto-cks" role="group" aria-labelledby="sto-bd-h">${STO_BCK.map(([k,l])=>`<label class="sto-chk" for="sto-bk-${k}"><input type="checkbox" id="sto-bk-${k}"${B.ck[k]?' checked':''} data-on-change="${_on('_stoBIn',k,_P('checked'))}"> <span>${esc(t(l))}</span></label>`).join('')}</div>
    <div class="form-group"><label for="sto-bd-note">${esc(t('stoBuildNote'))}</label><textarea id="sto-bd-note" rows="2" maxlength="200" data-on-input="${_on('_stoBIn','note',_P('value'))}">${esc(B.note)}</textarea></div>
    ${P.err?`<div class="sto-err" role="alert">${esc(P.err)}</div>`:''}</div>`;
}
function _stoBuildActs(o,P){
  const b=(fn,a,l,cls)=>`<button type="button" class="${cls||'btn-primary'}" data-on-click="${_on(fn,a)}"${P.busy||P.b.up?' disabled aria-busy="true"':''}>${esc(t(l))}</button>`;
  const ready=o.fulfil==='pickup'&&(o.status==='paid'||o.status==='preparing');
  return`<button type="button" class="btn-secondary" data-on-click="${_on('_stoMode','')}">${esc(t('stoBack'))}</button>${(_stoAf(o.id)||{}).build?b('_stoBClear','','stoBuildClear','btn-muted'):''}${b('_stoBGo',false,'saveBtn',ready?'btn-secondary':'')}${ready?b('_stoBGo',true,'stoBuildReady'):''}`;
}
// The build's photos live in a folder of their own nobody can guess (the security review, 2026-11-18: /media is served
// publicly by address and order numbers run in sequence): store-builds/<random uuid>/, kept for the order once it has one
function _stoBDir(ph){const m=/^\/media\/(store-builds\/[0-9a-f-]{32,36})\//.exec(String((ph||[])[0]||''));if(m)return m[1];
  let u='';try{u=crypto.randomUUID();}catch(_){u=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');}return'store-builds/'+u;}
function _stoBInit(P){const b=(_stoAf(P.id)||{}).build||{},ph=(Array.isArray(b.photos)?b.photos:[]).slice(0,3);P.b={ph,orig:ph.slice(),dir:_stoBDir(ph),ck:Object.assign({},b.checks),note:b.note||'',added:[],up:0};}
function _stoBDrop(P){const B=P&&P.b;if(!B)return;P.b=null;if(B.added.length)_catStorageRemove(B.added);} // photos added for a build that was not saved
function _stoBIn(k,v){const B=S._stoSheet&&S._stoSheet.b;if(!B)return;if(k==='note')B.note=String(v??'');else B.ck[k]=!!v;}
function _stoBPhDel(i){const P=S._stoSheet,B=P&&P.b;if(!B)return;B.ph.splice(i,1);_stoSheetDraw();}
function _stoBPhAdd(cam){
  const P=S._stoSheet,B=P&&P.b,o=P&&_stoOrder(P.id);if(!B||B.up||B.ph.length>=3||!o)return;
  const inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.multiple=!cam;if(cam)inp.setAttribute('capture','environment');
  inp.onchange=async()=>{
    const fs=[...(inp.files||[])].slice(0,3-B.ph.length);if(!fs.length||S._stoSheet!==P||P.b!==B)return;
    B.up=fs.length;_stoSheetDraw();
    for(const f of fs){try{const u=await _catUploadImage(f,B.dir,STO_BUILD_IMG);if(S._stoSheet===P&&P.b===B&&B.ph.length<3){B.ph.push(u);B.added.push(u);}else _catStorageRemove([u]);}catch(e){_catUploadToast(e);}}
    B.up=0;if(S._stoSheet===P)_stoSheetDraw();
  };
  inp.click();
}
async function _stoBGo(ready){
  const P=S._stoSheet,B=P&&P.b,o=P&&_stoOrder(P.id);if(!B||!o||P.busy||B.up)return;
  if(_roNow()){_roRefusal();return;}
  P.busy=true;P.err='';_stoSheetDraw();
  let r;try{r=await sb.rpc('staff_store_after_build',{p_order:o.id,p_photos:B.ph,p_checks:STO_BCK.reduce((m,[k])=>(m[k]=!!B.ck[k],m),{}),p_note:B.note.trim()||null});}catch(e){r={error:e};}
  P.busy=false;
  if(r.error){P.err=_stoSay(r.error);_stoSheetDraw();return;}
  _stoAfPut(o.id,r.data);P.b=null;P.mode='';
  // the photos taken off the build (saved before, or added and removed in this form) leave the storage too: /media is served by address
  {const keep=new Set(B.ph),dead=[...new Set([...(B.orig||[]),...B.added])].filter(u=>!keep.has(u));if(dead.length)_catStorageRemove(dead);}
  haptic();logAction(_lgw(()=>`${t('stoBuildH')} ${_stoNo(o)}`),{k:'store',e:'store_order',id:o.id});
  if(ready)return _stoSet('ready');
  toast(t('stoBuildSaved'));_stoSheetDraw();
}
async function _stoBClear(){
  const P=S._stoSheet,o=P&&_stoOrder(P.id);if(!o||P.busy)return;
  if(_roNow()){_roRefusal();return;}
  P.busy=true;_stoSheetDraw();
  const old=[...new Set([...((((_stoAf(o.id)||{}).build||{}).photos)||[]),...((P.b&&P.b.orig)||[])])].filter(u=>typeof u==='string'&&u); // the removed build's saved photos
  let r;try{r=await sb.rpc('staff_store_after_build_clear',{p_order:o.id});}catch(e){r={error:e};}
  P.busy=false;
  if(r.error){P.err=_stoSay(r.error);_stoSheetDraw();return;}
  _stoAfPut(o.id,r.data);_stoBDrop(P);P.mode='';if(old.length)_catStorageRemove(old);
  logAction(_lgw(()=>`${t('stoBuildClear')} ${_stoNo(o)}`),{k:'store',e:'store_order',id:o.id});
  _stoSheetDraw();
}

// ── Warranty claims (N31): the open and in-progress ones, oldest first; In progress, Resolved or Not covered with a reply ──
function _stoClPill(s){return`${_pill(_stTone('sto-p-cl-'+esc(s)),esc(t(STO_CL[s]||'stoClOpen')),'sto-pill sto-p-cl-'+esc(s))}`;}
function _stoClHtml(){
  const A=_stoA();
  if(A.gone)return _emptyState(esc(t('stoNoDb')));
  if(!A.cl)return A.err?_loadErr(esc(t('errConnection')),_on('_stoAqLoad',true)):skeletonList();
  if(!A.cl.length)return _emptyState(esc(t('stoClNone')));
  return`<div class="sto-list">${A.cl.map(c=>`<button type="button" class="sto-row sto-st-${c.state==='open'?'paid':'x'}" data-on-click="${_on('_stoClOpen',c.id,c.order_id)}">
    <span class="sto-r-no"><b><bdi dir="ltr">MM-${esc(String(c.no))}</bdi></b><span class="sto-muted">${esc(_stoWhen(c.created_at))}</span></span>
    <span class="sto-r-who"><b>${esc(c.name||'')}</b><span class="sto-muted">${esc([c.item,c.variant].filter(Boolean).join(' · '))}</span></span>
    <span class="sto-r-what sto-cl-b" dir="auto">${esc(c.body||'')}</span>
    <span class="sto-r-amt">${(c.photos||[]).length?`${_artIcon('camera',14)} ${c.photos.length}`:''}</span>${_stoClPill(c.state)}</button>`).join('')}</div>`;
}
function _stoClOpen(id,oid){
  const c=(_stoA().cl||[]).find(x=>x.id===id)||((_stoAf(oid)||{}).claims||[]).find(x=>x.id===id);if(!c)return;
  const o=_stoOrder(oid);
  _stoDlgOpen({k:'claim',c:{...c,order_id:c.order_id||oid,no:c.no||(o&&o.no),name:c.name||(o&&o.name)},reply:c.reply||'',note:c.staff_note||''},'sto-cl-reply');
}
function _stoClBody(D){
  const c=D.c,ed=_stoCan(),bt=(st,l,cls)=>`<button type="button" class="${cls}" data-on-click="${_on('_stoClGo',st)}"${D.busy?' disabled aria-busy="true"':''}>${esc(t(l))}</button>`;
  return{t:t('stoClTitle').replace('{0}','MM-'+(c.no||'')),body:`<div class="sto-sh-top"><b>${esc([c.item,c.variant].filter(Boolean).join(' · '))}</b> ${_stoClPill(c.state)} <span class="sto-muted">${esc(_stoWhen(c.created_at))}</span></div>
    ${c.name?`<div>${esc(c.name)}</div>`:''}<div dir="auto" class="sto-pre">${esc(c.body||'')}</div>${_stoPics(c.photos)}
    <div class="form-group"><label for="sto-cl-reply">${esc(t('stoClReply'))}</label><textarea id="sto-cl-reply" rows="2" maxlength="300"${ed?'':' disabled'} data-on-input="${_on('_stoDlgIn','reply',_P('value'))}">${esc(D.reply)}</textarea></div>
    <div class="form-group"><label for="sto-cl-note">${esc(t('stoStaffNote'))}</label><textarea id="sto-cl-note" rows="2" maxlength="500"${ed?'':' disabled'} data-on-input="${_on('_stoDlgIn','note',_P('value'))}">${esc(D.note)}</textarea></div>
    ${c.order_id&&!S._stoSheet?`<button type="button" class="btn-secondary btn-sm sto-note-save" data-on-click="${_on(['_stoDlgClose'],['_payGoOrder',c.order_id])}">${esc(t('stoOpenOrder'))}</button>`:''}`,
    acts:ed?bt('refused','stoClRefused','btn-red')+(c.state==='open'?bt('in_progress','stoClInProg','btn-secondary'):'')+bt('resolved','stoClResolved','btn-primary'):''};
}
async function _stoClGo(st){
  const D=S._stoDlg;if(!D||D.k!=='claim'||D.busy)return;
  if(_roNow()){_roRefusal();return;}
  const c=D.c,reply=D.reply.trim(),note=D.note.trim();
  if(st==='refused'&&!reply)return _stoDlgErr('stoClReplyNeed','sto-cl-reply');
  D.busy=true;D.err='';_stoDlgDraw();
  let r;try{r=await sb.rpc('staff_store_after_claim_set',{p_id:c.id,p_state:st,p_reply:reply||null,p_note:note||null});}catch(e){r={error:e};}
  D.busy=false;
  if(r.error){D.err=_stoSay(r.error);_stoDlgDraw();return;}
  if(c.order_id)_stoAfPut(c.order_id,r.data);
  const A=_stoA();if(A.cl)A.cl=st==='in_progress'?A.cl.map(x=>x.id===c.id?{...x,state:st}:x):A.cl.filter(x=>x.id!==c.id);
  haptic();toast(t('stoClDone').replace('{0}','MM-'+(c.no||'')).replace('{1}',t(STO_CL[st])));
  logAction(_lgw(()=>`${t('stoClaims')} MM-${c.no||''}: ${t(STO_CL[st])}${reply?' · '+reply:''}`),{k:'store',e:'store_order',id:c.order_id});
  _stoDlgClose();_stoRepaint();
}

// ── Quotes (N23): staff_store_quotes / staff_store_quote_save / staff_store_quote_void; the link is the website's ──
function _stoQtPill(s){return`${_pill(_stTone('sto-p-q-'+esc(s)),esc(t(STO_QS[s]||'stoQtOpen')),'sto-pill sto-p-q-'+esc(s))}`;}
function _stoQtLink(q){return PAY_WEB+'/store/q/'+encodeURIComponent(q.token||'');}
function _stoQtWa(q){
  const first=String(q.name||'').trim().split(/\s+/)[0]||'';
  const msg=STO_QT_WA[q.lang==='ar'?'ar':'en'].replace('{0}',first?' '+first:'').replace('{1}','Q-'+q.no).replace('{2}',_stoQtLink(q));
  return'https://wa.me/'+String(q.phone||'').replace(/\D/g,'')+'?text='+encodeURIComponent(msg);
}
function _stoQtGet(id){return(_stoL('quotes').rows||[]).find(x=>x.id===id)||null;}
function _stoQtRows(){
  const L=_stoLRows('quotes',q=>['Q-'+q.no,q.no,q.name,q.phone,q.order_no?'MM-'+q.order_no:'',(q.items||[]).map(i=>[i.name_en,i.name_ar].join(' ')).join(' ')].join(' '));
  if(!L.length)return _emptyState(esc(t('stoQtNone')),_stoEmptyAct('_stoQeOpen','stoQeNew'));
  return`<div class="sto-list">${L.map(q=>`<button type="button" class="sto-row sto-st-${q.state==='open'?'ready':esc(q.state)}" data-on-click="${_on('_stoQtOpen',q.id)}">
    <span class="sto-r-no"><b><bdi dir="ltr">Q-${esc(String(q.no))}</bdi></b><span class="sto-muted">${esc(_stoWhen(q.created_at))}</span></span>
    <span class="sto-r-who"><b>${esc(q.name||'—')}</b><span class="sto-muted"><bdi dir="ltr">${esc(q.phone?fmtPhone('+'+q.phone):'')}</bdi></span></span>
    <span class="sto-r-what">${esc(_tn('stoItemsN',(q.items||[]).reduce((n,i)=>n+(Number(i.qty)||0),0)))}<span class="sto-muted">${q.state==='used'&&q.order_no?`<bdi dir="ltr">MM-${esc(String(q.order_no))}</bdi>`:esc(q.state==='open'?t('stoQtUntil').replace('{0}',_stoWhen(q.expires_at)):q.fulfil?t(STO_F[q.fulfil]||'stoFPickup'):'')}</span></span>
    <span class="sto-r-amt">${_money(q.subtotal)}</span>${_stoQtPill(q.state)}</button>`).join('')}</div>`;
}
function _stoQtOpen(id){const q=_stoQtGet(id);if(q)_stoDlgOpen({k:'quote',q,done:1});}
function _stoQtBody(D){
  const q=D.q,open=q.state==='open',ed=_stoCan();
  const items=(q.items||[]).map(i=>`<div class="sto-it"><div class="sto-it-n"><b>${esc(S.lang==='ar'&&i.name_ar?i.name_ar:i.name_en||'')}</b>${i.label?`<span class="sto-muted">${esc(i.label)}</span>`:''}${open&&(i.live===false||Number(i.stock)<Number(i.qty))?`<span class="sto-err">${esc(t('stoQtGone'))}</span>`:''}</div><div class="sto-it-q"><bdi dir="ltr">${Number(i.qty)||0} × ${_money(i.unit,_NOISO)}</bdi></div></div>`).join('');
  const way=q.fulfil?t(STO_F[q.fulfil]||'stoFPickup')+(q.slot&&q.slot.day?' · '+_stoSlotTxt(q.slot):q.handover&&q.handover.day?' · '+_stoHoTxt(q.handover):''):'';
  return{t:t('stoQtTitle').replace('{0}','Q-'+q.no),body:`<div class="sto-sh-top">${_stoQtPill(q.state)} <span class="sto-muted">${esc(_stoWhen(q.created_at))}${q.created_by?' · '+esc(q.created_by):''}</span></div>
    ${items}${_stoKv(t('stoSubtotal'),_money(q.subtotal))}${way?_stoKv(t('stoQtWay'),esc(way)):''}
    ${q.name||q.phone?_stoKv(t('stoContact'),`${esc(q.name||'')} <bdi dir="ltr">${esc(q.phone?fmtPhone('+'+q.phone):'')}</bdi>`):''}
    ${q.staff_note?`<div class="sto-muted" dir="auto">${esc(q.staff_note)}</div>`:''}${open?_stoKv(t('stoQtValid'),esc(_stoWhen(q.expires_at))):''}
    ${q.order_no?_stoKv(t('stoQtOrder'),`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on(['_stoDlgClose'],['_payGoOrder',q.order_id])}"><bdi dir="ltr">MM-${esc(String(q.order_no))}</bdi></button>`):''}
    ${open?`<input type="text" class="sto-q-link" readonly dir="ltr" aria-label="${esc(t('stoQtLinkL'))}" value="${esc(_stoQtLink(q))}">
    <div class="sto-bulk-row"><button type="button" class="btn-secondary btn-sm" data-on-click="${_on('_stoQtCopy',q.id)}">${_artIcon('copy',14)} ${esc(t('stoQtCopy'))}</button><a class="btn-secondary btn-sm sto-link" href="${esc(_stoQtWa(q))}" target="_blank" rel="noopener noreferrer" data-on-click="${_on('_stoQtWaLog',q.id)}">${_artIcon('whatsapp',14)} WhatsApp</a></div>`:''}`,
    acts:open&&ed?`<button type="button" class="btn-red" data-on-click="${_on('_stoQtVoid')}"${D.busy?' disabled':''}>${esc(t('stoQtWithdraw'))}</button><button type="button" class="btn-primary" data-on-click="${_on('_stoQeOpen',q.id)}"${D.busy?' disabled':''}>${esc(t('editBtn'))}</button>`:''};
}
async function _stoQtCopy(id){
  const q=_stoQtGet(id)||(S._stoDlg&&S._stoDlg.q);if(!q)return;const u=_stoQtLink(q);
  try{await navigator.clipboard.writeText(u);toast(t('stoQtCopied'));}catch(_){toast(u,'info');}
  logAction(_lgw(()=>`${t('stoQtCopy')} Q-${q.no}`),{k:'store',e:'store_quote',id:q.id});
}
function _stoQtWaLog(id){const q=_stoQtGet(id);if(q)logAction(`WhatsApp Q-${q.no}`,{k:'store',e:'store_quote',id});}
function _stoQtVoid(){
  const D=S._stoDlg;if(!D||D.k!=='quote'||D.busy)return;
  if(_roNow()){_roRefusal();return;}
  const q=D.q;
  confirmDialog({title:t('stoQtVoidQ').replace('{0}','Q-'+q.no),body:esc(t('stoQtVoidBody')),confirmLabel:esc(t('stoQtWithdraw')),confirmClass:'btn-red',cancelLabel:t('stoBack'),onConfirm:async()=>{
    let r;try{r=await sb.rpc('staff_store_quote_void',{p_id:q.id});}catch(e){r={error:e};}
    if(r.error){toast(_stoSay(r.error),'error');_stoLLoad('quotes',true);return;}
    _stoLPut('quotes',r.data&&r.data.id?r.data:{id:q.id,status:'void',state:'void'});
    logAction(_lgw(()=>`${t('stoQtWithdraw')} Q-${q.no}`),{k:'store',e:'store_quote',id:q.id});
    if(S._stoDlg===D)_stoDlgClose();renderStore();
  }});
}
// The editor: products and their size or colour, the add-ons they go with, the way (a Jeddah slot or a handover time), the
// customer, a note, the message's language and the days the link is good for (store.quoteDays)
function _stoQeOpen(id){
  if(!_stoCan()){if(_roNow())_roRefusal();return;}
  const q=id?_stoQtGet(id):null;if(id&&(!q||q.state!=='open'))return;
  const dd=_stoKey('store.quoteDays'),days=Number.isInteger(dd)&&dd>=1&&dd<=30?dd:7,
    left=q&&Date.parse(q.expires_at)>Date.now()?String(Math.min(30,Math.max(1,Math.ceil((Date.parse(q.expires_at)-Date.now())/864e5)))):'';
  S._stoDlg=null;
  _stoDlgOpen({k:'qe',id:q?q.id:null,no:q?q.no:null,lines:q?(q.items||[]).map(i=>({p:i.product_id,v:i.variant,qty:String(i.qty||1)})):[],way:(q&&q.fulfil)||'',
    sday:(q&&q.slot&&q.slot.day)||'',stime:(q&&q.slot&&q.slot.time)||'',hday:(q&&q.handover&&q.handover.day)||'',hat:(q&&q.handover&&q.handover.at)||'',
    name:(q&&q.name)||'',phone:q&&q.phone?'+'+q.phone:'',note:(q&&q.staff_note)||'',lang:q&&q.lang==='ar'||!q&&S.lang==='ar'?'ar':'en',
    // an edit opens on the days the quote has left, not the default again; left as they are, the quote keeps its own end
    days:left||String(days),days0:left});
  _stoProdLoad();_stoKeysLoad();_stoHoLoad();
}
async function _stoHoLoad(){
  const O=_sto();if(!sb||O.hoBusy||(O.hoAt&&Date.now()-O.hoAt<6e4))return;
  O.hoBusy=true;O.hoAt=Date.now();
  let r;try{r=await sb.rpc('store_handover_slots',{p_day:null});}catch(e){r={error:e};}
  O.hoBusy=false;O.ho=!r.error&&r.data&&typeof r.data==='object'&&r.data.on===true&&Array.isArray(r.data.days)?r.data:null;
  if(S._stoDlg&&S._stoDlg.k==='qe')_stoDlgDraw();
}
function _stoQeVars(pid){return _stoVarsOf(pid).filter(v=>v.active);}
function _stoQeBody(D){
  const O=_sto(),have=new Set(D.lines.map(l=>l.p)),inStock=pid=>_stoQeVars(pid).some(v=>Number(v.stock)>0);
  const sellable=p=>p&&p.published&&p.kind!=='gift_card'&&inStock(p.id);
  const line=(l,i)=>{const p=_stoProdById(l.p),V=_stoQeVars(l.p),lost=Array.isArray(O.vars)&&!V.some(v=>v.id===l.v);return`<div class="sto-qe-l"><b>${esc(_stoProdName(p)||'—')}</b>
    ${V.length>1||lost?`<select aria-label="${esc(t('stoQeVar').replace('{0}',i+1))}" data-on-change="${_on('_stoQeL',i,'v',_P('value'))}">${lost?`<option value="" selected disabled>${esc(t('stoQeVarGone'))}</option>`:''}${V.map(v=>`<option value="${esc(v.id)}"${v.id===l.v?' selected':''}${Number(v.stock)>0||v.id===l.v?'':' disabled'}>${esc((_stoVarTxt(v)||_stoProdName(p))+' · '+t('stoStockN').replace('{0}',Number(v.stock)||0))}</option>`).join('')}</select>`:`<span class="sto-muted">${esc(_stoVarTxt(V[0]))}</span>`}
    <input type="text" data-num inputmode="numeric" min="1" max="10" step="1" aria-label="${esc(t('stoQeQty').replace('{0}',i+1))}" value="${esc(l.qty)}" data-on-input="${_on('_stoQeL',i,'qty',_P('value'))}">
    <button type="button" class="btn-sm btn-muted" aria-label="${esc(t('stoRowDel').replace('{0}',i+1))}" data-on-click="${_on('_stoQeDel',i)}">&times;</button></div>`;};
  const adds=[...new Set(D.lines.flatMap(l=>(_stoProdById(l.p)||{}).goes_with||[]))].filter(id=>!have.has(id)).map(_stoProdById).filter(sellable);
  const SL=_stoKey('store.slots'),tm=SL&&SL.on&&Array.isArray(SL.times)?SL.times:[],hd=O.ho?O.ho.days:[],hs=((hd.find(x=>x.day===D.hday)||{}).slots||[]).filter(s=>s.open||s.at===D.hat);
  const sel=(id,k,l,opts,redraw)=>`<div class="form-group"><label for="${id}">${esc(t(l))}</label><select id="${id}" data-on-change="${_on(redraw?'_stoQeIn':'_stoDlgIn',k,_P('value'))}">${opts.map(([v,w])=>`<option value="${esc(v)}"${D[k]===v?' selected':''}>${esc(w)}</option>`).join('')}</select></div>`;
  const inp=(id,k,l,o)=>`<div class="form-group"><label for="${id}">${esc(t(l))}</label><input id="${id}" ${o} value="${esc(D[k])}" data-on-input="${_on('_stoDlgIn',k,_P('value'))}"></div>`;
  return{t:D.id?t('stoQeEdit').replace('{0}','Q-'+D.no):t('stoQeNew'),body:`<div class="sto-qe-ls">${D.lines.map(line).join('')||`<div class="sto-muted">${esc(t('stoQeNone'))}</div>`}</div>
    ${D.lines.length<20?`<select aria-label="${esc(t('stoQeAdd'))}" data-on-change="${_on('_stoQeAdd',_P('value'))}"><option value="">${esc(t('stoQeAdd'))}</option>${(O.prods||[]).filter(p=>!have.has(p.id)&&sellable(p)).map(p=>`<option value="${esc(p.id)}">${esc(_stoProdName(p))}</option>`).join('')}</select>`:''}
    ${adds.length?`<div class="sto-chips" role="group" aria-label="${esc(t('stoQeAddOns'))}">${adds.map(p=>`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on('_stoQeAdd',p.id)}">+ ${esc(_stoProdName(p))}</button>`).join('')}</div>`:''}
    <div class="sto-grid2">${sel('sto-qe-way','way','stoQtWay',[['',t('stoQeWayNone')],['pickup',t('stoFPickup')],['jeddah',t('stoFJeddah')],['ksa',t('stoFKsa')]],1)}${inp('sto-qe-days','days','stoQeDays','type="text" data-num inputmode="numeric" min="1" max="30" step="1"')}</div>
    ${D.way==='jeddah'&&tm.length?`<div class="sto-grid2">${inp('sto-qe-sday','sday','stoQeDay','type="date" dir="ltr"')}${sel('sto-qe-stime','stime','stoQeTime',[['','—'],...tm.map(x=>[String(x.id||''),x.from+'–'+x.to])])}</div>`:''}
    ${D.way==='pickup'&&hd.length?`<div class="sto-grid2">${sel('sto-qe-hday','hday','stoQeHoDay',[['',t('stoQeAny')],...hd.map(x=>[x.day,_stoDayTxt(x.day)])],1)}${D.hday?sel('sto-qe-hat','hat','stoQeTime',[['',t('stoQeAny')],...hs.map(s=>[s.at,s.at+'–'+s.to])]):''}</div>`:''}
    <div class="sto-grid2">${inp('sto-qe-name','name','stoQeName','type="text" maxlength="60" autocomplete="off"')}${inp('sto-qe-phone','phone','stoQePhone','type="tel" dir="ltr" maxlength="20" autocomplete="off" placeholder="+9665"')}</div>
    <div class="sto-grid2">${sel('sto-qe-lang','lang','stoQeLang',[['en','English'],['ar','العربية']])}${inp('sto-qe-note','note','stoStaffNote','type="text" maxlength="300" autocomplete="off"')}</div>`,
    acts:`<button type="button" class="btn-primary" data-on-click="${_on('_stoQeSave')}"${D.busy?' disabled aria-busy="true"':''}>${esc(t('saveBtn'))}</button>`};
}
function _stoQeIn(k,v){const D=S._stoDlg;if(!D)return;D[k]=String(v??'');if(k==='hday')D.hat='';_stoDlgDraw();}
function _stoQeL(i,k,v){const D=S._stoDlg,l=D&&D.lines[i];if(l)l[k]=String(v??'');}
function _stoQeDel(i){const D=S._stoDlg;if(!D)return;D.lines.splice(i,1);_stoDlgDraw();}
function _stoQeAdd(pid){
  const D=S._stoDlg;if(!D||!pid||D.lines.length>=20||D.lines.some(l=>l.p===pid))return;
  const v=_stoQeVars(pid).find(x=>Number(x.stock)>0);if(!v)return;
  D.lines.push({p:pid,v:v.id,qty:'1'});_stoDlgDraw();
}
async function _stoQeSave(){
  const D=S._stoDlg;if(!D||D.k!=='qe'||D.busy)return;
  if(_roNow()){_roRefusal();return;}
  if(!D.lines.length)return _stoDlgErr('stoErrQItems');
  const items=[];
  // a line whose variant went off sale since shows "No longer on sale": refused here until another is picked, not sent as it was
  if(Array.isArray(_sto().vars)&&D.lines.some(l=>!_stoQeVars(l.p).some(v=>v.id===l.v)))return _stoDlgErr('stoErrQItems');
  for(const l of D.lines){const n=Number(l.qty);if(!l.v||!(Number.isInteger(n)&&n>=1&&n<=10))return _stoDlgErr('stoErrQQty');items.push({variant:l.v,qty:n});}
  const nm=D.name.replace(/\s+/g,' ').trim(),ph=D.phone.trim(),days=Number(D.days);
  if(nm&&(nm.length<2||!/^[\p{L}\s]+$/u.test(nm)))return _stoDlgErr('stoErrQName','sto-qe-name');
  const e=ph?_staffPhoneE164(ph).replace(/\D/g,''):'';
  if(ph&&!/^9665\d{8}$/.test(e))return _stoDlgErr('stoErrQPhone','sto-qe-phone');
  if(!(Number.isInteger(days)&&days>=1&&days<=30)){D.err=t('paySetRange').replace('{0}',t('stoQeDays')).replace('{1}',1).replace('{2}',30);_stoDlgDraw();return;}
  const q={items,fulfil:D.way||null,name:nm||null,phone:e||null,staff_note:D.note.trim().slice(0,300)||null,lang:D.lang==='ar'?'ar':'en',days};
  if(D.id)q.id=D.id;
  if(D.id&&D.days0&&D.days.trim()===D.days0)q.keep_end=true; // staff_store_quote_save since 20261225200300; before it, the days beside it count from now
  if(D.way==='jeddah'&&D.sday&&D.stime)q.slot={day:D.sday,time:D.stime};
  if(D.way==='pickup'&&D.hday&&D.hat)q.handover={day:D.hday,at:D.hat};
  D.busy=true;D.err='';_stoDlgDraw();
  let r;try{r=await sb.rpc('staff_store_quote_save',{p_quote:q});}catch(x){r={error:x};}
  D.busy=false;
  const n=!r.error&&r.data&&r.data.id?r.data:null;
  if(!n){D.err=r.error?_stoSay(r.error):t('errConnection');_stoDlgDraw();if(r.error&&/^STORE_QUOTE_ITEMS/.test(String(r.error.message||'')))_stoProdLoad(true);return;}
  _stoLPut('quotes',n);
  haptic();logAction(_lgw(()=>`${t(D.id?'stoQeEditLog':'stoQeNewLog')} Q-${n.no}`),{k:'store',e:'store_quote',id:n.id,amt:Number(n.subtotal)||undefined});
  S._stoDlg=null;_stoDlgOpen({k:'quote',q:n,done:1});renderStore();
}

// ── N04: an order's status pushed to the customer who turned it on, through the booking app's push sender, which sends a
// store order's notification to the website's own page (functions/api/push-send.js, store: true) ──
async function _stoPush(id,kind){
  if(_stoKey('store.push.on')!==true||!STO_PUSH[kind])return;
  // read again: the customer may have turned it on since the sheet was opened
  let af;try{const r=await sb.rpc('staff_store_after_order',{p_order:id});if(r.error)return;_stoAfPut(id,r.data);af=_stoAf(id);}catch(_){return;}
  const to=af.push_to,o=_stoOrder(id);if(!to||!to.customer_id||!to.url)return;
  const ar=/[؀-ۿ]/.test(String((o&&o.name)||'')),w=STO_PUSH[kind],no=String((o&&o.no)||(to.url.match(/order\/(\d+)/)||[])[1]||'');
  let tok='';try{const s=await sb.auth.getSession();tok=(s&&s.data&&s.data.session&&s.data.session.access_token)||'';}catch(_){}
  if(!tok)return;
  let d=null;try{const res=await fetch('/api/push-send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({store:true,staffToken:tok,customerId:to.customer_id,title:w[ar?2:0],message:w[ar?3:1].replace('{0}',no),url:to.url,tag:'order-'+no,lang:ar?'ar':'en'})});d=await res.json().catch(()=>null);}catch(_){}
  if(d&&d.ok&&d.sent>0)logAction(_lgw(()=>`${t('stoPushLog')} MM-${no}: ${w[0]}`),{k:'store',e:'store_order',id});
  else if(!d||(d.ok===false&&!d.skipped))toast(t('stoPushFail').replace('{0}','MM-'+no),'info');
}

// A store order's pickup pass scanned at the desk (the website's Wallet pass: MMO-<no>-<first 6 of its track key>): its
// sheet, once the key agrees with the order's; anything else is not ours
async function _stoScanOpen(no,k6){
  if(S._storeReady!==true||!_deskTabOk('store')){toast(t('stoScanNone'),'error');return;}
  let r;try{r=await sb.from('store_orders').select('id,track_key').eq('no',Number(no)).limit(1);}catch(e){r={error:e};}
  if(r.error){toast(t('errConnection'),'error');return;}
  const o=Array.isArray(r.data)?r.data[0]:null;
  if(!o||String(o.track_key||'').slice(0,6).toLowerCase()!==k6){toast(t('stoScanNone'),'error');return;}
  _payGoOrder(o.id);
}
// ── Products: copies for phones (w320) and wide screens (w1600) of the photos uploaded before the website asked for them ──
async function _stoImgFill(){
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  if(_roNow()){_roRefusal();return;}
  const O=_sto();if(O.fill)return;
  const urls=[...new Set((O.prods||[]).flatMap(p=>p.images||[]))].filter(u=>/^\/media\/store\/[^?#]+\.(jpe?g|png|webp)$/i.test(u));
  O.fill=1;renderStore();let n=0,bad=0;
  for(const u of urls){
    const path=u.slice(7),base=path.replace(/\.[a-z]+$/i,''),cut=base.lastIndexOf('/'),dir=base.slice(0,cut),nm=base.slice(cut+1);
    try{
      const l=await sb.storage.from('site').list(dir,{search:nm});if(l.error)throw l.error;
      const have=new Set((l.data||[]).map(x=>x.name)),want=[1600,320].filter(w=>!have.has(nm+'.w'+w+'.webp'));if(!want.length)continue;
      const d=await sb.storage.from('site').download(path);if(d.error||!d.data)throw d.error||new Error('download');
      await _catUploadImage(new File([d.data],nm,{type:d.data.type||'image/jpeg'}),dir,{base,w:want});n++;
    }catch(e){bad++;}
  }
  O.fill=0;renderStore();
  toast(t(bad?'stoFillSome':'stoFillDone').replace('{0}',n).replace('{1}',bad),bad?'error':'info');
  logAction(_lgw(()=>`${t('stoFillBtn')}: ${n}`),{k:'store',e:'store_product',id:'images'});
}
// N25: the fleet bike a certified pre-owned product was (store_products.fleet_bike_id, once the column exists)
function _stoFleetCol(){return(_sto().prods||[]).some(p=>p&&'fleet_bike_id' in p);}
function _stoFleetOpts(f){
  const B=(getBikes()||[]).slice().sort((a,b)=>String(a.bike_number||a.name||a.id).localeCompare(String(b.bike_number||b.name||b.id),undefined,{numeric:true}));
  const o=[['',t('stoFleetNone')],...B.map(b=>[String(b.id),[b.bike_number?'#'+b.bike_number:'',b.name,[b.brand,b.model].filter(Boolean).join(' '),b.size].filter(Boolean).join(' · ')||String(b.id)])];
  if(f.fleet&&!o.some(x=>x[0]===f.fleet))o.push([f.fleet,f.fleet]);
  return o;
}
// ── SPM-S2: the store's product management (2026-11-19, rentals migration 20261119400100; SPM CONTRACT.md 2, 5-8) ───────
// The user, 2026-11-19: "how can we add products to the store? make sure to implement everything needed in details in the staff
// page and allow customizability as much as possible", from the live staff app (the catalogue only on production; the
// staging website shows what is published or marked Preview within the hour). Here: the product editor's new fields
// (Preview, publish and unpublish times, badge, search-engine words, max per order, pre-order, size and weight, tags,
// collections, low-stock level, and the staff-only cost, supplier, supplier SKU and note with the margin; a variant's barcode
// and cost), the category's template, the products list's search (name, slug, SKU or barcode; a scanner gun types and
// presses Enter), filters, sort, state chips, manual order and row menu (Edit, Duplicate, Preview on staging, History), the
// wider bulk edit (staff_store_bulk), CSV export and import (dry run first, all or nothing), stock adjust / count / receive
// and their history, suppliers, and the camera's barcode reader where the browser has BarcodeDetector. The view registry
// (S1) calls _stoMovesHtml/_stoMovesLoad, _stoSupHtml/_stoSupLoad and the head buttons _stoImportOpen, _stoExportOpen,
// _stoReceiveOpen, _stoSupOpen by name. Every new column is written only where the database has it (_spsPlus): a database
// before the migration keeps the editor as it was.
function _spsX(){return S._sps||(S._sps={plus:null,sup:null,priv:null,vcost:null,citems:null,at:0,busy:false,q:'',f:{cat:'',coll:'',st:'',stock:'',sup:'',tag:'',badge:''},sort:'manual',reorder:false,sortQ:null,sortRun:false,
  mv:{rows:null,err:false,gone:false,busy:false,at:0,prod:'',reason:'',per:'30',from:'',to:''},mvd:null,supQ:''});}
// The new columns are there: a product row carries them, or the staff-only tables answered.
function _spsPlus(){const X=_spsX();return X.plus===true||(_sto().prods||[]).some(p=>p&&'preview' in p);}
function _spsSay(e){
  const m=String((e&&e.message)||''),rl=/^STORE_RECEIVE: *(\d+)/.exec(m);if(rl)return t('spsErrRcvLine').replace('{0}',rl[1]); // the delivery's line that is not one
  const k=Object.keys(SPS_ERR).find(c=>m.indexOf(c)===0);
  return k?t(SPS_ERR[k]):_rpcAbsent(e)||_stoMissing(e)?t('stoNoDb'):_stoSay(e);
}
const SPS_ERR={STORE_SLUG:'stoErrSlugTaken',STORE_GONE:'stoErrGone',STORE_STOCK:'stoErrStock',STORE_REASON:'spsErrReason',STORE_BULK:'spsErrBulk',STORE_SCHEDULE:'spsErrSched',STORE_CAT_LEVEL:'spsErrCatLevel',
  STORE_RECEIVE:'spsErrRcv',STORE_SUPPLIER:'spsErrSupGone',STORE_SORT:'spsErrSort',STORE_NAME:'stoErrName',STORE_IMPORT:'spsImpMany',STORE_MAX_QTY:'spsErrMaxQty',ADMIN_ONLY:'adminOnlyMsg',STAFF_ONLY:'adminOnlyMsg'};
// Everything staff-only beside the products: the suppliers, each product's private row, the variants' costs, and which
// manual collection holds which product. A database without them (before the migration) answers PGRST205: no new fields.
// Each table is read whole, a page of 1000 at a time (_pagedAll: the API answers at most 1000 rows a request, and a
// private row cut off read as "none"). A forced read asked for while one runs is made after it (the editor's read as it
// opens), and an open editor takes what arrives (_spsPeFill: only the fields not changed in it).
async function _stoSupLoad(force){return _spsLoad(force);}
async function _spsLoad(force){
  const X=_spsX();if(!sb)return;
  if(X.busy){if(force)X.again=true;return X.lp;}
  if(!force&&X.at&&Date.now()-X.at<6e4)return;
  X.busy=true;X.at=Date.now();
  const q=(tb,c,...o)=>_pagedAll(()=>o.reduce((x,k)=>x.order(k),sb.from(tb).select(c||'*')));
  X.lp=(async()=>{
    let r;try{r=await Promise.all([q('store_suppliers','*','name','id'),q('store_product_private','*','product_id'),q('store_variant_costs','variant_id,cost','variant_id'),q('store_collection_items','collection,product_id,sort','collection','product_id')]);}catch(e){r=[0,1,2,3].map(()=>({error:e}));}
    X.busy=false;
    const[a,b,c,d]=r;
    if(a.error){if(_stoMissing(a.error))X.plus=false;}else{X.plus=true;X.sup=a.data||[];}
    if(!b.error){X.priv=new Map((b.data||[]).map(x=>[x.product_id,x]));
      // the reorder point's column: in a row read, else asked once (a database before 20261201110000 has none: no field, no chip)
      if((b.data||[]).some(x=>x&&'reorder_at' in x))X.roOk=true;
      else if(X.roOk==null&&isAdmin()){try{const c=await sb.from('store_product_private').select('reorder_at').limit(1);X.roOk=!c.error;}catch(_){X.roOk=false;}}}
    if(!c.error)X.vcost=new Map((c.data||[]).map(x=>[x.variant_id,Number(x.cost)]));
    if(!d.error)X.citems=d.data||[];
    const P=S._stoPe;if(P&&X.priv&&!b.error)_spsPeFill(P);
    _stoRepaint();if(S._stoPe)_stoPeDraw();if(S._spsD)_spsDlgDraw();
    if(X.again){X.again=false;await _spsLoad(true);}
  })();
  return X.lp;
}
// ── Categories and collections: S1's (_stoCats, _stoCatLabel, _stoColls), or the six built-in categories meanwhile ──
function _spsCats(){
  const L=typeof _stoCats==='function'?_stoCats():null;
  return Array.isArray(L)&&L.length?L:STO_CATS.map((slug,i)=>({slug,parent:null,name_en:t(STO_CAT[slug]),sort:(i+1)*10,template:{}}));
}
function _spsCatLbl(slug){if(typeof _stoCatLabel==='function'){const l=_stoCatLabel(slug);if(l)return l;}return STO_CAT[slug]?t(STO_CAT[slug]):String(slug||'');}
// A category's top level (a sub-category's parent, else itself): what 'bikes' rules ask, as the database's _store_cat_root
function _spsCatRoot(slug){const c=_spsCats().find(x=>x&&x.slug===slug);return(c&&c.parent)||String(slug||'');}
function _spsCatParent(slug){const c=_spsCats().find(x=>x.slug===slug);return c&&c.parent||'';}
// Parents in their order, each followed by its sub-categories
function _spsCatList(){
  const L=_spsCats(),srt=(a,b)=>(Number(a.sort)||0)-(Number(b.sort)||0)||String(a.slug).localeCompare(String(b.slug));
  const top=L.filter(c=>!c.parent||!L.some(x=>x.slug===c.parent)).sort(srt);
  return top.flatMap(c=>[c,...L.filter(x=>x.parent===c.slug).sort(srt)]);
}
function _spsCatOpts(cur,all){
  const L=_spsCatList(),o=L.map(c=>`<option value="${esc(c.slug)}"${cur===c.slug?' selected':''}>${esc(_spsCatLbl(c.slug))}</option>`).join('');
  return(all?`<option value="">${esc(t('filterAll'))}</option>`:'')+o+(cur&&!all&&!L.some(c=>c.slug===cur)?`<option value="${esc(cur)}" selected>${esc(cur)}</option>`:'');
}
function _spsColls(){const L=typeof _stoColls==='function'?_stoColls():null;return Array.isArray(L)?L:[];}
function _spsManColls(){return _spsColls().filter(c=>c&&(c.kind||'manual')==='manual');}
function _spsCollName(c){return c?(S.lang==='ar'&&c.name_ar?c.name_ar:c.name_en)||c.slug:'';}
function _spsTplOf(slug){
  const L=_spsCats(),c=L.find(x=>x.slug===slug),ok=T=>T&&typeof T==='object'&&!Array.isArray(T)&&Object.keys(T).length?T:null;
  return c?ok(c.template)||ok((L.find(x=>x.slug===c.parent)||{}).template):null;
}
// A category's template in the editor: its specification names (values to fill in), key-spec and box icons, warranty and
// shipping. A new product takes it as its category is chosen (the rows the last category's template left empty go); Apply
// template on a saved one adds only what is missing.
function _spsTplApply(P,mode){
  const T=_spsTplOf(P.f.category),s=v=>String(v||'').trim();let n=0;
  if(mode==='auto'){
    P.specs=P.specs.filter(x=>!(x.tpl&&!s(x.ev)&&!s(x.av)));
    P.keys=P.keys.filter(x=>!(x.tpl&&!s(x.en)&&!s(x.ar)));P.box=P.box.filter(x=>!(x.tpl&&!s(x.en)&&!s(x.ar)));
    if(P.tplW!=null&&P.f.warranty===P.tplW)P.f.warranty='';
  }
  if(!T)return 0;
  const have=new Set(P.specs.map(x=>s(x.ek).toLowerCase()));
  for(const r of Array.isArray(T.specs)?T.specs:[]){const en=s(_stoStr(r,'en')),ar=s(_stoStr(r,'ar'));if(!en||have.has(en.toLowerCase())||P.specs.length>=30)continue;P.specs.push({ek:en,ev:'',ak:ar,av:'',tpl:1});have.add(en.toLowerCase());n++;}
  for(const[list,M]of[['keys',STO_KS_IC],['box',STO_BOX_IC]]){
    const h=new Set(P[list].map(x=>x.icon));
    for(const ic of Array.isArray(T[list])?T[list]:[]){if(!M[ic]||h.has(ic)||P[list].length>=STO_LMAX[list])continue;P[list].push({icon:ic,en:'',ar:'',tpl:1});h.add(ic);n++;P.open[list]=true;}
  }
  const w=T.warranty_months;
  if(Number.isInteger(w)&&(P.f.warranty===''||(mode==='auto'&&P.tplW===P.f.warranty))&&P.f.warranty!==String(w)){P.f.warranty=String(w);P.tplW=P.f.warranty;n++;}
  if(typeof T.ship_ksa==='boolean'&&P.f.ship_ksa!==T.ship_ksa){P.f.ship_ksa=T.ship_ksa;n++;}
  return n;
}
function _spsTplGo(){
  const P=S._stoPe;if(!P)return;
  const n=_spsTplApply(P,'merge');_stoPeDraw();
  toast(n?t('spsTplDone').replace('{0}',n):t('spsTplNone'));
}
// ── Times: the editor's date and time are Riyadh's (UTC+3, no daylight saving) ──
function _spsRiy(iso){const ms=Date.parse(iso||'');return isNaN(ms)?{d:'',t:''}:{d:_ksaDay(ms),t:_ksaHm(ms)};}
function _spsIso(d,tm){d=String(d||'').trim();if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;const hm=/^\d{2}:\d{2}$/.test(String(tm||''))?tm:'00:00',ms=Date.parse(d+'T'+hm+':00+03:00');return isNaN(ms)?null:new Date(ms).toISOString();}
function _spsWhenTxt(iso){const r=_spsRiy(iso);return r.d?shortDate(r.d)+' '+r.t:'';}
// ── A product's state: live (published, inside its times), scheduled, ended, preview (staging only), draft ──
function _spsLive(p,now){now=now||Date.now();const a=Date.parse(p.publish_at||''),b=Date.parse(p.unpublish_at||'');return!!p.published&&(isNaN(a)||a<=now)&&(isNaN(b)||b>now);}
function _spsState(p,now){
  now=now||Date.now();
  if(!p.published)return p.preview?'preview':'draft';
  if(Date.parse(p.publish_at||'')>now)return'scheduled';
  if(Date.parse(p.unpublish_at||'')<=now)return'ended';
  return'live';
}
function _spsStIs(p,st,now){return st==='preview'?!!p.preview&&!_spsLive(p,now):st==='draft'?!p.published&&!p.preview:_spsState(p,now)===st;}
function _spsLowAt(p){const v=p&&p.low_stock_at;return Number.isInteger(v)&&v>=0?v:_stoLowAt();}
function _spsStock(p){
  const vs=_stoVarsOf(p.id).filter(v=>v.active),n=vs.reduce((a,v)=>a+(Number(v.stock)||0),0),at=_spsLowAt(p);
  return{n,out:vs.length>0&&n===0,low:vs.some(v=>(Number(v.stock)||0)<=at)};
}
const SPS_BADGE={new:'spsBdNew',best:'spsBdBest',limited:'spsBdLimited',exclusive:'spsBdExclusive',sale:'spsBdSale',custom:'spsBdCustom'};
function _spsBadgeTxt(p){if(!p.badge)return'';if(p.badge==='custom')return(S.lang==='ar'&&p.badge_ar?p.badge_ar:p.badge_en)||t('spsBdCustom');return SPS_BADGE[p.badge]?t(SPS_BADGE[p.badge]):'';}
function _spsChips(p,now){
  now=now||Date.now();const st=_spsState(p,now),k=_spsStock(p),pill=(c,txt)=>`${_pill(_stTone(c),esc(txt),'sto-pill '+c)}`;
  const main={live:pill('sto-p-pub',t('stoPublished')),draft:pill('sto-p-draft',t('stoDraft')),preview:pill('sps-p-prev',t('spsStPreview')),
    scheduled:pill('sps-p-sched',t('spsStFrom').replace('{0}',_spsWhenTxt(p.publish_at))),ended:pill('sto-p-draft',t('spsStEnded'))}[st];
  return(k.out?pill('sps-p-out',t('spsOut')):k.low?pill('sto-p-low',t('stoLowStock')):'')+(p.preorder?pill('sps-p-pre',t('spsPreorder')):'')
    +(p.badge?pill('sps-p-badge',_spsBadgeTxt(p)):'')+(p.preview&&st!=='preview'&&st!=='live'?pill('sps-p-prev',t('spsStPreview')):'')+main;
}
// ── The products list: search, filters, sort, manual order ──
function _spsHay(p){
  const X=_spsX(),pr=X.priv&&X.priv.get(p.id);
  return[p.name_en,p.name_ar,p.slug,p.brand,...(p.tags||[]),pr&&pr.supplier_sku,..._stoVarsOf(p.id).flatMap(v=>[v.sku,v.barcode])].filter(Boolean).join(' ').toLowerCase();
}
function _spsByCode(code){
  const c=String(code||'').trim(),lc=c.toLowerCase();if(!c)return null;
  const v=(_sto().vars||[]).find(x=>(x.barcode&&String(x.barcode)===c)||(x.sku&&String(x.sku).toLowerCase()===lc));
  const p=v&&_stoProdById(v.product_id);return p?{v,p}:null;
}
function _spsSorted(L){
  const k=_spsX().sort,nm=p=>_stoProdName(p).toLowerCase(),tm=x=>Date.parse(x||'')||0;
  const f={name:(a,b)=>nm(a).localeCompare(nm(b)),price:(a,b)=>(Number(a.price)||0)-(Number(b.price)||0),stock:(a,b)=>_spsStock(a).n-_spsStock(b).n,
    newest:(a,b)=>tm(b.created_at)-tm(a.created_at),updated:(a,b)=>tm(b.updated_at)-tm(a.updated_at)}[k]||((a,b)=>(Number(a.sort)||0)-(Number(b.sort)||0)||String(a.name_en||'').localeCompare(String(b.name_en||'')));
  return L.slice().sort((a,b)=>f(a,b)||nm(a).localeCompare(nm(b)));
}
function _spsFiltOn(){const X=_spsX();return!!X.q.trim()||Object.values(X.f).some(Boolean);}
function _spsShown(){
  const O=_sto(),X=_spsX(),F=X.f,ws=X.q.trim().toLowerCase().split(/\s+/).filter(Boolean),now=Date.now();
  const inColl=F.coll?new Set((X.citems||[]).filter(i=>i.collection===F.coll).map(i=>i.product_id)):null;
  return _spsSorted((O.prods||[]).filter(p=>{
    if(F.cat&&p.category!==F.cat&&_spsCatParent(p.category)!==F.cat)return false;
    if(inColl&&!inColl.has(p.id))return false;
    if(F.st&&!_spsStIs(p,F.st,now))return false;
    if(F.stock){const s=_spsStock(p);if(F.stock==='out'?!s.out:!s.low||s.out)return false;}
    if(F.sup){const pr=X.priv&&X.priv.get(p.id),sid=pr&&pr.supplier_id!=null?String(pr.supplier_id):'none';if(sid!==F.sup)return false;}
    if(F.tag&&!(p.tags||[]).some(x=>String(x).toLowerCase()===F.tag))return false;
    if(F.badge&&(F.badge==='none'?!!p.badge:p.badge!==F.badge))return false;
    return!ws.length||(h=>_sxHit(h,ws))(_spsHay(p));
  }));
}
function _spsQ(v){_spsX().q=String(v||'');_debRender('sps',()=>{_spsSelFit();renderStore();});} // one repaint when the typing pauses, not one per key
// Bulk edit acts on the ticked rows: a search or filter that hides a ticked row unticks it, so Apply never reaches a
// product no longer in the list (the count on Apply is what it changes)
function _spsSelFit(){const B=_sto().bulk;if(!B||!B.sel.length)return;const on=new Set(_spsShown().map(p=>p.id));B.sel=B.sel.filter(id=>on.has(id));}
function _spsFDraw(){_spsSelFit();renderStore();}
// A scanner gun types the code and presses Enter: an exact SKU or barcode opens its product.
function _on_spsQKey(event,el){
  if(event.key!=='Enter')return;
  const hit=_spsByCode(el.value);if(!hit)return;
  event.preventDefault();_debFlush('sps');_spsX().q='';el.value='';_spsSelFit();renderStore();
  if(isAdmin())_stoPeOpen(hit.p.id);
}
function _spsF(k,v){const X=_spsX();if(k==='sort'){X.sort=String(v||'manual');if(X.sort!=='manual')X.reorder=false;}else X.f[k]=String(v||'');_spsSelFit();renderStore();}
function _spsReorder(){const X=_spsX();X.reorder=!X.reorder;if(X.reorder)X.sort='manual';renderStore();}
// S1's view registry is in (its views and its head buttons Import, Export, Receive delivery, New supplier): this build's
// ways in on the list, the empty list and Low stock step aside for them
function _spsS1(){return STO_VIEWS.includes('moves');}
function _spsGo(k){
  if(STO_VIEWS.includes(k)){_stoView(k);return;}
  if(k==='moves'){S._spsMvW='';_spsDlgOpen({k:'mvall'});_stoMovesLoad(true);}else{_spsDlgOpen({k:'sups'});_stoSupLoad(true);}
}
const _SPS_DOWN='<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.89" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const _SPS_UP='<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.89" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>';
function _spsCamBtn(target,lbl){return _spsCamOk()?`<button type="button" class="btn-sm btn-secondary sps-cam-b" aria-label="${esc(t(lbl||'spsScan'))}" title="${esc(t(lbl||'spsScan'))}" data-on-click="${_on("_spsCamOpen",target)}">${_artIcon('camera',14)}</button>`:'';}
function _spsListHead(){
  const X=_spsX(),O=_sto(),F=X.f,adm=isAdmin()&&!_roNow()&&_editOk('store'),plus=_spsPlus();
  const opt=(v,l,cur)=>`<option value="${esc(v)}"${cur===v?' selected':''}>${esc(l)}</option>`;
  const sel=(k,l,opts)=>_fField(esc(t(l)),`<select class="filter-select" id="sps-f-${k}" aria-label="${esc(t(l))}" data-on-change="${_on("_spsF",k,_P("value"))}">${opts}</select>`);
  const sorts=[['manual','spsSortManual'],['name','spsSortName'],['price','spsSortPrice'],['stock','spsSortStock'],['newest','spsSortNewest'],['updated','spsSortUpdated']];
  const sts=[['live','stoPublished'],['preview','spsStPreview'],['draft','stoDraft'],['scheduled','spsStScheduled'],['ended','spsStEnded']];
  const tags=[...new Set((O.prods||[]).flatMap(p=>(p.tags||[]).map(x=>String(x).toLowerCase())))].sort();
  const sups=X.sup||[],colls=_spsManColls();
  const main=sel('sort','sortBy',sorts.map(([v,l])=>opt(v,t(l),X.sort)).join(''))
    +_fField(esc(t('stoCategory')),`<select class="filter-select" id="sps-f-cat" aria-label="${esc(t('stoCategory'))}" data-on-change="${_on("_spsF","cat",_P("value"))}">${_spsCatOpts(F.cat,true)}</select>`)
    +(plus?sel('st','spsState',opt('',t('filterAll'),F.st)+sts.map(([v,l])=>opt(v,t(l),F.st)).join('')):'')
    +sel('stock','spsStockF',opt('',t('filterAll'),F.stock)+opt('low',t('stoLowStock'),F.stock)+opt('out',t('spsOut'),F.stock))
    +(colls.length?sel('coll','spsColl',opt('',t('filterAll'),F.coll)+colls.map(c=>opt(c.slug,_spsCollName(c),F.coll)).join('')):'');
  const adv=plus?sel('sup','spsSupplier',opt('',t('filterAll'),F.sup)+opt('none',t('stoCatNone'),F.sup)+sups.map(s=>opt(String(s.id),s.name,F.sup)).join(''))
    +(tags.length?sel('tag','spsTag',opt('',t('filterAll'),F.tag)+tags.map(x=>opt(x,x,F.tag)).join('')):'')
    +sel('badge','spsBadge',opt('',t('filterAll'),F.badge)+opt('none',t('stoCatNone'),F.badge)+Object.keys(SPS_BADGE).map(k=>opt(k,t(SPS_BADGE[k]),F.badge)).join('')):'';
  const spec=_fS(()=>_spsX().f,'cat coll st stock').concat(_fS(()=>_spsX().f,'sup tag badge',1));
  const b=(fn,arg,l,cls,on)=>`<button type="button" class="btn-sm ${cls||'btn-secondary'}"${on!=null?` aria-pressed="${!!on}"`:''} data-on-click="${_on(fn,arg)}">${esc(t(l))}</button>`;
  return`<div class="filter-bar sps-bar">${listToolbar({key:'spsp',q:{v:X.q,fn:_on("_spsQ",_P("value")),ph:t('spsSearch'),id:'sps-q',wrap:'search-wrap sto-search',at:`type="search" autocomplete="off" spellcheck="false" data-on-keydown="${_on("_on_spsQKey",_EV,_EL)}"`},
    pre:_spsCamBtn('list'),f:[main,adv,spec,_spsFDraw],csv:isAdmin()&&!_spsS1()?_on('_stoExportOpen',''):'',
    extra:`${adm&&!O.bulk&&X.sort==='manual'?b('_spsReorder','','spsReorder',X.reorder?'btn-green':'btn-muted',X.reorder):''}${plus&&!STO_VIEWS.includes('moves')?b('_spsGo','moves','spsHistory'):''}${plus&&!STO_VIEWS.includes('suppliers')?b('_spsGo','suppliers','spsSuppliers'):''}`})}</div>`;
}
// A row: its button opens the editor; beside it the order arrows (Reorder) and the row's menu.
function _spsRow(p,btn,i,last){
  const X=_spsX(),adm=isAdmin()&&!_roNow()&&_editOk('store'),nm=_stoProdName(p),plus=_spsPlus();
  const mv=X.reorder&&adm?`<span class="sps-mv"><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('spsUp').replace('{0}',nm))}"${i?'':' disabled'} data-on-click="${_on("_spsMove",p.id,-1)}">${_SPS_UP}</button><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('spsDown').replace('{0}',nm))}"${i<last?'':' disabled'} data-on-click="${_on("_spsMove",p.id,1)}">${_SPS_DOWN}</button></span>`:'';
  const menu=_rowMenu('sps:'+p.id,[
    {label:esc(t('spsEdit')),act:()=>_stoPeOpen(p.id)},
    adm&&p.kind!=='gift_card'?{label:esc(t('stoDuplicate')),act:()=>_spsDupOpen(p.id)}:null,
    {label:esc(t('spsPreviewLink')),act:()=>{try{window.open(SPS_STAGING+'/store/'+encodeURIComponent(p.slug),'_blank','noopener');}catch(_){}}},
    plus?{label:esc(t('spsHistory')),act:()=>_spsHistOpen(p.id)}:null],nm,nm);
  return`<div class="sps-prow">${btn}${mv}${menu}</div>`;
}
const SPS_STAGING='https://staging.micromobility.sa';
// Manual order: the product swaps places with its neighbour in the list shown, and the whole order is sent (staff_store_sort,
// sort = place x 10). Taps in a row are sent one after another, the last order winning.
async function _spsMove(id,dir){
  const O=_sto(),X=_spsX();if(_roNow()){_roRefusal();return;}
  const shown=_spsShown().map(p=>p.id),i=shown.indexOf(id),j=i+dir;if(i<0||j<0||j>=shown.length)return;
  const all=_spsSorted((O.prods||[]).slice()).map(p=>p.id),a=all.indexOf(id),b=all.indexOf(shown[j]);
  [all[a],all[b]]=[all[b],all[a]];
  all.forEach((pid,k)=>{const p=_stoProdById(pid);if(p)p.sort=(k+1)*10;});
  renderStore();
  X.sortQ=all;if(X.sortRun)return;
  X.sortRun=true;
  while(X.sortQ){
    const keys=X.sortQ;X.sortQ=null;
    let r;try{r=await sb.rpc('staff_store_sort',{p_kind:'products',p_keys:keys});}catch(e){r={error:e};}
    if(r.error){X.sortQ=null;toast(_spsSay(r.error),'error');await _stoProdLoad(true);break;}
  }
  X.sortRun=false;
}
// ── The row menu's Duplicate: a new unpublished copy made by the database (its variants with no SKU, barcode or stock,
// its private row and collections), named here; a database without the function makes the copy in the editor instead ──
function _spsDupOpen(pid){
  const p=_stoProdById(pid);if(!p)return;
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  if(_roNow()){_roRefusal();return;}
  const O=_sto(),base=String(p.slug||'').slice(0,50).replace(/-+$/,'');
  let slug=_stoSlug(base+'-copy'),k=2;while((O.prods||[]).some(x=>x.slug===slug)&&k<50)slug=_stoSlug(base+'-copy-'+k++);
  _spsDlgOpen({k:'dup',pid,name:(p.name_en+' '+t('stoCopyWord')).slice(0,80),slug},'sps-dup-name');
}
function _spsDupBody(D){
  return{t:t('stoDuplicate'),body:`<div class="form-group"><label for="sps-dup-name">${esc(t('stoNameEn'))}</label><input id="sps-dup-name" type="text" dir="ltr" maxlength="80" autocomplete="off" value="${esc(D.name)}" data-on-input="${_on("_spsDIn","name",_P("value"))}"></div>
    <div class="form-group"><label for="sps-dup-slug">${esc(t('stoSlug'))}</label><input id="sps-dup-slug" type="text" maxlength="61" dir="ltr" spellcheck="false" autocomplete="off" value="${esc(D.slug)}" data-on-input="${_on("_spsDIn","slug",_P("value"))}"></div>`,
    acts:`<button type="button" class="btn-primary" data-on-click="${_on("_spsDupGo")}"${_spsBusyAttr(D)}>${esc(t('stoDuplicate'))}</button>`};
}
async function _spsDupGo(){
  const D=S._spsD;if(!D||D.busy)return;
  const s=x=>String(x||'').trim(),name=s(D.name),slug=s(D.slug).toLowerCase(),O=_sto();
  if(!name)return _spsDlgErr('stoErrName');
  if(!/^[a-z][a-z0-9-]{1,60}$/.test(slug))return _spsDlgErr('stoErrSlug');
  if(STO_SLUG_RES.includes(slug)||slug==='gift-card')return _spsDlgErr('stoErrSlugRes');
  if((O.prods||[]).some(p=>p.slug===slug))return _spsDlgErr('stoErrSlugTaken');
  D.busy=true;D.err='';_spsDlgDraw();
  let r;try{r=await sb.rpc('staff_store_duplicate',{p_product:D.pid,p_slug:slug,p_name_en:name});}catch(e){r={error:e};}
  D.busy=false;
  if(r.error&&_rpcAbsent(r.error)){ // the editor's own copy (a draft to save), named as asked
    S._spsD=null;_spsDlgDraw();_stoPeOpen(D.pid);_stoPeDup();
    const P=S._stoPe;if(P&&P.isNew){P.f.name_en=name;P.f.slug=slug;_stoPeDraw();}
    return;
  }
  if(r.error){D.err=_spsSay(r.error);_spsDlgDraw();return;}
  const id=typeof r.data==='string'?r.data:'';
  S._spsD=null;_spsDlgDraw();
  toast(t('spsDupDone').replace('{0}',name));
  logAction(_lgw(()=>`${t('stoDuplicate')}: ${name}`),{k:'store',e:'store_product',id:id||D.pid});
  await Promise.all([_stoProdLoad(true),_spsLoad(true)]);
  if(id&&_stoProdById(id))_stoPeOpen(id);
}
// ── The product's own stock history (the row menu's History): the history view's table for that one product ──
function _spsHistOpen(pid){
  const X=_spsX();X.mvd={rows:null,err:false,gone:false,busy:false,at:0,prod:pid,reason:'',per:'all',from:'',to:''};
  _spsDlgOpen({k:'mv',pid});_stoMovesLoad(true,'d');
}
// ── The editor's new fields (kept in P.x; a variant's barcode and cost on its own row) ──
function _spsPeInit(P,p){
  const n=x=>x==null?'':String(x),pa=_spsRiy(p&&p.publish_at),ua=_spsRiy(p&&p.unpublish_at),dm=p&&p.dims_cm&&typeof p.dims_cm==='object'?p.dims_cm:{},g=k=>(p&&p[k])||'';
  P.x={preview:!!(p&&p.preview),pubD:pa.d,pubT:pa.t,unpD:ua.d,unpT:ua.t,badge:SPS_BADGE[g('badge')]?g('badge'):'',badge_en:g('badge_en'),badge_ar:g('badge_ar'),badge_until:g('badge_until'),
    seo_title_en:g('seo_title_en'),seo_title_ar:g('seo_title_ar'),seo_desc_en:g('seo_desc_en'),seo_desc_ar:g('seo_desc_ar'),
    max_per_order:n(p&&p.max_per_order),preorder:!!(p&&p.preorder),ships_on:g('ships_on'),weight_g:n(p&&p.weight_g),dl:n(dm.l),dw:n(dm.w),dh:n(dm.h),low_stock_at:n(p&&p.low_stock_at),
    tags:Array.isArray(p&&p.tags)?p.tags.map(String):[],colls:[],cost:'',supplier_id:'',supplier_sku:'',staff_note:'',reorder_at:'',
    // round 2 (20261201235000): an ex-rental bike's record, the booking-app bike type it rents as, a ride-ready kit
    ex_rental:!!(p&&p.ex_rental),grade:R2_GRADES.includes(g('grade'))?g('grade'):'',rentals_count:n(p&&p.rentals_count),serviced_on:g('serviced_on'),
    rental_type:g('rental_type'),kit:!!(p&&p.kit),cl:(Array.isArray(p&&p.checklist)?p.checklist:[]).map(c=>({en:_stoStr(c,'en'),ar:_stoStr(c,'ar')}))};
  P.x0={colls:[],privS:null};P.tagIn='';P.hist=null;
  const src=new Map((p?_stoVarsOf(p.id):[]).map(v=>[v.id,v]));
  P.vars.forEach(v=>{const o=src.get(v.id);v.barcode=o&&o.barcode?String(o.barcode):'';v.cost='';v.cost0='';});
  _spsPeFill(P);
  if(!p)_spsTplApply(P,'auto');
}
// The staff-only parts and the collections, once they are read (the editor may open first), and again when a fresh read
// arrives (the editor reads them again as it opens): a field not changed in the editor takes the value read, and it is the
// value the save compares with (P.x0.privS, v.cost0, P.x0.colls); a field the admin changed keeps the change and what it
// was changed from. So the save writes only what the admin changed (_spsPeSaveMore), never a blank read over a cost.
const SPS_PRIV=['cost','supplier_id','supplier_sku','staff_note'];
// with the reorder point once the database has its column (migration 20261201110000: store_product_private.reorder_at)
function _spsPriv(){return _spsX().roOk?SPS_PRIV.concat('reorder_at'):SPS_PRIV;}
// ── Days of stock left and the reorder point (ui30; Shopify Stocky's depletion and reorder point) ──
// Sales a day: the units the orders of the last 30 days took (store_stock_moves reason 'order', read once in ten minutes, the
// cancelled ones given back). Days left: stock / sales a day. The suggested reorder point: 14 days of sales; the one saved on
// the product (staff-only, store_product_private.reorder_at) goes first and marks the product Reorder when stock reaches it.
const STO_RO_DAYS=14;
// staff_store_stock_moves answers at most 1,000 moves (newest first) and filters by Saudi day: read page after page, each up to
// the oldest day the page before reached (moves read twice are kept once), until a short page. A single day past 1,000 stops there.
async function _stoMovesAll(a){
  const out=[],seen=new Set();let to=a.p_to||null;
  for(let i=0;i<60;i++){
    const r=await sb.rpc('staff_store_stock_moves',{...a,p_to:to,p_limit:1000});
    if(r.error)return r;
    const rows=Array.isArray(r.data)?r.data:[];
    rows.forEach(m=>{if(!m)return;if(m.id==null)out.push(m);else if(!seen.has(m.id)){seen.add(m.id);out.push(m);}});
    if(rows.length<1000)break;
    const last=_ksaYmd(Date.parse(rows[rows.length-1].at));
    if(!/^\d{4}-\d{2}-\d{2}$/.test(last)||last===to)break;
    to=last;
  }
  return{data:out,error:null};
}
async function _stoRateLoad(force){
  const O=_sto(),R=O.rate||(O.rate={at:0,busy:false,by:null,gone:false});
  if(!sb||R.busy||R.gone||(!force&&R.at&&Date.now()-R.at<6e5))return;
  R.busy=true;R.at=Date.now();
  const from=_ksaDay(Date.now()-30*864e5);
  let a,b;try{[a,b]=await Promise.all(['order','cancel'].map(k=>_stoMovesAll({p_product:null,p_variant:null,p_reason:k,p_from:from,p_to:null})));}catch(e){a={error:e};}
  R.busy=false;
  if(a.error){if(_rpcAbsent(a.error)||_stoMissing(a.error))R.gone=true;return;}
  const by=new Map();[...(a.data||[]),...(b&&!b.error?b.data||[]:[])].forEach(m=>{if(!m||!m.variant_id)return;by.set(m.variant_id,(by.get(m.variant_id)||0)-(Number(m.delta)||0));});
  R.by=by;_stoRepaint();
}
// Units a day a variant (or, given a product, all its active variants) sold over the last 30 days; null before the read.
function _stoPerDay(vids){const R=_sto().rate;if(!R||!R.by)return null;return Math.max(0,vids.reduce((n,id)=>n+(R.by.get(id)||0),0))/30;}
function _stoDaysLeft(stock,perDay){return perDay==null||perDay<=0?null:Math.floor((Number(stock)||0)/perDay);}
function _stoDaysTxt(d){return d==null?'':d<1?t('stoDaysLt1'):_tnk('stoDaysN',d).replace('{0}',d);}
function _stoRoAt(p){const X=_spsX(),pr=X.roOk&&X.priv&&X.priv.get(p.id),v=pr&&pr.reorder_at;return Number.isInteger(v)&&v>=0?v:null;}
function _stoRoSuggest(pid){const d=_stoPerDay(_stoVarsOf(pid).filter(v=>v.active).map(v=>v.id));return d?Math.ceil(d*STO_RO_DAYS):null;}
function _spsPeFill(P){
  const X=_spsX();if(P.isNew){P.xWait=false;return;}
  if(!X.priv){P.xWait=true;return;}
  const same=P.snap&&_stoPeSnap(P)===P.snap,pr=X.priv.get(P.id),n=x=>x==null?'':String(x);
  const got={cost:n(pr&&pr.cost),supplier_id:n(pr&&pr.supplier_id),supplier_sku:(pr&&pr.supplier_sku)||'',staff_note:(pr&&pr.staff_note)||''},b=P.x0.privS;
  P.x0.privS={};
  got.reorder_at=n(pr&&pr.reorder_at);
  for(const k of _spsPriv()){if(!b||P.x[k]===b[k]){P.x[k]=got[k];P.x0.privS[k]=got[k];}else P.x0.privS[k]=b[k];}
  const cs=(X.citems||[]).filter(i=>i.product_id===P.id).map(i=>i.collection),srt=a=>_stoJs(a.slice().sort());
  if(srt(P.x.colls)===srt(P.x0.colls)){P.x.colls=cs;P.x0.colls=cs.slice();}
  P.vars.forEach(v=>{if(v.isNew||!X.vcost)return;const c=X.vcost.has(v.id)?String(X.vcost.get(v.id)):'';if(v.cost===v.cost0){v.cost=c;v.cost0=c;}});
  P.xWait=false;if(same)P.snap=_stoPeSnap(P);
}
function _spsSnap(P){return P.x?[{...P.x},P.vars.map(v=>[v.barcode||'',v.cost||''])]:null;}
function _spsPeIn(k,v){
  const P=S._stoPe;if(!P||!P.x)return;
  P.x[k]=typeof v==='boolean'?v:String(v??'');
  const c=document.getElementById('sps-cnt-'+k);if(c)c.textContent=String(P.x[k]).length+' / '+c.dataset.max;
  if(k==='cost'){const m=document.getElementById('sps-margin');if(m)m.innerHTML=_spsMarginTxt(P);}
  if(k==='supplier_id'&&v==='__new'){P.x.supplier_id='';_stoSupOpen('',id=>{const Q=S._stoPe;if(Q&&Q.x){Q.x.supplier_id=String(id);_stoPeDraw();}});_stoPeDraw();return;}
  if(k==='badge'||k==='preorder')_stoPeDraw();
}
function _spsMarginTxt(P){
  const pr=Number(P.f.price),c=String(P.x.cost).trim();if(!(pr>0)||c===''||!(Number(c)>=0))return esc(t('spsMarginNone'));
  const m=Math.round((pr-Number(c))*100)/100;
  return`${_money(m)} <span class="sto-muted"><bdi dir="ltr">${Math.round(m/pr*1000)/10}%</bdi></span>`;
}
// Tags: Enter, a comma or Add puts the typed tag on (12 at most, 30 characters each, no repeats)
function _spsTagIn(v){const P=S._stoPe;if(!P)return;const s=String(v??'');if(/[,،]/.test(s)){P.tagIn=s.replace(/[,،]/g,'');_spsTagAdd();}else P.tagIn=s;}
function _on_spsTagKey(event){if(event.key==='Enter'){event.preventDefault();_spsTagAdd();}}
function _spsTagAdd(){
  const P=S._stoPe;if(!P||!P.x)return;
  const v=String(P.tagIn||'').trim().replace(/\s+/g,' ');P.tagIn='';
  if(!v){_stoPeDraw();return;}
  if(v.length>30){toast(t('spsErrTag'),'error');_stoPeDraw();return;}
  if(P.x.tags.length>=12){toast(t('spsErrTags'),'error');_stoPeDraw();return;}
  if(!P.x.tags.some(x=>x.toLowerCase()===v.toLowerCase()))P.x.tags.push(v);
  _stoPeDraw();_stoFocusLater('sto-pe','sps-pe-tag');
}
function _spsTagDel(i){const P=S._stoPe;if(!P||!P.x)return;P.x.tags.splice(i,1);_stoPeDraw();}
function _spsCollTog(slug,on){const P=S._stoPe;if(!P||!P.x)return;P.x.colls=P.x.colls.filter(c=>c!==slug);if(on)P.x.colls.push(slug);}
function _spsPeSec(k){const P=S._stoPe;if(!P)return;P.open[k]=!P.open[k];if(k==='hist'&&P.open[k])_spsPeHistLoad();_stoPeDraw();}
async function _spsPeHistLoad(){
  const P=S._stoPe;if(!P||P.isNew)return;
  P.hist={rows:null,err:false};
  let r;try{r=await sb.rpc('staff_store_stock_moves',{p_product:P.id,p_limit:50});}catch(e){r={error:e};}
  if(S._stoPe!==P)return;
  P.hist=r.error?{rows:null,err:true,gone:_rpcAbsent(r.error)}:{rows:Array.isArray(r.data)?r.data:[]};
  _stoPeDraw();
}
// The editor's parts: Apply template beside the category, the visibility under Published, the sections before the variants
function _spsPeTpl(P){
  if(!_spsTplOf(P.f.category))return'';
  return`<div class="sto-bulk-row"><button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_spsTplGo")}">${esc(t('spsTplApply'))}</button></div>`;
}
function _spsPeVis(P){
  if(!_spsPlus()||!P.x)return'';
  const x=P.x,dt=(k,l)=>`<input type="date" id="sps-pe-${k}D" dir="ltr" aria-label="${esc(t(l)+' · '+t('colDate'))}" value="${esc(x[k+'D'])}" data-on-change="${_on("_spsPeIn",k+'D',_P("value"))}"><input type="time" id="sps-pe-${k}T" dir="ltr" aria-label="${esc(t(l)+' · '+t('spsTime'))}" value="${esc(x[k+'T'])}" data-on-change="${_on("_spsPeIn",k+'T',_P("value"))}">`;
  return`<div class="sps-vis"><label class="sto-chk" for="sps-pe-preview"><input type="checkbox" id="sps-pe-preview"${x.preview?' checked':''} data-on-change="${_on("_spsPeIn","preview",_P("checked"))}"> <span>${esc(t('spsPreviewQ'))}</span></label>
    <div class="sto-grid2"><div class="form-group" role="group" aria-labelledby="sps-pe-pub-l"><span class="sps-l" id="sps-pe-pub-l">${esc(t('spsPubAt'))}</span><span class="sps-dt">${dt('pub','spsPubAt')}</span></div>
      <div class="form-group" role="group" aria-labelledby="sps-pe-unp-l"><span class="sps-l" id="sps-pe-unp-l">${esc(t('spsUnpubAt'))}</span><span class="sps-dt">${dt('unp','spsUnpubAt')}</span></div></div></div>`;
}
function _spsSecHtml(P,k,l,n,body){return`<div class="sto-pe-sec"><button type="button" class="sto-pe-sh" aria-expanded="${!!P.open[k]}" data-on-click="${_on("_spsPeSec",k)}"><span>${esc(t(l))}</span>${n?`<span class="tab-badge">${n}</span>`:''}${_cuIc(P.open[k]?'minus':'plus',16)}</button>${P.open[k]?`<div class="sto-pe-sb">${body()}</div>`:''}</div>`;}
function _spsPeSecs(P){
  if(!_spsPlus()||!P.x)return'';
  const x=P.x,O=_sto(),X=_spsX();
  const inp=(k,l,o)=>{o=o||{};return`<div class="form-group"><label for="sps-pe-${k}">${esc(t(l))}</label><input id="sps-pe-${k}" type="${o.type||'text'}"${o.type==='number'?` inputmode="${o.dec?'decimal':'numeric'}" min="${o.min||0}" step="${o.dec?'0.01':'1'}"`:''}${o.max?` maxlength="${o.max}"`:''}${o.dir?` dir="${o.dir}"`:''}${o.ph?` placeholder="${esc(o.ph)}"`:''} autocomplete="off" value="${esc(x[k])}" data-on-input="${_on("_spsPeIn",k,_P("value"))}"></div>`;};
  const cnt=(k,l,max,dir,area)=>`<div class="form-group"><label for="sps-pe-${k}">${esc(t(l))}</label>${area?`<textarea id="sps-pe-${k}" rows="2" maxlength="${max}"${dir?` dir="${dir}"`:''} data-on-input="${_on("_spsPeIn",k,_P("value"))}">${esc(x[k])}</textarea>`:`<input id="sps-pe-${k}" type="text" maxlength="${max}"${dir?` dir="${dir}"`:''} autocomplete="off" value="${esc(x[k])}" data-on-input="${_on("_spsPeIn",k,_P("value"))}">`}<span class="sto-muted sps-cnt" id="sps-cnt-${k}" data-max="${max}">${String(x[k]).length} / ${max}</span></div>`;
  const bOpts=[['',t('stoCatNone')],...Object.keys(SPS_BADGE).map(k=>[k,t(SPS_BADGE[k])])].map(([v,l])=>`<option value="${v}"${x.badge===v?' selected':''}>${esc(l)}</option>`).join('');
  const badge=()=>`<div class="sto-grid3"><div class="form-group"><label for="sps-pe-badge">${esc(t('spsBadge'))}</label><select id="sps-pe-badge" data-on-change="${_on("_spsPeIn","badge",_P("value"))}">${bOpts}</select></div>
      ${x.badge?inp('badge_until','spsBadgeUntil',{type:'date',dir:'ltr'}):''}</div>
    ${x.badge==='custom'?`<div class="sto-grid2">${inp('badge_en','spsBadgeEn',{max:24,dir:'ltr'})}${inp('badge_ar','spsBadgeAr',{max:24,dir:'rtl'})}</div>`:''}`;
  const seo=()=>`<div class="sto-grid2">${cnt('seo_title_en','spsSeoTitleEn',70,'ltr')}${cnt('seo_title_ar','spsSeoTitleAr',70,'rtl')}${cnt('seo_desc_en','spsSeoDescEn',170,'ltr',1)}${cnt('seo_desc_ar','spsSeoDescAr',170,'rtl',1)}</div>`;
  const roS=P.isNew?null:_stoRoSuggest(P.id);
  const ord=()=>`<div class="sto-grid3">${inp('max_per_order','spsMaxPer',{type:'number',min:1})}${inp('low_stock_at','spsLowAt',{type:'number',ph:String(_stoLowAt())})}${X.roOk?inp('reorder_at','stoRoAt',{type:'number',ph:roS!=null?t('stoRoSuggest').replace('{0}',roS):''}):''}</div>
    <label class="sto-chk" for="sps-pe-preorder"><input type="checkbox" id="sps-pe-preorder"${x.preorder?' checked':''} data-on-change="${_on("_spsPeIn","preorder",_P("checked"))}"> <span>${esc(t('spsPreorderQ'))}</span></label>
    ${x.preorder?`<div class="sto-grid3">${inp('ships_on','spsShipsOn',{type:'date',dir:'ltr'})}</div>`:''}
    <div class="sto-grid4">${inp('weight_g','spsWeight',{type:'number',min:1})}${inp('dl','spsDimL',{type:'number',dec:1,min:1})}${inp('dw','spsDimW',{type:'number',dec:1,min:1})}${inp('dh','spsDimH',{type:'number',dec:1,min:1})}</div>`;
  const tags=()=>`<div class="sto-chips" role="group" aria-label="${esc(t('spsTags'))}">${x.tags.map((g,i)=>`<span class="sto-chip"><bdi>${esc(g)}</bdi><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('spsTagDel').replace('{0}',g))}" data-on-click="${_on("_spsTagDel",i)}">&times;</button></span>`).join('')}</div>
    ${x.tags.length<12?`<div class="sto-bulk-row"><input id="sps-pe-tag" type="text" maxlength="31" dir="auto" autocomplete="off" aria-label="${esc(t('spsTagNew'))}" placeholder="${esc(t('spsTagNew'))}" value="${esc(P.tagIn)}" data-on-input="${_on("_spsTagIn",_P("value"))}" data-on-keydown="${_on("_on_spsTagKey",_EV)}"><button type="button" class="btn-secondary btn-sm" data-on-click="${_on("_spsTagAdd")}">${esc(t('spsTagAdd'))}</button></div>`:''}`;
  const colls=_spsManColls(),coll=()=>`<div class="sps-colls" role="group" aria-label="${esc(t('spsColls'))}">${colls.map(c=>`<label class="sto-chk"><input type="checkbox" aria-label="${esc(_spsCollName(c))}"${x.colls.includes(c.slug)?' checked':''} data-on-change="${_on("_spsCollTog",c.slug,_P("checked"))}"> <span>${esc(_spsCollName(c))}</span></label>`).join('')}</div>`;
  const sups=(X.sup||[]).filter(s=>s.active!==false||String(s.id)===x.supplier_id);
  const supOpts=`<option value="">${esc(t('stoCatNone'))}</option>${sups.map(s=>`<option value="${esc(String(s.id))}"${String(s.id)===x.supplier_id?' selected':''}>${esc(s.name)}</option>`).join('')}<option value="__new">${esc(t('spsSupNewQ'))}</option>`;
  const priv=()=>`<div class="sto-grid3">${inp('cost','spsCost',{type:'number',dec:1})}<div class="form-group"><span class="sps-l">${esc(t('spsMargin'))}</span><b id="sps-margin" class="sps-margin">${_spsMarginTxt(P)}</b></div></div>
    <div class="sto-grid2"><div class="form-group"><label for="sps-pe-supplier_id">${esc(t('spsSupplier'))}</label><select id="sps-pe-supplier_id" data-on-change="${_on("_spsPeIn","supplier_id",_P("value"))}">${supOpts}</select></div>${inp('supplier_sku','spsSupSku',{max:60,dir:'ltr'})}</div>
    <div class="form-group"><label for="sps-pe-staff_note">${esc(t('spsStaffNote'))}</label><textarea id="sps-pe-staff_note" rows="2" maxlength="2000" dir="auto" data-on-input="${_on("_spsPeIn","staff_note",_P("value"))}">${esc(x.staff_note)}</textarea></div>`;
  const H=P.hist,hist=()=>!H||(!H.rows&&!H.err)?skeletonList():H.err?_emptyState(esc(t(H.gone?'stoNoDb':'errConnection'))):_spsMvTable(H.rows,true);
  const nB=x.badge?1:0,nS=[x.seo_title_en,x.seo_title_ar,x.seo_desc_en,x.seo_desc_ar].filter(v=>String(v).trim()).length,nO=[x.max_per_order,x.low_stock_at,x.weight_g,x.dl,X.roOk?x.reorder_at:''].filter(v=>String(v).trim()).length+(x.preorder?1:0);
  const nP=[x.cost,x.supplier_id,x.supplier_sku,x.staff_note].filter(v=>String(v).trim()).length;
  return(_r2StoCols()?_spsSecHtml(P,'r2','r2Sec',[x.ex_rental,x.kit,x.rental_type].filter(Boolean).length,()=>_r2PeSec(P)):'')+_spsSecHtml(P,'badge','spsBadge',nB,badge)+_spsSecHtml(P,'seo','spsSeo',nS,seo)+_spsSecHtml(P,'ord','spsOrdering',nO,ord)+_spsSecHtml(P,'tags','spsTags',x.tags.length,tags)
    +(colls.length?_spsSecHtml(P,'coll','spsColls',x.colls.length,coll):'')+_spsSecHtml(P,'priv','spsStaffOnly',nP,priv)
    +(P.isNew||!O.prods?'':_spsSecHtml(P,'hist','spsHistory',0,hist));
}
// A variant's barcode and cost (its own cost goes before the product's), and the stock pop-up for a saved one
function _spsVarX(v,i){
  if(!_spsPlus())return'';
  const P=S._stoPe,pc=P&&P.x?String(P.x.cost).trim():'';
  return`<span class="sps-var-x"><input type="text" inputmode="numeric" maxlength="14" spellcheck="false" dir="ltr" aria-label="${esc(t('spsVarBarcode').replace('{0}',i+1))}" placeholder="${esc(t('spsBarcode'))}" value="${esc(v.barcode||'')}" data-on-input="${_on("_stoPeVar",i,'barcode',_P("value"))}">
    <input type="text" data-num inputmode="decimal" min="0" step="0.01" aria-label="${esc(t('spsVarCost').replace('{0}',i+1))}" placeholder="${esc(pc?t('spsCostSame').replace('{0}',pc):t('spsCost'))}" value="${esc(v.cost||'')}" data-on-input="${_on("_stoPeVar",i,'cost',_P("value"))}"></span>`;
}
function _spsVarStk(v){return _spsPlus()&&!v.isNew?`<button type="button" class="btn-sm btn-secondary" data-on-click="${_on("_spsStkOpen",v.id)}">${esc(t('spsStockMore'))}</button>`:'';}
function _spsVarCols(v){return _spsPlus()?{barcode:String(v.barcode||'').trim()||null}:{};}
// The new columns as the database takes them (CONTRACT 2 and 5), or the field's error key
function _spsPeCols(P){
  if(!_spsPlus()||!P.x)return{v:{}};
  const x=P.x,s=v=>String(v??'').trim(),int=(v,lo,hi)=>{const z=s(v);if(z==='')return null;const n=Number(z);return Number.isInteger(n)&&n>=lo&&n<=hi?n:NaN;};
  if((s(x.pubT)&&!s(x.pubD))||(s(x.unpT)&&!s(x.unpD)))return{err:'spsErrWhen'};
  const pa=_spsIso(x.pubD,x.pubT),ua=_spsIso(x.unpD,x.unpT);
  if(pa&&ua&&Date.parse(ua)<=Date.parse(pa))return{err:'spsErrSched'};
  const b=SPS_BADGE[x.badge]?x.badge:'';
  if(b==='custom'&&!s(x.badge_en)&&!s(x.badge_ar))return{err:'spsErrBadge'}; // its words in English, Arabic or both
  const mpo=int(x.max_per_order,1,99);if(Number.isNaN(mpo))return{err:'spsErrMax'};
  const lsa=int(x.low_stock_at,0,1000);if(Number.isNaN(lsa))return{err:'spsErrLow'};
  const wg=int(x.weight_g,1,200000);if(Number.isNaN(wg))return{err:'spsErrWeight'};
  const dv=[x.dl,x.dw,x.dh].map(s);let dims=null;
  if(dv.some(Boolean)){const d=dv.map(Number);if(dv.some(z=>!z)||d.some(z=>!(z>=1&&z<=400)))return{err:'spsErrDims'};dims={l:d[0],w:d[1],h:d[2]};}
  const c=s(x.cost);if(c&&!(Number(c)>=0&&Number(c)<=100000))return{err:'spsErrCost'};
  const r2=_r2PeCols(P);if(r2.err)return r2;
  const mine=new Set(P.vars.map(v=>v.id)),others=new Set((_sto().vars||[]).filter(v=>!mine.has(v.id)&&v.barcode).map(v=>String(v.barcode))),seen=new Set();
  for(const v of P.vars){
    const bc=s(v.barcode),vc=s(v.cost);
    if(bc&&!/^[0-9]{8,14}$/.test(bc))return{err:'spsErrBarcode'};
    if(bc&&(others.has(bc)||seen.has(bc)))return{err:'spsErrBarcodeTaken',x:bc};
    if(bc)seen.add(bc);
    if(vc&&!(Number(vc)>=0&&Number(vc)<=100000))return{err:'spsErrCost'};
  }
  return{v:{preview:!!x.preview,publish_at:pa,unpublish_at:ua,badge:b||null,badge_en:b==='custom'?s(x.badge_en)||null:null,badge_ar:b==='custom'?s(x.badge_ar)||null:null,badge_until:b?s(x.badge_until)||null:null,
    seo_title_en:s(x.seo_title_en)||null,seo_title_ar:s(x.seo_title_ar)||null,seo_desc_en:s(x.seo_desc_en)||null,seo_desc_ar:s(x.seo_desc_ar)||null,
    max_per_order:mpo,preorder:!!x.preorder,ships_on:x.preorder?s(x.ships_on)||null:null,weight_g:wg,dims_cm:dims,tags:x.tags.slice(0,12),low_stock_at:lsa,...r2.v}};
}
// ── Round 2 (2026-12-01; migration 20261201235000): the Store's ex-rental bikes, the bike type a product rents as, kits ──
// An ex-rental bike (Pre-owned on the website) carries its grade, how many rentals it did, the day it was last serviced and
// the inspection checklist in English and Arabic. rental_type is the booking app's bike type: only a product that has one
// shows "Rent it first" and "Try it on a ride" on the website. kit puts a product in the Ride-ready kits row. The fields
// show only where the database has the columns (a product read with them, or the one-column probe when there is none).
const R2_GRADES=['excellent','good','fair'];
const R2_TYPES=['Road','Hybrid','Mountain','Gravel','Kids','Road Carbon'];
function _r2StoCols(){
  const O=_sto();if(O.r2c===true||(O.prods||[]).some(p=>p&&'kit' in p))return true;
  if(sb&&O.prods&&!O.prods.length&&O.r2c==null){O.r2c=false;Promise.resolve(sb.from('store_products').select('kit').limit(1)).then(r=>{if(r&&!r.error){O.r2c=true;if(S._stoPe)_stoPeDraw();}},()=>{});}
  return false;
}
function _r2PeSec(P){
  const x=P.x,chk=(k,l)=>`<label class="sto-chk" for="sps-pe-${k}"><input type="checkbox" id="sps-pe-${k}"${x[k]?' checked':''} data-on-change="${_on("_spsPeIn",k,_P("checked"))}"> <span>${esc(t(l))}</span></label>`;
  const sel=(k,l,opts)=>`<div class="form-group"><label for="sps-pe-${k}">${esc(t(l))}</label><select id="sps-pe-${k}" data-on-change="${_on("_spsPeIn",k,_P("value"))}">${opts.map(([v,w])=>`<option value="${esc(v)}"${x[k]===v?' selected':''}>${esc(w)}</option>`).join('')}</select></div>`;
  const types=R2_TYPES.concat(x.rental_type&&!R2_TYPES.includes(x.rental_type)?[x.rental_type]:[]);
  const rows=x.cl.map((c,i)=>`<div class="pay-set-tm"><input type="text" maxlength="120" aria-label="${esc(t('r2ClEn').replace('{0}',i+1))}" value="${esc(c.en)}" data-on-input="${_on("_r2ClIn",i,'en',_P("value"))}"><input type="text" maxlength="120" dir="rtl" aria-label="${esc(t('r2ClAr').replace('{0}',i+1))}" value="${esc(c.ar)}" data-on-input="${_on("_r2ClIn",i,'ar',_P("value"))}"><button type="button" class="btn-sm btn-muted" aria-label="${esc(t('stoRowDel').replace('{0}',i+1))}" data-on-click="${_on("_r2ClDel",i)}">&times;</button></div>`).join('');
  return`<div class="sto-grid2">${sel('rental_type','r2RentalType',[['',t('stoCatNone')],...types.map(v=>[v,typeLabel(v)])])}</div>
    ${chk('kit','r2Kit')}${chk('ex_rental','r2ExRental')}
    <div class="sto-grid3">${sel('grade','r2Grade',[['',t('stoCatNone')],...R2_GRADES.map(v=>[v,t('r2G_'+v)])])}
      <div class="form-group"><label for="sps-pe-rentals_count">${esc(t('r2Rentals'))}</label><input id="sps-pe-rentals_count" type="text" data-num inputmode="numeric" min="0" step="1" autocomplete="off" value="${esc(x.rentals_count)}" data-on-input="${_on("_spsPeIn","rentals_count",_P("value"))}"></div>
      <div class="form-group"><label for="sps-pe-serviced_on">${esc(t('r2Serviced'))}</label><input id="sps-pe-serviced_on" type="date" dir="ltr" value="${esc(x.serviced_on)}" data-on-change="${_on("_spsPeIn","serviced_on",_P("value"))}"></div></div>
    <div class="lk-ci-lbl" id="r2-cl-l">${esc(t('r2Checklist'))}</div><div class="pay-set-list" role="group" aria-labelledby="r2-cl-l">${rows}</div>
    ${x.cl.length<30?`<button type="button" class="btn-secondary btn-sm pay-set-add" data-on-click="${_on("_r2ClAdd")}">${esc(t('r2ClAdd'))}</button>`:''}`;
}
function _r2ClIn(i,k,v){const P=S._stoPe;if(P&&P.x&&P.x.cl[i])P.x.cl[i][k]=String(v??'');}
function _r2ClDel(i){const P=S._stoPe;if(!P||!P.x)return;P.x.cl.splice(i,1);_stoPeDraw();}
function _r2ClAdd(){const P=S._stoPe;if(!P||!P.x||P.x.cl.length>=30)return;P.x.cl.push({en:'',ar:''});_stoPeDraw();}
// The round 2 columns as the database takes them, or the field's error key; nothing where the database has none.
function _r2PeCols(P){
  if(!_r2StoCols())return{v:{}};
  const x=P.x,s=v=>String(v??'').trim();
  let rc=null;if(s(x.rentals_count)!==''){rc=Number(s(x.rentals_count));if(!Number.isInteger(rc)||rc<0||rc>100000)return{err:'r2ErrRentals'};}
  const cl=[];
  for(const c of x.cl){const en=s(c.en),ar=s(c.ar);if(!en&&!ar)continue;if(!en||en.length>120||ar.length>120)return{err:'r2ErrList'};cl.push(ar?{en,ar}:{en});}
  const sv=s(x.serviced_on);if(sv&&!/^\d{4}-\d{2}-\d{2}$/.test(sv))return{err:'r2ErrList'};
  const rt=s(x.rental_type);if(rt&&!/^[A-Za-z][A-Za-z0-9 /+-]{0,39}$/.test(rt))return{err:'r2ErrList'};
  return{v:{ex_rental:!!x.ex_rental,grade:R2_GRADES.includes(x.grade)?x.grade:null,rentals_count:rc,serviced_on:sv||null,checklist:cl,rental_type:rt||null,kit:!!x.kit}};
}
// After the product and its variants: its private row, its variants' costs and its collections (admins, under RLS)
async function _spsPeSaveMore(P){
  if(!_spsPlus()||!P.x)return false;
  const X=_spsX(),x=P.x,s=v=>String(v??'').trim(),num=v=>s(v)===''?null:Math.round(Number(v)*100)/100;let bad=false;
  // only the fields the admin changed (each against the value it was filled with): one left as it was read is not sent,
  // so a read that came back short or stale never clears or rolls back a cost, a supplier or a note
  const nz={supplier_id:v=>s(v)?Number(v):null,supplier_sku:v=>s(v)||null,cost:num,staff_note:v=>s(v)||null,reorder_at:v=>s(v)===''?null:Math.max(0,Math.min(10000,Math.round(Number(v))||0))},b=P.x0.privS||{},ch={};
  for(const k of _spsPriv()){const a=nz[k](x[k]);if(a!==nz[k](b[k]))ch[k]=a;}
  if(Object.keys(ch).length){
    const r=await sb.from('store_product_private').upsert({product_id:P.id,...ch},{onConflict:'product_id'});
    if(_writeErr(r,'store product private'))bad=true;
    else{P.x0.privS={...b};for(const k of Object.keys(ch))P.x0.privS[k]=String(x[k]??'');if(X.priv)X.priv.set(P.id,{...(X.priv.get(P.id)||{product_id:P.id}),...ch});}
  }
  const up=[],del=[];
  for(const v of P.vars){const n=num(v.cost),o=num(v.cost0);if(n===o)continue;if(n==null)del.push(v.id);else up.push({variant_id:v.id,cost:n});}
  if(up.length){const r=await sb.from('store_variant_costs').upsert(up,{onConflict:'variant_id'});if(_writeErr(r,'store variant costs'))bad=true;else up.forEach(u=>{const v=P.vars.find(z=>z.id===u.variant_id);if(v)v.cost0=String(u.cost);if(X.vcost)X.vcost.set(u.variant_id,u.cost);});}
  if(del.length){const r=await sb.from('store_variant_costs').delete().in('variant_id',del);if(_writeErr(r,'store variant costs'))bad=true;else del.forEach(id=>{const v=P.vars.find(z=>z.id===id);if(v)v.cost0='';if(X.vcost)X.vcost.delete(id);});}
  const add=x.colls.filter(c=>!P.x0.colls.includes(c)),rem=P.x0.colls.filter(c=>!x.colls.includes(c)),items=X.citems||[];
  if(add.length){
    const rows=add.map(c=>({collection:c,product_id:P.id,sort:items.filter(i=>i.collection===c).reduce((m,i)=>Math.max(m,Number(i.sort)||0),0)+10}));
    const r=await sb.from('store_collection_items').insert(rows);
    if(_writeErr(r,'store collection items'))bad=true;else{P.x0.colls.push(...add);if(X.citems)X.citems=X.citems.concat(rows);}
  }
  if(rem.length){
    const r=await sb.from('store_collection_items').delete().eq('product_id',P.id).in('collection',rem);
    if(_writeErr(r,'store collection items'))bad=true;else{P.x0.colls=P.x0.colls.filter(c=>!rem.includes(c));if(X.citems)X.citems=X.citems.filter(i=>!(i.product_id===P.id&&rem.includes(i.collection)));}
  }
  return bad;
}
// The editor's Duplicate (a draft copy to save): unpublished, no preview, no times, no barcodes; its staff-only parts and
// collections written with it once saved.
function _spsPeDupFix(N){
  if(!N.x)return;
  Object.assign(N.x,{preview:false,pubD:'',pubT:'',unpD:'',unpT:''});
  N.x0={colls:[],privS:null};N.hist=null;N.xWait=false;
  N.vars.forEach(v=>{v.barcode='';v.cost0='';});
}
// ── The small dialogs of this build (#sps-dlg): stock, receive, duplicate, import, export, history, suppliers ──
function _spsDlgOpen(o,focus){
  S._spsD={busy:false,err:'',ret:document.activeElement,...o};
  let m=document.getElementById('sps-dlg');if(!m){m=document.createElement('div');m.id='sps-dlg';}
  document.body.appendChild(m); // last in the page: over the editor or the order sheet it may open from
  _spsDlgDraw();if(focus)_stoFocusLater('sps-dlg',focus);
}
function _spsDlgClose(){const D=S._spsD;if(D&&D.busy)return;S._spsD=null;_spsDlgDraw();if(D&&D.ret&&D.ret.focus&&document.contains(D.ret))try{D.ret.focus();}catch(_){}}
function _on__spsDlgBg(event,el){if(event.target===el)_spsDlgClose();}
function _spsDIn(k,v){const D=S._spsD;if(D)D[k]=typeof v==='boolean'?v:String(v??'');}
function _spsDSet(k,v){_spsDIn(k,v);_spsDlgDraw();}
function _spsDlgErr(k,x){const D=S._spsD;if(!D)return;D.err=t(k).replace('{0}',x==null?'':x);_spsDlgDraw();}
function _spsDlgDraw(){
  const D=S._spsD,m=document.getElementById('sps-dlg');if(!m)return;
  if(!D){m.style.display='none';m.innerHTML='';return;}
  const x=({stk:_spsStkBody,rcv:_spsRcvBody,dup:_spsDupBody,imp:_spsImpBody,exp:_spsExpBody,mv:_spsMvBody,mvall:_spsMvBody,sups:_spsSupsBody}[D.k]||_spsDupBody)(D);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__spsDlgBg',_EV,_EL)}"><div class="confirm-box sps-dlg-box${x.wide?' sps-wide':''}" role="dialog" aria-modal="true" aria-labelledby="sps-dlg-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="sps-dlg-t">${esc(x.t)}</div>
      <button type="button" data-on-click="${_on('_spsDlgClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close"${D.busy?' disabled':''}>&times;</button></div>
    <div class="chrome-dbody">${x.body}${D.err?`<div class="sto-err" role="alert">${esc(D.err)}</div>`:''}</div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_spsDlgClose')}"${D.busy?' disabled':''}>${esc(t(x.acts?'cancelBtn':'closeBtn'))}</button>${x.acts||''}</div>
  </div></div>`;
}
function _spsBusyAttr(D){return D.busy?' disabled aria-busy="true"':'';}
// ── Stock: Adjust with a reason (staff_store_stock_move) or Count (staff_store_stock_count), one variant at a time ──
const SPS_RSN={receive:'spsRsReceive',count:'spsRsCount',damaged:'spsRsDamaged',lost:'spsRsLost',return:'spsRsReturn',order:'spsRsOrder',cancel:'spsRsCancel',edit:'spsRsEdit',import:'spsRsImport',sync:'spsRsSync',other:'spsRsOther'}; // sync: the hourly copy from live to staging
const SPS_ADJ=['receive','return','damaged','lost','other'];
function _spsVarById(id){return(_sto().vars||[]).find(v=>v.id===id)||null;}
function _spsVarLbl(v){const p=v&&_stoProdById(v.product_id);return[p?_stoProdName(p):'',_stoVarTxt(v)].filter(Boolean).join(' · ');}
function _spsStkOpen(vid){
  if(!_stoCan()){_roRefusal();return;}
  const v=_spsVarById(vid);if(!v)return;
  _spsDlgOpen({k:'stk',vid,mode:'adj',rsn:'receive',qty:'',cnt:String(Number(v.stock)||0),note:''},'sps-stk-qty');
}
function _spsStkBody(D){
  const v=_spsVarById(D.vid),adj=D.mode==='adj',sign=D.rsn==='damaged'||D.rsn==='lost'?'spsQtyTake':D.rsn==='other'?'spsQtySigned':'spsQtyAdd';
  const tab=(k,l)=>`<button type="button" class="filter-pill${D.mode===k?' active':''}" aria-pressed="${D.mode===k}" data-on-click="${_on("_spsDSet","mode",k)}">${esc(t(l))}</button>`;
  return{t:t('spsStockFor').replace('{0}',_spsVarLbl(v)),
    body:`<div class="sto-kv"><span>${esc(t('spsNow'))}</span><b>${esc(t('stoStockN').replace('{0}',v?Number(v.stock)||0:0))}</b></div>
      <div class="filter-row sto-pills">${tab('adj','spsAdjust')}${tab('cnt','spsCount')}</div>
      ${adj?`<div class="form-group"><label for="sps-stk-rsn">${esc(t('spsReason'))}</label><select id="sps-stk-rsn" data-on-change="${_on("_spsDSet","rsn",_P("value"))}">${SPS_ADJ.map(k=>`<option value="${k}"${D.rsn===k?' selected':''}>${esc(t(SPS_RSN[k]))}</option>`).join('')}</select></div>
      <div class="form-group"><label for="sps-stk-qty">${esc(t(sign))}</label><input id="sps-stk-qty" type="text" data-num inputmode="numeric" step="1" value="${esc(D.qty)}" data-on-input="${_on("_spsDIn","qty",_P("value"))}"></div>`
      :`<div class="form-group"><label for="sps-stk-cnt">${esc(t('spsCounted'))}</label><input id="sps-stk-cnt" type="text" data-num inputmode="numeric" min="0" step="1" value="${esc(D.cnt)}" data-on-input="${_on("_spsDIn","cnt",_P("value"))}"></div>`}
      <div class="form-group"><label for="sps-stk-note">${esc(t('spsNote'))}</label><input id="sps-stk-note" type="text" maxlength="300" dir="auto" autocomplete="off" value="${esc(D.note)}" data-on-input="${_on("_spsDIn","note",_P("value"))}"></div>`,
    acts:`<button type="button" class="btn-primary" data-on-click="${_on("_spsStkGo")}"${_spsBusyAttr(D)}>${esc(t('saveBtn'))}</button>`};
}
async function _spsStkGo(){
  const D=S._spsD;if(!D||D.busy)return;
  if(!_stoCan()){_roRefusal();return;}
  const adj=D.mode==='adj',note=String(D.note||'').trim().slice(0,300)||null;let args,fn;
  if(adj){
    const q=Number(String(D.qty).trim());if(!Number.isInteger(q)||!q||Math.abs(q)>10000)return _spsDlgErr('stoStockBad');
    const d=D.rsn==='damaged'||D.rsn==='lost'?-Math.abs(q):D.rsn==='other'?q:Math.abs(q);
    fn='staff_store_stock_move';args={p_variant:D.vid,p_delta:d,p_reason:D.rsn,p_note:note};
  }else{
    const c=Number(String(D.cnt).trim());if(!Number.isInteger(c)||c<0||c>100000)return _spsDlgErr('spsErrCount');
    fn='staff_store_stock_count';args={p_variant:D.vid,p_count:c,p_note:note};
  }
  D.busy=true;D.err='';_spsDlgDraw();
  let r;try{r=await sb.rpc(fn,args);}catch(e){r={error:e};}
  D.busy=false;
  if(r.error){D.err=_spsSay(r.error);_spsDlgDraw();return;}
  const v=_spsVarById(D.vid),n=r.data&&r.data.stock!=null?Number(r.data.stock):null;
  if(n!=null)_spsStockSet(D.vid,n);
  S._spsD=null;_spsDlgDraw();
  toast(t('stoStockSet').replace('{0}',n));
  logAction(_lgw(()=>`${t(adj?'spsAdjust':'spsCount')} ${_spsVarLbl(v)}: ${adj?(args.p_delta>0?'+':'')+args.p_delta+' ('+t(SPS_RSN[D.rsn])+')':args.p_count} = ${n}`),{k:'store',e:'store_variant',id:D.vid});
  const X=_spsX();X.mv.at=0;
}
function _spsStockSet(vid,n){
  const O=_sto();if(O.vars)O.vars=O.vars.map(v=>v.id===vid?{...v,stock:n}:v);
  const P=S._stoPe,x=P&&P.vars.find(v=>v.id===vid);if(x){x.stock=n;x.delta='';_stoPeDraw();}
  _stoRepaint();
}
// ── Receive a delivery: its supplier, reference and note, the lines (search or scan a SKU or barcode), each line's
// quantity and unit cost; admins may write the costs as the variants' cost prices (staff_store_receive) ──
function _stoReceiveOpen(){
  if(!_stoCan()){_roRefusal();return;}
  _stoProdLoad();_spsLoad();
  _spsDlgOpen({k:'rcv',sup:'',ref:'',note:'',setCost:false,q:'',lines:[]},'sps-rcv-q');
}
function _spsVarFind(q){
  const ws=String(q||'').trim().toLowerCase().split(/\s+/).filter(Boolean);if(!ws.length)return[];
  return(_sto().vars||[]).map(v=>({v,p:_stoProdById(v.product_id)})).filter(({v,p})=>p&&p.kind!=='gift_card'&&(h=>_sxHit(h,ws))([p.name_en,p.name_ar,p.brand,v.sku,v.barcode,v.size,v.color_en,v.color_ar].filter(Boolean).join(' ').toLowerCase())).slice(0,8);
}
function _spsRcvRes(D){
  const L=_spsVarFind(D.q);
  return L.map(({v})=>`<button type="button" class="sps-res" data-on-click="${_on("_spsRcvAdd",v.id)}"><span>${esc(_spsVarLbl(v))}</span><span class="sto-muted"><bdi dir="ltr">${esc([v.sku,v.barcode].filter(Boolean).join(' · '))}</bdi> · ${esc(t('stoStockN').replace('{0}',Number(v.stock)||0))}</span></button>`).join('')
    ||(D.q.trim()?`<div class="sto-muted">${esc(t('catNoMatch'))}</div>`:'');
}
function _spsRcvQ(v){const D=S._spsD;if(!D)return;D.q=String(v??'');const h=document.getElementById('sps-rcv-res');if(h)h.innerHTML=_spsRcvRes(D);}
function _on_spsRcvKey(event,el){
  if(event.key!=='Enter')return;event.preventDefault();
  const hit=_spsByCode(el.value),L=hit?null:_spsVarFind(el.value);
  if(hit)_spsRcvAdd(hit.v.id);else if(L&&L.length===1)_spsRcvAdd(L[0].v.id);else if(String(el.value).trim())toast(t('spsNoCode').replace('{0}',String(el.value).trim()),'error');
}
function _spsRcvAdd(vid){
  const D=S._spsD;if(!D||D.k!=='rcv')return;
  const l=D.lines.find(x=>x.vid===vid);
  if(l)l.qty=String((Number(l.qty)||0)+1);else if(D.lines.length<200)D.lines.push({vid,qty:'1',cost:''});
  else{toast(t('spsRcvFull'),'error');return;} // the server takes 200 lines: said, not dropped as if it were added
  D.q='';_spsDlgDraw();_stoFocusLater('sps-dlg','sps-rcv-q');
}
function _spsRcvLine(i,k,v){const D=S._spsD,l=D&&D.lines&&D.lines[i];if(l)l[k]=String(v??'');}
function _spsRcvDel(i){const D=S._spsD;if(!D||!D.lines)return;D.lines.splice(i,1);_spsDlgDraw();}
function _spsRcvSup(v){
  const D=S._spsD;if(!D)return;
  if(v==='__new'){_stoSupOpen('',id=>{const E=S._spsD;if(E&&E.k==='rcv'){E.sup=String(id);_spsDlgDraw();}});_spsDlgDraw();return;}
  D.sup=String(v||'');
}
function _spsCostOf(vid){const X=_spsX(),v=_spsVarById(vid),pr=v&&X.priv&&X.priv.get(v.product_id);return X.vcost&&X.vcost.has(vid)?X.vcost.get(vid):pr&&pr.cost!=null?Number(pr.cost):null;}
function _spsRcvBody(D){
  const X=_spsX(),sups=(X.sup||[]).filter(s=>s.active!==false||String(s.id)===D.sup);
  const lines=D.lines.map((l,i)=>{const v=_spsVarById(l.vid),c=_spsCostOf(l.vid),lb=_spsVarLbl(v);return`<div class="sps-rl"><b>${esc(lb)}</b>
    <input type="text" data-num inputmode="numeric" min="1" step="1" aria-label="${esc(t('spsRcvQty').replace('{0}',lb))}" value="${esc(l.qty)}" data-on-input="${_on("_spsRcvLine",i,'qty',_P("value"))}">
    <input type="text" data-num inputmode="decimal" min="0" step="0.01" aria-label="${esc(t('spsRcvCost').replace('{0}',lb))}" placeholder="${esc(c!=null?String(c):t('spsUnitCost'))}" value="${esc(l.cost)}" data-on-input="${_on("_spsRcvLine",i,'cost',_P("value"))}">
    <button type="button" class="btn-sm btn-muted" aria-label="${esc(t('stoRowDel').replace('{0}',i+1))}" data-on-click="${_on("_spsRcvDel",i)}">&times;</button></div>`;}).join('');
  const units=D.lines.reduce((n,l)=>n+(Number(l.qty)||0),0);
  return{t:t('spsReceive'),wide:1,
    body:`<div class="sto-grid2"><div class="form-group"><label for="sps-rcv-sup">${esc(t('spsSupplier'))}</label><select id="sps-rcv-sup" data-on-change="${_on("_spsRcvSup",_P("value"))}"><option value="">${esc(t('stoCatNone'))}</option>${sups.map(s=>`<option value="${esc(String(s.id))}"${String(s.id)===D.sup?' selected':''}>${esc(s.name)}</option>`).join('')}${isAdmin()&&!_roNow()?`<option value="__new">${esc(t('spsSupNewQ'))}</option>`:''}</select></div>
      <div class="form-group"><label for="sps-rcv-ref">${esc(t('spsRef'))}</label><input id="sps-rcv-ref" type="text" maxlength="60" dir="auto" autocomplete="off" value="${esc(D.ref)}" data-on-input="${_on("_spsDIn","ref",_P("value"))}"></div></div>
      <div class="form-group"><label for="sps-rcv-note">${esc(t('spsNote'))}</label><input id="sps-rcv-note" type="text" maxlength="300" dir="auto" autocomplete="off" value="${esc(D.note)}" data-on-input="${_on("_spsDIn","note",_P("value"))}"></div>
      <div class="sto-h">${esc(t('spsRcvLines'))}${units?` <span class="tab-badge">${units}</span>`:''}</div>
      <div class="sps-rls">${D.lines.length?`<div class="sps-rl sto-kh" aria-hidden="true"><span></span><span>${esc(t('spsQty'))}</span><span>${esc(t('spsUnitCost'))}</span><span></span></div>`:''}${lines}</div>
      <div class="sps-rcv-find"><div class="search-wrap sto-search">${_artIcon('search',13)}<input id="sps-rcv-q" class="search-input" type="search" autocomplete="off" spellcheck="false" aria-label="${esc(t('spsRcvFind'))}" placeholder="${esc(t('spsRcvFind'))}" value="${esc(D.q)}" data-on-input="${_on("_spsRcvQ",_P("value"))}" data-on-keydown="${_on("_on_spsRcvKey",_EV,_EL)}"></div>${_spsCamBtn('rcv')}</div>
      <div id="sps-rcv-res" class="sps-res-l">${_spsRcvRes(D)}</div>
      ${isAdmin()&&!_roNow()?`<label class="sto-chk" for="sps-rcv-set"><input type="checkbox" id="sps-rcv-set"${D.setCost?' checked':''} data-on-change="${_on("_spsDIn","setCost",_P("checked"))}"> <span>${esc(t('spsRcvSetCost'))}</span></label>`:''}`,
    acts:`<button type="button" class="btn-primary" data-on-click="${_on("_spsRcvGo")}"${D.lines.length&&!D.busy?'':' disabled'}${D.busy?' aria-busy="true"':''}>${esc(t('spsRcvGo'))}</button>`};
}
async function _spsRcvGo(){
  const D=S._spsD;if(!D||D.busy||D.k!=='rcv')return;
  if(!_stoCan()){_roRefusal();return;}
  const items=[];
  for(const l of D.lines){
    const q=Number(String(l.qty).trim()),c=String(l.cost).trim();
    if(!Number.isInteger(q)||q<1||q>10000)return _spsDlgErr('spsErrQty',_spsVarLbl(_spsVarById(l.vid)));
    if(c&&!(Number(c)>=0&&Number(c)<=100000))return _spsDlgErr('spsErrCost');
    items.push({variant:l.vid,qty:q,cost:c?Math.round(Number(c)*100)/100:null});
  }
  if(!items.length)return;
  const set=!!D.setCost&&isAdmin();
  D.busy=true;D.err='';_spsDlgDraw();
  let r;try{r=await sb.rpc('staff_store_receive',{p_items:items,p_supplier:D.sup?Number(D.sup):null,p_ref:String(D.ref||'').trim()||null,p_note:String(D.note||'').trim()||null,p_set_cost:set});}catch(e){r={error:e};}
  D.busy=false;
  if(r.error){D.err=_spsSay(r.error);_spsDlgDraw();return;}
  const units=r.data&&r.data.units!=null?Number(r.data.units):items.reduce((n,i)=>n+i.qty,0);
  S._spsD=null;_spsDlgDraw();
  toast(_tnk('spsRcvDone',units).replace('{0}',units));
  logAction(_lgw(()=>`${t('spsReceive')}: ${units}${D.ref?' · '+String(D.ref).trim():''}`),{k:'store',e:'store_variant',id:items[0].variant});
  _spsX().mv.at=0;
  await Promise.all([_stoProdLoad(true),set?_spsLoad(true):null]);
  if(S._stoPe){const P=S._stoPe;P.vars.forEach(v=>{const o=_spsVarById(v.id);if(o&&!v.isNew)v.stock=Number(o.stock)||0;});_stoPeDraw();}
}
// ── Stock history (S1's view 'moves', and the History pop-ups): staff_store_stock_moves with a product, a reason and a
// period; CSV of what is shown ──
function _spsMv(w){const X=_spsX();return w==='d'&&X.mvd?X.mvd:X.mv;}
async function _stoMovesLoad(force,w){
  const M=_spsMv(w);if(!sb)return;
  if(M.busy){if(force)M.again=true;return;} // a filter changed while a read runs: read again after it, its rows are the old filter's
  if(!force&&M.at&&Date.now()-M.at<3e4)return;
  M.busy=true;M.at=Date.now();
  const per=M.per;let from=per==='custom'?M.from||null:per==='all'?null:_ksaDay(Date.now()-Number(per)*864e5),to=per==='custom'?M.to||null:null;
  if(from&&to&&to<from)[from,to]=[to,from]; // From after To: read the right way round, the boxes stay as typed
  let r;try{r=await _stoMovesAll({p_product:M.prod||null,p_variant:null,p_reason:M.reason||null,p_from:from,p_to:to});}catch(e){r={error:e};}
  M.busy=false;
  if(M.again){M.again=false;M.at=0;return _stoMovesLoad(true,w);}
  if(r.error){M.err=true;M.gone=_rpcAbsent(r.error)||_stoMissing(r.error);}else{M.err=false;M.gone=false;M.rows=Array.isArray(r.data)?r.data:[];}
  _stoRepaint();if(S._spsD)_spsDlgDraw();
}
function _spsMvSet(w,k,v){const M=_spsMv(w);M[k]=String(v||'');if(k!=='per'||v!=='custom'){M.rows=null;M.at=0;_stoMovesLoad(true,w);}_stoRepaint();if(S._spsD)_spsDlgDraw();}
function _spsMvTable(rows,mini){
  if(!rows.length)return _emptyState(esc(t('spsMvNone')));
  return`<div class="sps-mvs${mini?' sps-mini':''}">${rows.map(m=>{const d=Number(m.delta)||0;return`<div class="sps-mvr">
    <span class="sps-mv-w"><span>${esc(_stoWhen(m.at))}</span>${m.by_name?`<span class="sto-muted">${esc(m.by_name)}</span>`:''}</span>
    ${mini?'':`<span class="sps-mv-n"><b>${esc(m.label||'')}</b></span>`}
    <span class="sps-mv-d"><b class="${d<0?'sto-zero':'sps-plus'}"><bdi dir="ltr">${d>0?'+':''}${d}</bdi></b><span class="sto-muted">${esc(t('spsAfter').replace('{0}',m.stock_after))}</span></span>
    <span class="sps-mv-r">${_pill('neutral',esc(t(SPS_RSN[m.reason]||'spsRsOther')),'sto-pill')}${[m.ref,m.supplier,m.unit_cost!=null?_money(m.unit_cost,{isolate:false}):'',m.note].filter(x=>x!=null&&x!=='').map(x=>`<span class="sto-muted"><bdi>${esc(x)}</bdi></span>`).join('')}</span></div>`;}).join('')}</div>`;
}
function _stoMovesHtml(w){
  const M=_spsMv(w),O=_sto(),d=w==='d';
  if(!O.prods)_stoProdLoad();
  if(M.gone)return _emptyState(esc(t('stoNoDb')));
  const opt=(v,l,cur)=>`<option value="${esc(v)}"${cur===v?' selected':''}>${esc(l)}</option>`,W=d?'d':'';
  const prods=(O.prods||[]).slice().sort((a,b)=>_stoProdName(a).localeCompare(_stoProdName(b)));
  const main=(d?'':_fField(esc(t('spsProduct')),`<select class="filter-select" id="sps-mv-prod" aria-label="${esc(t('spsProduct'))}" data-on-change="${_on("_spsMvSet",W,'prod',_P("value"))}">${opt('',t('filterAll'),M.prod)}${prods.map(p=>opt(p.id,_stoProdName(p),M.prod)).join('')}</select>`))
    +_fField(esc(t('spsReason')),`<select class="filter-select" id="sps-mv-rsn${W}" aria-label="${esc(t('spsReason'))}" data-on-change="${_on("_spsMvSet",W,'reason',_P("value"))}">${opt('',t('filterAll'),M.reason)}${Object.keys(SPS_RSN).map(k=>opt(k,t(SPS_RSN[k]),M.reason)).join('')}</select>`)
    +_fField(esc(t('spsPeriod')),`<select class="filter-select" id="sps-mv-per${W}" aria-label="${esc(t('spsPeriod'))}" data-on-change="${_on("_spsMvSet",W,'per',_P("value"))}">${[['7','histRange7'],['30','histRange30'],['90','spsDays90'],['365','spsDays365'],['all','filterAll'],['custom','histRangeCustom']].map(([v,l])=>opt(v,t(l),M.per)).join('')}</select>`)
    +(M.per==='custom'?_fField(esc(t('payFrom')),`<input type="date" id="sps-mv-from${W}" aria-label="${esc(t('payFrom'))}" value="${esc(M.from)}" data-on-change="${_on("_spsMvSet",W,'from',_P("value"))}">`)+_fField(esc(t('payTo')),`<input type="date" id="sps-mv-to${W}" aria-label="${esc(t('payTo'))}" value="${esc(M.to)}" data-on-change="${_on("_spsMvSet",W,'to',_P("value"))}">`):'');
  const defPer=d?'all':'30',spec=[{key:'prod',kind:'select',isOn:()=>!d&&!!M.prod,clear:()=>{M.prod='';M.rows=null;M.at=0;}},{key:'reason',kind:'select',isOn:()=>!!M.reason,clear:()=>{M.reason='';M.rows=null;M.at=0;}},
    {key:'per',kind:'select',isOn:()=>M.per!==defPer,clear:()=>{M.per=defPer;M.from='';M.to='';M.rows=null;M.at=0;}}];
  const head=`<div class="filter-bar">${listToolbar({key:'spsmv'+W,f:[main,'',spec,()=>{_stoMovesLoad(true,w);_stoRepaint();if(S._spsD)_spsDlgDraw();}],csv:M.rows&&M.rows.length?_on("_spsMvCsv",W):''})}</div>`;
  if(!M.rows)return head+(M.err?_loadErr(esc(t('errConnection')),_on("_stoMovesLoad",true,W)):skeletonList());
  return head+_spsMvTable(M.rows,d);
}
function _spsMvBody(D){
  const p=D.k==='mv'?_stoProdById(D.pid):null;
  return{t:p?t('spsHistoryOf').replace('{0}',_stoProdName(p)):t('spsHistory'),wide:1,body:_stoMovesHtml(D.k==='mv'?'d':'')};
}
function _spsMvCsv(w){
  const M=_spsMv(w);if(!M.rows||!_can('export'))return;
  const head=[t('colDate'),t('spsTime'),t('spsProduct'),t('spsChange'),t('spsStockAfter'),t('spsReason'),t('spsNote'),t('spsRef'),t('spsSupplier'),t('spsUnitCost'),t('spsBy')];
  _downloadCsv(`store-stock-history-${todayStr()}.csv`,[head,...M.rows.map(m=>[_spsRiy(m.at).d,_spsRiy(m.at).t,m.label||'',Number(m.delta)||0,Number(m.stock_after)||0,t(SPS_RSN[m.reason]||'spsRsOther'),m.note||'',m.ref||'',m.supplier||'',m.unit_cost==null?'':Number(m.unit_cost),m.by_name||''])],t('spsHistory'));
}
// ── Suppliers (S1's view 'suppliers', or a pop-up): every staffer reads them, admins add and change them ──
function _stoSupHtml(inDlg){
  const X=_spsX();
  if(X.plus===false)return _emptyState(esc(t('stoNoDb')));
  const ws=X.supQ.trim().toLowerCase().split(/\s+/).filter(Boolean),adm=isAdmin()&&!_roNow()&&_editOk('store');
  const head=`<div class="filter-bar">${listToolbar({key:'spssup',q:{v:X.supQ,fn:_on("_spsSupQ",_P("value")),ph:t('spsSupSearch'),id:'sps-sup-q',wrap:'search-wrap sto-search',at:'type="search" autocomplete="off"'},
    extra:inDlg&&adm?`<button type="button" class="btn-sm btn-primary" data-on-click="${_on("_stoSupOpen",'')}">${esc(t('spsSupNew'))}</button>`:''})}</div>`;
  if(!X.sup)return head+skeletonList();
  const n=_spsSupCounts(),L=X.sup.filter(s=>!ws.length||(h=>_sxHit(h,ws))([s.name,s.contact,s.phone,s.email,s.website].filter(Boolean).join(' ').toLowerCase()));
  if(!L.length)return head+_emptyState(esc(t(X.sup.length?'spsNoMatch':'spsSupNone')));
  return head+`<div class="sto-list sps-sups">${L.map(s=>`<button type="button" class="sto-row" data-on-click="${_on("_stoSupOpen",String(s.id))}">
    <span class="sto-r-who"><b><bdi>${esc(s.name)}</bdi></b><span class="sto-muted"><bdi>${esc([s.contact,s.phone,s.email].filter(Boolean).join(' · '))}</bdi></span></span>
    <span class="sto-r-what">${esc(_tn('spsSupProdsN',n.get(Number(s.id))||0))}${s.website?`<span class="sto-muted"><bdi dir="ltr">${esc(s.website)}</bdi></span>`:''}</span>
    ${s.active===false?`${_pill(_stTone('sto-p-draft'),esc(t('spsInactive')),'sto-pill sto-p-draft')}`:''}</button>`).join('')}</div>`;
}
function _spsSupsBody(){return{t:t('spsSuppliers'),wide:1,body:_stoSupHtml(true)};}
function _spsSupQ(v){_spsX().supQ=String(v||'');_stoRepaint();if(S._spsD)_spsDlgDraw();}
function _spsSupCounts(){const X=_spsX(),m=new Map();if(X.priv)for(const pr of X.priv.values())if(pr.supplier_id!=null){const k=Number(pr.supplier_id);m.set(k,(m.get(k)||0)+1);}return m;}
// A supplier's form (#sps-sup, over whatever opened it): admins write, other staff read; cb gets a new supplier's id.
function _stoSupOpen(id,cb){
  const X=_spsX(),s=id?(X.sup||[]).find(x=>String(x.id)===String(id)):null;if(id&&!s)return;
  if(!id&&!(isAdmin()&&!_roNow())){toast(t('adminOnlyMsg'),'error');return;}
  const g=k=>(s&&s[k])||'';
  S._spsSup={id:s?s.id:null,ro:!(isAdmin()&&!_roNow()&&_editOk('store')),cb:typeof cb==='function'?cb:null,busy:false,err:'',ret:document.activeElement,
    f:{name:g('name'),contact:g('contact'),phone:g('phone'),email:g('email'),website:g('website'),note:g('note'),active:s?s.active!==false:true}};
  let m=document.getElementById('sps-sup');if(!m){m=document.createElement('div');m.id='sps-sup';}
  document.body.appendChild(m);_spsSupDraw();if(!S._spsSup.ro)_stoFocusLater('sps-sup','sps-sup-name');
}
function _spsSupClose(){const F=S._spsSup;if(F&&F.busy)return;S._spsSup=null;_spsSupDraw();if(F&&F.ret&&F.ret.focus&&document.contains(F.ret))try{F.ret.focus();}catch(_){}}
function _on__spsSupBg(event,el){if(event.target===el)_spsSupClose();}
function _spsSupIn(k,v){const F=S._spsSup;if(F)F.f[k]=typeof v==='boolean'?v:String(v??'');}
function _spsSupDraw(){
  const F=S._spsSup,m=document.getElementById('sps-sup');if(!m)return;
  if(!F){m.style.display='none';m.innerHTML='';return;}
  const f=F.f,ro=F.ro,dis=ro?' disabled':'',X=_spsX();
  const inp=(k,l,max,o)=>{o=o||{};return`<div class="form-group"><label for="sps-sup-${k}">${esc(t(l))}</label><input id="sps-sup-${k}" type="${o.type||'text'}" maxlength="${max}"${o.dir?` dir="${o.dir}"`:' dir="auto"'} autocomplete="off" value="${esc(f[k])}"${dis} data-on-input="${_on("_spsSupIn",k,_P("value"))}"></div>`;};
  const prods=F.id==null?[]:[...(X.priv||new Map()).values()].filter(pr=>Number(pr.supplier_id)===Number(F.id)).map(pr=>_stoProdById(pr.product_id)).filter(Boolean);
  m.style.display='block';
  m.innerHTML=`<div class="modal-backdrop" data-on-click="${_on('_on__spsSupBg',_EV,_EL)}"><div class="confirm-box sps-dlg-box" role="dialog" aria-modal="true" aria-labelledby="sps-sup-t">
    <div class="chrome-dh10"><div class="chrome-dt" id="sps-sup-t">${esc(F.id==null?t('spsSupNew'):f.name||t('spsSupplier'))}</div>
      <button type="button" data-on-click="${_on('_spsSupClose')}" aria-label="${esc(t('closeBtn'))}" class="chrome-xt x-close"${F.busy?' disabled':''}>&times;</button></div>
    <div class="chrome-dbody">${inp('name','spsSupName',80)}<div class="sto-grid2">${inp('contact','spsSupContact',80)}${inp('phone','spsSupPhone',30,{type:'tel',dir:'ltr'})}${inp('email','spsSupEmail',120,{type:'email',dir:'ltr'})}${inp('website','spsSupWeb',200,{type:'url',dir:'ltr'})}</div>
      <div class="form-group"><label for="sps-sup-note">${esc(t('spsNote'))}</label><textarea id="sps-sup-note" rows="2" maxlength="1000" dir="auto"${dis} data-on-input="${_on("_spsSupIn","note",_P("value"))}">${esc(f.note)}</textarea></div>
      <label class="sto-chk" for="sps-sup-active"><input type="checkbox" id="sps-sup-active"${f.active?' checked':''}${dis} data-on-change="${_on("_spsSupIn","active",_P("checked"))}"> <span>${esc(t('stoActive'))}</span></label>
      ${F.id!=null?`<div class="sto-h">${esc(t('spsSupProds'))}</div>${prods.length?`<div class="sto-chips">${prods.map(p=>`<span class="sto-chip sps-chip-ro"><bdi>${esc(_stoProdName(p))}</bdi></span>`).join('')}</div>`:`<div class="sto-muted">${esc(t('spsSupProdsNone'))}</div>`}`:''}
      ${F.err?`<div class="sto-err" role="alert">${esc(F.err)}</div>`:''}</div>
    <div class="chrome-dact"><button type="button" class="btn-secondary" data-on-click="${_on('_spsSupClose')}"${F.busy?' disabled':''}>${esc(t(ro?'closeBtn':'cancelBtn'))}</button>${ro?'':`<button type="button" class="btn-primary" data-on-click="${_on('_spsSupSave')}"${F.busy?' disabled aria-busy="true"':''}>${esc(t('saveBtn'))}</button>`}</div>
  </div></div>`;
}
function _spsSupTwice(r){return!!(r&&r.error&&String(r.error.code)==='23505');}
async function _spsSupSave(){
  const F=S._spsSup;if(!F||F.busy||F.ro)return;
  if(_roNow()){_roRefusal();return;}
  if(!isAdmin()){toast(t('adminOnlyMsg'),'error');return;}
  const s=k=>String(F.f[k]||'').trim(),X=_spsX(),say=k=>{F.err=t(k);_spsSupDraw();};
  const row={name:s('name'),contact:s('contact')||null,phone:s('phone')||null,email:s('email')||null,website:s('website')||null,note:s('note')||null,active:!!F.f.active};
  if(!row.name)return say('spsErrSupName');
  if((X.sup||[]).some(x=>x.name.trim().toLowerCase()===row.name.toLowerCase()&&x.id!==F.id))return say('spsSupTaken');
  if(row.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email))return say('spsErrEmail');
  if(row.website&&!/^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(row.website))return say('spsErrWeb');
  F.busy=true;F.err='';_spsSupDraw();
  let r;
  if(F.id==null)r=await sb.from('store_suppliers').insert(row).select('*');
  else r=await sb.from('store_suppliers').update(row).eq('id',F.id).select('*');
  F.busy=false;
  if(_spsSupTwice(r)){say('spsSupTaken');return;} // the name is another supplier's (unique)
  if(_writeErr(r,'store supplier')){_spsSupDraw();return;}
  const got=Array.isArray(r.data)&&r.data[0]&&r.data[0].id!=null?r.data[0]:null;
  let id=F.id;
  if(F.id==null){
    if(got){id=got.id;X.sup=(X.sup||[]).concat([got]).sort((a,b)=>a.name.localeCompare(b.name));}
    else{await _spsLoad(true);const n=(X.sup||[]).find(x=>x.name===row.name);id=n?n.id:null;}
  }else if(X.sup)X.sup=X.sup.map(x=>x.id===F.id?{...x,...row}:x);
  S._spsSup=null;_spsSupDraw();
  toast(t('spsSupSaved').replace('{0}',row.name));
  logAction(_lgw(()=>`${t('spsSupplier')}: ${row.name}`),{k:'store',e:'store_supplier',id:String(id==null?'':id)});
  if(F.cb&&id!=null)F.cb(id);
  _stoRepaint();if(S._spsD)_spsDlgDraw();if(S._stoPe)_stoPeDraw();
}
